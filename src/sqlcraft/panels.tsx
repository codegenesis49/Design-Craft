import { useState, useRef, type PointerEvent } from 'react';
import { Type, Hash, CalendarDays, ToggleLeft, Braces } from 'lucide-react';
import { usePreference } from './preferences';
export const typeIcons = {
  INTEGER: Hash,
  REAL: Hash,
  TEXT: Type,
  DATE: CalendarDays,
  BOOLEAN: ToggleLeft,
  BLOB: Braces,
};
export const panes = ['Explorer', 'Editor', 'Results'] as const;
const validWidths = (value: unknown): value is number[] =>
  Array.isArray(value) &&
  value.length === 2 &&
  value.every((n) => typeof n === 'number' && n >= 18) &&
  value[0] + value[1] <= 74;

export function usePanels() {
  const [panel, setPanel] = useState<(typeof panes)[number]>('Editor');
  const [expanded, setExpanded] = useState<'Editor' | 'Results'>();
  const [widths, setWidths] = usePreference(
    'sqlcraft.panel-widths.v2',
    [22, 39],
    validWidths,
  );
  const grid = useRef<HTMLDivElement>(null);
  function resize(index: number, delta: number, start = widths) {
    const max = index === 0 ? start[0] + start[1] - 18 : 74 - start[0];
    const next = Math.min(max, Math.max(18, start[index] + delta));
    setWidths(
      index === 0 ? [next, start[0] + start[1] - next] : [start[0], next],
    );
  }

  function beginResize(event: PointerEvent<HTMLDivElement>, index: number) {
    const divider = event.currentTarget;
    const start = event.clientX;
    const pixels = grid.current?.clientWidth ?? 1;
    divider.setPointerCapture(event.pointerId);
    divider.onpointermove = (movement) =>
      resize(index, (100 * (movement.clientX - start)) / pixels, widths);
    divider.onlostpointercapture = () => {
      divider.onpointermove = null;
    };
  }

  function divider(index: number) {
    return (
      <div
        className="sql-divider"
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label={
          index === 0 ? 'Resize database explorer' : 'Resize results viewer'
        }
        aria-valuemin={18}
        aria-valuemax={
          index === 0 ? widths[0] + widths[1] - 18 : 74 - widths[0]
        }
        aria-valuenow={Math.round(widths[index])}
        onPointerDown={(event) => beginResize(event, index)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          resize(index, event.key === 'ArrowLeft' ? -2 : 2);
        }}
      />
    );
  }

  return { panel, setPanel, expanded, setExpanded, widths, grid, divider };
}
