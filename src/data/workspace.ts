import { createContext, useContext } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { LocalStorageDataService } from './dataService';
import { ProjectStore, projectKey } from './projects';
import { supabaseCloud } from './cloud';
import { CloudProjectSync } from './cloudProjects';

export function createWorkspace(userId?: string, client?: SupabaseClient | null) {
  const prefix = userId ? 'itcraft.user.' + userId + ':' : '';
  const storage = {
    getItem(key: string) { return localStorage.getItem(prefix + key); },
    setItem(key: string, value: string) { localStorage.setItem(prefix + key, value); },
    removeItem(key: string) { localStorage.removeItem(prefix + key); },
  };
  const lessons = new LocalStorageDataService({
    ...storage,
    getItem(key) {
      try { return storage.getItem(key); } catch { return null; }
    },
  });
  // Signed-in users: the browser copy is a cache and Supabase is the source of
  // truth. Guests keep browser-only storage.
  const cloud = userId && client && typeof client.from === 'function'
    ? new CloudProjectSync(supabaseCloud(client), storage)
    : null;
  const projectStorage = cloud ? {
    ...storage,
    setItem(key: string, value: string) { storage.setItem(key, value); if (key === projectKey) cloud.schedule(); },
  } : storage;
  return {
    storage, lessons, projects: new ProjectStore(projectStorage), cloud,
    database: prefix + 'itcraftlab-sqlcraft-v1',
    backupRecords() {
      const raw: Record<string, string> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(prefix + 'designcraft.')) {
          raw[key.slice(prefix.length)] = localStorage.getItem(key)!;
        }
      }
      return raw;
    },
  };
}

export type Workspace = ReturnType<typeof createWorkspace>;
export const WorkspaceContext = createContext<Workspace>(createWorkspace());
export const useWorkspace = () => useContext(WorkspaceContext);
