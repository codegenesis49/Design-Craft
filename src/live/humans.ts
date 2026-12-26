// Realistic people: scanned-looking models with a full skeleton, a face that
// moves, and movements recorded from real actors. The models are Microsoft's
// Rocketbox library (MIT licence, see public/people/LICENSE.txt), packed by
// scripts/avatars. Everything is fetched from this site when it is needed.
import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  Skeleton,
  SkinnedMesh,
  Texture,
  Vector3,
} from 'three';
import type { Acting, Mood, Rig } from './characters3d';
import { flames } from './flames3d';
import { flat, shape } from './kit3d';
import { wear } from './outfit3d';
import { COLOURS, PEOPLE, personOf, type Look } from './look';

/** Height of a person in the same units as the creatures. */
const TALL = 2.9;
const FACES = ['smile', 'blink', 'sad', 'open', 'brow', 'frown'] as const;
type Face = Partial<Record<(typeof FACES)[number], number>>;

// ---------------------------------------------------------------- Fetching
type BoneInfo = { n: string; p: number; at: [number, number, number]; q: [number, number, number, number] };
type Model = { geometry: BufferGeometry; bones: BoneInfo[]; inverses: Matrix4[]; height: number };
type Skin = { body: MeshStandardMaterial; head: MeshStandardMaterial; hair: MeshStandardMaterial | null; paint: (hex: string | null) => MeshStandardMaterial };
type Clips = { fps: number; bones: string[]; clips: Record<string, { frames: number; data: Int16Array }> };

/** Remembers what was fetched, and forgets a failure so it can be tried again. */
function once<T>(get: (key: string) => Promise<T>) {
  const kept = new Map<string, Promise<T>>();
  return (key: string) => {
    let p = kept.get(key);
    if (!p) {
      p = get(key);
      p.catch(() => kept.delete(key));
      kept.set(key, p);
    }
    return p;
  };
}
async function file(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  const data = await res.arrayBuffer();
  const size = new DataView(data).getUint32(0, true);
  return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size))), data, from: 4 + size };
}

const model = once(async (id): Promise<Model> => {
  const { head, data, from } = await file(`/people/${id}/model.bin`);
  const part = (name: string) => {
    const [, type, at, length] = head.parts.find((p: [string]) => p[0] === name);
    const Kind = { Int16Array, Uint16Array, Int8Array, Uint8Array }[type as 'Int16Array'];
    return new Kind(data, from + at, length);
  };
  const g = new BufferGeometry();
  const n: number = head.n;
  // Centimetres, stored a hundred times larger.
  g.setAttribute('position', new Float32BufferAttribute(Float32Array.from(part('position'), (v) => v / 100), 3));
  g.setAttribute('normal', new BufferAttribute(part('normal'), 4, true));
  g.setAttribute('uv', new BufferAttribute(part('uv'), 2, true));
  g.setAttribute('skinIndex', new BufferAttribute(part('skinIndex'), 4));
  g.setAttribute('skinWeight', new BufferAttribute(part('skinWeight'), 4, true));
  g.setIndex(new BufferAttribute(part('index'), 1));
  let start = 0;
  (head.count as number[]).forEach((count, i) => {
    if (count) g.addGroup(start, count, i);
    start += count;
  });
  g.morphTargetsRelative = true;
  g.morphAttributes.position = FACES.map((f) => {
    const list = part('list:' + f);
    const by = part('by:' + f);
    const all = new Float32Array(n * 3);
    list.forEach((v, i) => {
      for (let a = 0; a < 3; a++) all[v * 3 + a] = by[i * 3 + a] / 1000;
    });
    return new BufferAttribute(all, 3);
  });
  const bones: BoneInfo[] = head.bones;
  // A bone can be listed before the one it hangs from.
  const place = (b: BoneInfo): Matrix4 => {
    const m = new Matrix4().compose(new Vector3(...b.at), new Quaternion(...b.q), new Vector3(1, 1, 1));
    return b.p < 0 ? m : m.premultiply(place(bones[b.p]));
  };
  g.computeBoundingBox();
  return { geometry: g, bones, inverses: bones.map((b) => place(b).invert()), height: g.boundingBox!.max.y };
});

