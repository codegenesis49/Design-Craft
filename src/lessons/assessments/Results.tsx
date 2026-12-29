// The marksheet for one piece of work: every pupil against every task, ready
// to print or take into a spreadsheet, with what to teach again.
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Download, FileSpreadsheet, Printer } from 'lucide-react';
import { useLearning } from '../../learning/session';
import { saveTable, type Sheet } from '../../shared/tables';
import { lessonLive, useLessons, workPage, type Marksheet } from '../api';
import { ASSESS } from '../assess';
import { useCatchUp } from '../autoMark';
import { Dialog, Note, useAction } from '../ui';

const when = (at: string | null) => (at ? new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');
const pc = (n: number | null) => (n === null ? '–' : Math.round(n * 100) + '%');
export const sum = (l: (number | null | undefined)[]) => l.reduce<number>((n, x) => n + (x ?? 0), 0);
/** Marks for tasks that have been marked. A task still waiting is left out, never counted as zero. */
export function scoreOf(m: Marksheet, p: Marksheet['people'][number]) {
  const marked = m.tasks.filter((t) => t.marks > 0 && p.marks[t.id] !== null && p.marks[t.id] !== undefined);
  const of = sum(marked.map((t) => t.marks));
  return { got: sum(marked.map((t) => p.marks[t.id])), of, rate: of ? sum(marked.map((t) => p.marks[t.id])) / of : null };
}
export function byTopic(m: Marksheet) {
  const groups = new Map<string, { title: string; spec: string; got: number; of: number; answers: number; people: Set<string> }>();
  for (const t of m.tasks) if (t.marks > 0 && t.spec) for (const p of m.people) {
    const got = p.marks[t.id];
    if (got === null || got === undefined) continue;
    const key = `${t.unit}|${t.spec}`, g = groups.get(key) ?? { title: t.topic ?? '', spec: t.spec, got: 0, of: 0, answers: 0, people: new Set<string>() };
    g.got += got; g.of += t.marks; g.answers++; if (got < t.marks) g.people.add(p.name);
    groups.set(key, g);
  }
  return [...groups].map(([key, g]) => ({ key, ...g, rate: g.got / g.of, people: [...g.people] })).sort((a, b) => a.rate - b.rate);
}
export function byTask(m: Marksheet) {
  return m.tasks.map((t, i) => { const got = m.people.flatMap((p) => (typeof p.marks[t.id] === 'number' ? [p.marks[t.id]!] : [])); return { ...t, n: i + 1, answers: got.length, rate: got.length && t.marks ? sum(got) / (got.length * t.marks) : null, full: got.filter((x) => x === t.marks).length }; });
}
export function marksheet(m: Marksheet): Sheet[] {
  const head = ['Pupil', 'Total', 'Out of', 'Percent', 'Tasks sent', 'Attempts', 'Handed in', 'Late', ...m.tasks.map((t, i) => `Q${t.label ?? i + 1} (${t.marks})`)];
  return [
    { name: 'Marks', percent: [3], rows: [head, ...m.people.map((p) => { const s = scoreOf(m, p); return [p.name, s.of ? s.got : null, s.of || null, s.rate, p.done, p.tries, when(p.at), p.late ? 'Late' : '', ...m.tasks.map((t) => p.marks[t.id])]; })] },
    { name: 'Questions', percent: [6], rows: [['Question', 'Activity', 'Task', 'Specification', 'Topic', 'Marks', 'Class average', 'Marked answers', 'Full marks'], ...byTask(m).map((t) => [t.label ?? t.n, t.activity, t.task, t.spec, t.topic, t.marks, t.rate, t.answers, t.full])] },
    { name: 'Topics', percent: [2], rows: [['Specification', 'Topic', 'Class average', 'Marked answers', 'Pupils who lost marks'], ...byTopic(m).map((t) => [t.spec, t.title, t.rate, t.answers, t.people.join(', ')])] },
  ];
}

export function Results() {
  const id = useLocation().pathname.split('/')[4] ?? '';
  const { client } = useLearning();
  const { data: m, error, load } = useLessons<Marksheet>(client, 'results', { session: id });
  useCatchUp(client, m?.to_mark, load);
  const { busy, note, run } = useAction();
  const [past, setPast] = useState<{ id: string; name: string }>();
  useEffect(() => { document.title = `${m?.title ?? 'Results'} · ITCraft Lab`; }, [m?.title]);
  if (!m) return error ? <Note note={{ text: error, bad: true }} /> : <p role="status">Loading the results…</p>;
  const topics = byTopic(m), tasks = byTask(m), name = [m.title, m.class].filter(Boolean).join(' ');
  const weak = topics.filter((t) => t.rate < 0.6);
  const [unit] = (weak[0]?.key ?? '').split('|');
  const save = (kind: 'csv' | 'xlsx') => void run('save', () => saveTable(kind, name, kind === 'csv' ? marksheet(m).slice(0, 1) : marksheet(m)), 'Downloaded.');
  return (
    <div className="hw tw as-results">
      <header className="hw-head"><div><Link className="hw-quiet no-print" to="/teacher/assessments"><ArrowLeft size={15} /> Assigned work</Link><h1>{m.title}</h1><p>{[m.assess && ASSESS[m.assess].name, m.class ?? 'No class', m.due_at ? `Due ${when(m.due_at)}` : m.delivery?.on_paper ? new Date(m.started_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : when(m.started_at)].filter(Boolean).join(' · ')}{m.delivery?.on_paper && <> <span className="hw-tag">On paper</span></>}</p></div>
        <span className="hw-chips no-print"><button type="button" className="hw-btn" disabled={!!busy} onClick={() => save('xlsx')}><FileSpreadsheet size={16} /> Excel</button><button type="button" className="hw-btn" disabled={!!busy} onClick={() => save('csv')}><Download size={16} /> CSV</button><button type="button" className="hw-btn" onClick={() => window.print()}><Printer size={16} /> Print or PDF</button><Link className="hw-btn primary" to={workPage(m)}>{m.to_mark ? `Mark ${m.to_mark}` : 'Open the work'}</Link></span></header>
      <Note note={note} />
      <p className="as-line"><span><b>{m.finished}</b>{m.expected ? ` of ${m.expected}` : ''}{m.delivery?.on_paper ? ' with every mark entered' : ' handed in'}</span>{m.late > 0 && <span><b>{m.late}</b> late</span>}<span><b>{pc(m.rate)}</b> average</span>{m.to_mark > 0 && <span><b>{m.to_mark}</b> to mark</span>}</p>
      <section className="panel"><h2>Pupils</h2>
        <div className="hw-scroll"><table className="as-table as-marks"><thead><tr><th scope="col">Pupil</th><th scope="col">Total</th><th scope="col">Percent</th><th scope="col">Handed in</th>{m.tasks.map((t, i) => <th key={t.id} scope="col" title={t.task}>{t.label ?? i + 1}<small>/{t.marks}</small></th>)}</tr></thead>
          <tbody>{m.people.map((p) => { const s = scoreOf(m, p); return <tr key={p.id}><th scope="row">{p.name}{p.tries > 1 && <> <button type="button" className="hw-quiet no-print" onClick={() => setPast({ id: p.id, name: p.name })}>Attempt {p.tries}</button></>}</th><td>{s.of ? `${s.got}/${s.of}` : '–'}</td><td>{pc(s.rate)}</td><td>{p.at ? <>{when(p.at)}{p.late && <span className="as-state marking"> Late</span>}</> : 'Not yet'}</td>{m.tasks.map((t) => <td key={t.id}>{p.marks[t.id] ?? (t.id in p.marks ? 'To mark' : '')}</td>)}</tr>; })}</tbody></table></div>
        {!m.people.length && <p>{m.delivery?.on_paper ? 'This class has no students.' : 'Nobody has opened this yet.'}</p>}</section>
      <section className="panel"><header className="ls-row"><h2>Topics</h2>{weak.length > 0 && <span className="hw-chips no-print"><Link className="hw-btn" to={`/teacher/lessons/new?unit=${unit}&specs=${weak.filter((t) => t.key.startsWith(unit + '|')).map((t) => t.spec).join(',')}${m.class_id ? '&class=' + m.class_id : ''}`}>Plan a reteach lesson</Link><Link className="hw-btn" to={`/teacher/assessments/new?type=do_now&unit=${unit}&specs=${weak.filter((t) => t.key.startsWith(unit + '|')).map((t) => t.spec).join(',')}${m.class_id ? '&class=' + m.class_id : ''}`}>Make a follow-up</Link></span>}</header>
        {topics.length ? <table className="as-table"><thead><tr><th scope="col">Topic</th><th scope="col">Average</th><th scope="col">Answers</th><th scope="col">Lost marks</th></tr></thead><tbody>{topics.map((t) => <tr key={t.key}><th scope="row">{t.spec} {t.title}</th><td>{pc(t.rate)}</td><td>{t.answers}</td><td>{t.people.length > 6 ? `${t.people.length} pupils` : t.people.join(', ') || 'Nobody'}</td></tr>)}</tbody></table> : <p>Topic averages appear when answers have been marked.</p>}</section>
      <section className="panel"><h2>Questions</h2>
        <table className="as-table"><thead><tr><th scope="col">Question</th><th scope="col">Average</th><th scope="col">Full marks</th></tr></thead><tbody>{tasks.map((t) => <tr key={t.id}><th scope="row">{t.label ?? t.n}. {t.task || t.activity}<small> {t.marks} {t.marks === 1 ? 'mark' : 'marks'}</small></th><td>{pc(t.rate)}</td><td>{t.answers ? `${t.full} of ${t.answers}` : '–'}</td></tr>)}</tbody></table></section>
      {past && <Earlier session={m} person={past} onClose={() => setPast(undefined)} />}
    </div>
  );
}
type Past = { user: string; n: number; at: string; answers: { item: string; auto: number | null; teacher: number | null; status: string }[] };
function Earlier({ session: m, person, onClose }: { session: Marksheet; person: { id: string; name: string }; onClose: () => void }) {
  const { client } = useLearning();
  const [list, setList] = useState<Past[]>();
  const [error, setError] = useState('');
  useEffect(() => { lessonLive<Past[]>(client, 'past', { id: m.id }).then((l) => setList(l.filter((x) => x.user === person.id)), (e) => setError(e instanceof Error ? e.message : 'Something went wrong.')); }, [client, m.id, person.id]);
  return (
    <Dialog title={`Earlier attempts, ${person.name}`} onClose={onClose}>
      {error ? <Note note={{ text: error, bad: true }} /> : !list ? <p role="status">Loading…</p> : <table className="as-table"><thead><tr><th scope="col">Attempt</th><th scope="col">Finished</th><th scope="col">Marks</th></tr></thead><tbody>{list.map((x) => {
        const marked = x.answers.filter((a) => a.status === 'submitted' && (a.teacher ?? a.auto) !== null), of = sum(marked.map((a) => m.tasks.find((t) => t.id === a.item)?.marks));
        return <tr key={x.n}><th scope="row">{x.n}</th><td>{when(x.at)}</td><td>{of ? `${sum(marked.map((a) => a.teacher ?? a.auto))} of ${of}` : 'Not marked'}</td></tr>; })}</tbody></table>}
      <p className="ls-soft">Reports use the latest attempt.</p>
    </Dialog>
  );
}
