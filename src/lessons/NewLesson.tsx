// Planning a lesson: what it covers, who it is for and what it starts from.
// A class and a date are optional, so a lesson can be made for later.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessons, useLessons, type FullLesson, type LessonRow } from './api';
import { LESSONS, lessonBlocks, withAims } from './canvas/templates';
import type { Design } from './canvas/doc';
import { aimsFor, useAims } from './aims';
import { LessonFields, type Plan } from './LessonFields';
import { cloneBlock, mins, totalMinutes, type Block } from './model';
import { aboutPlaces, placeKey, placesFrom } from './questions';
import { placesIn } from './assessments/QuestionBank';
import { PlaceTree } from './Retrieval';
import { ImportDialog } from './studio/Import';
import { useClasses } from './start';
import { useBank } from './Tasks';
import { isoDay } from './Timetable';
import { Dialog, Note, useAction } from './ui';
import './mylessons.css';
import './workspace.css';

type Source = { kind: 'blank' } | { kind: 'structure'; id: string } | { kind: 'lesson'; row: LessonRow } | { kind: 'file'; name: string; list: Block[] };

export default function NewLesson() {
  const { client } = useLearning();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { bank } = useBank();
  const { data: classes } = useClasses();
  const { data: rows } = useLessons<LessonRow[]>(client, 'list');
  const { busy, note, run } = useAction();
  const [plan, setPlan] = useState<Plan>(() => ({ title: params.get('title') ?? '', year_group: '', course: null, unit: params.get('unit'), specs: [], minutes: 50, details: {} }));
  const [source, setSource] = useState<Source>({ kind: 'structure', id: 'full' });
  const [cls, setCls] = useState<string[]>(() => (params.get('class') ? [params.get('class')!] : []));
  const [date, setDate] = useState(params.get('date') ?? '');
  const [period, setPeriod] = useState(params.get('period') ?? '');
  const [pop, setPop] = useState<'' | 'file' | 'lesson'>('');
  const [find, setFind] = useState('');
  useEffect(() => { document.title = 'Plan a lesson · ITCraft Lab'; }, []);
  // Arriving from a topic, a report or a class brings its content along.
  const asked = params.toString();
  useEffect(() => {
    if (!bank) return;
    const p = placesIn(new URLSearchParams(asked));
    if (!p.length) return;
    const a = aboutPlaces(p, bank), first = bank.subtopics.find((s) => s.id === a.subtopics[0])?.title ?? bank.specs.find((s) => s.unit === a.unit && s.code === a.specs[0])?.title ?? bank.topics.find((t) => t.id === a.topics[0])?.title;
    setPlan((x) => ({ ...x, unit: a.unit, course: a.course, specs: a.specs, title: x.title || first || '', details: { ...x.details, topics: a.topics, subtopics: a.subtopics } }));
  }, [bank, asked]);
  const put = (p: Partial<Plan>) => setPlan((x) => ({ ...x, ...p }));
  /** Prepared lessons on the same content come first. */
  const near = useMemo(() => {
    const score = (l: LessonRow) => (l.unit !== plan.unit ? 0 : l.details?.subtopics?.some((s) => plan.details?.subtopics?.includes(s)) ? 3 : l.specs.some((s) => plan.specs.includes(s)) ? 2 : 0);
    return (rows ?? []).filter((l) => (l.kind === 'lesson' || l.kind === 'template') && !l.shared && !l.assess && l.blocks > 0).map((l) => ({ l, n: score(l) })).sort((a, b) => b.n - a.n);
  }, [rows, plan.unit, plan.specs, plan.details]);
  const fits = near.filter((x) => x.n > 0 && x.l.library).slice(0, 3);
  const slot = params.get('slot');
  const why = !plan.title.trim() ? 'Give the lesson a title.' : date && !cls.length && !slot ? 'Choose a class for that date, or clear the date.' : '';

  async function create() {
    const row = await run('save', async () => {
      let list: Block[] = [], design: Design = {};
      if (source.kind === 'structure') list = lessonBlocks(LESSONS.find((l) => l.id === source.id)!);
      if (source.kind === 'file') list = source.list;
      if (source.kind === 'lesson') { const full = await lessons<FullLesson>(client, 'get', { id: source.row.id }); list = full.list.map(cloneBlock); design = full.design ?? {}; }
      const r = await lessons<LessonRow>(client, 'save', { ...plan, details: { ...plan.details, ...(source.kind === 'structure' || source.kind === 'blank' ? { ready: false } : {}) }, title: plan.title.trim(), kind: 'lesson', design, list: withAims(list, plan.details?.objectives ?? [], plan.details?.criteria ?? []) });
      if (slot) await lessons(client, 'schedule_save', { id: slot, lesson_id: r.id, date: date || isoDay(), period });
      else if (cls.length && date) await lessons(client, 'schedule_save', { classes: cls, lesson_id: r.id, date, period });
      return r;
    });
    if (row) navigate('/teacher/lessons/edit/' + row.id + '?view=plan', { replace: true });
  }
  const option = (on: boolean, name: string, about: string, go: () => void) => <label key={name}><input type="radio" name="start" checked={on} onChange={go} onClick={() => on && go()} /><span><b>{name}</b><small>{about}</small></span></label>;
  return (
    <div className="hw tw lf">
      <header className="hw-head"><div><Link to="/teacher/lessons" className="hw-quiet"><ArrowLeft size={15} /> My Lessons</Link><h1>Plan a lesson</h1></div></header>
      <Note note={note} />
      <section className="panel" aria-label="What it covers"><h2>What it covers</h2><LessonFields fresh value={plan} onChange={put} key={plan.unit && asked ? 'asked' : 'fresh'} /></section>
      <section className="panel" aria-label="When and who"><h2>When and who</h2><p className="ls-soft">Optional. You can schedule it later.</p>
        <div className="hw-row"><fieldset className="lf-classes"><legend>Class</legend>{classes?.length ? classes.map((c) => <label key={c.id} className="ls-tick"><input type="checkbox" disabled={!!slot} checked={cls.includes(c.id)} onChange={() => setCls(cls.includes(c.id) ? cls.filter((x) => x !== c.id) : [...cls, c.id])} /> {c.name}</label>) : classes && <span className="ls-soft">No classes yet.</span>}</fieldset>
          <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label><label>Period or time<input value={period} maxLength={20} placeholder="Such as P3" onChange={(e) => setPeriod(e.target.value)} /></label></div></section>
      <section className="panel" aria-label="Start from"><h2>Start from</h2>
        <fieldset className="as-ways">
          {option(source.kind === 'structure' && source.id === 'full', 'A full lesson sequence', 'Do Now, introduction, I Do, We Do, check, You Do, plenary, homework', () => setSource({ kind: 'structure', id: 'full' }))}
          {fits.map(({ l }) => option(source.kind === 'lesson' && source.row.id === l.id, l.title, `Prepared lesson, ${mins(l.planned)}`, () => setSource({ kind: 'lesson', row: l })))}
          {option(source.kind === 'structure' && source.id !== 'full', source.kind === 'structure' && source.id !== 'full' ? LESSONS.find((l) => l.id === source.id)!.name : 'Another structure', 'Explicit instruction, practical, revision and more', () => setSource({ kind: 'structure', id: source.kind === 'structure' && source.id !== 'full' ? source.id : 'explicit' }))}
          {option(source.kind === 'lesson' && !fits.some((x) => x.l.id === source.row.id), source.kind === 'lesson' && !fits.some((x) => x.l.id === source.row.id) ? source.row.title : 'One of my lessons or templates', 'You get a copy to change', () => setPop('lesson'))}
          {option(source.kind === 'file', source.kind === 'file' ? source.name : 'A PowerPoint or PDF', source.kind === 'file' ? `${source.list.length} slides, ${mins(totalMinutes(source.list))}` : 'Your slides, notes and click-to-reveal answers', () => setPop('file'))}
          {option(source.kind === 'blank', 'A blank lesson', 'Add activities one at a time', () => setSource({ kind: 'blank' }))}
        </fieldset>
        {source.kind === 'structure' && source.id !== 'full' && <label>Structure<select value={source.id} onChange={(e) => setSource({ kind: 'structure', id: e.target.value })}>{LESSONS.filter((l) => l.id !== 'full').map((l) => <option key={l.id} value={l.id}>{l.name}: {l.about}</option>)}</select></label>}
      </section>
      <p className="ls-row ls-sticky lf-go"><span className="ls-soft">{why}</span><button type="button" className="action primary" disabled={!!busy || !!why} onClick={() => void create()}>{busy ? 'Saving…' : 'Create and plan activities'} <ArrowRight size={17} /></button></p>
      {pop === 'file' && <ImportDialog verb="Use these slides" onClose={() => setPop('')} onDone={(list, name) => { setSource({ kind: 'file', list, name }); if (!plan.title.trim()) put({ title: name.slice(0, 120) }); setPop(''); }} />}
      {pop === 'lesson' && <Dialog title="Start from a lesson" onClose={() => setPop('')}><label>Find a lesson<input type="search" value={find} onChange={(e) => setFind(e.target.value)} /></label>
        <ul className="ls-pick">{near.filter(({ l }) => l.title.toLowerCase().includes(find.trim().toLowerCase())).slice(0, 40).map(({ l }) => <li key={l.id}><button type="button" onClick={() => { setSource({ kind: 'lesson', row: l }); setPop(''); }}><span>{l.title}</span><small>{[l.library ? 'Prepared lesson' : l.kind === 'template' ? 'My template' : 'My lesson', mins(l.planned)].join(' · ')}</small></button></li>)}</ul></Dialog>}
    </div>
  );
}

