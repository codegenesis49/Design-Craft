// Full-screen 3D celebrations: a rocket, a dragon, a galaxy and a treasure
// chest, each starring the pupil's own character. Everything is worked out
// from the time alone, so a slow computer drops frames but never falls behind.
import {
  AmbientLight,
  CatmullRomCurve3,
  CylinderGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Object3D,
  OctahedronGeometry,
  PerspectiveCamera,
  Scene,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from 'three';
import { buildCharacter, type Rig } from './characters3d';
import { flames } from './flames3d';
import { Kit, flat, ink, mix, paint, shape, white } from './kit3d';
import { LENGTH, type GiftKind } from './gifts';
import type { Look } from './look';

const { sin, cos, PI, min, max } = Math;
const clamp = (v: number) => min(1, max(0, v));
const ease = (k: number) => k * k * (3 - 2 * k);
/** Runs a little past the end and settles back. */
const back = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
/** The same "random" numbers every time. */
const dice = (n: number) => {
  const v = sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

const gold = () => paint('#ffc62e', 0.24, 0.28);
const star = () =>
  shape('gift star', () => {
    const s = new Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * PI * 2 + PI / 2;
      const r = i % 2 ? 0.45 : 1;
      if (i) s.lineTo(cos(a) * r, sin(a) * r);
      else s.moveTo(cos(a) * r, sin(a) * r);
    }
    return new ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 2 });
  });
const coin = () => shape('gift coin', () => new CylinderGeometry(1, 1, 0.24, 22).rotateX(PI / 2));
const gem = () => shape('gift gem', () => new OctahedronGeometry(1));
const puff = () => shape('gift puff', () => new SphereGeometry(1, 14, 10));

