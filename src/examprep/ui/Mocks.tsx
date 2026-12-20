import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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
import { getItem, getPaper, papers, contexts } from '../bank';
import { answered, mark } from '../marking';
import { recordAttempt, toggle, type MockSession, type Store } from '../store';
import type { Item, Paper } from '../types';
import { Player, type Slot } from './Player';
import { Countdown } from './Timer';

const paperIds = (p: Paper) => p.sections.flatMap((s) => s.items);
function labels(p: Paper) {
  const out: Record<string, string> = {};
  let n = 0;
  let last = '';
  for (const id of paperIds(p)) {
    const it = getItem(id)!;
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
  if (!paperIds(p).some((id) => getItem(id)?.group))
    paperIds(p).forEach((id, i) => (out[id] = String(i + 1)));
  return out;
}

export function MockList({ store }: { store: Store }) {
  const s = store.state;
  return (
    <>
      <div className="ep-page-head">
        <p className="ep-overline">Mock Examinations</p>
        <h1>Full practice papers</h1>
        <p>
          Each paper is 70 marks with a suggested time of 1 hour 30 minutes,
          like the real R050 exam.
        </p>
      </div>
      <div className="ep-paper-grid">
        {papers.map((p) => {
          const live = s.mocks[p.id];
          const last = s.mockHistory
            .filter((h) => h.paper === p.id)
            .slice(-1)[0];
          return (
            <article key={p.id} className="ep-paper">
              <div className="ep-paper-sheet" aria-hidden="true">
                <span>R050</span>
                <FileText size={34} />
                <span>{p.marks}</span>
              </div>
              <div className="ep-paper-body">
                <p className="ep-overline">{p.subtitle}</p>
                <h2>{p.title}</h2>
                <p className="ep-muted">
                  {p.sections
                    .map(
                      (x) =>
                        `${x.title}: ${x.items.reduce((m, id) => m + (getItem(id)?.marks ?? 0), 0)} marks`,
                    )
                    .join(' · ')}
                </p>
                <p className="ep-muted small">
                  <Clock size={14} aria-hidden="true" /> {p.minutes} minutes ·{' '}
                  {paperIds(p).length} questions
                </p>
                {last && (
                  <p className="ep-paper-last">
                    Last result: {last.score} / {last.max} marked
                    {last.pending
                      ? `, ${last.pending} written answers to mark`
                      : ''}
                  </p>
                )}
                <div className="ep-row">
                  {live && !live.submittedAt ? (
                    <Link
                      className="ep-btn primary"
                      to={`/examprep/mocks/${p.id}/sit`}
                    >
                      Resume <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                  ) : (
                    <Link
                      className="ep-btn primary"
                      to={`/examprep/mocks/${p.id}`}
                    >
                      Start <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                  )}
                  {live?.submittedAt && (
                    <Link
                      className="ep-btn"
                      to={`/examprep/mocks/${p.id}/results`}
                    >
                      Results
                    </Link>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <p className="ep-footnote">
        These papers are unofficial practice. The current specification splits
        the exam into Section A (15 marks) and Section B (55 marks); these
        papers use 20 and 50.
      </p>
    </>
  );
}

export function MockStart({ store }: { store: Store }) {
  const { paper = '' } = useParams();
  const p = getPaper(paper);
  const navigate = useNavigate();
  const [mode, setMode] = useState<'exam' | 'practice'>('exam');
  const [minutes, setMinutes] = useState<number | null>(90);
  if (!p) return <p>Paper not found.</p>;
  const live = store.state.mocks[p.id];
  const begin = () => {
    if (
      live &&
      !live.submittedAt &&
      !confirm(
        'Start again? Your unfinished answers for this paper will be cleared.',
      )
    )
      return;
    const session: MockSession = {
      paper: p.id,
      mode,
      startedAt: new Date().toISOString(),
      minutes,
      responses: {},
      flags: [],
    };
    store.update((s) => ({ ...s, mocks: { ...s.mocks, [p.id]: session } }));
    navigate(`/examprep/mocks/${p.id}/sit`);
  };
  return (
    <div className="ep-mock-start">
      <Link className="ep-back" to="/examprep/mocks">
        <ArrowLeft size={16} aria-hidden="true" /> All papers
      </Link>
      <div className="ep-instructions">
        <p className="ep-overline">{p.subtitle}</p>
        <h1>{p.title}</h1>
        <ul className="ep-instr-list">
          <li>
            <strong>{p.marks} marks</strong> · suggested time {p.minutes}{' '}
            minutes.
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
      <fieldset className="ep-options">
        <legend>Timer</legend>
        <div className="ep-seg wide">
          {[
            [90, 'Standard · 90 min'],
            [113, '25% extra · 113 min'],
            [135, '50% extra · 135 min'],
            [null, 'No timer'],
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
          The timer never ends your paper. When time is up it shows how long you
          have gone over, so you can finish your answer.
        </p>
      </fieldset>
      <button className="ep-btn primary big" onClick={begin}>
        Start the paper <ArrowRight size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

export function MockSit({ store }: { store: Store }) {
  const { paper = '' } = useParams();
  const p = getPaper(paper);
  const navigate = useNavigate();
  const session = store.state.mocks[paper];
  const [confirmOpen, setConfirmOpen] = useState(false);
  const ids = useMemo(() => (p ? paperIds(p) : []), [p]);
  const lbl = useMemo(() => (p ? labels(p) : {}), [p]);
  useEffect(() => {
    if (!session) navigate(`/examprep/mocks/${paper}`, { replace: true });
  }, [session, paper, navigate]);
  if (!p || !session) return null;
  const items = ids.map(getItem) as Item[];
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
          next = recordAttempt(next, it.id, o, 'mock');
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
        title={`${p.title}${exam ? '' : ' · practice mode'}`}
        ids={ids}
        mode={exam ? 'exam' : 'practice'}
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
            : (id, o) => store.update((s) => recordAttempt(s, id, o, 'mock'))
        }
        flags={session.flags}
        onFlag={(id) =>
          setSession((m) => ({ ...m, flags: toggle(m.flags, id) }))
        }
        timer={
          session.minutes && !submitted ? (
            <Countdown
              startedAt={session.startedAt}
              minutes={session.minutes}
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

function ConfirmSubmit({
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
  const p = getPaper(paper);
  const navigate = useNavigate();
  const session = store.state.mocks[paper];
  const [review, setReview] = useState<number | null>(null);
  if (!p || !session?.submittedAt)
    return (
      <p>
        No submitted paper. <Link to="/examprep/mocks">Back to papers</Link>
      </p>
    );
  const ids = paperIds(p);
  const lbl = labels(p);
  const rows = ids.map((id) => {
    const it = getItem(id)!;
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
        title={`${p.title} · review`}
        ids={ids}
        mode="exam"
        labels={lbl}
        start={review}
        submitted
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
          store.update((s) => recordAttempt(s, id, o, 'mock'))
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
          <p className="ep-overline">Results · {p.title}</p>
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
                  · {contexts[sec.context]?.title}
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
        <button
          className="ep-btn"
          onClick={() => navigate(`/examprep/mocks/${p.id}`)}
        >
          Try this paper again
        </button>
        <Link className="ep-btn" to="/examprep/revision">
          See targeted revision
        </Link>
      </div>
    </div>
  );
}
