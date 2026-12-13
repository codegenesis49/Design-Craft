import { describe, expect, it } from 'vitest';
import { MemoryStore } from '../data/dataService';
import { CloudDatabaseSync, decode, encode } from '../data/cloudDatabases';
import type { DatabaseStore, Saved } from '../data/databaseStore';
import { fakeCloud } from './helpers/fakeCloud';

function memoryDatabases(): DatabaseStore & { items: Map<string, Saved> } {
  const items = new Map<string, Saved>();
  return {
    items,
    async listProjects() { return [...items.values()].map(s => ({ ...s })); },
    async saveProject(name, bytes, updated = Date.now()) { items.set(name, { name, bytes, updated }); },
    async deleteProject(name) { items.delete(name); },
  };
}
function device(api: ReturnType<typeof fakeCloud>['api']) {
  const local = memoryDatabases();
  return { local, sync: new CloudDatabaseSync(api, local, new MemoryStore(), 0) };
}
const bytes = (...v: number[]) => new Uint8Array(v);

describe('cloud SQLCraft databases', () => {
  it('round-trips SQLite bytes through base64', () => {
    const big = new Uint8Array(100_000).map((_, i) => i % 256);
    expect(decode(encode(big))).toEqual(big);
    expect(decode({ format: 'other' })).toBeNull();
  });

  it('uploads a database and resumes it on another device', async () => {
    const cloud = fakeCloud();
    const a = device(cloud.api), b = device(cloud.api);
    await a.sync.listProjects();
    await a.sync.saveProject('MusicDB', bytes(1, 2, 3));
    expect(await a.sync.flush()).toBe(true);
    expect([...cloud.artifacts.values()][0]).toMatchObject({ lab: 'sqlcraft', kind: 'database', name: 'MusicDB' });
    const onB = await b.sync.listProjects();
    expect(onB.map(s => s.name)).toEqual(['MusicDB']);
    expect(onB[0].bytes).toEqual(bytes(1, 2, 3));
    await b.sync.saveProject('MusicDB', bytes(9));
    await b.sync.flush();
    await a.sync.sync();
    expect(a.local.items.get('MusicDB')?.bytes).toEqual(bytes(9));
  });

  it('propagates deletes and keeps both copies after a two-device conflict', async () => {
    const cloud = fakeCloud();
    const a = device(cloud.api), b = device(cloud.api);
    await a.sync.saveProject('Shared', bytes(1));
    await a.sync.saveProject('Old', bytes(2));
    await a.sync.flush();
    await b.sync.listProjects();
    await b.sync.deleteProject('Old');
    await b.sync.saveProject('Shared', bytes(3));
    await b.sync.flush();
    await a.sync.saveProject('Shared', bytes(4));
    expect(await a.sync.flush()).toBe(true);
    expect([...a.local.items.keys()].sort()).toEqual(['Shared', 'Shared (this device)']);
    expect(a.local.items.get('Shared')?.bytes).toEqual(bytes(3));
    expect(a.local.items.get('Shared (this device)')?.bytes).toEqual(bytes(4));
    expect(cloud.projects.size).toBe(2);
  });

  it('keeps unsaved databases pending while offline', async () => {
    const cloud = fakeCloud();
    const a = device(cloud.api);
    cloud.setOffline(true);
    await a.sync.saveProject('Offline', bytes(5));
    expect(await a.sync.flush()).toBe(false);
    expect(a.sync.pending()).toBe(1);
    cloud.setOffline(false);
    expect(await a.sync.flush()).toBe(true);
    expect(a.sync.pending()).toBe(0);
  });
});
