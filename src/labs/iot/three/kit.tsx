// Building blocks for the IoTCraft scenes: boxes whose textures repeat once
// per metre, rounded boxes for furniture, and one shared set of materials so
// the whole house costs a handful of shader programs.
import { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { brick, carpet, fabric, granite, grass, gravel, paving, soilTex, tarmac, tiles, woodFloor } from './textures';

export type V3 = [number, number, number];

const geos = new Map<string, THREE.BufferGeometry>();

/** A box whose UVs are in metres, so textures keep their real size. */
export function boxGeo(w: number, h: number, d: number) {
  const key = `b${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)}`;
  let g = geos.get(key);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    // faces: +x, -x, +y, -y, +z, -z (4 vertices each)
    const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++)
      for (let v = 0; v < 4; v++) {
        const i = f * 4 + v;
        uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]);
      }
    uv.needsUpdate = true;
    geos.set(key, g);
  }
  return g;
}

export function planeGeo(w: number, d: number, scale = 1) {
  const key = `p${w},${d},${scale}`;
  let g = geos.get(key);
  if (!g) {
    g = new THREE.PlaneGeometry(w, d);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / scale, (uv.getY(i) * d) / scale);
    uv.needsUpdate = true;
    geos.set(key, g);
  }
  return g;
}

export function roundGeo(w: number, h: number, d: number, r = 0.03) {
  const key = `r${w},${h},${d},${r}`;
  let g = geos.get(key);
  if (!g) {
    g = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
    geos.set(key, g);
  }
  return g;
}

type MeshProps = { s: V3; p?: V3; r?: V3; m: THREE.Material | THREE.Material[]; cast?: boolean; recv?: boolean; visible?: boolean };

export function Box({ s, p = [0, 0, 0], r, m, cast = true, recv = true, visible }: MeshProps) {
  return <mesh geometry={boxGeo(...s)} position={p} rotation={r} material={m} castShadow={cast} receiveShadow={recv} visible={visible} />;
}

export function RBox({ s, p = [0, 0, 0], r, m, rad = 0.03, cast = true, recv = true }: MeshProps & { rad?: number }) {
  return <mesh geometry={roundGeo(s[0], s[1], s[2], rad)} position={p} rotation={r} material={m} castShadow={cast} receiveShadow={recv} />;
}

export function Cyl({ rt, rb = rt, h, p = [0, 0, 0], r, m, seg = 24, cast = true }: { rt: number; rb?: number; h: number; p?: V3; r?: V3; m: THREE.Material; seg?: number; cast?: boolean }) {
  return (
    <mesh position={p} rotation={r} material={m} castShadow={cast} receiveShadow>
      <cylinderGeometry args={[rt, rb, h, seg]} />
    </mesh>
  );
}

function tex(t: THREE.Texture, scale = 1) {
  if (scale === 1) return t;
  const c = t.clone();
  c.repeat.set(1 / scale, 1 / scale);
  c.needsUpdate = true;
  return c;
}

let shared: ReturnType<typeof build> | null = null;

