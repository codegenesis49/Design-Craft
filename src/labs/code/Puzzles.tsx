// Code puzzles: predict, put in order, fix and trace.
import { useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowDown, ArrowRight, ArrowUp, CheckCircle2, Eye, GripVertical, ListOrdered, MessageCircleQuestion, Table2, Wrench } from 'lucide-react';
import { LabShell } from '../shell';
import { useProgress, type Progress } from '../core/store';
import { CodeEditor } from './CodeEditor';
import { InteractiveConsole, RunButtons, StepPanel, useRunner } from './PythonIDE';
import { runPython, type PyResult } from './runtime';
import { taskConfig, taskProblem } from './lessons';
import { TaskEditor, Verdict } from './Learn';
import { KINDS, markTrace, puzzle, puzzleProgressId, PUZZLES, type Order, type Predict, type Puzzle, type Trace } from './puzzles';
import { ACCENT, CODE_NAV } from './nav';
import './codecraft.css';

const ICONS = { predict: MessageCircleQuestion, order: ListOrdered, fix: Wrench, trace: Table2 };
export const puzzlesDone = (p: Progress) => PUZZLES.filter((x) => p[puzzleProgressId(x)]?.passed).length;

export function PuzzleList() {
  const { progress } = useProgress();
  return (
    <LabShell title="CodeCraft" subtitle="Code puzzles" accent={ACCENT} back="/codecraft" nav={CODE_NAV}>
      <div className="cx-page">
        <h1>Code puzzles</h1>
        <p className="cx-lead">Short puzzles that help you to read code before you write your own.</p>
        {KINDS.map((k) => {
          const Icon = ICONS[k.id];
          const items = PUZZLES.filter((p) => p.kind === k.id);
          return (
            <section key={k.id}>
              <h2 className="cx-kind">
                <Icon size={20} aria-hidden="true" /> {k.title}
                <small>
                  {items.filter((p) => progress[puzzleProgressId(p)]?.passed).length} of {items.length} done
                </small>
              </h2>
              <p className="cx-lead small">{k.text}</p>
              <ul className="cx-cards">
                {items.map((p) => {
                  const done = progress[puzzleProgressId(p)]?.passed;
                  return (
                    <li key={p.slug}>
                      <Link to={`/codecraft/puzzle/${p.slug}`} className={done ? 'done' : ''}>
                        <b>{p.title}</b>
                        <small>{p.topic}</small>
                        {done && <CheckCircle2 size={20} aria-label="Done" />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </LabShell>
  );
}

/** Code that can be run and stepped through but not changed. */
function ReadCode({ code, runnable }: { code: string; runnable: boolean }) {
  const { run, stepper, runLine, errorLine } = useRunner(code);
  return (
    <div className="cx-try" role="group" aria-label="The program">
      <div className="cx-bar">
        <strong>The program</strong>
        {runnable && <RunButtons code={code} run={run} stepper={stepper} />}
      </div>
      <CodeEditor value={code.trimEnd()} onChange={() => {}} label="The program" readOnly runLine={runLine} errorLine={errorLine} complete={false} />
      {(run.result || run.busy) && <InteractiveConsole run={run} label="Output" />}
      <StepPanel stepper={stepper} code={code} />
    </div>
  );
}

type KindProps<P> = { p: P; onResult: (ok: boolean) => void; next: ReactNode };

function PredictView({ p, onResult, next }: KindProps<Predict>) {
  const [tried, setTried] = useState<number[]>([]);
  const last = tried[tried.length - 1];
  const right = last === p.answer;
  return (
    <>
      <ReadCode code={p.code} runnable={right} />
      <div className="cx-choices" role="group" aria-label="What will it print?">
        {p.options.map((o, i) => (
          <button
            key={o.text}
            type="button"
            className={tried.includes(i) ? (i === p.answer ? 'right' : 'wrong') : ''}
            aria-pressed={last === i}
            disabled={right || tried.includes(i)}
            onClick={() => {
              setTried([...tried, i]);
              onResult(i === p.answer);
            }}
          >
            <pre>{o.text}</pre>
          </button>
        ))}
      </div>
      <Verdict problem={last === undefined ? undefined : right ? null : p.options[last].why} success="Correct!">
        <p className="cx-why">{p.options[p.answer].why} Press Run to see it happen.</p>
        {next}
      </Verdict>
    </>
  );
}

function OrderView({ p, onResult, next }: KindProps<Order>) {
  const [order, setOrder] = useState(p.start);
  const [drag, setDrag] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null | undefined>();
  const [said, setSaid] = useState('');
  const list = useRef<HTMLOListElement>(null);
  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length || from === to) return;
    const o = [...order];
    o.splice(to, 0, ...o.splice(from, 1));
    setOrder(o);
    setProblem(undefined);
    setSaid(`Moved to line ${to + 1}`);
  };
  const check = async () => {
    setBusy(true);
    const code = order.map((i) => p.lines[i]).join('\n');
    const runs: PyResult[] = [];
    for (const t of p.tests) runs.push(await runPython(code, taskConfig(t)));
    const error = runs.find((r) => r.error)?.error;
    const found = error
      ? error.type === 'NameError'
        ? `Line ${error.line} uses a variable before it has a value.`
        : error.type === 'Timeout'
          ? 'The loop never ends.'
          : `Python gets stuck at line ${error.line}. Look at the lines around it.`
      : taskProblem(p, runs);
    setProblem(found);
    onResult(!found);
    setBusy(false);
  };
  return (
    <>
      <ol className="cx-order" ref={list} aria-label="Lines of code">
        {order.map((line, i) => (
          <li
            key={line}
            draggable
            className={drag === i ? 'dragging' : ''}
            onDragStart={(e) => {
              setDrag(i);
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', String(i));
            }}
            onDragEnter={() => {
              if (drag === null || drag === i) return;
              move(drag, i);
              setDrag(i);
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => e.preventDefault()}
            onDragEnd={() => setDrag(null)}
          >
            <GripVertical size={18} aria-hidden="true" />
            <pre>{p.lines[line]}</pre>
            <button type="button" aria-label={`Move line ${i + 1} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
              <ArrowUp size={18} />
            </button>
            <button type="button" aria-label={`Move line ${i + 1} down`} disabled={i === order.length - 1} onClick={() => move(i, i + 1)}>
              <ArrowDown size={18} />
            </button>
          </li>
        ))}
      </ol>
      <span className="cx-sr" aria-live="polite">{said}</span>
      <div className="cx-turn-actions">
        <button type="button" className="cx-btn" onClick={() => void check()} disabled={busy}>
          {busy ? 'Checking…' : 'Check my answer'}
        </button>
      </div>
      <Verdict problem={problem} success="Correct! The program works.">{next}</Verdict>
    </>
  );
}

function TraceView({ p, onResult, next }: KindProps<Trace>) {
  const [cells, setCells] = useState(() => p.rows.map((r) => r.map(() => '')));
  const [marks, setMarks] = useState<boolean[][] | null>(null);
  const [tries, setTries] = useState(0);
  const wrong = marks?.flat().filter((ok) => !ok).length ?? 0;
  const done = !!marks && !wrong;
  return (
    <>
      <ReadCode code={p.code} runnable={done} />
      <div className="cx-table-wrap">
        <table className="cx-table cx-trace">
          <thead>
            <tr>
              <th scope="col">Row</th>
              {p.columns.map((c) => (
                <th key={c} scope="col">{c === 'Output' ? c : <code>{c}</code>}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cells.map((r, i) => (
              <tr key={i}>
                <th scope="row">{i + 1}</th>
                {r.map((v, j) => (
                  <td key={j}>
                    <input
                      value={v}
                      disabled={done}
                      className={marks ? (marks[i][j] ? 'right' : 'wrong') : ''}
                      aria-invalid={marks ? !marks[i][j] : undefined}
                      aria-label={`Row ${i + 1}, ${p.columns[j]}`}
                      autoComplete="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      onChange={(e) => {
                        setCells(cells.map((row, a) => (a === i ? row.map((x, b) => (b === j ? e.target.value : x)) : row)));
                        setMarks(null);
                      }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="cx-turn-actions">
        <button
          type="button"
          className="cx-btn"
          disabled={done}
          onClick={() => {
            const m = markTrace(p, cells);
            const ok = m.flat().every(Boolean);
            setMarks(m);
            if (!ok) setTries(tries + 1);
            onResult(ok);
          }}
        >
          Check my answer
        </button>
        {tries >= 2 && !done && (
          <button type="button" className="cx-btn ghost" onClick={() => { setCells(p.rows.map((r) => [...r])); setMarks(null); }}>
            <Eye size={16} /> Fill in the answers
          </button>
        )}
      </div>
      <Verdict problem={!marks ? undefined : wrong ? `${wrong} ${wrong === 1 ? 'box is' : 'boxes are'} wrong, marked in red. Go through the program one line at a time.` : null} success="Correct! The table is complete.">
        {next}
      </Verdict>
    </>
  );
}

function View({ p, onResult, next }: KindProps<Puzzle>) {
  switch (p.kind) {
    case 'predict':
      return <PredictView p={p} onResult={onResult} next={next} />;
    case 'order':
      return <OrderView p={p} onResult={onResult} next={next} />;
    case 'trace':
      return <TraceView p={p} onResult={onResult} next={next} />;
    case 'fix':
      return (
        <TaskEditor id={puzzleProgressId(p)} task={p} label="The program" success="Correct! You fixed it." onResult={onResult}>
          {next}
        </TaskEditor>
      );
  }
}

export function PuzzlePage() {
  const { slug = '' } = useParams();
  const p = puzzle(slug);
  const { progress, record } = useProgress();
  if (!p)
    return (
      <LabShell title="CodeCraft" subtitle="Code puzzles" accent={ACCENT} back="/codecraft/puzzles" nav={CODE_NAV}>
        <p className="lx-pad">
          Puzzle not found. <Link to="/codecraft/puzzles">All puzzles</Link>
        </p>
      </LabShell>
    );
  const kind = KINDS.find((k) => k.id === p.kind)!;
  const Icon = ICONS[p.kind];
  const after = PUZZLES[PUZZLES.indexOf(p) + 1];
  const next = after ? (
    <Link className="cx-btn" to={`/codecraft/puzzle/${after.slug}`}>
      Next: {after.title} <ArrowRight size={16} />
    </Link>
  ) : (
    <Link className="cx-btn" to="/codecraft/challenges">
      Now write your own: Challenges <ArrowRight size={16} />
    </Link>
  );
  return (
    <LabShell title="CodeCraft" subtitle="Code puzzles" accent={ACCENT} back="/codecraft/puzzles" nav={CODE_NAV}>
      <div className="cx-learn cx-puzzle" key={slug}>
        <article>
          <p className="cx-kicker">
            <Icon size={18} aria-hidden="true" /> {kind.title}
          </p>
          <h1>
            {p.title} {progress[puzzleProgressId(p)]?.passed && <CheckCircle2 size={24} className="ok" aria-label="Done" />}
          </h1>
          <p className="cx-goal">{p.kind === 'predict' ? kind.text : p.text}</p>
          <View p={p} onResult={(ok) => record(puzzleProgressId(p), { score: ok ? 1 : 0, max: 1, criteria: [], method: 'deterministic' })} next={next} />
        </article>
      </div>
    </LabShell>
  );
}
