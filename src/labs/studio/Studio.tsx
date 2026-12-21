import { useEffect, useMemo, useState } from 'react';
import { Link, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, BarChart3, ClipboardList, ExternalLink, Plus, Trash2, Users } from 'lucide-react';
import { LabShell, Pill } from '../shell';
import { activity } from '../core/activity';
import { objective, objectiveLabel, objectives, qualifications, topic, type QualificationId } from '../core/curriculum';
import { MODE_LABEL } from '../core/CheckPanel';
import { useLearning } from '../../learning/session';
import { studioApi, type StudioApi } from './api';
import { catalogue, LAB_NAMES } from './renderers';
import { MISCONCEPTIONS, NEXT_STEPS, STAGES, summarise, type Assignment, type AssignmentItem, type ClassGroup, type Stage, type Submission } from './model';

const ACCENT = '#4054d8';
const DEMO_PUPILS = ['Ada', 'Bilal', 'Chen', 'Dami', 'Ellie'];

export function useStudio(): StudioApi {
  const { client, user } = useLearning();
  return useMemo(() => studioApi(client, !!user), [client, user]);
}

function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [v, setV] = useState<T | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    fn().then((x) => live && setV(x), (e) => live && setError(String(e.message ?? e)));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { v, error, set: setV };
}

function StorageBanner({ api }: { api: StudioApi }) {
  return api.kind === 'local' ? (
    <p className="st-banner">
      Preview mode: classes, assignments and pupil work are stored in this browser only. Cloud classes switch on when the labs database
      migration is approved.
    </p>
  ) : null;
}

