// Main-thread side of the Python sandbox. Loads Pyodide in a worker on first
// use, enforces a wall-clock timeout by terminating the worker, and hands
// back the recorded event trace.
//
// Cost: Python runs entirely in the pupil's browser, so it costs nothing on
// the server. The 12 MB Pyodide runtime is fetched from the free jsDelivr
// CDN (versioned and cached by the browser), so it does not use the site's
// own bandwidth. If a school filter blocks the CDN, the copy served with the
// site is used instead.
/** Must match the installed pyodide package (checked by labs-code tests). */
export const PYODIDE_VERSION = '314.0.8';

export const PYODIDE_SOURCES = [
  `https://cdn.jsdelivr.net/npm/pyodide@${PYODIDE_VERSION}/`,
  'LOCAL',
];


export type PyEvent = {
  t: number;
  kind: 'lights' | 'wait' | 'print' | 'input' | 'sense' | 'car' | 'line';
  line: number | null;
  vars: Record<string, string>;
  red?: boolean;
  amber?: boolean;
  green?: boolean;
  text?: string;
  name?: string;
  value?: boolean;
  seconds?: number;
  action?: string;
  /** A print event that is the prompt of input(). */
  prompt?: boolean;
  /** print(..., end="") was used, so the next output carries on along this line. */
  join?: boolean;
};

export type PyResult = {
  events: PyEvent[];
  error: { type: string; message: string; line: number | null } | null;
  stopped: string | null;
  features: {
    loop: boolean;
    selection: boolean;
    function: boolean;
    calls: string[];
    for?: boolean;
    while?: boolean;
    list?: boolean;
    returns?: boolean;
  } | null;
  time: number;
  /** Set when an interactive run stopped to wait for the next input() value; holds its prompt. */
  needInput?: string | null;
};

export type RunConfig = {
  world?: 'junction' | 'console';
  stdin?: string[];
  /** Stop at an input() with no value left and report needInput, instead of failing. */
  interactive?: boolean;
  /** Record a 'line' event, with variables, before each line runs (for step-through). */
  traceLines?: boolean;
  seed?: number;
  cars?: number[];
  presses?: number[];
  maxTime?: number;
  maxLines?: number;
  maxOutput?: number;
};

let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let started = false;
/** True once Python has loaded, so the first run can say it is starting. */
export const pythonReady = () => started;
let seq = 0;
const pending = new Map<number, (r: PyResult) => void>();

function boot() {
  if (ready) return ready;
  worker = new Worker(new URL('./python.worker.ts', import.meta.url), { type: 'module' });
  const w = worker;
  ready = new Promise<void>((resolve, reject) => {
    w.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'ready') {
        started = true;
        resolve();
      }
      else if (m.type === 'failed') reject(new Error(m.message));
      else if (m.type === 'result') {
        pending.get(m.id)?.(m.result);
        pending.delete(m.id);
      }
    };
    w.onerror = (e) => reject(new Error(e.message || 'Python could not start'));
  });
  const local = new URL('pyodide/', document.baseURI).href;
  // A failed start is not kept, so the next run tries again.
  ready.catch(() => worker === w && restart());
  w.postMessage({ type: 'init', indexURLs: PYODIDE_SOURCES.map((u) => (u === 'LOCAL' ? local : u)) });
  return ready;
}

export const preload = () => boot().catch(() => undefined);

function restart() {
  worker?.terminate();
  worker = null;
  ready = null;
  started = false;
  for (const [, done] of pending) done({ events: [], error: { type: 'Timeout', message: 'Stopped', line: null }, stopped: null, features: null, time: 0 });
  pending.clear();
}

export async function runPython(code: string, cfg: RunConfig = {}, timeoutMs = 6000): Promise<PyResult> {
  try {
    await boot();
  } catch {
    return {
      events: [],
      error: { type: 'Python did not load', message: 'Check your internet connection, then press Run again.', line: null },
      stopped: null,
      features: null,
      time: 0,
    };
  }
  const id = ++seq;
  return new Promise<PyResult>((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      restart();
      resolve({
        events: [],
        error: { type: 'Timeout', message: 'The program took too long and was stopped. Is there a loop that never ends?', line: null },
        stopped: null,
        features: null,
        time: 0,
      });
    }, timeoutMs);
    pending.set(id, (r) => {
      clearTimeout(timer);
      resolve(r);
    });
    worker!.postMessage({ type: 'run', id, code, cfg });
  });
}
