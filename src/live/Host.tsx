import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ArrowLeft,
  Clock,
  Copy,
  Download,
  Lock,
  LockOpen,
  Maximize2,
  Minimize2,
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
import './live.css';

export function joinLink(pin: string) {
  return `${window.location.origin}${window.location.pathname}#/join-game?pin=${pin}`;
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
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const seconds = useCountdown(
    data && (data.state === 'question_open' || data.paused)
      ? data.remaining_ms
      : null,
    data?.paused,
  );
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
            disabled={busy || !data.players.length}
            onClick={() => void act('next')}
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
            onClick={() => void act('next')}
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
        {seconds !== null && (
          <span className="host-timer" aria-label={`${seconds} seconds left`}>
            <Clock size={18} /> {seconds}s
          </span>
        )}
        {data.state !== 'lobby' && data.state !== 'completed' && (
          <span>
            {data.answers} of {data.players.length} answered
          </span>
        )}
        <span className="pin-small">PIN {data.pin}</span>
        <button
          type="button"
          className="icon-btn"
          aria-label={present ? 'Exit full screen' : 'Full screen'}
          onClick={() => setPresent(!present)}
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
      {data.state === 'lobby' ? (
        <div className="host-lobby">
          <div className="join-box">
            <p>
              Go to <b>{window.location.host || 'itcraftlab.uk'}/#/join-game</b>{' '}
              and enter
            </p>
            <div className="big-pin" aria-label={`Game PIN ${data.pin}`}>
              {data.pin.slice(0, 3)} {data.pin.slice(3)}
            </div>
            <button type="button" onClick={() => void copy()}>
              <Copy size={16} /> Copy join link
            </button>
            {notice && <small role="status">{notice}</small>}
            {data.locked && (
              <p className="live-hint">
                The lobby is locked. New players cannot join.
              </p>
            )}
          </div>
          <div className="lobby-players">
            <h2>
              <Users size={20} /> {data.players.length}{' '}
              {data.players.length === 1 ? 'player' : 'players'}
            </h2>
            {!data.players.length && <p>Waiting for players to join…</p>}
            <ul className="player-cards">
              {data.players.map((p) => (
                <li key={p.id} data-offline={!p.connected || undefined}>
                  {p.nickname}
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Remove ${p.nickname}`}
                    onClick={() => {
                      if (confirm(`Remove ${p.nickname} from the game?`))
                        void act('remove_player', { participant_id: p.id });
                    }}
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : data.state === 'completed' ? (
        <div className="host-final">
          <h1>Game complete</h1>
          <Podium standings={data.leaderboard} />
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
          <Standings rows={data.leaderboard} />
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
          <div className="host-question">
            <h1>{q.text}</h1>
            {q.code && <pre className="live-code">{q.code}</pre>}
            <AnswerTiles
              options={q.options}
              correct={data.state === 'answer_revealed' ? q.correct : undefined}
              counts={
                data.state === 'answer_revealed' ? data.distribution : undefined
              }
            />
            {data.state === 'answer_revealed' && q.explanation && (
              <p className="live-explain">{q.explanation}</p>
            )}
            {data.paused && (
              <p className="live-note">
                Paused. Students cannot answer until you resume.
              </p>
            )}
          </div>
        )
      )}
      {controls}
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

function Podium({ standings }: { standings: HostState['leaderboard'] }) {
  if (!standings.length) return <p>No players joined this game.</p>;
  return (
    <ol className="podium">
      {standings.slice(0, 3).map((s, i) => (
        <li key={s.id ?? s.nickname} data-place={i + 1}>
          <Trophy size={28} />
          <strong>{s.nickname}</strong>
          <span>{s.points} points</span>
        </li>
      ))}
    </ol>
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
