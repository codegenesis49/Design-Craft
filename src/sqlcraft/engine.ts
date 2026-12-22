import type { Cell, Result } from './model';
export type Reply = {
  results: Result[];
  changed: number;
  schema: {
    name: string;
    columns: Cell[][];
    records: number;
    foreignKeys: string[];
  }[];
  elapsed?: number;
  feedback?: string | null;
  bytes: Uint8Array;
  value?: unknown;
};
export class StudioEngine {
  private worker?: Worker;
  private counter = 0;
  private active = false;
  private cancel?: () => void;
  private snapshot?: { bytes: Uint8Array; readOnly: boolean };
  private request(op: string, payload: unknown): Promise<Reply> {
    if (this.active)
      return Promise.reject(new Error('Wait for the current query.'));
    let w: Worker;
    try {
      w = this.worker ??= new Worker(
        new URL('./engine.worker.ts', import.meta.url),
        { type: 'module' },
      );
    } catch (error) {
      return Promise.reject(error);
    }
    this.active = true;
    const id = ++this.counter;
    return new Promise((resolve, reject) => {
      const finish = () => {
        clearTimeout(timer);
        this.active = false;
        this.cancel = undefined;
        w.onmessage = null;
        w.onerror = null;
      };
      const fail = (message: string) => {
        finish();
        w.terminate();
        this.worker = undefined;
        reject(new Error(message));
      };
      const timer = setTimeout(
        () => fail('The operation timed out. Try a smaller query.'),
        op === 'retrieve' || op === 'mark' ? 5000 : 15000,
      );
      this.cancel = () => fail('Operation cancelled.');
      w.onerror = () =>
        fail(
          'SQLite could not start. Save a copy of your work, refresh the page and try again. If it still fails, check whether WebAssembly is permitted in this browser.',
        );
      w.onmessage = ({ data }) => {
        if (data.id !== id) return;
        finish();
        if (data.ok) {
          if (data.bytes)
            this.snapshot = { bytes: data.bytes, readOnly: data.readOnly };
          resolve(data);
        } else reject(new Error(data.error));
      };
      try {
        w.postMessage({ id, op, payload });
      } catch (error) {
        fail(error instanceof Error ? error.message : String(error));
      }
    });
  }
  async run(op: string, payload: unknown) {
    if (!this.worker && this.snapshot && op !== 'open')
      await this.request('open', this.snapshot);
    return this.request(op, payload);
  }
  dispose() {
    this.cancel?.();
    this.worker?.terminate();
    this.worker = undefined;
  }
}
export type Saved = { name: string; bytes: Uint8Array; updated: number };
async function store<T>(
  databaseName: string,
  mode: IDBTransactionMode,
  action: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(databaseName, 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore('projects', { keyPath: 'name' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = database.transaction('projects', mode);
      const req = action(tx.objectStore('projects'));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () =>
        reject(tx.error ?? new Error('Storage transaction failed.'));
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    database.close();
  }
}
// Guests who explicitly choose a temporary session should leave no
// personally recoverable IndexedDB files behind on a shared computer.
function temporaryStore(database: string) {
  const prefix = database + '.sqlite.';
  const read = (name: string): Saved | undefined => {
    const raw = sessionStorage.getItem(prefix + name);
    if (!raw) return;
    const { encoded, updated } = JSON.parse(raw);
    return {
      name,
      updated,
      bytes: Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)),
    };
  };
  return {
    listProjects: async () =>
      Object.keys(sessionStorage)
        .filter((k) => k.startsWith(prefix))
        .map((k) => read(k.slice(prefix.length))!),
    saveProject: async (
      name: string,
      bytes: Uint8Array,
      expected?: number | null,
    ) => {
      const previous = read(name);
      if (expected !== undefined && (previous?.updated ?? null) !== expected)
        throw Error('This database changed. Reopen it before saving.');
      let raw = '';
      for (let i = 0; i < bytes.length; i += 8192)
        raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
      sessionStorage.setItem(
        prefix + name,
        JSON.stringify({
          updated: Math.max(Date.now(), (previous?.updated ?? 0) + 1),
          encoded: btoa(raw),
        }),
      );
    },
    deleteProject: async (name: string) =>
      sessionStorage.removeItem(prefix + name),
  };
}
// Compare revisions inside the write transaction. An older SQL editor tab
// must never overwrite an insertion made by a form in a second tab.
export function studioStorage(database: string) {
  if (database.endsWith(':temporary')) return temporaryStore(database);
  return {
    listProjects: () => store<Saved[]>(database, 'readonly', (s) => s.getAll()),
    saveProject: (name: string, bytes: Uint8Array, expected?: number | null) =>
      store<Saved | undefined>(database, 'readwrite', (s) => {
        const req = s.get(name);
        req.onsuccess = () => {
          const last = req.result?.updated ?? null;
          if (expected !== undefined && expected !== last) {
            s.transaction.abort();
            return;
          }
          s.put({
            name,
            bytes,
            updated: Math.max(Date.now(), (last ?? 0) + 1),
          });
        };
        return req;
      }),
    deleteProject: (name: string) =>
      store(database, 'readwrite', (s) => s.delete(name)),
  };
}
