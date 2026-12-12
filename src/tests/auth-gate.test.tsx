// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { createWorkspace } from '../data/workspace';
import { AuthGate } from '../auth/AuthGate';

function ProtectedPage() {
  const { pathname, search } = useLocation();
  return <h1>{pathname}{search}</h1>;
}

it('waits for session discovery and returns to a protected deep link after sign-in', async () => {
  let emit: (session: Session | null) => void = () => {};
  const signIn = vi.fn().mockResolvedValue({ error: null, data: { user: null } });
  const unsubscribe = vi.fn();
  const signOut = vi.fn(async () => { emit(null); return { error: null }; });
  const client = {
    auth: {
      onAuthStateChange: (callback: (event: string, session: Session | null) => void) => {
        emit = session => callback('SESSION_CHANGED', session);
        return { data: { subscription: { unsubscribe } } };
      },
      signInWithPassword: signIn,
      signOut,
    },
  } as unknown as SupabaseClient;

  const view = render(<MemoryRouter initialEntries={['/dashboard']}>
    <AuthGate authClient={client}><ProtectedPage /></AuthGate>
  </MemoryRouter>);
  expect(screen.getByRole('status').textContent).toMatch(/checking/i);
  expect(screen.queryByRole('heading')).toBeNull();

  act(() => emit(null));
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'student@example.test' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sign in' })));
  expect(signIn).toHaveBeenCalledWith({ email: 'student@example.test', password: 'test-password' });

  act(() => emit({ user: { id: 'test-user' } } as Session));
  expect(screen.getByRole('heading').textContent).toBe('Sign in to ITCraft Lab');

  act(() => emit({ user: { id: 'test-user', email_confirmed_at: '2026-01-01' } } as Session));
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('My Workspace');
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sign out' })));
  expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(screen.getByRole('heading').textContent).toBe('Sign in to ITCraft Lab');
  view.unmount();
  expect(unsubscribe).toHaveBeenCalledOnce();
});

it('keeps protected content hidden when deployment configuration is missing', () => {
  const view = render(<MemoryRouter initialEntries={['/account']}>
    <AuthGate authClient={null}><ProtectedPage /></AuthGate>
  </MemoryRouter>);
  expect(screen.getByRole('alert').textContent).toMatch(/unavailable/);
  expect(screen.queryByRole('heading', { name: '/' })).toBeNull();
  view.unmount();
});

it.each(['/', '/projects', '/sqlcraft', '/sqlcraft/studio'])('allows guests at %s', path => {
  const view = render(<MemoryRouter initialEntries={[path]}>
    <AuthGate authClient={null}><ProtectedPage /></AuthGate>
  </MemoryRouter>);
  expect(screen.getByRole('heading').textContent).toBe(path);
  view.unmount();
});

it.each(['teacher', 'independent_learner'])('requests verified registration for %s', async role => {
  const signUp = vi.fn().mockResolvedValue({ data: { session: null }, error: null });
  const client = { auth: { signUp, onAuthStateChange(callback: Function) {
    callback('INITIAL_SESSION', null);
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  } } } as unknown as SupabaseClient;
  const view = render(<MemoryRouter initialEntries={['/register']}>
    <AuthGate authClient={client}><ProtectedPage /></AuthGate>
  </MemoryRouter>);
  fireEvent.change(screen.getByLabelText('Account type'), {target: {value: role}});
  fireEvent.change(screen.getByLabelText('Email'), {target: {value: 'example@example.test'}});
  fireEvent.change(screen.getByLabelText('Password'), {target: {value: 'test-password'}});
  fireEvent.click(screen.getByRole('button', {name: 'Register'}));
  expect((await screen.findByRole('status')).textContent).toMatch(/verify your email/);
  expect(signUp).toHaveBeenCalledWith(expect.objectContaining({
    options: {data: {account_type: role}, emailRedirectTo: window.location.origin + '/'},
  }));
  view.unmount();
});

it('separates projects, backups, database names and progress for guests and two users', () => {
  const guest = createWorkspace();
  const first = createWorkspace('first');
  const second = createWorkspace('second');
  guest.projects.create('Old work','flowchart');
  first.projects.create('Private work','mindmap');
  first.storage.setItem('sqlcraft.activity.v2','saved');
  expect(second.projects.list()).toEqual([]);
  expect(second.backupRecords()).toEqual({});
  expect(second.storage.getItem('sqlcraft.activity.v2')).toBeNull();
  expect(new Set([guest.database, first.database, second.database]).size).toBe(3);
  expect(createWorkspace('first').projects.list().map(p=>p.name)).toEqual(['Private work']);
  expect(guest.projects.list().map(p=>p.name)).toEqual(['Old work']);
  localStorage.clear();
});
