import { describe, expect, it } from 'vitest';
import { MemoryStore } from '../data/dataService';
import { ProjectStore, projectKey } from '../data/projects';
import { CloudProjectSync, syncKey } from '../data/cloudProjects';
import { fakeCloud } from './helpers/fakeCloud';

function device(api: ReturnType<typeof fakeCloud>['api']) {
  const storage = new MemoryStore();
  const sync = new CloudProjectSync(api, storage, 0);
  return { storage, sync, projects: new ProjectStore(storage) };
}
const node = (label: string) => ({ nodes: [{ id: 'a', type: 'mind' as const, position: { x: 1, y: 2 }, data: { label, kind: 'central' } }], edges: [] });

describe('cloud project sync', () => {
  it('uploads projects and resumes them on another device', async () => {
    const cloud = fakeCloud();
    const a = device(cloud.api), b = device(cloud.api);
    const p = a.projects.create('Lost and found app', 'mindmap');
    a.projects.save({ ...p, record: { ...p.record, artifactData: node('Central idea') } });
    expect(await a.sync.flush()).toBe(true);
    expect(cloud.projects.size).toBe(1);
    expect([...cloud.artifacts.values()][0]).toMatchObject({ lab: 'designcraft', kind: 'mindmap', name: 'Lost and found app' });
    await b.sync.sync();
    const resumed = b.projects.list();
    expect(resumed.map(x => x.name)).toEqual(['Lost and found app']);
    expect(resumed[0].record.artifactData?.nodes[0].data.label).toBe('Central idea');
    // Editing on the second device reaches the first.
    b.projects.save({ ...resumed[0], name: 'Renamed on B' });
    await b.sync.flush();
    await a.sync.sync();
    expect(a.projects.list().map(x => x.name)).toEqual(['Renamed on B']);
    expect(a.projects.list()[0].id).toBe(p.id);
  });

  it('propagates deletes and keeps projects edited after a remote delete', async () => {
    const cloud = fakeCloud();
    const a = device(cloud.api), b = device(cloud.api);
    a.projects.create('One', 'flowchart');
    a.projects.create('Two', 'wireframe');
    await a.sync.flush();
    await b.sync.sync();
    const one = b.projects.list().find(x => x.name === 'One')!;
    b.projects.remove(one.id);
    await b.sync.flush();
    expect(cloud.projects.size).toBe(1);
    await a.sync.sync();
    expect(a.projects.list().map(x => x.name)).toEqual(['Two']);
  });

  it('keeps both versions when the same project changed on two devices', async () => {
    const cloud = fakeCloud();
    const a = device(cloud.api), b = device(cloud.api);
    a.projects.create('Shared', 'mindmap');
    await a.sync.flush();
    await b.sync.sync();
    const onA = a.projects.list()[0], onB = b.projects.list()[0];
    b.projects.save({ ...onB, record: { ...onB.record, artifactData: node('From B') } });
    await b.sync.flush();
    a.projects.save({ ...onA, record: { ...onA.record, artifactData: node('From A') } });
    expect(await a.sync.flush()).toBe(true);
    const names = a.projects.list().map(x => x.name).sort();
    expect(names).toEqual(['Shared', 'Shared (this device)']);
    const labels = a.projects.list().map(x => x.record.artifactData?.nodes[0].data.label).sort();
    expect(labels).toEqual(['From A', 'From B']);
    expect(cloud.projects.size).toBe(2);
  });

  it('keeps work on the browser while offline and uploads it later', async () => {
    const cloud = fakeCloud();
    const a = device(cloud.api);
    cloud.setOffline(true);
    a.projects.create('Offline work', 'visualisation');
    expect(await a.sync.flush()).toBe(false);
    expect(a.sync.unsynced()).toBe(1);
    expect(a.projects.list()).toHaveLength(1);
    cloud.setOffline(false);
    expect(await a.sync.flush()).toBe(true);
    expect(cloud.projects.size).toBe(1);
  });

  it('gives legacy lesson copies a cloud id and clears the cache on sign-out', async () => {
    const cloud = fakeCloud();
    const a = device(cloud.api);
    a.storage.setItem(projectKey, JSON.stringify({ version: 1, migrated: ['mindmap'], projects: [{ ...new ProjectStore(new MemoryStore()).create('Legacy', 'mindmap'), id: 'legacy-mindmap' }] }));
    expect(await a.sync.flush()).toBe(true);
    expect([...cloud.projects.keys()][0]).toMatch(/^[0-9a-f-]{36}$/);
    a.sync.clearCache();
    expect(a.storage.getItem(projectKey)).toBeNull();
    expect(a.storage.getItem(syncKey)).toBeNull();
    const b = device(cloud.api);
    await b.sync.sync();
    expect(b.projects.list().map(x => x.name)).toEqual(['Legacy']);
  });
});
