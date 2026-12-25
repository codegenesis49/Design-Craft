import { R050_SPEC } from '../../../src/examprep/bank/structure';
import type { Unit } from './kit';
import { diagrams } from './ta1-diagrams';
import { fixes, reading } from './ta1-fixes';
import { pages } from './ta1-lesson';
import { practicals } from './ta1-practicals';
import { questions } from './ta1-questions';
import { cards, terms } from './ta1-terms';

export const ta1: Unit = { name: 'TA1 Design tools', pages, terms, questions, cards, fixes, reading, diagrams, practicals, specs: R050_SPEC.filter((s) => s.topic === 'TA1') };
