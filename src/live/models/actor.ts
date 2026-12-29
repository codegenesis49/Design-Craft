// The modelled characters: real 3D figures with a skeleton, made by
// scripts/avatars/models. This file loads one, moves it and draws its effects.
//
// Nothing here ever scales a figure or a limb. Every movement is a joint
// turning, and the hips are then set so that the lowest foot is on the floor.
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, Euler, Group, InstancedMesh, Matrix4,
  Mesh, MeshStandardMaterial, Object3D, Points, Quaternion, ShaderMaterial, SkinnedMesh, SphereGeometry, Sprite, SpriteMaterial, Vector3, Vector4,
  type Bone, type Material,
} from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const MOVES = ['idle', 'walk', 'run', 'jump', 'correct', 'wrong', 'streak', 'win'] as const;
export type Move = (typeof MOVES)[number];
/** What else the games ask for. The eight dances are those of `AVATAR_MOVES`. */
export type GameMove = Move | `dance${number}` | 'think' | 'nervous' | 'hope' | 'sit' | 'stride';
export type ModelId = 'ninja' | 'glitch' | 'capy';

export type Showing = {
  effects?: boolean;
  /** One good moment, for a picture that does not move. */
  still?: boolean;
  /** Something to look at: -1 to 1 across and up. */
  gaze?: [number, number] | null;
  /** Drops in from above. */
  enter?: boolean;
};

export type Actor = {
  root: Group;
  /** Sets the figure for time `t`, in seconds since `move` began. */
  pose: (t: number, move: GameMove, showing?: Showing) => void;
  bones: Record<string, Bone>;
  dispose: () => void;
};

