// Component geometry and automatic right-angle wire routing. Pure, so the
// tests can check that wires stay attached when components move or rotate.
import type { GraphNode } from '../core/sim';
import { COMPONENTS, type Circuit } from './model';

export type Pt = { x: number; y: number };

export const CANVAS = { w: 1200, h: 680 };

export function size(type: string) {
  const k = COMPONENTS[type]?.kind;
  if (k === 'gate') return { w: 80, h: 56 };
  if (k === 'output') return { w: 150, h: 56 };
  return { w: 180, h: 56 };
}

export const rotation = (n: GraphNode) => {
  const r = Number(n.props?.rot ?? 0);
  return ((r % 360) + 360) % 360;
};

const rotate = (p: Pt, c: Pt, deg: number): Pt => {
  if (!deg) return p;
  const r = (deg * Math.PI) / 180;
  const cos = Math.round(Math.cos(r));
  const sin = Math.round(Math.sin(r));
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
};

/** Port position on the canvas, and the direction the wire leaves in. */
export function port(n: GraphNode, name: string, dir: 'in' | 'out'): Pt & { dx: number; dy: number } {
  const t = COMPONENTS[n.type];
  const { w, h } = size(n.type);
  const centre = { x: n.x + w / 2, y: n.y + h / 2 };
  let p: Pt;
  let d: Pt;
  if (dir === 'out') {
    p = { x: n.x + w, y: n.y + h / 2 };
    d = { x: 1, y: 0 };
  } else {
    const i = Math.max(0, t?.inputs.indexOf(name) ?? 0);
    const count = t?.inputs.length ?? 1;
    p = { x: n.x, y: n.y + (h * (i + 1)) / (count + 1) };
    d = { x: -1, y: 0 };
  }
  const deg = rotation(n);
  const q = rotate(p, centre, deg);
  const e = rotate({ x: centre.x + d.x, y: centre.y + d.y }, centre, deg);
  return { x: q.x, y: q.y, dx: Math.round(e.x - centre.x), dy: Math.round(e.y - centre.y) };
}

const STUB = 18;

/** Right-angle route between two ports. `lane` spreads parallel wires. */
export function route(a: Pt & { dx: number; dy: number }, b: Pt & { dx: number; dy: number }, lane = 0): Pt[] {
  const p1 = { x: a.x + a.dx * STUB, y: a.y + a.dy * STUB };
  const q1 = { x: b.x + b.dx * STUB, y: b.y + b.dy * STUB };
  const pts: Pt[] = [a, p1];
  const horizontal = a.dx !== 0;
  if (horizontal) {
    const facing = b.dx === -a.dx && (a.dx > 0 ? b.x > a.x : b.x < a.x);
    const forward = facing || (a.dx > 0 ? q1.x >= p1.x : q1.x <= p1.x);
    if (forward) {
      // Ports close together: run the vertical between them, not past them.
      const tight = a.dx > 0 ? q1.x < p1.x : q1.x > p1.x;
      const mx = tight ? (a.x + b.x) / 2 : (p1.x + q1.x) / 2 + lane;
      pts.push({ x: mx, y: p1.y }, { x: mx, y: q1.y });
    } else {
      const my = Math.abs(p1.y - q1.y) < 50 ? Math.max(p1.y, q1.y) + 50 + lane : (p1.y + q1.y) / 2 + lane;
      pts.push({ x: p1.x, y: my }, { x: q1.x, y: my });
    }
  } else {
    const forward = a.dy > 0 ? q1.y >= p1.y : q1.y <= p1.y;
    if (forward) {
      const my = (p1.y + q1.y) / 2 + lane;
      pts.push({ x: p1.x, y: my }, { x: q1.x, y: my });
    } else {
      const mx = Math.abs(p1.x - q1.x) < 50 ? Math.max(p1.x, q1.x) + 50 + lane : (p1.x + q1.x) / 2 + lane;
      pts.push({ x: mx, y: p1.y }, { x: mx, y: q1.y });
    }
  }
  pts.push(q1, b);
  if (horizontal && pts.length === 6 && (a.dx > 0 ? pts[2].x < pts[1].x : pts[2].x > pts[1].x)) {
    // Tight facing ports: drop the stubs so the wire never doubles back.
    pts.splice(1, 1);
    pts.splice(pts.length - 2, 1);
  }
  // Drop points that do not turn a corner.
  return pts.filter((p, i) => {
    if (i === 0 || i === pts.length - 1) return true;
    const prev = pts[i - 1];
    const next = pts[i + 1];
    const same = (prev.x === p.x && p.x === next.x) || (prev.y === p.y && p.y === next.y);
    const dup = prev.x === p.x && prev.y === p.y;
    return !same && !dup;
  });
}

