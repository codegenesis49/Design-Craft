// Everything a teacher sets, checks and marks. The landing page is the work
// classes have now. Creating is one builder, opened from the button.
import { Suspense, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, useLocation } from 'react-router-dom';
import { ArrowRight, Plus } from 'lucide-react';
import { useLearning } from '../learning/session';
import { timeLeft, useHomework, type ListRow } from '../homework/api';
import { ASSESS } from './assess';
import { AssessmentBuilder } from './assessments/AssessmentBuilder';
import { AssignedWork } from './assessments/AssignedWork';
import { Library } from './assessments/Library';
import { QuestionBank } from './assessments/QuestionBank';
import { Results } from './assessments/Results';
import { lazyPart } from '../shared/updates';
import { useCatchUp } from './autoMark';
import { useLessons, workPage, type Desk, type Report } from './api';
import { useClasses } from './start';
import { Note } from './ui';
import './studio/studio.css';
import './workspace.css';

const PaperMarks = lazyPart(() => import('../paper/ui/Marks').then((m) => ({ default: m.PaperMarks })));
const TABS = [['', 'Assigned work'], ['library', 'Assessment library'], ['bank', 'Question bank'], ['marking', 'Marking']] as const;
const day = (at: string) => new Date(at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

export default function Assessments() {
  const { pathname, search } = useLocation();
  const tab = pathname.split('/')[3] ?? '';
  const name = TABS.find(([k]) => k === tab)?.[1] ?? 'Assessments';
  const inner = tab === 'steps' || tab === 'results' || tab === 'paper';
  useEffect(() => { if (!inner) document.title = `${name} · ITCraft Lab`; }, [name, inner]);
  // Addresses from before the four tabs.
  const params = new URLSearchParams(search);
  if (!tab && params.has('new')) { const type = params.get('new'); params.delete('new'); if (type) params.set('type', type); return <Navigate to={`/teacher/assessments/new?${params}`} replace />; }
  if (tab === 'mine') return <Navigate to="/teacher/assessments/library" replace />;
  if (tab === 'templates') return <Navigate to="/teacher/assessments/library?view=template" replace />;
  if (tab === 'steps') return <AssessmentBuilder key={params.get('edit') ?? 'new'} />;
  if (tab === 'results') return <Results />;
  if (tab === 'paper') return <Suspense fallback={<p role="status">Loading the marks…</p>}><PaperMarks key={pathname} /></Suspense>;
  return (
    <div className="hw tw">
      <header className="hw-head"><h1>Assessments</h1><Link className="action primary" to="/teacher/assessments/new"><Plus size={17} /> Create assessment</Link></header>
      <nav className="ml-tabs tw-tabs" aria-label="Assessments">{TABS.map(([k, title]) => <NavLink key={k} to={'/teacher/assessments' + (k && '/' + k)} end>{title}</NavLink>)}</nav>
      {tab === 'library' ? <Library /> : tab === 'bank' ? <QuestionBank /> : tab === 'marking' ? <Marking /> : <AssignedWork />}
    </div>
  );
}

export function SetLine({ s }: { s: Desk['sets'][number] }) {
  return <li><Link to={s.source === 'homework' ? '/teacher/assignments/' + s.id : '/teacher/lessons/live/' + s.id}><span><b>{s.title}</b><small>{[s.assess && ASSESS[s.assess].name, s.class ?? 'Anyone with the link', timeLeft(Date.parse(s.due) - Date.now())].filter(Boolean).join(' · ')}</small></span><span className="tw-num"><b>{s.finished}</b>{s.expected ? ` of ${s.expected}` : ''} handed in</span><ArrowRight size={17} aria-hidden="true" /></Link></li>;
}

// --------------------------------------------------- submissions and marking
function Marking() {
  const { client } = useLearning();
  const [cls, setCls] = useState('');
  const { data: classes } = useClasses();
  const { data, error, load } = useLessons<Report>(client, 'report', { class_id: cls || undefined, days: 180 });
  useCatchUp(client, data?.marking.length, load);
  const { data: links } = useHomework<ListRow[]>(client, 'list');
  const handed = links?.filter((l) => l.submitted > 0) ?? [];
  return (
    <>
      <p className="ls-row"><label className="ls-inline">Class<select value={cls} onChange={(e) => setCls(e.target.value)}><option value="">All classes</option>{classes?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label></p>
      {error && <Note note={{ text: error, bad: true }} />}
      {!data ? !error && <p role="status">Loading…</p> : (
        <>
          <section className="panel"><h2>Waiting for you</h2><MarkingList rows={data.marking} /></section>
          <section className="panel"><h2>Submissions</h2><WorkTable rows={data.work} /></section>
        </>
      )}
      {!cls && handed.length > 0 && <section className="panel"><header className="ls-row"><h2>Homework links</h2><Link to="/teacher/assignments">All homework links</Link></header><ul className="tw-rows">{handed.slice(0, 8).map((s) => <li key={s.id}><Link to={'/teacher/assignments/' + s.id}><span><b>{s.title}</b><small>{s.class ?? 'Anyone with the link'}</small></span><span className="tw-num"><b>{s.submitted}</b>{s.pupils ? ` of ${s.pupils}` : ''} handed in</span><ArrowRight size={17} aria-hidden="true" /></Link></li>)}</ul></section>}
    </>
  );
}
export function MarkingList({ rows }: { rows: Report['marking'] }) {
  if (!rows.length) return <p>Everything is marked. Written answers and designs appear here when pupils hand them in.</p>;
  return <ul className="tw-rows">{rows.map((r) => <li key={r.item}><Link to={`/teacher/lessons/live/${r.session}?item=${r.item}`}><span><b>{r.task || r.title}</b><small>{[r.title, r.class, `Since ${day(r.at)}`].filter(Boolean).join(' · ')}</small></span><span className="tw-num"><b>{r.waiting}</b> to mark</span><ArrowRight size={17} aria-hidden="true" /></Link></li>)}</ul>;
}
export function WorkTable({ rows }: { rows: Report['work'] }) {
  if (!rows.length) return <p>Work appears here after you teach a lesson or set an assessment.</p>;
  const part = (n: number, of: number) => (of ? `${n} of ${of}` : String(n));
  return (
    <div className="hw-scroll"><table><thead><tr><th scope="col">Work</th><th scope="col">Class</th><th scope="col">Date</th><th scope="col">Started</th><th scope="col">Finished</th><th scope="col">Average</th><th scope="col">To mark</th></tr></thead>
      <tbody>{rows.map((w) => <tr key={w.id}><th scope="row"><Link to={workPage(w)}>{w.title}</Link>{w.assess && <small> {ASSESS[w.assess].name}</small>}{w.delivery?.on_paper && <small> · On paper</small>}</th><td>{w.class ?? 'No class'}</td><td>{w.mode === 'set' && w.work_until ? `Due ${day(w.work_until)}` : day(w.started_at)}</td>
        <td>{part(w.started, w.expected)}</td><td>{w.tasks ? part(w.finished, w.expected) : '–'}</td><td>{w.rate === null ? '–' : Math.round(w.rate * 100) + '%'}</td><td>{w.to_mark || ''}</td></tr>)}</tbody></table></div>
  );
}
