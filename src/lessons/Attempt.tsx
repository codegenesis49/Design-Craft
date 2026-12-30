// Work set with a date, as the pupil meets it: when it opens, a timed attempt
// that starts when they are ready, and another go when the teacher allows it.
import { useEffect, useRef, useState } from 'react';
import { Clock3, Play, RotateCcw } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessonLive, message, type PupilState, type Try } from './api';
import { TimerSpot } from '../examprep/ui/Timer';
import { clock } from './model';
import { useNow } from './ui';

const when = (at: string) => new Date(at).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
const goes = (t: Try) => (t.of === 0 ? 'You can try this as many times as you like.' : t.of > 1 ? `This is attempt ${t.n} of ${t.of}.` : '');

/** Shown in place of the questions until they are released. */
export function BeforeStart({ data, onStart }: { data: PupilState; onStart: () => Promise<unknown> }) {
  const { client } = useLearning();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const t = data.try!;
  const start = async () => {
    setBusy(true);
    setProblem('');
    try {
      await lessonLive(client, 'begin', { id: data.id });
      await onStart();
    } catch (e) {
      setProblem(message(e));
    } finally {
      setBusy(false);
    }
  };
  if (!t.open) return <section className="panel ls-centre" role="status"><Clock3 size={34} aria-hidden="true" /><h1>{data.title}</h1><p>This opens on <b>{when(t.opens!)}</b>.</p></section>;
  return (
    <section className="panel ls-centre">
      <Clock3 size={34} aria-hidden="true" />
      <h1>{data.title}</h1>
      <p><b>{t.limit} minutes</b>{!!data.tasks && ` for ${data.tasks} ${data.tasks === 1 ? 'question' : 'questions'}`}. The clock starts when you press Start and keeps running if you leave the page. You can choose to see the time left while you work.</p>
      {t.conditions === 'exam' && <p><b>Examination conditions.</b> Work on your own. There are no hints.</p>}
      <p>What you have written is handed in when the time runs out. {goes(t)}</p>
      <p className="ls-soft">Finish by {when(t.due)}.</p>
      {problem && <p className="hw-alert" role="alert">{problem}</p>}
      <button type="button" className="action primary" disabled={busy} onClick={() => void start()}><Play size={16} /> {busy ? 'Starting…' : 'Start'}</button>
    </section>
  );
}

/** Sends what is typed just before the end, then asks for what the server made of it. True once the time is up. */
export function useDeadline(ends: string | null, offset: { current: number }, flush: () => Promise<unknown>, refresh: () => Promise<unknown>) {
  const [up, setUp] = useState(false);
  const go = useRef({ flush, refresh });
  go.current = { flush, refresh };
  useEffect(() => {
    setUp(false);
    if (!ends) return;
    const ms = Date.parse(ends) - Date.now() - offset.current;
    if (ms < 0) return;
    const waits = [
      window.setTimeout(() => void go.current.flush(), Math.max(0, ms - 300)),
      window.setTimeout(() => setUp(true), ms),
      window.setTimeout(() => void go.current.refresh(), ms + 1500),
      // Marks that wait for the end are out once late saves have closed too.
      window.setTimeout(() => void go.current.refresh(), ms + 17000),
    ];
    return () => waits.forEach((w) => window.clearTimeout(w));
  }, [ends, offset]);
  return up;
}
/** The time left, for students who want to see it. The limit applies either way,
    so close to the end the button says so in words. */
export function TimeLeft({ ends, offset, id }: { ends: string; offset: { current: number }; id: string }) {
  const now = useNow(offset);
  const key = 'timer ' + id;
  const [on, setOn] = useState(() => { try { return sessionStorage.getItem(key) === 'on'; } catch { return false; } });
  const change = (v: boolean) => { setOn(v); try { sessionStorage.setItem(key, v ? 'on' : 'off'); } catch { /* it lasts until the page closes */ } };
  const left = Math.max(0, (Date.parse(ends) - now) / 1000), mins = Math.ceil(left / 60);
  const say = (on ? [30, 10, 5, 1] : [5, 1]).includes(mins) ? `${mins} ${mins === 1 ? 'minute' : 'minutes'} left` : '';
  return (
    <>
      <TimerSpot on={on} onChange={change} role="Time left" tone={left <= 300 ? ' low' : ''} label={left <= 60 ? 'Last minute' : left <= 300 ? 'Last 5 minutes' : 'Show timer'}>{clock(left)}</TimerSpot>
      <span className="ep-sr" aria-live="polite">{say}</span>
    </>
  );
}

/** The same for work that is not laid out as a paper. */
export function Limit({ flush, refresh, ...p }: { ends: string; offset: { current: number }; id: string; flush: () => Promise<unknown>; refresh: () => Promise<unknown> }) {
  useDeadline(p.ends, p.offset, flush, refresh);
  return <div className="ls-timeleft"><TimeLeft {...p} /></div>;
}

/** Another attempt, once this one is handed in. */
export function TryAgain({ data, done, onAgain }: { data: PupilState; done: boolean; onAgain: () => void }) {
  const { client } = useLearning();
  const [problem, setProblem] = useState('');
  const t = data.try;
  if (!t || (t.of !== 0 && t.n >= t.of) || !(done || t.over)) return null;
  const again = async () => {
    if (!confirm('Start again with empty answers? Your teacher keeps this attempt.')) return;
    try {
      await lessonLive(client, 'again', { id: data.id });
      onAgain();
    } catch (e) {
      setProblem(message(e));
    }
  };
  return (
    <section className="hw-notice">
      <span>{t.of ? `You have ${t.of - t.n} ${t.of - t.n === 1 ? 'attempt' : 'attempts'} left.` : goes(t)}</span> <button type="button" className="hw-btn" onClick={() => void again()}><RotateCcw size={15} /> Try again</button>
      {problem && <p role="alert">{problem}</p>}
    </section>
  );
}
