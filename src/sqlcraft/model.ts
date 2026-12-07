export type Cell = string | number | null | Uint8Array;
export type Result = { columns: string[]; values: Cell[][] };
export type Field = {
  name: string;
  type: string;
  pk: boolean;
  required: boolean;
};
export const TYPES = [
  'INTEGER',
  'REAL',
  'TEXT',
  'BLOB',
  'BOOLEAN',
  'DATE',
] as const;
export function identifier(name: string) {
  if (!name.trim() || name.includes('\0'))
    throw new Error('Enter a valid field or table name.');
  return '"' + name.replace(/"/g, '""') + '"';
}
export function createTable(
  name: string,
  fields: Field[],
  formatIdentifier = identifier,
) {
  if (!fields.length) throw new Error('Add at least one field.');
  if (new Set(fields.map((f) => f.name.toLowerCase())).size !== fields.length)
    throw new Error('Field names must be unique.');
  if (fields.filter((f) => f.pk).length > 1)
    throw new Error('Select only one primary key in this designer.');
  return `CREATE TABLE ${formatIdentifier(name)} (\n${fields
    .map((f) => {
      if (!(TYPES as readonly string[]).includes(f.type))
        throw new Error('Unsupported data type.');
      const col = formatIdentifier(f.name);
      const check = f.type === 'BOOLEAN' ? ` CHECK (${col} IN (0, 1))` : '';
      return `  ${col} ${f.type}${f.pk ? ' PRIMARY KEY' : ''}${f.required || f.pk ? ' NOT NULL' : ''}${check}`;
    })
    .join(',\n')}\n);`;
}
export function explainError(message: string) {
  if (/unique constraint failed/i.test(message))
    return 'A unique or primary key value is already in use. Each primary key must identify one record.';
  if (/no such column/i.test(message))
    return 'A field could not be found. Check field names and quotation marks around text values.';
  if (/no such table/i.test(message))
    return 'A table could not be found. Check the table name in the database explorer.';
  if (/not null constraint/i.test(message))
    return 'A required field is missing a value.';
  if (/foreign key constraint/i.test(message))
    return 'The value must match an existing related record.';
  if (/syntax error|incomplete input/i.test(message))
    return 'Check SQL keywords, commas, brackets and quotation marks.';
  return 'The database could not complete this operation. Review the original error below.';
}
export function csvCell(value: Cell) {
  let s =
    value === null
      ? ''
      : value instanceof Uint8Array
        ? '[BLOB]'
        : String(value);
  // Prevent spreadsheet formula execution when opening exported results.
  if (typeof value === 'string' && /^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
export const MUSIC = `CREATE TABLE tblMusic (TrackID INTEGER PRIMARY KEY, Title TEXT NOT NULL, Artist TEXT NOT NULL, Genre TEXT, Streams INTEGER, Grammy BOOLEAN CHECK (Grammy IN (0,1)));
INSERT INTO tblMusic VALUES (1,'Hello','Adele','Pop',125000,1),(2,'Yellow','Coldplay','Rock',94000,0),(3,'As It Was','Harry Styles','Pop',110000,1),(4,'Wonderwall','Oasis','Rock',87000,0),(5,'Shape of You','Ed Sheeran','Pop',145000,1);`;
