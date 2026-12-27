// The workbook: every task pupils do in their own copy, in one place, and the
// slide each part is released from.
import { useState } from 'react';
import { BookOpen, FileUp, Link2, Paperclip, Plus, Trash2 } from 'lucide-react';
import { useLearning } from '../../learning/session';
import { message, upload } from '../api';
import type { Design } from '../canvas/doc';
import { mins, move, type Block, type Task } from '../model';
import { Lines } from '../BlockEditor';
import type { Where } from '../questions';
import { TaskList, type Briefs } from '../Tasks';
import { ACTIVITIES, isLinked, isWork, linkWork, newWork, plain } from './activities';
import { Num } from './bits';
import { Convert } from './Dialogs';

/** The words in a Word file. Only its text is read: nothing in it is run. */
async function wordsIn(file: File): Promise<string> {
  const data = await file.arrayBuffer();
  if (/\.pdf$/i.test(file.name)) return (await (await import('../slides/pdf')).renderPdf(data, () => {})).map((p) => p.words ?? '').join('\n');
  const { strFromU8, unzipSync } = await import('fflate');
  let part: Uint8Array | undefined;
  try { part = unzipSync(new Uint8Array(data), { filter: (f) => f.name === 'word/document.xml' && f.originalSize < 40_000_000 })['word/document.xml']; } catch { /* not a zip */ }
  if (!part) throw new Error('Choose a Word (.docx) or PDF file.');
  const doc = new DOMParser().parseFromString(strFromU8(part), 'application/xml');
  return [...doc.getElementsByTagName('w:p')].map((p) => [...p.getElementsByTagName('*')].map((n) => (n.nodeName === 'w:t' ? n.textContent : n.nodeName === 'w:tab' ? '\t' : n.nodeName === 'w:br' ? '\n' : '')).join('')).join('\n');
}

