// Dialogs on My lessons: choosing a template, copying a lesson, putting one in
// the planner, folders, and a preview.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLearning } from '../learning/session';
import { lessons, useLessons, type FullLesson, type LessonRow } from './api';
import { THEMES, type Design } from './canvas/doc';
import { LazySlide } from './canvas/SlideView';
import { canvasOf, LESSONS, lessonBlocks, SLIDES, type LessonTemplate } from './canvas/templates';
import { addDays, mins, type Block, type Plan } from './model';
import { Show } from './studio/Show';
import { Dialog, Note, useAction } from './ui';

// The slide that best shows what makes each structure different.
const FACE: Record<string, string> = { std50: 'explain', std60: 'tps', iwy: 'i_do', explicit: 'whiteboard', practical: 'practical', revision: 'organiser', assessment: 'independent', cover: 'independent', project: 'group' };
const cover = (l: LessonTemplate) => canvasOf(SLIDES.find((s) => s.id === (FACE[l.id] ?? l.slides[0][0])) ?? SLIDES[0]);
export function TemplatePicker({ mine, busy, onBuiltIn, onMine, onClose, verb = 'Use this template' }: { mine: LessonRow[]; busy: boolean; onBuiltIn: (l: LessonTemplate, design: Design, list: Block[]) => void; onMine: (l: LessonRow) => void; onClose: () => void; verb?: string }) {
  const [at, setAt] = useState<LessonTemplate>();
  const [theme, setTheme] = useState('');
  const design: Design = theme ? { theme } : {};
  const list = useMemo(() => (at ? lessonBlocks(at) : []), [at]);
  return (
    <Dialog title={at ? at.name : 'Choose a lesson template'} onClose={onClose} wide>
      {!at ? (
        <>
          {mine.length > 0 && <section><h3>My templates</h3><ul className="st-activities">{mine.map((l) => <li key={l.id}><button type="button" disabled={busy} onClick={() => onMine(l)}><b>{l.title}</b><small>{l.blocks} slides, {l.minutes} min{l.shared ? ', shared with you' : ''}</small></button></li>)}</ul></section>}
          <section>{mine.length > 0 && <h3>Lesson structures</h3>}<ul className="st-layouts tall">{LESSONS.map((l) => <li key={l.id}><button type="button" onClick={() => setAt(l)}><LazySlide canvas={cover(l)} hints /><b>{l.name}</b><small>{l.about} {l.slides.length} slides, {l.minutes} min.</small></button></li>)}</ul></section>
        </>
      ) : (
        <>
          <p>{at.about} {mins(at.minutes)}. Every slide is a layout with prompts for your own content.</p>
          <label className="ls-inline">Theme <select value={theme} onChange={(e) => setTheme(e.target.value)}><option value="">ITCraft Lab</option>{THEMES.filter((t) => t.id !== THEMES[1].id).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
          <ol className="st-layouts">{list.map((b, i) => <li key={b.id}><LazySlide canvas={b.content.canvas!} design={design} hints number={i + 1} /><b>{i + 1}. {b.title}</b><small>{mins(b.minutes)}</small></li>)}</ol>
          <p className="ls-row ls-sticky"><button type="button" className="hw-btn" onClick={() => setAt(undefined)}>Back</button><button type="button" className="action primary" disabled={busy} onClick={() => onBuiltIn(at, design, list)}>{verb}</button></p>
        </>
      )}
    </Dialog>
  );
}

export function CopyPicker({ rows, busy, onCopy, onClose, title = 'Duplicate a lesson', verb = 'Duplicate', note = 'You get your own copy. The first one does not change.' }: { title?: string; verb?: string; note?: string; rows: LessonRow[]; busy: boolean; onCopy: (l: LessonRow) => void; onClose: () => void }) {
  const [find, setFind] = useState('');
  const seen = rows.filter((l) => l.title.toLowerCase().includes(find.trim().toLowerCase())).slice(0, 40);
  return (
    <Dialog title={title} onClose={onClose}>
      <p>{note}</p>
      <label>Find a lesson<input type="search" value={find} onChange={(e) => setFind(e.target.value)} /></label>
      <ul className="ls-files">{seen.map((l) => <li key={l.id}><span><b>{l.title}</b><small>{[l.library ? 'Curriculum lesson' : l.shared ? 'Shared with you' : l.folder, `${l.blocks} slides`, `${l.minutes} min`].filter(Boolean).join(' · ')}</small></span><button type="button" className="hw-btn" disabled={busy} onClick={() => onCopy(l)}>{verb}</button></li>)}</ul>
      {!seen.length && <p className="ls-soft">No lesson matches.</p>}
    </Dialog>
  );
}

export function Schedule({ lesson, onClose }: { lesson: LessonRow; onClose: () => void }) {
  const { client } = useLearning();
  const { data: plans, error } = useLessons<Plan[]>(client, 'plans');
  const { busy, note, run } = useAction();
  const [pick, setPick] = useState('');
  const [week, setWeek] = useState(1);
  const [done, setDone] = useState(false);
  const plan = plans?.find((p) => p.id === pick) ?? plans?.[0];
  const add = async () => {
    if (!plan) return;
    const item = { id: crypto.randomUUID(), week: Math.min(week, plan.weeks), kind: 'lesson', lesson_id: lesson.id, title: lesson.title, unit: lesson.unit, specs: lesson.specs, note: '', status: 'planned' };
    const r = await run('plan', async () => {
      const x = await lessons<Plan & { conflict?: boolean }>(client, 'save_plan', { id: plan.id, seen: plan.updated_at, title: plan.title, start_date: plan.start_date, weeks: plan.weeks, days: plan.days, items: [...plan.items, item] });
      if (x.conflict) throw new Error('The plan was changed somewhere else. Close this and try again.');
      return x;
    });
    if (r) setDone(true);
  };
  return (
    <Dialog title={`Schedule “${lesson.title}”`} onClose={onClose}>
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      {done ? <><p className="hw-notice" role="status">Added to {plan?.class}, week {week}.</p><p className="hw-chips"><Link className="action primary" to="/teacher/planner">Open the planner</Link><button type="button" className="hw-btn" onClick={onClose}>Done</button></p></>
        : !plans ? !error && <p role="status">Loading your plans…</p>
        : !plan ? <p>Make a half-term plan for a class first. <Link to="/teacher/planner">Open the planner</Link></p>
        : <><div className="hw-row"><label className="grow">Class and plan<select value={plan.id} onChange={(e) => { setPick(e.target.value); setWeek(1); }}>{plans.map((p) => <option key={p.id} value={p.id}>{p.class}: {p.title}</option>)}</select></label>
          <label className="grow">Week<select value={week} onChange={(e) => setWeek(Number(e.target.value))}>{Array.from({ length: plan.weeks }, (_, i) => <option key={i} value={i + 1}>Week {i + 1}, from {new Date(addDays(plan.start_date, i * 7) + 'T00:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' })}</option>)}</select></label></div>
          <p><button type="button" className="action primary" disabled={!!busy} onClick={() => void add()}>Add to the plan</button></p></>}
    </Dialog>
  );
}

