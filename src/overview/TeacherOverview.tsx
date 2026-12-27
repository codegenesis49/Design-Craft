// The teacher's first page: what is happening now, what is next and who needs
// help. Everything is counted from the teacher's own records, and a part with
// nothing to show says what would fill it.
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CirclePlay, ClipboardCheck, ClipboardList, PenLine, Radio, Users, Zap } from 'lucide-react';
import { classroomEnabled, useLearning } from '../learning/session';
import { useCatchUp } from '../lessons/autoMark';
import { useLessons, type Desk } from '../lessons/api';
import { SetLine } from '../lessons/Assessments';
import { Rate } from '../lessons/ClassReport';
import { percent } from '../lessons/marking';
import { shortDay } from '../lessons/Planner';
import { StartButton } from '../lessons/StartButton';
import { practise } from '../teacher/Reports';
import { useSessions } from '../teacher/SessionActivity';
import { assignmentStats, type ClassData } from './metrics';
import '../homework/homework.css';
import '../lessons/lessons.css';
import '../lessons/workspace.css';
import './overview.css';

const QUICK = [
  ['/teacher/lessons', 'Teach a lesson', CirclePlay, 'violet'], ['/teacher/assessments?new', 'Set assessment', ClipboardCheck, 'sky'],
  ['/teacher/whiteboard', 'Open whiteboard', PenLine, 'teal'], ['/teacher/games', 'Host a game', Zap, 'orange'],
] as const;
const ago = (at: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60_000));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 60 * 24 ? `${Math.round(m / 60)} h ago` : new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

