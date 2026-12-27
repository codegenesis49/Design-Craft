// Teacher: every class, its join code, and the way into its workspace.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Copy, Plus, Trash2, Users } from 'lucide-react';
import { qualifications, type QualificationId } from '../labs/core/curriculum';
import { useLearning } from '../learning/session';
import { Dialog } from '../lessons/ui';
import { classLink, copy, day, homework, message, useHomework, type ClassRow } from './api';
import './homework.css';
import '../lessons/lessons.css';
import '../lessons/workspace.css';

const people = (n: number) => `${n} ${n === 1 ? 'student' : 'students'}`;
function useSaving(after: () => Promise<unknown>) {
  const { client } = useLearning();
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  async function run<T = unknown>(action: string, payload: object, done = ''): Promise<T | undefined> {
    setBusy(true);
    setNotice('');
    try {
      const r = await homework<T>(client, action, payload);
      await after();
      setNotice(done);
      return r ?? ({} as T);
    } catch (e) {
      setNotice(message(e));
      return undefined;
    } finally {
      setBusy(false);
    }
  }
  return { notice, setNotice, busy, run };
}

export default function Classes() {
  const { client } = useLearning();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { data, error, load } = useHomework<ClassRow[]>(client, 'classes');
  const { notice, setNotice, busy, run } = useSaving(load);
  const making = params.has('new');
  const close = () => setParams({}, { replace: true });
  useEffect(() => { document.title = 'My Classes · ITCraft Lab'; }, []);
  return (
    <div className="hw tw">
      <header className="hw-head"><div><h1>My Classes</h1><p>Open a class to see its lessons, work, coverage and results.</p></div><Link className="action primary" to="?new"><Plus size={17} /> New class</Link></header>
      {error && <p role="alert">{error}</p>}
      <p role="status" className={notice ? 'hw-notice' : ''}>{notice}</p>
      {!data ? !error && <p role="status">Loading your classes…</p> : !data.length ? <section className="panel ls-centre"><Users size={34} aria-hidden="true" /><h2>Make your first class</h2><p>Share one link. Students join with their own account, so you see their real names.</p><Link className="action primary" to="?new">New class</Link></section> : (
        <ul className="cl-list">{data.map((c) => (
          <li key={c.id} className="panel"><Link to={'/teacher/classes/' + c.id}><span><b>{c.name}</b><small>{[qualifications[c.qualification as QualificationId]?.title, people(c.pupils.length)].filter(Boolean).join(' · ')}</small></span><ArrowRight size={18} aria-hidden="true" /></Link>
            <p><span className="ls-soft">Join code <code>{c.code}</code></span><button type="button" className="hw-quiet" onClick={() => void copy(classLink(c.code)).then(setNotice)}><Copy size={15} /> Copy join link</button></p></li>))}</ul>
      )}
      {making && <Dialog title="New class" onClose={close}>
        <form onSubmit={(e) => {
          e.preventDefault();
          void run<ClassRow>('save_class', Object.fromEntries(new FormData(e.currentTarget))).then((c) => c?.id && navigate(`/teacher/classes/${c.id}/students`, { replace: true }));
        }}>
          <label>Class name<input name="name" autoFocus required maxLength={80} placeholder="11B Computing" /></label>
          <label>Course<select name="qualification">{(Object.keys(qualifications) as QualificationId[]).map((id) => <option key={id} value={id}>{qualifications[id].title}</option>)}</select></label>
          {notice && <p role="alert" className="hw-alert">{notice}</p>}
          <p className="hw-chips"><button className="action primary" disabled={busy}>Create class</button><button type="button" className="hw-btn" onClick={close}>Cancel</button></p>
        </form></Dialog>}
    </div>
  );
}

/** Who is in the class, how others join, and changing the class itself. */
export function Pupils({ c, onChange }: { c: ClassRow; onChange: () => Promise<unknown> }) {
  const navigate = useNavigate();
  const { notice, setNotice, busy, run } = useSaving(onChange);
  const [renaming, setRenaming] = useState(false);
  return (
    <section className="panel hw-class" aria-label="Students in the class">
      <header className="ls-row"><h2>{people(c.pupils.length)}</h2><button type="button" className="hw-btn" aria-expanded={renaming} onClick={() => setRenaming(!renaming)}>Edit class</button></header>
      <p role="status" className={notice ? 'hw-notice' : ''}>{notice}</p>
      {renaming && <form className="hw-row" onSubmit={(e) => { e.preventDefault(); void run('save_class', { id: c.id, ...Object.fromEntries(new FormData(e.currentTarget)) }, 'Saved.').then((ok) => ok && setRenaming(false)); }}>
        <label>Class name<input name="name" required maxLength={80} defaultValue={c.name} /></label>
        <button className="hw-btn primary" disabled={busy}>Save</button>
        <button type="button" className="hw-btn danger" disabled={busy} onClick={() => { if (confirm(`Delete ${c.name}? Work you set for it is kept, but students no longer see the class.`)) void run('delete_class', { id: c.id }).then((ok) => ok && navigate('/teacher/classes', { replace: true })); }}>Delete class</button></form>}
      <div className="hw-share"><span>Join code <code>{c.code}</code></span><button type="button" onClick={() => void copy(classLink(c.code)).then(setNotice)}><Copy size={15} /> Copy join link</button>
        <button type="button" disabled={busy} onClick={() => { if (confirm('Replace the join code? The old code and link stop working. Students already in the class stay in it.')) void run('new_class_code', { id: c.id }, 'New code ready.'); }}>New code</button></div>
      {c.pupils.length ? <ul className="hw-pupils">{c.pupils.map((p) => <li key={p.id}><span><b>{p.name}</b> <small>joined {day(p.joined_at)}</small></span>
        <button type="button" className="icon-btn" aria-label={`Remove ${p.name}`} disabled={busy} onClick={() => { if (confirm(`Remove ${p.name} from ${c.name}? Work they have done is kept.`)) void run('remove_pupil', { id: c.id, pupil: p.id }, `${p.name} removed.`); }}><Trash2 size={16} /></button></li>)}</ul>
        : <p><Users size={16} aria-hidden="true" /> Nobody has joined yet. Share the join link with your students.</p>}
    </section>
  );
}
