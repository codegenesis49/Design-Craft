// The mark for one answer, said once. The answer itself stays above, in the
// boxes the student filled in, so it is not repeated here.
import { useState } from 'react';
import { CheckCircle2, CircleHelp, Hourglass, XCircle } from 'lucide-react';
import type { Item, Outcome } from '../types';
import { answered, mark } from '../marking';
import { ModelAnswer } from './Feedback';

export type Decision = { marks: number; ticks?: string[] };
/** The rules cannot decide this one: a person has to. */
export const undecided = (o: Outcome) => !!o.pending || o.lines.some((l) => l.ok === null && l.label !== 'Why');

export function MarkCard({ item, value, given, explained = true, by = 'your teacher', onDecide }: {
  item: Item;
  value: unknown;
  /** The mark on record. Left out, the marking rules decide where they can. */
  given?: number | null;
  /** Reasons and model answers may be shown. */
  explained?: boolean;
  /** Who gives the mark when the rules cannot. */
  by?: string;
  /** Lets the student decide the mark. Only where the teacher permits it. */
  onDecide?: (d: Decision) => void;
}) {
  const outcome = mark(item, value);
  const tried = answered(item, value);
  const open = tried && given == null && undecided(outcome);
  const score = given ?? (tried ? outcome.score : 0);
  const max = item.marks;
  const auto = !undecided(outcome) && (given == null || given === outcome.score);
  if (open) return <Waiting item={item} explained={explained} by={by} onDecide={onDecide} />;
  const full = score >= max;
  const said = !tried ? 'Not answered' : full ? 'Correct' : score > 0 ? 'Partly correct' : 'Not correct';
  const [first, more] = explained ? words(item, outcome, full, auto) : [[], ''];
  return (
    <section className={'ep-mark ' + (full ? 'full' : score ? 'part' : 'none')} aria-live="polite" aria-label="Mark">
      <p className="ep-mark-line">
        {full ? <CheckCircle2 aria-hidden="true" /> : score ? <CircleHelp aria-hidden="true" /> : <XCircle aria-hidden="true" />}
        <strong>{said} · {score}/{max}</strong>
      </p>
      {first.map((t) => <p key={t}>{t}</p>)}
      {explained && !auto && !full && <Criteria item={item} />}
      {more && <details><summary>{full ? 'Why this is correct' : 'Explanation'}</summary><p>{more}</p></details>}
      {explained && item.model && <Model item={item} />}
    </section>
  );
}
/** What to say straight away, and what waits behind "Explanation". */
function words(item: Item, o: Outcome, full: boolean, auto: boolean): [string[], string] {
  const why = 'why' in item && typeof item.why === 'string' ? item.why : '';
  if (!auto) return [[], ''];
  if (full) return [[], why || (item.kind === 'short' ? '' : o.lines.map((l) => `${l.label}: ${l.detail}`).join(' '))];
  if (item.kind === 'choice') return [[`The answer is “${item.options[item.answer]}”.`], why];
  if (item.kind === 'multi') return [[`The answers are ${item.answers.map((a) => `“${item.options[a]}”`).join(' and ')}.`], why];
  if (item.kind === 'short') return [[accepts(item)], ''];
  return [o.lines.filter((l) => l.ok === false).map((l) => `${l.label}: ${l.detail}`), why];
}
const accepts = (item: Extract<Item, { kind: 'short' }>) => {
  const list = item.accept.slice(0, 6).map((g) => g[0]);
  return list.length === 1 ? `The answer is “${list[0]}”.` : `Accepted answers: ${list.join('; ')}.`;
};
const Model = ({ item }: { item: Item }) => <details><summary>Model answer</summary><ModelAnswer model={item.model!} /></details>;

/** The marking points or level descriptors, as short as the author wrote them. */
function Criteria({ item }: { item: Item }) {
  if (item.kind === 'short') return <p>{accepts(item)}</p>;
  if (item.kind === 'written' && item.levels) return <ul className="ep-mark-points">{item.levels.map((l) => <li key={l.label}><strong>{l.label} ({l.marks[0]} to {l.marks[1]})</strong> {l.text}</li>)}</ul>;
  const points = item.kind === 'written' ? item.points : item.kind === 'practical' ? item.criteria : undefined;
  return points?.length ? <><p>One mark for each point, up to {item.marks}:</p><ul className="ep-mark-points">{points.map((p) => <li key={p.id}>{p.text}</li>)}</ul></> : null;
}

function Waiting({ item, explained, by, onDecide }: { item: Item; explained: boolean; by: string; onDecide?: (d: Decision) => void }) {
  const [ticks, setTicks] = useState<string[]>([]);
  const [level, setLevel] = useState<number>();
  const points = item.kind === 'written' && !item.levels ? item.points ?? [] : item.kind === 'practical' ? item.criteria : [];
  const levels = item.kind === 'written' ? item.levels : undefined;
  return (
    <section className="ep-mark wait" aria-live="polite" aria-label="Mark">
      <p className="ep-mark-line"><Hourglass aria-hidden="true" /><strong>{item.kind === 'written' || item.kind === 'practical' ? 'Waiting for a mark' : 'Review your answer'} · {item.marks} {item.marks === 1 ? 'mark' : 'marks'}</strong></p>
      {!onDecide && <p>{by[0].toUpperCase() + by.slice(1)} will mark this one.</p>}
      {explained && (!onDecide || (!points.length && !levels)) && <Criteria item={item} />}
      {onDecide && (points.length > 0 || levels) && (
        <fieldset>
          <legend>{levels ? 'Which level fits your answer best?' : `Tick each point your answer makes (up to ${item.marks})`}</legend>
          {levels?.map((l) => (
            <label key={l.label} className="ep-check"><input type="radio" name={'level-' + item.id} checked={level === l.marks[1]} onChange={() => setLevel(l.marks[1])} /><span><strong>{l.label} ({l.marks[0]} to {l.marks[1]})</strong> {l.text}</span></label>
          ))}
          {!levels && points.map((p) => (
            <label key={p.id} className="ep-check"><input type="checkbox" checked={ticks.includes(p.id)} disabled={!ticks.includes(p.id) && ticks.length >= item.marks} onChange={(e) => setTicks(e.target.checked ? [...ticks, p.id] : ticks.filter((x) => x !== p.id))} />{p.text}</label>
          ))}
          <button type="button" className="ep-btn primary" disabled={!!levels && level === undefined} onClick={() => onDecide(levels ? { marks: level! } : { marks: ticks.length, ticks })}>Save my mark</button>
        </fieldset>
      )}
      {onDecide && !points.length && !levels && (
        <div className="ep-row">
          <button type="button" className="ep-btn" onClick={() => onDecide({ marks: item.marks })}>My answer means the same</button>
          <button type="button" className="ep-btn" onClick={() => onDecide({ marks: 0 })}>It does not</button>
        </div>
      )}
      {explained && item.model && <Model item={item} />}
    </section>
  );
}
