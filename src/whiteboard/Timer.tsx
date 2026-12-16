import { useEffect, useRef, useState } from 'react';
import { AlarmClock, Clock } from 'lucide-react';
import type { Timer } from './api';

function useNow(ms = 250) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}

/** Seconds left on the timer (negative once it has run out), or null. */
export function useCountdown(timer: Timer) {
  const now = useNow();
  // The server's clock decides when time is up; correct for this device's
  // clock using the server time sent with the timer.
  const skew = useRef({ at: '', ms: 0 });
  if (timer && skew.current.at !== timer.server_time)
    skew.current = {
      at: timer.server_time,
      ms: Date.parse(timer.server_time) - Date.now(),
    };
  if (!timer) return null;
  return Math.ceil(
    (Date.parse(timer.ends_at) - (now + skew.current.ms)) / 1000,
  );
}

export function formatSeconds(s: number) {
  const a = Math.abs(s);
  const m = Math.floor(a / 60);
  return (s < 0 ? '-' : '') + m + ':' + String(a % 60).padStart(2, '0');
}

/** The time of day and, when the teacher has set one, the countdown. */
export function ClockTimer({
  timer,
  big = false,
}: {
  timer: Timer;
  big?: boolean;
}) {
  const now = useNow(1000);
  const left = useCountdown(timer);
  const over = left != null && left < 0;
  const done = left === 0;
  return (
    <div
      className={'wb-clock' + (big ? ' big' : '')}
      role="timer"
      aria-live="off"
    >
      <span className="wb-clock-time" title="Time now">
        <Clock size={big ? 22 : 15} aria-hidden />
        {new Date(now).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}
      </span>
      {left != null && (
        <span
          className={
            'wb-countdown' +
            (over || done ? ' over' : left <= 10 ? ' soon' : '')
          }
          aria-label={
            over
              ? `Time is up, ${formatSeconds(-left)} over`
              : `${formatSeconds(left)} left`
          }
        >
          <AlarmClock size={big ? 24 : 16} aria-hidden />
          {formatSeconds(left)}
          {(over || done) && <small>Time&apos;s up</small>}
        </span>
      )}
    </div>
  );
}
