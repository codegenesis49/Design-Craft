// @vitest-environment jsdom
// The J277 lessons, as scripts/content/j277/build.ts writes them.
import { existsSync, readFileSync } from 'node:fs';
import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TopicSection, type Block, type LessonTerm, type TopicBody } from '../lessons/TopicBody';
import { introNumber } from '../lessons/WholeLesson';
import { SIMULATIONS } from '../lessons/simulationList';
import made from './data/j277-lessons.json';

const pages = made.pages as unknown as { unit: string; spec: string; title: string; body: TopicBody }[];
const intros = made.introductions as unknown as { topic: string; title: string; body: TopicBody }[];
const terms = made.terms as LessonTerm[];
const all = [...pages.map((p) => ({ name: p.spec, body: p.body })), ...intros.map((o) => ({ name: `intro ${o.topic}`, body: o.body }))];
const blocks = (b: TopicBody) => b.sections.flatMap((s) => s.blocks ?? []);
const words = (t: string) => t.split(/\s+/).filter(Boolean).length;

describe('J277 lessons', () => {
  it('covers both papers, and every topic starts with an introduction', () => {
    expect(pages.filter((p) => p.unit === 'j277-p1')).toHaveLength(15);
    expect(pages.filter((p) => p.unit === 'j277-p2')).toHaveLength(11);
    expect(intros.map((o) => o.topic)).toEqual([...new Set(pages.map((p) => p.spec.slice(0, 3)))].sort());
    expect(['1.3', 'TA1', 'KS3'].map(introNumber)).toEqual(['1.3.0', '1.0', 'Intro']);
  });
  it.each(all)('$name has definitions, a picture and short sentences', ({ body }) => {
    const known = new Set(terms.map((t) => t.id));
    expect(body.words!.length).toBeGreaterThan(0);
    for (const id of body.words!) expect(known).toContain(id);
    expect(new Set(body.words).size).toBe(body.words!.length);
    const pictures = blocks(body).filter((b): b is Extract<Block, { type: 'illustration' }> => b.type === 'illustration');
    expect(pictures.length).toBeGreaterThan(0);
    for (const p of pictures) {
      expect(existsSync('public/' + p.src.replace('asset:', '')), p.src).toBe(true);
      expect(p.alt.length).toBeGreaterThan(10);
    }
    expect(new Set(body.sections.map((s) => s.id)).size).toBe(body.sections.length);
    const text = [body.intro, ...body.sections.map((s) => s.text), ...blocks(body).flatMap((b) => ('text' in b && b.text ? [b.text] : []))];
    for (const p of text.flatMap((t) => t.split(/\n+/))) {
      expect(words(p), p).toBeLessThanOrEqual(45);
      for (const s of p.split(/(?<=[.?!])\s+/)) expect(words(s), s).toBeLessThanOrEqual(22);
    }
  });
  it('says each meaning in no more than 30 words, with an example', () => {
    for (const t of terms) { expect(words(t.definition), t.term).toBeLessThanOrEqual(30); expect(t.example, t.term).toBeTruthy(); }
    expect(new Set(terms.map((t) => t.definition)).size).toBe(terms.length);
  });
  it('explains a word once in each lesson and does not repeat a paragraph anywhere', () => {
    for (const { name, body } of all) {
      const shown = blocks(body).flatMap((b) => (b.type === 'definition' ? [b.term] : b.type === 'key_points' ? b.items.map((i) => i.term) : []));
      expect(new Set(shown).size, name).toBe(shown.length);
    }
    const said = all.flatMap(({ body }) => [...body.sections.map((s) => s.text), ...blocks(body).flatMap((b) => (b.type === 'paragraph' ? [b.text] : []))]).filter((t) => t && !t.startsWith('This topic is in') && !t.startsWith('Select + to open'));
    expect(said.filter((t, i) => said.indexOf(t) !== i)).toEqual([]);
  });
  it('keeps the step that each simulation belongs to', () => {
    for (const x of SIMULATIONS.flatMap((s) => s.at).filter((p) => p.unit.startsWith('j277')))
      for (const at of x.sections ?? []) expect(pages.find((p) => p.spec === x.code)!.body.sections.map((s) => s.id), x.code).toContain(at);
  });
  it('has a correct sum in binary addition', () => {
    const code = pages.find((p) => p.spec === '1.2.4')!.body.sections.find((s) => s.id === 'add-from-right-to-left')!.code!;
    const [a, b, c] = [...code.matchAll(/([01]{8})\s+\((\d+)\)/g)].map((m) => { expect(parseInt(m[1], 2)).toBe(Number(m[2])); return Number(m[2]); });
    expect(a + b).toBe(c);
  });
  it('shows a picture that ships with the site from the site itself', () => {
    render(<MemoryRouter><TopicSection section={{ heading: 'x', text: '', blocks: [{ type: 'illustration', src: 'asset:curriculum/j277/dns.svg', alt: 'Finding an address' }] }} /></MemoryRouter>);
    expect(screen.getByAltText('Finding an address').getAttribute('src')).toBe('/curriculum/j277/dns.svg');
  });
  it('is what the migration writes', () => {
    const sql = readFileSync('supabase/migrations/20270104090000_j277_lessons.sql', 'utf8');
    for (const p of [...pages, ...intros]) expect(sql).toContain(JSON.stringify(p.body));
  });
});
