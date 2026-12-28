// Puts chosen questions, a game, a resource or a whole assessment into a
// lesson or assessment the teacher already has, or into a new lesson.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useLearning } from '../../learning/session';
import { changeLesson, lessons, useLessons, type FullLesson, type LessonRow } from '../api';
import { ASSESS, ASSESS_TYPES } from '../assess';
import { cloneBlock, mins, newBlock, type Assess, type Block, type LessonDetails, type Task } from '../model';
import { Dialog, Note, useAction } from '../ui';

export type Placing = { tasks: Task[]; minutes: number } | { blocks: Block[] } | { assessment: string };
type Where = { unit?: string | null; specs?: string[]; details?: LessonDetails };
export function AddTo({ kind, what, about, name, onClose, onAdded }: { kind: 'lesson' | 'assessment'; what: Placing; /** What a new lesson would cover. */ about?: Where; /** Such as "8 questions". */ name: string; onClose: () => void; onAdded?: () => void }) {
  const { client } = useLearning();
  const { data, error } = useLessons<LessonRow[]>(client, 'list');
  const { busy, note, run } = useAction();
  const [find, setFind] = useState('');
  const [as, setAs] = useState<Assess>('do_now');
  const [fresh, setFresh] = useState('');
  const [done, setDone] = useState<{ id: string; title: string }>();
  const ask = kind === 'lesson' && 'tasks' in what;
  const rows = data?.filter((l) => !l.library && !l.shared && (kind === 'lesson' ? l.kind === 'lesson' : l.kind === 'assessment') && l.title.toLowerCase().includes(find.trim().toLowerCase())) ?? [];
  async function blocks(): Promise<Block[]> {
    if ('blocks' in what) return what.blocks;
    if ('assessment' in what) return (await lessons<FullLesson>(client, 'get', { id: what.assessment })).list.map(cloneBlock);
    const a = ASSESS[as];
    return [{ ...newBlock(a.block, a.name, a.minutes), title: a.name, minutes: Math.max(1, Math.min(120, as === 'do_now' ? a.minutes : Math.ceil(what.minutes))), tasks: what.tasks }];
  }
  const finish = (r?: LessonRow) => { if (r) { setDone({ id: r.id, title: r.title }); onAdded?.(); } };
  const add = async (l: LessonRow) => finish(await run(l.id, async () => {
    const extra = await blocks();
    return changeLesson(client, l.id, (x) => {
      // An assessment with one activity takes the questions into it.
      if (kind === 'assessment' && 'tasks' in what && x.list.length) { const last = x.list[x.list.length - 1]; return { list: [...x.list.slice(0, -1), { ...last, tasks: [...last.tasks, ...what.tasks.filter((t) => !last.tasks.some((y) => JSON.stringify(y) === JSON.stringify(t)))].slice(0, 60) }] }; }
      return { list: [...x.list, ...extra] };
    });
  }));
  const create = async () => finish(await run('new', async () => lessons<LessonRow>(client, 'save', { title: fresh.trim() || 'Untitled lesson', kind: 'lesson', minutes: 60, unit: about?.unit ?? undefined, specs: about?.specs ?? [], details: about?.details ?? {}, list: await blocks() })));
  if (done) return (
    <Dialog title="Added" onClose={onClose}><p>{name} {/^1 |^“/.test(name) ? 'is' : 'are'} now in <b>{done.title}</b>.</p>
      <p className="hw-chips"><Link className="action primary" to={'/teacher/lessons/edit/' + done.id}>Open it</Link><button type="button" className="hw-btn" onClick={onClose}>Stay here</button></p></Dialog>
  );
  return (
    <Dialog title={kind === 'lesson' ? 'Add to a lesson' : 'Add to an assessment'} onClose={onClose}>
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      {ask && <label>Add {name} as<select value={as} onChange={(e) => setAs(e.target.value as Assess)}>{ASSESS_TYPES.map((k) => <option key={k} value={k}>{ASSESS[k].name}</option>)}</select></label>}
      {kind === 'lesson' && <div className="hw-row"><label className="grow">New lesson<input value={fresh} maxLength={120} placeholder="Lesson title" onChange={(e) => setFresh(e.target.value)} /></label><button type="button" className="hw-btn" disabled={!!busy || !fresh.trim()} onClick={() => void create()}><Plus size={16} /> Create lesson</button></div>}
      <label>{kind === 'lesson' ? 'Or choose one of your lessons' : 'Choose an assessment'}<input type="search" value={find} placeholder="Search by title" onChange={(e) => setFind(e.target.value)} /></label>
      {!data ? !error && <p role="status">Loading…</p> : rows.length ? <ul className="ls-pick">{rows.slice(0, 40).map((l) => <li key={l.id}><button type="button" disabled={!!busy} onClick={() => void add(l)}><span>{l.title}</span><small>{[l.assess && ASSESS[l.assess].name, l.blocks ? mins(l.planned) : 'Empty', busy === l.id && 'Adding…'].filter(Boolean).join(' · ')}</small></button></li>)}</ul>
        : <p>{find ? 'Nothing matches.' : kind === 'lesson' ? 'You have no lessons yet. Name a new one above.' : 'You have no assessments yet.'}</p>}
    </Dialog>
  );
}
