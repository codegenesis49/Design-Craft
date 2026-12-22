import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Layers,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import { techniques, extendedGuide } from '../bank/technique';
import { findItems, getItem } from '../bank';
import { useQuestions } from '../content/load';
import { ModelAnswer } from './Feedback';

const depth: Record<string, number> = {
  identify: 1,
  state: 1,
  describe: 2,
  explain: 3,
  compare: 3,
  justify: 3,
  discuss: 4,
  evaluate: 4,
};

export function TechniqueHome() {
  return (
    <>
      <div className="ep-page-head">
        <p className="ep-overline">Exam Technique</p>
        <h1>What is the question asking?</h1>
        <p>
          The command word tells you how much to write. Choose one to see weak
          and strong answers side by side.
        </p>
      </div>
      <div className="ep-cw-grid">
        {techniques.map((t) => (
          <Link
            key={t.word}
            to={`/examprep/technique/${t.word}`}
            className="ep-cw"
          >
            <span
              className="ep-cw-depth"
              aria-label={`Depth ${depth[t.word]} of 4`}
            >
              {[1, 2, 3, 4].map((n) => (
                <span key={n} className={n <= depth[t.word] ? 'on' : ''} />
              ))}
            </span>
            <strong>{t.title}</strong>
            <span>{t.meaning}</span>
            <small>{t.marks}</small>
          </Link>
        ))}
        <Link to="/examprep/technique/extended" className="ep-cw wide">
          <Layers size={22} aria-hidden="true" />
          <strong>Writing a 9-mark answer</strong>
          <span>
            Build a balanced argument and a supported conclusion, step by step.
          </span>
        </Link>
      </div>
    </>
  );
}

