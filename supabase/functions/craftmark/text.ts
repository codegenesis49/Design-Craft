// Text handling for CraftMark: splitting answers into ideas, keywords, and
// the same answer normalisation the database uses for short answers.

const STOP = new Set(
  `a an the and or but if so of to in on at by for with from into onto as is are was were be been being it its this that these those
   they them their there then than which who whom whose what when where why how can could would should will may might must do does did
   done has have had having not no yes also very more most much many some any each every one two three four five other another same
   such only just own up down out over under again further once about above below between both all few nor too i me my we our you your
   he him his she her us e g eg etc example examples point points developed development answer answers explain explanation describe
   identify state give reason reasons mark marks e.g i.e ie way ways thing things get gets got make makes made use used using uses
   because therefore however whereas while although though means meaning lot lots`.split(/\s+/),
);

/** Same rules as examprep.canon in the database, so short answers match the same way. */
const KEEP = new Set(['virus', 'analysis', 'access', 'process', 'business', 'address', 'wireless', 'bus', 'gas', 'this', 'us',
  'is', 'was', 'has', 'its', 'yes', 'less', 'loss', 'series', 'status', 'campus', 'basis', 'news', 'class', 'pass', 'glass',
  'cross', 'progress', 'success', 'kiosk']);
const EXPAND: [string, string][] = [
  ['2fa', 'two factor authentication'], ['mfa', 'multi factor authentication'], ['nas', 'network attached storage'],
  ['dos', 'denial of service'], ['hdd', 'hard disk drive'], ['ssd', 'solid state drive'], ['cma', 'computer misuse act'],
  ['dpa', 'data protection act'], ['gdpr', 'data protection act'], ['foi', 'freedom of information act'],
  ['foia', 'freedom of information act'], ['cdpa', 'copyright design and patent act'], ['hswa', 'health and safety at work act'],
  ['wi fi', 'wifi'], ['e mail', 'email'], ['fire wall', 'firewall'], ['anti viru', 'antivirus'],
];
export function canon(s: string): string {
  let t = (s ?? '').toLowerCase().replace(/['’`]/g, '').replace(/&/g, ' and ');
  t = t.replace(/[^a-z0-9%]+/g, ' ').trim();
  if (!t) return '';
  const out = t.split(' ').map((w) => {
    if (w.length > 3 && !KEEP.has(w)) {
      if (/ies$/.test(w) && w.length > 4) return w.slice(0, -3) + 'y';
      if (/uses$/.test(w) && KEEP.has(w.slice(0, -2))) return w.slice(0, -2);
      if (/(ches|shes|sses|xes|zes)$/.test(w)) return w.slice(0, -2);
      if (/(ss|us|is)$/.test(w)) return w;
      if (/s$/.test(w)) return w.slice(0, -1);
    }
    return w;
  });
  t = ' ' + out.join(' ') + ' ';
  for (const [a, b] of EXPAND) t = t.split(` ${a} `).join(` ${b} `);
  return t.trim();
}

/** A rough stem: enough to match "encrypts", "encrypted", "encryption". */
export function stem(w: string): string {
  let s = w.toLowerCase();
  if (s.length <= 4) return s;
  for (const suf of ['ational', 'ization', 'isation', 'ations', 'ation', 'ments', 'ment', 'ness', 'ingly', 'ings', 'ing',
    'edly', 'ies', 'ied', 'ers', 'er', 'ed', 'ly', 'es', 's', 'ion', 'ions', 'ive', 'able', 'ible', 'al']) {
    if (s.endsWith(suf) && s.length - suf.length >= 4) {
      s = s.slice(0, -suf.length);
      break;
    }
  }
  return s.replace(/(.)\1$/, '$1');
}

export function words(text: string): string[] {
  return (text.toLowerCase().replace(/['’`]/g, '').match(/[a-z0-9]+/g) ?? []);
}

/** Content stems: the words that carry meaning. */
export function stems(text: string): Set<string> {
  const out = new Set<string>();
  for (const w of words(canon(text))) if (!STOP.has(w) && w.length > 2) out.add(stem(w));
  return out;
}

/** Splits an answer into sentences. */
export function sentences(text: string): string[] {
  return (text ?? '')
    .replace(/\r/g, '')
    .split(/(?<=[.!?])\s+|\n+|;\s*|•/)
    .map((s) => s.trim().replace(/^[-–*\d.)\s]+/, ''))
    .filter((s) => words(s).length >= 2);
}

const LINK = /\s*(?:,\s*)?\b(so that|so|because|therefore|which means|this means|meaning that|meaning|as a result|which would|which could|which|this would|this could|this can|leading to|whereas|however|but|although)\b/i;

/** Splits a sentence where a new idea begins: "X, so Y" gives "X" and "so Y". */
export function clauses(sentence: string): string[] {
  const out: string[] = [];
  let rest = sentence;
  for (let guard = 0; guard < 8; guard++) {
    const m = LINK.exec(rest.slice(1));
    if (!m) break;
    const at = m.index + 1;
    const head = rest.slice(0, at).trim().replace(/,$/, '');
    if (words(head).length >= 2) out.push(head);
    rest = rest.slice(at).trim().replace(/^,\s*/, '');
  }
  if (words(rest).length >= 2) out.push(rest);
  return out;
}

/**
 * The pieces of an answer the model compares with the mark scheme: the whole
 * answer when it is short, each sentence, and each clause.
 */
export function segments(text: string, cap = 24): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (s: string) => {
    const k = s.toLowerCase().trim();
    if (!k || seen.has(k) || out.length >= cap) return;
    seen.add(k);
    out.push(s.trim());
  };
  const sents = sentences(text);
  if (words(text).length <= 70) add(text.trim());
  for (const s of sents) add(s);
  for (const s of sents) {
    const cs = clauses(s);
    if (cs.length > 1) for (const c of cs) add(c);
  }
  if (!out.length && text.trim()) add(text.trim());
  return out;
}

/** Ways of writing one marking point: "A / B / C" and "General, e.g. X / Y". */
export function variants(pointText: string): string[] {
  const t = pointText
    .replace(/^(developed|development|expansion|effect|impact|reason|advantage|disadvantage|benefit|drawback|difference|point)\s*(in context)?\s*,?\s*(e\.?g\.?|for example)?\s*/i, (m) =>
      /e\.?g|example/i.test(m) ? '' : m.replace(/,\s*$/, ''))
    .replace(/\(([^)]*)\)/g, ' $1 ');
  const parts = t.split(/\s*(?:e\.g\.|eg\.|for example|such as)\s*/i);
  const out = new Set<string>();
  for (const part of parts) {
    for (const v of part.split(/\s+\/\s+|\s*;\s*/)) {
      const c = v.replace(/^(so|and|or|e\.g\.?)\s+/i, '').replace(/[.,:]+$/, '').trim();
      if (words(c).length >= 1) out.add(c);
    }
  }
  if (!out.size) out.add(pointText);
  return [...out].slice(0, 8);
}

/** Splits a model answer written with [[text|label]] into its marked spans. */
export function modelSpans(model: string): { text: string; label: string }[] {
  const out: { text: string; label: string }[] = [];
  const re = /\[\[([^\]|]+)\|([^\]]+)\]\]/g;
  for (let m; (m = re.exec(model ?? '')); ) out.push({ text: m[1].trim(), label: m[2].trim() });
  return out;
}

