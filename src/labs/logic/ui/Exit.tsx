// A short exit question after a challenge is solved, with an immediate
// explanation, and the three stars: correct behaviour, every input
// combination tried, and the exit question answered correctly.
// Experimenting never costs a star.
import { useMemo, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { combinationsOf, evalAst, toText, type Ast } from '../expr';
import { base, clauses, expectedAst, letters, outputDef, rowKey, type Challenge, type ChallengeWork } from '../challenges';

type Question = { prompt: string; options: string[]; answer: number; explain: string };

const swapFirst = (a: Ast, from: 'and' | 'or', to: 'and' | 'or'): Ast | null => {
  if (a.kind === 'bin' && a.op === from) return { ...a, op: to };
  if (a.kind === 'not') {
    const s = swapFirst(a.arg, from, to);
    return s && { ...a, arg: s };
  }
  if (a.kind === 'bin') {
    const l = swapFirst(a.left, from, to);
    if (l) return { ...a, left: l };
    const r = swapFirst(a.right, from, to);
    return r && { ...a, right: r };
  }
  return null;
};
const dropNot = (a: Ast): Ast | null => {
  if (a.kind === 'not') return a.arg;
  if (a.kind === 'bin') {
    const l = dropNot(a.left);
    if (l) return { ...a, left: l };
    const r = dropNot(a.right);
    return r && { ...a, right: r };
  }
  return null;
};

/** Builds one diagnostic question for a challenge (the same one each time). */
export function exitQuestion(c: Challenge): Question {
  if (c.exit) return c.exit;
  const exp = expectedAst(c);
  const L = letters(c);
  const out = outputDef(c);
  const name = out.label.toLowerCase();
  const rows = combinationsOf(c.vars);
  const kinds = ['predict', 'swap', 'expression'] as const;
  const pick = kinds[c.n % 3];
  const text = (a: Ast) => toText(a, 'words', L);

  if (pick === 'swap') {
    const has = (op: string) => JSON.stringify(exp).includes(`"op":"${op}"`);
    const from = has('and') ? 'and' : has('or') ? 'or' : null;
    const swapped = from && swapFirst(exp, from, from === 'and' ? 'or' : 'and');
    if (swapped) {
      const diff = rows.find((r) => evalAst(swapped, r) !== evalAst(exp, r));
      if (diff) {
        const now = evalAst(swapped, diff);
        const correct = `The ${name} would ${base(now ? out.on : out.off)} when ${clauses(c, diff)}.`;
        const wrongA = `Nothing would change: AND and OR give the same results.`;
        const wrongB = `The ${name} would never change at all.`;
        const opts = [correct, wrongA, wrongB];
        const order = c.n % 2 ? [1, 0, 2] : [0, 2, 1];
        return {
          prompt: `What would happen if the ${from.toUpperCase()} gate were replaced with ${from === 'and' ? 'an OR' : 'an AND'} gate?`,
          options: order.map((i) => opts[i]),
          answer: order.indexOf(0),
          explain: `${from === 'and' ? 'OR gives 1 when at least one input is 1, so it reacts to fewer conditions being true.' : 'AND needs every input to be 1, so it reacts less often.'} The new expression is Q = ${text(swapped)}. For example, ${clauses(c, diff)} gives Q = ${now ? 1 : 0} instead of ${now ? 0 : 1}.`,
        };
      }
    }
  }
  if (pick === 'expression') {
    const wrongs: Ast[] = [];
    const a = swapFirst(exp, 'and', 'or') ?? swapFirst(exp, 'or', 'and');
    if (a) wrongs.push(a);
    const b = dropNot(exp);
    if (b) wrongs.push(b);
    if (!b && exp.kind !== 'not') wrongs.push({ kind: 'not', arg: exp, span: [0, 0] });
    if (wrongs.length >= 1) {
      const opts = [text(exp), ...wrongs.slice(0, 2).map(text)].map((t) => `Q = ${t}`);
      const order = c.n % 2 ? [1, 0, 2] : [2, 0, 1];
      const shown = order.filter((i) => i < opts.length);
      return {
        prompt: `Which Boolean expression describes the ${name}? (${c.vars.map((v) => `${L[v]} = ${v}`).join(', ')})`,
        options: shown.map((i) => opts[i]),
        answer: shown.indexOf(0),
        explain: `Q = ${text(exp)}. Read it aloud: the ${name} ${out.on} only when the expression is 1.`,
      };
    }
  }
  // Predict the output for one situation.
  const row = rows[(c.n * 7) % rows.length];
  const q = evalAst(exp, row);
  return {
    prompt: `When ${c.vars.map((v) => `${L[v]} = ${row[v] ? 1 : 0}`).join(' and ')}, what is Q?`,
    options: ['Q = 0', 'Q = 1'],
    answer: q ? 1 : 0,
    explain: `Q = ${text(exp)}. With ${c.vars.map((v) => `${L[v]} = ${row[v] ? 1 : 0}`).join(', ')} that gives ${q ? 1 : 0}: ${clauses(c, row)}, so the ${name} ${q ? out.on : out.off}.`,
  };
}

/** Stars: 1 correct behaviour, 2 every combination tried, 3 exit question right. */
export function starsEarned(c: Challenge, w: ChallengeWork & { exit?: boolean }, checkedCorrect: boolean) {
  if (c.kind !== 'build' && c.kind !== 'debug' && c.kind !== 'optimise') return 0;
  const right = checkedCorrect;
  if (!right) return 0;
  const keys = combinationsOf(c.vars).map((r) => rowKey(c.vars, r));
  const tested = keys.every((k) => w.tested.includes(k));
  return 1 + (tested ? 1 : 0) + (w.exit ? 1 : 0);
}

export function ExitQuestion({ challenge, answered, allTested, onAnswer }: { challenge: Challenge; answered: boolean; allTested: boolean; onAnswer: (correct: boolean) => void }) {
  const q = useMemo(() => exitQuestion(challenge), [challenge]);
  const [choice, setChoice] = useState<number | null>(answered ? q.answer : null);
  const done = choice !== null;
  const ok = choice === q.answer;
  return (
    <section className="lg-exit" aria-label="Exit question">
      <h3>Quick check</h3>
      <p className="lg-exit-q">{q.prompt}</p>
      <div className="lg-exit-options" role="radiogroup">
        {q.options.map((o, i) => (
          <button
            key={i}
            role="radio"
            aria-checked={choice === i}
            className={`lg-option${done && i === q.answer ? ' right' : ''}${choice === i && !ok ? ' wrong' : ''}`}
            onClick={() => {
              setChoice(i);
              onAnswer(i === q.answer);
            }}
          >
            {o}
          </button>
        ))}
      </div>
      {done && (
        <p className={`lg-exit-explain ${ok ? 'ok' : 'fail'}`} role="status">
          {ok ? <CheckCircle2 size={16} /> : <XCircle size={16} />} {ok ? 'Correct. ' : 'Not quite. '}
          {q.explain}
          {!ok && ' You can choose again.'}
        </p>
      )}
      {!allTested && <p className="lg-note">For the second star, try every combination of inputs in the simulation (the truth table shows which you have tried).</p>}
    </section>
  );
}
