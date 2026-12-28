// Accepted-answer matching for short answers, word-bank cells, labels and
// typed flashcard answers. Deterministic and strict: an answer is credited
// only when, after normalisation, it is one of the accepted answers, with at
// most a few filler words around it ("a firewall", "use a firewall"). There
// is no open-ended substring matching, so "not a firewall" or a paragraph
// that happens to contain a key word earns nothing.
//
// Normalisation handles case, spacing, punctuation, plurals, common
// abbreviations (2FA, NAS, DoS, CMA, DPA ...) and British/US spelling.

/** Abbreviations and alternative spellings, written as canonical phrases. */
const ABBREVIATIONS: Record<string, string> = {
  '2fa': 'two factor authentication',
  mfa: 'multi factor authentication',
  'two step verification': 'two factor authentication',
  'two step authentication': 'two factor authentication',
  nas: 'network attached storage',
  dos: 'denial of service',
  ddos: 'distributed denial of service',
  hdd: 'hard disk drive',
  'hard drive': 'hard disk drive',
  'hard disk': 'hard disk drive',
  ssd: 'solid state drive',
  'solid state': 'solid state drive',
  usb: 'usb',
  'usb stick': 'usb flash drive',
  'memory stick': 'usb flash drive',
  'pen drive': 'usb flash drive',
  'flash drive': 'usb flash drive',
  'flash memory stick': 'usb flash drive',
  cma: 'computer misuse act',
  dpa: 'data protection act',
  gdpr: 'data protection act',
  'uk gdpr': 'data protection act',
  foi: 'freedom of information act',
  foia: 'freedom of information act',
  cdpa: 'copyright designs and patents act',
  'copyright act': 'copyright designs and patents act',
  hswa: 'health and safety at work act',
  hasawa: 'health and safety at work act',
  'health and safety act': 'health and safety at work act',
  hci: 'human computer interface',
  ui: 'user interface',
  gui: 'graphical user interface',
  ioe: 'internet of everything',
  iot: 'internet of things',
  'e mail': 'email',
  'wi fi': 'wifi',
  'anti virus': 'antivirus',
  'anti malware': 'antimalware',
  'fire wall': 'firewall',
  'pass word': 'password',
  'log in': 'login',
  'log on': 'login',
  'on line': 'online',
  'back up': 'backup',
  questionaire: 'questionnaire',
  questionnare: 'questionnaire',
  questionair: 'questionnaire',
  'pin number': 'pin',
  'personal identification number': 'pin',
  'qr code': 'qr code',
  'quick response code': 'qr code',
  'mind map': 'mindmap',
  'spider diagram': 'mindmap',
  'flow chart': 'flowchart',
  'wire frame': 'wireframe',
  'look up': 'lookup',
  'drop down': 'dropdown',
  'drop down list': 'dropdown list',
  'pull down list': 'dropdown list',
};

/** Words whose final "s" is not a plural. */
const KEEP_S = new Set([
  'virus',
  'analysis',
  'access',
  'process',
  'business',
  'address',
  'wireless',
  'bus',
  'gas',
  'this',
  'us',
  'is',
  'was',
  'has',
  'its',
  'yes',
  'less',
  'loss',
  'series',
  'status',
  'campus',
  'basis',
  'diagnosis',
  'news',
  'ransomware',
  'chaos',
  'canvas',
  'alias',
  'plus',
  'bonus',
  'atlas',
  'class',
  'pass',
  'glass',
  'cross',
  'express',
  'press',
  'success',
  'progress',
  'dress',
  'boss',
  'kiosk',
]);

/** British and US spellings are both accepted. */
function britishSpelling(word: string) {
  return word
    .replace(/^color/, 'colour')
    .replace(/^organiz/, 'organis')
    .replace(/^recogniz/, 'recognis')
    .replace(/^authoriz/, 'authoris')
    .replace(/^analyz/, 'analys')
    .replace(/^customiz/, 'customis')
    .replace(/^prioritiz/, 'prioritis')
    .replace(/^minimiz/, 'minimis')
    .replace(/^license$/, 'licence')
    .replace(/^center$/, 'centre')
    .replace(/^catalog$/, 'catalogue')
    .replace(/^defense$/, 'defence');
}

export function singular(word: string) {
  if (word.length <= 3 || KEEP_S.has(word)) return word;
  if (word.endsWith('ies') && word.length > 4) return word.slice(0, -3) + 'y';
  if (word.endsWith('uses') && KEEP_S.has(word.slice(0, -2)))
    return word.slice(0, -2);
  if (/(ches|shes|sses|xes|zes)$/.test(word)) return word.slice(0, -2);
  if (word.endsWith('ss') || word.endsWith('us') || word.endsWith('is'))
    return word;
  if (word.endsWith('s')) return word.slice(0, -1);
  return word;
}

