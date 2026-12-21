// A CodeCraft Python challenge: short brief with read aloud, an example,
// hints one at a time, the interactive editor, and the tests.
import { useEffect, useState } from 'react';
import { CheckCircle2, CircleDashed, Footprints, Lightbulb, Play, RotateCcw, Square, XCircle } from 'lucide-react';
import '@fontsource/lexend/400.css';
import '@fontsource/lexend/600.css';
import { CheckPanel } from '../core/CheckPanel';
import type { ActivityDefinition, FeedbackPolicy, MarkResult, Mode } from '../core/activity';
import { ReadAloud } from '../../examprep/ui/Reading';
import { CodeEditor } from './CodeEditor';
import { InteractiveConsole, StepPanel, useInteractiveRun, useStepper } from './PythonIDE';
import { preload, runPython, type PyResult } from './runtime';
import { testConfig, testProblem, type Challenge, type ChallengeArtefact } from './challenges';
import './codecraft.css';

export function ChallengeActivity({
  challenge: c,
  def,
  artefact: a,
  onChange,
  mode,
  feedback,
  onCheck,
}: {
  challenge: Challenge;
  def: ActivityDefinition<ChallengeArtefact>;
  artefact: ChallengeArtefact;
  onChange: (a: ChallengeArtefact) => void;
  mode: Mode;
  feedback: FeedbackPolicy;
  onCheck?: (r: MarkResult) => void;
}) {
  const run = useInteractiveRun();
  const stepper = useStepper();
  const [hints, setHints] = useState(0);
  const [resetting, setResetting] = useState(false);
  useEffect(() => void preload(), []);
  // A replay of old code would point at the wrong lines.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => stepper.close(), [a.code]);
  const exam = mode === 'exam';
  const fresh = a.ranCode === a.code;
  const finished = !!run.result && !run.waiting && run.ranCode === a.code;
  const runTests = async () => {
    const runs: Record<string, PyResult> = {};
    for (const t of c.tests) runs[t.id] = await runPython(a.code, testConfig(t));
    const next = { ...a, runs, ranCode: a.code };
    onChange(next);
    const r = def.mark(next);
    onCheck?.(r);
    return r;
  };
  const showTests = feedback === 'full' || feedback === 'criteria';
  return (
    <div className="cx-challenge">
      <section className="cx-brief" aria-label="Challenge">
        <header>
          <small>{c.level}</small>
          <h2>{c.title}</h2>
          <ReadAloud text={c.brief.join(' ')} />
        </header>
        <ul className="cx-sentences">
          {c.brief.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
        <h3>Example</h3>
        <table className="cx-example">
          <thead>
            <tr>
              <th>The user types</th>
              <th>Your program prints</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{c.example.inputs.map((x, i) => <div key={i}>{x}</div>)}</td>
              <td>{c.example.output.map((x, i) => <div key={i}>{x}</div>)}</td>
            </tr>
          </tbody>
        </table>
        {!exam && (
          <div className="cx-hints">
            {c.hints.slice(0, hints).map((h, i) => (
              <p key={i} className="cx-hint">
                <Lightbulb size={18} aria-hidden="true" /> {h}
              </p>
            ))}
            {hints < c.hints.length && (
              <button type="button" className="cx-btn ghost" onClick={() => setHints(hints + 1)}>
                <Lightbulb size={16} /> {hints ? 'Another hint' : 'Show a hint'}
              </button>
            )}
          </div>
        )}
        {showTests && (
          <>
            <h3>Tests</h3>
            <ul className="cx-tests">
              {c.tests.map((t) => {
                const r = fresh ? a.runs[t.id] : undefined;
                const p = r ? testProblem(t, r) : null;
                return (
                  <li key={t.id} className={!r ? '' : p ? 'fail' : 'ok'}>
                    {!r ? <CircleDashed size={18} /> : p ? <XCircle size={18} /> : <CheckCircle2 size={18} />}
                    <div>
                      <strong>{t.label}</strong>
                      <span>Types: {t.inputs.join(', ')}</span>
                      {r && p && feedback === 'full' && <span className="cx-why">{p}</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
            {!fresh && Object.keys(a.runs).length > 0 && <p className="cx-note">You changed your code. Test it again.</p>}
          </>
        )}
      </section>
      <section className="cx-editor-wrap">
        <div className="cx-bar">
          <strong>main.py</strong>
          <button type="button" className="cx-btn" onClick={() => { stepper.close(); void run.start(a.code); }} disabled={run.busy}>
            <Play size={16} /> {run.busy ? 'Running…' : 'Run'}
          </button>
          {run.waiting && (
            <button type="button" className="cx-btn ghost" onClick={run.stop}>
              <Square size={14} /> Stop
            </button>
          )}
          {!exam && (
            <button type="button" className="cx-btn ghost" disabled={!finished || stepper.busy} onClick={() => stepper.load(a.code, run.inputs)} title={finished ? '' : 'Run the program to the end first'}>
              <Footprints size={16} /> Step through
            </button>
          )}
          {resetting ? (
            <span className="cx-confirm">
              Lose your code?
              <button type="button" className="cx-btn danger" onClick={() => { onChange({ code: c.starter, runs: {}, ranCode: null }); run.clear(); stepper.close(); setResetting(false); }}>
                Yes, start again
              </button>
              <button type="button" className="cx-btn ghost" onClick={() => setResetting(false)}>
                No
              </button>
            </span>
          ) : (
            <button type="button" className="cx-btn ghost" onClick={() => setResetting(true)}>
              <RotateCcw size={16} /> Start again
            </button>
          )}
        </div>
        <CodeEditor value={a.code} onChange={(code) => onChange({ ...a, code })} label="Python code" runLine={stepper.at?.line ?? null} errorLine={run.ranCode === a.code ? run.result?.error?.line ?? null : null} complete={!exam} />
        <InteractiveConsole run={run} />
        <StepPanel stepper={stepper} code={a.code} />
      </section>
      <CheckPanel def={def} mode={mode} feedback={feedback} check={runTests} submitLabel="Test my code" />
    </div>
  );
}
