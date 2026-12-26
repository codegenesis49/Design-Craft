// The parts of a lesson section: add, change, move and remove them.
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash2 } from 'lucide-react';
import { designActivities, type DesignActivity } from '../data/designActivities';
import { PICTURES, usePicture, type Block, type LessonTerm } from '../lessons/TopicBody';
import { newId, reason, useAdmin } from './api';
import { Area, Lines, plain, Select, Text } from './controls';

const NAMES: Record<Block['type'], string> = {
  paragraph: 'Text', heading: 'Small heading', definition: 'Definition', key_points: 'Points with reasons', scenario: 'Scenario', illustration: 'Picture', annotated_diagram: 'Diagram with notes',
  table: 'Table', comparison_table: 'Comparison table', worked_example: 'Worked example', misconception: 'Common misconception', diagnostic_question: 'Diagnostic question', interactive_activity: 'Interactive activity',
  exam_question: 'Exam-style question', practical_challenge: 'Practical activity', summary: 'Summary',
};
const empty = (type: Block['type']): Block => {
  switch (type) {
    case 'definition': return { type, term: '' };
    case 'key_points': return { type, items: [{ term: '' }] };
    case 'illustration': return { type, src: '', alt: '' };
    case 'annotated_diagram': return { type, name: '' };
    case 'table': case 'comparison_table': return { type, head: [], rows: [] };
    case 'misconception': return { type, wrong: '', text: '' };
    case 'diagnostic_question': case 'interactive_activity': case 'exam_question': return { type, id: '', title: '' };
    case 'practical_challenge': return { type, url: '', title: '' };
    case 'summary': return { type, points: [] };
    default: return { type, text: '' };
  }
};
const cells = { read: (s: string) => s.split('|').map((x) => x.trim()), write: (v: string[]) => v.join(' | ') };
const note = { read: (s: string): [string, string] => { const [a, ...b] = s.split('|'); return [a.trim(), b.join('|').trim()]; }, write: (v: [string, string]) => v.join(' | ') };
type Parts = { terms: LessonTerm[]; figures: [string, string][] };

