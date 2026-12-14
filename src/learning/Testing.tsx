import { useState } from 'react';
import { Studio } from './Forms';
import { type Brief, type Work, type TestRow, normal } from './model';
import { questions } from './workbook';
import { testPlan } from './require';
export function Testing({
  p,
  work,
  save,
  theme,
}: {
  p: Brief;
  work: Work;
  save: (w: Partial<Work>) => void;
  theme: string;
}) {
  const [peer, set] = useState(false),
    [trial, simulate] = useState(false);
  const [test, run] = useState<{
    field: string;
    value: string;
    other?: string;
    index: number;
  }>();
  const rows = work.tests ?? testPlan(p, work);
  const [notice, show] = useState('');
  function edit(i: number, patch: Partial<TestRow>) {
    save({
      tests: rows.map((r, j) =>
        j === i ? { ...r, result: 'Not tested', actual: '', ...patch } : r,
      ),
    });
  }
  function execute(i: number) {
    const row = rows[i],
      fields = work.form?.screens[0]?.fields ?? [],
      field = fields.find((f) => normal(f.label) === normal(row.field));
    if (!field)
      return show(
        'Build ' +
          row.field +
          ' on the starting screen before running this test.',
      );
    show('');
    run({
      index: i,
      field: field.id,
      value:
        row.value === 'Leave blank'
          ? ''
          : row.value.startsWith('Different from')
            ? 'different@example.invalid'
            : row.value,
      other: 'original@example.invalid',
    });
  }
  return (
    <section>
      <div className="chips">
        <button aria-pressed={!peer} onClick={() => set(false)}>
          Technical testing
        </button>
        <button aria-pressed={peer} onClick={() => set(true)}>
          User testing and evaluation
        </button>
      </div>
      {peer ? (
        <Feedback work={work} save={save} />
      ) : (
        <>
          <h1>Technical testing</h1>
          <p>
            Test your application using normal, boundary and erroneous data.
            These tests run the starting screen’s field checks only. No records
            are inserted or screens changed. Use fictional data only.
          </p>
          <div className="actions">
            {['Completed', 'Pass', 'Fail', 'Not tested'].map((label) => (
              <strong key={label}>
                {label} ·{' '}
                {
                  rows.filter((t) =>
                    label === 'Completed'
                      ? t.result !== 'Not tested'
                      : t.result === label,
                  ).length
                }
              </strong>
            ))}
          </div>
          {work.form && (
            <>
              <button aria-pressed={trial} onClick={() => simulate(!trial)}>
                {trial ? 'Close simulator' : 'Test full application'}
              </button>
              {trial && (
                <>
                  <div className="notice">
                    Isolated preview · Check validation, record insertion and
                    screen navigation. Changes are discarded. Use fictional
                    data.
                  </div>
                  <div className="trial">
                    <Studio
                      work={{
                        ...work,
                        form: {
                          ...work.form,
                          current: work.form.screens[0].id,
                        },
                      }}
                      save={() => {}}
                      trial
                      connections=""
                      theme={theme}
                    />
                  </div>
                </>
              )}
            </>
          )}
          <div hidden>
            {work.form && (
              <Studio
                work={{
                  ...work,
                  form: { ...work.form, current: work.form.screens[0].id },
                }}
                save={() => {}}
                theme={theme}
                connections=""
                test={test}
                onTest={(i, result) => {
                  edit(i, {
                    actual: result,
                    result: matches(rows[i], result) ? 'Pass' : 'Fail',
                  });
                  run(undefined);
                }}
              />
            )}
          </div>
          {notice && <p role="alert">{notice}</p>}
          <div className="panel scroll">
            <table className="test-plan">
              <thead>
                <tr>
                  {[
                    'Test ID',
                    'Field',
                    'Validation method',
                    'Test type',
                    'Test data',
                    'Expected result',
                    'Actual result',
                    'Pass/Fail',
                    'Run',
                  ].map((s) => (
                    <th key={s}>{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td>T{i + 1}</td>
                    {(
                      ['field', 'method', 'kind', 'value', 'expected'] as const
                    ).map((k) => (
                      <td key={k}>
                        {k === 'kind' ? (
                          <select
                            aria-label={'Type ' + i}
                            value={r.kind}
                            onChange={(e) => edit(i, { kind: e.target.value })}
                          >
                            {['Normal', 'Boundary', 'Erroneous'].map((t) => (
                              <option key={t}>{t}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            aria-label={k + ' ' + (i + 1)}
                            title={r[k]}
                            value={r[k]}
                            onChange={(e) => edit(i, { [k]: e.target.value })}
                          />
                        )}
                      </td>
                    ))}
                    <td>{r.actual || '—'}</td>
                    <td className={r.result}>{r.result}</td>
                    <td>
                      <button
                        disabled={!!test || !r.expected || !r.field}
                        onClick={() => execute(i)}
                      >
                        Run test
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            onClick={() =>
              save({
                tests: [
                  ...rows,
                  {
                    method: '',
                    field: '',
                    kind: 'Boundary',
                    value: '',
                    expected: 'Accepted',
                    actual: '',
                    result: 'Not tested',
                  },
                ],
              })
            }
          >
            + Add test
          </button>
        </>
      )}
    </section>
  );
}
export function Feedback({
  work,
  save,
}: {
  work: Work;
  save: (w: Partial<Work>) => void;
}) {
  return (
    <>
      <h1>User testing</h1>
      <p>
        Ask another learner to review your application. Do not enter names or
        real personal details.
      </p>
      <div className="panel">
        {questions.map((q, i) => (
          <div key={q}>
            {i === 8 && <h2>Evaluation</h2>}
            <label>
              {q}
              <textarea
                value={work.feedback[i] ?? ''}
                onChange={(e) => {
                  const feedback = [...work.feedback];
                  feedback[i] = e.target.value;
                  save({ feedback });
                }}
              />
            </label>
          </div>
        ))}
        <button onClick={() => save({ feedback: work.feedback })}>
          Save feedback
        </button>
      </div>
    </>
  );
}

export function matches(row: TestRow, result: string) {
  if (!result || result === 'Field unavailable') return false;
  if (row.expected.trim().toLowerCase() === 'accepted')
    return result === 'Accepted';
  if (result === 'Accepted') return false;
  const signals: [RegExp, RegExp][] = [
    [/presence/i, /blank/i],
    [/range/i, /between/i],
    [/type|currency/i, /whole number|valid currency|must be a number/i],
    [/length/i, /characters/i],
    [/lookup/i, /allowed/i],
    [/mask/i, /mask|format|time/i],
    [/verification|double.entry/i, /match/i],
    [/format/i, /format/i],
  ];
  const signal = signals.find(([method]) => method.test(row.method));
  return /^error|^reject/i.test(row.expected)
    ? !!signal?.[1].test(result)
    : result === row.expected;
}