const picture = (url: string) =>
  new Promise<HTMLImageElement>((done, fail) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => fail(new Error(url));
    img.src = url;
  });
/** Small characters use small pictures, so a whole class fits in memory. */
async function texture(url: string, colour: boolean, small: boolean) {
  const img = await picture(url);
  let t: Texture;
  if (small && img.naturalWidth > 512) {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    c.getContext('2d')!.drawImage(img, 0, 0, 512, 512);
    t = new CanvasTexture(c);
  } else t = new Texture(img);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = small ? 1 : 4;
  if (colour) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

const skin = once(async (key): Promise<Skin> => {
  const [id, size] = key.split(' ');
  const small = size === 'small';
  const info = PEOPLE.find((p) => p.id === id)!;
  const get = (name: string, colour = false) => texture(`/people/${id}/${name}.webp`, colour, small);
  const [body, head, top, hair, bodyBumps, headBumps] = await Promise.all([
    get('body', true),
    get('head', true),
    get('top'),
    info.hair ? get('hair', true) : null,
    small ? null : get('body-n'),
    small ? null : get('head-n'),
  ]);
  const cloth = new MeshStandardMaterial({ map: body, normalMap: bodyBumps, roughness: 0.82, envMapIntensity: 0.7 });
  const painted = new Map<string, MeshStandardMaterial>();
  return {
    body: cloth,
    head: new MeshStandardMaterial({ map: head, normalMap: headBumps, roughness: 0.58 }),
    hair: hair && new MeshStandardMaterial({ map: hair, roughness: 0.6, side: DoubleSide, transparent: true, alphaTest: 0.12 }),
    /** The same clothes with the top in another colour. */
    paint(hex) {
      if (!hex) return cloth;
      let m = painted.get(hex);
      if (!m) {
        m = cloth.clone();
        const c = new Color(hex);
        m.onBeforeCompile = (s) => {
          s.uniforms.topMask = { value: top };
          s.uniforms.topColour = { value: c };
          s.uniforms.topLight = { value: info.light };
          s.fragmentShader = s.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform sampler2D topMask; uniform vec3 topColour; uniform float topLight;')
            .replace(
              '#include <map_fragment>',
              `#include <map_fragment>
              float folds = pow( max( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ), 0.0005 ) / topLight, 0.55 );
              diffuseColor.rgb = mix( diffuseColor.rgb, topColour * clamp( folds, 0.25, 1.5 ), texture2D( topMask, vMapUv ).r );`,
            );
        };
        m.customProgramCacheKey = () => 'painted top';
        painted.set(hex, m);
      }
      return m;
    },
  };
});

const clips = once(async (url): Promise<Clips> => {
  const { head, data, from } = await file(url);
  const row = 3 + head.bones.length * 3;
  return {
    fps: head.fps,
    bones: head.bones,
    clips: Object.fromEntries(
      Object.entries(head.clips as Record<string, { frames: number; offset: number }>).map(([name, c]) => [
        name,
        { frames: c.frames, data: new Int16Array(data, from + c.offset, c.frames * row) },
      ]),
    ),
  };
});
export const CLIPS = '/people/moves.bin';

/** Fetches a person before they are needed, for a celebration for example. */
export const fetchHuman = (look: Look, small = false) => {
  const { id } = PEOPLE[personOf(look)];
  return Promise.all([model(id), skin(`${id} ${small ? 'small' : 'large'}`), clips(CLIPS)]);
};

// ------------------------------------------------------------------ Acting
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (k: number) => k * k * (3 - 2 * k);
const { sin, PI } = Math;

type Scene = { clip: string; at: number; loop?: boolean; face: Face; gaze?: [number, number]; key?: string };
const ARM = /Clavicle|Arm|Hand|Finger|Forearm/;
const JOY: Face = { smile: 1, open: 0.22, brow: 0.35 };
/** The recorded moves behind the eight choices in `PEOPLE_MOVES`. */
const MOVE_CLIPS = ['groove', 'shuffle', 'wave', 'silly', 'street', 'disco', 'clap', 'party'];

export function buildHuman(look: Look, small = false): Rig {
  const holder = new Group();
  const root = new Group();
  const pivot = new Group();
  const frame = new Group();
  holder.add(root);
  root.add(pivot);
  pivot.add(frame);
  const shadow = new Mesh(shape('disc', () => new CircleGeometry(1, 32)), flat('#0b0726', 0.32));
  shadow.rotation.x = -PI / 2;
  shadow.position.y = 0.01;
  shadow.scale.setScalar(0.62);
  holder.add(shadow);
  const fire = flames(holder);

  let bones: Bone[] = [];
  let moves: Clips | null = null;
  let mesh: SkinnedMesh | null = null;
  /** For each recorded bone, the bone of this person. */
  let joints: Bone[] = [];
  let stand = 90;
  let size = 1;
  const named = (n: string) => bones.find((b) => b.name === 'Bip01_' + n)!;
  let neck: Bone, headBone: Bone, eyes: Bone[] = [];

  const rig: Rig = {
    root: holder,
    pose,
    human: true,
    limbs: { root, pivot, arms: [-1, 1].map((s) => ({ arm: new Group(), s })), feet: [new Group(), new Group()], eyes: [], shadow },
    ready: fetchHuman(look, small).then(([m, s, c]) => {
      bones = m.bones.map((b) => {
        const bone = new Bone();
        bone.name = b.n;
        bone.position.set(...b.at);
        bone.quaternion.set(...b.q);
        return bone;
      });
      m.bones.forEach((b, i) => (b.p < 0 ? frame : bones[b.p]).add(bones[i]));
      const materials = [s.paint(look.h < COLOURS.length ? COLOURS[look.h].hex : null), s.head, s.hair ?? s.head];
      mesh = new SkinnedMesh(m.geometry, materials);
      mesh.frustumCulled = false;
      mesh.morphTargetInfluences = FACES.map(() => 0);
      mesh.bind(new Skeleton(bones, m.inverses), new Matrix4());
      frame.add(mesh);
      size = TALL / Math.max(m.height, 152);
      frame.scale.setScalar(size);
      stand = m.bones.find((b) => b.p < 0)!.at[1];
      neck = named('Neck');
      headBone = named('Head');
      rig.limbs.head = headBone;
      eyes = [named('LEye'), named('REye')];
      wear(headBone, look, mesh, m);
      moves = c;
      joints = c.bones.map((n) => bones.find((b) => b.name === n)!);
      shown = new Float32Array(3 + joints.length * 4);
      before = new Float32Array(shown.length);
      other = new Float32Array(shown.length);
    }),
  };
  // Failing to fetch is for the caller to deal with, not the console.
  rig.ready!.catch(() => undefined);

  // The pose on screen, the one it is leaving, and one to work in.
  let shown = new Float32Array(0);
  let before = shown;
  let other = shown;
  let key = '';
  let changed = 0;
  let fresh = true;
  const face: Record<string, number> = {};
  const eyesOn: [number, number] = [0, 0];
  // Neighbours should not breathe in step.
  const offset = ((look.c * 7 + look.h * 3 + look.m * 5) % 17) * 0.37;

  /** Reads a movement at `t` seconds into `out`. */
  function read(name: string, t: number, loop: boolean, out: Float32Array) {
    const c = moves!.clips[name] ?? moves!.clips.breathe;
    const last = c.frames - 1;
    const f = loop ? (((t * moves!.fps) % last) + last) % last : Math.min(last, Math.max(0, t * moves!.fps));
    const a = Math.floor(f);
    const b = Math.min(last, a + 1);
    const k = f - a;
    const row = 3 + joints.length * 3;
    const d = c.data;
    for (let i = 0; i < 3; i++) out[i] = (d[a * row + i] * (1 - k) + d[b * row + i] * k) / 10000;
    for (let j = 0; j < joints.length; j++) {
      const p = a * row + 3 + j * 3;
      const q = b * row + 3 + j * 3;
      const x = d[p] / 32767, y = d[p + 1] / 32767, z = d[p + 2] / 32767;
      const x2 = d[q] / 32767, y2 = d[q + 1] / 32767, z2 = d[q + 2] / 32767;
      const w = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z));
      const w2 = Math.sqrt(Math.max(0, 1 - x2 * x2 - y2 * y2 - z2 * z2));
      blend(out, 3 + j * 4, x, y, z, w, x2, y2, z2, w2, k);
    }
  }
  function blend(out: Float32Array, at: number, x: number, y: number, z: number, w: number, x2: number, y2: number, z2: number, w2: number, k: number) {
    const s = x * x2 + y * y2 + z * z2 + w * w2 < 0 ? -k : k;
    const n = 1 - k;
    const X = x * n + x2 * s, Y = y * n + y2 * s, Z = z * n + z2 * s, W = w * n + w2 * s;
    const l = 1 / (Math.hypot(X, Y, Z, W) || 1);
    out[at] = X * l;
    out[at + 1] = Y * l;
    out[at + 2] = Z * l;
    out[at + 3] = W * l;
  }

  const secs = (name: string) => (moves!.clips[name]?.frames ?? 2) / moves!.fps;
  function act(t: number, mood: Mood): Scene {
    const move = MOVE_CLIPS[look.m] ?? 'groove';
    switch (mood) {
      case 'think': {
        const n = t % 7;
        const idea = clamp((n - 3.8) / 0.4) * clamp((5.8 - n) / 0.4);
        const gaze: [number, number] = n < 1.6 ? [0.5, 0.1] : n < 2.7 ? [-0.6, -0.7] : n < 3.8 ? [0.6, -0.7] : n < 5.8 ? [-0.4, 0.8] : [0.5, 0];
        return { clip: 'think', at: t, loop: true, gaze, face: { brow: idea * 0.7, frown: (1 - idea) * 0.45 } };
      }
      case 'nervous':
        return { clip: 'nervous', at: t * 1.15, loop: true, face: { brow: 0.75, sad: 0.45, open: 0.12 }, gaze: [sin(t * 4) > 0 ? 0.6 : -0.6, -0.5] };
      case 'hope':
        return { clip: 'hope', at: t, loop: true, face: { brow: 0.6, smile: 0.45 }, gaze: [0.2, 0.4] };
      case 'cheer': {
        const one = secs('cheer');
        return t < one ? { clip: 'cheer', at: t, face: JOY } : { clip: move, at: t - one, loop: true, face: { smile: 1, brow: 0.2 } };
      }
      case 'dance':
        return { clip: move, at: t + offset, loop: true, face: { smile: 0.9, brow: 0.15 + 0.15 * sin(t * 2) } };
      case 'run':
        return { clip: 'run', at: t, loop: true, face: { smile: 0.25, open: 0.1 } };
      case 'sit':
        return { clip: 'sit', at: t, loop: true, face: JOY };
      case 'sad': {
        // Down for a moment, then up again and ready to go.
        const down = 1 - ease(clamp((t - 2.6) / 0.7));
        const face: Face = { sad: down, brow: 0.3 * down, smile: 0.45 * (1 - down) };
        const gaze: [number, number] = [0, -1.6 * down * clamp((t - 0.9) / 0.6)];
        return t < secs('sad') ? { clip: 'sad', at: t, face, gaze } : { clip: 'breathe', at: t, loop: true, face, gaze };
      }
      default: {
        const d = (t + offset) % 9;
        const n = Math.floor((t + offset) / 9);
        const quick = secs(move) > 3 ? 3 : secs(move);
        if (t > 1.5 && d < quick) return { clip: move, at: d, face: { smile: 1 }, key: move + n };
        return { clip: 'breathe', at: t + offset, loop: true, face: { smile: 0.75, brow: 0.1 }, gaze: [sin(t * 0.5 + offset) * 0.25, 0] };
      }
    }
  }
  const STILL: Record<Mood, [string, number]> = {
    idle: ['breathe', 0], dance: ['cheer', 0.55], cheer: ['cheer', 0.55], think: ['think', 0.5], nervous: ['nervous', 0.5],
    hope: ['hope', 0.5], sad: ['sad', 0.5], run: ['run', 0.3], sit: ['sit', 0],
  };

  const q = new Quaternion();
  const up = new Quaternion();
  const turn = new Quaternion();
  const axis = new Vector3();
  /** Turns a bone about the body's own left-right and up-down directions. */
  function look_(bone: Bone, right: number, high: number) {
    up.identity();
    for (let p = bone.parent; p && p !== frame; p = p.parent) up.premultiply(p.quaternion);
    turn.setFromAxisAngle(axis.set(0, 1, 0), right).multiply(q.setFromAxisAngle(axis.set(1, 0, 0), -high));
    // Into the parent's own directions: P⁻¹ · turn · P
    bone.quaternion.premultiply(turn.multiply(up)).premultiply(up.conjugate());
  }

  function pose(t: number, { mood, enter, still, gaze, heat = 0, close = false }: Acting) {
    if (moves && mesh) {
      const s: Scene = still
        ? { clip: STILL[mood][0], at: STILL[mood][1] * secs(STILL[mood][0]), face: act(1, mood).face }
        : act(t, mood);
      const now = s.key ?? s.clip + (s.loop ? '' : mood);
      if (now !== key || (changed > 0 && t < changed)) {
        before.set(shown);
        key = now;
        changed = fresh ? -9 : t;
      }
      read(s.clip, s.at, !!s.loop, shown);
      if (s.loop && !still) {
        // The end of a loop melts into its beginning.
        const long = secs(s.clip) - 1 / moves.fps;
        const at = ((s.at % long) + long) % long;
        const k = clamp((at - long + 0.4) / 0.4);
        if (k > 0 && long > 1) {
          read(s.clip, 0, false, other);
          mixInto(shown, other, ease(k));
        }
      }
      // Riders hold on with their legs and cheer with their arms.
      if (s.clip === 'sit') {
        read('ride', t, true, other);
        joints.forEach((b, j) => {
          if (ARM.test(b.name)) for (let a = 3 + j * 4; a < 7 + j * 4; a++) shown[a] = other[a];
        });
      }
      const k = still ? 1 : ease(clamp((t - changed) / 0.32));
      if (k < 1) mixInto(shown, before, 1 - k);
      const hip = joints[0];
      hip.position.set(shown[0] * stand, shown[1] * stand, shown[2] * stand);
      joints.forEach((b, j) => b.quaternion.fromArray(shown, 3 + j * 4));

      const [gx, gy] = still ? [0, 0] : gaze ?? s.gaze ?? [0, 0];
      const quick = still || fresh ? 1 : 0.16;
      eyesOn[0] += (gx - eyesOn[0]) * quick;
      eyesOn[1] += (gy - eyesOn[1]) * quick;
      look_(neck, eyesOn[0] * 0.18, eyesOn[1] * 0.12);
      look_(headBone, eyesOn[0] * 0.26, eyesOn[1] * 0.16);
      for (const e of eyes) look_(e, eyesOn[0] * 0.24, eyesOn[1] * 0.14);

      const beat = (t + offset) % 3.7;
      const shut = !still && beat > 3.52 ? sin(((beat - 3.52) / 0.18) * PI) : 0;
      FACES.forEach((f, i) => {
        // Seen from the back of a classroom, a real smile needs help.
        const want = (s.face[f] ?? 0) * (f === 'smile' ? 1.9 : f === 'sad' ? 1.5 : f === 'open' ? 1.6 : 1);
        face[f] = (face[f] ?? 0) + (want - (face[f] ?? 0)) * (still || fresh ? 1 : 0.2);
        mesh!.morphTargetInfluences![i] = f === 'blink' ? shut : face[f];
      });
      fresh = false;
    }
    // Steps in from above when joining, with a small dip on landing.
    const drop = enter && !still ? clamp(t / 0.42) : 1;
    const dip = enter && !still ? sin(clamp((t - 0.42) / 0.3) * PI) * 0.05 : 0;
    root.position.set(0, (1 - drop * drop) * 3.4, 0);
    root.scale.set(1 + dip * 0.4, 1 - dip, 1 + dip * 0.4);
    pivot.rotation.set(0, still ? -0.2 : 0, 0);
    shadow.scale.setScalar(0.62 * (0.4 + drop * 0.6));
    fire(t, heat, still, mood === 'cheer', close ? 1.25 : 0);
  }
  function mixInto(out: Float32Array, from: Float32Array, k: number) {
    for (let i = 0; i < 3; i++) out[i] += (from[i] - out[i]) * k;
    for (let i = 3; i < out.length; i += 4)
      blend(out, i, out[i], out[i + 1], out[i + 2], out[i + 3], from[i], from[i + 1], from[i + 2], from[i + 3], k);
  }
  return rig;
}
