// The curriculum library: every topic in one place, with something to read,
// words to learn, questions to try and things to make. Teachers also see
// lessons and guidance, which the server never sends to anyone else.
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { AppWindow, ArrowLeft, ArrowRight, Binary, BookOpen, Bug, CircuitBoard, ClipboardList, Code2, Cpu, Database, HardDrive, Lock, MessagesSquare, MonitorSmartphone, Network, PenLine, PenTool, Printer, Scale, Search, ShieldCheck, Terminal, Wifi, Workflow, Zap, type LucideIcon } from 'lucide-react';
import { useWorkspace } from '../data/workspace';
import { useLearning } from '../learning/session';
import { Curriculum as EarlierPage } from '../platform/Public';
import type { ScenarioRow } from '../examprep/content/map';
import { curriculum, message, topicOverview, topicOverviews, useLoad, type Bank, type Body, type Overview } from './api';
import { ChosenBar, SpotMenu, spotKey, useChosen, type Spot } from './CurriculumTools';
import { placeKey } from './questions';
import { useBank } from './Tasks';
import { keepFresh } from './fresh';
import { isAnswered } from './marking';
import { StartButton } from './StartButton';
import { TaskView } from './TaskView';
import { TeachDesign } from './TeachDesign';
import { Simulations } from './Simulations';
import { simulationsFor } from './simulationList';
import { slug } from './TopicBody';
import { INTRO, introNumber, TopicLinks, WholeLesson, type Topic } from './WholeLesson';
import { Note } from './ui';
import '../homework/homework.css';
import './lessons.css';
import './read.css';
import './workspace.css';

type Index = {
  courses: { id: string; stage: string; title: string; unit: string | null }[];
  units: { id: string; course: string; code: string; title: string }[];
  topics: { id: string; unit: string; code: string; title: string }[];
  points: { unit: string; topic: string; code: string; title: string; elements?: string[]; groups?: string[]; page: boolean; questions: number; lessons: number }[];
};
type Point = Index['points'][number];

export default function CurriculumPages() {
  const { pathname } = useLocation();
  const [base, rest] = pathname.split('/curriculum');
  const [, unit, spec, group] = (rest ?? '').split('/').map(decodeURIComponent);
  const root = `${base}/curriculum`;
  useEffect(() => { void keepFresh(); }, [pathname]);
  return <div className="hw ls-curriculum">{unit && spec?.startsWith(INTRO) ? <IntroPage key={spec} topic={spec.slice(INTRO.length)} root={root} /> : unit && spec ? <TopicPage key={unit + spec} unit={unit} spec={spec} group={group} root={root} /> : <LibraryIndex root={root} />}</div>;
}

const COURSE = 'itcraft.curriculum.unit';
/** A picture for each topic. A topic that is not here gets the book. */
const ICONS: Record<string, LucideIcon> = {
  'r050-ta1': PenTool, 'r050-ta2': MonitorSmartphone, 'r050-ta3': Database, 'r050-ta4': ShieldCheck, 'r050-ta5': MessagesSquare, 'r050-ta6': Wifi,
  '1.1': Cpu, '1.2': HardDrive, '1.3': Network, '1.4': Lock, '1.5': AppWindow, '1.6': Scale,
  '2.1': Workflow, '2.2': Code2, '2.3': Bug, '2.4': CircuitBoard, '2.5': Terminal,
  'ks3-data': Binary, 'ks3-logic': CircuitBoard, 'ks3-databases': Database,
};
const count = (n: number, one: string) => `${n} ${n === 1 ? one : one + 's'}`;
const total = (list: Point[]) => list.reduce((n, p) => n + p.questions, 0);
/** A page with groups (1.1) is several lessons. */
const lessonsIn = (list: Point[]) => list.reduce((n, p) => n + (p.groups?.length || 1), 0);

