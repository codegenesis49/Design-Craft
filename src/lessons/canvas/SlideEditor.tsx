// The slide on the desk: choose, move, resize, turn and type.
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type PointerEvent as Pointer, type Ref, type RefObject } from 'react';
import { align, bounds, boxOf, copyObjs, eachText, lengthOf, lookAt, objText, renumber, restack, restyle, round, snap, type AlignTo, type Box, type Canvas, type CodeObj, type Design, type MathObj, type Obj, type Para, type ShapeObj, type TableObj } from './doc';
import { RichText, type TextApi } from './RichText';
import { cellCss, place, SlideView, textBox } from './SlideView';

export type EditorApi = {
  align: (how: AlignTo) => void; stack: (to: 'front' | 'back' | 'up' | 'down') => void; group: (on: boolean) => void; remove: () => void; duplicate: () => void;
  copy: () => void; cut: () => void; paste: () => void; look: (change: Record<string, unknown>) => void; para: (change: Record<string, unknown>) => void; focus: () => void;
};
export type Editing = { id: string; cell?: { r: number; c: number } };
type Drag = { kind: 'move' | 'size' | 'turn' | 'band'; x: number; y: number; handle?: string; start: Obj[]; box: Box; moved: boolean; add?: string[]; hit?: string };

let held: Obj[] = [];
const MIME = 'application/x-itcraft-slide';
const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const canType = (o?: Obj) => o && (o.k === 'shape' || o.k === 'code' || o.k === 'math');
export const cellParas = (p: Para[]): Para[] => (p.length ? p : [{ r: [{ t: '', s: 14 }] }]);

