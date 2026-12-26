// A whole topic area read as one lesson, for example TA6: 6.1 and then 6.2.
// Each specification point keeps its own page in the database; pages marked
// `continuous` are shown together, in order, with one list of contents.
// An area with more than two points would be too long to read in one go, so
// only the points of one heading (3.2.1 to 3.2.4) are shown together.
// A page whose sections are grouped (1.1: mind maps, flowcharts...) is several
// lessons, shown one at a time.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BarChart3, BookOpen, ClipboardList, FlaskConical, Layers, MonitorUp, Printer, X, Zap } from 'lucide-react';
import { useExamState } from '../examprep/store';
import { useLearning } from '../learning/session';
import { curriculum, message, type LessonRow } from './api';
import { LessonQuestion, type Check } from './LessonQuestion';
import { LessonQuestions, keyOf, LessonTerms, slug, TopicSection, TopicSections, type LessonTerm, type QuestionBlock, type Section, type TopicBody } from './TopicBody';
import { Note } from './ui';

export type Topic = {
  unit: string; code: string; title: string; topic: string; course: string; elements: string[];
  body: TopicBody | null;
  status: string | null;
  practice: string[];
  /** The topic area, and its specification points in order. */
  area?: { code: string; title: string; points: { code: string; title: string; page: boolean }[] };
  /** Meanings kept in Terminology that this page uses. */
  terms?: LessonTerm[];
  checks?: Record<string, Check>;
  guidance?: { misconceptions?: string[]; teaching?: string[] };
  lessons?: LessonRow[];
  families?: { id: string; title: string; misconception: string }[];
};

export const keyWords = (t: Topic): [string, string][] => [
  ...(t.body?.words ?? []).flatMap((id) => {
    const w = t.terms?.find((x) => x.id === id);
    return w ? [[w.term, w.definition] as [string, string]] : [];
  }),
  ...(t.body?.vocab ?? []),
];

export function KeyWords({ words }: { words: [string, string][] }) {
  const [testing, setTesting] = useState(false);
  const [open, setOpen] = useState<string[]>([]);
  if (!words.length) return null;
  return (
    <section className="panel"><header className="hw-head"><h2>Key words</h2><button type="button" className="hw-btn no-print" aria-pressed={testing} onClick={() => { setTesting(!testing); setOpen([]); }}><Layers size={16} /> Test yourself</button></header>
      {testing && <p className="ls-soft">Say what each word means, then choose it to check.</p>}
      <dl className="ls-words">{words.map(([w, m]) => <div key={w}><dt>{w}</dt><dd>{testing && !open.includes(w) ? <button type="button" className="hw-quiet" onClick={() => setOpen([...open, w])}>Show the meaning<span className="sr-only"> of {w}</span></button> : m}</dd></div>)}</dl></section>
  );
}

/** Everything else a learner can do on this topic, in one row. */
export function TopicLinks({ t, links = [], whole = false }: { t: Topic; links?: { title: string; url: string }[]; whole?: boolean }) {
  const cs = t.course === 'j277';
  const at = whole ? `topic=${t.topic}` : `spec=${t.code}`;
  const list = cs ? [
    { to: '/examprep/spec/j277/flashcards', title: 'Flashcards', Icon: Layers },
    { to: '/examprep/spec/j277?set=' + t.code, title: 'Exam practice', Icon: ClipboardList },
  ] : t.course === 'j836-r050' ? [
    { to: `/examprep/flashcards?topic=${t.topic}${whole ? '' : '&spec=' + t.code}`, title: 'Flashcards', Icon: Layers },
    { to: `/examprep/quick?${at}`, title: 'Quick Marks', Icon: Zap },
    { to: `/examprep/practice?${at}`, title: 'Exam practice', Icon: ClipboardList },
  ] : [];
  const labs = links.filter((l) => l.url.startsWith('#/')).map((l) => ({ to: l.url.slice(1), title: l.title, Icon: FlaskConical }));
  const all = [...list, ...labs, ...(list.length ? [{ to: cs ? '/examprep/spec/j277?view=progress' : '/examprep/progress', title: 'Progress', Icon: BarChart3 }] : [])];
  if (!all.length) return null;
  return (
    <nav className="hw-chips no-print" aria-label="This topic">
      {t.body && <span className="hw-btn ls-here" aria-current="page"><BookOpen size={16} aria-hidden="true" /> Read and Learn</span>}
      {all.map((l) => <Link key={l.to + l.title} className="hw-btn" to={l.to}><l.Icon size={16} aria-hidden="true" /> {l.title}</Link>)}
    </nav>
  );
}

