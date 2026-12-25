// Bringing in a PowerPoint or PDF. The original is kept so it can always be
// downloaded; each slide becomes a picture the lesson can show.
import { useMemo, useState } from 'react';
import { Download, FileUp, Trash2, TriangleAlert } from 'lucide-react';
import { useLearning } from '../learning/session';
import { lessons, message, upload, useLessons, type Resource, type Slide } from './api';
import { newBlock, type Block } from './model';
import { Dialog, Note, openFile, Picture, useAction } from './ui';

const TYPES: Record<string, 'pptx' | 'pdf'> = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
};
const LIMIT = 40 * 1024 * 1024;

export function slideBlocks(r: Resource, picked: number[]): Block[] {
  return picked.map((index) => {
    const s = r.slides[index];
    return {
      ...newBlock('slide', 'Teaching slide', 3),
      title: s.title || `${r.name.replace(/\.(pptx|pdf)$/i, '')}: slide ${index + 1}`.slice(0, 160),
      content: { slide: { resource: r.id, index, path: s.path, width: s.width, height: s.height } },
      notes: s.notes ? { teacher: s.notes } : {},
    };
  });
}

export function SlidePicker({ onAdd, onClose, verb = 'Add to lesson' }: { onAdd: (blocks: Block[], r: Resource) => void; onClose: () => void; verb?: string }) {
  const { client, user } = useLearning();
  const { data: list, error, load } = useLessons<Resource[]>(client, 'resources');
  const { note, setNote, run } = useAction();
  const [progress, setProgress] = useState('');
  const [open, setOpen] = useState<Resource>();
  const [picked, setPicked] = useState<number[]>([]);
  const show = (r: Resource) => {
    setOpen(r);
    setPicked(r.slides.flatMap((s, i) => (s.hidden ? [] : [i])));
  };
  async function take(file?: File) {
    if (!file || !user) return;
    setNote(undefined);
    const kind = TYPES[file.type] ?? (/\.pdf$/i.test(file.name) ? 'pdf' : /\.pptx$/i.test(file.name) ? 'pptx' : undefined);
    if (!kind) return setNote({ text: /\.ppt$/i.test(file.name) ? 'This is an old .ppt file. Open it in PowerPoint, save it as .pptx and try again.' : 'Choose a PowerPoint (.pptx) or PDF file.', bad: true });
    if (file.size > LIMIT) return setNote({ text: 'This file is over 40 MB. Compress its pictures in PowerPoint, or split it.', bad: true });
    try {
      setProgress('Opening the file…');
      const data = await file.arrayBuffer();
      const report = (n: number, all: number) => setProgress(`Preparing slide ${n} of ${all}…`);
      const slides = kind === 'pdf' ? await (await import('./slides/pdf')).renderPdf(data, report) : await (await import('./slides/pptx')).renderPptx(data, report);
      const id = crypto.randomUUID();
      const folder = `${user.id}/${id}`;
      const mime = Object.keys(TYPES).find((k) => TYPES[k] === kind)!;
      await upload(client, `${folder}/original.${kind}`, file, mime);
      const rows: Slide[] = [];
      // Four at a time: quick, without swamping a school connection.
      for (let i = 0; i < slides.length; i += 4) {
        setProgress(`Uploading ${Math.min(i + 4, slides.length)} of ${slides.length}…`);
        rows.push(...await Promise.all(slides.slice(i, i + 4).map(async (s, n) => {
          const type = s.blob.type || 'image/png';
          const path = `${folder}/slide-${i + n + 1}.${type.split('/')[1]}`;
          await upload(client, path, s.blob, type);
          return { path, width: s.width, height: s.height, title: s.title, notes: s.notes, missing: s.missing, hidden: s.missing.some((m) => m.startsWith('This slide was hidden')) };
        })));
      }
      const saved = await lessons<Resource>(client, 'save_resource', { id, name: file.name.slice(0, 160), kind, path: `${folder}/original.${kind}`, bytes: file.size, slides: rows });
      void load();
      show(saved);
    } catch (e) {
      setNote({ text: message(e), bad: true });
    } finally {
      setProgress('');
    }
  }
  const lost = useMemo(() => open?.slides.flatMap((s, i) => (s.missing?.length ? [{ n: i + 1, what: s.missing }] : [])) ?? [], [open]);
  return (
    <Dialog title={open ? open.name : 'Add PowerPoint or PDF slides'} onClose={onClose} wide>
      <Note note={note ?? (error ? { text: error, bad: true } : undefined)} />
      {progress ? <p role="status" className="hw-notice">{progress} Keep this page open.</p> : !open ? (
        <>
          <label className="action primary ls-upload"><FileUp size={17} /> Choose a file<input type="file" accept=".pptx,.pdf" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ''; }} /></label>
          <p className="ls-soft">PowerPoint (.pptx) or PDF, up to 40 MB and 120 slides. Files stay private to you. For an exact copy of a complex design, save it as a PDF first.</p>
          {(list?.filter((r) => r.slides.length).length ?? 0) > 0 && <h3>Uploaded before</h3>}
          <ul className="ls-files">
            {list?.filter((r) => r.slides.length).map((r) => (
              <li key={r.id}><button type="button" className="hw-quiet" onClick={() => show(r)}>{r.name}</button>
                <small>{r.slides.length} slides · {new Date(r.created_at).toLocaleDateString('en-GB')}</small>
                <span className="ls-rowtools">
                  <button type="button" className="icon-btn" aria-label={`Download ${r.name}`} onClick={() => void run('get', () => openFile(client, r.path, r.name))}><Download size={17} /></button>
                  <button type="button" className="icon-btn" aria-label={`Delete ${r.name}`} onClick={() => { if (confirm(`Delete ${r.name}? This cannot be undone.`)) void run('delete', () => lessons(client, 'delete_resource', { id: r.id }), 'File deleted.').then(load); }}><Trash2 size={17} /></button>
                </span></li>
            ))}
          </ul>
        </>
      ) : (
        <>
          {lost.length > 0 && (
            <details className="hw-alert" open={lost.length <= 6}><summary><TriangleAlert size={16} /> Check {lost.length} {lost.length === 1 ? 'slide' : 'slides'}: some things could not be copied exactly</summary>
              <ul>{lost.map((x) => <li key={x.n}>Slide {x.n}: {x.what.join('; ')}</li>)}</ul>
              <p>The original file is kept. If a slide looks wrong, save the deck as a PDF and upload that.</p></details>
          )}
          <p className="ls-row"><span>{picked.length} of {open.slides.length} slides chosen</span>
            <span className="hw-chips"><button type="button" className="hw-btn" onClick={() => setPicked(open.slides.map((_, i) => i))}>All</button><button type="button" className="hw-btn" onClick={() => setPicked([])}>None</button>
              <button type="button" className="hw-btn" onClick={() => void run('get', () => openFile(client, open.path, open.name))}><Download size={16} /> Original</button></span></p>
          <ul className="ls-slides">
            {open.slides.map((s, i) => (
              <li key={s.path}><label className={picked.includes(i) ? 'on' : ''}><Picture src={'lesson:' + s.path} alt="" width={s.width} height={s.height} />
                <span><input type="checkbox" checked={picked.includes(i)} onChange={() => setPicked(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i].sort((a, b) => a - b))} /> {i + 1}. {s.title || 'Slide'}</span></label></li>
            ))}
          </ul>
          <p className="ls-row ls-sticky"><button type="button" className="hw-btn" onClick={() => setOpen(undefined)}>Back</button>
            <button type="button" className="action primary" disabled={!picked.length} onClick={() => onAdd(slideBlocks(open, picked), open)}>{verb} ({picked.length})</button></p>
        </>
      )}
    </Dialog>
  );
}
