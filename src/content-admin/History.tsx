import { useEffect, useState } from 'react';
import { rowToItem, usable } from '../examprep/content/map';
import type { Item } from '../examprep/types';
import { wordsOf, type TopicBody } from '../lessons/TopicBody';
import { reason, useAdmin, when, type Revision } from './api';
import { Modal } from './controls';
import { Preview } from './Preview';

type Version = {
  entity: Revision['entity'];
  version: number;
  data: Record<string, unknown>;
};
const SAVE: Record<Revision['entity'], [action: string, key: string]> = {
  question: ['save_question', 'question'],
  scenario: ['save_scenario', 'scenario'],
  paper: ['save_paper', 'paper'],
  flashcard: ['save_flashcard', 'card'],
  term: ['save_term', 'term'],
  diagram: ['save_diagram', 'diagram'],
  page: ['save_page', 'page'],
  practical: ['save_practical', 'activity'],
};
const NAME = {
  question: 'Question',
  scenario: 'Scenario',
  paper: 'Paper',
  flashcard: 'Flashcard',
  term: 'Term',
  diagram: 'Diagram',
  page: 'Lesson page',
  practical: 'DesignCraft activity',
};

/** Fields that identify or date a version rather than describe it. */
const SKIP = new Set([
  'version',
  'v',
  'updated_at',
  'reviewed_at',
  'position',
  'provenance',
  'status',
  'released',
  'problems',
  'questions',
]);
/** Plain list of what differs between two versions. */
export function changes(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
) {
  const out: { field: string; from: string; to: string }[] = [];
  const flat = (o: Record<string, unknown>) => ({
    ...o,
    // A lesson page is compared section by section.
    ...Object.fromEntries(((o.body as TopicBody | undefined)?.sections ?? []).map((s) => [
      `Section: ${s.heading}`,
      [wordsOf(s), s.blocks?.map((b) => ('id' in b ? b.id : 'src' in b ? b.src : 'name' in b ? b.name : b.type).replace(/_/g, ' ')).join(', ')].filter(Boolean).join('\n'),
    ])),
    ...(o.body ? { body: JSON.stringify({ ...(o.body as object), sections: undefined }) } : {}),
    ...((o.content as object) ?? {}),
    ...Object.fromEntries(
      Object.entries((o.answer as object) ?? {}).map(([k, v]) => [
        'answer: ' + k,
        v,
      ]),
    ),
    content: undefined,
    answer: undefined,
  });
  const x = flat(a) as Record<string, unknown>;
  const y = flat(b) as Record<string, unknown>;
  const show = (v: unknown) =>
    v === undefined || v === null || v === ''
      ? '(empty)'
      : typeof v === 'string'
        ? v
        : JSON.stringify(v);
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)]))
    if (!SKIP.has(k) && show(x[k]) !== show(y[k]))
      out.push({ field: k, from: show(x[k]), to: show(y[k]) });
  return out;
}