const { PI, sin, cos, abs, max, min, floor } = Math;
const clamp = (x: number, a = 0, b = 1) => min(b, max(a, x));
/** 0 before `a`, 1 after `b`, smooth in between. */
const span = (t: number, a: number, b: number) => {
  const k = clamp((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** Up from `a` to `b`, held, then down from `c` to `d`. */
const hold = (t: number, a: number, b: number, c: number, d: number) => span(t, a, b) * (1 - span(t, c, d));
const chance = (n: number) => {
  const x = sin(n * 127.1 + 311.7) * 43758.5453;
  return x - floor(x);
};

// ---- Poses ------------------------------------------------------------------

type Side = 'l' | 'r';
const SIDES: Side[] = ['l', 'r'];

/** Joint turns, added up. Each one says what it does to a body facing us. */
class Pose {
  turns: Record<string, [number, number, number]> = {};
  /** Height off the floor, a step to the side, a turn on the spot. */
  hop = 0;
  x = 0;
  spin = 0;
  /** A somersault about the middle of the body. */
  flip = 0;
  /** Effects: how strong the figure's own power is, and how closed the eyes are. */
  power = 0;
  blink = 0;
  /** Wind on a scarf. */
  wind = 0.25;
  extra = 0;
  /** How far the shoulders are drawn in. */
  tuck = 0;

  add(bone: string, x = 0, y = 0, z = 0) {
    const t = (this.turns[bone] ??= [0, 0, 0]);
    t[0] += x;
    t[1] += y;
    t[2] += z;
  }
  /** Raises the upper arm forwards and out, then turns it. */
  arm(s: Side, forward: number, out: number, twist = 0) {
    this.add(s + 'arm', -forward, s === 'l' ? twist : -twist, s === 'l' ? out : -out);
  }
  /** Bends the elbow, bringing the hand up in front (`bend`) or across the body (`across`). */
  elbow(s: Side, bend: number, across = 0) {
    this.add(s + 'fore', -bend, 0, s === 'l' ? -across : across);
  }
  leg(s: Side, lift: number, out = 0, knee = 0, foot = 0) {
    this.add(s + 'thigh', -lift, 0, s === 'l' ? out : -out);
    this.add(s + 'shin', knee);
    // The sole stays level unless `foot` says otherwise.
    this.add(s + 'foot', lift - knee + foot, 0, s === 'l' ? -out : out);
  }
  /** Bends both knees, keeping the soles flat. */
  crouch(k: number) {
    for (const s of SIDES) this.leg(s, k, 0, k * 1.9);
    this.add('spine', k * 0.3);
  }
  /** Lets go of part of the pose so far, such as folded arms. */
  relax(k: number, parts = /arm|fore|hand/) {
    if (parts.test('larm')) this.tuck *= 1 - k;
    for (const b in this.turns) if (parts.test(b)) this.turns[b] = this.turns[b].map((v) => v * (1 - k)) as [number, number, number];
  }
  mix(from: Pose, k: number) {
    for (const b of new Set([...Object.keys(this.turns), ...Object.keys(from.turns)])) {
      const a = from.turns[b] ?? [0, 0, 0];
      const c = this.turns[b] ?? [0, 0, 0];
      this.turns[b] = c.map((v, i) => a[i] + (v - a[i]) * k) as [number, number, number];
    }
    for (const q of ['hop', 'x', 'power', 'wind', 'extra', 'tuck'] as const) this[q] = from[q] + (this[q] - from[q]) * k;
  }
}

/** How a character walks and runs. */
type Gait = { stride: number; bounce: number; lean: number; swing: number; sway: number; pace: number };

function walk(p: Pose, t: number, g: Gait) {
  const b = t * PI * 2 * 0.95 * g.pace;
  p.relax(0.92);
  SIDES.forEach((s, i) => {
    const a = b + i * PI;
    const lift = sin(a) * 0.48 * g.stride;
    // The knee gives on the way through and is straight as the heel lands.
    const knee = max(0, sin(a + 1.25)) ** 1.6 * 0.85 * g.stride + 0.06;
    p.leg(s, lift, 0.02, knee, -max(0, sin(a - 0.15)) * 0.22 + max(0, -sin(a + 0.3)) * 0.42 * g.stride);
    p.arm(s, -sin(a) * 0.5 * g.swing, 0.1);
    p.elbow(s, 0.28 + max(0, -sin(a)) * 0.3 * g.swing, 0.08);
  });
  p.add('hips', 0, sin(b) * 0.1, cos(b) * 0.035 * g.sway);
  p.add('spine', 0.03, -sin(b) * 0.1, -cos(b) * 0.05 * g.sway);
  p.add('chest', 0, -sin(b) * 0.08, 0);
  p.add('head', sin(b * 2) * 0.018, sin(b) * 0.06, 0);
  p.hop = abs(cos(b)) * 0.012 * g.bounce;
  p.wind = 0.55;
}

function run(p: Pose, t: number, g: Gait, b = t * PI * 2 * 1.45 * g.pace) {
  p.relax(1);
  SIDES.forEach((s, i) => {
    const a = b + i * PI;
    const lift = 0.22 + sin(a) * 0.86 * g.stride;
    const knee = 0.2 + max(0, sin(a + 1.75)) ** 1.3 * 1.55 * g.stride;
    p.leg(s, lift, 0.02, knee, max(0, -sin(a)) * 0.7 * g.stride);
    p.arm(s, -sin(a) * 0.85 * g.swing + 0.05, 0.12);
    p.elbow(s, 1.35 + sin(a) * 0.22, 0.2);
  });
  p.add('hips', g.lean * 0.4, sin(b) * 0.17, 0);
  p.add('spine', g.lean * 0.6, -sin(b) * 0.2, cos(b) * 0.04 * g.sway);
  p.add('chest', 0, -sin(b) * 0.15, 0);
  p.add('head', -g.lean * 0.7 + sin(b * 2) * 0.03, sin(b) * 0.16, 0);
  p.hop = max(0, sin(b * 2 + 0.9)) * 0.085 * g.bounce;
  p.wind = 1;
}

function jump(p: Pose, t: number, tuck = 1) {
  const n = t % 2;
  const down = hold(n, 0.05, 0.3, 0.36, 0.46);
  const u = clamp((n - 0.42) / 0.62);
  const air = hold(n, 0.4, 0.5, 0.92, 1.04);
  const land = hold(n, 1.0, 1.1, 1.18, 1.5);
  const busy = hold(n, 0.05, 0.25, 1.35, 1.75);
  p.relax(busy);
  p.crouch(down * 0.72 + land * 0.62);
  p.hop = 4 * u * (1 - u) * 0.62;
  for (const s of SIDES) {
    p.arm(s, -down * 0.8 + air * 2.3 * (1 - 0.5 * span(u, 0.5, 1)) + land * 0.35, (air * 0.35 + land * 0.5) * 1);
    p.elbow(s, down * 0.5 + air * 0.35 + land * 0.4, 0);
    p.leg(s, air * 0.55 * tuck * sin(u * PI), 0.05 * air, air * 1.05 * tuck * sin(u * PI), air * 0.5);
  }
  p.add('head', down * 0.1 - air * 0.18 + land * 0.12);
  p.wind = 0.3 + air * 0.8;
}

/** The moves pupils choose from, in the order of `AVATAR_MOVES`. */
const DANCES: ((p: Pose, t: number, g: Gait) => void)[] = [
  // Groove
  (p, t) => {
    const b = t * PI * 2 * 1.05;
    const s = sin(b);
    p.relax(1);
    for (const [q, m] of [['l', 1], ['r', -1]] as const) {
      const up = max(0, s * m);
      p.leg(q, up * 0.4, 0.08 + up * 0.08, up * 0.7);
      p.arm(q, 0.35 + s * m * 0.4, 0.4);
      p.elbow(q, 1.1 + 0.3 * sin(b * 2), 0.35);
    }
    p.add('hips', 0, s * 0.16, s * 0.05);
    p.add('spine', 0.04, -s * 0.2, -s * 0.1);
    p.add('head', 0.08 * sin(b * 2), s * 0.12, s * 0.08);
    p.x = s * 0.08;
    p.crouch(0.06 + 0.06 * cos(b * 2));
  },
  // Spin
  (p, t) => {
    const n = t % 2.6;
    const go = hold(n, 0, 0.3, 1.5, 1.9);
    const air = hold(n, 0.3, 0.45, 1.05, 1.3);
    p.relax(go);
    p.crouch(hold(n, 0, 0.25, 0.3, 0.45) * 0.45 + hold(n, 1.2, 1.35, 1.45, 1.8) * 0.4);
    for (const q of SIDES) {
      p.arm(q, 0, 1.25 * air + 0.3 * go);
      p.elbow(q, 0.2 * go, 0.2 * air);
    }
    p.leg('l', 0.75 * air, 0.1 * air, 1.35 * air, 0.3 * air);
    p.spin = -span(n, 0.3, 1.35) * PI * 4;
    p.hop = 0.12 * air;
    p.wind = 0.4 + air;
  },
  // Flip
  (p, t) => {
    const n = t % 2.7;
    const go = hold(n, 0, 0.3, 1.5, 2.0);
    const u = clamp((n - 0.42) / 0.78);
    const air = hold(n, 0.4, 0.52, 1.05, 1.2);
    p.relax(go);
    p.crouch(hold(n, 0.05, 0.32, 0.36, 0.48) * 0.75 + hold(n, 1.16, 1.26, 1.36, 1.75) * 0.6);
    p.hop = 4 * u * (1 - u) * 0.62;
    p.flip = -span(n, 0.5, 1.14) * PI * 2;
    for (const q of SIDES) {
      p.arm(q, -hold(n, 0.05, 0.3, 0.34, 0.45) * 0.8 + air * 1.1, 0.3 * go);
      p.elbow(q, 0.5 * go + 0.6 * air);
      p.leg(q, 1.35 * air * sin(u * PI), 0, 1.8 * air * sin(u * PI), 0.5 * air);
    }
    p.add('spine', 0.25 * air);
    p.wind = 0.4 + air;
  },
  // Shuffle: running on the spot, sliding from side to side
  (p, t, g) => {
    run(p, t, { ...g, stride: 0.75, lean: 0.1, bounce: 0.7 }, t * PI * 2 * 1.25);
    p.x = 0.16 * sin(t * PI * 0.62);
    p.spin = 0.45 * sin(t * PI * 0.62);
  },
  // Star jump
  (p, t) => {
    const n = (t * 1.05) % 1;
    const open = hold(n, 0.12, 0.38, 0.55, 0.85);
    p.relax(1);
    p.crouch((1 - hold(n, 0.04, 0.14, 0.86, 0.98)) * 0.32);
    p.hop = max(0, sin(clamp((n - 0.08) / 0.7) * PI)) * 0.3;
    for (const q of SIDES) {
      p.arm(q, 0.1, 0.2 + 2.25 * open);
      p.elbow(q, 0, 0.15);
      p.leg(q, 0, 0.42 * open);
    }
    p.wind = 0.8;
  },
  // Headbang, with an air guitar
  (p, t) => {
    const b = t * PI * 2 * 1.5;
    const d = 0.5 + 0.5 * sin(b);
    p.relax(1);
    p.leg('l', 0.25, 0.22, 0.4);
    p.leg('r', -0.1, 0.18, 0.1);
    p.add('spine', 0.1 + 0.14 * d, 0.2, 0);
    p.add('head', 0.42 * d - 0.12, 0, 0.12 * sin(b / 4));
    p.arm('l', 0.55, 0.65);
    p.elbow('l', 1.3, 0.15);
    p.arm('r', 0.3, 0.15);
    p.elbow('r', 1.15 + 0.35 * sin(b), 0.75);
    p.wind = 0.6;
  },
  // Moonwalk: side on, gliding backwards
  (p, t) => {
    const b = t * PI * 2 * 0.72;
    p.relax(1);
    p.spin = 1.15;
    SIDES.forEach((q, i) => {
      const s = sin(b + i * PI);
      const heel = max(0, cos(b + i * PI));
      p.leg(q, s * 0.34, 0, 0.1 + heel * 0.55, heel * 0.75);
      p.arm(q, -s * 0.45, 0.1);
      p.elbow(q, 0.5);
    });
    p.add('spine', 0.1);
    p.add('head', 0.02, -0.5, 0);
    p.x = 0.2 * sin(b / 4);
  },
  // Power up
  (p, t) => {
    const n = t % 3;
    const charge = hold(n, 0, 0.8, 0.95, 1.08);
    const burst = hold(n, 0.96, 1.12, 2.3, 2.8);
    p.relax(max(charge, burst));
    p.crouch(0.5 * charge);
    for (const q of SIDES) {
      p.arm(q, 0.35 * charge, 0.35 * charge + 1.15 * burst);
      p.elbow(q, 1.5 * charge + 0.4 * burst, 0.4 * charge - 0.4 * burst);
      p.leg(q, 0.15 * burst, 0.12 * burst, 0.35 * burst, 0.5 * burst);
    }
    p.add('head', 0.25 * charge - 0.2 * burst);
    p.add('spine', 0.14 * charge - 0.08 * burst);
    p.x = sin(t * 55) * 0.008 * charge;
    p.hop = 0.24 * burst;
    p.power = 0.35 + 0.5 * charge + 1.1 * burst;
    p.wind = 0.3 + burst;
  },
];

/** What a player does while the quiz goes on. */
const WAITING: Record<'think' | 'nervous' | 'hope' | 'sit', (p: Pose, t: number) => void> = {
  think(p, t) {
    const n = t % 6;
    const side = n < 3 ? 1 : -1;
    p.relax(1, /^r(arm|fore|hand)/);
    p.tuck = 0;
    p.arm('r', 0.85, -0.1);
    p.elbow('r', 1.75, 0.35);
    p.add('head', -0.06 + 0.03 * sin(t * 1.4), side * 0.22, -side * 0.08);
    breathe(p, t);
  },
  nervous(p, t) {
    const b = t * 11;
    p.relax(1);
    for (const q of SIDES) {
      p.arm(q, 0.55 + 0.05 * sin(b), 0.02);
      p.elbow(q, 1.35, 0.55 + 0.06 * sin(b + 1));
    }
    p.leg('r', max(0, sin(b)) * 0.16, 0.02, max(0, sin(b)) * 0.3);
    p.crouch(0.1);
    p.add('head', 0.08, 0.28 * sin(t * 2.6), 0);
  },
  hope(p, t) {
    const b = t * PI * 2 * 0.9;
    p.relax(1);
    for (const q of SIDES) {
      p.arm(q, 0.75, -0.05);
      p.elbow(q, 1.5, 0.5);
    }
    p.crouch(0.09 + 0.09 * sin(b));
    p.add('head', -0.14, 0.08 * sin(t * 1.25), 0.05 * sin(t * 1.7));
    p.power = 0.4;
  },
  sit(p, t) {
    p.relax(1);
    for (const q of SIDES) {
      p.leg(q, 1.4, 0.28, 1.25, 0);
      p.arm(q, 0.2, 0.95 + 0.3 * sin(t * 9 + (q === 'l' ? 0 : 1.2)));
      p.elbow(q, 0.35, -0.3);
    }
    p.add('spine', 0.03 + 0.05 * sin(t * 6), 0, 0.08 * sin(t * 3));
    p.add('head', 0.08 * sin(t * 6) - 0.05);
    p.power = 0.5;
    p.wind = 1.2;
  },
};

type Cast = { gait: Gait; stance: (p: Pose, t: number) => void; idle: (p: Pose, t: number) => void; moves: Record<'correct' | 'wrong' | 'streak' | 'win', (p: Pose, t: number) => void>; tuck: number };

const breathe = (p: Pose, t: number, k = 1) => {
  const b = sin(t * 1.9);
  p.add('chest', -0.012 * b * k);
  p.add('spine', 0.008 * b * k);
  for (const s of SIDES) p.arm(s, 0, 0.014 * b * k);
};
/** Looks one way and then the other now and again. */
const glance = (t: number, every: number) => {
  const n = floor(t / every);
  const at = (i: number) => (chance(i) - 0.5) * 2;
  return at(n) + (at(n + 1) - at(n)) * span(t % every, every - 0.55, every);
};

const CAST: Record<ModelId, Cast> = {
  ninja: {
    gait: { stride: 1, bounce: 1, lean: 0.34, swing: 1, sway: 1, pace: 1 },
    tuck: 1.1,
    // Arms folded, feet planted wide.
    stance(p) {
      for (const s of SIDES) p.leg(s, 0, 0.13);
      // The shoulders come in so that one forearm lies over the other.
      p.tuck = 0.075;
      p.arm('r', 1.2, -0.42);
      p.elbow('r', 0, 2.02);
      p.arm('l', 0.74, -0.4);
      p.elbow('l', 0, 1.9);
      p.add('head', 0.04, 0, 0.03);
    },
    idle(p, t) {
      breathe(p, t);
      p.add('head', 0.02 * sin(t * 0.7), glance(t, 3.1) * 0.22, 0.02 * sin(t * 0.9));
      p.power = 0.3 + 0.1 * sin(t * 1.7);
    },
    moves: {
      // One fist up, eyes ablaze.
      correct(p, t) {
        const n = t % 2.6;
        const k = hold(n, 0.05, 0.3, 1.9, 2.3);
        p.relax(k);
        p.crouch(hold(n, 0, 0.18, 0.22, 0.4) * 0.5 + hold(n, 0.66, 0.74, 0.8, 1.05) * 0.4);
        const u = clamp((n - 0.28) / 0.42);
        p.hop = 4 * u * (1 - u) * 0.3;
        p.arm('r', 0.2 * k, 2.75 * k + 0.06 * sin(n * 14) * k);
        p.elbow('r', 0, 0.25 * k);
        p.arm('l', -0.25 * k, 0.75 * k);
        p.elbow('l', 0.3 * k, 1.5 * k);
        p.add('head', -0.16 * k, -0.15 * k);
        p.add('spine', -0.05 * k, 0, 0.06 * k);
        p.power = 0.3 + k;
        p.wind = 0.3 + 0.7 * k;
      },
      // A hand over the face, and a slow shake of the head.
      wrong(p, t) {
        const n = t % 3.4;
        const k = hold(n, 0.1, 0.5, 2.7, 3.2);
        p.relax(k);
        p.arm('r', 1.12 * k, -0.16 * k);
        p.elbow('r', 1.62 * k, 0.42 * k);
        p.arm('l', 0.1 * k, 0.1 * k);
        p.elbow('l', 0.12 * k);
        p.add('head', 0.3 * k, sin(n * 5) * 0.13 * hold(n, 0.8, 1, 2.2, 2.6), 0.05 * k);
        p.add('spine', 0.13 * k);
        p.add('chest', 0.06 * k);
        p.crouch(0.08 * k);
        p.power = 0.05;
        p.blink = k * 0.65;
        p.wind = 0.1;
      },
      // Off the floor, scarf streaming, wrapped in violet energy.
      streak(p, t) {
        const k = span(t, 0, 0.6);
        p.relax(k);
        p.hop = k * (0.24 + 0.05 * sin(t * 2.4));
        for (const s of SIDES) {
          p.arm(s, 0.25 * k + 0.05 * sin(t * 2.4 + 1), (0.75 + 0.07 * sin(t * 2.4)) * k);
          p.elbow(s, 0.75 * k, 0);
        }
        p.leg('l', 0.5 * k, 0, 0.95 * k, 0.55 * k);
        p.leg('r', 0.02 * k, 0, 0.25 * k, 0.6 * k);
        p.add('head', -0.1 * k, 0.05 * sin(t * 1.3));
        p.add('spine', -0.08 * k);
        p.power = 0.3 + 1.2 * k;
        p.wind = 0.4 + 1.1 * k;
      },
      // A spinning leap that lands with one fist on the floor.
      win(p, t) {
        const n = t % 3.8;
        const wind = hold(n, 0, 0.28, 0.32, 0.45);
        const u = clamp((n - 0.36) / 0.78);
        const air = hold(n, 0.34, 0.46, 1.02, 1.14);
        const low = hold(n, 1.08, 1.2, 2.1, 2.6);
        const free = hold(n, 0, 0.25, 2.2, 2.8);
        p.relax(free);
        p.crouch(wind * 0.7);
        p.hop = 4 * u * (1 - u) * 0.75;
        p.spin = -span(n, 0.36, 1.1) * PI * 4;
        for (const s of SIDES) {
          p.arm(s, -0.3 * wind, 1.35 * air);
          p.elbow(s, 0, 0.3 * air);
        }
        p.leg('l', 1.15 * air, 0, 1.5 * air, 0.3 * air);
        p.leg('r', -0.15 * air, 0, 0.5 * air, 0.5 * air);
        // The landing: down on one knee.
        p.leg('l', 1.35 * low, 0.1 * low, 1.5 * low);
        p.leg('r', 0.1 * low, 0.1 * low, 1.5 * low, 0.75 * low);
        p.add('spine', 0.42 * low);
        p.add('head', -0.42 * low, 0.1 * low);
        p.arm('r', 0.62 * low, 0.05 * low);
        p.elbow('r', 0.25 * low);
        p.arm('l', -0.7 * low, 0.6 * low);
        p.elbow('l', 0.2 * low);
        p.power = 0.4 + 1.1 * max(air, low);
        p.wind = 0.4 + air;
      },
    },
  },

  glitch: {
    gait: { stride: 1, bounce: 1, lean: 0.26, swing: 0.9, sway: 1.4, pace: 1 },
    tuck: 1,
    // Slouched, hands by the pockets, weight on one leg.
    stance(p) {
      p.leg('l', 0.16, 0.2, 0.3);
      p.leg('r', -0.04, 0.11, 0.0);
      p.add('hips', 0, 0.16, 0.05);
      p.add('spine', 0.06, 0.08, -0.08);
      p.add('chest', 0.05, 0.03, -0.02);
      p.add('head', 0.1, 0.16, 0.07);
      p.arm('r', -0.12, 0.3);
      p.elbow('r', 0.5, 0.52);
      p.arm('l', -0.12, 0.3);
      p.elbow('l', 0.5, 0.52);
    },
    idle(p, t) {
      breathe(p, t);
      p.add('head', 0.03 * sin(t * 0.8), glance(t, 2.7) * 0.25, 0.03 * sin(t * 0.6));
      p.add('hips', 0, 0, 0.012 * sin(t * 0.95));
      p.power = 0.35;
      // Now and then the picture slips.
      const n = floor(t * 14);
      if (t % 4.3 > 4.0) p.x = (chance(n) - 0.5) * 0.07;
    },
    moves: {
      // Blinks out to one side, back in, and pumps a fist.
      correct(p, t) {
        const n = t % 2.7;
        const k = hold(n, 0.3, 0.5, 2.1, 2.5);
        p.relax(k);
        const slip = n < 0.42 ? 1 : 0;
        if (n < 0.5) p.x = (floor(n * 12) % 2 ? 0.22 : -0.16) * slip * span(n, 0.04, 0.1);
        const pump = abs(sin((n - 0.5) * 6.2)) * hold(n, 0.45, 0.55, 1.7, 2.0);
        p.arm('r', (1.05 + pump * 0.35) * k, 0.2 * k);
        p.elbow('r', (1.7 - pump * 0.35) * k, 0.15 * k);
        p.arm('l', 0.2 * k, 0.35 * k);
        p.elbow('l', 1.2 * k, 0.5 * k);
        p.crouch(pump * 0.22 + 0.08 * k);
        p.leg('r', pump * 0.5 * k, 0, pump * 0.6 * k);
        p.add('head', pump * 0.16 - 0.08 * k, -0.25 * k);
        p.add('spine', pump * 0.1, 0.12 * k);
        p.power = 0.35 + 0.5 * k + slip * 0.6;
      },
      // Palms up, then the head drops and the cubes fall to the floor.
      wrong(p, t) {
        const n = t % 3.6;
        const shrug = hold(n, 0.1, 0.4, 1.2, 1.6);
        const droop = hold(n, 1.3, 1.8, 2.9, 3.4);
        p.relax(max(shrug, droop));
        for (const s of SIDES) {
          p.arm(s, 0.25 * shrug + 0.12 * droop, 0.5 * shrug + 0.06 * droop, 0.5 * shrug);
          p.elbow(s, 1.35 * shrug + 0.1 * droop, -0.5 * shrug);
        }
        p.add('head', 0.42 * droop - 0.05 * shrug, -0.3 * shrug, 0.2 * shrug + 0.08 * droop);
        p.add('chest', 0.16 * droop);
        p.add('spine', 0.16 * droop);
        p.crouch(0.16 * droop);
        p.power = 0.3 * (1 - droop);
        p.extra = droop;
        p.blink = droop * 0.8;
      },
      // Lifted in the middle of a storm of cubes.
      streak(p, t) {
        const k = span(t, 0, 0.7);
        p.relax(k);
        p.hop = k * (0.16 + 0.04 * sin(t * 2.2));
        for (const s of SIDES) {
          p.arm(s, 0.15 * k, (1.25 + 0.08 * sin(t * 2.2)) * k);
          p.elbow(s, 0.35 * k, -0.65 * k);
          p.leg(s, 0.12 * k, 0.05 * k, 0.4 * k, 0.6 * k);
        }
        p.add('head', -0.22 * k, -0.15 * k);
        p.add('chest', -0.12 * k);
        if (t % 1.4 > 1.28) p.x = (chance(floor(t * 20)) - 0.5) * 0.08;
        p.power = 0.4 + 1.1 * k;
      },
      // Top rock: crossing steps with loose, swinging arms.
      win(p, t) {
        const b = t * PI * 2 * 0.95;
        const k = span(t, 0, 0.3);
        const s = sin(b);
        p.relax(k);
        p.leg('l', max(0, s) * 0.75 * k, -max(0, s) * 0.16, max(0, s) * 0.7 * k);
        p.leg('r', max(0, -s) * 0.75 * k, -max(0, -s) * 0.16, max(0, -s) * 0.7 * k);
        p.arm('l', (0.55 - s * 0.5) * k, (0.75 + 0.35 * s) * k);
        p.arm('r', (0.55 + s * 0.5) * k, (0.75 - 0.35 * s) * k);
        p.elbow('l', 0.9 * k, (0.75 + 0.45 * s) * k);
        p.elbow('r', 0.9 * k, (0.75 - 0.45 * s) * k);
        p.add('hips', 0, s * 0.28 * k, 0);
        p.add('spine', 0.05, -s * 0.3 * k, s * 0.09 * k);
        p.add('head', sin(b * 2) * 0.09, s * 0.12 - 0.15 * k, -s * 0.08);
        p.hop = abs(cos(b)) * 0.05 * k;
        p.x = s * 0.1 * k;
        p.power = 0.8;
      },
    },
  },

  capy: {
    gait: { stride: 0.8, bounce: 0.8, lean: 0.14, swing: 0.75, sway: 2.6, pace: 0.86 },
    tuck: 0.7,
    // Paws in the front pocket, head turned, not bothered.
    stance(p) {
      for (const s of SIDES) {
        p.arm(s, 0.62, -0.2, -0.1);
        p.elbow(s, 0.35, 1.02);
        p.leg(s, 0, 0.05);
      }
      p.add('head', -0.02, 0.22, 0);
    },
    idle(p, t) {
      breathe(p, t * 0.7, 1.6);
      p.add('head', 0.02 * sin(t * 0.55), glance(t, 5.2) * 0.2, 0.025 * sin(t * 0.7));
      p.add('hips', 0, 0, 0.012 * sin(t * 0.7));
      for (const [i, e] of ['learp', 'rearp'].entries()) p.add(e, 0, 0, (i ? -1 : 1) * 0.35 * max(0, sin(t * 26)) * ((t + i * 1.7) % 4.6 > 4.35 ? 1 : 0));
      p.blink = 0;
    },
    moves: {
      // One slow nod. The orange does the celebrating.
      correct(p, t) {
        const n = t % 3.2;
        const k = hold(n, 0.2, 0.7, 2.3, 2.9);
        p.relax(k, /^r(arm|fore|hand)/);
        p.arm('r', 1.05 * k, 0.35 * k);
        p.elbow('r', 1.35 * k, 0.1 * k);
        p.add('head', 0.24 * hold(n, 0.15, 0.4, 0.45, 0.7) - 0.1 * k, -0.25 * k, 0.05 * k);
        p.add('spine', -0.04 * k, 0, 0.05 * k);
        p.crouch(0.12 * hold(n, 0.15, 0.4, 0.45, 0.7));
        p.extra = clamp((n - 0.42) / 1.0);
        p.blink = k * 0.5;
        p.power = 0.5 * k;
      },
      // The orange rolls off. Capy watches it go.
      wrong(p, t) {
        const n = t % 4.2;
        const k = hold(n, 0.1, 0.7, 3.1, 3.7);
        const look = hold(n, 0.9, 1.4, 2.9, 3.5);
        p.relax(k * 0.9);
        for (const s of SIDES) {
          p.arm(s, 0.05 * k, 0.12 * k);
          p.elbow(s, 0.25 * k);
        }
        p.add('head', 0.2 * look, 0.45 * look - 0.1 * k, -0.24 * hold(n, 0.1, 0.5, 0.9, 1.4) - 0.05 * look);
        p.add('learp', 0, 0, -0.7 * k);
        p.add('rearp', 0, 0, 0.7 * k);
        p.add('spine', 0.06 * k, 0.12 * look);
        p.extra = -clamp((n - 0.45) / 3.4);
        p.blink = 0.35 * k;
      },
      // Perfectly calm, a little way off the floor, with oranges in orbit.
      streak(p, t) {
        const k = span(t, 0, 1);
        p.relax(k);
        p.hop = k * (0.2 + 0.045 * sin(t * 1.6));
        for (const s of SIDES) {
          p.arm(s, 0.35 * k, (0.62 + 0.04 * sin(t * 1.6)) * k);
          p.elbow(s, 1.15 * k, -0.15 * k);
          p.leg(s, 0.45 * k, 0.12 * k, 0.75 * k, 0.45 * k);
        }
        p.add('head', -0.08 * k, -0.22 * k, 0.03 * sin(t * 0.8));
        p.blink = k;
        p.power = 0.2 + k;
      },
      // A slow side-to-side with both paws up, and one turn on the spot.
      win(p, t) {
        const b = t * PI * 2 * 0.72;
        const s = sin(b);
        const k = span(t, 0, 0.4);
        p.relax(k);
        for (const q of SIDES) {
          p.arm(q, 0.5 * k, (1.75 + 0.22 * sin(b * 2)) * k);
          p.elbow(q, 0.3 * k, -0.45 * k);
        }
        p.leg('l', max(0, s) * 0.42 * k, 0.06, max(0, s) * 0.6 * k);
        p.leg('r', max(0, -s) * 0.42 * k, 0.06, max(0, -s) * 0.6 * k);
        p.add('hips', 0, 0, -s * 0.09 * k);
        p.add('spine', 0, -s * 0.14 * k, s * 0.12 * k);
        p.add('head', 0.05 * sin(b * 2), -0.22 * k, -s * 0.12 * k);
        p.x = s * 0.09 * k;
        p.hop = abs(s) * 0.035 * k;
        p.spin = span(t % 5.56, 3.4, 4.9) * PI * 2;
        p.blink = 0.4;
        p.power = 0.6;
      },
    },
  },
};

// ---- Drawing ----------------------------------------------------------------

/** Lids that close: colour and shape of each eye on the standing figure. */
const EYES: Record<ModelId, { at: [number, number]; size: [number, number]; lid: string } | null> = {
  ninja: null,
  glitch: { at: [0.06, 1.672], size: [0.04, 0.0125], lid: '#6d2149' },
  capy: { at: [0.232, 1.44], size: [0.06, 0.03], lid: '#6b3f27' },
};

/** From the foot of Capy's orange to its middle. */
const ORANGE = 0.133;
/** How far above the floor a seat is. */
export const SEAT = 0.6;

/** The studio with its reflections is bright; the open air of Cache Dash is not. */
export const GRADE = `
#ifdef USE_ENVMAP
outgoingLight = pow(outgoingLight, vec3(1.22)) * .92;
#else
outgoingLight *= 1.5;
#endif
`;

/** Adds the eyelids, and for a fur layer the strands, to a standard material. */
function dress(base: MeshStandardMaterial, id: ModelId, blink: { value: number }, rim: number, coats: number, layer = 0) {
  const m = base.clone();
  const eyes = EYES[id];
  const level = coats ? layer / coats : 0;
  m.onBeforeCompile = (s) => {
    s.uniforms.blink = blink;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest;${layer ? 'attribute float _fur; varying float vFur;' : ''}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRest = position;
        ${layer ? `vFur = _fur; transformed += (objectNormal * .027 + vec3(0., -.03, -.006) * ${(level * level).toFixed(4)}) * ${level.toFixed(4)} * _fur;` : ''}`,
      );
    const lid = eyes ? new Color(eyes.lid) : null;
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRest; uniform float blink; ${layer ? 'varying float vFur;' : ''}
        float dice(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        ${
          eyes && !layer
            ? `vec2 lid = (vec2(abs(vRest.x), vRest.y) - vec2(${eyes.at.map((v) => v.toFixed(4))})) / vec2(${eyes.size.map((v) => v.toFixed(4))});
        float shut = step(length(lid), 1.) * step(1. - blink * 2., lid.y) * step(.05, vRest.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${lid!.toArray().map((v) => v.toFixed(4))}) * (1. - .35 * smoothstep(.45, .0, lid.y + .75)), shut);`
            : ''
        }
        ${
          layer
            ? `vec2 at = vMapUv * 330.; vec2 strand = floor(at); float tall = dice(strand);
        vec2 off = fract(at) - .5 - (vec2(dice(strand + 3.), dice(strand + 7.)) - .5) * .5;
        if (vFur < .06 || tall * .75 + .25 < ${level.toFixed(4)} || length(off) > .62 * (1. - ${(level * 0.72).toFixed(4)})) discard;
        diffuseColor.rgb *= ${(0.62 + 0.62 * level).toFixed(3)} * (.86 + .28 * dice(strand + 11.));`
            : ''
        }`,
      )
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${eyes && !layer ? 'totalEmissiveRadiance *= 1. - shut;' : ''}`)
      // Deeper colours and the violet edge of the artwork, for places that
      // have neither the lamps nor the film of the viewer.
      .replace('#include <opaque_fragment>', `${rim ? GRADE : ''}\noutgoingLight += vec3(.6, .3, 1.) * ${rim.toFixed(2)} * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `${id}-${base.name}-${layer}-${coats}-${rim}`;
  return m;
}

/** Glowing dust that rises round the figure. */
function motes(colour: string, edge: string, wide: number, tall: number, n = 90) {
  const seed = new Float32Array(n * 3).map(() => Math.random());
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(seed, 3));
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { t: { value: 0 }, k: { value: 0 }, a: { value: new Color(colour) }, b: { value: new Color(edge) }, px: { value: 1 } },
    vertexShader: `uniform float t, k, px; varying float vLife, vSeed;
      void main(){
        float life = fract(position.x + t * (.28 + .4 * position.y)); vLife = life; vSeed = position.z;
        float turn = position.y * 6.2832 + life * (2.2 + position.x * 2.) + t * .5;
        float r = ${wide.toFixed(2)} * (.62 + .5 * position.z) * (1. - .35 * life);
        vec4 at = modelViewMatrix * vec4(cos(turn) * r, life * ${tall.toFixed(2)} + .02, sin(turn) * r * .85, 1.);
        gl_Position = projectionMatrix * at;
        gl_PointSize = px * (2.6 + 6. * position.z) * sin(life * 3.1416) * (.4 + .6 * k) / -at.z;
      }`,
    fragmentShader: `uniform float k; uniform vec3 a, b; varying float vLife, vSeed;
      void main(){ float d = length(gl_PointCoord - .5) * 2.; float s = pow(max(0., 1. - d), 2.2);
        gl_FragColor = vec4(mix(a, b, vSeed) * (1. + s * 1.5), s * k * sin(vLife * 3.1416) * .85);
        #include <colorspace_fragment>
      }`,
  });
  const points = new Points(g, m);
  points.frustumCulled = false;
  return points;
}

