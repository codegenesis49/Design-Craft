// CPU Lab and Fetch–Decode–Execute simulator: an animated Von Neumann
// processor diagram driven by the pure model in cpu.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, SkipForward, StepForward } from 'lucide-react';
import { usePrefs } from '../shell';
import {
  MEMORY_SIZE,
  OPCODES,
  PROGRAMS,
  Timeline,
  assemble,
  decode,
  initialState,
  pad2,
  prediction,
  programMemory,
  toBinary,
  type CpuState,
  type Part,
  type Prediction,
} from './cpu';
import { Enrich, More, Spec, useLevel } from './common';

type Fmt = 'den' | 'bin';

export const PART_INFO: Record<string, { name: string; spec: string; enrichment?: boolean; text: string; ks3: string }> = {
  cu: { name: 'Control unit (CU)', spec: 'J277 1.1.1', text: 'Decodes each instruction and sends control signals to the other parts so the instruction is carried out. It also controls the timing of the fetch-decode-execute cycle.', ks3: 'The boss of the CPU: it works out what each instruction means and tells the other parts what to do.' },
  alu: { name: 'Arithmetic logic unit (ALU)', spec: 'J277 1.1.1', text: 'Carries out arithmetic (adding, subtracting) and logical operations (comparisons such as AND, OR, NOT and "is it zero?").', ks3: 'The calculator of the CPU: it does the sums and comparisons.' },
  cache: { name: 'Cache', spec: 'J277 1.1.1', text: 'A small amount of very fast memory inside or very close to the CPU. It holds data and instructions that are used often, so the CPU does not have to wait for slower RAM.', ks3: 'A tiny, super-fast memory next to the CPU for things it uses again and again.' },
  pc: { name: 'Program counter (PC)', spec: 'J277 1.1.1', text: 'Holds the memory address of the next instruction to be fetched. It goes up by 1 during each fetch, unless a jump changes it.', ks3: 'Keeps track of where the next instruction is.' },
  mar: { name: 'Memory address register (MAR)', spec: 'J277 1.1.1', text: 'Holds the address of the memory location that is about to be read from or written to.', ks3: 'Holds the address of the memory box the CPU wants to use.' },
  mdr: { name: 'Memory data register (MDR)', spec: 'J277 1.1.1', text: 'Holds the data or instruction that has just been fetched from memory, or that is about to be written to memory.', ks3: 'Holds whatever has just come from memory, or is about to go into it.' },
  acc: { name: 'Accumulator (ACC)', spec: 'J277 1.1.1', text: 'Holds the data currently being processed and the results of calculations from the ALU.', ks3: 'Holds the answer the CPU is working on.' },
  cir: { name: 'Current instruction register (CIR)', spec: 'Beyond GCSE', enrichment: true, text: 'Holds the instruction that is being decoded and executed, split into its opcode and operand. Not required by J277.', ks3: 'Holds the instruction being worked on.' },
  memory: { name: 'Main memory (RAM)', spec: 'J277 1.2.1', text: 'In the Von Neumann architecture, instructions and data are stored together in the same memory. Each location has an address.', ks3: 'Where the program and its data are kept while it runs.' },
  'address-bus': { name: 'Address bus', spec: 'Beyond GCSE', enrichment: true, text: 'Carries memory addresses one way, from the CPU (MAR) to memory.', ks3: 'Carries addresses to memory.' },
  'data-bus': { name: 'Data bus', spec: 'Beyond GCSE', enrichment: true, text: 'Carries data and instructions both ways between the CPU, memory and input/output devices.', ks3: 'Carries data back and forth.' },
  'control-bus': { name: 'Control bus', spec: 'Beyond GCSE', enrichment: true, text: 'Carries control signals such as memory read, memory write and clock pulses.', ks3: 'Carries commands like "read" and "write".' },
  clock: { name: 'Clock', spec: 'J277 1.1.2', text: 'Sends regular pulses that keep every part in step. Clock speed (in GHz) is how many cycles happen each second.', ks3: 'Ticks very fast to keep everything in time.' },
  input: { name: 'Input device', spec: 'KS3', text: 'Supplies data to the CPU, here a keyboard used by the INPUT instruction.', ks3: 'Lets you put data in.' },
  output: { name: 'Output device', spec: 'KS3', text: 'Receives results from the CPU, here a screen used by the OUTPUT instruction.', ks3: 'Shows the results.' },
};

