// What a design activity holds, and the pure rules around it: building a mind
// map from words, revealing one part at a time, and reading it as text. The
// drawing itself is DesignCraft's own (ArtifactData), so a teacher's model, a
// pupil's work and a DesignCraft project are the same thing.
import { menuLayout, radialLayout } from '../../logic/layout';
import type { ArtifactData, ArtifactNode, MindMapType } from '../../types';

export type DesignTool = 'mindmap' | 'flowchart' | 'wireframe';
export const TOOL_NAMES: Record<DesignTool, string> = { mindmap: 'Mind map', flowchart: 'Flowchart', wireframe: 'Wireframe' };
export const MAP_NAMES: Record<MindMapType, string> = { library: 'Library', tunnel: 'Tunnel timeline', presentation: 'Presentation' };
/** What a phrase in the scenario becomes on the diagram. */
export type WordKind = 'central' | 'main' | 'sub';
export const WORD_NAMES: Record<WordKind, string> = { central: 'Central idea', main: 'Main node', sub: 'Sub-node' };
export type Word = { text: string; kind: WordKind };
export type Scenario = { title: string; text: string };

/** Prepared by the teacher for an activity, in its private notes. */
export type DesignSetup = {
  tool: DesignTool;
  map_type?: MindMapType;
  scenario?: Scenario;
  words?: Word[];
  /** A part-finished diagram to complete together. */
  start?: ArtifactData;
  /** A finished example. */
  example?: ArtifactData;
};
/** What the class can see while the teacher models. */
export type Demo = {
  on?: boolean;
  tool: DesignTool;
  map_type?: MindMapType;
  art: ArtifactData;
  scenario?: Scenario;
  marks?: Word[];
  caption?: string;
  labels?: boolean;
  /** Built one step at a time, the drawing keeps the size of the finished one. */
  frame?: { x: number; y: number; w: number; h: number };
};
/** The model answer of a design task. The server holds it back until release. */
export type DesignKey = { art?: ArtifactData; notes?: string };

export const EMPTY: ArtifactData = { nodes: [], edges: [] };
export const hasArt = (a?: ArtifactData | null): a is ArtifactData => !!a?.nodes?.length;

export const COLOURS = ['#3d5ae0', '#0e8a7b', '#b45309', '#be185d', '#7c3aed', '#0369a1', '#4d7c0f', '#334155'];
/** A mind map from its words, laid out the way its type is drawn. */
export function mindMap(centre: string, branches: [main: string, subs: string[]][], type: MindMapType = 'library'): ArtifactData {
  const art: ArtifactData = { nodes: [{ id: 'central', type: 'mind', position: { x: 0, y: 0 }, data: { label: centre, kind: 'central', color: COLOURS[0], icon: null } }], edges: [] };
  branches.forEach(([label, subs], i) => {
    const id = 'm' + i, color = COLOURS[(i + 1) % COLOURS.length];
    art.nodes.push({ id, type: 'mind', position: { x: 0, y: 0 }, data: { label, kind: 'main', color, icon: null, parentId: 'central' } });
    art.edges.push({ id: 'e-' + id, source: 'central', target: id });
    subs.forEach((s, k) => {
      art.nodes.push({ id: `${id}-${k}`, type: 'mind', position: { x: 0, y: 0 }, data: { label: s, kind: 'sub', color, icon: null, parentId: id } });
      art.edges.push({ id: `e-${id}-${k}`, source: id, target: `${id}-${k}` });
    });
  });
  return layout(art, type);
}
/** Radial for library and tunnel, a menu for presentation. Positions are the
 *  top left of a node, so each one is moved to sit centred on its point. */
export function layout(art: ArtifactData, type: MindMapType = 'library'): ArtifactData {
  if (type === 'presentation') return menuLayout(art);
  const placed = radialLayout(art);
  const nodes = placed.nodes.map((n) => { const s = sizeOf(n); return { ...n, position: { x: Math.round(n.position.x * 1.12 - s.w / 2), y: Math.round(n.position.y * 1.12 - s.h / 2) } }; });
  return { ...placed, nodes: apart(nodes) };
}
/** Moves nodes that touch away from each other, up and down. */
function apart(nodes: ArtifactNode[]): ArtifactNode[] {
  const list = nodes.map((n) => ({ ...n, position: { ...n.position } }));
  for (let turn = 0; turn < 60; turn++) {
    let moved = false;
    for (let i = 0; i < list.length; i++) for (let k = i + 1; k < list.length; k++) {
      const a = list[i], b = list[k], s = sizeOf(a), t = sizeOf(b);
      const dx = Math.min(a.position.x + s.w, b.position.x + t.w) - Math.max(a.position.x, b.position.x) + 14;
      const dy = Math.min(a.position.y + s.h, b.position.y + t.h) - Math.max(a.position.y, b.position.y) + 12;
      if (dx <= 0 || dy <= 0) continue;
      moved = true;
      const up = a.position.y + s.h / 2 <= b.position.y + t.h / 2 ? 1 : -1;
      if (a.data.kind !== 'central') a.position.y -= (up * dy) / 2;
      if (b.data.kind !== 'central') b.position.y += (up * dy) / 2;
    }
    if (!moved) break;
  }
  return list;
}

