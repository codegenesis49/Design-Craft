import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type DragEvent,
} from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  GripVertical,
  History as HistoryIcon,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { KIND_LABEL } from '../examprep/bank';
import { rowToItem, rowToPaper, usable } from '../examprep/content/map';
import {
  DIFFICULTY_LABEL,
  paperName,
  SERIES_LABEL,
  SERIES_ORDER,
  SUPPORT_LABEL,
} from '../examprep/support';
import type { Item, ItemKind, Paper } from '../examprep/types';
import {
  newId,
  reason,
  useAdmin,
  type AdminPaper,
  type FullQuestion,
  type QuestionSummary,
  type Status,
} from './api';
import {
  place,
  remove,
  renumber,
  totals,
  type Sections,
  type Spot,
} from './builder';
import {
  Check,
  Area,
  discard,
  Num,
  Select,
  StatusPill,
  Text,
  locked,
  useUnsaved,
} from './controls';
import { FilterBar } from './FilterBar';
import { filterQuestions, NO_FILTERS, type Filters } from './filters';
import { HistoryPanel } from './History';
import { Preview } from './Preview';

const name = (p: Pick<AdminPaper, 'series' | 'number'>) =>
  paperName(p as Paper);

export function Papers() {
  const { call, course, start } = useAdmin();
  const [params, setParams] = useSearchParams();
  const [papers, setPapers] = useState<AdminPaper[]>();
  const [questions, setQuestions] = useState<QuestionSummary[]>([]);
  const [error, setError] = useState('');
  const [copy, setCopy] = useState<AdminPaper>();
  const load = useCallback(async () => {
    try {
      const [p, q] = await Promise.all([
        call<AdminPaper[]>('papers', { course }),
        call<QuestionSummary[]>('questions', { course }),
      ]);
      setPapers(p);
      setQuestions(q);
      setError('');
    } catch (e) {
      setError(reason(e));
    }
  }, [call, course]);
  useEffect(() => {
    setPapers(undefined);
    void load();
  }, [load]);
  const open = (id?: string) =>
    setParams(id ? { course, edit: id } : { course });
  const id = params.get('edit');

  if (error)
    return (
      <p className="ca-alert" role="alert">
        {error}
      </p>
    );
  if (!papers) return <p role="status">Loading papers…</p>;
  const units = start.units.filter((u) => u.course === course);
  const blank = (): AdminPaper => {
    const unit = units[0];
    const structure = unit?.structure ?? {};
    const letters = Object.keys(structure).sort();
    return {
      id: '',
      course,
      unit: unit?.id ?? '',
      series: 'independent',
      number:
        1 +
        Math.max(
          0,
          ...papers
            .filter((p) => p.series === 'independent')
            .map((p) => p.number),
        ),
      title: '',
      subtitle: '',
      support: 'none',
      difficulty: 'standard',
      minutes: unit?.minutes ?? 60,
      marks: unit?.marks ?? 60,
      structure,
      source: 'ITCraft Lab original',
      status: 'draft',
      visibility: 'practice',
      feedback: 'on_release',
      released: false,
      version: 1,
      questions: 0,
      problems: [],
      sections: letters.length
        ? letters.map((l) => ({ title: 'Section ' + l, letter: l, items: [] }))
        : [{ title: 'Section A', items: [] }],
    };
  };
  if (id) {
    const paper =
      id === 'new' ? (copy ?? blank()) : papers.find((p) => p.id === id);
    if (!paper)
      return (
        <p className="ca-alert" role="alert">
          Paper not found.
        </p>
      );
    return (
      <Builder
        key={id}
        paper={paper}
        isNew={id === 'new'}
        questions={questions}
        onClose={() => {
          setCopy(undefined);
          open();
        }}
        onSaved={load}
        onOpen={(saved) => {
          setCopy(undefined);
          open(saved);
        }}
        onCopy={(p) => {
          setCopy({
            ...p,
            id: '',
            status: 'draft',
            released: false,
            problems: [],
            number:
              1 +
              Math.max(
                ...papers
                  .filter((x) => x.series === p.series)
                  .map((x) => x.number),
              ),
            title: p.title + ' (copy)',
          });
          open('new');
        }}
      />
    );
  }
  return (
    <>
      <div className="ca-head">
        <h2>Papers</h2>
        <button className="ep-btn primary" onClick={() => open('new')}>
          <Plus size={18} aria-hidden="true" /> New paper
        </button>
      </div>
      {!papers.length && (
        <p className="ca-note">No papers yet for this course.</p>
      )}
      <ul className="ca-list">
        {papers.map((p) => (
          <li key={p.id}>
            <button className="ca-open" onClick={() => open(p.id)}>
              <strong>
                {name(p)}: {p.title}
              </strong>
              <small>
                {p.questions} questions · {p.have ?? 0} of {p.marks} marks ·{' '}
                {p.minutes} minutes · {SUPPORT_LABEL[p.support]}
                {p.attempts ? ` · ${p.attempts} attempts` : ''}
              </small>
            </button>
            {p.visibility === 'protected' && (
              <span className="ca-pill">Protected exam</span>
            )}
            {p.status !== 'published' && !!p.problems.length && (
              <span className="ca-pill warn">Not ready</span>
            )}
            <StatusPill status={p.status} />
          </li>
        ))}
      </ul>
    </>
  );
}

