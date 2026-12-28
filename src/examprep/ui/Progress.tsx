import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookMarked,
  Compass,
  Flag,
  MessageSquareQuote,
  PenSquare,
  Target,
} from 'lucide-react';
import {
  bundled,
  KIND_LABEL,
  findItems,
  getItem,
  getPaper,
  getTopic,
  topics,
  R050_SPEC,
} from '../bank';
import { cardStats, weakSpecs } from '../flash';
import {
  breakdown,
  MASTERY_LEVELS,
  recommendations,
  topicEvidence,
  totals,
} from '../insights';
import type { ExamState, Store } from '../store';
import type { TopicArea } from '../types';
import { QuickHistory } from '../quick/History';
import type { QuickStore } from '../quick/store';
import { TopicArt } from './Art';
import { MasteryBadge } from './Topics';

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

/** J277 has a progress page of its own. */
const isCs = (id: string) => getItem(id)?.qualification === 'j277';

/** How secure each topic is, and why. Also used on the J277 progress page. */
export function MasteryTable({ topics, state, link }: {
  topics: TopicArea[];
  state: ExamState;
  link: (topic: string) => string;
}) {
  return (
    <div
      className="ep-progress-table"
      role="table"
      aria-label="Topic mastery"
    >
      <div role="row" className="ep-pt-row head">
        <span role="columnheader">Topic area</span>
        <span role="columnheader">Attempted</span>
        <span role="columnheader">First-attempt marks</span>
        <span role="columnheader">Sub-topics covered</span>
        <span role="columnheader">Mastery</span>
      </div>
      {topics.map((tp) => {
        const e = topicEvidence(tp, state);
        return (
          <div
            role="row"
            key={tp.id}
            className="ep-pt-row"
            style={{ '--topic': tp.colour } as React.CSSProperties}
          >
            <span role="cell" className="ep-pt-topic">
              <TopicArt name={tp.icon} colour={tp.colour} size={36} />
              <Link to={link(tp.id)}>
                <small>{tp.code}</small> {tp.title}
              </Link>
            </span>
            <span role="cell">
              {e.attempted} / {e.available}
            </span>
            <span role="cell">
              {e.accuracy === null
                ? '–'
                : `${Math.round(e.accuracy * 100)}%`}
            </span>
            <span role="cell">
              <span
                className="ep-mini-bar"
                role="img"
                aria-label={`${Math.round(e.coverage * 100)}% of sub-topics`}
              >
                <span
                  style={{ width: Math.round(e.coverage * 100) + '%' }}
                />
              </span>
            </span>
            <span role="cell" className="ep-pt-mastery">
              <MasteryBadge e={e} />
              <small>{e.why}</small>
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function Progress({ store, quick }: { store: Store; quick: QuickStore }) {
  const s = store.state;
  const t = totals(s);
  const practical = findItems({ kind: 'practical' });
  const practicalDone = practical.filter((i) =>
    s.attempts[i.id]?.some((a) => !a.pending),
  ).length;
  const pendingSelf = Object.entries(s.attempts).filter(
    ([id, list]) => list[list.length - 1]?.pending && !isCs(id),
  ).length;
  const recs = recommendations(s);
  const recent = s.recent.filter((r) => !isCs(r.id)).slice(0, 8);

  if (t.attempted === 0 && s.mockHistory.length === 0)
    return (
      <>
        <div className="ep-page-head">
          <p className="ep-overline">My Progress</p>
          <h1>Your progress will appear here</h1>
          <p>
            Nothing is shown until you have answered questions, so every number
            on this page comes from your own work.
          </p>
        </div>
        <div className="ep-empty-panel">
          <TopicArt name="data" colour="#4054D8" size={88} />
          <div>
            <h2>Start with a topic</h2>
            <p>
              Answer a few questions in any topic area. After three questions
              worth six marks or more in a topic, you will see a mastery level
              with the reason for it.
            </p>
            <Link className="ep-btn primary" to="/examprep">
              Choose a topic <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
        {quick.list.length > 0 && <QuickHistory quick={quick} />}
      </>
    );

  return (
    <>
      <div className="ep-page-head">
        <p className="ep-overline">My Progress</p>
        <h1>How you are doing</h1>
        <p>
          Marks are from your best attempt. Mastery uses first attempts only,
          and self-marked answers count half because nobody has checked them
          yet.
        </p>
      </div>

      <section className="ep-stats" aria-label="Summary">
        <div className="ep-stat">
          <strong>{t.attempted}</strong>
          <span>questions answered</span>
        </div>
        <div className="ep-stat">
          <strong>
            {t.marks}
            <small> / {t.max}</small>
          </strong>
          <span>marks earned</span>
        </div>
        <div className="ep-stat">
          <strong>{t.completed}</strong>
          <span>full marks</span>
        </div>
        <div className="ep-stat">
          <strong>
            {practicalDone}
            <small> / {practical.length}</small>
          </strong>
          <span>design tasks done</span>
        </div>
        <div className="ep-stat">
          <strong>{s.mockHistory.length}</strong>
          <span>mock papers</span>
        </div>
      </section>

      {pendingSelf > 0 && (
        <p className="ep-note">
          <BookMarked size={16} aria-hidden="true" /> {pendingSelf} written{' '}
          {pendingSelf === 1 ? 'answer is' : 'answers are'} waiting for you to
          mark against the model answer. Open the question again to mark it.
        </p>
      )}

      <QuickHistory quick={quick} />

      <section aria-labelledby="ep-mastery-h">
        <div className="ep-section-head">
          <h2 id="ep-mastery-h">Topic mastery</h2>
          <span className="ep-muted">{MASTERY_LEVELS.join(' · ')}</span>
        </div>
        <MasteryTable topics={topics} state={s} link={(id) => `/examprep/topics/${id}`} />
      </section>

      <Breakdown store={store} />

      <div className="ep-two">
        <section aria-labelledby="ep-weak-h" className="ep-panel">
          <h2 id="ep-weak-h">
            <Target size={18} aria-hidden="true" /> Areas to revisit
          </h2>
          {recs.length ? (
            <ul className="ep-list">
              {recs.slice(0, 4).map((r) => (
                <li key={r.rule.tag}>
                  <Link to={`/examprep/practice?tag=${r.rule.tag}`}>
                    {r.rule.title}
                  </Link>
                  <small>Seen {r.count} times in your answers</small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ep-muted">
              No repeated mistakes yet. Areas appear here when the same
              misconception shows up more than once.
            </p>
          )}
          <Link className="ep-btn" to="/examprep/practice?set=review">
            <Flag size={16} aria-hidden="true" /> Review dropped and flagged
            questions
          </Link>
        </section>

        <section aria-labelledby="ep-mockh-h" className="ep-panel">
          <h2 id="ep-mockh-h">
            <PenSquare size={18} aria-hidden="true" /> Mock papers
          </h2>
          {s.mockHistory.length ? (
            <ul className="ep-list">
              {[...s.mockHistory]
                .reverse()
                .slice(0, 6)
                .map((m, i) => (
                  <li key={i}>
                    <span>
                      {(getPaper(m.paper) ?? bundled.papers.find((x) => x.id === m.paper))?.title ?? s.mocks[m.paper]?.snapshot?.paper.title ?? m.paper}{' '}
                      <small>
                        ({m.mode === 'exam' ? 'exam mode' : 'practice mode'})
                      </small>
                    </span>
                    <small>
                      {when(m.at)} · {m.score} / {m.max} marks
                      {m.pending
                        ? ` · ${m.pending} written answers to mark`
                        : ''}
                    </small>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="ep-muted">You have not submitted a mock paper yet.</p>
          )}
          <Link className="ep-btn" to="/examprep/mocks">
            Mock papers <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </section>
      </div>

      {recent.length > 0 && (
        <section aria-labelledby="ep-recent-h" className="ep-panel">
          <h2 id="ep-recent-h">Recent practice</h2>
          <ul className="ep-list">
            {recent.map((r) => {
              const item = getItem(r.id);
              if (!item) return null;
              const list = s.attempts[r.id] ?? [];
              const last = list[list.length - 1];
              return (
                <li key={r.id + r.at}>
                  <Link to={`/examprep/practice?ids=${r.id}`}>
                    {item.stub
                      ? `${KIND_LABEL[item.kind]} · ${getTopic(item.topic)?.subtopics.find((x) => x.id === item.subtopic)?.title ?? item.spec}`
                      : item.prompt.length > 90
                        ? item.prompt.slice(0, 88) + '…'
                        : item.prompt}
                  </Link>
                  <small>
                    {getTopic(item.topic)?.code} · {when(r.at)} ·{' '}
                    {last
                      ? last.pending
                        ? 'waiting for your marking'
                        : `${last.score} / ${last.max} marks`
                      : 'not checked'}
                  </small>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <p className="ep-footnote">
        Progress is saved in this browser for your account. It is practice
        evidence for you, not an official record.
      </p>
    </>
  );
}

export function Revision({ store }: { store: Store }) {
  const s = store.state;
  const recs = recommendations(s);
  const review = findItems({ qualification: 'j836-r050' }).filter((i) => {
    const a = s.attempts[i.id];
    const last = a?.[a.length - 1];
    return (
      (last && !last.pending && last.score < last.max) || s.flags.includes(i.id)
    );
  });
  return (
    <>
      <div className="ep-page-head">
        <p className="ep-overline">Targeted Revision</p>
        <h1>Practice chosen from your answers</h1>
        <p>
          Each suggestion comes from a rule: a misconception that has shown up
          at least twice in your answers. Nothing here is guessed.
        </p>
      </div>
      <div className="ep-rev-quick">
        <Link className="ep-card green" to="/examprep/practice?set=review">
          <span className="ep-card-icon">
            <Flag size={22} aria-hidden="true" />
          </span>
          <strong>Review questions</strong>
          <span>
            {review.length
              ? `${review.length} questions where you dropped marks or set a flag.`
              : 'Questions you drop marks on, or flag, collect here.'}
          </span>
        </Link>
        <Link className="ep-card amber" to="/examprep/technique">
          <span className="ep-card-icon">
            <MessageSquareQuote size={22} aria-hidden="true" />
          </span>
          <strong>Exam technique</strong>
          <span>Command words and how marks are given.</span>
        </Link>
        <Link className="ep-card purple" to="/examprep/practical">
          <span className="ep-card-icon">
            <Compass size={22} aria-hidden="true" />
          </span>
          <strong>Design tasks</strong>
          <span>Practical questions in the DesignCraft editor.</span>
        </Link>
      </div>
      {recs.length ? (
        <div className="ep-rev-grid">
          {recs.map((r) => (
            <article key={r.rule.tag} className="ep-rev">
              <header>
                <span className="ep-pill">
                  {r.count >= 4 ? 'Seen often' : 'Seen more than once'}
                </span>
                <h2>{r.rule.title}</h2>
              </header>
              <p>{r.rule.advice}</p>
              <div className="ep-rev-actions">
                <Link
                  className="ep-btn primary"
                  to={`/examprep/practice?tag=${r.rule.tag}`}
                >
                  {r.rule.practice.label} · {r.items.length}{' '}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
                {r.rule.technique && (
                  <Link
                    className="ep-btn"
                    to={`/examprep/technique/${r.rule.technique}`}
                  >
                    How to “{r.rule.technique}”
                  </Link>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="ep-empty-panel">
          <TopicArt name="security" colour="#059669" size={80} />
          <div>
            <h2>No repeated mistakes yet</h2>
            <p>
              As you answer questions, common misconceptions (for example mixing
              up validation and verification) are noted. When one appears twice,
              a focused practice set appears here.
            </p>
            <Link className="ep-btn primary" to="/examprep">
              Practise a topic <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </>
  );
}

const pctOf = (t?: { marks: number; max: number }) =>
  t && t.max ? Math.round((t.marks / t.max) * 100) + '%' : '–';

/** Supported vs independent work, command words, spec points, terms. */
function Breakdown({ store }: { store: Store }) {
  const s = store.state;
  const b = breakdown(s);
  const cards = cardStats(s);
  const weak = weakSpecs(s);
  const specRows = [...b.spec.entries()]
    .filter(([, t]) => t.n >= 2)
    .sort((x, y) => x[1].marks / x[1].max - y[1].marks / y[1].max)
    .slice(0, 8);
  const label: Record<string, string> = {
    full: 'With full support (guided)',
    reduced: 'With some support',
    none: 'Independent or exam conditions',
  };
  return (
    <section aria-labelledby="ep-break-h" className="ep-breakdown">
      <h2 id="ep-break-h">Supported and independent work</h2>
      <p className="ep-muted">
        Guided answers show you are learning; only answers with less help count
        towards mastery. First attempts only.
      </p>
      <div className="ep-stats">
        {(['full', 'reduced', 'none'] as const).map((k) => (
          <div className="ep-stat" key={k}>
            <strong>{pctOf(b.support.get(k))}</strong>
            <span>
              {label[k]} · {b.support.get(k)?.n ?? 0} questions
            </span>
          </div>
        ))}
        <div className="ep-stat">
          <strong>
            {b.improvement.first === null
              ? '–'
              : `${Math.round(b.improvement.first * 100)}% → ${Math.round(b.improvement.best! * 100)}%`}
          </strong>
          <span>
            improvement on {b.improvement.retried} retried questions (
            {b.improvement.improved} improved)
          </span>
        </div>
      </div>
      <div className="ep-two">
        <section className="ep-panel" aria-labelledby="ep-cw-h">
          <h3 id="ep-cw-h">Command words</h3>
          {b.command.size ? (
            <ul className="ep-list">
              {[...b.command.entries()].map(([cw, t]) => (
                <li key={cw}>
                  <Link to={`/examprep/technique/${cw}`}>
                    {cw[0].toUpperCase() + cw.slice(1)}
                  </Link>
                  <small>
                    {pctOf(t)} of marks · {t.n} questions
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ep-muted">No answers yet.</p>
          )}
        </section>
        <section className="ep-panel" aria-labelledby="ep-sp-h">
          <h3 id="ep-sp-h">Specification points to work on</h3>
          {specRows.length ? (
            <ul className="ep-list">
              {specRows.map(([code, t]) => (
                <li key={code}>
                  <Link to={`/examprep/practice?spec=${code}`}>
                    {code} · {R050_SPEC.find((p) => p.code === code)?.title}
                  </Link>
                  <small>
                    {pctOf(t)} on first tries · {t.n} questions
                    {weak.some((w) => w.spec === code) && (
                      <>
                        {' · '}
                        <Link
                          to={`/examprep/flashcards/study?spec=${code}&set=all&mode=flip`}
                        >
                          flashcards
                        </Link>
                      </>
                    )}
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ep-muted">
              Answer two or more questions on a specification point to see it
              here.
            </p>
          )}
        </section>
        <section className="ep-panel" aria-labelledby="ep-term-h">
          <h3 id="ep-term-h">Terminology (flashcards)</h3>
          <p>
            {cards.studied} of {cards.total} cards studied · {cards.secure}{' '}
            secure
          </p>
          <p className="ep-muted small">
            Self-rated confidence{' '}
            {cards.confidence === null
              ? '–'
              : Math.round(cards.confidence * 100) + '%'}{' '}
            · typed answers correct{' '}
            {cards.accuracy === null
              ? '–'
              : Math.round(cards.accuracy * 100) + '%'}
          </p>
          {cards.mistakes.length > 0 && (
            <p>
              Repeated mistakes:{' '}
              {cards.mistakes
                .slice(0, 5)
                .map((c) => c.back.split(/[.:]/)[0])
                .join(', ')}
            </p>
          )}
          <Link className="ep-btn small" to="/examprep/flashcards">
            Open flashcards
          </Link>
        </section>
        <section className="ep-panel" aria-labelledby="ep-flag-h">
          <h3 id="ep-flag-h">Flagged for review</h3>
          <p>
            {s.flags.length} flagged questions · {s.reviewed.length} reviewed
          </p>
          {s.flags.length > 0 && (
            <Link className="ep-btn small" to="/examprep/practice?set=review">
              Review flagged questions
            </Link>
          )}
        </section>
      </div>
    </section>
  );
}
