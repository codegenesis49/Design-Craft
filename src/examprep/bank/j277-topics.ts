// J277 topic areas in the shared hierarchy (qualification > paper > topic >
// sub-topic). The J277 pages use their own unit list (../j277.ts); these
// records give paper questions and the content dashboard the same structure
// as R050. Kept out of `topics`, which drives the R050 progress pages.
import type { TopicArea } from '../types';
import { paperOnePoints } from './paperOne';
import { paperTwoPoints } from './paperTwo';

const TITLES: Record<string, [string, string]> = {
  '1.1': ['Systems architecture', '#4054D8'],
  '1.2': ['Memory and storage', '#059669'],
  '1.3': ['Computer networks, connections and protocols', '#0891B2'],
  '1.4': ['Network security', '#E11D48'],
  '1.5': ['Systems software', '#9333EA'],
  '1.6': ['Ethical, legal, cultural and environmental impacts of digital technology', '#D97706'],
  '2.1': ['Algorithms', '#4054D8'],
  '2.2': ['Programming fundamentals', '#D97706'],
  '2.3': ['Producing robust programs', '#059669'],
  '2.4': ['Boolean logic', '#9333EA'],
  '2.5': ['Programming languages and integrated development environments', '#0891B2'],
};
export const csPoints = [...paperOnePoints, ...paperTwoPoints];
export const csTopics: TopicArea[] = Object.entries(TITLES).map(
  ([id, [title, colour]]) => ({
    id,
    qualification: 'j277',
    code: id,
    title,
    colour,
    icon: 'data',
    summary: '',
    subtopics: csPoints
      .filter((p) => p.code.startsWith(id + '.'))
      .map((p) => ({ id: p.code, code: p.code, title: p.title, notes: [] })),
  }),
);
