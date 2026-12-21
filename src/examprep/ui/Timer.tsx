// Timers. Practice: an optional stopwatch. Mocks: a countdown that never
// submits on its own; it turns to overtime so no work is lost, and it can be
// hidden for learners who find a visible clock stressful.
import { useEffect, useRef, useState } from 'react';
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

export function Countdown({
  startedAt,
  minutes,
  stopped,
}: {
  startedAt: string;
  minutes: number;
  stopped?: boolean;
}) {
  const [hidden, setHidden] = useState(false);
  const now = useNow(!stopped);
  const deadline = Date.parse(startedAt) + minutes * 60000;
  const left = deadline - now;
  const over = left < 0;
  const mins = Math.ceil(left / 60000);
  const [announce, setAnnounce] = useState('');
  const said = useRef(new Set<number>());
  useEffect(() => {
    for (const m of [30, 10, 5, 1]) {
      if (mins === m && !said.current.has(m)) {
        said.current.add(m);
        setAnnounce(`${m} ${m === 1 ? 'minute' : 'minutes'} remaining.`);
      }
    }
    if (over && !said.current.has(0)) {
      said.current.add(0);
      setAnnounce(
        'The suggested time is up. Finish your answer, then submit when ready.',
      );
    }
  }, [mins, over]);
  return (
    <div
      className={'ep-timer' + (over ? ' over' : mins <= 5 ? ' low' : '')}
      role="timer"
      aria-label="Time remaining"
    >
      <TimerIcon size={16} aria-hidden="true" />
      <span className="ep-timer-time">
        {hidden ? 'Hidden' : over ? '+' + fmt(left) + ' over' : fmt(left)}
      </span>
      <button
        className="ep-icon"
        onClick={() => setHidden(!hidden)}
        aria-label={hidden ? 'Show time remaining' : 'Hide time remaining'}
      >
        {hidden ? <Eye size={14} /> : <EyeOff size={14} />}
      </button>
      <span className="ep-sr" aria-live="polite">
        {announce}
      </span>
    </div>
  );
}