export function TechniqueWord() {
  const { word = '' } = useParams();
  const t = techniques.find((x) => x.word === word);
  const [pick, setPick] = useState<number | null>(null);
  if (!t)
    return (
      <p>
        Not found. <Link to="/examprep/technique">Back</Link>
      </p>
    );
  const practise = findItems({ command: t.word }).filter(
    (i) => i.qualification === 'j836-r050',
  );
  return (
    <article className="ep-technique">
      <Link className="ep-back" to="/examprep/technique">
        <ArrowLeft size={16} aria-hidden="true" /> All command words
      </Link>
      <header className="ep-page-head">
        <p className="ep-overline">Command word</p>
        <h1>{t.title}</h1>
        <p className="ep-lead">{t.meaning}</p>
      </header>
      <div className="ep-tech-facts">
        <div>
          <span className="ep-overline">What it needs</span>
          <p>{t.requires}</p>
        </div>
        <div>
          <span className="ep-overline">Marks</span>
          <p>{t.marks}</p>
        </div>
      </div>
      <section className="ep-compare-q">
        <span className="ep-overline">Example question</span>
        <p className="ep-q-prompt">{t.question}</p>
      </section>
      <div className="ep-compare">
        <section className="ep-answer-card weak">
          <h2>
            <ThumbsDown size={18} aria-hidden="true" /> Weak response{' '}
            <span>{t.weak.mark}</span>
          </h2>
          <p className="ep-model">{t.weak.text}</p>
          <p className="ep-muted">{t.weak.why}</p>
        </section>
        <section className="ep-answer-card strong">
          <h2>
            <ThumbsUp size={18} aria-hidden="true" /> Developed response{' '}
            <span>{t.model.mark}</span>
          </h2>
          <ModelAnswer model={t.model.text} />
        </section>
      </div>
      <section className="ep-panel warn">
        <h2 className="ep-h4">Common mistakes</h2>
        <ul>
          {t.mistakes.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      </section>
      <section className="ep-try" aria-labelledby="ep-try-h">
        <h2 id="ep-try-h">Try it</h2>
        <p>{t.practice.prompt}</p>
        <div
          className="ep-choices"
          role="radiogroup"
          aria-label="Practice options"
        >
          {t.practice.options.map((o, i) => {
            const st =
              pick === null
                ? ''
                : i === t.practice.answer
                  ? 'good'
                  : i === pick
                    ? 'bad'
                    : '';
            return (
              <button
                key={o}
                role="radio"
                aria-checked={pick === i}
                className={'ep-choice ' + (pick === i ? 'on ' : '') + st}
                onClick={() => setPick(i)}
              >
                <span className="ep-letter" aria-hidden="true">
                  {'ABC'[i]}
                </span>
                <span className="ep-choice-text">{o}</span>
                {st === 'good' && <Check size={18} aria-label="best answer" />}
                {st === 'bad' && <X size={18} aria-label="not the best" />}
              </button>
            );
          })}
        </div>
        {pick !== null && (
          <p
            className={
              'ep-try-result ' + (pick === t.practice.answer ? 'good' : 'bad')
            }
            role="status"
          >
            {pick === t.practice.answer ? 'Yes. ' : 'Not quite. '}
            {t.practice.why}
          </p>
        )}
      </section>
      {practise.length > 0 && (
        <Link
          className="ep-btn primary"
          to={`/examprep/practice?ids=${practise
            .slice(0, 8)
            .map((i) => i.id)
            .join(',')}`}
        >
          Practise {practise.length > 8 ? 8 : practise.length} “
          {t.title.toLowerCase()}” questions{' '}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      )}
    </article>
  );
}

/** The full-mark answer is a real question's model answer, so it loads like one. */
function Level3Extract() {
  const { state } = useQuestions(['gep1-16']);
  const model = getItem('gep1-16')?.model;
  if (model) return <ModelAnswer model={model} />;
  return state === 'loading' ? (
    <p role="status">Loading…</p>
  ) : (
    <p>Sign in to read a full-mark answer to this question.</p>
  );
}

export function Extended() {
  const nine = findItems({ kind: 'written' }).filter((i) => i.marks >= 9);
  return (
    <article className="ep-technique">
      <Link className="ep-back" to="/examprep/technique">
        <ArrowLeft size={16} aria-hidden="true" /> All command words
      </Link>
      <header className="ep-page-head">
        <p className="ep-overline">Extended response</p>
        <h1>Writing a 9-mark answer</h1>
        <p className="ep-lead">
          Examiners read the whole answer and decide a level. Breadth, depth,
          use of the scenario and a supported conclusion move you up.
        </p>
      </header>
      <ol className="ep-steps">
        {extendedGuide.steps.map((s, i) => (
          <li key={s.title}>
            <span className="ep-step-n">{i + 1}</span>
            <div>
              <strong>{s.title}</strong>
              <p>{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <section className="ep-panel">
        <h2 className="ep-h4">Developing one point</h2>
        <div className="ep-chain">
          <span>
            <b>Point</b> Online questionnaires can reach every student at once
          </span>
          <span>
            <b>Develop</b> so StudentWell gets hundreds of responses in a day
          </span>
          <span>
            <b>Apply</b> which helps it spot which year group is most stressed
          </span>
          <span>
            <b>Balance</b> However, a student who is upset gets no immediate
            support
          </span>
        </div>
        <p className="ep-muted small">
          Useful connectives: {extendedGuide.connectives.join(' · ')}
        </p>
      </section>
      <section className="ep-compare">
        <div className="ep-answer-card weak">
          <h2>
            <ThumbsDown size={18} aria-hidden="true" /> Level 1{' '}
            <span>2 / 9</span>
          </h2>
          <p className="ep-model">
            Questionnaires are good because they are quick and cheap. But people
            might lie. I think they should use them.
          </p>
          <p className="ep-muted">
            Generic, one-sided points, no scenario, no reason for the
            conclusion.
          </p>
        </div>
        <div className="ep-answer-card strong">
          <h2>
            <ThumbsUp size={18} aria-hidden="true" /> Level 3 extract{' '}
            <span>9 / 9</span>
          </h2>
          <Level3Extract />
        </div>
      </section>
      <div className="ep-row">
        {nine.map((i) => (
          <Link
            key={i.id}
            className="ep-btn"
            to={`/examprep/practice?ids=${i.id}`}
          >
            Practise: {i.context ? i.context.replace(/-/g, ' ') : i.id}{' '}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        ))}
      </div>
    </article>
  );
}
