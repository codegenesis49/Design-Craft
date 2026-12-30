// Protected papers. The server sends questions without answers, stores each
// response, and releases the mark scheme only when feedback is authorised
// (after submission, or when the administrator releases it). The released
// copy then opens in the normal results page.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Lock, Send } from 'lucide-react';
import { useLearning } from '../../learning/session';
import { getPaper } from '../bank';
import { SignInPrompt, useMember } from '../content/load';
import { toContext } from '../content/remote';
import {
  rowToItem,
  rowToPaper,
  type PaperRow,
  type QuestionRow,
  type ScenarioRow,
} from '../content/map';
import { answered, mark } from '../marking';
import { recordAttempt, toggle, type MockSession, type Store } from '../store';
import { applySupport, paperName } from '../support';
import { ConfirmSubmit, labels } from './Mocks';
import { Player, type Slot } from './Player';
import { Countdown } from './Timer';

export type Sitting = {
  attempt: string;
  started_at: string;
  submitted_at: string | null;
  feedback: boolean;
  policy: 'after_submission' | 'on_release';
  paper: PaperRow;
  scenarios: ScenarioRow[];
  questions: QuestionRow[];
  responses: Record<string, Slot>;
};

/** A sitting as an ordinary finished paper, for the results page. */
export function toSession(s: Sitting): MockSession {
  const paper = rowToPaper(s.paper);
  return {
    paper: paper.id,
    attempt: s.attempt,
    snapshot: {
      paper,
      items: s.questions.map((q) => applySupport(rowToItem(q), 'none')),
      contexts: Object.fromEntries(s.scenarios.map((x) => [x.id, toContext(x)])),
    },
    mode: 'exam',
    startedAt: s.started_at,
    minutes: paper.minutes,
    responses: s.responses,
    flags: [],
    submittedAt: s.submitted_at ?? undefined,
  };
}

