// Interactive Python for CodeCraft: an editor, a console that really waits
// for input(), friendly error messages and a step-by-step replay showing
// which line ran and what each variable held.
//
// input() without a server: the program runs in the browser until it needs
// a value it has not been given, then stops and the console asks the pupil.
// When they press Enter it runs again from the start with every value typed
// so far. Programs are deterministic (random is seeded and time is
// simulated), so the pupil sees one continuous conversation.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, CornerDownLeft, Footprints, Play, Square } from 'lucide-react';
import { CodeEditor } from './CodeEditor';
import { preload, pythonReady, runPython, type PyEvent, type PyResult } from './runtime';

export function friendlyError(e: NonNullable<PyResult['error']>): string {
  const m = e.message;
  const name = /name '([^']+)' is not defined/.exec(m)?.[1];
  if (e.type === 'NameError' && name) return `Python does not know “${name}”. Check the spelling and capital letters, or give it a value before you use it.`;
  if (e.type === 'TypeError' && /can only concatenate str|unsupported operand type.*'str'|'str' and 'int'|'int' and 'str'/.test(m))
    return 'You mixed text and a number. Use int() to turn text into a number, or str() to turn a number into text.';
  if (e.type === 'ValueError' && /invalid literal for int/.test(m)) return 'int() was given something that is not a whole number.';
  if (e.type === 'IndentationError' || /indent/.test(m)) return 'The spacing at the start of a line is wrong. Lines inside if, for, while and def move in by 4 spaces.';
  if (e.type === 'SyntaxError') return /expected ':'/.test(m) ? 'A colon : is missing at the end of an if, for, while or def line.' : 'Python cannot read this line. Check for a missing bracket, quote mark or colon.';
  if (e.type === 'ZeroDivisionError') return 'You divided by zero.';
  if (e.type === 'IndexError') return 'You asked for a list position that does not exist. Positions start at 0.';
  return m;
}

export type ConsoleLine = { kind: 'out' | 'prompt' | 'in'; text: string; join?: boolean };

export function consoleLines(events: PyEvent[]): ConsoleLine[] {
  const out: ConsoleLine[] = [];
  for (const e of events) {
    if (e.kind === 'print') out.push({ kind: e.prompt ? 'prompt' : 'out', text: String(e.text ?? ''), join: e.prompt || e.join });
    else if (e.kind === 'input') out.push({ kind: 'in', text: String(e.text ?? '') });
  }
  return out;
}

/** Runs code interactively: asks the pupil for each input() value in turn. */
export function useInteractiveRun() {
  const [result, setResult] = useState<PyResult | null>(null);
  const [inputs, setInputs] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  // A new seed for each Run, so random numbers change. It stays the same
  // while the pupil answers input(), because the program is run again.
  const seed = useRef(1);
  const exec = useCallback(async (src: string, given: string[]) => {
    setBusy(true);
    const r = await runPython(src, { world: 'console', stdin: given, seed: seed.current, interactive: true, maxLines: 200000, maxOutput: 500 });
    setResult(r);
    setInputs(given);
    setCode(src);
    setBusy(false);
    return r;
  }, []);
  return {
    result,
    inputs,
    busy,
    ranCode: code,
    waiting: !!result && result.needInput !== null && result.needInput !== undefined,
    seed,
    start: (src: string) => {
      seed.current = Math.floor(Math.random() * 1e9);
      return exec(src, []);
    },
    answer: (value: string) => (code !== null ? exec(code, [...inputs, value]) : Promise.resolve(null)),
    stop: () => {
      setResult((r) => (r ? { ...r, needInput: null, stopped: 'You stopped the program.' } : r));
    },
    clear: () => {
      setResult(null);
      setInputs([]);
      setCode(null);
    },
  };
}

const startLabel = () => (pythonReady() ? 'Running…' : 'Starting Python. The first run takes a few seconds…');

export function InteractiveConsole({ run, label = 'Console' }: { run: ReturnType<typeof useInteractiveRun>; label?: string }) {
  const [value, setValue] = useState('');
  const box = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLPreElement>(null);
  const id = useId();
  const r = run.result;
  useEffect(() => {
    if (run.waiting) box.current?.focus();
    if (end.current) end.current.scrollTop = end.current.scrollHeight;
  }, [run.waiting, r]);
  const lines = r ? consoleLines(r.events) : [];
  return (
    <div className="cx-console" aria-label={label}>
      <pre aria-live="polite" ref={end}>
        {!r && <span className="cx-muted">{run.busy ? startLabel() : 'Press Run to see the output here.'}</span>}
        {lines.map((l, i) => (
          <span key={i} className={`cx-${l.kind}`}>
            {l.text}
            {l.join ? '' : '\n'}
          </span>
        ))}
      </pre>
      {run.waiting && (
        <form
          className="cx-input"
          onSubmit={(e) => {
            e.preventDefault();
            void run.answer(value);
            setValue('');
          }}
        >
          <label htmlFor={id}>{r?.needInput ? r.needInput : 'Your program is waiting for you to type something'}</label>
          <div>
            <input id={id} ref={box} value={value} onChange={(e) => setValue(e.target.value)} autoComplete="off" spellCheck={false} disabled={run.busy} />
            <button type="submit" className="cx-btn" disabled={run.busy}>
              <CornerDownLeft size={16} /> Enter
            </button>
          </div>
        </form>
      )}
      {r?.error && (
        <div className="cx-error" role="alert">
          <strong>
            {r.error.type}
            {r.error.line ? ` on line ${r.error.line}` : ''}
          </strong>
          <p>{friendlyError(r.error)}</p>
          {r.error.message !== friendlyError(r.error) && <small>Python said: {r.error.message}</small>}
        </div>
      )}
      {r?.stopped && <p className="cx-note">{r.stopped}</p>}
      {r && !r.error && !r.stopped && !run.waiting && <p className="cx-done">Program finished.</p>}
    </div>
  );
}

