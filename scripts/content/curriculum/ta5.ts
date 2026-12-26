import { R050_SPEC } from '../../../src/examprep/bank/structure';
import type { Term, Unit } from './kit';
import { ta5Diagrams } from './ta2-5-diagrams';
import { reading } from './ta2-5-reading';
import { pages } from './ta5-lesson';
import { questions } from './ta5-questions';

const terms: Term[] = [
  { id: 'digital-communication', term: 'Digital communication', aliases: ['digital communications'], specs: ['5.1'], definition: 'A message that is made, sent or viewed by using digital technology.', example: 'A video, an email newsletter or a website.' },
  { id: 'distribution-channel', term: 'Distribution channel', aliases: ['distribution channels'], specs: ['5.4.1'], definition: 'The way that a digital communication reaches its audience.', example: 'Email or a website.' },
  { id: 'multimedia', term: 'Multimedia', specs: ['5.4.1'], definition: 'Text, pictures, sound and video used together.', example: 'A web page with a video, photos and text.' },
];

export const ta5: Unit = {
  name: 'TA5 Digital communications', pages, terms, questions, cards: [], fixes: [], reading: reading.ta5, diagrams: ta5Diagrams,
  specs: R050_SPEC.filter((s) => s.topic === 'TA5'),
};
