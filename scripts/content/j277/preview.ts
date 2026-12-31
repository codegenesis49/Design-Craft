import { writeFileSync, mkdirSync } from 'node:fs';
import { PICTURES } from './pictures';
mkdirSync('/tmp/w/pics', { recursive: true });
const names = Object.keys(PICTURES);
for (const n of names) writeFileSync(`/tmp/w/pics/${n}.svg`, PICTURES[n].svg);
for (let p = 0; p * 10 < names.length; p++) writeFileSync(`/tmp/w/pics/sheet${p}.html`, '<body style="margin:8px;display:grid;grid-template-columns:repeat(2,1fr);gap:10px;font:14px sans-serif">' + names.slice(p * 10, p * 10 + 10).map((n) => `<div>${n}<img style="width:100%" src="${n}.svg"></div>`).join(''));
console.log(names.length, names.join(' '));
