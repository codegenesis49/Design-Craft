// Full-screen lesson pages: the pupil's lesson, the lesson editor, the teacher's
// live screen, the board view and printing.
import { Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { lazyPage } from '../shared/updates';

const Pupil = lazyPage(() => import('./Pupil'));
const Live = lazyPage(() => import('./Live'));
const PrintPage = lazyPage(() => import('./Print'));
const Builder = lazyPage(() => import('./Builder'));
const Projector = lazyPage(() => import('./Projector'));
export default function LessonScreens() {
  const [, first, , view, id] = useLocation().pathname.split('/');
  return (
    <Suspense fallback={<p role="status">Loading your lesson…</p>}>
      {first === 'lesson' ? <Pupil /> : view === 'edit' ? <Builder key={id} /> : view === 'print' ? <PrintPage key={id} /> : view === 'project' ? <Projector key={id} /> : <Live key={id} />}
    </Suspense>
  );
}
