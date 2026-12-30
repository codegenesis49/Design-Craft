// Timers. A timer shows only when the student asks for it. Practice: a
// stopwatch. Papers: a countdown that never submits on its own. Its clock
// starts when the student turns it on and stops while the paper is closed or
// out of sight, so nobody comes back to hours of overtime.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Eye, EyeOff, Pause, Play, Timer as TimerIcon } from 'lucide-react';

const fmt = (ms: number) => {
  const s = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return (
    (h ? h + ':' + String(m).padStart(2, '0') : String(m)) +
    ':' +
    String(sec).padStart(2, '0')
  );
};

function useNow(active = true) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [active]);
  return now;
}

export function Stopwatch() {
  const [running, setRunning] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const since = useRef(Date.now());
  const now = useNow(running);
  const total = elapsed + (running ? now - since.current : 0);
  return (
    <div className="ep-timer" role="timer" aria-label="Practice timer">
      <TimerIcon size={16} aria-hidden="true" />
      <span className="ep-timer-time" aria-hidden={hidden}>
        {hidden ? '––:––' : fmt(total)}
      </span>
      <button
        className="ep-icon"
        onClick={() => {
          if (running) setElapsed(total);
          else since.current = Date.now();
          setRunning(!running);
        }}
        aria-label={running ? 'Pause timer' : 'Resume timer'}
      >
        {running ? <Pause size={14} /> : <Play size={14} />}
      </button>
      <button
        className="ep-icon"
        onClick={() => setHidden(!hidden)}
        aria-label={hidden ? 'Show timer' : 'Hide timer'}
      >
        {hidden ? <Eye size={14} /> : <EyeOff size={14} />}
      </button>
    </div>
  );
}

/** The timer's place on a paper: a button until the student wants the time. */
export function TimerSpot({ on, onChange, label = 'Show timer', tone = '', role = 'Time remaining', children }: {
  on: boolean; onChange: (on: boolean) => void; label?: string; tone?: string; role?: string; children: ReactNode;
}) {
  if (!on)
    return (
      <button type="button" className={'ep-btn ghost small ep-timer-on' + tone} onClick={() => onChange(true)}>
        <TimerIcon size={18} aria-hidden="true" /> <span>{label}</span>
      </button>
    );
  return (
    <div className={'ep-timer' + tone} role="timer" aria-label={role}>
      <TimerIcon size={16} aria-hidden="true" />
      <span className="ep-timer-time">{children}</span>
      <button type="button" className="ep-icon" onClick={() => onChange(false)} aria-label="Hide timer"><EyeOff size={14} aria-hidden="true" /></button>
    </div>
  );
}

const KEPT = 'examprep.timers';
type Kept = { on: boolean; used: number; at: number };
const all = (): Record<string, Kept> => { try { return JSON.parse(localStorage.getItem(KEPT) ?? '{}') ?? {}; } catch { return {}; } };
export function keepTimer(id: string, on: boolean, used = 0) {
  try {
    const latest = Object.entries({ ...all(), [id]: { on, used, at: Date.now() } }).sort((a, b) => b[1].at - a[1].at).slice(0, 30);
    localStorage.setItem(KEPT, JSON.stringify(Object.fromEntries(latest)));
  } catch { /* the timer lasts until the page closes */ }
}

/** `id` names one sitting of a paper, so a new start gets a new clock. */
export function Countdown({ id, minutes }: { id: string; minutes: number }) {
  const [on, setOn] = useState(() => !!all()[id]?.on);
  const [used, setUsed] = useState(() => Number(all()[id]?.used) || 0);
  // Hidden after a first look, it carries on counting; never asked for, it does not start.
  const [going, setGoing] = useState(() => on || used > 0);
  const now = useRef({ on, used });
  now.current = { on, used };
  useEffect(() => {
    if (!going) return;
    let last = Date.now();
    const tick = window.setInterval(() => {
      const t = Date.now(), gap = t - last;
      last = t;
      // A long gap means the computer was asleep.
      if (document.visibilityState === 'visible' && gap < 5000) setUsed((u) => u + gap);
    }, 1000);
    const keep = () => keepTimer(id, now.current.on, now.current.used);
    const save = window.setInterval(keep, 5000);
    window.addEventListener('pagehide', keep);
    return () => { window.clearInterval(tick); window.clearInterval(save); window.removeEventListener('pagehide', keep); keep(); };
  }, [going, id]);
  const left = minutes * 60000 - used;
  const over = left < 0;
  const mins = Math.ceil(left / 60000);
  const say = !on ? '' : over ? 'The suggested time is up. Finish your answer, then submit when ready.'
    : [30, 10, 5, 1].includes(mins) ? `${mins} ${mins === 1 ? 'minute' : 'minutes'} remaining.` : '';
  return (
    <>
      <TimerSpot on={on} tone={!on ? '' : over ? ' over' : mins <= 5 ? ' low' : ''} onChange={(v) => { setOn(v); setGoing(true); keepTimer(id, v, used); }}>
        {over ? '+' + fmt(left) + ' over' : fmt(left)}
      </TimerSpot>
      <span className="ep-sr" aria-live="polite">{say}</span>
    </>
  );
}