/** Several lessons at once: one for each subtopic, in order, on the same day each week. */
export function LessonSequence() {
  const { client } = useLearning();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { bank } = useBank();
  const { data: classes } = useClasses();
  const { busy, note, run } = useAction();
  const [plan, setPlan] = useState<Plan>({ title: '', year_group: '', course: null, unit: params.get('unit'), specs: [], minutes: 50, details: {} });
  const [cls, setCls] = useState(params.get('class') ?? '');
  const [date, setDate] = useState('');
  const [every, setEvery] = useState(7);
  const [structure, setStructure] = useState('full');
  const aims = useAims();
  useEffect(() => { document.title = 'Lesson sequence · ITCraft Lab'; }, []);
  useEffect(() => {
    if (!bank) return;
    const p = placesIn(params);
    if (p.length) { const a = aboutPlaces(p, bank); setPlan((x) => ({ ...x, unit: a.unit, course: a.course, specs: a.specs, details: { topics: a.topics, subtopics: a.subtopics } })); }
  }, [bank, params]);
  const places = placesFrom({ unit: plan.unit, specs: plan.specs, topics: plan.details?.topics, subtopics: plan.details?.subtopics }, bank);
  const each = useMemo(() => {
    if (!bank) return [];
    const chosen = placesFrom({ unit: plan.unit, specs: plan.specs, subtopics: plan.details?.subtopics }, bank);
    return [...bank.subtopics.map((s) => ({ key: placeKey.subtopic(s.id), title: s.title })), ...bank.specs.map((s) => ({ key: placeKey.spec(s.unit, s.code), title: s.title }))].filter((x) => chosen.includes(x.key));
  }, [bank, plan]);
  const when = (i: number) => { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + i * every); return isoDay(d); };
  async function create() {
    if (!bank) return;
    const ok = await run('save', async () => {
      for (const [i, x] of each.entries()) {
        const a = aboutPlaces([x.key], bank), said = aims && aimsFor([x.key], aims, bank);
        const r = await lessons<LessonRow>(client, 'save', { title: x.title.slice(0, 120), year_group: plan.year_group, course: a.course, unit: a.unit, specs: a.specs, minutes: plan.minutes, kind: 'lesson', folder: plan.title.trim().slice(0, 60), details: { topics: a.topics, subtopics: a.subtopics, ready: false, ...(said && { objectives: said.objectives, criteria: said.criteria, key_questions: said.questions }) }, list: structure ? withAims(lessonBlocks(LESSONS.find((l) => l.id === structure)!), said?.objectives ?? [], said?.criteria ?? []) : [] });
        if (cls && date) await lessons(client, 'schedule_save', { classes: [cls], lesson_id: r.id, date: when(i), period: '' });
      }
      return true;
    });
    if (ok) navigate(cls && date ? '/teacher/lessons?tab=scheduled' : '/teacher/lessons?tab=draft');
  }
  return (
    <div className="hw tw lf">
      <header className="hw-head"><div><Link to="/teacher/lessons" className="hw-quiet"><ArrowLeft size={15} /> My Lessons</Link><h1>Lesson sequence</h1><p>One draft lesson for each subtopic you choose, kept together in a folder.</p></div></header>
      <Note note={note} />
      <section className="panel" aria-label="Content"><h2>Content</h2>
        <div className="hw-row"><label className="grow">Name of the sequence<input value={plan.title} maxLength={60} placeholder="Such as Year 10 Design tools" onChange={(e) => setPlan({ ...plan, title: e.target.value })} /></label>
          <label className="ls-min">Minutes each<input type="number" min={10} max={300} value={plan.minutes} onChange={(e) => setPlan({ ...plan, minutes: Math.max(1, Math.min(300, Number(e.target.value) || 50)) })} /></label>
          <label>Each lesson starts as<select value={structure} onChange={(e) => setStructure(e.target.value)}>{LESSONS.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}<option value="">Blank</option></select></label></div>
        {bank && <PlaceTree bank={bank} places={places} unit={plan.unit ?? undefined} onChange={(p, unit) => { const a = aboutPlaces(p, bank); setPlan({ ...plan, unit, course: null, specs: a.specs, details: { topics: a.topics, subtopics: a.subtopics } }); }} />}</section>
      <section className="panel" aria-label="Dates"><h2>Dates</h2><p className="ls-soft">Optional.</p>
        <div className="hw-row"><label className="grow">Class<select value={cls} onChange={(e) => setCls(e.target.value)}><option value="">No class yet</option>{classes?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>First lesson<input type="date" value={date} disabled={!cls} onChange={(e) => setDate(e.target.value)} /></label><label>Then<select value={every} disabled={!cls} onChange={(e) => setEvery(Number(e.target.value))}><option value={7}>Every week</option><option value={14}>Every two weeks</option><option value={1}>Every day</option></select></label></div></section>
      {each.length > 0 && <section className="panel" aria-label="Lessons"><h2>{each.length} {each.length === 1 ? 'lesson' : 'lessons'}</h2><ol className="ls-plain">{each.map((x, i) => <li key={x.key}>{x.title}{cls && date && <span className="ls-soft"> · {new Date(when(i) + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span>}</li>)}</ol></section>}
      <p className="ls-row ls-sticky lf-go"><span className="ls-soft">{!each.length ? 'Choose the subtopics to teach.' : each.length > 20 ? 'Choose 20 or fewer.' : ''}</span><button type="button" className="action primary" disabled={!!busy || !each.length || each.length > 20} onClick={() => void create()}>{busy ? 'Saving…' : 'Create the lessons'} <ArrowRight size={17} /></button></p>
    </div>
  );
}
