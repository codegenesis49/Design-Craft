// Every lesson a teacher can use: their own, shared, ready-made, templates and
// the ones already taught. Starting a new one comes first.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, ArchiveRestore, CalendarDays, CalendarPlus, Copy, Download, Eye, FilePlus2, FileText, FileUp, Folder, FolderInput, LayoutTemplate, Library, MoreHorizontal, PencilLine, Pencil, Printer, Share2, SlidersHorizontal, Star, Trash2, type LucideIcon } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessonLive, lessons, useLessons, useLoad, type Covers, type FullLesson, type LessonRow, type SessionRow } from './api';
import { blank, newText, type Design } from './canvas/doc';
import { LazySlide } from './canvas/SlideView';
import type { Block, LessonKind } from './model';
import { CopyPicker, Look, MoveTo, Schedule, TemplatePicker } from './MyLessonsDialogs';
import { StartButton } from './StartButton';
import { useClasses } from './start';
import { wordsOn } from './studio/activities';
import { Menu } from './studio/bits';
import { Assign, Share } from './studio/Extras';
import { ImportDialog } from './studio/Import';
import { describe, unitName, useBank } from './Tasks';
import { Note, useAction } from './ui';
import './studio/studio.css';
import './mylessons.css';

type Tab = 'recent' | 'mine' | 'draft' | 'starred' | 'shared' | 'template' | 'library' | 'taught' | 'archived';
const TABS: [Tab, string][] = [['recent', 'Recent'], ['mine', 'My lessons'], ['draft', 'Drafts'], ['starred', 'Favourites'], ['shared', 'Shared with me'], ['template', 'Templates'], ['library', 'Curriculum lessons'], ['taught', 'Taught'], ['archived', 'Archived']];
const EMPTY: Record<Exclude<Tab, 'taught'>, [string, string]> = {
  recent: ['Nothing opened yet', 'Upload a PowerPoint or start from a template. Lessons you open appear here.'], mine: ['Make your first lesson', 'Upload a PowerPoint, choose a template or start from nothing.'],
  draft: ['No drafts', 'Lessons you have not taught yet appear here.'], starred: ['No favourites', 'Press the star on any lesson to keep it here.'], shared: ['Nothing shared with you', 'When a colleague shares a lesson with your email address, it appears here.'],
  template: ['No templates of your own', 'Open the menu on any lesson and choose Save as a template.'], library: ['No curriculum lessons yet', ''], archived: ['Nothing is archived', ''],
};
const STAGES: Record<string, string[]> = { 'Key Stage 3': ['Year 7', 'Year 8', 'Year 9'], 'Key Stage 4': ['Year 10', 'Year 11'], 'Key Stage 5': ['Year 12', 'Year 13'] };
const LONG: Record<string, [number, number]> = { 'Up to 30 min': [0, 30], '31 to 50 min': [31, 50], '51 to 60 min': [51, 60], 'Over an hour': [61, 999] };
const SINCE: Record<string, number> = { 'In the last week': 7, 'In the last month': 31, 'In the last 3 months': 92 };
const NONE = { stage: '', year: '', course: '', unit: '', topic: '', spec: '', cls: '', long: '', since: '' };
const day = (at: string) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const PAGE = 24;
type Pop = { kind: 'import-pptx' | 'import-pdf' | 'template' | 'copy' } | { kind: 'look' | 'assign' | 'share' | 'schedule' | 'move'; l: LessonRow };