type Bit = { at: Vector3; size: number; spin?: number; facing?: boolean };
/** Many copies of one shape, placed by `where`. Null hides a copy. */
class Swarm {
  mesh: InstancedMesh;
  private hold = new Object3D();
  constructor(
    into: Object3D,
    shape: BufferGeometry,
    paint: Material,
    private count: number,
    private where: (i: number, t: number) => Bit | null,
  ) {
    this.mesh = new InstancedMesh(shape, paint, count);
    this.mesh.frustumCulled = false;
    into.add(this.mesh);
  }
  draw(t: number) {
    for (let i = 0; i < this.count; i++) {
      const b = this.where(i, t);
      this.hold.position.copy(b ? b.at : this.hold.position.set(0, 0, -50));
      this.hold.scale.setScalar(b ? max(0.0001, b.size) : 0.0001);
      const s = b?.spin ?? 0;
      // Stars wobble rather than tumble, so they never show only an edge.
      if (b?.facing) this.hold.rotation.set(sin(s) * 0.5, sin(s * 0.8) * 0.7, s * 0.5);
      else this.hold.rotation.set(s * 0.7, s, s * 0.4);
      this.hold.updateMatrix();
      this.mesh.setMatrixAt(i, this.hold.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Something thrown from `from` that falls back under its own weight. */
function thrown(t: number, from: Vector3, v: Vector3, weight: number) {
  return new Vector3(from.x + v.x * t, from.y + v.y * t - weight * t * t, from.z + v.z * t);
}

type Show = { draw: (t: number) => void };
type Stage = { scene: Group; rig: Rig; wide: number };

// ------------------------------------------------------------- 3: the rocket
function rocket({ scene, rig, wide }: Stage): Show {
  const ship = new Group();
  scene.add(ship);
  const k = new Kit(ship);
  // Built pointing up, then laid on its side to fly along +x.
  const hull = new Group();
  hull.rotation.z = -PI / 2;
  ship.add(hull);
  const h = new Kit(hull);
  const line = Array.from({ length: 24 }, (_, i) => {
    const y = i / 23;
    return new Vector2(y > 0.98 ? 0 : 0.78 * sin(PI * (0.2 + 0.8 * y)) ** 0.75, y * 4 - 1.8);
  });
  const skin = shape('gift hull', () => new LatheGeometry(line, 30));
  h.put(skin, paint('#f7f7ff', 0.25, 0.12), [0, 0, 0]);
  h.cone(paint('#f0424f', 0.25), [0, 1.86, 0], 0.5, 0.95);
  h.tube(paint('#f0424f', 0.25), [0, -1.4, 0], 0.7, 0.62, 0.36);
  h.tube(paint('#3d3a66', 0.3, 0), [0, -1.85, 0], 0.4, 0.58, 0.4);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2 + PI / 2;
    const fin = new Group();
    fin.rotation.y = -a;
    hull.add(fin);
    const f = new Kit(fin);
    f.ball(paint('#f0424f', 0.25), [0.86, -1.45, 0], [0.46, 0.72, 0.1], [0, 0, 0.5]);
  }
  k.ring(gold(), [0.3, 0.02, 0.7], 0.32, 0.075);
  k.ball(paint('#5fd0ff', 0.08, 0.4), [0.3, 0.02, 0.62], [0.32, 0.32, 0.14]);
  const jet = new Group();
  jet.position.x = -2;
  jet.rotation.z = PI / 2;
  ship.add(jet);
  const j = new Kit(jet);
  const tongue = shape('gift jet', () => {
    const l = Array.from({ length: 14 }, (_, i) => new Vector2(sin(PI * (i / 13) ** 0.5) * 0.5, i / 13));
    return new LatheGeometry(l, 16);
  });
  const fires = [
    j.put(tongue, flat('#ff6a1a', 0.9), [0, 0, 0], [1.2, 2.6, 1.2]),
    j.put(tongue, flat('#ffb52e', 0.95), [0, 0.02, 0], [0.8, 1.9, 0.8]),
    j.put(tongue, flat('#fff4b8'), [0, 0.04, 0], [0.42, 1.1, 0.42]),
  ];
  rig.root.position.set(-0.35, 0.45, 0);
  rig.root.scale.setScalar(0.98);
  rig.root.rotation.y = 0.55;
  ship.add(rig.root);
  const x = wide / 2;
  const path = new CatmullRomCurve3([
    new Vector3(-x - 4, -6, -3),
    new Vector3(-x * 0.5, -2.4, -1),
    new Vector3(-0.2, -0.5, 2.4),
    new Vector3(0.5, 0.1, 3),
    new Vector3(x * 0.55, 2, 0.5),
    new Vector3(x + 4, 7.5, -4),
  ]);
  // In fast, a slow pass close to the class, then away.
  const along = (t: number) => {
    const n = clamp(t / 3.5);
    return n < 0.3 ? 0.5 * (1 - (1 - n / 0.3) ** 2) : n < 0.72 ? 0.5 + ((n - 0.3) / 0.42) * 0.12 : 0.62 + 0.38 * ((n - 0.72) / 0.28) ** 2;
  };
  const tail = (t: number) => {
    const u = along(t);
    const way = path.getTangent(u);
    return path.getPoint(u).addScaledVector(way, -2.6);
  };
  const smoke = new Swarm(scene, puff(), paint('#f1ecff', 0.9, 0.22), 80, (i, t) => {
    const born = (i / 80) * 3.4;
    const age = t - born;
    if (age < 0 || age > 1.1) return null;
    const at = tail(born);
    at.x += (dice(i) - 0.5) * 0.7 - age * 1.4;
    at.y += (dice(i + 99) - 0.5) * 0.7 - age * 0.9;
    return { at, size: (0.25 + age * 0.75) * (1 - ease(age / 1.1)) };
  });
  const stars = new Swarm(scene, star(), paint('#ffd43b', 0.25, 0.5), 70, (i, t) => {
    const born = 0.5 + (i / 70) * 2.7;
    const age = t - born;
    if (age < 0 || age > 1.6) return null;
    const v = new Vector3((dice(i) - 0.7) * 7, (dice(i + 40) - 0.2) * 7, (dice(i + 80) - 0.3) * 4);
    return { at: thrown(age, tail(born), v, 2.4), size: 0.17 * (1 - age / 1.6) * (0.6 + dice(i + 7)), spin: age * 6 + i, facing: true };
  });
  return {
    draw(t) {
      const u = along(t);
      const way = path.getTangent(u);
      ship.position.copy(path.getPoint(u));
      ship.position.y += sin(t * 7) * 0.09 - 0.9 * clamp(1.6 - Math.abs(t - 1.7));
      ship.rotation.set(0.1 + sin(t * 3) * 0.12, -0.3, Math.atan2(way.y, max(0.2, way.x)) * 0.62);
      fires.forEach((f, i) => (f.scale.y = [2.6, 1.9, 1.1][i] * (1 + sin(t * 40 + i) * 0.16)));
      rig.pose(t, { mood: 'dance', enter: false, still: true });
      rig.limbs.arms[1].arm.rotation.z = 2.4 + sin(t * 14) * 0.4;
      rig.limbs.arms[0].arm.rotation.z = -0.9;
      smoke.draw(t);
      stars.draw(t);
    },
  };
}

// ------------------------------------------------------------- 5: the dragon
function dragon({ scene, rig, wide }: Stage): Show {
  const blue = '#2f7bff';
  const skin = paint(blue, 0.3, 0.16);
  const deep = paint(mix(blue, '#1b1250', 0.45), 0.35);
  const tummy = paint('#c9f3ff', 0.4, 0.16);
  const n = 30;
  const reach = max(wide * 0.36, 2.2);
  // Winds in from the left, once round the stage, and off to the right.
  const way = (t: number) => {
    const inn = max(0, 1 - t / 1.2) ** 1.5;
    const out = ease(clamp((t - 3.3) / 1.1)) ** 1.3;
    const a = -2.5 + t * 2.15;
    return new Vector3(
      cos(a) * reach - inn * (wide / 2 + 6) + out * (wide + 9),
      sin(a) * 1.75 - 0.5 + sin(t * 3.4) * 0.25 + out * 3,
      sin(a * 1.0 + 1.1) * 2.4 + 0.4,
    );
  };
  // Measured once, so the body keeps its length however fast the head goes.
  const STEP = 0.02;
  const FROM = -2.5;
  const marks: { at: Vector3; far: number }[] = [];
  for (let i = 0; FROM + i * STEP < LENGTH.dragon + 0.5; i++) {
    const at = way(FROM + i * STEP);
    marks.push({ at, far: i ? marks[i - 1].far + at.distanceTo(marks[i - 1].at) : 0 });
  }
  /** Where the head was `gap` ago, measured along its path. */
  const spot = (t: number, gap = 0) => {
    const n = min(marks.length - 2, max(0, (t - FROM) / STEP));
    let i = Math.floor(n);
    const far = marks[i].far + (marks[i + 1].far - marks[i].far) * (n - i) - gap;
    while (i > 0 && marks[i].far > far) i--;
    while (i < marks.length - 2 && marks[i + 1].far < far) i++;
    const [a, b] = [marks[i], marks[i + 1]];
    return a.at.clone().lerp(b.at, clamp((far - a.far) / max(1e-6, b.far - a.far)));
  };
  const links = Array.from({ length: n }, (_, i) => {
    const g = new Group();
    scene.add(g);
    const k = new Kit(g);
    const r = i < 3 ? 0.5 + i * 0.07 : 0.68 * (1 - ((i - 3) / (n - 3)) ** 1.5) + 0.1;
    k.ball(i % 2 ? skin : deep, [0, 0, 0], [r, r, r * 1.05]);
    k.ball(tummy, [0, -r * 0.3, 0], [r * 0.8, r * 0.78, r * 0.95]);
    k.cone(gold(), [0, r * 1.12, 0], r * 0.3, r * 0.75, undefined, 8);
    if (i === n - 1) k.cone(gold(), [0, 0, -0.5], 0.36, 0.8, [-PI / 2, 0, 0], 4);
    return { g, r };
  });
  // Head, looking along +z.
  const head = new Group();
  scene.add(head);
  const k = new Kit(head);
  k.ball(skin, [0, 0.1, 0], [0.88, 0.78, 0.86]);
  k.ball(skin, [0, -0.12, 0.72], [0.6, 0.42, 0.62]);
  k.ball(tummy, [0, -0.32, 0.62], [0.52, 0.28, 0.6]);
  for (const s of [-1, 1]) {
    k.ball(ink(), [s * 0.22, 0.12, 1.24], [0.08, 0.06, 0.06]);
    k.ball(white(), [s * 0.42, 0.52, 0.5], [0.26, 0.3, 0.22]);
    k.ball(ink(), [s * 0.44, 0.52, 0.66], [0.15, 0.19, 0.1]);
    k.ball(flat('#ffffff'), [s * 0.4, 0.61, 0.75], [0.05, 0.06, 0.03]);
    k.cone(gold(), [s * 0.44, 1.02, -0.3], 0.15, 0.85, [-0.6, 0, s * -0.22]);
    k.ball(deep, [s * 0.86, 0.24, -0.28], [0.34, 0.2, 0.08], [0, s * 0.5, s * 0.5]);
    k.ball(paint('#ff9ac8'), [s * 0.62, 0.02, 0.58], [0.13, 0.08, 0.08]);
    k.pill(gold(), [s * 0.78, -0.12, 1.0], 0.04, 0.9, [0, s * -0.5, s * 1.3]);
  }
  const wings = [-1, 1].map((s) => {
    const g = new Group();
    scene.add(g);
    const w = new Kit(g);
    for (let i = 0; i < 4; i++) w.ball(i % 2 ? paint('#7fd8ff', 0.35, 0.25) : deep, [s * (0.75 + i * 0.42), 0.1, -i * 0.26], [0.62 - i * 0.05, 0.09, 1.02 - i * 0.17], [0, s * 0.35, 0]);
    return { g, s };
  });
  scene.add(rig.root);
  rig.root.scale.setScalar(0.92);
  const eye = new Vector3();
  const aim = (g: Object3D, from: Vector3, to: Vector3) => {
    g.position.copy(from);
    g.lookAt(eye.copy(to));
  };
  const GAP = 0.6;
  const fire = new Swarm(scene, gem(), paint('#8fe9ff', 0.2, 0.8), 90, (i, t) => {
    const born = 0.4 + (i / 90) * 3.2;
    const age = t - born;
    if (age < 0 || age > 1.3) return null;
    const v = new Vector3((dice(i) - 0.5) * 5, (dice(i + 31) - 0.35) * 5, (dice(i + 62) - 0.2) * 4);
    return { at: thrown(age, spot(born, 3 * GAP), v, 1.6), size: 0.15 * (1 - age / 1.3) * (0.5 + dice(i + 3)), spin: age * 5 + i };
  });
  return {
    draw(real) {
      const t = real + 0.3;
      const nose = spot(t);
      aim(head, nose, spot(t + 0.12));
      // Turned part of the way to the class, so the face is always seen.
      const facing = new Vector3(0, 0, 14).sub(nose).normalize().multiplyScalar(1.1).add(spot(t + 0.12).sub(nose).normalize()).add(nose);
      head.lookAt(facing);
      head.scale.setScalar(1.08);
      links.forEach(({ g }, i) => aim(g, spot(t, (i + 1.15) * GAP), spot(t, i * GAP + 0.1)));
      for (const { g, s } of wings) {
        aim(g, spot(t, 6 * GAP), spot(t, 5 * GAP));
        g.rotateZ(s * (0.35 + sin(t * 9) * 0.6));
      }
      const seat = spot(t, 4 * GAP);
      rig.root.position.set(seat.x, seat.y + 0.35, seat.z);
      rig.root.rotation.set(0, clamp((seat.x + 3) / 6) * -0.7 + 0.35, sin(t * 3) * 0.1);
      rig.pose(t, { mood: 'dance', enter: false, still: true });
      rig.limbs.arms[0].arm.rotation.z = -2.5 - sin(t * 12) * 0.35;
      rig.limbs.arms[1].arm.rotation.z = 2.5 + sin(t * 12) * 0.35;
      fire.draw(t);
    },
  };
}

// ------------------------------------------------------------ 10: the galaxy
function galaxy({ scene, rig, wide }: Stage): Show {
  const world = new Group();
  scene.add(world);
  const planet = new Group();
  world.add(planet);
  const k = new Kit(planet);
  k.ball(paint('#8a4bff', 0.5, 0.2), [0, 0, 0], [2.1, 2.1, 2.1]);
  for (let i = 0; i < 12; i++) {
    const a = dice(i) * PI * 2;
    const y = (dice(i + 20) - 0.5) * 1.6;
    const r = Math.sqrt(1 - (y / 2.1) ** 2) * 2.1;
    k.ball(paint(i % 2 ? '#b98aff' : '#ff7ad1', 0.5, 0.25), [cos(a) * r * 0.8, y * 0.82, sin(a) * r * 0.8], [0.6, 0.6, 0.6].map((v) => v * (0.75 + dice(i + 5) * 0.3)) as [number, number, number]);
  }
  const rings = new Group();
  rings.rotation.set(1.28, 0.16, 0);
  world.add(rings);
  const q = new Kit(rings);
  q.ring(paint('#ffd86b', 0.3, 0.4), [0, 0, 0], 3.1, 0.13);
  q.ring(paint('#ff8ad8', 0.3, 0.4), [0, 0, 0], 3.55, 0.07);
  q.ring(paint('#8fdcff', 0.3, 0.4), [0, 0, 0], 2.72, 0.06);
  const hero = new Group();
  world.add(hero);
  hero.add(rig.root);
  const crown = new Group();
  world.add(crown);
  const c = new Kit(crown);
  c.tube(gold(), [0, 0, 0], 0.92, 0.82, 0.46);
  c.ring(gold(), [0, -0.23, 0], 0.83, 0.08, undefined, [PI / 2, 0, 0]);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * PI * 2 + PI / 2;
    c.cone(gold(), [cos(a) * 0.86, 0.52, sin(a) * 0.86], 0.24, 0.66, undefined, 6);
    c.ball(white(), [cos(a) * 0.88, 0.9, sin(a) * 0.88], [0.1, 0.1, 0.1]);
    c.ball(paint(['#f0424f', '#3b8cff', '#45c45a'][i % 3], 0.15, 0.4), [cos(a) * 0.9, 0, sin(a) * 0.9], [0.13, 0.13, 0.13]);
  }
  const fire = flames(hero);
  const orbit = (paints: string, shape: BufferGeometry, seed: number, count: number) =>
    new Swarm(scene, shape, paint(paints, 0.25, 0.55), count, (i, t) => {
      // A whirlpool drawn in from outside the screen, then thrown out again.
      const k = clamp((t - dice(i + seed) * 0.8) / 1.6);
      const out = ease(clamp((t - 3.6) / 0.9));
      const r = (wide / 2 + 6) * (1 - ease(k)) + (3.3 + dice(i + seed + 9) * 2.4) + out * 9;
      const a = dice(i + seed + 1) * PI * 2 + t * (1.1 + dice(i + seed + 4) * 0.9) + (1 - k) * 2;
      return {
        at: new Vector3(cos(a) * r, sin(a) * r * 0.62 + (dice(i + seed + 2) - 0.5) * 1.6, sin(a) * -2.4 + 0.5),
        size: (0.1 + dice(i + seed + 3) * 0.17) * clamp(t * 3) * (1 - out),
        spin: t * 3 + i,
        facing: true,
      };
    });
  const swarms = [orbit('#ffd43b', star(), 0, 60), orbit('#8fe3ff', gem(), 300, 34), orbit('#ff8ad8', star(), 600, 34)];
  const fit = min(1, wide / 7.6);
  return {
    draw(t) {
      const rise = back(clamp((t - 0.25) / 0.9));
      const leave = ease(clamp((t - 4) / 0.6));
      world.position.set(0, -9 + rise * 7 + leave * 9, 0);
      world.scale.setScalar(fit * (1 - leave * 0.6));
      planet.rotation.y = t * 0.6;
      rings.rotation.z = t * 0.5;
      rings.scale.setScalar(0.4 + 0.6 * ease(clamp((t - 0.9) / 0.5)));
      hero.position.y = 1.92;
      hero.scale.setScalar(1.18);
      // Waits for the crown, then celebrates.
      if (t < 2.1) rig.pose(t, { mood: 'hope', enter: false, still: false });
      else rig.pose(t - 2.1, { mood: 'cheer', enter: false, still: false });
      const drop = clamp((t - 1.35) / 0.7);
      const hop = t > 2.1 ? rig.limbs.root.position.y * 1.18 : 0;
      const bump = drop === 1 ? Math.abs(sin((t - 2.05) * 9)) * 0.24 * clamp(1 - (t - 2.05) / 0.5) : 0;
      crown.position.set(0, 1.92 + 3.15 + (1 - drop * drop) * 6 + bump + hop, 0);
      crown.rotation.y = t * 1.6;
      crown.rotation.z = (1 - drop) * 0.6;
      crown.visible = t > 1.3;
      fire(t, t > 2.1 ? 3 : 0, false, false);
      swarms.forEach((s) => s.draw(t));
    },
  };
}

// ----------------------------------------------------- the winner: treasure
function treasure({ scene, wide }: Stage): Show {
  const chest = new Group();
  scene.add(chest);
  const wood = paint('#a4562a', 0.55, 0.1);
  const dark = paint('#6d3417', 0.6, 0.08);
  const k = new Kit(chest);
  k.box(wood, [0, 0.75, 0], [3.2, 1.5, 2], 0.14);
  for (const x of [-1.3, 0, 1.3]) k.box(gold(), [x, 0.75, 0], [0.3, 1.58, 2.1], 0.06);
  k.box(gold(), [0, 1.42, 0], [3.3, 0.2, 2.1], 0.06);
  k.box(dark, [0, 1.46, 0], [2.8, 0.16, 1.64], 0.04);
  k.ball(gold(), [0, 1.3, 0], [1.36, 0.5, 0.78]);
  for (let i = 0; i < 26; i++) k.put(coin(), gold(), [(dice(i) - 0.5) * 2.4, 1.58 + dice(i + 3) * 0.24, (dice(i + 6) - 0.5) * 1.4], [0.24, 0.24, 0.24], [dice(i) * 3, dice(i + 1) * 3, 0]);
  k.box(gold(), [0, 1.12, 1.06], [0.56, 0.66, 0.14], 0.06);
  k.ball(ink(), [0, 1.14, 1.14], [0.09, 0.13, 0.04]);
  const lid = new Group();
  lid.position.set(0, 1.5, -1);
  chest.add(lid);
  const l = new Kit(lid);
  const half = shape('gift arch', () => new CylinderGeometry(1, 1, 3.2, 26, 1, false, 0, PI).rotateZ(PI / 2));
  l.put(half, wood, [0, 0.04, 1], [1, 0.82, 1]);
  const band = shape('gift band', () => new CylinderGeometry(1.05, 1.05, 0.3, 26, 1, false, 0, PI).rotateZ(PI / 2));
  for (const x of [-1.3, 0, 1.3]) l.put(band, gold(), [x, 0.04, 1], [1, 0.84, 1]);
  l.box(dark, [0, 0.03, 1], [3.1, 0.06, 1.9], 0.02);

  const cup = new Group();
  scene.add(cup);
  const c = new Kit(cup);
  const bowl = shape('gift cup', () =>
    new LatheGeometry([[0, 0], [0.7, 0], [0.7, 0.16], [0.3, 0.3], [0.16, 0.55], [0.18, 0.8], [0.62, 1.1], [0.9, 1.7], [0.98, 2.3], [0.88, 2.3], [0.78, 1.7], [0.2, 1.2]].map(([x, y]) => new Vector2(x, y)), 34),
  );
  c.put(bowl, gold(), [0, 0, 0]);
  for (const s of [-1, 1]) c.ring(gold(), [s * 0.98, 1.72, 0], 0.4, 0.09);
  c.put(star(), white(), [0, 1.74, 0.84], [0.3, 0.3, 0.3], [-0.15, 0, 0]);
  const glow = new Group();
  glow.position.z = -2.4;
  scene.add(glow);
  const ray = shape('gift ray', () => new ShapeGeometry(new Shape([new Vector2(0, 0), new Vector2(-0.17, 1), new Vector2(0.17, 1)])));
  for (let i = 0; i < 12; i++) new Kit(glow).put(ray, flat('#ffd75a', 0.3), [0, 0, 0], [1, i % 2 ? 1 : 0.8, 1], [0, 0, (i / 12) * PI * 2]);

  const mouth = new Vector3(0, -1.9, 0.6);
  const fountain = (shape: BufferGeometry, colour: string, seed: number, count: number, size: number) =>
    new Swarm(scene, shape, paint(colour, 0.2, 0.35), count, (i, t) => {
      const born = 0.95 + dice(i + seed) * 2.6;
      const age = t - born;
      if (age < 0 || age > 2.2) return null;
      const v = new Vector3((dice(i + seed + 1) - 0.5) * wide * 0.95, 8.4 + dice(i + seed + 2) * 5, (dice(i + seed + 3) - 0.25) * 6);
      return { at: thrown(age, mouth, v, 5.6), size: size * (0.7 + dice(i + seed + 5) * 0.6), spin: age * 7 + i };
    });
  const swarms = [fountain(coin(), '#ffc62e', 0, 150, 0.3), fountain(gem(), '#ff5c9e', 400, 26, 0.26), fountain(gem(), '#46d6ff', 500, 26, 0.26), fountain(gem(), '#6fe08a', 600, 22, 0.26)];
  const fit = min(1, wide / 6.4);
  return {
    draw(t) {
      const fall = clamp(t / 0.42);
      const land = clamp((t - 0.42) / 0.35);
      const leave = ease(clamp((t - 4.1) / 0.5));
      const squash = t > 0.42 ? sin(land * PI) * 0.22 : -0.1;
      chest.position.set(0, -3.7 + (1 - fall * fall) * 11 - leave * 7, 0);
      chest.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5).multiplyScalar(fit);
      chest.rotation.set(0.12, -0.32 + sin(t * 1.4) * 0.05, t > 0.75 && t < 0.98 ? sin(t * 70) * 0.03 : 0);
      lid.rotation.x = -1.95 * back(clamp((t - 0.95) / 0.35));
      const rise = back(clamp((t - 1.25) / 0.8));
      cup.position.set(0, -2.4 + rise * 2.3 - leave * 9, 0.4);
      cup.scale.setScalar(max(0.001, clamp((t - 1.2) / 0.4)) * 1.12 * fit);
      cup.rotation.y = t * 2.2;
      glow.scale.setScalar(max(0.001, ease(clamp((t - 1) / 0.7)) * 6 * (1 + sin(t * 4) * 0.05) * (1 - leave)));
      glow.position.y = cup.position.y + 1.3;
      glow.rotation.z = t * 0.35;
      swarms.forEach((s) => s.draw(t));
    },
  };
}

const SHOWS: Record<GiftKind, (s: Stage) => Show> = { rocket, dragon, galaxy, treasure };

let gl: { renderer: WebGLRenderer; lights: Object3D[] } | null = null;
function open() {
  if (gl) return gl;
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  const sun = new DirectionalLight('#fff6e6', 2.7);
  sun.position.set(-3, 6, 8);
  const rim = new DirectionalLight('#9db4ff', 1.9);
  rim.position.set(4, 3, -5);
  renderer.domElement.addEventListener('webglcontextlost', () => (gl = null));
  gl = { renderer, lights: [new AmbientLight('#ffffff', 1.6), sun, rim] };
  return gl;
}

/** Plays one celebration inside `box`. Throws where 3D is unavailable. */
export function playGift(box: HTMLElement, kind: GiftKind, look: Look, done: () => void) {
  const { renderer, lights } = open();
  const width = box.clientWidth || 1;
  const height = box.clientHeight || 1;
  renderer.setPixelRatio(min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(width, height);
  box.append(renderer.domElement);
  const camera = new PerspectiveCamera(36, width / height, 0.1, 80);
  camera.position.set(0, 0, 14);
  const wide = 2 * Math.tan((36 / 2) * (PI / 180)) * 14 * (width / height);
  const scene = new Scene();
  scene.add(...lights);
  const inner = new Group();
  // On a narrow phone everything is drawn smaller, over a wider stage.
  const zoom = min(1, max(0.62, wide / 9));
  inner.scale.setScalar(zoom);
  scene.add(inner);
  const show = SHOWS[kind]({ scene: inner, rig: buildCharacter(look), wide: wide / zoom });
  const start = performance.now();
  let id = 0;
  let over = false;
  function stop() {
    if (over) return;
    over = true;
    cancelAnimationFrame(id);
    inner.traverse((o) => o instanceof InstancedMesh && o.dispose());
    renderer.clear();
    if (renderer.domElement.parentElement === box) renderer.domElement.remove();
  }
  function frame(now: number) {
    const t = max(0, (now - start) / 1000);
    if (t >= LENGTH[kind]) {
      stop();
      done();
      return;
    }
    show.draw(t);
    renderer.render(scene, camera);
    id = requestAnimationFrame(frame);
  }
  id = requestAnimationFrame(frame);
  return stop;
}
