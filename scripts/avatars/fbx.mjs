// Reads an FBX file in Node, without its pictures.
import fs from 'node:fs';

globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(_) {} }) };
globalThis.window = globalThis;
globalThis.self = globalThis;
console.warn = () => {};
export const T = await import('three');
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
export const load = (file) => {
  const b = fs.readFileSync(file);
  return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
};
