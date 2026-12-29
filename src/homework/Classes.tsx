// Teacher: every class, its join code, and the way into its workspace.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Copy, Plus, Users } from 'lucide-react';
import { qualifications, type QualificationId } from '../labs/core/curriculum';
import { useLearning } from '../learning/session';
import { Dialog } from '../lessons/ui';
import { classLink, copy, homework, message, useHomework, type ClassRow } from './api';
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
      {!data ? !error && <p role="status">Loading your classes…</p> : !data.length ? <section className="panel ls-centre"><Users size={34} aria-hidden="true" /><h2>Make your first class</h2><p>Share one code or link. Students join with their name and a password. They do not need an email address.</p><Link className="action primary" to="?new">New class</Link></section> : (
        <ul className="cl-list">{data.map((c) => (
          <li key={c.id} className="panel"><Link to={'/teacher/classes/' + c.id}><span><b>{c.name}</b><small>{[qualifications[c.qualification as QualificationId]?.title, people(c.pupils.length)].filter(Boolean).join(' · ')}</small></span>{!!c.pending && <span className="hw-tag off">{c.pending} waiting to join</span>}<ArrowRight size={18} aria-hidden="true" /></Link>
            <p><span className="ls-soft">Class code <code>{c.code}</code></span><button type="button" className="hw-quiet" onClick={() => void copy(classLink(c.code)).then(setNotice)}><Copy size={15} /> Copy invitation link</button></p></li>))}</ul>
      )}
      {making && <Dialog title="New class" onClose={close}>
        <form onSubmit={(e) => {
          e.preventDefault();
          void run<ClassRow>('save_class', Object.fromEntries(new FormData(e.currentTarget))).then((c) => c?.id && navigate(`/teacher/classes/${c.id}/settings`, { replace: true }));
        }}>
          <label>Class name<input name="name" autoFocus required maxLength={80} placeholder="11B Computing" /></label>
          <label>Course<select name="qualification">{(Object.keys(qualifications) as QualificationId[]).map((id) => <option key={id} value={id}>{qualifications[id].title}</option>)}</select></label>
          {notice && <p role="alert" className="hw-alert">{notice}</p>}
          <p className="hw-chips"><button className="action primary" disabled={busy}>Create class</button><button type="button" className="hw-btn" onClick={close}>Cancel</button></p>
        </form></Dialog>}
    </div>
  );
}
