// The pupil's own pages: their classes, homework and assignments, and the
// whiteboards they joined while signed in.
import { Suspense, lazy, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, ClipboardList, PenLine, Users } from 'lucide-react';
import { useLearning } from '../learning/session';
import { qualifications, type QualificationId } from '../labs/core/curriculum';
import type { PupilRound } from '../whiteboard/api';
import { day, homework, KIND, message, NOT_READY, timeLeft, useHomework, when, type Kind, type Me, type WorkRow } from './api';
import { NameForm } from './NameForm';
import './homework.css';

// Homework set from the assessment builder lives with the lessons.
const SetForMe = lazy(() => import('../lessons/Mine').then((m) => ({ default: m.SetForMe })));

function useMe() {
  const { client } = useLearning();
  return useHomework<Me>(client, 'me');
}
function State({ data, error, load }: { data?: Me; error: string; load: () => unknown }) {
  if (data) return null;
  if (error) return <p role="status">{error === NOT_READY ? 'Homework and classes are not available yet.' : <>{error} <button onClick={() => void load()}>Try again</button></>}</p>;
  return <p role="status">Loading…</p>;
}

function status(w: WorkRow) {
  if (w.status === 'submitted')
    return w.results && w.result
      ? `${w.result.score} / ${w.marks}${w.result.waiting ? ' so far' : ''}`
      : 'Handed in';
  if (w.status === 'missed') return 'Not handed in';
  return w.status === 'started' ? 'In progress' : 'To do';
}
function WorkLine({ w }: { w: WorkRow }) {
  const live = !w.expired && w.status !== 'submitted';
  const body = (
    <>
      <div>
        <b>{w.title}</b>
        <small>{KIND[w.kind]}{w.class && ' · ' + w.class} · {w.submitted_at ? 'Handed in ' + when(w.submitted_at) : (w.expired ? 'Expired ' : 'Hand in before ') + when(w.expires_at)}</small>
      </div>
      {live && <span className="hw-tag on">{timeLeft(Date.parse(w.expires_at) - Date.now())}</span>}
      <span className={'hw-state ' + w.status}>{status(w)}</span>
      {w.status !== 'missed' && <ArrowRight size={16} aria-hidden="true" />}
    </>
  );
  return <li>{w.status === 'missed' ? <div className="hw-line">{body}</div> : <Link className="hw-line" to={'/h/id/' + w.id}>{body}</Link>}</li>;
}
const todo = (w: WorkRow) => !w.expired && w.status !== 'submitted';