const basic = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim();

const words = (s: string) =>
  basic(s).split(' ').filter(Boolean).map(singular).map(britishSpelling);
const ABBR = Object.entries(ABBREVIATIONS)
  .map(([k, v]) => [words(k), words(v)] as const)
  .sort((a, b) => b[0].length - a[0].length);
const startsWith = (t: string[], i: number, w: readonly string[]) =>
  w.length > 0 && w.every((x, j) => t[i + j] === x);

/** Accepted answers that are code, where the symbols decide if it is right. */
export const isCode = (accepted: string) => /[<>=]/.test(accepted);
/** The same line of code, ignoring case, spacing and a final semicolon. */
export function sameCode(a: string, b: string): boolean {
  const plain = (v: string) =>
    v.trim().toLowerCase().replace(/;$/, '').replace(/\s+/g, ' ').replace(/\s*([,<>=])\s*/g, '$1');
  return plain(a) === plain(b);
}

/** Canonical form: lower case, no punctuation, singular words, expanded abbreviations. */
export function canon(s: string): string {
  const t = words(s);
  const out: string[] = [];
  // One left-to-right pass, so an expansion is never expanded again.
  for (let i = 0; i < t.length; ) {
    const full = ABBR.find(([, to]) => to.length > 1 && startsWith(t, i, to));
    if (full) {
      out.push(...full[1]);
      i += full[1].length;
      continue;
    }
    const hit = ABBR.find(([from]) => startsWith(t, i, from));
    if (hit) {
      out.push(...hit[1]);
      i += hit[0].length;
    } else out.push(t[i++]);
  }
  return out.join(' ');
}

/** Words that may surround an accepted answer without changing its meaning. */
const FILLER = new Set([
  'a',
  'an',
  'the',
  'use',
  'using',
  'used',
  'by',
  'with',
  'through',
  'via',
  'install',
  'installing',
  'have',
  'having',
  'it',
  'is',
  'its',
  'they',
  'carry',
  'out',
  'conduct',
  'conducting',
  'do',
  'doing',
  'some',
  'their',
  'own',
  'method',
  'e',
  'g',
  'eg',
  'called',
  'known',
  'as',
]);

/** True when the answer is the accepted phrase, allowing only filler words around it. */
export function matches(answer: string, accepted: string, strict = false) {
  const a = canon(answer);
  const s = canon(accepted);
  if (!a || !s) return false;
  if (a === s) return true;
  if (strict) return false;
  const at = a.split(' ');
  const st = s.split(' ');
  for (let i = 0; i + st.length <= at.length; i++) {
    if (st.every((w, j) => at[i + j] === w)) {
      const extra = [...at.slice(0, i), ...at.slice(i + st.length)];
      if (extra.length <= 4 && extra.every((w) => FILLER.has(w))) return true;
    }
  }
  return false;
}

/** Which synonym group an answer matches, or -1. Earlier groups win. */
export function matchAccepted(
  answer: string,
  groups: string[][],
  strict = false,
): number {
  if (!canon(answer)) return -1;
  // An exact match anywhere beats a filler match in an earlier group.
  const exact = groups.findIndex((g) =>
    g.some((s) => canon(s) === canon(answer)),
  );
  if (exact >= 0) return exact;
  return groups.findIndex((g) => g.some((s) => matches(answer, s, strict)));
}

/** Same answer in different words, e.g. "NAS" and "network attached storage". */
export const sameAnswer = (a: string, b: string) =>
  canon(a) !== '' && canon(a) === canon(b);

/** Fewest single-letter changes (add, remove, replace or swap neighbours). */
function edits(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [
    i,
    ...Array<number>(b.length).fill(0),
  ]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

/**
 * The group a misspelt answer clearly belongs to, or -1. Only for questions
 * that mark themselves. Short words must be exact, longer ones may have one
 * mistake (two from ten letters), and an answer that is close to two
 * different groups is not credited.
 */
export function closeGroup(answer: string, groups: string[][]): number {
  const a = canon(answer);
  const near = (s: string) => {
    const t = canon(s);
    const allowed = t.length >= 10 ? 2 : t.length >= 6 ? 1 : 0;
    return (
      allowed > 0 &&
      Math.abs(a.length - t.length) <= allowed &&
      edits(a, t) <= allowed
    );
  };
  const hits = groups.flatMap((g, i) => (g.some(near) ? [i] : []));
  return hits.length === 1 ? hits[0] : -1;
}
