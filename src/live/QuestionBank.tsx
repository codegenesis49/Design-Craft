import { useEffect, useMemo, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Download, FileUp, Plus } from 'lucide-react';
import { DIFFICULTIES, live, Question, Topic } from './api';
import { readImport, TEMPLATE, type ImportRow } from './csv';
import { QuestionPreview, useCatalog } from './TeacherLive';

type Draft = {
  id?: string;
  topic_id: string;
  kind: 'multiple_choice' | 'true_false';
  difficulty: string;
  text: string;
  code: string;
  options: string[];
  correct: number;
  explanation: string;
  misconceptions: string;
  marks: number;
};

const blank = (topic_id = ''): Draft => ({
  topic_id,
  kind: 'multiple_choice',
  difficulty: 'foundation',
  text: '',
  code: '',
  options: ['', '', '', ''],
  correct: 0,
  explanation: '',
  misconceptions: '',
  marks: 1,
});

function status(q: Question) {
  if (q.platform && !q.published) return 'Platform draft · needs review';
  if (q.published) return q.platform ? 'Published (platform)' : 'Published';
  return q.source === 'import' ? 'Imported draft' : 'Draft';
}

export function QuestionBank({ client }: { client: SupabaseClient | null }) {
  const { catalog, error: catalogError } = useCatalog(client);
  const [qualification, setQualification] = useState('ocr-j277');
  const [questions, setQuestions] = useState<Question[]>();
  const [filters, setFilters] = useState({
    topic: '',
    difficulty: '',
    status: 'all',
    search: '',
  });
  const [editing, setEditing] = useState<Draft | null>(null);
  const [importing, setImporting] = useState(false);
  const [opened, setOpened] = useState(0);
  function openEditor(d: Draft) {
    setOpened((n) => n + 1);
    setEditing(d);
  }
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');
  const topics = useMemo(
    () =>
      (catalog?.topics ?? []).filter(
        (t) => t.qualification_id === qualification,
      ),
    [catalog, qualification],
  );
  async function load() {
    try {
      setQuestions(
        await live<Question[]>(client, 'questions', {
          qualification_id: qualification,
          include_drafts: true,
        }),
      );
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Could not load questions.');
    }
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, qualification]);
  const topicName = (id: string) => {
    const t = topics.find((x) => x.id === id);
    return t ? `${t.code} ${t.title}` : id;
  };
  const shown = (questions ?? []).filter((q) => {
    if (q.platform && !q.published && q.adopted) return false;
    if (
      filters.topic &&
      q.topic_id !== filters.topic &&
      !topicWithin(topics, q.topic_id, filters.topic)
    )
      return false;
    if (filters.difficulty && q.difficulty !== filters.difficulty) return false;
    if (filters.status === 'mine' && !q.mine) return false;
    if (filters.status === 'published' && !q.published) return false;
    if (filters.status === 'drafts' && (q.published || q.platform))
      return false;
    if (filters.status === 'review' && !(q.platform && !q.published))
      return false;
    if (
      filters.search &&
      !q.text.toLowerCase().includes(filters.search.toLowerCase())
    )
      return false;
    return true;
  });
  async function act(fn: () => Promise<unknown>, done: string) {
    setProblem('');
    setNotice('');
    try {
      await fn();
      setNotice(done);
      await load();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Something went wrong.');
    }
  }
  const [setTitle, setSetTitle] = useState('');
  async function saveSet() {
    const title = setTitle.trim() || 'My quiz set';
    await act(
      () => live(client, 'save_quiz_set', { title, question_ids: [...picked] }),
      'Quiz set saved. Find it under My quiz sets.',
    );
    setPicked(new Set());
    setSetTitle('');
  }
  if (!catalog)
    return (
      <p role={catalogError ? 'alert' : 'status'}>
        {catalogError || 'Loading question bank…'}
      </p>
    );
  return (
    <div className="question-bank">
      <section className="panel">
        <div className="bank-filters">
          <label>
            Qualification
            <select
              value={qualification}
              onChange={(e) => setQualification(e.target.value)}
            >
              {catalog.qualifications.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Topic
            <select
              value={filters.topic}
              onChange={(e) =>
                setFilters({ ...filters, topic: e.target.value })
              }
            >
              <option value="">All topics</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} {t.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Difficulty
            <select
              value={filters.difficulty}
              onChange={(e) =>
                setFilters({ ...filters, difficulty: e.target.value })
              }
            >
              <option value="">All</option>
              {DIFFICULTIES.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label>
            Status
            <select
              value={filters.status}
              onChange={(e) =>
                setFilters({ ...filters, status: e.target.value })
              }
            >
              <option value="all">All</option>
              <option value="mine">My questions</option>
              <option value="published">Published</option>
              <option value="drafts">My drafts</option>
              <option value="review">Platform drafts to review</option>
            </select>
          </label>
          <label>
            Search
            <input
              value={filters.search}
              onChange={(e) =>
                setFilters({ ...filters, search: e.target.value })
              }
            />
          </label>
        </div>
        <div className="actions">
          <button
            type="button"
            className="primary"
            disabled={!topics.length}
            onClick={() => {
              setImporting(false);
              openEditor(
                blank(
                  filters.topic || topics.find((t) => t.parent_id)?.id || '',
                ),
              );
            }}
          >
            <Plus size={16} /> New question
          </button>
          <button
            type="button"
            disabled={!topics.length}
            onClick={() => {
              setEditing(null);
              setImporting(!importing);
            }}
          >
            <FileUp size={16} /> Import CSV
          </button>
          {picked.size > 0 && (
            <input
              aria-label="Quiz set name"
              placeholder="Quiz set name"
              value={setTitle}
              maxLength={80}
              onChange={(e) => setSetTitle(e.target.value)}
            />
          )}
          <button
            type="button"
            disabled={!picked.size}
            onClick={() => void saveSet()}
          >
            Save {picked.size || ''} as quiz set
          </button>
        </div>
        {!topics.length && (
          <p className="live-hint">
            This qualification has no verified topic list yet, so questions
            cannot be added.
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        {problem && <p role="alert">{problem}</p>}
      </section>
      {editing && (
        <Editor
          key={opened}
          client={client}
          draft={editing}
          topics={topics}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null);
            setNotice(message);
            void load();
          }}
        />
      )}
      {importing && (
        <Import
          client={client}
          topics={topics}
          qualification={qualification}
          onDone={(message) => {
            setImporting(false);
            setNotice(message);
            void load();
          }}
        />
      )}
      <section className="panel">
        <h2>
          Questions <small>({shown.length})</small>
        </h2>
        {!questions ? (
          <p role="status">Loading…</p>
        ) : !shown.length ? (
          <p>No questions match these filters.</p>
        ) : (
          <div className="scroll">
            <table className="bank-table">
              <thead>
                <tr>
                  <th aria-label="Select" />
                  <th>Question</th>
                  <th>Topic</th>
                  <th>Difficulty</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((q) => (
                  <tr key={q.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label="Select for quiz set"
                        disabled={!q.published}
                        checked={picked.has(q.id)}
                        onChange={() => {
                          const next = new Set(picked);
                          if (next.has(q.id)) next.delete(q.id);
                          else next.add(q.id);
                          setPicked(next);
                        }}
                      />
                    </td>
                    <td className="q-text">{q.text}</td>
                    <td>{topicName(q.topic_id)}</td>
                    <td>{q.difficulty}</td>
                    <td>
                      {q.kind === 'true_false'
                        ? 'True/false'
                        : 'Multiple choice'}
                    </td>
                    <td>
                      <span
                        className={'pill ' + (q.published ? 'ok' : 'draft')}
                      >
                        {status(q)}
                      </span>
                    </td>
                    <td className="row-actions">
                      {q.mine || catalog.admin ? (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditor(toDraft(q))}
                          >
                            Edit
                          </button>
                          {q.published ? (
                            <button
                              type="button"
                              onClick={() =>
                                void act(
                                  () =>
                                    live(client, 'publish_question', {
                                      id: q.id,
                                      published: false,
                                    }),
                                  'Question unpublished.',
                                )
                              }
                            >
                              Unpublish
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                void act(
                                  () =>
                                    live(client, 'publish_question', {
                                      id: q.id,
                                    }),
                                  'Question published.',
                                )
                              }
                            >
                              Publish
                            </button>
                          )}
                          {q.mine && (
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  confirm(
                                    'Delete this question? This cannot be undone.',
                                  )
                                )
                                  void act(
                                    () =>
                                      live(client, 'delete_question', {
                                        id: q.id,
                                      }),
                                    'Question deleted.',
                                  );
                              }}
                            >
                              Delete
                            </button>
                          )}
                        </>
                      ) : q.platform && !q.published ? (
                        <button
                          type="button"
                          onClick={() =>
                            openEditor({ ...toDraft(q), id: 'review:' + q.id })
                          }
                        >
                          Review and add to my bank
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            openEditor({ ...toDraft(q), id: 'view:' + q.id })
                          }
                        >
                          View
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function topicWithin(topics: Topic[], id: string, ancestor: string): boolean {
  let t = topics.find((x) => x.id === id);
  while (t?.parent_id) {
    if (t.parent_id === ancestor) return true;
    t = topics.find((x) => x.id === t!.parent_id);
  }
  return false;
}

function toDraft(q: Question): Draft {
  return {
    id: q.id,
    topic_id: q.topic_id,
    kind: q.kind,
    difficulty: q.difficulty,
    text: q.text,
    code: q.code,
    options:
      q.kind === 'true_false'
        ? ['True', 'False']
        : [...q.options, '', '', ''].slice(0, 4),
    correct: q.correct,
    explanation: q.explanation ?? '',
    misconceptions: (q.misconceptions ?? []).join('\n'),
    marks: q.marks,
  };
}

function payload(d: Draft) {
  const options =
    d.kind === 'true_false'
      ? ['True', 'False']
      : d.options.map((o) => o.trim());
  // Keep the correct index pointing at the same text after dropping blanks.
  const filled = options.filter(Boolean);
  const correct = filled.indexOf(options[d.correct]);
  return {
    ...(d.id && !d.id.includes(':') ? { id: d.id } : {}),
    topic_id: d.topic_id,
    kind: d.kind,
    difficulty: d.difficulty,
    text: d.text,
    code: d.code,
    options: filled,
    correct,
    explanation: d.explanation,
    marks: d.marks,
    misconceptions: d.misconceptions
      .split('\n')
      .map((m) => m.trim())
      .filter(Boolean),
  };
}

function Editor({
  client,
  draft,
  topics,
  onClose,
  onSaved,
}: {
  client: SupabaseClient | null;
  draft: Draft;
  topics: Topic[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [d, setD] = useState(draft);
  const [preview, setPreview] = useState(false);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const review = draft.id?.startsWith('review:');
  const readOnly = review || draft.id?.startsWith('view:');
  const change = (patch: Partial<Draft>) => setD({ ...d, ...patch });
  function check() {
    const p = payload(d);
    if (!p.topic_id) return 'Choose a topic.';
    if (p.text.trim().length < 5) return 'Write the question text.';
    if (p.options.length < 2) return 'Add at least two options.';
    if (p.correct < 0)
      return 'Choose the correct answer from the filled options.';
    return '';
  }
  async function save(publish: boolean) {
    const issue = check();
    if (issue) return setProblem(issue);
    setBusy(true);
    setProblem('');
    try {
      const saved = await live<Question>(client, 'save_question', payload(d));
      if (publish) await live(client, 'publish_question', { id: saved.id });
      onSaved(
        publish
          ? 'Question published.'
          : 'Draft saved. It will not appear in games until you publish it.',
      );
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }
  async function adopt() {
    setBusy(true);
    try {
      await live(client, 'adopt_question', {
        id: draft.id!.slice('review:'.length),
      });
      onSaved('Reviewed and added to your bank as a published question.');
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Could not add.');
    } finally {
      setBusy(false);
    }
  }
  const p = payload(d);
  return (
    <section className="panel question-editor" aria-label="Question editor">
      <h2>
        {review
          ? 'Review platform draft'
          : readOnly
            ? 'Question'
            : d.id
              ? 'Edit question'
              : 'New question'}
      </h2>
      {review && (
        <p className="live-hint">
          This original practice question was written for ITCraft Lab and has
          not been reviewed yet. It is not an OCR question. Check the question,
          the answer and the explanation before adding it to your bank.
        </p>
      )}
      <fieldset disabled={readOnly} className="editor-grid">
        <label>
          Topic
          <select
            value={d.topic_id}
            onChange={(e) => change({ topic_id: e.target.value })}
          >
            <option value="">Choose a topic</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.code} {t.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Type
          <select
            value={d.kind}
            onChange={(e) =>
              change({
                kind: e.target.value as Draft['kind'],
                correct: 0,
                options:
                  e.target.value === 'true_false'
                    ? ['True', 'False']
                    : ['', '', '', ''],
              })
            }
          >
            <option value="multiple_choice">Multiple choice</option>
            <option value="true_false">True or false</option>
          </select>
        </label>
        <label>
          Difficulty
          <select
            value={d.difficulty}
            onChange={(e) => change({ difficulty: e.target.value })}
          >
            {DIFFICULTIES.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label className="wide">
          Question
          <textarea
            maxLength={500}
            value={d.text}
            onChange={(e) => change({ text: e.target.value })}
          />
        </label>
        <label className="wide">
          Code or pseudocode (optional)
          <textarea
            className="mono"
            maxLength={1200}
            value={d.code}
            onChange={(e) => change({ code: e.target.value })}
          />
        </label>
        <div
          className="wide options-editor"
          role="radiogroup"
          aria-label="Answer options"
        >
          {(d.kind === 'true_false' ? ['True', 'False'] : d.options).map(
            (o, i) => (
              <div key={i} className="option-row">
                <input
                  type="radio"
                  name="correct"
                  aria-label={`Option ${'ABCD'[i]} is correct`}
                  checked={d.correct === i}
                  onChange={() => change({ correct: i })}
                />
                <b>{'ABCD'[i]}</b>
                <input
                  value={o}
                  readOnly={d.kind === 'true_false'}
                  maxLength={200}
                  aria-label={`Option ${'ABCD'[i]}`}
                  placeholder={i < 2 ? 'Required' : 'Optional'}
                  onChange={(e) => {
                    const options = [...d.options];
                    options[i] = e.target.value;
                    change({ options });
                  }}
                />
              </div>
            ),
          )}
          <small>Select the radio button next to the correct answer.</small>
        </div>
        <label className="wide">
          Explanation (shown after the answer is revealed)
          <textarea
            maxLength={800}
            value={d.explanation}
            onChange={(e) => change({ explanation: e.target.value })}
          />
        </label>
        <label className="wide">
          Common misconceptions (one per line, used in reports)
          <textarea
            value={d.misconceptions}
            onChange={(e) => change({ misconceptions: e.target.value })}
          />
        </label>
      </fieldset>
      {problem && <p role="alert">{problem}</p>}
      <div className="actions">
        <button type="button" onClick={onClose}>
          {readOnly ? 'Close' : 'Cancel'}
        </button>
        <button
          type="button"
          onClick={() => setPreview(!preview)}
          disabled={p.options.length < 2}
        >
          {preview ? 'Hide preview' : 'Preview'}
        </button>
        {review ? (
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => void adopt()}
          >
            I have reviewed it: add to my bank
          </button>
        ) : (
          !readOnly && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void save(false)}
              >
                Save draft
              </button>
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={() => void save(true)}
              >
                Publish
              </button>
            </>
          )
        )}
      </div>
      {preview && p.options.length >= 2 && (
        <QuestionPreview
          q={{
            text: p.text,
            code: p.code,
            options: p.options,
            correct: Math.max(0, p.correct),
            explanation: p.explanation,
          }}
        />
      )}
    </section>
  );
}

function Import({
  client,
  topics,
  qualification,
  onDone,
}: {
  client: SupabaseClient | null;
  topics: Topic[];
  qualification: string;
  onDone: (message: string) => void;
}) {
  const [text, setText] = useState('');
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [serverErrors, setServerErrors] = useState<
    { row: number; error: string }[]
  >([]);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const valid = rows.filter((r) => r.payload);
  function download() {
    const url = URL.createObjectURL(new Blob([TEMPLATE], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'itcraft-live-questions-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }
  function read(content: string) {
    setText(content);
    setServerErrors([]);
    setRows(readImport(content, topics, qualification));
  }
  async function submit() {
    if (!valid.length) return;
    if (valid.length > 200)
      return setProblem('Import up to 200 questions at a time.');
    setBusy(true);
    setProblem('');
    try {
      const r = await live<{
        imported: number;
        errors: { row: number; error: string }[];
      }>(client, 'import_questions', {
        rows: valid.map((v) => v.payload),
      });
      if (r.errors.length) {
        // Map server row numbers back to file lines.
        setServerErrors(
          r.errors.map((e) => ({
            row: valid[e.row - 1]?.line ?? e.row,
            error: e.error,
          })),
        );
        setProblem(
          `${r.imported} imported as drafts. ${r.errors.length} rows were rejected by the server.`,
        );
      } else
        onDone(
          `${r.imported} questions imported as drafts. Review and publish them before using them in a game.`,
        );
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Import failed.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel" aria-label="Import questions">
      <h2>Import questions from CSV</h2>
      <p>
        Imported questions are saved as drafts. Nothing is published until you
        review it. Topic codes must match this qualification (for example
        1.3.1).
      </p>
      <div className="actions">
        <button type="button" onClick={download}>
          <Download size={16} /> Download template
        </button>
        <label className="file-button">
          <FileUp size={16} /> Choose CSV file
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void file.text().then(read);
            }}
          />
        </label>
      </div>
      <label>
        Or paste CSV
        <textarea
          className="mono"
          value={text}
          onChange={(e) => read(e.target.value)}
          rows={5}
        />
      </label>
      {rows.length > 0 && (
        <>
          <p role="status">
            {valid.length} valid rows, {rows.length - valid.length} invalid.
          </p>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Line</th>
                  <th>Question</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const server = serverErrors.find((e) => e.row === r.line);
                  return (
                    <tr
                      key={r.line}
                      className={r.error || server ? 'invalid' : ''}
                    >
                      <td>{r.line}</td>
                      <td>{r.preview}</td>
                      <td>
                        {r.error ?? server?.error ?? 'Ready to import as draft'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      {problem && <p role="alert">{problem}</p>}
      <div className="actions">
        <button
          type="button"
          className="primary"
          disabled={!valid.length || busy}
          onClick={() => void submit()}
        >
          Import {valid.length} valid rows as drafts
        </button>
      </div>
    </section>
  );
}
