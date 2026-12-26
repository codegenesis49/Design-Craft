// The fire round a character on a streak: orange, then blue, then cosmic.
import { Group, Vector3 } from 'three';
import { Dots, dice } from './glow3d';

const HEAT = [
  { core: '#fff0b0', mid: '#ff9a1f', out: '#ff3d08', spark: '#ffd76a' },
  { core: '#e6fbff', mid: '#2fb4ff', out: '#1f4dff', spark: '#a6ecff' },
  { core: '#ffe9fb', mid: '#ff4fc4', out: '#7a2bff', spark: '#ffe48a' },
];

/** Adds fire to a character. The returned function draws it at time `t`. */
export function flames(into: Group) {
  let built = 0;
  let group: Group | null = null;
  let parts: Dots[] = [];
  let leap = 1;
  let lit = 1;

  function build(level: number) {
    if (group) {
      into.remove(group);
      parts.forEach((p) => p.free());
    }
    group = null;
    parts = [];
    built = level;
    if (!level) return;
    const c = HEAT[level - 1];
    group = new Group();
    const at = new Vector3();
    parts = [
      new Dots(group, 'glow', c.mid, 130 + level * 25, (i, t) => {
        const k = (t * (0.9 + dice(i + 2) * 0.7) + dice(i)) % 1;
        const a = dice(i + 7) * Math.PI * 2;
        // Low in front, so the character is not hidden; tall behind.
        const front = Math.max(0, Math.sin(a));
        const tall = (1.9 + level * 0.35) * (0.55 + dice(i + 9) * 0.75) * (1 - front * 0.75) * leap;
        const r = (0.45 + dice(i + 5) * 0.5) * (1 - k * 0.35);
        const sway = Math.sin(t * 7 + i) * 0.09 * k;
        at.set(Math.cos(a) * r + sway, 0.06 + k * tall, Math.sin(a) * r * 0.72);
        return { at, size: (1 - k * 0.75) * (0.34 + dice(i + 4) * 0.2), light: (1 - k) * Math.min(1, k * 7) * (0.34 - front * 0.2) * lit, tint: k < 0.1 ? c.core : k < 0.5 ? undefined : c.out };
      }),
      new Dots(group, 'twinkle', c.spark, 8 + level * 6, (i, t) => {
        const k = (t * (0.35 + dice(i) * 0.3) + dice(i + 1)) % 1;
        const a = i * 2.4 + t * (level === 3 ? 1.4 : 0.4);
        const r = 1.02 - k * 0.2;
        at.set(Math.cos(a) * r, 0.2 + k * 2.6 * Math.min(1.3, leap), Math.sin(a) * r * 0.7);
        return { at, size: Math.sin(k * Math.PI) * (0.14 + level * 0.05), light: lit };
      }),
    ];
    into.add(group);
  }

  return (t: number, level: number, still: boolean, burst: boolean, height = 0) => {
    if (level !== built) build(level);
    if (!group) return;
    group.position.y = height;
    // The fire leaps up with the jump for a right answer, then settles.
    leap = burst && !still ? 1 + Math.sin(Math.min(1, Math.max(0, (t - 0.25) / 1.1)) * Math.PI) * 0.9 : 1;
    lit = burst && !still ? Math.min(1, t / 0.3) : 1;
    parts.forEach((p) => p.draw(still ? 5.4 : t + 9));
  };
}
