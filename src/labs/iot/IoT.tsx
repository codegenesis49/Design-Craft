import { useState } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { CheckCircle2, Home as HomeIcon, Sprout } from 'lucide-react';
import '@fontsource/lexend/400.css';
import '@fontsource/lexend/600.css';
import { LabShell } from '../shell';
import { useArtefact, useProgress } from '../core/store';
import type { Mode } from '../core/activity';
import { IoTWorkspace } from './Workspace';
import { SCENARIOS } from './scenarios';
import type { IoTDesign, IoTScenario } from './engine';
import './iotcraft.css';

const ACCENT = '#16a34a';
const ICONS = { greenhouse: Sprout, 'smart-home': HomeIcon } as const;

function ScenarioPage({ sc }: { sc: IoTScenario }) {
  const [d, setD] = useArtefact<IoTDesign>(sc.activity.id, sc.activity.initial);
  const [mode, setMode] = useState<Mode>('guided');
  const { record } = useProgress();
  return (
    <LabShell title="IoTCraft" subtitle={sc.title} accent={ACCENT} back="/emerging/iot">
      <div className="lx-modebar">
        <label>
          View as{' '}
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            <option value="guided">Pupil: guided practice</option>
            <option value="independent">Pupil: independent practice</option>
          </select>
        </label>
      </div>
      <IoTWorkspace scenario={sc} artefact={d} onChange={setD} mode={mode} feedback={mode === 'guided' ? 'full' : 'criteria'} onCheck={(r) => record(sc.activity.id, r)} />
    </LabShell>
  );
}

function Hub() {
  const { progress } = useProgress();
  return (
    <LabShell title="IoTCraft" subtitle="Emerging Technologies" accent={ACCENT} back="/labs">
      <div className="iotc-hub">
        <h1>IoTCraft</h1>
        <p>Build a smart system in 3D. Add sensors and devices, connect them to a hub, write rules and press Play to watch a whole day.</p>
        <div className="iotc-cards">
          {SCENARIOS.map((sc) => {
            const p = progress[sc.activity.id];
            const I = ICONS[sc.id as keyof typeof ICONS] ?? Sprout;
            return (
              <Link key={sc.id} to={`/emerging/iot/${sc.id}`} className="iotc-card">
                <h3>{p?.passed ? <CheckCircle2 size={20} color="#15803d" /> : <I size={20} />} {sc.activity.title}</h3>
                <span>{sc.activity.summary}</span>
                <small>About {sc.activity.estimatedMinutes} minutes{p ? ` · best ${p.best} out of ${p.max}` : ''}</small>
              </Link>
            );
          })}
        </div>
      </div>
    </LabShell>
  );
}

export default function IoTApp() {
  return (
    <Routes>
      <Route index element={<Hub />} />
      {SCENARIOS.map((sc) => (
        <Route key={sc.id} path={sc.id} element={<ScenarioPage sc={sc} />} />
      ))}
    </Routes>
  );
}