/** For a lesson whose first slide has no words yet. */
const titleCard = (l: LessonRow) => blank([
  { ...newText(0, 0, '', {}, { w: 28, h: 720 }), fill: '@accent' }, newText(90, 150, l.title, { s: 46, b: 1, f: '@head' }, { w: 1080, h: 380, an: 'm' }),
  newText(90, 560, [l.year_group, l.specs[0]].filter(Boolean).join(' · '), { s: 26, c: '@soft' }, { w: 1080, h: 60 }),
], { c: '@panel' });
/** First slides, fetched as they are needed and kept. */
function useCovers(rows: LessonRow[]) {
  const { client } = useLearning();
  const [covers, setCovers] = useState<Covers>({});
  const asked = useRef(new Set<string>());
  const key = rows.map((l) => l.id + l.updated_at).join();
  useEffect(() => {
    const ids = rows.filter((l) => l.blocks > 0 && !asked.current.has(l.id + l.updated_at));
    if (!ids.length) return;
    ids.forEach((l) => asked.current.add(l.id + l.updated_at));
    lessons<Covers>(client, 'covers', { ids: ids.map((l) => l.id) }).then((c) => setCovers((x) => ({ ...x, ...c })), () => ids.forEach((l) => asked.current.delete(l.id + l.updated_at)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, key]);
  return covers;
}

export default function MyLessons() {
  const { client } = useLearning();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const asked = TABS.find(([k]) => k === params.get('tab'))?.[0];
  const { data, error, load } = useLessons<LessonRow[]>(client, 'list');
  const old = useLessons<LessonRow[]>(client, 'list', { archived: true });
  const own = data?.filter((l) => !l.library && !l.shared && l.kind === 'lesson') ?? [];
  const tab: Tab = asked ?? 'recent';
  const [find, setFind] = useState('');
  const [by, setBy] = useState(NONE);
  const [more, setMore] = useState(false);
  const [folder, setFolder] = useState<string>();
  const [count, setCount] = useState(PAGE);
  const [pop, setPop] = useState<Pop>();
  const { busy, note, setNote, run } = useAction();
  const { bank } = useBank();
  const { data: classes } = useClasses();
  useEffect(() => { document.title = 'My lessons · ITCraft Lab'; }, []);
  useEffect(() => setCount(PAGE), [tab, find, by, folder]);
  const again = async () => { await Promise.all([load(), old.load()]); };

  const create = async (title: string, list: Block[] = [], design: Design = {}, minutes = 50) => {
    const row = await run('new', () => lessons<LessonRow>(client, 'save', { title: title.slice(0, 120) || 'Untitled lesson', kind: 'lesson', minutes, design, list }));
    if (row) navigate('/teacher/lessons/edit/' + row.id);
  };
  const copy = async (l: LessonRow, kind: LessonKind, title?: string) => {
    const row = await run('copy', () => lessons<LessonRow>(client, 'duplicate', { id: l.id, kind, title }), kind === 'template' ? 'Saved as a template. The lesson has not changed.' : '');
    if (row && kind === 'lesson') navigate('/teacher/lessons/edit/' + row.id);
    else await again();
  };
  const act = (action: string, l: LessonRow, extra: object, done = '') => run(action, () => lessons(client, action, { id: l.id, ...extra }), done).then(again);
  const download = async (l: LessonRow) => {
    setNote({ text: 'Making the PowerPoint…' });
    await run('download', async () => {
      const [full, { savePptx }] = await Promise.all([lessons<FullLesson>(client, 'get', { id: l.id }), import('./canvas/toPptx')]);
      return savePptx({ client, title: full.title, design: full.design, list: full.list, titles: (b) => b.tasks.map((t) => describe(t, full.bank, bank).title) });
    }).then((left) => left && setNote({ text: ['Downloaded.', ...left].join(' ') }));
  };

  const folders = useMemo(() => [...new Set(own.map((l) => l.folder).filter(Boolean))].sort(), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const words = find.trim().toLowerCase();
  const filtering = Object.values(by).filter(Boolean).length;
  const topicOf = useMemo(() => new Map(bank?.specs.map((s) => [s.unit + ' ' + s.code, s.topic]) ?? []), [bank]);
  const rows = useMemo(() => {
    if (tab === 'taught') return [];
    const from = tab === 'archived' ? old.data : data;
    if (!from) return undefined;
    const list = from.filter((l) => {
      const mine = !l.library && !l.shared, lesson = l.kind === 'lesson';
      const here = tab === 'archived' || (tab === 'library' ? l.library && lesson : tab === 'shared' ? l.shared : tab === 'template' ? !l.library && l.kind === 'template'
        : tab === 'starred' ? !!l.starred : tab === 'recent' ? lesson && !!(l.opened || mine) : mine && lesson && (tab === 'mine' || !l.taught));
      return here && (tab !== 'mine' || folder === undefined || l.folder === folder)
        && (!words || `${l.title} ${l.summary} ${l.year_group} ${l.folder} ${l.specs.join(' ')}`.toLowerCase().includes(words))
        && (!by.stage || STAGES[by.stage].includes(l.year_group)) && (!by.year || l.year_group === by.year) && (!by.course || l.course === by.course) && (!by.unit || l.unit === by.unit)
        && (!by.topic || l.specs.some((s) => topicOf.get(l.unit + ' ' + s) === by.topic)) && (!by.spec || l.specs.includes(by.spec)) && (!by.cls || !!l.classes?.includes(by.cls))
        && (!by.long || (l.minutes >= LONG[by.long][0] && l.minutes <= LONG[by.long][1])) && (!by.since || Date.now() - Date.parse(l.updated_at) < SINCE[by.since] * 86400_000);
    });
    const last = (l: LessonRow) => Math.max(Date.parse(l.opened ?? '') || 0, l.library || l.shared ? 0 : Date.parse(l.updated_at));
    return tab === 'recent' ? list.sort((a, b) => last(b) - last(a)).slice(0, 12) : list;
  }, [data, old.data, tab, words, by, folder, topicOf]);
  const seen = rows?.slice(0, count) ?? [];
  const covers = useCovers(seen);
  const choose = (k: keyof typeof NONE, v: string) => setBy({ ...by, [k]: v, ...(k === 'course' ? { unit: '', topic: '', spec: '' } : k === 'unit' ? { topic: '', spec: '' } : k === 'topic' ? { spec: '' } : {}) });
  const picker = (k: keyof typeof NONE, name: string, options: [string, string][]) => <label key={k}>{name}<select value={by[k]} onChange={(e) => choose(k, e.target.value)}><option value="">Any</option>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;
  const same = (list: string[]): [string, string][] => list.map((x) => [x, x]);

  const starts: [LucideIcon, string, () => void][] = [
    [FileUp, 'Upload PowerPoint', () => setPop({ kind: 'import-pptx' })], [LayoutTemplate, 'Use lesson template', () => setPop({ kind: 'template' })], [FilePlus2, 'Create blank lesson', () => void create('Untitled lesson')],
    [FileText, 'Import PDF', () => setPop({ kind: 'import-pdf' })], [Library, 'Browse curriculum lessons', () => setParams({ tab: 'library' })], [Copy, 'Duplicate existing lesson', () => setPop({ kind: 'copy' })],
  ];
  return (
    <div className="hw ml">
      <header className="hw-head"><div><h1>My lessons</h1><p>Bring your own slides, add activities, and teach from one place.</p></div></header>
      <ul className="ml-starts" aria-label="Start a lesson">{starts.map(([Icon, name, go], i) => <li key={name}><button type="button" className={i ? '' : 'first'} disabled={!!busy} onClick={go}><Icon size={22} aria-hidden="true" />{name}</button></li>)}</ul>
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      <nav className="ml-tabs" aria-label="Which lessons">{TABS.map(([k, name]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => { setFolder(undefined); setParams(k === 'recent' ? {} : { tab: k }); }}>{name}</button>)}</nav>
      {tab === 'taught' ? <Taught /> : (
        <>
          <div className="ml-find">
            <label className="grow"><span className="sr-only">Find a lesson</span><input type="search" placeholder="Find a lesson" value={find} onChange={(e) => setFind(e.target.value)} /></label>
            <button type="button" className="hw-btn" aria-expanded={more} onClick={() => setMore(!more)}><SlidersHorizontal size={16} /> Filters{filtering > 0 && ` (${filtering})`}</button>
            {filtering > 0 && <button type="button" className="hw-quiet" onClick={() => setBy(NONE)}>Clear</button>}
          </div>
          {more && <div className="ml-filters">
            {picker('stage', 'Key stage', same(Object.keys(STAGES)))}{picker('year', 'Year group', same(by.stage ? STAGES[by.stage] : Object.values(STAGES).flat()))}
            {picker('course', 'Subject and qualification', bank?.courses.map((c) => [c.id, c.title]) ?? [])}{picker('unit', 'Unit', bank?.units.filter((u) => !by.course || u.course === by.course).map((u) => [u.id, unitName(bank, u.id)]) ?? [])}
            {by.unit && picker('topic', 'Topic', bank?.topics.filter((t) => t.unit === by.unit).map((t) => [t.id, `${t.code} ${t.title}`]) ?? [])}{by.topic && picker('spec', 'Subtopic', bank?.specs.filter((s) => s.unit === by.unit && s.topic === by.topic).map((s) => [s.code, `${s.code} ${s.title}`]) ?? [])}
            {picker('cls', 'Taught to', classes?.map((c) => [c.id, c.name]) ?? [])}{picker('long', 'Length', same(Object.keys(LONG)))}{picker('since', 'Changed', same(Object.keys(SINCE)))}
          </div>}
          {tab === 'mine' && folders.length > 0 && <div className="ml-folders" role="group" aria-label="Folders"><button type="button" aria-pressed={folder === undefined} onClick={() => setFolder(undefined)}>All</button>{folders.map((f) => <button key={f} type="button" aria-pressed={folder === f} onClick={() => setFolder(f)}><Folder size={15} /> {f} <small>{own.filter((l) => l.folder === f).length}</small></button>)}{own.some((l) => !l.folder) && <button type="button" aria-pressed={folder === ''} onClick={() => setFolder('')}>No folder</button>}</div>}
          {!rows ? !error && <p role="status">Loading your lessons…</p> : (
            <ul className="ml-grid">
              {seen.map((l) => {
                const mine = !l.library && !l.shared, c = covers[l.id], to = '/teacher/lessons/edit/' + l.id;
                const item = (Icon: LucideIcon, name: string, go: () => void, close: () => void) => <button key={name} type="button" className="st-item" onClick={() => { close(); go(); }}><Icon size={16} /> {name}</button>;
                const gone = tab === 'archived';
                return (
                  <li key={l.id} className="ml-card">
                    <Link className="ml-cover" to={to} tabIndex={-1} aria-hidden="true">{c ? <LazySlide canvas={wordsOn(c.block.content.canvas).length || c.block.content.canvas?.bg.img ? c.block.content.canvas! : titleCard(l)} design={c.design} /> : <span className="ml-blank">{l.blocks ? '' : 'Empty'}</span>}</Link>
                    <button type="button" className="ml-star" aria-pressed={!!l.starred} aria-label={l.starred ? `Remove ${l.title} from favourites` : `Add ${l.title} to favourites`} onClick={() => void act('tidy', l, { starred: !l.starred })}><Star size={17} /></button>
                    <div className="ml-words"><h2><Link to={to}>{l.title}</Link></h2>
                      <p>{[l.year_group, l.unit && bank && unitName(bank, l.unit), l.specs.slice(0, 2).join(', ')].filter(Boolean).join(' · ') || (l.library ? '' : 'No topic set')}</p>
                      <p>{[`${l.minutes} min`, `${l.blocks} ${l.blocks === 1 ? 'slide' : 'slides'}`, l.taught ? `Taught ${day(l.taught)}` : l.library ? 'Curriculum lesson' : `Changed ${day(l.updated_at)}`].join(' · ')}</p>
                      {(l.shared || !!l.shares || (tab !== 'mine' && l.folder)) && <p className="ml-tags">{l.shared && <span><Share2 size={13} /> Shared with you</span>}{!!l.shares && <span><Share2 size={13} /> Shared with {l.shares}</span>}{tab !== 'mine' && l.folder && <span><Folder size={13} /> {l.folder}</span>}</p>}</div>
                    <footer>
                      {gone ? <button type="button" className="hw-btn" disabled={!!busy} onClick={() => void act('archive', l, { on: false }, 'Lesson restored.')}><ArchiveRestore size={16} /> Restore</button>
                        : l.kind === 'template' ? <button type="button" className="hw-btn primary" disabled={!!busy} onClick={() => void copy(l, 'lesson', l.title)}>Use template</button>
                        : <>{l.blocks > 0 && <StartButton lesson={l.id} label="Present" />}{mine ? <Link className="hw-btn" to={to}><Pencil size={15} /> Edit</Link> : <button type="button" className="hw-btn" disabled={!!busy} onClick={() => void copy(l, 'lesson', l.title)}><Copy size={15} /> Copy and edit</button>}</>}
                      <span className="ml-gap" />
                      <Menu name={`More for ${l.title}`} className="icon-btn" side="right" label={<MoreHorizontal size={19} />}>{(close) => gone ? <>
                        {item(Eye, 'Preview', () => setPop({ kind: 'look', l }), close)}
                        {item(Trash2, 'Delete for good', () => { if (confirm(`Delete “${l.title}” for good? Results from lessons already taught are kept.`)) void act('delete', l, {}, 'Lesson deleted.'); }, close)}</> : <>
                        {mine && item(Pencil, 'Edit', () => navigate(to), close)}{item(Eye, 'Preview', () => setPop({ kind: 'look', l }), close)}
                        {l.kind === 'lesson' && l.blocks > 0 && item(CalendarPlus, 'Assign to a class', () => setPop({ kind: 'assign', l }), close)}{l.kind === 'lesson' && !l.shared && item(CalendarDays, 'Schedule in the planner', () => setPop({ kind: 'schedule', l }), close)}
                        {item(Copy, 'Duplicate', () => void copy(l, l.kind === 'template' && mine ? 'template' : 'lesson'), close)}
                        {mine && item(PencilLine, 'Rename', () => { const t = prompt('Lesson title', l.title); if (t?.trim() && t.trim() !== l.title) void act('tidy', l, { title: t.trim() }); }, close)}
                        {mine && item(FolderInput, 'Move to a folder', () => setPop({ kind: 'move', l }), close)}{mine && item(Share2, 'Share with a colleague', () => setPop({ kind: 'share', l }), close)}
                        {l.kind === 'lesson' && item(LayoutTemplate, 'Save as a template', () => void copy(l, 'template', l.title), close)}
                        {item(Download, 'Download as PowerPoint', () => void download(l), close)}{item(Printer, 'Print, PDF and workbooks', () => navigate('/teacher/lessons/print/' + l.id), close)}
                        {mine && item(Archive, 'Archive', () => void act('archive', l, { on: true }, `“${l.title}” is archived. Find it under Archived.`), close)}
                        {mine && item(Trash2, 'Delete', () => { if (confirm(`Delete “${l.title}” for good? This cannot be undone. Results from lessons already taught are kept.`)) void run('delete', async () => { await lessons(client, 'archive', { id: l.id, on: true }); await lessons(client, 'delete', { id: l.id }); }, 'Lesson deleted.').then(again); }, close)}</>}</Menu>
                    </footer>
                  </li>
                );
              })}
            </ul>
          )}
          {rows && rows.length > count && <p><button type="button" className="hw-btn" onClick={() => setCount(count + PAGE)}>Show more ({rows.length - count})</button></p>}
          {rows && !rows.length && <section className="panel ls-centre"><h2>{words || filtering ? 'No lesson matches' : EMPTY[tab][0]}</h2><p>{words || filtering ? 'Try fewer words or clear the filters.' : EMPTY[tab][1]}</p></section>}
          {tab === 'template' && <p><button type="button" className="hw-btn" onClick={() => setPop({ kind: 'template' })}><LayoutTemplate size={16} /> See the ready-made lesson structures</button></p>}
        </>
      )}
      {(pop?.kind === 'import-pptx' || pop?.kind === 'import-pdf') && <ImportDialog only={pop.kind === 'import-pdf' ? 'pdf' : 'pptx'} onClose={() => setPop(undefined)} onDone={(blocks, name) => { setPop(undefined); void create(name, blocks); }} />}
      {pop?.kind === 'template' && <TemplatePicker busy={!!busy} mine={data?.filter((l) => l.kind === 'template' && !l.library) ?? []} onClose={() => setPop(undefined)} onMine={(l) => void copy(l, 'lesson', l.title)} onBuiltIn={(l, design, list) => void create(l.name, list, design, l.minutes)} />}
      {pop?.kind === 'copy' && <CopyPicker busy={!!busy} rows={data?.filter((l) => l.kind === 'lesson') ?? []} onClose={() => setPop(undefined)} onCopy={(l) => void copy(l, 'lesson')} />}
      {pop?.kind === 'look' && <Look id={pop.l.id} onClose={() => setPop(undefined)} />}
      {pop?.kind === 'assign' && <Assign id={pop.l.id} title={pop.l.title} onClose={() => setPop(undefined)} />}
      {pop?.kind === 'share' && <Share id={pop.l.id} title={pop.l.title} onClose={() => { setPop(undefined); void load(); }} />}
      {pop?.kind === 'schedule' && <Schedule lesson={pop.l} onClose={() => setPop(undefined)} />}
      {pop?.kind === 'move' && <MoveTo lesson={pop.l} folders={folders} onClose={() => setPop(undefined)} onMove={(f) => { const l = pop.l; setPop(undefined); void act('tidy', l, { folder: f }, f ? `Moved to ${f}.` : 'Moved out of its folder.'); }} />}
    </div>
  );
}

function Taught() {
  const { client } = useLearning();
  const { data, error, load } = useLoad<SessionRow[]>(() => lessonLive<SessionRow[]>(client, 'sessions'), 'sessions');
  const { busy, note, run } = useAction();
  if (!data) return error ? <Note note={{ text: error, bad: true }} /> : <p role="status">Loading…</p>;
  return (
    <>
      <Note note={note} />
      {!data.length ? <section className="panel ls-centre"><h2>Nothing taught yet</h2><p>Lessons and Do Nows appear here with their results.</p></section> : (
        <div className="panel hw-scroll ls-pupils"><table>
          <thead><tr><th scope="col">Lesson</th><th scope="col">Class</th><th scope="col">Date</th><th scope="col">Pupils</th><th scope="col">To mark</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{data.map((s) => (
            <tr key={s.id}><th scope="row"><Link to={'/teacher/lessons/live/' + s.id}>{s.title}</Link>{s.status === 'active' && <span className="hw-tag on">Live now</span>}{s.mode === 'set' && <span className="hw-tag">Set to do alone</span>}</th><td>{s.class ?? 'No class'}</td><td>{day(s.started_at)}</td><td>{s.people}</td><td>{s.to_mark || ''}</td>
              <td>{s.status === 'ended' && <button type="button" className="icon-btn" aria-label={`Delete results of ${s.title}`} disabled={!!busy} onClick={() => { if (confirm(`Delete “${s.title}” and every pupil’s answers from it? This cannot be undone.`)) void run('delete', () => lessonLive(client, 'delete_session', { id: s.id }), 'Results deleted.').then(load); }}><Trash2 size={17} /></button>}</td></tr>
          ))}</tbody></table></div>
      )}
    </>
  );
}
