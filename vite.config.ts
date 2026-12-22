import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Workers get their own policy from their own response, not from the page.
const PYODIDE = 'https://cdn.jsdelivr.net/npm/pyodide@314.0.8/';
const workerPolicy = {
  // Pupil Python: may load the Python runtime and nothing else.
  'python.worker-': `default-src 'none'; script-src 'self' 'wasm-unsafe-eval' ${PYODIDE}; connect-src 'self' ${PYODIDE}`,
  // SQLCraft: may load its own SQLite file and nothing else.
  'engine.worker-': "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'",
};

/**
 * Writes dist/_headers with a one-year cache rule for each hashed file that
 * exists. A wildcard would also match missing files, and browsers would then
 * remember "not found" for a year.
 */
function assetHeaders(): Plugin {
  let dir = '';
  return {
    name: 'asset-headers',
    apply: 'build',
    configResolved(c) {
      dir = path.resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      const assets = path.join(dir, 'assets');
      if (!fs.existsSync(assets)) return;
      const rules = fs.readdirSync(assets).sort().map((file) => {
        const policy = Object.entries(workerPolicy).find(([name]) => file.startsWith(name))?.[1];
        return (
          `/assets/${file}\n  Cache-Control: public, max-age=31536000, immutable\n` +
          (policy ? `  Content-Security-Policy: ${policy}\n` : '')
        );
      });
      fs.writeFileSync(path.join(dir, '_headers'), rules.join('\n'));
    },
  };
}

export default defineConfig({
  plugins: [react(), assetHeaders()],
  base: './',
  // Source maps would publish the original source with the site.
  build: { sourcemap: false },
  test: {
    environment: 'node',
    setupFiles: ['src/tests/setup-bank.ts'],
    include: ['src/tests/**/*.test.{ts,tsx}'],
  },
} as any);
