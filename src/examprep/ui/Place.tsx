// Word bank and drop slots. Every drag action has a keyboard and click
// equivalent: select a card (Enter/Space or click), then choose a slot.
import { createContext, useContext, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

type Ctx = {
  selected: string | null;
  select: (t: string | null) => void;
  disabled: boolean;
};
const PlaceCtx = createContext<Ctx>({
  selected: null,
  select: () => {},
  disabled: false,
});

export function Placement({
  children,
  disabled = false,
}: {
  children: ReactNode;
  disabled?: boolean;
}) {
  const [selected, select] = useState<string | null>(null);
  return (
    <PlaceCtx.Provider
      value={{ selected: disabled ? null : selected, select, disabled }}
    >
      {children}
      <p className="ep-sr" aria-live="polite">
        {selected ? `Selected ${selected}. Now choose where to place it.` : ''}
      </p>
    </PlaceCtx.Provider>
  );
}
export const usePlacement = () => useContext(PlaceCtx);

export function Chip({
  token,
  used = false,
}: {
  token: string;
  used?: boolean;
}) {
  const { selected, select, disabled } = usePlacement();
  const on = selected === token;
  return (
    <button
      type="button"
      className={'ep-chip' + (on ? ' on' : '') + (used ? ' used' : '')}
      aria-pressed={on}
      disabled={disabled}
      draggable={!disabled}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', token);
        select(token);
      }}
      onClick={() => select(on ? null : token)}
    >
      {token}
    </button>
  );
}

export function Bank({
  tokens,
  used = [],
  label = 'Word bank',
  onReturn,
}: {
  tokens: string[];
  used?: string[];
  label?: string;
  onReturn?: (t: string) => void;
}) {
  const { disabled } = usePlacement();
  return (
    <div
      className="ep-bank"
      role="group"
      aria-label={label}
      onDragOver={(e) => onReturn && e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const t = e.dataTransfer.getData('text/plain');
        if (t && onReturn && !disabled) onReturn(t);
      }}
    >
      <span className="ep-bank-label">{label}</span>
      <div className="ep-bank-chips">
        {tokens.map((t) => (
          <Chip key={t} token={t} used={used.includes(t)} />
        ))}
        {!tokens.length && <span className="ep-muted">All placed</span>}
      </div>
    </div>
  );
}

/** A slot that holds one token. */
export function Slot({
  value,
  onPlace,
  onClear,
  label,
  status,
  wide = false,
}: {
  value?: string;
  onPlace: (t: string) => void;
  onClear: () => void;
  label: string;
  status?: boolean | null;
  wide?: boolean;
}) {
  const { selected, select, disabled } = usePlacement();
  const [over, setOver] = useState(false);
  return (
    <span
      className={
        'ep-slot' +
        (value ? ' filled' : '') +
        (over ? ' over' : '') +
        (wide ? ' wide' : '') +
        (status === true ? ' good' : status === false ? ' bad' : '')
      }
      onDragOver={(e) => {
        if (disabled) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const t = e.dataTransfer.getData('text/plain');
        if (t && !disabled) {
          onPlace(t);
          select(null);
        }
      }}
    >
      <button
        type="button"
        className="ep-slot-btn"
        disabled={disabled || (!selected && !value)}
        aria-label={
          value
            ? `${label}: ${value}. ${selected ? 'Replace with ' + selected : 'Select a word to replace it'}`
            : `${label}: empty${selected ? '. Place ' + selected + ' here' : ''}`
        }
        onClick={() => {
          if (selected) {
            onPlace(selected);
            select(null);
          }
        }}
      >
        {value || (selected ? 'Place here' : 'Empty')}
      </button>
      {value && !disabled && (
        <button
          type="button"
          className="ep-slot-clear"
          aria-label={`Remove ${value} from ${label}`}
          onClick={onClear}
        >
          <X size={14} />
        </button>
      )}
    </span>
  );
}

/** A picture that takes a name dropped or placed anywhere on it. The slot
 *  inside it does the same job from the keyboard. */
export function DropArea({ children, onPlace, status }: { children: ReactNode; onPlace: (t: string) => void; status?: boolean | null }) {
  const { selected, select, disabled } = usePlacement();
  const [over, setOver] = useState(false);
  return (
    <li
      className={'ep-drop' + (over ? ' over' : '') + (selected ? ' ready' : '') + (status === true ? ' good' : status === false ? ' bad' : '')}
      onDragOver={(e) => {
        if (disabled) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        setOver(false);
        if (e.defaultPrevented) return; // dropped on the slot itself
        e.preventDefault();
        const t = e.dataTransfer.getData('text/plain');
        if (t && !disabled) {
          onPlace(t);
          select(null);
        }
      }}
      onClick={(e) => {
        if (!selected || (e.target as HTMLElement).closest('button, dialog')) return;
        onPlace(selected);
        select(null);
      }}
    >
      {children}
    </li>
  );
}

/** A zone that holds many tokens (categories, mind-map branches). */
export function Zone({
  title,
  tokens,
  onPlace,
  onRemove,
  status,
  className = '',
  colour,
  locked = [],
  info,
}: {
  title: ReactNode;
  /** An information button beside the title. */
  info?: ReactNode;
  tokens: string[];
  onPlace: (t: string) => void;
  onRemove: (t: string) => void;
  status?: (t: string) => boolean | null;
  className?: string;
  colour?: string;
  locked?: string[];
}) {
  const { selected, select, disabled } = usePlacement();
  const [over, setOver] = useState(false);
  return (
    <div
      className={'ep-zone ' + className + (over ? ' over' : '')}
      style={colour ? ({ '--zone': colour } as React.CSSProperties) : undefined}
      onDragOver={(e) => {
        if (disabled) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const t = e.dataTransfer.getData('text/plain');
        if (t && !disabled && !locked.includes(t)) {
          onPlace(t);
          select(null);
        }
      }}
    >
      <button
        type="button"
        className="ep-zone-head"
        disabled={disabled || !selected}
        aria-label={
          selected
            ? `Place ${selected} in ${typeof title === 'string' ? title : 'this group'}`
            : undefined
        }
        onClick={() => {
          if (selected) {
            onPlace(selected);
            select(null);
          }
        }}
      >
        {title}
        {selected && !disabled && (
          <span className="ep-zone-hint">Place here</span>
        )}
      </button>
      {info && <span className="ep-zone-info">{info}</span>}
      <div className="ep-zone-body">
        {tokens.map((t) => {
          const st = status?.(t);
          const isLocked = locked.includes(t);
          return (
            <span
              key={t}
              className={
                'ep-placed' +
                (st === true ? ' good' : st === false ? ' bad' : '') +
                (isLocked ? ' locked' : '')
              }
            >
              {isLocked ? (
                <span className="ep-placed-text">{t}</span>
              ) : (
                <button
                  type="button"
                  className="ep-placed-text"
                  draggable={!disabled}
                  disabled={disabled}
                  aria-pressed={selected === t}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', t);
                    select(t);
                  }}
                  onClick={() => select(selected === t ? null : t)}
                >
                  {st === true ? '✓ ' : st === false ? '✗ ' : ''}
                  {t}
                </button>
              )}
              {!disabled && !isLocked && (
                <button
                  type="button"
                  className="ep-slot-clear"
                  aria-label={`Return ${t} to the word bank`}
                  onClick={() => onRemove(t)}
                >
                  <X size={13} />
                </button>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}
