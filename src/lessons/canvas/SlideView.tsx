// Draws a slide. The editor, thumbnails, board, pupil pages and print-outs all
// use this, so a slide looks the same everywhere. The text is real text: it
// can be read aloud and resized.
import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ART } from '../art';
import { Picture, useFile } from '../ui';
import { canvasAt, fontOf, labels, paint, PX, type Canvas, type Cell, type Design, type Edge, type ImageObj, type LineObj, type Obj, type Para, type Run, type ShapeObj, type TableObj } from './doc';
import { cornerOf, isRound, pointsOf } from './geom';
import { maths } from './math';
import './canvas.css';

export function runStyle(r: Run, d?: Design): CSSProperties {
  return {
    fontSize: r.s ? r.s * PX + 'px' : undefined, fontWeight: r.b ? 700 : 400, fontStyle: r.i ? 'italic' : undefined, textDecoration: r.u || r.a ? 'underline' : undefined,
    color: paint(r.c ?? '@text', d), fontFamily: fontOf(r.f, d), backgroundColor: paint(r.h, d),
  };
}
export function paraStyle(p: Para, d?: Design): CSSProperties {
  const first = p.r[0];
  return {
    textAlign: p.al === 'c' ? 'center' : p.al === 'r' ? 'right' : p.al === 'j' ? 'justify' : 'left', fontSize: (first?.s ?? 18) * PX + 'px', fontFamily: fontOf(first?.f, d), lineHeight: 1.2 * (p.lh ?? 1),
    paddingLeft: (p.in ?? (p.bu ? 28 : 0)) + 'px', textIndent: p.bu ? undefined : p.hg ? p.hg + 'px' : undefined, marginTop: (p.sb ?? 0) * PX + 'px', marginBottom: (p.sa ?? 0) * PX + 'px',
  };
}
export const bulletStyle = (p: Para, d?: Design) => ({ '--bu-x': (p.in ?? 28) + (p.hg ?? -28) + 'px', '--bu-c': paint(p.r[0]?.c ?? '@text', d) }) as CSSProperties;

export function Paras({ list, design, number }: { list: Para[]; design?: Design; number?: number }) {
  const marks = labels(list);
  return <>{list.map((p, i) => (
    <div key={i} className="sv-p" data-bu={marks[i] || undefined} style={{ ...paraStyle(p, design), ...(marks[i] ? bulletStyle(p, design) : {}) }}>
      {p.r.every((r) => !r.t) ? <br /> : p.r.map((r, n) => {
        const text = r.t.replace('‹#›', number ? String(number) : '');
        const style = runStyle(r, design);
        return r.a ? <a key={n} href={r.a} target="_blank" rel="noopener noreferrer" style={style}>{text}</a> : <span key={n} style={style}>{text}</span>;
      })}</div>
  ))}</>;
}
const edgeCss = (e: Edge | 0 | undefined, d?: Design) => (e ? `${e.w}px ${e.d ? 'dashed' : 'solid'} ${paint(e.c, d)}` : 'none');
const gradCss = (g: { a: number; c: [string, number][] }, d?: Design) => `linear-gradient(${g.a + 90}deg, ${g.c.map(([c, at]) => `${paint(c, d)} ${at * 100}%`).join(', ')})`;
export const textBox = (o: ShapeObj): CSSProperties => {
  const [l, t, r, b] = o.pad ?? (o.fill || o.line ? [12, 8, 12, 8] : [6, 4, 6, 4]);
  return { padding: `${t}px ${r}px ${b}px ${l}px`, justifyContent: o.an === 'm' ? 'center' : o.an === 'b' ? 'flex-end' : 'flex-start', whiteSpace: o.nowrap ? 'pre' : 'pre-wrap' };
};

