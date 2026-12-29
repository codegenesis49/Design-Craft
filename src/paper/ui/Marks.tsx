// Marks for work done on paper: #/teacher/assessments/paper/ID. One row for
// each student and one column for each question, saved as they are typed.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, BarChart3, FileText, PencilLine, Trash2 } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useLearning } from '../../learning/session';
import { message, type SessionInfo } from '../../lessons/api';
import { ASSESS } from '../../lessons/assess';
import { useClasses } from '../../lessons/start';
import { Dialog, Note, useAction } from '../../lessons/ui';
import { numbered, type Source } from '../source';
import './marks.css';

async function paperMarks<T>(client: SupabaseClient | null, action: string, payload: object): Promise<T> {
  if (!client) throw new Error('Sign in with a teacher account first.');
  const { data, error } = await client.rpc('paper_marks', { action, payload });
  if (error) throw error;
  return data as T;
}
const today = () => new Date().toLocaleDateString('en-CA');

/** Chooses the class and the day, then opens the grid. `load` finds the paper, so its question numbers match the printed ones. */
export function StartMarks({ what, title, load, onClose }: { what: { lesson: string } | { paper: string }; title: string; load: () => Promise<Source>; onClose: () => void }) {
  const { client } = useLearning(), navigate = useNavigate(), { data: classes } = useClasses(), { busy, note, run } = useAction();
  const [cls, setCls] = useState(''), [date, setDate] = useState(today), [how, setHow] = useState<'questions' | 'total'>('questions');
  const klass = cls || classes?.[0]?.id || '';
  const go = async () => {
    const r = await run('start', async () => {
      const labels = numbered((await load()).sections).flatMap((s) => s.questions.flatMap((q) => q.parts.map((p) => p.label)));
      return paperMarks<{ id: string }>(client, 'start', { ...what, class: klass, date, how, title, labels });
    });
    if (r) navigate('/teacher/assessments/paper/' + r.id);
  };
  return (
    <Dialog title="Enter marks from paper" onClose={onClose}>
      <Note note={note} />
      <p>For {title}, done on paper. The marks go into reports and each student’s record, labelled as paper.</p>
      {classes && !classes.length ? <p>You have no classes yet. <Link to="/teacher/classes">Make a class</Link> first.</p> : <>
        <div className="hw-row"><label>Class<select value={klass} onChange={(e) => setCls(e.target.value)}>{classes?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>Day it was done<input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></label></div>
        <fieldset className="pm-how"><legend>What will you type in?</legend>
          <label><input type="radio" name="how" checked={how === 'questions'} onChange={() => setHow('questions')} /><span><b>A mark for each question</b><small>Reports can show which topics to teach again.</small></span></label>
          <label><input type="radio" name="how" checked={how === 'total'} onChange={() => setHow('total')} /><span><b>One total for each student</b><small>Quicker, but topic reports cannot use it.</small></span></label></fieldset>
        <p className="hw-chips"><button type="button" className="action primary" disabled={!!busy || !klass || !date} onClick={() => void go()}><PencilLine size={16} /> {busy ? 'Opening…' : 'Enter marks'}</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p></>}
    </Dialog>
  );
}

type Sheet = SessionInfo & { shared: boolean; tasks: { id: string; label: string; marks: number; task: string; section: string }[]; people: { id: string; name: string }[]; marks: Record<string, Record<string, number>> };
const key = (user: string, item: string) => user + '|' + item;

export function PaperMarks() {
  const id = useLocation().pathname.split('/')[4] ?? '', { client } = useLearning(), navigate = useNavigate(), { busy, note, setNote, run } = useAction();
  const [sheet, setSheet] = useState<Sheet>(), [error, setError] = useState(''), [cells, setCells] = useState<Record<string, string>>({}), [state, setState] = useState<'' | 'Saving…' | 'Saved'>('');
  const waiting = useRef(new Map<string, string>()), timer = useRef(0), sending = useRef(false), grid = useRef<HTMLTableElement>(null);
  const most = useMemo(() => new Map(sheet?.tasks.map((t) => [t.id, t.marks])), [sheet]);
  useEffect(() => {
    let stop = false;
    paperMarks<Sheet>(client, 'sheet', { id }).then((s) => {
      if (stop) return;
      setSheet(s); document.title = `Marks: ${s.title} · ITCraft Lab`;
      setCells(Object.fromEntries(Object.entries(s.marks).flatMap(([u, m]) => Object.entries(m).map(([i, v]) => [key(u, i), String(v)]))));
    }, (e) => !stop && setError(message(e)));
    return () => { stop = true; };
  }, [client, id]);
  const bad = useCallback((item: string, v: string) => v !== '' && (!/^\d{1,3}$/.test(v) || +v > (most.get(item) ?? 0)), [most]);
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    if (sending.current || !waiting.current.size) return;
    const batch = new Map(waiting.current); waiting.current.clear(); sending.current = true; setState('Saving…');
    try {
      await paperMarks(client, 'save', { id, marks: [...batch].map(([k, v]) => ({ user: k.split('|')[0], item: k.split('|')[1], marks: v === '' ? null : +v })) });
      setState('Saved');
    } catch (e) {
      // Nothing typed is lost: it goes back in the queue unless it has been changed since.
      for (const [k, v] of batch) if (!waiting.current.has(k)) waiting.current.set(k, v);
      setState(''); setNote({ text: `${message(e)} Your marks are still on this page.`, bad: true });
      timer.current = window.setTimeout(() => void flush(), 8000);
      return;
    } finally { sending.current = false; }
    // Marks typed while the last ones were on their way.
    if (waiting.current.size) timer.current = window.setTimeout(() => void flush(), 400);
  }, [client, id, setNote]);
  useEffect(() => {
    const leave = (e: BeforeUnloadEvent) => { if (waiting.current.size) { void flush(); e.preventDefault(); } };
    window.addEventListener('beforeunload', leave);
    return () => { window.removeEventListener('beforeunload', leave); void flush(); };
  }, [flush]);
  const put = (list: [string, string, string][]) => {
    setCells((c) => ({ ...c, ...Object.fromEntries(list.map(([u, i, v]) => [key(u, i), v])) }));
    for (const [u, i, v] of list) if (bad(i, v)) waiting.current.delete(key(u, i)); else waiting.current.set(key(u, i), v);
    setNote(undefined); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => void flush(), 900);
  };
  if (!sheet) return error ? <Note note={{ text: error, bad: true }} /> : <p role="status">Loading the marks…</p>;
  const { tasks, people } = sheet, full = tasks.reduce((n, t) => n + t.marks, 0), whole = tasks.length === 1 && tasks[0].label === 'Total';
  const rowOf = (u: string) => { const got = tasks.map((t) => cells[key(u, t.id)] ?? ''), good = got.filter((v, n) => v !== '' && !bad(tasks[n].id, v)); return { total: good.reduce((n, v) => n + +v, 0), done: good.length }; };
  const rows = people.map((p) => rowOf(p.id)), entered = rows.filter((r) => r.done === tasks.length), part = rows.filter((r) => r.done && r.done < tasks.length).length, wrong = Object.entries(cells).filter(([k, v]) => bad(k.split('|')[1], v)).length;
  const move = (r: number, c: number) => { const el = grid.current?.querySelector<HTMLInputElement>(`[data-at="${r}-${c}"]`); el?.focus(); el?.select(); return !!el; };
  const change = async (what: object, done = '') => { const ok = await run('change', () => paperMarks(client, 'change', { id, ...what }), done); if (ok) setSheet((s) => s && { ...s, ...what }); };
  return (
    <div className="hw tw pm">
      <header className="hw-head"><div><Link className="hw-quiet" to="/teacher/assessments"><ArrowLeft size={15} /> Assigned work</Link><h1>{sheet.title}</h1><p>{[sheet.assess && ASSESS[sheet.assess].name, sheet.class, `${full} marks`].filter(Boolean).join(' · ')} <span className="hw-tag">On paper</span></p></div>
        <span className="hw-chips"><span role="status" className="ls-soft">{state}</span>{sheet.lesson_id && <Link className="hw-btn" to={'/teacher/papers/' + sheet.lesson_id}><FileText size={16} /> Mark scheme and paper</Link>}<Link className="action primary" to={'/teacher/assessments/results/' + id} onClick={() => void flush()}><BarChart3 size={16} /> See results</Link></span></header>
      <Note note={note ?? (wrong ? { text: `${wrong === 1 ? 'One mark is' : `${wrong} marks are`} not saved. Each must be a whole number, no higher than the question is worth.`, bad: true } : undefined)} />
      <section className="panel">
        <header className="ls-row"><p><b>{entered.length}</b> of {people.length} students entered{part > 0 && `, ${part} part done`}{entered.length > 0 && `. Average ${Math.round((entered.reduce((n, r) => n + r.total, 0) / entered.length) * 10) / 10} of ${full}`}. Leave a student blank if they were absent.</p>
          <label className="ls-inline">Day it was done<input type="date" value={new Date(sheet.started_at).toLocaleDateString('en-CA')} max={today()} disabled={!!busy} onChange={(e) => { if (e.target.value) void change({ date: e.target.value }).then(() => setSheet((s) => s && { ...s, started_at: e.target.value + 'T12:00:00' })); }} /></label></header>
        <div className="hw-scroll pm-scroll"><table ref={grid} className="pm-grid"><thead><tr><th scope="col">Student</th>{tasks.map((t) => <th key={t.id} scope="col" title={t.task}>{t.label}<small>/{t.marks}</small></th>)}{!whole && <th scope="col">Total<small>/{full}</small></th>}<th scope="col">Percent</th></tr></thead>
          <tbody>{people.map((p, r) => <tr key={p.id}><th scope="row">{p.name}</th>
            {tasks.map((t, c) => { const v = cells[key(p.id, t.id)] ?? ''; return <td key={t.id}><input inputMode="numeric" autoComplete="off" maxLength={3} data-at={`${r}-${c}`} value={v} aria-label={`${p.name}, ${whole ? 'total' : 'question ' + t.label}, out of ${t.marks}`} aria-invalid={bad(t.id, v) || undefined}
              onChange={(e) => put([[p.id, t.id, e.target.value.trim()]])} onFocus={(e) => e.target.select()}
              onKeyDown={(e) => { const at = { Enter: [r + (e.shiftKey ? -1 : 1), c], ArrowDown: [r + 1, c], ArrowUp: [r - 1, c], ArrowLeft: [r, c - 1], ArrowRight: [r, c + 1] }[e.key]; if (at && move(at[0], at[1])) e.preventDefault(); }}
              onPaste={(e) => {
                // A block copied from a spreadsheet fills the grid from here.
                const text = e.clipboardData.getData('text').replace(/\r/g, '').replace(/\n$/, '');
                if (!/[\t\n]/.test(text)) return;
                e.preventDefault();
                put(text.split('\n').flatMap((line, dr) => line.split('\t').flatMap((x, dc): [string, string, string][] => { const u = people[r + dr], i = tasks[c + dc]; return u && i ? [[u.id, i.id, x.trim()]] : []; })));
              }} /></td>; })}
            {!whole && <td className="pm-sum">{rows[r].done ? rows[r].total : ''}</td>}<td className="pm-sum">{rows[r].done ? `${Math.round((rows[r].total / full) * 100)}%${rows[r].done < tasks.length ? ' so far' : ''}` : ''}</td></tr>)}</tbody></table></div>
        <p className="ls-soft">Press Enter to go down and the arrow keys to move around. You can also paste a block of marks from a spreadsheet.</p>
      </section>
      <section className="panel"><h2>What students see</h2>
        <label className="ls-tick"><input type="checkbox" checked={sheet.shared} disabled={!!busy} onChange={(e) => void change({ shared: e.target.checked }, e.target.checked ? 'Students can now see their marks under Previous lessons.' : 'Students can no longer see these marks.')} /> Show each student their own marks</label>
        <p className="ls-soft">They see the marks for each question. They never see the mark scheme here.</p>
        <p><button type="button" className="hw-quiet" disabled={!!busy} onClick={() => { if (window.confirm(`Delete these marks for ${sheet.class ?? 'this class'}? The assessment itself is kept.`)) { waiting.current.clear(); void run('remove', () => paperMarks(client, 'remove', { id })).then((ok) => { if (ok) navigate('/teacher/assessments'); }); } }}><Trash2 size={15} /> Delete these marks</button></p>
      </section>
    </div>
  );
}
