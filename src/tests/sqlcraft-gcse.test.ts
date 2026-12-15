import { createRequire } from 'node:module';
import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import { challenges, levels, pathway } from '../sqlcraft/challenges';
import { practiceSeed } from '../sqlcraft/databases';

const require = createRequire(import.meta.url);
const gcse = challenges.filter((task) => task.level === 'GCSE');

describe('SQLCraft GCSE track', () => {
  it('comes first, keeps the original ids and uses many different tables', () => {
    expect(levels[0]).toBe('GCSE');
    expect(pathway[0].level).toBe('GCSE');
    expect(challenges.slice(0, 30).map((task) => task.id)).toEqual(
      Array.from({ length: 30 }, (_, i) => i + 1),
    );
    expect(gcse[0].id).toBe(31);
    const tables = new Set(gcse.map((t) => t.database + '.' + t.tables[0]));
    expect(tables.size).toBeGreaterThanOrEqual(10);
  });

  it('only uses GCSE keywords', () => {
    for (const task of gcse)
      expect(task.solution, task.title).not.toMatch(
        /\b(JOIN|GROUP BY|HAVING|COUNT|SUM|AVG|MIN|MAX|DISTINCT|BETWEEN|IN \(|NOT)\b/i,
      );
  });

  it('names the table each question needs and returns some records', async () => {
    const SQL = await initSqlJs({
      locateFile: () => require.resolve('sql.js/dist/sql-wasm.wasm'),
    });
    for (const task of challenges) {
      expect(task.tables.length, task.title).toBeGreaterThan(0);
      const db = new SQL.Database();
      db.run(practiceSeed(task.database));
      for (const table of task.tables)
        expect(task.solution, task.title).toContain(table);
      const [result] = db.exec(task.solution);
      expect(result?.values.length ?? 0, task.title).toBeGreaterThan(0);
      if (task.level === 'GCSE' && /WHERE/.test(task.solution))
        expect(result.values.length, task.title).toBeLessThan(
          db.exec('SELECT COUNT(*) FROM ' + task.tables[0])[0]
            .values[0][0] as number,
        );
      db.close();
    }
  });
});
