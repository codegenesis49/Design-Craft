// Makes the dressed heroes lighter, and adds a second, much lighter version for small pictures.
//   node slim.mjs <folder of meshoptimizer> file.bin …
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [lib, ...files] = process.argv.slice(2);
const { MeshoptSimplifier: S } = await import(pathToFileURL(path.resolve(lib, 'meshopt_simplifier.js')));
await S.ready;
const KIND = { Int16Array, Uint16Array, Int8Array, Uint8Array, Uint32Array };
for (const file of files) {
  const b = fs.readFileSync(file);
  const size = b.readUInt32LE(0);
  const head = JSON.parse(b.subarray(4, 4 + size));
  const get = (name) => {
    const [, k, at, n] = head.parts.find((p) => p[0] === name);
    return new KIND[k](b.buffer.slice(b.byteOffset + 4 + size + at, b.byteOffset + 4 + size + at + n * KIND[k].BYTES_PER_ELEMENT));
  };
  const n = head.n;
  const position = Float32Array.from(get('position'), (v) => v / 100);
  const normal = get('normal');
  const mat = get('mat');
  const paint = get('colour');
  const extra = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) for (let a = 0; a < 5; a++) extra[i * 5 + a] = a < 3 ? normal[i * 4 + a] / 127 : a < 4 ? mat[i * 4 + 3] / 32 : paint[i * 4 + 3] / 255;
  const index = Uint32Array.from(get('index'));
  const slim = (share, error, w) => S.simplifyWithAttributes(index, position, 3, extra, 5, [w, w, w, 0, 0.1], null, Math.floor((index.length * share) / 3) * 3, error, ['Prune'])[0];
  const large = slim(Math.min(1, (26000 * 3) / index.length), 0.02, 0.35);
  const light = slim(Math.min(1, (6000 * 3) / index.length), 0.06, 0.15);
  // A point on a tiny sliver can have a wild direction, which glints. Those
  // take the direction of the larger triangles around them.
  const sum = new Map();
  const spot = (v) => `${position[v * 3]} ${position[v * 3 + 1]} ${position[v * 3 + 2]}`;
  for (let i = 0; i < large.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => large[i + k] * 3);
    const u = [0, 1, 2].map((k) => position[b + k] - position[a + k]);
    const w = [0, 1, 2].map((k) => position[c + k] - position[a + k]);
    const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const v of [a / 3, b / 3, c / 3]) {
      const t = sum.get(spot(v)) ?? [0, 0, 0];
      f.forEach((x, k) => (t[k] += x));
      sum.set(spot(v), t);
    }
  }
  let mended = 0;
  for (const v of new Set(large)) {
    const t = sum.get(spot(v));
    const l = Math.hypot(...t) || 1;
    if (t.reduce((d, x, k) => d + (x / l) * normal[v * 4 + k], 0) > 127 * 0.72) continue;
    mended++;
    t.forEach((x, k) => (normal[v * 4 + k] = Math.round((x / l) * 127)));
  }
  // Points nobody uses are dropped, and the rest are put in the order they are drawn.
  const to = new Int32Array(n).fill(-1);
  const keep = [];
  for (const list of [large, light]) for (const v of list) if (to[v] < 0) to[v] = keep.push(v) - 1;
  const parts = [];
  const blobs = [];
  let at = 0;
  const put = (name, data) => {
    const pad = (4 - (at % 4)) % 4;
    if (pad) blobs.push(Buffer.alloc(pad));
    at += pad;
    parts.push([name, data.constructor.name, at, data.length]);
    blobs.push(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
    at += data.byteLength;
  };
  for (const [name, w] of [['position', 3], ['normal', 4], ['skinIndex', 4], ['skinWeight', 4], ['colour', 4], ['mat', 4]]) {
    const from = name === 'normal' ? normal : get(name);
    const out = new from.constructor(keep.length * w);
    keep.forEach((v, i) => { for (let a = 0; a < w; a++) out[i * w + a] = from[v * w + a]; });
    put(name, out);
  }
  const Index = keep.length < 65536 ? Uint16Array : Uint32Array;
  put('index', Index.from(large, (v) => to[v]));
  put('light', Index.from(light, (v) => to[v]));
  for (const [name] of head.parts.filter((p) => p[0].startsWith('list:'))) {
    const list = get(name), by = get(name.replace('list:', 'by:'));
    const l = [], d = [];
    list.forEach((v, i) => { if (to[v] >= 0) { l.push(to[v]); d.push(by[i * 3], by[i * 3 + 1], by[i * 3 + 2]); } });
    put(name, Uint16Array.from(l));
    put(name.replace('list:', 'by:'), Int16Array.from(d));
  }
  let json = Buffer.from(JSON.stringify({ ...head, n: keep.length, parts }));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
  const len = Buffer.alloc(4);
  len.writeUInt32LE(json.length);
  fs.writeFileSync(file, Buffer.concat([len, json, ...blobs]));
  console.log(path.basename(file), keep.length, 'points', large.length / 3, 'and', light.length / 3, 'triangles', mended, 'mended', Math.round((at + json.length) / 1024), 'KB');
}
