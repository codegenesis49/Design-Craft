// Learning objectives, success criteria and key questions for each topic.
// Planning a lesson starts from these. They can be edited here one at a time,
// or copied out, improved with an AI assistant and pasted back.
import { useEffect, useMemo, useState } from 'react';
import { useLearning } from '../learning/session';
import { AIMS, asText, forgetAims, fromText, lines, loadAims, type AimRow, type Aims } from '../lessons/aims';
import { reason, useAdmin } from './api';
import { Area, discard, Modal, Select, useUnsaved } from './controls';

const ASK = `Improve these learning objectives, success criteria and key questions for my computing lessons.
Rules: use plain British English that a 14 year old can read. Keep each line under 20 words. Start success criteria with "I can". Stay within the topic named on each heading and do not add specification references. Keep every line in square brackets exactly as it is, keep the three headings, and send back every topic in the same layout.`;
const fail = (e: unknown) => {
  const x = e as { code?: string; message?: string };
  if (x.code === 'P0001') return x.message!;
  if (x.code === 'PGRST202' || x.code === '42883') return 'Lesson aims have not been set up in the database yet. Apply the topic aims migration first.';
  return reason(e);
};
const name = (r: AimRow) => (r.id.startsWith('t|') ? `${r.code} ${r.title} (whole topic)` : `${r.code} ${r.title}`);

export function LessonAims() {
  const { client } = useLearning();
  const { course, say } = useAdmin();
  const [rows, setRows] = useState<AimRow[]>();
  const [error, setError] = useState('');
  const [topic, setTopic] = useState('');
  const [edit, setEdit] = useState<AimRow>();
  const [paste, setPaste] = useState(false);
  useEffect(() => {
    if (!client) return;
    let stop = false;
    loadAims(client).then((r) => !stop && setRows(r), (e) => !stop && setError(fail(e)));
    return () => { stop = true; };
  }, [client]);
  const here = useMemo(() => rows?.filter((r) => r.course === course) ?? [], [rows, course]);
  const topics = here.filter((r) => r.id.startsWith('t|'));
  const shown = topics.some((t) => t.topic === topic) ? here.filter((r) => r.topic === topic) : here;
  async function save(list: AimRow[]) {
    const { data, error } = await client!.rpc('topic_aims_save', { list: list.map(({ id, version, objectives, criteria, questions }) => ({ id, version, objectives, criteria, questions })) });
    if (error) throw error;
    forgetAims();
    setRows(data as AimRow[]);
    say(list.length === 1 ? 'Saved. New lessons use this wording.' : `Saved ${list.length} topics. New lessons use this wording.`);
  }
  async function copy() {
    try { await navigator.clipboard.writeText(`${ASK}\n\n${asText(shown)}`); say(`Copied ${shown.length}. Paste it into your AI assistant.`); } catch { say('Your browser did not allow copying.', true); }
  }
  return (
    <>
      <div className="ca-head"><div><h2>Lesson aims</h2><p className="ca-muted">These fill in when a teacher plans a lesson and chooses a topic. Changing them here does not change lessons already made.</p></div></div>
      {error && <p className="ca-alert" role="alert">{error}</p>}
      {!rows && !error && <p role="status">Loading…</p>}
      {rows && <>
        <div className="ca-bar">
          <Select label="Topic" value={topic} onChange={setTopic} options={[['', 'All topics'], ...topics.map((t): [string, string] => [t.topic, `${t.code} ${t.title}`])]} />
          <span className="ca-muted">{shown.length} shown</span><span className="ca-push" />
          <button type="button" className="ep-btn small" disabled={!shown.length} onClick={() => void copy()}>Copy for ChatGPT</button>
          <button type="button" className="ep-btn small primary" disabled={!shown.length} onClick={() => setPaste(true)}>Paste improvements</button>
        </div>
        {!shown.length && <p className="ca-note">There are no lesson aims for this course yet.</p>}
        <ul className="ca-list">{shown.map((r) => <li key={r.id}><button type="button" className="ca-open" onClick={() => setEdit(r)}><b>{name(r)}</b><small>{r.objectives.join(' · ')}</small></button></li>)}</ul>
      </>}
      {edit && <Edit row={edit} save={save} onClose={() => setEdit(undefined)} />}
      {paste && <Paste rows={here} save={save} onClose={() => setPaste(false)} />}
    </>
  );
}

