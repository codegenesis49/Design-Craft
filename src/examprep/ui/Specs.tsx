// The way in to ExamPrep: choose a specification, then practise it by topic
// (down to each official spec point) or sit a full paper.
import { PaperLevels } from './Papers';
import { SUPPORT_DETAIL } from '../support';
import { formatLabel } from '../format';
import { useEffect } from 'react';
import { useLearning } from '../../learning/session';
import { lessonPath, libraryRoot } from '../../lessons/pages';
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Clock,
  FileText,
  FlaskConical,
  Layers,
  Lock,
  Zap,
} from 'lucide-react';
import { marksItself } from '../marking';
import {
  findItems,
  getTopic,
  papers,
  qualifications,
  specPoints,
  topicsOf,
  unitOfPoint,
} from '../bank';
import { attemptsFor, csQuestions, papers as csPapers, units } from '../j277';
import type { Attempt, Store } from '../store';
import type { Item, TopicArea } from '../types';

const done = (attempts: Record<string, Attempt[]>, list: Item[]) =>
  list.filter((i) => attempts[i.id]?.some((a) => !a.pending)).length;

function Progress({ n, of }: { n: number; of: number }) {
  const pct = of ? Math.round((n / of) * 100) : 0;
  return (
    <span className="ep-p-progress">
      <span className="ep-p-bar" aria-hidden="true">
        <span style={{ width: pct + '%' }} />
      </span>
      <span>
        {n} of {of} done
      </span>
    </span>
  );
}

/** What learners do in these questions, most common first. */
function formatsOf(list: Item[]) {
  const count = new Map<string, number>();
  for (const i of list) {
    const name = formatLabel(i);
    if (name) count.set(name, (count.get(name) ?? 0) + 1);
  }
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name);
}

