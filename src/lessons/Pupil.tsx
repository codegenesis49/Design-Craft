// The pupil's side of a live lesson: #/lesson to type a code, #/lesson/ID from
// the dashboard. The page follows the teacher; there is nothing to click to
// keep up. Everything shown here is what the server released to this pupil.
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Check, Lock, MessageSquareText, PauseCircle, MonitorUp, Printer, Send, Wifi, WifiOff } from 'lucide-react';
import { remember } from '../auth/pending';
import { lazyPart } from '../shared/updates';
import { Suspense } from 'react';
import { teacher, useLearning } from '../learning/session';
import { homework, type Me } from '../homework/api';
import { NameForm } from '../homework/NameForm';
import { useLiveState } from '../whiteboard/api';
import type { Seat } from '../whiteboard/Join';
import { lessonLive, message, type PupilBlock, type PupilItem, type PupilState } from './api';
import type { Design } from './canvas/doc';
import { duration } from './model';
import { isAnswered } from './marking';
import { TaskView } from './TaskView';
import { BlockContent, Clock, Screen, ThemeControls, useOffset, useStage } from './ui';
import './present.css';
import { useAnswers, type Answers } from './useAnswers';
import { BeforeStart, TimeLeft, TryAgain } from './Attempt';
import { Seed } from '../examprep/ui/order';

const Board = lazyPart(() => import('../whiteboard/Join').then((m) => ({ default: m.Board })));

export default function LessonPage() {
  const { pathname } = useLocation();
  const id = pathname.split('/')[2] ?? '';
  return id ? <Joined key={id} id={id} /> : <JoinForm />;
}

