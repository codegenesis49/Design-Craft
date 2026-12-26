// Shapes and paint for everything modelled in code.
import {
  BoxGeometry,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Shapes and colours are shared by every character on the page.
const shapes = new Map<string, BufferGeometry>();
export const shape = (key: string, make: () => BufferGeometry) => {
  let g = shapes.get(key);
  if (!g) shapes.set(key, (g = make()));
  return g;
};
const paints = new Map<string, Material>();
export const paint = (color: string, gloss = 0.42, glow = 0.1) => {
  const key = `${color} ${gloss} ${glow}`;
  let m = paints.get(key);
  if (!m)
    paints.set(
      key,
      (m = new MeshStandardMaterial({ color, roughness: gloss, emissive: color, emissiveIntensity: glow })),
    );
  return m;
};
export const flat = (color: string, opacity = 1) => {
  const key = `flat ${color} ${opacity}`;
  let m = paints.get(key);
  if (!m)
    paints.set(key, (m = new MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 })));
  return m;
};
export const mix = (a: string, b: string, k: number) =>
  '#' + new Color(a).lerp(new Color(b), k).getHexString();

export type V = [number, number, number];
export class Kit {
  constructor(public into: Group) {}
  put(g: BufferGeometry, m: Material, [x, y, z]: V, s: V = [1, 1, 1], r: V = [0, 0, 0]) {
    const mesh = new Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.scale.set(...s);
    mesh.rotation.set(...r);
    this.into.add(mesh);
    return mesh;
  }
  ball(m: Material, at: V, s: V, r?: V) {
    return this.put(shape('ball', () => new SphereGeometry(1, 36, 26)), m, at, s, r);
  }
  box(m: Material, at: V, [w, h, d]: V, round = 0.2, r?: V) {
    return this.put(
      round
        ? shape(`rbox ${w} ${h} ${d} ${round}`, () => new RoundedBoxGeometry(w, h, d, 4, round))
        : shape(`box ${w} ${h} ${d}`, () => new BoxGeometry(w, h, d)),
      m, at, undefined, r,
    );
  }
  cone(m: Material, at: V, radius: number, height: number, r?: V, sides = 20, s?: V) {
    return this.put(shape(`cone ${sides}`, () => new ConeGeometry(1, 1, sides)), m, at, s ?? [radius, height, radius], r);
  }
  tube(m: Material, at: V, top: number, bottom: number, height: number, r?: V) {
    return this.put(shape(`tube ${top} ${bottom} ${height}`, () => new CylinderGeometry(top, bottom, height, 28)), m, at, undefined, r);
  }
  pill(m: Material, at: V, radius: number, length: number, r?: V) {
    return this.put(shape(`pill ${radius} ${length}`, () => new CapsuleGeometry(radius, length, 6, 14)), m, at, undefined, r);
  }
  ring(m: Material, at: V, radius: number, thick: number, arc = Math.PI * 2, r?: V) {
    return this.put(shape(`ring ${radius} ${thick} ${arc}`, () => new TorusGeometry(radius, thick, 10, 30, arc)), m, at, undefined, r);
  }
}

export const INK = '#23193a';
export const WHITE = '#fbfbff';

export const white = () => paint(WHITE, 0.5);
export const ink = () => paint(INK, 0.22, 0);
