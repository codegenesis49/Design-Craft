// SystemsCraft educational CPU. A deliberately small Von Neumann machine so
// pupils can watch the fetch-decode-execute cycle one register transfer at a
// time. It is an educational abstraction, not a real instruction set:
//
// * 16 memory addresses (00-15), each holding an 8-bit value (0-255).
// * Instructions and data share the same memory (Von Neumann).
// * An instruction is one byte: a 4-bit opcode and a 4-bit address operand,
//   so LOAD 10 is stored as 0001 1010 (26 in denary).
// * One general purpose register, the accumulator (ACC).
//
// The simulator is pure: `cycle(state)` returns every intermediate state of
// one complete fetch-decode-execute cycle, so the UI can animate forwards and
// step backwards exactly, and marking can run the same code.

export const MEMORY_SIZE = 16;
export const MAX_VALUE = 255;

export type Opcode = 'HALT' | 'LOAD' | 'STORE' | 'ADD' | 'SUB' | 'INPUT' | 'OUTPUT' | 'JUMP' | 'JUMPZ';

export const OPCODES: { op: Opcode; code: number; label: string; meaning: string; operand: boolean }[] = [
  { op: 'HALT', code: 0, label: 'HALT', meaning: 'Stop the program.', operand: false },
  { op: 'LOAD', code: 1, label: 'LOAD n', meaning: 'Copy the value at address n into the accumulator.', operand: true },
  { op: 'STORE', code: 2, label: 'STORE n', meaning: 'Copy the accumulator into address n.', operand: true },
  { op: 'ADD', code: 3, label: 'ADD n', meaning: 'Add the value at address n to the accumulator.', operand: true },
  { op: 'SUB', code: 4, label: 'SUB n', meaning: 'Subtract the value at address n from the accumulator.', operand: true },
  { op: 'INPUT', code: 5, label: 'INPUT', meaning: 'Read the next input value into the accumulator.', operand: false },
  { op: 'OUTPUT', code: 6, label: 'OUTPUT n', meaning: 'Send the value at address n to the output device.', operand: true },
  { op: 'JUMP', code: 7, label: 'JUMP n', meaning: 'Carry on from address n (put n in the program counter).', operand: true },
  { op: 'JUMPZ', code: 8, label: 'JUMP IF ZERO n', meaning: 'If the accumulator is 0, carry on from address n.', operand: true },
];
const byCode = new Map(OPCODES.map((o) => [o.code, o]));
const byOp = new Map(OPCODES.map((o) => [o.op, o]));

/** Parts of the processor and computer that a step can highlight. */
export type Part =
  | 'pc'
  | 'mar'
  | 'mdr'
  | 'acc'
  | 'cir'
  | 'cu'
  | 'alu'
  | 'cache'
  | 'memory'
  | 'address-bus'
  | 'data-bus'
  | 'control-bus'
  | 'input'
  | 'output'
  | 'clock';

export type Stage = 'ready' | 'fetch' | 'decode' | 'execute' | 'halted';

export type Transfer = {
  bus?: 'address' | 'data' | 'control';
  from: Part;
  to: Part;
  value: number | string;
};

export type Registers = { pc: number; mar: number; mdr: number; acc: number; cir: number };

export type CpuState = {
  regs: Registers;
  memory: number[];
  /** Which address was last read or written (for highlighting). */
  touched?: { address: number; kind: 'read' | 'write' };
  inputs: number[];
  inputIndex: number;
  outputs: number[];
  cycle: number;
  stage: Stage;
  /** Short title of what just happened, for the history list. */
  title: string;
  /** Explanation for the teaching panel. */
  explain: string;
  active: Part[];
  transfer?: Transfer;
  /** Decoded instruction once the control unit has decoded it. */
  decoded?: { op: Opcode; operand: number; text: string };
  halted: boolean;
  zero: boolean;
  overflow: boolean;
  /** A run-time problem (no input left, unknown opcode). */
  error?: string;
  /** Changed register names, for the flash animation. */
  changed: (keyof Registers)[];
};

export const toBinary = (n: number, bits = 8) => (n >>> 0).toString(2).padStart(bits, '0').slice(-bits);
export const pad2 = (n: number) => String(n).padStart(2, '0');

export function encode(op: Opcode, operand = 0) {
  return byOp.get(op)!.code * 16 + (operand & 15);
}

