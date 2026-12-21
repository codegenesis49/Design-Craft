import { describe, expect, it } from 'vitest';
import { validateLayout } from '../logic/validateLayout';
import { flowchartLayout } from '../logic/layout';
import { wave, WIRE_KINDS, WIRE_LABELS, WIRE_SIZE } from '../components/WireframeNode';

const node = (kind: string, label = WIRE_LABELS[kind as keyof typeof WIRE_LABELS] ?? kind) => ({
  id: kind + Math.random(), type: 'layout', position: { x: 0, y: 0 }, data: { kind, label },
});

describe('wireframe components', () => {
  it('has a label and a starting size for every component', () => {
    for (const k of WIRE_KINDS) {
      expect(WIRE_LABELS[k]).toBeTruthy();
      expect(WIRE_SIZE[k].w).toBeGreaterThan(0);
    }
  });

  it('draws text as a wavy line that spans the width', () => {
    const d = wave(4, 200, 10);
    expect(d.startsWith('M4 10')).toBe(true);
    expect(d.split('q').length).toBeGreaterThan(10);
  });

  it('counts search bars, dropdowns and option lists as input fields', () => {
    const r = validateLayout({ nodes: [node('search'), node('dropdown')], edges: [] }, 'wireframe');
    expect(r.find((c) => c.id === 'input')?.status).toBe('pass');
    const nav = validateLayout({ nodes: [node('breadcrumb')], edges: [] }, 'wireframe');
    expect(nav.find((c) => c.id === 'navigation')?.status).toBe('pass');
  });
});

describe('resized flowchart symbols', () => {
  it('lays out using the size the pupil gave a symbol', () => {
    const art = {
      nodes: [
        { id: 'a', type: 'fc', position: { x: 0, y: 0 }, data: { symbol: 'process' }, width: 400, height: 100 },
        { id: 'b', type: 'fc', position: { x: 0, y: 0 }, data: { symbol: 'process' } },
      ],
      edges: [{ id: 'e', source: 'a', target: 'b' }],
    };
    const out = flowchartLayout(art as any);
    const a = out.nodes[0].position, b = out.nodes[1].position;
    // Centres line up, so the wider node starts further left.
    expect(a.x + 200).toBeCloseTo(b.x + 90, 0);
  });
});
