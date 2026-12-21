// Utility Software Lab models (J277 1.5.2): defragmentation, compression and
// encryption, the three utilities the specification names.

/** A disk is a row of blocks, each holding part of a file or nothing. */
export type Disk = (string | null)[];

/** A fragmented disk made by saving, deleting and growing files over time. */
export function fragmentedDisk(): Disk {
  const d = 'A A B B C A D D B C C E A D E E B C A E . . . . E D . B . .'.split(' ');
  return d.map((x) => (x === '.' ? null : x));
}

export const FILES: Record<string, { name: string; colour: string }> = {
  A: { name: 'essay.docx', colour: '#6366f1' },
  B: { name: 'holiday.jpg', colour: '#f59e0b' },
  C: { name: 'song.mp3', colour: '#10b981' },
  D: { name: 'game.exe', colour: '#ef4444' },
  E: { name: 'video.mp4', colour: '#0ea5e9' },
};

/** Number of separate pieces each file is in. */
export function fragments(disk: Disk, file: string) {
  let n = 0;
  for (let i = 0; i < disk.length; i++) if (disk[i] === file && disk[i - 1] !== file) n++;
  return n;
}

/** Head movement to read a file: distance between consecutive blocks. */
export function seekDistance(disk: Disk, file: string) {
  const at = disk.map((b, i) => (b === file ? i : -1)).filter((i) => i >= 0);
  let d = at[0] ?? 0;
  for (let i = 1; i < at.length; i++) d += Math.abs(at[i] - at[i - 1]);
  return d;
}

/** One defragmentation pass per step, so the UI can animate it. */
export function defragSteps(disk: Disk): Disk[] {
  const order = [...new Set(disk.filter(Boolean) as string[])].sort();
  const target: Disk = [];
  for (const f of order) for (const b of disk) if (b === f) target.push(f);
  while (target.length < disk.length) target.push(null);
  const steps: Disk[] = [];
  const cur = disk.slice();
  for (let i = 0; i < cur.length; i++) {
    if (cur[i] === target[i]) continue;
    const j = cur.findIndex((b, k) => k > i && b === target[i]);
    if (j < 0) {
      cur[i] = target[i];
    } else {
      [cur[i], cur[j]] = [cur[j], cur[i]];
    }
    steps.push(cur.slice());
  }
  return steps;
}

/** Run length encoding of a row of pixels or characters (lossless). */
export function rle(text: string) {
  const runs: { ch: string; n: number }[] = [];
  for (const ch of text) {
    const last = runs[runs.length - 1];
    if (last && last.ch === ch) last.n++;
    else runs.push({ ch, n: 1 });
  }
  return runs;
}
export function unrle(runs: { ch: string; n: number }[]) {
  return runs.map((r) => r.ch.repeat(r.n)).join('');
}

/** Toy substitution cipher, standing in for real encryption software. */
export function caesar(text: string, key: number) {
  return text.replace(/[a-z]/gi, (c) => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + key + 26 * 10) % 26) + base);
  });
}

export const UTILITIES = [
  { id: 'defrag', name: 'Defragmentation', why: 'Over time, files on a hard disk are split into pieces in different places. Defragmentation moves the pieces of each file together and groups the free space, so the read/write head moves less and files open faster.', note: 'Not needed for SSDs: they have no moving head, and extra writes wear them out.' },
  { id: 'compress', name: 'Data compression', why: 'Makes files smaller so they take up less storage space and transfer faster over a network, for example zipping a folder before emailing it.', note: '' },
  { id: 'encrypt', name: 'Encryption software', why: 'Scrambles data using a key so that anyone who steals or intercepts it cannot understand it without the key.', note: 'Real encryption uses far stronger methods than the shift cipher shown here.' },
] as const;
