// Auto-marking (CraftMark): how well the model agrees with teachers, the
// answers it is waiting on, the marked answers it learns from, a box to try
// it, and the button that retrains it.
import { useCallback, useEffect, useState } from 'react';
import { useAdmin, reason } from './api';
import {
  answerOf, craftmark, pct, runModel,
  type Example, type Overview, type QuestionDetail, type QuestionRow, type QueueItem, type Suggestion,
} from '../craftmark/api';
import { SuggestionPanel } from '../craftmark/SuggestionPanel';
import '../craftmark/craftmark.css';

type View = 'model' | 'review' | 'data' | 'try';
const VIEWS: [View, string][] = [['model', 'Model and training'], ['review', 'Review queue'], ['data', 'Training answers'], ['try', 'Try an answer']];

export function AutoMarking() {
  const { client, say } = useAdmin();
  const [view, setView] = useState<View>('model');
  const [o, setO] = useState<Overview>();
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    try {
      setO(await craftmark<Overview>(client, 'overview'));
      setError('');
    } catch (e) {
      setError(reason(e));
    }
  }, [client]);
  useEffect(() => void reload(), [reload]);

  return (
    <div className="cm-page">
      <div className="cm-row">
        <h2 style={{ margin: 0 }}>Auto-marking</h2>
        <span className="cm-muted">
          Marks written and short answers in homework against the mark scheme. Free: it runs inside your own Supabase project.
        </span>
      </div>
      <div className="cm-tabs" role="group" aria-label="Auto-marking views">
        {VIEWS.map(([v, label]) => (
          <button key={v} className="ep-btn small" aria-pressed={view === v} onClick={() => setView(v)}>
            {label}{v === 'review' && o?.queue ? ` (${o.queue})` : ''}
          </button>
        ))}
      </div>
      {error && <p className="ca-alert" role="alert">{error}</p>}
      {!o && !error && <p role="status">Loading…</p>}
      {o && view === 'model' && <ModelView o={o} reload={reload} say={say} />}
      {o && view === 'review' && <ReviewView reload={reload} say={say} />}
      {o && view === 'data' && <DataView say={say} />}
      {o && view === 'try' && <TryView />}
    </div>
  );
}

type Say = (text: string, bad?: boolean) => void;

// ------------------------------------------------------------- model view

