// The game characters, modelled in code: rounded toy shapes, a face, arms and
// feet, and an optional hat. No model or texture files. People are built in
// people3d.ts; this file gives everyone a face, a hat and their acting.
import { CircleGeometry, CylinderGeometry, Group, Mesh, SphereGeometry, TorusGeometry, type Material, type Object3D } from 'three';
import { flames } from './flames3d';
import { INK, Kit, flat, ink, mix, paint, shape, white } from './kit3d';
import { person } from './people3d';
import { COLOURS, isPerson, type Look } from './look';

export type Plan = {
  /** Where the face sits: height, distance forward, half the eye gap. */
  face: { y: number; z: number; gap: number; eye?: number; look?: 'glow' | 'one' | 'none' };
  /** Top of the head, for hats, and how wide the head is there. */
  top: { y: number; r: number; z?: number };
  /** Width at the ears, for headphones. */
  ears: { x: number; y: number };
  arms?: { x: number; y: number; z?: number } | null;
  feet?: { x: number; z: number; colour?: string } | null;
  /** Holds the face and hat, when they are not on the body. */
  head?: Group;
  /** Turns and nods the head. */
  neck?: Group;
  mouth?: { y: number; z: number };
  /** Colour of eyebrows that always show. Others only frown when they mean it. */
  brows?: string;
  hands?: string;
  /** Head coverings take the place of a hat. */
  covered?: boolean;
};

export type Paints = { main: Material; dark: Material; light: Material; hex: string };
type Builder = (k: Kit, p: Paints) => Plan;


/** Round body used by most animals. */
function egg(k: Kit, m: Material, belly?: Material) {
  k.ball(m, [0, 1.04, 0], [0.86, 0.96, 0.76]);
  if (belly) k.ball(belly, [0, 0.76, 0.2], [0.62, 0.62, 0.64]);
}
const EGG: Plan = {
  face: { y: 1.24, z: 0.7, gap: 0.29 },
  top: { y: 1.94, r: 0.44 },
  ears: { x: 0.84, y: 1.24 },
  arms: { x: 0.8, y: 0.96 },
  feet: { x: 0.34, z: 0.2 },
};

