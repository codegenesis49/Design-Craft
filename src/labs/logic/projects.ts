// My Projects: circuits saved as structured data (components, wires,
// environment, challenge) so they can be reopened, shared with a teacher
// through an assignment and marked automatically. Kept in workspace storage.
import { useCallback, useState } from 'react';
import { useWorkspace } from '../../data/workspace';
import type { Circuit } from './model';
import type { EnvId } from './environments';

export type LogicProject = {
  id: string;
  name: string;
  circuit: Circuit;
  env: EnvId;
  challenge?: string;
  tested?: string[];
  updatedAt: string;
};

const KEY = 'itcraft.logiccraft.projects.v1';
const MAX = 60;

/** Checks stored or imported data before it is opened. */
export function validProject(p: unknown): p is LogicProject {
  if (!p || typeof p !== 'object') return false;
  const x = p as LogicProject;
  return (
    typeof x.id === 'string' &&
    typeof x.name === 'string' &&
    !!x.circuit &&
    Array.isArray(x.circuit.nodes) &&
    Array.isArray(x.circuit.wires) &&
    x.circuit.nodes.length <= 300 &&
    x.circuit.wires.length <= 600 &&
    x.circuit.nodes.every((n) => typeof n.id === 'string' && typeof n.type === 'string' && Number.isFinite(n.x) && Number.isFinite(n.y))
  );
}

export function useProjects() {
  const { storage } = useWorkspace();
  const read = (): LogicProject[] => {
    try {
      const v = JSON.parse(storage.getItem(KEY) ?? '[]');
      return Array.isArray(v) ? v.filter(validProject) : [];
    } catch {
      return [];
    }
  };
  const [projects, setProjects] = useState<LogicProject[]>(read);
  const write = useCallback(
    (list: LogicProject[]) => {
      setProjects(list);
      try {
        storage.setItem(KEY, JSON.stringify(list));
      } catch {
        /* storage full: keep in memory */
      }
    },
    [storage],
  );
  const save = useCallback(
    (p: Omit<LogicProject, 'updatedAt'>) => {
      const next = { ...p, updatedAt: new Date().toISOString() };
      const list = [next, ...read().filter((x) => x.id !== p.id)].slice(0, MAX);
      write(list);
      return next;
    },
    [write], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const remove = useCallback((id: string) => write(read().filter((x) => x.id !== id)), [write]); // eslint-disable-line react-hooks/exhaustive-deps
  const get = useCallback((id: string) => read().find((x) => x.id === id), []); // eslint-disable-line react-hooks/exhaustive-deps
  return { projects, save, remove, get };
}
