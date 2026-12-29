// The lesson editor: slides on the left, the slide in the middle, and what can
// be changed about it on the right.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, CalendarPlus, ChevronDown, Code2, Download, Eye, FileText, FileUp, History, Image, LayoutTemplate, ListOrdered, MoreHorizontal, MousePointerClick, Palette, PanelRight, Plus, Printer, Redo2, Settings2, Shapes, Sigma, Sparkles, SquarePlus, Table2, Type, Undo2, Workflow } from 'lucide-react';
import { useLearning } from '../../learning/session';
import { ART_NAMES } from '../art';
import { isOffline, lessons, message, useLessons, type BlockType, type FullLesson, type LessonRow, type Resource } from '../api';
import { BlockEditor } from '../BlockEditor';
import { blockFrom, LESSONS, lessonBlocks, type SlideTemplate } from '../canvas/templates';
import { pointsOf } from '../canvas/geom';
import { clicks, lengthOf, newTable, newText, renumber, retheme, uid, type Canvas, type Design, type Obj } from '../canvas/doc';
import { SlideEditor, type Editing, type EditorApi } from '../canvas/SlideEditor';
import type { TextApi } from '../canvas/RichText';
import { cloneBlock, move, totalMinutes, type Block } from '../model';
import { uploadPicture } from '../OwnQuestion';
import { ASSESS } from '../assess';
import { SetWork } from '../SetWork';
import { StartButton } from '../StartButton';
import { describe, useBank, type Briefs } from '../Tasks';
import { Dialog, Picture, Screen, ThemeControls } from '../ui';
import { become, asSlide, isPlain, newActivity, writeQuestions, type Activity } from './activities';
import { Menu, Tool } from './bits';
import { AddPanel, type Adding } from './AddPanel';
import { PlanView } from './PlanView';
import { Convert, LayoutPicker, TasksDialog, ThemeDialog } from './Dialogs';
import { Assign, Details, Versions, type Meta } from './Extras';
import { ImportDialog } from './Import';
import { Navigator } from './Navigator';
import { Panel, type Tab } from './Panel';
import { Show } from './Show';
import { WorkbookTab } from './Workbook';
import './studio.css';

type Doc = { meta: Meta; design: Design; list: Block[] };
type Open = '' | 'layout' | 'relayout' | 'activity' | 'convert' | 'tasks' | 'theme' | 'import' | 'versions' | 'details' | 'assign' | 'show' | 'original' | 'templates';
const SHAPES: [string, string][] = [['rect', 'Rectangle'], ['roundRect', 'Rounded box'], ['ellipse', 'Circle'], ['triangle', 'Triangle'], ['diamond', 'Diamond'], ['hexagon', 'Hexagon'], ['chevron', 'Chevron'], ['rightArrow', 'Arrow right'], ['leftArrow', 'Arrow left'], ['upArrow', 'Arrow up'], ['downArrow', 'Arrow down'], ['star5', 'Star']];
const typing = (e: KeyboardEvent) => { const t = e.target as HTMLElement; return t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName); };

/** The class gets what is on the screen, so the last change is saved first. */
function SetWhenSaved({ save, children }: { save: () => Promise<boolean>; children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => { void save().then(setReady); }, [save]);
  return ready ? <>{children}</> : null;
}

