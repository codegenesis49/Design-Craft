// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Countdown } from '../examprep/ui/Timer';

beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ now: new Date('2026-12-30T02:00:00Z') }); });
afterEach(() => { cleanup(); vi.useRealTimers(); });
const wait = (s: number) => act(() => { vi.advanceTimersByTime(s * 1000); });
const time = () => screen.getByRole('timer').textContent;

it('shows no timer until the student asks, and starts its clock then', () => {
  render(<Countdown id="p 1" minutes={90} />);
  wait(600);
  expect(screen.queryByRole('timer')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Show timer' }));
  expect(time()).toBe('1:30:00');
  wait(60);
  expect(time()).toBe('1:29:00');
});

it('does not count the hours a paper was closed', () => {
  const first = render(<Countdown id="p 1" minutes={90} />);
  fireEvent.click(screen.getByRole('button', { name: 'Show timer' }));
  wait(120);
  first.unmount();
  vi.setSystemTime(new Date('2026-12-30T09:00:00Z'));
  render(<Countdown id="p 1" minutes={90} />);
  expect(time()).toBe('1:28:00');
});

it('does not count the time a computer was asleep', () => {
  render(<Countdown id="p 1" minutes={90} />);
  fireEvent.click(screen.getByRole('button', { name: 'Show timer' }));
  wait(10);
  vi.setSystemTime(new Date('2026-12-30T08:00:00Z'));
  wait(1);
  expect(time()).toBe('1:29:50');
});

it('gives a second go of the same paper a new clock, hidden again', () => {
  const first = render(<Countdown id="p 1" minutes={90} />);
  fireEvent.click(screen.getByRole('button', { name: 'Show timer' }));
  wait(300);
  first.unmount();
  render(<Countdown id="p 2" minutes={90} />);
  expect(screen.queryByRole('timer')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Show timer' }));
  expect(time()).toBe('1:30:00');
});
