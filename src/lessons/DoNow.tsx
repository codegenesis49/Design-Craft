// The Digital Do Now: choose a class, choose where the questions come from,
// start. Everything else has a sensible default behind "Options".
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Play, Printer, RefreshCw, Save, Sparkles } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessons, message, useLessons, type Brief, type FullLesson, type LessonRow, type QueueRow } from './api';
import { newBlock, type Block, type Settings, type Task } from './model';
import { Retrieval } from './Retrieval';
import { SettingsForm } from './SettingsForm';
import { useClasses, useStart } from './start';
import { TaskList, unitName, useBank, type Briefs } from './Tasks';
import { Note, useAction } from './ui';

type Source = 'topic' | 'earlier' | 'misconceptions' | 'mixed' | 'saved' | 'previous' | 'blank';
const SOURCES: [Source, string, string][] = [
  ['topic', 'A topic', 'Questions on one part of the course'],
  ['earlier', 'An earlier lesson or test', 'What this class has already studied'],
  ['misconceptions', 'Past mistakes', 'What this class got wrong before'],
  ['mixed', 'Mixed retrieval', 'Older topics, longest ago first'],
  ['saved', 'My saved list', 'Flagged for reteaching or retrieval'],
  ['previous', 'An earlier starter', 'Use it again or change it'],
  ['blank', 'From scratch', 'Choose or write every question'],
];
const LAST = 'itcraft.donow.class';

