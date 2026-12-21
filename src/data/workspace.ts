import { createContext, useContext } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { LocalStorageDataService } from './dataService';
import { ProjectStore, projectKey } from './projects';
import { supabaseCloud } from './cloud';
import { CloudProjectSync } from './cloudProjects';
import { CloudDatabaseSync } from './cloudDatabases';
import { studioStorage, type DatabaseStore } from './databaseStore';
import { formSync, formsKey, localFormStore } from './formStore';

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
  const api = userId && client && typeof client.from === 'function' ? supabaseCloud(client) : null;
  const cloud = api ? new CloudProjectSync(api, storage) : null;
  const database = prefix + 'itcraftlab-sqlcraft-v1';
  const databaseCloud = api ? new CloudDatabaseSync(api, studioStorage(database), storage) : null;
  // Bound functions: SQLCraft destructures these.
  const databases: DatabaseStore = databaseCloud ? {
    listProjects: () => databaseCloud.listProjects(),
    saveProject: (name, bytes) => databaseCloud.saveProject(name, bytes),
    deleteProject: name => databaseCloud.deleteProject(name),
  } : studioStorage(database);
  const projectStorage = cloud ? {
    ...storage,
    setItem(key: string, value: string) { storage.setItem(key, value); if (key === projectKey) cloud.schedule(); },
  } : storage;
  const formCloud = api ? new CloudDatabaseSync(api, localFormStore(storage), storage, 2000, formSync) : null;
  const forms: DatabaseStore = formCloud ? {
    listProjects: () => formCloud.listProjects(),
    saveProject: (name, bytes) => formCloud.saveProject(name, bytes),
    deleteProject: name => formCloud.deleteProject(name),
  } : localFormStore(storage);
  /** Upload everything pending. True when nothing is left only on this browser. */
  async function flushAll() {
    const results = await Promise.all([cloud?.flush(), databaseCloud?.flush(), formCloud?.flush()]);
    return results.every(r => r !== false);
  }
  /** Remove the account's cached copies from this browser (after flushAll succeeded). */
  function clearCaches() {
    cloud?.clearCache();
    databaseCloud?.clearCache();
    formCloud?.clearCache();
    if (formCloud) storage.removeItem(formsKey);
    if (databaseCloud) { try { indexedDB.deleteDatabase(database); } catch { /* Nothing cached. */ } }
  }
  return {
    flushAll, clearCaches, forms, formCloud,
    storage, lessons, projects: new ProjectStore(projectStorage), cloud,
    database, databases, databaseCloud,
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
