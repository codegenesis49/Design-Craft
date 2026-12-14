import { createContext, useContext } from 'react';
import { LocalStorageDataService } from './dataService';
import { ProjectStore } from './projects';

export function createWorkspace(userId?: string, temporary = false) {
  const prefix = userId ? 'itcraft.user.' + userId + ':' : '';
  const backing = () => (temporary ? sessionStorage : localStorage);
  const storage = {
    getItem(key: string) {
      return backing().getItem(prefix + key);
    },
    setItem(key: string, value: string) {
      backing().setItem(prefix + key, value);
    },
    removeItem(key: string) {
      backing().removeItem(prefix + key);
    },
  };
  const lessons = new LocalStorageDataService({
    ...storage,
    getItem(key) {
      try {
        return storage.getItem(key);
      } catch {
        return null;
      }
    },
  });
  return {
    clearTemporary() {
      if (temporary)
        Object.keys(sessionStorage)
          .filter((k) => k.startsWith(prefix))
          .forEach((k) => sessionStorage.removeItem(k));
    },
    storage,
    lessons,
    projects: new ProjectStore(storage),
    database:
      prefix + 'itcraftlab-sqlcraft-v1' + (temporary ? ':temporary' : ''),
    backupRecords() {
      const raw: Record<string, string> = {};
      for (let i = 0; i < backing().length; i++) {
        const key = backing().key(i);
        if (key?.startsWith(prefix + 'designcraft.')) {
          raw[key.slice(prefix.length)] = backing().getItem(key)!;
        }
      }
      return raw;
    },
  };
}

export const WorkspaceContext = createContext(createWorkspace());
export const useWorkspace = () => useContext(WorkspaceContext);
