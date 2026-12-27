// Everything a teacher sets, checks and marks, in one place. An assessment is
// a list of activities, so it opens in the lesson editor and is taught, set
// and marked like a lesson.
import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, ArrowRight, CalendarClock, ClipboardCheck, Copy, CopyPlus, Eye, LayoutTemplate, MoreHorizontal, Pencil, Plus, Printer, RotateCcw, Timer, Upload } from 'lucide-react';
import { useLearning } from '../learning/session';
import { timeLeft, useHomework, type ListRow } from '../homework/api';
import { ASSESS, ASSESS_TYPES } from './assess';
import { useCatchUp } from './autoMark';
import { lessons, useLessons, type Bank, type Brief, type Desk, type LessonRow, type Report } from './api';
import { mins, newBlock, type Assess, type Task } from './model';
import { EditMyQuestion, NewMyQuestion } from './MyQuestion';
import { facts, QuestionFilters, QuestionPicker, taskOf, UploadQuestions, useMyBank, type Way } from './QuestionPicker';
import { matches, minutesOf, NO_FILTERS, type Filters } from './questions';
import { SetWork } from './SetWork';
import { StartButton } from './StartButton';
import { useClasses } from './start';
import { Menu } from './studio/bits';
import { Preview, unitName, useBank } from './Tasks';
import { Dialog, Note, useAction } from './ui';
import './studio/studio.css';
import './workspace.css';

