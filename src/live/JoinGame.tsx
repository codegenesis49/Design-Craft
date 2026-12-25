import { FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CheckCircle2, Clock, XCircle, Zap } from 'lucide-react';
import { live, PlayerState, useCountdown, usePoll } from './api';
import { AnswerTiles } from './Tiles';
import { Critter } from './Critter';
import { CountUp } from './Stage';
import Confetti from '../celebrate/Confetti';
import StreakFlame, { FlameIcon, preloadFlame } from '../celebrate/StreakFlame';
import { SoundButton, useSound } from '../celebrate/useSound';
import { advance, noRun, praise, type Run } from '../celebrate/streak';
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

const RUN_KEY = 'itcraft.live.run';
/** `shown` is the score from before the current question was answered. */
type Memory = { token: string; run: Run; shown: number | null };

function readMemory(token: string): Memory {
  try {
    const m = JSON.parse(sessionStorage.getItem(RUN_KEY) || 'null');
    if (m?.token === token && Number.isInteger(m.run?.streak)) return m;
  } catch {
    /* Start a fresh count. */
  }
  return { token, run: noRun, shown: null };
}

const isMarked = (d: PlayerState) =>
  d.state === 'answer_revealed' ||
  d.state === 'leaderboard' ||
  d.state === 'completed';

/** The player's streak, and a score that never gives an answer away early. */
function useRun(token: string, data?: PlayerState) {
  const memory = useRef<Memory>();
  memory.current ??= readMemory(token);
  if (data) {
    const old = memory.current;
    const marked = isMarked(data);
    memory.current = {
      token,
      run: marked
        ? advance(old.run, data.index, data.correct, !!data.answer?.correct)
        : old.run,
      // The server adds points as soon as an answer arrives. Showing them
      // before the reveal would tell the player whether they were right.
      shown: marked || !data.answer ? data.score : old.shown,
    };
  }
  const saved = JSON.stringify(memory.current);
  useEffect(() => {
    try {
      sessionStorage.setItem(RUN_KEY, saved);
    } catch {
      /* The count still works until the page closes. */
    }
  }, [saved]);
  return memory.current;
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
  const sound = useSound('pupil');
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
        <SoundButton sound={sound} className="live-sound" />
        {seat && (
          <span className="live-nick">
            <Critter name={seat.nickname} size={30} /> {seat.nickname}
          </span>
        )}
      </header>
      <main>
        {seat ? (
          <Play client={client} seat={seat} leave={leave} play={sound.play} />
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
      <span className="join-critter">
        <Critter name={nickname.trim() || 'itcraft'} size={96} />
      </span>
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
      <small>
        Use a made-up nickname, not your real name. Each nickname has its own
        character.
      </small>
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
  play,
}: {
  client: SupabaseClient | null;
  seat: Seat;
  leave: (message?: string) => void;
  play: ReturnType<typeof useSound>['play'];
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
  const { run, shown } = useRun(seat.token, data);
  useEffect(preloadFlame, []);
  const moment = !data
    ? ''
    : data.state === 'answer_revealed'
      ? `marked ${data.index}`
      : 'other';
  const seen = useRef('');
  const right = !!data?.answer?.correct;
  useEffect(() => {
    // Quiet when the page opens on an answer that was already revealed.
    if (seen.current && moment !== seen.current && moment.startsWith('marked')) {
      if (!right) play('wrong');
      else if (run.streak >= 2) play('streak', run.streak);
      else play('correct');
    }
    if (moment) seen.current = moment;
  }, [moment, right, run.streak, play]);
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
    play('lock');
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
      {run.streak >= 2 && (
        <span className="live-streak">
          <FlameIcon size={18} /> {run.streak} in a row
        </span>
      )}
      {shown !== null && (
        <span className="live-score">
          <CountUp from={shown} to={shown} /> points
        </span>
      )}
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
        <span className="live-hop">
          <Critter name={data.nickname} size={130} />
        </span>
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
        {data.total > 0 && data.correct / data.total >= 0.6 && <Confetti />}
        <span className="live-hop">
          <Critter name={data.nickname} size={120} />
        </span>
        <h1>Game over</h1>
        <p>
          You scored <strong>{data.score}</strong> points with {data.correct}{' '}
          correct of {data.total}.
        </p>
        {run.best >= 2 && (
          <p className="live-streak">
            <FlameIcon size={22} /> Best streak: {run.best} in a row
          </p>
        )}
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
    <div className="live-question" key={data.index}>
      {connection}
      {header}
      {q && (
        <>
          <h1>{q.text}</h1>
          {q.code && <pre className="live-code">{q.code}</pre>}
          {revealed && (
            <div
              className={'live-feedback ' + (right ? 'right' : 'wrong')}
              role="status"
            >
              {right && run.streak >= 2 && <StreakFlame streak={run.streak} />}
              <div>
                <strong>
                  {right ? <CheckCircle2 /> : <XCircle />}
                  {right
                    ? `Correct! +${data.answer!.points} points`
                    : data.answer
                      ? 'Not this time'
                      : 'No answer given'}
                </strong>
                {right && run.streak >= 2 && (
                  <p>
                    {praise(run.streak)} {run.streak} in a row.
                  </p>
                )}
                {!right && (
                  <p>
                    {run.ended >= 2
                      ? `Your streak reached ${run.ended}. Start a new one on the next question.`
                      : q.explanation
                        ? 'Read the explanation, then go for the next one.'
                        : 'Go for the next one.'}
                  </p>
                )}
              </div>
            </div>
          )}
          {!revealed && data.answer && (
            <p className="live-note live-locked" role="status">
              <Critter name={data.nickname} size={40} />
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
          <span>{i + 1}</span>
          <Critter name={s.nickname} size={34} />
          {s.nickname} <strong>{s.points}</strong>
        </li>
      ))}
    </ol>
  );
}
