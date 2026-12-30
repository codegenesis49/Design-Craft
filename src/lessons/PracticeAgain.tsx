// Practice after an assessment: new questions like the ones that lost marks, or
// those same questions again. Nothing here is sent anywhere, so the mark the
// teacher sees cannot change.
import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { useLearning } from '../learning/session';
import { findItems, getItem } from '../examprep/bank';
import { useQuestionBank } from '../examprep/content/remote';
import { useMember } from '../examprep/content/load';
import { toggle } from '../examprep/store';
import type { Context, Item } from '../examprep/types';
import { Player, type Slot } from '../examprep/ui/Player';
import { similar, type Question } from './paper';

export type PracticeKind = 'similar' | 'retry';

export function PracticeAgain({ kind, title, questions, missed, contexts, onExit }: { kind: PracticeKind; title: string; questions: Question[]; missed: Question[]; contexts: Record<string, Context>; onExit: () => void }) {
  const { client } = useLearning();
  const status = useQuestionBank(client);
  const member = useMember();
  // The list stays as it was when practice opened.
  const [first] = useState(missed);
  const set = useMemo(() => {
    const own = new Map(first.filter((q) => q.task.shown).map((q) => [q.id, q.item]));
    if (kind === 'retry') return { ids: [...own.keys()], own, repeats: 0 };
    if (status === 'loading') return null;
    const bank = [...new Set(first.map((q) => q.item.qualification))].flatMap((qualification) => findItems({ qualification })).filter((i) => member || i.sample);
    const list = similar(first.map((q) => q.item), bank, questions.map((q) => q.id)).filter((x) => !x.repeat || own.has(x.id));
    return { ids: list.map((x) => x.id), own, repeats: list.filter((x) => x.repeat).length };
  }, [kind, status, first, member, questions]);
  const [slots, setSlots] = useState<Record<string, Slot>>({});
  const [flags, setFlags] = useState<string[]>([]);
  if (!set) return <p className="ep-empty" role="status">Finding questions like the ones you missed…</p>;
  if (!set.ids.length) return <div className="ep-empty"><p>There are no questions like these in the question bank yet.</p><button type="button" className="ep-btn" onClick={onExit}><X size={16} aria-hidden="true" /> Back to my results</button></div>;
  // A repeated question keeps the wording it had in the assessment.
  const swap: Record<string, Item> = Object.fromEntries(set.own);
  const all = set.ids.every((id) => set.own.has(id));
  return (
    <Player
      title={`Practice · ${title}`}
      ids={set.ids}
      swap={swap}
      items={all ? set.ids.map((id) => swap[id]) : undefined}
      contexts={all ? contexts : undefined}
      mode="practice"
      support="reduced"
      get={(id) => slots[id]}
      set={(id, s) => setSlots((x) => ({ ...x, [id]: s }))}
      flags={flags}
      onFlag={(id) => setFlags((f) => toggle(f, id))}
      onExit={onExit}
      exitLabel="Back to my results"
      note={(id) => (kind === 'similar' && set.own.has(id) && !getItem(id)?.stub ? <p className="ep-note">There is no other question like this one yet, so here it is again.</p> : null)}
    />
  );
}
