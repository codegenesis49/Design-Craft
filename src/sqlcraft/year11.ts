import type { Challenge } from './challenges';
export const workbookTitle = 'Year 11 SQL and Database Concepts — OCR J277';
export const marks = [2, 2, 2, 3, 3, 4, 4, 4];
export const workbook: Challenge[] = [
  [
    'Database identification',
    'Name the table, count its columns, list three columns and count its records.',
    '',
    '',
  ],
  [
    'All fields',
    'Write an SQL query to display all records and all fields from the table.',
    'SELECT * FROM tblMusic',
    'Use the wildcard for all fields.',
  ],
  [
    'Specific fields',
    'Write an SQL query to display the Title and Artist of all songs.',
    'SELECT Title, Artist FROM tblMusic',
    'List the two columns in order.',
  ],
  [
    'Filtering text',
    "Display all songs where the Genre is 'R&B'.",
    "SELECT * FROM tblMusic WHERE Genre = 'R&B'",
    'Use single quotes for text.',
  ],
  [
    'Comparisons',
    'Display the Title and TrackLength of songs where the TrackLength is greater than 3 minutes.',
    'SELECT Title, TrackLength FROM tblMusic WHERE TrackLength > 3',
    'Compare with a number, without quotation marks.',
  ],
  [
    'Logical OR',
    "Display the Title and Artist of songs where the Genre is 'Rap' OR 'AfroBeats'.",
    "SELECT Title, Artist FROM tblMusic WHERE Genre = 'Rap' OR Genre = 'AfroBeats'",
    'Use two complete comparisons.',
  ],
  [
    'Logical AND',
    "Display the Title, Artist and TrackLength where Genre is 'R&B' AND TrackLength is greater than 3 minutes.",
    "SELECT Title, Artist, TrackLength FROM tblMusic WHERE Genre = 'R&B' AND TrackLength > 3",
    'Both conditions must be true.',
  ],
  [
    'Debugging',
    'Jake wants the Artist, Title and TrackLength for all Rap and R&B songs. Explain the errors and rewrite his query. Two marks for SQL and two for teacher review.',
    "SELECT Artist, Title, TrackLength FROM tblMusic WHERE Genre = 'R&B' OR Genre = 'Rap'",
    'Check the field names, order and genre conditions.',
  ],
].map(([title, output, solution, concept], i) => ({
  id: 101 + i,
  level: i < 3 ? 'Beginner' : i < 5 ? 'Intermediate' : 'Advanced',
  database: 'music',
  title,
  output,
  solution: solution + ';',
  concept,
  partial: 'Use tblMusic and check your selected columns.',
  ordered: false,
  tables: ['tblMusic'],
  starter:
    i === 7
      ? "SELECT Title, Track Length\nFROM tblMusic\nWHERE Genre = 'R&B' OR Genre = 'Rap';"
      : '',
}));
export function identify(a: string[]) {
  const names = (a[2] || '')
    .toLowerCase()
    .split(/[,\s]+/)
    .filter(Boolean);
  return (
    Number(a[0]?.trim().toLowerCase() === 'tblmusic' && Number(a[1]) === 7) +
    Number(
      Number(a[3]) === 20 &&
        new Set(names).size === 3 &&
        names.every((s) =>
          [
            'trackid',
            'title',
            'artist',
            'genre',
            'tracklength',
            'streams',
            'grammy',
          ].includes(s),
        ),
    )
  );
}
