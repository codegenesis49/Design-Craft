import { useMemo, useState, type ReactNode } from 'react';
import { Flame, Pause, Play, RotateCcw, Snowflake } from 'lucide-react';
import { TaskBar } from '../systems/TaskBar';
import { DayChart } from '../core/Chart';
import { useFramePlayback } from '../core/playback';
import { clock } from '../core/sim';
import type { FeedbackPolicy, MarkResult, Mode } from '../core/activity';
import { usePrefs } from '../shell';
import { PARTS, PURPOSE, THERMOSTAT, outside, simulate, type Role, type ThermostatConfig } from './thermostat';

const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`;

function Slider({ label, value, min, max, step, unit, onChange, format }: { label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (v: number) => void; format?: (v: number) => string }) {
  return (
    <label className="em-slider">
      <span>
        {label} <strong>{format ? format(value) : `${value}${unit ?? ''}`}</strong>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} />
    </label>
  );
}

function HouseScene({ temp, heating, out, time }: { temp: number; heating: boolean; out: number; time: string }) {
  const warm = Math.max(0, Math.min(1, (temp - 14) / 8));
  const fill = `rgb(${Math.round(150 + warm * 105)}, ${Math.round(190 - warm * 40)}, ${Math.round(235 - warm * 120)})`;
  return (
    <svg viewBox="0 0 640 260" className="em-scene" role="img" aria-label={`Room ${temp.toFixed(1)} °C, heating ${heating ? 'on' : 'off'}, outside ${out.toFixed(1)} °C at ${time}.`}>
      <rect width="640" height="260" className="em-sky" />
      <polygon points="70,110 230,30 390,110" className="em-roof" />
      <rect x="90" y="110" width="280" height="140" fill={fill} className="em-room" />
      <rect x="120" y="190" width="90" height="40" rx="4" className={`em-radiator${heating ? ' on' : ''}`} />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={128 + i * 16} y="194" width="8" height="32" rx="3" className="em-fin" />
      ))}
      {heating && [0, 1, 2].map((i) => <path key={i} className="em-heat" d={`M${140 + i * 25},182 q6,-10 0,-20 q-6,-10 0,-20`} />)}
      {/* thermostat device */}
      <g transform="translate(290,150)">
        <rect x="-36" y="-36" width="72" height="72" rx="16" className="em-device" />
        <circle r="26" className={`em-dial${heating ? ' on' : ''}`} />
        <text y="5" textAnchor="middle" className="em-reading">{temp.toFixed(1)}°</text>
        <text y="17" textAnchor="middle" className="em-mini">{heating ? 'HEATING' : 'IDLE'}</text>
      </g>
      <g transform="translate(430,60)" className="em-panel">
        <rect width="180" height="150" rx="12" />
        <text x="14" y="28" className="em-label">Time</text>
        <text x="166" y="28" textAnchor="end" className="em-value">{time}</text>
        <text x="14" y="62" className="em-label">Outside</text>
        <text x="166" y="62" textAnchor="end" className="em-value">{out.toFixed(1)} °C</text>
        <text x="14" y="96" className="em-label">Living room</text>
        <text x="166" y="96" textAnchor="end" className="em-value">{temp.toFixed(1)} °C</text>
        <text x="14" y="130" className="em-label">Boiler</text>
        <text x="166" y="130" textAnchor="end" className={`em-value ${heating ? 'hot' : ''}`}>{heating ? 'ON' : 'OFF'}</text>
      </g>
    </svg>
  );
}

export function ThermostatActivity({
  artefact: c,
  onChange,
  mode,
  feedback,
  onCheck,
  extra,
}: {
  artefact: ThermostatConfig;
  onChange: (c: ThermostatConfig) => void;
  mode: Mode;
  feedback: FeedbackPolicy;
  onCheck?: (r: MarkResult) => void;
  /** Shown in the task's Details panel. */
  extra?: ReactNode;
}) {
  const { reduced } = usePrefs();
  const [ran, setRan] = useState<ThermostatConfig | null>(null);
  const trace = useMemo(() => (ran ? simulate(ran) : null), [ran]);
  const frames = trace?.frames ?? [];
  const pb = useFramePlayback(frames.length, 90, reduced);
  const f = frames[pb.i];
  const set = (p: Partial<ThermostatConfig>) => onChange({ ...c, ...p });
  const changed = ran && JSON.stringify({ ...ran, ipo: 0, purpose: 0 }) !== JSON.stringify({ ...c, ipo: 0, purpose: 0 });
  const log = trace?.log.filter((l) => !f || l.t <= f.t).slice(-6) ?? [];
  return (
    <div className="sx-activity">
      <TaskBar def={THERMOSTAT} p={{ artefact: c, onChange, mode, feedback, onCheck: (r) => onCheck?.(r), extra }} />
      <div className="em-layout">
      <section className="em-config">
        <h3>1. Inputs, processes and outputs</h3>
        <ul className="em-parts">
          {PARTS.map((p) => (
            <li key={p.id}>
              <span>{p.label}</span>
              <select aria-label={p.label} value={c.ipo[p.id] ?? ''} onChange={(e) => set({ ipo: { ...c.ipo, [p.id]: e.target.value as Role } })}>
                <option value="">Choose…</option>
                <option value="input">Input</option>
                <option value="process">Process</option>
                <option value="output">Output</option>
              </select>
            </li>
          ))}
        </ul>
        <h3>2. Configure the thermostat</h3>
        <Slider label="Day target" value={c.dayTarget} min={14} max={26} step={0.5} unit=" °C" onChange={(v) => set({ dayTarget: v })} />
        <Slider label="Night target" value={c.nightTarget} min={10} max={24} step={0.5} unit=" °C" onChange={(v) => set({ nightTarget: v })} />
        <Slider label="Switching margin (±)" value={c.band} min={0} max={2} step={0.25} unit=" °C" onChange={(v) => set({ band: v })} />
        <Slider label="Day setting starts" value={c.dayStart} min={5} max={9} step={0.5} format={hhmm} onChange={(v) => set({ dayStart: v })} />
        <Slider label="Night setting starts" value={c.nightStart} min={20} max={23.5} step={0.5} format={hhmm} onChange={(v) => set({ nightStart: v })} />
        <p className="lx-note">
          The heating turns on below target − margin and off above target + margin. Between the two it keeps doing what it was doing.
        </p>
      </section>
      <section className="em-sim">
        <div className="cc-bar">
          <button className="lx-btn primary sm" onClick={() => { setRan(c); pb.setI(0); pb.setPlaying(true); }}>
            <Play size={14} /> {ran ? 'Run the day again' : 'Simulate a winter day'}
          </button>
          <button className="lx-btn ghost sm" disabled={!trace} onClick={() => pb.setPlaying(!pb.playing)} aria-label={pb.playing ? 'Pause' : 'Play'}>
            {pb.playing ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <button className="lx-btn ghost sm" disabled={!trace} onClick={() => { pb.setPlaying(false); pb.setI(0); }}>
            <RotateCcw size={14} /> Reset
          </button>
          {changed && <span className="lx-pill warn">Settings changed: run again</span>}
        </div>
        <HouseScene temp={f?.state.temp ?? 15} heating={!!f?.actuators.heating} out={outside(f?.t ?? 0)} time={clock(f?.t ?? 0)} />
        {trace && (
          <DayChart
            label="Room temperature over 24 hours"
            times={frames.map((x) => x.t)}
            series={[
              { id: 'room', label: 'Living room', color: '#e11d48', values: frames.map((x) => x.state.temp) },
              { id: 'out', label: 'Outside', color: '#0ea5e9', values: frames.map((x) => outside(x.t)) },
            ]}
            bands={[{ from: 19, to: 22, label: 'Comfort 19–22 °C' }]}
            bars={[{ label: 'Boiler', color: '#f97316', values: frames.map((x) => x.actuators.heating) }]}
            min={0}
            max={30}
            unit="°"
            cursor={f?.t}
          />
        )}
        <h3>Execution log</h3>
        <ol className="cc-log">
          {log.map((l, i) => (
            <li key={i}>
              <span>{clock(l.t)}</span> {l.message.includes('ON') ? <Flame size={12} /> : <Snowflake size={12} />} {l.message}
            </li>
          ))}
          {!log.length && <li>Run the simulation to see each decision the thermostat makes.</li>}
        </ol>
        <h3>3. Embedded systems</h3>
        <p className="em-q">{PURPOSE.question}</p>
        <div className="cc-options" role="radiogroup" aria-label={PURPOSE.question}>
          {PURPOSE.options.map((o, i) => (
            <label key={o}>
              <input type="radio" name="purpose" checked={c.purpose === i} onChange={() => set({ purpose: i })} /> {o}
            </label>
          ))}
        </div>
      </section>
      </div>
    </div>
  );
}
