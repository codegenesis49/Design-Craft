// Keeps the proposed migration's activity seed in step with the registry.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { allActivities } from '../labs/core/activity';
import { objectives } from '../labs/core/curriculum';
import '../labs/logic/scenarios';
import '../labs/code/traffic';
import '../labs/embedded/thermostat';
import '../labs/iot/greenhouse';
import '../labs/iot/smarthome';
import '../labs/code/challenges';

const sql = fs.readFileSync('supabase/migrations/20261221100000_labs_assignments.sql', 'utf8');
describe('labs migration seed', () => {
  it('lists every registered activity version with its marks', () => {
    for (const a of allActivities()) {
      expect(sql).toContain(`('${a.id}', ${a.version}, '${a.lab}'`);
      for (const c of a.criteria) expect(sql).toContain(`"id":"${c.id}"`);
    }
  });
  it('lists every learning objective', () => {
    for (const o of objectives) expect(sql).toContain(`('${o.id}', '${o.topic}'`);
  });
  it('is additive', () => {
    expect(sql).not.toMatch(/\b(drop|truncate|alter table (?!labs\.)|delete from (?!labs\.))/i);
  });
});
