// The order of the paper: questions and sections, moved by dragging or with
// the buttons. Everything here is also in the question's own panel.
import { useState } from 'react';
import { ArrowDown, ArrowUp, Lock, LockOpen, Plus, Trash2 } from 'lucide-react';
import type { Bank } from '../../lessons/api';
import { describe } from '../../lessons/Tasks';
import { line, nextLetter, part, partName, type Line, type Part, type Sheet } from '../sheet';
import { count } from '../words';

export type Change = (f: (s: Sheet) => Sheet, tag?: string) => void;
export const FULL = 40; // the most one activity can hold online
export const setPart = (s: Sheet, key: string, f: (p: Part) => Part): Sheet => ({ ...s, parts: s.parts.map((p) => (p.key === key ? f(p) : p)) });
export const setLine = (s: Sheet, key: string, f: (l: Line) => Line): Sheet => ({ ...s, parts: s.parts.map((p) => ({ ...p, lines: p.lines.map((l) => (l.key === key ? f(l) : l)) })) });
/** Moves a question to a place in a section, or to its end. */
export function place(s: Sheet, key: string, to: string, at?: number): Sheet {
  const from = s.parts.find((p) => p.lines.some((l) => l.key === key)), l = from?.lines.find((x) => x.key === key), into = s.parts.find((p) => p.key === to);
  if (!from || !l || !into || (from !== into && into.lines.length >= FULL)) return s;
  const was = from.lines.indexOf(l), index = at === undefined ? into.lines.length : from === into && was < at ? at - 1 : at;
  if (from === into && index === was) return s;
  return { ...s, parts: s.parts.map((p) => { const lines = p.lines.filter((x) => x.key !== key); return p === into ? { ...p, lines: [...lines.slice(0, index), l, ...lines.slice(index)] } : { ...p, lines }; }) };
}
/** One place up or down, into the next section at the ends. */
export function shift(s: Sheet, key: string, by: 1 | -1): Sheet {
  const pi = s.parts.findIndex((p) => p.lines.some((l) => l.key === key)), i = s.parts[pi]?.lines.findIndex((l) => l.key === key);
  if (pi < 0) return s;
  if (by < 0 ? i > 0 : i < s.parts[pi].lines.length - 1) return place(s, key, s.parts[pi].key, by < 0 ? i - 1 : i + 2);
  const next = s.parts[pi + by];
  return next ? place(s, key, next.key, by < 0 ? undefined : 0) : s;
}
export const repeat = (s: Sheet, key: string): Sheet => ({ ...s, parts: s.parts.map((p) => { const i = p.lines.findIndex((l) => l.key === key); return i < 0 || p.lines.length >= FULL ? p : { ...p, lines: [...p.lines.slice(0, i + 1), line(p.lines[i].task, { print: p.lines[i].print, v: p.lines[i].v }), ...p.lines.slice(i + 1)] }; }) });
export const without = (s: Sheet, key: string): Sheet => ({ ...s, parts: s.parts.map((p) => ({ ...p, lines: p.lines.filter((l) => l.key !== key) })) });

