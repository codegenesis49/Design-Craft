// NetworkCraft workspace: device library, canvas, inspector and simulation
// console around one shared Simulator instance.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ReactFlowProvider } from '@xyflow/react';
import { Moon, Network, Redo2, Sun, Undo2 } from 'lucide-react';
import { useWorkspace } from '../data/workspace';
import { usePreference } from '../sqlcraft/preferences';
import { useHistory } from '../hooks/useHistory';
import { Simulator, type Outcome } from './engine/sim';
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
import Inspector from './Inspector';
import Console, { type Trace } from './Console';
import DeviceDesktop from './DeviceApps';
import ChallengePanel, { type Brief } from './ChallengePanel';
import { DeviceIcon } from './icons';
import { protocols, simplifications } from './protocols';
import './networkcraft.css';

type View =
  | 'lab'
  | 'challenges'
  | 'troubleshooting'
  | 'protocols'
  | 'cybercraft'
  | 'saved';
type Mode =
  | { type: 'free' }
  | { type: 'challenge'; id: string }
  | { type: 'fault'; id: string };
type Progress = Record<
  string,
  { complete: boolean; quiz?: number; hints: number }
>;
type Saved = { id: string; name: string; savedAt: string; topology: Topology };

const AUTOSAVE = 'networkcraft.autosave.v1';
const SAVED = 'networkcraft.saved.v1';
const PROGRESS = 'networkcraft.progress.v1';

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

