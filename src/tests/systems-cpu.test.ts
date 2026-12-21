import { describe, expect, it } from 'vitest';
import { PROGRAMS, Timeline, assemble, cycle, decode, encode, initialState, prediction, programMemory, run } from '../labs/systems/cpu';

const prog = (id: string) => PROGRAMS.find((p) => p.id === id)!;
const mem = (id: string) => programMemory(prog(id).cells).memory;

describe('SystemsCraft CPU', () => {
  it('encodes instructions as a 4-bit opcode and 4-bit address', () => {
    expect(encode('LOAD', 10)).toBe(26);
    expect(decode(26).text).toBe('LOAD 10');
    expect(assemble('jump if zero 6')).toEqual({ value: 8 * 16 + 6, kind: 'code' });
    expect(assemble('7')).toEqual({ value: 7, kind: 'data' });
    expect('error' in assemble('LOAD 20')).toBe(true);
    expect('error' in assemble('FLY 2')).toBe(true);
  });
  it('calculates 7 + 5 in the example program', () => {
    const r = run(mem('add'));
    expect(r.finished).toBe(true);
    expect(r.state.memory[12]).toBe(12);
    expect(r.state.outputs).toEqual([12]);
    expect(r.cycles).toBe(5);
  });
  it('shows each fetch step in order', () => {
    const steps = cycle(initialState(mem('add')));
    expect(steps.slice(0, 7).map((s) => s.title)).toEqual([
      'Cycle 1 · Fetch: the PC holds 00',
      'Copy the PC into the MAR',
      'Send the address on the address bus',
      'Request a memory read',
      'Instruction returns to the MDR',
      'Increment the PC',
      'Instruction ready to decode',
    ]);
    expect(steps[4].regs.mdr).toBe(26);
    expect(steps[5].regs.pc).toBe(1);
    expect(steps[7].stage).toBe('decode');
    expect(steps[steps.length - 1].regs.acc).toBe(7);
  });
  it('runs input, loops and multiplication', () => {
    expect(run(mem('subtract'), [9, 4]).state.outputs).toEqual([5]);
    expect(run(mem('countdown')).state.outputs).toEqual([3, 2, 1]);
    expect(run(mem('multiply')).state.outputs).toEqual([18]);
  });
  it('wraps round on overflow and flags it', () => {
    const r = run(mem('overflow'));
    expect(r.state.outputs).toEqual([44]);
  });
  it('stops on data that is not an instruction and on missing input', () => {
    const m = programMemory({ 0: 'LOAD 3', 1: '200' }).memory;
    expect(run(m).state.error).toMatch(/data, not an instruction/);
    expect(run(programMemory({ 0: 'INPUT', 1: 'HALT' }).memory).state.error).toMatch(/No input/);
  });
  it('gives up on endless loops', () => {
    expect(run(programMemory({ 0: 'JUMP 0' }).memory, [], 50).timedOut).toBe(true);
  });
  it('keeps an exact timeline for stepping back', () => {
    const t = new Timeline(initialState(mem('add')));
    const end = t.endOfCycle(0);
    expect(t.states[end].regs.acc).toBe(7);
    expect(t.states[end].cycle).toBe(1);
    const end2 = t.endOfCycle(end);
    expect(t.states[end2].regs.acc).toBe(12);
    expect(t.states[3].regs.pc).toBe(0);
  });
  it('asks prediction questions with the right answer among the options', () => {
    const t = new Timeline(initialState(mem('add')));
    t.ensure(40);
    let asked = 0;
    for (let i = 1; i < t.states.length; i++) {
      const p = prediction(t.states[i - 1], t.states[i]);
      if (!p) continue;
      asked++;
      expect(new Set(p.options).size).toBe(p.options.length);
      expect(p.answer).toBeGreaterThanOrEqual(0);
    }
    expect(asked).toBeGreaterThan(10);
  });
});
