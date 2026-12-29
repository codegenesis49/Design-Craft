// How the printed paper looks. Changes show in the preview straight away.
import { useRef, useState, type ReactNode } from 'react';
import { ImagePlus } from 'lucide-react';
import { SETUP, type Setup, type Which } from '../build';
import { LOOK, SIZES } from '../doc';

type Set = (change: Partial<Setup>) => void;
const Pick = <T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) => (
  <label>{label}<select value={String(value)} onChange={(e) => onChange(options.find(([v]) => String(v) === e.target.value)![0])}>{options.map(([v, t]) => <option key={String(v)} value={String(v)}>{t}</option>)}</select></label>
);
const Tick = ({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) => <label className="ls-tick"><input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} /> {label}</label>;
const Words = ({ label, value, onChange, max = 120, hint }: { label: string; value: string; onChange: (v: string) => void; max?: number; hint?: string }) => <label>{label}<input value={value} maxLength={max} placeholder={hint} onChange={(e) => onChange(e.target.value)} /></label>;
const Part = ({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) => <details open={open}><summary>{title}</summary><div>{children}</div></details>;

const READY: [string, string, Partial<Setup>][] = [
  ['Standard', 'Arial 11, white paper', { ...LOOK }],
  ['Large print', 'Arial 18, bigger diagrams and answer spaces', { ...LOOK, size: 18, line: 1.25, para: 1.2, answer: 1.25, figure: 1.2 }],
  ['Dyslexia friendly', 'Arial 14, wide spacing, cream paper', { ...LOOK, size: 14, line: 1.5, para: 1.4, answer: 1.2, paper: 'cream', lines: 'solid' }],
  ['High contrast', 'Arial 16, black on white, solid lines', { ...LOOK, size: 16, line: 1.25, contrast: true, mono: true, lines: 'solid', answer: 1.15 }],
];
const near = (list: readonly (readonly [number, string])[], v: number) => (list.some(([n]) => n === v) ? list : [...list, [v, String(v)] as const].sort((a, b) => a[0] - b[0]));

export async function readLogo(file: File): Promise<string> {
  if (!/^image\/(png|jpeg)$/.test(file.type)) throw new Error('Choose a PNG or JPEG picture.');
  if (file.size > 8e6) throw new Error('That picture is too large. Choose one under 8 MB.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    await img.decode().catch(() => { throw new Error('That picture could not be read. Choose another.'); });
    // Redrawn small, which also drops anything hidden inside the file.
    const s = Math.min(1, 700 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    const png = c.toDataURL('image/png');
    if (png.length < 650000) return png;
    const x = document.createElement('canvas'); x.width = c.width; x.height = c.height;
    const g = x.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, x.width, x.height); g.drawImage(c, 0, 0);
    return x.toDataURL('image/jpeg', 0.85);
  } finally { URL.revokeObjectURL(url); }
}

export function PaperSettings({ setup: s, onChange: set, which, small }: { setup: Setup; onChange: Set; which: Which; /** Short work can go two or four to a page. */ small?: boolean }) {
  const [error, setError] = useState(''), picker = useRef<HTMLInputElement>(null);
  const preset = READY.find(([, , l]) => Object.entries(l).every(([k, v]) => k === 'copies' || k === 'onePer' || k === 'duplex' || s[k as keyof Setup] === v))?.[0];
  return (
    <div className="pp-settings hw">
      {small && which !== 'scheme' && which !== 'both' && <Part title="On each sheet" open>
        <Pick label="Copies on each sheet of A4" value={s.copies} options={[[1, 'One'], [2, 'Two, to cut in half'], [4, 'Four, to cut in quarters']]} onChange={(copies) => set({ copies })} />
        <Pick label="What to print" value={s.answers === 'none' ? 'none' : 'space'} options={[['space', 'Questions and answer spaces'], ['none', 'Questions only']]} onChange={(answers) => set({ answers })} />
      </Part>}
      <Part title="Reading support" open={!small}>
        <div className="pp-presets" role="group" aria-label="Ready-made styles">
          {READY.map(([name, about, look]) => <button key={name} type="button" aria-pressed={preset === name} onClick={() => set({ ...look, copies: s.copies, onePer: s.onePer, duplex: s.duplex })}><span><b>{name}</b><small>{about}</small></span></button>)}
        </div>
        <Pick label="Text size" value={s.size} options={SIZES.map((n) => [n, `${n} point`] as const)} onChange={(size) => set({ size })} />
        <Pick label="Font" value={s.font} options={[['arial', 'Arial'], ['calibri', 'Calibri']]} onChange={(font) => set({ font })} />
        <Pick label="Line spacing" value={s.line} options={near([[1, 'Single'], [1.15, 'Normal'], [1.25, 'A little wider'], [1.5, 'One and a half'], [2, 'Double']], s.line)} onChange={(line) => set({ line })} />
        <Pick label="Space between paragraphs" value={s.para} options={near([[0.7, 'Small'], [1, 'Normal'], [1.4, 'Wide'], [2, 'Very wide']], s.para)} onChange={(para) => set({ para })} />
        <Pick label="Diagrams" value={s.figure} options={near([[0.8, 'Smaller'], [1, 'Normal'], [1.2, 'Larger'], [1.5, 'Largest']], s.figure)} onChange={(figure) => set({ figure })} />
        <Pick label="Paper colour" value={s.paper} options={[['white', 'White'], ['cream', 'Cream']]} onChange={(paper) => set({ paper })} />
        <Tick label="High contrast" on={s.contrast} onChange={(contrast) => set({ contrast })} />
        <Tick label="Black and white" on={s.mono} onChange={(mono) => set({ mono })} />
        <Tick label="One question on each page" on={s.onePer} onChange={(onePer) => set({ onePer })} />
      </Part>
      <Part title="Answers and marks">
        <Pick label="Where students write" value={s.answers} options={[['space', 'On the paper'], ['booklet', 'In a separate answer booklet'], ['none', 'No answer spaces']]} onChange={(answers) => set({ answers })} />
        <Pick label="Answer space" value={s.answer} options={near([[0.75, 'Smaller'], [1, 'Normal'], [1.25, 'Larger'], [1.5, 'Much larger'], [2, 'Double']], s.answer)} onChange={(answer) => set({ answer })} />
        <Pick label="Answer lines" value={s.lines} options={[['dotted', 'Dotted'], ['solid', 'Solid']]} onChange={(lines) => set({ lines })} />
        <Pick label="Word banks" value={s.banks} options={[['paper', 'As the paper is written'], ['always', 'Show every word bank'], ['never', 'Leave out extra help']]} onChange={(banks) => set({ banks })} />
        <Pick label="Extra answer pages" value={s.extraPages} options={[[0, 'None'], [1, '1 page'], [2, '2 pages'], [4, '4 pages']]} onChange={(extraPages) => set({ extraPages })} />
        <Tick label="Show the marks" on={s.showMarks} onChange={(showMarks) => set({ showMarks })} />
        <Tick label="Show specification references" on={s.showSpec} onChange={(showSpec) => set({ showSpec })} />
        <Tick label="Make command words bold" on={s.command} onChange={(command) => set({ command })} />
      </Part>
      <Part title="Front of the paper">
        <Pick label="Cover" value={s.cover} options={[['page', 'Front cover page'], ['top', 'Title and name at the top'], ['none', 'Questions only']]} onChange={(cover) => set({ cover })} />
        <Words label="Title" value={s.title} onChange={(title) => set({ title })} />
        <Words label="Second line" value={s.subtitle} onChange={(subtitle) => set({ subtitle })} />
        <Words label="School name" value={s.school} onChange={(school) => set({ school })} />
        <div className="pp-logo">
          <span>School logo</span>
          {s.logo && <img src={s.logo} alt="Your school logo" />}
          <span className="hw-chips"><button type="button" onClick={() => picker.current?.click()}><ImagePlus size={16} /> {s.logo ? 'Change' : 'Add a logo'}</button>{s.logo && <button type="button" onClick={() => set({ logo: '' })}>Remove</button>}</span>
          <input ref={picker} type="file" hidden accept="image/png,image/jpeg" aria-label="School logo" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; setError(''); if (f) readLogo(f).then((logo) => set({ logo }), (x: Error) => setError(x.message)); }} />
          {error && <p className="hw-alert" role="alert">{error}</p>}
        </div>
        <Words label="Subject" value={s.subject} onChange={(subject) => set({ subject })} />
        <Words label="Qualification" value={s.qualification} onChange={(qualification) => set({ qualification })} />
        <Words label="Paper number" value={s.paperNumber} onChange={(paperNumber) => set({ paperNumber })} max={40} />
        <Words label="Teacher" value={s.teacher} onChange={(teacher) => set({ teacher })} max={80} />
        <Words label="Class" value={s.className} onChange={(className) => set({ className })} max={40} hint="Left blank for students to fill in" />
        <Words label="Date" value={s.date} onChange={(date) => set({ date })} max={40} hint="Left blank for students to fill in" />
        <label>Minutes allowed<input type="number" min={0} max={300} value={s.minutes || ''} onChange={(e) => set({ minutes: Math.max(0, Math.min(300, Math.round(+e.target.value) || 0)) })} /></label>
        <Words label="Equipment" value={s.equipment} onChange={(equipment) => set({ equipment })} />
        <label>Instructions, one on each line<textarea rows={3} maxLength={900} value={s.instructions.join('\n')} onChange={(e) => set({ instructions: e.target.value.split('\n').slice(0, 10) })} /></label>
        <Words label="Label above the title" value={s.tag} onChange={(tag) => set({ tag })} max={40} />
        <Tick label="Candidate and centre number" on={s.candidate} onChange={(candidate) => set({ candidate })} />
        <Tick label="Table for the marker" on={s.scores} onChange={(scores) => set({ scores })} />
      </Part>
      <Part title="Header and footer">
        <Tick label="Title at the top of each page" on={s.headerTitle} onChange={(headerTitle) => set({ headerTitle })} />
        <Tick label="Page numbers" on={s.numbers} onChange={(numbers) => set({ numbers })} />
        <Tick label="“Turn over” on two-sided papers" on={s.duplex} onChange={(duplex) => set({ duplex })} />
        <Words label="Footer" value={s.footerText} onChange={(footerText) => set({ footerText })} hint="School name and title" />
      </Part>
      <button type="button" className="hw-quiet" onClick={() => set({ ...SETUP, title: s.title, subtitle: s.subtitle, subject: s.subject, qualification: s.qualification, minutes: s.minutes, tag: s.tag, logo: s.logo, school: s.school, cover: s.cover })}>Back to the standard look</button>
    </div>
  );
}
