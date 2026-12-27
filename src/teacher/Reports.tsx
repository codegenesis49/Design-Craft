// What pupils know, what they have handed in and what to do next. Every
// number is counted from this teacher's own classes; nothing is estimated.
import { Suspense, useEffect } from 'react';
import { Link, NavLink, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Sparkles, Timer } from 'lucide-react';
import { useLearning } from '../learning/session';
import { useCatchUp } from '../lessons/autoMark';
import { useLessons, type PupilReport, type Report } from '../lessons/api';
import { MarkingList, WorkTable } from '../lessons/Assessments';
import { Rate } from '../lessons/ClassReport';
import { percent } from '../lessons/marking';
import { useClasses } from '../lessons/start';
import { Note } from '../lessons/ui';
import { lazyPart } from '../shared/updates';
import { SessionActivity } from './SessionActivity';
import '../homework/homework.css';
import '../lessons/lessons.css';
import '../lessons/workspace.css';

const ExamPrepResults = lazyPart(() => import('../examprep/results/ClassResults'));
const TABS = [['', 'Overview'], ['students', 'Students'], ['questions', 'Questions'], ['examprep', 'ExamPrep'], ['activity', 'Whiteboards and games']] as const;
const PERIODS: [number, string][] = [[30, 'Last 30 days'], [90, 'Last 3 months'], [365, 'This year']];
/** Below this, there are too few answers to say anything useful. */
const ENOUGH = 4;
const LOW = 0.6;
const count = (n: number, one: string) => `${n} ${n === 1 ? one : one + 's'}`;
const week = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const practise = (x: { unit: string | null; spec?: string | null; specs?: string[] }, cls?: string, type = 'homework') =>
  `/teacher/assessments?new=${type}&way=auto&unit=${x.unit ?? ''}&specs=${encodeURIComponent((x.specs ?? (x.spec ? [x.spec] : [])).join(','))}${cls ? '&class=' + cls : ''}`;

