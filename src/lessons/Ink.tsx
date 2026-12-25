// Drawing on a slide while teaching. The marks are kept apart from the slide:
// clearing them never changes the lesson.
import { useRef, useState, type PointerEvent } from 'react';
import type { Stroke } from './api';

const n = (v: number) => Math.round(v * 10) / 10;
function Mark({ s }: { s: Stroke }) {
  const [x1, y1, x2, y2] = [s.p[0], s.p[1], s.p[s.p.length - 2], s.p[s.p.length - 1]];
  const look = { stroke: s.c, strokeWidth: s.w, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (s.t) {
    case 'line': return <line x1={x1} y1={y1} x2={x2} y2={y2} {...look} />;
    case 'arrow': {
      const a = Math.atan2(y2 - y1, x2 - x1), z = 12 + s.w * 2.5;
      return <g {...look}><line x1={x1} y1={y1} x2={x2} y2={y2} /><polyline points={[a - 0.5, a, a + 0.5].map((k, i) => (i === 1 ? `${x2},${y2}` : `${n(x2 - z * Math.cos(k))},${n(y2 - z * Math.sin(k))}`)).join(' ')} /></g>;
    }
    case 'box': return <rect x={Math.min(x1, x2)} y={Math.min(y1, y2)} width={Math.abs(x2 - x1)} height={Math.abs(y2 - y1)} rx={4} {...look} />;
    case 'ring': return <ellipse cx={(x1 + x2) / 2} cy={(y1 + y2) / 2} rx={Math.abs(x2 - x1) / 2} ry={Math.abs(y2 - y1) / 2} {...look} />;
    default: return <polyline points={s.p.map((v, i) => (i % 2 ? v + ' ' : v + ',')).join('')} {...look} opacity={s.t === 'mark' ? 0.38 : undefined} />;
  }
}
export function InkView({ strokes, w, h }: { strokes: Stroke[]; w: number; h: number }) {
  return <svg className="ink" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">{strokes.map((s, i) => <Mark key={i} s={s} />)}</svg>;
}

/** Points along a stroke, close enough together that the eraser cannot slip between them. */
export function touches(s: Stroke, x: number, y: number, reach: number) {
  let pts = s.p;
  if (s.t === 'box') { const [a, b, c, d] = s.p; pts = [a, b, c, b, c, d, a, d, a, b]; }
  if (s.t === 'ring') { const [a, b, c, d] = s.p; pts = Array.from({ length: 25 }, (_, i) => { const t = (i / 24) * Math.PI * 2; return [(a + c) / 2 + (Math.abs(c - a) / 2) * Math.cos(t), (b + d) / 2 + (Math.abs(d - b) / 2) * Math.sin(t)]; }).flat(); }
  for (let i = 0; i < pts.length; i += 2) {
    const [ax, ay] = [pts[i], pts[i + 1]];
    const [bx, by] = i + 3 < pts.length ? [pts[i + 2], pts[i + 3]] : [ax, ay];
    const long = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = long ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long)) : 0;
    if (Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) <= reach + s.w / 2) return true;
  }
  return false;
}
export type InkTool = Stroke['t'] | 'erase';
export function InkPad({ strokes, onChange, tool, colour, w, h }: { strokes: Stroke[]; onChange: (s: Stroke[]) => void; tool: InkTool; colour: string; w: number; h: number }) {
  const [now, setNow] = useState<Stroke>();
  const box = useRef<SVGSVGElement>(null);
  const kept = useRef(strokes);
  kept.current = strokes;
  const at = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return [n(((e.clientX - r.left) / r.width) * w), n(((e.clientY - r.top) / r.height) * h)];
  };
  const rub = (e: PointerEvent) => {
    const [x, y] = at(e);
    const left = kept.current.filter((s) => !touches(s, x, y, 14));
    if (left.length < kept.current.length) { kept.current = left; onChange(left); }
  };
  const down = (e: PointerEvent) => {
    if (e.button) return;
    e.preventDefault();
    box.current!.setPointerCapture(e.pointerId);
    if (tool === 'erase') return rub(e);
    const [x, y] = at(e);
    setNow({ t: tool, c: colour, w: tool === 'mark' ? 26 : 5, p: [x, y, x, y] });
  };
  const move = (e: PointerEvent) => {
    if (tool === 'erase') { if (e.buttons) rub(e); return; }
    if (!now) return;
    const [x, y] = at(e);
    const free = now.t === 'pen' || now.t === 'mark';
    const l = now.p.length;
    if (free && Math.hypot(x - now.p[l - 2], y - now.p[l - 1]) < 3) return;
    setNow({ ...now, p: free ? [...now.p, x, y] : [now.p[0], now.p[1], x, y] });
  };
  const up = () => {
    if (now && (now.t === 'pen' || now.t === 'mark' || Math.hypot(now.p[2] - now.p[0], now.p[3] - now.p[1]) > 6)) onChange([...strokes, now]);
    setNow(undefined);
  };
  return (
    <svg ref={box} className={'ink pad ' + tool} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Draw on the slide" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setNow(undefined)}>
      {[...strokes, ...(now ? [now] : [])].map((s, i) => <Mark key={i} s={s} />)}
    </svg>
  );
}
