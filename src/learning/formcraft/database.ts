// The learner's own SQLite databases, as saved by SQLCraft in this browser
// workspace. FormCraft and SQLCraft read and write the same saved file, so a
// record inserted by a form is visible in SQLCraft straight away. Writes use
// the stored revision, so an older SQLCraft tab cannot overwrite them.
import { StudioEngine, studioStorage } from '../../sqlcraft/engine';
import type { TableInfo } from '../../sqlcraft/records';
import type { LearnerDb } from './runtime';

export type Catalog = { name: string; tables: TableInfo[] }[];

async function withDatabase<T>(
  store: string,
  name: string,
  work: (engine: StudioEngine, updated: number) => Promise<T>,
  scratch?: Uint8Array,
) {
  const file = scratch
    ? { bytes: scratch, updated: 0 }
    : (await studioStorage(store).listProjects()).find((x) => x.name === name);
  if (!file)
    throw new Error(
      `The database ${name} was not found in this workspace. Create it in SQLCraft first.`,
    );
  const engine = new StudioEngine();
  try {
    await engine.run('open', { bytes: file.bytes });
    return await work(engine, file.updated);
  } finally {
    engine.dispose();
  }
}

export async function loadCatalog(store: string): Promise<Catalog> {
  const files = await studioStorage(store).listProjects();
  const out: Catalog = [];
  for (const f of files.sort((a, b) => a.name.localeCompare(b.name)))
    try {
      out.push({
        name: f.name,
        tables: await withDatabase(store, f.name, async (e) =>
          (await e.run('records', { action: 'schema' })).value as TableInfo[],
        ),
      });
    } catch {
      out.push({ name: f.name, tables: [] });
    }
  return out;
}

/**
 * A LearnerDb bound to one saved database. With dryRun, writes are checked
 * against a copy and then discarded, for isolated technical testing.
 */
export function learnerDatabase(
  store: string,
  name: string,
  dryRun = false,
): LearnerDb {
  let schema: Promise<TableInfo[]> | undefined;
  let scratch: Uint8Array | undefined; // dry-run copy, never saved
  const write = <T,>(payload: object) =>
    withDatabase(
      store,
      name,
      async (engine, updated) => {
        const reply = await engine.run('records', payload);
        if (dryRun) scratch = reply.bytes;
        else await studioStorage(store).saveProject(name, reply.bytes, updated);
        return reply.value as T;
      },
      scratch,
    );
  return {
    name,
    schema: () =>
      (schema ??= withDatabase(store, name, async (e) =>
        (await e.run('records', { action: 'schema' })).value as TableInfo[],
      )),
    insert: (table, values) => write({ action: 'insert', table, values }),
    update: (table, filter, values) =>
      write({ action: 'update', table, filter, values }),
    find: (table, filter, options) =>
      withDatabase(
        store,
        name,
        async (e) =>
        (
          await e.run('records', {
            action: 'find',
            table,
            filter,
            last: options?.last,
            limit: options?.limit ?? 200,
          })
        ).value as Record<string, unknown>[],
        scratch,
      ),
  };
}
