import { SQLite, type SQLConfig } from '@codemirror/lang-sql';
import { identifier } from './model';

// SQLite keywords, including context-sensitive words that can be ambiguous in examples.
const keywords = new Set(
  `
  ABORT ACTION ADD AFTER ALL ALTER ALWAYS ANALYZE AND AS ASC ATTACH AUTOINCREMENT BEFORE
  BEGIN BETWEEN BY CASCADE CASE CAST CHECK COLLATE COLUMN COMMIT CONFLICT
  CONSTRAINT CREATE CROSS CURRENT CURRENT_DATE CURRENT_TIME CURRENT_TIMESTAMP
  DATABASE DEFAULT DEFERRABLE DEFERRED DELETE DESC DETACH DISTINCT DO DROP EACH
  ELSE END ESCAPE EXCEPT EXCLUDE EXCLUSIVE EXISTS EXPLAIN FAIL FILTER FIRST
  FOLLOWING FOR FOREIGN FROM FULL GENERATED GLOB GROUP GROUPS HAVING IF IGNORE
  IMMEDIATE IN INDEX INDEXED INITIALLY INNER INSERT INSTEAD INTERSECT INTO IS
  ISNULL JOIN KEY LAST LEFT LIKE LIMIT MATCH MATERIALIZED NATURAL NO NOT NOTHING
  NOTNULL NULL NULLS OF OFFSET ON OR ORDER OTHERS OUTER OVER PARTITION PLAN
  PRAGMA PRECEDING PRIMARY QUERY RAISE RANGE RECURSIVE REFERENCES REGEXP REINDEX
  RELEASE RENAME REPLACE RESTRICT RETURNING RIGHT ROLLBACK ROW ROWS SAVEPOINT
  SELECT SET TABLE TEMP TEMPORARY THEN TIES TO TRANSACTION TRIGGER UNBOUNDED UNION
  UNIQUE UPDATE USING VACUUM VALUES VIEW VIRTUAL WHEN WHERE WINDOW WITH WITHOUT
  TRUE FALSE
`
    .trim()
    .split(/\s+/),
);

export function teachingIdentifier(name: string) {
  return /^[a-z_][a-z_0-9]*$/i.test(name) && !keywords.has(name.toUpperCase())
    ? name
    : identifier(name);
}

export function selectTable(name: string, limit?: number) {
  return `SELECT *\nFROM ${teachingIdentifier(name)}${limit === undefined ? '' : `\nLIMIT ${limit}`};`;
}

export function teachingSqlConfig(schema: Record<string, string[]>): SQLConfig {
  const completion = (label: string, type: string) => ({
    label,
    type,
    apply: teachingIdentifier(label),
  });
  const fields = [...new Set(Object.values(schema).flat())].filter(
    (name) => !Object.prototype.hasOwnProperty.call(schema, name),
  );
  return {
    dialect: SQLite,
    upperCaseKeywords: true,
    tables: fields.map((name) => completion(name, 'property')),
    schema: Object.fromEntries(
      Object.entries(schema).map(([table, columns]) => [
        table.replace(/\./g, '\\.'),
        {
          self: completion(table, 'type'),
          children: columns.map((name) => completion(name, 'property')),
        },
      ]),
    ),
  };
}
