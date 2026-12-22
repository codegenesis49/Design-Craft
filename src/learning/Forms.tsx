import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Link,
  NavLink,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import {
  LayoutTemplate,
  Database,
  Moon,
  Sun,
  ClipboardCheck,
  Type,
  Hash,
  ListChecks,
  Scan,
  Link2,
  CheckCircle,
  Ruler,
} from 'lucide-react';
import { useWorkspace } from '../data/workspace';
import { usePreference } from '../sqlcraft/preferences';
import { ColourMenu, useTint } from '../reading/colour';
import {
  formPath,
  rules,
  skills,
  useWork,
  type Work,
  type Control,
} from './model';
import { Forms, Library } from './Library';
import { Connection } from './Connection';
import { normaliseDesign, projectDatabase, type Design } from './formcraft/design';
import { learnerDatabase, loadCatalog } from './formcraft/database';
import { runEvent } from './formcraft/runtime';
import { Backend } from './formcraft/Backend';
import { useCatalog } from './formcraft/useCatalog';
import { vocabulary } from './workbook';
import { recordTask } from './record';
import { useLearning, home } from './session';
import { SkillGuide } from './formcraft/SkillGuide';
import { skillGuides } from './formcraft/skillGuides';
export function useTheme() {
  return usePreference(
    'itcraft.theme',
    'light',
    (v): v is 'light' | 'dark' => v === 'light' || v === 'dark',
  );
}
export function Studio({
  work,
  save,
  connections,
  backend,
  theme,
  test,
  onTest,
  trial = false,
  select,
  tab,
}: {
  work: Work;
  save: (patch: Partial<Work>) => void;
  connections: string;
  backend?: string;
  theme: string;
  trial?: boolean;
  test?: { field: string; value: string; other?: string; index: number };
  onTest?: (i: number, result: string) => void;
  select?: string | null;
  tab?: string;
}) {
  const ref = useRef<HTMLIFrameElement>(null),
    { database: store } = useWorkspace(),
    navigate = useNavigate(),
    tint = useTint(),
    session = useRef(new Map<string, unknown>());
  // Bring older designs up to date (identifiers, events, bindings) once.
  const design = useMemo(
    () =>
      work.form &&
      normaliseDesign(work.form as unknown as Design, work.connection),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const latest = useRef(work);
  latest.current = work;
  const send = (data: object) =>
    ref.current?.contentWindow?.postMessage({ lab: 'itcraft', ...data }, '*');
  const projectDb = () =>
    latest.current.database ||
    projectDatabase(latest.current.form as unknown as Design);
  async function sendCatalog() {
    try {
      send({ catalog: await loadCatalog(store), projectDb: projectDb() });
    } catch {
      send({ catalog: [], projectDb: projectDb() });
    }
  }
  const init = () => {
    send({ init: true, theme, tint, design: design ?? work.form, trial });
    if (tab) send({ tab });
    if (select) send({ select });
  };
  useEffect(() => send({ theme, tint }), [theme, tint]);
  useEffect(() => {
    if (test) send({ test, index: test.index });
  }, [test]);
  useEffect(() => {
    async function receive(e: MessageEvent) {
      if (
        !ref.current ||
        e.source !== ref.current.contentWindow ||
        e.data?.lab !== 'forms'
      )
        return;
      const m = e.data;
      if (m.design?.screens && !trial)
        save({ form: m.design, connection: undefined });
      if (m.connections && !trial) navigate(connections);
      if (m.backend && !trial)
        navigate(
          (backend ?? connections.replace(/connections$/, 'backend')) +
            '?' +
            new URLSearchParams({
              owner: String(m.backend.owner ?? ''),
              event: String(m.backend.event ?? ''),
            }),
        );
      if (m.catalogRequest) void sendCatalog();
      if (m.previewStart) session.current.clear();
      if (m.testResult) onTest?.(m.index, m.testResult);
      if (m.id && m.run) {
        // Only well-formed requests for this form are run; the frame cannot
        // name a database, a query or anything outside the documented API.
        try {
          const run = m.run;
          const current = latest.current.form as unknown as Design;
          if (
            typeof run.event !== 'string' ||
            !['on_load', 'on_click', 'on_submit', 'on_change'].includes(run.event) ||
            typeof run.screen !== 'string' ||
            typeof run.owner !== 'string' ||
            typeof run.values !== 'object'
          )
            throw Error('Invalid event request.');
          const name = projectDb();
          const result = await runEvent({
            design: current,
            screenId: run.screen,
            owner: run.owner,
            event: run.event,
            values: run.values ?? {},
            validity: {
              ok: !!run.validity?.ok,
              errors: Array.isArray(run.validity?.errors)
                ? run.validity.errors.map(String).slice(0, 20)
                : [],
            },
            session: session.current,
            db: name ? learnerDatabase(store, name, trial) : null,
          });
          // The full-application simulator runs against a scratch copy.
          if (trial && result.inserted)
            result.log.push({
              level: 'info',
              text: 'Simulator: no record saved to the real database.',
            });
          send({ id: m.id, result });
        } catch (error) {
          send({ id: m.id, error: (error as Error).message });
        }
      }
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  });
  return (
    <iframe
      ref={ref}
      onLoad={init}
      className="formcraft-studio"
      title="FormCraft Studio"
      src="./formcraft/index.html"
      sandbox="allow-scripts allow-modals allow-forms"
    />
  );
}
export function skillCheck(f: Control, i: number, all: Control[]) {
  const v = f.validations,
    r = v[rules[i]];
  return (
    !['submit', 'label'].includes(f.type) &&
    [
      () => !!r,
      () => r && f.dataType === 'Integer',
      () =>
        r.enabled && +r.min === 7 && +r.max === 11 && f.dataType === 'Integer',
      () => r.enabled && +r.min >= 8 && f.type === 'password',
      () => r.enabled && r.format === 'email',
      () =>
        r.enabled && optionsMatch(r.allowedValues, 'Pizza,Pasta,Wrap,Salad'),
      () =>
        r.enabled && r.pattern === 'custom' && r.customPattern === 'NF-0000',
      () =>
        f.verification === 'doubleEntryLinked' &&
        all.some((a) => a.id === f.verificationTargetId && a !== f),
    ][i]?.()
  );
}
export function optionsMatch(raw: string, expected: string) {
  const list = (s: string) =>
    s
      .toLowerCase()
      .split(/[,\n]/)
      .map((t) => t.trim())
      .filter(Boolean)
      .sort()
      .join(',');
  return list(raw) === list(expected);
}
export function FormLab() {
  const [, , page, arg] = useLocation().pathname.split('/');
  const skill = page === 'challenges' ? Number(arg) - 1 : -1;
  const id = skills[skill]
    ? 'skill-' + arg
    : page === 'forms' && arg
      ? arg
      : 'default';
  return <FormPage key={id} id={id} skill={skill} page={page} arg={arg} />;
}
function FormPage({
  id,
  skill,
  page,
  arg,
}: {
  id: string;
  skill: number;
  page: string;
  arg: string;
}) {
  const [theme, setTheme] = useTheme(),
    session = useLearning(),
    navigate = useNavigate(),
    { pathname } = useLocation();
  const { work, save, error } = useWork(id, skills[skill] ?? 'My form');
  const [feedback, set] = useState('');
  const [guideOpen, setGuideOpen] = useState(true);
  const base = formPath(id),
    back = home(session.user, session.visitor),
    icons = [
      CheckCircle,
      Hash,
      ListChecks,
      Ruler,
      Type,
      ClipboardCheck,
      Scan,
      Link2,
    ];
  const connected = pathname.endsWith('/connections');
  const backendPage = pathname.endsWith('/backend');
  const testingPage = pathname.endsWith('/testing');
  const [params] = useSearchParams();
  const { database: store } = useWorkspace();
  const catalog = useCatalog(store);
  const design = work.form as unknown as Design | undefined;
  const projectDb = work.database || projectDatabase(design);
  const studio =
    (!page ||
      page === 'studio' ||
      (page === 'forms' && arg) ||
      !!skills[skill]) &&
    !connected &&
    !backendPage;
  const sqlLink =
    '/sqlcraft/sandbox?' +
    new URLSearchParams({
      db: projectDb,
      table:
        work.table ??
        design?.screens
          .flatMap((s) => s.fields)
          .find((f) => f.binding?.table)?.binding?.table ??
        '',
      form: pathname,
      screen: design?.current ?? '',
      ...(skills[skill] ? { task: String(skill + 1) } : {}),
    });
  const formTabs: [string, string][] = [
    ['Studio', base],
    ['Connections', base + '/connections'],
    ['Backend', base + '/backend'],
    ['Testing', base + '/testing'],
  ];
  const inForm = studio || connected || backendPage || testingPage;
  return (
    <div className="platform form-lab" data-theme={theme}>
      <header className="lab-bar">
        <Link to="/formcraft">
          <LayoutTemplate /> FormCraft
        </Link>
        <nav aria-label="Form workspace" className="form-tabs">
          {formTabs.map(([label, to]) => (
            <NavLink
              key={label}
              to={to}
              end
              className={({ isActive }) =>
                isActive && inForm ? 'active' : undefined
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <Link className="sql-shortcut" to={sqlLink}>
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
        <ColourMenu dark={theme === 'dark'} onPick={() => setTheme('light')} />
        <button
          className="icon-btn"
          aria-label="Switch theme"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >
          {theme === 'dark' ? <Sun /> : <Moon />}
        </button>
        {back !== '/' && <Link to={back}>Dashboard</Link>}
        <Link to="/">ITCraft Lab</Link>
      </header>
      {studio ? (
        <>
          <div className="form-info">
            <button
              title="Rename form"
              onClick={() => {
                const name = prompt('Form name', work.title)?.trim();
                if (name) save({ title: name });
              }}
            >
              {work.title}
            </button>
            <span>
              {
                work.form?.screens.find((s) => s.id === work.form?.current)
                  ?.name
              }
            </span>
            <small>
              {error || (work.updated ? 'Saved in browser' : 'Opening…')} ·
              Fictional data only
            </small>
            <Link to={base + '/connections'}>Map fields</Link>
          </div>
          <div className="skill-layout">
            {skills[skill] &&
              (guideOpen ? (
                <SkillGuide
                  skill={skill}
                  title={skills[skill]}
                  passed={!!work.skillPassed}
                  feedback={feedback}
                  onHide={() => setGuideOpen(false)}
                  onCheck={() => {
                    const fields =
                        work.form?.screens.flatMap((s) => s.fields) ?? [],
                      ok = fields.some((f) => skillCheck(f, skill, fields));
                    save({ skillPassed: ok });
                    set(
                      ok
                        ? 'Configured correctly. Now test it in the Preview tab.'
                        : 'Not yet. Check the control type, the field settings and the validation rule against the steps above.',
                    );
                    void recordTask(session, 'form', arg, { complete: ok });
                  }}
                  onQuiz={(score, total) =>
                    void recordTask(session, 'form', arg, {
                      complete: !!work.skillPassed,
                      quiz: score + '/' + total,
                    })
                  }
                  next={
                    skill < skills.length - 1 && (
                      <Link
                        className="skill-next"
                        to={'/formcraft/challenges/' + (skill + 2)}
                      >
                        Next challenge
                      </Link>
                    )
                  }
                />
              ) : (
                <button
                  className="skill-show"
                  onClick={() => setGuideOpen(true)}
                >
                  Show task
                </button>
              ))}
            <Studio
              key={testingPage ? 'testing' : 'studio'}
              work={work}
              save={save}
              theme={theme}
              connections={base + '/connections'}
              backend={base + '/backend'}
              select={params.get('select')}
              tab={testingPage ? 'technical' : undefined}
            />
          </div>
        </>
      ) : (
        <main className="learning lab-content">
          {backendPage ? (
            <Backend
              key={params.get('owner') ?? 'backend'}
              work={{ form: design }}
              save={({ form }) =>
                save({ form: form as unknown as Work['form'], connection: undefined })
              }
              store={store}
              catalog={catalog.catalog}
              refresh={() => void catalog.refresh()}
              database={projectDb}
              initial={{
                owner: params.get('owner') ?? undefined,
                event: params.get('event') ?? undefined,
              }}
            />
          ) : connected ? (
            <Connection
              work={work}
              save={save}
              studio={base}
              sql={'/sqlcraft/sandbox?form=' + encodeURIComponent(base)}
            />
          ) : page === 'forms' ? (
            <>
              <button onClick={() => navigate(formPath(crypto.randomUUID()))}>
                New form
              </button>
              <Forms />
            </>
          ) : page === 'challenges' ? (
            <>
              <h1>FormCraft Challenges</h1>
              <p>
                Each challenge has three parts: build the validation rule, test
                it with the test data given, then answer a short quiz.
              </p>
              <div className="cards">
                {skills.map((s, i) => {
                  const Icon = icons[i];
                  return (
                    <article className="panel" key={s}>
                      <Icon />
                      <h3>{s}</h3>
                      <p>{skillGuides[i].goal}</p>
                      <small>Build it · Test it · Quiz</small>
                      <small>
                        {i < 3
                          ? 'Beginner'
                          : i < 6
                            ? 'Intermediate'
                            : 'Advanced'}
                      </small>
                      <div>
                        <Link to={'/formcraft/challenges/' + (i + 1)}>
                          Start challenge
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
              <h2>Guided projects</h2>
              <Library />
            </>
          ) : (
            <>
              <h1>{page === 'help' ? 'FormCraft Help' : 'Learn FormCraft'}</h1>
              <p>
                Click or drag a component into the phone. Select it to edit
                Settings. Add screens, then select a button to configure its
                actions. Preview runs the form using fictional values. Use
                Connections to map fields to an editable SQLCraft table.
              </p>
              {vocabulary.map(([title, text, example]) => (
                <details key={title} className="panel">
                  <summary>{title}</summary>
                  {text} {example}
                </details>
              ))}
              <Library />
            </>
          )}
        </main>
      )}
    </div>
  );
}
