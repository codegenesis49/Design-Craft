import { useCallback, FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CheckCircle2, Clock, XCircle, Zap } from 'lucide-react';
import { live, PlayerState, Standing, useCountdown, usePoll } from './api';
import { AnswerTiles } from './Tiles';
import { Arena, Podest } from './Arena';
import { Character, PlayerName, preloadCharacters } from './Character';
import { Picker } from './Picker';
import { CAST, asAvatar, avatarOf, cleanLook, defaultLook, fromCast, pinFrom, type Look } from './look';
import { CountUp } from './Stage';
import Gift, { preloadGifts } from './Gift';
import { giftFor, giftTitle, heatOf, type GiftKind } from './gifts';
import Confetti from '../celebrate/Confetti';
import StreakFlame, { FlameIcon, preloadFlame } from '../celebrate/StreakFlame';
import { SoundButton, useSound } from '../celebrate/useSound';
import { advance, noRun, praise, type Run } from '../celebrate/streak';
import './live.css';

const KEY = 'itcraft.live.player';
type Seat = { token: string; nickname: string; title: string; look: Look };
const LOOK_KEY = 'itcraft.live.look';

/** The character this device used last time, or a new one for the nickname. */
function usualLook(nickname: string) {
  try {
    const saved = localStorage.getItem(LOOK_KEY);
    if (saved) return fromCast(cleanLook(JSON.parse(saved), nickname));
  } catch {
    /* Fall back to the nickname's own character. */
  }
  return defaultLook(nickname);
}