export default function DoNow() {
  const { client } = useLearning();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { data: classes } = useClasses();
  const { bank, error: bankError } = useBank();
  const { data: starters } = useLessons<LessonRow[]>(client, 'list', { kind: 'starter' });
  const { data: queue, load: reloadQueue } = useLessons<QueueRow[]>(client, 'queue');
  const { start, busy: starting, error: startError } = useStart();
  const { busy, note, setNote, run } = useAction();
  const [classId, setClassId] = useState(params.get('class') ?? '');
  const [source, setSource] = useState<Source>(() => SOURCES.find(([k]) => k === params.get('source'))?.[0] ?? 'topic');
  const [count, setCount] = useState(5);
  const [minutes, setMinutes] = useState(5);
  const [at, setAt] = useState({ unit: params.get('unit') ?? '', topic: '', subtopic: '', spec: params.get('spec') ?? '', difficulty: '' });
  const [title, setTitle] = useState('');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [briefs, setBriefs] = useState<Briefs>({});
  const [settings, setSettings] = useState<Settings>({ autostart: true, answers: 'teacher', can_edit: true, autolock: false, order: 'set' });
  const [saved, setSaved] = useState<{ id: string; text: string }>();
  const [used, setUsed] = useState<string[]>([]);
  useEffect(() => { document.title = 'Do Now · ITCraft Lab'; }, []);
  useEffect(() => {
    if (!classId && classes?.length) {
      const last = localStorage.getItem(LAST);
      setClassId(classes.find((c) => c.id === last)?.id ?? classes[0].id);
    }
  }, [classes, classId]);
  const from = params.get('from');
  useEffect(() => { if (from) void reuse(from); }, [from]); // eslint-disable-line react-hooks/exhaustive-deps

  const unit = at.unit || bank?.units[0]?.id || '';
  const topics = bank?.topics.filter((t) => t.unit === unit) ?? [];
  const subtopics = bank?.subtopics.filter((t) => t.topic === at.topic) ?? [];
  const specs = bank?.specs.filter((s) => s.unit === unit && (!at.topic || s.topic === at.topic)) ?? [];
  const waiting = queue?.filter((q) => !classId || !q.class_id || q.class_id === classId) ?? [];
  const learn = (list: Brief[]) => setBriefs((b) => ({ ...b, ...Object.fromEntries(list.map((q) => [q.id, q])) }));

  async function generate(more = false) {
    const mode = source === 'misconceptions' || source === 'mixed' ? source : 'topic';
    const r = await run('pick', () => lessons<{ questions: Brief[]; note: string }>(client, 'pick', {
      mode, count: more ? 1 : count, class_id: classId || undefined, exclude: tasks.flatMap((t) => (t.kind === 'bank' ? [t.question] : [])),
      ...(mode === 'topic' ? { unit, topic: at.topic || undefined, subtopic: at.subtopic || undefined, specs: at.spec ? [at.spec] : undefined, difficulty: at.difficulty || undefined } : {}),
    }));
    if (!r) return;
    if (r.note) setNote({ text: r.note });
    learn(r.questions);
    const next = r.questions.map((q) => ({ kind: 'bank' as const, question: q.id }));
    setTasks(more ? [...tasks, ...next] : next.length ? next : tasks);
    setUsed([]);
  }
  async function reuse(id: string) {
    const l = await run('open', () => lessons<FullLesson>(client, 'get', { id }));
    const b = l?.list[0];
    if (!l || !b) return;
    learn(Object.values(l.bank));
    setTasks(b.tasks);
    setMinutes(b.minutes);
    setSettings({ autostart: true, ...b.settings });
    setTitle(l.title);
  }
  const auto = useMemo(() => {
    const day = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    const about = at.spec ? specs.find((s) => s.code === at.spec)?.title : topics.find((t) => t.id === at.topic)?.title;
    return `Do Now: ${source === 'misconceptions' ? 'past mistakes' : source === 'mixed' ? 'mixed retrieval' : source === 'earlier' ? 'looking back' : about ?? 'starter'}, ${day}`.slice(0, 120);
  }, [source, at, specs, topics]);

  const block = (): Block => ({ ...newBlock('do_now', 'Do Now', minutes), title: 'Do Now', minutes, tasks, settings });
  async function save(quiet = false) {
    const key = JSON.stringify([title, minutes, tasks, settings]);
    if (saved?.text === key) return saved.id;
    const row = await run('save', () => lessons<LessonRow>(client, 'save', { title: title.trim() || auto, kind: 'starter', minutes: Math.max(1, Math.round(minutes)), unit: at.unit || undefined, specs: at.spec ? [at.spec] : [], list: [block()] }), quiet ? '' : 'Saved. Find it under An earlier starter.');
    if (!row) return undefined;
    setSaved({ id: row.id, text: key });
    return row.id;
  }
  async function begin() {
    if (classId) localStorage.setItem(LAST, classId);
    const id = await save(true);
    if (!id) return;
    if (used.length) await lessons(client, 'queue_done', { ids: used }).then(reloadQueue, (e) => setNote({ text: message(e), bad: true }));
    await start(id, classId || null);
  }
  const why = !tasks.length ? 'Add at least one question.' : tasks.length > 40 ? 'Use 40 questions or fewer.' : '';
  const picks = source === 'topic' || source === 'misconceptions' || source === 'mixed';

  return (
    <div className="hw ls-donow">
      <header className="hw-head"><div><h1>Do Now</h1><p>A short starter that marks itself while students settle.</p></div></header>
      <Note note={note ?? (bankError || startError ? { text: bankError || startError, bad: true } : undefined)} />
      <section className="panel">
        <div className="hw-row">
          <label>Class<select value={classId} onChange={(e) => setClassId(e.target.value)}>{classes?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="">No class (join with a code)</option></select></label>
          <label>Minutes<input type="number" min={1} max={60} step={1} value={minutes} onChange={(e) => setMinutes(Math.max(1, Math.min(60, Number(e.target.value) || 1)))} /></label>
          {picks && <label>Questions<input type="number" min={1} max={20} value={count} onChange={(e) => setCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} /></label>}
        </div>
        <fieldset className="ls-sources"><legend>Where should the questions come from?</legend>
          {SOURCES.map(([k, name, text]) => <label key={k}><input type="radio" name="source" checked={source === k} onChange={() => setSource(k)} /><span><b>{name}{k === 'saved' && waiting.length > 0 ? ` (${waiting.length})` : ''}</b><small>{text}</small></span></label>)}
        </fieldset>
        {source === 'topic' && bank && (
          <div className="hw-row">
            <label>Unit<select value={unit} onChange={(e) => setAt({ unit: e.target.value, topic: '', subtopic: '', spec: '', difficulty: at.difficulty })}>{bank.units.map((u) => <option key={u.id} value={u.id}>{unitName(bank, u.id)}</option>)}</select></label>
            <label>Topic<select value={at.topic} onChange={(e) => setAt({ ...at, unit, topic: e.target.value, subtopic: '', spec: '' })}><option value="">All topics</option>{topics.map((t) => <option key={t.id} value={t.id}>{t.code} {t.title}</option>)}</select></label>
            {subtopics.length > 0 && <label>Subtopic<select value={at.subtopic} onChange={(e) => setAt({ ...at, subtopic: e.target.value })}><option value="">All</option>{subtopics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label>}
            <label>Specification point<select value={at.spec} onChange={(e) => setAt({ ...at, unit, spec: e.target.value })}><option value="">All</option>{specs.map((s) => <option key={s.code} value={s.code}>{s.code} {s.title}</option>)}</select></label>
            <label>Difficulty<select value={at.difficulty} onChange={(e) => setAt({ ...at, difficulty: e.target.value })}><option value="">Mixed</option><option value="1">Foundation</option><option value="2">Standard</option><option value="3">Challenge</option></select></label>
          </div>
        )}
        {picks && <p className="hw-chips"><button type="button" className="hw-btn primary" disabled={!!busy || !bank} onClick={() => void generate()}><Sparkles size={16} /> {tasks.length ? 'Choose a new set' : 'Choose questions for me'}</button>
          {tasks.length > 0 && <button type="button" className="hw-btn" disabled={!!busy} onClick={() => void generate(true)}><RefreshCw size={15} /> One more</button>}</p>}
        {source === 'earlier' && <Retrieval key={classId} classId={classId || undefined} only={['lesson', 'taught', 'assessment']} used={tasks.flatMap((t) => (t.kind === 'bank' ? [t.question] : []))}
          onAdd={(l) => { learn(l); setTasks([...tasks, ...l.map((q) => ({ kind: 'bank' as const, question: q.id }))]); }} />}
        {source === 'saved' && (waiting.length ? (
          <div className="hw-pick">{waiting.map((q) => <label key={q.id}><input type="checkbox" checked={used.includes(q.id)} onChange={() => {
            const on = used.includes(q.id);
            setUsed(on ? used.filter((x) => x !== q.id) : [...used, q.id]);
            const { item: _item, ...task } = q.task as Task & { item?: string };
            setTasks(on ? tasks.filter((t) => JSON.stringify(t) !== JSON.stringify(task)) : [...tasks, task as Task]);
          }} /><span><b>{q.title}</b><small>{[q.kind === 'reteach' ? 'Flagged for reteaching' : 'For retrieval', q.class, q.spec].filter(Boolean).join(' · ')}</small></span></label>)}</div>
        ) : <p>Nothing saved for this class. In a live review, use Flag for reteaching or Add to future retrieval.</p>)}
        {source === 'previous' && (starters?.length ? (
          <ul className="ls-pick">{starters.slice(0, 30).map((l) => <li key={l.id}><button type="button" onClick={() => void reuse(l.id)}><span>{l.title}</span><small>{l.minutes} min · {new Date(l.updated_at).toLocaleDateString('en-GB')}</small></button></li>)}</ul>
        ) : <p>You have not saved a starter yet.</p>)}
      </section>
      {(tasks.length > 0 || source === 'blank') && (
        <section className="panel"><h2>Questions</h2>
          <TaskList tasks={tasks} briefs={briefs} onChange={setTasks} onBriefs={(b) => setBriefs({ ...briefs, ...b })} unit={unit} spec={at.spec} /></section>
      )}
      <details className="panel ls-options"><summary>Options</summary>
        <label>Name<input value={title} maxLength={120} placeholder={auto} onChange={(e) => setTitle(e.target.value)} /></label>
        <SettingsForm settings={settings} onChange={setSettings} type="do_now" />
      </details>
      <div className="hw-bar">
        <span>{why || `${tasks.length} ${tasks.length === 1 ? 'question' : 'questions'}, ${minutes} min`}</span>
        <span className="hw-chips"><button type="button" className="hw-btn" disabled={!!why || !!busy} onClick={() => void save()}><Save size={16} /> Save</button>
          <button type="button" className="hw-btn" disabled={!!why || !!busy} title="Save it, then print it or download it in Word or PDF" onClick={async () => { const id = await save(true); if (id) navigate('/teacher/papers/' + id); }}><Printer size={16} /> Print</button>
          <button type="button" className="action primary" disabled={!!why || !!busy || starting} onClick={() => void begin()}><Play size={16} /> {starting ? 'Starting…' : 'Start Do Now'}</button></span>
      </div>
      <p className="ls-soft">To put a Do Now inside a full lesson, add a Do Now activity in <Link to="/teacher/lessons">My lessons</Link>.</p>
    </div>
  );
}