export function BlockList({ blocks, onChange, ...parts }: Parts & { blocks: Block[]; onChange: (b: Block[]) => void }) {
  const [adding, setAdding] = useState<Block['type']>('paragraph');
  const swap = (i: number, by: number) => {
    const next = [...blocks];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };
  return (
    <div className="ca-blocks">
      {blocks.map((b, i) => (
        <fieldset key={i}>
          <legend>{NAMES[b.type] ?? b.type}</legend>
          <div className="ca-actions">
            <button type="button" className="ca-icon" aria-label={`Move ${NAMES[b.type]} up`} disabled={!i} onClick={() => swap(i, -1)}><ArrowUp size={16} aria-hidden="true" /></button>
            <button type="button" className="ca-icon" aria-label={`Move ${NAMES[b.type]} down`} disabled={i === blocks.length - 1} onClick={() => swap(i, 1)}><ArrowDown size={16} aria-hidden="true" /></button>
            <button type="button" className="ca-icon" aria-label={`Remove ${NAMES[b.type]}`} onClick={() => onChange(blocks.filter((_, n) => n !== i))}><Trash2 size={16} aria-hidden="true" /></button>
          </div>
          <div className="ca-grid"><Fields block={b} {...parts} onChange={(x) => onChange(blocks.map((y, n) => (n === i ? x : y)))} /></div>
        </fieldset>
      ))}
      <div className="ca-actions">
        <select aria-label="What to add" value={adding} onChange={(e) => setAdding(e.target.value as Block['type'])}>{Object.entries(NAMES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        <button type="button" className="ep-btn small" onClick={() => onChange([...blocks, empty(adding)])}><Plus size={16} aria-hidden="true" /> Add to this section</button>
      </div>
    </div>
  );
}

function TermSelect({ value, terms, onChange }: { value: string; terms: LessonTerm[]; onChange: (v: string) => void }) {
  const t = terms.find((x) => x.id === value);
  return <Select label="Term" hint={t?.definition ?? 'Change the wording in Terminology.'} none="Choose a term" value={value} options={[...terms.map((x): [string, string] => [x.id, x.term]), ...(value && !t ? [[value, value] as [string, string]] : [])]} onChange={onChange} />;
}

function Fields({ block: b, terms, figures, onChange }: Parts & { block: Block; onChange: (b: Block) => void }) {
  switch (b.type) {
    case 'heading': return <Text wide label="Heading" value={b.text} onChange={(text) => onChange({ ...b, text })} />;
    case 'paragraph': case 'scenario': return <Area label="Text" rows={4} hint="Leave a blank line between paragraphs. Start a line with “- ” for a list. Put ** on both sides of a word to make it bold." value={b.text} onChange={(text) => onChange({ ...b, text })} />;
    case 'definition': return <TermSelect value={b.term} terms={terms} onChange={(term) => onChange({ ...b, term })} />;
    case 'key_points':
      return (
        <>
          {b.items.map((x, i) => {
            const put = (p: Partial<typeof x>) => onChange({ ...b, items: b.items.map((y, n) => (n === i ? { ...y, ...p } : y)) });
            return (
              <div className="ca-grid wide" key={i}>
                <TermSelect value={x.term} terms={terms} onChange={(term) => put({ term })} />
                <Text label="Why it matters" value={x.why} onChange={(why) => put({ why: why || undefined })} />
                <button type="button" className="ep-btn small" onClick={() => onChange({ ...b, items: b.items.filter((_, n) => n !== i) })}>Remove this point</button>
              </div>
            );
          })}
          <button type="button" className="ep-btn small" onClick={() => onChange({ ...b, items: [...b.items, { term: '' }] })}>Add a point</button>
        </>
      );
    case 'illustration': return <PictureFields block={b} onChange={onChange} />;
    case 'annotated_diagram':
      return (
        <>
          <Select label="Diagram" none="Choose a diagram" options={figures.some((f) => f[0] === b.name) || !b.name ? figures : [...figures, [b.name, b.name]]} value={b.name} onChange={(name) => onChange({ ...b, name })} />
          <Lines label="Notes" hint="One per line: the letter on the drawing | what it is" rows={4} {...note} value={b.notes ?? []} onChange={(notes) => onChange({ ...b, notes: notes.length ? notes : undefined })} />
        </>
      );
    case 'table': case 'comparison_table':
      return (
        <>
          <Text wide label="Caption" value={b.caption} onChange={(caption) => onChange({ ...b, caption: caption || undefined })} />
          <Lines label="Table" hint="One row per line, with | between the columns. The first line is the headings. A cell of “term:” and an ID shows that definition." rows={6} {...cells} value={b.head.length ? [b.head, ...b.rows] : []} onChange={(t) => onChange({ ...b, head: t[0] ?? [], rows: t.slice(1) })} />
        </>
      );
    case 'worked_example': return <><Text wide label="Title" value={b.title} onChange={(title) => onChange({ ...b, title: title || undefined })} /><Area label="Text" rows={5} value={b.text} onChange={(text) => onChange({ ...b, text })} /></>;
    case 'misconception': return <><Text wide label="What people often think" value={b.wrong} onChange={(wrong) => onChange({ ...b, wrong })} /><Area label="What is right" rows={3} value={b.text} onChange={(text) => onChange({ ...b, text })} /></>;
    case 'diagnostic_question': case 'interactive_activity': case 'exam_question': return <><Text label="Question ID" hint="From the Questions tab." value={b.id} onChange={(id) => onChange({ ...b, id: id.trim() })} /><Text label="Title" hint="Shown before the question is opened." value={b.title} onChange={(title) => onChange({ ...b, title })} /></>;
    case 'practical_challenge': return <PracticalFields block={b} onChange={onChange} />;
    case 'summary': return <Lines label="Points" hint="One per line." rows={4} {...plain} value={b.points} onChange={(points) => onChange({ ...b, points })} />;
    default: return <p className="ca-note">This part cannot be edited here. It is kept as it is.</p>;
  }
}

function PictureFields({ block: b, onChange }: { block: Extract<Block, { type: 'illustration' }>; onChange: (b: Block) => void }) {
  const { client } = useAdmin();
  const src = usePicture(b.src);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function upload(file?: File) {
    if (!file) return;
    const type = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[file.type];
    if (!type) return setError('Use a PNG, JPEG or WebP picture.');
    if (file.size > 2 * 1024 * 1024) return setError('The picture must be smaller than 2 MB.');
    setBusy(true);
    setError('');
    try {
      const path = `lessons/${newId('img')}.${type}`;
      const { error: failed } = await client.storage.from(PICTURES).upload(path, file, { contentType: file.type });
      if (failed) throw new Error('The picture could not be uploaded. ' + failed.message);
      onChange({ ...b, src: 'asset:' + path });
    } catch (e) {
      setError(reason(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {b.src && <img className="ca-lesson-picture" src={src} alt={b.alt} />}
      <label className="ep-btn small ca-upload"><ImagePlus size={16} aria-hidden="true" /> {busy ? 'Uploading…' : b.src ? 'Replace the picture' : 'Upload a picture'}
        <input type="file" className="ep-sr" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
      {error && <p className="ca-alert" role="alert">{error}</p>}
      <Area label="Description for people who cannot see it" rows={2} value={b.alt} onChange={(alt) => onChange({ ...b, alt })} />
      <Text wide label="Caption" value={b.caption} onChange={(caption) => onChange({ ...b, caption: caption || undefined })} />
    </>
  );
}

function PracticalFields({ block: b, onChange }: { block: Extract<Block, { type: 'practical_challenge' }>; onChange: (b: Block) => void }) {
  const { client } = useAdmin();
  const [list, setList] = useState<DesignActivity[]>([]);
  useEffect(() => {
    let live = true;
    designActivities(client).then((l) => live && setList(l.filter((a) => a.kind === 'challenge')), () => {});
    return () => {
      live = false;
    };
  }, [client]);
  const link = (id: string) => `#/designcraft/new?challenge=${id}`;
  return (
    <>
      <Select label="DesignCraft challenge" none="Another activity" value={list.find((a) => link(a.id) === b.url)?.id ?? ''} options={list.map((a) => [a.id, a.title])} onChange={(id) => { const a = list.find((x) => x.id === id); if (a) onChange({ ...b, url: link(id), title: b.title || a.title }); }} />
      <Text label="Link" hint="Starts with #/ for a page on this site, or https://" value={b.url} onChange={(url) => onChange({ ...b, url: url.trim() })} />
      <Text label="Button" value={b.title} onChange={(title) => onChange({ ...b, title })} />
      <Text label="Beside the button" hint="Optional." value={b.text} onChange={(text) => onChange({ ...b, text: text || undefined })} />
    </>
  );
}