export default function NetworkCraft() {
  const { storage } = useWorkspace();
  const [theme, setTheme] = usePreference(
    'itcraft.theme',
    'light',
    (v): v is 'light' | 'dark' => v === 'light' || v === 'dark',
  );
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
  const [view, setView] = useState<View>('lab');
  const [selected, setSelected] = useState<string | null>(null);
  const [desktop, setDesktop] = useState<string | null>(null);
  const [trace, setTrace] = useState<Trace | null>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(800);
  const [results, setResults] = useState<CheckResult[] | null>(null);
  const [hints, setHints] = useState(0);
  const [toast, setToast] = useState('');
  const [consoleOpen, setConsoleOpen] = useState(true);
  const [consoleHeight, setConsoleHeight] = useState(230);
  const [session, setSession] = useState(0);
  const [tick, setTick] = useState(0);
  const [progress, setProgress] = useState<Progress>(() =>
    readJson(storage, PROGRESS, {}),
  );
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

  const say = useCallback((m: string) => {
    setToast(m);
    window.setTimeout(() => setToast((t) => (t === m ? '' : t)), 4000);
  }, []);

  const setTopology = useCallback(
    (next: Topology, record = true) => {
      if (record) history.commit(topology);
      setTopologyState(next);
      setResults(null);
    },
    [history, topology],
  );

  const events = trace?.outcome.events ?? [];
  useEffect(() => {
    if (!playing) return;
    if (step >= events.length - 1) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setStep((s) => s + 1), speed);
    return () => window.clearTimeout(t);
  }, [playing, step, speed, events.length]);

  const onOutcome = useCallback((label: string, outcome: Outcome) => {
    setTrace({ label, outcome });
    setTick((n) => n + 1);
    const motion = !reducedMotion();
    setStep(motion ? 0 : outcome.events.length - 1);
    setPlaying(motion);
  }, []);

  const challenge = mode.type === 'challenge' ? londonManchester : null;
  const fault =
    mode.type === 'fault' ? faultTasks.find((f) => f.id === mode.id) : null;
  const brief: Brief | null = challenge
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
      : null;
  const progressKey = mode.type === 'free' ? '' : `${mode.type}:${mode.id}`;

  function start(next: Mode, topo: Topology) {
    history.clear();
    setMode(next);
    setTopologyState(topo);
    setResults(null);
    setHints(
      progress[next.type === 'free' ? '' : `${next.type}:${next.id}`]?.hints ??
        0,
    );
    setTrace(null);
    setSelected(null);
    setView('lab');
    setSession((n) => n + 1);
  }

  function addDevice(preset: Preset, x?: number, y?: number) {
    const count =
      topology.devices.filter((d) => d.name.startsWith(presets[preset].prefix))
        .length + 1;
    const d = createDevice(
      preset,
      `${presets[preset].prefix}-${count}`,
      x ?? 200 + ((topology.devices.length * 40) % 400),
      y ?? 120 + ((topology.devices.length * 30) % 300),
    );
    setTopology({ ...topology, devices: [...topology.devices, d] });
    setSelected(d.id);
  }

  function cable(a: string, b: string) {
    const next = connect(topology, a, b);
    if (typeof next === 'string') say(next);
    else setTopology(next);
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
    const checks = challenge?.checks ?? fault?.checks ?? [];
    const r = assess(topology, checks);
    setResults(r);
    if (r.every((x) => x.pass))
      say('All checks passed. Now answer the exit quiz to complete it.');
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select')) return;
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
  const groups = [...new Set(Object.values(presets).map((p) => p.group))];

  return (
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
          <button
            className={`nc-tab ${view === 'lab' && consoleOpen ? 'nc-tab-sim' : ''}`}
            onClick={() => {
              setView('lab');
              setConsoleOpen(true);
            }}
          >
            Simulation
          </button>
        </nav>
        <span className="nc-mode">
          {mode.type === 'free'
            ? 'Free Build'
            : mode.type === 'challenge'
              ? 'Challenge Mode'
              : 'Troubleshooting Mode'}
        </span>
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
          className="nc-workspace"
          style={{
            ['--nc-console' as string]: consoleOpen
              ? `${consoleHeight}px`
              : '44px',
          }}
        >
          <aside className="nc-library" aria-label="Device library">
            <h2>Device library</h2>
            <p className="nc-hint">Drag onto the canvas, or click to add.</p>
            {groups.map((g) => (
              <section key={g}>
                <h3>{g}</h3>
                {(
                  Object.entries(presets) as [
                    Preset,
                    (typeof presets)[Preset],
                  ][]
                )
                  .filter(([, p]) => p.group === g)
                  .map(([id, p]) => (
                    <button
                      key={id}
                      className="nc-lib-item"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          'application/x-networkcraft',
                          id,
                        );
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => addDevice(id)}
                    >
                      <DeviceIcon
                        kind={
                          id === 'web-server'
                            ? 'web'
                            : id === 'dns-server'
                              ? 'dns'
                              : p.kind
                        }
                        size={28}
                      />
                      {p.label}
                    </button>
                  ))}
              </section>
            ))}
            <section>
              <h3>Connections</h3>
              <p className="nc-hint">
                Ethernet cable: drag from the dot under one device to another.
                Wireless: set the same SSID and password on a laptop and an
                access point.
              </p>
            </section>
            <section>
              <h3>Diagram</h3>
              <button
                className="nc-btn"
                onClick={() => {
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
              >
                + Network label (LAN/WAN)
              </button>
            </section>
            <div className="nc-row nc-lib-actions">
              <button
                className="nc-btn nc-btn-ghost"
                onClick={() => {
                  const p = history.undo(topology);
                  if (p) setTopologyState(p);
                }}
                disabled={!history.canUndo}
                aria-label="Undo"
              >
                <Undo2 size={16} />
              </button>
              <button
                className="nc-btn nc-btn-ghost"
                onClick={() => {
                  const p = history.redo(topology);
                  if (p) setTopologyState(p);
                }}
                disabled={!history.canRedo}
                aria-label="Redo"
              >
                <Redo2 size={16} />
              </button>
              <button
                className="nc-btn nc-btn-ghost"
                onClick={() => {
                  if (
                    window.confirm(
                      'Remove every device from the canvas? You can undo this.',
                    )
                  )
                    setTopology(
                      mode.type === 'challenge'
                        ? londonManchester.start()
                        : fault
                          ? fault.start()
                          : emptyTopology(),
                    );
                }}
              >
                Reset
              </button>
            </div>
          </aside>

          <main className="nc-main">
            {brief && (
              <ChallengePanel
                brief={brief}
                number={
                  mode.type === 'challenge'
                    ? '1'
                    : `${faultTasks.findIndex((f) => f.id === fault?.id) + 1}`
                }
                results={results}
                onCheck={check}
                complete={!!progress[progressKey]?.complete}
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
                onExit={() => start({ type: 'free' }, topology)}
                extra={
                  mode.type === 'challenge' && challenge?.support ? (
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
            <ReactFlowProvider key={session}>
              <Canvas
                topology={topology}
                sim={sim}
                active={events[step]}
                selected={selected}
                onSelect={setSelected}
                onOpen={(id) => {
                  const d = topology.devices.find((x) => x.id === id);
                  if (
                    d &&
                    (d.kind === 'pc' ||
                      d.kind === 'laptop' ||
                      d.kind === 'server')
                  )
                    setDesktop(id);
                }}
                onChange={setTopology}
                onMove={setTopologyState}
                onDragDone={(before) => history.commit(before)}
                onConnect={cable}
                onDrop={(p, x, y) => addDevice(p, x, y)}
                onError={say}
              />
            </ReactFlowProvider>
            {topology.devices.length === 0 && (
              <div className="nc-empty">
                <p>
                  <strong>Start building.</strong> Drag a switch and some PCs
                  from the library, or try the London and Manchester challenge.
                </p>
                <button
                  className="nc-btn nc-btn-primary"
                  onClick={() => setView('challenges')}
                >
                  See challenges
                </button>
              </div>
            )}
          </main>

          <aside className="nc-inspector" aria-label="Device inspector">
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
            <button
              className="nc-console-toggle"
              onClick={() => setConsoleOpen(!consoleOpen)}
              aria-expanded={consoleOpen}
            >
              {consoleOpen ? '▾' : '▴'} Simulation console
            </button>
            {consoleOpen && (
              <Console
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
              />
            )}
          </section>
        </div>
      )}

      {view === 'challenges' && (
        <div className="nc-page">
          <h1>Challenges</h1>
          <p className="nc-lead">
            Build a working network from a client’s requirements. Every check
            runs real tests on your network, so any working design passes.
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
                Configure SMTP, IMAP and POP3, then send and receive fictional
                emails.
              </p>
            </article>
            <article className="nc-card nc-card-locked">
              <span className="nc-chip">Coming next</span>
              <h2>Three sites and redundancy</h2>
              <p>
                Add Birmingham, give the network alternative WAN paths and test
                what happens when a link fails.
              </p>
            </article>
          </div>
        </div>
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
                  {progress[`fault:${f.id}`]?.complete ? '· 🏆 Completed' : ''}
                </p>
                <button
                  className="nc-btn nc-btn-primary"
                  onClick={() => start({ type: 'fault', id: f.id }, f.start())}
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
                          <p className="nc-meta">Conventional port: {p.port}</p>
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
            Investigate fictional cyber incidents from the analyst workstation.
            Everything happens inside an isolated simulation.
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
            Coming next: security investigations on the networks you build here,
            using the same virtual devices.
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
          onOutcome={onOutcome}
          onClose={() => setDesktop(null)}
        />
      )}
      {toast && (
        <div className="nc-toast" role="status">
          {toast}
        </div>
      )}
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
