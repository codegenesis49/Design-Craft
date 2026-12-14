import { useEffect, useState, lazy, Suspense } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import {
  PanelLeft,
  FolderKanban,
  CheckCircle,
  Play,
  Circle,
  Sun,
  Moon,
  ArrowLeft,
} from 'lucide-react';
import { useWorkspace } from '../data/workspace';
import { home, useLearning } from './session';
import { recordTask } from './record';
import { projects, success } from './workbook';
import { useWork, stages, type Brief } from './model';
import { plan, required, verify, queries } from './require';
import { Connection } from './Connection';
import { Testing, Feedback } from './Testing';
import { Studio, useTheme } from './Forms';
import { Backend } from './formcraft/Backend';
import { useCatalog } from './formcraft/useCatalog';
import { projectDatabase, type Design } from './formcraft/design';
import type { Work } from './model';

function ProjectBackend({
  work,
  save,
}: {
  work: Work;
  save: (patch: Partial<Work>) => void;
}) {
  const { database: store } = useWorkspace();
  const { catalog, refresh } = useCatalog(store);
  const [params] = useSearchParams();
  const design = work.form as unknown as Design | undefined;
  return (
    <Backend
      key={params.get('owner') ?? 'backend'}
      work={{ form: design }}
      save={({ form }) =>
        save({ form: form as unknown as Work['form'], connection: undefined })
      }
      store={store}
      catalog={catalog}
      refresh={() => void refresh()}
      database={work.database || projectDatabase(design)}
      initial={{
        owner: params.get('owner') ?? undefined,
        event: params.get('event') ?? undefined,
      }}
    />
  );
}
import '../sqlcraft/learning.css';
const SQL = lazy(() => import('../sqlcraft/SQLCraft'));
const launch = [
  '',
  'formcraft',
  'formcraft',
  'formcraft',
  'sqlcraft',
  'connections',
  'formcraft',
  'testing',
  'sqlcraft',
  '',
];
const labels: Record<string, string> = {
  brief: 'Brief',
  formcraft: 'FormCraft',
  sqlcraft: 'SQLCraft',
  connections: 'Connections',
  backend: 'Backend',
  testing: 'Testing',
};
export function Guided({ id }: { id: string }) {
  const project = projects.find((p) => p.id === id);
  return project ? (
    <Workspace key={id} p={project} />
  ) : (
    <Link to="/projects">Project unavailable. Open library</Link>
  );
}
function Workspace({ p }: { p: Brief }) {
  const { work: w, save, error } = useWork(p.id, p.title);
  const session = useLearning(),
    { database } = useWorkspace();
  const [theme, toggle] = useTheme(),
    [collapsed, collapse] = useState(window.innerWidth < 1024);
  const { pathname } = useLocation(),
    [params] = useSearchParams(),
    navigate = useNavigate();
  const [, , , tab = 'brief', num] = pathname.split('/');
  const step =
    tab === 'task' && stages[Number(num) - 1]
      ? Number(num) - 1
      : tab === 'brief'
        ? 0
        : w.step;
  const [notice, show] = useState(''),
    [busy, setBusy] = useState(false);
  const root = '/project/' + p.id,
    task = (i: number) => root + '/task/' + (i + 1);
  const completed = w.done.includes(step);
  const rows = required(p, w, step);
  const changeLevel = (level: string) => {
    if (
      level !== w.level &&
      (!w.updated ||
        confirm(
          'Change pathway? Keep the form and database, but reset the checklist and test plan.',
        ))
    )
      save({ level, done: [], tests: undefined, submitted: undefined });
  };
  useEffect(() => {
    show('');
    if (step !== w.step || !w.updated) save({ step });
    if (window.innerWidth < 1024) collapse(true);
  }, [pathname]);
  useEffect(() => {
    const narrow = window.matchMedia('(max-width:1023px)');
    const resize = () => collapse(narrow.matches);
    narrow.addEventListener('change', resize);
    return () => narrow.removeEventListener('change', resize);
  }, []);
  async function check(submit = false) {
    setBusy(true);
    show('');
    try {
      if (submit && w.done.filter((i) => i !== 9).length !== 9)
        throw Error('Finish the other nine stages before submitting.');
      for (const i of submit ? stages.map((_, i) => i) : [step]) {
        const reason = await verify(database, p, w, i);
        if (reason) {
          save({ done: w.done.filter((t) => t !== i), submitted: undefined });
          throw Error(stages[i] + '. ' + reason);
        }
      }
      const done = Array.from(new Set([...w.done, step]));
      save({ done, submitted: submit ? Date.now() : w.submitted });
      const evidence = {
        complete: true,
        feedback:
          step === 7
            ? w.tests?.length + ' tests passed'
            : step === 9
              ? 'Peer feedback and evaluation recorded'
              : stages[step],
      };
      await recordTask(session, p.id, String(step + 1), evidence);
      show(
        submit
          ? session.visitor?.ticket
            ? 'Submission recorded locally. Check assigned work for sync status.'
            : 'Final version saved locally. No teacher is linked.'
          : 'Requirements met.',
      );
      if (!step) navigate(task(1));
    } catch (e) {
      show((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const tool = launch[step],
    form = tab === 'formcraft',
    sql = tab === 'sqlcraft';
  const title = (i: number) =>
    i === 1 && p.id === 'canteen' ? 'Design order screen' : stages[i];
  return (
    <div className="platform project-lab" data-theme={theme}>
      <header className="lab-bar">
        <button
          className="icon-btn"
          aria-label="Toggle requirements"
          aria-expanded={!collapsed}
          onClick={() => collapse(!collapsed)}
        >
          <PanelLeft />
        </button>
        <strong>
          <FolderKanban size={18} /> {p.title}
        </strong>
        <small>Guided project</small>
        <span className="project-count">
          {w.done.length} of 10 stages completed
          <progress
            aria-label="Completed stages"
            value={w.done.length}
            max={10}
          />
        </span>
        <small role="status">
          {error || (w.updated ? 'Saved in browser' : 'Opening…')}
        </small>
        <button
          className="icon-btn"
          aria-label="Switch theme"
          onClick={() => toggle(theme === 'dark' ? 'light' : 'dark')}
        >
          {theme === 'dark' ? <Sun /> : <Moon />}
        </button>
        <Link to={home(session.user, session.visitor) || '/'}>
          Exit project
        </Link>
        <Link to="/">ITCraft Lab</Link>
      </header>
      <div className="project-body" data-collapsed={collapsed}>
        <aside aria-label="Project requirements">
          <h2 className="overline">Project requirements</h2>
          {stages.map((_, i) => {
            const Icon = w.done.includes(i)
              ? CheckCircle
              : step === i
                ? Play
                : Circle;
            return (
              <Link
                title={title(i)}
                key={i}
                to={task(i)}
                aria-current={step === i ? 'step' : undefined}
                data-done={w.done.includes(i)}
              >
                <Icon size={16} />
                <span>
                  {i + 1}. {title(i)}
                  <small>
                    {labels[launch[i]] ?? 'Project'}{' '}
                    {w.done.includes(i) && ' · Complete'}
                  </small>
                </span>
              </Link>
            );
          })}
        </aside>
        <div className="project-main">
          <nav aria-label="Project tools">
            {Object.entries(labels).map(([key, label]) => (
              <Link
                key={key}
                aria-current={
                  tab === key ||
                  (key === 'brief' && tab === 'task' && step === 0)
                    ? 'page'
                    : undefined
                }
                to={key === 'brief' ? task(0) : root + '/' + key}
              >
                {label}
              </Link>
            ))}
            {tab !== 'task' && tab !== 'brief' && (
              <Link to={task(step)}>
                <ArrowLeft size={14} /> Back to Project
              </Link>
            )}
            {sql && <Link to={root + '/formcraft'}>Back to FormCraft</Link>}
          </nav>
          {form ? (
            <Studio
              work={w}
              save={save}
              connections={root + '/connections'}
              backend={root + '/backend'}
              select={params.get('select')}
              theme={theme}
            />
          ) : sql ? (
            <div className="sql-app" data-theme={theme}>
              <Suspense fallback="Loading SQLCraft…">
                <SQL
                  target={params.get('db') || w.database}
                  targetTable={params.get('table') || w.table}
                  suggested={p.db}
                  onSelect={(database, table) => save({ database, table })}
                  onQuery={(sql) =>
                    save({
                      queries: [
                        sql,
                        ...(w.queries ?? []).filter((q) => q !== sql),
                      ].slice(0, 20),
                    })
                  }
                />
              </Suspense>
            </div>
          ) : (
            <main className="learning lab-content">
              {tab === 'connections' ? (
                <Connection
                  work={w}
                  save={save}
                  sql={root + '/sqlcraft'}
                  studio={root + '/formcraft'}
                />
              ) : tab === 'backend' ? (
                <ProjectBackend work={w} save={save} />
              ) : tab === 'testing' ? (
                <Testing work={w} save={save} theme={theme} p={p} />
              ) : (
                <>
                  <div className="overline">
                    Step {step + 1} of 10 · {w.level}
                    {[4, 5, 6, 8].includes(step)
                      ? ' · Integrated extension'
                      : ''}
                  </div>
                  {step !== 9 && <h1>{title(step)}</h1>}
                  {!step && (
                    <>
                      <article className="panel">
                        <h2>{p.title}</h2>
                        <p>{p.brief}</p>
                        <p>
                          Build and test a mobile form in FormCraft. Connect it
                          to a database designed in SQLCraft. Use only fictional
                          identities, contact details, passwords and payment
                          values.
                        </p>
                        <div className="chips">
                          {Object.keys(p.levels).map((l) => (
                            <button
                              aria-pressed={w.level === l}
                              key={l}
                              onClick={() => changeLevel(l)}
                            >
                              {l}
                            </button>
                          ))}
                        </div>
                      </article>
                      <article className="panel">
                        <h2>Success criteria</h2>
                        <ul>
                          {success.map((s) => (
                            <li key={s}>{s}</li>
                          ))}
                        </ul>
                      </article>
                    </>
                  )}
                  {step >= 1 && step <= 3 && (
                    <section className="panel scroll">
                      <h2>Requirements</h2>
                      <p>
                        Use the exact field labels on the first screen. Use a
                        password control for simulated passwords. Add a Submit
                        button for the integrated workflow.
                      </p>
                      <table>
                        <thead>
                          <tr>
                            {[
                              'Status',
                              'Field',
                              'Control',
                              'Data type',
                              'Requirement',
                            ].map((s) => (
                              <th key={s}>{s}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map(({ row, ok }) => (
                            <tr key={row[0]}>
                              <td>{ok ? '✓ Met' : 'Pending'}</td>
                              {row.map((v, i) => (
                                <td key={i}>{v}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {!rows.length && (
                        <p>
                          Extension for this pathway · Enable review before
                          submit on one input.
                        </p>
                      )}
                      <p>
                        For time masks use 00:00. Use a fictional source for
                        manual checks.
                      </p>
                    </section>
                  )}
                  {step === 4 && (
                    <section className="panel">
                      <h2>Requirements</h2>
                      <p>
                        Create {p.db} and a table named {p.table}. Add an
                        INTEGER primary key, then plan the following fields.
                      </p>
                      <table>
                        <thead>
                          <tr>
                            <th>Column</th>
                            <th>SQLite type</th>
                          </tr>
                        </thead>
                        <tbody>
                          {plan(p, w)
                            .filter(
                              (r) => !/confirm|password|submit/i.test(r[0]),
                            )
                            .map(([name, , type]) => (
                              <tr key={name}>
                                <td>{name.replace(/[^a-zA-Z]/g, '')}</td>
                                <td>
                                  {type === 'Integer'
                                    ? 'INTEGER'
                                    : type === 'Currency'
                                      ? 'REAL'
                                      : 'TEXT'}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </section>
                  )}
                  {step === 5 && (
                    <Connection work={w} save={save} sql={root + '/sqlcraft'} studio={root + '/formcraft'} />
                  )}
                  {step === 6 && (
                    <section className="panel">
                      <h2>Requirements</h2>
                      <p>
                        Add a second screen named Welcome with a greeting.
                        Configure the starting screen’s button to validate the
                        form, insert a record, then navigate to Welcome. Check
                        that invalid input prevents navigation.
                      </p>
                    </section>
                  )}
                  {step === 7 && (
                    <Testing p={p} work={w} save={save} theme={theme} />
                  )}
                  {step === 8 && (
                    <article className="panel">
                      <h2>Requirements</h2>
                      <p>
                        Use Preview to submit fictional examples including
                        records inside and outside the requested filters. Run
                        these queries in your project database.
                      </p>
                      <ol>
                        {queries(p, w).map(([q]) => (
                          <li key={q}>{q}</li>
                        ))}
                      </ol>
                    </article>
                  )}
                  {step === 9 && <Feedback work={w} save={save} />}
                  {tool && !['connections', 'testing'].includes(tool) && (
                    <Link className="action primary" to={root + '/' + tool}>
                      Open {labels[tool]}
                    </Link>
                  )}
                  <footer className="sticky actions">
                    {step > 0 && <Link to={task(step - 1)}>Previous task</Link>}
                    <span>{completed ? 'Completed' : 'In progress'}</span>
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => check(step === 9)}
                    >
                      {step === 0
                        ? 'Start building'
                        : step === 9
                          ? 'Submit project'
                          : 'Check requirements'}
                    </button>
                    {step < 9 && <Link to={task(step + 1)}>Next task</Link>}
                    <strong role="status">{notice}</strong>
                  </footer>
                </>
              )}
            </main>
          )}
        </div>
      </div>
    </div>
  );
}
