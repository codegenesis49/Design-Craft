// What a lesson is about. The same fields when it is planned and when its
// details are changed later.
import { useEffect, useRef, useState } from 'react';
import { WandSparkles } from 'lucide-react';
import { AIMS, aimsFor, lines, useAims, type Aims } from './aims';
import type { LessonRow } from './api';
import { LENGTHS } from './model';
import { aboutPlaces, placesFrom } from './questions';
import { PlaceTree } from './Retrieval';
import { useBank } from './Tasks';

export type Plan = Pick<LessonRow, 'title' | 'year_group' | 'course' | 'unit' | 'specs' | 'minutes'> & { details?: LessonRow['details'] };
const YEARS = ['Year 7', 'Year 8', 'Year 9', 'Year 10', 'Year 11', 'Year 12', 'Year 13'];
const KEEP = { objectives: 'objectives', criteria: 'criteria', questions: 'key_questions' } as const;
const HINT: Aims = { objectives: ['Explain what a mind map is used for'], criteria: ['I can name the components of a mind map'], questions: ['How does a mind map help you to plan?'] };
const BOXES = AIMS.map(([k]) => k);

/** fresh: a new lesson, so the aims fill in for the topics it arrives with. */
export function LessonFields({ value: v, onChange, fresh }: { value: Plan; onChange: (p: Partial<Plan>) => void; fresh?: boolean }) {
  const { bank } = useBank();
  const d = v.details ?? {};
  const [custom, setCustom] = useState(!LENGTHS.includes(v.minutes));
  const [text, setText] = useState(() => Object.fromEntries(BOXES.map((k) => [k, (d[KEEP[k]] ?? []).join('\n')])) as Record<keyof Aims, string>);
  const rows = useAims();
  const places = placesFrom({ unit: v.unit, specs: v.specs, topics: d.topics, subtopics: d.subtopics }, bank);
  const write = (next: Partial<Record<keyof Aims, string>>) => {
    setText((t) => ({ ...t, ...next }));
    onChange({ details: { ...d, ...Object.fromEntries(Object.entries(next).map(([k, words]) => [KEEP[k as keyof Aims], lines(words).slice(0, 12)])) } });
  };
  // Choosing a topic fills the boxes in. A box the teacher has changed is left
  // alone, and a saved lesson keeps its words until its topics change.
  const ideas = rows && bank ? aimsFor(places, rows, bank) : undefined, seen = ideas && JSON.stringify(ideas);
  const last = useRef<Aims>();
  useEffect(() => {
    if (!ideas) return;
    const was = last.current;
    last.current = ideas;
    if (was ? JSON.stringify(was) === seen : !fresh) return;
    const next = BOXES.filter((k) => (!text[k].trim() || text[k] === was?.[k].join('\n')) && text[k] !== ideas[k].join('\n'));
    if (next.length) write(Object.fromEntries(next.map((k) => [k, ideas[k].join('\n')])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen]);
  const differs = !!ideas && BOXES.some((k) => ideas[k].length > 0 && ideas[k].join('\n') !== text[k]);
  return (
    <>
      <div className="hw-row"><label className="grow">Title<input value={v.title} maxLength={120} required onChange={(e) => onChange({ title: e.target.value })} /></label>
        <label>Year group<select value={v.year_group} onChange={(e) => onChange({ year_group: e.target.value })}><option value="">Any</option>{YEARS.map((y) => <option key={y}>{y}</option>)}</select></label>
        <label>Duration<select value={custom ? 'custom' : v.minutes} onChange={(e) => { setCustom(e.target.value === 'custom'); if (e.target.value !== 'custom') onChange({ minutes: Number(e.target.value) }); }}>{LENGTHS.map((m) => <option key={m} value={m}>{m} minutes</option>)}<option value="custom">Other</option></select></label>
        {custom && <label className="ls-min">Minutes<input type="number" min={1} max={300} value={v.minutes} onChange={(e) => onChange({ minutes: Math.max(1, Math.min(300, Math.round(Number(e.target.value)) || 1)) })} /></label>}</div>
      {bank ? <PlaceTree bank={bank} places={places} unit={v.unit ?? undefined} onChange={(p, unit) => { const a = aboutPlaces(p, bank); onChange({ unit, course: bank.units.find((u) => u.id === unit)?.course ?? null, specs: a.specs, details: { ...d, topics: a.topics, subtopics: a.subtopics } }); }} /> : <p role="status">Loading the specification…</p>}
      <div className="lf-aims">{AIMS.map(([k, name]) => <label key={k}>{name}, one on each line<textarea rows={5} value={text[k]} placeholder={HINT[k][0]} onChange={(e) => write({ [k]: e.target.value })} /></label>)}</div>
      {differs && <p><button type="button" className="hw-btn" onClick={() => write(Object.fromEntries(BOXES.map((k) => [k, ideas![k].join('\n')])))}><WandSparkles size={16} /> Use the suggested wording for these topics</button></p>}
    </>
  );
}
