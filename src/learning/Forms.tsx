import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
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
import {
  formPath,
  rules,
  skills,
  useWork,
  type Work,
  type Control,
} from './model';
import { Forms, Library } from './Library';
import { Connection, simulate } from './Connection';
import { vocabulary } from './workbook';
import { recordTask } from './record';
import { useLearning, home } from './session';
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
  theme,
  test,
  onTest,
  trial = false,
}: {
  work: Work;
  save: (patch: Partial<Work>) => void;
  connections: string;
  theme: string;
  trial?: boolean;
  test?: { field: string; value: string; other?: string; index: number };
  onTest?: (i: number, result: string) => void;
}) {
  const ref = useRef<HTMLIFrameElement>(null),
    { database } = useWorkspace(),
    navigate = useNavigate();
  const send = (data: object) =>
    ref.current?.contentWindow?.postMessage({ lab: 'itcraft', ...data }, '*');
  const init = () => send({ init: true, theme, design: work.form, trial });
  useEffect(() => send({ theme }), [theme]);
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
      if (m.design?.screens && !trial) save({ form: m.design });
      if (m.connections && !trial) navigate(connections);
      if (m.testResult) onTest?.(m.index, m.testResult);
      if (m.id && m.screen === work.form?.current) {
        try {
          send({
            id: m.id,
            result: await simulate(
              database,
              work,
              m.screen,
              m.kind,
              m.values,
              trial,
            ),
          });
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
const tasks = [
  'Require a name so a blank form cannot be submitted.',
  'Create an integer Age field and enable the data type check.',
  'Set Year Group to accept integers from 7 to 11.',
  'Require a password of at least 8 characters.',
  'Apply the email format check to a text input.',
  'Restrict a field to Pizza, Pasta, Wrap and Salad.',
  'Configure a custom NF-0000 ticket mask.',
  'Link a confirmation field to the original input for double entry.',
];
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
  const studio =
    (!page ||
      page === 'studio' ||
      (page === 'forms' && arg) ||
      !!skills[skill]) &&
    !connected;
  return (
    <div className="platform form-lab" data-theme={theme}>
      <header className="lab-bar">
        <Link to="/formcraft">
          <LayoutTemplate /> FormCraft
        </Link>
        <nav>
          {['Studio', 'Learn', 'Challenges', 'My Forms', 'Help'].map((s, i) => (
            <NavLink
              key={s}
              end={!i}
              to={
                '/formcraft' +
                ['', '/learn', '/challenges', '/forms', '/help'][i]
              }
            >
              {s}
            </NavLink>
          ))}
        </nav>
        <Link to={base + '/connections'}>Connections</Link>
        <Link
          to={
            '/sqlcraft/sandbox?' +
            new URLSearchParams({
              db: work.database ?? '',
              table: work.table ?? '',
              form: base,
            })
          }
        >
          <Database size={16} /> SQLCraft
        </Link>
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
          {skills[skill] && (
            <div className="form-info">
              {tasks[skill]}
              <button
                onClick={() => {
                  const fields =
                      work.form?.screens.flatMap((s) => s.fields) ?? [],
                    ok = fields.some((f) => skillCheck(f, skill, fields));
                  save({ skillPassed: ok });
                  set(
                    ok
                      ? 'Configured correctly.'
                      : 'Check the required control and validation settings.',
                  );
                  void recordTask(session, 'form', arg, { complete: ok });
                }}
              >
                Check requirements
              </button>
              <span role="status">{feedback}</span>
              {skill < 7 && (
                <Link to={'/formcraft/challenges/' + (skill + 2)}>
                  Next challenge
                </Link>
              )}
            </div>
          )}
          <Studio
            work={work}
            save={save}
            theme={theme}
            connections={base + '/connections'}
          />
        </>
      ) : (
        <main className="learning lab-content">
          {connected ? (
            <>
              <Link to={base}>Back to FormCraft</Link>
              <Connection
                work={work}
                save={save}
                sql={'/sqlcraft/sandbox?form=' + encodeURIComponent(base) + '&'}
              />
            </>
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
              <p>Develop your interface design and data validation skills.</p>
              <div className="cards">
                {skills.map((s, i) => {
                  const Icon = icons[i];
                  return (
                    <article className="panel" key={s}>
                      <Icon />
                      <h3>{s}</h3>
                      <p>{tasks[i]}</p>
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
