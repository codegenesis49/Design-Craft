import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CircleCheck,
  CircleAlert,
  CircleX,
  CircleDashed,
  Database,
  Pencil,
  RefreshCw,
  Trash2,
  PlugZap,
} from 'lucide-react';
import { controlByUid, type Design } from './design';
import { checkBindings, type Level } from './bindings';
import type { Catalog } from './database';

const STATUS: Record<Level, [typeof CircleCheck, string, string]> = {
  ok: [CircleCheck, 'var(--success)', 'Compatible'],
  warn: [CircleAlert, 'var(--warning)', 'Check'],
  error: [CircleX, 'var(--danger)', 'Error'],
  unchecked: [CircleDashed, 'var(--ink-soft)', 'Not checked'],
};

export function Connections({
  work,
  save,
  catalog,
  refresh,
  database,
  setDatabase,
  edit,
  sql,
}: {
  work: { form?: Design };
  save: (patch: { form: Design }) => void;
  catalog?: Catalog;
  refresh: () => Promise<void>;
  database: string;
  setDatabase: (name: string) => void;
  edit: (uid: string) => void;
  sql: string;
}) {
  const [tested, setTested] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = checkBindings(work.form, catalog);
  const counts = { ok: 0, warn: 0, error: 0, unchecked: 0 };
  rows.forEach((r) => counts[r.level]++);
  function remove(uid: string) {
    const d = structuredClone(work.form!);
    const c = controlByUid(d, uid)?.control;
    if (!c) return;
    delete c.binding;
    save({ form: d });
  }
  async function test() {
    setBusy(true);
    setTested('');
    try {
      await refresh();
      setTested(new Date().toLocaleTimeString('en-GB'));
    } finally {
      setBusy(false);
    }
  }
  const tables = catalog?.find((d) => d.name === database)?.tables ?? [];
  return (
    <div className="learning connections">
      <header className="page-head">
        <div>
          <h1>
            <PlugZap /> Database connections
          </h1>
          <p>Connect your application controls to database fields.</p>
        </div>
        <div className="actions">
          <button onClick={() => void test()} disabled={busy}>
            <RefreshCw size={15} /> Refresh schema
          </button>
          <button className="primary" onClick={() => void test()} disabled={busy}>
            <CircleCheck size={15} /> Test connection
          </button>
          <Link
            className="action outline"
            to={sql + (sql.includes('?') ? '&' : '?') + new URLSearchParams({ db: database, table: tables[0]?.name ?? '' })}
          >
            <Database size={15} /> Open in SQLCraft
          </Link>
        </div>
      </header>
      <section className="panel project-db">
        <label>
          Project database
          <select value={database} onChange={(e) => setDatabase(e.target.value)}>
            <option value="">Choose a database</option>
            {catalog?.map((d) => (
              <option key={d.name} value={d.name}>
                {d.name} · {d.tables.length} table{d.tables.length === 1 ? '' : 's'}
              </option>
            ))}
          </select>
        </label>
        <p className="hint">
          FormCraft and SQLCraft use the same saved database in this browser workspace. Records inserted by your app appear in SQLCraft straight away.
          {!catalog?.length && ' No databases yet: create one in SQLCraft first.'}
        </p>
        <p role="status" className="hint">
          {tested
            ? `Checked against the saved schema at ${tested}: ${counts.ok} compatible, ${counts.warn} to check, ${counts.error} errors.`
            : 'Bindings are only shown as compatible after the schema has been checked.'}
        </p>
      </section>
      <div className="table-scroll">
        <table className="mapping-table">
          <thead>
            <tr>
              <th>Screen</th>
              <th>Control</th>
              <th>Direction</th>
              <th>Database</th>
              <th>Table</th>
              <th>Field</th>
              <th>Status</th>
              <th><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const [Icon, color, label] = STATUS[r.level];
              return (
                <tr key={(r.control?.uid ?? 'req') + i} data-level={r.level}>
                  <td>{r.screen.name}</td>
                  <td>{r.control ? <code>{r.control.name}</code> : '—'}</td>
                  <td><code>{r.direction}</code></td>
                  <td>{r.database}</td>
                  <td>{r.table}</td>
                  <td>{r.field}</td>
                  <td>
                    <span className="status" title={r.message}>
                      <Icon size={16} color={color} aria-hidden="true" /> {label}
                    </span>
                    {r.level !== 'ok' && <small className="status-message">{r.message}</small>}
                  </td>
                  <td className="row-actions">
                    {r.control && (
                      <>
                        <button className="icon-btn" aria-label={'Edit binding for ' + r.control.name} onClick={() => edit(r.control!.uid)}>
                          <Pencil size={14} />
                        </button>
                        <button className="icon-btn" aria-label={'Remove binding for ' + r.control.name} onClick={() => remove(r.control!.uid)}>
                          <Trash2 size={14} />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={8}>
                  No bindings yet. In the Studio, select a control and open the Database section to bind it to a field.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="hint">
        Database-generated primary keys can stay unmapped. Password, confirmation and verification-only controls are never stored.
      </p>
    </div>
  );
}
