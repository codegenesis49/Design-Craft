// Brings the picture characters to life. Each one is a drawing that was given
// depth, a skeleton and a back by scripts/avatars, so it can turn, jump,
// run and somersault while every line stays as it was drawn.
import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  Group,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  SRGBColorSpace,
  ShaderMaterial,
  Skeleton,
  SkinnedMesh,
  TextureLoader,
  Vector3,
  Vector4,
  type Texture,
} from 'three';
import type { Acting, Mood, Rig } from './characters3d';
import { flames } from './flames3d';
import { flat, shape } from './kit3d';
import { AVATARS, avatarOf, type Look } from './look';
import { energy } from './powers3d';

const { sin, cos, abs, floor, PI, max, min } = Math;
const clamp = (v: number) => min(1, max(0, v));
const ease = (k: number) => k * k * (3 - 2 * k);
/** 0 to 1 while `t` goes from `a` to `b`. */
const span = (t: number, a: number, b: number) => ease(clamp((t - a) / (b - a)));
/** Up and down again between `a` and `b`. */
const arc = (t: number, a: number, b: number) => (t <= a || t >= b ? 0 : sin(((t - a) / (b - a)) * PI));

// ---------------------------------------------------------------- Fetching
type Head = {
  n: number;
  t: number;
  centre: number;
  ground: number;
  top: number;
  unit: number;
  bones: { n: string; p: number; x: number; y: number }[];
  free: string;
  bent: string;
  style: 'run' | 'slide' | 'stand' | 'hop' | 'skate';
  wing: boolean;
  fx: '' | 'glitch' | 'fire' | 'bolt' | 'orbit' | 'shield' | 'burst' | 'solar';
  eyes: [number, number, number, number][];
  glow: [number, number, number, number][];
  skin: [number, number, number][];
};
type Model = { head: Head; front: BufferGeometry; back: BufferGeometry; inverses: Matrix4[]; skins: [Texture, Texture]; light: Texture | null };
const DOTS = 640;

const kept = new Map<string, Promise<Model>>();
/** Remembers what was fetched, and forgets a failure so it can be tried again. */
export function fetchAvatar(id: string) {
  let p = kept.get(id);
  if (!p) {
    p = get(id);
    p.catch(() => kept.delete(id));
    kept.set(id, p);
  }
  return p;
}
async function picture(url: string) {
  const t = await new TextureLoader().loadAsync(url);
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return t;
}
async function get(id: string): Promise<Model> {
  const at = `/avatars/${id}`;
  const res = await fetch(`${at}.bin`);
  if (!res.ok) throw new Error(`${at} ${res.status}`);
  const data = await res.arrayBuffer();
  const size = new DataView(data).getUint32(0, true);
  const head: Head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size)));
  const { n, t, centre, ground, unit } = head;
  let from = 4 + size;
  const points = new Int16Array(data, from, n * 4);
  from += n * 8;
  const who = new Uint8Array(data, from, n * 4);
  from += n * 4;
  const much = new Uint8Array(data, from, n * 4);
  from += n * 4;
  // A ball moves by itself: no skin between it and the boot, or the boot would tear.
  const ball = head.bones.findIndex((b) => b.n === 'ball');
  const onBall = (i: number) => who[i * 4] === ball;
  const every = new Uint16Array(data.slice(from, from + t * 6));
  const faces = ball < 0 ? every : every.filter((_, i) => {
    const [a, b, c] = [0, 1, 2].map((k) => onBall(every[i - (i % 3) + k]));
    return a === b && b === c;
  });
  const uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) uv.set([points[i * 4] / DOTS, 1 - points[i * 4 + 1] / DOTS], i * 2);
  const share = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const sum = much[i * 4] + much[i * 4 + 1] + much[i * 4 + 2] + much[i * 4 + 3] || 1;
    for (let k = 0; k < 4; k++) share[i * 4 + k] = much[i * 4 + k] / sum;
  }
  const sheet = (side: 2 | 3) => {
    const g = new BufferGeometry();
    const spots = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) spots.set([(points[i * 4] - centre) * unit, (ground - points[i * 4 + 1]) * unit, (points[i * 4 + side] / 8) * unit], i * 3);
    g.setAttribute('position', new BufferAttribute(spots, 3));
    g.setAttribute('uv', new BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(who), 4));
    g.setAttribute('skinWeight', new BufferAttribute(share, 4));
    if (side === 2) g.setIndex(new BufferAttribute(faces, 1));
    else {
      const other = new Uint16Array(faces.length);
      for (let i = 0; i < faces.length; i += 3) other.set([faces[i], faces[i + 2], faces[i + 1]], i);
      g.setIndex(new BufferAttribute(other, 1));
    }
    g.computeVertexNormals();
    return g;
  };
  const [front, back, light] = await Promise.all([picture(`${at}.webp`), picture(`${at}b.webp`), head.fx ? picture(`${at}f.webp`) : null]);
  return {
    head,
    front: sheet(2),
    back: sheet(3),
    inverses: head.bones.map((b) => new Matrix4().makeTranslation(-(b.x - centre) * unit, -(ground - b.y) * unit, 0)),
    skins: [front, back],
    light,
  };
}

