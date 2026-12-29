// Draws a run of Cache Dash with three.js. The track is a giant circuit board:
// chips, capacitors and memory sticks in the park, server racks at night, then
// platforms above the clouds. Everything is modelled here in code; there are
// no model, texture or font files.
import {
  AmbientLight,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Euler,
  Fog,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildCharacter, type Rig } from '../live/characters3d';
import type { Look } from '../live/look';
import { LANE, ZONES, ZONE_LENGTH, laneX, seeded, type Game, type Thing } from './engine';

type V = [number, number, number];
type Part = { g: BufferGeometry; c: string; at?: V; s?: V; r?: V };

/** Several coloured shapes as one, so each prop costs a single draw. */
function join(parts: Part[]) {
  const ready = parts.map(({ g, c, at = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0] }) => {
    const one = g.index ? g.toNonIndexed() : g.clone();
    one.deleteAttribute('uv');
    one.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...r)), new Vector3(...s)));
    const colour = new Color(c);
    const n = one.getAttribute('position').count;
    const data = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colour.toArray(data, i * 3);
    one.setAttribute('color', new BufferAttribute(data, 3));
    return one;
  });
  const out = mergeGeometries(ready);
  ready.forEach((g) => g.dispose());
  return out;
}

const BOX = new BoxGeometry(1, 1, 1);
const TUBE = new CylinderGeometry(1, 1, 1, 18);
const CONE = new ConeGeometry(1, 1, 16);
const BALL = new SphereGeometry(1, 16, 12);
const PUFF = new IcosahedronGeometry(1, 2);

type Prop = { solid: BufferGeometry; glow?: BufferGeometry };

