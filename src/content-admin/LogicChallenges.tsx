// LogicCraft challenges: add, edit, preview, publish, hide or archive.
// Rows go through public.logiccraft_admin, which checks the administrator
// role itself. A challenge picks one of the animated scenes that exist in
// the app; a new kind of scene still needs code.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, History as HistoryIcon, Plus } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { BUILT_IN, type Challenge, type Tier } from '../labs/logic/challenges';
import { ENVIRONMENTS, type EnvId } from '../labs/logic/environments';
import { combinationsOf, evalAst, parse, toText } from '../labs/logic/expr';
import { expireChallenges, mergeChallenges, rowProblems, setPreview, toInputNames, type ChallengeRow } from '../labs/logic/remote';
import { reason, useAdmin } from './api';
import { Area, Check, discard, Lines, Modal, Num, plain, Select, Text, useUnsaved } from './controls';

type Row = ChallengeRow & { version: number };
type Revision = { version: number; action: string; at: string; snapshot: Row };

const LEVELS: [Tier, string][] = [
  ['beginner', 'Beginner'],
  ['intermediate', 'Intermediate'],
  ['advanced', 'Advanced'],
  ['mastery', 'Mastery'],
];
const STATUS: Record<ChallengeRow['status'], string> = { draft: 'Draft', published: 'Published', hidden: 'Hidden from pupils', archived: 'Archived' };
const letter = (i: number) => String.fromCharCode(65 + i);
const editable = (c: Challenge) => c.kind === 'build' || c.kind === 'debug';

export async function callLogic<T>(client: SupabaseClient, action: string, payload: object = {}): Promise<T> {
  const { data, error } = await client.rpc('logiccraft_admin', { action, payload });
  if (error) {
    if (error.code === 'P0001') throw new Error(error.message);
    if (error.code === 'PGRST202' || error.code === '42883')
      throw new Error('LogicCraft challenges have not been set up in the database yet. Apply the LogicCraft challenges migration first. Pupils still get the built-in challenges.');
    if (error.code?.startsWith('23') || error.code?.startsWith('22')) throw new Error('The database refused a value: ' + error.message);
    throw new Error('Could not reach the database. Try again.');
  }
  if (action !== 'list' && action !== 'history') expireChallenges();
  return data as T;
}

/** A built-in challenge as a row, written with letters, for editing a copy. */
function fromBuiltIn(c: Challenge): ChallengeRow {
  const L = Object.fromEntries(c.vars.map((v, i) => [v, letter(i)]));
  const text = (src: string) => {
    const p = parse(src);
    return p.ok ? toText(p.ast, 'words', L) : src;
  };
  return {
    n: c.n,
    status: 'draft',
    tier: c.tier,
    kind: c.kind === 'debug' ? 'debug' : 'build',
    title: c.title,
    brief: c.brief,
    env: c.env,
    vars: [...c.vars],
    output: c.output,
    expected: text(c.expected),
    start_expression: c.start ? text(c.start.expression) : null,
    hints: [...c.hints],
    exit: c.exit ?? null,
    after: null,
    minutes: c.minutes,
  };
}
/** A saved row, written with letters for the editor. */
function forEditing(r: Row): Row {
  const L = Object.fromEntries(r.vars.map((v, i) => [v, letter(i)]));
  const text = (src?: string | null) => {
    if (!src) return src ?? null;
    const p = parse(src);
    return p.ok ? toText(p.ast, 'words', L) : src;
  };
  return { ...r, expected: text(r.expected) ?? '', start_expression: text(r.start_expression) };
}

