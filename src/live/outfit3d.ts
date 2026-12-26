// Hats and accessories for the creatures.
import { SphereGeometry, TorusGeometry } from 'three';
import { INK, Kit, flat, ink, mix, paint, shape, white } from './kit3d';
import type { Plan } from './characters3d';
import { COLOURS } from './look';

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