/** Teachers also get actions and tick boxes. Nobody else loads the bank. */
function LibraryIndex({ root }: { root: string }) {
  return root.startsWith('/teacher') ? <TeacherIndex root={root} /> : <Topics root={root} />;
}
function TeacherIndex({ root }: { root: string }) {
  const { bank } = useBank();
  return <><Topics root={root} bank={bank} />{bank && <ChosenBar bank={bank} />}</>;
}
function Topics({ root, bank }: { root: string; bank?: Bank }) {
  const { client } = useLearning();
  const { data, error } = useLoad<Index>(() => curriculum<Index>(client), 'index');
  const intros = useIntros();
  const begins = (id: string) => (intros.some((o) => o.topic === id) ? 1 : 0);
  const [params] = useSearchParams();
  const [find, setFind] = useState('');
  const asked = params.get('course');
  const { storage } = useWorkspace();
  let unit = asked ?? '';
  try { if(!unit) unit = storage.getItem(COURSE) ?? ''; } catch { /* Storage may be disabled. */ }
  const topicId = params.get('topic');
  useEffect(() => {
    try { if (asked && data?.units.some(u=>u.id===asked)) storage.setItem(COURSE, asked); }
    catch { /* The course in the URL still works without browser storage. */ }
  }, [asked,data,storage]);
  useEffect(() => { document.title = 'Curriculum library · ITCraft Lab'; }, []);
  // Until the library is set up on the server, keep the page that was here.
  if (error) return <EarlierPage personal={root.startsWith('/dashboard')} />;
  if (!data) return <p role="status">Loading the curriculum…</p>;
  const at = data.units.find((u) => u.id === unit) ?? data.units.find((u) => u.id === 'j277-p1') ?? data.units[0];
  const pointsOf = (t: Index['topics'][number]) => data.points.filter((p) => p.unit === t.unit && p.topic === t.id);
  const topics = data.topics.filter((t) => t.unit === at?.id && pointsOf(t).length > 0);
  const open = topics.findIndex((t) => t.id === topicId);
  const words = find.trim().toLowerCase();
  const found = words ? data.points.filter((p) => `${p.code} ${p.title} ${(p.elements ?? []).join(' ')} ${data.topics.find((t) => t.id === p.topic)?.title}`.toLowerCase().includes(words)) : undefined;
  const to = (t: Index['topics'][number]) => `${root}?course=${t.unit}&topic=${encodeURIComponent(t.id)}`;
  const stages = [...new Set(data.courses.map((c) => c.stage))];

  if (!found && open >= 0) {
    const t = topics[open];
    const Icon = ICONS[t.id] ?? BookOpen;
    const points = pointsOf(t);
    const before = topics[open - 1], after = topics[open + 1];
    return (
      <div className="ls-tone" data-tone={open % 6}>
        <Link to={`${root}?course=${t.unit}`} className="hw-quiet"><ArrowLeft size={15} aria-hidden="true" /> All topics</Link>
        <header className="ls-banner"><span className="ls-icon"><Icon size={34} aria-hidden="true" /></span><div><small>{nameOf(t)}</small><h1>{t.title}</h1><p>{count(lessonsIn(points) + begins(t.id), 'lesson')}. Choose one to start.</p></div>
          {bank && <SpotMenu s={{ key: placeKey.topic(t.id), title: t.title, unit: t.unit, topic: t.id, url: `${root}/${t.unit}/${INTRO}${t.id}`, page: false }} bank={bank} label="Teach this topic" className="hw-btn primary" />}</header>
        {bank && <p className="ls-soft">Tick subtopics to plan a lesson, assessment or game on several at once.</p>}
        <ol className="lib-list">{introLine(t, intros, root, !!bank)}{points.flatMap((p) => lines(p, root, undefined, bank))}</ol>
        <nav className="ls-turn" aria-label="Other topics">
          {before ? <Link className="hw-btn" to={to(before)}><ArrowLeft size={20} aria-hidden="true" /><span><b>Previous topic</b><small>{before.title}</small></span></Link> : <span />}
          {after ? <Link className="hw-btn" to={to(after)}><span><b>Next topic</b><small>{after.title}</small></span><ArrowRight size={20} aria-hidden="true" /></Link> : <span />}
        </nav>
      </div>
    );
  }
  return (
    <>
      <header className="hw-head"><div><h1>Curriculum library</h1><p>Choose a topic to read, practise and revise.</p></div>
        <label className="ls-find"><Search size={18} aria-hidden="true" /><span className="sr-only">Find a topic</span><input type="search" placeholder="Find a topic" value={find} onChange={(e) => setFind(e.target.value)} /></label></header>
      {found ? (found.length ? <ol className="lib-list">{found.slice(0, 40).flatMap((p) => lines(p, root, data.units.find((u) => u.id === p.unit)?.title, bank))}</ol> : <section className="panel"><p>No topic matches. Try a shorter word.</p></section>) : (
        <>
          <nav className="ls-courses" aria-label="Courses">{stages.map((s) => <section key={s} aria-label={s}><small>{s}</small><span>{data.courses.filter((c) => c.stage === s).flatMap((c) => data.units.filter((u) => u.course === c.id).map((u) => (
            <Link key={u.id} to={`${root}?course=${u.id}`} replace aria-current={u.id === at?.id ? 'true' : undefined}>{c.id === 'ks3' ? c.title : `${c.title.split(' ')[0]} ${u.code}`}</Link>
          )))}</span></section>)}</nav>
          {at && <h2>{at.title}</h2>}
          <ul className="lib-cards">{topics.map((t, i) => {
            const Icon = ICONS[t.id] ?? BookOpen;
            const points = pointsOf(t);
            return (
              <li key={t.id}><Link to={to(t)} className="lib-card ls-tone" data-tone={i % 6}>
                <span className="ls-icon"><Icon size={30} aria-hidden="true" /></span>
                <small>{nameOf(t)}</small><h3>{t.title}</h3>
                <p><span>{count(lessonsIn(points) + begins(t.id), 'lesson')}</span>{total(points) > 0 && <span>{count(total(points), 'question')}</span>}<ArrowRight size={18} aria-hidden="true" /></p>
              </Link></li>
            );
          })}</ul>
        </>
      )}
    </>
  );
}

