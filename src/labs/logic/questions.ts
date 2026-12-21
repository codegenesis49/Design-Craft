// Reusable LogicCraft assessment questions in GCSE (OCR J277 2.4) style.
// Each question carries the metadata ExamPrep and the teacher dashboard need
// to assign it (specification, topic, subtopic, difficulty, marks, scenario,
// input definitions, required behaviour, allowed components, marking
// criteria, model solution and misconception feedback). Answers are marked
// automatically: truth tables by value, expressions and circuits by
// equivalence over every input combination, never by matching text.
import { equivalent, evalAst, parse, combinationsOf, type Ast } from './expr';
import { challengeById } from './challenges';

export type QuestionType =
  | 'identify-gate'
  | 'complete-table'
  | 'complete-circuit'
  | 'draw-from-expression'
  | 'expression-from-circuit'
  | 'predict-output'
  | 'diagnose-fault'
  | 'build-from-scenario'
  | 'explain-suitability';

export type LogicQuestion = {
  id: string;
  type: QuestionType;
  specification: 'OCR J277';
  topic: '2.4 Boolean logic';
  subtopic: string;
  difficulty: 1 | 2 | 3;
  marks: number;
  scenario?: string;
  prompt: string;
  /** Input definitions, e.g. { A: "1 when it is dark" }. */
  inputs?: Record<string, string>;
  /** Required behaviour as an expression over the inputs (hidden from pupils). */
  behaviour?: string;
  allowed?: string[];
  /** Multiple choice options with misconception feedback for wrong ones. */
  options?: { text: string; correct?: boolean; feedback: string }[];
  /** Drawn circuit or gate shown with the question (an expression to draw). */
  show?: { expression?: string; gate?: string };
  /** Row values for predict-output: inputs given. */
  given?: Record<string, boolean>;
  /** Linked circuit challenge for build questions. */
  challenge?: string;
  /** Keywords for short explanations (teacher confirms; a guide only). */
  keywords?: string[][];
  criteria: string[];
  model: string;
};

const META = { specification: 'OCR J277' as const, topic: '2.4 Boolean logic' as const };

