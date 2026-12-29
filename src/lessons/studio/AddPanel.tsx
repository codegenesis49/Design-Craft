// The panel that adds an activity to a lesson: teaching content, assessment or
// something interactive, made new or taken from what the teacher already has.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, BookOpen, ClipboardCheck, ClipboardList, Code2, Coffee, Eye, FileUp, Flag, FlaskConical, Gamepad2, House, Layers, LayoutTemplate, Link2, ListChecks, MessagesSquare, MonitorPlay, MousePointerClick, PenLine, Plus, ScrollText, StickyNote, Users, Video, Vote, Wrench, X, type LucideIcon } from 'lucide-react';
import { useLearning } from '../../learning/session';
import { lessons, message, upload, useLessons, type Brief, type FullLesson, type LessonRow, type SavedGame } from '../api';
import { ASSESS } from '../assess';
import { taskOf } from '../BankBrowser';
import { SLIDES, blockFrom } from '../canvas/templates';
import { cloneBlock, mins, newBlock, type Assess, type Block, type LessonDetails, type Task } from '../model';
import { Retrieval } from '../Retrieval';
import { useAction, Note } from '../ui';
import { ACTIVITIES, newActivity } from './activities';

/** What the lesson is about, to put the closest things first. */
export type Subject = { id?: string; unit?: string | null; specs: string[]; details?: LessonDetails };
export type Adding = { blocks: Block[]; briefs?: Record<string, Brief>; /** Open its questions next. */ tasks?: boolean };
type Item = { name: string; Icon: LucideIcon; about: string; go: Step | (() => Adding) };
type Step = { kind: 'curriculum' | 'link' | 'video' | 'file' | 'notes' | 'game' | 'flashcards' | 'activity' | 'assess'; as?: Assess; what?: 'simulation' | 'practical' };
export const activity = (id: string, over: Partial<Block> = {}): Block => ({ ...newActivity(ACTIVITIES.find((a) => a.id === id)!), ...over });
const slide = (id: string, title: string) => ({ ...blockFrom(SLIDES.find((s) => s.id === id)!), title });
const GROUPS: [string, Item[]][] = [
  ['Teaching content', [
    { name: 'Curriculum content', Icon: BookOpen, about: 'Slides from a prepared lesson', go: { kind: 'curriculum' } }, { name: 'Worked example', Icon: ListChecks, about: 'Reveal one step at a time', go: () => ({ blocks: [slide('worked', 'Worked example')] }) },
    { name: 'Teacher notes', Icon: StickyNote, about: 'Only you see these', go: { kind: 'notes' } }, { name: 'Uploaded resource', Icon: FileUp, about: 'A worksheet, document or picture', go: { kind: 'file' } },
    { name: 'External link', Icon: Link2, about: 'A web page for pupils to open', go: { kind: 'link' } }, { name: 'Video', Icon: Video, about: 'A web address to a video', go: { kind: 'video' } },
  ]],
  ['Assessment', [
    { name: 'Do Now', Icon: Coffee, about: 'A starter that can look back', go: { kind: 'assess', as: 'do_now' } }, { name: 'Knowledge check', Icon: ClipboardCheck, about: 'A few quick questions', go: { kind: 'assess', as: 'knowledge_check' } },
    { name: 'Classwork', Icon: ClipboardList, about: 'Saved as pupils go', go: { kind: 'assess', as: 'classwork' } }, { name: 'Homework', Icon: House, about: 'For after the lesson', go: { kind: 'assess', as: 'homework' } },
    { name: 'Quiz', Icon: ListChecks, about: 'Marked questions', go: { kind: 'assess', as: 'quiz' } }, { name: 'Exam questions', Icon: ScrollText, about: 'With mark schemes', go: { kind: 'assess', as: 'test' } }, { name: 'Plenary', Icon: Flag, about: 'Check the objectives', go: { kind: 'assess', as: 'plenary' } },
  ]],
  ['Interactive', [
    { name: 'Game', Icon: Gamepad2, about: 'Pupils join with a PIN', go: { kind: 'game' } }, { name: 'Whiteboard', Icon: PenLine, about: 'See every pupil’s board', go: () => ({ blocks: [activity('whiteboard')] }) },
    { name: 'Flashcards', Icon: Layers, about: 'Pupils test themselves', go: { kind: 'flashcards' } }, { name: 'Simulator', Icon: FlaskConical, about: 'A challenge from any lab', go: { kind: 'activity', what: 'simulation' } },
    { name: 'Practical activity', Icon: Wrench, about: 'Design tools and hands-on tasks', go: { kind: 'activity', what: 'practical' } }, { name: 'Coding environment', Icon: Code2, about: 'Python or SQL', go: () => ({ blocks: [activity('simulation', { title: 'Coding task' })], tasks: true }) },
  ]],
  ['Talk', [
    { name: 'Think, Pair, Share', Icon: MessagesSquare, about: 'Three timed stages', go: () => ({ blocks: [activity('think_pair_share')] }) }, { name: 'Discussion', Icon: Users, about: 'A question and time to talk', go: () => ({ blocks: [activity('discussion')] }) },
    { name: 'Poll', Icon: Vote, about: 'Opinions, no marks', go: () => ({ blocks: [activity('poll')], tasks: true }) },
  ]],
];
const near = (l: Pick<LessonRow, 'unit' | 'specs' | 'details'>, s: Subject) => (l.unit !== s.unit ? 0 : l.details?.subtopics?.some((x) => s.details?.subtopics?.includes(x)) ? 3 : l.specs.some((x) => s.specs.includes(x)) ? 2 : 1);

