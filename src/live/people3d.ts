// People: a big head on a small body in a hoodie, with eight hair and head
// covering styles. The face, arms and shoes are added in characters3d.ts.
import { Group, SphereGeometry } from 'three';
import type { Paints, Plan } from './characters3d';
import { Kit, mix, paint, shape } from './kit3d';
import { CLOTH, HAIR, SKINS, isCovered, personOf, type Look } from './look';

const NECK = 1.12;

export function person(k: Kit, { main, dark, light, hex }: Paints, look: Look): Plan {
  const { skin, style, hair } = personOf(look);
  const flesh = paint(SKINS[skin], 0.55, 0.08);
  const shade = paint(mix(SKINS[skin], '#b0302a', 0.2), 0.55, 0.08);
  const covered = isCovered(style);
  const colour = (covered ? CLOTH : HAIR)[hair].hex;
  const h = paint(colour, 0.5, 0.08);
  const deep = paint(mix(colour, '#140a20', 0.28), 0.5, 0.06);
  const jeans = paint(mix(hex, '#22264f', 0.78));

  // ---- Body
  for (const s of [-1, 1]) k.pill(jeans, [s * 0.21, 0.36, 0], 0.175, 0.16);
  k.ball(main, [0, 0.8, 0], [0.5, 0.46, 0.4]);
  k.ball(dark, [0, 0.62, 0.21], [0.27, 0.13, 0.2]); // pocket
  k.ring(dark, [0, 1.07, 0.02], 0.27, 0.085, undefined, [Math.PI / 2 - 0.12, 0, 0]); // hood
  for (const s of [-1, 1]) k.pill(light, [s * 0.09, 0.92, 0.38], 0.018, 0.14, [-0.2, 0, 0]);

  // ---- Head, turning at the neck
  const head = new Group();
  head.position.y = NECK;
  k.into.add(head);
  const inner = new Group();
  inner.position.y = -NECK;
  head.add(inner);
  const b = new Kit(inner);
  b.ball(flesh, [0, 1.6, 0], [0.66, 0.6, 0.58]);
  b.ball(shade, [0, 1.49, 0.585], [0.065, 0.05, 0.05]); // nose
  for (const s of [-1, 1]) b.ball(shade, [s * 0.4, 1.4, 0.4], [0.11, 0.06, 0.06]);
  if (style !== 6) for (const s of [-1, 1]) b.ball(flesh, [s * 0.66, 1.54, 0], [0.1, 0.13, 0.09]);

  // ---- Hair
  const cap = (grow = 0, tip = -0.52) =>
    b.put(shape('hair-cap', () => new SphereGeometry(1, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.56)), h, [0, 1.63, -0.03], [0.71 + grow, 0.65 + grow, 0.65 + grow], [tip, 0, 0]);
  let top = 2.24;
  switch (style) {
    case 0: // Short, with a side fringe
      cap();
      for (const [x, y, z, s] of [[-0.3, 2.0, 0.42, 0.2], [-0.04, 2.06, 0.44, 0.19], [0.22, 2.05, 0.4, 0.17]])
        b.ball(h, [x, y, z], [s * 1.25, s * 0.72, s], [0.5, 0, -0.25]);
      break;
    case 1: // Quiff
      cap(-0.01);
      for (const [x, y, z, s] of [[-0.26, 2.14, 0.32, 0.23], [0, 2.24, 0.34, 0.27], [0.27, 2.2, 0.26, 0.22], [0.06, 2.3, 0.08, 0.27], [-0.2, 2.24, 0.02, 0.24]])
        b.ball(h, [x, y, z], [s, s * 0.95, s * 1.1]);
      top = 2.4;
      break;
    case 2: // Afro
      b.ball(h, [0, 1.92, -0.2], [0.93, 0.76, 0.68]);
      for (let i = 0; i < 13; i++) {
        const a = -0.35 + (i / 12) * (Math.PI + 0.7);
        b.ball(i % 2 ? h : deep, [Math.cos(a) * 0.8, 1.86 + Math.sin(a) * 0.62, 0.04 - (i % 3) * 0.06], [0.23, 0.23, 0.23]);
      }
      top = 2.6;
      break;
    case 3: // Long
      cap(0.02);
      b.ball(h, [0, 1.3, -0.3], [0.72, 0.78, 0.38]);
      for (const s of [-1, 1]) {
        b.pill(h, [s * 0.63, 1.3, 0.06], 0.15, 0.6, [0, 0, s * 0.06]);
        b.ball(h, [s * 0.3, 2.04, 0.36], [0.3, 0.16, 0.2], [0.5, 0, s * -0.5]);
      }
      break;
    case 4: // Bun
      cap();
      b.ball(h, [0, look.a && look.a !== 6 && look.a !== 10 ? 1.9 : 2.38, look.a && look.a !== 6 && look.a !== 10 ? -0.72 : -0.12], [0.3, 0.27, 0.3]);
      b.ring(main, [0, 2.2, -0.1], 0.17, 0.05, undefined, [Math.PI / 2, 0, 0]);
      for (const s of [-1, 1]) b.ball(h, [s * 0.24, 2.08, 0.36], [0.3, 0.13, 0.2], [0.5, 0, s * -0.4]);
      break;
    case 5: // Braids with beads
      cap();
      for (const s of [-1, 1])
        for (let i = 0; i < 6; i++)
          b.ball(i === 5 ? main : i % 2 ? deep : h, [s * (0.68 + i * 0.018), 1.62 - i * 0.165, 0.1 + i * 0.02], i === 5 ? [0.09, 0.09, 0.09] : [0.13, 0.12, 0.13]);
      break;
    case 6: // Hijab
      b.ball(h, [0, 1.6, -0.13], [0.79, 0.76, 0.66]);
      b.ring(paint(mix(colour, '#ffffff', 0.45), 0.5, 0.1), [0, 1.57, 0.31], 0.53, 0.06);
      b.ball(h, [0, 1.02, 0], [0.56, 0.22, 0.46]);
      b.ball(deep, [0.3, 0.92, 0.28], [0.2, 0.17, 0.15], [0, 0, -0.5]);
      top = 2.32;
      break;
    default: { // Turban
      b.ball(h, [0, 2.12, -0.1], [0.8, 0.52, 0.7]);
      for (let i = 0; i < 5; i++)
        for (const s of [-1, 1])
          b.ball(i % 2 ? h : deep, [s * 0.24, 1.96 + i * 0.13, 0.16 - i * 0.05], [0.64 - i * 0.07, 0.115, 0.52 - i * 0.05], [0.3, 0, s * -0.5]);
      b.ball(main, [0, 2.12, 0.62], [0.08, 0.1, 0.05]); // brooch
      top = 2.6;
    }
  }
  return {
    face: { y: 1.62, z: 0.5, gap: 0.25, eye: 0.145 },
    mouth: { y: 1.33, z: 0.525 },
    top: { y: top, r: style === 2 ? 0.5 : 0.46, z: -0.06 },
    ears: { x: style === 2 ? 0.86 : 0.7, y: 1.56 },
    arms: { x: 0.45, y: 1.0, z: 0.04 },
    feet: { x: 0.22, z: 0.1, colour: '#f4f5fb' },
    brows: covered ? '#3a2620' : mix(colour, '#140a20', 0.35),
    hands: SKINS[skin],
    head: inner,
    neck: head,
    covered,
  };
}
