// The fields that belong to one question type.
import { useContext, useMemo } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type {
  CategoriseItem,
  Cell,
  ChoiceItem,
  HierarchyItem,
  Item,
  LabelItem,
  Level,
  MarkPoint,
  MatchItem,
  MultiItem,
  PracticalItem,
  ShortItem,
  TableItem,
  WrittenItem,
} from '../examprep/types';
import { useLibrary } from '../examprep/content/learning';
import { AdminContext } from './api';
import {
  Area,
  Check,
  Lines,
  Num,
  Select,
  Text,
  plain,
  variations,
} from './controls';

type Props<I> = { item: I; set: (patch: Partial<I>) => void };
const swap = <T,>(list: T[], i: number, v: T) =>
  list.map((x, n) => (n === i ? v : x));
const without = <T,>(list: T[], i: number) => list.filter((_, n) => n !== i);

function Remove({
  what,
  onClick,
  disabled,
}: {
  what: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="ca-icon"
      aria-label={'Remove ' + what}
      title={'Remove ' + what}
      disabled={disabled}
      onClick={onClick}
    >
      <Trash2 size={16} aria-hidden="true" />
    </button>
  );
}
function Add({ children, onClick }: { children: string; onClick: () => void }) {
  return (
    <button type="button" className="ep-btn small" onClick={onClick}>
      <Plus size={16} aria-hidden="true" /> {children}
    </button>
  );
}
const WHY = 'Shown after the student answers.';

function Options({ item, set }: Props<ChoiceItem> | Props<MultiItem>) {
  const change = set as (p: object) => void;
  const multi = item.kind === 'multi';
  const right = multi ? item.answers : [item.answer];
  const mark = (i: number, on: boolean) =>
    change(
      multi
        ? {
            answers: on
              ? [...right, i].sort((a, b) => a - b)
              : right.filter((x) => x !== i),
          }
        : { answer: i },
    );
  function remove(i: number) {
    const shift = (n: number) => (n > i ? n - 1 : n);
    const traps = item.traps
      ? Object.fromEntries(
          Object.entries(item.traps)
            .filter(([k]) => Number(k) !== i)
            .map(([k, v]) => [shift(Number(k)), v]),
        )
      : undefined;
    change({
      options: without(item.options, i),
      ...(traps ? { traps } : {}),
      ...(item.whys ? { whys: without(item.options.map((_, n) => item.whys![n] ?? ''), i) } : {}),
      ...(multi
        ? { answers: right.filter((x) => x !== i).map(shift) }
        : { answer: right[0] === i ? -1 : shift(right[0]) }),
    });
  }
  return (
    <fieldset className="ca-rows wide">
      <legend>
        Answer options.{' '}
        {multi ? 'Tick every correct one.' : 'Select the correct one.'}
      </legend>
      {item.options.map((o, i) => (
        <div className="ca-row" key={i}>
          <input
            type={multi ? 'checkbox' : 'radio'}
            name="ca-correct"
            aria-label={`Option ${i + 1} is correct`}
            checked={right.includes(i)}
            onChange={(e) => mark(i, e.target.checked)}
          />
          <input
            aria-label={`Option ${i + 1}`}
            value={o}
            onChange={(e) =>
              change({ options: swap(item.options, i, e.target.value) })
            }
          />
          <Remove
            what={`option ${i + 1}`}
            disabled={item.options.length <= 2}
            onClick={() => remove(i)}
          />
        </div>
      ))}
      {item.options.length < 8 && (
        <Add onClick={() => change({ options: [...item.options, ''] })}>
          Add option
        </Add>
      )}
      <Area
        label="Explanation"
        hint={WHY}
        value={item.why}
        onChange={(why) => change({ why })}
      />
      <details open={!!item.whys?.some(Boolean)}>
        <summary>Feedback for each wrong answer (optional)</summary>
        {item.options.map((o, i) => !right.includes(i) && (
          <div className="ca-row" key={i}>
            <input
              aria-label={`Feedback for option ${i + 1}`}
              placeholder={`If they choose “${o}”`}
              value={item.whys?.[i] ?? ''}
              onChange={(e) => {
                const whys = item.options.map((_, n) => (n === i ? e.target.value : (item.whys?.[n] ?? '')));
                change({ whys: whys.some(Boolean) ? whys : undefined });
              }}
            />
          </div>
        ))}
      </details>
    </fieldset>
  );
}

