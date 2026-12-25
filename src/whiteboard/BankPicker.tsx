// Choosing a Whiteboard question from the central question bank. The list has
// no answers in it; the full question is fetched when a teacher opens one.
import { useEffect, useMemo, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { bankList, lessons, message } from '../lessons/api';
import type { Bank, Body } from '../lessons/api';
import { BOARD_KINDS, fromBank, search } from './bank';
import type { Filter, NewQuestion } from './bank';
import { QuestionText } from './common';
import { LETTERS } from './Display';

const PAGE = 30;
// Where the teacher was, so the next question is one click away.
let last: Filter = { unit: '', spec: '', kind: '', find: '' };

export function BankPicker({
  client,
  used,
  save,
  change,
}: {
  client: SupabaseClient | null;
  /** The text of questions already in this session. */
  used: string[];
  save: (q: NewQuestion, publish: boolean) => Promise<void>;
  change: (q: NewQuestion) => void;
}) {
  const [bank, setBank] = useState<Bank>();
  const [error, setError] = useState('');
  const [at, setAt] = useState(last);
  const [show, setShow] = useState(PAGE);
  const [open, setOpen] = useState('');
  useEffect(() => {
    let stop = false;
    bankList(client).then(
      (b) => !stop && setBank(b),
      (e) => !stop && setError(message(e)),
    );
    return () => {
      stop = true;
    };
  }, [client]);
  const units = useMemo(
    () =>
      (bank?.units ?? []).filter((u) =>
        bank!.questions.some(
          (q) => q.unit === u.id && BOARD_KINDS.includes(q.kind),
        ),
      ),
    [bank],
  );
  const unit = at.unit || units[0]?.id || '';
  const list = useMemo(
    () => (bank ? search(bank, { ...at, unit }) : []),
    [bank, at, unit],
  );
  function filter(patch: Partial<Filter>) {
    last = { ...at, unit, ...patch };
    setAt(last);
    setShow(PAGE);
    setOpen('');
  }
  if (error)
    return (
      <p className="wb-error" role="alert">
        {error}
      </p>
    );
  if (!bank)
    return (
      <p className="wb-muted" role="status">
        Loading the question bank…
      </p>
    );
  const searching = !!at.find.trim();
  const specs = bank.specs.filter(
    (s) =>
      s.unit === unit &&
      bank.questions.some(
        (q) =>
          q.unit === unit && q.spec === s.code && BOARD_KINDS.includes(q.kind),
      ),
  );
  return (
    <div className="wb-bank">
      <div className="wb-bank-filters">
        <label className="wb-field">
          Unit
          <select
            value={unit}
            disabled={searching}
            onChange={(e) => filter({ unit: e.target.value, spec: '' })}
          >
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {bank.courses.find((c) => c.id === u.course)?.title}: {u.title}
              </option>
            ))}
          </select>
        </label>
        <label className="wb-field">
          Topic
          <select
            value={at.spec}
            disabled={searching}
            onChange={(e) => filter({ spec: e.target.value })}
          >
            <option value="">All topics</option>
            {specs.map((s) => (
              <option key={s.code} value={s.code}>
                {s.code} {s.title}
              </option>
            ))}
          </select>
        </label>
        <label className="wb-field">
          Type
          <select
            value={at.kind}
            onChange={(e) => filter({ kind: e.target.value })}
          >
            <option value="">All types</option>
            {bank.types
              .filter((t) => BOARD_KINDS.includes(t.kind))
              .map((t) => (
                <option key={t.kind} value={t.kind}>
                  {t.label}
                </option>
              ))}
          </select>
        </label>
        <label className="wb-field">
          Search
          <input
            type="search"
            value={at.find}
            onChange={(e) => filter({ find: e.target.value })}
            placeholder="Search every unit"
          />
        </label>
      </div>
      <p className="wb-muted" role="status">
        {list.length === 0
          ? 'No questions match. Change the topic, type or search.'
          : `${list.length} ${list.length === 1 ? 'question' : 'questions'}. Choose one to see its answer.`}
      </p>
      <ul className="wb-bank-list">
        {list.slice(0, show).map((q) => (
          <li key={q.id} className={open === q.id ? 'open' : ''}>
            <button
              type="button"
              className="wb-bank-item"
              aria-expanded={open === q.id}
              onClick={() => setOpen(open === q.id ? '' : q.id)}
            >
              <span>{q.prompt}</span>
              <small>
                {[
                  q.label,
                  q.spec,
                  `${q.marks} ${q.marks === 1 ? 'mark' : 'marks'}`,
                  q.scenario && 'With a scenario',
                  used.some((t) => t.includes(q.prompt)) &&
                    'Already in this session',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            </button>
            {open === q.id && (
              <Preview
                key={q.id}
                client={client}
                id={q.id}
                save={save}
                change={change}
              />
            )}
          </li>
        ))}
      </ul>
      {list.length > show && (
        <button
          type="button"
          className="wb-btn small"
          onClick={() => setShow(show + PAGE)}
        >
          Show more ({list.length - show} left)
        </button>
      )}
    </div>
  );
}

function Preview({
  client,
  id,
  save,
  change,
}: {
  client: SupabaseClient | null;
  id: string;
  save: (q: NewQuestion, publish: boolean) => Promise<void>;
  change: (q: NewQuestion) => void;
}) {
  const [q, setQ] = useState<NewQuestion | string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let stop = false;
    lessons<Body>(client, 'question', { id }).then(
      (b) => !stop && setQ(fromBank(b)),
      (e) => !stop && setQ(message(e)),
    );
    return () => {
      stop = true;
    };
  }, [client, id]);
  if (!q)
    return (
      <p className="wb-muted" role="status">
        Loading…
      </p>
    );
  if (typeof q === 'string')
    return (
      <p className="wb-error" role="alert">
        {q}
      </p>
    );
  async function go(publish: boolean) {
    setBusy(true);
    await save(q as NewQuestion, publish);
    setBusy(false);
  }
  return (
    <div className="wb-bank-preview">
      <div className="wb-bank-text">
        <QuestionText text={q.text} />
      </div>
      {q.options.length > 0 && (
        <ol>
          {q.options.map((o, i) => (
            <li key={i}>
              <b>{LETTERS[i]}</b> {o.text}{' '}
              {o.correct && <span className="wb-chip correct">Correct</span>}
            </li>
          ))}
        </ol>
      )}
      {q.model_answer && (
        <p>
          <strong>Model answer:</strong> {q.model_answer}
        </p>
      )}
      {q.explanation && (
        <p>
          <strong>Explanation:</strong> {q.explanation}
        </p>
      )}
      <div className="wb-row">
        <button
          type="button"
          className="wb-btn primary"
          disabled={busy}
          onClick={() => go(true)}
        >
          Publish to pupils now
        </button>
        <button
          type="button"
          className="wb-btn"
          disabled={busy}
          onClick={() => go(false)}
        >
          Save for later
        </button>
        <button
          type="button"
          className="wb-btn"
          disabled={busy}
          onClick={() => change(q)}
        >
          Change it first
        </button>
      </div>
    </div>
  );
}