export function AddPanel({ about, onAdd, onLayout, onImport, onClose }: { about: Subject; onAdd: (a: Adding) => void; onLayout: () => void; onImport: () => void; onClose: () => void }) {
  const box = useRef<HTMLElement>(null);
  const [step, setStep] = useState<Step & { name: string }>();
  useEffect(() => { box.current?.querySelector<HTMLElement>('button')?.focus(); }, []);
  return (
    <aside ref={box} className="ap hw" role="dialog" aria-label="Add activity" onKeyDown={(e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { e.stopPropagation(); if (step) setStep(undefined); else onClose(); } }}>
      <header>{step && <button type="button" className="icon-btn" aria-label="Back to all activities" onClick={() => setStep(undefined)}><ArrowLeft size={18} /></button>}<h2>{step?.name ?? 'Add activity'}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={18} /></button></header>
      <div className="ap-body">
        {!step ? <>{GROUPS.map(([name, items]) => <section key={name}><h3>{name}</h3><ul>{items.map(({ name: label, Icon, about: words, go }) => <li key={label}><button type="button" onClick={() => (typeof go === 'function' ? onAdd(go()) : setStep({ ...go, name: label }))}><Icon size={19} aria-hidden="true" /><span><b>{label}</b><small>{words}</small></span></button></li>)}</ul></section>)}
          <section><h3>Slides</h3><ul><li><button type="button" onClick={onLayout}><LayoutTemplate size={19} aria-hidden="true" /><span><b>A slide layout</b><small>Over 30 to choose from</small></span></button></li><li><button type="button" onClick={onImport}><MonitorPlay size={19} aria-hidden="true" /><span><b>PowerPoint or PDF</b><small>Add your own slides</small></span></button></li></ul></section></>
          : step.kind === 'curriculum' ? <FromLesson about={about} onAdd={onAdd} />
          : step.kind === 'notes' ? <NotesStep onAdd={onAdd} />
          : step.kind === 'link' || step.kind === 'video' ? <LinkStep video={step.kind === 'video'} onAdd={onAdd} />
          : step.kind === 'file' ? <FileStep onAdd={onAdd} />
          : step.kind === 'game' ? <GameStep onAdd={onAdd} />
          : step.kind === 'activity' ? <SavedStep about={about} types={['practical', 'simulation']} fresh={step.what === 'simulation' ? 'Choose a simulator challenge' : 'Choose a practical task'} onFresh={() => onAdd({ blocks: [activity('simulation', { title: step.name })], tasks: true })} onAdd={onAdd} />
          : step.kind === 'flashcards' ? <SavedStep about={about} types={['flashcards']} fresh="Write new cards" onFresh={() => onAdd({ blocks: [activity('flashcards')] })} onAdd={onAdd} />
          : <AssessStep key={step.as} as={step.as ?? 'do_now'} name={step.name} about={about} onAdd={onAdd} />}
      </div>
    </aside>
  );
}

