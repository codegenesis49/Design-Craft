// The list of questions and tasks inside an activity, and every way to add to
// it. The Do Now page and the lesson builder share it.
import { useEffect, useMemo, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ArrowDown, ArrowUp, Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import { useLearning } from '../learning/session';
import { challenges, pathway } from '../sqlcraft/challenges';
import { lessons, message, VARIANTS, type Bank, type Body, type Brief } from './api';
import { craftName, craftPicks, CRAFTS } from './crafts';
import { move, OWN_TYPES, type Draft, type OwnQuestion as Own, type Task } from './model';
import { OwnQuestion } from './OwnQuestion';
import { TaskView } from './TaskView';
import { Dialog } from './ui';

let kept: { client: SupabaseClient; bank: Promise<Bank>; at: number } | undefined;
/** The question bank's list, fetched once and shared by every picker. */
export function useBank() {
  const { client } = useLearning();
  const [bank, setBank] = useState<Bank>();
  const [error, setError] = useState('');
  useEffect(() => {
    if (!client) return setError('Lessons are unavailable on this deployment.');
    if (!kept || kept.client !== client || Date.now() - kept.at > 10 * 60_000) kept = { client, bank: lessons<Bank>(client, 'bank'), at: Date.now() };
    let stop = false;
    kept.bank.then((b) => !stop && setBank(b), (e) => { kept = undefined; if (!stop) setError(message(e)); });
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
    case 'own': return { title: t.q.prompt.split('\n')[0], note: `Your question · ${OWN_TYPES[(t.q as { draft?: Draft }).draft?.type ?? 'choice'] ?? t.q.kind}`, marks: t.q.marks };
    case 'sql': return { title: t.prompt || t.title, note: `SQL · ${t.title}`, marks: t.marks };
    case 'activity': { const a = bank?.activities.find((x) => x.id === t.id); return { title: a?.title ?? t.title ?? t.id, note: 'Lab activity inside the lesson', marks: a?.marks ?? t.marks ?? 0 }; }
    case 'craft': return { title: t.title, note: `Opens ${craftName(t.craft)}`, marks: t.marks };
    case 'file': return { title: t.prompt || t.title, note: 'File upload', marks: t.marks };
    default: return { title: t.prompt || t.title, note: { mindmap: 'Mind map', flowchart: 'Flowchart', wireframe: 'Wireframe' }[t.tool], marks: t.marks };
  }
}

export type AddKind = 'bank' | 'own' | 'sql' | 'activity' | 'craft' | 'other';
const ADD: [AddKind, string][] = [['bank', 'Question bank'], ['own', 'Write my own'], ['sql', 'SQL'], ['activity', 'Python, logic and systems labs'], ['craft', 'Open a Craft'], ['other', 'File, mind map or flowchart']];

export function TaskList({ tasks, briefs, onChange, onBriefs, unit, spec, help = false, only }: {
  tasks: Task[];
  briefs: Briefs;
  onChange: (t: Task[]) => void;
  onBriefs: (b: Briefs) => void;
  unit?: string | null;
  spec?: string;
  /** Workbooks can add worked examples, hints and extension tasks. */
  help?: boolean;
  only?: AddKind[];
}) {
  const { bank, error } = useBank();
  const [adding, setAdding] = useState<AddKind | ''>('');
  const [editing, setEditing] = useState<number>();
  const [looking, setLooking] = useState<Task>();
  const [helping, setHelping] = useState<number>();
  const add = (list: Task[]) => onChange([...tasks, ...list]);
  const total = tasks.reduce((s, t) => s + describe(t, briefs, bank).marks, 0);
  const own = editing !== undefined && tasks[editing]?.kind === 'own' ? (tasks[editing] as Extract<Task, { kind: 'own' }>) : undefined;
  return (
    <section className="ls-tasks">
      <ol>
        {tasks.map((t, i) => {
          const d = describe(t, briefs, bank);
          return (
            <li key={i}>
              <b className="ls-number">{i + 1}</b>
              <div><span>{d.title}</span><small>{d.note}{d.marks > 0 && ` · ${d.marks} ${d.marks === 1 ? 'mark' : 'marks'}`}{t.stretch && ' · Extension'}{t.example && ' · Worked example'}</small></div>
              <span className="ls-rowtools">
                <button type="button" className="icon-btn" aria-label={`Preview task ${i + 1}`} onClick={() => setLooking(t)}><Eye size={17} /></button>
                {(t.kind === 'own' || help) && <button type="button" className="icon-btn" aria-label={`Edit task ${i + 1}`} onClick={() => (t.kind === 'own' && !help ? setEditing(i) : setHelping(i))}><Pencil size={17} /></button>}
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
      {error && <p className="hw-alert" role="alert">{error}</p>}
      {adding === 'bank' && <BankPicker bank={bank} unit={unit} spec={spec} used={tasks.flatMap((t) => (t.kind === 'bank' ? [t.question] : []))} onClose={() => setAdding('')} onAdd={(list) => { onBriefs(Object.fromEntries(list.map((b) => [b.id, b]))); add(list.map((b) => ({ kind: 'bank', question: b.id }))); setAdding(''); }} />}
      {adding === 'own' && <OwnQuestion onClose={() => setAdding('')} onSave={(q) => { add([{ kind: 'own', q }]); setAdding(''); }} />}
      {own && <OwnQuestion draft={(own.q as { draft?: Draft }).draft} onClose={() => setEditing(undefined)} onSave={(q: Own) => { onChange(tasks.map((t, i) => (i === editing ? { ...t, kind: 'own', q } as Task : t))); setEditing(undefined); }} />}
      {adding === 'sql' && <SqlPicker onClose={() => setAdding('')} onAdd={(t) => { add(t); setAdding(''); }} />}
      {adding === 'activity' && <ActivityPicker bank={bank} onClose={() => setAdding('')} onAdd={(t) => { add(t); setAdding(''); }} />}
      {adding === 'craft' && <CraftPicker onClose={() => setAdding('')} onAdd={(t) => { add([t]); setAdding(''); }} />}
      {adding === 'other' && <OtherTask onClose={() => setAdding('')} onAdd={(t) => { add([t]); setAdding(''); }} />}
      {looking && <Preview task={looking} bank={bank} onClose={() => setLooking(undefined)} />}
      {helping !== undefined && tasks[helping] && (
        <TaskHelp task={tasks[helping]} onClose={() => setHelping(undefined)} onEdit={tasks[helping].kind === 'own' ? () => { setEditing(helping); setHelping(undefined); } : undefined}
          onSave={(t) => { onChange(tasks.map((x, i) => (i === helping ? t : x))); setHelping(undefined); }} />
      )}
    </section>
  );
}

function BankPicker({ bank, unit, spec, used, onAdd, onClose }: { bank?: Bank; unit?: string | null; spec?: string; used: string[]; onAdd: (b: Brief[]) => void; onClose: () => void }) {
  const [at, setAt] = useState({ unit: unit ?? '', spec: spec ?? '', kind: '', difficulty: '', find: '' });
  const [picked, setPicked] = useState<string[]>([]);
  const [show, setShow] = useState(40);
  const here = at.unit || bank?.units[0]?.id || '';
  const list = useMemo(() => {
    const words = at.find.trim().toLowerCase();
    return (bank?.questions ?? []).filter((q) => (words ? true : q.unit === here) && (!at.spec || q.spec === at.spec) && (!at.kind || q.kind === at.kind) && (!at.difficulty || q.difficulty === Number(at.difficulty))
      && !used.includes(q.id) && (!words || (q.prompt + ' ' + q.spec + ' ' + q.label).toLowerCase().includes(words)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bank, here, at]);
  return (
    <Dialog title="Question bank" onClose={onClose} wide>
      {!bank ? <p role="status">Loading the question bank…</p> : (
        <>
          <div className="hw-row">
            <label>Unit<select value={here} onChange={(e) => setAt({ ...at, unit: e.target.value, spec: '' })}>{bank.units.map((u) => <option key={u.id} value={u.id}>{unitName(bank, u.id)}</option>)}</select></label>
            <label>Specification point<select value={at.spec} onChange={(e) => setAt({ ...at, spec: e.target.value })}><option value="">All</option>{bank.specs.filter((s) => s.unit === here).map((s) => <option key={s.code} value={s.code}>{s.code} {s.title}</option>)}</select></label>
            <label>Type<select value={at.kind} onChange={(e) => setAt({ ...at, kind: e.target.value })}><option value="">All</option>{bank.types.map((t) => <option key={t.kind} value={t.kind}>{t.label}</option>)}</select></label>
            <label>Difficulty<select value={at.difficulty} onChange={(e) => setAt({ ...at, difficulty: e.target.value })}><option value="">All</option>{['Foundation', 'Standard', 'Challenge'].map((t, i) => <option key={t} value={i + 1}>{t}</option>)}</select></label>
          </div>
          <label>Search<input type="search" value={at.find} onChange={(e) => setAt({ ...at, find: e.target.value })} placeholder="Search every unit" /></label>
          <div className="hw-pick tall">
            {list.slice(0, show).map((q) => <label key={q.id}><input type="checkbox" checked={picked.includes(q.id)} onChange={() => setPicked(picked.includes(q.id) ? picked.filter((x) => x !== q.id) : [...picked, q.id])} />
              <span><b>{q.prompt}</b><small>{[q.label, q.spec, `${q.marks} ${q.marks === 1 ? 'mark' : 'marks'}`, q.variant && VARIANTS[q.variant]].filter(Boolean).join(' · ')}</small></span></label>)}
            {!list.length && <p>No questions match. Remove a filter.</p>}
            {list.length > show && <button type="button" className="hw-btn" onClick={() => setShow(show + 60)}>Show more ({list.length - show})</button>}
          </div>
          <p className="hw-chips ls-sticky"><button type="button" className="action primary" disabled={!picked.length} onClick={() => onAdd(picked.map((id) => bank.questions.find((q) => q.id === id)!))}>Add {picked.length || ''} {picked.length === 1 ? 'question' : 'questions'}</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
        </>
      )}
    </Dialog>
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
  const [find, setFind] = useState('');
  const picks = useMemo(() => craftPicks(craft).filter((p) => p.title.toLowerCase().includes(find.trim().toLowerCase())), [craft, find]);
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
function OtherTask({ onAdd, onClose }: { onAdd: (t: Task) => void; onClose: () => void }) {
  const [kind, setKind] = useState<'mindmap' | 'flowchart' | 'wireframe' | 'file'>('mindmap');
  const [prompt, setPrompt] = useState('');
  const [marks, setMarks] = useState(4);
  const title = { mindmap: 'Mind map', flowchart: 'Flowchart', wireframe: 'Wireframe', file: 'File upload' }[kind];
  return (
    <Dialog title="Add a task you mark yourself" onClose={onClose}>
      <label>Type<select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}><option value="mindmap">Mind map</option><option value="flowchart">Flowchart</option><option value="wireframe">Wireframe</option><option value="file">Upload a file</option></select></label>
      <label>Instructions for pupils<textarea autoFocus value={prompt} maxLength={2000} onChange={(e) => setPrompt(e.target.value)} /></label>
      <label>Marks (0 for none)<input type="number" min={0} max={60} value={marks} onChange={(e) => setMarks(Number(e.target.value))} /></label>
      <p className="hw-chips"><button type="button" className="action primary" disabled={!prompt.trim()} onClick={() => onAdd(kind === 'file' ? { kind: 'file', title, prompt: prompt.trim(), marks } : { kind: 'design', tool: kind, title, prompt: prompt.trim(), marks })}>Add</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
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
export function Preview({ task, bank, onClose }: { task: Task; bank?: Bank; onClose: () => void }) {
  const { client } = useLearning();
  const [body, setBody] = useState<Body>();
  const [error, setError] = useState('');
  const [response, setResponse] = useState<any>();
  const [shown, setShown] = useState(false);
  useEffect(() => { if (task.kind === 'bank') lessons<Body>(client, 'question', { id: task.question }).then(setBody, (e) => setError(message(e))); }, [client, task]);
  const act = task.kind === 'activity' ? bank?.activities.find((a) => a.id === task.id) : undefined;
  const view = task.kind === 'bank' ? body && { id: 'bank', kind: 'question' as const, body, marks: body.marks }
    : task.kind === 'own' ? { id: 'own', kind: 'question' as const, body: { ...task.q, id: 'own-preview' }, marks: task.q.marks }
    : task.kind === 'activity' ? act && { id: task.id, kind: task.kind, body: act, marks: act.marks }
    : { id: 'x', kind: task.kind, body: task, marks: task.marks };
  return (
    <Dialog title="Preview" onClose={onClose} wide>
      {error && <p role="alert">{error}</p>}
      {view ? <TaskView task={{ ...view, extra: { example: task.example, help: task.help, stretch: task.stretch } }} response={response} onChange={setResponse} shown={shown} explained={shown} /> : !error && <p role="status">Loading…</p>}
      {(task.kind === 'bank' || task.kind === 'own') && view && <button type="button" className="hw-btn" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? 'Hide the answer' : 'Show the answer'}</button>}
    </Dialog>
  );
}
