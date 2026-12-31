// What each section should hold, how the questions compare with that, and
// clearing the paper to start again.
import { useState } from 'react';
import { Check, Eraser, Eye, Plus, Target as Aim, X } from 'lucide-react';
import type { Task } from '../../lessons/model';
import { Dialog } from '../../lessons/ui';
import { cleanTarget, countOf, nextLetter, part, partName, SHAPES, type Part, type Sheet, type Target } from '../sheet';
import { count } from '../words';
import { FULL } from './Arrange';

export const nameOf = (p: Part, i: number) => (p.letter ? `Section ${p.letter}` : partName(p) || `Section ${i + 1}`);
/** "5 marks over", "3 marks to add", or nothing when the section matches or has no target. */
export function gapOf(over: Target): string {
  const say = (n: number | undefined, one: string) => (n ? `${count(Math.abs(n), one)} ${n > 0 ? 'over' : 'to add'}` : '');
  return [say(over.marks, 'mark'), say(over.questions, 'question')].filter(Boolean).join(', ');
}
export function Against({ p, marksOf }: { p: Part; marksOf: (t: Task) => number }) {
  const c = countOf(p, marksOf), t = p.target, gap = gapOf(c.over);
  return <span className="pb-against"><span><b>{c.marks}</b>{t?.marks ? ` of ${t.marks}` : ''} {(t?.marks ?? c.marks) === 1 ? 'mark' : 'marks'}, <b>{c.questions}</b>{t?.questions ? ` of ${t.questions}` : ''} {(t?.questions ?? c.questions) === 1 ? 'question' : 'questions'}</span>
    {t && (gap ? <em className={(c.over.marks ?? 0) > 0 || (c.over.questions ?? 0) > 0 ? 'over' : ''}>{gap}</em> : <em className="met"><Check size={14} aria-hidden="true" /> Matches</em>)}</span>;
}

/** Always in view: the sections against their targets, and what can be done with the whole paper. */
export function SectionBar({ sheet, marksOf, empty, onSet, onPreview, onClear }: { sheet: Sheet; marksOf: (t: Task) => number; empty: boolean; onSet: () => void; onPreview: () => void; onClear: () => void }) {
  const show = sheet.parts.length > 1 || sheet.parts.some((p) => p.target), able = sheet.parts.length > 1 || !empty || show;
  return (
    <div className="pb-secs">
      {show && <ul aria-label="Marks in each section">{sheet.parts.map((p, i) => <li key={p.key}><b>{nameOf(p, i)}</b><Against p={p} marksOf={marksOf} /></li>)}</ul>}
      <span className="pb-does">
        <button type="button" className="hw-btn" onClick={onSet}><Aim size={16} /> {show ? 'Section marks' : 'Set section marks'}</button>
        <button type="button" className="hw-btn" disabled={empty} onClick={onPreview}><Eye size={16} /> Preview</button>
        <button type="button" className="hw-btn" disabled={!able} onClick={onClear}><Eraser size={16} /> Clear</button>
      </span>
    </div>
  );
}

