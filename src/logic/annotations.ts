// Matching annotations to elements: each annotation can point at one element,
// drawn as a line that ends on it. A match is saved as an edge from the
// annotation to the element, so moving either one keeps them joined.
import type { ArtifactData } from '../types';

type NodeLike = { id: string; data: Record<string, unknown> };
export type Match = { id: string; type: 'note'; source: string; target: string; zIndex: number };
const isNote = (n?: NodeLike) => n?.data.kind === 'annotation';

/** Points an annotation at an element, replacing the one it pointed at. No target removes the match. */
export function matchNote<E extends { source: string }>(edges: E[], note: string, target: string | null): (E | Match)[] {
  const rest = edges.filter((e) => e.source !== note);
  return target ? [...rest, { id: 'match-' + note, type: 'note', source: note, target, zIndex: 5 }] : rest;
}
/** An annotation can match any element that is not an annotation. */
export const canMatch = (nodes: NodeLike[], source: string | null, target: string | null) =>
  source !== target && isNote(nodes.find((n) => n.id === source)) && nodes.some((n) => n.id === target && !isNote(n));

/** Only the matches whose annotation and element are both still in the design. */
export function tidyMatches<E extends { source: string; target: string }>(nodes: NodeLike[], edges: E[]): E[] {
  return edges.filter((e) => canMatch(nodes, e.source, e.target));
}
export const unmatchedNotes = (art: ArtifactData) =>
  art.nodes.filter((n) => isNote(n) && !tidyMatches(art.nodes, art.edges).some((e) => e.source === n.id));

export type Box = { x: number; y: number; w: number; h: number };
/** Where the line from the middle of a box towards a point leaves the box. */
export function edgePoint(b: Box, to: { x: number; y: number }) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const dx = to.x - cx, dy = to.y - cy;
  if (!dx && !dy) return { x: cx, y: cy };
  const k = Math.min(dx ? b.w / 2 / Math.abs(dx) : Infinity, dy ? b.h / 2 / Math.abs(dy) : Infinity);
  return { x: cx + dx * k, y: cy + dy * k };
}
const within = (v: number, a: number, b: number) => Math.min(Math.max(v, a), Math.max(a, b));

/** The two ends of the line. It goes to the nearest part of the element, so notes beside a long element point straight across. */
export function noteLine(a: Box, b: Box) {
  const from = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
  const near = { x: within(from.x, b.x + Math.min(16, b.w / 2), b.x + b.w - Math.min(16, b.w / 2)), y: within(from.y, b.y + Math.min(10, b.h / 2), b.y + b.h - Math.min(10, b.h / 2)) };
  const inside = near.x === from.x && near.y === from.y;
  // Outside the element the line stops at its edge; a note on top of it points at its middle.
  const end = inside ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : {
    x: from.x > b.x + b.w ? b.x + b.w : from.x < b.x ? b.x : near.x,
    y: from.y > b.y + b.h && near.x === from.x ? b.y + b.h : from.y < b.y && near.x === from.x ? b.y : near.y,
  };
  return { start: edgePoint(a, end), end };
}
