import { onBackdrop } from '../shared/backdrop';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  AlarmClock,
  Trophy,
  Copy,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  MessageCircleQuestion,
  MonitorUp,
  PenLine,
  Minus,
  MoreHorizontal,
  Plus,
  Power,
  QrCode as QrIcon,
  RotateCcw,
  Settings2,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ASSESSMENT_LABEL,
  Assessment,
  DraftQuestion,
  OptionKey,
  Participant,
  QuestionType,
  REVEAL_LABEL,
  RevealPolicy,
  TeacherResponse,
  TeacherRound,
  TeacherState,
  VISIBILITY_LABEL,
  Visibility,
  formatCode,
  joinLink,
  useLiveState,
  wb,
} from './api';
import {
  Logo,
  QrCode,
  QuestionText,
  ThemeButton,
  copyText,
  useWhiteboardTheme,
} from './common';
import { BankPicker } from './BankPicker';
import type { NewQuestion } from './bank';
import { LETTERS } from './Display';
import { ClockTimer } from './Timer';
import './whiteboard.css';

// Generic probing strategies (teacher-authored templates; no AI).
export const PROBES = [
  'Explain why.',
  'Give an example.',
  'Compare these two ideas: what is the difference?',
  'Predict what would happen if…',
  'Justify your answer.',
  'What is missing from your answer?',
  'Improve your explanation using the correct key words.',
  'Apply your answer to a different scenario.',
];

const LAYOUTS = ['auto', '3', '4', '5', '6'] as const;
type Layout = (typeof LAYOUTS)[number];

function latest(responses: TeacherResponse[], pid: string) {
  let best: TeacherResponse | undefined;
  for (const r of responses)
    if (r.participant_id === pid && (!best || r.attempt > best.attempt))
      best = r;
  return best;
}