function Home() {
  const api = useStudio();
  const [tick, setTick] = useState(0);
  const classes = useLoad(() => api.classes(), [api, tick]);
  const assignments = useLoad(() => api.assignments(), [api, tick]);
  const [name, setName] = useState('');
  const [qual, setQual] = useState<QualificationId>('ocr-j277');
  const [pupils, setPupils] = useState('');
  return (
    <div className="lab-hub">
      <header>
        <h1>Teaching Studio</h1>
        <p>Create classes, build assignments from any lab, and follow each pupil's progress against the learning objectives.</p>
      </header>
      <StorageBanner api={api} />
      <div className="st-cols">
        <section className="st-card">
          <h2>
            <Users size={18} /> Classes
          </h2>
          {classes.v?.length ? (
            <ul className="st-list">
              {classes.v.map((c) => (
                <li key={c.id}>
                  <strong>{c.name}</strong> <span className="lab-chip">{qualifications[c.qualification].title}</span>
                  <small>
                    {c.pupils.length} pupils · join code <code>{c.joinCode}</code>
                  </small>
                  <Link className="lab-btn sm" to={`/studio/new?class=${c.id}`}>
                    <Plus size={14} /> New assignment
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="lab-note">No classes yet.</p>
          )}
          <form
            className="st-form"
            onSubmit={async (e) => {
              e.preventDefault();
              await api.createClass({ name, qualification: qual, pupils: pupils.split(/[\n,]/).map((x) => x.trim()).filter(Boolean) });
              setName('');
              setPupils('');
              setTick((t) => t + 1);
            }}
          >
            <h3>Create a class</h3>
            <label>
              Class name <input value={name} onChange={(e) => setName(e.target.value)} placeholder="10C Computer Science" required />
            </label>
            <label>
              Specification{' '}
              <select value={qual} onChange={(e) => setQual(e.target.value as QualificationId)}>
                {Object.entries(qualifications).map(([id, q]) => (
                  <option key={id} value={id}>
                    {q.title} ({q.spec})
                  </option>
                ))}
              </select>
            </label>
            {api.kind === 'local' && (
              <label>
                Pupils (preview only, first names){' '}
                <textarea rows={2} value={pupils} onChange={(e) => setPupils(e.target.value)} placeholder="One per line" />
                <button type="button" className="lab-btn ghost xs" onClick={() => setPupils(DEMO_PUPILS.join('\n'))}>
                  Use five demo pupils
                </button>
              </label>
            )}
            <button className="lab-btn primary">Create class</button>
          </form>
        </section>
        <section className="st-card">
          <h2>
            <ClipboardList size={18} /> Assignments
          </h2>
          {assignments.v?.length ? (
            <ul className="st-list">
              {assignments.v.map((a) => (
                <li key={a.id}>
                  <strong>{a.title}</strong> <Pill tone={a.status === 'published' ? 'ok' : 'muted'}>{a.status}</Pill>
                  <small>
                    {a.kind} · {a.items.length} activities · {classes.v?.find((c) => c.id === a.classId)?.name}
                  </small>
                  <span className="st-actions">
                    <Link className="lab-btn sm" to={`/studio/assignment/${a.id}`}>
                      <BarChart3 size={14} /> Progress
                    </Link>
                    <Link className="lab-btn ghost sm" to={`/studio/edit/${a.id}`}>
                      Edit
                    </Link>
                    <Link className="lab-btn ghost sm" to={`/assignment/${a.id}`}>
                      Pupil view
                    </Link>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="lab-note">Create a class, then build an assignment from the labs.</p>
          )}
        </section>
      </div>
      <Curriculum />
    </div>
  );
}

function Curriculum() {
  const [qual, setQual] = useState<QualificationId>('ocr-j277');
  const acts = catalogue();
  const objs = objectives.filter((o) => topic(o.topic)?.qualification === qual);
  return (
    <section className="st-card">
      <h2>Curriculum and resources</h2>
      <label>
        Specification{' '}
        <select value={qual} onChange={(e) => setQual(e.target.value as QualificationId)}>
          {Object.entries(qualifications).map(([id, q]) => (
            <option key={id} value={id}>
              {q.title}
            </option>
          ))}
        </select>
      </label>
      <table className="st-table">
        <thead>
          <tr>
            <th scope="col">Topic</th>
            <th scope="col">Learning objective</th>
            <th scope="col">Interactive activities</th>
          </tr>
        </thead>
        <tbody>
          {objs.map((o) => {
            const list = acts.filter((a) => a.objectives.includes(o.id));
            return (
              <tr key={o.id}>
                <td>
                  <span className="lab-chip">{objectiveLabel(o.id)}</span> {topic(o.topic)?.title}
                </td>
                <td>{o.text}</td>
                <td>
                  {list.length
                    ? list.map((a) => (
                        <Link key={a.id} to={a.route} className="st-res">
                          {a.title} <ExternalLink size={12} />
                        </Link>
                      ))
                    : <span className="lab-note">None yet</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

const TEMPLATE: AssignmentItem[] = [
  { activityId: 'logic.streetlight', version: 1, mode: 'guided', feedback: 'full', stage: 'we-do' },
  { activityId: 'code.traffic-sequence', version: 1, mode: 'guided', feedback: 'full', stage: 'you-do' },
  { activityId: 'embedded.thermostat', version: 1, mode: 'independent', feedback: 'criteria', stage: 'you-do' },
  { activityId: 'iot.greenhouse', version: 1, mode: 'independent', feedback: 'criteria', stage: 'homework' },
];

function Builder() {
  const api = useStudio();
  const nav = useNavigate();
  const { id } = useParams();
  const [params] = useSearchParams();
  const classes = useLoad(() => api.classes(), [api]);
  const existing = useLoad(() => (id ? api.assignment(id) : Promise.resolve(null)), [api, id]);
  const [a, setA] = useState<Omit<Assignment, 'id' | 'createdAt'> & { id?: string }>({
    classId: params.get('class') ?? '',
    title: '',
    kind: 'classwork',
    instructions: '',
    due: null,
    gamified: false,
    items: [],
    status: 'draft',
  });
  useEffect(() => {
    if (existing.v) setA(existing.v);
  }, [existing.v]);
  useEffect(() => {
    if (!a.classId && classes.v?.[0]) setA((x) => ({ ...x, classId: classes.v![0].id }));
  }, [classes.v, a.classId]);
  const acts = catalogue();
  const total = a.items.reduce((s, it) => s + (activity(it.activityId, it.version)?.criteria.reduce((m, c) => m + c.marks, 0) ?? 0), 0);
  const setItem = (i: number, p: Partial<AssignmentItem>) => setA({ ...a, items: a.items.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const move = (i: number, d: number) => {
    const items = [...a.items];
    [items[i], items[i + d]] = [items[i + d], items[i]];
    setA({ ...a, items });
  };
  const save = async (status: Assignment['status']) => {
    const saved = await api.saveAssignment({ ...a, status });
    nav(status === 'published' ? `/studio/assignment/${saved.id}` : `/studio/edit/${saved.id}`);
  };
  if (classes.v && !classes.v.length)
    return (
      <div className="lab-hub">
        <p>
          Create a class first. <Link to="/studio">Back to the studio</Link>
        </p>
      </div>
    );
  return (
    <div className="lab-hub st-builder">
      <header>
        <h1>{id ? 'Edit assignment' : 'New assignment'}</h1>
        <p>Combine activities from different labs. Each activity keeps its own requirements, tests and marks; you choose how it is presented.</p>
      </header>
      <StorageBanner api={api} />
      <div className="st-cols">
        <section className="st-card">
          <label>
            Title <input value={a.title} onChange={(e) => setA({ ...a, title: e.target.value })} placeholder="Smart city engineering project" />
          </label>
          <div className="st-row">
            <label>
              Class{' '}
              <select value={a.classId} onChange={(e) => setA({ ...a, classId: e.target.value })}>
                {classes.v?.map((c: ClassGroup) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Type{' '}
              <select value={a.kind} onChange={(e) => setA({ ...a, kind: e.target.value as Assignment['kind'] })}>
                <option value="classwork">Classwork</option>
                <option value="homework">Homework</option>
                <option value="assessment">Assessment</option>
              </select>
            </label>
            <label>
              Due <input type="date" value={a.due ?? ''} onChange={(e) => setA({ ...a, due: e.target.value || null })} />
            </label>
          </div>
          <label>
            Instructions for pupils <textarea rows={2} value={a.instructions} onChange={(e) => setA({ ...a, instructions: e.target.value })} />
          </label>
          <label className="gh-toggle">
            <input type="checkbox" checked={a.gamified} onChange={(e) => setA({ ...a, gamified: e.target.checked })} /> Show XP and badges to pupils (optional; marks and objectives are reported either way)
          </label>
          <h3>
            Activities <small>{total} marks</small>
          </h3>
          {!a.items.length && (
            <p className="lab-note">
              Add activities from the list, or{' '}
              <button className="lab-btn ghost xs" onClick={() => setA({ ...a, title: a.title || 'Smart city engineering project', items: TEMPLATE })}>
                use the smart city template
              </button>
            </p>
          )}
          <ol className="st-items">
            {a.items.map((it, i) => {
              const d = activity(it.activityId, it.version);
              return (
                <li key={i}>
                  <div className="st-item-head">
                    <strong>
                      {i + 1}. {d?.title}
                    </strong>
                    <span className="lab-chip">{d && LAB_NAMES[d.lab]}</span>
                    <small>v{it.version}</small>
                    <span className="st-actions">
                      <button className="lab-icon" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                        <ArrowUp size={14} />
                      </button>
                      <button className="lab-icon" aria-label="Move down" disabled={i === a.items.length - 1} onClick={() => move(i, 1)}>
                        <ArrowDown size={14} />
                      </button>
                      <button className="lab-icon" aria-label={`Remove ${d?.title}`} onClick={() => setA({ ...a, items: a.items.filter((_, j) => j !== i) })}>
                        <Trash2 size={14} />
                      </button>
                    </span>
                  </div>
                  <div className="st-row">
                    <label>
                      Lesson stage{' '}
                      <select value={it.stage ?? ''} onChange={(e) => setItem(i, { stage: (e.target.value || undefined) as Stage })}>
                        <option value="">None</option>
                        {Object.entries(STAGES).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Mode{' '}
                      <select value={it.mode} onChange={(e) => setItem(i, { mode: e.target.value as AssignmentItem['mode'] })}>
                        {Object.entries(MODE_LABEL).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Feedback{' '}
                      <select value={it.feedback} onChange={(e) => setItem(i, { feedback: e.target.value as AssignmentItem['feedback'] })}>
                        <option value="full">Full feedback and hints</option>
                        <option value="criteria">Criteria and explanations</option>
                        <option value="score">Score only</option>
                        <option value="none">Nothing until released</option>
                      </select>
                    </label>
                  </div>
                  <p className="lab-note">{d?.objectives.map((o) => objectiveLabel(o)).filter((x, k, arr) => arr.indexOf(x) === k).join(' · ')} · {d?.estimatedMinutes} min</p>
                </li>
              );
            })}
          </ol>
          <div className="st-row">
            <button className="lab-btn" onClick={() => save('draft')} disabled={!a.items.length || !a.title.trim()}>
              Save draft
            </button>
            <button className="lab-btn primary" onClick={() => save('published')} disabled={!a.items.length || !a.title.trim()}>
              Publish to class
            </button>
          </div>
        </section>
        <section className="st-card">
          <h2>Activity bank</h2>
          {(['logiccraft', 'codecraft', 'embedded', 'iot'] as const).map((lab) => (
            <div key={lab}>
              <h3>{LAB_NAMES[lab]}</h3>
              <ul className="st-bank">
                {acts
                  .filter((x) => x.lab === lab)
                  .map((x) => (
                    <li key={x.id}>
                      <div>
                        <strong>{x.title}</strong>
                        <small>
                          {x.summary} · {x.criteria.reduce((s, c) => s + c.marks, 0)} marks
                        </small>
                      </div>
                      <Link className="lab-btn ghost xs" to={x.route} target="_blank" title="Open to demonstrate">
                        <ExternalLink size={12} />
                      </Link>
                      <button
                        className="lab-btn sm"
                        aria-label={`Add ${x.title}`}
                        onClick={() => setA({ ...a, items: [...a.items, { activityId: x.id, version: x.version, mode: x.defaultMode, feedback: x.defaultFeedback }] })}
                      >
                        <Plus size={14} /> Add
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}

function summary(activityId: string, artefact: unknown) {
  const a = artefact as any;
  if (activityId.startsWith('code.')) return <pre className="cc-console">{a.code}</pre>;
  if (activityId.startsWith('logic.'))
    return (
      <p className="lab-mono">
        {a.circuit.nodes.length} components, {a.circuit.wires.length} wires, {a.tested.length} combinations tested
      </p>
    );
  if (activityId === 'iot.greenhouse')
    return (
      <ul className="lab-mono">
        {a.rules.map((r: any, i: number) => (
          <li key={i}>
            IF {r.sensor} {r.op} {r.value} THEN {r.actuator} {r.action}
          </li>
        ))}
      </ul>
    );
  if (activityId === 'embedded.thermostat')
    return (
      <p className="lab-mono">
        day {a.dayTarget} °C from {a.dayStart}:00 · night {a.nightTarget} °C from {a.nightStart}:00 · margin ±{a.band} °C
      </p>
    );
  return null;
}

function ProgressView() {
  const api = useStudio();
  const { id = '' } = useParams();
  const a = useLoad(() => api.assignment(id), [api, id]);
  const classes = useLoad(() => api.classes(), [api]);
  const subs = useLoad(() => api.submissions(id), [api, id]);
  const [detail, setDetail] = useState<{ pupil: string; activity: string } | null>(null);
  if (!a.v) return <div className="lab-hub">{a.error || 'Loading…'}</div>;
  const cls = classes.v?.find((c) => c.id === a.v!.classId);
  const pupils = cls?.pupils ?? [];
  const s = summarise(a.v, pupils, subs.v ?? []);
  const latest = detail && (subs.v ?? []).filter((x) => x.pupilId === detail.pupil && x.activityId === detail.activity).sort((x, y) => (x.submittedAt < y.submittedAt ? 1 : -1))[0];
  return (
    <div className="lab-hub st-progress">
      <header>
        <h1>{a.v.title}</h1>
        <p>
          {cls?.name} · {a.v.kind} · {a.v.items.length} activities · <Link to={`/assignment/${a.v.id}`}>Open the pupil view</Link>
        </p>
      </header>
      <section className="st-card">
        <h2>Pupils</h2>
        <div className="st-scroll">
          <table className="st-table st-grid">
            <thead>
              <tr>
                <th scope="col">Pupil</th>
                {a.v.items.map((it, i) => (
                  <th key={i} scope="col">
                    {i + 1}. {activity(it.activityId, it.version)?.title}
                  </th>
                ))}
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {s.rows.map((r) => (
                <tr key={r.pupil.id}>
                  <th scope="row">{r.pupil.name}</th>
                  {r.items.map((it) => (
                    <td key={it.activityId}>
                      {it.best === null ? (
                        <span className="lab-note">Not started</span>
                      ) : (
                        <button className={`st-cell ${it.best === it.max ? 'ok' : it.best / it.max >= 0.5 ? 'mid' : 'low'}`} onClick={() => setDetail({ pupil: r.pupil.id, activity: it.activityId })}>
                          {it.best}/{it.max}
                          <small>
                            {it.attempts} {it.attempts === 1 ? 'check' : 'checks'}
                          </small>
                        </button>
                      )}
                    </td>
                  ))}
                  <td>
                    <strong>
                      {r.total}/{r.max}
                    </strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {latest && (
        <section className="st-card" aria-label="Submission">
          <h2>
            {pupils.find((p) => p.id === latest.pupilId)?.name}: {activity(latest.activityId)?.title} <small>attempt {latest.attempt}</small>
          </h2>
          {summary(latest.activityId, latest.artefact)}
          <ul className="lab-criteria">
            {latest.result.criteria.map((c) => (
              <li key={c.id} className={c.met ? 'ok' : 'fail'}>
                <div>
                  <strong>{c.label}</strong> <small>{c.awarded}/{c.marks}</small>
                  <p>{c.feedback}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="st-cols">
        <section className="st-card">
          <h2>Learning objectives</h2>
          {[...s.objectives.entries()].map(([o, v]) => (
            <div key={o} className="st-obj">
              <span>
                <span className="lab-chip">{objectiveLabel(o)}</span> {objective(o)?.text}
              </span>
              <meter min={0} max={1} low={0.5} high={0.8} optimum={1} value={v.awarded / v.possible} />
              <small>{Math.round((100 * v.awarded) / v.possible)}%</small>
            </div>
          ))}
          {!s.objectives.size && <p className="lab-note">Results appear as pupils check their work.</p>}
        </section>
        <section className="st-card">
          <h2>Common misconceptions</h2>
          {[...s.misconceptions.entries()]
            .sort((x, y) => y[1].pupils.size - x[1].pupils.size)
            .map(([m, v]) => (
              <div key={m} className="st-mis">
                <strong>{MISCONCEPTIONS[m] ?? m}</strong>
                <small>
                  {v.pupils.size} pupil{v.pupils.size === 1 ? '' : 's'} · {activity(v.activity)?.title}
                </small>
                {NEXT_STEPS[m] &&
                  (NEXT_STEPS[m].route.endsWith('.html') ? (
                    <a href={'.' + NEXT_STEPS[m].route} className="st-res">
                      Suggested practice: {NEXT_STEPS[m].label}
                    </a>
                  ) : (
                    <Link to={NEXT_STEPS[m].route} className="st-res">
                      Suggested practice: {NEXT_STEPS[m].label}
                    </Link>
                  ))}
              </div>
            ))}
          {!s.misconceptions.size && <p className="lab-note">None detected yet.</p>}
        </section>
      </div>
    </div>
  );
}

export default function StudioApp() {
  return (
    <LabShell title="Teaching Studio" subtitle="Classes, assignments and progress" accent={ACCENT} back="/labs">
      <Routes>
        <Route index element={<Home />} />
        <Route path="new" element={<Builder />} />
        <Route path="edit/:id" element={<Builder />} />
        <Route path="assignment/:id" element={<ProgressView />} />
      </Routes>
    </LabShell>
  );
}

export type { Submission };
