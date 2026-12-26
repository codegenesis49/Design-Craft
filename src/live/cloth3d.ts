// Capes, scarves and long hair that swing with a hero. Each one hangs from a
// bone as a chain of points pulled by gravity and wind; the cloth is drawn
// around that chain.
import { BackSide, BufferAttribute, BufferGeometry, Color, FrontSide, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3, type Bone } from 'three';

export type Cloth = {
  kind: 'cape' | 'scarf' | 'tail';
  bone: string;
  /** Where it is fixed, in centimetres, with the hero standing. */
  at: [number, number, number];
  long: number;
  wide: number;
  colour: string;
  inner?: string;
  tip?: string;
  /** Takes the colour the pupil picked. */
  paint?: boolean;
};

const LINKS = 10;
const STEP = 1 / 60;
const GRAVITY = -900;

export function hang(
  info: Cloth,
  bone: Bone,
  /** The bone's place and turn while the hero stands. */
  rest: { at: Vector3; q: Quaternion },
  frame: Group,
  chosen: string | null,
) {
  const undo = rest.q.clone().invert();
  const spot = new Vector3(...info.at).sub(rest.at).applyQuaternion(undo);
  const tail = info.kind === 'tail';
  const cape = info.kind === 'cape';
  const across = tail ? 8 : cape ? 13 : 4;
  const n = across * LINKS;
  const position = new BufferAttribute(new Float32Array(n * 3), 3);
  const paint = new BufferAttribute(new Float32Array(n * 3), 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', paint);
  const index: number[] = [];
  const round = tail ? across : across - 1;
  for (let i = 0; i < LINKS - 1; i++)
    for (let j = 0; j < round; j++) {
      const a = i * across + j;
      const b = i * across + ((j + 1) % across);
      index.push(a, a + across, b, b, a + across, b + across);
    }
  geometry.setIndex(index);
  const main = new Color(info.paint && chosen ? chosen : info.colour);
  const end = info.tip ? new Color(info.tip) : cape ? main.clone().multiplyScalar(0.72) : main;
  for (let i = 0; i < n; i++) {
    const k = Math.floor(i / across) / (LINKS - 1);
    const c = main.clone().lerp(end, tail ? Math.max(0, k * 1.6 - 0.6) : k);
    // A bright hem along the edge of a cape.
    if (cape && info.inner && k > 0.95) c.set(info.inner);
    paint.setXYZ(i, c.r, c.g, c.b);
  }
  const outside = new MeshStandardMaterial({ vertexColors: true, roughness: tail ? 0.42 : 0.62, side: FrontSide });
  const inside = new MeshStandardMaterial(info.inner ? { color: info.inner, roughness: 0.7, side: BackSide } : { vertexColors: true, roughness: 0.7, side: BackSide });
  const parts = tail ? [new Mesh(geometry, outside)] : [new Mesh(geometry, outside), new Mesh(geometry, inside)];
  for (const m of parts) {
    m.frustumCulled = false;
    frame.add(m);
  }

  const link = info.long / (LINKS - 1);
  const now = Array.from({ length: LINKS }, () => new Vector3());
  const was = now.map(() => new Vector3());
  const q = new Quaternion();
  const turn = new Quaternion();
  const top = new Vector3();
  const right = new Vector3();
  const back = new Vector3();
  const d = new Vector3();
  const v = new Vector3();
  let last = -1;

  function anchor() {
    // Where the bone is now, seen from the hero's own frame.
    top.copy(spot);
    q.identity();
    for (let p: Bone | null = bone; p && (p as unknown) !== frame; p = p.parent as Bone | null) {
      top.applyQuaternion(p.quaternion).add(p.position);
      q.premultiply(p.quaternion);
    }
    turn.copy(q).multiply(undo);
    right.set(1, 0, 0).applyQuaternion(turn);
    back.set(0, 0, info.at[2] > 0 ? 1 : -1).applyQuaternion(turn);
  }
  function step(t: number, wind: number) {
    now[0].copy(top);
    const gust = 0.6 + 0.4 * Math.sin(t * 1.3) * Math.sin(t * 0.7 + 1);
    for (let i = 1; i < LINKS; i++) {
      const p = now[i];
      v.copy(p).sub(was[i]).multiplyScalar(0.965);
      was[i].copy(p);
      const lift = i / LINKS;
      v.x += Math.sin(t * 2.1 + i * 0.5) * 60 * lift * STEP * STEP * (1 + wind);
      v.y += (GRAVITY * (tail ? 0.8 : 1) + wind * 260 * gust) * STEP * STEP;
      v.z -= (90 * gust + wind * 900) * lift * STEP * STEP;
      if (v.lengthSq() > 144) v.setLength(12);
      p.add(v);
    }
    for (let again = 0; again < 4; again++)
      for (let i = 1; i < LINKS; i++) {
        d.copy(now[i]).sub(now[i - 1]);
        const far = d.length() || 1;
        const off = (far - link) / far;
        if (i === 1) now[i].addScaledVector(d, -off);
        else {
          now[i].addScaledVector(d, -off * 0.5);
          now[i - 1].addScaledVector(d, off * 0.5);
        }
        // Outside the body, and above the floor.
        const out = d.copy(now[i]).sub(top).dot(back);
        const room = cape ? 3 + i * 1.1 : 1 + i * 0.5;
        if (out < room) now[i].addScaledVector(back, (room - out) * 0.6);
        if (now[i].y < 3) now[i].y = 3;
      }
    now[0].copy(top);
  }
  function drape(t: number) {
    for (let i = 0; i < LINKS; i++) {
      const k = i / (LINKS - 1);
      const p = now[i];
      if (tail) {
        // A tapering rope of hair.
        d.copy(now[Math.min(LINKS - 1, i + 1)]).sub(now[Math.max(0, i - 1)]).normalize();
        v.copy(d).cross(back).normalize();
        const side = v.lengthSq() > 0.1 ? v : right;
        const deep = d.cross(side).normalize();
        const r = info.wide * (0.55 + 1.3 * Math.sin(Math.min(1, k * 1.25 + 0.12) * Math.PI * 0.8)) * (k > 0.98 ? 0.12 : 1);
        for (let j = 0; j < across; j++) {
          const a = (j / across) * Math.PI * 2;
          const x = Math.cos(a) * r;
          const z = Math.sin(a) * r * 0.72;
          position.setXYZ(i * across + j, p.x + side.x * x + deep.x * z, p.y + side.y * x + deep.y * z, p.z + side.z * x + deep.z * z);
        }
        continue;
      }
      const wide = cape ? info.wide * (0.56 + 0.62 * Math.pow(k, 0.7)) : (info.wide / 2) * (1 - k * 0.1);
      for (let j = 0; j < across; j++) {
        const u = (j / (across - 1)) * 2 - 1;
        const fold = cape ? (Math.sin(u * 8.5 + 0.6) * 2.6 + Math.sin(u * 4 + t * 1.7 - k * 3.4) * 2.2 * k) * k : Math.sin(k * 7 - t * 3 + u) * 1.3 * k;
        // The top of a cape bends round the shoulders.
        const hug = cape ? -Math.pow(Math.abs(u), 2.2) * 11 * (1 - k * 0.55) : 0;
        const x = -u * wide;
        const z = fold + hug;
        const y = cape ? -Math.abs(u) * 3 * (1 - k) : 0;
        position.setXYZ(i * across + j, p.x + right.x * x + back.x * z, p.y + right.y * x + back.y * z + y, p.z + right.z * x + back.z * z);
      }
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  }
  /** Moves the cloth on to `t` seconds; `wind` is 0 to 1. */
  return (t: number, wind: number, still: boolean) => {
    anchor();
    let steps = Math.round(Math.min(0.07, Math.abs(t - last)) / STEP);
    if (last < 0 || still) {
      now.forEach((p, i) => p.copy(top).addScaledVector(back, 4 + i * 0.8).add(v.set(0, -i * link, 0)));
      was.forEach((p, i) => p.copy(now[i]));
      steps = 45;
    }
    last = t;
    for (let i = 0; i < steps; i++) step(still ? 1 + i * STEP : t - (steps - 1 - i) * STEP, wind);
    drape(still ? 1 : t);
  };
}
