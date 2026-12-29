// What pupils know, what they have handed in and what to do next. Every
// number is counted from this teacher's own classes; nothing is estimated.
import { Suspense, useEffect, useMemo } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Download, FileSpreadsheet, Printer, Sparkles, Timer } from 'lucide-react';
import { useLearning } from '../learning/session';
import { useCatchUp } from '../lessons/autoMark';
import { homework, type ClassRow } from '../homework/api';
import { lessons, useLessons, useLoad, workPage, type Assigned, type ClassReport, type PupilReport, type Report } from '../lessons/api';
import { MarkingList, WorkTable } from '../lessons/Assessments';
import { Rate } from '../lessons/ClassReport';
import { percent } from '../lessons/marking';
import { useClasses } from '../lessons/start';
import { CoverageKey, CoverageList } from '../lessons/Planner';
import { useBank } from '../lessons/Tasks';
import { Note, useAction } from '../lessons/ui';
import { saveTable, type Sheet } from '../shared/tables';
import { lazyPart } from '../shared/updates';
import { SessionActivity } from './SessionActivity';
import '../homework/homework.css';
import '../lessons/lessons.css';
import '../lessons/workspace.css';

const ExamPrepResults = lazyPart(() => import('../examprep/results/ClassResults'));
const TABS = [['', 'Overview'], ['students', 'Students'], ['work', 'Homework and assessments'], ['questions', 'Questions'], ['coverage', 'Coverage'], ['examprep', 'ExamPrep'], ['activity', 'Whiteboards and games']] as const;
const PERIODS: [number, string][] = [[30, 'Last 30 days'], [90, 'Last 3 months'], [365, 'This year']];
/** Below this, there are too few answers to say anything useful. */
const ENOUGH = 4;
const LOW = 0.6;
const count = (n: number, one: string) => `${n} ${n === 1 ? one : one + 's'}`;
const week = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const practise = (x: { unit: string | null; spec?: string | null; specs?: string[] }, cls?: string, type = 'homework') =>
  `/teacher/assessments?new=${type}&way=auto&unit=${x.unit ?? ''}&specs=${encodeURIComponent((x.specs ?? (x.spec ? [x.spec] : [])).join(','))}${cls ? '&class=' + cls : ''}`;

/** What the report counts. Kept in the address, so a view can be linked to and printed. */
type Asked = { class: string; days: number; from: string; to: string; unit: string; topic: string; session: string };
const readAsked = (p: URLSearchParams): Asked => ({ class: p.get('class') ?? '', days: Number(p.get('days')) || 90, from: p.get('from') ?? '', to: p.get('to') ?? '', unit: p.get('unit') ?? '', topic: p.get('topic') ?? '', session: p.get('session') ?? '' });

