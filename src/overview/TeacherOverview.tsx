// The teacher's first page: today's lessons, what needs attention, and the way
// into everything else. It shows the teacher's own records and nothing else.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlarmClock, ArrowRight, BookOpen, CalendarDays, ChartColumn, CirclePlay, ClipboardCheck, ClipboardList, FileText, Gamepad2, HeartHandshake, PenLine, Presentation, Radio, RotateCcw, SquarePen, Users, UserX, Zap, type LucideIcon } from 'lucide-react';
import { ClassFocus } from './ClassFocus';
import { classroomEnabled, useLearning } from '../learning/session';
import { firstName } from '../platform/Dashboard';
import { useCatchUp } from '../lessons/autoMark';
import { useLessons, type Desk } from '../lessons/api';
import { percent } from '../lessons/marking';
import { inSpan, isoDay, longDay, planLink, SlotTable, SPANS, type Span } from '../lessons/Timetable';
import { useSessions } from '../teacher/SessionActivity';
import { assignmentStats, type ClassData } from './metrics';
import '../homework/homework.css';
import '../lessons/lessons.css';
import '../lessons/workspace.css';
import './overview.css';

const QUICK: [string, string, LucideIcon][] = [
  ['/teacher/lessons', 'Teach a lesson', CirclePlay], ['/teacher/lessons/new', 'Plan a lesson', SquarePen], ['/teacher/assessments/new', 'Set assessment', ClipboardCheck], ['/teacher/games', 'Host a game', Zap],
  ['/teacher/whiteboard', 'Open whiteboard', PenLine], ['/teacher/curriculum', 'Browse resources', BookOpen], ['/teacher/assessments/marking', 'Mark work', ClipboardList], ['/teacher/reports', 'View reports', ChartColumn],
];
const ago = (at: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60_000));
  return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : m < 60 * 24 ? `${Math.round(m / 60)} h ago` : new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};
