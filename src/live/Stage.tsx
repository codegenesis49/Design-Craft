// The moving parts of the teacher's big screen: timer, answer bars,
// leaderboard and podium.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Check, Pause } from 'lucide-react';
import type { Standing } from './api';
import { Critter } from './Critter';
import { Shape, TILES } from './Tiles';
import { FlameIcon } from '../celebrate/StreakFlame';
import { useReducedMotion } from '../celebrate/motion';
import type { Sound } from '../celebrate/sound';
import type { classRuns } from '../celebrate/streak';

const vars = (v: Record<string, string | number>) => v as CSSProperties;

export function TimerRing({
  seconds,
  limit,
  paused,
}: {
  seconds: number | null;
  limit: number | null;
  paused?: boolean;
}) {
  if (seconds === null) return <span className="timer-gap" />;
  const left = limit ? Math.min(1, seconds / limit) : 1;
  return (
    <span
      className="timer-ring"
      data-low={(seconds <= 5 && !paused) || undefined}
      role="timer"
      aria-label={`${seconds} seconds left`}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="44" />
        <circle
          cx="50"
          cy="50"
          r="44"
          pathLength={100}
          strokeDasharray={`${left * 100} 100`}
        />
      </svg>
      <b key={seconds}>{paused ? <Pause size={34} /> : seconds}</b>
    </span>
  );
}

export function AnswerBars({ counts, correct }: { counts: number[]; correct?: number }) {
  const most = Math.max(1, ...counts);
  return (
    <ol className="answer-bars" aria-label="How the class answered">
      {counts.map((n, i) => (
        <li
          key={i}
          data-right={i === correct || undefined}
          aria-label={`${TILES[i % 4].letter}: ${n}${i === correct ? ', correct' : ''}`}
        >
          <b>
            {i === correct && <Check size={20} aria-hidden="true" />} {n}
          </b>
          <i
            style={vars({
              height: `${8 + (n / most) * 92}px`,
              background: TILES[i % 4].colour,
              '--i': i,
            })}
          />
          <Shape index={i} size={22} />
        </li>
      ))}
    </ol>
  );
}

export function CountUp({ from, to }: { from: number; to: number }) {
  const [value, setValue] = useState(from);
  const shown = useRef(from);
  const reduced = useReducedMotion();
  useEffect(() => {
    const begin = shown.current;
    if (reduced || begin === to) {
      shown.current = to;
      setValue(to);
      return;
    }
    const start = performance.now();
    let id = requestAnimationFrame(function step(now) {
      const k = Math.min(1, Math.max(0, (now - start) / 700));
      shown.current = Math.round(begin + (to - begin) * (1 - (1 - k) ** 3));
      setValue(shown.current);
      if (k < 1) id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [to, reduced]);
  return <>{value}</>;
}

const SHOWN = 5;

/** Top five, sliding from the order before this question to the order after. */
export function Board({
  rows,
  runs,
}: {
  rows: Standing[];
  runs: ReturnType<typeof classRuns> | null;
}) {
  const reduced = useReducedMotion();
  const [settled, setSettled] = useState(reduced || !runs);
  useEffect(() => {
    if (settled) return;
    const t = window.setTimeout(() => setSettled(true), 900);
    return () => window.clearTimeout(t);
  }, [settled]);
  if (!rows.length) return <p>No players.</p>;
  const before = (r: Standing) => runs?.get(r.nickname)?.before ?? r.points;
  const earlier = [...rows].sort((a, b) => before(b) - before(a));
  const places = settled ? rows : earlier;
  const visible = rows.filter(
    (r) => rows.indexOf(r) < SHOWN || earlier.indexOf(r) < SHOWN,
  );
  const more = rows.length - SHOWN;
  return (
    <>
      <ol
        className="board"
        style={{ height: Math.min(rows.length, SHOWN) * 72 - 10 }}
      >
        {visible.map((r) => {
          const place = places.indexOf(r);
          const climbed = earlier.indexOf(r) - rows.indexOf(r);
          const streak = runs?.get(r.nickname)?.streak ?? 0;
          return (
            <li
              key={r.nickname}
              data-first={(settled ? r.position === 1 : place === 0) || undefined}
              data-hidden={place >= SHOWN || undefined}
              style={vars({ transform: `translateY(${place * 72}px)`, zIndex: 50 - place })}
            >
              <span className="board-place">
                {settled ? (r.position ?? place + 1) : place + 1}
              </span>
              <Critter name={r.nickname} size={48} />
              <strong>{r.nickname}</strong>
              {settled && climbed > 0 && before(r) > 0 && (
                <span className="board-up">▲ {climbed}</span>
              )}
              {streak >= 3 && (
                <span className="board-streak">
                  <FlameIcon size={20} /> {streak} in a row
                </span>
              )}
              <b>
                <CountUp from={before(r)} to={settled ? r.points : before(r)} />
              </b>
            </li>
          );
        })}
      </ol>
      {more > 0 && (
        <p className="board-more">
          and {more} more {more === 1 ? 'player' : 'players'} close behind
        </p>
      )}
    </>
  );
}

/** Third, second, then first place, each stepping up with its own sound. */
export function Podium({
  standings,
  play,
}: {
  standings: Standing[];
  play: (kind: Sound, level?: number) => void;
}) {
  const top = standings.slice(0, 3);
  const size = top.length;
  useEffect(() => {
    if (!size) return;
    play('drumroll');
    const timers = [
      ...(size > 2 ? [window.setTimeout(() => play('pop', 1), 500)] : []),
      ...(size > 1 ? [window.setTimeout(() => play('pop', 3), 1200)] : []),
      window.setTimeout(() => play('fanfare'), 2100),
    ];
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [size, play]);
  if (!size) return <p>No players joined this game.</p>;
  return (
    <ol className="podium">
      {top.map((s, i) => (
        <li key={s.nickname} data-place={i + 1} data-rank={s.position ?? i + 1}>
          <span className="podium-player">
            <Critter name={s.nickname} size={i === 0 ? 120 : 92} />
            <strong>{s.nickname}</strong>
            <span>{s.points} points</span>
          </span>
          <span className="podium-step">{s.position ?? i + 1}</span>
        </li>
      ))}
    </ol>
  );
}
