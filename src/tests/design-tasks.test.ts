// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { canMatch, matchNote, noteLine, tidyMatches, unmatchedNotes } from '../logic/annotations';
import { validateLayout } from '../logic/validateLayout';
import { ASSETS, assetUrl, assetsFor } from '../components/designAssets';
import { inkOn } from '../components/LayoutBuilder';
import { validArtifact } from '../data/projects';
import { getItem } from '../examprep/bank';
import { applySupport } from '../examprep/support';
import { seedFor } from '../examprep/ui/Practical';

const n = (id: string, kind: string) => ({ id, type: 'layout' as const, position: { x: 0, y: 0 }, data: { kind, label: 'Label ' + id } });
const nodes = [n('logo', 'image'), n('go', 'button'), n('a', 'annotation'), n('b', 'annotation')];

describe('matching annotations to elements', () => {
  it('points each annotation at one element, and can change or remove it', () => {
    let e = matchNote([], 'a', 'logo');
    e = matchNote(e, 'b', 'logo');
    e = matchNote(e, 'a', 'go');
    expect(e.map((x) => [x.source, (x as any).target])).toEqual([['b', 'logo'], ['a', 'go']]);
    expect(matchNote(e, 'a', null)).toHaveLength(1);
  });
  it('only joins an annotation to an element', () => {
    expect(canMatch(nodes, 'a', 'logo')).toBe(true);
    for (const [s, t] of [['a', 'b'], ['a', 'a'], ['logo', 'go'], ['a', 'gone'], [null, 'logo']]) expect(canMatch(nodes, s, t)).toBe(false);
  });
  it('drops a match when either end is deleted, so the design can still be opened', () => {
    const edges = matchNote([], 'a', 'logo') as any[];
    const left = nodes.slice(1);
    expect(validArtifact({ nodes: left, edges })).toBe(false);
    expect(validArtifact({ nodes: left, edges: tidyMatches(left, edges) })).toBe(true);
    expect(unmatchedNotes({ nodes, edges }).map((x) => x.id)).toEqual(['b']);
  });
  it('draws the line from the edge of the note straight to the nearest edge of the element', () => {
    const { start, end } = noteLine({ x: 300, y: 20, w: 100, h: 40 }, { x: 0, y: 0, w: 200, h: 200 });
    expect(end).toEqual({ x: 200, y: 40 });
    expect(start).toEqual({ x: 300, y: 40 });
  });
});

describe('the live checklist', () => {
  it('counts matches, and keeps the hospital advice out of other tasks', () => {
    const art = { nodes, edges: matchNote([], 'a', 'logo') as any };
    expect(validateLayout(art, 'visualisation').find((r) => r.id === 'matched')?.status).toBe('warn');
    expect(validateLayout({ ...art, edges: matchNote(art.edges, 'b', 'go') as any }, 'visualisation').find((r) => r.id === 'matched')?.status).toBe('pass');
    expect(JSON.stringify(validateLayout(art, 'wireframe', true))).not.toMatch(/appointment|date of birth/);
  });
});

describe('pictures for visualisation diagrams', () => {
  it('are complete drawings with their own ids', () => {
    expect(new Set(ASSETS.map((a) => a.id)).size).toBe(ASSETS.length);
    for (const a of ASSETS) {
      const doc = new DOMParser().parseFromString(decodeURIComponent(assetUrl(a).split(',').slice(1).join(',')), 'image/svg+xml');
      expect(doc.querySelector('parsererror'), a.id).toBeNull();
      expect(a.body, a.id).not.toMatch(/NaN|undefined/);
    }
  });
  it('offers the ones that suit the brief first', () => {
    expect(assetsFor('The sports club registration screen. Club logo').suited[0].id).toBe('logo-sports');
    expect(assetsFor('A museum is opening a new dinosaur gallery').suited[0].id).toBe('pic-dinosaur');
    const { suited, others } = assetsFor('nothing here fits');
    expect(suited.length + others.length).toBe(ASSETS.length);
  });
  it('writes in a colour that can be read on the background', () => {
    expect(inkOn('#17468f')).toBe('#ffffff');
    expect(inkOn('#ffd34d')).toBe('#1d2130');
  });
});

describe('guided starts', () => {
  it.each(['wb1-vis-4', 'fm-13b', 'wb1-wire-4'])('%s starts with an outline and one matched annotation', (id) => {
    const g = applySupport(getItem(id)!, 'full') as any;
    const art = seedFor(g);
    expect(validArtifact(art)).toBe(true);
    expect(art.nodes.map((x) => x.data.kind)).toEqual([g.tool === 'visualisation' ? 'panel' : 'section', 'heading', 'annotation']);
    expect(unmatchedNotes(art)).toEqual([]);
    expect(g.scaffold.words.join()).not.toMatch(/relevant|annotation/i);
  });
});
