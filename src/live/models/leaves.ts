// The leaf storm, the special move of Scout. One mesh draws every leaf, one the
// whirling light and one a ring on the ground, so it costs a school computer
// very little.
// Where each leaf is depends only on the time in the move, so it is the same on
// every screen and nothing has to be kept between pictures.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, RingGeometry, Shape, ShapeGeometry, Vector3 } from 'three';
import { dice } from '../glow3d';
import { shape } from '../kit3d';

/** Seconds into `Victory`, the same as in scripts/avatars/collection/scout_moves.py. */
export const STORM = { from: 0.35, gone: 1.55, back: 2.15, down: 2.4, end: 4.3 };
const COLOURS = ['#6f9a3c', '#8fbf45', '#4f7a34', '#dcff50', '#b98a4a', '#7a5a34', '#c8e85a'];

const step = (x: number, a: number, b: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

const leaf = () => {
  const s = new Shape();
  s.moveTo(0, -0.5);
  s.quadraticCurveTo(0.36, -0.12, 0, 0.5);
  s.quadraticCurveTo(-0.36, -0.12, 0, -0.5);
  return new ShapeGeometry(s, 4);
};

/** Three ribbons of light that climb round him, bright in the middle. */
const ribbons = () => {
  const steps = 40;
  const at: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  for (let b = 0; b < 3; b++)
    for (let j = 0; j <= steps; j++) {
      const k = j / steps;
      const a = (b / 3) * Math.PI * 2 + k * Math.PI * 2.2;
      const wide = 0.15 * Math.sin(k * Math.PI);
      for (const s of [-1, 1]) {
        at.push(Math.cos(a), k * 2.6 + s * wide, Math.sin(a));
        const c = Math.sin(k * Math.PI) * (s < 0 ? 0.15 : 1);
        colour.push(c, c, c);
      }
      const o = (b * (steps + 1) + j) * 2;
      if (j < steps) index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(colour), 3));
  g.setIndex(index);
  return g;
};

/** Returns whether he can be seen at this moment. */
export function leafStorm(into: Group, small: boolean) {
  const many = small ? 30 : 110;
  const group = new Group();
  group.visible = false;
  into.add(group);
  const leaves = new InstancedMesh(shape('leaf', leaf), new MeshBasicMaterial({ side: DoubleSide }), many);
  leaves.frustumCulled = false;
  for (let i = 0; i < many; i++) leaves.setColorAt(i, new Color(COLOURS[i % COLOURS.length]));
  const light = new MeshBasicMaterial({ color: '#c8ff3c', transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
  const ring = new Mesh(shape('leaf-ring', () => new RingGeometry(0.82, 1, 48)), light);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  const whirl = new MeshBasicMaterial({ color: '#c8ff3c', vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
  const wind = new Mesh(shape('leaf-wind', ribbons), whirl);
  group.add(leaves, ring, wind);
  const at = new Vector3();
  const turn = new Quaternion();
  const axis = new Vector3();
  const size = new Vector3();
  const m = new Matrix4();

  return (t: number | null): boolean => {
    group.visible = t !== null && t > STORM.from && t < STORM.end;
    if (t === null || !group.visible) return true;
    const { from, gone, back, down, end } = STORM;
    const close = step(t, from, gone); // gathers round him
    const burst = t > down ? 1 - Math.exp(-(t - down) * 3.2) : 0; // thrown out as he lands
    for (let i = 0; i < many; i++) {
      const [a, b, c] = [dice(i + 1), dice(i + 40), dice(i + 90)];
      const born = from + a * 0.7;
      const grown = step(t, born, born + 0.25) * (1 - step(t, end - 0.9 + a * 0.5, end - 0.35 + a * 0.35));
      // Round and round, quicker as it closes, and upwards.
      const spin = i * 2.4 + 2.2 * t + 5.5 * Math.max(0, t - from) * (0.7 + 0.5 * close) * (1 - 0.35 * b);
      const thin = Math.sin(step(t, gone - 0.1, back + 0.1) * Math.PI) * 0.35;
      const rise = Math.min(1, Math.max(0, (t - born) / 1.1));
      const r = (1.25 - 0.45 * close + 0.3 * b) * (1 - thin) + burst * (0.3 + 0.7 * c);
      const high = 0.1 + rise * (0.15 + b * 2.45);
      const y = t > down ? Math.max(0.05, high - (t - down) * (0.8 + c) + burst * 0.5 * (1 - a)) : high;
      const round = t > down ? i * 2.4 + 2.2 * down + 5.5 * (down - from) * 1.2 * (1 - 0.35 * b) + burst * 0.9 : spin;
      at.set(Math.cos(round) * r, y, Math.sin(round) * r * 0.8);
      axis.set(a - 0.5, b - 0.5, c - 0.5).normalize();
      turn.setFromAxisAngle(axis, t * (4 + 5 * c) * (y > 0.06 ? 1 : 0.1) + i);
      size.setScalar(Math.max(0.0001, grown * (0.2 + 0.14 * c)));
      leaves.setMatrixAt(i, m.compose(at, turn, size));
    }
    leaves.instanceMatrix.needsUpdate = true;
    // The light is strongest while nobody can be seen.
    whirl.opacity = 0.9 * step(t, from + 0.45, gone - 0.1) * (1 - step(t, back - 0.1, down + 0.15));
    wind.visible = whirl.opacity > 0.01;
    wind.rotation.y = -9 * t;
    const wide = 1.15 - 0.45 * step(t, from, gone);
    wind.scale.set(wide, 1, wide);
    // Light on the ground: once as he goes, once as he lands.
    const [since, long] = t > down ? [t - down, 0.7] : [t - gone, 0.5];
    const k = since / long;
    ring.visible = k > 0 && k < 1;
    ring.scale.setScalar(0.4 + 1.15 * (1 - (1 - k) ** 2));
    light.opacity = 0.85 * (1 - k);
    return t < gone || t > back;
  };
}
