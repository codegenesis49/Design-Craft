// Sets part of a lesson, or a whole assessment, for one or more classes. Each
// class has its own dates. Everyone sees it on their dashboard, and the
// teacher can watch the work arrive.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock } from 'lucide-react';
import { useLearning } from '../learning/session';
import { ASSESS } from './assess';
import { DeliveryForm } from './assessments/DeliveryForm';
import { lessonLive, message, useLessons, type FullLesson } from './api';
import type { Assess, Delivery } from './model';
import { useClasses } from './start';
import { Dialog, Note } from './ui';

export const localTime = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(21, 0, 0, 0); return localTime(d); };
/** `students` is empty while the teacher is choosing, and left out for the whole class. */
type Dates = { due: string; opens: string; students?: string[] };
const SETS: Assess[] = ['classwork', 'homework', 'quiz', 'test', 'unit_test', 'mock', 'revision', 'custom'];
const at = (when: string) => new Date(when).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

export function SetWork({ lesson, only, assess = 'classwork', classId, title, delivery, onClose }: {
  lesson: string;
  /** Which activities start ticked. All of those with tasks when left out. */
  only?: (b: { type: string; title: string; id: string }) => boolean;
  assess?: Assess; classId?: string | null; title?: string; delivery?: Delivery; onClose: () => void;
}) {
  const { client } = useLearning();
  const { data: l, error } = useLessons<FullLesson>(client, 'get', { id: lesson });
  const { data: classes, error: failed } = useClasses();
  const [chosen, setChosen] = useState<Record<string, Dates>>();
  const [kind, setKind] = useState<Assess>(SETS.includes(assess) ? assess : 'classwork');
  const [how, setHow] = useState<Delivery | undefined>(delivery);
  const [name, setName] = useState<string>();
  const [picked, setPicked] = useState<string[]>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState<{ ids: string[]; classes: string[]; when: string[] }>();
  const list = l?.list.filter((b) => b.tasks.length) ?? [];
  const wanted = only && list.filter(only);
  const blocks = picked ?? (wanted?.length ? wanted : list).map((b) => b.id);
  const usual: Dates = { due: inDays(kind === 'homework' ? 7 : 1), opens: '' };
  const first = classId ?? (classes?.length === 1 ? classes[0].id : undefined);
  const to = chosen ?? (first ? { [first]: usual } : {});
  const ids = Object.keys(to).filter((id) => classes?.some((c) => c.id === id));
  const settings: Delivery = how ?? (l?.delivery && Object.keys(l.delivery).length ? l.delivery : ASSESS[kind].delivery);
  const words = name ?? title ?? (l ? (blocks.length === 1 ? list.find((b) => b.id === blocks[0])?.title ?? l.title : l.title) : '');
  const flip = (id: string) => { const { [id]: gone, ...rest } = to; setChosen(gone ? rest : { ...to, [id]: { ...(Object.values(to).pop() ?? usual), students: undefined } }); };
  const put = (id: string, p: Partial<Dates>) => setChosen({ ...to, [id]: { ...to[id], ...p } });
  async function set() {
    setBusy(true); setProblem('');
    try {
      for (const id of ids) {
        if (!(new Date(to[id].due).getTime() > Date.now() + 3_600_000)) throw new Error('Choose a due time at least an hour from now.');
        if (to[id].opens && new Date(to[id].opens) >= new Date(to[id].due)) throw new Error('The work must open before it is due.');
      }
      const r = await lessonLive<{ ids: string[] }>(client, 'assign', {
        lesson, title: words.trim(), assess: kind, delivery: { ...settings, mode: 'set' }, blocks: list.filter((b) => blocks.includes(b.id)).map((b) => b.id),
        classes: ids.map((id) => ({ class_id: id, due: new Date(to[id].due).toISOString(), ...(to[id].opens ? { opens: new Date(to[id].opens).toISOString() } : {}), ...(to[id].students ? { students: to[id].students } : {}) })),
      });
      setDone({ ids: r.ids, classes: ids.map((id) => classes!.find((c) => c.id === id)!.name), when: ids.map((id) => at(to[id].due)) });
    } catch (e) { setProblem(message(e)); } finally { setBusy(false); }
  }
  const some = ids.some((id) => to[id].students);
  if (done) return (
    <Dialog title="Work set" onClose={onClose}>
      <p><b>{words}</b> is on the dashboard of {some ? 'the students you chose' : 'everyone'} in:</p>
      <ul className="tw-rows">{done.ids.map((id, i) => <li key={id}><Link to={'/teacher/lessons/live/' + id}><span><b>{done.classes[i]}</b><small>Due {done.when[i]}</small></span><span>Watch the work arrive</span></Link></li>)}</ul>
      <p className="hw-chips"><Link className="action primary" to="/teacher/assessments">See assigned work</Link><button type="button" className="hw-btn" onClick={onClose}>Done</button></p>
    </Dialog>
  );
  return (
    <Dialog title="Set work for a class" onClose={onClose} wide>
      <Note note={problem || error || failed ? { text: problem || error || failed, bad: true } : undefined} />
      {!l || !classes ? <p role="status">Loading…</p> : !classes.length ? <p>You need a class first. <Link to="/teacher/classes">Create a class</Link>, then come back to set this work.</p> : (
        <>
          <div className="hw-row"><label className="grow">Title pupils see<input value={words} maxLength={120} onChange={(e) => setName(e.target.value)} /></label>
            <label>Set as<select value={kind} onChange={(e) => setKind(e.target.value as Assess)}>{SETS.map((k) => <option key={k} value={k}>{ASSESS[k].name}</option>)}</select></label></div>
          <fieldset className="as-classes"><legend>Classes</legend>{classes.map((c) => (
            <div key={c.id}><label className="ls-tick"><input type="checkbox" checked={!!to[c.id]} onChange={() => flip(c.id)} /> {c.name}</label>
              {to[c.id] && <><label>Due<input type="datetime-local" aria-label={`Due, ${c.name}`} value={to[c.id].due} min={localTime(new Date(Date.now() + 3_600_000))} onChange={(e) => put(c.id, { due: e.target.value })} /></label>
                <label>Opens<input type="datetime-local" aria-label={`Opens, ${c.name}`} value={to[c.id].opens} onChange={(e) => put(c.id, { opens: e.target.value })} /></label>
                {c.pupils.length > 0 && <label>For<select aria-label={`Who gets it, ${c.name}`} value={to[c.id].students ? 'some' : 'all'} onChange={(e) => put(c.id, { students: e.target.value === 'some' ? [] : undefined })}><option value="all">Everyone</option><option value="some">Chosen students</option></select></label>}
                {to[c.id].students && <fieldset className="as-who"><legend>Students in {c.name}</legend>{c.pupils.map((x) => { const l = to[c.id].students!, on = l.includes(x.id); return <label key={x.id} className="ls-tick"><input type="checkbox" checked={on} onChange={() => put(c.id, { students: on ? l.filter((y) => y !== x.id) : [...l, x.id] })} /> {x.name}</label>; })}</fieldset>}</>}</div>
          ))}</fieldset>
          {ids.some((id) => !to[id].opens) && <p className="ls-soft">Leave Opens empty to give it to pupils straight away.</p>}
          {list.length > 1 && <fieldset className="hw-pick"><legend>Which activities?</legend>{list.map((b) => <label key={b.id}><input type="checkbox" checked={blocks.includes(b.id)} onChange={() => setPicked(blocks.includes(b.id) ? blocks.filter((x) => x !== b.id) : [...blocks, b.id])} /><span>{b.title} <small>{b.tasks.length} {b.tasks.length === 1 ? 'task' : 'tasks'}</small></span></label>)}</fieldset>}
          {!list.length && <p className="hw-notice">This has no tasks to set yet. Add one in the editor first.</p>}
          <details className="as-more"><summary>Settings</summary><DeliveryForm type={kind} mode="set" dates value={settings} onChange={setHow} /></details>
          <p className="ls-soft">Each class gets its own copy with its own results. Changing the original later does not change this work.</p>
          <p className="hw-chips"><button type="button" className="action primary" disabled={busy || !ids.length || !blocks.length || !words.trim() || ids.some((id) => !to[id].due || to[id].students?.length === 0)} onClick={() => void set()}><CalendarClock size={16} /> {busy ? 'Setting…' : ids.length > 1 ? `Set for ${ids.length} classes` : 'Set work'}</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
        </>
      )}
    </Dialog>
  );
}
