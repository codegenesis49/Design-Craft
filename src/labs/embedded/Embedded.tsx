import { Link, Route, Routes } from 'react-router-dom';
import { CheckCircle2, Cpu, Thermometer } from 'lucide-react';
import { LabShell } from '../shell';
import { useArtefact, useProgress } from '../core/store';
import { useState } from 'react';
import type { Mode } from '../core/activity';
import { ThermostatActivity } from './Thermostat';
import { THERMOSTAT, type ThermostatConfig } from './thermostat';
import { EMBEDDED_CLASSIFY } from '../systems/activities';
import { QuizView } from '../systems/ActivityViews';
import { GADGETS } from '../systems/embedded';

const ACCENT = '#e11d48';

function ThermostatPage() {
  const [c, setC] = useArtefact<ThermostatConfig>(THERMOSTAT.id, THERMOSTAT.initial);
  const [mode, setMode] = useState<Mode>('guided');
  const { record } = useProgress();
  return (
    <LabShell title="Embedded Systems Lab" subtitle="Smart thermostat" accent={ACCENT} back="/systemscraft/embedded">
      <div className="lx-modebar">
        <label>
          View as{' '}
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            <option value="guided">Pupil: guided practice</option>
            <option value="independent">Pupil: independent practice</option>
          </select>
        </label>
      </div>
      <ThermostatActivity artefact={c} onChange={setC} mode={mode} feedback={mode === 'guided' ? 'full' : 'criteria'} onCheck={(r) => record(THERMOSTAT.id, r)} />
    </LabShell>
  );
}

function ClassifyPage() {
  const def = EMBEDDED_CLASSIFY.def;
  const [a, setA] = useArtefact(def.id, def.initial);
  const [mode, setMode] = useState<Mode>('guided');
  const { record } = useProgress();
  return (
    <LabShell title="Embedded Systems Lab" subtitle={def.title} accent={ACCENT} back="/systemscraft/embedded">
      <div className="lx-modebar">
        <label>
          View as{' '}
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            <option value="guided">Pupil: guided practice</option>
            <option value="independent">Pupil: independent practice</option>
          </select>
        </label>
      </div>
      <QuizView def={def} items={EMBEDDED_CLASSIFY.items} p={{ artefact: a, onChange: setA, mode, feedback: mode === 'guided' ? 'full' : 'criteria', onCheck: (r) => record(def.id, r) }} />
    </LabShell>
  );
}

function Hub() {
  const { progress } = useProgress();
  const p = progress[THERMOSTAT.id];
  return (
    <LabShell title="Embedded Systems Lab" subtitle="SystemsCraft" accent={ACCENT} back="/systemscraft">
      <div className="lx-hub">
        <header>
          <h1>Embedded Systems Lab</h1>
          <p>Everyday devices with a computer inside, built for one job. Identify their inputs, processes and outputs, configure them and watch what happens.</p>
        </header>
        <div className="lx-grid">
          <Link to="/systemscraft/embedded/thermostat" className="lx-card">
            <h3>
              {p?.passed ? <CheckCircle2 size={16} className="ok" /> : <Thermometer size={16} />} {THERMOSTAT.title}
            </h3>
            <p>{THERMOSTAT.summary}</p>
            <small>
              {THERMOSTAT.estimatedMinutes} min{p ? ` · best ${p.best}/${p.max}` : ''}
            </small>
          </Link>
          <Link to="/systemscraft/embedded/classify" className="lx-card">
            <h3>
              {progress[EMBEDDED_CLASSIFY.def.id]?.passed ? <CheckCircle2 size={16} className="ok" /> : <Cpu size={16} />} {EMBEDDED_CLASSIFY.def.title}
            </h3>
            <p>{EMBEDDED_CLASSIFY.def.summary}</p>
            <small>
              {EMBEDDED_CLASSIFY.def.estimatedMinutes} min · {GADGETS.length} devices
            </small>
          </Link>
        </div>
      </div>
    </LabShell>
  );
}

export default function EmbeddedApp() {
  return (
    <Routes>
      <Route index element={<Hub />} />
      <Route path="thermostat" element={<ThermostatPage />} />
      <Route path="classify" element={<ClassifyPage />} />
    </Routes>
  );
}