function ModelView({ o, reload, say }: { o: Overview; reload: () => Promise<void>; say: Say }) {
  const { client } = useAdmin();
  const [busy, setBusy] = useState(false);
  const m = o.model?.metrics;
  const threshold = Number(o.settings.min_confidence).toFixed(2);
  const rel = m?.points?.release?.[threshold] ?? m?.points?.release?.['0.90'];

  async function train() {
    setBusy(true);
    try {
      const r = await runModel<{ status: string; version: string; metrics: Overview['history'][0]['metrics'] }>(client, { action: 'train' });
      say(`Trained ${r.version}: ${pct(r.metrics.points?.exact)} of point-marked answers exactly right on answers it had not seen.`);
      await reload();
    } catch (e) {
      say(reason(e), true);
    } finally {
      setBusy(false);
    }
  }
  async function setting(patch: object) {
    try {
      await craftmark(client, 'settings', patch);
      await reload();
      say('Setting saved.');
    } catch (e) {
      say(reason(e), true);
    }
  }
  async function activate(id: number) {
    try {
      await craftmark(client, 'activate_model', { id });
      await reload();
      say('That training run is now in use.');
    } catch (e) {
      say(reason(e), true);
    }
  }
  async function dropStarters() {
    if (!confirm('Delete the starter sample answers? Retrain afterwards so the model learns only from real marking.')) return;
    try {
      const r = await craftmark<{ deleted: number }>(client, 'delete_starters');
      say(`${r.deleted} starter answers deleted. Retrain the model now.`);
      await reload();
    } catch (e) {
      say(reason(e), true);
    }
  }

  return (
    <>
      <div className="cm-cards">
        <div className="cm-card"><b>{pct(m?.points?.exact)}</b><small>Exact mark agreement, 1 to 5 mark questions</small></div>
        <div className="cm-card"><b>{pct(rel?.exact)}</b><small>Exactly right among marks it releases ({pct(rel?.rate)} of answers)</small></div>
        <div className="cm-card"><b>{pct(m?.levels?.level_agreement)}</b><small>Right level, 6 and 9 mark questions</small></div>
        <div className="cm-card"><b>{o.examples.total}</b><small>Marked answers to learn from ({o.examples.teacher} yours)</small></div>
        <div className="cm-card"><b>{o.queue}</b><small>Answers waiting for your check</small></div>
      </div>
      <section className="cm-section">
        <h2>Training</h2>
        <p className="cm-muted">
          Every mark you give a written answer in homework is saved as training data. Retrain to make the model learn from it.
          Accuracy is measured on answers held back from training, so it is a fair test.
        </p>
        <div className="cm-row">
          <button className="ep-btn primary" disabled={busy || !o.admin} onClick={() => void train()}>
            {busy ? 'Training…' : 'Train the model now'}
          </button>
          <span className="cm-muted">
            In use: {o.model ? `${o.model.version}, trained on ${o.model.examples} answers, ${new Date(o.model.created_at).toLocaleString('en-GB')}` : 'no trained model yet'}
          </span>
        </div>
        {o.examples.starter > 0 && (
          <p className="cm-muted">
            {o.examples.starter} of the answers are starter samples written to train the first model.{' '}
            <button className="ep-btn small" onClick={() => void dropStarters()}>Delete starter answers</button>
          </p>
        )}
        {o.history.length > 0 && (
          <table className="cm-table">
            <thead><tr><th>Run</th><th>Answers</th><th>Exact (points)</th><th>Within 1</th><th>Right level</th><th /></tr></thead>
            <tbody>
              {o.history.map((h) => (
                <tr key={h.id}>
                  <td>#{h.id} · {new Date(h.created_at).toLocaleDateString('en-GB')}</td>
                  <td>{h.examples}</td>
                  <td>{pct(h.metrics.points?.exact)}</td>
                  <td>{pct(h.metrics.points?.within1)}</td>
                  <td>{pct(h.metrics.levels?.level_agreement)}</td>
                  <td>{h.active ? <b>In use</b> : <button className="ep-btn small" onClick={() => void activate(h.id)}>Use this run</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="cm-section">
        <h2>Releasing marks</h2>
        <div className="cm-row">
          <label><input type="checkbox" checked={o.settings.enabled} disabled={!o.admin} onChange={(e) => void setting({ enabled: e.target.checked })} /> Auto-marking on</label>
          <label><input type="checkbox" checked={o.settings.auto_release} disabled={!o.admin} onChange={(e) => void setting({ auto_release: e.target.checked })} /> Release confident marks without a check</label>
          <label><input type="checkbox" checked={o.settings.release_levels} disabled={!o.admin} onChange={(e) => void setting({ release_levels: e.target.checked })} /> Also release 6 and 9 mark answers</label>
        </div>
        <div className="cm-row" style={{ marginTop: 10 }}>
          <label>
            Release only when at least{' '}
            <select value={threshold} disabled={!o.admin} onChange={(e) => void setting({ min_confidence: Number(e.target.value) })}>
              {['0.70', '0.80', '0.90', '0.95'].map((t) => <option key={t} value={t}>{Math.round(Number(t) * 100)}%</option>)}
            </select>{' '}
            sure
          </label>
          {m?.points?.release && (
            <span className="cm-muted">
              On held-back answers: {Object.entries(m.points.release).map(([t, r]) => `${Math.round(Number(t) * 100)}% → releases ${pct(r.rate)}, ${pct(r.exact)} right`).join(' · ')}
            </span>
          )}
        </div>
      </section>
    </>
  );
}

// ------------------------------------------------------------ review view

function ReviewView({ reload, say }: { reload: () => Promise<void>; say: Say }) {
  const { client } = useAdmin();
  const [which, setWhich] = useState<'flagged' | 'released'>('flagged');
  const [items, setItems] = useState<QueueItem[]>();
  const load = useCallback(async () => {
    try {
      setItems(await craftmark<QueueItem[]>(client, 'queue', { view: which }));
    } catch (e) {
      say(reason(e), true);
    }
  }, [client, which, say]);
  useEffect(() => void load(), [load]);

  return (
    <section className="cm-section">
      <div className="cm-row">
        <button className="ep-btn small" aria-pressed={which === 'flagged'} onClick={() => setWhich('flagged')}>Waiting for you</button>
        <button className="ep-btn small" aria-pressed={which === 'released'} onClick={() => setWhich('released')}>Released automatically (spot-check)</button>
      </div>
      <p className="cm-muted">
        Your homework only. Saving a mark here saves it on the homework and teaches the model.
      </p>
      {!items && <p role="status">Loading…</p>}
      {items?.length === 0 && <p>Nothing here.</p>}
      {items?.map((it) => (
        <ReviewItem key={it.attempt + it.position} it={it} done={async () => { await load(); await reload(); }} say={say} />
      ))}
    </section>
  );
}

function ReviewItem({ it, done, say }: { it: QueueItem; done: () => Promise<void>; say: Say }) {
  const { client } = useAdmin();
  const s = it.suggestion;
  const [marks, setMarks] = useState(String(it.auto_marks ?? s.marks));
  const [points, setPoints] = useState<Record<string, boolean>>(
    Object.fromEntries((s.points ?? []).map((p) => [p.id, p.credited])),
  );
  const [busy, setBusy] = useState(false);
  const hasPoints = (s.points?.length ?? 0) > 0;
  async function save() {
    setBusy(true);
    try {
      await craftmark(client, 'confirm', { attempt: it.attempt, position: it.position, marks: Number(marks), ...(hasPoints ? { points } : {}) });
      say('Mark saved.');
      await done();
    } catch (e) {
      say(reason(e), true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="cm-item">
      <div className="cm-row">
        <b>{it.pupil}</b>
        <span className="cm-muted">{it.set_title} · {new Date(it.submitted_at).toLocaleString('en-GB')}</span>
      </div>
      <p style={{ margin: '6px 0' }}>{it.question.prompt} <span className="cm-muted">[{it.question.marks}]</span></p>
      <div className="cm-answer">{answerOf(it.response) || <em>No answer</em>}</div>
      <SuggestionPanel s={s} onUse={(m) => setMarks(String(m))} />
      {hasPoints && (
        <div className="cm-row">
          <span className="cm-muted">Points earned:</span>
          {s.points!.map((p) => (
            <label key={p.id}>
              <input type="checkbox" checked={points[p.id]} onChange={(e) => setPoints({ ...points, [p.id]: e.target.checked })} /> {p.id}
            </label>
          ))}
        </div>
      )}
      <div className="cm-row" style={{ marginTop: 8 }}>
        <label>Mark <input type="number" min={0} max={it.question.marks} value={marks} onChange={(e) => setMarks(e.target.value)} style={{ width: 70 }} /> / {it.question.marks}</label>
        <button className="ep-btn primary small" disabled={busy || marks === ''} onClick={() => void save()}>Save mark</button>
      </div>
    </div>
  );
}

// -------------------------------------------------------------- data view

function DataView({ say }: { say: Say }) {
  const { client } = useAdmin();
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<QuestionRow[]>();
  const [open, setOpen] = useState<string>();
  const load = useCallback(async (q: string) => {
    try {
      setRows(await craftmark<QuestionRow[]>(client, 'questions', q ? { search: q } : {}));
    } catch (e) {
      say(reason(e), true);
    }
  }, [client, say]);
  useEffect(() => void load(''), [load]);
  if (open) return <QuestionExamples id={open} back={() => { setOpen(undefined); void load(search); }} say={say} />;
  return (
    <section className="cm-section">
      <form className="cm-row" onSubmit={(e) => { e.preventDefault(); void load(search); }}>
        <input placeholder="Search questions, e.g. firewall or ta4hw" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="ep-btn small">Search</button>
      </form>
      {!rows && <p role="status">Loading…</p>}
      {rows && (
        <table className="cm-table">
          <thead><tr><th>Question</th><th>Marks</th><th>Marked answers</th><th /></tr></thead>
          <tbody>
            {rows.slice(0, 200).map((r) => (
              <tr key={r.id}>
                <td>{r.prompt}<br /><small className="cm-muted">{r.id}{r.source ? ' · ' + r.source : ''}{r.levels ? ' · levels' : ''}</small></td>
                <td>{r.marks}</td>
                <td>{r.examples}{r.teacher ? ` (${r.teacher} yours)` : ''}</td>
                <td><button className="ep-btn small" onClick={() => setOpen(r.id)}>Open</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function QuestionExamples({ id, back, say }: { id: string; back: () => void; say: Say }) {
  const { client } = useAdmin();
  const [q, setQ] = useState<QuestionDetail>();
  const load = useCallback(async () => {
    try {
      setQ(await craftmark<QuestionDetail>(client, 'question', { id }));
    } catch (e) {
      say(reason(e), true);
    }
  }, [client, id, say]);
  useEffect(() => void load(), [load]);
  if (!q) return <p role="status">Loading…</p>;
  return (
    <section className="cm-section">
      <button className="ep-btn small" onClick={back}>← All questions</button>
      <h2 style={{ marginTop: 10 }}>{q.prompt} [{q.marks}]</h2>
      {q.points && q.points.length > 0 && (
        <ul>{q.points.map((p) => <li key={p.id}><b>{p.id}</b> ({p.tag ?? 'point'}): {p.text}</li>)}</ul>
      )}
      {q.answer?.levels && <p className="cm-muted">Levels-marked: give the total mark for each example.</p>}
      <AddExample q={q} done={load} say={say} />
      <h3>Marked answers ({q.examples.length})</h3>
      {q.examples.map((e) => <ExampleRow key={e.id} e={e} q={q} done={load} say={say} />)}
    </section>
  );
}

function PointBoxes({ q, value, set }: { q: QuestionDetail; value: Record<string, boolean>; set: (v: Record<string, boolean>) => void }) {
  if (!q.points?.length || q.answer?.levels) return null;
  return (
    <div className="cm-row">
      <span className="cm-muted">Points earned:</span>
      {q.points.map((p) => (
        <label key={p.id} title={p.text}>
          <input type="checkbox" checked={!!value[p.id]} onChange={(e) => set({ ...value, [p.id]: e.target.checked })} /> {p.id}
        </label>
      ))}
    </div>
  );
}

function AddExample({ q, done, say }: { q: QuestionDetail; done: () => Promise<void>; say: Say }) {
  const { client } = useAdmin();
  const [answer, setAnswer] = useState('');
  const [marks, setMarks] = useState('');
  const [points, setPoints] = useState<Record<string, boolean>>({});
  async function add() {
    try {
      await craftmark(client, 'add_example', {
        question_id: q.id, answer, marks: Number(marks),
        ...(q.points?.length && !q.answer?.levels ? { points } : {}),
      });
      setAnswer(''); setMarks(''); setPoints({});
      say('Example added. Retrain the model to use it.');
      await done();
    } catch (e) {
      say(reason(e), true);
    }
  }
  return (
    <div className="cm-item">
      <h3>Add a marked answer</h3>
      <textarea className="cm-input" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Type an answer a pupil might give" />
      <PointBoxes q={q} value={points} set={setPoints} />
      <div className="cm-row" style={{ marginTop: 8 }}>
        <label>Mark <input type="number" min={0} max={q.marks} value={marks} onChange={(e) => setMarks(e.target.value)} style={{ width: 70 }} /> / {q.marks}</label>
        <button className="ep-btn primary small" disabled={!answer.trim() || marks === ''} onClick={() => void add()}>Add</button>
      </div>
    </div>
  );
}

function ExampleRow({ e, q, done, say }: { e: Example; q: QuestionDetail; done: () => Promise<void>; say: Say }) {
  const { client } = useAdmin();
  const [editing, setEditing] = useState(false);
  const [answer, setAnswer] = useState(e.answer);
  const [marks, setMarks] = useState(String(e.marks));
  const [points, setPoints] = useState<Record<string, boolean>>(e.points ?? {});
  async function save() {
    try {
      await craftmark(client, 'update_example', { id: e.id, answer, marks: Number(marks), ...(q.points?.length && !q.answer?.levels ? { points } : {}) });
      setEditing(false);
      say('Example updated.');
      await done();
    } catch (err) {
      say(reason(err), true);
    }
  }
  async function remove() {
    if (!confirm('Delete this example answer?')) return;
    try {
      await craftmark(client, 'delete_example', { id: e.id });
      await done();
    } catch (err) {
      say(reason(err), true);
    }
  }
  return (
    <div className="cm-item">
      <div className="cm-row">
        <b>{e.marks} / {q.marks}</b>
        <span className={'cm-tag ' + e.source}>{e.source === 'teacher' ? 'Your marking' : e.source === 'starter' ? 'Starter sample' : 'Example'}</span>
        {e.points && <span className="cm-muted">{Object.entries(e.points).map(([k, v]) => `${k} ${v ? '✓' : '✗'}`).join(' · ')}</span>}
        <span style={{ marginLeft: 'auto' }} />
        <button className="ep-btn small" onClick={() => setEditing(!editing)}>{editing ? 'Cancel' : 'Edit'}</button>
        <button className="ep-btn small" onClick={() => void remove()}>Delete</button>
      </div>
      {editing ? (
        <>
          <textarea className="cm-input" value={answer} onChange={(ev) => setAnswer(ev.target.value)} />
          <PointBoxes q={q} value={points} set={setPoints} />
          <div className="cm-row" style={{ marginTop: 8 }}>
            <label>Mark <input type="number" min={0} max={q.marks} value={marks} onChange={(ev) => setMarks(ev.target.value)} style={{ width: 70 }} /></label>
            <button className="ep-btn primary small" onClick={() => void save()}>Save</button>
          </div>
        </>
      ) : (
        <div className="cm-answer">{e.answer}</div>
      )}
    </div>
  );
}

// --------------------------------------------------------------- try view

function TryView() {
  const { client } = useAdmin();
  const [qid, setQid] = useState('ta4hw-9c');
  const [answer, setAnswer] = useState('');
  const [s, setS] = useState<Suggestion>();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    setErr('');
    try {
      const r = await runModel<{ suggestion: Suggestion }>(client, { action: 'predict', question_id: qid.trim(), answer });
      setS(r.suggestion);
    } catch (e) {
      setErr(reason(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="cm-section">
      <p className="cm-muted">Type an answer to any written or short question and see how the model would mark it. Nothing is saved.</p>
      <label>Question ID <input value={qid} onChange={(e) => setQid(e.target.value)} placeholder="e.g. ta4hw-9c" /></label>
      <textarea className="cm-input" style={{ marginTop: 8 }} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="A pupil's answer" />
      <div className="cm-row" style={{ marginTop: 8 }}>
        <button className="ep-btn primary" disabled={busy || !answer.trim() || !qid.trim()} onClick={() => void run()}>{busy ? 'Marking…' : 'Mark it'}</button>
        {err && <span role="alert" className="ca-alert">{err}</span>}
      </div>
      {s && <SuggestionPanel s={s} />}
    </section>
  );
}
