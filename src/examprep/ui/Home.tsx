import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Compass,
  Lock,
  MessageSquareQuote,
  PenSquare,
  Shapes,
  Target,
  Timer,
} from 'lucide-react';
import { qualifications, topics, findItems, papers } from '../bank';
import {
  nextActivity,
  recommendations,
  topicEvidence,
  totals,
} from '../insights';
import type { Store } from '../store';
import { TopicArt } from './Art';

export function Qualifications({ store }: { store: Store }) {
  const navigate = useNavigate();
  return (
    <section className="ep-quals">
      <div className="ep-hero small">
        <p className="ep-overline">Welcome to ExamPrep</p>
        <h1>What are you revising for?</h1>
        <p>Pick your qualification. You can change it at any time.</p>
      </div>
      <div className="ep-qual-grid">
        {qualifications.map((q) => (
          <button
            key={q.id}
            className={
              'ep-qual' + (store.state.qualification === q.id ? ' current' : '')
            }
            disabled={!q.available}
            onClick={() => {
              store.update((s) => ({ ...s, qualification: q.id }));
              navigate('/examprep');
            }}
          >
            <span className="ep-qual-code">{q.code}</span>
            <strong>{q.title}</strong>
            <span>
              {q.unit} · {q.unitTitle}
            </span>
            {q.available ? (
              <span className="ep-qual-go">
                {q.note} <ArrowRight size={16} aria-hidden="true" />
              </span>
            ) : (
              <span className="ep-qual-soon">
                <Lock size={14} aria-hidden="true" /> Coming later
              </span>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}

const cards = [
  {
    to: '/examprep/topics',
    icon: Shapes,
    title: 'Topic Practice',
    text: 'Learn, check and practise each topic area at your own pace.',
    tone: 'indigo',
  },
  {
    to: '/examprep/mocks',
    icon: PenSquare,
    title: 'Mock Examinations',
    text: 'Full 70-mark papers with an optional timer.',
    tone: 'rose',
  },
  {
    to: '/examprep/practical',
    icon: Compass,
    title: 'Practical Questions',
    text: 'Design tasks with the DesignCraft editor built in.',
    tone: 'purple',
  },
  {
    to: '/examprep/technique',
    icon: MessageSquareQuote,
    title: 'Exam Technique',
    text: 'Command words, developed answers and 9-mark responses.',
    tone: 'amber',
  },
  {
    to: '/examprep/revision',
    icon: Target,
    title: 'Targeted Revision',
    text: 'Practice chosen from the mistakes you have made.',
    tone: 'green',
  },
  {
    to: '/examprep/progress',
    icon: BarChart3,
    title: 'My Progress',
    text: 'Marks, coverage and mastery for every topic.',
    tone: 'cyan',
  },
] as const;

export function Home({ store }: { store: Store }) {
  const s = store.state;
  const t = totals(s);
  const next = nextActivity(s, topics);
  const recs = recommendations(s);
  const isNew = t.attempted === 0;
  const nextLink =
    next.kind === 'topic'
      ? `/examprep/topics/${next.topic.id}`
      : next.kind === 'revision'
        ? '/examprep/revision'
        : '/examprep/mocks';
  return (
    <>
      <section className="ep-hero">
        <div className="ep-hero-text">
          <p className="ep-overline">J836 · R050 IT in the digital world</p>
          <h1>{isNew ? 'Ready to start revising?' : 'Welcome back'}</h1>
          <p>
            {isNew
              ? 'Practise one topic, try exam-style questions, and see exactly how marks are earned.'
              : `You have answered ${t.attempted} questions and earned ${t.marks} of ${t.max} marks.`}
          </p>
        </div>
        <Link className="ep-next" to={nextLink}>
          <span className="ep-overline">
            {isNew ? 'Suggested start' : 'Recommended next'}
          </span>
          <strong>{next.label}</strong>
          <span>{next.detail}</span>
          <span className="ep-next-go">
            Go <ArrowRight size={16} aria-hidden="true" />
          </span>
        </Link>
      </section>
      <section className="ep-cards" aria-label="ExamPrep areas">
        {cards.map(({ to, icon: Icon, title, text, tone }) => (
          <Link key={to} to={to} className={'ep-card ' + tone}>
            <span className="ep-card-icon">
              <Icon size={24} aria-hidden="true" />
            </span>
            <strong>{title}</strong>
            <span>{text}</span>
            {to === '/examprep/revision' && recs.length > 0 && (
              <span className="ep-card-note">
                {recs.length} {recs.length === 1 ? 'area' : 'areas'} to revisit
              </span>
            )}
            {to === '/examprep/mocks' && (
              <span className="ep-card-note">
                <Timer size={14} aria-hidden="true" /> {papers.length} papers ·
                90 minutes
              </span>
            )}
          </Link>
        ))}
      </section>
      <section aria-labelledby="ep-topics-h">
        <div className="ep-section-head">
          <h2 id="ep-topics-h">Topic areas</h2>
          <Link to="/examprep/topics">
            All topics <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="ep-mini-topics">
          {topics.map((tp) => {
            const e = topicEvidence(tp, s);
            const pct = e.available
              ? Math.round((e.attempted / e.available) * 100)
              : 0;
            return (
              <Link
                key={tp.id}
                to={`/examprep/topics/${tp.id}`}
                className="ep-mini-topic"
                style={{ '--topic': tp.colour } as React.CSSProperties}
              >
                <TopicArt name={tp.icon} colour={tp.colour} size={44} />
                <span>
                  <small>{tp.code}</small>
                  <strong>{tp.title}</strong>
                </span>
                <span
                  className="ep-mini-bar"
                  role="img"
                  aria-label={`${e.attempted} of ${e.available} activities attempted`}
                >
                  <span style={{ width: pct + '%' }} />
                </span>
              </Link>
            );
          })}
        </div>
      </section>
      <p className="ep-footnote">
        {findItems({ qualification: 'j836-r050' }).length} questions written for
        R050 by your teacher and ITCraft Lab. Unofficial practice: not produced
        or endorsed by OCR.
      </p>
    </>
  );
}