function Match({ item, set }: Props<MatchItem>) {
  return (
    <>
      <Lines
        label="Right-hand answers"
        hint="One per line. You can add extra answers that do not match anything."
        {...plain}
        value={item.right}
        onChange={(right) => set({ right })}
      />
      <fieldset className="ca-rows wide">
        <legend>Left-hand items and their matches</legend>
        {item.left.map((l, i) => (
          <div className="ca-row" key={i}>
            <input
              aria-label={`Left item ${i + 1}`}
              value={l}
              onChange={(e) =>
                set({ left: swap(item.left, i, e.target.value) })
              }
            />
            <select
              aria-label={`Match for item ${i + 1}`}
              value={item.pairs[i] ?? -1}
              onChange={(e) =>
                set({ pairs: swap(item.pairs, i, Number(e.target.value)) })
              }
            >
              <option value={-1}>Choose the match</option>
              {item.right.map((r, n) => (
                <option key={n} value={n}>
                  {r}
                </option>
              ))}
            </select>
            <input
              aria-label={`Item ${i + 1} explanation`}
              placeholder="Why they match (feedback)"
              value={item.whys?.[i] ?? ''}
              onChange={(e) => {
                const whys = item.left.map((_, n) =>
                  n === i ? e.target.value : (item.whys?.[n] ?? ''),
                );
                set({ whys: whys.some(Boolean) ? whys : undefined });
              }}
            />
            <Remove
              what={`item ${i + 1}`}
              disabled={item.left.length <= 2}
              onClick={() =>
                set({
                  left: without(item.left, i),
                  pairs: without(item.pairs, i),
                  ...(item.whys ? { whys: without(item.whys, i) } : {}),
                })
              }
            />
          </div>
        ))}
        <Add
          onClick={() =>
            set({ left: [...item.left, ''], pairs: [...item.pairs, -1] })
          }
        >
          Add item
        </Add>
      </fieldset>
      <Check
        label="Several items can share the same match"
        checked={!!item.many}
        onChange={(many) => set({ many: many || undefined })}
      />
      <Area
        label="Explanation"
        hint={WHY}
        value={item.why}
        onChange={(why) => set({ why })}
      />
    </>
  );
}

function Short({ item, set }: Props<ShortItem>) {
  return (
    <>
      <Lines
        label="Accepted answers"
        hint="One answer per line. Put variations of the same answer on the same line, separated by |. Example: denial of service | DoS | DDoS"
        rows={6}
        {...variations}
        value={item.accept}
        onChange={(accept) => set({ accept })}
      />
      <Num
        label="Answers the student gives"
        min={1}
        max={12}
        value={item.answers}
        onChange={(answers) => set({ answers })}
      />
      <Check
        label="Mark fully automatically: every correct answer is listed above, so anything else is wrong"
        checked={!!item.auto}
        onChange={(auto) => set({ auto: auto || undefined })}
      />
      <Check
        label="Exact answers only (no extra words)"
        checked={!!item.strict}
        onChange={(strict) => set({ strict: strict || undefined })}
      />
      <Lines
        label="Answers to refuse"
        hint="One per line. Optional."
        {...plain}
        value={item.reject ?? []}
        onChange={(r) => set({ reject: r.length ? r : undefined })}
      />
      <Lines
        label="Word bank for guided support"
        hint="One per line. Optional."
        {...plain}
        value={item.bank ?? []}
        onChange={(b) => set({ bank: b.length ? b : undefined })}
      />
      <Area
        label="Explanation"
        hint={WHY}
        value={item.why}
        onChange={(why) => set({ why })}
      />
    </>
  );
}

type CellType = 'given' | 'bank' | 'text' | 'check' | 'none';
const typeOf = (c: Cell): CellType =>
  'given' in c
    ? 'given'
    : 'bank' in c
      ? 'bank'
      : 'text' in c
        ? 'text'
        : 'check' in c
          ? 'check'
          : 'none';