export function HistoryPanel({
  entity,
  id,
  current,
  onClose,
  onRestored,
}: {
  entity: Revision['entity'];
  id: string;
  current: number;
  onClose: () => void;
  onRestored: () => void;
}) {
  const { call, say } = useAdmin();
  const [rows, setRows] = useState<Revision[]>();
  const [open, setOpen] = useState<{
    rev: Revision;
    v: Version;
    diff?: ReturnType<typeof changes>;
  }>();
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<Item>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    call<Revision[]>('history', { entity, id })
      .then(setRows)
      .catch((e) => setError(reason(e)));
  }, [call, entity, id]);

  async function look(rev: Revision) {
    setError('');
    try {
      const v = await call<Version>('version', { revision: rev.id });
      const newest = rows![0];
      const latest =
        newest.id === rev.id
          ? v
          : await call<Version>('version', { revision: newest.id });
      setOpen({ rev, v, diff: changes(v.data, latest.data) });
    } catch (e) {
      setError(reason(e));
    }
  }
  async function restore() {
    if (!open) return;
    setBusy(true);
    setError('');
    const [action, key] = SAVE[entity];
    // Terms and pages keep the status they have now.
    const data =
      entity === 'term' || entity === 'page'
        ? { ...open.v.data, status: undefined }
        : open.v.data;
    try {
      await call(action, {
        [key]: data,
        expected: current,
        note: `Restored from version ${open.v.version}`,
      });
      say(`Version ${open.v.version} is back as the newest version.`);
      onRestored();
    } catch (e) {
      setError(reason(e));
    } finally {
      setBusy(false);
    }
  }
  const asItem =
    open && entity === 'question' && usable(open.v.data as never)
      ? rowToItem(open.v.data as never)
      : undefined;
  return (
    <Modal title={`${NAME[entity]} history`} onClose={onClose}>
      {error && (
        <p className="ca-alert" role="alert">
          {error}
        </p>
      )}
      {!rows && !error && <p role="status">Loading history…</p>}
      <div className="ca-history">
        <ol className="ca-list">
          {rows?.map((r) => (
            <li key={r.id} className={open?.rev.id === r.id ? 'on' : ''}>
              <button className="ca-open" onClick={() => void look(r)}>
                <strong>
                  Version {r.version}: {r.action}
                </strong>
                <small>
                  {when(r.at)} · {r.by}
                  {r.note ? ` · ${r.note}` : ''}
                </small>
              </button>
            </li>
          ))}
        </ol>
        {open && (
          <section aria-live="polite">
            <h3>Version {open.v.version}</h3>
            {open.diff?.length ? (
              <>
                <p>Different from the newest version:</p>
                <dl className="ca-diff">
                  {open.diff.map((d) => (
                    <div key={d.field}>
                      <dt>{d.field}</dt>
                      <dd>
                        <del>{d.from}</del>
                      </dd>
                      <dd>
                        <ins>{d.to}</ins>
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="ca-muted">
                  Crossed out: this version. Underlined: the newest version.
                </p>
              </>
            ) : (
              <p>The wording is the same as the newest version.</p>
            )}
            <div className="ca-actions">
              {asItem && (
                <button
                  className="ep-btn small"
                  onClick={() => setPreview(asItem)}
                >
                  Preview this version
                </button>
              )}
              {!!open.diff?.length && (
                <button
                  className="ep-btn small primary"
                  disabled={busy}
                  onClick={() => void restore()}
                >
                  Restore this version
                </button>
              )}
            </div>
          </section>
        )}
      </div>
      {preview && (
        <Preview items={[preview]} onClose={() => setPreview(undefined)} />
      )}
    </Modal>
  );
}

/** Recent changes by administrators, across everything. */
export function HistoryPage({ onOpen }: { onOpen: (r: Revision) => void }) {
  const { call } = useAdmin();
  const [rows, setRows] = useState<Revision[]>();
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const load = async (before?: number) => {
    try {
      const next = await call<Revision[]>('history', before ? { before } : {});
      setRows((r) => (before ? [...(r ?? []), ...next] : next));
      setMore(next.length === 100);
    } catch (e) {
      setError(reason(e));
    }
  };
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call]);
  return (
    <>
      <div className="ca-head">
        <h2>Recent changes</h2>
      </div>
      {error && (
        <p className="ca-alert" role="alert">
          {error}
        </p>
      )}
      {!rows && !error && <p role="status">Loading changes…</p>}
      {rows?.length === 0 && (
        <p className="ca-note">
          No changes yet. Every save, publish and restore is listed here.
        </p>
      )}
      <ul className="ca-list">
        {rows?.map((r) => (
          <li key={r.id}>
            <button className="ca-open" onClick={() => onOpen(r)}>
              <strong>{r.title || r.entity_id}</strong>
              <small>
                {NAME[r.entity]} {r.action} · version {r.version} · {when(r.at)}{' '}
                · {r.by}
                {r.note ? ` · ${r.note}` : ''}
              </small>
            </button>
          </li>
        ))}
      </ul>
      {more && (
        <button
          className="ep-btn"
          onClick={() => void load(rows![rows!.length - 1].id)}
        >
          Show more
        </button>
      )}
    </>
  );
}