export default function WhiteboardHost({
  client,
  board,
}: {
  client: SupabaseClient | null;
  /** Shown inside a lesson: the lesson has its own bar, code and projector. */
  board?: string;
}) {
  const { pathname } = useLocation();
  const embedded = !!board;
  const id = board ?? pathname.split('/')[4] ?? '';
  const guestHost = pathname.startsWith('/host/');
  const base = guestHost ? '/host/whiteboard' : '/teacher/whiteboard';
  const navigate = useNavigate();
  const theme = useWhiteboardTheme();
  const [topic, setTopic] = useState<string | null>(null);
  const load = useCallback(
    () => wb<TeacherState>(client, 'teacher_state', { id }),
    [client, id],
  );
  const { data, error, online, realtime, refresh } = useLiveState(
    client,
    load,
    { ms: 2000, topic },
  );
  useEffect(() => {
    if (data?.teacher_topic) setTopic(data.teacher_topic);
  }, [data?.teacher_topic]);
  const [selected, setSelected] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [layout, setLayout] = useState<Layout>(
    () => (localStorage.getItem('itcraft.wb.layout') as Layout) || 'auto',
  );
  // Three or four columns leave room for longer answers on each board.
  const compact = layout !== '3' && layout !== '4';
  const [dialog, setDialog] = useState<
    '' | 'qr' | 'settings' | 'questions' | 'extension' | 'followup' | 'class'
  >('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');

  const act = useCallback(
    async (action: string, payload: object = {}, done = '') => {
      setBusy(action);
      try {
        const r = await wb(client, action, { id, ...payload });
        setNotice(done);
        await refresh();
        return r;
      } catch (e) {
        setNotice(e instanceof Error ? e.message : 'That did not work.');
        return undefined;
      } finally {
        setBusy('');
      }
    },
    [client, id, refresh],
  );

  if (!data)
    return (
      <div className="wb-app wb-host" data-theme={theme.value}>
        <main className="wb-join">
          <p role="status">{error || 'Loading the whiteboard…'}</p>
          {error && (
            <Link to={guestHost ? '/whiteboard' : base}>
              Back to My whiteboards
            </Link>
          )}
        </main>
      </div>
    );

  const { session, round, participants, followups } = data;
  const ended = session.status === 'ended';
  const active = participants.filter((p) => p.status === 'active');
  const pending = participants.filter((p) => p.status === 'pending');
  const responses = round?.responses ?? [];
  const latestBy = new Map(active.map((p) => [p.id, latest(responses, p.id)]));
  const submitted = active.filter(
    (p) => latestBy.get(p.id)?.status === 'submitted',
  ).length;
  const writing = active.filter((p) => latestBy.get(p.id)?.writing).length;
  const connected = active.filter((p) => p.connected).length;
  const assessed = active.filter((p) => {
    const a = latestBy.get(p.id)?.assessment;
    return a && a !== 'not_assessed';
  }).length;
  const projected = new Set(session.projection.response_ids ?? []);
  // Pupils who finished before the timer ran out (or at all, with no timer).
  const timerEnd = round?.timer ? Date.parse(round.timer.ends_at) : null;
  const finishedInTime = active.filter((p) => {
    const r = latestBy.get(p.id);
    return (
      r?.status === 'submitted' &&
      (timerEnd == null ||
        (!!r.submitted_at && Date.parse(r.submitted_at) <= timerEnd))
    );
  });
  const followupFor = (pid: string) =>
    followups.filter((f) => f.recipients.includes(pid));
  const person = participants.find((p) => p.id === selected) ?? null;
  const cols =
    layout === 'auto'
      ? `repeat(auto-fill, minmax(190px, 1fr))`
      : `repeat(${layout}, minmax(0, 1fr))`;
  const hasKey =
    !!round?.question &&
    !!(
      round.question.model_answer ||
      round.question.explanation ||
      round.question.option_keys?.some((k) => k.correct || k.feedback)
    );
  const mcq =
    round?.question?.type === 'multiple_choice' ? round.question : null;

  function toggleCheck(pid: string) {
    const next = new Set(checked);
    if (next.has(pid)) next.delete(pid);
    else next.add(pid);
    setChecked(next);
  }
  function toggleProjected(responseId: string) {
    const ids = [...projected];
    const next = projected.has(responseId)
      ? ids.filter((x) => x !== responseId)
      : [...ids, responseId];
    void act(
      'project',
      {
        response_ids: next,
        show_answer: !!session.projection.show_answer,
        show_names: !!session.projection.show_names,
        share: !!session.projection.share,
      },
      next.length < ids.length
        ? 'Taken off the class screen.'
        : session.projection.share || embedded
          ? 'Added to the class screen.'
          : 'Added to the class screen. Select Show to class so pupils can see it.',
    );
  }

  return (
    <div
      className={'wb-app wb-host' + (embedded ? ' embedded' : '')}
      data-theme={theme.value}
    >
      {!embedded && (
        <header className="wb-topbar">
          <Logo to={guestHost ? '/whiteboard' : base} />
          <div className="wb-title">
            <strong>{session.title}</strong>
            {(session.class_name || session.topic) && (
              <span>
                {[session.class_name, session.topic]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
          </div>
          <div className="wb-code" aria-label="Join code">
            <small>
              {session.join_locked ? 'Joining closed' : 'Join code'}
            </small>
            <strong>{ended ? '—' : formatCode(session.code)}</strong>
          </div>
          {!ended && (
            <div className="wb-top-actions">
              <button className="wb-btn" onClick={() => setDialog('qr')}>
                <QrIcon size={17} /> Invite pupils
              </button>
            </div>
          )}
          {!ended && <ClockTimer timer={round?.timer ?? null} />}
          <div className="wb-top-stats">
            <span
              className={'wb-dot ' + (online ? 'on' : 'off')}
              title={realtime ? 'Live updates on' : 'Updating every 2 seconds'}
            >
              {online ? <Wifi size={14} /> : <WifiOff size={14} />}
              {online ? (realtime ? 'Live' : 'Connected') : 'Reconnecting…'}
            </span>
            <span>
              <strong>{active.length}</strong> pupils ({connected} online)
            </span>
          </div>
          <div className="wb-top-actions">
            <button
              className="wb-btn icon"
              title="Settings"
              aria-label="Session settings"
              onClick={() => setDialog('settings')}
            >
              <Settings2 size={17} />
            </button>
            <ThemeButton {...theme} />
            {!ended ? (
              <button
                className="wb-btn danger"
                onClick={() => {
                  if (
                    confirm(
                      'End this session? Pupils will no longer be able to answer. Responses are kept in your session history.',
                    )
                  )
                    void act('end', {}, 'Session ended.');
                }}
              >
                <Power size={16} /> End session
              </button>
            ) : (
              <button
                className="wb-btn"
                onClick={() =>
                  navigate(guestHost ? '/whiteboard' : base + '/report/' + id)
                }
              >
                {guestHost ? 'Return to Whiteboard' : 'View report'}
              </button>
            )}
          </div>
        </header>
      )}

      {!ended && (
        <nav className="wb-controls" aria-label="Host controls">
          <button
            className="wb-btn primary"
            onClick={() => setDialog('questions')}
          >
            <Plus size={16} /> New question
          </button>
          <button
            className="wb-btn"
            disabled={!!busy}
            onClick={() =>
              act('quick', {}, 'Blank boards sent. Ask your question out loud.')
            }
          >
            <PenLine size={16} /> Quick whiteboard
          </button>
          {round && !round.responses_visible && (
            <button
              className="wb-btn primary"
              disabled={!!busy}
              onClick={() => act('show', {}, '')}
            >
              <Eye size={16} /> Show answers
            </button>
          )}
          {round?.question && hasKey && (
            <button
              className="wb-btn"
              disabled={!!busy || round.answer_revealed}
              onClick={() => act('reveal', {}, 'Model answer sent to pupils.')}
            >
              <Sparkles size={16} />{' '}
              {round.answer_revealed ? 'Answer revealed' : 'Reveal answer'}
            </button>
          )}
          {round && (
            <TimerControls running={!!round.timer} busy={!!busy} act={act} />
          )}
          <button
            className={'wb-btn' + (session.projection.share ? ' on' : '')}
            onClick={() => setDialog('class')}
          >
            <MonitorUp size={16} />{' '}
            {session.projection.share ? 'Showing to class' : 'Show to class'}
          </button>
          {round && (
            <Menu
              label={
                <>
                  <MoreHorizontal size={16} /> More
                </>
              }
            >
              {round.status !== 'locked' ? (
                <button
                  disabled={!!busy}
                  onClick={() => act('lock', {}, 'Boards locked.')}
                >
                  <Lock size={16} /> Lock boards
                </button>
              ) : (
                <button
                  disabled={!!busy}
                  onClick={() => act('unlock', {}, 'Boards unlocked.')}
                >
                  <LockOpen size={16} /> Unlock boards
                </button>
              )}
              <button
                disabled={!!busy}
                onClick={() =>
                  act(
                    'clear',
                    {},
                    'Boards cleared. Earlier answers are kept in the history.',
                  )
                }
              >
                <RotateCcw size={16} /> Clear boards
              </button>
              {round.responses_visible && (
                <button
                  disabled={!!busy}
                  onClick={() =>
                    act('hide', {}, 'Answers hidden from your screen.')
                  }
                >
                  <EyeOff size={16} /> Hide answers from me
                </button>
              )}
              <button
                disabled={!finishedInTime.length}
                title={
                  round.timer
                    ? 'For pupils who submitted before the timer ran out'
                    : 'For pupils who have submitted'
                }
                onClick={() => setDialog('extension')}
              >
                <Trophy size={16} /> Extension for early finishers
                {finishedInTime.length ? ` (${finishedInTime.length})` : ''}
              </button>
            </Menu>
          )}
        </nav>
      )}

      <p className="wb-notice" role="status">
        {notice}
      </p>

      <div className="wb-layout">
        <main className="wb-main">
          <section className="wb-question-area">
            <div>
              <div className="wb-kicker">
                {round
                  ? round.question
                    ? `Question ${round.number}`
                    : `Quick whiteboard · board ${round.number}`
                  : 'No open round'}
                {round?.status === 'locked' && (
                  <span className="wb-chip">Boards locked</span>
                )}
                {round && !round.responses_visible && (
                  <span className="wb-chip">Answers hidden</span>
                )}
                {round?.answer_revealed && (
                  <span className="wb-chip ok">Answer revealed</span>
                )}
              </div>
              <h1>
                {round?.question ? (
                  <QuestionText text={round.question.text} />
                ) : ended ? (
                  'This session has ended.'
                ) : (
                  'Ask your question out loud. Pupils write on blank boards.'
                )}
              </h1>
              {mcq && (
                <ChoiceSummary
                  options={mcq.options}
                  keys={mcq.option_keys}
                  counts={mcq.options.map(
                    (_, i) =>
                      active.filter((p) => {
                        const r = latestBy.get(p.id);
                        return r?.choice === i && r.status === 'submitted';
                      }).length,
                  )}
                  chosen={mcq.options.map(
                    (_, i) =>
                      active.filter((p) => latestBy.get(p.id)?.choice === i)
                        .length,
                  )}
                />
              )}
              {round?.question &&
                (round.question.model_answer || round.question.explanation) && (
                  <details className="wb-key">
                    <summary>
                      Model answer (only you can see this until you reveal it)
                    </summary>
                    {round.question.model_answer && (
                      <p>
                        <strong>Model answer:</strong>{' '}
                        {round.question.model_answer}
                      </p>
                    )}
                    {round.question.explanation && (
                      <p>
                        <strong>Explanation:</strong>{' '}
                        {round.question.explanation}
                      </p>
                    )}
                  </details>
                )}
            </div>
            <dl className="wb-summary">
              <div>
                <dt>Submitted</dt>
                <dd>
                  {submitted}/{active.length}
                </dd>
              </div>
              <div>
                <dt>Writing</dt>
                <dd>{writing}</dd>
              </div>
              <div>
                <dt>Waiting</dt>
                <dd>{active.length - submitted - writing}</dd>
              </div>
              <div>
                <dt>Assessed</dt>
                <dd>{assessed}</dd>
              </div>
            </dl>
          </section>

          {pending.length > 0 && (
            <section className="wb-pending" aria-label="Pupils waiting to join">
              <strong>Waiting to join:</strong>
              {pending.map((p) => (
                <span key={p.id} className="wb-pending-pupil">
                  {p.name}
                  <button
                    className="wb-btn small"
                    onClick={() =>
                      act('participant', {
                        participant_id: p.id,
                        op: 'approve',
                      })
                    }
                  >
                    <UserCheck size={14} /> Let in
                  </button>
                  <button
                    className="wb-btn small"
                    onClick={() =>
                      act('participant', { participant_id: p.id, op: 'remove' })
                    }
                  >
                    <UserX size={14} /> Remove
                  </button>
                </span>
              ))}
              <button
                className="wb-btn small"
                onClick={() =>
                  pending.forEach(
                    (p) =>
                      void act('participant', {
                        participant_id: p.id,
                        op: 'approve',
                      }),
                  )
                }
              >
                Let everyone in
              </button>
            </section>
          )}

          <div className="wb-grid-tools">
            <label>
              Layout{' '}
              <select
                value={layout}
                onChange={(e) => {
                  setLayout(e.target.value as Layout);
                  localStorage.setItem('itcraft.wb.layout', e.target.value);
                }}
              >
                {LAYOUTS.map((l) => (
                  <option key={l} value={l}>
                    {l === 'auto' ? 'Automatic' : l + ' columns'}
                  </option>
                ))}
              </select>
            </label>
            {checked.size > 0 && (
              <>
                <span>{checked.size} selected</span>
                {!ended && (
                  <button
                    className="wb-btn small primary"
                    onClick={() => setDialog('followup')}
                  >
                    <MessageCircleQuestion size={14} /> Ask a follow-up
                  </button>
                )}
                <button
                  className="wb-btn small"
                  onClick={() => setChecked(new Set())}
                >
                  Clear selection
                </button>
              </>
            )}
          </div>

          {active.length === 0 ? (
            <section className="wb-empty">
              <h2>Waiting for pupils</h2>
              <p>
                Select <strong>Invite pupils</strong> to show the QR code, or
                ask them to open Whiteboards on ITCraft Lab and enter{' '}
                <strong>{formatCode(session.code)}</strong>.
              </p>
            </section>
          ) : (
            <div
              className={'wb-grid' + (compact ? ' compact' : '')}
              style={{ gridTemplateColumns: cols }}
            >
              {active.map((p) => (
                <Frame
                  key={p.id}
                  p={p}
                  r={latestBy.get(p.id)}
                  round={round}
                  options={mcq?.options ?? null}
                  selected={selected === p.id}
                  checked={checked.has(p.id)}
                  followups={followupFor(p.id)}
                  projected={
                    !!latestBy.get(p.id) &&
                    projected.has(latestBy.get(p.id)!.id)
                  }
                  onSelect={() => {
                    setNotice('');
                    setSelected(p.id);
                  }}
                  onCheck={() => toggleCheck(p.id)}
                />
              ))}
            </div>
          )}

          {followups.length > 0 && (
            <section className="wb-followups">
              <h2>Open follow-ups and extension challenges</h2>
              {followups.map((f) => (
                <FollowupCard
                  key={f.id}
                  f={f}
                  participants={participants}
                  close={() => act('close_followup', { round_id: f.id })}
                />
              ))}
            </section>
          )}
        </main>
      </div>

      {person && (
        <Overlay
          close={() => setSelected(null)}
          label={person.name + "'s whiteboard"}
          size="full"
        >
          <PupilScreen
            key={person.id + (round?.id ?? '')}
            person={person}
            round={round}
            responses={responses.filter((r) => r.participant_id === person.id)}
            followups={followupFor(person.id)}
            projected={projected}
            act={act}
            notice={notice}
            toggleProjected={toggleProjected}
            step={(by) => {
              setNotice('');
              const at = active.findIndex((p) => p.id === person.id);
              setSelected(active[(at + by + active.length) % active.length].id);
            }}
            place={[
              active.findIndex((p) => p.id === person.id) + 1,
              active.length,
            ]}
            close={() => setSelected(null)}
            ended={ended}
          />
        </Overlay>
      )}
      {dialog === 'followup' && (
        <Overlay close={() => setDialog('')} label="Follow-up">
          <FollowupComposer
            to={`${checked.size} selected pupil${checked.size === 1 ? '' : 's'}`}
            send={async (text) => {
              const ok = await act(
                'followup',
                { participant_ids: [...checked], text },
                `Follow-up sent to ${checked.size} pupil${checked.size === 1 ? '' : 's'}.`,
              );
              if (ok) {
                setChecked(new Set());
                setDialog('');
              }
              return !!ok;
            }}
          />
        </Overlay>
      )}
      {dialog === 'class' && (
        <Overlay close={() => setDialog('')} label="Show to class">
          <ShowToClass
            session={session}
            act={act}
            open={
              embedded
                ? undefined
                : () =>
                    window.open(
                      '#' + base + '/project/' + id,
                      'wb-projector',
                      'popup,width=1280,height=760',
                    )
            }
          />
        </Overlay>
      )}
      {dialog === 'qr' && (
        <Overlay close={() => setDialog('')} label="Join instructions">
          <div className="wb-join-instructions">
            <h2>Invite pupils</h2>
            <ol>
              <li>
                Open <strong>ITCraft Lab</strong> and choose{' '}
                <strong>Whiteboards</strong>.
              </li>
              <li>
                Select <strong>Join whiteboard</strong>.
              </li>
              <li>Enter the code and your name.</li>
            </ol>
            <div className="wb-big-code">{formatCode(session.code)}</div>
            <QrCode text={joinLink(session.code)} size={260} />
            <p className="wb-link-text">{joinLink(session.code)}</p>
            <div className="wb-row">
              <CopyButton label="Copy code" text={session.code} />
              <CopyButton label="Copy link" text={joinLink(session.code)} />
            </div>
          </div>
        </Overlay>
      )}
      {dialog === 'settings' && (
        <Overlay close={() => setDialog('')} label="Session settings">
          <SettingsForm session={data.session} act={act} ended={ended} />
        </Overlay>
      )}
      {dialog === 'extension' && (
        <Overlay close={() => setDialog('')} label="Extension challenge">
          <ExtensionComposer
            names={finishedInTime.map((p) => p.name)}
            timed={!!round?.timer}
            send={async (text) => {
              const ok = await act(
                'extension',
                { text },
                'Extension challenge sent to pupils who finished in time.',
              );
              if (ok) setDialog('');
              return !!ok;
            }}
          />
        </Overlay>
      )}
      {dialog === 'questions' && (
        <Overlay close={() => setDialog('')} label="Questions" size="wide">
          <QuestionEditor
            client={guestHost ? null : client}
            questions={data.questions}
            act={act}
            published={() => setDialog('')}
          />
        </Overlay>
      )}
    </div>
  );
}

function CopyButton({ label, text }: { label: string; text: string }) {
  const [status, setStatus] = useState(label);
  return (
    <button
      className="wb-btn"
      onClick={async () =>
        setStatus((await copyText(text)) ? 'Copied' : 'Copy failed')
      }
    >
      <Copy size={16} /> <span role="status">{status}</span>
    </button>
  );
}

const STATUS_TEXT = (
  r: TeacherResponse | undefined,
  round: TeacherRound | null,
) =>
  !r || (!r.length && r.status === 'draft')
    ? round?.status === 'locked'
      ? 'No answer'
      : 'Waiting'
    : r.status === 'submitted'
      ? r.attempt > 1
        ? 'Revised'
        : 'Submitted'
      : r.attempt > 1
        ? 'Revising'
        : r.writing
          ? 'Writing'
          : 'Started';

function Frame({
  p,
  r,
  round,
  options,
  selected,
  checked,
  followups,
  projected,
  onSelect,
  onCheck,
}: {
  p: Participant;
  r: TeacherResponse | undefined;
  round: TeacherRound | null;
  options: string[] | null;
  selected: boolean;
  checked: boolean;
  followups: TeacherRound[];
  projected: boolean;
  onSelect: () => void;
  onCheck: () => void;
}) {
  const status = STATUS_TEXT(r, round);
  const assessed = r && r.assessment !== 'not_assessed' ? r.assessment : '';
  return (
    <article
      className={
        'wb-frame' +
        (selected ? ' selected' : '') +
        (r?.status === 'submitted' ? ' submitted' : '') +
        (assessed ? ' assessed-' + assessed : '')
      }
    >
      <header>
        <input
          type="checkbox"
          checked={checked}
          onChange={onCheck}
          aria-label={'Select ' + p.name}
        />
        <span
          className={'wb-presence ' + (p.connected ? 'on' : 'off')}
          title={p.connected ? 'Connected' : 'Disconnected'}
          aria-label={p.connected ? 'Connected' : 'Disconnected'}
        />
        <strong>{p.name}</strong>
        <span className={'wb-state ' + status.toLowerCase()}>{status}</span>
      </header>
      <button
        className="wb-frame-body"
        onClick={onSelect}
        aria-label={'Open ' + p.name + "'s whiteboard"}
      >
        {options && r?.choice != null ? (
          <span className="wb-frame-choice">
            <b>{LETTERS[r.choice]}</b> {options[r.choice]}
          </span>
        ) : r?.content != null && r.content !== '' ? (
          <span className="wb-frame-text">{r.content}</span>
        ) : r && r.status === 'submitted' && r.content == null ? (
          <span className="wb-hidden-text">Hidden until you show answers</span>
        ) : r && r.length > 0 && r.content == null ? (
          <span className="wb-hidden-text">
            Writing… (you see answers when submitted)
          </span>
        ) : (
          <span className="wb-blank" />
        )}
      </button>
      <footer>
        {r?.auto_correct != null && (
          <span
            className={'wb-chip ' + (r.auto_correct ? 'correct' : 'incorrect')}
            title="Marked automatically from the correct options"
          >
            {r.auto_correct ? 'Correct (auto)' : 'Incorrect (auto)'}
          </span>
        )}
        {assessed && (
          <span className={'wb-chip ' + assessed}>
            {ASSESSMENT_LABEL[assessed as Assessment]}
          </span>
        )}
        {r?.comment && <span className="wb-chip">Feedback sent</span>}
        {followups.some((f) => f.question?.origin !== 'extension') && (
          <span className="wb-chip followup">Follow-up</span>
        )}
        {followups.some((f) => f.question?.origin === 'extension') && (
          <span className="wb-chip ok">Extension</span>
        )}
        {projected && <span className="wb-chip">On class screen</span>}
      </footer>
    </article>
  );
}

const SIZES = [18, 22, 26, 32, 40, 48];
const SIZE_KEY = 'itcraft.wb.answersize';

/** One pupil's board at full size, laid out like the pupil's own screen, with
 *  the teacher's marking tools beside it. It keeps up with live writing. */
function PupilScreen({
  person,
  round,
  responses,
  followups,
  projected,
  act,
  notice,
  toggleProjected,
  step,
  place,
  close,
  ended,
}: {
  person: Participant;
  round: TeacherRound | null;
  responses: TeacherResponse[];
  followups: TeacherRound[];
  projected: Set<string>;
  act: (a: string, p?: object, done?: string) => Promise<unknown>;
  notice: string;
  toggleProjected: (id: string) => void;
  step: (by: number) => void;
  /** Which pupil this is, and out of how many. */
  place: [number, number];
  close: () => void;
  ended: boolean;
}) {
  const sorted = [...responses].sort((a, b) => a.attempt - b.attempt);
  const current = sorted[sorted.length - 1];
  const [comment, setComment] = useState(current?.comment ?? '');
  const [note, setNote] = useState('');
  const [name, setName] = useState(person.name);
  const [asking, setAsking] = useState(false);
  const [size, setSize] = useState(
    () => Number(localStorage.getItem(SIZE_KEY)) || 2,
  );
  function resize(by: number) {
    const next = Math.min(SIZES.length - 1, Math.max(1, size + by));
    setSize(next);
    localStorage.setItem(SIZE_KEY, String(next));
  }
  const question = round?.question;
  const mcq = question?.type === 'multiple_choice' ? question : null;
  const right = mcq?.option_keys.some((k) => k.correct);
  return (
    <div className="wb-screen">
      <header>
        <h2>{person.name}</h2>
        <span className={'wb-presence ' + (person.connected ? 'on' : 'off')} />
        <small>
          {person.connected ? 'Connected' : 'Disconnected'}
          {person.signed_in ? ' · signed in' : ''}
        </small>
        {place[1] > 1 && (
          <span className="wb-size">
            <button
              className="wb-btn icon small"
              aria-label="Previous pupil"
              onClick={() => step(-1)}
            >
              <ChevronLeft size={16} />
            </button>
            <small>
              {place[0]} of {place[1]}
            </small>
            <button
              className="wb-btn icon small"
              aria-label="Next pupil"
              onClick={() => step(1)}
            >
              <ChevronRight size={16} />
            </button>
          </span>
        )}
        <span className="wb-size">
          <button
            className="wb-btn icon small"
            aria-label="Smaller text"
            disabled={size <= 1}
            onClick={() => resize(-1)}
          >
            <Minus size={16} />
          </button>
          <button
            className="wb-btn icon small"
            aria-label="Larger text"
            disabled={size >= SIZES.length - 1}
            onClick={() => resize(1)}
          >
            <Plus size={16} />
          </button>
        </span>
      </header>
      <section className="wb-screen-board" aria-label="Board">
        <h1 className="wb-question">
          <QuestionText
            text={question?.text ?? 'Quick whiteboard (spoken question)'}
          />
        </h1>
        {sorted.length === 0 && !mcq && (
          <div
            className="wb-screen-answer empty"
            style={{ fontSize: SIZES[size] }}
          >
            No answer yet.
          </div>
        )}
        {[...sorted].reverse().map((r) => (
          <div key={r.id} className="wb-attempt">
            <div className="wb-kicker">
              {r.attempt === 1
                ? sorted.length > 1
                  ? 'Original answer'
                  : 'Answer'
                : 'Revised answer ' + (r.attempt - 1)}{' '}
              · {r.status === 'submitted' ? 'submitted' : 'not submitted yet'}
              {r.auto_correct != null &&
                (r.auto_correct ? ' · correct (auto)' : ' · incorrect (auto)')}
            </div>
            {(!mcq || r.content == null) && (
              <div
                className={
                  'wb-screen-answer' +
                  (r.content ? '' : ' empty') +
                  (r === current ? '' : ' older')
                }
                style={{ fontSize: SIZES[r === current ? size : size - 1] }}
              >
                {r.content ||
                  (r.content === ''
                    ? 'The board is blank.'
                    : r.status === 'submitted'
                      ? 'Hidden until you show answers.'
                      : 'Not visible until submitted.')}
              </div>
            )}
            {mcq && r.content != null && r !== current && r.choice != null && (
              <p>
                {LETTERS[r.choice]}. {mcq.options[r.choice]}
              </p>
            )}
            {r.revision_note && (
              <p className="wb-muted">You asked: {r.revision_note}</p>
            )}
          </div>
        ))}
        {mcq && (
          <>
            {!current && <p className="wb-muted">No answer yet.</p>}
            <ol className="wb-choices">
              {mcq.options.map((o, i) => {
                const chosen = current?.choice === i;
                const correct = !!mcq.option_keys[i]?.correct;
                const marked = right && current?.status === 'submitted';
                return (
                  <li
                    key={i}
                    className={
                      'wb-choice' +
                      (chosen ? ' on' : '') +
                      (marked && chosen
                        ? correct
                          ? ' correct'
                          : ' wrong'
                        : '')
                    }
                  >
                    <b>{LETTERS[i]}</b>
                    <span>{o}</span>
                    {chosen && <span className="wb-chip">Chosen</span>}
                    {correct && (
                      <span className="wb-chip correct">Correct</span>
                    )}
                  </li>
                );
              })}
            </ol>
          </>
        )}
        {followups.map((f) => {
          const fr = f.responses
            .filter((x) => x.participant_id === person.id)
            .sort((a, b) => b.attempt - a.attempt)[0];
          return (
            <div key={f.id} className="wb-attempt followup">
              <div className="wb-kicker">Follow-up: {f.question?.text}</div>
              <div className="wb-screen-answer older">
                {fr?.content ?? (fr ? 'Writing…' : 'No answer yet.')}
              </div>
            </div>
          );
        })}
      </section>
      <section className="wb-screen-tools" aria-label="Your tools">
        {!ended && current?.status !== 'submitted' && (
          <p className="wb-muted">
            You can assess and give feedback once {person.name} submits an
            answer.
          </p>
        )}
        {current && current.status === 'submitted' && !ended && (
          <>
            <div
              className="wb-assess"
              role="group"
              aria-label="Your assessment"
            >
              {(
                [
                  'correct',
                  'partial',
                  'incorrect',
                  'probe',
                  'not_assessed',
                ] as Assessment[]
              ).map((a) => (
                <button
                  key={a}
                  className={
                    'wb-btn small' +
                    (current.assessment === a ? ' on ' + a : '')
                  }
                  aria-pressed={current.assessment === a}
                  onClick={() =>
                    act('feedback', { response_id: current.id, assessment: a })
                  }
                >
                  {ASSESSMENT_LABEL[a]}
                </button>
              ))}
            </div>
            <small className="wb-muted">
              Your assessment is private. Pupils never see it.
            </small>
            <label className="wb-field">
              Private feedback to {person.name}
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={2}
                maxLength={1000}
              />
            </label>
            <button
              className="wb-btn small primary"
              disabled={!comment.trim()}
              onClick={() =>
                act(
                  'feedback',
                  { response_id: current.id, comment },
                  'Feedback sent privately.',
                )
              }
            >
              Send feedback
            </button>
            <label className="wb-field">
              Request a revision
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={1000}
                placeholder="e.g. Explain which networks a router connects."
              />
            </label>
            <button
              className="wb-btn small"
              disabled={round?.status === 'closed'}
              onClick={async () => {
                await act(
                  'request_revision',
                  { response_id: current.id, note },
                  'Revision requested. The original answer is kept.',
                );
                setNote('');
              }}
            >
              Ask to improve answer
            </button>
          </>
        )}
        {current && current.content != null && !ended && (
          <button
            className="wb-btn small"
            onClick={() => toggleProjected(current.id)}
          >
            <MonitorUp size={14} />{' '}
            {projected.has(current.id)
              ? 'Take off class screen'
              : 'Add to class screen'}
          </button>
        )}
        {!ended &&
          (asking ? (
            <FollowupComposer
              to={person.name}
              send={async (text) => {
                const ok = await act(
                  'followup',
                  { participant_ids: [person.id], text },
                  `Follow-up sent to ${person.name}.`,
                );
                if (ok) setAsking(false);
                return !!ok;
              }}
            />
          ) : (
            <button className="wb-btn small" onClick={() => setAsking(true)}>
              <MessageCircleQuestion size={14} /> Ask a follow-up
            </button>
          ))}
        {!ended && (
          <details className="wb-manage">
            <summary>Rename or remove</summary>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={24}
              aria-label="Display name"
            />
            <button
              className="wb-btn small"
              onClick={() =>
                act(
                  'participant',
                  { participant_id: person.id, op: 'rename', name },
                  'Renamed.',
                )
              }
            >
              Rename
            </button>
            <button
              className="wb-btn small danger"
              onClick={() =>
                confirm(`Remove ${person.name} from this session?`) &&
                act(
                  'participant',
                  { participant_id: person.id, op: 'remove' },
                  'Pupil removed.',
                ).then(close)
              }
            >
              Remove from session
            </button>
          </details>
        )}
        {notice && <p className="wb-muted">{notice}</p>}
      </section>
    </div>
  );
}

function FollowupComposer({
  to,
  send,
}: {
  /** Who gets it, such as a name or "3 selected pupils". */
  to: string;
  send: (text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState('');
  return (
    <section className="wb-composer">
      <h3>Follow-up for {to}</h3>
      <p className="wb-muted">Nobody else sees this question.</p>
      <div className="wb-probes">
        {PROBES.map((p) => (
          <button
            key={p}
            className="wb-btn small"
            onClick={() => setText(text ? text + ' ' + p : p)}
          >
            {p}
          </button>
        ))}
      </div>
      <textarea
        id="wb-followup"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        maxLength={2000}
        autoFocus
        placeholder="Type or choose a probing question"
      />
      <button
        className="wb-btn primary small"
        disabled={!text.trim()}
        onClick={async () => {
          if (await send(text.trim())) setText('');
        }}
      >
        Send follow-up
      </button>
    </section>
  );
}

/** A button that opens a short list of actions. */
function Menu({
  label,
  children,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) =>
      !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  return (
    <div
      ref={box}
      className="wb-menu"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        setOpen(false);
        box.current?.querySelector('button')?.focus();
      }}
    >
      <button
        className={'wb-btn' + (open ? ' on' : '')}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {label} <ChevronDown size={14} />
      </button>
      {open && (
        <div className="wb-menu-list" onClick={() => setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}

const TIMER_PRESETS = [30, 60, 120, 180, 300, 600];

function TimerControls({
  running,
  busy,
  act,
}: {
  running: boolean;
  busy: boolean;
  act: (a: string, p?: object, done?: string) => Promise<unknown>;
}) {
  if (running)
    return (
      <span className="wb-timer-controls" role="group" aria-label="Timer">
        <AlarmClock size={16} aria-hidden />
        <button
          className="wb-btn small"
          disabled={busy}
          onClick={() => act('timer', { op: 'add', seconds: 30 })}
        >
          +30s
        </button>
        <button
          className="wb-btn small"
          disabled={busy}
          onClick={() => act('timer', { op: 'add', seconds: 60 })}
        >
          +1 min
        </button>
        <button
          className="wb-btn small"
          disabled={busy}
          onClick={() => act('timer', { op: 'stop' }, 'Timer stopped.')}
        >
          Stop timer
        </button>
      </span>
    );
  return (
    <Menu
      label={
        <>
          <AlarmClock size={16} /> Timer
        </>
      }
    >
      {TIMER_PRESETS.map((t) => (
        <button
          key={t}
          disabled={busy}
          onClick={() =>
            act(
              'timer',
              { op: 'start', seconds: t },
              'Timer started on every screen.',
            )
          }
        >
          {t < 60
            ? t + ' seconds'
            : t === 60
              ? '1 minute'
              : t / 60 + ' minutes'}
        </button>
      ))}
    </Menu>
  );
}

const EXTENSIONS = [
  'Explain your answer to someone who has never studied this topic.',
  'Give a real-world example and explain how it works.',
  'What would happen if one part of this was removed or failed?',
  'Compare this with a similar idea. What is the key difference?',
  'Write an exam-style question on this topic, with a mark scheme.',
];

function ExtensionComposer({
  names,
  timed,
  send,
}: {
  names: string[];
  timed: boolean;
  send: (text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState('');
  return (
    <section className="wb-composer wb-extension">
      <h2>
        <Trophy size={20} /> Extension challenge
      </h2>
      <p className="wb-muted">
        Goes to the {names.length} pupil{names.length === 1 ? '' : 's'} who{' '}
        {timed ? 'finished before the timer ran out' : 'have submitted'}:{' '}
        {names.join(', ')}. It appears next to their answer.
      </p>
      <div className="wb-probes">
        {EXTENSIONS.map((p) => (
          <button key={p} className="wb-btn small" onClick={() => setText(p)}>
            {p}
          </button>
        ))}
      </div>
      <textarea
        aria-label="Extension challenge question"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        maxLength={2000}
        autoFocus
        placeholder="Type a harder question, or choose one above"
      />
      <button
        className="wb-btn primary"
        disabled={!text.trim()}
        onClick={async () => {
          if (await send(text.trim())) setText('');
        }}
      >
        Send extension challenge
      </button>
    </section>
  );
}

function FollowupCard({
  f,
  participants,
  close,
}: {
  f: TeacherRound;
  participants: Participant[];
  close: () => void;
}) {
  const name = (pid: string) =>
    participants.find((p) => p.id === pid)?.name ?? 'Removed pupil';
  return (
    <article className="wb-followup-card">
      <header>
        {f.question?.origin === 'extension' && (
          <span className="wb-chip ok">Extension challenge</span>
        )}
        <strong>{f.question?.text}</strong>
        <button className="wb-btn small" onClick={close}>
          Close
        </button>
      </header>
      <ul>
        {f.recipients.map((pid) => {
          const r = latest(f.responses, pid);
          return (
            <li key={pid}>
              <strong>{name(pid)}:</strong>{' '}
              {r?.status === 'submitted' ? (
                r.content
              ) : r?.content ? (
                <em>{r.content}</em>
              ) : (
                <span className="wb-muted">no answer yet</span>
              )}
            </li>
          );
        })}
      </ul>
    </article>
  );
}

function ShowToClass({
  session,
  act,
  open,
}: {
  session: TeacherState['session'];
  act: (a: string, p?: object, done?: string) => Promise<unknown>;
  /** Opens the class screen window. A lesson has its own projector instead. */
  open?: () => void;
}) {
  const now = session.projection;
  const ids = now.response_ids ?? [];
  const set = (patch: object, done = '') =>
    act(
      'project',
      {
        response_ids: ids,
        show_answer: !!now.show_answer,
        show_names: !!now.show_names,
        share: !!now.share,
        ...patch,
      },
      done,
    );
  return (
    <div className="wb-class">
      <h2>Show to class</h2>
      <p className="wb-muted">
        Pupils see the question, the timer and the answers you choose to show.
        They never see your buttons, feedback or marks.
      </p>
      <section>
        <div>
          <h3>On every pupil&apos;s screen</h3>
          <p className="wb-muted">Appears on their own device straight away.</p>
        </div>
        <button
          className={'wb-btn' + (now.share ? ' on' : ' primary')}
          onClick={() =>
            set(
              { share: !now.share },
              now.share
                ? 'Pupils no longer see your class screen.'
                : 'Your class screen is now on every pupil’s device.',
            )
          }
        >
          {now.share ? 'Stop showing' : 'Show on pupils’ screens'}
        </button>
      </section>
      {open && (
        <section>
          <div>
            <h3>On the classroom projector</h3>
            <p className="wb-muted">
              Opens a new window. Move it to the projector and make it full
              screen.
            </p>
          </div>
          <button className="wb-btn" onClick={open}>
            Open class screen
          </button>
        </section>
      )}
      <h3>What the class sees</h3>
      <p className="wb-muted">
        {ids.length
          ? `The question and ${ids.length} pupil answer${ids.length === 1 ? '' : 's'}.`
          : 'The question only. To add an answer, open a pupil’s board and select Add to class screen.'}
      </p>
      <label>
        <input
          type="checkbox"
          checked={!!now.show_answer}
          onChange={(e) => set({ show_answer: e.target.checked })}
        />{' '}
        Include the model answer once revealed
      </label>
      <label>
        <input
          type="checkbox"
          checked={!!now.show_names}
          onChange={(e) => set({ show_names: e.target.checked })}
        />{' '}
        Show pupils&apos; names on answers
      </label>
      {ids.length > 0 && (
        <button
          className="wb-btn small"
          onClick={() => set({ response_ids: [] })}
        >
          Remove all answers
        </button>
      )}
    </div>
  );
}

function SettingsForm({
  session,
  act,
  ended,
}: {
  session: TeacherState['session'];
  act: (a: string, p?: object, done?: string) => Promise<unknown>;
  ended: boolean;
}) {
  return (
    <div className="wb-settings">
      <h2>Session settings</h2>
      <label className="wb-field">
        What you see
        <select
          disabled={ended}
          value={session.visibility}
          onChange={(e) =>
            act(
              'update_session',
              { visibility: e.target.value as Visibility },
              'Saved. Applies from the next board.',
            )
          }
        >
          {(Object.keys(VISIBILITY_LABEL) as Visibility[]).map((v) => (
            <option key={v} value={v}>
              {VISIBILITY_LABEL[v]}
            </option>
          ))}
        </select>
      </label>
      <small className="wb-muted">
        Pupils are told when their board is visible as they type.
      </small>
      <label className="wb-field">
        Reveal model answers
        <select
          disabled={ended}
          value={session.reveal_policy}
          onChange={(e) =>
            act(
              'update_session',
              { reveal_policy: e.target.value as RevealPolicy },
              'Saved.',
            )
          }
        >
          {(Object.keys(REVEAL_LABEL) as RevealPolicy[]).map((v) => (
            <option key={v} value={v}>
              {REVEAL_LABEL[v]}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          disabled={ended}
          checked={session.join_locked}
          onChange={(e) =>
            act('update_session', { join_locked: e.target.checked }, 'Saved.')
          }
        />{' '}
        Stop new pupils joining
      </label>
      <label>
        <input
          type="checkbox"
          disabled={ended}
          checked={session.approval_required}
          onChange={(e) =>
            act(
              'update_session',
              { approval_required: e.target.checked },
              'Saved.',
            )
          }
        />{' '}
        Let pupils in one by one
      </label>
      <label className="wb-field">
        Participant limit
        <input
          type="number"
          min={1}
          max={100}
          disabled={ended}
          defaultValue={session.participant_limit}
          onBlur={(e) =>
            act(
              'update_session',
              { participant_limit: Number(e.target.value) },
              'Saved.',
            )
          }
        />
      </label>
      <p className="wb-muted">
        The code works until you end the session or until{' '}
        {new Date(session.expires_at).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}
        . Responses are kept for {session.retention_days} days, then deleted.
      </p>
    </div>
  );
}

// Teacher-only view of a multiple-choice round: how many pupils picked each
// option, which options are correct, and the explanation for each option.
function ChoiceSummary({
  options,
  keys,
  counts,
  chosen,
}: {
  options: string[];
  keys: OptionKey[];
  counts: number[];
  chosen: number[];
}) {
  const total = counts.reduce((a, b) => a + b, 0);
  return (
    <ol className="wb-choice-summary" aria-label="Answers by option">
      {options.map((o, i) => {
        const k = keys[i];
        const drafting = chosen[i] - counts[i];
        return (
          <li key={i} className={k?.correct ? 'correct' : ''}>
            <div className="wb-choice-row">
              <b>{LETTERS[i]}</b>
              <span className="wb-choice-text">
                {o}
                {k?.correct && <span className="wb-chip ok">Correct</span>}
              </span>
              <span className="wb-choice-count">
                {counts[i]}
                {drafting > 0 && <small> +{drafting} choosing</small>}
              </span>
            </div>
            <span className="wb-choice-bar">
              <i
                style={{
                  width: total ? `${(counts[i] / total) * 100}%` : 0,
                }}
              />
            </span>
            {k?.feedback && (
              <p className="wb-choice-feedback">If chosen: {k.feedback}</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

type OptionRow = { text: string; correct: boolean; feedback: string };
const blankOptions = (): OptionRow[] => [
  { text: '', correct: false, feedback: '' },
  { text: '', correct: false, feedback: '' },
];

function QuestionEditor({
  client,
  questions,
  act,
  published,
}: {
  /** Reaches the question bank. Null for guests, who write their own. */
  client: SupabaseClient | null;
  questions: DraftQuestion[];
  act: (a: string, p?: object, done?: string) => Promise<unknown>;
  published: () => void;
}) {
  const [editing, setEditing] = useState<DraftQuestion | null>(null);
  const [fromBank, setFromBank] = useState(false);
  const [text, setText] = useState('');
  const [type, setType] = useState<QuestionType>('free_text');
  const [options, setOptions] = useState<OptionRow[]>(blankOptions);
  const [model, setModel] = useState('');
  const [explanation, setExplanation] = useState('');
  function edit(q: DraftQuestion | null) {
    setEditing(q);
    setText(q?.text ?? '');
    setType(q?.type === 'multiple_choice' ? 'multiple_choice' : 'free_text');
    setOptions(
      q?.type === 'multiple_choice'
        ? q.options.map((o, i) => ({
            text: o,
            correct: !!q.option_keys?.[i]?.correct,
            feedback: q.option_keys?.[i]?.feedback ?? '',
          }))
        : blankOptions(),
    );
    setModel(q?.model_answer ?? '');
    setExplanation(q?.explanation ?? '');
  }
  function change(q: NewQuestion) {
    setEditing(null);
    setText(q.text);
    setType(q.type);
    setOptions(q.type === 'multiple_choice' ? q.options : blankOptions());
    setModel(q.model_answer);
    setExplanation(q.explanation);
    setFromBank(false);
  }
  function setOption(i: number, patch: Partial<OptionRow>) {
    setOptions(options.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  }
  const mcq = type === 'multiple_choice';
  const problem = !text.trim()
    ? 'Type the question.'
    : mcq && options.some((o) => !o.text.trim())
      ? 'Every option needs some text.'
      : '';
  async function save(publish: boolean, q?: NewQuestion) {
    const r = await act(
      'save_question',
      {
        question_id: q ? null : (editing?.id ?? null),
        ...(q ?? {
          text,
          type,
          options: mcq ? options : [],
          model_answer: model,
          explanation,
        }),
        publish,
      },
      publish
        ? 'Question sent to every pupil.'
        : 'Saved as a draft. Pupils cannot see it.',
    );
    if (r) {
      if (!q) edit(null);
      if (publish) published();
    }
  }
  const drafts = useMemo(
    () => questions.filter((q) => q.status === 'draft'),
    [questions],
  );
  const asked = useMemo(
    () => questions.filter((q) => q.status === 'published'),
    [questions],
  );
  const locked = editing?.status === 'published';
  return (
    <div className="wb-editor">
      <h2>
        {editing
          ? locked
            ? 'Edit answer key'
            : 'Edit draft question'
          : 'New question'}
      </h2>
      {client && !editing && (
        <div className="wb-type" role="radiogroup" aria-label="Question from">
          {(
            [
              [false, 'Write my own'],
              [true, 'Question bank'],
            ] as const
          ).map(([v, label]) => (
            <button
              key={label}
              type="button"
              role="radio"
              aria-checked={fromBank === v}
              className={'wb-btn' + (fromBank === v ? ' on' : '')}
              onClick={() => setFromBank(v)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {fromBank && !editing ? (
        <BankPicker
          client={client}
          used={questions.map((q) => q.text)}
          save={(q, publish) => save(publish, q)}
          change={change}
        />
      ) : (
        <>
          <div className="wb-type" role="radiogroup" aria-label="Answer type">
            {(
              [
                ['free_text', 'Written answer'],
                ['multiple_choice', 'Multiple choice'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={type === v}
                disabled={locked}
                className={'wb-btn small' + (type === v ? ' on' : '')}
                onClick={() => setType(v)}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="wb-field">
            Question
            <textarea
              value={text}
              readOnly={locked}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              maxLength={2000}
              autoFocus
              placeholder="e.g. Which TCP/IP layer is responsible for IP addressing and routing?"
            />
          </label>
          {mcq && (
            <div className="wb-options">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Option (tick the correct answer)</th>
                    <th scope="col">
                      Explanation or action if a pupil picks it{' '}
                      <small>(optional)</small>
                    </th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {options.map((o, i) => (
                    <tr key={i}>
                      <td>
                        <div className="wb-option-cell">
                          <b>{LETTERS[i]}</b>
                          <input
                            value={o.text}
                            readOnly={locked}
                            maxLength={300}
                            onChange={(e) =>
                              setOption(i, { text: e.target.value })
                            }
                            placeholder={'Option ' + LETTERS[i]}
                            aria-label={'Option ' + LETTERS[i]}
                          />
                          <label className="wb-correct">
                            <input
                              type="checkbox"
                              checked={o.correct}
                              onChange={(e) =>
                                setOption(i, { correct: e.target.checked })
                              }
                            />{' '}
                            Correct
                          </label>
                        </div>
                      </td>
                      <td>
                        <textarea
                          value={o.feedback}
                          rows={2}
                          maxLength={1000}
                          onChange={(e) =>
                            setOption(i, { feedback: e.target.value })
                          }
                          placeholder={
                            o.correct
                              ? 'e.g. Yes: the Internet layer handles IP addressing.'
                              : 'e.g. This is a common mix-up. The Transport layer handles ports, not addresses.'
                          }
                          aria-label={'Explanation for option ' + LETTERS[i]}
                        />
                      </td>
                      <td>
                        {!locked && options.length > 2 && (
                          <button
                            type="button"
                            className="wb-btn icon small"
                            aria-label={'Remove option ' + LETTERS[i]}
                            onClick={() =>
                              setOptions(options.filter((_, j) => j !== i))
                            }
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!locked && options.length < 6 && (
                <button
                  type="button"
                  className="wb-btn small"
                  onClick={() =>
                    setOptions([
                      ...options,
                      { text: '', correct: false, feedback: '' },
                    ])
                  }
                >
                  <Plus size={14} /> Add option
                </button>
              )}
              <small className="wb-muted">
                After you reveal the answer, each pupil sees only the
                explanation for the option they picked.
                {!options.some((o) => o.correct) &&
                  ' No option is ticked as correct, so answers will not be marked automatically.'}
              </small>
            </div>
          )}
          <label className="wb-field">
            {mcq ? 'Overall explanation' : 'Model answer'}{' '}
            <small>(optional, hidden until you reveal it)</small>
            <textarea
              value={mcq ? explanation : model}
              onChange={(e) =>
                mcq ? setExplanation(e.target.value) : setModel(e.target.value)
              }
              rows={2}
              maxLength={mcq ? 3000 : 2000}
            />
          </label>
          {!mcq && (
            <label className="wb-field">
              Explanation <small>(optional)</small>
              <textarea
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                rows={2}
                maxLength={3000}
              />
            </label>
          )}
          {problem && text.trim() && (
            <p className="wb-muted" role="status">
              {problem}
            </p>
          )}
          <div className="wb-row">
            {!locked && (
              <button
                className="wb-btn primary"
                disabled={!!problem}
                onClick={() => save(true)}
              >
                Publish to pupils now
              </button>
            )}
            <button
              className="wb-btn"
              disabled={!!problem}
              onClick={() => save(false)}
            >
              {locked ? 'Save answer key' : 'Save for later'}
            </button>
            {editing && (
              <button className="wb-btn" onClick={() => edit(null)}>
                Cancel
              </button>
            )}
          </div>
        </>
      )}
      {drafts.length > 0 && (
        <>
          <h3>Prepared questions (not visible to pupils)</h3>
          <ul className="wb-qlist">
            {drafts.map((q) => (
              <li key={q.id}>
                <span>
                  {q.type === 'multiple_choice' && (
                    <span className="wb-chip">Multiple choice</span>
                  )}{' '}
                  {q.text}
                </span>
                <button
                  className="wb-btn small primary"
                  onClick={async () => {
                    if (
                      await act(
                        'publish',
                        { question_id: q.id },
                        'Question sent to every pupil.',
                      )
                    )
                      published();
                  }}
                >
                  Publish <ChevronRight size={14} />
                </button>
                <button className="wb-btn small" onClick={() => edit(q)}>
                  Edit
                </button>
                <button
                  className="wb-btn small"
                  onClick={() =>
                    confirm('Delete this draft?') &&
                    act(
                      'delete_question',
                      { question_id: q.id },
                      'Draft deleted.',
                    )
                  }
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {asked.length > 0 && (
        <>
          <h3>Asked in this session</h3>
          <ul className="wb-qlist">
            {asked.map((q) => (
              <li key={q.id}>
                <span>
                  {q.type === 'multiple_choice' && (
                    <span className="wb-chip">Multiple choice</span>
                  )}{' '}
                  {q.text}
                </span>
                <button
                  className="wb-btn small"
                  onClick={async () => {
                    if (
                      await act(
                        'publish',
                        { question_id: q.id },
                        'Question asked again in a new round.',
                      )
                    )
                      published();
                  }}
                >
                  Ask again
                </button>
                <button className="wb-btn small" onClick={() => edit(q)}>
                  Answer key
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function Overlay({
  close,
  label,
  size = '',
  children,
}: {
  close: () => void;
  label: string;
  size?: '' | 'wide' | 'full';
  children: React.ReactNode;
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [close]);
  // Focus moves into the dialog, and back afterwards.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    if (!box.current?.contains(before)) box.current?.focus();
    return () => before?.focus?.();
  }, []);
  return (
    <div
      className="wb-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={(e) => onBackdrop(e) && close()}
    >
      <div ref={box} tabIndex={-1} className={'wb-dialog ' + size}>
        <button
          className="wb-btn icon wb-dialog-close"
          aria-label="Close"
          onClick={close}
        >
          <X size={18} />
        </button>
        {children}
      </div>
    </div>
  );
}
