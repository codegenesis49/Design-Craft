// How a match between an annotation and an element is drawn and made.
import { EdgeProps, Handle, Position, useInternalNode } from '@xyflow/react';
import { Box, noteLine } from '../logic/annotations';

/** The colours are also attributes, because exported pictures leave out the page's styles. */
export function NoteEdge({ source, target, selected }: EdgeProps) {
  const a = useInternalNode(source), b = useInternalNode(target);
  if (!a || !b) return null;
  const box = (n: typeof a): Box => ({ ...n.internals.positionAbsolute, w: n.measured.width ?? 0, h: n.measured.height ?? 0 });
  const { start, end } = noteLine(box(a), box(b));
  const angle = (Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI;
  const d = `M${start.x} ${start.y}L${end.x} ${end.y}`;
  return (
    <g className={'note-link' + (selected ? ' is-selected' : '')} data-match={target}>
      <path d={d} className="note-link-hit" fill="none" stroke="transparent" strokeWidth={16} />
      <path d={d} className="note-link-line" fill="none" stroke="#5b3cc4" strokeWidth={selected ? 3 : 2} />
      <path d="M0 0L-11 -5.500L-11 5.500Z" className="note-link-tip" fill="#5b3cc4" transform={`translate(${end.x} ${end.y}) rotate(${angle})`} />
    </g>
  );
}
export const noteEdgeTypes = { note: NoteEdge };

/** The dot on an annotation that is dragged to an element, or the whole of an element as the place to drop it. */
export function MatchHandle({ kind }: { kind: string }) {
  return kind === 'annotation'
    ? <Handle type="source" position={Position.Left} className="note-from" title="Drag to the element this annotation is about" />
    : <Handle type="target" position={Position.Left} className="note-to" isConnectableStart={false} />;
}
