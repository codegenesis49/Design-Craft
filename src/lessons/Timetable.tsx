// Lessons on dates: the same table on the dashboard, in My Lessons and on a
// class's page. Each row offers what makes sense for it now.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarDays, Check, Copy, Eye, MoreHorizontal, Pencil, Play, Trash2, type LucideIcon } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessons, useLessons, type LessonRow, type Slot } from './api';
import { addDays, mondayOf } from './model';
import { Look } from './MyLessonsDialogs';
import { StartButton } from './StartButton';
import { useClasses } from './start';
import { Menu } from './studio/bits';
import { Dialog, Note, useAction } from './ui';
import './studio/studio.css';
import './workspace.css';

export const isoDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const longDay = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
export type Span = 'today' | 'tomorrow' | 'week' | 'next';
export const SPANS: [Span, string][] = [['today', 'Today'], ['tomorrow', 'Tomorrow'], ['week', 'This week'], ['next', 'Next week']];
export function inSpan(slots: Slot[], span: Span, today = isoDay()): Slot[] {
  if (span === 'today') return slots.filter((s) => s.date === today);
  if (span === 'tomorrow') return slots.filter((s) => s.date === addDays(today, 1));
  const start = addDays(mondayOf(new Date(today + 'T12:00:00')), span === 'next' ? 7 : 0);
  return slots.filter((s) => s.date >= start && s.date < addDays(start, 7));
}
export type SlotState = 'live' | 'done' | 'next' | 'ready' | 'draft';
export const SLOT_NAMES: Record<SlotState, string> = { live: 'Live now', done: 'Completed', next: 'Up next', ready: 'Ready', draft: 'Draft' };
/** `next`: the first lesson still to teach today. */
export function slotState(s: Slot, next?: string): SlotState {
  return s.live ? 'live' : s.status === 'done' ? 'done' : !s.lesson_id || !s.ready ? 'draft' : s.id === next ? 'next' : 'ready';
}
export const nextUp = (slots: Slot[], today = isoDay()) => slots.find((s) => s.date === today && s.status !== 'done' && !s.live && s.ready && s.lesson_id)?.id;
/** Where planning goes on for a place in the timetable. */
export const planLink = (s: Slot) => s.lesson_id ? '/teacher/lessons/edit/' + s.lesson_id : `/teacher/lessons/new?class=${s.class_id}&date=${s.date}&title=${encodeURIComponent(s.title)}${s.period ? '&period=' + encodeURIComponent(s.period) : ''}${s.source === 'timetable' ? '&slot=' + s.id : ''}`;

export function SlotTable({ slots, dates = true, classes = true, onChange }: { slots: Slot[]; dates?: boolean; classes?: boolean; onChange: () => Promise<unknown> }) {
  const { client } = useLearning();
  const navigate = useNavigate();
  const { busy, note, run } = useAction();
  const [look, setLook] = useState<string>();
  const [edit, setEdit] = useState<{ s: Slot; copy: boolean }>();
  const next = nextUp(slots), today = isoDay();
  const act = (name: string, payload: object) => run(name, () => lessons(client, name, payload)).then(onChange);
  return (
    <>
      <Note note={note} />
      <div className="hw-scroll tt"><table className="as-table">
        <thead><tr>{dates && <th scope="col">Date</th>}<th scope="col">Period</th>{classes && <th scope="col">Class</th>}<th scope="col">Lesson</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead>
        <tbody>{slots.map((s) => {
          const state = slotState(s, next), run = s.session && '/teacher/lessons/live/' + s.session;
          const item = (Icon: LucideIcon, name: string, go: () => void, close: () => void) => <button key={name} type="button" className="st-item" onClick={() => { close(); go(); }}><Icon size={16} /> {name}</button>;
          return (
            <tr key={s.id}>{dates && <td className="tt-day">{s.date === today ? 'Today' : longDay(s.date)}</td>}<td>{s.period || '–'}</td>{classes && <td><Link to={'/teacher/classes/' + s.class_id}>{s.class}</Link></td>}
              <th scope="row">{s.lesson_id ? <Link to={'/teacher/lessons/edit/' + s.lesson_id}>{s.title}</Link> : s.title || 'No lesson chosen'}</th>
              <td><span className={'as-state ' + state}>{SLOT_NAMES[state]}</span></td>
              <td><span className="as-acts">
                {state === 'live' ? <Link className="hw-btn primary" to={run!}>Resume</Link> : state === 'done' ? (run ? <Link className="hw-btn" to={run}>Review</Link> : <span className="ls-soft">Marked as taught</span>)
                  : state === 'next' ? <StartButton lesson={s.lesson_id!} classId={s.class_id} {...(s.source === 'plan' ? { planItem: s.id } : { slot: s.id })} />
                  : state === 'ready' ? <button type="button" className="hw-btn" onClick={() => setLook(s.lesson_id!)}>Preview</button> : <Link className="hw-btn" to={planLink(s)}>Continue planning</Link>}
                {state !== 'live' && <Menu name={`More for ${s.title || 'this lesson'}, ${s.class}`} float className="icon-btn" side="right" label={<MoreHorizontal size={18} />}>{(close) => <>
                  {(state === 'ready' || state === 'draft') && s.lesson_id && <StartButton lesson={s.lesson_id} classId={s.class_id} {...(s.source === 'plan' ? { planItem: s.id } : { slot: s.id })} label="Start now" />}
                  {s.lesson_id && item(Pencil, 'Edit lesson', () => navigate('/teacher/lessons/edit/' + s.lesson_id), close)}
                  {s.source === 'timetable' ? <>{state !== 'done' && item(CalendarDays, 'Change date or period', () => setEdit({ s, copy: false }), close)}
                    {s.lesson_id && item(Copy, 'Schedule for another class', () => setEdit({ s, copy: true }), close)}
                    {item(Check, state === 'done' ? 'Mark as not taught' : 'Mark as taught', () => void act('schedule_done', { id: s.id, on: state !== 'done' }), close)}
                    {item(Trash2, 'Remove from the timetable', () => { if (confirm('Remove this from the timetable? The lesson and any results are kept.')) void act('schedule_remove', { id: s.id }); }, close)}</>
                    : item(CalendarDays, 'Open in unit planning', () => navigate('/teacher/planner'), close)}
                </>}</Menu>}
              </span></td></tr>
          );
        })}</tbody></table></div>
      {busy && <p className="sr-only" role="status">Saving…</p>}
      {look && <Look id={look} onClose={() => setLook(undefined)} />}
      {edit && <ScheduleDialog lesson={{ id: edit.s.lesson_id ?? '', title: edit.s.title }} slot={edit.copy ? undefined : edit.s} not={edit.copy ? edit.s.class_id : undefined} onClose={() => setEdit(undefined)} onDone={() => { setEdit(undefined); void onChange(); }} />}
    </>
  );
}

