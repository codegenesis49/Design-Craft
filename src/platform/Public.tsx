import { Library, ChallengeLinks, Forms } from '../learning/Library';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { Suspense } from 'react';
import { lazyPage } from '../shared/updates';

const WhiteboardLanding = lazyPage(() => import('../whiteboard/Landing'));
const CurriculumLibrary = lazyPage(() => import('../lessons/Curriculum'));
const PrivacyNotice = lazyPage(() => import('./Privacy'));

import {
  labs,
  Labs,
  ProjectCard,
  ProjectLibrary,
  ProjectOutline,
} from './Catalog';
import { LandingPage } from './Landing';
import { ContactPage } from './Contact';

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
      <Route path="/curriculum/*" element={<Suspense fallback={<p role="status">Loading…</p>}><CurriculumLibrary /></Suspense>} />
      {['Classwork', 'Homework'].map((title) => (
        <Route
          key={title}
          path={'/' + title.toLowerCase()}
          element={<Placeholder title={title} />}
        />
      ))}
      <Route path="/contact" element={<ContactPage />} />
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
          <Suspense fallback={<p role="status">Loading…</p>}>
            <PrivacyNotice />
          </Suspense>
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

export function ExamPrepLaunch() {
  return (
    <section>
      <h1>ExamPrep</h1>
      <p>
        Topic practice, mock papers with a timer, exam technique and targeted
        revision for OCR J836 R050.
      </p>
      <Link className="action" to="/examprep">
        Open ExamPrep
      </Link>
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
