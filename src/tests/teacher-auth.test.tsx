// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
afterEach(cleanup);
import { AuthGate } from '../auth/AuthGate';

function Where() {
  const { pathname } = useLocation();
  return <output data-testid="where">{pathname}</output>;
}

function client(accountType: string | null, session: Session | null) {
  const from = vi.fn(() => ({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({
          data: accountType ? { account_type: accountType } : null,
          error: null,
        }),
      }),
    }),
  }));
  return {
    from,
    rpc: vi.fn(),
    auth: {
      signUp: vi.fn().mockResolvedValue({ data: {}, error: null }),
      signInWithPassword: vi.fn(),
      signOut: vi.fn(),
      onAuthStateChange(cb: (e: string, s: Session | null) => void) {
        cb('INITIAL_SESSION', session);
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    },
  } as unknown as SupabaseClient & { from: typeof from };
}
const verified = {
  user: { id: 'u1', email: 't@example.test', email_confirmed_at: '2026-01-01', app_metadata: {}, user_metadata: {} },
} as unknown as Session;

it('opens the teacher card immediately and switches between Register and Sign in', () => {
  render(
    <MemoryRouter initialEntries={['/register']}>
      <AuthGate authClient={client(null, null)}><Where /></AuthGate>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Teacher' }));
  expect(screen.getByRole('heading', { name: 'Teacher workspace' })).toBeTruthy();
  expect(screen.getByLabelText('Confirm password')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(screen.queryByLabelText('Confirm password')).toBeNull();
  expect(screen.getByRole('button', { name: 'Forgot password?' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Register' }));
  expect(screen.getByLabelText('Display name')).toBeTruthy();
});

it('registers a teacher with a server-side account type request', async () => {
  const c = client(null, null);
  render(
    <MemoryRouter initialEntries={['/teacher-access']}>
      <AuthGate authClient={c}><Where /></AuthGate>
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Ms Example' } });
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'teacher@example.test' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'long-password' } });
  fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'long-password' } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Create teacher account' })));
  expect(c.auth.signUp).toHaveBeenCalledWith(expect.objectContaining({
    email: 'teacher@example.test',
    options: expect.objectContaining({ data: { account_type: 'teacher', display_name: 'Ms Example' } }),
  }));
  expect(screen.getByRole('status').textContent).toMatch(/verify your email/);
});

it('rejects mismatched passwords before contacting the server', async () => {
  const c = client(null, null);
  render(
    <MemoryRouter initialEntries={['/teacher-access']}>
      <AuthGate authClient={c}><Where /></AuthGate>
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'A' } });
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'a@example.test' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'long-password' } });
  fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'other-password' } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Create teacher account' })));
  expect(screen.getByRole('alert').textContent).toMatch(/do not match/);
  expect(c.auth.signUp).not.toHaveBeenCalled();
});

const approved = {
  user: { ...verified.user, app_metadata: { itcraft_role: 'teacher' } },
} as unknown as Session;

it('routes an approved teacher (protected app role) to the teacher dashboard', async () => {
  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <AuthGate authClient={client(null, approved)}><Where /></AuthGate>
    </MemoryRouter>,
  );
  expect(await screen.findByRole('heading', { name: /^Good (morning|afternoon|evening)|ITCraft Live/ })).toBeTruthy();
});

it('does not grant teacher tools from a self-chosen teacher profile', async () => {
  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <AuthGate authClient={client('teacher', verified)}><Where /></AuthGate>
    </MemoryRouter>,
  );
  await act(async () => {});
  expect(screen.queryByRole('heading', { name: /Teacher dashboard/ })).toBeNull();
});

it('keeps learners out of teacher routes even with edited user metadata', async () => {
  const learner = {
    user: { ...verified.user, user_metadata: { account_type: 'teacher' } },
  } as unknown as Session;
  render(
    <MemoryRouter initialEntries={['/teacher/dashboard']}>
      <AuthGate authClient={client('independent_learner', learner)}><Where /></AuthGate>
    </MemoryRouter>,
  );
  await act(async () => {});
  expect(screen.queryByRole('heading', { name: /Teacher dashboard/ })).toBeNull();
  expect(screen.getByRole('heading', { level: 1 }).textContent).not.toMatch(/Teacher/);
});

it('opens a reset screen from teacher sign in and confirms the email was sent', async () => {
  const c = client(null, null);
  const reset = vi.fn().mockResolvedValue({ data: {}, error: null });
  Object.assign(c.auth, { resetPasswordForEmail: reset });
  render(
    <MemoryRouter initialEntries={['/teacher-sign-in']}>
      <AuthGate authClient={c}><Where /></AuthGate>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
  expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'teacher@example.test' } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Send reset link' })));
  expect(reset).toHaveBeenCalledWith('teacher@example.test', expect.objectContaining({ redirectTo: expect.stringContaining('?recover=1') }));
  expect(screen.getByRole('heading', { name: 'Check your inbox' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Back to sign in' }));
  expect(screen.getByLabelText('Password')).toBeTruthy();
});
