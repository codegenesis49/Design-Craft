import { TeacherOverview } from '../overview/TeacherOverview';
import { GuestExamPrep, StudentOverview } from '../overview/StudentOverview';
import {
  useState,
  useRef,
  useEffect,
  Suspense,
  type ReactNode,
} from 'react';
import { lazyPage } from '../shared/updates';
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import {
  Users,
  Info,
  Activity,
  ClipboardList,
  CircleCheck,
  Plus,
  ChevronRight,
  Trophy,
  FolderPlus,
  ChartColumn,
  Zap,
  PenLine,
} from 'lucide-react';
import { LabGrid, Labs, ProjectLibrary } from '../platform/Catalog';
import { Curriculum } from '../platform/Public';
import { projects } from './workbook';
import { skills, useWorkList, stages } from './model';
import { Library, Forms, ChallengeLinks } from './Library';
import { classroom, temporaryGuest, useLearning, classroomEnabled } from './session';
import { challenges, levels } from '../sqlcraft/challenges';
import { workbook, marks, workbookTitle } from '../sqlcraft/year11';
import { useWorkspace } from '../data/workspace';
import { validActivity } from '../sqlcraft/preferences';

const GuestCurriculum = lazyPage(() => import('../lessons/Curriculum'));
const TeacherLive = lazyPage(() => import('../live/TeacherLive'));
const Games = lazyPage(() => import('../games/Games'));
const Classes = lazyPage(() => import('../homework/Classes'));
const ClassHome = lazyPage(() => import('../teacher/ClassHome'));
const Assignments = lazyPage(() => import('../homework/Assignments'));
const ExamPrepResults = lazyPage(() => import('../examprep/results/ClassResults'));
const ExamPrepPupil = lazyPage(() => import('../examprep/results/ClassResults').then((m) => ({ default: m.PupilPage })));
const TeacherGames = lazyPage(() => import('../teacher/Games'));
const NewActivity = lazyPage(() => import('../teacher/NewActivity'));
const Tools = lazyPage(() => import('../teacher/Tools'));
const Reports = lazyPage(() => import('../teacher/Reports'));
const LessonPages = lazyPage(() => import('../lessons/TeacherPages'));
const TeacherWhiteboard = lazyPage(() => import('../whiteboard/TeacherHome'));

function OpenWhiteboard() {
  return (
    <Link className="panel feature host-live" to="/teacher/whiteboard">
      <PenLine />
      Digital Whiteboard
    </Link>
  );
}

// Available even when classroom services are switched off.
function HostLiveGame() {
  return (
    <Link className="panel feature host-live" to="/teacher/itcraft-live">
      <Zap />
      Host a live game
    </Link>
  );
}
type Class = {
  id: string;
  name: string;
  year: string;
  subject: string;
  code: string;
  description: string;
  archived: boolean;
};
type Learner = {
  id: string;
  nickname: string;
  class_id: string;
  joined: string;
};
type Assignment = {
  id: string;
  title: string;
  kind: string;
  class_id: string;
  instructions: string;
  published?: string;
  tasks: string[];
  activity: string;
  due?: string;
};
type Evidence = {
  person: string;
  assignment: string;
  task: string;
  attempts: number;
  review?: number;
  updated: string;
  evidence: {
    answer?: string;
    complete: boolean;
    feedback?: string;
    hints?: number;
    points?: number;
  };
};
type Snapshot = {
  classes: Class[];
  learners: Learner[];
  assignments: Assignment[];
  progress: Evidence[];
};
const packs = [
  ...projects.map((p) => ({
    id: p.id,
    title: p.title,
    tasks: stages,
    category: 'Projects',
    goal: p.short,
  })),
  {
    id: 'j277',
    title: workbookTitle,
    tasks: workbook.map((t) => t.title),
    category: 'SQL Challenges',
    goal: 'Read a schema, filter tracks and debug SQL.',
  },
  {
    id: 'sql',
    title: 'SQLCraft practice',
    tasks: challenges.map((t) => t.title),
    category: 'SQL Challenges',
    goal: 'GCSE SELECT, FROM and WHERE practice, then joins and aggregate functions beyond GCSE.',
  },
  {
    id: 'form',
    title: 'Validation and verification',
    tasks: skills,
    category: 'FormCraft Challenges',
    goal: 'Build working validation checks.',
  },
];
const taskName = (a: Assignment, t: string) =>
  packs.find((x) => x.id === a.activity)?.tasks[Number(t) - 1];
