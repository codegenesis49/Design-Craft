// Performance Lab model (J277 1.1.2). A simplified but honest timing model:
//
//   time = (serial work + parallel work / cores) / clock × memory penalty
//
// * Clock speed: instructions per second per core (GHz = billions of cycles).
// * Cores: only the part of a task that can be split benefits (Amdahl).
// * Cache: a task touches a working set of data; the part that does not fit
//   in cache has to come from slower RAM, which adds waiting time.
// Real processors are more complex (heat, pipelines, instructions per
// cycle); those are flagged as "Beyond GCSE" in the lab.

export type CpuSpec = { clock: number; cores: number; cache: number };

export type Workload = {
  id: string;
  name: string;
  /** Billions of instructions. */
  work: number;
  /** Fraction that can be split between cores (0 to 1). */
  parallel: number;
  /** Data the task keeps reusing, in MB. */
  workingSet: number;
  /** How much a cache miss slows things (0 to 1). */
  memoryBound: number;
  explain: string;
};

export const WORKLOADS: Workload[] = [
  { id: 'game', name: 'Game physics (one thread)', work: 24, parallel: 0.1, workingSet: 6, memoryBound: 0.3, explain: 'Each step depends on the one before, so it mostly runs on one core. Clock speed matters most.' },
  { id: 'video', name: 'Export a video', work: 120, parallel: 0.92, workingSet: 24, memoryBound: 0.25, explain: 'Each frame can be worked on separately, so more cores make a big difference.' },
  { id: 'data', name: 'Sort a big spreadsheet', work: 30, parallel: 0.4, workingSet: 28, memoryBound: 0.9, explain: 'The same data is used again and again. If it fits in cache the CPU waits far less for RAM.' },
  { id: 'browse', name: 'Open a web page', work: 3, parallel: 0.3, workingSet: 3, memoryBound: 0.4, explain: 'A small task: any modern CPU finishes quickly, so upgrades make little visible difference.' },
];

export const CPU_RANGE = {
  clock: [1.6, 2.0, 2.4, 2.8, 3.0, 3.2, 3.6, 4.0, 4.5, 5.0],
  cores: [1, 2, 4, 6, 8, 12, 16],
  cache: [2, 4, 8, 16, 32, 64],
};

export function seconds(cpu: CpuSpec, w: Workload) {
  const serial = w.work * (1 - w.parallel);
  const parallel = (w.work * w.parallel) / cpu.cores;
  const compute = (serial + parallel) / cpu.clock;
  const missFraction = Math.max(0, 1 - cpu.cache / w.workingSet);
  const penalty = 1 + w.memoryBound * missFraction * 1.5;
  return { total: compute * penalty, compute, waiting: compute * (penalty - 1), missFraction };
}

/** Upgrade challenge: choose one upgrade per scenario within a budget. */
export type Upgrade = { id: 'clock' | 'cores' | 'cache'; label: string; apply: (c: CpuSpec) => CpuSpec };
export const UPGRADES: Upgrade[] = [
  { id: 'clock', label: 'Faster clock speed (3.0 → 4.5 GHz)', apply: (c) => ({ ...c, clock: 4.5 }) },
  { id: 'cores', label: 'More cores (4 → 12 cores)', apply: (c) => ({ ...c, cores: 12 }) },
  { id: 'cache', label: 'Bigger cache (4 MB → 32 MB)', apply: (c) => ({ ...c, cache: 32 }) },
];
export const BASE_CPU: CpuSpec = { clock: 3, cores: 4, cache: 4 };

/** The upgrade that helps a workload most, according to the model. */
export function bestUpgrade(w: Workload) {
  const base = seconds(BASE_CPU, w).total;
  return UPGRADES.map((u) => ({ id: u.id, saved: base - seconds(u.apply(BASE_CPU), w).total }))
    .sort((a, b) => b.saved - a.saved)[0].id;
}