export const QUESTIONS: LogicQuestion[] = [
  { ...META, id: 'q01', type: 'identify-gate', subtopic: 'Logic gate symbols', difficulty: 1, marks: 1, prompt: 'Identify this logic gate.', show: { gate: 'and' }, options: [{ text: 'AND', correct: true, feedback: 'The flat back and round front is the AND symbol.' }, { text: 'OR', feedback: 'OR has a curved back and a pointed front.' }, { text: 'NOT', feedback: 'NOT is a triangle with a small circle.' }], criteria: ['AND identified (1)'], model: 'AND' },
  { ...META, id: 'q02', type: 'identify-gate', subtopic: 'Logic gate symbols', difficulty: 1, marks: 1, prompt: 'Identify this logic gate.', show: { gate: 'or' }, options: [{ text: 'AND', feedback: 'AND has a flat back and a round front.' }, { text: 'OR', correct: true, feedback: 'The curved back and pointed front is OR.' }, { text: 'NOT', feedback: 'NOT is a triangle with a small circle.' }], criteria: ['OR identified (1)'], model: 'OR' },
  { ...META, id: 'q03', type: 'identify-gate', subtopic: 'Logic gate symbols', difficulty: 1, marks: 1, prompt: 'Identify this logic gate and state what it does.', show: { gate: 'not' }, options: [{ text: 'NOT: outputs the opposite of its input', correct: true, feedback: 'Correct: the circle shows inversion.' }, { text: 'AND: outputs 1 when both inputs are 1', feedback: 'A NOT gate has only one input.' }, { text: 'Buffer: outputs the same as its input', feedback: 'The small circle means the output is inverted.' }], criteria: ['NOT identified with its function (1)'], model: 'NOT, which outputs the opposite of its input.' },
  { ...META, id: 'q04', type: 'complete-table', subtopic: 'Truth tables', difficulty: 1, marks: 2, prompt: 'Complete the truth table for P = A OR B.', behaviour: 'A OR B', criteria: ['2 marks: all four rows correct', '1 mark: three rows correct'], model: '0, 1, 1, 1' },
  { ...META, id: 'q05', type: 'complete-table', subtopic: 'Truth tables', difficulty: 2, marks: 3, prompt: 'Complete the truth table for P = (A AND B) OR NOT C.', behaviour: '(A AND B) OR NOT C', criteria: ['3 marks: all eight rows correct', '2 marks: six or seven rows correct', '1 mark: four or five rows correct'], model: '1, 0, 1, 0, 1, 0, 1, 1' },
  { ...META, id: 'q06', type: 'complete-table', subtopic: 'Truth tables', difficulty: 3, marks: 3, prompt: 'Complete the truth table for P = NOT (A OR B) AND C.', behaviour: 'NOT (A OR B) AND C', criteria: ['3 marks: all eight rows correct', '2 marks: six or seven rows correct', '1 mark: four or five rows correct'], model: '0, 1, 0, 0, 0, 0, 0, 0' },
  { ...META, id: 'q07', type: 'expression-from-circuit', subtopic: 'Writing expressions', difficulty: 2, marks: 2, prompt: 'Write the Boolean expression for the logic circuit shown.', show: { expression: '(A AND B) OR C' }, behaviour: '(A AND B) OR C', criteria: ['1 mark: A AND B', '1 mark: OR C, correctly grouped'], model: 'P = (A AND B) OR C' },
  { ...META, id: 'q08', type: 'expression-from-circuit', subtopic: 'Writing expressions', difficulty: 3, marks: 3, prompt: 'Write the Boolean expression for the logic circuit shown.', show: { expression: 'NOT A AND (B OR C)' }, behaviour: 'NOT A AND (B OR C)', criteria: ['1 mark: NOT A', '1 mark: B OR C', '1 mark: combined with AND, correctly grouped'], model: 'P = NOT A AND (B OR C)' },
  { ...META, id: 'q09', type: 'predict-output', subtopic: 'Evaluating circuits', difficulty: 1, marks: 1, prompt: 'A = 1 and B = 0. What is the output of the circuit shown?', show: { expression: 'A AND NOT B' }, behaviour: 'A AND NOT B', given: { A: true, B: false }, criteria: ['1 mark: P = 1'], model: '1' },
  { ...META, id: 'q10', type: 'predict-output', subtopic: 'Evaluating circuits', difficulty: 2, marks: 1, prompt: 'A = 0, B = 1 and C = 1. What is the output of the circuit shown?', show: { expression: '(A OR B) AND NOT C' }, behaviour: '(A OR B) AND NOT C', given: { A: false, B: true, C: true }, criteria: ['1 mark: P = 0'], model: '0' },
  { ...META, id: 'q11', type: 'predict-output', subtopic: 'Real-world logic', difficulty: 2, marks: 2, scenario: 'Streetlight: A = 1 when it is dark, B = 1 when movement is detected.', prompt: 'It is daytime. The motion sensor detects a cat walking past the streetlight. The circuit is Q = A AND B. Should the light switch on? Explain your answer.', behaviour: 'A AND B', given: { A: false, B: true }, options: [{ text: 'No, because A is 0 and an AND gate only outputs 1 when both inputs are 1', correct: true, feedback: 'Correct.' }, { text: 'Yes, because movement was detected', feedback: 'That is how an OR gate behaves. With AND, darkness is also needed.' }, { text: 'Yes, because one input is 1', feedback: 'AND needs every input to be 1. This is a common AND/OR confusion.' }], criteria: ['1 mark: no', '1 mark: explanation refers to A = 0 / AND needs both'], model: 'No. It is not dark so A = 0, and an AND gate only outputs 1 when both A and B are 1.' },
  { ...META, id: 'q12', type: 'draw-from-expression', subtopic: 'Drawing circuits', difficulty: 2, marks: 3, prompt: 'Draw the logic circuit for P = (A AND NOT B) OR C.', challenge: 'logic.c28', behaviour: '(A AND NOT B) OR C', allowed: ['AND', 'OR', 'NOT'], criteria: ['1 mark: NOT on B', '1 mark: AND with A', '1 mark: OR with C'], model: 'B → NOT; A and NOT B → AND; AND output and C → OR → P' },
  { ...META, id: 'q13', type: 'complete-circuit', subtopic: 'Completing circuits', difficulty: 2, marks: 2, prompt: 'A security alarm should sound when it is set (A) and either the door (B) or window (C) is opened. Which gates complete the circuit: [gate 1] joins B and C, [gate 2] joins A with gate 1?', behaviour: 'A AND (B OR C)', options: [{ text: 'Gate 1 = OR, gate 2 = AND', correct: true, feedback: 'Correct.' }, { text: 'Gate 1 = AND, gate 2 = OR', feedback: 'This would sound the alarm whenever it is set, or only when both door and window open.' }, { text: 'Gate 1 = AND, gate 2 = AND', feedback: 'The door and the window would both have to open.' }, { text: 'Gate 1 = OR, gate 2 = OR', feedback: 'The alarm would sound even when it is not set.' }], criteria: ['1 mark per gate'], model: 'Gate 1 = OR, gate 2 = AND' },
  { ...META, id: 'q14', type: 'diagnose-fault', subtopic: 'Debugging', difficulty: 2, marks: 2, scenario: 'A streetlight is switching on during the day whenever somebody walks past. It should only operate at night when movement is detected.', prompt: 'Identify the most likely fault.', behaviour: 'A AND B', options: [{ text: 'An OR gate has been used instead of an AND gate', correct: true, feedback: 'Correct: OR outputs 1 when movement alone is detected.' }, { text: 'The motion sensor is not connected', feedback: 'Then movement would never switch the light on.' }, { text: 'A NOT gate is needed on the motion sensor', feedback: 'That would light the street when nothing moves.' }], criteria: ['1 mark: OR used', '1 mark: should be AND'], model: 'An OR gate was used; it should be an AND gate so both darkness and movement are required.' },
  { ...META, id: 'q15', type: 'diagnose-fault', subtopic: 'Debugging', difficulty: 3, marks: 2, scenario: 'A car warning light comes on when the engine is running and the seat belt IS fastened.', prompt: 'Identify the fault in Q = A AND B, where A = engine running and B = belt fastened.', behaviour: 'A AND NOT B', options: [{ text: 'A NOT gate is missing on B', correct: true, feedback: 'Correct: the warning is needed when the belt is NOT fastened.' }, { text: 'AND should be OR', feedback: 'Then the light would come on with the engine off.' }, { text: 'A NOT gate is missing on A', feedback: 'Then the warning would show with the engine off.' }], criteria: ['1 mark: NOT missing', '1 mark: on input B'], model: 'A NOT gate is missing on B: Q = A AND NOT B.' },
  { ...META, id: 'q16', type: 'build-from-scenario', subtopic: 'Real-world logic', difficulty: 3, marks: 3, scenario: 'Supermarket doors: A = shop open, B = customer outside, C = customer inside, D = maintenance lock on.', prompt: 'Write a Boolean expression for doors that open when the shop is open, a customer approaches from either side, and the maintenance lock is off.', behaviour: 'A AND (B OR C) AND NOT D', criteria: ['1 mark: B OR C', '1 mark: NOT D', '1 mark: all combined with AND'], model: 'Q = A AND (B OR C) AND NOT D' },
  { ...META, id: 'q17', type: 'build-from-scenario', subtopic: 'Real-world logic', difficulty: 2, marks: 2, scenario: 'A greenhouse sprinkler: A = soil is dry, B = it is raining.', prompt: 'Write a Boolean expression so the sprinkler runs only when the soil is dry and it is not raining.', behaviour: 'A AND NOT B', criteria: ['1 mark: NOT B', '1 mark: AND with A'], model: 'Q = A AND NOT B' },
  { ...META, id: 'q18', type: 'explain-suitability', subtopic: 'Evaluating designs', difficulty: 3, marks: 3, scenario: 'A theme park ride uses Q = A AND B AND C AND NOT D, where D = emergency stop pressed.', prompt: 'Explain why this circuit is suitable for controlling the ride safely.', keywords: [['all', 'every', 'each', 'both'], ['not d', 'not gate', 'emergency', 'stop'], ['0', 'off', 'prevent', 'cannot', 'stops']], criteria: ['1 mark: every safety condition must be 1 (AND)', '1 mark: the NOT gate inverts the emergency stop', '1 mark: pressing the stop makes the output 0 so the ride cannot run'], model: 'The AND gates mean the ride only runs when every safety condition is met. The emergency stop passes through a NOT gate, so when it is pressed (1) the NOT gives 0 and the AND output is 0, so the ride cannot start whatever the other inputs are.' },
];

