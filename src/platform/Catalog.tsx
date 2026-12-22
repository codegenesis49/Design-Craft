import { Library, ChallengeLinks, Forms } from '../learning/Library';
import type { CSSProperties, ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  CircuitBoard,
  Code2,
  Cpu,
  Sprout,
  Database,
  GraduationCap,
  LayoutTemplate,
  Network,
  PenTool,
  type LucideIcon,
} from 'lucide-react';

function externalUrl(value?: string) {
  try {
    const url = new URL(value ?? '');
    if (url.protocol === 'https:') return url.href;
  } catch {
    /* Use the local fallback or coming-soon state if the override is invalid. */
  }
}

type Lab = {
  name: string;
  icon: LucideIcon;
  accent: string;
  description: string;
  url?: string;
};
export const labs: Record<string, Lab> = {
  formcraft: {
    name: 'FormCraft',
    icon: LayoutTemplate,
    accent: '#4054D8',
    description:
      'Build interactive forms, implement data validation and test user inputs.',
    url: externalUrl(import.meta.env.VITE_FORMCRAFT_URL) ?? '/formcraft',
  },
  sqlcraft: {
    name: 'SQLCraft',
    icon: Database,
    accent: '#059669',
    description: 'Explore databases, create tables and practise SQL queries.',
    url: '/sqlcraft',
  },
  designcraft: {
    name: 'DesignCraft',
    icon: PenTool,
    accent: '#9333EA',
    description:
      'Create mind maps, wireframes, flowcharts and interface designs.',
    url: '/designcraft',
  },
  codecraft: {
    name: 'CodeCraft',
    icon: Code2,
    accent: '#D97706',
    description: 'Develop programming and computational thinking skills.',
    url: externalUrl(import.meta.env.VITE_CODECRAFT_URL) ?? '/codecraft',
  },
  networkcraft: {
    name: 'NetworkCraft',
    icon: Network,
    accent: '#0891B2',
    description: 'Explore computer networks and communication protocols.',
    url: externalUrl(import.meta.env.VITE_NETWORKCRAFT_URL) ?? '/networkcraft',
  },
  systemscraft: {
    name: 'SystemsCraft',
    icon: Cpu,
    accent: '#7C3AED',
    description:
      'Explore how computers work: build a PC, watch the CPU run, and investigate memory, storage and the OS.',
    url: '/systemscraft',
  },
  emerging: {
    name: 'IoTCraft',
    icon: Sprout,
    accent: '#16A34A',
    description: 'Build smart systems in 3D: sensors, rules, the cloud and a phone app.',
    url: '/emerging/iot',
  },
};

/** A lab may be overridden with an external address (VITE_*_URL). */
export function LabLink({
  url,
  ...props
}: {
  url: string;
  className: string;
  style: CSSProperties;
  children: ReactNode;
}) {
  return url.startsWith('/') ? (
    <Link {...props} to={url} />
  ) : (
    <a {...props} href={url} />
  );
}

function LabCard({ lab, compact }: { lab: Lab; compact: boolean }) {
  const { name, icon: Icon, accent, description, url } = lab;
  const props = {
    className: 'panel lab-card',
    style: { '--accent': accent } as CSSProperties,
  };
  const content = (
    <>
      <span className="lab-icon">
        <Icon size={compact ? 22 : 26} aria-hidden />
      </span>
      <h3>{name}</h3>
      {!compact && <p>{description}</p>}
      {url ? (
        <span className="lab-action">
          {compact ? 'Open lab' : 'Launch lab'} <ArrowRight size={16} />
        </span>
      ) : (
        <span className="lab-status">Coming soon</span>
      )}
    </>
  );
  if (!url) return <article {...props}>{content}</article>;
  return (
    <LabLink {...props} url={url}>
      {content}
    </LabLink>
  );
}

export const tools: Lab[] = [
  {
    ...labs.formcraft,
    description: 'Build forms, validate input and test them.',
  },
  {
    ...labs.sqlcraft,
    description: 'Create tables and write SQL queries.',
  },
  {
    ...labs.designcraft,
    description: 'Draw wireframes and flowcharts.',
  },
  {
    ...labs.codecraft,
    description: 'Write and step through Python programs.',
  },
  {
    ...labs.networkcraft,
    description: 'Build networks and trace the data.',
  },
  {
    name: 'ExamPrep',
    icon: GraduationCap,
    accent: '#BE4078',
    description: 'Exam questions, papers and flashcards.',
    url: '/examprep',
  },
  {
    ...labs.systemscraft,
    description: 'Build a PC and watch the CPU run.',
  },
  {
    name: 'LogicCraft',
    icon: CircuitBoard,
    accent: '#2563EB',
    description: 'Wire up logic gates and test the circuit.',
    url: '/systemscraft/logic',
  },
  {
    ...labs.emerging,
    description: 'Build smart homes and greenhouses in 3D.',
  },
];

