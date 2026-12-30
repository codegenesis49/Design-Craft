import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Flag,
  PenSquare,
  Send,
} from 'lucide-react';
import { bundled, getPaper, openAccess } from '../bank';
import { fetchQuestions, LIMITED, OFFLINE, SignInPrompt, useMember, type Loaded } from '../content/load';
import { useLearning } from '../../learning/session';
import { answered, mark } from '../marking';
import {
  recordAttempt,
  toggle,
  type MockSession,
  type PaperSnapshot,
  type Store,
} from '../store';
import type { Item, Paper } from '../types';
import { Player, type Slot } from './Player';
import { PaperLevels, paperMarks } from './Papers';
import {
  applySupport,
  SUPPORT_DETAIL,
  SUPPORT_LABEL,
  paperName,
} from '../support';
import { Countdown, keepTimer } from './Timer';

const paperIds = (p: Paper) => p.sections.flatMap((s) => s.items);

/** Copies everything a paper needs, so an attempt never changes later. */
export function snapshotPaper(p: Paper, from: Pick<Loaded, 'items' | 'contexts'>): PaperSnapshot | null {
  const got = new Map(from.items.map((i) => [i.id, i]));
  if (paperIds(p).some((id) => !got.has(id))) return null;
  return {
    paper: p,
    items: paperIds(p).map((id) => applySupport(got.get(id)!, p.support, { examples: false })),
    contexts: from.contexts,
  };
}

/**
 * The paper an attempt was started on. Attempts from before papers were kept
 * with them are read against version 1 of each question, which is fetched once
 * and then saved with the attempt.
 */
function useAttemptPaper(id: string, store: Store) {
  const { client } = useLearning();
  const session = store.state.mocks[id];
  const [problem, setProblem] = useState('');
  const { update } = store;
  const old = session && !session.snapshot ? session.startedAt : null;
  useEffect(() => {
    if (!old) return;
    const p = bundled.papers.find((x) => x.id === id);
    if (!p) return setProblem('This paper is no longer available.');
    let active = true;
    fetchQuestions(client, paperIds(p), true).then(
      (r) => {
        const snapshot = snapshotPaper(p, r);
        if (!active) return;
        if (!snapshot) return setProblem(!r.member ? 'sign-in' : r.limited ? LIMITED : OFFLINE);
        update((s) => {
          const m = s.mocks[id];
          return m && !m.snapshot && m.startedAt === old ? { ...s, mocks: { ...s.mocks, [id]: { ...m, snapshot } } } : s;
        });
      },
      () => active && setProblem(OFFLINE),
    );
    return () => {
      active = false;
    };
  }, [old, id, client, update]);
  const waiting = !old ? null : problem === 'sign-in' ? (
    <SignInPrompt>Sign in to open this paper again. Your answers are still saved on this device.</SignInPrompt>
  ) : (
    <p className="ep-empty" role="status">{problem || 'Loading your paper…'}</p>
  );
  return { snap: session?.snapshot ?? null, waiting };
}

/** Question numbers: set in the paper builder, or from the question groups. */
export function labels(p: Paper, items: Item[]) {
  if (p.numbering && paperIds(p).every((id) => p.numbering![id]))
    return p.numbering;
  const get = (id: string) => items.find((i) => i.id === id);
  const out: Record<string, string> = {};
  let n = 0;
  let last = '';
  for (const id of paperIds(p)) {
    const it = get(id)!;
    if (it.group) {
      out[id] = it.group + (it.part ?? '');
    } else {
      n++;
      out[id] = String(n);
    }
    if (it.group && it.group !== last) n = Number(it.group) || n;
    last = it.group ?? '';
  }
  // Papers without groups (the tool library) are numbered 1..30.
  if (!paperIds(p).some((id) => get(id)?.group))
    paperIds(p).forEach((id, i) => (out[id] = String(i + 1)));
  return { ...out, ...p.numbering };
}

