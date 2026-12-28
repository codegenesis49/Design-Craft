// Teacher pages inside the dashboard: My lessons with the planner, assessments
// with Do Now, and the curriculum library. The lesson editor has the whole screen: see Screens.tsx.
import { Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { lazyPage } from '../shared/updates';
import '../homework/homework.css';
import './lessons.css';

const MyLessons = lazyPage(() => import('./MyLessons'));
const NewLesson = lazyPage(() => import('./NewLesson'));
const LessonSequence = lazyPage(() => import('./NewLesson').then((m) => ({ default: m.LessonSequence })));
const DoNow = lazyPage(() => import('./DoNow'));
const Planner = lazyPage(() => import('./Planner'));
const Curriculum = lazyPage(() => import('./Curriculum'));
const Assessments = lazyPage(() => import('./Assessments'));
const ModelPage = lazyPage(() => import('./TeachDesign'));
const ClassReport = lazyPage(() => import('./ClassReport'));

export default function TeacherPages() {
  return (
    <Suspense fallback={<p role="status">Loading…</p>}>
      <Routes>
        <Route path="/teacher/do-now" element={<DoNow />} />
        <Route path="/teacher/lessons" element={<MyLessons />} />
        <Route path="/teacher/lessons/new" element={<NewLesson />} />
        <Route path="/teacher/lessons/sequence" element={<LessonSequence />} />
        <Route path="/teacher/lessons/class/:id" element={<ClassReport />} />
        <Route path="/teacher/planner" element={<MyLessons planner={<Planner />} />} />
        <Route path="/teacher/assessments/*" element={<Assessments />} />
        <Route path="/teacher/model" element={<ModelPage />} />
        <Route path="/teacher/curriculum/*" element={<Curriculum />} />
        <Route path="*" element={<MyLessons />} />
      </Routes>
    </Suspense>
  );
}
