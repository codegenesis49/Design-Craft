import { lazy, Suspense, useState } from 'react';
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
  House,
  Moon,
  Sun,
  Terminal,
  Trophy,
  CircleHelp,
} from 'lucide-react';
import { challenges, levels, scenarios } from './challenges';
import { databases } from './databases';
import { lessons, glossary } from './lessons';
import { usePreference, validActivity, type Activity } from './preferences';
import './learning.css';

const Workspace = lazy(() => import('./Workspace'));
const Studio = lazy(() => import('./SQLCraft'));

const root = '/sqlcraft';
const links = [
  ['', 'Home', House],
  ['/learn', 'Learn', BookOpen],
  ['/challenges', 'Challenges', Trophy],
  ['/sandbox', 'Sandbox', Terminal],
  ['/progress', 'Progress', ChartNoAxesColumn],
  ['/studio', 'Database Studio', Database],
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
  const task = challenges.find((item) => String(item.id) === id);
  if (!task) return <Navigate to={root + '/challenges'} replace />;
  return (
    <>
      <div className="sql-row">
        <Link to={root + '/challenges'}>All challenges</Link>
        <span>
          {task.level} ·{' '}
          {activity[task.id]?.complete ? 'Completed' : 'In progress'}
        </span>
        <div className="sql-tools">
          {task.id > 1 && (
            <Link to={challengePath(task.id - 1)}>Previous challenge</Link>
          )}
          {task.id < challenges.length && (
            <Link to={challengePath(task.id + 1)}>Next challenge</Link>
          )}
        </div>
      </div>
      <p className="sql-brief">
        {scenarios[task.id - 1]} Use {databases[task.database].title} to practise {task.concept}.
      </p>
      <Workspace
        key={task.id}
        challenge={task}
        previouslyAttempted={!!activity[task.id]?.attempts}
        onHint={() => update(task.id, 'hint')}
        onAttempt={(complete) => update(task.id, complete)}
      />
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
    challenges.find((task) => !activity[task.id]?.complete)?.level ??
    'Advanced';
  return (
    <section className="sql-content">
      <h1>{progress ? 'Your progress' : 'SQL challenges'}</h1>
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
      {levels.map((level) => {
        const items = challenges.filter((task) => task.level === level);
        const count = items.filter(
          (task) => activity[task.id]?.complete,
        ).length;
        return (
          <section className="sql-pathway" key={level}>
            <h2>
              {level}{' '}
              <small>
                {count}/{items.length} complete
              </small>
            </h2>
            <progress
              value={count}
              max={items.length}
              aria-label={level + ' completion'}
            />
            <ol start={items[0].id}>
              {items.map((task) => (
                <li key={task.id}>
                  <Link to={challengePath(task.id)}>{task.title}</Link>
                  <small>
                    {activity[task.id]?.complete
                      ? 'Completed'
                      : activity[task.id]?.attempts
                        ? 'Attempted'
                        : ''}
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
        Open example in Sandbox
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
    <>
      <div className="sql-row">
        <h1>Sandbox</h1>
        <Link to={root + '/help'}>SQL reference</Link>
      </div>
      <Workspace
        key={params.toString()}
        initialDatabase={lesson?.database}
        initialQuery={params.has('independent') ? '' : lesson?.example}
      />
    </>
  );
}

function Help() {
  return (
    <section className="sql-content">
      <h1>SQL reference</h1>
      <p>
        Use the reference alongside Sandbox and Challenges. SQLite stores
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
  const [theme, setTheme] = usePreference('sqlcraft.theme.v2', 'dark', isTheme);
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
  const next = challenges.find((task) => !activity[task.id]?.complete);
  return (
    <div className="sql-app" data-theme={theme}>
      <header className="sql-header">
        <NavLink className="sql-brand" to={root}>
          <Database size={18} /> SQLCraft
        </NavLink>
        <nav aria-label="SQLCraft navigation">
          {links.map(([path, title, Icon]) => (
            <NavLink key={path} end={!path} to={root + path}>
              <Icon size={15} /> {title}
            </NavLink>
          ))}
        </nav>
        <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}{' '}
          {theme === 'dark' ? 'Light theme' : 'Dark theme'}
        </button>
        <Link to="/">
          <ArrowLeft size={15} /> DesignCraft
        </Link>
      </header>
      <main className="sql-main">
        <Suspense fallback={<p role="status">Loading workspace…</p>}>
          <Routes>
            <Route
              index
              element={
                <section className="sql-home">
                  <h1>Learn SQL by querying real databases</h1>
                  <p>
                    Explore eight practice databases, learn how queries work,
                    and work through 30 challenges.
                  </p>
                  <ul>
                    <li>
                      <Link to={root + '/learn'}>Start a lesson</Link>
                      <p>Follow a worked example and try a query yourself.</p>
                    </li>
                    <li>
                      <Link
                        to={next ? challengePath(next.id) : root + '/progress'}
                      >
                        {next?.id === 1
                          ? 'Start the first challenge'
                          : next
                            ? 'Continue challenges'
                            : 'Review your progress'}
                      </Link>
                      <p>Practise retrieval, filtering, grouping and joins.</p>
                    </li>
                    <li>
                      <Link to={root + '/sandbox'}>Open Sandbox</Link>
                      <p>
                        Explore fictional databases and visualise simple
                        queries.
                      </p>
                    </li>
                  </ul>
                </section>
              }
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
            <Route path="studio" element={<Studio />} />
            <Route path="help" element={<Help />} />
            <Route path="*" element={<Navigate to={root} replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}