export function MockList({ store }: { store: Store }) {
  const s = store.state;
  return (
    <>
      <div className="ep-page-head">
        <p className="ep-overline">Full papers</p>
        <h1>Full practice papers</h1>
        <p>
          The R050 papers are 70 marks with a suggested time of 1 hour 30
          minutes, like the real exam. Work up through the levels.
        </p>
      </div>
      <PaperLevels store={store} />
    </>
  );
}

export function MockStart({ store }: { store: Store }) {
  const { paper = '' } = useParams();
  const p = getPaper(paper);
  const navigate = useNavigate();
  const { client } = useLearning();
  const member = useMember();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [mode, setMode] = useState<'exam' | 'practice'>('exam');
  const time = p?.minutes ?? 90;
  const [minutes, setMinutes] = useState<number | null>(null);
  if (!p) return <p>Paper not found.</p>;
  if (p.visibility === 'protected')
    return <Navigate replace to={`/examprep/secure/${p.id}`} />;
  // Mock and Mastery papers keep answers back until the paper is finished.
  const examOnly = p.series === 'mock' || p.series === 'mastery';
  const marks = paperMarks(p);
  const live = store.state.mocks[p.id];
  const begin = async () => {
    if (
      live &&
      !live.submittedAt &&
      !confirm(
        'Start again? Your unfinished answers for this paper will be cleared.',
      )
    )
      return;
    setBusy(true);
    setProblem('');
    const got = await fetchQuestions(client, paperIds(p)).catch(() => null);
    const snapshot = got && snapshotPaper(p, got);
    setBusy(false);
    if (!snapshot) return setProblem(got?.limited ? LIMITED : OFFLINE);
    const session: MockSession = {
      paper: p.id,
      snapshot,
      mode: examOnly ? 'exam' : mode,
      startedAt: new Date().toISOString(),
      minutes,
      responses: {},
      flags: [],
    };
    if (minutes) keepTimer(p.id + ' ' + session.startedAt, true);
    store.update((s) => ({ ...s, mocks: { ...s.mocks, [p.id]: session } }));
    navigate(`/examprep/mocks/${p.id}/sit`);
  };
  return (
    <div className="ep-mock-start">
      <Link className="ep-back" to="/examprep/mocks">
        <ArrowLeft size={16} aria-hidden="true" /> All papers
      </Link>
      <div className="ep-instructions">
        <p className="ep-overline">{p.title}</p>
        <h1>{paperName(p)}</h1>
        <p className={'ep-support-banner support-' + p.support}>
          <strong>{SUPPORT_LABEL[p.support]}.</strong>{' '}
          {SUPPORT_DETAIL[p.support]}
        </p>
        <ul className="ep-instr-list">
          <li>
            <strong>{marks} marks</strong> · suggested time {p.minutes} minutes.
          </li>
          <li>
            Answer all the questions. Marks for each question are shown next to
            it.
          </li>
          <li>Read each scenario before you start that section.</li>
          <li>
            Your answers save automatically on this device. You can leave and
            resume.
          </li>
          <li>Flag any question you want to come back to.</li>
        </ul>
        <p className="ep-muted small">{p.source}</p>
      </div>
      {examOnly ? (
        <p className="ep-muted">
          This paper runs in exam mode only: answers, model responses and marks
          appear when you finish the paper.
        </p>
      ) : (
        <fieldset className="ep-options">
          <legend>Mode</legend>
          <label className={'ep-option' + (mode === 'exam' ? ' on' : '')}>
            <input
              type="radio"
              name="mode"
              checked={mode === 'exam'}
              onChange={() => setMode('exam')}
            />
            <PenSquare size={20} aria-hidden="true" />
            <span>
              <strong>Exam mode</strong> No hints, answers or marks until you
              submit.
            </span>
          </label>
          <label className={'ep-option' + (mode === 'practice' ? ' on' : '')}>
            <input
              type="radio"
              name="mode"
              checked={mode === 'practice'}
              onChange={() => setMode('practice')}
            />
            <Eye size={20} aria-hidden="true" />
            <span>
              <strong>Practice mode</strong> Check each answer, see model
              responses and try again.
            </span>
          </label>
        </fieldset>
      )}
      <fieldset className="ep-options">
        <legend>Timer</legend>
        <div className="ep-seg wide">
          {[
            [null, 'No timer'],
            [time, `Standard · ${time} min`],
            [Math.ceil(time * 1.25), `25% extra · ${Math.ceil(time * 1.25)} min`],
            [Math.ceil(time * 1.5), `50% extra · ${Math.ceil(time * 1.5)} min`],
          ].map(([m, l]) => (
            <button
              key={String(m)}
              aria-pressed={minutes === m}
              onClick={() => setMinutes(m as number | null)}
            >
              {l as string}
            </button>
          ))}
        </div>
        <p className="ep-muted small">
          You can show or hide the timer at any point in the paper. It stops
          while you are away, and it never ends your paper.
        </p>
      </fieldset>
      {problem && <p className="ep-empty" role="alert">{problem}</p>}
      {!member && openAccess && <p className="ep-note">You do not need an account. Your answers are cleared when you close the browser. <Link to="/login">Sign in</Link> to keep your results.</p>}
      {member || openAccess ? (
        <button className="ep-btn primary big" onClick={() => void begin()} disabled={busy}>
          {busy ? 'Getting your paper…' : 'Start the paper'} <ArrowRight size={18} aria-hidden="true" />
        </button>
      ) : (
        <SignInPrompt />
      )}
    </div>
  );
}

