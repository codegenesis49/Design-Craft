// The teacher's side of a class: who asked to join, who is in it, and how
// others can join. The server checks every change again (public.classroom).
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import qrcode from 'qrcode-generator';
import { Check, Copy, Download, EllipsisVertical, KeyRound, RefreshCw, X } from 'lucide-react';
import { copy, day, homework, localInput, when } from '../homework/api';
import { useLearning } from '../learning/session';
import { useLoad } from '../lessons/api';
import { Dialog, Note, useAction } from '../lessons/ui';
import { Menu } from '../lessons/studio/bits';
import '../lessons/studio/studio.css';
import { classroom, inviteLink, type ClassDetails, type Profile, type Settings, type Student } from './api';

const people = (n: number) => `${n} ${n === 1 ? 'student' : 'students'}`;
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const matches = (s: Student, find: string) => plain(s.name + ' ' + (s.login_id ?? '')).includes(plain(find.trim()));

/** One class with everyone in it. Looked at again while it is on screen. */
export function useClass(id: string) {
  const { client } = useLearning();
  const state = useLoad<ClassDetails>(() => classroom<ClassDetails>(client, 'class', { id }), 'class ' + id);
  const { load } = state;
  useEffect(() => {
    const look = () => { if (!document.hidden) void load(); };
    const t = window.setInterval(look, 20_000);
    document.addEventListener('visibilitychange', look);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', look); };
  }, [load]);
  return state;
}
type Part = { c: ClassDetails; reload: () => Promise<unknown> };

const Find = ({ value, onChange, label = 'Search by name' }: { value: string; onChange: (v: string) => void; label?: string }) =>
  <label className="cr-find">{label}<input type="search" value={value} autoComplete="off" onChange={(e) => onChange(e.target.value)} /></label>;