/** Which topics have an introduction this reader may open. */
type Intros = { topic: string; title: string; status: string }[];
function useIntros(): Intros {
  const { client } = useLearning();
  const { data } = useLoad<Intros | null>(() => topicOverviews(client).catch(() => []), 'intros');
  return data ?? [];
}
/** The introduction is the first lesson in the list, numbered 1.3.0 before 1.3.1. */
function introLine(t: { id: string; unit: string; code: string }, intros: Intros, root: string, pick: boolean) {
  const o = intros.find((x) => x.topic === t.id);
  if (!o) return null;
  return <li key={INTRO + t.id} className={pick ? 'pick' : undefined}>{pick && <span className="lib-tick" aria-hidden="true" />}<Link to={`${root}/${t.unit}/${INTRO}${t.id}`}><b>{introNumber(t.code)}</b><span><strong>{o.title}</strong><small>Introduction · {o.status === 'published' ? 'Start here' : 'Draft, only you can see this'}</small></span><ArrowRight size={20} aria-hidden="true" /></Link></li>;
}
function IntroPage({ topic, root }: { topic: string; root: string }) {
  const { client } = useLearning();
  const { data: o, error, load } = useLoad<Overview | null>(() => topicOverview(client, topic), topic);
  const { data: index } = useLoad<Index>(() => curriculum<Index>(client), 'index');
  const [problem, setProblem] = useState('');
  if (error) return <Note note={{ text: error, bad: true }} />;
  if (o === undefined || !index) return <p role="status">Opening the introduction…</p>;
  const back = <Link to={`${root}?course=${o?.unit ?? ''}&topic=${encodeURIComponent(topic)}`} className="hw-quiet no-print"><ArrowLeft size={15} aria-hidden="true" /> {o?.topic_title ?? 'Curriculum library'}</Link>;
  if (!o) return <>{back}<h1>Introduction not found</h1></>;
  const code = INTRO + topic;
  const points = index.points.filter((p) => p.unit === o.unit && p.topic === topic).map((p) => ({ code: p.code, title: p.title, page: p.page }));
  const t: Topic = {
    unit: o.unit, code, title: o.title, topic, course: index.units.find((u) => u.id === o.unit)?.course ?? '', elements: [], body: o.body, status: o.status, practice: [],
    area: { code: o.code, title: o.topic_title, points: [{ code, title: `${introNumber(o.code)} Introduction`, page: true }, ...points] }, terms: o.terms, checks: o.checks,
  };
  const publish = async () => {
    const { error: failed } = (await client?.rpc('overview_admin', { action: 'status', payload: { topic, status: 'published' } })) ?? { error: { message: 'Not connected.' } };
    if (failed) setProblem(failed.message); else await load();
  };
  const teacher = o.status !== 'published' ? <section className="panel ls-private no-print"><p>This introduction is a draft. Students cannot see it yet.</p>{problem && <Note note={{ text: problem, bad: true }} />}<p><button type="button" className="hw-btn primary" onClick={() => { if (confirm('Publish this introduction for everyone?')) void publish(); }}>Publish the introduction</button></p></section> : undefined;
  return <WholeLesson t={t} root={root} back={back} teacher={teacher} />;
}

