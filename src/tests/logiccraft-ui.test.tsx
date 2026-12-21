// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { Studio, type StudioWork } from '../labs/logic/ui/Studio';
import { challengeById, startCircuit } from '../labs/logic/challenges';

afterEach(cleanup);

function Harness({ teacher = true, mode = 'demonstration' as const, n = 31 }) {
  const c = challengeById(String(n))!;
  const [work, setWork] = useState<StudioWork>({ circuit: startCircuit(c), tested: [] });
  return <Studio challenge={c} work={work} onWork={setWork} mode={mode} teacher={teacher} />;
}

describe('LogicCraft studio', () => {
  it('renders a debugging challenge with its faulty circuit, scene and sidebar', () => {
    render(<Harness mode={'guided' as never} teacher={false} />);
    expect(document.querySelectorAll('[data-node]').length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText('Smart streetlight')).toBeTruthy();
    expect(screen.getAllByText(/Check my circuit/).length).toBeGreaterThan(0);
    expect(screen.queryByRole('region', { name: /Teacher demonstration controls/ })).toBeNull();
  });

  it('teacher demonstration mode can hide the output and introduce a hidden fault', () => {
    vi.useFakeTimers();
    render(<Harness />);
    const bar = screen.getByRole('region', { name: /Teacher demonstration controls/ });
    expect(bar).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hide output' }));
    const lamp = document.querySelector('[data-type="streetlight"]')!;
    expect(lamp.getAttribute('aria-label')).toMatch(/hidden/);
    const gates = () => [...document.querySelectorAll('[data-node]')].map((n) => n.getAttribute('data-type')).sort().join(',');
    const before = gates();
    fireEvent.click(screen.getByRole('button', { name: 'Introduce a fault' }));
    act(() => vi.advanceTimersByTime(50));
    const chip = screen.getByRole('button', { name: /Fault active/ });
    expect(chip.textContent).not.toMatch(/swapped|removed/);
    expect(gates()).not.toBe(before);
    fireEvent.click(screen.getByRole('button', { name: 'Reset demonstration' }));
    expect(gates()).toBe(before);
    vi.useRealTimers();
  });
});
