// The lesson builder: the sequence on the left, the chosen activity on the
// right, and the running total against the length of the lesson.
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowUp, Copy, FileUp, GripVertical, History, Plus, Printer, Trash2 } from 'lucide-react';
import { useLearning } from '../learning/session';
import { isOffline, lessons, message, useLessons, type BlockType, type FullLesson, type LessonRow } from './api';
import { BlockEditor } from './BlockEditor';
import { cloneBlock, LENGTHS, mins, move, newBlock, totalMinutes, type Block } from './model';
import { StartButton } from './StartButton';
import { describe, unitName, useBank, type Briefs } from './Tasks';
import { SlidePicker } from './Uploads';
import { BlockContent, Dialog, Note, useAction } from './ui';

type Meta = Pick<LessonRow, 'title' | 'summary' | 'year_group' | 'course' | 'unit' | 'specs' | 'minutes' | 'kind'>;
type Draft = { meta: Meta; list: Block[] };
const YEARS = ['Year 7', 'Year 8', 'Year 9', 'Year 10', 'Year 11', 'Year 12', 'Year 13'];

export default function Builder() {
  const { id = '' } = useParams();
  const { client } = useLearning();
  const { data: loaded, error, load } = useLessons<FullLesson>(client, 'get', { id });
  const { data: types } = useLessons<BlockType[]>(client, 'types');
  if (!loaded || !types) return <div className="hw">{error ? <Note note={{ text: error, bad: true }} /> : <p role="status">Opening the lesson…</p>}{error && <Link to="/teacher/lessons">Back to My lessons</Link>}</div>;
  return loaded.library ? <LookInside lesson={loaded} types={types} /> : <Editor key={loaded.id + loaded.version + loaded.updated_at} loaded={loaded} types={types} reload={load} />;
}