function JoinForm({ notice = '' }: { notice?: string }) {
  const { client, user } = useLearning();
  const location = useLocation();
  const navigate = useNavigate();
  const [code, setCode] = useState(() => (new URLSearchParams(location.search).get('code') ?? '').replace(/\D/g, '').slice(0, 6));
  const [name, setName] = useState('');
  const [guest, setGuest] = useState(false);
  const [error, setError] = useState(notice);
  const [busy, setBusy] = useState(false);
  const [needsName, setNeedsName] = useState(false);
  const here = { pathname: '/lesson', search: code ? '?code=' + code : '' };

  async function go(e?: FormEvent) {
    e?.preventDefault();
    if (code.length !== 6) return setError('Enter the 6-digit code from the board.');
    if (!user && name.trim().length < 2) return setError('Enter your name.');
    setBusy(true);
    setError('');
    try {
      if (user) {
        const me = await homework<Me>(client, 'me');
        if (!me.first_name || !me.last_name) return setNeedsName(true);
      } else if (client && !(await client.auth.getSession()).data.session) {
        // A guest seat still needs an identity, so nobody else can open it.
        const { error: failed } = await client.auth.signInAnonymously();
        if (failed) throw new Error('Guest joining is not available. Sign in with your pupil account.');
      }
      const r = await lessonLive<{ id: string }>(client, 'join', { code, name: name.trim() || undefined });
      navigate('/lesson/' + r.id, { replace: true });
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  if (needsName) return <Screen title="Join a lesson"><main className="ls-join hw"><NameForm onSaved={() => { setNeedsName(false); void go(); }} /></main></Screen>;
  return (
    <Screen title="Join a lesson">
      <header className="ls-bar"><Link className="ls-logo" to={user ? '/dashboard' : '/'}>ITCraft Lab</Link><span className="ls-space" /><ThemeControls /></header>
      <main className="ls-join hw">
        <form className="panel" onSubmit={go} noValidate>
          <h1>Join your lesson</h1>
          {teacher(user) ? <p>You are signed in as a teacher. Pupils join with their own accounts. <Link to="/teacher/dashboard">Go to your dashboard</Link></p> : (
            <>
              <label>Lesson code
                <input className="ls-code-input" inputMode="numeric" autoComplete="off" autoFocus={!code} placeholder="000 000" value={code.length > 3 ? code.slice(0, 3) + ' ' + code.slice(3) : code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
              </label>
              {!user && guest && <label>Your name<input autoComplete="off" autoFocus maxLength={24} value={name} onChange={(e) => setName(e.target.value)} placeholder="First name and initial" /></label>}
              {error && <p className="hw-alert" role="alert">{error}</p>}
              {user || guest ? <button className="action primary" disabled={busy}>{busy ? 'Joining…' : 'Join lesson'}</button> : (
                <>
                  <Link className="hw-btn primary" to="/login" state={{ destination: here }} onClick={() => remember(here)}>Sign in to join</Link>
                  <button type="button" className="hw-btn" onClick={() => setGuest(true)}>Join without an account</button>
                  <small>Sign in to keep your work and see your teacher’s feedback later.</small>
                </>
              )}
            </>
          )}
        </form>
      </main>
    </Screen>
  );
}

function Joined({ id }: { id: string }) {
  const { client, user } = useLearning();
  const location = useLocation();
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState('');
  const [needsName, setNeedsName] = useState(false);
  const enter = useCallback(async () => {
    setProblem('');
    setNeedsName(false);
    try {
      // Joining again after a refresh returns to the same place.
      await lessonLive(client, 'join', { id });
      setReady(true);
    } catch (e) {
      if (/first name/i.test(message(e))) setNeedsName(true);
      else setProblem(message(e));
    }
  }, [client, id]);
  useEffect(() => void enter(), [enter]);
  // Another attempt starts with nothing carried over on the page.
  const [go, setGo] = useState(0);
  if (ready) return <Lesson key={go} id={id} onAgain={() => setGo(go + 1)} />;
  return (
    <Screen title="Lesson">
      <main className="ls-join hw">
        {needsName ? <NameForm onSaved={enter} /> : problem ? (
          <section className="panel">
            <h1>You are not in this lesson yet</h1>
            <p role="alert">{problem}</p>
            <button className="action primary" onClick={() => void enter()}>Try again</button>
            <Link to="/lesson">Join with a code</Link>
            {user ? <Link to="/dashboard">Go to my dashboard</Link> : <Link to="/login" state={{ destination: location }} onClick={() => remember(location)}>Sign in</Link>}
          </section>
        ) : <p role="status">Opening your lesson…</p>}
      </main>
    </Screen>
  );
}

const allItems = (s: PupilState) => [...(s.block?.items ?? []), ...s.workbooks.flatMap((b) => b.items ?? [])];

function Lesson({ id, onAgain }: { id: string; onAgain: () => void }) {
  const { client, user } = useLearning();
  const uid = useUid();
  const held = useRef<PupilState>();
  const [topic, setTopic] = useState<string | null>(null);
  const load = useCallback(async () => {
    const next = await lessonLive<PupilState>(client, 'state', { id, stamp: held.current?.stamp });
    // Nothing new: only the clock and the teacher's connection came back.
    held.current = 'title' in next ? next : { ...held.current!, ...(next as object) };
    return held.current;
  }, [client, id]);
  const { data, error, online, refresh } = useLiveState(client, load, { ms: 4000, topic });
  const offset = useOffset(data?.server_time);
  const force = useCallback(async () => {
    held.current = held.current && { ...held.current, stamp: '' };
    return refresh();
  }, [refresh]);
  const answers = useAnswers(client, id, force);
  const { merge, flush } = answers;
  useEffect(() => { if (data?.topic) setTopic(data.topic); }, [data?.topic]);
  useEffect(() => { if (data) merge(allItems(data)); }, [data?.stamp, merge]); // eslint-disable-line react-hooks/exhaustive-deps
  const [book, setBook] = useState<string | null>(null);
  const block = data?.block ?? null;
  // A new activity brings everyone back to the lesson.
  useEffect(() => setBook(null), [block?.id, data?.board]);

  // Send what is typed just before a clock closes the activity, then ask again.
  const ends = block?.timer.state === 'running' ? block.timer.ends_at : undefined;
  useEffect(() => {
    if (!ends) return;
    const left = Date.parse(ends) - Date.now() - offset.current;
    if (left < 0) return;
    const a = window.setTimeout(() => void flush(), Math.max(0, left - 300));
    const b = window.setTimeout(() => void refresh(), left + 2600);
    return () => { window.clearTimeout(a); window.clearTimeout(b); };
  }, [ends, flush, refresh, offset]);

  if (!data) return <Screen title="Lesson"><main className="ls-join"><p role="status">{error || 'Opening your lesson…'}</p></main></Screen>;
  const open = book ? [...data.workbooks, ...(block?.type === 'workbook' ? [block] : [])].find((b) => b.id === book) : undefined;
  const ended = data.status === 'ended';
  const saved = answers.state === 'offline' ? 'Not saved yet. Trying again…' : answers.state === 'saving' ? 'Saving…' : 'Saved';
  return (
    <Seed.Provider value={data.shuffle_answers ? uid ?? id : ''}><Screen title={data.title} className="ls-pupil">
      <header className="ls-bar">
        <div className="ls-title"><strong>{data.title}</strong><small>{[data.class, data.name].filter(Boolean).join(' · ')}</small></div>
        {!ended && data.kind !== 'do_now' && data.steps > 1 && (
          <div className="ls-progress" role="img" aria-label={`Activity ${data.step} of ${data.steps}`}><i style={{ width: `${(data.step / Math.max(1, data.steps)) * 100}%` }} /></div>
        )}
        <span className="ls-space" />
        {!ended && block && !block.timer.hidden && (!block.content.canvas || block.timer.state !== 'idle') && <Clock timer={block.timer} offset={offset} />}
        <span className={'ls-dot ' + (online ? 'on' : 'off')} role="status">{online ? <Wifi size={15} /> : <WifiOff size={15} />}<span>{!online ? 'Reconnecting…' : saved}</span></span>
        <ThemeControls />
      </header>
      {(data.workbooks.length > 0 || open) && !ended && data.mode !== 'set' && (
        <nav className="ls-tabs" aria-label="Lesson and workbook">
          <button aria-pressed={!open} onClick={() => setBook(null)}>Lesson</button>
          {data.workbooks.map((b) => <button key={b.id} aria-pressed={open?.id === b.id} onClick={() => setBook(b.id)}><BookOpen size={16} /> {b.title}</button>)}
        </nav>
      )}
      <main className={'ls-main hw' + (data.mode === 'set' || (block?.content.canvas && !open && !data.board) ? ' wide' : '')}>
        {answers.problem && <p className="hw-alert" role="alert">{answers.problem}</p>}
        {data.mode === 'set' ? (data.try && !data.workbooks.length && data.tasks ? <BeforeStart data={data} onStart={force} />
          : <>{data.try?.ends && !data.try.over && <TimeLeft ends={data.try.ends} offset={offset} flush={flush} refresh={force} />}<OwnPace data={data} answers={answers} session={id} onAgain={onAgain} /></>) : ended ? <Ended data={data} answers={answers} session={id} />
          : open ? <Workbook design={data.design} block={open} answers={answers} session={id} />
          : data.board ? <><BoardSeat id={id} />{block?.show === 'all' && block.content.canvas && <Teaching block={{ ...block, content: { canvas: block.content.canvas }, instructions: '', model: null }} design={data.design} folded />}</>
          : !block ? <Waiting />
          : block.show !== 'all' ? (
            <section className="panel ls-centre"><MonitorUp size={34} aria-hidden="true" /><h1>Look at the board</h1><p>Your teacher is showing this part to the class.</p></section>
          ) : <Activity key={block.id} data={data} block={block} answers={answers} session={id} offset={offset} />}
      </main>
      {!user && ended && <p className="ls-foot"><Link to="/register?role=student">Create a pupil account</Link> to keep your work next time.</p>}
    </Screen></Seed.Provider>
  );
}
const Waiting = () => <section className="panel ls-centre" role="status"><h1>Nearly ready</h1><p>Your teacher will start the next activity in a moment.</p></section>;

function BoardSeat({ id }: { id: string }) {
  const { client } = useLearning();
  const [seat, setSeat] = useState<Seat | null>();
  const [problem, setProblem] = useState('');
  const sit = useCallback(async () => {
    try {
      setSeat(await lessonLive<Seat | null>(client, 'seat', { id }));
    } catch (e) {
      setProblem(message(e));
    }
  }, [client, id]);
  useEffect(() => void sit(), [sit]);
  if (!seat) return <p role="status">{problem || 'Opening your whiteboard…'}</p>;
  return (
    <Suspense fallback={<p role="status">Opening your whiteboard…</p>}>
      <div className="wb-app embedded"><Board client={client} seat={seat} leave={() => void sit()} embedded /></div>
    </Suspense>
  );
}

function Activity({ data, block, answers, session, offset }: { data: PupilState; block: PupilBlock; answers: Answers; session: string; offset: { current: number } }) {
  const stage = useStage(block.timer, offset);
  const waiting = !!block.held && block.type !== 'slide';
  const items = waiting ? [] : block.items ?? [];
  return (
    <>
      <header className={'ls-activity-head' + (block.content.canvas && !items.length ? ' sr-only' : '')}><h1>{block.title}</h1></header>
      {stage && (
        <section className="ls-stage" aria-live="polite">
          <ol>{block.timer.stages.map((s, i) => <li key={i} aria-current={i === stage.index ? 'step' : undefined}>{s.title}<small>{duration(Number(s.seconds))}</small></li>)}</ol>
          <h2>{stage.stage.title}</h2>
          <p>{stage.stage.text}</p>
        </section>
      )}
      {waiting && <p className="hw-notice" role="status">Watch the board. Your teacher will send you the {block.type === 'workbook' ? 'tasks' : 'questions'} in a moment.</p>}
      <Teaching block={block} design={data.design} folded={items.length > 0} />
      {block.paused && <Paused />}
      {block.type === 'model_review' && data.workbooks.slice(-1).map((b) => <Tasks key={b.id} block={b} answers={answers} session={session} />)}
      {waiting ? null : block.type === 'workbook' ? <Tasks block={block} answers={answers} session={session} /> : items.length > 0 && <Questions data={data} block={block} answers={answers} session={session} />}
    </>
  );
}

const Paused = () => <p className="hw-notice" role="status"><PauseCircle size={17} aria-hidden="true" /> Your teacher has paused this activity. Your work is saved. Look at the board.</p>;

const ORDINAL = ['', '', 'Second try', 'Third try', 'Fourth try'];
const support = (b: PupilBlock) => b.support ?? 'none';
const folder = (session: string, i: PupilItem, uid?: string) => `work/${session}/${i.id}/${uid ?? ''}`;

/** One question at a time, for Do Now starters, checks and exit tickets. */
function Questions({ data, block, answers, session }: { data: PupilState; block: PupilBlock; answers: Answers; session: string }) {
  const uid = useUid();
  const items = useMemo(() => {
    const list = block.items ?? [];
    return list.filter((i) => i.role === 'main').flatMap((m) => [m, ...list.filter((v) => v.parent === m.id)]);
  }, [block.items]);
  const [at, setAt] = useState(() => Math.max(0, items.findIndex((i) => !i.closed && answers.get(i)?.status !== 'submitted')));
  // The teacher has put one question in front of the class.
  const focusRound = items.find((i) => i.id === data.focus)?.round;
  useEffect(() => {
    const n = items.findIndex((i) => i.id === data.focus);
    if (n >= 0) setAt(n);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.focus, focusRound]);
  const item = items[Math.min(at, items.length - 1)];
  const mine = answers.get(item);
  const sent = mine?.status === 'submitted';
  const main = items.filter((i) => i.role === 'main');
  const number = (i: PupilItem) => (i.role === 'main' ? String(main.indexOf(i) + 1) : 'New');
  const done = items.filter((i) => answers.get(i)?.status === 'submitted').length;
  const has = isAnswered(item, mine?.response, support(block));
  const instant = block.answers === 'on_submit';
  const locked = item.closed || item.shown || !!block.paused || (sent && !block.can_edit);
  const saved = item.answers.find((a) => a.attempt === item.round);
  async function send() {
    if (has) await answers.change(item, mine!.response, true);
    if (!instant && at < items.length - 1) setAt(at + 1);
  }
  return (
    <section className="panel ls-questions" aria-label="Questions">
      {items.length > 1 && (
        <nav className="ls-steps-nav" aria-label="Questions">
          {items.map((i, n) => {
            const ok = answers.get(i)?.status === 'submitted';
            return <button key={i.id} className={ok ? 'done' : ''} aria-current={n === at ? 'step' : undefined} aria-label={`Question ${number(i)}${ok ? ', sent' : ''}`} onClick={() => setAt(n)}>{ok ? <Check size={15} aria-hidden="true" /> : null}{number(i)}</button>;
          })}
          <span className="ls-soft">{done} of {items.length} sent</span>
        </nav>
      )}
      {item.round > 1 && <p className="hw-notice">{ORDINAL[item.round] ?? `Try ${item.round}`}. Your earlier answer is kept. Have another go.</p>}
      {item.role === 'variant' && <p className="hw-notice">A different question on the same idea.</p>}
      <TaskView key={item.id + item.round} task={item} number={items.length > 1 ? number(item) : undefined} response={mine?.response} support={support(block)} locked={locked} shown={item.shown} explained={item.explained}
        folder={folder(session, item, uid)} onChange={(r) => void answers.change(item, r)}>
        <Returned answer={saved} marks={item.marks} />
      </TaskView>
      <footer className="ls-actions">
        <button type="button" className="hw-btn" disabled={at === 0} onClick={() => setAt(at - 1)}><ArrowLeft size={16} /> Back</button>
        <span className="ls-soft" role="status">
          {item.closed && !item.shown ? <><Lock size={14} aria-hidden="true" /> Locked by your teacher</> : sent && !item.shown ? <><CheckCircle2 size={15} aria-hidden="true" /> Sent{block.can_edit && !item.closed ? '. You can still change it.' : ''}</> : ''}
        </span>
        {!locked && !sent ? (
          <button type="button" className="action primary" disabled={!has} onClick={() => void send()}>{instant ? <><Check size={16} /> Check my answer</> : <><Send size={16} /> {at < items.length - 1 ? 'Send and next' : 'Send answer'}</>}</button>
        ) : at < items.length - 1 ? <button type="button" className="action primary" onClick={() => setAt(at + 1)}>Next <ArrowRight size={16} /></button> : null}
      </footer>
      {items.length > 1 && done === items.length && <p className="ls-good" role="status">All sent. Well done.</p>}
    </section>
  );
}
function useUid() {
  const { client, user } = useLearning();
  const [uid, setUid] = useState(user?.id);
  useEffect(() => {
    if (!user) void client?.auth.getSession().then(({ data }) => setUid(data.session?.user.id));
  }, [client, user]);
  return user?.id ?? uid;
}

export function Returned({ answer, marks }: { answer?: PupilItem['answers'][number]; marks: number }) {
  if (!answer) return null;
  return (
    <>
      {answer.marks != null && marks > 0 && <p className="ls-score"><strong>{answer.marks} out of {marks}</strong></p>}
      {answer.returned && <p className="hw-notice">Your teacher has asked you to improve this. Change it and hand it in again.</p>}
      {answer.comment && <p className="hw-comment"><MessageSquareText size={16} aria-hidden="true" /> <strong>Teacher:</strong> {answer.comment}</p>}
    </>
  );
}

/** What the teacher is showing. Once there are questions to answer, the slide folds away under them. */
function Teaching({ block, design, folded }: { block: PupilBlock; design?: Design; folded: boolean }) {
  if (block.demo) return <BlockContent block={{ ...block, content: { ...block.content, canvas: undefined } }} design={design} />;
  if (!folded || !block.content.canvas) return <BlockContent block={block} design={design} />;
  const { canvas, ...rest } = block.content;
  return (
    <>
      {(Object.keys(rest).length > 0 || block.instructions || block.model) && <BlockContent block={{ ...block, content: rest }} />}
      <details className="ls-help ls-seeslide" open={block.type !== 'do_now' || undefined}><summary>See the slide</summary><BlockContent block={{ ...block, content: { canvas }, instructions: '', model: null }} design={design} /></details>
    </>
  );
}

/** A lesson set to work through alone, one slide or task at a time. */
function OwnPace({ data, answers, session, onAgain }: { data: PupilState; answers: Answers; session: string; onAgain: () => void }) {
  const list = data.workbooks;
  const left = (b: PupilBlock) => (b.items ?? []).filter((i) => !i.closed && answers.get(i)?.status !== 'submitted').length;
  const key = 'lesson-place-' + session;
  const [at, setAt] = useState(() => { let n = 0; try { n = Number(sessionStorage.getItem(key)) || 0; } catch { /* private mode */ } return Math.min(n, Math.max(0, list.length - 1)); });
  const go = (n: number) => { setAt(n); try { sessionStorage.setItem(key, String(n)); } catch { /* private mode */ } window.scrollTo(0, 0); };
  const block = list[Math.min(at, list.length - 1)];
  const t = data.try;
  const fixed = !!t && !t.resubmit;
  const late = !!t && Date.parse(t.due) < Date.parse(data.server_time) && Date.parse(t.closes) > Date.parse(t.due);
  const total = list.reduce((n, b) => n + (b.items?.length ?? 0), 0), todo = list.reduce((n, b) => n + left(b), 0);
  if (!block) return <Waiting />;
  const items = block.items ?? [];
  const nav = (
    <nav className="ls-actions" aria-label="Lesson"><button type="button" className="hw-btn" disabled={!at} onClick={() => go(at - 1)}><ArrowLeft size={16} /> Back</button>
      <label className="ls-inline"><span className="sr-only">Go to</span><select value={at} onChange={(e) => go(Number(e.target.value))}>{list.map((b, n) => <option key={b.id} value={n}>{n + 1}. {b.title}{b.items?.length ? (left(b) ? ` (${left(b)} to do)` : ' ✓') : ''}</option>)}</select></label>
      <button type="button" className="action primary" disabled={at === list.length - 1} onClick={() => go(at + 1)}>Next <ArrowRight size={16} /></button></nav>
  );
  return (
    <>
      {t?.over && <p className="hw-notice" role="status"><b>Your time is up.</b> Everything you wrote has been handed in.</p>}
      {late && !t?.over && <p className="hw-notice">This was due on {new Date(t!.due).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}. You can still hand it in, and it will be marked as late.</p>}
      {!t?.over && <p className="hw-notice">{total ? (todo ? <><b>{total - todo} of {total}</b> tasks handed in.</> : <><b>All done.</b> Every task is handed in.</>) : 'Read through each slide.'}{data.work_until && !late && <> Finish by <b>{new Date(t?.due ?? data.work_until).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</b>.</>}{fixed && ' An answer cannot change once it is handed in.'}</p>}
      {t?.conditions === 'exam' && !t.over && todo > 0 && <p className="hw-notice"><b>Examination conditions.</b> Work on your own. There are no hints.</p>}
      <TryAgain data={data} done={total > 0 && todo === 0} onAgain={onAgain} />
      <header className="ls-activity-head"><h1>{block.title}</h1></header>
      <Teaching block={block} design={data.design} folded={false} />
      {['workbook', 'homework'].includes(block.type) ? <Tasks key={block.id} fixed={fixed} block={block} answers={answers} session={session} /> : items.length > 0 && <Questions key={block.id} data={data} block={fixed ? { ...block, can_edit: false } : block} answers={answers} session={session} />}
      {nav}
    </>
  );
}

/** The workbook heading, for a workbook opened from its own tab. */
export function Workbook({ block, answers, session, design }: { design?: Design; block: PupilBlock; answers: Answers; session: string }) {
  return (
    <>
      <header className="ls-activity-head"><h1>{block.title}</h1></header>
      <Teaching block={block} design={design} folded />
      {block.paused && <Paused />}
      <Tasks block={block} answers={answers} session={session} />
    </>
  );
}
const HEAVY = new Set(['sql', 'activity', 'design']);
function Tasks({ block, answers, session, fixed }: { /** Handed in means finished. */ fixed?: boolean; block: PupilBlock; answers: Answers; session: string }) {
  const uid = useUid();
  const items = block.items ?? [];
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const state = (i: PupilItem) => {
    const a = answers.get(i);
    const s = i.answers.find((x) => x.attempt === i.round);
    return a?.status === 'submitted' ? 'Handed in' : s?.returned ? 'Improve this' : isAnswered(i, a?.response, support(block)) || a?.response ? 'Saved' : 'Not started';
  };
  const done = items.filter((i) => answers.get(i)?.status === 'submitted').length;
  const left = items.filter((i) => !i.closed && answers.get(i)?.status !== 'submitted' && isAnswered(i, answers.get(i)?.response, support(block)));
  return (
    <section className="ls-workbook" aria-label="Workbook">
      <header className="ls-book-head">
        <div className="ls-meter" role="img" aria-label={`${done} of ${items.length} tasks handed in`}><i style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} /></div>
        <span>{done} of {items.length} handed in</span>
        <button type="button" className="hw-btn" onClick={() => { setOpened(Object.fromEntries(items.map((i) => [i.id, true]))); window.setTimeout(() => window.print(), 400); }}><Printer size={16} /> Print</button>
      </header>
      {items.map((i, n) => {
        const a = answers.get(i);
        const sent = a?.status === 'submitted';
        const locked = i.closed || i.shown || sent || !!block.paused;
        // A design opens by itself when it is the only task, or to show its model answer.
        const hidden = HEAVY.has(i.kind) && !opened[i.id] && !(i.kind === 'design' && (i.shown || items.length === 1));
        const s = state(i);
        return (
          <section className="panel" key={i.id + i.round}>
            <p className="ls-task-state"><span className={'hw-tag ' + (s === 'Handed in' ? 'on' : s === 'Improve this' ? 'off' : 'quiet')}>{s}</span></p>
            {hidden ? (
              <header className="ls-task-head"><span className="ls-number" aria-hidden="true">{n + 1}</span><h3>{(i.kind === 'design' && i.body.title) || i.body.prompt || i.body.title}</h3>
                <button type="button" className="hw-btn primary" onClick={() => setOpened({ ...opened, [i.id]: true })}>{a?.response ? 'Continue' : 'Start'}</button></header>
            ) : (
              <TaskView task={i} number={String(n + 1)} response={a?.response} support={support(block)} locked={locked} shown={i.shown} explained={i.explained} folder={folder(session, i, uid)} onChange={(r) => void answers.change(i, r)} />
            )}
            <Returned answer={i.answers.find((x) => x.attempt === i.round)} marks={i.marks} />
            {!i.closed && !i.shown && !hidden && !block.paused && (
              <footer className="ls-actions"><span className="ls-soft">Your work saves as you go.</span>
                {sent ? !fixed && <button type="button" className="hw-btn" onClick={() => void answers.change(i, a!.response)}>Change my answer</button>
                  : <button type="button" className="action primary" disabled={!isAnswered(i, a?.response, support(block))} onClick={() => void answers.change(i, a!.response, true)}><Send size={16} /> Hand in</button>}</footer>
            )}
          </section>
        );
      })}
      {left.length > 1 && <button type="button" className="action primary" onClick={() => { for (const i of left) void answers.change(i, answers.get(i)!.response, true); }}><Send size={16} /> Hand in everything I have done ({left.length})</button>}
    </section>
  );
}

function Ended({ data, answers, session }: { data: PupilState; answers: Answers; session: string }) {
  const { user } = useLearning();
  const open = data.work_until && Date.parse(data.work_until) > Date.now() && data.workbooks.some((b) => b.items?.some((i) => !i.closed));
  return (
    <>
      <section className="panel ls-centre">
        <CheckCircle2 size={34} aria-hidden="true" />
        <h1>{data.kind === 'do_now' ? 'Do Now finished' : 'Lesson finished'}</h1>
        <p>Well done, {data.name.split(' ')[0]}. Your answers have been saved.</p>
        {open && <p>You can finish your workbook below until <strong>{new Date(data.work_until!).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</strong>.</p>}
        {user && <p className="hw-chips"><Link className="hw-btn" to={'/dashboard/lessons/' + session}>See my answers</Link><Link className="hw-btn primary" to="/dashboard">Go to my dashboard</Link></p>}
      </section>
      {data.workbooks.map((b) => <Workbook key={b.id} design={data.design} block={b} answers={answers} session={session} />)}
    </>
  );
}
