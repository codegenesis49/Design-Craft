import { useState } from 'react';
import { Download, Eye, Upload } from 'lucide-react';
import { KIND_LABEL } from '../examprep/bank';
import { rowToItem, usable } from '../examprep/content/map';
import type { Item, ItemKind } from '../examprep/types';
import { download, reason, useAdmin, type ImportResult } from './api';
import { Area } from './controls';
import { csvTemplate, jsonTemplate, readFile, type Parsed } from './importer';
import { Preview } from './Preview';

export function ImportPage({ onDone }: { onDone: () => void }) {
  const { start, course, call, say, reload } = useAdmin();
  const [text, setText] = useState('');
  const [parsed, setParsed] = useState<Parsed>();
  const [results, setResults] = useState<ImportResult[]>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Item[]>();
  const first = start.specs.find((s) => s.course === course);
  const good = parsed?.drafts.filter((d) => d.row) ?? [];
  const check = (t: string) => {
    setText(t);
    setResults(undefined);
    setError('');
    setParsed(t.trim() ? readFile(t, start, course) : undefined);
  };
  async function choose(file?: File) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024)
      return setError('The file must be smaller than 5 MB.');
    check(await file.text());
  }
  async function add() {
    setBusy(true);
    setError('');
    try {
      const out = await call<ImportResult[]>('import', {
        questions: good.map((d) => d.row),
        scenarios: parsed!.scenarios,
      });
      setResults(out);
      say(
        `${out.filter((r) => r.result === 'added').length} questions added as drafts.`,
      );
      await reload();
    } catch (e) {
      setError('Nothing was imported. ' + reason(e));
    } finally {
      setBusy(false);
    }
  }
  const items = () =>
    good
      .map((d, i) => ({ ...d.row!, id: d.row!.id || `row-${i + 1}` }))
      .filter(usable)
      .map(rowToItem);
  return (
    <>
      <div className="ca-head">
        <h2>Import questions</h2>
      </div>
      <p>
        Choose a CSV or JSON file, or paste its contents. Imported questions
        start as drafts, and an ID that already exists is never overwritten.
      </p>
      <div className="ca-actions">
        <label className="ep-btn primary ca-upload">
          <Upload size={18} aria-hidden="true" /> Choose a file
          <input
            type="file"
            accept=".csv,.json,text/csv,application/json"
            onChange={(e) => {
              void choose(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        <button
          className="ep-btn"
          onClick={() =>
            download(
              'question-template.csv',
              csvTemplate(first?.unit ?? '', first?.code ?? ''),
              'text/csv',
            )
          }
        >
          <Download size={18} aria-hidden="true" /> CSV template
        </button>
        <button
          className="ep-btn"
          onClick={() =>
            download(
              'question-template.json',
              jsonTemplate(first?.unit ?? '', first?.code ?? ''),
              'application/json',
            )
          }
        >
          <Download size={18} aria-hidden="true" /> JSON template
        </button>
      </div>
      <div className="ca-panel ca-grid">
        <Area
          code
          label="File contents"
          rows={6}
          value={text}
          onChange={check}
        />
      </div>
      {(error || parsed?.error) && (
        <p className="ca-alert" role="alert">
          {error || parsed?.error}
        </p>
      )}
      {parsed && !parsed.error && !results && (
        <>
          <div className="ca-bar">
            <strong role="status">
              {good.length} of {parsed.drafts.length} rows are ready
              {parsed.scenarios.length
                ? `, with ${parsed.scenarios.length} scenarios`
                : ''}
            </strong>
            <span className="ca-push" />
            <button
              className="ep-btn small"
              disabled={!items().length}
              onClick={() => setPreview(items())}
            >
              <Eye size={16} aria-hidden="true" /> Preview
            </button>
            <button
              className="ep-btn small primary"
              disabled={busy || !good.length}
              onClick={() => void add()}
            >
              Add {good.length} as drafts
            </button>
          </div>
          <ul className="ca-list">
            {parsed.drafts.map((d) => (
              <li key={d.line}>
                <div className="ca-open">
                  <strong>
                    {d.row ? d.row.prompt : `Row ${d.line} was left out`}
                  </strong>
                  <small>
                    {d.error ??
                      `Row ${d.line} · ${d.row!.spec} · ${KIND_LABEL[d.row!.kind as ItemKind]} · ${d.row!.marks} marks. ${d.notes.join(' ')}`}
                  </small>
                </div>
                <span className={'ca-pill ' + (d.row ? 'published' : 'warn')}>
                  {d.row ? 'Ready' : 'Fix this row'}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {results && (
        <>
          <div className="ca-bar">
            <strong role="status">
              {results.filter((r) => r.result === 'added').length} of{' '}
              {results.length} questions added
            </strong>
            <span className="ca-push" />
            <button className="ep-btn small primary" onClick={onDone}>
              Review the drafts
            </button>
          </div>
          <ul className="ca-list">
            {results.map((r) => (
              <li key={r.row}>
                <div className="ca-open">
                  <strong>{good[r.row - 1]?.row?.prompt}</strong>
                  <small>
                    {r.id}
                    {r.message ? ' · ' + r.message : ''}
                  </small>
                </div>
                <span
                  className={
                    'ca-pill ' + (r.result === 'added' ? 'published' : 'warn')
                  }
                >
                  {r.result === 'added'
                    ? 'Added'
                    : r.result === 'skipped'
                      ? 'Skipped'
                      : 'Failed'}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {preview && (
        <Preview items={preview} onClose={() => setPreview(undefined)} />
      )}
    </>
  );
}
