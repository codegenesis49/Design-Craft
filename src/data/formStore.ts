import type { KVStore } from './dataService';
import type { DatabaseStore, Saved } from './databaseStore';
import type { NamedSyncOptions } from './cloudDatabases';

/**
 * FormCraft forms, stored by name as JSON snapshots from the studio's
 * save/load bridge. Guests keep them in browser storage; for signed-in users
 * this is the cache behind CloudDatabaseSync.
 */
export const formsKey = 'formcraft.forms.v1';
export const formSyncKey = 'formcraft.cloud.v1';
type Items = Record<string, { json: string; updated: number }>;
const utf8 = { enc: new TextEncoder(), dec: new TextDecoder() };
export const snapshotBytes = (snapshot: unknown) => utf8.enc.encode(JSON.stringify(snapshot));
export function bytesSnapshot(bytes: Uint8Array): unknown {
  try { return JSON.parse(utf8.dec.decode(bytes)); } catch { return null; }
}
export function validSnapshot(s: unknown): boolean {
  const v = s as { format?: unknown; version?: unknown; fields?: unknown };
  return !!v && v.format === 'formcraft' && v.version === 1 && Array.isArray(v.fields);
}

export function localFormStore(storage: KVStore): DatabaseStore {
  const read = (): Items => {
    try {
      const v = JSON.parse(storage.getItem(formsKey) ?? 'null');
      if (v?.version === 1 && v.items && typeof v.items === 'object') return v.items;
    } catch { /* Treated as empty; the raw value is left in place. */ }
    return {};
  };
  const write = (items: Items) => storage.setItem(formsKey, JSON.stringify({ version: 1, items }));
  return {
    async listProjects(): Promise<Saved[]> {
      return Object.entries(read()).map(([name, v]) => ({ name, bytes: utf8.enc.encode(v.json), updated: v.updated }));
    },
    async saveProject(name, bytes, updated = Date.now()) {
      const items = read();
      items[name] = { json: utf8.dec.decode(bytes), updated };
      write(items);
    },
    async deleteProject(name) {
      const items = read();
      delete items[name];
      write(items);
    },
  };
}

export const formSync: NamedSyncOptions = {
  lab: 'formcraft',
  kind: 'form',
  metaKey: formSyncKey,
  noun: 'Forms',
  toData: bytes => bytesSnapshot(bytes),
  fromData: data => (validSnapshot(data) ? snapshotBytes(data) : null),
};