type Props = { data?: ClassData; status: ReactNode; refresh: () => Promise<void> };
export function TeacherOverview({ data: older, status }: Props) {
  const { client } = useLearning();
  const { data, error, load } = useLessons<Desk>(client, 'desk');
  useCatchUp(client, data?.to_mark, load);
  const feed = useSessions();
  const open = feed?.rows.filter((r) => r.active) ?? [];
  const classes = data?.classes ?? [];
  const known = classes.filter((c) => c.rate !== null || c.taught > 0);
  const weak = classes.flatMap((c) => (c.weakest && c.weakest.rate < 0.6 ? [{ ...c.weakest, cls: c }] : []));
  const support = classes.flatMap((c) => c.support.map((p) => ({ ...p, cls: c })));
  const fresh = data && !classes.length;
  return (
    <div className="tw tw-desk hw">
      <h1>Teacher dashboard</h1>
      <nav className="tw-quick" aria-label="Quick actions">{QUICK.map(([to, name, Icon, tone]) => <Link key={to} to={to} data-tone={tone}><Icon size={26} aria-hidden="true" /><b>{name}</b></Link>)}</nav>
      {error && <p className="hw-alert" role="alert">{error} <button type="button" className="hw-quiet" onClick={() => void load()}>Try again</button></p>}
      {(!!data?.live.length || open.length > 0) && (
        <section className="panel tw-now" aria-label="Happening now"><h2><Radio size={20} aria-hidden="true" /> Happening now</h2><ul className="tw-rows">
          {data?.live.map((s) => <li key={s.id}><Link to={'/teacher/lessons/live/' + s.id}><span><b>{s.title}</b><small>{[s.kind === 'lesson' ? 'Lesson' : s.kind === 'do_now' ? 'Do Now' : 'Assessment', s.class ?? 'No class', `code ${s.code}`].join(' · ')}</small></span><span className="hub-live">Resume</span><ArrowRight size={17} aria-hidden="true" /></Link></li>)}
          {open.map((r) => <li key={r.id}><Link to={r.to}><span><b>{r.title}</b><small>{r.type} · {r.participants} joined</small></span><span className="hub-live">Resume</span><ArrowRight size={17} aria-hidden="true" /></Link></li>)}
        </ul></section>
      )}
      {!data && !error && <p role="status">Loading your day…</p>}
      {fresh && (
        <section className="panel" aria-label="Get started"><h2>Get started</h2><ol className="tw-steps">
          <li><div><b>Make your first class</b><small>Share its link so pupils can join with their own accounts.</small></div><Link className="hw-btn primary" to="/teacher/classes">Make a class</Link></li>
          <li><div><b>Choose a lesson from the curriculum</b><small>Customise your own copy or teach it as it is.</small></div><Link className="hw-btn" to="/teacher/curriculum">Open the curriculum</Link></li>
          <li><div><b>Try a Do Now</b><small>It marks itself while pupils settle.</small></div><Link className="hw-btn" to="/teacher/do-now">Open Do Now</Link></li>
        </ol></section>
      )}
      {data && (
        <div className="tw-pair">
          <section className="panel" aria-label="Today"><header className="ls-row"><h2>Today’s lessons</h2><Link to="/teacher/planner">Planner</Link></header>
            {data.today.length ? <ul className="hw-list">{data.today.map((d) => <li key={d.id}><div><b>{d.title}</b><small>{d.class}{d.kind !== 'lesson' ? ` · ${d.kind === 'assessment' ? 'Assessment' : 'Revision'}` : ''}</small></div>
              {d.status === 'done' ? <span className="hw-tag on">Taught</span> : d.lesson_id ? <StartButton lesson={d.lesson_id} classId={d.class_id} planItem={d.id} /> : <Link className="hw-btn" to="/teacher/planner">Choose a lesson</Link>}</li>)}</ul> : <p>Nothing is planned for today.</p>}
            <h3>Coming up</h3>{data.upcoming.length ? <ul className="tw-plain">{data.upcoming.map((u) => <li key={u.id}><span>{shortDay(u.date, true)}</span><b>{u.lesson_id ? <Link to={'/teacher/lessons/edit/' + u.lesson_id}>{u.title}</Link> : u.title}</b><small>{u.class}</small></li>)}</ul> : <p>Lessons you schedule for the next three weeks appear here. <Link to="/teacher/planner">Plan a half-term</Link></p>}</section>
          <section className="panel" aria-label="Assignments"><header className="ls-row"><h2>Active assignments</h2><Link to="/teacher/assessments/mine">All</Link></header>
            {data.sets.length ? <ul className="tw-rows">{data.sets.slice(0, 5).map((s) => <SetLine key={s.id} s={s} />)}</ul> : <p>No work is set. <Link to="/teacher/assessments?new=homework">Set homework</Link> or classwork with a due date.</p>}
            <h3>To mark</h3>{data.to_mark > 0 ? <p><Link className="hw-btn primary" to="/teacher/assessments/marking"><ClipboardList size={16} /> Mark {data.to_mark} {data.to_mark === 1 ? 'answer' : 'answers'}</Link></p> : <p>Nothing is waiting for you.</p>}</section>
          <section className="panel" aria-label="Classes"><header className="ls-row"><h2>Class performance</h2><Link to="/teacher/reports">Reports</Link></header>
            {known.length ? <ul className="hw-list ls-classlist">{known.map((c) => <li key={c.id}><div><Link to={'/teacher/reports?class=' + c.id}><b>{c.name}</b></Link><small>{c.points > 0 ? `${c.taught} of ${c.points} topics taught` : 'First answers, last 30 days'}</small></div><Rate value={c.rate} /></li>)}</ul> : <p>Each class’s average appears after its first marked lesson or assessment.</p>}</section>
          <section className="panel" aria-label="Who needs help"><h2>Where to step in</h2>
            <h3>Topics</h3>{weak.length ? <ul className="tw-next">{weak.slice(0, 4).map((w) => <li key={w.cls.id}><div><b>{w.title}</b><small>{w.cls.name} · {percent(w.rate)}</small></div><Link className="hw-btn" to={'/teacher/reports?class=' + w.cls.id}>Plan support</Link></li>)}</ul> : <p>{classes.some((c) => c.rate !== null) ? 'No topic is below 60%.' : 'Topics to teach again appear after your first marked questions.'}</p>}
            <h3>Students</h3>{support.length ? <ul className="tw-next">{support.slice(0, 5).map((p) => <li key={p.cls.id + p.id}><div><Link to={`/teacher/reports/pupil/${p.cls.id}/${p.id}`}><b>{p.name}</b></Link><small>{[p.cls.name, percent(p.rate), p.weakest].filter(Boolean).join(' · ')}</small></div></li>)}</ul> : <p>{classes.some((c) => c.rate !== null) ? 'Nobody has been below half marks in the last 60 days.' : 'Pupils who need support appear here too.'}</p>}</section>
          <section className="panel" aria-label="Recent submissions"><h2>Recent submissions</h2>
            {data.recent.length ? <ul className="tw-plain">{data.recent.map((r) => <li key={r.session + r.name}><b>{r.name}</b><Link to={r.source === 'homework' ? '/teacher/assignments/' + r.session : '/teacher/lessons/live/' + r.session}>{r.title}</Link><small>{ago(r.at)}</small></li>)}</ul> : <p>Work appears here as pupils hand it in.</p>}</section>
          <section className="panel" aria-label="Recently opened"><header className="ls-row"><h2>Recently opened</h2><Link to="/teacher/lessons">My lessons</Link></header>
            {data.opened.length ? <ul className="tw-plain">{data.opened.map((o) => <li key={o.id}><b><Link to={'/teacher/lessons/edit/' + o.id}>{o.title}</Link></b><span>{o.kind === 'assessment' ? 'Assessment' : o.kind === 'template' ? 'Template' : o.library ? 'Curriculum lesson' : 'My lesson'}</span><small>{ago(o.opened)}</small></li>)}</ul> : <p>Lessons and assessments you open appear here.</p>}</section>
        </div>
      )}
      {classroomEnabled && (older ? <>{status}<ClassOverview data={older} /></> : <details className="panel"><summary>Class code sessions</summary>{status}</details>)}
    </div>
  );
}

function ClassOverview({ data }: { data: ClassData }) {
  const { members, rows } = assignmentStats(data, '');
  return (
    <section className="panel"><h2>Class code sessions</h2><p>{members.length} class members · {rows.length} published assignments</p>
      <ul className="tw-rows">{rows.slice(0, 5).map((a) => <li key={a.id}><Link to={'/teacher/live/' + a.id}><span><b>{a.title}</b><small>{a.group} · {a.total - a.started} not started · {a.started - a.finished} in progress{a.reviews ? ' · ' + a.reviews + ' to mark' : ''}</small></span><span className="tw-num">{a.finished}/{a.total} complete</span></Link></li>)}</ul>
      <p><Link to="/teacher/classes"><Users size={16} /> Manage classes</Link></p></section>
  );
}
