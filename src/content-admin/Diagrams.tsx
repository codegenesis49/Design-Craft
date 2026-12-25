// Drawings used by questions and lesson pages. Kept as SVG in the database,
// shown to students as pictures, so nothing inside a file can run.
import { useCallback, useEffect, useState } from 'react';
import { History as HistoryIcon, ImagePlus, Plus } from 'lucide-react';
import { Picture } from '../examprep/ui/Art';
import { download, reason, useAdmin, type DiagramRow } from './api';
import { Area, discard, locked, Modal, Text, useUnsaved } from './controls';
import { HistoryPanel } from './History';

const some = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
export function Diagrams({ open }: { open?: string }) {
  const { call } = useAdmin();
  const [rows, setRows] = useState<DiagramRow[]>();
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [edit, setEdit] = useState<DiagramRow>();
  const load = useCallback(async () => {
    try {
      const list = await call<DiagramRow[]>('diagrams');
      setRows(list);
      setError('');
      return list;
    } catch (e) {
      setError(reason(e));
    }
  }, [call]);
  useEffect(() => {
    void load().then((list) => {
      const d = open && list?.find((x) => x.name === open);
      if (d) setEdit(d);
    });
  }, [load, open]);
  const q = text.trim().toLowerCase();
  const shown = rows?.filter((d) => !q || [d.name, d.title, d.alt, ...d.questions].some((x) => x.toLowerCase().includes(q)));
  return (
    <>
      <div className="ca-head">
        <h2>Diagrams</h2>
        <button className="ep-btn primary" onClick={() => setEdit({ name: '', title: '', alt: '', svg: '', version: 0, questions: [], pages: [] })}>
          <Plus size={16} aria-hidden="true" /> New diagram
        </button>
      </div>
      <p>Choose a diagram by its name in a question or a lesson page. A new drawing replaces the old one everywhere it is used.</p>
      {error && <p className="ca-alert" role="alert">{error}</p>}
      {!rows && !error && <p role="status">Loading diagrams…</p>}
      {rows && (
        <div className="ca-bar">
          <input type="search" aria-label="Search diagrams" placeholder="Search a name, title or question ID" value={text} onChange={(e) => setText(e.target.value)} style={{ maxWidth: '24em' }} />
          <span className="ca-muted">{shown!.length} shown</span>
        </div>
      )}
      <ul className="ca-gallery">
        {shown?.map((d) => (
          <li key={d.name}>
            <button onClick={() => setEdit(d)}>
              <img loading="lazy" src={'data:image/svg+xml,' + encodeURIComponent(d.svg)} alt="" />
              <strong>{d.title}</strong>
              <small>{d.name}</small>
              <small>{d.questions.length + d.pages.length ? `Used in ${some(d.questions.length, 'question')} and ${some(d.pages.length, 'lesson page')}` : 'Not used yet'}</small>
            </button>
          </li>
        ))}
      </ul>
      {edit && <DiagramEditor key={edit.name + edit.version} diagram={edit} onClose={() => setEdit(undefined)} onSaved={async () => { await load(); setEdit(undefined); }} />}
    </>
  );
}

function DiagramEditor({ diagram, onClose, onSaved }: { diagram: DiagramRow; onClose: () => void; onSaved: () => Promise<void> }) {
  const { call, say } = useAdmin();
  const [d, setD] = useState(diagram);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState(false);
  const dirty = JSON.stringify(d) !== JSON.stringify(diagram);
  useUnsaved(dirty);
  const set = (p: Partial<DiagramRow>) => setD((x) => ({ ...x, ...p }));
  async function save() {
    setBusy(true);
    setError('');
    try {
      await call('save_diagram', { diagram: { name: d.name, title: d.title, alt: d.alt, svg: d.svg }, expected: diagram.version || null });
      say(diagram.version ? 'Saved. The new drawing is used everywhere this diagram appears.' : 'Saved. Choose it by name in a question or lesson page.');
      await onSaved();
    } catch (e) {
      setError(reason(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={diagram.version ? diagram.title : 'New diagram'} onClose={() => discard(dirty) && onClose()}>
      <form className="ca-grid" {...locked(busy)} onSubmit={(e) => { e.preventDefault(); void save(); }}>
        {error && <p className="ca-alert wide" role="alert">{error}</p>}
        {d.svg && <div className="wide"><Picture drawing={{ alt: d.alt, svg: d.svg }} /></div>}
        <Text label="Name" hint={diagram.version ? 'The name cannot change, because questions use it.' : 'Small letters, numbers and dashes, e.g. mm-trip'} readOnly={!!diagram.version} value={d.name} onChange={(v) => set({ name: v.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} />
        <Text label="Title" hint="For administrators. Students do not see it." value={d.title} onChange={(v) => set({ title: v })} />
        <Area label="Description for screen readers" rows={3} hint="Say what is in the drawing. Do not give away the answer." value={d.alt} onChange={(v) => set({ alt: v })} />
        <div className="ca-actions wide">
          <label className="ep-btn small ca-upload">
            <ImagePlus size={16} aria-hidden="true" /> {d.svg ? 'Replace the drawing' : 'Upload an SVG file'}
            <input
              type="file"
              accept=".svg,image/svg+xml"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                if (file.size > 200_000) return setError('The SVG file must be smaller than 200 KB.');
                setError('');
                // Editors add a line about XML before the drawing.
                const svg = (await file.text()).replace(/^[\s\S]*?(?=<svg)/, '').trim();
                if (!svg.startsWith('<svg')) return setError('That file is not an SVG drawing.');
                set({ svg });
              }}
            />
          </label>
          {d.svg && <button type="button" className="ep-btn small" onClick={() => download((d.name || 'diagram') + '.svg', d.svg, 'image/svg+xml')}>Download the drawing</button>}
        </div>
        <details className="wide">
          <summary>Edit the SVG code</summary>
          <Area code label="SVG code" rows={12} value={d.svg} onChange={(v) => set({ svg: v })} />
        </details>
        {!!(d.questions.length || d.pages.length) && (
          <p className="ca-muted wide">Used in: {[...d.questions, ...d.pages.map((p) => 'lesson page ' + p)].join(', ')}</p>
        )}
        <div className="ca-actions wide">
          <button className="ep-btn primary" disabled={busy || !dirty}>Save</button>
          {!!diagram.version && (
            <button type="button" className="ep-btn" onClick={() => setHistory(true)}>
              <HistoryIcon size={16} aria-hidden="true" /> History
            </button>
          )}
        </div>
      </form>
      {history && <HistoryPanel entity="diagram" id={diagram.name} current={diagram.version} onClose={() => setHistory(false)} onRestored={() => void onSaved()} />}
    </Modal>
  );
}
