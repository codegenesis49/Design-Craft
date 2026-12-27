// Flashcard sets, tasks, files and links the teacher has saved to use again.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Archive, Copy, CopyPlus, MoreHorizontal, Pencil, Plus, Send, Smartphone } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessons, useLessons, type LessonRow } from '../lessons/api';
import { AddTo } from '../lessons/assessments/AddTo';
import { mins } from '../lessons/model';
import { SetWork } from '../lessons/SetWork';
import { StartButton } from '../lessons/StartButton';
import { Menu } from '../lessons/studio/bits';
import { Note, useAction } from '../lessons/ui';
import '../homework/homework.css';
import '../lessons/lessons.css';
import '../lessons/studio/studio.css';
import '../lessons/workspace.css';

const NAMES: Record<string, string> = { flashcards: 'Flashcards', practical: 'Practical', simulation: 'Practical', whiteboard: 'Whiteboard', resource: 'Resource', slide: 'Slide' };
export function MyActivities() {
  const { client } = useLearning();
  const navigate = useNavigate();
  const { data, error, load } = useLessons<LessonRow[]>(client, 'list', { kind: 'activity' });
  const { busy, note, run } = useAction();
  const [pop, setPop] = useState<{ kind: 'add' | 'set'; l: LessonRow }>();
  const act = (name: string, payload: object, done: string) => run(name, async () => { await lessons(client, name, payload); await load(); }, done);
  return (
    <section className="panel hw" aria-label="My activities">
      <header className="ls-row"><h2>My activities</h2><Link className="hw-btn" to="/teacher/activities/new"><Plus size={16} /> New activity</Link></header>
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      {!data ? !error && <p role="status">Loading…</p> : !data.length ? <p>Flashcard sets, practical tasks, files and links you save appear here. Use them with a class at any time, or add them to a lesson.</p> : (
        <div className="hw-scroll"><table className="as-table"><thead><tr><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Time</th><th scope="col">Actions</th></tr></thead>
          <tbody>{data.map((l) => <tr key={l.id}><th scope="row"><Link to={'/teacher/lessons/edit/' + l.id}>{l.title}</Link></th><td>{NAMES[l.types?.[0] ?? ''] ?? 'Activity'}</td><td>{mins(l.planned)}</td>
            <td><span className="as-acts"><StartButton lesson={l.id} label="Use now" />
              <Menu name={`More for ${l.title}`} float className="icon-btn" label={<MoreHorizontal size={17} />}>{(close) => <>
                <button type="button" className="st-item" onClick={() => navigate('/teacher/lessons/edit/' + l.id)}><Pencil size={16} /> Edit</button>
                <button type="button" className="st-item" onClick={() => { close(); setPop({ kind: 'add', l }); }}><CopyPlus size={16} /> Add to a lesson</button>
                {(l.questions ?? 0) > 0 && <button type="button" className="st-item" onClick={() => { close(); setPop({ kind: 'set', l }); }}><Send size={16} /> Assign to a class</button>}
                <button type="button" className="st-item" onClick={() => navigate(`/teacher/lessons/edit/${l.id}?open=show`)}><Smartphone size={16} /> Preview as a student</button>
                <button type="button" className="st-item" disabled={!!busy} onClick={() => { close(); void act('duplicate', { id: l.id }, 'A copy is in your activities.'); }}><Copy size={16} /> Duplicate</button>
                <button type="button" className="st-item" disabled={!!busy} onClick={() => { close(); void act('archive', { id: l.id, on: true }, 'Archived.'); }}><Archive size={16} /> Archive</button></>}</Menu></span></td></tr>)}</tbody></table></div>
      )}
      {pop?.kind === 'add' && <AddTo kind="lesson" what={{ assessment: pop.l.id }} name={`“${pop.l.title}”`} onClose={() => setPop(undefined)} />}
      {pop?.kind === 'set' && <SetWork lesson={pop.l.id} title={pop.l.title} onClose={() => setPop(undefined)} />}
    </section>
  );
}