const PATHS: Record<string, string> = {
  'pc>mar': 'M360 104 V120',
  'mar>memory': 'M450 147 H660',
  'cu>memory': 'M140 50 V32 H660',
  'memory>mdr': 'M660 217 H450',
  'mdr>cir': 'M270 217 H255 V150 H222',
  'cir>mar': 'M222 140 H258 V147 H270',
  'mdr>acc': 'M360 244 V260',
  'acc>mdr': 'M360 260 V244',
  'mdr>alu': 'M270 222 H252 V275 H240',
  'alu>acc': 'M240 292 H270',
  'mdr>memory': 'M450 217 H660',
  'input>mdr': 'M525 425 V225 H450',
  'mdr>output': 'M450 225 H640 V425',
  'cir>pc': 'M222 132 H262 V77 H270',
};

function fmt(v: number, f: Fmt, bits = 8) {
  return f === 'bin' ? toBinary(v, bits) : String(v);
}

function Reg({ id, x, y, label, value, f, state, onPick, sub }: { id: Part; x: number; y: number; label: string; value: number; f: Fmt; state: CpuState; onPick: (p: Part) => void; sub?: string }) {
  const on = state.active.includes(id);
  const changed = state.changed.includes(id as never);
  return (
    <g className={`sx-reg${on ? ' on' : ''}`} onClick={() => onPick(id)} role="button" tabIndex={0} aria-label={`${label}: ${value}`} onKeyDown={(e) => e.key === 'Enter' && onPick(id)}>
      <rect x={x} y={y} width="180" height="54" rx="10" />
      <text x={x + 12} y={y + 20} className="sx-reg-name">
        {label}
      </text>
      {sub && (
        <text x={x + 12} y={y + 40} className="sx-reg-sub">
          {sub}
        </text>
      )}
      <g key={changed ? `${state.cycle}-${state.title}` : 'same'} className={changed ? 'sx-flash' : undefined}>
        <rect x={x + 100} y={y + 10} width="72" height="34" rx="6" className="sx-reg-val" />
        <text x={x + 136} y={y + 33} textAnchor="middle" className={`sx-reg-num${f === 'bin' ? ' bin' : ''}`}>
          {fmt(value, f)}
        </text>
      </g>
    </g>
  );
}

