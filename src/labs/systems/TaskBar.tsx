// The task at the top of a SystemsCraft challenge: what to do, one Check
// button and the result. Everything else is behind "Details", so the
// workspace gets the full width of the page.
import { useState, type ReactNode } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { visibleFeedback, type ActivityDefinition, type MarkResult } from '../core/activity';
import { MODE_LABEL } from '../core/CheckPanel';
import { objective, objectiveLabel } from '../core/curriculum';
import type { ViewProps } from './ActivityViews';
import { More } from './common';

export function TaskBar<A>({ def, p, listSteps = true }: { def: ActivityDefinition<A>; p: ViewProps<A>; /** Show the steps under the summary, not only in Details. */ listSteps?: boolean }) {
  const [r, setR] = useState<MarkResult | null>(null);
  const shown = r && visibleFeedback(r, p.feedback);
  const missed = shown?.criteria.filter((c) => !c.met) ?? [];
  const met = shown?.criteria.filter((c) => c.met) ?? [];
  const marks = def.criteria.reduce((s, c) => s + c.marks, 0);
  return (
    <section className="sx-task" aria-label="Challenge">
      <div className="sx-intro">
        <div>
          <h2>{def.title}</h2>
          <p>{def.summary}</p>
        </div>
        <div className="sx-row">
          <More label="Details">
            <span className="lx-mode">{MODE_LABEL[p.mode]}</span>
            {p.extra}
            <h3>What to do</h3>
            <Steps items={def.requirements} />
            <h3>What is checked ({marks} marks)</h3>
            <ul>
              {def.criteria.map((c) => (
                <li key={c.id}>
                  {c.label} ({c.marks})
                </li>
              ))}
            </ul>
            <h3>Learning objectives</h3>
            {def.objectives.map((o) => (
              <p key={o}>
                <span className="lx-chip">{objectiveLabel(o)}</span> {objective(o)?.text}
              </p>
            ))}
          </More>
          <button
            className="lx-btn primary"
            onClick={() => {
              const res = def.mark(p.artefact);
              p.onCheck(res);
              setR(res);
            }}
          >
            Check my work
          </button>
        </div>
      </div>
      {listSteps && <Steps items={def.requirements} className="sx-task-steps" />}
      {r && p.feedback === 'none' && (
        <p className="lx-note" role="status">
          Saved. Your teacher will release the results.
        </p>
      )}
      {shown && (
        <div className="sx-result">
          <p className={`lx-score ${shown.score === shown.max ? 'ok' : ''}`} role="status">
            {shown.score === shown.max ? 'All requirements met. ' : ''}
            {shown.score} / {shown.max} marks
          </p>
          {missed.length > 0 && (
            <ul className="sx-missed">
              {missed.map((c) => (
                <li key={c.id}>
                  <XCircle size={16} aria-hidden="true" />
                  <div>
                    <strong>{c.label}</strong>
                    <p>{c.feedback}</p>
                    {'hint' in c && typeof c.hint === 'string' && c.hint && <p className="lx-hint">Next step: {c.hint}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {met.length > 0 && (
            <details className="sx-fold">
              <summary>What you got right ({met.length})</summary>
              <ul className="sx-missed ok">
                {met.map((c) => (
                  <li key={c.id}>
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <div>
                      <strong>{c.label}</strong>
                      <p>{c.feedback}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}

function Steps({ items, className }: { items: string[]; className?: string }): ReactNode {
  return (
    <ol className={className}>
      {items.map((q) => (
        <li key={q}>{q}</li>
      ))}
    </ol>
  );
}
