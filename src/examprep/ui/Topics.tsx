import { onBackdrop } from '../../shared/backdrop';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Dumbbell,
  GraduationCap,
  Hand,
  PenLine,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { findItems, getTopic, topics } from '../bank';
import { topicEvidence, type TopicEvidence } from '../insights';
import type { ExamState, Store } from '../store';
import type { Item, TopicArea, TopicStyle } from '../types';
import { useLearning } from '../../learning/session';
import { lessonPath, libraryRoot } from '../../lessons/pages';
import { TopicArt } from './Art';

export function MasteryBadge({ e }: { e: TopicEvidence }) {
  if (!e.mastery)
    return <span className="ep-mastery none">Not enough evidence yet</span>;
  return (
    <span className={'ep-mastery ' + e.mastery.toLowerCase()}>
      <Sparkles size={14} aria-hidden="true" /> {e.mastery}
    </span>
  );
}

export function Topics({ store }: { store: Store }) {
  return (
    <>
      <div className="ep-page-head">
        <p className="ep-overline">Topic Practice</p>
        <h1>Choose a topic area</h1>
        <p>Practise a whole topic or focus on one part of it.</p>
      </div>
      <div className="ep-topic-grid">
        {topics.map((t) => {
          const e = topicEvidence(t, store.state);
          const pct = e.available
            ? Math.round((e.attempted / e.available) * 100)
            : 0;
          return (
            <article
              key={t.id}
              className="ep-topic"
              style={{ '--topic': t.colour } as React.CSSProperties}
            >
              <div className="ep-topic-top">
                <TopicArt name={t.icon} colour={t.colour} />
                <span className="ep-topic-code">{t.code}</span>
              </div>
              <h2>{t.title}</h2>
              <p>{t.summary}</p>
              <div className="ep-topic-stats">
                <span>{e.available} activities</span>
                <span>{e.attempted ? `${pct}% attempted` : 'Not started'}</span>
              </div>
              <div
                className="ep-bar"
                role="progressbar"
                aria-label={`${t.code} progress`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pct}
              >
                <span style={{ width: pct + '%' }} />
              </div>
              <MasteryBadge e={e} />
              <Link
                className="ep-btn primary block"
                to={`/examprep/topics/${t.id}`}
              >
                {e.attempted ? 'Continue' : 'Start practice'}{' '}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </article>
          );
        })}
      </div>
    </>
  );
}

const stages: {
  key: string;
  title: string;
  text: string;
  icon: typeof BookOpen;
  style?: TopicStyle | TopicStyle[];
}[] = [
  {
    key: 'learn',
    title: 'Read and Learn',
    text: 'Key facts in plain English',
    icon: BookOpen,
  },
  {
    key: 'knowledge',
    title: 'Knowledge Check',
    text: 'Quick recall questions',
    icon: CheckCircle2,
    style: 'knowledge',
  },
  {
    key: 'guided',
    title: 'Guided Practice',
    text: 'Tables, labels and sorting with hints',
    icon: Hand,
    style: 'guided',
  },
  {
    key: 'independent',
    title: 'Independent Challenge',
    text: 'Explain and justify on your own',
    icon: Dumbbell,
    style: ['independent', 'practical'],
  },
  {
    key: 'exam',
    title: 'Exam-style Questions',
    text: 'Scenario questions with real marks',
    icon: GraduationCap,
    style: 'exam',
  },
  {
    key: 'review',
    title: 'Review and Improve',
    text: 'Questions you dropped marks on',
    icon: RefreshCw,
  },
];

const reviewIds = (pool: Item[], s: ExamState) =>
  pool.filter((i) => {
    const list = s.attempts[i.id];
    const last = list?.[list.length - 1];
    return (
      (last && !last.pending && last.score < last.max) || s.flags.includes(i.id)
    );
  });

function stageStats(pool: Item[], s: ExamState) {
  const done = pool.filter((i) =>
    s.attempts[i.id]?.some((a) => !a.pending),
  ).length;
  let marks = 0,
    max = 0;
  for (const i of pool) {
    const a = s.attempts[i.id]?.find((x) => !x.pending);
    if (a) {
      marks += a.score;
      max += a.max;
    }
  }
  return { done, total: pool.length, acc: max ? marks / max : null };
}

