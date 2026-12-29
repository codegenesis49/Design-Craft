// Full-screen 3D celebrations: a rocket, a dragon, a galaxy and a treasure
// chest, each starring the pupil's own character. Everything is worked out
// from the time alone, so a slow computer drops frames but never falls behind.
import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Mesh,
  Object3D,
  OctahedronGeometry,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
  type Texture,
} from 'three';
import { buildCharacter, type Mood, type Rig } from './characters3d';
import { flames } from './flames3d';
import { Dots, air, beams, chrome, dice, gold, jewel, keep, lacquer, planetSkin, planks, ringSkin, scales } from './glow3d';
import { Kit, flat, paint, shape } from './kit3d';
import { LENGTH, type GiftKind } from './gifts';
import type { Look } from './look';
import { ROOM, room, studio } from './troupe';

const { sin, cos, PI, min, max } = Math;
const clamp = (v: number) => min(1, max(0, v));
const ease = (k: number) => k * k * (3 - 2 * k);
/** Runs a little past the end and settles back. */
const back = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;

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
/** A coin with a raised rim. */
const coin = () =>
  shape('gift coin', () =>
    new LatheGeometry([[0, -0.07], [0.8, -0.07], [0.84, -0.12], [0.97, -0.12], [1, -0.08], [1, 0.08], [0.97, 0.12], [0.84, 0.12], [0.8, 0.07], [0, 0.07]].map(([x, y]) => new Vector2(x, y)), 26).rotateX(PI / 2),
  );
