// The LogicCraft studio. Three panels: a compact component library, the
// circuit editor and the live simulation. The truth table, expression,
// properties, hints and test results open on demand in a drawer over the
// simulation, so the circuit always stays visible. In a challenge, a short
// instruction bar sits above the workspace.
//
// Rendering: the world (animation) lives in a store outside React. Only the
// simulation panel re-renders on animation frames; the editor re-renders when
// a sensor reading or the circuit changes. The canvas fills its panel and is
// sized from the panel's outer box, which never depends on scrollbars, so the
// old resize feedback loop (and the flicker it caused) cannot happen.
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown, ChevronUp, Eye, EyeOff, Lightbulb, ListChecks, Maximize, Minimize, PanelLeftClose, Presentation, Redo2, RotateCcw,
  Save, Settings2, Sigma, Table2, Trash2, Turtle, Undo2, X, ZoomIn, ZoomOut, Expand,
} from 'lucide-react';
import type { GraphNode } from '../../core/sim';
import type { FeedbackPolicy, Mode } from '../../core/activity';
import { visibleFeedback } from '../../core/activity';
import { usePrefs } from '../../shell';
import { COMPONENTS, outputsOf, varOf, type Circuit } from '../model';
import { validate } from '../analyse';
import { ENVIRONMENTS, type EnvId } from '../environments';
import {
  challengeActivity, letters as lettersOf, markChallenge, outputDef, palette, rowKey, startCircuit, varDefs, type Challenge, type ChallengeResult, type ChallengeWork,
} from '../challenges';
import { useHistory } from '../history';
import { format, spanAt, type Ast } from '../expr';
import { circuitExpression } from '../challenges';
import { usePropagation } from '../propagation';
import { CANVAS, size, snap } from '../routing';
import { Canvas, uid, type LibraryItem, type Selection } from './Canvas';
import { Library } from './Library';
import { useWorld } from '../worlds/store';
import { SimulationPanel } from '../worlds/SimulationPanel';
import { ChallengeDetails, Sidebar, type Tab } from './Sidebar';
import { DemoBar, type DemoState } from './Demo';
import { useSounds } from './sound';
import { ExitQuestion, starsEarned } from './Exit';

export type StudioWork = ChallengeWork & { name?: string; env?: EnvId; exit?: boolean; solved?: boolean };

/** The circuit does the job (behaviour and inputs); trying every combination is a separate star. */
export const solvedBy = (r: ChallengeResult) => r.criteria.filter((c) => c.id !== 'tested').every((c) => c.met);

const ALL_ITEMS = (): LibraryItem[] => Object.values(COMPONENTS).map((t) => ({ type: t.type }));

type View = 'split' | 'circuit' | 'scene';
/** The area where new parts are placed; "Fit" shows at least this. */
const WORK = { w: 680, h: 470 };

const MemoCanvas = memo(Canvas);

