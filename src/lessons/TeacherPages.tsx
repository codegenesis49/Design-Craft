// Teacher pages inside the dashboard: Do Now, My lessons, the planner and the
// curriculum library.
import { Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { lazyPage } from '../shared/updates';
import '../homework/homework.css';
import './lessons.css';

const DoNow = lazyPage(() => import('./DoNow'));
export default function TeacherPages() {
  const [, , page] = useLocation().pathname.split('/');
  return <Suspense fallback={<p role="status">Loading…</p>}>{page === 'do-now' ? <DoNow /> : null}</Suspense>;
}
