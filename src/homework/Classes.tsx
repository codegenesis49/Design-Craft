// Teacher: classes, the pupils in them, and the link that lets pupils join.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChartColumn, ClipboardList, Copy, Plus, Trash2, Users } from 'lucide-react';
import { qualifications, type QualificationId } from '../labs/core/curriculum';
import { useLearning } from '../learning/session';
import { classLink, copy, day, homework, message, useHomework, type ClassRow } from './api';
import './homework.css';

export default function Classes() {
  const { client } = useLearning();
  const { data, error, load } = useHomework<ClassRow[]>(client, 'classes');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  async function run(action: string, payload: object, done = '') {
    setBusy(true);
    setNotice('');
    try {
      await homework(client, action, payload);
      await load();
      setNotice(done);
      return true;
    } catch (e) {
      setNotice(message(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="hw">
      <h1>My Classes</h1>
      <p>Pupils join with their own account, so you see their real first and last names.</p>
      {error && <p role="alert">{error}</p>}
      <p role="status" className="hw-notice">{notice}</p>
      {data && (
        <>
          <form
            className="panel hw-row"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              void run('save_class', Object.fromEntries(new FormData(form)), 'Class created. Share its join link with your pupils.')
                .then((ok) => ok && form.reset());
            }}
          >
            <label>
              Class name
              <input name="name" required maxLength={80} placeholder="11B Computing" />
            </label>
            <label>
              Course
              <select name="qualification">
                {(Object.keys(qualifications) as QualificationId[]).map((id) => (
                  <option key={id} value={id}>{qualifications[id].title}</option>
                ))}
              </select>
            </label>
            <button className="action primary" disabled={busy}><Plus size={16} /> Create class</button>
          </form>
          {!data.length && <p>No classes yet. Create your first one above.</p>}
          {data.map((c) => (
            <section className="panel hw-class" key={c.id} aria-label={c.name}>
              <header>
                <div>
                  <h2>{c.name}</h2>
                  <small>{qualifications[c.qualification as QualificationId]?.title} · {c.pupils.length} {c.pupils.length === 1 ? 'pupil' : 'pupils'}</small>
                </div>
                <span className="hw-chips">
                  <Link className="action outline" to={'/teacher/reports?class=' + c.id}><ChartColumn size={16} /> Report</Link>
                  <Link className="action primary" to={'/teacher/assessments?new&class=' + c.id}><ClipboardList size={16} /> Set assessment</Link>
                </span>
              </header>
              <div className="hw-share">
                <span>Join code <code>{c.code}</code></span>
                <button onClick={() => void copy(classLink(c.code)).then(setNotice)}><Copy size={15} /> Copy join link</button>
                <button
                  disabled={busy}
                  onClick={() => confirm('Replace the join code? The old code and link stop working. Pupils already in the class stay in it.')
                    && void run('new_class_code', { id: c.id }, 'New code ready.')}
                >
                  New code
                </button>
              </div>
              {c.pupils.length ? (
                <details open={c.pupils.length <= 12}>
                  <summary>Pupils</summary>
                  <ul className="hw-pupils">
                    {c.pupils.map((p) => (
                      <li key={p.id}>
                        <span><b>{p.name}</b> <small>joined {day(p.joined_at)}</small></span>
                        <button
                          className="icon-btn"
                          aria-label={`Remove ${p.name}`}
                          disabled={busy}
                          onClick={() => confirm(`Remove ${p.name} from ${c.name}? Work they have done is kept.`)
                            && void run('remove_pupil', { id: c.id, pupil: p.id }, `${p.name} removed.`)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : (
                <p><Users size={16} aria-hidden="true" /> Nobody has joined yet.</p>
              )}
              <button
                className="hw-quiet"
                disabled={busy}
                onClick={() => confirm(`Delete ${c.name}? Homework you set for it is kept, but pupils no longer see the class.`)
                  && void run('delete_class', { id: c.id }, 'Class deleted.')}
              >
                Delete class
              </button>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