export default function Reports() {
  const [, , , tab = '', cls, pupil] = useLocation().pathname.split('/');
  const [params, setParams] = useSearchParams();
  const { data: classes } = useClasses();
  useEffect(() => { document.title = 'Reports · ITCraft Lab'; }, []);
  if (tab === 'pupil' && pupil) return <Pupil cls={cls} id={pupil} />;
  const group = params.get('class') ?? '';
  const days = Number(params.get('days')) || 90;
  const set = (k: string, v: string) => setParams((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n; }, { replace: true });
  const own = tab === 'examprep' || tab === 'activity';
  return (
    <div className="hw tw">
      <header className="hw-head"><div><h1>Reports</h1><p>See what your classes know and decide what to teach next.</p></div>
        {!own && <div className="tw-pickers"><label>Class<select value={group} onChange={(e) => set('class', e.target.value)}><option value="">All classes</option>{classes?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>Period<select value={days} onChange={(e) => set('days', e.target.value)}>{PERIODS.map(([d, t]) => <option key={d} value={d}>{t}</option>)}</select></label></div>}</header>
      <nav className="ml-tabs tw-tabs" aria-label="Reports">{TABS.map(([k, title]) => <NavLink key={k} to={{ pathname: '/teacher/reports' + (k && '/' + k), search: group ? '?class=' + group : '' }} end>{title}</NavLink>)}</nav>
      {tab === 'examprep' ? <Suspense fallback={<p role="status">Loading results…</p>}><ExamPrepResults /></Suspense> : tab === 'activity' ? <SessionActivity /> : <Body key={group + days} tab={tab} cls={group} days={days} />}
    </div>
  );
}

function Body({ tab, cls, days }: { tab: string; cls: string; days: number }) {
  const { client } = useLearning();
  const { data: r, error, load } = useLessons<Report>(client, 'report', { class_id: cls || undefined, days });
  useCatchUp(client, r?.marking.length, load);
  if (error) return <><Note note={{ text: error, bad: true }} /><p><button type="button" className="hw-btn" onClick={() => void load()}>Try again</button></p></>;
  if (!r) return <p role="status">Counting the results…</p>;
  if (!r.work.length && !r.pupils.length) return <section className="panel ls-centre"><h2>Results appear here</h2><p>Make a class, share its join link, then teach a lesson or set an assessment.</p><p className="hw-chips"><Link className="action primary" to="/teacher/classes">Make a class</Link><Link className="hw-btn" to="/teacher/assessments?new">Create an assessment</Link></p></section>;
  return tab === 'students' ? <Students r={r} /> : tab === 'questions' ? <Questions r={r} cls={cls} /> : <Overview r={r} cls={cls} />;
}

function Overview({ r, cls }: { r: Report; cls: string }) {
  const answers = r.weeks.reduce((n, w) => n + w.answers, 0);
  const rate = answers ? r.weeks.reduce((n, w) => n + w.rate * w.answers, 0) / answers : null;
  const set = r.work.filter((w) => w.tasks > 0 && w.expected > 0);
  const expected = set.reduce((n, w) => n + w.expected, 0), finished = set.reduce((n, w) => n + w.finished, 0);
  const waiting = r.marking.reduce((n, m) => n + m.waiting, 0);
  const weak = r.topics.filter((t) => t.answers >= ENOUGH && t.rate < LOW);
  const support = r.pupils.filter((p) => p.support);
  return (
    <>
      <dl className="tw-facts">{([['Average mark', percent(rate)], ['Answers marked', String(answers)], ['Work finished', expected ? percent(finished / expected) : '–'], ['To mark', String(waiting)]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <section className="panel"><h2>What to do next</h2>
        {!weak.length && !support.length && !waiting ? <p>{answers < ENOUGH ? 'There are not enough marked answers yet. Suggestions appear after the first Do Now or assessment.' : 'No topic is below 60% and nobody is falling behind. Keep old topics fresh with mixed retrieval.'}</p> : (
          <ul className="tw-next">
            {waiting > 0 && <li><div><b>Mark {count(waiting, 'answer')}</b><small>Pupils see your feedback when you return it.</small></div><Link className="hw-btn primary" to="/teacher/assessments/marking">Mark now</Link></li>}
            {weak.slice(0, 3).map((t) => <li key={t.unit + t.spec}><div><b>Teach {t.spec} {t.title} again</b><small>{percent(t.rate)} across {count(t.answers, 'answer')} from {count(t.pupils, 'pupil')}{t.recent !== null && t.recent > t.rate + 0.05 ? `. Improving: ${percent(t.recent)} in the last month` : ''}</small></div>
              <span className="hw-chips"><Link className="hw-btn" to={`/teacher/do-now?unit=${t.unit}&spec=${encodeURIComponent(t.spec)}${cls ? '&class=' + cls : ''}`}><Timer size={16} /> Do Now</Link><Link className="hw-btn primary" to={practise(t, cls)}><Sparkles size={16} /> Targeted practice</Link></span></li>)}
            {support.length > 0 && <li><div><b>Check in with {support.slice(0, 4).map((p) => p.name).join(', ')}{support.length > 4 ? ` and ${support.length - 4} more` : ''}</b><small>Each has fewer than half their marks over at least {ENOUGH} questions.</small></div><Link className="hw-btn" to={'/teacher/reports/students' + (cls ? '?class=' + cls : '')}>See students</Link></li>}
          </ul>)}</section>
      <section className="panel"><h2>Progress over time</h2><Weeks rows={r.weeks} /></section>
      <section className="panel"><h2>Topics</h2>{r.topics.length ? <Topics rows={r.topics} cls={cls} /> : <p>Topic results appear after the first marked answers.</p>}</section>
      <section className="panel"><h2>Common misconceptions</h2>{r.misconceptions.length ? <ul className="tw-next">{r.misconceptions.slice(0, 6).map((m) => <li key={m.id}><div><b>{m.text}</b><small>{m.title} · {count(m.pupils, 'pupil')} lost marks · {percent(m.rate)} over {count(m.answers, 'answer')}</small></div><Link className="hw-btn" to={practise(m, cls)}>Practise</Link></li>)}</ul> : <p>None found. A misconception is listed when at least {ENOUGH} answers on the same idea were marked and most lost marks.</p>}</section>
      <section className="panel"><h2>Submissions and completion</h2><WorkTable rows={r.work.slice(0, 12)} /><p className="hw-chips"><Link to="/teacher/assessments/marking">All submissions</Link>{cls && <Link to={'/teacher/lessons/class/' + cls}>Curriculum coverage</Link>}<Link to="/teacher/lessons?tab=taught">Taught lessons</Link></p></section>
    </>
  );
}
function Topics({ rows, cls }: { rows: Report['topics']; cls: string }) {
  const areas = [...new Map(rows.map((t) => [t.topic, t.topic_title]))];
  return (
    <div className="hw-scroll"><table><thead><tr><th scope="col">Subtopic</th><th scope="col">Average mark</th><th scope="col">Answers</th><th scope="col">Pupils</th><th><span className="sr-only">Practice</span></th></tr></thead>
      {areas.map(([id, title]) => <tbody key={id}><tr><th scope="rowgroup" colSpan={5} className="tw-area">{title}</th></tr>{rows.filter((t) => t.topic === id).map((t) => <tr key={t.unit + t.spec}><th scope="row"><Link to={`/teacher/curriculum/${t.unit}/${encodeURIComponent(t.spec)}`}>{t.spec} {t.title}</Link></th><td><Rate value={t.rate} /></td><td>{t.answers}</td><td>{t.pupils}</td><td><Link to={practise(t, cls)}>Practise</Link></td></tr>)}</tbody>)}</table></div>
  );
}
/** One bar a week. The numbers are in the labels, so colour is never needed. */
export function Weeks({ rows }: { rows: { week: string; rate: number; answers: number }[] }) {
  if (rows.length < 2) return <p>{rows.length ? `${percent(rows[0].rate)} in the week of ${week(rows[0].week)}. A chart appears after a second week.` : 'A chart appears after two weeks of marked work.'}</p>;
  const list = rows.slice(-16);
  return <ol className="tw-weeks" aria-label="Average mark each week">{list.map((w) => <li key={w.week} title={`Week of ${week(w.week)}: ${percent(w.rate)}, ${count(w.answers, 'answer')}`}><b>{percent(w.rate)}</b><i style={{ height: `${Math.max(3, w.rate * 100)}px` }} aria-hidden="true" /><small>{week(w.week)}</small></li>)}</ol>;
}

function Students({ r }: { r: Report }) {
  if (!r.pupils.length) return <section className="panel"><p>No pupils have joined yet. <Link to="/teacher/classes">Share the class link</Link>.</p></section>;
  return (
    <section className="panel"><h2>Students</h2><p className="ls-soft">Marks are from first answers in lessons and assessments. Lowest first.</p>
      <div className="hw-scroll"><table><thead><tr><th scope="col">Student</th><th scope="col">Class</th><th scope="col">Average mark</th><th scope="col">Answers</th><th scope="col">Took part</th><th scope="col">Focus next</th></tr></thead>
        <tbody>{r.pupils.map((p) => <tr key={p.class_id + p.id}><th scope="row"><Link to={`/teacher/reports/pupil/${p.class_id}/${p.id}`}>{p.name}</Link>{p.support && <span className="hw-tag off">May need support</span>}</th><td>{p.class}</td><td><Rate value={p.rate} /></td><td>{p.answers}</td><td>{p.set ? `${p.handed_in} of ${p.set}` : '–'}</td>
          <td>{p.weakest ? <Link to={practise(p.weakest, p.class_id)}>{p.weakest.title}</Link> : '–'}</td></tr>)}</tbody></table></div></section>
  );
}
function Questions({ r, cls }: { r: Report; cls: string }) {
  return (
    <>
      <section className="panel"><h2>Question by question</h2>{r.questions.length ? <div className="hw-scroll"><table><thead><tr><th scope="col">Question</th><th scope="col">Average mark</th><th scope="col">Full marks</th><th scope="col">Answers</th><th><span className="sr-only">Practice</span></th></tr></thead>
        <tbody>{r.questions.map((q) => <tr key={q.source + q.spec}><th scope="row" className="tw-q">{q.prompt ?? 'This question is no longer in the bank.'}<small>{[q.kind, q.spec].filter(Boolean).join(' · ')}</small></th><td><Rate value={q.rate} /></td><td>{percent(q.full_marks)}</td><td>{q.answers}</td><td>{q.unit && q.spec && <Link to={practise(q, cls)}>Similar questions</Link>}</td></tr>)}</tbody></table></div> : <p>Questions appear here once pupils have answered them.</p>}</section>
      <section className="panel"><h2>Waiting for your marks</h2><MarkingList rows={r.marking} /></section>
    </>
  );
}

function Pupil({ cls, id }: { cls: string; id: string }) {
  const { client } = useLearning();
  const { data: p, error } = useLessons<PupilReport>(client, 'pupil', { id, class_id: cls });
  const { data: classes } = useClasses();
  useEffect(() => { if (p) document.title = `${p.name} · ITCraft Lab`; }, [p]);
  const weak = p?.topics.filter((t) => t.rate < LOW) ?? [];
  const unit = weak[0]?.unit;
  return (
    <div className="hw tw">
      <header className="hw-head"><div><Link to={'/teacher/reports/students?class=' + cls} className="hw-quiet"><ArrowLeft size={15} /> Students</Link><h1>{p?.name ?? 'Student'}</h1><p>{classes?.find((c) => c.id === cls)?.name}</p></div>
        <span className="hw-chips"><Link className="hw-btn" to={`/teacher/exam-prep/${id}?class=${cls}`}>ExamPrep results</Link>{unit && <Link className="action primary" to={practise({ unit, specs: weak.filter((t) => t.unit === unit).slice(0, 4).map((t) => t.spec) }, cls)}><Sparkles size={16} /> Create targeted practice</Link>}</span></header>
      {error && <Note note={{ text: error, bad: true }} />}
      {!p ? !error && <p role="status">Loading…</p> : (
        <>
          <section className="panel"><h2>Topics</h2>{p.topics.length ? <ul className="hw-list">{p.topics.map((t) => <li key={t.unit + t.spec}><div><b>{t.spec} {t.title}</b><small>{count(t.answers, 'answer')}, last on {week(t.last)}</small></div><Rate value={t.rate} /></li>)}</ul> : <p>No marked answers yet.</p>}</section>
          <section className="panel"><h2>Progress over time</h2><Weeks rows={p.weeks} /></section>
          <section className="panel"><h2>Work</h2>{p.work.length ? <ul className="tw-rows">{p.work.map((w) => <li key={w.id}><Link to={'/teacher/lessons/live/' + w.id}><span><b>{w.title}</b><small>{w.due ? `Due ${week(w.due)}` : week(w.at)}</small></span><span className="tw-num">{w.tasks ? <><b>{w.done}</b> of {w.tasks} tasks</> : 'Took part'}</span></Link></li>)}</ul> : <p>This student has not joined a lesson or assessment yet.</p>}</section>
        </>
      )}
    </div>
  );
}
