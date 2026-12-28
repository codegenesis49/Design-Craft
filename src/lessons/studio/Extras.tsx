// Dialogs about the lesson as a whole: its details, earlier versions, sharing
// and setting it for a class.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLearning } from '../../learning/session';
import { lessonLive, lessons, useLessons, type LessonRow } from '../api';
import { LessonFields } from '../LessonFields';
import { mins } from '../model';
import { useClasses } from '../start';
import { Dialog, Note, useAction } from '../ui';

export type Meta = Pick<LessonRow, 'title' | 'summary' | 'year_group' | 'course' | 'unit' | 'specs' | 'minutes' | 'kind' | 'folder' | 'details'>;

export function Details({ meta, total, onChange, onClose }: { meta: Meta; total: number; onChange: (p: Partial<Meta>) => void; onClose: () => void }) {
  return (
    <Dialog title="Lesson details" onClose={onClose} wide>
      <LessonFields value={meta} onChange={onChange} />
      <div className="hw-row"><label className="grow">Short description<input value={meta.summary} maxLength={600} onChange={(e) => onChange({ summary: e.target.value })} /></label>
        <label>Folder<input value={meta.folder} maxLength={60} placeholder="Such as Year 8 Databases" onChange={(e) => onChange({ folder: e.target.value })} /></label></div>
      <p className="ls-row"><span className="ls-soft">{mins(total)} planned so far.</span><button type="button" className="action primary" onClick={onClose}>Done</button></p>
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
  const [cls, setCls] = useState<string[]>();
  const [due, setDue] = useState(inAWeek);
  const [done, setDone] = useState<string[]>();
  const pick = cls ?? (classes?.length === 1 ? [classes[0].id] : []);
  return (
    <Dialog title={`Assign “${title}”`} onClose={onClose}>
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      {done ? <><p className="hw-notice" role="status">Set. Pupils find it under My lessons on their dashboard.</p><p className="hw-chips"><Link className="action primary" to={done.length === 1 ? '/teacher/lessons/live/' + done[0] : '/teacher/assessments'}>See their work</Link><button type="button" className="hw-btn" onClick={onClose}>Done</button></p></>
        : <><p>Pupils work through the slides and tasks on their own, at their own pace. Answers you reveal on a click stay hidden.</p>
          {classes && !classes.length ? <p>You have no classes yet. <Link to="/teacher/classes">Make a class</Link> first.</p> : <div className="hw-row"><fieldset className="hw-pick grow"><legend>Classes</legend>{classes?.map((c) => <label key={c.id}><input type="checkbox" checked={pick.includes(c.id)} onChange={() => setCls(pick.includes(c.id) ? pick.filter((x) => x !== c.id) : [...pick, c.id])} /><span>{c.name}</span></label>)}</fieldset><label>To finish by<input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label></div>}
          <p className="hw-chips"><button type="button" className="action primary" disabled={!!busy || !pick.length || !due} onClick={async () => { if (before && !(await before())) return; const r = await run('assign', () => lessonLive<{ ids: string[] }>(client, 'assign', { lesson: id, classes: pick.map((class_id) => ({ class_id, due: new Date(due + 'T23:59:00').toISOString() })) })); if (r) setDone(r.ids); }}>Assign</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p></>}
    </Dialog>
  );
}
