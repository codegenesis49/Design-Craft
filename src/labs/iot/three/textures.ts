// Procedural textures for IoTCraft, drawn once on canvases: no image files to
// download, no licences, and every school laptop gets the same look. Each
// texture covers one metre, so a surface repeats it once per metre.
import * as THREE from 'three';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const cache = new Map<string, THREE.Texture>();

function make(key: string, size: number, draw: (ctx: CanvasRenderingContext2D, r: () => number, n: number) => void, colour = true) {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, rng(key.length * 7919 + size), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

const shade = (hex: string, k: number) => {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, k);
  return `#${c.getHexString()}`;
};

function speckle(ctx: CanvasRenderingContext2D, r: () => number, n: number, count: number, base: string, spread: number, size = 2) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = shade(base, (r() - 0.5) * spread);
    ctx.globalAlpha = 0.35 + r() * 0.4;
    ctx.fillRect(r() * n, r() * n, size * (0.5 + r()), size * (0.5 + r()));
  }
  ctx.globalAlpha = 1;
}

/** Oak floorboards, about 14 cm wide. */
export const woodFloor = (base = '#b8875a') =>
  make(`wood${base}`, 1024, (ctx, r, n) => {
    const rows = 7;
    const h = n / rows;
    for (let y = 0; y < rows; y++) {
      let x = -r() * n;
      while (x < n) {
        const w = n * (0.45 + r() * 0.6);
        const tone = shade(base, (r() - 0.5) * 0.12);
        ctx.fillStyle = tone;
        ctx.fillRect(x, y * h, w, h);
        // grain
        for (let g = 0; g < 14; g++) {
          ctx.strokeStyle = shade(tone, -0.05 - r() * 0.08);
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = 0.6 + r() * 1.4;
          ctx.beginPath();
          const gy = y * h + r() * h;
          ctx.moveTo(x, gy);
          for (let k = 0; k <= 8; k++) ctx.lineTo(x + (w * k) / 8, gy + Math.sin(k * 0.9 + r() * 2) * 2.2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(40,25,10,0.55)';
        ctx.fillRect(x, y * h, 2, h);
        x += w;
      }
      ctx.fillStyle = 'rgba(40,25,10,0.6)';
      ctx.fillRect(0, y * h, n, 2);
    }
  });

/** Square tiles with grout. */
export const tiles = (base = '#e8e4dc', grout = '#b9b2a6', per = 4) =>
  make(`tiles${base}${grout}${per}`, 512, (ctx, r, n) => {
    ctx.fillStyle = grout;
    ctx.fillRect(0, 0, n, n);
    const s = n / per;
    for (let y = 0; y < per; y++)
      for (let x = 0; x < per; x++) {
        const g = ctx.createLinearGradient(x * s, y * s, x * s + s, y * s + s);
        const t = shade(base, (r() - 0.5) * 0.05);
        g.addColorStop(0, shade(t, 0.03));
        g.addColorStop(1, shade(t, -0.03));
        ctx.fillStyle = g;
        ctx.fillRect(x * s + 3, y * s + 3, s - 6, s - 6);
      }
    speckle(ctx, r, n, 1400, base, 0.08, 2);
  });

/** Red brick in stretcher bond. */
export const brick = () =>
  make('brick', 1024, (ctx, r, n) => {
    ctx.fillStyle = '#cfc6b8';
    ctx.fillRect(0, 0, n, n);
    const rows = 13;
    const h = n / rows;
    const w = n / 4.4;
    for (let y = 0; y < rows; y++) {
      const off = y % 2 ? w / 2 : 0;
      for (let x = -off; x < n; x += w) {
        const base = ['#9c4a32', '#a8553a', '#8e412c', '#b0603f', '#94503a'][Math.floor(r() * 5)];
        ctx.fillStyle = shade(base, (r() - 0.5) * 0.08);
        ctx.fillRect(x + 4, y * h + 4, w - 8, h - 8);
        for (let i = 0; i < 40; i++) {
          ctx.fillStyle = shade(base, (r() - 0.5) * 0.2);
          ctx.globalAlpha = 0.5;
          ctx.fillRect(x + 4 + r() * (w - 10), y * h + 4 + r() * (h - 10), 3, 2);
        }
        ctx.globalAlpha = 1;
      }
    }
  });

/** Lawn grass. */
export const grass = () =>
  make('grass', 512, (ctx, r, n) => {
    ctx.fillStyle = '#5e8f3e';
    ctx.fillRect(0, 0, n, n);
    for (let i = 0; i < 9000; i++) {
      ctx.strokeStyle = shade(['#5e8f3e', '#6fa34a', '#4f7d33', '#7aab52'][Math.floor(r() * 4)], (r() - 0.5) * 0.1);
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 1;
      const x = r() * n;
      const y = r() * n;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (r() - 0.5) * 3, y - 3 - r() * 5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });

/** Soft carpet or rug fibres. */
export const carpet = (base: string) =>
  make(`carpet${base}`, 256, (ctx, r, n) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, n, n);
    speckle(ctx, r, n, 6000, base, 0.12, 1.4);
  });

/** Woven fabric for sofas, duvets and curtains. */
export const fabric = (base: string) =>
  make(`fabric${base}`, 256, (ctx, r, n) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, n, n);
    for (let y = 0; y < n; y += 3) {
      ctx.fillStyle = shade(base, y % 6 ? 0.02 : -0.03);
      ctx.fillRect(0, y, n, 1);
    }
    for (let x = 0; x < n; x += 3) {
      ctx.fillStyle = shade(base, x % 6 ? -0.02 : 0.02);
      ctx.globalAlpha = 0.5;
      ctx.fillRect(x, 0, 1, n);
    }
    ctx.globalAlpha = 1;
    speckle(ctx, r, n, 1500, base, 0.08, 1);
  });