/** Adds one idea to a mind map without moving what is already there. */
export function addIdea(art: ArtifactData, text: string, kind: WordKind, parent?: string): ArtifactData {
  const label = text.trim().slice(0, 60);
  const centre = art.nodes.find((n) => n.data.kind === 'central');
  const middle = (n: ArtifactNode) => { const s = sizeOf(n); return { x: n.position.x + s.w / 2, y: n.position.y + s.h / 2 }; };
  const add = (data: Record<string, unknown>, at: { x: number; y: number }, to?: string): ArtifactData => {
    const id = `n${Date.now().toString(36)}${art.nodes.length}`;
    const node: ArtifactNode = { id, type: 'mind', position: at, data: { label, icon: null, ...data } };
    const s = sizeOf(node);
    // Look for clear space, a little further round each time.
    const from = to ? middle(art.nodes.find((n) => n.id === to)!) : at;
    let place = at;
    for (let k = 0; k < 14; k++) {
      const clear = art.nodes.every((n) => { const t = sizeOf(n); return place.x + s.w / 2 + 10 < n.position.x || place.x - s.w / 2 - 10 > n.position.x + t.w || place.y + s.h / 2 + 10 < n.position.y || place.y - s.h / 2 - 10 > n.position.y + t.h; });
      if (clear) break;
      const turn = ((k % 2 ? 1 : -1) * Math.ceil((k + 1) / 2) * Math.PI) / 7, dx = at.x - from.x, dy = at.y - from.y;
      place = { x: from.x + dx * Math.cos(turn) - dy * Math.sin(turn), y: from.y + dx * Math.sin(turn) + dy * Math.cos(turn) };
    }
    node.position = { x: Math.round(place.x - s.w / 2), y: Math.round(place.y - s.h / 2) };
    return { nodes: [...art.nodes, node], edges: to ? [...art.edges, { id: 'e-' + id, source: to, target: id }] : art.edges };
  };
  if (!label) return art;
  if (kind === 'central' || !centre) {
    if (centre) return { ...art, nodes: art.nodes.map((n) => (n === centre ? { ...n, data: { ...n.data, label } } : n)) };
    return add({ kind: 'central', color: COLOURS[0] }, { x: 0, y: 0 });
  }
  const mains = art.nodes.filter((n) => n.data.kind === 'main');
  const home = kind === 'sub' ? art.nodes.find((n) => n.id === parent) ?? mains[mains.length - 1] : undefined;
  const c = middle(centre);
  if (!home) {
    const turn = -Math.PI / 4 + (mains.length % 8) * (Math.PI / 2) + (mains.length >= 4 ? Math.PI / 4 : 0);
    return add({ kind: 'main', color: COLOURS[(mains.length + 1) % COLOURS.length], parentId: centre.id }, { x: c.x + 230 * Math.cos(turn), y: c.y + 130 * Math.sin(turn) }, centre.id);
  }
  const h = middle(home), dx = h.x - c.x || 1, dy = h.y - c.y, far = Math.hypot(dx, dy) || 1;
  const kids = art.edges.filter((e) => e.source === home.id).length;
  const spread = (kids % 2 ? 1 : -1) * Math.ceil(kids / 2) * 0.55;
  const a = Math.atan2(dy / far, dx / far) + spread;
  return add({ kind: 'sub', color: home.data.color, parentId: home.id }, { x: h.x + 170 * Math.cos(a), y: h.y + 105 * Math.sin(a) }, home.id);
}

const SYMBOLS: Record<string, [number, number]> = { start: [150, 54], end: [150, 54], process: [180, 62], decision: [190, 110], io: [190, 62], connector: [44, 44] };
/** How much room a node takes. Mind map nodes grow with their words. */
export function sizeOf(n: ArtifactNode): { w: number; h: number; lines: string[]; size: number } {
  const label = String(n.data.label ?? '').trim() || 'New idea…';
  if (n.type === 'mind') {
    const kind = n.data.kind;
    const size = kind === 'central' ? 16 : kind === 'sub' ? 13 : 14.5;
    const pad = kind === 'central' ? 46 : kind === 'sub' ? 28 : 36;
    const lines = wrap(label, Math.floor((230 - pad) / (size * 0.56)));
    const icon = n.data.icon ? 21 : 0;
    return { w: Math.max(44, Math.max(...lines.map((l) => l.length)) * size * 0.56 + pad + icon), h: lines.length * size * 1.5 + (kind === 'central' ? 26 : kind === 'sub' ? 15 : 19), lines, size };
  }
  const [w, h] = SYMBOLS[String(n.data.symbol)] ?? [170, 60];
  const width = n.width ?? w, height = n.height ?? h;
  return { w: width, h: height, lines: wrap(label, Math.max(4, Math.floor((width - 20) / 7.4))).slice(0, Math.max(1, Math.floor(height / 17))), size: 13 };
}
export function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  for (const w of text.split(/\s+/)) {
    const last = out[out.length - 1];
    if (last !== undefined && (last + ' ' + w).length <= max) out[out.length - 1] = last + ' ' + w;
    else out.push(w);
  }
  return out;
}
export function boundsOf(art: ArtifactData) {
  const boxes = art.nodes.map((n) => { const s = sizeOf(n); return [n.position.x, n.position.y, n.position.x + s.w, n.position.y + s.h]; });
  if (!boxes.length) return { x: 0, y: 0, w: 400, h: 240 };
  const x = Math.min(...boxes.map((b) => b[0])), y = Math.min(...boxes.map((b) => b[1]));
  return { x, y, w: Math.max(...boxes.map((b) => b[2])) - x, h: Math.max(...boxes.map((b) => b[3])) - y };
}

