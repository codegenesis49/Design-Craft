// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ta1 } from '../../scripts/content/curriculum/ta1';
import { ta6 } from '../../scripts/content/curriculum/ta6';
import { NewDesign, safeFrom } from '../components/DesignHome';
import { checkDesign, passed } from '../data/designActivities';
import { ProjectStore, validArtifact } from '../data/projects';
import { lessonAt, lessonFor } from '../examprep/content/lesson';
import { Learning } from '../learning/session';
import { craftPicks, craftProgress } from '../lessons/crafts';
import { forgetPages, lessonPath, reads, sectionsAt } from '../lessons/pages';
import { LessonTerms, TopicSections } from '../lessons/TopicBody';

afterEach(() => { cleanup(); localStorage.clear(); forgetPages(); });
const [design] = ta1.pages;
const practicals = ta1.practicals!;
const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const client = (rpc: (name: string, args: any) => unknown) => ({ rpc: async (n: string, a: any) => ({ data: rpc(n, a), error: null }) }) as any;
const served = () => client((n, a) => n === 'design_activities' ? practicals.map((p) => ({ ...p, status: 'published' }))
  : n === 'curriculum' ? { title: a.spec, terms: [...ta1.terms, ...ta6.terms], body: [...ta1.pages, ...ta6.pages].find((p) => p.spec === a.spec)?.body } : null);

describe('lesson pages', () => {
  it('only lists parts of the specification in the contents', () => {
    expect([...ta1.pages, ...ta6.pages].map((p) => p.spec)).toEqual(['1.1', '6.1', '6.2']);
    for (const p of [...ta1.pages, ...ta6.pages]) for (const s of p.body.sections.filter((x) => x.nav !== false)) expect(s.heading).not.toMatch(/scenario|quiz|agriculture|banking/i);
    expect([...new Set(design.body.sections.map((s) => s.group))]).toEqual(['Mind maps', 'Flowcharts', 'Visualisation diagrams', 'Wireframes']);
  });
  it('opens one design tool at a time, without parts that only hold questions', () => {
    const { section, others } = sectionsAt(design.body, { unit: 'j836-r050', spec: '1.1', section: 'flowchart-decisions' });
    expect(section?.id).toBe('flowchart-decisions');
    expect(others.every((s) => s.group === 'Flowcharts' && reads(s))).toBe(true);
    expect(sectionsAt(design.body, { unit: 'j836-r050', spec: '1.1', group: 'wireframes' }).others[0].group).toBe('Wireframes');
  });
  it('finds the section for a question and for a flashcard', async () => {
    const c = served();
    const ask = { id: 'x', qualification: 'j836-r050', topic: 'r050-ta1', subtopic: 'ta1-mind', spec: '1.1', kind: 'choice', prompt: 'x', options: [], extras: { lesson: { section: 'mind-map-parts' } } } as any;
    expect((await lessonFor(c, ask))?.section?.id).toBe('mind-map-parts');
    const near = await lessonAt(c, { unit: 'j836-r050', spec: '1.1', about: 'Name this flowchart symbol. Decision: a question with Yes and No routes.' });
    expect(near?.section?.group).toBe('Flowcharts');
    expect(lessonPath({ unit: 'j836-r050', spec: '1.1', group: 'Mind maps', section: 'mind-map-parts' })).toBe('/curriculum/j836-r050/1.1/mind-maps?at=mind-map-parts');
  });
  it('shows every definition from Terminology and leaves questions out of the drawer', () => {
    const { container } = render(<MemoryRouter><LessonTerms.Provider value={ta1.terms as any}><TopicSections sections={design.body.sections} /></LessonTerms.Provider></MemoryRouter>);
    const text = container.textContent!;
    expect(text).toContain('A visual diagram that shows the structure and layout of a website or application, including the size and position of elements');
    expect(text).not.toContain('term:');
    expect(container.querySelectorAll('.ls-check, .ls-golink').length).toBe(0);
  });
});

describe('DesignCraft activities', () => {
  it('starts every design in a form the editor can save, and none is finished already', () => {
    const store = new ProjectStore(memory());
    for (const p of practicals) {
      expect(p.start === null || validArtifact(p.start), p.id).toBe(true);
      const made = store.create(p.title, p.tool, p.brief, { start: p.start, mapType: p.map_type, challenge: p.kind === 'challenge' ? p.id : undefined });
      expect(store.save(made).id).toBe(made.id);
      if (p.kind === 'challenge') expect(passed(checkDesign(p, p.start)), p.id).toBe(false);
    }
  });
  it('passes a finished design and does not mention the hospital project', () => {
    const wire = practicals.find((p) => p.id === 'dc-wire-finish')!;
    const add = (kind: string) => ({ id: kind, type: 'layout' as const, position: { x: 0, y: 0 }, data: { kind, label: kind } });
    const done = { ...wire.start!, nodes: [...wire.start!.nodes, add('search'), add('button'), add('annotation')] };
    expect(passed(checkDesign(wire, done))).toBe(true);
    for (const p of practicals) expect(checkDesign(p, p.start).map((r) => r.message).join(' ')).not.toMatch(/hospital|patient/i);
  });
  it('is offered to teachers and reports when it is finished', () => {
    const list = practicals.map((p) => ({ ...p, status: 'published' as const }));
    expect(craftPicks('designcraft', list).filter((p) => p.ref.startsWith('dc-')).length).toBe(8);
    const s = memory();
    expect(craftProgress(s, 'designcraft', 'dc-mm-new')?.done).toBe(false);
    s.setItem('designcraft.projects.v1', JSON.stringify({ projects: [{ challenge: 'dc-mm-new', checkedAt: 'x' }] }));
    expect(craftProgress(s, 'designcraft', 'dc-mm-new')?.done).toBe(true);
  });
  it('goes back only to a page of this website', () => {
    expect(safeFrom('/dashboard/curriculum/j836-r050/1.1/wireframes?at=wireframe-practice')).toBeTruthy();
    for (const bad of ['//evil.test', 'https://evil.test', '/\\evil.test', 'javascript:alert(1)', null]) expect(safeFrom(bad)).toBe('');
  });
  it('makes one project for a challenge and offers it again next time', async () => {
    const Where = () => <p>at {useLocation().pathname + useLocation().search}</p>;
    const open = () => render(
      <Learning.Provider value={{ client: served(), user: null, visitor: null, start: vi.fn() }}>
        <MemoryRouter initialEntries={['/designcraft/new?challenge=dc-flow-finish&from=/curriculum/a/b']}><Routes>
          <Route path="/designcraft/new" element={<NewDesign />} /><Route path="*" element={<Where />} />
        </Routes></MemoryRouter></Learning.Provider>);
    open();
    expect((await screen.findByText(/^at \/projects\//)).textContent).toContain('from=%2Fcurriculum%2Fa%2Fb');
    cleanup();
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue my design' }));
    await screen.findByText(/^at \/projects\//);
    expect(JSON.parse(localStorage.getItem('designcraft.projects.v1')!).projects).toHaveLength(1);
  });
});