/** Replays a finished run line by line with the variables at each step. */
export function useStepper() {
  const [steps, setSteps] = useState<PyEvent[] | null>(null);
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  return {
    steps,
    i,
    busy,
    at: steps?.[i] ?? null,
    load: async (code: string, inputs: string[], seed = 1) => {
      setBusy(true);
      const r = await runPython(code, { world: 'console', stdin: inputs, seed, traceLines: true, maxLines: 200000, maxOutput: 500 });
      setSteps(r.events.filter((e) => e.kind === 'line'));
      setI(0);
      setBusy(false);
    },
    go: (n: number) => setI((v) => Math.max(0, Math.min((steps?.length ?? 1) - 1, v + n))),
    set: setI,
    close: () => setSteps(null),
  };
}

export function StepPanel({ stepper, code }: { stepper: ReturnType<typeof useStepper>; code: string }) {
  const at = stepper.at;
  if (!stepper.steps) return null;
  const src = code.split('\n')[(at?.line ?? 1) - 1] ?? '';
  const vars = Object.entries(at?.vars ?? {});
  return (
    <section className="cx-steps" aria-label="Step by step">
      <header>
        <strong>
          Step {stepper.i + 1} of {stepper.steps.length}
        </strong>
        <button type="button" className="cx-btn ghost" onClick={stepper.close}>
          <Square size={14} /> Close
        </button>
      </header>
      {!stepper.steps.length ? (
        <p>No lines ran.</p>
      ) : (
        <>
          <p className="cx-now">
            Python is about to run line {at?.line}: <code>{src.trim()}</code>
          </p>
          <div className="cx-stepbar">
            <button type="button" className="cx-btn ghost" onClick={() => stepper.go(-1)} disabled={stepper.i === 0} aria-label="Previous step">
              <ChevronLeft size={18} /> Back
            </button>
            <input type="range" min={0} max={stepper.steps.length - 1} value={stepper.i} onChange={(e) => stepper.set(+e.target.value)} aria-label="Step" />
            <button type="button" className="cx-btn" onClick={() => stepper.go(1)} disabled={stepper.i >= stepper.steps.length - 1} aria-label="Next step">
              Next <ChevronRight size={18} />
            </button>
          </div>
          <table className="cx-vars">
            <caption>Variables now</caption>
            <thead>
              <tr>
                <th>Name</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {vars.map(([k, v]) => (
                <tr key={k}>
                  <td>{k}</td>
                  <td>{v}</td>
                </tr>
              ))}
              {!vars.length && (
                <tr>
                  <td colSpan={2}>No variables yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

/** Run, Stop and Step through, shared by the editor, challenges and lessons. */
export function RunButtons({ code, run, stepper, step = true }: { code: string; run: ReturnType<typeof useInteractiveRun>; stepper: ReturnType<typeof useStepper>; step?: boolean }) {
  const finished = !!run.result && !run.waiting && run.ranCode === code;
  return (
    <>
      {step && finished && !run.result?.stopped && run.result?.error?.type !== 'SyntaxError' && !stepper.steps && (
        <button type="button" className="cx-btn ghost" disabled={stepper.busy} onClick={() => stepper.load(code, run.inputs, run.seed.current)}>
          <Footprints size={16} /> Step through
        </button>
      )}
      {run.waiting && (
        <button type="button" className="cx-btn ghost" onClick={run.stop}>
          <Square size={14} /> Stop
        </button>
      )}
      <button type="button" className="cx-btn run" onClick={() => { stepper.close(); void run.start(code); }} disabled={run.busy}>
        <Play size={16} /> {run.busy ? 'Running…' : 'Run'}
      </button>
    </>
  );
}

/** Everything an editor needs to run code: console state, stepper, line marks. */
export function useRunner(code: string) {
  const run = useInteractiveRun();
  const stepper = useStepper();
  useEffect(() => void preload(), []);
  // A replay of old code would point at the wrong lines.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => stepper.close(), [code]);
  const errorLine = useMemo(() => (run.ranCode === code ? run.result?.error?.line ?? null : null), [run, code]);
  return { run, stepper, runLine: stepper.at?.line ?? null, errorLine };
}

/** Editor + Run + interactive console + step-through, for free practice. */
export function PythonIDE({ code, onChange, complete = true }: { code: string; onChange: (c: string) => void; complete?: boolean }) {
  const { run, stepper, runLine, errorLine } = useRunner(code);
  return (
    <div className="cx-work">
      <section className="cx-pane">
        <div className="cx-bar">
          <strong>Your code</strong>
          <RunButtons code={code} run={run} stepper={stepper} />
        </div>
        <CodeEditor value={code} onChange={onChange} label="Python code" runLine={runLine} errorLine={errorLine} complete={complete} />
      </section>
      <section className="cx-pane">
        <div className="cx-bar">
          <strong>Output</strong>
        </div>
        <InteractiveConsole run={run} />
        <StepPanel stepper={stepper} code={code} />
      </section>
    </div>
  );
}
