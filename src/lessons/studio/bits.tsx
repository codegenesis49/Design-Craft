// Small controls the lesson editor uses everywhere: a drop-down panel, a
// colour picker that knows the theme, and a number box.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { paint, TOKENS, type Design } from '../canvas/doc';

export function Menu({ label, name, children, className = '', side = 'left', disabled, title, float }: { /** Drawn over a scrolling list instead of inside it. */ float?: boolean; label: ReactNode; name: string; children: (close: () => void) => ReactNode; className?: string; side?: 'left' | 'right' | 'up'; disabled?: boolean; title?: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => { setOpen(false); };
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away, true);
    const pop = box.current?.querySelector<HTMLElement>('.st-pop');
    if (pop) {
      if (float) {
        const place = () => {
          const b = button.current!.getBoundingClientRect(), top = 72; // clear of the page header
          pop.style.maxHeight = `${window.innerHeight - top - 8}px`;
          const h = pop.offsetHeight, below = b.bottom + 4 + h <= window.innerHeight - 8;
          // Under the button, above it, or beside it when it is too tall for either.
          Object.assign(pop.style, { position: 'fixed', right: 'auto', width: 'max-content', left: `${Math.max(8, Math.min(b.left, window.innerWidth - pop.offsetWidth - 8))}px`, top: `${below ? b.bottom + 4 : Math.max(top, b.top - h - 4)}px` });
          if (!below && b.top - h - 4 < top) pop.style.left = `${b.right + 4 + pop.offsetWidth < window.innerWidth ? b.right + 4 : Math.max(8, b.left - pop.offsetWidth - 4)}px`;
        };
        place();
        // Its contents may arrive after it opens.
        const grown = new ResizeObserver(place);
        grown.observe(pop);
        // It stays with its button when the page or the table moves.
        const moved = (e: Event) => { if (!pop.contains(e.target as Node)) place(); };
        window.addEventListener('scroll', moved, true);
        window.addEventListener('resize', place);
        return () => { grown.disconnect(); window.removeEventListener('scroll', moved, true); window.removeEventListener('resize', place); document.removeEventListener('pointerdown', away, true); };
      }
      // Kept on the screen, whichever edge it opens near.
      const r = pop.getBoundingClientRect();
      if (r.right > window.innerWidth - 8) pop.style.transform = `translateX(${window.innerWidth - 8 - r.right}px)`;
      if (r.left < 8) pop.style.transform = `translateX(${8 - r.left}px)`;
      const above = button.current!.getBoundingClientRect().top - 16, below = window.innerHeight - r.top - 12;
      const up = side === 'up' || (r.height > below && above > below);
      if (up) Object.assign(pop.style, { top: 'auto', bottom: 'calc(100% + 6px)' });
      pop.style.maxHeight = `${up ? above : below}px`;
    }
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open, side, float]);
  return (
    <div ref={box} className="st-menu" onKeyDown={(e) => { if (open && e.key === 'Escape') { e.stopPropagation(); close(); button.current?.focus(); } }}>
      <button ref={button} type="button" className={className} aria-expanded={open} aria-haspopup="true" aria-label={name} title={title} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}>{label}</button>
      {open && <div className={'st-pop ' + side} role="group" aria-label={name}>{children(close)}</div>}
    </div>
  );
}

const COMMON = ['#000000', '#ffffff', '#475569', '#dc2626', '#ea580c', '#f5b301', '#15803d', '#0e7490', '#1d4ed8', '#7c3aed', '#db2777', '#fff3a3'];
export function Colour({ name, value, onChange, design, none, children }: { name: string; value?: string; onChange: (c?: string) => void; design?: Design; none?: string; children?: ReactNode }) {
  const now = paint(value, design);
  return (
    <Menu name={name} title={name} className="st-colour" label={<>{children}<i className={now ? '' : 'none'} style={{ background: now }} /></>}>
      {(close) => <>
        <p>Theme colours</p>
        <div className="st-swatches">{TOKENS.map(([t, label]) => <button key={t} type="button" title={label} aria-label={label} aria-pressed={value === '@' + t} style={{ background: paint('@' + t, design) }} onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange('@' + t); close(); }} />)}</div>
        <p>Other colours</p>
        <div className="st-swatches">{COMMON.map((c) => <button key={c} type="button" aria-label={c} aria-pressed={value === c} style={{ background: c }} onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(c); close(); }} />)}</div>
        <label className="st-pick">Choose any colour<input type="color" value={/^#[0-9a-f]{6}$/i.test(now ?? '') ? now : '#5b3fd6'} onChange={(e) => onChange(e.target.value)} /></label>
        {none && <button type="button" className="hw-quiet" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(undefined); close(); }}>{none}</button>}
      </>}
    </Menu>
  );
}

/** Keeps what is being typed until it is a number. */
export function Num({ label, value, onChange, min = -9999, max = 9999, step = 1, suffix }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; suffix?: string }) {
  const [text, setText] = useState<string>();
  const send = () => { if (text !== undefined) { const n = Number(text); if (text.trim() && Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n))); setText(undefined); } };
  return <label className="st-num"><span>{label}</span><input type="number" min={min} max={max} step={step} value={text ?? Math.round(value * 10) / 10} onChange={(e) => { setText(e.target.value); const n = Number(e.target.value); if (e.target.value.trim() && n >= min && n <= max) onChange(n); }} onBlur={send} onKeyDown={(e) => e.key === 'Enter' && send()} />{suffix && <em>{suffix}</em>}</label>;
}
export const Tool = ({ name, on, onClick, children, disabled }: { name: string; on?: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) =>
  <button type="button" className="st-tool" title={name} aria-label={name} aria-pressed={on} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>{children}</button>;
