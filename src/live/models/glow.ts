// Eyes that burn or glow, for the modelled characters.
import { AdditiveBlending, BufferAttribute, CanvasTexture, Color, SpriteMaterial, SRGBColorSpace, type MeshStandardMaterial, type SkinnedMesh } from 'three';

export const PURPLE = { halo: ['rgba(170,90,255,.95)', 'rgba(130,50,255,.45)', 'rgba(90,20,255,0)'], eye: ['#ffffff', '#e6ccff', '#a552ff', '#6a16f0'] };
export const EMBER = { halo: ['rgba(255,120,30,.80)', 'rgba(255,60,10,.35)', 'rgba(255,30,0,0)'], eye: ['#fff2b0', '#ffc23c', '#ff7a10', '#f03000'] };
type Fire = typeof PURPLE;

export function halo(fire: Fire) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, fire.halo[0]);
  g.addColorStop(0.25, fire.halo[1]);
  g.addColorStop(1, fire.halo[2]);
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new SpriteMaterial({ map: new CanvasTexture(c), blending: AdditiveBlending, depthWrite: false, toneMapped: false });
}

/** Eyes that shine: brightest in the middle. `both`: the two are one mesh. */
export function eyeLight(o: SkinnedMesh, m: MeshStandardMaterial, fire: Fire, both: boolean) {
  const g = o.geometry;
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const p = g.attributes.position;
  let inner = Infinity;
  for (let i = 0; i < p.count; i++) inner = Math.min(inner, Math.abs(p.getX(i)));
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    // Each eye has the whole picture to itself.
    uv[i * 2] = both ? (Math.abs(x) - inner) / (max.x - inner) : (x - min.x) / (max.x - min.x);
    uv[i * 2 + 1] = (p.getY(i) - min.y) / (max.y - min.y);
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const light = x.createRadialGradient(32, 32, 0, 32, 32, 34);
  for (const [at, col] of [[0, fire.eye[0]], [0.35, fire.eye[1]], [0.7, fire.eye[2]], [1, fire.eye[3]]] as const) light.addColorStop(at, col);
  x.fillStyle = light;
  x.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  Object.assign(m, { emissive: new Color('#ffffff'), emissiveMap: t, emissiveIntensity: 1, toneMapped: false });
}