function build() {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  return {
    paint: std({ color: '#f1ede4', roughness: 0.92 }),
    paintWarm: std({ color: '#ece3d3', roughness: 0.92 }),
    paintSage: std({ color: '#c9d3c0', roughness: 0.92 }),
    paintBlue: std({ color: '#cdd8e3', roughness: 0.92 }),
    brick: std({ map: brick(), roughness: 0.95 }),
    wallTop: std({ color: '#d9d2c5', roughness: 1 }),
    ghost: std({ color: '#f4efe6', transparent: true, opacity: 0.12, depthWrite: false, roughness: 1 }),
    floorOak: std({ map: tex(woodFloor('#b98a5c'), 1.2), roughness: 0.55 }),
    floorAsh: std({ map: tex(woodFloor('#c9a57a'), 1.2), roughness: 0.55 }),
    floorKitchen: std({ map: tiles('#d8d3ca', '#9e978b', 3), roughness: 0.35 }),
    floorBath: std({ map: tiles('#eef0f1', '#b9bec2', 5), roughness: 0.25 }),
    carpetBed: std({ map: carpet('#cbbfae'), roughness: 1 }),
    rugLiving: std({ map: carpet('#7e8fa6'), roughness: 1 }),
    rugBed: std({ map: carpet('#b8796b'), roughness: 1 }),
    mat: std({ map: carpet('#3b3530'), roughness: 1 }),
    frame: std({ color: '#f7f7f4', roughness: 0.35 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#cfe6f3', transparent: true, opacity: 0.22, roughness: 0.03, metalness: 0, reflectivity: 0.9, depthWrite: false }),
    frosted: std({ color: '#e8f1f5', transparent: true, opacity: 0.6, roughness: 0.6 }),
    woodDark: std({ color: '#5a3d2b', roughness: 0.6 }),
    woodMid: std({ color: '#8b5e3c', roughness: 0.55 }),
    woodLight: std({ color: '#c9a479', roughness: 0.6 }),
    oak: std({ map: tex(woodFloor('#b58658'), 1.6), roughness: 0.5 }),
    cabinet: std({ color: '#e7e1d4', roughness: 0.45 }),
    cabinetSage: std({ color: '#8fa391', roughness: 0.45 }),
    worktop: std({ map: granite(), roughness: 0.25, metalness: 0.1 }),
    steel: std({ color: '#c9ccd1', metalness: 0.95, roughness: 0.28 }),
    chrome: std({ color: '#e5e7ea', metalness: 1, roughness: 0.12 }),
    blackGloss: std({ color: '#0d0f12', roughness: 0.12, metalness: 0.2 }),
    blackMatte: std({ color: '#1d1f23', roughness: 0.7 }),
    ceramic: std({ color: '#fbfbfa', roughness: 0.12 }),
    white: std({ color: '#f5f5f2', roughness: 0.45 }),
    plastic: std({ color: '#f3f4f2', roughness: 0.35 }),
    sofa: std({ map: fabric('#5d6b80'), roughness: 0.95 }),
    cushion: std({ map: fabric('#d9a441'), roughness: 0.95 }),
    duvet: std({ map: fabric('#e9e3d6'), roughness: 0.95 }),
    throw: std({ map: fabric('#5f7f6a'), roughness: 0.95 }),
    pillow: std({ map: fabric('#f6f3ec'), roughness: 0.95 }),
    curtain: std({ map: fabric('#8f9c8a'), roughness: 0.95, side: THREE.DoubleSide }),
    coat: std({ map: fabric('#384152'), roughness: 0.95 }),
    coat2: std({ map: fabric('#9a4b3c'), roughness: 0.95 }),
    shade: std({ color: '#efe6d2', roughness: 0.9, side: THREE.DoubleSide }),
    shadeOn: std({ color: '#fff3d6', emissive: '#ffd58a', emissiveIntensity: 1.2, roughness: 0.9, side: THREE.DoubleSide }),
    bulbOff: std({ color: '#e7e5df', roughness: 0.1, transparent: true, opacity: 0.85 }),
    bulbOn: std({ color: '#fff8e1', emissive: '#ffe1a0', emissiveIntensity: 3 }),
    leaf: std({ color: '#3f7a3a', roughness: 0.8 }),
    leaf2: std({ color: '#2f6b35', roughness: 0.8 }),
    leaf3: std({ color: '#5a8f3f', roughness: 0.8 }),
    trunk: std({ color: '#5b4331', roughness: 0.95 }),
    pot: std({ color: '#b5694a', roughness: 0.8 }),
    potGrey: std({ color: '#6b6f73', roughness: 0.8 }),
    soil: std({ color: '#3d2b1f', roughness: 1 }),
    grass: std({ map: tex(grass(), 2), roughness: 1 }),
    hedge: std({ map: carpet('#355e2b'), roughness: 1 }),
    fence: std({ color: '#7a5a3e', roughness: 0.9 }),
    paving: std({ map: tex(paving(), 1.2), roughness: 0.9 }),
    tarmac: std({ map: tex(tarmac(), 2), roughness: 0.95 }),
    blockPave: std({ map: tiles('#8c7f74', '#5e554d', 6), roughness: 0.9 }),
    kerb: std({ color: '#a8a39b', roughness: 0.9 }),
    concrete: std({ color: '#b8b3aa', roughness: 0.95 }),
    gravel: std({ map: tex(gravel(), 1), roughness: 1 }),
    roadLine: std({ color: '#f2f2ee', roughness: 0.8 }),
    door: std({ color: '#1f3b57', roughness: 0.35 }),
    brass: std({ color: '#c9a24a', metalness: 1, roughness: 0.3 }),
    carPaint: new THREE.MeshPhysicalMaterial({ color: '#8c1d22', metalness: 0.6, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }),
    carGlass: new THREE.MeshPhysicalMaterial({ color: '#1b2430', metalness: 0.2, roughness: 0.05, clearcoat: 1 }),
    tyre: std({ color: '#151515', roughness: 0.9 }),
    lightLens: std({ color: '#fff6dd', emissive: '#fff1c4', emissiveIntensity: 0.4 }),
    rearLens: std({ color: '#7a0f12', emissive: '#a3161b', emissiveIntensity: 0.3 }),
    book: [
      std({ color: '#7a2e2e', roughness: 0.8 }),
      std({ color: '#2e4a7a', roughness: 0.8 }),
      std({ color: '#2f6b4f', roughness: 0.8 }),
      std({ color: '#c49a3c', roughness: 0.8 }),
      std({ color: '#d8d2c4', roughness: 0.8 }),
    ],
    skin: std({ color: '#c68e6a', roughness: 0.7 }),
    skin2: std({ color: '#8a5a3c', roughness: 0.7 }),
    hair: std({ color: '#2b1d14', roughness: 0.8 }),
    jeans: std({ color: '#33445e', roughness: 0.85 }),
    shoe: std({ color: '#2a2622', roughness: 0.6 }),
    shirtTeal: std({ color: '#2a7f78', roughness: 0.85 }),
    hiVis: std({ color: '#f0a020', roughness: 0.7 }),
    trousers: std({ color: '#2d2f33', roughness: 0.85 }),
    cardboard: std({ color: '#b98652', roughness: 0.9 }),
    water: std({ color: '#9fd2ec', roughness: 0.05, transparent: true, opacity: 0.7 }),
    soilBed: std({ map: soilTex(), color: '#6b4a32', roughness: 1 }),
    greenFrame: std({ color: '#e8ece9', roughness: 0.4, metalness: 0.3 }),
    tank: std({ color: '#2f5f3a', roughness: 0.6 }),
    pipe: std({ color: '#1f2a36', roughness: 0.6 }),
  };
}

export type Mats = ReturnType<typeof build>;
export function mats(): Mats {
  if (!shared) shared = build();
  return shared;
}
export const useMats = () => useMemo(mats, []);
