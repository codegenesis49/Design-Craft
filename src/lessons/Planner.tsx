// The half-term planner: one plan per class, a box per week, and lessons that
// can be dragged between weeks. Each class keeps its own progress.
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Copy, GripVertical, Plus, Settings2, Trash2 } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessons, message, useLessons, type ClassReport, type LessonRow } from './api';
import { addDays, carryForward, DAYS, mondayOf, planDate, takesSlot, weekNow, type Plan, type PlanItem, type PlanKind } from './model';
import { StartButton } from './StartButton';
import { unitName, useBank } from './Tasks';
import { useClasses } from './start';
import { Dialog, Note, useAction } from './ui';

export const KINDS: Record<PlanKind, string> = { lesson: 'Lesson', assessment: 'Assessment', revision: 'Revision', homework: 'Homework', other: 'Note' };
export const shortDay = (iso: string, weekday = false) =>
  new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', ...(weekday ? { weekday: 'short' } : {}) });
const LAST = 'itcraft.planner.plan';
const blank = (week: number): PlanItem => ({ id: crypto.randomUUID(), week, kind: 'lesson', lesson_id: null, title: '', unit: null, specs: [], note: '', status: 'planned' });

export default function Planner() {
  const { client } = useLearning();
  const { data: plans, error, load, setData } = useLessons<Plan[]>(client, 'plans');
  const { data: classes } = useClasses();
  const [id, setId] = useState(() => localStorage.getItem(LAST) ?? '');
  const [params, setParams] = useSearchParams();
  const [making, setMaking] = useState(params.has('new'));
  useEffect(() => { if (params.has('new')) { setMaking(true); setParams({}, { replace: true }); } }, [params, setParams]);
  useEffect(() => { document.title = 'Unit planning · ITCraft Lab'; }, []);
  const plan = plans?.find((p) => p.id === id) ?? plans?.[0];
  const open = (p: string) => { setId(p); localStorage.setItem(LAST, p); };
  const put = useCallback((p: Plan) => setData((all) => (all?.some((x) => x.id === p.id) ? all.map((x) => (x.id === p.id ? p : x)) : [p, ...(all ?? [])])), [setData]);
  return (
    <div className="hw ls-planner">
      <header className="hw-head"><div><h2>Unit planning</h2><p>Map a scheme of work across a half-term, then teach from it.</p></div>
        <button type="button" className="action primary" disabled={!classes?.length} onClick={() => setMaking(true)}><Plus size={17} /> New half-term</button></header>
      {error && <Note note={{ text: error, bad: true }} />}
      {!plans && !error && <p role="status">Loading your plans…</p>}
      {classes?.length === 0 && <section className="panel ls-centre"><h2>Make a class first</h2><p>A plan belongs to a class, so that each class keeps its own progress.</p><Link className="action primary" to="/teacher/classes">Go to My Classes</Link></section>}
      {plans?.length === 0 && !!classes?.length && <section className="panel ls-centre"><h2>Plan your first half-term</h2><p>Choose a class and its lesson days. Then add lessons to each week.</p><button type="button" className="action primary" onClick={() => setMaking(true)}><Plus size={17} /> New half-term</button></section>}
      {plans && plans.length > 1 && (
        <label className="ls-inline">Plan<select value={plan?.id} onChange={(e) => open(e.target.value)}>{plans.map((p) => <option key={p.id} value={p.id}>{p.class}: {p.title} ({shortDay(p.start_date)})</option>)}</select></label>
      )}
      {plan && <PlanBoard key={plan.id} plan={plan} onSaved={put} onOpen={(p) => { put(p); open(p.id); }} onDeleted={() => { setId(''); void load(); }} reload={load} />}
      {making && <PlanForm onClose={() => setMaking(false)} onSaved={(p) => { put(p); open(p.id); setMaking(false); }} />}
    </div>
  );
}