/** Concrete paving slabs. */
export const paving = () =>
  make('paving', 512, (ctx, r, n) => {
    ctx.fillStyle = '#8f8a82';
    ctx.fillRect(0, 0, n, n);
    const s = n / 2;
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 2; x++) {
        ctx.fillStyle = shade('#bdb6aa', (r() - 0.5) * 0.06);
        ctx.fillRect(x * s + 3, y * s + 3, s - 6, s - 6);
      }
    speckle(ctx, r, n, 5000, '#b3ab9f', 0.16, 2);
  });

/** Road surface. */
export const tarmac = () =>
  make('tarmac', 256, (ctx, r, n) => {
    ctx.fillStyle = '#3d3f43';
    ctx.fillRect(0, 0, n, n);
    speckle(ctx, r, n, 5000, '#4a4c50', 0.25, 1.5);
  });

/** Gravel for paths and the greenhouse floor. */
export const gravel = () =>
  make('gravel', 256, (ctx, r, n) => {
    ctx.fillStyle = '#b9b0a0';
    ctx.fillRect(0, 0, n, n);
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = shade(['#b9b0a0', '#a39a8a', '#d0c8b8', '#8f8778'][Math.floor(r() * 4)], 0);
      ctx.beginPath();
      ctx.arc(r() * n, r() * n, 1 + r() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  });

/** Dark soil. */
export const soilTex = () =>
  make('soil', 256, (ctx, r, n) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, n, n);
    speckle(ctx, r, n, 7000, '#cfcfcf', 0.5, 2);
  });

/** Stone worktop. */
export const granite = () =>
  make('granite', 256, (ctx, r, n) => {
    ctx.fillStyle = '#2c2d30';
    ctx.fillRect(0, 0, n, n);
    speckle(ctx, r, n, 4000, '#55575c', 0.3, 1.6);
  });

/** A phone screen showing the alert, or the lock screen. */
export function phoneScreen(alert: boolean, time: string) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#1e3a8a');
  g.addColorStop(1, '#0f766e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '600 64px Lexend, "Segoe UI", sans-serif';
  ctx.fillText(time, 128, 130);
  if (alert) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.roundRect(16, 200, 224, 120, 22);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.font = '600 24px Lexend, "Segoe UI", sans-serif';
    ctx.fillText('Smart home', 128, 238);
    ctx.fillStyle = '#0f172a';
    ctx.font = '400 22px Lexend, "Segoe UI", sans-serif';
    ctx.fillText('Someone is at', 128, 272);
    ctx.fillText('the front door', 128, 300);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