export type QuestionAnswer = { choice?: number; table?: (boolean | null)[]; expression?: string; text?: string };

const astOf = (s: string): Ast => {
  const p = parse(s);
  if (!p.ok) throw new Error(p.error);
  return p.ast;
};

export function questionVars(q: LogicQuestion) {
  const vars = q.behaviour ? [...new Set((q.behaviour.match(/\b[A-D]\b/g) ?? []))].sort() : [];
  return vars;
}

/** Marks an answer. Short explanations are given a guide mark for the teacher to confirm. */
export function markQuestion(q: LogicQuestion, a: QuestionAnswer): { score: number; max: number; feedback: string; provisional?: boolean } {
  if (q.options) {
    if (a.choice === undefined) return { score: 0, max: q.marks, feedback: 'Choose an answer.' };
    const o = q.options[a.choice];
    return { score: o.correct ? q.marks : 0, max: q.marks, feedback: o.feedback };
  }
  if (q.type === 'complete-table') {
    const vars = questionVars(q);
    const exp = combinationsOf(vars).map((r) => evalAst(astOf(q.behaviour!), r));
    const right = exp.filter((v, i) => a.table?.[i] === v).length;
    const n = exp.length;
    const score = right === n ? q.marks : q.marks === 3 ? (right >= 6 ? 2 : right >= 4 ? 1 : 0) : right >= n - 1 ? 1 : 0;
    return { score, max: q.marks, feedback: right === n ? 'All rows correct.' : `${right} of ${n} rows correct.` };
  }
  if (q.type === 'expression-from-circuit' || q.type === 'build-from-scenario' || q.type === 'draw-from-expression') {
    const p = parse((a.expression ?? '').replace(/^\s*[PQ]\s*=\s*/i, ''));
    if (!p.ok) return { score: 0, max: q.marks, feedback: p.error };
    const vars = questionVars(q);
    const unknown = [...new Set(collect(p.ast))].filter((v) => !vars.includes(v.toUpperCase()));
    if (unknown.length) return { score: 0, max: q.marks, feedback: `Use only ${vars.join(', ')}.` };
    const upper = parse((a.expression ?? '').replace(/^\s*[PQ]\s*=\s*/i, '').toUpperCase());
    const ok = upper.ok && equivalent(upper.ast, astOf(q.behaviour!), vars);
    return { score: ok ? q.marks : 0, max: q.marks, feedback: ok ? 'Correct: it gives the right output for every combination.' : 'Not equivalent: check it against the truth table.' };
  }
  if (q.type === 'predict-output') {
    const want = evalAst(astOf(q.behaviour!), q.given!);
    const ok = a.choice === (want ? 1 : 0);
    return { score: ok ? q.marks : 0, max: q.marks, feedback: ok ? 'Correct.' : `Work through each gate: the output is ${want ? 1 : 0}.` };
  }
  // Explanations: count keyword groups as a guide; the teacher confirms the mark.
  const t = (a.text ?? '').toLowerCase();
  const hits = (q.keywords ?? []).filter((g) => g.some((k) => t.includes(k))).length;
  return { score: Math.min(q.marks, hits), max: q.marks, feedback: 'Provisional mark from key points. Compare your answer with the model answer.', provisional: true };
}

const collect = (a: Ast, out: string[] = []): string[] => {
  if (a.kind === 'var') out.push(a.name);
  if (a.kind === 'not') collect(a.arg, out);
  if (a.kind === 'bin') {
    collect(a.left, out);
    collect(a.right, out);
  }
  return out;
};

export const linkedChallenge = (q: LogicQuestion) => (q.challenge ? challengeById(q.challenge.replace('logic.c', '')) : undefined);