export function Arrange({ sheet, change, bank, labels, picked, onPick }: { sheet: Sheet; change: Change; bank?: Bank; labels: Map<string, string>; picked?: string; onPick: (key: string) => void }) {
  const [held, setHeld] = useState(''), [over, setOver] = useState('');
  const drop = (to: string, at?: number) => { if (held) change((s) => place(s, held, to, at)); setHeld(''); setOver(''); };
  const shiftPart = (i: number, by: number) => change((s) => { const parts = [...s.parts], [p] = parts.splice(i, 1); parts.splice(i + by, 0, p); return { ...s, parts }; });
  return (
    <div className="pb-order">
      {sheet.parts.map((p, pi) => {
        const marks = p.lines.reduce((n, l) => n + describe(l.task, sheet.briefs, bank).marks, 0), named = partName(p) || `Section ${pi + 1}`;
        return (
          <section key={p.key} aria-label={named} className={over === p.key ? 'over' : ''} onDragOver={(e) => { if (held) { e.preventDefault(); setOver(p.key); } }} onDrop={(e) => { e.preventDefault(); drop(p.key); }}>
            {(sheet.parts.length > 1 || p.title || p.letter || p.intro) && <header>
              <label>Letter<select value={p.letter ?? ''} onChange={(e) => change((s) => setPart(s, p.key, (x) => ({ ...x, letter: e.target.value || undefined })))}><option value="">None</option>{'ABCDEFGH'.split('').map((l) => <option key={l}>{l}</option>)}</select></label>
              <label className="grow">Section title<input value={p.title} maxLength={120} placeholder="Optional" onChange={(e) => change((s) => setPart(s, p.key, (x) => ({ ...x, title: e.target.value })), 'title' + p.key)} /></label>
              <span className="ls-rowtools">
                <button type="button" className="icon-btn" aria-label={`Move ${named} up`} disabled={!pi} onClick={() => shiftPart(pi, -1)}><ArrowUp size={17} /></button>
                <button type="button" className="icon-btn" aria-label={`Move ${named} down`} disabled={pi === sheet.parts.length - 1} onClick={() => shiftPart(pi, 1)}><ArrowDown size={17} /></button>
                <button type="button" className="icon-btn" aria-label={`Remove ${named}`} title={p.lines.length ? 'Its questions move to the section beside it' : 'Remove'} disabled={sheet.parts.length < 2} onClick={() => change((s) => { const to = s.parts[pi ? pi - 1 : 1], gone = s.parts[pi]; if (to.lines.length + gone.lines.length > FULL) return s; return { ...s, parts: s.parts.filter((x) => x !== gone).map((x) => (x === to ? { ...x, lines: pi ? [...x.lines, ...gone.lines] : [...gone.lines, ...x.lines] } : x)) }; })}><Trash2 size={17} /></button>
              </span>
              <label className="wide">Instructions for this section<input value={p.intro} maxLength={600} placeholder="Optional" onChange={(e) => change((s) => setPart(s, p.key, (x) => ({ ...x, intro: e.target.value })), 'intro' + p.key)} /></label>
              <p className="ls-soft">{count(p.lines.length, 'question')}, {count(marks, 'mark')}</p>
            </header>}
            <ol>{p.lines.map((l, i) => {
              const d = describe(l.task, sheet.briefs, bank), n = labels.get(l.key) ?? '';
              return (
                <li key={l.key} draggable className={[held === l.key && 'held', over === l.key && 'over', picked === l.key && 'on'].filter(Boolean).join(' ')}
                  onDragStart={(e) => { setHeld(l.key); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', n); }} onDragEnd={() => { setHeld(''); setOver(''); }}
                  onDragOver={(e) => { if (held) { e.preventDefault(); e.stopPropagation(); setOver(l.key); } }} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); drop(p.key, i); }}>
                  <button type="button" className="pb-line" aria-pressed={picked === l.key} onClick={() => onPick(l.key)}><b>{n}</b><span><span>{d.title}</span><small>{[d.note, count(d.marks, 'mark')].filter(Boolean).join(' · ')}</small></span></button>
                  <span className="ls-rowtools">
                    <button type="button" className="icon-btn" aria-pressed={!!l.lock} aria-label={`${l.lock ? 'Unlock' : 'Lock'} question ${n}`} title="A locked question stays when the paper is generated again" onClick={() => change((s) => setLine(s, l.key, (x) => ({ ...x, lock: !x.lock || undefined })))}>{l.lock ? <Lock size={16} /> : <LockOpen size={16} />}</button>
                    <button type="button" className="icon-btn" aria-label={`Move question ${n} up`} disabled={!pi && !i} onClick={() => change((s) => shift(s, l.key, -1))}><ArrowUp size={17} /></button>
                    <button type="button" className="icon-btn" aria-label={`Move question ${n} down`} disabled={pi === sheet.parts.length - 1 && i === p.lines.length - 1} onClick={() => change((s) => shift(s, l.key, 1))}><ArrowDown size={17} /></button>
                    <button type="button" className="icon-btn" aria-label={`Remove question ${n}`} onClick={() => change((s) => without(s, l.key))}><Trash2 size={17} /></button>
                  </span>
                </li>
              );
            })}{!p.lines.length && <li className="none">Drag questions here, or add them from the question bank.</li>}</ol>
          </section>
        );
      })}
      <p><button type="button" className="hw-btn" disabled={sheet.parts.length >= 8} onClick={() => change((s) => { const letter = nextLetter(s.parts); return s.parts.length === 1 && !s.parts[0].letter && !s.parts[0].title ? { ...s, parts: [{ ...s.parts[0], letter: 'A' }, part({ letter: 'B' })] } : { ...s, parts: [...s.parts, part({ letter })] }; })}><Plus size={16} /> Add a section</button></p>
    </div>
  );
}
