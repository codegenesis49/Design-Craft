// Prints the SystemsCraft migration seed (objectives and activities) from
// the registry. Run: npx vite-node scripts/labs/seed-systems.ts
import { allActivities } from '../../src/labs/core/activity';
import { objectives } from '../../src/labs/core/curriculum';
import '../../src/labs/systems/activities';

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const j = (v: unknown) => `${q(JSON.stringify(v))}::jsonb`;
const mine = allActivities().filter((a) => a.lab === 'systemscraft' || a.id === 'embedded.classify');
const ids = new Set(mine.flatMap((a) => [...a.objectives, ...a.criteria.map((c) => c.objective)]));
const newObjectives = objectives.filter((o) => o.id.startsWith('j277-1.1.') && !o.id.includes('emb') || o.id.startsWith('j277-1.2.') || o.id.startsWith('j277-1.5.') || o.id.startsWith('ks3.sys.'));
for (const id of ids) if (!objectives.find((o) => o.id === id)) throw new Error(`Unknown objective ${id}`);
const out: string[] = [];
out.push('insert into labs.objectives (id, topic_id, text, level, sort) values');
out.push(newObjectives.map((o, i) => `  (${q(o.id)}, ${q(o.topic)}, ${q(o.text)}, ${q(o.level)}, ${100 + i})`).join(',\n') + '\non conflict (id) do nothing;\n');
out.push('insert into labs.activities (id, version, lab, title, objectives, definition) values');
out.push(
  mine
    .map((a) => {
      const def = { summary: a.summary, requirements: a.requirements, criteria: a.criteria, allowed: a.allowed, route: a.route, defaultMode: a.defaultMode, defaultFeedback: a.defaultFeedback, estimatedMinutes: a.estimatedMinutes };
      return `  (${q(a.id)}, ${a.version}, ${q(a.lab)}, ${q(a.title)}, array[${a.objectives.map(q).join(', ')}]::text[], ${j(def)})`;
    })
    .join(',\n') + '\non conflict (id, version) do nothing;',
);
console.log(out.join('\n'));