const CELLS: [CellType, string][] = [
  ['given', 'Printed text'],
  ['bank', 'Answer (automatic)'],
  ['text', 'Answer (self-marked)'],
  ['check', 'Test data'],
  ['none', 'Empty'],
];
function cellOf(t: CellType, old: Cell): Cell {
  const text =
    'given' in old
      ? old.given
      : 'bank' in old
        ? old.bank.join(' | ')
        : 'text' in old
          ? old.text
          : '';
  switch (t) {
    case 'given':
      return { given: text };
    case 'bank':
      return { bank: variations.read(text), why: '' };
    case 'text':
      return { text };
    case 'check':
      return { check: 'valid', min: 1, max: 10 };
    case 'none':
      return { none: true };
  }
}
function TableCell({
  cell,
  name,
  set,
}: {
  cell: Cell;
  name: string;
  set: (c: Cell) => void;
}) {
  return (
    <div className="ca-cell">
      <select
        aria-label={name + ' type'}
        value={typeOf(cell)}
        onChange={(e) => set(cellOf(e.target.value as CellType, cell))}
      >
        {CELLS.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      {'given' in cell && (
        <textarea
          aria-label={name}
          rows={2}
          value={cell.given}
          onChange={(e) => set({ given: e.target.value })}
        />
      )}
      {'bank' in cell && (
        <>
          <Lines
            label="Accepted"
            {...plain}
            rows={2}
            value={cell.bank}
            onChange={(bank) => set({ ...cell, bank })}
          />
          <input
            aria-label={name + ' explanation'}
            placeholder="Why (feedback)"
            value={cell.why ?? ''}
            onChange={(e) => set({ ...cell, why: e.target.value || undefined })}
          />
        </>
      )}
      {'text' in cell && (
        <textarea
          aria-label={name + ' model answer'}
          placeholder="Model answer"
          rows={2}
          value={cell.text}
          onChange={(e) => set({ ...cell, text: e.target.value })}
        />
      )}
      {'check' in cell && (
        <div className="ca-row">
          <select
            aria-label={name + ' test type'}
            value={cell.check}
            onChange={(e) => set({ ...cell, check: e.target.value as 'valid' })}
          >
            <option value="valid">Valid</option>
            <option value="invalid">Invalid</option>
            <option value="boundary">Boundary</option>
          </select>
          <input
            type="number"
            aria-label={name + ' lowest allowed'}
            value={cell.min}
            onChange={(e) => set({ ...cell, min: Number(e.target.value) })}
          />
          <input
            type="number"
            aria-label={name + ' highest allowed'}
            value={cell.max}
            onChange={(e) => set({ ...cell, max: Number(e.target.value) })}
          />
        </div>
      )}
    </div>
  );
}

function Table({ item, set }: Props<TableItem>) {
  const row = (r: number, c: number, cell: Cell) =>
    set({ rows: swap(item.rows, r, swap(item.rows[r], c, cell)) });
  function dropColumn(c: number) {
    const choices = item.choices
      ? Object.fromEntries(
          Object.entries(item.choices)
            .filter(([k]) => Number(k) !== c)
            .map(([k, v]) => [Number(k) > c ? Number(k) - 1 : k, v]),
        )
      : undefined;
    set({
      columns: without(item.columns, c),
      rows: item.rows.map((r) => without(r, c)),
      choices: choices && Object.keys(choices).length ? choices : undefined,
    });
  }
  const choose = (c: number, list?: string[]) => {
    const next: Record<number, string[]> = { ...item.choices };
    if (list) next[c] = list;
    else delete next[c];
    set({ choices: Object.keys(next).length ? next : undefined });
  };
  return (
    <>
      <div className="ca-table wide" role="group" aria-label="Table">
        <table>
          <thead>
            <tr>
              {item.columns.map((c, i) => (
                <th key={i} scope="col">
                  <input
                    aria-label={`Heading ${i + 1}`}
                    value={c}
                    onChange={(e) =>
                      set({ columns: swap(item.columns, i, e.target.value) })
                    }
                  />
                  <Check
                    label="Drop-down list"
                    checked={!!item.choices?.[i]}
                    onChange={(on) => choose(i, on ? [] : undefined)}
                  />
                  <Remove
                    what={`column ${i + 1}`}
                    disabled={item.columns.length < 2}
                    onClick={() => dropColumn(i)}
                  />
                </th>
              ))}
              <td />
            </tr>
          </thead>
          <tbody>
            {item.rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j}>
                    <TableCell
                      cell={c}
                      name={`Row ${i + 1}, column ${j + 1}`}
                      set={(v) => row(i, j, v)}
                    />
                  </td>
                ))}
                <td>
                  <Remove
                    what={`row ${i + 1}`}
                    disabled={item.rows.length < 2}
                    onClick={() => set({ rows: without(item.rows, i) })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ca-actions wide">
        <Add
          onClick={() =>
            set({
              rows: [
                ...item.rows,
                item.rows[0].map((c) => cellOf(typeOf(c), { none: true })),
              ],
            })
          }
        >
          Add row
        </Add>
        {item.columns.length < 6 && (
          <Add
            onClick={() =>
              set({
                columns: [...item.columns, ''],
                rows: item.rows.map((r) => [...r, { bank: [], why: '' }]),
              })
            }
          >
            Add column
          </Add>
        )}
      </div>
      {Object.keys(item.choices ?? {}).map((k) => (
        <Lines
          key={k}
          label={`Drop-down list for “${item.columns[Number(k)] || 'column ' + (Number(k) + 1)}”`}
          hint="One choice per line. Include wrong choices. The mark is given only if the word-bank answer before it in the row is right."
          {...plain}
          rows={5}
          value={item.choices![Number(k)]}
          onChange={(v) => choose(Number(k), v)}
        />
      ))}
      <Lines
        label="Word bank"
        hint="One per line, with some wrong answers. Leave empty for typed answers."
        {...plain}
        value={item.bank ?? []}
        onChange={(b) => set({ bank: b.length ? b : undefined })}
      />
      <Check
        label="Words can be used more than once"
        checked={!!item.reuse}
        onChange={(reuse) => set({ reuse: reuse || undefined })}
      />
    </>
  );
}

