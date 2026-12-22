import { Link } from 'react-router-dom';
import {
  Circle,
  CircleCheck,
  FileText,
  FlaskConical,
  Hammer,
  X,
} from 'lucide-react';
import { stages, type Brief, type Work } from '../model';
import { projectGuide } from './projectGuides';

// The task card for guided projects. It uses the same layout as SkillGuide so
// projects and challenges look and work alike, and stays open beside every tool.
export function ProjectGuide({
  p,
  work,
  step,
  title,
  to,
  busy,
  feedback,
  onCheck,
  onHide,
}: {
  p: Brief;
  work: Work;
  step: number;
  title: (step: number) => string;
  to: (step: number) => string;
  busy: boolean;
  feedback: string;
  onCheck: () => void;
  onHide: () => void;
}) {
  const guide = projectGuide(p, work, step);
  const done = work.done.includes(step);
  const last = step === stages.length - 1;
  return (
    <aside className="skill-guide" aria-label="Project instructions">
      <header>
        <div>
          <small>
            Stage {step + 1} of {stages.length} · {work.level}
          </small>
          <h2>{title(step)}</h2>
        </div>
        <button
          className="icon-btn"
          aria-label="Hide instructions"
          onClick={onHide}
        >
          <X size={16} />
        </button>
      </header>
      <nav aria-label="Project stages">
        <ol className="project-stages">
          {stages.map((_, i) => (
            <li key={i}>
              <Link
                to={to(i)}
                title={title(i)}
                aria-label={`Stage ${i + 1}: ${title(i)}${
                  work.done.includes(i) ? ', complete' : ''
                }`}
                aria-current={step === i ? 'step' : undefined}
                data-done={work.done.includes(i)}
              >
                {work.done.includes(i) ? '✓' : i + 1}
              </Link>
            </li>
          ))}
        </ol>
      </nav>
      <p className="skill-goal">
        <strong>Your task:</strong> {guide.goal}
      </p>
      <p className="skill-why">{guide.why}</p>
      {step > 0 && (
        <details className="project-brief">
          <summary>
            <FileText size={15} aria-hidden="true" /> Client brief
          </summary>
          <p>{p.brief}</p>
          <Link to={to(0)}>Open the full brief</Link>
        </details>
      )}

      <section>
        <h3>
          <Hammer size={16} aria-hidden="true" /> What to do
        </h3>
        <ol>
          {guide.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        {guide.items && (
          <>
            <h4>{guide.items.title}</h4>
            <ul className="project-items">
              {guide.items.list.map(({ label, detail, ok = done || undefined }) => (
                <li key={label} data-ok={ok}>
                  {ok ? (
                    <CircleCheck size={16} aria-label="Done" />
                  ) : (
                    <Circle
                      size={16}
                      aria-label={ok === false ? 'To do' : undefined}
                      aria-hidden={ok === undefined || undefined}
                    />
                  )}
                  <span>
                    <strong>{label}</strong>
                    {detail && <small>{detail}</small>}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {!!guide.tests?.length && (
        <section>
          <h3>
            <FlaskConical size={16} aria-hidden="true" /> Try it
          </h3>
          <p>
            Open the Preview tab at the top of the studio, type this data and
            press Submit.
          </p>
          <table className="skill-tests">
            <thead>
              <tr>
                <th>Field</th>
                <th>Test data</th>
                <th>Expected result</th>
              </tr>
            </thead>
            <tbody>
              {guide.tests.map((t) => (
                <tr key={t.field + t.data}>
                  <td>{t.field}</td>
                  <td>
                    <code>{t.data}</code>
                  </td>
                  <td>{t.expected}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <footer className="project-check">
        <p role="status" className={done ? 'skill-pass' : undefined}>
          {done && <CircleCheck size={15} aria-hidden="true" />}{' '}
          {feedback || (done ? 'Stage complete.' : '')}
        </p>
        <button className="skill-primary" disabled={busy} onClick={onCheck}>
          {step === 0
            ? 'Start building'
            : last
              ? 'Submit project'
              : 'Check requirements'}
        </button>
        {step > 0 && !last && (
          <Link
            className={done ? 'skill-next' : 'project-skip'}
            to={to(step + 1)}
          >
            Next stage
          </Link>
        )}
      </footer>
    </aside>
  );
}
