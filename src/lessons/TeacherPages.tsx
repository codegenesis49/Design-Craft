// Teacher pages inside the dashboard: Do Now, My lessons, the planner and the
// curriculum library.
import { Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { lazyPage } from '../shared/updates';
import '../homework/homework.css';
import './lessons.css';

const MyLessons = lazyPage(() => import('./MyLessons'));
const Builder = lazyPage(() => import('./Builder'));
const DoNow = lazyPage(() => import('./DoNow'));
const Planner = lazyPage(() => import('./Planner'));
const Curriculum = lazyPage(() => import('./Curriculum'));
const ClassReport = lazyPage(() => import('./ClassReport'));

export default function TeacherPages() {
  return (
    <Suspense fallback={<p role="status">Loading…</p>}>
      <Routes>
        <Route path="/teacher/do-now" element={<DoNow />} />
        <Route path="/teacher/lessons" element={<MyLessons />} />
        <Route path="/teacher/lessons/edit/:id" element={<Builder />} />
        <Route path="/teacher/lessons/class/:id" element={<ClassReport />} />
        <Route path="/teacher/planner" element={<Planner />} />
        <Route path="/teacher/curriculum/*" element={<Curriculum />} />
        <Route path="*" element={<MyLessons />} />
      </Routes>
    </Suspense>
  );
}
