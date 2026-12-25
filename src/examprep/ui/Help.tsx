// Help beside a question. Everything opens in a drawer over the question, so
// the answer and the place in the test are exactly as they were on return.
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, BookOpen, CircleHelp, Layers, Lightbulb, SpellCheck, Sprout, X } from 'lucide-react';
import { useLearning } from '../../learning/session';
import { allItems, contexts, getItem } from '../bank';
import { LoadMessage, useMember, useQuestions } from '../content/load';
import { answersOf, safeTerms, termsIn, useLibrary, type Term } from '../content/learning';
import { flashcards, type Flashcard } from '../bank/flashcards';
import { strategyFor } from '../format';
import { answered, mark, marksItself } from '../marking';
import type { HelpKind } from '../quick/session';
import { applySupport } from '../support';
import type { Item } from '../types';
import { Figure } from './Art';
import { CardArt } from './Flashcards';
import { ResponseFor } from './Responses';
import { TermText } from './Terms';
import './help.css';

const LessonView = lazy(() => import('./LessonView'));

/** A panel at the side of the page. Focus goes back to where it was on closing. */
export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const head = useId();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const d = ref.current!;
    const before = document.activeElement as HTMLElement | null;
    if (d.showModal) d.showModal();
    else d.setAttribute('open', '');
    return () => {
      d.close?.();
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="ep-drawer"
      aria-labelledby={head}
      onCancel={(e) => {
        e.preventDefault();
        close.current();
      }}
      onClick={(e) => e.target === e.currentTarget && close.current()}
    >
      <header>
        <h2 id={head}>{title}</h2>
        <button type="button" className="ep-btn small" onClick={() => close.current()}>
          <X size={18} aria-hidden="true" /> Back to the question
        </button>
      </header>
      <div className="ep-drawer-body" tabIndex={0} role="region" aria-label={title}>{children}</div>
    </dialog>
  );
}
export const LessonDrawer = ({ item, onClose, title = 'Read the lesson' }: { item: Item; onClose: () => void; title?: string }) => (
  <Drawer title={title} onClose={onClose}>
    <Suspense fallback={<p role="status">Opening the lesson…</p>}><LessonView item={item} /></Suspense>
  </Drawer>
);

const keywords = (s: string) => new Set(s.toLowerCase().match(/[a-z]{4,}/g) ?? []);
/** Cards for the same part of the course, the closest wording first. */
export function cardsFor(item: Item): Flashcard[] {
  const named = item.extras?.cards ?? [];
  const ask = keywords([item.prompt, ...answersOf(item)].join(' '));
  const near = (c: Flashcard) => [...keywords(c.front + ' ' + c.back)].filter((w) => ask.has(w)).length + (c.subtopic === item.subtopic ? 2 : 0);
  const same = flashcards.filter((c) => !named.includes(c.id) && (c.spec === item.spec || c.subtopic === item.subtopic));
  return [
    ...named.flatMap((id) => flashcards.find((c) => c.id === id) ?? []),
    ...same.sort((a, b) => near(b) - near(a)),
  ].slice(0, 8);
}
function Cards({ item }: { item: Item }) {
  const cards = useMemo(() => cardsFor(item), [item]);
  const [i, setI] = useState(0);
  const [back, setBack] = useState(false);
  const c = cards[i];
  if (!c) return <p>There are no flashcards for this part of the course yet.</p>;
  const go = (n: number) => {
    setI(n);
    setBack(false);
  };
  return (
    <div className="ep-minideck">
      <p className="ep-muted">Card {i + 1} of {cards.length}</p>
      <div className="ep-minicard">
        {c.visual && <CardArt visual={c.visual} />}
        <p><strong>{c.front}</strong></p>
        <div aria-live="polite">
          {back && <p className="ep-minicard-back">{c.back}</p>}
          {back && c.note && <p className="ep-muted">{c.note}</p>}
        </div>
        <button type="button" className="ep-btn" onClick={() => setBack(!back)}>{back ? 'Hide the answer' : 'Show the answer'}</button>
      </div>
      <div className="ep-minideck-nav">
        <button type="button" className="ep-btn small" disabled={i === 0} onClick={() => go(i - 1)}>Previous card</button>
        <button type="button" className="ep-btn small" disabled={i === cards.length - 1} onClick={() => go(i + 1)}>Next card <ArrowRight size={16} aria-hidden="true" /></button>
      </div>
    </div>
  );
}

