// What a teacher can do from the curriculum: actions for one topic, point or
// subtopic, and a set of several chosen together. The qualification, unit,
// points and subtopics travel with them to the lesson, assessment or game.
import { useMemo, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, ClipboardList, ClipboardPlus, CopyPlus, FlaskConical, Gamepad2, Layers, Library, Lightbulb, NotebookPen, Plus, type LucideIcon } from 'lucide-react';
import { useLearning } from '../learning/session';
import { curriculum, topicOverview, useLoad, type Bank, type Overview } from './api';
import { AddTo } from './assessments/AddTo';
import { count } from './assessments/QuestionBank';
import { newBlock, type Block } from './model';
import { aboutPlaces, isIn, placeKey } from './questions';
import { Menu } from './studio/bits';
import { slug, type Section } from './TopicBody';
import { stepsOf, type Topic } from './WholeLesson';
import './studio/studio.css';

/** One thing that can be chosen: a topic, a point, or a subtopic of a point. */
export type Spot = { key: string; title: string; unit: string; topic: string; code?: string; /** The page to read, and whether there is one. */ url: string; page: boolean };

// -------------------------------------------------------------- the selection
const KEY = 'itcraft.curriculum.chosen';
type Kept = { user: string; list: Spot[] };
const read = (): Kept => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '') as Kept; } catch { return { user: '', list: [] }; } };
let kept = read();
const listeners = new Set<() => void>();
const watch = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const NONE: Spot[] = [];
export function useChosen() {
  const { user } = useLearning();
  const id = user?.id ?? '';
  const now = useSyncExternalStore(watch, () => kept);
  const list = now.user === id ? now.list : NONE;
  return useMemo(() => {
    const set = (l: Spot[]) => {
      kept = { user: id, list: l.slice(0, 20) };
      try { if (l.length) sessionStorage.setItem(KEY, JSON.stringify(kept)); else sessionStorage.removeItem(KEY); } catch { /* it lasts until the page closes */ }
      listeners.forEach((f) => f());
    };
    return {
      list, clear: () => set([]), has: (key: string) => list.some((x) => x.key === key),
      // A lesson belongs to one unit, so choosing in another unit starts again.
      flip: (s: Spot) => set(list.some((x) => x.key === s.key) ? list.filter((x) => x.key !== s.key) : [...list.filter((x) => x.unit === s.unit), s]),
    };
  }, [list, id]);
}

// ------------------------------------------------------------------- helpers
/** A group on a page has a subtopic of the question bank with the same name. */
export function spotKey(bank: Bank, p: { unit: string; topic: string; code: string }, group?: string) {
  const sub = group ? bank.subtopics.find((s) => s.topic === p.topic && slug(s.title) === slug(group)) : undefined;
  return sub ? placeKey.subtopic(sub.id) : placeKey.spec(p.unit, p.code);
}
const to = (page: string, spots: Spot[]) => `/teacher/${page}?places=${encodeURIComponent(spots.map((s) => s.key).join(','))}`;
const about = (spots: Spot[], bank: Bank) => { const a = aboutPlaces(spots.map((s) => s.key), bank); return { unit: a.unit, specs: a.specs, details: { topics: a.topics, subtopics: a.subtopics } }; };
/** Pages to read, as an activity that pupils can open in the lesson. */
export const reading = (spots: Spot[]): Block => ({
  ...newBlock('resource', 'Read and Learn', 10), title: (spots.length === 1 ? 'Read: ' + spots[0].title : 'Read and Learn').slice(0, 120),
  content: { links: spots.map((s) => ({ title: s.title.slice(0, 120), url: '#/' + s.url.replace(/^\/(teacher|dashboard)?\/?/, '') })) },
});
const playable = (spots: Spot[], bank: Bank) => bank.questions.some((q) => q.kind === 'choice' && spots.some((s) => isIn(q, s.key)));
const questions = (spots: Spot[], bank: Bank) => bank.questions.filter((q) => spots.some((s) => isIn(q, s.key))).length;

