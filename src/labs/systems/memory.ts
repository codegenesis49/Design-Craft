// Memory Lab models (J277 1.2.1 and cache from 1.1.1).

/** Virtual memory: apps share RAM; when it is full, the least recently used
 * blocks move to virtual memory on secondary storage. */
export type App = { id: string; name: string; gb: number; icon: string };

export const APPS: App[] = [
  { id: 'os', name: 'Operating system', gb: 2, icon: '🖥️' },
  { id: 'browser', name: 'Web browser (20 tabs)', gb: 3, icon: '🌐' },
  { id: 'game', name: 'Game', gb: 5, icon: '🎮' },
  { id: 'video', name: 'Video editor', gb: 4, icon: '🎬' },
  { id: 'music', name: 'Music player', gb: 0.5, icon: '🎵' },
  { id: 'docs', name: 'Word processor', gb: 1, icon: '📝' },
  { id: 'paint', name: 'Photo editor', gb: 2.5, icon: '🖌️' },
];

export const BLOCK = 0.5; // GB per block in the diagram

export type VmState = {
  ramGb: number;
  /** Open apps, most recently used last. The OS is always first. */
  open: string[];
  /** Blocks in RAM and in virtual memory, by app id. */
  ram: string[];
  disk: string[];
  /** Number of blocks swapped so far. */
  swaps: number;
  log: string[];
};

const blocks = (a: App) => Math.max(1, Math.round(a.gb / BLOCK));
const app = (id: string) => APPS.find((a) => a.id === id)!;

export function vmStart(ramGb: number): VmState {
  return { ramGb, open: ['os'], ram: Array(blocks(app('os'))).fill('os'), disk: [], swaps: 0, log: [`The operating system is loaded into RAM (${app('os').gb} GB).`] };
}

/** Brings an app into RAM, moving least recently used blocks out if full. */
function bringIn(s: VmState, id: string, verb: string): VmState {
  const capacity = Math.round(s.ramGb / BLOCK);
  const need = blocks(app(id));
  const ram = s.ram.filter((b) => b !== id);
  let disk = s.disk.filter((b) => b !== id);
  const order = s.open.filter((o) => o !== id && o !== 'os'); // least recent first
  let moved = 0;
  const log = [...s.log];
  while (ram.length + need > capacity) {
    const victim = order.find((o) => ram.includes(o));
    if (!victim) break;
    const i = ram.indexOf(victim);
    ram.splice(i, 1);
    disk = [...disk, victim];
    moved++;
  }
  const fit = Math.min(need, capacity - ram.length);
  ram.push(...Array(fit).fill(id));
  disk.push(...Array(need - fit).fill(id));
  const back = s.disk.filter((b) => b === id).length;
  if (moved) log.push(`RAM is full: ${moved * BLOCK} GB of the least recently used programs moved to virtual memory on the disk.`);
  if (back) log.push(`${app(id).name} was partly in virtual memory: ${back * BLOCK} GB copied back into RAM. This is slow.`);
  log.push(`${verb} ${app(id).name}.`);
  return { ...s, ram, disk, swaps: s.swaps + moved + back, open: [...s.open.filter((o) => o !== id), id], log: log.slice(-8) };
}

export function vmOpen(s: VmState, id: string) {
  if (s.open.includes(id)) return vmSwitch(s, id);
  return bringIn(s, id, 'Opened');
}
export function vmSwitch(s: VmState, id: string) {
  return bringIn(s, id, 'Switched to');
}
export function vmClose(s: VmState, id: string): VmState {
  if (id === 'os') return s;
  return { ...s, open: s.open.filter((o) => o !== id), ram: s.ram.filter((b) => b !== id), disk: s.disk.filter((b) => b !== id), log: [...s.log, `Closed ${app(id).name}: its memory is freed.`].slice(-8) };
}
export function vmUsed(s: VmState) {
  return { ram: s.ram.length * BLOCK, disk: s.disk.length * BLOCK, total: (s.ram.length + s.disk.length) * BLOCK };
}
/** How the computer feels. */
export function vmSpeed(s: VmState): 'fast' | 'slowing' | 'thrashing' {
  if (!s.disk.length) return 'fast';
  return s.disk.length * BLOCK >= 4 ? 'thrashing' : 'slowing';
}

/** Cache: the CPU reads a sequence of addresses through a small cache. */
export type CacheStep = { address: number; hit: boolean; cache: number[]; time: number };
export const CACHE_TIME = 1; // ns, simplified
export const RAM_TIME = 10;

export function simulateCache(sequence: number[], size: number): { steps: CacheStep[]; hits: number; time: number } {
  let cache: number[] = [];
  let time = 0;
  let hits = 0;
  const steps = sequence.map((a) => {
    const hit = cache.includes(a);
    if (hit) {
      hits++;
      cache = [...cache.filter((c) => c !== a), a];
      time += CACHE_TIME;
    } else {
      cache = [...cache, a].slice(-size);
      time += RAM_TIME + CACHE_TIME;
    }
    return { address: a, hit, cache, time };
  });
  return { steps, hits, time };
}

/** A loop reading the same few values again and again, like a real program. */
export const CACHE_PROGRAM = [10, 11, 12, 13, 10, 11, 12, 13, 10, 11, 12, 13, 14, 10, 11, 12, 13, 14];

/** RAM vs ROM comparison used by the switch-off demonstration. */
export const RAM_ROM = [
  { label: 'Holds', ram: 'The operating system, programs and data in use', rom: 'The firmware (BIOS/UEFI) start-up instructions' },
  { label: 'When the power goes off', ram: 'Contents are lost (volatile)', rom: 'Contents are kept (non-volatile)' },
  { label: 'Can the computer change it?', ram: 'Yes, read and write', rom: 'Read only in normal use' },
  { label: 'Typical size', ram: 'Gigabytes (8–32 GB)', rom: 'Megabytes (a few MB)' },
];
