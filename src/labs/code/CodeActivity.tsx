import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronRight, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import type { ActivityDefinition, FeedbackPolicy, MarkResult, Mode } from '../core/activity';
import { usePrefs } from '../shell';
import { CodeEditor } from './CodeEditor';
import { Results, TaskBar } from './TaskBar';
import { Junction } from './Junction';
import { friendlyError } from './errors';
import { preload, runPython, type PyResult } from './runtime';
import { stateOf, type CodeArtefact, type CodeTest, type State } from './traffic';

const PRIMM = [
  { id: 'predict', title: 'Predict', text: 'Read the starter code without running it. Which colour shows straight after green?', options: ['Red', 'Amber', 'Red and amber'] },
  { id: 'run', title: 'Run', text: 'Press Run. Was your prediction right? Watch the highlighted line move as each light changes.' },
  { id: 'investigate', title: 'Investigate', text: 'How many seconds does one full cycle take? Use the clock and the “What happened” tab to check.' },
  { id: 'modify', title: 'Modify', text: 'Change the program so the whole cycle repeats three times. Use a for loop instead of copying lines.' },
  { id: 'make', title: 'Make', text: 'Try the sensor-controlled junction next: the light only changes when a car is waiting.' },
];

function usePlayback(result: PyResult | null, speed: number) {
  const { reduced } = usePrefs();
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const frame = useRef(0);
  const end = result?.time ?? 0;
  useEffect(() => {
    setT(0);
    setPlaying(!!result);
  }, [result]);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const step = (now: number) => {
      const dt = ((now - last) / 1000) * speed;
      last = now;
      setT((v) => {
        const next = Math.min(end, v + (reduced ? Math.max(dt, 0.5) : dt));
        if (next >= end) setPlaying(false);
        return next;
      });
      frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [playing, speed, end, reduced]);
  return { t, setT, playing, setPlaying, end };
}

