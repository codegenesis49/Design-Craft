// A question inside a Read and Learn page. The question, its marking and its
// feedback are ExamPrep's, and so is the record of it: the answer is still
// here next time, and it counts in Progress like any other practice.
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, CircleHelp, Lightbulb, RotateCcw } from 'lucide-react';
import '@fontsource/lexend/400.css';
import '@fontsource/lexend/600.css';
import '../examprep/examprep.css';
import { useLearning } from '../learning/session';
import { fetchQuestions, LIMITED, type Loaded } from '../examprep/content/load';
import { answered, mark } from '../examprep/marking';
import { recordAttempt, type Store } from '../examprep/store';
import type { Context, Item } from '../examprep/types';
import { Figure } from '../examprep/ui/Art';
import { Feedback } from '../examprep/ui/Feedback';
import { ReadAloud, speakable } from '../examprep/ui/Reading';
import { ResponseFor } from '../examprep/ui/Responses';
import { QuestionArea } from '../homework/Review';
import type { QuestionBlock } from './TopicBody';

type Slot = { value: unknown; checked?: boolean; v?: number };
export type Check = { marks: number; status: string };

const KIND: Record<QuestionBlock['type'], string> = { diagnostic_question: 'Check your understanding', interactive_activity: 'Activity', exam_question: 'Exam-style question' };

export function LessonQuestion({ block, about, store, staff }: { block: QuestionBlock; about?: Check; store: Store; staff: boolean }) {
  const [open, setOpen] = useState(false);
  const last = store.state.attempts[block.id]?.slice(-1)[0];
  const marks = about?.marks;
  const exam = block.type === 'exam_question';
  return (
    <details className={'ls-check' + (exam ? ' exam' : '')} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <CircleHelp size={19} aria-hidden="true" />
        <span><b>{block.title}</b>
          <small>{[
            KIND[block.type],
            marks && `${marks} ${marks === 1 ? 'mark' : 'marks'}`,
            last && !last.pending && `Your last try: ${last.score} out of ${last.max}`,
          ].filter(Boolean).join(' · ')}</small></span>
        {staff && about?.status !== 'published' && <em className="hw-tag">{about ? 'Draft question' : 'Missing question'}</em>}
      </summary>
      {open && <Opened id={block.id} store={store} exam={exam} staff={staff} />}
    </details>
  );
}

function Opened({ id, store, exam, staff }: { id: string; store: Store; exam: boolean; staff: boolean }) {
  const { client } = useLearning();
  const at = useLocation();
  const [got, setGot] = useState<Loaded>();
  const [failed, setFailed] = useState(false);
  const [round, again] = useState(0);
  useEffect(() => {
    let live = true;
    setFailed(false);
    fetchQuestions(client, [id]).then((r) => live && setGot(r), () => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [client, id, round]);
  if (failed) return <p role="alert">The question could not be loaded. Check your connection. <button type="button" className="hw-btn" onClick={() => again(round + 1)}>Try again</button></p>;
  if (!got) return <p role="status">Loading the question…</p>;
  const item = got.items[0];
  if (!item)
    return staff ? <p>This question is a draft. Publish it in Content management and it will open here.</p>
      : got.limited ? <p role="status">{LIMITED}</p>
        : !got.member ? <p>You can read the whole lesson without an account. To answer this question and keep your marks, <Link to="/login" state={{ destination: at }}>sign in</Link> or <Link to="/join">join with a class code</Link>.</p>
          : <p role="status">This question is not available just now. Carry on reading and come back to it later.</p>;
  return <Answer item={item} context={item.context ? got.contexts[item.context] : undefined} store={store} exam={exam} />;
}

function Answer({ item, context, store, exam }: { item: Item; context?: Context; store: Store; exam: boolean }) {
  const [hint, setHint] = useState(0);
  const version = item.version ?? 1;
  // An answer to earlier wording is never marked against the new wording.
  const kept = store.state.responses[item.id] as Slot | undefined;
  const slot = kept && (kept.v ?? 1) === version ? kept : undefined;
  const value = slot?.value;
  const checked = !!slot?.checked;
  const outcome = checked ? mark(item, value) : null;
  const correct = outcome && outcome.auto && !outcome.pending && outcome.max > 0 &&
    outcome.score === outcome.max && !outcome.lines.some(line => line.ok === null) &&
    (!outcome.accuracy || outcome.accuracy.right === outcome.accuracy.of);
  const put = (s: Slot, record = false) =>
    store.update((st) => {
      const next = { ...st, responses: { ...st.responses, [item.id]: version > 1 ? { ...s, v: version } : s } };
      // The explanation is right above a diagnostic question, so it is supported work.
      return record ? recordAttempt(next, item.id, mark(item, s.value), 'practice', exam ? 'none' : 'reduced') : next;
    });
  const hints = item.hints ?? (item.hint ? [item.hint] : []);
  return (
    <QuestionArea>
      {context && <div className="ls-check-story">{context.paragraphs.map((p) => <p key={p}>{p}</p>)}</div>}
      <div className="ls-check-ask">
        <p>{item.prompt}</p>
        <strong>[{item.marks}<span className="ep-sr"> {item.marks === 1 ? 'mark' : 'marks'}</span>]</strong>
      </div>
      <div className="ep-row">
        <ReadAloud text={speakable([item.prompt, 'options' in item ? item.options.join('. ') : undefined])} />
        {!checked && hints.length > 0 && (
          <button type="button" className="ep-btn ghost small" aria-expanded={hint > 0} onClick={() => setHint(hint >= hints.length ? 0 : hint + 1)}>
            <Lightbulb size={16} aria-hidden="true" /> {hint >= hints.length ? 'Hide the hint' : hint ? 'Next hint' : 'Show a hint'}
          </button>
        )}
      </div>
      {!checked && hints.slice(0, hint).map((h) => <p key={h} className="ep-support-note" role="status">{h}</p>)}
      {item.figure && item.kind !== 'label' && <div className="ep-figure-box"><Figure name={item.figure} /></div>}
      {item.images?.map((i) => <div className="ep-figure-box" key={i.src}><img className="ep-q-image" src={i.src} alt={i.alt} /></div>)}
      <ResponseFor item={item} value={value} onChange={(v) => put({ value: v, checked: false })} locked={checked} reveal={!!outcome && !outcome.pending} />
      {correct && outcome ? (
        <div className="ep-score full" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <strong>Correct · {outcome.score}/{outcome.max}</strong>
        </div>
      ) : outcome
        ? <Feedback item={item} outcome={outcome} value={value} onChange={(v) => put({ value: v, checked: true }, true)} />
        : <button type="button" className="ep-btn primary" disabled={!answered(item, value)} onClick={() => put({ value, checked: true }, true)}>Check my answer</button>}
      {outcome && !correct && (
        <button type="button" className="ep-btn" onClick={() => put({ value: item.kind === 'written' ? { ...(value as object), ticks: undefined, level: undefined, assessed: undefined } : undefined, checked: false })}>
          <RotateCcw size={16} aria-hidden="true" /> Try again
        </button>
      )}
    </QuestionArea>
  );
}