export function TopicDetail({ store }: { store: Store }) {
  const { topicId = '' } = useParams();
  const topic = getTopic(topicId);
  const [focus, setFocus] = useState<string>('all');
  const [learn, setLearn] = useState(false);
  if (!topic)
    return (
      <p>
        Topic not found. <Link to="/examprep/topics">Back to topics</Link>
      </p>
    );
  const s = store.state;
  const e = topicEvidence(topic, s);
  const sub = focus === 'all' ? undefined : focus;
  const query = (extra: string) =>
    `/examprep/practice?topic=${topic.id}${sub ? '&sub=' + sub : ''}${extra}`;
  // Recommend the first stage that is unstarted or below 60% (after reading).
  const stat = (st: (typeof stages)[number]) =>
    st.key === 'review'
      ? {
          done: 0,
          total: reviewIds(findItems({ topic: topic.id, subtopic: sub }), s)
            .length,
          acc: null,
        }
      : stageStats(
          findItems({ topic: topic.id, subtopic: sub, style: st.style }),
          s,
        );
  const recommended =
    stages.find((st) => {
      if (!st.style) return false;
      const x = stat(st);
      return (
        x.total > 0 &&
        (x.done < x.total
          ? x.acc === null || x.acc < 0.6 || x.done === 0
          : x.acc !== null && x.acc < 0.6)
      );
    })?.key ?? (stat(stages[5]).total ? 'review' : 'exam');
  return (
    <div style={{ '--topic': topic.colour } as React.CSSProperties}>
      <Link className="ep-back" to="/examprep/topics">
        <ArrowLeft size={16} aria-hidden="true" /> All topics
      </Link>
      <header className="ep-topic-head">
        <TopicArt name={topic.icon} colour={topic.colour} size={88} />
        <div>
          <p className="ep-overline">
            {topic.code} · Topic Area {topic.code.slice(2)}
          </p>
          <h1>{topic.title}</h1>
          <div className="ep-topic-head-stats">
            <MasteryBadge e={e} />
            <span>
              {e.attempted} of {e.available} activities attempted
            </span>
            {e.accuracy !== null && (
              <span>
                {Math.round(e.accuracy * 100)}% of marks on first attempts
              </span>
            )}
          </div>
          <p className="ep-muted small">{e.why}</p>
        </div>
      </header>
      <section aria-labelledby="ep-focus-h">
        <h2 id="ep-focus-h" className="ep-h3">
          Focus
        </h2>
        <div
          className="ep-focus-chips"
          role="radiogroup"
          aria-label="Choose what to practise"
        >
          <button
            role="radio"
            aria-checked={focus === 'all'}
            className="ep-focus-chip"
            onClick={() => setFocus('all')}
          >
            Whole topic <small>{findItems({ topic: topic.id }).length}</small>
          </button>
          {topic.subtopics.map((st) => (
            <button
              key={st.id}
              role="radio"
              aria-checked={focus === st.id}
              className="ep-focus-chip"
              onClick={() => setFocus(st.id)}
            >
              <b>{st.code}</b> {st.title}{' '}
              <small>{findItems({ subtopic: st.id }).length}</small>
            </button>
          ))}
        </div>
      </section>
      <section aria-labelledby="ep-journey-h">
        <h2 id="ep-journey-h" className="ep-h3">
          Your learning journey{' '}
          <span className="ep-muted small">Start anywhere</span>
        </h2>
        <ol className="ep-journey">
          {stages.map((st, n) => {
            const x = stat(st);
            const Icon = st.icon;
            const isRec = st.key === recommended;
            const body = (
              <>
                <span className="ep-step-n" aria-hidden="true">
                  {n + 1}
                </span>
                <span className="ep-step-icon">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <strong>{st.title}</strong>
                <span className="ep-step-text">{st.text}</span>
                <span className="ep-step-meta">
                  {st.key === 'learn'
                    ? `${(sub ? topic.subtopics.filter((t) => t.id === sub) : topic.subtopics).length} key-fact cards`
                    : st.key === 'review'
                      ? x.total
                        ? `${x.total} to improve`
                        : 'Nothing to review yet'
                      : x.total
                        ? `${x.done} of ${x.total} done${x.acc !== null ? ` · ${Math.round(x.acc * 100)}%` : ''}`
                        : 'No questions here yet'}
                </span>
                {isRec && <span className="ep-rec">Recommended</span>}
              </>
            );
            if (st.key === 'learn')
              return (
                <li key={st.key}>
                  <button
                    className={'ep-step' + (isRec ? ' rec' : '')}
                    onClick={() => setLearn(true)}
                  >
                    {body}
                  </button>
                </li>
              );
            const disabled = !x.total;
            const to =
              st.key === 'review'
                ? query('&set=review')
                : query(
                    '&style=' +
                      (Array.isArray(st.style) ? st.style.join(',') : st.style),
                  );
            return (
              <li key={st.key}>
                {disabled ? (
                  <span className="ep-step disabled" aria-disabled="true">
                    {body}
                  </span>
                ) : (
                  <Link className={'ep-step' + (isRec ? ' rec' : '')} to={to}>
                    {body}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
        <Link className="ep-btn primary" to={query('')}>
          <PenLine size={16} aria-hidden="true" /> Practise everything in{' '}
          {sub ? 'this focus' : topic.code}
        </Link>
      </section>
      {learn && (
        <LearnSheet topic={topic} only={sub} onClose={() => setLearn(false)} />
      )}
    </div>
  );
}

function LearnSheet({
  topic,
  only,
  onClose,
}: {
  topic: TopicArea;
  only?: string;
  onClose: () => void;
}) {
  const { user } = useLearning();
  const list = only
    ? topic.subtopics.filter((s) => s.id === only)
    : topic.subtopics;
  return (
    <div
      className="ep-sheet-backdrop"
      onClick={(e) => onBackdrop(e) && onClose()}
    >
      <div
        className="ep-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ep-learn-h"
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <header>
          <div>
            <p className="ep-overline">{topic.code} · Read and Learn</p>
            <h2 id="ep-learn-h">{topic.title}</h2>
          </div>
          <button
            className="ep-icon big"
            onClick={onClose}
            aria-label="Close"
            autoFocus
          >
            <X size={20} />
          </button>
        </header>
        <div className="ep-learn-cards">
          {list.map((st) => (
            <section key={st.id} className="ep-learn-card">
              <h3>
                <span>{st.code}</span> {st.title}
              </h3>
              <ul>
                {st.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
              <Link
                className="ep-btn small primary"
                to={lessonPath({ unit: topic.qualification, spec: st.code, group: st.code === '1.1' ? st.title : undefined }, libraryRoot(user))}
                onClick={onClose}
              >
                <BookOpen size={14} aria-hidden="true" /> Read the full lesson
              </Link>{' '}
              <Link
                className="ep-btn small"
                to={`/examprep/practice?topic=${topic.id}&sub=${st.id}&style=knowledge,guided`}
                onClick={onClose}
              >
                Check my knowledge <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
