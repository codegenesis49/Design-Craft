import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ArrowLeft,
  Copy,
  Download,
  Lock,
  LockOpen,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Play,
  SkipForward,
  Square,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  HostState,
  live,
  Report,
  STATE_LABEL,
  useCountdown,
  usePoll,
} from './api';
import { AnswerTiles } from './Tiles';
import {
  AnswerBars,
  Backdrop,
  Board,
  Crowd,
  Lobby,
  Podium,
  TimerRing,
} from './Stage';
import { Arena } from './Arena';
import { Character, PlayerName } from './Character';
import { cleanLook } from './look';
import { QrCode } from '../whiteboard/common';
import Gift, { preloadGifts } from './Gift';
import { giftFor, giftOfClass, giftTitle, heatOf } from './gifts';
import Confetti from '../celebrate/Confetti';
import { FlameIcon } from '../celebrate/StreakFlame';
import { SoundButton, useSound } from '../celebrate/useSound';
import { startTune } from '../celebrate/sound';
import { classRuns } from '../celebrate/streak';
import './live.css';

export function joinLink(pin: string) {
  return `${window.location.origin}${window.location.pathname}#/join-game?pin=${pin}`;
}

type Runs = ReturnType<typeof classRuns>;

/** Works out streaks from the answers the server has already marked. */
function useRuns(client: SupabaseClient | null, id: string, data?: HostState) {
  const [found, setFound] = useState<{ index: number; runs: Runs } | null>(null);
  const index = data?.index ?? -1;
  const marked =
    data?.state === 'answer_revealed' || data?.state === 'leaderboard';
  useEffect(() => {
    if (!marked) return;
    let active = true;
    live<Report>(client, 'report', { game_id: id })
      .then((r) => {
        if (active)
          setFound({ index, runs: classRuns(r.responses_by_player, index) });
      })
      // Streaks are an extra: the game carries on without them.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [client, id, index, marked]);
  return marked && found?.index === index ? found.runs : null;
}

/** Plays the right sound as the game moves on, and the tune behind it. */
function useGameSound(
  data: HostState | undefined,
  seconds: number | null,
  sound: ReturnType<typeof useSound>,
  music: boolean,
) {
  const { play, on } = sound;
  const seen = useRef<{ moment: string; players: number } | null>(null);
  const moment = data ? `${data.state} ${data.index}` : '';
  const players = data?.players.length ?? 0;
  const everyone =
    data?.state === 'question_open' && players > 0 && data.answers >= players;
  useEffect(() => {
    if (!moment) return;
    const before = seen.current;
    seen.current = { moment, players };
    // Nothing for what was already on screen when the page opened.
    if (!before) return;
    if (before.moment !== moment) {
      if (moment.startsWith('question_open')) play('go');
      if (moment.startsWith('answer_revealed')) play('reveal');
      if (moment.startsWith('leaderboard')) play('whoosh');
    } else if (moment.startsWith('lobby') && players > before.players)
      play('pop', players);
  }, [moment, players, play]);
  useEffect(() => {
    if (everyone) play('allin');
  }, [everyone, play]);
  const closing =
    data?.state === 'question_open' &&
    seconds !== null &&
    seconds > 0 &&
    seconds <= 5
      ? seconds
      : 0;
  useEffect(() => {
    if (closing) play('tick');
  }, [closing, play]);

  const tune =
    data?.state === 'lobby'
      ? 'lobby'
      : data?.state === 'question_open'
        ? 'question'
        : null;
  const playing = useRef<ReturnType<typeof startTune> | null>(null);
  useEffect(() => {
    if (!tune || !on || !music) return;
    const t = startTune(tune);
    playing.current = t;
    return () => {
      t.stop();
      playing.current = null;
    };
  }, [tune, on, music, data?.index]);
  useEffect(() => playing.current?.hurry(closing > 0), [closing]);
}

function useMusic() {
  const key = 'itcraft.music.host';
  const [music, setMusic] = useState(() => {
    try {
      return localStorage.getItem(key) !== 'off';
    } catch {
      return true;
    }
  });
  function toggle() {
    setMusic(!music);
    try {
      localStorage.setItem(key, music ? 'off' : 'on');
    } catch {
      /* The choice still holds until the page closes. */
    }
  }
  return [music, toggle] as const;
}

export function HostGame({
  client,
  id,
}: {
  client: SupabaseClient | null;
  id: string;
}) {
  const { data, error, setData } = usePoll(
    () => live<HostState>(client, 'host_state', { game_id: id }),
    1500,
  );
  const [present, setPresent] = useState(false);
  useEffect(() => {
    // Escape leaves the browser's full screen, so leave ours with it.
    const change = () => !document.fullscreenElement && setPresent(false);
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const seconds = useCountdown(
    data && (data.state === 'question_open' || data.paused)
      ? data.remaining_ms
      : null,
    data?.paused,
  );
  const sound = useSound('host');
  const [music, toggleMusic] = useMusic();
  const runs = useRuns(client, id, data);
  useGameSound(data, seconds, sound, music);
  useEffect(() => preloadGifts(), []);
  // The winner's treasure is for a game that ends on this screen, not for one
  // that is opened again later.
  const watched = useRef(false);
  if (data && data.state !== 'completed') watched.current = true;
  // 3, 2, 1 before the first question. The server's clock for that question
  // starts only when the count ends, so nobody loses answering time.
  const [count, setCount] = useState(0);
  const { play } = sound;
  // "Question 2" fills the screen for a moment before each later question.
  const [splash, setSplash] = useState(0);
  useEffect(() => {
    if (!splash) return;
    play('whoosh');
    const t = window.setTimeout(
      () => void act('next').finally(() => setSplash(0)),
      1500,
    );
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splash, play]);
  useEffect(() => {
    if (!count) return;
    play('count');
    const t = window.setTimeout(() => {
      if (count === 1) void act('next').finally(() => setCount(0));
      else setCount(count - 1);
    }, 800);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, play]);
  async function act(action: string, extra: object = {}) {
    setBusy(true);
    setProblem('');
    try {
      setData(await live<HostState>(client, action, { game_id: id, ...extra }));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(joinLink(data!.pin));
      setNotice('Join link copied.');
    } catch {
      setNotice(
        'Clipboard unavailable. Students can go to /join-game and type the PIN.',
      );
    }
  }
  if (!data)
    return (
      <div className="learning">
        <p role={error ? 'alert' : 'status'}>{error || 'Loading game…'}</p>
        <Link to="/teacher/itcraft-live/active">Back to active games</Link>
      </div>
    );
  const q = data.question;
  const last = data.index + 1 >= data.total;
  const controls = (
    <div className="host-controls" aria-label="Host controls">
      {data.state === 'lobby' && (
        <>
          <button
            type="button"
            onClick={() => void act('lock', { value: !data.locked })}
            disabled={busy}
          >
            {data.locked ? <LockOpen size={16} /> : <Lock size={16} />}{' '}
            {data.locked ? 'Unlock lobby' : 'Lock lobby'}
          </button>
          <button
            type="button"
            className="primary"
            disabled={busy || count > 0 || !data.players.length}
            onClick={() => setCount(3)}
          >
            <Play size={16} /> Start game
          </button>
        </>
      )}
      {data.state === 'question_open' && (
        <>
          {data.settings.time_limit && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void act('pause')}
            >
              <Pause size={16} /> Pause
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void act('close')}
          >
            <Square size={16} /> End question
          </button>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => void act('reveal')}
          >
            Reveal answer
          </button>
        </>
      )}
      {data.state === 'question_closed' && (
        <>
          {data.paused && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void act('resume')}
            >
              <Play size={16} /> Resume
            </button>
          )}
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => void act('reveal')}
          >
            Reveal answer
          </button>
        </>
      )}
      {(data.state === 'answer_revealed' || data.state === 'leaderboard') && (
        <>
          {data.state === 'answer_revealed' && data.settings.leaderboard && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void act('show_leaderboard')}
            >
              <Trophy size={16} /> Show leaderboard
            </button>
          )}
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() =>
              last ? void act('next') : setSplash(data.index + 2)
            }
          >
            <SkipForward size={16} /> {last ? 'Finish game' : 'Next question'}
          </button>
        </>
      )}
      {data.state !== 'completed' && (
        <button
          type="button"
          className="danger"
          disabled={busy}
          onClick={() => {
            if (confirm('End the game for everyone now?')) void act('end');
          }}
        >
          End game
        </button>
      )}
    </div>
  );
  return (
    <div className={'live-host' + (present ? ' presenting' : '')}>
      <Backdrop hue={splash ? splash - 1 : data.index} />
      {data.state === 'lobby' && <Arena />}
      <header className="host-bar">
        <Link to="/teacher/itcraft-live/active" className="host-back">
          <ArrowLeft size={16} /> Active games
        </Link>
        <strong>{data.title}</strong>
        <span className="pill">
          {data.paused ? 'Paused' : STATE_LABEL[data.state]}
        </span>
        {data.state !== 'lobby' && data.state !== 'completed' && (
          <span>
            Question {data.index + 1} of {data.total}
          </span>
        )}
        <span className="pin-small">PIN {data.pin}</span>
        <SoundButton sound={sound} className="host-chip" />
        <button
          type="button"
          className="host-chip"
          aria-pressed={music}
          disabled={!sound.on}
          onClick={toggleMusic}
        >
          <Music size={18} aria-hidden="true" /> Music {music ? 'on' : 'off'}
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label={present ? 'Exit full screen' : 'Full screen'}
          onClick={() => {
            setPresent(!present);
            // The stage fills the window even where this is not allowed.
            if (!present)
              void document.documentElement.requestFullscreen?.().catch(() => undefined);
            else if (document.fullscreenElement)
              void document.exitFullscreen().catch(() => undefined);
          }}
        >
          {present ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
        </button>
      </header>
      {error && (
        <p role="status" className="live-note">
          Reconnecting… {error}
        </p>
      )}
      {problem && <p role="alert">{problem}</p>}
      {count > 0 && (
        <div className="host-count" role="status" aria-label={`Starting in ${count}`}>
          <p>Get ready!</p>
          <b key={count}>{count}</b>
        </div>
      )}
      {splash > 0 ? (
        <div className="host-splash" role="status">
          <span>Question</span>
          <b>{splash}</b>
          <span>of {data.total}</span>
        </div>
      ) : data.state === 'lobby' ? (
        <div className="host-lobby" hidden={count > 0}>
          <div className="join-box">
            <QrCode text={joinLink(data.pin)} size={190} />
            <div>
              <p>
                Go to{' '}
                <b>{window.location.host || 'itcraftlab.uk'}/#/join-game</b> and
                enter
              </p>
              <div className="big-pin" aria-label={`Game PIN ${data.pin}`}>
                {data.pin.slice(0, 3)} {data.pin.slice(3)}
              </div>
              <button type="button" onClick={() => void copy()}>
                <Copy size={16} /> Copy join link
              </button>
            </div>
            {notice && <small role="status">{notice}</small>}
            {data.locked && (
              <p className="live-hint">
                The lobby is locked. New players cannot join.
              </p>
            )}
          </div>
          <div className="lobby-players">
            <h2>
              <Users size={26} /> {data.players.length}{' '}
              {data.players.length === 1 ? 'player' : 'players'}
            </h2>
            {!data.players.length && <p>Waiting for players to join…</p>}
            <Lobby
              data={data}
              onRemove={(player, nickname) => {
                if (confirm(`Remove ${nickname} from the game?`))
                  void act('remove_player', { participant_id: player });
              }}
            />
          </div>
        </div>
      ) : data.state === 'completed' ? (
        <div className="host-final">
          <h1>Game complete</h1>
          <Podium standings={data.leaderboard} play={play} />
          {data.leaderboard.length > 0 && <Confetti pieces={160} delay={2600} />}
          {watched.current && data.leaderboard[0]?.points > 0 && (
            <Gift
              kind="treasure"
              look={cleanLook(data.leaderboard[0].look, data.leaderboard[0].nickname)}
              name={
                data.leaderboard.filter((s) => s.points === data.leaderboard[0].points).length > 1
                  ? 'Our winners'
                  : data.leaderboard[0].nickname
              }
              title={
                data.leaderboard.filter((s) => s.points === data.leaderboard[0].points).length > 1
                  ? 'Champions!'
                  : 'Champion!'
              }
              delay={4600}
              onStart={() => play('streak', 10)}
            />
          )}
          <Link
            className="action primary"
            to={'/teacher/itcraft-live/report/' + id}
          >
            View full report
          </Link>
        </div>
      ) : data.state === 'leaderboard' ? (
        <div className="host-board">
          <h1>Leaderboard</h1>
          <Board
            key={`${data.index} ${!!runs}`}
            rows={data.leaderboard}
            runs={runs}
          />
          <label className="checkline">
            <input
              type="checkbox"
              checked={data.show_leaderboard}
              onChange={(e) =>
                void act('share_leaderboard', { value: e.target.checked })
              }
            />
            Show the top three on student devices
          </label>
        </div>
      ) : (
        q && (
          <div className="host-question" key={data.index}>
            <div className="host-ask">
              <TimerRing
                seconds={seconds}
                limit={data.settings.time_limit}
                paused={data.paused}
              />
              <h1>{q.text}</h1>
              <span
                className="host-answered"
                data-all={
                  (data.players.length > 0 &&
                    data.answers >= data.players.length) ||
                  undefined
                }
              >
                <b key={data.answers}>{data.answers}</b>
                <span>
                  {data.answers} of {data.players.length} answered
                </span>
              </span>
            </div>
            {q.code && <pre className="live-code">{q.code}</pre>}
            {data.state === 'answer_revealed' && (
              <AnswerBars counts={data.distribution} correct={q.correct} />
            )}
            <AnswerTiles
              options={q.options}
              correct={data.state === 'answer_revealed' ? q.correct : undefined}
            />
            {data.state !== 'answer_revealed' && <Crowd data={data} />}
            {data.state === 'answer_revealed' && <Confetti pieces={70} />}
            {data.state === 'answer_revealed' && q.explanation && (
              <p className="live-explain">{q.explanation}</p>
            )}
            {data.state === 'answer_revealed' &&
              data.settings.leaderboard &&
              runs && <OnFire runs={runs} rows={data.leaderboard} />}
            {data.state === 'answer_revealed' &&
              data.settings.leaderboard &&
              runs && <ClassGift runs={runs} rows={data.leaderboard} play={play} />}
            {data.paused && (
              <p className="live-note">
                Paused. Students cannot answer until you resume.
              </p>
            )}
          </div>
        )
      )}
      {count === 0 && splash === 0 && controls}
      {data.state !== 'lobby' && data.state !== 'completed' && (
        <details className="host-private">
          <summary>
            Teacher view: live scores and players (not for projection)
          </summary>
          <Standings
            rows={data.leaderboard}
            answered={new Map(data.players.map((p) => [p.id, p.answered]))}
          />
        </details>
      )}
    </div>
  );
}

