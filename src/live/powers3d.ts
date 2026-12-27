// The energy an avatar carries: it burns in both hands, circles the body and
// flares up during their moves. Light only, so nothing has to be fetched.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { Dots, dice } from './glow3d';
import { POWERS } from './look';

type Kind = 'flame' | 'spark' | 'crystal' | 'orbit' | 'smoke';
type Style = { kind: Kind; /** Bolts between the hands and round the body. */ bolts?: number; square?: boolean };
/** In the order of `POWERS`. */
const STYLES: Style[] = [
  { kind: 'spark' },
  { kind: 'flame' },
  { kind: 'spark', bolts: 5 },
  { kind: 'crystal' },
  { kind: 'orbit' },
  { kind: 'smoke' },
  { kind: 'orbit' },
  { kind: 'flame' },
  { kind: 'spark', bolts: 4, square: true },
  { kind: 'smoke', bolts: 4 },
  { kind: 'orbit' },
];

export function energy(into: Group, index: number, small: boolean) {
  const power = { ...POWERS[index], ...STYLES[index] };
  const group = new Group();
  into.add(group);
  const hands = [new Vector3(), new Vector3()];
  const trail = Array.from({ length: 12 }, () => [new Vector3(), new Vector3()]);
  let strong = 0;
  const at = new Vector3();
  const { kind } = power;
  const many = small ? 9 : 22;
  const held = new Dots(group, 'glow', power.mid, many * 2 + 2, (i, t) => {
    const s = i % 2;
    const n = Math.floor(i / 2);
    if (!n) {
      at.copy(hands[s]);
      return { at, size: 0.3 + strong * 0.34 + Math.sin(t * 9 + s) * 0.03, light: 0.2 + strong * 0.3 };
    }
    const k = (t * (1.1 + dice(i) * 0.8) + dice(i + 3)) % 1;
    // Older sparks stay behind where the hand was.
    const from = trail[Math.min(trail.length - 1, Math.floor(k * trail.length * 0.8))][s];
    const a = dice(i + 7) * 6.3 + t * 2;
    const r = 0.05 + dice(i + 5) * 0.09 + k * (kind === 'smoke' ? 0.14 : 0.05);
    const rise = kind === 'flame' ? 0.5 : kind === 'smoke' ? 0.32 : kind === 'crystal' ? -0.22 : 0.12;
    at.set(from.x + Math.cos(a) * r, from.y + k * rise * (1 + strong), from.z + Math.sin(a) * r);
    return { at, size: (1 - k * 0.8) * (0.13 + strong * 0.12), light: (1 - k) * (0.22 + strong * 0.2), tint: k < 0.18 ? power.core : k < 0.55 ? undefined : power.out };
  });
  const round = new Dots(group, 'twinkle', power.core, small ? 6 : 16, (i, t) => {
    const k = (t * (0.16 + dice(i) * 0.14) + dice(i + 1)) % 1;
    const a = i * 2.4 + t * (kind === 'orbit' ? 1.8 : 0.5);
    const r = 0.95 - 0.25 * Math.sin(k * Math.PI);
    at.set(Math.cos(a) * r, 0.15 + (kind === 'crystal' ? 1 - k : k) * 2.9, Math.sin(a) * r * 0.8);
    return { at, size: Math.sin(k * Math.PI) * (0.13 + strong * 0.12), light: 0.8, tint: i % 3 ? power.mid : undefined };
  });
  // Bolts: thin ribbons that jump to a new shape many times a second.
  const JOINTS = 9;
  const bolts = power.bolts ? (small ? 2 : power.bolts) : 0;
  const glow = new BufferGeometry();
  const spots = new BufferAttribute(new Float32Array(bolts * JOINTS * 6), 3);
  let bolt: Mesh | null = null;
  if (bolts) {
    glow.setAttribute('position', spots);
    const index: number[] = [];
    for (let b = 0; b < bolts; b++)
      for (let j = 0; j < JOINTS - 1; j++) {
        const o = (b * JOINTS + j) * 2;
        index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
      }
    glow.setIndex(index);
    bolt = new Mesh(glow, new MeshBasicMaterial({ color: new Color(power.mid).lerp(new Color(power.core), 0.5), transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
    bolt.frustumCulled = false;
    group.add(bolt);
  }
  const a = new Vector3();
  const b = new Vector3();
  function strike(t: number) {
    const beat = Math.floor(t * 14);
    for (let n = 0; n < bolts; n++) {
      const r = (i: number) => dice(beat * 13 + n * 37 + i) - 0.5;
      const on = dice(beat + n * 5) < 0.55 + strong * 0.4;
      const s = n % 2;
      a.copy(hands[s]);
      if (n === 0 && strong > 0.5) b.copy(hands[1]);
      else b.copy(a).add(at.set(r(1) * 1.1, r(2) * 1.1, r(3) * 0.9));
      for (let j = 0; j < JOINTS; j++) {
        const k = j / (JOINTS - 1);
        const w = on ? 0.016 * (1 + strong) * Math.sin((k * 0.9 + 0.08) * Math.PI) : 0;
        at.copy(a).lerp(b, k);
        const jag = Math.sin(k * Math.PI) * 0.26;
        if (power.square) {
          at.x = Math.round(at.x * 9) / 9;
          at.y = Math.round((at.y + r(j + 9) * jag) * 9) / 9;
        } else at.add(new Vector3(r(j * 3 + 4), r(j * 3 + 5), r(j * 3 + 6)).multiplyScalar(jag));
        const o = (n * JOINTS + j) * 2;
        spots.setXYZ(o, at.x - w, at.y - w, at.z);
        spots.setXYZ(o + 1, at.x + w, at.y + w, at.z);
      }
    }
    spots.needsUpdate = true;
  }
  /** Draws the energy for hands at `left` and `right`; `force` is 0 to 1. */
  return (t: number, left: Vector3, right: Vector3, force: number, still: boolean) => {
    strong = still ? force * 0.6 : strong + (force - strong) * 0.15;
    const jumped = still || left.distanceTo(hands[0]) > 1.5;
    hands[0].copy(left);
    hands[1].copy(right);
    if (jumped) trail.forEach((p) => p.forEach((v, s) => v.copy(hands[s])));
    else {
      const oldest = trail.pop()!;
      oldest.forEach((v, s) => v.copy(hands[s]));
      trail.unshift(oldest);
    }
    const at_ = still ? 3.3 : t + 7;
    held.draw(at_);
    round.draw(at_);
    if (bolts) strike(at_);
  };
}