export function WorkbookTab({ list, briefs, onBriefs, onList, design, unit, spec, covers, onShow }: { covers?: Where; list: Block[]; briefs: Briefs; onBriefs: (b: Briefs) => void; onList: (go: (l: Block[]) => Block[], tag?: string) => void; design: Design; unit?: string | null; spec?: string; onShow: (id: string) => void }) {
  const { client, user } = useLearning();
  const [note, setNote] = useState('');
  const [found, setFound] = useState<Block>();
  const books = list.filter(isWork);
  const put = (id: string, c: Partial<Block>, tag?: string) => onList((l) => l.map((b) => (b.id === id ? { ...b, ...c } : b)), tag);
  const add = (tasks: Task[] = [], title?: string) => onList((l) => [...l, newWork(tasks, title ?? `Workbook task ${books.length + 1}`)]);
  const read = async (f?: File) => {
    if (!f) return;
    if (f.size > 40 * 1024 * 1024) return setNote('This file is over 40 MB.');
    setNote('Reading the file…');
    try {
      const words = await wordsIn(f);
      setNote('');
      setFound({ ...newWork([], f.name.replace(/\.(docx|pdf)$/i, '').slice(0, 120)), content: {}, notes: { words } });
    } catch (e) { setNote(message(e)); }
  };
  const attach = async (b: Block, f?: File) => {
    if (!f || !user) return;
    const type = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', txt: 'text/plain', csv: 'text/csv', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }[f.name.split('.').pop()!.toLowerCase()];
    if (!type) return setNote('Attach a PDF, Word, Excel, PowerPoint, text or CSV file.');
    setNote('Uploading…');
    try {
      const path = `${user.id}/${crypto.randomUUID()}/file.${f.name.split('.').pop()!.toLowerCase()}`;
      await upload(client, path, f, type);
      put(b.id, { content: { ...b.content, links: [...(b.content.links ?? []), { title: f.name.slice(0, 80), path }] } });
      setNote('');
    } catch (e) { setNote(message(e)); }
  };
  const n = (b: Block) => list.indexOf(b) + 1;
  return (
    <main className="st-book hw">
      <header className="hw-head"><div><h2><BookOpen size={20} /> Workbook</h2><p>Each pupil gets their own copy, saved as they type. Link a part to a slide and it is released when you launch it there.</p></div>
        <span className="hw-chips"><button type="button" className="action primary" onClick={() => add()}><Plus size={16} /> Add a part</button><label className="hw-btn ls-upload"><FileUp size={16} /> From Word or PDF<input type="file" accept=".docx,.pdf" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ''; }} /></label></span></header>
      {note && <p className="hw-notice" role="status">{note}</p>}
      {!books.length && <section className="panel ls-centre"><h3>No workbook tasks yet</h3><p>Add questions, tables to complete, programming and practical tasks, worked examples and extension work. You can also turn a slide’s own tasks into a workbook activity from the Activity tab.</p></section>}
      {books.map((b, i) => (
        <section key={b.id} className="panel ls-fields">
          <div className="hw-row"><label className="grow">Part {i + 1}<input value={b.title} maxLength={160} onChange={(e) => put(b.id, { title: e.target.value }, 'title' + b.id)} /></label><Num label="Minutes" value={b.minutes} min={0} max={300} onChange={(minutes) => put(b.id, { minutes })} />
            <label className="grow"><span><Link2 size={14} /> Released on</span><select value={isLinked(b) ? b.id : ''} onChange={(e) => onList((l) => linkWork(l, b.id, e.target.value))}><option value="">Its own page, number {n(b)}</option>{list.filter((s) => (s.type === 'slide' && s.content.canvas) || (s.id === b.id && isLinked(b))).map((s) => <option key={s.id} value={s.id}>Slide {n(s)}: {s.title}</option>)}</select></label></div>
          <label>Instructions<textarea className="short" value={b.instructions} maxLength={2000} onChange={(e) => put(b.id, { instructions: e.target.value }, 'ins' + b.id)} /></label>
          <TaskList tasks={b.tasks} briefs={briefs} onBriefs={onBriefs} onChange={(tasks) => put(b.id, { tasks })} unit={unit} spec={spec} covers={covers} help />
          <details><summary>Success criteria, support and files</summary><div className="ls-fields"><Lines label="Success criteria, one per line" value={b.content.criteria ?? []} onChange={(criteria) => put(b.id, { content: { ...b.content, criteria: criteria.length ? criteria : undefined } }, 'crit' + b.id)} />
            <label className="ls-tick"><input type="checkbox" checked={b.settings.support === 'full'} onChange={(e) => put(b.id, { settings: { ...b.settings, support: e.target.checked ? 'full' : 'none' } })} /> Word banks and sentence starters</label>
            <p className="hw-chips"><label className="hw-btn ls-upload"><Paperclip size={15} /> Attach a file for pupils<input type="file" onChange={(e) => { void attach(b, e.target.files?.[0]); e.target.value = ''; }} /></label>{b.content.links?.map((x, k) => <span key={k} className="hw-tag">{x.title} <button type="button" className="hw-quiet" onClick={() => put(b.id, { content: { ...b.content, links: b.content.links!.filter((_, m) => m !== k) } })}>Remove</button></span>)}</p></div></details>
          <p className="ls-row"><span className="ls-soft">{b.settings.hold ? 'Waits for you to press Launch' : 'Opens when you reach it'} · {mins(b.minutes)}</span><span className="hw-chips"><button type="button" className="hw-btn" onClick={() => onShow(b.id)}>Go to slide {n(b)}</button>
            <button type="button" className="hw-btn danger" onClick={() => { if (!b.tasks.length || confirm(`Remove “${b.title}” and its tasks?${isLinked(b) ? ' The slide stays.' : ''}`)) onList((l) => (isLinked(b) ? l.map((x) => (x.id === b.id ? plain(x) : x)) : l.filter((x) => x.id !== b.id))); }}><Trash2 size={15} /> Remove</button>
            {i > 0 && !isLinked(b) && <button type="button" className="hw-btn" onClick={() => onList((l) => move(l, l.findIndex((x) => x.id === b.id), l.findIndex((x) => x.id === books[i - 1].id)))}>Move up</button>}</span></p>
        </section>
      ))}
      {found && <Convert block={found} design={design} start={ACTIVITIES.find((a) => a.id === 'workbook')} onClose={() => setFound(undefined)} onDone={(_, r) => { add(r.tasks, found.title); setFound(undefined); }} />}
    </main>
  );
}
