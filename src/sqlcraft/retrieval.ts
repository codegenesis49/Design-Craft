import type { Database } from 'sql.js';
import type { Result } from './model';

// Consume SQLite strings, quoted identifiers and comments before looking for delimiters.
export function retrievalStatement(sql: string) {
  if (sql.length > 16000)
    throw new Error('Keep queries under 16,000 characters.');
  const tokens =
    sql.match(
      /--[^\r\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|\[[^\]]*\]|[a-z_][a-z_0-9]*|\s+|./gi,
    ) ?? [];
  const significant = tokens.filter((token) => !/^\s|^--|^\/\*/.test(token));
  if (
    !/^(select|with)$/i.test(significant[0] ?? '') ||
    significant.slice(0, -1).includes(';')
  )
    throw new Error('Enter one read-only SELECT query.');
  return sql;
}

export function retrieve(db: Database, sql: string): Result {
  const statement = db.prepare(retrievalStatement(sql));
  try {
    const columns = statement.getColumnNames();
    if (!columns.length)
      throw new Error('Return fields using a read-only SELECT query.');
    const values: Result['values'] = [];
    while (statement.step()) {
      if (values.length === 1000)
        throw new Error('The result exceeds 1,000 records. Narrow the query.');
      const row = statement.get();
      if (
        row.some(
          (value) =>
            (typeof value === 'string' && value.length > 32000) ||
            (value instanceof Uint8Array && value.length > 32000),
        )
      )
        throw new Error(
          'The result contains a value that is too large to display.',
        );
      values.push(row);
    }
    return { columns, values };
  } finally {
    statement.free();
  }
}
