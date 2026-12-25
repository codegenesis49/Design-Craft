import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CheckCircle2,
  Code2,
  Eye,
  EyeOff,
  Lock,
  Minus,
  MonitorUp,
  Plus,
  XCircle,
  Undo2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { PupilRound, PupilState, useLiveState, wb } from './api';
import { Logo, QuestionText, useWhiteboardTheme, ThemeButton } from './common';
import { DisplayView, LETTERS } from './Display';
import { ClockTimer } from './Timer';
import './whiteboard.css';

const SEAT = 'itcraft.wb.seat';
type Account = 'none' | 'pupil' | 'teacher';
export type Seat = { token: string; name: string; title: string; at?: number };
const LESSON = 3 * 3600_000;

// This tab's own seat opens straight away. A seat left by another tab may
// belong to the last person at a shared computer, so it is only offered.
function readSeat(store: Storage): Seat | null {
  try {
    const seat = JSON.parse(store.getItem(SEAT) || 'null');
    if (!seat || typeof seat.token !== 'string') return null;
    return store === sessionStorage || Date.now() - (seat.at ?? 0) < LESSON
      ? seat
      : null;
  } catch {
    return null;
  }
}

// Pupils join with the session code and a name only. The server issues a
// random token that identifies this seat; it is kept in this tab so a refresh
// or a dropped connection returns to the same board. Closing the tab by
// mistake is covered too: a new tab offers the seat for the rest of the lesson.
export default function JoinWhiteboard({
  client,
  displayName = '',
  account = 'none',
}: {
  client: SupabaseClient | null;
  displayName?: string;
  account?: Account;
}) {
  const [seat, setSeat] = useState<Seat | null>(() => readSeat(sessionStorage));
  const [offer, setOffer] = useState<Seat | null>(() => readSeat(localStorage));
  const [notice, setNotice] = useState('');
  const theme = useWhiteboardTheme();
  function forgetSeat() {
    sessionStorage.removeItem(SEAT);
    localStorage.removeItem(SEAT);
    setOffer(null);
  }
  function take(s: Seat) {
    const kept = JSON.stringify({ ...s, at: Date.now() });
    sessionStorage.setItem(SEAT, kept);
    localStorage.setItem(SEAT, kept);
    setNotice('');
    setSeat(s);
  }
  function leave(message = '') {
    forgetSeat();
    setSeat(null);
    setNotice(message);
  }
  return (
    <div className="wb-app wb-pupil" data-theme={theme.value}>
      <header className="wb-pupil-bar">
        <Logo to="/whiteboard" />
        <ThemeButton {...theme} />
      </header>
      {seat ? (
        <Board client={client} seat={seat} leave={leave} />
      ) : offer ? (
        <main className="wb-join">
          <section className="wb-card">
            <h1>Are you {offer.name}?</h1>
            <p>This computer was last used to join “{offer.title}”.</p>
            <button
              className="wb-btn primary big"
              type="button"
              onClick={() => take(offer)}
            >
              Yes, go back to my board
            </button>
            <button className="wb-btn" type="button" onClick={forgetSeat}>
              No, join as someone else
            </button>
          </section>
        </main>
      ) : (
        <JoinForm
          client={client}
          notice={notice}
          suggested={displayName}
          account={account}
          onJoin={take}
        />
      )}
    </div>
  );
}

