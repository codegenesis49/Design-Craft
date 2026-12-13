import { CloudApi, CloudError, ProjectRow, announce, failure, iso, isUuid, projectsChangedEvent } from './cloud';
import { KVStore } from './dataService';
import { Project, projectKey, validProject } from './projects';

/**
 * Keeps a signed-in user's DesignCraft projects in Supabase.
 *
 * The existing synchronous ProjectStore keeps working on a per-user browser
 * cache, so the editors are unchanged. This class makes the cloud the source
 * of truth: pull() replaces the cache with the account's projects, and every
 * cache write schedules push(). If the same project changed on two devices,
 * both versions are kept (the local one as a "(this device)" copy).
 */
export const syncKey = 'designcraft.cloud.v1';
interface Link { cloudId: string; artifactId: string; revision: number; updatedAt: string }
interface Meta { version: 1; items: Record<string, Link> }
interface Collection { version: 1; projects: Project[]; migrated: string[] }

export class CloudProjectSync {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private queue: Promise<boolean> = Promise.resolve(true);
  constructor(private api: CloudApi, private storage: KVStore, private delay = 1200) {}

  private collection(): Collection {
    const raw = this.storage.getItem(projectKey);
    if (!raw) return { version: 1, projects: [], migrated: [] };
    const c = JSON.parse(raw);
    if (c.version !== 1 || !Array.isArray(c.projects) || !c.projects.every(validProject))
      throw new Error('Project data on this browser could not be read. It has not been replaced.');
    return c;
  }
  private meta(): Meta {
    try {
      const m = JSON.parse(this.storage.getItem(syncKey) ?? 'null');
      if (m?.version === 1 && m.items && typeof m.items === 'object') return m;
    } catch { /* Rebuilt below; the cloud still holds the data. */ }
    return { version: 1, items: {} };
  }
  private saveMeta(m: Meta) { this.storage.setItem(syncKey, JSON.stringify(m)); }

  /** Projects edited on this browser that have not reached the account yet. */
  unsynced(): number {
    const m = this.meta();
    const local = this.collection().projects;
    const ids = new Set(local.map(p => p.id));
    return local.filter(p => m.items[p.id]?.updatedAt !== p.updatedAt).length
      + Object.keys(m.items).filter(id => !ids.has(id)).length;
  }

  private run(task: () => Promise<boolean>) {
    this.queue = this.queue.then(task, task);
    return this.queue;
  }

  schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.push(); }, this.delay);
  }

  /** Download the account's projects and merge them into the browser cache. */
  pull() { return this.run(() => this.doPull()); }
  /** Upload changed, new and deleted projects. */
  push() { return this.run(() => this.doPush()); }
  /** Pull then push: used on sign-in and when the tab becomes visible again. */
  sync() { return this.run(async () => (await this.doPull()) && this.doPush()); }
  /** Upload anything pending now. Resolves true when nothing is left unsynced. */
  async flush() {
    clearTimeout(this.timer);
    await this.push();
    try { return this.unsynced() === 0; } catch { return false; }
  }
  clearCache() {
    clearTimeout(this.timer);
    this.storage.removeItem(projectKey);
    this.storage.removeItem(syncKey);
  }

  private async doPull(): Promise<boolean> {
    let rows: ProjectRow[];
    try {
      rows = await this.api.listProjects('designcraft');
    } catch (e) {
      announce(failure(e));
      return false;
    }
    const c = this.collection();
    const meta = this.meta();
    const remote = new Map(rows.map(r => [r.id, r]));
    const next: Project[] = [];
    let skipped = 0;
    const toLocal = (row: ProjectRow, id: string): Project | null => {
      const a = row.project_artifacts[0];
      const p = { id, name: row.title, tool: a.kind, createdAt: iso(row.created_at), updatedAt: iso(a.updated_at > row.updated_at ? a.updated_at : row.updated_at), record: a.data };
      if (validProject(p)) return p;
      skipped++;
      return null;
    };
    const link = (localId: string, row: ProjectRow, p: Project) => {
      const a = row.project_artifacts[0];
      meta.items[localId] = { cloudId: row.id, artifactId: a.id, revision: a.revision, updatedAt: p.updatedAt };
    };
    for (const p of c.projects) {
      const l = meta.items[p.id];
      if (!l) { next.push(p); continue; } // Never uploaded: push() will add it.
      const row = remote.get(l.cloudId);
      remote.delete(l.cloudId);
      const dirty = l.updatedAt !== p.updatedAt;
      if (!row) {
        // Deleted on another device. Keep it only if it was edited here since.
        delete meta.items[p.id];
        if (dirty) next.push(p);
        continue;
      }
      if (row.project_artifacts[0].revision === l.revision && row.title === p.name) { next.push(p); continue; }
      const fresh = toLocal(row, p.id);
      if (!fresh) { next.push(p); continue; }
      next.push(fresh);
      link(p.id, row, fresh);
      if (dirty) next.push({ ...p, id: crypto.randomUUID(), name: `${p.name.slice(0, 145)} (this device)` });
    }
    for (const row of remote.values()) {
      const fresh = toLocal(row, row.id);
      if (!fresh) continue;
      next.push(fresh);
      link(row.id, row, fresh);
    }
    // Re-read so edits made during the download are not lost.
    const latest = this.collection();
    const changedMeanwhile = latest.projects.filter(p => !c.projects.some(o => o.id === p.id && o.updatedAt === p.updatedAt));
    const merged = next.filter(p => !changedMeanwhile.some(x => x.id === p.id)).concat(changedMeanwhile);
    this.storage.setItem(projectKey, JSON.stringify({ ...latest, projects: merged }));
    this.saveMeta(meta);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(projectsChangedEvent));
    if (skipped) announce({ state: 'error', message: `${skipped} saved project(s) could not be read by this version and were left unchanged in your account.` });
    else announce({ state: 'saved', message: 'Projects are up to date with your account.' });
    return true;
  }

  private async doPush(): Promise<boolean> {
    let c: Collection;
    try { c = this.collection(); } catch { return false; }
    const meta = this.meta();
    const ids = new Set(c.projects.map(p => p.id));
    const pending = c.projects.filter(p => meta.items[p.id]?.updatedAt !== p.updatedAt);
    const removed = Object.keys(meta.items).filter(id => !ids.has(id));
    if (!pending.length && !removed.length) return true;
    announce({ state: 'syncing', message: 'Saving to your account…' });
    try {
      for (const id of removed) {
        await this.api.deleteProject(meta.items[id].cloudId);
        delete meta.items[id];
        this.saveMeta(meta);
      }
      for (const p of pending) {
        const l = meta.items[p.id];
        if (!l) {
          let cloudId = isUuid(p.id) ? p.id : crypto.randomUUID();
          try {
            await this.api.createProject({ id: cloudId, title: p.name });
          } catch (e) {
            if (!(e instanceof CloudError && e.code === '23505')) throw e;
            cloudId = crypto.randomUUID();
            await this.api.createProject({ id: cloudId, title: p.name });
          }
          const a = await this.api.createArtifact({ project_id: cloudId, lab: 'designcraft', kind: p.tool, name: p.name, data: p.record });
          meta.items[p.id] = { cloudId, artifactId: a.id, revision: a.revision, updatedAt: p.updatedAt };
        } else {
          await this.api.renameProject(l.cloudId, p.name);
          const revision = await this.api.updateArtifact(l.artifactId, l.revision, { name: p.name, kind: p.tool, data: p.record });
          if (revision === null) {
            // Changed on another device: pull keeps both versions.
            this.saveMeta(meta);
            return (await this.doPull()) && this.doPush();
          }
          meta.items[p.id] = { ...l, revision, updatedAt: p.updatedAt };
        }
        this.saveMeta(meta);
      }
    } catch (e) {
      this.saveMeta(meta);
      announce(failure(e));
      return false;
    }
    announce({ state: 'saved', message: 'Saved to your account.' });
    return true;
  }
}
