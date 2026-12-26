// Light and surfaces for the full-screen celebrations: glows, soft smoke and
// painted textures. All drawn here, so there are no picture files to fetch.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NormalBlending,
  PlaneGeometry,
  Points,
  RepeatWrapping,
  SRGBColorSpace,
  ShaderMaterial,
  Vector4,
  type Object3D,
  type Texture,
  type Vector3,
} from 'three';

const made = new Map<string, unknown>();
/** Makes something once and keeps it for the next celebration. */
export function keep<T>(key: string, make: () => T): T {
  if (!made.has(key)) made.set(key, make());
  return made.get(key) as T;
}
/** The same "random" numbers every time. */
export const dice = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

function drawn(key: string, size: number, colour: boolean, draw: (g: CanvasRenderingContext2D, n: number) => void): Texture {
  return keep('texture ' + key, () => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d')!, size);
    const t = new CanvasTexture(c);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.anisotropy = 4;
    if (colour) t.colorSpace = SRGBColorSpace;
    return t;
  });
}
const soft = () =>
  drawn('soft', 128, false, (g, n) => {
    const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    r.addColorStop(0.6, 'rgba(255,255,255,0.12)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, n, n);
  });
const cloud = () =>
  drawn('cloud', 128, false, (g, n) => {
    for (let i = 0; i < 26; i++) {
      const a = dice(i) * 6.3;
      const d = dice(i + 40) * n * 0.24;
      const x = n / 2 + Math.cos(a) * d;
      const y = n / 2 + Math.sin(a) * d;
      const r = g.createRadialGradient(x, y, 0, x, y, n * 0.24);
      r.addColorStop(0, 'rgba(255,255,255,0.22)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, n, n);
    }
  });
/** A twinkle with four long points. */
const twinkle = () =>
  drawn('twinkle', 128, false, (g, n) => {
    const image = g.createImageData(n, n);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = Math.abs((x + 0.5) / n - 0.5) * 2;
        const v = Math.abs((y + 0.5) / n - 0.5) * 2;
        const d = Math.hypot(u, v);
        const rays = Math.max(0, 1 - d) ** 2 * (0.02 / (0.02 + u * v * 4));
        const light = Math.min(1, rays + Math.max(0, 1 - d * 4) ** 1.5);
        image.data.set([255, 255, 255, light * 255], (y * n + x) * 4);
      }
    g.putImageData(image, 0, 0);
  });

const view = new Vector4();
export type Dot = { at: Vector3; size: number; light?: number; tint?: string };
/** Many soft dots of light or smoke, each facing the camera. */
export class Dots {
  points: Points;
  private colours = new Map<string, Color>();
  constructor(
    into: Object3D,
    kind: 'glow' | 'twinkle' | 'smoke',
    private colour: string,
    private count: number,
    private where: (i: number, t: number) => Dot | null,
  ) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('tone', new BufferAttribute(new Float32Array(count * 4), 4));
    g.setAttribute('size', new BufferAttribute(new Float32Array(count), 1));
    const paint = new ShaderMaterial({
      uniforms: { map: { value: { glow: soft, twinkle, smoke: cloud }[kind]() }, tall: { value: 600 } },
      vertexShader: `attribute vec4 tone; attribute float size; uniform float tall; varying vec4 vTone;
        void main() { vTone = tone; vec4 p = modelViewMatrix * vec4( position, 1.0 );
        float grow = length( modelMatrix[ 0 ].xyz );
        gl_PointSize = size * grow * tall * projectionMatrix[ 1 ][ 1 ] / -p.z; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform sampler2D map; varying vec4 vTone;
        void main() { gl_FragColor = vec4( vTone.rgb, vTone.a * texture2D( map, gl_PointCoord ).a );
        #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: kind === 'smoke' ? NormalBlending : AdditiveBlending,
    });
    this.points = new Points(g, paint);
    this.points.frustumCulled = false;
    this.points.renderOrder = kind === 'smoke' ? 1 : 3;
    this.points.onBeforeRender = (r) => void (paint.uniforms.tall.value = r.getCurrentViewport(view).w);
    into.add(this.points);
  }
  free() {
    this.points.geometry.dispose();
    (this.points.material as ShaderMaterial).dispose();
  }
  draw(t: number) {
    const { position, tone, size } = this.points.geometry.attributes as Record<string, BufferAttribute>;
    for (let i = 0; i < this.count; i++) {
      const d = this.where(i, t);
      size.setX(i, d ? d.size : 0);
      if (!d) {
        position.setXYZ(i, 0, 0, 999);
        tone.setW(i, 0);
        continue;
      }
      position.setXYZ(i, d.at.x, d.at.y, d.at.z);
      const hex = d.tint ?? this.colour;
      let c = this.colours.get(hex);
      if (!c) this.colours.set(hex, (c = new Color(hex)));
      tone.setXYZW(i, c.r, c.g, c.b, d.light ?? 1);
    }
    position.needsUpdate = tone.needsUpdate = size.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- Surfaces
export const gold = () =>
  keep('gold', () => new MeshStandardMaterial({ color: '#ffbf3f', metalness: 1, roughness: 0.2, emissive: '#7a4300', emissiveIntensity: 0.45 }));
export const chrome = (color = '#e8ebf5') =>
  keep('chrome ' + color, () => new MeshStandardMaterial({ color, metalness: 1, roughness: 0.18 }));
/** Car paint: a deep colour under a clear, shiny coat. */
export const lacquer = (color: string) =>
  keep('lacquer ' + color, () => new MeshPhysicalMaterial({ color, metalness: 0.35, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06 }));
export const jewel = (color: string) =>
  keep('jewel ' + color, () => new MeshPhysicalMaterial({ color, metalness: 0.1, roughness: 0.04, clearcoat: 1, emissive: color, emissiveIntensity: 0.4, flatShading: true }));

/** Overlapping scales. */
export function scales(color: string, across: number, along: number) {
  return keep(`scales ${color} ${across} ${along}`, () => {
    const paint = (light: boolean) =>
      drawn('scales' + light, 256, light, (g, n) => {
        g.fillStyle = light ? '#7c7c86' : '#000';
        g.fillRect(0, 0, n, n);
        const s = n / 4;
        for (let row = 9; row >= -2; row--)
          for (let i = -1; i < 5; i++) {
            const x = (i + (row % 2 ? 0.5 : 0)) * s + s / 2;
            const y = row * (s / 2);
            const r = g.createRadialGradient(x, y + s * 0.1, s * 0.05, x, y, s * 0.62);
            r.addColorStop(0, light ? '#ffffff' : '#c8c8c8');
            r.addColorStop(0.75, light ? '#c4c4cf' : '#8a8a8a');
            r.addColorStop(1, light ? '#4c4c5a' : '#101010');
            g.fillStyle = r;
            g.beginPath();
            g.ellipse(x, y, s * 0.54, s * 0.62, 0, 0, Math.PI * 2);
            g.fill();
          }
      });
    const own = (t: Texture) => {
      const c = t.clone();
      c.repeat.set(across, along);
      c.needsUpdate = true;
      return c;
    };
    return new MeshPhysicalMaterial({
      color,
      map: own(paint(true)),
      bumpMap: own(paint(false)),
      bumpScale: 3,
      metalness: 0.3,
      roughness: 0.38,
      clearcoat: 0.8,
      clearcoatRoughness: 0.2,
      vertexColors: true,
      emissive: color,
      emissiveIntensity: 0.1,
    });
  });
}
export const planks = () =>
  keep('planks', () => {
    const map = drawn('planks', 256, true, (g, n) => {
      for (let p = 0; p < 4; p++) {
        g.fillStyle = ['#8a4a22', '#7b3f1b', '#955228', '#813f1c'][p];
        g.fillRect(0, (p * n) / 4, n, n / 4);
        for (let i = 0; i < 40; i++) {
          g.strokeStyle = `rgba(${i % 3 ? '40,16,4' : '210,140,80'},${0.1 + dice(i + p * 50) * 0.2})`;
          g.beginPath();
          const y = ((p + dice(i + p * 9)) * n) / 4;
          g.moveTo(0, y);
          g.bezierCurveTo(n / 3, y + dice(i) * 7 - 3, (n * 2) / 3, y - dice(i + 5) * 7 + 3, n, y);
          g.stroke();
        }
        g.fillStyle = 'rgba(20,8,2,0.8)';
        g.fillRect(0, (p * n) / 4, n, 3);
      }
    });
    return new MeshStandardMaterial({ map, bumpMap: map, bumpScale: 2, roughness: 0.62 });
  });
/** Cloud bands, storms and craters for a planet. */
export const planetSkin = () =>
  keep('planet', () => {
    const map = drawn('planet', 512, true, (g, n) => {
      const base = ['#2c0f86', '#5a1fc4', '#3a1599', '#8a2fd0', '#d24fc0', '#6a22c9', '#241077'];
      const image = g.createImageData(n, n);
      const c = new Color();
      const d = new Color();
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const a = (x / n) * Math.PI * 2;
          const v = y / n;
          const swirl = Math.sin(a * 3 + v * 14) * 0.022 + Math.sin(a * 7 - v * 31) * 0.012 + Math.sin(a * 13 + v * 60) * 0.006;
          const band = (v + swirl) * 13;
          const i = Math.floor(band);
          c.set(base[((i % 7) + 7) % 7]).lerp(d.set(base[(((i + 1) % 7) + 7) % 7]), Math.min(1, Math.max(0, (band - i) * 1.6 - 0.3)));
          const grain = 0.94 + Math.sin(a * 40 + band * 9) * 0.04 + dice(x + y * n) * 0.04;
          c.multiplyScalar(grain).convertLinearToSRGB();
          image.data.set([c.r * 255, c.g * 255, c.b * 255, 255], (y * n + x) * 4);
        }
      g.putImageData(image, 0, 0);
    });
    return new MeshPhysicalMaterial({ map, roughness: 0.85, envMapIntensity: 0.5, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.1 });
  });
/** A flat ring of dust, for a planet. */
export const ringSkin = () =>
  keep('ring', () => {
    const map = drawn('ring', 512, true, (g, n) => {
      const r = g.createRadialGradient(n / 2, n / 2, n * 0.3, n / 2, n / 2, n / 2);
      for (let i = 0; i <= 44; i++) {
        const k = i / 44;
        const edge = Math.min(1, k * 8) * Math.min(1, (1 - k) * 8);
        const gap = k > 0.55 && k < 0.61 ? 0.08 : 1;
        r.addColorStop(k, `hsla(${36 + k * 280},95%,${68 + dice(i) * 16}%,${edge * gap * (0.35 + dice(i + 9) * 0.6)})`);
      }
      g.fillStyle = r;
      g.fillRect(0, 0, n, n);
    });
    return new MeshBasicMaterial({ map, transparent: true, side: DoubleSide, depthWrite: false });
  });
/** The thin shine of air round the edge of a planet. */
export const air = (color: string) =>
  keep('air ' + color, () => new ShaderMaterial({
    uniforms: { tint: { value: new Color(color) } },
    vertexShader: 'varying vec3 n; varying vec3 e; void main() { vec4 p = modelViewMatrix * vec4( position, 1.0 ); n = normalize( normalMatrix * normal ); e = normalize( -p.xyz ); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 tint; varying vec3 n; varying vec3 e; void main() { float k = pow( 1.0 - max( 0.0, dot( n, e ) ), 3.0 ); gl_FragColor = vec4( tint, k * 0.95 ); \n#include <colorspace_fragment>\n }',
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  }));
/** Beams of light turning behind something wonderful. */
export function beams(into: Object3D, color: string, count = 14) {
  const paint = keep('beams ' + color + count, () => new ShaderMaterial({
    uniforms: { tint: { value: new Color(color) }, time: { value: 0 }, light: { value: 1 } },
    vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform vec3 tint; uniform float time; uniform float light; varying vec2 p;
      void main() { float d = length( p ) * 2.0; float a = atan( p.y, p.x );
      float ray = 0.5 + 0.5 * sin( a * ${count.toFixed(1)} + time * 0.9 ); ray *= 0.6 + 0.4 * sin( a * ${(count * 0.5 + 1).toFixed(1)} - time * 0.7 );
      float fade = pow( max( 0.0, 1.0 - d ), 1.4 );
      gl_FragColor = vec4( tint, light * fade * ( 0.12 + pow( max( ray, 0.0 ), 2.0 ) * 0.75 ) + light * pow( max( 0.0, 1.0 - d * 1.7 ), 2.5 ) * 0.7 );
      #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  }));
  const mesh = new Mesh(keep('beam plane', () => new PlaneGeometry(1, 1)), paint);
  mesh.renderOrder = -1;
  into.add(mesh);
  return {
    mesh,
    draw(t: number, light: number, size: number) {
      paint.uniforms.time.value = t;
      paint.uniforms.light.value = light;
      mesh.scale.setScalar(Math.max(0.001, size));
    },
  };
}
