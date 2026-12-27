// Adding questions, in five ways, from two banks. The lesson editor, the Do
// Now page, assessments and the dashboard all open this.
import { useEffect, useMemo, useState } from 'react';
import { CopyPlus, Download, Eye, Shuffle, SlidersHorizontal, Upload } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessons, message, myBank, VARIANTS, type Bank, type Brief } from './api';
import type { Task } from './model';
import { OwnQuestion } from './OwnQuestion';
import { assemble, LEVELS, matches, minutesFor, minutesOf, NO_FILTERS, readQuestions, UPLOAD_SAMPLE, type Filters, type Recipe } from './questions';
import { Preview, unitName } from './Tasks';
import { Dialog, Note } from './ui';

export type Way = 'lab' | 'mine' | 'new' | 'upload' | 'auto';
const WAYS: [Way, string][] = [['lab', 'ITCraft Lab questions'], ['mine', 'My Question Bank'], ['new', 'Create a new question'], ['upload', 'Upload questions'], ['auto', 'Build it for me']];
const count = (n: number, one: string) => `${n} ${n === 1 ? one : one + 's'}`;
export const taskOf = (b: Brief): Task => (b.mine ? { kind: 'mine', question: b.id, v: b.version ?? 1 } : { kind: 'bank', question: b.id });