export function CpuDiagram({ state, f, onPick, reduced, showEnrichment, speedMs }: { state: CpuState; f: Fmt; onPick: (p: Part) => void; reduced: boolean; showEnrichment: boolean; speedMs: number }) {
  const on = (p: Part) => state.active.includes(p);
  const t = state.transfer;
  const path = t ? PATHS[`${t.from}>${t.to}`] : undefined;
  const busLabel = (b: 'address' | 'data' | 'control', x: number, y: number) => (
    <text x={x} y={y} className="sx-bus-label">
      {b} bus
    </text>
  );
  return (
    <svg viewBox="0 0 920 490" className="sx-cpu" role="group" aria-label="Processor diagram">
      <defs>
        <marker id="sx-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerUnits="userSpaceOnUse" markerWidth="16" markerHeight="16" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10z" className="sx-arrowhead" />
        </marker>
      </defs>
      {/* chip */}
      <rect x="20" y="20" width="450" height="380" rx="22" className="sx-chip" />
      {Array.from({ length: 14 }, (_, i) => (
        <g key={i} className="sx-pin">
          <rect x={44 + i * 30} y="8" width="10" height="12" />
          <rect x={44 + i * 30} y="400" width="10" height="12" />
        </g>
      ))}
      <text x="40" y="44" className="sx-chip-label">
        CPU
      </text>
      {/* control unit */}
      <g className={`sx-unit${on('cu') ? ' on' : ''}`} onClick={() => onPick('cu')} role="button" tabIndex={0} aria-label="Control unit">
        <rect x="40" y="56" width="200" height="140" rx="14" />
        <text x="56" y="80" className="sx-unit-name">
          Control unit
        </text>
        <text x="56" y="98" className="sx-unit-sub">
          {state.decoded ? `Decoded: ${state.decoded.text}` : state.stage === 'fetch' ? 'Fetching…' : 'Decodes instructions'}
        </text>
      </g>
      {showEnrichment && (
        <g className={`sx-reg small${on('cir') ? ' on' : ''}`} onClick={() => onPick('cir')} role="button" tabIndex={0} aria-label={`Current instruction register: ${state.regs.cir}`}>
          <rect x="56" y="112" width="166" height="62" rx="9" />
          <text x="66" y="130" className="sx-reg-name">
            CIR
          </text>
          <text x="66" y="164" className="sx-reg-sub">
            {state.cycle === 0 || (state.cycle === 1 && !state.decoded && !state.changed.includes('cir')) ? '—' : decode(state.regs.cir).text}
          </text>
          <text x="210" y="148" textAnchor="end" className={`sx-reg-num${f === 'bin' ? ' bin' : ''}`}>
            {f === 'bin' ? `${toBinary(state.regs.cir >> 4, 4)} ${toBinary(state.regs.cir & 15, 4)}` : state.regs.cir}
          </text>
        </g>
      )}
      {/* ALU */}
      <g className={`sx-unit alu${on('alu') ? ' on' : ''}`} onClick={() => onPick('alu')} role="button" tabIndex={0} aria-label="Arithmetic logic unit">
        <path d="M40 222 H240 V338 H40 L40 300 L70 280 L40 260 Z" />
        <text x="90" y="262" className="sx-unit-name">
          ALU
        </text>
        <text x="90" y="282" className="sx-unit-sub">
          + − and comparisons
        </text>
        {state.overflow && (
          <text x="90" y="318" className="sx-overflow">
            Overflow!
          </text>
        )}
      </g>
      {/* clock */}
      <g className={`sx-clock${on('clock') ? ' on' : ''}`} onClick={() => onPick('clock')} role="button" tabIndex={0} aria-label="Clock">
        <rect x="40" y="350" width="120" height="36" rx="8" />
        <path d="M52 376 h10 v-14 h10 v14 h10 v-14 h10 v14 h10" className="sx-clock-wave" />
        <text x="152" y="373" textAnchor="end" className="sx-unit-sub">
          clock
        </text>
      </g>
      <Reg id="pc" x={270} y={50} label="PC" sub="program counter" value={state.regs.pc} f={f} state={state} onPick={onPick} />
      <Reg id="mar" x={270} y={120} label="MAR" sub="address register" value={state.regs.mar} f={f} state={state} onPick={onPick} />
      <Reg id="mdr" x={270} y={190} label="MDR" sub="data register" value={state.regs.mdr} f={f} state={state} onPick={onPick} />
      <Reg id="acc" x={270} y={260} label="ACC" sub="accumulator" value={state.regs.acc} f={f} state={state} onPick={onPick} />
      <g className={`sx-unit cache${on('cache') ? ' on' : ''}`} onClick={() => onPick('cache')} role="button" tabIndex={0} aria-label="Cache">
        <rect x="270" y="330" width="180" height="56" rx="10" />
        <text x="284" y="354" className="sx-unit-name">
          Cache
        </text>
        <text x="284" y="374" className="sx-unit-sub">
          fast memory for reused data
        </text>
      </g>
      {/* buses */}
      <g className={`sx-bus control${on('control-bus') ? ' on' : ''}`} onClick={() => onPick('control-bus')}>
        <path d="M140 56 V32 H660" markerEnd="url(#sx-arrow)" />
        {busLabel('control', 500, 26)}
      </g>
      <g className={`sx-bus address${on('address-bus') ? ' on' : ''}`} onClick={() => onPick('address-bus')}>
        <path d="M450 147 H656" markerEnd="url(#sx-arrow)" />
        {busLabel('address', 500, 140)}
      </g>
      <g className={`sx-bus data${on('data-bus') ? ' on' : ''}`} onClick={() => onPick('data-bus')}>
        <path d="M454 217 H656" markerEnd="url(#sx-arrow)" markerStart="url(#sx-arrow)" />
        <path d="M525 425 V225 M640 225 V421" />
        {busLabel('data', 500, 210)}
      </g>
      {/* memory */}
      <g className={`sx-mem${on('memory') ? ' on' : ''}`} onClick={() => onPick('memory')} role="button" tabIndex={0} aria-label="Main memory">
        <rect x="660" y="20" width="250" height="380" rx="16" />
        <text x="676" y="44" className="sx-unit-name">
          Main memory (RAM)
        </text>
        {state.memory.map((v, a) => {
          const col = a < 8 ? 0 : 1;
          const row = a % 8;
          const x = 672 + col * 118;
          const y = 56 + row * 42;
          const cls = state.touched?.address === a ? ` ${state.touched.kind}` : '';
          const next = state.regs.pc === a && !state.halted ? ' next' : '';
          return (
            <g key={a} className={`sx-cell${cls}${next}`}>
              <rect x={x} y={y} width="110" height="36" rx="6" />
              <text x={x + 8} y={y + 22} className="sx-addr">
                {pad2(a)}
              </text>
              <text x={x + 102} y={y + 23} textAnchor="end" className={`sx-cellv${f === 'bin' ? ' bin' : ''}`}>
                {fmt(v, f)}
              </text>
            </g>
          );
        })}
      </g>
      {/* input / output */}
      <g className={`sx-io${on('input') ? ' on' : ''}`} onClick={() => onPick('input')}>
        <rect x="478" y="425" width="96" height="52" rx="10" />
        <text x="526" y="447" textAnchor="middle" className="sx-unit-sub">
          ⌨ input
        </text>
        <text x="526" y="467" textAnchor="middle" className="sx-io-val">
          {state.inputs.slice(state.inputIndex).join(', ') || '—'}
        </text>
      </g>
      <g className={`sx-io${on('output') ? ' on' : ''}`} onClick={() => onPick('output')}>
        <rect x="592" y="425" width="96" height="52" rx="10" />
        <text x="640" y="447" textAnchor="middle" className="sx-unit-sub">
          🖥 output
        </text>
        <text x="640" y="467" textAnchor="middle" className="sx-io-val">
          {state.outputs.join(', ') || '—'}
        </text>
      </g>
      {/* moving value */}
      {t && path && (
        <g key={`${state.cycle}-${state.title}`} className={`sx-token ${t.bus ?? 'reg'}`}>
          {!reduced && <path d={path} className="sx-token-trail" />}
          <g>
            {!reduced && <animateMotion dur={`${Math.max(0.35, (speedMs * 0.6) / 1000)}s`} fill="freeze" path={path} />}
            <rect x="-26" y="-13" width="52" height="26" rx="13" transform={reduced ? `translate(${endOf(path)})` : undefined} />
            <text textAnchor="middle" y="5" transform={reduced ? `translate(${endOf(path)})` : undefined}>
              {typeof t.value === 'number' ? fmt(t.value, f) : t.value}
            </text>
          </g>
        </g>
      )}
    </svg>
  );
}

