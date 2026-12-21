import { useMemo, useState } from 'react';
import { Cloud, Droplets, Pause, Play, Plus, RotateCcw, Smartphone, Thermometer, Trash2, Wifi, X } from 'lucide-react';
import { CheckPanel } from '../core/CheckPanel';
import { DayChart } from '../core/Chart';
import { useFramePlayback } from '../core/playback';
import { clock } from '../core/sim';
import type { FeedbackPolicy, MarkResult, Mode } from '../core/activity';
import { usePrefs } from '../shell';
import {
  DEVICES,
  GREENHOUSE,
  PILLAR_ITEMS,
  simulate,
  sun,
  usable,
  type Air,
  type DeviceId,
  type GreenhouseDesign,
  type Outputs,
  type Pillar,
  type Rule,
} from './greenhouse';

function Scene({ d, air, out, t }: { d: GreenhouseDesign; air: Air; out: Outputs; t: number }) {
  const s = sun(t);
  const h = (t / 3600) % 24;
  const sunX = 60 + ((h - 6) / 14) * 520;
  const sunY = 150 - s * 120;
  const sky = s > 0.05 ? `rgb(${Math.round(120 + 60 * s)}, ${Math.round(170 + 50 * s)}, ${Math.round(220 + 25 * s)})` : '#16213a';
  const wilting = air.soil < 30;
  const scorched = air.temp > 34;
  const has = (id: DeviceId) => d.devices.includes(id);
  const on = (id: DeviceId) => usable(d, id);
  const heat = Math.max(0, Math.min(1, (air.temp - 15) / 20));
  return (
    <svg viewBox="0 0 640 280" className="gh-scene" role="img" aria-label={`Greenhouse at ${clock(t)}: ${air.temp.toFixed(1)} °C, soil ${air.soil.toFixed(0)} %, vent ${out.vent ? 'open' : 'closed'}, pump ${out.pump ? 'on' : 'off'}.`}>
      <rect width="640" height="280" fill={sky} />
      {s > 0.05 && <circle cx={sunX} cy={sunY} r="22" fill="#ffd34d" />}
      <rect y="240" width="640" height="40" className="gh-ground" />
      {/* greenhouse */}
      <polygon points="110,110 270,50 430,110" className="gh-glass" />
      <rect x="110" y="110" width="320" height="130" className="gh-glass" style={{ fill: `rgba(${Math.round(186 + 69 * heat)}, ${Math.round(230 - 120 * heat)}, ${Math.round(253 - 160 * heat)}, 0.55)` }} />
      <rect x="270" y="52" width="100" height="8" className={`gh-vent${out.vent ? ' open' : ''}`} style={{ transformOrigin: '270px 56px' }} />
      {has('pump') && <path d="M130,232 H410" className="gh-pipe" />}
      {out.pump && [150, 205, 260, 315, 370].map((x) => <path key={x} d={`M${x},228 v6`} className="gh-drip" />)}
      {[150, 205, 260, 315, 370].map((x) => (
        <g key={x} transform={`translate(${x},232)`} className={`gh-plant${wilting ? ' wilt' : ''}${scorched ? ' scorch' : ''}`}>
          <path d="M0,0 V-34" />
          <path d="M0,-14 Q-16,-18 -20,-32 M0,-22 Q16,-26 18,-40 M0,-34 Q-8,-44 0,-52" />
        </g>
      ))}
      {/* links from connected devices to the controller */}
      {(
        [
          ['temp', 220, 141],
          ['soil', 320, 207],
          ['light', 330, 141],
          ['vent', 300, 60],
          ['pump', 140, 232],
        ] as const
      ).map(([id, x, y]) => on(id) && <line key={id} x1="162" y1="145" x2={x} y2={y} className="gh-link local" />)}
      {/* devices */}
      <g transform="translate(130,128)">
        <rect width="64" height="34" rx="6" className="gh-hub" />
        <text x="32" y="21" textAnchor="middle" className="gh-hub-text">Controller</text>
      </g>
      {has('temp') && (
        <g transform="translate(220,130)" className={`gh-dev${on('temp') ? ' on' : ''}`}>
          <rect width="62" height="22" rx="6" />
          <text x="31" y="15" textAnchor="middle">{on('temp') ? `${air.temp.toFixed(1)}°C` : 'offline'}</text>
        </g>
      )}
      {has('soil') && (
        <g transform="translate(320,196)" className={`gh-dev${on('soil') ? ' on' : ''}`}>
          <rect width="62" height="22" rx="6" />
          <text x="31" y="15" textAnchor="middle">{on('soil') ? `soil ${air.soil.toFixed(0)}%` : 'offline'}</text>
        </g>
      )}
      {has('light') && (
        <g transform="translate(330,130)" className={`gh-dev${on('light') ? ' on' : ''}`}>
          <rect width="62" height="22" rx="6" />
          <text x="31" y="15" textAnchor="middle">{on('light') ? `light ${Math.round(s * 100)}%` : 'offline'}</text>
        </g>
      )}
      {/* gateway and cloud */}
      {has('gateway') && (
        <g transform="translate(470,170)" className={`gh-dev${on('gateway') ? ' on' : ''}`}>
          <rect width="70" height="26" rx="6" />
          <text x="35" y="17" textAnchor="middle">Gateway</text>
          {on('gateway') && [12, 22, 32].map((r) => <path key={r} className="gh-wave" d={`M${35 - r * 0.7},-4 Q35,${-4 - r} ${35 + r * 0.7},-4`} style={{ animationDelay: `${r * 20}ms` }} />)}
        </g>
      )}
      {has('dashboard') && (
        <g transform="translate(480,40)" className={`gh-cloud${on('gateway') ? ' on' : ''}`}>
          <path d="M20,50 a18,18 0 0 1 4,-35 a24,24 0 0 1 44,4 a16,16 0 0 1 4,31 Z" />
          <text x="46" y="38" textAnchor="middle">Cloud</text>
        </g>
      )}
      {on('gateway') && <path d="M200,145 C300,150 420,200 470,183" className="gh-link" />}
      {on('gateway') && has('dashboard') && <path d="M505,166 V96" className="gh-link up" />}
      <text x="620" y="268" textAnchor="end" className="gh-clock">{clock(t)}</text>
    </svg>
  );
}

