import { CloudApi, Lab, ProjectRow, announce, failure } from './cloud';
import { KVStore } from './dataService';
import type { DatabaseStore, Saved } from './databaseStore';

/**
 * Saves a signed-in user's SQLCraft Database Studio files to Supabase.
 *
 * Each database is one project with a `sqlcraft` / `database` artifact that
 * holds the SQLite file as base64. Student SQL still only runs in the
 * browser's sql.js worker: the cloud just stores the bytes. IndexedDB stays
 * as the working cache; the account is the source of truth.
 */
export const sqlSyncKey = 'sqlcraft.cloud.v1';
interface Link { cloudId: string; artifactId: string; revision: number }
interface Meta { version: 1; items: Record<string, Link>; dirty: Record<string, number>; deleted: string[] }
export interface DatabaseArtifact { format: 'sqlite'; encoding: 'base64'; bytes: string }

export function encode(bytes: Uint8Array): DatabaseArtifact {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { format: 'sqlite', encoding: 'base64', bytes: btoa(s) };
}
export function decode(data: unknown): Uint8Array | null {
  const d = data as DatabaseArtifact;
  if (!d || d.format !== 'sqlite' || d.encoding !== 'base64' || typeof d.bytes !== 'string') return null;
  try {
    const s = atob(d.bytes);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  } catch { return null; }
}

/** What differs between labs that save named items (SQLCraft databases, FormCraft forms). */
export interface NamedSyncOptions {
  lab: Lab;
  kind: string;
  metaKey: string;
  noun: string;
  toData(bytes: Uint8Array): unknown;
  fromData(data: unknown): Uint8Array | null;
}
export const sqliteSync: NamedSyncOptions = { lab: 'sqlcraft', kind: 'database', metaKey: sqlSyncKey, noun: 'Databases', toData: encode, fromData: decode };

let stamp = 0;
export class CloudDatabaseSync implements DatabaseStore {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private queue: Promise<boolean> = Promise.resolve(true);
  private pulled: Promise<boolean> | null = null;
  constructor(private api: CloudApi, private local: DatabaseStore, private storage: KVStore, private delay = 2000, private opts: NamedSyncOptions = sqliteSync) {}

  private meta(): Meta {
    try {
      const m = JSON.parse(this.storage.getItem(this.opts.metaKey) ?? 'null');
      if (m?.version === 1 && m.items && m.dirty && Array.isArray(m.deleted)) return m;
    } catch { /* Rebuilt below. */ }
    return { version: 1, items: {}, dirty: {}, deleted: [] };
  }
  private save(m: Meta) { this.storage.setItem(this.opts.metaKey, JSON.stringify(m)); }
  private run(task: () => Promise<boolean>) {
    this.queue = this.queue.then(task, task);
    return this.queue;
  }
  private markDirty(name: string) {
    const m = this.meta();
    m.dirty[name] = ++stamp + Date.now();
    this.save(m);
  }

  /** Databases changed on this browser that have not reached the account. */
  pending() { const m = this.meta(); return Object.keys(m.dirty).length + m.deleted.length; }

