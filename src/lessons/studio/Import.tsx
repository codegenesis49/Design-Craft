// Bringing in a PowerPoint or PDF: read on the teacher's own computer, checked
// slide by slide, and only then saved. The original file is always kept.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Download, FileUp, Trash2, TriangleAlert } from 'lucide-react';
import { useLearning } from '../../learning/session';
import { fileUrl, lessons, message, upload, useLessons, type Resource, type Slide } from '../api';
import { blank, clicks, imagesOf, objText, type Canvas } from '../canvas/doc';
import { fromCanvas } from '../canvas/extract';
import { missingFonts, openDeck, pictureFile, swapPictures, type Imported } from '../canvas/fromPptx';
import { LazySlide, SlideView } from '../canvas/SlideView';
import type { Rendered } from '../slides/types';
import type { Block } from '../model';
import { Dialog, Note, openFile, useAction } from '../ui';
import { toAsk } from './activities';

const LIMIT = 40 * 1024 * 1024;
const MIME = { pdf: 'application/pdf', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
type Kind = keyof typeof MIME;
type Way = 'edit' | 'look';
type Row = { from: Imported; picture: Rendered; url: string; on: boolean; way: Way };
type Opened = { kind: Kind; name: string; file: Blob; rows: Row[]; deck?: ReturnType<typeof openDeck>['deck']; links: Map<string, string>; blobs: Map<string, Blob>; fonts: string[]; kept?: Resource };

/** Anything on it that a click brings in. */
const stepped = (c: Canvas) => c.o.filter((o) => clicks({ ...c, o: [o] }) > 0);
/** The slide as a picture, with what appears on a click still on top and live. */
const looks = (c: Canvas, img: string): Canvas => ({ ...blank(stepped(c), { c: '#ffffff', img }), w: c.w, h: c.h, bare: 1 });
const wordsOf = (c: Canvas) => {
  const found = fromCanvas(c).map(toAsk).filter((a) => a.a).map((a) => `${a.q.replace(/\s+/g, ' ')}\nAnswer: ${a.a.replace(/\s+/g, ' ')}`);
  return (found.length ? found.join('\n') : c.o.map(objText).filter((t) => t.trim()).join('\n')).slice(0, 7800);
};

export function ImportDialog({ onDone, onClose, verb = 'Make the lesson', only }: { onDone: (blocks: Block[], name: string) => void; onClose: () => void; verb?: string; only?: Kind }) {
  const { client, user } = useLearning();
  const { data: list, load } = useLessons<Resource[]>(client, 'resources');
  const { note, setNote, run } = useAction();
  const [progress, setProgress] = useState('');
  const [open, setOpen] = useState<Opened>();
  const [at, setAt] = useState<number>();
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  const link = (b: Blob) => { const u = URL.createObjectURL(b); urls.current.push(u); return u; };

  async function read(file: Blob, name: string, kept?: Resource) {
    setNote(undefined);
    const kind = (/\.pdf$/i.test(name) ? 'pdf' : /\.pptx$/i.test(name) ? 'pptx' : undefined) as Kind | undefined;
    if (!kind) return setNote({ text: /\.ppt$/i.test(name) ? 'This is an old .ppt file. Open it in PowerPoint, save it as .pptx and try again.' : /\.(pptm|ppsm)$/i.test(name) ? 'This file can hold macros. In PowerPoint, save it as .pptx and try again.' : 'Choose a PowerPoint (.pptx) or PDF file.', bad: true });
    if (file.size > LIMIT) return setNote({ text: 'This file is over 40 MB. In PowerPoint, choose Compress Pictures, or split it into two.', bad: true });
    try {
      setProgress('Opening the file…');
      const data = await file.arrayBuffer();
      // What the file really is, whatever it is called.
      const head = String.fromCharCode(...new Uint8Array(data.slice(0, 5)));
      if (kind === 'pdf' ? !head.startsWith('%PDF') : !head.startsWith('PK')) throw new Error(`This is not a real ${kind === 'pdf' ? 'PDF' : 'PowerPoint'} file, or it has a password.`);
      const report = (n: number, all: number) => setProgress(`Reading slide ${n} of ${all}…`);
      const links = new Map<string, string>(), blobs = new Map<string, Blob>();
      if (kind === 'pdf') {
        const pages = await (await import('../slides/pdf')).renderPdf(data, report);
        const rows = pages.map((picture): Row => {
          const url = link(picture.blob), k = Math.max(picture.width / 1280, picture.height / 720);
          const canvas: Canvas = { ...blank([], { c: '#ffffff', img: url }), w: Math.round(picture.width / k), h: Math.round(picture.height / k), bare: 1 };
          return { picture, url, on: true, way: 'look', from: { canvas, title: picture.title, notes: '', minutes: 2, hidden: false, check: [], editable: 0, unsupported: 0, words: picture.words } };
        });
        return setOpen({ kind, name, file, rows, links, blobs, fonts: [], kept });
      }
      const { deck, slides } = openDeck(data);
      for (const path of new Set(slides.flatMap((s) => imagesOf(s.canvas)))) {
        const b = await pictureFile(deck, path.replace(/^file:/, '')).catch(() => undefined);
        if (b) { blobs.set(path, b); links.set(path, link(b)); }
      }
      const pictures = await (await import('../slides/pptx')).renderPptx(data.slice(0), report);
      setOpen({ kind, name, file, deck, links, blobs, kept, fonts: missingFonts(slides), rows: slides.map((from, i) => ({ from, picture: pictures[i], url: link(pictures[i].blob), on: true, way: 'edit' })) });
    } catch (e) {
      setNote({ text: message(e), bad: true });
    } finally {
      setProgress('');
    }
  }
  const again = (r: Resource) => run('get', async () => { const res = await fetch(await fileUrl(client, r.path)); if (!res.ok) throw new Error('This file could not be opened.'); await read(await res.blob(), r.name.match(/\.(pptx|pdf)$/i) ? r.name : `${r.name}.${r.kind}`, r); });

  async function save() {
    if (!open || !user) return;
    try {
      const id = open.kept?.id ?? crypto.randomUUID(), folder = `${user.id}/${id}`;
      const chosen = open.rows.map((r, index) => ({ r, index })).filter((x) => x.r.on);
      let rows: Slide[] = open.kept?.slides ?? [];
      if (!open.kept) {
        setProgress('Keeping your original file…');
        await upload(client, `${folder}/original.${open.kind}`, open.file, MIME[open.kind]);
        for (let i = 0; i < open.rows.length; i += 4) {
          setProgress(`Saving slide ${Math.min(i + 4, open.rows.length)} of ${open.rows.length}…`);
          rows = [...rows, ...await Promise.all(open.rows.slice(i, i + 4).map(async ({ picture: s, from }, n) => {
            const type = s.blob.type || 'image/png', path = `${folder}/slide-${i + n + 1}.${type.split('/')[1]}`;
            await upload(client, path, s.blob, type);
            return { path, width: s.width, height: s.height, title: from.title, missing: from.check, hidden: from.hidden };
          }))];
        }
      }
      setProgress('Saving pictures…');
      const saved = new Map<string, string>();
      const used = new Set(chosen.flatMap(({ r }) => (r.way === 'edit' ? imagesOf(r.from.canvas) : imagesOf(blank(stepped(r.from.canvas))))));
      const stamp = Date.now().toString(36);
      let n = 0;
      for (const path of used) {
        const b = open.blobs.get(path);
        if (!b) continue;
        const to = `${folder}/m${stamp}-${++n}.${b.type.split('/')[1]}`;
        await upload(client, to, b, b.type);
        saved.set(path, to);
      }
      // Slides kept as pictures leave out whatever a click brings in.
      const parts = chosen.filter(({ r }) => r.way === 'look' && stepped(r.from.canvas).length);
      const backs = new Map<number, string>();
      if (parts.length && open.deck) {
        const deck = open.deck;
        const again = await (await import('../slides/pptx')).renderPptx(await open.file.arrayBuffer(), () => {}, (i, s) => deck.slides[i].reveals.some((v) => s.ids?.includes(v.id)));
        for (const { index } of parts) { const b = again[index].blob, to = `${folder}/b${stamp}-${index + 1}.${b.type.split('/')[1]}`; await upload(client, to, b, b.type); backs.set(index, to); }
      }
      await lessons(client, 'save_resource', { id, name: open.name.slice(0, 160), kind: open.kind, path: `${folder}/original.${open.kind}`, bytes: open.file.size, slides: rows });
      onDone(chosen.map(({ r, index }): Block => {
        const f = r.from;
        const canvas = r.way === 'edit' ? swapPictures(f.canvas, saved) : { ...swapPictures(looks(f.canvas, ''), saved), bg: { c: '#ffffff', img: backs.get(index) ?? rows[index].path } };
        return {
          id: crypto.randomUUID(), type: 'slide', title: (f.title || `Slide ${index + 1}`).slice(0, 160), instructions: '', minutes: f.minutes, content: { canvas, from: { resource: id, index } }, tasks: [],
          notes: { ...(f.notes ? { teacher: f.notes.slice(0, 8000) } : {}), ...(r.way === 'look' ? { words: open.kind === 'pdf' ? f.words : wordsOf(f.canvas) } : {}) }, settings: f.hidden ? { hidden: true } : {},
        };
      }), open.name.replace(/\.(pptx|pdf)$/i, ''));
    } catch (e) {
      setNote({ text: message(e), bad: true });
    } finally {
      setProgress('');
    }
  }

  const rows = open?.rows ?? [];
  const seen = useMemo(() => open?.rows.map((r) => (open.kind === 'pdf' ? r.from.canvas : r.way === 'edit' ? swapPictures(r.from.canvas, open.links) : { ...blank([], { c: '#ffffff', img: r.url }), w: r.from.canvas.w, bare: 1 as const })) ?? [], [open]);
  const put = (go: (r: Row, i: number) => Row) => setOpen((o) => o && { ...o, rows: o.rows.map(go) });
  const check = (r: Row) => r.way === 'edit' && r.from.check.length > 0;
  const ready = rows.filter((r) => r.on);
  const stat = (n: number, name: string) => <li><b>{n}</b> {name}</li>;
  const look = at !== undefined ? rows[at] : undefined;
  return (
    <Dialog title={open ? open.name : only === 'pdf' ? 'Import a PDF' : 'Upload a PowerPoint'} onClose={() => { if (!open || progress || confirm('Close without importing?')) onClose(); }} wide>
      <Note note={note} />
      {progress ? <p role="status" className="hw-notice">{progress} Keep this page open.</p> : !open ? (
        <>
          <label className="st-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void read(f, f.name); }}>
            <FileUp size={26} /><b>Choose a file, or drop it here</b><span>{only === 'pdf' ? 'PDF' : 'PowerPoint (.pptx) or PDF'}, up to 40 MB and 120 slides</span>
            <input type="file" accept={only === 'pdf' ? '.pdf' : '.pptx,.pdf'} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void read(f, f.name); }} /></label>
          <p className="ls-soft">The file is read on this computer. Your original is kept privately and you can download it at any time.</p>
          {!!list?.length && <><h3>Uploaded before</h3><ul className="ls-files">{list.filter((r) => (only ? r.kind === only : r.kind === 'pptx' || r.kind === 'pdf')).map((r) => (
            <li key={r.id}><button type="button" className="hw-quiet" onClick={() => void again(r)}>{r.name}</button><small>{r.slides.length} slides · {new Date(r.created_at).toLocaleDateString('en-GB')}</small>
              <span className="ls-rowtools"><button type="button" className="icon-btn" aria-label={`Download ${r.name}`} onClick={() => void run('get', () => openFile(client, r.path, r.name))}><Download size={17} /></button>
                <button type="button" className="icon-btn" aria-label={`Delete ${r.name}`} onClick={() => { if (confirm(`Delete ${r.name}? This cannot be undone.`)) void run('delete', () => lessons(client, 'delete_resource', { id: r.id }), 'File deleted.').then(load); }}><Trash2 size={17} /></button></span></li>))}</ul></>}
        </>
      ) : look && at !== undefined ? (
        <>
          <p className="ls-row"><button type="button" className="hw-btn" onClick={() => setAt(undefined)}><ArrowLeft size={16} /> All slides</button><b>Slide {at + 1}: {look.from.title}</b>
            <span className="hw-chips"><button type="button" className="hw-btn" disabled={!at} onClick={() => setAt(at - 1)}>Previous</button><button type="button" className="hw-btn" disabled={at === rows.length - 1} onClick={() => setAt(at + 1)}>Next</button></span></p>
          {look.from.check.length > 0 && <p className="hw-alert"><TriangleAlert size={16} /> {look.from.check.join('. ')}.</p>}
          <SlideView canvas={seen[at]} label={`Slide ${at + 1}`} />
          {open.kind === 'pptx' && <Ways value={look.way} onPick={(way) => put((r, i) => (i === at ? { ...r, way } : r))} />}
        </>
      ) : (
        <>
          <ul className="st-stats">{stat(rows.length, 'slides')}{open.kind === 'pptx' && <>{stat(rows.filter((r) => r.way === 'edit').length, 'editable')}{stat(rows.reduce((s, r) => s + (r.way === 'edit' ? r.from.editable : stepped(r.from.canvas).length), 0), 'things you can edit')}{stat(rows.reduce((s, r) => s + r.from.unsupported, 0), 'not supported')}{stat(rows.filter(check).length, 'to check')}{stat(rows.filter((r) => clicks(r.from.canvas)).length, 'with answers on a click')}</>}</ul>
          {open.kind === 'pptx' && <Ways all value={rows.every((r) => r.way === 'edit') ? 'edit' : rows.every((r) => r.way === 'look') ? 'look' : undefined} onPick={(way) => put((r) => ({ ...r, way }))} />}
          {open.fonts.length > 0 && <p className="ls-soft">{open.fonts.join(' and ')} {open.fonts.length > 1 ? 'are' : 'is'} not on this computer, so the nearest font is shown. Your font is kept in the file.</p>}
          <p className="ls-row"><span>{ready.length} of {rows.length} chosen. Click a slide to look closely.</span><span className="hw-chips"><button type="button" className="hw-btn" onClick={() => put((r) => ({ ...r, on: true }))}>All</button><button type="button" className="hw-btn" onClick={() => put((r) => ({ ...r, on: false }))}>None</button></span></p>
          <ul className="st-layouts import">{rows.map((r, i) => <li key={i} className={r.on ? '' : 'off'}><button type="button" onClick={() => setAt(i)} aria-label={`Look at slide ${i + 1}`}><LazySlide canvas={seen[i]} /></button>
            <label className="ls-tick"><input type="checkbox" checked={r.on} onChange={() => put((x, n) => (n === i ? { ...x, on: !x.on } : x))} /> <span>{i + 1}. {r.from.title || 'Slide'}</span></label>
            <small>{check(r) ? <span className="ls-try"><TriangleAlert size={13} /> {r.from.check[0]}</span> : r.way === 'look' ? 'Kept as a picture' : <><Check size={13} /> Editable</>}</small></li>)}</ul>
          <p className="ls-row ls-sticky"><button type="button" className="hw-btn" onClick={() => setOpen(undefined)}>Choose another file</button><button type="button" className="action primary" disabled={!ready.length} onClick={() => void save()}>{verb} ({ready.length} {ready.length === 1 ? 'slide' : 'slides'})</button></p>
        </>
      )}
    </Dialog>
  );
}
function Ways({ value, onPick, all }: { value?: Way; onPick: (w: Way) => void; all?: boolean }) {
  return <div className="ls-sources st-ways" role="radiogroup" aria-label="How to bring it in">
    {([['edit', all ? 'Editable slides' : 'Editable', 'Change words, tables and pictures here.'], ['look', all ? 'Keep the exact look' : 'Keep the exact look', 'Each slide stays as a picture. Answers on a click still work, and activities can be added.']] as const).map(([k, name, about]) =>
      <label key={k}><input type="radio" name={'way' + !!all} checked={value === k} onChange={() => onPick(k)} /><span><b>{name}</b><small>{about}</small></span></label>)}</div>;
}
