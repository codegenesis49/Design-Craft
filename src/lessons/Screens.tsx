// Full-screen lesson pages: the pupil's lesson, the teacher's live screen, the
// board view and printing.
import { Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { lazyPage } from '../shared/updates';

const Pupil = lazyPage(() => import('./Pupil'));
const Live = lazyPage(() => import('./Live'));
const Projector = lazyPage(() => import('./Projector'));
export default function LessonScreens() {
  const [, first, , view, id] = useLocation().pathname.split('/');
  return (
    <Suspense fallback={<p role="status">Loading your lesson…</p>}>
      {first === 'lesson' ? <Pupil /> : view === 'project' ? <Projector key={id} /> : <Live key={id} />}
    </Suspense>
  );
}