function Editor({ loaded, types, reload }: { loaded: FullLesson; types: BlockType[]; reload: () => Promise<void> }) {
  const { client } = useLearning();
  const { bank } = useBank();
  const [draft, setDraft] = useState<Draft>(() => ({
    list: loaded.list,
    meta: { title: loaded.title, summary: loaded.summary, year_group: loaded.year_group, course: loaded.course, unit: loaded.unit, specs: loaded.specs, minutes: loaded.minutes, kind: loaded.kind },
  }));
  const [briefs, setBriefs] = useState<Briefs>(loaded.bank);
  const [at, setAt] = useState(loaded.list[0]?.id ?? '');
  const [adding, setAdding] = useState(!loaded.list.length);
  const [dialog, setDialog] = useState<'' | 'slides' | 'versions'>('');
  const [removed, setRemoved] = useState<{ block: Block; at: number }>();
  const [status, setStatus] = useState<'saved' | 'saving' | 'waiting' | 'offline' | 'conflict' | 'error'>('saved');
  const [problem, setProblem] = useState('');
  const editor = useRef<HTMLDivElement>(null);

  // ------------------------------------------------------------- autosave
  const now = useRef(draft);
  now.current = draft;
  const kept = useRef({ seen: loaded.updated_at, text: JSON.stringify(draft) });
  const clash = useRef(false);
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  const save = useCallback((): Promise<boolean> => {
    const go = async () => {
      const text = JSON.stringify(now.current);
      if (text === kept.current.text) return true;
      if (clash.current) return false;
      const { meta, list } = now.current;
      setStatus('saving');
      try {
        const r = await lessons<LessonRow & { conflict?: boolean }>(client, 'save', { id: loaded.id, seen: kept.current.seen, ...meta, title: meta.title.trim() || 'Untitled lesson', list });
        if (r.conflict) {
          clash.current = true;
          setStatus('conflict');
          return false;
        }
        kept.current = { seen: r.updated_at, text };
        setProblem('');
        setStatus(JSON.stringify(now.current) === text ? 'saved' : 'waiting');
        return true;
      } catch (e) {
        setProblem(message(e));
        setStatus(isOffline(e) ? 'offline' : 'error');
        return false;
      }
    };
    return (queue.current = queue.current.then(go, go));
  }, [client, loaded.id]);
  const stuck = status === 'conflict';
  useEffect(() => {
    if (stuck || JSON.stringify(draft) === kept.current.text) return;
    setStatus((s) => (s === 'offline' || s === 'error' ? s : 'waiting'));
    const t = setTimeout(() => void save(), 1200);
    return () => clearTimeout(t);
  }, [draft, save, stuck]);
  useEffect(() => {
    const again = () => void save();
    const leaving = (e: BeforeUnloadEvent) => { if (JSON.stringify(now.current) !== kept.current.text) { void save(); e.preventDefault(); } };
    const retry = setInterval(() => { if (JSON.stringify(now.current) !== kept.current.text) void save(); }, 15000);
    window.addEventListener('online', again);
    window.addEventListener('beforeunload', leaving);
    return () => { clearInterval(retry); window.removeEventListener('online', again); window.removeEventListener('beforeunload', leaving); void save(); };
  }, [save]);
  useEffect(() => { document.title = `${draft.meta.title || 'Lesson'} · ITCraft Lab`; }, [draft.meta.title]);

  // ------------------------------------------------------------- the list
  const { meta, list } = draft;
  const setMeta = (p: Partial<Meta>) => setDraft((d) => ({ ...d, meta: { ...d.meta, ...p } }));
  const setList = (next: (l: Block[]) => Block[]) => setDraft((d) => ({ ...d, list: next(d.list) }));
  const index = Math.max(0, list.findIndex((b) => b.id === at));
  const block = list[index];
  const insert = (blocks: Block[], after = list.length ? index : -1) => {
    setList((l) => [...l.slice(0, after + 1), ...blocks, ...l.slice(after + 1)]);
    setAt(blocks[0].id);
    setAdding(false);
    setTimeout(() => editor.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }), 0);
  };
  const remove = (i: number) => {
    setRemoved({ block: list[i], at: i });
    setList((l) => l.filter((_, n) => n !== i));
    if (list[i].id === at) setAt(list[i + 1]?.id ?? list[i - 1]?.id ?? '');
  };
  const total = totalMinutes(list);
  const over = Math.round((total - meta.minutes) * 10) / 10;
  const [custom, setCustom] = useState(!LENGTHS.includes(meta.minutes));
  const words = { saved: 'All changes saved', saving: 'Saving…', waiting: 'Saving…', offline: 'Offline. Your changes will save when you reconnect.', conflict: '', error: problem }[status];

  return (
    <div className="hw ls-builder">
      <header className="hw-head">
        <div className="ls-titleedit"><Link to="/teacher/lessons" className="hw-quiet"><ArrowLeft size={15} /> My lessons</Link>
          <input className="ls-name" aria-label="Lesson title" value={meta.title} maxLength={120} onFocus={(e) => meta.title === 'Untitled lesson' && e.target.select()} onChange={(e) => setMeta({ title: e.target.value })} />
          <span className={'ls-soft' + (status === 'offline' || status === 'error' ? ' ls-try' : '')} role="status">{words}</span></div>
        <span className="hw-chips"><button type="button" className="icon-btn" title="Earlier versions" aria-label="Earlier versions" onClick={() => setDialog('versions')}><History size={18} /></button>
          <Link className="icon-btn" title="Print" aria-label="Print" to={'/teacher/lessons/print/' + loaded.id} onClick={() => void save()}><Printer size={18} /></Link>
          {list.length > 0 && meta.kind !== 'template' && <StartButton lesson={loaded.id} before={save} primary />}</span>
      </header>
      {stuck && <p className="hw-alert" role="alert">This lesson was changed in another tab or on another device. <button type="button" className="hw-quiet" onClick={() => void reload()}>Open the newer version</button> or <button type="button" className="hw-quiet" onClick={async () => {
        const r = await lessons<LessonRow>(client, 'save', { ...meta, title: `${meta.title} (my copy)`.slice(0, 120), list: list.map(cloneBlock) }).catch((e) => { setProblem(message(e)); return undefined; });
        if (r) window.location.hash = '#/teacher/lessons/edit/' + r.id;
      }}>keep mine as a copy</button>.</p>}

      <section className="panel ls-length" aria-label="Lesson length">
        <label className="ls-inline">Lesson length
          <select value={custom ? 'custom' : meta.minutes} onChange={(e) => { setCustom(e.target.value === 'custom'); if (e.target.value !== 'custom') setMeta({ minutes: Number(e.target.value) }); }}>{LENGTHS.map((m) => <option key={m} value={m}>{m} minutes</option>)}<option value="custom">Other</option></select>
          {custom && <input type="number" aria-label="Minutes" min={1} max={300} value={meta.minutes} onChange={(e) => setMeta({ minutes: Math.max(1, Math.min(300, Math.round(Number(e.target.value)) || 1)) })} />}</label>
        <div className={'ls-meter' + (over > 0 ? ' over' : '')} aria-hidden="true"><i style={{ width: `${Math.min(100, (total / meta.minutes) * 100)}%` }} /></div>
        <span role="status" className={over > 0 ? 'ls-try' : ''}><b>{mins(total)}</b> planned. {over > 0 ? `${mins(over)} too long. Shorten or remove an activity.` : over < 0 ? `${mins(-over)} spare.` : 'Exactly right.'}</span>
      </section>
      <details className="panel ls-options"><summary>Lesson details{meta.year_group || meta.unit ? <span className="ls-soft"> {[meta.year_group, meta.unit && bank && unitName(bank, meta.unit), meta.specs.join(', ')].filter(Boolean).join(' · ')}</span> : ''}</summary>
        <div className="ls-fields">
          <label>Short description<input value={meta.summary} maxLength={600} onChange={(e) => setMeta({ summary: e.target.value })} /></label>
          <div className="hw-row"><label>Year group<select value={meta.year_group} onChange={(e) => setMeta({ year_group: e.target.value })}><option value="">Any</option>{YEARS.map((y) => <option key={y}>{y}</option>)}</select></label>
            <label className="grow">Unit<select value={meta.unit ?? ''} onChange={(e) => setMeta({ unit: e.target.value || null, course: bank?.units.find((u) => u.id === e.target.value)?.course ?? null, specs: [] })}><option value="">Not set</option>{bank?.units.map((u) => <option key={u.id} value={u.id}>{unitName(bank, u.id)}</option>)}</select></label></div>
          {meta.unit && bank && <fieldset className="hw-pick"><legend>Specification points covered</legend>{bank.specs.filter((s) => s.unit === meta.unit).map((s) => <label key={s.code}><input type="checkbox" checked={meta.specs.includes(s.code)} onChange={() => setMeta({ specs: meta.specs.includes(s.code) ? meta.specs.filter((x) => x !== s.code) : [...meta.specs, s.code] })} /><span>{s.code} {s.title}</span></label>)}</fieldset>}
        </div></details>

      <div className="ls-build">
        <Sequence list={list} types={types} at={block?.id} onPick={setAt} onMove={(a, b) => setList((l) => move(l, a, b))} onCopy={(i) => insert([cloneBlock(list[i])], i)} onRemove={remove}>
          {removed && <p className="hw-notice" role="status">Removed “{removed.block.title}”. <button type="button" className="hw-quiet" onClick={() => { setList((l) => [...l.slice(0, removed.at), removed.block, ...l.slice(removed.at)]); setAt(removed.block.id); setRemoved(undefined); }}>Undo</button></p>}
          <div className="hw-chips"><button type="button" className="hw-btn primary" onClick={() => setAdding(true)}><Plus size={16} /> Add activity</button><button type="button" className="hw-btn" onClick={() => setDialog('slides')}><FileUp size={16} /> Slides</button></div>
        </Sequence>
        <div ref={editor}>
          {block ? <section className="panel" key={block.id}><p className="ls-soft">{types.find((t) => t.type === block.type)?.label}</p>
            <BlockEditor block={block} type={types.find((t) => t.type === block.type)} briefs={briefs} unit={meta.unit} spec={meta.specs[0]} onBriefs={(b) => setBriefs((x) => ({ ...x, ...b }))}
              onChange={(b) => setList((l) => l.map((x) => (x.id === b.id ? b : x)))} /></section>
            : <section className="panel ls-centre"><h2>Add your first activity</h2><p>A good order: Do Now, objectives, teach, check, practise, exit ticket.</p>
              <span className="hw-chips"><button type="button" className="action primary" onClick={() => setAdding(true)}><Plus size={16} /> Add activity</button><button type="button" className="hw-btn" onClick={() => insert(starterPlan(types))}>Use that order</button></span></section>}
        </div>
      </div>
      {adding && list.length > 0 || adding && !block ? <Palette types={types} onClose={() => setAdding(false)} onPick={(t) => insert([newBlock(t.type, t.label, t.minutes)])} /> : null}
      {dialog === 'slides' && <SlidePicker onClose={() => setDialog('')} onAdd={(blocks) => { insert(blocks); setDialog(''); }} />}
      {dialog === 'versions' && <Versions id={loaded.id} onClose={() => setDialog('')} onRestored={reload} before={save} />}
    </div>
  );
}