const DEV = /develop|expan|effect|impact|so\b|because|result|consequen|mismatch|link|applied/i;

/** Pairs model-answer spans with the marking points they illustrate. */
export function spansFor(points: { id: string; tag?: string }[], model: string): Record<string, string[]> {
  const spans = modelSpans(model);
  const out: Record<string, string[]> = Object.fromEntries(points.map((p) => [p.id, []]));
  if (!spans.length || !points.length) return out;
  if (spans.length === points.length) {
    points.forEach((p, i) => out[p.id].push(spans[i].text));
    return out;
  }
  const devs = points.filter((p) => p.tag === 'development');
  const mains = points.filter((p) => p.tag !== 'development');
  let di = 0;
  let mi = 0;
  for (const s of spans) {
    if (DEV.test(s.label) && di < devs.length) out[devs[di++].id].push(s.text);
    else if (mi < mains.length) out[mains[mi++].id].push(s.text);
  }
  return out;
}

/** Splits "Amount: sent to whole year groups; far more responses" into its ideas. */
export function indicativeIdeas(line: string): { label: string; ideas: string[] } {
  const m = /^([^:]{2,40}):\s*(.*)$/.exec(line.trim());
  const label = m ? m[1].trim() : '';
  const body = m ? m[2] : line;
  const ideas = body
    .split(/\s*;\s*|\.\s+/)
    .map((s) => s.replace(/[.]+$/, '').trim())
    .filter((s) => words(s).length >= 2);
  return { label, ideas: ideas.length ? ideas : [body.trim()] };
}

const CONNECT = /\b(so|because|therefore|which means|this means|meaning|as a result|leading to|so that|which would|which could|this would|this could|resulting|causing|which can|this can|due to)\b/i;
export const hasConnective = (t: string) => CONNECT.test(t);

const BALANCE = ['however', 'on the other hand', 'whereas', 'although', 'but', 'despite', 'disadvantage', 'drawback',
  'advantage', 'benefit', 'downside', 'problem', 'risk'];
export function balanceScore(t: string): number {
  const l = ` ${t.toLowerCase()} `;
  return BALANCE.filter((w) => l.includes(` ${w}`)).length;
}
const CONCLUDE = /\b(overall|in conclusion|to conclude|on balance|in summary|to sum up|i think|i believe|i would recommend|i recommend|my opinion|is suitable|is not suitable|should use|should not|outweigh)\b/i;
export const hasConclusion = (t: string) => CONCLUDE.test(t);

/** Edit distance with transpositions, stopping early past max. */
export function close(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let best = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      best = Math.min(best, d[i][j]);
    }
    if (best > max) return false;
  }
  return d[a.length][b.length] <= max;
}

/** Distinctive words of a scenario: names and terms a pupil would only use about it. */
export function scenarioStems(scenario: unknown, prompt: string): Set<string> {
  const s = scenario as { title?: string; paragraphs?: string[]; facts?: [string, string][] } | null;
  if (!s) return new Set();
  const text = [s.title ?? '', ...(s.paragraphs ?? []), ...((s.facts ?? []).map((f) => (Array.isArray(f) ? f.join(' ') : String(f))))].join(' ');
  const out = stems(text);
  for (const w of ['student', 'staff', 'member', 'user', 'customer', 'people', 'person', 'company', 'business', 'school',
    'data', 'information', 'system', 'computer', 'website', 'online', 'internet']) out.delete(stem(w));
  // Words the question itself gives away do not show the pupil applied anything.
  for (const w of stems(prompt)) out.delete(w);
  return out;
}

export function hash(s: string): string {
  let h1 = 0xdeadbeef ^ s.length, h2 = 0x41c6ce57 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}
