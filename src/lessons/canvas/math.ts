// Maths typed on one line, such as x^2 + 1/2 or sqrt(b^2 - 4ac), drawn as
// proper maths by the browser.
import { createElement, type ReactNode } from 'react';

const NAMES: Record<string, string> = { pi: 'π', theta: 'θ', alpha: 'α', beta: 'β', sum: '∑', inf: '∞', times: '×', div: '÷', le: '≤', ge: '≥', ne: '≠', to: '→', and: '∧', or: '∨', not: '¬' };
const SIGNS: [RegExp, string][] = [[/^<=/, '≤'], [/^>=/, '≥'], [/^!=/, '≠'], [/^->/, '→'], [/^\*/, '×'], [/^-/, '−']];
type Token = { k: 'n' | 'i' | 'o'; v: string };
function read(text: string): Token[] {
  const out: Token[] = [];
  let s = text;
  while (s) {
    const sign = SIGNS.find(([r]) => r.test(s));
    const m = /^\s+/.exec(s) ?? /^\d+(\.\d+)?/.exec(s) ?? /^[A-Za-z]+/.exec(s);
    if (sign) { out.push({ k: 'o', v: sign[1] }); s = s.replace(sign[0], ''); continue; }
    if (!m) { out.push({ k: 'o', v: s[0] }); s = s.slice(1); continue; }
    if (/\d/.test(m[0][0])) out.push({ k: 'n', v: m[0] });
    else if (/[A-Za-z]/.test(m[0][0])) {
      const name = NAMES[m[0]];
      if (name) out.push({ k: /[πθαβ∞]/.test(name) ? 'i' : 'o', v: name });
      else if (m[0] === 'sqrt') out.push({ k: 'o', v: 'sqrt' });
      // Capitals and short words stay together: RAM, bits. Others are single letters.
      else if (/^[A-Z]{2,}$/.test(m[0]) || m[0].length > 3) out.push({ k: 'i', v: m[0] });
      else for (const c of m[0]) out.push({ k: 'i', v: c });
    }
    s = s.slice(m[0].length);
  }
  return out;
}
let key = 0;
const el = (tag: string, ...c: ReactNode[]) => createElement(tag, { key: key++ }, ...c);
const row = (c: ReactNode[]) => (c.length === 1 ? c[0] : el('mrow', ...c));
export function maths(text: string): ReactNode {
  const t = read(text.slice(0, 400));
  let at = 0;
  const atom = (bare: boolean): ReactNode => {
    const x = t[at++];
    if (!x) return el('mrow');
    if (x.v === 'sqrt') return el('msqrt', atom(true));
    if (x.v === '(' || x.v === '{') {
      const close = x.v === '(' ? ')' : '}';
      const inner = list(close);
      at += 1;
      return bare || x.v === '{' ? row(inner) : el('mrow', el('mo', '('), ...inner, el('mo', ')'));
    }
    return el(x.k === 'n' ? 'mn' : x.k === 'i' ? 'mi' : 'mo', x.v);
  };
  const term = (bare = false): ReactNode => {
    let base = atom(bare);
    while (t[at]?.v === '^' || t[at]?.v === '_') base = el(t[at++].v === '^' ? 'msup' : 'msub', base, atom(true));
    return base;
  };
  function list(until?: string): ReactNode[] {
    const out: ReactNode[] = [];
    while (at < t.length && t[at].v !== until) {
      const start = at;
      const a = term();
      if (t[at]?.v === '/') {
        const mark = at;
        at = start;
        const top = term(true);
        at = mark + 1;
        out.push(el('mfrac', top, term(true)));
      } else out.push(a);
    }
    return out;
  }
  return createElement('math', { display: 'block', 'aria-label': text }, el('mrow', ...list()));
}
