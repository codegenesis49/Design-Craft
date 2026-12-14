import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Connections } from './formcraft/Connections';
import { useCatalog } from './formcraft/useCatalog';
import {
  normaliseDesign,
  projectDatabase,
  type Design,
} from './formcraft/design';
import { StudioEngine, studioStorage, type Reply } from '../sqlcraft/engine';
import { identifier } from '../sqlcraft/model';
import { useWorkspace } from '../data/workspace';
import { persistable, type Mapping, type Control, type Work } from './model';
type Table = Reply['schema'][number];
const generated = (c: Table['columns'][number]) =>
  !!c[5] && String(c[2]).toUpperCase() === 'INTEGER';
function compatible(control: Control, field: Table['columns'][number]) {
  const type = String(field[2]).toUpperCase();
  if (control.dataType === 'Integer')
    return ['INTEGER', 'REAL', 'INT', 'NUMERIC'].includes(type);
  if (control.dataType === 'Boolean')
    return ['BOOLEAN', 'INTEGER'].includes(type);
  if (['Real', 'Currency', 'Decimal', 'Percentage'].includes(control.dataType))
    return ['REAL', 'NUMERIC', 'DECIMAL', 'FLOAT'].includes(type);
  return /TEXT|VARCHAR|CHAR|DATE|TIME/.test(type);
}
export function validateMapping(
  fields: Control[],
  table: Table | undefined,
  columns: Mapping['columns'],
) {
  if (!table) throw Error('Choose an existing table.');
  const pairs = Object.entries(columns).filter(([, name]) => name);
  if (!pairs.length) throw Error('Map at least one input.');
  const seen = new Set<string>();
  for (const [id, name] of pairs) {
    const control = fields.find((f) => f.id === id && persistable(f)),
      col = table.columns.find((c) => c[1] === name);
    if (!control || !col || generated(col))
      throw Error(
        'Invalid mapping. Refresh the schema and check ' + name + '.',
      );
    if (seen.has(name))
      throw Error('Each database field can only be mapped once.');
    if (!compatible(control, col))
      throw Error('Check the data type for ' + name + '.');
    seen.add(name);
  }
  for (const col of table.columns)
    if (
      !generated(col) &&
      (col[3] || col[5]) &&
      col[4] == null &&
      !seen.has(String(col[1]))
    )
      throw Error('Missing required field ' + col[1] + '.');
  return pairs;
}
export async function inspect<T>(
  store: string,
  name: string,
  fn: (engine: StudioEngine, reply: Reply, updated: number) => Promise<T>,
) {
  const db = new StudioEngine();
  try {
    const file = (await studioStorage(store).listProjects()).find(
      (x) => x.name === name,
    );
    if (!file) throw Error('Select a saved database in this workspace.');
    return await fn(
      db,
      await db.run('open', { bytes: file.bytes }),
      file.updated,
    );
  } finally {
    db.dispose();
  }
}
/** Shared Connections page: bindings are stored on the form's controls. */
export function Connection({
  work,
  save,
  sql,
  studio,
}: {
  work: Work;
  save: (w: Partial<Work>) => void;
  sql: string;
  studio?: string;
}) {
  const { database: store } = useWorkspace();
  const navigate = useNavigate();
  const { catalog, refresh } = useCatalog(store);
  const design = useMemo(
    () =>
      work.form &&
      normaliseDesign(work.form as unknown as Design, work.connection),
    [work.form, work.connection],
  );
  const database = work.database || projectDatabase(design);
  return (
    <Connections
      work={{ form: design }}
      save={({ form }) =>
        save({ form: form as unknown as Work['form'], connection: undefined })
      }
      catalog={catalog}
      refresh={refresh}
      database={database}
      setDatabase={(name) => save({ database: name })}
      edit={(uid) =>
        navigate((studio ?? '/formcraft') + '?select=' + encodeURIComponent(uid))
      }
      sql={sql}
    />
  );
}