const gem = () => shape('gift gem', () => new OctahedronGeometry(1));
/** A tapering, bending spike: horns, whiskers, claws. */
function spike(key: string, points: [number, number, number][], r: number) {
  return shape('spike ' + key, () => {
    const line = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
    const g = new TubeGeometry(line, 18, r, 9);
    const p = g.attributes.position;
    const c = new Vector3();
    const v = new Vector3();
    for (let i = 0; i < p.count; i++) {
      const u = Math.floor(i / 10) / 18;
      line.getPointAt(u, c);
      v.fromBufferAttribute(p, i).sub(c).multiplyScalar(max(0.02, 1 - u ** 1.4)).add(c);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  });
}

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

type Show = {
  draw: (t: number) => void;
};
type Stage = { scene: Group; rig: Rig; wide: number };

/** Sits a character on something. People have knees; creatures perch. */
function ride(rig: Rig, t: number) {
  rig.pose(t, { mood: 'sit' as Mood, enter: false, still: false });
}
/** How far above the floor a character's seat is. */
const seatOf = (rig: Rig) => (rig.human ? 0.84 : 0.05);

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
  h.put(skin, lacquer('#f2f4fb'), [0, 0, 0]);
  h.cone(lacquer('#e01f33'), [0, 1.86, 0], 0.5, 0.95);
  h.tube(lacquer('#e01f33'), [0, -1.4, 0], 0.7, 0.62, 0.36);
  h.tube(chrome('#8d93a8'), [0, -1.85, 0], 0.4, 0.58, 0.4);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2 + PI / 2;
    const fin = new Group();
    fin.rotation.y = -a;
    hull.add(fin);
    const f = new Kit(fin);
    f.ball(lacquer('#e01f33'), [0.86, -1.45, 0], [0.46, 0.72, 0.1], [0, 0, 0.5]);
  }
  k.ring(chrome(), [0.3, 0.02, 0.7], 0.32, 0.075);
  k.ball(lacquer('#1797e6'), [0.3, 0.02, 0.62], [0.32, 0.32, 0.14]);
  // Panel lines, rivets and a stripe.
  for (const y of [-0.95, 0.75, 1.35]) h.ring(chrome('#aab0c2'), [0, y, 0], 0.78 * sin(PI * (0.2 + 0.8 * ((y + 1.8) / 4))) ** 0.75, 0.02, undefined, [PI / 2, 0, 0]);
  h.ring(lacquer('#ffb21a'), [0, -0.7, 0], 0.775, 0.05, undefined, [PI / 2, 0, 0]);
  for (let i = 0; i < 18; i++) h.ball(chrome('#aab0c2'), [cos((i / 18) * PI * 2) * 0.785, -0.86, sin((i / 18) * PI * 2) * 0.785], [0.025, 0.025, 0.025]);
  const big = 1.12;
  rig.root.position.set(-0.1, 0.8 - seatOf(rig) * big, 0.12);
  rig.root.scale.setScalar(big);
  rig.root.rotation.y = 0.25;
  ship.add(rig.root);
  ship.scale.setScalar(1.18);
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
  const smoke = new Dots(scene, 'smoke', '#e9e4ff', 130, (i, t) => {
    const born = (i / 130) * 3.4;
    const age = t - born;
    if (age < 0 || age > 1.5) return null;
    const at = tail(born);
    at.x += (dice(i) - 0.5) * 0.8 - age * 1.2;
    at.y += (dice(i + 99) - 0.5) * 0.8 - age * 0.7;
    return { at, size: 0.9 + age * 2, light: 0.22 * (1 - age / 1.5), tint: age < 0.16 ? '#ffb066' : undefined };
  });
  const blaze = new Dots(ship, 'glow', '#ff7a1c', 90, (i, t) => {
    const k = (t * 2.6 + dice(i)) % 1;
    const wide_ = (1 - k) * 0.34;
    return {
      at: new Vector3(-2 - k * (2.7 + dice(i + 3) * 0.8), (dice(i + 11) - 0.5) * wide_ * 2, (dice(i + 23) - 0.5) * wide_ * 2),
      size: (1 - k) * 1.35 + 0.15,
      light: (1 - k) * 0.2,
      tint: k < 0.12 ? '#fff3c4' : k < 0.4 ? '#ffa01e' : '#ff3d0a',
    };
  });
  const glints = new Dots(scene, 'twinkle', '#fff0b0', 70, (i, t) => {
    const born = 0.3 + (i / 70) * 2.9;
    const age = t - born;
    if (age < 0 || age > 1.4) return null;
    const v = new Vector3((dice(i + 5) - 0.7) * 6, (dice(i + 45) - 0.3) * 6, (dice(i + 85) - 0.3) * 4);
    return { at: thrown(age, tail(born), v, 1.6), size: (0.5 + dice(i) * 0.7) * (1 - age / 1.4), light: 0.6 + 0.4 * sin(t * 20 + i) };
  });
  const stars = new Swarm(scene, star(), gold(), 60, (i, t) => {
    const born = 0.5 + (i / 60) * 2.7;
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
      ride(rig, t);
      smoke.draw(t);
      stars.draw(t);
      blaze.draw(t);
      glints.draw(t);
    },
  };
}

