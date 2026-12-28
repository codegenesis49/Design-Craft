// Activity brief, laid out like the pathway challenges: a compact banner with
// the question stays above the canvas (class feedback: tasks must be obvious)
// and everything else is in the right-hand panel, so the canvas keeps its room.

import { useState } from 'react';
import type { CheckResult, QuizQuestion } from './engine/scenarios';

export type Brief = {
  kind: 'challenge' | 'fault' | 'explore';
  title: string;
  question: string;
  scenario: string;
  steps?: string[];
  requirements?: string[];
  tests?: string[];
  hints: string[];
  quiz: QuizQuestion[];
  xp: number;
  later?: string[];
  explanation?: string;
};

const allPassed = (r: CheckResult[] | null) =>
  !!r?.length && r.every((x) => x.pass);

export function ActivityBanner({
  brief,
  number,
  results,
  onCheck,
  complete,
  onDetails,
}: {
  brief: Brief;
  number: string;
  results: CheckResult[] | null;
  onCheck: () => void;
  complete: boolean;
  onDetails: () => void;
}) {
  const passed = results?.filter((r) => r.pass).length ?? 0;
  const practical = allPassed(results);
  return (
    <section
      className={`nc-path nc-activity ${practical ? 'nc-path-done' : ''}`}
      aria-labelledby="nc-question"
    >
      <div className="nc-activity-text">
        <div className="nc-path-top">
          <span className="nc-chip">
            {brief.kind === 'fault'
              ? 'Fix the network'
              : brief.kind === 'explore'
                ? 'Explore'
                : 'Challenge'}{' '}
            {number}
          </span>
          <span className="nc-path-title">{brief.title}</span>
          <span className="nc-meta">{brief.xp} XP</span>
          {results && (
            <span
              className={`nc-chip ${practical ? 'nc-chip-done' : ''}`}
              aria-live="polite"
            >
              {passed}/{results.length} checks passed
            </span>
          )}
          {complete && <span className="nc-chip nc-chip-done">Completed</span>}
        </div>
        <h2 id="nc-question" className="nc-path-question">
          {brief.question}
        </h2>
      </div>
      <div className="nc-row">
        {practical && !complete && (
          <button className="nc-btn" onClick={onDetails}>
            Exit quiz
          </button>
        )}
        <button className="nc-btn nc-btn-primary" onClick={onCheck}>
          Check my network
        </button>
      </div>
    </section>
  );
}

export function ActivityDetails({
  brief,
  results,
  onQuizDone,
  onHint,
  hintsUsed,
  extra,
}: {
  brief: Brief;
  results: CheckResult[] | null;
  onQuizDone: (score: number) => void;
  onHint: () => void;
  hintsUsed: number;
  extra?: React.ReactNode;
}) {
  const explore = brief.kind === 'explore';
  return (
    <div className="nc-path-details">
      {results && (
        <>
          <h3>Check results</h3>
          <ul className="nc-criteria nc-checks" aria-label="Check results">
            {results.map((r) => (
              <li key={r.id} className={r.pass ? 'nc-ok' : 'nc-error'}>
                <strong>
                  {r.pass ? '✔' : '✖'} {r.label}
                </strong>
                <small>
                  {r.pass || brief.kind === 'challenge'
                    ? r.evidence
                    : 'Still failing. Investigate with ping, nslookup, tracert and the Simulation console to find out why.'}
                </small>
              </li>
            ))}
          </ul>
        </>
      )}
      {allPassed(results) && (
        <>
          {brief.explanation && (
            <p className="nc-ok">What was wrong: {brief.explanation}</p>
          )}
          <Quiz questions={brief.quiz} onDone={onQuizDone} />
        </>
      )}
      <h3>Scenario</h3>
      <p>{brief.scenario}</p>
      {brief.steps && (
        <>
          <h3>{explore ? 'How it works' : 'What to do'}</h3>
          <ol>
            {brief.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </>
      )}
      {brief.requirements && (
        <>
          <h3>Requirements</h3>
          <ul>
            {brief.requirements.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </>
      )}
      {brief.tests && (
        <>
          <h3>{explore ? 'Try this' : 'Test it yourself'}</h3>
          <ol>
            {brief.tests.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </>
      )}
      {brief.hints.length > 0 && (
        <div className="nc-row nc-path-actions">
          <button
            className="nc-btn"
            onClick={onHint}
            disabled={hintsUsed >= brief.hints.length}
          >
            💡 Hint {Math.min(hintsUsed + 1, brief.hints.length)}/
            {brief.hints.length}
          </button>
        </div>
      )}
      {hintsUsed > 0 && (
        <ol className="nc-hints">
          {brief.hints.slice(0, hintsUsed).map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ol>
      )}
      {extra}
      {brief.later && (
        <p className="nc-hint">Not assessed yet: {brief.later.join(' ')}</p>
      )}
    </div>
  );
}

export function Quiz({
  questions,
  onDone,
}: {
  questions: QuizQuestion[];
  onDone: (score: number) => void;
}) {
  const [answers, setAnswers] = useState<(number | null)[]>(() =>
    questions.map(() => null),
  );
  const [submitted, setSubmitted] = useState(false);
  const score = answers.filter((a, i) => a === questions[i].answer).length;
  return (
    <div className="nc-quiz">
      <h3>Exit quiz: check your understanding</h3>
      {questions.map((q, i) => (
        <fieldset key={q.q} className="nc-fieldset">
          <legend>
            {i + 1}. {q.q}
          </legend>
          {q.options.map((o, j) => (
            <label
              key={o}
              className={`nc-option ${submitted ? (j === q.answer ? 'nc-ok' : answers[i] === j ? 'nc-error' : '') : ''}`}
            >
              <input
                type="radio"
                name={`q${i}`}
                disabled={submitted}
                checked={answers[i] === j}
                onChange={() =>
                  setAnswers(answers.map((a, k) => (k === i ? j : a)))
                }
              />
              {o}{' '}
              {submitted && j === q.answer
                ? '✔'
                : submitted && answers[i] === j
                  ? '✖'
                  : ''}
            </label>
          ))}
          {submitted && <small>{q.why}</small>}
        </fieldset>
      ))}
      {!submitted ? (
        <button
          className="nc-btn nc-btn-primary"
          disabled={answers.some((a) => a === null)}
          onClick={() => {
            setSubmitted(true);
            onDone(score);
          }}
        >
          Submit answers
        </button>
      ) : (
        <p role="status" className="nc-ok">
          You scored {score}/{questions.length}.
        </p>
      )}
    </div>
  );
}
