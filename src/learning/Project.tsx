import { useEffect, useState, Suspense } from 'react';
import { lazyPart } from '../shared/updates';
import {
  Link,
  NavLink,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import { ColourMenu } from '../reading/colour';
import { Database, LayoutTemplate, Moon, Sun } from 'lucide-react';
import { useWorkspace } from '../data/workspace';
import { home, useLearning } from './session';
import { recordTask } from './record';
import { projects } from './workbook';
import { ChallengeBrief } from './ChallengeBrief';
import { useWork, stages, type Brief } from './model';
import { stillMet, verify } from './require';
import { Connection } from './Connection';
import { Testing, Feedback } from './Testing';
import { Studio, useTheme } from './Forms';
import { Backend } from './formcraft/Backend';
import { ProjectGuide } from './formcraft/ProjectGuide';
import { stageTools } from './formcraft/projectGuides';
import { useCatalog } from './formcraft/useCatalog';
import { projectDatabase, type Design } from './formcraft/design';
import type { Work } from './model';
import '../sqlcraft/learning.css';
const SQL = lazyPart(() => import('../sqlcraft/SQLCraft'));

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

export function Guided({ id }: { id: string }) {
  const project = projects.find((p) => p.id === id);
  return project ? (
    <Workspace key={id} p={project} />
  ) : (
    <Link to="/projects">Project unavailable. Open library</Link>
  );
}
// Same layout as a FormCraft challenge: the FormCraft navigation, the form bar,
// then the task card beside whichever tool the learner is using.
function Workspace({ p }: { p: Brief }) {
  const { work: w, save: store, error } = useWork(p.id, p.title);
  const session = useLearning(),
    { database } = useWorkspace();
  const [theme, toggle] = useTheme(),
    [guideOpen, setGuideOpen] = useState(true);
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
  // A stage opens its own tool; the tabs open a tool without leaving the stage.
  const tool = tab === 'task' || tab === 'brief' ? stageTools[step] : tab;
  const [notice, show] = useState(''),
    [busy, setBusy] = useState(false);
  const root = '/project/' + p.id,
    task = (i: number) => root + '/task/' + (i + 1),
    back = home(session.user, session.visitor);
  const save = (patch: Partial<Work>) =>
    store(patch, patch.form ? stillMet(p, w, patch.form) : []);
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
  }, [pathname]);
  async function check() {
    const submit = step === stages.length - 1;
    setBusy(true);
    show('');
    try {
      for (const i of submit ? stages.map((_, i) => i) : [step]) {
        const reason = await verify(database, p, w, i);
        if (reason) {
          save({ done: w.done.filter((t) => t !== i), submitted: undefined });
          throw Error(submit ? title(i) + '. ' + reason : reason);
        }
      }
      const done = submit
        ? stages.map((_, i) => i)
        : Array.from(new Set([...w.done, step]));
      save({ done, submitted: submit ? Date.now() : w.submitted });
      const evidence = {
        complete: true,
        feedback:
          step === 7
            ? w.tests?.length + ' tests passed'
            : submit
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
  const title = (i: number) =>
    i === 1 && p.id === 'canteen' ? 'Design order screen' : stages[i];
  const tabs = [
    ['Studio', 'formcraft'],
    ['Connections', 'connections'],
    ['Backend', 'backend'],
    ['Testing', 'testing'],
  ];
  return (
    <div className="platform form-lab project-lab" data-theme={theme}>
      <header className="lab-bar">
        <Link to="/formcraft">
          <LayoutTemplate /> FormCraft
        </Link>
        <nav aria-label="Project tools" className="form-tabs">
          {tabs.map(([label, key]) => (
            <Link
              key={key}
              to={root + '/' + key}
              className={tool === key ? 'active' : undefined}
              aria-current={tool === key ? 'page' : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>
        <Link
          className="sql-shortcut"
          to={root + '/sqlcraft'}
          aria-current={tool === 'sqlcraft' ? 'page' : undefined}
        >
          <Database size={16} /> SQLCraft
        </Link>
        <nav aria-label="FormCraft" className="secondary-tabs">
          {(
            [
              ['Challenges', '/formcraft/challenges'],
              ['My Forms', '/formcraft/forms'],
              ['Help', '/formcraft/help'],
            ] as const
          ).map(([label, to]) => (
            <NavLink key={label} to={to} end>
              {label}
            </NavLink>
          ))}
        </nav>
        <ColourMenu dark={theme === 'dark'} onPick={() => toggle('light')} />
        <button
          className="icon-btn"
          aria-label="Switch theme"
          onClick={() => toggle(theme === 'dark' ? 'light' : 'dark')}
        >
          {theme === 'dark' ? <Sun /> : <Moon />}
        </button>
        {back !== '/' && <Link to={back}>Dashboard</Link>}
        <Link to="/">ITCraft Lab</Link>
      </header>
      <div className="form-info">
        <strong>{p.title}</strong>
        <span className="project-count">
          <progress
            aria-label="Completed stages"
            value={w.done.length}
            max={stages.length}
          />
          {w.done.length} of {stages.length} stages completed
        </span>
        <small role="status">
          {error || (w.updated ? 'Saved in browser' : 'Opening…')} · Fictional
          data only
        </small>
      </div>
      <div className="skill-layout">
        {guideOpen ? (
          <ProjectGuide
            key={step}
            p={p}
            work={w}
            step={step}
            title={title}
            to={task}
            busy={busy}
            feedback={notice}
            onCheck={() => void check()}
            onHide={() => setGuideOpen(false)}
          />
        ) : (
          <button className="skill-show" onClick={() => setGuideOpen(true)}>
            Show task
          </button>
        )}
        {tool === 'formcraft' ? (
          <Studio
            work={w}
            save={save}
            connections={root + '/connections'}
            backend={root + '/backend'}
            select={params.get('select')}
            theme={theme}
          />
        ) : tool === 'sqlcraft' ? (
          <div className="project-tool sql-app" data-theme={theme}>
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
          <div className="project-tool">
            <main className="learning lab-content">
              {tool === 'connections' ? (
                <Connection
                  work={w}
                  save={save}
                  sql={root + '/sqlcraft'}
                  studio={root + '/formcraft'}
                />
              ) : tool === 'backend' ? (
                <ProjectBackend work={w} save={save} />
              ) : tool === 'testing' ? (
                <Testing work={w} save={save} theme={theme} p={p} />
              ) : tool === 'feedback' ? (
                <Feedback work={w} save={save} />
              ) : (
                <>
                  <h1>{p.title}</h1>
                  <ChallengeBrief
                    p={p}
                    level={w.level}
                    levelPicker={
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
                    }
                  />
                </>
              )}
            </main>
          </div>
        )}
      </div>
    </div>
  );
}
