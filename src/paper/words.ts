// Question wording on paper. The bank's own words are kept: only directions
// about a screen ("move each card", "choose from the list") are replaced with
// what a student does on paper, and nothing here is ever saved to the bank.
import type { Item } from '../examprep/types';
import { T, type Block, type Run, type Text } from './doc';

export const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/** Longest first, because a later rule may match part of an earlier one. */
const PAPER: [RegExp, string][] = [
  [/One card is not (a storage option|storage): leave it in the bank\./g, 'One item is not $1. Leave that item out.'],
  [/One card is not used\b/g, 'One item is not used'],
  [/Move each card to the correct group\./g, 'Write each one in the correct column.'],
  [/Move each smart device to the group that fits it best\./g, 'Write each smart device in the column that fits it best.'],
  [/Move only the misplaced details\./g, 'Write each of the four details beside the main node it should be attached to.'],
  [/Attach each detail to the main node it belongs to\./g, 'Write each detail in a box attached to the main node it belongs to.'],
  [/\bBuild the whole (.+? mind map)/g, 'Complete the $1'],
  [/,? then (pick|choose) the justification from the list/g, ' and the best justification for it. Write the letter of the justification'],
  [/,? then (pick|choose) how it helps from the list/g, ' and how it helps. Write the letter of the explanation'],
  [/\bChoose from the list\./g, 'Choose your answers from the list.'],
  [/\bType the names?\b/g, 'Write the name'],
  [/\bSelect (one|two|three|four) answers?\./g, 'Tick (✓) $1 boxes.'],
  [/\b(?:click|tap|press) (?:here|the button below)[^.]*\.?/gi, ''],
  [/\bdrag (?:and drop )?(each|the) ([\w -]+?) (?:in|on)?to (?:the )?/gi, 'Write $1 $2 in the '],
  [/\bin the (?:drop-?down|menu below)\b/gi, 'in the list'],
];
export function forPaper(prompt: string, item?: Item): string {
  let s = prompt.replace(/\r/g, '');
  for (const [from, to] of PAPER) s = s.replace(from, (m, ...g) => to.replace(/\$(\d)/g, (_, n) => g[+n - 1] ?? '') + (/\bType the names\b/.test(m) ? 's' : ''));
  if (item?.kind === 'multi') s = s.replace(/\bTick (one|two|three|four|five)\b(?! ?boxes| boxes)/g, 'Tick (✓) $1').replace(/\bTick the (one|two|three|four|five)\b/g, 'Tick (✓) the $1');
  if (item?.kind === 'categorise' && !item.grid && !tickTable(item)) s = s.replace(/^Tick \(✓\) whether/, 'Decide whether');
  if (item?.kind === 'categorise' && tickTable(item)) s = s.replace('Write each one in the correct column.', 'Tick (✓) one box in each row.').replace(/\bTick one box\b/g, 'Tick (✓) one box');
  return s.replace(/(\S) {2,}(?=\S)/g, '$1 ').trim();
}
/** Long statements are ticked in a table; short words are written in columns. */
export function tickTable(item: Extract<Item, { kind: 'categorise' }>): boolean {
  if (item.grid || /^Tick/.test(item.prompt)) return true;
  if (item.cards.some((c) => c.category === -1)) return false;
  return Math.max(...item.cards.map((c) => c.text.length)) > 34 || item.categories.length > 4;
}

const COMMANDS = 'Analyse|Annotate|Calculate|Compare|Complete|Convert|Create|Define|Describe|Design|Discuss|Draw|Evaluate|Explain|Give|Identify|Justify|Label|List|Match|Name|Outline|Recommend|Refine|Show|Sort|State|Suggest|Tick|Write';
/** Words in capitals inside **double stars** are bold, as in the bank's notes. */
export function rich(s: string, o: { instruction?: boolean; command?: boolean; base?: Omit<Run, 't'> } = {}): Text {
  const out: Text = [];
  const push = (t: string, extra: Omit<Run, 't'> = {}) => { if (t) out.push({ t, ...o.base, ...extra }); };
  for (const [i, piece] of s.split(/\*\*(.+?)\*\*/g).entries()) {
    if (i % 2) { push(piece, { b: true }); continue; }
    // Blanks to write in.
    for (const [n, part] of piece.split(/_{3,}/g).entries()) {
      if (n) out.push({ t: '', gap: 38 });
      if (!o.instruction) { push(part); continue; }
      for (const sentence of part.split(/(?<=[.?!:])(?=\s)/)) {
        const asks = new RegExp(`^\\s*(?:${COMMANDS}|Which|Choose|For each|One|Two|Three|Four|Each|Not|Use|What)\\b`).test(sentence) || /\b(?:not used|used once|more than once)\b/.test(sentence);
        if (!asks) { push(sentence); continue; }
        const strong = new RegExp(`(\\b(?:one|two|three|four|five|six)\\b(?! of the)|\\bnot\\b(?= used| every)|\\bonce\\b|\\bmore than once\\b${o.command ? `|(?<=^\\s*)(?:${COMMANDS})\\b` : ''})`, 'g');
        for (const [k, w] of sentence.split(strong).entries()) push(w, k % 2 ? { b: true } : {});
      }
    }
  }
  return out.length ? out : T('');
}