export function Studio({ loaded, types, reload }: { loaded: FullLesson; types: BlockType[]; reload: () => Promise<void> }) {
  const { client, user } = useLearning();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { bank } = useBank();
  const [doc, setDoc] = useState<Doc>(() => ({ list: loaded.list, design: loaded.design ?? {}, meta: { title: loaded.title, summary: loaded.summary, year_group: loaded.year_group, course: loaded.course, unit: loaded.unit, specs: loaded.specs, minutes: loaded.minutes, kind: loaded.kind, folder: loaded.folder ?? '', details: loaded.details ?? {} } }));
  const [briefs, setBriefs] = useState<Briefs>(loaded.bank);
  const [at, setAt] = useState(loaded.list[0]?.id ?? '');
  const [sel, setSel] = useState<string[]>([]);
  const [editing, setEditing] = useState<Editing>();
  const [tab, setTab] = useState<Tab>(loaded.kind === 'activity' && loaded.list[0]?.type === 'flashcards' ? 'activity' : 'slide');
  const [panel, setPanel] = useState(true);
  const [book, setBook] = useState(false);
  const [plan, setPlan] = useState(params.get('view') === 'plan');
  const [open, setOpen] = useState<Open>(loaded.list.length && ['tasks', 'show'].includes(params.get('open') ?? '') ? (params.get('open') as Open) : '');
  const [adding, setAdding] = useState<Activity>(); // the activity a slide is becoming
  const [zoom, setZoom] = useState(0);
  const [steps, setSteps] = useState(true);
  const [note, setNote] = useState('');
  const [, caret] = useState(0);
  const api = useRef<EditorApi>(null);
  const textApi = useRef<TextApi>(null);
  const picture = useRef<HTMLInputElement>(null);
  const [replacing, setReplacing] = useState(false);

  // ---------------------------------------------------------- undo and redo
  const now = useRef(doc);
  now.current = doc;
  const past = useRef<Doc[]>([]), future = useRef<Doc[]>([]);
  const last = useRef({ tag: '', at: 0 });
  /** `tag` joins quick changes of one kind into a single undo. */
  const change = useCallback((go: (d: Doc) => Doc, tag?: string) => {
    const before = now.current, next = go(before);
    if (next === before) return;
    const t = Date.now();
    if (!tag || last.current.tag !== tag || t - last.current.at > 1500) { past.current = [...past.current.slice(-99), before]; }
    last.current = { tag: tag ?? '', at: t };
    future.current = [];
    now.current = next;
    setDoc(next);
  }, []);
  const step = useCallback((from: typeof past, to: typeof past) => {
    const d = from.current.pop();
    if (!d) return;
    to.current.push(now.current);
    last.current.tag = '';
    // Go to the slide that changes, so the undo can be seen.
    const seen = d.list.find((b) => !now.current.list.includes(b));
    now.current = d;
    setDoc(d);
    setEditing(undefined);
    setSel([]);
    setAt((x) => seen?.id ?? (d.list.some((b) => b.id === x) ? x : d.list[0]?.id ?? ''));
  }, []);
  const undo = useCallback(() => step(past, future), [step]);
  const redo = useCallback(() => step(future, past), [step]);

  // --------------------------------------------------------------- autosave
  const [status, setStatus] = useState<'saved' | 'saving' | 'waiting' | 'offline' | 'conflict' | 'error'>('saved');
  const [problem, setProblem] = useState('');
  const kept = useRef<{ seen: string; doc: Doc; blocks: Map<string, Block> }>({ seen: loaded.updated_at, doc, blocks: new Map(doc.list.map((b) => [b.id, b])) });
  const clash = useRef(false);
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  const save = useCallback((): Promise<boolean> => {
    const go = async (): Promise<boolean> => {
      const d = now.current;
      if (d === kept.current.doc) return true;
      if (clash.current) return false;
      setStatus('saving');
      try {
        type Saved = LessonRow & { conflict?: boolean; resend?: boolean };
        const send = (all: boolean) => lessons<Saved>(client, 'save', { id: loaded.id, seen: kept.current.seen, ...d.meta, ...(d.meta.kind === 'assessment' ? { minutes: Math.min(300, Math.max(5, Math.round(totalMinutes(d.list)))) } : {}), title: d.meta.title.trim() || 'Untitled lesson', design: d.design, list: d.list.map((b) => (!all && kept.current.blocks.get(b.id) === b ? { same: b.id } : b)) });
        let r = await send(false);
        if (r.resend) r = await send(true);
        if (r.conflict) { clash.current = true; setStatus('conflict'); return false; }
        kept.current = { seen: r.updated_at, doc: d, blocks: new Map(d.list.map((b) => [b.id, b])) };
        setProblem('');
        setStatus(now.current === d ? 'saved' : 'waiting');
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
    if (stuck) return;
    // Undone back to what is already saved.
    if (doc === kept.current.doc) return setStatus((s) => (s === 'waiting' ? 'saved' : s));
    setStatus((s) => (s === 'offline' || s === 'error' ? s : 'waiting'));
    const t = setTimeout(() => void save(), 1200);
    return () => clearTimeout(t);
  }, [doc, save, stuck]);
  useEffect(() => {
    const again = () => void save();
    const leaving = (e: BeforeUnloadEvent) => { if (now.current !== kept.current.doc) { void save(); e.preventDefault(); } };
    const retry = setInterval(() => { if (now.current !== kept.current.doc) void save(); }, 15000);
    window.addEventListener('online', again);
    window.addEventListener('beforeunload', leaving);
    return () => { clearInterval(retry); window.removeEventListener('online', again); window.removeEventListener('beforeunload', leaving); void save(); };
  }, [save]);
  useEffect(() => { document.title = `${doc.meta.title || 'Lesson'} · ITCraft Lab`; }, [doc.meta.title]);

  // ------------------------------------------------------------- the slides
  const { meta, design, list } = doc;
  const setMeta = (p: Partial<Meta>) => change((d) => ({ ...d, meta: { ...d.meta, ...p } }), 'meta' + Object.keys(p).join());
  const setList = useCallback((go: (l: Block[]) => Block[], tag?: string) => change((d) => { const l = go(d.list); return l === d.list ? d : { ...d, list: l }; }, tag), [change]);
  const index = Math.max(0, list.findIndex((b) => b.id === at));
  const block = list[index] as Block | undefined;
  const canvas = block?.content.canvas;
  const pick = useCallback((id: string) => { setAt(id); setSel([]); setEditing(undefined); setTab((t) => (t === 'format' ? 'slide' : t)); setBook(false); }, []);
  const openSlide = (id: string) => { pick(id); setPlan(false); };
  const insert = useCallback((blocks: Block[], after: number) => {
    if (!blocks.length) return;
    setList((l) => [...l.slice(0, after + 1), ...blocks, ...l.slice(after + 1)]);
    pick(blocks[0].id);
  }, [pick, setList]);
  const put = useCallback((b: Block, tag?: string) => setList((l) => l.map((x) => (x.id === b.id ? b : x)), tag && tag + b.id), [setList]);
  const setCanvas = useCallback((c: Canvas, tag?: string) => {
    const b = now.current.list.find((x) => x.id === at);
    if (b) put({ ...b, content: { ...b.content, canvas: c } }, tag && 'canvas' + tag);
  }, [at, put]);
  const choose = useCallback((ids: string[]) => { setSel(ids); setTab((t) => (ids.length ? 'format' : t === 'format' ? 'slide' : t)); }, []);
  const place = (list: Obj[], edit = false) => { if (!canvas) return; setCanvas({ ...canvas, o: [...canvas.o, ...list] }); choose(list.map((o) => o.id)); setEditing(edit ? { id: list[0].id } : undefined); if (!edit) api.current?.focus(); };
  const remove = (i: number) => { const gone = list[i]; setList((l) => l.filter((_, n) => n !== i)); if (gone.id === at) pick(list[i + 1]?.id ?? list[i - 1]?.id ?? ''); setNote(`Deleted “${gone.title || 'slide'}”. Press Undo to bring it back.`); };
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(''), 7000); return () => clearTimeout(t); }, [note]);

  async function addPicture(f: File) {
    if (!user) return;
    setNote('Uploading the picture…');
    try {
      const size = await createImageBitmap(f).catch(() => undefined);
      const src = await uploadPicture(client, user.id, f);
      const old = replacing && canvas?.o.find((o) => o.id === sel[0]);
      if (old && old.k === 'image') setCanvas({ ...canvas!, o: canvas!.o.map((o) => (o.id === old.id ? { ...old, src, crop: undefined, h: size ? Math.round((old.w * size.height) / size.width) : old.h } : o)) });
      else {
        const k = size ? Math.min(1, 700 / size.width, 480 / size.height) : 1, w = Math.round((size?.width ?? 480) * k), h = Math.round((size?.height ?? 320) * k);
        place([{ id: uid(), k: 'image', src, x: Math.round(640 - w / 2), y: Math.round(380 - h / 2), w, h }]);
      }
      setNote('');
    } catch (e) { setNote(message(e)); }
    setReplacing(false);
  }
  function link() {
    const url = prompt('Web address. Leave it empty to remove the link.', 'https://');
    if (url === null) return;
    const a = /^https?:\/\/[^\s]+\.[^\s]+/i.test(url.trim()) ? url.trim() : undefined;
    if (!a && url.trim() && url.trim() !== 'https://') return setNote('Enter a full web address that starts with https://');
    api.current?.look({ a, ...(a ? { u: 1 } : { u: undefined }) });
  }
  // A new slide goes after the one being looked at.
  const isEmpty = (o: Obj) => o.k === 'shape' && !!o.hint && !lengthOf(o.p ?? []);
  /** Nothing of the teacher's is on it: a title, places to fill in, and the numbers beside them. */
  const isBare = (c?: Canvas) => !!c && !c.bg.img && c.o.every((o) => isEmpty(o) || (o.k === 'shape' && (o.role === 'title' || (c.o.some(isEmpty) && !(o.p ?? []).some((p) => p.r.some((r) => /\p{L}{2}/u.test(r.t)))))));
  const writeOut = (b: Block): Block => ({ ...b, content: { ...b.content, canvas: writeQuestions(b, b.tasks.map((t) => describe(t, briefs, bank).title)) } });
  /** A new activity's slide shows its questions, unless the teacher has put something on it. */
  const tasksDone = () => { if (block?.tasks.length && isBare(canvas)) put(writeOut(block)); setOpen(''); };
  const added = (a: Adding) => {
    if (a.briefs) setBriefs((x) => ({ ...x, ...a.briefs }));
    // Questions for a Do Now go into the empty Do Now already in the plan.
    const [one] = a.blocks, hole = a.blocks.length === 1 && one.tasks.length ? list.find((b) => b.type === one.type && !b.tasks.length) : undefined;
    if (hole) {
      const full = { ...hole, tasks: one.tasks };
      setList((l) => l.map((b) => (b.id !== hole.id ? b : isBare(hole.content.canvas) ? { ...full, content: { ...full.content, canvas: writeQuestions(full, full.tasks.map((t) => describe(t, { ...briefs, ...a.briefs }, bank).title)) } } : full)));
      setOpen('');
      return setNote(`Added ${one.tasks.length === 1 ? 'a question' : `${one.tasks.length} questions`} to “${hole.title}”.`);
    }
    // Questions that come with it are written on its slide straight away.
    insert(a.blocks.map((b) => (b.tasks.length && isBare(b.content.canvas) ? { ...b, content: { ...b.content, canvas: writeQuestions(b, b.tasks.map((t) => describe(t, { ...briefs, ...a.briefs }, bank).title)) } } : b)), list.length ? index : -1);
    setTab('activity');
    setOpen(a.tasks ? 'tasks' : '');
    if (!a.tasks) setNote(`Added ${a.blocks.length === 1 ? `“${a.blocks[0].title}”` : `${a.blocks.length} activities`}.`);
  };
  const fromLayout = (t: SlideTemplate | Block) => {
    const b = 'make' in t ? blockFrom(t) : cloneBlock(t);
    if (open === 'relayout' && block) {
      // Keep the words: they move into the new layout's matching boxes, in order.
      const next = b.content.canvas!;
      if (canvas?.o.some((o) => o.k === 'shape' && lengthOf(o.p ?? []))) next.o = pour(canvas, next);
      put({ ...block, content: { ...block.content, canvas: next } });
    } else insert([b], index);
    setOpen('');
  };
  const onTheme = (d: Design, all: boolean) => { change((x) => ({ ...x, design: d, list: all ? x.list.map((b) => (b.content.canvas?.bare && !b.content.canvas.bg.img ? { ...b, content: { ...b.content, canvas: retheme(b.content.canvas, d) } } : b)) : x.list })); setOpen(''); };
  const keepSlide = async (i: number) => {
    const name = prompt('Name this slide template', list[i].title);
    if (!name?.trim()) return;
    try { await lessons(client, 'save', { title: name.trim().slice(0, 120), kind: 'slide', minutes: 1, design, list: [cloneBlock(list[i])] }); setNote('Saved. Find it at the top of New slide.'); } catch (e) { setNote(message(e)); }
  };
  const keepLesson = async () => {
    if (!(await save())) return;
    try { await lessons(client, 'duplicate', { id: loaded.id, kind: 'template', title: meta.title }); setNote('Saved as a template. This lesson has not changed.'); } catch (e) { setNote(message(e)); }
  };

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (open || document.querySelector('dialog[open]')) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    const go = (f: () => void) => { e.preventDefault(); f(); };
    if (mod && k === 's') return go(() => void save());
    if (mod && k === 'm') return go(() => setOpen('layout'));
    if (typing(e)) return;
    if (mod && k === 'z') return go(e.shiftKey ? redo : undo);
    if (mod && k === 'y') return go(redo);
    if (e.key === 'F5') return go(() => setOpen('show'));
    if (e.key === 'PageDown' && list[index + 1]) return go(() => pick(list[index + 1].id));
    if (e.key === 'PageUp' && list[index - 1]) return go(() => pick(list[index - 1].id));
  };
  useEffect(() => { const on = (e: KeyboardEvent) => keys.current(e); window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on); }, []);

  const back = loaded.assess ? '/teacher/assessments/library' + (meta.kind === 'template' ? '?view=template' : '') : meta.kind === 'activity' ? '/teacher/tools' : '/teacher/lessons' + (meta.kind === 'template' ? '?tab=template' : '');
  const backName = loaded.assess ? 'Assessments' : meta.kind === 'activity' ? 'Tools' : 'My Lessons';
  const words = { saved: 'Saved', saving: 'Saving…', waiting: 'Saving…', offline: 'Offline. Changes are kept here and will save when you reconnect.', conflict: 'Changed elsewhere', error: problem }[status];
  const imported = useMemo(() => list.filter((b) => b.content.canvas?.bare && !b.content.canvas.bg.img).length, [list]);
  const shape = (geom: string): Obj => ({ id: uid(), k: 'shape', x: 520, y: 280, w: 240, h: geom === 'rect' || geom === 'roundRect' ? 140 : 200, geom: geom === 'rect' ? undefined : geom, fill: '@accent', an: 'm', p: [{ r: [{ t: '', s: 20, c: '@on' }], al: 'c' }] });
  const line = (arrow: boolean): Obj => ({ id: uid(), k: 'line', x: 440, y: 360, w: 400, h: 0, c: '@text', t: 3, ...(arrow ? { tail: 1 as const } : {}) });
  const item = (Icon: typeof Type, name: string, go: () => void, close: () => void) => <button key={name} type="button" className="st-item" onClick={() => { close(); go(); }}><Icon size={16} /> {name}</button>;

  return (
    <Screen title={meta.title} className="st-app">
      <header className="st-top hw">
        <Link className="icon-btn" to={back} aria-label={'Back to ' + backName} title={backName}><ArrowLeft size={18} /></Link>
        <div className="st-title"><input aria-label="Lesson title" value={meta.title} maxLength={120} onFocus={(e) => meta.title === 'Untitled lesson' && e.target.select()} onChange={(e) => setMeta({ title: e.target.value })} />
          <small role="status" className={status === 'offline' || status === 'error' ? 'ls-try' : ''}>{loaded.assess && ASSESS[loaded.assess].name + ' · '}{meta.kind === 'template' && 'Template · '}{words}</small></div>
        <Tool name="Undo (Ctrl+Z)" disabled={!past.current.length} onClick={undo}><Undo2 size={18} /></Tool><Tool name="Redo (Ctrl+Y)" disabled={!future.current.length} onClick={redo}><Redo2 size={18} /></Tool>
        <span className="st-gap" />
        {!plan && <><button type="button" className="hw-btn" onClick={() => setOpen('layout')} title="New slide (Ctrl+M)"><SquarePlus size={17} /> <span>Slide</span></button>
        <Menu name="Insert" className="hw-btn" disabled={!canvas || book} label={<><Plus size={17} /> <span>Insert</span><ChevronDown size={14} /></>}>{(close) => <div className="st-insert">
          {item(Type, 'Text box', () => place([newText(430, 320, '', { s: 24 })], true), close)}
          {item(MousePointerClick, 'Answer that appears on a click', () => place([{ ...newText(430, 320, 'Answer', { s: 20, b: 1, c: '@bg' }), geom: 'roundRect', rad: 0.16, fill: '@good', an: 'm', st: clicks(canvas) + 1 }], true), close)}
          {item(Image, 'Picture', () => { setReplacing(false); picture.current?.click(); }, close)}
          {item(Table2, 'Table', () => place([newTable(4, 3)]), close)}
          {item(Code2, 'Code', () => place([{ id: uid(), k: 'code', x: 240, y: 200, w: 800, h: 260, s: 18, code: 'name = input("Name? ")\nprint("Hello", name)' }]), close)}
          {item(Sigma, 'Maths', () => place([{ id: uid(), k: 'math', x: 440, y: 300, w: 400, h: 120, s: 36, m: '1/2 + 1/4 = 3/4' }]), close)}
          <p><Shapes size={14} /> Shapes</p><div className="st-shapes">{SHAPES.map(([g, name]) => <button key={g} type="button" title={name} aria-label={name} onClick={() => { close(); place([shape(g)]); }}><Glyph geom={g} /></button>)}
            <button type="button" title="Line" aria-label="Line" onClick={() => { close(); place([line(false)]); }}><svg viewBox="0 0 24 24"><path d="M3 21 21 3" stroke="currentColor" strokeWidth="2" /></svg></button><button type="button" title="Arrow" aria-label="Arrow" onClick={() => { close(); place([line(true)]); }}><svg viewBox="0 0 24 24"><path d="M3 21 20 4M11 4h9v9" stroke="currentColor" strokeWidth="2" fill="none" /></svg></button></div>
          <p><Workflow size={14} /> Diagrams</p>{Object.entries(ART_NAMES).map(([k, name]) => <button key={k} type="button" className="st-item" onClick={() => { close(); place([{ id: uid(), k: 'art', art: k, x: 290, y: 160, w: 700, h: 440 }]); }}>{name}</button>)}
        </div>}</Menu></>}
        <button type="button" className="hw-btn primary" onClick={() => { setAdding(undefined); setOpen('activity'); }}><Sparkles size={17} /> Add activity</button>
        <button type="button" className="hw-btn wide-only" onClick={() => setOpen('theme')} title="Theme"><Palette size={17} /> <span>Theme</span></button>
        <button type="button" className="hw-btn" aria-pressed={plan} onClick={() => { setPlan(!plan); setBook(false); }} title="Plan"><ListOrdered size={17} /> <span>Plan</span></button>
        <button type="button" className="hw-btn" aria-pressed={book} onClick={() => { setBook(!book); setPlan(false); }} title="Workbook"><BookOpen size={17} /> <span>Workbook</span></button>
        <span className="st-gap" />
        <button type="button" className="hw-btn" onClick={() => setOpen('show')} title="Preview (F5)" disabled={!list.length}><Eye size={17} /> <span>Preview</span></button>
        {(meta.kind === 'lesson' || meta.kind === 'assessment' || meta.kind === 'activity') && <><button type="button" className="hw-btn wide-only" onClick={() => setOpen('assign')} disabled={!list.length}><CalendarPlus size={17} /> <span>{meta.kind === 'assessment' ? 'Set for a class' : 'Assign'}</span></button><StartButton lesson={loaded.id} before={save} label={meta.kind === 'assessment' ? 'Start live' : 'Present'} primary /></>}
        <Menu name="More" className="icon-btn" side="right" label={<MoreHorizontal size={19} />}>{(close) => <>
          {item(Settings2, 'Lesson details and length', () => setOpen('details'), close)}{item(Palette, 'Theme', () => setOpen('theme'), close)}{(meta.kind === 'lesson' || meta.kind === 'assessment' || meta.kind === 'activity') && item(CalendarPlus, 'Assign to a class', () => setOpen('assign'), close)}
          {item(FileUp, 'Add slides from PowerPoint or PDF', () => setOpen('import'), close)}{item(LayoutTemplate, 'Add a lesson template', () => setOpen('templates'), close)}{item(LayoutTemplate, 'Save lesson as a template', () => void keepLesson(), close)}
          {item(Download, 'Download as PowerPoint', async () => { setNote('Making the PowerPoint…'); try { const { savePptx } = await import('../canvas/toPptx'); const left = await savePptx({ client, title: meta.title, design, list, titles: (b) => b.tasks.map((t) => describe(t, briefs, bank).title) }); setNote(left.length ? 'Downloaded. ' + left.join(' ') : 'Downloaded. Words, shapes and tables can be edited in PowerPoint.'); } catch (e) { setNote(message(e)); } }, close)}
          {item(Printer, 'Print, PDF and workbooks', async () => { if (await save()) navigate('/teacher/lessons/print/' + loaded.id); }, close)}{item(FileText, 'Questions as a worksheet', async () => { if (await save()) navigate('/teacher/papers/' + loaded.id); }, close)}{item(History, 'Earlier versions', () => setOpen('versions'), close)}
          <div className="st-look"><ThemeControls /></div></>}</Menu>
      </header>
      {stuck && <p className="hw-alert st-alert" role="alert">This lesson was changed in another tab or on another device. <button type="button" className="hw-quiet" onClick={() => void reload()}>Open the newer version</button> or <button type="button" className="hw-quiet" onClick={async () => {
        const r = await lessons<LessonRow>(client, 'save', { ...meta, design, title: `${meta.title} (my copy)`.slice(0, 120), list: list.map(cloneBlock) }).catch((e) => { setNote(message(e)); return undefined; });
        if (r) navigate('/teacher/lessons/edit/' + r.id);
      }}>keep mine as a copy</button>.</p>}
      {plan ? <PlanView list={list} types={types} meta={meta} briefs={briefs} design={design} status={words} onBlock={put} onList={setList} onReady={(ready) => setMeta({ details: { ...meta.details, ready } })} onDetails={() => setOpen('details')} onAdd={(after) => { if (list[after]) setAt(list[after].id); setOpen('activity'); }} onSlide={openSlide} onTasks={(id) => { setAt(id); setOpen('tasks'); }} onTemplate={() => void keepLesson()} onPreview={() => setOpen('show')} onRemove={remove} />
        : <div className={'st-body' + (panel && !book && block ? '' : ' nopanel')}>
        <Navigator list={list} types={types} design={design} at={block?.id} onPick={pick} onMove={(a, b) => setList((l) => move(l, a, b))} minutes={meta.minutes} assess={meta.kind === 'assessment'} onLength={() => setOpen('details')} act={{
          duplicate: (i) => insert([cloneBlock(list[i])], i), remove, after: (i) => { setAt(list[i].id); setOpen('layout'); }, keep: (i) => void keepSlide(i), hide: (i) => put({ ...list[i], settings: { ...list[i].settings, hidden: !list[i].settings.hidden || undefined } }),
          section: (i) => { const name = prompt('Section name. Leave it empty to remove the section.', list[i].settings.section ?? ''); if (name !== null) put({ ...list[i], settings: { ...list[i].settings, section: name.trim().slice(0, 60) || undefined } }); },
        }} />
        {book ? <WorkbookTab list={list} briefs={briefs} onBriefs={(b) => setBriefs((x) => ({ ...x, ...b }))} onList={setList} design={design} unit={meta.unit} spec={meta.specs[0]} onShow={pick} />
          : !block ? <main className="st-empty hw"><h1>Start your lesson</h1><p>Use your own PowerPoint, a layout or a whole lesson structure.</p><ul className="st-activities two"><li><button type="button" onClick={() => setOpen('import')}><b>Upload a PowerPoint</b><small>Your slides, notes and click-to-reveal answers.</small></button></li><li><button type="button" onClick={() => setOpen('layout')}><b>Add a slide</b><small>33 layouts, or start blank.</small></button></li><li><button type="button" onClick={() => setOpen('templates')}><b>Use a lesson structure</b><small>Such as I Do, We Do, You Do.</small></button></li><li><button type="button" onClick={() => setOpen('activity')}><b>Add an activity</b><small>Do Now, whiteboard, quiz and more.</small></button></li></ul></main>
          : <main className="st-centre">
            {canvas ? <SlideEditor key={block.id} canvas={canvas} design={design} number={index + 1} sel={sel} onSel={choose} editing={editing} onEditing={setEditing} onChange={setCanvas} onPicture={(f) => void addPicture(f)} api={api} textApi={textApi} zoom={zoom} showSteps={steps} onCaret={() => caret((n) => n + 1)} />
              : <div className="st-form hw"><section className="panel"><p className="ls-row"><span className="ls-soft">{types.find((t) => t.type === block.type)?.label}</span><button type="button" className="hw-btn" onClick={() => put({ ...block, content: asSlide(block) })}>Make this an editable slide</button></p>
                <BlockEditor key={block.id} block={block} type={types.find((t) => t.type === block.type)} briefs={briefs} unit={meta.unit} spec={meta.specs[0]} onBriefs={(b) => setBriefs((x) => ({ ...x, ...b }))} onChange={(b) => put(b, 'form')} /></section></div>}
            <footer className="st-foot hw"><span>Slide {index + 1} of {list.length}</span>{canvas && <><label className="ls-tick"><input type="checkbox" checked={steps} onChange={(e) => setSteps(e.target.checked)} /> Show click numbers{clicks(canvas) > 0 && ` (${clicks(canvas)})`}</label>
              <span className="st-gap" />{isPlain(block) && !block.notes.asks?.length && <><button type="button" className="hw-btn st-turn" onClick={() => { setAdding(undefined); setOpen('convert'); }}><Sparkles size={15} /> Turn this slide into an activity</button><span className="st-gap" /></>}<label className="ls-inline">Zoom <select value={zoom} onChange={(e) => setZoom(Number(e.target.value))}><option value={0}>Fit</option>{[0.5, 0.75, 1, 1.5, 2].map((z) => <option key={z} value={z}>{z * 100}%</option>)}</select></label></>}
              <Tool name={panel ? 'Hide the panel' : 'Show the panel'} on={panel} onClick={() => setPanel(!panel)}><PanelRight size={17} /></Tool></footer>
          </main>}
        {panel && !book && block && <Panel tab={tab} onTab={setTab} block={block} index={index} types={types} briefs={briefs} design={design} sel={sel} editing={editing} api={api} textApi={textApi} onBlock={put} onCanvas={setCanvas}
          onTasks={() => setOpen('tasks')} onConvert={() => { setAdding(undefined); setOpen('convert'); }} onAdd={() => setOpen('activity')} onReplace={() => { setReplacing(true); picture.current?.click(); }} onLink={link} onLayout={() => setOpen('relayout')} onOriginal={block.content.from ? () => setOpen('original') : undefined} />}
      </div>}
      {note && <p className="st-note" role="status">{note} <button type="button" aria-label="Close" onClick={() => setNote('')}>✕</button></p>}
      <input ref={picture} type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void addPicture(f); }} />

      {(open === 'layout' || open === 'relayout') && <LayoutPicker design={design} title={open === 'layout' ? 'Add a slide' : 'Use a layout'} note={open === 'relayout' ? 'Your words move into the new layout. Undo brings the old one back.' : undefined} onPick={fromLayout} onClose={() => setOpen('')} />}
      {open === 'activity' && <AddPanel about={{ id: loaded.id, unit: meta.unit, specs: meta.specs, details: meta.details }} onClose={() => setOpen('')} onLayout={() => setOpen('layout')} onImport={() => setOpen('import')} onAdd={added} />}
      {open === 'convert' && block && <Convert block={block} design={design} start={adding} onClose={() => setOpen('')} onDone={(a, r) => { put(become(block, a, r)); setTab('activity'); setOpen(''); setNote(`This slide now has an activity: ${a.name}. Your slide has not changed.`); }} />}
      {open === 'tasks' && block && <TasksDialog block={block} briefs={briefs} onBriefs={(b) => setBriefs((x) => ({ ...x, ...b }))} onChange={(tasks) => put({ ...block, tasks })} unit={meta.unit} spec={meta.specs[0]} covers={{ specs: meta.specs, topics: meta.details?.topics, subtopics: meta.details?.subtopics }} onClose={tasksDone}
        onWrite={canvas ? () => { if (canvas.o.filter((o) => o.k !== 'shape' || lengthOf(o.p ?? [])).length < 3 || confirm('Replace what is on this slide with the questions?')) { put(writeOut(block)); setOpen(''); } } : undefined} />}
      {open === 'theme' && <ThemeDialog design={design} imported={imported} onApply={onTheme} onClose={() => setOpen('')} />}
      {open === 'import' && <ImportDialog verb="Add to the lesson" onClose={() => setOpen('')} onDone={(blocks, name) => { insert(blocks, list.length ? index : -1); if (meta.title === 'Untitled lesson') setMeta({ title: name.slice(0, 120) }); setOpen(''); }} />}
      {open === 'templates' && <Dialog title="Lesson structures" onClose={() => setOpen('')} wide><p>The slides are added after the one you are on. Fill in the prompts, and delete what you do not need.</p><ul className="st-activities">{LESSONS.map((l) => <li key={l.id}><button type="button" onClick={() => { insert(lessonBlocks(l), list.length ? index : -1); if (!list.length) setMeta({ minutes: l.minutes }); setOpen(''); }}><b>{l.name}</b><small>{l.about} {l.slides.length} slides, {l.minutes} min.</small></button></li>)}</ul></Dialog>}
      {open === 'details' && <Details meta={meta} total={totalMinutes(list)} onChange={setMeta} onClose={() => setOpen('')} />}
      {open === 'versions' && <Versions id={loaded.id} onClose={() => setOpen('')} onRestored={reload} before={save} />}
      {open === 'assign' && loaded.assess && <SetWhenSaved save={save}><SetWork lesson={loaded.id} assess={loaded.assess} classId={params.get('class')} title={meta.title} onClose={() => setOpen('')} /></SetWhenSaved>}
      {open === 'assign' && !loaded.assess && <Assign id={loaded.id} title={meta.title} before={save} onClose={() => setOpen('')} />}
      {open === 'show' && <Show list={list} design={design} start={index} briefs={briefs} onClose={() => setOpen('')} />}
      {open === 'original' && block?.content.from && <Original from={block.content.from} onClose={() => setOpen('')} />}
    </Screen>
  );
}
const Glyph = ({ geom }: { geom: string }) => <svg viewBox="0 0 24 24">{geom === 'rect' ? <rect x="3" y="6" width="18" height="12" /> : geom === 'roundRect' ? <rect x="3" y="6" width="18" height="12" rx="4" /> : geom === 'ellipse' ? <circle cx="12" cy="12" r="9" /> : <polygon points={(pointsOf(geom) ?? []).map(([x, y]) => `${3 + x * 18},${3 + y * 18}`).join(' ')} />}</svg>;

