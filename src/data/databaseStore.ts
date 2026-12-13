/** Browser (IndexedDB) storage for SQLCraft Database Studio files. */
export type Saved = { name: string; bytes: Uint8Array; updated: number };
export interface DatabaseStore {
  listProjects(): Promise<Saved[]>;
  saveProject(name: string, bytes: Uint8Array, updated?: number): Promise<unknown>;
  deleteProject(name: string): Promise<unknown>;
}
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
export function studioStorage(database: string): DatabaseStore {
  return {
    listProjects: () => store<Saved[]>(database, 'readonly', s => s.getAll()),
    saveProject: (name: string, bytes: Uint8Array, updated = Date.now()) =>
      store(database, 'readwrite', s => s.put({ name, bytes, updated })),
    deleteProject: (name: string) => store(database, 'readwrite', s => s.delete(name)),
  };
}