function JoinForm({
  client,
  notice,
  suggested,
  account,
  onJoin,
}: {
  client: SupabaseClient | null;
  notice: string;
  suggested: string;
  account: Account;
  onJoin: (s: Seat) => void;
}) {
  const location = useLocation();
  const { search } = location;
  const [code, setCode] = useState(() =>
    (new URLSearchParams(search).get('code') || '')
      .replace(/\D/g, '')
      .slice(0, 6),
  );
  const [name, setName] = useState(suggested);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit code.');
    if (name.trim().length < 2) return setError('Enter your name.');
    setBusy(true);
    setError('');
    try {
      const r = await wb<{ token: string; name: string; title: string }>(
        client,
        'join',
        { code, name: name.trim() },
      );
      onJoin({ token: r.token, name: r.name, title: r.title });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="wb-join">
      <form className="wb-card" onSubmit={submit} noValidate>
        <h1>Join whiteboard</h1>
        <p>Enter the code on your teacher&apos;s screen.</p>
        {notice && (
          <p className="wb-note" role="status">
            {notice}
          </p>
        )}
        <label>
          Code
          <input
            className="wb-code-input"
            inputMode="numeric"
            autoComplete="off"
            autoFocus={!code}
            value={
              code.length > 3 ? code.slice(0, 3) + ' ' + code.slice(3) : code
            }
            onChange={(e) =>
              setCode(e.target.value.replace(/\D/g, '').slice(0, 6))
            }
            placeholder="482 619"
            aria-describedby="wb-code-help"
          />
        </label>
        <small id="wb-code-help">Six digits. Spaces don&apos;t matter.</small>
        <label>
          Your name
          <input
            autoComplete="off"
            autoFocus={!!code}
            maxLength={24}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="First name and initial"
          />
        </label>
        <small>Use the name your teacher asked for.</small>
        {error && (
          <p className="wb-error" role="alert">
            {error}
          </p>
        )}
        <button className="wb-btn primary big" disabled={busy}>
          {busy ? 'Joining…' : 'Join'}
        </button>
        {account === 'pupil' && (
          <small>
            You are signed in, so this whiteboard is saved to your dashboard.
          </small>
        )}
        {account === 'none' && (
          <small>
            You can join without an account. To keep your answers on your
            dashboard,{' '}
            <Link to="/login" state={{ destination: location }}>
              sign in first
            </Link>
            .
          </small>
        )}
      </form>
    </main>
  );
}

