import type { MouseEvent } from 'react';

/** True when the click was on the dimmed page around a pop-up. A pop-up's own
 *  scrollbar and padding also report the pop-up as the target, so the place of
 *  the click decides, not the target alone. */
export function onBackdrop(e: MouseEvent<HTMLElement>): boolean {
  const box = e.currentTarget;
  if (e.target !== box) return false;
  const r = box.getBoundingClientRect();
  // A <dialog> is the pop-up itself: its backdrop is everything outside it.
  if (box instanceof HTMLDialogElement) return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  // Any other element is the backdrop, which may have a scrollbar of its own.
  return e.clientX <= r.left + box.clientLeft + box.clientWidth && e.clientY <= r.top + box.clientTop + box.clientHeight;
}