/** Activities out of a prepared lesson, or one of the teacher's own. */
function FromLesson({ about, onAdd }: { about: Subject; onAdd: (a: Adding) => void }) {
  const { client } = useLearning();
  const { data } = useLessons<LessonRow[]>(client, 'list');
  const [find, setFind] = useState('');
  const [full, setFull] = useState<FullLesson>();
  const [on, setOn] = useState<string[]>([]);
  const { busy, note, run } = useAction();
  const rows = useMemo(() => (data ?? []).filter((l) => l.kind === 'lesson' && l.blocks > 0 && l.id !== about.id).sort((a, b) => near(b, about) - near(a, about) || Number(b.library) - Number(a.library)), [data, about]);
  if (full) return (
    <><p><button type="button" className="hw-quiet" onClick={() => { setFull(undefined); setOn([]); }}>Choose another lesson</button></p><h3>{full.title}</h3>
      <ul className="ap-picks">{full.list.map((b) => <li key={b.id}><label className="ls-tick"><input type="checkbox" checked={on.includes(b.id)} onChange={() => setOn(on.includes(b.id) ? on.filter((x) => x !== b.id) : [...on, b.id])} /> <span>{b.title}<small>{[mins(b.minutes), b.tasks.length > 0 && `${b.tasks.length} ${b.tasks.length === 1 ? 'question' : 'questions'}`].filter(Boolean).join(' · ')}</small></span></label></li>)}</ul>
      <p className="ap-end"><button type="button" className="action primary" disabled={!on.length} onClick={() => onAdd({ blocks: full.list.filter((b) => on.includes(b.id)).map(cloneBlock), briefs: full.bank })}>Add {on.length || ''} to the lesson</button></p></>
  );
  return (
    <><Note note={note} /><label>Search<input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Lesson title" /></label>
      {!data ? <p role="status">Loading…</p> : <ul className="ls-pick">{rows.filter((l) => l.title.toLowerCase().includes(find.trim().toLowerCase())).slice(0, 40).map((l) => <li key={l.id}><button type="button" disabled={!!busy} onClick={async () => { const r = await run('get', () => lessons<FullLesson>(client, 'get', { id: l.id })); if (r) setFull(r); }}><span>{l.title}</span><small>{[l.library ? 'Prepared lesson' : 'My lesson', l.specs[0]].filter(Boolean).join(' · ')}</small></button></li>)}</ul>}</>
  );
}