const greeting = (h = new Date().getHours()) => (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening');
const KINDS: Record<string, [string, LucideIcon]> = { lesson: ['Lesson', Presentation], assessment: ['Assessment', ClipboardCheck], game: ['Game', Gamepad2], resource: ['Resource', FileText], class: ['Class', Users] };
const many = (n: number, one: string, some = one + 's') => `${n} ${n === 1 ? one : some}`;

type Todo = { key: string; Icon: LucideIcon; title: string; note: string; to: string; go: string };
/** Everything waiting for the teacher, the most pressing first. */
export function todos(d: Desk, today = isoDay()): Todo[] {
  const list: Todo[] = [];
  if (d.to_mark > 0) list.push({ key: 'mark', Icon: ClipboardList, title: many(d.to_mark, 'answer') + ' to mark', note: 'Written answers and designs', to: '/teacher/assessments/marking', go: 'Mark' });
  for (const s of (d.schedule ?? []).filter((s) => s.date >= today && s.status !== 'done' && !s.live && (!s.lesson_id || !s.ready)).slice(0, 3))
    list.push({ key: 'prep' + s.id, Icon: SquarePen, title: s.title || 'A lesson to choose', note: `Not ready · ${s.class}, ${s.date === today ? 'today' : longDay(s.date)}`, to: planLink(s), go: 'Prepare' });
  for (const m of (d.missing ?? []).slice(0, 3)) list.push({ key: 'miss' + m.id, Icon: UserX, title: m.title, note: `${m.missing} of ${m.expected} not handed in${m.class ? ' · ' + m.class : ''}`, to: '/teacher/assessments/results/' + m.id, go: 'See who' });
  const soon = Date.now() + 3 * 86400_000;
  for (const s of d.sets.filter((s) => Date.parse(s.due) > Date.now() && Date.parse(s.due) < soon).slice(0, 3))
    list.push({ key: 'due' + s.id, Icon: AlarmClock, title: s.title, note: `Due ${new Date(s.due).toLocaleDateString('en-GB', { weekday: 'long' })} · ${s.finished} of ${s.expected} in${s.class ? ' · ' + s.class : ''}`, to: s.source === 'homework' ? '/teacher/assignments/' + s.id : '/teacher/assessments/results/' + s.id, go: 'View' });
  for (const r of (d.reteach ?? []).slice(0, 3)) list.push({ key: 'topic' + r.class_id + r.unit + r.spec, Icon: RotateCcw, title: `Teach again: ${r.title}`, note: `${percent(r.rate)} right · ${r.class}`, to: `/teacher/reports?class=${r.class_id}`, go: 'Plan' });
  for (const p of d.classes.flatMap((c) => c.support.map((x) => ({ ...x, c }))).slice(0, 3)) list.push({ key: 'help' + p.c.id + p.id, Icon: HeartHandshake, title: p.name, note: [`Needs support · ${percent(p.rate)}`, p.weakest, p.c.name].filter(Boolean).join(' · '), to: `/teacher/reports/pupil/${p.c.id}/${p.id}`, go: 'View' });
  return list;
}

type Props = { data?: ClassData; status: ReactNode; refresh: () => Promise<void> };
export function TeacherOverview({ data: older, status }: Props) {
  const { client, user } = useLearning();
  const { data, error, load } = useLessons<Desk>(client, 'desk');
  useCatchUp(client, data?.to_mark, load);
  const feed = useSessions();
  const [picked, setSpan] = useState<Span>();
  const [all, setAll] = useState(false);
  useEffect(() => { document.title = 'Dashboard · ITCraft Lab'; }, []);
  const open = feed?.rows.filter((r) => r.active) ?? [];
  const slots = data?.schedule ?? [];
  // Opens on the first span that has a lesson in it.
  const span = picked ?? SPANS.find(([k]) => inSpan(slots, k).length)?.[0] ?? 'today';
  const rows = inSpan(slots, span);
  const waiting = useMemo(() => (data ? todos(data) : []), [data]);
  const recent = data?.recents ?? [];
  const fresh = data && !data.classes.length && !slots.length && !recent.length;
  const name = user && firstName(user);
  const said = SPANS.find(([k]) => k === span)![1].toLowerCase();
  return (
    <div className="tw tw-desk hw">
      <header className="hw-head"><div><h1>{greeting()}{name ? ', ' + name : ''}</h1><p>{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
        <Link className="hw-btn" to="/teacher/lessons?tab=calendar"><CalendarDays size={17} aria-hidden="true" /> Calendar</Link></header>
      <nav className="tw-quick" aria-label="Quick actions">{QUICK.map(([to, label, Icon]) => <Link key={to} to={to}><Icon size={19} aria-hidden="true" /> {label}</Link>)}</nav>
      {error && <p className="hw-alert" role="alert">{error} <button type="button" className="hw-quiet" onClick={() => void load()}>Try again</button></p>}
      {(!!data?.live.length || open.length > 0) && (
        <section className="panel tw-now" aria-label="Happening now"><h2><Radio size={20} aria-hidden="true" /> Happening now</h2><ul className="tw-rows">
          {data?.live.map((s) => <li key={s.id}><Link to={'/teacher/lessons/live/' + s.id}><span><b>{s.title}</b><small>{[s.kind === 'lesson' ? 'Lesson' : s.kind === 'do_now' ? 'Do Now' : 'Assessment', s.class ?? 'No class', `code ${s.code}`].join(' · ')}</small></span><span className="hub-live">Resume</span><ArrowRight size={17} aria-hidden="true" /></Link></li>)}
          {open.map((r) => <li key={r.id}><Link to={r.to}><span><b>{r.title}</b><small>{r.type} · {r.participants} joined</small></span><span className="hub-live">Resume</span><ArrowRight size={17} aria-hidden="true" /></Link></li>)}
        </ul></section>
      )}
      {!data && !error && <p role="status">Loading your day…</p>}
      {fresh ? <Welcome /> : data && (
        <>
          <div className="tw-day">
            <section className="panel" aria-label="Today’s teaching"><header className="ls-row"><h2>Today’s teaching</h2>
              <span className="ml-seg" role="group" aria-label="Which days">{SPANS.map(([k, label]) => <button key={k} type="button" aria-pressed={span === k} onClick={() => setSpan(k)}>{label}</button>)}</span></header>
              {rows.length ? <SlotTable slots={rows} dates={span === 'week' || span === 'next'} onChange={load} />
                : <div className="tw-none"><p>No lessons are scheduled for {said}.</p><p className="hw-chips"><Link className="hw-btn primary" to="/teacher/lessons/new">Plan a lesson</Link><Link className="hw-btn" to="/teacher/lessons">Schedule one you have</Link></p></div>}</section>
            <section className="panel" aria-label="Requires attention"><h2>Requires attention</h2>
              {waiting.length ? <ul className="tw-todo">{waiting.slice(0, all ? waiting.length : 6).map((t) => <li key={t.key}><t.Icon size={18} aria-hidden="true" /><span><b>{t.title}</b><small>{t.note}</small></span><Link to={t.to} aria-label={`${t.go}: ${t.title}`}>{t.go}</Link></li>)}</ul> : <p>Nothing is waiting for you.</p>}
              {waiting.length > 6 && <button type="button" className="hw-quiet" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show ${waiting.length - 6} more`}</button>}</section>
          </div>
          <ClassFocus desk={data} />
          <section className="panel" aria-label="Recently accessed"><h2>Recently accessed</h2>
            {recent.length ? <ul className="tw-recent">{recent.slice(0, 8).map((r) => { const [kind, Icon] = KINDS[r.kind] ?? KINDS.resource; return <li key={r.path}><Link to={r.path}><Icon size={18} aria-hidden="true" /><span><b>{r.title}</b><small>{kind} · {ago(r.at)}</small></span></Link></li>; })}</ul> : <p>Lessons, assessments, games and resources you open appear here.</p>}</section>
        </>
      )}
      {classroomEnabled && (older ? <>{status}<ClassOverview data={older} /></> : <details className="panel"><summary>Class code sessions</summary>{status}</details>)}
    </div>
  );
}

const FIRST: [string, string, LucideIcon, string, string][] = [
  ['Set up a class', 'Share one link. Pupils join with their own accounts.', Users, '/teacher/classes?new', 'Create a class'],
  ['Plan your first lesson', 'Start from the specification, a prepared lesson or your own PowerPoint.', Presentation, '/teacher/lessons/new', 'Plan a lesson'],
  ['Check what pupils know', 'Build a quiz, test or homework from the question bank.', ClipboardCheck, '/teacher/assessments/new', 'Create assessment'],
  ['Play a game', 'Pupils join with a PIN. No accounts needed.', Gamepad2, '/teacher/games', 'Host a game'],
];
function Welcome() {
  return (
    <section className="panel tw-welcome" aria-label="Get started"><h2>Welcome to your workspace</h2><p>Start with whatever you need first. Nothing here has to be done in order.</p>
      <ul>{FIRST.map(([title, about, Icon, to, go]) => <li key={title}><Icon size={26} aria-hidden="true" /><h3>{title}</h3><p>{about}</p><Link className="hw-btn" to={to}>{go}</Link></li>)}</ul>
      <p><Link to="/teacher/curriculum">Explore the curriculum</Link> to see the teaching content for each topic.</p></section>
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
