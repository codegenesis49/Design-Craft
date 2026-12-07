// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';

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
  await screen.findByRole('navigation', { name: 'SQLCraft navigation' });
  expect(
    screen.queryByRole('navigation', { name: 'Main navigation' }),
  ).toBeNull();
  expect(screen.queryByRole('button', { name: 'Export database' })).toBeNull();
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
  fireEvent.click(screen.getByRole('link', { name: 'DesignCraft' }));
  await screen.findByRole('navigation', { name: 'Main navigation' });
});