export function Board({
  client,
  seat,
  leave,
  embedded = false,
}: {
  client: SupabaseClient | null;
  seat: Seat;
  leave: (message?: string) => void;
  /** Shown inside a lesson, which has its own name, clock and way out. */
  embedded?: boolean;
}) {
  const [topic, setTopic] = useState<string | null>(null);
  const load = useCallback(
    () => wb<PupilState>(client, 'pupil_state', { token: seat.token }),
    [client, seat.token],
  );
  const { data, error, online, refresh } = useLiveState(client, load, {
    ms: 3000,
    topic,
  });
  useEffect(() => {
    if (data?.class_topic) setTopic(data.class_topic);
  }, [data?.class_topic]);
  useEffect(() => {
    if (/no longer in this whiteboard/.test(error))
      leave(
        'You left the session or your teacher removed you. Join again with the code.',
      );
  }, [error, leave]);
  if (!data)
    return (
      <main className="wb-join">
        <p role="status">{error || 'Connecting…'}</p>
      </main>
    );
  const status = embedded ? null : (
    <div className="wb-pupil-status">
      <strong>{data.title}</strong>
      <span className={'wb-dot ' + (online ? 'on' : 'off')}>
        {online ? <Wifi size={14} /> : <WifiOff size={14} />}
        {!online
          ? 'Reconnecting…'
          : data.teacher_connected
            ? 'Teacher connected'
            : 'Waiting for teacher'}
      </span>
      {data.status === 'active' && data.membership === 'active' && (
        <ClockTimer timer={data.round?.timer ?? null} />
      )}
      <span className="wb-name">{data.name}</span>
      <button
        className="wb-link"
        onClick={() => {
          if (!confirm('Leave this whiteboard session?')) return;
          void wb(client, 'leave', { token: seat.token }).finally(() =>
            leave(''),
          );
        }}
      >
        Leave
      </button>
    </div>
  );
  if (data.status === 'ended')
    return (
      <main className="wb-pupil-main">
        {status}
        <section className="wb-card centred">
          <h1>Session ended</h1>
          <p>Your teacher has ended this whiteboard session.</p>
          <button className="wb-btn primary" onClick={() => leave('')}>
            Join another session
          </button>
        </section>
      </main>
    );
  if (data.membership === 'pending')
    return (
      <main className="wb-pupil-main">
        {status}
        <section className="wb-card centred">
          <h1>Waiting to be let in</h1>
          <p>Your teacher will let you in shortly.</p>
        </section>
      </main>
    );
  return (
    <main className={'wb-pupil-main' + (data.followups.length ? ' wide' : '')}>
      {status}
      <p className="wb-privacy">
        {data.visibility === 'live' ? (
          <>
            <Eye size={15} /> Your teacher can see your whiteboard as you type.
          </>
        ) : (
          <>
            <EyeOff size={15} /> Your board is saved as you type. Your teacher
            sees your answer when you select Show my answer.
          </>
        )}{' '}
        Your teacher may show your board to the class without your name.
      </p>
      {data.display && (
        <section className="wb-shared" aria-label="Your teacher's screen">
          <div className="wb-tag">
            <MonitorUp size={15} /> Your teacher&apos;s screen
          </div>
          <DisplayView data={data.display} compact />
        </section>
      )}
      <div className={'wb-split' + (data.followups.length ? ' two' : '')}>
        <div className="wb-split-main">
          {data.round ? (
            <RoundBoard
              key={data.round.id + ':' + (data.round.response?.attempt ?? 1)}
              client={client}
              token={seat.token}
              round={data.round}
              refresh={refresh}
            />
          ) : (
            <section className="wb-card centred">
              <p>Waiting for your teacher…</p>
            </section>
          )}
        </div>
        {data.followups.length > 0 && (
          <div className="wb-split-side">
            {data.followups.map((f) => (
              <RoundBoard
                key={f.id + ':' + (f.response?.attempt ?? 1)}
                client={client}
                token={seat.token}
                round={f}
                refresh={refresh}
                followup
              />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

const SAVE_EVERY = 1200;

function RoundBoard({
  client,
  token,
  round,
  refresh,
  followup = false,
}: {
  client: SupabaseClient | null;
  token: string;
  round: PupilRound;
  refresh: () => Promise<unknown>;
  followup?: boolean;
}) {
  if (round.question?.type === 'multiple_choice')
    return (
      <ChoiceBoard
        client={client}
        token={token}
        round={round}
        refresh={refresh}
        followup={followup}
      />
    );
  return (
    <TextBoard
      client={client}
      token={token}
      round={round}
      refresh={refresh}
      followup={followup}
    />
  );
}

type BoardProps = {
  client: SupabaseClient | null;
  token: string;
  round: PupilRound;
  refresh: () => Promise<unknown>;
  followup?: boolean;
};

function TextBoard({
  client,
  token,
  round,
  refresh,
  followup = false,
}: BoardProps) {
  const attempt = round.response?.attempt ?? 1;
  const backupKey = `itcraft.wb.draft.${round.id}.${attempt}`;
  const [text, setText] = useState(
    () => sessionStorage.getItem(backupKey) ?? round.response?.content ?? '',
  );
  const [history, setHistory] = useState<string[]>([]);
  const [size, setSize] = useState(() =>
    Number(localStorage.getItem('itcraft.wb.size') || 26),
  );
  const [mono, setMono] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error' | ''>(
    '',
  );
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const sent = useRef(round.response?.content ?? '');
  const submitted = round.response?.status === 'submitted';
  const locked = round.status === 'locked';
  const editable = !submitted && !locked && round.status === 'open';

  useEffect(
    () => localStorage.setItem('itcraft.wb.size', String(size)),
    [size],
  );

  // Throttled draft saving: at most one request every 1.2 seconds, only when
  // the text changed. Individual keystrokes are never stored.
  useEffect(() => {
    if (!editable || text === sent.current) return;
    sessionStorage.setItem(backupKey, text);
    const timer = window.setTimeout(async () => {
      setSaveState('saving');
      try {
        await wb(client, 'save', { token, round_id: round.id, content: text });
        sent.current = text;
        setSaveState('saved');
      } catch (e) {
        setSaveState('error');
        const m = e instanceof Error ? e.message : '';
        if (/moved on|locked|submitted|ended/.test(m)) void refresh();
      }
    }, SAVE_EVERY);
    return () => window.clearTimeout(timer);
  }, [text, editable, client, token, round.id, backupKey, refresh]);

  function change(next: string) {
    setHistory((h) => [...h.slice(-49), text]);
    setText(next);
  }
  async function submit() {
    if (!text.trim()) return setMessage('Write your answer first.');
    setSending(true);
    setMessage('');
    try {
      await wb(client, 'submit', { token, round_id: round.id, content: text });
      sent.current = text;
      sessionStorage.removeItem(backupKey);
      await refresh();
    } catch (e) {
      setMessage(
        e instanceof Error
          ? e.message +
              (/reach/.test(e.message)
                ? ' Your answer was not sent yet. Try again.'
                : '')
          : 'Not sent. Try again.',
      );
      void refresh();
    } finally {
      setSending(false);
    }
  }
  const latestFeedback = round.feedback[round.feedback.length - 1];
  return (
    <section
      className={'wb-board-card' + (followup ? ' followup' : '')}
      aria-label={followup ? 'Follow-up question' : 'Whiteboard'}
    >
      {followup && <FollowupTag round={round} />}
      <h1 className="wb-question">
        {round.question ? (
          <QuestionText text={round.question.text} />
        ) : (
          'Listen to your teacher’s question, then write your answer on your board.'
        )}
      </h1>
      {latestFeedback?.revision_note && !submitted && attempt > 1 && (
        <p className="wb-feedback">
          <strong>Improve your answer:</strong> {latestFeedback.revision_note}
        </p>
      )}
      {round.response?.original && attempt > 1 && (
        <details className="wb-original">
          <summary>Your first answer</summary>
          <p>{round.response.original}</p>
        </details>
      )}
      <div
        className={
          'wb-board' + (submitted ? ' done' : '') + (locked ? ' locked' : '')
        }
      >
        <textarea
          aria-label="Your answer"
          value={text}
          readOnly={!editable}
          spellCheck
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (mono && e.key === 'Tab') {
              e.preventDefault();
              const t = e.currentTarget;
              const at = t.selectionStart;
              change(text.slice(0, at) + '    ' + text.slice(t.selectionEnd));
              requestAnimationFrame(() => t.setSelectionRange(at + 4, at + 4));
            }
          }}
          style={{ fontSize: size }}
          className={mono ? 'mono' : ''}
          placeholder={editable ? 'Write your answer here' : ''}
          maxLength={5000}
        />
        {locked && !submitted && (
          <div className="wb-lock">
            <Lock size={16} /> Boards are locked
          </div>
        )}
      </div>
      {!submitted && (
        <div className="wb-board-tools">
          <button
            className="wb-btn"
            disabled={!editable || !history.length}
            onClick={() => {
              setText(history[history.length - 1] ?? '');
              setHistory((h) => h.slice(0, -1));
            }}
          >
            <Undo2 size={16} /> Undo
          </button>
          <button
            className="wb-btn"
            disabled={!editable || !text}
            onClick={() => change('')}
          >
            Clear
          </button>
          <button
            className={'wb-btn' + (mono ? ' on' : '')}
            aria-pressed={mono}
            onClick={() => setMono(!mono)}
            title="Code formatting"
          >
            <Code2 size={16} /> Code
          </button>
          <span className="wb-size">
            <button
              className="wb-btn icon"
              aria-label="Smaller text"
              onClick={() => setSize(Math.max(16, size - 3))}
            >
              <Minus size={16} />
            </button>
            <button
              className="wb-btn icon"
              aria-label="Larger text"
              onClick={() => setSize(Math.min(44, size + 3))}
            >
              <Plus size={16} />
            </button>
          </span>
          <span className="wb-save" role="status">
            {editable &&
              (saveState === 'saving'
                ? 'Saving…'
                : saveState === 'saved'
                  ? 'Saved'
                  : saveState === 'error'
                    ? 'Not saved yet. Retrying when you type.'
                    : '')}
          </span>
          <button
            className="wb-btn primary big"
            disabled={!editable || sending}
            onClick={() => void submit()}
          >
            {sending ? 'Sending…' : 'Show my answer'}
          </button>
        </div>
      )}
      {message && (
        <p className="wb-error" role="alert">
          {message}
        </p>
      )}
      {submitted && (
        <p className="wb-submitted" role="status">
          <CheckCircle2 size={18} /> Your answer has been submitted. Wait for
          your teacher&apos;s instructions.
        </p>
      )}
      {round.feedback
        .filter((f) => f.comment)
        .map((f) => (
          <p key={f.attempt} className="wb-feedback">
            <strong>Feedback from your teacher:</strong> {f.comment}
          </p>
        ))}
      {round.answer && (
        <div className="wb-answer">
          {round.answer.model_answer && (
            <p>
              <strong>Model answer:</strong> {round.answer.model_answer}
            </p>
          )}
          {round.answer.explanation && (
            <p>
              <strong>Explanation:</strong> {round.answer.explanation}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

// Multiple choice: one tile per option. The choice is saved as a draft (so
// a live teacher sees it) and sent with Show my answer. After the reveal the
// pupil sees whether they were right and the teacher's explanation for the
// option they picked.
function ChoiceBoard({
  client,
  token,
  round,
  refresh,
  followup = false,
}: BoardProps) {
  const options = round.question?.options ?? [];
  const [choice, setChoice] = useState<number | null>(
    round.response?.choice ?? null,
  );
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const submitted = round.response?.status === 'submitted';
  const locked = round.status === 'locked';
  const editable = !submitted && !locked && round.status === 'open';
  const answer = round.answer;
  const correct = new Set(answer?.correct_options ?? []);

  async function pick(i: number) {
    if (!editable) return;
    setChoice(i);
    setMessage('');
    try {
      await wb(client, 'save', { token, round_id: round.id, choice: i });
    } catch (e) {
      const m = e instanceof Error ? e.message : '';
      if (/moved on|locked|submitted|ended/.test(m)) void refresh();
    }
  }
  async function submit() {
    if (choice == null) return setMessage('Choose one of the answers.');
    setSending(true);
    setMessage('');
    try {
      await wb(client, 'submit', { token, round_id: round.id, choice });
      await refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Not sent. Try again.');
      void refresh();
    } finally {
      setSending(false);
    }
  }
  return (
    <section
      className={'wb-board-card' + (followup ? ' followup' : '')}
      aria-label={followup ? 'Follow-up question' : 'Whiteboard'}
    >
      {followup && <FollowupTag round={round} />}
      <h1 className="wb-question">
        <QuestionText text={round.question?.text ?? ''} />
      </h1>
      <div
        className={'wb-choices' + (locked ? ' locked' : '')}
        role="radiogroup"
        aria-label="Answer options"
      >
        {options.map((o, i) => {
          const mark = answer
            ? correct.has(i)
              ? ' correct'
              : choice === i
                ? ' wrong'
                : ''
            : '';
          return (
            <button
              key={i}
              role="radio"
              aria-checked={choice === i}
              className={'wb-choice' + (choice === i ? ' on' : '') + mark}
              disabled={!editable}
              onClick={() => void pick(i)}
            >
              <b>{LETTERS[i]}</b>
              <span>{o}</span>
            </button>
          );
        })}
      </div>
      {locked && !submitted && (
        <p className="wb-lock inline">
          <Lock size={16} /> Boards are locked
        </p>
      )}
      <div className="wb-board-tools">
        {!submitted && (
          <button
            className="wb-btn primary big"
            disabled={!editable || sending || choice == null}
            onClick={() => void submit()}
          >
            {sending ? 'Sending…' : 'Show my answer'}
          </button>
        )}
      </div>
      {message && (
        <p className="wb-error" role="alert">
          {message}
        </p>
      )}
      {submitted && !answer && (
        <p className="wb-submitted" role="status">
          <CheckCircle2 size={18} /> Your answer has been submitted. Wait for
          your teacher&apos;s instructions.
        </p>
      )}
      {round.feedback
        .filter((f) => f.comment)
        .map((f) => (
          <p key={f.attempt} className="wb-feedback">
            <strong>Feedback from your teacher:</strong> {f.comment}
          </p>
        ))}
      {answer && (
        <div className="wb-answer">
          {answer.choice_correct != null && (
            <p
              className={
                'wb-verdict ' + (answer.choice_correct ? 'right' : 'wrong')
              }
            >
              {answer.choice_correct ? (
                <>
                  <CheckCircle2 size={18} /> Correct
                </>
              ) : (
                <>
                  <XCircle size={18} /> Not quite.{' '}
                  {correct.size > 0 &&
                    'The correct answer is ' +
                      [...correct].map((i) => LETTERS[i]).join(' and ') +
                      '.'}
                </>
              )}
            </p>
          )}
          {answer.choice_feedback && (
            <p>
              <strong>About your choice:</strong> {answer.choice_feedback}
            </p>
          )}
          {answer.model_answer && (
            <p>
              <strong>Model answer:</strong> {answer.model_answer}
            </p>
          )}
          {answer.explanation && (
            <p>
              <strong>Explanation:</strong> {answer.explanation}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function FollowupTag({ round }: { round: PupilRound }) {
  return round.question?.origin === 'extension' ? (
    <div className="wb-tag extension">
      Extension challenge: you finished in time!
    </div>
  ) : (
    <div className="wb-tag">Your teacher asked you</div>
  );
}
