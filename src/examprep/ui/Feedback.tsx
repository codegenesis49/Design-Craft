import { useState } from 'react';
import { useLearning } from '../../learning/session';
import { useLibrary } from '../content/learning';
import {
  AlertTriangle,
  CheckCircle2,
  CircleHelp,
  Lightbulb,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type {
  Item,
  Outcome,
  ShortItem,
  WrittenItem,
  PracticalItem,
} from '../types';
import {
  acceptedList,
  parseModel,
  type ShortValue,
  type WrittenValue,
  type PracticalValue,
  SOURCE_LABEL,
} from '../marking';

export function ModelAnswer({ model }: { model: string }) {
  const parts = parseModel(model);
  return (
    <p className="ep-model">
      {parts.map((p, i) =>
        p.label ? (
          <mark key={i} className="ep-hl">
            {p.text}
            <span className="ep-hl-tag">{p.label}</span>
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </p>
  );
}

/** The meaning kept in Terminology, so feedback, lessons and cards agree. */
function Definitions({ ids }: { ids: string[] }) {
  const { client } = useLearning();
  const { terms } = useLibrary(client);
  const list = ids.flatMap((id) => terms.find((t) => t.id === id) ?? []);
  if (!list.length) return null;
  return (
    <div className="ep-panel">
      <h4>Definition to learn</h4>
      {list.map((t) => <p key={t.id}><strong>{t.term}:</strong> {t.definition}</p>)}
    </div>
  );
}

function Score({ o }: { o: Outcome }) {
  const full = o.score === o.max;
  const none = o.score === 0;
  return (
    <div className={'ep-score ' + (full ? 'full' : none ? 'none' : 'part')}>
      {full ? (
        <CheckCircle2 aria-hidden="true" />
      ) : none ? (
        <XCircle aria-hidden="true" />
      ) : (
        <CircleHelp aria-hidden="true" />
      )}
      <div>
        <strong>
          {o.score} / {o.max} {o.max === 1 ? 'mark' : 'marks'}
        </strong>
        <span>{SOURCE_LABEL[o.source ?? (o.auto ? 'auto' : 'self')]}</span>
      </div>
    </div>
  );
}

/** Feedback after an answer is checked (practice) or after submission. */
export function Feedback({
  item,
  outcome,
  onRetry,
  value,
  onChange,
}: {
  item: Item;
  outcome: Outcome;
  onRetry?: () => void;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  if (outcome.pending)
    return (
      <SelfAssess
        item={item as WrittenItem | PracticalItem}
        value={value}
        onChange={onChange}
      />
    );
  const unsureShort =
    item.kind === 'short' && outcome.lines.some((l) => l.ok === null);
  return (
    <section className="ep-feedback" aria-live="polite" aria-label="Feedback">
      <Score o={outcome} />
      {outcome.lines.length > 0 && (
        <ul className="ep-lines">
          {outcome.lines.map((l, i) => (
            <li
              key={i}
              className={
                l.ok === true ? 'good' : l.ok === false ? 'bad' : 'unsure'
              }
            >
              <span className="ep-line-icon" aria-hidden="true">
                {l.ok === true ? '✓' : l.ok === false ? '✗' : '?'}
              </span>
              <span className="ep-sr">
                {l.ok === true
                  ? 'Earned: '
                  : l.ok === false
                    ? 'Not earned: '
                    : 'Check: '}
              </span>
              <span>
                <strong>{l.label}</strong> {l.detail}
              </span>
            </li>
          ))}
        </ul>
      )}
      {unsureShort && (
        <ConfirmShort
          item={item as ShortItem}
          value={value}
          onChange={onChange}
        />
      )}
      {item.kind === 'short' && (
        <p className="ep-muted">
          Accepted answers include: {acceptedList(item)}.
        </p>
      )}
      {item.model && (
        <div className="ep-panel">
          <h4>Model response</h4>
          <ModelAnswer model={item.model} />
          <p className="ep-muted small">
            Highlighted parts show where each mark is earned.
          </p>
        </div>
      )}
      {item.kind === 'written' && item.levels && (
        <details className="ep-panel">
          <summary>Levels and indicative content</summary>
          <Levels item={item} />
        </details>
      )}
      {!!item.extras?.define?.length && <Definitions ids={item.extras.define} />}
      {(item.misconceptions?.length ?? 0) > 0 && (
        <div className="ep-panel warn">
          <h4>
            <AlertTriangle size={16} aria-hidden="true" /> Common mistakes
          </h4>
          <ul>
            {item.misconceptions!.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      {item.improve && outcome.score < outcome.max && (
        <div className="ep-panel tip">
          <h4>
            <Lightbulb size={16} aria-hidden="true" /> How to improve
          </h4>
          <p>{item.improve}</p>
        </div>
      )}
      {onRetry && outcome.score < outcome.max && (
        <button className="ep-btn" onClick={onRetry}>
          <RotateCcw size={16} aria-hidden="true" /> Improve my answer
        </button>
      )}
    </section>
  );
}

function ConfirmShort({
  item,
  value,
  onChange,
}: {
  item: ShortItem;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const v = (value as ShortValue) ?? { answers: [] };
  return (
    <div className="ep-panel">
      <p>
        If an unrecognised answer means the same as an accepted answer, you can
        count it. Be honest: this is your own practice.
      </p>
      {v.answers.map((a, i) =>
        a.trim() ? (
          <label key={i} className="ep-check">
            <input
              type="checkbox"
              checked={v.confirmed?.includes(i) ?? false}
              onChange={(e) =>
                onChange({
                  ...v,
                  confirmed: e.target.checked
                    ? [...(v.confirmed ?? []), i]
                    : (v.confirmed ?? []).filter((x) => x !== i),
                })
              }
            />
            Count “{a}”
          </label>
        ) : null,
      )}
      <p className="ep-muted small">Accepted: {acceptedList(item)}</p>
    </div>
  );
}

function Levels({ item }: { item: WrittenItem }) {
  return (
    <>
      <ul className="ep-levels">
        {item.levels!.map((l) => (
          <li key={l.label}>
            <strong>
              {l.label} ({l.marks[0]}–{l.marks[1]})
            </strong>{' '}
            {l.text}
          </li>
        ))}
      </ul>
      {item.indicative && (
        <>
          <h5>Indicative content</h5>
          <ul>
            {item.indicative.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** Written and practical answers have no validated automatic marker, so the
 * learner marks their work against the model and mark points. */
export function SelfAssess({
  item,
  value,
  onChange,
}: {
  item: WrittenItem | PracticalItem;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const v = (value as WrittenValue & PracticalValue) ?? {};
  const [ticks, setTicks] = useState<string[]>(v.ticks ?? []);
  const [level, setLevel] = useState<number>(v.level ?? 0);
  const points =
    item.kind === 'practical' ? item.criteria : (item.points ?? []);
  const levels = item.kind === 'written' ? item.levels : undefined;
  return (
    <section className="ep-feedback ep-self" aria-label="Mark your answer">
      <div className="ep-self-head">
        <h4>Mark your answer</h4>
        <p>
          No computer can mark written answers reliably, so compare yours with
          the model. Your teacher can review it too.
        </p>
      </div>
      {item.kind === 'written' && v.text && (
        <div className="ep-panel mine">
          <h5>Your answer</h5>
          <p className="ep-answer-copy">{v.text}</p>
        </div>
      )}
      {item.model && (
        <div className="ep-panel">
          <h5>Model response</h5>
          <ModelAnswer model={item.model} />
        </div>
      )}
      {levels ? (
        <fieldset className="ep-panel">
          <legend>Which level best matches your answer?</legend>
          <Levels item={item as WrittenItem} />
          <label className="ep-level-pick">
            Mark out of {item.marks}
            <input
              type="range"
              min={0}
              max={item.marks}
              value={level}
              onChange={(e) => setLevel(Number(e.target.value))}
              aria-valuetext={`${level} marks`}
            />
            <output>{level}</output>
          </label>
        </fieldset>
      ) : (
        <fieldset className="ep-panel">
          <legend>Tick each marking point your answer clearly makes</legend>
          {points.map((p) => (
            <label key={p.id} className="ep-check">
              <input
                type="checkbox"
                checked={ticks.includes(p.id)}
                onChange={(e) =>
                  setTicks(
                    e.target.checked
                      ? [...ticks, p.id]
                      : ticks.filter((t) => t !== p.id),
                  )
                }
              />
              <span className={'ep-tag ' + (p.tag ?? 'point')}>
                {p.tag === 'development'
                  ? item.kind === 'practical'
                    ? 'Organisation'
                    : 'Developed'
                  : p.tag === 'judgement'
                    ? 'Judgement'
                    : item.kind === 'practical'
                      ? 'Content'
                      : 'Point'}
              </span>
              {p.text}
            </label>
          ))}
        </fieldset>
      )}
      <button
        className="ep-btn primary"
        onClick={() => onChange({ ...v, ticks, level, assessed: true })}
      >
        Save my mark
      </button>
    </section>
  );
}
