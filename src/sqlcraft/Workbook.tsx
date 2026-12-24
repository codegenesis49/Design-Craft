import { Link, useParams } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { usePreference } from './preferences';
import { identify, workbook, marks, workbookTitle } from './year11';
import Workspace from './Workspace';
import { useLearning } from '../learning/session';
import { recordTask } from '../learning/record';
import { StreakBar, StreakParty, useSqlStreak } from './Streaks';
export type Scores = Record<number, number>;
export function useScores() {
  return usePreference<Scores>(
    'j277.scores',
    {},
    (v): v is Scores =>
      !!v && typeof v === 'object' && Object.values(v).every(Number.isInteger),
  );
}
export default function Workbook() {
  const n = Number(useParams().number || 1) - 1;
  const task = workbook[n];
  const [scores, set] = useScores(),
    session = useLearning(),
    streak = useSqlStreak();
  const [answers, change] = usePreference<string[]>(
    'j277.answers',
    [],
    Array.isArray,
  );
  const [message, show] = useState('');
  useEffect(() => show(''), [n]);
  const update = (i: number, value: string) =>
    change((prev) => {
      const a = [...prev];
      a[i] = value;
      return a;
    });
  const score = Object.values(scores).reduce((a, b) => a + b, 0);
  if (!task) return <Link to="/sqlcraft/challenges">Back to challenges</Link>;
  function submit(
    points: number,
    sql: string,
    feedback?: string,
    hints?: number,
  ) {
    if (n === 7 && !answers[4]?.trim()) {
      show('Enter your explanation and submit again.');
      return;
    }
    show(
      points +
        ' marks awarded by SQLite.' +
        (n === 7 ? ' Two explanation marks require teacher assessment.' : ''),
    );
    const full = n === 7 ? 2 : marks[n];
    streak.attempt(points === full, scores[n] === full);
    set((p) => ({ ...p, [n]: Math.max(p[n] || 0, points) }));
    void recordTask(session, 'j277', String(n + 1), {
      answer: sql,
      feedback,
      hints,
      points,
      complete:
        points === (n === 7 ? 2 : marks[n]) &&
        (n !== 7 || !!answers[4]?.trim()),
    });
  }
  return (
    <>
      <div className="sql-row">
        <strong>{workbookTitle}</strong>
        <span>
          Q{n + 1} of 8 · {task.level} · {marks[n]} marks
        </span>
        <progress value={score} max={24} />
        <strong>{score}/24 · 2 teacher assessed</strong>
        <StreakBar streak={streak} />
        <Link to="/sqlcraft/challenges">Exit challenge</Link>
      </div>
      <StreakParty
        streak={streak}
        next={n < 7 ? '/sqlcraft/j277/' + (n + 2) : undefined}
      />
      <div className="sql-tools numbers">
        {n > 0 && (
          <Link to={'/sqlcraft/j277/' + n} relative="path">
            Previous
          </Link>
        )}
        {marks.map((m, i) => (
          <Link
            key={i}
            aria-current={n === i ? 'step' : undefined}
            to={'/sqlcraft/j277/' + (i + 1)}
          >
            {scores[i] === (i === 7 ? 2 : m) ? '✓ ' : ''}
            {i + 1}
          </Link>
        ))}
        {n < 7 && <Link to={'/sqlcraft/j277/' + (n + 2)}>Next question</Link>}
        <small>Music Library · Workbook RnB is R&amp;B here.</small>
      </div>
      {!n ? (
        <section className="sql-content">
          <h2>{task.title}</h2>
          <p>{task.output}</p>
          <p>
            Inspect the canonical Music Library in the{' '}
            <Link to="/sqlcraft">workspace</Link>. The workbook extract has been
            replaced with the full starter table.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const points = identify(answers);
              submit(points, answers.slice(0, 4).join(' / '));
              show(
                points +
                  '/2 marks. ' +
                  (points < 2
                    ? 'Check the schema and count records without the header.'
                    : 'Correct.'),
              );
            }}
          >
            {[
              'Table name',
              'Number of columns',
              'Three column names, separated by commas',
              'Number of records',
            ].map((s, i) => (
              <label key={s}>
                {s}
                <input
                  required
                  value={answers[i] ?? ''}
                  onChange={(e) => update(i, e.target.value)}
                />
              </label>
            ))}
            <button className="sql-primary">Submit answer</button>
            <p role="status">{message}</p>
          </form>
          <details>
            <summary>
              Cinema database theory · Teacher assessed separately
            </summary>
            <p>
              A cinema booking system stores customers, movies, showtimes,
              tickets and payments.
            </p>
            {[
              'Explain abstraction and how it helps focus on relevant data (3 marks).',
              'Describe decomposition into smaller tables (3 marks).',
              'Apply decomposition. List suitable table names and example fields (4 marks).',
            ].map((s, i) => (
              <label key={s}>
                {s}
                <textarea
                  value={answers[i + 5] ?? ''}
                  onChange={(e) => update(i + 5, e.target.value)}
                />
              </label>
            ))}
          </details>
        </section>
      ) : (
        <>
          {n === 7 && (
            <label>
              Explain why Jake’s query may return incorrect results{' '}
              <input
                value={answers[4] ?? ''}
                onChange={(e) => update(4, e.target.value)}
              />
            </label>
          )}
          {message && <small role="status">{message}</small>}
          <Workspace
            key={task.id}
            challenge={task}
            previouslyAttempted={n in scores}
            onAttempt={(correct, sql, feedback, hints) =>
              submit(
                correct ? (n === 7 ? 2 : marks[n]) : 0,
                sql + (n === 7 ? '\nExplanation: ' + (answers[4] ?? '') : ''),
                feedback,
                hints,
              )
            }
          />
        </>
      )}
    </>
  );
}
