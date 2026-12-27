// Writing and changing questions in the teacher's own bank. Saving makes a new
// version: lessons and results that used the earlier one keep it.
import { useEffect, useState } from 'react';
import { useLearning } from '../learning/session';
import { lessons, message, type Bank, type Brief } from './api';
import { draftFrom, mergeDraft, type OwnQuestion as Own } from './model';
import { OwnQuestion } from './OwnQuestion';
import { unitName } from './Tasks';
import { Dialog, Note } from './ui';

type Place = { unit: string; topic: string; spec: string };
export function EditMyQuestion({ brief, bank, onSaved, onClose }: { brief: Brief; bank: Bank; onSaved: (b: Brief) => void; onClose: () => void }) {
  const { client } = useLearning();
  const [q, setQ] = useState<Own>();
  const [error, setError] = useState('');
  const [place, setPlace] = useState<Place>({ unit: brief.unit ?? '', topic: brief.topic ?? '', spec: brief.spec ?? '' });
  useEffect(() => { lessons<{ q: Own }>(client, 'my_question', { id: brief.id }).then((r) => setQ(r.q), (e) => setError(message(e))); }, [client, brief.id]);
  const save = (next: Own) => {
    setError('');
    lessons<Brief>(client, 'save_my_question', { id: brief.id, q: { ...next, unit: place.unit, topic: place.topic, spec: place.spec }, topic: place.topic || undefined }).then((b) => onSaved({ ...b, mine: true }), (e) => setError(message(e)));
  };
  const more = <><PlacePicker bank={bank} at={place} set={setPlace} /><Note note={error ? { text: error, bad: true } : undefined} /></>;
  if (!q) return <Dialog title="Edit question" onClose={onClose}>{error ? <Note note={{ text: error, bad: true }} /> : <p role="status">Opening the question…</p>}</Dialog>;
  const draft = draftFrom(q);
  if (draft) return <OwnQuestion draft={draft} more={more} onClose={onClose} onSave={(_, d) => save(mergeDraft(q, d))} />;
  return <Wording q={q} more={more} onSave={save} onClose={onClose} />;
}

/** A question with a diagram or a special layout: its wording can be changed. */
function Wording({ q, more, onSave, onClose }: { q: Own; more: React.ReactNode; onSave: (q: Own) => void; onClose: () => void }) {
  const [prompt, setPrompt] = useState(q.prompt);
  const [model, setModel] = useState(q.model ?? '');
  const [marks, setMarks] = useState(q.marks);
  const fixed = ['label', 'table', 'order', 'match', 'categorise'].includes(q.kind);
  return (
    <Dialog title="Edit question" onClose={onClose} wide>
      <p className="ls-soft">This type has a layout of its own, which stays the same. You can change its words.</p>
      <label>Question<textarea autoFocus value={prompt} maxLength={3000} onChange={(e) => setPrompt(e.target.value)} /></label>
      {!fixed && <label>Marks<input type="number" min={1} max={60} value={marks} onChange={(e) => setMarks(Number(e.target.value))} /></label>}
      {q.model !== undefined && <label>Model answer<textarea value={model} maxLength={4000} onChange={(e) => setModel(e.target.value)} /></label>}
      {more}
      <p className="hw-chips ls-sticky"><button type="button" className="action primary" disabled={!prompt.trim() || !(marks >= 1 && marks <= 60)} onClick={() => onSave({ ...q, prompt: prompt.trim(), marks: Math.round(marks), ...(q.model !== undefined ? { model: model.trim() } : {}) })}>Save question</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}

export function NewMyQuestion({ bank, unit = '', onSaved, onClose }: { bank: Bank; unit?: string; onSaved: (b: Brief) => void; onClose: () => void }) {
  const { client } = useLearning();
  const [error, setError] = useState('');
  const [place, setPlace] = useState<Place>({ unit: unit || bank.units[0]?.id || '', topic: '', spec: '' });
  return <OwnQuestion onClose={onClose} more={<><PlacePicker bank={bank} at={place} set={setPlace} /><Note note={error ? { text: error, bad: true } : undefined} /></>}
    onSave={(q) => { lessons<Brief>(client, 'save_my_question', { q: { ...q, ...place }, topic: place.topic || undefined }).then((b) => onSaved({ ...b, mine: true }), (e) => setError(message(e))); }} />;
}

function PlacePicker({ bank, at, set }: { bank: Bank; at: Place; set: (p: Place) => void }) {
  return (
    <div className="hw-row">
      <label>Unit or paper<select value={at.unit} onChange={(e) => set({ unit: e.target.value, topic: '', spec: '' })}><option value="">Not set</option>{bank.units.map((u) => <option key={u.id} value={u.id}>{unitName(bank, u.id)}</option>)}</select></label>
      <label>Topic<select value={at.topic} onChange={(e) => set({ ...at, topic: e.target.value, spec: '' })}><option value="">Not set</option>{bank.topics.filter((t) => t.unit === at.unit).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
      <label>Specification point<select value={at.spec} disabled={!at.topic} onChange={(e) => set({ ...at, spec: e.target.value })}><option value="">Not set</option>{bank.specs.filter((s) => s.unit === at.unit && s.topic === at.topic).map((s) => <option key={s.code} value={s.code}>{s.code} {s.title}</option>)}</select></label>
    </div>
  );
}
