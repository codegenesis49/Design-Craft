// Read and Learn, one subtopic at a time. Each section of a page is a step with
// Previous and Next, so nobody faces a long scroll. The step is in the address
// (?at=a-heading), so it can be shared and the browser's Back button works.
// A page whose sections are grouped (1.1: mind maps, flowcharts...) is several
// short lessons. The end of one lesson leads to the next.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BarChart3, BookOpen, ClipboardList, FlaskConical, Layers, MonitorUp, Printer, X, Zap } from 'lucide-react';
import { useExamState } from '../examprep/store';
import type { LessonRow } from './api';
import { LessonQuestion, type Check } from './LessonQuestion';
import { LessonQuestions, keyOf, LessonTerms, slug, TopicSection, type LessonTerm, type QuestionBlock, type Section, type TopicBody } from './TopicBody';
import { useWorkspace } from '../data/workspace';
import { teacher as isTeacher, useLearning } from '../learning/session';
import { practical, reading, remember, studyLinks } from './learningPath';
import { Note } from './ui';
import { Simulations } from './Simulations';
import { simulationsFor } from './simulationList';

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

/** The address of a topic's introduction: intro-1.3. */
export const INTRO = 'intro-';
/** An introduction comes before the first lesson: 1.3.0 before 1.3.1, and 1.0 before 1.1 in Topic area 1. */
export const introNumber = (code: string) => (/^\d+\.\d+$/.test(code) ? `${code}.0` : /^TA\d+$/.test(code) ? `${code.slice(2)}.0` : 'Intro');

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
export function TopicLinks({ t, links = [], group }: { t: Topic; links?: { title: string; url: string }[]; group?: string }) {
  const cs = t.course === 'j277';
  const study = studyLinks(t.course,t.topic,t.code);
  const list = study ? [
    { to: study.cards, title: 'Flashcards', Icon: Layers },
    { to: study.quick, title: 'Quick Marks', Icon: Zap },
    { to: study.practice, title: 'Exam practice', Icon: ClipboardList },
  ] : [];
  const lab = practical(t.unit,t.code,group);
  const labs = links.filter(l => l.url.startsWith('#/') && !(lab && l.url==='#/designcraft'))
    .map(l => ({ to:l.url.slice(1), title:l.title, Icon:FlaskConical }));
  if (lab && !labs.some(l=>l.to===lab[1])) labs.unshift({to:lab[1], title:lab[0], Icon:FlaskConical});
  const all = [...list, ...labs, ...(list.length ? [{ to: cs ? '/examprep/spec/j277?view=progress' : '/examprep/progress', title: 'Progress', Icon: BarChart3 }] : [])];
  if (!all.length) return null;
  return (
    <nav className="hw-chips no-print" aria-label="This topic">
      {t.body && <span className="hw-btn ls-here" aria-current="page"><BookOpen size={16} aria-hidden="true" /> Read and Learn</span>}
      {all.map((l) => <Link key={l.to + l.title} className="hw-btn" to={l.to}><l.Icon size={16} aria-hidden="true" /> {l.title}</Link>)}
    </nav>
  );
}

/** One screen of a lesson. A long section with parts of its own is split at them. */
type Step = { key: string; title: string; section?: Section; more?: boolean };
const LAST = 'key-words';
export function stepsOf(sections: Section[], end?: string): Step[] {
  const steps = sections.flatMap((s): Step[] => {
    const cuts = (s.blocks ?? []).flatMap((b, i) => (b.type === 'heading' ? [i] : []));
    if (cuts.length < 3) return [{ key: keyOf(s), title: s.heading, section: s }];
    return cuts.map((from, i): Step => {
      const blocks = s.blocks!.slice(i ? from : 0, cuts[i + 1]);
      const part = s.blocks![from] as { text: string };
      return i ? { key: `${keyOf(s)}_${i + 1}`, title: part.text, more: true, section: { id: s.id, heading: s.heading, text: '', blocks } } : { key: keyOf(s), title: s.heading, section: { ...s, blocks } };
    });
  });
  return end ? [...steps, { key: LAST, title: end }] : steps;
}

type Part = { key: string; title: string; to: string };

