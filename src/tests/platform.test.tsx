// @vitest-environment jsdom
import type { SupabaseClient } from '@supabase/supabase-js';
import { createWorkspace } from '../data/workspace';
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

function renderAccount(path: string) {
  const client = {
    auth: {
      onAuthStateChange(callback: Function) {
        callback('INITIAL_SESSION', {
          user: {
            id: 'student',
            email: 'sam@example.test',
            email_confirmed_at: '2026-01-01',
          },
        });
        return { data: { subscription: { unsubscribe() {} } } };
      },
    },
  } as unknown as SupabaseClient;
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthGate authClient={client}>
        <App />
      </AuthGate>
    </MemoryRouter>,
  );
}

it('opens the free dashboard after sign-in and keeps the sidebar across sections', () => {
  renderAccount('/sign-in');
  expect(screen.getByText('Welcome, sam!')).toBeTruthy();
  expect(screen.getByText(/No projects yet/)).toBeTruthy();
  expect(screen.getByText(/Start a lesson/)).toBeTruthy();
  const toggle = screen.getByRole('button', { name: 'Toggle sidebar' });
  fireEvent.click(toggle);
  expect(screen.queryByText('My Learning')).toBeNull();
  fireEvent.click(toggle);
  for (const title of [
    'Curriculum',
    'Labs',
    'Projects',
    'ExamPrep',
    'Classwork',
    'Homework',
    'My Projects',
    'My Progress',
    'Account settings',
  ]) {
    fireEvent.click(screen.getByRole('link', { name: title }));
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeTruthy();
  }
  fireEvent.click(screen.getByText('Dashboard'));
  fireEvent.click(screen.getByText('View in My Workspace'));
  expect(screen.getByText('Project outline')).toBeTruthy();
});

it('summarises only the signed-in learner’s local activity', () => {
  createWorkspace().projects.create('Guest work', 'mindmap');
  const workspace = createWorkspace('student');
  workspace.projects.create('My design', 'flowchart');
  workspace.storage.setItem(
    'sqlcraft.activity.v2',
    JSON.stringify({
      1: { attempts: 1, hints: 0, complete: true },
      2: { attempts: 1, hints: 0, complete: true },
    }),
  );
  renderAccount('/workspace');
  expect(screen.getByText('My design')).toBeTruthy();
  expect(screen.queryByText('Guest work')).toBeNull();
  expect(screen.getByText(/Challenges completed · 2/)).toBeTruthy();
});
