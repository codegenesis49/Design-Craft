// A scenario beside a diagram, with the useful phrases picked out in the
// colour of the part of the diagram they become.
import { Plus } from 'lucide-react';
import { highlight, WORD_NAMES, type Scenario as Text, type Word, type WordKind } from './doc';

export const KINDS: WordKind[] = ['central', 'main', 'sub'];
export function ScenarioText({ scenario, words = [], marked, onToggle }: { scenario: Text; words?: Word[]; marked: Word[]; onToggle?: (w: Word) => void }) {
  const has = (w: Word) => marked.some((m) => m.text.toLowerCase() === w.text.toLowerCase());
  // A teacher sees every prepared phrase, and chooses when each one lights up.
  const all = onToggle ? [...marked, ...words.filter((w) => !has(w))] : marked;
  return (
    <div className="ds-scenario own-scale">
      <h3>{scenario.title}</h3>
      {scenario.text.split(/\n+/).filter(Boolean).map((para, i) => (
        <p key={i}>{highlight(para, all).map((x, k) => {
          if (!x.kind || x.at === undefined) return <span key={k}>{x.text}</span>;
          const w = all[x.at], on = has(w);
          return onToggle
            ? <button key={k} type="button" className={'ds-word ' + (on ? x.kind : 'ready')} aria-pressed={on} title={`${WORD_NAMES[w.kind]}: ${on ? 'highlighted' : 'choose to highlight'}`} onClick={() => onToggle(w)}>{x.text}</button>
            : <mark key={k} className={'ds-word ' + x.kind}>{x.text}<span className="sr-only"> ({WORD_NAMES[x.kind]})</span></mark>;
        })}</p>
      ))}
      <Legend show={onToggle ? KINDS : KINDS.filter((k) => marked.some((m) => m.kind === k))} />
    </div>
  );
}
function Legend({ show }: { show: WordKind[] }) {
  if (!show.length) return null;
  return <ul className="ds-legend">{show.map((k) => <li key={k}><i className={'ds-word ' + k} aria-hidden="true" /> {WORD_NAMES[k]}</li>)}</ul>;
}
/** Turns a highlighted phrase into a node. */
export function WordAdder({ marked, mains, done, onAdd }: { marked: Word[]; mains: { id: string; label: string }[]; done: (w: Word) => boolean; onAdd: (w: Word, parent?: string) => void }) {
  const left = marked.filter((w) => !done(w));
  if (!left.length) return null;
  return (
    <section className="ds-adder" aria-label="Add highlighted words to the diagram"><h3>Add to the mind map</h3>
      <ul>{left.map((w) => (
        <li key={w.text}><b>{w.text}</b><small>{WORD_NAMES[w.kind]}</small>
          {w.kind === 'sub' && mains.length > 0 ? <select aria-label={`Join “${w.text}” to`} value="" onChange={(e) => e.target.value && onAdd(w, e.target.value)}><option value="">Join to…</option>{mains.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
            : <button type="button" className="hw-btn" disabled={w.kind === 'sub'} onClick={() => onAdd(w)}><Plus size={15} /> Add</button>}</li>
      ))}</ul></section>
  );
}
