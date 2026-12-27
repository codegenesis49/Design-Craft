// Learn Python: a list of short lessons on the left, one lesson on the right.
// Every example is a "Try it yourself" editor that runs in the browser, and
// each lesson ends with one small task. Getting it right ticks the lesson off.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Circle, Eye, Lightbulb, List, RotateCcw, XCircle } from 'lucide-react';
import '@fontsource/lexend/400.css';
import '@fontsource/lexend/600.css';
import { LabShell } from '../shell';
import { useArtefact, useProgress, type Progress } from '../core/store';
import { ReadAloud } from '../../examprep/ui/Reading';
import { CodeEditor } from './CodeEditor';
import { InteractiveConsole, RunButtons, StepPanel, useRunner } from './PythonIDE';
import { runPython, type PyResult } from './runtime';
import { challenge } from './challenges';
import { CHAPTERS, LESSONS, lessonById, progressId, taskConfig, taskProblem, type Lesson, type Part, type Task } from './lessons';
import { ACCENT, CODE_NAV } from './nav';
import './codecraft.css';

/** Text with `code` in backticks. */
export function Rich({ children }: { children: string }) {
  return <>{children.split('`').map((s, i): ReactNode => (i % 2 ? <code key={i}>{s}</code> : s))}</>;
}

export const lessonsDone = (p: Progress) => LESSONS.filter((l) => p[progressId(l)]?.passed).length;
export const nextLesson = (p: Progress) => LESSONS.find((l) => !p[progressId(l)]?.passed) ?? LESSONS[0];

function TryIt({ start }: { start: string }) {
  const [code, setCode] = useState(start);
  const { run, stepper, runLine, errorLine, go } = useRunner(code);
  return (
    <div className="cx-try" role="group" aria-label="Try it yourself">
      <div className="cx-bar">
        <strong>Try it yourself</strong>
        {code !== start && (
          <button type="button" className="cx-btn ghost" onClick={() => { setCode(start); run.clear(); }}>
            <RotateCcw size={16} /> Undo changes
          </button>
        )}
        <RunButtons code={code} run={run} stepper={stepper} />
      </div>
      <CodeEditor value={code} onChange={setCode} label="Example code. You can change it." runLine={runLine} errorLine={errorLine} complete={false} onRun={go} />
      {(run.result || run.busy) && <InteractiveConsole run={run} label="Output" />}
      <StepPanel stepper={stepper} code={code} />
    </div>
  );
}