function BoardLines({ boards }: { boards: Me['whiteboards'] }) {
  return (
    <ul className="hw-list">
      {boards.map((b) => (
        <li key={b.id}>
          <Link className="hw-line" to={'/dashboard/whiteboards/' + b.id}>
            <div><b>{b.title}</b><small>{[b.class, b.topic, day(b.joined_at)].filter(Boolean).join(' · ')}</small></div>
            <span>{b.answers} {b.answers === 1 ? 'answer' : 'answers'}</span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The top of the student dashboard. */
export function PupilSummary() {
  const me = useMe();
  const { data } = me;
  if (!data) return <section className="hub hub-info hw"><h2>My class and homework</h2><State {...me} /></section>;
  const open = data.work.filter(todo).sort((a, b) => a.expires_at.localeCompare(b.expires_at));
  const recent = data.work.filter((w) => !todo(w)).slice(0, 3);
  return (
    <section className="hw hw-summary" aria-label="My class, homework and whiteboards">
      <div className="panel">
        <h2><Users size={18} aria-hidden="true" /> My class</h2>
        {data.classes.length ? (
          <ul className="hw-classes">{data.classes.map((c) => <li key={c.id}><b>{c.name}</b><small>{qualifications[c.qualification as QualificationId]?.title}</small></li>)}</ul>
        ) : (
          <p>You have not joined a class yet.</p>
        )}
        <Link to="/dashboard/class">{data.classes.length ? 'Join another class' : 'Join with a class code'}</Link>
      </div>
      <div className="panel">
        <h2><ClipboardList size={18} aria-hidden="true" /> Homework and assignments</h2>
        <Suspense fallback={null}><SetForMe none={open.length ? undefined : 'Nothing to hand in.'} /></Suspense>
        {open.length > 0 && <ul className="hw-list">{open.slice(0, 5).map((w) => <WorkLine key={w.id} w={w} />)}</ul>}
        {recent.length > 0 && <><h3>Recent</h3><ul className="hw-list">{recent.map((w) => <WorkLine key={w.id} w={w} />)}</ul></>}
        <p><Link to="/dashboard/homework">See all homework</Link> · <Link to="/dashboard/classwork">See all assignments</Link></p>
      </div>
      <div className="panel">
        <h2><PenLine size={18} aria-hidden="true" /> My whiteboards</h2>
        {data.whiteboards.length ? <BoardLines boards={data.whiteboards.slice(0, 4)} /> : <p>Whiteboards you join while signed in appear here.</p>}
        <p><Link to="/whiteboard/join">Join a whiteboard</Link>{data.whiteboards.length > 0 && <> · <Link to="/dashboard/whiteboards">See all</Link></>}</p>
      </div>
    </section>
  );
}

const Page = ({ title, children }: { title: string; children: ReactNode }) => <div className="hw"><h1>{title}</h1>{children}</div>;

export function MyClass() {
  const { client } = useLearning();
  const me = useMe();
  const { data, load } = me;
  const [params, setParams] = useSearchParams();
  const linked = params.get('code') ?? '';
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  async function join(code: string) {
    setBusy(true);
    try {
      const c = await homework<{ name: string }>(client, 'join_class', { code });
      await load();
      setNotice(`You have joined ${c.name}.`);
      setParams({}, { replace: true });
    } catch (e) {
      setNotice(message(e));
    } finally {
      setBusy(false);
    }
  }
  // A class link joins once the pupil has a name saved.
  const tried = useRef('');
  const named = !!data?.first_name && !!data.last_name;
  useEffect(() => {
    if (!linked || !named || tried.current === linked) return;
    tried.current = linked;
    void join(linked);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked, named]);
  return (
    <Page title="My Class">
      <State {...me} />
      <p role="status" className="hw-notice">{notice}</p>
      {data && !named && <NameForm onSaved={load} />}
      {data && named && (
        <>
          <p>Your teachers see you as <strong>{data.first_name} {data.last_name}</strong>.</p>
          {data.classes.map((c) => (
            <article className="panel hw-class" key={c.id}>
              <h2>{c.name}</h2>
              <small>{qualifications[c.qualification as QualificationId]?.title} · joined {day(c.joined_at)}</small>
              <button className="hw-quiet" disabled={busy} onClick={() => confirm(`Leave ${c.name}? Work you have handed in stays with your teacher.`)
                && void homework(client, 'leave_class', { id: c.id }).then(load, (e) => setNotice(message(e)))}>Leave class</button>
            </article>
          ))}
          {!data.classes.length && <p>You have not joined a class yet.</p>}
          <form className="panel hw-row" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); void join(String(new FormData(e.currentTarget).get('code'))); }}>
            <label>Class code from your teacher<input name="code" required autoComplete="off" maxLength={20} defaultValue={linked} /></label>
            <button className="action primary" disabled={busy}>Join class</button>
          </form>
        </>
      )}
    </Page>
  );
}

export function MyWork({ kind }: { kind: Kind }) {
  const me = useMe();
  const list = me.data?.work.filter((w) => w.kind === kind) ?? [];
  const open = list.filter(todo).sort((a, b) => a.expires_at.localeCompare(b.expires_at));
  const past = list.filter((w) => !todo(w));
  return (
    <Page title={kind === 'homework' ? 'Homework' : 'Assignments'}>
      <State {...me} />
      {me.data && (
        <>
          <section className="panel">
            <h2>To hand in</h2>
            {kind === 'homework' && <Suspense fallback={null}><SetForMe none={open.length ? undefined : 'Nothing to hand in.'} /></Suspense>}
            {open.length ? <ul className="hw-list">{open.map((w) => <WorkLine key={w.id} w={w} />)}</ul> : kind !== 'homework' && <p>Nothing to hand in.</p>}
          </section>
          {past.length > 0 && (
            <section className="panel">
              <h2>Handed in and expired</h2>
              <ul className="hw-list">{past.map((w) => <WorkLine key={w.id} w={w} />)}</ul>
            </section>
          )}
        </>
      )}
    </Page>
  );
}

export function MyWhiteboards() {
  const me = useMe();
  return (
    <Page title="My Whiteboards">
      <p>Whiteboards you joined while signed in. Each one is deleted when its storage time ends, usually 30 days after the lesson.</p>
      <State {...me} />
      {me.data && (
        <section className="panel">
          {me.data.whiteboards.length ? <BoardLines boards={me.data.whiteboards} /> : <p>No whiteboards yet.</p>}
          <Link to="/whiteboard/join">Join a whiteboard</Link>
        </section>
      )}
    </Page>
  );
}

type Board = { title: string; class: string; topic: string; joined_at: string; kept_until: string; rounds: PupilRound[] };
export function MyWhiteboard() {
  const { id = '' } = useParams();
  const { client } = useLearning();
  const { data, error } = useHomework<Board>(client, 'whiteboard', { id });
  return (
    <Page title={data?.title ?? 'Whiteboard'}>
      <Link to="/dashboard/whiteboards">Back to my whiteboards</Link>
      {error ? <p role="alert">{error}</p> : !data && <p role="status">Loading…</p>}
      {data && (
        <>
          <p>{[data.class, data.topic, day(data.joined_at)].filter(Boolean).join(' · ')}. Kept until {day(data.kept_until)}.</p>
          {!data.rounds.length && <p>You did not write any answers on this whiteboard.</p>}
          {data.rounds.map((r) => (
            <article className="panel hw-round" key={r.id}>
              <h2>{r.question?.text ?? 'Question asked in class'}</h2>
              <p className="hw-board">
                {r.question?.type === 'multiple_choice' && r.response?.choice != null
                  ? r.question.options[r.response.choice]
                  : r.response?.content || 'Blank'}
              </p>
              {r.response?.status !== 'submitted' && <small>Not submitted</small>}
              {r.feedback.filter((f) => f.comment).map((f) => <p key={f.attempt} className="hw-comment"><strong>Teacher feedback:</strong> {f.comment}</p>)}
              {r.answer?.model_answer && <p><strong>Model answer:</strong> {r.answer.model_answer}</p>}
              {r.answer?.explanation && <p><strong>Explanation:</strong> {r.answer.explanation}</p>}
            </article>
          ))}
        </>
      )}
    </Page>
  );
}
