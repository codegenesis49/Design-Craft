// The fire round a character on a streak: orange, then blue, then cosmic.
import { Group, LatheGeometry, Vector2, type Mesh } from 'three';
import { Kit, flat, paint, shape } from './kit3d';

const HEAT = [
  { out: '#ff6a1a', mid: '#ffa826', core: '#fff0a0', spark: '#ffd43b' },
  { out: '#2f6bff', mid: '#45c8ff', core: '#eafcff', spark: '#9be8ff' },
  { out: '#8a35ff', mid: '#ff62c8', core: '#fff0fb', spark: '#ffe066' },
];
const tongue = () =>
  shape('tongue', () => {
    // A teardrop, fat near the bottom and drawn out to a point.
    const line = Array.from({ length: 15 }, (_, i) => {
      const k = i / 14;
      return new Vector2(Math.sin(Math.PI * k ** 0.62) * 0.5 * (1 - k * 0.25), k);
    });
    return new LatheGeometry(line, 14);
  });

/** Adds fire to a character. The returned function draws it at time `t`. */
export function flames(into: Group) {
  let built = 0;
  let group: Group | null = null;
  let tongues: { g: Group; a: number; tall: number }[] = [];
  let sparks: { mesh: Mesh; a: number; from: number; star: boolean }[] = [];

  function build(level: number) {
    if (group) into.remove(group);
    group = null;
    built = level;
    tongues = [];
    sparks = [];
    if (!level) return;
    const c = HEAT[level - 1];
    group = new Group();
    const n = 9 + level * 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.2;
      const g = new Group();
      const k = new Kit(g);
      k.put(tongue(), flat(c.out, 0.86), [0, 0, 0], [0.52, 1, 0.52]);
      k.put(tongue(), flat(c.mid, 0.9), [0, 0.01, 0.05], [0.34, 0.7, 0.34]);
      k.put(tongue(), flat(c.core, 0.95), [0, 0.02, 0.1], [0.17, 0.4, 0.17]);
      // Low in front, so the character is not hidden; tall behind.
      const back = 1 - Math.sin(a);
      g.position.set(Math.cos(a) * 0.98, 0, Math.sin(a) * 0.72);
      group.add(g);
      tongues.push({ g, a, tall: 0.34 + back * (0.42 + level * 0.12) });
    }
    const k = new Kit(group);
    for (let i = 0; i < 6 + level * 3; i++) {
      const star = level === 3 && i % 2 === 0;
      const mesh = star
        ? k.cone(paint(c.spark, 0.2, 0.8), [0, 0, 0], 0.09, 0.09, undefined, 4)
        : k.ball(flat(c.spark), [0, 0, 0], [0.045, 0.045, 0.045]);
      sparks.push({ mesh, a: i * 2.4, from: (i * 0.37) % 1, star });
    }
    into.add(group);
  }

  return (t: number, level: number, still: boolean, burst: boolean) => {
    if (level !== built) build(level);
    if (!group) return;
    const now = still ? 0.4 : t;
    // The fire leaps up with the jump for a right answer, then settles.
    const leap = burst && !still ? 1 + Math.sin(Math.min(1, Math.max(0, (t - 0.25) / 1.1)) * Math.PI) * 0.9 : 1;
    const lit = burst && !still ? Math.min(1, t / 0.3) : 1;
    tongues.forEach(({ g, a, tall }, i) => {
      const flick = 1 + Math.sin(now * 9 + i * 2.1) * 0.16 + Math.sin(now * 17 + i) * 0.08;
      g.scale.set(lit * (0.9 + leap * 0.1), Math.max(0.001, tall * flick * leap * lit), lit);
      g.rotation.z = Math.sin(now * 5 + a * 3) * 0.12;
    });
    for (const { mesh, a, from, star } of sparks) {
      const k = (now * (star ? 0.35 : 0.7) + from) % 1;
      const turn = a + now * (star ? 1.6 : 0.5);
      const r = 1.05 - k * (star ? 0 : 0.25);
      mesh.position.set(Math.cos(turn) * r, 0.2 + k * 2.5 * Math.min(1.3, leap), Math.sin(turn) * r * 0.7);
      mesh.rotation.set(now * 3, now * 4, 0);
      const s = Math.sin(k * Math.PI) * lit * (star ? 0.12 : 0.05);
      mesh.scale.setScalar(Math.max(0.001, s));
    }
  };
}