function NotesStep({ onAdd }: { onAdd: (a: Adding) => void }) {
  const [t, setT] = useState('');
  return <><p>They show on your teaching screen at this point in the lesson. Pupils and the board never show them.</p><label>Notes<textarea rows={7} value={t} maxLength={4000} onChange={(e) => setT(e.target.value)} /></label>
    <p className="ap-end"><button type="button" className="action primary" disabled={!t.trim()} onClick={() => onAdd({ blocks: [{ ...newBlock('slide', 'Teacher notes', 0), title: 'Teacher notes', notes: { teacher: t.trim() }, settings: { show: 'teacher' } }] })}>Add to the lesson</button></p></>;
}
const resource = (title: string, minutes: number, link: { title: string; url?: string; path?: string }): Block => ({ ...newBlock('resource', title, minutes), title: title.slice(0, 120), content: { links: [{ ...link, title: link.title.slice(0, 120) }] } });
export const gameBlock = (g: Pick<SavedGame, 'id' | 'title' | 'questions'>): Block => ({ ...newBlock('game', g.title, Math.max(5, Math.ceil(g.questions.length * 0.75))), title: g.title, content: { game: { id: g.id, title: g.title } } });
export function LinkStep({ video, verb = 'Add to the lesson', onAdd }: { video: boolean; verb?: string; onAdd: (a: Adding) => void }) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const good = /^https:\/\/[^\s]+\.[^\s]+/i.test(url.trim());
  return <form onSubmit={(e) => { e.preventDefault(); if (good) onAdd({ blocks: [resource(title.trim() || (video ? 'Video' : 'Link'), video ? 5 : 3, { title: title.trim() || (video ? 'Watch the video' : 'Open the page'), url: url.trim() })] }); }}>
    <label>Web address<input type="url" value={url} placeholder="https://" required onChange={(e) => setUrl(e.target.value)} /></label><label>Name<input value={title} maxLength={120} placeholder={video ? 'How mind maps are used' : 'BBC Bitesize: mind maps'} onChange={(e) => setTitle(e.target.value)} /></label>
    <p className="ls-soft">{video ? 'It opens in a new tab on the board and on pupils’ devices.' : 'Pupils open it from their own screen in a new tab.'}</p><p className="ap-end"><button className="action primary" disabled={!good}>{verb}</button></p></form>;
}
export function FileStep({ onAdd, verb = 'Choose a file' }: { onAdd: (a: Adding) => void; verb?: string }) {
  const { client, user } = useLearning();
  const [note, setNote] = useState<{ text: string; bad?: boolean }>();
  return <><Note note={note} /><p>PDF, Word, PowerPoint, Excel, text or a picture, up to 40 MB. Pupils in the lesson can open it.</p>
    <label className="hw-btn ls-upload"><FileUp size={16} /> {verb}<input type="file" accept=".pdf,.docx,.pptx,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp" onChange={async (e) => {
      const f = e.target.files?.[0]; e.target.value = '';
      if (!f || !user) return;
      if (f.size > 40 * 1024 * 1024) return setNote({ text: 'Choose a file under 40 MB.', bad: true });
      setNote({ text: 'Uploading…' });
      try {
        const path = `${user.id}/files/${crypto.randomUUID()}.${f.name.split('.').pop()!.toLowerCase()}`;
        await upload(client, path, f, f.type || 'text/plain');
        onAdd({ blocks: [resource(f.name.replace(/\.[^.]+$/, ''), 3, { title: f.name, path })] });
      } catch (x) { setNote({ text: message(x), bad: true }); }
    }} /></label></>;
}

function GameStep({ onAdd }: { onAdd: (a: Adding) => void }) {
  const { client } = useLearning();
  const { data, error } = useLessons<SavedGame[]>(client, 'games');
  return <><Note note={error ? { text: error, bad: true } : undefined} />{!data ? !error && <p role="status">Loading…</p> : data.length ? <><p>You open it for the class when the lesson gets there.</p><ul className="ls-pick">{data.map((g) => <li key={g.id}><button type="button" onClick={() => onAdd({ blocks: [gameBlock(g)] })}><span>{g.title}</span><small>{g.questions.length} {g.questions.length === 1 ? 'question' : 'questions'}</small></button></li>)}</ul></> : <p>You have no saved games yet.</p>}
    <p><a className="hw-btn" href="#/teacher/games/new" target="_blank" rel="noopener"><Plus size={16} /> Make a new game in another tab</a></p></>;
}

/** Activities saved to use again, and a new one. */
function SavedStep({ about, types, fresh, onFresh, onAdd }: { about: Subject; types: string[]; fresh: string; onFresh: () => void; onAdd: (a: Adding) => void }) {
  const { client } = useLearning();
  const { data } = useLessons<LessonRow[]>(client, 'list', { kind: 'activity' });
  const { busy, note, run } = useAction();
  const rows = (data ?? []).filter((l) => l.blocks > 0).sort((a, b) => near(b, about) - near(a, about));
  const add = async (l: LessonRow) => { const full = await run('get', () => lessons<FullLesson>(client, 'get', { id: l.id })); if (full) onAdd({ blocks: full.list.map(cloneBlock), briefs: full.bank }); };
  return <><Note note={note} /><button type="button" className="ap-new" onClick={onFresh}><Plus size={19} aria-hidden="true" /> <b>{fresh}</b></button>
    <h3>{types[0] === 'flashcards' ? 'My flashcard sets' : 'My saved activities'}</h3>{!data ? <p role="status">Loading…</p> : <SavedList rows={rows} types={types} busy={!!busy} onPick={(l) => void add(l)} />}</>;
}
const SavedList = ({ rows, types, busy, onPick }: { rows: LessonRow[]; types: string[]; busy: boolean; onPick: (l: LessonRow) => void }): ReactNode => {
  const flash = types[0] === 'flashcards', shown = rows.filter((l) => !!l.types?.includes('flashcards') === flash);
  return shown.length ? <ul className="ls-pick">{shown.map((l) => <li key={l.id}><button type="button" disabled={busy} onClick={() => onPick(l)}><span>{l.title}</span><small>{mins(l.planned)}</small></button></li>)}</ul> : <p className="ls-soft">{flash ? 'Sets you save under Tools appear here.' : 'Activities you save under Tools appear here.'}</p>;
};

