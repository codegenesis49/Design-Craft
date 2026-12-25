// Preview: the lesson as the class will see it, with clicks, before anyone joins.
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { canvasAt, clicks, type Design } from '../canvas/doc';
import { SlideView } from '../canvas/SlideView';
import { mins, type Block } from '../model';
import { describe, type Briefs } from '../Tasks';
import { BlockContent } from '../ui';

export function Show({ list, design, start, briefs, onClose }: { list: Block[]; design: Design; start: number; briefs: Briefs; onClose: () => void }) {
  const shown = list.filter((b) => !b.settings.hidden);
  const [at, setAt] = useState(() => ({ n: Math.max(0, shown.findIndex((b) => b.id === list[start]?.id)), step: 0 }));
  const b = shown[at.n];
  const c = b?.content.canvas;
  const most = clicks(c);
  const next = () => setAt((x) => { const m = clicks(shown[x.n]?.content.canvas); return x.step < m ? { ...x, step: x.step + 1 } : shown[x.n + 1] ? { n: x.n + 1, step: 0 } : x; });
  const back = () => setAt((x) => (x.step ? { ...x, step: x.step - 1 } : x.n ? { n: x.n - 1, step: clicks(shown[x.n - 1]?.content.canvas) } : x));
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (['ArrowRight', 'PageDown', ' ', 'ArrowDown'].includes(e.key)) next(); else if (['ArrowLeft', 'PageUp', 'ArrowUp'].includes(e.key)) back(); else if (e.key === 'Escape') onClose(); else return;
      e.preventDefault(); e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  });
  if (!b) return null;
  return (
    <div className="st-show" role="dialog" aria-modal="true" aria-label="Preview">
      <div className="st-screen" onClick={next}>{c ? <div style={{ width: `min(100%, calc((100vh - 64px) * ${c.w / c.h}))` }}><SlideView canvas={canvasAt(c, at.step)} design={design} number={at.n + 1} /></div>
        : <div className="ls-board-main"><h1>{b.title}</h1><BlockContent big block={{ ...b, timer: { stages: [], state: 'idle', hidden: true }, show: 'all' }} /></div>}</div>
      <footer className="hw"><button type="button" className="icon-btn" aria-label="Back" onClick={back} disabled={!at.n && !at.step}><ArrowLeft size={20} /></button><button type="button" className="icon-btn" aria-label="Next" onClick={next} disabled={at.n === shown.length - 1 && at.step === most}><ArrowRight size={20} /></button>
        <span>{at.n + 1} of {shown.length}{most > 0 && ` · click ${at.step} of ${most}`} · {mins(b.minutes)}</span>{b.tasks.length > 0 && <span className="st-pupils" title={b.tasks.map((t) => describe(t, briefs).title).join('\n')}>Pupils answer {b.tasks.length} {b.tasks.length === 1 ? 'question' : 'questions'} on their devices</span>}
        <button type="button" className="hw-btn" onClick={onClose}><X size={16} /> Close preview</button></footer>
    </div>
  );
}