export function MockSit({ store }: { store: Store }) {
  const { paper = '' } = useParams();
  const navigate = useNavigate();
  const session = store.state.mocks[paper];
  const { snap, waiting } = useAttemptPaper(paper, store);
  const p = snap?.paper;
  const [confirmOpen, setConfirmOpen] = useState(false);
  const ids = useMemo(() => (p ? paperIds(p) : []), [p]);
  const lbl = useMemo(() => (snap ? labels(snap.paper, snap.items) : {}), [snap]);
  useEffect(() => {
    if (!session) navigate(`/examprep/mocks/${paper}`, { replace: true });
  }, [session, paper, navigate]);
  if (waiting) return waiting;
  if (!p || !session || !snap) return null;
  const items = snap.items;
  const exam = session.mode === 'exam';
  const submitted = !!session.submittedAt;
  const unanswered = items.filter(
    (i) => !answered(i, (session.responses[i.id] as Slot | undefined)?.value),
  );
  const setSession = (fn: (m: MockSession) => MockSession) =>
    store.update((s) => ({
      ...s,
      mocks: { ...s.mocks, [p.id]: fn(s.mocks[p.id]) },
    }));
  const submit = () => {
    store.update((s) => {
      const m = s.mocks[p.id];
      let next = { ...s };
      let score = 0,
        max = 0,
        pending = 0;
      for (const it of items) {
        const o = mark(it, (m.responses[it.id] as Slot | undefined)?.value);
        if (o.pending) pending++;
        else {
          score += o.score;
          max += o.max;
        }
        // Practice evidence only counts questions the learner attempted.
        if (
          exam &&
          answered(it, (m.responses[it.id] as Slot | undefined)?.value)
        )
          next = recordAttempt(next, it.id, o, 'mock', p.support);
      }
      return {
        ...next,
        mocks: {
          ...next.mocks,
          [p.id]: { ...m, submittedAt: new Date().toISOString() },
        },
        mockHistory: [
          ...next.mockHistory,
          {
            paper: p.id,
            mode: m.mode,
            at: new Date().toISOString(),
            score,
            max,
            pending,
          },
        ],
      };
    });
    navigate(`/examprep/mocks/${p.id}/results`);
  };
  const finish = !submitted && (
    <button className="ep-btn primary" onClick={() => setConfirmOpen(true)}>
      <Send size={16} aria-hidden="true" /> Finish paper
    </button>
  );
  return (
    <>
      <Player
        title={`${paperName(p)} · ${p.title}${exam ? '' : ' · practice mode'}`}
        ids={ids}
        items={items}
        contexts={snap.contexts}
        support={p.support}
        mode={exam ? 'exam' : 'practice'}
        help={!exam || p.allowHelp}
        labels={lbl}
        get={(id) => session.responses[id] as Slot | undefined}
        set={(id, slot) =>
          setSession((m) => ({
            ...m,
            responses: { ...m.responses, [id]: slot },
          }))
        }
        onChecked={
          exam
            ? undefined
            : (id, o) =>
                store.update((s) => recordAttempt(s, id, o, 'mock', p.support))
        }
        flags={session.flags}
        onFlag={(id) =>
          setSession((m) => ({ ...m, flags: toggle(m.flags, id) }))
        }
        timer={
          !submitted ? (
            <Countdown
              key={session.startedAt}
              id={p.id + ' ' + session.startedAt}
              minutes={session.minutes ?? p.minutes ?? 90}
            />
          ) : undefined
        }
        onExit={() =>
          navigate(
            submitted ? `/examprep/mocks/${p.id}/results` : '/examprep/mocks',
          )
        }
        exitLabel={submitted ? 'Results' : 'Save and exit'}
        finish={finish}
        submitted={submitted}
      />
      {confirmOpen && (
        <ConfirmSubmit
          unanswered={unanswered.map((i) => lbl[i.id])}
          flagged={session.flags.map((id) => lbl[id]).filter(Boolean)}
          onCancel={() => setConfirmOpen(false)}
          onSubmit={submit}
        />
      )}
    </>
  );
}

