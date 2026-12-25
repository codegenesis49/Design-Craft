// Teacher: build homework from the question bank, a full paper or the labs,
// and choose when its link expires.
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Shuffle } from 'lucide-react';
import { useLearning } from '../learning/session';
import {
  FEEDBACK, homework, KIND, localInput, message, timeLeft, useHomework,
  type Bank, type ClassRow, type FeedbackRule, type Kind,
} from './api';
import './homework.css';

const QUICK = [['1 hour', 1], ['24 hours', 24], ['3 days', 72], ['1 week', 168], ['2 weeks', 336]] as const;
const LABS: Record<string, string> = { logiccraft: 'LogicCraft', codecraft: 'CodeCraft', embedded: 'Embedded systems', iot: 'IoTCraft', systemscraft: 'SystemsCraft' };
const LEVEL = ['', 'Easier', 'Medium', 'Harder'];
const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

export function NewHomework() {
  const { client } = useLearning();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { data: bank, error } = useHomework<Bank>(client, 'bank');
  const { data: classes } = useHomework<ClassRow[]>(client, 'classes');
  const [title, setTitle] = useState(params.get('title') ?? '');
  const [kind, setKind] = useState<Kind>('homework');
  const [classId, setClassId] = useState(params.get('class') ?? '');
  const [instructions, setInstructions] = useState('');
  const [expires, setExpires] = useState(() => localInput(new Date(Date.now() + 168 * 3600_000)));
  const [feedback, setFeedback] = useState<FeedbackRule>('after_expiry');
  const [tab, setTab] = useState<'questions' | 'paper'>('questions');
  const [course, setCourse] = useState(params.get('course') ?? '');
  const [topic, setTopic] = useState('');
  const [find, setFind] = useState(params.get('find') ?? '');
  const [questions, setQuestions] = useState<string[]>([]);
  const [paper, setPaper] = useState('');
  const [labs, setLabs] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const here = course || bank?.courses[0]?.id || '';
  const topics = bank?.topics.filter((t) => t.course === here) ?? [];
  const shown = useMemo(() => {
    const ids = new Set(topic ? [topic] : topics.map((t) => t.id));
    const words = find.trim().toLowerCase();
    return (bank?.questions ?? []).filter((q) => ids.has(q.topic) && (!words || (q.prompt + ' ' + q.kind + ' ' + q.spec).toLowerCase().includes(words)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bank, here, topic, find]);
  const left = Date.parse(expires) - Date.now();
  const picked = bank?.papers.find((p) => p.id === paper);
  const activities = bank?.activities.filter((a) => labs.includes(a.id)) ?? [];
  const marks =
    (tab === 'paper' ? picked?.marks ?? 0 : (bank?.questions ?? []).reduce((s, q) => s + (questions.includes(q.id) ? q.marks : 0), 0)) +
    activities.reduce((s, a) => s + a.marks, 0);
  const tasks = (tab === 'paper' ? (paper ? 1 : 0) : questions.length) + labs.length;
  const why = !title.trim() ? 'Add a title.' : !(left > 60_000) ? 'Choose an expiry time in the future.' : !tasks ? 'Choose at least one question, paper or activity.'
    : tab === 'questions' && tasks > 100 ? 'Choose 100 tasks or fewer.' : '';

  async function create() {
    setBusy(true);
    setProblem('');
    try {
      const { id } = await homework<{ id: string }>(client, 'create', {
        title, kind, instructions, feedback,
        class_id: classId || null,
        expires_at: new Date(expires).toISOString(),
        ...(tab === 'paper' ? { paper: paper || null } : { questions }),
        activities: activities.map(({ id, version }) => ({ id, version })),
      });
      navigate('/teacher/assignments/' + id + '?new=1');
    } catch (e) {
      setProblem(message(e));
      setBusy(false);
    }
  }

  return (
    <div className="hw">
      <Link to="/teacher/assignments">Back to homework and assignments</Link>
      <h1>Create a homework link</h1>
      {error && <p role="alert">{error}</p>}
      {!bank && !error && <p role="status">Loading questions…</p>}
      {bank && (
        <>
          <section className="panel hw-form">
            <h2>1. Details and expiry</h2>
            <label className="wide">
              Title
              <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Week 3: network security" />
            </label>
            <label>
              Type
              <select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
                {(Object.keys(KIND) as Kind[]).map((k) => <option key={k} value={k}>{KIND[k]}</option>)}
              </select>
            </label>
            <label>
              Class
              <select value={classId} onChange={(e) => setClassId(e.target.value)}>
                <option value="">Anyone with the link</option>
                {classes?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label>
              Link expires
              <input type="datetime-local" value={expires} onChange={(e) => setExpires(e.target.value)} />
            </label>
            <div className="hw-chips" role="group" aria-label="Quick expiry times">
              {QUICK.map(([label, h]) => (
                <button type="button" key={h} onClick={() => setExpires(localInput(new Date(Date.now() + h * 3600_000)))}>{label}</button>
              ))}
              <small>{Number.isNaN(left) ? '' : timeLeft(left)}</small>
            </div>
            <label>
              Pupils see marks and answers
              <select value={feedback} onChange={(e) => setFeedback(e.target.value as FeedbackRule)}>
                {(Object.keys(FEEDBACK) as FeedbackRule[]).map((k) => <option key={k} value={k}>{FEEDBACK[k]}</option>)}
              </select>
            </label>
            <label className="wide">
              Instructions (optional)
              <textarea value={instructions} maxLength={2000} onChange={(e) => setInstructions(e.target.value)} />
            </label>
            <p className="wide">
              {classId ? 'Pupils in the class see this on their dashboard. Anyone else who opens the link joins the class.' : 'Only pupils you give the link to can see this.'}{' '}
              When the link expires, saved answers are handed in automatically.
            </p>
          </section>
          <section className="panel">
            <h2>2. Questions</h2>
            <div className="hw-chips" role="group" aria-label="Choose from">
              <button type="button" aria-pressed={tab === 'questions'} onClick={() => setTab('questions')}>Pick questions</button>
              <button type="button" aria-pressed={tab === 'paper'} onClick={() => setTab('paper')}>Use a full paper</button>
            </div>
            {tab === 'paper' ? (
              <div className="hw-pick">
                {bank.papers.map((p) => (
                  <label key={p.id}>
                    <input type="radio" name="paper" checked={paper === p.id} onChange={() => (setPaper(p.id), title || setTitle(p.title))} />
                    <span>
                      <b>{p.title}</b>
                      <small>{p.series} {p.number} · {p.marks} marks{p.left_out > 0 && ` · ${p.left_out} design or mind map ${p.left_out === 1 ? 'question is' : 'questions are'} left out`}</small>
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <>
                <div className="hw-row">
                  <label>Course
                    <select value={here} onChange={(e) => (setCourse(e.target.value), setTopic(''))}>
                      {bank.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                    </select>
                  </label>
                  <label>Topic
                    <select value={topic} onChange={(e) => setTopic(e.target.value)}>
                      <option value="">All topics</option>
                      {topics.map((t) => <option key={t.id} value={t.id}>{t.code} {t.title}</option>)}
                    </select>
                  </label>
                  <label>Search
                    <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Word or question type" />
                  </label>
                  <button
                    type="button"
                    disabled={!shown.some((q) => !questions.includes(q.id))}
                    onClick={() => {
                      const pool = shown.filter((q) => !questions.includes(q.id)).map((q) => q.id);
                      const extra: string[] = [];
                      while (extra.length < 10 && pool.length) extra.push(...pool.splice(Math.floor(Math.random() * pool.length), 1));
                      setQuestions([...questions, ...extra]);
                    }}
                  >
                    <Shuffle size={15} /> Add 10 at random
                  </button>
                </div>
                <p>{shown.length} questions here · {questions.length} chosen {questions.length > 0 && <button type="button" className="hw-quiet" onClick={() => setQuestions([])}>Clear chosen</button>}</p>
                <div className="hw-pick tall" tabIndex={0} role="group" aria-label="Questions">
                  {shown.map((q) => (
                    <label key={q.id}>
                      <input type="checkbox" checked={questions.includes(q.id)} onChange={() => setQuestions(toggle(questions, q.id))} />
                      <span>
                        <b>{q.prompt}</b>
                        <small>{q.spec} · {q.kind} · {q.marks} {q.marks === 1 ? 'mark' : 'marks'} · {LEVEL[q.difficulty]}{q.scenario ? ' · has a scenario' : ''}</small>
                      </span>
                    </label>
                  ))}
                </div>
              </>
            )}
          </section>
          <section className="panel">
            <h2>3. Lab activities (optional)</h2>
            <div className="hw-pick">
              {bank.activities.map((a) => (
                <label key={a.id}>
                  <input type="checkbox" checked={labs.includes(a.id)} onChange={() => setLabs(toggle(labs, a.id))} />
                  <span>
                    <b>{a.title}</b>
                    <small>{LABS[a.lab] ?? a.lab} · {a.marks} marks · about {a.minutes} minutes · {a.summary}</small>
                  </span>
                </label>
              ))}
            </div>
          </section>
          <div className="hw-bar">
            <span>
              <strong>{tab === 'paper' && picked ? '1 paper' : `${questions.length} questions`}{labs.length > 0 && ` + ${labs.length} lab ${labs.length === 1 ? 'activity' : 'activities'}`}</strong> · {marks} marks
              {(problem || why) && <small role={problem ? 'alert' : undefined}>{problem || why}</small>}
            </span>
            <button className="action primary" disabled={busy || !!why} onClick={() => void create()}>
              {busy ? 'Creating…' : 'Create link'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
