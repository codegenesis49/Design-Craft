// The live simulation: the animated scene, the pupil's controls for the
// environment and a compact strip of inputs and outputs. It is the only part
// of the studio that re-renders on every animation frame.
import { memo, type ReactNode } from 'react';
import { Maximize2, Minimize2, Volume2, VolumeX } from 'lucide-react';
import { sensorByType } from '../../core/devices';
import { ENVIRONMENTS } from '../environments';
import { SCENES } from './scenes';
import { useReadings, useWorldFrame, type WorldStore } from './store';
import type { Outputs } from './models';
import './worlds.css';

export type Uses = (id: string) => boolean;

export const SimulationPanel = memo(function SimulationPanel({
  store,
  outputs,
  uses,
  letters,
  outLetter,
  hideOutputs = false,
  reduced,
  muted,
  onMute,
  expanded,
  onExpand,
  paused,
  overlay,
}: {
  store: WorldStore;
  outputs: Outputs;
  uses: Uses;
  /** Letter for each sensor in the challenge (A, B, …). */
  letters: Record<string, string>;
  outLetter?: string;
  hideOutputs?: boolean;
  reduced: boolean;
  muted: boolean;
  onMute: () => void;
  expanded: boolean;
  onExpand: () => void;
  paused?: boolean;
  /** A panel shown over the scene (truth table, results…); the controls stay usable. */
  overlay?: ReactNode;
}) {
  const env = ENVIRONMENTS[store.env];
  const frame = useWorldFrame(store);
  const readings = useReadings(store);
  const Scene = SCENES[store.env];
  const controls = store.controls().filter((c) => !c.uses?.length || c.uses.some(uses));
  const notice = store.notice();
  const vars = env.vars.filter((v) => uses(v.id));
  const outs = env.outputs.filter((o) => uses(o.id) && outputs[o.id] !== undefined);
  return (
    <section className="lg-sim" aria-label="Simulation">
      <div className="lg-sim-head">
        <strong>{env.title}</strong>
        {paused && <span className="lg-chip">Paused</span>}
        <span className="lg-grow" />
        <button className="lg-icon-btn" onClick={onMute} aria-pressed={!muted} aria-label={muted ? 'Turn sound on' : 'Turn sound off'} title={muted ? 'Sound off' : 'Sound on'}>
          {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>
        <button className="lg-icon-btn" onClick={onExpand} aria-label={expanded ? 'Show the circuit again' : 'Expand the simulation'} title={expanded ? 'Show the circuit' : 'Expand the simulation'}>
          {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>
      <div className="lg-sim-scene">
        <Scene state={frame.state} outputs={frame.outputs} cond={readings.conditions} uses={uses} hideOutputs={hideOutputs} reduced={reduced} />
        {notice && (
          <p className={`lg-sim-notice${store.def.noticeAt === 'top' ? ' top' : ''}`} role="status">
            {notice}
          </p>
        )}
        {overlay}
      </div>
      <div className="lg-sim-controls" role="group" aria-label="Change the environment">
        {controls.map((c) => (
          <button key={c.id} className={`lg-ctl${c.pressed ? ' on' : ''}`} aria-pressed={c.pressed === undefined ? undefined : c.pressed} onClick={() => store.apply(c)}>
            {c.label}
          </button>
        ))}
      </div>
      <ul className="lg-io" aria-label="Inputs and outputs">
        {vars.map((v) => {
          const raw = readings.values[v.id];
          const unit = sensorByType.get(v.sensor)?.reading?.unit;
          const on = !!readings.conditions[v.id];
          return (
            <li key={v.id} className={on ? 'on' : ''} title={`1 when ${v.on}`}>
              {letters[v.id] && <i>{letters[v.id]}</i>}
              {v.label}
              {typeof raw === 'number' && unit ? <small>{Math.round(raw)}{unit.startsWith('%') ? unit : ` ${unit}`}</small> : null}
              <b>{on ? 1 : 0}</b>
            </li>
          );
        })}
        {outs.map((o) => (
          <li key={o.id} className={`out${outputs[o.id] && !hideOutputs ? ' on' : ''}`}>
            {outLetter && <i>{outLetter}</i>}
            {o.label}
            <b>{hideOutputs ? '?' : outputs[o.id] ? 1 : 0}</b>
          </li>
        ))}
      </ul>
    </section>
  );
});
