// NetworkCraft workspace: device library, canvas, inspector and simulation
// console around one shared Simulator instance.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ReactFlowProvider } from '@xyflow/react';
import {
  Moon,
  Network,
  PanelRightClose,
  PanelRightOpen,
  Sun,
} from 'lucide-react';
import { useWorkspace } from '../data/workspace';
import { ColourMenu } from '../reading/colour';
import { usePreference } from '../sqlcraft/preferences';
import { useHistory } from '../hooks/useHistory';
import { Simulator, type Outcome } from './engine/sim';
import { templates } from './engine/templates';
import {
  pathChallenges,
  startingNetwork,
  type PathChallenge,
} from './engine/pathways';
import {
  connect,
  createDevice,
  emptyTopology,
  isTopology,
  macFor,
  newId,
  presets,
  removeDevice,
  updateDevice,
  type Preset,
} from './engine/devices';
import {
  assess,
  faultTasks,
  londonManchester,
  type CheckResult,
} from './engine/scenarios';
import type { Device, Topology } from './engine/types';
import Canvas from './Canvas';
import CanvasBar from './CanvasBar';
import ViewMenu, { type Size } from './ViewMenu';
import Inspector from './Inspector';
import BranchLab from './BranchLab';
import Console, { type SimMode, type Trace } from './Console';
import DeviceDesktop from './DeviceApps';
import { ActivityBanner, ActivityDetails, type Brief } from './ChallengePanel';
import Library, { type CableTool } from './Library';
import Intelligence, { type Observed } from './Intelligence';
import { Learn, TemplateGallery, type TemplateVariant } from './Templates';
import { AdvancedContext } from './forms';
import {
  ChallengeGallery,
  PathwayBanner,
  PathwayDetails,
  type PathStore,
} from './Pathways';
import type { PathProgress } from './engine/pathways';
import { protocols, simplifications } from './protocols';
import SwitchWindow, {
  emptyStats,
  recordSwitchEvents,
  type LogEntry,
  type SwitchStats,
} from './SwitchWindow';
import '@fontsource/rajdhani/600.css';
import '@fontsource/rajdhani/700.css';
import '@fontsource/share-tech-mono/400.css';
import './networkcraft.css';

type View =
  | 'lab'
  | 'templates'
  | 'learn'
  | 'challenges'
  | 'troubleshooting'
  | 'protocols'
  | 'cybercraft'
  | 'saved';
type Mode =
  | { type: 'free' }
  | { type: 'challenge'; id: string }
  | { type: 'fault'; id: string }
  | { type: 'template'; id: string; variant: TemplateVariant; fault?: number }
  | { type: 'path'; id: string; from: 'previous' | 'starter' | 'resume' };
type Progress = Record<
  string,
  { complete: boolean; quiz?: number; hints: number }
>;
type Saved = { id: string; name: string; savedAt: string; topology: Topology };

const AUTOSAVE = 'networkcraft.autosave.v1';
const SAVED = 'networkcraft.saved.v1';
const PROGRESS = 'networkcraft.progress.v1';
const PATHS = 'networkcraft.pathways.v1';

function readJson<T>(
  storage: { getItem(k: string): string | null },
  key: string,
  fallback: T,
): T {
  try {
    return (JSON.parse(storage.getItem(key) ?? 'null') as T) ?? fallback;
  } catch {
    return fallback;
  }
}

const reducedMotion = () =>
  typeof matchMedia === 'function' &&
  matchMedia('(prefers-reduced-motion: reduce)').matches;

const SIZES: Record<Size, number> = { S: 44, M: 58, L: 76 };
/** A short message, with an Undo while the canvas is still as it left it. */
type Toast = { text: string; undo?: { on: Topology; run: () => void } };
const noObserved: Observed = { exchanges: [], protocols: [] };

/** First grid position not already covered by a device, so added devices never stack. */
function freeSpot(t: Topology) {
  for (let n = 0; n < 60; n++) {
    const x = 120 + (n % 5) * 150;
    const y = 110 + Math.floor(n / 5) * 140;
    if (t.devices.every((d) => Math.hypot(d.x - x, d.y - y) > 110))
      return { x, y };
  }
  return { x: 200 + t.devices.length * 10, y: 120 + t.devices.length * 10 };
}

/** The topology an activity starts from (always a fresh copy). */
function startTopology(mode: Mode, store: PathStore = {}): Topology {
  if (mode.type === 'path')
    return startingNetwork(
      pathChallenges.find((c) => c.id === mode.id)!,
      store,
    ).topology;
  if (mode.type === 'challenge') return londonManchester.start();
  if (mode.type === 'fault')
    return faultTasks.find((f) => f.id === mode.id)!.start();
  if (mode.type === 'template') {
    const t = templates.find((x) => x.id === mode.id)!;
    if (mode.variant === 'build') return t.scaffold();
    if (mode.variant === 'troubleshoot')
      return t.faults[mode.fault ?? 0].apply(t.build());
    return t.build();
  }
  return emptyTopology();
}

const keyOf = (m: Mode) =>
  m.type === 'free'
    ? ''
    : m.type === 'path'
      ? `path:${m.id}`
      : m.type === 'template'
        ? `template:${m.id}:${m.variant}${m.variant === 'troubleshoot' ? `:${m.fault ?? 0}` : ''}`
        : `${m.type}:${m.id}`;

