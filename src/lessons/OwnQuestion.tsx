// Writing a question: only the boxes this type needs, then a preview of what
// pupils will see. It becomes the same kind of question as the bank's, so the
// same marking rules apply.
import { useMemo, useState, type ReactNode } from 'react';
import { ImagePlus, Plus, Trash2 } from 'lucide-react';
import { useLearning } from '../learning/session';
import { draftProblem, draftToQuestion, emptyDraft, OWN_TYPES, type Draft, type OwnQuestion as Own, type OwnType } from './model';
import { message, upload } from './api';
import { TaskView } from './TaskView';
import { Dialog, Picture } from './ui';

const FIXED: OwnType[] = ['choice', 'truefalse', 'multi', 'short', 'gaps', 'match', 'categorise', 'table', 'diagram', 'written'];
export async function uploadPicture(client: Parameters<typeof upload>[0], uid: string, file: File) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Choose a PNG, JPEG or WebP picture.');
  if (file.size > 8 * 1024 * 1024) throw new Error('Choose a picture under 8 MB.');
  const path = `${uid}/pictures/${crypto.randomUUID()}.${file.type.split('/')[1]}`;
  await upload(client, path, file);
  return path;
}

export function OwnQuestion({ draft: first, more, onSave, onClose }: { draft?: Draft; more?: ReactNode; onSave: (q: Own, d: Draft) => void; onClose: () => void }) {
  const { client, user } = useLearning();
  const [d, setDraft] = useState<Draft>(() => first ?? emptyDraft());
  const [preview, setPreview] = useState(false);
  const [tried, setTried] = useState(false);
  const [note, setNote] = useState('');
  const set = (patch: Partial<Draft>) => setDraft((x) => ({ ...x, ...patch }));
  const problem = draftProblem(d);
  const question = useMemo(() => (problem ? null : draftToQuestion(d)), [d, problem]);
  const [answer, setAnswer] = useState<any>();
  const auto = ['gaps', 'table', 'match', 'multi', 'diagram'].includes(d.type);

  async function picture(file?: File) {
    if (!file || !user) return;
    setNote('Uploading…');
    try {
      const path = await uploadPicture(client, user.id, file);
      set({ image: { src: 'lesson:' + path, alt: d.image?.alt || 'Diagram for this question' } });
      setNote('');
    } catch (e) {
      setNote(message(e));
    }
  }
  const options = (many: boolean) => (
    <fieldset className="ls-fields"><legend>Answers. Tick {many ? 'every correct one' : 'the correct one'}</legend>
      {d.options.map((o, i) => (
        <div key={i} className="ls-optrow">
          <input type={many ? 'checkbox' : 'radio'} name="right" aria-label={`Answer ${i + 1} is correct`} checked={d.right.includes(i)} onChange={() => set({ right: many ? (d.right.includes(i) ? d.right.filter((x) => x !== i) : [...d.right, i]) : [i] })} />
          <input value={o} maxLength={300} aria-label={`Answer ${i + 1}`} placeholder={`Answer ${i + 1}`} onChange={(e) => set({ options: d.options.map((x, n) => (n === i ? e.target.value : x)) })} />
          {d.options.length > 2 && <button type="button" className="icon-btn" aria-label={`Remove answer ${i + 1}`} onClick={() => set({ options: d.options.filter((_, n) => n !== i), right: d.right.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)) })}><Trash2 size={16} /></button>}
        </div>
      ))}
      {d.options.length < 8 && <button type="button" className="hw-quiet" onClick={() => set({ options: [...d.options, ''] })}><Plus size={14} /> Add an answer</button>}
    </fieldset>
  );
  const bankWords = (
    <>
      <label className="ls-tick"><input type="checkbox" checked={!d.typed} onChange={(e) => set({ typed: !e.target.checked })} /> Give pupils a word bank</label>
      {!d.typed && <label>Extra words that are not used (one per line)<textarea value={d.extra} onChange={(e) => set({ extra: e.target.value })} /></label>}
    </>
  );
  return (
    <Dialog title={first ? 'Edit question' : 'Write a question'} onClose={onClose} wide>
      <div className="hw-row">
        <label>Type<select value={d.type} onChange={(e) => { set({ type: e.target.value as OwnType }); setAnswer(undefined); }}>{FIXED.map((t) => <option key={t} value={t}>{OWN_TYPES[t]}</option>)}</select></label>
        {!auto && <label>Marks<input type="number" min={1} max={60} value={d.marks} onChange={(e) => set({ marks: Number(e.target.value) })} /></label>}
      </div>
      <label>{d.type === 'gaps' ? 'Instruction' : 'Question'}<textarea autoFocus value={d.prompt} maxLength={3000} onChange={(e) => set({ prompt: e.target.value })} placeholder={d.type === 'gaps' ? 'Complete the sentences about RAM.' : 'What is the purpose of the operating system?'} /></label>
      {(d.type === 'choice' || d.type === 'multi') && options(d.type === 'multi')}
      {d.type === 'truefalse' && <fieldset className="ls-fields"><legend>The statement is</legend>{['True', 'False'].map((t, i) => <label key={t} className="ls-tick"><input type="radio" name="tf" checked={(d.right[0] === 1 ? 1 : 0) === i} onChange={() => set({ right: [i] })} /> {t}</label>)}</fieldset>}
      {d.type === 'short' && (
        <><label>Accepted answers<textarea value={d.accept} onChange={(e) => set({ accept: e.target.value })} placeholder={'RAM / random access memory\nROM / read only memory'} /></label>
          <p className="ls-soft">One answer on each line. Put other wordings after a slash.</p>
          <label>How many answers should pupils give?<input type="number" min={1} max={6} value={d.count} onChange={(e) => set({ count: Number(e.target.value) })} /></label></>
      )}
      {d.type === 'gaps' && <><label>Text with the missing words in square brackets<textarea rows={4} value={d.gaps} onChange={(e) => set({ gaps: e.target.value })} placeholder="RAM is [volatile], so it loses its data when the power is off." /></label>{bankWords}</>}
      {d.type === 'table' && (
        <fieldset className="ls-fields"><legend>Table. Start a cell with = to make it a gap</legend>
          <div className="hw-scroll"><table className="ls-edit-table"><thead><tr>{d.columns.map((c, i) => <th key={i}><input aria-label={`Column ${i + 1} heading`} placeholder={`Heading ${i + 1}`} value={c} onChange={(e) => set({ columns: d.columns.map((x, n) => (n === i ? e.target.value : x)) })} /></th>)}</tr></thead>
            <tbody>{d.rows.map((r, y) => <tr key={y}>{r.map((c, x) => <td key={x}><input aria-label={`Row ${y + 1}, column ${x + 1}`} value={c} onChange={(e) => set({ rows: d.rows.map((q, n) => (n === y ? q.map((v, m) => (m === x ? e.target.value : v)) : q)) })} /></td>)}</tr>)}</tbody></table></div>
          <p className="hw-chips"><button type="button" className="hw-btn" disabled={d.rows.length >= 12} onClick={() => set({ rows: [...d.rows, d.columns.map(() => '')] })}><Plus size={14} /> Row</button>
            <button type="button" className="hw-btn" disabled={d.columns.length >= 5} onClick={() => set({ columns: [...d.columns, ''], rows: d.rows.map((r) => [...r, '']) })}><Plus size={14} /> Column</button>
            <button type="button" className="hw-btn" disabled={d.rows.length < 2} onClick={() => set({ rows: d.rows.slice(0, -1) })}>Remove last row</button>
            <button type="button" className="hw-btn" disabled={d.columns.length < 3} onClick={() => set({ columns: d.columns.slice(0, -1), rows: d.rows.map((r) => r.slice(0, -1)) })}>Remove last column</button></p>
          {bankWords}
        </fieldset>
      )}
      {d.type === 'match' && (
        <fieldset className="ls-fields"><legend>Pairs that belong together</legend>
          {d.pairs.map((p, i) => <div className="ls-optrow" key={i}><input aria-label={`Pair ${i + 1}, first part`} placeholder="Term" value={p[0]} onChange={(e) => set({ pairs: d.pairs.map((x, n) => (n === i ? [e.target.value, x[1]] : x)) })} /><input aria-label={`Pair ${i + 1}, second part`} placeholder="Meaning" value={p[1]} onChange={(e) => set({ pairs: d.pairs.map((x, n) => (n === i ? [x[0], e.target.value] : x)) })} />
            {d.pairs.length > 2 && <button type="button" className="icon-btn" aria-label={`Remove pair ${i + 1}`} onClick={() => set({ pairs: d.pairs.filter((_, n) => n !== i) })}><Trash2 size={16} /></button>}</div>)}
          {d.pairs.length < 8 && <button type="button" className="hw-quiet" onClick={() => set({ pairs: [...d.pairs, ['', '']] })}><Plus size={14} /> Add a pair</button>}
        </fieldset>
      )}
      {d.type === 'categorise' && (
        <fieldset className="ls-fields"><legend>Groups</legend>
          <div className="hw-row">{d.categories.map((c, i) => <label key={i}>Group {i + 1}<input value={c} onChange={(e) => set({ categories: d.categories.map((x, n) => (n === i ? e.target.value : x)) })} /></label>)}</div>
          {d.categories.length < 4 && <button type="button" className="hw-quiet" onClick={() => set({ categories: [...d.categories, ''] })}><Plus size={14} /> Add a group</button>}
          {d.cards.map((c, i) => <div className="ls-optrow" key={i}><input aria-label={`Card ${i + 1}`} placeholder={`Card ${i + 1}`} value={c.text} onChange={(e) => set({ cards: d.cards.map((x, n) => (n === i ? { ...x, text: e.target.value } : x)) })} />
            <select aria-label={`Group for card ${i + 1}`} value={c.category} onChange={(e) => set({ cards: d.cards.map((x, n) => (n === i ? { ...x, category: Number(e.target.value) } : x)) })}>{d.categories.map((g, n) => <option key={n} value={n}>{g || `Group ${n + 1}`}</option>)}</select>
            {d.cards.length > 2 && <button type="button" className="icon-btn" aria-label={`Remove card ${i + 1}`} onClick={() => set({ cards: d.cards.filter((_, n) => n !== i) })}><Trash2 size={16} /></button>}</div>)}
          {d.cards.length < 12 && <button type="button" className="hw-quiet" onClick={() => set({ cards: [...d.cards, { text: '', category: 0 }] })}><Plus size={14} /> Add a card</button>}
        </fieldset>
      )}
      {d.type === 'diagram' && <><label>The answer for each numbered label, in order (one per line)<textarea value={d.labels} onChange={(e) => set({ labels: e.target.value })} placeholder={'Control unit\nALU\nRegisters'} /></label><p className="ls-soft">Number the labels 1, 2, 3 on your picture.</p>{bankWords}</>}
      {d.type === 'written' && (
        <><label>Model answer<textarea value={d.model} maxLength={4000} onChange={(e) => set({ model: e.target.value })} /></label>
          <label>Mark points (one per line, optional)<textarea value={d.points} onChange={(e) => set({ points: e.target.value })} /></label></>
      )}
      <div className="hw-chips">
        <label className="hw-btn ls-upload"><ImagePlus size={16} /> {d.image ? 'Change picture' : 'Add a picture'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { void picture(e.target.files?.[0]); e.target.value = ''; }} /></label>
        {d.image && <button type="button" className="hw-quiet" onClick={() => set({ image: undefined })}>Remove picture</button>}
        {note && <span role="status">{note}</span>}
      </div>
      {d.image && <><Picture className="ls-thumb" src={d.image.src} alt={d.image.alt} /><label>Describe the picture for pupils who cannot see it<input value={d.image.alt} onChange={(e) => set({ image: { ...d.image!, alt: e.target.value } })} /></label></>}
      {d.type !== 'written' && <label>Explanation shown after the answer (optional)<textarea value={d.why} maxLength={2000} onChange={(e) => set({ why: e.target.value })} /></label>}
      {more}
      {tried && problem && <p className="hw-alert" role="alert">{problem}</p>}
      {preview && question && <section className="panel" aria-label="Preview"><p className="ls-soft">Preview. This is what pupils see.</p><TaskView task={{ id: 'preview', kind: 'question', body: { ...question, id: 'own-preview' }, marks: question.marks }} response={answer} onChange={setAnswer} /></section>}
      <p className="hw-chips ls-sticky">
        <button type="button" className="action primary" onClick={() => { setTried(true); if (question) onSave(question, d); }}>{first ? 'Save question' : 'Add question'}</button>
        <button type="button" className="hw-btn" aria-pressed={preview} onClick={() => { setTried(true); setPreview(!preview && !problem); }}>Preview</button>
        <button type="button" className="hw-btn" onClick={onClose}>Cancel</button>
      </p>
    </Dialog>
  );
}
