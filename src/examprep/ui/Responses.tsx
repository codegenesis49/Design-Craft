// Response components, one per question type. The registry at the bottom is
// the single place that maps a type to its interaction and its marker.
import { useMemo } from 'react';
import type {
  CategoriseItem,
  ChoiceItem,
  HierarchyItem,
  Item,
  ItemKind,
  LabelItem,
  ShortItem,
  TableItem,
  WrittenItem,
} from '../types';
import {
  checkTestData,
  hierarchyScored,
  hierarchyStart,
  hierarchyTarget,
  hierarchyTokens,
  mark,
  normalise,
  type HierarchyValue,
  type ShortValue,
  type TableValue,
  type WrittenValue,
} from '../marking';
import { Bank, Placement, Slot, Zone } from './Place';
import { Figure } from './Art';
import { Practical } from './Practical';

export type ResponseProps<I extends Item = Item> = {
  item: I;
  value: unknown;
  onChange: (v: unknown) => void;
  locked: boolean; // checked (practice) or submitted (exam)
  reveal: boolean; // show right/wrong marks on the response
};

const LETTERS = 'ABCDEFGH';

function Choice({
  item,
  value,
  onChange,
  locked,
  reveal,
}: ResponseProps<ChoiceItem>) {
  const pick = typeof value === 'number' ? value : null;
  return (
    <div className="ep-choices" role="radiogroup" aria-label="Answer options">
      {item.options.map((o, i) => {
        const state = reveal
          ? i === item.answer
            ? 'good'
            : i === pick
              ? 'bad'
              : ''
          : '';
        return (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={pick === i}
            disabled={locked}
            className={'ep-choice ' + (pick === i ? 'on ' : '') + state}
            onClick={() => onChange(i)}
            onKeyDown={(e) => {
              const d =
                e.key === 'ArrowDown' || e.key === 'ArrowRight'
                  ? 1
                  : e.key === 'ArrowUp' || e.key === 'ArrowLeft'
                    ? -1
                    : 0;
              if (!d) return;
              e.preventDefault();
              const n = (i + d + item.options.length) % item.options.length;
              onChange(n);
              (
                e.currentTarget.parentElement?.children[n] as HTMLElement
              )?.focus();
            }}
            tabIndex={pick === null ? (i === 0 ? 0 : -1) : pick === i ? 0 : -1}
          >
            <span className="ep-letter" aria-hidden="true">
              {LETTERS[i]}
            </span>
            <span className="ep-choice-text">{o}</span>
            {state === 'good' && (
              <span className="ep-mark-icon">
                ✓<span className="ep-sr"> correct answer</span>
              </span>
            )}
            {state === 'bad' && (
              <span className="ep-mark-icon">
                ✗<span className="ep-sr"> your answer, incorrect</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function Short({ item, value, onChange, locked }: ResponseProps<ShortItem>) {
  const v = (value as ShortValue) ?? { answers: [] };
  return (
    <div className="ep-shorts">
      {Array.from({ length: item.answers }, (_, i) => (
        <label key={i} className="ep-short">
          <span>{item.answers > 1 ? i + 1 : 'Answer'}</span>
          <input
            className="ep-input"
            value={v.answers?.[i] ?? ''}
            disabled={locked}
            maxLength={120}
            autoComplete="off"
            spellCheck
            onChange={(e) => {
              const answers = [...(v.answers ?? [])];
              answers[i] = e.target.value;
              onChange({ ...v, answers, confirmed: [] });
            }}
          />
        </label>
      ))}
    </div>
  );
}

function Table({
  item,
  value,
  onChange,
  locked,
  reveal,
}: ResponseProps<TableItem>) {
  const v = (value as TableValue) ?? { cells: {} };
  const cells = v.cells ?? {};
  const set = (k: string, t: string | undefined) => {
    const next = { ...cells };
    if (t === undefined) delete next[k];
    else next[k] = t;
    // Without reuse, a token moves rather than copies.
    if (t && !item.reuse)
      for (const key of Object.keys(next))
        if (key !== k && next[key] === t && isBank(key)) delete next[key];
    onChange({ ...v, cells: next });
  };
  const isBank = (k: string) => {
    const [r, c] = k.split('-').map(Number);
    return 'bank' in (item.rows[r]?.[c] ?? {});
  };
  const placed = Object.entries(cells)
    .filter(([k]) => isBank(k))
    .map(([, t]) => t);
  const bank = item.bank ?? [];
  return (
    <Placement disabled={locked}>
      {bank.length > 0 && (
        <Bank
          tokens={item.reuse ? bank : bank.filter((t) => !placed.includes(t))}
          used={[]}
        />
      )}
      <div className="ep-table-wrap">
        <table className="ep-table">
          <thead>
            <tr>
              {item.columns.map((c) => (
                <th key={c} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {item.rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => {
                  const k = `${r}-${c}`;
                  const label = `${item.columns[c]}, row ${r + 1}`;
                  if ('given' in cell)
                    return c === 0 ? (
                      <th key={k} scope="row">
                        {cell.given}
                      </th>
                    ) : (
                      <td key={k}>{cell.given}</td>
                    );
                  if ('none' in cell)
                    return (
                      <td key={k} className="ep-none" aria-label="Not required">
                        —
                      </td>
                    );
                  if ('bank' in cell) {
                    const st = reveal
                      ? cell.bank.some(
                          (b) => normalise(b) === normalise(cells[k] ?? ''),
                        )
                      : null;
                    return (
                      <td key={k}>
                        <Slot
                          label={label}
                          value={cells[k]}
                          status={st}
                          onPlace={(t) => set(k, t)}
                          onClear={() => set(k, undefined)}
                          wide
                        />
                      </td>
                    );
                  }
                  if ('check' in cell) {
                    const st = reveal
                      ? checkTestData(cell, cells[k] ?? '')
                      : null;
                    return (
                      <td key={k}>
                        <input
                          className={
                            'ep-input' +
                            (st === true ? ' good' : st === false ? ' bad' : '')
                          }
                          aria-label={label}
                          disabled={locked}
                          value={cells[k] ?? ''}
                          maxLength={20}
                          onChange={(e) => set(k, e.target.value)}
                        />
                      </td>
                    );
                  }
                  return (
                    <td key={k}>
                      <textarea
                        className="ep-input ep-cell-text"
                        aria-label={label}
                        rows={2}
                        disabled={locked}
                        value={cells[k] ?? ''}
                        maxLength={400}
                        onChange={(e) => set(k, e.target.value)}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Placement>
  );
}

function Label({
  item,
  value,
  onChange,
  locked,
  reveal,
}: ResponseProps<LabelItem>) {
  const v = (value as Record<string, string>) ?? {};
  const placed = Object.values(v);
  const set = (id: string, t?: string) => {
    const next = { ...v };
    for (const k of Object.keys(next)) if (next[k] === t) delete next[k];
    if (t === undefined) delete next[id];
    else next[id] = t;
    onChange(next);
  };
  return (
    <Placement disabled={locked}>
      <div className="ep-label-layout">
        <div className="ep-figure-box">
          <Figure name={item.figure} />
        </div>
        <div className="ep-label-side">
          <Bank tokens={item.bank.filter((t) => !placed.includes(t))} />
          <ol className="ep-label-slots">
            {item.labels.map((l) => (
              <li key={l.id}>
                <span className="ep-label-badge" aria-hidden="true">
                  {l.id}
                </span>
                <Slot
                  label={`Label ${l.id}`}
                  value={v[l.id]}
                  status={
                    reveal
                      ? l.answer.some(
                          (a) => normalise(a) === normalise(v[l.id] ?? ''),
                        )
                      : null
                  }
                  onPlace={(t) => set(l.id, t)}
                  onClear={() => set(l.id)}
                  wide
                />
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Placement>
  );
}

function Categorise({
  item,
  value,
  onChange,
  locked,
  reveal,
}: ResponseProps<CategoriseItem>) {
  const v = (value as Record<string, number>) ?? {};
  // Shuffle once per item so the bank order never gives the answer away.
  const order = useMemo(
    () =>
      item.cards
        .map((_, i) => i)
        .sort(
          (a, b) =>
            ((a * 7919 + item.id.length * 31) % 13) -
            ((b * 7919 + item.id.length * 31) % 13),
        ),
    [item],
  );
  const index = (t: string) => item.cards.findIndex((c) => c.text === t);
  const place = (t: string, cat?: number) => {
    const next = { ...v };
    const i = index(t);
    if (cat === undefined) delete next[i];
    else next[i] = cat;
    onChange(next);
  };
  return (
    <Placement disabled={locked}>
      <Bank
        tokens={order
          .filter((i) => v[i] === undefined)
          .map((i) => item.cards[i].text)}
        label="Cards to sort"
        onReturn={(t) => place(t)}
      />
      <div
        className="ep-zones"
        style={{ '--cols': item.categories.length } as React.CSSProperties}
      >
        {item.categories.map((cat, ci) => (
          <Zone
            key={cat}
            title={cat}
            tokens={order
              .filter((i) => v[i] === ci)
              .map((i) => item.cards[i].text)}
            onPlace={(t) => place(t, ci)}
            onRemove={(t) => place(t)}
            status={
              reveal ? (t) => item.cards[index(t)].category === ci : undefined
            }
          />
        ))}
      </div>
    </Placement>
  );
}

function Hierarchy({
  item,
  value,
  onChange,
  locked,
  reveal,
}: ResponseProps<HierarchyItem>) {
  const start = useMemo(() => hierarchyStart(item), [item]);
  const v: HierarchyValue = { ...start, ...((value as HierarchyValue) ?? {}) };
  const editable = new Set(hierarchyScored(item));
  const tokens = hierarchyTokens(item);
  const order = useMemo(
    () =>
      [...tokens].sort(
        (a, b) =>
          ((a.length * 17) % 7) - ((b.length * 17) % 7) || a.localeCompare(b),
      ),
    [item],
  );
  const place = (t: string, where?: string) => {
    if (!editable.has(t)) return;
    const next = { ...v };
    if (where === undefined) delete next[t];
    else next[t] = where;
    if (where === 'root')
      for (const k of Object.keys(next))
        if (k !== t && next[k] === 'root' && editable.has(k)) delete next[k];
    // Moving a main node away releases its details back to the bank.
    if (next[t] !== 'main')
      for (const k of Object.keys(next))
        if (next[k] === 'under:' + t && editable.has(k)) delete next[k];
    const changed: HierarchyValue = {};
    for (const [k, val] of Object.entries(next))
      if (start[k] !== val || editable.has(k)) changed[k] = val;
    onChange(changed);
  };
  const status = (t: string) =>
    reveal && editable.has(t) ? v[t] === hierarchyTarget(item, t) : null;
  const inBank = order.filter((t) => editable.has(t) && !v[t]);
  const root = tokens.find((t) => v[t] === 'root');
  const mains = tokens.filter((t) => v[t] === 'main');
  const locked1 = tokens.filter((t) => !editable.has(t));
  return (
    <Placement disabled={locked}>
      <Bank tokens={inBank} label="Words to place" onReturn={(t) => place(t)} />
      <div className="ep-tree">
        <Zone
          className="ep-tree-root"
          title="Central idea"
          tokens={root ? [root] : []}
          locked={locked1}
          onPlace={(t) => place(t, 'root')}
          onRemove={(t) => place(t)}
          status={status}
        />
        <svg
          className="ep-tree-lines"
          viewBox="0 0 300 24"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M150 0V12M50 12H250M50 12V24M150 12V24M250 12V24" />
        </svg>
        {item.mode === 'build' && (
          <Zone
            className="ep-tree-mains"
            title="Main nodes"
            tokens={mains}
            onPlace={(t) => place(t, 'main')}
            onRemove={(t) => place(t)}
            status={status}
          />
        )}
        <div className="ep-tree-branches">
          {mains.map((m) => (
            <Zone
              key={m}
              className="ep-tree-branch"
              title={
                <>
                  Under <strong>{m}</strong>
                </>
              }
              tokens={tokens.filter((t) => v[t] === 'under:' + m)}
              locked={locked1}
              onPlace={(t) => place(t, 'under:' + m)}
              onRemove={(t) => place(t)}
              status={status}
            />
          ))}
          {item.mode === 'build' && mains.length < 3 && (
            <p className="ep-muted ep-tree-wait">
              Place main nodes to open their branches.
            </p>
          )}
        </div>
      </div>
    </Placement>
  );
}

function Written({
  item,
  value,
  onChange,
  locked,
}: ResponseProps<WrittenItem>) {
  const v = (value as WrittenValue) ?? { text: '' };
  const words = v.text?.trim() ? v.text.trim().split(/\s+/).length : 0;
  return (
    <div className="ep-written">
      <textarea
        className="ep-input ep-answer"
        aria-label="Your answer"
        rows={Math.max(4, item.lines)}
        disabled={locked}
        value={v.text ?? ''}
        maxLength={6000}
        spellCheck
        onChange={(e) =>
          onChange({ ...v, text: e.target.value, assessed: false })
        }
      />
      <div className="ep-written-meta" aria-live="off">
        <span>
          {words} {words === 1 ? 'word' : 'words'}
        </span>
        {item.marks >= 6 && (
          <span>Plan: both sides · use the scenario · conclude</span>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------- registry

type Registry = {
  [K in ItemKind]: (
    p: ResponseProps<Extract<Item, { kind: K }>>,
  ) => JSX.Element;
};
export const responseRegistry: Registry = {
  choice: Choice,
  short: Short,
  table: Table,
  label: Label,
  categorise: Categorise,
  hierarchy: Hierarchy,
  written: Written,
  practical: Practical,
};

export function ResponseFor(props: ResponseProps) {
  const C = responseRegistry[props.item.kind] as (
    p: ResponseProps,
  ) => JSX.Element;
  return <C {...props} />;
}

export { mark };
