// IoTCraft workspace: one step at a time on the left, the live 3D model on
// the right. Written for dyslexic and less confident readers: short
// sentences, icons with words, read aloud on every step, larger text and
// tinted backgrounds on request.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BellRing,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  DoorOpen,
  Droplets,
  Link2,
  Pause,
  Play,
  Plus,
  Power,
  RotateCcw,
  RotateCw,
  Smartphone,
  Sun,
  Thermometer,
  Trash2,
  Unlink,
  Video,
  Wifi,
  X,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from 'lucide-react';
import '@fontsource/lexend/400.css';
import '@fontsource/lexend/600.css';
import { CheckPanel } from '../core/CheckPanel';
import { useFramePlayback } from '../core/playback';
import { clock } from '../core/sim';
import type { FeedbackPolicy, MarkResult, Mode } from '../core/activity';
import { usePrefs } from '../shell';
import { ReadAloud } from '../../examprep/ui/Reading';
import { sayRule, usableIn, type Asset, type IoTDesign, type IoTRule, type IoTScenario, type Reading } from './engine';
import type { CameraCommand } from './Scene3D';
import './iotcraft.css';

const Scene3D = lazy(() => import('./Scene3D').then((m) => ({ default: m.IoTScene3D })));

const KIND: Record<Asset['kind'], { word: string; icon: LucideIcon }> = {
  sensor: { word: 'Sensor: it measures', icon: Activity },
  actuator: { word: 'Actuator: it does something', icon: Power },
  network: { word: 'Network: it connects', icon: Wifi },
  cloud: { word: 'Cloud: it stores data online', icon: Cloud },
  app: { word: 'App: people see it', icon: Smartphone },
};
const READ_ICON: Record<Reading['icon'], LucideIcon> = { temp: Thermometer, water: Droplets, light: Sun, motion: Activity, door: DoorOpen, power: Power, alert: BellRing };

const STEPS = ['Story', 'Add devices', 'Connect', 'Rules', 'Secure', 'Check'] as const;

