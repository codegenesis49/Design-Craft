// IoTCraft workspace: one step at a time on the left; on the right a big 3D
// canvas with a tray of real smart devices that pupils drag into the scene.
// Written for dyslexic and less confident readers: short sentences, icons
// with words, read aloud on every step, larger text and tinted backgrounds on
// request. Every drag has a keyboard and click alternative.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlarmSmoke,
  BellRing,
  Blinds,
  Cctv,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  DoorOpen,
  Droplets,
  Fan,
  Heater,
  LampCeiling,
  Layers,
  Lightbulb,
  Link2,
  Maximize,
  Minimize,
  Move,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Plug,
  Plus,
  Power,
  Radar,
  Refrigerator,
  RotateCcw,
  RotateCw,
  Router,
  ScanEye,
  Smartphone,
  Speaker,
  Sprout,
  Sun,
  Thermometer,
  Trash2,
  Unlink,
  Video,
  Waves,
  Wifi,
  Wind,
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
import {
  actuatorsIn,
  freeSpots,
  nameOf,
  newId,
  normalise,
  sayRule,
  sensorsIn,
  spotOf,
  starterRule,
  typeOf,
  usableIn,
  type AssetKind,
  type DeviceType,
  type IoTDesign,
  type IoTRule,
  type IoTScenario,
  type Reading,
  type Spot,
} from './engine';
import type { CameraCommand, Projector } from './Scene3D';
import './iotcraft.css';

const Scene3D = lazy(() => import('./Scene3D').then((m) => ({ default: m.IoTScene3D })));

const KIND: Record<AssetKind, { word: string; group: string; icon: LucideIcon }> = {
  sensor: { word: 'Sensor: it measures', group: 'Sensors', icon: Activity },
  actuator: { word: 'Actuator: it does something', group: 'Actuators', icon: Power },
  network: { word: 'Network: it connects', group: 'Network and online', icon: Wifi },
  cloud: { word: 'Cloud: it stores data online', group: 'Network and online', icon: Cloud },
  app: { word: 'App: people see it', group: 'Network and online', icon: Smartphone },
};
const ICON: Record<string, LucideIcon> = {
  'motion-sensor': Radar,
  'door-sensor': DoorOpen,
  'temp-sensor': Thermometer,
  doorbell: BellRing,
  camera: Cctv,
  'smoke-alarm': AlarmSmoke,
  'smart-fridge': Refrigerator,
  'smart-bulb': Lightbulb,
  'radiator-valve': Heater,
  'smart-plug': Plug,
  'smart-speaker': Speaker,
  router: Router,
  cloud: Cloud,
  'phone-app': Smartphone,
  'soil-sensor': Sprout,
  'light-sensor': Sun,
  'humidity-sensor': Waves,
  'vent-motor': Wind,
  'water-pump': Droplets,
  fan: Fan,
  'grow-light': LampCeiling,
  gateway: Wifi,
  dashboard: Cloud,
};
const READ_ICON: Record<Reading['icon'], LucideIcon> = { temp: Thermometer, water: Droplets, light: Sun, motion: Activity, door: DoorOpen, power: Power, alert: BellRing };

const MOUNT_WORDS: Record<string, string> = {
  light: 'ceiling light',
  ceiling: 'ceiling',
  wall: 'wall',
  door: 'door',
  window: 'window',
  radiator: 'radiator',
  socket: 'socket',
  surface: 'shelf or table',
  fridge: 'fridge space',
  bell: 'beside the front door',
  porch: 'porch wall',
  hang: 'hanging from the roof',
  roof: 'roof frame',
  soil: 'soil bed',
  vent: 'roof vent',
  tank: 'water tank',
  post: 'post',
  outside: 'post outside',
};

export function spotLabel(sc: Pick<IoTScenario, 'rooms' | 'spots'>, s: Spot) {
  const same = sc.spots.filter((x) => x.room === s.room && x.mount === s.mount);
  const n = same.length > 1 ? ` ${same.indexOf(s) + 1}` : '';
  const what = s.id === 'front-door' ? 'front door' : s.id === 'back-door' ? 'back door' : s.appliance ? `socket with the ${s.appliance}` : MOUNT_WORDS[s.mount] ?? s.mount;
  return `${sc.rooms[s.room]}: ${what}${s.appliance ? '' : n}`;
}

const STEPS = ['Story', 'Place devices', 'Connect', 'Rules', 'Secure', 'Check'] as const;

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