// ---------------------------------------------------------- joining requests
export function Requests({ c, reload }: Part) {
  const { client } = useLearning();
  const { busy, note, run } = useAction();
  const [find, setFind] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const waiting = c.students.filter((s) => s.status === 'pending').sort((a, b) => a.requested_at.localeCompare(b.requested_at));
  const rows = waiting.filter((s) => matches(s, find));
  // Only what can be seen is ever approved or rejected.
  const chosen = rows.filter((s) => picked.includes(s.id));
  const all = rows.length > 0 && chosen.length === rows.length;
  const decide = async (list: Student[], decision: 'approve' | 'reject') => {
    if (decision === 'reject' && !confirm(`Reject ${list.length === 1 ? list[0].name : people(list.length)}? They are not let into the class. Their account is kept, and they can ask again while registration is open.`)) return;
    const done = await run('decide', async () => { const r = await classroom<{ changed: number }>(client, 'decide', { id: c.id, students: list.map((s) => s.id), decision }); await reload(); return r; },
      `${list.length === 1 ? list[0].name : people(list.length)} ${decision === 'approve' ? 'approved' : 'rejected'}.`);
    if (done) setPicked([]);
  };
  return (
    <section className="panel" aria-label="Joining requests">
      <header className="ls-row"><h2>{waiting.length ? `${people(waiting.length)} waiting` : 'Joining requests'}</h2>{waiting.length > 0 && <Find value={find} onChange={setFind} />}</header>
      <Note note={note} />
      {!waiting.length ? <p>Nobody is waiting. {c.approval === 'automatic' ? 'Students join this class straight away.' : 'Requests appear here when students use your class code or link.'}</p> : (
        <>
          <p className="hw-chips"><button type="button" className="action primary" disabled={!chosen.length || !!busy} onClick={() => void decide(chosen, 'approve')}><Check size={16} /> Approve selected{chosen.length > 0 && ` (${chosen.length})`}</button>
            <button type="button" className="hw-btn" disabled={!chosen.length || !!busy} onClick={() => void decide(chosen, 'reject')}><X size={16} /> Reject selected</button></p>
          <div className="hw-scroll"><table className="cr-table">
            <thead><tr><th scope="col"><input type="checkbox" aria-label="Select all students shown" checked={all} onChange={() => setPicked(all ? [] : rows.map((s) => s.id))} /></th><th scope="col">First name</th><th scope="col">Last name</th><th scope="col">Requested</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Decision</span></th></tr></thead>
            <tbody>{rows.map((s) => <tr key={s.id}><td><input type="checkbox" aria-label={`Select ${s.name}`} checked={picked.includes(s.id)} onChange={() => setPicked(picked.includes(s.id) ? picked.filter((p) => p !== s.id) : [...picked, s.id])} /></td>
              <th scope="row">{s.first_name}</th><td>{s.last_name}</td><td>{when(s.requested_at)}</td><td>Waiting</td>
              <td><span className="hw-chips"><button type="button" disabled={!!busy} aria-label={`Approve ${s.name}`} onClick={() => void decide([s], 'approve')}>Approve</button><button type="button" disabled={!!busy} aria-label={`Reject ${s.name}`} onClick={() => void decide([s], 'reject')}>Reject</button></span></td></tr>)}</tbody></table></div>
          {!rows.length && <p>No name matches your search.</p>}
        </>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ students
type Act = 'profile' | 'name' | 'reset' | 'suspend' | 'restore' | 'remove' | 'block' | 'unblock';
const NAMES: Record<Act, string> = { profile: 'View student profile', name: 'Edit name', reset: 'Reset classroom password', suspend: 'Suspend access', restore: 'Restore access', remove: 'Remove from class', block: 'Block from rejoining', unblock: 'Unblock' };
const STATUS = { approved: 'In the class', suspended: 'Suspended', removed: 'Removed', blocked: 'Blocked', rejected: 'Rejected', pending: 'Waiting' } as const;
/** What each change does, said before it happens. */
const EXPLAIN: Partial<Record<Act, (name: string, cls: string) => string[]>> = {
  suspend: (n, c) => [`${n} cannot open ${c}'s work, lessons or resources until you restore access.`, 'Their place, work and marks are kept. Their other classes and their own revision are not affected.'],
  remove: (n, c) => [`${n} loses access to ${c}'s work, lessons and resources straight away.`, 'Their work and marks stay in your records. Their account and other classes are not affected.', 'If they use the class code again, you must approve them, even when approval is automatic.'],
  block: (n, c) => [`${n} loses access to ${c} straight away and cannot ask to join it again, with any code or link.`, 'Their work and marks stay in your records. Their account and other classes are not affected. You can unblock them later.'],
};
const actionsFor = (s: Student): Act[] => [
  'profile',
  ...(s.managed === 'you' ? (['name', 'reset'] as const) : []),
  ...(s.status === 'approved' ? (['suspend', 'remove', 'block'] as const) : s.status === 'suspended' ? (['restore', 'remove', 'block'] as const)
    : s.status === 'blocked' ? (['unblock'] as const) : (['restore', 'block'] as const)),
];

export function Students({ c, reload }: Part) {
  const { client } = useLearning();
  const { busy, note, run, setNote } = useAction();
  const [find, setFind] = useState('');
  const [open, setOpen] = useState<{ act: Act; s: Student }>();
  const here = c.students.filter((s) => s.status === 'approved' || s.status === 'suspended');
  const gone = c.students.filter((s) => s.status === 'removed' || s.status === 'blocked' || s.status === 'rejected');
  const change = (s: Student, to: Act, done: string) => run(to, async () => { await classroom(client, 'set_status', { id: c.id, student: s.id, to }); await reload(); return true; }, done);
  function choose(act: Act, s: Student) {
    setNote(undefined);
    if (act === 'restore') void change(s, act, `${s.name} is back in the class.`);
    else if (act === 'unblock') void change(s, act, `${s.name} can ask to join again.`);
    else setOpen({ act, s });
  }
  const close = () => setOpen(undefined);
  const table = (list: Student[], title: string) => (
    <div className="hw-scroll"><table className="cr-table" aria-label={title}>
      <thead><tr><th scope="col">Name</th><th scope="col">Login ID</th><th scope="col">Joined</th><th scope="col">Last active</th><th scope="col">Status</th><th scope="col">Progress</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>{list.map((s) => <tr key={s.id}><th scope="row">{s.name}</th><td>{s.login_id ?? <span className="ls-soft">Own account</span>}</td><td>{s.joined_at ? day(s.joined_at) : '–'}</td><td>{s.last_active ? when(s.last_active) : 'Not yet'}</td>
        <td>{s.status === 'approved' ? STATUS.approved : <span className="hw-tag off">{STATUS[s.status]}</span>}</td>
        <td><Link to={`/teacher/reports/pupil/${c.id}/${s.id}`} aria-label={`View progress for ${s.name}`}>View progress</Link></td>
        <td><Menu float side="right" className="icon-btn" name={`Actions for ${s.name}`} label={<EllipsisVertical size={18} aria-hidden="true" />}>{(shut) => <div className="cr-menu">{actionsFor(s).map((a) => <button key={a} type="button" className={a === 'remove' || a === 'block' ? 'danger' : ''} disabled={!!busy} onClick={() => { shut(); choose(a, s); }}>{NAMES[a]}</button>)}</div>}</Menu></td></tr>)}</tbody></table></div>
  );
  const shown = here.filter((s) => matches(s, find));
  return (
    <>
      <section className="panel" aria-label="Students in the class">
        <header className="ls-row"><h2>{people(here.length)}</h2>{here.length > 8 && <Find value={find} onChange={setFind} label="Search by name or login ID" />}</header>
        <Note note={note} />
        {!here.length ? <p>Nobody is in this class yet. <Link to={`/teacher/classes/${c.id}/settings`}>Share the class code or link</Link>.</p> : shown.length ? table(shown, 'Students in the class') : <p>No name matches your search.</p>}
      </section>
      {gone.length > 0 && <details className="panel"><summary>Removed, rejected and blocked ({gone.length})</summary>{table(gone, 'Removed, rejected and blocked students')}</details>}
      {open?.act === 'profile' && <ProfileDialog c={c} s={open.s} onClose={close} />}
      {open?.act === 'name' && <NameDialog c={c} s={open.s} onClose={close} onSaved={async () => { await reload(); close(); setNote({ text: 'Name saved.' }); }} />}
      {open?.act === 'reset' && <ResetDialog c={c} s={open.s} onClose={close} />}
      {open && EXPLAIN[open.act] && <Dialog title={`${NAMES[open.act]}: ${open.s.name}`} onClose={close}>
        {EXPLAIN[open.act]!(open.s.name, c.name).map((x) => <p key={x}>{x}</p>)}
        {note?.bad && <Note note={note} />}
        <p className="hw-chips"><button type="button" className={'hw-btn' + (open.act === 'suspend' ? ' primary' : ' danger')} disabled={!!busy} onClick={() => void change(open.s, open.act, `${open.s.name}: ${{ suspend: 'access suspended', remove: 'removed from the class', block: 'blocked' }[open.act as 'suspend' | 'remove' | 'block']}.`).then((ok) => ok && close())}>{NAMES[open.act]}</button><button type="button" onClick={close}>Cancel</button></p></Dialog>}
    </>
  );
}

const EVENTS: Record<string, string> = { registered: 'Account created', requested: 'Asked to join', approved: 'Approved', rejected: 'Rejected', suspended: 'Suspended', restored: 'Restored', removed: 'Removed', blocked: 'Blocked', unblocked: 'Unblocked', left: 'Left the class', name_changed: 'Name changed', reset_code: 'Reset code made', password_reset: 'Password changed with a reset code' };
function ProfileDialog({ c, s, onClose }: { c: ClassDetails; s: Student; onClose: () => void }) {
  const { client } = useLearning();
  const { data: p, error } = useLoad<Profile>(() => classroom<Profile>(client, 'student', { id: c.id, student: s.id }), s.id);
  const facts: [string, ReactNode][] = p ? [
    ['Login ID', p.login_id ?? 'None. They sign in with their own email address.'], ['Status', STATUS[p.status]], ['Joined', p.joined_at ? day(p.joined_at) : 'Not yet'], ['Last active', p.last_active ? when(p.last_active) : 'Not yet'],
    ['Your classes', p.classes.join(', ') || 'None'], ['Password', p.managed === 'you' ? 'You can give a reset code' : p.managed === 'other' ? 'Looked after by another teacher' : 'They reset it by email'],
  ] : [];
  return (
    <Dialog title={s.name} onClose={onClose}>
      {!p ? <p role="status">{error || 'Loading…'}</p> : <>
        <dl className="places">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {p.history.length > 0 && <details><summary>History</summary><ul className="cr-history">{p.history.map((h, i) => <li key={i}>{EVENTS[h.kind] ?? h.kind} <small>{when(h.at)}</small></li>)}</ul></details>}
        <p><Link className="hw-btn" to={`/teacher/reports/pupil/${c.id}/${s.id}`}>View progress</Link></p></>}
    </Dialog>
  );
}
function NameDialog({ c, s, onClose, onSaved }: { c: ClassDetails; s: Student; onClose: () => void; onSaved: () => Promise<void> }) {
  const { client } = useLearning();
  const { busy, note, run } = useAction();
  return (
    <Dialog title="Edit name" onClose={onClose}>
      <form onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); void run('name', async () => { await classroom(client, 'edit_name', { id: c.id, student: s.id, ...f }); await onSaved(); }); }}>
        <label>First name<input name="first_name" autoFocus required maxLength={40} defaultValue={s.first_name} /></label>
        <label>Last name<input name="last_name" required maxLength={40} defaultValue={s.last_name} /></label>
        <p>The login ID stays the same.</p>
        <Note note={note} />
        <p className="hw-chips"><button className="action primary" disabled={!!busy}>Save</button><button type="button" onClick={onClose}>Cancel</button></p>
      </form>
    </Dialog>
  );
}
function ResetDialog({ c, s, onClose }: { c: ClassDetails; s: Student; onClose: () => void }) {
  const { client } = useLearning();
  const { busy, note, run } = useAction();
  const [made, setMade] = useState<{ code: string; expires_at: string }>();
  return (
    <Dialog title={`Reset password: ${s.name}`} onClose={onClose}>
      {!made ? <>
        <p>You get a code for {s.first_name}. It works once and runs out after 30 minutes. {s.first_name} types it in and chooses a new password, which you never see.</p>
        <p>The old password keeps working until then. Any earlier code stops working.</p>
        <Note note={note} />
        <p className="hw-chips"><button type="button" className="action primary" disabled={!!busy} onClick={() => void run('reset', () => classroom<{ code: string; expires_at: string }>(client, 'reset_code', { id: c.id, student: s.id })).then((r) => r && setMade(r))}><KeyRound size={16} /> Make a reset code</button><button type="button" onClick={onClose}>Cancel</button></p>
      </> : <>
        <p className="cr-code" role="status"><span className="sr-only">Reset code </span>{made.code.slice(0, 4)} {made.code.slice(4)}</p>
        <p>On the sign-in page, {s.first_name} chooses <b>Student login ID</b>, then the reset code link. Or they can go to <b>{window.location.host}/#/reset-code</b>.</p>
        <p>Works until {new Date(made.expires_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}. It is not shown again after you close this.</p>
        <p><button type="button" className="action primary" onClick={onClose}>Done</button></p>
      </>}
    </Dialog>
  );
}

// ------------------------------------------------------------------ settings
function drawQr(text: string) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr;
}
/** Black on white with a quiet edge, large enough to print. */
function saveQr(link: string, name: string) {
  const qr = drawQr(link), n = qr.getModuleCount(), cell = Math.ceil(1000 / (n + 8)), size = cell * (n + 8);
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, size, size);
  g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + 4) * cell, (y + 4) * cell, cell, cell);
  Object.assign(document.createElement('a'), { href: canvas.toDataURL('image/png'), download: `${name.replace(/[^\p{L}\p{N}]+/gu, '-')}-join-code.png` }).click();
}

