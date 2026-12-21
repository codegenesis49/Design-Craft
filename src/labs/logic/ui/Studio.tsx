// The LogicCraft simulation studio: toolbar, searchable library, a circuit
// view and an animated environment side by side (resizable), and a sidebar
// with the challenge, properties, values, expression, truth table, tests and
// hints. Used for free building, every challenge, saved projects, teacher
// demonstrations and assignments.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Columns2, Copy, Eye, EyeOff, Maximize, Minimize, Pause, PanelLeft, Play, Presentation, Redo2, RotateCcw, RotateCw, Save,
  Sigma, StepForward, Trash2, Undo2, Volume2, VolumeX, ZoomIn, ZoomOut,
} from 'lucide-react';
import type { GraphNode } from '../../core/sim';
import type { FeedbackPolicy, MarkResult, Mode } from '../../core/activity';
import { visibleFeedback } from '../../core/activity';
import { usePrefs } from '../../shell';
import { sensorByType } from '../../core/devices';
import { COMPONENTS, outputsOf, varOf, type Circuit } from '../model';
import { validate } from '../analyse';
import { ENVIRONMENTS, type EnvId } from '../environments';
import {
  challengeActivity, letters as lettersOf, markChallenge, outputDef, palette, rowKey, startCircuit, varDefs, type Challenge, type ChallengeResult, type ChallengeWork,
} from '../challenges';
import { useHistory } from '../history';
import { format, spanAt, type Ast } from '../expr';
import { circuitExpression } from '../challenges';
import { usePropagation, type Speed } from '../propagation';
import { size, snap } from '../routing';
import { Canvas, uid, type LibraryItem, type Selection } from './Canvas';
import { Library } from './Library';
import { Scene } from './scenes';
import { useWorld } from './worlds';
import { Sidebar, type Tab } from './Sidebar';
import { DemoBar, type DemoState } from './Demo';
import { useSounds } from './sound';

export type StudioWork = ChallengeWork & { name?: string; env?: EnvId };

const ALL_ITEMS = (): LibraryItem[] => Object.values(COMPONENTS).map((t) => ({ type: t.type }));

type View = 'split' | 'circuit' | 'scene';