export function SlideEditor({ canvas, design, number, sel, onSel, editing, onEditing, onChange, onPicture, api, textApi, zoom, showSteps, onCaret }: {
  canvas: Canvas; design?: Design; number?: number; sel: string[]; onSel: (ids: string[]) => void; editing?: Editing; onEditing: (e?: Editing) => void;
  /** `tag` joins small steps, such as letters typed in one box, into one undo. */
  onChange: (c: Canvas, tag?: string) => void; onPicture: (f: File) => void; api: Ref<EditorApi>; textApi: RefObject<TextApi>; zoom: number; showSteps: boolean; onCaret: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState<Obj[]>(); // while dragging
  const [lines, setLines] = useState<{ vx?: number; hy?: number }>({});
  const [band, setBand] = useState<Box>();
  const drag = useRef<Drag>();
  const view = useMemo(() => (live ? { ...canvas, o: canvas.o.map((o) => live.find((x) => x.id === o.id) ?? o) } : canvas), [canvas, live]);
  const picked = view.o.filter((o) => sel.includes(o.id));
  const one = picked.length === 1 ? picked[0] : undefined;
  const scale = () => (stage.current?.getBoundingClientRect().width ?? canvas.w) / canvas.w;
  const at = (e: { clientX: number; clientY: number }) => { const r = stage.current!.getBoundingClientRect(), k = r.width / canvas.w; return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; };
  const withGroup = (id: string) => { const o = canvas.o.find((x) => x.id === id); return o?.g ? canvas.o.filter((x) => x.g === o.g).map((x) => x.id) : [id]; };
  const swap = (next: Obj[], tag?: string) => onChange({ ...canvas, o: canvas.o.map((o) => next.find((x) => x.id === o.id) ?? o) }, tag);

  // -------------------------------------------------------------- actions
  const chosen = canvas.o.filter((o) => sel.includes(o.id));
  const remove = () => {
    const gone = chosen.filter((o) => !o.lock).map((o) => o.id);
    if (gone.length) { onChange(renumber({ ...canvas, o: canvas.o.filter((o) => !gone.includes(o.id)) })); onSel([]); }
  };
  const add = (list: Obj[], dx?: number, dy?: number) => { const c = copyObjs(list.map((o) => ({ ...o, lock: undefined })), dx, dy); onChange({ ...canvas, o: [...canvas.o, ...c] }); onSel(c.map((o) => o.id)); };
  const nudge = (dx: number, dy: number) => swap(chosen.filter((o) => !o.lock).map((o) => ({ ...o, x: round(o.x + dx), y: round(o.y + dy) })), 'nudge' + sel.join());
  const group = (on: boolean) => { const g = Math.random().toString(36).slice(2, 10); swap(chosen.map((o) => ({ ...o, g: on ? g : undefined }))); };
  const actions: EditorApi = {
    align: (how) => onChange(align(canvas, sel, how)), stack: (to) => onChange(restack(canvas, sel, to)), group, remove, duplicate: () => chosen.length && add(chosen),
    copy: () => { held = structuredClone(chosen); }, cut: () => { held = structuredClone(chosen); remove(); }, paste: () => held.length && add(held),
    look: (c) => { if (textApi.current && editing) textApi.current.look(c); else swap(chosen.map((o) => (o.k === 'math' || o.k === 'code' ? ({ ...o, ...('s' in c ? { s: c.s } : {}), ...('c' in c && o.k === 'math' ? { c: c.c } : {}) } as Obj) : eachText(o, (p) => restyle(p, 0, lengthOf(p), c)))), 'look' + Object.keys(c).join()); },
    para: (c) => { if (textApi.current && editing) textApi.current.para(c); else swap(chosen.map((o) => eachText(o, (p) => p.map((x) => { const y = { ...x, ...c } as Record<string, unknown>; for (const k of Object.keys(c)) if (c[k] === undefined) delete y[k]; return y as unknown as Para; })))); },
    focus: () => stage.current?.focus({ preventScroll: true }),
  };
  useImperativeHandle(api, () => actions);

  const type = (o: Obj, cell?: { r: number; c: number }) => { if (o.lock) return; onSel([o.id]); onEditing({ id: o.id, cell }); };
  function key(e: React.KeyboardEvent) {
    if (editing) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    const run = (go: () => void) => { e.preventDefault(); e.stopPropagation(); go(); };
    if (e.key === 'Tab' && canvas.o.length) {
      const i = canvas.o.findIndex((o) => o.id === sel[0]);
      const n = i + (e.shiftKey ? -1 : 1);
      if (i >= 0 ? n >= 0 && n < canvas.o.length : !e.shiftKey) run(() => onSel(withGroup(canvas.o[i < 0 ? 0 : n].id)));
      return;
    }
    if (mod && k === 'a') return run(() => onSel(canvas.o.filter((o) => !o.lock).map((o) => o.id)));
    if (!sel.length) return;
    if (e.key === 'Escape') return run(() => onSel([]));
    if (e.key === 'Delete' || e.key === 'Backspace') return run(remove);
    if (e.key === 'Enter' && one) return run(() => type(one, one.k === 'table' ? { r: 0, c: 0 } : undefined));
    if (e.key.startsWith('Arrow') && !mod) { const n = e.shiftKey ? 10 : 1; return run(() => nudge(k === 'arrowleft' ? -n : k === 'arrowright' ? n : 0, k === 'arrowup' ? -n : k === 'arrowdown' ? n : 0)); }
    if (!mod) return;
    if (k === 'd') return run(actions.duplicate);
    if (k === 'g') return run(() => group(!e.shiftKey));
    if (k === ']') return run(() => actions.stack(e.shiftKey ? 'front' : 'up'));
    if (k === '[') return run(() => actions.stack(e.shiftKey ? 'back' : 'down'));
    if ('biu'.includes(k)) return run(() => { const t = chosen.find((o) => o.k === 'shape' && o.p) as ShapeObj | undefined; actions.look({ [k]: t?.p && lookAt(t.p, 0)[k as 'b'] ? undefined : 1 }); });
  }
  const clip = (e: React.ClipboardEvent, cut: boolean) => {
    if (editing || !chosen.length) return;
    e.preventDefault();
    held = structuredClone(chosen);
    e.clipboardData.setData(MIME, JSON.stringify(chosen));
    e.clipboardData.setData('text/plain', chosen.map(objText).filter(Boolean).join('\n'));
    if (cut) remove();
  };
  const paste = (e: React.ClipboardEvent) => {
    if (editing) return;
    const picture = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'));
    const own = e.clipboardData.getData(MIME);
    const text = e.clipboardData.getData('text/plain').trim();
    e.preventDefault();
    if (own) { try { add(JSON.parse(own) as Obj[]); } catch { /* not ours */ } }
    else if (picture) onPicture(picture);
    else if (text) add([{ id: '', k: 'shape', x: 160, y: 200, w: 700, h: Math.min(440, 40 + text.split('\n').length * 32), p: text.slice(0, 6000).split(/\r?\n/).map((t) => ({ r: [{ t, s: 20, c: '@text' }] })) }], 0, 0);
  };

  // --------------------------------------------------------------- pointer
  function down(e: Pointer) {
    if (e.button || (e.target as HTMLElement).closest('.sv-typing, .sv-raw')) return;
    if (editing) onEditing(undefined);
    stage.current?.focus({ preventScroll: true });
    const handle = (e.target as HTMLElement).closest<HTMLElement>('[data-handle]')?.dataset.handle;
    const p = at(e);
    const start = (kind: Drag['kind'], list: Obj[], more: Partial<Drag> = {}) => { drag.current = { kind, ...p, start: list, box: list.length ? boxOf(list) : { x: 0, y: 0, w: 0, h: 0 }, moved: false, ...more }; stage.current?.setPointerCapture(e.pointerId); e.preventDefault(); };
    if (handle) return start(handle === 'turn' ? 'turn' : 'size', picked, { handle });
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset.id;
    // Layout pieces that came with the deck are behind everything, so a drag there selects.
    const hit = canvas.o.find((o) => o.id === id);
    if (!hit || (hit.lock && !e.shiftKey && !sel.includes(hit.id) && hit.w * hit.h > canvas.w * canvas.h * 0.5)) { if (!e.shiftKey) onSel([]); return start('band', [], { add: e.shiftKey ? sel : [] }); }
    const ids = e.altKey ? [hit.id] : withGroup(hit.id);
    const next = e.shiftKey ? (sel.includes(hit.id) ? sel.filter((x) => !ids.includes(x)) : [...sel, ...ids]) : sel.includes(hit.id) && !e.altKey ? sel : ids;
    onSel(next);
    start('move', canvas.o.filter((o) => next.includes(o.id) && !o.lock), { hit: e.shiftKey || e.altKey ? undefined : hit.id });
  }
  function move(e: Pointer) {
    const d = drag.current;
    if (!d) return;
    const p = at(e);
    let dx = p.x - d.x, dy = p.y - d.y;
    if (!d.moved && Math.hypot(dx, dy) * scale() < 4) return;
    d.moved = true;
    if (d.kind === 'band') {
      const b = { x: Math.min(d.x, p.x), y: Math.min(d.y, p.y), w: Math.abs(dx), h: Math.abs(dy) };
      setBand(b);
      return onSel([...new Set([...(d.add ?? []), ...canvas.o.filter((o) => { const r = bounds(o); return !o.lock && r.x >= b.x && r.y >= b.y && r.x + r.w <= b.x + b.w && r.y + r.h <= b.y + b.h; }).flatMap((o) => withGroup(o.id))])]);
    }
    if (!d.start.length) return;
    const others = canvas.o.filter((o) => !d.start.some((s) => s.id === o.id) && o.k !== 'line').map(bounds);
    const reach = e.altKey ? 0 : 6 / scale();
    if (d.kind === 'move') {
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const s = reach ? snap({ ...d.box, x: d.box.x + dx, y: d.box.y + dy }, others, canvas, reach) : { dx: 0, dy: 0, vx: undefined, hy: undefined };
      setLines({ vx: s.vx, hy: s.hy });
      return setLive(d.start.map((o) => ({ ...o, x: round(o.x + dx + s.dx), y: round(o.y + dy + s.dy) })));
    }
    if (d.kind === 'turn') {
      const cx = d.box.x + d.box.w / 2, cy = d.box.y + d.box.h / 2;
      let a = (Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI + 90;
      a = e.shiftKey ? Math.round(a / 15) * 15 : [0, 90, 180, 270, 360, -90].find((x) => Math.abs(x - a) < 3) ?? Math.round(a);
      return setLive(d.start.map((o) => ({ ...o, rot: ((a % 360) + 360) % 360 || undefined })));
    }
    // Resize. One turned object keeps its opposite corner where it is.
    const h = d.handle!, solo = d.start.length === 1 ? d.start[0] : undefined;
    const b = solo ? { x: solo.x, y: solo.y, w: solo.w, h: solo.h } : d.box;
    const rot = ((solo?.rot ?? 0) * Math.PI) / 180;
    [dx, dy] = [dx * Math.cos(rot) + dy * Math.sin(rot), -dx * Math.sin(rot) + dy * Math.cos(rot)];
    if (!rot && reach) {
      const edge = { x: (h.includes('w') ? b.x : b.x + b.w) + dx, y: (h.includes('n') ? b.y : b.y + b.h) + dy, w: 0, h: 0 };
      const s = snap(edge, others, canvas, reach);
      if (/[ew]/.test(h)) dx += s.dx; if (/[ns]/.test(h)) dy += s.dy;
      setLines({ vx: /[ew]/.test(h) ? s.vx : undefined, hy: /[ns]/.test(h) ? s.hy : undefined });
    }
    const least = solo?.k === 'line' ? 0 : 8;
    let w = Math.max(least, b.w + (h.includes('e') ? dx : h.includes('w') ? -dx : 0)), t = Math.max(least, b.h + (h.includes('s') ? dy : h.includes('n') ? -dy : 0));
    const keep = h.length === 2 && (e.shiftKey || !solo || solo.k === 'image');
    if (keep) { const k = Math.max(w / (b.w || 1), t / (b.h || 1)); w = b.w * k; t = b.h * k; }
    const ox = h.includes('w') ? b.w - w : 0, oy = h.includes('n') ? b.h - t : 0;
    if (solo) {
      // Turning is about the centre, which has just moved.
      const mx = ox + (w - b.w) / 2, my = oy + (t - b.h) / 2;
      const x = b.x + b.w / 2 + mx * Math.cos(rot) - my * Math.sin(rot) - w / 2, y = b.y + b.h / 2 + mx * Math.sin(rot) + my * Math.cos(rot) - t / 2;
      return setLive([sized({ ...solo, x: round(x), y: round(y) }, w, t)]);
    }
    const kx = w / b.w, ky = t / b.h;
    setLive(d.start.map((o) => sized({ ...o, x: round(b.x + ox + (o.x - b.x) * kx), y: round(b.y + oy + (o.y - b.y) * ky) }, o.w * kx, o.h * ky)));
  }
  function up() {
    const d = drag.current;
    drag.current = undefined;
    setBand(undefined);
    setLines({});
    if (live) swap(live);
    setLive(undefined);
    // A click, not a drag, on one of several chosen objects chooses just that one.
    if (d?.hit && !d.moved && sel.length > 1) onSel(withGroup(d.hit));
  }
  function twice(e: React.MouseEvent) {
    const target = document.elementsFromPoint(e.clientX, e.clientY).map((x) => (x as HTMLElement).closest?.<HTMLElement>('.sv-obj')).find((x) => { const o = canvas.o.find((y) => y.id === x?.dataset.id); return o && !o.lock && (o.k === 'table' || canType(o)); });
    const o = canvas.o.find((x) => x.id === target?.dataset.id);
    if (!o) return;
    if (o.k === 'table') {
      const cell = document.elementsFromPoint(e.clientX, e.clientY).map((x) => (x as HTMLElement).closest?.<HTMLElement>('[data-cell]')).find((x) => x && target!.contains(x));
      const [r, c] = (cell?.dataset.cell ?? '0,0').split(',').map(Number);
      return type(o, { r, c });
    }
    type(o);
  }
  // A picture dropped on the slide.
  const dropped = (e: React.DragEvent) => { const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); onPicture(f); } };
  useEffect(() => { if (editing && !canvas.o.some((o) => o.id === editing.id)) onEditing(undefined); }, [canvas, editing, onEditing]);

  const box = picked.length ? (one ? one : boxOf(picked)) : undefined;
  const ink = 1 / (scale() || 1);
  const target = editing && canvas.o.find((o) => o.id === editing.id);
  return (
    <div className="se-desk"><div className="se-size" style={{ width: zoom ? canvas.w * zoom : undefined, maxWidth: zoom ? undefined : `calc((100cqh - 8px) * ${canvas.w / canvas.h})` }}>
      <div ref={stage} className="se-stage" tabIndex={0} role="application" aria-label="Slide. Tab moves between objects, Enter edits, arrow keys move." onKeyDown={key} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = undefined; setLive(undefined); setBand(undefined); setLines({}); }}
        onDoubleClick={twice} onCopy={(e) => clip(e, false)} onCut={(e) => clip(e, true)} onPaste={paste} onDragOver={(e) => e.preventDefault()} onDrop={dropped}>
        <SlideView canvas={view} design={design} number={number} editing={editing} links={false} hints={!editing}>
          {showSteps && view.o.map((o) => o.st ? <b key={'s' + o.id} className="se-step" title={`Appears on click ${o.st}`} style={{ left: o.x + o.w - 13, top: o.y - 13 }}>{o.st}</b> : null)}
          {target && editing && <Type key={editing.id + (editing.cell ? `${editing.cell.r},${editing.cell.c}` : '')} o={target} cell={editing.cell} design={design} textApi={textApi} onPick={onCaret} onDone={() => { onEditing(undefined); stage.current?.focus({ preventScroll: true }); }}
            onCell={(cell) => onEditing({ id: target.id, cell })} onChange={(o) => swap([o], 'type' + o.id + (editing.cell ? editing.cell.r + ',' + editing.cell.c : ''))} />}
          {picked.map((o) => <i key={o.id} className={'se-pick' + (o.lock ? ' locked' : '')} style={{ ...place(o), opacity: 1, outlineWidth: 1.5 * ink }} />)}
          {box && !editing && !picked.some((o) => o.lock) && (
            <div className="se-frame" style={{ left: box.x, top: box.y, width: box.w, height: box.h, transform: one?.rot ? `rotate(${one.rot}deg)` : undefined }}>
              {HANDLES.filter((h) => one?.k !== 'line' || h.length === 2).map((h) => <i key={h} data-handle={h} className={'se-handle ' + h} style={{ width: 11 * ink, height: 11 * ink, margin: -5.5 * ink }} />)}
              {one && one.k !== 'line' && <i data-handle="turn" className="se-handle turn" style={{ width: 13 * ink, height: 13 * ink, margin: -6.5 * ink, top: -24 * ink }} title="Turn" />}
            </div>
          )}
          {band && <i className="se-band" style={{ left: band.x, top: band.y, width: band.w, height: band.h }} />}
          {lines.vx !== undefined && <i className="se-guide" style={{ left: lines.vx, top: 0, width: ink, height: canvas.h }} />}
          {lines.hy !== undefined && <i className="se-guide" style={{ top: lines.hy, left: 0, height: ink, width: canvas.w }} />}
        </SlideView>
      </div></div>
    </div>
  );
}
/** Tables share out new space between their columns and rows. */
function sized(o: Obj, w: number, h: number): Obj {
  const next = { ...o, w: round(w), h: round(h) } as Obj;
  if (next.k === 'table') {
    const kw = w / (next.cols.reduce((a, b) => a + b, 0) || 1), kh = h / (next.rows.reduce((a, b) => a + b, 0) || 1);
    return { ...next, cols: next.cols.map((c) => round(c * kw)), rows: next.rows.map((r) => round(Math.max(14, r * kh))) };
  }
  return next;
}

