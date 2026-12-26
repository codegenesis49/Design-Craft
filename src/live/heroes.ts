// Heroes and fighters: original designs with armour, masks and powers, on a full
// skeleton with movements recorded from real actors. The bodies start from
// MakeHuman (public domain) and are dressed by scripts/avatars; see
// public/heroes/LICENSE.txt. Everything is fetched from this site when needed.
import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Vector3,
  Vector4,
} from 'three';
import { hang, type Cloth } from './cloth3d';
import type { Acting, Mood, Rig } from './characters3d';
import { flames } from './flames3d';
import { flat, shape } from './kit3d';
import { COLOURS, HEROES, heroOf, type Look } from './look';
import { energy } from './powers3d';

/** Height of a hero in the same units as the creatures. */
const TALL = 2.9;
const FACES = ['smile', 'blink', 'sad', 'open', 'brow', 'frown'] as const;
type Face = Partial<Record<(typeof FACES)[number], number>>;

// ---------------------------------------------------------------- Fetching
type BoneInfo = { n: string; p: number; at: [number, number, number]; q: [number, number, number, number] };
type Model = { geometry: BufferGeometry; bones: BoneInfo[]; inverses: Matrix4[]; height: number; eye: [number, number, number]; eyes: number; glow: string; cloth: Cloth[]; soles: number };
type Clips = { fps: number; bones: string[]; clips: Record<string, { frames: number; seat?: number; data: Int16Array }> };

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

const model = once(async (key): Promise<Model> => {
  const [id, size] = key.split(' ');
  const { head, data, from } = await file(`/heroes/${id}.bin`);
  const part = (name: string) => {
    const found = head.parts.find((p: [string]) => p[0] === name);
    if (!found) return null;
    const [, type, at, length] = found;
    const Kind = { Int16Array, Uint16Array, Int8Array, Uint8Array, Uint32Array }[type as 'Int16Array'];
    return new Kind(data, from + at, length);
  };
  const g = new BufferGeometry();
  const n: number = head.n;
  // Centimetres, stored a hundred times larger.
  g.setAttribute('position', new Float32BufferAttribute(Float32Array.from(part('position')!, (v) => v / 100), 3));
  g.setAttribute('normal', new BufferAttribute(part('normal')!, 4, true));
  g.setAttribute('skinIndex', new BufferAttribute(part('skinIndex')!, 4));
  g.setAttribute('skinWeight', new BufferAttribute(part('skinWeight')!, 4, true));
  g.setAttribute('paint', new BufferAttribute(part('colour')!, 4, true));
  g.setAttribute('stuff', new BufferAttribute(part('mat')!, 4));
  g.setIndex(new BufferAttribute((size === 'small' && part('light')) || part('index')!, 1));
  g.morphTargetsRelative = true;
  g.morphAttributes.position = FACES.map((f) => {
    const list = part('list:' + f)!;
    const by = part('by:' + f)!;
    const all = new Float32Array(n * 3);
    list.forEach((v, i) => {
      for (let a = 0; a < 3; a++) all[v * 3 + a] = by[i * 3 + a] / 1000;
    });
    return new BufferAttribute(all, 3);
  });
  let soles = 0;
  const high = part('position')!;
  for (let i = 1; i < high.length; i += 3) soles = Math.min(soles, high[i] / 100);
  const bones: BoneInfo[] = head.bones;
  // A bone can be listed before the one it hangs from.
  const place = (b: BoneInfo): Matrix4 => {
    const m = new Matrix4().compose(new Vector3(...b.at), new Quaternion(...b.q), new Vector3(1, 1, 1));
    return b.p < 0 ? m : m.premultiply(place(bones[b.p]));
  };
  return { geometry: g, bones, inverses: bones.map((b) => place(b).invert()), height: head.tall, eye: head.eye, eyes: head.eyes ?? 1, glow: head.glow ?? '#7fe9ff', cloth: head.cloth ?? [], soles };
});