export function WholeLesson({ t, group = '', root, back, teach, teacher, practice }: { t: Topic; group?: string; root: string; back: ReactNode; /** For teachers, before the reading: ways to teach it. */ teach?: ReactNode; teacher?: ReactNode; practice?: ReactNode }) {
  const store = useExamState();
  const [params] = useSearchParams();
  const [showing, setShowing] = useState<number>();
  const [whole, setWhole] = useState(false);
  const top = useRef<HTMLElement>(null);
  const body = t.body!;
  const staff = !!t.guidance;
  // Only a teacher may take the lesson and its questions away on paper.
  const prints = isTeacher(useLearning().user);
  const at = params.get('at');
  const area = t.area;

  // The lessons beside this one: the groups of this page, or the other points.
  const home = `${root}/${t.unit}/${encodeURIComponent(t.code)}`;
  const groups = useMemo(() => [...new Set(body.sections.flatMap((s) => s.group ?? []))], [body]);
  const now = groups.length ? groups.find((g) => slug(g) === group) ?? body.sections.find((s) => at && keyOf(s) === at)?.group ?? groups[0] : undefined;
  const parts: Part[] = groups.length
    ? groups.map((g) => ({ key: g, title: g, to: `${home}/${slug(g)}` }))
    : area?.points.some((p) => p.code === t.code)
      ? area.points.filter((p) => p.page || p.code === t.code).map((p) => ({ key: p.code, title: p.code.startsWith(INTRO) ? p.title : `${p.code} ${p.title}`, to: `${root}/${t.unit}/${encodeURIComponent(p.code)}` }))
      : [{ key: t.code, title: `${t.code} ${t.title}`, to: home }];
  const part = parts.findIndex((p) => p.key === (now ?? t.code));
  const title = now ?? t.title;

  const words = keyWords(t);
  const end = practice ? (words.length ? 'Key words and practice' : 'Check what you know') : words.length ? 'Key words' : undefined;
  const sections = useMemo(() => body.sections.filter((s) => !now || s.group === now), [body, now]);
  const steps = useMemo(() => stepsOf(sections, end), [sections, end]);
  const step = at === 'end' ? steps.length - 1 : Math.max(0, steps.findIndex((s) => s.key === at));
  const here = steps[step];
  const link = (n: number) => `${parts[part].to}${n ? '?at=' + encodeURIComponent(steps[n].key) : ''}`;
  const { storage } = useWorkspace();
  const path = link(step).slice(root.length);
  const section = here.title;
  const [saved,setSaved] = useState(false);
  const [saveError,setSaveError] = useState(false);
  const learner = !staff && !root.startsWith('/teacher');
  useEffect(()=>{
    if(!learner) return;
    setSaved(reading(storage).saved.some(x=>x.path===path));
    setSaveError(!remember(storage,{path,title,section}));
  },[storage,learner,path,title,section]);
  function bookmark(){
    const ok=remember(storage,{path,title,section},true);
    setSaveError(!ok);
    if(ok) setSaved(reading(storage).saved.some(x=>x.path===path));
  }
  const before = step ? { to: link(step - 1), title: steps[step - 1].title } : part > 0 ? { to: parts[part - 1].to + '?at=end', title: parts[part - 1].title } : undefined;
  const after = step < steps.length - 1 ? { to: link(step + 1), title: steps[step + 1].title } : parts[part + 1];

  useEffect(() => { document.title = `${title} · ITCraft Lab`; }, [title]);
  // A new step starts at its heading, for the eyes and for a screen reader.
  const place = `${now ?? ''}|${here.key}`;
  const last = useRef(place);
  useEffect(() => {
    if (last.current === place) return;
    last.current = place;
    top.current?.scrollIntoView?.({ block: 'start' });
    top.current?.querySelector<HTMLElement>('.ls-step h3, .ls-step h2')?.focus({ preventScroll: true });
  }, [place]);

  // Paper gets the whole lesson, not only the step on the screen.
  useEffect(() => {
    if (!prints) return;
    const open = () => flushSync(() => setWhole(true));
    const close = () => setWhole(false);
    window.addEventListener('beforeprint', open);
    window.addEventListener('afterprint', close);
    return () => {
      window.removeEventListener('beforeprint', open);
      window.removeEventListener('afterprint', close);
    };
  }, [prints]);
  async function print() {
    flushSync(() => setWhole(true));
    // Drawings are fetched first, so none is missing on paper.
    await new Promise((r) => setTimeout(r, 400));
    const pictures = [...(top.current?.querySelectorAll('img') ?? [])];
    for (const i of pictures) i.loading = 'eager';
    await Promise.race([Promise.all(pictures.map((i) => i.decode().catch(() => undefined))), new Promise((r) => setTimeout(r, 4000))]);
    window.print();
  }

  const question = useCallback((q: QuestionBlock) => <LessonQuestion key={q.id} block={q} about={t.checks?.[q.id]} store={store} staff={staff} />, [t, store, staff]);
  const show = (s: Step, n: number) => (
    <div className="ls-step" key={s.key} id={'read-' + slug(`${t.code} ${s.key}`)}>
      {n === 0 && body.intro && !now && <p className="ls-lead">{body.intro}</p>}
      {s.section ? <><TopicSection section={s.section} level={3} id={'at-' + s.key} />{!(steps[n + 1]?.section && keyOf(steps[n + 1].section!) === keyOf(s.section)) && <Simulations list={simulationsFor(t.unit, t.code, keyOf(s.section), body.sections.map(keyOf))} />}</> : <><h3 className="sr-only" tabIndex={-1}>{s.title}</h3><KeyWords words={words} />{!whole && practice}</>}
    </div>
  );

  return (
    <LessonTerms.Provider value={t.terms ?? []}><LessonQuestions.Provider value={question}>
      <header className="hw-head ls-lesson-head"><div>{back}<h1>{title}</h1></div>
        <span className="hw-chips no-print">
          {learner && <button type="button" className="hw-btn" aria-pressed={saved} onClick={bookmark}>{saved?'Bookmarked':'Bookmark this step'}</button>}
          {staff && <button type="button" className="hw-btn" onClick={() => setShowing(here.section ? sections.findIndex((s) => keyOf(s) === keyOf(here.section!)) : 0)}><MonitorUp size={16} aria-hidden="true" /> Show to class</button>}
          {prints && <button type="button" className="hw-btn" onClick={() => void print()}><Printer size={16} aria-hidden="true" /> Print</button>}
        </span></header>
      {saveError && <p role="status">Could not save your place on this device. You can still read the lesson.</p>}
      <TopicLinks t={t} links={body.links} group={now} />
      {teach}
      {staff && t.status !== 'published' && <Note note={{ text: 'This lesson is a draft. Students cannot see it until it is published in Content management.' }} />}
      {store.problem && <Note note={{ text: store.problem, bad: true }} />}
      <div className="ls-lesson">
        <Contents parts={parts} part={part} steps={steps} step={step} link={link} />
        <div className="ls-lesson-main">
          <article className="panel ls-read" aria-label="Read and Learn" ref={top}>
            <div className="ls-where no-print">
              <span>{t.code.startsWith(INTRO) ? introNumber(area?.code ?? '') : t.code}</span><span>Step {step + 1} of {steps.length}</span>
              <progress max={steps.length} value={step + 1} aria-label="How far you are in this lesson" />
            </div>
            <div className="ls-stepbox">{whole ? steps.map(show) : show(here, step)}</div>
            <nav className="ls-turn no-print" aria-label="Previous and next">
              {before ? <Link className="hw-btn" to={before.to} rel="prev"><ArrowLeft size={20} aria-hidden="true" /><span><b>Previous</b><small>{before.title}</small></span></Link> : <span />}
              {after ? <Link className="hw-btn primary" to={after.to} rel="next"><span><b>{step < steps.length - 1 ? 'Next' : 'Next lesson'}</b><small>{after.title}</small></span><ArrowRight size={20} aria-hidden="true" /></Link>
                : <Link className="hw-btn primary" to={`${root}?course=${t.unit}`}><span><b>Finished</b><small>Choose another topic</small></span><ArrowRight size={20} aria-hidden="true" /></Link>}
            </nav>
          </article>
          {teacher}
        </div>
      </div>
      {showing !== undefined && <ShowToClass t={t} sections={sections} title={title} at={showing} onMove={setShowing} onClose={() => setShowing(undefined)} />}
    </LessonQuestions.Provider></LessonTerms.Provider>
  );
}

