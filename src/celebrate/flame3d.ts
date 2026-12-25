// Ember, the streak character: a small 3D flame with a face, standing over the
// streak number built from cubes. Everything is modelled here in code, so there
// are no model or texture files to download. Loaded only when first needed.
import {
  AmbientLight,
  BufferAttribute,
  CapsuleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  InstancedMesh,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PointLight,
  RingGeometry,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Tier } from './streak';

const LOOK: Record<Tier, { base: string; mid: string; tip: string; core: string; cube: string; light: string }> = {
  warm: { base: '#ffb01f', mid: '#ff7a1a', tip: '#f0401f', core: '#ffe27a', cube: '#ff9a1f', light: '#ff9d3c' },
  blue: { base: '#7be7ff', mid: '#2f9bff', tip: '#3b52f0', core: '#e2fbff', cube: '#2ea4ff', light: '#5ab8ff' },
  cosmic: { base: '#ffb0ea', mid: '#c04bff', tip: '#5a2be0', core: '#ffeaf9', cube: '#e45ad6', light: '#d884ff' },
};

// Five rows of three cubes per digit.
const DIGITS = [
  '111101101101111',
  '010110010010111',
  '111001111100111',
  '111001111001111',
  '101101111001001',
  '111100111001111',
  '111100111101111',
  '111001010010010',
  '111101111101111',
  '111101111001111',
];

/** Cube centres for a number, centred on x = 0 and standing on y = 0. */
export function cubesFor(value: number) {
  const text = String(Math.min(999, Math.max(0, Math.floor(value))));
  const width = text.length * 4 - 1;
  const cubes: { x: number; y: number }[] = [];
  [...text].forEach((d, at) => {
    [...DIGITS[Number(d)]].forEach((on, i) => {
      if (on === '1')
        cubes.push({ x: at * 4 + (i % 3) - (width - 1) / 2, y: 4 - Math.floor(i / 3) });
    });
  });
  return cubes;
}

const backOut = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** A teardrop of revolution, coloured from base to tip. */
function teardrop(radius: number, height: number, colours: string[]) {
  const points: Vector2[] = [];
  for (let i = 0; i <= 30; i++) {
    const v = i / 30;
    // Round at the bottom, drawn out to a point at the top.
    const r = Math.sin(Math.PI * Math.pow(v, 0.62)) * (1 - 0.32 * v);
    points.push(new Vector2(Math.max(0.0001, r * radius), v * height));
  }
  const g = new LatheGeometry(points, 36);
  const pos = g.getAttribute('position');
  const paint = new Float32Array(pos.count * 3);
  const [a, b, c] = colours.map((x) => new Color(x));
  const mix = new Color();
  for (let i = 0; i < pos.count; i++) {
    const v = pos.getY(i) / height;
    if (v < 0.5) mix.copy(a).lerp(b, v / 0.5);
    else mix.copy(b).lerp(c, (v - 0.5) / 0.5);
    mix.toArray(paint, i * 3);
  }
  g.setAttribute('color', new BufferAttribute(paint, 3));
  return g;
}

/** Bends a flame sideways, more towards the tip, so that it flickers. */
function flicker(g: BufferGeometry, rest: Float32Array, height: number, t: number, amount: number) {
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = rest[i * 3 + 1];
    const k = (y / height) ** 2 * amount;
    pos.setXYZ(
      i,
      rest[i * 3] + (Math.sin(t * 5 + y * 2.1) + 0.5 * Math.sin(t * 8.3 + y * 3.7)) * k,
      y + Math.sin(t * 6.1 + y) * k * 0.4,
      rest[i * 3 + 2] + Math.cos(t * 4.2 + y * 2.4) * k * 0.6,
    );
  }
  pos.needsUpdate = true;
}

export type FlameOptions = {
  streak: number;
  tier: Tier;
  /** Draw one still frame of the finished pose. */
  still?: boolean;
};