function readSeat(): Seat | null {
  try {
    const seat = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    return seat && typeof seat.token === 'string'
      ? { ...seat, look: cleanLook(seat.look, String(seat.nickname)) }
      : null;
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
  function sit(next: Seat) {
    sessionStorage.setItem(KEY, JSON.stringify(next));
    setSeat(next);
  }
  function leave(message = '') {
    sessionStorage.removeItem(KEY);
    setSeat(null);
    setEnded(message);
  }
  const [hall, setHall] = useState(true);
  return (
    <div className="live-student" data-hall={hall || undefined}>
      {hall && <Arena />}
      <header>
        <Link to="/" className="live-brand">
          <Zap size={18} /> ITCraft Live
        </Link>
        <SoundButton sound={sound} className="live-sound" />
        {seat && (
          <span className="live-nick">
            <Character look={seat.look} size={34} still />{' '}
            <PlayerName look={seat.look}>{seat.nickname}</PlayerName>
          </span>
        )}
      </header>
      <main>
        {seat ? (
          <Play
            client={client}
            seat={seat}
            leave={leave}
            play={sound.play}
            onHall={setHall}
            onLook={(look) => {
              sit({ ...seat, look });
              try {
                localStorage.setItem(LOOK_KEY, JSON.stringify(look));
              } catch {
                /* Chosen for this game only. */
              }
            }}
          />
        ) : (
          <JoinForm
            client={client}
            notice={ended}
            onJoin={(s) => {
              setEnded('');
              sit(s);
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
    pinFrom(new URLSearchParams(search).get('pin') || ''),
  );
  useEffect(preloadCharacters, []);
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // The pupil's own character in front, with two others.
  const mine = usualLook(nickname.trim());
  const others = CAST.filter((n) => n !== avatarOf(mine));
  const side = (i: number) => ({ ...asAvatar(mine, others[i]), m: i ? 0 : 7 });
  const [sizes] = useState(() => (window.innerWidth < 720 ? [150, 96] : window.innerWidth < 1100 ? [230, 140] : [Math.min(340, window.innerWidth * 0.21), Math.min(220, window.innerWidth * 0.13)]));
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(pin)) return setError('Enter the 6-digit game PIN.');
    if (!/^[A-Za-z0-9 _-]{2,20}$/.test(nickname.trim()))
      return setError(
        'Use a fictional nickname of 2 to 20 letters, numbers or spaces.',
      );
    setBusy(true);
    setError('');
    const look = usualLook(nickname);
    try {
      const r = await live<{ token: string; nickname: string; title: string }>(
        client,
        'join',
        {
          pin,
          nickname: nickname.trim(),
          look,
        },
      );
      onJoin({ token: r.token, nickname: r.nickname, title: r.title, look });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="join-hall">
      <div className="join-cast" aria-hidden="true">
        {[side(0), mine, side(1)].map((look, i) => (
          <Podest key={i} className={i === 1 ? 'main' : 'side'}>
            <Character look={look} size={i === 1 ? sizes[0] : sizes[1]} enter />
          </Podest>
        ))}
      </div>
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
          // No maxLength: it would cut a pasted "437 363" or link short.
          value={pin}
          onChange={(e) => setPin(pinFrom(e.target.value))}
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
        Use a made-up nickname, not your real name. You choose your character
        next.
      </small>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={busy}>
        {busy ? 'Joining…' : 'Join game'}
      </button>
    </form>
    </div>
  );
}

function Play({
  client,
  seat,
  leave,
  play,
  onLook,
  onHall,
}: {
  client: SupabaseClient | null;
  seat: Seat;
  leave: (message?: string) => void;
  play: ReturnType<typeof useSound>['play'];
  onLook: (look: Look) => void;
  /** Whether the 3D hall is behind the page: only before the game starts. */
  onHall: (on: boolean) => void;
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
  const { look } = seat;
  // Sent once the pupil pauses, not on every tap.
  const sendLook = useRef(0);
  function choose(next: Look) {
    onLook(next);
    play('pop', next.c);
    window.clearTimeout(sendLook.current);
    sendLook.current = window.setTimeout(() => {
      // If this fails the game still works; the big screen keeps the old one.
      live(client, 'set_look', { token: seat.token, look: next }).catch(
        () => undefined,
      );
    }, 350);
  }
  useEffect(() => () => window.clearTimeout(sendLook.current), []);
  useEffect(preloadFlame, []);
  const moment = !data
    ? ''
    : data.state === 'answer_revealed'
      ? `marked ${data.index}`
      : data.state === 'completed'
        ? 'done'
        : 'other';
  const seen = useRef('');
  const right = !!data?.answer?.correct;
  const [gift, setGift] = useState<{ kind: GiftKind; title: string } | null>(null);
  const playing = !!data && data.state !== 'lobby';
  useEffect(() => {
    onHall(!playing);
    return () => onHall(true);
  }, [playing, onHall]);
  useEffect(() => {
    if (playing) preloadGifts(look);
  }, [playing, look]);
  const won =
    !!data?.score && data.leaderboard?.[0]?.nickname === data.nickname;
  useEffect(() => {
    // Quiet when the page opens on an answer that was already revealed.
    if (seen.current && moment !== seen.current && moment.startsWith('marked')) {
      if (!right) play('wrong');
      else if (run.streak >= 2) play('streak', run.streak);
      else play('correct');
    }
    if (moment && moment !== seen.current) {
      const kind = right && moment.startsWith('marked') ? giftFor(run.streak) : null;
      // Only for what happens while the pupil is watching.
      if (seen.current && kind)
        setGift({ kind, title: `${giftTitle(run.streak)} ${run.streak} in a row` });
      else if (seen.current && moment === 'done' && won)
        setGift({ kind: 'treasure', title: 'Champion!' });
      else setGift(null);
    }
    if (moment) seen.current = moment;
  }, [moment, right, run.streak, won, play]);
  const { avatar, gaze, look: watch } = useGaze();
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
  const timeLeft =
    seconds !== null && data.time_limit
      ? Math.min(1, seconds / data.time_limit)
      : null;
  const connection = error && (
    <p className="live-note" role="status">
      Reconnecting… {error}
    </p>
  );
  if (data.state === 'lobby')
    return (
      <div className="live-lobby">
        {connection}
        <div className="lobby-head">
          <h1>You&apos;re in!</h1>
          <p>
            You joined <strong>{data.title}</strong> as{' '}
            <strong>{data.nickname}</strong>. Choose your character.
          </p>
        </div>
        <Picker look={look} nickname={data.nickname} onChange={choose} />
        <div className="lobby-foot">
        <p>
          <i aria-hidden="true" /> Find yourself on the main screen. The game
          starts when your teacher is ready.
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
      </div>
    );
  if (data.state === 'completed')
    return (
      <div className="live-card centred">
        {data.total > 0 && data.correct / data.total >= 0.6 && <Confetti />}
        {gift && <Gift {...gift} look={look} name={data.nickname} delay={900} />}
        <Character look={look} size={170} mood="dance" heat={heatOf(run.best)} enter />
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
        <Character look={look} size={130} mood={right ? 'dance' : 'idle'} heat={heatOf(run.streak)} />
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
  const small = window.innerWidth < 600;
  return (
    <div className="live-question" key={data.index}>
      {connection}
      {header}
      {q && (
        <>
          {timeLeft !== null && (
            <div className="live-bar" data-low={seconds! <= 5 || undefined}>
              <i style={{ transform: `scaleX(${timeLeft})` }} />
            </div>
          )}
          <div className="live-ask">
            <span ref={avatar}>
              <Character
                look={look}
                size={small ? 96 : 150}
                mood={
                  revealed
                    ? right
                      ? 'cheer'
                      : 'sad'
                    : data.answer
                      ? 'hope'
                      : data.state !== 'question_open'
                        ? 'idle'
                        : seconds !== null && seconds <= 5
                          ? 'nervous'
                          : 'think'
                }
                gaze={!revealed && !data.answer ? gaze : null}
                heat={revealed && !right ? 0 : heatOf(run.streak)}
              />
            </span>
            <div className="live-bubble">
              <h1>{q.text}</h1>
              {!revealed && data.answer && (
                <p role="status">
                  <strong>Answer locked in.</strong> Wait for your teacher to
                  reveal the answer.
                </p>
              )}
            </div>
          </div>
          {q.code && <pre className="live-code">{q.code}</pre>}
          {revealed && (
            <div
              className={'live-feedback ' + (right ? 'right' : 'wrong')}
              role="status"
            >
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
              {right && run.streak >= 2 && <StreakFlame streak={run.streak} />}
              {right && <Confetti pieces={70} />}
              {gift && (
                <Gift {...gift} look={look} name={data.nickname} delay={1500} />
              )}
            </div>
          )}
          {data.state === 'question_closed' && !data.answer && (
            <p className="live-note" role="status">
              {data.paused ? 'Paused by your teacher.' : 'Answers are closed.'}
            </p>
          )}
          <AnswerTiles
            onLook={watch}
            waiting={!revealed && !!data.answer}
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

/** Turns the tile a pupil is pointing at into a direction for the avatar. */
function useGaze() {
  const avatar = useRef<HTMLSpanElement>(null);
  const [gaze, setGaze] = useState<[number, number] | null>(null);
  const look = useCallback((tile: Element | null) => {
    if (!tile || !avatar.current) return setGaze(null);
    const a = avatar.current.getBoundingClientRect();
    const b = tile.getBoundingClientRect();
    const near = (v: number) => Math.max(-1, Math.min(1, v));
    setGaze([
      near((b.left + b.width / 2 - a.left - a.width / 2) / 360),
      near((a.top + a.height / 2 - b.top - b.height / 2) / 200),
    ]);
  }, []);
  return { avatar, gaze, look };
}

function Top({ three }: { three: Standing[] }) {
  return (
    <ol className="live-top">
      {three.slice(0, 3).map((s, i) => (
        <li key={s.nickname}>
          <span>{i + 1}</span>
          <Character look={cleanLook(s.look, s.nickname)} size={38} still />
          <PlayerName look={cleanLook(s.look, s.nickname)}>
            {s.nickname}
          </PlayerName>{' '}
          <strong>{s.points}</strong>
        </li>
      ))}
    </ol>
  );
}