// ------------------------------------------------------------- 5: the dragon
function dragon({ scene, rig, wide }: Stage): Show {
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
  // One long scaly body, laid along the path afresh for every frame.
  const RINGS = 110;
  const ROUND = 18;
  const LONG = 19;
  const girth = (u: number) => (u < 0.06 ? 0.5 + (u / 0.06) * 0.14 : 0.64 * (1 - ((u - 0.06) / 0.94) ** 1.7) + 0.035);
  const body = new BufferGeometry();
  const at = new Float32Array(RINGS * (ROUND + 1) * 3);
  const out = new Float32Array(at.length);
  const tone = new Float32Array(at.length);
  const uv = new Float32Array(RINGS * (ROUND + 1) * 2);
  const faces: number[] = [];
  for (let i = 0; i < RINGS; i++)
    for (let j = 0; j <= ROUND; j++) {
      const n = i * (ROUND + 1) + j;
      const under = clamp((-sin((j / ROUND) * PI * 2) - 0.45) * 5);
      const dark = 0.75 + 0.25 * sin((j / ROUND) * PI * 2) * -1;
      tone.set([dark + under * 7, dark + under * 1.5, dark], n * 3);
      uv.set([j / ROUND, i / (RINGS - 1)], n * 2);
      if (i < RINGS - 1 && j < ROUND) faces.push(n, n + 1, n + ROUND + 1, n + 1, n + ROUND + 2, n + ROUND + 1);
    }
  body.setAttribute('position', new BufferAttribute(at, 3));
  body.setAttribute('normal', new BufferAttribute(out, 3));
  body.setAttribute('color', new BufferAttribute(tone, 3));
  body.setAttribute('uv', new BufferAttribute(uv, 2));
  body.setIndex(faces);
  const hide = scales('#1463ff', 5, 46);
  const trunk = new Mesh(body, hide);
  trunk.frustumCulled = false;
  scene.add(trunk);
  const UP = new Vector3(0, 1, 0);
  const T = new Vector3();
  const N = new Vector3();
  const B = new Vector3();
  function lay(t: number) {
    const line = Array.from({ length: RINGS + 1 }, (_, i) => spot(t, 0.35 + (i / (RINGS - 1)) * LONG));
    for (let i = 0; i < RINGS; i++) {
      T.copy(i ? line[i - 1] : line[0]).sub(line[i + 1]).normalize();
      B.crossVectors(T, UP).normalize();
      N.crossVectors(B, T);
      const r = girth(i / (RINGS - 1));
      for (let j = 0; j <= ROUND; j++) {
        const a = (j / ROUND) * PI * 2;
        const n = (i * (ROUND + 1) + j) * 3;
        const x = B.x * cos(a) + N.x * sin(a), y = B.y * cos(a) + N.y * sin(a), z = B.z * cos(a) + N.z * sin(a);
        out[n] = x;
        out[n + 1] = y;
        out[n + 2] = z;
        at[n] = line[i].x + x * r;
        at[n + 1] = line[i].y + y * r;
        at[n + 2] = line[i].z + z * r;
      }
    }
    body.attributes.position.needsUpdate = body.attributes.normal.needsUpdate = true;
  }
  // A crest of golden spines down the back.
  const spine = spike('spine', [[0, 0, 0], [0, 0.5, -0.12], [0, 0.95, -0.5]], 0.2);
  const crest = Array.from({ length: 30 }, (_, i) => {
    const g = new Group();
    scene.add(g);
    const size = girth(((i + 1) * 0.6) / LONG);
    new Kit(g).put(spine, gold(), [0, size * 0.9, 0], [size * 0.55, size * 1.25, size * 1.25]);
    return g;
  });
  const legs = [5.4, 11].flatMap((far) => [-1, 1].map((s) => {
    const g = new Group();
    scene.add(g);
    const k = new Kit(g);
    const deep = lacquer('#0d3fb8');
    k.ball(deep, [s * 0.52, -0.2, 0], [0.26, 0.42, 0.3], [0.5, 0, s * 0.5]);
    k.pill(deep, [s * 0.74, -0.62, 0.16], 0.12, 0.4, [-0.7, 0, s * 0.2]);
    for (const c of [-1, 0, 1]) k.put(spike('claw', [[0, 0, 0], [0, 0.02, 0.2], [0, -0.14, 0.34]], 0.06), gold(), [s * 0.78 + c * 0.1, -0.84, 0.3], [1, 1, 1], [0, c * 0.35, 0]);
    return { g, far, s };
  }));

  // Head, looking along +z.
  const head = new Group();
  scene.add(head);
  const k = new Kit(head);
  const plain = (color: string) => lacquer(color);
  const face = plain('#1463ff');
  const deep = plain('#0a2f94');
  const pale = plain('#bfeaff');
  k.ball(face, [0, 0.08, -0.1], [0.66, 0.56, 0.8]);
  k.ball(face, [0, 0.0, 0.72], [0.42, 0.27, 0.78], [0.1, 0, 0]);
  k.ball(face, [0, 0.06, 1.32], [0.36, 0.22, 0.26]);
  const jaw = new Group();
  jaw.position.set(0, -0.2, 0.1);
  head.add(jaw);
  const j = new Kit(jaw);
  j.ball(pale, [0, -0.1, 0.6], [0.36, 0.15, 0.82]);
  j.ball(paint('#c2183f', 0.35, 0.2), [0, 0.0, 0.62], [0.2, 0.06, 0.6]);
  const tooth = shape('gift tooth', () => new SphereGeometry(1, 10, 8));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      k.put(tooth, paint('#fffdf2', 0.2, 0.2), [s * (0.27 + i * 0.015), -0.22, 1.32 - i * 0.18], [0.045, i === 0 ? 0.16 : 0.1, 0.045]);
      j.put(tooth, paint('#fffdf2', 0.2, 0.2), [s * (0.24 + i * 0.015), 0.06, 1.2 - i * 0.18], [0.04, 0.09, 0.04]);
    }
    k.ball(deep, [s * 0.16, 0.24, 1.42], [0.1, 0.07, 0.1]);
    k.ball(paint('#04102e', 0.4, 0), [s * 0.17, 0.25, 1.5], [0.05, 0.035, 0.04]);
    // Eyes that glow under a heavy brow.
    k.ball(paint('#ffb300', 0.1, 0.9), [s * 0.4, 0.3, 0.42], [0.15, 0.15, 0.17]);
    k.ball(paint('#1a0800', 0.1, 0), [s * 0.475, 0.31, 0.5], [0.05, 0.12, 0.09], [0, s * 0.6, 0]);
    k.ball(deep, [s * 0.42, 0.43, 0.38], [0.2, 0.09, 0.3], [0.25, s * 0.2, s * -0.35]);
    k.put(spike('horn', [[0, 0, 0], [0.12, 0.5, -0.45], [0.05, 0.75, -1.05], [0.25, 1.25, -1.45]], 0.15), gold(), [s * 0.32, 0.46, -0.3], [s, 1, 1]);
    k.put(spike('ear', [[0, 0, 0], [0.4, 0.12, -0.35], [0.62, 0.32, -0.85]], 0.17), deep, [s * 0.52, 0.12, -0.4], [s, 1, 1]);
    for (let i = 0; i < 5; i++) k.put(spike('mane' + i, [[0, 0, 0], [0.18, 0.1 - i * 0.12, -0.5], [0.4, 0.3 - i * 0.28, -1.15 - (i % 2) * 0.3]], 0.13), i % 2 ? plain('#29c7ff') : pale, [s * (0.36 + i * 0.05), 0.36 - i * 0.2, -0.5], [s, 1, 1]);
  }
  const whiskers = [-1, 1].map((s) => k.put(spike('whisker', [[0, 0, 0], [0.45, 0.1, 0.1], [0.9, -0.1, -0.35], [1.5, 0.15, -0.9]], 0.05), gold(), [s * 0.26, 0.02, 1.36], [s, 1, 1]));
  scene.add(rig.root);
  const big = 1.05;
  rig.root.scale.setScalar(big);
  const eye = new Vector3();
  const aim = (g: Object3D, from: Vector3, to: Vector3) => {
    g.position.copy(from);
    g.lookAt(eye.copy(to));
  };
  const SEAT = 2.5;
  const embers = new Dots(scene, 'glow', '#4fd2ff', 170, (i, t) => {
    const born = (i / 170) * 3.7;
    const age = t - born;
    if (age < 0 || age > 1.5) return null;
    const v = new Vector3((dice(i) - 0.5) * 3, (dice(i + 31) - 0.25) * 3.2, (dice(i + 62) - 0.2) * 3);
    return { at: thrown(age, spot(born, dice(i + 8) * 9), v, 0.4), size: (0.35 + dice(i + 3) * 0.8) * (1 - age / 1.5), light: 0.5, tint: i % 3 ? undefined : '#a98bff' };
  });
  const glints = new Dots(scene, 'twinkle', '#e8fbff', 26, (i, t) => {
    const k = (t * 0.9 + dice(i)) % 1;
    const at = spot(t, dice(i + 5) * 12);
    at.x += (dice(i + 6) - 0.5) * 2;
    at.y += (dice(i + 7) - 0.5) * 2;
    at.z += 0.9;
    return { at, size: sin(k * PI) * 0.6, light: sin(k * PI) * 0.8 };
  });
  // Blue fire, breathed at the class.
  const breath = new Dots(scene, 'glow', '#3aa8ff', 150, (i, t) => {
    const born = 1.35 + (i / 150) * 0.95;
    const age = t - born;
    if (age < 0 || age > 0.75) return null;
    head.updateMatrixWorld();
    const from = head.localToWorld(new Vector3(0, -0.12, 1.5));
    const to = head.localToWorld(new Vector3((dice(i) - 0.5) * 3, (dice(i + 9) - 0.5) * 2 - 0.4, 6.4));
    scene.worldToLocal(from);
    scene.worldToLocal(to);
    const k = age / 0.75;
    return { at: from.lerp(to, k), size: 0.4 + k * 2.4, light: (1 - k) * 0.24, tint: k < 0.15 ? '#ffffff' : k < 0.45 ? '#5fd8ff' : '#2a74ff' };
  });
  return {
    draw(real) {
      const t = real + 0.3;
      const nose = spot(t);
      aim(head, nose, spot(t + 0.12));
      // Turned part of the way to the class, so the face is always seen.
      const facing = new Vector3(0, 0, 14).sub(nose).normalize().multiplyScalar(1.1).add(spot(t + 0.12).sub(nose).normalize()).add(nose);
      head.lookAt(facing);
      head.scale.setScalar(1.12);
      jaw.rotation.x = 0.12 + ease(clamp((real - 1.2) / 0.2)) * ease(clamp((2.6 - real) / 0.3)) * 0.42 + sin(t * 5) * 0.03;
      whiskers.forEach((w, i) => w.rotation.set(sin(t * 5 + i) * 0.2, 0, sin(t * 4 + i * 2) * 0.16));
      lay(t);
      crest.forEach((g, i) => aim(g, spot(t, 0.9 + i * 0.6), spot(t, 0.7 + i * 0.6)));
      for (const { g, far, s } of legs) {
        aim(g, spot(t, far), spot(t, far - 0.3));
        g.rotateX(sin(t * 6 + s + far) * 0.35);
      }
      const seat = spot(t, SEAT);
      const lift = girth(SEAT / LONG) - seatOf(rig) * big;
      rig.root.position.set(seat.x, seat.y + lift, seat.z);
      rig.root.rotation.set(0, clamp((seat.x + 3) / 6) * -0.7 + 0.35, sin(t * 3) * 0.06);
      ride(rig, t);
      embers.draw(t);
      glints.draw(t);
      breath.draw(real);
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
  const globe = shape('gift globe', () => new SphereGeometry(1, 64, 44));
  k.put(globe, planetSkin(), [0, 0, 0], [2.1, 2.1, 2.1], [0, 0, 0.22]);
  new Kit(world).put(globe, air('#c79bff'), [0, 0, 0], [2.22, 2.22, 2.22]).renderOrder = 1;
  const rings = new Group();
  rings.rotation.set(1.28 - PI / 2, 0.0, 0.16);
  world.add(rings);
  const dust = new Kit(rings).put(shape('gift ring', () => new PlaneGeometry(2, 2).rotateX(-PI / 2)), ringSkin(), [0, 0, 0], [4.4, 1, 4.4]);
  const halo = beams(scene, '#b07bff', 14);
  halo.mesh.position.z = -4;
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
    c.ball(chrome('#fff6ea'), [cos(a) * 0.88, 0.9, sin(a) * 0.88], [0.1, 0.1, 0.1]);
    c.ball(jewel(['#ff2f4f', '#2f86ff', '#2fd06a'][i % 3]), [cos(a) * 0.9, 0, sin(a) * 0.9], [0.13, 0.13, 0.13]);
  }
  const fire = flames(hero);
  const orbit = (paint: Material, shape: BufferGeometry, seed: number, count: number) =>
    new Swarm(scene, shape, paint, count, (i, t) => {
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
  const swarms = [orbit(gold(), star(), 0, 54), orbit(jewel('#4fd0ff'), gem(), 300, 34), orbit(jewel('#ff5cc4'), gem(), 600, 26)];
  // Two arms of starlight, turning.
  const galaxy = new Dots(scene, 'glow', '#8f7bff', 420, (i, t) => {
    const far = dice(i) ** 0.6;
    const arrive = ease(clamp((t - far * 0.7) / 1.1));
    const away = ease(clamp((t - 3.9) / 0.7));
    const a = (i % 2) * PI + far * 5.4 + t * (1.5 - far * 0.7) + (dice(i + 3) - 0.5) * 0.7;
    const r = (1.4 + far * max(wide * 0.52, 4.6)) * (2 - arrive) + away * 6;
    return {
      at: new Vector3(cos(a) * r, sin(a) * r * 0.42 + (dice(i + 4) - 0.5) * 0.7 - 0.4, -2.6 + sin(a) * -2),
      size: 0.25 + dice(i + 5) * 0.75,
      light: arrive * (1 - away) * (0.24 + 0.16 * sin(t * 6 + i)),
      tint: ['#ff7ad9', '#7fd8ff', '#fff0c0', undefined][i % 4],
    };
  });
  const glints = new Dots(scene, 'twinkle', '#ffffff', 60, (i, t) => {
    const k = (t * 0.7 + dice(i)) % 1;
    return { at: new Vector3((dice(i + 1) - 0.5) * wide, (dice(i + 2) - 0.5) * 9, -1 + dice(i + 3) * 3), size: sin(k * PI) * (0.5 + dice(i + 4)), light: sin(k * PI) * 0.9 };
  });
  const fit = min(1, wide / 7.6);
  return {
    draw(t) {
      const rise = back(clamp((t - 0.25) / 0.9));
      const leave = ease(clamp((t - 4) / 0.6));
      world.position.set(0, -9 + rise * 7 + leave * 9, 0);
      world.scale.setScalar(fit * (1 - leave * 0.6));
      planet.rotation.y = t * 0.6;
      dust.rotation.y = t * 0.5;
      halo.draw(t, clamp(t * 2 - 1) * (1 - leave) * 0.8, 15 * fit);
      halo.mesh.position.y = world.position.y + 2.4 * fit;
      galaxy.draw(t);
      glints.draw(t);
      rings.scale.setScalar(0.4 + 0.6 * ease(clamp((t - 0.9) / 0.5)));
      hero.position.y = 2.04;
      hero.scale.setScalar(1.18);
      // Waits for the crown, then celebrates.
      if (t < 2.1) rig.pose(t, { mood: 'hope', enter: false, still: false });
      else rig.pose(t - 2.1, { mood: 'cheer', enter: false, still: false });
      const drop = clamp((t - 1.35) / 0.7);
      const bump = drop === 1 ? Math.abs(sin((t - 2.05) * 9)) * 0.24 * clamp(1 - (t - 2.05) / 0.5) : 0;
      // It lands on the head and stays there through the dancing.
      const head = rig.limbs.head;
      if (head) {
        world.updateMatrixWorld();
        world.worldToLocal(head.getWorldPosition(crown.position));
        crown.position.y += rig.crown ?? 0.44;
      } else crown.position.set(0, 2.04 + 3.1 + (t > 2.1 ? rig.limbs.root.position.y * 1.18 : 0), 0);
      crown.position.y += (1 - drop * drop) * 6 + bump;
      crown.rotation.y = t * 1.6;
      crown.rotation.z = (1 - drop) * 0.6;
      crown.visible = t > 1.3;
      crown.scale.setScalar(rig.human ? 0.36 : 1);
      fire(t, t > 2.1 ? 3 : 0, false, false);
      swarms.forEach((s) => s.draw(t));
    },
  };
}

// ----------------------------------------------------- the winner: treasure
function treasure({ scene, rig, wide }: Stage): Show {
  const chest = new Group();
  scene.add(chest);
  const wood = planks();
  const dark = paint('#3d1c0b', 0.7, 0.05);
  const k = new Kit(chest);
  k.box(wood, [0, 0.75, 0], [3.2, 1.5, 2], 0.14);
  for (const x of [-1.3, 0, 1.3]) k.box(gold(), [x, 0.75, 0], [0.3, 1.58, 2.1], 0.06);
  k.box(gold(), [0, 1.42, 0], [3.3, 0.2, 2.1], 0.06);
  k.box(dark, [0, 1.46, 0], [2.8, 0.16, 1.64], 0.04);
  k.ball(gold(), [0, 1.3, 0], [1.36, 0.5, 0.78]);
  for (let i = 0; i < 90; i++) k.put(coin(), gold(), [(dice(i) - 0.5) * 2.4, 1.56 + dice(i + 3) * 0.26, (dice(i + 6) - 0.5) * 1.4], [0.23, 0.23, 0.23], [1.2 + dice(i) * 0.9, dice(i + 1) * 3, dice(i + 2)]);
  k.box(gold(), [0, 1.12, 1.06], [0.56, 0.66, 0.14], 0.06);
  k.ball(paint('#120a06', 0.4, 0), [0, 1.14, 1.14], [0.09, 0.13, 0.04]);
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
  c.put(star(), jewel('#ff2f5e'), [0, 1.74, 0.84], [0.3, 0.3, 0.3], [-0.15, 0, 0]);
  // The winner rises out of the gold, under the cup.
  const hero = new Group();
  hero.add(rig.root);
  scene.add(hero);
  rig.limbs.shadow.visible = false;
  const glow = beams(scene, '#ffc23d', 16);
  glow.mesh.position.z = -3;
  const lamp = new Dots(scene, 'glow', '#ffb52e', 1, (_, t) => ({ at: new Vector3(0, -1.6, -1.2), size: 8, light: 0.5 * clamp((t - 0.95) / 0.3) * (1 - clamp((t - 4.1) / 0.4)) }));

  const mouth = new Vector3(0, -1.9, -0.2);
  const fountain = (shape: BufferGeometry, paint: Material, seed: number, count: number, size: number) =>
    new Swarm(scene, shape, paint, count, (i, t) => {
      const born = 0.95 + dice(i + seed) * 2.6;
      const age = t - born;
      if (age < 0 || age > 2.2) return null;
      const v = new Vector3((i % 2 ? 1 : -1) * (0.09 + dice(i + seed + 1) * 0.42) * wide, 8.4 + dice(i + seed + 2) * 5, (dice(i + seed + 3) - 0.35) * 6);
      return { at: thrown(age, mouth, v, 5.6), size: size * (0.7 + dice(i + seed + 5) * 0.6), spin: age * 7 + i };
    });
  const swarms = [fountain(coin(), gold(), 0, 170, 0.27), fountain(gem(), jewel('#ff2f7e'), 400, 24, 0.22), fountain(gem(), jewel('#25bfff'), 500, 24, 0.22), fountain(gem(), jewel('#2fd06a'), 600, 20, 0.22)];
  const glints = new Dots(scene, 'twinkle', '#fff3c0', 110, (i, t) => {
    const born = 0.95 + dice(i) * 3;
    const age = t - born;
    if (age < 0 || age > 1.6) return null;
    const v = new Vector3((i % 2 ? 1 : -1) * (0.06 + dice(i + 1) * 0.4) * wide, 5 + dice(i + 2) * 7, (dice(i + 3) - 0.2) * 5);
    return { at: thrown(age, mouth, v, 4), size: (0.5 + dice(i + 4)) * (1 - age / 1.6), light: 0.6 + 0.4 * sin(t * 24 + i) };
  });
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
      const tall = 1.12 * fit;
      hero.position.set(0, -3.7 + rise * 1.62 * fit - leave * 7, 0.35 * fit);
      hero.scale.setScalar(max(0.001, clamp((t - 1.2) / 0.35)) * tall);
      hero.visible = t > 1.2;
      // Star jumps: a somersault would vanish into the chest.
      rig.pose(max(0, t - 1.35), { mood: 'dance', enter: false, still: false });
      cup.position.set(0, hero.position.y + 3.35 * tall + sin(t * 3) * 0.06, -0.5);
      cup.scale.setScalar(max(0.001, clamp((t - 1.2) / 0.4)) * 0.8 * fit);
      cup.rotation.y = t * 2.2;
      glow.draw(t, clamp((t - 1) / 0.5) * (1 - leave), 17 * fit);
      glow.mesh.position.y = cup.position.y - 0.6;
      lamp.draw(t);
      glints.draw(t);
      swarms.forEach((s) => s.draw(t));
    },
  };
}

