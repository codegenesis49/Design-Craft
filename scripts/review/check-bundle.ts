// Fails if a build contains the wording or an answer of any ExamPrep question.
//   npx vite build --outDir /tmp/dist && npx vite-node scripts/review/check-bundle.ts /tmp/dist
import fs from 'node:fs';
import path from 'node:path';
import { families } from '../content/lessons/families';
import { rowsOf } from '../content/lessons/kit';
import { library } from '../content/lessons/lessons';
import { bundledFlashcards } from '../content/flashcards/r050';
import { paperOneCards } from '../content/flashcards/paper-one';
import { paperTwoCards } from '../content/flashcards/paper-two';
import { source, sourceCsItems } from '../content/source';
import { quickRecall } from '../content/quick-recall';
import { independent02 } from '../content/new-papers/independent-02';
import { mock02 } from '../content/new-papers/mock-02';
import { specials01 } from '../content/new-papers/specials-01';
import { pages } from '../content/quick-marks/pages';
import { questions as quickMarks } from '../content/quick-marks/questions';
import { questions as ta6 } from '../content/curriculum/ta6-questions';
import { questions as ta1 } from '../content/curriculum/ta1-questions';
import { questions as ta2 } from '../content/curriculum/ta2-questions';
import { questions as ta3 } from '../content/curriculum/ta3-questions';
import { questions as ta4 } from '../content/curriculum/ta4-questions';
import { questions as ta5 } from '../content/curriculum/ta5-questions';

const dir = process.argv[2] ?? 'dist';
const text = fs.readdirSync(dir, { recursive: true }).map(String)
  .filter((f) => /\.(js|json|html|css|map)$/.test(f) && !f.includes('pyodide'))
  .map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n')
  .replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
const items = [...source.items, ...sourceCsItems, ...quickRecall, ...independent02.items, ...mock02.items, ...specials01.items, ...quickMarks, ...ta6, ...ta1, ...ta2, ...ta3, ...ta4, ...ta5];
// Command-word pages stay in the app, and share some stock phrases.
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
for (const c of [...bundledFlashcards, ...paperOneCards, ...paperTwoCards])
  for (const part of [c.front, c.back]) {
    const run = part.split(/['"`\\\n$]/).sort((a, b) => b.length - a.length)[0];
    if (run.length >= 45 && text.includes(run) && !open.includes(run)) found.add(`card ${c.id}: ${run.slice(0, 90)}`);
  }
// Ready-made lessons and question families live in the database too.
const lessonText = [...families.flatMap(rowsOf).map((q) => q.prompt), ...pages.flatMap((p) => p.body.sections.map((s) => s.text)),
  ...library.flatMap((l) => l.list.flatMap((b) => [...Object.values(b.notes ?? {}), ...b.tasks.flatMap((t) => (t.kind === 'own' ? [t.q.prompt] : []))]))];
// LogicCraft's own quiz, which is part of the app, asks one of the same questions.
const logic = fs.readFileSync(path.resolve(import.meta.dirname, '../../src/labs/logic/challenges.ts'), 'utf8');
for (const t of lessonText) {
  const run = String(t).split(/['"`\\\n$]/).sort((a, b) => b.length - a.length)[0];
  if (run.length >= 45 && text.includes(run) && !logic.includes(run)) found.add(`lesson: ${run.slice(0, 90)}`);
}
for (const f of found) console.error(f);
console.log(found.size ? `${found.size} leaks` : `✓ none of ${items.length} questions, or ${lessonText.length} lesson notes and questions, is in the build`);
process.exitCode = found.size ? 1 : 0;