export default function Reports() {
  const [, , , tab = '', cls, pupil] = useLocation().pathname.split('/');
  const { client } = useLearning();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { data: classes } = useClasses();
  const { bank } = useBank();
  const a = readAsked(params);
  const { data: set } = useLessons<Assigned[]>(client, 'assigned', { class_id: a.class || undefined });
  const { data: roll } = useLoad<ClassRow[]>(() => homework<ClassRow[]>(client, 'classes'), 'classes');
  useEffect(() => { document.title = 'Reports · ITCraft Lab'; }, []);
  if (tab === 'pupil' && pupil) return <Pupil cls={cls} id={pupil} />;
  const put = (n: Partial<Record<keyof Asked, string>>) => setParams((p) => { const q = new URLSearchParams(p); for (const [k, v] of Object.entries(n)) if (v) q.set(k, v); else q.delete(k); return q; }, { replace: true });
  const own = tab === 'examprep' || tab === 'activity';
  const dates = !!(a.from || a.to || params.get('days') === 'dates');
  const students = roll?.find((c) => c.id === a.class)?.pupils ?? [];
  const course = bank?.units.find((u) => u.id === a.unit)?.course;
  const qualification = params.get('course') ?? course ?? '';
  const filtered = !!(a.class || a.unit || a.topic || a.session || dates || params.get('course'));
  return (
    <div className="hw tw rp-page">
      <header className="hw-head"><div><h1>Reports</h1><p className="no-print">See what your classes know and decide what to teach next.</p></div></header>
      <nav className="ml-tabs tw-tabs" aria-label="Reports">{TABS.map(([k, title]) => <NavLink key={k} to={{ pathname: '/teacher/reports' + (k && '/' + k), search: params.size ? '?' + params : '' }} end>{title}</NavLink>)}</nav>
      {!own && <div className="hw-row rp-filters no-print" role="group" aria-label="Filters">
        <label>Class<select value={a.class} onChange={(e) => put({ class: e.target.value, session: '' })}><option value="">All classes</option>{classes?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Student<select value="" disabled={!a.class || !students.length} title={a.class ? undefined : 'Choose a class first'} onChange={(e) => e.target.value && navigate(`/teacher/reports/pupil/${a.class}/${e.target.value}`)}><option value="">All students</option>{students.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>Qualification<select value={qualification} onChange={(e) => setParams((p) => { const q = new URLSearchParams(p); q.delete('unit'); q.delete('topic'); if (e.target.value) q.set('course', e.target.value); else q.delete('course'); return q; }, { replace: true })}><option value="">All</option>{bank?.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
        <label>Unit or paper<select value={a.unit} onChange={(e) => put({ unit: e.target.value, topic: '' })}><option value="">All</option>{bank?.units.filter((u) => !qualification || u.course === qualification).map((u) => <option key={u.id} value={u.id}>{u.code} {u.title}</option>)}</select></label>
        <label>Topic<select value={a.topic} disabled={!a.unit} title={a.unit ? undefined : 'Choose a unit first'} onChange={(e) => put({ topic: e.target.value })}><option value="">All</option>{bank?.topics.filter((t) => t.unit === a.unit).map((t) => <option key={t.id} value={t.id}>{t.code} {t.title}</option>)}</select></label>
        <label>Assessment<select value={a.session} onChange={(e) => put({ session: e.target.value })}><option value="">All work</option>{set?.filter((w) => w.source === 'lesson').slice(0, 80).map((w) => <option key={w.id} value={w.id}>{[w.title, !a.class && w.class].filter(Boolean).join(', ')}</option>)}</select></label>
        <label>Dates<select value={dates ? 'dates' : a.days} onChange={(e) => setParams((p) => { const q = new URLSearchParams(p); q.delete('from'); q.delete('to'); q.set('days', e.target.value); return q; }, { replace: true })}>{PERIODS.map(([d, t]) => <option key={d} value={d}>{t}</option>)}<option value="dates">Choose dates</option></select></label>
        {dates && <><label>From<input type="date" value={a.from} max={a.to || undefined} onChange={(e) => put({ from: e.target.value })} /></label><label>To<input type="date" value={a.to} min={a.from || undefined} onChange={(e) => put({ to: e.target.value })} /></label></>}
        {filtered && <button type="button" className="hw-quiet" onClick={() => setParams({}, { replace: true })}>Clear filters</button>}</div>}
      {tab === 'examprep' ? <Suspense fallback={<p role="status">Loading results…</p>}><ExamPrepResults /></Suspense> : tab === 'activity' ? <SessionActivity /> : <Body key={JSON.stringify(a)} tab={tab} a={a} course={a.unit ? '' : qualification} units={bank?.units.filter((u) => u.course === qualification).map((u) => u.id)} name={classes?.find((c) => c.id === a.class)?.name ?? 'All classes'} />}
    </div>
  );
}

const inUnits = <T extends { unit: string | null }>(rows: T[], units?: string[]) => (units ? rows.filter((r) => r.unit && units.includes(r.unit)) : rows);
function Body({ tab, a, course, units, name }: { tab: string; a: Asked; course: string; units?: string[]; name: string }) {
  const { client } = useLearning();
  const cls = a.class;
  const payload = { class_id: cls || undefined, ...(a.from || a.to ? { from: a.from || undefined, to: a.to || undefined, days: a.from ? undefined : 1200 } : { days: a.days }), unit: a.unit || undefined, topic: a.topic || undefined, session: a.session || undefined };
  const { data, error, load } = useLessons<Report>(client, 'report', payload);
  const { data: more } = useLoad<ClassReport | undefined>(() => (cls ? lessons<ClassReport>(client, 'class', { id: cls }) : Promise.resolve(undefined)), 'coverage' + cls);
  const { busy, note, run } = useAction();
  useCatchUp(client, data?.marking.length, load);
  const r = useMemo(() => data && (course ? { ...data, topics: inUnits(data.topics, units), subtopics: inUnits(data.subtopics ?? [], units), questions: inUnits(data.questions, units), misconceptions: inUnits(data.misconceptions, units) } : data), [data, course, units]);
  if (error) return <><Note note={{ text: error, bad: true }} /><p><button type="button" className="hw-btn" onClick={() => void load()}>Try again</button></p></>;
  if (!r) return <p role="status">Counting the results…</p>;
  const any = a.unit || a.topic || a.session || a.from || a.to;
  if (!r.work.length && !r.pupils.length && !any) return <section className="panel ls-centre"><h2>Results appear here</h2><p>Make a class, share its join link, then teach a lesson or set an assessment.</p><p className="hw-chips"><Link className="action primary" to="/teacher/classes?new">Make a class</Link><Link className="hw-btn" to="/teacher/assessments/new">Create an assessment</Link></p></section>;
  const coverage = more?.coverage.filter((c) => (!a.unit || c.unit === a.unit) && (!course || units?.includes(c.unit)));
  const sheets = reportSheets(r, coverage);
  const now = { '': 'Topics', students: 'Students', work: 'Work', questions: 'Questions', coverage: 'Coverage' }[tab];
  const save = (kind: 'csv' | 'xlsx') => void run('save', () => saveTable(kind, `${name} report ${new Date().toLocaleDateString('en-GB').replace(/\//g, '-')}`, kind === 'csv' ? sheets.filter((s) => s.name === now) : sheets), 'Downloaded.');
  return (
    <>
      <p className="hw-chips rp-out no-print"><button type="button" className="hw-btn" disabled={!!busy} onClick={() => save('xlsx')}><FileSpreadsheet size={16} /> Excel</button>
        <button type="button" className="hw-btn" disabled={!!busy || !sheets.some((s) => s.name === now)} title={`The ${now?.toLowerCase()} table`} onClick={() => save('csv')}><Download size={16} /> CSV</button>
        <button type="button" className="hw-btn" onClick={() => window.print()}><Printer size={16} /> Print or save as PDF</button></p>
      <Note note={note} />
      <p className="rp-only">{name}. {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      {tab === 'students' ? <Students r={r} /> : tab === 'questions' ? <Questions r={r} cls={cls} /> : tab === 'work' ? <Work r={r} />
        : tab === 'coverage' ? <section className="panel"><h2>Curriculum coverage</h2>{!cls ? <p>Choose a class above. Each class has its own record of what has been taught.</p> : !coverage ? <p role="status">Loading…</p> : coverage.length ? <><CoverageKey /><CoverageList rows={coverage} /></> : <p>Nothing has been planned or taught for this choice yet.</p>}</section>
        : <Overview r={r} cls={cls} />}
    </>
  );
}
/** The whole report as tables, one sheet each. Only what was counted is in them. */
export function reportSheets(r: Report, coverage?: ClassReport['coverage']): Sheet[] {
  const all: Sheet[] = [
    { name: 'Topics', percent: [3], rows: [['Topic area', 'Specification', 'Subtopic', 'Average mark', 'Answers', 'Students'], ...r.topics.map((t) => [t.topic_title, t.spec, t.title, t.rate, t.answers, t.pupils])] },
    { name: 'Subtopics', percent: [2], rows: [['Specification', 'Subtopic', 'Average mark', 'Answers', 'Students'], ...(r.subtopics ?? []).map((t) => [t.spec, t.title, t.rate, t.answers, t.pupils])] },
    { name: 'Students', percent: [2], rows: [['Student', 'Class', 'Average mark', 'Marked answers', 'Pieces of work', 'Taken part in', 'Weakest topic', 'May need support'], ...r.pupils.map((p) => [p.name, p.class, p.rate, p.answers, p.set, p.handed_in, p.weakest?.title, p.support ? 'Yes' : ''])] },
    { name: 'Work', percent: [6], rows: [['Work', 'Class', 'Due or taught', 'Expected', 'Started', 'Finished', 'Average mark', 'Late', 'Waiting to be marked'], ...r.work.map((w) => [w.title, w.class, (w.due_at ?? w.started_at).slice(0, 10), w.expected, w.started, w.finished, w.rate, w.late ?? 0, w.to_mark])] },
    { name: 'Questions', percent: [3, 4], rows: [['Question', 'Type', 'Specification', 'Average mark', 'Full marks', 'Answers'], ...r.questions.map((q) => [q.prompt, q.kind, q.spec, q.rate, q.full_marks, q.answers])] },
    { name: 'Misconceptions', percent: [3], rows: [['Misconception', 'Idea', 'Specification', 'Average mark', 'Students who lost marks'], ...r.misconceptions.map((m) => [m.text, m.title, m.spec, m.rate, m.pupils])] },
    { name: 'Coverage', rows: [['Specification', 'Title', 'State'], ...(coverage ?? []).map((c) => [c.spec, c.title, c.state === 'none' ? 'Not planned' : c.state === 'taught' ? 'Taught' : 'Planned'])] },
  ];
  return all.filter((s) => s.rows.length > 1);
}
function Work({ r }: { r: Report }) {
  const home = r.work.filter((w) => w.mode === 'set');
  const sent = home.reduce((n, w) => n + w.finished, 0), due = home.reduce((n, w) => n + w.expected, 0), late = home.reduce((n, w) => n + (w.late ?? 0), 0);
  return (
    <>
      {due > 0 && <dl className="tw-facts">{([['Set to do alone', String(home.length)], ['Finished', percent(sent / due)], ['Still to come', String(Math.max(0, due - sent))], ['Handed in late', String(late)]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      <section className="panel"><h2>Homework and assessments</h2><p className="ls-soft">Open one for its marksheet, question by question.</p>
        {r.work.length ? <div className="hw-scroll"><table><thead><tr><th scope="col">Work</th><th scope="col">Class</th><th scope="col">Finished</th><th scope="col">Late</th><th scope="col">Average mark</th><th scope="col">Next</th></tr></thead>
          <tbody>{r.work.map((w) => <tr key={w.id}><th scope="row"><Link to={'/teacher/assessments/results/' + w.id}>{w.title}</Link><small> {w.due_at ? 'Due ' + week(w.due_at) : week(w.started_at)}{w.delivery?.on_paper && ' · On paper'}</small></th><td>{w.class ?? 'No class'}</td><td>{w.expected ? `${w.finished} of ${w.expected}` : w.finished}</td><td>{w.late || ''}</td><td><Rate value={w.rate} /></td><td>{w.to_mark > 0 ? <Link to={'/teacher/lessons/live/' + w.id}>Mark {w.to_mark}</Link> : <Link to={'/teacher/assessments/results/' + w.id}>Results</Link>}</td></tr>)}</tbody></table></div> : <p>No work matches these filters.</p>}</section>
    </>
  );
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
        {!weak.length && !support.length && !waiting ? <p>{answers < ENOUGH ? 'There are not enough marked answers yet. Suggestions appear after the first Do Now or assessment.' : 'No topics or pupils have been flagged in these results. Check coverage before choosing what to revisit.'}</p> : (
          <ul className="tw-next">
            {waiting > 0 && <li><div><b>Mark {count(waiting, 'answer')}</b><small>Pupils see your feedback when you return it.</small></div><Link className="hw-btn primary" to="/teacher/assessments/marking">Mark now</Link></li>}
            {weak.slice(0, 3).map((t) => <li key={t.unit + t.spec}><div><b>Teach {t.spec} {t.title} again</b><small>{percent(t.rate)} across {count(t.answers, 'answer')} from {count(t.pupils, 'pupil')}{t.recent !== null && t.recent > t.rate + 0.05 ? `. Improving: ${percent(t.recent)} in the last month` : ''}</small></div>
              <span className="hw-chips"><Link className="hw-btn" to={`/teacher/do-now?unit=${t.unit}&spec=${encodeURIComponent(t.spec)}${cls ? '&class=' + cls : ''}`}><Timer size={16} /> Do Now</Link><Link className="hw-btn primary" to={practise(t, cls)}><Sparkles size={16} /> Targeted practice</Link></span></li>)}
            {support.length > 0 && <li><div><b>Check in with {support.slice(0, 4).map((p) => p.name).join(', ')}{support.length > 4 ? ` and ${support.length - 4} more` : ''}</b><small>Each has fewer than half their marks over at least {ENOUGH} questions.</small></div><Link className="hw-btn" to={'/teacher/reports/students' + (cls ? '?class=' + cls : '')}>See students</Link></li>}
          </ul>)}</section>
      <section className="panel"><h2>Progress over time</h2><Weeks rows={r.weeks} /></section>
      <section className="panel"><h2>Topics</h2>{r.topics.length ? <Topics rows={r.topics} cls={cls} subs={r.subtopics} /> : <p>Topic results appear after the first marked answers.</p>}</section>
      <section className="panel"><h2>Common misconceptions</h2>{r.misconceptions.length ? <ul className="tw-next">{r.misconceptions.slice(0, 6).map((m) => <li key={m.id}><div><b>{m.text}</b><small>{m.title} · {count(m.pupils, 'pupil')} lost marks · {percent(m.rate)} over {count(m.answers, 'answer')}</small></div><span className="hw-chips">
        <Link className="hw-btn" to={'/teacher/curriculum/'+encodeURIComponent(m.unit)+'/'+encodeURIComponent(m.spec)}>Open lesson</Link>
        <Link className="hw-btn" to={'/teacher/do-now?'+new URLSearchParams({unit:m.unit,spec:m.spec,...(cls?{class:cls}:{})})}>Create Do Now</Link>
        <Link className="hw-btn" to={practise(m, cls)}>Practise</Link>
      </span></li>)}</ul> : <p>None found. A misconception is listed when at least {ENOUGH} answers on the same idea were marked and most lost marks.</p>}</section>
      <section className="panel"><h2>Submissions and completion</h2><WorkTable rows={r.work.slice(0, 6)} /><p className="hw-chips"><Link to={'/teacher/reports/work' + (cls ? '?class=' + cls : '')}>All homework and assessments</Link>{cls && <Link to={'/teacher/reports/coverage?class=' + cls}>Curriculum coverage</Link>}<Link to="/teacher/lessons?tab=taught">Taught lessons</Link></p></section>
    </>
  );
}
export function Topics({ rows, cls, subs = [] }: { rows: Report['topics']; subs?: Report['subtopics']; cls: string }) {
  const areas = [...new Map(rows.map((t) => [t.topic, t.topic_title]))];
  return (
    <div className="hw-scroll"><table><thead><tr><th scope="col">Subtopic</th><th scope="col">Average mark</th><th scope="col">Answers</th><th scope="col">Pupils</th><th><span className="sr-only">Practice</span></th></tr></thead>
      {areas.map(([id, title]) => <tbody key={id}><tr><th scope="rowgroup" colSpan={5} className="tw-area">{title}</th></tr>{rows.filter((t) => t.topic === id).map((t) => <tr key={t.unit + t.spec}><th scope="row"><Link to={`/teacher/curriculum/${t.unit}/${encodeURIComponent(t.spec)}`}>{t.spec} {t.title}</Link></th><td><Rate value={t.rate} /></td><td>{t.answers}</td><td>{t.pupils}</td><td><Link to={practise(t, cls)}>Practise</Link></td></tr>)}
        {subs.filter((x) => x.topic === id && subs.filter((y) => y.topic === id && y.spec === x.spec).length > 1).map((x) => <tr key={x.subtopic} className="rp-sub"><th scope="row">{x.title}</th><td><Rate value={x.rate} /></td><td>{x.answers}</td><td>{x.pupils}</td><td><Link to={`/teacher/assessments/new?type=homework&way=auto&unit=${x.unit}&subtopics=${x.subtopic}${cls ? '&class=' + cls : ''}`}>Practise</Link></td></tr>)}</tbody>)}</table></div>
  );
}
/** One bar a week. The numbers are in the labels, so colour is never needed. */
export function Weeks({ rows }: { rows: { week: string; rate: number; answers: number }[] }) {
  if (rows.length < 2) return <p>{rows.length ? `${percent(rows[0].rate)} in the week of ${week(rows[0].week)}. A chart appears after a second week.` : 'A chart appears after two weeks of marked work.'}</p>;
  const list = rows.slice(-16);
  return <ol className="tw-weeks" aria-label="Average mark each week">{list.map((w) => <li key={w.week} title={`Week of ${week(w.week)}: ${percent(w.rate)}, ${count(w.answers, 'answer')}`}><b>{percent(w.rate)}</b><i style={{ height: `${Math.max(3, w.rate * 100)}px` }} aria-hidden="true" /><small>{week(w.week)}</small></li>)}</ol>;
}

export function Students({ r }: { r: Report }) {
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
          <section className="panel"><h2>Work</h2>{p.work.length ? <ul className="tw-rows">{p.work.map((w) => <li key={w.id}><Link to={workPage(w)}><span><b>{w.title}</b><small>{w.due ? `Due ${week(w.due)}` : week(w.at)}{w.on_paper && ' · On paper'}</small></span><span className="tw-num">{w.tasks ? <><b>{w.done}</b> of {w.tasks} tasks</> : 'Took part'}</span></Link></li>)}</ul> : <p>This student has not joined a lesson or assessment yet.</p>}</section>
        </>
      )}
    </div>
  );
}