export function LogicChallenges() {
  const { client, say } = useAdmin();
  const [rows, setRows] = useState<Row[]>();
  const [error, setError] = useState('');
  const [edit, setEdit] = useState<{ row: ChallengeRow; saved?: Row; builtIn?: boolean }>();
  const [find, setFind] = useState('');
  const load = useCallback(async () => {
    try {
      setRows(await callLogic<Row[]>(client, 'list'));
      setError('');
    } catch (e) {
      setError(reason(e));
      setRows([]);
    }
  }, [client]);
  useEffect(() => void load(), [load]);

  const db = useMemo(() => new Map((rows ?? []).map((r) => [r.n, r])), [rows]);
  const live = useMemo(() => mergeChallenges(rows ?? []), [rows]);
  const list = useMemo(() => {
    const numbers = [...new Set([...BUILT_IN.map((c) => c.n), ...(rows ?? []).map((r) => r.n)])].sort((a, b) => a - b);
    const q = find.trim().toLowerCase();
    return numbers
      .map((n) => ({ n, built: BUILT_IN.find((c) => c.n === n), row: db.get(n), live: live.find((c) => c.n === n) }))
      .filter((x) => !q || String(x.n) === q || (x.row?.title ?? x.built?.title ?? '').toLowerCase().includes(q) || (ENVIRONMENTS[(x.row?.env ?? x.built?.env) as EnvId]?.title ?? '').toLowerCase().includes(q));
  }, [rows, db, live, find]);
  const free = useMemo(() => {
    const used = new Set([...BUILT_IN.map((c) => c.n), ...(rows ?? []).map((r) => r.n)]);
    let n = 1;
    while (used.has(n)) n++;
    return n;
  }, [rows]);

  const open = (n: number) => {
    const row = db.get(n);
    const built = BUILT_IN.find((c) => c.n === n);
    if (row) setEdit({ row: forEditing(row), saved: row, builtIn: !!built });
    else if (built) setEdit({ row: fromBuiltIn(built), builtIn: true });
  };

  return (
    <>
      <div className="ca-head">
        <h2>LogicCraft challenges</h2>
        <button
          className="ep-btn primary"
          onClick={() =>
            setEdit({
              row: { n: free, status: 'draft', tier: 'intermediate', kind: 'build', title: '', brief: '', env: 'restaurant', vars: [], output: 'doors', expected: '', hints: [], exit: null, after: null, minutes: null },
            })
          }
        >
          <Plus size={18} aria-hidden="true" /> New challenge
        </button>
      </div>
      <p className="ca-muted">
        Pupils see the built-in challenges plus the published ones here. Saving a built-in number replaces that challenge; "Hide from pupils" removes it. Each challenge uses one of the {Object.keys(ENVIRONMENTS).length} animated scenes in the app. A new kind of scene needs a developer.
      </p>
      {error && (
        <p className="ca-alert" role="alert">
          {error}
        </p>
      )}
      <div className="ca-field" style={{ maxWidth: '24em' }}>
        <label htmlFor="lc-find">Find a challenge</label>
        <input id="lc-find" value={find} placeholder="Number, title or scene" onChange={(e) => setFind(e.target.value)} />
      </div>
      {!rows && <p role="status">Loading challenges…</p>}
      <ul className="ca-list lc-admin-list">
        {list.map(({ n, built, row, live: shown }) => {
          const title = row?.title ?? built?.title ?? '';
          const env = ENVIRONMENTS[(row?.env ?? built?.env) as EnvId];
          const problems = row ? rowProblems(row).length : 0;
          const canEdit = row || (built && editable(built));
          return (
            <li key={n}>
              <button className="ca-open" disabled={!canEdit} onClick={() => open(n)} title={canEdit ? undefined : 'This kind of challenge can only be changed in code.'}>
                <strong>
                  {n}. {title}
                </strong>
                <small>
                  {env?.title ?? row?.env} · {LEVELS.find(([t]) => t === (row?.tier ?? built?.tier))?.[1]}
                  {!shown && ' · not shown to pupils'}
                </small>
              </button>
              <span className="lc-admin-tags">
                {built && <span className="ca-pill">Built-in</span>}
                {row && <span className={'ca-pill' + (row.status === 'published' ? ' published' : row.status === 'draft' ? '' : ' warn')}>{built && row.status === 'published' ? 'Replaced' : STATUS[row.status]}</span>}
                {problems > 0 && <span className="ca-pill warn">{problems} problem{problems === 1 ? '' : 's'}</span>}
              </span>
            </li>
          );
        })}
      </ul>
      {edit && (
        <ChallengeEditor
          key={edit.row.n + ':' + (edit.saved?.version ?? 0)}
          initial={edit.row}
          saved={edit.saved}
          builtIn={!!edit.builtIn}
          taken={(n) => n !== edit.row.n && (db.has(n) || BUILT_IN.some((c) => c.n === n))}
          onSaved={async (r, text) => {
            await load();
            say(text);
            setEdit(r ? { row: forEditing(r), saved: r, builtIn: edit.builtIn } : undefined);
          }}
          onClose={() => setEdit(undefined)}
        />
      )}
    </>
  );
}