export function decode(value: number): { op: Opcode | null; operand: number; text: string } {
  const code = value >> 4;
  const operand = value & 15;
  const o = byCode.get(code);
  if (!o) return { op: null, operand, text: `${value} (not an instruction)` };
  return { op: o.op, operand, text: o.operand ? `${o.op === 'JUMPZ' ? 'JUMP IF ZERO' : o.op} ${pad2(operand)}` : o.op };
}

/** Reads text such as "LOAD 10", "jump if zero 3", "7" into a memory value. */
export function assemble(text: string): { value: number; kind: 'code' | 'data' } | { error: string } {
  const t = text.trim().toUpperCase().replace(/\s+/g, ' ');
  if (!t) return { value: 0, kind: 'data' };
  if (/^-?\d+$/.test(t)) {
    const n = Number(t);
    if (n < 0 || n > MAX_VALUE) return { error: `Data must be a whole number from 0 to ${MAX_VALUE}.` };
    return { value: n, kind: 'data' };
  }
  if (/^[01]{8}$/.test(t.replace(/ /g, '')) && t.replace(/ /g, '').length === 8) {
    return { value: parseInt(t.replace(/ /g, ''), 2), kind: 'data' };
  }
  const m = /^(HALT|HLT|LOAD|LDA|STORE|STA|ADD|SUB|INPUT|INP|OUTPUT|OUT|JUMP IF ZERO|JUMPZ|JZ|BRZ|JUMP|BRA)(?: (\d+))?$/.exec(t);
  if (!m) return { error: `"${text.trim()}" is not an instruction. Try LOAD, STORE, ADD, SUB, INPUT, OUTPUT, JUMP, JUMP IF ZERO or HALT.` };
  const alias: Record<string, Opcode> = {
    HLT: 'HALT', LDA: 'LOAD', STA: 'STORE', INP: 'INPUT', OUT: 'OUTPUT', 'JUMP IF ZERO': 'JUMPZ', JZ: 'JUMPZ', BRZ: 'JUMPZ', BRA: 'JUMP',
  };
  const op = (alias[m[1]] ?? m[1]) as Opcode;
  const def = byOp.get(op)!;
  if (def.operand && m[2] === undefined) return { error: `${def.label} needs an address from 00 to 15.` };
  const operand = m[2] === undefined ? 0 : Number(m[2]);
  if (operand > 15) return { error: 'Addresses go from 00 to 15 in this processor.' };
  return { value: encode(op, operand), kind: 'code' };
}

export type Program = {
  id: string;
  title: string;
  summary: string;
  /** Memory contents by address, as text ("LOAD 10" or "7"). */
  cells: Record<number, string>;
  inputs?: number[];
  level: 'ks3' | 'core' | 'challenge';
};

export const PROGRAMS: Program[] = [
  {
    id: 'add',
    title: 'Add two numbers',
    summary: 'Calculates 7 + 5 and stores the answer at address 12.',
    cells: { 0: 'LOAD 10', 1: 'ADD 11', 2: 'STORE 12', 3: 'OUTPUT 12', 4: 'HALT', 10: '7', 11: '5', 12: '0' },
    level: 'ks3',
  },
  {
    id: 'subtract',
    title: 'Subtract with input',
    summary: 'Reads two numbers from the keyboard and outputs the first minus the second.',
    cells: { 0: 'INPUT', 1: 'STORE 14', 2: 'INPUT', 3: 'STORE 15', 4: 'LOAD 14', 5: 'SUB 15', 6: 'STORE 13', 7: 'OUTPUT 13', 8: 'HALT', 13: '0', 14: '0', 15: '0' },
    inputs: [9, 4],
    level: 'core',
  },
  {
    id: 'countdown',
    title: 'Countdown loop',
    summary: 'Counts down from 3 to 1 using a loop. Watch the program counter jump backwards.',
    cells: { 0: 'OUTPUT 12', 1: 'LOAD 12', 2: 'SUB 13', 3: 'STORE 12', 4: 'JUMP IF ZERO 6', 5: 'JUMP 0', 6: 'HALT', 12: '3', 13: '1' },
    level: 'core',
  },
  {
    id: 'multiply',
    title: 'Multiply by repeated addition',
    summary: 'Works out 6 × 3 by adding 6 three times. There is no multiply instruction.',
    cells: {
      0: 'LOAD 15', 1: 'ADD 12', 2: 'STORE 15', 3: 'LOAD 13', 4: 'SUB 14', 5: 'STORE 13', 6: 'JUMP IF ZERO 8', 7: 'JUMP 0', 8: 'OUTPUT 15', 9: 'HALT',
      12: '6', 13: '3', 14: '1', 15: '0',
    },
    level: 'challenge',
  },
  {
    id: 'overflow',
    title: 'Overflow',
    summary: 'Adds 200 and 100. The answer does not fit in 8 bits, so the result wraps round.',
    cells: { 0: 'LOAD 10', 1: 'ADD 11', 2: 'STORE 12', 3: 'OUTPUT 12', 4: 'HALT', 10: '200', 11: '100', 12: '0' },
    level: 'challenge',
  },
];

