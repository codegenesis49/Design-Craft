import { R050_SPEC } from '../../../src/examprep/bank/structure';
import type { Term, Unit } from './kit';
import { ta3Diagrams } from './ta2-5-diagrams';
import { reading } from './ta2-5-reading';
import { pages } from './ta3-lesson';
import { questions } from './ta3-questions';

const terms: Term[] = [
  { id: 'data', term: 'Data', specs: ['3.1'], definition: 'Raw facts and figures that have no meaning on their own.', example: '28, 4, 15' },
  { id: 'information', term: 'Information', specs: ['3.1'], definition: 'Data that has been given meaning, by adding context or by processing it.', example: '28 pupils are going on the trip.' },
  { id: 'validation', term: 'Validation', aliases: ['data validation'], specs: ['3.2.2', '3.2.3'], definition: 'An automatic check that data is sensible and follows the rules.', example: 'Rejecting an age of 140.' },
  { id: 'verification', term: 'Verification', aliases: ['data verification'], specs: ['3.2.2', '3.2.4'], definition: 'A check that data has been copied or typed correctly. It is compared with the original or with a second copy.', example: 'Typing an email address twice.' },
  { id: 'extreme-data', term: 'Extreme', aliases: ['extreme data', 'boundary data'], specs: ['3.5.2'], definition: 'Data at the very edge of what is allowed. It should be accepted.', example: '11 and 16 for an age from 11 to 16.' },
];

export const ta3: Unit = {
  name: 'TA3 Data and testing', pages, terms, questions, cards: [], fixes: [], reading: reading.ta3, diagrams: ta3Diagrams,
  specs: R050_SPEC.filter((s) => s.topic === 'TA3'),
};