  async listProjects() {
    if (!this.pulled) this.pulled = this.sync();
    await this.pulled;
    return this.local.listProjects();
  }
  async saveProject(name: string, bytes: Uint8Array) {
    await this.local.saveProject(name, bytes);
    this.markDirty(name);
    this.schedule();
  }
  async deleteProject(name: string) {
    await this.local.deleteProject(name);
    const m = this.meta();
    const l = m.items[name];
    if (l) m.deleted.push(l.cloudId);
    delete m.items[name];
    delete m.dirty[name];
    this.save(m);
    this.schedule();
  }
  schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.push(); }, this.delay);
  }
  sync() { return this.run(async () => (await this.doPull()) && this.doPush()); }
  push() { return this.run(() => this.doPush()); }
  async flush() {
    clearTimeout(this.timer);
    await this.push();
    return this.pending() === 0;
  }
  clearCache() {
    clearTimeout(this.timer);
    this.storage.removeItem(this.opts.metaKey);
  }

  private async doPull(): Promise<boolean> {
    let rows: ProjectRow[];
    try {
      rows = await this.api.listProjects(this.opts.lab);
    } catch (e) {
      announce(failure(e));
      return false;
    }
    try {
      const local = await this.local.listProjects();
      const m = this.meta();
      const names = new Set(local.map(s => s.name));
      const remote = new Map(rows.map(r => [r.id, r]));
      const unique = (base: string) => { let n = base, i = 2; while (names.has(n)) n = `${base} (${i++})`; names.add(n); return n; };
      for (const item of local) {
        const l = m.items[item.name];
        if (!l) { m.dirty[item.name] ??= ++stamp; continue; } // Never uploaded.
        const row = remote.get(l.cloudId);
        remote.delete(l.cloudId);
        const dirty = item.name in m.dirty;
        if (!row) {
          // Deleted on another device. Keep it only if changed here since.
          delete m.items[item.name];
          if (!dirty) { await this.local.deleteProject(item.name); names.delete(item.name); }
          continue;
        }
        const a = row.project_artifacts[0];
        if (a.revision === l.revision) continue;
        const bytes = this.opts.fromData(a.data);
        if (!bytes) continue;
        if (dirty) {
          const copy = unique(`${item.name} (this device)`);
          await this.local.saveProject(copy, item.bytes, item.updated);
          m.dirty[copy] = ++stamp;
          delete m.dirty[item.name];
        }
        await this.local.saveProject(item.name, bytes, Date.parse(a.updated_at));
        m.items[item.name] = { cloudId: row.id, artifactId: a.id, revision: a.revision };
      }
      for (const row of remote.values()) {
        const a = row.project_artifacts[0];
        const bytes = this.opts.fromData(a.data);
        if (!bytes) continue;
        const name = unique(a.name);
        await this.local.saveProject(name, bytes, Date.parse(a.updated_at));
        m.items[name] = { cloudId: row.id, artifactId: a.id, revision: a.revision };
      }
      this.save(m);
      return true;
    } catch (e) {
      announce(failure(e));
      return false;
    }
  }

  private async doPush(): Promise<boolean> {
    const start = this.meta();
    if (!Object.keys(start.dirty).length && !start.deleted.length) return true;
    announce({ state: 'syncing', message: `Saving ${this.opts.noun.toLowerCase()} to your account…` });
    try {
      for (const cloudId of [...start.deleted]) {
        await this.api.deleteProject(cloudId);
        const m = this.meta();
        m.deleted = m.deleted.filter(id => id !== cloudId);
        this.save(m);
      }
      const local = new Map((await this.local.listProjects()).map(s => [s.name, s]));
      for (const [name, mark] of Object.entries(start.dirty)) {
        const item: Saved | undefined = local.get(name);
        const m = this.meta();
        if (!item) { if (m.dirty[name] === mark) delete m.dirty[name]; this.save(m); continue; }
        const data = this.opts.toData(item.bytes);
        const l = m.items[name];
        let link: Link;
        if (l) {
          const revision = await this.api.updateArtifact(l.artifactId, l.revision, { data });
          if (revision === null) {
            // Changed on another device: pulling keeps both versions.
            return (await this.doPull()) && this.doPush();
          }
          link = { ...l, revision };
        } else {
          const title = name.slice(0, 160) || 'Untitled';
          const { id } = await this.api.createProject({ title });
          const a = await this.api.createArtifact({ project_id: id, lab: this.opts.lab, kind: this.opts.kind, name: title, data });
          link = { cloudId: id, artifactId: a.id, revision: a.revision };
        }
        const after = this.meta();
        after.items[name] = link;
        if (after.dirty[name] === mark) delete after.dirty[name];
        this.save(after);
      }
    } catch (e) {
      announce(failure(e));
      return false;
    }
    announce({ state: 'saved', message: `${this.opts.noun} saved to your account.` });
    return true;
  }
}
