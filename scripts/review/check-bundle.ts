// Fails if a build contains the wording or an answer of any ExamPrep question.
//   npx vite build --outDir /tmp/dist && npx vite-node scripts/review/check-bundle.ts /tmp/dist
import fs from 'node:fs';
import path from 'node:path';
import { source, sourceCsItems } from '../content/source';
import { quickRecall } from '../content/quick-recall';
import { independent02 } from '../content/new-papers/independent-02';
import { mock02 } from '../content/new-papers/mock-02';
import { specials01 } from '../content/new-papers/specials-01';

const dir = process.argv[2] ?? 'dist';
const text = fs.readdirSync(dir, { recursive: true }).map(String)
  .filter((f) => /\.(js|json|html|css|map)$/.test(f) && !f.includes('pyodide'))
  .map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n')
  .replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
const items = [...source.items, ...sourceCsItems, ...quickRecall, ...independent02.items, ...mock02.items, ...specials01.items];
// Flashcards and command-word pages stay in the app, and share some stock phrases.
const bank = path.resolve(import.meta.dirname, '../../src/examprep/bank');
const open = fs.readdirSync(bank).map((f) => fs.readFileSync(path.join(bank, f), 'utf8')).join('\n');
const found = new Set<string>();
for (const i of items) {
  const why = 'why' in i ? i.why : undefined;
  for (const part of [i.prompt, i.model, why, ...(('points' in i && i.points) || []).map((p) => p.text)])
    // The longest run without characters that a build may escape.
    for (const run of [(part ?? '').split(/['"`\\\n$]/).sort((a, b) => b.length - a.length)[0]])
      if (run.length >= 45 && text.includes(run) && !open.includes(run)) found.add(`${i.id}: ${run.slice(0, 90)}`);
}
for (const f of found) console.error(f);
console.log(found.size ? `${found.size} leaks` : `✓ none of ${items.length} questions is in the build`);
process.exitCode = found.size ? 1 : 0;
