import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Eye, Plus } from 'lucide-react';
import { KIND_LABEL } from '../examprep/bank';
import { rowToItem, usable } from '../examprep/content/map';
import type { Item, ItemKind } from '../examprep/types';
import {
  download,
  reason,
  useAdmin,
  type FullQuestion,
  type QuestionSummary,
  type Status,
} from './api';
import { StatusPill } from './controls';
import { FilterBar } from './FilterBar';
import { filterQuestions, NO_FILTERS, type Filters } from './filters';
import { exportJson } from './importer';
import { Preview } from './Preview';
import { QuestionEditor, type Target } from './QuestionEditor';

const PAGE = 50;
const KEYS = Object.keys(NO_FILTERS) as (keyof Filters)[];

export function Questions() {
  const { call, course, start, say } = useAdmin();
  const [params, setParams] = useSearchParams();
  const [list, setList] = useState<QuestionSummary[]>();
  const [error, setError] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [limit, setLimit] = useState(PAGE);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Item[]>();

  // Filters and the open question live in the address, so Back works.
  const filters = Object.fromEntries(
    KEYS.map((k) => [k, params.get(k) ?? '']),
  ) as Filters;
  const go = (f: Filters, t?: Target) => {
    const next = new URLSearchParams({ course });
    for (const k of KEYS) if (f[k]) next.set(k, f[k]);
    if (t?.id) next.set('edit', t.id);
    else if (t?.copy) next.set('copy', t.copy);
    else if (t) next.set('new', '1');
    setParams(next, { replace: !t });
  };
  const target: Target | undefined = params.get('edit')
    ? { id: params.get('edit')! }
    : params.get('copy')
      ? { copy: params.get('copy')! }
      : params.get('new')
        ? { spec: filters.spec, unit: filters.unit }
        : undefined;

  const load = useCallback(async () => {
    try {
      setList(await call<QuestionSummary[]>('questions', { course }));
      setError('');
    } catch (e) {
      setError(reason(e));
    }
  }, [call, course]);
  useEffect(() => {
    setList(undefined);
    setPicked([]);
    void load();
  }, [load]);

  const query = params.toString();
  const found = useMemo(
    () => filterQuestions(list ?? [], filters),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [list, query],
  );
  const chosen = picked.filter((id) => found.some((q) => q.id === id));

  async function status(ids: string[], to: Status) {
    setBusy(true);
    setError('');
    try {
      await call('set_status', { entity: 'question', ids, status: to });
      say(
        `${ids.length} ${ids.length === 1 ? 'question' : 'questions'} ${to === 'published' ? 'published' : to === 'reviewed' ? 'marked as reviewed' : 'moved to draft'}.`,
      );
      setPicked([]);
      await load();
    } catch (e) {
      setError('Nothing was changed. ' + reason(e));
    } finally {
      setBusy(false);
    }
  }
  async function full(ids: string[]) {
    setError('');
    const rows = await call<FullQuestion[]>('preview', { ids });
    return ids.flatMap((id) => rows.find((r) => r.id === id) ?? []);
  }
  async function look(ids: string[]) {
    try {
      const items = (await full(ids)).filter(usable).map(rowToItem);
      if (items.length) setPreview(items);
      else setError('This question is too unfinished to preview.');
    } catch (e) {
      setError(reason(e));
    }
  }
  async function save(ids: string[]) {
    try {
      const rows = await full(ids);
      const used = new Set(rows.map((r) => r.scenario));
      download(
        `questions-${course}.json`,
        exportJson(
          rows,
          start.scenarios.filter((s) => used.has(s.id)),
        ),
        'application/json',
      );
    } catch (e) {
      setError(reason(e));
    }
  }

  if (target)
    return (
      <QuestionEditor
        key={JSON.stringify(target)}
        target={target}
        onClose={() => go(filters)}
        onSaved={() => void load()}
        onOpen={(t) => go(filters, t)}
      />
    );
  return (
    <>
      <div className="ca-head">
        <h2>Questions</h2>
        <button className="ep-btn primary" onClick={() => go(filters, {})}>
          <Plus size={18} aria-hidden="true" /> New question
        </button>
      </div>
      <FilterBar
        value={filters}
        onChange={(f) => {
          setLimit(PAGE);
          go(f);
        }}
      />
      {error && (
        <p className="ca-alert" role="alert">
          {error}
        </p>
      )}
      {!list && !error && <p role="status">Loading questions…</p>}
      {list && (
        <>
          <div className="ca-bar">
            <label className="ca-check">
              <input
                type="checkbox"
                checked={!!found.length && chosen.length === found.length}
                onChange={(e) =>
                  setPicked(e.target.checked ? found.map((q) => q.id) : [])
                }
              />
              Select all {found.length}
            </label>
            <span role="status">
              {found.length} of {list.length} questions
              {chosen.length ? `, ${chosen.length} selected` : ''}
            </span>
            <span className="ca-push" />
            {!!chosen.length && (
              <>
                <button
                  className="ep-btn small"
                  onClick={() => void look(chosen.slice(0, 60))}
                >
                  <Eye size={16} aria-hidden="true" /> Preview
                </button>
                <button
                  className="ep-btn small"
                  onClick={() => void save(chosen)}
                >
                  <Download size={16} aria-hidden="true" /> Export JSON
                </button>
                <button
                  className="ep-btn small"
                  disabled={busy}
                  onClick={() => void status(chosen, 'reviewed')}
                >
                  Mark reviewed
                </button>
                <button
                  className="ep-btn small"
                  disabled={busy}
                  onClick={() => void status(chosen, 'draft')}
                >
                  Unpublish
                </button>
                <button
                  className="ep-btn small primary"
                  disabled={busy}
                  onClick={() => void status(chosen, 'published')}
                >
                  Publish
                </button>
              </>
            )}
          </div>
          {!found.length && (
            <p className="ca-note">
              No questions match. Clear a filter or create a new question.
            </p>
          )}
          <ul className="ca-list">
            {found.slice(0, limit).map((q) => (
              <li key={q.id}>
                <input
                  type="checkbox"
                  aria-label={'Select ' + q.id}
                  checked={picked.includes(q.id)}
                  onChange={(e) =>
                    setPicked((p) =>
                      e.target.checked
                        ? [...p, q.id]
                        : p.filter((x) => x !== q.id),
                    )
                  }
                />
                <button
                  className="ca-open"
                  onClick={() => go(filters, { id: q.id })}
                >
                  <strong>{q.prompt || 'No question text yet'}</strong>
                  <small>
                    {q.spec} · {KIND_LABEL[q.kind as ItemKind]} · {q.marks}{' '}
                    {q.marks === 1 ? 'mark' : 'marks'} · {q.id}
                    {q.papers.length
                      ? ` · in ${q.papers.length} ${q.papers.length === 1 ? 'paper' : 'papers'}`
                      : ''}
                  </small>
                </button>
                {!!q.problems && (
                  <span className="ca-pill warn">Needs finishing</span>
                )}
                {q.visibility === 'protected' && (
                  <span className="ca-pill">Exam only</span>
                )}
                {!q.reviewed_at && (
                  <span className="ca-pill">Not reviewed</span>
                )}
                <StatusPill status={q.status} />
                <button
                  className="ca-icon"
                  aria-label={'Preview ' + q.id}
                  title="Preview"
                  onClick={() => void look([q.id])}
                >
                  <Eye size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          {found.length > limit && (
            <button className="ep-btn" onClick={() => setLimit(limit + PAGE)}>
              Show more
            </button>
          )}
        </>
      )}
      {preview && (
        <Preview items={preview} onClose={() => setPreview(undefined)} />
      )}
    </>
  );
}
