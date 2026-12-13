import { useState, type ReactNode } from 'react';
import {
  Link,
  NavLink,
  useParams,
  useLocation,
  Routes,
  Route,
  Navigate,
} from 'react-router-dom';
import {
  BookOpen,
  ChartColumn,
  LayoutDashboard,
  PanelLeft,
  Settings,
  FolderClock,
  CodeXml,
  Database,
  FolderOpen,
  GraduationCap,
  House,
  Layers,
  ListChecks,
  Moon,
  Network,
  PanelsTopLeft,
  PenTool,
  School,
  Smartphone,
  Sun,
  UserRound,
} from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { useWorkspace } from './data/workspace';
import { toolNames } from './data/projects';
import { validActivity, usePreference } from './sqlcraft/preferences';
import './platform.css';

export function isPlatformPath(path: string) {
  return (
    path === '/' ||
    /^\/(curriculum|labs|project-library|examprep|classwork|homework|workspace)(\/|$)/.test(
      path,
    )
  );
}

const sharedSections = [
  ['/curriculum', 'Curriculum', BookOpen],
  ['/labs', 'Labs', Layers],
  ['/project-library', 'Projects', FolderOpen],
  ['/examprep', 'ExamPrep', GraduationCap],
] as const;
const assignments = [
  ['/classwork', 'Classwork', School],
  ['/homework', 'Homework', ListChecks],
] as const;
const sections = [
  ['/', 'Home', House],
  ...sharedSections,
  ...assignments,
  ['/workspace', 'My Workspace', UserRound],
] as const;

const labs = {
  sqlcraft: {
    name: 'SQLCraft',
    icon: Database,
    description: 'Explore databases and practise SQL queries.',
    url: '/sqlcraft',
  },
  designcraft: {
    name: 'DesignCraft',
    icon: PenTool,
    description: 'Plan designs with mind maps, flowcharts and wireframes.',
    url: '/designcraft',
  },
  formcraft: {
    name: 'FormCraft',
    icon: PanelsTopLeft,
    description: 'Build interfaces and validate form entries.',
    url: import.meta.env.VITE_FORMCRAFT_URL,
  },
  codecraft: {
    name: 'CodeCraft',
    icon: CodeXml,
    description: 'Write and test programs.',
    url: import.meta.env.VITE_CODECRAFT_URL,
  },
  networkcraft: {
    name: 'NetworkCraft',
    icon: Network,
    description: 'Explore computer networks and connections.',
    url: import.meta.env.VITE_NETWORKCRAFT_URL,
  },
};
type Lab = keyof typeof labs;
const labIds = Object.keys(labs) as Lab[];

function LabLink({ id, detailed = false }: { id: Lab; detailed?: boolean }) {
  const { name, icon: Icon, description, url } = labs[id];
  const external = /^https:\/\//i.test(url);
  const internal = id === 'sqlcraft' || id === 'designcraft';
  const content = (
    <>
      <Icon aria-hidden="true" size={19} />
      <span>
        {name}
        {!detailed && !internal && !external && (
          <small
            className="soon"
            aria-label="Coming soon"
            title="Coming soon"
          />
        )}
        {detailed && (
          <small>
            {description} {!internal && !external && 'Coming soon.'}
          </small>
        )}
      </span>
    </>
  );
  return external ? (
    <a href={url}>{content}</a>
  ) : (
    <Link to={internal ? url : '/labs/' + id}>{content}</Link>
  );
}

const workspaceLinks = [
  ['/workspace', 'Dashboard', LayoutDashboard],
  ...sharedSections,
] as const;
const learningLinks = [
  ...assignments,
  ['/workspace/projects', 'My Projects', FolderOpen],
  ['/workspace/progress', 'My Progress', ChartColumn],
] as const;

function Sidebar({ close }: { close: () => void }) {
  return (
    <aside id="workspace-sidebar" className="workspace-sidebar">
      {(
        [
          ['Workspace', workspaceLinks],
          ['My Learning', learningLinks],
        ] as const
      ).map(([title, links]) => (
        <nav key={title} aria-label={title}>
          <div className="eyebrow">{title}</div>
          {links.map(([path, name, Icon]) => (
            <NavLink
              key={path}
              to={path}
              end={path === '/workspace'}
              onClick={close}
            >
              <Icon size={17} aria-hidden="true" />
              {name}
            </NavLink>
          ))}
        </nav>
      ))}
      <NavLink to="/account" onClick={close}>
        <Settings size={17} />
        Account settings
      </NavLink>
    </aside>
  );
}

