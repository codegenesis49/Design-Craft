// Entry point for the simulation labs. Each lab is lazily loaded so large
// runtimes (the Python interpreter) are only fetched when needed.
import { Suspense } from 'react';
import { lazyPage } from '../shared/updates';
import { Navigate, Route, Routes } from 'react-router-dom';

const LogicCraft = lazyPage(() => import('./logic/LogicCraft'));
const CodeCraft = lazyPage(() => import('./code/CodeCraft'));
const Embedded = lazyPage(() => import('./embedded/Embedded'));
const IoT = lazyPage(() => import('./iot/IoT'));
const Studio = lazyPage(() => import('./studio/Studio'));
const Missions = lazyPage(() => import('./Missions'));
const SystemsCraft = lazyPage(() => import('./systems/SystemsCraft'));
const PupilAssignment = lazyPage(() => import('./studio/Pupil'));


export default function LabsApp() {
  return (
    <Suspense fallback={<p role="status" style={{ padding: 24 }}>Loading lab…</p>}>
      <Routes>
        <Route path="/systemscraft/*" element={<SystemsCraft />} />
        <Route path="/systemscraft/logic/*" element={<LogicCraft />} />
        <Route path="/codecraft/*" element={<CodeCraft />} />
        <Route path="/systemscraft/embedded/*" element={<Embedded />} />
        <Route path="/emerging" element={<Navigate replace to="/emerging/iot" />} />
        <Route path="/emerging/iot/*" element={<IoT />} />
        <Route path="/studio/*" element={<Studio />} />
        <Route path="/missions" element={<Missions />} />
        <Route path="/assignment/:id" element={<PupilAssignment />} />
      </Routes>
    </Suspense>
  );
}