export function Studio({
  challenge,
  work,
  onWork,
  mode = 'guided',
  setMode,
  feedback,
  onCheck,
  onSaveProject,
  onRestart,
  next,
  toast,
  title,
  teacher = false,
  initialTab,
  header,
}: {
  challenge?: Challenge | null;
  work: StudioWork;
  onWork: (w: StudioWork) => void;
  mode?: Mode;
  setMode?: (m: Mode) => void;
  feedback?: FeedbackPolicy;
  onCheck?: (r: ChallengeResult) => void;
  onSaveProject?: (w: StudioWork) => void;
  onRestart?: () => void;
  next?: { to: string; title: string } | null;
  toast?: { text: string; big?: boolean } | null;
  title?: string;
  teacher?: boolean;
  initialTab?: Tab;
  /** Extra controls for the free-building bar (environment picker). */
  header?: ReactNode;
}) {
  const { reduced } = usePrefs();
  const env: EnvId = challenge?.env ?? work.env ?? 'bench';
  const history = useHistory<Circuit>(() => work.circuit);
  const circuit = history.value;
  const workRef = useRef(work);
  workRef.current = work;

  // Keep the saved work in step with the editor.
  useEffect(() => {
    if (circuit !== workRef.current.circuit) onWork({ ...workRef.current, circuit });
  }, [circuit]); // eslint-disable-line react-hooks/exhaustive-deps

  const [selected, setSelected] = useState<Selection>(null);
  const [status, setStatus] = useState('');
  useEffect(() => {
    if (!status) return;
    const t = setTimeout(() => setStatus(''), 5000);
    return () => clearTimeout(t);
  }, [status]);
  const [slow, setSlow] = useState(false);
  const [showValues, setShowValues] = useState(true);
  const [view, setView] = useState<View>('split');
  const [libOpen, setLibOpen] = useState(() => typeof innerWidth === 'undefined' || innerWidth > 1100);
  // Share of the space between the circuit and the simulation (circuit side).
  const [split, setSplit] = useState(0.58);
  const [drawer, setDrawer] = useState<Tab | null>(initialTab ?? null);
  const [details, setDetails] = useState(false);
  const [result, setResult] = useState<ChallengeResult | null>(null);
  const [highlight, setHighlight] = useState<Set<string> | undefined>();
  const [full, setFull] = useState(false);
  const [demo, setDemo] = useState<DemoState | null>(mode === 'demonstration' && teacher ? { hideOutputs: false, hideNames: false, hideValues: false, hold: false, large: true } : null);
  const [celebrate, setCelebrate] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  // Fill the window below the site and lab headers (measured, never from our own size).
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const place = () => {
      const top = Math.max(0, Math.round(el.getBoundingClientRect().top + scrollY));
      el.style.setProperty('--lg-top', `${top}px`);
    };
    place();
    addEventListener('resize', place);
    return () => removeEventListener('resize', place);
  }, []);
  const sounds = useSounds();

  // --- Canvas window: measured from the pane's outer box only. ------------
  const pane = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 640, h: 440 });
  useEffect(() => {
    const el = pane.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width);
      const h = Math.round(entry.contentRect.height);
      // Only real changes of at least 2 px; never react to our own redraws.
      setBox((b) => (Math.abs(b.w - w) < 2 && Math.abs(b.h - h) < 2 ? b : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [view]);
  const [zoomSet, setZoom] = useState<number | null>(null);
  const [panAt, setPan] = useState({ x: 0, y: 0 });
  const fit = Math.max(0.45, Math.min(1.35, Math.min(box.w / WORK.w, box.h / WORK.h)));
  const zoom = zoomSet ?? fit;
  const canvasView = { x: panAt.x, y: panAt.y, w: box.w / zoom, h: box.h / zoom };
  const onPan = useCallback((dx: number, dy: number) => {
    setPan((p) => ({ x: Math.max(-300, Math.min(CANVAS.w - 100, p.x + dx)), y: Math.max(-200, Math.min(CANVAS.h - 100, p.y + dy)) }));
  }, []);
  /** Fit every component (and the working area) into view. */
  const fitAll = () => {
    if (!circuit.nodes.length) {
      setZoom(null);
      setPan({ x: 0, y: 0 });
      return;
    }
    let x0 = 0, y0 = 0, x1 = WORK.w, y1 = WORK.h;
    for (const n of circuit.nodes) {
      const s = size(n.type);
      x0 = Math.min(x0, n.x - 20); y0 = Math.min(y0, n.y - 20);
      x1 = Math.max(x1, n.x + s.w + 30); y1 = Math.max(y1, n.y + s.h + 30);
    }
    const z = Math.max(0.35, Math.min(1.35, Math.min(box.w / (x1 - x0), box.h / (y1 - y0))));
    setZoom(z);
    setPan({ x: x0, y: y0 });
  };

  const envDef = ENVIRONMENTS[env];
  const issues = useMemo(() => validate(circuit), [circuit]);

  // Map environment outputs to the circuit's output devices (by type).
  const outputNodes = useMemo(() => {
    const m: Record<string, string> = {};
    for (const o of envDef.outputs) {
      const n = outputsOf(circuit).find((x) => x.type === o.type);
      if (n) m[o.id] = n.id;
    }
    return m;
  }, [circuit, envDef]);

  const paused = false;
  const world = useWorld(env, paused, reduced);

  const holdBefore = useMemo(() => (demo?.hold ? new Set(Object.values(outputNodes)) : undefined), [demo?.hold, outputNodes]);
  const sim = usePropagation(circuit, world.values, { paused, speed: slow ? 'slow' : 'normal', reduced, holdBefore });

  const outputsNow: Record<string, boolean | undefined> = {};
  for (const o of envDef.outputs) outputsNow[o.id] = outputNodes[o.id] ? !!sim.display.inputs[`${outputNodes[o.id]}.in`] : undefined;
  const outKey = JSON.stringify(outputsNow);
  const outputs = useMemo(() => JSON.parse(outKey) as Record<string, boolean | undefined>, [outKey]);
  // The world reacts to what the circuit's outputs show.
  useEffect(() => world.store.setOutputs(outputs), [world.store, outputs]);
  // Sound effects when an output device changes.
  const prevOut = useRef(outKey);
  useEffect(() => {
    const a = JSON.parse(prevOut.current) as Record<string, boolean>;
    const b = JSON.parse(outKey) as Record<string, boolean>;
    for (const k of Object.keys(b)) if (!!a[k] !== !!b[k]) sounds.play(b[k] ? 'on' : 'off');
    prevOut.current = outKey;
  }, [outKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every combination the circuit has really been run under counts as tested.
  const vars = challenge?.vars ?? [];
  const condKey = vars.length ? rowKey(vars, world.conditions) : '';
  const target = challenge ? outputNodes[challenge.output] : undefined;
  useEffect(() => {
    if (!challenge || !target || sim.busy) return;
    if (!workRef.current.tested.includes(condKey)) onWork({ ...workRef.current, tested: [...workRef.current.tested, condKey] });
  }, [condKey, target, sim.busy]); // eslint-disable-line react-hooks/exhaustive-deps

  const letters = useMemo(() => {
    if (challenge) return lettersOf(challenge);
    const ids: string[] = [];
    for (const n of circuit.nodes) {
      const t = COMPONENTS[n.type];
      if (t?.inputs.length === 0 && !ids.includes(varOf(n))) ids.push(varOf(n));
    }
    return Object.fromEntries(ids.map((v, i) => [v, String.fromCharCode(65 + i)]));
  }, [challenge, circuit]);

  const meanings = useMemo(() => Object.fromEntries(envDef.vars.map((v) => [v.id, `1 when ${v.on}`])), [envDef]);

  // The scene shows only what the challenge is about.
  const usesKey = challenge ? [...challenge.vars, challenge.output].join() : '*';
  const uses = useCallback((id: string) => usesKey === '*' || usesKey.split(',').includes(id), [usesKey]);

  const independent = mode === 'independent' || mode === 'exam';
  const items: LibraryItem[] = useMemo(() => {
    if (challenge) {
      const base = palette(challenge);
      // Independent practice offers a wider choice of parts.
      const extra = independent ? ['and', 'or', 'not', 'nand', 'nor', 'xor', 'xnor', 'switch', 'button'] : ['nand', 'nor', 'xor', 'xnor'];
      const have = new Set(base.map((b) => b.type));
      return [...base, ...extra.filter((t) => !have.has(t)).map((type) => ({ type }))];
    }
    const envItems = envDef.vars.map((v) => ({ type: v.sensor, var: v.id, label: v.label }));
    const envOuts = envDef.outputs.map((o) => ({ type: o.type, label: o.label }));
    const taken = new Set([...envItems.map((i) => i.type), ...envOuts.map((o) => o.type)]);
    return [...envItems, ...envOuts, ...ALL_ITEMS().filter((i) => !taken.has(i.type) || COMPONENTS[i.type].kind === 'gate')];
  }, [challenge, envDef, independent]);

  const change = useCallback((c: Circuit, group?: string) => history.set(c, group), [history]);

  const add = (item: LibraryItem, at?: { x: number; y: number }) => {
    const t = COMPONENTS[item.type];
    if (!t) return;
    const { w, h } = size(item.type);
    const colX = t.kind === 'gate' ? 252 : t.kind === 'output' ? 480 : 24;
    // Switches and sensors share the left column, so count them together.
    const column = (kind?: string) => (kind === 'gate' || kind === 'output' ? kind : 'source');
    const same = circuit.nodes.filter((n) => column(COMPONENTS[n.type]?.kind) === column(t.kind)).length;
    const base: GraphNode = { id: uid(item.type.slice(0, 2)), type: item.type, x: 0, y: 0, label: item.label };
    const pos = at ? { x: at.x - w / 2, y: at.y - h / 2 } : { x: colX + (t.kind === 'gate' ? (same % 2) * 110 : 0), y: 40 + ((same * 90) % 400) };
    const props: GraphNode['props'] = {};
    if (item.var) props.var = item.var;
    else if (t.kind !== 'gate' && t.kind !== 'output' && t.inputs.length === 0 && item.type !== 'switch' && item.type !== 'button') props.var = t.senses ?? item.type;
    const node = { ...base, ...snap(base, pos.x, pos.y), props: Object.keys(props).length ? props : undefined };
    change({ ...circuit, nodes: [...circuit.nodes, node] });
    setSelected({ kind: 'node', id: node.id });
    setStatus(`${item.label ?? t.label} added.`);
  };

  const removeSelected = () => {
    if (!selected) return;
    if (selected.kind === 'wire') change({ ...circuit, wires: circuit.wires.filter((w) => w.id !== selected.id) });
    else change({ nodes: circuit.nodes.filter((n) => n.id !== selected.id), wires: circuit.wires.filter((w) => w.from.node !== selected.id && w.to.node !== selected.id) });
    setSelected(null);
    setStatus('Deleted.');
  };
  const duplicate = () => {
    if (selected?.kind !== 'node') return;
    const n = circuit.nodes.find((x) => x.id === selected.id);
    if (!n) return;
    const copy = { ...n, id: uid(n.type.slice(0, 2)), ...snap(n, n.x + 30, n.y + 30) };
    change({ ...circuit, nodes: [...circuit.nodes, copy] });
    setSelected({ kind: 'node', id: copy.id });
    setStatus('Duplicated.');
  };
  const rotate = (deg = 90) => {
    if (selected?.kind !== 'node') return;
    change({ ...circuit, nodes: circuit.nodes.map((n) => (n.id === selected.id ? { ...n, props: { ...n.props, rot: (Number(n.props?.rot ?? 0) + deg + 360) % 360 } } : n)) });
  };
  const updateNode = (id: string, patch: Partial<GraphNode>) => change({ ...circuit, nodes: circuit.nodes.map((n) => (n.id === id ? { ...n, ...patch, props: { ...n.props, ...patch.props } } : n)) });

  const toggleInput = (n: GraphNode, value?: boolean) => {
    const v = varOf(n);
    if (envDef.vars.some((x) => x.id === v)) {
      if (value === undefined) world.toggle(v);
      else world.set(v, value);
      return;
    }
    const nextOn = value ?? !n.props?.on;
    change({ ...circuit, nodes: circuit.nodes.map((m) => (m.id === n.id ? { ...m, props: { ...m.props, on: nextOn } } : m)) }, `toggle:${n.id}`);
  };

  const applyRow = (row: Record<string, boolean>) => {
    for (const [k, v] of Object.entries(row)) {
      if (envDef.vars.some((x) => x.id === k)) world.set(k, v);
    }
    // Free-build switches are addressed by their own ids.
    const own = circuit.nodes.filter((n) => n.props?.var === undefined && (n.type === 'switch' || n.type === 'button'));
    if (own.length) change({ ...circuit, nodes: circuit.nodes.map((n) => (n.id in row && own.includes(n) ? { ...n, props: { ...n.props, on: row[n.id] } } : n)) }, 'row');
  };

  const check = () => {
    if (!challenge) return;
    const r = markChallenge(challenge, workRef.current);
    setResult(r);
    setDrawer('tests');
    onCheck?.(r);
    const ok = solvedBy(r);
    if (ok && !workRef.current.solved) onWork({ ...workRef.current, solved: true });
    sounds.play(ok ? 'win' : 'off');
    if (ok) {
      setCelebrate(true);
      setTimeout(() => setCelebrate(false), 2600);
    }
  };

  const useHint = () => onWork({ ...workRef.current, hintsUsed: (workRef.current.hintsUsed ?? 0) + 1 });
  const showHint = () => {
    if ((workRef.current.hintsUsed ?? 0) === 0) useHint();
    setDrawer('hints');
  };

  const resetSim = () => {
    world.reset();
    sim.finish();
  };

  // Keyboard shortcuts while focus is inside the studio.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!root.current?.contains(document.activeElement)) return;
      const tag = (document.activeElement as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) history.redo();
        else history.undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        history.redo();
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        duplicate();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
        e.preventDefault();
        removeSelected();
      } else if (e.key.toLowerCase() === 'r' && !mod && selected?.kind === 'node') {
        rotate(e.shiftKey ? -90 : 90);
      } else if (e.key === 'Escape' && drawer) {
        setDrawer(null);
      } else if (selected?.kind === 'node' && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const d = e.shiftKey ? 50 : 10;
        const [dx, dy] = ({ ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] } as Record<string, number[]>)[e.key] ?? [0, 0];
        const n = circuit.nodes.find((x) => x.id === selected.id);
        if (n) change({ ...circuit, nodes: circuit.nodes.map((m) => (m.id === n.id ? { ...m, ...snap(m, m.x + dx, m.y + dy) } : m)) }, `move:${n.id}`);
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  useEffect(() => {
    const f = () => setFull(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.current?.requestFullscreen?.();
  };

  // Draggable divider between the circuit and the simulation.
  const dragSplit = (e: React.PointerEvent) => {
    const el = body.current;
    const left = pane.current?.parentElement?.getBoundingClientRect();
    const sim = el?.querySelector('.lg-sim')?.getBoundingClientRect();
    if (!left || !sim) return;
    const start = left.left;
    const total = sim.right - start;
    const move = (ev: PointerEvent) => setSplit(Math.max(0.3, Math.min(0.75, (ev.clientX - start) / total)));
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    e.preventDefault();
  };

  const effectiveFeedback: FeedbackPolicy = feedback ?? (mode === 'exam' ? 'score' : mode === 'independent' ? 'criteria' : 'full');
  const shownResult = result ? (visibleFeedback(result, effectiveFeedback) as ChallengeResult | null) : null;
  const def = challenge ? challengeActivity(challenge) : null;
  const hideOutputs = !!demo?.hideOutputs;
  const builds = !!challenge && (challenge.kind === 'build' || challenge.kind === 'debug' || challenge.kind === 'optimise');
  const won = !!result && solvedBy(result);
  const stars = challenge ? starsEarned(challenge, work, won || !!work.solved) : 0;
  const allTested = !!challenge && work.tested.filter((k) => k.length === challenge.vars.length).length >= 1 << challenge.vars.length;

  const cols = view === 'circuit' ? `${libOpen ? 'clamp(150px, 15%, 220px)' : '46px'} minmax(0, 1fr) 0 0` : view === 'scene' ? '0 0 0 minmax(0, 1fr)' : `${libOpen ? 'clamp(150px, 15%, 220px)' : '46px'} minmax(0, ${split}fr) 8px minmax(300px, ${1 - split}fr)`;

  const drawerTabs: [Tab, string, ReactNode][] = [
    ['table', 'Truth table', <Table2 key="t" size={15} />],
    ['expression', 'Expression', <Sigma key="e" size={15} />],
    ['properties', 'Properties', <Settings2 key="p" size={15} />],
    ...(challenge ? ([['tests', 'Results', <ListChecks key="r" size={15} />]] as [Tab, string, ReactNode][]) : []),
  ];

  const drawerPanel = drawer ? (

            <aside className="lg-drawer" aria-label={drawerTabs.find(([t]) => t === drawer)?.[1] ?? 'Hints'}>
              <div className="lg-drawer-head">
                <div className="lg-drawer-tabs" role="tablist">
                  {[...drawerTabs, ...(challenge && mode !== 'exam' ? ([['hints', 'Hints', <Lightbulb key="h" size={15} />]] as [Tab, string, ReactNode][]) : [])].map(([t, label, icon]) => (
                    <button key={t} role="tab" aria-selected={drawer === t} className={drawer === t ? 'on' : ''} onClick={() => setDrawer(t)}>
                      {icon} {label}
                    </button>
                  ))}
                </div>
                <button className="lg-icon-btn" onClick={() => setDrawer(null)} aria-label="Close panel" title="Close (Esc)"><X size={16} /></button>
              </div>
              <div className="lg-drawer-body">
                <Sidebar
                  tab={drawer}
                  setTab={setDrawer}
                  challenge={challenge ?? null}
                  def={def}
                  mode={mode}
                  circuit={circuit}
                  selected={selected}
                  updateNode={updateNode}
                  rotate={rotate}
                  removeSelected={removeSelected}
                  display={sim.display}
                  world={world}
                  letters={letters}
                  envId={env}
                  applyRow={applyRow}
                  issues={issues}
                  result={shownResult}
                  fullResult={result}
                  check={check}
                  hintsUsed={work.hintsUsed ?? 0}
                  useHint={useHint}
                  tested={work.tested}
                  onHighlight={setHighlight}
                  outputs={outputs}
                />
                {drawer === 'tests' && challenge && won && (
                  <ExitQuestion
                    challenge={challenge}
                    answered={!!work.exit}
                    allTested={allTested}
                    onAnswer={(ok) => {
                      if (ok && !workRef.current.exit) onWork({ ...workRef.current, exit: true });
                      sounds.play(ok ? 'win' : 'off');
                    }}
                  />
                )}
              </div>
            </aside>
          
  ) : null;

  return (
    <div ref={root} className={`lg-studio${demo?.large ? ' large' : ''}${full ? ' full' : ''}`}>
      {challenge ? (
        <header className="lg-taskbar">
          <div className="lg-task">
            <span className="lg-task-title">{challenge.title}</span>
            <span className="lg-task-brief">{challenge.brief}</span>
          </div>
          <div className="lg-task-actions">
            {stars > 0 && <span className="lg-stars-big" aria-label={`${stars} of 3 stars`}>{'★'.repeat(stars)}<span>{'★'.repeat(3 - stars)}</span></span>}
            {mode !== 'exam' && challenge.hints.length > 0 && (
              <button className="lg-btn" onClick={showHint}><Lightbulb size={15} /> Hint</button>
            )}
            {builds && <button className="lg-btn primary" onClick={check}>Check circuit</button>}
            {onRestart && <button className="lg-btn" onClick={onRestart}><RotateCcw size={15} /> Restart</button>}
            <button className="lg-btn ghost" aria-expanded={details} onClick={() => setDetails((d) => !d)}>
              Details {details ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
            {won && next && <Link className="lg-btn primary" to={next.to}>Next challenge</Link>}
          </div>
          {toast && <span className={`lg-toast${toast.big ? ' big' : ''}`} role="status">{toast.text}</span>}
          {details && (
            <div className="lg-task-details">
              <ChallengeDetails
                challenge={challenge}
                def={def}
                mode={mode}
                result={shownResult}
                tested={work.tested}
                setMode={setMode}
                teacher={teacher}
                next={next ?? null}
              />
            </div>
          )}
        </header>
      ) : (
        header && <header className="lg-taskbar free">{header}</header>
      )}
      {demo && (
        <DemoBar
          demo={demo}
          setDemo={setDemo}
          setView={setView}
          world={world}
          circuit={circuit}
          change={change}
          challenge={challenge ?? null}
          outputs={outputs}
          finish={() => {
            setDemo({ ...demo, hold: false, hideOutputs: false });
            sim.finish();
          }}
          held={sim.held}
        />
      )}
      <div ref={body} className={`lg-body view-${view}`} style={{ gridTemplateColumns: cols }}>
        {view !== 'scene' ? <Library items={items} onAdd={(i) => add(i)} meanings={meanings} collapsed={!libOpen} onCollapse={() => setLibOpen((o) => !o)} /> : <span />}
        {view !== 'scene' ? (
          <section className="lg-pane circuit" aria-label="Circuit editor">
            <div className="lg-toolbar" role="toolbar" aria-label="Circuit tools">
              {!challenge && (
                <input className="lg-name-input" aria-label="Project name" value={work.name ?? title ?? 'Untitled circuit'} onChange={(e) => onWork({ ...workRef.current, name: e.target.value })} />
              )}
              <button className="lg-tb" onClick={history.undo} disabled={!history.canUndo} title="Undo (Ctrl+Z)" aria-label="Undo"><Undo2 size={16} /></button>
              <button className="lg-tb" onClick={history.redo} disabled={!history.canRedo} title="Redo (Ctrl+Y)" aria-label="Redo"><Redo2 size={16} /></button>
              <button className="lg-tb" onClick={removeSelected} disabled={!selected} title="Delete the selected part (Delete key)" aria-label="Delete"><Trash2 size={16} /></button>
              <span className="lg-tb-sep" />
              <div className="lg-zoom" role="group" aria-label="Zoom">
                <button onClick={() => setZoom(Math.max(0.35, +(zoom - 0.15).toFixed(2)))} aria-label="Zoom out" title="Zoom out"><ZoomOut size={15} /></button>
                <button onClick={fitAll} title="Fit the circuit in view">{zoomSet === null ? 'Fit' : `${Math.round(zoom * 100)}%`}</button>
                <button onClick={() => setZoom(Math.min(1.8, +(zoom + 0.15).toFixed(2)))} aria-label="Zoom in" title="Zoom in"><ZoomIn size={15} /></button>
              </div>
              <button className={`lg-tb${showValues ? ' on' : ''}`} onClick={() => setShowValues((v) => !v)} aria-pressed={showValues} title="Show 0 and 1 on the wires" aria-label="Show values">
                {showValues ? <Eye size={16} /> : <EyeOff size={16} />}
              </button>
              <button className={`lg-tb${slow ? ' on' : ''}`} onClick={() => setSlow((s) => !s)} aria-pressed={slow} title="Slow motion signals" aria-label="Slow motion signals"><Turtle size={16} /></button>
              <span className="lg-tb-sep" />
              {drawerTabs.map(([t, label, icon]) => (
                <button key={t} className={`lg-tb${drawer === t ? ' on' : ''}`} aria-pressed={drawer === t} onClick={() => setDrawer(drawer === t ? null : t)} title={label}>
                  {icon} <span className="lg-tb-label">{label}</span>
                  {t === 'tests' && result && <span className={`lg-dot-score ${won ? 'ok' : 'fail'}`} />}
                </button>
              ))}
              <span className="lg-grow" />
              {onSaveProject && (
                <button className="lg-tb" onClick={() => { onSaveProject(workRef.current); setStatus('Saved to My Projects.'); }} title="Save to My Projects" aria-label="Save">
                  <Save size={16} />
                </button>
              )}
              <button className="lg-tb" onClick={resetSim} title="Reset the simulation" aria-label="Reset the simulation"><RotateCcw size={16} /></button>
              {teacher && (
                <button className={`lg-tb${demo ? ' on' : ''}`} aria-pressed={!!demo} onClick={() => setDemo(demo ? null : { hideOutputs: false, hideNames: false, hideValues: false, hold: false, large: true })} title="Teacher demonstration mode" aria-label="Teacher demonstration mode">
                  <Presentation size={16} />
                </button>
              )}
              <button className="lg-tb" onClick={() => setView(view === 'circuit' ? 'split' : 'circuit')} aria-pressed={view === 'circuit'} title={view === 'circuit' ? 'Show the simulation' : 'Expand the circuit'} aria-label={view === 'circuit' ? 'Show the simulation' : 'Expand the circuit'}>
                {view === 'circuit' ? <PanelLeftClose size={16} style={{ transform: 'scaleX(-1)' }} /> : <Expand size={16} />}
              </button>
              <button className="lg-tb" onClick={toggleFull} title="Full screen" aria-label="Full screen">{full ? <Minimize size={16} /> : <Maximize size={16} />}</button>
            </div>
            <div className="lg-canvas-box" ref={pane}>
              <MemoCanvas
                view={canvasView}
                onPan={onPan}
                circuit={circuit}
                onChange={change}
                display={sim.display}
                pulses={sim.pulses}
                waveKey={sim.waveKey}
                front={sim.front}
                levels={sim.levels}
                stepMs={sim.stepMs}
                selected={selected}
                onSelect={setSelected}
                onToggle={toggleInput}
                onDropItem={add}
                onStatus={setStatus}
                letters={letters}
                showValues={showValues}
                hideNames={demo?.hideNames}
                hideValues={demo?.hideValues}
                hideOutputs={hideOutputs}
                highlight={highlight}
                issues={issues}
                reduced={reduced}
                label={`${title ?? challenge?.title ?? 'Circuit'} editor`}
              />
              {circuit.nodes.length === 0 && (
                <p className="lg-empty-hint">
                  <b>Start here</b>
                  Drag parts from the left onto this space, or click them to add.
                  <br />
                  Then drag from a dot on one part to a dot on another to connect them.
                </p>
              )}
              <span className="lg-status" role="status" aria-live="polite" hidden={!status}>{status}</span>
              {sim.held && <div className="lg-wave" aria-live="polite">Paused before the output. Predict, then reveal.</div>}
            </div>
          </section>
        ) : (
          <span />
        )}
        {view === 'split' ? (
          <div
            className="lg-divider"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize the circuit and the simulation"
            aria-valuenow={Math.round(split * 100)}
            aria-valuemin={30}
            aria-valuemax={75}
            tabIndex={0}
            onPointerDown={dragSplit}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') setSplit((s) => Math.max(0.3, s - 0.05));
              if (e.key === 'ArrowRight') setSplit((s) => Math.min(0.75, s + 0.05));
            }}
          />
        ) : (
          <span />
        )}
        <div className="lg-simwrap" hidden={view === 'circuit'}>
          {view !== 'circuit' && (
            <SimulationPanel
              store={world.store}
              outputs={outputs}
              uses={uses}
              letters={letters}
              outLetter={challenge ? 'Q' : undefined}
              hideOutputs={hideOutputs}
              reduced={reduced}
              muted={sounds.muted}
              onMute={sounds.toggle}
              expanded={view === 'scene'}
              onExpand={() => setView(view === 'scene' ? 'split' : 'scene')}
              overlay={drawerPanel}
            />
          )}
        </div>
      </div>
      {celebrate && (
        <div className="lg-celebrate" aria-hidden="true">
          {[...Array(18).keys()].map((i) => <i key={i} style={{ ['--i' as string]: i }} />)}
        </div>
      )}
    </div>
  );
}

/** Expression under the circuit. Selecting part of it highlights the gates. */
export function ExpressionStrip({ circuit, letters, challenge, onHighlight, notation = 'words' }: { circuit: Circuit; letters: Record<string, string>; challenge: Challenge | null; onHighlight: (s: Set<string> | undefined) => void; notation?: 'words' | 'math' }) {
  const outs = outputsOf(circuit);
  if (!outs.length) return <p className="lg-expr muted">Add an output to see its Boolean expression.</p>;
  return (
    <div className="lg-expr">
      {outs.map((o) => {
        const ast = circuitExpression(challenge, circuit, o.id);
        if (!ast) return <p key={o.id}>{o.label ?? COMPONENTS[o.type].label} = <em>not connected</em></p>;
        const f = format(ast, notation);
        const pick = (from: number, to: number) => {
          const s = spanAt(f.spans, from, to);
          onHighlight(s ? nodesOf(s.node) : undefined);
        };
        return (
          <p key={o.id}>
            <span className="lg-expr-out">{o.label ?? COMPONENTS[o.type].label} =</span>{' '}
            <span
              className="lg-expr-text"
              tabIndex={0}
              onMouseUp={() => {
                const sel = getSelection();
                if (!sel || sel.isCollapsed) return;
                const a = Math.min(sel.anchorOffset, sel.focusOffset);
                const b = Math.max(sel.anchorOffset, sel.focusOffset);
                pick(a, b);
              }}
            >
              {segments(f.text).map((seg, i) => (
                <span key={i} className="lg-expr-seg" onMouseEnter={() => pick(seg.start, seg.start + 1)} onMouseLeave={() => onHighlight(undefined)} onClick={() => pick(seg.start, seg.start + 1)}>
                  {seg.text}
                </span>
              ))}
            </span>
            <small className="lg-expr-key">{Object.entries(letters).map(([v, l]) => `${l} = ${v}`).join(' · ')}</small>
          </p>
        );
      })}
    </div>
  );
}

/** Splits text at token boundaries so each piece can be hovered. */
function segments(text: string) {
  const out: { start: number; text: string }[] = [];
  const re = /\s+|[()·+¬⊕]|[^\s()·+¬⊕]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push({ start: m.index, text: m[0] });
  return out;
}

export function nodesOf(a: Ast): Set<string> {
  const s = new Set<string>();
  const walk = (n: Ast) => {
    if (n.ref) s.add(n.ref);
    if (n.kind === 'not') walk(n.arg);
    if (n.kind === 'bin') {
      walk(n.left);
      walk(n.right);
    }
  };
  walk(a);
  return s;
}

export { startCircuit, outputDef, varDefs };
