import Workbook, { useScores } from './Workbook';
import { workbookTitle } from './year11';
import { useLearning, home } from '../learning/session';
import { recordTask } from '../learning/record';
import { Suspense, useState } from 'react';
import { lazyPage } from '../shared/updates';
import {
  NavLink,
  Link,
  Navigate,
  Route,
  Routes,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  ChartNoAxesColumn,
  Database,
  Sprout,
  Layers,
  Medal,
  CircleCheck,
  Moon,
  Sun,
  Terminal,
  Trophy,
  CircleHelp,
} from 'lucide-react';
import {
  challenges,
  levelNotes,
  levels,
  pathway,
  scenarios,
} from './challenges';
import { databases } from './databases';
import { lessons, glossary } from './lessons';
import { ColourMenu } from '../reading/colour';
import { usePreference, validActivity, type Activity } from './preferences';
import { StreakBar, StreakParty, useSqlStreak } from './Streaks';
import './learning.css';

const Workspace = lazyPage(() => import('./Workspace'));
const Studio = lazyPage(() => import('./SQLCraft'));

const root = '/sqlcraft';
const links = [
  ['/sandbox', 'Workspace', Terminal],
  ['/learn', 'Learn', BookOpen],
  ['/challenges', 'Challenges', Trophy],
  ['/progress', 'Progress', ChartNoAxesColumn],

  ['/help', 'Help', CircleHelp],
] as const;
const isTheme = (value: unknown): value is 'light' | 'dark' =>
  value === 'light' || value === 'dark';
const challengePath = (id: number) => root + '/challenges/' + id;

function ChallengePage({
  activity,
  update,
}: {
  activity: Activity;
  update: (id: number, change: 'hint' | boolean) => void;
}) {
  const { id } = useParams();
  const context = useLearning();
  const streak = useSqlStreak();
  const position = pathway.findIndex((item) => String(item.id) === id);
  const task = pathway[position];
  if (!task) return <Navigate to={root + '/challenges'} replace />;
  const previous = pathway[position - 1],
    next = pathway[position + 1];
  return (
    <>
      <div className="sql-row">
        <Link to={root + '/challenges'}>All challenges</Link>
        <progress
          aria-label="Challenge progress"
          value={challenges.filter((t) => activity[t.id]?.complete).length}
          max={challenges.length}
        />
        <span>
          Question {position + 1} of {pathway.length} · 1 mark · {task.level} ·{' '}
          {activity[task.id]?.complete ? 'Completed' : 'In progress'}
        </span>
        <div className="sql-tools">
          <StreakBar streak={streak} />
          {previous && (
            <Link to={challengePath(previous.id)}>Previous challenge</Link>
          )}
          {next && <Link to={challengePath(next.id)}>Next challenge</Link>}
        </div>
      </div>
      <Workspace
        key={task.id}
        challenge={task}
        number={position + 1}
        scenario={scenarios[task.id - 1]}
        next={next && challengePath(next.id)}
        previouslyAttempted={!!activity[task.id]?.attempts}
        onHint={() => update(task.id, 'hint')}
        onAttempt={(complete, answer, feedback, hints) => {
          streak.attempt(complete, !!activity[task.id]?.complete);
          update(task.id, complete);
          void recordTask(context, 'sql', String(task.id), {
            complete,
            answer,
            feedback,
            hints,
            points: Number(complete),
          });
        }}
      />
      <StreakParty streak={streak} next={next && challengePath(next.id)} />
    </>
  );
}

