// A CodeCraft Python challenge: the task along the top, code on the left,
// output and results on the right.
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { ActivityDefinition, FeedbackPolicy, MarkResult, Mode } from '../core/activity';
import { CodeEditor } from './CodeEditor';
import { InteractiveConsole, RunButtons, StepPanel, useRunner } from './PythonIDE';
import { runPython, type PyResult } from './runtime';
import { CHALLENGES, testConfig, type Challenge, type ChallengeArtefact } from './challenges';
import { Results, TaskBar } from './TaskBar';

export function ChallengeActivity({
  challenge: c,
  def,
  artefact: a,
  onChange,
  mode,
  feedback,
  onCheck,
  options,
}: {
  challenge: Challenge;
  def: ActivityDefinition<ChallengeArtefact>;
  artefact: ChallengeArtefact;
  onChange: (a: ChallengeArtefact) => void;
  mode: Mode;
  feedback: FeedbackPolicy;
  onCheck?: (r: MarkResult) => void;
  options?: ReactNode;
}) {
  const { run, stepper, runLine, errorLine, go } = useRunner(a.code);
  const [checked, setChecked] = useState<{ code: string; result: MarkResult } | null>(null);
  const exam = mode === 'exam';
  const next = CHALLENGES[CHALLENGES.indexOf(c) + 1];
  const check = async () => {
    const runs: Record<string, PyResult> = {};
    for (const t of c.tests) runs[t.id] = await runPython(a.code, testConfig(t));
    const done = { ...a, runs, ranCode: a.code };
    onChange(done);
    const result = def.mark(done);
    setChecked({ code: a.code, result });
    onCheck?.(result);
  };
  return (
    <>
      <TaskBar
        def={def}
        brief={c.brief}
        hints={exam ? [] : c.hints}
        onCheck={check}
        onRestart={() => {
          onChange(def.initial());
          run.clear();
          stepper.close();
          setChecked(null);
        }}
        options={options}
      />
      <div className="cx-work">
        <section className="cx-pane">
          <div className="cx-bar">
            <strong>Your code</strong>
            <RunButtons code={a.code} run={run} stepper={stepper} step={!exam} />
          </div>
          <CodeEditor value={a.code} onChange={(code) => onChange({ ...a, code })} label="Python code" runLine={runLine} errorLine={errorLine} complete={!exam} onRun={go} />
        </section>
        <section className="cx-pane">
          <div className="cx-bar">
            <strong>Output</strong>
          </div>
          <InteractiveConsole run={run} />
          <StepPanel stepper={stepper} code={a.code} />
          <p className="cx-example">
            <b>Example.</b> {c.example.inputs.length > 0 && <>If the user types <code>{c.example.inputs.join(', ')}</code>, your</>}
            {!c.example.inputs.length && 'Your'} program prints <code>{c.example.output.join(', ')}</code>
          </p>
          <Results def={def} result={checked?.code === a.code ? checked.result : null} feedback={feedback}>
            {next ? (
              <Link className="cx-btn" to={`/codecraft/challenge/${next.slug}`}>
                Next: {next.title} <ArrowRight size={16} />
              </Link>
            ) : (
              <Link className="cx-btn" to="/codecraft/challenges">
                All challenges <ArrowRight size={16} />
              </Link>
            )}
          </Results>
        </section>
      </div>
    </>
  );
}
