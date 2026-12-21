import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Pause, Play, RotateCcw, SkipForward, Square } from 'lucide-react';
import { CheckPanel } from '../core/CheckPanel';
import type { ActivityDefinition, FeedbackPolicy, MarkResult, Mode } from '../core/activity';
import { usePrefs } from '../shell';
import { CodeEditor } from './CodeEditor';
import { Junction } from './Junction';
import { preload, runPython, type PyResult } from './runtime';
import { stateOf, type CodeArtefact, type CodeTest, type State } from './traffic';

const PRIMM = [
  { id: 'predict', title: 'Predict', text: 'Read the starter code without running it. Which colour shows straight after green?', options: ['Red', 'Amber', 'Red and amber'] },
  { id: 'run', title: 'Run', text: 'Press Run. Was your prediction right? Watch the highlighted line move as each light changes.' },
  { id: 'investigate', title: 'Investigate', text: 'How many seconds does one full cycle take? Use the event log and the clock to check.' },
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
}: {
  def: ActivityDefinition<CodeArtefact>;
  tests: CodeTest[];
  artefact: CodeArtefact;
  onChange: (a: CodeArtefact) => void;
  mode: Mode;
  feedback: FeedbackPolicy;
  onCheck?: (r: MarkResult) => void;
}) {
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
    onCheck?.(r);
    return r;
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
  const clock = `${pb.t.toFixed(1)} s`;

  return (
    <div className="cc-layout">
      <section className="cc-code" aria-label="Code">
        <div className="cc-bar">
          <strong>main.py</strong>
          <button className="lab-btn ghost sm" onClick={() => onChange({ ...def.initial(), prediction: artefact.prediction })} title="Restore the starter code">
            <RotateCcw size={14} /> Starter code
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
          <summary>junction API reference</summary>
          <dl>
            <dt>lights.show("red")</dt>
            <dd>Show "red", "red+amber", "green", "amber" or "off".</dd>
            <dt>red.on(), amber.off(), green.is_on()</dt>
            <dd>Control one light at a time.</dd>
            <dt>wait(seconds)</dt>
            <dd>Keep the lights as they are for that many seconds (simulated time).</dd>
            <dt>car_waiting()</dt>
            <dd>True when a car is on the side-road sensor.</dd>
          </dl>
        </details>
      </section>
      <section className="cc-sim" aria-label="Simulation">
        <div className="cc-bar">
          <label>
            Test{' '}
            <select value={testId} onChange={(e) => setTestId(e.target.value)}>
              {tests.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </select>
          </label>
          <button className="lab-btn primary sm" onClick={run} disabled={!!busy}>
            <Play size={14} /> {busy === 'running' ? 'Running…' : 'Run'}
          </button>
          <button className="lab-btn ghost sm" disabled={!result} onClick={() => pb.setPlaying(!pb.playing)} aria-label={pb.playing ? 'Pause' : 'Play'}>
            {pb.playing ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <button
            className="lab-btn ghost sm"
            disabled={!result || view.idx >= view.events.length - 1}
            onClick={() => {
              pb.setPlaying(false);
              const next = view.events.findIndex((e, i) => i > view.idx && e.t > pb.t);
              const e = view.events[next >= 0 ? next : view.idx + 1];
              if (e) pb.setT(e.t);
            }}
          >
            <SkipForward size={14} /> Step
          </button>
          <button className="lab-btn ghost sm" disabled={!result} onClick={() => { pb.setPlaying(false); pb.setT(0); }}>
            <Square size={14} /> Reset
          </button>
          <label className="cc-speed">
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
        <Junction state={view.lights} waiting={view.waiting} passing={view.passing} sensing={view.sensing} clock={clock} />
        {busy === 'running' && !result && <p className="lab-note" role="status">Starting Python (first run only)…</p>}
        {finished && result?.error && (
          <p className="cc-error" role="alert">
            {result.error.type}
            {result.error.line ? ` on line ${result.error.line}` : ''}: {result.error.message}
          </p>
        )}
        {finished && result?.stopped && <p className="lab-note" role="status">{result.stopped}</p>}
        <div className="cc-panes">
          <div>
            <h3>Console</h3>
            <pre className="cc-console" aria-live="polite">
              {!view.console.length && <span className="cc-placeholder">Output from print() appears here.</span>}
              {view.console.map((l, i) => (
                <span key={i} className={l.input ? 'in' : ''}>
                  {l.text}
                  {'\n'}
                </span>
              ))}
            </pre>
          </div>
          <div>
            <h3>Variables</h3>
            <table className="lab-table cc-vars">
              <tbody>
                {Object.entries(view.vars).map(([k, v]) => (
                  <tr key={k}>
                    <th scope="row">{k}</th>
                    <td>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!Object.keys(view.vars).length && <p className="lab-note">Variables appear here as the program runs.</p>}
          </div>
          <div>
            <h3>Event log</h3>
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
          </div>
        </div>
      </section>
      <CheckPanel def={def} mode={mode} feedback={feedback} check={runAll} submitLabel="Run all tests and check">
        {mode === 'guided' && def.id === 'code.traffic-sequence' && (
          <section className="cc-primm" aria-label="PRIMM steps">
            <h3>PRIMM</h3>
            <ol className="cc-primm-steps">
              {PRIMM.map((p, i) => (
                <li key={p.id} className={i === stage ? 'current' : i < stage ? 'done' : ''}>
                  <button className="lab-btn ghost xs" onClick={() => setStage(i)} aria-current={i === stage}>
                    {p.title}
                  </button>
                </li>
              ))}
            </ol>
            <p>{PRIMM[stage].text}</p>
            {PRIMM[stage].options && (
              <div className="cc-options" role="radiogroup" aria-label="Prediction">
                {PRIMM[stage].options!.map((o) => (
                  <label key={o}>
                    <input
                      type="radio"
                      name="predict"
                      checked={artefact.prediction === o}
                      onChange={() => onChange({ ...artefact, prediction: o })}
                    />{' '}
                    {o}
                  </label>
                ))}
              </div>
            )}
            {stage < PRIMM.length - 1 && (
              <button className="lab-btn sm" disabled={stage === 0 && !artefact.prediction} onClick={() => setStage(stage + 1)}>
                Next step <ChevronRight size={14} />
              </button>
            )}
          </section>
        )}
        <section>
          <h3>Tests</h3>
          <ul className="cc-tests">
            {tests.map((x) => (
              <li key={x.id}>{x.label}</li>
            ))}
          </ul>
        </section>
      </CheckPanel>
    </div>
  );
}