type Placing = { type: string; self?: string };
type Drag = { type: string; self?: string; x: number; y: number; sx: number; sy: number; moved: boolean };

export function IoTWorkspace({
  scenario: sc,
  artefact: raw,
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
  const d = useMemo(() => normalise(raw, sc.legacy), [raw, sc]);
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [cmd, setCmd] = useState<CameraCommand | null>(null);
  const [speed, setSpeed] = useState('normal');
  const [placing, setPlacing] = useState<Placing | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [hoverSpot, setHoverSpot] = useState<string | null>(null);
  const [trayOpen, setTrayOpen] = useState(true);
  const [seeThrough, setSeeThrough] = useState(false);
  const [full, setFull] = useState(false);
  const [note, setNote] = useState('');
  const projector = useRef<Projector | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLElement>(null);

  const trace = useMemo(() => sc.simulate(d), [sc, d]);
  const frames = trace.frames;
  const pb = useFramePlayback(frames.length, SPEEDS.find((s) => s.id === speed)!.fps, reduced);
  const [started, setStarted] = useState(false);
  const rest = Math.round(sc.restTime / 60);
  const f = frames[started ? pb.i : rest] ?? frames[0];
  const set = (p: Partial<IoTDesign>) => onChange({ ...d, ...p });
  const usable = (id: string) => usableIn(sc, d, id);
  const name = (id: string) => nameOf(sc, d, id);
  const typeById = (type: string) => sc.catalogue.find((t) => t.type === type)!;
  const count = (type: string) => d.devices.filter((p) => p.type === type).length;
  const full_ = (t: DeviceType) => count(t.type) >= (t.max ?? 4);

  const place = useCallback(
    (type: string, spot: string | undefined, self?: string) => {
      const t = sc.catalogue.find((x) => x.type === type)!;
      if (self) {
        onChange({ ...d, devices: d.devices.map((p) => (p.id === self ? { ...p, spot } : p)) });
        setSelected(self);
        setNote(`${t.label} moved.`);
      } else {
        const id = newId(d, type);
        onChange({ ...d, devices: [...d.devices, { id, type, spot }] });
        setSelected(id);
        setNote(`${t.label} placed${spot ? ` in the ${sc.rooms[sc.spots.find((s) => s.id === spot)!.room].toLowerCase()}` : ''}.${t.connects ? ' Connect it to the hub.' : ''}`);
      }
      setPlacing(null);
      setHoverSpot(null);
    },
    [d, onChange, sc],
  );
  const remove = (id: string) => {
    const { [id]: _, ...connected } = d.connected;
    onChange({ ...d, devices: d.devices.filter((p) => p.id !== id), connected });
    setSelected(null);
  };
  const connect = (id: string, on: boolean) => set({ connected: { ...d.connected, [id]: on } });
  const setRule = (i: number, p: Partial<IoTRule>) => set({ rules: d.rules.map((r, j) => (j === i ? { ...r, ...p } : r)) });

  /** Start placing a device: online services are added straight away. */
  const begin = (type: string, self?: string) => {
    const t = typeById(type);
    if (!t.mounts.length) {
      if (!self && !full_(t)) place(type, undefined);
      return;
    }
    if (!self && full_(t)) return;
    setPlacing({ type, self });
    setSelected(null);
    if (step !== 1) setStep(1);
  };
  const placingSpots = placing ? freeSpots(sc, d, placing.type, placing.self) : drag ? freeSpots(sc, d, drag.type, drag.self) : [];

  // Dragging from the tray: the nearest free place on screen lights up.
  const nearest = useCallback(
    (x: number, y: number, spots: Spot[]) => {
      const rect = stageRef.current?.getBoundingClientRect();
      const proj = projector.current;
      if (!rect || !proj) return null;
      if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return null;
      let best: string | null = null;
      let bestD = 90;
      for (const s of spots) {
        const p = proj(s.at);
        if (p.behind) continue;
        const dist = Math.hypot(p.x - (x - rect.left), p.y - (y - rect.top));
        if (dist < bestD) {
          bestD = dist;
          best = s.id;
        }
      }
      return best;
    },
    [],
  );
  useEffect(() => {
    if (!drag) return;
    const spots = freeSpots(sc, d, drag.type, drag.self);
    const t = typeById(drag.type);
    const move = (e: PointerEvent) => {
      const moved = drag.moved || Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6;
      setDrag({ ...drag, x: e.clientX, y: e.clientY, moved });
      if (moved) setHoverSpot(t.mounts.length ? nearest(e.clientX, e.clientY, spots) : null);
    };
    const up = (e: PointerEvent) => {
      const rect = stageRef.current?.getBoundingClientRect();
      const inside = !!rect && e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
      if (!drag.moved) begin(drag.type, drag.self);
      else if (!t.mounts.length && inside) place(drag.type, undefined);
      else {
        const s = t.mounts.length ? nearest(e.clientX, e.clientY, spots) : null;
        if (s) place(drag.type, s, drag.self);
        else if (inside) setNote(`Drop the ${t.label.toLowerCase()} on one of the blue + places.`);
      }
      setDrag(null);
      setHoverSpot(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  });
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPlacing(null);
        setDrag(null);
        setHoverSpot(null);
      }
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === viewRef.current);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  useEffect(() => {
    // For the UI journey scripts only: where a spot is on screen.
    if (!import.meta.env.DEV) return;
    (window as any).__iotSpot = (id: string) => {
      const s = sc.spots.find((x) => x.id === id);
      const r = stageRef.current?.getBoundingClientRect();
      const p = s && projector.current?.(s.at);
      return p && r ? { x: r.left + p.x, y: r.top + p.y } : null;
    };
  }, [sc]);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(''), 4000);
    return () => clearTimeout(t);
  }, [note]);
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void viewRef.current?.requestFullscreen?.();
  };

  const play = () => {
    if (!started || pb.i >= frames.length - 1) pb.setI(0);
    setStarted(true);
    pb.setPlaying(!pb.playing);
  };
  const cam = (kind: CameraCommand['kind']) => setCmd((c) => ({ n: (c?.n ?? 0) + 1, kind }));
  const log = trace.log.filter((l) => l.message && l.t <= f.t).slice(-5).reverse();
  const readings = sc.readings(f.state, f.sensors, f.actuators, d, f.t);
  const sel = selected ? d.devices.find((p) => p.id === selected) : undefined;
  const selType = sel ? typeOf(sc, d, sel.id) : undefined;
  const sceneLabel = `${sc.title} at ${clock(f.t)}. ${d.devices.length} device${d.devices.length === 1 ? '' : 's'} placed. ${readings.map((r) => `${r.label}: ${r.value}`).join('. ')}.`;
  const sensors = sensorsIn(sc, d);
  const actuators = actuatorsIn(sc, d);
  const groups = ['Sensors', 'Actuators', 'Network and online'];
  const placingType = placing ? typeById(placing.type) : null;

  const stepText: string[] = [
    sc.story.join(' '),
    'Drag a device from the tray onto a blue plus in the 3D model. Where you put it matters: a sensor only measures the room it is in. You can also click a device in the tray, then click a place.',
    'A device does nothing until it is connected to the hub. Connect each device you placed. The cloud and the app do not need a cable.',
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
            <ReadAloud text={step === 3 && d.rules.length ? `${stepText[3]} Your rules: ${d.rules.map((r) => sayRule(sc, d, r)).join(' ')}` : stepText[step]} />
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
              {placingType && (
                <div className="iotc-placing" role="group" aria-label={`Places for the ${placingType.label.toLowerCase()}`}>
                  <p>
                    <strong>Where should the {placingType.label.toLowerCase()} go?</strong> Click a blue plus, or choose a place here.
                  </p>
                  <ul>
                    {placingSpots.map((s) => (
                      <li key={s.id}>
                        <button type="button" className="iotc-btn ghost" onClick={() => place(placing!.type, s.id, placing!.self)} onMouseEnter={() => setHoverSpot(s.id)} onMouseLeave={() => setHoverSpot(null)} onFocus={() => setHoverSpot(s.id)}>
                          {spotLabel(sc, s)}
                        </button>
                      </li>
                    ))}
                    {!placingSpots.length && <li>There is no free place for this device.</li>}
                  </ul>
                  <button type="button" className="iotc-btn ghost" onClick={() => setPlacing(null)}>
                    <X size={18} /> Stop placing
                  </button>
                </div>
              )}
              <h3>Your devices</h3>
              {!d.devices.length && <p className="iotc-warn">Nothing placed yet. Use the device tray on the 3D model.</p>}
              <ul className="iotc-assets">
                {d.devices.map((p) => {
                  const t = typeOf(sc, d, p.id)!;
                  const I = ICON[t.type] ?? KIND[t.kind].icon;
                  return (
                    <li key={p.id} className={`added k-${t.kind}${selected === p.id ? ' sel' : ''}`}>
                      <span className="iotc-ico" aria-hidden="true">
                        <I size={22} />
                      </span>
                      <div>
                        <strong>{name(p.id)}</strong>
                        <small>{KIND[t.kind].word}</small>
                      </div>
                      <div className="iotc-row-btns">
                        {t.mounts.length > 0 && (
                          <button type="button" className="iotc-icon" onClick={() => begin(t.type, p.id)} aria-label={`Move ${name(p.id)}`} title="Move">
                            <Move size={18} />
                          </button>
                        )}
                        <button type="button" className="iotc-icon" onClick={() => remove(p.id)} aria-label={`Remove ${name(p.id)}`} title="Remove">
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {step === 2 && (
            <>
              <p>{stepText[2]}</p>
              {!d.devices.length && <p className="iotc-warn">You have not placed any devices yet. Go back to step 2.</p>}
              <ul className="iotc-assets">
                {d.devices.map((p) => {
                  const t = typeOf(sc, d, p.id)!;
                  const on = usable(p.id);
                  return (
                    <li key={p.id} className={`added k-${t.kind}`}>
                      <span className={`iotc-status ${on ? 'ok' : 'off'}`} aria-hidden="true">
                        {on ? <Check size={20} /> : <Unlink size={20} />}
                      </span>
                      <div>
                        <strong>{name(p.id)}</strong>
                        <span>{!t.connects ? 'Online service: no cable needed.' : on ? 'Connected to the hub.' : 'Not connected.'}</span>
                      </div>
                      {t.connects &&
                        (on ? (
                          <button type="button" className="iotc-btn ghost" onClick={() => connect(p.id, false)} aria-label={`Disconnect ${name(p.id)}`}>
                            <Unlink size={18} /> Disconnect
                          </button>
                        ) : (
                          <button type="button" className="iotc-btn" onClick={() => connect(p.id, true)} aria-label={`Connect ${name(p.id)}`}>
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
              {(!sensors.length || !actuators.length) && <p className="iotc-warn">Place at least one sensor and one device it can switch before you write rules.</p>}
              <ol className="iotc-rules">
                {d.rules.map((r, i) => {
                  const st = typeOf(sc, d, r.sensor)?.sensor;
                  const live = usable(r.sensor) && usable(r.actuator);
                  return (
                    <li key={i} className={live ? '' : 'idle'}>
                      <div className="iotc-rule-row">
                        <span className="iotc-kw when">WHEN</span>
                        <select
                          aria-label={`Rule ${i + 1}: sensor`}
                          value={r.sensor}
                          onChange={(e) => {
                            const s = typeOf(sc, d, e.target.value)!.sensor!;
                            setRule(i, { sensor: e.target.value, op: s.type === 'yesno' ? 'is' : r.op === 'is' ? '>' : r.op, value: s.type === 'yesno' ? 1 : s.start ?? Math.round(((s.min ?? 0) + (s.max ?? 100)) / 2) });
                          }}
                        >
                          {!r.sensor && <option value="">Choose a sensor</option>}
                          {!sensors.some((p) => p.id === r.sensor) && r.sensor && <option value={r.sensor}>A removed sensor</option>}
                          {sensors.map((p) => (
                            <option key={p.id} value={p.id}>{name(p.id)}</option>
                          ))}
                        </select>
                        {st?.type === 'yesno' ? (
                          <select aria-label={`Rule ${i + 1}: reading`} value={r.value} onChange={(e) => setRule(i, { value: +e.target.value })}>
                            <option value={1}>{st.yes}</option>
                            <option value={0}>{st.no}</option>
                          </select>
                        ) : (
                          <>
                            <select aria-label={`Rule ${i + 1}: comparison`} value={r.op} onChange={(e) => setRule(i, { op: e.target.value as IoTRule['op'] })}>
                              <option value=">">is above</option>
                              <option value="<">is below</option>
                            </select>
                            <span className="iotc-num">
                              <input aria-label={`Rule ${i + 1}: value`} type="number" value={r.value} min={st?.min} max={st?.max} onChange={(e) => setRule(i, { value: +e.target.value })} />
                              {st?.unit}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="iotc-rule-row">
                        <span className="iotc-kw then">THEN</span>
                        <select
                          aria-label={`Rule ${i + 1}: action`}
                          value={`${r.actuator}:${r.action}`}
                          onChange={(e) => {
                            const [actuator, action] = e.target.value.split(':');
                            setRule(i, { actuator, action: action as IoTRule['action'] });
                          }}
                        >
                          {!r.actuator && <option value=":on">Choose what happens</option>}
                          {!actuators.some((p) => p.id === r.actuator) && r.actuator && <option value={`${r.actuator}:${r.action}`}>A removed device</option>}
                          {actuators.flatMap((p) => {
                            const a = typeOf(sc, d, p.id)!.actuator!;
                            const nm = `the ${name(p.id).replace(/^./, (c) => c.toLowerCase())}`;
                            return [
                              <option key={p.id + 'on'} value={`${p.id}:on`}>{a.on.replace('{name}', nm)}</option>,
                              <option key={p.id + 'off'} value={`${p.id}:off`}>{a.off.replace('{name}', nm)}</option>,
                            ];
                          })}
                        </select>
                        <button type="button" className="iotc-icon" aria-label={`Delete rule ${i + 1}`} onClick={() => set({ rules: d.rules.filter((_, j) => j !== i) })}>
                          <Trash2 size={18} />
                        </button>
                      </div>
                      <p className="iotc-say">{sayRule(sc, d, r)}</p>
                      {!live && <p className="iotc-warn">This rule will not work yet: place and connect the {!usable(r.sensor) ? 'sensor' : 'device'} it uses.</p>}
                    </li>
                  );
                })}
              </ol>
              <button type="button" className="iotc-btn" onClick={() => set({ rules: [...d.rules, starterRule(sc, d)] })}>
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
            <CheckPanel
              def={sc.activity}
              mode={mode}
              feedback={feedback}
              check={() => {
                const r = sc.activity.mark(d);
                onCheck?.(r);
                return r;
              }}
            />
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

      <section className={`iotc-view${full ? ' full' : ''}`} aria-label="3D model" ref={viewRef}>
        <div className={`iotc-stage${trayOpen ? ' tray-open' : ''}`} ref={stageRef}>
          <Suspense fallback={<div className="iotc-canvas loading">Loading the 3D model…</div>}>
            <Scene3D
              scenario={sc}
              design={d}
              frame={f}
              reduced={reduced}
              playing={pb.playing}
              selected={selected}
              onSelect={(id) => {
                if (!placing) setSelected(id);
              }}
              cmd={cmd}
              label={sceneLabel}
              placing={placingSpots}
              hoverSpot={hoverSpot}
              onPick={(s) => placing && place(placing.type, s, placing.self)}
              projector={projector}
              seeThrough={seeThrough}
            />
          </Suspense>

          <aside className="iotc-tray" aria-label="Device tray">
            <header>
              <strong>Devices</strong>
              <button type="button" className="iotc-icon" onClick={() => setTrayOpen(!trayOpen)} aria-label={trayOpen ? 'Hide the device tray' : 'Show the device tray'} aria-expanded={trayOpen}>
                {trayOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
              </button>
            </header>
            {trayOpen &&
              groups.map((g) => (
                <div key={g} className="iotc-tray-group">
                  <h4>{g}</h4>
                  <ul>
                    {sc.catalogue
                      .filter((t) => KIND[t.kind].group === g)
                      .map((t) => {
                        const I = ICON[t.type] ?? KIND[t.kind].icon;
                        const n = count(t.type);
                        const done = full_(t);
                        return (
                          <li key={t.type}>
                            <button
                              type="button"
                              className={`iotc-tray-item k-${t.kind}${placing?.type === t.type ? ' on' : ''}${done ? ' done' : ''}`}
                              aria-disabled={done}
                              title={`${t.label}. ${t.what}`}
                              aria-label={`${t.label}. ${t.what}${n ? ` ${n} placed.` : ''}${done ? ' No more can be added.' : t.mounts.length ? ' Press to choose where it goes.' : ' Press to add it.'}`}
                              onPointerDown={(e) => {
                                if (done || e.button !== 0) return;
                                e.preventDefault();
                                setDrag({ type: t.type, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false });
                              }}
                              onClick={(e) => {
                                // keyboard and screen reader presses arrive as clicks with no pointer
                                if (e.detail === 0 && !done) begin(t.type);
                              }}
                              onKeyDown={(e) => {
                                if ((e.key === 'Enter' || e.key === ' ') && !done) {
                                  e.preventDefault();
                                  begin(t.type);
                                }
                              }}
                            >
                              <span className="iotc-tray-ico" aria-hidden="true">
                                <I size={22} />
                              </span>
                              <span className="iotc-tray-name">{t.label}</span>
                              {n > 0 && <span className="iotc-tray-n">{n}</span>}
                            </button>
                          </li>
                        );
                      })}
                  </ul>
                </div>
              ))}
          </aside>

          <div className="iotc-clock" aria-live="off">{clock(f.t)}</div>
          <div className="iotc-cam" aria-label="Camera">
            <button type="button" onClick={() => cam('left')} aria-label="Turn left" title="Turn left"><RotateCcw size={18} /></button>
            <button type="button" onClick={() => cam('right')} aria-label="Turn right" title="Turn right"><RotateCw size={18} /></button>
            <button type="button" onClick={() => cam('in')} aria-label="Zoom in" title="Zoom in"><ZoomIn size={18} /></button>
            <button type="button" onClick={() => cam('out')} aria-label="Zoom out" title="Zoom out"><ZoomOut size={18} /></button>
            <button type="button" onClick={() => cam('top')} aria-label="View from above" title="View from above"><ScanEye size={18} /></button>
            <button type="button" onClick={() => cam('reset')} aria-label="Reset camera" title="Reset camera"><Video size={18} /></button>
            {sc.scene === 'home' && (
              <button type="button" className={seeThrough ? 'on' : ''} aria-pressed={seeThrough} onClick={() => setSeeThrough(!seeThrough)} aria-label="See-through walls" title="See-through walls">
                {seeThrough ? <Layers size={18} /> : <Blinds size={18} />}
              </button>
            )}
            <button type="button" onClick={toggleFull} aria-label={full ? 'Leave full screen' : 'Full screen'} title={full ? 'Leave full screen' : 'Full screen'}>
              {full ? <Minimize size={18} /> : <Maximize size={18} />}
            </button>
          </div>
          {placingType && (
            <div className="iotc-banner" role="status">
              Click a blue <b>+</b> to place the {placingType.label.toLowerCase()}.
              <button type="button" className="iotc-btn ghost" onClick={() => setPlacing(null)}>
                <X size={16} /> Stop
              </button>
            </div>
          )}
          {note && !placingType && (
            <div className="iotc-banner soft" role="status">
              {note}
            </div>
          )}
          {sel && selType && (
            <div className="iotc-info" role="dialog" aria-label={name(sel.id)}>
              <button type="button" className="iotc-close" aria-label="Close" onClick={() => setSelected(null)}>
                <X size={20} />
              </button>
              <strong>{name(sel.id)}</strong>
              <small>{KIND[selType.kind].word}</small>
              <p>{selType.what}</p>
              {spotOf(sc, sel)?.appliance && <p>It switches the {spotOf(sc, sel)!.appliance}.</p>}
              <div className="iotc-row-btns">
                {selType.connects && !usable(sel.id) ? (
                  <button type="button" className="iotc-btn" onClick={() => connect(sel.id, true)}>
                    <Link2 size={18} /> Connect to the hub
                  </button>
                ) : (
                  <p className="iotc-ok">
                    <Check size={16} /> Ready
                  </p>
                )}
                {selType.mounts.length > 0 && (
                  <button type="button" className="iotc-btn ghost" onClick={() => begin(selType.type, sel.id)}>
                    <Move size={18} /> Move
                  </button>
                )}
                <button type="button" className="iotc-btn ghost" onClick={() => remove(sel.id)}>
                  <Trash2 size={18} /> Remove
                </button>
              </div>
            </div>
          )}
        </div>
        <div className="iotc-play">
          <button type="button" className="iotc-btn big" onClick={play} aria-label={pb.playing ? 'Pause' : 'Play the day'}>
            {pb.playing ? <Pause size={22} /> : <Play size={22} />} {pb.playing ? 'Pause' : started ? 'Play' : 'Play the day'}
          </button>
          <label className="iotc-scrub">
            <span>Time</span>
            <input
              type="range"
              min={0}
              max={frames.length - 1}
              value={started ? pb.i : rest}
              aria-valuetext={clock(f.t)}
              onChange={(e) => {
                setStarted(true);
                pb.setPlaying(false);
                pb.setI(+e.target.value);
              }}
            />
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
      {drag?.moved && (
        <div className="iotc-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          {(() => {
            const t = typeById(drag.type);
            const I = ICON[t.type] ?? KIND[t.kind].icon;
            return (
              <>
                <I size={20} /> {t.label}
              </>
            );
          })()}
        </div>
      )}
    </div>
  );
}