/** Scenery for each zone. Built once; every copy shares it. */
function buildProps(): Prop[][] {
  const pins = (w: number, d: number, n: number): Part[] =>
    Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * (d / n)).flatMap((z) =>
      [-1, 1].map((s): Part => ({ g: BOX, c: '#dfe6ee', at: [s * (w / 2 + 0.22), 0.32, z], s: [0.5, 0.18, (d / n) * 0.45] })),
    );
  const chip = (w: number, h: number, d: number, stripe: string): Prop => ({
    solid: join([
      { g: BOX, c: '#2a3142', at: [0, h / 2 + 0.25, 0], s: [w, h, d] },
      { g: BOX, c: '#39425a', at: [0, h + 0.27, 0], s: [w * 0.86, 0.06, d * 0.86] },
      { g: TUBE, c: '#8d99b3', at: [-w * 0.3, h + 0.32, d * 0.32], s: [0.2, 0.05, 0.2] },
      ...pins(w, d, 7),
    ]),
    glow: join([{ g: BOX, c: stripe, at: [0, h + 0.32, 0], s: [w * 0.5, 0.05, 0.28] }, { g: BOX, c: stripe, at: [0, h + 0.32, 0.55], s: [w * 0.3, 0.05, 0.18] }]),
  });
  const capacitor = (c: string, h: number, r: number): Part[] => [
    { g: TUBE, c, at: [0, h / 2, 0], s: [r, h, r] },
    { g: TUBE, c: '#eef2f7', at: [0, h + 0.02, 0], s: [r * 0.93, 0.1, r * 0.93] },
    { g: BOX, c: '#ffffff', at: [0, h / 2, r * 0.96], s: [r * 0.5, h * 0.9, 0.12] },
    { g: TUBE, c: '#23293a', at: [0, 0.12, 0], s: [r * 1.12, 0.24, r * 1.12] },
  ];
  const shift = (parts: Part[], x: number, z: number): Part[] => parts.map((p) => ({ ...p, at: [(p.at?.[0] ?? 0) + x, p.at?.[1] ?? 0, (p.at?.[2] ?? 0) + z] }));
  const memory = (n: number): Prop => ({
    solid: join(
      Array.from({ length: n }, (_, k) => k * 1.5).flatMap((x): Part[] => [
        { g: BOX, c: '#20262f', at: [x, 0.3, 0], s: [0.8, 0.6, 7.6] },
        { g: BOX, c: k3(x), at: [x, 2.1, 0], s: [0.26, 3, 7] },
        ...[-2.4, -0.8, 0.8, 2.4].map((z): Part => ({ g: BOX, c: '#242b3a', at: [x, 2.3, z], s: [0.5, 1.7, 1.1] })),
        { g: BOX, c: '#ffcf4a', at: [x, 0.75, 0], s: [0.3, 0.3, 6.7] },
      ]),
    ),
  });
  const k3 = (x: number) => ['#12a37f', '#2f7bff', '#ff7a45'][Math.round(x / 1.5) % 3];
  const resistor: Prop = {
    solid: join([
      { g: TUBE, c: '#f3dcae', at: [0, 1.5, 0], s: [0.8, 3.6, 0.8], r: [Math.PI / 2, 0, 0] },
      ...['#e5484d', '#3b82f6', '#f59e0b', '#16a34a'].map((c, i): Part => ({ g: TUBE, c, at: [0, 1.5, -1.2 + i * 0.75], s: [0.84, 0.32, 0.84], r: [Math.PI / 2, 0, 0] })),
      ...[-1, 1].flatMap((s): Part[] => [
        { g: BOX, c: '#dfe6ee', at: [0, 1.5, s * 2.3], s: [0.16, 0.16, 1.1] },
        { g: BOX, c: '#dfe6ee', at: [0, 0.75, s * 2.8], s: [0.16, 1.6, 0.16] },
      ]),
    ]),
  };
  const led = (c: string): Prop => ({
    solid: join([{ g: TUBE, c: '#e8edf4', at: [0, 0.7, 0], s: [0.12, 1.4, 0.12] }, { g: TUBE, c: '#cfd8e6', at: [0, 1.5, 0], s: [0.82, 0.24, 0.82] }]),
    glow: join([{ g: TUBE, c, at: [0, 2.1, 0], s: [0.66, 1, 0.66] }, { g: BALL, c, at: [0, 2.6, 0], s: [0.66, 0.66, 0.66] }]),
  });
  const sink: Prop = {
    solid: join([{ g: BOX, c: '#8fa3bd', at: [0, 0.5, 0], s: [5, 1, 6] }, ...Array.from({ length: 8 }, (_, i): Part => ({ g: BOX, c: i % 2 ? '#b9c7da' : '#cfdae8', at: [-2.2 + i * 0.63, 2.3, 0], s: [0.24, 3, 6] }))]),
  };
  const rack = (h: number, c: string, d: string): Prop => ({
    solid: join([
      { g: BOX, c: '#252b4d', at: [0, h / 2, 0], s: [4.4, h, 4.4] },
      { g: BOX, c: '#3a4275', at: [0, h + 0.12, 0], s: [4.7, 0.24, 4.7] },
      ...Array.from({ length: Math.floor(h / 1.4) }, (_, i): Part => ({ g: BOX, c: '#171b36', at: [0, 1 + i * 1.4, 0], s: [4.5, 0.9, 3.8] })),
    ]),
    glow: join(
      Array.from({ length: Math.floor(h / 1.4) }, (_, i) => i).flatMap((i): Part[] =>
        [-1, 1].flatMap((s) => [-1.2, -0.7, 1].map((z, n): Part => ({ g: BOX, c: (i + n) % 3 ? c : d, at: [s * 2.27, 1 + i * 1.4, z], s: [0.05, 0.22, n === 2 ? 1.1 : 0.26] })).concat([{ g: BOX, c: i % 2 ? d : c, at: [s * 0.8, 1 + i * 1.4, 1.92], s: [0.9, 0.2, 0.06] }])),
      ),
    ),
  });
  const mast: Prop = {
    solid: join([
      { g: CONE, c: '#59639c', at: [0, 5, 0], s: [0.8, 10, 0.8] },
      ...[3, 6].map((y): Part => ({ g: BOX, c: '#7681bd', at: [0, y, 0], s: [2.4 - y * 0.2, 0.16, 0.16] })),
    ]),
    glow: join([{ g: BALL, c: '#ff5d73', at: [0, 10.1, 0], s: [0.36, 0.36, 0.36] }, { g: TUBE, c: '#5eead4', at: [0, 8.2, 0], s: [0.75, 0.1, 0.75] }]),
  };
  const cloud = (k: number): Prop => ({
    solid: join(
      ([[0, 1.6, 0, 2.4], [2.2, 1.2, 0.5, 1.7], [-2.3, 1.1, -0.3, 1.8], [0.8, 1, 1.8, 1.6], [-0.9, 2.6, -0.4, 1.6]] as const).map(([x, y, z, r]): Part => ({ g: PUFF, c: r > 2 ? '#ffffff' : '#eef6ff', at: [x * k, y * k, z * k], s: [r * k, r * k * 0.78, r * k] })),
    ),
  });
  const island: Prop = {
    solid: join([
      { g: TUBE, c: '#2fae7c', at: [0, 1.7, 0], s: [3.2, 0.5, 3.2] },
      { g: CONE, c: '#8b6f9e', at: [0, -0.4, 0], s: [3.1, 3.8, 3.1], r: [Math.PI, 0, 0] },
      { g: BOX, c: '#f4f7ff', at: [0, 3.2, 0], s: [1.9, 2.6, 1.9] },
      { g: BOX, c: '#ff7d6b', at: [0, 4.65, 0], s: [2.3, 0.35, 2.3] },
      ...shift([{ g: TUBE, c: '#8a5a3c', at: [0, 2.3, 0], s: [0.16, 0.9, 0.16] }, { g: BALL, c: '#54cf8a', at: [0, 3.2, 0], s: [0.8, 0.9, 0.8] }], 2, 0.8),
    ]),
    glow: join([{ g: BOX, c: '#ffd65c', at: [0, 3.3, 0.97], s: [0.7, 0.7, 0.06] }]),
  };
  const dish: Prop = {
    solid: join([
      { g: TUBE, c: '#c9d6ea', at: [0, 1.5, 0], s: [0.3, 3, 0.3] },
      { g: CONE, c: '#ffffff', at: [0, 3.6, 0.3], s: [1.9, 1.1, 1.9], r: [-2.1, 0, 0] },
      { g: TUBE, c: '#8fa5c9', at: [0, 0.2, 0], s: [1.2, 0.4, 1.2] },
    ]),
    glow: join([{ g: BALL, c: '#ff8f5a', at: [0, 4.3, 1.4], s: [0.22, 0.22, 0.22] }]),
  };
  return [
    [
      chip(5, 1.4, 6, '#7df9e3'),
      { solid: join([...capacitor('#2f7bff', 4.4, 1.2), ...shift(capacitor('#ff7a45', 3, 0.95), 2.4, 1.2), ...shift(capacitor('#8b5cf6', 2.2, 0.8), 0.6, 2.8)]) },
      memory(3), resistor, led('#ff5d73'), sink, led('#ffd43b'), chip(3.6, 0.9, 3.6, '#ffd43b'),
    ],
    [rack(8, '#5eead4', '#ff7ac6'), rack(12, '#7dd3fc', '#facc15'), mast, rack(5.6, '#a3e635', '#7dd3fc'), rack(15, '#ff7ac6', '#5eead4'), led('#7dd3fc')],
    [cloud(1), island, cloud(1.5), dish, cloud(0.8), island],
  ];
}

