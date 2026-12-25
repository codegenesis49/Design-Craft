// Dialogs about the lesson as a whole: its details, earlier versions, sharing
// and setting it for a class.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLearning } from '../../learning/session';
import { lessonLive, lessons, useLessons, type LessonRow } from '../api';
import { LENGTHS, mins } from '../model';
import { useClasses } from '../start';
import { unitName, useBank } from '../Tasks';
import { Dialog, Note, useAction } from '../ui';

export type Meta = Pick<LessonRow, 'title' | 'summary' | 'year_group' | 'course' | 'unit' | 'specs' | 'minutes' | 'kind' | 'folder'>;
const YEARS = ['Year 7', 'Year 8', 'Year 9', 'Year 10', 'Year 11', 'Year 12', 'Year 13'];

export function Details({ meta, total, onChange, onClose }: { meta: Meta; total: number; onChange: (p: Partial<Meta>) => void; onClose: () => void }) {
  const { bank } = useBank();
  const [custom, setCustom] = useState(!LENGTHS.includes(meta.minutes));
  return (
    <Dialog title="Lesson details" onClose={onClose}>
      <label>Title<input value={meta.title} maxLength={120} onChange={(e) => onChange({ title: e.target.value })} /></label>
      <div className="hw-row"><label>Lesson length<select value={custom ? 'custom' : meta.minutes} onChange={(e) => { setCustom(e.target.value === 'custom'); if (e.target.value !== 'custom') onChange({ minutes: Number(e.target.value) }); }}>{LENGTHS.map((m) => <option key={m} value={m}>{m} minutes</option>)}<option value="custom">Other</option></select></label>
        {custom && <label>Minutes<input type="number" min={1} max={300} value={meta.minutes} onChange={(e) => onChange({ minutes: Math.max(1, Math.min(300, Math.round(Number(e.target.value)) || 1)) })} /></label>}
        <label>Year group<select value={meta.year_group} onChange={(e) => onChange({ year_group: e.target.value })}><option value="">Any</option>{YEARS.map((y) => <option key={y}>{y}</option>)}</select></label></div>
      <p className="ls-soft">{mins(total)} planned so far.</p>
      <label>Short description<input value={meta.summary} maxLength={600} onChange={(e) => onChange({ summary: e.target.value })} /></label>
      <label>Folder<input value={meta.folder} maxLength={60} placeholder="Such as Year 8 Databases" onChange={(e) => onChange({ folder: e.target.value })} /></label>
      <label>Unit<select value={meta.unit ?? ''} onChange={(e) => onChange({ unit: e.target.value || null, course: bank?.units.find((u) => u.id === e.target.value)?.course ?? null, specs: [] })}><option value="">Not set</option>{bank?.units.map((u) => <option key={u.id} value={u.id}>{unitName(bank, u.id)}</option>)}</select></label>
      {meta.unit && bank && <fieldset className="hw-pick"><legend>Specification points covered</legend>{bank.specs.filter((s) => s.unit === meta.unit).map((s) => <label key={s.code}><input type="checkbox" checked={meta.specs.includes(s.code)} onChange={() => onChange({ specs: meta.specs.includes(s.code) ? meta.specs.filter((x) => x !== s.code) : [...meta.specs, s.code] })} /><span>{s.code} {s.title}</span></label>)}</fieldset>}
      <p><button type="button" className="action primary" onClick={onClose}>Done</button></p>
    </Dialog>
  );
}

export function Versions({ id, onClose, onRestored, before }: { id: string; onClose: () => void; onRestored: () => Promise<void>; before: () => Promise<boolean> }) {
  const { client } = useLearning();
  const { data, error } = useLessons<{ version: number; at: string; title: string; blocks: number }[]>(client, 'versions', { id });
  const { busy, note, run } = useAction();
  return (
    <Dialog title="Earlier versions" onClose={onClose}>
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      <p>A copy is kept each time you teach the lesson.</p>
      <ul className="ls-files">{data?.map((v) => <li key={v.version}><span><b>{v.title}</b><small>{new Date(v.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · {v.blocks} slides</small></span>
        <button type="button" className="hw-btn" disabled={!!busy} onClick={async () => { if (!(await before())) return; if (await run('restore', () => lessons(client, 'restore', { id, version: v.version }))) { onClose(); await onRestored(); } }}>Restore</button></li>)}</ul>
      {data?.length === 0 && <p>There are none yet.</p>}
    </Dialog>
  );
}

export function Share({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  const { client } = useLearning();
  const { data, error, setData } = useLessons<string[]>(client, 'shares', { id });
  const { busy, note, run } = useAction();
  const [email, setEmail] = useState('');
  const change = async (address: string, on: boolean) => { const r = await run('share', () => lessons<string[]>(client, 'share', { id, email: address, on }), on ? 'Shared.' : 'No longer shared.'); if (r) { setData(r); if (on) setEmail(''); } };
  return (
    <Dialog title={`Share “${title}”`} onClose={onClose}>
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      <p>Colleagues with an ITCraft Lab teacher account find it under Shared with me. They can teach it and copy it. They cannot change yours.</p>
      <form className="hw-row" onSubmit={(e) => { e.preventDefault(); void change(email, true); }}><label className="grow">Colleague’s email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label><button className="hw-btn primary" disabled={!!busy}>Share</button></form>
      <ul className="ls-files">{data?.map((a) => <li key={a}><span>{a}</span><button type="button" className="hw-btn" disabled={!!busy} onClick={() => void change(a, false)}>Remove</button></li>)}</ul>
    </Dialog>
  );
}

const inAWeek = () => { const d = new Date(Date.now() + 7 * 86400_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export function Assign({ id, title, before, onClose }: { id: string; title: string; before?: () => Promise<boolean>; onClose: () => void }) {
  const { client } = useLearning();
  const { data: classes, error } = useClasses();
  const { busy, note, run } = useAction();
  const [cls, setCls] = useState('');
  const [due, setDue] = useState(inAWeek);
  const [done, setDone] = useState<string>();
  const pick = cls || classes?.[0]?.id || '';
  return (
    <Dialog title={`Assign “${title}”`} onClose={onClose}>
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      {done ? <><p className="hw-notice" role="status">Set. Pupils find it under My lessons on their dashboard.</p><p className="hw-chips"><Link className="action primary" to={'/teacher/lessons/live/' + done}>See their work</Link><button type="button" className="hw-btn" onClick={onClose}>Done</button></p></>
        : <><p>Pupils work through the slides and tasks on their own, at their own pace. Answers you reveal on a click stay hidden.</p>
          {classes && !classes.length ? <p>You have no classes yet. <Link to="/teacher/classes">Make a class</Link> first.</p> : <div className="hw-row"><label className="grow">Class<select value={pick} onChange={(e) => setCls(e.target.value)}>{classes?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>To finish by<input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label></div>}
          <p className="hw-chips"><button type="button" className="action primary" disabled={!!busy || !pick || !due} onClick={async () => { if (before && !(await before())) return; const r = await run('assign', () => lessonLive<{ id: string }>(client, 'assign', { lesson: id, class_id: pick, due: new Date(due + 'T23:59:00').toISOString() })); if (r) setDone(r.id); }}>Assign</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p></>}
    </Dialog>
  );
}
