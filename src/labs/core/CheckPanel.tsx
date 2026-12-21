import { useState, type ReactNode } from 'react';
import { CheckCircle2, CircleDashed, XCircle } from 'lucide-react';
import { visibleFeedback, type ActivityDefinition, type FeedbackPolicy, type MarkResult, type Mode } from './activity';
import { objective, objectiveLabel } from './curriculum';

export const MODE_LABEL: Record<Mode, string> = {
  demonstration: 'Teacher demonstration',
  guided: 'Guided practice',
  independent: 'Independent practice',
  exam: 'Exam conditions',
};

/** Brief, requirements, criteria and feedback, shared by every lab. */
export function CheckPanel({
  def,
  mode,
  feedback,
  check,
  result,
  children,
  submitLabel = 'Check my work',
}: {
  def: ActivityDefinition<any>;
  mode: Mode;
  feedback: FeedbackPolicy;
  check: () => MarkResult | Promise<MarkResult>;
  result?: MarkResult | null;
  children?: ReactNode;
  submitLabel?: string;
}) {
  const [own, setOwn] = useState<MarkResult | null>(null);
  const [busy, setBusy] = useState(false);
  const r = result !== undefined ? result : own;
  const shown = r && visibleFeedback(r, feedback);
  const byId = new Map(shown?.criteria.map((c) => [c.id, c]));
  return (
    <aside className="lab-panel" aria-label="Challenge">
      <div className="lab-panel-head">
        <span className="lab-mode">{MODE_LABEL[mode]}</span>
        <h2>{def.title}</h2>
        <p>{def.summary}</p>
      </div>
      <section>
        <h3>Requirements</h3>
        <ol className="lab-reqs">
          {def.requirements.map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ol>
      </section>
      {children}
      <section>
        <h3>
          What is checked <small>{def.criteria.reduce((s, c) => s + c.marks, 0)} marks</small>
        </h3>
        <ul className="lab-criteria">
          {def.criteria.map((c) => {
            const row = byId.get(c.id);
            return (
              <li key={c.id} className={row ? (row.met ? 'ok' : 'fail') : ''}>
                <span className="lab-crit-icon" aria-hidden="true">
                  {row ? row.met ? <CheckCircle2 size={16} /> : <XCircle size={16} /> : <CircleDashed size={16} />}
                </span>
                <div>
                  <strong>{c.label}</strong> <small>({c.marks})</small>
                  {row && <p>{row.feedback}</p>}
                  {row && 'hint' in row && typeof row.hint === 'string' && row.hint && (
                    <p className="lab-hint">Next step: {row.hint}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <button
          className="lab-btn primary wide"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              setOwn(await check());
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? 'Checking…' : submitLabel}
        </button>
        {r && feedback === 'none' && <p className="lab-note" role="status">Saved. Your teacher will release the results.</p>}
        {shown && (
          <p className={`lab-score ${shown.score === shown.max ? 'ok' : ''}`} role="status">
            {shown.score === shown.max ? 'All requirements met. ' : ''}
            {shown.score} / {shown.max} marks
          </p>
        )}
      </section>
      <section className="lab-objectives">
        <h3>Learning objectives</h3>
        {def.objectives.map((o) => (
          <p key={o}>
            <span className="lab-chip">{objectiveLabel(o)}</span> {objective(o)?.text}
          </p>
        ))}
      </section>
    </aside>
  );
}