function Outline({ o, d }: { o: ShapeObj; d?: Design }) {
  const pts = o.geom ? pointsOf(o.geom) : undefined;
  const flip = o.fx || o.fy ? `scale(${o.fx ? -1 : 1}, ${o.fy ? -1 : 1})` : undefined;
  if (!o.fill && !o.line && !o.grad) return null;
  if (pts || o.path) {
    const fill = paint(o.grad?.c[0][0] ?? o.fill, d) ?? 'none';
    return (
      <svg className="sv-fill" viewBox={o.path ? `0 0 ${o.path.w} ${o.path.h}` : `0 0 ${o.w} ${o.h}`} preserveAspectRatio="none" style={{ transform: flip }} aria-hidden="true">
        {o.path ? <path d={o.path.d} fill={fill} stroke={o.line ? paint(o.line.c, d) : 'none'} strokeWidth={o.line?.w} vectorEffect="non-scaling-stroke" fillRule="evenodd" />
          : <polygon points={pts!.map(([x, y]) => `${x * o.w},${y * o.h}`).join(' ')} fill={fill} stroke={o.line ? paint(o.line.c, d) : 'none'} strokeWidth={o.line?.w} strokeDasharray={o.line?.d ? `${o.line.w * 4} ${o.line.w * 3}` : undefined} strokeLinejoin="round" />}
      </svg>
    );
  }
  const half = (o.line?.w ?? 0) / 2;
  return <i className="sv-fill" style={{ inset: -half, border: o.line ? edgeCss(o.line, d) : undefined, background: o.grad ? gradCss(o.grad, d) : paint(o.fill, d), borderRadius: o.geom && isRound(o.geom) ? '50%' : cornerOf(o.geom ?? '', o.rad) * Math.min(o.w, o.h) }} />;
}
function LineArt({ o, d }: { o: LineObj; d?: Design }) {
  const c = paint(o.c, d)!, z = o.t * 3 + 5;
  const pts: [number, number][] = (o.bend ? [[0, 0], [o.w / 2, 0], [o.w / 2, o.h], [o.w, o.h]] : [[0, 0], [o.w, o.h]]) as [number, number][];
  const at = pts.map(([x, y]): [number, number] => [o.fx ? o.w - x : x, o.fy ? o.h - y : y]);
  const tip = ([x, y]: [number, number], [fx, fy]: [number, number]) => {
    const a = Math.atan2(y - fy, x - fx);
    return <polygon points={`${x},${y} ${x - z * Math.cos(a - 0.45)},${y - z * Math.sin(a - 0.45)} ${x - z * Math.cos(a + 0.45)},${y - z * Math.sin(a + 0.45)}`} fill={c} />;
  };
  return (
    <svg className="sv-fill sv-line" width={Math.max(1, o.w)} height={Math.max(1, o.h)} aria-hidden="true">
      <polyline points={at.map((p) => p.join()).join(' ')} fill="none" stroke="transparent" strokeWidth={Math.max(14, o.t)} pointerEvents="stroke" />
      <polyline points={at.map((p) => p.join()).join(' ')} fill="none" stroke={c} strokeWidth={o.t} strokeDasharray={o.d ? `${o.t * 4} ${o.t * 3}` : undefined} />
      {o.tail && tip(at[at.length - 1], at[at.length - 2])}{o.head && tip(at[0], at[1])}
    </svg>
  );
}
function Img({ o, d }: { o: ImageObj; d?: Design }) {
  const local = o.src.startsWith('blob:'); // while a file is being checked, before it is uploaded
  const kept = useFile(local ? undefined : o.src);
  const { url, failed } = local ? { url: o.src, failed: false } : kept;
  const [l, t, r, b] = o.crop ?? [0, 0, 0, 0];
  const w = 100 / Math.max(0.01, 1 - l - r), h = 100 / Math.max(0.01, 1 - t - b);
  return (
    <span className="sv-img" style={{ borderRadius: o.geom && isRound(o.geom) ? '50%' : cornerOf(o.geom ?? '', o.rad) * Math.min(o.w, o.h), outline: o.line ? edgeCss(o.line, d) : undefined, transform: o.fx || o.fy ? `scale(${o.fx ? -1 : 1}, ${o.fy ? -1 : 1})` : undefined }}>
      {failed ? <em className="sv-missing">Picture not found</em> : url && <img src={url} alt={o.alt ?? ''} draggable={false} style={{ width: w + '%', height: h + '%', left: -l * w + '%', top: -t * h + '%' }} />}
    </span>
  );
}
export const cellCss = (c: Cell, d?: Design): CSSProperties => {
  const [l, t, r, b] = c.pad ?? [10, 5, 10, 5];
  return { background: paint(c.fill, d), border: c.line === 0 ? 'none' : edgeCss(c.line ?? { c: '@line', w: 1 }, d), padding: `${t}px ${r}px ${b}px ${l}px`, justifyContent: c.an === 'm' ? 'center' : c.an === 'b' ? 'flex-end' : 'flex-start' };
};
function Grid({ o, d, editing }: { o: TableObj; d?: Design; editing?: { r: number; c: number } }) {
  return (
    <div className="sv-table" role="table" style={{ gridTemplateColumns: o.cols.map((w) => w + 'px').join(' '), gridTemplateRows: o.rows.map((h) => `minmax(${h}px, auto)`).join(' ') }}>
      {o.cells.map((row, r) => <div key={r} role="row" className="sv-row">{row.map((c, n) => c.off ? null : (
        <div key={n} role={r ? 'cell' : 'columnheader'} data-cell={`${r},${n}`} style={{ ...cellCss(c, d), gridColumn: `${n + 1} / span ${c.cs ?? 1}`, gridRow: `${r + 1} / span ${c.rs ?? 1}`, visibility: editing?.r === r && editing.c === n ? 'hidden' : undefined }}><Paras list={c.p} design={d} /></div>
      ))}</div>)}
    </div>
  );
}
function Inside({ o, d, number, editing }: { o: Obj; d?: Design; number?: number; editing?: { r: number; c: number } | true }) {
  switch (o.k) {
    case 'shape': return <><Outline o={o} d={d} />{o.p && editing !== true && <div className="sv-text" style={textBox(o)}><Paras list={o.p} design={d} number={number} /></div>}</>;
    case 'line': return <LineArt o={o} d={d} />;
    case 'image': return <Img o={o} d={d} />;
    case 'table': return <Grid o={o} d={d} editing={editing === true ? undefined : editing} />;
    case 'code': return editing === true ? null : <pre className={'sv-code' + (o.dark ? ' dark' : '')} style={{ fontSize: o.s * PX }}><code>{o.code}</code></pre>;
    case 'math': return <div className="sv-math" style={{ fontSize: o.s * PX, color: paint(o.c ?? '@text', d) }}>{maths(o.m)}</div>;
    case 'art': { const Art = ART[o.art]; return Art ? <figure className="sv-art ls-art"><Art /></figure> : null; }
    default: return <em className="sv-missing">{o.what}: see the original file</em>;
  }
}
export const place = (o: Obj): CSSProperties => ({ left: o.x, top: o.y, width: o.w, height: o.h, opacity: o.o, transform: o.rot ? `rotate(${o.rot}deg)` : undefined });
const Thing = memo(function Thing({ o, d, number, editing, link }: { o: Obj; d?: Design; number?: number; editing?: { r: number; c: number } | true; link?: boolean }) {
  const Tag = link && o.a ? 'a' : 'div';
  return <Tag className={'sv-obj sv-' + o.k} data-id={o.id} style={place(o)} {...(Tag === 'a' ? { href: o.a, target: '_blank', rel: 'noopener noreferrer' } : {})}>
    <Inside o={o} d={d} number={number} editing={editing} /></Tag>;
});

