// An SQLCraft challenge inside a lesson: the real practice database, editor
// and marking, without the rest of the SQLCraft page.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Play } from 'lucide-react';
import { challenges } from '../sqlcraft/challenges';
import { StudioEngine } from '../sqlcraft/engine';
import QueryEditor, { type EditorInsert } from '../sqlcraft/QueryEditor';
import { ResultTable } from '../sqlcraft/QueryVisualiser';
import type { Result } from '../sqlcraft/model';
import { useTheme } from '../examprep/ui/Shell';
import '../sqlcraft/learning.css';

export default function SqlView({ id, response, onChange, locked, starter }: {
  id: number;
  response?: { sql: string; checked?: boolean };
  onChange: (r: { sql: string; checked?: boolean }) => void;
  locked: boolean;
  starter?: string;
}) {
  const [theme] = useTheme();
  const task = challenges.find((c) => c.id === id);
  const engine = useMemo(() => new StudioEngine(), []);
  const insert = useRef<EditorInsert | null>(null);
  const [schema, setSchema] = useState<Record<string, string[]>>({});
  const [result, setResult] = useState<Result>();
  const [note, setNote] = useState<{ text: string; good?: boolean }>();
  const [busy, setBusy] = useState(false);
  const sql = response?.sql ?? starter ?? '';
  const latest = useRef(sql);
  latest.current = sql;
  useEffect(() => {
    if (!task) return;
    let stop = false;
    engine.run('open', { practice: task.database }).then((r) => {
      if (stop) return;
      setSchema(Object.fromEntries(r.schema.map((t) => [t.name, t.columns.map((c) => String(c[1]))])));
    }).catch(() => !stop && setNote({ text: 'The practice database could not start. Refresh the page and try again.' }));
    return () => { stop = true; engine.dispose(); };
  }, [engine, task]);
  if (!task) return <p>This SQL challenge is no longer available.</p>;
  async function run() {
    if (busy || !latest.current.trim()) return;
    setBusy(true);
    setNote(undefined);
    try {
      const r = await engine.run('retrieve', { sql: latest.current });
      setResult(r.results?.[0]);
    } catch (e) {
      setResult(undefined);
      setNote({ text: e instanceof Error ? e.message : 'That query did not run.' });
    } finally {
      setBusy(false);
    }
  }
  async function check() {
    await run();
    setBusy(true);
    try {
      const r = await engine.run('mark', { id, sql: latest.current });
      const good = !r.feedback;
      setNote({ text: good ? 'Your query returns the right records.' : String(r.feedback), good });
      onChange({ sql: latest.current, checked: good });
    } catch (e) {
      setNote({ text: e instanceof Error ? e.message : 'That query did not run.' });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="sql-app ls-sql" data-theme={theme}>
      <div className="ls-schema">
        {Object.entries(schema).filter(([t]) => task.tables.includes(t)).map(([t, f]) => <p key={t}><b>{t}</b> {f.join(', ')}</p>)}
      </div>
      {locked ? <pre className="ls-code"><code>{sql || 'No query written.'}</code></pre> : (
        <>
          <QueryEditor value={sql} onChange={(v) => v !== latest.current && onChange({ sql: v })} onRun={() => void run()} schema={schema} insertRef={insert} />
          <p className="hw-chips">
            <button type="button" className="hw-btn" disabled={busy || !sql.trim()} onClick={() => void run()}><Play size={16} /> Run query</button>
            <button type="button" className="hw-btn primary" disabled={busy || !sql.trim()} onClick={() => void check()}><Check size={16} /> Check my query</button>
          </p>
        </>
      )}
      {note && <p className={note.good ? 'ls-good' : 'ls-try'} role="status">{note.text}</p>}
      {result && <ResultTable result={result} />}
    </div>
  );
}

let marker: StudioEngine | undefined;
let queue: Promise<unknown> = Promise.resolve();
/** Marks a query against the practice database in the teacher's browser. */
export function markSql(id: number, sql: string): Promise<boolean> {
  const go = async () => {
    marker ??= new StudioEngine();
    try {
      return !(await marker.run('mark', { id, sql })).feedback;
    } catch {
      return false; // a query that does not run is not right
    }
  };
  const next = queue.then(go, go);
  queue = next;
  return next;
}