type Row = { key: string; letter: string; title: string; marks: string; questions: string; had: number };
const num = (v: string) => { const n = Math.round(Number(v)); return n > 0 ? n : undefined; };
/** Sets the sections and what each should hold. The questions stay where they are. */
export function SectionMarks({ sheet, unit, marksOf, onSave, onClose }: { sheet: Sheet; unit?: string; marksOf: (t: Task) => number; onSave: (parts: Part[], minutes?: number) => void; onClose: () => void }) {
  const [rows, setRows] = useState<Row[]>(() => {
    const now = sheet.parts.map((p): Row => ({ key: p.key, letter: p.letter ?? '', title: p.title, marks: String(p.target?.marks ?? ''), questions: String(p.target?.questions ?? ''), had: p.lines.length }));
    // One plain list becomes Section A, with a Section B to go with it.
    return now.length === 1 && !now[0].letter && !now[0].title ? [{ ...now[0], letter: 'A' }, { key: part().key, letter: 'B', title: '', marks: '', questions: '', had: 0 }] : now;
  });
  const [minutes, setMinutes] = useState<number>();
  const put = (key: string, p: Partial<Row>) => setRows((l) => l.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const shapes = SHAPES.filter((s) => !unit || s.unit === unit), sum = rows.reduce((n, r) => n + (num(r.marks) ?? 0), 0);
  const use = (s: (typeof SHAPES)[number]) => { setMinutes(s.minutes); setRows((l) => [
    ...s.parts.map((p, i): Row => ({ ...(l.find((r) => r.letter === p.letter) ?? (l[i] && !l[i].letter ? l[i] : { key: part().key, title: '', had: 0 })), letter: p.letter, marks: String(p.marks), questions: '' })),
    ...l.filter((r, i) => r.had && !s.parts.some((p, n) => p.letter === r.letter || (n === i && !r.letter))).map((r) => ({ ...r, marks: '', questions: '' })),
  ]); };
  const save = () => {
    const parts = rows.map((r): Part => ({ ...(sheet.parts.find((p) => p.key === r.key) ?? part({ key: r.key })), letter: r.letter || undefined, target: cleanTarget({ marks: num(r.marks), questions: num(r.questions) }) }));
    // A second section nobody asked for is not added.
    const plain = parts.length === 2 && sheet.parts.length === 1 && !parts[1].target && !parts[1].lines.length;
    onSave(plain ? [{ ...parts[0], letter: parts[0].target ? parts[0].letter : sheet.parts[0].letter }] : parts, minutes);
  };
  return (
    <Dialog title="Section marks" onClose={onClose}>
      <p>Say how many marks or questions each section should have. The builder then shows how your paper compares. No questions are added or removed.</p>
      {shapes.length > 0 && <p className="hw-chips">{shapes.map((s) => <button key={s.name} type="button" className="hw-btn" onClick={() => use(s)}>{s.name}: {s.parts.map((p) => `${p.letter} ${p.marks}`).join(', ')}</button>)}</p>}
      <form className="pb-targets" onSubmit={(e) => { e.preventDefault(); save(); }}>
        {rows.map((r, i) => {
          const p = sheet.parts.find((x) => x.key === r.key), name = r.letter ? `Section ${r.letter}` : r.title || `Section ${i + 1}`;
          return (
            <fieldset key={r.key}><legend>{name}</legend>
              <label>Marks<input type="number" inputMode="numeric" min={1} max={200} value={r.marks} placeholder="Any" aria-label={`${name} marks`} onChange={(e) => put(r.key, { marks: e.target.value })} /></label>
              <label>Questions<input type="number" inputMode="numeric" min={1} max={FULL} value={r.questions} placeholder="Any" aria-label={`${name} questions`} onChange={(e) => put(r.key, { questions: e.target.value })} /></label>
              <span className="ls-soft">{p?.lines.length ? `Now ${count(countOf(p, marksOf).marks, 'mark')}, ${count(p.lines.length, 'question')}` : 'Empty now'}</span>
              {!r.had && rows.length > 1 && <button type="button" className="icon-btn" aria-label={`Remove ${name}`} onClick={() => setRows(rows.filter((x) => x !== r))}><X size={17} /></button>}
            </fieldset>
          );
        })}
        <p className="ls-row"><button type="button" className="hw-btn" disabled={rows.length >= 8} onClick={() => setRows([...rows, { key: part().key, letter: nextLetter(rows.map((r) => part({ letter: r.letter || undefined }))) ?? '', title: '', marks: '', questions: '', had: 0 }])}><Plus size={16} /> Add a section</button>{sum > 0 && <span>Total <b>{count(sum, 'mark')}</b></span>}</p>
        <p className="hw-chips"><button type="submit" className="action primary">Save</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
      </form>
    </Dialog>
  );
}

export function ClearPaper({ sheet, onClear, onNew, onClose }: { sheet: Sheet; onClear: (keep: boolean) => void; onNew: () => void; onClose: () => void }) {
  const n = sheet.parts.reduce((t, p) => t + p.lines.length, 0), shaped = sheet.parts.length > 1 || sheet.parts.some((p) => p.target);
  const [keep, setKeep] = useState(sheet.parts.some((p) => p.target));
  const list = sheet.parts.map((p, i) => nameOf(p, i) + (p.target?.marks ? ` for ${count(p.target.marks, 'mark')}` : p.target?.questions ? ` for ${count(p.target.questions, 'question')}` : '')).join(', ');
  return (
    <Dialog title="Clear this assessment?" onClose={onClose}>
      <p>{n ? `This takes ${n === 1 ? 'its question' : `all ${n} questions`} off, with the title and time, so you can start again.` : 'This removes the title, time and sections, so you can start again.'} You can undo it until you leave this page.</p>
      <p>ExamPrep papers and the question bank are not changed. Work you have already set to a class stays as it is.</p>
      {shaped && <label className="ls-tick"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Keep the empty sections: {list}</label>}
      {sheet.id && <p>The copy saved in your library is cleared too. To keep it, start a new one instead.</p>}
      <p className="hw-chips"><button type="button" className="action primary" onClick={() => onClear(shaped && keep)}><Eraser size={16} /> Clear it</button>{sheet.id && <button type="button" className="hw-btn" onClick={onNew}>Keep it and start a new one</button>}<button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}
