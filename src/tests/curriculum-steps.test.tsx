// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ta1 } from '../../scripts/content/curriculum/ta1';
import { ta2 } from '../../scripts/content/curriculum/ta2';
import { mapExamples } from '../examprep/art/maps';
import { Learning } from '../learning/session';
import { stepsOf, WholeLesson, type Topic } from '../lessons/WholeLesson';
import { menuLayout } from '../logic/layout';

const page = (u: any, spec: string) => u.pages.find((p: any) => p.spec === spec);
const topic = (u: any, spec: string): Topic => ({
  unit: 'j836-r050', code: spec, title: page(u, spec).title, topic: 't', course: 'j836-r050', elements: [], body: page(u, spec).body, status: 'published', practice: [], terms: u.terms, checks: {},
  area: { code: 'TA', title: 'Area', points: u.pages.map((p: any) => ({ code: p.spec, title: p.title, page: true })) },
});
const open = (t: Topic, at = '/', group?: string) => render(
  <Learning.Provider value={{ user: null, client: null } as never}><MemoryRouter initialEntries={[at]}><WholeLesson t={t} group={group} root="/curriculum" back={null} /></MemoryRouter></Learning.Provider>,
);

describe('one subtopic at a time', () => {
  it('shows one section, and Next and Previous move by one', () => {
    const t = topic(ta2, '2.1');
    const [one, two] = t.body!.sections.map((s) => s.heading);
    open(t);
    expect(screen.getByRole('heading', { name: one })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: two })).toBeNull();
    expect(screen.queryByRole('link', { name: /Previous/ })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: /^Next/ }));
    expect(screen.getByRole('heading', { name: two })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: one })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: /Previous/ }));
    expect(screen.getByRole('heading', { name: one })).toBeTruthy();
  });
  it('leads from the last step to the next lesson', () => {
    open(topic(ta2, '2.1'), '/?at=end');
    expect(screen.getByRole('link', { name: /Next lesson/ }).getAttribute('href')).toBe('/curriculum/j836-r050/2.2');
    expect(document.body.textContent).not.toContain('**');
  });
  it('splits the three types of mind map, and loses no block of any lesson', () => {
    const t = topic(ta1, '1.1');
    open(t, '/?at=mind-map-types_3', 'mind-maps');
    expect(screen.getByRole('heading', { name: 'Tunnel timeline' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Presentation' })).toBeNull();
    for (const u of [ta1, ta2] as any[]) for (const p of u.pages) {
      const steps = stepsOf(p.body.sections);
      expect(steps.flatMap((s) => s.section?.blocks ?? [])).toEqual(p.body.sections.flatMap((s: any) => s.blocks ?? []));
      expect(new Set(steps.map((s) => s.key)).size).toBe(steps.length);
    }
  });
});

describe('mind map pictures', () => {
  it('never name their own type, because a question asks for it', () => {
    for (const d of Object.values(mapExamples)) expect(d.title + d.alt + d.svg).not.toMatch(/library|presentation|tunnel|spider/i);
  });
  it('DesignCraft tidies a presentation map into a menu', () => {
    const node = (id: string, kind: string) => ({ id, type: 'mind', position: { x: 9, y: 9 }, data: { kind, label: id } });
    const art = { nodes: [node('c', 'central'), node('a', 'main'), node('b', 'main'), node('a1', 'sub'), node('a2', 'sub'), node('spare', 'sub')], edges: [['c', 'a'], ['c', 'b'], ['a', 'a1'], ['a', 'a2']].map(([source, target]) => ({ id: source + target, source, target })) };
    const at = Object.fromEntries(menuLayout(art as never).nodes.map((n) => [n.id, n.position]));
    expect(at.a.y).toBe(at.b.y);
    expect(at.c.y).toBeLessThan(at.a.y);
    expect(at.a1.y).toBeLessThan(at.a2.y);
    expect(at.a1.x).toBe(at.a2.x);
    expect(new Set(Object.values(at).map((p) => `${p.x},${p.y}`)).size).toBe(6);
  });
});
