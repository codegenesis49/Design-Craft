// Python's error messages in plain English, for pupils.
import type { PyResult } from './runtime';

const BUILT_IN = ['print', 'input', 'int', 'str', 'float', 'len', 'range', 'True', 'False', 'and', 'or', 'not', 'round', 'list', 'open', 'random', 'while', 'for', 'if', 'elif', 'else', 'return', 'import'];

/** Number of single-letter changes between two words, counting a swap as one. */
function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

/** The word the pupil probably meant: a name they assigned, or a common command. */
export function didYouMean(name: string, code: string): string | null {
  const own = [...code.matchAll(/(?:^|\n)\s*(?:def\s+|for\s+)?([A-Za-z_]\w*)\s*(?:=(?!=)|\(|\s+in\b)/g)].map((m) => m[1]);
  const limit = name.length <= 3 ? 1 : 2;
  let best: string | null = null;
  let least = limit + 1;
  for (const w of [...own, ...BUILT_IN]) {
    if (w === name) continue;
    const d = w.toLowerCase() === name.toLowerCase() ? 0 : distance(name, w);
    if (d < least) [best, least] = [w, d];
  }
  return best;
}

export function friendlyError(e: NonNullable<PyResult['error']>, code = ''): string {
  const m = e.message;
  switch (e.type) {
    case 'UnboundLocalError':
      return 'A variable inside your function was used before it had a value. Pass the value in as a parameter, or set it first.';
    case 'NameError': {
      const name = /name '([^']+)' is not defined/.exec(m)?.[1];
      if (!name) break;
      const meant = didYouMean(name, code);
      if (meant) return `Python does not know “${name}”. Did you mean “${meant}”?`;
      return `Python does not know “${name}”. Check the spelling and capital letters, or give it a value before you use it. If it is text, put quote marks around it.`;
    }
    case 'TypeError':
      if (/can only concatenate str|unsupported operand type.*'str'|'str' and 'int'|'int' and 'str'/.test(m))
        return 'You mixed text and a number. Use int() to turn text into a number, or str() to turn a number into text.';
      if (/missing \d+ required positional/.test(m)) return 'You called a function without giving it all the values it needs. Check what goes in the brackets.';
      if (/takes .* positional arguments? but/.test(m)) return 'You gave a function too many values. Check what goes in the brackets.';
      if (/object is not callable/.test(m)) return 'You put round brackets after something that is not a function. Did you use a command name, such as print or input, as a variable? Or did you mean square brackets?';
      if (/indices must be integers/.test(m)) return 'A position in square brackets must be a whole number. Use int() if you got it from input().';
      if (/does not support item assignment/.test(m)) return 'You cannot change one letter of a string. Make a new string instead.';
      if (/NoneType/.test(m)) return 'One of the values is empty (None). Does your function return a value? Remember that print() and .append() do not give a value back.';
      if (/'float' object cannot be interpreted as an integer/.test(m)) return 'A whole number is needed here. Use // instead of /, or int().';
      break;
    case 'ValueError':
      if (/invalid literal for int/.test(m)) return 'int() was given something that is not a whole number.';
      if (/could not convert string to float/.test(m)) return 'float() was given something that is not a number.';
      if (/not in list/.test(m)) return 'That item is not in the list.';
      break;
    case 'IndentationError':
    case 'TabError':
      return /expected an indented block/.test(m)
        ? 'The line after a colon must move in by 4 spaces.'
        : 'The spacing at the start of a line is wrong. Lines inside if, for, while and def move in by 4 spaces.';
    case 'SyntaxError':
      if (/expected ':'/.test(m)) return 'A colon : is missing at the end of an if, for, while or def line.';
      if (/was never closed/.test(m)) return 'A bracket was opened but not closed. Count the brackets on this line.';
      if (/unmatched/.test(m)) return 'There is a closing bracket without an opening one.';
      if (/unterminated .*string/.test(m)) return 'A quote mark is missing. Text needs one at the start and one at the end.';
      if (/Maybe you meant '=='/.test(m)) return 'Use two equals signs == to compare. One = stores a value.';
      if (/perhaps you forgot a comma/i.test(m)) return 'Something is missing between two values. Check for a missing comma, plus sign or quote mark.';
      return 'Python cannot read this line. Check for a missing bracket, quote mark or colon.';
    case 'ZeroDivisionError':
      return 'You divided by zero.';
    case 'IndexError':
      return /string/.test(m) ? 'You asked for a letter that does not exist. Positions start at 0.' : 'You asked for a list position that does not exist. Positions start at 0.';
    case 'KeyError':
      return `The dictionary has no key ${m}. Check the spelling and capital letters.`;
    case 'AttributeError': {
      const a = /'(\w+)' object has no attribute '(\w+)'/.exec(m);
      const kind = a && ({ str: 'A string', list: 'A list', int: 'A whole number', float: 'A decimal number', dict: 'A dictionary' } as Record<string, string>)[a[1]];
      if (a && kind) return `${kind} does not have “.${a[2]}”. Check the spelling after the dot.`;
      break;
    }
    case 'ModuleNotFoundError':
      return 'That module is not available here. random, math and time work.';
    case 'FileNotFoundError':
      return 'There is no file with that name yet. Write to it first with "w".';
    case 'RecursionError':
      return 'A function keeps calling itself and never stops.';
  }
  return m;
}
