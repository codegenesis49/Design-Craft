// Makes the exported characters smaller without changing how they look: keys
// that a straight line between their neighbours already gives are dropped, and
// numbers are stored in 16 bits or fewer. Any three.js loader reads the result.
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions
//   node pack.mjs FILE.glb...
import { statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, resample } from '@gltf-transform/functions';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const file of process.argv.slice(2)) {
  const before = statSync(file).size;
  const doc = await io.read(file);
  await doc.transform(dedup(), resample({ tolerance: file.includes('-class') ? 2.5e-3 : 4e-4 }), prune({ keepAttributes: false }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeColor: 8, quantizeWeight: 8 }));
  // Turns fit in 16 bits as well.
  for (const a of doc.getRoot().listAnimations())
    for (const c of a.listChannels()) {
      if (c.getTargetPath() !== 'rotation') continue;
      const out = c.getSampler().getOutput();
      const v = out.getArray();
      if (v instanceof Float32Array) out.setArray(Int16Array.from(v, (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767))).setNormalized(true);
    }
  await io.write(file, doc);
  console.log(file, (before / 1048576).toFixed(1), '->', (statSync(file).size / 1048576).toFixed(1), 'MB');
}
