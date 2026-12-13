import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Thin wrapper over the shared Supabase tables (projects, project_artifacts).
 * Every lab talks to the cloud through this interface, so tests can use an
 * in-memory fake and RLS on the server does the access control.
 */
export type Lab = 'designcraft' | 'formcraft' | 'sqlcraft';
export interface ArtifactRow {
  id: string;
  project_id: string;
  kind: string;
  name: string;
  data: unknown;
  revision: number;
  updated_at: string;
}
export interface ProjectRow {
  id: string;
  title: string;
  template: string | null;
  created_at: string;
  updated_at: string;
  project_artifacts: ArtifactRow[];
}
export interface CloudApi {
  /** Projects that hold at least one artifact from this lab, with only those artifacts. */
  listProjects(lab: Lab): Promise<ProjectRow[]>;
  createProject(row: { id?: string; title: string; template?: string | null }): Promise<{ id: string }>;
  renameProject(id: string, title: string): Promise<void>;
  deleteProject(id: string): Promise<void>;
  createArtifact(row: { project_id: string; lab: Lab; kind: string; name: string; data: unknown }): Promise<{ id: string; revision: number }>;
  /** Returns the new revision, or null when the artifact changed elsewhere (or no longer exists). */
  updateArtifact(id: string, revision: number, patch: { name?: string; kind?: string; data?: unknown }): Promise<number | null>;
}

export class CloudError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

function check<T>(result: { data: T; error: { message: string; code?: string } | null }): T {
  if (result.error) throw new CloudError(result.error.message, result.error.code);
  return result.data;
}

export function supabaseCloud(client: SupabaseClient): CloudApi {
  return {
    async listProjects(lab) {
      return check(
        await client
          .from('projects')
          .select('id,title,template,created_at,updated_at,project_artifacts!inner(id,project_id,kind,name,data,revision,updated_at)')
          .eq('project_artifacts.lab', lab)
          .order('updated_at', { ascending: false }),
      ) as ProjectRow[];
    },
    async createProject(row) {
      return check(await client.from('projects').insert(row).select('id').single()) as { id: string };
    },
    async renameProject(id, title) {
      check(await client.from('projects').update({ title }).eq('id', id));
    },
    async deleteProject(id) {
      check(await client.from('projects').delete().eq('id', id));
    },
    async createArtifact(row) {
      return check(await client.from('project_artifacts').insert(row).select('id,revision').single()) as { id: string; revision: number };
    },
    async updateArtifact(id, revision, patch) {
      const rows = check(
        await client.from('project_artifacts').update(patch).eq('id', id).eq('revision', revision).select('revision'),
      ) as { revision: number }[];
      return rows.length ? rows[0].revision : null;
    },
  };
}

export const iso = (value: string) => new Date(value).toISOString();
export const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export type SyncState = { state: 'syncing' | 'saved' | 'offline' | 'error'; message: string };
export const syncEvent = 'itcraft-cloud-sync';
export const projectsChangedEvent = 'itcraft-projects-changed';
export function announce(state: SyncState) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent<SyncState>(syncEvent, { detail: state }));
}
export function failure(e: unknown): SyncState {
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    return { state: 'offline', message: 'You are offline. Changes are kept on this browser and will upload when you reconnect.' };
  const tooLarge = e instanceof CloudError && e.code === '23514';
  return {
    state: 'error',
    message: tooLarge
      ? 'A project is too large to save to your account (2 MB limit, often caused by images). Download it to keep a copy.'
      : 'Could not save to your account. Your work is kept on this browser; it will retry automatically.',
  };
}
