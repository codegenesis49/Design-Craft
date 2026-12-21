// LogicCraft circuit editor: an original drag-and-drop editor in the style
// of a desktop logic simulator. Wires and ports light up from the settled
// engine values, so the colours always show the real logic state.
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import {
  Bell,
  DoorOpen,
  Fan,
  Footprints,
  KeyRound,
  Lightbulb,
  Moon,
  Radar,
  Shield,
  CloudRain,
  Thermometer,
  ToggleLeft,
  Trash2,
  Wind,
  AppWindow,
  type LucideIcon,
} from 'lucide-react';
import { COMPONENTS, ENRICHMENT, evaluate, type Circuit } from './model';
import type { PaletteItem } from './scenarios';
import type { GraphNode, Wire } from '../core/sim';
import { usePrefs } from '../shell';

const ICONS: Record<string, LucideIcon> = {
  switch: ToggleLeft,
  ldr: Moon,
  pir: Footprints,
  proximity: Radar,
  thermo: Thermometer,
  window: AppWindow,
  rain: CloudRain,
  armed: Shield,
  lamp: Lightbulb,
  buzzer: Bell,
  motor: Fan,
  door: DoorOpen,
  vent: Wind,
};

const W = 1000;
const H = 560;

export function size(type: string) {
  const k = COMPONENTS[type]?.kind;
  if (k === 'gate') return { w: 76, h: 54 };
  if (k === 'output') return { w: 104, h: 60 };
  return { w: 150, h: 50 };
}

export function portPos(n: GraphNode, port: string, dir: 'in' | 'out') {
  const t = COMPONENTS[n.type];
  const { w, h } = size(n.type);
  if (dir === 'out') return { x: n.x + w, y: n.y + h / 2 };
  const i = t.inputs.indexOf(port);
  return { x: n.x, y: n.y + (h * (i + 1)) / (t.inputs.length + 1) };
}

const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  const dx = Math.max(36, Math.abs(b.x - a.x) / 2);
  return `M${a.x},${a.y} C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`;
};

function GateShape({ type, on }: { type: string; on: boolean }) {
  const cls = `lc-gate-body${on ? ' on' : ''}`;
  if (type === 'and') return <path className={cls} d="M10,4 H40 A23,23 0 0 1 40,50 H10 Z" />;
  if (type === 'or' || type === 'xor')
    return (
      <>
        {type === 'xor' && <path className="lc-gate-line" d="M4,4 Q16,27 4,50" />}
        <path className={cls} d="M10,4 Q22,27 10,50 Q44,50 64,27 Q44,4 10,4 Z" />
      </>
    );
  return (
    <>
      <path className={cls} d="M12,6 L56,27 L12,48 Z" />
      <circle className={cls} cx="61" cy="27" r="5" />
    </>
  );
}

let counter = 0;
const uid = (p: string) => `${p}${Date.now().toString(36)}${(counter++).toString(36)}`;

