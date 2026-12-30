// One viewer for every picture a question can hold: a photo, a drawing from
// the diagram library, or a diagram drawn in code. It opens over the page, so
// the answer being typed underneath is never lost.
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type SyntheticEvent } from 'react';
import { Maximize2, Minus, Plus, X, ZoomIn } from 'lucide-react';
import { onBackdrop } from '../../shared/backdrop';
import './picture.css';

/** Set where a figure sits inside a button of its own, such as a flashcard. */
export const Still = createContext(false);
const MAX = 5;

export function Enlarge({ name, children }: { name?: string; children: ReactNode }) {
  const still = useContext(Still);
  const [open, setOpen] = useState(false);
  const stop = (e: SyntheticEvent) => e.stopPropagation();
  if (still) return null;
  return (
    <span className="ep-enlarge" onClick={stop} onPointerDown={stop} onKeyDown={stop}>
      <button type="button" className="ep-zoom" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <ZoomIn size={16} aria-hidden="true" /> Enlarge<span className="ep-sr"> {name || 'figure'}</span>
      </button>
      {open && <Viewer name={name} onClose={() => setOpen(false)}>{children}</Viewer>}
    </span>
  );
}

function Viewer({ name, onClose, children }: { name?: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLDivElement>(null);
  // Read before Close takes the focus.
  const [back] = useState(() => document.activeElement as HTMLElement | null);
  const [fit, setFit] = useState(0);
  const [zoom, setZoom] = useState(1);
  const from = useRef<{ x: number; y: number; left: number; top: number }>();
  /** The part of the picture to keep in the middle while the size changes. */
  const middle = useRef<{ x: number; y: number }>();

  useEffect(() => {
    box.current?.showModal?.();
    return () => back?.focus?.();
  }, [back]);
  // The whole figure is shown first, at its own proportions.
  useEffect(() => {
    const s = stage.current, a = art.current;
    if (!s || !a) return;
    const img = a.querySelector('img');
    const measure = () => {
      const v = a.querySelector('svg')?.viewBox?.baseVal;
      const w = img ? img.naturalWidth : v?.width, h = img ? img.naturalHeight : v?.height;
      const room = { w: s.clientWidth - 24, h: s.clientHeight - 24 };
      setFit(Math.max(160, w && h ? Math.min(room.w, (room.h * w) / h) : room.w));
    };
    measure();
    img?.addEventListener('load', measure);
    window.addEventListener('resize', measure);
    return () => { img?.removeEventListener('load', measure); window.removeEventListener('resize', measure); };
  }, []);
  useLayoutEffect(() => {
    const s = stage.current, m = middle.current;
    if (!s || !m) return;
    s.scrollLeft = m.x * s.scrollWidth - s.clientWidth / 2;
    s.scrollTop = m.y * s.scrollHeight - s.clientHeight / 2;
    middle.current = undefined;
  }, [zoom]);
  const size = (to: number) => {
    const s = stage.current;
    if (s) middle.current = { x: (s.scrollLeft + s.clientWidth / 2) / s.scrollWidth, y: (s.scrollTop + s.clientHeight / 2) / s.scrollHeight };
    setZoom(Math.min(MAX, Math.max(1, Math.round(to * 100) / 100)));
  };
  // A finger scrolls the picture by itself; a mouse drags it.
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button) return;
    const s = stage.current!;
    from.current = { x: e.clientX, y: e.clientY, left: s.scrollLeft, top: s.scrollTop };
    s.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const f = from.current;
    if (!f) return;
    stage.current!.scrollLeft = f.left - (e.clientX - f.x);
    stage.current!.scrollTop = f.top - (e.clientY - f.y);
  };
  const up = () => { from.current = undefined; };
  return (
    <dialog
      ref={box}
      className="ep-view"
      aria-label={name ? `${name}, enlarged` : 'Enlarged figure'}
      onClose={onClose}
      onClick={(e) => onBackdrop(e) && onClose()}
      onKeyDown={(e) => {
        if (e.key === '+' || e.key === '=') size(zoom * 1.4);
        else if (e.key === '-') size(zoom / 1.4);
        else if (e.key === '0') size(1);
      }}
    >
      <div className="ep-view-bar">
        <strong>{name || 'Figure'}</strong>
        <button type="button" onClick={() => size(zoom / 1.4)} disabled={zoom <= 1} aria-label="Zoom out"><Minus size={18} aria-hidden="true" /></button>
        <output aria-live="polite" aria-label="Zoom">{Math.round(zoom * 100)}%</output>
        <button type="button" onClick={() => size(zoom * 1.4)} disabled={zoom >= MAX} aria-label="Zoom in"><Plus size={18} aria-hidden="true" /></button>
        <button type="button" onClick={() => size(1)} disabled={zoom === 1} aria-label="Fit to the screen"><Maximize2 size={17} aria-hidden="true" /> <span>Fit</span></button>
        <button type="button" autoFocus onClick={onClose}><X size={18} aria-hidden="true" /> Close</button>
      </div>
      {/* Focusable, so the arrow keys move around an enlarged figure. */}
      <div ref={stage} className={'ep-view-stage' + (zoom > 1 ? ' pan' : '')} tabIndex={0} role="group" aria-label="Figure. When it is enlarged, drag it or use the arrow keys to move around." onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div ref={art} className="ep-view-art" style={{ width: fit ? fit * zoom : '100%' } as CSSProperties}>{children}</div>
      </div>
      <p className="ep-view-tip">Zoom in, then drag to move around.</p>
    </dialog>
  );
}

/** A figure with its caption and a way to see it larger. */
export function Shown({ caption, name, className, children }: { caption?: ReactNode; /** What a screen reader calls it, when there is no caption. */ name?: string; className?: string; children: ReactNode }) {
  return (
    <figure className={'ep-shown' + (className ? ' ' + className : '')}>
      {children}
      <figcaption>
        {caption}{' '}
        <Enlarge name={name ?? (typeof caption === 'string' ? caption : undefined)}>{children}</Enlarge>
      </figcaption>
    </figure>
  );
}

const plain = (i: { src: string; alt: string }) => <img className="ep-q-image" src={i.src} alt={i.alt} />;
/** The uploaded pictures of one question: two by two when there are several.
    Use this wherever a question shows its pictures. */
export function Images({ list, draw = plain }: { list?: { src: string; alt: string }[]; draw?: (i: { src: string; alt: string }) => ReactNode }) {
  if (!list?.length) return null;
  const all = list.map((i) => <Shown key={i.src} name={i.alt || 'picture'}>{draw(i)}</Shown>);
  return <div className="ep-figure-box">{list.length > 1 ? <div className="ep-figures">{all}</div> : all}</div>;
}
