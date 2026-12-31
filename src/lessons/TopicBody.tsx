// One section of a Read and Learn page. The curriculum library, the lesson
// drawer in ExamPrep and the page editor all show the same thing.
//
// A section is plain text with an optional table and drawing, or a list of
// blocks. A block type this version does not know is left out, so the database
// can hold new types before the site can show them.
import { createContext, Fragment, useContext, type ReactNode } from 'react';
import { AlertTriangle, ArrowRight, PencilLine } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { Figure } from '../examprep/ui/Art';
import { useLearning } from '../learning/session';
import { ART } from './art';
import type { Content } from './model';

export type LessonTerm = { id: string; term: string; definition: string; example?: string };
type Rows = { head: string[]; rows: string[][]; caption?: string };
export type Block =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; text: string }
  /** The wording comes from Terminology, so it is the same everywhere. */
  | { type: 'definition'; term: string }
  /** Several terms, each with its meaning, its example and why it matters. */
  | { type: 'key_points'; items: { term: string; why?: string }[] }
  | { type: 'scenario'; text: string }
  /** A picture in the question-assets store ("asset:folder/name.webp") or an https address. */
  | { type: 'illustration'; src: string; alt: string; caption?: string }
  /** A drawing from the diagram library, with notes about its lettered parts. */
  | { type: 'annotated_diagram'; name: string; notes?: [label: string, text: string][] }
  | ({ type: 'table' } & Rows)
  /** In both tables a cell of "term:id" shows the meaning from Terminology.
   *  On a phone each row becomes a list of its cells. */
  | ({ type: 'comparison_table' } & Rows)
  | { type: 'worked_example'; title?: string; text: string }
  | { type: 'misconception'; wrong: string; text: string }
  /** Questions are kept in the question bank and named here. */
  | { type: 'diagnostic_question' | 'interactive_activity' | 'exam_question'; id: string; title: string }
  /** Something to make or explore, in DesignCraft or a lab. */
  | { type: 'practical_challenge'; url: string; title: string; text?: string }
  | { type: 'summary'; points: string[] };
export type QuestionBlock = Extract<Block, { type: 'diagnostic_question' | 'interactive_activity' | 'exam_question' }>;

export type Section = {
  /** Stays the same when the heading is reworded, so links keep working. */
  id?: string;
  heading: string;
  text: string;
  table?: Content['table'];
  art?: string;
  code?: string;
  blocks?: Block[];
  /** One of several lessons on the same page, such as a design tool in 1.1. */
  group?: string;
  /** Not in the list of contents: it is not part of the specification. */
  nav?: false;
  /** Shares its row with the next half on a wide screen. */
  half?: boolean;
};
export type TopicBody = {
  intro: string;
  sections: Section[];
  vocab: [string, string][];
  links: { title: string; url: string }[];
  /** Key words kept in Terminology. */
  words?: string[];
  /** Read together with the rest of its topic area, as one page. */
  continuous?: boolean;
};

export const LessonTerms = createContext<LessonTerm[]>([]);
/** How a question inside a lesson is shown. Without it, questions are left out. */
export const LessonQuestions = createContext<((q: QuestionBlock) => ReactNode) | null>(null);

