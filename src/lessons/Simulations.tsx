// A simulation opens over the lesson and closes back to the same place. A lab
// of the site opens in its own page; Back in the browser returns to the lesson.
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ExternalLink, Play, X } from 'lucide-react';
import type { Simulation } from './simulationList';

export function Simulations({ list, level = 3 }: { list: Simulation[]; level?: 2 | 3 }) {
  const [open, setOpen] = useState<Simulation>();
  if (!list.length) return null;
  const H = `h${level}` as 'h3';
  return (
    <section className="ls-sims no-print" aria-label="Simulations">
      <H>{list.length === 1 ? 'Try the simulation' : 'Try the simulations'}</H>
      <ul>{list.map((s) => (
        <li key={s.id}><b>{s.title}</b><p>{s.about}</p>
          {s.url.startsWith('#') ? <a className="hw-btn primary" href={s.url}>Open the lab<span className="sr-only"> {s.title}</span> <ArrowRight size={16} aria-hidden="true" /></a>
            : <button type="button" className="hw-btn primary" onClick={() => setOpen(s)}><Play size={16} aria-hidden="true" /> Open<span className="sr-only"> {s.title}</span></button>}<small>About {s.minutes} minutes{s.laptop && '. Use a laptop or computer.'}</small></li>
      ))}</ul>
      {open && <Stage s={open} onClose={() => setOpen(undefined)} />}
    </section>
  );
}

function Stage({ s, onClose }: { s: Simulation; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (d.showModal) d.showModal();
    else d.setAttribute('open', '');
    return () => d.close?.();
  }, []);
  return (
    // Its keys are its own: the arrows must not also turn the lesson's page.
    <dialog ref={ref} className="ls-show ls-stage own-scale" aria-label={s.title} onKeyDown={(e) => e.stopPropagation()} onCancel={(e) => { e.preventDefault(); e.stopPropagation(); onClose(); }}>
      <header>
        <button type="button" className="hw-btn primary" onClick={onClose}><X size={18} aria-hidden="true" /> Back to the lesson</button>
        <b>{s.title}</b>
        <a className="hw-btn" href={s.url} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true" /> New tab</a>
      </header>
      <iframe src={s.url} title={s.title} allow="fullscreen" />
    </dialog>
  );
}
