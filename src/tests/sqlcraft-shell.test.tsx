// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
vi.mock('../sqlcraft/QueryEditor', () => ({ default: () => null }));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

it('uses a separate SQLCraft shell and persists the chosen theme across mounts', async () => {
  const mount = () =>
    render(
      <MemoryRouter initialEntries={['/sqlcraft']}>
        <App />
      </MemoryRouter>,
    );
  let view = mount();
  const nav = await screen.findByRole('navigation', {
    name: 'SQLCraft navigation',
  });
  expect(
    [...nav.querySelectorAll('a')].map((link) => link.textContent?.trim()),
  ).toEqual([
    'Workspace',
    'Learn',
    'Challenges',
    'Progress',
    'Help',
  ]);
  await screen.findByRole('heading', { name: 'SQL Editor' });
  fireEvent.click(screen.getByRole('link', { name: 'Learn' }));
  await screen.findByRole('heading', { name: 'Learn SQL' });
  fireEvent.click(screen.getByRole('link', { name: 'SQLCraft' }));
  await screen.findByRole('heading', { name: 'SQL Editor' });
  expect(
    screen.queryByRole('navigation', { name: 'Main navigation' }),
  ).toBeNull();
  expect(screen.getByText('Export database')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Light theme' }));
  expect(
    view.container.querySelector('.sql-app')?.getAttribute('data-theme'),
  ).toBe('light');
  view.unmount();
  view = mount();
  await screen.findByRole('button', { name: 'Dark theme' });
  expect(
    view.container.querySelector('.sql-app')?.getAttribute('data-theme'),
  ).toBe('light');
  fireEvent.click(screen.getByRole('link', { name: 'ITCraft Lab' }));
  await screen.findByText('Explore our tools');
});