/** Pictures added in Content Management are kept in the public question-assets store. */
export const PICTURES = 'question-assets';
const SHIPPED = 'asset:curriculum/j277/';
export function usePicture(src: string) {
  const { client } = useLearning();
  if (!src.startsWith('asset:')) return src;
  // The J277 drawings ship with the site.
  if (src.startsWith(SHIPPED)) return src.replace('asset:', '/');
  return client?.storage.from(PICTURES).getPublicUrl(src.slice(6)).data.publicUrl ?? '';
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const keyOf = (s: Section) => s.id ?? slug(s.heading);
/** A section by its ID or its heading. */
export const findSection = (list: Section[], name: string) =>
  list.find((s) => s.id === name) ?? list.find((s) => s.heading.toLowerCase() === name.toLowerCase());
/** Text with **strong words** written the short way. */
export const plain = (text: string) => text.replace(/\*\*([^*]+)\*\*/g, '$1');
function Say({ children }: { children: string }) {
  return <>{children.split(/\*\*([^*]+)\*\*/).map((t, i) => (i % 2 ? <strong key={i}>{t}</strong> : t))}</>;
}
/** The words in a section, for finding the right one. */
export function wordsOf(s: Section, terms: LessonTerm[] = []): string {
  const said = (id: string) => {
    const t = terms.find((x) => x.id === id);
    return t ? `${t.term}. ${t.definition}` : '';
  };
  const block = (b: Block): string => {
    switch (b.type) {
      case 'definition': return said(b.term);
      case 'key_points': return b.items.map((i) => `${said(i.term)} ${i.why ?? ''}`).join(' ');
      case 'illustration': return b.caption ?? '';
      case 'annotated_diagram': return (b.notes ?? []).map((n) => n[1]).join(' ');
      case 'table': case 'comparison_table': return [b.caption ?? '', ...b.rows.flat().map((c) => (c.startsWith('term:') ? said(c.slice(5)) : c))].join('. ');
      case 'misconception': return `${b.wrong} ${b.text}`;
      case 'summary': return b.points.join(' ');
      case 'heading': case 'paragraph': case 'scenario': case 'worked_example': return b.text;
      default: return '';
    }
  };
  return plain([s.text, s.table?.rows.flat().join('. ') ?? '', ...(s.blocks ?? []).map(block)].filter(Boolean).join(' '));
}

function Words({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n{2,}/).filter(Boolean).map((p, i) =>
        p.startsWith('- ') ? <ul key={i}>{p.split('\n').map((l) => <li key={l}><Say>{l.replace(/^- /, '')}</Say></li>)}</ul> : <p key={i}><Say>{p}</Say></p>)}
    </>
  );
}
function Table({ table: t }: { table: Rows }) {
  const terms = useContext(LessonTerms);
  const say = (c: string) => (c.startsWith('term:') ? (terms.find((x) => x.id === c.slice(5))?.definition ?? '') : c);
  // The roles keep a table a table for screen readers when it is stacked.
  // A table of short values, such as a truth table, still fits a phone as a table.
  const small = t.head.length <= 7 && [t.head, ...t.rows].every((r) => r.every((c, n) => !c.startsWith('term:') && c.length <= (n ? 14 : 12))) && [t.head, ...t.rows].every((r) => r.join('').length <= 26);
  return (
    <div className={small ? 'hw-scroll ls-small' : 'hw-scroll ls-compare'}>
      <table role="table">
        {t.caption && <caption>{t.caption}</caption>}
        <thead role="rowgroup"><tr role="row">{t.head.map((h) => <th key={h} scope="col" role="columnheader">{h}</th>)}</tr></thead>
        <tbody role="rowgroup">{t.rows.map((r, i) => (
          <tr key={i} role="row">{r.map((c, n) => n === 0
            ? <th key={n} scope="row" role="rowheader"><Say>{say(c)}</Say></th>
            : <td key={n} role="cell" data-label={t.head[n]}><Say>{say(c)}</Say></td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}
function LessonPicture({ block: b }: { block: Extract<Block, { type: 'illustration' }> }) {
  const src = usePicture(b.src);
  return (
    <figure className="ls-picture">
      <img src={src} alt={b.alt} loading="lazy" decoding="async" onError={(e) => {
        // The first lessons' pictures also ship with the site (public/curriculum).
        const own = b.src.replace(/^asset:/, '/');
        if (own.startsWith('/curriculum/') && e.currentTarget.getAttribute('src') !== own) e.currentTarget.src = own;
      }} />
      {b.caption && <figcaption>{b.caption}</figcaption>}
    </figure>
  );
}
function Drawn({ name }: { name: string }) {
  const Art = ART[name];
  return <figure className="ls-art">{Art ? <Art /> : <Figure name={name} />}</figure>;
}

/** Opens DesignCraft or a lab, which can then bring the reader back to this section. */
function Practical({ block: b, here }: { block: Extract<Block, { type: 'practical_challenge' }>; here: string }) {
  const { pathname } = useLocation();
  const inside = b.url.startsWith('#');
  const url = b.url.startsWith('#/designcraft/') ? `${b.url}${b.url.includes('?') ? '&' : '?'}from=${encodeURIComponent(`${pathname}?at=${here}`)}` : b.url;
  return <p className="ls-golink"><a className="hw-btn" href={url} {...(inside ? {} : { target: '_blank', rel: 'noreferrer' })}>{b.title} <ArrowRight size={16} aria-hidden="true" /></a>{b.text && <span>{b.text}</span>}</p>;
}

function BlockView({ block: b, level, here }: { block: Block; level: number; here: string }) {
  const terms = useContext(LessonTerms);
  const question = useContext(LessonQuestions);
  const H = `h${Math.min(6, level + 1)}` as 'h3';
  switch (b.type) {
    case 'heading': return <H>{b.text}</H>;
    case 'paragraph': return <Words text={b.text} />;
    case 'definition': {
      const t = terms.find((x) => x.id === b.term);
      return t ? <dl className="ls-define"><dt>{t.term}</dt><dd>{t.definition}</dd></dl> : null;
    }
    case 'key_points':
      return (
        <dl className="ls-why">
          {b.items.map((i) => {
            const t = terms.find((x) => x.id === i.term);
            return t && (
              <div key={i.term}>
                <dt>{t.term}</dt>
                <dd>{t.definition}</dd>
                {t.example && <dd><b>Example:</b> {t.example}</dd>}
                {i.why && <dd><b>Why it matters:</b> <Say>{i.why}</Say></dd>}
              </div>
            );
          })}
        </dl>
      );
    case 'illustration': return <LessonPicture block={b} />;
    case 'annotated_diagram':
      return (
        <>
          <Drawn name={b.name} />
          {!!b.notes?.length && <dl className="ls-notes">{b.notes.map(([k, v]) => <div key={k}><dt>{k}</dt><dd><Say>{v}</Say></dd></div>)}</dl>}
        </>
      );
    case 'table': case 'comparison_table': return <Table table={b} />;
    case 'scenario': return <blockquote className="ls-story"><Words text={b.text} /></blockquote>;
    case 'worked_example':
      return <aside className="ls-worked"><H><PencilLine size={17} aria-hidden="true" /> {b.title || 'Worked example'}</H><Words text={b.text} /></aside>;
    case 'misconception':
      return (
        <aside className="ls-myth">
          <H><AlertTriangle size={17} aria-hidden="true" /> Common misconception</H>
          <p>{/^[“"]/.test(b.wrong) ? b.wrong : `“${b.wrong}”`}</p>
          <Words text={b.text} />
        </aside>
      );
    case 'diagnostic_question': case 'interactive_activity': case 'exam_question': return question ? <>{question(b)}</> : null;
    // Not beside a question: leaving would lose the reader's place.
    case 'practical_challenge': return question ? <Practical block={b} here={here} /> : null;
    case 'summary':
      return <aside className="ls-sum"><H>Remember</H><ul>{b.points.map((p) => <li key={p}><Say>{p}</Say></li>)}</ul></aside>;
    default: return null;
  }
}

export function TopicSection({ section: s, level = 2, id }: { section: Section; level?: number; id?: string }) {
  const H = `h${level}` as 'h2';
  return (
    <section id={id}><H tabIndex={id ? -1 : undefined}>{s.heading}</H>
      {s.text && <Words text={s.text} />}
      {s.code && <pre className="ls-code"><code>{s.code}</code></pre>}
      {s.art && <Drawn name={s.art} />}
      {s.table && <Table table={s.table} />}
      {s.blocks?.map((b, i) => <BlockView key={i} block={b} level={level} here={keyOf(s)} />)}</section>
  );
}

/** Sections in order, with halves side by side where there is room. */
export function TopicSections({ sections, level, idFor }: { sections: Section[]; level?: number; idFor?: (s: Section) => string }) {
  const groups: Section[][] = [];
  for (const s of sections) {
    const last = groups[groups.length - 1];
    if (s.half && last?.[0].half) last.push(s);
    else groups.push([s]);
  }
  const show = (s: Section) => <TopicSection key={keyOf(s)} section={s} level={level} id={idFor?.(s)} />;
  return <>{groups.map((g) => g[0].half ? <div className="ls-two" key={keyOf(g[0])}>{g.map(show)}</div> : <Fragment key={keyOf(g[0])}>{show(g[0])}</Fragment>)}</>;
}