function AssessStep({ as, name, about, onAdd }: { as: Assess; name: string; about: Subject; onAdd: (a: Adding) => void }) {
  const { client } = useLearning();
  const [way, setWay] = useState<'' | 'past' | 'saved'>('');
  const [found, setFound] = useState<Brief[]>([]);
  const { data } = useLessons<LessonRow[]>(client, 'list');
  const { busy, note, run } = useAction();
  // Homework waits: it is set for home at the end, not worked on in the lesson.
  const home = (b: Block): Block => (as === 'homework' ? { ...b, type: 'homework', minutes: 0, settings: { ...b.settings, hold: true } } : b);
  const make = (tasks: Task[] = []): Block => home({ ...activity(as === 'knowledge_check' ? 'diagnostic' : ['classwork', 'homework', 'revision', 'custom'].includes(as) ? 'workbook' : ['test', 'unit_test', 'mock'].includes(as) ? 'exam' : as, { title: name, tasks, minutes: as === 'homework' ? 0 : ASSESS[as].minutes > 20 ? 10 : ASSESS[as].minutes }) });
  const saved = (data ?? []).filter((l) => l.kind === 'assessment' && l.blocks > 0).sort((a, b) => Number(b.assess === as) - Number(a.assess === as) || near(b, about) - near(a, about));
  if (way === 'past') return <><Retrieval lesson={about.id} count={as === 'do_now' ? 5 : 4} used={found.map((q) => q.id)} verb="Choose" onAdd={(l) => setFound([...found, ...l])} />
    {found.length > 0 && <div className="ap-end"><p>{found.length} {found.length === 1 ? 'question' : 'questions'} chosen</p><button type="button" className="action primary" onClick={() => onAdd({ blocks: [make(found.map(taskOf))], briefs: Object.fromEntries(found.map((q) => [q.id, q])) })}>Add to the lesson</button></div>}</>;
  if (way === 'saved') return <><Note note={note} />{saved.length ? <ul className="ls-pick">{saved.slice(0, 40).map((l) => <li key={l.id}><button type="button" disabled={!!busy} onClick={async () => { const full = await run('get', () => lessons<FullLesson>(client, 'get', { id: l.id })); if (full) onAdd({ blocks: full.list.map((b) => home({ ...cloneBlock(b), title: full.list.length === 1 ? full.title : b.title })), briefs: full.bank }); }}><span>{l.title}</span><small>{[l.assess && ASSESS[l.assess].name, `${l.questions ?? 0} questions`].filter(Boolean).join(' · ')}</small></button></li>)}</ul> : <p>You have no saved assessments yet.</p>}</>;
  return (
    <ul className="ap-ways"><li><button type="button" onClick={() => onAdd({ blocks: [make()], tasks: true })}><ClipboardCheck size={20} aria-hidden="true" /><span><b>Choose or write questions</b><small>From the question bank, or your own</small></span></button></li>
      <li><button type="button" onClick={() => setWay('past')}><Eye size={20} aria-hidden="true" /><span><b>Look back at earlier learning</b><small>A previous lesson, an assessment or known mistakes. It does not have to match today’s topic.</small></span></button></li>
      <li><button type="button" onClick={() => setWay('saved')}><MousePointerClick size={20} aria-hidden="true" /><span><b>Use a saved assessment</b><small>The lesson gets its own copy</small></span></button></li></ul>
  );
}