function endOf(path: string) {
  const nums = path.match(/[MHV]\s*-?\d+(\s+-?\d+)?/g) ?? [];
  let x = 0;
  let y = 0;
  for (const n of nums) {
    const [cmd, ...rest] = n.trim().split(/\s+|(?<=[MHV])/).filter(Boolean);
    if (cmd === 'M') [x, y] = rest.map(Number);
    if (cmd === 'H') x = Number(rest[0]);
    if (cmd === 'V') y = Number(rest[0]);
  }
  return `${x} ${y}`;
}

const STAGES = ['fetch', 'decode', 'execute'] as const;

export type CpuWorkspaceProps = {
  cells: Record<number, string>;
  onCellsChange?: (c: Record<number, string>) => void;
  inputs: number[];
  onInputsChange?: (v: number[]) => void;
  editable?: boolean;
  /** off: no questions; optional: pupil can turn on; forced: always on. */
  predict?: 'optional' | 'forced';
  onPredict?: (index: number, choice: number, correct: boolean) => void;
  answered?: Record<number, number>;
  programPicker?: boolean;
  onProgram?: (id: string) => void;
  initialPart?: Part;
};

export function CpuWorkspace({ cells, onCellsChange, inputs, onInputsChange, editable, predict = 'optional', onPredict, answered, programPicker, onProgram, initialPart }: CpuWorkspaceProps) {
  const { reduced } = usePrefs();
  const { level } = useLevel();
  const enrichment = level === 'challenge';
  const { memory, kinds, errors } = useMemo(() => programMemory(cells), [cells]);
  const key = JSON.stringify([memory, inputs]);
  const timeline = useRef<Timeline>(new Timeline(initialState(memory, inputs)));
  const [tlKey, setTlKey] = useState(key);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [stopAt, setStopAt] = useState<number | null>(null);
  const [speed, setSpeed] = useState(3);
  const [f, setF] = useState<Fmt>('den');
  const [explain, setExplain] = useState(true);
  const [predictOn, setPredictOn] = useState(predict === 'forced');
  const [question, setQuestion] = useState<{ index: number; q: Prediction; choice?: number } | null>(null);
  const [score, setScore] = useState({ right: 0, asked: 0 });
  const [picked, setPicked] = useState<Part | null>(initialPart ?? null);
  const [tab, setTab] = useState<'memory' | 'history' | 'instructions'>('memory');

  if (tlKey !== key) {
    timeline.current = new Timeline(initialState(memory, inputs));
    setTlKey(key);
    setI(0);
    setPlaying(false);
    setQuestion(null);
  }
  const tl = timeline.current;
  const state = tl.states[Math.min(i, tl.states.length - 1)];
  const speedMs = [2600, 1900, 1300, 800, 450, 220][speed - 1] ?? 1300;

  const go = useCallback(
    (target: number, ask = true) => {
      setPicked(null);
      const t = tl.ensure(target);
      if ((predictOn || predict === 'forced') && ask && t === i + 1) {
        const q = prediction(tl.states[i], tl.states[t]);
        if (q && !(answered && answered[t] !== undefined)) {
          setQuestion({ index: t, q });
          setPlaying(false);
          return false;
        }
      }
      setQuestion(null);
      setI(t);
      return t !== i;
    },
    [tl, i, predictOn, predict, answered],
  );

  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      if (stopAt !== null && i >= stopAt) {
        setPlaying(false);
        setStopAt(null);
        return;
      }
      const moved = go(i + 1);
      if (!moved && !question) setPlaying(false);
      if (tl.states[Math.min(i + 1, tl.states.length - 1)]?.halted) setPlaying(false);
    }, speedMs);
    return () => clearTimeout(id);
  }, [playing, i, speedMs, go, stopAt, question, tl]);

  const answer = (choice: number) => {
    if (!question || question.choice !== undefined) return;
    const correct = choice === question.q.answer;
    setQuestion({ ...question, choice });
    setScore((s) => ({ right: s.right + (correct ? 1 : 0), asked: s.asked + 1 }));
    onPredict?.(question.index, choice, correct);
  };
  const carryOn = () => {
    if (!question) return;
    setI(question.index);
    setQuestion(null);
  };

  const restart = () => {
    setI(0);
    setPlaying(false);
    setQuestion(null);
    setStopAt(null);
    setPicked(null);
  };
  const execInstruction = () => {
    setPlaying(false);
    setQuestion(null);
    setPicked(null);
    setI(tl.endOfCycle(i));
  };
  const runCycle = () => {
    setStopAt(tl.endOfCycle(i));
    setPlaying(true);
  };

  const info = picked ? PART_INFO[picked] : null;
  const history = tl.states.slice(1, i + 1);
  const finished = state.halted;

  const setCell = (a: number, text: string) => {
    if (!onCellsChange) return;
    const next = { ...cells };
    if (text.trim() === '') delete next[a];
    else next[a] = text;
    onCellsChange(next);
  };

  return (
    <div className="sx-cpu-layout">
      <section className="sx-cpu-main" aria-label="Simulator">
        <div className="sx-toolbar" role="toolbar" aria-label="Simulator controls">
          {programPicker && (
            <label>
              Program{' '}
              <select aria-label="Program" onChange={(e) => onProgram?.(e.target.value)} defaultValue="">
                <option value="" disabled>
                  Choose…
                </option>
                {PROGRAMS.filter((p) => level !== 'ks3' || p.level === 'ks3' || p.level === 'core').map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button className="lx-btn sm" onClick={restart} title="Restart" aria-label="Restart">
            <RotateCcw size={15} />
          </button>
          <button className="lx-btn sm" onClick={() => go(i - 1, false)} disabled={i === 0} aria-label="Previous step" title="Previous step">
            <ChevronLeft size={15} />
          </button>
          <button className="lx-btn sm primary" onClick={() => setPlaying((p) => !p)} disabled={finished || !!question} aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? <Pause size={15} /> : <Play size={15} />} {playing ? 'Pause' : 'Play'}
          </button>
          <button className="lx-btn sm" onClick={() => go(i + 1)} disabled={finished || !!question} aria-label="Next step" title="Next step">
            <ChevronRight size={15} /> Step
          </button>
          <span className="sx-toggles">
            {predict === 'optional' && (
              <label>
                <input type="checkbox" checked={predictOn} onChange={(e) => setPredictOn(e.target.checked)} /> Predict the next step
              </label>
            )}
            <More label="Options">
              <button className="lx-btn sm" onClick={runCycle} disabled={finished || !!question}>
                <StepForward size={15} /> Play one full cycle
              </button>
              <button className="lx-btn sm" onClick={execInstruction} disabled={finished || !!question}>
                <SkipForward size={15} /> Execute instruction
              </button>
              <label className="sx-speed">
                Speed
                <input type="range" min={1} max={6} value={speed} onChange={(e) => setSpeed(+e.target.value)} aria-label="Animation speed" />
              </label>
              {level !== 'ks3' && (
                <label>
                  <input type="checkbox" checked={f === 'bin'} onChange={(e) => setF(e.target.checked ? 'bin' : 'den')} /> Binary
                </label>
              )}
              <label>
                <input type="checkbox" checked={explain} onChange={(e) => setExplain(e.target.checked)} /> Explanations
              </label>
            </More>
          </span>
        </div>
        <div className="sx-stages" aria-label="Stage">
          {STAGES.map((s) => (
            <span key={s} className={`sx-stage ${s}${state.stage === s ? ' on' : ''}`}>
              {s === 'fetch' ? 'Fetch' : s === 'decode' ? 'Decode' : 'Execute'}
            </span>
          ))}
          <span className="sx-cycle">{state.cycle ? `Cycle ${state.cycle}` : 'Not started'}</span>
          {state.halted && !state.error && <span className="sx-done">Program finished</span>}
          {state.error && <span className="sx-error">{state.error}</span>}
        </div>
        <CpuDiagram state={state} f={f} onPick={setPicked} reduced={reduced} showEnrichment={level !== 'ks3'} speedMs={speedMs} />
      </section>
      <aside className="sx-cpu-side">
        {question ? (
          <div className="sx-predict" role="dialog" aria-label="Predict the next step">
            <h3>Predict: {question.q.question}</h3>
            <div className="sx-predict-options">
              {question.q.options.map((o, k) => (
                <button
                  key={o}
                  className={`lx-btn${question.choice !== undefined ? (k === question.q.answer ? ' right' : k === question.choice ? ' wrong' : '') : ''}`}
                  onClick={() => answer(k)}
                  disabled={question.choice !== undefined}
                >
                  {o}
                </button>
              ))}
            </div>
            {question.choice !== undefined && (
              <>
                <p className={question.choice === question.q.answer ? 'ok' : 'fail'}>
                  {question.choice === question.q.answer ? 'Correct. ' : 'Not quite. '}
                  {question.q.explain}
                </p>
                <button className="lx-btn primary sm" onClick={carryOn} autoFocus>
                  Show me <ChevronRight size={14} />
                </button>
              </>
            )}
          </div>
        ) : info ? (
          <section className="sx-explain sx-info" aria-live="polite">
            <strong>
              {info.name} {info.enrichment ? <Enrich /> : <Spec>{info.spec}</Spec>}
            </strong>
            <p>{level === 'ks3' ? info.ks3 : info.text}</p>
            <button className="lx-btn xs ghost" onClick={() => setPicked(null)}>
              Close
            </button>
          </section>
        ) : (
          explain && (
            <div className={`sx-explain ${state.stage}`} aria-live="polite">
              <strong>{state.title}</strong>
              <p>{state.explain}</p>
            </div>
          )
        )}
        {(predictOn || predict === 'forced') && score.asked > 0 && (
          <p className="lx-note" role="status">
            Predictions: {score.right} of {score.asked} correct.
          </p>
        )}
        <section className="sx-card">
          <div className="sx-tabs small" role="tablist" aria-label="Simulator details">
            {(
              [
                ['memory', editable ? 'Your program' : 'Memory'],
                ['history', 'History'],
                ['instructions', 'Instructions'],
              ] as const
            ).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </div>
          {tab === 'memory' && (
            <>
              {editable && <p className="sx-small">Type an instruction, such as LOAD 14, or a number in each box. Then press Play.</p>}
              <table className="sx-memtable">
                <thead>
                  <tr>
                    <th>Addr</th>
                    <th>Contents</th>
                    {f === 'bin' && <th>Binary</th>}
                    <th>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: MEMORY_SIZE }, (_, a) => {
                    const v = state.memory[a];
                    const text = cells[a] ?? '';
                    const d = decode(v);
                    const shown = kinds[a] === 'code' ? d.text : String(v);
                    const cls = [state.regs.pc === a && !state.halted ? 'next' : '', state.touched?.address === a ? state.touched.kind : '', errors[a] ? 'bad' : ''].join(' ');
                    return (
                      <tr key={a} className={cls}>
                        <td className="lx-mono">{pad2(a)}</td>
                        <td>
                          {editable ? (
                            <input
                              className="sx-cell-input"
                              value={text}
                              aria-label={`Address ${pad2(a)}`}
                              placeholder="0"
                              onChange={(e) => setCell(a, e.target.value)}
                              title={errors[a]}
                            />
                          ) : (
                            <span className="lx-mono">{shown}</span>
                          )}
                        </td>
                        {f === 'bin' && <td className="lx-mono">{kinds[a] === 'code' ? `${toBinary(v >> 4, 4)} ${toBinary(v & 15, 4)}` : toBinary(v)}</td>}
                        <td className="lx-mono">{v}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {Object.entries(errors).map(([a, e]) => (
                <p key={a} className="sx-err">
                  {pad2(Number(a))}: {e}
                </p>
              ))}
              {(onInputsChange || inputs.length > 0) && (
                <label className="sx-inputs">
                  Input values (comma separated)
                  <input
                    defaultValue={inputs.join(', ')}
                    readOnly={!onInputsChange}
                    aria-label="Input values"
                    onBlur={(e) =>
                      onInputsChange?.(
                        e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean)
                          .map(Number)
                          .filter((n) => Number.isFinite(n)),
                      )
                    }
                  />
                </label>
              )}
            </>
          )}
          {tab === 'history' && (
            <ol className="sx-history">
              {history.length === 0 && <li className="muted">Nothing has run yet.</li>}
              {history.map((s, k) => (
                <li key={k} className={`${s.stage}${k === history.length - 1 ? ' current' : ''}`}>
                  <button onClick={() => setI(k + 1)}>{s.title}</button>
                </li>
              ))}
            </ol>
          )}
          {tab === 'instructions' && (
            <>
              <table className="sx-ops">
                <tbody>
                  {OPCODES.map((o) => (
                    <tr key={o.op}>
                      <td className="lx-mono">{o.label}</td>
                      {enrichment && <td className="lx-mono">{toBinary(o.code, 4)}</td>}
                      <td>{o.meaning}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="sx-small">A made-up set for learning, like the Little Man Computer. Real processors have hundreds of instructions.</p>
            </>
          )}
        </section>
      </aside>
    </div>
  );
}

export function useProgramCells(initial = 'add') {
  const p = PROGRAMS.find((x) => x.id === initial)!;
  const [cells, setCells] = useState<Record<number, string>>(p.cells);
  const [inputs, setInputs] = useState<number[]>(p.inputs ?? []);
  const load = (id: string) => {
    const q = PROGRAMS.find((x) => x.id === id);
    if (!q) return;
    setCells(q.cells);
    setInputs(q.inputs ?? []);
  };
  return { cells, setCells, inputs, setInputs, load };
}

export { assemble };