function Pathway({
  activity,
  progress = false,
}: {
  activity: Activity;
  progress?: boolean;
}) {
  const [filter, setFilter] = useState('All Challenges'),
    [levelFilter, levelSet] = useState('All');
  const [scores] = useScores();
  const streak = useSqlStreak();
  const total = Object.values(scores).reduce((a, b) => a + b, 0);
  const completed = challenges.filter((task) => activity[task.id]?.complete);
  const attempts = Object.values(activity).reduce(
    (sum, entry) => sum + entry.attempts,
    0,
  );
  const hintCount = Object.values(activity).reduce(
    (sum, entry) => sum + entry.hints,
    0,
  );
  const attempted = challenges.filter(
    (task) => activity[task.id]?.attempts,
  ).length;
  const current =
    pathway.find((task) => !activity[task.id]?.complete)?.level ?? 'Advanced';
  return (
    <section className="sql-content">
      <div className="sql-row">
        <h1>{progress ? 'Your progress' : 'SQL Challenges'}</h1>
        <StreakBar streak={streak} best={progress} />
      </div>
      {progress && (
        <>
          <p>
            {completed.length} of {challenges.length} completed (
            {Math.round((100 * completed.length) / challenges.length)}%) ·{' '}
            {attempted} attempted · {attempts} total attempts · {hintCount}{' '}
            hints used
          </p>
          <p>
            Current mastery level: {current}. Progress is saved in this browser
            on this device.
          </p>
          {completed.length > 0 && (
            <p>
              Topics mastered:{' '}
              {[...new Set(completed.map((task) => task.concept))].join(', ')}.
            </p>
          )}
        </>
      )}
      {!progress && (
        <>
          <p>
            Start with the GCSE track: SELECT, FROM and WHERE questions on
            different tables. Intermediate and Advanced go beyond GCSE.
          </p>
          <div className="sql-tools">
            {['All Challenges', 'Assigned', 'In Progress', 'Completed'].map(
              (s) => (
                <button
                  key={s}
                  aria-pressed={filter === s}
                  onClick={() => setFilter(s)}
                >
                  {s}
                </button>
              ),
            )}
            <select
              aria-label="Difficulty"
              value={levelFilter}
              onChange={(e) => levelSet(e.target.value)}
            >
              {['All', ...levels].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          {filter === 'Assigned' ? (
            <Link to="/dashboard/classwork">Open assigned classwork</Link>
          ) : (
            (filter === 'All Challenges' ||
              (filter === 'Completed' && total === 22) ||
              (filter === 'In Progress' &&
                total < 22 &&
                Object.keys(scores).length > 0)) && (
              <article className="sql-task">
                <h2>
                  <Trophy size={18} /> {workbookTitle}
                </h2>
                <p>
                  Music Library · Mixed difficulty · 8 questions · {total}/24
                  marks
                </p>
                <Link
                  to={
                    '/sqlcraft/j277/' +
                    (Array.from({ length: 8 }, (_, i) => i + 1).find(
                      (n) => !scores[n - 1],
                    ) ?? 8)
                  }
                >
                  {Object.keys(scores).length ? 'Continue' : 'Start'} challenge
                </Link>
              </article>
            )
          )}
        </>
      )}
      {levels.map((level, index) => {
        const LevelIcon = [BookOpen, Sprout, Layers, Trophy][index];
        const items = challenges.filter(
          (task) =>
            task.level === level &&
            (levelFilter === 'All' || level === levelFilter) &&
            (filter === 'All Challenges' ||
              (filter === 'Completed' && activity[task.id]?.complete) ||
              (filter === 'In Progress' &&
                activity[task.id]?.attempts &&
                !activity[task.id]?.complete)),
        );
        if (!items.length) return null;
        const count = items.filter(
          (task) => activity[task.id]?.complete,
        ).length;
        return (
          <section className="sql-pathway" key={level}>
            <h2 className="sql-icon-label">
              <LevelIcon
                size={17}
                aria-hidden="true"
                className="sql-icon-accent"
              />{' '}
              {level}{' '}
              <small>
                {count}/{items.length} complete
              </small>
              {count === items.length && (
                <span className="sql-achievement">
                  <Medal size={16} aria-hidden="true" /> Level mastered
                </span>
              )}
            </h2>
            <progress
              value={count}
              max={items.length}
              aria-label={level + ' completion'}
            />
            <p className="sql-level-note">{levelNotes[level]}</p>
            <ol start={pathway.indexOf(items[0]) + 1}>
              {items.map((task) => (
                <li key={task.id}>
                  <Link to={challengePath(task.id)}>{task.title}</Link>
                  <small>{task.concept} · 1 mark</small>
                  <small>
                    {activity[task.id]?.complete ? (
                      <span className="sql-icon-label sql-success">
                        <CircleCheck size={14} aria-hidden="true" /> Completed
                      </span>
                    ) : activity[task.id]?.attempts ? (
                      'Attempted'
                    ) : (
                      ''
                    )}
                  </small>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </section>
  );
}

function Learn() {
  const [selected, setSelected] = useState(lessons[0].id);
  const lesson = lessons.find((item) => item.id === selected)!;
  const data = databases[lesson.database].tables.find(
    (table) => table.name === lesson.table,
  )!;
  return (
    <section className="sql-content">
      <h1>Learn SQL</h1>
      <label>
        Topic{' '}
        <select
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
        >
          {lessons.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </select>
      </label>
      <h2>{lesson.title}</h2>
      <p>{lesson.objective}</p>
      <p>
        <strong>Key vocabulary</strong> {lesson.vocabulary}
      </p>
      <h3>I do · Worked example</h3>
      <pre>{lesson.example}</pre>
      <p>{lesson.explanation}</p>
      <details>
        <summary>Syntax and common mistake</summary>
        <pre>{lesson.syntax}</pre>
        <p>{lesson.mistake}</p>
      </details>
      <details>
        <summary>Sample records from {lesson.table}</summary>
        <div className="sql-scroll">
          <table>
            <thead>
              <tr>
                {data.fields
                  .split(/, (?=[A-Z]\w* (?:INTEGER|TEXT|REAL|DATE|BOOLEAN))/)
                  .map((field) => (
                    <th key={field}>{field.split(' ')[0]}</th>
                  ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.slice(0, 3).map((row, i) => (
                <tr key={i}>
                  {row.map((value, j) => (
                    <td key={j}>{value ?? 'NULL'}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <h3>We do · Guided practice</h3>
      <p>{lesson.guided}</p>
      <Link
        to={root + '/sandbox?' + new URLSearchParams({ lesson: lesson.id })}
      >
        Open example in Workspace
      </Link>
      <h3>You do · Independent practice</h3>
      <p>{lesson.independent}</p>
      <Link
        to={
          root +
          '/sandbox?' +
          new URLSearchParams({ lesson: lesson.id, independent: '1' })
        }
      >
        Start with a blank editor
      </Link>
      <h3>Check your understanding</h3>
      <p>{lesson.question}</p>
      <details>
        <summary>Reveal answer</summary>
        <p>{lesson.answer}</p>
      </details>
    </section>
  );
}

function Sandbox() {
  const [params] = useSearchParams();
  const lesson = lessons.find((item) => item.id === params.get('lesson'));
  return (
    <Studio
      key={params.toString()}
      target={params.get('db') || undefined}
      targetTable={params.get('table') || undefined}
      initialDatabase={lesson?.database}
      initialQuery={params.has('independent') ? '' : lesson?.example}
    />
  );
}
function Help() {
  return (
    <section className="sql-content">
      <h1>SQL reference</h1>
      <p>
        Use the reference alongside Workspace and Challenges. SQLite stores
        Boolean values as integers, 0 for false and 1 for true.
      </p>
      {lessons.map((lesson) => (
        <details key={lesson.id}>
          <summary>{lesson.title}</summary>
          <p>{lesson.objective}</p>
          <pre>{lesson.syntax}</pre>
          <pre>{lesson.example}</pre>
          <p>{lesson.explanation}</p>
          <p>
            <strong>Common mistake</strong> {lesson.mistake}
          </p>
          <p>{lesson.vocabulary}</p>
        </details>
      ))}
      <h2>Classroom vocabulary</h2>
      <dl>
        {glossary.map(([term, definition]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{definition}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function LearningApp() {
  const { user, visitor } = useLearning();
  const back = home(user, visitor);
  const [params] = useSearchParams();
  const form = params.get('form');
  const [theme, setTheme] = usePreference('sqlcraft.theme.v3', 'light', isTheme);
  const [activity, setActivity] = usePreference<Activity>(
    'sqlcraft.activity.v2',
    {},
    validActivity,
  );
  function update(id: number, change: 'hint' | boolean) {
    setActivity((previous) => {
      const current = previous[id] ?? {
        attempts: 0,
        hints: 0,
        complete: false,
      };
      return {
        ...previous,
        [id]: {
          attempts: current.attempts + (change === 'hint' ? 0 : 1),
          hints: current.hints + (change === 'hint' ? 1 : 0),
          complete: current.complete || change === true,
        },
      };
    });
  }
  return (
    <div className="sql-app" data-theme={theme}>
      <header className="sql-header">
        <NavLink className="sql-brand" to={root + '/sandbox'}>
          <Database size={18} /> SQLCraft
        </NavLink>
        <nav aria-label="SQLCraft navigation">
          {links.map(([path, title, Icon]) => (
            <NavLink key={path} end={!path} to={root + path}>
              <Icon size={15} /> {title}
            </NavLink>
          ))}
        </nav>
        <ColourMenu
          className=""
          size={15}
          dark={theme === 'dark'}
          onPick={() => setTheme('light')}
        />
        <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}{' '}
          {theme === 'dark' ? 'Light theme' : 'Dark theme'}
        </button>
        {form?.startsWith('/formcraft/') && (
          <Link to={form}>Back to FormCraft</Link>
        )}
        {back !== '/' && <Link to={back}>Dashboard</Link>}
        <Link to="/">
          <ArrowLeft size={15} /> ITCraft Lab
        </Link>
      </header>
      <main className="sql-main">
        <Suspense fallback={<p role="status">Loading workspace…</p>}>
          <Routes>
            <Route
              index
              element={<Navigate to={root + '/sandbox'} replace />}
            />
            <Route path="learn" element={<Learn />} />
            <Route path="sandbox" element={<Sandbox />} />
            <Route
              path="challenges"
              element={<Pathway activity={activity} />}
            />
            <Route
              path="challenges/:id"
              element={<ChallengePage activity={activity} update={update} />}
            />
            <Route
              path="progress"
              element={<Pathway activity={activity} progress />}
            />
            <Route path="studio" element={<Sandbox />} />
            <Route path="j277/:number" element={<Workbook />} />
            <Route path="help" element={<Help />} />
            <Route
              path="*"
              element={<Navigate to={root + '/sandbox'} replace />}
            />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}