const TABS = [['', 'Overview'], ['mine', 'My assessments'], ['bank', 'Question bank'], ['marking', 'Submissions and marking'], ['templates', 'Templates']] as const;
const count = (n: number, one: string) => `${n} ${n === 1 ? one : one + 's'}`;
const day = (at: string) => new Date(at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const isType = (v: string | null): v is Assess => !!v && v in ASSESS;

export default function Assessments() {
  const tab = useLocation().pathname.split('/')[3] ?? '';
  const [params, setParams] = useSearchParams();
  const asked = params.get('new');
  const [making, setMaking] = useState<{ type?: Assess; picked?: Brief[] }>();
  const open = making ?? (asked !== null ? { type: isType(asked) ? asked : undefined } : undefined);
  const name = TABS.find(([k]) => k === tab)?.[1] ?? 'Overview';
  useEffect(() => { document.title = `${tab ? name : 'Assessments'} · ITCraft Lab`; }, [tab, name]);
  useEffect(() => setMaking(undefined), [tab]);
  const make = (type?: Assess, picked?: Brief[]) => setMaking({ type, picked });
  return (
    <div className="hw tw">
      <header className="hw-head"><div><h1>Assessments</h1><p>Create, set and mark every kind of check in one place.</p></div>
        <button type="button" className="action primary" onClick={() => make()}><Plus size={17} /> Create assessment</button></header>
      <nav className="ml-tabs tw-tabs" aria-label="Assessments">{TABS.map(([k, title]) => <NavLink key={k} to={'/teacher/assessments' + (k && '/' + k)} end>{title}</NavLink>)}</nav>
      {tab === 'mine' ? <List kind="assessment" onNew={make} /> : tab === 'bank' ? <QuestionBank onUse={(l) => make(undefined, l)} /> : tab === 'marking' ? <Marking /> : tab === 'templates' ? <List kind="template" onNew={make} /> : <Overview onNew={make} />}
      {open && <Create key={open.type ?? ''} type={open.type} picked={open.picked} unit={params.get('unit') ?? undefined} specs={params.get('specs')?.split(',').filter(Boolean)} topics={params.get('topics')?.split(',').filter(Boolean)} classId={params.get('class') ?? undefined}
        way={params.get('way') === 'auto' ? 'auto' : undefined} onClose={() => { setMaking(undefined); if (asked !== null) setParams({}, { replace: true }); }} />}
    </div>
  );
}

// ------------------------------------------------------------------ creating
function Create({ type: first, picked, unit, specs, topics, classId, way, onClose }: { type?: Assess; picked?: Brief[]; unit?: string; specs?: string[]; topics?: string[]; classId?: string; way?: Way; onClose: () => void }) {
  const { client } = useLearning();
  const navigate = useNavigate();
  const { bank, error } = useBank();
  const [type, setType] = useState<Assess | undefined>(first);
  const [title, setTitle] = useState('');
  const [picking, setPicking] = useState(!!first && way === 'auto');
  const { busy, note, run } = useAction();
  const about = specs?.length === 1 ? bank?.specs.find((s) => s.unit === unit && s.code === specs[0])?.title : topics?.length === 1 ? bank?.topics.find((t) => t.id === topics[0])?.title : undefined;
  async function make(tasks: Task[], briefs: Brief[] = []) {
    if (!type) return;
    const a = ASSESS[type];
    const at = briefs.find((b) => b.unit)?.unit || unit || undefined;
    // A test takes as long as its questions. The others keep their usual length.
    const minutes = briefs.length && a.minutes > 10 ? Math.max(5, Math.ceil(minutesOf(briefs) / 5) * 5) : a.minutes;
    const row = await run('new', () => lessons<LessonRow>(client, 'save', {
      title: (title.trim() || (about ? `${a.name}: ${about}` : `${a.name}, ${day(new Date().toISOString())}`)).slice(0, 120), kind: 'assessment', assess: type, minutes,
      unit: at, course: bank?.units.find((u) => u.id === at)?.course, specs: [...new Set(briefs.filter((b) => b.unit === at && b.spec).map((b) => b.spec))].slice(0, 20),
      list: [{ ...newBlock(a.block, a.name, minutes), title: a.name, tasks }],
    }));
    if (row) navigate('/teacher/lessons/edit/' + row.id + (classId ? '?class=' + classId : ''));
  }
  if (picking && type) return <QuestionPicker bank={bank} unit={unit} specs={specs} topics={topics} start={way ?? 'lab'} used={[]} onAdd={(t, b) => { setPicking(false); void make(t, b); }} onClose={() => setPicking(false)} />;
  return (
    <Dialog title="Create assessment" onClose={onClose} wide>
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      <fieldset className="tw-types"><legend>What is it for?</legend>{ASSESS_TYPES.map((k) => <label key={k}><input type="radio" name="assess" checked={type === k} onChange={() => setType(k)} /><span><b>{ASSESS[k].name}</b><small>{ASSESS[k].note}</small></span></label>)}</fieldset>
      <label>Title<input value={title} maxLength={120} placeholder={type ? (about ? `${ASSESS[type].name}: ${about}` : 'Leave empty to use the type and date') : ''} onChange={(e) => setTitle(e.target.value)} /></label>
      {type === 'do_now' && <p className="hw-notice">Want questions from past mistakes or earlier topics? <Link to={'/teacher/do-now' + (classId ? '?class=' + classId : '')}>Open the quick Do Now</Link>.</p>}
      <p className="hw-chips">{picked?.length ? <button type="button" className="action primary" disabled={!type || !!busy} onClick={() => void make(picked.map(taskOf), picked)}>Create with {count(picked.length, 'question')}</button>
        : <button type="button" className="action primary" disabled={!type || !!busy || !bank} onClick={() => setPicking(true)}>Choose questions <ArrowRight size={16} /></button>}
        <button type="button" className="hw-btn" disabled={!type || !!busy} onClick={() => void make([])}>Start empty</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}

// ------------------------------------------------------------------ overview
function Overview({ onNew }: { onNew: (t?: Assess) => void }) {
  const { client } = useLearning();
  const { data, error, load } = useLessons<Desk>(client, 'desk');
  useCatchUp(client, data?.to_mark, load);
  return (
    <>
      {error && <Note note={{ text: error, bad: true }} />}
      <section className="panel" aria-label="Create"><h2>What do you need?</h2>
        <ul className="tw-kinds">{ASSESS_TYPES.map((k) => <li key={k}><button type="button" onClick={() => onNew(k)}><b>{ASSESS[k].name}</b><small>{ASSESS[k].note}</small></button></li>)}</ul>
        <p className="hw-chips"><Link className="hw-btn" to="/teacher/do-now"><Timer size={16} /> Quick Do Now for a class</Link><Link className="hw-btn" to="/teacher/assignments/new"><ClipboardCheck size={16} /> Homework link to share</Link></p></section>
      {!data ? !error && <p role="status">Loading…</p> : (
        <div className="tw-pair">
          <section className="panel"><header className="ls-row"><h2>Open now</h2><Link to="/teacher/assessments/marking">All submissions</Link></header>
            {data.sets.length ? <ul className="tw-rows">{data.sets.slice(0, 6).map((s) => <SetLine key={s.id} s={s} />)}</ul> : <p>Nothing is set at the moment. Work you set with a due date appears here with who has handed it in.</p>}</section>
          <section className="panel"><header className="ls-row"><h2>To mark</h2></header>
            {data.to_mark > 0 ? <p><Link className="action primary" to="/teacher/assessments/marking">Mark {count(data.to_mark, 'answer')} <ArrowRight size={16} /></Link></p> : <p>Nothing is waiting. Written answers and designs appear here when pupils hand them in.</p>}</section>
        </div>
      )}
    </>
  );
}
export function SetLine({ s }: { s: Desk['sets'][number] }) {
  return <li><Link to={s.source === 'homework' ? '/teacher/assignments/' + s.id : '/teacher/lessons/live/' + s.id}><span><b>{s.title}</b><small>{[s.assess && ASSESS[s.assess].name, s.class ?? 'Anyone with the link', timeLeft(Date.parse(s.due) - Date.now())].filter(Boolean).join(' · ')}</small></span><span className="tw-num"><b>{s.finished}</b>{s.expected ? ` of ${s.expected}` : ''} handed in</span><ArrowRight size={17} aria-hidden="true" /></Link></li>;
}

// --------------------------------------------------- my assessments, templates
function List({ kind, onNew }: { kind: 'assessment' | 'template'; onNew: (t?: Assess) => void }) {
  const { client } = useLearning();
  const navigate = useNavigate();
  const { data, error, load } = useLessons<LessonRow[]>(client, 'list');
  const { data: links } = useHomework<ListRow[]>(client, 'list');
  const { data: classes } = useClasses();
  const { bank } = useBank();
  const { busy, note, run } = useAction();
  const [by, setBy] = useState({ type: '', unit: '', topic: '', cls: '', find: '' });
  const [gone, setGone] = useState(false);
  const old = useLessons<LessonRow[]>(client, 'list', { archived: true });
  const [setting, setSetting] = useState<LessonRow>();
  const typeOf = (l: LessonRow): Assess => l.assess ?? 'do_now';
  const codes = useMemo(() => new Set(bank?.specs.filter((s) => s.topic === by.topic).map((s) => s.code)), [bank, by.topic]);
  const rows = (gone ? old.data : data)?.filter((l) => (kind === 'template' ? l.kind === 'template' && !!l.assess : l.kind === 'assessment' || l.kind === 'starter') && !l.shared
    && (!by.type || typeOf(l) === by.type) && (!by.unit || l.unit === by.unit) && (!by.topic || l.specs.some((s) => codes.has(s))) && (!by.cls || !!l.classes?.includes(by.cls)) && l.title.toLowerCase().includes(by.find.trim().toLowerCase()));
  const again = () => Promise.all([load(), old.load()]);
  const copy = async (l: LessonRow, to: 'assessment' | 'template', open: boolean) => {
    const r = await run('copy', () => lessons<LessonRow>(client, 'duplicate', { id: l.id, kind: to, title: open && l.kind === 'template' ? l.title : to === 'template' ? l.title : undefined }), to === 'template' ? 'Saved under Templates.' : '');
    if (r && open) navigate('/teacher/lessons/edit/' + r.id); else await again();
  };
  const pick = (k: keyof typeof by, name: string, list: [string, string][]) => <label>{name}<select value={by[k]} onChange={(e) => setBy({ ...by, [k]: e.target.value, ...(k === 'unit' ? { topic: '' } : {}) })}><option value="">All</option>{list.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;
  const open = links?.filter((l) => !l.expired) ?? [];
  return (
    <>
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      <div className="hw-row tw-filter"><label className="grow">Search<input type="search" value={by.find} onChange={(e) => setBy({ ...by, find: e.target.value })} /></label>
        {pick('type', 'Type', ASSESS_TYPES.map((k) => [k, ASSESS[k].name]))}{pick('unit', 'Specification', bank?.units.map((u) => [u.id, unitName(bank, u.id)]) ?? [])}
        {by.unit && pick('topic', 'Topic', bank?.topics.filter((t) => t.unit === by.unit).map((t) => [t.id, t.title]) ?? [])}{kind === 'assessment' && pick('cls', 'Class', classes?.map((c) => [c.id, c.name]) ?? [])}</div>
      {!rows ? !error && <p role="status">Loading…</p> : rows.length ? (
        <ul className="hw-list">{rows.map((l) => (
          <li key={l.id} className="panel"><div><Link to={'/teacher/lessons/edit/' + l.id}><b>{l.title}</b></Link><small>{[ASSESS[typeOf(l)].name, mins(l.minutes), l.unit && bank && unitName(bank, l.unit), l.taught ? `Last used ${day(l.taught)}` : 'Not used yet'].filter(Boolean).join(' · ')}</small></div>
            {gone ? <button type="button" className="hw-btn" disabled={!!busy} onClick={() => void run('back', () => lessons(client, 'archive', { id: l.id, on: false }), 'Restored.').then(again)}><RotateCcw size={16} /> Restore</button>
              : kind === 'template' ? <button type="button" className="hw-btn primary" disabled={!!busy} onClick={() => void copy(l, 'assessment', true)}>Use template</button>
              : <span className="hw-chips"><button type="button" className="hw-btn" disabled={!l.blocks} onClick={() => setSetting(l)}><CalendarClock size={16} /> Set</button><StartButton lesson={l.id} label="Start live" /></span>}
            {!gone && <Menu name={`More for ${l.title}`} className="icon-btn" side="right" label={<MoreHorizontal size={19} />}>{(close) => {
              const item = (Icon: typeof Copy, text: string, go: () => void) => <button type="button" className="st-item" onClick={() => { close(); go(); }}><Icon size={16} /> {text}</button>;
              return <>{item(Pencil, 'Edit', () => navigate('/teacher/lessons/edit/' + l.id))}{kind === 'assessment' && l.kind === 'assessment' && item(Copy, 'Duplicate', () => void copy(l, 'assessment', false))}{l.kind === 'assessment' && item(LayoutTemplate, 'Save as a template', () => void copy(l, 'template', false))}
                {item(Printer, 'Print', () => navigate('/teacher/lessons/print/' + l.id))}{!l.library && item(Archive, 'Archive', () => void run('archive', () => lessons(client, 'archive', { id: l.id, on: true }), 'Archived.').then(again))}</>;
            }}</Menu>}</li>
        ))}</ul>
      ) : <section className="panel ls-centre"><h2>{Object.values(by).some(Boolean) ? 'Nothing matches' : gone ? 'Nothing is archived' : kind === 'template' ? 'No templates yet' : 'Create your first assessment'}</h2>
        <p>{Object.values(by).some(Boolean) ? 'Remove a filter.' : gone ? '' : kind === 'template' ? 'Open the menu on any assessment and choose Save as a template. Use it again with different questions.' : 'Choose a type, then add questions from the bank, your own, or let the bank build a set.'}</p>
        {!gone && kind === 'assessment' && <button type="button" className="action primary" onClick={() => onNew()}><Plus size={17} /> Create assessment</button>}</section>}
      <p><button type="button" className="hw-quiet" aria-pressed={gone} onClick={() => setGone(!gone)}>{gone ? 'Back to current' : 'Show archived'}</button></p>
      {kind === 'assessment' && !gone && !!links?.length && <section className="panel"><header className="ls-row"><h2>Homework links</h2><Link to="/teacher/assignments">All homework links</Link></header>
        <p className="ls-soft">Shared with a link, for pupils with or without an account.</p>
        {open.length ? <ul className="tw-rows">{open.slice(0, 5).map((s) => <li key={s.id}><Link to={'/teacher/assignments/' + s.id}><span><b>{s.title}</b><small>{s.class ?? 'Anyone with the link'} · {timeLeft(Date.parse(s.expires_at) - Date.now())}</small></span><span className="tw-num"><b>{s.submitted}</b>{s.pupils ? ` of ${s.pupils}` : ''} handed in</span><ArrowRight size={17} aria-hidden="true" /></Link></li>)}</ul> : <p>None are open.</p>}</section>}
      {setting && <SetWork lesson={setting.id} assess={typeOf(setting)} title={setting.title} onClose={() => setSetting(undefined)} />}
    </>
  );
}

// ------------------------------------------------------------- question bank
function QuestionBank({ onUse }: { onUse: (l: Brief[]) => void }) {
  const { client } = useLearning();
  const { bank, error } = useBank();
  const mine = useMyBank();
  const [params, setParams] = useSearchParams();
  const own = params.get('bank') === 'mine';
  const [f, setF] = useState<Filters>(NO_FILTERS);
  const [picked, setPicked] = useState<Brief[]>([]);
  const [show, setShow] = useState(30);
  const [pop, setPop] = useState<{ kind: 'look' | 'edit'; q: Brief } | { kind: 'new' | 'upload' }>();
  const { busy, note, setNote, run } = useAction();
  const pool = useMemo(() => (own ? mine.list : bank?.questions) ?? [], [own, mine.list, bank]);
  const list = useMemo(() => pool.filter((q) => matches(q, f)), [pool, f]);
  const has = (id: string) => picked.some((q) => q.id === id);
  if (!bank) return error ? <Note note={{ text: error, bad: true }} /> : <p role="status">Loading the question bank…</p>;
  return (
    <section className="panel tw-bank">
      <header className="ls-row"><span className="hw-chips" role="group" aria-label="Which bank">{([['lab', 'ITCraft Lab Question Bank'], ['mine', 'My Question Bank']] as const).map(([k, name]) => <button key={k} type="button" className={'hw-btn' + (own === (k === 'mine') ? ' primary' : '')} aria-pressed={own === (k === 'mine')} onClick={() => { setParams(k === 'mine' ? { bank: 'mine' } : {}); setShow(30); }}>{name}</button>)}</span>
        {own && <span className="hw-chips"><button type="button" className="hw-btn" onClick={() => setPop({ kind: 'upload' })}><Upload size={16} /> Upload</button><button type="button" className="hw-btn" onClick={() => setPop({ kind: 'new' })}><Plus size={16} /> New question</button></span>}</header>
      <p className="ls-soft">{own ? 'Only you can see these. Changing a question makes a new version, so earlier results keep the wording pupils saw.' : 'Checked questions for every course. Copy one to My Question Bank to change it.'}</p>
      <Note note={note ?? (own && mine.error ? { text: mine.error, bad: true } : undefined)} />
      <QuestionFilters bank={bank} f={f} set={(x) => { setF(x); setShow(30); }} pool={pool} />
      <p className="ls-soft" role="status">{own && !mine.list ? 'Loading…' : count(list.length, 'question')}</p>
      <ul className="qp-list">{list.slice(0, show).map((q) => (
        <li key={q.id}><label><input type="checkbox" checked={has(q.id)} onChange={() => setPicked(has(q.id) ? picked.filter((x) => x.id !== q.id) : [...picked, q])} /><span><b>{q.prompt}</b><small>{facts(q)}{own && q.version! > 1 ? ` · version ${q.version}` : ''}</small></span></label>
          <span className="ls-rowtools"><button type="button" className="icon-btn" title="Preview" aria-label={`Preview: ${q.prompt.slice(0, 60)}`} onClick={() => setPop({ kind: 'look', q })}><Eye size={17} /></button>
            {own ? <><button type="button" className="icon-btn" title="Edit" aria-label={`Edit: ${q.prompt.slice(0, 60)}`} onClick={() => setPop({ kind: 'edit', q })}><Pencil size={17} /></button>
              <button type="button" className="icon-btn" title="Archive" aria-label={`Archive: ${q.prompt.slice(0, 60)}`} disabled={!!busy} onClick={() => void run('archive', () => lessons(client, 'archive_my_question', { id: q.id }), 'Archived. Assessments that use it still work.').then(mine.load)}><Archive size={17} /></button></>
              : <button type="button" className="icon-btn" title="Copy to My Question Bank" aria-label={`Copy to My Question Bank: ${q.prompt.slice(0, 60)}`} disabled={!!busy} onClick={() => void run('copy', () => lessons<Brief>(client, 'copy_question', { question: q.id }), 'Copied to My Question Bank.').then(mine.load)}><CopyPlus size={17} /></button>}</span></li>
      ))}</ul>
      {!list.length && <p>{own && mine.list && !mine.list.length ? 'Your bank is empty. Write a question, upload a list, or copy one from the ITCraft Lab Question Bank.' : 'No questions match. Remove a filter.'}</p>}
      {list.length > show && <p><button type="button" className="hw-btn" onClick={() => setShow(show + 60)}>Show more ({list.length - show})</button></p>}
      {picked.length > 0 && <div className="hw-bar"><span>{count(picked.length, 'question')}, {count(picked.reduce((n, q) => n + q.marks, 0), 'mark')}, about {minutesOf(picked)} min</span><span className="hw-chips"><button type="button" className="hw-btn" onClick={() => setPicked([])}>Clear</button><button type="button" className="action primary" onClick={() => onUse(picked)}>Create assessment</button></span></div>}
      {pop?.kind === 'look' && <Preview task={taskOf(pop.q)} bank={bank} onClose={() => setPop(undefined)} />}
      {pop?.kind === 'edit' && <EditMyQuestion brief={pop.q} bank={bank} onClose={() => setPop(undefined)} onSaved={() => { setPop(undefined); setNote({ text: 'Saved as a new version.' }); void mine.load(); }} />}
      {pop?.kind === 'new' && <NewMyQuestion bank={bank} unit={f.unit} onClose={() => setPop(undefined)} onSaved={() => { setPop(undefined); setNote({ text: 'Question saved.' }); void mine.load(); }} />}
      {pop?.kind === 'upload' && <Dialog title="Upload questions" onClose={() => setPop(undefined)} wide><UploadQuestions bank={bank as Bank} unit={f.unit} verb="Save" onDone={(l) => { setPop(undefined); setNote({ text: `${count(l.length, 'question')} saved.` }); void mine.load(); }} /></Dialog>}
    </section>
  );
}

// --------------------------------------------------- submissions and marking
function Marking() {
  const { client } = useLearning();
  const [cls, setCls] = useState('');
  const { data: classes } = useClasses();
  const { data, error, load } = useLessons<Report>(client, 'report', { class_id: cls || undefined, days: 180 });
  useCatchUp(client, data?.marking.length, load);
  const { data: links } = useHomework<ListRow[]>(client, 'list');
  const handed = links?.filter((l) => l.submitted > 0) ?? [];
  return (
    <>
      <p className="ls-row"><label className="ls-inline">Class<select value={cls} onChange={(e) => setCls(e.target.value)}><option value="">All classes</option>{classes?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label></p>
      {error && <Note note={{ text: error, bad: true }} />}
      {!data ? !error && <p role="status">Loading…</p> : (
        <>
          <section className="panel"><h2>Waiting for you</h2><MarkingList rows={data.marking} /></section>
          <section className="panel"><h2>Submissions</h2><WorkTable rows={data.work} /></section>
        </>
      )}
      {!cls && handed.length > 0 && <section className="panel"><header className="ls-row"><h2>Homework links</h2><Link to="/teacher/assignments">All homework links</Link></header><ul className="tw-rows">{handed.slice(0, 8).map((s) => <li key={s.id}><Link to={'/teacher/assignments/' + s.id}><span><b>{s.title}</b><small>{s.class ?? 'Anyone with the link'}</small></span><span className="tw-num"><b>{s.submitted}</b>{s.pupils ? ` of ${s.pupils}` : ''} handed in</span><ArrowRight size={17} aria-hidden="true" /></Link></li>)}</ul></section>}
    </>
  );
}
export function MarkingList({ rows }: { rows: Report['marking'] }) {
  if (!rows.length) return <p>Everything is marked. Written answers and designs appear here when pupils hand them in.</p>;
  return <ul className="tw-rows">{rows.map((r) => <li key={r.item}><Link to={`/teacher/lessons/live/${r.session}?item=${r.item}`}><span><b>{r.task || r.title}</b><small>{[r.title, r.class, `Since ${day(r.at)}`].filter(Boolean).join(' · ')}</small></span><span className="tw-num"><b>{r.waiting}</b> to mark</span><ArrowRight size={17} aria-hidden="true" /></Link></li>)}</ul>;
}
export function WorkTable({ rows }: { rows: Report['work'] }) {
  if (!rows.length) return <p>Work appears here after you teach a lesson or set an assessment.</p>;
  const part = (n: number, of: number) => (of ? `${n} of ${of}` : String(n));
  return (
    <div className="hw-scroll"><table><thead><tr><th scope="col">Work</th><th scope="col">Class</th><th scope="col">Date</th><th scope="col">Started</th><th scope="col">Finished</th><th scope="col">Average</th><th scope="col">To mark</th></tr></thead>
      <tbody>{rows.map((w) => <tr key={w.id}><th scope="row"><Link to={'/teacher/lessons/live/' + w.id}>{w.title}</Link>{w.assess && <small> {ASSESS[w.assess].name}</small>}</th><td>{w.class ?? 'No class'}</td><td>{w.mode === 'set' && w.work_until ? `Due ${day(w.work_until)}` : day(w.started_at)}</td>
        <td>{part(w.started, w.expected)}</td><td>{w.tasks ? part(w.finished, w.expected) : '–'}</td><td>{w.rate === null ? '–' : Math.round(w.rate * 100) + '%'}</td><td>{w.to_mark || ''}</td></tr>)}</tbody></table></div>
  );
}