/** Puts a lesson on a date with one or several classes, or moves one. */
export function ScheduleDialog({ lesson, slot, not, onClose, onDone, copyFirst = false }: { lesson: { id: string; title: string }; slot?: Slot; /** The class it is already for. */ not?: string; /** The other class gets its own copy to change. */ copyFirst?: boolean; onClose: () => void; onDone: () => void }) {
  const { client } = useLearning();
  const { data: classes, error } = useClasses();
  const { busy, note, run } = useAction();
  const [picked, setPicked] = useState<string[]>([]);
  const [date, setDate] = useState(slot?.date ?? isoDay());
  const [period, setPeriod] = useState(slot?.period ?? '');
  const [own, setOwn] = useState(copyFirst);
  const save = async () => {
    const ok = await run('save', async () => {
      const id = own && !slot ? (await lessons<LessonRow>(client, 'duplicate', { id: lesson.id, kind: 'lesson', title: copyTitle(lesson.title, classes?.filter((c) => picked.includes(c.id)).map((c) => c.name) ?? []) })).id : lesson.id;
      return lessons(client, 'schedule_save', { ...(slot ? { id: slot.id } : { classes: picked }), lesson_id: id || undefined, title: slot?.title ?? lesson.title, date, period: period.trim() });
    });
    if (ok) onDone();
  };
  return (
    <Dialog title={slot ? `Move “${slot.title}”` : `Schedule “${lesson.title}”`} onClose={onClose}>
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      {!slot && (classes && !classes.length ? <p>You have no classes yet. <Link to="/teacher/classes?new">Make a class</Link> first.</p>
        : <fieldset className="hw-pick"><legend>{not ? 'Other classes' : 'Classes'}</legend>{classes?.filter((c) => c.id !== not).map((c) => <label key={c.id}><input type="checkbox" checked={picked.includes(c.id)} onChange={() => setPicked(picked.includes(c.id) ? picked.filter((x) => x !== c.id) : [...picked, c.id])} /><span>{c.name}</span></label>)}</fieldset>)}
      <div className="hw-row"><label className="grow">Date<input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></label><label className="grow">Period or time<input value={period} maxLength={20} placeholder="Such as P3" onChange={(e) => setPeriod(e.target.value)} /></label></div>
      {!slot && <label className="ls-tick"><input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} /> Make a separate copy, so changes for {not ? 'the other class' : 'these classes'} do not change this lesson</label>}
      <p className="hw-chips"><button type="button" className="action primary" disabled={!!busy || !date || (!slot && !picked.length)} onClick={() => void save()}>{busy ? 'Saving…' : slot ? 'Move' : 'Schedule'}</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}
export const copyTitle = (title: string, names: string[]) => (names.length ? `${title.slice(0, 118 - names.join(', ').length)}, ${names.join(', ')}` : title).slice(0, 120);

/** The teacher's timetable between two dates. */
export function useSchedule(from: string, to: string, classId?: string) {
  const { client } = useLearning();
  return useLessons<Slot[]>(client, 'schedule', { from, to, class_id: classId });
}
