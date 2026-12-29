import { FormLab } from './learning/Forms';
import { Guided } from './learning/Project';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { Suspense } from 'react';
import { lazyPage } from './shared/updates';
import { PenTool } from 'lucide-react';
import { Challenges, EditorHome, NewDesign, Templates } from './components/DesignHome';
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
const ExportPaper = lazyPage(() => import('./paper/ui/ExportPaper'));
const PaperBuilder = lazyPage(() => import('./paper/ui/Build'));
const ExamPrep = lazyPage(() => import('./examprep/ExamPrepApp'));
const ContentAdmin = lazyPage(() => import('./content-admin/ContentAdmin'));
const HomeworkPage = lazyPage(() => import('./homework/Work'));
const LabsApp = lazyPage(() => import('./labs/LabsApp'));
const LessonScreens = lazyPage(() => import('./lessons/Screens'));
const Runner = lazyPage(() => import('./runner/RunnerApp'));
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
  if (loc.pathname === '/teacher/assessments/new')
    return (
      <Suspense fallback={<p role="status">Loading the paper builder…</p>}>
        <PaperBuilder />
      </Suspense>
    );
  if (/^\/teacher\/papers\/./.test(loc.pathname))
    return (
      <Suspense fallback={<p role="status">Loading the paper…</p>}>
        <ExportPaper />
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
  if (/^\/cache-dash\/?$/.test(loc.pathname))
    return (
      <Suspense fallback={<p role="status">Loading Cache Dash…</p>}>
        <Runner />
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
          aria-label="DesignCraft editor"
        >
          <span className="brand-mark" aria-hidden="true">
            <PenTool size={16} />
          </span>
          <span className="brand-name">DesignCraft</span>
        </Link>
        <span className="brand-suite">
          <Link to="/labs">ITCraft Lab</Link>
        </span>
        <nav className="topbar-nav" aria-label="Main navigation">
          {[['/designcraft', 'Editor'], ['/designcraft/challenges', 'Challenges'], ['/designcraft/templates', 'Templates'], ['/designcraft/projects', 'My Projects']].map(([to, name]) => (
            <NavLink key={to} className="btn btn-ghost btn-sm" to={to} end>{name}</NavLink>
          ))}
          <ColourMenu />
        </nav>
      </header>
      <main className="main">
        <StorageNotice />
        <Routes>
          <Route path="/designcraft" element={<EditorHome />} />
          <Route path="/designcraft/challenges" element={<Challenges />} />
          <Route path="/designcraft/templates" element={<Templates />} />
          <Route path="/designcraft/new" element={<NewDesign key={loc.search} />} />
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
