// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AuthGate } from '../auth/AuthGate';
import { clearPersonalLeftovers, guestHostExpired, noteAccount } from '../auth/leave';
import JoinWhiteboard from '../whiteboard/Join';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function leaveThings() {
  localStorage.setItem('itcraft.wb.seat', '{"token":"t"}');
  localStorage.setItem('itcraft.pending', '{}');
  localStorage.setItem('itcraft.theme', '"dark"');
  localStorage.setItem('itcraft.user.a:designcraft.projects', 'work');
  for (const k of ['itcraft.live.player', 'itcraft.wb.draft.1.1', 'examprep.secure.p1', 'itcraft.assignment']) sessionStorage.setItem(k, 'x');
}

it('clears seats and drafts but keeps saved work and display choices', () => {
  leaveThings();
  clearPersonalLeftovers();
  expect(sessionStorage.length).toBe(0);
  expect(Object.keys(localStorage).sort()).toEqual(['itcraft.theme', 'itcraft.user.a:designcraft.projects']);
});

it('clears them when another account signs in, not when the same one returns', () => {
  noteAccount('a');
  leaveThings();
  noteAccount('a');
  expect(sessionStorage.getItem('itcraft.live.player')).toBe('x');
  noteAccount('b');
  expect(sessionStorage.getItem('itcraft.live.player')).toBeNull();
  expect(localStorage.getItem('itcraft.wb.seat')).toBeNull();
});

it('ends an old guest host sign-in only', () => {
  const user = (is_anonymous: boolean, hours: number) =>
    ({ is_anonymous, created_at: new Date(Date.now() - hours * 3600_000).toISOString() }) as never;
  expect(guestHostExpired(user(true, 13))).toBe(true);
  expect(guestHostExpired(user(true, 3))).toBe(false);
  expect(guestHostExpired(user(false, 900))).toBe(false);
  expect(guestHostExpired(undefined)).toBe(false);
});

it('signs out on this computer even when the server cannot be reached', async () => {
  const reload = vi.fn();
  vi.stubGlobal('location', { ...window.location, hash: '', reload });
  leaveThings();
  localStorage.setItem('sb-project-auth-token', 'session');
  const client = {
    auth: {
      onAuthStateChange(cb: (e: string, s: Session) => void) {
        cb('INITIAL_SESSION', { user: { id: 'a', email: 'a@example.test', email_confirmed_at: '2026-01-01', app_metadata: {}, user_metadata: {} } } as never);
        return { data: { subscription: { unsubscribe() {} } } };
      },
      signOut: vi.fn(async () => ({ error: new Error('Failed to fetch') })),
    },
    rpc: vi.fn(async () => ({ data: null, error: { message: 'offline' } })),
  } as unknown as SupabaseClient;
  render(<MemoryRouter initialEntries={['/dashboard']}><AuthGate authClient={client}>x</AuthGate></MemoryRouter>);
  await act(async () => fireEvent.click(screen.getAllByRole('button', { name: 'Sign out' })[0]));
  expect(localStorage.getItem('sb-project-auth-token')).toBeNull();
  expect(localStorage.getItem('itcraft.wb.seat')).toBeNull();
  expect(reload).toHaveBeenCalledOnce();
});

const seat = (at: number) => JSON.stringify({ token: 'tok', name: 'Ada L', title: 'Networks', at });
const show = () => render(<MemoryRouter><JoinWhiteboard client={null} /></MemoryRouter>);

it('asks before giving a new tab the last pupil’s whiteboard seat', () => {
  localStorage.setItem('itcraft.wb.seat', seat(Date.now()));
  show();
  expect(screen.getByRole('heading').textContent).toBe('Are you Ada L?');
  fireEvent.click(screen.getByRole('button', { name: /someone else/ }));
  expect(screen.getByRole('heading').textContent).toBe('Join Whiteboard');
  expect(localStorage.getItem('itcraft.wb.seat')).toBeNull();
});

it('returns to the board after a refresh, and forgets a seat from an earlier lesson', () => {
  sessionStorage.setItem('itcraft.wb.seat', seat(Date.now()));
  show();
  expect(screen.queryByRole('heading', { name: 'Join Whiteboard' })).toBeNull();
  cleanup();
  sessionStorage.clear();
  localStorage.setItem('itcraft.wb.seat', seat(Date.now() - 4 * 3600_000));
  show();
  expect(screen.getByRole('heading').textContent).toBe('Join Whiteboard');
});
