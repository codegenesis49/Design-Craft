// Definitions shown beside technical words across ExamPrep. A change here
// reaches every question that uses the word.
import { useCallback, useEffect, useState } from 'react';
import { History as HistoryIcon, Plus } from 'lucide-react';
import { reason, useAdmin, type TermRow } from './api';
import { Area, discard, Lines, locked, Modal, plain, StatusPill, Text, useUnsaved } from './controls';
import { HistoryPanel } from './History';

export function Terminology({ open }: { open?: string }) {
  const { call, course, say } = useAdmin();
  const [rows, setRows] = useState<TermRow[]>();
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [edit, setEdit] = useState<TermRow>();
  const load = useCallback(async () => {
    try {
      const list = await call<TermRow[]>('terms', { course });
      setRows(list);
      setError('');
      return list;
    } catch (e) {
      setError(reason(e));
    }
  }, [call, course]);
  useEffect(() => {
    setRows(undefined);
    setPicked([]);
    void load().then((list) => {
      const t = open && list?.find((x) => x.id === open);
      if (t) setEdit(t);
    });
  }, [load, open]);
  async function publish(to: 'draft' | 'published') {
    try {
      const { changed } = await call<{ changed: number }>('set_term_status', { ids: picked, status: to });
      say(`${changed} ${changed === 1 ? 'term is' : 'terms are'} now ${to === 'published' ? 'published' : 'hidden from students'}.`);
      setPicked([]);
      await load();
    } catch (e) {
      setError(reason(e));
    }
  }
  const q = text.trim().toLowerCase();
  const shown = rows?.filter((t) => (!status || t.status === status) && (!q || [t.term, ...t.aliases, t.definition, ...t.specs].some((x) => x.toLowerCase().includes(q))));
  return (
    <>
      <div className="ca-head">
        <h2>Terminology</h2>
        <button className="ep-btn primary" onClick={() => setEdit({ id: '', term: '', aliases: [], definition: '', course, specs: [], status: 'draft', version: 0 })}>
          <Plus size={16} aria-hidden="true" /> New term
        </button>
      </div>
      <p>Students see a definition when they press the information button beside a word. One change here updates it everywhere.</p>
      {error && <p className="ca-alert" role="alert">{error}</p>}
      <div className="ca-bar">
        <input type="search" aria-label="Search terminology" placeholder="Search a word, definition or point" value={text} onChange={(e) => setText(e.target.value)} style={{ maxWidth: '24em' }} />
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: 'auto' }}>
          <option value="">Any status</option>
          <option value="draft">Draft</option>
          <option value="published">Published</option>
        </select>
        <span className="ca-muted">{shown?.length ?? 0} shown</span>
        <span className="ca-push" />
        {shown && (
          <button className="ep-btn small" onClick={() => setPicked(picked.length ? [] : shown.map((t) => t.id))}>
            {picked.length ? 'Clear selection' : 'Select all shown'}
          </button>
        )}
        <button className="ep-btn small primary" disabled={!picked.length} onClick={() => void publish('published')}>Publish {picked.length || ''}</button>
        <button className="ep-btn small" disabled={!picked.length} onClick={() => void publish('draft')}>Unpublish</button>
      </div>
      {!rows && !error && <p role="status">Loading terminology…</p>}
      {rows?.length === 0 && <p className="ca-note">No terms yet.</p>}
      <ul className="ca-list">
        {shown?.map((t) => (
          <li key={t.id} className="ca-pick">
            <input type="checkbox" aria-label={'Select ' + t.term} checked={picked.includes(t.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, t.id] : picked.filter((x) => x !== t.id))} />
            <button className="ca-open" onClick={() => setEdit(t)}>
              <strong>{t.term}</strong> <StatusPill status={t.status} />
              <small>{t.definition}</small>
              <small>{t.specs.join(', ')}{t.aliases.length ? ' · also ' + t.aliases.join(', ') : ''}</small>
            </button>
          </li>
        ))}
      </ul>
      {edit && <TermEditor key={edit.id + edit.version} term={edit} onClose={() => setEdit(undefined)} onSaved={async () => { await load(); setEdit(undefined); }} />}
    </>
  );
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);

function TermEditor({ term, onClose, onSaved }: { term: TermRow; onClose: () => void; onSaved: () => Promise<void> }) {
  const { call, say } = useAdmin();
  const [t, setT] = useState(term);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState(false);
  const dirty = JSON.stringify(t) !== JSON.stringify(term);
  useUnsaved(dirty);
  const set = (p: Partial<TermRow>) => setT({ ...t, ...p });
  async function save(status: TermRow['status']) {
    if (!t.term.trim() || !t.definition.trim()) return setError('A term needs a name and a definition.');
    setBusy(true);
    setError('');
    try {
      await call('save_term', { term: { ...t, id: t.id || slug(t.term), status }, expected: term.version || null });
      say(status === 'published' ? 'Saved. Students see this definition everywhere the word is used.' : 'Saved as a draft. Students do not see it.');
      await onSaved();
    } catch (e) {
      setError(reason(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={term.version ? term.term : 'New term'} onClose={() => discard(dirty) && onClose()}>
      <form className="ca-grid" {...locked(busy)} onSubmit={(e) => { e.preventDefault(); void save(t.status); }}>
        {error && <p className="ca-alert wide" role="alert">{error}</p>}
        <Text label="Term" value={t.term} onChange={(v) => set({ term: v })} />
        <Text label="Specification points" hint="Separated by commas, e.g. 3.5.3" value={t.specs.join(', ')} onChange={(v) => set({ specs: v.trim() ? v.split(/,\s*/) : [] })} />
        <Area label="Definition" rows={3} hint="One or two short sentences in plain English." value={t.definition} onChange={(v) => set({ definition: v })} />
        <Area label="Example" rows={2} hint="Optional." value={t.example} onChange={(v) => set({ example: v || undefined })} />
        <Lines label="Other wordings" hint="One per line, such as plurals and short forms." rows={3} {...plain} value={t.aliases} onChange={(v) => set({ aliases: v })} />
        <div className="ca-actions wide">
          <button className="ep-btn primary" disabled={busy || !dirty}>Save</button>
          <button type="button" className="ep-btn" disabled={busy} onClick={() => void save(t.status === 'published' ? 'draft' : 'published')}>
            {t.status === 'published' ? 'Unpublish' : 'Save and publish'}
          </button>
          {!!term.version && (
            <button type="button" className="ep-btn" onClick={() => setHistory(true)}>
              <HistoryIcon size={16} aria-hidden="true" /> History
            </button>
          )}
        </div>
      </form>
      {history && <HistoryPanel entity="term" id={term.id} current={term.version} onClose={() => setHistory(false)} onRestored={() => void onSaved()} />}
    </Modal>
  );
}
