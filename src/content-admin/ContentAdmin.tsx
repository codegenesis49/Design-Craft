// Content Management, for content administrators only. This page hides itself
// from everyone else, but the protection is in the database: every action
// goes through public.question_admin, which checks the role itself.
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import '@fontsource/lexend/400.css';
import '@fontsource/lexend/500.css';
import '@fontsource/lexend/600.css';
import '@fontsource/lexend/700.css';
import '../examprep/examprep.css';
import './admin.css';
import { home, useLearning } from '../learning/session';
import {
  AdminContext,
  callAdmin,
  isContentAdmin,
  reason,
  type Admin,
  type Revision,
  type Start,
} from './api';
import { mayLeave } from './controls';
import { Coverage } from './Coverage';
import { Flashcards } from './Flashcards';
import { HistoryPage } from './History';
import { ImportPage } from './Import';
import { Papers } from './Papers';
import { Questions } from './Questions';
import { Scenarios, Structure } from './Setup';
import { LogicChallenges } from './LogicChallenges';
import { Usage } from './Usage';
import { Access } from './Access';
import { Diagrams } from './Diagrams';
import { LessonAims } from './LessonAims';
import { LessonPages } from './LessonPages';
import { Practicals } from './Practicals';
import { Terminology } from './Terminology';

const ROOT = '/content-admin';
const TABS = [
  ['questions', 'Questions'],
  ['papers', 'Papers'],
  ['flashcards', 'Flashcards'],
  ['scenarios', 'Scenarios'],
  ['terms', 'Terminology'],
  ['diagrams', 'Diagrams'],
  ['pages', 'Lesson pages'],
  ['aims', 'Lesson aims'],
  ['practicals', 'DesignCraft'],
  ['logiccraft', 'LogicCraft'],
  ['coverage', 'Coverage'],
  ['import', 'Import'],
  ['history', 'History'],
  ['structure', 'Qualifications'],
  ['usage', 'Usage'],
] as const;

export default function ContentAdmin() {
  const { user, client } = useLearning();
  if (!user || !client || !isContentAdmin(user))
    return (
      <div className="ep-app font-lexend ca-app">
        <main className="ca-refused">
          <h1>Administrators only</h1>
          <p>
            {user
              ? 'This account does not have access to content management. If access was just granted, sign out and sign in again.'
              : 'Sign in with an administrator account to manage content.'}
          </p>
          {user ? (
            <Link className="ep-btn primary" to={home(user, null)}>
              Go to your dashboard
            </Link>
          ) : (
            <Link className="ep-btn primary" to="/teacher-sign-in">
              Sign in
            </Link>
          )}
        </main>
      </div>
    );
  return <Dashboard key={user.id} />;
}

function Dashboard() {
  const { client, user } = useLearning();
  const [params, setParams] = useSearchParams();
  const go = useNavigate();
  const [start, setStart] = useState<Start>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState<{ text: string; bad?: boolean }>();
  const call = useCallback(
    <T,>(action: string, payload?: object) =>
      callAdmin<T>(client, action, payload),
    [client],
  );
  const reload = useCallback(async () => {
    try {
      setStart(await call<Start>('start'));
      setError('');
    } catch (e) {
      setError(reason(e));
    }
  }, [call]);
  useEffect(() => void reload(), [reload]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(undefined), 5000);
    return () => clearTimeout(t);
  }, [message]);
  const course = start?.courses.some((c) => c.id === params.get('course'))
    ? params.get('course')!
    : (start?.courses[0]?.id ?? '');
  const admin = useMemo<Admin | null>(
    () =>
      start && client
        ? {
            call,
            client,
            start,
            reload,
            course,
            say: (text, bad) => setMessage({ text, bad }),
          }
        : null,
    [call, client, start, reload, course],
  );
  const to = (tab: string, extra: Record<string, string> = {}) =>
    `${ROOT}/${tab}?${new URLSearchParams({ course, ...extra })}`;
  const openRevision = (r: Revision) =>
    go(
      to(r.entity === 'flashcard' ? 'flashcards' : r.entity + 's', {
        edit: r.entity_id,
      }),
    );
  return (
    <div className="ep-app font-lexend ca-app">
      <header className="ca-top">
        <div>
          <Link to={home(user, null)}>← Dashboard</Link>
          <h1>Content management</h1>
        </div>
        {start && (
          <label>
            Course{' '}
            <select
              value={course}
              onChange={(e) =>
                mayLeave() && setParams({ course: e.target.value })
              }
            >
              {start.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} {c.unit || c.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <a className="ep-btn small" href="#/examprep">
          Open ExamPrep
        </a>
      </header>
      <nav className="ca-tabs" aria-label="Content management">
        {TABS.map(([id, label]) => (
          <NavLink
            key={id}
            to={to(id)}
            onClick={(e) => {
              if (!mayLeave()) e.preventDefault();
            }}
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <main className="ca-main">
        {error && (
          <p className="ca-alert" role="alert">
            {error}{' '}
            <button className="ep-btn small" onClick={() => void reload()}>
              Try again
            </button>
          </p>
        )}
        {!start && !error && <p role="status">Loading the question bank…</p>}
        {admin && (
          <AdminContext.Provider value={admin}>
            <Routes>
              <Route path={ROOT + '/questions'} element={<><Access /><Questions /></>} />
              <Route path={ROOT + '/papers'} element={<Papers />} />
              <Route
                path={ROOT + '/flashcards'}
                element={<Flashcards open={params.get('edit') ?? undefined} />}
              />
              <Route
                path={ROOT + '/scenarios'}
                element={<Scenarios open={params.get('edit') ?? undefined} />}
              />
              <Route
                path={ROOT + '/coverage'}
                element={
                  <Coverage
                    onOpen={(unit, spec) => go(to('questions', { unit, spec }))}
                    onNew={(unit, spec) =>
                      go(to('questions', { unit, spec, new: '1' }))
                    }
                  />
                }
              />
              <Route
                path={ROOT + '/import'}
                element={
                  <ImportPage
                    key={course}
                    onDone={() =>
                      go(
                        to('questions', {
                          status: 'draft',
                          show: 'unreviewed',
                        }),
                      )
                    }
                  />
                }
              />
              <Route
                path={ROOT + '/history'}
                element={<HistoryPage onOpen={openRevision} />}
              />
              <Route path={ROOT + '/practicals'} element={<Practicals open={params.get('edit') ?? undefined} />} />
              <Route
                path={ROOT + '/terms'}
                element={<Terminology open={params.get('edit') ?? undefined} />}
              />
              <Route
                path={ROOT + '/diagrams'}
                element={<Diagrams open={params.get('edit') ?? undefined} />}
              />
              <Route
                path={ROOT + '/pages'}
                element={<LessonPages open={params.get('edit') ?? undefined} />}
              />
              <Route path={ROOT + '/aims'} element={<LessonAims />} />
              <Route path={ROOT + '/structure'} element={<Structure />} />
              <Route path={ROOT + '/usage'} element={<Usage />} />
              <Route path={ROOT + '/logiccraft'} element={<LogicChallenges />} />
              <Route
                path="*"
                element={<Navigate replace to={to('questions')} />}
              />
            </Routes>
          </AdminContext.Provider>
        )}
      </main>
      <div className="ca-toast" role="status">
        {message && <p>{message.text}</p>}
      </div>
    </div>
  );
}