function Type({ o, cell, design, textApi, onChange, onDone, onPick, onCell }: { o: Obj; cell?: { r: number; c: number }; design?: Design; textApi: RefObject<TextApi>; onChange: (o: Obj) => void; onDone: () => void; onPick: () => void; onCell: (c: { r: number; c: number }) => void }) {
  if (o.k === 'code' || o.k === 'math')
    return <textarea className={'sv-raw ' + o.k} autoFocus aria-label={o.k === 'code' ? 'Code' : 'Maths, for example 1/2 or x^2'} spellCheck={false} style={{ ...place(o), fontSize: (o.k === 'math' ? 18 : o.s) * (4 / 3) }} value={o.k === 'code' ? o.code : o.m}
      onChange={(e) => onChange(o.k === 'code' ? { ...o, code: e.target.value.slice(0, 8000) } as CodeObj : { ...o, m: e.target.value.slice(0, 400) } as MathObj)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') onDone();
        if (e.key === 'Tab' && o.k === 'code') { e.preventDefault(); const t = e.currentTarget; t.setRangeText('    ', t.selectionStart, t.selectionEnd, 'end'); onChange({ ...o, code: t.value }); }
      }} />;
  if (o.k === 'table' && cell) {
    const c = o.cells[cell.r]?.[cell.c];
    if (!c || c.off) return null;
    const span = (list: number[], from: number, n = 1) => list.slice(from, from + n).reduce((a, b) => a + b, 0);
    return (
      <div className="se-cell" style={{ left: o.x + span(o.cols, 0, cell.c), top: 0, width: span(o.cols, cell.c, c.cs) }} ref={(el) => {
        // Rows grow with their text, so the row is found where it was drawn.
        const real = el?.parentElement?.querySelector<HTMLElement>(`[data-id="${o.id}"] [data-cell="${cell.r},${cell.c}"]`);
        if (el && real) { el.style.top = o.y + real.offsetTop + 'px'; el.style.minHeight = real.offsetHeight + 'px'; }
      }} onKeyDownCapture={(e) => {
        if (e.key !== 'Tab') return;
        e.preventDefault(); e.stopPropagation();
        const list = o.cells.flatMap((r, y) => r.flatMap((x, n) => (x.off ? [] : [{ r: y, c: n }])));
        const next = list[list.findIndex((x) => x.r === cell.r && x.c === cell.c) + (e.shiftKey ? -1 : 1)];
        if (next) onCell(next);
      }}>
        <RichText value={cellParas(c.p)} design={design} api={textApi} onDone={onDone} onPick={onPick} style={{ ...cellCss(c, design), position: 'relative', inset: 'auto', minHeight: 'inherit' }}
          onChange={(p) => onChange({ ...o, cells: o.cells.map((r, y) => (y === cell.r ? r.map((x, n) => (n === cell.c ? { ...x, p } : x)) : r)) } as TableObj)} />
      </div>
    );
  }
  if (o.k !== 'shape') return null;
  return <div style={{ position: 'absolute', ...place(o) }}><RichText value={o.p?.length ? o.p : [{ r: [{ t: '', s: 18, c: o.fill ? '@on' : '@text' }], al: 'c' }]} design={design} api={textApi} onDone={onDone} onPick={onPick} style={textBox(o)} onChange={(p) => onChange({ ...o, p })} /></div>;
}
