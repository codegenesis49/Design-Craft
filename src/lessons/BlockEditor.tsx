// Editing one activity. Each type shows the few fields it needs; the rest wait
// under "More".
import { useState, type ReactNode } from 'react';
import { ImagePlus, Plus, Trash2 } from 'lucide-react';
import { useLearning } from '../learning/session';
import { message, upload, type BlockType } from './api';
import { ART, ART_NAMES } from './art';
import { DEFAULT_STAGES, duration, type Block, type Content } from './model';
import { uploadPicture } from './OwnQuestion';
import { SetupEditor } from './design/Editors';
import { SettingsForm } from './SettingsForm';
import { TaskList, type Briefs } from './Tasks';
import { Picture } from './ui';

type Field = 'text' | 'items' | 'question' | 'stages' | 'steps' | 'criteria' | 'image' | 'art' | 'table' | 'code' | 'links';
const MAIN: Record<string, Field[]> = {
  title: ['text'], objectives: ['items'], criteria: ['criteria'], slide: ['text', 'image'], modelling: ['steps'], whiteboard: ['question'],
  think_pair_share: ['question', 'stages'], discussion: ['question', 'items'], turn_talk: ['question'], peer_assessment: ['text', 'criteria'], homework: ['text'], keywords: ['table'], starter_review: [], model_review: [], plenary: ['items'],
};
const ALL: [Field, string][] = [['text', 'Text'], ['question', 'Question'], ['items', 'Bullet points'], ['criteria', 'Success criteria'], ['steps', 'Worked steps'], ['image', 'Picture'], ['art', 'Diagram'], ['table', 'Table'], ['code', 'Code'], ['links', 'Links and files']];
const ITEMS: Record<string, string> = { objectives: 'Objectives, one per line', discussion: 'Talking points, one per line' };
const filled = (c: Content, f: Field) => { const v = c[f]; return Array.isArray(v) ? v.length > 0 : f === 'table' ? !!c.table : !!v; };

export function BlockEditor({ block: b, type, briefs, onChange, onBriefs, unit, spec }: {
  block: Block; type?: BlockType; briefs: Briefs; onChange: (b: Block) => void; onBriefs: (b: Briefs) => void; unit?: string | null; spec?: string;
}) {
  const set = (p: Partial<Block>) => onChange({ ...b, ...p });
  const put = (p: Partial<Content>) => {
    const content = { ...b.content, ...p };
    for (const k of Object.keys(content) as Field[]) if (content[k] === undefined || content[k] === '') delete content[k];
    set({ content });
  };
  const [added, setAdded] = useState<Field[]>([]);
  const main = MAIN[b.type] ?? ['text'];
  const fields = [...main, ...ALL.map(([f]) => f).filter((f) => !main.includes(f) && (filled(b.content, f) || added.includes(f)))];
  const staged = (b.content.stages?.length ?? 0) > 0;
  const tasks = type?.response === 'tasks' || type?.response === 'work';
  return (
    <div className="ls-fields">
      <div className="hw-row"><label className="grow">Title<input value={b.title} maxLength={160} onChange={(e) => set({ title: e.target.value })} /></label>
        <label className="ls-min">Minutes<input type="number" min={0} max={300} step={0.5} value={b.minutes} disabled={staged} onChange={(e) => set({ minutes: Math.max(0, Math.min(300, Number(e.target.value) || 0)) })} /></label></div>
      <label>Instructions for pupils<textarea className="short" value={b.instructions} maxLength={2000} placeholder={type?.hint} onChange={(e) => set({ instructions: e.target.value })} /></label>
      {b.content.slide && <Picture className="ls-slide" src={'lesson:' + b.content.slide.path} alt={`Slide ${b.content.slide.index + 1}`} width={b.content.slide.width} height={b.content.slide.height} />}
      {fields.filter((f) => !(b.content.slide && main.includes(f) && !filled(b.content, f))).map((f) => <FieldEditor key={f} field={f} block={b} put={put} set={set} />)}
      {(b.type === 'modelling' || b.notes.design) && <SetupEditor setup={b.notes.design} onChange={(design) => set({ notes: { ...b.notes, design } })} />}
      {b.type === 'starter_review' && <p className="ls-soft">In the lesson this shows the questions and answers from the Do Now before it. There is nothing to add.</p>}
      {b.type === 'model_review' && <p className="ls-soft">In the lesson this shows the class’s work from the activity before it, with a button to release the model answer.</p>}
      {tasks && <section><h3>{type?.response === 'work' ? 'Workbook tasks' : 'Questions and tasks'}</h3>
        <TaskList tasks={b.tasks} briefs={briefs} onChange={(t) => set({ tasks: t })} onBriefs={onBriefs} unit={unit} spec={spec} help={type?.response === 'work'} /></section>}
      <div className="hw-chips ls-addmore" role="group" aria-label="Add more to this activity">
        <span className="ls-soft">Add:</span>
        {ALL.filter(([f]) => !fields.includes(f)).map(([f, label]) => <button key={f} type="button" className="hw-quiet" onClick={() => setAdded([...added, f])}>{label}</button>)}
      </div>
      <section className="ls-private panel"><p className="ls-soft">Only you see these</p>
        <label>Teacher notes<textarea value={b.notes.teacher ?? ''} maxLength={8000} onChange={(e) => set({ notes: { ...b.notes, teacher: e.target.value || undefined } })} /></label>
        <label>Model answer, hidden until you reveal it<textarea className="short" value={b.notes.model ?? ''} maxLength={8000} onChange={(e) => set({ notes: { ...b.notes, model: e.target.value || undefined } })} /></label>
      </section>
      <details><summary>Settings</summary><SettingsForm settings={b.settings} onChange={(settings) => set({ settings })} type={b.type} tasks={tasks} /></details>
    </div>
  );
}

