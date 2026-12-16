// Sticky challenge brief. The question is the most prominent element and
// stays visible while pupils build (class feedback: tasks must be obvious).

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

type Props = {
  brief: Brief;
  number: string;
  results: CheckResult[] | null;
  onCheck: () => void;
  complete: boolean;
  onQuizDone: (score: number) => void;
  onHint: () => void;
  hintsUsed: number;
  onExit: () => void;
  extra?: React.ReactNode;
};

export default function ChallengePanel({
  brief,
  number,
  results,
  onCheck,
  complete,
  onQuizDone,
  onHint,
  hintsUsed,
  onExit,
  extra,
}: Props) {
  const [open, setOpen] = useState(true);
  const passed = results?.filter((r) => r.pass).length ?? 0;
  const total = results?.length ?? 0;
  const practical = !!results && passed === total && total > 0;
  return (
    <section
      className={`nc-brief ${open ? '' : 'nc-brief-closed'}`}
      aria-labelledby="nc-question"
    >
      <div className="nc-brief-top">
        <span className="nc-chip">
          {brief.kind === 'fault'
            ? 'Fix the Network'
            : brief.kind === 'explore'
              ? 'Explore'
              : 'Challenge'}{' '}
          {number}
        </span>
        <span className="nc-chip nc-chip-xp">⭐ {brief.xp} XP available</span>
        {results && (
          <span className="nc-chip" aria-live="polite">
            {practical ? '✔' : '◔'} {passed}/{total} checks passed
          </span>
        )}
        {complete && <span className="nc-chip nc-chip-done">🏆 Completed</span>}
        <span className="nc-spacer" />
        <button
          className="nc-btn nc-btn-ghost"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
        >
          {open ? 'Hide details' : 'Show details'}
        </button>
        <button className="nc-btn nc-btn-ghost" onClick={onExit}>
          {brief.kind === 'explore' ? 'Leave activity' : 'Leave challenge'}
        </button>
      </div>
      <p className="nc-brief-title">{brief.title}</p>
      <h2 id="nc-question" className="nc-question">
        {brief.question}
      </h2>
      {open && (
        <div className="nc-brief-grid">
          <div>
            <p className="nc-scenario">{brief.scenario}</p>
            {brief.steps && (
              <>
                <h3>
                  {brief.kind === 'explore' ? 'How it works' : 'What to do'}
                </h3>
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
            {extra}
          </div>
          <div>
            {brief.tests && (
              <>
                <h3>
                  {brief.kind === 'explore' ? 'Try this' : 'Test it yourself'}
                </h3>
                <ol className="nc-tests">
                  {brief.tests.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              </>
            )}
            <div className="nc-row">
              <button
                className="nc-btn nc-btn-primary nc-btn-big"
                onClick={onCheck}
              >
                Check my network
              </button>
              {brief.hints.length > 0 && (
                <button
                  className="nc-btn"
                  onClick={onHint}
                  disabled={hintsUsed >= brief.hints.length}
                >
                  💡 Hint {Math.min(hintsUsed + 1, brief.hints.length)}/
                  {brief.hints.length}
                </button>
              )}
            </div>
            {hintsUsed > 0 && (
              <ol className="nc-hints">
                {brief.hints.slice(0, hintsUsed).map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ol>
            )}
            {results && (
              <ul className="nc-checks" aria-label="Check results">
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
            )}
            {brief.later && (
              <p className="nc-hint">
                Not assessed yet: {brief.later.join(' ')}
              </p>
            )}
            {practical && (
              <>
                {brief.explanation && (
                  <p className="nc-ok">What was wrong: {brief.explanation}</p>
                )}
                <Quiz questions={brief.quiz} onDone={onQuizDone} />
              </>
            )}
          </div>
        </div>
      )}
    </section>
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