export default function NetworkCraft() {
  const { storage } = useWorkspace();
  // Opens in the site's page colour; CyberCraft's dark analyst look is one
  // click away. The key changed because the old one saved dark for everyone.
  const [theme, setTheme] = usePreference(
    'networkcraft.theme.v2',
    'light',
    (v): v is 'light' | 'dark' => v === 'light' || v === 'dark',
  );
  const [advanced, setAdvanced] = usePreference(
    'networkcraft.advanced',
    false,
    (v): v is boolean => typeof v === 'boolean',
  );
  const [size, setSize] = usePreference(
    'networkcraft.size',
    'M' as Size,
    (v): v is Size => v === 'S' || v === 'M' || v === 'L',
  );
  const [simMode, setSimMode] = usePreference(
    'networkcraft.simmode',
    'realtime' as SimMode,
    (v): v is SimMode => v === 'realtime' || v === 'step',
  );
  const [reduced, setReduced] = usePreference(
    'networkcraft.reducedmotion',
    reducedMotion(),
    (v): v is boolean => typeof v === 'boolean',
  );
  const [tool, setTool] = useState<CableTool | null>(null);
  const [pendingEnd, setPendingEnd] = useState<string | null>(null);
  const [observed, setObserved] = useState<Observed>(noObserved);
  const panelRef = useRef<HTMLElement>(null);
  const [sideOpen, setSideOpen] = useState(true);
  const initial = useMemo(() => {
    const saved = readJson<{ mode: Mode; topology: Topology } | null>(
      storage,
      AUTOSAVE,
      null,
    );
    return saved && isTopology(saved.topology)
      ? saved
      : { mode: { type: 'free' } as Mode, topology: emptyTopology() };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [topology, setTopologyState] = useState<Topology>(initial.topology);
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [side, setSide] = useState<'challenge' | 'inspector' | 'intel'>(
    initial.mode.type === 'free' ? 'inspector' : 'challenge',
  );
  const [view, setView] = useState<View>('lab');
  const [selected, setSelected] = useState<string | null>(null);
  const [desktop, setDesktop] = useState<string | null>(null);
  const [switchWin, setSwitchWin] = useState<string | null>(null);
  const [swLog, setSwLog] = useState<Record<string, LogEntry[]>>({});
  const [swStats, setSwStats] = useState<Record<string, SwitchStats>>({});
  const [trace, setTrace] = useState<Trace | null>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(800);
  const [results, setResults] = useState<CheckResult[] | null>(null);
  const [hints, setHints] = useState(0);
  const [toast, setToast] = useState<Toast | null>(null);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [consoleHeight, setConsoleHeight] = useState(260);
  const [session, setSession] = useState(0);
  const [tick, setTick] = useState(0);
  const [progress, setProgress] = useState<Progress>(() =>
    readJson(storage, PROGRESS, {}),
  );
  const [paths, setPaths] = useState<PathStore>(() =>
    readJson(storage, PATHS, {}),
  );
  const location = useLocation();
  const navigate = useNavigate();
  const [demo, setDemo] = useState(false);
  const [hideIntel, setHideIntel] = usePreference(
    'networkcraft.hideIntel',
    false,
    (v): v is boolean => typeof v === 'boolean',
  );
  const assessment =
    new URLSearchParams(location.search).get('assessment') === '1';
  const hidden = assessment || hideIntel;
  const history = useHistory<Topology>();

  const sim = useMemo(() => new Simulator(topology), []); // eslint-disable-line react-hooks/exhaustive-deps
  if (sim.topology !== topology) sim.setTopology(topology);

  useEffect(() => {
    try {
      storage.setItem(AUTOSAVE, JSON.stringify({ mode, topology }));
    } catch {
      /* Storage full or blocked: the lab still works for this session. */
    }
  }, [storage, mode, topology]);
  useEffect(() => {
    try {
      storage.setItem(PROGRESS, JSON.stringify(progress));
    } catch {
      /* ignore */
    }
  }, [storage, progress]);
  useEffect(() => {
    try {
      storage.setItem(PATHS, JSON.stringify(paths));
    } catch {
      /* ignore */
    }
  }, [storage, paths]);
  // Keep the pupil's work in progress so they can resume any challenge.
  useEffect(() => {
    if (mode.type !== 'path') return;
    const id = mode.id;
    setPaths((p) => ({
      ...p,
      [id]: { attempts: [], hints: 0, ...p[id], draft: topology },
    }));
  }, [mode, topology]);

  const say = useCallback((text: string, undo?: Toast['undo']) => {
    const next = { text, undo };
    setToast(next);
    window.setTimeout(
      () => setToast((t) => (t === next ? null : t)),
      undo ? 10000 : 4000,
    );
  }, []);

  const setTopology = useCallback(
    (next: Topology, record = true) => {
      if (record) history.commit(topology);
      setTopologyState(next);
      setResults(null);
    },
    [history, topology],
  );

  const [filteredSteps, setFilteredSteps] = useState<number[] | null>(null);
  const events = trace?.outcome.events ?? [];
  useEffect(() => {
    if (!playing) return;
    const next = filteredSteps ? filteredSteps.find((i) => i > step) : step + 1;
    if (next === undefined || next >= events.length) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setStep(next), speed);
    return () => window.clearTimeout(t);
  }, [playing, step, speed, events.length, filteredSteps]);

  const swLogRef = useRef(swLog);
  swLogRef.current = swLog;
  const swStatsRef = useRef(swStats);
  swStatsRef.current = swStats;
  const onOutcome = useCallback(
    (label: string, outcome: Outcome) => {
      setTrace({ label, outcome });
      setTick((n) => n + 1);
      const rec = recordSwitchEvents(
        sim.topology,
        outcome.events,
        label,
        swLogRef.current,
        swStatsRef.current,
      );
      setSwLog(rec.log);
      setSwStats(rec.stats);
      setObserved((o) => ({
        exchanges: [...o.exchanges, ...(outcome.exchanges ?? [])].slice(-200),
        protocols: [
          ...new Set([
            ...o.protocols,
            ...outcome.events.map((e) => e.protocol),
          ]),
        ],
      }));
      if (simMode === 'step') {
        // Simulation mode: stop at the first event so pupils can step.
        setStep(0);
        setPlaying(false);
      } else {
        setStep(reduced ? outcome.events.length - 1 : 0);
        setPlaying(!reduced);
      }
    },
    [simMode, reduced],
  );

  const challenge = mode.type === 'challenge' ? londonManchester : null;
  const fault =
    mode.type === 'fault' ? faultTasks.find((f) => f.id === mode.id) : null;
  const tpl =
    mode.type === 'template' ? templates.find((t) => t.id === mode.id) : null;
  const tplFault =
    tpl && mode.type === 'template' && mode.variant === 'troubleshoot'
      ? tpl.faults[mode.fault ?? 0]
      : null;
  const tplBrief: Brief | null =
    tpl && mode.type === 'template'
      ? mode.variant === 'explore'
        ? {
            kind: 'explore',
            title: tpl.title,
            question: `How does it work? ${tpl.description}`,
            scenario: tpl.scenario,
            steps: tpl.explore,
            tests: tpl.tryThis,
            hints: [],
            quiz: tpl.quiz,
            xp: 50,
          }
        : mode.variant === 'build'
          ? {
              kind: 'challenge',
              title: tpl.title,
              question: `Build it: ${tpl.description}`,
              scenario: tpl.scenario,
              steps: tpl.objectives,
              requirements: tpl.requirements,
              hints: tpl.hints,
              quiz: tpl.quiz,
              xp: 100,
            }
          : {
              kind: 'fault',
              title: `${tpl.title}: ${tplFault!.title}`,
              question: tplFault!.incident,
              scenario: tpl.scenario,
              requirements: tpl.requirements,
              hints: tplFault!.hints,
              quiz: tpl.quiz,
              xp: 100,
              explanation: tplFault!.explanation,
            }
      : null;
  const brief: Brief | null =
    tplBrief ??
    (challenge
      ? { kind: 'challenge', ...challenge }
      : fault
        ? {
            kind: 'fault',
            title: fault.title,
            question: fault.question,
            scenario: fault.incident,
            hints: fault.hints,
            quiz: fault.quiz,
            xp: 150,
            explanation: fault.explanation,
          }
        : null);
  const progressKey = keyOf(mode);

  function start(next: Mode, topo: Topology) {
    history.clear();
    panelRef.current?.scrollTo(0, 0);
    setToast(null);
    setDemo(false);
    setPlaying(false);
    setStep(0);
    setMode(next);
    setTopologyState(topo);
    setResults(null);
    setHints(progress[keyOf(next)]?.hints ?? 0);
    setTrace(null);
    setObserved(noObserved);
    setTool(null);
    setPendingEnd(null);
    setSelected(null);
    setDesktop(null);
    setSwitchWin(null);
    setSide(next.type === 'free' ? 'inspector' : 'challenge');
    if (next.type !== 'free') setSideOpen(true);
    setView('lab');
    setSession((n) => n + 1);
  }

  const pathC =
    mode.type === 'path'
      ? pathChallenges.find((c) => c.id === mode.id)
      : undefined;

  function startPath(c: PathChallenge, resume: boolean) {
    const saved = paths[c.id];
    if (resume && saved?.draft) {
      start(
        { type: 'path', id: c.id, from: 'resume' },
        structuredClone(saved.draft),
      );
    } else {
      const { topology: t, from } = startingNetwork(c, paths);
      start({ type: 'path', id: c.id, from }, t);
    }
    setHints(saved?.hints ?? 0);
    setConsoleOpen(false);
    setPathResults(null);
  }

  /** Leave any activity and open an empty canvas. The old one can be undone. */
  function blankCanvas() {
    const before = { mode, topology, hints };
    const blank = emptyTopology();
    start({ type: 'free' }, blank);
    // Drop the challenge from the address so a refresh keeps the blank canvas.
    if (location.pathname !== '/networkcraft')
      navigate(
        { pathname: '/networkcraft', search: location.search },
        { replace: true },
      );
    say('You have a new blank canvas.', {
      on: blank,
      run: () => {
        start(before.mode, before.topology);
        setHints(before.hints);
      },
    });
  }

  /** Swap the whole canvas, keeping the activity, with one-click undo. */
  function replaceCanvas(next: Topology, message: string) {
    setTopology(next);
    setSelected(null);
    setDesktop(null);
    setSwitchWin(null);
    setTool(null);
    setPendingEnd(null);
    setPlaying(false);
    setStep(0);
    setTrace(null);
    setObserved(noObserved);
    say(message, {
      on: next,
      run: () => {
        const p = history.undo(next);
        if (p) setTopologyState(p);
      },
    });
  }

  function patchPath(id: string, f: (p: PathProgress) => PathProgress) {
    setPaths((all) => ({
      ...all,
      [id]: f({ attempts: [], hints: 0, ...all[id] }),
    }));
  }

  function testPath() {
    if (!pathC) return;
    const r = assess(topology, pathC.checks, { live: sim });
    setPathResults(r);
    const passed = r.filter((x) => x.pass).length;
    patchPath(pathC.id, (p) => ({
      ...p,
      attempts: [
        ...p.attempts,
        { at: new Date().toISOString(), passed, total: r.length },
      ].slice(-20),
    }));
    say(
      passed === r.length
        ? 'Every success criterion passed. Your network is saved.'
        : `${passed} of ${r.length} criteria passed. Read the evidence for the ones that failed.`,
    );
  }

  function submitPath() {
    if (!pathC) return;
    const r = assess(topology, pathC.checks, { live: sim });
    setPathResults(r);
    if (!r.every((x) => x.pass))
      return say('Some criteria no longer pass. Test the network again.');
    saveSubmission(pathC.id, r.length);
    say(
      'Challenge saved. Answer the exit quiz in the Challenge tab, then go to the next challenge.',
    );
  }

  /** Keep a copy of the pupil's working network (earlier copies are never changed). */
  function saveSubmission(id: string, total: number) {
    const attempt = {
      at: new Date().toISOString(),
      passed: total,
      total,
      topology: structuredClone(topology),
    };
    patchPath(id, (p) => ({
      ...p,
      submitted: attempt,
      attempts: [...p.attempts, { ...attempt, topology: undefined }].slice(-20),
    }));
  }

  // Automatic assessment, like SQLCraft: re-check after every change (and
  // after every test, for criteria such as switch learning). When every
  // criterion is met the network is saved and the next challenge is offered.
  const [pathResults, setPathResults] = useState<CheckResult[] | null>(null);
  const [checking, setChecking] = useState(false);
  const pathsRef = useRef(paths);
  pathsRef.current = paths;
  useEffect(() => {
    if (!pathC) return;
    setChecking(true);
    const timer = window.setTimeout(() => {
      const r = assess(topology, pathC.checks, { live: sim });
      setPathResults(r);
      setChecking(false);
      if (r.every((x) => x.pass) && !pathsRef.current[pathC.id]?.submitted) {
        saveSubmission(pathC.id, r.length);
        say(
          `🏆 Challenge ${pathC.number} complete! Your network is saved. Take the exit quiz or go to the next challenge.`,
        );
      }
    }, 600);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathC?.id, topology, tick]);
  const shownSide =
    (side === 'challenge' && !pathC && !brief) || (side === 'intel' && hidden)
      ? 'inspector'
      : side;
  // Selecting a device shows its settings.
  useEffect(() => {
    if (selected) setSide((s) => (s === 'challenge' ? 'inspector' : s));
  }, [selected]);

  // Teachers can assign a challenge with a link: #/networkcraft/challenge/<id>
  const linked = useRef('');
  useEffect(() => {
    const m = location.pathname.match(/^\/networkcraft\/challenge\/([\w-]+)/);
    if (!m) linked.current = '';
    if (!m || linked.current === m[1]) return;
    linked.current = m[1];
    const c = pathChallenges.find((x) => x.id === m[1]);
    if (c) startPath(c, !!paths[c.id]?.draft && !paths[c.id]?.submitted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  function addDevice(preset: Preset, x?: number, y?: number) {
    const count =
      topology.devices.filter((d) => d.name.startsWith(presets[preset].prefix))
        .length + 1;
    const spot = freeSpot(topology);
    const d = createDevice(
      preset,
      `${presets[preset].prefix}-${count}`,
      x ?? spot.x,
      y ?? spot.y,
    );
    setTopology({ ...topology, devices: [...topology.devices, d] });
    setSelected(d.id);
  }

  function cable(a: string, b: string) {
    const next = connect(topology, a, b);
    if (typeof next === 'string') return say(next);
    setTopology(next);
    // Contextual explanation of the connection just made.
    const l = next.links[next.links.length - 1];
    const end = (e: typeof l.a) => {
      const d = next.devices.find((x) => x.id === e.device)!;
      return { d, port: d.ifaces.find((i) => i.id === e.iface)!.name };
    };
    const [x, y] = [end(l.a), end(l.b)];
    const kinds = [x.d.kind, y.d.kind];
    const wan = kinds.every((k) => k === 'router');
    const why = wan
      ? 'Routers forward packets between the two networks; give each end an address on the same link network.'
      : kinds.includes('switch') || kinds.includes('hub')
        ? 'Devices cabled to the same switch or hub are in the same LAN.'
        : kinds.includes('router')
          ? 'This router port will be the default gateway for the devices on this LAN.'
          : 'A direct cable joins only these two devices.';
    say(
      `${wan ? 'WAN link' : 'Ethernet cable'}: ${x.d.name} ${x.port} ↔ ${y.d.name} ${y.port}. ${why}`,
    );
  }

  function tap(id: string) {
    const d = topology.devices.find((x) => x.id === id);
    if (!d) return;
    if (tool === 'wan' && d.kind !== 'router')
      return say('A WAN link joins two routers. Click a router.');
    if (!pendingEnd) {
      setPendingEnd(id);
      return say(`${d.name} selected. Now click the device to connect it to.`);
    }
    if (pendingEnd !== id) cable(pendingEnd, id);
    setPendingEnd(null);
  }

  function duplicate(id: string) {
    const d = topology.devices.find((x) => x.id === id);
    if (!d) return;
    const nid = newId(d.kind);
    const copy: Device = {
      ...structuredClone(d),
      id: nid,
      name: `${d.name}-copy`,
      x: d.x + 40,
      y: d.y + 40,
      ifaces: d.ifaces.map((i, k) => ({
        ...i,
        mac: macFor(nid, k + 1),
        ip: '',
      })),
      mgmt: d.mgmt ? { ...d.mgmt, ip: '', mac: macFor(nid, 0) } : undefined,
    };
    setTopology({ ...topology, devices: [...topology.devices, copy] });
    setSelected(nid);
  }

  function remove(id: string) {
    if (topology.devices.some((d) => d.id === id))
      setTopology(removeDevice(topology, id));
    else
      setTopology({
        ...topology,
        links: topology.links.filter((l) => l.id !== id),
        zones: topology.zones.filter((z) => z.id !== id),
      });
    setSelected(null);
  }

  const updateOne = (d: Device) =>
    setTopology(
      updateDevice(topology, d.id, () => d),
      false,
    );

  function check() {
    const checks = tpl?.checks ?? challenge?.checks ?? fault?.checks ?? [];
    const r = assess(topology, checks);
    setResults(r);
    setSide('challenge');
    setSideOpen(true);
    panelRef.current?.scrollTo(0, 0);
    if (r.every((x) => x.pass))
      say('All checks passed. Now answer the exit quiz to complete it.');
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select')) return;
      if (e.key === 'Escape') {
        setTool(null);
        setPendingEnd(null);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        const prev = e.shiftKey
          ? history.redo(topology)
          : history.undo(topology);
        if (prev) setTopologyState(prev);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [history, topology]);

  const open = topology.devices.find((d) => d.id === desktop);
  const startTemplate = (
    t: (typeof templates)[number],
    variant: TemplateVariant,
    fault?: number,
  ) => {
    const next: Mode = { type: 'template', id: t.id, variant, fault };
    start(next, startTopology(next));
  };

  return (
    <AdvancedContext.Provider value={advanced}>
      <div className="nc-app" data-theme={theme}>
        <header className="nc-top">
          <Link to="/" className="nc-brand" aria-label="ITCraft Lab home">
            <span className="nc-brand-mark">
              <Network size={18} />
            </span>
            NetworkCraft
          </Link>
          <nav className="nc-nav" aria-label="NetworkCraft">
            {(
              [
                ['lab', 'Network Lab'],
                ['templates', 'Templates'],
                ['learn', 'Learn'],
                ['challenges', 'Challenges'],
                ['troubleshooting', 'Troubleshooting'],
                ['protocols', 'Protocol Library'],
                ['cybercraft', 'CyberCraft'],
                ['saved', 'Saved Projects'],
              ] as [View, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                className={`nc-tab ${view === id ? 'nc-tab-on' : ''}`}
                aria-current={view === id ? 'page' : undefined}
                onClick={() => setView(id)}
              >
                {label}
              </button>
            ))}
          </nav>
          <ViewMenu
            size={size}
            setSize={setSize}
            options={[
              {
                label: 'Advanced options',
                help: 'Subnet masks, port numbers, TTL and other detail beyond GCSE.',
                checked: advanced,
                onChange: setAdvanced,
              },
              {
                label: 'Reduce motion',
                help: 'Show packets without moving them.',
                checked: reduced,
                onChange: setReduced,
              },
              {
                label: 'Hide Network Intelligence',
                help: 'For teachers: pupils work out the network type themselves.',
                checked: hidden,
                disabled: assessment,
                onChange: setHideIntel,
              },
            ]}
          />
          <ColourMenu
            className="nc-icon-btn"
            size={18}
            dark={theme === 'dark'}
            onPick={() => setTheme('light')}
          />
          <button
            className="nc-icon-btn"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </header>

        {view === 'lab' && (
          <div
            className={'nc-workspace' + (demo ? ' nc-demo' : '')}
            style={{
              ['--nc-console' as string]: consoleOpen
                ? `${consoleHeight}px`
                : '44px',
            }}
          >
            <aside className="nc-library" aria-label="Device library">
              <h2>Device library</h2>
              <Library
                onAdd={(p) => addDevice(p)}
                tool={tool}
                onTool={(t) => {
                  setTool(t);
                  setPendingEnd(null);
                  if (t)
                    say(
                      t === 'wan'
                        ? 'WAN link: click the first router, then the second. Press Esc to stop.'
                        : 'Ethernet cable: click the first device, then the second. Press Esc to stop.',
                    );
                }}
              />
            </aside>

            <main className="nc-main">
              {pathC && mode.type === 'path' && (
                <PathwayBanner
                  key={pathC.id}
                  challenge={pathC}
                  results={pathResults}
                  progress={paths[pathC.id]}
                  from={mode.from}
                  hintsUsed={hints}
                  checking={checking}
                  onDetails={() => {
                    setSide('challenge');
                    setSideOpen(true);
                  }}
                  onHint={() => {
                    setHints(hints + 1);
                    patchPath(pathC.id, (p) => ({ ...p, hints: hints + 1 }));
                  }}
                  onTest={testPath}
                  onSubmit={submitPath}
                  onQuizDone={(score) =>
                    patchPath(pathC.id, (p) => ({
                      ...p,
                      quiz: {
                        score,
                        total: pathC.quiz.length,
                        at: new Date().toISOString(),
                      },
                    }))
                  }
                  onRestart={() => {
                    if (
                      window.confirm(
                        'Start this challenge again from the beginning? Your submitted networks are kept.',
                      )
                    )
                      startPath(pathC, false);
                  }}
                  onNext={(() => {
                    const n = pathChallenges.find(
                      (c) => c.number === pathC.number + 1,
                    );
                    return n
                      ? () => startPath(n, !!paths[n.id]?.draft)
                      : undefined;
                  })()}
                />
              )}
              {brief && (
                <ActivityBanner
                  brief={brief}
                  number={
                    mode.type === 'challenge'
                      ? '1'
                      : mode.type === 'template'
                        ? ''
                        : `${faultTasks.findIndex((f) => f.id === fault?.id) + 1}`
                  }
                  results={results}
                  onCheck={check}
                  complete={!!progress[progressKey]?.complete}
                  onDetails={() => {
                    setSide('challenge');
                    setSideOpen(true);
                    panelRef.current?.scrollTo(0, 0);
                  }}
                />
              )}
              <CanvasBar
                activity={mode.type !== 'free'}
                empty={!topology.devices.length && !topology.zones.length}
                canUndo={history.canUndo}
                canRedo={history.canRedo}
                onUndo={() => {
                  const p = history.undo(topology);
                  if (p) setTopologyState(p);
                }}
                onRedo={() => {
                  const p = history.redo(topology);
                  if (p) setTopologyState(p);
                }}
                onLabel={() => {
                  const z = {
                    id: newId('zone'),
                    label: 'New LAN',
                    kind: 'lan' as const,
                    x: 40,
                    y: 40,
                    w: 360,
                    h: 260,
                  };
                  setTopology({ ...topology, zones: [...topology.zones, z] });
                  setSelected(z.id);
                }}
                onReset={() =>
                  replaceCanvas(
                    startTopology(mode, paths),
                    'The activity is back to how it started.',
                  )
                }
                onBlank={blankCanvas}
                onClear={() =>
                  replaceCanvas(emptyTopology(), 'The canvas is clear.')
                }
              />
              <ReactFlowProvider key={session}>
                <Canvas
                  topology={topology}
                  sim={sim}
                  size={SIZES[size]}
                  motion={!reduced}
                  duration={(speed / 1000) * 0.8}
                  onTap={tool ? tap : undefined}
                  pending={pendingEnd}
                  active={events[step]}
                  selected={selected}
                  onSelect={setSelected}
                  onOpen={(id) => {
                    const d = topology.devices.find((x) => x.id === id);
                    if (
                      d &&
                      (d.kind === 'pc' ||
                        d.kind === 'laptop' ||
                        d.kind === 'phone' ||
                        d.kind === 'server')
                    )
                      setDesktop(id);
                    else if (
                      d &&
                      (d.kind === 'switch' ||
                        d.kind === 'hub' ||
                        d.kind === 'ap')
                    )
                      setSwitchWin(id);
                  }}
                  onChange={setTopology}
                  onMove={setTopologyState}
                  onDragDone={(before) => history.commit(before)}
                  onConnect={cable}
                  onDrop={(p, x, y) => addDevice(p, x, y)}
                  onError={say}
                />
              </ReactFlowProvider>
            </main>

            <aside
              ref={panelRef}
              className={`nc-inspector ${sideOpen ? '' : 'nc-side-closed'}`}
              aria-label="Inspector and Network Intelligence"
            >
              <div className="nc-side-tabs">
                <button
                  className="nc-icon-btn"
                  onClick={() => setSideOpen(!sideOpen)}
                  aria-expanded={sideOpen}
                  aria-label={
                    sideOpen ? 'Collapse side panel' : 'Open side panel'
                  }
                >
                  {sideOpen ? (
                    <PanelRightClose size={16} />
                  ) : (
                    <PanelRightOpen size={16} />
                  )}
                </button>
                {sideOpen &&
                  (
                    [
                      ...(pathC || brief
                        ? [
                            [
                              'challenge',
                              brief?.kind === 'explore'
                                ? 'Activity'
                                : 'Challenge',
                            ] as const,
                          ]
                        : []),
                      ['inspector', 'Inspector'] as const,
                      ...(hidden
                        ? []
                        : [['intel', 'Network Intelligence'] as const]),
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      className={`nc-side-tab ${shownSide === id ? 'nc-side-tab-on' : ''}`}
                      aria-pressed={shownSide === id}
                      onClick={() => setSide(id)}
                    >
                      {label}
                    </button>
                  ))}
                {sideOpen && (pathC || brief) && (
                  <button
                    className="nc-btn nc-btn-ghost nc-side-exit"
                    onClick={() => {
                      start({ type: 'free' }, topology);
                      if (pathC) setView('challenges');
                    }}
                  >
                    {brief?.kind === 'explore'
                      ? 'Leave activity'
                      : 'Exit challenge'}
                  </button>
                )}
              </div>
              {sideOpen &&
                side === 'challenge' &&
                pathC &&
                mode.type === 'path' && (
                  <PathwayDetails
                    controls={
                      pathC.number >= 21 ? (
                        <BranchLab
                          n={pathC.number}
                          t={topology}
                          sim={sim}
                          change={setTopology}
                          record={(label, r) => {
                            onOutcome(label, r);
                            setConsoleOpen(true);
                            setConsoleHeight(
                              Math.min(
                                330,
                                Math.floor(window.innerHeight * 0.42),
                              ),
                            );
                          }}
                        />
                      ) : undefined
                    }
                    key={`d-${pathC.id}-${session}`}
                    challenge={pathC}
                    results={pathResults}
                    progress={paths[pathC.id]}
                    from={mode.from}
                    hintsUsed={hints}
                    checking={checking}
                    onDetails={() => {
                      setSide('challenge');
                      setSideOpen(true);
                    }}
                    onHint={() => {
                      setHints(hints + 1);
                      patchPath(pathC.id, (p) => ({ ...p, hints: hints + 1 }));
                    }}
                    onTest={testPath}
                    onSubmit={submitPath}
                    onQuizDone={(score) =>
                      patchPath(pathC.id, (p) => ({
                        ...p,
                        quiz: {
                          score,
                          total: pathC.quiz.length,
                          at: new Date().toISOString(),
                        },
                      }))
                    }
                    onRestart={() => {
                      if (
                        window.confirm(
                          'Start this challenge again from the beginning? Your submitted networks are kept.',
                        )
                      )
                        startPath(pathC, false);
                    }}
                    onNext={(() => {
                      const n = pathChallenges.find(
                        (c) => c.number === pathC.number + 1,
                      );
                      return n
                        ? () => startPath(n, !!paths[n.id]?.draft)
                        : undefined;
                    })()}
                  />
                )}
              {sideOpen && shownSide === 'challenge' && brief && (
                <ActivityDetails
                  key={`a-${session}`}
                  brief={brief}
                  results={results}
                  hintsUsed={hints}
                  onHint={() => {
                    setHints(hints + 1);
                    setProgress({
                      ...progress,
                      [progressKey]: {
                        ...(progress[progressKey] ?? { complete: false }),
                        hints: hints + 1,
                      },
                    });
                  }}
                  onQuizDone={(score) =>
                    setProgress({
                      ...progress,
                      [progressKey]: {
                        ...(progress[progressKey] ?? { hints }),
                        complete: true,
                        quiz: score,
                      },
                    })
                  }
                  extra={
                    mode.type === 'template' && mode.variant === 'explore' ? (
                      <PowerActions topology={topology} onDevice={updateOne} />
                    ) : mode.type === 'challenge' && challenge?.support ? (
                      <button
                        className="nc-btn"
                        onClick={() =>
                          window.confirm(
                            'Replace your canvas with the starter layout (devices placed and cabled, nothing configured)?',
                          ) && setTopology(challenge.support!())
                        }
                      >
                        Use the starter layout
                      </button>
                    ) : null
                  }
                />
              )}
              {sideOpen && shownSide === 'intel' && (
                <Intelligence
                  key={session}
                  topology={topology}
                  observed={observed}
                  locked={mode.type !== 'free'}
                  onClearObserved={() => setObserved(noObserved)}
                />
              )}
              {sideOpen && shownSide === 'inspector' && (
                <Inspector
                  topology={topology}
                  sim={sim}
                  selected={selected}
                  tick={tick}
                  onChange={(t) => setTopology(t)}
                  onDevice={updateOne}
                  onOpen={setDesktop}
                  onConnect={cable}
                  onDelete={remove}
                  onDuplicate={duplicate}
                  onClearMac={(id) => {
                    sim.clearMacTable(id);
                    setTick((n) => n + 1);
                  }}
                />
              )}
            </aside>

            <section
              className={`nc-console ${consoleOpen ? '' : 'nc-console-closed'}`}
              aria-label="Simulation console"
            >
              <div
                className="nc-splitter"
                role="separator"
                aria-orientation="horizontal"
                aria-label="Resize console"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp')
                    setConsoleHeight((h) => Math.min(600, h + 30));
                  if (e.key === 'ArrowDown')
                    setConsoleHeight((h) => Math.max(140, h - 30));
                }}
                onPointerDown={(e) => {
                  const startY = e.clientY;
                  const startH = consoleHeight;
                  const move = (ev: PointerEvent) =>
                    setConsoleHeight(
                      Math.max(
                        140,
                        Math.min(
                          window.innerHeight - 200,
                          startH + startY - ev.clientY,
                        ),
                      ),
                    );
                  const up = () => {
                    window.removeEventListener('pointermove', move);
                    window.removeEventListener('pointerup', up);
                  };
                  window.addEventListener('pointermove', move);
                  window.addEventListener('pointerup', up);
                }}
              />
              <Console
                open={consoleOpen || demo}
                onToggle={() => setConsoleOpen(!consoleOpen)}
                demo={demo}
                onFilter={setFilteredSteps}
                toggleDemo={() => {
                  setToast(null);
                  setDemo(!demo);
                  setPlaying(false);
                }}
                onInspect={(event) => {
                  if (
                    pathC?.number === 26 &&
                    event.kind === 'frame-sent' &&
                    event.layers?.application?.protocol === 'Message' &&
                    event.layers.link &&
                    !topology.study?.runs.includes('Inspect frame')
                  ) {
                    setTopology({
                      ...topology,
                      study: {
                        ...topology.study,
                        runs: [
                          ...(topology.study?.runs ?? []),
                          'Inspect frame',
                        ],
                      },
                    });
                  }
                }}
                trace={trace}
                step={Math.min(step, Math.max(0, events.length - 1))}
                setStep={setStep}
                playing={playing}
                setPlaying={setPlaying}
                speed={speed}
                setSpeed={setSpeed}
                sim={sim}
                onClear={() => {
                  setTrace(null);
                  setPlaying(false);
                }}
                simMode={simMode}
                setSimMode={setSimMode}
              />
            </section>
          </div>
        )}

        {view === 'templates' && (
          <TemplateGallery onStart={startTemplate} progress={progress} />
        )}

        {view === 'learn' && <Learn onOpen={startTemplate} />}

        {view === 'challenges' && (
          <ChallengeGallery
            store={paths}
            onStart={startPath}
            extra={
              <>
                <h2>More practice</h2>
                <p className="nc-lead">
                  Stand-alone build challenges. Every check runs real tests on
                  your network, so any working design passes.
                </p>
                <div className="nc-cards">
                  <article className="nc-card">
                    <span className="nc-chip">Challenge 1 · GCSE core</span>
                    <h2>{londonManchester.title}</h2>
                    <p>{londonManchester.question}</p>
                    <p className="nc-meta">
                      ⭐ {londonManchester.xp} XP{' '}
                      {progress['challenge:london-manchester']?.complete
                        ? '· 🏆 Completed'
                        : ''}
                    </p>
                    <div className="nc-row">
                      <button
                        className="nc-btn nc-btn-primary"
                        onClick={() =>
                          start(
                            { type: 'challenge', id: londonManchester.id },
                            londonManchester.start(),
                          )
                        }
                      >
                        Start (devices placed)
                      </button>
                      <button
                        className="nc-btn"
                        onClick={() =>
                          start(
                            { type: 'challenge', id: londonManchester.id },
                            londonManchester.support!(),
                          )
                        }
                      >
                        Start with cables done (support)
                      </button>
                    </div>
                  </article>
                  <article className="nc-card nc-card-locked">
                    <span className="nc-chip">Coming next</span>
                    <h2>Email between offices</h2>
                    <p>
                      Configure SMTP, IMAP and POP3, then send and receive
                      fictional emails.
                    </p>
                  </article>
                  {templates
                    .filter((t) => t.difficulty !== 'Foundation')
                    .map((t) => (
                      <article className="nc-card" key={t.id}>
                        <span className="nc-chip">
                          Build challenge · {t.difficulty}
                        </span>
                        <h2>{t.title}</h2>
                        <p>{t.scenario}</p>
                        <p className="nc-meta">
                          ⭐ 100 XP{' '}
                          {progress[`template:${t.id}:build`]?.complete
                            ? '· 🏆 Completed'
                            : ''}
                        </p>
                        <button
                          className="nc-btn nc-btn-primary"
                          onClick={() => startTemplate(t, 'build')}
                        >
                          Start building
                        </button>
                      </article>
                    ))}
                </div>
              </>
            }
          />
        )}

        {view === 'troubleshooting' && (
          <div className="nc-page">
            <h1>Fix the Network</h1>
            <p className="nc-lead">
              Each incident starts with a network that has one fault. Inspect,
              test, predict the cause, fix it and retest. Hints are optional.
            </p>
            <div className="nc-cards">
              {faultTasks.map((f, i) => (
                <article className="nc-card" key={f.id}>
                  <span className="nc-chip">Incident {i + 1}</span>
                  <h2>{f.title}</h2>
                  <p>{f.incident}</p>
                  <p className="nc-meta">
                    ⭐ 150 XP{' '}
                    {progress[`fault:${f.id}`]?.complete
                      ? '· 🏆 Completed'
                      : ''}
                  </p>
                  <button
                    className="nc-btn nc-btn-primary"
                    onClick={() =>
                      start({ type: 'fault', id: f.id }, f.start())
                    }
                  >
                    Investigate
                  </button>
                </article>
              ))}
            </div>
          </div>
        )}

        {view === 'protocols' && (
          <div className="nc-page">
            <h1>Protocol Library</h1>
            <p className="nc-lead">
              Core items are GCSE knowledge. Enrichment items go further. Port
              numbers are shown for interest; core challenges never ask you to
              memorise them.
            </p>
            <div className="nc-protocols">
              {(['Application', 'Transport', 'Internet', 'Link'] as const).map(
                (layer) => (
                  <section key={layer}>
                    <h2>{layer} layer</h2>
                    {protocols
                      .filter((p) => p.layer === layer)
                      .map((p) => (
                        <details key={p.acronym} className="nc-protocol">
                          <summary>
                            <strong>{p.acronym}</strong>{' '}
                            {p.name !== p.acronym && `– ${p.name}`}{' '}
                            <span className={`nc-chip nc-chip-${p.level}`}>
                              {p.level === 'core' ? 'GCSE core' : 'Enrichment'}
                            </span>
                            {!p.simulated && (
                              <span className="nc-chip">Simulation coming</span>
                            )}
                          </summary>
                          <p>{p.purpose}</p>
                          <p>
                            <em>Example:</em> {p.example}
                          </p>
                          {p.compare && (
                            <p>
                              <em>Compared with related protocols:</em>{' '}
                              {p.compare}
                            </p>
                          )}
                          {p.port && (
                            <p className="nc-meta">
                              Conventional port: {p.port}
                            </p>
                          )}
                        </details>
                      ))}
                  </section>
                ),
              )}
            </div>
            <h2>How this simulation simplifies real networks</h2>
            <ul>
              {simplifications.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
        )}

        {view === 'cybercraft' && (
          <div className="nc-page nc-cyber">
            <h1>CyberCraft</h1>
            <p className="nc-lead">
              Investigate fictional cyber incidents from the analyst
              workstation. Everything happens inside an isolated simulation.
            </p>
            <div className="nc-cards">
              {[
                [
                  'ransomware',
                  '🔒 Operation Lockdown',
                  'Ransomware, pretexting and secure recovery.',
                ],
                [
                  'virus',
                  '🦠 Operation Copycat',
                  'A virus on a USB drive: scan, quarantine and delete.',
                ],
                [
                  'worm',
                  '🪱 Operation Outbreak',
                  'A worm spreading across network links.',
                ],
                [
                  'firewall',
                  '🔥 Operation Gatekeeper',
                  'Write firewall rules and test them.',
                ],
                [
                  'spyware',
                  '🕵️ Operation Shadow Watch',
                  'Spyware investigation (preview).',
                ],
                [
                  'dos',
                  '🚦 Operation Traffic Jam',
                  'DoS and DDoS attacks on a web server, and what a firewall can stop.',
                ],
                [
                  'malware',
                  '🧪 Malware Lab',
                  'Compare a virus, a worm, a Trojan horse and ransomware.',
                ],
              ].map(([file, title, text]) => (
                <a
                  className="nc-card"
                  key={file}
                  href={`cybercraft/${file}.html`}
                >
                  <h2>{title}</h2>
                  <p>{text}</p>
                  <span className="nc-meta">Launch mission →</span>
                </a>
              ))}
            </div>
            <p className="nc-hint">
              Coming next: security investigations on the networks you build
              here, using the same virtual devices.
            </p>
          </div>
        )}

        {view === 'saved' && (
          <SavedProjects
            storage={storage}
            topology={topology}
            onLoad={(t) => start({ type: 'free' }, t)}
            say={say}
          />
        )}

        {open && (
          <DeviceDesktop
            device={open}
            topology={topology}
            sim={sim}
            onChange={updateOne}
            onTopology={(t) => setTopology(t, false)}
            onOutcome={onOutcome}
            onClose={() => setDesktop(null)}
            trace={trace}
          />
        )}
        {switchWin &&
          (() => {
            const d = topology.devices.find((x) => x.id === switchWin);
            if (!d) return null;
            return (
              <SwitchWindow
                device={d}
                topology={topology}
                sim={sim}
                log={swLog[d.id] ?? []}
                stats={swStats[d.id] ?? emptyStats()}
                stepMode={simMode === 'step'}
                onStepMode={(on) => setSimMode(on ? 'step' : 'realtime')}
                onClearTable={() => {
                  sim.clearMacTable(d.id);
                  setTick((n) => n + 1);
                  say(`${d.name}'s MAC address table is now empty.`);
                }}
                onClearLog={() => {
                  setSwLog({ ...swLog, [d.id]: [] });
                  setSwStats({ ...swStats, [d.id]: emptyStats() });
                }}
                onClose={() => setSwitchWin(null)}
              />
            );
          })()}
        {toast && (
          <div className="nc-toast" role="status">
            {toast.text}
            {toast.undo?.on === topology && (
              <button
                onClick={() => {
                  toast.undo!.run();
                  setToast(null);
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </AdvancedContext.Provider>
  );
}

/** Explore mode: switch key devices off and on to see what depends on them. */
function PowerActions({
  topology,
  onDevice,
}: {
  topology: Topology;
  onDevice: (d: Device) => void;
}) {
  const key = topology.devices.filter((d) =>
    ['server', 'switch', 'router', 'ap', 'hub'].includes(d.kind),
  );
  if (!key.length) return null;
  return (
    <div className="nc-power">
      <h3>Try it: switch a device off</h3>
      <p className="nc-hint">
        Turn a device off, then test again from a client. What stops working?
      </p>
      <div className="nc-row">
        {key.map((d) => (
          <button
            key={d.id}
            className={`nc-btn ${d.powered ? '' : 'nc-btn-danger'}`}
            aria-pressed={!d.powered}
            onClick={() => onDevice({ ...d, powered: !d.powered })}
          >
            {d.powered ? '⏻ Switch off' : '⏻ Switch on'} {d.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function SavedProjects({
  storage,
  topology,
  onLoad,
  say,
}: {
  storage: ReturnType<typeof useWorkspace>['storage'];
  topology: Topology;
  onLoad: (t: Topology) => void;
  say: (m: string) => void;
}) {
  const [items, setItems] = useState<Saved[]>(() =>
    readJson<Saved[]>(storage, SAVED, []).filter((s) => isTopology(s.topology)),
  );
  const [name, setName] = useState('My network');
  const file = useRef<HTMLInputElement>(null);
  const persist = (next: Saved[]) => {
    setItems(next);
    try {
      storage.setItem(SAVED, JSON.stringify(next));
    } catch {
      say('Could not save: browser storage is full.');
    }
  };
  return (
    <div className="nc-page">
      <h1>Saved Projects</h1>
      <p className="nc-lead">
        Projects are saved in this browser for your account. Your current
        network is also autosaved.
      </p>
      <div className="nc-row">
        <label className="nc-inline">
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button
          className="nc-btn nc-btn-primary"
          onClick={() =>
            persist([
              {
                id: newId('save'),
                name: name || 'Untitled',
                savedAt: new Date().toISOString(),
                topology,
              },
              ...items,
            ])
          }
        >
          Save current network
        </button>
        <button
          className="nc-btn"
          onClick={() => {
            const url = URL.createObjectURL(
              new Blob([JSON.stringify(topology, null, 2)], {
                type: 'application/json',
              }),
            );
            const a = document.createElement('a');
            a.href = url;
            a.download = `${name || 'network'}.networkcraft.json`;
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          Export file
        </button>
        <button className="nc-btn" onClick={() => file.current?.click()}>
          Import file
        </button>
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              const t = JSON.parse(await f.text());
              if (!isTopology(t)) throw new Error();
              onLoad(t);
            } catch {
              say('That file is not a NetworkCraft network.');
            }
          }}
        />
      </div>
      {items.length ? (
        <table className="nc-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Saved</th>
              <th>Devices</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((s) => (
              <tr key={s.id}>
                <td>{s.name}</td>
                <td>{new Date(s.savedAt).toLocaleString()}</td>
                <td>{s.topology.devices.length}</td>
                <td className="nc-row">
                  <button className="nc-btn" onClick={() => onLoad(s.topology)}>
                    Open
                  </button>
                  <button
                    className="nc-btn nc-btn-ghost"
                    onClick={() =>
                      window.confirm(`Delete "${s.name}"?`) &&
                      persist(items.filter((x) => x.id !== s.id))
                    }
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="nc-hint">No saved projects yet.</p>
      )}
    </div>
  );
}
