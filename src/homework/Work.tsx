// The page a homework link opens: #/h/CODE from a link, #/h/id/ID from the
// pupil's dashboard. Pupils sign in first, so every answer has a name. The
// server closes the work when the link expires; this page only shows it.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Circle, Clock, Send } from 'lucide-react';
import { teacher, useLearning } from '../learning/session';
import { answered } from '../examprep/marking';
import { Player, type Slot } from '../examprep/ui/Player';
import { toggle } from '../examprep/store';
import { activity, type MarkResult } from '../labs/core/activity';
import { useArtefact } from '../labs/core/store';
import { LabShell } from '../labs/shell';
import { LAB_NAMES, renderActivity } from '../labs/studio/renderers';
import { ActivityResult } from './Results';
import { homework, KIND, message, timeLeft, when, type HomeworkItem, type Me, type Peek, type Work } from './api';
import { contextsOf, numbers, questionsOf, toItem, total } from './marks';
import { remember } from '../auth/pending';
import { WaitingText } from '../auth/ClassAccount';
import { NameForm } from './NameForm';
import { AnswerReview, QuestionArea } from './Review';
import './homework.css';

const target = (path: string) => {
  const [, , first = '', id = ''] = path.split('/');
  return first === 'id' ? { id } : { code: first.toUpperCase() };
};

export default function HomeworkPage() {
  const location = useLocation();
  const { client, user } = useLearning();
  const at = useMemo(() => target(location.pathname), [location.pathname]);
  const [info, setInfo] = useState<Peek | null>();
  const [work, setWork] = useState<Work>();
  const [needsName, setNeedsName] = useState(false);
  const [waiting, setWaiting] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = 'Homework · ITCraft Lab';
    setInfo(undefined);
    setWork(undefined);
    setProblem('');
    if (at.code) homework<Peek | null>(client, 'peek', at).then(setInfo, (e) => setProblem(message(e)));
  }, [client, at]);
  const open = useCallback(async () => {
    setBusy(true);
    setProblem('');
    try {
      const me = await homework<Me>(client, 'me');
      if (!me.first_name || !me.last_name) return setNeedsName(true);
      setNeedsName(false);
      const opened = await homework<Work | { join_status: string; class: string }>(client, 'open', at);
      // The teacher lets students into this class first.
      if ('join_status' in opened) return setWaiting(opened.class);
      setWaiting('');
      setWork(opened);
    } catch (e) {
      setProblem(message(e));
    } finally {
      setBusy(false);
    }
  }, [client, at]);
  // Work opened from the dashboard, or already started, needs no extra click.
  const pupil = !!user && !teacher(user);
  useEffect(() => {
    if (pupil && at.id) void open();
  }, [pupil, at, open]);

  if (work) return <Attempt key={work.attempt} first={work} />;
  return (
    <main className="hw hw-page">
      {needsName ? (
        <NameForm onSaved={open} />
      ) : (
        <section className="hw-card">
          {info ? (
            <>
              <small>{KIND[info.kind]}</small>
              <h1>{info.title}</h1>
              <p><Clock size={16} aria-hidden="true" /> {info.expired ? 'This link expired ' : 'Hand in before '}<strong>{when(info.expires_at)}</strong>.</p>
            </>
          ) : (
            <h1>{info === null ? 'Homework not found' : 'Homework'}</h1>
          )}
          {info === null && <p>Check the link, or ask your teacher for a new one.</p>}
          {problem && <p role="alert">{problem}</p>}
          {waiting && <div role="status"><p><b>{waiting}</b></p><WaitingText /><p>This homework opens as soon as your teacher approves you.</p></div>}
          {!user && info !== null ? (
            <>
              <p>Sign in so your teacher can see your work. New here? Join your class with the code from your teacher, or create an account with an email address.</p>
              <div className="hw-actions">
                <Link className="hw-btn primary" to="/join" state={{ destination: location }} onClick={() => remember(location)}>Join with a class code</Link>
                <Link className="hw-btn" to="/login" state={{ destination: location }} onClick={() => remember(location)}>Sign in</Link>
                <Link className="hw-btn" to="/register?role=student" state={{ destination: location }} onClick={() => remember(location)}>Use an email address</Link>
              </div>
            </>
          ) : teacher(user) ? (
            <p>You are signed in as a teacher. Pupils open this page with their own accounts. <Link to="/teacher/assignments">See your homework</Link></p>
          ) : info ? (
            <>
              {!info.expired && <p>Your answers save as you work. You can leave and come back until the link expires.</p>}
              <button className="hw-btn primary" disabled={busy} onClick={() => void open()}>
                {busy ? 'Opening…' : waiting ? 'Refresh status' : info.expired ? 'See my work' : 'Open homework'} <ArrowRight size={16} />
              </button>
            </>
          ) : at.id && !problem && !waiting ? <p role="status">Opening…</p> : null}
        </section>
      )}
    </main>
  );
}

