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
};
export class StudioEngine {
  private worker?: Worker;
  private counter = 0;
  private active = false;
  private cancel?: () => void;
  private snapshot?: Uint8Array;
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
          'SQLite could not start. Check whether WebAssembly is permitted in this browser.',
        );
      w.onmessage = ({ data }) => {
        if (data.id !== id) return;
        finish();
        if (data.ok) {
          if (data.bytes) this.snapshot = data.bytes;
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
      await this.request('open', {
        bytes: this.snapshot,
        readOnly: op === 'retrieve' || op === 'mark',
      });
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
export function studioStorage(database: string) {
  return {
    listProjects: () => store<Saved[]>(database, 'readonly', s => s.getAll()),
    saveProject: (name: string, bytes: Uint8Array) =>
      store(database, 'readwrite', s => s.put({ name, bytes, updated: Date.now() })),
    deleteProject: (name: string) => store(database, 'readwrite', s => s.delete(name)),
  };
}
