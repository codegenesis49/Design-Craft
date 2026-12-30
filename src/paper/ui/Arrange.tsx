// Every question on the paper, to preview, move and remove. They move by
// dragging the handle, with a mouse or a finger, or with the buttons.
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Eye, GripVertical, Lock, LockOpen, Plus, Trash2 } from 'lucide-react';
import type { Bank } from '../../lessons/api';
import { describe } from '../../lessons/Tasks';
import { Dialog } from '../../lessons/ui';
import { line, nextLetter, part, partName, type Line, type Part, type Sheet } from '../sheet';
import { count } from '../words';
import { Against, nameOf } from './Sections';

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

/** Straight to any place, for a long paper or a small screen. */
function MoveTo({ sheet, l, labels, onMove, onClose }: { sheet: Sheet; l: Line; labels: Map<string, string>; onMove: (to: string, at?: number) => void; onClose: () => void }) {
  const home = sheet.parts.find((p) => p.lines.includes(l))!, [to, setTo] = useState(home.key), [at, setAt] = useState('end');
  const into = sheet.parts.find((p) => p.key === to)!, n = labels.get(l.key) ?? '';
  return (
    <Dialog title={`Move question ${n}`} onClose={onClose}>
      {sheet.parts.length > 1 && <label>Section<select value={to} onChange={(e) => { setTo(e.target.value); setAt('end'); }}>{sheet.parts.map((p, i) => <option key={p.key} value={p.key} disabled={p !== home && p.lines.length >= FULL}>{nameOf(p, i)}</option>)}</select></label>}
      <label>Place<select value={at} onChange={(e) => setAt(e.target.value)}>{into.lines.map((x, i) => (x === l ? null : <option key={x.key} value={i}>Before question {labels.get(x.key)}</option>))}<option value="end">At the end of this section</option></select></label>
      <p className="hw-chips"><button type="button" className="action primary" onClick={() => { onMove(to, at === 'end' ? undefined : +at); onClose(); }}>Move it</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}

export function Arrange({ sheet, change, bank, labels, picked, onPick, onLook }: { sheet: Sheet; change: Change; bank?: Bank; labels: Map<string, string>; picked?: string; onPick: (key: string) => void; onLook: (key: string) => void }) {
  const marksOf = (t: Line['task']) => describe(t, sheet.briefs, bank).marks;
  const [held, setHeld] = useState(''), [over, setOver] = useState<{ part: string; at?: number }>(), [moving, setMoving] = useState('');
  const box = useRef<HTMLDivElement>(null), finger = useRef({ x: 0, y: 0, from: 0 });
  /** The place under the pointer: above or below the middle of a question, or the end of a section. */
  const find = () => {
    const el = document.elementFromPoint(finger.current.x, finger.current.y), row = el?.closest<HTMLElement>('[data-line]'), sec = el?.closest<HTMLElement>('[data-part]');
    if (!sec || !box.current?.contains(sec)) return undefined;
    if (!row) return { part: sec.dataset.part! };
    const r = row.getBoundingClientRect();
    return { part: sec.dataset.part!, at: Number(row.dataset.line) + (finger.current.y > r.top + r.height / 2 ? 1 : 0) };
  };
  // Near the top or bottom the list scrolls, so a question can go anywhere.
  useEffect(() => {
    if (!held) return;
    const t = window.setInterval(() => {
      const b = box.current?.getBoundingClientRect(), y = finger.current.y;
      if (!b) return;
      const by = y < b.top + 60 && y < finger.current.from - 8 ? -12 : y > b.bottom - 60 && y > finger.current.from + 8 ? 12 : 0;
      if (by) { box.current!.scrollTop += by; setOver(find()); }
    }, 16);
    return () => window.clearInterval(t);
  }, [held]);
  const grip = (key: string) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); finger.current = { x: e.clientX, y: e.clientY, from: e.clientY }; setHeld(key); },
    onPointerMove: (e: PointerEvent<HTMLElement>) => { if (held !== key) return; finger.current = { ...finger.current, x: e.clientX, y: e.clientY }; setOver(find()); },
    onPointerUp: () => { if (held !== key) return; const to = find(); if (to) change((s) => place(s, key, to.part, to.at)); setHeld(''); setOver(undefined); },
    onPointerCancel: () => { setHeld(''); setOver(undefined); },
  });
  const shiftPart = (i: number, by: number) => change((s) => { const parts = [...s.parts], [p] = parts.splice(i, 1); parts.splice(i + by, 0, p); return { ...s, parts }; });
  return (
    <div className={'pb-order' + (held ? ' moving' : '')} ref={box}>
      {sheet.parts.map((p, pi) => {
        const named = partName(p) || `Section ${pi + 1}`;
        return (
          <section key={p.key} aria-label={named} data-part={p.key} className={over?.part === p.key && over.at === undefined ? 'over' : ''}>
            {(sheet.parts.length > 1 || p.title || p.letter || p.intro || p.target) && <header>
              <label>Letter<select value={p.letter ?? ''} onChange={(e) => change((s) => setPart(s, p.key, (x) => ({ ...x, letter: e.target.value || undefined })))}><option value="">None</option>{'ABCDEFGH'.split('').map((l) => <option key={l}>{l}</option>)}</select></label>
              <label className="grow">Section title<input value={p.title} maxLength={120} placeholder="Optional" onChange={(e) => change((s) => setPart(s, p.key, (x) => ({ ...x, title: e.target.value })), 'title' + p.key)} /></label>
              <span className="ls-rowtools">
                <button type="button" className="icon-btn" aria-label={`Move ${named} up`} disabled={!pi} onClick={() => shiftPart(pi, -1)}><ArrowUp size={17} /></button>
                <button type="button" className="icon-btn" aria-label={`Move ${named} down`} disabled={pi === sheet.parts.length - 1} onClick={() => shiftPart(pi, 1)}><ArrowDown size={17} /></button>
                <button type="button" className="icon-btn" aria-label={`Remove ${named}`} title={p.lines.length ? 'Its questions move to the section beside it' : 'Remove'} disabled={sheet.parts.length < 2} onClick={() => change((s) => { const to = s.parts[pi ? pi - 1 : 1], gone = s.parts[pi]; if (to.lines.length + gone.lines.length > FULL) return s; return { ...s, parts: s.parts.filter((x) => x !== gone).map((x) => (x === to ? { ...x, lines: pi ? [...x.lines, ...gone.lines] : [...gone.lines, ...x.lines] } : x)) }; })}><Trash2 size={17} /></button>
              </span>
              <label className="wide">Instructions for this section<input value={p.intro} maxLength={600} placeholder="Optional" onChange={(e) => change((s) => setPart(s, p.key, (x) => ({ ...x, intro: e.target.value })), 'intro' + p.key)} /></label>
              <Against p={p} marksOf={marksOf} />
            </header>}
            <ol>{p.lines.map((l, i) => {
              const d = describe(l.task, sheet.briefs, bank), n = labels.get(l.key) ?? '';
              return (
                <li key={l.key} data-line={i} className={[held === l.key && 'held', over?.part === p.key && over.at === i && 'over', over?.part === p.key && over.at === i + 1 && i === p.lines.length - 1 && 'under', picked === l.key && 'on'].filter(Boolean).join(' ')}>
                  <span className="pb-grip" title="Drag to move" aria-hidden="true" {...grip(l.key)}><GripVertical size={18} /></span>
                  <button type="button" className="pb-line" aria-pressed={picked === l.key} onClick={() => onPick(l.key)}><b>{n}</b><span><span>{d.title}</span><small>{[d.note, count(d.marks, 'mark')].filter(Boolean).join(' · ')}</small></span></button>
                  <span className="ls-rowtools">
                    <button type="button" className="icon-btn" aria-label={`Preview question ${n}`} title="Preview" onClick={() => onLook(l.key)}><Eye size={17} /></button>
                    <button type="button" className="icon-btn" aria-pressed={!!l.lock} aria-label={`${l.lock ? 'Unlock' : 'Lock'} question ${n}`} title="A locked question stays when the paper is generated again" onClick={() => change((s) => setLine(s, l.key, (x) => ({ ...x, lock: !x.lock || undefined })))}>{l.lock ? <Lock size={16} /> : <LockOpen size={16} />}</button>
                    <button type="button" className="icon-btn" aria-label={`Move question ${n} up`} disabled={!pi && !i} onClick={() => change((s) => shift(s, l.key, -1))}><ArrowUp size={17} /></button>
                    <button type="button" className="icon-btn" aria-label={`Move question ${n} down`} disabled={pi === sheet.parts.length - 1 && i === p.lines.length - 1} onClick={() => change((s) => shift(s, l.key, 1))}><ArrowDown size={17} /></button>
                    <button type="button" className="icon-btn" aria-label={`Move question ${n} to another place`} title="Move to…" disabled={sheet.parts.length === 1 && p.lines.length === 1} onClick={() => setMoving(l.key)}><ArrowUpDown size={17} /></button>
                    <button type="button" className="icon-btn" aria-label={`Remove question ${n}`} onClick={() => change((s) => without(s, l.key))}><Trash2 size={17} /></button>
                  </span>
                </li>
              );
            })}{!p.lines.length && <li className="none">No questions here yet. Add them from the question bank, or move them from another section.</li>}</ol>
          </section>
        );
      })}
      <p><button type="button" className="hw-btn" disabled={sheet.parts.length >= 8} onClick={() => change((s) => { const letter = nextLetter(s.parts); return s.parts.length === 1 && !s.parts[0].letter && !s.parts[0].title ? { ...s, parts: [{ ...s.parts[0], letter: 'A' }, part({ letter: 'B' })] } : { ...s, parts: [...s.parts, part({ letter })] }; })}><Plus size={16} /> Add a section</button></p>
      {sheet.parts.map((p) => p.lines.map((l) => l.key === moving && <MoveTo key={l.key} sheet={sheet} l={l} labels={labels} onMove={(to, at) => change((s) => place(s, l.key, to, at))} onClose={() => setMoving('')} />))}
    </div>
  );
}
