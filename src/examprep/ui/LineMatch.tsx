// Reusable "draw a line" matching. A line can be drawn by dragging from a
// term's connector to a description, or by choosing a term and then a
// description (mouse, touch or keyboard: Tab, Enter, Escape). Choosing a
// linked term again and a new description replaces its line; the × button
// removes it. The right-hand column is shown in a shuffled order that is
// fixed for each question, and the stored answer uses each option's stable
// position in the bank item, so the order never affects marking.
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as RPointerEvent,
} from 'react';
import { X } from 'lucide-react';
import { shuffle } from '../support';

export type LineMatchProps = {
  id: string; // seeds the right-column order
  left: string[];
  right: string[];
  value: Record<string, number>; // left index -> right index
  onChange: (v: Record<string, number>) => void;
  /** Several terms may link to the same description. */
  many?: boolean;
  locked?: boolean;
  /** After submission: the correct right index for each left index. */
  answer?: number[];
  leftLabel?: string;
  rightLabel?: string;
};

type Seg = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  key: string;
  cls: string;
};

export function LineMatch(p: LineMatchProps) {
  const { value: v } = p;
  const [active, setActive] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ l: number; x: number; y: number } | null>(
    null,
  );
  const wrap = useRef<HTMLDivElement>(null);
  const [segs, setSegs] = useState<Seg[]>([]);
  const order = useMemo(
    () =>
      shuffle(
        p.right.map((_, i) => i),
        p.id + ':right',
      ),
    [p.id, p.right],
  );

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const draw = () => {
      const box = el.getBoundingClientRect();
      const at = (l: number, r: number, key: string, cls: string) => {
        const a = el.querySelector(`[data-left="${l}"] .ep-lm-dot`);
        const b = el.querySelector(`[data-right="${r}"]`);
        if (!a || !b) return null;
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return {
          x1: ra.left + ra.width / 2 - box.left,
          y1: ra.top + ra.height / 2 - box.top,
          x2: rb.left - box.left,
          y2: rb.top + rb.height / 2 - box.top,
          key,
          cls,
        };
      };
      const out: Seg[] = [];
      for (const [k, r] of Object.entries(v)) {
        const l = Number(k);
        const cls = p.answer ? (p.answer[l] === r ? 'good' : 'bad') : '';
        const s = at(l, r, 'l' + k, cls);
        if (s) out.push(s);
      }
      // Show the correct line for any term linked wrongly or not at all.
      if (p.answer)
        p.answer.forEach((r, l) => {
          if (v[l] === r) return;
          const s = at(l, r, 'a' + l, 'answer');
          if (s) out.push(s);
        });
      setSegs(out);
    };
    draw();
    const ro = new ResizeObserver(draw);
    // A line of text that wraps moves the boxes without resizing the whole
    // area, and so does a web font that arrives late.
    ro.observe(el);
    el.querySelectorAll('.ep-match-item, .ep-match-col').forEach((x) => ro.observe(x));
    let live = true;
    void document.fonts?.ready?.then(() => live && draw());
    window.addEventListener('resize', draw);
    return () => {
      live = false;
      ro.disconnect();
      window.removeEventListener('resize', draw);
    };
  }, [v, p.answer, order]);

  const link = (l: number, r: number) => {
    const next: Record<string, number> = {};
    for (const [k, x] of Object.entries(v))
      if (Number(k) !== l && (p.many || x !== r)) next[k] = x;
    next[l] = r;
    p.onChange(next);
    setActive(null);
  };
  const unlink = (l: number) => {
    const next = { ...v };
    delete next[l];
    p.onChange(next);
  };

  // Dragging a connector from a term.
  const startDrag = (l: number, e: RPointerEvent) => {
    if (p.locked) return;
    e.preventDefault();
    const box = wrap.current!.getBoundingClientRect();
    setActive(l);
    setDrag({ l, x: e.clientX - box.left, y: e.clientY - box.top });
    const move = (ev: PointerEvent) =>
      setDrag({ l, x: ev.clientX - box.left, y: ev.clientY - box.top });
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setDrag(null);
      const hit = document
        .elementFromPoint(ev.clientX, ev.clientY)
        ?.closest<HTMLElement>('[data-right]');
      if (hit && wrap.current?.contains(hit))
        link(l, Number(hit.dataset.right));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const dragFrom =
    drag && wrap.current?.querySelector(`[data-left="${drag.l}"] .ep-lm-dot`);
  let live: Seg | null = null;
  if (drag && dragFrom && wrap.current) {
    const box = wrap.current.getBoundingClientRect();
    const ra = dragFrom.getBoundingClientRect();
    live = {
      x1: ra.left + ra.width / 2 - box.left,
      y1: ra.top + ra.height / 2 - box.top,
      x2: drag.x,
      y2: drag.y,
      key: 'drag',
      cls: 'drag',
    };
  }

  return (
    <div
      className={'ep-match ep-lm' + (drag ? ' dragging' : '')}
      ref={wrap}
      onKeyDown={(e) => e.key === 'Escape' && setActive(null)}
    >
      <p className="ep-tick-note" aria-live="polite">
        {p.locked
          ? p.answer
            ? 'Green lines are correct. Dashed lines show the right answer.'
            : ''
          : active === null
            ? 'Drag from a dot to a description, or choose a term and then a description.'
            : `Now choose the description for “${p.left[active]}”. Press Escape to cancel.`}
      </p>
      <svg className="ep-match-lines" aria-hidden="true">
        {[...segs, ...(live ? [live] : [])].map((s) => (
          <line
            key={s.key}
            x1={s.x1}
            y1={s.y1}
            x2={s.x2}
            y2={s.y2}
            className={s.cls}
          />
        ))}
      </svg>
      <ul className="ep-match-col" aria-label={p.leftLabel ?? 'Terms'}>
        {p.left.map((l, i) => {
          const linked = v[i] !== undefined;
          return (
            <li key={i} data-left={i} className="ep-lm-left">
              <button
                type="button"
                disabled={p.locked}
                aria-pressed={active === i}
                className={
                  'ep-match-item ' +
                  (active === i ? 'active ' : '') +
                  (linked ? 'linked' : '')
                }
                onClick={() => setActive(active === i ? null : i)}
              >
                {l}
                {linked && (
                  <span className="ep-sr"> linked to {p.right[v[i]]}</span>
                )}
              </button>
              <span
                className={'ep-lm-dot' + (linked ? ' on' : '')}
                onPointerDown={(e) => startDrag(i, e)}
                aria-hidden="true"
              />
              {linked && !p.locked && (
                <button
                  type="button"
                  className="ep-lm-remove"
                  aria-label={`Remove the line from ${l}`}
                  onClick={() => unlink(i)}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <ul className="ep-match-col" aria-label={p.rightLabel ?? 'Descriptions'}>
        {order.map((j) => {
          const used = Object.values(v).includes(j);
          return (
            <li key={j}>
              <button
                type="button"
                data-right={j}
                disabled={p.locked || (active === null && !drag)}
                className={'ep-match-item right ' + (used ? 'linked' : '')}
                onClick={() => active !== null && link(active, j)}
              >
                {p.right[j]}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