/** OCR's own code, where the topic has one that people use. */
const nameOf = (t: { code: string }) => (/^\d/.test(t.code) ? `Topic ${t.code}` : /^TA\d/.test(t.code) ? t.code.replace('TA', 'Topic area ') : 'Topic');

function lines(p: Point, root: string, unit?: string, bank?: Bank) {
  const path = `${root}/${p.unit}/${encodeURIComponent(p.code)}`;
  const spot = (title: string, url: string, group?: string): Spot => ({ key: spotKey(bank!, p, group), title, unit: p.unit, topic: p.topic, code: p.code, url, page: p.page });
  if (p.groups?.length) return p.groups.map((g) => <li key={p.unit + p.code + g} className={bank && 'pick'}>{bank && <Pick s={spot(g, `${path}/${slug(g)}`, g)} />}<Link to={`${path}/${slug(g)}`}><b>{p.code}</b><span><strong>{g}</strong><small>{[unit, 'Read and Learn'].filter(Boolean).join(' · ')}</small></span><ArrowRight size={20} aria-hidden="true" /></Link>{bank && <SpotMenu s={spot(g, `${path}/${slug(g)}`, g)} bank={bank} />}</li>);
  const facts = [unit, p.page && 'Read and Learn', p.questions > 0 && count(p.questions, 'question'), p.lessons > 0 && count(p.lessons, 'lesson')].filter(Boolean).join(' · ') || (p.elements?.length ? 'What you need to know' : 'Coming soon');
  return [<li key={p.unit + p.code} className={bank && 'pick'}>{bank && <Pick s={spot(p.title, path)} />}<Link to={path}><b>{p.code}</b><span><strong>{p.title}</strong><small>{facts}</small></span><ArrowRight size={20} aria-hidden="true" /></Link>{bank && <SpotMenu s={spot(p.title, path)} bank={bank} />}</li>];
}
function Pick({ s }: { s: Spot }) {
  const chosen = useChosen();
  return <label className="lib-tick"><input type="checkbox" checked={chosen.has(s.key)} onChange={() => chosen.flip(s)} /><span className="sr-only">Choose {s.title}</span></label>;
}