export function programMemory(cells: Record<number, string>) {
  const memory = Array<number>(MEMORY_SIZE).fill(0);
  const kinds = Array<'code' | 'data'>(MEMORY_SIZE).fill('data');
  const errors: Record<number, string> = {};
  for (const [k, text] of Object.entries(cells)) {
    const a = Number(k);
    const r = assemble(text);
    if ('error' in r) errors[a] = r.error;
    else {
      memory[a] = r.value;
      kinds[a] = r.kind;
    }
  }
  return { memory, kinds, errors };
}

export function initialState(memory: number[], inputs: number[] = []): CpuState {
  return {
    regs: { pc: 0, mar: 0, mdr: 0, acc: 0, cir: 0 },
    memory: memory.slice(),
    inputs: inputs.slice(),
    inputIndex: 0,
    outputs: [],
    cycle: 0,
    stage: 'ready',
    title: 'Ready',
    explain: 'The program is in main memory and the program counter holds 00, the address of the first instruction. Press Play or Next step.',
    active: ['pc', 'memory'],
    halted: false,
    zero: true,
    overflow: false,
    changed: [],
  };
}

type Patch = Partial<Omit<CpuState, 'regs'>> & { regs?: Partial<Registers> };

/** Builds the list of micro-steps for one complete fetch-decode-execute cycle. */
export function cycle(start: CpuState): CpuState[] {
  if (start.halted) return [];
  const out: CpuState[] = [];
  let s = start;
  const step = (stage: Stage, title: string, explain: string, active: Part[], patch: Patch = {}) => {
    const regs = { ...s.regs, ...(patch.regs ?? {}) };
    const changed = (Object.keys(patch.regs ?? {}) as (keyof Registers)[]).filter((k) => regs[k] !== s.regs[k]);
    s = {
      ...s,
      touched: undefined,
      transfer: undefined,
      error: undefined,
      ...patch,
      regs,
      stage,
      title,
      explain,
      active,
      changed,
    };
    out.push(s);
  };
  const n = s.cycle + 1;
  const pc = s.regs.pc;
  // FETCH
  step('fetch', `Cycle ${n} · Fetch: the PC holds ${pad2(pc)}`, `The program counter (PC) holds ${pad2(pc)}, the address of the next instruction to fetch.`, ['pc'], { cycle: n, decoded: undefined });
  step('fetch', 'Copy the PC into the MAR', `The address ${pad2(pc)} is copied from the program counter into the memory address register (MAR). The MAR holds the address of the memory location to read from or write to.`, ['pc', 'mar'], {
    regs: { mar: pc },
    transfer: { from: 'pc', to: 'mar', value: pad2(pc) },
  });
  step('fetch', 'Send the address on the address bus', `The MAR puts ${pad2(pc)} on the address bus so main memory knows which location is wanted.`, ['mar', 'address-bus', 'memory'], {
    transfer: { bus: 'address', from: 'mar', to: 'memory', value: pad2(pc) },
  });
  step('fetch', 'Request a memory read', 'The control unit sends a "memory read" signal along the control bus, timed by the clock.', ['cu', 'control-bus', 'memory', 'clock'], {
    transfer: { bus: 'control', from: 'cu', to: 'memory', value: 'READ' },
  });
  const word = s.memory[pc];
  step('fetch', 'Instruction returns to the MDR', `Memory sends the contents of address ${pad2(pc)} (${word}) back along the data bus into the memory data register (MDR). The MDR holds the data or instruction that has just been fetched or is about to be stored.`, ['memory', 'data-bus', 'mdr'], {
    regs: { mdr: word },
    touched: { address: pc, kind: 'read' },
    transfer: { bus: 'data', from: 'memory', to: 'mdr', value: word },
  });
  const nextPc = (pc + 1) % MEMORY_SIZE;
  step('fetch', 'Increment the PC', `The program counter goes up by 1 to ${pad2(nextPc)}, so it points at the next instruction. This happens before the instruction is carried out.`, ['pc'], {
    regs: { pc: nextPc },
  });
  step('fetch', 'Instruction ready to decode', `The instruction is copied from the MDR into the current instruction register (CIR) inside the control unit, ready to be decoded.`, ['mdr', 'cir', 'cu'], {
    regs: { cir: word },
    transfer: { from: 'mdr', to: 'cir', value: word },
  });
  // DECODE
  const d = decode(word);
  if (!d.op) {
    step('decode', 'Unknown instruction', `The control unit cannot decode ${word} (${toBinary(word)}): its opcode ${toBinary(word >> 4, 4)} is not part of this instruction set. The processor stops.`, ['cu', 'cir'], {
      halted: true,
      stage: 'halted',
      error: `Address ${pad2(pc)} holds ${word}, which is data, not an instruction. Did the program run into its data?`,
    });
    s = { ...s, stage: 'halted' };
    out[out.length - 1] = s;
    return out;
  }
  const def = byOp.get(d.op)!;
  step('decode', `Decode: ${d.text}`, `The control unit decodes ${toBinary(word)}. The opcode ${toBinary(word >> 4, 4)} means ${d.op === 'JUMPZ' ? 'JUMP IF ZERO' : d.op}${def.operand ? ` and the operand ${toBinary(d.operand, 4)} is address ${pad2(d.operand)}` : ''}. ${def.meaning.replace(' n', ` ${pad2(d.operand)}`).replace('address n', `address ${pad2(d.operand)}`)}`, ['cu', 'cir'], {
    decoded: { op: d.op, operand: d.operand, text: d.text },
  });
  // EXECUTE
  const a = d.operand;
  const readMemory = (why: string) => {
    step('execute', `Execute: put ${pad2(a)} in the MAR`, `${why} The operand ${pad2(a)} is copied into the MAR.`, ['cir', 'mar'], {
      regs: { mar: a },
      transfer: { from: 'cir', to: 'mar', value: pad2(a) },
    });
    step('execute', 'Address bus and memory read', `The address ${pad2(a)} goes along the address bus and the control unit signals a memory read.`, ['mar', 'address-bus', 'control-bus', 'memory', 'cu'], {
      transfer: { bus: 'address', from: 'mar', to: 'memory', value: pad2(a) },
    });
    const v = s.memory[a];
    step('execute', `Data returns to the MDR`, `The value ${v} at address ${pad2(a)} travels along the data bus into the MDR.`, ['memory', 'data-bus', 'mdr'], {
      regs: { mdr: v },
      touched: { address: a, kind: 'read' },
      transfer: { bus: 'data', from: 'memory', to: 'mdr', value: v },
    });
    return v;
  };
  switch (d.op) {
    case 'HALT':
      step('halted', 'HALT: the program stops', 'The control unit stops fetching instructions. The program has finished.', ['cu'], { halted: true });
      break;
    case 'LOAD': {
      const v = readMemory('LOAD needs the value stored at the operand address.');
      step('execute', `ACC ← ${v}`, `The value ${v} is copied from the MDR into the accumulator (ACC). The accumulator holds the data being worked on and the results of calculations.`, ['mdr', 'acc'], {
        regs: { acc: v },
        zero: v === 0,
        overflow: false,
        transfer: { from: 'mdr', to: 'acc', value: v },
      });
      break;
    }
    case 'ADD':
    case 'SUB': {
      const v = readMemory(`${d.op} needs the value stored at the operand address.`);
      const acc = s.regs.acc;
      const raw = d.op === 'ADD' ? acc + v : acc - v;
      const result = ((raw % 256) + 256) % 256;
      const over = raw !== result;
      step('execute', `ALU: ${acc} ${d.op === 'ADD' ? '+' : '−'} ${v}`, `The arithmetic logic unit (ALU) ${d.op === 'ADD' ? 'adds' : 'subtracts'} the value in the MDR (${v}) ${d.op === 'ADD' ? 'to' : 'from'} the accumulator (${acc}).`, ['acc', 'mdr', 'alu'], {
        transfer: { from: 'mdr', to: 'alu', value: v },
      });
      step(
        'execute',
        `ACC ← ${result}`,
        over
          ? `The true answer, ${raw}, does not fit in 8 bits (0 to 255). This is an overflow, so the accumulator wraps round to ${result}.`
          : `The ALU puts the result, ${result}, into the accumulator.`,
        ['alu', 'acc'],
        { regs: { acc: result }, zero: result === 0, overflow: over, transfer: { from: 'alu', to: 'acc', value: result } },
      );
      break;
    }
    case 'STORE': {
      const acc = s.regs.acc;
      step('execute', `Execute: put ${pad2(a)} in the MAR`, `STORE writes the accumulator to memory. The address ${pad2(a)} is copied into the MAR.`, ['cir', 'mar'], {
        regs: { mar: a },
        transfer: { from: 'cir', to: 'mar', value: pad2(a) },
      });
      step('execute', 'Copy the ACC into the MDR', `The value to store, ${acc}, is copied from the accumulator into the MDR.`, ['acc', 'mdr'], {
        regs: { mdr: acc },
        transfer: { from: 'acc', to: 'mdr', value: acc },
      });
      step('execute', 'Address bus and memory write', `The address goes along the address bus and the control unit signals a memory write.`, ['mar', 'address-bus', 'control-bus', 'cu', 'memory'], {
        transfer: { bus: 'control', from: 'cu', to: 'memory', value: 'WRITE' },
      });
      const memory = s.memory.slice();
      memory[a] = acc;
      step('execute', `Memory[${pad2(a)}] ← ${acc}`, `The value ${acc} travels from the MDR along the data bus and is written into address ${pad2(a)}. Its old value is overwritten.`, ['mdr', 'data-bus', 'memory'], {
        memory,
        touched: { address: a, kind: 'write' },
        transfer: { bus: 'data', from: 'mdr', to: 'memory', value: acc },
      });
      break;
    }
    case 'INPUT': {
      if (s.inputIndex >= s.inputs.length) {
        step('halted', 'Waiting for input', 'INPUT needs a value but there are no input values left. Add more values to the input list and restart.', ['input', 'cu'], {
          halted: true,
          error: 'No input values left.',
        });
        break;
      }
      const v = Math.max(0, Math.min(MAX_VALUE, s.inputs[s.inputIndex]));
      step('execute', `Input ${v} → MDR`, `The input device (keyboard) supplies ${v}. It arrives along the data bus into the MDR.`, ['input', 'data-bus', 'mdr'], {
        regs: { mdr: v },
        inputIndex: s.inputIndex + 1,
        transfer: { bus: 'data', from: 'input', to: 'mdr', value: v },
      });
      step('execute', `ACC ← ${v}`, `The input value is copied into the accumulator.`, ['mdr', 'acc'], {
        regs: { acc: v },
        zero: v === 0,
        overflow: false,
        transfer: { from: 'mdr', to: 'acc', value: v },
      });
      break;
    }
    case 'OUTPUT': {
      const v = readMemory('OUTPUT needs the value stored at the operand address.');
      step('execute', `Output ${v}`, `The value ${v} is sent from the MDR to the output device (the screen).`, ['mdr', 'data-bus', 'output'], {
        outputs: [...s.outputs, v],
        transfer: { bus: 'data', from: 'mdr', to: 'output', value: v },
      });
      break;
    }
    case 'JUMP':
      step('execute', `PC ← ${pad2(a)}`, `JUMP replaces the program counter with ${pad2(a)}. The next fetch will come from address ${pad2(a)} instead of the next address in order.`, ['cir', 'pc', 'cu'], {
        regs: { pc: a },
        transfer: { from: 'cir', to: 'pc', value: pad2(a) },
      });
      break;
    case 'JUMPZ':
      if (s.regs.acc === 0)
        step('execute', `ACC is 0, so PC ← ${pad2(a)}`, `The control unit checks the accumulator. It holds 0, so the jump happens: the program counter becomes ${pad2(a)}.`, ['acc', 'cu', 'pc'], {
          regs: { pc: a },
          transfer: { from: 'cir', to: 'pc', value: pad2(a) },
        });
      else
        step('execute', `ACC is ${s.regs.acc}, no jump`, `The control unit checks the accumulator. It holds ${s.regs.acc}, not 0, so the program counter stays at ${pad2(s.regs.pc)} and the program carries on in order.`, ['acc', 'cu'], {});
      break;
  }
  return out;
}

