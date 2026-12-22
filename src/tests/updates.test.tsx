// @vitest-environment jsdom
import { Suspense } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { checkVersion, hasUnsavedWork, lazyPage, lazyPart, mainScript, mayReload, PageBoundary } from '../shared/updates';

const page = (name: string) => `<!doctype html><script type="module" crossorigin src="./assets/${name}.js"></script>`;
const reload = vi.fn();
const missing = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'));

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  sessionStorage.clear();
  document.head.innerHTML = '<script type="module" src="./assets/index-old.js"></script>';
  reload.mockReset();
  vi.stubGlobal('location', { ...window.location, href: 'http://localhost/', reload });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const published = (html: string | null) =>
  vi.stubGlobal('fetch', vi.fn(async () => {
    if (html === null) throw new TypeError('offline');
    return new Response(html);
  }));
async function open(kind: typeof lazyPage) {
  const Page = kind(missing as never);
  render(<><textarea defaultValue="my answer" /><Suspense fallback="…"><Page /></Suspense></>);
  await act(() => vi.advanceTimersByTimeAsync(3000));
}

it('reads the version from index.html', async () => {
  expect(mainScript(page('index-Ab_9-x'))).toBe('assets/index-Ab_9-x.js');
  published(page('index-new'));
  expect(await checkVersion()).toBe('new');
  published(page('index-old'));
  expect(await checkVersion()).toBe('same');
  published(null);
  expect(await checkVersion()).toBe('offline');
});

it('refreshes a page once after an update, then stops', async () => {
  published(page('index-new'));
  await open(lazyPage);
  expect(reload).toHaveBeenCalledTimes(1);
  cleanup();
  // The refresh somehow gave the old version again: no second refresh.
  await open(lazyPage);
  expect(reload).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('alert').textContent).toMatch(/has been updated/);
});

it('never refreshes by itself when the version is unchanged or offline', async () => {
  for (const html of [page('index-old'), null]) {
    published(html);
    await open(lazyPage);
    expect(screen.getByRole('alert').textContent).toMatch(/did not load/);
    cleanup();
  }
  expect(reload).not.toHaveBeenCalled();
});

it('keeps the rest of the page, and never refreshes over unsaved work', async () => {
  published(page('index-new'));
  await open(lazyPart);
  expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('my answer');
  expect(screen.getByRole('button', { name: 'Refresh' })).toBeTruthy();
  cleanup();
  const warn = (e: Event) => e.preventDefault();
  window.addEventListener('beforeunload', warn);
  expect(hasUnsavedWork()).toBe(true);
  await open(lazyPage);
  window.removeEventListener('beforeunload', warn);
  expect(hasUnsavedWork()).toBe(false);
  expect(reload).not.toHaveBeenCalled();
});

it('does not refresh when it cannot remember having done so', () => {
  vi.stubGlobal('sessionStorage', { getItem: () => { throw new Error('blocked'); } });
  expect(mayReload('assets/index-old.js')).toBe(false);
});

it('recovers from a short network drop without a message', async () => {
  const load = vi.fn().mockRejectedValueOnce(new TypeError('network')).mockResolvedValue({ default: () => <h1>Lab</h1> });
  const Page = lazyPage(load);
  render(<Suspense fallback="…"><Page /></Suspense>);
  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(screen.getByRole('heading').textContent).toBe('Lab');
});

it('shows a way back when a page breaks', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const Broken = () => { throw new Error('secret detail'); };
  render(<PageBoundary><Broken /></PageBoundary>);
  expect(screen.getByRole('alert').textContent).toMatch(/Something went wrong/);
  expect(document.body.textContent).not.toMatch(/secret detail/);
});