export function CodeActivity({
  def,
  tests,
  artefact,
  onChange,
  mode,
  feedback,
  onCheck,
  options,
}: {
  def: ActivityDefinition<CodeArtefact>;
  tests: CodeTest[];
  artefact: CodeArtefact;
  onChange: (a: CodeArtefact) => void;
  mode: Mode;
  feedback: FeedbackPolicy;
  onCheck?: (r: MarkResult) => void;
  /** Extra settings for the Details menu. */
  options?: ReactNode;
}) {
  const [checked, setChecked] = useState<{ code: string; result: MarkResult } | null>(null);
  const [pane, setPane] = useState<'output' | 'variables' | 'log'>('output');
  const [testId, setTestId] = useState(tests[tests.length - 1].id);
  const [result, setResult] = useState<PyResult | null>(null);
  const [busy, setBusy] = useState<'loading' | 'running' | null>(null);
  const [speed, setSpeed] = useState(2);
  const [stage, setStage] = useState(0);
  const pb = usePlayback(result, speed);
  const test = tests.find((x) => x.id === testId)!;
  useEffect(() => void preload(), []);

  const runTest = async (x: CodeTest) => {
    setBusy('running');
    try {
      return await runPython(artefact.code, x.cfg);
    } finally {
      setBusy(null);
    }
  };
  const run = async () => {
    const r = await runTest(test);
    onChange({ ...artefact, runs: { ...(artefact.ranCode === artefact.code ? artefact.runs : {}), [test.id]: r }, ranCode: artefact.code });
    setResult(r);
    if (stage === 1) setStage(2);
  };
  const runAll = async () => {
    const runs: Record<string, PyResult> = {};
    for (const x of tests) runs[x.id] = await runTest(x);
    const next = { ...artefact, runs, ranCode: artefact.code };
    onChange(next);
    setResult(runs[test.id]);
    const r = def.mark(next);
    setChecked({ code: artefact.code, result: r });
    onCheck?.(r);
  };

  // Replay state at the playback time.
  const view = useMemo(() => {
    const ev = result?.events ?? [];
    let idx = -1;
    for (let i = 0; i < ev.length; i++) if (ev[i].t <= pb.t + 1e-9) idx = i;
    let lights: State = 'off';
    const console: { text: string; input?: boolean }[] = [];
    let served = 0;
    const passing: string[] = [];
    let sensing = false;
    for (let i = 0; i <= idx; i++) {
      const e = ev[i];
      if (e.kind === 'lights') lights = stateOf(e);
      if (e.kind === 'print') console.push({ text: e.text ?? '' });
      if (e.kind === 'input') console.push({ text: e.text ?? '', input: true });
      if (e.kind === 'car') {
        served++;
        if (pb.t - e.t < 1.6) passing.push(`c${i}`);
      }
      if (e.kind === 'sense' && e.name === 'car_waiting') sensing = !!e.value;
    }
    const arrived = (test.cfg.cars ?? []).filter((c) => c <= pb.t).length;
    // Ambient traffic in the sequence task: a car passes every 3 s of green.
    if (!test.cfg.cars && lights === 'G') passing.push(`a${Math.floor(pb.t / 3)}`);
    const cur = idx >= 0 ? ev[idx] : null;
    const ambient = !test.cfg.cars && lights !== 'G' ? 1 : 0;
    return { lights, console, waiting: Math.max(0, arrived - served) + ambient, passing, sensing, line: cur?.line ?? null, vars: cur?.vars ?? {}, idx, events: ev };
  }, [result, pb.t, test]);

  const finished = result && pb.t >= pb.end;
  const primm = mode === 'guided' && def.id === 'code.traffic-sequence';
  const clock = `${pb.t.toFixed(1)} s`;

  return (
    <>
      <TaskBar
        def={def}
        brief={[def.summary]}
        onCheck={runAll}
        onRestart={() => {
          onChange({ ...def.initial(), prediction: artefact.prediction });
          setResult(null);
          setChecked(null);
        }}
        options={options}
      />
      {primm && (
        <section className="cx-primm" aria-label="Steps">
          <ol>
            {PRIMM.map((p, i) => (
              <li key={p.id}>
                <button type="button" className={i === stage ? 'current' : i < stage ? 'done' : ''} onClick={() => setStage(i)} aria-current={i === stage ? 'step' : undefined}>
                  {i + 1}. {p.title}
                </button>
              </li>
            ))}
          </ol>
          <p>{PRIMM[stage].text}</p>
          {PRIMM[stage].options && (
            <div className="cx-options" role="radiogroup" aria-label="Prediction">
              {PRIMM[stage].options!.map((o) => (
                <label key={o}>
                  <input type="radio" name="predict" checked={artefact.prediction === o} onChange={() => onChange({ ...artefact, prediction: o })} /> {o}
                </label>
              ))}
            </div>
          )}
          {stage < PRIMM.length - 1 && (
            <button type="button" className="cx-btn ghost" disabled={stage === 0 && !artefact.prediction} onClick={() => setStage(stage + 1)}>
              Next step <ChevronRight size={16} />
            </button>
          )}
        </section>
      )}
      <div className="cx-work">
        <section className="cx-pane">
          <div className="cx-bar">
            <strong>Your code</strong>
            <button type="button" className="cx-btn run" onClick={run} disabled={!!busy}>
              <Play size={16} /> {busy === 'running' ? 'Running…' : 'Run'}
            </button>
          </div>
          <CodeEditor
            value={artefact.code}
            onChange={(code) => onChange({ ...artefact, code })}
            label="Python code"
            runLine={result && !finished ? view.line : null}
            errorLine={finished ? (result?.error?.line ?? null) : null}
            complete={mode !== 'exam'}
          />
          <details className="cc-api">
            <summary>Commands you can use</summary>
            <dl>
              <dt>lights.show("red")</dt>
              <dd>Show "red", "red+amber", "green", "amber" or "off".</dd>
              <dt>red.on(), amber.off(), green.is_on()</dt>
              <dd>Control one light at a time.</dd>
              <dt>wait(seconds)</dt>
              <dd>Keep the lights as they are for that many seconds.</dd>
              <dt>car_waiting()</dt>
              <dd>True when a car is on the side-road sensor.</dd>
            </dl>
          </details>
        </section>
        <section className="cx-pane" aria-label="Simulation">
          <Junction state={view.lights} waiting={view.waiting} passing={view.passing} sensing={view.sensing} clock={clock} />
          <div className="cx-bar cx-playback">
            {tests.length > 1 && (
              <label>
                Road{' '}
                <select value={testId} onChange={(e) => setTestId(e.target.value)}>
                  {tests.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button type="button" className="cx-btn ghost" disabled={!result || !!finished} onClick={() => pb.setPlaying(!pb.playing)}>
              {pb.playing ? <Pause size={16} /> : <Play size={16} />} {pb.playing ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              className="cx-btn ghost"
              disabled={!result || view.idx >= view.events.length - 1}
              onClick={() => {
                pb.setPlaying(false);
                const next = view.events.findIndex((e, i) => i > view.idx && e.t > pb.t);
                const e = view.events[next >= 0 ? next : view.idx + 1];
                if (e) pb.setT(e.t);
              }}
            >
              <SkipForward size={16} /> Step
            </button>
            <button type="button" className="cx-btn ghost" disabled={!result} onClick={() => { pb.setT(0); pb.setPlaying(true); }}>
              <RotateCcw size={16} /> Replay
            </button>
            <label>
              Speed{' '}
              <select value={speed} onChange={(e) => setSpeed(+e.target.value)}>
                {[1, 2, 4, 8].map((s) => (
                  <option key={s} value={s}>
                    {s}×
                  </option>
                ))}
              </select>
            </label>
          </div>
          {busy === 'running' && !result && <p className="lx-note" role="status">Starting Python. The first run takes a few seconds…</p>}
          {finished && result?.error && (
            <div className="cx-error" role="alert">
              <strong>
                {result.error.type}
                {result.error.line ? ` on line ${result.error.line}` : ''}
              </strong>
              <p>{friendlyError(result.error, artefact.code)}</p>
            </div>
          )}
          {finished && result?.stopped && <p className="lx-note" role="status">{result.stopped}</p>}
          {result && (
            <div className="cx-watch">
              <div className="cx-tabs" role="group" aria-label="Show">
                {([['output', 'Output'], ['variables', 'Variables'], ['log', 'What happened']] as const).map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={pane === id} onClick={() => setPane(id)}>
                    {label}
                  </button>
                ))}
              </div>
              {pane === 'output' && (
                <pre className="cc-console" aria-live="polite">
                  {!view.console.length && <span className="cc-placeholder">This program has not printed anything.</span>}
                  {view.console.map((l, i) => (
                    <span key={i} className={l.input ? 'in' : ''}>
                      {l.text}
                      {'\n'}
                    </span>
                  ))}
                </pre>
              )}
              {pane === 'variables' &&
                (Object.keys(view.vars).length ? (
                  <table className="lx-table cc-vars">
                    <tbody>
                      {Object.entries(view.vars).map(([k, v]) => (
                        <tr key={k}>
                          <th scope="row">{k}</th>
                          <td>{v}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="lx-note">No variables yet.</p>
                ))}
              {pane === 'log' && (
                <ol className="cc-log">
                  {view.events
                    .slice(0, view.idx + 1)
                    .filter((e) => e.kind !== 'wait' && e.kind !== 'sense')
                    .slice(-8)
                    .map((e, i) => (
                      <li key={i}>
                        <span>{e.t.toFixed(1)}s</span> line {e.line ?? '?'} ·{' '}
                        {e.kind === 'lights' ? `lights: ${[e.red && 'red', e.amber && 'amber', e.green && 'green'].filter(Boolean).join(' + ') || 'off'}` : e.kind === 'car' ? 'car drove through' : `${e.kind}: ${e.text}`}
                      </li>
                    ))}
                </ol>
              )}
            </div>
          )}
          <Results def={def} result={checked?.code === artefact.code ? checked.result : null} feedback={feedback} />
        </section>
      </div>
    </>
  );
}