function PlanForm({ plan, onClose, onSaved }: { plan?: Plan; onClose: () => void; onSaved: (p: Plan) => void }) {
  const { client } = useLearning();
  const { data: classes } = useClasses();
  const [classId, setClassId] = useState(plan?.class_id ?? '');
  const [title, setTitle] = useState(plan?.title ?? '');
  const [start, setStart] = useState(plan?.start_date ?? addDays(mondayOf(new Date()), 7));
  const [weeks, setWeeks] = useState(plan?.weeks ?? 6);
  const [counts, setCounts] = useState<number[]>(() => DAYS.map((_, i) => plan?.days.filter((d) => d === i + 1).length ?? (i === 0 ? 1 : 0)));
  const { busy, note, run } = useAction();
  const days = counts.flatMap((n, i) => Array.from({ length: n }, () => i + 1));
  const lost = plan?.items.filter((i) => i.week > weeks).length ?? 0;
  const why = !(classId || classes?.[0]) ? 'Choose a class.' : !title.trim() ? 'Give it a name.' : !days.length ? 'Choose at least one lesson day.' : '';
  async function save() {
    const r = await run('save', () => lessons<Plan & { conflict?: boolean }>(client, 'save_plan', {
      id: plan?.id, seen: plan?.updated_at, class_id: classId || classes?.[0]?.id, title, start_date: start, weeks, days,
      ...(plan ? { items: plan.items.map((i) => ({ ...i, week: Math.min(i.week, weeks) })) } : {}),
    }));
    if (r && !r.conflict) onSaved(r);
  }
  return (
    <Dialog title={plan ? 'Plan settings' : 'New half-term'} onClose={onClose}>
      <Note note={note} />
      {!plan && <label>Class<select value={classId || classes?.[0]?.id || ''} onChange={(e) => setClassId(e.target.value)}>{classes?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
      <label>Name<input value={title} maxLength={80} placeholder="Spring 1" onChange={(e) => setTitle(e.target.value)} /></label>
      <div className="hw-row"><label>First week starts<input type="date" value={start} onChange={(e) => e.target.value && setStart(mondayOf(new Date(e.target.value + 'T12:00:00')))} /></label>
        <label>Weeks<input type="number" min={1} max={20} value={weeks} onChange={(e) => setWeeks(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} /></label></div>
      <fieldset className="ls-days"><legend>Lessons each week</legend>{DAYS.slice(0, 5).map((d, i) => <label key={d}>{d}<select value={counts[i]} onChange={(e) => setCounts(counts.map((n, x) => (x === i ? Number(e.target.value) : n)))}>{[0, 1, 2].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>)}</fieldset>
      <p className="ls-soft">{days.length} {days.length === 1 ? 'lesson' : 'lessons'} a week, {days.length * weeks} in all.</p>
      {lost > 0 && <p className="hw-alert">{lost} {lost === 1 ? 'item is' : 'items are'} after week {weeks}. They will move to week {weeks}.</p>}
      <p className="hw-chips"><button type="button" className="action primary" disabled={!!why || !!busy} onClick={() => void save()}>{plan ? 'Save' : 'Make the plan'}</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button>{why && <span className="ls-soft">{why}</span>}</p>
    </Dialog>
  );
}

function PlanBoard({ plan, onSaved, onOpen, onDeleted, reload }: { plan: Plan; onSaved: (p: Plan) => void; onOpen: (p: Plan) => void; onDeleted: () => void; reload: () => Promise<void> }) {
  const { client } = useLearning();
  const [items, setItems] = useState(plan.items);
  const [dialog, setDialog] = useState<'' | 'settings' | 'copy'>('');
  const [editing, setEditing] = useState<PlanItem>();
  const [drag, setDrag] = useState<string>();
  const [over, setOver] = useState<{ week: number; before?: string }>();
  const [status, setStatus] = useState('');
  const [clash, setClash] = useState(false);
  const { busy, note, setNote, run } = useAction();

  // -------------------------------------------------------------- autosave
  // The server may change the plan too, when a planned lesson is taught.
  const base = useRef(plan);
  const latest = useRef(items);
  latest.current = items;
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => {
    if (plan.updated_at === base.current.updated_at) return;
    base.current = plan;
    setItems(plan.items);
  }, [plan]);
  const change = (next: PlanItem[]) => {
    setItems(next);
    latest.current = next;
    setStatus('Saving…');
    queue.current = queue.current.then(async () => {
      if (latest.current !== next) return; // a newer change is already waiting
      const p = base.current;
      try {
        const r = await lessons<Plan & { conflict?: boolean }>(client, 'save_plan', { id: p.id, seen: p.updated_at, title: p.title, start_date: p.start_date, weeks: p.weeks, days: p.days, items: next });
        if (r.conflict) return setClash(true);
        base.current = r;
        setStatus('Saved');
        if (latest.current === next) onSaved(r);
      } catch (e) {
        setStatus('');
        setNote({ text: message(e) + ' Your last change is not saved.', bad: true });
      }
    });
  };
  const now = weekNow(plan);
  const perWeek = plan.days.length;
  const place = (item: PlanItem, week: number, before?: string) => {
    if (before === item.id) return;
    const rest = items.filter((i) => i.id !== item.id);
    const n = before ? rest.findIndex((i) => i.id === before) : -1;
    const moved = { ...item, week };
    change(n < 0 ? [...rest, moved] : [...rest.slice(0, n), moved, ...rest.slice(n)]);
  };
  const drop = (e: DragEvent, week: number) => {
    e.preventDefault();
    const item = items.find((i) => i.id === drag);
    if (item) place(item, week, over?.before);
    setDrag(undefined);
    setOver(undefined);
  };
  const late = items.filter((i) => i.week < now && i.status === 'planned' && i.kind !== 'assessment' && i.kind !== 'other').length;
  const slots = items.filter(takesSlot);
  const done = slots.filter((i) => i.status === 'done').length;
  return (
    <>
      <section className="panel ls-planhead">
        <div><h2>{plan.class}: {plan.title}</h2><p className="ls-soft">{shortDay(plan.start_date)} to {shortDay(addDays(plan.start_date, plan.weeks * 7 - 3))} · {perWeek} {perWeek === 1 ? 'lesson' : 'lessons'} a week · {done} of {slots.length} taught <span role="status">{status && `· ${status}`}</span></p></div>
        <span className="hw-chips"><Link className="hw-btn" to={'/teacher/lessons/class/' + plan.class_id}>Class progress</Link>
          <button type="button" className="hw-btn" onClick={() => setDialog('copy')}><Copy size={16} /> Copy to a class</button>
          <button type="button" className="icon-btn" aria-label="Plan settings" title="Plan settings" onClick={() => setDialog('settings')}><Settings2 size={18} /></button>
          <button type="button" className="icon-btn" aria-label="Delete this plan" title="Delete this plan" disabled={!!busy} onClick={() => { if (confirm(`Delete “${plan.title}” for ${plan.class}? Your lessons and pupils’ results are kept.`)) void run('delete', () => lessons(client, 'delete_plan', { id: plan.id })).then((r) => r && onDeleted()); }}><Trash2 size={18} /></button></span>
      </section>
      <Note note={note} />
      {clash && <p className="hw-alert" role="alert">This plan was changed somewhere else. <button type="button" className="hw-quiet" onClick={() => { setClash(false); void reload(); }}>Show the newer plan</button></p>}
      {late > 0 && now <= plan.weeks && (
        <p className="hw-notice">{late} {late === 1 ? 'item was' : 'items were'} not finished in earlier weeks. <button type="button" className="hw-quiet" onClick={() => {
          const r = carryForward(items, now - 1, plan.weeks, perWeek);
          change(r.items);
          setNote({ text: `Moved ${r.moved} into week ${now}${r.over ? `. The last week now has ${r.over} too many` : ''}.`, bad: r.over > 0 });
        }}>Carry forward to this week</button></p>
      )}
      <ol className="ls-weeks">
        {Array.from({ length: plan.weeks }, (_, i) => i + 1).map((week) => {
          const list = items.filter((i) => i.week === week);
          const full = list.filter(takesSlot).length;
          return (
            <li key={week} className={'panel' + (week === now ? ' now' : '') + (over?.week === week && !over.before ? ' over' : '')} aria-label={`Week ${week}`}
              onDragOver={(e) => { if (drag) { e.preventDefault(); if ((e.target as Element).closest('li')?.classList.contains('panel')) setOver({ week }); } }} onDrop={(e) => drop(e, week)}>
              <header><h3>Week {week}</h3><small>{shortDay(addDays(plan.start_date, (week - 1) * 7))}</small>{week === now && <span className="hw-tag on">This week</span>}{full > perWeek && <span className="hw-tag off">{full - perWeek} too many</span>}</header>
              <ul>
                {list.map((i) => {
                  const date = planDate(plan, items, i);
                  return (
                    <li key={i.id} draggable data-kind={i.kind} className={[i.status, drag === i.id ? 'moving' : '', over?.before === i.id ? 'before' : ''].join(' ')}
                      onDragStart={(e) => { setDrag(i.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', i.title); }} onDragEnd={() => { setDrag(undefined); setOver(undefined); }}
                      onDragOver={(e) => { if (drag) { e.preventDefault(); e.stopPropagation(); setOver({ week, before: i.id }); } }}>
                      <GripVertical size={14} aria-hidden="true" />
                      <button type="button" className="ls-planitem" onClick={() => setEditing(i)}><small>{KINDS[i.kind]}{date ? ` · ${shortDay(date, true)}` : ''}</small><b>{i.title}</b></button>
                      <button type="button" className="ls-tickbox" aria-pressed={i.status === 'done'} aria-label={`${i.title}: mark as ${i.status === 'done' ? 'not taught' : 'taught'}`} onClick={() => change(items.map((x) => (x.id === i.id ? { ...x, status: i.status === 'done' ? 'planned' : 'done' } : x)))}><Check size={15} /></button>
                    </li>
                  );
                })}
              </ul>
              <button type="button" className="hw-quiet" onClick={() => setEditing(blank(week))}><Plus size={14} /> Add{full < perWeek ? ` (${perWeek - full} free)` : ''}</button>
            </li>
          );
        })}
      </ol>
      <Coverage classId={plan.class_id} stamp={plan.updated_at} />
      {editing && <ItemForm key={editing.id} plan={plan} item={editing} isNew={!items.some((i) => i.id === editing.id)} onClose={() => setEditing(undefined)}
        onSave={(i) => { change(items.some((x) => x.id === i.id) ? items.map((x) => (x.id === i.id ? i : x)) : [...items, i]); setEditing(undefined); }}
        onDelete={() => { change(items.filter((x) => x.id !== editing.id)); setEditing(undefined); }} />}
      {dialog === 'settings' && <PlanForm plan={{ ...base.current, items }} onClose={() => setDialog('')} onSaved={(p) => { onSaved(p); setDialog(''); }} />}
      {dialog === 'copy' && <CopyForm plan={plan} onClose={() => setDialog('')} onDone={(p) => { setDialog(''); onOpen(p); }} />}
    </>
  );
}

function CopyForm({ plan, onClose, onDone }: { plan: Plan; onClose: () => void; onDone: (p: Plan) => void }) {
  const { client } = useLearning();
  const { data: classes } = useClasses();
  const others = classes?.filter((c) => c.id !== plan.class_id) ?? [];
  const [to, setTo] = useState('');
  const [start, setStart] = useState(plan.start_date);
  const { busy, note, run } = useAction();
  const id = to || others[0]?.id || '';
  return (
    <Dialog title="Copy to a class" onClose={onClose}>
      <Note note={note} />
      {classes && !others.length ? <p>You have only one class. <Link to="/teacher/classes">Add another class</Link> first.</p> : (
        <>
          <label>Class<select value={id} onChange={(e) => setTo(e.target.value)}>{others.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>First week starts<input type="date" value={start} onChange={(e) => e.target.value && setStart(mondayOf(new Date(e.target.value + 'T12:00:00')))} /></label>
          <p>The other class starts with nothing marked as taught. Changes to one plan do not affect the other.</p>
          <p className="hw-chips"><button type="button" className="action primary" disabled={!id || !!busy} onClick={async () => { const r = await run('copy', () => lessons<Plan>(client, 'copy_plan', { id: plan.id, class_id: id, start_date: start })); if (r) onDone(r); }}><Copy size={16} /> Copy the plan</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
        </>
      )}
    </Dialog>
  );
}

function ItemForm({ plan, item, isNew, onSave, onDelete, onClose }: { plan: Plan; item: PlanItem; isNew: boolean; onSave: (i: PlanItem) => void; onDelete: () => void; onClose: () => void }) {
  const { client } = useLearning();
  const { bank } = useBank();
  const { data: rows } = useLessons<LessonRow[]>(client, 'list', { kind: 'lesson' });
  const [d, setD] = useState(item);
  const set = (p: Partial<PlanItem>) => setD((x) => ({ ...x, ...p }));
  const chosen = rows?.find((l) => l.id === d.lesson_id);
  const choose = (id: string) => {
    const l = rows?.find((x) => x.id === id);
    set(l ? { lesson_id: l.id, title: l.title, unit: l.unit, specs: l.specs } : { lesson_id: null });
  };
  const specs = bank?.specs.filter((s) => s.unit === d.unit) ?? [];
  const teach = d.kind === 'lesson' || d.kind === 'revision' || d.kind === 'assessment';
  return (
    <Dialog title={isNew ? `Add to week ${item.week}` : item.title} onClose={onClose}>
      <span className="hw-chips" role="group" aria-label="Kind">{(Object.keys(KINDS) as PlanKind[]).map((k) => <button key={k} type="button" className="hw-btn" aria-pressed={d.kind === k} onClick={() => set({ kind: k })}>{KINDS[k]}</button>)}</span>
      {teach && <label>Lesson to teach<select value={d.lesson_id ?? ''} onChange={(e) => choose(e.target.value)}><option value="">None yet, just a title</option>
        {(['My lessons', 'Ready-made'] as const).map((g) => <optgroup key={g} label={g}>{rows?.filter((l) => l.library === (g === 'Ready-made')).map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</optgroup>)}</select></label>}
      <label>Title<input value={d.title} maxLength={160} placeholder={d.kind === 'other' ? 'INSET day on Monday' : 'Memory and storage'} onChange={(e) => set({ title: e.target.value })} /></label>
      {d.kind !== 'other' && bank && (
        <>
          <label>Unit<select value={d.unit ?? ''} onChange={(e) => set({ unit: e.target.value || null, specs: [] })}><option value="">Not set</option>{bank.units.map((u) => <option key={u.id} value={u.id}>{unitName(bank, u.id)}</option>)}</select></label>
          {specs.length > 0 && <details open={d.specs.length === 0}><summary>Specification points{d.specs.length > 0 && `: ${d.specs.join(', ')}`}</summary><div className="hw-pick tall short">{specs.map((s) => <label key={s.code}><input type="checkbox" checked={d.specs.includes(s.code)} onChange={() => set({ specs: d.specs.includes(s.code) ? d.specs.filter((x) => x !== s.code) : [...d.specs, s.code] })} /><span>{s.code} {s.title}</span></label>)}</div></details>}
        </>
      )}
      <label>Notes<textarea value={d.note} maxLength={1000} onChange={(e) => set({ note: e.target.value })} /></label>
      <label>Week<select value={d.week} onChange={(e) => set({ week: Number(e.target.value) })}>{Array.from({ length: plan.weeks }, (_, i) => <option key={i} value={i + 1}>Week {i + 1} ({shortDay(addDays(plan.start_date, i * 7))})</option>)}</select></label>
      {!isNew && <span className="hw-chips">
        {chosen && <><StartButton lesson={chosen.id} classId={plan.class_id} planItem={item.id} label="Teach this now" /><Link className="hw-btn" to={'/teacher/lessons/edit/' + chosen.id}>Open lesson</Link></>}
        {d.kind === 'homework' && <Link className="hw-btn" to={`/teacher/assignments/new?class=${plan.class_id}&title=${encodeURIComponent(d.title)}`}>Set this homework <ArrowRight size={15} /></Link>}
        <button type="button" className="hw-btn danger" onClick={onDelete}><Trash2 size={16} /> Remove</button></span>}
      <p className="hw-chips"><button type="button" className="action primary" disabled={!d.title.trim()} onClick={() => onSave({ ...d, title: d.title.trim() })}>{isNew ? 'Add to the plan' : 'Save'}</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}

const STATE = { taught: 'Taught', planned: 'Planned', none: 'Not planned' };
export function CoverageList({ rows }: { rows: ClassReport['coverage'] }) {
  const { bank } = useBank();
  const units = useMemo(() => [...new Set(rows.map((r) => r.unit))], [rows]);
  return <>{units.map((u) => <section key={u}><h3>{bank ? unitName(bank, u) : ''}</h3><ul className="ls-coverage">{rows.filter((r) => r.unit === u).map((r) => <li key={r.spec} data-state={r.state} title={`${r.title}: ${STATE[r.state]}`}><b>{r.spec}</b> {r.title}<span className="sr-only">: {STATE[r.state]}</span></li>)}</ul></section>)}</>;
}
export const CoverageKey = () => <p className="ls-coverkey">{Object.entries(STATE).map(([k, t]) => <span key={k} data-state={k}>{t}</span>)}</p>;
function Coverage({ classId, stamp }: { classId: string; stamp: string }) {
  const { client } = useLearning();
  const { data, load } = useLessons<ClassReport>(client, 'class', { id: classId });
  const first = useRef(stamp);
  useEffect(() => { if (stamp !== first.current) { first.current = stamp; void load(); } }, [stamp, load]);
  if (!data?.coverage.length) return null;
  const n = (s: string) => data.coverage.filter((c) => c.state === s).length;
  return (
    <details className="panel ls-options"><summary>Curriculum coverage <span className="ls-soft">{n('taught')} taught, {n('planned')} planned, {n('none')} not planned yet</span></summary>
      <CoverageKey /><CoverageList rows={data.coverage} /></details>
  );
}
