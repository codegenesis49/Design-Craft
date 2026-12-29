import { StudentOverview } from '../overview/StudentOverview';
import { Library, ChallengeLinks, Forms } from '../learning/Library';
import { Suspense, type ReactNode } from 'react';
import { lazyPage } from '../shared/updates';
import type { User } from '@supabase/supabase-js';
import {
  ChartColumn,
  CircleCheck,
  Folder,
  FolderPlus,
  type LucideIcon,
} from 'lucide-react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { useWorkspace } from '../data/workspace';
import { toolNames, type Project } from '../data/projects';
import { challenges } from '../sqlcraft/challenges';
import { validActivity } from '../sqlcraft/preferences';
import { classAccount } from '../classroom/api';
import {
  LabGrid,
  Labs,
  ProjectCard,
  ProjectLibrary,
  ProjectOutline,
  SectionHeader,
} from './Catalog';

const page = (name: 'PupilSummary' | 'MyClass' | 'MyWhiteboards' | 'MyWhiteboard') =>
  lazyPage(() => import('../homework/Pupil').then((m) => ({ default: m[name] })));
const PupilSummary = page('PupilSummary');
const MyClass = page('MyClass');
const MyWhiteboards = page('MyWhiteboards');
const MyWhiteboard = page('MyWhiteboard');
const MyWork = lazyPage(() =>
  import('../homework/Pupil').then((m) => ({ default: m.MyWork })),
);
const Games = lazyPage(() => import('../games/Games'));
const ExamPrepHome = lazyPage(() => import('../examprep/results/Mine'));
const MyResults = lazyPage(() => import('../examprep/results/Mine').then((m) => ({ default: m.MyResults })));
const MyExamPrep = lazyPage(() => import('../examprep/results/Mine').then((m) => ({ default: m.MyExamPrep })));
const CurriculumLibrary = lazyPage(() => import('../lessons/Curriculum'));
const MyLessons = lazyPage(() => import('../lessons/Mine'));
const PastLesson = lazyPage(() => import('../lessons/Mine').then((m) => ({ default: m.PastLesson })));
const ClassroomNow = lazyPage(() => import('../lessons/Mine').then((m) => ({ default: m.ClassroomNow })));
const MyLoginId = lazyPage(() => import('../classroom/LoginDetails'));
const Load = ({ children }: { children: ReactNode }) => (
  <Suspense fallback={<p role="status">Loading…</p>}>{children}</Suspense>
);

export function displayName(user: User) {
  const profile = user.user_metadata;
  return [profile?.nickname, profile?.display_name, profile?.full_name]
    .find((v): v is string => typeof v === 'string' && !!v.trim())
    ?.trim();
}

/** What to call someone in a greeting. */
export function firstName(user: User) {
  const first: unknown = user.user_metadata?.first_name;
  return typeof first === 'string' && first ? first : displayName(user);
}

function useSavedProjects() {
  const { projects } = useWorkspace();
  try {
    return projects.list();
  } catch {
    return null;
  }
}

function useProgress() {
  const { lessons, storage } = useWorkspace();
  const records = lessons.listAll();
  const designs = records.filter(
    (r) => r.completionStatus === 'complete',
  ).length;
  let sql: number | undefined;
  try {
    const activity: unknown = JSON.parse(
      storage.getItem('sqlcraft.activity.v2') ?? '{}',
    );
    if (validActivity(activity))
      sql = challenges.filter((task) => activity[task.id]?.complete).length;
  } catch {
    /* Unreadable progress must not be counted as zero. */
  }
  const total = records.length + challenges.length;
  const count = sql === undefined ? undefined : sql + designs;
  return { designs, lessons: records.length, sql, count, total };
}

function SummaryCard({
  icon: Icon,
  label,
  value,
  to,
}: {
  icon: LucideIcon;
  label: string;
  value: number | string;
  to: string;
}) {
  return (
    <Link className="panel stat" to={to}>
      <Icon size={22} />
      <div>
        <strong>{value}</strong>
        <span>{label}</span>
      </div>
    </Link>
  );
}

function SavedProjects({ items }: { items: Project[] | null }) {
  if (!items)
    return (
      <p role="alert">
        Could not read saved projects.{' '}
        <Link to="/designcraft/projects">Open DesignCraft recovery</Link>
      </p>
    );
  if (!items.length)
    return (
      <div className="panel empty-state">
        <FolderPlus size={32} />
        <h3>No saved projects yet</h3>
        <p>Start building your first project.</p>
        <Link className="action outline" to="/dashboard/projects">
          Explore projects
        </Link>
      </div>
    );
  return (
    <div className="panel saved-list">
      {items.map((item) => (
        <Link key={item.id} to={'/projects/' + item.id}>
          {item.name}
          <small>{toolNames[item.tool]}</small>
        </Link>
      ))}
    </div>
  );
}

