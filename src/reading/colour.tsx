import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Palette } from 'lucide-react';
import './colour.css';

// One page colour for the whole site. It is a reading need, not project work,
// so it is kept per device and applies before anyone signs in.
export const tints = [
  ['cream', 'Cream'],
  ['blue', 'Blue'],
  ['green', 'Green'],
  ['grey', 'Grey'],
  ['white', 'White'],
] as const;
export type Tint = (typeof tints)[number][0];

const KEY = 'itcraft.tint';
const listeners = new Set<() => void>();
const isTint = (v: unknown): v is Tint => tints.some(([id]) => id === v);

function stored(): Tint | null {
  try {
    const v = localStorage.getItem(KEY);
    if (isTint(v)) return v;
    // IoTCraft had its own background setting before this one.
    const iot = JSON.parse(
      localStorage.getItem('itcraft.iotcraft.prefs.v1') || 'null',
    )?.tint;
    return isTint(iot) && iot !== 'cream' ? iot : null;
  } catch {
    return null;
  }
}

let chosen = stored();
let usual: Tint = 'cream';
function apply() {
  if (typeof document === 'undefined') return; // imported by a non-browser test
  document.documentElement.dataset.tint = chosen ?? usual;
  listeners.forEach((l) => l());
}
apply();
// Other open tabs follow a change straight away.
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY && e.key !== null) return;
    chosen = stored();
    apply();
  });

/** The colour of pages nobody has chosen a colour for. */
function setUsualTint(tint: Tint) {
  usual = tint;
  apply();
}

/** Pages for teachers are white unless this person has chosen a colour. */
export function useWhitePages(on: boolean) {
  useEffect(() => {
    if (!on) return;
    setUsualTint('white');
    return () => setUsualTint('cream');
  }, [on]);
}

export function setTint(tint: Tint) {
  chosen = tint;
  try {
    localStorage.setItem(KEY, tint);
  } catch {
    /* the colour still applies until the page closes */
  }
  apply();
}

/** Carries over a tool's older setting, unless a site colour is already chosen. */
export function adoptTint(tint: unknown) {
  if (!chosen && isTint(tint) && tint !== 'cream') setTint(tint);
}

export const useTint = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => chosen ?? usual,
  );

/** The current light card or page colour, for places that cannot use CSS variables. */
export const tintValue = (name: 'page' | 'card') =>
  getComputedStyle(document.documentElement)
    .getPropertyValue(`--tint-${name}`)
    .trim() || '#ffffff';

/** Header button that opens the page colours. Colours are for light mode, so
    picking one calls onPick, where a tool in dark mode switches to light. */
export function ColourMenu({
  className = 'icon-btn',
  dark = false,
  onPick,
  size = 20,
}: {
  className?: string;
  dark?: boolean;
  onPick?: () => void;
  size?: number;
}) {
  const tint = useTint();
  const [at, setAt] = useState<{ top: number; right: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const open = at !== null;
  useEffect(() => {
    if (!open) return;
    (
      menu.current?.querySelector<HTMLElement>('[aria-pressed="true"]') ??
      menu.current?.querySelector('button')
    )?.focus();
    const outside = (e: Event) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !button.current?.contains(t))
        setAt(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setAt(null);
      button.current?.focus();
    };
    const close = () => setAt(null);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', key);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', key);
      window.removeEventListener('resize', close);
    };
  }, [open]);
  function toggle() {
    if (open) return setAt(null);
    const r = button.current!.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    setAt({
      top: r.bottom + 6,
      right: Math.max(8, Math.min(width - r.right, width - 188)),
    });
  }
  return (
    <>
      <button
        ref={button}
        type="button"
        className={className}
        aria-label="Page colour"
        title="Page colour"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={toggle}
      >
        <Palette size={size} />
      </button>
      {at &&
        createPortal(
          <div
            ref={menu}
            className="tint-menu"
            role="group"
            aria-label="Page colour"
            style={at}
          >
            <p>Page colour</p>
            {tints.map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={!dark && tint === id}
                onClick={() => {
                  setTint(id);
                  if (dark) onPick?.();
                }}
              >
                <span data-swatch={id} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