export function usePlatformTheme() {
  return usePreference(
    'itcraft.theme',
    'light',
    (v): v is 'light' | 'dark' => v === 'dark' || v === 'light',
  );
}

export function Platform({
  children,
  user,
  logout,
  personal,
}: {
  children: ReactNode;
  user: User | null;
  logout: ReactNode;
  personal: boolean;
}) {
  const [theme, setTheme] = usePlatformTheme();
  const dark = theme === 'dark';
  const location = useLocation();
  const home = location.pathname === '/';
  const dashboard = !!user && !home;
  const [open, setOpen] = useState(() => window.innerWidth > 800);
  const toggleTheme = () => setTheme(dark ? 'light' : 'dark');
  return (
    <div className="platform" data-theme={theme}>
      <header className="platform-header">
        <div className="platform-bar">
          {dashboard && (
            <button
              className="icon-btn"
              aria-label="Toggle sidebar"
              aria-expanded={open}
              aria-controls="workspace-sidebar"
              onClick={() => setOpen(!open)}
            >
              <PanelLeft size={20} />
            </button>
          )}
          <Link className="brand" to="/">
            <span className="brand-mark">
              <Layers size={18} />
            </span>
            <span className="brand-name">ITCraft Lab</span>
          </Link>
          {!dashboard && (
            <nav aria-label="Lab shortcuts">
              {labIds.map((id) => (
                <LabLink key={id} id={id} />
              ))}
            </nav>
          )}
          <div className="platform-actions">
            <button
              className="icon-btn"
              onClick={toggleTheme}
              aria-label={dark ? 'Use light mode' : 'Use dark mode'}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            {user ? (
              <>
                {home && (
                  <Link className="btn btn-primary btn-sm" to="/workspace">
                    Dashboard
                  </Link>
                )}
                {logout}
              </>
            ) : (
              <>
                <Link
                  className="btn btn-ghost btn-sm"
                  state={home ? null : { destination: location }}
                  to="/sign-in"
                >
                  Sign in
                </Link>
                <Link
                  className="btn btn-primary btn-sm"
                  state={home ? null : { destination: location }}
                  to="/register"
                >
                  Create account
                </Link>
              </>
            )}
          </div>
        </div>
        {!dashboard && (
          <nav className="platform-nav" aria-label="Platform navigation">
            {sections.map(([path, name, Icon]) => (
              <NavLink key={path} to={path} end={path === '/'}>
                <Icon size={16} aria-hidden="true" />
                {name}
              </NavLink>
            ))}
          </nav>
        )}
      </header>
      <div className="workspace-layout">
        {dashboard && open && (
          <Sidebar
            close={() => {
              if (window.innerWidth <= 800) setOpen(false);
            }}
          />
        )}
        <main>
          {personal && user ? (
            <Routes>
              <Route
                path="/workspace/projects/:slug"
                element={<ProjectWorkspace />}
              />
              <Route
                path="/workspace/projects"
                element={
                  <section className="page">
                    <h1>My Projects</h1>
                    <RecentProjects all />
                  </section>
                }
              />
              <Route
                path="/workspace/progress"
                element={
                  <section className="page">
                    <h1>My Progress</h1>
                    <LearningProgress />
                  </section>
                }
              />
              <Route
                path="/account"
                element={
                  <section className="page">
                    <h1>Account settings</h1>
                    <article className="card card-pad">
                      <h2>{user.email}</h2>
                      <p>
                        Free account ·{' '}
                        {user.user_metadata?.account_type === 'teacher'
                          ? 'Teacher'
                          : 'Independent learner'}
                      </p>
                      <p>
                        Projects and progress are saved in this browser on this
                        device.
                      </p>
                      <button
                        className="btn btn-secondary"
                        onClick={toggleTheme}
                      >
                        Use {dark ? 'light' : 'dark'} mode
                      </button>
                    </article>
                  </section>
                }
              />
              <Route
                path="/workspace"
                element={<PersonalDashboard user={user} />}
              />
              <Route path="*" element={<Navigate replace to="/workspace" />} />
            </Routes>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}

export function Labs() {
  const { lab } = useParams();
  const selected = labIds.find((id) => id === lab);
  return (
    <section className="page">
      {selected ? (
        <>
          <h1>{labs[selected].name}</h1>
          <p>{labs[selected].description} This lab is coming soon.</p>
          <Link to="/labs">Browse labs</Link>
        </>
      ) : (
        <>
          <h1>Labs</h1>
          <div className="lab-list">
            {labIds.map((id) => (
              <LabLink key={id} id={id} detailed />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

type Project = {
  slug: string;
  title: string;
  mode: 'Guided' | 'Teacher-assigned' | 'Independent';
  brief: string;
  stages: { lab: Lab; task: string }[];
};
const projects: Project[] = [
  {
    slug: 'mobile-registration',
    title: 'Mobile Registration System',
    mode: 'Guided',
    brief:
      'Plan a mobile service that lets visitors register for an event and lets organisers find registrations.',
    stages: [
      {
        lab: 'designcraft',
        task: 'Sketch the registration journey and wireframe the mobile screens.',
      },
      {
        lab: 'formcraft',
        task: 'Design the entry form and decide how to validate each field.',
      },
      {
        lab: 'sqlcraft',
        task: 'Plan a registrations table and queries to find attendees.',
      },
    ],
  },
];

function ProjectCards({ items }: { items: Project[] }) {
  return (
    <div className="project-cards">
      {items.map((project) => (
        <article key={project.slug} className="card card-pad">
          <div className="eyebrow">{project.mode} project · Preview</div>
          <h2>
            <Smartphone size={18} /> {project.title}
          </h2>
          <p>{project.brief}</p>
          <p className="muted">
            {project.stages.map((stage) => labs[stage.lab].name).join(' · ')}
          </p>
          <Link
            className="btn btn-primary"
            to={'/workspace/projects/' + project.slug}
          >
            View in My Workspace
          </Link>
        </article>
      ))}
    </div>
  );
}

export function FeaturedProjects() {
  return (
    <section>
      <div className="section-title">
        <h2>Featured projects</h2>
        <Link to="/project-library">All projects</Link>
      </div>
      <ProjectCards items={projects.slice(0, 1)} />
    </section>
  );
}

export function ProjectLibrary() {
  return (
    <section className="page">
      <h1>Projects</h1>
      <ProjectCards items={projects} />
    </section>
  );
}

function ProjectWorkspace() {
  const { slug } = useParams();
  const project = projects.find((item) => item.slug === slug);
  if (!project) return <Navigate replace to="/project-library" />;
  return (
    <section className="page">
      <Link to="/workspace">My Workspace</Link>
      <h1>{project.title}</h1>
      <p>{project.brief}</p>
      <h2>Project outline</h2>
      <ol>
        {project.stages.map((stage) => (
          <li key={stage.lab}>
            <strong>{labs[stage.lab].name}</strong> — {stage.task}
          </li>
        ))}
      </ol>
      <p className="muted">This is a preview. Lab work is saved separately.</p>
      <nav className="workspace-links" aria-label="Project labs">
        {project.stages.map(({ lab }) => (
          <LabLink key={lab} id={lab} />
        ))}
      </nav>
    </section>
  );
}

function RecentProjects({ all = false }: { all?: boolean }) {
  const { projects } = useWorkspace();
  let saved;
  try {
    saved = projects.list();
  } catch {
    return (
      <p role="alert">
        Could not read projects.{' '}
        <Link to="/projects">Open DesignCraft recovery</Link>
      </p>
    );
  }
  return (
    <>
      {!saved.length && (
        <p className="muted">
          No projects yet. Create a design to see it here.
        </p>
      )}
      {(all ? saved : saved.slice(0, 3)).map((item) => (
        <Link
          className="saved-project"
          key={item.id}
          to={'/projects/' + item.id}
        >
          {item.name}
          <small>{toolNames[item.tool]}</small>
        </Link>
      ))}
      <Link to="/projects">Manage DesignCraft projects</Link>
    </>
  );
}

function LearningProgress() {
  const { lessons, storage } = useWorkspace();
  const records = lessons.listAll();
  const completed = records.filter(
    (r) => r.completionStatus === 'complete',
  ).length;
  const started = records.filter(
    (r) => r.completionStatus === 'in-progress',
  ).length;
  let sql: { complete: boolean }[] | undefined;
  try {
    const activity: unknown = JSON.parse(
      storage.getItem('sqlcraft.activity.v2') ?? '{}',
    );
    if (validActivity(activity)) sql = Object.values(activity);
  } catch {
    /* Preserve unreadable browser data. */
  }
  return (
    <>
      {!started && !completed && sql?.length === 0 && (
        <p className="muted">
          Start a lesson or try a challenge to see your progress.
        </p>
      )}
      <p>
        <Link to="/designcraft">DesignCraft</Link> · {completed} of{' '}
        {records.length} lessons complete · {started} in progress
      </p>
      <Link to="/sqlcraft/progress">SQLCraft</Link> ·{' '}
      {sql
        ? 'Challenges completed · ' +
          sql.filter((entry) => entry.complete).length
        : 'Progress unavailable'}
    </>
  );
}

function PersonalDashboard({ user }: { user: User }) {
  const name = user.email?.split('@')[0];
  return (
    <div className="page">
      <div className="eyebrow">Free account · My Workspace</div>
      <h1>Welcome{name && ', ' + name}!</h1>
      <div className="section-title">
        <h2>Quick access</h2>
        <Link to="/labs">All labs</Link>
      </div>
      <div className="lab-list">
        {labIds
          .filter((id) => id === 'formcraft' || labs[id].url)
          .map((id) => (
            <LabLink key={id} id={id} detailed />
          ))}
      </div>
      <div className="dashboard-summary">
        <section className="card card-pad">
          <h2>
            <FolderClock size={19} /> Recent projects
          </h2>
          <RecentProjects />
        </section>
        <section className="card card-pad">
          <h2>
            <ChartColumn size={19} /> Learning progress
          </h2>
          <LearningProgress />
        </section>
      </div>
      <FeaturedProjects />
    </div>
  );
}

type Topic = {
  title: string;
  labs: Lab[];
  resources: string[];
  activities: string[];
  projectSlugs: string[];
  examQuestions: string[];
};
type Qualification = {
  title: string;
  units: { title: string; topics: Topic[] }[];
};
const qualifications: Qualification[] = [
  {
    title: 'OCR Cambridge National in IT (J836)',
    units: [
      {
        title: 'R050 · IT in the digital world',
        topics: [
          {
            title: 'Topic area 1 · Design tools',
            labs: ['designcraft'],
            resources: ['/resources'],
            activities: ['/lab/wireframe'],
            projectSlugs: ['mobile-registration'],
            examQuestions: [],
          },
        ],
      },
    ],
  },
];

export function Curriculum() {
  return (
    <section className="page">
      <h1>Curriculum</h1>
      {qualifications.map((qualification) => (
        <article className="card card-pad" key={qualification.title}>
          <h2>{qualification.title}</h2>
          {qualification.units.map((unit) => (
            <section key={unit.title}>
              <h3>{unit.title}</h3>
              {unit.topics.map((topic) => (
                <details key={topic.title}>
                  <summary>{topic.title}</summary>
                  <nav className="workspace-links">
                    {topic.labs.map((id) => (
                      <LabLink key={id} id={id} />
                    ))}
                    {topic.resources.map((path) => (
                      <Link key={path} to={path}>
                        Design examples
                      </Link>
                    ))}
                    {topic.activities.map((path) => (
                      <Link key={path} to={path}>
                        Wireframe activity
                      </Link>
                    ))}
                    {topic.projectSlugs.length > 0 && (
                      <Link to="/project-library">Related projects</Link>
                    )}
                  </nav>
                </details>
              ))}
            </section>
          ))}
        </article>
      ))}
    </section>
  );
}

export function Placeholder({ title }: { title: string }) {
  return (
    <section className="page">
      <h1>{title}</h1>
      <p>This section is coming soon.</p>
      <Link to="/labs">Explore the labs</Link>
    </section>
  );
}