/** A soft round glow. */
let soft: CanvasTexture | null = null;
function halo(colour: string, size: number) {
  if (!soft) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,.38)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    soft = new CanvasTexture(c);
  }
  const s = new Sprite(new SpriteMaterial({ map: soft, color: colour, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  s.scale.setScalar(size);
  return s;
}

type Loose = { bone: Object3D; home: Vector3; size: number; seed: number };

// ---- The actor --------------------------------------------------------------

/**
 * Makes one character from a loaded file, which many can share. `coats` is how
 * many layers of fur to draw and `rim` how strong the violet edge is.
 */
export function createActor(id: ModelId, gltf: GLTF, { coats = 14, rim = 0 } = {}): Actor {
  const cast = CAST[id];
  const root = new Group();
  const figure = clone(gltf.scene) as Group;
  root.add(figure);
  const bones: Record<string, Bone> = {};
  const rest: Record<string, Vector3> = {};
  figure.traverse((o) => {
    if ((o as Bone).isBone) {
      bones[o.name] = o as Bone;
      rest[o.name] = o.position.clone();
    }
  });
  figure.updateMatrixWorld(true);
  const standing: Record<string, Vector3> = {};
  for (const b in bones) standing[b] = bones[b].getWorldPosition(new Vector3());

  // ---- Skin, fur and eyelids
  const blink = { value: 0 };
  const made: { dispose: () => void }[] = [];
  const lit: MeshStandardMaterial[] = [];
  const fur = new Group();
  const meshes: SkinnedMesh[] = [];
  figure.traverse((o) => void ((o as SkinnedMesh).isSkinnedMesh && meshes.push(o as SkinnedMesh)));
  for (const mesh of meshes) {
    const base = mesh.material as MeshStandardMaterial;
    const m = dress(base, id, blink, rim, coats);
    mesh.material = m;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    made.push(m);
    lit.push(m);
    if (base.name === 'fur')
      for (let i = 1; i <= coats; i++) {
        const coat = new SkinnedMesh(mesh.geometry, dress(base, id, blink, rim, coats, i));
        coat.bind(mesh.skeleton, mesh.bindMatrix);
        coat.frustumCulled = false;
        coat.receiveShadow = true;
        fur.add(coat);
        made.push(coat.material as Material);
      }
  }
  figure.add(fur);

  // ---- Effects
  const effects = new Group();
  root.add(effects);
  const dust = id === 'ninja' ? motes('#8a35ff', '#d9a8ff', 0.62, 2.1) : id === 'glitch' ? motes('#d63cff', '#ff9bff', 0.6, 2.1, 50) : motes('#ffb02e', '#ffe9a3', 0.78, 1.9, 60);
  effects.add(dust);
  made.push(dust.geometry, dust.material as Material);
  const floorGlow = new Mesh(
    new SphereGeometry(1, 24, 2),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { k: { value: 0 }, c: { value: new Color(id === 'capy' ? '#ff9d1e' : id === 'glitch' ? '#d034ff' : '#7a2bff') } },
      vertexShader: 'varying vec2 at; void main(){ at = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * .95, .006, position.z * .95, 1.); }',
      fragmentShader: 'uniform float k; uniform vec3 c; varying vec2 at; void main(){ float d = length(at); gl_FragColor = vec4(c, k * (.55 * pow(max(0., 1. - d), 1.6) + .5 * exp(-pow((d - .72) * 22., 2.)))); \n#include <colorspace_fragment>\n }',
    }),
  );
  floorGlow.frustumCulled = false;
  effects.add(floorGlow);
  made.push(floorGlow.geometry, floorGlow.material as Material);

  const glows: Sprite[] = [];
  if (id === 'ninja')
    for (const s of [-1, 1]) {
      const g = halo('#8b3dff', 0.36);
      g.position.set(0.106 * s, 1.655 * 1.07 - 0.151 - standing.head.y, 0.27);
      bones.head.add(g);
      glows.push(g);
      made.push(g.material);
    }

  // Cubes that break away from the glitching side.
  const loose: Loose[] = [];
  let cubes: InstancedMesh | null = null;
  const start = (figure.userData.cubes ?? gltf.scenes[0]?.userData.cubes) as [string, number, number, number, number][] | undefined;
  if (start) {
    const m = new MeshStandardMaterial({ color: '#cc1fe0', emissive: '#c414dc', emissiveIntensity: 0.7, roughness: 0.35 });
    const g = new BoxGeometry(1, 1, 1);
    cubes = new InstancedMesh(g, m, start.length);
    cubes.castShadow = true;
    cubes.frustumCulled = false;
    start.forEach(([bone, x, y, z, size], i) => {
      loose.push({ bone: bones[bone], home: new Vector3(x, y, z).sub(standing[bone]), size, seed: chance(i + 1) });
      cubes!.setColorAt(i, new Color().setHSL(0.8 + chance(i + 40) * 0.05, 0.95, 0.5 + chance(i + 80) * 0.28));
    });
    effects.add(cubes);
    made.push(g, m);
  }

  // Small oranges for Capy's streak.
  const orbit: Mesh[] = [];
  if (id === 'capy') {
    const g = new SphereGeometry(0.062, 20, 14);
    const m = new MeshStandardMaterial({ color: '#ff8a12', roughness: 0.38, emissive: '#ff6a00', emissiveIntensity: 0.12 });
    made.push(g, m);
    for (let i = 0; i < 5; i++) {
      const o = new Mesh(g, m);
      o.castShadow = true;
      effects.add(o);
      orbit.push(o);
    }
  }

  // ---- Where the soles are, to keep them on the floor
  const soles = SIDES.map((s) => {
    const f = standing[s + 'foot'];
    const long = id === 'capy' ? 0.33 : 0.24;
    return { bone: bones[s + 'foot'], under: [new Vector3(0, -f.y, -0.13), new Vector3(0, -f.y, long)] };
  });

  // Orange: held by the head unless a move sends it flying.
  const orange = bones.orange;
  const seat = orange ? orange.position.clone() : null;

  let now: GameMove | null = null;
  let shown: Pose | null = null;
  let from: Pose | null = null;
  // Dust is measured in screen dots, so it needs the height of the picture.
  const view = new Vector4();
  dust.onBeforeRender = (r, _, camera) => {
    const m = dust.material as ShaderMaterial;
    m.uniforms.px.value = (r.getCurrentViewport(view).w * camera.projectionMatrix.elements[5]) / 268;
    m.uniformsNeedUpdate = true;
  };
  const v = new Vector3();
  const w = new Vector3();
  const q = new Quaternion();
  const e = new Euler();
  const mat = new Matrix4();
  const size = new Vector3();

  function act(t: number, move: GameMove) {
    const p = new Pose();
    cast.stance(p, t);
    if (move === 'idle') cast.idle(p, t);
    else if (move === 'walk') {
      p.relax(0.8, /thigh|shin|foot|hips/);
      walk(p, t, cast.gait);
    } else if (move === 'run') {
      p.relax(1, /thigh|shin|foot|hips/);
      run(p, t, cast.gait);
    } else if (move === 'jump') jump(p, t, cast.tuck);
    else if (move === 'stride') {
      // In step with the ground of a running game.
      p.relax(1, /thigh|shin|foot|hips/);
      run(p, t, cast.gait, (t / 0.667) * PI * 2);
    } else if (move === 'think' || move === 'nervous' || move === 'hope' || move === 'sit') {
      if (move !== 'think') p.relax(1, /thigh|shin|foot|hips/);
      WAITING[move](p, t);
    } else if (move.startsWith('dance')) {
      p.relax(1, /thigh|shin|foot|hips|spine|chest|head/);
      DANCES[Number(move.slice(5)) % DANCES.length](p, t, cast.gait);
    } else cast.moves[move as 'win'](p, t);
    return p;
  }

  function pose(t: number, move: GameMove, { effects: on = true, still = false, gaze = null, enter = false }: Showing = {}) {
    if (move !== now) {
      from = now === null || still ? null : shown;
      now = move;
    }
    const p = act(still ? 0.6 : t, move);
    if (enter && !still && t < 0.95) {
      // Lands with bent knees and springs up.
      const drop = clamp(t / 0.34);
      p.crouch(hold(t, 0.3, 0.42, 0.46, 0.8) * 0.55);
      p.hop += (1 - drop * drop) * 1.9;
    }
    if (gaze && !still) p.add('head', -gaze[1] * 0.12, gaze[0] * 0.3, -gaze[0] * 0.05);
    if (from && !still && t < 0.3) p.mix(from, span(t, 0, 0.3));
    const c = still ? 0.6 : t;
    // Everyone blinks.
    const beat = c % 3.7;
    if (!still) p.blink = max(p.blink, beat > 3.52 ? sin(((beat - 3.52) / 0.18) * PI) : 0);
    shown = p;

    for (const b in bones) {
      const r = p.turns[b];
      if (r) bones[b].rotation.set(r[0], r[1], r[2]);
      else bones[b].rotation.set(0, 0, 0);
    }

    for (const [b, m] of [['larm', -1], ['rarm', 1]] as const) bones[b].position.x = rest[b].x + m * p.tuck;

    // The scarf: each piece follows the one before a little later.
    for (const [i, tail] of ['tailA', 'tailB'].entries())
      for (let k = 1; k <= 4; k++) {
        const b = bones[tail + k];
        if (!b) break;
        const wind = p.wind;
        const wave = sin(c * (3 + wind * 3.4) - k * 1.05 + i * 1.4);
        const side = i ? 0.42 : 0.62;
        b.rotation.set(
          (k === 1 ? 0.32 + wind * 0.62 : 0.05 * wind) + wave * (0.05 + 0.1 * wind),
          sin(c * 2.1 - k + i) * 0.06,
          -(k === 1 ? side * (0.7 + wind * 0.45) : 0.09 * wind) - cos(c * (2.6 + wind * 2.4) - k * 0.9 + i) * (0.04 + 0.08 * wind),
        );
      }

    // ---- Feet on the floor
    figure.rotation.set(0, p.spin, 0);
    figure.position.set(p.x, 0, 0);
    const hips = bones.hips;
    hips.position.copy(rest.hips);
    figure.updateMatrixWorld(true);
    root.updateWorldMatrix(true, false);
    let low = Infinity;
    for (const { bone, under } of soles) for (const u of under) low = min(low, root.worldToLocal(v.copy(u).applyMatrix4(bone.matrixWorld)).y);
    // Sitting, the seat is at one height for everybody, however long the legs.
    hips.position.y = move === 'sit' ? SEAT + 0.1 : rest.hips.y - low + p.hop;
    if (p.flip) {
      figure.rotation.set(p.flip, p.spin, 0, 'YXZ');
      const middle = 1 + p.hop;
      figure.position.set(p.x, middle, 0).sub(v.set(0, middle, 0).applyEuler(figure.rotation));
    }

    // ---- Capy's orange
    if (orange && seat) {
      orange.position.copy(seat);
      orange.rotation.set(-(p.turns.head?.[0] ?? 0) * 0.5 + sin(c * 0.9) * 0.02, 0, -(p.turns.head?.[2] ?? 0) * 0.5);
      if (move === 'correct' && p.extra > 0) {
        const u = p.extra;
        orange.position.y += 4 * u * (1 - u) * 0.42;
        orange.rotation.x += u * PI * 2;
      } else if (move === 'wrong' && p.extra < 0) {
        // Down the side of the head, two bounces, a pause, and back up.
        const u = -p.extra * 3.4;
        const fall = clamp(u / 0.75);
        const back = span(u, 2.35, 3.05);
        const far = 0.62 + 0.16 * span(u, 0.75, 1.6);
        const ground = -(standing.orange.y + 0.0) + 0.02;
        const one = clamp((u - 0.75) / 0.42);
        const two = clamp((u - 1.17) / 0.28);
        const y = fall < 1 ? ground * fall * fall + 0.1 * sin(fall * PI) : ground + 0.24 * 4 * one * (1 - one) + 0.07 * 4 * two * (1 - two);
        const x = (span(u, 0, 0.75) * 0.62 + (far - 0.62)) * 1;
        const f = 1 - back;
        // The place is worked out in the room, not on the nodding head.
        figure.updateMatrixWorld(true);
        const local = v.set(standing.orange.x + x * f, standing.orange.y + y * f + back * f * 1.6, standing.orange.z + 0.1 * f);
        const onHead = orange.position.clone().applyMatrix4(bones.head.matrixWorld);
        root.localToWorld(local);
        local.lerp(onHead, u < 0.15 ? 1 - span(u, 0, 0.15) : back ** 3);
        orange.position.copy(bones.head.worldToLocal(local));
        orange.rotation.z += -x * f * 6;
      } else if (move === 'streak') orange.position.y += (0.1 + 0.03 * sin(c * 2)) * span(t, 0.2, 1);
      // It turns about its middle, not about the point it sits on.
      v.set(0, ORANGE, 0).applyEuler(orange.rotation);
      orange.position.sub(v);
      orange.position.y += ORANGE;
    }

    blink.value = p.blink;
    figure.updateMatrixWorld(true);

    // ---- Light and effects
    effects.visible = on;
    const k = on ? p.power : 0;
    const ninja = id === 'ninja';
    for (const m of lit) m.emissiveIntensity = ninja ? (1 - p.blink * 0.92) * (on ? 1.9 + 1.5 * k + 0.12 * sin(c * 23) : 1.3) : id === 'glitch' ? (on ? 0.75 + 0.55 * k + (chance(floor(c * 12)) > 0.86 ? 0.5 : 0) : 0.3) : 1;
    for (const g of glows) {
      g.visible = on;
      g.material.opacity = (1 - p.blink * 0.9) * (0.32 + 0.4 * k);
    }
    const d = (dust.material as ShaderMaterial).uniforms;
    d.t.value = c;
    d.k.value = ninja ? clamp(k * 0.75) : clamp(k - 0.25);
    dust.position.set(p.x, max(0, p.hop - 0.05), 0);
    const g = (floorGlow.material as ShaderMaterial).uniforms;
    g.k.value = clamp(k - 0.35) * (0.85 + 0.15 * sin(c * 5));
    floorGlow.position.x = p.x;

    if (cubes && on) {
      root.updateWorldMatrix(true, false);
      const inverse = new Matrix4().copy(root.matrixWorld).invert();
      const storm = move === 'streak' ? span(t, 0, 0.9) : 0;
      const slip = move === 'correct' && t % 2.7 < 0.45 ? 1 : 0;
      loose.forEach((l, i) => {
        v.copy(l.home).applyMatrix4(l.bone.matrixWorld).applyMatrix4(inverse);
        const life = still ? l.seed : (c * (0.16 + 0.16 * l.seed) + l.seed * 7) % 1;
        // Half of them only tremble. The rest drift off and fade to nothing.
        const goes = i % 2;
        const out = goes ? life : 0.02 * sin(c * 3 + i);
        const step = floor(c * 9 + l.seed * 9);
        v.x -= out * (0.42 + 0.3 * l.seed) + (chance(step + i) > 0.93 ? 0.03 : 0);
        v.y += goes ? out * (l.seed - 0.32) * 0.5 : 0;
        v.z += (chance(i) - 0.5) * out * 0.35;
        let s = l.size * (goes ? 1 - life ** 2.2 : 1);
        if (slip) v.x += (chance(step * 3 + i) - 0.5) * 0.8;
        if (storm) {
          const a = c * (1.5 + l.seed) + i * 2.4;
          const up = (l.seed * 5 + c * 0.22) % 1;
          w.set(cos(a) * (0.55 + 0.25 * l.seed), 0.1 + up * 1.95, sin(a) * (0.55 + 0.25 * l.seed));
          v.lerp(w, storm);
          s = l.size * (1 + storm * 0.15);
        }
        if (move === 'wrong') {
          const fall = span(t % 3.6, 1.4 + l.seed * 0.3, 1.95 + l.seed * 0.4) * (1 - span(t % 3.6, 3.0, 3.5));
          v.y += (l.size / 2 - v.y) * fall * fall;
          s += (l.size - s) * fall;
        }
        q.setFromEuler(e.set(0, storm * c * (1 + l.seed) + (goes ? out * 0.6 : 0), 0));
        cubes!.setMatrixAt(i, mat.compose(v, q, size.setScalar(max(0.0001, s))));
      });
      cubes.instanceMatrix.needsUpdate = true;
    }
    orbit.forEach((o, i) => {
      const up = move === 'streak' ? span(t, 0.2 + i * 0.12, 0.9 + i * 0.12) : 0;
      o.visible = up > 0.01;
      const a = c * 0.9 + (i / orbit.length) * PI * 2;
      o.position.set(cos(a) * 0.86, 0.95 + 0.1 * sin(a * 2 + c) + p.hop, sin(a) * 0.86);
      o.scale.setScalar(max(0.001, up));
      o.rotation.y = a;
    });
  }

  return {
    root,
    pose,
    bones,
    dispose() {
      for (const m of made) m.dispose();
      cubes?.dispose();
    },
  };
}
