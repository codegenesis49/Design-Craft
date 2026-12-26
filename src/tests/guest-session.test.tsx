// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AuthGate } from '../auth/AuthGate';
import { guestPage } from '../learning/session';

function Page() {
  const { pathname } = useLocation();
  return <h1>{pathname}</h1>;
}
function open(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Link to="/dashboard">pupil link</Link>
      <AuthGate authClient={null}><Page /></AuthGate>
    </MemoryRouter>,
  );
}
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('remembers a guest on the start page without asking them to sign in', () => {
  open('/guest/dashboard');
  fireEvent.click(screen.getByRole('link', { name: 'ITCraft Lab' }));
  expect(screen.getByRole('heading').textContent).toBe('/');
  expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Create account' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('href')).toBe('/guest/dashboard');
});

it.each(['/', '/labs', '/systemscraft'])('still knows the guest after a reload at %s', (path) => {
  open('/guest/dashboard').unmount();
  open(path);
  expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('href')).toBe('/guest/dashboard');
});

it('sends a guest to the guest dashboard, and anyone else to sign in', () => {
  const first = open('/dashboard');
  expect(screen.getByRole('heading').textContent).toBe('Welcome back');
  first.unmount();
  open('/guest/dashboard');
  fireEvent.click(screen.getByText('pupil link'));
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Welcome back!');
});

it('keeps the work a guest saved in this browser before', () => {
  localStorage.setItem('sqlcraft.activity.v2', '{"1":{"attempts":1,"hints":0,"complete":true}}');
  open('/guest/progress');
  expect(screen.getByText(/1 SQL challenges completed/)).toBeTruthy();
});

it('ends the guest session only when asked', () => {
  open('/guest/dashboard');
  fireEvent.click(screen.getAllByRole('button', { name: 'End session' })[0]);
  expect(screen.getByRole('heading').textContent).toBe('/');
  expect(screen.getByRole('link', { name: 'Sign in' })).toBeTruthy();
  expect(sessionStorage.getItem('itcraft.visitor')).toBeNull();
});

it('puts ExamPrep in the guest menu and on the guest dashboard', () => {
  open('/guest/dashboard');
  const menu = screen.getAllByRole('link', { name: 'ExamPrep' })[0];
  expect(screen.getByRole('navigation', { name: 'ExamPrep' })).toBeTruthy();
  fireEvent.click(menu);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('ExamPrep');
  expect(screen.getByRole('link', { name: /Full papers/ }).getAttribute('href')).toBe('/examprep/mocks');
});

it('maps only dashboard pages a guest can use', () => {
  expect(guestPage('/dashboard')).toBe('/guest/dashboard');
  expect(guestPage('/dashboard/exam-prep')).toBe('/guest/exam-prep');
  expect(guestPage('/dashboard/curriculum/ta1')).toBe('/curriculum/ta1');
  for (const p of ['/dashboard/class', '/dashboard/homework', '/account', '/teacher/dashboard'])
    expect(guestPage(p)).toBeNull();
});