const BUILD: Builder[] = [
  // Robot
  (k, { main, dark }) => {
    k.box(main, [0, 1.16, 0], [1.6, 1.36, 1.1], 0.28);
    k.box(ink(), [0, 1.22, 0.5], [1.24, 0.82, 0.18], 0.09);
    k.tube(dark, [0, 0.4, 0], 0.4, 0.5, 0.3);
    for (const x of [-0.86, 0.86]) k.tube(dark, [x, 1.22, 0], 0.2, 0.2, 0.16, [0, 0, Math.PI / 2]);
    for (const x of [-0.3, 0, 0.3]) k.ball(paint('#ffd43b', 0.3, 0.5), [x, 0.66, 0.54], [0.06, 0.06, 0.04]);
    return {
      face: { y: 1.28, z: 0.6, gap: 0.3, look: 'glow' },
      top: { y: 1.82, r: 0.46 },
      ears: { x: 0.88, y: 1.22 },
      arms: { x: 0.88, y: 0.9 },
      feet: { x: 0.36, z: 0.14 },
    };
  },
  // Cat
  (k, { main, dark, light }) => {
    egg(k, main, light);
    for (const s of [-1, 1]) {
      k.cone(main, [s * 0.5, 1.92, 0], 0.3, 0.56, [0, 0, s * -0.3], 4);
      k.cone(paint('#ff9fb8'), [s * 0.5, 1.88, 0.11], 0.17, 0.36, [0, 0, s * -0.3], 4);
      for (const y of [1.02, 1.12]) k.pill(ink(), [s * 0.62, y, 0.58], 0.012, 0.32, [0.2, 0, Math.PI / 2 + s * (y - 1.07) * 3]);
    }
    k.ball(paint('#ff7d9c'), [0, 1.12, 0.77], [0.075, 0.055, 0.05]);
    k.ring(dark, [0.62, 0.72, -0.62], 0.36, 0.1, Math.PI * 1.2, [0, 0.4, -0.7]);
    for (const x of [-0.16, 0, 0.16]) k.pill(dark, [x, 1.83, 0.4], 0.04, 0.16, [-0.7, 0, 0]);
    return EGG;
  },
  // Fox
  (k, { main, dark }) => {
    egg(k, main, white());
    for (const s of [-1, 1]) {
      k.cone(main, [s * 0.52, 1.98, 0], 0.32, 0.74, [0, 0, s * -0.26], 4);
      k.cone(ink(), [s * 0.61, 2.24, 0], 0.13, 0.26, [0, 0, s * -0.26], 4);
      k.ball(white(), [s * 0.4, 1.02, 0.5], [0.34, 0.24, 0.26]);
    }
    k.cone(white(), [0, 1.04, 0.86], 0.17, 0.42, [Math.PI / 2, 0, 0]);
    k.ball(ink(), [0, 1.05, 1.07], [0.09, 0.08, 0.08]);
    k.ball(main, [0.72, 0.78, -0.62], [0.34, 0.62, 0.34], [0, 0, -0.7]);
    k.ball(white(), [1.05, 1.1, -0.66], [0.22, 0.3, 0.22], [0, 0, -0.7]);
    k.ball(dark, [0, 0.2, 0], [0.5, 0.14, 0.44]);
    return { ...EGG, face: { y: 1.32, z: 0.68, gap: 0.3 } };
  },
  // Frog
  (k, { main, light }) => {
    k.ball(main, [0, 0.94, 0], [0.98, 0.84, 0.8]);
    k.ball(light, [0, 0.7, 0.24], [0.7, 0.54, 0.62]);
    for (const s of [-1, 1]) {
      k.ball(main, [s * 0.44, 1.68, 0.22], [0.34, 0.34, 0.32]);
      k.ball(paint('#ff8fa3'), [s * 0.66, 1.06, 0.55], [0.14, 0.09, 0.08]);
    }
    return {
      face: { y: 1.72, z: 0.46, gap: 0.44, eye: 0.2 },
      top: { y: 1.74, r: 0.3, z: -0.12 },
      ears: { x: 0.92, y: 1.1 },
      arms: { x: 0.9, y: 0.82 },
      feet: { x: 0.48, z: 0.3 },
    };
  },
  // Penguin
  (k, { main }) => {
    egg(k, main, white());
    for (const s of [-1, 1]) k.ball(white(), [s * 0.24, 1.28, 0.36], [0.34, 0.36, 0.38]);
    k.cone(paint('#ff9d1f'), [0, 1.1, 0.9], 0.15, 0.36, [Math.PI / 2, 0, 0]);
    return { ...EGG, face: { y: 1.32, z: 0.73, gap: 0.25 }, feet: { x: 0.34, z: 0.3, colour: '#ff9d1f' } };
  },
  // Octopus
  (k, { main, dark, light }) => {
    k.ball(main, [0, 1.3, 0], [0.88, 0.88, 0.8]);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.22;
      k.pill(main, [Math.cos(a) * 0.52, 0.42, Math.sin(a) * 0.46], 0.17, 0.42, [Math.sin(a) * -0.55, 0, Math.cos(a) * 0.55]);
      k.ball(light, [Math.cos(a) * 0.72, 0.2, Math.sin(a) * 0.66], [0.17, 0.12, 0.17]);
    }
    for (const [x, y, r] of [[-0.46, 1.86, 0.1], [0.36, 1.96, 0.13], [0.6, 1.68, 0.08]])
      k.ball(dark, [x, y, 0.28], [r, r, r * 0.6]);
    return {
      face: { y: 1.34, z: 0.76, gap: 0.31, eye: 0.19 },
      top: { y: 2.12, r: 0.42 },
      ears: { x: 0.88, y: 1.36 },
      arms: { x: 0.84, y: 1.02 },
      feet: null,
    };
  },
  // Dino
  (k, { main, dark, light }) => {
    egg(k, main, light);
    k.ball(main, [0, 1.12, 0.56], [0.52, 0.34, 0.42]);
    for (const s of [-1, 1]) k.ball(ink(), [s * 0.16, 1.24, 0.95], [0.04, 0.05, 0.03]);
    for (let i = 0; i < 5; i++) {
      const a = -0.2 + i * 0.5;
      k.cone(paint('#ffb52e'), [0, 1.1 + Math.cos(a) * 0.98, -Math.sin(a) * 0.82], 0.19, 0.42, [-a, 0, 0], 4);
    }
    k.cone(main, [0, 0.42, -0.88], 0.36, 1.05, [-1.9, 0, 0]);
    k.ball(dark, [0.5, 1.5, 0.42], [0.1, 0.1, 0.06]);
    k.ball(dark, [-0.58, 1.36, 0.36], [0.08, 0.08, 0.06]);
    return { ...EGG, face: { y: 1.5, z: 0.64, gap: 0.3 } };
  },
  // Ghost
  (k, { main, dark }) => {
    k.ball(main, [0, 1.36, 0], [0.8, 0.82, 0.72]);
    k.tube(main, [0, 0.86, 0], 0.79, 0.9, 1.02);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      k.ball(i % 2 ? main : dark, [Math.cos(a) * 0.72, 0.34, Math.sin(a) * 0.68], [0.24, 0.24, 0.24]);
    }
    for (const s of [-1, 1]) k.ball(paint('#ff9fc4'), [s * 0.5, 1.18, 0.6], [0.13, 0.08, 0.08]);
    return {
      face: { y: 1.4, z: 0.7, gap: 0.27, eye: 0.17 },
      top: { y: 2.12, r: 0.4 },
      ears: { x: 0.82, y: 1.4 },
      arms: { x: 0.8, y: 1.02 },
      feet: null,
    };
  },
  // Alien
  (k, { main, dark, light }) => {
    egg(k, main, light);
    for (const s of [-1, 1]) {
      k.pill(dark, [s * 0.36, 2.02, 0], 0.045, 0.34, [0, 0, s * -0.4]);
      k.ball(paint('#ffe14d', 0.25, 0.7), [s * 0.47, 2.28, 0], [0.13, 0.13, 0.13]);
    }
    return { ...EGG, face: { y: 1.3, z: 0.68, gap: 0, eye: 0.34, look: 'one' } };
  },
  // Panda
  (k, { main, hex }) => {
    const patch = paint(hex === COLOURS[8].hex ? '#34344a' : mix(hex, '#1a1a2c', 0.72));
    egg(k, main);
    for (const s of [-1, 1]) {
      k.ball(patch, [s * 0.6, 1.8, -0.02], [0.27, 0.27, 0.18]);
      k.ball(patch, [s * 0.3, 1.24, 0.6], [0.23, 0.29, 0.12], [0, s * 0.4, s * 0.35]);
    }
    k.ball(ink(), [0, 1.06, 0.76], [0.09, 0.065, 0.05]);
    return { ...EGG, feet: { x: 0.34, z: 0.2, colour: '#34344a' }, face: { y: 1.24, z: 0.74, gap: 0.29, eye: 0.13 } };
  },
  // Unicorn
  (k, { main, light }) => {
    egg(k, white());
    k.ball(light, [0, 0.98, 0.52], [0.44, 0.3, 0.36]);
    k.cone(paint('#ffcf33', 0.25, 0.4), [0, 2.14, 0.3], 0.13, 0.62, [0.32, 0, 0]);
    ['#ff6fb5', '#ffc928', '#1fc2b0', '#8a5cff'].forEach((c, i) =>
      k.ball(paint(c), [Math.sin(i * 1.9) * 0.14, 1.94 - i * 0.36, -0.42 - Math.sin(i * 0.9) * 0.34], [0.26, 0.3, 0.24]),
    );
    for (const s of [-1, 1]) k.cone(main, [s * 0.5, 1.9, 0], 0.16, 0.4, [0, 0, s * -0.4]);
    k.ball(main, [0.24, 1.86, 0.44], [0.3, 0.14, 0.18], [0, 0, -0.5]);
    return { ...EGG, face: { y: 1.38, z: 0.68, gap: 0.31 }, top: { y: 1.94, r: 0.44, z: -0.12 } };
  },
  // Shark
  (k, { main, dark }) => {
    egg(k, main, white());
    k.cone(dark, [0, 2.02, -0.12], 0.4, 0.72, [-0.35, 0, 0], 20, [0.12, 0.72, 0.42]);
    k.cone(dark, [0, 0.66, -0.98], 0.4, 0.8, [-1.2, 0, 0], 20, [0.12, 0.8, 0.42]);
    for (let i = -2; i <= 2; i++) k.cone(white(), [i * 0.13, 0.9, 0.79 - Math.abs(i) * 0.025], 0.065, 0.13, [Math.PI, 0, 0], 4);
    for (const s of [-1, 1]) for (const z of [0.1, 0.24]) k.pill(dark, [s * 0.8, 1.02, z], 0.025, 0.2);
    return { ...EGG, face: { y: 1.38, z: 0.68, gap: 0.33 }, top: { y: 1.94, r: 0.42, z: 0.1 } };
  },
  // Cactus
  (k, { main, light }) => {
    k.tube(paint('#c8673a'), [0, 0.28, 0], 0.66, 0.5, 0.52);
    k.tube(paint('#de7d4d'), [0, 0.52, 0], 0.74, 0.74, 0.16);
    k.ball(main, [0, 1.24, 0], [0.7, 0.88, 0.64]);
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4;
      const y = 0.8 + (i / 14) * 1.05;
      const r = Math.sqrt(Math.max(0, 1 - ((y - 1.24) / 0.88) ** 2));
      if (Math.sin(a) > 0.55 && y > 0.9 && y < 1.7) continue;
      k.cone(light, [Math.cos(a) * 0.7 * r, y, Math.sin(a) * 0.64 * r], 0.03, 0.14, [Math.sin(a) * 1.5, 0, -Math.cos(a) * 1.5], 5);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      k.ball(paint('#ff6fb5'), [0.34 + Math.cos(a) * 0.12, 1.98 + Math.sin(a) * 0.12, 0.2], [0.09, 0.09, 0.05]);
    }
    k.ball(paint('#ffd43b'), [0.34, 1.98, 0.24], [0.07, 0.07, 0.05]);
    return {
      face: { y: 1.34, z: 0.6, gap: 0.25 },
      top: { y: 2.06, r: 0.4 },
      ears: { x: 0.7, y: 1.36 },
      arms: { x: 0.7, y: 1.06 },
      feet: null,
    };
  },
  // Toast
  (k, { hex }) => {
    const crust = paint(mix(hex, '#8a4b1f', 0.45));
    const crumb = paint(mix(hex, '#fff0cf', 0.72), 0.75);
    k.box(crust, [0, 1.02, 0], [1.56, 1.42, 0.5], 0.22);
    for (const s of [-1, 1]) k.ball(crust, [s * 0.42, 1.66, 0], [0.47, 0.34, 0.25]);
    k.box(crumb, [0, 1.02, 0.09], [1.32, 1.2, 0.46], 0.2);
    for (const s of [-1, 1]) k.ball(crumb, [s * 0.4, 1.6, 0.09], [0.36, 0.25, 0.235]);
    k.box(paint('#ffe04a', 0.25, 0.2), [0.3, 1.66, 0.34], [0.34, 0.26, 0.1], 0.04, [0, 0, 0.2]);
    return {
      face: { y: 1.16, z: 0.32, gap: 0.3 },
      top: { y: 1.92, r: 0.44 },
      ears: { x: 0.8, y: 1.2 },
      arms: { x: 0.8, y: 0.86, z: 0 },
      feet: { x: 0.36, z: 0.08 },
    };
  },
  // Burger
  (k, { main, hex }) => {
    k.ball(main, [0, 1.3, 0], [0.96, 0.74, 0.9]);
    k.tube(paint('#6b3a22', 0.7), [0, 0.78, 0], 0.96, 0.96, 0.24);
    k.box(paint('#ffc928'), [0, 0.95, 0], [1.42, 0.07, 1.42], 0.03, [0, 0.5, 0]);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      k.ball(paint('#5fd068'), [Math.cos(a) * 0.88, 1.05 + (i % 2) * 0.05, Math.sin(a) * 0.86], [0.24, 0.07, 0.24]);
    }
    k.ball(main, [0, 0.5, 0], [0.92, 0.3, 0.88]);
    const seed = paint(mix(hex, '#fff6dd', 0.85));
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4;
      const r = 0.16 + (i / 11) * 0.5;
      const y = 1.3 + 0.75 * Math.sqrt(1 - (r / 0.96) ** 2);
      if (Math.sin(a) > 0.6 && r > 0.45) continue;
      k.ball(seed, [Math.cos(a) * r, y, Math.sin(a) * r], [0.055, 0.03, 0.035], [0, a, 0]);
    }
    return {
      face: { y: 1.58, z: 0.82, gap: 0.31 },
      top: { y: 1.98, r: 0.46 },
      ears: { x: 0.95, y: 1.4 },
      arms: { x: 0.94, y: 0.86 },
      feet: { x: 0.4, z: 0.2 },
    };
  },
  // Bee
  (k, { main }) => {
    egg(k, main);
    for (const y of [0.5, 0.82]) {
      const r = Math.sqrt(1 - ((y - 1.04) / 0.96) ** 2);
      k.put(shape('band', () => new CylinderGeometry(1, 1, 0.16, 36)), ink(), [0, y, 0], [0.875 * r, 1, 0.775 * r]);
    }
    k.cone(ink(), [0, 0.6, -0.86], 0.1, 0.36, [-Math.PI / 2 - 0.3, 0, 0]);
    for (const s of [-1, 1]) {
      k.ball(flat('#e6f6ff', 0.72), [s * 0.62, 1.74, -0.52], [0.28, 0.56, 0.06], [0.1, 0, s * -0.75]);
      k.pill(ink(), [s * 0.24, 2.06, 0.1], 0.035, 0.26, [0, 0, s * -0.35]);
      k.ball(ink(), [s * 0.32, 2.26, 0.1], [0.09, 0.09, 0.09]);
      k.ball(paint('#ff8f8f'), [s * 0.52, 1.1, 0.56], [0.12, 0.08, 0.07]);
    }
    return { ...EGG, face: { y: 1.3, z: 0.7, gap: 0.28 } };
  },
];

