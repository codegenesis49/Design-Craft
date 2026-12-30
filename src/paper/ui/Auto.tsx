// "Build for me": what the teacher asks for, and what the bank could give.
import { useState } from 'react';
import { Shuffle, Wand2 } from 'lucide-react';
import type { Bank } from '../../lessons/api';
import { LEVELS, placeName } from '../../lessons/questions';
import { PlaceTree } from '../../lessons/Retrieval';
import { GROUPS, type Group, type Rules } from '../generate';
import type { Part, Sheet } from '../sheet';
import { count } from '../words';
import { nameOf } from './Sections';

const num = (v: string, max: number) => (v === '' ? undefined : Math.max(0, Math.min(max, Math.round(Number(v)) || 0)));
const Num = ({ label, value, max, onChange, hint = 'Any' }: { label: string; value?: number; max: number; onChange: (n?: number) => void; hint?: string }) => <label>{label}<input type="number" min={0} max={max} value={value ?? ''} placeholder={hint} onChange={(e) => onChange(num(e.target.value, max))} /></label>;
export type AutoAsk = NonNullable<Sheet['auto']>;

export function Auto({ bank, ask, onAsk, onBuild, notes, locked, loose, classes, ready, parts, onSections }: {
  /** The sections, when they have targets of their own to be filled to. */ parts: Part[]; onSections: () => void;
  bank: Bank; ask: AutoAsk; onAsk: (a: AutoAsk) => void; onBuild: (again: boolean) => void; notes?: string[]; locked: number; /** Questions that would be replaced. */ loose: number; classes: boolean; ready: boolean;
}) {
  const r = ask.rules, put = (p: Partial<Rules>) => onAsk({ ...ask, rules: { ...r, ...p } });
  const [each, setEach] = useState(!!r.per && Object.values(r.per).some(Boolean)), sum = Object.values(r.per ?? {}).reduce((a, b) => a + b, 0);
  const split = (on: boolean) => { setEach(on); const n = ask.places.length, all = r.marks ?? 20; put({ per: on && n ? Object.fromEntries(ask.places.map((p, i) => [p, Math.floor(all / n) + (i < all % n ? 1 : 0)])) : undefined }); };
  const aims = parts.flatMap((p, i) => (p.target ? [`${nameOf(p, i)}: ${[p.target.marks && count(p.target.marks, 'mark'), p.target.questions && count(p.target.questions, 'question')].filter(Boolean).join(', ')}`] : [])), aimed = aims.length > 0;
  const level = (i: number, v: number) => put({ mix: r.mix.map((x, n) => (n === i ? v : x)) as Rules['mix'] });
  const mixed = r.mix.reduce((a, b) => a + b, 0);
  return (
    <section className="pb-auto" aria-label="Build for me">
      <h3>Topics</h3>
      <PlaceTree bank={bank} places={ask.places} unit={ask.unit} onChange={(places, unit) => onAsk({ ...ask, places, unit, rules: { ...r, per: each ? Object.fromEntries(places.map((p) => [p, r.per?.[p] ?? 5])) : undefined } })} />
      {!ask.places.length && <p className="ls-soft">Nothing ticked: questions come from the whole unit.</p>}
      {!aimed && ask.places.length > 1 && <label className="ls-tick"><input type="checkbox" checked={each} onChange={(e) => split(e.target.checked)} /> Choose the marks for each topic</label>}
      {!aimed && each && ask.places.length > 1 && <div className="pb-per">{ask.places.map((p) => <Num key={p} label={placeName(p, bank)} value={r.per?.[p]} max={200} onChange={(n) => put({ per: { ...r.per, [p]: n ?? 0 } })} />)}<p className="ls-soft">{count(sum, 'mark')} altogether</p></div>}
      <h3>Size</h3>
      {aimed && <><ul className="pb-aims">{aims.map((a) => <li key={a}>{a}</li>)}</ul><p><button type="button" className="hw-quiet" onClick={onSections}>Change section marks</button></p></>}
      <div className="pb-two">
        {!aimed && !(each && ask.places.length > 1) && <Num label="Total marks" value={r.marks} max={200} onChange={(marks) => put({ marks })} />}
        {!aimed && <><Num label="Questions" value={r.questions} max={60} onChange={(questions) => put({ questions })} />
          <Num label="Minutes" value={r.minutes} max={300} onChange={(minutes) => put({ minutes })} /></>}
        <Num label="Extended answers (6+ marks)" value={r.extended} max={10} onChange={(extended) => put({ extended })} />
      </div>
      <h3>Difficulty</h3>
      <div className="pb-mix">{LEVELS.map((l, i) => <label key={l}><span>{l}<b>{mixed ? Math.round((r.mix[i] / mixed) * 100) : 0}%</b></span><input type="range" min={0} max={100} step={10} value={r.mix[i]} onChange={(e) => level(i, Number(e.target.value))} /></label>)}</div>
      <h3>Question types</h3>
      <div className="pb-types">{(Object.keys(GROUPS) as Group[]).map((g) => <label key={g}>{GROUPS[g][0]}<select value={r.types[g]} onChange={(e) => put({ types: { ...r.types, [g]: Number(e.target.value) } })}><option value={0}>None</option><option value={1}>A few</option><option value={2}>Usual</option><option value={4}>A lot</option></select></label>)}</div>
      <div className="pb-types">{!aimed && <><label>Sections<select value={r.sections} onChange={(e) => put({ sections: e.target.value as Rules['sections'] })}><option value="one">One list</option><option value="ab">Section A (short) and Section B (longer)</option></select></label>
        <p><button type="button" className="hw-quiet" onClick={onSections}>Set the marks for each section</button></p></>}
        <label>Leave out<select value={r.fresh} onChange={(e) => put({ fresh: e.target.value as Rules['fresh'] })}><option value="any">Nothing</option><option value="me">Questions I have used before</option>{classes && <option value="class">Questions this class has had</option>}</select></label></div>
      {locked > 0 && <p className="ls-soft">{count(locked, 'locked question')} will stay on the paper.</p>}
      <p className="hw-chips ls-sticky"><button type="button" className="action primary" disabled={!ready || (!mixed)} onClick={() => onBuild(false)}><Wand2 size={16} /> {loose ? 'Build again' : 'Build the paper'}</button>
        {loose > 0 && <button type="button" className="hw-btn" title="Swaps every unlocked question for a different one" disabled={!ready} onClick={() => onBuild(true)}><Shuffle size={16} /> Different questions</button>}</p>
      {loose > 0 && <p className="ls-soft">Building replaces the {count(loose, 'unlocked question')}. You can undo it.</p>}
      {notes && <div role="status">{notes.length ? <><h3>What the bank could not give</h3><ul>{notes.map((n) => <li key={n}>{n}</li>)}</ul></> : <p className="hw-notice">The paper matches what you asked for.</p>}</div>}
    </section>
  );
}
