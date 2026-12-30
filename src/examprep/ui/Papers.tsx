// Full papers grouped by level. A paper is named by its level and number
// (Guided Practice 01); its scenario is shown second.
import { Link } from 'react-router-dom';
import { ArrowRight, FileDown, FileText } from 'lucide-react';
import { usePrintable } from '../../paper/api';
import { papers } from '../bank';
import type { Store } from '../store';
import {
  DIFFICULTY_LABEL,
  SERIES_ORDER,
  SUPPORT_DETAIL,
  SUPPORT_LABEL,
  paperItem,
  paperName,
} from '../support';
import type { Paper } from '../types';

const SERIES_INTRO: Record<Paper['series'], string> = {
  guided:
    'Full support: word banks, hints, sentence starters and worked examples while you learn the paper.',
  intermediate:
    'Less help: word banks that are part of the question stay, but no starters or worked examples.',
  independent:
    'Answer from memory. Word banks added for practice are removed and you type your answers.',
  mock: 'Exam conditions, with a suggested time of 90 minutes. Answers and marks are shown only when you finish.',
  mastery:
    'Harder questions that test close distinctions, unfamiliar contexts and justified judgements.',
  special:
    'Papers in the Guided Exam Practice pattern: design tools first, short questions, then one scenario that builds.',
};

export const paperMarks = (p: Paper) =>
  p.visibility === 'protected' ? p.marks : p.sections
    .flatMap((s) => s.items)
    .reduce((n, id) => n + (paperItem(p, id)?.marks ?? 0), 0);

export function PaperLevels({
  store,
  qualification,
}: {
  store: Store;
  qualification?: string;
}) {
  const s = store.state;
  const printable = usePrintable();
  const list = papers.filter(
    (p) => !qualification || p.qualification === qualification,
  );
  return (
    <div className="ep-levels" role="tabpanel" aria-label="Full papers">
      {SERIES_ORDER.filter((x) => list.some((p) => p.series === x)).map(
        (series) => (
          <section key={series} className="ep-level">
            <h2 className="ep-level-title">
              {paperName({ series, number: 0 } as Paper).replace(/ 00$/, '')}
            </h2>
            <p className="ep-level-intro">{SERIES_INTRO[series]}</p>
            <ul className="ep-p-list">
              {list
                .filter((p) => p.series === series)
                .sort((a, b) => a.number - b.number)
                .map((p) => {
                  const live = s.mocks[p.id];
                  const last = s.mockHistory
                    .filter((h) => h.paper === p.id)
                    .slice(-1)[0];
                  const marks = paperMarks(p);
                  const to = p.visibility === 'protected'
                    ? `/examprep/secure/${p.id}`
                    : live && !live.submittedAt
                      ? `/examprep/mocks/${p.id}/sit`
                      : `/examprep/mocks/${p.id}`;
                  return (
                    <li key={p.id} className={printable.has(p.id) ? 'ep-p-taken' : undefined}>
                      <Link className="ep-p-row" to={to}>
                        <span className="ep-p-code">
                          <FileText size={22} aria-hidden="true" />
                        </span>
                        <span className="ep-p-main">
                          <strong>{paperName(p)}</strong>
                          <span className="ep-p-scenario">{p.title}</span>
                          <span className="ep-p-meta">
                            {p.minutes} minutes · {marks} marks
                          </span>
                          <span className="ep-p-tags">
                            <span
                              className={'ep-pill support-' + p.support}
                              title={SUPPORT_DETAIL[p.support]}
                            >
                              {SUPPORT_LABEL[p.support]}
                            </span>
                            <span className="ep-pill">
                              {DIFFICULTY_LABEL[p.difficulty]} difficulty
                            </span>
                            {p.visibility === 'protected' && (
                              <span className="ep-pill">
                                Answers held back
                              </span>
                            )}
                            {live && !live.submittedAt && (
                              <span className="ep-pill on">In progress</span>
                            )}
                            {last && (
                              <span className="ep-pill">
                                Last: {last.score} / {last.max}
                                {last.pending
                                  ? ` · ${last.pending} to mark`
                                  : ''}
                              </span>
                            )}
                          </span>
                        </span>
                        <ArrowRight
                          className="ep-p-go"
                          size={22}
                          aria-hidden="true"
                        />
                      </Link>
                      {printable.has(p.id) && (
                        <Link
                          className="ep-btn ep-p-export"
                          to={`/teacher/papers/${p.id}`}
                          aria-label={`Export ${paperName(p)} to Word or PDF`}
                        >
                          <FileDown size={18} aria-hidden="true" /> Export
                        </Link>
                      )}
                    </li>
                  );
                })}
            </ul>
          </section>
        ),
      )}
      <p className="ep-footnote">
        Difficulty is set by your teacher from the questions chosen, not
        measured from results. Support and difficulty are separate: a
        challenging question can still be asked with full support. All papers
        are unofficial practice and not produced or endorsed by OCR.
      </p>
    </div>
  );
}