type Mood = { top: string; low: string; ground: string; track: string; edge: string; light: string; power: number; ambient: number };
const MOODS: Mood[] = [
  { top: '#2c9cf0', low: '#cdf1ff', ground: '#17966f', track: '#28415f', edge: '#ffd65c', light: '#fff4dc', power: 2.5, ambient: 1.5 },
  { top: '#10123c', low: '#5a3f9c', ground: '#232a5c', track: '#1b2148', edge: '#5eead4', light: '#c9d4ff', power: 1.9, ambient: 1.35 },
  { top: '#ff8a7a', low: '#ffe6c4', ground: '#f7dfe6', track: '#53619c', edge: '#ffffff', light: '#ffe9cf', power: 2.3, ambient: 1.7 },
];

function canvasTexture(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d')!);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Copper traces and solder pads, in white so the zone can colour them. */
function boardTexture() {
  const random = seeded(7);
  const t = canvasTexture(512, 512, (c) => {
    c.fillStyle = '#c4c4c4';
    c.fillRect(0, 0, 512, 512);
    c.lineWidth = 7;
    c.lineCap = c.lineJoin = 'round';
    for (let i = 0; i < 22; i++) {
      const x = 16 + Math.floor(random() * 16) * 32;
      const y = Math.floor(random() * 16) * 32;
      const turn = (random() < 0.5 ? -1 : 1) * 32 * (1 + Math.floor(random() * 2));
      const run = 90 + random() * 150;
      c.strokeStyle = i % 3 ? '#ececec' : '#ffffff';
      for (const dy of [-512, 0, 512]) {
        c.beginPath();
        c.moveTo(x, y + dy);
        c.lineTo(x, y + dy + run);
        c.lineTo(x + turn, y + dy + run + Math.abs(turn));
        c.lineTo(x + turn, y + dy + run + Math.abs(turn) + 70);
        c.stroke();
        c.fillStyle = '#ffffff';
        for (const [px, py] of [[x, y + dy], [x + turn, y + dy + run + Math.abs(turn) + 70]]) {
          c.beginPath();
          c.arc(px, py, 11, 0, 7);
          c.fill();
        }
      }
    }
  });
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}
function trackTexture() {
  const t = canvasTexture(384, 256, (c) => {
    c.fillStyle = '#dcdcdc';
    c.fillRect(0, 0, 384, 256);
    for (let lane = 0; lane < 3; lane++) {
      c.fillStyle = lane === 1 ? '#e9e9e9' : '#d6d6d6';
      c.fillRect(lane * 128, 0, 128, 256);
      // A chevron in each lane shows the way and how fast it goes by.
      c.strokeStyle = 'rgba(255,255,255,.75)';
      c.lineWidth = 9;
      c.beginPath();
      c.moveTo(lane * 128 + 44, 150);
      c.lineTo(lane * 128 + 64, 128);
      c.lineTo(lane * 128 + 84, 150);
      c.stroke();
    }
    c.fillStyle = '#ffffff';
    for (const x of [128, 256]) c.fillRect(x - 4, 20, 8, 130);
  });
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}
const LETTERS = ['A', 'B', 'C'];
export const GATE_COLOURS = ['#0fa3a3', '#e8590c', '#7c3aed'];

function signTexture(text: string, colour: string) {
  return canvasTexture(256, 256, (c) => {
    c.fillStyle = colour;
    c.beginPath();
    c.roundRect(8, 8, 240, 240, 48);
    c.fill();
    c.lineWidth = 12;
    c.strokeStyle = '#ffffff';
    c.stroke();
    c.fillStyle = '#ffffff';
    c.font = '700 176px Lexend, Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 128, 140);
  });
}

type Runner = { rig: Rig; stride: number; cheering?: number };
const COINS = 110;
const SLOT = 9;
const SLOTS = 22;

export type World = ReturnType<typeof createWorld>;

export function createWorld(canvas: HTMLCanvasElement, looks: { me: Look; rivals: Look[] }, calm: boolean) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let ratio = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(ratio);
  const scene = new Scene();
  const fog = new Fog('#ffffff', 45, 150);
  scene.fog = fog;
  const camera = new PerspectiveCamera(58, 1, 0.1, 400);
  const ambient = new AmbientLight('#ffffff', 1.5);
  const sun = new DirectionalLight('#ffffff', 2.4);
  sun.position.set(-5, 10, 6);
  scene.add(ambient, sun);

  // ---- Sky
  const sky = new Mesh(
    new SphereGeometry(300, 24, 16),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: new Color() }, low: { value: new Color() } },
      vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 low; varying float h; void main(){ gl_FragColor = vec4(mix(low, top, smoothstep(0.02, 0.5, h)), 1.); \n#include <colorspace_fragment>\n }',
    }),
  );
  sky.renderOrder = -1;
  scene.add(sky);

  // ---- Ground and track. They stand still; their pictures scroll.
  const LONG = 210;
  const board = boardTexture();
  board.repeat.set(12, LONG / 20);
  const groundPaint = new MeshLambertMaterial({ map: board });
  const ground = new Mesh(new PlaneGeometry(240, LONG), groundPaint);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.32, -LONG / 2 + 16);
  const lanes = trackTexture();
  lanes.repeat.set(1, LONG / 8);
  const trackPaint = new MeshLambertMaterial({ map: lanes });
  const track = new Mesh(new PlaneGeometry(LANE * 3, LONG), trackPaint);
  track.rotation.x = -Math.PI / 2;
  track.position.set(0, 0, -LONG / 2 + 16);
  const edgePaint = new MeshBasicMaterial();
  const edges = new Group();
  for (const s of [-1, 1]) {
    const e = new Mesh(BOX, edgePaint);
    e.scale.set(0.22, 0.3, LONG);
    e.position.set(s * (LANE * 1.5 + 0.12), 0.02, -LONG / 2 + 16);
    edges.add(e);
  }
  scene.add(ground, track, edges);
  if (looks.rivals.length)
    for (const x of [-6.1, 6.1, 8.7]) {
      const side = new Mesh(new PlaneGeometry(2.3, LONG), trackPaint);
      side.rotation.x = -Math.PI / 2;
      side.position.set(x, -0.12, -LONG / 2 + 16);
      scene.add(side);
    }

  // ---- Scenery beside the track
  const props = buildProps();
  const solid = new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05 });
  const glow = new MeshBasicMaterial({ vertexColors: true });
  const slots = [-1, 1].flatMap((side) =>
    Array.from({ length: SLOTS }, (_, k) => {
      const body = new Mesh(props[0][0].solid, solid);
      const lit = new Mesh(props[1][0].glow, glow);
      const group = new Group();
      group.add(body, lit);
      scene.add(group);
      return { side, k, group, body, lit, index: NaN };
    }),
  );
  function dress(s: (typeof slots)[number], index: number) {
    s.index = index;
    const random = seeded(index * 97 + (s.side > 0 ? 13 : 5));
    const zone = Math.floor(Math.max(0, index * SLOT) / ZONE_LENGTH) % ZONES.length;
    const prop = props[zone][Math.floor(random() * props[zone].length)];
    s.body.geometry = prop.solid;
    s.lit.visible = !!prop.glow;
    if (prop.glow) s.lit.geometry = prop.glow;
    const size = 0.85 + random() * 0.4;
    s.group.scale.setScalar(size);
    s.group.rotation.y = Math.floor(random() * 4) * (Math.PI / 2) + (zone === 2 ? random() : 0);
    s.group.position.x = s.side * ((looks.rivals.length ? 15 : 10.5) + random() * 9);
    s.group.position.y = zone === 2 ? random() * 2 - 1.6 : -0.3;
  }

  // ---- Coins
  const coinShape = join([
    { g: TUBE, c: '#ffc21a', s: [0.42, 0.13, 0.42], r: [Math.PI / 2, 0, 0] },
    { g: TUBE, c: '#ffe27a', s: [0.29, 0.17, 0.29], r: [Math.PI / 2, 0, 0] },
    { g: BOX, c: '#e08f00', at: [0, 0, 0], s: [0.12, 0.3, 0.19] },
  ]);
  const coinPaint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.15, emissive: '#ffb300', emissiveIntensity: 0.28 });
  const coins = new InstancedMesh(coinShape, coinPaint, COINS);
  coins.frustumCulled = false;
  scene.add(coins);

  // ---- Obstacles
  const striped = (w: number, y: number, h: number, z: number): Part[] =>
    Array.from({ length: 6 }, (_, i): Part => ({ g: BOX, c: i % 2 ? '#ffffff' : '#f0424f', at: [(i - 2.5) * (w / 6), y, z], s: [w / 6, h, 0.36] }));
  const shapes: Record<'low' | 'high' | 'block', BufferGeometry> = {
    // A cable to jump over
    low: join([
      ...striped(LANE - 0.2, 0.62, 0.34, 0),
      ...[-1, 1].map((s): Part => ({ g: BOX, c: '#39425a', at: [s * 1.05, 0.32, 0], s: [0.24, 0.64, 0.5] })),
    ]),
    // A scanner beam to slide under
    high: join([
      ...[-1, 1].map((s): Part => ({ g: BOX, c: '#39425a', at: [s * 1.2, 1.5, 0], s: [0.2, 3, 0.4] })),
      { g: BOX, c: '#ffb020', at: [0, 2.35, 0], s: [LANE - 0.1, 1.3, 0.5] },
      ...[-0.8, 0, 0.8].map((x): Part => ({ g: CONE, c: '#23293a', at: [x, 2.35, 0.27], s: [0.24, 0.6, 0.04], r: [Math.PI, 0, 0] })),
      { g: BOX, c: '#e5484d', at: [0, 1.66, 0], s: [LANE - 0.3, 0.12, 0.56] },
    ]),
    // A firewall to run round
    block: join([
      ...[0, 1, 2, 3].flatMap((row) =>
        [-1, 0, 1].map((n): Part => ({ g: BOX, c: (row + n) % 2 ? '#d9480f' : '#f76707', at: [Math.max(-0.85, Math.min(0.85, n * 0.82 + (row % 2 ? 0.2 : -0.2))), 0.36 + row * 0.68, 0], s: [0.76, 0.62, 0.9] })),
      ),
      { g: BOX, c: '#5c2b12', at: [0, 1.36, 0], s: [2.2, 2.7, 0.7] },
    ]),
  };
  const pool: Record<'low' | 'high' | 'block', Mesh[]> = { low: [], high: [], block: [] };
  for (const kind of ['low', 'high', 'block'] as const)
    for (let i = 0; i < 18; i++) {
      const m = new Mesh(shapes[kind], solid);
      m.visible = false;
      scene.add(m);
      pool[kind].push(m);
    }

  // ---- Answer gates
  const gates = LETTERS.map((letter, lane) => {
    const group = new Group();
    const frame = join([
      ...[-1, 1].map((s): Part => ({ g: BOX, c: '#ffffff', at: [s * 1.14, 1.75, 0], s: [0.24, 3.5, 0.4] })),
      { g: BOX, c: '#ffffff', at: [0, 3.5, 0], s: [2.52, 0.26, 0.4] },
    ]);
    const paint = new MeshBasicMaterial({ vertexColors: true, color: GATE_COLOURS[lane] });
    const arch = new Mesh(frame, paint);
    const film = new Mesh(new PlaneGeometry(2.05, 3.4), new MeshBasicMaterial({ color: GATE_COLOURS[lane], transparent: true, opacity: 0.32, depthWrite: false }));
    film.position.y = 1.72;
    const sign = new Mesh(new PlaneGeometry(1.9, 1.9), new MeshBasicMaterial({ map: signTexture(letter, GATE_COLOURS[lane]), transparent: true }));
    sign.position.set(0, 4.75, 0.1);
    const shut = new Mesh(shapes.block, solid);
    group.add(arch, film, sign, shut);
    group.position.x = laneX(lane);
    group.visible = false;
    scene.add(group);
    /** verdict: 1 the right gate, -1 a wrong one, 0 not answered yet. */
    const arch_ = (open: boolean, verdict: number, chosen: boolean) => {
      const colour = verdict ? (verdict > 0 ? '#22c55e' : '#64748b') : GATE_COLOURS[lane];
      arch.visible = film.visible = sign.visible = open;
      shut.visible = !open;
      paint.color.set(colour);
      film.material.color.set(colour);
      film.material.opacity = verdict > 0 || (!verdict && chosen) ? 0.62 : 0.26;
      sign.scale.setScalar(!verdict && chosen ? 1.25 : 1);
    };
    return { group, arch: arch_ };
  });

  // ---- Finish line
  const finish = new Group();
  const flag = canvasTexture(512, 128, (c) => {
    for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) {
      c.fillStyle = (x + y) % 2 ? '#ffffff' : '#1d2440';
      c.fillRect(x * 32, y * 32, 32, 32);
    }
  });
  const banner = new Mesh(new PlaneGeometry(LANE * 3 + 1, 1.7), new MeshBasicMaterial({ map: flag }));
  banner.position.y = 5;
  const line = new Mesh(new PlaneGeometry(LANE * 3, 1.8), new MeshBasicMaterial({ map: flag }));
  line.rotation.x = -Math.PI / 2;
  line.position.y = 0.03;
  finish.add(banner, line);
  for (const s of [-1, 1]) {
    const post = new Mesh(BOX, edgePaint);
    post.scale.set(0.35, 5.9, 0.35);
    post.position.set(s * (LANE * 1.5 + 0.5), 2.95, 0);
    finish.add(post);
  }
  finish.visible = false;
  scene.add(finish);

  // ---- Runners
  const cast = (look: Look): Runner => {
    const rig = buildCharacter(look, look !== looks.me);
    rig.pose(0, { mood: 'idle', enter: false, still: true });
    rig.root.scale.setScalar(rig.human ? 1 : 0.86);
    scene.add(rig.root);
    return { rig, stride: Math.random() * 6 };
  };
  const me = cast(looks.me);
  const rivals = looks.rivals.map(cast);
  const rivalX = [-6.1, 6.1, 8.7];
  const shadowY = 0.03;

  /** Sets arms, legs and lean for one runner. */
  function run(r: Runner, o: { x: number; z: number; y: number; speed: number; dt: number; slide: number; bank: number; cheer?: boolean; clock: number; lane?: number; hit?: boolean }) {
    const { root, pivot, arms, feet, shadow } = r.rig.limbs;
    const moving = Math.min(1, o.speed / 6);
    r.stride += o.dt * (5 + o.speed * 0.72) * moving;
    const swing = Math.sin(r.stride);
    const air = o.y > 0.05;
    const slide = o.slide;
    if (r.rig.track) {
      r.rig.root.position.set(o.x, shadowY, o.z);
      r.rig.track({ dt: o.dt, y: o.y, speed: o.speed, sliding: slide > 0.05, bank: o.bank, cheer: !!o.cheer, hit: !!o.hit, lane: o.lane ?? 1 });
      return;
    }
    if (r.rig.human) {
      // The avatars run, jump and cheer by themselves. One stride is one turn of `stride`.
      const mood = o.cheer ? 'cheer' : moving > 0.15 || air ? 'run' : 'idle';
      if (o.cheer && !r.cheering) r.cheering = o.clock;
      if (!o.cheer) r.cheering = 0;
      const t = mood === 'cheer' ? o.clock - r.cheering! : slide > 0.3 ? 0.12 : mood === 'run' ? (air ? 0.12 : (r.stride / (Math.PI * 2)) * 0.667) : o.clock;
      r.rig.pose(t, { mood, enter: false, still: false });
      r.rig.root.position.set(o.x, shadowY, o.z);
      // A slide is a skid on one side, low enough for the bars, in the middle of the lane.
      const low = o.cheer ? 0 : slide;
      const lie = low * 1.28;
      const shake = low * Math.sin(o.clock * 34) * 0.025;
      root.position.set(low * 0.95, o.y + low * 0.42 + shake, 0);
      root.rotation.set(o.cheer ? 0 : -0.1 * moving * (1 - low), low * 0.25, lie + shake - o.bank * (1 - low));
      pivot.rotation.set(0, Math.PI, 0);
      shadow.scale.setScalar(Math.max(0.3, 0.7 - o.y * 0.2) * (1 + low * 0.5));
      return;
    }
    r.rig.root.position.set(o.x, shadowY, o.z);
    const hop = o.cheer ? Math.abs(Math.sin(o.clock * 6)) * 0.7 : air ? 0 : Math.abs(Math.cos(r.stride)) * 0.17 * moving;
    root.position.set(0, (o.y + hop) / 0.86, 0);
    root.scale.set(1 + slide * 0.12, 1 - slide * 0.48, 1 + slide * 0.12);
    pivot.rotation.set(0, Math.PI, 0); // away from the camera, down the track
    root.rotation.set(-(0.16 * moving - slide * 0.5), 0, -o.bank);
    if (o.cheer) root.rotation.x = 0;
    for (const { arm, s } of arms) {
      arm.rotation.x = o.cheer ? 0 : air ? -0.5 : swing * s * 1.05 * moving;
      arm.rotation.z = s * (o.cheer ? 2.5 + Math.sin(o.clock * 12) * 0.2 : air ? 2.1 : slide ? 1.3 : 0.42);
    }
    feet.forEach((f, i) => {
      const s = i ? 1 : -1;
      f.position.y = 0.12 + (air ? 0.12 : Math.max(0, Math.cos(r.stride) * s) * 0.42 * moving);
      f.position.z = 0.1 + (air ? s * 0.3 : -swing * s * 0.52 * moving);
    });
    shadow.scale.setScalar(Math.max(0.3, 0.92 - o.y * 0.22));
  }

  // ---- Sparks, for coins, right answers and bumps
  const SPARKS = 90;
  const sparks = new InstancedMesh(BOX, new MeshBasicMaterial(), SPARKS);
  sparks.frustumCulled = false;
  scene.add(sparks);
  const bits = Array.from({ length: SPARKS }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0 }));
  let nextBit = 0;
  function burst(n: number, colours: string[], x: number, y: number, z: number, power: number) {
    if (calm) n = Math.ceil(n / 4);
    for (let i = 0; i < n; i++) {
      const b = bits[nextBit];
      const a = Math.random() * Math.PI * 2;
      const up = Math.random();
      Object.assign(b, { life: 0.5 + Math.random() * 0.4, x, y, z, vx: Math.cos(a) * power, vy: 2 + up * power * 1.3, vz: Math.sin(a) * power * 0.6, size: 0.1 + Math.random() * 0.13 });
      sparks.setColorAt(nextBit, new Color(colours[i % colours.length]));
      nextBit = (nextBit + 1) % SPARKS;
    }
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
  }

  const m4 = new Matrix4();
  const q = new Quaternion();
  const e = new Euler();
  const at = new Vector3();
  const size = new Vector3();
  const nought = new Matrix4().makeScale(0, 0, 0);
  const a = new Color();
  const b = new Color();
  const tint = (into: Color, key: 'top' | 'low' | 'ground' | 'track' | 'edge' | 'light', from: Mood, to: Mood, k: number) => into.copy(a.set(from[key])).lerp(b.set(to[key]), k);

  let clock = 0;
  let hurt = 0;
  let shake = 0;
  let intro = 0; // 0 facing the camera, 1 behind the runner
  let wide = 1;
  let bank = 0;
  let study = 0; // 1 while a question is on screen: the gates move clear of it
  let frames = 0;
  let spent = 0;

  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    wide = w / h;
    camera.aspect = wide;
    camera.updateProjectionMatrix();
  }

  function draw(g: Game, dt: number) {
    clock += dt;
    // Too slow? Draw fewer pixels rather than fewer frames.
    if (dt < 0.4) {
      spent += dt;
      if (++frames === 45) {
        if (spent / frames > 0.03 && ratio > 0.6) {
          ratio = Math.max(0.6, ratio * 0.8);
          renderer.setPixelRatio(ratio);
          resize();
        }
        frames = spent = 0;
      }
    }
    const zAt = (d: number) => g.dist - d;

    // ---- Zone colours, blended over the last stretch of each zone
    const along = g.dist / ZONE_LENGTH;
    const zone = Math.floor(along) % ZONES.length;
    const k = Math.max(0, ((along % 1) - 0.88) / 0.12);
    const from = MOODS[zone];
    const to = MOODS[(zone + 1) % ZONES.length];
    const skyPaint = sky.material as ShaderMaterial;
    tint(skyPaint.uniforms.top.value, 'top', from, to, k);
    tint(skyPaint.uniforms.low.value, 'low', from, to, k);
    fog.color.copy(skyPaint.uniforms.low.value);
    tint(groundPaint.color, 'ground', from, to, k);
    tint(trackPaint.color, 'track', from, to, k).multiplyScalar(1.6);
    tint(edgePaint.color, 'edge', from, to, k);
    tint(sun.color, 'light', from, to, k);
    sun.intensity = from.power + (to.power - from.power) * k;
    ambient.intensity = from.ambient + (to.ambient - from.ambient) * k;
    board.offset.y = (g.dist / 20) % 1;
    lanes.offset.y = (g.dist / 8) % 1;

    // ---- Scenery
    const first = Math.floor((g.dist - 14) / SLOT);
    for (const s of slots) {
      const index = first + ((((s.k - first) % SLOTS) + SLOTS) % SLOTS);
      if (index !== s.index) dress(s, index);
      s.group.position.z = zAt(index * SLOT + (s.side > 0 ? SLOT / 2 : 0));
    }

    // ---- Coins and obstacles
    let n = 0;
    const used = { low: 0, high: 0, block: 0 };
    for (const t of g.things) {
      const z = zAt(t.z);
      if (z < -150) continue;
      if (t.kind === 'coin') {
        if (n >= COINS || t.gone !== undefined) continue;
        e.set(0, clock * 3 + t.z * 0.3, 0);
        m4.compose(at.set(laneX(t.lane), t.y + 0.12, z), q.setFromEuler(e), size.set(1, 1, 1));
        coins.setMatrixAt(n++, m4);
      } else {
        const m = pool[t.kind][used[t.kind]++];
        if (m) tumble(m, t, z, g.time);
      }
    }
    for (let i = n; i < COINS; i++) coins.setMatrixAt(i, nought);
    coins.instanceMatrix.needsUpdate = true;
    for (const kind of ['low', 'high', 'block'] as const) for (let i = used[kind]; i < pool[kind].length; i++) pool[kind][i].visible = false;

    // ---- Gates
    const asking = g.question ?? (g.last && g.gate > 0 && g.dist < g.gate + 14 && g.answered.length ? g.last.q : null);
    const judged = !g.question && !!g.last;
    gates.forEach((gate, lane) => {
      const open = asking?.options[lane] !== null;
      const z = zAt(judged ? gateSeen : g.gate);
      gate.group.visible = !!asking && z < 9;
      if (!gate.group.visible) return;
      gate.group.position.z = z;
      gate.arch(open, judged ? (lane === g.last!.q.answer ? 1 : -1) : 0, g.lane === lane);
    });
    if (g.question) gateSeen = g.gate;

    finish.visible = g.finish !== null && zAt(g.finish) > -150;
    if (g.finish !== null) finish.position.z = zAt(g.finish);

    // ---- Runners
    const done = g.phase === 'finished';
    const waiting = g.phase === 'ready';
    const target = laneX(g.lane) - g.x;
    bank += (Math.max(-0.35, Math.min(0.35, target * 0.16)) - bank) * Math.min(1, dt * 10);
    run(me, { x: g.x, z: 0, y: g.y, speed: waiting || g.phase === 'explain' || g.phase === 'over' ? 0 : g.speed, dt, slide: Math.min(1, g.sliding * 5), bank, cheer: done || (waiting && clock % 3 < 1.2), clock, lane: g.lane, hit: g.hurt > hurt });
    hurt = g.hurt;
    me.rig.root.visible = !(g.hurt > 0 && !calm && Math.floor(g.hurt * 9) % 2 === 1 && g.phase === 'run');
    rivals.forEach((r, i) => {
      const lead = g.rivals[i] ? g.dist - g.rivals[i].dist : 0;
      r.rig.root.visible = lead < 6 && lead > -120;
      run(r, { x: rivalX[i], z: waiting ? 0 : lead, y: 0, speed: waiting || g.phase === 'explain' ? 0 : Math.max(8, g.speed), dt, slide: 0, bank: 0, clock: clock + i });
    });

    // ---- Sparks
    bits.forEach((s, i) => {
      if (s.life <= 0) return sparks.setMatrixAt(i, nought);
      s.life -= dt;
      s.vy -= 16 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += (s.vz + g.speed * 0.4) * dt;
      e.set(s.life * 9, s.life * 7, 0);
      m4.compose(at.set(s.x, s.y, s.z), q.setFromEuler(e), size.setScalar(Math.max(0, s.size * Math.min(1, s.life * 4))));
      sparks.setMatrixAt(i, m4);
    });
    sparks.instanceMatrix.needsUpdate = true;

    // ---- Camera: in front to say hello, then behind for the run
    intro += ((waiting || done ? 0 : 1) - intro) * Math.min(1, dt * (calm ? 20 : 3.2));
    const tall = wide < 0.8;
    study += ((g.question ? 1 : 0) - study) * Math.min(1, dt * 3);
    const back = (tall ? 10.2 : 7.6) + study * 2;
    const high = tall ? 6.2 : 4.7;
    const turn = (1 - intro) * Math.PI * 0.94;
    const reach = back * intro + (tall ? 7.4 : 6) * (1 - intro);
    shake = Math.max(0, shake - dt * 2.4);
    const wobble = calm ? 0 : Math.sin(clock * 48) * shake * 0.22;
    camera.position.set(g.x * 0.62 * intro + Math.sin(turn) * reach + wobble, high * intro + 2.3 * (1 - intro) + wobble, Math.cos(turn) * reach);
    // At the finish the runner stands clear of the results.
    const aside = done && !tall ? -2.3 * (1 - intro) : 0;
    camera.lookAt(g.x * 0.5 * intro + aside, (1.55 + study * (tall ? 0.8 : 2.3)) * intro + (tall ? (done ? -1.6 : 0.6) : 1.6) * (1 - intro), -9 * intro);
    const view = (tall ? 64 : 58) + (g.boosted && !calm ? 9 : 0);
    if (Math.abs(camera.fov - view) > 0.05) {
      camera.fov += (view - camera.fov) * Math.min(1, dt * 5);
      camera.updateProjectionMatrix();
    }
    sky.position.copy(camera.position);
    renderer.render(scene, camera);
  }

  let gateSeen = 0;
  function tumble(m: Mesh, t: Thing, z: number, time: number) {
    m.visible = true;
    const fall = t.gone === undefined ? 0 : time - t.gone;
    m.position.set(laneX(t.lane), fall ? Math.max(-2, fall * 5 - fall * fall * 12) : 0, z - fall * 14);
    m.rotation.set(-fall * 5, 0, fall * (t.lane - 1) * 3);
  }

  function dispose() {
    renderer.dispose();
    renderer.forceContextLoss();
    scene.traverse((o) => {
      if (o instanceof Mesh && o.geometry !== BOX) {
        // Characters share their shapes with the rest of the site.
        let up = o.parent;
        while (up && up !== me.rig.root && !rivals.some((r) => r.rig.root === up)) up = up.parent;
        if (!up) o.geometry.dispose();
      }
    });
    [board, lanes, flag].forEach((t) => t.dispose());
  }

  resize();
  return {
    draw,
    resize,
    dispose,
    bump: () => {
      shake = 1;
      burst(16, ['#ffffff', '#ffb020', '#f0424f'], 0, 1.2, -0.6, 4);
    },
    coin: (x: number, y: number) => burst(4, ['#ffd43b', '#fff3bf'], x, y + 1, -0.8, 2.2),
    cheer: (x: number) => burst(44, ['#ffd43b', '#4ade80', '#7dd3fc', '#ff7ac6'], x, 1.6, -1.5, 6),
    /** For tests: what one frame costs. */
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, ratio }),
  };
}
