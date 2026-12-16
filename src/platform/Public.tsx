import { Library, ChallengeLinks, Forms } from '../learning/Library';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { ArrowRight, LogIn, PenLine } from 'lucide-react';

const WhiteboardLanding = lazy(() => import('../whiteboard/Landing'));

// Digital Whiteboard sits at the top of the homepage: a pupil reaches the
// join form in one click.
function WhiteboardBanner() {
  return (
    <section className="panel wb-banner">
      <span className="wb-banner-mark" aria-hidden>
        <PenLine size={28} />
      </span>
      <div>
        <div className="overline">New · Digital Whiteboard</div>
        <h2>Think. Respond. Discuss. Improve.</h2>
        <p>
          Ask questions, collect live responses and check every pupil&apos;s
          understanding.
        </p>
      </div>
      <div className="wb-banner-actions">
        <Link className="action primary" to="/whiteboard/join">
          <LogIn size={18} /> Join Whiteboard
        </Link>
        <Link className="action outline" to="/whiteboard">
          Open Digital Whiteboard <ArrowRight size={16} />
        </Link>
      </div>
    </section>
  );
}
import {
  labs,
  ToolGrid,
  Labs,
  ProjectCard,
  ProjectLibrary,
  ProjectOutline,
  SectionHeader,
} from './Catalog';

function LandingPage() {
  return (
    <>
      <section className="public-hero">
        <div className="overline">LEARN · BUILD · EXPERIMENT</div>
        <h1>Learn computing by building.</h1>
        <p>Interactive labs and real-world computing projects.</p>
      </section>
      <WhiteboardBanner />
      <section>
        <h2>Explore our tools</h2>
        <p>Choose a tool to start learning and experimenting.</p>
        <ToolGrid />
      </section>
      <section className="featured">
        <SectionHeader title="Featured projects">
          <Link to="/projects">View all projects</Link>
        </SectionHeader>
        <Library />
      </section>
    </>
  );
}

export function PublicPages() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/labs/:lab?" element={<Labs />} />
      <Route
        path="/whiteboard"
        element={
          <Suspense fallback={<p role="status">Loading…</p>}>
            <WhiteboardLanding />
          </Suspense>
        }
      />
      <Route
        path="/project-library/novafest"
        element={<Navigate replace to="/project/novafest" />}
      />
      <Route
        path="/project-library/canteen"
        element={<Navigate replace to="/project/canteen" />}
      />
      <Route path="/projects" element={<ProjectLibrary />} />
      <Route
        path="/project-library"
        element={<Navigate replace to="/projects" />}
      />
      <Route
        path="/project-library/mobile-registration"
        element={<ProjectOutline />}
      />
      <Route path="/curriculum" element={<Curriculum />} />
      {['ExamPrep', 'Classwork', 'Homework', 'Contact'].map((title) => (
        <Route
          key={title}
          path={'/' + title.toLowerCase()}
          element={<Placeholder title={title} />}
        />
      ))}
      <Route
        path="/about"
        element={
          <section>
            <h1>About ITCraft Lab</h1>
            <p>
              Practise computing skills through interactive labs and guided
              projects. Start as a guest or sign in to open your personal
              dashboard.
            </p>
          </section>
        }
      />
      <Route
        path="/privacy"
        element={
          <section>
            <h1>Privacy</h1>
            <p>
              Supabase handles account registration and sign-in. Projects and
              learning progress stay in this browser. Sign out after using a
              shared computer and use separate browser profiles to keep local
              files private.
            </p>
          </section>
        }
      />
    </Routes>
  );
}
type Topic = {
  title: string;
  labs: string[];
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

export function Curriculum({ personal = false }: { personal?: boolean }) {
  return (
    <section>
      <h1>Curriculum</h1>
      <Library />
      {qualifications.map((qualification) => (
        <article className="panel" key={qualification.title}>
          <h2>{qualification.title}</h2>
          {qualification.units.map((unit) => (
            <section key={unit.title}>
              <h3>{unit.title}</h3>
              {unit.topics.map((topic) => (
                <details key={topic.title}>
                  <summary>{topic.title}</summary>
                  <nav className="workspace-links">
                    {topic.labs.map((id) => (
                      <Link key={id} to={labs[id].url ?? '/labs'}>
                        {labs[id].name}
                      </Link>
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
                      <Link to={personal ? '/dashboard/projects' : '/projects'}>
                        Related projects
                      </Link>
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

export function Placeholder({
  title,
  personal = false,
}: {
  title: string;
  personal?: boolean;
}) {
  return (
    <section>
      <h1>{title}</h1>
      <p>This section is coming soon.</p>
      <Link to={personal ? '/dashboard/labs' : '/labs'}>Explore the labs</Link>
    </section>
  );
}