function PartView({ part }: { part: Part }) {
  return (
    <section>
      {part.heading && <h2>{part.heading}</h2>}
      {part.text.map((t) => (
        <p key={t}>
          <Rich>{t}</Rich>
        </p>
      ))}
      {part.table && (
        <div className="cx-table-wrap">
          <table className="cx-table">
            <thead>
              <tr>
                {part.table.head.map((h) => (
                  <th key={h} scope="col">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {part.table.rows.map((r) => (
                <tr key={r[0]}>
                  {r.map((c, i) => (
                    <td key={i}>
                      <Rich>{c}</Rich>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {part.code && <TryIt start={part.code.trimEnd()} />}
      {part.note && (
        <p className="cx-tip">
          <Lightbulb size={18} aria-hidden="true" />
          <span>
            <Rich>{part.note}</Rich>
          </span>
        </p>
      )}
    </section>
  );
}

type Outcome = { code: string; problem: string | null };

/** A small checked task: editor, Check, a hint, and an answer after two tries. Shared with the code puzzles. */
export function TaskEditor({
  id,
  task,
  label,
  success,
  onResult,
  children,
}: {
  id: string;
  task: Pick<Task, 'starter' | 'answer' | 'hint' | 'tests' | 'features'>;
  label: string;
  success: string;
  onResult: (ok: boolean) => void;
  /** Where to go next, shown when it is right. */
  children?: ReactNode;
}) {
  const [code, setCode] = useArtefact<string>(id, () => task.starter);
  const { run, stepper, runLine, errorLine, go } = useRunner(code);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Outcome | null>(null);
  const [hint, setHint] = useState(false);
  const [answer, setAnswer] = useState(false);
  const [tries, setTries] = useState(0);
  const check = async () => {
    setBusy(true);
    const runs: PyResult[] = [];
    for (const t of task.tests) runs.push(await runPython(code, taskConfig(t)));
    const problem = taskProblem(task, runs, code);
    setOut({ code, problem });
    if (problem) setTries((n) => n + 1);
    onResult(!problem);
    setBusy(false);
  };
  const shown = out?.code === code ? out : null;
  return (
    <>
      <div className="cx-try" role="group" aria-label={label}>
        <div className="cx-bar">
          <strong>Your code</strong>
          {code !== task.starter && (
            <button type="button" className="cx-btn ghost" onClick={() => { setCode(task.starter); run.clear(); }}>
              <RotateCcw size={16} /> Start again
            </button>
          )}
          <RunButtons code={code} run={run} stepper={stepper} />
        </div>
        <CodeEditor value={code} onChange={setCode} label="Your code" runLine={runLine} errorLine={errorLine} complete={false} onRun={go} />
        {(run.result || run.busy) && <InteractiveConsole run={run} label="Output" />}
        <StepPanel stepper={stepper} code={code} />
      </div>
      <div className="cx-turn-actions">
        <button type="button" className="cx-btn" onClick={() => void check()} disabled={busy}>
          {busy ? 'Checking…' : 'Check my answer'}
        </button>
        {!hint && (
          <button type="button" className="cx-btn ghost" onClick={() => setHint(true)}>
            <Lightbulb size={16} /> Hint
          </button>
        )}
        {tries >= 2 && !answer && (
          <button type="button" className="cx-btn ghost" onClick={() => setAnswer(true)}>
            <Eye size={16} /> Show an answer
          </button>
        )}
      </div>
      {hint && (
        <p className="cx-tip">
          <Lightbulb size={18} aria-hidden="true" /> <span>{task.hint}</span>
        </p>
      )}
      <Verdict problem={shown ? shown.problem : undefined} success={success}>
        {children}
      </Verdict>
      {answer && (
        <div className="cx-answer">
          <b>One way to do it</b>
          <pre>{task.answer.trimEnd()}</pre>
        </div>
      )}
    </>
  );
}

/** “Not yet” with the reason, or “Correct” with what to do next. Nothing while problem is undefined. */
export function Verdict({ problem, success, children }: { problem: string | null | undefined; success: string; children?: ReactNode }) {
  return (
    <div role="status">
      {problem && (
        <p className="cx-not-yet">
          <XCircle size={20} aria-hidden="true" /> <span><b>Not yet.</b> {problem}</span>
        </p>
      )}
      {problem === null && (
        <div className="cx-correct">
          <p>
            <CheckCircle2 size={22} aria-hidden="true" /> <b>{success}</b>
          </p>
          {children}
        </div>
      )}
    </div>
  );
}

function YourTurn({ lesson, passed, onResult }: { lesson: Lesson; passed: boolean; onResult: (ok: boolean) => void }) {
  const next = LESSONS[LESSONS.indexOf(lesson) + 1];
  const extra = lesson.challenge ? challenge(lesson.challenge)?.challenge : undefined;
  return (
    <section className="cx-turn" aria-labelledby="your-turn">
      <h2 id="your-turn">
        Your turn {passed && <CheckCircle2 size={20} className="ok" aria-label="Done" />}
      </h2>
      <p>
        <Rich>{lesson.task.text}</Rich>
      </p>
      <TaskEditor id={progressId(lesson)} task={lesson.task} label="Your turn" success="Correct! Lesson complete." onResult={onResult}>
        {next && (
          <Link className="cx-btn" to={`/codecraft/learn/${next.slug}`}>
            Next: {next.title} <ArrowRight size={16} />
          </Link>
        )}
        {extra && (
          <Link className="cx-btn ghost" to={`/codecraft/challenge/${extra.slug}`}>
            Try the challenge: {extra.title}
          </Link>
        )}
      </TaskEditor>
    </section>
  );
}

function PrevNext({ i }: { i: number }) {
  const prev = LESSONS[i - 1];
  const next = LESSONS[i + 1];
  return (
    <nav className="cx-prevnext" aria-label="Previous and next lesson">
      {prev ? (
        <Link className="cx-btn ghost" to={`/codecraft/learn/${prev.slug}`}>
          <ArrowLeft size={16} /> Previous
        </Link>
      ) : (
        <span />
      )}
      {next ? (
        <Link className="cx-btn ghost" to={`/codecraft/learn/${next.slug}`}>
          Next <ArrowRight size={16} />
        </Link>
      ) : (
        <Link className="cx-btn ghost" to="/codecraft/challenges">
          Challenges <ArrowRight size={16} />
        </Link>
      )}
    </nav>
  );
}

export function LearnIndex() {
  const { progress } = useProgress();
  return <Navigate replace to={`/codecraft/learn/${nextLesson(progress).slug}`} />;
}

export function LessonPage() {
  const { slug = '' } = useParams();
  const lesson = lessonById(slug);
  const { progress, record } = useProgress();
  const [menu, setMenu] = useState(false);
  const top = useRef<HTMLHeadingElement>(null);
  const shown = useRef(slug);
  const here = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    setMenu(false);
    // Keep the current lesson in view in the list without moving the page.
    const list = here.current?.closest('nav');
    if (list && here.current) list.scrollTop = here.current.offsetTop - list.clientHeight / 2;
    if (shown.current === slug) return;
    shown.current = slug;
    window.scrollTo(0, 0);
    top.current?.focus({ preventScroll: true });
  }, [slug]);
  if (!lesson)
    return (
      <LabShell title="CodeCraft" subtitle="Learn Python" accent={ACCENT} back="/codecraft" nav={CODE_NAV}>
        <p className="lx-pad">
          Lesson not found. <Link to="/codecraft/learn">Go to the lessons</Link>
        </p>
      </LabShell>
    );
  const i = LESSONS.indexOf(lesson);
  const done = lessonsDone(progress);
  const speech = [lesson.goal, ...lesson.parts.flatMap((p) => [p.heading ? `${p.heading}.` : '', ...p.text])].join(' ').replace(/`/g, '');
  return (
    <LabShell title="CodeCraft" subtitle="Learn Python" accent={ACCENT} back="/codecraft" nav={CODE_NAV}>
      <div className="cx-learn">
        <aside className={menu ? 'open' : ''}>
          <button type="button" className="cx-btn ghost cx-menu-button" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <List size={16} /> {menu ? 'Hide lessons' : 'All lessons'}
          </button>
          <nav aria-label="Lessons">
            <p className="cx-count">
              {done} of {LESSONS.length} done
              <progress value={done} max={LESSONS.length} aria-label="Lessons done" />
            </p>
            {CHAPTERS.map((c) => (
              <div key={c.title}>
                <h2>{c.title}</h2>
                <ul>
                  {c.lessons.map((l) => (
                    <li key={l.slug}>
                      <Link to={`/codecraft/learn/${l.slug}`} aria-current={l === lesson ? 'page' : undefined} ref={l === lesson ? here : undefined}>
                        {progress[progressId(l)]?.passed ? <CheckCircle2 size={16} className="ok" aria-label="Done" /> : <Circle size={16} aria-hidden="true" />}
                        {l.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </aside>
        <article key={slug}>
          <header>
            <h1 ref={top} tabIndex={-1}>{lesson.title}</h1>
            <ReadAloud text={speech} />
            <p className="cx-goal">{lesson.goal}</p>
          </header>
          {lesson.parts.map((p, n) => (
            <PartView key={n} part={p} />
          ))}
          <YourTurn
            lesson={lesson}
            passed={!!progress[progressId(lesson)]?.passed}
            onResult={(ok) => record(progressId(lesson), { score: ok ? 1 : 0, max: 1, criteria: [], method: 'deterministic' })}
          />
          <PrevNext i={i} />
        </article>
      </div>
    </LabShell>
  );
}
