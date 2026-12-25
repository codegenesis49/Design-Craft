// Teacher: one piece of homework. Its link and expiry, who has handed in,
// marks by name, and each pupil's answers.
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Copy, RefreshCw } from 'lucide-react';
import { useLearning } from '../learning/session';
import {
  copy, FEEDBACK, homework, homeworkLink, KIND, localInput, message, timeLeft, useHomework, when,
  type HomeworkItem, type PupilRow, type Results, type Saved,
} from './api';
import { awarded, contextsOf, numbers, questionsOf, toItem, total, unrecorded } from './marks';
import { AnswerReview, QuestionArea } from './Review';
import { runModel } from '../craftmark/api';
import { SuggestionPanel } from '../craftmark/SuggestionPanel';
import './homework.css';

const state = (p: PupilRow) =>
  !p.attempt ? 'Not started' : !p.submitted_at ? 'In progress' : p.auto_submitted ? 'Handed in when the link expired' : 'Handed in';

export function HomeworkResults({ id }: { id: string }) {
  const { client } = useLearning();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { data, error, load } = useHomework<Results>(client, 'results', { id });
  const [notice, setNotice] = useState(params.get('new') ? 'Your link is ready. Copy it and send it to your pupils.' : '');
  const [open, setOpen] = useState('');
  const [busy, setBusy] = useState(false);
  const [expires, setExpires] = useState('');

  // Record the marks the answer key can decide, then read them back. Each
  // batch is tried once, so a refusal cannot loop.
  const tried = useRef(new Set<string>());
  useEffect(() => {
    if (!data) return;
    const marks = unrecorded(data).filter((m) => !tried.current.has(m.attempt + m.position));
    if (!marks.length) return;
    marks.forEach((m) => tried.current.add(m.attempt + m.position));
    homework(client, 'mark', { id, marks }).then(load, (e) => setNotice(message(e)));
  }, [data, client, id, load]);

  // Written and short answers that have not been auto-marked yet (for example
  // handed in a moment ago): ask the model once, then read the results again.
  const asked = useRef(false);
  useEffect(() => {
    if (!data || !client || asked.current) return;
    const written = new Set(data.items.filter((i) => i.kind === 'question' && ['written', 'short'].includes((i.body as { kind?: string })?.kind ?? '')).map((i) => String(i.position)));
    const waiting = data.pupils.some((p) => p.submitted_at && Object.entries(p.responses).some(([pos, r]) =>
      written.has(pos) && r.response && !r.ai_suggestion && r.auto_marks == null && r.teacher_marks == null));
    if (!waiting) return;
    asked.current = true;
    runModel(client, { action: 'mark_set', set: id }).then(load, () => undefined);
  }, [data, client, id, load]);

  async function run(action: string, payload: object, done: string) {
    setBusy(true);
    try {
      await homework(client, action, { id, ...payload });
      await load();
      setNotice(done);
    } catch (e) {
      setNotice(message(e));
    } finally {
      setBusy(false);
    }
  }
  if (!data)
    return (
      <div className="hw">
        <Link to="/teacher/assignments">Back to homework and assignments</Link>
        {error ? <p role="alert">{error}</p> : <p role="status">Loading…</p>}
      </div>
    );
  const pupil = data.pupils.find((p) => p.id === open);
  if (pupil?.attempt)
    return <Marking key={pupil.id} data={data} pupil={pupil} back={() => setOpen('')} save={(m) => run('mark', { marks: [m] }, 'Mark saved.')} notice={notice} />;
  const link = homeworkLink(data.code);
  const handed = data.pupils.filter((p) => p.submitted_at);
  const scores = handed.map((p) => total(data.items, p.responses));
  const waiting = scores.reduce((s, x) => s + x.waiting, 0);
  const shared = data.released || data.feedback === 'on_submit' || (data.feedback === 'after_expiry' && data.expired);
  return (
    <div className="hw">
      <Link to="/teacher/assignments">Back to homework and assignments</Link>
      <div className="hw-head">
        <div>
          <h1>{data.title}</h1>
          <small>{KIND[data.kind]} · {data.class ?? 'Anyone with the link'} · {data.tasks} tasks, {data.marks} marks</small>
        </div>
        <button disabled={busy} onClick={() => void load()}><RefreshCw size={15} /> Refresh</button>
      </div>
      <p role="status" className="hw-notice">{notice}</p>
      <section className="panel hw-linkbox">
        <span className={'hw-tag ' + (data.expired ? 'off' : 'on')}>{data.expired ? 'Expired' : timeLeft(Date.parse(data.expires_at) - Date.now())}</span>
        <div>
          <label>
            Homework link
            <input readOnly value={link} onFocus={(e) => e.target.select()} />
          </label>
          <button className="action primary" onClick={() => void copy(link).then(setNotice)}><Copy size={15} /> Copy link</button>
        </div>
        <p>
          {data.expired ? 'Expired' : 'Expires'} {when(data.expires_at)}. Pupils sign in or create an account to open it.
          {' '}Marks and answers: {FEEDBACK[data.feedback].toLowerCase()}{data.released && ' (released)'}.
        </p>
        <details>
          <summary>Change the expiry or link</summary>
          <form className="hw-row" onSubmit={(e) => {
            e.preventDefault();
            const at = expires || localInput(new Date(data.expires_at));
            if (Date.parse(at) <= Date.now() && !confirm('That time has passed, so the link expires now. Continue?')) return;
            void run('update', { expires_at: new Date(at).toISOString() }, 'Expiry changed.');
          }}>
            <label>New expiry
              <input type="datetime-local" required value={expires || localInput(new Date(data.expires_at))} onChange={(e) => setExpires(e.target.value)} />
            </label>
            <button disabled={busy}>Save expiry</button>
            {!data.expired && <button type="button" disabled={busy} onClick={() => confirm('Expire the link now? Unfinished work is handed in as it is.')
              && void run('update', { expires_at: new Date(0).toISOString() }, 'The link has expired.')}>Expire now</button>}
            <button type="button" disabled={busy} onClick={() => confirm('Make a new link? The old one stops working. Pupils who have started keep their work.')
              && void run('new_link', {}, 'New link ready.')}>Replace link</button>
            <button type="button" className="danger" disabled={busy} onClick={() => {
              if (!confirm(`Delete “${data.title}” and all ${handed.length} pieces of handed-in work? This cannot be undone.`)) return;
              void homework(client, 'delete', { id }).then(() => navigate('/teacher/assignments'), (e) => setNotice(message(e)));
            }}>Delete</button>
          </form>
          <p>If you give more time after the link has expired, unfinished work opens again, except for pupils who have already seen the answers.</p>
        </details>
      </section>
      <div className="hw-head">
        <h2>Pupils</h2>
        <span>{handed.length} of {data.pupils.length} handed in{waiting > 0 && ` · ${waiting} ${waiting === 1 ? 'answer' : 'answers'} to mark`}</span>
        {!shared && handed.length > 0 && (
          <button className="action primary" disabled={busy} onClick={() => confirm('Show marks and answers to everyone who has handed in?')
            && void run('release', {}, 'Marks and answers released.')}>Release marks and answers</button>
        )}
      </div>
      {!data.pupils.length ? <p>Nobody has opened the link yet.</p> : (
        <div className="hw-scroll">
          <table>
            <thead><tr><th scope="col">Name</th><th scope="col">Status</th><th scope="col">Handed in</th><th scope="col">Marks</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {data.pupils.map((p) => {
                const t = total(data.items, p.responses);
                return (
                  <tr key={p.id}>
                    <th scope="row">{p.name}</th>
                    <td>{state(p)}</td>
                    <td>{p.submitted_at ? when(p.submitted_at) : ''}</td>
                    <td>{p.submitted_at ? <><b>{t.score}</b> / {data.marks}{t.waiting > 0 && <small>{t.waiting} to mark</small>}</> : ''}</td>
                    <td>{p.attempt && <button onClick={() => (setNotice(''), setOpen(p.id))} aria-label={`View ${p.name}'s work`}>View work</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

type Mark = { attempt: string; position: number; marks: number | null; comment: string };
function Marking({ data, pupil, back, save, notice }: {
  data: Results; pupil: PupilRow; back: () => void; save: (m: Mark) => Promise<void>; notice: string;
}) {
  const t = total(data.items, pupil.responses);
  const n = numbers(data);
  const contexts = contextsOf(data);
  const activities = data.items.filter((i) => i.kind === 'activity');
  return (
    <div className="hw">
      <button className="hw-quiet" onClick={back}><ArrowLeft size={15} /> All pupils</button>
      <div className="hw-head">
        <div>
          <h1>{pupil.name}</h1>
          <small>{data.title} · {state(pupil)}{pupil.submitted_at && ', ' + when(pupil.submitted_at)}</small>
        </div>
        <strong className="hw-total">{t.score} / {data.marks}{t.waiting > 0 && <small>{t.waiting} to mark</small>}</strong>
      </div>
      <p role="status" className="hw-notice">{notice}</p>
      {!pupil.submitted_at && <p>Still working. You can mark this once it is handed in.</p>}
      <QuestionArea>
        {questionsOf(data.items).map((q) => {
          const item = toItem(q);
          return (
            <AnswerReview key={q.position} item={item} number={n[item.id]} saved={pupil.responses[q.position]} context={item.context ? contexts[item.context] : undefined}>
              {pupil.submitted_at && <MarkForm pupil={pupil} item={q} saved={pupil.responses[q.position]} save={save} />}
            </AnswerReview>
          );
        })}
      </QuestionArea>
      {activities.map((a) => a.kind === 'activity' && (
        <section className="panel" key={a.position}>
          <h3>{a.body.title}</h3>
          <ActivityResult saved={pupil.responses[a.position]} marks={a.marks} />
          {a.body.lab !== 'logiccraft' && <small>Checked in the pupil’s browser, so treat this mark as a guide.</small>}
          {pupil.submitted_at && <MarkForm pupil={pupil} item={a} saved={pupil.responses[a.position]} save={save} />}
        </section>
      ))}
    </div>
  );
}

export function ActivityResult({ saved, marks }: { saved?: Saved; marks: number }) {
  if (!saved?.response) return <p>Not attempted.</p>;
  const criteria: { id: string; label: string; met: boolean; feedback: string }[] = saved.response.result?.criteria ?? [];
  return (
    <>
      <p><strong>{awarded(saved) ?? 0} / {marks}</strong></p>
      <ul>{criteria.map((c) => <li key={c.id}>{c.met ? '✓' : '✗'} {c.label}{!c.met && c.feedback && ': ' + c.feedback}</li>)}</ul>
      {saved.comment && <p className="hw-comment"><strong>Teacher comment:</strong> {saved.comment}</p>}
    </>
  );
}

function MarkForm({ pupil, item, saved, save }: { pupil: PupilRow; item: HomeworkItem; saved?: Saved; save: (m: Mark) => Promise<void> }) {
  const [marks, setMarks] = useState(String(awarded(saved) ?? ''));
  const [comment, setComment] = useState(saved?.comment ?? '');
  const auto = saved?.auto_marks;
  const ai = saved?.ai_suggestion;
  useEffect(() => setMarks(String(awarded(saved) ?? '')), [saved?.auto_marks, saved?.teacher_marks]);
  return (
    <>
    {ai && <SuggestionPanel s={ai} onUse={(m) => setMarks(String(m))} />}
    <form className="hw-row hw-mark" onSubmit={(e) => {
      e.preventDefault();
      // The mark is only the teacher's own when it differs from the automatic
      // one. A mark confirmed on an auto-marked written answer is kept as the
      // teacher's, because it teaches the auto-marker.
      const m = marks === '' ? null : Number(marks);
      void save({ attempt: pupil.attempt!, position: item.position, marks: m === auto && saved?.teacher_marks == null && !ai ? null : m, comment });
    }}>
      <label>Marks out of {item.marks}
        <input type="number" min={0} max={item.marks} step={1} value={marks} onChange={(e) => setMarks(e.target.value)} />
      </label>
      <label className="grow">Comment for the pupil (optional)
        <input value={comment} maxLength={2000} onChange={(e) => setComment(e.target.value)} />
      </label>
      <button>Save mark</button>
    </form>
    </>
  );
}
