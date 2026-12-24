// The strip above every CodeCraft task, in the same shape as LogicCraft:
// what to do on the left; Hint, Check, Start again and Details on the right.
import { useState, type ReactNode } from 'react';
import { CheckCircle2, ChevronDown, Circle, Lightbulb, RotateCcw, XCircle } from 'lucide-react';
import '@fontsource/lexend/400.css';
import '@fontsource/lexend/600.css';
import { visibleFeedback, type ActivityDefinition, type FeedbackPolicy, type MarkResult } from '../core/activity';
import { objective, objectiveLabel } from '../core/curriculum';
import { ReadAloud } from '../../examprep/ui/Reading';
import './codecraft.css';

export function TaskBar({
  def,
  brief,
  hints = [],
  onCheck,
  onRestart,
  options,
}: {
  def: ActivityDefinition<any>;
  brief: string[];
  /** Shown one at a time. Pass none in exam conditions. */
  hints?: string[];
  onCheck: () => Promise<unknown>;
  onRestart: () => void;
  /** Extra settings for the Details menu. */
  options?: ReactNode;
}) {
  const [shown, setShown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  return (
    <header className="cx-task">
      <div className="cx-task-row">
        <div className="cx-task-text">
          <h1>{def.title}</h1>
          <p>{brief.join(' ')}</p>
        </div>
        <div className="cx-task-actions">
          {asking ? (
            <span className="cx-confirm">
              Lose your code?
              <button type="button" className="cx-btn danger" onClick={() => { onRestart(); setAsking(false); setShown(0); }}>
                Yes, start again
              </button>
              <button type="button" className="cx-btn ghost" onClick={() => setAsking(false)}>
                No
              </button>
            </span>
          ) : (
            <>
              {shown < hints.length && (
                <button type="button" className="cx-btn ghost" onClick={() => setShown(shown + 1)}>
                  <Lightbulb size={16} /> {shown ? 'Another hint' : 'Hint'}
                </button>
              )}
              <button
                type="button"
                className="cx-btn"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onCheck();
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? 'Checking…' : 'Check my code'}
              </button>
              <button type="button" className="cx-btn ghost" onClick={() => setAsking(true)}>
                <RotateCcw size={16} /> Start again
              </button>
              <details className="cx-details">
                <summary className="cx-btn ghost">
                  Details <ChevronDown size={16} />
                </summary>
                <div className="cx-menu">
                  {options}
                  <ReadAloud text={brief.join(' ')} label="Read the task aloud" />
                  <h2>What you are learning</h2>
                  <ul>
                    {def.objectives.map((o) => (
                      <li key={o}>
                        {objective(o)?.text} <small>({objectiveLabel(o)})</small>
                      </li>
                    ))}
                  </ul>
                </div>
              </details>
            </>
          )}
        </div>
      </div>
      {shown > 0 && (
        <ul className="cx-hints" aria-live="polite">
          {hints.slice(0, shown).map((h) => (
            <li key={h}>
              <Lightbulb size={18} aria-hidden="true" /> {h}
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}

/** The things a task checks, ticked or crossed once it has been checked. */
export function Results({ def, result, feedback, children }: { def: ActivityDefinition<any>; result: MarkResult | null; feedback: FeedbackPolicy; children?: ReactNode }) {
  const shown = result && visibleFeedback(result, feedback);
  const all = !!shown && shown.score === shown.max;
  const rows = new Map(shown?.criteria.map((c) => [c.id, c]));
  return (
    <section className={`cx-results${all ? ' done' : ''}`} aria-label="Results">
      <div role="status">
        {all && (
          <p className="cx-win">
            <CheckCircle2 size={22} aria-hidden="true" /> It works! Well done.
          </p>
        )}
        {shown && !all && feedback === 'score' && <p className="cx-score">Your score: {shown.score} out of {shown.max}</p>}
        {result && feedback === 'none' && <p className="cx-score">Saved. Your teacher will release the results.</p>}
      </div>
      {all && children}
      <h2>
        What your program must do{' '}
        {shown && <small>{shown.score} / {shown.max}</small>}
      </h2>
      <ul>
        {def.criteria.map((c) => {
          const r = rows.get(c.id);
          return (
            <li key={c.id} className={!r ? '' : r.met ? 'ok' : 'fail'}>
              {!r ? <Circle size={18} aria-label="Not checked yet" /> : r.met ? <CheckCircle2 size={18} aria-label="Done" /> : <XCircle size={18} aria-label="Not yet" />}
              <div>
                {c.label}
                {r && !r.met && <p>{r.feedback}</p>}
                {r && !r.met && 'hint' in r && typeof r.hint === 'string' && r.hint && <p className="cx-next-step">{r.hint}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
