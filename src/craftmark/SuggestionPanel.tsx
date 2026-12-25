// What the model thinks of one answer: its mark, how sure it is, and which
// parts of the answer earned which marking points.
import { pct, type Suggestion } from './api';
import './craftmark.css';

export function SuggestionPanel({ s, onUse }: { s: Suggestion; onUse?: (marks: number) => void }) {
  const status = s.release ? 'Released automatically' : s.mode === 'levels' ? 'Waiting for you (levels question)' : 'Waiting for you';
  return (
    <div className={'cm-suggest' + (s.release ? ' released' : '')}>
      <div className="cm-suggest-head">
        <strong>Auto-mark: {s.marks} / {s.max}</strong>
        <span>{pct(s.confidence)} sure · {status}</span>
        {onUse && <button type="button" className="ep-btn small" onClick={() => onUse(s.marks)}>Use this mark</button>}
      </div>
      {s.points && (
        <ul className="cm-points">
          {s.points.map((p) => (
            <li key={p.id} className={p.credited ? 'yes' : 'no'}>
              <span aria-hidden>{p.credited ? '✓' : '✗'}</span>
              <div>
                <b>{p.tag === 'development' ? 'Development' : 'Point'}:</b> {p.text}
                {p.credited && p.evidence && <small>From the answer: “{p.evidence}”</small>}
              </div>
              <em>{pct(p.p)}</em>
            </li>
          ))}
        </ul>
      )}
      {s.level && <p><b>{s.level.label}</b> ({s.level.marks[0]}–{s.level.marks[1]}): {s.level.text}</p>}
      {s.areas && (
        <ul className="cm-points">
          {s.areas.map((a) => (
            <li key={a.label} className={a.covered ? 'yes' : 'no'}>
              <span aria-hidden>{a.covered ? '✓' : '✗'}</span>
              <div>
                <b>{a.label}</b>
                {a.covered && a.evidence && <small>“{a.evidence}”</small>}
              </div>
              <em>{pct(a.strength)}</em>
            </li>
          ))}
        </ul>
      )}
      {s.answers && (
        <ul className="cm-points">
          {s.answers.map((a, i) => (
            <li key={i} className={a.verdict === 'right' ? 'yes' : a.verdict === 'wrong' ? 'no' : 'maybe'}>
              <span aria-hidden>{a.verdict === 'right' ? '✓' : a.verdict === 'wrong' ? '✗' : '?'}</span>
              <div><b>{a.text}</b> <small>{a.how}</small></div>
            </li>
          ))}
        </ul>
      )}
      {s.notes.length > 0 && <p className="cm-notes">{s.notes.join(' ')}</p>}
    </div>
  );
}