// ------------------------------------------------------------------- actions
/** Everything a teacher can do with one topic or subtopic. */
export function SpotMenu({ s, bank, label = 'Actions', className = 'hw-btn' }: { s: Spot; bank: Bank; label?: string; className?: string }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="ls-spot">
      <Menu label={label} name={`Actions for ${s.title}`} side="right" className={className} float>{(close) => <Actions s={s} bank={bank} close={close} onAdd={() => { close(); setAdding(true); }} />}</Menu>
      {adding && <AddTo kind="lesson" what={{ blocks: [reading([s])] }} about={about([s], bank)} name={`“${s.title}”`} onClose={() => setAdding(false)} />}
    </div>
  );
}
function Actions({ s, bank, close, onAdd }: { s: Spot; bank: Bank; close: () => void; onAdd: () => void }) {
  const { client } = useLearning();
  // Worked examples and activities are only offered where the page has them.
  const { data: page } = useLoad<{ body: Topic['body']; status: string | null } | null>(async () => s.code ? curriculum<Topic | null>(client, s.unit, s.code) : (topicOverview(client, s.topic) as Promise<Overview | null>).catch(() => null), s.key);
  const group = /\/[^/]+\/curriculum\/[^/]+\/[^/]+\/([^/?]+)$/.exec(s.url)?.[1];
  const sections = (page?.body?.sections ?? []).filter((x) => !group || (x.group && slug(x.group) === group));
  const at = (kind: string[]) => {
    const i = sections.findIndex((x) => x.blocks?.some((b) => kind.includes(b.type)));
    if (i < 0) return undefined;
    // The step that holds it, when a long section is split into several.
    const step = stepsOf([sections[i]] as Section[]).find((x) => x.section?.blocks?.some((b) => kind.includes(b.type)));
    return `${s.url}?at=${step?.key ?? ''}`;
  };
  const worked = at(['worked_example']), active = at(['interactive_activity', 'practical_challenge']);
  const n = questions([s], bank), course = bank.units.find((u) => u.id === s.unit)?.course;
  const cards = course === 'j277' ? '/examprep/spec/j277/flashcards' : course === 'j836-r050' ? `/examprep/flashcards?topic=${s.topic}${s.code ? '&spec=' + s.code : ''}` : undefined;
  const go = (Icon: LucideIcon, name: string, url: string) => <Link className="st-item" to={url} onClick={close}><Icon size={16} aria-hidden="true" /> {name}</Link>;
  return (
    <>
      {(s.code || page) && go(BookOpen, s.code ? 'View teaching content' : 'Read the introduction', s.url)}
      {worked && go(Lightbulb, 'View worked examples', worked)}
      {active && go(FlaskConical, 'Open the interactive activity', active)}
      {n > 0 && go(Library, `Browse ${count(n, 'question')}`, to('assessments/questions', [s]))}
      {cards && go(Layers, 'Practise flashcards', cards)}
      <hr />
      {page?.body && page.status === 'published' && <button type="button" className="st-item" onClick={onAdd}><CopyPlus size={16} aria-hidden="true" /> Add to a lesson</button>}
      {go(NotebookPen, 'Create a lesson', to('lessons/new', [s]))}
      {go(ClipboardPlus, 'Create an assessment', to('assessments/new', [s]))}
      {playable([s], bank) && go(Gamepad2, 'Create a game', to('games/new', [s]))}
    </>
  );
}

/** The subtopics chosen so far, and what can be made from them. */
export function ChosenBar({ bank }: { bank: Bank }) {
  const picked = useChosen();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const l = picked.list;
  if (!l.length) return null;
  const n = questions(l, bank), games = playable(l, bank), pages = l.filter((s) => s.page);
  return (
    <div className="hw-bar bk-bar" role="region" aria-label="Chosen subtopics">
      <span><b>{count(l.length, 'subtopic')} chosen</b> · {count(n, 'question')} in the bank <button type="button" className="hw-quiet" onClick={picked.clear}>Clear</button><small className="ls-chosen">{l.map((s) => s.title).join(', ')}</small></span>
      <span className="hw-chips"><button type="button" className="hw-btn" disabled={!pages.length} title={pages.length ? undefined : 'These have no page to read yet'} onClick={() => setAdding(true)}><CopyPlus size={16} /> Add to lesson</button>
        <button type="button" className="hw-btn" disabled={!games} title={games ? undefined : 'There are no multiple choice questions on these yet'} onClick={() => navigate(to('games/new', l))}><Gamepad2 size={16} /> Create game</button>
        <button type="button" className="hw-btn" onClick={() => navigate(to('assessments/new', l))}><ClipboardList size={16} /> Create assessment</button>
        <button type="button" className="action primary" onClick={() => navigate(to('lessons/new', l))}><Plus size={16} /> Create lesson</button></span>
      {adding && <AddTo kind="lesson" what={{ blocks: [reading(pages)] }} about={about(l, bank)} name={count(pages.length, 'page')} onClose={() => setAdding(false)} onAdded={picked.clear} />}
    </div>
  );
}