const FIGURES: LabelItem['figure'][] = [
  'riverside-wireframe',
  'riverside-poster',
  'riverside-mindmap',
  'riverside-flowchart',
  'flowchart-symbols',
  'community-centre',
  'wireframe-symbols',
  'library-poster',
  'kiosk-flowchart',
  'starlight-tools',
  'starlight-flowchart',
];
const nameOf = (f: string): [string, string] => [
  f,
  f[0].toUpperCase() + f.slice(1).replace(/-/g, ' '),
];
/** The built-in drawings and every diagram kept in the Diagrams tab. */
export function useFigureOptions() {
  const { diagrams } = useLibrary(useContext(AdminContext)?.client ?? null);
  return useMemo(
    () => [
      ...FIGURES.map(nameOf),
      ...Object.keys(diagrams)
        .filter((d) => !FIGURES.includes(d))
        .sort()
        .map(nameOf),
    ],
    [diagrams],
  );
}

function Label({ item, set }: Props<LabelItem>) {
  const figures = useFigureOptions();
  return (
    <>
      <Select
        label="Diagram"
        options={figures}
        value={item.figure}
        onChange={(f) =>
          set({
            figure: f,
            ...(item.gallery
              ? { gallery: [f, ...item.gallery.slice(1)] }
              : {}),
          })
        }
      />
      <Check
        label="One label for each whole diagram (students name each diagram)"
        checked={!!item.gallery}
        onChange={(on) =>
          set({
            gallery: on ? item.labels.map(() => item.figure) : undefined,
          })
        }
      />
      {item.gallery && (
        <fieldset className="ca-rows wide">
          <legend>One diagram for each label, in the same order</legend>
          {item.labels.map((l, i) => (
            <Select
              key={i}
              label={'Diagram ' + (l.id || i + 1)}
              options={figures}
              value={item.gallery![i] ?? ''}
              onChange={(f) => {
                const gallery = item.labels.map(
                  (_, n) => (n === i ? f : item.gallery![n]) || item.figure,
                );
                set({ gallery, figure: gallery[0] });
              }}
            />
          ))}
        </fieldset>
      )}
      <fieldset className="ca-rows wide">
        <legend>Labels on the diagram</legend>
        {item.labels.map((l, i) => {
          const put = (p: object) =>
            set({ labels: swap(item.labels, i, { ...l, ...p }) });
          return (
            <div className="ca-row" key={i}>
              <input
                className="ca-tiny"
                aria-label={`Label ${i + 1} letter`}
                value={l.id}
                onChange={(e) => put({ id: e.target.value })}
              />
              <Lines
                label="Accepted answers"
                rows={2}
                {...plain}
                value={l.answer}
                onChange={(answer) => put({ answer })}
              />
              <input
                aria-label={`Label ${i + 1} explanation`}
                placeholder="Why (feedback)"
                value={l.why}
                onChange={(e) => put({ why: e.target.value })}
              />
              <Remove
                what={`label ${i + 1}`}
                disabled={item.labels.length < 2}
                onClick={() => set({ labels: without(item.labels, i) })}
              />
            </div>
          );
        })}
        <Add
          onClick={() =>
            set({
              labels: [
                ...item.labels,
                {
                  id: String.fromCharCode(65 + item.labels.length),
                  answer: [],
                  why: '',
                },
              ],
            })
          }
        >
          Add label
        </Add>
      </fieldset>
      <Lines
        label="Word bank"
        hint="One per line. Include some wrong answers."
        {...plain}
        value={item.bank}
        onChange={(bank) => set({ bank })}
      />
    </>
  );
}

