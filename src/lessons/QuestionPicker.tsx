// Adding questions, in five ways, from two banks. The lesson editor, the Do
// Now page, assessments and the dashboard all open this.
import { useEffect, useMemo, useState } from 'react';
import { CopyPlus, Download, Eye, Shuffle, Upload } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessons, message, myBank, type Bank, type Brief } from './api';
import { BankBrowser, facts, taskOf } from './BankBrowser';
import type { Task } from './model';
import { OwnQuestion } from './OwnQuestion';
import { assemble, minutesOf, NO_FILTERS, placesFrom, readQuestions, unitOf, UPLOAD_SAMPLE, type Filters, type Recipe } from './questions';
import { Retrieval } from './Retrieval';
import { Preview, unitName } from './Tasks';
import { Dialog, Note } from './ui';

export type Way = 'lab' | 'mine' | 'past' | 'new' | 'upload' | 'auto';
const WAYS: [Way, string][] = [['lab', 'ITCraft Lab questions'], ['mine', 'My Question Bank'], ['past', 'Earlier learning'], ['new', 'Create a new question'], ['upload', 'Upload questions'], ['auto', 'Build it for me']];
const count = (n: number, one: string) => `${n} ${n === 1 ? one : one + 's'}`;
export { facts, taskOf };

export function useMyBank() {
  const { client } = useLearning();
  const [list, setList] = useState<Brief[]>();
  const [error, setError] = useState('');
  const load = () => myBank(client).then((l) => { setList(l); setError(''); }, (e) => setError(message(e)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [client]);
  return { list, error, load };
}

export function QuestionPicker({ bank, unit, spec, specs, topics, subtopics, used, start = 'lab', onAdd, onClose }: {
  bank?: Bank; unit?: string | null; spec?: string; specs?: string[]; topics?: string[]; subtopics?: string[]; used: string[]; start?: Way; onAdd: (tasks: Task[], briefs: Brief[]) => void; onClose: () => void;
}) {
  const { client } = useLearning();
  const mine = useMyBank();
  const [way, setWay] = useState<Way>(start);
  const [f, setF] = useState<Filters>({ ...NO_FILTERS, places: placesFrom({ unit, topics, subtopics, specs: specs ?? (spec ? [spec] : []) }, bank) });
  const [picked, setPicked] = useState<Brief[]>([]);
  const [looking, setLooking] = useState<Brief>();
  const [note, setNote] = useState<{ text: string; bad?: boolean }>();
  const pool = useMemo(() => (way === 'mine' ? mine.list ?? [] : bank?.questions ?? []), [way, mine.list, bank]);
  const list = useMemo(() => pool.filter((q) => !used.includes(q.id)), [pool, used]);
  const near = unitOf(f.places, bank) || unit || '';
  const has = (id: string) => picked.some((q) => q.id === id);
  const flip = (q: Brief) => setPicked(has(q.id) ? picked.filter((x) => x.id !== q.id) : [...picked, q]);
  const add = (qs: Brief[]) => onAdd(qs.map(taskOf), qs);
  async function copy(q: Brief) {
    try { const b = await lessons<Brief>(client, 'copy_question', { question: q.id }); await mine.load(); setNote({ text: 'Copied to My Question Bank. Change it there as you like.' }); return b; } catch (e) { setNote({ text: message(e), bad: true }); }
  }
  return (
    <Dialog title="Add questions" onClose={onClose} wide="full">
      <nav className="hw-chips qp-ways" aria-label="Ways to add questions">{WAYS.map(([w, name]) => <button key={w} type="button" className={'hw-btn' + (way === w ? ' primary' : '')} aria-pressed={way === w} onClick={() => { setWay(w); setNote(undefined); }}>{name}</button>)}</nav>
      <Note note={note ?? (mine.error && way === 'mine' ? { text: mine.error, bad: true } : undefined)} />
      {!bank ? <p role="status">Loading the question bank…</p>
        : way === 'new' ? <NewQuestion unit={near} spec={spec} onDone={(b) => { void mine.load(); add([b]); }} onCancel={() => setWay('lab')} />
        : way === 'past' ? <Retrieval used={used} onAdd={add} />
        : way === 'upload' ? <UploadQuestions bank={bank} unit={near} spec={spec} onDone={(l) => { void mine.load(); add(l); }} />
        : (
          <>
            <BankBrowser bank={bank} pool={list} f={f} set={setF} picked={picked} flip={flip} waiting={way === 'mine' && !mine.list} empty="Your bank is empty. Create a question, upload a list, or copy an ITCraft Lab question."
              tools={way === 'lab' ? (q) => <button type="button" className="icon-btn" title="Copy to My Question Bank" aria-label={`Copy to My Question Bank: ${q.prompt.slice(0, 60)}`} onClick={() => void copy(q)}><CopyPlus size={17} /></button> : undefined}>
              {way === 'auto' ? (found) => <Assemble pool={found} onAdd={add} onLook={setLooking} /> : undefined}</BankBrowser>
            {way !== 'auto' && <p className="hw-chips ls-sticky"><button type="button" className="action primary" disabled={!picked.length} onClick={() => add(picked)}>Add {picked.length ? count(picked.length, 'question') : 'questions'}</button>
              {picked.length > 0 && <span className="ls-soft">{count(picked.reduce((n, q) => n + q.marks, 0), 'mark')}, about {minutesOf(picked)} minutes</span>}<button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>}
          </>
        )}
      {looking && <Preview task={taskOf(looking)} bank={bank} onClose={() => setLooking(undefined)} />}
    </Dialog>
  );
}

export function Assemble({ pool, amount = 6, onAdd, onLook }: { pool: Brief[]; amount?: number; onAdd: (l: Brief[]) => void; onLook?: (q: Brief) => void }) {
  const [r, setR] = useState<Recipe>({ by: 'questions', amount, mix: 'even' });
  const [seed, setSeed] = useState(1);
  const [off, setOff] = useState<string[]>([]);
  const set = useMemo(() => assemble(pool.filter((q) => !off.includes(q.id)), r, seed), [pool, r, seed, off]);
  return (
    <section className="qp-auto" aria-label="Build it for me">
      <p>Tick topics and types in the filters. Questions come from the bank, cover each point in turn and never repeat the same idea.</p>
      <div className="hw-row"><label>Aim for<input type="number" min={1} max={120} value={r.amount} onChange={(e) => setR({ ...r, amount: Math.max(1, Math.min(120, Number(e.target.value) || 1)) })} /></label>
        <label>Measured in<select value={r.by} onChange={(e) => setR({ ...r, by: e.target.value as Recipe['by'] })}><option value="questions">Questions</option><option value="marks">Marks</option><option value="minutes">Minutes</option></select></label>
        <label>Difficulty<select value={r.mix} onChange={(e) => setR({ ...r, mix: e.target.value as Recipe['mix'] })}><option value="even">A balanced mix</option><option value="easier">More foundation</option><option value="harder">More challenge</option></select></label></div>
      <ul className="qp-list">{set.map((q) => <li key={q.id}><span><b>{q.prompt}</b><small>{facts(q)}</small></span><span className="ls-rowtools">{onLook && <button type="button" className="icon-btn" title="Preview" aria-label={`Preview: ${q.prompt.slice(0, 60)}`} onClick={() => onLook(q)}><Eye size={17} /></button>}<button type="button" className="hw-quiet" onClick={() => setOff([...off, q.id])}>Swap</button></span></li>)}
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
