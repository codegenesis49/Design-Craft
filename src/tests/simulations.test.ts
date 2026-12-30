import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { ta3 } from '../../scripts/content/curriculum/ta3';
import { ta4 } from '../../scripts/content/curriculum/ta4';
import { ta5 } from '../../scripts/content/curriculum/ta5';
import { ta6 } from '../../scripts/content/curriculum/ta6';
import { CRAFTS, craftPicks } from '../lessons/crafts';
import { SIMULATIONS, simulationsFor } from '../lessons/simulationList';

const pages = readdirSync('public/simulators').filter((f) => f.endsWith('.html'));

it('names a page that exists for every simulation', () => {
  for (const s of SIMULATIONS.filter((x) => !x.url.startsWith('#'))) expect(existsSync('public/' + s.url), s.url).toBe(true);
  for (const f of pages) expect(SIMULATIONS.some((s) => s.url === 'simulators/' + f), f).toBe(true);
  for (const p of CRAFTS.flatMap((c) => craftPicks(c.id)).filter((x) => !x.route.startsWith('/'))) expect(existsSync('public/' + p.route), p.route).toBe(true);
});
it('puts each one in a section that the R050 lesson has', () => {
  const lessons = [ta3, ta4, ta5, ta6].flatMap((t) => t.pages);
  for (const s of SIMULATIONS) for (const p of s.at.filter((x) => x.unit === 'j836-r050')) {
    const ids = lessons.find((l) => l.spec === p.code)!.body.sections.map((x) => x.id);
    expect(p.sections?.length, s.id).toBeGreaterThan(0);
    for (const id of p.sections!) expect(ids, `${s.id} in ${p.code}`).toContain(id);
  }
  expect(simulationsFor('j836-r050', '4.3', 'logical', ['physical', 'logical', 'destruction']).map((s) => s.id)).toEqual(['firewall']);
  expect(simulationsFor('j277-p1', '1.1.1').map((s) => s.id)).toEqual(['cpu', 'computer']);
});
it('shows every simulation once in a lesson that opens step by step, even after a step is renamed', () => {
  const at = (keys: string[]) => keys.map((k) => simulationsFor('j277-p1', '1.1.1', k, keys).map((s) => s.id));
  expect(at(['start', 'what-do-the-registers-hold', 'the-fetch-decode-execute-cycle', 'check'])).toEqual([[], ['computer'], ['cpu'], []]);
  expect(at(['start', 'what-do-the-registers-hold', 'renamed', 'check'])).toEqual([[], ['computer'], [], ['cpu']]);
  for (const s of SIMULATIONS) for (const p of s.at) expect(p.sections?.length, `${s.id} in ${p.code}`).toBeGreaterThan(0);
});
it.each(pages)('%s has no way to contact a network', (file) => {
  const page = readFileSync('public/simulators/' + file, 'utf8').replace(/<link rel="canonical"[^>]*>/, '');
  expect(page).not.toMatch(/fetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|new Image|import\(/);
  expect(page).not.toMatch(/(?:src|href)=["']?(?:https?:)?\/\/|url\(["']?(?:https?:)?\/\//);
});
