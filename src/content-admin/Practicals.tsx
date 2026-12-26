// DesignCraft challenges and templates. Rows go through public.design_admin,
// which checks the administrator role itself.
import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, History as HistoryIcon, Plus } from 'lucide-react';
import { ProjectThumbnail } from '../components/Projects';
import { designActivities, type DesignActivity } from '../data/designActivities';
import { toolNames, type Project } from '../data/projects';
import { useWorkspace } from '../data/workspace';
import type { MindMapType, ModuleId } from '../types';
import { reason, useAdmin, type PageSummary } from './api';
import { HistoryPanel } from './History';
import { Area, discard, Lines, locked, Modal, Num, plain, Select, StatusPill, Text, useUnsaved } from './controls';

const TOOLS = (['mindmap', 'flowchart', 'visualisation', 'wireframe'] as const).map((t): [string, string] => [t, toolNames[t]]);
const PARTS: Record<ModuleId, string> = {
  mindmap: 'main, sub', flowchart: 'start, end, process, decision, io', visualisation: 'panel, heading, text, image, input, button, annotation, colour',
  wireframe: 'nav, breadcrumb, section, search, image, text, heading, button, input, dropdown, radio, checkbox, annotation',
};
const need = {
  read: (s: string) => { const [kind = '', min = '1', ...label] = s.split(';').map((x) => x.trim()); return { kind, min: Math.max(1, Number(min) || 1), label: label.join('; ') || kind }; },
  write: (n: DesignActivity['needs'][number]) => `${n.kind}; ${n.min}; ${n.label}`,
};

export function Practicals({ open }: { open?: string }) {
  const { client, call, say, course } = useAdmin();
  const [rows, setRows] = useState<DesignActivity[]>();
  const [error, setError] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [edit, setEdit] = useState<DesignActivity>();
  const load = useCallback(async () => {
    try {
      const list = await designActivities(client);
      setRows(list);
      setError('');
      return list;
    } catch {
      setError('The activities could not be loaded. The curriculum migration may not have been applied yet.');
    }
  }, [client]);
  useEffect(() => { void load().then((l) => { const a = open && l?.find((x) => x.id === open); if (a) setEdit(a); }); }, [load, open]);
  async function publish(status: DesignActivity['status']) {
    try {
      const { changed } = await call<{ changed: number }>('set_practical_status', { ids: picked, status });
      say(`${changed} ${changed === 1 ? 'activity is' : 'activities are'} now ${status === 'published' ? 'published' : 'hidden from students'}.`);
      setPicked([]);
      await load();
    } catch (e) {
      setError(reason(e));
    }
  }
  const shown = rows?.filter((r) => r.lesson.unit.startsWith(course));
  return (
    <>
      <div className="ca-head"><h2>DesignCraft activities</h2>
        <button className="ep-btn primary" onClick={() => setEdit({ id: '', kind: 'challenge', tool: 'mindmap', map_type: 'library', title: '', brief: '', tasks: [], needs: [], start: null, lesson: { unit: course, spec: '1.1', section: '' }, level: 1, minutes: 10, status: 'draft', version: 0 })}><Plus size={16} aria-hidden="true" /> New activity</button></div>
      <p>Challenges and templates that students open in DesignCraft, and that lessons link to.</p>
      {error && <p className="ca-alert" role="alert">{error}</p>}
      {!rows && !error && <p role="status">Loading activities…</p>}
      {rows && <div className="ca-bar"><span className="ca-push" />
        <button className="ep-btn small primary" disabled={!picked.length} onClick={() => void publish('published')}>Publish {picked.length || ''}</button>
        <button className="ep-btn small" disabled={!picked.length} onClick={() => void publish('draft')}>Unpublish</button></div>}
      <ul className="ca-list">{shown?.map((a) => (
        <li key={a.id} className="ca-pick">
          <input type="checkbox" aria-label={'Select ' + a.title} checked={picked.includes(a.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, a.id] : picked.filter((x) => x !== a.id))} />
          <button className="ca-open" onClick={() => setEdit(a)}><strong>{a.title}</strong> <StatusPill status={a.status} /><small>{a.kind === 'challenge' ? 'Challenge' : 'Template'} · {toolNames[a.tool]} · {a.lesson.spec} {a.lesson.section}</small></button>
        </li>))}</ul>
      {edit && <Editor key={edit.id + edit.version} activity={edit} onClose={() => setEdit(undefined)} onRestored={() => { setEdit(undefined); void load(); }} save={async (x) => { await call('save_practical', { activity: x, expected: edit.version || null }); say('Saved.'); await load(); setEdit(undefined); }} />}
    </>
  );
}