/** Runs to the end (or a cycle limit) and returns the final state. */
export function run(memory: number[], inputs: number[] = [], maxCycles = 500) {
  let s = initialState(memory, inputs);
  let cycles = 0;
  while (!s.halted && cycles < maxCycles) {
    const steps = cycle(s);
    if (!steps.length) break;
    s = steps[steps.length - 1];
    cycles++;
  }
  return { state: s, cycles, finished: s.halted && !s.error, timedOut: !s.halted };
}

/** A timeline of states that grows one cycle at a time, so Back is exact. */
export class Timeline {
  states: CpuState[];
  constructor(first: CpuState) {
    this.states = [first];
  }
  get last() {
    return this.states[this.states.length - 1];
  }
  /** Makes sure index i exists, computing more cycles if needed. Returns the last valid index. */
  ensure(i: number, maxCycles = 500) {
    while (this.states.length <= i && !this.last.halted && this.last.cycle < maxCycles) {
      const more = cycle(this.last);
      if (!more.length) break;
      this.states.push(...more);
    }
    return Math.min(i, this.states.length - 1);
  }
  /** Index of the last micro-step of the cycle containing i. */
  endOfCycle(i: number) {
    const c = this.states[i];
    const target = c.stage === 'ready' || isCycleEnd(this.states, i) ? c.cycle + 1 : c.cycle;
    let j = i;
    for (;;) {
      const k = this.ensure(j + 1);
      if (k === j) return j;
      if (this.states[k].cycle > target) return j;
      j = k;
    }
  }
}