const CODE = /^(?:\s{2,}\S|(?:def|for|while|if|elif|else|with|try|except|return|import|from|print|input|procedure|function|endif|endwhile|next|array|SELECT|INSERT|UPDATE|DELETE|CREATE|FROM|WHERE)\b|[A-Za-z_]\w*(?:\[[^\]]*\])?\s*(?:=|\+=|-=)\s*\S|[A-Za-z_]\w*\.?\w*\()/;
/** Splits a prompt into paragraphs, bullet lists and program code. */
export function wording(s: string, o: { command?: boolean; numbers?: boolean } = {}): Block[] {
  const out: Block[] = [];
  const paras = s.split(/\n{2,}/);
  paras.forEach((p, i) => {
    const last = i === paras.length - 1 || paras.slice(i + 1).every((x) => isCode(x));
    let words: string[] = [], code: string[] = [];
    const say = () => { if (words.length) out.push({ k: 'p', text: rich(words.join(' '), { instruction: last || words.join(' ').length < 140, command: o.command }), keep: true }); words = []; };
    const type = () => { if (code.length) out.push({ k: 'code', text: code.join('\n'), numbers: o.numbers && code.length > 2 }); code = []; };
    for (const [n, line] of p.split('\n').entries()) {
      if (/^\s*[-•]\s+/.test(line)) { say(); type(); out.push({ k: 'p', bullet: '•', text: rich(line.replace(/^\s*[-•]\s+/, '')), keep: true, after: 0.3 }); }
      else if ((n > 0 || i > 0) && (CODE.test(line) || (code.length && line && !/^[A-Z][a-z]+ .*[.?]$/.test(line)))) { say(); code.push(line); }
      else { type(); if (line.trim()) words.push(line.trim()); }
    }
    say(); type();
  });
  return out;
}
const isCode = (p: string) => p.split('\n').every((l) => !l.trim() || CODE.test(l));

// Accepted answers are stored in small letters, so names get their capitals back.
const CAPS = 'USB NAS SD SMS MMS LCD LED OLED RAM ROM CPU GPU PIN QR RFID NFC GPS HCI IoE IoT DoS DDoS HDD SSD CD DVD PDF ID IT IP LAN WAN WLAN URL HTML CSS AI OS SQL DNS HTTP HTTPS FTP SMTP TCP MAC XOR UPS 2FA D2D H2D CCTV VPN VoIP iOS iPadOS macOS Android Windows Linux ChromeOS Wi-Fi Bluetooth Act Python Boolean Trojan WhatsApp YouTube PowerPoint Word Excel Photoshop Bluetooth DBMS CMA DPA GDPR'.split(' ');
const CAP = new Map(CAPS.map((w) => [w.toLowerCase(), w]));
export function proper(s: string): string {
  if (/[A-Z]/.test(s)) return s;
  const out = s.replace(/[a-z0-9][a-z0-9-]*/g, (w) => CAP.get(w) ?? w).replace(/\b(computer misuse|data protection|freedom of information|health and safety at work|copyright,? designs? and patents)\b/g, (w) => w.replace(/\b(?!and\b|at\b|of\b)[a-z]/g, (c) => c.toUpperCase()));
  return /^(iOS|iPadOS|macOS)/.test(out) ? out : out[0].toUpperCase() + out.slice(1);
}

const LINES: Record<number, number> = { 1: 2, 2: 4, 3: 6, 4: 8, 5: 10, 6: 13, 7: 15, 8: 20, 9: 24, 10: 26 };
/** Lines to write on, from the marks and what the question asks for. */
export function linesFor(marks: number, command?: string): number {
  const n = LINES[marks] ?? Math.round(marks * 2.6);
  if (command === 'identify' || command === 'state') return Math.max(1, marks);
  return n;
}
