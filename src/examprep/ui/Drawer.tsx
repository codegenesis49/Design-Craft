import { onBackdrop } from '../../shared/backdrop';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import './help.css';

/** A panel at the side of the page. Focus goes back to where it was on closing. */
export function Drawer({ title, onClose, back = 'Back to the question', children }: { title: string; onClose: () => void; back?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const head = useId();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const d = ref.current!;
    const before = document.activeElement as HTMLElement | null;
    if (d.showModal) d.showModal();
    else d.setAttribute('open', '');
    return () => {
      d.close?.();
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="ep-drawer"
      aria-labelledby={head}
      onCancel={(e) => {
        e.preventDefault();
        close.current();
      }}
      onClick={(e) => onBackdrop(e) && close.current()}
    >
      <header>
        <h2 id={head}>{title}</h2>
        <button type="button" className="ep-btn small" onClick={() => close.current()}>
          <X size={18} aria-hidden="true" /> {back}
        </button>
      </header>
      <div className="ep-drawer-body" tabIndex={0} role="region" aria-label={title}>{children}</div>
    </dialog>
  );
}
