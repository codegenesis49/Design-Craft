import { Link, Route, Routes } from 'react-router-dom';
import { CheckCircle2, Cpu, Thermometer } from 'lucide-react';
import { useArtefact, useProgress } from '../core/store';
import { useState } from 'react';
import type { Mode } from '../core/activity';
import { ThermostatActivity } from './Thermostat';
import { THERMOSTAT, type ThermostatConfig } from './thermostat';
import { EMBEDDED_CLASSIFY } from '../systems/activities';
import { QuizView } from '../systems/ActivityViews';
import { Intro, SysShell } from '../systems/common';

function FeedbackPicker({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  return (
    <label>
      Feedback{' '}
      <select value={mode} onChange={(e) => onChange(e.target.value as Mode)}>
        <option value="guided">Guided: feedback and hints</option>
        <option value="independent">Independent: feedback only</option>
      </select>
    </label>
  );
}

function ThermostatPage() {
  const [c, setC] = useArtefact<ThermostatConfig>(THERMOSTAT.id, THERMOSTAT.initial);
  const [mode, setMode] = useState<Mode>('guided');
  const { record } = useProgress();
  return (
    <SysShell title="Smart thermostat" wide back="/systemscraft/embedded">
      <ThermostatActivity artefact={c} onChange={setC} mode={mode} feedback={mode === 'guided' ? 'full' : 'criteria'} onCheck={(r) => record(THERMOSTAT.id, r)} extra={<FeedbackPicker mode={mode} onChange={setMode} />} />
    </SysShell>
  );
}

function ClassifyPage() {
  const def = EMBEDDED_CLASSIFY.def;
  const [a, setA] = useArtefact(def.id, def.initial);
  const [mode, setMode] = useState<Mode>('guided');
  const { record } = useProgress();
  return (
    <SysShell title={def.title} back="/systemscraft/embedded">
      <QuizView def={def} items={EMBEDDED_CLASSIFY.items} p={{ artefact: a, onChange: setA, mode, feedback: mode === 'guided' ? 'full' : 'criteria', onCheck: (r) => record(def.id, r), extra: <FeedbackPicker mode={mode} onChange={setMode} /> }} />
    </SysShell>
  );
}

function Hub() {
  const { progress } = useProgress();
  return (
    <SysShell title="Embedded Systems">
      <Intro title="Embedded Systems" spec="J277 1.1.3">
        Many everyday devices have a small computer inside, built for one job. Choose an activity.
      </Intro>
      <ul className="sx-tiles two">
        {[
          { def: THERMOSTAT, to: '/systemscraft/embedded/thermostat', Icon: Thermometer },
          { def: EMBEDDED_CLASSIFY.def, to: '/systemscraft/embedded/classify', Icon: Cpu },
        ].map(({ def, to, Icon }) => {
          const p = progress[def.id];
          return (
            <li key={def.id}>
              <Link to={to}>
                <span className="sx-tile-icon" aria-hidden="true">
                  {p?.passed ? <CheckCircle2 size={20} /> : <Icon size={20} />}
                </span>
                <span>
                  <strong>{def.title}</strong>
                  <small>{def.summary}</small>
                  <small>{p ? `Best ${p.best}/${p.max}` : `${def.estimatedMinutes} min`}</small>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </SysShell>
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
