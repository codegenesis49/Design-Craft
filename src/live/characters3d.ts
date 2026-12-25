// The sixteen game characters, modelled in code: rounded toy shapes, a face,
// arms and feet, and an optional hat. No model or texture files.
import {
  BoxGeometry,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { COLOURS, type Look } from './look';

// Shapes and colours are shared by every character on the page.
const shapes = new Map<string, BufferGeometry>();
const shape = (key: string, make: () => BufferGeometry) => {
  let g = shapes.get(key);
  if (!g) shapes.set(key, (g = make()));
  return g;
};
const paints = new Map<string, Material>();
const paint = (color: string, gloss = 0.42, glow = 0.1) => {
  const key = `${color} ${gloss} ${glow}`;
  let m = paints.get(key);
  if (!m)
    paints.set(
      key,
      (m = new MeshStandardMaterial({ color, roughness: gloss, emissive: color, emissiveIntensity: glow })),
    );
  return m;
};
const flat = (color: string, opacity = 1) => {
  const key = `flat ${color} ${opacity}`;
  let m = paints.get(key);
  if (!m)
    paints.set(key, (m = new MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 })));
  return m;
};
const mix = (a: string, b: string, k: number) =>
  '#' + new Color(a).lerp(new Color(b), k).getHexString();

type V = [number, number, number];
class Kit {
  constructor(public into: Group) {}
  put(g: BufferGeometry, m: Material, [x, y, z]: V, s: V = [1, 1, 1], r: V = [0, 0, 0]) {
    const mesh = new Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.scale.set(...s);
    mesh.rotation.set(...r);
    this.into.add(mesh);
    return mesh;
  }
  ball(m: Material, at: V, s: V, r?: V) {
    return this.put(shape('ball', () => new SphereGeometry(1, 36, 26)), m, at, s, r);
  }
  box(m: Material, at: V, [w, h, d]: V, round = 0.2, r?: V) {
    return this.put(
      round
        ? shape(`rbox ${w} ${h} ${d} ${round}`, () => new RoundedBoxGeometry(w, h, d, 4, round))
        : shape(`box ${w} ${h} ${d}`, () => new BoxGeometry(w, h, d)),
      m, at, undefined, r,
    );
  }
  cone(m: Material, at: V, radius: number, height: number, r?: V, sides = 20, s?: V) {
    return this.put(shape(`cone ${sides}`, () => new ConeGeometry(1, 1, sides)), m, at, s ?? [radius, height, radius], r);
  }
  tube(m: Material, at: V, top: number, bottom: number, height: number, r?: V) {
    return this.put(shape(`tube ${top} ${bottom} ${height}`, () => new CylinderGeometry(top, bottom, height, 28)), m, at, undefined, r);
  }
  pill(m: Material, at: V, radius: number, length: number, r?: V) {
    return this.put(shape(`pill ${radius} ${length}`, () => new CapsuleGeometry(radius, length, 6, 14)), m, at, undefined, r);
  }
  ring(m: Material, at: V, radius: number, thick: number, arc = Math.PI * 2, r?: V) {
    return this.put(shape(`ring ${radius} ${thick} ${arc}`, () => new TorusGeometry(radius, thick, 10, 30, arc)), m, at, undefined, r);
  }
}

const INK = '#23193a';
const WHITE = '#fbfbff';

type Plan = {
  /** Where the face sits: height, distance forward, half the eye gap. */
  face: { y: number; z: number; gap: number; eye?: number; look?: 'glow' | 'one' | 'none' };
  /** Top of the head, for hats, and how wide the head is there. */
  top: { y: number; r: number; z?: number };
  /** Width at the ears, for headphones. */
  ears: { x: number; y: number };
  arms?: { x: number; y: number; z?: number } | null;
  feet?: { x: number; z: number; colour?: string } | null;
};

type Paints = { main: Material; dark: Material; light: Material; hex: string };
type Builder = (k: Kit, p: Paints) => Plan;

const white = () => paint(WHITE, 0.5);
const ink = () => paint(INK, 0.22, 0);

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
    case 9: // Halo
      k.ring(paint('#ffe877', 0.2, 0.9), [0, base + 0.5, z], 0.4, 0.065, undefined, [Math.PI / 2 - 0.25, 0, 0]);
  }
}

export type Mood = 'idle' | 'dance' | 'sad';