export function LogicEditor({
  circuit,
  onChange,
  palette,
  env,
  onToggle,
  label = 'Circuit canvas',
}: {
  circuit: Circuit;
  onChange: (c: Circuit) => void;
  palette: PaletteItem[];
  /** Scenario values. When absent, switches and sensors toggle themselves. */
  env?: Record<string, boolean>;
  onToggle?: (variable: string) => void;
  label?: string;
}) {
  const { reduced } = usePrefs();
  const svg = useRef<SVGSVGElement>(null);
  const [selected, setSelected] = useState<{ kind: 'node' | 'wire'; id: string } | null>(null);
  const [pending, setPending] = useState<{ node: string; x: number; y: number } | null>(null);
  const drag = useRef<{ id: string; dx: number; dy: number; moved: boolean; sx: number; sy: number } | null>(null);
  const [status, setStatus] = useState('');

  const values = useMemo(() => {
    const vars: Record<string, boolean> = { ...(env ?? {}) };
    for (const n of circuit.nodes) {
      const t = COMPONENTS[n.type];
      if (t?.inputs.length === 0 && t.outputs.length) {
        const v = String(n.props?.var ?? (n.type === 'switch' ? n.id : t.senses));
        if (!(v in vars)) vars[v] = !!n.props?.on;
      }
    }
    return evaluate(circuit, vars);
  }, [circuit, env]);

  const point = (e: { clientX: number; clientY: number }) => {
    const m = svg.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };

  const add = (item: PaletteItem, at?: { x: number; y: number }) => {
    const t = COMPONENTS[item.type];
    const { w, h } = size(item.type);
    const col = t.kind === 'gate' ? 0.45 : t.kind === 'output' ? 0.8 : 0.1;
    const same = circuit.nodes.filter((n) => COMPONENTS[n.type]?.kind === t.kind).length;
    const pos = at
      ? { x: at.x - w / 2, y: at.y - h / 2 }
      : { x: W * col, y: 40 + ((same * 90) % (H - 100)) };
    const node: GraphNode = {
      id: uid(item.type.slice(0, 2)),
      type: item.type,
      x: Math.round(Math.max(0, Math.min(W - w, pos.x)) / 10) * 10,
      y: Math.round(Math.max(0, Math.min(H - h, pos.y)) / 10) * 10,
      label: item.label,
      props: item.var ? { var: item.var } : undefined,
    };
    onChange({ ...circuit, nodes: [...circuit.nodes, node] });
    setSelected({ kind: 'node', id: node.id });
    setStatus(`${item.label ?? t.label} added.`);
  };

  const remove = () => {
    if (!selected) return;
    if (selected.kind === 'wire') onChange({ ...circuit, wires: circuit.wires.filter((w) => w.id !== selected.id) });
    else
      onChange({
        nodes: circuit.nodes.filter((n) => n.id !== selected.id),
        wires: circuit.wires.filter((w) => w.from.node !== selected.id && w.to.node !== selected.id),
      });
    setSelected(null);
    setStatus('Deleted.');
  };

  const connect = (from: string, to: string, port: string) => {
    if (from === to) return;
    const wire: Wire = { id: uid('w'), from: { node: from, port: 'out' }, to: { node: to, port } };
    onChange({
      ...circuit,
      wires: [...circuit.wires.filter((w) => !(w.to.node === to && w.to.port === port)), wire],
    });
    setStatus('Wire connected.');
  };

  const toggle = (n: GraphNode) => {
    const t = COMPONENTS[n.type];
    if (t.inputs.length || !t.outputs.length) return;
    const v = String(n.props?.var ?? (n.type === 'switch' ? n.id : t.senses));
    if (env && v in env) return onToggle?.(v);
    onChange({
      ...circuit,
      nodes: circuit.nodes.map((m) => (m.id === n.id ? { ...m, props: { ...m.props, on: !m.props?.on } } : m)),
    });
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!svg.current?.contains(document.activeElement)) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
        e.preventDefault();
        remove();
      }
      if (e.key === 'Escape') setPending(null);
      if (selected?.kind === 'node' && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const d = e.shiftKey ? 50 : 10;
        const [dx, dy] = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key] ?? [0, 0];
        onChange({
          ...circuit,
          nodes: circuit.nodes.map((n) => (n.id === selected.id ? { ...n, x: n.x + dx, y: n.y + dy } : n)),
        });
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  const onNodeDown = (e: RPointerEvent, n: GraphNode) => {
    if ((e.target as Element).closest('[data-port]')) return;
    e.stopPropagation();
    const p = point(e);
    drag.current = { id: n.id, dx: p.x - n.x, dy: p.y - n.y, moved: false, sx: p.x, sy: p.y };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setSelected({ kind: 'node', id: n.id });
  };
  const onMove = (e: RPointerEvent) => {
    const p = point(e);
    if (pending) setPending({ ...pending, x: p.x, y: p.y });
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) < 4) return;
    d.moved = true;
    onChange({
      ...circuit,
      nodes: circuit.nodes.map((n) =>
        n.id === d.id
          ? {
              ...n,
              x: Math.round(Math.max(0, Math.min(W - size(n.type).w, p.x - d.dx)) / 10) * 10,
              y: Math.round(Math.max(0, Math.min(H - size(n.type).h, p.y - d.dy)) / 10) * 10,
            }
          : n,
      ),
    });
  };
  const onUp = (e: RPointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) {
      const n = circuit.nodes.find((m) => m.id === d.id);
      if (n) toggle(n);
    }
    if (pending) {
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-port]');
      const [node, port, dir] = (el?.getAttribute('data-port') ?? '').split(':');
      if (dir === 'in') {
        connect(pending.node, node, port);
        setPending(null);
      } else if (!el) {
        // Released on empty canvas after a real drag: cancel.
        const start = circuit.nodes.find((n) => n.id === pending.node);
        const s = start && portPos(start, 'out', 'out');
        if (s && Math.hypot(s.x - pending.x, s.y - pending.y) > 12) setPending(null);
      }
    }
  };

  const byId = new Map(circuit.nodes.map((n) => [n.id, n]));
  const pendingStart = pending && byId.get(pending.node);

  return (
    <div className="lc-editor">
      <aside className="lc-toolbox" aria-label="Toolbox">
        {(['input', 'sensor', 'gate', 'output'] as const).map((kind) => {
          const items = palette.filter((p) => COMPONENTS[p.type].kind === kind);
          if (!items.length) return null;
          return (
            <section key={kind}>
              <h3>{{ input: 'Inputs', sensor: 'Sensors', gate: 'Logic gates', output: 'Outputs' }[kind]}</h3>
              {items.map((item) => {
                const t = COMPONENTS[item.type];
                const Icon = ICONS[item.type];
                return (
                  <button
                    key={item.type + (item.var ?? '')}
                    className="lc-tool"
                    draggable
                    title={t.description}
                    onDragStart={(e) => e.dataTransfer.setData('text/x-logic', JSON.stringify(item))}
                    onClick={() => add(item)}
                  >
                    <span className="lc-tool-icon" aria-hidden="true">
                      {kind === 'gate' ? (
                        <svg viewBox="0 0 70 54" width="34" height="26">
                          <GateShape type={item.type} on={false} />
                        </svg>
                      ) : (
                        Icon && <Icon size={18} />
                      )}
                    </span>
                    <span>
                      {item.label ?? t.label}
                      {ENRICHMENT.has(item.type) && <small className="lc-enrich">Beyond GCSE</small>}
                    </span>
                  </button>
                );
              })}
            </section>
          );
        })}
        <p className="lc-help">
          Drag or click to add. Drag from a right-hand dot to a left-hand dot to wire. Click a switch to toggle it.
        </p>
      </aside>
      <div className="lc-canvas-wrap">
        <div className="lc-canvas-tools">
          <button className="lab-btn ghost sm" disabled={!selected} onClick={remove}>
            <Trash2 size={14} /> Delete
          </button>
          <button
            className="lab-btn ghost sm"
            disabled={!circuit.nodes.length}
            onClick={() => {
              onChange({ nodes: [], wires: [] });
              setSelected(null);
            }}
          >
            Clear
          </button>
          {pending && <span className="lc-pending">Choose an input dot to finish the wire (Esc cancels)</span>}
          <span className="lc-status" role="status" aria-live="polite">
            {status}
          </span>
        </div>
        <svg
          ref={svg}
          className={`lc-canvas${reduced ? ' still' : ''}`}
          viewBox={`0 0 ${W} ${H}`}
          role="application"
          aria-label={label}
          tabIndex={0}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerDown={() => {
            setSelected(null);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const raw = e.dataTransfer.getData('text/x-logic');
            if (raw) add(JSON.parse(raw), point(e));
          }}
        >
          <defs>
            <pattern id="lc-grid" width="20" height="20" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r="1" className="lc-dot" />
            </pattern>
            <filter id="lc-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <rect width={W} height={H} fill="url(#lc-grid)" />
          {circuit.nodes.length === 0 && (
            <text x={W / 2} y={H / 2} textAnchor="middle" className="lc-empty">
              Add components from the toolbox to start building
            </text>
          )}
          {circuit.wires.map((w) => {
            const a = byId.get(w.from.node);
            const b = byId.get(w.to.node);
            if (!a || !b) return null;
            const on = !!values.wires[w.id];
            const d = curve(portPos(a, 'out', 'out'), portPos(b, w.to.port, 'in'));
            return (
              <g
                key={w.id}
                className={`lc-wire${on ? ' on' : ''}${selected?.id === w.id ? ' selected' : ''}`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setSelected({ kind: 'wire', id: w.id });
                }}
              >
                <path d={d} className="lc-wire-hit" />
                <path d={d} className="lc-wire-line" filter={on ? 'url(#lc-glow)' : undefined} />
                {on && <path d={d} className="lc-wire-flow" />}
              </g>
            );
          })}
          {pendingStart && (
            <path className="lc-wire pending lc-wire-line" d={curve(portPos(pendingStart, 'out', 'out'), pending)} />
          )}
          {circuit.nodes.map((n) => {
            const t = COMPONENTS[n.type];
            if (!t) return null;
            const { w, h } = size(n.type);
            const outOn = !!values.ports[`${n.id}.out`];
            const inOn = !!values.inputs[`${n.id}.in`];
            const lit = t.kind === 'output' ? inOn : outOn;
            const Icon = ICONS[n.type];
            const name = n.label ?? t.label;
            return (
              <g
                key={n.id}
                transform={`translate(${n.x},${n.y})`}
                className={`lc-node ${t.kind}${lit ? ' lit' : ''}${selected?.id === n.id ? ' selected' : ''}`}
                onPointerDown={(e) => onNodeDown(e, n)}
                tabIndex={0}
                role="button"
                aria-label={`${name}, ${t.kind === 'output' ? (lit ? 'on' : 'off') : `output ${outOn ? 1 : 0}`}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggle(n);
                  }
                }}
                onFocus={() => setSelected({ kind: 'node', id: n.id })}
              >
                {t.kind === 'gate' ? (
                  <>
                    <rect width={w} height={h} className="lc-hit" />
                    <g transform="translate(4,0)">
                      <GateShape type={n.type} on={outOn} />
                    </g>
                    <text x={w / 2 - 4} y={h / 2 + 4} textAnchor="middle" className="lc-gate-text">
                      {n.type.toUpperCase()}
                    </text>
                  </>
                ) : (
                  <>
                    <rect width={w} height={h} rx={10} className="lc-card" />
                    {t.kind === 'output' && lit && <circle cx={22} cy={h / 2} r={18} className="lc-halo" />}
                    {Icon && <Icon x={10} y={h / 2 - 12} width={24} height={24} className="lc-icon" />}
                    <text x={42} y={h / 2 - 3} className="lc-name">
                      {name.length > 17 ? name.slice(0, 16) + '…' : name}
                    </text>
                    <text x={42} y={h / 2 + 13} className="lc-value">
                      {t.kind === 'output' ? (lit ? 'ON' : 'OFF') : outOn ? '1' : '0'}
                    </text>
                  </>
                )}
                {t.inputs.map((p) => {
                  const pos = portPos({ ...n, x: 0, y: 0 }, p, 'in');
                  const on = !!values.inputs[`${n.id}.${p}`];
                  return (
                    <circle
                      key={p}
                      data-port={`${n.id}:${p}:in`}
                      cx={pos.x}
                      cy={pos.y}
                      r={7}
                      className={`lc-port${on ? ' on' : ''}`}
                      tabIndex={0}
                      role="button"
                      aria-label={`${name} input ${p}`}
                      onPointerUp={(e) => {
                        if (pending) {
                          e.stopPropagation();
                          connect(pending.node, n.id, p);
                          setPending(null);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && pending) {
                          connect(pending.node, n.id, p);
                          setPending(null);
                        }
                      }}
                    />
                  );
                })}
                {t.outputs.map((p) => {
                  const pos = portPos({ ...n, x: 0, y: 0 }, p, 'out');
                  return (
                    <circle
                      key={p}
                      data-port={`${n.id}:${p}:out`}
                      cx={pos.x}
                      cy={pos.y}
                      r={7}
                      className={`lc-port out${outOn ? ' on' : ''}`}
                      tabIndex={0}
                      role="button"
                      aria-label={`${name} output`}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const q = point(e);
                        setPending({ node: n.id, x: q.x, y: q.y });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const s = portPos(n, 'out', 'out');
                          setPending({ node: n.id, x: s.x + 40, y: s.y });
                          setStatus('Wire started. Tab to an input dot and press Enter.');
                        }
                      }}
                    />
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export { ICONS };
