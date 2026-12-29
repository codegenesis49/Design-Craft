// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { classAccount, cleanCode, inviteLink } from '../classroom/api';
import { minutes } from '../examprep/results/api';
import { DeliveryForm, deliveryWords } from '../lessons/assessments/DeliveryForm';
import type { Delivery } from '../lessons/model';
import { TaskView, type ViewTask } from '../lessons/TaskView';

afterEach(cleanup);

describe('class accounts', () => {
  it('reads a code however it is typed, and makes an invitation link', () => {
    expect(cleanCode(' abc-123 ')).toBe('ABC123');
    expect(inviteLink('ABC123')).toMatch(/#\/join\/ABC123$/);
  });
  it('trusts only the mark the server sets, never what a user can edit', () => {
    expect(classAccount({ app_metadata: { classroom_account: true }, user_metadata: {} } as any)).toBe(true);
    expect(classAccount({ app_metadata: {}, user_metadata: { classroom_account: true } } as any)).toBe(false);
    expect(classAccount(null)).toBe(false);
  });
  it('writes time on screen in words', () => {
    expect([minutes(35), minutes(95), minutes(120), minutes(5400)]).toEqual(['35 sec', '1 min 35 sec', '2 min', '1 hr 30 min']);
  });
});

describe('how work is taken', () => {
  function Form({ start = {} }: { start?: Delivery }) {
    const [d, set] = useState<Delivery>(start);
    return <><DeliveryForm type="mock" mode="set" value={d} onChange={set} /><output>{JSON.stringify(d)}</output></>;
  }
  it('examination conditions take away hints, instant answers and changes', () => {
    const { container } = render(<Form start={{ feedback: 'on_submit', hints: true }} />);
    fireEvent.change(screen.getByLabelText('Conditions'), { target: { value: 'exam' } });
    expect(JSON.parse(container.querySelector('output')!.textContent!)).toEqual({ feedback: 'teacher', hints: false, conditions: 'exam', resubmit: false });
    expect(screen.queryByLabelText('Hints')).toBeNull();
    expect(deliveryWords({ conditions: 'exam', hints: false }).join()).toContain('Examination conditions, no help');
  });
});

describe('hints in assigned work', () => {
  const task: ViewTask = { id: '1', kind: 'file', body: { prompt: 'Upload it' }, marks: 1, extra: { help: 'First', hints: ['Second'] } };
  it('open one at a time and are counted with the answer', () => {
    const seen: any[] = [];
    function Page() { const [r, set] = useState<any>(); return <TaskView task={task} response={r} onChange={(x) => { seen.push(x); set(x); }} />; }
    render(<Page />);
    expect(screen.queryByText('First')).toBeNull();
    fireEvent.click(screen.getByText('Need a hint?'));
    expect(screen.getByText('First')).toBeTruthy();
    expect(screen.queryByText('Second')).toBeNull();
    fireEvent.click(screen.getByText('Show another hint'));
    expect(seen).toEqual([{ hints: 1 }, { hints: 2 }]);
    expect(screen.queryByText('Show another hint')).toBeNull();
  });
});
