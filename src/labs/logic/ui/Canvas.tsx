// The circuit view: a dotted-grid canvas where pupils place components and
// draw wires. Colours come from the displayed signal snapshot, which the
// propagation hook takes from the settled engine values.
import { useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import type { GraphNode } from '../../core/sim';
import { COMPONENTS, varOf, type Circuit } from '../model';
import { canConnect, connect, type Issue } from '../analyse';
import { CANVAS, port, routeAll, size, snap, rotation } from '../routing';
import type { Snapshot } from '../propagation';
import { AssetTile, GateSymbol } from './assets';

export type Selection = { kind: 'node' | 'wire'; id: string } | null;
export type LibraryItem = { type: string; var?: string; label?: string };

let counter = 0;
export const uid = (p: string) => `${p}${Date.now().toString(36)}${(counter++).toString(36)}`;

type Pending = { node: string; port: string; dir: 'in' | 'out'; x: number; y: number };

/**
 * A connection point: a small square pin at the end of a lead. It is
 * deliberately not a circle, so it can never be mistaken for the inversion
 * bubble on NOT, NAND, NOR and XNOR gates. The larger invisible circle is
 * the area that can be clicked or touched.
 */
function Pin() {
  return (
    <>
      <circle r={12} className="lg-port-hit" />
      <rect x={-4.5} y={-4.5} width={9} height={9} rx={1.5} className="lg-pin" />
    </>
  );
}

export function Canvas({
  circuit,
  onChange,
  display,
  pulses,
  waveKey,
  front,
  levels,
  stepMs,
  selected,
  onSelect,
  onToggle,
  onDropItem,
  onStatus,
  letters = {},
  showValues,
  hideNames = false,
  hideValues = false,
  hideOutputs = false,
  highlight,
  issues,
  reduced,
  label = 'Circuit view',
  readOnly = false,
  zoom,
  crop = false,
  view,
  onPan,
}: {
  circuit: Circuit;
  onChange: (c: Circuit, group?: string) => void;
  display: Snapshot;
  pulses: string[];
  waveKey: number;
  front: number;
  levels: Map<string, number>;
  stepMs: number;
  selected: Selection;
  onSelect: (s: Selection) => void;
  onToggle: (n: GraphNode, value?: boolean) => void;
  onDropItem?: (item: LibraryItem, at: { x: number; y: number }) => void;
  onStatus: (s: string) => void;
  letters?: Record<string, string>;
  showValues: boolean;
  hideNames?: boolean;
  hideValues?: boolean;
  hideOutputs?: boolean;
  highlight?: Set<string>;
  issues: Issue[];
  reduced: boolean;
  label?: string;
  readOnly?: boolean;
  /** Fixed scale (1 = 1200×680 px). Left out, the canvas fits its box. */
  zoom?: number;
  /** Show only the area the circuit uses (small read-only views). */
  crop?: boolean;
  /** The visible window in canvas units; the svg then fills its box exactly (no scrollbars). */
  view?: { x: number; y: number; w: number; h: number };
  /** Drag on empty canvas to pan the view (canvas units). */
  onPan?: (dx: number, dy: number) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [hoverPort, setHoverPort] = useState<string | null>(null);
  const drag = useRef<{ id: string; dx: number; dy: number; moved: boolean; sx: number; sy: number; group: string } | null>(null);
  const pan = useRef<{ x: number; y: number } | null>(null);
  const routes = routeAll(circuit);
  const byId = new Map(circuit.nodes.map((n) => [n.id, n]));
  const errorWires = new Set(issues.filter((i) => i.level === 'error').flatMap((i) => i.wires));
  const errorNodes = new Set(issues.filter((i) => i.level === 'error').flatMap((i) => i.nodes));
  const driven = new Set(circuit.wires.map((w) => `${w.to.node}.${w.to.port}`));

  const point = (e: { clientX: number; clientY: number }) => {
    const m = svg.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };

  const finish = (target: { node: string; port: string; dir: 'in' | 'out' }) => {
    if (!pending) return;
    if (target.dir === pending.dir) {
      onStatus(pending.dir === 'out' ? 'Finish the wire on an input dot (left side).' : 'Finish the wire on an output dot (right side).');
      return;
    }
    const from = pending.dir === 'out' ? { node: pending.node, port: pending.port } : { node: target.node, port: target.port };
    const to = pending.dir === 'out' ? { node: target.node, port: target.port } : { node: pending.node, port: pending.port };
    const ok = canConnect(circuit, from, to);
    setPending(null);
    if (!ok.ok) return onStatus(ok.reason);
    onChange(connect(circuit, from, to, uid('w')));
    onStatus('Wire connected.');
  };

  const onNodeDown = (e: RPointerEvent, n: GraphNode) => {
    if ((e.target as Element).closest('[data-port]')) return;
    e.stopPropagation();
    const p = point(e);
    drag.current = { id: n.id, dx: p.x - n.x, dy: p.y - n.y, moved: false, sx: p.x, sy: p.y, group: uid('drag') };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    onSelect({ kind: 'node', id: n.id });
    if (n.type === 'button') onToggle(n, true);
  };
  const onMove = (e: RPointerEvent) => {
    if (pan.current && view && onPan && svg.current) {
      const k = view.w / Math.max(1, svg.current.clientWidth);
      onPan(-(e.clientX - pan.current.x) * k, -(e.clientY - pan.current.y) * k);
      pan.current = { x: e.clientX, y: e.clientY };
      return;
    }
    const p = point(e);
    if (pending) setPending({ ...pending, x: p.x, y: p.y });
    const d = drag.current;
    if (!d || readOnly) return;
    if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) < 4) return;
    d.moved = true;
    onChange(
      { ...circuit, nodes: circuit.nodes.map((n) => (n.id === d.id ? { ...n, ...snap(n, p.x - d.dx, p.y - d.dy) } : n)) },
      d.group,
    );
  };
  const onUp = (e: RPointerEvent) => {
    pan.current = null;
    const d = drag.current;
    drag.current = null;
    if (d) {
      const n = byId.get(d.id);
      if (n?.type === 'button') onToggle(n, false);
      else if (n && !d.moved) {
        const t = COMPONENTS[n.type];
        if (t && t.inputs.length === 0) onToggle(n);
      }
    }
    if (pending) {
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-port]');
      const [node, p, dir] = (el?.getAttribute('data-port') ?? '').split(':');
      if (node && !(node === pending.node && p === pending.port)) finish({ node, port: p, dir: dir as 'in' | 'out' });
      else if (!el) {
        const start = byId.get(pending.node);
        const s = start && port(start, pending.port, pending.dir);
        if (s && Math.hypot(s.x - pending.x, s.y - pending.y) > 14) setPending(null);
      }
    }
  };

  const startWire = (n: GraphNode, p: string, dir: 'in' | 'out', at?: { x: number; y: number }) => {
    if (readOnly) return;
    const s = port(n, p, dir);
    setPending({ node: n.id, port: p, dir, x: at?.x ?? s.x + s.dx * 40, y: at?.y ?? s.y });
    onStatus(dir === 'out' ? 'Wire started. Choose an input dot to finish it (Esc cancels).' : 'Wire started. Choose an output dot to finish it (Esc cancels).');
  };

  const pendingStart = pending && byId.get(pending.node);
  const nameOf = (n: GraphNode) => n.label ?? COMPONENTS[n.type]?.label ?? n.type;

  return (
    <svg
      ref={svg}
      className={`lg-canvas${reduced ? ' still' : ''}${pending ? ' wiring' : ''}`}
      viewBox={view ? `${view.x} ${view.y} ${view.w} ${view.h}` : crop ? cropBox(circuit) : `0 0 ${CANVAS.w} ${CANVAS.h}`}
      width={view ? '100%' : zoom ? CANVAS.w * zoom : undefined}
      height={view ? '100%' : zoom ? CANVAS.h * zoom : undefined}
      preserveAspectRatio={view ? 'xMinYMin meet' : 'xMidYMid meet'}
      role="application"
      aria-label={label}
      tabIndex={0}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerDown={(e) => {
        onSelect(null);
        if (onPan && view && !pending) {
          pan.current = { x: e.clientX, y: e.clientY };
          (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
        }
      }}
      onWheel={
        onPan && view
          ? (e) => {
              const k = view.w / Math.max(1, svg.current?.clientWidth ?? 1);
              onPan((e.shiftKey ? e.deltaY : e.deltaX) * k, (e.shiftKey ? 0 : e.deltaY) * k);
            }
          : undefined
      }
      onKeyDown={(e) => {
        if (e.key === 'Escape') setPending(null);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const raw = e.dataTransfer.getData('text/x-logic');
        if (raw && onDropItem) onDropItem(JSON.parse(raw) as LibraryItem, point(e));
      }}
    >
      <defs>
        <pattern id="lg-grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1.2" className="lg-dot" />
        </pattern>
        <filter id="lg-glow" filterUnits="userSpaceOnUse" x="-2000" y="-2000" width={CANVAS.w + 4000} height={CANVAS.h + 4000}>
          <feGaussianBlur stdDeviation="3.5" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {view ? (
        <rect x={view.x} y={view.y} width={view.w} height={view.h} fill="url(#lg-grid)" />
      ) : (
        <rect width={CANVAS.w} height={CANVAS.h} fill="url(#lg-grid)" />
      )}
      {circuit.wires.map((w) => {
        const r = routes.get(w.id);
        if (!r) return null;
        const on = !!display.wires[w.id];
        const err = errorWires.has(w.id);
        const lit = highlight?.has(w.from.node) && highlight?.has(w.to.node);
        const mid = r.points[Math.floor(r.points.length / 2)];
        const prevPt = r.points[Math.floor(r.points.length / 2) - 1] ?? mid;
        const mx = (mid.x + prevPt.x) / 2;
        const my = (mid.y + prevPt.y) / 2;
        return (
          <g
            key={w.id}
            data-wire={w.id}
            className={`lg-wire${on ? ' on' : ''}${err ? ' error' : ''}${selected?.id === w.id ? ' selected' : ''}${lit ? ' highlight' : ''}`}
            onPointerDown={(e) => {
              e.stopPropagation();
              onSelect({ kind: 'wire', id: w.id });
            }}
          >
            <path d={r.d} className="lg-wire-hit" />
            <path d={r.d} className="lg-wire-line" filter={on && !reduced ? 'url(#lg-glow)' : undefined} />
            {on && !reduced && <path d={r.d} className="lg-wire-flow" />}
            {r.junction && <circle cx={r.junction.x} cy={r.junction.y} r={4.5} className="lg-junction" />}
            {showValues && !hideValues && (
              <g transform={`translate(${mx},${my})`} className="lg-badge">
                <rect x={-9} y={-9} width={18} height={18} rx={5} />
                <text y={4.5} textAnchor="middle">{on ? 1 : 0}</text>
              </g>
            )}
            {pulses.includes(w.id) && (
              <circle key={`${waveKey}-${front}`} r={6.5} className={`lg-pulse${on ? '' : ' zero'}`}>
                <animateMotion dur={`${stepMs}ms`} path={r.d} fill="freeze" />
              </circle>
            )}
          </g>
        );
      })}
      {pendingStart && (() => {
        const s = port(pendingStart, pending!.port, pending!.dir);
        return <path className="lg-wire-pending" d={`M${s.x},${s.y} L${pending!.x},${s.y} L${pending!.x},${pending!.y}`} />;
      })()}
      {circuit.nodes.map((n) => {
        const t = COMPONENTS[n.type];
        if (!t) return null;
        const { w, h } = size(n.type);
        const outOn = !!display.ports[`${n.id}.out`];
        const inOn = !!display.inputs[`${n.id}.in`];
        const lit = t.kind === 'output' ? inOn : outOn;
        const name = nameOf(n);
        const letter = t.inputs.length === 0 ? letters[varOf(n)] : undefined;
        const computing = t.kind === 'gate' && levels.get(n.id) === front && front > 0;
        const rot = rotation(n);
        const hidden = hideOutputs && t.kind === 'output';
        return (
          <g
            key={n.id}
            data-node={n.id}
            data-type={n.type}
            transform={`translate(${n.x},${n.y})`}
            className={`lg-node ${t.kind}${lit && !hidden ? ' lit' : ''}${selected?.id === n.id ? ' selected' : ''}${computing ? ' computing' : ''}${highlight?.has(n.id) ? ' highlight' : ''}${errorNodes.has(n.id) ? ' error' : ''}`}
            onPointerDown={(e) => onNodeDown(e, n)}
            tabIndex={0}
            role="button"
            aria-label={`${name}${letter ? ` (${letter})` : ''}, ${t.kind === 'output' ? (hidden ? 'hidden' : lit ? 'on' : 'off') : `output ${outOn ? 1 : 0}`}`}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && t.inputs.length === 0) {
                e.preventDefault();
                onToggle(n, n.type === 'button' ? !outOn : undefined);
              }
            }}
            onFocus={() => onSelect({ kind: 'node', id: n.id })}
          >
            <g transform={rot ? `rotate(${rot} ${w / 2} ${h / 2})` : undefined}>
              {t.kind === 'gate' ? (
                <>
                  <rect width={w} height={h} className="lg-hit" rx={8} />
                  <GateSymbol type={n.type} on={outOn && !hideValues} />
                </>
              ) : (
                <>
                  <rect width={w} height={h} rx={12} className="lg-card" />
                  {t.kind === 'output' && lit && !hidden && <circle cx={28} cy={h / 2} r={22} className="lg-halo" />}
                  {n.type === 'switch' ? (
                    <ToggleSwitch on={outOn} h={h} />
                  ) : n.type === 'button' ? (
                    <PushButton on={outOn} h={h} />
                  ) : (
                    <foreignObject x={8} y={(h - 36) / 2} width={40} height={36}>
                      <AssetTile type={n.type} size={36} />
                    </foreignObject>
                  )}
                </>
              )}
            </g>
            {t.kind === 'gate' ? (
              !hideNames && (
                <text x={w / 2} y={h + 13} textAnchor="middle" className="lg-gate-text">
                  {n.label ?? n.type.toUpperCase()}
                </text>
              )
            ) : (
              <>
                <text x={52} y={h / 2 - 4} className="lg-name">
                  {letter ? `${letter} · ` : ''}
                  {name.length > (letter ? 16 : 19) ? name.slice(0, letter ? 15 : 18) + '…' : name}
                </text>
                <text x={52} y={h / 2 + 14} className="lg-value">
                  {hidden ? '?' : t.kind === 'output' ? (lit ? 'ON · 1' : 'OFF · 0') : hideValues ? '' : outOn ? '1' : '0'}
                </text>
              </>
            )}
            {t.inputs.map((p) => {
              const pos = port({ ...n, x: 0, y: 0 }, p, 'in');
              const on = !!display.inputs[`${n.id}.${p}`];
              const open = !driven.has(`${n.id}.${p}`);
              const key = `${n.id}:${p}:in`;
              return (
                <g key={p}>
                  {open && t.kind === 'gate' && <line className="lg-open-stub" x1={pos.x} y1={pos.y} x2={pos.x + pos.dx * 14} y2={pos.y + pos.dy * 14} />}
                  <g
                    data-port={key}
                    transform={`translate(${pos.x},${pos.y})`}
                    className={`lg-port${on && !hideValues ? ' on' : ''}${open ? ' open' : ''}${pending && pending.dir === 'out' ? ' target' : ''}${hoverPort === key ? ' hover' : ''}`}
                    tabIndex={0}
                    role="button"
                    aria-label={`${name} input ${p.toUpperCase()}${open ? ', not connected' : ''}`}
                    onPointerEnter={() => setHoverPort(key)}
                    onPointerLeave={() => setHoverPort(null)}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      if (pending) finish({ node: n.id, port: p, dir: 'in' });
                      else startWire(n, p, 'in', point(e));
                    }}
                    onPointerUp={(e) => {
                      if (pending && pending.node !== n.id) {
                        e.stopPropagation();
                        finish({ node: n.id, port: p, dir: 'in' });
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.stopPropagation();
                        if (pending) finish({ node: n.id, port: p, dir: 'in' });
                        else startWire(n, p, 'in');
                      }
                    }}
                  >
                    <Pin />
                  </g>
                </g>
              );
            })}
            {t.outputs.map((p) => {
              const pos = port({ ...n, x: 0, y: 0 }, p, 'out');
              const key = `${n.id}:${p}:out`;
              return (
                <g
                  key={p}
                  data-port={key}
                  transform={`translate(${pos.x},${pos.y})`}
                  className={`lg-port out${outOn && !hideValues ? ' on' : ''}${pending && pending.dir === 'in' ? ' target' : ''}${hoverPort === key ? ' hover' : ''}`}
                  tabIndex={0}
                  role="button"
                  aria-label={`${name} output`}
                  onPointerEnter={() => setHoverPort(key)}
                  onPointerLeave={() => setHoverPort(null)}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (pending) finish({ node: n.id, port: p, dir: 'out' });
                    else startWire(n, p, 'out', point(e));
                  }}
                  onPointerUp={(e) => {
                    if (pending && pending.node !== n.id) {
                      e.stopPropagation();
                      finish({ node: n.id, port: p, dir: 'out' });
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.stopPropagation();
                      if (pending) finish({ node: n.id, port: p, dir: 'out' });
                      else startWire(n, p, 'out');
                    }
                  }}
                >
                  <Pin />
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

/** A real-looking toggle switch: the lever flips up and an orange light shows when it is on. */
function ToggleSwitch({ on, h }: { on: boolean; h: number }) {
  return (
    <g transform={`translate(10,${(h - 40) / 2})`} className={`lg-toggle${on ? ' on' : ''}`} aria-hidden>
      <rect width="34" height="40" rx="6" className="lg-toggle-plate" />
      <rect x="10" y="6" width="14" height="28" rx="3" className="lg-toggle-well" />
      <rect x="11" y={on ? 7 : 19} width="12" height="14" rx="2.5" className="lg-toggle-rocker" />
      <circle cx="29" cy="6" r="2.6" className="lg-toggle-light" />
      <text x="17" y="-1" textAnchor="middle" className="lg-toggle-word">{on ? 'ON' : 'OFF'}</text>
    </g>
  );
}

/** A push button: the cap sinks while it is held down. */
function PushButton({ on, h }: { on: boolean; h: number }) {
  return (
    <g transform={`translate(10,${(h - 40) / 2})`} className={`lg-push${on ? ' on' : ''}`} aria-hidden>
      <rect width="34" height="40" rx="6" className="lg-toggle-plate" />
      <ellipse cx="17" cy="26" rx="12" ry="6" className="lg-push-base" />
      <ellipse cx="17" cy={on ? 24 : 19} rx="10" ry="6" className="lg-push-cap" />
      {!on && <rect x="7" y="19" width="20" height="5" className="lg-push-cap" />}
    </g>
  );
}

/** viewBox around the components, with room for labels and wires. */
export function cropBox(c: Circuit) {
  if (!c.nodes.length) return `0 0 ${CANVAS.w} ${CANVAS.h}`;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const n of c.nodes) {
    const { w, h } = size(n.type);
    x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y);
    x1 = Math.max(x1, n.x + w); y1 = Math.max(y1, n.y + h);
  }
  const m = 30;
  return `${x0 - m} ${y0 - m} ${x1 - x0 + 2 * m} ${y1 - y0 + 2 * m + 16}`;
}