export function useMyBank() {
  const { client } = useLearning();
  const [list, setList] = useState<Brief[]>();
  const [error, setError] = useState('');
  const load = () => myBank(client).then((l) => { setList(l); setError(''); }, (e) => setError(message(e)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [client]);
  return { list, error, load };
}

/** Everything a question can be filtered by. More than one topic and type can be chosen. */
export function QuestionFilters({ bank, f, set, pool }: { bank: Bank; f: Filters; set: (f: Filters) => void; pool: Brief[] }) {
  const [more, setMore] = useState(!!(f.command || f.marks || f.minutes || f.objective));
  const put = (p: Partial<Filters>) => set({ ...f, ...p });
  const topics = bank.topics.filter((t) => t.unit === f.unit);
  const chosen = f.topics.length ? f.topics : topics.map((t) => t.id);
  const subs = bank.subtopics.filter((s) => f.topics.length && f.topics.includes(s.topic));
  const specs = bank.specs.filter((s) => s.unit === f.unit && chosen.includes(s.topic));
  const here = pool.filter((q) => (!f.unit || q.unit === f.unit) && (!f.topics.length || f.topics.includes(q.topic)) && (!f.specs.length || f.specs.includes(q.spec)));
  const commands = [...new Set(here.flatMap((q) => (q.command ? [q.command] : [])))].sort();
  const goals = bank.families.filter((x) => here.some((q) => q.family === x.id));
  const flip = (k: 'topics' | 'specs' | 'kinds' | 'difficulty', v: string) => put({ [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v], ...(k === 'topics' ? { subtopic: '', specs: [], objective: '' } : {}) });
  const course = bank.units.find((u) => u.id === f.unit)?.course ?? '';
  const extra = [f.command, f.marks, f.minutes, f.objective, ...f.specs].filter(Boolean).length;
  return (
    <section className="qp-filters" aria-label="Filters">
      <div className="hw-row">
        <label>Qualification<select value={course} onChange={(e) => put({ ...NO_FILTERS, find: f.find, unit: bank.units.find((u) => u.course === e.target.value)?.id ?? '' })}><option value="">All</option>{bank.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
        <label>Unit or paper<select value={f.unit} onChange={(e) => put({ unit: e.target.value, topics: [], subtopic: '', specs: [], objective: '' })}><option value="">All</option>{bank.units.filter((u) => !course || u.course === course).map((u) => <option key={u.id} value={u.id}>{course ? `${u.code} ${u.title}` : unitName(bank, u.id)}</option>)}</select></label>
        <label className="grow">Search<input type="search" value={f.find} onChange={(e) => put({ find: e.target.value })} placeholder="Words in the question" /></label>
      </div>
      {topics.length > 0 && <Picks name="Topics" list={topics.map((t) => [t.id, `${/^\d|^TA/.test(t.code) ? t.code + ' ' : ''}${t.title}`])} on={f.topics} flip={(v) => flip('topics', v)} />}
      <Picks name="Types" list={bank.types.filter((t) => here.some((q) => q.kind === t.kind)).map((t) => [t.kind, t.label])} on={f.kinds} flip={(v) => flip('kinds', v)} />
      <div className="ls-row"><Picks name="Difficulty" list={LEVELS.map((l, i) => [String(i + 1), l])} on={f.difficulty} flip={(v) => flip('difficulty', v)} />
        <button type="button" className="hw-btn" aria-expanded={more} onClick={() => setMore(!more)}><SlidersHorizontal size={15} /> More filters{extra ? ` (${extra})` : ''}</button></div>
      {more && (
        <div className="hw-row">
          {subs.length > 1 && <label>Subtopic<select value={f.subtopic} onChange={(e) => put({ subtopic: e.target.value })}><option value="">All</option>{subs.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>}
          <label>Specification point<select value={f.specs.length === 1 ? f.specs[0] : ''} disabled={!f.unit} onChange={(e) => put({ specs: e.target.value ? [e.target.value] : [] })}><option value="">{f.specs.length > 1 ? `${f.specs.length} chosen` : 'All'}</option>{specs.map((s) => <option key={s.code} value={s.code}>{s.code} {s.title}</option>)}</select></label>
          <label>Learning objective<select value={f.objective} disabled={!goals.length} onChange={(e) => put({ objective: e.target.value })}><option value="">All</option>{goals.map((g) => <option key={g.id} value={g.id}>{g.objective || g.title}</option>)}</select></label>
          <label>Command word<select value={f.command} disabled={!commands.length} onChange={(e) => put({ command: e.target.value })}><option value="">All</option>{commands.map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}</select></label>
          <label>Marks<select value={f.marks} onChange={(e) => put({ marks: e.target.value })}><option value="">Any</option><option value="1">1</option><option value="2">2</option><option value="3">3 to 5</option><option value="6">6 or more</option></select></label>
          <label>Time<select value={f.minutes} onChange={(e) => put({ minutes: e.target.value })}><option value="">Any</option><option value="1">Up to 1 minute</option><option value="3">1 to 3 minutes</option><option value="4">Over 3 minutes</option></select></label>
        </div>
      )}
    </section>
  );
}
function Picks({ name, list, on, flip }: { name: string; list: [string, string][]; on: string[]; flip: (v: string) => void }) {
  if (list.length < 2 && !on.length) return null;
  return <div className="qp-picks" role="group" aria-label={name}><small>{name}</small>{list.map(([id, label]) => <button key={id} type="button" aria-pressed={on.includes(id)} onClick={() => flip(id)}>{label}</button>)}</div>;
}
export const facts = (q: Brief) => [q.label, q.spec, q.command && q.command[0].toUpperCase() + q.command.slice(1), count(q.marks, 'mark'), LEVELS[q.difficulty - 1], `about ${minutesFor(q)} min`, q.variant && VARIANTS[q.variant]].filter(Boolean).join(' · ');

export function QuestionPicker({ bank, unit, spec, specs, topics, used, start = 'lab', onAdd, onClose }: {
  bank?: Bank; unit?: string | null; spec?: string; specs?: string[]; topics?: string[]; used: string[]; start?: Way; onAdd: (tasks: Task[], briefs: Brief[]) => void; onClose: () => void;
}) {
  const { client } = useLearning();
  const mine = useMyBank();
  const [way, setWay] = useState<Way>(start);
  const [f, setF] = useState<Filters>({ ...NO_FILTERS, unit: unit ?? '', specs: specs ?? (spec ? [spec] : []), topics: topics ?? [] });
  const [picked, setPicked] = useState<Brief[]>([]);
  const [show, setShow] = useState(30);
  const [looking, setLooking] = useState<Brief>();
  const [note, setNote] = useState<{ text: string; bad?: boolean }>();
  useEffect(() => { if (bank && !f.unit && way !== 'mine' && !f.find) setF((x) => ({ ...x, unit: bank.units[0]?.id ?? '' })); }, [bank, f.unit, f.find, way]);
  const pool = useMemo(() => (way === 'mine' ? mine.list ?? [] : bank?.questions ?? []), [way, mine.list, bank]);
  const list = useMemo(() => pool.filter((q) => !used.includes(q.id) && matches(q, way === 'mine' && !f.topics.length ? { ...f, unit: '' , specs: [] } : f)), [pool, f, used, way]);
  const has = (id: string) => picked.some((q) => q.id === id);
  const flip = (q: Brief) => setPicked(has(q.id) ? picked.filter((x) => x.id !== q.id) : [...picked, q]);
  const add = (qs: Brief[]) => onAdd(qs.map(taskOf), qs);
  async function copy(q: Brief) {
    try { const b = await lessons<Brief>(client, 'copy_question', { question: q.id }); await mine.load(); setNote({ text: 'Copied to My Question Bank. Change it there as you like.' }); return b; } catch (e) { setNote({ text: message(e), bad: true }); }
  }
  return (
    <Dialog title="Add questions" onClose={onClose} wide>
      <nav className="hw-chips qp-ways" aria-label="Ways to add questions">{WAYS.map(([w, name]) => <button key={w} type="button" className={'hw-btn' + (way === w ? ' primary' : '')} aria-pressed={way === w} onClick={() => { setWay(w); setShow(30); setNote(undefined); }}>{name}</button>)}</nav>
      <Note note={note ?? (mine.error && way === 'mine' ? { text: mine.error, bad: true } : undefined)} />
      {!bank ? <p role="status">Loading the question bank…</p>
        : way === 'new' ? <NewQuestion unit={f.unit} spec={spec} onDone={(b) => { void mine.load(); add([b]); }} onCancel={() => setWay('lab')} />
        : way === 'upload' ? <UploadQuestions bank={bank} unit={f.unit || unit || ''} spec={spec} onDone={(l) => { void mine.load(); add(l); }} />
        : (
          <>
            <QuestionFilters bank={bank} f={f} set={setF} pool={pool} />
            {way === 'auto' ? <Assemble pool={list} onAdd={add} onLook={setLooking} /> : (
              <>
                <p className="ls-soft">{way === 'mine' && !mine.list ? 'Loading…' : count(list.length, 'question')}</p>
                <ul className="qp-list">
                  {list.slice(0, show).map((q) => (
                    <li key={q.id}><label><input type="checkbox" checked={has(q.id)} onChange={() => flip(q)} /><span><b>{q.prompt}</b><small>{facts(q)}</small></span></label>
                      <span className="ls-rowtools"><button type="button" className="icon-btn" title="Preview" aria-label={`Preview: ${q.prompt.slice(0, 60)}`} onClick={() => setLooking(q)}><Eye size={17} /></button>
                        {way === 'lab' && <button type="button" className="icon-btn" title="Copy to My Question Bank" aria-label={`Copy to My Question Bank: ${q.prompt.slice(0, 60)}`} onClick={() => void copy(q)}><CopyPlus size={17} /></button>}</span></li>
                  ))}
                  {!list.length && (way === 'mine' && !mine.list?.length ? mine.list && <li>Your bank is empty. Create a question, upload a list, or copy an ITCraft Lab question.</li> : <li>No questions match. Remove a filter.</li>)}
                </ul>
                {list.length > show && <button type="button" className="hw-btn" onClick={() => setShow(show + 60)}>Show more ({list.length - show})</button>}
                <p className="hw-chips ls-sticky"><button type="button" className="action primary" disabled={!picked.length} onClick={() => add(picked)}>Add {picked.length ? count(picked.length, 'question') : 'questions'}</button>
                  {picked.length > 0 && <span className="ls-soft">{count(picked.reduce((n, q) => n + q.marks, 0), 'mark')}, about {minutesOf(picked)} minutes</span>}<button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
              </>
            )}
          </>
        )}
      {looking && <Preview task={taskOf(looking)} bank={bank} onClose={() => setLooking(undefined)} />}
    </Dialog>
  );
}

function Assemble({ pool, onAdd, onLook }: { pool: Brief[]; onAdd: (l: Brief[]) => void; onLook: (q: Brief) => void }) {
  const [r, setR] = useState<Recipe>({ by: 'questions', amount: 6, mix: 'even' });
  const [seed, setSeed] = useState(1);
  const [off, setOff] = useState<string[]>([]);
  const set = useMemo(() => assemble(pool.filter((q) => !off.includes(q.id)), r, seed), [pool, r, seed, off]);
  return (
    <section className="qp-auto" aria-label="Build it for me">
      <p>Choose topics and types above. Questions come from the bank, cover each point in turn and never repeat the same idea.</p>
      <div className="hw-row"><label>Aim for<input type="number" min={1} max={120} value={r.amount} onChange={(e) => setR({ ...r, amount: Math.max(1, Math.min(120, Number(e.target.value) || 1)) })} /></label>
        <label>Measured in<select value={r.by} onChange={(e) => setR({ ...r, by: e.target.value as Recipe['by'] })}><option value="questions">Questions</option><option value="marks">Marks</option><option value="minutes">Minutes</option></select></label>
        <label>Difficulty<select value={r.mix} onChange={(e) => setR({ ...r, mix: e.target.value as Recipe['mix'] })}><option value="even">A balanced mix</option><option value="easier">More foundation</option><option value="harder">More challenge</option></select></label></div>
      <ul className="qp-list">{set.map((q) => <li key={q.id}><span><b>{q.prompt}</b><small>{facts(q)}</small></span><span className="ls-rowtools"><button type="button" className="icon-btn" title="Preview" aria-label={`Preview: ${q.prompt.slice(0, 60)}`} onClick={() => onLook(q)}><Eye size={17} /></button><button type="button" className="hw-quiet" onClick={() => setOff([...off, q.id])}>Swap</button></span></li>)}
        {!set.length && <li>No questions match. Remove a filter.</li>}</ul>
      <p className="hw-chips ls-sticky"><button type="button" className="action primary" disabled={!set.length} onClick={() => onAdd(set)}>Add {count(set.length, 'question')}</button><button type="button" className="hw-btn" disabled={!pool.length} onClick={() => setSeed(seed + 1)}><Shuffle size={16} /> Try a different set</button>
        <span className="ls-soft">{count(set.reduce((n, q) => n + q.marks, 0), 'mark')}, about {minutesOf(set)} minutes</span></p>
    </section>
  );
}
function NewQuestion({ unit, spec, onDone, onCancel }: { unit: string; spec?: string; onDone: (b: Brief) => void; onCancel: () => void }) {
  const { client } = useLearning();
  const [error, setError] = useState('');
  return <><Note note={error ? { text: error, bad: true } : undefined} />
    <OwnQuestion onClose={onCancel} onSave={(q) => { void lessons<Brief>(client, 'save_my_question', { q: { ...q, unit, spec: spec ?? '' } }).then((b) => onDone({ ...b, mine: true }), (e) => setError(message(e))); }} /></>;
}
export function UploadQuestions({ bank, unit: first, spec, verb = 'Save and add', onDone }: { bank: Bank; unit: string; spec?: string; verb?: string; onDone: (l: Brief[]) => void }) {
  const { client } = useLearning();
  const [text, setText] = useState('');
  const [unit, setUnit] = useState(first || bank.units[0]?.id || '');
  const [topic, setTopic] = useState(() => (spec ? bank.specs.find((s) => s.unit === first && s.code === spec)?.topic ?? '' : ''));
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const rows = useMemo(() => (text.trim() ? readQuestions(text, { unit, topic, spec }) : []), [text, unit, topic, spec]);
  const good = rows.filter((r) => r.q);
  async function save() {
    setError('');
    const out: Brief[] = [];
    try {
      for (const [i, r] of good.entries()) { setBusy(`Saving ${i + 1} of ${good.length}…`); out.push({ ...(await lessons<Brief>(client, 'save_my_question', { q: r.q, topic: topic || undefined })), mine: true }); }
      onDone(out);
    } catch (e) { setError(`${out.length ? `${count(out.length, 'question')} saved. ` : ''}${message(e)}`); }
    setBusy('');
  }
  return (
    <section className="qp-auto" aria-label="Upload questions">
      <p>Upload a CSV file, or copy the cells from a spreadsheet and paste them. The questions are saved in My Question Bank.</p>
      <p className="hw-chips"><label className="hw-btn ls-upload"><Upload size={16} /> Choose a CSV file<input type="file" accept=".csv,.tsv,.txt,text/csv" onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) void x.text().then((t) => setText(t.slice(0, 400_000))); }} /></label>
        <a className="hw-btn" download="itcraft-questions.csv" href={'data:text/csv;charset=utf-8,' + encodeURIComponent(UPLOAD_SAMPLE)}><Download size={16} /> Download an example</a></p>
      <div className="hw-row"><label>Unit or paper<select value={unit} onChange={(e) => { setUnit(e.target.value); setTopic(''); }}>{bank.units.map((u) => <option key={u.id} value={u.id}>{unitName(bank, u.id)}</option>)}</select></label>
        <label>Topic<select value={topic} onChange={(e) => setTopic(e.target.value)}><option value="">Not set</option>{bank.topics.filter((t) => t.unit === unit).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label></div>
      <label>Questions<textarea value={text} spellCheck={false} onChange={(e) => setText(e.target.value)} placeholder={UPLOAD_SAMPLE.split('\n').slice(0, 2).join('\n')} /></label>
      {rows.length > 0 && <ul className="qp-list">{rows.map((r) => <li key={r.row}><span><b>{r.prompt || `Row ${r.row}`}</b><small className={r.problem ? 'hw-alert' : ''}>{r.problem ? `Row ${r.row}: ${r.problem}` : `Ready · ${count(r.q!.marks, 'mark')}`}</small></span></li>)}</ul>}
      <Note note={error ? { text: error, bad: true } : busy ? { text: busy } : undefined} />
      <p className="hw-chips ls-sticky"><button type="button" className="action primary" disabled={!good.length || !!busy} onClick={() => void save()}>{verb} {count(good.length, 'question')}</button>{rows.length > good.length && <span className="ls-soft">{count(rows.length - good.length, 'row')} will be left out.</span>}</p>
    </section>
  );
}