const values = (w: Work) => Object.fromEntries(w.items.map((i) => [i.position, w.responses[i.position]?.response]));

function Attempt({ first }: { first: Work }) {
  const { client } = useLearning();
  const navigate = useNavigate();
  const [work, setWork] = useState(first);
  const [responses, setResponses] = useState<Record<number, any>>(() => values(first));
  const [view, setView] = useState<{ question?: number; lab?: number } | null>(null);
  const [flags, setFlags] = useState<string[]>([]);
  const [problem, setProblem] = useState('');
  const [saved, setSaved] = useState('');
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  // The server's clock decides, so count down from its time, not this device's.
  const offset = useMemo(() => Date.parse(work.server_time) - Date.now(), [work.server_time]);
  const [now, setNow] = useState(() => Date.now() + offset);
  const left = Date.parse(work.expires_at) - now;
  const done = work.status === 'submitted';

  const waiting = useRef(new Map<number, unknown>());
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const flushing = useRef<Promise<void>>(Promise.resolve());
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    // One save at a time, so an older answer can never land after a newer one.
    const run = flushing.current.catch(() => {}).then(async () => {
      for (const [position, response] of [...waiting.current]) {
        await homework(client, 'save', { attempt: work.attempt, position, response });
        if (waiting.current.get(position) === response) waiting.current.delete(position);
      }
      setProblem('');
      setSaved('All answers saved');
    });
    flushing.current = run;
    return run;
  }, [client, work.attempt]);
  const failed = useCallback((e: unknown) => {
    setSaved('');
    setProblem('Not saved yet. ' + message(e));
    if (waiting.current.size) timer.current = setTimeout(() => void flush().catch(() => {}), 8000);
  }, [flush]);
  const save = (position: number, response: unknown) => {
    setResponses((r) => ({ ...r, [position]: response }));
    waiting.current.set(position, response);
    setSaved('Saving…');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush().catch(failed), 700);
  };
  const reload = useCallback(async () => {
    const w = await homework<Work>(client, 'open', { id: work.id });
    setWork(w);
    setResponses(values(w));
    if (w.status === 'submitted') setView(null);
  }, [client, work.id]);

  useEffect(() => {
    // Leaving the page with a save still waiting sends it straight away.
    const hide = () => document.visibilityState === 'hidden' && waiting.current.size && void flush().catch(() => {});
    const warn = (e: BeforeUnloadEvent) => waiting.current.size && e.preventDefault();
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('beforeunload', warn);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('beforeunload', warn);
      if (waiting.current.size) void flush().catch(() => {});
      clearTimeout(timer.current);
    };
  }, [flush]);
  const phase = useRef(0);
  useEffect(() => {
    phase.current = 0;
    if (done) return;
    const end = Date.parse(work.expires_at);
    const id = setInterval(() => {
      const t = Date.now() + offset;
      setNow(t);
      if (phase.current === 0 && end - t < 4000) {
        phase.current = 1;
        void flush().catch(() => {});
      }
      if (phase.current === 1 && end - t < -1500) {
        phase.current = 2;
        waiting.current.clear();
        reload().catch((e) => setProblem(message(e)));
      }
    }, 1000);
    return () => clearInterval(id);
  }, [done, work.expires_at, offset, flush, reload]);

  const questions = useMemo(() => questionsOf(work.items).map((q) => ({ q, item: toItem(q) })), [work.items]);
  const byId = useMemo(() => new Map(questions.map((x) => [x.item.id, x])), [questions]);
  const contexts = useMemo(() => contextsOf(work), [work]);
  const n = useMemo(() => numbers(work), [work]);
  const labs = work.items.filter((i): i is Extract<HomeworkItem, { kind: 'activity' }> => i.kind === 'activity');
  const isDone = (x: (typeof questions)[number]) => answered(x.item, responses[x.q.position]?.value);
  const missing = questions.filter((x) => !isDone(x)).map((x) => n[x.item.id]);
  const missingLabs = labs.filter((l) => !responses[l.position]).length;

  async function handIn() {
    setBusy(true);
    try {
      await flush();
      const w = await homework<Work>(client, 'submit', { attempt: work.attempt });
      setWork(w);
      setResponses(values(w));
      setAsking(false);
      setView(null);
    } catch (e) {
      setProblem(message(e));
    } finally {
      setBusy(false);
    }
  }

  const banner = problem && <p className="hw-alert" role="alert">{problem}</p>;
  const clock = <span className={'hw-clock' + (left < 15 * 60_000 ? ' soon' : '')}><Clock size={15} aria-hidden="true" /> {timeLeft(left)}</span>;

  if (view?.question !== undefined && !done)
    return (
      <QuestionArea full>
        {banner}
        <Player
          title={work.title}
          ids={questions.map((x) => x.item.id)}
          items={questions.map((x) => x.item)}
          contexts={contexts}
          mode="exam"
          support="none"
          labels={n}
          start={view.question}
          get={(id): Slot | undefined => responses[byId.get(id)!.q.position]}
          set={(id, slot) => save(byId.get(id)!.q.position, { value: slot.value })}
          flags={flags}
          onFlag={(id) => setFlags((f) => toggle(f, id))}
          timer={clock}
          onExit={() => { setView(null); void flush().catch(failed); }}
          exitLabel="Save and go back"
          finish={<button className="ep-btn primary" onClick={() => { setView(null); void flush().catch(failed); }}>Review and hand in</button>}
        />
      </QuestionArea>
    );
  const lab = view?.lab !== undefined ? labs.find((l) => l.position === view.lab) : undefined;
  if (lab && !done)
    return (
      <LabShell title={lab.body.title} subtitle={work.title} accent="#4054d8" back="/dashboard/homework" nav={[]}>
        <div className="lx-modebar">
          <button className="lx-btn ghost sm" onClick={() => setView(null)}>Back to homework</button>
          {clock}
          <span role="status">{saved}</span>
        </div>
        {banner}
        <LabTask attempt={work.attempt} item={lab} onCheck={(artefact, result) => {
          // The server keeps the best try, so a lower one is not sent.
          const best = responses[lab.position]?.result;
          if (!best || result.score >= best.score) save(lab.position, { artefact, result });
        }} />
      </LabShell>
    );

  const score = total(work.items, work.responses);
  return (
    <main className="hw hw-page wide">
      {banner}
      <section className="hw-card">
        <small>{KIND[work.kind]}{work.class && ' · ' + work.class}</small>
        <h1>{work.title}</h1>
        {work.instructions && <p className="hw-instructions">{work.instructions}</p>}
        {done ? (
          <>
            <p className="hw-done" role="status">
              <CheckCircle2 size={18} aria-hidden="true" />{' '}
              {work.auto_submitted ? 'The link expired, so your saved answers were handed in.' : `Handed in ${when(work.submitted_at!)}.`}
            </p>
            {work.results ? (
              <p className="hw-score"><strong>{score.score} / {work.marks}</strong>{score.waiting > 0 && ` so far. ${score.waiting} ${score.waiting === 1 ? 'answer is' : 'answers are'} waiting to be marked.`}</p>
            ) : (
              <p>{work.feedback === 'after_expiry' ? `Your marks and the answers appear here after ${when(work.expires_at)}.` : 'Your marks and the answers appear here when your teacher releases them.'}</p>
            )}
          </>
        ) : (
          <p>{clock} · Hand in before <strong>{when(work.expires_at)}</strong>. {work.marks} marks.</p>
        )}
        <Link to="/dashboard">Go to my dashboard</Link>
      </section>
      {!done && (
        <>
          {questions.length > 0 && (
            <section className="hw-card">
              <h2>Questions</h2>
              <p>{questions.length - missing.length} of {questions.length} answered. <span role="status">{saved}</span></p>
              <div className="hw-grid">
                {questions.map((x, i) => (
                  <button key={x.item.id} className={isDone(x) ? 'done' : ''} onClick={() => setView({ question: i })} aria-label={`Question ${n[x.item.id]}, ${isDone(x) ? 'answered' : 'not answered'}`}>
                    {n[x.item.id]}
                  </button>
                ))}
              </div>
              <button className="hw-btn primary" onClick={() => setView({ question: Math.max(0, questions.findIndex((x) => !isDone(x))) })}>
                {missing.length === questions.length ? 'Start questions' : 'Continue questions'} <ArrowRight size={16} />
              </button>
            </section>
          )}
          {labs.length > 0 && (
            <section className="hw-card">
              <h2>Lab activities</h2>
              <p>Select Check in the lab to save a try. Your best try counts.</p>
              <ul className="hw-list">
                {labs.map((l) => {
                  const r = responses[l.position]?.result;
                  return (
                    <li key={l.position}>
                      <div><b>{r ? <CheckCircle2 size={16} aria-hidden="true" /> : <Circle size={16} aria-hidden="true" />} {l.body.title}</b><small>{LAB_NAMES[l.body.lab as keyof typeof LAB_NAMES] ?? l.body.lab} · {l.body.summary}</small></div>
                      <span>{r ? `${r.score} / ${l.marks}` : `${l.marks} marks`}</span>
                      <button className="hw-btn" onClick={() => setView({ lab: l.position })}>{r ? 'Open again' : 'Start'}</button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          <section className="hw-card">
            <h2>Hand in</h2>
            {asking ? (
              <div role="group" aria-label="Confirm hand in">
                <p>
                  {missing.length > 0 ? <><strong>Not answered:</strong> {missing.join(', ')}. </> : questions.length > 0 && 'Every question has an answer. '}
                  {missingLabs > 0 && <><strong>{missingLabs} lab {missingLabs === 1 ? 'activity' : 'activities'}</strong> not attempted. </>}
                  You cannot change your answers after you hand in.
                </p>
                <div className="hw-actions">
                  <button className="hw-btn primary" disabled={busy} onClick={() => void handIn()}><Send size={16} /> {busy ? 'Handing in…' : 'Yes, hand in'}</button>
                  <button className="hw-btn" disabled={busy} onClick={() => setAsking(false)}>Keep working</button>
                </div>
              </div>
            ) : (
              <button className="hw-btn primary" onClick={() => setAsking(true)}><Send size={16} /> Hand in my work</button>
            )}
          </section>
        </>
      )}
      {done && (
        <>
          {questions.length > 0 && (
            <QuestionArea>
              {questions.map(({ q, item }) =>
                work.results ? (
                  <AnswerReview key={item.id} revise item={item} number={n[item.id]} saved={work.responses[q.position]} context={item.context ? contexts[item.context] : undefined} />
                ) : (
                  <Given key={item.id} prompt={item.prompt} number={n[item.id]} answered={answered(item, responses[q.position]?.value)} />
                ),
              )}
            </QuestionArea>
          )}
          {labs.map((l) => (
            <section className="hw-card" key={l.position}>
              <h3>{l.body.title}</h3>
              {work.results ? <ActivityResult saved={work.responses[l.position]} marks={l.marks} /> : <p>{responses[l.position] ? 'Handed in.' : 'Not attempted.'}</p>}
            </section>
          ))}
          {!work.results && <button className="hw-btn" onClick={() => void reload().catch((e) => setProblem(message(e)))}>Check for marks</button>}
          <button className="hw-btn" onClick={() => navigate('/dashboard/homework')}>All my homework</button>
        </>
      )}
    </main>
  );
}

const Given = ({ prompt, number, answered: yes }: { prompt: string; number: string; answered: boolean }) => (
  <p className="hw-given"><b>{number}</b> {prompt} <small>{yes ? 'Answered' : 'No answer given'}</small></p>
);

function LabTask({ attempt, item, onCheck }: {
  attempt: string;
  item: Extract<HomeworkItem, { kind: 'activity' }>;
  onCheck: (artefact: unknown, result: MarkResult) => void;
}) {
  const def = activity(item.body.id, item.body.version);
  if (!def) return <p>This activity has changed since it was set. Tell your teacher.</p>;
  return <LabBody attempt={attempt} def={def} onCheck={onCheck} />;
}
function LabBody({ attempt, def, onCheck }: {
  attempt: string;
  def: NonNullable<ReturnType<typeof activity>>;
  onCheck: (artefact: unknown, result: MarkResult) => void;
}) {
  const [artefact, setArtefact] = useArtefact<any>(`homework.${attempt}.${def.id}`, def.initial);
  return <>{renderActivity(def.id, { artefact, onChange: setArtefact, mode: 'independent', feedback: 'full', onCheck: (r) => onCheck(artefact, r) })}</>;
}
