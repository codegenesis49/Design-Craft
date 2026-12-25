// The panel on the right. It shows only what applies to what is selected:
// text and object settings, the slide, its activity, and private notes.
import { useState, type RefObject } from 'react';
import {
  AlignCenter, AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalDistributeCenter, AlignJustify, AlignLeft, AlignRight, AlignStartHorizontal, AlignStartVertical, AlignVerticalDistributeCenter,
  Baseline, Bold, BringToFront, ChevronDown, ChevronUp, Copy, Group, Highlighter, ImageUp, Italic, Link2, List, ListOrdered, Lock, LockOpen, PaintBucket, Plus, SendToBack, Trash2, Underline, Ungroup,
} from 'lucide-react';
import { FONTS, lookAt, renumber, retheme, themeOf, type Canvas, type Cell, type Design, type LineObj, type Obj, type Para, type ShapeObj, type TableObj } from '../canvas/doc';
import type { Editing, EditorApi } from '../canvas/SlideEditor';
import type { TextApi } from '../canvas/RichText';
import type { BlockType } from '../api';
import { mins, type Ask, type Block, type Notes } from '../model';
import { SettingsForm } from '../SettingsForm';
import { describe, type Briefs } from '../Tasks';
import { ACTIVITIES, activityOf, asksOn, isPlain, isWork, plain, questionsIn, toAsk } from './activities';
import { Colour, Num, Tool } from './bits';

export type Tab = 'format' | 'slide' | 'activity' | 'notes';
export function Panel(p: {
  tab: Tab; onTab: (t: Tab) => void; block: Block; index: number; types: BlockType[]; briefs: Briefs; design: Design; sel: string[]; editing?: Editing; api: RefObject<EditorApi>; textApi: RefObject<TextApi>;
  onBlock: (b: Block, tag?: string) => void; onCanvas: (c: Canvas, tag?: string) => void; onTasks: () => void; onConvert: () => void; onAdd: () => void; onReplace: () => void; onLink: () => void; onOriginal?: () => void; onLayout: () => void;
}) {
  const { block: b, tab } = p;
  const tabs: [Tab, string][] = [...(b.content.canvas ? [['format', 'Format'] as [Tab, string]] : []), ['slide', 'Slide'], ['activity', 'Activity'], ['notes', 'Notes']];
  const at = tabs.some(([k]) => k === tab) ? tab : 'slide';
  return (
    <aside className="st-panel hw" aria-label="Properties">
      <div className="st-tabs" role="tablist">{tabs.map(([k, name]) => <button key={k} type="button" role="tab" aria-selected={at === k} onMouseDown={(e) => e.preventDefault()} onClick={() => p.onTab(k)}>{name}</button>)}</div>
      <div className="st-props" role="tabpanel" key={at + b.id}>
        {at === 'format' && b.content.canvas && <Format {...p} canvas={b.content.canvas} />}
        {at === 'slide' && <SlideTab {...p} />}
        {at === 'activity' && <ActivityTab {...p} />}
        {at === 'notes' && <NotesTab notes={b.notes} onChange={(notes) => p.onBlock({ ...b, notes }, 'notes')} />}
      </div>
    </aside>
  );
}
type Props = Parameters<typeof Panel>[0];

