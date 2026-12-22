// Writes src/examprep/bank/question-index.json: which questions exist, by
// topic and type, with no wording and no answers.
//
//   npx vite-node scripts/content/build-index.ts
import fs from 'node:fs';
import path from 'node:path';
import { toStub } from '../../src/examprep/content/map';
import { source, sourceCsItems } from './source';

const index = {
  items: source.items.map(toStub),
  cs: sourceCsItems.map(toStub),
  scenarios: Object.values(source.contexts).map((c) => ({ id: c.id, title: c.title })),
};
const file = path.resolve(import.meta.dirname, '../../src/examprep/bank/question-index.json');
fs.writeFileSync(file, JSON.stringify(index, null, 0).replace(/\},\{/g, '},\n{') + '\n');
console.log(index.items.length + index.cs.length, 'questions,', Math.round(fs.statSync(file).size / 1024) + ' KB');
