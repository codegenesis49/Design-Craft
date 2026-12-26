// Hats and accessories: toy ones for the creatures, and the same choices cut to
// fit a person's head.
import {
  Bone,
  BufferGeometry,
  Group,
  Matrix4,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type SkinnedMesh,
} from 'three';
import type { Plan } from './characters3d';
import { INK, Kit, flat, ink, mix, paint, shape, white } from './kit3d';
import { COLOURS, PEOPLE, personOf, type Look } from './look';

export function addExtra(k: Kit, a: number, plan: Plan, main: string) {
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


const steel = () => new MeshStandardMaterial({ color: '#23232b', roughness: 0.35, metalness: 0.6 });

/**
 * Puts the chosen accessory on a person. Measures are in centimetres. Hats
 * press the hair down, so the mesh may get its own copy of the shape.
 */
export function wear(head: Bone, look: Look, mesh: SkinnedMesh, model: { geometry: BufferGeometry; bones: { n: string }[]; inverses: Matrix4[] }) {
  const covered = PEOPLE[personOf(look)].covered;
  if (!look.a || (covered && ![4, 6, 10].includes(look.a))) return;
  const at = (name: string) => {
    const i = model.bones.findIndex((b) => b.n === 'Bip01_' + name);
    return new Vector3().setFromMatrixPosition(model.inverses[i].clone().invert());
  };
  const eye = at('LEye').add(at('REye')).multiplyScalar(0.5);
  const gap = Math.abs(at('LEye').x - at('REye').x) / 2;
  /** Moves every point of the head and hair above `from` to where `to` says. */
  const press = (from: number, to: (at: Vector3) => void) => {
    const own = model.geometry.clone();
    const q = own.attributes.position;
    const v = new Vector3();
    for (let i = 0; i < q.count; i++)
      if (q.getY(i) > from) {
        to(v.fromBufferAttribute(q, i));
        q.setXYZ(i, v.x, v.y, v.z);
      }
    mesh.geometry = own;
  };
  // How tall and wide the head is, hair included, measured above the eyes.
  const p = model.geometry.attributes.position;
  let top = eye.y;
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 5 && p.getY(i) > top) top = p.getY(i);
  let wide = 0;
  let ear = 0;
  let back = 0;
  let front = -99;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y > top - 7) wide = Math.max(wide, Math.abs(p.getX(i)));
    if (y > top - 9) {
      back = Math.min(back, p.getZ(i));
      front = Math.max(front, p.getZ(i));
    }
    if (Math.abs(y - eye.y + 2) < 3) ear = Math.max(ear, Math.abs(p.getX(i)));
  }
  // The skeleton's head has its own directions; this undoes them.
  const own = new Group();
  const inverse = model.inverses[model.bones.findIndex((b) => b.n === 'Bip01_Head')];
  inverse.decompose(own.position, own.quaternion, own.scale);
  head.add(own);
  const k = new Kit(own);
  if (look.a === 6 || look.a === 10) {
    const z = eye.z + 2.1;
    const frame = steel();
    const glass = new MeshPhysicalMaterial(
      look.a === 6
        ? { color: '#0c0c12', roughness: 0.06, metalness: 0.2, clearcoat: 1 }
        : { color: '#ffffff', roughness: 0.05, transparent: true, opacity: 0.14 },
    );
    for (const s of [-1, 1]) {
      const lens = k.ball(glass, [eye.x + s * (gap + 0.15), eye.y - 0.2, z], [2.55, 2.05, 0.3], [0, s * 0.14, 0]);
      lens.renderOrder = 2;
      const rim = k.ring(frame, [eye.x + s * (gap + 0.15), eye.y - 0.2, z], 1, 0.075, undefined, [0, s * 0.14, 0]);
      rim.scale.set(2.6, 2.1, 2.2);
      k.pill(frame, [eye.x + s * (gap + 3.6), eye.y + 0.3, z - 5.6], 0.16, 10.5, [Math.PI / 2, 0, s * 0.09]);
    }
    k.pill(frame, [eye.x, eye.y + 0.3, z + 0.25], 0.16, 1.1, [0, 0, Math.PI / 2]);
    return;
  }
  if (look.a === 4) {
    const x = Math.min(Math.max(ear, 7.6), 13);
    const shell = new MeshStandardMaterial({ color: '#15151c', roughness: 0.3, metalness: 0.4 });
    const pad = new MeshStandardMaterial({ color: '#2b2b35', roughness: 0.9 });
    const y = eye.y - 1.5;
    const z = eye.z - 9;
    const arc = k.ring(shell, [eye.x, y, z], 1, 0.06, Math.PI);
    arc.scale.set(x + 1, top - y + 1.2, 14);
    for (const s of [-1, 1]) {
      k.tube(pad, [eye.x + s * x, y, z], 3.5, 3.5, 1.8, [0, 0, Math.PI / 2]);
      k.tube(shell, [eye.x + s * (x + 1.4), y, z], 3.2, 3.7, 1.4, [0, 0, s * -Math.PI / 2]);
      k.ring(paint(COLOURS[look.h % COLOURS.length].hex, 0.3, 0.6), [eye.x + s * (x + 2.1), y, z], 2.2, 0.22, undefined, [0, Math.PI / 2, 0]);
    }
    return;
  }
  const z = (front + back) / 2;
  // Big hair stands out round a hat instead of holding it up in the air.
  const r = Math.min(wide, 10.2) + 0.7;
  if (look.a === 1) {
    const felt = new MeshStandardMaterial({ color: look.h === 0 ? '#2c5fd0' : '#c5202e', roughness: 0.9 });
    const under = new MeshStandardMaterial({ color: look.h === 0 ? '#1d3f8c' : '#7f1620', roughness: 0.95 });
    const base = eye.y + 4.6;
    const deep = Math.min((front - back) / 2, 12) + 0.7;
    const high = Math.min(top - base, 10) + 1;
    press(base - 1, (v) => {
      const far = Math.hypot((v.x - eye.x) / r, Math.max(0, v.y - base) / high, (v.z - z) / deep);
      const k = Math.min(1, 0.93 / far);
      v.set(eye.x + (v.x - eye.x) * k, v.y > base ? base + (v.y - base) * k : v.y, z + (v.z - z) * k);
    });
    k.put(shape('dome', () => new SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2)), felt, [eye.x, base, z], [r, high, deep]);
    k.ball(under, [eye.x, base + 0.1, z + deep + 0.4], [r * 0.82, 0.45, 6.6], [0.2, 0, 0]);
    k.ball(felt, [eye.x, base + 0.45, z + deep + 0.3], [r * 0.82, 0.45, 6.5], [0.2, 0, 0]);
    k.ball(felt, [eye.x, base + high, z], [0.8, 0.4, 0.8]);
    return;
  }
  // The other hats are the creatures' own, shrunk to the size of this head.
  const hat = new Group();
  own.add(hat);
  hat.scale.setScalar(r / 0.5);
  const sink = look.a === 9 ? -1 : look.a === 7 ? 1.5 : wide > 11 ? 8.5 : 4.6;
  if (look.a === 2) {
    // A crown is open, so the hair inside it stays as it is, only narrower.
    press(top - sink, (v) => {
      const k = Math.min(1, (r * 0.8) / Math.max(0.01, Math.hypot(v.x - eye.x, v.z - z)));
      v.set(eye.x + (v.x - eye.x) * k, Math.min(v.y, top - sink + 3.5), z + (v.z - z) * k);
    });
  } else if (sink > 4) press(top - sink, (v) => v.setY(top - sink + (v.y - top + sink) * 0.12));
  hat.position.set(eye.x, top - sink, look.a === 7 ? z + 3 : z);
  addExtra(new Kit(hat), look.a, { top: { y: 0.12, r: 0.44 }, ears: { x: 0, y: 0 }, face: { y: 0, z: 0, gap: 0 } }, COLOURS[look.h % COLOURS.length].hex);
}
