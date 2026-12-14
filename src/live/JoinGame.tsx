import { FormEvent, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CheckCircle2, Clock, Trophy, XCircle, Zap } from 'lucide-react';
import { live, PlayerState, useCountdown, usePoll } from './api';
import { AnswerTiles } from './Tiles';
import './live.css';

const KEY = 'itcraft.live.player';
type Seat = { token: string; nickname: string; title: string };

function readSeat(): Seat | null {
  try {
    const seat = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    return seat && typeof seat.token === 'string' ? seat : null;
  } catch {
    return null;
  }
}

// Students join with a PIN and a fictional nickname only: no account, no email.
// The server issues a random participant token, kept in this tab's session
// storage so a refresh or brief disconnect rejoins the same seat.
export default function JoinGame({
  client,
}: {
  client: SupabaseClient | null;
}) {
  const [seat, setSeat] = useState<Seat | null>(readSeat);
  const [ended, setEnded] = useState('');
  function leave(message = '') {
    sessionStorage.removeItem(KEY);
    setSeat(null);
    setEnded(message);
  }
  return (
    <div className="live-student">
      <header>
        <Link to="/" className="live-brand">
          <Zap size={18} /> ITCraft Live
        </Link>
        {seat && <span className="live-nick">{seat.nickname}</span>}
      </header>
      <main>
        {seat ? (
          <Play client={client} seat={seat} leave={leave} />
        ) : (
          <JoinForm
            client={client}
            notice={ended}
            onJoin={(s) => {
              sessionStorage.setItem(KEY, JSON.stringify(s));
              setEnded('');
              setSeat(s);
            }}
          />
        )}
      </main>
    </div>
  );
}

function JoinForm({
  client,
  notice,
  onJoin,
}: {
  client: SupabaseClient | null;
  notice: string;
  onJoin: (s: Seat) => void;
}) {
  const { search } = useLocation();
  const [pin, setPin] = useState(() =>
    (new URLSearchParams(search).get('pin') || '')
      .replace(/\D/g, '')
      .slice(0, 6),
  );
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(pin)) return setError('Enter the 6-digit game PIN.');
    if (!/^[A-Za-z0-9 _-]{2,20}$/.test(nickname.trim()))
      return setError(
        'Use a fictional nickname of 2 to 20 letters, numbers or spaces.',
      );
    setBusy(true);
    setError('');
    try {
      const r = await live<{ token: string; nickname: string; title: string }>(
        client,
        'join',
        {
          pin,
          nickname: nickname.trim(),
        },
      );
      onJoin({ token: r.token, nickname: r.nickname, title: r.title });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="live-card join-card" onSubmit={submit} noValidate>
      <h1>Join a game</h1>
      <p>Enter the PIN on your teacher&apos;s screen.</p>
      {notice && (
        <p className="live-note" role="status">
          {notice}
        </p>
      )}
      <label>
        Game PIN
        <input
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          value={pin}
          onChange={(e) =>
            setPin(e.target.value.replace(/\D/g, '').slice(0, 6))
          }
          placeholder="123456"
          className="pin-input"
        />
      </label>
      <label>
        Nickname
        <input
          autoComplete="off"
          maxLength={20}
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          placeholder="e.g. BlueFalcon"
        />
      </label>
      <small>Use a made-up nickname, not your real name.</small>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={busy}>
        {busy ? 'Joining…' : 'Join game'}
      </button>
    </form>
  );
}