export function MoveTo({ lesson, folders, onMove, onClose }: { lesson: LessonRow; folders: string[]; onMove: (folder: string) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  return (
    <Dialog title={`Move “${lesson.title}”`} onClose={onClose}>
      <ul className="ls-files">{['', ...folders].map((f) => <li key={f}><span><b>{f || 'No folder'}</b></span>{f === lesson.folder ? <span className="ls-soft">It is here</span> : <button type="button" className="hw-btn" onClick={() => onMove(f)}>Move here</button>}</li>)}</ul>
      <form className="hw-row" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onMove(name.trim()); }}><label className="grow">New folder<input value={name} maxLength={60} placeholder="Such as Year 8 Databases" onChange={(e) => setName(e.target.value)} /></label><button className="hw-btn primary" disabled={!name.trim()}>Make and move</button></form>
    </Dialog>
  );
}

export function Look({ id, onClose }: { id: string; onClose: () => void }) {
  const { client } = useLearning();
  const { data, error } = useLessons<FullLesson>(client, 'get', { id });
  if (data?.list.some((b) => !b.settings.hidden)) return <Show list={data.list} design={data.design} start={0} briefs={data.bank} onClose={onClose} />;
  return <Dialog title="Preview" onClose={onClose}><p role="status">{error || (data ? 'This lesson has no slides yet.' : 'Opening…')}</p></Dialog>;
}