function isCycleEnd(states: CpuState[], i: number) {
  const next = states[i + 1];
  return !next || next.cycle !== states[i].cycle;
}

/** Predict-the-next-step question for the move from `prev` to `next`. */
export type Prediction = { question: string; options: string[]; answer: number; explain: string };

export function prediction(prev: CpuState, next: CpuState): Prediction | null {
  const opts = (right: string, wrong: string[]) => {
    const all = [right, ...wrong.filter((w, i, a) => w !== right && a.indexOf(w) === i)].slice(0, 4);
    // Deterministic shuffle so the right answer is not always first.
    const shift = (prev.cycle * 7 + next.regs.pc + next.regs.acc) % all.length;
    const shuffled = all.map((_, i) => all[(i + shift) % all.length]);
    return { options: shuffled, answer: shuffled.indexOf(right) };
  };
  if (next.title === 'Copy the PC into the MAR') {
    const r = pad2(prev.regs.pc);
    return {
      question: 'Which value will be copied into the MAR?',
      ...opts(r, [pad2(prev.regs.mar), String(prev.memory[prev.regs.pc]), pad2((prev.regs.pc + 1) % 16)]),
      explain: `The MAR receives the address held in the program counter, ${r}.`,
    };
  }
  if (next.title === 'Increment the PC') {
    const r = pad2(next.regs.pc);
    return {
      question: 'What will the program counter contain next?',
      ...opts(r, [pad2(prev.regs.pc), String(prev.regs.mdr), pad2((prev.regs.pc + 2) % 16)]),
      explain: `The program counter is incremented by 1 to point at the next instruction: ${r}.`,
    };
  }
  if (next.title.startsWith('Instruction returns')) {
    const r = String(next.regs.mdr);
    return {
      question: 'What will arrive in the MDR?',
      ...opts(r, [pad2(prev.regs.mar), String(prev.regs.acc), String(prev.memory[(prev.regs.mar + 1) % 16])]),
      explain: `The MDR receives the contents of address ${pad2(prev.regs.mar)}, which is ${r} (${decode(next.regs.mdr).text}).`,
    };
  }
  if (next.stage === 'decode' && next.decoded) {
    return {
      question: 'Which part of the CPU decodes the instruction?',
      ...opts('Control unit', ['Arithmetic logic unit', 'Program counter', 'Cache']),
      explain: 'The control unit decodes each instruction and then sends signals to carry it out.',
    };
  }
  if (next.changed.includes('acc') && next.stage === 'execute') {
    const r = String(next.regs.acc);
    return {
      question: 'What will the accumulator contain after this step?',
      ...opts(r, [String(prev.regs.acc), String(prev.regs.mdr === next.regs.acc ? prev.regs.acc + 1 : prev.regs.mdr), String((next.regs.acc + 1) % 256)]),
      explain: next.explain,
    };
  }
  if (next.touched?.kind === 'write') {
    const r = pad2(next.touched.address);
    return {
      question: 'Which memory address will change?',
      ...opts(r, [pad2(prev.regs.pc), pad2((next.touched.address + 1) % 16), String(prev.regs.acc)]),
      explain: `STORE writes to the address in the MAR, ${r}.`,
    };
  }
  if (next.changed.includes('pc') && next.stage === 'execute') {
    const r = pad2(next.regs.pc);
    return {
      question: 'Where will the program carry on from?',
      ...opts(r, [pad2(prev.regs.pc), pad2((prev.regs.pc + 1) % 16), '00']),
      explain: next.explain,
    };
  }
  return null;
}
