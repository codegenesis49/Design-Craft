import { useEffect, useState } from 'react';
import type { Result } from './model';
import type { DatabaseId } from './databases';
import { StudioEngine } from './engine';

type Stage = { label: string; clause: string; query: string };
export function queryStages(query: string): Stage[] | null {
  // Support only a conservative grammar with one table, simple projection and comparisons.
  const parsed =
    /^\s*SELECT\s+(\*|[\w]+(?:\s*,\s*[\w]+)*)\s+FROM\s+([a-z_]\w*)(?:\s+WHERE\s+([a-z_]\w*\s*(?:<=|>=|<>|!=|=|<|>)\s*(?:'(?:[^']|'')*'|-?\d+(?:\.\d+)?)))?(?:\s+ORDER\s+BY\s+([a-z_]\w*(?:\s+(?:ASC|DESC))?))?\s*;?\s*$/i.exec(
      query,
    );
  if (!parsed) return null;
  const [, fields, table, filter, order] = parsed;
  const from = 'FROM ' + table;
  const where = filter ? ' WHERE ' + filter : '';
  return [
    {
      label: 'Identify the source table',
      clause: from,
      query: 'SELECT * ' + from,
    },
    ...(filter
      ? [
          {
            label: 'Filter the records',
            clause: where.trim(),
            query: 'SELECT * ' + from + where,
          },
        ]
      : []),
    {
      label: 'Choose the output fields',
      clause: 'SELECT ' + fields,
      query: 'SELECT ' + fields + ' ' + from + where,
    },
    ...(order
      ? [
          {
            label: 'Sort the resulting records',
            clause: 'ORDER BY ' + order,
            query,
          },
        ]
      : []),
  ];
}

export function ResultTable({ result }: { result: Result }) {
  if (!result.values.length) return <p>No records matched this query.</p>;
  return (
    <div className="sql-scroll" tabIndex={0} aria-label="Query results table">
      <table>
        <thead>
          <tr>
            {result.columns.map((column, i) => (
              <th scope="col" key={i}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {result.values.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>
                  {cell === null ? (
                    <em>NULL</em>
                  ) : cell instanceof Uint8Array ? (
                    '[BLOB]'
                  ) : (
                    cell
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function QueryVisualiser({
  query,
  database,
}: {
  query: string;
  database: DatabaseId;
}) {
  const [stages] = useState(() => queryStages(query));
  const [results, setResults] = useState<Result[]>();
  const [error, setError] = useState('');
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!stages) return;
    let live = true;
    const session = new StudioEngine();
    void (async () => {
      const output = [];
      await session.run('open', { practice: database });
      for (const stage of stages) {
        if (!live) return;
        const reply = await session.run('retrieve', { sql: stage.query });
        output.push(reply.results[0]);
      }
      if (live) setResults(output);
    })()
      .catch((error: unknown) => {
        if (live)
          setError(error instanceof Error ? error.message : String(error));
      })
      .finally(() => session.dispose());
    return () => {
      live = false;
      session.dispose();
    };
  }, [stages, database]);
  useEffect(() => {
    if (!playing || !results || index >= results.length - 1) return;
    const timer = window.setTimeout(() => {
      setIndex(index + 1);
      if (index + 1 === results.length - 1) setPlaying(false);
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [playing, index, results]);
  if (!stages)
    return (
      <p role="status">
        This query cannot be visualised reliably. Try a simple SELECT from one
        table with an optional comparison and ORDER BY.
      </p>
    );
  if (error) return <p role="alert">{error}</p>;
  if (!results) return <p role="status">Preparing query stages…</p>;
  return (
    <section className="sql-visualiser" aria-label="Logical query processing">
      <h3>
        {index + 1}. {stages[index].label}
      </h3>
      <p>
        <mark>{stages[index].clause}</mark>
      </p>
      <div className="sql-tools">
        <button disabled={!index} onClick={() => setIndex(index - 1)}>
          Previous
        </button>
        <button
          disabled={index >= stages.length - 1}
          onClick={() => setIndex(index + 1)}
        >
          Next
        </button>
        <button
          disabled={playing}
          onClick={() => {
            if (index >= stages.length - 1) setIndex(0);
            setPlaying(true);
          }}
        >
          Play
        </button>
        <button disabled={!playing} onClick={() => setPlaying(false)}>
          Pause
        </button>
        <button
          onClick={() => {
            setPlaying(false);
            setIndex(0);
          }}
        >
          Restart
        </button>
      </div>
      <ResultTable result={results[index]} />
    </section>
  );
}
