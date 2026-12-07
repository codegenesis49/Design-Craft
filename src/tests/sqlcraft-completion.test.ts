import { CompletionContext } from '@codemirror/autocomplete';
import {
  keywordCompletionSource,
  schemaCompletionSource,
  sql,
  SQLite,
} from '@codemirror/lang-sql';
import { EditorState } from '@codemirror/state';
import { expect, it } from 'vitest';
import {
  selectTable,
  teachingIdentifier,
  teachingSqlConfig,
} from '../sqlcraft/teachingSql';

it('inserts plain names and quotes only identifiers that need escaping', async () => {
  expect(selectTable('tblMusic')).toBe('SELECT *\nFROM tblMusic;');
  expect(teachingIdentifier('TrackID')).toBe('TrackID');
  expect(teachingIdentifier('select')).toBe('"select"');
  expect(teachingIdentifier('A "long" name')).toBe('"A ""long"" name"');

  const config = teachingSqlConfig({
    tblMusic: ['TrackID', 'Track title', 'where'],
  });
  const context = (doc: string) =>
    new CompletionContext(
      EditorState.create({ doc, extensions: [sql(config)] }),
      doc.length,
      true,
    );
  const schema = schemaCompletionSource(config);
  expect((await schema(context('SELECT * FROM tbl')))?.options).toContainEqual(
    expect.objectContaining({ label: 'tblMusic', apply: 'tblMusic' }),
  );
  expect((await schema(context('SELECT tblMusic.')))?.options).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ label: 'TrackID', apply: 'TrackID' }),
      expect.objectContaining({ label: 'Track title', apply: '"Track title"' }),
      expect.objectContaining({ label: 'where', apply: '"where"' }),
    ]),
  );
  expect(
    (await keywordCompletionSource(SQLite, config.upperCaseKeywords)(context('sel')))?.options,
  ).toContainEqual(expect.objectContaining({ label: 'SELECT' }));
});
