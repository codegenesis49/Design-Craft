// Copies the Pyodide runtime into public/pyodide so CodeCraft can load it
// from the same origin (no CDN: works on restricted school networks).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const from = path.join(root, 'node_modules/pyodide');
const to = path.join(root, 'public/pyodide');
const files = ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'];
fs.mkdirSync(to, { recursive: true });
for (const f of files) {
  const src = path.join(from, f);
  if (!fs.existsSync(src)) {
    console.warn(`copy-pyodide: ${f} missing (run npm install)`);
    continue;
  }
  const dest = path.join(to, f);
  const s = fs.statSync(src);
  if (!fs.existsSync(dest) || fs.statSync(dest).size !== s.size) fs.copyFileSync(src, dest);
}
