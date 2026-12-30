// The questions as students see them online, one at a time, before the
// assessment is set. Nothing typed here is kept.
import { useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { Bank } from '../../lessons/api';
import { hasAnswer, TaskPreview } from '../../lessons/Tasks';
import { Dialog } from '../../lessons/ui';
import type { Sheet } from '../sheet';
import { nameOf } from './Sections';

export function Look({ sheet, bank, labels, start, drawing, onClose }: { sheet: Sheet; bank?: Bank; labels: Map<string, string>; start: string; /** What to show for a task that is only on paper. */ drawing: (id?: string) => ReactNode; onClose: () => void }) {
  const all = sheet.parts.flatMap((p, i) => p.lines.map((l) => ({ l, p, name: nameOf(p, i) })));
  const [key, setKey] = useState(start), [shown, setShown] = useState(false);
  const at = Math.max(0, all.findIndex((x) => x.l.key === key)), now = all[at];
  if (!now) return null;
  const go = (n: number) => { setKey(all[n].l.key); setShown(false); };
  const { l } = now, paper = drawing('question' in l.task ? l.task.question : undefined);
  const steps = <p className="pb-steps"><button type="button" className="hw-btn" disabled={!at} onClick={() => go(at - 1)}><ArrowLeft size={16} /> Previous</button><span role="status">{at + 1} of {all.length}</span><button type="button" className="hw-btn" disabled={at === all.length - 1} onClick={() => go(at + 1)}>Next <ArrowRight size={16} /></button></p>;
  return (
    <Dialog title="Preview" wide onClose={onClose}>
      {steps}
      <p><b>Question {labels.get(l.key) ?? at + 1}</b>{sheet.parts.length > 1 && ` · ${now.name}`}</p>
      {now.p.intro && now.p.lines[0] === l && <p className="ls-soft">{now.p.intro}</p>}
      <div className="own-scale pb-look" key={l.key}>{paper ?? <TaskPreview task={l.task} bank={bank} shown={shown} />}</div>
      {!paper && hasAnswer(l.task) && <p><button type="button" className="hw-btn" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? 'Hide the answer' : 'Show the answer'}</button></p>}
    </Dialog>
  );
}