function Overview({ user }: { user: User }) {
  const saved = useSavedProjects();
  const { count, total } = useProgress();
  const name = firstName(user);
  return (
    <div className="overview">
      <StudentOverview name={name} results={(course) => <Load><MyExamPrep course={course} /></Load>}>
        <Load><PupilSummary /></Load>
        <Load><ClassroomNow /></Load>
      </StudentOverview>
      <section><h2>Active projects</h2><Library active /></section>
      <section className="summary-grid" aria-label="Activity on this device">
        <SummaryCard
          icon={Folder}
          label="Saved projects"
          value={saved?.length ?? 'Unavailable'}
          to="/dashboard/my-projects"
        />
        <SummaryCard
          icon={CircleCheck}
          label="Completed activities"
          value={count ?? 'Unavailable'}
          to="/dashboard/progress"
        />
        <SummaryCard
          icon={ChartColumn}
          label="Learning progress"
          value={
            count === undefined
              ? 'Unavailable'
              : Math.round((count / total) * 100) + '%'
          }
          to="/dashboard/progress"
        />
      </section>
      <section>
        <SectionHeader title="Quick access to labs" />
        <LabGrid compact />
      </section>
      <section>
        <SectionHeader title="My projects">
          <Link to="/dashboard/my-projects">View all</Link>
        </SectionHeader>
        <SavedProjects items={saved?.slice(0, 3) ?? null} />
      </section>
      <section>
        <SectionHeader title="Featured project" />
        <Library />
        <ProjectCard personal />
      </section>
    </div>
  );
}

function MyProjects() {
  const saved = useSavedProjects();
  return (
    <section>
      <h1>My Projects</h1>
      <p>Designs saved in this browser for your account.</p>
      <SavedProjects items={saved} />
      <Link className="action outline" to="/designcraft/projects">
        Manage DesignCraft projects
      </Link>
    </section>
  );
}

function Progress() {
  const { designs, lessons, sql, count, total } = useProgress();
  return (
    <section>
      <h1>My Progress</h1>
      <p>
        {count === undefined
          ? 'Some progress could not be read.'
          : count + ' of ' + total + ' activities complete on this device.'}
      </p>
      <div className="panel">
        <p>
          <Link to="/designcraft">DesignCraft</Link> · {designs} of {lessons}{' '}
          lessons complete
        </p>
        <p>
          <Link to="/sqlcraft/progress">SQLCraft</Link> ·{' '}
          {sql === undefined
            ? 'Progress unavailable'
            : sql + ' of ' + challenges.length + ' challenges complete'}
        </p>
      </div>
      <Load><MyResults /></Load>
    </section>
  );
}

export function DashboardPages({
  user,
  dark,
  toggle,
}: {
  user: User;
  dark: boolean;
  toggle: () => void;
}) {
  return (
    <Routes>
      <Route
        path="/dashboard/challenges"
        element={
          <>
            <h1>Challenges</h1>
            <ChallengeLinks />
          </>
        }
      />
      <Route path="/dashboard/games" element={<Load><Games /></Load>} />
      <Route
        path="/dashboard/class"
        element={
          <Load><MyClass /></Load>
        }
      />
      <Route
        path="/dashboard/whiteboards"
        element={<Load><MyWhiteboards /></Load>}
      />
      <Route
        path="/dashboard/whiteboards/:id"
        element={<Load><MyWhiteboard /></Load>}
      />
      <Route path="/dashboard" element={<Overview user={user} />} />
      <Route path="/dashboard/curriculum/*" element={<Load><CurriculumLibrary /></Load>} />
      <Route path="/dashboard/lessons" element={<Load><MyLessons /></Load>} />
      <Route path="/dashboard/lessons/:id" element={<Load><PastLesson /></Load>} />
      <Route path="/dashboard/labs" element={<Labs />} />
      <Route path="/dashboard/projects" element={<ProjectLibrary personal />} />
      <Route
        path="/dashboard/projects/mobile-registration"
        element={<ProjectOutline personal />}
      />
      <Route
        path="/dashboard/exam-prep"
        element={<Load><ExamPrepHome /></Load>}
      />
      <Route
        path="/dashboard/classwork"
        element={<Load><MyWork kind="assignment" /></Load>}
      />
      <Route
        path="/dashboard/homework"
        element={<Load><MyWork kind="homework" /></Load>}
      />
      <Route
        path="/dashboard/my-projects"
        element={
          <>
            <MyProjects />
            <Library active />
            <Forms />
          </>
        }
      />
      <Route path="/dashboard/progress" element={<Progress />} />
      <Route
        path="/dashboard/settings"
        element={
          <section>
            <h1>Account settings</h1>
            <article className="panel">
              <h2>{classAccount(user) ? displayName(user) : user.email}</h2>
              {classAccount(user) && <Load><MyLoginId /></Load>}
              <p>
                Free account ·{' '}
                {user.app_metadata?.itcraft_role === 'teacher'
                  ? 'Teacher'
                  : classAccount(user)
                    ? 'Class account'
                    : 'Independent learner'}
              </p>
              <p>
                Projects and progress are saved in this browser on this device.
              </p>
              <button className="action outline" onClick={toggle}>
                Use {dark ? 'light' : 'dark'} mode
              </button>
            </article>
          </section>
        }
      />
      <Route
        path="/account"
        element={<Navigate replace to="/dashboard/settings" />}
      />
      <Route
        path="/workspace/projects"
        element={<Navigate replace to="/dashboard/my-projects" />}
      />
      <Route
        path="/workspace/projects/mobile-registration"
        element={
          <Navigate replace to="/dashboard/projects/mobile-registration" />
        }
      />
      <Route
        path="/workspace/progress"
        element={<Navigate replace to="/dashboard/progress" />}
      />
      <Route path="*" element={<Navigate replace to="/dashboard" />} />
    </Routes>
  );
}
