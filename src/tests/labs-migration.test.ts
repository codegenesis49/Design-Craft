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
import '../labs/systems/activities';

const sql = fs.readFileSync('supabase/migrations/20261221100000_labs_assignments.sql', 'utf8');
const systems = fs.readFileSync('supabase/migrations/20261221160000_systemscraft_activities.sql', 'utf8');
const all = sql + systems;
describe('labs migration seed', () => {
  it('lists every registered activity version with its marks', () => {
    for (const a of allActivities()) {
      // Python challenges added after the seed are set as Craft tasks, which
      // need no database row. The seeded ones must still match it.
      if (a.id.startsWith('code.py.') && !all.includes(`('${a.id}'`)) continue;
      expect(all).toContain(`('${a.id}', ${a.version}, '${a.lab}'`);
      for (const c of a.criteria) expect(all).toContain(`"id":"${c.id}"`);
    }
  });
  it('lists every learning objective', () => {
    for (const o of objectives) expect(all).toContain(`('${o.id}', '${o.topic}'`);
  });
  it('is additive', () => {
    expect(systems.replace(/alter table labs\.activities (drop|add) constraint[^;]*;/g, '')).not.toMatch(/\b(drop|truncate|alter table|delete from)\b/i);
    expect(sql).not.toMatch(/\b(drop|truncate|alter table (?!labs\.)|delete from (?!labs\.))/i);
  });
});