const firstCell = (t: TableObj, e?: Editing) => t.cells[e?.cell?.r ?? 0]?.[e?.cell?.c ?? 0];
const SPACING = [1, 1.15, 1.5, 2];
function Format({ canvas, sel, editing, api, textApi, design, onCanvas, onReplace, onLink }: Props & { canvas: Canvas }) {
  const list = canvas.o.filter((o) => sel.includes(o.id));
  const one = list.length === 1 ? list[0] : undefined;
  if (!list.length) return <p className="ls-soft">Click something on the slide to change it, or double-click text to type.</p>;
  const swap = (go: (o: Obj) => Obj, tag?: string) => onCanvas({ ...canvas, o: canvas.o.map((o) => (sel.includes(o.id) ? go(o) : o)) }, tag);
  const put = (change: Record<string, unknown>, tag?: string) => swap((o) => { const x = { ...o, ...change } as Record<string, unknown>; for (const k of Object.keys(change)) if (change[k] === undefined) delete x[k]; return x as unknown as Obj; }, tag);
  const wordy = list.filter((o) => o.k === 'shape' || o.k === 'table');
  const paras: Para[] = (() => { const o = wordy[0]; return o?.k === 'shape' ? o.p ?? [] : o?.k === 'table' ? firstCell(o, editing)?.p ?? [] : []; })();
  const live = editing && textApi.current ? textApi.current.now() : undefined;
  const look = live?.run ?? (paras.length ? lookAt(paras, 0) : { t: '' });
  const pp = live?.para ?? paras[0];
  const set = (c: Record<string, unknown>) => api.current?.look(c);
  const lay = (c: Record<string, unknown>) => api.current?.para(c);
  const size = look.s ?? 18;
  const t = themeOf(design);
  const font = look.f === '@head' ? 'Heading' : !look.f || look.f === '@body' ? 'Body' : look.f;
  const shape = one?.k === 'shape' ? one : undefined;
  const locked = list.some((o) => o.lock);
  return (
    <>
      {wordy.length > 0 && <section aria-label="Text"><h3>Text</h3>
        <div className="st-row"><label className="grow"><span className="sr-only">Font</span><select value={font} onChange={(e) => set({ f: e.target.value === 'Heading' ? '@head' : e.target.value === 'Body' ? undefined : e.target.value })}>
          <option value="Body">Body font ({design.body || t.body})</option><option value="Heading">Heading font ({design.head || t.head})</option>{[...new Set([...FONTS, font])].filter((f) => f !== 'Body' && f !== 'Heading').map((f) => <option key={f} value={f}>{f}</option>)}</select></label>
          <Num label="Text size" value={size} min={6} max={200} onChange={(s) => set({ s })} /></div>
        <div className="st-tools">
          <Tool name="Bold (Ctrl+B)" on={!!look.b} onClick={() => set({ b: look.b ? undefined : 1 })}><Bold size={16} /></Tool>
          <Tool name="Italic (Ctrl+I)" on={!!look.i} onClick={() => set({ i: look.i ? undefined : 1 })}><Italic size={16} /></Tool>
          <Tool name="Underline (Ctrl+U)" on={!!look.u} onClick={() => set({ u: look.u ? undefined : 1 })}><Underline size={16} /></Tool>
          <Colour name="Text colour" value={look.c ?? '@text'} design={design} onChange={(c) => set({ c })}><Baseline size={16} /></Colour>
          <Colour name="Highlight" value={look.h} design={design} none="No highlight" onChange={(h) => set({ h })}><Highlighter size={16} /></Colour>
          <Tool name={look.a ? 'Change link' : 'Add link'} on={!!look.a} onClick={onLink}><Link2 size={16} /></Tool>
        </div>
        <div className="st-tools">
          {([[undefined, 'left', AlignLeft], ['c', 'centre', AlignCenter], ['r', 'right', AlignRight], ['j', 'justify', AlignJustify]] as const).map(([al, name, Icon]) => <Tool key={name} name={'Align ' + name} on={pp?.al === al} onClick={() => lay({ al })}><Icon size={16} /></Tool>)}
          <Tool name="Bullets" on={!!pp?.bu && !pp.bu.startsWith('#')} onClick={() => lay(pp?.bu && !pp.bu.startsWith('#') ? { bu: undefined, in: undefined, hg: undefined } : { bu: '•', in: 32, hg: -32 })}><List size={16} /></Tool>
          <Tool name="Numbering" on={!!pp?.bu?.startsWith('#')} onClick={() => lay(pp?.bu?.startsWith('#') ? { bu: undefined, in: undefined, hg: undefined } : { bu: '#1.', in: 36, hg: -36 })}><ListOrdered size={16} /></Tool>
        </div>
        <div className="st-row"><label className="st-num"><span>Line spacing</span><select value={SPACING.includes(pp?.lh ?? 1) ? pp?.lh ?? 1 : ''} onChange={(e) => lay({ lh: Number(e.target.value) === 1 ? undefined : Number(e.target.value) })}>{!SPACING.includes(pp?.lh ?? 1) && <option value="">{pp?.lh}</option>}{SPACING.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
          {shape && <label className="st-num"><span>Text sits</span><select value={shape.an ?? 't'} onChange={(e) => put({ an: e.target.value === 't' ? undefined : e.target.value })}><option value="t">Top</option><option value="m">Middle</option><option value="b">Bottom</option></select></label>}</div>
      </section>}

      {one?.k === 'table' && <TableTools o={one} editing={editing} design={design} onChange={(o) => swap(() => o)} />}
      {(one?.k === 'code' || one?.k === 'math') && <section><h3>{one.k === 'code' ? 'Code' : 'Maths'}</h3>
        <div className="st-row"><Num label="Text size" value={one.s} min={8} max={120} onChange={(s) => put({ s }, 's')} />{one.k === 'code' ? <label className="ls-tick"><input type="checkbox" checked={!!one.dark} onChange={(e) => put({ dark: e.target.checked ? 1 : undefined })} /> Dark</label> : <Colour name="Colour" value={one.c ?? '@text'} design={design} onChange={(c) => put({ c })}><Baseline size={16} /></Colour>}</div>
        {one.k === 'math' && <p className="ls-soft">Double-click to type. Try 1/2, x^2, sqrt(9), H_2 or pi.</p>}</section>}

      {list.some((o) => o.k === 'shape' || o.k === 'image') && <section><h3>{list.every((o) => o.k === 'image') ? 'Picture' : 'Fill and border'}</h3>
        <div className="st-tools">
          {list.some((o) => o.k === 'shape') && <Colour name="Background" value={shape?.fill} design={design} none="No background" onChange={(fill) => swap((o) => { if (o.k !== 'shape') return o; const { grad: _g, ...x } = o; return { ...x, fill } as ShapeObj; })}><PaintBucket size={16} /></Colour>}
          <Border o={list.find((o) => o.k === 'shape' || o.k === 'image') as ShapeObj} design={design} onChange={(line) => swap((o) => (o.k === 'shape' || o.k === 'image' ? { ...o, line } : o), 'line')} />
        </div>
        {(shape?.geom === 'roundRect' || one?.k === 'image') && <label className="st-range">Rounded corners<input type="range" min={0} max={0.5} step={0.02} value={(one as ShapeObj).rad ?? (one?.k === 'image' ? 0 : 0.17)} onChange={(e) => put({ geom: 'roundRect', rad: Number(e.target.value) }, 'rad')} /></label>}
        {one?.k === 'image' && <><button type="button" className="hw-btn" onClick={onReplace}><ImageUp size={16} /> Replace picture</button><label>Describe it for pupils who cannot see it<input value={one.alt ?? ''} maxLength={300} onChange={(e) => put({ alt: e.target.value || undefined }, 'alt')} /></label></>}
      </section>}
      {list.every((o) => o.k === 'line') && <LineTools o={list[0] as LineObj} design={design} onChange={(c, tag) => put(c, tag)} />}

      <section><h3>Arrange</h3>
        <div className="st-tools">
          <Tool name="Bring to front" onClick={() => api.current?.stack('front')}><BringToFront size={16} /></Tool><Tool name="Bring forward" onClick={() => api.current?.stack('up')}><ChevronUp size={16} /></Tool>
          <Tool name="Send backward" onClick={() => api.current?.stack('down')}><ChevronDown size={16} /></Tool><Tool name="Send to back" onClick={() => api.current?.stack('back')}><SendToBack size={16} /></Tool>
          <Tool name={locked ? 'Unlock' : 'Lock in place'} on={locked} onClick={() => put({ lock: locked ? undefined : 1 })}>{locked ? <Lock size={16} /> : <LockOpen size={16} />}</Tool>
          <Tool name="Duplicate (Ctrl+D)" onClick={() => api.current?.duplicate()}><Copy size={16} /></Tool><Tool name="Delete" disabled={locked} onClick={() => api.current?.remove()}><Trash2 size={16} /></Tool>
        </div>
        <div className="st-tools">
          {([['left', 'Align left edges', AlignStartVertical], ['centre', 'Align centres', AlignCenterVertical], ['right', 'Align right edges', AlignEndVertical], ['top', 'Align tops', AlignStartHorizontal], ['middle', 'Align middles', AlignCenterHorizontal], ['bottom', 'Align bottoms', AlignEndHorizontal]] as const).map(([how, name, Icon]) => <Tool key={how} name={name + (list.length === 1 ? ' with the slide' : '')} onClick={() => api.current?.align(how)}><Icon size={16} /></Tool>)}
        </div>
        {list.length > 1 && <div className="st-tools"><Tool name="Space out across" disabled={list.length < 3} onClick={() => api.current?.align('across')}><AlignHorizontalDistributeCenter size={16} /></Tool><Tool name="Space out down" disabled={list.length < 3} onClick={() => api.current?.align('down')}><AlignVerticalDistributeCenter size={16} /></Tool>
          <Tool name="Group (Ctrl+G)" onClick={() => api.current?.group(true)}><Group size={16} /></Tool><Tool name="Ungroup" disabled={!list.some((o) => o.g)} onClick={() => api.current?.group(false)}><Ungroup size={16} /></Tool></div>}
        {one && <div className="st-grid"><Num label="Across" value={one.x} onChange={(x) => put({ x }, 'x')} /><Num label="Down" value={one.y} onChange={(y) => put({ y }, 'y')} />
          {one.k !== 'table' && <><Num label="Width" value={one.w} min={0} max={4000} onChange={(w) => put({ w }, 'w')} /><Num label="Height" value={one.h} min={0} max={4000} onChange={(h) => put({ h }, 'h')} /></>}
          {one.k !== 'line' && <Num label="Turn" value={one.rot ?? 0} min={0} max={359} onChange={(rot) => put({ rot: rot || undefined }, 'rot')} />}</div>}
        <label className="st-range">See-through<input type="range" min={0} max={0.9} step={0.05} value={1 - (list[0].o ?? 1)} onChange={(e) => put({ o: Number(e.target.value) ? 1 - Number(e.target.value) : undefined }, 'o')} /></label>
      </section>
      <section><h3>Reveal</h3>
        <label>When does it appear?<select value={one?.st ?? list[0].st ?? 0} onChange={(e) => { const st = Number(e.target.value); onCanvas(renumber({ ...canvas, o: canvas.o.map((o) => { if (!sel.includes(o.id)) return o; const { st: _s, ...x } = o; return (st ? { ...x, st } : x) as Obj; }) })); }}>
          <option value={0}>With the slide</option>{Array.from({ length: Math.max(0, ...canvas.o.flatMap((o) => [o.st ?? 0])) + 1 }, (_, i) => <option key={i} value={i + 1}>On click {i + 1}</option>)}</select></label>
        <p className="ls-soft">Use a click for answers. Pupils’ devices do not receive it until you reveal it.</p></section>
    </>
  );
}
function Border({ o, design, onChange }: { o: ShapeObj; design: Design; onChange: (l?: ShapeObj['line']) => void }) {
  return <><Colour name="Border colour" value={o.line?.c} design={design} none="No border" onChange={(c) => onChange(c ? { w: 2, ...o.line, c } : undefined)}><span className="st-border" /></Colour>
    {o.line && <><Num label="Border" value={o.line.w} min={0.5} max={40} step={0.5} onChange={(w) => onChange({ ...o.line!, w })} /><label className="ls-tick"><input type="checkbox" checked={!!o.line.d} onChange={(e) => onChange({ c: o.line!.c, w: o.line!.w, ...(e.target.checked ? { d: 1 as const } : {}) })} /> Dashed</label></>}</>;
}
function LineTools({ o, design, onChange }: { o: LineObj; design: Design; onChange: (c: Record<string, unknown>, tag?: string) => void }) {
  return <section><h3>Line</h3><div className="st-tools"><Colour name="Line colour" value={o.c} design={design} onChange={(c) => onChange({ c })}><Baseline size={16} /></Colour><Num label="Thickness" value={o.t} min={0.5} max={40} step={0.5} onChange={(t) => onChange({ t }, 't')} /></div>
    {([['tail', 'Arrow at the end'], ['head', 'Arrow at the start'], ['d', 'Dashed'], ['bend', 'Right-angled']] as const).map(([k, name]) => <label key={k} className="ls-tick"><input type="checkbox" checked={!!o[k]} onChange={(e) => onChange({ [k]: e.target.checked ? 1 : undefined })} /> {name}</label>)}</section>;
}
function TableTools({ o, editing, design, onChange }: { o: TableObj; editing?: Editing; design: Design; onChange: (o: TableObj) => void }) {
  const at = editing?.cell;
  const merged = o.cells.flat().some((c) => c.off);
  const empty = (c?: Cell): Cell => ({ ...(c ?? { p: [] }), p: [{ ...(c?.p[0] ?? {}), r: [{ ...(c?.p[0]?.r[0] ?? { s: 16 }), t: '' }] }], st: undefined, cs: undefined, rs: undefined });
  const row = (r: number) => onChange({ ...o, h: o.h + (o.rows[r] ?? 48), rows: [...o.rows.slice(0, r + 1), o.rows[r] ?? 48, ...o.rows.slice(r + 1)], cells: [...o.cells.slice(0, r + 1), o.cells[Math.max(r, Math.min(1, o.cells.length - 1))].map(empty), ...o.cells.slice(r + 1)] });
  const col = (c: number) => { const k = o.w / (o.w + o.cols[c]); onChange({ ...o, cols: [...o.cols.slice(0, c + 1), o.cols[c], ...o.cols.slice(c + 1)].map((w) => w * k), cells: o.cells.map((r) => [...r.slice(0, c + 1), empty(r[c]), ...r.slice(c + 1)]) }); };
  const cell = (change: Partial<Cell>) => onChange({ ...o, cells: o.cells.map((r, y) => r.map((c, x) => (!at || (y === at.r && x === at.c) ? { ...c, ...change } : c))) });
  const now = at && o.cells[at.r]?.[at.c];
  return (
    <section><h3>Table</h3>
      {merged ? <p className="ls-soft">This table has joined cells, so its rows and columns are fixed. The words can be changed.</p> : <div className="st-wrap">
        <button type="button" className="hw-btn" onClick={() => row(at?.r ?? o.rows.length - 1)}><Plus size={14} /> Row</button><button type="button" className="hw-btn" onClick={() => col(at?.c ?? o.cols.length - 1)}><Plus size={14} /> Column</button>
        <button type="button" className="hw-btn" disabled={o.rows.length < 2} onClick={() => { const r = at?.r ?? o.rows.length - 1; onChange({ ...o, h: o.h - o.rows[r], rows: o.rows.filter((_, i) => i !== r), cells: o.cells.filter((_, i) => i !== r) }); }}><Trash2 size={14} /> Row</button>
        <button type="button" className="hw-btn" disabled={o.cols.length < 2} onClick={() => { const c = at?.c ?? o.cols.length - 1; const left = o.cols.filter((_, i) => i !== c), k = o.w / left.reduce((a, b) => a + b, 0); onChange({ ...o, cols: left.map((w) => w * k), cells: o.cells.map((r) => r.filter((_, i) => i !== c)) }); }}><Trash2 size={14} /> Column</button></div>}
      <div className="st-tools"><Colour name={at ? 'Cell colour' : 'Colour of every cell'} value={now?.fill ?? o.cells[1]?.[0]?.fill} design={design} none="No colour" onChange={(fill) => cell({ fill })}><PaintBucket size={16} /></Colour>
        {now && <label>This cell appears<select value={now.st ?? 0} onChange={(e) => cell({ st: Number(e.target.value) || undefined })}><option value={0}>With the table</option>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>On click {i + 1}</option>)}</select></label>}</div>
      {!at && <p className="ls-soft">Double-click a cell to change just that one.</p>}
    </section>
  );
}

