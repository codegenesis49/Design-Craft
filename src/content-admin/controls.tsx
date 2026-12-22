// Form controls shared by the editors.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { Status } from './api';
import { STATUS_LABEL } from './api';

type Base = { label: string; hint?: string; wide?: boolean };

function Field({
  label,
  hint,
  wide,
  children,
}: Base & { children: (id: string, hintId?: string) => ReactNode }) {
  const id = useId();
  return (
    <div className={'ca-field' + (wide ? ' wide' : '')}>
      <label htmlFor={id}>{label}</label>
      {children(id, hint ? id + 'h' : undefined)}
      {hint && <small id={id + 'h'}>{hint}</small>}
    </div>
  );
}

export function Text(
  p: Base & {
    value?: string;
    onChange: (v: string) => void;
    readOnly?: boolean;
    placeholder?: string;
  },
) {
  return (
    <Field {...p}>
      {(id, h) => (
        <input
          id={id}
          aria-describedby={h}
          value={p.value ?? ''}
          readOnly={p.readOnly}
          placeholder={p.placeholder}
          onChange={(e) => p.onChange(e.target.value)}
        />
      )}
    </Field>
  );
}

export function Area(
  p: Base & {
    value?: string;
    onChange: (v: string) => void;
    rows?: number;
    code?: boolean;
  },
) {
  return (
    <Field {...p} wide>
      {(id, h) => (
        <textarea
          id={id}
          aria-describedby={h}
          className={p.code ? 'ca-code' : undefined}
          spellCheck={!p.code}
          rows={p.rows ?? 3}
          value={p.value ?? ''}
          onChange={(e) => p.onChange(e.target.value)}
        />
      )}
    </Field>
  );
}

export function Num(
  p: Base & {
    value?: number;
    onChange: (v: number) => void;
    min?: number;
    max?: number;
  },
) {
  const [text, setText] = useState(String(p.value ?? ''));
  useEffect(() => {
    setText((t) =>
      Number(t) === p.value && t !== '' ? t : String(p.value ?? ''),
    );
  }, [p.value]);
  return (
    <Field {...p}>
      {(id, h) => (
        <input
          id={id}
          type="number"
          aria-describedby={h}
          min={p.min ?? 0}
          max={p.max ?? 300}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const n = Number(e.target.value);
            if (e.target.value !== '' && Number.isInteger(n)) p.onChange(n);
          }}
          onBlur={() => setText(String(p.value ?? ''))}
        />
      )}
    </Field>
  );
}

export function Select(
  p: Base & {
    value?: string;
    onChange: (v: string) => void;
    options: [value: string, label: string][];
    none?: string;
  },
) {
  return (
    <Field {...p}>
      {(id, h) => (
        <select
          id={id}
          aria-describedby={h}
          value={p.value ?? ''}
          onChange={(e) => p.onChange(e.target.value)}
        >
          {p.none !== undefined && <option value="">{p.none}</option>}
          {p.options.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

export function Check(p: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="ca-check">
      <input
        type="checkbox"
        checked={p.checked}
        onChange={(e) => p.onChange(e.target.checked)}
      />
      {p.label}
    </label>
  );
}

/**
 * A list typed one entry per line. The text on screen is kept as typed, so
 * blank lines and trailing spaces do not jump while writing.
 */
export function Lines<T>(
  p: Base & {
    value: T[];
    onChange: (v: T[]) => void;
    rows?: number;
    read: (line: string) => T;
    write: (v: T) => string;
  },
) {
  const parse = (t: string) =>
    t
      .split('\n')
      .filter((l) => l.trim())
      .map((l) => p.read(l.trim()));
  const joined = p.value.map(p.write).join('\n');
  const [text, setText] = useState(joined);
  useEffect(() => {
    setText((t) => (parse(t).map(p.write).join('\n') === joined ? t : joined));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joined]);
  return (
    <Area
      {...p}
      value={text}
      onChange={(t) => {
        setText(t);
        p.onChange(parse(t));
      }}
    />
  );
}
export const plain = { read: (s: string) => s, write: (s: string) => s };
/** "router | network router": one answer and its accepted variations. */
export const variations = {
  read: (s: string) =>
    s
      .split('|')
      .map((x) => x.trim())
      .filter(Boolean),
  write: (v: string[]) => v.join(' | '),
};

export function StatusPill({ status }: { status: Status }) {
  return <span className={'ca-pill ' + status}>{STATUS_LABEL[status]}</span>;
}

/** A modal panel. The browser's dialog keeps the focus inside it. */
export function Modal({
  title,
  onClose,
  children,
  full,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  full?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal?.();
    return () => d?.close?.();
  }, []);
  return (
    <dialog
      ref={ref}
      className={'ca-modal' + (full ? ' full' : '')}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {!full && (
        <header>
          <h2>{title}</h2>
          <button className="ep-btn ghost small" onClick={onClose}>
            <X size={18} aria-hidden="true" /> Close
          </button>
        </header>
      )}
      {children}
    </dialog>
  );
}

let unsaved = 0; // editors with unsaved work
/** Warns before the page closes, or another tab opens, with unsaved work. */
export function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    unsaved++;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', stop);
    return () => {
      unsaved--;
      window.removeEventListener('beforeunload', stop);
    };
  }, [dirty]);
}
export const discard = (dirty: boolean) =>
  !dirty || window.confirm('Leave without saving your changes?');
export const mayLeave = () => discard(unsaved > 0);

/** No typing while a save is running: the reply would overwrite it. */
export const locked = (busy: boolean) =>
  (busy ? { inert: '', 'aria-busy': true } : {}) as object;
