// One answered question: shown to the pupil once results are out, and to the
// teacher while marking.
import type { ReactNode } from 'react';
import '@fontsource/lexend/400.css';
import '@fontsource/lexend/600.css';
import '../examprep/examprep.css';
import type { Context, Item } from '../examprep/types';
import { Figure } from '../examprep/ui/Art';
import { Feedback, ModelAnswer } from '../examprep/ui/Feedback';
import { ResponseFor } from '../examprep/ui/Responses';
import { useTheme } from '../examprep/ui/Shell';
import { autoMark, awarded, strip } from './marks';
import type { Saved } from './api';

/** Gives ExamPrep's question styles to a page outside ExamPrep. */
export function QuestionArea({ children, full = false }: { children: ReactNode; full?: boolean }) {
  const [theme] = useTheme();
  return (
    <div className={'ep-app tint-white font-lexend' + (full ? '' : ' hw-embed')} data-theme={theme}>
      {children}
    </div>
  );
}

export function AnswerReview({
  item,
  number,
  saved,
  context,
  children,
}: {
  item: Item;
  number: string;
  saved?: Saved;
  context?: Context;
  children?: ReactNode;
}) {
  const value = strip(saved?.response?.value);
  const { marks, outcome } = autoMark(item, value);
  const given = awarded(saved) ?? (saved?.response ? null : 0);
  // The automatic breakdown is only right while its mark is the one given.
  const explain = marks !== null && (given === marks || given === null) && !outcome.pending;
  return (
    <article className="hw-answer">
      <header>
        <span className="ep-q-number" aria-hidden="true">{number}</span>
        <h3>
          <span className="ep-sr">Question {number}. </span>
          {item.prompt}
        </h3>
        <strong className="hw-marks">
          {given === null ? 'Not marked yet' : `${given} / ${item.marks}`}
        </strong>
      </header>
      {context && (
        <details>
          <summary>Scenario: {context.title}</summary>
          {context.paragraphs.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </details>
      )}
      {item.figure && item.kind !== 'label' && (
        <div className="ep-figure-box"><Figure name={item.figure} /></div>
      )}
      {item.images?.map((i) => (
        <div className="ep-figure-box" key={i.src}><img className="ep-q-image" src={i.src} alt={i.alt} /></div>
      ))}
      {!saved?.response && <p className="hw-none">No answer given.</p>}
      <ResponseFor item={item} value={value} onChange={() => {}} locked reveal={explain} />
      {saved?.comment && (
        <p className="hw-comment"><strong>Teacher comment:</strong> {saved.comment}</p>
      )}
      {explain ? (
        <Feedback item={item} outcome={outcome} value={value} onChange={() => {}} />
      ) : (
        <Scheme item={item} />
      )}
      {children}
    </article>
  );
}

function Scheme({ item }: { item: Item }) {
  const points = 'points' in item ? item.points : undefined;
  const levels = 'levels' in item ? item.levels : undefined;
  return (
    <details className="ep-panel" open>
      <summary>Mark scheme</summary>
      {item.kind === 'short' && <p>Accepted: {item.accept.map((g) => g[0]).join('; ')}.</p>}
      {points && (
        <ul>
          {points.map((p) => (
            <li key={p.id}>{p.text}</li>
          ))}
        </ul>
      )}
      {levels?.map((l) => (
        <p key={l.label}><strong>{l.label} ({l.marks[0]} to {l.marks[1]} marks)</strong> {l.text}</p>
      ))}
      {item.model && <ModelAnswer model={item.model} />}
      {'why' in item && item.why && <p>{item.why}</p>}
      {item.kind === 'table' && (
        <ul>
          {item.rows.flatMap((row, r) =>
            row.flatMap((c, i) => {
              const text = 'bank' in c ? c.bank.join(' / ') : 'text' in c ? c.text : '';
              return text ? [<li key={r + '-' + i}>Row {r + 1}, {item.columns[i]}: {text}</li>] : [];
            }),
          )}
        </ul>
      )}
    </details>
  );
}
