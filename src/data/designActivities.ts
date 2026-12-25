// DesignCraft's challenges and templates. They are kept in Supabase with the
// lessons, so nothing here has to be released to add or correct one.
import type { SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { useLearning } from '../learning/session';
import { analyseMap, validateMindmap } from '../logic/validateMindmap';
import { validateFlowchart } from '../logic/validateFlowchart';
import type { ArtifactData, CheckResult, MindMapType, ModuleId } from '../types';
import { validArtifact } from './projects';

export type DesignActivity = {
  id: string;
  kind: 'challenge' | 'template';
  tool: ModuleId;
  map_type?: MindMapType | null;
  title: string;
  brief: string;
  tasks: string[];
  /** What a finished design contains. `kind` can name several: "nav|breadcrumb". */
  needs: { kind: string; min: number; label: string }[];
  /** Where the design begins. null is a blank canvas. */
  start: ArtifactData | null;
  /** The part of the curriculum that teaches it. */
  lesson: { unit: string; spec: string; section: string };
  level: number;
  minutes: number;
  status: 'draft' | 'published';
  version: number;
};

const kept = new WeakMap<SupabaseClient, Promise<DesignActivity[]>>();
export const forgetDesigns = (client: SupabaseClient) => void kept.delete(client);
export function designActivities(client: SupabaseClient | null): Promise<DesignActivity[]> {
  if (!client) return Promise.resolve([]);
  const old = kept.get(client);
  if (old) return old;
  const job = Promise.resolve(client.rpc('design_activities')).then(({ data, error }) => {
    if (error) throw error;
    return ((data ?? []) as DesignActivity[]).filter((a) => a.start === null || validArtifact(a.start));
  });
  kept.set(client, job);
  job.catch(() => kept.delete(client));
  return job;
}
export function useDesignActivities() {
  const { client } = useLearning();
  const [got, setGot] = useState<{ list: DesignActivity[]; state: 'loading' | 'ready' | 'failed' }>({ list: [], state: 'loading' });
  useEffect(() => {
    let live = true;
    designActivities(client).then((list) => live && setGot({ list, state: 'ready' }), () => live && setGot({ list: [], state: 'failed' }));
    return () => {
      live = false;
    };
  }, [client]);
  return got;
}

/** Checks a design against what its challenge asks for. The hospital project has its own checklists. */
export function checkDesign(a: Pick<DesignActivity, 'tool' | 'needs' | 'map_type'>, art: ArtifactData | null): CheckResult[] {
  const design = art ?? { nodes: [], edges: [] };
  const kinds: string[] =
    a.tool === 'mindmap' ? (({ mains, subs }) => [...mains.map(() => 'main'), ...subs.map(() => 'sub')])(analyseMap(design))
      : design.nodes.map((n) => String(a.tool === 'flowchart' ? n.data.symbol : n.data.kind));
  const needs = a.needs.map((n, i): CheckResult => {
    const have = kinds.filter((k) => n.kind.split('|').includes(k)).length;
    return { id: 'need-' + i, label: n.label, status: have >= n.min ? 'pass' : 'fail', message: have >= n.min ? 'Included.' : have ? `You have ${have}. Add ${n.min - have} more.` : 'Not added yet.' };
  });
  const shape =
    a.tool === 'mindmap' ? validateMindmap(design, a.map_type ?? 'library').filter((r) => ['central', 'connected', 'keywords', 'empty'].includes(r.id))
      : a.tool === 'flowchart' ? validateFlowchart(design).filter((r) => r.id !== 'brief') : [];
  return [...needs, ...shape];
}
export const passed = (r: CheckResult[]) => r.length > 0 && r.every((x) => x.status !== 'fail');
