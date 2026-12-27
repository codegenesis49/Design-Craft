// Sets part of a lesson, or a whole assessment, for a class with a date.
// Everyone in the class sees it on their dashboard, and the teacher can watch
// the work arrive.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock } from 'lucide-react';
import { useLearning } from '../learning/session';
import { ASSESS } from './assess';
import { lessonLive, message, useLessons, type FullLesson } from './api';
import type { Assess } from './model';
import { useClasses } from './start';
import { Dialog, Note } from './ui';

const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(21, 0, 0, 0); return local(d); };
const SETS: Assess[] = ['classwork', 'homework', 'quiz', 'test', 'mock'];

export function SetWork({ lesson, only, assess = 'classwork', classId, title, onClose }: {
  lesson: string;
  /** Which activities start ticked. All of those with tasks when left out. */
  only?: (b: { type: string; title: string; id: string }) => boolean;
  assess?: Assess; classId?: string | null; title?: string; onClose: () => void;
}) {
  const { client } = useLearning();
  const { data: l, error } = useLessons<FullLesson>(client, 'get', { id: lesson });
  const { data: classes, error: failed } = useClasses();
  const [cls, setCls] = useState<string>();
  const [due, setDue] = useState(() => inDays(assess === 'homework' ? 7 : 1));
  const [kind, setKind] = useState<Assess>(assess);
  const [name, setName] = useState<string>();
  const [picked, setPicked] = useState<string[]>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState<string>();
  const list = l?.list.filter((b) => b.tasks.length) ?? [];
  const wanted = only && list.filter(only);
  const blocks = picked ?? (wanted?.length ? wanted : list).map((b) => b.id);
  const klass = cls ?? classId ?? classes?.[0]?.id ?? '';
  const words = name ?? title ?? (l ? (blocks.length === 1 ? list.find((b) => b.id === blocks[0])?.tasks.map((t) => (t.kind === 'design' ? t.title : ''))[0] || l.title : l.title) : '');
  async function set() {
    setBusy(true); setProblem('');
    try {
      const when = new Date(due);
      if (!(when.getTime() > Date.now() + 3_600_000)) throw new Error('Choose a time at least an hour from now.');
      const r = await lessonLive<{ id: string }>(client, 'assign', { lesson, class_id: klass, due: when.toISOString(), blocks: list.filter((b) => blocks.includes(b.id)).map((b) => b.id), title: words.trim(), assess: kind });
      setDone(r.id);
    } catch (e) { setProblem(message(e)); } finally { setBusy(false); }
  }
  if (done) return (
    <Dialog title="Work set" onClose={onClose}>
      <p><b>{words}</b> is on the dashboard of everyone in {classes?.find((c) => c.id === klass)?.name}. It is due {new Date(due).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}.</p>
      <p className="hw-chips"><Link className="action primary" to={'/teacher/lessons/live/' + done}>Watch the work arrive</Link><button type="button" className="hw-btn" onClick={onClose}>Done</button></p>
    </Dialog>
  );
  return (
    <Dialog title="Set work for a class" onClose={onClose}>
      <Note note={problem || error || failed ? { text: problem || error || failed, bad: true } : undefined} />
      {!l || !classes ? <p role="status">Loading…</p> : !classes.length ? <p>You need a class first. <Link to="/teacher/classes">Create a class</Link>, then come back to set this work.</p> : (
        <>
          <label>Title pupils see<input value={words} maxLength={120} onChange={(e) => setName(e.target.value)} /></label>
          <div className="hw-row"><label>Class<select value={klass} onChange={(e) => setCls(e.target.value)}>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label>Set as<select value={kind} onChange={(e) => setKind(e.target.value as Assess)}>{SETS.map((k) => <option key={k} value={k}>{ASSESS[k].name}</option>)}</select></label></div>
          <label>Due<input type="datetime-local" value={due} min={local(new Date(Date.now() + 3_600_000))} onChange={(e) => setDue(e.target.value)} /></label>
          {list.length > 1 && <fieldset className="hw-pick"><legend>Which activities?</legend>{list.map((b) => <label key={b.id}><input type="checkbox" checked={blocks.includes(b.id)} onChange={() => setPicked(blocks.includes(b.id) ? blocks.filter((x) => x !== b.id) : [...blocks, b.id])} /><span>{b.title} <small>{b.tasks.length} {b.tasks.length === 1 ? 'task' : 'tasks'}</small></span></label>)}</fieldset>}
          {!list.length && <p className="hw-notice">This has no tasks to set yet. Add one in the editor first.</p>}
          <p className="ls-soft">Each pupil gets their own copy. Your lesson does not change.</p>
          <p className="hw-chips"><button type="button" className="action primary" disabled={busy || !klass || !blocks.length || !words.trim() || !due} onClick={() => void set()}><CalendarClock size={16} /> {busy ? 'Setting…' : 'Set work'}</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
        </>
      )}
    </Dialog>
  );
}
