// "View" menu in the top bar: the settings that used to be spread over the
// header, the device library and the simulation console.

import { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';

export type Size = 'S' | 'M' | 'L';
const sizes: [Size, string][] = [
  ['S', 'Small'],
  ['M', 'Medium'],
  ['L', 'Large'],
];

export default function ViewMenu({
  size,
  setSize,
  options,
}: {
  size: Size;
  setSize: (s: Size) => void;
  options: {
    label: string;
    help: string;
    checked: boolean;
    disabled?: boolean;
    onChange: (on: boolean) => void;
  }[];
}) {
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!host.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div className="nc-view" ref={host}>
      <button
        ref={button}
        className="nc-btn nc-btn-icon"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <SlidersHorizontal size={16} aria-hidden="true" />
        View
      </button>
      {open && (
        <div className="nc-view-menu" role="group" aria-label="View options">
          <div className="nc-view-size">
            <span>Device size</span>
            <div className="nc-seg" role="radiogroup" aria-label="Device size">
              {sizes.map(([id, label]) => (
                <button
                  key={id}
                  role="radio"
                  aria-checked={size === id}
                  aria-label={`${label} devices`}
                  className={size === id ? 'nc-seg-on' : ''}
                  onClick={() => setSize(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {options.map((o) => (
            <div key={o.label} className="nc-view-option">
              <label>
                <input
                  type="checkbox"
                  checked={o.checked}
                  disabled={o.disabled}
                  onChange={(e) => o.onChange(e.target.checked)}
                />
                {o.label}
              </label>
              <small>{o.help}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