function Categorise({ item, set }: Props<CategoriseItem>) {
  return (
    <>
      <Lines
        label="Groups"
        hint="One per line."
        {...plain}
        value={item.categories}
        onChange={(categories) => set({ categories })}
      />
      <Check label="Show as a table with one tick in each row" checked={!!item.grid} onChange={(grid) => set({ grid: grid || undefined })} />
      <fieldset className="ca-rows wide">
        <legend>Cards to sort</legend>
        {item.cards.map((c, i) => {
          const put = (p: object) =>
            set({ cards: swap(item.cards, i, { ...c, ...p }) });
          return (
            <div className="ca-row" key={i}>
              <input
                aria-label={`Card ${i + 1}`}
                value={c.text}
                onChange={(e) => put({ text: e.target.value })}
              />
              <select
                aria-label={`Group for card ${i + 1}`}
                value={c.category}
                onChange={(e) => put({ category: Number(e.target.value) })}
              >
                <option value={-1}>Belongs in no group</option>
                {item.categories.map((g, n) => (
                  <option key={n} value={n}>
                    {g}
                  </option>
                ))}
              </select>
              <input
                aria-label={`Card ${i + 1} explanation`}
                placeholder="Why (feedback)"
                value={c.why}
                onChange={(e) => put({ why: e.target.value })}
              />
              <Remove
                what={`card ${i + 1}`}
                disabled={item.cards.length <= 2}
                onClick={() => set({ cards: without(item.cards, i) })}
              />
            </div>
          );
        })}
        <Add
          onClick={() =>
            set({ cards: [...item.cards, { text: '', category: 0, why: '' }] })
          }
        >
          Add card
        </Add>
      </fieldset>
      <Select
        label="How marks are given"
        value={item.policy ?? 'scaled'}
        options={[
          ['scaled', 'In proportion to correct cards'],
          ['per-card', 'One mark per card; wrong extras cancel a mark'],
          ['per-category', 'One mark per fully correct group'],
        ]}
        onChange={(p) => set({ policy: p as CategoriseItem['policy'] })}
      />
    </>
  );
}

