// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AuthGate } from '../auth/AuthGate';
import { emailProblem, ResendEmail } from '../auth/ResendEmail';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const button = () => screen.getByRole('button', { name: /Resend email/ }) as HTMLButtonElement;
const pass = (seconds: number) => act(async () => void vi.advanceTimersByTime(seconds * 1000));
const press = () => act(async () => void fireEvent.click(button()));

it('counts down for a minute, sends once, then counts down again', async () => {
  const send = vi.fn().mockResolvedValue({ error: null });
  render(<ResendEmail send={send} />);
  expect(button().textContent).toBe('Resend email in 1:00');
  expect(button().disabled).toBe(true);
  await pass(15);
  expect(button().textContent).toBe('Resend email in 0:45');
  await press();
  expect(send).not.toHaveBeenCalled();
  await pass(45);
  expect(button().textContent).toBe('Resend email');
  await press();
  expect(send).toHaveBeenCalledTimes(1);
  expect(screen.getByText(/on its way/)).toBeTruthy();
  expect(button().textContent).toBe('Resend email in 1:00');
});

it('explains the hourly email limit', async () => {
  const send = vi.fn().mockResolvedValue({
    error: { status: 429, code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' },
  });
  render(<ResendEmail send={send} />);
  await pass(60);
  await press();
  expect(screen.getByRole('alert').textContent).toMatch(/limit for sending emails.*about an hour/);
  expect(screen.queryByText(/on its way/)).toBeNull();
});

it("uses the server's own wait when it gives one", async () => {
  const send = vi.fn().mockResolvedValue({
    error: {
      status: 429,
      code: 'over_email_send_rate_limit',
      message: 'For security purposes, you can only request this after 27 seconds.',
    },
  });
  render(<ResendEmail send={send} />);
  await pass(60);
  await press();
  expect(button().textContent).toBe('Resend email in 0:27');
  expect(screen.getByRole('alert').textContent).toMatch(/a moment ago/);
});

it('lets the pupil try again straight away after a connection failure', async () => {
  render(<ResendEmail send={vi.fn().mockRejectedValue(new Error('offline'))} />);
  await pass(60);
  await press();
  expect(screen.getByRole('alert').textContent).toMatch(/Could not reach/);
  expect(button().disabled).toBe(false);
});

it('leaves other failures to the caller', () => {
  expect(emailProblem({ status: 422, message: 'Password is too weak' })).toBeNull();
});

async function register(signUp: unknown, resend = vi.fn()) {
  const client = {
    auth: {
      signUp,
      resend,
      onAuthStateChange(cb: (e: string, s: null) => void) {
        cb('INITIAL_SESSION', null);
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    },
  } as unknown as SupabaseClient;
  render(
    <MemoryRouter initialEntries={['/register?role=student']}>
      <AuthGate authClient={client}><p /></AuthGate>
    </MemoryRouter>,
  );
  const fill = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fill('First name', 'Sam');
  fill('Last name', 'Example');
  fill('Email', 'sam@example.test');
  fill('Password', 'long-password');
  fill('Confirm password', 'long-password');
  await act(async () =>
    void fireEvent.click(
      screen.getAllByRole('button', { name: 'Create account' }).find((b) => b.getAttribute('type') === 'submit')!,
    ),
  );
}

it('offers the countdown after a pupil signs up and resends to the same address', async () => {
  const resend = vi.fn().mockResolvedValue({ data: {}, error: null });
  await register(vi.fn().mockResolvedValue({ data: {}, error: null }), resend);
  expect(screen.getByRole('heading', { name: 'Check your inbox' })).toBeTruthy();
  await pass(60);
  await press();
  expect(resend).toHaveBeenCalledWith(expect.objectContaining({ type: 'signup', email: 'sam@example.test' }));
});

it('shows the email limit message on the sign-up form and keeps what was typed', async () => {
  await register(
    vi.fn().mockResolvedValue({
      data: {},
      error: { status: 429, code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' },
    }),
  );
  expect(screen.getByRole('alert').textContent).toMatch(/limit for sending emails/);
  expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('sam@example.test');
});
