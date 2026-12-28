// The list of questions and tasks inside an activity, and every way to add to
// it. The Do Now page and the lesson builder share it.
import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useLearning } from '../learning/session';
import { challenges, pathway } from '../sqlcraft/challenges';
import { bankList, lessons, message, VARIANTS, type Bank, type Body, type Brief } from './api';
import { MAP_NAMES, TOOL_NAMES } from './design/doc';
import { DesignTaskForm } from './design/Editors';
import { taskOf } from './BankBrowser';
import { EditMyQuestion } from './MyQuestion';
import { QuestionPicker } from './QuestionPicker';
import { useDesignActivities } from '../data/designActivities';
import { craftName, craftPicks, CRAFTS } from './crafts';
import { move, OWN_TYPES, type Draft, type OwnQuestion as Own, type Task } from './model';
import { OwnQuestion } from './OwnQuestion';
import { TaskView } from './TaskView';
import type { Where } from './questions';
import { Dialog } from './ui';

/** The question bank's list, fetched once and shared by every picker. */
export function useBank() {
  const { client } = useLearning();
  const [bank, setBank] = useState<Bank>();
  const [error, setError] = useState('');
  useEffect(() => {
    if (!client) return setError('Lessons are unavailable on this deployment.');
    let stop = false;
    bankList(client).then((b) => !stop && setBank(b), (e) => !stop && setError(message(e)));
    return () => { stop = true; };
  }, [client]);
  return { bank, error };
}

export type Briefs = Record<string, Brief>;
const sqlTitle = (id: number) => challenges.find((c) => c.id === id)?.title ?? 'SQL challenge';
export function describe(t: Task, briefs: Briefs, bank?: Bank): { title: string; note: string; marks: number } {
  switch (t.kind) {
    case 'bank': {
      const b = briefs[t.question] ?? bank?.questions.find((q) => q.id === t.question);
      return b ? { title: b.prompt, note: [b.label, b.spec, b.variant && VARIANTS[b.variant]].filter(Boolean).join(' · '), marks: b.marks } : { title: 'This question is no longer in the bank', note: 'Remove it', marks: 0 };
    }
    case 'mine': {
      const b = briefs[t.question];
      return b ? { title: b.prompt, note: ['My Question Bank', b.label, b.version && b.version > t.v ? 'A newer version is in your bank' : ''].filter(Boolean).join(' · '), marks: b.marks } : { title: 'A question from My Question Bank', note: 'My Question Bank', marks: 0 };
    }
    case 'own': return { title: t.q.prompt.split('\n')[0], note: `Your question · ${OWN_TYPES[(t.q as { draft?: Draft }).draft?.type ?? 'choice'] ?? t.q.kind}`, marks: t.q.marks };
    case 'sql': return { title: t.prompt || t.title, note: `SQL · ${t.title}`, marks: t.marks };
    case 'activity': { const a = bank?.activities.find((x) => x.id === t.id); return { title: a?.title ?? t.title ?? t.id, note: 'Lab activity inside the lesson', marks: a?.marks ?? t.marks ?? 0 }; }
    case 'craft': return { title: t.title, note: `Opens ${craftName(t.craft)}`, marks: t.marks };
    case 'file': return { title: t.prompt || t.title, note: 'File upload', marks: t.marks };
    default: return { title: t.title || t.prompt, note: ['DesignCraft', TOOL_NAMES[t.tool], t.tool === 'mindmap' && t.map_type && MAP_NAMES[t.map_type], t.starter ? 'Part-finished' : '', t.key ? 'Model answer ready' : ''].filter(Boolean).join(' · '), marks: t.marks };
  }
}

const pickHelp = (t: Task) => ({ example: t.example, help: t.help, stretch: t.stretch });
export type AddKind = 'bank' | 'own' | 'sql' | 'activity' | 'craft' | 'design' | 'file';
const ADD: [AddKind, string][] = [['bank', 'Add questions'], ['design', 'DesignCraft task'], ['own', 'Write one here'], ['sql', 'SQL'], ['activity', 'Python, logic and systems labs'], ['craft', 'Open a Craft'], ['file', 'File upload']];