const Choice = ({ name, value, now, title, children, onPick, disabled }: { name: string; value: string; now: string; title: string; children: ReactNode; onPick: (v: string) => void; disabled: boolean }) => (
  <label><input type="radio" name={name} value={value} checked={now === value} disabled={disabled} onChange={() => onPick(value)} /><span><b>{title}</b><small>{children}</small></span></label>
);

export function ClassSettings({ c, reload, reloadList }: Part & { reloadList: () => Promise<unknown> }) {
  const { client } = useLearning();
  const navigate = useNavigate();
  const { busy, note, setNote, run } = useAction();
  const [asking, setAsking] = useState(false);
  const link = inviteLink(c.code);
  const svg = useMemo(() => drawQr(link).createSvgTag({ cellSize: 4, margin: 2, scalable: true }), [link]);
  const save = (settings: Partial<Settings> & { approve_waiting?: boolean }, done = 'Saved.') => run('save', async () => { const r = await classroom<Settings>(client, 'save_settings', { id: c.id, ...settings }); await reload(); return r; }, done);
  const over = !!c.expires_at && Date.parse(c.expires_at) <= Date.now();
  const say = (text: string) => void copy(text).then((t) => setNote({ text: t }));
  const isClosed = !c.open || over;
  return (
    <>
      <section className="panel" aria-label="Student registration">
        <h2>Student registration</h2>
        <Note note={note} />
        <fieldset className="hw-pick cr-two"><legend>Allow new registrations</legend>
          <Choice name="open" value="open" now={c.open ? 'open' : 'closed'} title="Open" disabled={!!busy} onPick={() => void save({ open: true }, 'Registration is open.')}>Students with the class code or link can register.</Choice>
          <Choice name="open" value="closed" now={c.open ? 'open' : 'closed'} title="Closed" disabled={!!busy} onPick={() => void save({ open: false }, 'Registration is closed. Students already in the class are not affected.')}>Nobody new can register, by code or by link.</Choice></fieldset>
        <fieldset className="hw-pick cr-two"><legend>Student approval</legend>
          <Choice name="approval" value="automatic" now={c.approval} title="Automatic approval" disabled={!!busy} onPick={() => (c.pending ? setAsking(true) : void save({ approval: 'automatic' }))}>Students can join your class immediately using your invitation link or class code.</Choice>
          <Choice name="approval" value="manual" now={c.approval} title="Manual approval" disabled={!!busy} onPick={() => void save({ approval: 'manual' })}>Students must be approved by you before they can access your class content.</Choice></fieldset>
      </section>
      <section className="panel" aria-label="Class code and invitation link">
        <h2>Class code and invitation link</h2>
        {isClosed && <p className="hw-notice">{c.open ? 'This invitation has expired. Change when it ends, or make a new one.' : 'Registration is closed, so these do not work at the moment.'}</p>}
        <div className="cr-invite">
          <div className="cr-share">
            <div><h3>Class code</h3><p className="cr-code">{c.code}</p><p className="hw-chips"><button type="button" onClick={() => say(c.code)}><Copy size={16} /> Copy code</button></p></div>
            <div><h3>Invitation link</h3><p className="cr-link">{link}</p><p className="hw-chips"><button type="button" onClick={() => say(link)}><Copy size={16} /> Copy link</button></p></div>
            <label>Invitation ends<input key={c.expires_at} type="datetime-local" min={localInput(new Date())} defaultValue={c.expires_at ? localInput(new Date(c.expires_at)) : ''} disabled={!!busy}
              onBlur={(e) => { const v = e.target.value; if (v !== (c.expires_at ? localInput(new Date(c.expires_at)) : '')) void save({ expires_at: v ? new Date(v).toISOString() : null }, v ? 'Saved.' : 'The invitation no longer has an end date.'); }} /><small>Leave empty for no end date.</small></label>
            <p><button type="button" disabled={!!busy} onClick={() => { if (confirm('Make a new class code and link? The old code, link and QR code stop working for new students straight away. Students already in the class, and those waiting, are not affected.')) void run('code', async () => { await classroom(client, 'new_code', { id: c.id }); await reload(); return true; }, 'New code and link ready. Share them again.'); }}><RefreshCw size={16} /> New code and link</button></p>
          </div>
          <div className="cr-qr"><div role="img" aria-label="QR code for the invitation link" dangerouslySetInnerHTML={{ __html: svg }} /><button type="button" onClick={() => saveQr(link, c.name)}><Download size={16} /> Download QR code</button></div>
        </div>
      </section>
      <section className="panel" aria-label="Class details"><h2>Class details</h2>
        <form className="hw-row" onSubmit={(e) => { e.preventDefault(); const name = String(new FormData(e.currentTarget).get('name')); void run('rename', async () => { await homework(client, 'save_class', { id: c.id, name }); await Promise.all([reload(), reloadList()]); return true; }, 'Saved.'); }}>
          <label>Class name<input name="name" required maxLength={80} defaultValue={c.name} key={c.name} /></label><button disabled={!!busy}>Save name</button></form>
        <p><button type="button" className="danger" disabled={!!busy} onClick={() => { if (confirm(`Delete ${c.name}? Work you set for it is kept, but students no longer see the class. Their accounts are kept.`)) void run('delete', async () => { await homework(client, 'delete_class', { id: c.id }); return true; }).then((ok) => ok && navigate('/teacher/classes', { replace: true })); }}>Delete class</button></p>
      </section>
      {asking && <Dialog title="Approve students who are waiting?" onClose={() => setAsking(false)}>
        <p>From now on students join straight away. {people(c.pending)} already asked and {c.pending === 1 ? 'is' : 'are'} still waiting.</p>
        <p className="hw-chips"><button type="button" className="action primary" disabled={!!busy} onClick={() => void save({ approval: 'automatic' }, 'Saved. Students who were waiting are still waiting for you.').then(() => setAsking(false))}>Leave them waiting</button>
          <button type="button" disabled={!!busy} onClick={() => void save({ approval: 'automatic', approve_waiting: true }, `Saved, and ${people(c.pending)} approved.`).then(() => setAsking(false))}>Approve {c.pending === 1 ? 'them' : `all ${c.pending}`} too</button>
          <button type="button" onClick={() => setAsking(false)}>Cancel</button></p></Dialog>}
    </>
  );
}