// ------------------------------------------------------------------- slide
function SlideTab({ block: b, index, onBlock, onCanvas, design, onOriginal, onLayout }: Props) {
  const c = b.content.canvas;
  const set = (p: Partial<Block>, tag?: string) => onBlock({ ...b, ...p }, tag);
  const mode = b.settings.hidden ? 'hidden' : b.settings.show ?? 'all';
  return (
    <>
      <section><label>Slide name<input value={b.title} maxLength={160} onChange={(e) => set({ title: e.target.value }, 'title')} /></label>
        <div className="st-row"><Num label="Minutes" value={b.minutes} min={0} max={300} step={0.5} onChange={(minutes) => set({ minutes }, 'min')} />
          <label className="st-num"><span>Timer</span><select value={b.settings.autostart ? (b.settings.advance ? 'next' : 'auto') : 'me'} onChange={(e) => set({ settings: { ...b.settings, autostart: e.target.value !== 'me' || undefined, advance: e.target.value === 'next' || undefined } })}><option value="me">I start it</option><option value="auto">Starts by itself</option><option value="next">Starts, then moves on</option></select></label></div>
        <p className="ls-soft">0 minutes means no timer. You can add time while you teach.</p></section>
      <section><label>Who sees it?<select value={mode} onChange={(e) => { const v = e.target.value; set({ settings: { ...b.settings, hidden: v === 'hidden' || undefined, show: v === 'projector' || v === 'teacher' ? v : undefined } }); }}>
        <option value="all">Board and pupil devices</option><option value="projector">Board only</option><option value="teacher">Only me</option><option value="hidden">Nobody: leave it out of the lesson</option></select></label>
        <label>Starts a section called<input value={b.settings.section ?? ''} maxLength={60} placeholder={index ? 'None' : 'Such as Retrieval'} onChange={(e) => set({ settings: { ...b.settings, section: e.target.value || undefined } }, 'section')} /></label></section>
      {c && <section><h3>Background</h3><div className="st-tools"><Colour name="Slide background" value={c.bg.c ?? '@bg'} design={design} onChange={(x) => onCanvas({ ...c, bg: { c: x } })}><PaintBucket size={16} /></Colour>{c.bg.img && <span className="ls-soft">This slide’s background is a picture.</span>}</div>
        <div className="st-wrap"><button type="button" className="hw-btn" onClick={onLayout}>Use a layout</button><button type="button" className="hw-btn" onClick={() => onCanvas(retheme(c, design))}>Match lesson theme</button>
          {onOriginal && <button type="button" className="hw-btn" onClick={onOriginal}>See the original</button>}</div></section>}
    </>
  );
}

