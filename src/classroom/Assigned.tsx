// Everything teachers have set for this student, in one list.
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useLearning } from '../learning/session';
import { useLoad } from '../lessons/api';
import { when } from '../homework/api';
import { classroom } from './api';

export type AssignedRow = {
  id: string;
  kind: 'homework' | 'assessment';
  title: string;
  class: string | null;
  teacher: string;
  due: string;
  closed: boolean;
  opens?: string | null;
  limit?: number | null;
  done: number;
  of: number;
  status: 'new' | 'started' | 'done' | 'missed';
  result: { score: number; marks: number; waiting: number } | null;
};

const progress = (w: AssignedRow, now = Date.now()) =>
  w.status === 'done' ? 'Completed'
    : w.status === 'missed' ? 'Not handed in'
    : w.opens ? `Opens ${when(w.opens)}`
    : (Date.parse(w.due) < now ? 'Late. ' : '') + (w.status === 'new' ? 'Not started' : `In progress, ${w.done} of ${w.of} ${w.kind === 'homework' ? 'answered' : 'handed in'}`);
const go = (w: AssignedRow) => (w.status === 'new' ? 'Start' : w.kind === 'assessment' ? 'Resume assessment' : 'Continue');
const open = (w: AssignedRow) => (w.kind === 'homework' ? '/h/id/' : '/lesson/') + w.id;

export function Assigned() {
  const { client } = useLearning();
  const { data, error, load } = useLoad<AssignedRow[]>(() => classroom<AssignedRow[]>(client, 'assigned'), 'assigned');
  const todo = data?.filter((w) => w.status !== 'done' && w.status !== 'missed') ?? [];
  const past = data?.filter((w) => w.status === 'done' || w.status === 'missed') ?? [];
  return (
    <section className="panel" aria-label="Assigned by your teacher">
      <h2>Assigned by your teacher</h2>
      {!data ? <p role="status">{error ? <>{error} <button type="button" onClick={() => void load()}>Try again</button></> : 'Loading…'}</p>
        : <>{todo.length ? <Rows rows={todo} /> : <p>Nothing to do at the moment.</p>}
            {past.length > 0 && <details><summary>Completed and past work ({past.length})</summary><Rows rows={past} /></details>}</>}
    </section>
  );
}

function Rows({ rows }: { rows: AssignedRow[] }) {
  return (
    <ul className="hw-list cr-assigned">
      {rows.map((w) => (
        <li key={w.id}>
          <div>
            <b>{w.title}</b>
            <small>{[w.class, w.teacher, `Due ${when(w.due)}`, w.limit && `${w.limit} minutes`].filter(Boolean).join(' · ')}</small>
          </div>
          <span className="hw-state">
            {progress(w)}
            {w.result && <small>{w.result.score} out of {w.result.marks} marks{w.result.waiting > 0 && ', more to be marked'}</small>}
          </span>
          {w.status === 'new' || w.status === 'started'
            ? !w.opens && <Link className="action primary" to={open(w)} aria-label={`${go(w)} ${w.title}`}>{go(w)} <ArrowRight size={16} aria-hidden="true" /></Link>
            : w.status === 'done' && <Link className="hw-btn" to={w.kind === 'assessment' && w.closed ? '/dashboard/lessons/' + w.id : open(w)} aria-label={`${w.result ? 'See results for' : 'See my work for'} ${w.title}`}>{w.result ? 'See results' : 'See my work'}</Link>}
        </li>
      ))}
    </ul>
  );
}