type Place = { id: string; code: string; group?: string; section?: Section; title: string };
const LONG = 2;
const isLong = (t: Topic) => (t.area?.points.length ?? 0) > LONG;
/** The heading a point belongs to: 3.2.4 is part of 3.2. */
const stem = (code: string) => code.split('.').slice(0, 2).join('.');
/** Changes when a different lesson opens, so it starts again at the top. */
export const lessonKey = (t: Topic) => (isLong(t) ? stem(t.code) : t.topic);
const placeId = (code: string, heading?: string) => 'read-' + slug(code + (heading ? ' ' + heading : ''));

export function WholeLesson({ first, group = '', root, back, teacherPart }: { first: Topic; group?: string; root: string; back: ReactNode; teacherPart: (t: Topic) => ReactNode }) {
  const { client } = useLearning();
  const store = useExamState();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [others, setOthers] = useState<Topic[]>();
  const [error, setError] = useState('');
  const [showing, setShowing] = useState<number>();
  const area = first.area;
  const long = isLong(first);
  useEffect(() => {
    let live = true;
    const rest = (area?.points ?? []).filter((p) => p.page && p.code !== first.code && (!long || stem(p.code) === stem(first.code)));
    Promise.all(rest.map((p) => curriculum<Topic | null>(client, first.unit, p.code))).then(
      (list) => live && setOthers(list.filter((t): t is Topic => !!t?.body?.continuous)),
      (e) => live && (setError(message(e)), setOthers([])),
    );
    return () => {
      live = false;
    };
  }, [client, first, area, long]);
  const parts = useMemo(() => [first, ...(others ?? [])].sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true })), [first, others]);
  const terms = useMemo(() => parts.flatMap((p) => p.terms ?? []), [parts]);
  const staff = !!first.guidance;

  const at = params.get('at');
  const groups = useMemo(() => [...new Set(first.body!.sections.flatMap((s) => s.group ?? []))], [first]);
  const now = groups.length
    ? groups.find((g) => slug(g) === group) ?? first.body!.sections.find((s) => at && keyOf(s) === at)?.group ?? groups[0]
    : undefined;
  useEffect(() => { document.title = `${now ?? area?.title ?? first.title} · ITCraft Lab`; }, [area, first, now]);
  const inView = useCallback((s: Section) => !now || s.group === now, [now]);

  // Where a link asked to go: ?at=a-heading, or the start of a later point.
  const goTo = useCallback((id: string, smooth = true) => {
    const el = document.getElementById(id);
    if (!el) return;
    const still = !smooth || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView?.({ behavior: still ? 'auto' : 'smooth', block: 'start' });
    el.querySelector<HTMLElement>('h2, h3')?.focus({ preventScroll: true });
  }, []);
  const arrived = useRef('');
  useEffect(() => {
    const want = first.code + '|' + at;
    // A new design tool starts at the top.
    if (!at && now && arrived.current && arrived.current !== want + now) window.scrollTo?.({ top: 0 });
    if (!others || arrived.current === want + (now ?? '')) return;
    arrived.current = want + (now ?? '');
    if (long && !at && first.code === parts[0].code) window.scrollTo?.({ top: 0 });
    if (at) goTo('read-' + slug(first.code) + '-' + at, false);
    else if (first.code !== parts[0].code) goTo(placeId(first.code), false);
  }, [others, at, first, parts, goTo, now, long]);

  const question = useCallback((q: QuestionBlock) => (
    <LessonQuestion key={q.id} block={q} about={parts.map((p) => p.checks?.[q.id]).find(Boolean)} store={store} staff={staff} />
  ), [parts, store, staff]);

  const path = (g?: string) => `${root}/${first.unit}/${first.code}${g ? '/' + slug(g) : ''}`;
  const placesIn = (p: Topic, list: Section[]) => list.filter((s) => s.nav !== false).map((s): Place => ({ id: placeId(p.code, keyOf(s)), code: p.code, section: s, title: s.heading }));
  const places: Place[] = groups.length
    ? groups.flatMap((g) => [{ id: g === now ? placeId(first.code) : 'group-' + slug(g), code: first.code, group: g, title: g }, ...(g === now ? placesIn(first, first.body!.sections.filter(inView)) : [])])
    : (long ? area!.points.filter((p) => p.page) : parts).flatMap((x) => {
      const p = parts.find((y) => y.code === x.code);
      return [{ id: placeId(x.code), code: x.code, title: `${x.code} ${x.title}` }, ...(p ? placesIn(p, p.body!.sections) : [])];
    });
  const pick = (p: Place) => {
    if (!groups.length && !parts.some((x) => x.code === p.code)) return navigate(`${root}/${first.unit}/${p.code}`);
    if (p.group && p.group !== now) return navigate(path(p.group));
    goTo(p.id);
    // Kept in the address, so the place can be bookmarked or shared.
    arrived.current = `${p.code}|${p.section ? keyOf(p.section) : null}${now ?? ''}`;
    if (p.code === first.code) navigate(path(now) + (p.section ? '?at=' + keyOf(p.section) : ''), { replace: true, preventScrollReset: true });
  };
  const links = parts.flatMap((p) => p.body!.links).filter((l, i, all) => all.findIndex((x) => x.url === l.url) === i);
  const sections = parts.flatMap((p) => p.body!.sections).filter(inView);
  const next = now ? groups[groups.indexOf(now) + 1] : undefined;
  const after = long && !now ? area!.points.find((p, i, all) => p.page && i > all.findIndex((x) => x.code === parts[parts.length - 1].code)) : undefined;
  const title = now ?? (long && parts.length === 1 ? first.title : area?.title) ?? first.title;

  return (
    <LessonTerms.Provider value={terms}><LessonQuestions.Provider value={question}>
      <header className="hw-head"><div>{back}<h1>{now ?? area?.title ?? first.title}</h1><p className="ls-soft">{[area?.code, now && area?.title].filter(Boolean).join(' · ')}</p></div>
        <span className="hw-chips no-print">
          {staff && <button type="button" className="hw-btn" onClick={() => setShowing(0)}><MonitorUp size={16} aria-hidden="true" /> Show to class</button>}
          <button type="button" className="hw-btn" onClick={() => window.print()}><Printer size={16} aria-hidden="true" /> Print</button>
        </span></header>
      <TopicLinks t={first} links={links} whole />
      {staff && parts.some((p) => p.status !== 'published') && <Note note={{ text: 'This lesson is a draft. Students cannot see it until it is published in Content management.' }} />}
      {error && <Note note={{ text: error, bad: true }} />}
      {store.problem && <Note note={{ text: store.problem, bad: true }} />}
      <div className="ls-lesson">
        <Contents places={places} onPick={pick} />
        <div className="ls-lesson-main">
          {staff && teacherPart(first)}
          <article className="panel ls-read" aria-label="Read and Learn">
            {parts.map((p) => (
              <div className="ls-part" key={p.code} id={placeId(p.code)}>
                {now ? <h2 className="sr-only" tabIndex={-1}>{now}</h2> : <h2 tabIndex={-1}>{p.code} {p.title}</h2>}
                {p.body!.intro && !now && <p className="ls-lead">{p.body!.intro}</p>}
                <TopicSections sections={p.body!.sections.filter(inView)} level={3} idFor={(s) => placeId(p.code, keyOf(s))} />
              </div>
            ))}
            {next && <p className="no-print"><Link className="hw-btn" to={path(next)}>Next: {next} <ArrowRight size={16} aria-hidden="true" /></Link></p>}
            {others && after && <p className="no-print"><Link className="hw-btn" to={`${root}/${first.unit}/${after.code}`}>Next: {after.code} {after.title} <ArrowRight size={16} aria-hidden="true" /></Link></p>}
            {!others && <p role="status">Opening the rest of the lesson…</p>}
          </article>
          <KeyWords words={parts.flatMap(keyWords)} />
        </div>
      </div>
      {showing !== undefined && <ShowToClass sections={sections} title={title} at={showing} onMove={setShowing} onClose={() => setShowing(undefined)} />}
    </LessonQuestions.Provider></LessonTerms.Provider>
  );
}