export function LabGrid({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? 'lab-grid compact' : 'lab-grid'}>
      {Object.values(labs).map((lab) => (
        <LabCard key={lab.name} lab={lab} compact={compact} />
      ))}
    </div>
  );
}

export function Labs() {
  const { lab } = useParams();
  const selected = lab && Object.keys(labs).includes(lab) ? labs[lab] : null;
  if (selected?.url?.startsWith('/'))
    return <Navigate replace to={selected.url} />;
  return (
    <section>
      <h1>Labs</h1>
      {selected ? (
        <>
          <LabCard lab={selected} compact={false} />
          <Link to="/labs">Browse labs</Link>
        </>
      ) : (
        <LabGrid />
      )}
    </section>
  );
}

export function SectionHeader({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="section-heading">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

function RegistrationScreen() {
  return (
    <svg className="registration" viewBox="0 0 120 144" aria-hidden="true">
      <rect width="120" height="144" rx="10" fill="#EEF2FF" />
      <rect
        x="27"
        y="12"
        width="66"
        height="120"
        rx="11"
        stroke="#4054D8"
        strokeWidth="3"
        fill="#fff"
      />
      <rect x="50" y="17" width="20" height="3" rx="1.5" fill="#4054D8" />
      <circle cx="60" cy="34" r="9" fill="#E0E7FF" />
      <circle cx="60" cy="32" r="3" fill="#4054D8" />
      <path d="M54 40a6 5 0 0 1 12 0" fill="#4054D8" />
      {[49, 66, 83].map((y) => (
        <g key={y}>
          <rect
            x="36"
            y={y}
            width="48"
            height="11"
            rx="3"
            fill="#F8FAFC"
            stroke="#C7D2FE"
          />
          <rect x="40" y={y + 4} width="22" height="3" rx="1" fill="#C7D2FE" />
        </g>
      ))}
      <rect x="36" y="102" width="48" height="13" rx="4" fill="#4054D8" />
      <text x="60" y="111" textAnchor="middle" fontSize="7" fill="white">
        Register
      </text>
      <rect x="49" y="124" width="22" height="2" rx="1" fill="#C7D2FE" />
    </svg>
  );
}

const project = {
  slug: 'mobile-registration',
  title: 'Mobile Registration System',
  brief:
    'Design a registration form, implement validation rules, connect a database and test your application.',
  stages: [
    {
      lab: 'formcraft',
      task: 'Design the registration form and decide how to validate each field.',
    },
    {
      lab: 'sqlcraft',
      task: 'Plan a registrations table and queries to find attendees.',
    },
  ],
};

export function ProjectCard({ personal = false }: { personal?: boolean }) {
  return (
    <article className="panel featured-card">
      <RegistrationScreen />
      <div>
        <div className="overline">Guided project · Beginner</div>
        <h3>{project.title}</h3>
        <p>{project.brief}</p>
        <p className="tools">Required tools: FormCraft and SQLCraft.</p>
        <div className="project-link">
          <Link
            to={
              (personal ? '/dashboard/projects/' : '/project-library/') +
              project.slug
            }
          >
            Explore project <ArrowRight size={16} />
          </Link>
          <span>Preview</span>
        </div>
      </div>
    </article>
  );
}

export function ProjectLibrary({ personal = false }: { personal?: boolean }) {
  return (
    <section>
      <div className="library-head">
        <h1>Projects</h1>
        <Link className="action outline" to="/designcraft/projects">
          My DesignCraft projects
        </Link>
      </div>
      <Library filter />
      <ProjectCard personal={personal} />
    </section>
  );
}

export function ProjectOutline({ personal = false }: { personal?: boolean }) {
  return (
    <section>
      <div className="overline">Guided project · Preview</div>
      <h1>{project.title}</h1>
      <p>{project.brief}</p>
      <div className="panel">
        <h2>Project outline</h2>
        <ol>
          {project.stages.map(({ lab, task }) => (
            <li key={lab}>
              <strong>{labs[lab].name}</strong> — {task}
            </li>
          ))}
        </ol>
        <p>
          Lab integration is coming soon. You can practise in each lab
          separately.
        </p>
        {!personal && (
          <Link to={'/dashboard/projects/' + project.slug}>
            View in My Workspace
          </Link>
        )}
      </div>
      <div className="lab-grid">
        {project.stages.map(({ lab }) => (
          <LabCard key={lab} lab={labs[lab]} compact={false} />
        ))}
      </div>
    </section>
  );
}
