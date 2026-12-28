// J277 topic areas in the shared hierarchy (qualification > paper > topic >
// sub-topic), so its pages, Quick Marks and paper questions share the R050
// layout. Kept out of `topics`, which drives the R050 progress pages.
import type { TopicArea } from '../types';
import { paperOnePoints } from './paperOne';
import { paperTwoPoints } from './paperTwo';

const TITLES: Record<string, [title: string, colour: string, summary: string]> = {
  '1.1': ['Systems architecture', '#4054D8', 'What the CPU does, what makes it faster, and embedded systems.'],
  '1.2': ['Memory and storage', '#059669', 'RAM, ROM and storage devices, units, binary and hexadecimal, and compression.'],
  '1.3': ['Computer networks, connections and protocols', '#0891B2', 'Types of network, the hardware they need, protocols and layers.'],
  '1.4': ['Network security', '#E11D48', 'Threats to computer systems and how to prevent them.'],
  '1.5': ['Systems software', '#9333EA', 'What operating systems and utility software do.'],
  '1.6': ['Ethical, legal, cultural and environmental impacts of digital technology', '#D97706', 'Issues that technology raises, the laws and software licences.'],
  '2.1': ['Algorithms', '#4054D8', 'Computational thinking, flowcharts and trace tables, searching and sorting.'],
  '2.2': ['Programming fundamentals', '#D97706', 'Variables, selection, loops, data types, strings, arrays, files and SQL.'],
  '2.3': ['Producing robust programs', '#059669', 'Defensive design, validation and testing.'],
  '2.4': ['Boolean logic', '#9333EA', 'AND, OR and NOT gates, logic diagrams and truth tables.'],
  '2.5': ['Programming languages and integrated development environments', '#0891B2', 'High-level and low-level languages, translators and IDE tools.'],
};
export const csPoints = [...paperOnePoints, ...paperTwoPoints];
export const csTopics: TopicArea[] = Object.entries(TITLES).map(
  ([id, [title, colour, summary]]) => ({
    id,
    qualification: 'j277',
    code: id,
    title,
    colour,
    icon: 'data',
    summary,
    subtopics: csPoints
      .filter((p) => p.code.startsWith(id + '.'))
      .map((p) => ({ id: p.code, code: p.code, title: p.title, notes: [] })),
  }),
);