/** Only the specification points and their headings. */
function Contents({ places, onPick }: { places: Place[]; onPick: (p: Place) => void }) {
  const [here, setHere] = useState('');
  const box = useRef<HTMLDetailsElement>(null);
  const key = places.map((p) => p.id).join(' ');
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const seen = new IntersectionObserver((list) => {
      const top = list.filter((e) => e.isIntersecting).slice(-1)[0];
      if (top) setHere(top.target.id);
    }, { rootMargin: '-12% 0px -78% 0px' });
    for (const id of key.split(' ')) {
      const el = document.getElementById(id);
      // A whole part is only the current place until its first section starts.
      if (el) seen.observe(el.classList.contains('ls-part') ? (el.querySelector('h2') ?? el) : el);
    }
    return () => seen.disconnect();
  }, [key]);
  const list = (
    <ul>{places.map((p) => (
      <li key={p.id} className={p.section ? '' : 'part'}>
        <button type="button" aria-current={here === p.id ? 'location' : undefined} onClick={() => { if (box.current) box.current.open = false; onPick(p); }}>{p.title}</button>
      </li>
    ))}</ul>
  );
  return (
    <>
      <nav className="ls-contents no-print" aria-label="In this lesson"><b>In this lesson</b>{list}</nav>
      <details className="ls-contents small no-print" ref={box}><summary>In this lesson</summary><nav aria-label="In this lesson">{list}</nav></details>
    </>
  );
}