export function SecurePaper({ store }: { store: Store }) {
  const { paper = '' } = useParams();
  const { client } = useLearning();
  const member = useMember();
  const navigate = useNavigate();
  const p = getPaper(paper);
  const [sitting, setSitting] = useState<Sitting | null>(null);
  const [responses, setResponses] = useState<Record<string, Slot>>({});
  const [flags, setFlags] = useState<string[]>([]);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const waiting = useRef(new Map<string, Slot>());
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const call = useCallback(
    async (action: string, payload: object = {}) => {
      if (!client) throw new Error('Protected papers need a connection to ITCraft Lab.');
      const { data, error } = await client.rpc('examprep_secure', { action, payload });
      if (error) throw new Error(error.message);
      return data;
    },
    [client],
  );
  const message = (e: unknown) =>
    e instanceof Error ? e.message : 'Something went wrong. Try again.';

  const open = useCallback(
    (s: Sitting) => {
      if (s.feedback) {
        const session = toSession(s);
        store.update((st) => {
          // Self-marking already done for this sitting is kept.
          if (st.mocks[paper]?.attempt === s.attempt) return st;
          let next = st;
          let score = 0, max = 0, pending = 0;
          for (const it of session.snapshot!.items) {
            const v = s.responses[it.id]?.value;
            const o = mark(it, v);
            if (o.pending) pending++;
            else {
              score += o.score;
              max += o.max;
            }
            if (answered(it, v)) next = recordAttempt(next, it.id, o, 'mock', 'none');
          }
          return {
            ...next,
            mocks: { ...next.mocks, [paper]: session },
            mockHistory: [...next.mockHistory, { paper, mode: 'exam', at: s.submitted_at!, score, max, pending }],
          };
        });
        navigate(`/examprep/mocks/${paper}/results`, { replace: true });
        return;
      }
      setSitting(s);
      setResponses(s.responses);
    },
    [navigate, paper, store],
  );

  // Resume an unfinished sitting; do not start one just by visiting.
  const key = `examprep.secure.${paper}`;
  useEffect(() => {
    let active = true;
    const attempt = sessionStorage.getItem(key);
    if (!client || !attempt) {
      setBusy(false);
      return;
    }
    call('open', { attempt })
      .then((s) => active && open(s as Sitting))
      .catch(() => sessionStorage.removeItem(key))
      .finally(() => active && setBusy(false));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, key]);

  async function start(again = false) {
    setBusy(true);
    setProblem('');
    try {
      if (!client) throw new Error('Protected papers need a connection to ITCraft Lab.');
      const s = (await call('start', { paper, again })) as Sitting;
      sessionStorage.setItem(key, s.attempt);
      open(s);
    } catch (e) {
      setProblem(message(e));
    } finally {
      setBusy(false);
    }
  }

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    for (const [question, response] of [...waiting.current]) {
      await call('save', { attempt: sitting?.attempt, question, response });
      if (waiting.current.get(question) === response) waiting.current.delete(question);
    }
    setProblem('');
  }, [call, sitting?.attempt]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const snap = useMemo(() => (sitting ? toSession(sitting).snapshot! : null), [sitting]);
  const ids = useMemo(() => snap?.items.map((i) => i.id) ?? [], [snap]);
  const lbl = useMemo(() => (snap ? labels(snap.paper, snap.items) : {}), [snap]);

  if (busy && !sitting)
    return <p className="ep-empty" role="status">Loading the paper…</p>;

  if (!sitting || !snap || sitting.submitted_at)
    return (
      <div className="ep-mock-start">
        <Link className="ep-back" to="/examprep/mocks">
          <ArrowLeft size={16} aria-hidden="true" /> All papers
        </Link>
        {sitting?.submitted_at ? (
          <div className="ep-instructions" role="status">
            <h1>Paper submitted</h1>
            <p>
              Your answers are saved and can no longer be changed. Marks and
              model answers appear here once they are released.
            </p>
            <button className="ep-btn" disabled={busy} onClick={() => void start()}>
              Check for results
            </button>
          </div>
        ) : !p ? (
          <h1>Paper not found</h1>
        ) : (
          <>
            <div className="ep-instructions">
              <p className="ep-overline">{p.title}</p>
              <h1>{paperName(p)}</h1>
              <p className="ep-support-banner support-none">
                <Lock size={16} aria-hidden="true" />{' '}
                <strong>Protected paper.</strong> No hints or word banks.{' '}
                {p.feedback === 'after_submission'
                  ? 'Marks and model answers appear after you submit.'
                  : 'Marks and model answers appear when they are released.'}
              </p>
              <ul className="ep-instr-list">
                <li>
                  <strong>{p.marks} marks</strong> · {p.minutes} minutes ·{' '}
                  {p.count} questions.
                </li>
                <li>Each answer is saved as you work.</li>
                <li>After you submit, you cannot change your answers.</li>
              </ul>
              <p className="ep-muted small">{p.source}</p>
            </div>
            {member ? (
              <button className="ep-btn primary big" disabled={busy} onClick={() => void start()}>
                Start or resume the paper <ArrowRight size={18} aria-hidden="true" />
              </button>
            ) : (
              <SignInPrompt>Sign in to take this paper. Your answers are saved to your account.</SignInPrompt>
            )}
          </>
        )}
        {problem && <p className="ep-alert" role="alert">{problem}</p>}
      </div>
    );

  const save = (id: string, slot: Slot) => {
    const response = { value: slot.value };
    setResponses((r) => ({ ...r, [id]: response }));
    waiting.current.set(id, response);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      flush().catch((e) => setProblem('Not saved yet: ' + message(e)));
    }, 700);
  };
  const submit = async () => {
    setBusy(true);
    try {
      await flush();
      const s = (await call('submit', { attempt: sitting.attempt })) as Sitting;
      setConfirm(false);
      open(s);
    } catch (e) {
      setConfirm(false);
      setProblem(message(e));
    } finally {
      setBusy(false);
    }
  };
  const left = snap.items.filter((i) => !answered(i, responses[i.id]?.value));
  return (
    <>
      {problem && <p className="ep-alert ep-banner" role="alert">{problem}</p>}
      <Player
        title={`${paperName(snap.paper)} · ${snap.paper.title}`}
        ids={ids}
        items={snap.items}
        contexts={snap.contexts}
        support="none"
        mode="exam"
        labels={lbl}
        get={(id) => responses[id]}
        set={save}
        flags={flags}
        onFlag={(id) => setFlags((f) => toggle(f, id))}
        timer={<Countdown key={sitting.attempt} id={'attempt ' + sitting.attempt} minutes={snap.paper.minutes} />}
        onExit={() => {
          flush()
            .then(() => navigate('/examprep/mocks'))
            .catch((e) => setProblem('Not saved yet: ' + message(e)));
        }}
        exitLabel="Save and exit"
        finish={
          <button className="ep-btn primary" onClick={() => setConfirm(true)}>
            <Send size={16} aria-hidden="true" /> Finish paper
          </button>
        }
      />
      {confirm && (
        <ConfirmSubmit
          unanswered={left.map((i) => lbl[i.id])}
          flagged={flags.map((id) => lbl[id]).filter(Boolean)}
          onCancel={() => setConfirm(false)}
          onSubmit={() => void submit()}
        />
      )}
    </>
  );
}
