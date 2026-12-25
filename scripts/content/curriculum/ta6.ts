import { R050_SPEC } from '../../../src/examprep/bank/structure';
import type { Unit } from './kit';
import { diagrams } from './ta6-diagrams';
import { fixes, reading } from './ta6-fixes';
import { pages } from './ta6-lesson';
import { questions } from './ta6-questions';
import { cards, terms } from './ta6-terms';

export const ta6: Unit = {
  name: 'TA6 Internet of Everything', pages, terms, questions, cards, fixes, reading, diagrams,
  specs: R050_SPEC.filter((s) => s.topic === 'TA6'),
};