export function ConfirmSubmit({
  unanswered,
  flagged,
  onCancel,
  onSubmit,
}: {
  unanswered: string[];
  flagged: string[];
  onCancel: () => void;
  onSubmit: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="ep-dialog"
      onCancel={onCancel}
      aria-labelledby="ep-submit-h"
    >
      <h2 id="ep-submit-h">Submit your paper?</h2>
      {unanswered.length > 0 ? (
        <p className="ep-alert">
          <AlertTriangle size={16} aria-hidden="true" /> {unanswered.length}{' '}
          unanswered: {unanswered.join(', ')}
        </p>
      ) : (
        <p>
          <CheckCircle2 size={16} aria-hidden="true" /> Every question has an
          answer.
        </p>
      )}
      {flagged.length > 0 && (
        <p>
          <Flag size={16} aria-hidden="true" /> Flagged for review:{' '}
          {flagged.join(', ')}
        </p>
      )}
      <p>
        After submitting you cannot change your answers. You will then see your
        marks and mark your written answers.
      </p>
      <div className="ep-row end">
        <button className="ep-btn" onClick={onCancel} autoFocus>
          Keep working
        </button>
        <button className="ep-btn primary" onClick={onSubmit}>
          Submit paper
        </button>
      </div>
    </dialog>
  );
}

