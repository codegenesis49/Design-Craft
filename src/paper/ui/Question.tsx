// One question on the paper: what it is, how it prints, and everything that
// can be done with it. The bank's own copy is never changed.
import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Lock, LockOpen, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { Bank, Brief } from '../../lessons/api';
import { facts } from '../../lessons/BankBrowser';
import { describe, Preview } from '../../lessons/Tasks';
import { similar, type Known } from '../generate';
import type { PrintTask, SpaceKind } from '../source';
import { linesOf, partName, refOf, type Line, type Sheet } from '../sheet';
import { FULL, place, repeat, setLine, shift, without, type Change } from './Arrange';

const SPACES: [SpaceKind, string][] = [['auto', 'Chosen for the question'], ['lines', 'Writing lines'], ['box', 'Empty box'], ['working', 'Working-out box'], ['code', 'Box for code'], ['grid', 'Squared grid'], ['drawing', 'Drawing area'], ['none', 'No answer space']];
export function QuestionPanel({ l, sheet, change, bank, pool, label, first, onSwap, onAdd, onEdit }: {
  l: Line; sheet: Sheet; change: Change; bank: Bank; pool: Known[]; label: string; /** Nothing comes before it, so it cannot be a part of another question. */ first: boolean;
  onSwap: (l: Line, q: Brief) => void; onAdd: (after: Line, q: Brief) => void; onEdit: (l: Line) => void;
}) {
  const [look, setLook] = useState(false), [near, setNear] = useState(false);
  const d = describe(l.task, sheet.briefs, bank), id = refOf(l.task), q: Known | undefined = id ? pool.find((x) => x.id === id) ?? sheet.briefs[id] : undefined, print = l.print ?? {};
  const others = useMemo(() => (near && q ? similar(q, pool, linesOf(sheet).flatMap((x) => { const i = refOf(x.task), y = i && pool.find((z) => z.id === i); return y ? [y] : []; })).slice(0, 8) : []), [near, q, pool, sheet]);
  const put = (p: Partial<PrintTask>) => change((s) => setLine(s, l.key, (x) => { const next = Object.fromEntries(Object.entries({ ...x.print, ...p }).filter(([, v]) => v !== undefined && v !== '' && v !== false)); return { ...x, print: Object.keys(next).length ? next : undefined }; }), 'print' + l.key + Object.keys(p)[0]);
  const at = sheet.parts.findIndex((p) => p.lines.includes(l)), i = sheet.parts[at]?.lines.indexOf(l) ?? 0, space = print.space ?? 'auto';
  const lines = space === 'auto' || space === 'lines' || space === 'code', tall = space !== 'none' && !lines;
  return (
    <section className="pb-q" aria-label={`Question ${label}`}>
      <h3>Question {label}</h3>
      <p className="pb-ask">{d.title}</p><p className="ls-soft">{q ? facts(q) : `${d.note}, ${d.marks} marks`}</p>
      <div className="pb-acts">
        {!q?.paper && <button type="button" className="hw-btn" onClick={() => setLook(true)}>Question and mark scheme</button>}
        <button type="button" className="hw-btn" disabled={!at && !i} onClick={() => change((s) => shift(s, l.key, -1))}><ArrowUp size={16} /> Up</button>
        <button type="button" className="hw-btn" disabled={at === sheet.parts.length - 1 && i === sheet.parts[at].lines.length - 1} onClick={() => change((s) => shift(s, l.key, 1))}><ArrowDown size={16} /> Down</button>
        <button type="button" className="hw-btn" aria-pressed={!!l.lock} title="A locked question stays when the paper is generated again" onClick={() => change((s) => setLine(s, l.key, (x) => ({ ...x, lock: !x.lock || undefined })))}>{l.lock ? <Lock size={16} /> : <LockOpen size={16} />} {l.lock ? 'Locked' : 'Lock'}</button>
        <button type="button" className="hw-btn" disabled={sheet.parts[at]?.lines.length >= FULL} onClick={() => change((s) => repeat(s, l.key))}><Copy size={16} /> Duplicate</button>
        {!q?.paper && l.task.kind !== 'craft' && l.task.kind !== 'activity' && l.task.kind !== 'sql' && l.task.kind !== 'file' && <button type="button" className="hw-btn" title={l.task.kind === 'bank' ? 'Makes your own copy. The question bank does not change.' : undefined} onClick={() => onEdit(l)}><Pencil size={16} /> {l.task.kind === 'bank' ? 'Edit my own copy' : 'Edit'}</button>}
        {q && <button type="button" className="hw-btn" aria-expanded={near} onClick={() => setNear(!near)}><RefreshCw size={16} /> Replace or add similar</button>}
        <button type="button" className="hw-btn" onClick={() => change((s) => without(s, l.key))}><Trash2 size={16} /> Remove</button>
      </div>
      {near && <ul className="pb-near">{others.map((x) => <li key={x.id}><span>{x.prompt}</span><small>{facts(x)}</small><span className="hw-chips"><button type="button" className="hw-btn" onClick={() => { onSwap(l, x); setNear(false); }}><RefreshCw size={15} /> Use this instead</button><button type="button" className="hw-btn" onClick={() => onAdd(l, x)}><Plus size={15} /> Add as well</button></span></li>)}{!others.length && <li>The bank has no other question on this topic.</li>}</ul>}
      {sheet.parts.length > 1 && <label>Section<select value={sheet.parts[at]?.key} onChange={(e) => change((s) => place(s, l.key, e.target.value))}>{sheet.parts.map((p, n) => <option key={p.key} value={p.key} disabled={p.lines.length >= FULL && n !== at}>{partName(p) || `Section ${n + 1}`}</option>)}</select></label>}
      <h3>On paper</h3>
      <label>Answer space<select value={space} onChange={(e) => put({ space: e.target.value === 'auto' ? undefined : (e.target.value as SpaceKind), lines: undefined, mm: undefined })}>{SPACES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      {lines && <div className="pb-two"><label>Number of lines<input type="number" min={1} max={60} value={print.lines ?? ''} placeholder="Automatic" onChange={(e) => put({ lines: e.target.value ? Math.max(1, Math.min(60, Math.round(+e.target.value))) : undefined })} /></label>
        <label>Extra lines<input type="number" min={0} max={40} value={print.extra ?? ''} placeholder="0" onChange={(e) => put({ extra: +e.target.value ? Math.max(0, Math.min(40, Math.round(+e.target.value))) : undefined })} /></label></div>}
      {tall && <label>Height in millimetres<input type="number" min={10} max={230} value={print.mm ?? ''} placeholder="Automatic" onChange={(e) => put({ mm: e.target.value ? Math.max(10, Math.min(230, Math.round(+e.target.value))) : undefined })} /></label>}
      <label>Your instructions above the question<textarea rows={2} maxLength={500} value={print.note ?? ''} placeholder="Optional" onChange={(e) => put({ note: e.target.value })} /></label>
      <label>Numbering<select value={print.join === undefined ? '' : String(print.join)} disabled={first} onChange={(e) => put({ join: e.target.value === '' ? undefined : (Number(e.target.value) as 0 | 1 | 2) })}><option value="">Automatic</option><option value="0">A question of its own</option><option value="1">Part of the question before: (a), (b)</option><option value="2">Part of the part before: (i), (ii)</option></select></label>
      <label className="ls-tick"><input type="checkbox" checked={!!print.page} onChange={(e) => put({ page: e.target.checked })} /> Start on a new page</label>
      {look && <Preview task={l.task} bank={bank} onClose={() => setLook(false)} />}
    </section>
  );
}
