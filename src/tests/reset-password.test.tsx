// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AuthGate } from '../auth/AuthGate';
import { startAuth } from '../auth/startup';

const pupil = {
  user: { id: 'p1', email: 'sam@example.test', email_confirmed_at: '2026-01-01', app_metadata: {}, user_metadata: {} },
};
function open(path: string, session: unknown = null, extra: object = {}) {
  const client = {
    auth: {
      onAuthStateChange(cb: (e: string, s: unknown) => void) {
        cb('INITIAL_SESSION', session);
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
      ...extra,
    },
  } as unknown as SupabaseClient;
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthGate authClient={client}><p /></AuthGate>
    </MemoryRouter>,
  );
}
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) =>
  act(async () => void fireEvent.click(screen.getByRole('button', { name })));

beforeEach(() => { sessionStorage.clear(); localStorage.clear(); });
afterEach(() => { cleanup(); history.replaceState(null, '', '/'); });

it('carries the typed email to the reset page and back', async () => {
  open('/login');
  type('Email', 'sam@example.test');
  await press('Forgot password?');
  expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeTruthy();
  expect((screen.getByLabelText('Email address') as HTMLInputElement).value).toBe('sam@example.test');
  await press('Back to sign in');
  expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('sam@example.test');
});

it('shows and hides the password', async () => {
  open('/login');
  const box = screen.getByLabelText('Password') as HTMLInputElement;
  expect(box.type).toBe('password');
  await press('Show password');
  expect(box.type).toBe('text');
  await press('Hide password');
  expect(box.type).toBe('password');
});

it('checks, saves and confirms a new password', async () => {
  const updateUser = vi.fn()
    .mockResolvedValueOnce({ error: { code: 'same_password', message: 'raw' } })
    .mockResolvedValue({ error: null });
  open('/reset-password', pupil, { updateUser });
  expect(screen.getByText('sam@example.test')).toBeTruthy();
  type('New password', 'long-password');
  type('Confirm new password', 'other-password');
  await press('Save new password');
  expect(screen.getByRole('alert').textContent).toMatch(/do not match/);
  expect(updateUser).not.toHaveBeenCalled();
  type('Confirm new password', 'long-password');
  await press('Save new password');
  expect(screen.getByRole('alert').textContent).toMatch(/already your password/);
  await press('Save new password');
  expect(updateUser).toHaveBeenLastCalledWith({ password: 'long-password' });
  expect(screen.getByRole('heading', { name: 'Password changed' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Go to your dashboard' }).getAttribute('href')).toBe('/dashboard');
});

it('asks for a new link when the reset page is opened without one', () => {
  open('/reset-password');
  expect(screen.getByRole('alert').textContent).toMatch(/reset link has expired/);
});

it('sends an expired reset link to the reset page, not to email confirmation', async () => {
  history.replaceState(null, '', '/?recover=1&error_code=otp_expired#error=access_denied&error_code=otp_expired');
  await startAuth(() => ({ auth: { initialize: async () => ({ error: null }) } }) as unknown as SupabaseClient);
  expect(location.search + location.hash).toBe('#/forgot-password?problem=expired');
});

it('lets a guest and a pupil sign out from the home page', async () => {
  open('/guest/dashboard');
  fireEvent.click(screen.getByRole('link', { name: 'ITCraft Lab' }));
  await press('Sign out');
  expect(screen.getByRole('link', { name: 'Sign in' })).toBeTruthy();
  expect(sessionStorage.getItem('itcraft.visitor')).toBeNull();
  cleanup();
  const signOut = vi.fn().mockResolvedValue({ error: null });
  open('/', pupil, { signOut });
  await press('Sign out');
  expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
});