/** The order a diagram is built in, for a step-by-step demonstration. A mind
 *  map: central idea, every main node, then the sub-nodes of each. Anything
 *  else: from the top to the bottom. */
export function stagesOf(art: ArtifactData): { ids: string[]; say: string }[] {
  const { nodes, edges } = art;
  if (nodes.some((n) => n.data.kind === 'central')) {
    const near = (id: string) => edges.flatMap((e) => (e.source === id ? [e.target] : e.target === id ? [e.source] : []));
    const name = (id: string) => String(nodes.find((n) => n.id === id)?.data.label ?? '');
    const centre = nodes.find((n) => n.data.kind === 'central')!.id;
    const seen = new Set([centre]);
    const out = [{ ids: [centre], say: `Central idea: ${name(centre)}` }];
    const mains = near(centre).filter((id) => !seen.has(id) && !!seen.add(id));
    for (const m of mains) out.push({ ids: [m], say: `Main node: ${name(m)}` });
    for (const m of mains) {
      const ids: string[] = [];
      const line = [m];
      while (line.length) for (const k of near(line.shift()!)) if (!seen.has(k)) { seen.add(k); ids.push(k); line.push(k); }
      if (ids.length) out.push({ ids, say: `Sub-nodes of ${name(m)}` });
    }
    const rest = nodes.filter((n) => !seen.has(n.id)).map((n) => n.id);
    return rest.length ? [...out, { ids: rest, say: 'Other ideas' }] : out;
  }
  return [...nodes].sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x).map((n) => ({ ids: [n.id], say: String(n.data.label ?? '') }));
}
export function artAt(art: ArtifactData, step: number): ArtifactData {
  const ids = new Set(stagesOf(art).slice(0, step).flatMap((s) => s.ids));
  return { nodes: art.nodes.filter((n) => ids.has(n.id)), edges: art.edges.filter((e) => ids.has(e.source) && ids.has(e.target)) };
}

/** Without the editor's own marks (selection, measurements), to save or compare. */
export const tidy = (art: ArtifactData): ArtifactData => ({
  nodes: art.nodes.map((n) => { const { selected: _s, dragging: _d, measured: _m, ...rest } = n as ArtifactNode & Record<string, unknown>; return { ...rest, position: { x: Math.round(n.position.x), y: Math.round(n.position.y) } } as ArtifactNode; }),
  edges: art.edges.map((e) => { const { selected: _s, ...rest } = e as typeof e & { selected?: boolean }; return rest; }),
});

/** The diagram in words: for a screen reader, a card, or a search. */
export function describeArt(art?: ArtifactData | null): string {
  if (!hasArt(art)) return 'Nothing drawn yet.';
  if (!art.nodes.some((n) => n.data.kind === 'central' || n.data.kind === 'main')) return art.nodes.map((n) => String(n.data.label ?? '').trim()).filter(Boolean).join('. ');
  const label = (id: string) => String(art.nodes.find((n) => n.id === id)?.data.label ?? '');
  const steps = stagesOf(art);
  return steps.map((s) => (s.say.startsWith('Sub-nodes') || s.say === 'Other ideas' ? `${s.say}: ${s.ids.map(label).join(', ')}` : s.say)).join('. ') + '.';
}
export function countArt(art?: ArtifactData | null): string {
  if (!hasArt(art)) return 'Nothing drawn yet';
  const n = (k: string) => art.nodes.filter((x) => x.data.kind === k).length;
  if (art.nodes[0]?.type === 'mind') return `${n('main')} main, ${n('sub')} sub`;
  return `${art.nodes.length} ${art.nodes.length === 1 ? 'shape' : 'shapes'}`;
}

/** The scenario cut into plain and highlighted pieces. Longer phrases win. */
export function highlight(text: string, words: Word[]): { text: string; kind?: WordKind; at?: number }[] {
  const list = words.map((w, at) => ({ ...w, at })).filter((w) => w.text.trim()).sort((a, b) => b.text.length - a.text.length);
  if (!list.length) return [{ text }];
  const safe = list.map((w) => w.text.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return text.split(new RegExp(`(${safe.join('|')})`, 'gi')).filter(Boolean).map((piece) => {
    const w = list.find((x) => x.text.trim().toLowerCase() === piece.toLowerCase());
    return w ? { text: piece, kind: w.kind, at: w.at } : { text: piece };
  });
}
