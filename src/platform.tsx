import type { ReactNode } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import {
  BookOpen,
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
import { usePreference } from './sqlcraft/preferences';
import './platform.css';

export function isPlatformPath(path: string) {
  return (
    path === '/' ||
    /^\/(curriculum|labs|project-library|examprep|classwork|homework|workspace)(\/|$)/.test(
      path,
    )
  );
}

const sections = [
  ['/', 'Home', House],
  ['/curriculum', 'Curriculum', BookOpen],
  ['/labs', 'Labs', Layers],
  ['/project-library', 'Projects', FolderOpen],
  ['/examprep', 'ExamPrep', GraduationCap],
  ['/classwork', 'Classwork', School],
  ['/homework', 'Homework', ListChecks],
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

export function Platform({ children }: { children: ReactNode }) {
  const [theme, setTheme] = usePreference(
    'itcraft.theme',
    'light',
    (v): v is 'light' | 'dark' => v === 'dark' || v === 'light',
  );
  const dark = theme === 'dark';
  return (
    <div className="platform" data-theme={theme}>
      <header className="platform-header">
        <div className="platform-bar">
          <Link className="brand" to="/">
            <span className="brand-mark">
              <Layers size={18} />
            </span>
            <span className="brand-name">ITCraft Lab</span>
          </Link>
          <nav aria-label="Lab shortcuts">
            {labIds.map((id) => (
              <LabLink key={id} id={id} />
            ))}
          </nav>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setTheme(dark ? 'light' : 'dark')}
            aria-label={dark ? 'Use light mode' : 'Use dark mode'}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
        <nav className="platform-nav" aria-label="Platform navigation">
          {sections.map(([path, name, Icon]) => (
            <NavLink key={path} to={path} end={path === '/'}>
              <Icon size={16} aria-hidden="true" />
              {name}
            </NavLink>
          ))}
        </nav>
      </header>
      <main>{children}</main>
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

export function ProjectLibrary() {
  return (
    <section className="page">
      <h1>Projects</h1>
      {projects.map((project) => (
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
    </section>
  );
}

export function PersonalWorkspace({
  email,
  teacher,
}: {
  email?: string;
  teacher: boolean;
}) {
  const { slug } = useParams();
  const project = projects.find((item) => item.slug === slug);
  return (
    <section className="page">
      {project ? (
        <>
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
          <p className="muted">
            This is a preview. Lab work is saved separately.
          </p>
        </>
      ) : (
        <>
          <h1>My Workspace</h1>
          <p>
            {email} · {teacher ? 'Teacher' : 'Independent learner'}
          </p>
          <p>Projects and progress are saved in this browser on this device.</p>
          <nav className="workspace-links">
            <Link to="/projects">My Projects</Link>
            <Link to="/sqlcraft/progress">SQLCraft progress</Link>
          </nav>
          <h2>Project previews</h2>
          {projects.map((item) => (
            <Link key={item.slug} to={'/workspace/projects/' + item.slug}>
              {item.title}
            </Link>
          ))}
        </>
      )}
    </section>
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
