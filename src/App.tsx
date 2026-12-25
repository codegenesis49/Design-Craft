import { FormLab } from './learning/Forms';
import { Guided } from './learning/Project';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { Suspense } from 'react';
import { lazyPage } from './shared/updates';
import { PenTool } from 'lucide-react';
import Dashboard from './components/Dashboard';
import Journey from './components/Journey';
import Evidence from './components/Evidence';
import Projects, { ProjectEditor } from './components/Projects';
import WordBank from './components/Glossary';
import ResourcesPage from './components/LearningResources';
import AssessmentPage from './components/ExamPractice';
import { isPlatformPath } from './platform';
import { PublicPages } from './platform/Public';
import { ColourMenu } from './reading/colour';
import StorageNotice from './components/StorageNotice';

const SQLCraft = lazyPage(() => import('./sqlcraft/LearningApp'));
const NetworkCraft = lazyPage(() => import('./networkcraft/NetworkCraft'));
const ExamPrep = lazyPage(() => import('./examprep/ExamPrepApp'));
const ContentAdmin = lazyPage(() => import('./content-admin/ContentAdmin'));
const HomeworkPage = lazyPage(() => import('./homework/Work'));
const LabsApp = lazyPage(() => import('./labs/LabsApp'));
const LessonScreens = lazyPage(() => import('./lessons/Screens'));
const LAB_PATH = /^\/(systemscraft|codecraft|emerging|studio|missions|assignment)(\/|$)/;

export default function App() {
  const loc = useLocation();
  if (/^\/formcraft(\/|$)/.test(loc.pathname)) return <FormLab />;
  if (loc.pathname.startsWith('/project/'))
    return <Guided id={loc.pathname.split('/')[2]} />;
  if (loc.pathname === '/sqlcraft' || loc.pathname.startsWith('/sqlcraft/')) {
    return (
      <Routes>
        <Route
          path="/sqlcraft/*"
          element={
            <Suspense fallback={<p role="status">Loading SQLCraft…</p>}>
              <SQLCraft />
            </Suspense>
          }
        />
      </Routes>
    );
  }
  if (/^\/networkcraft(\/|$)/.test(loc.pathname))
    return (
      <Suspense fallback={<p role="status">Loading NetworkCraft…</p>}>
        <NetworkCraft />
      </Suspense>
    );
  if (/^\/h\/./.test(loc.pathname))
    return (
      <Suspense fallback={<p role="status">Loading homework…</p>}>
        <HomeworkPage />
      </Suspense>
    );
  if (/^\/(lesson|teacher\/lessons)(\/|$)/.test(loc.pathname))
    return (
      <Suspense fallback={<p role="status">Loading your lesson…</p>}>
        <LessonScreens />
      </Suspense>
    );
  if (LAB_PATH.test(loc.pathname))
    return (
      <Suspense fallback={<p role="status">Loading lab…</p>}>
        <LabsApp />
      </Suspense>
    );
  if (/^\/examprep(\/|$)/.test(loc.pathname))
    return (
      <Suspense fallback={<p role="status">Loading ExamPrep…</p>}>
        <ExamPrep />
      </Suspense>
    );
  if (/^\/content-admin(\/|$)/.test(loc.pathname))
    return (
      <Suspense fallback={<p role="status">Loading content management…</p>}>
        <ContentAdmin />
      </Suspense>
    );
  if (isPlatformPath(loc.pathname)) return <PublicPages />;
  const inEvidence = loc.pathname.startsWith('/evidence');
  return (
    <div className="shell">
      <header className={`topbar ${inEvidence ? 'no-print' : ''}`}>
        <Link
          to="/designcraft"
          className="brand"
          aria-label="DesignCraft dashboard"
        >
          <span className="brand-mark" aria-hidden="true">
            <PenTool size={16} />
          </span>
          <span className="brand-name">DesignCraft</span>
        </Link>
        <span className="brand-suite">
          Design Lab · OCR J836 · R050 Topic Area 1
        </span>
        <nav className="topbar-nav" aria-label="Main navigation">
          <Link className="btn btn-ghost btn-sm" to="/designcraft">
            Dashboard
          </Link>
          <Link className="btn btn-ghost btn-sm" to="/designcraft/projects">
            My Projects
          </Link>
          <Link className="btn btn-ghost btn-sm" to="/sqlcraft">
            SQLCraft
          </Link>
          <Link className="btn btn-ghost btn-sm" to="/resources">
            Examples
          </Link>
          <Link className="btn btn-ghost btn-sm" to="/glossary">
            Word bank
          </Link>
          <Link className="btn btn-ghost btn-sm" to="/assessment">
            Final assessment
          </Link>
          <Link className="btn btn-ghost btn-sm" to="/lab/mindmap">
            Mind Maps
          </Link>
          <Link className="btn btn-ghost btn-sm" to="/lab/flowchart">
            Flowcharts
          </Link>
          <Link className="btn btn-ghost btn-sm" to="/lab/visualisation">
            Visualisation
          </Link>
          <Link className="btn btn-ghost btn-sm" to="/lab/wireframe">
            Wireframes
          </Link>
          <ColourMenu />
        </nav>
      </header>
      <main className="main">
        <StorageNotice />
        <Routes>
          <Route path="/designcraft" element={<Dashboard />} />
          <Route
            path="/lab/mindmap"
            element={<Journey key="mindmap" moduleId="mindmap" />}
          />
          <Route
            path="/lab/flowchart"
            element={<Journey key="flowchart" moduleId="flowchart" />}
          />
          <Route
            path="/lab/visualisation"
            element={<Journey key="visualisation" moduleId="visualisation" />}
          />
          <Route
            path="/lab/wireframe"
            element={<Journey key="wireframe" moduleId="wireframe" />}
          />
          <Route path="/evidence/:moduleId" element={<Evidence />} />
          <Route path="/designcraft/projects" element={<Projects />} />
          <Route path="/projects/:id" element={<ProjectEditor />} />
          <Route path="/resources" element={<ResourcesPage />} />
          <Route path="/glossary" element={<WordBank />} />
          <Route path="/assessment" element={<AssessmentPage />} />
        </Routes>
      </main>
    </div>
  );
}