// ----------------------------------------------------------------- Surface
/** Everything a hero is made of, drawn by one material: colours and metals are
 *  stored in the points, and the fine detail is worked out for each dot. */
const NOISE = /* glsl */ `
  float hash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
  float noise3( vec3 x ) {
    vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( mix( hash( i ), hash( i + vec3( 1, 0, 0 ) ), f.x ), mix( hash( i + vec3( 0, 1, 0 ) ), hash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
      mix( mix( hash( i + vec3( 0, 0, 1 ) ), hash( i + vec3( 1, 0, 1 ) ), f.x ), mix( hash( i + vec3( 0, 1, 1 ) ), hash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
  }
  float cracks( vec3 p ) {
    p += ( noise3( p * 2.0 ) - 0.5 ) * 0.9;
    vec3 c = floor( p ); float a = 9.0, b = 9.0;
    for ( int x = -1; x <= 1; x ++ ) for ( int y = -1; y <= 1; y ++ ) for ( int z = -1; z <= 1; z ++ ) {
      vec3 q = c + vec3( x, y, z );
      float d = length( q + vec3( hash( q ), hash( q + 7.1 ), hash( q + 3.7 ) ) - p );
      if ( d < a ) { b = a; a = d; } else if ( d < b ) b = d;
    }
    return b - a;
  }
  float hexes( vec2 p ) {
    vec2 s = vec2( 1.0, 1.7320508 );
    vec4 h = floor( vec4( p, p - vec2( 0.5, 1.0 ) ) / s.xyxy ) + 0.5;
    vec4 q = vec4( p - h.xy * s, p - ( h.zw + 0.5 ) * s );
    vec2 r = abs( dot( q.xy, q.xy ) < dot( q.zw, q.zw ) ? q.xy : q.zw );
    return 0.5 - max( dot( r, s * 0.5 ), r.x );
  }
  /** Height of the surface detail, for its bumps. */
  float relief( float kind, vec3 p, vec3 n ) {
    vec3 a = abs( n );
    vec2 q = a.z > a.x ? ( a.z > a.y ? p.xy : p.xz ) : ( a.x > a.y ? p.zy : p.xz );
    if ( kind < 0.5 ) return 0.0;
    if ( kind < 1.5 ) return smoothstep( 0.0, 0.16, hexes( q * 1.15 ) ) * 0.045;
    if ( kind < 2.5 ) { vec2 s = q * vec2( 0.62, 0.8 ); s.x += mod( floor( s.y ), 2.0 ) * 0.5; vec2 f = fract( s ) - vec2( 0.5, 0.0 ); return ( 1.0 - smoothstep( 0.35, 0.62, length( f * vec2( 1.0, 0.75 ) ) ) ) * 0.16 * ( 1.2 - f.y ); }
    if ( kind < 3.5 ) return noise3( p * 0.6 ) * 0.05 + noise3( p * 2.7 ) * 0.012;
    if ( kind < 4.5 ) return smoothstep( 0.02, 0.22, cracks( p * 0.105 ) ) * 0.5 + noise3( p * 1.5 ) * 0.12;
    if ( kind < 5.5 ) return 0.0;
    if ( kind < 6.5 ) return 0.0;
    if ( kind < 7.5 ) return noise3( p * 5.0 ) * 0.008;
    if ( kind < 8.5 ) return noise3( p * vec3( 0.35, 0.2, 0.35 ) ) * 0.5;
    return noise3( p * vec3( 3.0, 0.5, 3.0 ) ) * 0.12;
  }
`;
type Surface = { material: MeshStandardMaterial; set: { clock: { value: number }; mask: { value: Vector4 }; gaze: { value: Vector4 }; power: { value: number } } };
function surface(m: Model, hex: string | null, small: boolean): Surface {
  const set = {
    clock: { value: 0 },
    /** How open the eyes are, how cross, how happy; and the kind of eyes. */
    mask: { value: new Vector4(1, 0.4, 0, m.eyes) },
    gaze: { value: new Vector4() },
    power: { value: 1 },
  };
  const material = new MeshStandardMaterial({ roughness: 0.5, metalness: 0 });
  material.defines = { ...material.defines, ...(small ? {} : { FINE: '' }) };
  const uniforms = {
    ...set,
    eyeAt: { value: new Vector3(...m.eye) },
    chosen: { value: new Color(hex ?? '#ffffff') },
    isChosen: { value: hex ? 1 : 0 },
    glowing: { value: new Color(m.glow) },
  };
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 paint; attribute vec4 stuff; varying vec4 vPaint; varying vec4 vStuff; varying vec3 vRest; varying vec3 vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaint = paint; vStuff = stuff; vRest = position; vFace = normal;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec4 vPaint; varying vec4 vStuff; varying vec3 vRest; varying vec3 vFace;
        uniform float clock; uniform vec4 mask; uniform vec4 gaze; uniform float power; uniform vec3 eyeAt; uniform vec3 chosen; uniform float isChosen; uniform vec3 glowing;
        ${NOISE}`,
      )
      .replace(
        '#include <color_fragment>',
        `
        float kind = floor( vStuff.w + 0.5 );
        float mine = step( 127.5, kind ); kind -= mine * 128.0;
        vec3 base = pow( vPaint.rgb, vec3( 2.2 ) );
        base = mix( base, chosen * ( 0.75 + 0.25 * vPaint.g ), mine * isChosen );
        float light = vStuff.z / 63.75;
        vec3 heat = base * light;
        vec3 fine = normalize( vFace );
        #ifdef FINE
        float high = relief( kind, vRest, fine ) * smoothstep( 1.3, 0.35, length( fwidth( vRest ) ) );
        #else
        float high = 0.0;
        #endif
        if ( kind > 3.5 && kind < 4.5 ) {
          float c = cracks( vRest * 0.105 );
          float flow = 0.55 + 0.45 * noise3( vRest * 0.12 - vec3( 0.0, clock * 0.9, clock * 0.3 ) );
          heat = mix( vec3( 1.0, 0.09, 0.0 ), vec3( 1.0, 0.62, 0.12 ), smoothstep( 0.05, 0.0, c ) ) * smoothstep( 0.1, 0.0, c ) * flow * 3.2;
        } else if ( kind > 4.5 && kind < 5.5 ) {
          float cloud = noise3( vRest * 0.09 + vec3( clock * 0.12, 0.0, 0.0 ) ) * noise3( vRest * 0.2 - clock * 0.08 );
          vec3 cell = floor( vRest * 0.85 ); float star = step( 0.93, hash( cell ) ) * smoothstep( 0.42, 0.05, length( fract( vRest * 0.85 ) - 0.5 ) );
          heat = mix( vec3( 0.1, 0.2, 1.0 ), vec3( 1.0, 0.15, 0.8 ), noise3( vRest * 0.07 ) ) * cloud * 1.5 + star * ( 0.6 + 0.4 * sin( clock * 4.0 + hash( cell + 2.0 ) * 40.0 ) ) * 2.0;
        } else if ( kind > 5.5 && kind < 6.5 ) {
          vec2 g = vec2( abs( fine.z ) > 0.6 ? vRest.x : vRest.z, vRest.y ) * 0.32;
          vec2 id = floor( g ), f = fract( g ) - 0.5; float turn = step( 0.5, hash( vec3( id, 1.0 ) ) );
          f = turn > 0.5 ? f.yx : f; float wire = smoothstep( 0.07, 0.03, abs( f.x + ( f.y > 0.0 ? 0.0 : 0.22 ) * step( 0.6, hash( vec3( id, 4.0 ) ) ) ) );
          float run = fract( hash( vec3( id.x, 0.0, 2.0 ) ) - vRest.y * 0.018 + clock * 0.45 );
          heat = glowing * wire * ( 0.25 + 2.2 * smoothstep( 0.75, 1.0, run ) );
        }
        heat *= light > 0.01 && kind < 3.5 ? 0.82 + 0.18 * sin( clock * 3.1 - vRest.y * 0.07 ) : 1.0;
        // The eyes of the mask: they narrow, widen, look about and smile.
        float eyeLine = 0.0;
        if ( mask.w > 0.5 && fine.z > 0.3 && vRest.z > eyeAt.z - 6.5 ) {
          vec2 q = vec2( abs( vRest.x ) - eyeAt.x, vRest.y - eyeAt.y ) / eyeAt.x;
          q -= vec2( gaze.x * sign( vRest.x ), gaze.y ) * 0.16;
          float open = mask.x;
          float slant = q.x * ( 0.28 + mask.y * 0.42 );
          float d;
          if ( mask.w < 1.5 ) {
            // Hero lenses: a flat upper lid that slants, a round lower one.
            float lid = q.y - slant - 0.3 * open + 0.35 * q.x * q.x * ( 1.0 - mask.y );
            float low = -0.42 * open + 0.55 * q.x * q.x + slant * 0.75 - q.y;
            float joy = 0.05 - 0.5 * q.x * q.x + 0.32 - q.y; // a cheerful lower lid
            d = max( max( lid, mix( low, joy - 0.5, mask.z ) ), abs( q.x - 0.06 ) - 0.78 );
          } else if ( mask.w < 2.5 ) {
            // Round burning eyes.
            d = length( vec2( q.x, ( q.y - slant * 0.6 ) / max( open, 0.08 ) ) ) - 0.36;
            d = max( d, q.y - slant - 0.24 );
          } else {
            // A screen with eyes made of squares.
            vec2 b = ( floor( q * 5.0 ) + 0.5 ) / 5.0;
            float curve = mix( abs( b.y ) - 0.55 * open, abs( b.y + b.x * b.x * 1.3 - 0.3 ) - 0.14, mask.z );
            d = max( abs( b.x ) - 0.42, curve ); d = max( d, 0.42 - 0.5 + max( abs( fract( q.x * 5.0 ) - 0.5 ), abs( fract( q.y * 5.0 ) - 0.5 ) ) - 0.38 );
          }
          float soft = fwidth( d ) + 0.012;
          float on = smoothstep( soft, -soft, d );
          eyeLine = mask.w < 2.5 ? smoothstep( 0.2 + soft, 0.2 - soft, d ) * ( 1.0 - on ) : 0.0;
          base = mix( base, vec3( 0.012, 0.012, 0.03 ), eyeLine );
          heat = mix( heat * ( 1.0 - eyeLine ), mix( vec3( 1.0 ), glowing, 0.35 + 0.65 * smoothstep( -0.25, 0.0, d ) ) * 2.3 * power, on );
          high *= 1.0 - on;
        }
        diffuseColor.rgb = base * vPaint.a;`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( vStuff.y / 255.0 + ( kind > 2.5 && kind < 3.5 ? ( noise3( vRest * 0.6 ) - 0.5 ) * 0.25 : 0.0 ), 0.06, 1.0 );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vStuff.x / 255.0;')
      .replace(
        '#include <normal_fragment_maps>',
        `
        // Tiny triangles along a seam can face the wrong way and would glint.
        { vec3 eye = normalize( vViewPosition ); normal = normalize( mix( eye, normal, smoothstep( -0.15, 0.03, dot( normal, eye ) ) ) ); }
        #ifdef FINE
        {
          vec3 dx = dFdx( - vViewPosition ), dy = dFdy( - vViewPosition );
          vec3 r1 = cross( dy, normal ), r2 = cross( normal, dx ); float det = dot( dx, r1 );
          float scale = length( dFdx( - vViewPosition ) ) / max( length( dFdx( vRest ) ), 0.0001 );
          vec2 dh = vec2( dFdx( high ), dFdy( high ) ) * scale;
          normal = normalize( abs( det ) * normal - sign( det ) * ( dh.x * r1 + dh.y * r2 ) );
        }
        #endif`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
        float facing = dot( normal, normalize( vViewPosition ) );
        float rim = pow( 1.0 - saturate( facing ), 3.0 ) * smoothstep( -0.02, 0.12, facing );
        totalEmissiveRadiance = heat + glowing * rim * 0.16 * power * vPaint.a + base * rim * 0.35;`,
      );
  };
  material.customProgramCacheKey = () => 'hero' + small;
  return { material, set };
}

/** Numbers in each frame before the bones: the place of the hips, and how far
 *  the lower foot is above the floor. */
const EXTRA = 4;
const clips = once(async (url): Promise<Clips> => {
  const { head, data, from } = await file(url);
  const row = EXTRA + head.bones.length * 3;
  return {
    fps: head.fps,
    bones: head.bones,
    clips: Object.fromEntries(
      Object.entries(head.clips as Record<string, { frames: number; offset: number; seat?: number }>).map(([name, c]) => [
        name,
        { frames: c.frames, seat: c.seat, data: new Int16Array(data, from + c.offset, c.frames * row) },
      ]),
    ),
  };
});
export const CLIPS = '/heroes/moves.bin';

/** Fetches a hero before they are needed, for a celebration for example. */
export const fetchHero = (look: Look, small = false) => Promise.all([model(`${HEROES[heroOf(look)].id} ${small ? 'small' : 'large'}`), clips(CLIPS)]);

// ------------------------------------------------------------------ Acting
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (k: number) => k * k * (3 - 2 * k);
const { sin, PI } = Math;

type Scene = { clip: string; at: number; loop?: boolean; face: Face; gaze?: [number, number]; key?: string };
const ARM = /Clavicle|Arm|Hand|Finger|Forearm/;
const JOY: Face = { smile: 1, open: 0.22, brow: 0.35 };
/** The recorded moves behind the eight choices in `HERO_MOVES`. */
const MOVE_CLIPS = ['combo', 'spin', 'flip', 'landing', 'power', 'kicks', 'taichi', 'victory'];
/** Over in a moment, so there is a pause before they are done again. */
const QUICK = ['spin', 'flip', 'landing', 'combo', 'power'];
/** These leave the picture when only the head and shoulders are shown. */
const WILD = ['spin', 'flip', 'landing', 'kicks'];

export function buildHero(look: Look, small = false): Rig {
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
  let m_: Model;
  let moves: Clips | null = null;
  let mesh: SkinnedMesh | null = null;
  let skin: Surface | null = null;
  /** For each recorded bone, the bone of this person. */
  let joints: Bone[] = [];
  let stand = 90;
  let size = 1;
  const named = (n: string) => bones.find((b) => b.name === 'Bip01_' + n)!;
  let neck: Bone;
  let headBone: Bone;
  let hip: Bone;
  let drapes: ReturnType<typeof hang>[] = [];
  let power: ReturnType<typeof energy> | null = null;
  let hands: Bone[] = [];
  /** Each leg from the hips down, with the heel and the ball of its foot. */
  let legs: { chain: Bone[]; under: [number, Vector3][] }[] = [];

  const rig: Rig = {
    root: holder,
    pose,
    human: true,
    limbs: { root, pivot, arms: [-1, 1].map((s) => ({ arm: new Group(), s })), feet: [new Group(), new Group()], eyes: [], shadow },
    ready: fetchHero(look, small).then(([m, c]) => {
      m_ = m;
      bones = m.bones.map((b) => {
        const bone = new Bone();
        bone.name = b.n;
        bone.position.set(...b.at);
        bone.quaternion.set(...b.q);
        return bone;
      });
      m.bones.forEach((b, i) => (b.p < 0 ? frame : bones[b.p]).add(bones[i]));
      skin = surface(m, look.h < COLOURS.length ? COLOURS[look.h].hex : null, small);
      mesh = new SkinnedMesh(m.geometry, skin.material);
      mesh.frustumCulled = false;
      mesh.morphTargetInfluences = FACES.map(() => 0);
      mesh.bind(new Skeleton(bones, m.inverses), new Matrix4());
      frame.add(mesh);
      size = TALL / Math.max(m.height, 165);
      frame.scale.setScalar(size);
      stand = m.bones.find((b) => b.p < 0)!.at[1];
      neck = named('Neck');
      headBone = named('Head');
      rig.limbs.head = headBone;
      hip = bones[m.bones.findIndex((b) => b.p < 0)];
      const rest = (b: Bone) => {
        const at = new Vector3();
        const q = new Quaternion();
        m.inverses[bones.indexOf(b)].clone().invert().decompose(at, q, new Vector3());
        return { at, q };
      };
      const chosen = look.h < COLOURS.length ? COLOURS[look.h].hex : null;
      drapes = m.cloth.map((d) => {
        const bone = bones.find((b) => b.name === d.bone)!;
        return hang(d, bone, rest(bone), frame, chosen);
      });
      hands = ['L_Finger2', 'R_Finger2'].map(named);
      legs = ['L', 'R'].map((s) => {
        const end = [named(s + '_Foot'), named(s + '_Toe0')];
        const chain: Bone[] = [];
        for (let b: Bone | null = end[1]; b && b !== hip; b = b.parent as Bone | null) chain.unshift(b);
        const under = end.map((b, i): [number, Vector3] => {
          const { at, q } = rest(b);
          return [chain.indexOf(b), new Vector3(0, m.soles - at.y, i ? 0 : -4).applyQuaternion(q.invert())];
        });
        return { chain, under };
      });
      if (look.a > 0) power = energy(holder, look.a, small);
      moves = c;
      joints = c.bones.map((n) => bones.find((b) => b.name === n)!);
      shown = new Float32Array(EXTRA + joints.length * 4);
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
    const c = moves!.clips[name] ?? moves!.clips.guard;
    const last = c.frames - 1;
    const f = loop ? (((t * moves!.fps) % last) + last) % last : Math.min(last, Math.max(0, t * moves!.fps));
    const a = Math.floor(f);
    const b = Math.min(last, a + 1);
    const k = f - a;
    const row = EXTRA + joints.length * 3;
    const d = c.data;
    for (let i = 0; i < EXTRA; i++) out[i] = (d[a * row + i] * (1 - k) + d[b * row + i] * k) / 10000;
    for (let j = 0; j < joints.length; j++) {
      const p = a * row + EXTRA + j * 3;
      const q = b * row + EXTRA + j * 3;
      const x = d[p] / 32767, y = d[p + 1] / 32767, z = d[p + 2] / 32767;
      const x2 = d[q] / 32767, y2 = d[q + 1] / 32767, z2 = d[q + 2] / 32767;
      const w = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z));
      const w2 = Math.sqrt(Math.max(0, 1 - x2 * x2 - y2 * y2 - z2 * z2));
      blend(out, EXTRA + j * 4, x, y, z, w, x2, y2, z2, w2, k);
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
  /** Ready to fight, or fists on hips with the cape in the wind. */
  const stance = [2, 5, 6, 9, 10, 12].includes(heroOf(look)) ? 'proud' : [1, 4, 13].includes(heroOf(look)) ? 'karate' : 'guard';
  const FIERCE: Face = { smile: 0.35, frown: 0.5 };
  /** A move, over and over, with a moment in the stance between quick ones. */
  function show(name: string, t: number, face: Face): Scene {
    if (!QUICK.includes(name)) return { clip: name, at: t, loop: true, face };
    const long = secs(name) + 0.75;
    const n = Math.floor(t / long);
    const at = t - n * long;
    return at < secs(name) - 0.05 ? { clip: name, at, face, key: name + n } : { clip: stance, at: t, loop: true, face };
  }
  function act(t: number, mood: Mood, enter: boolean, close: boolean): Scene {
    let move = MOVE_CLIPS[look.m] ?? 'combo';
    if (close && WILD.includes(move)) move = look.m % 2 ? 'victory' : 'combo';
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
        // Something spectacular first, and then their own move.
        const first = close ? 'cheer' : (['flip', 'spin'] as const)[(look.c + look.m) % 2];
        const one = secs(first) - 0.05;
        return t < one ? { clip: first, at: t, face: JOY } : show(first === move ? 'victory' : move, t - one, { smile: 1, brow: 0.2 });
      }
      case 'dance':
        return show(move, t + offset, { smile: 0.9, brow: 0.15 + 0.15 * sin(t * 2) });
      case 'run':
        return { clip: 'run', at: t, loop: true, face: { smile: 0.25, frown: 0.3 } };
      case 'sit':
        return { clip: 'sit', at: t, loop: true, face: JOY };
      case 'sad': {
        // Down for a moment, then up again and ready to go.
        const down = 1 - ease(clamp((t - 2.6) / 0.7));
        const face: Face = { sad: down, brow: 0.3 * down, smile: 0.45 * (1 - down) };
        const gaze: [number, number] = [0, -1.6 * down * clamp((t - 0.9) / 0.6)];
        return t < secs('sad') ? { clip: 'sad', at: t, face, gaze } : { clip: stance, at: t, loop: true, face, gaze };
      }
      default: {
        // Arrives from the sky and lands on one knee.
        if (enter && !close && t < secs('landing') - 0.4) return { clip: 'landing', at: t, face: FIERCE };
        const d = (t + offset) % 8;
        const n = Math.floor((t + offset) / 8);
        const quick = Math.min(3.4, secs(move)) - 0.05;
        if (t > 2.6 && d < quick) return { clip: move, at: d, face: FIERCE, key: move + n };
        return { clip: stance, at: t + offset, loop: true, face: { smile: 0.55, frown: 0.25 }, gaze: [sin(t * 0.5 + offset) * 0.3, 0] };
      }
    }
  }
  const STILL: Record<Mood, [string, number]> = {
    idle: [stance, 0.3], dance: ['victory', 0.62], cheer: ['victory', 0.62], think: ['think', 0.5], nervous: ['nervous', 0.5],
    hope: ['hope', 0.5], sad: ['sad', 0.5], run: ['run', 0.3], sit: ['sit', 0],
  };

  const leg = new Quaternion();
  const foot = new Vector3();
  const sole = new Vector3();
  /** How far the lower foot is below the hips, for legs of any length. */
  function reach() {
    let low = Infinity;
    for (const { chain, under } of legs) {
      leg.copy(hip.quaternion);
      foot.set(0, 0, 0);
      chain.forEach((b, i) => {
        foot.add(sole.copy(b.position).applyQuaternion(leg));
        leg.multiply(b.quaternion);
        for (const [n, at] of under) if (n === i) low = Math.min(low, foot.y + sole.copy(at).applyQuaternion(leg).y);
      });
    }
    return low;
  }
  const palms = [new Vector3(), new Vector3()];
  let seated = 0;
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

  function pose(t: number, { mood, enter, still, gaze, heat = 0, close = false, tiny = false }: Acting) {
    if (moves && mesh) {
      const s: Scene = tiny && (still || !['sad', 'nervous', 'think'].includes(mood))
        ? { clip: 'proud', at: still ? 0.5 : t + offset, loop: true, face: { smile: 0.7, frown: 0.2 } }
        : still
        ? { clip: STILL[mood][0], at: STILL[mood][1] * secs(STILL[mood][0]), face: act(1, mood, false, close).face }
        : act(t, mood, enter, close);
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
          if (ARM.test(b.name)) for (let a = EXTRA + j * 4; a < EXTRA + 4 + j * 4; a++) shown[a] = other[a];
        });
      }
      const k = still ? 1 : ease(clamp((t - changed) / 0.32));
      if (k < 1) mixInto(shown, before, 1 - k);
      joints.forEach((b, j) => b.quaternion.fromArray(shown, EXTRA + j * 4));
      const seat = moves.clips[s.clip]?.seat ?? 0;
      seated = still || fresh ? seat : seated + (seat - seated) * 0.2;
      const onFeet = shown[3] * stand - reach();
      hip.position.set(shown[0] * stand, onFeet + (shown[1] * stand - onFeet) * seated, shown[2] * stand);

      const [gx, gy] = still ? [0, 0] : gaze ?? s.gaze ?? [0, 0];
      const quick = still || fresh ? 1 : 0.16;
      eyesOn[0] += (gx - eyesOn[0]) * quick;
      eyesOn[1] += (gy - eyesOn[1]) * quick;
      look_(neck, eyesOn[0] * 0.18, eyesOn[1] * 0.12);
      look_(headBone, eyesOn[0] * 0.26, eyesOn[1] * 0.16);

      const beat = (t + offset) % 3.7;
      const shut = !still && beat > 3.52 ? sin(((beat - 3.52) / 0.18) * PI) : 0;
      FACES.forEach((f, i) => {
        // Seen from the back of a classroom, a real smile needs help.
        const want = (s.face[f] ?? 0) * (f === 'smile' ? 1.9 : f === 'sad' ? 1.5 : f === 'open' ? 1.6 : 1);
        face[f] = (face[f] ?? 0) + (want - (face[f] ?? 0)) * (still || fresh ? 1 : 0.2);
        mesh!.morphTargetInfluences![i] = f === 'blink' ? shut : face[f];
      });
      // The mask shows how its wearer feels.
      const { mask, gaze: aim, clock } = skin!.set;
      clock.value = still ? 1.3 : t + offset;
      const joy = clamp((face.smile ?? 0) * 0.6 - 0.35);
      mask.value.set(Math.max(0.04, (1 + (face.brow ?? 0) * 0.45 + (face.open ?? 0) * 0.3 - (face.frown ?? 0) * 0.35) * (1 - shut)), clamp(0.55 + (face.frown ?? 0) * 0.5 - (face.brow ?? 0) * 0.7 - (face.sad ?? 0) * 0.9 + 0.0), joy, m_.eyes);
      aim.value.set(eyesOn[0], eyesOn[1], 0, 0);
      fresh = false;
    }
    // Drops in from high above when joining.
    const drop = enter && !still ? clamp(t / 0.34) : 1;
    root.position.set(0, close ? (1 - drop * drop) * 2.2 : 0, 0);
    pivot.rotation.set(0, still ? -0.12 : 0, 0);
    shadow.scale.setScalar(0.62 * (0.4 + drop * 0.6) * (1 - 0.35 * clamp((shown[3] ?? 0) / 1.2)));
    if (mesh) {
      if (close) {
        // Keeps the head in the middle of a picture this small.
        holder.updateWorldMatrix(true, true);
        root.position.x -= holder.worldToLocal(headBone.getWorldPosition(axis)).x * (tiny ? 1 : 0.6);
      }
      const wind = mood === 'run' ? 1 : mood === 'cheer' ? 0.25 : 0.06;
      drapes.forEach((move) => move(t, wind, still));
      const force = mood === 'cheer' || key.startsWith('power') ? 1 : mood === 'dance' || heat > 0 || (enter && t > 0.3 && t < 1) ? 0.55 : mood === 'sad' ? 0 : 0.15;
      skin!.set.power.value = 0.85 + force * 0.75;
      if (power && !tiny) {
        holder.updateWorldMatrix(true, true);
        hands.forEach((b, i) => holder.worldToLocal(b.getWorldPosition(palms[i])));
        power(t, palms[0], palms[1], force, still);
      }
    }
    fire(t, heat, still, mood === 'cheer', close ? 1.25 : 0);
  }
  function mixInto(out: Float32Array, from: Float32Array, k: number) {
    for (let i = 0; i < EXTRA; i++) out[i] += (from[i] - out[i]) * k;
    for (let i = EXTRA; i < out.length; i += 4)
      blend(out, i, out[i], out[i + 1], out[i + 2], out[i + 3], from[i], from[i + 1], from[i + 2], from[i + 3], k);
  }
  return rig;
}
