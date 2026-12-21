// Prints the SQL seed for labs.activities and labs.activity_keys from the
// activity registry. Run: npx vite-node scripts/labs/seed.ts
import { allActivities } from '../../src/labs/core/activity';
import { SCENARIOS } from '../../src/labs/logic/scenarios';
import { combinations } from '../../src/labs/logic/model';
import { objectives } from '../../src/labs/core/curriculum';
import '../../src/labs/code/traffic';
import '../../src/labs/embedded/thermostat';
import '../../src/labs/iot/greenhouse';
import '../../src/labs/iot/smarthome';
import '../../src/labs/code/challenges';

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const j = (v: unknown) => `${q(JSON.stringify(v))}::jsonb`;
const out: string[] = [];
out.push('insert into labs.objectives (id, topic_id, text, level, sort) values');
out.push(objectives.map((o, i) => `  (${q(o.id)}, ${q(o.topic)}, ${q(o.text)}, ${q(o.level)}, ${i})`).join(',\n') + '\non conflict (id) do nothing;\n');
out.push('insert into labs.activities (id, version, lab, title, objectives, definition) values');
out.push(
  allActivities()
    .map((a) => {
      const def = { summary: a.summary, requirements: a.requirements, criteria: a.criteria, allowed: a.allowed, route: a.route, defaultMode: a.defaultMode, defaultFeedback: a.defaultFeedback, estimatedMinutes: a.estimatedMinutes };
      return `  (${q(a.id)}, ${a.version}, ${q(a.lab)}, ${q(a.title)}, array[${a.objectives.map(q).join(', ')}]::text[], ${j(def)})`;
    })
    .join(',\n') + '\non conflict (id, version) do nothing;\n',
);
out.push('-- Private marking keys: never returned to pupils.');
out.push('insert into labs.activity_keys (activity_id, version, key) values');
out.push(
  SCENARIOS.map((s) => {
    const vars = s.variables.map((v) => v.id);
    const key = { kind: 'logic', variables: vars, output: s.output.type, expected: combinations(vars).map((r) => s.expected(r)) };
    return `  (${q(s.activity.id)}, ${s.activity.version}, ${j(key)})`;
  }).join(',\n') + '\non conflict (activity_id, version) do nothing;',
);
console.log(out.join('\n'));