/** An easier self-marking question on the same idea that is not in the test. */
export function simplerFor(item: Item, busy: string[], member: boolean): Item | undefined {
  const named = item.extras?.simpler ? getItem(item.extras.simpler) : undefined;
  if (named && named.id !== item.id && (member || named.sample)) return named;
  const plain: Partial<Record<Item['kind'], number>> = { choice: 0, multi: 1, categorise: 2, match: 2 };
  return allItems
    .filter((i) => i.id !== item.id && !busy.includes(i.id) && !i.context && i.qualification === item.qualification && marksItself(i) && (member || i.sample) && (i.subtopic === item.subtopic || i.spec === item.spec) && i.kind in plain && i.difficulty <= item.difficulty && (!i.family || i.family !== item.family))
    .sort((a, b) =>
      Number(a.subtopic !== item.subtopic) - Number(b.subtopic !== item.subtopic) ||
      Number(a.element !== item.element) - Number(b.element !== item.element) ||
      a.difficulty - b.difficulty || plain[a.kind]! - plain[b.kind]! || a.id.localeCompare(b.id))[0];
}
function Simpler({ id }: { id: string }) {
  const load = useQuestions([id]);
  const raw = getItem(id);
  const item = useMemo(() => (raw && !raw.stub ? applySupport(raw, 'reduced', { examples: false }) : raw), [raw]);
  const [value, setValue] = useState<unknown>();
  const [done, setDone] = useState(false);
  if (!item || item.stub) return <LoadMessage state={load.state} retry={load.retry} />;
  const o = done ? mark(item, value) : null;
  return (
    <div>
      <p className="ep-muted">Try this one first. It does not count towards your test.</p>
      <p className="ep-simpler-prompt">{item.prompt}</p>
      {item.context && contexts[item.context]?.paragraphs.map((t) => <p key={t}>{t}</p>)}
      {item.figure && item.kind !== 'label' && <div className="ep-figure-box"><Figure name={item.figure} /></div>}
      <ResponseFor item={item} value={value} onChange={setValue} locked={done} reveal={done} />
      {o ? (
        <div className="ep-simpler-said" role="status">
          <strong>{o.score === o.max ? 'That is right.' : 'Not quite.'}</strong>
          <ul>{o.lines.map((l, i) => <li key={i}>{l.label ? <b>{l.label} </b> : null}{l.detail}</li>)}</ul>
          <button type="button" className="ep-btn small" onClick={() => { setDone(false); setValue(undefined); }}>Try it again</button>
        </div>
      ) : (
        <button type="button" className="ep-btn primary" disabled={!answered(item, value)} onClick={() => setDone(true)}>Check</button>
      )}
    </div>
  );
}

const HEAD: Record<Exclude<HelpKind, 'hint'>, string> = {
  lesson: 'Read the lesson',
  terms: 'Terminology',
  cards: 'Flashcards',
  simpler: 'A simpler example',
};

/** Terms the learner may see now, and every term once the answer is marked. */
export function useTerms(item: Item | undefined, on: boolean, after: boolean): Term[] {
  const { client } = useLearning();
  const { terms } = useLibrary(on ? client : null);
  return useMemo(() => {
    if (!on || !item || item.stub || !terms.length) return [];
    if (!after) return safeTerms(item, terms);
    const said = [item.prompt, ...answersOf(item), ...(item.kind === 'categorise' ? item.categories : []), ...(item.kind === 'table' ? item.columns : [])];
    return [...new Set([...safeTerms(item, terms), ...said.flatMap((t) => termsIn(t, terms))])];
  }, [item, terms, on, after]);
}

export function HelpArea({ item, busy, terms, hints, after, only, onHelp }: {
  item: Item;
  /** Questions in this session, never offered as the simpler example. */
  busy: string[];
  terms: Term[];
  hints: string[];
  /** The answer has been checked: no more hints. */
  after: boolean;
  /** Just the hint button (guided papers). */
  only?: 'hints';
  onHelp?: (kind: HelpKind) => void;
}) {
  const member = useMember();
  const [open, setOpen] = useState<Exclude<HelpKind, 'hint'>>();
  const [hint, setHint] = useState(0);
  const easier = useMemo(() => (only ? undefined : simplerFor(item, busy, member)), [item, busy, member, only]);
  const list = hints.length ? hints : only ? [] : [strategyFor(item)];
  if (only && (after || !list.length)) return null;
  const show = (k: Exclude<HelpKind, 'hint'>) => {
    onHelp?.(k);
    setOpen(k);
  };
  return (
    <div className="ep-hint ep-help" role="group" aria-label="Help with this question">
      <div className="ep-help-row">
        {!only && <span className="ep-help-title"><CircleHelp size={16} aria-hidden="true" /> {after ? 'Revise this' : 'Need help?'}</span>}
        {!after && (
          <button
            type="button"
            className="ep-btn ghost small"
            onClick={() => {
              if (hint < list.length) onHelp?.('hint');
              setHint(hint >= list.length ? 0 : hint + 1);
            }}
            aria-expanded={hint > 0}
          >
            <Lightbulb size={16} aria-hidden="true" />{' '}
            {hint >= list.length ? (list.length > 1 ? 'Hide hints' : 'Hide hint') : hint ? 'Show the next hint' : 'Show a hint'}
          </button>
        )}
        {!only && (
          <>
            <button type="button" className="ep-btn ghost small" onClick={() => show('lesson')}><BookOpen size={16} aria-hidden="true" /> Read the lesson</button>
            {terms.length > 0 && <button type="button" className="ep-btn ghost small" onClick={() => show('terms')}><SpellCheck size={16} aria-hidden="true" /> Explain terminology</button>}
            <button type="button" className="ep-btn ghost small" onClick={() => show('cards')}><Layers size={16} aria-hidden="true" /> Revise flashcards</button>
            {easier && <button type="button" className="ep-btn ghost small" onClick={() => show('simpler')}><Sprout size={16} aria-hidden="true" /> Try a simpler example</button>}
          </>
        )}
      </div>
      {!after && list.slice(0, hint).map((h) => <p key={h}>{h}</p>)}
      {open === 'lesson' && <LessonDrawer item={item} onClose={() => setOpen(undefined)} />}
      {open && open !== 'lesson' && (
        <Drawer title={HEAD[open]} onClose={() => setOpen(undefined)}>
          {open === 'terms' && <div className="ep-term-list">{terms.map((t) => <div key={t.id}><TermText term={t} /></div>)}</div>}
          {open === 'cards' && <Cards item={item} />}
          {open === 'simpler' && easier && <Simpler id={easier.id} />}
        </Drawer>
      )}
    </div>
  );
}