function TopicPage({ unit, spec, group, root }: { unit: string; spec: string; group?: string; root: string }) {
  const { client } = useLearning();
  const { data: t, error } = useLoad<Topic | null>(() => curriculum<Topic | null>(client, unit, spec), unit + spec);
  const intros = useIntros();
  useEffect(() => { if (t && !t.body) document.title = `${t.title} · ITCraft Lab`; }, [t]);
  if (error) return <Note note={{ text: error, bad: true }} />;
  if (t === undefined) return <p role="status">Opening the topic…</p>;
  const back = <Link to={t ? `${root}?course=${t.unit}&topic=${encodeURIComponent(t.topic)}` : root} className="hw-quiet no-print"><ArrowLeft size={15} aria-hidden="true" /> {t?.area?.title ?? 'Curriculum library'}</Link>;
  if (!t) return <>{back}<h1>Topic not found</h1></>;
  const practice = t.practice.length > 0 && !t.body?.continuous ? <Practice ids={t.practice} /> : undefined;
  const teacher = t.guidance && <TeacherPart t={t} group={group} root={root} />;
  const teach = t.guidance && group && <TeachDesign name={group} />;
  const sims = simulationsFor(t.unit, t.code);
  if (t.body) {
    // Previous from the first lesson leads back to the introduction.
    const starts = !!t.area && intros.some((o) => o.topic === t.topic);
    const whole = starts ? { ...t, area: { ...t.area!, points: [{ code: INTRO + t.topic, title: `${introNumber(t.area!.code)} Introduction`, page: true }, ...t.area!.points] } } : t;
    return <WholeLesson t={whole} group={group} root={root} back={back} teach={teach} teacher={teacher} practice={practice} />;
  }
  return (
    <>
      <header className="hw-head"><div>{back}<h1>{t.title}</h1><p className="ls-soft">{t.code}</p></div></header>
      <TopicLinks t={t} />
      {teacher}
      <section className="panel"><h2>What you need to know</h2>{t.elements.length ? <ul className="ls-points">{t.elements.map((e) => <li key={e}>{e}</li>)}</ul> : <p>The reading for this topic is not ready yet. You can still practise it below.</p>}</section>
      {sims.length > 0 && <section className="panel"><Simulations list={sims} level={2} /></section>}
      {practice}
    </>
  );
}