export function SpecList({ store }: { store: Store }) {
  const navigate = useNavigate();
  return (
    <section className="ep-p-page">
      <header className="ep-p-head">
        <h1>Exam prep</h1>
        <p>Choose your specification.</p>
      </header>
      <ul className="ep-p-list" aria-label="Specifications">
        {qualifications.map((q) => {
          const count = q.available
            ? findItems({ qualification: q.id }).length
            : 0;
          return (
            <li key={q.id}>
              <button
                className="ep-p-row ep-p-spec"
                disabled={!q.available}
                onClick={() => {
                  store.update((s) => ({ ...s, qualification: q.id }));
                  navigate(`/examprep/spec/${q.id}`);
                }}
              >
                <span className="ep-p-code">{q.code}</span>
                <span className="ep-p-main">
                  <strong>
                    {q.title}: {q.unit} {q.unitTitle}
                  </strong>
                  {q.id==='j277' ? <span className="ep-p-meta">Two papers · 11 topic areas · {csQuestions.length} practice questions</span> : q.available ? (
                    <span className="ep-p-meta">
                      <Clock size={16} aria-hidden="true" /> Exam{' '}
                      {q.examMinutes} minutes, {q.examMarks} marks · {count}{' '}
                      questions
                    </span>
                  ) : (
                    <span className="ep-p-meta">
                      <Lock size={16} aria-hidden="true" /> Coming later
                    </span>
                  )}
                </span>
                {q.available && (
                  <ArrowRight
                    className="ep-p-go"
                    size={22}
                    aria-hidden="true"
                  />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function SpecHome({ store }: { store: Store }) {
  const { qid = 'j277' } = useParams(); // the J277 route has no :qid
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'papers' ? 'papers' : 'topics';
  const q = qualifications.find((x) => x.id === qid && x.available);
  const chosen = store.state.qualification;
  useEffect(() => {
    if (q && chosen !== q.id)
      store.update((s) => ({ ...s, qualification: q.id }));
  }, [q, chosen, store]);
  if (!q)
    return (
      <div className="ep-empty">
        <h1>Specification not found</h1>
        <Link className="ep-btn primary" to="/examprep">
          All specifications
        </Link>
      </div>
    );
  const cs = q.id === 'j277';
  const attempts = attemptsFor(q.id, store.state);
  const qTopics = topicsOf(q.id);
  return (
    <section className="ep-p-page">
      <Link className="ep-p-back" to="/examprep">
        <ArrowLeft size={18} aria-hidden="true" /> All specifications
      </Link>
      <header className="ep-p-head">
        <p className="ep-p-kicker">
          {q.code} · {cs ? 'OCR GCSE' : q.title}
        </p>
        <h1>{cs ? 'Computer Science' : `${q.unit} ${q.unitTitle}`}</h1>
        {cs ? (
          <p>
            There are two exams. Each is 90 minutes and 80 marks. Paper 1 is
            computer systems. Paper 2 is algorithms and programming.
          </p>
        ) : q.id === 'j836-r050' ? (
          <p>
            The exam is {q.examMinutes} minutes and {q.examMarks} marks. Section
            A is short questions. Section B is questions about a scenario.
          </p>
        ) : (
          q.note && <p>{q.note}</p>
        )}
      </header>
      <div className="ep-p-switch" role="tablist" aria-label="Practise by">
        <button
          role="tab"
          aria-selected={view === 'topics'}
          onClick={() => setParams({}, { replace: true })}
        >
          <BookOpen size={20} aria-hidden="true" /> Topics
        </button>
        <button
          role="tab"
          aria-selected={view === 'papers'}
          onClick={() => setParams({ view: 'papers' }, { replace: true })}
        >
          <FileText size={20} aria-hidden="true" /> Full papers
        </button>
      </div>
      {view === 'topics' && <QuickMarks course={q.id} />}
      {view === 'topics' ? (
        cs ? (
          <div role="tabpanel">
            {csPapers.map((title, i) => (
              <section key={title}>
                <h2 className="ep-p-h2">
                  Paper {i + 1} · {title}
                </h2>
                <TopicList
                  label={`Paper ${i + 1} topic areas`}
                  course={q.id}
                  topics={qTopics.filter((t) => t.code.startsWith(`${i + 1}.`))}
                  attempts={attempts}
                />
              </section>
            ))}
          </div>
        ) : (
          <div role="tabpanel">
            <TopicList
              label="Topic areas"
              course={q.id}
              topics={qTopics}
              attempts={attempts}
            />
          </div>
        )
      ) : (
        <>
          {cs && <WholePapers attempts={attempts} />}
          {(!cs || papers.some((p) => p.qualification === q.id)) && (
            <PaperLevels store={store} qualification={q.id} />
          )}
        </>
      )}
    </section>
  );
}

function TopicList({
  label,
  course,
  topics,
  attempts,
}: {
  label: string;
  course: string;
  topics: TopicArea[];
  attempts: Record<string, Attempt[]>;
}) {
  return (
    <ul className="ep-p-list" aria-label={label}>
      {topics.map((t) => {
        const list = findItems({ topic: t.id });
        return (
          <li key={t.id}>
            <Link
              className="ep-p-row"
              to={`/examprep/spec/${course}/${t.id}`}
              style={{ '--topic': t.colour } as React.CSSProperties}
            >
              <span className="ep-p-code topic">{t.code}</span>
              <span className="ep-p-main">
                <strong>{t.title}</strong>
                <span className="ep-p-meta">{t.summary}</span>
                <Progress n={done(attempts, list)} of={list.length} />
              </span>
              <ArrowRight className="ep-p-go" size={22} aria-hidden="true" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** J277: every practice question for one exam paper, topic by topic. */
function WholePapers({ attempts }: { attempts: Record<string, Attempt[]> }) {
  return (
    <section className="ep-level">
      <h2 className="ep-level-title">Practise a whole paper</h2>
      <p className="ep-level-intro">
        Every practice question for that paper, one topic after another. There
        is no timer and you can stop and carry on later.
      </p>
      <ul className="ep-p-list" aria-label="Whole papers">
        {csPapers.map((title, i) => {
          const list = findItems({ qualification: 'j277' }).filter((q) =>
            q.topic.startsWith(`${i + 1}.`),
          );
          return (
            <li key={title}>
              <Link
                className="ep-p-row"
                to={`/examprep/practice?course=j277&paper=${i + 1}`}
              >
                <span className="ep-p-code">
                  <FileText size={22} aria-hidden="true" />
                </span>
                <span className="ep-p-main">
                  <strong>Paper {i + 1}</strong>
                  <span className="ep-p-scenario">{title}</span>
                  <Progress n={done(attempts, list)} of={list.length} />
                </span>
                <ArrowRight className="ep-p-go" size={22} aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function SpecTopic({ store }: { store: Store }) {
  const { qid = '', topicId = '' } = useParams();
  const { user } = useLearning();
  const t = getTopic(topicId);
  if (!t)
    return (
      <div className="ep-empty">
        <h1>Topic not found</h1>
        <Link className="ep-btn primary" to="/examprep">
          All specifications
        </Link>
      </div>
    );
  const attempts = attemptsFor(t.qualification, store.state);
  const lab = units.find((u) => u.code === t.id)?.lab;
  const all = findItems({ topic: t.id });
  const points = specPoints(t.qualification).filter((p) => p.topic === t.code);
  return (
    <section
      className="ep-p-page"
      style={{ '--topic': t.colour } as React.CSSProperties}
    >
      <Link className="ep-p-back" to={`/examprep/spec/${qid}`}>
        <ArrowLeft size={18} aria-hidden="true" /> All topics
      </Link>
      <header className="ep-p-head">
        <p className="ep-p-kicker">Topic area {t.code.replace('TA', '')}</p>
        <h1>{t.title}</h1>
        <p>
          {all.length} questions in the OCR exam style. Pick a part of the
          specification, or practise the whole topic.
        </p>
        <div className="ep-p-actions">
          <Link
            className="ep-btn primary"
            to={`/examprep/practice?topic=${t.id}`}
          >
            Practise the whole topic <ArrowRight size={18} aria-hidden="true" />
          </Link>
          {t.qualification === 'j277' ? (
            <Link
              className="ep-btn"
              to={`/examprep/spec/j277/flashcards?topic=${t.id}`}
            >
              <Layers size={18} aria-hidden="true" /> Flashcards
            </Link>
          ) : (
            <Link className="ep-btn" to={`/examprep/topics/${t.id}`}>
              <BookOpen size={18} aria-hidden="true" /> Notes and learning steps
            </Link>
          )}
          {all.some(marksItself) && (
            <Link
              className="ep-btn"
              to={`/examprep/quick?topic=${t.id}`}
            >
              <Zap size={18} aria-hidden="true" /> Quick Marks
            </Link>
          )}
          {lab && (
            <Link className="ep-btn" to={lab[1]}>
              <FlaskConical size={18} aria-hidden="true" /> {lab[0]}
            </Link>
          )}
        </div>
      </header>
      <SupportPicker store={store} />
      <h2 className="ep-p-h2">Specification points</h2>
      <ul className="ep-p-list">
        {points.map((p) => {
          const list = findItems({ qualification: t.qualification, spec: p.code });
          const formats = formatsOf(list);
          return (
            <li key={p.code}>
              <div className="ep-p-row ep-p-point">
                <span className="ep-p-code">{p.code}</span>
                <span className="ep-p-main">
                  <strong>{p.title}</strong>
                  {p.elements.length > 0 && (
                    <span className="ep-p-meta">{p.elements.join(' · ')}</span>
                  )}
                  <span className="ep-p-formats" aria-label="Question types">
                    {formats.slice(0, 5).map((f) => (
                      <span key={f}>{f}</span>
                    ))}
                    {formats.length > 5 && (
                      <span>+{formats.length - 5} more</span>
                    )}
                  </span>
                  <Progress n={done(attempts, list)} of={list.length} />
                </span>
                <Link
                  className="ep-btn ghost"
                  to={lessonPath({ unit: unitOfPoint(t.qualification, p.code), spec: p.code }, libraryRoot(user))}
                  aria-label={`Read and Learn ${p.code} ${p.title}`}
                >
                  <BookOpen size={18} aria-hidden="true" /> Read
                </Link>
                {list.length > 0 ? (
                  <Link
                    className="ep-btn"
                    to={`/examprep/practice?spec=${p.code}${t.qualification === 'j836-r050' ? '' : '&course=' + t.qualification}`}
                    aria-label={`Practise ${p.code} ${p.title}, ${list.length} questions`}
                  >
                    Practise <span className="ep-p-count">{list.length}</span>
                  </Link>
                ) : (
                  <span className="ep-p-meta">No questions yet</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** A short mixed session in which every question marks itself. */
function QuickMarks({ course }: { course: string }) {
  const n = findItems({ qualification: course }).filter(marksItself).length;
  if (!n) return null;
  return (
    <Link
      className="ep-p-row ep-quick"
      to={`/examprep/quick?course=${course}`}
    >
      <span className="ep-p-code">
        <Zap size={22} aria-hidden="true" />
      </span>
      <span className="ep-p-main">
        <strong>Quick Marks</strong>
        <span className="ep-p-meta">
          Choose 5 to 30 questions, marked as soon as you answer. {n} to draw from, with your results kept in Progress.
        </span>
      </span>
      <ArrowRight className="ep-p-go" size={22} aria-hidden="true" />
    </Link>
  );
}

/** How much help topic practice gives. Separate from question difficulty. */
export function SupportPicker({ store }: { store: Store }) {
  const level = store.state.settings.practiceSupport ?? 'reduced';
  return (
    <fieldset className="ep-support-pick">
      <legend>How much help do you want?</legend>
      <div className="ep-seg wide">
        {(['full', 'reduced', 'none'] as const).map((l) => (
          <button
            key={l}
            type="button"
            aria-pressed={level === l}
            onClick={() =>
              store.update((st) => ({
                ...st,
                settings: { ...st.settings, practiceSupport: l },
              }))
            }
          >
            {l === 'full'
              ? 'Guided'
              : l === 'reduced'
                ? 'Some help'
                : 'From memory'}
          </button>
        ))}
      </div>
      <p className="ep-muted small">{SUPPORT_DETAIL[level]}</p>
    </fieldset>
  );
}
