// The small information button beside a technical word. Definitions come from
// the shared terminology list, so one correction reaches every page.
import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info, X } from 'lucide-react';
import { termFor, type Term } from '../content/learning';

type Known = { terms: Term[]; onOpen?: () => void };
/** Terms that may be explained here. Empty: no buttons. */
export const TermsCtx = createContext<Known>({ terms: [] });

export function TermInfo({ term }: { term: Term }) {
  const { onOpen } = useContext(TermsCtx);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    if (!open || !button.current) return setAt(null);
    const b = button.current.getBoundingClientRect();
    const w = Math.min(320, window.innerWidth - 24);
    const h = box.current?.offsetHeight ?? 140;
    setAt({
      left: Math.max(12, Math.min(b.left + b.width / 2 - w / 2, window.innerWidth - w - 12)),
      top: b.bottom + h + 12 > window.innerHeight ? Math.max(12, b.top - h - 8) : b.bottom + 8,
    });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const shut = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        button.current?.focus();
      } else if (e.target instanceof Node && (box.current?.contains(e.target) || button.current?.contains(e.target))) return;
      setOpen(false);
    };
    document.addEventListener('keydown', shut, true);
    document.addEventListener('pointerdown', shut);
    window.addEventListener('scroll', shut, true);
    window.addEventListener('resize', shut);
    return () => {
      document.removeEventListener('keydown', shut, true);
      document.removeEventListener('pointerdown', shut);
      window.removeEventListener('scroll', shut, true);
      window.removeEventListener('resize', shut);
    };
  }, [open]);
  return (
    <>
      <button
        ref={button}
        type="button"
        className="ep-term"
        aria-label={`What does “${term.term}” mean?`}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={(e) => {
          e.stopPropagation();
          if (!open) onOpen?.();
          setOpen(!open);
        }}
      >
        <Info size={17} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div ref={box} id={id} className="ep-term-box" role="note" style={at ? at : { visibility: 'hidden', left: 0, top: 0 }}>
            <button type="button" className="ep-term-x" aria-label="Close" onClick={() => { setOpen(false); button.current?.focus(); }}>
              <X size={15} aria-hidden="true" />
            </button>
            <TermText term={term} />
          </div>,
          // A dialog on top of the page needs the box inside it to be seen.
          button.current?.closest('dialog') ?? button.current?.closest('.ep-app') ?? document.body,
        )}
    </>
  );
}

export function TermText({ term }: { term: Term }) {
  return (
    <>
      <strong>{term.term}</strong>
      <p>{term.definition}</p>
      {term.example && <p className="ep-term-eg">Example: {term.example}</p>}
    </>
  );
}

/** The button for a heading, if the heading is a known term. */
export function HeadingInfo({ text }: { text: string }) {
  const { terms } = useContext(TermsCtx);
  const term = termFor(text, terms);
  return term ? <TermInfo term={term} /> : null;
}
