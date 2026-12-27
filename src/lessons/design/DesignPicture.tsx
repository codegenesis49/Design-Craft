// A diagram as a still picture: on the board, on pupils' screens, in a model
// answer and as a thumbnail on the teacher's wall. It is drawn from the saved
// diagram, never from anyone's screen.
import { useMemo } from 'react';
import type { ArtifactData, ArtifactNode, MindMapType } from '../../types';
import { boundsOf, describeArt, hasArt, sizeOf, type DesignKey } from './doc';
import './design.css';

const LEVEL: Record<string, string> = { central: 'Central idea', main: 'Main node', sub: 'Sub-node' };
export function DesignPicture({ art, type, labels = false, className = '', title, frame }: { art?: ArtifactData | null; type?: MindMapType | null; labels?: boolean; className?: string; title?: string; frame?: { x: number; y: number; w: number; h: number } }) {
  const box = useMemo(() => (hasArt(art) ? frame ?? boundsOf(art) : undefined), [art, frame]);
  if (!hasArt(art) || !box) return <div className={'dp dp-empty ' + className}><span>Nothing drawn yet</span></div>;
  const pad = labels ? 34 : 18;
  // A diagram with two small shapes is not blown up to fill the space.
  const w = Math.max(box.w + pad * 2, 420), h = Math.max(box.h + pad * 2, 250);
  const at = (id: string) => art.nodes.find((n) => n.id === id);
  return (
    <svg className={'dp ' + className} viewBox={`${box.x - (w - box.w) / 2} ${box.y - (h - box.h) / 2} ${w} ${h}`} role="img" aria-label={(title ? title + '. ' : '') + describeArt(art)} preserveAspectRatio="xMidYMid meet">
      {art.edges.map((e) => { const a = at(e.source), b = at(e.target); return a && b ? <Line key={e.id} a={a} b={b} type={type} label={String((e as { label?: unknown }).label ?? '')} /> : null; })}
      {art.nodes.map((n) => <Shape key={n.id} n={n} labels={labels} />)}
    </svg>
  );
}
const middle = (n: ArtifactNode) => { const s = sizeOf(n); return { x: n.position.x + s.w / 2, y: n.position.y + s.h / 2, ...s }; };
function Line({ a, b, type, label }: { a: ArtifactNode; b: ArtifactNode; type?: MindMapType | null; label: string }) {
  const p = middle(a), q = middle(b);
  const map = a.type === 'mind';
  const colour = map ? String(b.data.kind === 'sub' ? b.data.color : b.data.color ?? '#64748b') : 'var(--ink, #334155)';
  let d: string;
  if (map && type === 'presentation') d = `M${p.x} ${p.y} V${(p.y + q.y) / 2} H${q.x} V${q.y}`;
  else if (map) {
    const across = Math.abs(q.x - p.x) > Math.abs(q.y - p.y);
    d = across ? `M${p.x} ${p.y} C${(p.x + q.x) / 2} ${p.y} ${(p.x + q.x) / 2} ${q.y} ${q.x} ${q.y}` : `M${p.x} ${p.y} C${p.x} ${(p.y + q.y) / 2} ${q.x} ${(p.y + q.y) / 2} ${q.x} ${q.y}`;
  } else {
    // From the edge of one shape to the edge of the next, so the arrowhead shows.
    const side = q.y - q.h / 2 < p.y + p.h / 2 && Math.abs(q.x - p.x) > p.w / 2;
    const x1 = side ? p.x + (Math.sign(q.x - p.x) * p.w) / 2 : p.x, y1 = side ? p.y : p.y + (Math.sign(q.y - p.y) * p.h) / 2;
    const x2 = side ? q.x - (Math.sign(q.x - p.x) * q.w) / 2 : q.x, y2 = side ? q.y : q.y - (Math.sign(q.y - p.y) * q.h) / 2;
    d = side ? `M${x1} ${y1} H${(x1 + x2) / 2} V${y2} H${x2}` : `M${x1} ${y1} V${(y1 + y2) / 2} H${x2} V${y2}`;
    const back = side ? [x2 - Math.sign(q.x - p.x) * 9, y2 - 5, x2 - Math.sign(q.x - p.x) * 9, y2 + 5] : [x2 - 5, y2 - Math.sign(q.y - p.y) * 9, x2 + 5, y2 - Math.sign(q.y - p.y) * 9];
    return <g><path d={d} fill="none" stroke={colour} strokeWidth={2} /><path d={`M${x2} ${y2} L${back[0]} ${back[1]} L${back[2]} ${back[3]} Z`} fill={colour} />{label && <text x={side ? x1 + 16 : x1 + 14} y={side ? y1 - 7 : y1 + 16} fontSize={13} fontWeight={700} fill={colour}>{label}</text>}</g>;
  }
  return <path d={d} fill="none" stroke={colour} strokeWidth={b.data.kind === 'main' ? 3 : 2} strokeLinecap="round" />;
}
function Shape({ n, labels }: { n: ArtifactNode; labels: boolean }) {
  const s = sizeOf(n), { x, y } = n.position;
  const cx = x + s.w / 2, cy = y + s.h / 2;
  const kind = String(n.data.kind ?? '');
  const map = n.type === 'mind';
  const colour = String((map && n.data.color) || '#334155');
  const line = { fill: map && kind === 'central' ? colour : 'var(--surface, #fff)', stroke: colour, strokeWidth: map && kind === 'sub' ? 1.6 : 2.2 };
  const symbol = String(n.data.symbol ?? '');
  const text = map && kind === 'central' ? '#fff' : 'var(--ink, #172347)';
  return (
    <g>
      {map ? <rect x={x} y={y} width={s.w} height={s.h} rx={Math.min(s.h / 2, 26)} {...line} />
        : symbol === 'decision' ? <polygon points={`${cx},${y} ${x + s.w},${cy} ${cx},${y + s.h} ${x},${cy}`} {...line} />
        : symbol === 'io' ? <polygon points={`${x + 18},${y} ${x + s.w},${y} ${x + s.w - 18},${y + s.h} ${x},${y + s.h}`} {...line} />
        : symbol ? <rect x={x} y={y} width={s.w} height={s.h} rx={symbol === 'start' || symbol === 'end' ? s.h / 2 : symbol === 'connector' ? 22 : 4} {...line} />
        : <><rect x={x} y={y} width={s.w} height={s.h} rx={kind === 'button' ? 8 : 2} {...line} strokeDasharray={kind === 'annotation' ? '5 4' : undefined} />{(kind === 'image' || kind === 'video') && <path d={`M${x} ${y} L${x + s.w} ${y + s.h} M${x + s.w} ${y} L${x} ${y + s.h}`} stroke={colour} strokeWidth={1} opacity={0.45} />}</>}
      <text textAnchor="middle" fontSize={s.size} fontWeight={kind === 'sub' ? 500 : 650} fill={text} aria-hidden="true">
        {s.lines.map((l, i) => <tspan key={i} x={cx} y={cy + (i - (s.lines.length - 1) / 2) * s.size * 1.35 + s.size * 0.35}>{l}</tspan>)}
      </text>
      {labels && map && LEVEL[kind] && <text x={cx} y={y - 6} textAnchor="middle" fontSize={11.5} fontWeight={700} fill="var(--ink-soft, #475569)" aria-hidden="true">{LEVEL[kind]}</text>}
    </g>
  );
}

export function ModelAnswer({ answer, type }: { answer: DesignKey; type?: MindMapType | null }) {
  return <div className="ds-model"><h3>Model answer</h3>{hasArt(answer.art) && <DesignPicture art={answer.art} type={type} />}{answer.notes && <p>{answer.notes}</p>}</div>;
}
