// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});

it('starts on cream, saves a choice and keeps it for the next visit', async () => {
  let colour = await import('../reading/colour');
  expect(document.documentElement.dataset.tint).toBe('cream');
  colour.setTint('green');
  vi.resetModules();
  colour = await import('../reading/colour');
  expect(document.documentElement.dataset.tint).toBe('green');
  // An older ExamPrep background never replaces a site colour already chosen.
  colour.adoptTint('blue');
  expect(document.documentElement.dataset.tint).toBe('green');
});

it('carries over the older ExamPrep and IoTCraft backgrounds', async () => {
  localStorage.setItem('itcraft.iotcraft.prefs.v1', '{"tint":"blue"}');
  await import('../reading/colour');
  expect(document.documentElement.dataset.tint).toBe('blue');
  localStorage.clear();
  vi.resetModules();
  const { adoptTint } = await import('../reading/colour');
  adoptTint('grey');
  expect(document.documentElement.dataset.tint).toBe('grey');
});

it('leaves dark mode when a page colour is picked', async () => {
  const { ColourMenu } = await import('../reading/colour');
  const light = vi.fn();
  render(<ColourMenu dark onPick={light} />);
  fireEvent.click(screen.getByRole('button', { name: 'Page colour' }));
  fireEvent.click(screen.getByRole('button', { name: 'Grey' }));
  expect(light).toHaveBeenCalledOnce();
});

it('keeps body text readable on every page colour', () => {
  const css = readFileSync('public/reading-colours.css', 'utf8');
  const blocks = [...css.matchAll(/^:root(?:\[data-tint='(\w+)'\])? \{([^}]*)\}/gm)];
  expect(blocks).toHaveLength(5);
  const read = (body: string) =>
    Object.fromEntries(
      [...body.matchAll(/--tint-([\w-]+): (#\w{6})/g)].map((m) => [m[1], m[2]]),
    );
  const light = (hex: string) =>
    [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const base = read(blocks[0][2]);
  for (const [, name, body] of blocks) {
    const t = { ...base, ...read(body) };
    for (const paper of [t.page, t['page-2'], t.card])
      for (const ink of [t.ink, t['ink-soft']])
        expect(
          (light(paper) + 0.05) / (light(ink) + 0.05),
          `${ink} on ${name ?? 'cream'} ${paper}`,
        ).toBeGreaterThanOrEqual(4.5);
  }
});
