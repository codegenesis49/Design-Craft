// Packs recorded movements into one file for the site. See README.md here.
//   node scripts/avatars/pack-clips.mjs <folder of sampled clips> <list.json> <out.bin>
import fs from 'node:fs';
import path from 'node:path';

const [dir, list, out] = process.argv.slice(2);
const FPS = 15;
const chunks = [];
const head = { fps: FPS, bones: null, clips: {} };
let offset = 0;
for (const { name, from, start, end, still } of JSON.parse(fs.readFileSync(list, 'utf8'))) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, `a_${from}.json`), 'utf8'));
  head.bones ??= d.bones;
  // Every file lists the same bones, but not always in the same order.
  const order = head.bones.map((b) => d.bones.indexOf(b));
  const n = Math.max(1, Math.round((end - start) * FPS));
  const hip = d.stand ?? 90;
  const data = new Int16Array(n * (3 + order.length * 3));
  const mid = [0, 2].map((a) => d.root.slice(Math.floor(start * d.fps), Math.ceil(end * d.fps)).reduce((s, p, _, l) => s + p[a] / l.length, 0));
  let at = 0;
  for (let i = 0; i < n; i++) {
    const f = Math.min(d.frames.length - 1, (start + i / FPS) * d.fps);
    const lo = Math.floor(f);
    const hi = Math.min(d.frames.length - 1, lo + 1);
    const k = f - lo;
    const p = d.root[lo].map((v, a) => v + (d.root[hi][a] - v) * k);
    for (const v of [still ? 0 : p[0] - mid[0], p[1], still ? 0 : p[2] - mid[1]]) data[at++] = Math.round((v / hip) * 10000);
    for (const b of order) {
      const q = d.frames[lo].slice(b * 4, b * 4 + 4);
      const r = d.frames[hi].slice(b * 4, b * 4 + 4);
      const side = q.reduce((s, v, a) => s + v * r[a], 0) < 0 ? -1 : 1;
      const m = q.map((v, a) => v + (r[a] * side - v) * k);
      // The fourth number follows from the other three.
      const size = Math.hypot(...m) * (m[3] < 0 ? -1 : 1);
      for (let a = 0; a < 3; a++) data[at++] = Math.round((m[a] / size) * 32767);
    }
  }
  head.clips[name] = { frames: n, offset };
  chunks.push(Buffer.from(data.buffer));
  offset += data.byteLength;
}
let json = Buffer.from(JSON.stringify(head));
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
const size = Buffer.alloc(4);
size.writeUInt32LE(json.length);
fs.writeFileSync(out, Buffer.concat([size, json, ...chunks]));
console.log(Object.keys(head.clips).length, 'clips', Math.round((offset + json.length) / 1024), 'KB');
