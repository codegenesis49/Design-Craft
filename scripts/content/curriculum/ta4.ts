import { R050_SPEC } from '../../../src/examprep/bank/structure';
import type { Term, Unit } from './kit';
import { ta4Diagrams } from './ta2-5-diagrams';
import { reading } from './ta2-5-reading';
import { pages } from './ta4-lesson';
import { questions } from './ta4-questions';

const terms: Term[] = [
  { id: 'data-destruction', term: 'Data destruction', specs: ['4.2'], definition: 'Data is deleted or damaged so that it can no longer be used.', example: 'A virus deletes every appointment.' },
  { id: 'data-modification', term: 'Data modification', specs: ['4.2'], definition: 'Data is changed from its original value.', example: 'A price is changed from £50 to £5.' },
  { id: 'data-theft', term: 'Data theft', aliases: ['theft of data'], specs: ['4.2'], definition: 'Data is taken or copied by somebody who does not have permission.', example: 'A hacker copies a list of customers.' },
  { id: 'data-manipulation', term: 'Data manipulation', specs: ['4.2'], definition: 'Data is changed or rearranged to mislead people or to gain something.', example: 'Test results are changed to make a product look better.' },
  { id: 'malware', term: 'Malware', aliases: ['malicious software'], specs: ['4.1'], definition: 'Software made to damage a device, steal data or spy on people.', example: 'A virus or ransomware.' },
  { id: 'virus', term: 'Virus', aliases: ['computer virus'], specs: ['4.1'], definition: 'Malware that joins itself to a file. It spreads when somebody opens or shares the file.' },
  { id: 'worm', term: 'Worm', specs: ['4.1'], definition: 'Malware that copies itself across a network. It does not need anybody to open a file.' },
  { id: 'data-sanitation', term: 'Data sanitation', aliases: ['data sanitisation'], specs: ['4.3'], definition: 'Removing data from a device and checking that it can never be brought back.' },
  { id: 'data-erasure', term: 'Data erasure', specs: ['4.3'], definition: 'Using software to write new data over old data, so that the old data cannot be read.' },
];

export const ta4: Unit = {
  name: 'TA4 Cyber-security and legislation', pages, terms, questions, cards: [], fixes: [], reading: reading.ta4, diagrams: ta4Diagrams,
  specs: R050_SPEC.filter((s) => s.topic === 'TA4'),
};
