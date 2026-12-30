// Work given to classes: what is open, who has handed it in and what needs a
// mark. One assessment set for three classes is three rows here.
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, BarChart3, CalendarClock, CalendarPlus, Copy, Download, Eye, MoreHorizontal, Pencil, PencilLine, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useLearning } from '../../learning/session';
import { saveTable } from '../../shared/tables';
import { lessonLive, lessons, useLessons, workPage, type Assigned, type LessonRow, type Marksheet } from '../api';
import { homework } from '../../homework/api';
import { ASSESS, ASSESS_TYPES } from '../assess';
import { useCatchUp } from '../autoMark';
import type { Delivery } from '../model';
import { localTime, SetWork } from '../SetWork';
import { useClasses } from '../start';
import { Menu } from '../studio/bits';
import { useBank } from '../Tasks';
import { Dialog, Note, useAction } from '../ui';
import { DeliveryForm } from './DeliveryForm';
import { marksheet } from './Results';

// Whether students can hand in. What is left to mark is shown beside it, never instead of it.
export type WorkState = 'open' | 'scheduled' | 'live' | 'closed' | 'paper';
export const STATES: Record<WorkState, string> = { open: 'Open', scheduled: 'Scheduled', live: 'Live now', closed: 'Closed', paper: 'On paper' };
export function stateOf(w: Assigned, now = Date.now()): WorkState {
  if (w.delivery?.on_paper) return 'paper';
  if (w.status === 'active') return 'live';
  if (w.opens_at && Date.parse(w.opens_at) > now) return 'scheduled';
  if (w.mode === 'set' && w.work_until && Date.parse(w.work_until) > now) return 'open';
  return 'closed';
}
export const needsMarking = (w: Assigned) => (w.delivery?.on_paper ? !w.finished : w.to_mark > 0);
export function markingOf(w: Assigned, state = stateOf(w)): string {
  if (needsMarking(w)) return w.delivery?.on_paper ? 'Marks to enter' : `${w.to_mark} ${w.to_mark === 1 ? 'answer' : 'answers'} to mark`;
  return (state === 'closed' || state === 'paper') && w.finished > 0 && w.rate !== null ? 'All marked' : '';
}
const day = (at: string) => new Date(at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const pageOf = workPage;
const FILTERS = ['class', 'course', 'topic', 'type', 'status', 'from', 'to', 'find'] as const;

export function AssignedWork() {
  const { client } = useLearning();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const old = params.get('show') === 'archived';
  const { data, error, load } = useLessons<Assigned[]>(client, 'assigned', { archived: old });
  useCatchUp(client, data?.reduce((n, w) => n + (w.source === 'lesson' ? w.to_mark : 0), 0), load);
  const { data: classes } = useClasses();
  const { bank } = useBank();
  const { busy, note, setNote, run } = useAction();
  const [pop, setPop] = useState<{ kind: 'dates' | 'again' | 'delete'; w: Assigned }>();
  const by = Object.fromEntries(FILTERS.map((k) => [k, params.get(k) ?? ''])) as Record<(typeof FILTERS)[number], string>;
  const put = (k: string, v: string) => setParams((p) => { if (v) p.set(k, v); else p.delete(k); if (k === 'course') p.delete('topic'); return p; }, { replace: true });
  const units = useMemo(() => new Set(bank?.units.filter((u) => u.course === by.course).map((u) => u.id)), [bank, by.course]);
  const filtered = FILTERS.some((k) => by[k]);
  const rows = data?.filter((w) => {
    const when = (w.due_at ?? w.started_at).slice(0, 10);
    return (!by.class || w.class_id === by.class) && (!by.course || w.units.some((u) => units.has(u))) && (!by.topic || w.topics.includes(by.topic)) && (!by.type || w.assess === by.type)
      && (!by.status || (by.status === 'marking' ? needsMarking(w) : stateOf(w) === by.status)) && (!by.from || when >= by.from) && (!by.to || when <= by.to) && (!by.find || `${w.title} ${w.class ?? ''}`.toLowerCase().includes(by.find.trim().toLowerCase()));
  });
  const select = (k: (typeof FILTERS)[number], name: string, list: [string, string][]) => <label>{name}<select value={by[k]} onChange={(e) => put(k, e.target.value)}><option value="">All</option>{list.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;
  const copy = async (w: Assigned) => { const r = await run('copy', () => lessons<LessonRow>(client, 'duplicate', { id: w.lesson_id, kind: 'assessment' })); if (r) navigate('/teacher/assessments/new?edit=' + r.id); };
  const save = (w: Assigned) => run('export', async () => saveTable('xlsx', `${w.title} ${w.class ?? ''}`, marksheet(await lessons<Marksheet>(client, 'results', { session: w.id }))), 'Downloaded.');
  return (
    <>
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      <div className="hw-row tw-filter"><label className="grow">Search<input type="search" value={by.find} onChange={(e) => put('find', e.target.value)} /></label>
        {select('class', 'Class', classes?.map((c) => [c.id, c.name]) ?? [])}{select('type', 'Type', ASSESS_TYPES.map((k) => [k, ASSESS[k].name]))}{select('status', 'Status', [...Object.entries(STATES), ['marking', 'Needs marking']])}</div>
      <details className="as-more" open={!!(by.course || by.topic || by.from || by.to) || undefined}><summary>More filters</summary><div className="hw-row tw-filter">
        {select('course', 'Qualification', bank?.courses.map((c) => [c.id, c.title]) ?? [])}{select('topic', 'Topic', bank?.topics.filter((t) => !by.course || units.has(t.unit)).map((t) => [t.id, `${/^\d|^TA/.test(t.code) ? t.code + ' ' : ''}${t.title}`]) ?? [])}
        <label>From<input type="date" value={by.from} onChange={(e) => put('from', e.target.value)} /></label><label>To<input type="date" value={by.to} onChange={(e) => put('to', e.target.value)} /></label></div></details>
      {!rows ? !error && <p role="status">Loading…</p> : rows.length ? (
        <div className="hw-scroll as-scroll"><table className="as-table"><thead><tr><th scope="col">Assessment</th><th scope="col">Class</th><th scope="col">Type</th><th scope="col">Due date</th><th scope="col">Submitted</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
          <tbody>{rows.map((w) => {
            const state = stateOf(w), marking = markingOf(w, state);
            const item = (Icon: typeof Copy, text: string, go: () => void) => <button key={text} type="button" className="st-item" onClick={go}><Icon size={16} /> {text}</button>;
            return (
              <tr key={w.id}><th scope="row"><Link to={pageOf(w)}>{w.title}</Link></th><td>{w.class ?? (w.source === 'homework' ? 'Anyone with the link' : 'No class')}</td><td>{w.assess ? ASSESS[w.assess].name : 'Do Now'}</td>
                <td>{w.mode === 'set' && w.due_at ? <>{day(w.due_at)}{state === 'scheduled' && <small> opens {day(w.opens_at!)}</small>}</> : <>{day(w.started_at)} <small>{w.delivery?.on_paper ? 'on paper' : 'in class'}</small></>}</td>
                <td>{w.expected ? `${w.finished} of ${w.expected}` : w.finished}{w.late > 0 && <small> {w.late} late</small>}</td><td><span className={'as-state ' + state}>{STATES[state]}</span>{marking && <small className={needsMarking(w) ? 'as-tomark' : undefined}>{marking}</small>}</td>
                <td><span className="as-acts">{w.delivery?.on_paper ? <Link className="hw-btn" to={pageOf(w)}>Enter marks</Link> : state === 'live' ? <Link className="hw-btn" to={pageOf(w)}>Resume</Link> : w.to_mark > 0 ? <Link className="hw-btn" to={pageOf(w)}>Mark</Link> : w.finished > 0 ? <Link className="hw-btn" to={w.source === 'homework' ? pageOf(w) : '/teacher/assessments/results/' + w.id}>Results</Link> : <Link className="hw-btn" to={pageOf(w)}>View</Link>}
                  <Menu name={`More for ${w.title}, ${w.class ?? 'no class'}`} float className="icon-btn" side="right" label={<MoreHorizontal size={19} />}>{(close) => { const go = (f: () => void) => () => { close(); f(); }; return <>
                    {item(Eye, 'View', go(() => navigate(pageOf(w))))}{w.source === 'lesson' && <>
                      {w.mode === 'set' && !w.delivery?.on_paper && item(PencilLine, 'Change dates and settings', go(() => setPop({ kind: 'dates', w })))}
                      {w.exists && w.lesson_id && item(Pencil, 'Edit the original', go(() => navigate('/teacher/assessments/new?edit=' + w.lesson_id)))}{w.exists && w.lesson_id && item(Copy, 'Duplicate', go(() => void copy(w)))}{w.exists && w.lesson_id && item(CalendarPlus, 'Assign again', go(() => setPop({ kind: 'again', w })))}
                      {w.to_mark > 0 && item(CalendarClock, 'Mark', go(() => navigate(pageOf(w))))}{item(BarChart3, 'View results', go(() => navigate('/teacher/assessments/results/' + w.id)))}{item(Download, 'Export to Excel', go(() => void save(w)))}
                      {state !== 'live' && item(old ? RotateCcw : Archive, old ? 'Restore' : 'Archive', go(() => void run('archive', () => lessons(client, 'archive_work', { id: w.id, on: !old }), old ? 'Restored.' : 'Archived. Marks and reports are kept.').then(load)))}</>}
                      {state !== 'live' && item(Trash2, 'Delete', go(() => setPop({ kind: 'delete', w })))}</>; }}</Menu></span></td></tr>
            );
          })}</tbody></table></div>
      ) : <section className="panel ls-centre"><h2>{filtered ? 'Nothing matches' : old ? 'Nothing is archived' : 'No work has been set yet'}</h2><p>{filtered ? 'Change or clear the filters.' : old ? '' : 'Create an assessment, then assign it to one class or several. Each class appears here with its due date and who has handed in.'}</p>
        {filtered ? <button type="button" className="hw-btn" onClick={() => setParams(old ? { show: 'archived' } : {}, { replace: true })}>Clear filters</button> : !old && <p className="hw-chips"><Link className="action primary" to="/teacher/assessments/new"><Plus size={17} /> Create assessment</Link><Link className="hw-btn" to="/teacher/assessments/library">Open the library</Link></p>}</section>}
      <p className="hw-chips"><button type="button" className="hw-quiet" aria-pressed={old} disabled={!!busy} onClick={() => setParams(old ? {} : { show: 'archived' }, { replace: true })}>{old ? 'Back to current work' : 'Show archived'}</button><Link to="/teacher/assignments">Homework links for pupils without an account</Link></p>
      {pop?.kind === 'dates' && <ChangeDates w={pop.w} onClose={() => setPop(undefined)} onSaved={() => { setPop(undefined); void load(); }} />}
      {pop?.kind === 'delete' && <DeleteWork w={pop.w} onClose={() => setPop(undefined)} onDone={(text) => { setPop(undefined); setNote({ text }); void load(); }} />}
      {pop?.kind === 'again' && <SetWork lesson={pop.w.lesson_id!} title={pop.w.title} assess={pop.w.assess ?? 'classwork'} delivery={pop.w.delivery && Object.keys(pop.w.delivery).length ? pop.w.delivery : undefined} onClose={() => { setPop(undefined); void load(); }} />}
    </>
  );
}

/** Says exactly what goes and what stays before anything is deleted. */
function DeleteWork({ w, onClose, onDone }: { w: Assigned; onClose: () => void; onDone: (text: string) => void }) {
  const { client } = useLearning();
  const { busy, note, run } = useAction();
  const n = Math.max(w.started, w.finished), lesson = w.source === 'lesson', paper = !!w.delivery?.on_paper;
  const remove = async () => { if (await run('delete', () => (lesson ? lessonLive(client, 'delete_session', { id: w.id }) : homework(client, 'delete', { id: w.id })))) onDone(`“${w.title}” was deleted.`); };
  const archive = async () => { if (await run('archive', () => lessons(client, 'archive_work', { id: w.id, on: true }))) onDone('Archived. Marks and reports are kept.'); };
  return (
    <Dialog title="Delete this assessment?" onClose={onClose}>
      <Note note={note} />
      <p><b>{w.title}</b>, {w.class ? `set for ${w.class}` : lesson ? 'no class' : 'for anyone with the link'}</p>
      <p className="hw-alert">{n > 0 ? <><b>{n === 1 ? '1 student has' : `${n} students have`} {paper ? 'marks for' : 'answers in'} this work.</b> Their {paper ? 'marks' : 'answers and marks'} will be deleted and will no longer count in your reports.</> : <b>No student has {paper ? 'marks for' : 'answered'} this work yet.</b>} This cannot be undone.</p>
      <ul><li>Students will no longer see this work{lesson ? '' : ', and its link will stop working'}.</li>{w.class && <li>Other classes with the same assessment are not affected.</li>}{lesson && w.exists && w.lesson_id && <li>The original stays in your Assessment library, so you can assign it again.</li>}</ul>
      {lesson && !w.archived && n > 0 && <p className="ls-soft">To hide it from this list but keep the marks, archive it instead.</p>}
      <p className="hw-chips"><button type="button" className="hw-btn danger" disabled={!!busy} onClick={() => void remove()}><Trash2 size={16} /> {n > 0 ? `Delete work and ${paper ? 'marks' : 'answers'}` : 'Delete'}</button>
        {lesson && !w.archived && n > 0 && <button type="button" className="hw-btn" disabled={!!busy} onClick={() => void archive()}><Archive size={16} /> Archive instead</button>}<button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}

function ChangeDates({ w, onClose, onSaved }: { w: Assigned; onClose: () => void; onSaved: () => void }) {
  const { client } = useLearning();
  const { busy, note, setNote, run } = useAction();
  const [title, setTitle] = useState(w.title);
  const [due, setDue] = useState(localTime(new Date(w.due_at ?? w.started_at)));
  const [opens, setOpens] = useState(w.opens_at ? localTime(new Date(w.opens_at)) : '');
  const [how, setHow] = useState<Delivery>(w.delivery ?? {});
  const save = async () => {
    if (opens && new Date(opens) >= new Date(due)) return setNote({ text: 'The work must open before it is due.', bad: true });
    const r = await run('save', () => lessons(client, 'reset_dates', { id: w.id, title, due: new Date(due).toISOString(), opens: opens ? new Date(opens).toISOString() : null, delivery: { feedback: 'teacher', time_limit: null, attempts: 1, shuffle_questions: false, shuffle_answers: false, resubmit: true, marking: 'auto', late_days: 0, conditions: 'normal', hints: null, ...how, ...(how.hints === undefined ? { hints: null } : {}), ...(how.conditions === undefined ? { conditions: 'normal' } : {}) } }));
    if (r) onSaved();
  };
  return (
    <Dialog title={`${w.title}, ${w.class ?? ''}`} onClose={onClose} wide>
      <Note note={note} />
      <label>Title pupils see<input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label>
      <div className="hw-row"><label>Opens<input type="datetime-local" value={opens} onChange={(e) => setOpens(e.target.value)} /></label><label>Due<input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} /></label></div>
      <DeliveryForm type={w.assess ?? 'classwork'} mode="set" dates value={how} onChange={setHow} />
      <p className="ls-soft">This changes the work for {w.class ?? 'this class'} only. The questions and any answers stay as they are.</p>
      <p className="hw-chips"><button type="button" className="action primary" disabled={!!busy || !title.trim() || !due} onClick={() => void save()}>Save changes</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}