export function Studio({
  challenge,
  work,
  onWork,
  mode = 'guided',
  feedback,
  onCheck,
  onSaveProject,
  title,
  teacher = false,
  initialTab,
}: {
  challenge?: Challenge | null;
  work: StudioWork;
  onWork: (w: StudioWork) => void;
  mode?: Mode;
  feedback?: FeedbackPolicy;
  onCheck?: (r: ChallengeResult) => void;
  onSaveProject?: (w: StudioWork) => void;
  title?: string;
  teacher?: boolean;
  initialTab?: Tab;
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
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<Speed>('normal');
  const [showValues, setShowValues] = useState(true);
  const [showExpr, setShowExpr] = useState(false);
  const [view, setView] = useState<View>('split');
  const [split, setSplit] = useState(0.55);
  // Zoom: null fits the working area (the left 640 units, where new parts go) to the pane.
  const [zoomSet, setZoom] = useState<number | null>(null);
  const [fit, setFit] = useState(0.8);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setFit(Math.max(0.75, Math.min(1.2, (el.clientWidth - 4) / 640))));
    ro.observe(el);
    return () => ro.disconnect();
  });
  const zoom = zoomSet ?? fit;
  const [tab, setTab] = useState<Tab>(initialTab ?? (challenge ? 'challenge' : 'values'));
  const [result, setResult] = useState<ChallengeResult | null>(null);
  const [highlight, setHighlight] = useState<Set<string> | undefined>();
  const [full, setFull] = useState(false);
  const [demo, setDemo] = useState<DemoState | null>(mode === 'demonstration' && teacher ? { hideOutputs: false, hideNames: false, hideValues: false, hold: false, large: true } : null);
  const root = useRef<HTMLDivElement>(null);
  const centre = useRef<HTMLDivElement>(null);
  const sounds = useSounds();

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

  // Outputs read from the previous display, so the world reacts to what is shown.
  const [shownOutputs, setShownOutputs] = useState<Record<string, boolean>>({});
  const world = useWorld(env, shownOutputs, paused, reduced);

  const holdBefore = useMemo(() => (demo?.hold ? new Set(Object.values(outputNodes)) : undefined), [demo?.hold, outputNodes]);
  const sim = usePropagation(circuit, world.values, { paused, speed, reduced, holdBefore });

  const outputs: Record<string, boolean | undefined> = {};
  for (const o of envDef.outputs) outputs[o.id] = outputNodes[o.id] ? !!sim.display.inputs[`${outputNodes[o.id]}.in`] : undefined;
  const outKey = JSON.stringify(outputs);
  useEffect(() => {
    setShownOutputs(JSON.parse(outKey));
  }, [outKey]);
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

  const items: LibraryItem[] = useMemo(() => {
    if (challenge) {
      const base = palette(challenge);
      return [...base, ...['nand', 'nor', 'xor', 'xnor'].map((type) => ({ type }))];
    }
    const envItems = envDef.vars.map((v) => ({ type: v.sensor, var: v.id, label: v.label }));
    const envOuts = envDef.outputs.map((o) => ({ type: o.type, label: o.label }));
    const taken = new Set([...envItems.map((i) => i.type), ...envOuts.map((o) => o.type)]);
    return [...envItems, ...envOuts, ...ALL_ITEMS().filter((i) => !taken.has(i.type) || COMPONENTS[i.type].kind === 'gate')];
  }, [challenge, envDef]);

  const change = useCallback((c: Circuit, group?: string) => history.set(c, group), [history]);

  const add = (item: LibraryItem, at?: { x: number; y: number }) => {
    const t = COMPONENTS[item.type];
    if (!t) return;
    const { w, h } = size(item.type);
    const col = t.kind === 'gate' ? 0.21 : t.kind === 'output' ? 0.4 : 0.02;
    const same = circuit.nodes.filter((n) => COMPONENTS[n.type]?.kind === t.kind).length;
    const base: GraphNode = { id: uid(item.type.slice(0, 2)), type: item.type, x: 0, y: 0, label: item.label };
    const pos = at ? { x: at.x - w / 2, y: at.y - h / 2 } : { x: 1200 * col + (t.kind === 'gate' ? (same % 2) * 110 : 0), y: 40 + ((same * 90) % 540) };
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
    const next = value ?? !n.props?.on;
    change({ ...circuit, nodes: circuit.nodes.map((m) => (m.id === n.id ? { ...m, props: { ...m.props, on: next } } : m)) }, `toggle:${n.id}`);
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
    setTab('tests');
    onCheck?.(r);
    sounds.play(r.score === r.max ? 'win' : 'off');
  };

  const useHint = () => onWork({ ...workRef.current, hintsUsed: (workRef.current.hintsUsed ?? 0) + 1 });

  const resetSim = () => {
    world.reset();
    sim.finish();
    setPaused(false);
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
      } else if (selected?.kind === 'node' && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const d = e.shiftKey ? 50 : 10;
        const [dx, dy] = ({ ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] } as Record<string, number[]>)[e.key] ?? [0, 0];
        const n = circuit.nodes.find((x) => x.id === selected.id);
        if (n) change({ ...circuit, nodes: circuit.nodes.map((m) => (m.id === n.id ? { ...m, ...snap(m, m.x + dx, m.y + dy) } : m)) }, `move:${n.id}`);
      } else if (e.key === ' ' && (document.activeElement as HTMLElement)?.classList.contains('lg-canvas')) {
        e.preventDefault();
        setPaused((p) => !p);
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

  // Resizable split between the two views.
  const dragSplit = (e: React.PointerEvent) => {
    const box = centre.current?.getBoundingClientRect();
    if (!box) return;
    const vertical = box.width < 900;
    const move = (ev: PointerEvent) => {
      const r = vertical ? (ev.clientY - box.top) / box.height : (ev.clientX - box.left) / box.width;
      setSplit(Math.max(0.2, Math.min(0.8, r)));
    };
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

  return (
    <div ref={root} className={`lg-studio${demo?.large ? ' large' : ''}${full ? ' full' : ''}`}>
      <div className="lg-toolbar" role="toolbar" aria-label="Studio tools">
        <input
          className="lg-name-input"
          aria-label="Project name"
          value={work.name ?? title ?? challenge?.title ?? 'Untitled circuit'}
          onChange={(e) => onWork({ ...workRef.current, name: e.target.value })}
        />
        {onSaveProject && (
          <button className="lg-tb keep" onClick={() => { onSaveProject(workRef.current); setStatus('Saved to My Projects.'); }} title="Save to My Projects">
            <Save size={16} /> <span>Save</span>
          </button>
        )}
        <span className="lg-tb-sep" />
        <button className="lg-tb" onClick={history.undo} disabled={!history.canUndo} title="Undo (Ctrl+Z)" aria-label="Undo"><Undo2 size={16} /></button>
        <button className="lg-tb" onClick={history.redo} disabled={!history.canRedo} title="Redo (Ctrl+Y)" aria-label="Redo"><Redo2 size={16} /></button>
        <button className="lg-tb" onClick={removeSelected} disabled={!selected} title="Delete (Delete key)" aria-label="Delete"><Trash2 size={16} /></button>
        <button className="lg-tb" onClick={duplicate} disabled={selected?.kind !== 'node'} title="Duplicate (Ctrl+D)" aria-label="Duplicate"><Copy size={16} /></button>
        <button className="lg-tb" onClick={() => rotate(90)} disabled={selected?.kind !== 'node'} title="Rotate (R)" aria-label="Rotate"><RotateCw size={16} /></button>
        <span className="lg-tb-sep" />
        <button className={`lg-tb keep${paused ? '' : ' on'}`} onClick={() => setPaused(false)} aria-pressed={!paused} title="Play"><Play size={16} /> <span>Play</span></button>
        <button className={`lg-tb keep${paused ? ' on' : ''}`} onClick={() => setPaused(true)} aria-pressed={paused} title="Pause"><Pause size={16} /> <span>Pause</span></button>
        <button className="lg-tb" onClick={resetSim} title="Reset the simulation"><RotateCcw size={16} /> <span>Reset</span></button>
        <button className="lg-tb" onClick={sim.step} disabled={!sim.busy} title="Step the signal forward one gate"><StepForward size={16} /> <span>Step</span></button>
        <label className="lg-speed">
          <span className="sr-only">Signal speed</span>
          <select value={speed} onChange={(e) => setSpeed(e.target.value as Speed)} aria-label="Signal speed">
            <option value="slow">Slow signals</option>
            <option value="normal">Normal signals</option>
            <option value="fast">Fast signals</option>
          </select>
        </label>
        <span className="lg-tb-sep" />
        <button className={`lg-tb${showValues ? ' on' : ''}`} onClick={() => setShowValues((v) => !v)} aria-pressed={showValues} title="Show values on wires">
          {showValues ? <Eye size={16} /> : <EyeOff size={16} />} <span>Values</span>
        </button>
        <button className={`lg-tb${showExpr ? ' on' : ''}`} onClick={() => setShowExpr((v) => !v)} aria-pressed={showExpr} title="Show Boolean expression">
          <Sigma size={16} /> <span>Expression</span>
        </button>
        <span className="lg-tb-sep" />
        <div className="lg-zoom" role="group" aria-label="Zoom">
          <button onClick={() => setZoom(Math.max(0.4, +(zoom - 0.15).toFixed(2)))} aria-label="Zoom out" title="Zoom out"><ZoomOut size={15} /></button>
          <button onClick={() => setZoom(null)} title="Fit to the view">{zoomSet === null ? 'Fit' : `${Math.round(zoom * 100)}%`}</button>
          <button onClick={() => setZoom(Math.min(1.6, +(zoom + 0.15).toFixed(2)))} aria-label="Zoom in" title="Zoom in"><ZoomIn size={15} /></button>
        </div>
        <div className="lg-seg" role="group" aria-label="Layout">
          <button className={view === 'circuit' ? 'on' : ''} aria-pressed={view === 'circuit'} onClick={() => setView('circuit')} title="Circuit only"><PanelLeft size={15} /></button>
          <button className={view === 'split' ? 'on' : ''} aria-pressed={view === 'split'} onClick={() => setView('split')} title="Side by side"><Columns2 size={15} /></button>
          <button className={view === 'scene' ? 'on' : ''} aria-pressed={view === 'scene'} onClick={() => setView('scene')} title="Hide the circuit"><PanelLeft size={15} style={{ transform: 'scaleX(-1)' }} /></button>
        </div>
        <button className="lg-tb" onClick={sounds.toggle} aria-pressed={!sounds.muted} title={sounds.muted ? 'Sound effects off' : 'Sound effects on'} aria-label="Sound effects">
          {sounds.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>
        {teacher && (
          <button className={`lg-tb${demo ? ' on' : ''}`} aria-pressed={!!demo} onClick={() => setDemo(demo ? null : { hideOutputs: false, hideNames: false, hideValues: false, hold: false, large: true })} title="Teacher demonstration mode">
            <Presentation size={16} /> <span>Demo</span>
          </button>
        )}
        <button className="lg-tb" onClick={toggleFull} title="Full screen" aria-label="Full screen">{full ? <Minimize size={16} /> : <Maximize size={16} />}</button>
      </div>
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
      <div className="lg-body">
        {view !== 'scene' && <Library items={items} objects={world.actions} onAdd={(i) => add(i)} meanings={meanings} />}
        <div ref={centre} className={`lg-centre view-${view}`} style={{ ['--split' as string]: `${split * 100}%` }}>
          {view !== 'scene' && (
            <section className="lg-pane circuit" aria-label="Circuit view">
              <span className="lg-status" role="status" aria-live="polite" hidden={!status}>{status}</span>
              <div className="lg-canvas-scroll" ref={scroller}>
              <Canvas
                zoom={zoom}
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
                label={`${title ?? challenge?.title ?? 'Circuit'} circuit view`}
              />
              </div>
              {showExpr && <ExpressionStrip circuit={circuit} letters={letters} challenge={challenge ?? null} onHighlight={setHighlight} />}
              {sim.busy && <div className="lg-wave" aria-live="polite">{sim.held ? 'Paused before the output. Predict, then reveal.' : paused ? 'Signal paused. Press Step to move it one gate.' : 'Signal travelling…'}</div>}
            </section>
          )}
          {view === 'split' && <div className="lg-divider" role="separator" aria-orientation="vertical" aria-label="Resize views" tabIndex={0} onPointerDown={dragSplit} onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setSplit((s) => Math.max(0.2, s - 0.05));
            if (e.key === 'ArrowRight') setSplit((s) => Math.min(0.8, s + 0.05));
          }} />}
          {view !== 'circuit' && (
            <section className="lg-pane scene" aria-label="Simulation view">
              <div className="lg-scene-head">
                <strong>{envDef.title}</strong>
                {paused && <span className="lg-chip">Paused</span>}
              </div>
              <div className="lg-scene">
                <Scene world={world} outputs={outputs} hideOutputs={hideOutputs} reduced={reduced} />
              </div>
              <ul className="lg-readings" aria-label="Sensor readings">
                {envDef.vars.map((v) => {
                  const raw = world.values[v.id];
                  const unit = sensorByType.get(v.sensor)?.reading?.unit;
                  const on = !!world.conditions[v.id];
                  return (
                    <li key={v.id} className={on ? 'on' : ''}>
                      {v.label}
                      {typeof raw === 'number' && unit ? <small> {Math.round(raw)}{unit.startsWith('%') ? unit : ` ${unit}`}</small> : null}
                      <b>{on ? 1 : 0}</b>
                    </li>
                  );
                })}
              </ul>
              <div className="lg-scene-controls">
                {world.actions.map((a) => (
                  <button key={a.id} className={`lg-ctl${a.pressed ? ' on' : ''}`} aria-pressed={a.pressed} onClick={a.run} disabled={a.disabled}>
                    {a.label}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
        <Sidebar
          tab={tab}
          setTab={setTab}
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
      </div>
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
              onMouseLeave={() => undefined}
            >
              {segments(f.text, f.spans).map((seg, i) => (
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
function segments(text: string, _spans: { start: number; end: number }[]) {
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