// ---------------------------------------------------------------- Paint
/** The drawing as it is, with a little light that follows its shape, and eyelids. */
function paint(m: Model, side: 0 | 1) {
  const eyes = side ? [] : m.head.eyes;
  const glow = side ? [] : m.head.glow;
  const set = { shut: { value: 0 }, power: { value: 0 }, clock: { value: 0 } };
  const material = new MeshBasicMaterial({
    map: m.skins[side],
    side: DoubleSide,
    alphaTest: 0.45,
    // Soft edges. Mixed with what is behind, or a half covered dot would shine
    // through a see-through canvas as a pale line.
    alphaToCoverage: true,
    premultipliedAlpha: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
  const spot = ([x, y, rx, ry]: number[]) => new Vector4(x / DOTS, 1 - y / DOTS, rx / DOTS, ry / DOTS);
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, set, {
      eyes: { value: eyes.map(spot) },
      lids: { value: m.head.skin.map((c) => new Color().setRGB(...c, SRGBColorSpace)) },
      lamps: { value: glow.map(spot) },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTurn;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvTurn = normalize(transformedNormal);');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTurn;
        uniform float shut; uniform float power; uniform float clock;
        ${eyes.length ? `uniform vec4 eyes[${eyes.length}]; uniform vec3 lids[${eyes.length}];` : ''}
        ${glow.length ? `uniform vec4 lamps[${glow.length}];` : ''}`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        ${eyes.length ? `for (int i = 0; i < ${eyes.length}; i++) {
          vec2 e = (vMapUv - eyes[i].xy) / eyes[i].zw;
          float in_ = 1. - smoothstep(.86, 1.12, length(e));
          float edge = 1.05 - 2.1 * shut + .18 * e.x * e.x;
          float lid = smoothstep(edge - .1, edge + .1, e.y) * in_ * step(.01, shut);
          float lash = in_ * smoothstep(.3, .05, abs(e.y - edge)) * step(.35, shut);
          diffuseColor.rgb = mix(diffuseColor.rgb, lids[i], lid);
          diffuseColor.rgb = mix(diffuseColor.rgb, lids[i] * .12, lash);
        }` : ''}
        ${glow.length ? `for (int i = 0; i < ${glow.length}; i++) {
          vec2 e = (vMapUv - lamps[i].xy) / (lamps[i].zw * 1.5);
          float lit = max(diffuseColor.b, diffuseColor.g);
          diffuseColor.rgb *= 1. + (.35 + power) * (.5 + .5 * sin(clock * 3.)) * smoothstep(1., .3, length(e)) * smoothstep(.25, .6, lit);
        }` : ''}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 turned = normalize(vTurn) * (gl_FrontFacing ? 1. : -1.);
        outgoingLight *= 1. + .2 * (dot(turned, normalize(vec3(-.35, .55, .8))) - .8);
        if (gl_FrontFacing) outgoingLight += vec3(.5, .62, 1.) * .22 * pow(1. - clamp(turned.z, 0., 1.), 3.);
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `avatar ${eyes.length} ${glow.length}`;
  return { material, set };
}

const LIGHTS = ['glitch', 'fire', 'bolt', 'orbit', 'shield', 'burst', 'solar'];
/** Fire, lightning and the rest of the light round a character. */
function aura(m: Model) {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: { map: { value: m.light }, t: { value: 0 }, k: { value: 0 }, away: { value: 0 }, figure: { value: m.skins[0] } },
    defines: { KIND: LIGHTS.indexOf(m.head.fx) },
    vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform sampler2D map; uniform float t; uniform float k; uniform float away; uniform sampler2D figure; varying vec2 at;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec2 p = at; float bright = 1.; float seen = 1.;
        #if KIND == 0
          float row = floor(at.y * 26.); float beat = floor(t * 9.);
          p.x += (h(vec2(row, beat)) - .5) * .05 * step(.62, h(vec2(row + 7., beat)));
          p.y += sin(t * 1.7 + at.x * 30.) * .008; bright = 1.1 + .4 * h(vec2(row, beat + 3.));
        #elif KIND == 1
          float up = smoothstep(.04, .5, at.y);
          p.x += (n(vec2(at.x * 9., at.y * 7. - t * 2.6)) - .5) * .075 * up;
          p.y += (n(vec2(at.x * 11. + 4., at.y * 6. - t * 3.1)) - .55) * .085 * up;
          bright = .95 + .5 * n(vec2(at.x * 6., at.y * 6. - t * 3.));
        #elif KIND == 2
          float beat = floor(t * 13.);
          p += (vec2(n(vec2(at.y * 18., beat)), n(vec2(at.x * 18., beat + 9.))) - .5) * .034;
          bright = .8 + .9 * step(.45, h(vec2(beat, 2.))) ; seen = .72 + .28 * h(vec2(beat, 5.));
        #elif KIND == 3
          float run = fract(at.x * .9 + at.y * .5 - t * .55);
          p.y += sin(t * 2.2 + at.x * 7.) * .008; bright = .85 + 1.2 * smoothstep(.75, 1., run);
        #elif KIND == 4
          float ring = length((at - vec2(.5, .56)) * vec2(1., 1.05));
          bright = .85 + .7 * smoothstep(.09, 0., abs(ring - fract(t * .38) * .62)) + .12 * sin(t * 2.);
          seen = .9;
        #elif KIND == 5
          vec2 o = at - vec2(.5, .06); float beat = fract(t * .8);
          p = vec2(.5, .06) + o * (1.05 - .09 * sin(t * 5.) * n(at * 9. + t));
          bright = .9 + .9 * smoothstep(.12, 0., abs(length(o) - beat * .75));
        #else
          p.y -= sin(t * 2.) * .014; bright = 1. + .3 * sin(t * 3.);
        #endif
        vec4 c = texture2D(map, p);
        // The dull patch behind the figure is only for filling in while they stand there.
        seen *= 1. - away * texture2D(figure, at).a * (1. - smoothstep(.7, 1., max(c.r, max(c.g, c.b))));
        gl_FragColor = vec4(c.rgb * (bright + k * .5), c.a * seen);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(DOTS * m.head.unit, DOTS * m.head.unit), material);
  mesh.position.set((DOTS / 2 - m.head.centre) * m.head.unit, (m.head.ground - DOTS / 2) * m.head.unit, -0.32);
  return { mesh, draw: (t: number, k: number, away: number) => void ((material.uniforms.t.value = t), (material.uniforms.k.value = k), (material.uniforms.away.value = away)) };
}

// ---------------------------------------------------------------- Movement
/** Everything a movement can change. All are 0 in the drawing's own pose. */
const PARTS = [
  'x', 'y', 'turn', 'flip', 'roll', // the whole body
  'sway', 'bow', 'twist', // the back
  'tilt', 'nod', 'face', // the head
  'lOut', 'lFwd', 'lBend', 'rOut', 'rFwd', 'rBend', // the arms
  'lLift', 'lKnee', 'lWide', 'rLift', 'rKnee', 'rWide', // the legs
  'straight', // 1: bent legs are let down
  'power', 'flap',
] as const;
type Part = (typeof PARTS)[number];
type Pose = Record<Part, number>;
const rest = () => Object.fromEntries(PARTS.map((p) => [p, 0])) as Pose;

/** One foot, then the other. `s` counts steps in half turns. */
function step(p: Pose, s: number, much: number) {
  const l = sin(s);
  p.lLift += max(0, l) * much;
  p.lKnee += max(0, l) * much * 1.25;
  p.rLift += max(0, -l) * much;
  p.rKnee += max(0, -l) * much * 1.25;
}
const BEAT = PI * 2 * 1.05;
/** Knees bent before a jump and after a landing. */
const crouch = (n: number, from: number, to: number) => arc(n, from, to) * 0.6;
/** A chest that rises and falls. */
const breath = (t: number) => (1 + sin(t)) * 0.008;

/**
 * The eight moves in `AVATAR_MOVES`, each over and over.
 *
 * An avatar is a drawing with a little depth, so it only keeps its proportions
 * while it faces us. Nothing is ever scaled. Turns that last stay under about
 * 15 degrees, and legs, back and head move across the picture rather than into
 * it. The somersault goes over sideways, and a spin hurries past the thin side.
 */
const MOVES: ((p: Pose, t: number, dir: number) => void)[] = [
  // Groove
  (p, t) => {
    const b = t * BEAT;
    const s = sin(b);
    p.y = abs(cos(b)) * 0.1;
    p.x = s * 0.15;
    p.sway = -s * 0.13;
    p.tilt = s * 0.18;
    p.roll = s * 0.05;
    p.turn = s * 0.16;
    p.nod = sin(b * 2) * 0.07;
    p.lWide = max(0, s) * 0.12;
    p.rWide = max(0, -s) * 0.12;
    step(p, b, 0.45);
    p.lOut = p.rOut = 0.25 + sin(b * 2) * 0.25;
    p.lBend = p.rBend = sin(b * 2) * 0.35;
  },
  // Spin
  (p, t, dir) => {
    const n = t % 2.6;
    const k = span(n, 0.3, 1.35);
    MOVES[0](p, t, dir);
    const calm = 1 - span(n, 0.1, 0.3) + span(n, 1.4, 1.7);
    for (const q of PARTS) p[q] *= calm;
    const round = k * PI * 4;
    p.turn += (round - 0.42 * sin(round * 2)) * dir;
    p.y += arc(n, 0.3, 1.35) * 0.35;
    p.lOut += arc(n, 0.25, 1.4) * 0.6;
    p.rOut += arc(n, 0.25, 1.4) * 0.6;
    p.lLift += arc(n, 0.3, 1.3) * 0.5;
    p.lKnee += arc(n, 0.3, 1.3) * 0.9 + crouch(n, 0, 0.35) + crouch(n, 1.3, 1.65);
    p.rKnee += crouch(n, 0, 0.35) + crouch(n, 1.3, 1.65);
    p.straight = arc(n, 0.3, 1.3);
  },
  // Flip: over sideways, so the whole figure is seen all the way round
  (p, t, dir) => {
    const n = t % 2.7;
    if (n > 1.45) MOVES[0](p, t, 1);
    const k = span(n, 1.45, 1.75);
    if (n > 1.45) for (const q of PARTS) p[q] *= k;
    p.y += arc(n, 0.36, 1.16) * 1.05;
    p.flip = -span(n, 0.42, 1.12) * PI * 2 * dir;
    const tuck = arc(n, 0.45, 1.1);
    const bend = crouch(n, 0, 0.42) + crouch(n, 1.12, 1.5);
    p.lLift += tuck * 0.35 + bend * 0.5;
    p.rLift += tuck * 0.35 + bend * 0.5;
    p.lKnee += tuck * 0.5 + bend;
    p.rKnee += tuck * 0.5 + bend;
    p.lWide += tuck * 0.2;
    p.rWide += tuck * 0.2;
    p.lOut += arc(n, 0.1, 1.2) * 0.7;
    p.rOut += arc(n, 0.1, 1.2) * 0.7;
  },
  // Shuffle: running on the spot from side to side
  (p, t) => {
    const b = t * BEAT * 1.35;
    p.x = sin(b / 4) * 0.42;
    p.turn = cos(b / 4) * 0.2;
    p.roll = -cos(b / 4) * 0.13;
    p.y = abs(cos(b)) * 0.15;
    p.sway = -cos(b / 4) * 0.1;
    p.tilt = cos(b / 4) * 0.12;
    p.nod = sin(b * 2) * 0.08;
    step(p, b, 0.5);
    p.lWide = max(0, sin(b)) * 0.3;
    p.rWide = max(0, -sin(b)) * 0.3;
    p.lFwd = sin(b) * 0.7;
    p.rFwd = -sin(b) * 0.7;
    p.lOut = p.rOut = 0.2;
    p.straight = 0.6;
  },
  // Star jump
  (p, t) => {
    const n = (t * 1.25) % 1;
    const up = arc(n, 0.18, 0.86);
    p.y = up * 0.72;
    p.lKnee = p.rKnee = crouch(n, 0, 0.24) + crouch(n, 0.82, 1);
    p.lLift = p.rLift = p.lKnee * 0.5;
    p.lWide = p.rWide = up * 0.42;
    p.lOut = p.rOut = up * 1.15;
    p.lBend = p.rBend = up * 0.3;
    p.nod = -up * 0.12;
    p.turn = sin(t * 0.9) * 0.18;
    p.straight = up;
  },
  // Headbang
  (p, t) => {
    const b = t * BEAT * 1.15;
    const s = max(0, sin(b));
    const side = sin(b / 2) > 0 ? 1 : -1;
    p.nod = s * 0.2 - max(0, -sin(b)) * 0.1;
    p.tilt = side * s * 0.38;
    p.sway = side * s * 0.14;
    p.roll = side * s * 0.05;
    p.y = max(0, -sin(b)) * 0.05;
    p.turn = sin(b / 4) * 0.16;
    p.lKnee = p.rKnee = s * 0.4;
    p.lLift = p.rLift = s * 0.25;
    p.lOut = p.rOut = 0.2 + s * 0.4;
    p.rBend = p.lBend = s * 0.6;
  },
  // Moonwalk
  (p, t) => {
    const n = (t / 3.4) % 1;
    const way = n < 0.5 ? 1 : -1;
    const k = (n % 0.5) * 2;
    p.x = way * (0.55 - ease(k) * 1.1);
    const lean = way * span(k, 0, 0.12) * (1 - span(k, 0.88, 1));
    p.turn = lean * 0.24;
    p.roll = lean * 0.13;
    p.tilt = -lean * 0.16;
    p.nod = 0.06;
    const b = t * BEAT;
    // One foot slides out along the floor while the other stands on its toes.
    p.lWide = sin(b) * 0.2 - lean * 0.08;
    p.rWide = -sin(b) * 0.2 + lean * 0.08;
    p.lKnee = max(0, sin(b)) * 0.5;
    p.rKnee = max(0, -sin(b)) * 0.5;
    p.lLift = max(0, sin(b)) * 0.3;
    p.rLift = max(0, -sin(b)) * 0.3;
    p.sway = sin(b) * 0.05;
    p.lFwd = sin(b) * 0.5;
    p.rFwd = -sin(b) * 0.5;
    p.straight = 0.7;
  },
  // Power up
  (p, t) => {
    const n = t % 2.8;
    const charge = span(n, 0, 0.9) * (1 - span(n, 0.95, 1.08));
    const burst = span(n, 0.95, 1.12) * (1 - span(n, 2.2, 2.7));
    const shiver = sin(t * 55) * 0.012;
    p.bow = 0.12 * charge - 0.06 * burst;
    p.nod = 0.16 * charge - 0.12 * burst;
    p.x = shiver * (charge + burst * 0.5);
    p.y = burst * (0.32 + sin(t * 4) * 0.05);
    p.lOut = p.rOut = -0.2 * charge + 0.95 * burst;
    p.lWide = p.rWide = 0.18 * burst;
    p.turn = sin(t * 2) * 0.15 * burst;
    p.lLift = p.rLift = 0.35 * charge;
    p.lKnee = p.rKnee = 0.6 * charge;
    p.power = charge * 0.6 + burst;
  },
];
/** A running stride. `t` is in the time of the race, about three steps a second. */
function stride(p: Pose, t: number) {
  const b = (t / 0.667) * PI * 2;
  const s = sin(b);
  step(p, b, 0.72);
  // The leg on the ground pushes back.
  p.lLift -= max(0, -s) * 0.45;
  p.rLift -= max(0, s) * 0.45;
  p.lKnee += max(0, -cos(b)) * max(0, -s) * 0.5;
  p.rKnee += max(0, cos(b)) * max(0, s) * 0.5;
  p.y = abs(cos(b)) * 0.16;
  p.bow = 0.1;
  p.twist = s * 0.12;
  p.sway = s * 0.09;
  p.roll = -s * 0.05;
  p.tilt = -s * 0.07;
  p.lFwd = -s * 0.95;
  p.rFwd = s * 0.95;
  p.lOut = p.rOut = 0.12;
  p.straight = 1;
}

/** How each mood looks at time `t`. */
function act(p: Pose, t: number, mood: Mood, look: Look, offset: number, dir: number): string {
  const move = look.m % MOVES.length;
  switch (mood) {
    case 'dance':
      MOVES[move](p, t + offset, dir);
      return 'dance' + move;
    case 'cheer': {
      const first = (look.c + move) % 2 ? 2 : 1;
      const long = first === 2 ? 1.45 : 1.6;
      if (t < long) {
        MOVES[first](p, t, dir);
        p.power = 1;
        return 'first';
      }
      MOVES[move === first ? 4 : move](p, t - long, dir);
      p.power = max(p.power, 0.6);
      return 'cheer';
    }
    case 'run':
      stride(p, t);
      return 'run';
    case 'sit':
      p.lLift = p.rLift = 0.6;
      p.lKnee = p.rKnee = 0.75;
      p.lWide = p.rWide = 0.3;
      p.bow = 0.05 + sin(t * 6) * 0.05;
      p.nod = sin(t * 6) * 0.12 - 0.08;
      p.lOut = p.rOut = 0.6 + sin(t * 9) * 0.4;
      p.sway = sin(t * 3) * 0.1;
      p.power = 0.4;
      return 'sit';
    case 'think': {
      const n = t % 6;
      const side = n < 3 ? 1 : -1;
      p.tilt = -side * 0.17;
      p.face = side * 0.16;
      p.turn = side * 0.12;
      p.nod = -0.1 + sin(t * 1.4) * 0.05;
      p.sway = side * 0.04;
      p.y = breath(t * 2);
      // A foot taps while thinking.
      const tap = max(0, sin(t * 8)) * (n % 3 > 1.2 ? 1 : 0);
      if (side > 0) p.rLift = tap * 0.16;
      else p.lLift = tap * 0.16;
      p.lBend = p.rBend = sin(t * 1.6) * 0.12;
      return 'think';
    }
    case 'nervous': {
      const shiver = sin(t * 42) * 0.012;
      p.x = shiver;
      p.lKnee = p.rKnee = 0.2;
      p.lLift = p.rLift = 0.1;
      p.bow = 0.06;
      p.face = sin(t * 4) > 0 ? 0.2 : -0.2;
      p.tilt = (sin(t * 4) > 0 ? 0.07 : -0.07) + shiver * 4;
      step(p, t * 13, 0.3);
      p.lOut = p.rOut = 0.15 + sin(t * 20) * 0.12;
      return 'nervous';
    }
    case 'hope':
      p.y = max(0, sin(t * 5)) * 0.07;
      p.lKnee = p.rKnee = max(0, -sin(t * 5)) * 0.25;
      p.lLift = p.rLift = p.lKnee * 0.5;
      p.nod = -0.1;
      p.tilt = sin(t * 2.5) * 0.12;
      p.turn = sin(t * 1.25) * 0.14;
      p.lOut = p.rOut = 0.1 + max(0, sin(t * 5)) * 0.25;
      return 'hope';
    case 'sad': {
      const down = span(t, 0, 0.5) * (1 - span(t, 2.7, 3.4));
      p.bow = 0.14 * down;
      p.nod = 0.2 * down;
      p.tilt = (0.24 + sin(t * 2.5) * 0.06) * down;
      p.sway = 0.08 * down;
      p.face = sin(t * 5) * 0.08 * down;
      p.lOut = p.rOut = -0.25 * down;
      p.lKnee = p.rKnee = 0.3 * down;
      p.lLift = p.rLift = 0.2 * down;
      if (down < 0.02) return act(p, t, 'idle', look, offset, dir);
      return 'sad';
    }
    default: {
      // Breathing, shifting weight, looking about; now and then a bit of a move.
      const b = t + offset;
      const d = b % 7;
      if (t > 2.2 && d < 2.4) {
        MOVES[move](p, d, dir);
        return 'show' + floor(b / 7);
      }
      p.y = breath(b * 2.3);
      p.sway = sin(b * 1.15) * 0.045;
      p.x = sin(b * 1.15) * 0.03;
      p.turn = sin(b * 0.8) * 0.16;
      p.face = sin(b * 0.55 + 1) * 0.12;
      p.tilt = sin(b * 0.9 + 2) * 0.08;
      p.nod = sin(b * 2.3 + 0.6) * 0.03;
      p.lOut = p.rOut = 0.06 + sin(b * 2.3) * 0.06;
      // Free hands wave hello.
      const wave = arc(d, 3.2, 5.6);
      p.lBend = p.rBend = sin(b * 11) * 0.42 * wave;
      return 'idle';
    }
  }
}

export function buildAvatar(look: Look, small = false): Rig {
  const holder = new Group();
  const root = new Group();
  const pivot = new Group();
  // Turns and somersaults go round the middle of the body.
  const middle = new Group();
  const frame = new Group();
  holder.add(root);
  root.add(pivot);
  pivot.add(middle);
  middle.add(frame);
  const shadow = new Mesh(shape('disc', () => new CircleGeometry(1, 32)), flat('#0b0726', 0.32));
  shadow.rotation.x = -PI / 2;
  shadow.position.y = 0.01;
  shadow.scale.setScalar(0.62);
  holder.add(shadow);
  const fire = flames(holder);

  let head: Head | null = null;
  let bones: Bone[] = [];
  let at: Record<string, Bone> = {};
  let skins: ReturnType<typeof paint>[] = [];
  let light: ReturnType<typeof aura> | null = null;
  let power: ReturnType<typeof energy> | null = null;
  let tails: { chain: Bone[]; kind: string; side: number; a: number; v: number }[] = [];
  /** How far each bent leg turns to hang straight down. */
  const down = { l: [0, 0], r: [0, 0] };
  /** From the hip to the sole of each foot, in the drawing. */
  let feet: { s: 'l' | 'r'; bones: Bone[]; under: Vector3 }[] = [];
  const MIDDLE = 1.3;
  middle.position.y = MIDDLE;

  const rig: Rig = {
    root: holder,
    pose,
    human: true,
    limbs: { root, pivot, arms: [-1, 1].map((s) => ({ arm: new Group(), s })), feet: [new Group(), new Group()], eyes: [], shadow },
    ready: fetchAvatar(AVATARS[avatarOf(look)].id).then((m) => {
      head = m.head;
      const { unit, centre, ground } = head;
      bones = head.bones.map((b) => {
        const bone = new Bone();
        const up = b.p < 0 ? null : head!.bones[b.p];
        bone.name = b.n;
        bone.position.set((b.x - (up ? up.x : centre)) * unit, ((up ? up.y : ground) - b.y) * unit, 0);
        return bone;
      });
      head.bones.forEach((b, i) => (b.p < 0 ? frame : bones[b.p]).add(bones[i]));
      at = Object.fromEntries(bones.map((b) => [b.name, b]));
      const skeleton = new Skeleton(bones, m.inverses);
      skins = ([0, 1] as const).map((side) => {
        const p = paint(m, side);
        const mesh = new SkinnedMesh(side ? m.back : m.front, p.material);
        mesh.frustumCulled = false;
        mesh.bind(skeleton, new Matrix4());
        frame.add(mesh);
        return p;
      });
      frame.position.y = -MIDDLE;
      rig.limbs.head = at.head;
      const where = (n: string) => head!.bones.find((b) => b.n === n)!;
      for (const s of ['l', 'r'] as const) {
        const [a, b, c] = ['thigh', 'shin', 'foot'].map((n) => where(s + n));
        const hang = (p: typeof a, q: typeof a) => Math.atan2(q.x - p.x, q.y - p.y);
        if (head.bent.includes(s)) {
          const thigh = hang(a, b);
          down[s] = [-thigh, thigh - hang(b, c)];
        }
        feet.push({ s, bones: [at[s + 'thigh'], at[s + 'shin'], at[s + 'foot']], under: new Vector3(0, -min(ground - c.y, head.bent.includes(s) ? 40 : 999) * unit, 0) });
      }
      const chains = new Map<string, Bone[]>();
      for (const b of bones) {
        const [, kind] = /^((?:hair|coat|wings)\d)\d$/.exec(b.name) ?? [];
        if (kind) chains.set(kind, [...(chains.get(kind) ?? []), b]);
      }
      tails = [...chains].map(([name, chain]) => ({ chain, kind: name.slice(0, -1), side: where(chain[0].name).x < centre ? -1 : 1, a: 0, v: 0 }));
      if (m.light) {
        light = aura(m);
        root.add(light.mesh);
      }
      if (look.a > 0) power = energy(holder, look.a, small);
    }),
  };
  // Failing to fetch is for the caller to deal with, not the console.
  rig.ready!.catch(() => undefined);

  let shown = rest();
  let before = rest();
  let key = '';
  let changed = -9;
  let fresh = true;
  let last = 0;
  // Neighbours should not breathe in step.
  const offset = ((look.c * 7 + look.h * 3 + look.m * 5) % 17) * 0.41;
  const dir = look.c % 2 ? 1 : -1;
  const hands = [new Vector3(), new Vector3()];
  const lowest = new Vector3();
  const was = { x: 0, y: 0, turn: 0 };

  function pose(t: number, { mood, enter, still, gaze, heat = 0 }: Acting) {
    const drop = enter && !still ? clamp(t / 0.34) : 1;
    root.position.set(0, 0, 0);
    if (!head) return;
    const p = rest();
    const now = still ? 'still' + mood : act(p, t, mood, look, offset, dir);
    if (still) {
      // One good moment for a picture that does not move.
      if (mood === 'cheer' || mood === 'dance') Object.assign(p, { y: 0.12, tilt: 0.08, lWide: 0.1, rWide: 0.1, power: 1 });
      else if (mood === 'sad') Object.assign(p, { bow: 0.14, nod: 0.2, tilt: 0.24 });
      else if (mood === 'sit' || mood === 'run') act(p, 0.12, mood, look, 0, dir);
    }
    if (enter && !still && t < 0.95) {
      // Lands with bent knees and springs up.
      const land = arc(t, 0.3, 0.72);
      p.lLift += land * 0.42;
      p.rLift += land * 0.42;
      p.lKnee += land * 0.75;
      p.rKnee += land * 0.75;
      p.lOut += land * 0.7;
      p.rOut += land * 0.7;
      p.y += (1 - drop * drop) * 2.6 + arc(t, 0.68, 0.92) * 0.08;
    }
    if (gaze && !still) {
      p.face += gaze[0] * 0.16;
      p.turn += gaze[0] * 0.13;
      p.tilt -= gaze[0] * 0.08;
      p.nod -= gaze[1] * 0.1;
    }
    if (now !== key || t < changed) {
      before = { ...shown };
      // Whole turns are not worth unwinding.
      before.turn -= Math.round((before.turn - p.turn) / (PI * 2)) * PI * 2;
      before.flip -= Math.round((before.flip - p.flip) / (PI * 2)) * PI * 2;
      key = now;
      changed = fresh ? -9 : t;
    }
    const k = still || fresh ? 1 : span(t, changed, changed + 0.26);
    if (k < 1) for (const q of PARTS) p[q] = before[q] + (p[q] - before[q]) * k;
    shown = p;

    const { style, free, wing } = head;
    const stuck = style === 'slide' || style === 'skate' || style === 'stand' || style === 'hop';
    if (stuck) {
      // Those who kneel, skate or stand on one limb keep that and hop instead.
      const go = mood === 'run' ? 1 : 0;
      if (style !== 'skate' || !go) p.y += (max(p.lLift, p.rLift) * (style === 'slide' ? 0.05 : 0.16)) * (go || 0.7);
      if (style === 'skate') {
        p.roll += sin(t * 5) * 0.12 * go + p.sway * 0.8;
      }
      if (style === 'slide') p.roll += sin(t * 7) * 0.05 * go;
      if (style === 'hop' || style === 'stand') p.roll += p.sway * 1.2 + sin(t * 9.4) * 0.07 * go;
      p.lLift *= 0.12;
      p.lKnee *= 0.12;
      p.lWide *= 0.15;
      const loose = style === 'hop' || style === 'stand' ? 1 : 0.12;
      p.rLift *= loose * 0.7;
      p.rKnee *= loose * 0.7;
      p.rWide *= loose;
      p.straight = 0;
    }

    // A leg that is drawn bent is only let down to run.
    if (mood !== 'run') p.straight = 0;
    if (head.fx === 'fire' && mood !== 'run') {
      // This foot rests on the ball.
      p.rLift = p.rKnee = p.rWide = 0;
      p.lLift *= 0.3;
      p.lKnee *= 0.3;
      p.lWide *= 0.3;
    }

    // ---- The skeleton
    const { hips, spine, chest, head: skull } = at;
    const turn = (b: Bone | undefined, x: number, y: number, z: number) => b?.rotation.set(x, y, z);
    turn(hips, p.bow * 0.15, 0, 0);
    turn(spine, p.bow * 0.45, p.twist * 0.5, p.sway * 0.5);
    turn(chest, p.bow * 0.4, p.twist * 0.5, p.sway * 0.5);
    turn(skull, p.nod - p.bow * 0.35, p.face - p.twist * 0.6, p.tilt - p.sway * 0.5);
    for (const s of ['l', 'r'] as const) {
      const out = s === 'l' ? -1 : 1;
      const f = free.includes(s);
      // Arms in pockets or folded can only shrug; free ones do as they like.
      const m = f ? 1 : 0.17;
      const flap = wing ? 0.35 + 0.65 * abs(p.lOut) + (p.y > 0.1 || mood === 'run' ? 1 : 0) : 0;
      turn(at[s + 'arm'], -p[`${s}Fwd`] * (f ? 0.75 : 0.22), wing ? -out * sin(t * (4 + flap * 9)) * 0.35 * flap : 0, out * p[`${s}Out`] * m * (wing ? 0.45 : f ? 0.55 : 1));
      turn(at[s + 'fore'], -p[`${s}Fwd`] * (f ? 0.4 : 0), 0, out * p[`${s}Bend`] * m * 0.8);
      turn(at[s + 'hand'], 0, 0, out * p[`${s}Bend`] * m * 0.5);
      const [a, b] = down[s];
      turn(at[s + 'thigh'], -p[`${s}Lift`], 0, out * p[`${s}Wide`] + a * p.straight);
      turn(at[s + 'shin'], p[`${s}Knee`], 0, b * p.straight);
      turn(at[s + 'foot'], p[`${s}Lift`] * 0.45 - p[`${s}Knee`] * 0.35, 0, -(a + b) * p.straight - out * p[`${s}Wide`] * 0.6);
    }
    // ---- What hangs loose follows a moment later
    const dt = still || fresh ? 0 : min(0.05, max(0, t - last));
    const vx = dt ? (p.x - was.x) / dt : 0;
    const vy = dt ? (p.y - was.y) / dt : 0;
    const vt = dt ? (p.turn - was.turn) / dt : 0;
    Object.assign(was, { x: p.x, y: p.y, turn: p.turn });
    last = t;
    const wind = mood === 'run' ? 0.5 : 0;
    for (const c of tails) {
      const lift = max(-0.9, min(0.9, -vy * 0.16 + abs(vt) * 0.05 + wind * 0.5));
      const aim = max(-0.8, min(0.8, -vx * 0.3)) - c.side * -lift;
      c.v += (aim - c.a) * 90 * dt - c.v * 7 * dt;
      c.a += c.v * dt;
      c.chain.forEach((b, i) => {
        const wave = sin(t * (wind ? 9 : 2.6) - i * 0.9 + c.side) * (0.035 + wind * 0.1) * (i + 1);
        if (c.kind === 'wings') {
          const fast = 3 + (abs(vy) > 0.3 || mood === 'run' || mood === 'cheer' ? 12 : 0);
          b.rotation.set(0, i ? 0 : c.side * (0.15 + sin(t * fast) * 0.5), i ? 0 : c.side * sin(t * fast) * 0.12);
        } else b.rotation.set(wind * (c.kind === 'coat' ? 0.35 : 0.2), 0, still ? 0 : (c.a + wave) / (i ? 1.6 : 1.2));
      });
    }

    // ---- The whole body
    // Never scaled: the knees and the way up and down carry the bounce.
    middle.rotation.set(0, p.turn, p.roll + p.flip, 'YXZ');
    // Feet stay on the ground whatever the legs do.
    let low = 0;
    if (!stuck) {
      low = Infinity;
      for (const f of feet) {
        const [a, b, c] = f.bones;
        lowest.copy(f.under).applyEuler(c.rotation).add(c.position).applyEuler(b.rotation).add(b.position).applyEuler(a.rotation).add(a.position).applyEuler(hips.rotation);
        low = min(low, lowest.y + hips.position.y);
      }
    }
    const flying = abs(p.flip) > 0.01 || mood === 'sit' ? 0 : 1;
    frame.position.y = -MIDDLE;
    middle.position.set(p.x, MIDDLE + p.y - low * flying, 0);
    if (at.ball && head.fx === 'fire') {
      // The ball rolls ahead when running and bounces when celebrating.
      at.ball.rotation.set(0, 0, mood === 'run' ? t * 9 : 0);
      const b = head.bones.find((q) => q.n === 'ball')!;
      at.ball.position.set((b.x - head.centre) * head.unit, (head.ground - b.y) * head.unit + (mood === 'run' ? abs(sin(t * 5)) * 0.12 : 0) + p.y * 0.4, mood === 'run' ? 0.55 : 0);
    } else if (at.ball && !still) at.ball.rotation.set(0, sin(t * 1.3) * 0.5, sin(t * 2) * 0.12);

    // ---- Eyes
    const beat = (t + offset) % 3.4;
    const blink = still ? 0 : beat > 3.22 ? sin(((beat - 3.22) / 0.18) * PI) : 0;
    const droop = mood === 'sad' && !still ? 0.45 * span(t, 0, 0.5) * (1 - span(t, 2.7, 3.2)) : 0;
    for (const { set } of skins) {
      set.shut.value = max(blink, droop);
      set.power.value = p.power;
      set.clock.value = t + offset;
    }

    // ---- Light
    const high = middle.position.y - MIDDLE;
    shadow.position.x = p.x;
    shadow.scale.setScalar(max(0.25, 0.64 * (0.4 + drop * 0.6) * (1 - 0.3 * clamp(high))));
    if (light) {
      light.draw(still ? 1.3 : t + offset, p.power, clamp(high * 2.5));
      light.mesh.position.x = (DOTS / 2 - head.centre) * head.unit + p.x * 0.8;
      light.mesh.position.y = (head.ground - DOTS / 2) * head.unit + (head.fx === 'solar' || head.fx === 'orbit' || head.fx === 'shield' ? max(0, high) : max(0, high) * 0.35);
    }
    if (power) {
      holder.updateWorldMatrix(true, true);
      holder.worldToLocal(at.lhand.getWorldPosition(hands[0]));
      holder.worldToLocal(at.rhand.getWorldPosition(hands[1]));
      power(t, hands[0], hands[1], p.power || (mood === 'dance' || heat > 0 ? 0.5 : mood === 'sad' ? 0 : 0.18), still);
    }
    fire(t, heat, still, mood === 'cheer', 0);
    fresh = false;
  }
  return rig;
}