function addExtra(k: Kit, a: number, plan: Plan, main: string) {
  const { y, r, z = 0 } = plan.top;
  const gold = paint('#ffcb2e', 0.22, 0.25);
  // Hats sit a little into the head, so no gap shows on a round one.
  const base = y - 0.12;
  const contrast = main === COLOURS[0].hex ? '#3b8cff' : '#f0424f';
  // Glasses and headphones go with anything; hats do not go over a hijab.
  if (plan.covered && ![4, 6, 10].includes(a)) return;
  switch (a) {
    case 1: // Cap
      k.put(shape('dome', () => new SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2)), paint(contrast), [0, base - 0.06, z], [r + 0.16, 0.46, r + 0.16]);
      k.ball(paint(mix(contrast, '#000000', 0.25)), [0, base - 0.02, z + r + 0.24], [0.4, 0.055, 0.36]);
      k.ball(white(), [0, base + 0.4, z], [0.07, 0.05, 0.07]);
      break;
    case 2: // Crown
      k.tube(gold, [0, base + 0.12, z], r + 0.02, r - 0.04, 0.24);
      for (let i = 0; i < 7; i++) {
        const t = (i / 7) * Math.PI * 2 + Math.PI / 2;
        k.cone(gold, [Math.cos(t) * r * 0.9, base + 0.36, z + Math.sin(t) * r * 0.9], 0.12, 0.3, undefined, 4);
        k.ball(paint(['#f0424f', '#3b8cff', '#45c45a'][i % 3], 0.2, 0.3), [Math.cos(t) * r, base + 0.13, z + Math.sin(t) * r], [0.06, 0.06, 0.06]);
      }
      break;
    case 3: // Party hat
      k.cone(paint('#8a5cff'), [0, base + 0.42, z], r * 0.86, 0.96);
      for (let i = 0; i < 3; i++) k.ring(paint('#ffd43b'), [0, base + 0.16 + i * 0.24, z], r * (0.72 - i * 0.215), 0.035, undefined, [Math.PI / 2, 0, 0]);
      k.ball(paint('#ff6fb5'), [0, base + 0.92, z], [0.13, 0.13, 0.13]);
      break;
    case 4: { // Headphones
      const { x, y: ey } = plan.ears;
      const h = y - ey + 0.1;
      k.put(shape('band-half', () => new TorusGeometry(1, 0.075, 10, 30, Math.PI)), paint(INK, 0.3, 0), [0, ey, 0], [x + 0.06, h, 1]);
      for (const s of [-1, 1]) {
        k.tube(paint(contrast), [s * (x + 0.05), ey, 0.02], 0.28, 0.28, 0.2, [0, 0, Math.PI / 2]);
        k.tube(paint(INK, 0.3, 0), [s * (x - 0.05), ey, 0.02], 0.23, 0.23, 0.16, [0, 0, Math.PI / 2]);
      }
      break;
    }
    case 5: // Wizard hat
      k.tube(paint('#4338ca'), [0, base + 0.05, z], r + 0.4, r + 0.44, 0.07);
      k.cone(paint('#4f46e5'), [0, base + 0.5, z], r + 0.02, 0.94);
      k.cone(paint('#4f46e5'), [0.1, base + 0.98, z], 0.12, 0.36, [0, 0, -0.8]);
      for (const [x, dy, dz] of [[-0.16, 0.34, 0.3], [0.16, 0.5, 0.19], [0, 0.18, 0.44]])
        k.ball(paint('#ffe14d', 0.3, 0.6), [x, base + dy, z + dz], [0.06, 0.06, 0.04]);
      break;
    case 6: { // Sunglasses
      const f = plan.face;
      const w = Math.max(f.gap, 0.27);
      for (const s of [-1, 1]) k.box(paint('#14122a', 0.08, 0), [s * w, f.y, f.z + 0.15], [0.5, 0.34, 0.09], 0.044, [0, s * 0.18, 0]);
      k.box(paint('#14122a', 0.08, 0), [0, f.y + 0.09, f.z + 0.16], [0.24, 0.07, 0.07], 0.03);
      for (const s of [-1, 1]) k.box(flat('#ffffff', 0.55), [s * w - 0.1, f.y + 0.06, f.z + 0.203], [0.07, 0.16, 0.012], 0, [0, s * 0.18, -0.5]);
      break;
    }
    case 7: // Bow
      for (const s of [-1, 1]) k.cone(paint('#ff4f9a'), [s * 0.2, base + 0.12, z + 0.2], 0.2, 0.36, [0, 0, s * (Math.PI / 2)], 16, [0.2, 0.36, 0.12]);
      k.ball(paint('#d92f7c'), [0, base + 0.12, z + 0.24], [0.1, 0.1, 0.1]);
      break;
    case 8: // Top hat
      k.tube(paint('#2b2743', 0.3, 0), [0, base + 0.06, z], r + 0.28, r + 0.28, 0.07);
      k.tube(paint('#2b2743', 0.3, 0), [0, base + 0.42, z], r + 0.02, r - 0.06, 0.7);
      k.tube(paint(contrast), [0, base + 0.18, z], r - 0.015, r - 0.03, 0.16);
      break;
    case 10: { // Glasses
      const f = plan.face;
      const w = Math.max(f.gap, 0.24);
      for (const s of [-1, 1]) k.ring(ink(), [s * w, f.y, f.z + 0.13], 0.2, 0.028, undefined, [0, s * 0.18, 0]);
      k.box(ink(), [0, f.y + 0.03, f.z + 0.16], [0.12, 0.05, 0.05], 0.02);
      break;
    }
    case 9: // Halo
      k.ring(paint('#ffe877', 0.2, 0.9), [0, base + 0.5, z], 0.4, 0.065, undefined, [Math.PI / 2 - 0.25, 0, 0]);
  }
}