/** The lesson's own header, footer, page number and logo. */
function Furniture({ canvas: c, design: d, number }: { canvas: Canvas; design?: Design; number?: number }) {
  if (c.bare || !d) return null;
  const words: CSSProperties = { fontFamily: fontOf('@body', d), color: paint('@soft', d) };
  return <>
    {d.header && <div className="sv-head" style={words}>{d.header}</div>}
    {d.logo && <Picture className="sv-logo" src={'lesson:' + d.logo} alt="" />}
    {(d.footer || (d.num && number)) && <div className="sv-foot" style={words}><span>{d.footer}</span><span>{d.num ? number : ''}</span></div>}
  </>;
}
function Back({ canvas: c, design: d }: { canvas: Canvas; design?: Design }) {
  return <><i className="sv-back" style={{ background: c.bg.grad ? gradCss(c.bg.grad, d) : paint(c.bg.c ?? '@bg', d) }} />{c.bg.img && <Picture className="sv-back" src={(c.bg.img.startsWith('blob:') ? '' : 'lesson:') + c.bg.img} alt="" />}</>;
}

/** How much smaller than life the slide is drawn. */
export function useScale(width: number) {
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const see = () => setK(el.clientWidth / width);
    see();
    if (typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(see);
    o.observe(el);
    return () => o.disconnect();
  }, [width]);
  return { box, k };
}
export type SlideProps = { canvas: Canvas; design?: Design; steps?: number; number?: number; className?: string; label?: string; children?: ReactNode; editing?: { id: string; cell?: { r: number; c: number } }; links?: boolean;
  /** Shows what goes in each empty box, for templates. */
  hints?: boolean };
export const SlideView = memo(function SlideView({ canvas, design, steps, number, className = '', label, children, editing, links = true, hints }: SlideProps) {
  const { box, k } = useScale(canvas.w);
  const c = steps === undefined ? canvas : canvasAt(canvas, steps);
  return (
    <div ref={box} className={'sv own-scale ' + className} style={{ aspectRatio: `${canvas.w} / ${canvas.h}` }} role={label ? 'group' : undefined} aria-label={label} aria-roledescription={label ? 'slide' : undefined}>
      <div className="sv-page" style={{ width: canvas.w, height: canvas.h, transform: `scale(${k})`, visibility: k ? undefined : 'hidden' }}>
        <Back canvas={canvas} design={design} />
        <Furniture canvas={canvas} design={design} number={number} />
        {c.o.map((o) => <Thing key={o.id} o={o} d={design} number={number} link={links} editing={editing?.id === o.id ? editing.cell ?? true : undefined} />)}
        {hints && canvas.o.map((o) => o.k === 'shape' && o.hint && !o.p?.some((p) => p.r.some((r) => r.t)) ? <div key={'h' + o.id} className="se-hint" style={{ ...place(o), ...textBox(o), color: paint(o.p?.[0]?.r[0]?.c ?? '@text', design) }}><span style={{ fontSize: (o.p?.[0]?.r[0]?.s ?? 18) * PX }}>{o.hint}</span></div> : null)}
        {children}
      </div>
    </div>
  );
});
/** Drawn only once it is close to being seen, so long lists stay quick. */
export function LazySlide(p: SlideProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (near || !ref.current) return;
    const o = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: '400px' });
    o.observe(ref.current);
    return () => o.disconnect();
  }, [near]);
  return near ? <SlideView {...p} links={false} /> : <div ref={ref} className={'sv own-scale ' + (p.className ?? '')} style={{ aspectRatio: `${p.canvas.w} / ${p.canvas.h}` }} />;
}
