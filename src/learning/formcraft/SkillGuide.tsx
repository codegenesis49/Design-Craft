import { useState, type ReactNode } from 'react';
import {
  CircleCheck,
  ClipboardList,
  FlaskConical,
  Hammer,
  X,
} from 'lucide-react';
import { usePreference } from '../../sqlcraft/preferences';
import { skillGuides, testingHelp } from './skillGuides';

type Progress = { tests: boolean[]; quiz: number[]; score?: number };
const isProgress = (v: unknown): v is Progress =>
  !!v &&
  typeof v === 'object' &&
  Array.isArray((v as Progress).tests) &&
  Array.isArray((v as Progress).quiz);

// The task card beside the FormCraft studio for one validation challenge:
// 1 Build it, 2 Test it, 3 Check your understanding.
export function SkillGuide({
  skill,
  title,
  passed,
  feedback,
  onCheck,
  onQuiz,
  next,
  onHide,
}: {
  skill: number;
  title: string;
  passed: boolean;
  feedback: string;
  onCheck: () => void;
  onQuiz: (score: number, total: number) => void;
  next?: ReactNode;
  onHide: () => void;
}) {
  const guide = skillGuides[skill];
  const [progress, setProgress] = usePreference<Progress>(
    'formcraft.guide.' + (skill + 1),
    { tests: [], quiz: [] },
    isProgress,
  );
  const [marked, setMarked] = useState(progress.score !== undefined);
  if (!guide) return null;
  const testsDone = guide.tests.every((_, i) => progress.tests[i]);
  const answered = guide.quiz.every((_, i) => progress.quiz[i] !== undefined);
  const score = guide.quiz.filter(
    (q, i) => progress.quiz[i] === q.answer,
  ).length;
  return (
    <aside className="skill-guide" aria-label="Challenge instructions">
      <header>
        <div>
          <small>
            Challenge {skill + 1} of {skillGuides.length}
          </small>
          <h2>{title}</h2>
        </div>
        <button
          className="icon-btn"
          aria-label="Hide instructions"
          onClick={onHide}
        >
          <X size={16} />
        </button>
      </header>
      <p className="skill-goal">
        <strong>Your task:</strong> {guide.goal}
      </p>
      <p className="skill-why">{guide.why}</p>
      <ol className="skill-stages" aria-label="Challenge stages">
        <li data-done={passed}>Build</li>
        <li data-done={testsDone}>Test</li>
        <li data-done={marked && score === guide.quiz.length}>Quiz</li>
      </ol>

      <section>
        <h3>
          <Hammer size={16} aria-hidden="true" /> 1. Build it
        </h3>
        <ol>
          {guide.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <button className="skill-primary" onClick={onCheck}>
          Check requirements
        </button>
        <p role="status" className={passed ? 'skill-pass' : undefined}>
          {passed && <CircleCheck size={15} aria-hidden="true" />} {feedback}
        </p>
      </section>

      <section>
        <h3>
          <FlaskConical size={16} aria-hidden="true" /> 2. Test it
        </h3>
        <p>{testingHelp}</p>
        <table className="skill-tests">
          <thead>
            <tr>
              <th>Test data</th>
              <th>Expected result</th>
              <th>
                <span className="sr-only">Behaved as expected</span>✓
              </th>
            </tr>
          </thead>
          <tbody>
            {guide.tests.map((test, i) => (
              <tr key={test.data}>
                <td>
                  <code>{test.data}</code>
                  <span className="skill-kind" data-kind={test.kind}>
                    {test.kind}
                  </span>
                </td>
                <td>{test.expected}</td>
                <td>
                  <input
                    type="checkbox"
                    aria-label={'Test ' + (i + 1) + ' behaved as expected'}
                    checked={!!progress.tests[i]}
                    onChange={(e) => {
                      const tests = [...progress.tests];
                      tests[i] = e.target.checked;
                      setProgress({ ...progress, tests });
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <small>
          If a test does not behave as expected, go back to Design, fix the
          setting and test again. Record your tests in the Technical testing tab
          for your write-up.
        </small>
      </section>

      <section>
        <h3>
          <ClipboardList size={16} aria-hidden="true" /> 3. Check your
          understanding
        </h3>
        {guide.quiz.map((q, i) => (
          <fieldset key={q.question} className="skill-quiz">
            <legend>
              {i + 1}. {q.question}
            </legend>
            {q.options.map((option, o) => (
              <label key={option}>
                <input
                  type="radio"
                  name={`quiz-${skill}-${i}`}
                  checked={progress.quiz[i] === o}
                  onChange={() => {
                    const quiz = [...progress.quiz];
                    quiz[i] = o;
                    setMarked(false);
                    setProgress({ ...progress, quiz, score: undefined });
                  }}
                />{' '}
                {option}
              </label>
            ))}
            {marked && (
              <p
                className={
                  progress.quiz[i] === q.answer ? 'skill-pass' : 'skill-retry'
                }
              >
                {progress.quiz[i] === q.answer ? 'Correct. ' : 'Not quite. '}
                {q.explain}
              </p>
            )}
          </fieldset>
        ))}
        <button
          className="skill-primary"
          disabled={!answered}
          onClick={() => {
            setMarked(true);
            setProgress({ ...progress, score });
            onQuiz(score, guide.quiz.length);
          }}
        >
          Check answers
        </button>
        {marked && (
          <p role="status">
            You scored {score} out of {guide.quiz.length}.
            {score < guide.quiz.length &&
              ' Read the explanations, change your answers and check again.'}
          </p>
        )}
        {next}
      </section>
    </aside>
  );
}