export type Rig = {
  root: Group;
  pose: (t: number, opts: { mood: Mood; enter: boolean; still: boolean }) => void;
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
  const plan = BUILD[look.c](k, paints);
  addExtra(k, look.a, plan, hex);

  // ---- Face
  const { face } = plan;
  const eyes: Group[] = [];
  const size = face.eye ?? 0.16;
  for (const s of face.look === 'one' ? [0] : [-1, 1]) {
    const eye = new Group();
    eye.position.set(s * face.gap, face.y, face.z);
    eye.rotation.y = s * face.gap * 0.7;
    body.add(eye);
    const e = new Kit(eye);
    if (face.look === 'glow') e.ball(paint('#6df7e0', 0.3, 1), [0, 0, 0.01], [0.13, 0.18, 0.04]);
    else {
      e.ball(white(), [0, 0, 0], [size, size * 1.2, size * 0.5]);
      e.ball(ink(), [-s * 0.02, -0.01, size * 0.3], [size * 0.64, size * 0.82, size * 0.34]);
      e.ball(flat('#ffffff'), [size * 0.2, size * 0.34, size * 0.58], [size * 0.22, size * 0.22, size * 0.12]);
    }
    eyes.push(eye);
  }
  // Frogs keep their eyes on top, so the mouth sits well below them.
  const my = look.c === 3 ? 1.12 : look.c === 11 ? 1.02 : look.c === 10 ? 0.96 : look.c === 14 ? 1.31 : face.y - (face.look === 'one' ? 0.46 : 0.32);
  const mz = look.c === 3 ? 0.76 : look.c === 2 ? 0.8 : look.c === 6 ? 0.98 : look.c === 7 ? 0.84 : look.c === 10 ? 0.87 : look.c === 14 ? 0.9 : face.z + 0.05;
  const lip = face.look === 'glow' ? paint('#6df7e0', 0.3, 1) : ink();
  const happy = new Group();
  const glad = new Group();
  const upset = new Group();
  new Kit(happy).ring(lip, [0, my + 0.05, mz], 0.13, 0.032, PI, [0, 0, PI]);
  const g = new Kit(glad);
  g.ball(lip, [0, my - 0.02, mz], [0.17, 0.14, 0.05]);
  if (face.look !== 'glow') g.ball(paint('#ff6b81'), [0, my - 0.08, mz + 0.035], [0.1, 0.06, 0.03]);
  new Kit(upset).ring(lip, [0, my - 0.1, mz], 0.12, 0.032, PI);
  // Beaks and long noses already say enough.
  if (look.c !== 4 && look.c !== 2) body.add(happy, glad, upset);

  // ---- Arms and feet
  const arms = plan.arms
    ? [-1, 1].map((s) => {
        const arm = new Group();
        arm.position.set(s * plan.arms!.x, plan.arms!.y, plan.arms!.z ?? 0.1);
        new Kit(arm).pill(look.c === 13 || look.c === 14 ? ink() : paints.main, [0, -0.2, 0], look.c === 13 || look.c === 14 ? 0.07 : 0.13, 0.26);
        if (look.c === 13 || look.c === 14) new Kit(arm).ball(white(), [0, -0.42, 0], [0.14, 0.14, 0.14]);
        body.add(arm);
        return { arm, s };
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

  function pose(t: number, { mood, enter, still }: { mood: Mood; enter: boolean; still: boolean }) {
    let y = 0;
    let x = 0;
    let squash = 0; // positive is flatter
    let turn = 0;
    let flip = 0;
    let lean = 0;
    let left = 0.35;
    let right = 0.35;
    let step = 0;
    let away = 0; // 1 is too far off to see
    if (still) {
      turn = mood === 'sad' ? 0 : -0.22;
      if (mood === 'dance') left = right = 2.5;
    } else if (mood === 'sad') {
      squash = 0.09 + sin(t * 1.8) * 0.015;
      lean = sin(t * 1.3) * 0.05;
      flip = 0.2;
      left = right = 0.06;
    } else {
      // Idle characters breathe, and show their move every few seconds.
      const loop = 5.2;
      const from = enter ? 0.62 : 0;
      const d = mood === 'dance' ? t : (t - from) % loop;
      const on = mood === 'dance' || (t > from && d < 2);
      const fade = mood === 'dance' ? 1 : on ? ease(clamp(d / 0.2) * clamp((2 - d) / 0.25)) : 0;
      const beat = abs(sin(d * 5));
      let m = { y: 0, x: 0, squash: 0, turn: 0, flip: 0, lean: 0, left: 0.35, right: 0.35, step: 0 };
      const cycle = (d % 2) / 2;
      switch (look.m) {
        case 0: // Bounce
          m = { ...m, y: beat * 0.5, squash: (1 - beat) ** 3 * 0.24 - beat * 0.05, left: 0.6 + beat * 1.9, right: 0.6 + beat * 1.9 };
          break;
        case 1: // Spin
          m = { ...m, y: sin(cycle * PI) * 0.4, turn: ease(cycle) * PI * 4, left: 1.5, right: 1.5 };
          break;
        case 2: // Wave
          m = { ...m, lean: sin(d * 5) * 0.12, left: 0.4, right: 2.5 + sin(d * 13) * 0.45, y: abs(sin(d * 5)) * 0.08 };
          break;
        case 3: // Jelly
          m = { ...m, squash: sin(d * 11) * 0.2, lean: sin(d * 5.5) * 0.1, left: 1.1 + sin(d * 11) * 0.7, right: 1.1 - sin(d * 11) * 0.7 };
          break;
        case 4: { // Backflip
          const f = clamp((cycle - 0.18) / 0.55);
          m = { ...m, y: sin(f * PI) * 0.72, flip: -ease(f) * PI * 2, squash: cycle < 0.18 ? sin((cycle / 0.18) * PI) * 0.24 : f === 1 ? sin(((cycle - 0.73) / 0.27) * PI) * 0.18 : 0, left: 2.6, right: 2.6 };
          break;
        }
        case 5: { // Disco
          const s = sin(d * 5) > 0;
          m = { ...m, x: sin(d * 5) * 0.2, lean: -sin(d * 5) * 0.16, turn: sin(d * 5) * 0.5, y: abs(cos(d * 5)) * 0.12, left: s ? 0.4 : 2.7, right: s ? 2.7 : 0.4, step: sin(d * 5) };
          break;
        }
        case 6: { // Robot
          const n = floor(d * 4) % 4;
          m = { ...m, turn: [-0.6, 0, 0.6, 0][n], left: [1.57, 2.8, 0.3, 1.57][n], right: [0.3, 1.57, 1.57, 2.8][n], y: n % 2 ? 0.06 : 0, lean: [0.08, 0, -0.08, 0][n] };
          break;
        }
        case 7: { // Rocket: off into the distance, then back down to earth
          const up = clamp((cycle - 0.2) / 0.25);
          const down = clamp((cycle - 0.5) / 0.22);
          m = { ...m, y: (up < 1 ? up * up : 1 - down * down) * 2.5, squash: cycle < 0.2 ? cycle * 1.3 + sin(d * 60) * 0.02 : cycle > 0.72 ? sin(clamp((cycle - 0.72) / 0.2) * PI) * 0.28 : -0.1, left: 0.1, right: 0.1 };
          away = up < 1 ? up * up : 1 - down * down;
          if (cycle > 0.72) m.left = m.right = 2.6;
        }
      }
      const rest = 1 - fade;
      y = m.y * fade;
      x = m.x * fade;
      squash = m.squash * fade + sin(t * 2.6) * 0.025 * rest;
      turn = m.turn * (look.m === 1 ? 1 : fade) * (on ? 1 : 0) + sin(t * 0.9) * 0.14 * rest;
      flip = on ? m.flip : 0;
      lean = m.lean * fade;
      left = m.left * fade + (0.35 + sin(t * 2.6) * 0.06) * rest;
      right = m.right * fade + (0.35 + sin(t * 2.6) * 0.06) * rest;
      step = m.step * fade;
      if (enter && t < 0.9) {
        // Dropped in from above, with a good splat.
        const fall = clamp(t / 0.34);
        y = (1 - fall * fall) * 3.8;
        squash = t < 0.34 ? -0.14 : sin(clamp((t - 0.34) / 0.3) * PI) * 0.36;
        left = right = t < 0.34 ? 2.7 : 1.4;
        turn = flip = lean = x = 0;
      }
    }
    root.position.set(x, y, 0);
    root.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6).multiplyScalar(Math.max(0.001, 1 - away));
    pivot.rotation.set(flip, turn, lean);
    const blink = !still && t % 3.1 > 2.97 ? 0.1 : 1;
    for (const e of eyes) e.scale.y = mood === 'sad' ? 0.62 : blink;
    happy.visible = mood === 'idle';
    glad.visible = mood === 'dance';
    upset.visible = mood === 'sad';
    for (const { arm, s } of arms) arm.rotation.z = s * (s < 0 ? left : right);
    feet.forEach((f, i) => {
      f.position.y = 0.12 + Math.max(0, i ? step : -step) * 0.14;
    });
    const near = clamp(1 - y / 2.6);
    shadow.position.x = x;
    shadow.scale.setScalar(0.35 + near * 0.55);
  }
  return { root: holder, pose };
}