// ---------------------------------------------------------------- activity
function ActivityTab({ block: b, types, briefs, onBlock, onTasks, onConvert, onAdd }: Props) {
  const a = activityOf(b.type);
  const show = isPlain(b) || !a;
  const response = types.find((t) => t.type === b.type)?.response;
  const set = (p: Partial<Block>, tag?: string) => onBlock({ ...b, ...p }, tag);
  if (show && !b.notes.asks?.length) return (
    <section className="st-convert"><h3>This slide is for showing</h3><p>Pupils follow it on the board and on their devices.</p>
      <button type="button" className="action primary" onClick={onConvert}>Turn this slide into an activity</button>
      <p className="ls-soft">Your slide stays exactly as it is. You choose which of its questions pupils answer.</p>
      <button type="button" className="hw-btn" onClick={onAdd}><Plus size={16} /> Add an activity after it</button>
      <button type="button" className="hw-btn" onClick={() => set({ notes: { ...b.notes, asks: questionsIn(b).map(toAsk).filter((x) => x.a).concat([{ q: '', a: '' }]).slice(0, Math.max(1, questionsIn(b).filter((f) => f.st).length)) } })}>Ask on whiteboards from this slide</button></section>
  );
  const tasks = response === 'tasks' || response === 'work';
  return (
    <>
      <section><label>Activity<select value={a?.type ?? b.type} onChange={(e) => set({ type: e.target.value })}>{show && <option value={b.type}>Whiteboard questions on a slide</option>}{ACTIVITIES.map((x) => <option key={x.type} value={x.type}>{x.name}</option>)}{!show && a && a.type !== b.type && <option value={b.type}>{types.find((t) => t.type === b.type)?.label}</option>}</select></label>
        <label>Instructions on pupil devices<textarea className="short" value={b.instructions} maxLength={2000} placeholder="Optional" onChange={(e) => set({ instructions: e.target.value }, 'instructions')} /></label></section>
      {tasks && <section><h3>{isWork(b) ? 'Workbook tasks' : 'Questions'} ({b.tasks.length})</h3>
        <ol className="st-tasks">{b.tasks.map((t, i) => <li key={i}>{describe(t, briefs).title}</li>)}</ol>
        <button type="button" className="hw-btn primary" onClick={onTasks}>{b.tasks.length ? 'Edit questions' : 'Add questions'}</button>
        {b.content.canvas && <button type="button" className="hw-btn" onClick={onConvert}>Find questions on this slide</button>}
        <label>Pupils get them<select value={b.settings.hold ? 'hold' : 'now'} onChange={(e) => set({ settings: { ...b.settings, hold: e.target.value === 'hold' || undefined } })}><option value="now">As soon as I reach this slide</option><option value="hold">When I press Launch</option></select></label></section>}
      {b.type === 'flashcards' && <Cards b={b} onChange={set} />}
      {b.content.stages && <section><h3>Timed stages</h3>{b.content.stages.map((s, i) => <div key={i} className="st-row"><input aria-label={`Stage ${i + 1}`} value={s.title} maxLength={40} onChange={(e) => stage(i, { title: e.target.value })} /><Num label="Seconds" value={s.seconds} min={5} max={3600} step={5} onChange={(seconds) => stage(i, { seconds })} /></div>)}
        <p className="ls-soft">{mins(b.content.stages.reduce((n, s) => n + s.seconds, 0) / 60)} in all. The board changes stage by itself.</p></section>}
      {(response === 'board' || !!b.notes.asks) && <Asks b={b} onChange={(asks) => set({ notes: { ...b.notes, asks } }, 'asks')} />}
      {tasks && <details><summary>Answers and support</summary><SettingsForm settings={b.settings} onChange={(settings) => set({ settings })} type={b.type} tasks only="answers" /></details>}
      <section><button type="button" className="hw-quiet" onClick={() => { if (!b.tasks.length || confirm('Take the questions off and keep the slide?')) onBlock(plain(b)); }}>Back to a slide for showing</button></section>
    </>
  );
  function stage(i: number, c: object) {
    const stages = b.content.stages!.map((s, n) => (n === i ? { ...s, ...c } : s));
    set({ content: { ...b.content, stages }, minutes: Math.round(stages.reduce((n, s) => n + s.seconds, 0) / 6) / 10 }, 'stage');
  }
}
function Asks({ b, onChange }: { b: Block; onChange: (a?: Ask[]) => void }) {
  const list = b.notes.asks ?? asksOn(b);
  const put = (i: number, c: Partial<Ask>) => onChange(list.map((x, n) => (n === i ? { ...x, ...c } : x)));
  return (
    <section><h3>Whiteboard questions</h3><p className="ls-soft">While you teach, one press opens every pupil’s whiteboard with the question. The answer stays private until you show it.</p>
      {list.map((x, i) => <fieldset key={i} className="st-ask"><legend>Question {i + 1}</legend><textarea className="short" aria-label={`Question ${i + 1}`} value={x.q} maxLength={1000} onChange={(e) => put(i, { q: e.target.value })} /><textarea className="short" aria-label={`Expected answer ${i + 1}`} placeholder="Expected answer" value={x.a} maxLength={2000} onChange={(e) => put(i, { a: e.target.value })} />
        <button type="button" className="hw-quiet" onClick={() => onChange(list.length > 1 ? list.filter((_, n) => n !== i) : undefined)}>Remove</button></fieldset>)}
      <button type="button" className="hw-btn" onClick={() => onChange([...list, { q: '', a: '' }])}><Plus size={14} /> Question</button></section>
  );
}
function Cards({ b, onChange }: { b: Block; onChange: (p: Partial<Block>, tag?: string) => void }) {
  const list = b.content.cards ?? [];
  const put = (cards: typeof list) => onChange({ content: { ...b.content, cards } }, 'cards');
  return <section><h3>Cards ({list.length})</h3>{list.map((c, i) => <fieldset key={i} className="st-ask"><legend>Card {i + 1}</legend><input aria-label={`Front of card ${i + 1}`} placeholder="Front: the word" value={c.front} maxLength={300} onChange={(e) => put(list.map((x, n) => (n === i ? { ...x, front: e.target.value } : x)))} /><textarea className="short" aria-label={`Back of card ${i + 1}`} placeholder="Back: what it means" value={c.back} maxLength={600} onChange={(e) => put(list.map((x, n) => (n === i ? { ...x, back: e.target.value } : x)))} /><button type="button" className="hw-quiet" onClick={() => put(list.filter((_, n) => n !== i))}>Remove</button></fieldset>)}
    <button type="button" className="hw-btn" disabled={list.length >= 40} onClick={() => put([...list, { front: '', back: '' }])}><Plus size={14} /> Card</button></section>;
}