const starterPlan = (types: BlockType[]): Block[] =>
  ['do_now', 'objectives', 'slide', 'modelling', 'diagnostic', 'independent', 'exit_ticket'].flatMap((k) => {
    const t = types.find((x) => x.type === k);
    return t ? [newBlock(k, t.label, t.minutes)] : [];
  });

function Sequence({ list, types, at, onPick, onMove, onCopy, onRemove, children }: {
  list: Block[]; types: BlockType[]; at?: string; onPick: (id: string) => void; onMove: (from: number, to: number) => void; onCopy: (i: number) => void; onRemove: (i: number) => void; children: React.ReactNode;
}) {
  const [from, setFrom] = useState<number>();
  const [over, setOver] = useState<number>();
  const [said, setSaid] = useState('');
  const label = useMemo(() => new Map(types.map((t) => [t.type, t.label])), [types]);
  const place = (e: DragEvent, i: number) => {
    if (from === undefined) return;
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    setOver(e.clientY > box.top + box.height / 2 ? i + 1 : i);
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    if (from !== undefined && over !== undefined) onMove(from, over > from ? over - 1 : over);
    setFrom(undefined);
    setOver(undefined);
  };
  const step = (i: number, to: number) => {
    onMove(i, to);
    setSaid(`${list[i].title} is now number ${to + 1} of ${list.length}.`);
  };
  return (
    <nav className="panel ls-order" aria-label="Lesson sequence">
      <ol onDrop={drop} onDragOver={(e) => from !== undefined && e.preventDefault()}>
        {list.map((b, i) => (
          <li key={b.id} className={[b.id === at ? 'on' : '', from === i ? 'moving' : '', over === i ? 'before' : '', over === i + 1 && i === list.length - 1 ? 'after' : ''].join(' ')} draggable
            onDragStart={(e) => { setFrom(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', b.title); }} onDragOver={(e) => place(e, i)} onDragEnd={() => { setFrom(undefined); setOver(undefined); }}>
            <GripVertical size={16} aria-hidden="true" />
            <button type="button" className="ls-pickblock" aria-current={b.id === at ? 'true' : undefined} onClick={() => onPick(b.id)}><b>{b.title || label.get(b.type)}</b><small>{label.get(b.type)} · {mins(b.minutes)}{b.tasks.length > 0 && ` · ${b.tasks.length} ${b.tasks.length === 1 ? 'task' : 'tasks'}`}</small></button>
            {b.id === at && <span className="ls-rowtools">
              <button type="button" className="icon-btn" aria-label={`Move ${b.title} up`} disabled={i === 0} onClick={() => step(i, i - 1)}><ArrowUp size={16} /></button>
              <button type="button" className="icon-btn" aria-label={`Move ${b.title} down`} disabled={i === list.length - 1} onClick={() => step(i, i + 1)}><ArrowDown size={16} /></button>
              <button type="button" className="icon-btn" aria-label={`Duplicate ${b.title}`} onClick={() => onCopy(i)}><Copy size={16} /></button>
              <button type="button" className="icon-btn" aria-label={`Remove ${b.title}`} onClick={() => onRemove(i)}><Trash2 size={16} /></button></span>}
          </li>
        ))}
      </ol>
      <p className="sr-only" role="status">{said}</p>
      {children}
    </nav>
  );
}

function Palette({ types, onPick, onClose }: { types: BlockType[]; onPick: (t: BlockType) => void; onClose: () => void }) {
  const groups = [...new Set(types.map((t) => t.grp))];
  return (
    <Dialog title="Add an activity" onClose={onClose} wide>
      {groups.map((g) => <section key={g} className="ls-palette"><h3>{g}</h3><ul>{types.filter((t) => t.grp === g).map((t) => <li key={t.type}><button type="button" onClick={() => onPick(t)}><b>{t.label}</b><small>{t.hint}</small></button></li>)}</ul></section>)}
    </Dialog>
  );
}

function Versions({ id, onClose, onRestored, before }: { id: string; onClose: () => void; onRestored: () => Promise<void>; before: () => Promise<boolean> }) {
  const { client } = useLearning();
  const { data, error } = useLessons<{ version: number; at: string; title: string; blocks: number }[]>(client, 'versions', { id });
  const { busy, note, run } = useAction();
  return (
    <Dialog title="Earlier versions" onClose={onClose}>
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      <p>A copy is kept each time you teach the lesson.</p>
      <ul className="ls-files">{data?.map((v) => <li key={v.version}><span><b>{v.title}</b><small>{new Date(v.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · {v.blocks} activities</small></span>
        <button type="button" className="hw-btn" disabled={!!busy} onClick={async () => { if (!(await before())) return; if (await run('restore', () => lessons(client, 'restore', { id, version: v.version }))) { onClose(); await onRestored(); } }}>Restore</button></li>)}</ul>
      {data?.length === 0 && <p>There are none yet.</p>}
    </Dialog>
  );
}

/** Ready-made lessons can be read and taught, and copied to change. */
function LookInside({ lesson, types }: { lesson: FullLesson; types: BlockType[] }) {
  const { client } = useLearning();
  const navigate = useNavigate();
  const { bank } = useBank();
  const { busy, note, run } = useAction();
  return (
    <div className="hw ls-inside">
      <header className="hw-head"><div><Link to="/teacher/lessons?tab=library" className="hw-quiet"><ArrowLeft size={15} /> Ready-made lessons</Link><h1>{lesson.title}</h1><p>{lesson.summary}</p></div>
        <span className="hw-chips"><Link className="hw-btn" to={'/teacher/lessons/print/' + lesson.id}><Printer size={16} /> Print</Link>
          <button type="button" className="hw-btn" disabled={!!busy} onClick={async () => { const r = await run('copy', () => lessons<LessonRow>(client, 'duplicate', { id: lesson.id, kind: 'lesson', title: lesson.title })); if (r) navigate('/teacher/lessons/edit/' + r.id); }}><Copy size={16} /> Use and edit</button><StartButton lesson={lesson.id} primary /></span></header>
      <Note note={note} />
      <p className="ls-soft">{[lesson.year_group, mins(totalMinutes(lesson.list)), `${lesson.list.length} activities`, lesson.specs.join(', ')].filter(Boolean).join(' · ')}</p>
      {lesson.list.map((b, i) => (
        <details key={b.id} className="panel"><summary>{i + 1}. {b.title} <span className="ls-soft">{types.find((t) => t.type === b.type)?.label} · {mins(b.minutes)}</span></summary>
          <div className="ls-fields"><BlockContent block={{ ...b, timer: { stages: [], state: 'idle', hidden: false }, show: 'all' }} />
            {b.tasks.length > 0 && <ol className="ls-plain">{b.tasks.map((t, n) => { const d = describe(t, lesson.bank, bank); return <li key={n}>{d.title} <span className="ls-soft">{d.note}</span></li>; })}</ol>}
            {(b.notes.teacher || b.notes.model) && <aside className="panel ls-private">{b.notes.teacher && <><h3>Teacher notes</h3><p>{b.notes.teacher}</p></>}{b.notes.model && <><h3>Model answer</h3><p>{b.notes.model}</p></>}</aside>}</div></details>
      ))}
    </div>
  );
}