/** One section at a time in large type, for a projector. */
function ShowToClass({ sections, title, at, onMove, onClose }: { sections: Section[]; title: string; at: number; onMove: (n: number) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const s = sections[at];
  useEffect(() => {
    const d = ref.current!;
    if (d.showModal) d.showModal();
    else d.setAttribute('open', '');
    return () => d.close?.();
  }, []);
  useEffect(() => { body.current?.scrollTo?.({ top: 0 }); }, [at]);
  return (
    <dialog
      ref={ref}
      className="ls-show own-scale"
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).closest('input, textarea, select, [role="radio"], .ep-app')) return;
        if (e.key === 'ArrowRight' && at < sections.length - 1) onMove(at + 1);
        if (e.key === 'ArrowLeft' && at > 0) onMove(at - 1);
      }}
    >
      <header>
        <button type="button" className="hw-btn" onClick={onClose}><X size={18} aria-hidden="true" /> Close</button>
        <b>{title}</b>
        <span className="hw-chips">
          <button type="button" className="hw-btn" disabled={!at} onClick={() => onMove(at - 1)}><ArrowLeft size={18} aria-hidden="true" /> Back</button>
          <span aria-live="polite">{at + 1} of {sections.length}</span>
          <button type="button" className="hw-btn primary" disabled={at === sections.length - 1} onClick={() => onMove(at + 1)}>Next <ArrowRight size={18} aria-hidden="true" /></button>
        </span>
      </header>
      <div className="ls-read" ref={body} tabIndex={0} role="region" aria-label={s.heading}><TopicSection key={s.heading} section={s} level={2} /></div>
    </dialog>
  );
}