function Builder({
  paper,
  isNew,
  questions,
  onClose,
  onSaved,
  onOpen,
  onCopy,
}: {
  paper: AdminPaper;
  isNew: boolean;
  questions: QuestionSummary[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  onOpen: (id: string) => void;
  onCopy: (p: AdminPaper) => void;
}) {
  const { call, start, course, say } = useAdmin();
  const [p, setP] = useState(paper);
  const [saved, setSaved] = useState(!isNew);
  const [dirty, setDirty] = useState(isNew);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [into, setInto] = useState(0); // section that "Add" uses
  const [over, setOver] = useState<Spot>();
  const [said, setSaid] = useState('');
  const [preview, setPreview] = useState<{ items: Item[]; paper: Paper }>();
  const [history, setHistory] = useState(false);
  useUnsaved(dirty);
  const byId = useMemo(
    () => new Map(questions.map((q) => [q.id, q])),
    [questions],
  );
  const used = new Set(p.sections.flatMap((s) => s.items.map((i) => i.id)));
  const sum = totals(p.sections, (id) => byId.get(id)?.marks ?? 0);
  const unpublished = [...used].filter(
    (id) => byId.get(id)?.status !== 'published',
  );
  const wrongKind = [...used].filter(
    (id) => (byId.get(id)?.visibility ?? 'practice') !== p.visibility,
  );
  const found = filterQuestions(questions, filters).filter(
    (q) => !used.has(q.id) && (q.visibility ?? 'practice') === p.visibility,
  );
  const topics = start.topics
    .filter((t) => t.unit === p.unit)
    .map((t) => ({
      t,
      marks: [...used].reduce(
        (n, id) => n + (byId.get(id)?.topic === t.id ? byId.get(id)!.marks : 0),
        0,
      ),
    }));

  const set = (patch: Partial<AdminPaper>) => {
    setP((x) => ({ ...x, ...patch }));
    setDirty(true);
  };
  const sections = (s: Sections) => set({ sections: s });
  const section = (i: number, patch: Partial<Sections[number]>) =>
    sections(p.sections.map((s, n) => (n === i ? { ...s, ...patch } : s)));
  const put = (id: string, to: Spot) => {
    sections(place(p.sections, id, to));
    setSaid(
      `${byId.get(id)?.prompt.slice(0, 60) ?? id} is now in ${p.sections[to.section].title}, position ${to.index + 1}.`,
    );
  };
  const drag = (id: string) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.setData('text/x-question', id);
      e.dataTransfer.effectAllowed = 'move';
    },
    onDragEnd: () => setOver(undefined),
  });
  const drop = (to: Spot) => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes('text/x-question')) return;
      e.preventDefault();
      e.stopPropagation();
      if (over?.section !== to.section || over.index !== to.index) setOver(to);
    },
    onDrop: (e: DragEvent) => {
      const id = e.dataTransfer.getData('text/x-question');
      if (!id || !byId.has(id)) return;
      e.preventDefault();
      e.stopPropagation();
      setOver(undefined);
      put(id, to);
    },
  });

  async function store() {
    if (!dirty && saved) return p;
    const { problems: _p, attempts: _a, have: _h, ...rest } = p;
    const out = await call<AdminPaper>('save_paper', {
      paper: { ...rest, id: p.id || newId('paper') },
      expected: saved ? p.version : null,
      note,
    });
    setP(out);
    setSaved(true);
    setDirty(false);
    setNote('');
    return out;
  }
  async function run(work: (p: AdminPaper) => Promise<string>) {
    setBusy(true);
    setError('');
    let id = '';
    try {
      const out = await store();
      id = out.id;
      say(await work(out));
      setP(await call<AdminPaper>('paper', { id }));
    } catch (e) {
      setError(reason(e));
    } finally {
      await onSaved();
      if (isNew && id) onOpen(id);
      setBusy(false);
    }
  }
  const save = () =>
    run(async (x) =>
      x.status === 'published'
        ? 'Saved. New attempts use this version.'
        : 'Paper saved.',
    );
  const publish = (withQuestions: boolean) =>
    run(async (x) => {
      if (withQuestions && unpublished.length)
        await call('set_status', {
          entity: 'question',
          ids: unpublished,
          status: 'published',
        });
      await call('set_status', {
        entity: 'paper',
        ids: [x.id],
        status: 'published',
      });
      return 'Published. Students see it the next time they open ExamPrep.';
    });
  const status = (to: Status, text: string) =>
    run(async (x) => {
      await call('set_status', { entity: 'paper', ids: [x.id], status: to });
      return text;
    });

  async function look() {
    setError('');
    try {
      const rows = await call<FullQuestion[]>('preview', { ids: [...used] });
      const items = rows.filter(usable).map(rowToItem);
      if (items.length < used.size)
        throw new Error('Some questions are too unfinished to preview.');
      if (!items.length) throw new Error('Add a question first.');
      const { visibility: _v, ...open } = rowToPaper(p);
      const order = open.sections.flatMap((s) => s.items);
      setPreview({
        paper: open,
        items: order.map((id) => items.find((i) => i.id === id)!),
      });
    } catch (e) {
      setError(reason(e));
    }
  }
  const leave = (go: () => void) =>
    discard(dirty && !(isNew && !used.size)) && go();
  const units = start.units.filter((u) => u.course === course);
  const scenarios = start.scenarios.filter((s) => s.course === course);
  return (
    <div className="ca-editor" {...locked(busy)}>
      <div className="ca-bar">
        <button className="ep-btn ghost small" onClick={() => leave(onClose)}>
          ← All papers
        </button>
        <strong>{name(p)}</strong>
        <StatusPill status={p.status} />
        {saved && <span className="ca-muted">Version {p.version}</span>}
        {dirty && <span className="ca-muted">Unsaved changes</span>}
        <span className="ca-push" />
        <button className="ep-btn small" onClick={() => void look()}>
          <Eye size={16} aria-hidden="true" /> Preview
        </button>
        {saved && (
          <>
            <button
              className="ep-btn small"
              onClick={() => leave(() => onCopy(p))}
            >
              <Copy size={16} aria-hidden="true" /> Duplicate
            </button>
            <button className="ep-btn small" onClick={() => setHistory(true)}>
              <HistoryIcon size={16} aria-hidden="true" /> History
            </button>
          </>
        )}
        <button
          className="ep-btn small primary"
          disabled={busy || !dirty}
          onClick={() => void save()}
        >
          <Save size={16} aria-hidden="true" /> Save
        </button>
        {p.status === 'published' ? (
          <button
            className="ep-btn small"
            disabled={busy}
            onClick={() =>
              void status(
                'draft',
                'Unpublished. Students no longer see this paper.',
              )
            }
          >
            Unpublish
          </button>
        ) : (
          <button
            className="ep-btn small"
            disabled={busy || !used.size}
            onClick={() => void publish(true)}
          >
            {unpublished.length
              ? `Publish with ${unpublished.length} draft ${unpublished.length === 1 ? 'question' : 'questions'}`
              : 'Publish'}
          </button>
        )}
      </div>
      {error && (
        <p className="ca-alert" role="alert">
          {error}
        </p>
      )}

      <div className="ca-totals" role="status" aria-label="Marks">
        <span className={sum.all === p.marks ? 'good' : 'bad'}>
          <b>{sum.all}</b> of {p.marks} marks
        </span>
        {Object.entries(p.structure).map(([l, want]) => (
          <span
            key={l}
            className={(sum.letters[l] ?? 0) === want ? 'good' : 'bad'}
          >
            Section {l}: <b>{sum.letters[l] ?? 0}</b> of {want}
          </span>
        ))}
        <span>{used.size} questions</span>
        {topics.map(({ t, marks }) => (
          <span key={t.id} className={marks ? '' : 'bad'} title={t.title}>
            {t.code}: <b>{marks}</b>
          </span>
        ))}
      </div>
      {!!wrongKind.length && (
        <p className="ca-note">
          {p.visibility === 'protected'
            ? 'These are public practice questions, so their answers are not secret. Replace them with exam-only questions: '
            : 'These are exam-only questions and cannot go in a practice paper: '}
          {wrongKind.join(', ')}
        </p>
      )}

      <details className="ca-panel" open={isNew}>
        <summary>Paper details</summary>
        <div className="ca-grid">
          <Select
            label="Series"
            value={p.series}
            options={SERIES_ORDER.map((s) => [s, SERIES_LABEL[s]])}
            onChange={(s) => set({ series: s as AdminPaper['series'] })}
          />
          <Num
            label="Number"
            min={1}
            max={999}
            value={p.number}
            onChange={(number) => set({ number })}
          />
          <Text
            label="Scenario or title"
            value={p.title}
            onChange={(title) => set({ title })}
          />
          <Text
            label="Subtitle"
            value={p.subtitle}
            onChange={(subtitle) => set({ subtitle })}
          />
          {units.length > 1 && (
            <Select
              label="Paper or unit"
              value={p.unit}
              options={units.map((u) => [u.id, `${u.code} ${u.title}`])}
              onChange={(unit) => set({ unit })}
            />
          )}
          <Num
            label="Minutes"
            min={1}
            value={p.minutes}
            onChange={(minutes) => set({ minutes })}
          />
          <Check
            label="Allow the help area (lessons, terminology and hints) during this paper"
            checked={!!p.allow_help}
            onChange={(on) => set({ allow_help: on })}
          />
          <Num
            label="Total marks"
            min={1}
            value={p.marks}
            onChange={(marks) => set({ marks })}
          />
          {['A', 'B'].map((l) => (
            <Num
              key={l}
              label={`Section ${l} marks target`}
              value={p.structure[l] ?? 0}
              onChange={(n) => {
                const next = { ...p.structure };
                if (n) next[l] = n;
                else delete next[l];
                set({ structure: next });
              }}
            />
          ))}
          <Select
            label="Difficulty"
            value={p.difficulty}
            options={Object.entries(DIFFICULTY_LABEL)}
            onChange={(d) => set({ difficulty: d as AdminPaper['difficulty'] })}
          />
          <Select
            label="Who marks it"
            value={p.visibility}
            hint={
              p.visibility === 'protected'
                ? 'Students sign in or join as a guest. Answers stay on the server.'
                : 'Open practice. Answers are available for feedback.'
            }
            options={[
              ['practice', 'Practice paper'],
              ['protected', 'Protected exam'],
            ]}
            onChange={(v) =>
              set({
                visibility: v as 'practice',
                ...(v === 'protected' ? { support: 'none' as const } : {}),
              })
            }
          />
          {p.visibility === 'protected' ? (
            <Select
              label="Show answers and mark scheme"
              value={p.feedback}
              options={[
                ['on_release', 'When I release them'],
                ['after_submission', 'As soon as a student submits'],
              ]}
              onChange={(f) => set({ feedback: f as 'on_release' })}
            />
          ) : (
            <Select
              label="Support"
              value={p.support}
              options={Object.entries(SUPPORT_LABEL)}
              onChange={(s) => set({ support: s as AdminPaper['support'] })}
            />
          )}
          <Text
            label="Source"
            value={p.source}
            onChange={(source) => set({ source })}
          />
          <Text
            label="Note about this change"
            hint="Optional. Shown in the history."
            value={note}
            onChange={setNote}
          />
        </div>
      </details>
      {saved && p.visibility === 'protected' && p.feedback === 'on_release' && (
        <p className="ca-note">
          {p.released
            ? 'Answers and mark schemes are released to students who submitted. '
            : 'Answers and mark schemes are held back. '}
          <button
            className="ep-btn small"
            disabled={busy}
            onClick={() =>
              void run(async (x) => {
                await call('release_feedback', {
                  id: x.id,
                  release: !p.released,
                });
                return p.released
                  ? 'Feedback is held back again.'
                  : 'Feedback released.';
              })
            }
          >
            {p.released ? 'Hold back again' : 'Release feedback'}
          </button>
        </p>
      )}

      <div className="ca-builder">
        <div>
          <div className="ca-bar">
            <h3>Sections</h3>
            <span className="ca-push" />
            <button
              className="ep-btn small"
              onClick={() =>
                sections(renumber(p.sections, (id) => byId.get(id)))
              }
            >
              Number the questions
            </button>
            <button
              className="ep-btn small"
              onClick={() =>
                sections([...p.sections, { title: 'New section', items: [] }])
              }
            >
              <Plus size={16} aria-hidden="true" /> Section
            </button>
          </div>
          {p.sections.map((s, i) => (
            <section
              key={i}
              className={
                'ca-panel ca-section' + (over?.section === i ? ' over' : '')
              }
              aria-label={s.title}
              {...drop({ section: i, index: s.items.length })}
            >
              <div className="ca-row">
                <input
                  aria-label="Section title"
                  value={s.title}
                  onChange={(e) => section(i, { title: e.target.value })}
                />
                <select
                  aria-label="Exam section"
                  value={s.letter ?? ''}
                  onChange={(e) =>
                    section(i, { letter: e.target.value || undefined })
                  }
                >
                  <option value="">No letter</option>
                  {['A', 'B', 'C', 'D'].map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
                <b>{sum.each[i]} marks</b>
                <button
                  className="ca-icon"
                  aria-label={`Remove section ${s.title}`}
                  disabled={!!s.items.length || p.sections.length < 2}
                  title={
                    s.items.length
                      ? 'Move its questions out first'
                      : 'Remove section'
                  }
                  onClick={() => {
                    setInto(0);
                    sections(p.sections.filter((_, n) => n !== i));
                  }}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
              <details>
                <summary>Instructions and scenario</summary>
                <div className="ca-grid">
                  <Area
                    label="Instructions"
                    rows={2}
                    value={s.intro}
                    onChange={(intro) =>
                      section(i, { intro: intro || undefined })
                    }
                  />
                  <Select
                    label="Scenario"
                    none="None"
                    value={s.context}
                    options={scenarios.map((c) => [c.id, c.title])}
                    onChange={(c) => section(i, { context: c || undefined })}
                  />
                </div>
              </details>
              <ol className="ca-items">
                {s.items.map((x, n) => {
                  const q = byId.get(x.id);
                  const entry = (patch: object) =>
                    section(i, {
                      items: s.items.map((y, m) =>
                        m === n ? { ...y, ...patch } : y,
                      ),
                    });
                  const what = q?.prompt.slice(0, 50) ?? x.id;
                  return (
                    <li
                      key={x.id}
                      {...drag(x.id)}
                      {...drop({ section: i, index: n })}
                      className={
                        over?.section === i && over.index === n ? 'before' : ''
                      }
                    >
                      <GripVertical
                        size={18}
                        aria-hidden="true"
                        className="ca-grip"
                      />
                      <input
                        className="ca-tiny"
                        aria-label={`Number of ${what}`}
                        value={x.number ?? ''}
                        placeholder="No."
                        onChange={(e) =>
                          entry({ number: e.target.value || undefined })
                        }
                      />
                      <input
                        className="ca-tiny"
                        aria-label={`Part of ${what}`}
                        value={x.part ?? ''}
                        placeholder="Part"
                        onChange={(e) =>
                          entry({ part: e.target.value || undefined })
                        }
                      />
                      <div className="ca-open">
                        <span>{q?.prompt ?? x.id}</span>
                        <small>
                          {q
                            ? `${q.spec} · ${KIND_LABEL[q.kind as ItemKind]} · ${q.marks} ${q.marks === 1 ? 'mark' : 'marks'}`
                            : 'Missing question'}
                          {q && q.status !== 'published'
                            ? ' · ' + q.status
                            : ''}
                        </small>
                      </div>
                      <button
                        className="ca-icon"
                        aria-label={`Move up: ${what}`}
                        disabled={!n && !i}
                        onClick={() =>
                          n
                            ? put(x.id, { section: i, index: n - 1 })
                            : put(x.id, {
                                section: i - 1,
                                index: p.sections[i - 1].items.length,
                              })
                        }
                      >
                        <ArrowUp size={16} aria-hidden="true" />
                      </button>
                      <button
                        className="ca-icon"
                        aria-label={`Move down: ${what}`}
                        disabled={
                          n === s.items.length - 1 &&
                          i === p.sections.length - 1
                        }
                        onClick={() =>
                          n < s.items.length - 1
                            ? put(x.id, { section: i, index: n + 2 })
                            : put(x.id, { section: i + 1, index: 0 })
                        }
                      >
                        <ArrowDown size={16} aria-hidden="true" />
                      </button>
                      <button
                        className="ca-icon"
                        aria-label={`Take out: ${what}`}
                        onClick={() => {
                          sections(remove(p.sections, x.id));
                          setSaid('Question taken out.');
                        }}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
                {!s.items.length && (
                  <li className="ca-empty">Drag questions here, or use Add.</li>
                )}
              </ol>
            </section>
          ))}
        </div>
        <aside className="ca-panel" aria-label="Question bank">
          <h3>Question bank</h3>
          <Select
            label="Add to"
            value={String(into)}
            options={p.sections.map((s, i) => [String(i), s.title])}
            onChange={(v) => setInto(Number(v))}
          />
          <FilterBar short value={filters} onChange={setFilters} />
          <p className="ca-muted">
            {found.length} available
            {p.visibility === 'protected' ? ' exam-only' : ''} questions
          </p>
          <ul className="ca-items">
            {found.slice(0, 60).map((q) => (
              <li key={q.id} {...drag(q.id)}>
                <GripVertical
                  size={18}
                  aria-hidden="true"
                  className="ca-grip"
                />
                <div className="ca-open">
                  <span>{q.prompt}</span>
                  <small>
                    {q.spec} · {KIND_LABEL[q.kind as ItemKind]} · {q.marks}{' '}
                    {q.marks === 1 ? 'mark' : 'marks'} · {q.status}
                  </small>
                </div>
                <button
                  className="ep-btn small"
                  aria-label={`Add: ${q.prompt.slice(0, 50)}`}
                  onClick={() =>
                    put(q.id, {
                      section: Math.min(into, p.sections.length - 1),
                      index:
                        p.sections[Math.min(into, p.sections.length - 1)].items
                          .length,
                    })
                  }
                >
                  Add
                </button>
              </li>
            ))}
          </ul>
          {found.length > 60 && (
            <p className="ca-muted">
              Showing 60. Use the filters to narrow the list.
            </p>
          )}
        </aside>
      </div>
      <p className="ep-sr" role="status">
        {said}
      </p>
      {preview && (
        <Preview
          items={preview.items}
          paper={preview.paper}
          onClose={() => setPreview(undefined)}
        />
      )}
      {history && (
        <HistoryPanel
          entity="paper"
          id={p.id}
          current={p.version}
          onClose={() => setHistory(false)}
          onRestored={() => {
            setHistory(false);
            setDirty(false);
            void call<AdminPaper>('paper', { id: p.id }).then(setP);
            void onSaved();
          }}
        />
      )}
    </div>
  );
}