export function mountFlame(canvas: HTMLCanvasElement, { streak, tier, still }: FlameOptions) {
  const look = LOOK[tier];
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 60);

  scene.add(new AmbientLight('#ffffff', 1.5));
  const sun = new DirectionalLight('#ffffff', 2.4);
  sun.position.set(-3, 6, 7);
  scene.add(sun);
  const rim = new DirectionalLight(look.light, 2.2);
  rim.position.set(5, 3, -4);
  scene.add(rim);
  const glow = new PointLight(look.light, 14, 12);
  glow.position.set(0, 1.4, 2.6);
  scene.add(glow);

  const used: (BufferGeometry | Material)[] = [];
  const keep = <T extends BufferGeometry | Material>(x: T) => (used.push(x), x);
  const solid = (color: string, roughness = 0.45) =>
    keep(new MeshStandardMaterial({ color, roughness }));
  const add = (parent: Object3D, g: BufferGeometry, m: Material, x = 0, y = 0, z = 0) => {
    const mesh = new Mesh(keep(g), m);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  // ---- Ember
  const ember = new Group();
  const body = new Group();
  ember.add(body);
  scene.add(ember);
  const skin = keep(new MeshStandardMaterial({ vertexColors: true, roughness: 0.38, emissive: look.mid, emissiveIntensity: 0.22 }));
  const flames = [
    { r: 1.02, h: 3.05, x: 0, y: 0, z: 0, tilt: 0, sway: 0.13 },
    { r: 0.56, h: 1.75, x: -0.62, y: 0.12, z: -0.18, tilt: 0.26, sway: 0.1 },
    { r: 0.5, h: 1.5, x: 0.66, y: 0.14, z: -0.18, tilt: -0.3, sway: 0.1 },
  ].map((f, i) => {
    const g = teardrop(f.r, f.h, [look.base, look.mid, look.tip]);
    const m = add(body, g, skin, f.x, f.y, f.z);
    m.rotation.z = f.tilt;
    return { ...f, g, rest: Float32Array.from(g.getAttribute('position').array), phase: i * 1.7 };
  });
  const core = add(
    body,
    teardrop(0.66, 1.7, [look.core, look.core, look.base]),
    keep(new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: look.core, emissiveIntensity: 0.3 })),
    0, 0.1, 0.46,
  );
  core.scale.z = 0.88;

  const ink = solid('#2a1a3d', 0.25);
  const white = keep(new MeshBasicMaterial({ color: '#ffffff' }));
  const eyes = [-0.27, 0.27].map((x) => {
    const eye = new Group();
    eye.position.set(x, 0.98, 1.0);
    eye.rotation.y = x * 0.5;
    const ball = add(eye, new SphereGeometry(0.15, 20, 16), ink);
    ball.scale.set(1, 1.35, 0.55);
    add(eye, new SphereGeometry(0.05, 10, 8), white, 0.05, 0.08, 0.08);
    body.add(eye);
    return eye;
  });
  const smile = add(body, new TorusGeometry(0.13, 0.035, 8, 18, Math.PI), ink, 0, 0.74, 1.06);
  smile.rotation.z = Math.PI;
  const blush = keep(new MeshBasicMaterial({ color: look.tip, transparent: true, opacity: 0.4 }));
  for (const x of [-0.46, 0.46]) {
    const cheek = add(body, new SphereGeometry(0.09, 12, 8), blush, x, 0.76, 0.93);
    cheek.scale.set(1.2, 0.7, 0.3);
  }
  const limb = solid(look.mid, 0.4);
  const arms = [-1, 1].map((side) => {
    const arm = new Group();
    arm.position.set(side * 0.86, 0.86, 0.32);
    add(arm, new CapsuleGeometry(0.11, 0.34, 6, 12), limb, 0, 0.24);
    body.add(arm);
    return { arm, side };
  });
  for (const x of [-0.34, 0.34]) {
    const foot = add(body, new SphereGeometry(0.2, 16, 12), limb, x, 0.05, 0.36);
    foot.scale.set(1, 0.6, 1.35);
  }
  if (tier === 'cosmic') {
    const crown = new Group();
    const gold = keep(new MeshStandardMaterial({ color: '#ffcf33', roughness: 0.25, metalness: 0.35, emissive: '#a86a00', emissiveIntensity: 0.35 }));
    add(crown, new CylinderGeometry(0.5, 0.6, 0.24, 28), gold);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      add(crown, new ConeGeometry(0.14, 0.36, 4), gold, Math.cos(a) * 0.46, 0.26, Math.sin(a) * 0.46);
    }
    crown.position.set(0, 1.96, 0.02);
    crown.rotation.set(0.12, 0, -0.12);
    body.add(crown);
  }

  // ---- The number
  const number = new Group();
  scene.add(number);
  const cubes = cubesFor(streak);
  const size = 0.3;
  const blocks = new InstancedMesh(
    keep(new RoundedBoxGeometry(size * 0.96, size * 0.96, size * 1.5, 2, 0.055)),
    solid('#ffffff', 0.35),
    cubes.length,
  );
  const shade = new Color();
  cubes.forEach((cube, i) =>
    blocks.setColorAt(i, shade.set(look.cube).lerp(new Color('#ffffff'), cube.y * 0.09)),
  );
  number.add(blocks);
  const flights = cubes.map((_, i) => ({
    x: Math.sin(i * 12.9) * 5,
    y: 3 + Math.abs(Math.cos(i * 7.7)) * 4,
    z: Math.cos(i * 4.1) * 4,
    wait: 0.55 + i * 0.022,
  }));

  // ---- Sparks and the ring when Ember lands
  const sparks = new InstancedMesh(
    keep(new RoundedBoxGeometry(0.1, 0.1, 0.1, 1, 0.02)),
    keep(new MeshBasicMaterial({ color: look.base })),
    26,
  );
  scene.add(sparks);
  const ringLook = keep(new MeshBasicMaterial({ color: look.light, transparent: true, depthWrite: false }));
  const ring = add(scene, new RingGeometry(0.86, 1, 48), ringLook);
  ring.rotation.x = -Math.PI / 2;

  const dummy = new Object3D();
  let centre = 0;
  function pose(t: number) {
    // Leap in with a spin, squash on landing, then bob.
    const jump = clamp(t / 0.62);
    const landed = Math.max(0, t - 0.62);
    const wobble = Math.exp(-landed * 5) * Math.sin(landed * 22) * (jump === 1 ? 0.24 : 0);
    const hop = landed > 0.9 ? Math.abs(Math.sin((landed - 0.9) * 2.6)) * 0.13 : 0;
    ember.position.set(centre, still ? 0 : -3.2 * (1 - jump) + Math.sin(jump * Math.PI) * 1.5 + hop, 0);
    ember.rotation.y = still ? -0.12 : (1 - backOut(jump)) * -Math.PI * 2 + Math.sin(t * 1.4) * 0.16;
    body.scale.set(1 + wobble * 0.7, 1 - wobble, 1 + wobble * 0.7);
    for (const f of flames) flicker(f.g, f.rest, f.h, t + f.phase, f.sway);
    const blink = t % 2.9 > 2.76 ? 0.12 : 1;
    for (const e of eyes) e.scale.y = blink;
    for (const { arm, side } of arms)
      arm.rotation.z = side * (-0.75 + (still ? 0 : Math.sin(t * 7 + side) * 0.28 * Math.exp(-landed * 0.5)));
    glow.intensity = 14 + Math.sin(t * 11) * 1.6 + Math.sin(t * 17) * 1.1;

    cubes.forEach((cube, i) => {
      const f = flights[i];
      const k = still ? 1 : clamp((t - f.wait) / 0.5);
      const e = backOut(k);
      const wave = still ? 0 : Math.max(0, Math.sin((t - 2.2) * 3 - cube.x * 0.45)) * 0.05 * clamp(t - 2.2);
      dummy.position.set(cube.x * size + f.x * (1 - e), cube.y * size + size / 2 + f.y * (1 - e) + wave, f.z * (1 - e));
      dummy.rotation.set((1 - k) * 5, (1 - k) * 6, 0);
      dummy.scale.setScalar(Math.max(0.001, k));
      dummy.updateMatrix();
      blocks.setMatrixAt(i, dummy.matrix);
    });
    blocks.instanceMatrix.needsUpdate = true;
    number.rotation.y = still ? -0.14 : Math.sin(t * 1.1) * 0.2;

    for (let i = 0; i < sparks.count; i++) {
      const life = (t * (0.32 + (i % 5) * 0.05) + i * 0.37) % 1;
      const a = i * 2.4;
      const out = 0.8 + (i % 4) * 0.22 + life * 0.5;
      dummy.position.set(centre + Math.cos(a) * out, 0.2 + life * 3.6, Math.sin(a) * out * 0.6 - 0.2);
      dummy.rotation.set(t * 2 + i, t + i, 0);
      dummy.scale.setScalar(jump < 1 && !still ? 0.001 : Math.sin(life * Math.PI) * (0.7 + (i % 3) * 0.3) + 0.001);
      dummy.updateMatrix();
      sparks.setMatrixAt(i, dummy.matrix);
    }
    sparks.instanceMatrix.needsUpdate = true;
    const spread = clamp(landed / 0.7);
    ring.position.set(centre, 0.02, 0);
    ring.scale.setScalar(0.6 + spread * 2.2);
    ringLook.opacity = jump === 1 && !still ? (1 - spread) * 0.7 : 0;
  }

  function layout() {
    const w = canvas.clientWidth || 300;
    const h = canvas.clientHeight || 220;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Side by side when there is room, otherwise the number stands in front.
    const wide = camera.aspect > 1.25;
    const digits = String(streak).length;
    centre = wide ? -0.75 - digits * 0.5 : 0;
    number.position.set(wide ? 1.15 : 0, wide ? 0.55 : -1.75, wide ? 0.3 : 0.9);
    const need = wide ? 3.7 : 5.6;
    const across = wide ? 4.4 + digits * 1.1 : 3.7;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const back = Math.max(need / 2 / tan, across / 2 / tan / camera.aspect);
    const middle = wide ? 1.55 : 0.72;
    camera.position.set(0, middle + 0.7, back + 1);
    camera.lookAt(0, middle, 0);
    camera.updateProjectionMatrix();
  }

  let id = 0;
  let elapsed = 0;
  let last = 0;
  let drawn = 0;
  const render = (now: number) => {
    id = requestAnimationFrame(render);
    if (last) elapsed += Math.min(0.05, (now - last) / 1000);
    last = now;
    // After the entrance, half the frames are enough and save battery.
    if (elapsed > 3 && now - drawn < 30) return;
    drawn = now;
    pose(elapsed);
    renderer.render(scene, camera);
  };
  const once = () => {
    pose(1.2);
    renderer.render(scene, camera);
  };
  const watch =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          layout();
          if (still) once();
        });
  layout();
  watch?.observe(canvas);
  if (still) once();
  else id = requestAnimationFrame(render);

  return () => {
    cancelAnimationFrame(id);
    watch?.disconnect();
    used.forEach((x) => x.dispose());
    blocks.dispose();
    sparks.dispose();
    renderer.dispose();
    // Browsers allow only a few live 3D canvases, so hand this one back now.
    renderer.forceContextLoss();
  };
}