function Edit({ row, save, onClose }: { row: AimRow; save: (l: AimRow[]) => Promise<void>; onClose: () => void }) {
  const [text, setText] = useState(() => Object.fromEntries(AIMS.map(([k]) => [k, row[k].join('\n')])) as Record<keyof Aims, string>);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dirty = AIMS.some(([k]) => text[k] !== row[k].join('\n'));
  useUnsaved(dirty);
  async function go() {
    setBusy(true);
    try { await save([{ ...row, ...(Object.fromEntries(AIMS.map(([k]) => [k, lines(text[k])])) as Aims) }]); onClose(); } catch (e) { setError(fail(e)); setBusy(false); }
  }
  return (
    <Modal title={name(row)} onClose={() => { if (discard(dirty)) onClose(); }}>
      <form className="ca-grid" onSubmit={(e) => { e.preventDefault(); void go(); }}>
        {error && <p className="ca-alert wide" role="alert">{error}</p>}
        {AIMS.map(([k, label]) => <Area key={k} label={label} hint="One on each line." rows={5} value={text[k]} onChange={(v) => setText({ ...text, [k]: v })} />)}
        <div className="ca-actions wide"><button className="ep-btn primary" disabled={busy || !dirty}>{busy ? 'Saving…' : 'Save'}</button></div>
      </form>
    </Modal>
  );
}

function Paste({ rows, save, onClose }: { rows: AimRow[]; save: (l: AimRow[]) => Promise<void>; onClose: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { changed, problems } = useMemo(() => (text.trim() ? fromText(text, rows) : { changed: [], problems: [] }), [text, rows]);
  useUnsaved(!!text.trim());
  async function go() {
    setBusy(true);
    try { await save(changed); onClose(); } catch (e) { setError(fail(e)); setBusy(false); }
  }
  return (
    <Modal title="Paste improvements" onClose={() => { if (discard(!!text.trim())) onClose(); }}>
      <div className="ca-grid">
        {error && <p className="ca-alert wide" role="alert">{error}</p>}
        <Area label="The whole reply" hint="Paste it as it came. You see every change before it is saved." rows={8} value={text} onChange={setText} />
        {problems.length > 0 && <ul className="ca-alert wide" role="alert">{problems.slice(0, 6).map((p) => <li key={p}>{p}</li>)}</ul>}
        {text.trim() && !problems.length && <p className="wide" role="status">{changed.length ? `${changed.length} ${changed.length === 1 ? 'topic changes' : 'topics change'}.` : 'Nothing is different.'}</p>}
        {!problems.length && changed.map((r) => { const was = rows.find((x) => x.id === r.id)!; return (
          <details key={r.id} className="wide" open={changed.length < 4 || undefined}><summary>{name(r)}</summary>
            {AIMS.filter(([k]) => r[k].join('\n') !== was[k].join('\n')).map(([k, label]) => <div key={k}><h4>{label}</h4><ul>{was[k].filter((x) => !r[k].includes(x)).map((x) => <li key={'-' + x}><del>{x}</del></li>)}{r[k].map((x) => <li key={x}>{was[k].includes(x) ? x : <ins>{x}</ins>}</li>)}</ul></div>)}
          </details>); })}
        <div className="ca-actions wide"><button type="button" className="ep-btn primary" disabled={busy || !changed.length || problems.length > 0} onClick={() => void go()}>{busy ? 'Saving…' : 'Save these changes'}</button></div>
      </div>
    </Modal>
  );
}
