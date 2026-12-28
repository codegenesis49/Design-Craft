// What a lesson is about. The same fields when it is planned and when its
// details are changed later.
import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import type { LessonRow } from './api';
import { LENGTHS } from './model';
import { aboutPlaces, objectivesIn, placesFrom } from './questions';
import { PlaceTree } from './Retrieval';
import { useBank } from './Tasks';

export type Plan = Pick<LessonRow, 'title' | 'year_group' | 'course' | 'unit' | 'specs' | 'minutes'> & { details?: LessonRow['details'] };
const YEARS = ['Year 7', 'Year 8', 'Year 9', 'Year 10', 'Year 11', 'Year 12', 'Year 13'];
const lines = (t: string) => t.split('\n').map((l) => l.replace(/^[-•*\s]+/, '')).filter((l) => l.trim());

export function LessonFields({ value: v, onChange }: { value: Plan; onChange: (p: Partial<Plan>) => void }) {
  const { bank } = useBank();
  const d = v.details ?? {};
  const [custom, setCustom] = useState(!LENGTHS.includes(v.minutes));
  const [goals, setGoals] = useState((d.objectives ?? []).join('\n'));
  const [proof, setProof] = useState((d.criteria ?? []).join('\n'));
  const places = placesFrom({ unit: v.unit, specs: v.specs, topics: d.topics, subtopics: d.subtopics }, bank);
  const known = useMemo(() => (bank ? objectivesIn(places, bank).filter((o) => !(d.objectives ?? []).includes(o)) : []), [bank, places.join(), goals]); // eslint-disable-line react-hooks/exhaustive-deps
  const put = (words: string) => { setGoals(words); onChange({ details: { ...d, objectives: lines(words).slice(0, 12) } }); };
  return (
    <>
      <div className="hw-row"><label className="grow">Title<input value={v.title} maxLength={120} required onChange={(e) => onChange({ title: e.target.value })} /></label>
        <label>Year group<select value={v.year_group} onChange={(e) => onChange({ year_group: e.target.value })}><option value="">Any</option>{YEARS.map((y) => <option key={y}>{y}</option>)}</select></label>
        <label>Duration<select value={custom ? 'custom' : v.minutes} onChange={(e) => { setCustom(e.target.value === 'custom'); if (e.target.value !== 'custom') onChange({ minutes: Number(e.target.value) }); }}>{LENGTHS.map((m) => <option key={m} value={m}>{m} minutes</option>)}<option value="custom">Other</option></select></label>
        {custom && <label className="ls-min">Minutes<input type="number" min={1} max={300} value={v.minutes} onChange={(e) => onChange({ minutes: Math.max(1, Math.min(300, Math.round(Number(e.target.value)) || 1)) })} /></label>}</div>
      {bank ? <PlaceTree bank={bank} places={places} unit={v.unit ?? undefined} onChange={(p, unit) => { const a = aboutPlaces(p, bank); onChange({ unit, course: bank.units.find((u) => u.id === unit)?.course ?? null, specs: a.specs, details: { ...d, topics: a.topics, subtopics: a.subtopics } }); }} /> : <p role="status">Loading the specification…</p>}
      <div className="lf-aims">
        <label>Learning objectives, one on each line<textarea rows={4} value={goals} placeholder="Explain what a mind map is used for" onChange={(e) => put(e.target.value)} /></label>
        <label>Success criteria, one on each line<textarea rows={4} value={proof} placeholder="I can name the components of a mind map" onChange={(e) => { setProof(e.target.value); onChange({ details: { ...d, criteria: lines(e.target.value).slice(0, 12) } }); }} /></label></div>
      {known.length > 0 && <div className="lf-known"><p className="ls-soft">Objectives for these topics:</p><p className="hw-chips">{known.slice(0, 8).map((o) => <button key={o} type="button" className="hw-btn" onClick={() => put([...lines(goals), o].join('\n'))}><Plus size={15} /> {o}</button>)}</p></div>}
    </>
  );
}