/** Five questions at a time. Nothing here is sent to a teacher. */
function Practice({ ids }: { ids: string[] }) {
  const { client } = useLearning();
  const [locked, setLocked] = useState(false);
  useEffect(() => setLocked(false), [client]);
  const here = useLocation();
  const [round, setRound] = useState(0);
  const [rows, setRows] = useState<Body[]>();
  const [at, setAt] = useState(0);
  const [given, setGiven] = useState<any>();
  const [shown, setShown] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const order = useMemo(() => [...ids].sort(() => Math.random() - 0.5), [ids]);
  const size = 5;
  async function begin(n: number) {
    setBusy(true);
    setError('');
    try {
      const pick = order.slice((n * size) % order.length, ((n * size) % order.length) + size);
      const { data, error: failed } = (await client?.rpc('examprep_questions', { ids: pick })) ?? { data: null, error: true };
      if (failed || !data) throw new Error('The questions could not be loaded. Check your connection and try again.');
      if (!data.member && data.questions.length < pick.length) return setLocked(true);
      const contexts = new Map((data.scenarios as (ScenarioRow & { id: string })[]).map((s) => [s.id, s]));
      const list = (data.questions as Body[]).map((q) => ({ ...q, context: q.scenario ? contexts.get(q.scenario) : undefined }));
      if (!list.length) throw new Error(data.limited ? 'You have opened today’s limit of questions. Come back tomorrow.' : 'These questions are not available just now.');
      setRows(list);
      setRound(n);
      setAt(0);
      setGiven(undefined);
      setShown(false);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  const row = rows?.[at];
  return (
    <section className="panel ls-practice no-print" aria-label="Practice"><header className="hw-head"><h2>Check what you know</h2>{row && <span className="ls-soft">{at + 1} of {rows!.length}</span>}</header>
      {error && <p className="hw-alert" role="alert">{error}</p>}
      {locked ? <p>Practice questions need a student account. <Link to="/login" state={{ destination: here }}>Sign in</Link> or <Link to="/join">join with a class code</Link>.</p>
      : !row ? <p className="hw-chips"><button type="button" className="action primary" disabled={busy} onClick={() => void begin(round)}><BookOpen size={16} /> {busy ? 'Loading…' : 'Try some questions'}</button><span className="ls-soft">Just for you. Your teacher does not see this.</span></p> : (
        <>
          <TaskView key={row.id} task={{ id: row.id ?? '', kind: 'question', body: row, marks: row.marks }} response={given} shown={shown} explained={shown} onChange={setGiven} />
          <p className="hw-chips">{!shown ? <button type="button" className="action primary" disabled={!isAnswered({ kind: 'question', body: row }, given)} onClick={() => setShown(true)}>Check my answer</button>
            : at < rows!.length - 1 ? <button type="button" className="action primary" onClick={() => { setAt(at + 1); setGiven(undefined); setShown(false); }}>Next <ArrowRight size={16} /></button>
              : <><b>That is the end of this set.</b>{ids.length > size && <button type="button" className="hw-btn primary" disabled={busy} onClick={() => void begin(round + 1)}>More questions</button>}</>}</p>
        </>
      )}
    </section>
  );
}

function TeacherPart({ t, group, root }: { t: Topic; group?: string; root: string }) {
  const { bank } = useBank();
  const name = t.body?.sections.find((s) => s.group && slug(s.group) === group)?.group;
  const spot: Spot | undefined = bank && { key: spotKey(bank, t, name), title: name ?? t.title, unit: t.unit, topic: t.topic, code: t.code, url: `${root}/${t.unit}/${encodeURIComponent(t.code)}${name ? '/' + slug(name) : ''}`, page: !!t.body };
  const g = t.guidance!;
  return (
    <section className="panel ls-private no-print" aria-label="For teachers"><header className="hw-head"><h2>For teachers</h2><span className="ls-soft">Students do not see this box.</span></header>
      <p className="hw-chips"><Link className="hw-btn primary" to={`/teacher/do-now?unit=${t.unit}&spec=${encodeURIComponent(t.code)}`}><Zap size={16} /> Do Now on this topic</Link>
        <Link className="hw-btn" to={`/teacher/assessments?new&unit=${t.unit}&specs=${encodeURIComponent(t.code)}`}><ClipboardList size={16} /> Create assessment</Link>
        {bank && spot && <SpotMenu s={spot} bank={bank} label="More actions" />}
        <Link className="hw-btn" to="/teacher/whiteboard"><PenLine size={16} /> Class whiteboard</Link></p>
      {t.body?.sections.some((s) => s.blocks?.some((b) => b.type === 'practical_challenge')) && <p className="ls-soft">To set a DesignCraft challenge, add it to a lesson: My lessons, Edit, Add a task, Open a Craft.</p>}
      {!!t.lessons?.length && <><h3>Lessons</h3><ul className="hw-list">{t.lessons.map((l) => <li key={l.id}><div><Link to={'/teacher/lessons/edit/' + l.id}><b>{l.title}</b></Link><small>{[l.year_group, `${l.minutes} min`, l.library ? 'Ready-made' : 'My lesson'].filter(Boolean).join(' · ')}</small></div><Link className="hw-btn" to={'/teacher/lessons/print/' + l.id}><Printer size={16} /> Worksheet</Link><StartButton lesson={l.id} /></li>)}</ul></>}
      {(!!g.misconceptions?.length || !!g.teaching?.length || !!t.families?.length) && <details><summary>Teaching advice</summary>
        {!!g.misconceptions?.length && <><h3>Common misconceptions</h3><ul className="ls-points">{g.misconceptions.map((m) => <li key={m}>{m}</li>)}</ul></>}
        {!!g.teaching?.length && <><h3>How to teach it</h3><ul className="ls-points">{g.teaching.map((m) => <li key={m}>{m}</li>)}</ul></>}
        {!!t.families?.length && <><h3>Diagnostic questions</h3><ul className="ls-points">{t.families.map((f) => <li key={f.id}><b>{f.title}.</b> Finds: {f.misconception}</li>)}</ul></>}</details>}
    </section>
  );
}
