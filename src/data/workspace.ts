import { createContext, useContext } from 'react';
import { LocalStorageDataService } from './dataService';
import { ProjectStore } from './projects';

export function createWorkspace(userId?: string) {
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
  return {
    storage, lessons, projects: new ProjectStore(storage),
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

export const WorkspaceContext = createContext(createWorkspace());
export const useWorkspace = () => useContext(WorkspaceContext);
