import { useCallback, useEffect, useState } from 'react';
import { KIND_LABEL } from '../examprep/bank';
import type { ItemKind } from '../examprep/types';
import { reason, useAdmin, type CoverageRow } from './api';
import { Check } from './controls';

export function Coverage({
  onOpen,
  onNew,
}: {
  onOpen: (unit: string, spec: string) => void;
  onNew: (unit: string, spec: string) => void;
}) {
  const { call, course, start, say } = useAdmin();
  const [rows, setRows] = useState<CoverageRow[]>();
  const [error, setError] = useState('');
  const [missing, setMissing] = useState(false);
  const load = useCallback(async () => {
    try {
      setRows(await call<CoverageRow[]>('coverage', { course }));
    } catch (e) {
      setError(reason(e));
    }
  }, [call, course]);
  useEffect(() => {
    setRows(undefined);
    void load();
  }, [load]);
  async function target(r: CoverageRow, n: number) {
    if (n === r.target || !Number.isInteger(n) || n < 0) return;
    try {
      await call('set_target', { unit: r.unit, code: r.code, target: n });
      say(`Target for ${r.code} is now ${n}.`);
      await load();
    } catch (e) {
      setError(reason(e));
    }
  }
  if (error)
    return (
      <p className="ca-alert" role="alert">
        {error}
      </p>
    );
  if (!rows) return <p role="status">Checking coverage…</p>;
  const short = rows.filter((r) => r.published < r.target);
  const shown = missing
    ? rows.filter((r) => r.published < r.target || r.gaps.length)
    : rows;
  return (
    <>
      <div className="ca-head">
        <h2>Specification coverage</h2>
      </div>
      <p>
        {short.length
          ? `${short.length} of ${rows.length} references have fewer published questions than their target.`
          : `All ${rows.length} references meet their target.`}{' '}
        “Not mentioned yet” compares the specification wording with the text of
        published questions. Treat it as a prompt to check, not as proof.
      </p>
      <Check
        label="Only show references with something missing"
        checked={missing}
        onChange={setMissing}
      />
      <div className="ca-coverage">
        {shown.map((r) => {
          const topic = start.topics.find((t) => t.id === r.topic);
          return (
            <section className="ca-panel" key={r.unit + r.code}>
              <div className="ca-row">
                <h3>
                  {r.code} {r.title}
                </h3>
                <span className="ca-push" />
                <span
                  className={
                    'ca-pill ' + (r.published < r.target ? 'warn' : 'published')
                  }
                >
                  {r.published < r.target
                    ? `${r.target - r.published} short`
                    : 'On target'}
                </span>
              </div>
              <small>
                {topic?.code} {topic?.title}
              </small>
              <progress
                value={Math.min(r.published, r.target)}
                max={r.target || 1}
                aria-label={`${r.published} of ${r.target} questions`}
              />
              <p>
                <b>{r.published}</b> published ({r.marks} marks),{' '}
                {r.unpublished} unpublished, {r.cards} flashcards.{' '}
                <label>
                  Target{' '}
                  <input
                    className="ca-tiny"
                    type="number"
                    min={0}
                    max={500}
                    defaultValue={r.target}
                    onBlur={(e) => void target(r, Number(e.target.value))}
                  />
                </label>
              </p>
              <p className="ca-muted">
                {Object.entries(r.kinds)
                  .map(([k, n]) => `${KIND_LABEL[k as ItemKind] ?? k} ${n}`)
                  .join(' · ') || 'No published questions'}
              </p>
              {!!r.gaps.length && (
                <p>
                  <b>Not mentioned yet:</b> {r.gaps.join('; ')}
                </p>
              )}
              <div className="ca-actions">
                <button
                  className="ep-btn small"
                  onClick={() => onOpen(r.unit, r.code)}
                >
                  See questions
                </button>
                <button
                  className="ep-btn small"
                  onClick={() => onNew(r.unit, r.code)}
                >
                  Write a question
                </button>
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
