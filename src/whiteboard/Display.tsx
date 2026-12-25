import type { ReactNode } from 'react';
import type { Display } from './api';
import { QuestionText } from './common';

const LETTERS = 'ABCDEF';

// The class display: the question, its options, the boards the teacher chose
// (anonymous unless names are switched on) and, once revealed, the answer.
// Used on the projector and, when the teacher shares it, on pupils' devices.
export function DisplayView({
  data,
  compact = false,
  mark = (text) => text,
}: {
  data: Display;
  compact?: boolean;
  /** Lets a lesson pick out key words. */
  mark?: (text: string) => ReactNode;
}) {
  const r = data.round;
  if (data.status !== 'active') return <h1>This session has ended.</h1>;
  if (!r) return null;
  const correct = new Set(r.answer?.correct_options ?? []);
  const total = (r.answer?.counts ?? []).reduce((a, b) => a + b, 0);
  return (
    <div className={'wb-display' + (compact ? ' compact' : '')}>
      <h1 className="wb-projector-q">
        {r.question ? (
          <QuestionText text={r.question} mark={mark} />
        ) : (
          'Write your answer on your whiteboard.'
        )}
      </h1>
      {r.options && r.options.length > 0 && (
        <ol className="wb-display-options">
          {r.options.map((o, i) => {
            const n = r.answer?.counts[i];
            return (
              <li
                key={i}
                className={
                  r.answer ? (correct.has(i) ? 'correct' : 'wrong') : ''
                }
              >
                <b>{LETTERS[i]}</b>
                <span>{o}</span>
                {n != null && (
                  <span className="wb-display-count">
                    {n} {n === 1 ? 'pupil' : 'pupils'}
                    <i
                      style={{
                        width: total ? `${Math.round((n / total) * 100)}%` : 0,
                      }}
                    />
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <p className="wb-projector-count">
        {r.submitted} of {r.participants} answers submitted
        {r.status === 'locked' && ' · boards locked'}
      </p>
      {data.responses.length > 0 && (
        <div
          className="wb-compare"
          style={{
            gridTemplateColumns: `repeat(${Math.min(data.responses.length, compact ? 2 : 3)}, minmax(0, 1fr))`,
          }}
        >
          {data.responses.map((x) => (
            <figure key={x.label}>
              <figcaption>{x.label}</figcaption>
              <blockquote>{x.content ? mark(x.content) : '(blank)'}</blockquote>
            </figure>
          ))}
        </div>
      )}
      {r.answer && (r.answer.model_answer || r.answer.explanation) && (
        <section className={'wb-answer' + (compact ? '' : ' big')}>
          {r.answer.model_answer && (
            <p>
              <strong>Model answer:</strong> {mark(r.answer.model_answer)}
            </p>
          )}
          {r.answer.explanation && (
            <p>
              <strong>Explanation:</strong> {r.answer.explanation}
            </p>
          )}
        </section>
      )}
    </div>
  );
}

export { LETTERS };
