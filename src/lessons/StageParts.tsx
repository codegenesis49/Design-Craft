// What the teacher works with on one activity, beyond its text: the modelling
// desk, the class's designs, the answers from the Do Now before it, and
// setting homework. Lessons with slides and without them share these.
import { useCallback, useState } from 'react';
import { ArrowDownNarrowWide, ClipboardList, PenTool } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessonLive, type LiveBlock, type LiveState, type View } from './api';
import { DemoView } from './design/DemoView';
import { DesignWall, isDesign } from './design/DesignWall';
import type { Demo } from './design/doc';
import { ModelDesk } from './design/ModelDesk';
import type { Act } from './LiveParts';
import { itemStats, type Index } from './marking';
import { mainItems, QuestionCards, Summary, type SaveMark } from './Results';
import { SetWork } from './SetWork';
import type { Lesson } from './useLesson';

/** The activity before this one that `fits`: the Do Now for its review, or the classwork for its model answer. */
export function sourceOf(data: LiveState, block: LiveBlock): LiveBlock | undefined {
  const before = data.blocks.slice(0, data.blocks.findIndex((b) => b.id === block.id)).reverse();
  const has = (b: LiveBlock) => mainItems(data.items, b.id);
  if (block.type === 'starter_review') return before.find((b) => b.type === 'do_now' && has(b).length) ?? before.find((b) => has(b).length);
  if (block.type === 'model_review') return before.find((b) => b.type === 'workbook' && has(b).length) ?? before.find((b) => has(b).some(isDesign)) ?? before.find((b) => has(b).length);
  return undefined;
}
type Parts = { lesson: Lesson; data: LiveState; block: LiveBlock; act: Act; project: (v: View) => Promise<unknown>; save: SaveMark; busy: string; ended: boolean; onItem: (id: string) => void };

export function Designs({ lesson, data, block, act, project, save, busy, ended }: Omit<Parts, 'onItem'>) {
  const items = mainItems(data.items, block.id).filter(isDesign);
  return items.length ? <DesignWall data={data} block={block} items={items} answers={lesson.answers} support={lesson.support(block.id)} act={act} project={project} save={save} busy={busy} ended={ended} /> : null;
}

export function StageParts(p: Parts) {
  const { lesson, data, block, ended } = p;
  const from = sourceOf(data, block);
  if (block.type === 'modelling' || block.notes.design) return ended ? (block.demo ? <section className="panel"><h2>What you modelled</h2><DemoView demo={block.demo} /></section> : null) : <Modelling key={block.id} data={data} block={block} />;
  if (block.type === 'starter_review') return from ? <Starter {...p} from={from} /> : <p className="hw-notice">There is no Do Now before this activity.</p>;
  if (block.type === 'model_review') {
    if (!from) return <p className="hw-notice">There is no classwork before this activity.</p>;
    const others = mainItems(data.items, from.id).filter((i) => !isDesign(i));
    return <><Designs {...p} block={from} />{others.length > 0 && <QuestionCards people={data.people} answers={lesson.answers} support={lesson.support(from.id)} items={others} onOpen={p.onItem} />}</>;
  }
  if (block.type === 'homework') return <Homework data={data} block={block} />;
  return null;
}

function Modelling({ data, block }: { data: LiveState; block: LiveBlock }) {
  const { client } = useLearning();
  const [open, setOpen] = useState(!!block.notes.design || !!block.demo);
  const id = data.session.id;
  const send = useCallback((state: Demo | null) => lessonLive(client, 'demo', { id, block: block.id, state }).then(() => true, () => false), [client, id, block.id]);
  if (!open) return <p><button type="button" className="hw-btn primary" onClick={() => setOpen(true)}><PenTool size={16} /> Model in DesignCraft</button></p>;
  return <ModelDesk setup={block.notes.design ?? { tool: 'mindmap', map_type: 'library' }} demo={block.demo} onDemo={send} title={block.title} />;
}

function Starter({ lesson, data, from, onItem }: Parts & { from: LiveBlock }) {
  const [hard, setHard] = useState(true);
  const items = mainItems(data.items, from.id);
  const rate = (answers: Index) => new Map(items.map((i) => [i.id, itemStats(i, data.people, answers, i.round, lesson.support(from.id)).accuracy ?? 2]));
  const at = rate(lesson.answers);
  const list = hard ? [...items].sort((a, b) => at.get(a.id)! - at.get(b.id)!) : items;
  return (
    <section className="ls-results" aria-label="Do Now answers">
      <header className="ls-row"><h2>Answers from {from.title}</h2><button type="button" className="hw-btn" aria-pressed={hard} onClick={() => setHard(!hard)}><ArrowDownNarrowWide size={16} /> Hardest first</button></header>
      <Summary people={data.people} answers={lesson.answers} items={items} />
      <p className="ls-soft">Choose a question to put it on the board, show answers without names and reveal the explanation.</p>
      <QuestionCards people={data.people} answers={lesson.answers} support={lesson.support(from.id)} items={list} numbers={list.map((i) => items.indexOf(i) + 1)} onOpen={onItem} />
    </section>
  );
}

function Homework({ data, block }: { data: LiveState; block: LiveBlock }) {
  const [open, setOpen] = useState(false);
  const { session } = data;
  const tasks = data.items.some((i) => i.block === block.id);
  const page = `#/teacher/assignments/new?class=${session.class_id ?? ''}&title=${encodeURIComponent(session.title.slice(0, 100) + ': homework')}`;
  return (
    <p className="hw-chips">
      {session.lesson_id && tasks && <button type="button" className="action primary" onClick={() => setOpen(true)}><ClipboardList size={16} /> Set as homework</button>}
      <a className="hw-btn" target="_blank" rel="noopener" href={page}>{tasks ? 'Set different homework' : 'Set homework from this lesson'}</a>
      {open && <SetWork lesson={session.lesson_id!} only={(b) => b.type === 'homework'} assess="homework" classId={session.class_id} title={`${session.title}: homework`} onClose={() => setOpen(false)} />}
    </p>
  );
}