const SENSORS = [
  ['temp', 'temperature (°C)'],
  ['soil', 'soil moisture (%)'],
  ['light', 'light (%)'],
] as const;

export function GreenhouseActivity({
  artefact: d,
  onChange,
  mode,
  feedback,
  onCheck,
}: {
  artefact: GreenhouseDesign;
  onChange: (d: GreenhouseDesign) => void;
  mode: Mode;
  feedback: FeedbackPolicy;
  onCheck?: (r: MarkResult) => void;
}) {
  const { reduced } = usePrefs();
  const [ran, setRan] = useState<GreenhouseDesign | null>(null);
  const trace = useMemo(() => (ran ? simulate(ran) : null), [ran]);
  const frames = trace?.frames ?? [];
  const pb = useFramePlayback(frames.length, 80, reduced);
  const f = frames[pb.i];
  const set = (p: Partial<GreenhouseDesign>) => onChange({ ...d, ...p });
  const setRule = (i: number, p: Partial<Rule>) => set({ rules: d.rules.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  const air = f?.state ?? { temp: 14, soil: 55, water: 0 };
  const out = f?.actuators ?? { vent: false, pump: false };
  const t = f?.t ?? 6 * 3600;
  const cloud = usable(d, 'gateway') && d.devices.includes('dashboard');
  const log = trace?.log.filter((l) => !f || l.t <= f.t).slice(-6) ?? [];
  return (
    <div className="em-layout gh-layout">
      <section className="em-config">
        <h3>1. Build the system</h3>
        <ul className="gh-devices">
          {DEVICES.map((x) => {
            const added = d.devices.includes(x.id);
            return (
              <li key={x.id} className={added ? 'added' : ''}>
                <div>
                  <strong>{x.label}</strong>
                  <small>{x.description}</small>
                </div>
                {added ? (
                  <>
                    {x.id !== 'dashboard' && (
                      <label className="gh-toggle">
                        <input type="checkbox" checked={!!d.connected[x.id]} onChange={(e) => set({ connected: { ...d.connected, [x.id]: e.target.checked } })} /> Connected
                      </label>
                    )}
                    <button className="lab-icon" aria-label={`Remove ${x.label}`} onClick={() => set({ devices: d.devices.filter((y) => y !== x.id), connected: { ...d.connected, [x.id]: false } })}>
                      <X size={14} />
                    </button>
                  </>
                ) : (
                  <button className="lab-btn sm" onClick={() => set({ devices: [...d.devices, x.id] })} aria-label={`Add ${x.label}`}>
                    <Plus size={14} /> Add
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <h3>2. Automation rules</h3>
        <p className="lab-note">Rules are checked every minute, top to bottom. An actuator stays as it is until a rule changes it.</p>
        <ol className="gh-rules">
          {d.rules.map((r, i) => (
            <li key={i}>
              <span>IF</span>
              <select aria-label={`Rule ${i + 1} sensor`} value={r.sensor} onChange={(e) => setRule(i, { sensor: e.target.value as Rule['sensor'] })}>
                {SENSORS.map(([id, l]) => (
                  <option key={id} value={id}>{l}</option>
                ))}
              </select>
              <select aria-label={`Rule ${i + 1} comparison`} value={r.op} onChange={(e) => setRule(i, { op: e.target.value as Rule['op'] })}>
                <option value=">">is above</option>
                <option value="<">is below</option>
              </select>
              <input aria-label={`Rule ${i + 1} value`} type="number" value={r.value} onChange={(e) => setRule(i, { value: +e.target.value })} />
              <span>THEN</span>
              <select aria-label={`Rule ${i + 1} action`} value={`${r.actuator}:${r.action}`} onChange={(e) => { const [actuator, action] = e.target.value.split(':'); setRule(i, { actuator: actuator as Rule['actuator'], action: action as Rule['action'] }); }}>
                <option value="vent:on">open the vent</option>
                <option value="vent:off">close the vent</option>
                <option value="pump:on">start the pump</option>
                <option value="pump:off">stop the pump</option>
              </select>
              <button className="lab-icon" aria-label={`Delete rule ${i + 1}`} onClick={() => set({ rules: d.rules.filter((_, j) => j !== i) })}>
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ol>
        <button className="lab-btn sm" onClick={() => set({ rules: [...d.rules, { sensor: 'temp', op: '>', value: 25, actuator: 'vent', action: 'on' }] })}>
          <Plus size={14} /> Add rule
        </button>
        <h3>3. Secure the gateway</h3>
        <label className="gh-toggle">
          <input type="checkbox" checked={d.security.password} onChange={(e) => set({ security: { ...d.security, password: e.target.checked } })} /> Replace the default admin password
        </label>
        <label className="gh-toggle">
          <input type="checkbox" checked={d.security.encryption} onChange={(e) => set({ security: { ...d.security, encryption: e.target.checked } })} /> Turn on WPA3 Wi-Fi encryption
        </label>
      </section>
      <section className="em-sim">
        <div className="cc-bar">
          <button className="lab-btn primary sm" onClick={() => { setRan(d); pb.setI(0); pb.setPlaying(true); }}>
            <Play size={14} /> {ran ? 'Run the day again' : 'Simulate a sunny day'}
          </button>
          <button className="lab-btn ghost sm" disabled={!trace} onClick={() => pb.setPlaying(!pb.playing)} aria-label={pb.playing ? 'Pause' : 'Play'}>
            {pb.playing ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <button className="lab-btn ghost sm" disabled={!trace} onClick={() => { pb.setPlaying(false); pb.setI(0); }}>
            <RotateCcw size={14} /> Reset
          </button>
          {ran && JSON.stringify(ran) !== JSON.stringify({ ...d, pillars: ran.pillars }) && <span className="lab-pill warn">Design changed: run again</span>}
        </div>
        <Scene d={ran ?? d} air={air} out={out} t={t} />
        <div className={`gh-dash${cloud ? '' : ' offline'}`} aria-label="Cloud dashboard">
          <header>
            <Smartphone size={16} /> Greenhouse dashboard {cloud ? <span className="lab-pill ok">Live</span> : <span className="lab-pill muted">No data</span>}
          </header>
          {cloud ? (
            <div className="gh-tiles">
              <div><Thermometer size={16} /> <strong>{air.temp.toFixed(1)} °C</strong><small>Air</small></div>
              <div><Droplets size={16} /> <strong>{air.soil.toFixed(0)} %</strong><small>Soil</small></div>
              <div><Wifi size={16} /> <strong>{out.vent ? 'Open' : 'Closed'}</strong><small>Vent</small></div>
              <div><Cloud size={16} /> <strong>{Math.round(air.water)} L</strong><small>Water used</small></div>
            </div>
          ) : (
            <p className="lab-note">Add a cloud dashboard and a connected gateway to see live readings here.</p>
          )}
        </div>
        {trace && (
          <DayChart
            label="Temperature and soil moisture over 24 hours"
            times={frames.map((x) => x.t)}
            series={[
              { id: 'temp', label: 'Air °C', color: '#e11d48', values: frames.map((x) => x.state.temp) },
              { id: 'soil', label: 'Soil %', color: '#16a34a', values: frames.map((x) => x.state.soil) },
            ]}
            bands={[{ from: 30, to: 80, label: 'Soil 30–80 %' }]}
            bars={[
              { label: 'Vent', color: '#0ea5e9', values: frames.map((x) => x.actuators.vent) },
              { label: 'Pump', color: '#2563eb', values: frames.map((x) => x.actuators.pump) },
            ]}
            min={0}
            max={100}
            unit=""
            cursor={f?.t}
          />
        )}
        <h3>Event log</h3>
        <ol className="cc-log">
          {log.map((l, i) => (
            <li key={i}>
              <span>{clock(l.t)}</span> {l.message}
            </li>
          ))}
          {!log.length && <li>Run the simulation to see each automated action.</li>}
        </ol>
      </section>
      <CheckPanel def={GREENHOUSE} mode={mode} feedback={feedback} check={() => { const r = GREENHOUSE.mark(d); onCheck?.(r); return r; }}>
        <section>
          <h3>4. Internet of Everything</h3>
          <ul className="em-parts">
            {PILLAR_ITEMS.map((p) => (
              <li key={p.id}>
                <span>{p.label}</span>
                <select aria-label={p.label} value={d.pillars[p.id] ?? ''} onChange={(e) => set({ pillars: { ...d.pillars, [p.id]: e.target.value as Pillar } })}>
                  <option value="">Choose…</option>
                  <option value="people">People</option>
                  <option value="process">Process</option>
                  <option value="data">Data</option>
                  <option value="things">Things</option>
                </select>
              </li>
            ))}
          </ul>
        </section>
      </CheckPanel>
    </div>
  );
}