export function TaskList({ tasks, briefs, onChange, onBriefs, unit, spec, covers, help = false, only }: {
  tasks: Task[];
  briefs: Briefs;
  onChange: (t: Task[]) => void;
  onBriefs: (b: Briefs) => void;
  unit?: string | null;
  spec?: string;
  /** Everything the lesson covers, so the bank opens there. */
  covers?: Where;
  /** Workbooks can add worked examples, hints and extension tasks. */
  help?: boolean;
  only?: AddKind[];
}) {
  const { bank, error } = useBank();
  const [adding, setAdding] = useState<AddKind | ''>('');
  const [editing, setEditing] = useState<number>();
  const [looking, setLooking] = useState<Task>();
  const [helping, setHelping] = useState<number>();
  const [mine, setMine] = useState<{ at: number; q: Brief }>(); // a question from the teacher's own bank being changed
  const [held, setHeld] = useState<number>();
  const [problem, setProblem] = useState('');
  const { client } = useLearning();
  const add = (list: Task[]) => onChange([...tasks, ...list]);
  const put = (i: number, t: Task, b?: Brief) => { if (b) onBriefs({ [b.id]: b }); onChange(tasks.map((x, n) => (n === i ? { ...pickHelp(x), ...t } as Task : x))); };
  /** A bank question is shared, so changing it starts with the teacher's own copy. */
  async function edit(i: number) {
    const t = tasks[i];
    setProblem('');
    if (t.kind === 'mine') return briefs[t.question] && setMine({ at: i, q: { ...briefs[t.question], mine: true } });
    if (t.kind !== 'bank') return;
    try { const q = { ...(await lessons<Brief>(client, 'copy_question', { question: t.question })), mine: true }; put(i, taskOf(q), q); setMine({ at: i, q }); } catch (e) { setProblem(message(e)); }
  }
  /** Another question on the same point, as close as possible in type and marks. */
  function swap(i: number) {
    const t = tasks[i], q = t.kind === 'bank' ? briefs[t.question] ?? bank?.questions.find((x) => x.id === t.question) : undefined;
    if (!q || !bank) return;
    const used = new Set(tasks.flatMap((x) => (x.kind === 'bank' ? [x.question] : [])));
    const near = bank.questions.filter((x) => x.unit === q.unit && x.spec === q.spec && !used.has(x.id) && (!x.family || x.family !== q.family || x.variant !== q.variant));
    const far = (x: Brief) => (x.subtopic === q.subtopic ? 0 : 6) + (x.kind === q.kind ? 0 : 3) + Math.abs(x.marks - q.marks) * 2 + Math.abs(x.difficulty - q.difficulty) + Math.random();
    const best = near.map((x) => [far(x), x] as const).sort((a, b) => a[0] - b[0])[0]?.[1];
    if (best) { setProblem(''); put(i, taskOf(best), best); } else setProblem('There is no other question on this point in the bank.');
  }
  const total = tasks.reduce((s, t) => s + describe(t, briefs, bank).marks, 0);
  const drawing = editing !== undefined && tasks[editing]?.kind === 'design' ? (tasks[editing] as Extract<Task, { kind: 'design' }>) : undefined;
  const own = editing !== undefined && tasks[editing]?.kind === 'own' ? (tasks[editing] as Extract<Task, { kind: 'own' }>) : undefined;
  return (
    <section className="ls-tasks">
      <ol>
        {tasks.map((t, i) => {
          const d = describe(t, briefs, bank);
          return (
            <li key={i} draggable className={held === i ? 'held' : undefined} onDragStart={(e) => { setHeld(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); }} onDragEnd={() => setHeld(undefined)}
              onDragOver={(e) => { if (held !== undefined) e.preventDefault(); }} onDrop={(e) => { if (held === undefined) return; e.preventDefault(); onChange(move(tasks, held, i)); setHeld(undefined); }}>
              <b className="ls-number">{i + 1}</b>
              <div><span>{d.title}</span><small>{d.note}{d.marks > 0 && ` · ${d.marks} ${d.marks === 1 ? 'mark' : 'marks'}`}{t.stretch && ' · Extension'}{t.example && ' · Worked example'}</small></div>
              <span className="ls-rowtools">
                <button type="button" className="icon-btn" aria-label={`Preview task ${i + 1}`} onClick={() => setLooking(t)}><Eye size={17} /></button>
                {(t.kind === 'own' || t.kind === 'design' || help) && <button type="button" className="icon-btn" aria-label={`Edit task ${i + 1}`} onClick={() => (t.kind === 'design' || (t.kind === 'own' && !help) ? setEditing(i) : setHelping(i))}><Pencil size={17} /></button>}
                {(t.kind === 'bank' || (t.kind === 'mine' && briefs[t.question])) && <button type="button" className="icon-btn" title={t.kind === 'bank' ? 'Edit my own copy' : 'Edit'} aria-label={`Edit the wording or marks of question ${i + 1}`} onClick={() => void edit(i)}><Pencil size={17} /></button>}
                {t.kind === 'bank' && <button type="button" className="icon-btn" title="Replace with a similar question" aria-label={`Replace question ${i + 1}`} onClick={() => swap(i)}><RefreshCw size={16} /></button>}
                <button type="button" className="icon-btn" aria-label={`Move task ${i + 1} up`} disabled={i === 0} onClick={() => onChange(move(tasks, i, i - 1))}><ArrowUp size={17} /></button>
                <button type="button" className="icon-btn" aria-label={`Move task ${i + 1} down`} disabled={i === tasks.length - 1} onClick={() => onChange(move(tasks, i, i + 1))}><ArrowDown size={17} /></button>
                <button type="button" className="icon-btn" aria-label={`Remove task ${i + 1}`} onClick={() => onChange(tasks.filter((_, n) => n !== i))}><Trash2 size={17} /></button>
              </span>
            </li>
          );
        })}
      </ol>
      {tasks.length > 0 && <p className="ls-soft">{tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}, {total} {total === 1 ? 'mark' : 'marks'}</p>}
      <div className="hw-chips" role="group" aria-label="Add a question or task">
        {ADD.filter(([k]) => !only || only.includes(k)).map(([k, label]) => <button key={k} type="button" className="hw-btn" onClick={() => setAdding(k)}><Plus size={15} /> {label}</button>)}
      </div>
      {(problem || error) && <p className="hw-alert" role="alert">{problem || error}</p>}
      {mine && bank && <EditMyQuestion brief={mine.q} bank={bank} onClose={() => setMine(undefined)} onSaved={(b) => { put(mine.at, taskOf(b), b); setMine(undefined); }} />}
      {adding === 'bank' && <QuestionPicker bank={bank} unit={unit} spec={spec} specs={covers?.specs?.length ? covers.specs : undefined} topics={covers?.topics} subtopics={covers?.subtopics} used={tasks.flatMap((t) => (t.kind === 'bank' || t.kind === 'mine' ? [t.question] : []))} onClose={() => setAdding('')} onAdd={(list, found) => { onBriefs(Object.fromEntries(found.map((b) => [b.id, b]))); add(list); setAdding(''); }} />}
      {adding === 'design' && <DesignTaskForm onClose={() => setAdding('')} onSave={(t) => { add([t]); setAdding(''); }} />}
      {drawing && <DesignTaskForm task={drawing} onClose={() => setEditing(undefined)} onSave={(t) => { onChange(tasks.map((x, i) => (i === editing ? t : x))); setEditing(undefined); }} />}
      {adding === 'own' && <OwnQuestion onClose={() => setAdding('')} onSave={(q) => { add([{ kind: 'own', q }]); setAdding(''); }} />}
      {own && <OwnQuestion draft={(own.q as { draft?: Draft }).draft} onClose={() => setEditing(undefined)} onSave={(q: Own) => { onChange(tasks.map((t, i) => (i === editing ? { ...t, kind: 'own', q } as Task : t))); setEditing(undefined); }} />}
      {adding === 'sql' && <SqlPicker onClose={() => setAdding('')} onAdd={(t) => { add(t); setAdding(''); }} />}
      {adding === 'activity' && <ActivityPicker bank={bank} onClose={() => setAdding('')} onAdd={(t) => { add(t); setAdding(''); }} />}
      {adding === 'craft' && <CraftPicker onClose={() => setAdding('')} onAdd={(t) => { add([t]); setAdding(''); }} />}
      {adding === 'file' && <FileTask onClose={() => setAdding('')} onAdd={(t) => { add([t]); setAdding(''); }} />}
      {looking && <Preview task={looking} bank={bank} onClose={() => setLooking(undefined)} />}
      {helping !== undefined && tasks[helping] && (
        <TaskHelp task={tasks[helping]} onClose={() => setHelping(undefined)} onEdit={tasks[helping].kind === 'own' ? () => { setEditing(helping); setHelping(undefined); } : undefined}
          onSave={(t) => { onChange(tasks.map((x, i) => (i === helping ? t : x))); setHelping(undefined); }} />
      )}
    </section>
  );
}

