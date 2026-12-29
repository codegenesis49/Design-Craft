// One class, all in one place: what they did last, what comes next, the work
// they have been set and how they are getting on.
import { useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowLeft, CalendarPlus, ChartColumn, ClipboardList, Gamepad2, House, Radio } from 'lucide-react';
import { homework, type ClassRow } from '../homework/api';
import { qualifications, type QualificationId } from '../labs/core/curriculum';
import { useLearning } from '../learning/session';
import { lessons, useLessons, useLoad, type Bank, type ClassHome as Home, type ClassReport, type Report } from '../lessons/api';
import { percent } from '../lessons/marking';
import { CoverageKey, CoverageList } from '../lessons/Planner';
import { StartButton } from '../lessons/StartButton';
import { useBank } from '../lessons/Tasks';
import { longDay, SlotTable } from '../lessons/Timetable';
import { WorkTable } from '../lessons/Assessments';
import { Note } from '../lessons/ui';
import { ClassSettings, Requests, Students as Roll, useClass } from '../classroom/ManageClass';
import { classChanged } from '../classroom/waiting';
import { practise, Students, Topics, Weeks } from './Reports';
import '../homework/homework.css';
import '../lessons/lessons.css';
import '../lessons/workspace.css';

const TABS = [['', 'Overview'], ['students', 'Students'], ['requests', 'Joining requests'], ['assignments', 'Assignments'], ['progress', 'Progress'], ['settings', 'Settings']] as const;
/** Tabs from before still open. */
const MOVED: Record<string, string> = { lessons: '', work: 'assignments', coverage: 'progress', performance: 'progress' };
const day = (at: string) => new Date(at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const count = (n: number, one: string) => `${n} ${n === 1 ? one : one + 's'}`;

export default function ClassHome() {
  const [, , , id, asked = ''] = useLocation().pathname.split('/');
  const tab = MOVED[asked] ?? asked;
  const { client } = useLearning();
  const { bank } = useBank();
  const { data: h, error, load } = useLessons<Home>(client, 'class_home', { id });
  const { data: r } = useLessons<Report>(client, 'report', { class_id: id, days: 120 });
  const { data: rows, load: again } = useLoad<ClassRow[]>(() => homework<ClassRow[]>(client, 'classes'), 'classes');
  const row = rows?.find((c) => c.id === id);
  const { data: roll, error: rollError, load: loadRoll } = useClass(id);
  const reload = async () => { await loadRoll(); classChanged(); };
  useEffect(() => {
    if (!h) return;
    document.title = `${h.name} · ITCraft Lab`;
    void lessons(client, 'seen', { kind: 'class', path: '/teacher/classes/' + h.id, title: h.name }).catch(() => undefined);
  }, [client, h]);
  if (!h) return <div className="hw tw"><Link className="hw-quiet" to="/teacher/classes"><ArrowLeft size={15} /> My Classes</Link>{error ? <Note note={{ text: error, bad: true }} /> : <p role="status">Opening the class…</p>}</div>;
  const live = h.lessons.find((l) => l.status === 'active');
  const next = h.schedule.find((s) => s.status !== 'done' && !s.live);
  const course = h.qualification ? qualifications[h.qualification as QualificationId]?.title : '';
  return (
    <div className="hw tw">
      <header className="hw-head"><div><Link className="hw-quiet" to="/teacher/classes"><ArrowLeft size={15} /> My Classes</Link><h1>{h.name}</h1><p>{[course, (roll || row) && count(roll ? roll.students.filter((s) => s.status === 'approved').length : row!.pupils.length, 'student')].filter(Boolean).join(' · ')}</p></div>
        {live ? <Link className="action primary" to={'/teacher/lessons/live/' + live.id}><Radio size={16} /> Resume {live.title}</Link>
          : next?.lesson_id && next.ready ? <StartButton lesson={next.lesson_id} classId={id} label="Continue teaching" primary {...(next.source === 'plan' ? { planItem: next.id } : { slot: next.id })} />
          : <Link className="action primary" to="/teacher/lessons">Teach a lesson</Link>}</header>
      <nav className="hw-chips cl-acts" aria-label="For this class">
        <Link className="hw-btn" to={'/teacher/lessons/new?class=' + id}><CalendarPlus size={16} /> Plan next lesson</Link>
        <Link className="hw-btn" to={'/teacher/assessments/new?type=homework&class=' + id}><House size={16} /> Set homework</Link>
        <Link className="hw-btn" to={'/teacher/assessments/new?class=' + id}><ClipboardList size={16} /> Create assessment</Link>
        <Link className="hw-btn" to="/teacher/games"><Gamepad2 size={16} /> Host a game</Link>
        <Link className="hw-btn" to={'/teacher/reports?class=' + id}><ChartColumn size={16} /> View report</Link></nav>
      <nav className="ml-tabs tw-tabs" aria-label={h.name}>{TABS.map(([k, name]) => <NavLink key={k} end to={`/teacher/classes/${id}${k && '/' + k}`}>{name}{k === 'requests' && !!roll?.pending && <span className="cr-count">{roll.pending}<span className="sr-only"> waiting</span></span>}</NavLink>)}</nav>
      {['students', 'requests', 'settings'].includes(tab) ? (!roll ? rollError ? <Note note={{ text: rollError, bad: true }} /> : <p role="status">Loading…</p>
          : tab === 'students' ? <Roll c={roll} reload={reload} /> : tab === 'requests' ? <Requests c={roll} reload={reload} /> : <ClassSettings c={roll} reload={reload} reloadList={() => Promise.all([again(), load()])} />)
        : tab === 'assignments' ? <section className="panel"><header className="ls-row"><h2>Assigned work</h2><Link to={'/teacher/assessments?class=' + id}>Dates, exports and more</Link></header>{r ? <WorkTable rows={r.work.filter((w) => w.kind === 'assessment' || w.mode === 'set')} /> : <p role="status">Loading…</p>}</section>
        : tab === 'progress' ? (r ? <>{!!r.pupils.length && <Students r={r} />}<section className="panel"><h2>Progress over time</h2><Weeks rows={r.weeks} /></section><section className="panel"><h2>Topics</h2>{r.topics.length ? <Topics rows={r.topics} cls={id} subs={r.subtopics} /> : <p>Topic results appear after the first marked answers.</p>}</section><Mistakes r={r} id={id} /><Coverage id={id} /></> : <p role="status">Counting the results…</p>)
        : <><Overview h={h} r={r} bank={bank} next={next} /><Lessons h={h} onChange={load} /></>}
    </div>
  );
}

function Overview({ h, r, bank, next }: { h: Home; r?: Report; bank?: Bank; next?: Home['schedule'][number] }) {
  const last = h.lessons.find((l) => l.status === 'ended') ?? h.lessons[0];
  const about = last?.about;
  const unit = bank?.units.find((u) => u.id === (about?.unit ?? next?.unit));
  const topic = about?.subtopics.map((s) => bank?.subtopics.find((x) => x.id === s)?.title).filter(Boolean).slice(0, 2).join(' and ')
    || about?.topics.map((t) => bank?.topics.find((x) => x.id === t)?.title).filter(Boolean)[0]
    || about?.specs.map((s) => bank?.specs.find((x) => x.code === s && x.unit === about.unit)?.title).filter(Boolean)[0];
  const due = r?.work.filter((w) => w.mode === 'set' && w.finished < w.expected && (!w.due_at || Date.parse(w.work_until ?? w.due_at) > Date.now() - 14 * 864e5)) ?? [];
  const support = r?.pupils.filter((p) => p.support) ?? [];
  const recent = r?.weeks[r.weeks.length - 1];
  const facts: [string, React.ReactNode, React.ReactNode?][] = [
    ['Unit', unit ? `${unit.code} ${unit.title}` : 'Not taught yet'], ['Current topic', topic || 'Shown after the first lesson'],
    ['Last lesson', last ? <Link to={'/teacher/lessons/live/' + last.id}>{last.title}</Link> : 'None yet', last && day(last.started_at)],
    ['Next lesson', next ? (next.lesson_id ? <Link to={'/teacher/lessons/edit/' + next.lesson_id}>{next.title}</Link> : next.title) : <Link to={'/teacher/lessons/new?class=' + h.id}>Plan one</Link>, next && [longDay(next.date), next.period, !next.ready && 'not ready'].filter(Boolean).join(' · ')],
  ];
  return (
    <>
      <dl className="cl-facts panel">{facts.map(([k, v, more]) => <div key={k}><dt>{k}</dt><dd>{v}{more && <small>{more}</small>}</dd></div>)}</dl>
      <div className="cl-two">
        <section className="panel"><h2>Outstanding work</h2>{!r ? <p role="status">Loading…</p> : due.length ? <ul className="tw-rows">{due.slice(0, 5).map((w) => <li key={w.id}><Link to={'/teacher/assessments/results/' + w.id}><span><b>{w.title}</b><small>{w.due_at ? `Due ${day(w.due_at)}` : ''}</small></span><span className="tw-num"><b>{w.expected - w.finished}</b> of {w.expected} to come</span></Link></li>)}</ul> : <p>Nothing is outstanding.</p>}</section>
        <section className="panel"><h2>Recent performance</h2>{!r ? <p role="status">Loading…</p> : recent ? <><p><b>{percent(recent.rate)}</b> average in the week of {day(recent.week)}, from {count(recent.answers, 'marked answer')}.</p><Weeks rows={r.weeks.slice(-6)} /></> : <p>Results appear after the first marked answers.</p>}</section>
        {r && <Mistakes r={r} id={h.id} />}
        <section className="panel"><h2>Students needing support</h2>{!r ? <p role="status">Loading…</p> : support.length ? <ul className="tw-rows">{support.slice(0, 6).map((p) => <li key={p.id}><Link to={`/teacher/reports/pupil/${h.id}/${p.id}`}><span><b>{p.name}</b><small>{p.weakest ? 'Weakest: ' + p.weakest.title : ''}</small></span><span className="tw-num">{percent(p.rate)}</span></Link></li>)}</ul> : <p>{r.pupils.length ? 'Nobody has fewer than half their marks over at least four questions.' : <>No students have joined yet. <Link to={`/teacher/classes/${h.id}/settings`}>Share the class code or link</Link></>}</p>}</section>
      </div>
    </>
  );
}
const Mistakes = ({ r, id }: { r: Report; id: string }) => (
  <section className="panel"><h2>Misconceptions</h2>{r.misconceptions.length ? <ul className="tw-next">{r.misconceptions.slice(0, 5).map((m) => <li key={m.id}><div><b>{m.text}</b><small>{m.title} · {count(m.pupils, 'student')} lost marks</small></div><Link className="hw-btn" to={practise(m, id)}>Practise</Link></li>)}</ul> : <p>None found. One is listed when at least four answers on the same idea were marked and most lost marks.</p>}</section>
);
function Lessons({ h, onChange }: { h: Home; onChange: () => Promise<unknown> }) {
  return (
    <>
      <section className="panel"><header className="ls-row"><h2>Coming up</h2><Link className="hw-btn" to={'/teacher/lessons/new?class=' + h.id}><CalendarPlus size={16} /> Plan a lesson</Link></header>
        {h.schedule.length ? <SlotTable slots={h.schedule} classes={false} onChange={onChange} /> : <p>Nothing is scheduled for this class.</p>}</section>
      <section className="panel"><h2>Taught</h2>{h.lessons.length ? <ul className="tw-rows">{h.lessons.map((l) => <li key={l.id}><Link to={'/teacher/lessons/live/' + l.id}><span><b>{l.title}</b><small>{day(l.started_at)}</small></span><span className="tw-num">{l.status === 'active' ? 'Live now' : `${l.people} took part`}</span></Link></li>)}</ul> : <p>Lessons you teach to this class are listed here with their answers.</p>}</section>
    </>
  );
}
function Coverage({ id }: { id: string }) {
  const { client } = useLearning();
  const { data, error } = useLessons<ClassReport>(client, 'class', { id });
  if (!data) return error ? <Note note={{ text: error, bad: true }} /> : <p role="status">Loading…</p>;
  const taught = data.coverage.filter((c) => c.state === 'taught').length;
  return <section className="panel"><h2>Curriculum coverage</h2>{data.coverage.length ? <><p>{taught} of {count(data.coverage.length, 'specification point')} taught to this class. Other classes have their own record.</p><CoverageKey /><CoverageList rows={data.coverage} /></> : <p>Plan or teach a lesson to see coverage.</p>}</section>;
}
