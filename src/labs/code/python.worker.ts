/// <reference lib="webworker" />
// Runs pupil Python in Pyodide, isolated from the page: a worker has no DOM,
// cookies or localStorage (where the Supabase session lives), and the
// network and storage APIs below are removed before any pupil code runs.
import harness from './harness.py?raw';

type Run = { type: 'run'; id: number; code: string; cfg: Record<string, unknown> };
type Init = { type: 'init'; indexURLs: string[] };

let runner: ((code: string, cfg: string) => string) | null = null;

function lockDown() {
  const g = self as unknown as Record<string, unknown>;
  for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'indexedDB', 'caches', 'importScripts', 'BroadcastChannel', 'Request', 'navigator'])
    try {
      Object.defineProperty(g, k, { value: undefined, configurable: false, writable: false });
    } catch {
      /* already removed */
    }
}

self.onmessage = async (e: MessageEvent<Run | Init>) => {
  const msg = e.data;
  if (msg.type === 'init') {
    // Try each source in turn: the CDN first, then the copy on this site.
    let last: unknown = null;
    for (const indexURL of msg.indexURLs) {
      try {
        const mod = await import(/* @vite-ignore */ indexURL + 'pyodide.mjs');
        const py = await mod.loadPyodide({ indexURL, stdout: () => {}, stderr: () => {} });
        py.runPython(harness);
        runner = py.globals.get('_run');
        lockDown();
        self.postMessage({ type: 'ready', source: indexURL });
        return;
      } catch (err) {
        last = err;
      }
    }
    self.postMessage({ type: 'failed', message: String(last) });
    return;
  }
  if (msg.type === 'run' && runner) {
    const out = runner(msg.code, JSON.stringify(msg.cfg));
    self.postMessage({ type: 'result', id: msg.id, result: JSON.parse(out) });
  }
};