export function MockResults({ store }: { store: Store }) {
  const { paper = '' } = useParams();
  const navigate = useNavigate();
  const session = store.state.mocks[paper];
  const { snap, waiting } = useAttemptPaper(paper, store);
  const p = snap?.paper;
  const [review, setReview] = useState<number | null>(null);
  if (waiting) return waiting;
  if (!p || !snap || !session?.submittedAt)
    return (
      <p>
        No submitted paper. <Link to="/examprep/mocks">Back to papers</Link>
      </p>
    );
  const ids = paperIds(p);
  const lbl = labels(p, snap.items);
  const rows = ids.map((id) => {
    const it = snap.items.find((i) => i.id === id)!;
    return {
      it,
      o: mark(it, (session.responses[id] as Slot | undefined)?.value),
    };
  });
  const marked = rows.filter((r) => !r.o.pending);
  const score = marked.reduce((n, r) => n + r.o.score, 0);
  const max = marked.reduce((n, r) => n + r.o.max, 0);
  const autoScore = marked
    .filter((r) => r.o.auto)
    .reduce((n, r) => n + r.o.score, 0);
  const pending = rows.filter((r) => r.o.pending);
  if (review !== null)
    return (
      <Player
        title={`${paperName(p)} · review`}
        support={p.support}
        ids={ids}
        items={snap.items}
        contexts={snap.contexts}
        mode="exam"
        labels={lbl}
        start={review}
        submitted
        help
        get={(id) => session.responses[id] as Slot | undefined}
        set={(id, slot) =>
          store.update((s) => ({
            ...s,
            mocks: {
              ...s.mocks,
              [p.id]: {
                ...s.mocks[p.id],
                responses: { ...s.mocks[p.id].responses, [id]: slot },
              },
            },
          }))
        }
        onChecked={(id, o) =>
          store.update((s) => recordAttempt(s, id, o, 'mock', p.support))
        }
        flags={session.flags}
        onFlag={() => {}}
        onExit={() => setReview(null)}
        exitLabel="Results"
      />
    );
  return (
    <div className="ep-results">
      <Link className="ep-back" to="/examprep/mocks">
        <ArrowLeft size={16} aria-hidden="true" /> All papers
      </Link>
      <header className="ep-results-head">
        <div>
          <p className="ep-overline">
            Results · {paperName(p)} · {p.title}
          </p>
          <h1>
            {score} <span>/ {max} marks so far</span>
          </h1>
          <p className="ep-muted">
            {autoScore} marked automatically · {score - autoScore} self-assessed
            ·{' '}
            {pending.length
              ? `${pending.length} written answers still to mark (${pending.reduce((n, r) => n + r.o.max, 0)} marks)`
              : 'all answers marked'}
          </p>
        </div>
        {pending.length > 0 && (
          <button
            className="ep-btn primary"
            onClick={() => setReview(ids.indexOf(pending[0].it.id))}
          >
            Mark my written answers <ArrowRight size={16} aria-hidden="true" />
          </button>
        )}
      </header>
      {p.sections.map((sec) => {
        const secRows = rows.filter((r) => sec.items.includes(r.it.id));
        const sm = secRows.filter((r) => !r.o.pending);
        return (
          <section key={sec.title} className="ep-panel">
            <h2 className="ep-h4">
              {sec.title}
              {sec.context && (
                <span className="ep-muted small">
                  {' '}
                  · {snap.contexts[sec.context]?.title}
                </span>
              )}
              <span className="ep-right">
                {sm.length
                  ? `${sm.reduce((n, r) => n + r.o.score, 0)} / ${sm.reduce((n, r) => n + r.o.max, 0)} marked`
                  : 'Not marked yet'}
                {sm.length < secRows.length && sm.length > 0
                  ? ` · ${secRows.length - sm.length} to mark`
                  : ''}
              </span>
            </h2>
            <ul className="ep-result-rows">
              {secRows.map((r) => (
                <li key={r.it.id}>
                  <button onClick={() => setReview(ids.indexOf(r.it.id))}>
                    <span className="ep-q-number small">{lbl[r.it.id]}</span>
                    <span className="ep-result-text">{r.it.prompt}</span>
                    <span
                      className={
                        'ep-result-mark ' +
                        (r.o.pending
                          ? 'pending'
                          : r.o.score === r.o.max
                            ? 'full'
                            : r.o.score
                              ? 'part'
                              : 'none')
                      }
                    >
                      {r.o.pending ? 'To mark' : `${r.o.score}/${r.o.max}`}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <div className="ep-row">
        {getPaper(p.id) && (
          <button
            className="ep-btn"
            onClick={() => navigate(`/examprep/mocks/${p.id}`)}
          >
            Try this paper again
          </button>
        )}
        <Link className="ep-btn" to="/examprep/revision">
          See targeted revision
        </Link>
      </div>
    </div>
  );
}