function Play({
  client,
  seat,
  leave,
}: {
  client: SupabaseClient | null;
  seat: Seat;
  leave: (message?: string) => void;
}) {
  const { data, error, refresh, setData } = usePoll(
    () => live<PlayerState>(client, 'player_state', { token: seat.token }),
    1500,
  );
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    if (/ended or you were removed/.test(error)) leave(error);
  }, [error, leave]);
  const seconds = useCountdown(
    data?.state === 'question_open' ? data.remaining_ms : null,
    data?.paused,
  );
  if (!data)
    return (
      <div className="live-card" role="status">
        {error || 'Connecting…'}
      </div>
    );
  async function answer(choice: number) {
    if (!data || data.answer || sending) return;
    setSending(true);
    setProblem('');
    try {
      await live(client, 'answer', {
        token: seat.token,
        position: data.index,
        choice,
      });
      setData({ ...data, answer: { choice } });
      void refresh();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Answer not sent.');
      void refresh();
    } finally {
      setSending(false);
    }
  }
  const header = (
    <div className="live-progress">
      <span>
        Question {data.index + 1} of {data.total}
      </span>
      {seconds !== null && (
        <span className="live-timer" aria-label={`${seconds} seconds left`}>
          <Clock size={16} /> {seconds}s
        </span>
      )}
      <span>{data.score} points</span>
    </div>
  );
  const q = data.question;
  const connection = error && (
    <p className="live-note" role="status">
      Reconnecting… {error}
    </p>
  );
  if (data.state === 'lobby')
    return (
      <div className="live-card centred">
        {connection}
        <CheckCircle2 size={48} className="ok" />
        <h1>You&apos;re in!</h1>
        <p>
          You joined <strong>{data.title}</strong> as{' '}
          <strong>{data.nickname}</strong>.
        </p>
        <p>
          Look at the main screen. The game starts when your teacher is ready.
        </p>
        <button
          type="button"
          className="ghost"
          onClick={() =>
            void live(client, 'leave', { token: seat.token }).finally(() =>
              leave(),
            )
          }
        >
          Leave game
        </button>
      </div>
    );
  if (data.state === 'completed')
    return (
      <div className="live-card centred">
        <Trophy size={48} className="gold" />
        <h1>Game over</h1>
        <p>
          You scored <strong>{data.score}</strong> points with {data.correct}{' '}
          correct of {data.total}.
        </p>
        {data.leaderboard && <Top three={data.leaderboard} />}
        <button type="button" onClick={() => leave()}>
          Join another game
        </button>
      </div>
    );
  if (data.state === 'leaderboard')
    return (
      <div className="live-card centred">
        {connection}
        {header}
        <h1>Scores</h1>
        <p>
          You have <strong>{data.score}</strong> points.
        </p>
        {data.leaderboard ? (
          <Top three={data.leaderboard} />
        ) : (
          <p>Your teacher will show the leaderboard on the main screen.</p>
        )}
        <p>Waiting for the next question…</p>
      </div>
    );
  const revealed = data.state === 'answer_revealed';
  return (
    <div className="live-question">
      {connection}
      {header}
      {q && (
        <>
          <h1>{q.text}</h1>
          {q.code && <pre className="live-code">{q.code}</pre>}
          {revealed && (
            <div
              className={
                'live-feedback ' + (data.answer?.correct ? 'right' : 'wrong')
              }
              role="status"
            >
              {data.answer ? (
                data.answer.correct ? (
                  <>
                    <CheckCircle2 /> Correct! +{data.answer.points} points
                  </>
                ) : (
                  <>
                    <XCircle /> Not this time
                  </>
                )
              ) : (
                <>
                  <XCircle /> No answer given
                </>
              )}
            </div>
          )}
          {!revealed && data.answer && (
            <p className="live-note" role="status">
              Answer locked in. Wait for your teacher to reveal the answer.
            </p>
          )}
          {data.state === 'question_closed' && !data.answer && (
            <p className="live-note" role="status">
              {data.paused ? 'Paused by your teacher.' : 'Answers are closed.'}
            </p>
          )}
          <AnswerTiles
            options={q.options}
            correct={revealed ? q.correct : undefined}
            chosen={data.answer?.choice}
            disabled={
              data.state !== 'question_open' || !!data.answer || sending
            }
            onChoose={(i) => void answer(i)}
          />
          {revealed && q.explanation && (
            <p className="live-explain">{q.explanation}</p>
          )}
          {problem && <p role="alert">{problem}</p>}
        </>
      )}
    </div>
  );
}

function Top({ three }: { three: { nickname: string; points: number }[] }) {
  return (
    <ol className="live-top">
      {three.slice(0, 3).map((s, i) => (
        <li key={s.nickname}>
          <span>{i + 1}</span> {s.nickname} <strong>{s.points}</strong>
        </li>
      ))}
    </ol>
  );
}
