// The contract every LogicCraft world follows, and small movement helpers.
// Shared by models.ts and storyModels.ts.

export type Outputs = Record<string, boolean | undefined>;

export type Control<S> = {
  id: string;
  label: string;
  apply: (s: S) => S;
  pressed?: boolean;
  /** Sensor ids this control is about; hidden when a challenge uses none of them. Empty = always shown. */
  uses?: string[];
};

export type WorldDef<S> = {
  initial: () => S;
  /** dt in seconds. Pure. */
  step: (s: S, out: Outputs, dt: number) => S;
  sense: (s: S) => Record<string, boolean | number>;
  set: (s: S, id: string, value: boolean) => S;
  controls: (s: S) => Control<S>[];
  /** A short message about what is happening, e.g. a consequence of a wrong circuit. */
  notice?: (s: S, out: Outputs) => string | null;
  /** Where the notice sits. 'top' keeps the ground of the scene in view. */
  noticeAt?: 'top';
  /** True while something is moving, so the clock must run. */
  busy?: (s: S) => boolean;
};

export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const toward = (v: number, target: number, rate: number) => (Math.abs(target - v) <= rate ? target : v + Math.sign(target - v) * rate);
export const walkTo = (x: number, target: number, speed: number, dt: number) => toward(x, target, speed * dt);
