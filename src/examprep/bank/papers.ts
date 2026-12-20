import type { Paper } from '../types';

// Mock papers reference bank items by id, so a question exists once and is
// reused by topic practice, papers, classwork and homework.
//
// The current J836 specification splits the R050 exam into Section A (15
// marks) and Section B (55 marks). These practice papers follow Akpan's
// 20 / 50 layout; the 70-mark total and 90-minute time match the real exam.
export const papers: Paper[] = [
  {
    id: 'tool-library',
    qualification: 'j836-r050',
    series: 'intermediate',
    number: 1,
    support: 'reduced',
    difficulty: 'standard',
    title: 'The tool library',
    subtitle: 'Some word banks; no sentence starters or worked examples.',
    minutes: 90,
    marks: 70,
    source: 'Original ITCraft Lab practice paper. Not an OCR paper.',
    sections: [
      {
        title: 'Section A',
        intro: 'Short questions across all six topic areas.',
        items: Array.from(
          { length: 20 },
          (_, i) => 'tl-a' + String(i + 1).padStart(2, '0'),
        ),
      },
      {
        title: 'Section B',
        intro: 'Use the scenario throughout your answers.',
        context: 'tool-library',
        items: [
          'tl-b01',
          'tl-b02',
          'tl-b03',
          'tl-b04',
          'tl-b05',
          'tl-b06',
          'wifi-tablets',
          'tl-b08',
          'tl-b09',
          'tl-b10',
        ],
      },
    ],
  },
  {
    id: 'gep1',
    qualification: 'j836-r050',
    series: 'guided',
    number: 1,
    support: 'full',
    difficulty: 'foundation',
    title: 'Riverside and StudentWell',
    subtitle: 'Word banks, hints, sentence starters and worked examples.',
    minutes: 90,
    marks: 70,
    source:
      'Unofficial practice material written by your teacher. Not produced or endorsed by OCR.',
    sections: [
      {
        title: 'Section A',
        context: 'riverside',
        items: [
          'gep1-1a',
          'gep1-1b',
          'gep1-1c',
          'gep1-1d',
          'gep1-2',
          'gep1-3',
          'gep1-4',
          'gep1-5',
          'gep1-6',
          'gep1-7',
          'gep1-8',
          'gep1-9',
        ],
      },
      {
        title: 'Section B',
        context: 'studentwell',
        intro: 'Answer Questions 10 to 16 using the StudentWell scenario.',
        items: [
          'gep1-10a',
          'gep1-10b',
          'gep1-10c',
          'gep1-11',
          'gep1-12a',
          'gep1-12b',
          'gep1-12c',
          'gep1-13a',
          'gep1-13b',
          'gep1-13c',
          'gep1-13d',
          'gep1-13e',
          'gep1-14a',
          'gep1-14b',
          'gep1-14c',
          'gep1-15a',
          'gep1-15b',
          'gep1-16',
        ],
      },
    ],
  },
];