const taskPath = (a: Assignment, t: string) =>
  a.activity === 'sql'
    ? '/sqlcraft/challenges/' + t
    : a.activity === 'j277'
      ? '/sqlcraft/j277/' + t
      : a.activity === 'form'
        ? '/formcraft/challenges/' + t
        : '/project/' + a.activity + '/task/' + t;
const points = (activity: string, t: string) =>
  activity === 'sql' ? 1 : activity === 'j277' ? marks[Number(t) - 1] : 0;
const date = (s?: string) => (s ? new Date(s).toLocaleString('en-GB') : '—');
function useClassroom(enabled: boolean, live = false) {
  const { client, visitor } = useLearning();
  const [data, set] = useState<Snapshot>(),
    [error, fail] = useState(''),
    [time, stamp] = useState(''),
    [busy, wait] = useState(false);
  async function refresh() {
    if (!enabled || !classroomEnabled) return;
    try {
      const next = await classroom(
        client,
        visitor?.ticket ? 'work' : 'snapshot',
        { ticket: visitor?.ticket },
      );
      set(next);
      stamp(new Date().toLocaleTimeString());
      fail('');
    } catch (e) {
      fail((e as Error).message);
    }
  }
  useEffect(() => {
    void refresh();
    if (enabled && live) {
      const id = setInterval(refresh, 15000);
      return () => clearInterval(id);
    }
  }, [enabled, live]);
  async function mutate(
    action: string,
    body: object,
    success?: (value: string) => void,
  ) {
    wait(true);
    try {
      const v = await classroom(client, action, body);
      await refresh();
      success?.(v);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const status = error ? (
    <p role="alert">
      {error} <button onClick={refresh}>Retry</button>
    </p>
  ) : enabled && !data ? (
    <p role="status">
      {classroomEnabled
        ? 'Loading classroom…'
        : 'Classroom services are unavailable until approval and setup are complete.'}
    </p>
  ) : null;
  return { data, status, mutate, busy, refresh, time, error };
}
function Progress({ count, total }: { count: number; total: number }) {
  return (
    <div>
      <progress aria-label="Completed tasks" value={count} max={total} />
      {count} of {total} completed
    </div>
  );
}
function Assigned({ data, kind }: { data?: Snapshot; kind?: string }) {
  const items = data?.assignments.filter((a) => !kind || a.kind === kind);
  return (
    <section>
      <h2>Your assigned work</h2>
      {items && !items.length && <p>No activities assigned yet.</p>}
      <div className="cards">
        {items?.map((a) => {
          const complete = data!.progress
            .filter((p) => p.assignment === a.id && p.evidence.complete)
            .map((p) => p.task);
          return (
            <article className="panel feature" key={a.id}>
              <ClipboardList />
              <div>
                <h3>{a.title}</h3>
                <small>
                  {a.kind} · {packs.find((p) => p.id === a.activity)?.title}{' '}
                  {a.due && ' · Due ' + a.due}
                </small>
                <p>{a.instructions}</p>
                <small>
                  Submitted answers and progress are shared with your teacher.
                  Use fictional data only.
                </small>
                {data!.progress
                  .filter((e) => e.assignment === a.id && e.review != null)
                  .map((e) => (
                    <p key={e.task}>Explanation · {e.review}/2 marks awarded</p>
                  ))}
                <Progress count={complete.length} total={a.tasks.length} />
                {a.tasks.map((t) => (
                  <Link
                    key={t}
                    onClick={() => {
                      sessionStorage.setItem('itcraft.assignment', a.id);
                      sessionStorage.setItem(
                        'itcraft.tasks',
                        JSON.stringify(a),
                      );
                    }}
                    to={taskPath(a, t)}
                  >
                    {complete.includes(t)
                      ? 'Review'
                      : data!.progress.some(
                            (e) => e.assignment === a.id && e.task === t,
                          )
                        ? 'Continue'
                        : 'Start'}{' '}
                    · {taskName(a, t)}
                  </Link>
                ))}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
export function Guest({ toggle }: { toggle: () => void }) {
  const { visitor } = useLearning(),
    { pathname } = useLocation(),
    saved = useWorkList(),
    { storage, projects: designs } = useWorkspace();
  const group = !!visitor?.ticket,
    { data, status } = useClassroom(group, true);
  const page = pathname.split('/')[2] || 'dashboard';
  let sql: number | undefined;
  try {
    const a = JSON.parse(storage.getItem('sqlcraft.activity.v2') || '{}');
    if (validActivity(a))
      sql = Object.values(a).filter((t) => t.complete).length;
  } catch {}
  const progress = (
    <section>
      <h2>{group ? 'My Progress' : 'Session Progress'}</h2>
      <div className="panel">
        {sql ?? 'Unavailable'} SQL challenges completed ·{' '}
        {saved.filter((x) => x.work.skillPassed).length} FormCraft challenges
        completed · {saved.filter((x) => x.work.done.length === 10).length}{' '}
        projects completed
        {data && (
          <>
            {' '}
            ·{' '}
            {
              data.assignments.filter((a) =>
                a.tasks.every((t) =>
                  data.progress.some(
                    (p) =>
                      p.assignment === a.id &&
                      p.task === t &&
                      p.evidence.complete,
                  ),
                ),
              ).length
            }{' '}
            assignments completed
          </>
        )}
      </div>
    </section>
  );
  const my = (
    <>
      <Library active />
      <Forms />
      {designs.list().map((d) => (
        <Link className="panel feature" key={d.id} to={'/projects/' + d.id}>
          {d.name}
        </Link>
      ))}
    </>
  );
  if (page === 'projects') return <ProjectLibrary />;
  if (page === 'labs') return <Labs />;
  if (page === 'games')
    return (
      <Suspense fallback={<p role="status">Loading games…</p>}>
        <Games />
      </Suspense>
    );
  if (page === 'challenges')
    return (
      <>
        <h1>Challenges</h1>
        <ChallengeLinks />
      </>
    );
  if (page === 'curriculum')
    return (
      <Suspense fallback={<p role="status">Loading the curriculum…</p>}>
        <GuestCurriculum />
      </Suspense>
    );
  if (page === 'exam-prep')
    return <GuestExamPrep temporary={temporaryGuest(visitor)} />;
  if (page === 'my-projects')
    return (
      <>
        <h1>My Projects</h1>
        {my}
      </>
    );
  if (page === 'settings')
    return (
      <>
        <h1>Settings</h1>
        <button className="action outline" onClick={toggle}>
          Switch theme
        </button>
      </>
    );
  if (page === 'progress') return progress;
  if (page === 'classwork' || page === 'homework')
    return (
      <>
        <h1>{page === 'classwork' ? 'Classwork' : 'Homework'}</h1>
        {status}
        <Assigned
          data={data}
          kind={page === 'classwork' ? 'Classwork' : 'Homework'}
        />
      </>
    );
  return (
    <div className="overview">
      {group && sessionStorage.getItem('class.error') && (
        <p role="alert">{sessionStorage.getItem('class.error')}</p>
      )}
      <section>

        {group ? (
          <p>{visitor?.className}</p>
        ) : (
          <div className="notice">
            <Info />
            {temporaryGuest(visitor)
              ? 'Temporary workspace. Closing this tab ends access. Export work before leaving.'
              : 'Guest work is saved in this browser. Use a temporary workspace on shared devices.'}
            <Link to="/register">Create account</Link>
          </div>
        )}
      </section>
      {status}
      {group && <Assigned data={data} />}
      <StudentOverview guest name={visitor?.nickname} group={visitor?.className} temporary={temporaryGuest(visitor) || group}/>
      {(saved.length > 0 || designs.list().length > 0) && (
        <section>
          <h2>Continue working</h2>
          {my}
        </section>
      )}
      <section>
        <h2>Quick access to labs</h2>
        <LabGrid compact />
      </section>
      <section>
        <h2>Available challenges</h2>
        <ChallengeLinks />
      </section>
      <section>
        <h2>Featured projects</h2>
        <Library />
      </section>
      {progress}
    </div>
  );
}
type Service = ReturnType<typeof useClassroom>;
function Builder({ service }: { service: Service }) {
  const [params] = useSearchParams(),
    navigate = useNavigate(),
    draft = service.data!.assignments.find(
      (a) => a.id === params.get('draft') && !a.published,
    );
  const [pack, choose] = useState(
      packs.find((p) => p.id === (draft?.activity ?? params.get('activity'))),
    ),
    [tab, change] = useState(params.get('type') || 'Projects'),
    [search, searchFor] = useState(''),
    [difficulty, level] = useState('All');
  const [tasks, select] = useState<string[]>(
    draft?.tasks ?? pack?.tasks.map((_, i) => String(i + 1)) ?? [],
  );
  const [kind, setKind] = useState(draft?.kind ?? 'Classwork');
  const available = service.data!.classes.filter((c) => !c.archived);
  if (!pack)
    return (
      <section>
        <h1>Assign work</h1>
        <div className="chips">
          {[
            'Projects',
            'SQL Challenges',
            'FormCraft Challenges',
            'Other Activities',
          ].map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => change(t)}>
              {t}
            </button>
          ))}
        </div>
        <div className="actions">
          <input
            type="search"
            aria-label="Search activities"
            placeholder="Search activities"
            onChange={(e) => searchFor(e.target.value)}
          />
          <select
            aria-label="Difficulty"
            onChange={(e) => level(e.target.value)}
          >
            {['All', ...levels].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </div>
        {packs
          .filter(
            (p) =>
              p.category === tab &&
              p.title.toLowerCase().includes(search.toLowerCase()),
          )
          .map((p) => {
            const subset = p.tasks
              .map((_, i) => String(i + 1))
              .filter(
                (t) =>
                  difficulty === 'All' ||
                  (p.id === 'sql'
                    ? challenges[+t - 1].level
                    : p.id === 'j277'
                      ? workbook[+t - 1].level
                      : p.id === 'form'
                        ? +t <= 3
                          ? 'Beginner'
                          : +t <= 6
                            ? 'Intermediate'
                            : 'Advanced'
                        : difficulty) === difficulty,
              );
            return (
              <article className="panel" key={p.id}>
                <Trophy />
                <h2>{p.title}</h2>
                <p>
                  {p.goal} · {subset.length} tasks
                </p>
                <details>
                  <summary>Preview</summary>
                  {subset.map((t) => (
                    <p key={t}>{p.tasks[+t - 1]}</p>
                  ))}
                </details>
                <button
                  onClick={() => {
                    choose(p);
                    select(subset);
                  }}
                >
                  Assign
                </button>
              </article>
            );
          })}
        {tab === 'Other Activities' && <p>No other activities available.</p>}
      </section>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fields = Object.fromEntries(new FormData(e.currentTarget));
        void service.mutate(
          'assign',
          {
            ...fields,
            kind,
            id: draft?.id,
            activity: pack.id,
            tasks,
            publish: (e.nativeEvent as SubmitEvent).submitter?.id === 'publish',
          },
          () => navigate('/teacher/assignments'),
        );
      }}
    >
      <h1>Create assignment</h1>
      <div className="split">
        <div className="panel">
          <label>
            Assignment title
            <input
              name="title"
              required
              defaultValue={draft?.title ?? pack.title}
            />
          </label>
          <label>
            Instructions
            <textarea name="instructions" defaultValue={draft?.instructions} />
          </label>
          <label>
            Class
            <select
              required
              name="class_id"
              defaultValue={draft?.class_id ?? params.get('class') ?? ''}
            >
              <option value="">Select class</option>
              {available.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <div className="chips">
            {['Classwork', 'Homework'].map((k) => (
              <button
                type="button"
                key={k}
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
              >
                {k}
              </button>
            ))}
          </div>
          <label>
            Due date (optional)
            <input type="date" name="due" defaultValue={draft?.due} />
          </label>
          <p>Available immediately on publication.</p>
        </div>
        <div className="panel">
          <h2>{pack.title}</h2>
          <p>{pack.goal}</p>
          <strong>
            {tasks.length} tasks ·{' '}
            {tasks.reduce((s, t) => s + points(pack.id, t), 0) ||
              'Completion only'}{' '}
            {['sql', 'j277'].includes(pack.id) && 'marks'}
          </strong>
          <div className="actions">
            <button
              type="button"
              onClick={() => select(pack.tasks.map((_, i) => String(i + 1)))}
            >
              Select all
            </button>
            <button type="button" onClick={() => select([])}>
              Clear
            </button>
          </div>
          {pack.tasks.map((t, i) => (
            <label className="checkline" key={i}>
              <input
                type="checkbox"
                checked={tasks.includes(String(i + 1))}
                onChange={(e) =>
                  select(
                    e.target.checked
                      ? [...tasks, String(i + 1)]
                      : tasks.filter((x) => x !== String(i + 1)),
                  )
                }
              />
              {pack.id === 'sql' && challenges[i]
                ? challenges[i].level + ' · '
                : ''}
              {t}
            </label>
          ))}
          {tasks.length > 30 && (
            <p role="alert">
              Choose 30 tasks or fewer for one assignment. Filter by difficulty,
              such as GCSE, to pick a smaller set.
            </p>
          )}
        </div>
      </div>
      <div className="actions sticky">
        <button disabled={!tasks.length || tasks.length > 30 || service.busy}>
          Save draft
        </button>
        <button
          disabled={!tasks.length || tasks.length > 30 || service.busy}
          id="publish"
          className="primary"
        >
          Publish assignment
        </button>
      </div>
    </form>
  );
}
const complete = (p: Evidence) => p.evidence.complete;
function Monitor({
  a,
  data,
  service,
}: {
  a: Assignment;
  data: Snapshot;
  service: Service;
}) {
  const [selected, select] = useState<Learner>(),
    drawer = useRef<HTMLDialogElement>(null),
    [sort, set] = useState(false);
  const group = data.learners.filter((l) => l.class_id === a.class_id),
    all = data.progress
      .filter((e) => e.assignment === a.id)
      .sort((x, y) => y.updated.localeCompare(x.updated));
  const done = all.filter(complete).length;
  const score = (e: Evidence) =>
    Number(e.evidence.points || 0) + Number(e.review || 0);
  const max = a.tasks.reduce((sum, t) => sum + points(a.activity, t), 0);
  const analysis = a.tasks.map((t) => {
    const records = all.filter((p) => p.task === t),
      correct = records.filter(complete).length;
    return {
      t,
      n: records.length,
      correct,
      pct: records.length ? Math.round((correct * 100) / records.length) : 0,
    };
  });
  if (sort) analysis.sort((a, b) => a.pct - b.pct);
  return (
    <>
      <h1>
        {data.classes.find((c) => c.id === a.class_id)?.name} — Live Progress
      </h1>
      <p>
        {a.title} ·{' '}
        {service.error ? 'Disconnected' : 'Polling every 15 seconds'} · Last
        updated {service.time}
      </p>
      <button onClick={service.refresh}>Refresh</button>
      <Stats
        items={{
          Joined: group.length,
          Started: new Set(all.map((e) => e.person)).size,
          Completed: group.filter(
            (l) =>
              all.filter((e) => e.person === l.id && complete(e)).length ===
              a.tasks.length,
          ).length,
          [max ? 'Average score' : 'Completion']: max
            ? group.length
              ? (all.reduce((s, e) => s + score(e), 0) / group.length).toFixed(
                  1,
                ) +
                '/' +
                max
              : '—'
            : group.length
              ? Math.round((100 * done) / (group.length * a.tasks.length)) + '%'
              : '—',
        }}
      />
      <p>
        Scores are reported by the learning device for formative use. Written
        explanations require teacher review.
      </p>
      <div className="panel scroll">
        <table>
          <thead>
            <tr>
              {[
                'Nickname',
                'Progress',
                'Score',
                'Attempts',
                'Last task',
                'Last activity',
                'Status',
              ].map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {group.map((l) => {
              const rows = all.filter((e) => e.person === l.id),
                count = rows.filter(complete).length;
              return (
                <tr key={l.id}>
                  <td>
                    <button
                      onClick={() => {
                        select(l);
                        drawer.current?.showModal();
                      }}
                    >
                      {l.nickname}
                    </button>
                  </td>
                  <td>
                    <Progress count={count} total={a.tasks.length} />
                  </td>
                  <td>
                    {max
                      ? rows.reduce((s, e) => s + score(e), 0) + '/' + max
                      : '—'}
                  </td>
                  <td>{rows.reduce((s, e) => s + e.attempts, 0)}</td>
                  <td>{taskName(a, rows[0]?.task) ?? '—'}</td>
                  <td>{date(rows[0]?.updated)}</td>
                  <td>
                    {!rows.length
                      ? 'Not started'
                      : count === a.tasks.length
                        ? 'Completed'
                        : 'Working'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <dialog
        ref={drawer}
        className="learner-drawer"
        aria-label="Learner details"
      >
        <button onClick={() => drawer.current?.close()}>Close</button>
        <h2>{selected?.nickname}</h2>
        <p>{a.title}</p>
        {all
          .filter((e) => e.person === selected?.id)
          .map((e) => (
            <article className="panel" key={e.task}>
              <b>{taskName(a, e.task)}</b>
              <p>
                {e.attempts} attempts · {complete(e) ? 'Complete' : 'Working'}
              </p>
              <pre>{String(e.evidence.answer ?? '')}</pre>
              <p>{String(e.evidence.feedback ?? '')}</p>
              {typeof e.evidence.hints === 'number' && (
                <small>{e.evidence.hints} hints used</small>
              )}
              {a.activity === 'j277' && e.task === '8' && (
                <label>
                  Explanation marks · field names and projection (1), matching
                  either genre with OR (1)
                  <select
                    value={e.review ?? ''}
                    disabled={service.busy}
                    onChange={(event) =>
                      service.mutate('review', {
                        class_id: a.class_id,
                        id: a.id,
                        person: e.person,
                        marks: Number(event.target.value),
                      })
                    }
                  >
                    <option value="" disabled>
                      Awaiting review
                    </option>
                    {[0, 1, 2].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
              )}
            </article>
          ))}
      </dialog>
      <h2>Question analysis</h2>
      <button onClick={() => set(!sort)}>
        {sort ? 'Question order' : 'Lowest success first'}
      </button>
      {analysis.map((x) => (
        <div key={x.t} className="panel">
          {x.t}. {taskName(a, x.t)} · {x.n} attempted · {x.correct} completed ·{' '}
          {x.n ? x.pct + '%' : '—'}
          <progress value={x.pct} max="100" />
        </div>
      ))}
    </>
  );
}
function Stats({ items }: { items: Record<string, string | number> }) {
  return (
    <section className="counters">
      {Object.entries(items).map(([key, value], i) => {
        const Icon = [Users, Activity, ClipboardList, CircleCheck][i];
        return (
          <div className="panel" key={key}>
            <Icon size={20} />
            <strong>{value}</strong>
            {key}
          </div>
        );
      })}
    </section>
  );
}
export function Teacher() {
  const { pathname } = useLocation(),
    navigate = useNavigate(),
    [, , page, id] = pathname.split('/');
  const service = useClassroom(true, page === 'live'),
    { data, status, mutate } = service;
  const [tab, setTab] = useState('Overview'),
    [editing, edit] = useState<Class>(),
    dialog = useRef<HTMLDialogElement>(null),
    [notice, setNotice] = useState('');
  useEffect(() => {
    setTab('Overview');
    setNotice('');
  }, [pathname]);
  if (page === 'whiteboard')
    return (
      <Suspense fallback={<p role="status">Loading Digital Whiteboard…</p>}>
        <TeacherWhiteboard />
      </Suspense>
    );
  if (page === 'itcraft-live')
    return (
      <Suspense fallback={<p role="status">Loading ITCraft Live…</p>}>
        <TeacherLive />
      </Suspense>
    );
  if (['do-now', 'lessons', 'planner', 'curriculum', 'assessments', 'model'].includes(page))
    return (
      <Suspense fallback={<p role="status">Loading…</p>}>
        <LessonPages />
      </Suspense>
    );
  if (page === 'games' || page === 'tools' || page === 'activities' || (page === 'reports' && !classroomEnabled))
    return (
      <Suspense fallback={<p role="status">Loading…</p>}>
        {page === 'games' ? <TeacherGames /> : page === 'tools' ? <Tools /> : page === 'activities' ? <NewActivity /> : <Reports />}
      </Suspense>
    );
  if (page === 'projects') return <ProjectLibrary />;
  if (page === 'challenges')
    return (
      <section>
        <h1>Challenges</h1>
        <ChallengeLinks />
      </section>
    );
  if (page === 'resources') return <Curriculum />;
  if (page === 'settings')
    return (
      <>
        <h1>Account settings</h1>
        <p>
          Approved teacher account. Use the header to change theme or sign out.
        </p>
      </>
    );
  // Classes and homework with pupil accounts. The older class-code sessions
  // below are used only where VITE_CLASSROOM_ENABLED is set.
  if (!classroomEnabled && page === 'classes')
    return (
      <Suspense fallback={<p role="status">Loading classes…</p>}>
        {id ? <ClassHome key={id} /> : <Classes />}
      </Suspense>
    );
  if (!classroomEnabled && page === 'assignments')
    return (
      <Suspense fallback={<p role="status">Loading homework…</p>}>
        <Assignments />
      </Suspense>
    );
  if (!classroomEnabled && page === 'exam-prep')
    return (
      <Suspense fallback={<p role="status">Loading results…</p>}>
        {id ? <ExamPrepPupil key={id} /> : <ExamPrepResults />}
      </Suspense>
    );
  if (page === 'dashboard') return <TeacherOverview data={data} status={status} refresh={service.refresh}/>;
  if (!data)
    return (
      <div className="learning">
        <h1>{page === 'live' ? 'Live Monitor' : 'Teacher dashboard'}</h1>
        <div className="cards">
          <OpenWhiteboard />
          <HostLiveGame />
        </div>
        {status}
      </div>
    );
  const current = data.classes.find((c) => c.id === id),
    group = data.learners.filter((l) => l.class_id === id),
    assignments = data.assignments.filter((a) => !current || a.class_id === id),
    active = assignments.filter(
      (a) =>
        a.published && !data.classes.find((c) => c.id === a.class_id)?.archived,
    ),
    live = active.find((a) => a.id === id);
  function open(c?: Class) {
    edit(c);
    dialog.current?.showModal();
  }
  const assign = (
    <Link
      className="action primary"
      to={'/teacher/assignments/new' + (current ? '?class=' + id : '')}
    >
      Assign work
    </Link>
  );
  const list = (
    <>
      {!assignments.length && <p>No assignments yet.</p>}
      {assignments.map((a) => (
        <Link
          className="panel feature"
          key={a.id}
          to={
            a.published
              ? '/teacher/live/' + a.id
              : '/teacher/assignments/new?draft=' + a.id
          }
        >
          <ClipboardList />
          {a.title} · {a.published ? a.kind : 'Draft'} · {a.tasks.length} tasks
        </Link>
      ))}
    </>
  );
  async function copy(s: string) {
    try {
      await navigator.clipboard.writeText(s);
      setNotice('Copied.');
    } catch {
      setNotice('Clipboard unavailable. Select and copy the code manually.');
    }
  }
  const join = current && !current.archived && (
    <section className="notice invite">
      <div>
        <h2>Invite learners</h2>
        <strong>{current.code}</strong>
      </div>
      <div className="actions">
        <button onClick={() => copy(current.code)}>Copy code</button>
        <button
          onClick={() =>
            copy(
              location.origin +
                location.pathname +
                '#/join-class?code=' +
                current.code,
            )
          }
        >
          Copy join link
        </button>
        <button
          onClick={() =>
            confirm('Replace the existing join code?') &&
            mutate('rotate', { class_id: id })
          }
        >
          Rotate code
        </button>
      </div>
    </section>
  );
  return (
    <div className="learning">
      {status}
      <p role="status">{notice}</p>
      <dialog
        ref={dialog}
        aria-label={editing ? 'Edit class' : 'Create a class'}
      >
        <form
          key={editing?.id ?? 'new'}
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            void mutate(
              editing ? 'edit' : 'create',
              {
                class_id: editing?.id,
                ...Object.fromEntries(new FormData(form)),
              },
              (value) => {
                dialog.current?.close();
                form.reset();
                if (value) navigate('/teacher/classes/' + value);
              },
            );
          }}
        >
          <h2>{editing ? 'Edit class' : 'Create a class'}</h2>
          {service.error && <p role="alert">{service.error}</p>}
          {(['name', 'subject', 'year', 'description'] as const).map((k, i) => (
            <label key={k}>
              {
                [
                  'Class name',
                  'Subject',
                  'Year group (optional)',
                  'Description (optional)',
                ][i]
              }
              <input
                name={k}
                maxLength={80}
                required={i < 2}
                defaultValue={editing?.[k] ?? ''}
              />
            </label>
          ))}
          <div className="actions">
            <button type="button" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <button disabled={service.busy} type="submit">
              {editing ? 'Save changes' : 'Create class'}
            </button>
          </div>
        </form>
      </dialog>
      {page === 'assignments' && id === 'new' ? (
        <Builder service={service} />
      ) : page === 'live' && live ? (
        <Monitor a={live} data={data} service={service} />
      ) : ['reports', 'live', 'assignments'].includes(page) ? (
        <>
          <h1>
            {page === 'live'
              ? 'Live Monitor'
              : page === 'reports'
                ? 'Reports'
                : 'Assignments'}
          </h1>
          {assign}
          {list}
        </>
      ) : current ? (
        <>
          <Link to="/teacher/classes">Back to My Classes</Link>
          <div className="actions">
            <h1>{current.name}</h1>
            {!current.archived && (
              <>
                <button onClick={() => open(current)}>Edit class</button>
                {assign}
              </>
            )}
          </div>
          {join}
          <div className="chips">
            {[
              'Overview',
              'Learners',
              'Assignments',
              'Progress',
              'Settings',
            ].map((v) => (
              <button
                key={v}
                aria-pressed={tab === v}
                onClick={() => setTab(v)}
              >
                {v}
              </button>
            ))}
          </div>
          {tab === 'Assignments' || tab === 'Progress' ? (
            list
          ) : tab === 'Settings' ? (
            <button
              disabled={current.archived}
              onClick={() =>
                confirm('Archive this class and disable joining?') &&
                mutate('archive', { class_id: id })
              }
            >
              Archive class
            </button>
          ) : !group.length ? (
            <div className="panel empty-state">
              <Users />
              <h2>No learners have joined yet</h2>
              <p>Share your class code to invite learners.</p>
              <button onClick={() => copy(current.code)}>
                Copy class code
              </button>
            </div>
          ) : (
            <div className="panel scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      'Nickname',
                      'Joined',
                      'Last activity',
                      'Assigned tasks',
                      'Completed',
                      'Actions',
                    ].map((t) => (
                      <th key={t}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {group.map((l) => {
                    const rows = data.progress
                      .filter((e) => e.person === l.id)
                      .sort((a, b) => b.updated.localeCompare(a.updated));
                    return (
                      <tr key={l.id}>
                        <td>{l.nickname}</td>
                        <td>{date(l.joined)}</td>
                        <td>{date(rows[0]?.updated)}</td>
                        <td>
                          {active.reduce((s, a) => s + a.tasks.length, 0)}
                        </td>
                        <td>{rows.filter(complete).length}</td>
                        <td>
                          <button onClick={() => setTab('Progress')}>
                            View progress
                          </button>
                          <button
                            onClick={() =>
                              confirm('Replace this learner’s access?') &&
                              mutate('reset', { class_id: id, id: l.id }, (v) =>
                                window.prompt(
                                  'Give this replacement privately to the learner.',
                                  v,
                                ),
                              )
                            }
                          >
                            Reset access
                          </button>
                          <button
                            onClick={() =>
                              confirm(
                                'Remove learner and delete class progress?',
                              ) && mutate('remove', { class_id: id, id: l.id })
                            }
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="actions">
            <h2>My Classes</h2>
            <button className="primary" onClick={() => open()}>
              <Plus size={16} />
              Create class
            </button>
          </div>
          <p>Create classes, invite learners and manage assigned work.</p>
          <div className="cards">
            {data.classes.map((c) => (
              <article className="panel" key={c.id}>
                <Link className="feature" to={'/teacher/classes/' + c.id}>
                  <Users />
                  <div>
                    <h3>{c.name}</h3>
                    <p>
                      {c.subject} · {c.year} ·{' '}
                      {c.archived ? 'Archived' : 'Active'}
                    </p>
                    <small>
                      {data.learners.filter((l) => l.class_id === c.id).length}{' '}
                      learners ·{' '}
                      {active.filter((a) => a.class_id === c.id).length} active
                      assignments
                    </small>
                  </div>
                  <ChevronRight />
                </Link>
                {!c.archived && (
                  <details>
                    <summary>Manage class</summary>
                    <button onClick={() => open(c)}>Edit class</button>
                    <Link to={'/teacher/classes/' + c.id}>
                      Manage join code
                    </Link>
                    <button
                      onClick={() =>
                        confirm('Archive class?') &&
                        mutate('archive', { class_id: c.id })
                      }
                    >
                      Archive class
                    </button>
                  </details>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
