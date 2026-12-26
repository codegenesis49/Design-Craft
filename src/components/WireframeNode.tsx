import { ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { NodeResizer } from '@xyflow/react';
import { MatchHandle } from './annotationLinks';

/**
 * Wireframe components drawn the way OCR R050 expects them: black outlines,
 * wavy lines in place of real text, a box with a cross for images, and simple
 * form controls. The pupil's label is shown as an annotation above the element
 * (buttons are the exception: their label goes inside, as the spec asks).
 */
export type WireKind =
  | 'heading' | 'text' | 'image' | 'search' | 'input' | 'dropdown'
  | 'radio' | 'checkbox' | 'button' | 'nav' | 'breadcrumb' | 'section' | 'annotation';

export const WIRE_KINDS: WireKind[] = [
  'section', 'heading', 'text', 'image', 'nav', 'breadcrumb',
  'search', 'input', 'dropdown', 'radio', 'checkbox', 'button', 'annotation',
];

export const WIRE_LABELS: Record<WireKind, string> = {
  section: 'Section / panel',
  heading: 'Website name / heading',
  text: 'Text',
  image: 'Image',
  nav: 'Menu button',
  breadcrumb: 'Breadcrumbs',
  search: 'Search bar',
  input: 'Text input box',
  dropdown: 'Dropdown menu',
  radio: 'Radio buttons',
  checkbox: 'Checkboxes',
  button: 'Button',
  annotation: 'Annotation',
};

/** What each component is for, from the OCR wireframe conventions. */
export const WIRE_HINTS: Record<WireKind, string> = {
  section: 'A box that groups part of the page, such as a header or a submenu',
  heading: 'A heading or the website name, shown as a thick wavy line',
  text: 'Wiggly lines represent lines of text: do not write the actual text',
  image: 'A box with a cross shows where an image will go',
  nav: 'A menu button that opens the main menu',
  breadcrumb: 'Links back to previous menus',
  search: 'A rounded box with a search icon, for searching the site or app',
  input: 'Lets the user enter text into a form',
  dropdown: 'A list of options from which the user may select one value',
  radio: 'Options where the user may select only one value',
  checkbox: 'Options where the user may select several values',
  button: 'A clickable shape for actions like Submit or Cancel. Label it',
  annotation: 'A note beside the design that explains a choice. Match it to the element it is about',
};

/** Starting size when a component is placed. */
export const WIRE_SIZE: Record<WireKind, { w: number; h: number }> = {
  section: { w: 420, h: 240 },
  heading: { w: 300, h: 44 },
  text: { w: 260, h: 96 },
  image: { w: 200, h: 140 },
  nav: { w: 48, h: 48 },
  breadcrumb: { w: 260, h: 32 },
  search: { w: 240, h: 40 },
  input: { w: 240, h: 40 },
  dropdown: { w: 200, h: 40 },
  radio: { w: 180, h: 72 },
  checkbox: { w: 180, h: 72 },
  button: { w: 130, h: 44 },
  annotation: { w: 200, h: 52 },
};

const MIN: Record<WireKind, { w: number; h: number }> = {
  section: { w: 80, h: 60 },
  heading: { w: 60, h: 24 },
  text: { w: 60, h: 24 },
  image: { w: 40, h: 30 },
  nav: { w: 28, h: 28 },
  breadcrumb: { w: 100, h: 24 },
  search: { w: 80, h: 28 },
  input: { w: 60, h: 26 },
  dropdown: { w: 70, h: 26 },
  radio: { w: 80, h: 26 },
  checkbox: { w: 80, h: 26 },
  button: { w: 60, h: 28 },
  annotation: { w: 80, h: 24 },
};

const INK = '#1d2130';

/** A wavy line from x0 to x1, like the hand-drawn lines in the OCR examples. */
export function wave(x0: number, x1: number, y: number, amp = 4, len = 26) {
  if (x1 - x0 < 6) return `M${x0} ${y}L${x1} ${y}`;
  const half = len / 2;
  let d = `M${x0} ${y}`;
  let x = x0;
  let up = true;
  while (x + half <= x1 + 0.01) {
    d += ` q${half / 2} ${up ? -amp : amp} ${half} 0`;
    x += half;
    up = !up;
  }
  if (x1 - x > 1) d += ` q${(x1 - x) / 2} ${up ? -amp : amp} ${x1 - x} 0`;
  return d;
}

/** The drawing for one component at a given size, as SVG children. */
export function wireShape(kind: WireKind, w: number, h: number, label = '', sw = 2.4): ReactNode {
  const p = sw / 2 + 0.5;
  const line = { fill: 'none', stroke: INK, strokeWidth: sw, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const box = (r = 0) => <rect x={p} y={p} width={Math.max(0, w - 2 * p)} height={Math.max(0, h - 2 * p)} rx={r} fill="var(--tint-card)" stroke={INK} strokeWidth={sw} />;
  const rows = (rowH: number) => Math.max(1, Math.floor((h - 4) / rowH));
  switch (kind) {
    case 'section':
      return <rect x={p} y={p} width={w - 2 * p} height={h - 2 * p} fill="none" stroke={INK} strokeWidth={sw * 1.5} />;
    case 'heading': {
      const amp = Math.min(h / 4, 9);
      return <path d={wave(p + 4, w - p - 4, h / 2, amp, Math.max(30, amp * 7))} {...line} strokeWidth={sw * 1.4} />;
    }
    case 'text': {
      const step = 18;
      const n = rows(step);
      const top = (h - (n - 1) * step) / 2;
      return Array.from({ length: n }, (_, i) => {
        const end = n > 1 && i === n - 1 ? w * 0.6 : i % 2 ? w - 18 : w - 6;
        return <path key={i} d={wave(4, Math.max(20, end), top + i * step, 3.5, 24)} {...line} />;
      });
    }
    case 'image':
      return <>
        {box()}
        <path d={`M${p} ${p}L${w - p} ${h - p}M${w - p} ${p}L${p} ${h - p}`} {...line} />
      </>;
    case 'nav': {
      const r = Math.min(w, h) / 2 - p;
      const cx = w / 2, cy = h / 2, bar = r * 0.55;
      return <>
        <circle cx={cx} cy={cy} r={r} fill="var(--tint-card)" stroke={INK} strokeWidth={sw} />
        {[-0.4, 0, 0.4].map((k) => <path key={k} d={`M${cx - bar} ${cy + k * r}L${cx + bar} ${cy + k * r}`} {...line} />)}
      </>;
    }
    case 'breadcrumb': {
      const y = h / 2;
      const seg = (w - 8) / 3;
      const arrow = (x: number) => `M${x} ${y}L${x + 12} ${y}M${x + 7} ${y - 4}L${x + 12} ${y}L${x + 7} ${y + 4}`;
      return <>
        {[0, 1, 2].map((i) => (
          <path key={i} d={wave(4 + i * seg, 4 + i * seg + seg - (i < 2 ? 22 : 4), y, 3, 14)} {...line} />
        ))}
        <path d={arrow(4 + seg - 18) + arrow(4 + 2 * seg - 18)} {...line} />
      </>;
    }
    case 'search': {
      const r = (h - 2 * p) / 2;
      const ir = Math.min(r * 0.42, 9);
      const cx = w - p - r - 2, cy = h / 2 - 1;
      return <>
        {box(r)}
        <circle cx={cx} cy={cy} r={ir} fill="none" stroke={INK} strokeWidth={sw * 0.8} />
        <path d={`M${cx + ir * 0.7} ${cy + ir * 0.7}L${cx + ir * 1.5} ${cy + ir * 1.5}`} {...line} strokeWidth={sw * 0.8} />
      </>;
    }
    case 'input':
      return box(2);
    case 'dropdown': {
      const s = h - 2 * p;
      const bx = w - p - s;
      const c = Math.min(s * 0.22, 6);
      return <>
        {box(2)}
        <path d={`M${bx} ${p}L${bx} ${h - p}`} {...line} />
        <path d={`M${bx + s / 2 - c} ${h / 2 - c / 2}L${bx + s / 2} ${h / 2 + c / 2}L${bx + s / 2 + c} ${h / 2 - c / 2}`} {...line} />
      </>;
    }
    case 'radio':
    case 'checkbox': {
      const step = 22;
      const n = rows(step);
      const top = (h - (n - 1) * step) / 2;
      return Array.from({ length: n }, (_, i) => {
        const y = top + i * step;
        const mark = kind === 'radio'
          ? <>
              <circle cx={10} cy={y} r={6.5} fill="var(--tint-card)" stroke={INK} strokeWidth={sw * 0.8} />
              {i === 1 || n === 1 ? <circle cx={10} cy={y} r={3} fill={INK} /> : null}
            </>
          : <>
              <rect x={3.5} y={y - 6.5} width={13} height={13} fill="var(--tint-card)" stroke={INK} strokeWidth={sw * 0.8} />
              {i === 1 || n === 1 ? <path d={`M6 ${y}L9.5 ${y + 3.5}L15 ${y - 5}`} {...line} strokeWidth={sw * 0.8} /> : null}
            </>;
        return <g key={i}>{mark}<path d={wave(24, Math.max(30, w - 6 - (i % 2) * 14), y, 3, 14)} {...line} strokeWidth={sw * 0.8} /></g>;
      });
    }
    case 'annotation': {
      const y = h / 2;
      return <path className="wire-note-mark" d={`M${p} ${y}L${Math.min(26, w / 4)} ${y}M${p + 6} ${y - 5}L${p} ${y}L${p + 6} ${y + 5}`} fill="none" stroke="#5b3cc4" strokeWidth={sw * 0.8} strokeLinecap="round" />;
    }
    case 'button':
      return <>
        {box(Math.min(10, h / 3))}
        <text x={w / 2} y={h / 2} textAnchor="middle" dominantBaseline="central" fill={INK}
          style={{ font: `700 ${Math.max(10, Math.min(16, h * 0.36))}px var(--font-body)`, letterSpacing: '.06em', textTransform: 'uppercase' }}>
          {label}
        </text>
      </>;
    default:
      return box();
  }
}

/** A small preview of a component for the element library. */
export function WireGlyph({ kind }: { kind: WireKind }) {
  const { w, h } = WIRE_SIZE[kind];
  const k = Math.max(w / 40, h / 26);
  return (
    <svg width={40} height={26} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true" className="wire-glyph">
      {wireShape(kind, w, h, 'OK', Math.max(2.4, 1.6 * k))}
      {kind === 'annotation' && <path d={wave(w / 4 + 8, w - 4, h / 2, 5, 30)} fill="none" stroke="#5b3cc4" strokeWidth={2.4 * k / 1.5} strokeLinecap="round" />}
    </svg>
  );
}

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize({ w: el.offsetWidth, h: el.offsetHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

const isWireKind = (k: string): k is WireKind => k in WIRE_LABELS;

function caption(kind: WireKind, label: string) {
  const l = label.trim();
  return l && l !== WIRE_LABELS[kind] ? l : WIRE_LABELS[kind];
}

export function WireframeNode({ data, selected }: { data: any; selected?: boolean }) {
  const rawKind = String(data.kind ?? '');
  const kind: WireKind = isWireKind(rawKind) ? rawKind : 'input';
  const label = String(data.label ?? '');
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const known = isWireKind(rawKind);
  // A label the pupil wrote is shown as an annotation; the default name only
  // while the element is selected, so the wireframe stays uncluttered.
  const showCaption = !known || (label.trim() !== '' && label.trim() !== WIRE_LABELS[kind]);
  return (
    <div ref={ref} className={`wire-node wire-${kind}`} data-kind={kind}>
      <NodeResizer
        isVisible={!!selected}
        minWidth={MIN[kind].w}
        minHeight={MIN[kind].h}
        keepAspectRatio={kind === 'nav'}
        lineClassName="fc-resize-line"
        handleClassName="fc-resize-handle"
      />
      <MatchHandle kind={kind} />
      {kind === 'annotation' && <span className="wire-note">{label}</span>}
      {kind !== 'button' && kind !== 'annotation' && (showCaption || selected) && (
        <span className={'wire-caption' + (showCaption ? '' : ' is-default')}>{known ? caption(kind, label) : label || rawKind}</span>
      )}
      {w > 0 && h > 0 && (
        <svg className="wire-svg" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={`${WIRE_LABELS[kind]}${label ? `: ${label}` : ''}`}>
          {wireShape(kind, w, h, kind === 'button' ? label || 'Submit' : label)}
        </svg>
      )}
    </div>
  );
}