type Prefs = { size: 'normal' | 'large'; tint: 'cream' | 'blue' | 'green' | 'white' };
const PREFS_KEY = 'itcraft.iotcraft.prefs.v1';
function useReadingPrefs() {
  const [p, setP] = useState<Prefs>(() => {
    try {
      return { size: 'normal', tint: 'cream', ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') };
    } catch {
      return { size: 'normal', tint: 'cream' };
    }
  });
  useEffect(() => localStorage.setItem(PREFS_KEY, JSON.stringify(p)), [p]);
  return [p, setP] as const;
}

const SPEEDS = [
  { id: 'slow', label: 'Slow', fps: 8 },
  { id: 'normal', label: 'Normal', fps: 30 },
  { id: 'fast', label: 'Fast', fps: 120 },
];

export function IoTWorkspace({
  scenario: sc,
  artefact: d,
  onChange,
  mode,
  feedback,
  onCheck,
}: {
  scenario: IoTScenario;
  artefact: IoTDesign;
  onChange: (d: IoTDesign) => void;
  mode: Mode;
  feedback: FeedbackPolicy;
  onCheck?: (r: MarkResult) => void;
}) {
  const { reduced } = usePrefs();
  const [prefs, setPrefs] = useReadingPrefs();
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [cmd, setCmd] = useState<CameraCommand | null>(null);
  const [speed, setSpeed] = useState('normal');
  const trace = useMemo(() => sc.simulate(d), [sc, d]);
  const frames = trace.frames;
  const pb = useFramePlayback(frames.length, SPEEDS.find((s) => s.id === speed)!.fps, reduced);
  const [started, setStarted] = useState(false);
  const rest = Math.round(sc.restTime / 60);
  const f = frames[started ? pb.i : rest] ?? frames[0];
  const set = (p: Partial<IoTDesign>) => onChange({ ...d, ...p });
  const usable = (id: string) => usableIn(d, sc.assets, id);
  const asset = (id: string) => sc.assets.find((a) => a.id === id)!;
  const add = (id: string) => set({ devices: d.devices.includes(id) ? d.devices : [...d.devices, id] });
  const remove = (id: string) => set({ devices: d.devices.filter((x) => x !== id), connected: { ...d.connected, [id]: false } });
  const connect = (id: string, on: boolean) => set({ connected: { ...d.connected, [id]: on } });
  const setRule = (i: number, p: Partial<IoTRule>) => set({ rules: d.rules.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  const play = () => {
    if (!started || pb.i >= frames.length - 1) pb.setI(0);
    setStarted(true);
    pb.setPlaying(!pb.playing);
  };
  const cam = (kind: CameraCommand['kind']) => setCmd((c) => ({ n: (c?.n ?? 0) + 1, kind }));
  const log = trace.log.filter((l) => l.message && l.t <= f.t).slice(-5).reverse();
  const readings = sc.readings(f.state, f.sensors, f.actuators);
  const sel = selected ? asset(selected) : null;
  const sceneLabel = `${sc.title} at ${clock(f.t)}. ${readings.map((r) => `${r.label}: ${r.value}`).join('. ')}.`;

  const stepText: string[] = [
    sc.story.join(' '),
    'Choose the devices you need. Sensors measure things. Actuators do things. Press Add, or click a glowing ring in the 3D model.',
    'A device does nothing until it is connected to the hub. Connect each device you added. The cloud and the app do not need a cable.',
    'Rules tell the hub what to do. The hub checks every rule once a minute, from top to bottom.',
    'Keep your system safe. Then sort each example into people, process, data or things.',
    'Press Play to watch the whole day. Then press Check my work.',
  ];

  return (
    <div className={`iotc iotc-${prefs.size} iotc-tint-${prefs.tint}`}>
      <section className="iotc-steps" aria-label="Steps">
        <div className="iotc-prefs" aria-label="Reading settings">
          <button type="button" className={prefs.size === 'large' ? 'on' : ''} aria-pressed={prefs.size === 'large'} onClick={() => setPrefs({ ...prefs, size: prefs.size === 'large' ? 'normal' : 'large' })}>
            A+ Bigger text
          </button>
          {(['cream', 'blue', 'green', 'white'] as const).map((t) => (
            <button key={t} type="button" className={`tint tint-${t}${prefs.tint === t ? ' on' : ''}`} aria-pressed={prefs.tint === t} aria-label={`${t} background`} title={`${t} background`} onClick={() => setPrefs({ ...prefs, tint: t })} />
          ))}
        </div>
        <ol className="iotc-tabs">
          {STEPS.map((s, i) => (
            <li key={s}>
              <button type="button" className={i === step ? 'on' : ''} aria-current={i === step ? 'step' : undefined} onClick={() => setStep(i)}>
                <span>{i + 1}</span>
                {s}
              </button>
            </li>
          ))}
        </ol>
        <div className="iotc-step">
          <header>
            <h2>
              {step + 1}. {STEPS[step]}
            </h2>
            <ReadAloud text={step === 3 && d.rules.length ? `${stepText[3]} Your rules: ${d.rules.map((r) => sayRule(sc, r)).join(' ')}` : stepText[step]} />
          </header>

          {step === 0 && (
            <>
              <ul className="iotc-story">
                {sc.story.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
              <h3>Your goals</h3>
              <ol className="iotc-goals">
                {sc.activity.requirements.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ol>
            </>
          )}

          {step === 1 && (
            <>
              <p>{stepText[1]}</p>
              <ul className="iotc-assets">
                {sc.assets.map((a) => {
                  const K = KIND[a.kind];
                  const added = d.devices.includes(a.id);
                  return (
                    <li key={a.id} className={`${added ? 'added' : ''} k-${a.kind}${selected === a.id ? ' sel' : ''}`}>
                      <span className="iotc-ico" aria-hidden="true">
                        <K.icon size={22} />
                      </span>
                      <div>
                        <strong>{a.label}</strong>
                        <small>{K.word}</small>
                        <span>{a.what}</span>
                      </div>
                      {added ? (
                        <button type="button" className="iotc-btn ghost" onClick={() => remove(a.id)} aria-label={`Remove ${a.label}`}>
                          <Trash2 size={18} /> Remove
                        </button>
                      ) : (
                        <button type="button" className="iotc-btn" onClick={() => { add(a.id); setSelected(a.id); }} aria-label={`Add ${a.label}`}>
                          <Plus size={18} /> Add
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {step === 2 && (
            <>
              <p>{stepText[2]}</p>
              {!d.devices.length && <p className="iotc-warn">You have not added any devices yet. Go back to step 2.</p>}
              <ul className="iotc-assets">
                {sc.assets
                  .filter((a) => d.devices.includes(a.id))
                  .map((a) => {
                    const on = usable(a.id);
                    return (
                      <li key={a.id} className={`added k-${a.kind}`}>
                        <span className={`iotc-status ${on ? 'ok' : 'off'}`} aria-hidden="true">
                          {on ? <Check size={20} /> : <Unlink size={20} />}
                        </span>
                        <div>
                          <strong>{a.label}</strong>
                          <span>{!a.connects ? 'Online service: no cable needed.' : on ? 'Connected to the hub.' : 'Not connected.'}</span>
                        </div>
                        {a.connects &&
                          (on ? (
                            <button type="button" className="iotc-btn ghost" onClick={() => connect(a.id, false)} aria-label={`Disconnect ${a.label}`}>
                              <Unlink size={18} /> Disconnect
                            </button>
                          ) : (
                            <button type="button" className="iotc-btn" onClick={() => connect(a.id, true)} aria-label={`Connect ${a.label}`}>
                              <Link2 size={18} /> Connect
                            </button>
                          ))}
                      </li>
                    );
                  })}
              </ul>
            </>
          )}

          {step === 3 && (
            <>
              <p>{stepText[3]}</p>
              <ol className="iotc-rules">
                {d.rules.map((r, i) => {
                  const sensor = sc.sensors.find((s) => s.id === r.sensor);
                  const act = sc.actuators.find((a) => a.id === r.actuator);
                  const live = usable(r.sensor) && usable(r.actuator);
                  return (
                    <li key={i} className={live ? '' : 'idle'}>
                      <div className="iotc-rule-row">
                        <span className="iotc-kw when">WHEN</span>
                        <select aria-label={`Rule ${i + 1}: sensor`} value={r.sensor} onChange={(e) => { const s = sc.sensors.find((x) => x.id === e.target.value)!; setRule(i, { sensor: s.id, op: s.type === 'yesno' ? 'is' : r.op === 'is' ? '>' : r.op, value: s.type === 'yesno' ? 1 : Math.round(((s.min ?? 0) + (s.max ?? 100)) / 2) }); }}>
                          {sc.sensors.map((s) => (
                            <option key={s.id} value={s.id}>{s.label}</option>
                          ))}
                        </select>
                        {sensor?.type === 'yesno' ? (
                          <select aria-label={`Rule ${i + 1}: reading`} value={r.value} onChange={(e) => setRule(i, { value: +e.target.value })}>
                            <option value={1}>{sensor.yes}</option>
                            <option value={0}>{sensor.no}</option>
                          </select>
                        ) : (
                          <>
                            <select aria-label={`Rule ${i + 1}: comparison`} value={r.op} onChange={(e) => setRule(i, { op: e.target.value as IoTRule['op'] })}>
                              <option value=">">is above</option>
                              <option value="<">is below</option>
                            </select>
                            <span className="iotc-num">
                              <input aria-label={`Rule ${i + 1}: value`} type="number" value={r.value} min={sensor?.min} max={sensor?.max} onChange={(e) => setRule(i, { value: +e.target.value })} />
                              {sensor?.unit}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="iotc-rule-row">
                        <span className="iotc-kw then">THEN</span>
                        <select aria-label={`Rule ${i + 1}: action`} value={`${r.actuator}:${r.action}`} onChange={(e) => { const [actuator, action] = e.target.value.split(':'); setRule(i, { actuator, action: action as IoTRule['action'] }); }}>
                          {sc.actuators.flatMap((a) => [
                            <option key={a.id + 'on'} value={`${a.id}:on`}>{a.on}</option>,
                            <option key={a.id + 'off'} value={`${a.id}:off`}>{a.off}</option>,
                          ])}
                        </select>
                        <button type="button" className="iotc-icon" aria-label={`Delete rule ${i + 1}`} onClick={() => set({ rules: d.rules.filter((_, j) => j !== i) })}>
                          <Trash2 size={18} />
                        </button>
                      </div>
                      <p className="iotc-say">{sayRule(sc, r)}</p>
                      {!live && <p className="iotc-warn">This rule will not work yet: add and connect the {!usable(r.sensor) ? sensor?.label.toLowerCase() : act?.label.toLowerCase()}.</p>}
                    </li>
                  );
                })}
              </ol>
              <button type="button" className="iotc-btn" onClick={() => set({ rules: [...d.rules, { ...sc.starter }] })}>
                <Plus size={18} /> Add a rule
              </button>
            </>
          )}

          {step === 4 && (
            <>
              <p>Attackers know the default passwords of popular devices. Encryption scrambles messages so nobody else can read them.</p>
              <label className="iotc-check">
                <input type="checkbox" checked={d.security.password} onChange={(e) => set({ security: { ...d.security, password: e.target.checked } })} />
                Change the default password
              </label>
              <label className="iotc-check">
                <input type="checkbox" checked={d.security.encryption} onChange={(e) => set({ security: { ...d.security, encryption: e.target.checked } })} />
                Turn on Wi-Fi encryption (WPA3)
              </label>
              <h3>Internet of Everything</h3>
              <p>Match each example to a pillar.</p>
              <ul className="iotc-pillars">
                {sc.pillars.map((p) => (
                  <li key={p.id}>
                    <span>{p.label}</span>
                    <div role="radiogroup" aria-label={p.label}>
                      {(['people', 'process', 'data', 'things'] as const).map((x) => (
                        <button key={x} type="button" role="radio" aria-checked={d.pillars[p.id] === x} className={d.pillars[p.id] === x ? 'on' : ''} onClick={() => set({ pillars: { ...d.pillars, [p.id]: x } })}>
                          {x[0].toUpperCase() + x.slice(1)}
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}

          {step === 5 && (
            <CheckPanel def={sc.activity} mode={mode} feedback={feedback} check={() => { const r = sc.activity.mark(d); onCheck?.(r); return r; }} />
          )}

          <nav className="iotc-nav">
            <button type="button" className="iotc-btn ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>
              <ChevronLeft size={18} /> Back
            </button>
            {step < STEPS.length - 1 && (
              <button type="button" className="iotc-btn" onClick={() => setStep(step + 1)}>
                Next <ChevronRight size={18} />
              </button>
            )}
          </nav>
        </div>
      </section>

      <section className="iotc-view" aria-label="3D model">
        <div className="iotc-stage">
          <Suspense fallback={<div className="iotc-canvas loading">Loading the 3D model…</div>}>
            <Scene3D scenario={sc} design={d} frame={f} reduced={reduced} playing={pb.playing} selected={selected} onSelect={setSelected} cmd={cmd} label={sceneLabel} />
          </Suspense>
          <div className="iotc-clock" aria-live="off">{clock(f.t)}</div>
          <div className="iotc-cam" aria-label="Camera">
            <button type="button" onClick={() => cam('left')} aria-label="Turn left"><RotateCcw size={18} /></button>
            <button type="button" onClick={() => cam('right')} aria-label="Turn right"><RotateCw size={18} /></button>
            <button type="button" onClick={() => cam('in')} aria-label="Zoom in"><ZoomIn size={18} /></button>
            <button type="button" onClick={() => cam('out')} aria-label="Zoom out"><ZoomOut size={18} /></button>
            <button type="button" onClick={() => cam('reset')} aria-label="Reset camera"><Video size={18} /></button>
          </div>
          {sel && (
            <div className="iotc-info" role="dialog" aria-label={sel.label}>
              <button type="button" className="iotc-close" aria-label="Close" onClick={() => setSelected(null)}>
                <X size={20} />
              </button>
              <strong>{sel.label}</strong>
              <small>{KIND[sel.kind].word}</small>
              <p>{sel.what}</p>
              {!d.devices.includes(sel.id) ? (
                <button type="button" className="iotc-btn" onClick={() => add(sel.id)}>
                  <Plus size={18} /> Add it here
                </button>
              ) : sel.connects && !usable(sel.id) ? (
                <button type="button" className="iotc-btn" onClick={() => connect(sel.id, true)}>
                  <Link2 size={18} /> Connect to the hub
                </button>
              ) : (
                <p className="iotc-ok"><Check size={16} /> Ready</p>
              )}
            </div>
          )}
        </div>
        <div className="iotc-play">
          <button type="button" className="iotc-btn big" onClick={play} aria-label={pb.playing ? 'Pause' : 'Play the day'}>
            {pb.playing ? <Pause size={22} /> : <Play size={22} />} {pb.playing ? 'Pause' : started ? 'Play' : 'Play the day'}
          </button>
          <label className="iotc-scrub">
            <span>Time</span>
            <input type="range" min={0} max={frames.length - 1} value={started ? pb.i : rest} aria-valuetext={clock(f.t)} onChange={(e) => { setStarted(true); pb.setPlaying(false); pb.setI(+e.target.value); }} />
          </label>
          <div className="iotc-speed" role="radiogroup" aria-label="Speed">
            {SPEEDS.map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={speed === s.id} className={speed === s.id ? 'on' : ''} onClick={() => setSpeed(s.id)}>
                {s.label}
              </button>
            ))}
          </div>
        </div>
        <ul className="iotc-readings" aria-label="Live readings">
          {readings.map((r) => {
            const I = READ_ICON[r.icon];
            return (
              <li key={r.id}>
                <I size={22} aria-hidden="true" />
                <span>{r.label}</span>
                <strong>{r.value}</strong>
              </li>
            );
          })}
        </ul>
        <div className="iotc-log">
          <h3>What happened</h3>
          <ol>
            {log.map((l, i) => (
              <li key={i}>
                <time>{clock(l.t)}</time> {l.message}
              </li>
            ))}
            {!log.length && <li>Nothing yet. Press Play to watch the day.</li>}
          </ol>
        </div>
      </section>
    </div>
  );
}