function Hierarchy({ item, set }: Props<HierarchyItem>) {
  return (
    <>
      <Text
        label="Central idea"
        value={item.root}
        onChange={(root) => set({ root })}
      />
      <Select
        label="Task"
        value={item.mode}
        options={[
          ['build', 'Build the whole map'],
          ['attach', 'Attach sub-nodes'],
          ['repair', 'Repair wrong links'],
        ]}
        onChange={(m) => set({ mode: m as HierarchyItem['mode'] })}
      />
      <fieldset className="ca-rows wide">
        <legend>Main nodes</legend>
        {item.mains.map((m, i) => {
          const put = (p: object) =>
            set({ mains: swap(item.mains, i, { ...m, ...p }) });
          return (
            <div className="ca-row" key={i}>
              <input
                aria-label={`Main node ${i + 1}`}
                value={m.label}
                onChange={(e) => put({ label: e.target.value })}
              />
              <Lines
                label="Sub-nodes"
                rows={3}
                {...plain}
                value={m.subs}
                onChange={(subs) => put({ subs })}
              />
              <input
                aria-label={`Main node ${i + 1} question`}
                placeholder="Coaching question"
                value={m.ask}
                onChange={(e) => put({ ask: e.target.value })}
              />
              <Remove
                what={`main node ${i + 1}`}
                disabled={item.mains.length < 2}
                onClick={() => set({ mains: without(item.mains, i) })}
              />
            </div>
          );
        })}
        <Add
          onClick={() =>
            set({ mains: [...item.mains, { label: '', subs: [], ask: '' }] })
          }
        >
          Add main node
        </Add>
      </fieldset>
    </>
  );
}

