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

it('exposes all nine tools and keeps working labs directly accessible', () => {
  render(
    <MemoryRouter>
      <AuthGate authClient={null}>
        <App />
      </AuthGate>
    </MemoryRouter>,
  );
  expect(screen.getAllByRole('banner')).toHaveLength(1);
  expect(screen.queryByText(/Hospital self-service/)).toBeNull();
  expect(
    screen.queryByRole('link', {
      name: /^(Labs|Projects|Explore labs|Explore projects)$/,
    }),
  ).toBeNull();
  expect(screen.getByText('Explore our tools')).toBeTruthy();
  const labs = within(screen.getByRole('main'));
  expect(
    labs
      .getAllByRole('heading', { level: 3 })
      .slice(0, 9)
      .map((h) => h.textContent),
  ).toEqual([
    'FormCraft',
    'SQLCraft',
    'DesignCraft',
    'CodeCraft',
    'NetworkCraft',
    'ExamPrep',
    'SystemsCraft',
    'LogicCraft',
    'IoTCraft',
  ]);
  expect(
    labs
      .getByRole('link', { name: 'support@itcraftlab.uk' })
      .getAttribute('href'),
  ).toBe('mailto:support@itcraftlab.uk');
  expect(labs.getByText('FormCraft').closest('a')?.getAttribute('href')).toBe(
    '/formcraft',
  );
  expect(labs.getByText('SQLCraft').closest('a')?.getAttribute('href')).toBe(
    '/sqlcraft',
  );
  expect(labs.queryByText('Whiteboards')).toBeNull();
  expect(
    screen.getByRole('link', { name: 'Whiteboards' }).getAttribute('href'),
  ).toBe('/whiteboard');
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
  fireEvent.click(screen.getByText('Explore project'));
  expect(screen.getByText('Project outline')).toBeTruthy();
  fireEvent.click(screen.getByText('View in My Workspace'));
  expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy();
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

it('opens the free dashboard after sign-in and keeps the sidebar across sections', async () => {
  renderAccount('/sign-in');
  expect(screen.getByText('Welcome back!')).toBeTruthy();
  expect(screen.getByText(/No saved projects yet/)).toBeTruthy();
  expect(screen.getByText(/Start building your first project/)).toBeTruthy();
  const toggle = screen.getByRole('button', { name: 'Toggle sidebar' });
  fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(toggle);
  for (const title of [
    'Curriculum',
    'Labs',
    'Projects',
    'ExamPrep',
    'Homework',
    'Assignments',
    'My Whiteboards',
    'My Projects',
    'My Progress',
    'Account settings',
  ]) {
    fireEvent.click(
      within(screen.getByRole('complementary')).getByRole('link', {
        name: title === 'Account settings' ? 'Settings' : title,
      }),
    );
    // Homework pages load on demand.
    expect(
      await screen.findByRole('heading', { level: 1, name: title }, { timeout: 5000 }),
    ).toBeTruthy();
  }
  fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }));
  fireEvent.click(screen.getByText('Explore project'));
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
  expect(
    screen.getByText('Completed activities').parentElement?.textContent,
  ).toBe('2Completed activities');
  expect(screen.getByText('4%')).toBeTruthy();
  fireEvent.click(screen.getByText('Completed activities'));
  expect(screen.getByText(/2 of 46 challenges complete/)).toBeTruthy();
});

it.each(['/formcraft', '/labs/formcraft'])(
  'opens the bundled studio without login at %s',
  (path) => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <AuthGate authClient={null}>
          <App />
        </AuthGate>
      </MemoryRouter>,
    );
    expect(screen.getByTitle('FormCraft Studio').getAttribute('src')).toBe(
      './formcraft/index.html',
    );
  },
);

it('keeps guest projects accessible from the old projects bookmark', () => {
  const project = createWorkspace().projects.create(
    'My guest flowchart',
    'flowchart',
  );
  render(
    <MemoryRouter initialEntries={['/projects']}>
      <AuthGate authClient={null}>
        <App />
      </AuthGate>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('My DesignCraft projects'));
  expect(screen.getByText(project.name)).toBeTruthy();
  expect(screen.getByText('Open').getAttribute('href')).toBe(
    '/projects/' + project.id,
  );
});

it.each([
  ['/account', 'Account settings'],
  ['/workspace/projects', 'My Projects'],
  ['/workspace/progress', 'My Progress'],
  ['/workspace/projects/mobile-registration', 'Mobile Registration System'],
])('preserves the protected bookmark %s', (path, title) => {
  renderAccount(path);
  expect(screen.getByRole('heading', { name: title, level: 1 })).toBeTruthy();
});

it('offers guests the lesson library and links to each course without signing in', async () => {
  render(
    <MemoryRouter initialEntries={['/guest/dashboard']}>
      <AuthGate authClient={null}>
        <App />
      </AuthGate>
    </MemoryRouter>,
  );
  const main = within(await screen.findByRole('main'));
  const links = within(await main.findByRole('navigation', { name: 'Curriculum' }));
  expect(links.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '/guest/curriculum',
    '/guest/curriculum?course=ks3-computing',
    '/guest/curriculum?course=j836-r050',
    '/guest/curriculum?course=j277-p1',
    '/guest/curriculum?course=j277-p2',
  ]);
  expect(screen.getAllByRole('link', { name: 'Curriculum' }).some(
    (link) => link.getAttribute('href') === '/guest/curriculum',
  )).toBe(true);
});