function Standings({
  rows,
  answered,
}: {
  rows: HostState['leaderboard'];
  answered?: Map<string, boolean>;
}) {
  if (!rows.length) return <p>No players.</p>;
  return (
    <table className="standings">
      <thead>
        <tr>
          <th>#</th>
          <th>Nickname</th>
          <th>Points</th>
          <th>Correct</th>
          {answered && <th>This question</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id ?? r.nickname}>
            <td>{r.position}</td>
            <td>{r.nickname}</td>
            <td>{r.points}</td>
            <td>
              {r.correct} / {r.answered}
            </td>
            {answered && (
              <td>{answered.get(r.id!) ? 'Answered' : 'Waiting'}</td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Names up to three players with three or more correct answers in a row. */
function OnFire({
  runs,
  rows,
}: {
  runs: Runs;
  rows: HostState['leaderboard'];
}) {
  const looks = new Map(
    rows.map((r) => [r.nickname, cleanLook(r.look, r.nickname)]),
  );
  const hot = [...runs]
    .filter(([, r]) => r.streak >= 3)
    .sort((a, b) => b[1].streak - a[1].streak)
    .slice(0, 3);
  if (!hot.length) return null;
  return (
    <p className="on-fire">
      <strong>On fire</strong>
      {hot.map(([name, r]) => (
        <span key={name}>
          {looks.has(name) && (
            <>
              <Character look={looks.get(name)!} size={52} mood="dance" heat={heatOf(r.streak)} />{' '}
              <PlayerName look={looks.get(name)!}>{name}</PlayerName>
            </>
          )}
          <b>
            <FlameIcon size={18} /> {r.streak} in a row
          </b>
        </span>
      ))}
    </p>
  );
}

/** Plays the biggest streak of this question to the whole class. */
function ClassGift({
  runs,
  rows,
  play,
}: {
  runs: Runs;
  rows: HostState['leaderboard'];
  play: ReturnType<typeof useSound>['play'];
}) {
  const best = giftOfClass(runs);
  if (!best) return null;
  const row = rows.find((r) => r.nickname === best.nickname);
  const others = best.others
    ? ` with ${best.others} more ${best.others === 1 ? 'player' : 'players'}`
    : '';
  return (
    <Gift
      kind={giftFor(best.streak)!}
      look={cleanLook(row?.look, best.nickname)}
      name={best.nickname}
      title={`${giftTitle(best.streak)} ${best.streak} in a row${others}`}
      delay={1100}
      onStart={() => play('streak', best.streak)}
    />
  );
}

type SortKey = 'position' | 'accuracy' | 'attempted' | 'topic';

export function GameReport({
  client,
  id,
}: {
  client: SupabaseClient | null;
  id: string;
}) {
  const { data, error } = usePoll(
    () => live<Report>(client, 'report', { game_id: id }),
    15000,
  );
  const [sort, setSort] = useState<{ key: SortKey; up: boolean }>({
    key: 'position',
    up: true,
  });
  const rows = useMemo(() => {
    if (!data) return [];
    const list = data.questions.map((q) => ({
      ...q,
      accuracy: q.attempted
        ? Math.round((q.correct_count / q.attempted) * 100)
        : 0,
      wrong: q.choices
        .filter((c) => c.choice !== q.correct)
        .sort((a, b) => b.count - a.count)[0],
    }));
    const dir = sort.up ? 1 : -1;
    return list.sort((a, b) =>
      sort.key === 'topic'
        ? a.topic_code.localeCompare(b.topic_code, undefined, {
            numeric: true,
          }) * dir
        : ((a[sort.key] as number) - (b[sort.key] as number)) * dir,
    );
  }, [data, sort]);
  if (!data)
    return (
      <div className="learning">
        <p role={error ? 'alert' : 'status'}>{error || 'Loading report…'}</p>
      </div>
    );
  const accuracy = data.responses
    ? Math.round(
        (data.questions.reduce((s, q) => s + q.correct_count, 0) /
          data.responses) *
          100,
      )
    : 0;
  const header = (key: SortKey, label: string) => (
    <th
      aria-sort={
        sort.key === key ? (sort.up ? 'ascending' : 'descending') : 'none'
      }
    >
      <button
        type="button"
        className="sort"
        onClick={() => setSort({ key, up: sort.key === key ? !sort.up : true })}
      >
        {label} {sort.key === key ? (sort.up ? '▲' : '▼') : ''}
      </button>
    </th>
  );
  function exportCsv() {
    const lines = [
      [
        'Nickname',
        ...data!.questions.map((q) => 'Q' + (q.position + 1)),
        'Points',
      ].join(','),
      ...data!.responses_by_player.map((p) =>
        [
          JSON.stringify(p.nickname),
          ...data!.questions.map((q) => {
            const a = p.answers.find((x) => x.position === q.position);
            return a ? (a.correct ? 'correct' : 'incorrect') : 'no answer';
          }),
          p.answers.reduce((s, a) => s + a.points, 0),
        ].join(','),
      ),
    ];
    const url = URL.createObjectURL(
      new Blob([lines.join('\n')], { type: 'text/csv' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = `${data!.title.replace(/[^\w-]+/g, '-')}-results.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="learning live-report">
      <Link to="/teacher/itcraft-live/results">
        <ArrowLeft size={16} /> Previous results
      </Link>
      <h1>{data.title}: results</h1>
      <p>
        {new Date(data.created_at).toLocaleString()} · {STATE_LABEL[data.state]}
      </p>
      <div className="report-stats">
        <div className="panel">
          <b>{data.participants}</b>
          <span>Players</span>
        </div>
        <div className="panel">
          <b>{data.questions_asked}</b>
          <span>Questions asked</span>
        </div>
        <div className="panel">
          <b>{data.responses}</b>
          <span>Answers</span>
        </div>
        <div className="panel">
          <b>{accuracy}%</b>
          <span>Average accuracy</span>
        </div>
      </div>
      <section className="panel">
        <h2>Question analysis</h2>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {header('position', '#')}
                <th>Question</th>
                {header('topic', 'Topic')}
                {header('accuracy', 'Correct')}
                {header('attempted', 'Answered')}
                <th>Most common wrong answer</th>
                <th>Possible misconception</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((q) => (
                <tr
                  key={q.position}
                  className={q.attempted && q.accuracy < 50 ? 'weak' : ''}
                >
                  <td>{q.position + 1}</td>
                  <td>{q.text}</td>
                  <td>
                    {q.topic_code} {q.topic}
                  </td>
                  <td>{q.attempted ? `${q.accuracy}%` : '—'}</td>
                  <td>{q.attempted}</td>
                  <td>
                    {q.wrong
                      ? `${q.options[q.wrong.choice]} (${q.wrong.count})`
                      : '—'}
                  </td>
                  <td>
                    {(q.wrong &&
                      (q.misconceptions ?? []).find((m) =>
                        m
                          .toLowerCase()
                          .startsWith(
                            String(q.options[q.wrong!.choice]).toLowerCase() +
                              ':',
                          ),
                      )) ||
                      '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel">
        <div className="actions">
          <h2>Individual responses</h2>
          <button type="button" onClick={exportCsv}>
            <Download size={16} /> Export CSV
          </button>
        </div>
        <div className="scroll">
          <table className="responses">
            <thead>
              <tr>
                <th>Nickname</th>
                {data.questions.map((q) => (
                  <th key={q.position}>Q{q.position + 1}</th>
                ))}
                <th>Points</th>
              </tr>
            </thead>
            <tbody>
              {data.responses_by_player.map((p) => (
                <tr key={p.nickname}>
                  <td>{p.nickname}</td>
                  {data.questions.map((q) => {
                    const a = p.answers.find((x) => x.position === q.position);
                    return (
                      <td
                        key={q.position}
                        className={a ? (a.correct ? 'right' : 'wrong') : ''}
                      >
                        {a
                          ? (a.correct ? '✓' : '✗') +
                            ' ' +
                            q.options[a.choice]?.slice(0, 24)
                          : '—'}
                      </td>
                    );
                  })}
                  <td>{p.answers.reduce((s, a) => s + a.points, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel">
        <h2>Final leaderboard</h2>
        <Standings rows={data.leaderboard} />
      </section>
    </div>
  );
}