const TAGS: [string, string][] = [
  ['point', 'Point'],
  ['development', 'Development'],
  ['judgement', 'Judgement'],
];
function Points({
  title,
  value,
  onChange,
}: {
  title: string;
  value: MarkPoint[];
  onChange: (v: MarkPoint[]) => void;
}) {
  // IDs link a student's ticks to a point, so a new point never reuses one.
  const fresh = () => {
    let n = value.length + 1;
    while (value.some((p) => p.id === 'p' + n)) n++;
    return 'p' + n;
  };
  const move = (i: number, by: number) => {
    const next = [...value];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };
  return (
    <fieldset className="ca-rows wide">
      <legend>{title}</legend>
      {value.map((p, i) => (
        <div className="ca-row" key={p.id}>
          <textarea
            aria-label={`Marking point ${i + 1}`}
            rows={2}
            value={p.text}
            onChange={(e) =>
              onChange(swap(value, i, { ...p, text: e.target.value }))
            }
          />
          <select
            aria-label={`Marking point ${i + 1} type`}
            value={p.tag ?? ''}
            onChange={(e) => {
              const { tag: _tag, ...rest } = p;
              onChange(
                swap(
                  value,
                  i,
                  e.target.value
                    ? { ...rest, tag: e.target.value as MarkPoint['tag'] }
                    : rest,
                ),
              );
            }}
          >
            <option value="">No label</option>
            {TAGS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="ca-icon"
            aria-label={`Move point ${i + 1} up`}
            disabled={!i}
            onClick={() => move(i, -1)}
          >
            <ArrowUp size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="ca-icon"
            aria-label={`Move point ${i + 1} down`}
            disabled={i === value.length - 1}
            onClick={() => move(i, 1)}
          >
            <ArrowDown size={16} aria-hidden="true" />
          </button>
          <Remove
            what={`marking point ${i + 1}`}
            onClick={() => onChange(without(value, i))}
          />
        </div>
      ))}
      <Add onClick={() => onChange([...value, { id: fresh(), text: '' }])}>
        Add marking point
      </Add>
    </fieldset>
  );
}

function Levels({
  value,
  onChange,
}: {
  value: Level[];
  onChange: (v?: Level[]) => void;
}) {
  const save = (v: Level[]) => onChange(v.length ? v : undefined);
  return (
    <fieldset className="ca-rows wide">
      <legend>Levels of response (for extended questions)</legend>
      {value.map((l, i) => {
        const put = (p: Partial<Level>) => save(swap(value, i, { ...l, ...p }));
        return (
          <div className="ca-row" key={i}>
            <input
              aria-label={`Level ${i + 1} name`}
              value={l.label}
              onChange={(e) => put({ label: e.target.value })}
            />
            <input
              className="ca-tiny"
              type="number"
              aria-label={`Level ${i + 1} lowest mark`}
              value={l.marks[0]}
              onChange={(e) =>
                put({ marks: [Number(e.target.value), l.marks[1]] })
              }
            />
            <input
              className="ca-tiny"
              type="number"
              aria-label={`Level ${i + 1} highest mark`}
              value={l.marks[1]}
              onChange={(e) =>
                put({ marks: [l.marks[0], Number(e.target.value)] })
              }
            />
            <textarea
              aria-label={`Level ${i + 1} description`}
              rows={2}
              value={l.text}
              onChange={(e) => put({ text: e.target.value })}
            />
            <Remove
              what={`level ${i + 1}`}
              onClick={() => save(without(value, i))}
            />
          </div>
        );
      })}
      <Add
        onClick={() =>
          save([
            ...value,
            { label: 'Level ' + (value.length + 1), marks: [1, 3], text: '' },
          ])
        }
      >
        Add level
      </Add>
    </fieldset>
  );
}

function Written({ item, set }: Props<WrittenItem>) {
  const list = (k: 'parts' | 'indicative' | 'starters') => (v: string[]) =>
    set({ [k]: v.length ? v : undefined });
  return (
    <>
      <Points
        title="Marking points"
        value={item.points ?? []}
        onChange={(points) =>
          set({ points: points.length ? points : undefined })
        }
      />
      <Levels
        value={item.levels ?? []}
        onChange={(levels) => set({ levels })}
      />
      <Lines
        label="Content to look for (levels questions)"
        hint="One per line. Optional."
        {...plain}
        value={item.indicative ?? []}
        onChange={list('indicative')}
      />
      <Num
        label="Answer lines"
        min={1}
        max={40}
        value={item.lines}
        onChange={(lines) => set({ lines })}
      />
      <Lines
        label="Separate answer areas"
        hint="One label per line, e.g. Advantage. Optional."
        rows={2}
        {...plain}
        value={item.parts ?? []}
        onChange={list('parts')}
      />
      <Lines
        label="Sentence starters for guided support"
        hint="One per line. Optional."
        rows={2}
        {...plain}
        value={item.starters ?? []}
        onChange={list('starters')}
      />
    </>
  );
}

function Practical({ item, set }: Props<PracticalItem>) {
  return (
    <>
      <Select
        label="Design tool"
        value={item.tool}
        options={[
          ['wireframe', 'Wireframe'],
          ['flowchart', 'Flowchart'],
          ['mindmap', 'Mind map'],
          ['visualisation', 'Visualisation diagram'],
        ]}
        onChange={(t) => set({ tool: t as PracticalItem['tool'] })}
      />
      <Area
        label="Brief"
        value={item.brief}
        onChange={(brief) => set({ brief })}
      />
      <Lines
        label="Requirements"
        hint="One per line."
        {...plain}
        value={item.requirements}
        onChange={(requirements) => set({ requirements })}
      />
      <Points
        title="Marking points"
        value={item.criteria}
        onChange={(criteria) => set({ criteria })}
      />
      <Select
        label="Guided start"
        value={item.scaffold?.start ?? ''}
        none="Not set"
        options={[
          ['partial', 'Partly completed canvas'],
          ['empty', 'Empty canvas'],
        ]}
        onChange={(s) =>
          set({
            scaffold: s ? { ...item.scaffold, start: s as 'empty' } : undefined,
          })
        }
      />
      {item.scaffold && (
        <Lines
          label="Guided word bank"
          hint="One per line."
          {...plain}
          value={item.scaffold.words ?? []}
          onChange={(w) =>
            set({
              scaffold: { ...item.scaffold!, words: w.length ? w : undefined },
            })
          }
        />
      )}
    </>
  );
}

export function KindFields({ item, set }: Props<Item>) {
  // Each editor only ever patches fields of its own type.
  const s = set as never;
  switch (item.kind) {
    case 'choice':
      return <Options item={item} set={s} />;
    case 'multi':
      return <Options item={item} set={s} />;
    case 'match':
      return <Match item={item} set={s} />;
    case 'short':
      return <Short item={item} set={s} />;
    case 'table':
      return <Table item={item} set={s} />;
    case 'label':
      return <Label item={item} set={s} />;
    case 'categorise':
      return <Categorise item={item} set={s} />;
    case 'hierarchy':
      return <Hierarchy item={item} set={s} />;
    case 'written':
      return <Written item={item} set={s} />;
    case 'practical':
      return <Practical item={item} set={s} />;
  }
}