function Editor({ activity, onClose, onRestored, save }: { activity: DesignActivity; onClose: () => void; onRestored: () => void; save: (a: DesignActivity) => Promise<void> }) {
  const { call, course } = useAdmin();
  const { projects } = useWorkspace();
  const [a, setA] = useState(activity);
  const [history, setHistory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pages, setPages] = useState<PageSummary[]>([]);
  useEffect(() => {
    let live = true;
    call<PageSummary[]>('pages', { course }).then((p) => live && setPages(p)).catch(() => {});
    return () => {
      live = false;
    };
  }, [call, course]);
  const [mine] = useState<Project[]>(() => {
    try {
      return projects.list();
    } catch {
      return [];
    }
  });
  const dirty = JSON.stringify(a) !== JSON.stringify(activity);
  useUnsaved(dirty);
  const set = (p: Partial<DesignActivity>) => setA({ ...a, ...p });
  const mineHere = mine.filter((p) => p.tool === a.tool && p.record.artifactData?.nodes.length);
  const places = pages.find((p) => p.spec === a.lesson.spec)?.page?.places ?? [];
  async function submit() {
    setBusy(true);
    setError('');
    try {
      await save({ ...a, id: a.id || 'dc-' + a.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) });
    } catch (e) {
      setError(reason(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={activity.version ? activity.title : 'New activity'} onClose={() => discard(dirty) && onClose()}>
      <form className="ca-grid" {...locked(busy)} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {error && <p className="ca-alert wide" role="alert">{error}</p>}
        <Text label="Title" value={a.title} onChange={(title) => set({ title })} />
        <Select label="Kind" options={[['challenge', 'Challenge'], ['template', 'Template']]} value={a.kind} onChange={(kind) => set({ kind: kind as DesignActivity['kind'] })} />
        <Select label="Design tool" options={TOOLS} value={a.tool} onChange={(tool) => set({ tool: tool as ModuleId, start: null, map_type: tool === 'mindmap' ? 'library' : null })} />
        {a.tool === 'mindmap' && <Select label="Type of mind map" options={[['library', 'Library'], ['tunnel', 'Tunnel timeline'], ['presentation', 'Presentation']]} value={a.map_type ?? 'library'} onChange={(m) => set({ map_type: m as MindMapType })} />}
        <Area label={a.kind === 'challenge' ? 'The situation' : 'Short description'} rows={3} value={a.brief} onChange={(brief) => set({ brief })} />
        {a.kind === 'challenge' && <>
          <Lines label="What to do" hint="One task per line." rows={4} {...plain} value={a.tasks} onChange={(tasks) => set({ tasks })} />
          <Lines label="What “Check my design” looks for" hint={`One per line: part; how many; what the student sees. Parts: ${PARTS[a.tool]}. Use | for either of two.`} rows={4} {...need} value={a.needs} onChange={(needs) => set({ needs })} />
          <Num label="Level (1 finish a design, 2 from blank, 3 stretch)" value={a.level} onChange={(level) => set({ level: Number(level) || 1 })} />
          <Num label="Minutes" value={a.minutes} onChange={(minutes) => set({ minutes: Number(minutes) || 10 })} />
        </>}
        <Select label="Specification point" options={[...new Set([a.lesson.spec, ...pages.map((p) => p.spec)])].map((s) => [s, s])} value={a.lesson.spec} onChange={(spec) => set({ lesson: { unit: pages.find((p) => p.spec === spec)?.unit ?? a.lesson.unit, spec, section: '' } })} />
        <Select label="“Read the lesson” opens" none="The start of the lesson" options={a.lesson.section && !places.some((p) => p[0] === a.lesson.section) ? [...places, [a.lesson.section, a.lesson.section]] : places} value={a.lesson.section} onChange={(section) => set({ lesson: { ...a.lesson, section } })} />
        <Select label="The design it begins with" none={a.start ? 'Keep the design below' : 'A blank canvas'} hint="Make the design in DesignCraft on this computer, then choose it here." value="" options={mineHere.map((p) => [p.id, p.name])} onChange={(id) => { const p = mineHere.find((x) => x.id === id); if (p) set({ start: p.record.artifactData }); }} />
        {a.start && <div className="wide"><ProjectThumbnail project={{ id: 'start', name: a.title, tool: a.tool, createdAt: '', updatedAt: '', record: { artifactData: a.start } as Project['record'] }} /><button type="button" className="ep-btn small" onClick={() => set({ start: null })}>Begin with a blank canvas instead</button></div>}
        <div className="ca-actions wide"><button className="ep-btn primary" disabled={busy || !dirty}>Save</button>
          {!!activity.version && <a className="ep-btn" href={`#/designcraft/new?${a.kind}=${a.id}`} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true" /> Try it as a student</a>}
          {!!activity.version && <button type="button" className="ep-btn" onClick={() => setHistory(true)}><HistoryIcon size={16} aria-hidden="true" /> History</button>}</div>
      </form>
      {history && <HistoryPanel entity="practical" id={activity.id} current={activity.version} onClose={() => setHistory(false)} onRestored={onRestored} />}
    </Modal>
  );
}
