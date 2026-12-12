// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthGate } from '../auth/AuthGate';
import App from '../App';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

it('exposes all five shortcuts and keeps working labs directly accessible', () => {
  render(
    <MemoryRouter>
      <AuthGate authClient={null}>
        <App />
      </AuthGate>
    </MemoryRouter>,
  );
  const labs = within(
    screen.getByRole('navigation', { name: 'Lab shortcuts' }),
  );
  expect(labs.getAllByRole('link').map((link) => link.textContent)).toEqual([
    'SQLCraft',
    'DesignCraft',
    'FormCraft',
    'CodeCraft',
    'NetworkCraft',
  ]);
  expect(labs.getByText('SQLCraft').closest('a')?.getAttribute('href')).toBe(
    '/sqlcraft',
  );
  fireEvent.click(labs.getByText('DesignCraft'));
  expect(
    screen.getByRole('navigation', { name: 'Main navigation' }),
  ).toBeTruthy();
});

it('keeps the project library public and the personal project preview protected', () => {
  render(
    <MemoryRouter initialEntries={['/project-library']}>
      <AuthGate authClient={null}>
        <App />
      </AuthGate>
    </MemoryRouter>,
  );
  expect(
    screen.getByRole('heading', { name: 'Mobile Registration System' }),
  ).toBeTruthy();
  fireEvent.click(screen.getByText('View in My Workspace'));
  expect(
    screen.getByRole('heading', { name: 'Sign in to ITCraft Lab' }),
  ).toBeTruthy();
  expect(screen.queryByText('Project outline')).toBeNull();
});