/** Moves the words of one slide into the boxes of another layout. */
function pour(from: Canvas, to: Canvas): Obj[] {
  const words = from.o.filter((o) => o.k === 'shape' && lengthOf(o.p ?? []));
  const title = words.find((o) => o.k === 'shape' && o.role === 'title') ?? words[0];
  const rest = words.filter((o) => o !== title);
  const boxes = to.o.map((o): Obj => {
    if (o.k !== 'shape' || !o.hint) return o;
    const next = o.role === 'title' ? title : rest.shift();
    if (!next || next.k !== 'shape') return o;
    const look = o.p?.[0];
    return { ...o, p: next.p!.map((p) => ({ ...look, ...p, r: p.r.map((r) => ({ ...look?.r[0], t: r.t, ...(r.b ? { b: 1 as const } : {}) })) })) } as Obj;
  });
  // Pictures, tables and any words left over come across as they were.
  return renumber({ ...to, o: [...boxes, ...from.o.filter((o) => rest.includes(o) || (o.k !== 'shape' && o.k !== 'line'))] }).o;
}
function Original({ from, onClose }: { from: { resource: string; index: number }; onClose: () => void }) {
  const { client } = useLearning();
  const { data } = useLessons<Resource[]>(client, 'resources');
  const r = data?.find((x) => x.id === from.resource), s = r?.slides[from.index];
  return <Dialog title={`Original slide ${from.index + 1}`} onClose={onClose} wide>{s ? <><Picture src={'lesson:' + s.path} alt="The slide as it was uploaded" width={s.width} height={s.height} className="ls-slide" /><p className="ls-soft">From {r!.name}. The file itself has not been changed.</p></> : <p role="status">{data ? 'The original file has been deleted.' : 'Loading…'}</p>}</Dialog>;
}
