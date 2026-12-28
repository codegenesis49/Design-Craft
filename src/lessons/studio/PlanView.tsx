// The lesson as a plan: each activity in order, how long it takes and what the
// teacher needs to remember, with the total against the length of the lesson.
import { useState, type DragEvent } from 'react';
import { ChevronDown, ChevronUp, Copy, Eye, GripVertical, LayoutTemplate, ListChecks, Paperclip, PencilLine, Plus, StickyNote, Trash2 } from 'lucide-react';
import { useBank, unitName, type Briefs } from '../Tasks';
import type { BlockType } from '../api';
import type { Design } from '../canvas/doc';
import { cloneBlock, mins, move, totalMinutes, type Block } from '../model';
import type { Meta } from './Extras';
import { kindOf } from './Navigator';

export function PlanView({ list, types, meta, status, onBlock, onList, onReady, onDetails, onAdd, onSlide, onTasks, onTemplate, onPreview, onRemove }: {
  list: Block[]; types: BlockType[]; meta: Meta; briefs: Briefs; design: Design; status: string; onBlock: (b: Block, tag?: string) => void; onList: (go: (l: Block[]) => Block[], tag?: string) => void;
  onReady: (on: boolean) => void; onDetails: () => void; onAdd: (after: number) => void; onSlide: (id: string) => void; onTasks: (id: string) => void; onTemplate: () => void; onPreview: () => void; onRemove: (i: number) => void;
}) {
  const { bank } = useBank();
  const [from, setFrom] = useState<number>();
  const [over, setOver] = useState<number>();
  const [notes, setNotes] = useState<string[]>([]);
  const [said, setSaid] = useState('');
  const total = totalMinutes(list), spare = Math.round((meta.minutes - total) * 10) / 10, assess = meta.kind === 'assessment';
  const d = meta.details ?? {};
  const covers = [...(d.subtopics ?? []).map((s) => bank?.subtopics.find((x) => x.id === s)?.title), ...(d.subtopics?.length ? [] : meta.specs.map((c) => bank?.specs.find((s) => s.unit === meta.unit && s.code === c)?.title))].filter(Boolean);
  const place = (e: DragEvent, i: number) => { if (from === undefined) return; e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setOver(e.clientY > r.top + r.height / 2 ? i + 1 : i); };
  const drop = (e: DragEvent) => { e.preventDefault(); if (from !== undefined && over !== undefined) { const to = over > from ? over - 1 : over; onList((l) => move(l, from, to)); } setFrom(undefined); setOver(undefined); };
  const shift = (i: number, by: number) => { onList((l) => move(l, i, i + by)); setSaid(`${list[i].title} is now number ${i + by + 1} of ${list.length}.`); };
  let clock = 0;
  return (
    <main className="pl hw">
      <section className="pl-about" aria-label="Lesson details">
        <div><p>{[meta.year_group, meta.unit && bank && unitName(bank, meta.unit), meta.specs.slice(0, 4).join(', ')].filter(Boolean).join(' · ') || 'No topic chosen yet'}</p>{covers.length > 0 && <p><b>Covers</b> {covers.join(', ')}</p>}
          {!!d.objectives?.length && <><b>Objectives</b><ul>{d.objectives.map((o) => <li key={o}>{o}</li>)}</ul></>}{!!d.criteria?.length && <><b>Success criteria</b><ul>{d.criteria.map((o) => <li key={o}>{o}</li>)}</ul></>}{!!d.key_questions?.length && <><b>Key questions</b><ul>{d.key_questions.map((o) => <li key={o}>{o}</li>)}</ul></>}</div>
        <span className="pl-side">{meta.kind === 'lesson' && <label className="ls-tick"><input type="checkbox" checked={d.ready ?? (list.length > 0 && total >= meta.minutes / 2)} onChange={(e) => onReady(e.target.checked)} /> Ready to teach</label>}<button type="button" className="hw-btn" onClick={onDetails}><PencilLine size={16} /> Edit details</button></span></section>
      <div className={'pl-time' + (spare < 0 && !assess ? ' over' : '')} role="status"><p><b>{mins(total)} planned</b>{!assess && <> of {mins(meta.minutes)}. {spare < 0 ? `This is ${mins(-spare)} longer than the lesson.` : spare ? `${mins(spare)} left.` : 'Exactly right.'}</>}</p>{!assess && <i aria-hidden="true"><b style={{ width: `${Math.min(100, (total / meta.minutes) * 100)}%` }} /></i>}</div>
      <ol className="pl-list" onDrop={drop} onDragOver={(e) => from !== undefined && e.preventDefault()}>
        {list.map((b, i) => {
          const kind = kindOf(b, types), open = notes.includes(b.id), at = clock;
          if (!b.settings.hidden) clock += Number(b.minutes) || 0;
          const files = (b.content.links?.length ?? 0) + (b.content.game ? 1 : 0);
          return (
            <li key={b.id} className={[from === i ? 'moving' : '', over === i ? 'before' : '', over === i + 1 && i === list.length - 1 ? 'after' : '', b.settings.hidden ? 'hid' : ''].join(' ')} onDragOver={(e) => place(e, i)}>
              <div className="pl-row">
                <span className="pl-grip" draggable onDragStart={(e) => { setFrom(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', b.title); }} onDragEnd={() => { setFrom(undefined); setOver(undefined); }} title="Drag to move"><GripVertical size={18} aria-hidden="true" /></span>
                <span className="pl-no" title={`Starts ${mins(at)} in`}>{i + 1}</span>
                <span className="pl-name"><input aria-label={`Activity ${i + 1} name`} value={b.title} maxLength={120} onChange={(e) => onBlock({ ...b, title: e.target.value }, 'title')} />
                  <small>{kind ? <><kind.Icon size={13} aria-hidden="true" /> {kind.name}</> : b.settings.show === 'teacher' ? 'Only you see this' : 'Slide'}{b.settings.hidden && ' · Hidden from the lesson'}</small></span>
                <label className="pl-min"><span className="sr-only">Minutes for {b.title}</span><input type="number" min={0} max={300} step={0.5} value={b.minutes} onChange={(e) => onBlock({ ...b, minutes: Math.max(0, Math.min(300, Number(e.target.value) || 0)) }, 'minutes')} /> min</label>
                <span className="pl-acts">
                  {(b.tasks.length > 0 || (kind && !['whiteboard', 'think_pair_share', 'discussion', 'flashcards', 'homework', 'game', 'resource'].includes(b.type))) && <button type="button" className="hw-btn" onClick={() => onTasks(b.id)}><ListChecks size={16} /> {b.tasks.length ? `${b.tasks.length} ${b.tasks.length === 1 ? 'question' : 'questions'}` : ['practical', 'simulation'].includes(b.type) ? 'Choose tasks' : 'Add questions'}</button>}
                  {files > 0 && <span className="ls-soft"><Paperclip size={15} aria-hidden="true" /> {files}</span>}
                  <button type="button" className="icon-btn" aria-label={`${b.notes.teacher ? 'Notes' : 'Add notes'} for ${b.title}`} title="Teacher notes" aria-expanded={open} data-on={!!b.notes.teacher || undefined} onClick={() => setNotes(open ? notes.filter((x) => x !== b.id) : [...notes, b.id])}><StickyNote size={17} /></button>
                  <button type="button" className="icon-btn" aria-label={`Edit what pupils see in ${b.title}`} title="Edit what pupils see" onClick={() => onSlide(b.id)}><PencilLine size={17} /></button>
                  <button type="button" className="icon-btn" aria-label={`Move ${b.title} up`} title="Move up" disabled={!i} onClick={() => shift(i, -1)}><ChevronUp size={17} /></button><button type="button" className="icon-btn" aria-label={`Move ${b.title} down`} title="Move down" disabled={i === list.length - 1} onClick={() => shift(i, 1)}><ChevronDown size={17} /></button>
                  <button type="button" className="icon-btn" aria-label={`Duplicate ${b.title}`} title="Duplicate" onClick={() => onList((l) => [...l.slice(0, i + 1), cloneBlock(b), ...l.slice(i + 1)])}><Copy size={17} /></button>
                  <button type="button" className="icon-btn" aria-label={`Remove ${b.title}`} title="Remove" onClick={() => onRemove(i)}><Trash2 size={17} /></button></span>
              </div>
              {open && <label className="pl-notes">Teacher notes, which pupils never see<textarea rows={3} autoFocus value={b.notes.teacher ?? ''} maxLength={4000} onChange={(e) => onBlock({ ...b, notes: { ...b.notes, teacher: e.target.value } }, 'notes')} /></label>}
              <button type="button" className="pl-in" aria-label={`Add an activity after ${b.title}`} onClick={() => onAdd(i)}><Plus size={15} /></button>
            </li>
          );
        })}
      </ol>
      {!list.length && <p>This lesson has no activities yet.</p>}
      <p className="hw-chips"><button type="button" className="action primary" onClick={() => onAdd(list.length - 1)}><Plus size={17} /> Add activity</button><button type="button" className="hw-btn" disabled={!list.length} onClick={onPreview}><Eye size={16} /> Preview as a pupil</button><button type="button" className="hw-btn" disabled={!list.length} onClick={onTemplate}><LayoutTemplate size={16} /> Save as a template</button></p>
      <p className="sr-only" role="status">{said || status}</p>
    </main>
  );
}
