// The J277 course page. Topics and full papers use the same pages as every
// other course (Specs.tsx); this adds J277 progress and keeps older links.
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, BookMarked } from 'lucide-react';
import { findItems, getPaper, topicsOf } from '../bank';
import { csAttempts, csPath, units } from '../j277';
import { QuickHistory } from '../quick/History';
import type { QuickStore } from '../quick/store';
import type { Store } from '../store';
import { MasteryTable } from './Progress';
import { SpecHome } from './Specs';

/** Where links made before J277 had topic pages lead now. */
function practiceFor(set: string) {
  const to = '/examprep/practice?course=j277&';
  if (set === 'retry') return to + 'set=review';
  if (set === '1' || set === '2') return to + 'paper=' + set;
  return units.some((u) => u.code === set) ? to + 'topic=' + set : csPath;
}

export function ComputerScience({ store, quick }: { store: Store; quick: QuickStore }) {
  const [params] = useSearchParams();
  const set = params.get('set');
  if (set) return <Navigate replace to={practiceFor(set)} />;
  if (params.get('view') === 'progress') return <CsProgress store={store} quick={quick} />;
  return <SpecHome store={store} />;
}

function CsProgress({ store, quick }: { store: Store; quick: QuickStore }) {
  const attempts = csAttempts(store.state);
  const lists = Object.values(attempts);
  const marked = lists.map((l) => l.filter((a) => !a.pending)).filter((l) => l.length);
  const best = marked.map((l) => Math.max(...l.map((a) => a.score)));
  const waiting = lists.filter((l) => l[l.length - 1].pending).length;
  const missed = marked.filter((l) => l[l.length - 1].score < l[l.length - 1].max).length;
  const papers = store.state.mockHistory.filter((h) => getPaper(h.paper)?.qualification === 'j277').length;
  const stats: [number, string, number?][] = [
    [marked.length, 'questions answered', findItems({ qualification: 'j277' }).length],
    [best.reduce((a, b) => a + b, 0), 'marks earned', marked.reduce((n, l) => n + l[0].max, 0)],
    [marked.filter((l, i) => best[i] === l[0].max).length, 'full marks'],
    ...(papers ? [[papers, 'mock papers'] as [number, string]] : []),
  ];
  return (
    <>
      <div className="ep-page-head">
        <p className="ep-overline">My Progress · J277 Computer Science</p>
        <h1>{marked.length ? 'How you are doing' : 'Your progress will appear here'}</h1>
        <p>
          {marked.length
            ? 'Marks are from your best attempt. Mastery uses first attempts only, and self-marked answers count half because nobody has checked them yet.'
            : 'Answer a few questions in any topic area and your marks for it appear on this page.'}
        </p>
      </div>
      {marked.length > 0 && (
        <section className="ep-stats" aria-label="Summary">
          {stats.map(([n, label, of]) => (
            <div className="ep-stat" key={label}>
              <strong>
                {n}
                {of !== undefined && <small> / {of}</small>}
              </strong>
              <span>{label}</span>
            </div>
          ))}
        </section>
      )}
      {waiting > 0 && (
        <p className="ep-note">
          <BookMarked size={16} aria-hidden="true" /> {waiting} written {waiting === 1 ? 'answer is' : 'answers are'} waiting
          for you to mark against the model answer. Open the question again to mark it.
        </p>
      )}
      {missed > 0 && (
        <p>
          <Link className="ep-btn primary" to="/examprep/practice?course=j277&set=review">
            Review missed marks ({missed}) <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </p>
      )}
      <QuickHistory quick={quick} course="j277" />
      <section aria-labelledby="ep-mastery-h">
        <div className="ep-section-head">
          <h2 id="ep-mastery-h">Topic mastery</h2>
        </div>
        <MasteryTable topics={topicsOf('j277')} state={{ ...store.state, attempts }} link={(id) => `${csPath}/${id}`} />
      </section>
    </>
  );
}