function ChallengeEditor({
  initial,
  saved,
  builtIn,
  taken,
  onSaved,
  onClose,
}: {
  initial: ChallengeRow;
  saved?: Row;
  builtIn: boolean;
  taken: (n: number) => boolean;
  onSaved: (r: Row | null, message: string) => Promise<void>;
  onClose: () => void;
}) {
  const { client } = useAdmin();
  const [r, setR] = useState<ChallengeRow>(initial);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<Revision[]>();
  useUnsaved(dirty);
  const set = (p: Partial<ChallengeRow>) => {
    setR((x) => ({ ...x, ...p }));
    setDirty(true);
  };
  const env = ENVIRONMENTS[r.env as EnvId];
  const problems = [...rowProblems(r), ...(taken(r.n) ? [`Number ${r.n} is already used. Open that challenge to change it.`] : [])];
  const table = useMemo(() => {
    const exp = toInputNames(r.expected, r.vars);
    if (!exp.ok || !r.vars.length) return null;
    const p = parse(exp.text);
    if (!p.ok) return null;
    return combinationsOf(r.vars).map((row) => ({ row, q: evalAst(p.ast, row) }));
  }, [r.expected, r.vars]);

  async function run(action: string, payload: object, message: string, close = false) {
    setBusy(true);
    setError('');
    try {
      const out = await callLogic<Row>(client, action, payload);
      setDirty(false);
      await onSaved(close ? null : out, message);
    } catch (e) {
      setError(reason(e));
    } finally {
      setBusy(false);
    }
  }
  // Saved with input names so the app never depends on letter order.
  const named = (): ChallengeRow => ({
    ...r,
    expected: (toInputNames(r.expected, r.vars) as { text: string }).text,
    start_expression: r.kind === 'debug' ? (toInputNames(r.start_expression ?? '', r.vars) as { text: string }).text : null,
    hints: r.hints.filter((h) => h.trim()),
  });
  const save = () => run('save', { challenge: named(), expected: saved?.version ?? null }, 'Challenge saved as a draft. Publish it when it is ready.');
  const status = (s: ChallengeRow['status'], text: string) => run('status', { n: r.n, status: s }, text);

  const toggleVar = (id: string, on: boolean) => set({ vars: on ? [...r.vars, id].slice(0, 4) : r.vars.filter((v) => v !== id) });
  const exit = r.exit ?? null;

  return (
    <Modal title={saved ? `Edit challenge ${r.n}` : builtIn ? `Change built-in challenge ${r.n}` : 'New challenge'} onClose={() => discard(dirty) && onClose()}>
      {error && (
        <p className="ca-alert" role="alert">
          {error}
        </p>
      )}
      {saved && (
        <p className="ca-muted">
          {STATUS[saved.status]} · version {saved.version}
          {builtIn && ' · replaces the built-in challenge with this number while published'}
        </p>
      )}
      <div className="ca-grid">
        {!saved && <Num label="Number" min={1} max={999} value={r.n} onChange={(n) => set({ n })} hint={builtIn ? 'The built-in challenge with this number is replaced when you publish.' : 'Pupils see challenges in learning order, not by number.'} />}
        <Text label="Title" value={r.title} onChange={(title) => set({ title })} />
        <Select label="Level" value={r.tier} options={LEVELS} onChange={(tier) => set({ tier: tier as Tier })} />
        <Select label="Type" value={r.kind} options={[['build', 'Build a circuit'], ['debug', 'Fix a faulty circuit']]} onChange={(kind) => set({ kind: kind as 'build' | 'debug' })} />
        <Select
          label="Scene"
          value={r.env}
          options={Object.values(ENVIRONMENTS).map((e) => [e.id, e.title])}
          onChange={(id) => {
            const e = ENVIRONMENTS[id as EnvId];
            set({ env: id, vars: r.vars.filter((v) => e.vars.some((x) => x.id === v)), output: e.outputs.some((o) => o.id === r.output) ? r.output : e.outputs[0].id });
          }}
          hint={env?.blurb}
        />
        {env && (
          <fieldset className="ca-field wide lc-admin-inputs">
            <legend>Inputs (up to four, in letter order)</legend>
            {env.vars.map((v) => {
              const i = r.vars.indexOf(v.id);
              return (
                <Check key={v.id} label={`${i >= 0 ? letter(i) + ' = ' : ''}${v.label}: 1 when ${v.on}`} checked={i >= 0} onChange={(on) => toggleVar(v.id, on)} />
              );
            })}
          </fieldset>
        )}
        {env && <Select label="Output" value={r.output} options={env.outputs.map((o) => [o.id, o.label])} onChange={(output) => set({ output })} />}
        <Text label="Expected behaviour" value={r.expected} onChange={(expected) => set({ expected })} placeholder="A AND NOT B" hint={`Use the letters ${r.vars.map((_, i) => letter(i)).join(', ') || 'A, B…'} with AND, OR and NOT. Pupils never see this in independent mode.`} />
        {r.kind === 'debug' && <Text label="Faulty starting circuit" value={r.start_expression ?? ''} onChange={(start_expression) => set({ start_expression })} placeholder="A OR B" hint="The circuit pupils start with and must repair." />}
        <Area label="Instruction for pupils" rows={3} value={r.brief} onChange={(brief) => set({ brief })} />
        <Lines label="Hints" hint="One per line, from gentle to most helpful." {...plain} value={r.hints} onChange={(hints) => set({ hints })} />
        <Select
          label="Show it after"
          value={r.after ? String(r.after) : ''}
          none="End of its level"
          options={BUILT_IN.filter((c) => c.n !== r.n).map((c) => [String(c.n), `${c.n}. ${c.title}`])}
          onChange={(v) => set({ after: v ? Number(v) : null })}
        />
        <Num label="Minutes" min={1} max={60} value={r.minutes ?? undefined} onChange={(minutes) => set({ minutes })} hint="Optional estimate." />
        <Check label="Write my own exit question (otherwise one is made from the expected behaviour)" checked={!!exit} onChange={(on) => set({ exit: on ? { prompt: '', options: ['', ''], answer: 0, explain: '' } : null })} />
        {exit && (
          <>
            <Text label="Exit question" value={exit.prompt} onChange={(prompt) => set({ exit: { ...exit, prompt } })} />
            <Lines label="Options" hint="One per line, two to five." {...plain} value={exit.options} onChange={(options) => set({ exit: { ...exit, options: options.slice(0, 5), answer: Math.min(exit.answer, Math.max(0, options.length - 1)) } })} />
            <Select label="Right answer" value={String(exit.answer)} options={exit.options.map((o, i) => [String(i), o || `Option ${i + 1}`])} onChange={(v) => set({ exit: { ...exit, answer: Number(v) } })} />
            <Text label="Explanation" value={exit.explain} onChange={(explain) => set({ exit: { ...exit, explain } })} hint="Shown straight after the pupil answers." />
          </>
        )}
      </div>
      {table && env && (
        <div className="ca-table lc-admin-table">
          <h3>Truth table pupils must match</h3>
          <table>
            <thead>
              <tr>
                {r.vars.map((v, i) => (
                  <th key={v}>
                    {letter(i)} {env.vars.find((x) => x.id === v)?.label}
                  </th>
                ))}
                <th>Q {env.outputs.find((o) => o.id === r.output)?.label}</th>
              </tr>
            </thead>
            <tbody>
              {table.map(({ row, q }, i) => (
                <tr key={i}>
                  {r.vars.map((v) => (
                    <td key={v}>{row[v] ? 1 : 0}</td>
                  ))}
                  <td>
                    <b>{q ? 1 : 0}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {problems.length > 0 && (
        <ul className="ca-alert lc-admin-problems" aria-label="Problems">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <div className="ca-actions">
        <button className="ep-btn primary" disabled={busy || !dirty || problems.length > 0} onClick={() => void save()}>
          Save draft
        </button>
        <button
          className="ep-btn"
          disabled={problems.length > 0}
          onClick={() => {
            setPreview({ ...named(), status: 'published' });
            window.open(`#/systemscraft/logic/challenge/${r.n}`, '_blank', 'noopener');
          }}
        >
          <ExternalLink size={16} aria-hidden="true" /> Preview in LogicCraft
        </button>
        {saved && !dirty && saved.status !== 'published' && (
          <button className="ep-btn" disabled={busy || rowProblems(saved).length > 0} onClick={() => void status('published', 'Published. Pupils see it the next time they open LogicCraft.')}>
            Publish
          </button>
        )}
        {saved && !dirty && saved.status === 'published' && (
          <button className="ep-btn" disabled={busy} onClick={() => void status('draft', 'Back to draft. Pupils no longer see this version.')}>
            Back to draft
          </button>
        )}
        {saved && !dirty && builtIn && saved.status !== 'hidden' && (
          <button className="ep-btn" disabled={busy} onClick={() => void status('hidden', 'Hidden. Pupils no longer see this challenge.')}>
            Hide from pupils
          </button>
        )}
        {saved && !dirty && saved.status !== 'archived' && (
          <button className="ep-btn" disabled={busy} onClick={() => void status('archived', builtIn ? 'Archived. Pupils see the built-in challenge again.' : 'Archived. Pupils no longer see it.')}>
            Archive
          </button>
        )}
        {saved && (
          <button
            className="ep-btn"
            onClick={async () => {
              try {
                setHistory(await callLogic<Revision[]>(client, 'history', { n: r.n }));
              } catch (e) {
                setError(reason(e));
              }
            }}
          >
            <HistoryIcon size={16} aria-hidden="true" /> History
          </button>
        )}
      </div>
      {history && (
        <ol className="ca-list lc-admin-history" aria-label="Versions">
          {history.map((h) => (
            <li key={h.version + h.action + h.at}>
              <span>
                Version {h.version}: {h.action} · {new Date(h.at).toLocaleString()}
              </span>
              <button className="ep-btn small" onClick={() => {
                  setR(forEditing(h.snapshot));
                  setDirty(true);
                }}>
                Load into the editor
              </button>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}