// ------------------------------------------------------------------- notes
const FIELDS: [keyof Notes, string][] = [['teacher', 'What to say and do'], ['ask', 'Questions to ask'], ['expect', 'Expected answers'], ['misconceptions', 'Common misconceptions'], ['vocab', 'Key vocabulary'], ['next', 'If they get it, or if they do not'], ['adapt', 'Support and adaptation'], ['extend', 'Extension'], ['marking', 'Marking guidance']];
function NotesTab({ notes, onChange }: { notes: Notes; onChange: (n: Notes) => void }) {
  const [open, setOpen] = useState<string[]>([]);
  const set = (k: keyof Notes, v: string) => { const n = { ...notes, [k]: v }; if (!v) delete n[k]; onChange(n); };
  const shown = FIELDS.filter(([k]) => k === 'teacher' || notes[k] || open.includes(k));
  return (
    <section className="st-notes"><p className="ls-soft"><Lock size={13} /> Only you see these. They never appear on the board or on a pupil’s device.</p>
      {shown.map(([k, name]) => <label key={k}>{name}<textarea rows={k === 'teacher' ? 12 : 4} value={(notes[k] as string) ?? ''} maxLength={8000} onChange={(e) => set(k, e.target.value)} /></label>)}
      <label>Model answer: you can reveal this one<textarea rows={4} value={notes.model ?? ''} maxLength={8000} onChange={(e) => set('model', e.target.value)} /></label>
      <div className="st-wrap" role="group" aria-label="Add a note">{FIELDS.filter((f) => !shown.includes(f)).map(([k, name]) => <button key={k} type="button" className="hw-quiet" onClick={() => setOpen([...open, k])}>+ {name}</button>)}</div>
    </section>
  );
}
