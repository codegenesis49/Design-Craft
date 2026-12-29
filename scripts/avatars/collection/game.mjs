// Puts a finished character into the games: public/avatars/<ID>m.glb (one on
// the screen), <ID>s.glb (a whole class) and <ID>a.bin (the moves, for both).
//   node game.mjs OUT name ID PUBLIC      (after build.py ... move and pack.mjs)
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';

const [out, name, id, to] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const KINDS = { rotation: 'q', translation: 'p', scale: 's' };

// ---- The moves, at even steps, so that no times have to be kept
const moves = (await io.read(`${out}/${name}.glb`)).getRoot().listAnimations();
const clips = [];
const parts = [];
let size = 0;
for (const a of moves) {
  const tracks = [];
  const channels = a.listChannels();
  const long = Math.max(...channels.map((c) => c.getSampler().getInput().getMax([])[0]));
  const steps = Math.max(2, Math.round(long * (/Run|Sprint/.test(a.getName()) ? 30 : 20)) + 1);
  for (const c of channels) {
    const s = c.getSampler();
    const kind = KINDS[c.getTargetPath()];
    const n = kind === 'q' ? 4 : 3;
    const T = s.getInput();
    const V = s.getOutput();
    const at = [];
    const row = (i) => V.getElement(i, []);
    let i = 0;
    for (let k = 0; k < steps; k++) {
      const t = (k / (steps - 1)) * long;
      while (i < T.getCount() - 2 && T.getElement(i + 1, [])[0] < t) i++;
      const j = Math.min(i + 1, T.getCount() - 1);
      const [t0, t1] = [T.getElement(i, [])[0], T.getElement(j, [])[0]];
      const u = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 0;
      const [x, y] = [row(i), row(j)];
      const sign = kind === 'q' && x.reduce((m, v, q) => m + v * y[q], 0) < 0 ? -1 : 1;
      const v = x.map((w, q) => w * (1 - u) + y[q] * sign * u);
      const len = kind === 'q' ? Math.hypot(...v) || 1 : 1;
      at.push(...v.map((w) => w / len));
    }
    const still = at.every((v, q) => Math.abs(v - at[q % n]) < (kind === 'q' ? 4e-4 : 1e-4));
    const values = still ? at.slice(0, n) : at;
    const data = kind === 'q' ? Int16Array.from(values, (v) => Math.round(v * 32767)) : Float32Array.from(values);
    tracks.push([c.getTargetNode().getName(), kind, still ? 1 : steps]);
    parts.push(Buffer.from(data.buffer));
    size += data.byteLength;
  }
  clips.push({ name: a.getName(), long, tracks });
}
let head = Buffer.from(JSON.stringify(clips));
head = Buffer.concat([head, Buffer.alloc((4 - (head.length % 4)) % 4, 32)]);
const first = Buffer.alloc(4);
first.writeUInt32LE(head.length);
writeFileSync(`${to}/${id}a.bin`, Buffer.concat([first, head, ...parts]));

// ---- The figure without them, in two sizes
for (const [from, q] of [['school', 'm'], ['class', 's']]) {
  const doc = await io.read(`${out}/${name}-${from}.glb`);
  for (const a of doc.getRoot().listAnimations()) {
    for (const k of a.listSamplers()) {
      k.getInput()?.dispose();
      k.getOutput()?.dispose();
      k.dispose();
    }
    for (const c of a.listChannels()) c.dispose();
    a.dispose();
  }
  await doc.transform(prune({ keepAttributes: true, keepLeaves: true }));
  await io.write(`${to}/${id}${q}.glb`, doc);
}
console.log(id, name, ['m.glb', 's.glb', 'a.bin'].map((f) => `${f} ${Math.round(statSync(`${to}/${id}${f}`).size / 1024)} KB`).join(', '));
