import { R050_SPEC } from '../../../src/examprep/bank/structure';
import type { Term, Unit } from './kit';
import { ta2Diagrams } from './ta2-5-diagrams';
import { reading } from './ta2-5-reading';
import { pages } from './ta2-lesson';
import { questions } from './ta2-questions';

const terms: Term[] = [
  { id: 'hci', term: 'Human Computer Interface', aliases: ['HCI', 'human–computer interface'], specs: ['2.1', '2.4'], definition: 'The way a person and a device communicate. The person gives instructions and the device gives information back.', example: 'The screen and keypad of a cash machine.' },
  { id: 'display-size', term: 'Display size', specs: ['2.2'], definition: 'How large a screen is. It is measured in inches from corner to corner.', example: 'A 6-inch phone screen.' },
  { id: 'gesture', term: 'Gesture', aliases: ['gestures'], specs: ['2.4'], definition: 'A movement of the hand or body, made without touching the device, that the device understands as an instruction.', example: 'Waving a hand to turn on a tap.' },
];

export const ta2: Unit = {
  name: 'TA2 Human Computer Interface', pages, terms, questions, cards: [], fixes: [], reading: reading.ta2, diagrams: ta2Diagrams,
  specs: R050_SPEC.filter((s) => s.topic === 'TA2'),
};
