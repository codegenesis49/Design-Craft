// Serves a build the way the live host does: the headers in netlify.toml and
// dist/_headers, the forced 404 rules and the 404 page. For local checks only.
//   node scripts/review/serve-dist.mjs <folder> [port] [local api address]
// The third argument replaces the live database address in the policy, for a
// build made with VITE_SUPABASE_URL set to a local test server.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const dir = path.resolve(process.argv[2] ?? 'dist');
const port = Number(process.argv[3] ?? 4260);
const api = process.argv[4];
const toml = fs.readFileSync(path.resolve(import.meta.dirname, '../../netlify.toml'), 'utf8').replace(/^\s*#.*$/gm, '');

const rules = [];
for (const block of toml.split('[[headers]]').slice(1)) {
  const values = [...block.split('[headers.values]')[1].split('[[')[0].matchAll(/^\s*([\w-]+)\s*=\s*"(.*)"\s*$/gm)];
  rules.push([/for = "(.*)"/.exec(block)[1], values.map((m) => [m[1], m[2]])]);
}
let last;
for (const line of fs.existsSync(path.join(dir, '_headers')) ? fs.readFileSync(path.join(dir, '_headers'), 'utf8').split('\n') : [])
  if (line.startsWith('/')) rules.push((last = [line, []]));
  else if (line.trim()) last[1].push([line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim()]);
const blocked = [...toml.matchAll(/from = "(.*)"\s+to = "\/404.html"/g)].map((m) => m[1]);
const matches = (rule, url) => (rule.endsWith('*') ? url.startsWith(rule.slice(0, -1)) : rule === url);

const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', ico: 'image/x-icon', woff: 'font/woff', woff2: 'font/woff2', wasm: 'application/wasm', zip: 'application/zip', txt: 'text/plain', xml: 'application/xml' };
http
  .createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(dir, url.endsWith('/') ? url + 'index.html' : url);
    const found = file.startsWith(dir) && !blocked.some((b) => matches(b, url)) && url !== '/_headers' && fs.existsSync(file) && fs.statSync(file).isFile();
    if (!found) file = path.join(dir, '404.html');
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    for (const [rule, values] of rules)
      if (matches(rule, url))
        for (const [k, v] of values)
          res.setHeader(k, api && k.startsWith('Content-Security') ? v.replaceAll(/https:\/\/\w+\.supabase\.co/g, api).replaceAll(/wss:\/\/\w+\.supabase\.co/g, api.replace('http', 'ws')).replace('; upgrade-insecure-requests', '') : v);
    res.setHeader('Content-Type', types[path.extname(file).slice(1)] ?? 'application/octet-stream');
    res.writeHead(found ? 200 : 404);
    fs.createReadStream(file).pipe(res);
  })
  .listen(port, () => console.log('http://localhost:' + port));
