// The moving parts of the teacher's big screen: timer, answer bars,
// leaderboard and podium.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Check, Pause, X } from 'lucide-react';
import type { HostState, Standing } from './api';
import { Podest } from './Arena';
import { Character, PlayerName } from './Character';
import { heatOf } from './gifts';
import { cleanLook } from './look';
import { Shape, TILES } from './Tiles';
import { FlameIcon } from '../celebrate/StreakFlame';
import { useReducedMotion } from '../celebrate/motion';
import type { Sound } from '../celebrate/sound';
import type { classRuns } from '../celebrate/streak';

const vars = (v: Record<string, string | number>) => v as CSSProperties;
const lookOf = (s: { nickname: string; look?: unknown }) =>
  cleanLook(s.look, s.nickname);

/** Slow light rays and drifting shapes. The colours change every question. */
export function Backdrop({ hue }: { hue: number }) {
  return (
    <div className="stage-backdrop" data-hue={((hue % 5) + 5) % 5} aria-hidden="true">
      <i className="rays" />
      {Array.from({ length: 12 }, (_, i) => (
        <span
          key={i}
          style={vars({ left: `${(i * 37 + 6) % 100}%`, '--i': i, '--size': `${26 + ((i * 17) % 44)}px` })}
        >
          <Shape index={i} size={100} />
        </span>
      ))}
    </div>
  );
}

/** The fewer the players, the bigger they stand; a low screen makes a small group smaller. */
const lobbySize = (n: number) =>
  n > 22
    ? n <= 32
      ? 98
      : 72
    : Math.round((n <= 4 ? 230 : n <= 8 ? 190 : n <= 14 ? 150 : 118) * Math.min(1, Math.max(0.7, window.innerHeight / 950)));

/** Everyone who has joined, as their own character with their own lettering. */
export function Lobby({
  data,
  onRemove,
}: {
  data: HostState;
  onRemove: (id: string, nickname: string) => void;
}) {
  const looks = new Map(data.leaderboard.map((s) => [s.id, s.look]));
  const size = lobbySize(data.players.length);
  return (
    <ul className="lobby-floor" style={vars({ '--size': `${size}px` })}>
      {data.players.map((p) => {
        const look = cleanLook(looks.get(p.id), p.nickname);
        return (
          <li key={p.id} data-offline={!p.connected || undefined}>
            <Podest>
              <Character look={look} size={size} enter />
            </Podest>
            <strong>
              <PlayerName look={look}>{p.nickname}</PlayerName>
            </strong>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Remove ${p.nickname}`}
              onClick={() => onRemove(p.id, p.nickname)}
            >
              <X size={16} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Characters gather along the bottom as their owners answer. */
export function Crowd({ data }: { data: HostState }) {
  const looks = new Map(data.leaderboard.map((s) => [s.id, s.look]));
  const size = data.players.length <= 14 ? 78 : data.players.length <= 26 ? 58 : 44;
  return (
    <div className="crowd" style={{ minHeight: size * 1.3 }} aria-hidden="true">
      {data.players
        .filter((p) => p.answered)
        .map((p) => (
          <Character
            key={p.id}
            look={cleanLook(looks.get(p.id), p.nickname)}
            size={size}
            mood="dance"
            enter
          />
        ))}
    </div>
  );
}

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
        style={{ height: Math.min(rows.length, SHOWN) * 80 - 10 }}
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
              style={vars({ transform: `translateY(${place * 80}px)`, zIndex: 50 - place })}
            >
              <span className="board-place">
                {settled ? (r.position ?? place + 1) : place + 1}
              </span>
              <Character
                look={lookOf(r)}
                size={58}
                mood={settled && (climbed > 0 || place === 0) ? 'dance' : 'idle'}
                heat={streak >= 3 ? heatOf(streak) : 0}
              />
              <strong>
                <PlayerName look={lookOf(r)}>{r.nickname}</PlayerName>
              </strong>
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
  // How many of the places have been called, from third up to first.
  const [called, setCalled] = useState(0);
  useEffect(() => {
    if (!size) return;
    play('drumroll');
    const call = (n: number, sound: () => void) => () => {
      setCalled(n);
      sound();
    };
    const timers = [
      ...(size > 2 ? [window.setTimeout(call(1, () => play('pop', 1)), 600)] : []),
      ...(size > 1 ? [window.setTimeout(call(size - 1, () => play('pop', 3)), 1500)] : []),
      window.setTimeout(call(size, () => play('fanfare')), 2600),
    ];
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [size, play]);
  if (!size) return <p>No players joined this game.</p>;
  return (
    <ol className="podium">
      {top.map((s, i) => (
        <li key={s.nickname} data-place={i + 1} data-rank={s.position ?? i + 1}>
          <span className="podium-player" data-called={called >= size - i || undefined}>
            {called >= size - i && (
              <Character look={lookOf(s)} size={i === 0 ? 180 : 136} mood="dance" enter />
            )}
            <strong>
              <PlayerName look={lookOf(s)}>{s.nickname}</PlayerName>
            </strong>
            <span>{s.points} points</span>
          </span>
          <span className="podium-step">{s.position ?? i + 1}</span>
        </li>
      ))}
    </ol>
  );
}
