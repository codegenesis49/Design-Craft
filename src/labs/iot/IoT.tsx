import { useState } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { CheckCircle2, Sprout } from 'lucide-react';
import { LabShell } from '../shell';
import { useArtefact, useProgress } from '../core/store';
import type { Mode } from '../core/activity';
import { GreenhouseActivity } from './Greenhouse';
import { GREENHOUSE, type GreenhouseDesign } from './greenhouse';

const ACCENT = '#16a34a';

function GreenhousePage() {
  const [d, setD] = useArtefact<GreenhouseDesign>(GREENHOUSE.id, GREENHOUSE.initial);
  const [mode, setMode] = useState<Mode>('guided');
  const { record } = useProgress();
  return (
    <LabShell title="IoT Lab" subtitle="Smart greenhouse" accent={ACCENT} back="/emerging/iot">
      <div className="lab-modebar">
        <label>
          View as{' '}
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            <option value="guided">Pupil: guided practice</option>
            <option value="independent">Pupil: independent practice</option>
          </select>
        </label>
      </div>
      <GreenhouseActivity artefact={d} onChange={setD} mode={mode} feedback={mode === 'guided' ? 'full' : 'criteria'} onCheck={(r) => record(GREENHOUSE.id, r)} />
    </LabShell>
  );
}

function Hub() {
  const { progress } = useProgress();
  const p = progress[GREENHOUSE.id];
  return (
    <LabShell title="IoT Lab" subtitle="Emerging Technologies" accent={ACCENT} back="/labs">
      <div className="lab-hub">
        <header>
          <h1>IoT Lab</h1>
          <p>Connect sensors, controllers and actuators, automate them with rules and monitor them from the cloud. Then look at the people, processes and data around the things: the Internet of Everything.</p>
        </header>
        <div className="lab-grid">
          <Link to="/emerging/iot/greenhouse" className="lab-card">
            <h3>{p?.passed ? <CheckCircle2 size={16} className="ok" /> : <Sprout size={16} />} {GREENHOUSE.title}</h3>
            <p>{GREENHOUSE.summary}</p>
            <small>{GREENHOUSE.estimatedMinutes} min{p ? ` · best ${p.best}/${p.max}` : ''}</small>
          </Link>
        </div>
      </div>
    </LabShell>
  );
}

export default function IoTApp() {
  return (
    <Routes>
      <Route index element={<Hub />} />
      <Route path="greenhouse" element={<GreenhousePage />} />
    </Routes>
  );
}