export type Mood =
  | 'idle'
  | 'dance'
  | 'sad'
  /** Reading the question and glancing over the answers. */
  | 'think'
  /** Time is nearly up. */
  | 'nervous'
  /** Answered, and waiting to find out. */
  | 'hope'
  /** The jump for a right answer, then the pupil's own move. */
  | 'cheer'
  /** Running on the spot, for games that move the character themselves. */
  | 'run';

export type Acting = {
  mood: Mood;
  /** Drop in from above. */
  enter: boolean;
  still: boolean;
  /** Something to look at: -1 to 1 across and up. */
  gaze?: [number, number] | null;
  /** Flames round the feet: 1 orange, 2 blue, 3 cosmic. */
  heat?: number;
};

export type Rig = {
  root: Group;
  pose: (t: number, acting: Acting) => void;
  /** The moving parts, for games that animate a character themselves. */
  limbs: {
    root: Group;
    pivot: Group;
    arms: { arm: Group; s: number }[];
    feet: Object3D[];
    eyes: Group[];
    shadow: Object3D;
    /** People only: turns at the neck. */
    head?: Group;
  };
};

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (k: number) => k * k * (3 - 2 * k);
const { sin, cos, abs, PI, floor } = Math;

/** Builds one character. `pose(t)` sets it for `t` seconds after it appeared. */
export function buildCharacter(look: Look): Rig {
  const hex = COLOURS[look.h].hex;
  const paints: Paints = {
    hex,
    main: paint(hex),
    dark: paint(mix(hex, '#1b1235', 0.34)),
    light: paint(mix(hex, '#ffffff', 0.62)),
  };
  const root = new Group(); // hops
  const pivot = new Group(); // turns and flips about the middle
  const body = new Group();
  pivot.position.y = 1.05;
  body.position.y = -1.05;
  root.add(pivot);
  pivot.add(body);
  const k = new Kit(body);
  const plan = isPerson(look) ? person(k, paints, look) : BUILD[look.c](k, paints);
  const head = plan.head ?? body;
  addExtra(new Kit(head), look.a, plan, hex);

  // ---- Face
  const { face } = plan;
  const eyes: Group[] = [];
  // The parts of each eye that follow what it looks at.
  const irises: Group[] = [];
  const size = face.eye ?? 0.16;
  for (const s of face.look === 'one' ? [0] : [-1, 1]) {
    const eye = new Group();
    eye.position.set(s * face.gap, face.y, face.z);
    eye.rotation.y = s * face.gap * 0.7;
    head.add(eye);
    const e = new Kit(eye);
    if (face.look === 'glow') e.ball(paint('#6df7e0', 0.3, 1), [0, 0, 0.01], [0.13, 0.18, 0.04]);
    else {
      e.ball(white(), [0, 0, 0], [size, size * 1.2, size * 0.5]);
      const iris = new Group();
      eye.add(iris);
      irises.push(iris);
      const i = new Kit(iris);
      i.ball(ink(), [-s * 0.02, -0.01, size * 0.3], [size * 0.64, size * 0.82, size * 0.34]);
      i.ball(flat('#ffffff'), [size * 0.2, size * 0.34, size * 0.58], [size * 0.22, size * 0.22, size * 0.12]);
    }
    eyes.push(eye);
  }
  // Frogs keep their eyes on top, so the mouth sits well below them.
  const my = plan.mouth ? plan.mouth.y : look.c === 3 ? 1.12 : look.c === 11 ? 1.02 : look.c === 10 ? 0.96 : look.c === 14 ? 1.31 : face.y - (face.look === 'one' ? 0.46 : 0.32);
  const mz = plan.mouth ? plan.mouth.z : look.c === 3 ? 0.76 : look.c === 2 ? 0.8 : look.c === 6 ? 0.98 : look.c === 7 ? 0.84 : look.c === 10 ? 0.87 : look.c === 14 ? 0.9 : face.z + 0.05;
  const lip = face.look === 'glow' ? paint('#6df7e0', 0.3, 1) : ink();
  const happy = new Group();
  const glad = new Group();
  const upset = new Group();
  const oh = new Group();
  new Kit(happy).ring(lip, [0, my + 0.05, mz], 0.13, 0.032, PI, [0, 0, PI]);
  const g = new Kit(glad);
  g.ball(lip, [0, my - 0.02, mz], [0.17, 0.14, 0.05]);
  if (face.look !== 'glow') g.ball(paint('#ff6b81'), [0, my - 0.08, mz + 0.035], [0.1, 0.06, 0.03]);
  new Kit(upset).ring(lip, [0, my - 0.1, mz], 0.12, 0.032, PI);
  new Kit(oh).ball(lip, [0, my, mz], [0.075, 0.085, 0.05]);
  // Beaks and long noses already say enough.
  if (look.c !== 4 && look.c !== 2) head.add(happy, glad, upset, oh);

  // ---- Eyebrows and a drop of sweat, for acting
  const brows = face.look === 'glow' ? [] : (face.look === 'one' ? [0] : [-1, 1]).map((s) => {
    const brow = new Kit(head).pill(plan.brows ? paint(plan.brows) : ink(), [s * face.gap * 1.05, 0, face.z + (plan.brows ? 0.05 : 0.1)], 0.032, 0.17, [0, 0, PI / 2]);
    return { brow, s };
  });
  const sweat = new Kit(head).ball(paint('#7fd4ff', 0.15, 0.4), [face.gap + 0.32, face.y, face.z], [0.07, 0.11, 0.07]);

  // ---- Arms and feet
  const arms = plan.arms
    ? [-1, 1].map((s) => {
        const arm = new Group();
        arm.position.set(s * plan.arms!.x, plan.arms!.y, plan.arms!.z ?? 0.1);
        new Kit(arm).pill(look.c === 13 || look.c === 14 ? ink() : paints.main, [0, -0.2, 0], look.c === 13 || look.c === 14 ? 0.07 : 0.13, 0.26);
        if (plan.hands) new Kit(arm).ball(paint(plan.hands), [0, -0.42, 0.01], [0.125, 0.135, 0.125]);
        if (look.c === 13 || look.c === 14) new Kit(arm).ball(white(), [0, -0.42, 0], [0.14, 0.14, 0.14]);
        body.add(arm);
        return { arm, s, z: arm.position.z };
      })
    : [];
  const feet = plan.feet
    ? [-1, 1].map((s) =>
        k.ball(plan.feet!.colour ? paint(plan.feet!.colour) : paints.dark, [s * plan.feet!.x, 0.12, plan.feet!.z], [0.24, 0.14, 0.32]),
      )
    : [];

  // ---- Soft shadow, which shrinks as the character leaves the floor
  const holder = new Group();
  holder.add(root);
  const shadow = new Mesh(shape('disc', () => new CircleGeometry(1, 32)), flat('#0b0726', 0.32));
  shadow.rotation.x = -PI / 2;
  shadow.position.y = 0.01;
  holder.add(shadow);
  const fire = flames(holder);

  // Everything a pose can set. Moods blend from one set of numbers to the next.
  const REST = {
    x: 0, y: 0, squash: 0, turn: 0, flip: 0, lean: 0, away: 0,
    left: 0.35, right: 0.35, // arms out to the side
    leftUp: 0, rightUp: 0, // arms forward
    step: 0, stride: 0,
    nod: 0, tilt: 0, gx: 0, gy: 0,
    brow: 0, worry: 0, wide: 1,
  };
  type Pose = typeof REST;
  type Mouth = 'happy' | 'glad' | 'upset' | 'oh';
  let shown: Pose = REST;
  let before: Pose = REST;
  let was: Mood | null = null;
  const eyesOn: [number, number] = [0, 0];

  /** One of the eight moves a pupil can pick, `d` seconds in. */
  function move(d: number): Partial<Pose> {
    const beat = abs(sin(d * 5));
    const cycle = (d % 2) / 2;
    switch (look.m) {
      case 0: // Bounce
        return { y: beat * 0.5, squash: (1 - beat) ** 3 * 0.24 - beat * 0.05, left: 0.6 + beat * 1.9, right: 0.6 + beat * 1.9 };
      case 1: // Spin
        return { y: sin(cycle * PI) * 0.4, turn: ease(cycle) * PI * 4, left: 1.5, right: 1.5 };
      case 2: // Wave
        return { lean: sin(d * 5) * 0.12, tilt: sin(d * 5) * 0.12, left: 0.4, right: 2.5 + sin(d * 13) * 0.45, y: beat * 0.08 };
      case 3: // Jelly
        return { squash: sin(d * 11) * 0.2, lean: sin(d * 5.5) * 0.1, left: 1.1 + sin(d * 11) * 0.7, right: 1.1 - sin(d * 11) * 0.7 };
      case 4: { // Backflip
        const f = clamp((cycle - 0.18) / 0.55);
        return { y: sin(f * PI) * 0.72, flip: -ease(f) * PI * 2, squash: cycle < 0.18 ? sin((cycle / 0.18) * PI) * 0.24 : f === 1 ? sin(((cycle - 0.73) / 0.27) * PI) * 0.18 : 0, left: 2.6, right: 2.6 };
      }
      case 5: { // Disco
        const s = sin(d * 5) > 0;
        return { x: sin(d * 5) * 0.2, lean: -sin(d * 5) * 0.16, tilt: sin(d * 5) * 0.18, turn: sin(d * 5) * 0.5, y: abs(cos(d * 5)) * 0.12, left: s ? 0.4 : 2.7, right: s ? 2.7 : 0.4, step: sin(d * 5) };
      }
      case 6: { // Robot
        const n = floor(d * 4) % 4;
        return { turn: [-0.6, 0, 0.6, 0][n], left: [1.57, 2.8, 0.3, 1.57][n], right: [0.3, 1.57, 1.57, 2.8][n], y: n % 2 ? 0.06 : 0, lean: [0.08, 0, -0.08, 0][n] };
      }
      default: { // Rocket: off into the distance, then back down to earth
        const up = clamp((cycle - 0.2) / 0.25);
        const down = clamp((cycle - 0.5) / 0.22);
        const away = up < 1 ? up * up : 1 - down * down;
        const arms = cycle > 0.72 ? 2.6 : 0.1;
        return { away, y: away * 2.5, squash: cycle < 0.2 ? cycle * 1.3 + sin(d * 60) * 0.02 : cycle > 0.72 ? sin(clamp((cycle - 0.72) / 0.2) * PI) * 0.28 : -0.1, left: arms, right: arms };
      }
    }
  }

  function act(t: number, mood: Mood, enter: boolean): [Partial<Pose>, Mouth] {
    const breath = sin(t * 2.6);
    switch (mood) {
      case 'think': {
        // Reads, then looks over the answers below, then up for an idea.
        const n = t % 7;
        const [gx, gy] = n < 1.6 ? [0.7, 0.25] : n < 2.7 ? [-0.7, -0.8] : n < 3.8 ? [0.7, -0.8] : n < 5.6 ? [-0.5, 0.95] : [0.75, 0.1];
        const idea = clamp((n - 3.8) / 0.4) * clamp((5.6 - n) / 0.4);
        return [
          { squash: breath * 0.02, lean: sin(t * 0.9) * 0.04, tilt: 0.12 + sin(t * 1.1) * 0.05, right: -0.45, rightUp: 2.15 + sin(t * 4) * 0.06, left: 0.2, gx, gy, brow: 0.05 + idea * 0.09, step: Math.max(0, sin(t * 6)) * (n > 3.8 && n < 5.6 ? 0.8 : 0) },
          idea > 0.5 ? 'oh' : 'happy',
        ];
      }
      case 'nervous':
        return [
          { x: sin(t * 46) * 0.022, squash: 0.05 + abs(sin(t * 7)) * 0.05, left: -0.4, right: -0.4, leftUp: 2.3 + sin(t * 23) * 0.12, rightUp: 2.3 - sin(t * 23) * 0.12, gx: sin(t * 5) > 0 ? 0.8 : -0.8, gy: -0.7, brow: 0.1, worry: 0.45, wide: 1.18, step: sin(t * 14) },
          'oh',
        ];
      case 'hope': {
        const hop = abs(sin(t * 3.4));
        return [
          { y: hop * 0.13, squash: (1 - hop) ** 2 * 0.09, lean: sin(t * 1.7) * 0.07, tilt: sin(t * 1.7) * 0.1, left: -0.55, right: -0.55, leftUp: 1.75, rightUp: 1.75, gx: 0.45, gy: 0.75, brow: 0.08, worry: 0.2 },
          'happy',
        ];
      }
      case 'cheer': {
        // Down, up with a spin, land, punch the air, then the pupil's own move.
        if (t < 0.28) return [{ squash: ease(t / 0.28) * 0.3, left: 0.2, right: 0.2, leftUp: -0.7, rightUp: -0.7 }, 'glad'];
        if (t < 1.05) {
          const k = (t - 0.28) / 0.77;
          return [{ y: sin(k * PI) * 0.95, turn: ease(k) * PI * 2, squash: -0.12 * sin(k * PI), left: 2.7, right: 2.7, gy: 0.5, brow: 0.1 }, 'glad'];
        }
        if (t < 2.3) {
          const d = t - 1.05;
          const punch = abs(sin(d * 7.5));
          return [{ squash: sin(clamp(d / 0.24) * PI) * 0.3, y: d > 0.24 ? punch * 0.16 : 0, left: 0.5, right: 1.5 + punch * 1.35, tilt: -0.12, turn: -0.15, brow: 0.1 }, 'glad'];
        }
        return [move(t - 2.3), 'glad'];
      }
      case 'dance':
        return [move(t), 'glad'];
      case 'run': {
        const s = sin(t * 13);
        return [{ y: abs(cos(t * 13)) * 0.14, stride: s, left: 0.25, right: 0.25, leftUp: s * 1.1, rightUp: -s * 1.1, lean: s * 0.04, flip: 0.12 }, 'happy'];
      }
      case 'sad': {
        // Down for a moment, a breath, then up again and ready to go.
        const up = ease(clamp((t - 2.3) / 0.5));
        const fist = clamp((t - 2.8) / 0.2) * clamp((4.6 - t) / 0.4) * abs(sin((t - 2.8) * 6));
        const down = 1 - up;
        return [
          { squash: down * (0.1 + sin(t * 1.8) * 0.015) + up * breath * 0.02, lean: sin(t * 1.3) * 0.05 * down, flip: 0.12 * down, nod: 0.3 * down, tilt: sin(t * 1.5) * 0.1 * down, left: 0.06 + up * 0.3, right: 0.06 + up * 0.35 + fist * 2, gy: -0.8 * down, brow: -0.02 * down, worry: 0.5 * down, wide: 1 - 0.3 * down, y: fist * 0.08 },
          up > 0.5 ? 'happy' : 'upset',
        ];
      }
      default: {
        // Idle characters breathe, and show their move every few seconds.
        const from = enter ? 0.62 : 0;
        const d = (t - from) % 5.2;
        const on = t > from && d < 2;
        const k = on ? ease(clamp(d / 0.2) * clamp((2 - d) / 0.25)) : 0;
        const calm: Pose = { ...REST, squash: breath * 0.025, turn: sin(t * 0.9) * 0.14, left: 0.35 + breath * 0.06, right: 0.35 + breath * 0.06, tilt: sin(t * 0.7) * 0.05 };
        if (!on) return [calm, 'happy'];
        const m = { ...REST, ...move(d) };
        const out = { ...calm };
        for (const key of KEYS) out[key] = calm[key] + (m[key] - calm[key]) * k;
        // Whole turns and flips must finish, not fade.
        if (look.m === 1) out.turn = m.turn;
        out.flip = m.flip;
        return [out, 'happy'];
      }
    }
  }

  const STILL: Record<Mood, [Partial<Pose>, Mouth]> = {
    idle: [{ turn: -0.22 }, 'happy'],
    dance: [{ turn: -0.22, left: 2.5, right: 2.5 }, 'glad'],
    cheer: [{ turn: -0.22, left: 2.5, right: 2.5, brow: 0.08 }, 'glad'],
    think: [{ tilt: 0.14, right: -0.45, rightUp: 2.15, gx: 0.6, gy: 0.7, brow: 0.1 }, 'happy'],
    nervous: [{ left: -0.4, right: -0.4, leftUp: 2.3, rightUp: 2.3, brow: 0.1, worry: 0.45, wide: 1.15 }, 'oh'],
    hope: [{ left: -0.55, right: -0.55, leftUp: 1.75, rightUp: 1.75, gx: 0.4, gy: 0.7, worry: 0.2 }, 'happy'],
    sad: [{ squash: 0.08, nod: 0.25, left: 0.06, right: 0.06, gy: -0.6, worry: 0.5, wide: 0.75 }, 'upset'],
    run: [{ stride: 1, leftUp: 1, rightUp: -1 }, 'happy'],
  };
  const KEYS = Object.keys(REST) as (keyof Pose)[];
  const TURN = PI * 2;

  function pose(t: number, { mood, enter, still, gaze, heat = 0 }: Acting) {
    if (mood !== was) {
      // Carry on from here, with no leftover whole turns to unwind.
      before = { ...shown, turn: shown.turn - Math.round(shown.turn / TURN) * TURN, flip: shown.flip - Math.round(shown.flip / TURN) * TURN };
      if (was === null) before = REST;
      was = mood;
    }
    const [part, mouth] = still ? STILL[mood] : act(t, mood, enter);
    let p: Pose = { ...REST, ...part };
    if (gaze && !still) p = { ...p, gx: gaze[0], gy: gaze[1] };
    const k = still ? 1 : ease(clamp(t / 0.24));
    if (k < 1) for (const key of KEYS) p[key] = before[key] + (p[key] - before[key]) * k;
    if (enter && !still && t < 0.9) {
      // Dropped in from above, with a good splat.
      const fall = clamp(t / 0.34);
      const arms = t < 0.34 ? 2.7 : 1.4;
      p = { ...REST, y: (1 - fall * fall) * 3.8, squash: t < 0.34 ? -0.14 : sin(clamp((t - 0.34) / 0.3) * PI) * 0.36, left: arms, right: arms };
    }
    shown = p;
    // Eyes and head glide to what they look at.
    eyesOn[0] += (p.gx - eyesOn[0]) * (still ? 1 : 0.28);
    eyesOn[1] += (p.gy - eyesOn[1]) * (still ? 1 : 0.28);
    const [gx, gy] = eyesOn;

    root.position.set(p.x, p.y, 0);
    root.scale.set(1 + p.squash * 0.6, 1 - p.squash, 1 + p.squash * 0.6).multiplyScalar(Math.max(0.001, 1 - p.away));
    if (plan.neck) {
      pivot.rotation.set(p.flip, p.turn + gx * 0.12, p.lean);
      plan.neck.rotation.set(p.nod - gy * 0.2, gx * 0.32, p.tilt);
    } else pivot.rotation.set(p.flip + p.nod * 0.5 - gy * 0.1, p.turn + gx * 0.3, p.lean + p.tilt * 0.5);
    const blink = !still && t % 3.1 > 2.97 ? 0.1 : 1;
    for (const e of eyes) e.scale.set(p.wide > 1 ? p.wide : 1, p.wide * blink, 1);
    for (const i of irises) i.position.set(gx * size * 0.3, gy * size * 0.32, 0);
    for (const { brow, s } of brows) {
      brow.visible = !!plan.brows || p.worry > 0.1 || p.brow > 0.06;
      brow.position.y = face.y + size * 1.2 + 0.09 + p.brow;
      brow.rotation.z = PI / 2 - s * p.worry;
    }
    sweat.visible = mood === 'nervous';
    const drip = still ? 0.3 : (t * 0.9) % 1;
    sweat.position.y = face.y + 0.36 - drip * 0.5;
    sweat.scale.set(0.07, 0.11, 0.07).multiplyScalar(sin(clamp(drip) * PI) * 0.8 + 0.2);
    happy.visible = mouth === 'happy';
    glad.visible = mouth === 'glad';
    upset.visible = mouth === 'upset';
    oh.visible = mouth === 'oh';
    for (const { arm, s, z } of arms) {
      const up = s < 0 ? p.leftUp : p.rightUp;
      arm.rotation.set(-up, 0, s * (s < 0 ? p.left : p.right));
      // Shoulders come forward, so a raised hand reaches past the tummy.
      arm.position.z = z + clamp(up / 1.6) * (plan.head ? 0.16 : 0.5);
    }
    feet.forEach((f, i) => {
      const s = i ? 1 : -1;
      f.position.y = 0.12 + Math.max(0, i ? p.step : -p.step) * 0.14 + Math.max(0, p.stride * s) * 0.3;
      f.position.z = plan.feet!.z + p.stride * s * 0.36;
    });
    shadow.position.x = p.x;
    shadow.scale.setScalar(0.35 + clamp(1 - p.y / 2.6) * 0.55);
    fire(t, heat, still, mood === 'cheer');
  }
  return { root: holder, pose, limbs: { root, pivot, arms, feet, eyes, shadow, head: plan.neck } };
}