/** SVG path with small rounded corners. */
export function pathOf(pts: Pt[], r = 6) {
  if (pts.length < 2) return '';
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const a = pts[i - 1];
    const b = pts[i + 1];
    const la = Math.hypot(p.x - a.x, p.y - a.y);
    const lb = Math.hypot(b.x - p.x, b.y - p.y);
    const k = Math.min(r, la / 2, lb / 2);
    const s = { x: p.x - ((p.x - a.x) / (la || 1)) * k, y: p.y - ((p.y - a.y) / (la || 1)) * k };
    const e = { x: p.x + ((b.x - p.x) / (lb || 1)) * k, y: p.y + ((b.y - p.y) / (lb || 1)) * k };
    d += ` L${s.x},${s.y} Q${p.x},${p.y} ${e.x},${e.y}`;
  }
  const last = pts[pts.length - 1];
  return d + ` L${last.x},${last.y}`;
}

/**
 * Routes every wire. Wires whose vertical runs would share the same x are
 * given separate lanes 8px apart so they do not draw on top of each other.
 * Branches from one output share their first segment and get a junction dot.
 */
export function routeAll(c: Circuit) {
  const byId = new Map(c.nodes.map((n) => [n.id, n]));
  const base = new Map<string, { a: ReturnType<typeof port>; b: ReturnType<typeof port> }>();
  for (const w of c.wires) {
    const from = byId.get(w.from.node);
    const to = byId.get(w.to.node);
    if (!from || !to) continue;
    base.set(w.id, { a: port(from, w.from.port, 'out'), b: port(to, w.to.port, 'in') });
  }
  // Group by the x of the vertical run (rounded) and spread within a group.
  const groups = new Map<number, string[]>();
  for (const [id, { a, b }] of base) {
    const k = Math.round(((a.x + a.dx * STUB + b.x + b.dx * STUB) / 2) / 12);
    groups.set(k, [...(groups.get(k) ?? []), id]);
  }
  const lane = new Map<string, number>();
  for (const ids of groups.values()) {
    const sorted = [...ids].sort((x, y) => base.get(x)!.b.y - base.get(y)!.b.y);
    sorted.forEach((id, i) => lane.set(id, (i - (sorted.length - 1) / 2) * 8));
  }
  const routes = new Map<string, { points: Pt[]; d: string; junction?: Pt }>();
  const fanout = new Map<string, number>();
  for (const w of c.wires) fanout.set(`${w.from.node}.${w.from.port}`, (fanout.get(`${w.from.node}.${w.from.port}`) ?? 0) + 1);
  for (const w of c.wires) {
    const g = base.get(w.id);
    if (!g) continue;
    const points = route(g.a, g.b, lane.get(w.id) ?? 0);
    const branch = (fanout.get(`${w.from.node}.${w.from.port}`) ?? 0) > 1;
    routes.set(w.id, { points, d: pathOf(points), junction: branch ? points[1] : undefined });
  }
  return routes;
}

/** Keeps a component on the canvas and on the 10px grid. */
export function snap(n: GraphNode, x: number, y: number) {
  const { w, h } = size(n.type);
  return {
    x: Math.round(Math.max(0, Math.min(CANVAS.w - w, x)) / 10) * 10,
    y: Math.round(Math.max(0, Math.min(CANVAS.h - h, y)) / 10) * 10,
  };
}