export function unitName(bank: Bank, id: string) {
  const u = bank.units.find((x) => x.id === id);
  const c = bank.courses.find((x) => x.id === u?.course);
  return u ? `${c?.title ?? ''}: ${u.title}` : '';
}

const LEVEL_MARKS: Record<string, number> = { GCSE: 2, Beginner: 1, Intermediate: 2, Advanced: 3 };
function SqlPicker({ onAdd, onClose }: { onAdd: (t: Task[]) => void; onClose: () => void }) {
  const [picked, setPicked] = useState<number[]>([]);
  return (
    <Dialog title="SQL challenges" onClose={onClose} wide>
      <p>Pupils write and run real queries on SQLCraft’s practice databases inside the lesson. Correct queries are marked automatically.</p>
      <div className="hw-pick tall">
        {pathway.map((c) => <label key={c.id}><input type="checkbox" checked={picked.includes(c.id)} onChange={() => setPicked(picked.includes(c.id) ? picked.filter((x) => x !== c.id) : [...picked, c.id])} /><span><b>{c.output}</b><small>{c.level} · {c.concept} · {c.title}</small></span></label>)}
      </div>
      <p className="hw-chips ls-sticky"><button type="button" className="action primary" disabled={!picked.length} onClick={() => onAdd(picked.map((id) => { const c = challenges.find((x) => x.id === id)!; return { kind: 'sql', id, title: sqlTitle(id), prompt: c.output, level: c.level, marks: LEVEL_MARKS[c.level] ?? 1 }; }))}>Add {picked.length || ''}</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}
const LABS: Record<string, string> = { logiccraft: 'LogicCraft', codecraft: 'CodeCraft', embedded: 'Embedded systems', iot: 'IoTCraft', systemscraft: 'SystemsCraft' };
function ActivityPicker({ bank, onAdd, onClose }: { bank?: Bank; onAdd: (t: Task[]) => void; onClose: () => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const labs = [...new Set((bank?.activities ?? []).map((a) => a.lab))];
  return (
    <Dialog title="Lab activities" onClose={onClose} wide>
      <p>These run inside the lesson and send their score to you.</p>
      <div className="hw-pick tall">
        {labs.map((l) => <div key={l} className="hw-pick"><h3>{LABS[l] ?? l}</h3>{bank!.activities.filter((a) => a.lab === l).map((a) => <label key={a.id}><input type="checkbox" checked={picked.includes(a.id)} onChange={() => setPicked(picked.includes(a.id) ? picked.filter((x) => x !== a.id) : [...picked, a.id])} /><span><b>{a.title}</b><small>{a.summary} · {a.marks} marks · about {a.minutes} min</small></span></label>)}</div>)}
        {!bank && <p role="status">Loading…</p>}
      </div>
      <p className="hw-chips ls-sticky"><button type="button" className="action primary" disabled={!picked.length} onClick={() => onAdd(picked.map((id) => { const a = bank!.activities.find((x) => x.id === id)!; return { kind: 'activity', id, title: a.title, marks: a.marks }; }))}>Add {picked.length || ''}</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}
export function CraftPicker({ onAdd, onClose }: { onAdd: (t: Task) => void; onClose: () => void }) {
  const [craft, setCraft] = useState('');
  const { list: designs } = useDesignActivities();
  const [find, setFind] = useState('');
  const picks = useMemo(() => craftPicks(craft, designs).filter((p) => p.title.toLowerCase().includes(find.trim().toLowerCase())), [craft, find, designs]);
  const groups = [...new Set(picks.map((p) => p.group))];
  return (
    <Dialog title={craft ? craftName(craft) : 'Open a Craft'} onClose={onClose} wide>
      {!craft ? (
        <ul className="ls-crafts">{CRAFTS.map((c) => <li key={c.id}><button type="button" onClick={() => setCraft(c.id)}><b>{c.name}</b><small>{c.note}</small></button></li>)}</ul>
      ) : (
        <>
          <p className="ls-row"><button type="button" className="hw-quiet" onClick={() => { setCraft(''); setFind(''); }}>All Crafts</button></p>
          <p>The exact activity opens in a new tab for each pupil, and the lesson stays open behind it.</p>
          {picks.length + find.length > 12 && <label>Search<input type="search" autoFocus value={find} onChange={(e) => setFind(e.target.value)} /></label>}
          <div className="ls-pickwrap">{groups.map((g) => <section key={g}><h3>{g}</h3><ul className="ls-pick">{picks.filter((p) => p.group === g).map((p) => (
            <li key={p.route}><button type="button" onClick={() => onAdd({ kind: 'craft', craft: p.craft, ref: p.ref, title: p.title, route: p.route, prompt: `Complete “${p.title.replace(/^\d+\. /, '')}” in ${craftName(p.craft)}.`, marks: p.marks })}><span>{p.title}</span></button></li>))}</ul></section>)}</div>
        </>
      )}
    </Dialog>
  );
}
function FileTask({ onAdd, onClose }: { onAdd: (t: Task) => void; onClose: () => void }) {
  const [prompt, setPrompt] = useState('');
  const [marks, setMarks] = useState(4);
  return (
    <Dialog title="Add a file upload" onClose={onClose}>
      <label>Instructions for pupils<textarea autoFocus value={prompt} maxLength={2000} onChange={(e) => setPrompt(e.target.value)} /></label>
      <label>Marks (0 for none)<input type="number" min={0} max={60} value={marks} onChange={(e) => setMarks(Number(e.target.value))} /></label>
      <p className="hw-chips"><button type="button" className="action primary" disabled={!prompt.trim()} onClick={() => onAdd({ kind: 'file', title: 'File upload', prompt: prompt.trim(), marks })}>Add</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}
function TaskHelp({ task, onSave, onClose, onEdit }: { task: Task; onSave: (t: Task) => void; onClose: () => void; onEdit?: () => void }) {
  const [example, setExample] = useState(task.example ?? '');
  const [help, setHelp] = useState(task.help ?? '');
  const [stretch, setStretch] = useState(!!task.stretch);
  return (
    <Dialog title="Support for this task" onClose={onClose}>
      {onEdit && <button type="button" className="hw-btn" onClick={onEdit}><Pencil size={15} /> Edit the question itself</button>}
      <label>Worked example shown above the task (optional)<textarea value={example} maxLength={4000} onChange={(e) => setExample(e.target.value)} /></label>
      <label>Hint pupils can open (optional)<textarea value={help} maxLength={2000} onChange={(e) => setHelp(e.target.value)} /></label>
      <label className="ls-tick"><input type="checkbox" checked={stretch} onChange={(e) => setStretch(e.target.checked)} /> Extension task for pupils who finish early</label>
      <p className="hw-chips"><button type="button" className="action primary" onClick={() => onSave({ ...task, example: example.trim() || undefined, help: help.trim() || undefined, stretch: stretch || undefined })}>Save</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}
/** A question or task as pupils see it. With `shown`, its mark scheme too. */
export function TaskPreview({ task, bank, shown = false }: { task: Task; bank?: Bank; shown?: boolean }) {
  const { client } = useLearning();
  const [body, setBody] = useState<Body>();
  const [error, setError] = useState('');
  const [response, setResponse] = useState<any>();
  const key = JSON.stringify(task);
  useEffect(() => {
    const failed = (e: unknown) => setError(message(e)), t = JSON.parse(key) as Task;
    if (t.kind === 'bank') lessons<Body>(client, 'question', { id: t.question }).then(setBody, failed);
    if (t.kind === 'mine') lessons<{ q: Body }>(client, 'my_question', { id: t.question, v: t.v }).then((x) => setBody({ ...x.q, id: t.question }), failed);
  }, [client, key]);
  const act = task.kind === 'activity' ? bank?.activities.find((a) => a.id === task.id) : undefined;
  const view = task.kind === 'bank' || task.kind === 'mine' ? body && { id: 'bank', kind: 'question' as const, body, marks: body.marks }
    : task.kind === 'own' ? { id: 'own', kind: 'question' as const, body: { ...task.q, id: 'own-preview' }, marks: task.q.marks }
    : task.kind === 'activity' ? act && { id: task.id, kind: task.kind, body: act, marks: act.marks }
    : { id: 'x', kind: task.kind, body: task, marks: task.marks };
  if (error) return <p role="alert">{error}</p>;
  return view ? <TaskView task={{ ...view, extra: { example: task.example, help: task.help, stretch: task.stretch } }} response={response} onChange={setResponse} shown={shown} explained={shown} /> : <p role="status">Loading…</p>;
}
export const hasAnswer = (task: Task) => task.kind === 'bank' || task.kind === 'own' || task.kind === 'mine' || (task.kind === 'design' && !!task.key);
export function Preview({ task, bank, onClose }: { task: Task; bank?: Bank; onClose: () => void }) {
  const [shown, setShown] = useState(false);
  return (
    <Dialog title="Preview" onClose={onClose} wide>
      <TaskPreview task={task} bank={bank} shown={shown} />
      {hasAnswer(task) && <button type="button" className="hw-btn" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? 'Hide the answer' : 'Show the answer'}</button>}
    </Dialog>
  );
}
