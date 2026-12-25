// How one class is doing in taught lessons and homework: what to teach again,
// who needs help, and what has been covered.
import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Zap } from 'lucide-react';
import { useLearning } from '../learning/session';
import { useLessons, type ClassReport as Report } from './api';
import { percent } from './marking';
import { CoverageKey, CoverageList } from './Planner';
import { useClasses } from './start';
import { Note } from './ui';

export const Rate = ({ value }: { value: number | null }) => (
  <span className="ls-rate"><span className="ls-meter" aria-hidden="true"><i data-low={value !== null && value < 0.5 ? '' : undefined} style={{ width: `${(value ?? 0) * 100}%` }} /></span><b>{percent(value)}</b></span>
);
export default function ClassReport() {
  const { id = '' } = useParams();
  const { client } = useLearning();
  const { data: classes } = useClasses();
  const { data, error } = useLessons<Report>(client, 'class', { id });
  const name = classes?.find((c) => c.id === id)?.name ?? 'Class';
  useEffect(() => { document.title = `${name} · ITCraft Lab`; }, [name]);
  const support = data?.pupils.filter((p) => p.support) ?? [];
  return (
    <div className="hw">
      <header className="hw-head"><div><Link to="/teacher/planner" className="hw-quiet"><ArrowLeft size={15} /> Planner</Link><h1>{name}</h1><p>First answers in lessons and homework. Pupils’ own practice is not counted.</p></div>
        <Link className="action primary" to={`/teacher/do-now?class=${id}&source=misconceptions`}><Zap size={16} /> Do Now on past mistakes</Link></header>
      {error && <Note note={{ text: error, bad: true }} />}
      {!data && !error && <p role="status">Loading…</p>}
      {data && (
        <>
          <section className="panel"><h2>Topics to teach again</h2>
            {data.specs.length ? <ul className="hw-list">{data.specs.slice(0, 8).map((s) => <li key={s.unit + s.spec}><div><Link to={`/teacher/curriculum/${s.unit}/${encodeURIComponent(s.spec)}`}><b>{s.spec} {s.title}</b></Link><small>{s.answers} {s.answers === 1 ? 'answer' : 'answers'}</small></div><Rate value={s.rate} /></li>)}</ul> : <p>Results appear here after the first Do Now or homework.</p>}</section>
          <section className="panel"><h2>Pupils</h2>
            {support.length > 0 && <p className="hw-notice"><b>May need support:</b> {support.map((p) => p.name).join(', ')}. Each has fewer than half their marks over at least four questions in the last 60 days.</p>}
            {data.pupils.length ? <div className="hw-scroll"><table><thead><tr><th scope="col">Pupil</th><th scope="col">Accuracy, last 60 days</th><th scope="col">Answers</th><th scope="col">Weakest topic</th></tr></thead>
              <tbody>{data.pupils.map((p) => <tr key={p.id}><th scope="row">{p.name}</th><td><Rate value={p.rate} /></td><td>{p.answers}</td><td>{p.weakest ?? ''}</td></tr>)}</tbody></table></div> : <p>No pupils have joined yet. <Link to="/teacher/classes">Share the class link</Link>.</p>}</section>
          <section className="panel"><h2>Curriculum coverage</h2>{data.coverage.length ? <><CoverageKey /><CoverageList rows={data.coverage} /></> : <p>Plan or teach a lesson to see coverage.</p>}</section>
        </>
      )}
    </div>
  );
}
