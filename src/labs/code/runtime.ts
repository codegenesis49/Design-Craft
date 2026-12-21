// Main-thread side of the Python sandbox. Loads Pyodide in a worker on first
// use, enforces a wall-clock timeout by terminating the worker, and hands
// back the recorded event trace.

export type PyEvent = {
  t: number;
  kind: 'lights' | 'wait' | 'print' | 'input' | 'sense' | 'car';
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
};

export type PyResult = {
  events: PyEvent[];
  error: { type: string; message: string; line: number | null } | null;
  stopped: string | null;
  features: { loop: boolean; selection: boolean; function: boolean; calls: string[] } | null;
  time: number;
};

export type RunConfig = {
  world?: 'junction' | 'console';
  stdin?: string[];
  cars?: number[];
  presses?: number[];
  maxTime?: number;
  maxLines?: number;
  maxOutput?: number;
};

let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let seq = 0;
const pending = new Map<number, (r: PyResult) => void>();

function boot() {
  if (ready) return ready;
  worker = new Worker(new URL('./python.worker.ts', import.meta.url), { type: 'module' });
  const w = worker;
  ready = new Promise<void>((resolve, reject) => {
    w.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'ready') resolve();
      else if (m.type === 'failed') reject(new Error(m.message));
      else if (m.type === 'result') {
        pending.get(m.id)?.(m.result);
        pending.delete(m.id);
      }
    };
    w.onerror = (e) => reject(new Error(e.message || 'Python could not start'));
  });
  w.postMessage({ type: 'init', indexURL: new URL('pyodide/', document.baseURI).href });
  return ready;
}

export const preload = () => boot().catch(() => undefined);

function restart() {
  worker?.terminate();
  worker = null;
  ready = null;
  for (const [, done] of pending) done({ events: [], error: { type: 'Timeout', message: 'Stopped', line: null }, stopped: null, features: null, time: 0 });
  pending.clear();
}

export async function runPython(code: string, cfg: RunConfig = {}, timeoutMs = 6000): Promise<PyResult> {
  await boot();
  const id = ++seq;
  return new Promise<PyResult>((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      restart();
      resolve({
        events: [],
        error: { type: 'Timeout', message: 'The program took too long and was stopped.', line: null },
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
