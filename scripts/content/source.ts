// The original ExamPrep questions, with their answers. They seed the database
// and feed the tests. Nothing under src/ may import this file: whatever the
// website imports can be read by anyone who opens it.
import { LEGACY_META, R050_SPEC } from '../../src/examprep/bank/structure';
import { papers } from '../../src/examprep/bank/papers';
import { qualifications, topics } from '../../src/examprep/bank/r050-topics';
import type { BankData } from '../../src/examprep/bank';
import type { Item } from '../../src/examprep/types';
import { contexts } from './bank/r050-contexts';
import { bookletContexts, bookletItems } from './bank/r050-booklets';
import { hciPractice } from './bank/r050-hci-practice';
import { items as rawItems } from './bank/r050-items';
import { originalItems } from './bank/r050-originals';
import { round3Contexts, round3Items } from './bank/r050-round3';
export { csItems as sourceCsItems } from './bank/j277';

/** Every item carries its structure tags (spec code, OCR format, section). */
const items = [...rawItems, ...bookletItems, ...originalItems, ...round3Items, ...hciPractice].map((i) => {
  const meta = LEGACY_META[i.id];
  return {
    ...i,
    spec: i.spec ?? meta?.spec,
    format: i.format ?? meta?.format,
    section: i.section ?? meta?.section,
    status: i.status ?? 'draft',
  } as Item;
});

export const source: BankData = {
  items,
  papers,
  contexts: { ...contexts, ...bookletContexts, ...round3Contexts },
  qualifications,
  topics,
  specs: R050_SPEC.map((s) => ({ ...s, course: 'j836-r050' })),
};
