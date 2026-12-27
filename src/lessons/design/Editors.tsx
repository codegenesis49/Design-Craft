// Preparing design work: a demonstration to model from, and a task with its
// starting diagram and model answer. Any lesson, on any topic, uses these.
import { useState } from 'react';
import { Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import type { ArtifactData, MindMapType } from '../../types';
import type { Task } from '../model';
import { Dialog } from '../ui';
import { DesignCanvas } from './DesignCanvas';
import { DesignPicture } from './DesignPicture';
import { EMPTY, hasArt, MAP_NAMES, mindMap, TOOL_NAMES, WORD_NAMES, type DesignSetup, type DesignTool, type WordKind } from './doc';

function Kind({ tool, type, onChange }: { tool: DesignTool; type?: MindMapType; onChange: (tool: DesignTool, type?: MindMapType) => void }) {
  return (
    <div className="hw-row">
      <label>Diagram<select value={tool} onChange={(e) => onChange(e.target.value as DesignTool, e.target.value === 'mindmap' ? 'library' : undefined)}>{Object.entries(TOOL_NAMES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      {tool === 'mindmap' && <label>Type of mind map<select value={type ?? 'library'} onChange={(e) => onChange(tool, e.target.value as MindMapType)}>{Object.entries(MAP_NAMES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>}
    </div>
  );
}

/** One saved diagram: what it looks like, and ways to draw or remove it. */
export function ArtField({ label, hint, art, tool, type, brief, from, fromLabel, onChange }: {
  label: string; hint: string; art?: ArtifactData; tool: DesignTool; type?: MindMapType; brief?: string; from?: ArtifactData; fromLabel?: string; onChange: (a?: ArtifactData) => void;
}) {
  const [open, setOpen] = useState<'' | 'draw' | 'list'>('');
  return (
    <div><b>{label}</b><small>{hint}</small>
      {hasArt(art) ? <DesignPicture art={art} type={type} /> : <p className="ls-soft">Not added.</p>}
      <span className="hw-chips"><button type="button" className="hw-btn" onClick={() => setOpen('draw')}><Pencil size={15} /> {hasArt(art) ? 'Edit' : 'Draw it'}</button>
        {tool === 'mindmap' && <button type="button" className="hw-btn" onClick={() => setOpen('list')}>Type a list</button>}
        {hasArt(from) && <button type="button" className="hw-btn" onClick={() => onChange(structuredClone(from))}><Copy size={15} /> {fromLabel}</button>}
        {hasArt(art) && <button type="button" className="hw-btn" onClick={() => onChange(undefined)}><Trash2 size={15} /> Remove</button>}</span>
      {open === 'draw' && <Draw title={label} art={art} tool={tool} type={type} brief={brief} onClose={() => setOpen('')} onSave={(a) => { onChange(hasArt(a) ? a : undefined); setOpen(''); }} />}
      {open === 'list' && <FromList type={type} onClose={() => setOpen('')} onSave={(a) => { onChange(a); setOpen(''); }} />}
    </div>
  );
}
function Draw({ title, art, tool, type, brief, onSave, onClose }: { title: string; art?: ArtifactData; tool: DesignTool; type?: MindMapType; brief?: string; onSave: (a: ArtifactData) => void; onClose: () => void }) {
  const [now, setNow] = useState(art ?? EMPTY);
  return (
    <Dialog title={title} onClose={onClose} wide>
      <div className="ds-setup"><DesignCanvas tool={tool} mapType={type} brief={brief} value={art} onChange={setNow} /></div>
      <p className="hw-chips ls-sticky"><button type="button" className="action primary" onClick={() => onSave(now)}>Save diagram</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}
/** "Trips: dates, prices" on each line makes a main node with two sub-nodes. */
export function readList(text: string): [string, string[]][] {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 12).map((l) => {
    const [main, rest = ''] = l.split(/:(.*)/s);
    return [main.trim().slice(0, 60), rest.split(',').map((x) => x.trim().slice(0, 60)).filter(Boolean).slice(0, 10)];
  });
}
function FromList({ type, onSave, onClose }: { type?: MindMapType; onSave: (a: ArtifactData) => void; onClose: () => void }) {
  const [centre, setCentre] = useState('');
  const [text, setText] = useState('');
  const list = readList(text);
  const art = centre.trim() ? mindMap(centre.trim().slice(0, 60), list, type) : undefined;
  return (
    <Dialog title="Type a mind map" onClose={onClose} wide>
      <label>Central idea<input autoFocus value={centre} maxLength={60} onChange={(e) => setCentre(e.target.value)} /></label>
      <label>One main node on each line, then its sub-nodes<textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={'Trips: Dates, Prices\nContact: Phone, Address'} /></label>
      {art && <div className="ds-large"><DesignPicture art={art} type={type} /></div>}
      <p className="hw-chips"><button type="button" className="action primary" disabled={!art || !list.length} onClick={() => art && onSave(art)}>Use this mind map</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}

/** What the teacher will model, saved with the lesson and private to them. */
export function SetupEditor({ setup, onChange }: { setup?: DesignSetup; onChange: (s?: DesignSetup) => void }) {
  if (!setup) return (
    <section className="ds-setup"><h3>Model in DesignCraft</h3><p className="ls-soft">Prepare a scenario and a diagram to build in front of the class.</p>
      <p><button type="button" className="hw-btn" onClick={() => onChange({ tool: 'mindmap', map_type: 'library' })}><Plus size={15} /> Add a DesignCraft demonstration</button></p></section>
  );
  const set = (p: Partial<DesignSetup>) => onChange({ ...setup, ...p });
  const words = setup.words ?? [];
  const story = setup.scenario ?? { title: '', text: '' };
  return (
    <section className="ds-setup"><header className="ls-row"><h3>Model in DesignCraft</h3><button type="button" className="hw-quiet" onClick={() => { if (confirm('Remove this demonstration?')) onChange(undefined); }}><Trash2 size={14} /> Remove</button></header>
      <Kind tool={setup.tool} type={setup.map_type} onChange={(tool, map_type) => set(tool === setup.tool ? { map_type } : { tool, map_type, start: undefined, example: undefined })} />
      <label>Scenario title<input value={story.title} maxLength={120} onChange={(e) => set({ scenario: { ...story, title: e.target.value } })} /></label>
      <label>Scenario, shown beside the diagram<textarea value={story.text} maxLength={3000} onChange={(e) => set({ scenario: { ...story, text: e.target.value } })} /></label>
      <fieldset className="ds-words"><legend>Phrases to highlight in the scenario</legend>
        {words.map((w, i) => (
          <div key={i}><input aria-label={`Phrase ${i + 1}`} value={w.text} maxLength={80} onChange={(e) => set({ words: words.map((x, n) => (n === i ? { ...x, text: e.target.value } : x)) })} />
            <select aria-label={`Phrase ${i + 1} becomes`} value={w.kind} onChange={(e) => set({ words: words.map((x, n) => (n === i ? { ...x, kind: e.target.value as WordKind } : x)) })}>{Object.entries(WORD_NAMES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
            <button type="button" className="icon-btn" aria-label={`Remove phrase ${i + 1}`} onClick={() => set({ words: words.filter((_, n) => n !== i) })}><Trash2 size={16} /></button>
            {w.text.trim() && !story.text.toLowerCase().includes(w.text.trim().toLowerCase()) && <small className="hw-alert">Not in the scenario</small>}</div>
        ))}
        <button type="button" className="hw-quiet" disabled={words.length >= 40} onClick={() => set({ words: [...words, { text: '', kind: 'main' }] })}><Plus size={14} /> Add a phrase</button>
      </fieldset>
      <div className="ds-previews">
        <ArtField label="Prepared example" hint="Also used for the step-by-step demonstration." art={setup.example} tool={setup.tool} type={setup.map_type} brief={story.text} onChange={(example) => set({ example })} />
        <ArtField label="Part-finished diagram" hint="Complete it with the class." art={setup.start} tool={setup.tool} type={setup.map_type} brief={story.text} from={setup.example} fromLabel="Copy the example" onChange={(start) => set({ start })} />
      </div>
    </section>
  );
}

type Design = Extract<Task, { kind: 'design' }>;
export function DesignTaskForm({ task, onSave, onClose }: { task?: Design; onSave: (t: Design) => void; onClose: () => void }) {
  const [t, setT] = useState<Design>(task ?? { kind: 'design', tool: 'mindmap', map_type: 'library', title: '', prompt: '', marks: 6 });
  const set = (p: Partial<Design>) => setT((x) => ({ ...x, ...p }));
  const key = t.key ?? {};
  return (
    <Dialog title={task ? 'Edit design task' : 'Add a design task'} onClose={onClose} wide>
      <div className="ds-setup">
        <Kind tool={t.tool} type={t.map_type} onChange={(tool, map_type) => set(tool === t.tool ? { map_type } : { tool, map_type, starter: undefined, key: undefined })} />
        <div className="hw-row"><label className="grow">Title<input value={t.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} /></label>
          <label className="ls-min">Marks<input type="number" min={0} max={60} value={t.marks} onChange={(e) => set({ marks: Math.max(0, Math.min(60, Number(e.target.value) || 0)) })} /></label></div>
        <label>Scenario and instructions for pupils<textarea value={t.prompt} maxLength={3000} onChange={(e) => set({ prompt: e.target.value })} /></label>
        <label>Hint pupils can open (optional)<input value={t.help ?? ''} maxLength={600} onChange={(e) => set({ help: e.target.value || undefined })} /></label>
        <div className="ds-previews">
          <ArtField label="Starting diagram" hint="Leave empty for a blank canvas." art={t.starter as ArtifactData | undefined} tool={t.tool} type={t.map_type} brief={t.prompt} from={key.art} fromLabel="Copy the model answer" onChange={(starter) => set({ starter })} />
          <ArtField label="Model answer" hint="Hidden from pupils until you release it." art={key.art} tool={t.tool} type={t.map_type} brief={t.prompt} onChange={(art) => set({ key: { ...key, art } })} />
        </div>
        <label>Notes with the model answer (optional)<textarea className="short" value={key.notes ?? ''} maxLength={2000} onChange={(e) => set({ key: { ...key, notes: e.target.value || undefined } })} /></label>
      </div>
      <p className="hw-chips ls-sticky"><button type="button" className="action primary" disabled={!t.prompt.trim()} onClick={() => onSave({ ...t, title: t.title.trim() || TOOL_NAMES[t.tool], prompt: t.prompt.trim(), key: key.art || key.notes ? key : undefined })}>Save task</button><button type="button" className="hw-btn" onClick={onClose}>Cancel</button></p>
    </Dialog>
  );
}
