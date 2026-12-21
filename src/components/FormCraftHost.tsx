import { useEffect, useRef, useState } from 'react';
import { useWorkspace } from '../data/workspace';
import { bytesSnapshot, snapshotBytes, validSnapshot } from '../data/formStore';
import type { Saved } from '../data/databaseStore';
import CloudStatus from './CloudStatus';

/**
 * Hosts the sandboxed FormCraft studio and saves its work by name: browser
 * storage for guests, the learner's account when signed in. The studio
 * sends snapshots through postMessage; nothing inside it was rebuilt.
 */
export default function FormCraftHost() {
  const { forms, formCloud } = useWorkspace();
  const frame = useRef<HTMLIFrameElement>(null);
  const [saved, setSaved] = useState<Saved[] | null>(null);
  const [current, setCurrent] = useState('My form');
  const [status, setStatus] = useState('');
  const ready = useRef(false);
  const currentRef = useRef(current);
  currentRef.current = current;
  const savedRef = useRef(saved);
  savedRef.current = saved;

  const send = (name: string, items = savedRef.current) => {
    if (!ready.current || !items) return;
    const item = items.find(s => s.name === name);
    const snapshot = item ? bytesSnapshot(item.bytes) : null;
    frame.current?.contentWindow?.postMessage({ type: 'formcraft:load', snapshot: validSnapshot(snapshot) ? snapshot : null }, '*');
  };

  useEffect(() => {
    let live = true;
    forms.listProjects().then(items => {
      if (!live) return;
      const sorted = [...items].sort((a, b) => b.updated - a.updated);
      setSaved(sorted);
      if (sorted[0]) setCurrent(sorted[0].name);
      send(sorted[0]?.name ?? currentRef.current, sorted);
    }, () => { if (live) { setSaved([]); setStatus('Saved forms could not be read on this browser.'); } });
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !e.data || typeof e.data !== 'object') return;
      if (e.data.type === 'formcraft:ready') {
        ready.current = true;
        send(currentRef.current);
      } else if (e.data.type === 'formcraft:changed' && validSnapshot(e.data.snapshot) && savedRef.current) {
        const name = currentRef.current;
        const bytes = snapshotBytes(e.data.snapshot);
        forms.saveProject(name, bytes).then(() => {
          setSaved(old => [{ name, bytes, updated: Date.now() }, ...(old ?? []).filter(s => s.name !== name)]);
          setStatus(formCloud ? '' : 'Saved on this browser');
        }, () => setStatus('Could not save this form. Use Print report to keep a copy.'));
      }
    };
    window.addEventListener('message', onMessage);
    return () => { live = false; window.removeEventListener('message', onMessage); };
  }, [forms]);

  function open(name: string) {
    setCurrent(name);
    send(name);
  }
  function create() {
    const name = window.prompt('Name for the new form', 'Registration form')?.trim().slice(0, 160);
    if (!name) return;
    if (saved?.some(s => s.name === name)) { setStatus('A form with that name already exists.'); return; }
    setCurrent(name);
    setStatus('');
    frame.current?.contentWindow?.postMessage({ type: 'formcraft:load', snapshot: null }, '*');
  }
  async function remove() {
    if (!saved?.some(s => s.name === current)) return;
    if (!window.confirm(`Delete “${current}”${formCloud ? ' from your account' : ' from this browser'}?`)) return;
    await forms.deleteProject(current);
    const rest = (saved ?? []).filter(s => s.name !== current);
    setSaved(rest);
    open(rest[0]?.name ?? 'My form');
  }

  const names = Array.from(new Set([current, ...(saved ?? []).map(s => s.name)]));
  return (
    <>
      <div className="formcraft-bar" role="toolbar" aria-label="FormCraft saved forms">
        <label>
          Form{' '}
          <select value={current} onChange={e => open(e.target.value)} disabled={!saved}>
            {names.map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <button type="button" onClick={create} disabled={!saved}>New form</button>
        <button type="button" onClick={() => void remove()} disabled={!saved?.some(s => s.name === current)}>Delete form</button>
        <span className="formcraft-bar-note">
          {status || (formCloud ? 'Saved to your account automatically.' : 'Saved on this browser. Sign in to keep forms in your account.')}
        </span>
        <CloudStatus />
      </div>
      <iframe ref={frame} className="formcraft-studio" title="FormCraft Studio" src="./formcraft/index.html"
        sandbox="allow-scripts allow-modals allow-forms" />
    </>
  );
}