/** The lessons of this topic. Only the one being read shows its subtopics. */
function Contents({ parts, part, steps, step, link }: { parts: Part[]; part: number; steps: Step[]; step: number; link: (n: number) => string }) {
  const box = useRef<HTMLDetailsElement>(null);
  const shown = steps.flatMap((s, n) => (s.more ? [] : [{ s, n }]));
  const current = shown.filter((x) => x.n <= step).slice(-1)[0]?.n;
  const list = (
    <ol>{parts.map((p, i) => (
      <li key={p.key} className={i === part ? 'open' : ''}>
        <Link to={p.to} aria-current={i === part ? 'page' : undefined}>{p.title}</Link>
        {i === part && <ol>{shown.map(({ s, n }) => <li key={s.key}><Link to={link(n)} aria-current={n === current ? 'step' : undefined}>{s.title}</Link></li>)}</ol>}
      </li>
    ))}</ol>
  );
  return (
    <>
      <nav className="ls-contents no-print" aria-label="In this topic"><b>In this topic</b>{list}</nav>
      <details className="ls-contents small no-print" ref={box} onClick={(e) => { if ((e.target as HTMLElement).closest('a') && box.current) box.current.open = false; }}><summary>In this topic</summary><nav aria-label="In this topic">{list}</nav></details>
    </>
  );
}

/** One section at a time in large type, for a projector. */
function ShowToClass({ t, sections, title, at, onMove, onClose }: { t: Topic; sections: Section[]; title: string; at: number; onMove: (n: number) => void; onClose: () => void }) {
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
      <div className="ls-read" ref={body} tabIndex={0} role="region" aria-label={s.heading}><TopicSection key={s.heading} section={s} level={2} /><Simulations key={'sims-' + keyOf(s)} list={simulationsFor(t.unit, t.code, keyOf(s), sections.map(keyOf))} /></div>
    </dialog>
  );
}