/** One item per line, keeping blank lines while typing. */
export function Lines({ value, onChange, label, rows = 4, hint }: { value: string[]; onChange: (v: string[]) => void; label: string; rows?: number; hint?: string }) {
  const [text, setText] = useState(value.join('\n'));
  return <label>{label}<textarea rows={rows} value={text} placeholder={hint} onChange={(e) => { setText(e.target.value); onChange(e.target.value.split('\n').map((x) => x.trim()).filter(Boolean)); }} /></label>;
}

function FieldEditor({ field, block, put, set }: { field: Field; block: Block; put: (c: Partial<Content>) => void; set: (p: Partial<Block>) => void }) {
  const { client, user } = useLearning();
  const [note, setNote] = useState('');
  const c = block.content;
  const send = async (go: () => Promise<void>) => {
    setNote('Uploading…');
    try { await go(); setNote(''); } catch (e) { setNote(message(e)); }
  };
  const group = (label: string, body: ReactNode) => <fieldset className="ls-fields"><legend>{label}</legend>{body}{note && <p className="hw-notice" role="status">{note}</p>}</fieldset>;
  switch (field) {
    case 'text': return <label>Text<textarea value={c.text ?? ''} maxLength={8000} onChange={(e) => put({ text: e.target.value })} /></label>;
    case 'question': return <label>Question<textarea className="short" value={c.question ?? ''} maxLength={1000} onChange={(e) => put({ question: e.target.value })} /></label>;
    case 'code': return <label>Code<textarea className="ls-codebox" spellCheck={false} value={c.code ?? ''} maxLength={8000} onChange={(e) => put({ code: e.target.value })} /></label>;
    case 'items': return <Lines key={block.id} label={ITEMS[block.type] ?? 'Bullet points, one per line'} value={c.items ?? []} onChange={(items) => put({ items: items.length ? items : undefined })} />;
    case 'criteria': return <Lines key={block.id} label="Success criteria, one per line" hint="I can explain what an operating system does." value={c.criteria ?? []} onChange={(criteria) => put({ criteria: criteria.length ? criteria : undefined })} />;
    case 'stages': {
      const stages = c.stages ?? DEFAULT_STAGES;
      const change = (next: typeof stages) => set({ content: { ...c, stages: next }, minutes: Math.round((next.reduce((s, x) => s + x.seconds, 0) / 60) * 10) / 10 });
      return group('Timed stages. The board changes by itself', <>
        {stages.map((s, i) => (
          <div key={i} className="ls-optrow ls-stagerow"><input aria-label={`Stage ${i + 1} name`} value={s.title} maxLength={40} onChange={(e) => change(stages.map((x, n) => (n === i ? { ...x, title: e.target.value } : x)))} />
            <input aria-label={`Stage ${i + 1} seconds`} type="number" min={5} max={3600} step={5} value={s.seconds} onChange={(e) => change(stages.map((x, n) => (n === i ? { ...x, seconds: Math.max(5, Math.min(3600, Number(e.target.value) || 5)) } : x)))} />
            <input aria-label={`Stage ${i + 1} instruction`} value={s.text} maxLength={200} onChange={(e) => change(stages.map((x, n) => (n === i ? { ...x, text: e.target.value } : x)))} />
            {stages.length > 1 && <button type="button" className="icon-btn" aria-label={`Remove stage ${i + 1}`} onClick={() => change(stages.filter((_, n) => n !== i))}><Trash2 size={16} /></button>}</div>
        ))}
        <p className="ls-row"><button type="button" className="hw-quiet" disabled={stages.length >= 8} onClick={() => change([...stages, { title: 'Next', text: '', seconds: 60 }])}><Plus size={14} /> Add a stage</button><span className="ls-soft">Seconds for each stage. {duration(stages.reduce((s, x) => s + x.seconds, 0))} in all.</span></p>
      </>);
    }
    case 'steps': {
      const steps = c.steps?.length ? c.steps : [{ text: '' }];
      const change = (next: { text: string; code?: string }[]) => put({ steps: next });
      return group('Worked steps. You reveal them one at a time', <>
        {steps.map((s, i) => (
          <div key={i} className="ls-optrow top"><b className="ls-number">{i + 1}</b>
            <div className="ls-fields grow"><textarea className="short" aria-label={`Step ${i + 1}`} value={s.text} maxLength={2000} onChange={(e) => change(steps.map((x, n) => (n === i ? { ...x, text: e.target.value } : x)))} />
              {s.code !== undefined && <textarea className="ls-codebox short" spellCheck={false} aria-label={`Step ${i + 1} code`} value={s.code} onChange={(e) => change(steps.map((x, n) => (n === i ? { ...x, code: e.target.value } : x)))} />}
              {s.code === undefined && <button type="button" className="hw-quiet" onClick={() => change(steps.map((x, n) => (n === i ? { ...x, code: '' } : x)))}>Add code</button>}</div>
            <button type="button" className="icon-btn" aria-label={`Remove step ${i + 1}`} onClick={() => change(steps.filter((_, n) => n !== i))}><Trash2 size={16} /></button></div>
        ))}
        <button type="button" className="hw-quiet" disabled={steps.length >= 20} onClick={() => change([...steps, { text: '' }])}><Plus size={14} /> Add a step</button></>);
    }
    case 'image': return group('Picture', <>
      {c.image && <Picture className="ls-thumb" src={/^(https?:|\/|\.)/.test(c.image) ? c.image : 'lesson:' + c.image} alt={c.alt ?? ''} />}
      <span className="hw-chips"><label className="hw-btn ls-upload"><ImagePlus size={16} /> {c.image ? 'Change picture' : 'Add a picture'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f && user) void send(async () => put({ image: await uploadPicture(client, user.id, f) })); }} /></label>
        {c.image && <button type="button" className="hw-btn" onClick={() => put({ image: undefined, alt: undefined })}>Remove</button>}</span>
      {c.image && <label>Describe the picture for pupils who cannot see it<input value={c.alt ?? ''} maxLength={300} onChange={(e) => put({ alt: e.target.value })} /></label>}</>);
    case 'art': {
      const Art = c.art ? ART[c.art] : undefined;
      return group('Diagram', <><select aria-label="Diagram" value={c.art ?? ''} onChange={(e) => put({ art: e.target.value })}><option value="">None</option>{Object.entries(ART_NAMES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>{Art && <figure className="ls-art"><Art /></figure>}</>);
    }
    case 'table': {
      const t = c.table ?? { head: ['', ''], rows: [['', '']] };
      const cell = (r: number, k: number, v: string) => put({ table: { ...t, rows: t.rows.map((row, i) => (i === r ? row.map((x, j) => (j === k ? v : x)) : row)) } });
      return group('Table', <>
        <div className="hw-scroll ls-edit-table"><table><thead><tr>{t.head.map((h, k) => <th key={k}><input aria-label={`Heading ${k + 1}`} placeholder="Heading" value={h} onChange={(e) => put({ table: { ...t, head: t.head.map((x, j) => (j === k ? e.target.value : x)) } })} /></th>)}</tr></thead>
          <tbody>{t.rows.map((row, r) => <tr key={r}>{row.map((x, k) => <td key={k}><input aria-label={`Row ${r + 1}, column ${k + 1}`} value={x} onChange={(e) => cell(r, k, e.target.value)} /></td>)}</tr>)}</tbody></table></div>
        <span className="hw-chips"><button type="button" className="hw-btn" onClick={() => put({ table: { ...t, rows: [...t.rows, t.head.map(() => '')] } })}>Add row</button><button type="button" className="hw-btn" disabled={t.head.length >= 8} onClick={() => put({ table: { head: [...t.head, ''], rows: t.rows.map((r) => [...r, '']) } })}>Add column</button>
          {t.rows.length > 1 && <button type="button" className="hw-btn" onClick={() => put({ table: { ...t, rows: t.rows.slice(0, -1) } })}>Remove last row</button>}{t.head.length > 1 && <button type="button" className="hw-btn" onClick={() => put({ table: { head: t.head.slice(0, -1), rows: t.rows.map((r) => r.slice(0, -1)) } })}>Remove last column</button>}
          <button type="button" className="hw-btn" onClick={() => put({ table: undefined })}>Delete table</button></span></>);
    }
    case 'links': {
      const links = c.links ?? [];
      return group('Links and files', <>
        {links.map((l, i) => (
          <div key={i} className="ls-optrow"><input aria-label={`Link ${i + 1} name`} placeholder="Name" value={l.title} maxLength={120} onChange={(e) => put({ links: links.map((x, n) => (n === i ? { ...x, title: e.target.value } : x)) })} />
            {l.path ? <span className="ls-soft">Uploaded file</span> : <input aria-label={`Link ${i + 1} address`} placeholder="https://" value={l.url ?? ''} onChange={(e) => put({ links: links.map((x, n) => (n === i ? { ...x, url: e.target.value.trim() } : x)) })} />}
            <button type="button" className="icon-btn" aria-label={`Remove link ${i + 1}`} onClick={() => put({ links: links.filter((_, n) => n !== i) })}><Trash2 size={16} /></button></div>
        ))}
        <span className="hw-chips"><button type="button" className="hw-btn" onClick={() => put({ links: [...links, { title: '', url: 'https://' }] })}><Plus size={15} /> Link</button>
          <label className="hw-btn ls-upload"><Plus size={15} /> File<input type="file" accept=".pdf,.docx,.pptx,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp" onChange={(e) => {
            const f = e.target.files?.[0]; e.target.value = '';
            if (f && user) void send(async () => {
              if (f.size > 40 * 1024 * 1024) throw new Error('Choose a file under 40 MB.');
              const path = `${user.id}/files/${crypto.randomUUID()}.${f.name.split('.').pop()!.toLowerCase()}`;
              await upload(client, path, f, f.type || 'text/plain');
              put({ links: [...links, { title: f.name.slice(0, 120), path }] });
            });
          }} /></label></span></>);
    }
  }
}
