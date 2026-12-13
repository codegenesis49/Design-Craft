import { CloudApi, CloudError, Lab, ProjectRow } from '../../data/cloud';

/** In-memory stand-in for the Supabase tables, scoped to one user (as RLS would). */
export function fakeCloud() {
  let clock = Date.parse('2026-12-01T00:00:00Z');
  const now = () => new Date((clock += 1000)).toISOString();
  const projects = new Map<string, { id: string; title: string; template: string | null; created_at: string; updated_at: string }>();
  const artifacts = new Map<string, { id: string; project_id: string; lab: Lab; kind: string; name: string; data: unknown; revision: number; updated_at: string }>();
  let offline = false;
  const guard = () => { if (offline) throw new CloudError('Failed to fetch'); };
  const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
  const api: CloudApi = {
    async listProjects(lab) {
      guard();
      return [...projects.values()].map(p => ({ ...p, project_artifacts: [...artifacts.values()].filter(a => a.project_id === p.id && a.lab === lab).map(({ lab: _lab, ...a }) => copy(a)) }))
        .filter(p => p.project_artifacts.length) as ProjectRow[];
    },
    async createProject(row) {
      guard();
      const id = row.id ?? crypto.randomUUID();
      if (projects.has(id)) throw new CloudError('duplicate key', '23505');
      projects.set(id, { id, title: row.title, template: row.template ?? null, created_at: now(), updated_at: now() });
      return { id };
    },
    async renameProject(id, title) { guard(); const p = projects.get(id); if (p) { p.title = title; p.updated_at = now(); } },
    async deleteProject(id) {
      guard();
      projects.delete(id);
      for (const [k, a] of artifacts) if (a.project_id === id) artifacts.delete(k);
    },
    async createArtifact(row) {
      guard();
      if (!projects.has(row.project_id)) throw new CloudError('fk', '23503');
      const id = crypto.randomUUID();
      artifacts.set(id, { id, ...copy(row), revision: 1, updated_at: now() });
      return { id, revision: 1 };
    },
    async updateArtifact(id, revision, patch) {
      guard();
      const a = artifacts.get(id);
      if (!a || a.revision !== revision) return null;
      Object.assign(a, copy(patch), { revision: a.revision + 1, updated_at: now() });
      return a.revision;
    },
  };
  return { api, projects, artifacts, setOffline(v: boolean) { offline = v; } };
}