const SHOWS: Record<GiftKind, (s: Stage) => Show> = { rocket, dragon, galaxy, treasure };

let gl: { renderer: WebGLRenderer; room: Texture } | null = null;
function open() {
  if (gl) return gl;
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.domElement.addEventListener('webglcontextlost', () => (gl = null));
  gl = { renderer, room: room(renderer) };
  return gl;
}

/**
 * Plays one celebration inside `box`, as soon as its star has been fetched.
 * Throws where 3D is unavailable.
 */
export function playGift(box: HTMLElement, kind: GiftKind, look: Look, done: () => void, begun?: () => void) {
  const { renderer, room } = open();
  const width = box.clientWidth || 1;
  const height = box.clientHeight || 1;
  const camera = new PerspectiveCamera(36, width / height, 0.1, 80);
  camera.position.set(0, 0, 14);
  const wide = 2 * Math.tan((36 / 2) * (PI / 180)) * 14 * (width / height);
  const rig = buildCharacter(kind === 'treasure' ? { ...look, m: 4 } : look);
  const scene = new Scene();
  scene.environment = room;
  scene.environmentIntensity = ROOM;
  scene.add(...studio());
  // Creatures are painted for a brighter room.
  if (!rig.human) scene.add(new AmbientLight('#ffffff', 0.5));
  const spot = new DirectionalLight('#ffffff', 0.8);
  spot.position.set(3, 8, 6);
  scene.add(spot);
  const inner = new Group();
  // On a narrow phone everything is drawn smaller, over a wider stage.
  const zoom = min(1, max(0.62, wide / 9));
  inner.scale.setScalar(zoom);
  scene.add(inner);
  let id = 0;
  let over = false;
  let playing = false;
  function stop() {
    if (over) return;
    over = true;
    cancelAnimationFrame(id);
    inner.traverse((o) => {
      if (o instanceof InstancedMesh) o.dispose();
      else if (o instanceof Points) o.geometry.dispose();
    });
    if (!playing) return;
    renderer.clear();
    if (renderer.domElement.parentElement === box) renderer.domElement.remove();
  }
  function start() {
    if (over) return;
    playing = true;
    renderer.setPixelRatio(min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    box.append(renderer.domElement);
    const show = SHOWS[kind]({ scene: inner, rig, wide: wide / zoom });
    // Everything is sent to the graphics card first, so the start is smooth.
    show.draw(LENGTH[kind] / 2);
    renderer.render(scene, camera);
    renderer.clear();
    let from = 0;
    let last = 0;
    let t = 0;
    let slow = 0;
    let ratio = renderer.getPixelRatio();
    const frame = (now: number) => {
      from ||= last ||= now;
      const gap = max(0, (now - last) / 1000);
      last = now;
      // A slow computer plays every part, a little slower, and never skips to
      // the end. It draws fewer dots until it keeps up.
      t += min(gap, 0.1);
      slow = gap > 0.045 ? slow + 1 : max(0, slow - 1);
      if (slow > 4 && ratio > 0.6) {
        slow = 0;
        ratio *= 0.75;
        renderer.setPixelRatio(ratio);
      }
      if (t >= LENGTH[kind] || now - from > LENGTH[kind] * 2500) {
        stop();
        done();
        return;
      }
      show.draw(t);
      renderer.render(scene, camera);
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    begun?.();
  }
  if (rig.ready) rig.ready.then(start, () => !over && done());
  else start();
  return stop;
}
