import { describe, expect, it } from 'vitest';
import { parseCsv, readImport, TEMPLATE } from '../live/csv';
import type { Topic } from '../live/api';

const topics: Topic[] = [
  {
    id: 'j277-1.3.1',
    qualification_id: 'ocr-j277',
    parent_id: 'j277-1.3',
    code: '1.3.1',
    title: 'Networks',
    published: 0,
  },
  {
    id: 'j277-1.2',
    qualification_id: 'ocr-j277',
    parent_id: 'j277-c1',
    code: '1.2',
    title: 'Memory',
    published: 0,
  },
];

describe('ITCraft Live CSV import', () => {
  it('parses quoted fields, doubled quotes and CRLF', () => {
    expect(parseCsv('a,"b, c","say ""hi"""\r\n1,2,3\r\n')).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['1', '2', '3'],
    ]);
  });
  it('accepts the downloadable template', () => {
    const rows = readImport(TEMPLATE, topics, 'ocr-j277');
    expect(rows.map((r) => r.error)).toEqual([undefined, undefined]);
    expect(rows[0].payload).toMatchObject({
      topic_id: 'j277-1.3.1',
      correct: 1,
      options: ['Switch', 'Router', 'Hub', 'Monitor'],
    });
    expect(rows[1].payload).toMatchObject({
      kind: 'true_false',
      correct: 0,
      options: ['True', 'False'],
    });
  });
  it('reports invalid rows with their line numbers', () => {
    const rows = readImport(
      'topic_code,type,question,option_a,option_b,option_c,correct\n' +
        '9.9,multiple_choice,Unknown topic here,a,b,,A\n' +
        '1.2,multiple_choice,Correct points at blank,a,b,,C\n' +
        '1.2,essay,Wrong type of question,a,b,,A\n',
      topics,
      'ocr-j277',
    );
    expect(rows.map((r) => [r.line, !!r.error])).toEqual([
      [2, true],
      [3, true],
      [4, true],
    ]);
    expect(rows[0].error).toMatch(/Unknown topic code/);
  });
  it('rejects a file without the required columns', () => {
    expect(
      readImport('question\nhello there', topics, 'ocr-j277')[0].error,
    ).toMatch(/Missing column/);
  });
});
