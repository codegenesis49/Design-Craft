import { useEffect, useState } from 'react';
import {
  Copy,
  Eye,
  History as HistoryIcon,
  ImagePlus,
  Save,
  Trash2,
} from 'lucide-react';
import { KIND_LABEL, OCR_FORMATS, STYLE_LABEL } from '../examprep/bank';
import {
  itemToRow,
  rowToItem,
  usable,
  type QuestionRow,
} from '../examprep/content/map';
import type { Item, ItemKind } from '../examprep/types';
import { newId, reason, useAdmin, type FullQuestion, type Status } from './api';
import { blankItem, changeKind } from './templates';
import { KindFields, useFigureOptions } from './kinds';
import { HelpFields } from './HelpFields';
import { firstPlace, PlaceFields } from './place';
import {
  Area,
  Check,
  discard,
  Lines,
  locked,
  Num,
  plain,
  Select,
  StatusPill,
  Text,
  useUnsaved,
} from './controls';
import { Preview } from './Preview';
import { HistoryPanel } from './History';

const COMMANDS = [
  'identify',
  'state',
  'describe',
  'explain',
  'compare',
  'justify',
  'discuss',
  'evaluate',
  'complete',
];

/** What to open: a saved question, a copy of one, or a new one. */
export type Target = {
  id?: string;
  copy?: string;
  spec?: string;
  unit?: string;
};

const cleanRow = (row: QuestionRow): QuestionRow =>
  JSON.parse(JSON.stringify(row)) as QuestionRow;

export function QuestionEditor({
  target,
  onClose,
  onSaved,
  onOpen,
}: {
  target: Target;
  onClose: () => void;
  onSaved: () => void;
  onOpen: (t: Target) => void;
}) {
  const admin = useAdmin();
  const { call, start, course, say } = admin;
  const figures = useFigureOptions();
  const [item, setItem] = useState<Item>();
  const [saved, setSaved] = useState<FullQuestion>(); // absent until first save
  const [dirty, setDirty] = useState(false);
  const [json, setJson] = useState<string>(); // the JSON view, while open
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [history, setHistory] = useState(false);
  useUnsaved(dirty);

  function show(q: FullQuestion) {
    setSaved(q);
    setDirty(false);
    if (usable(q)) {
      setItem(rowToItem(q));
      setJson(undefined);
    } else {
      // Too unfinished for the form (e.g. a bare import).
      setItem(undefined);
      setJson(JSON.stringify(editable(q), null, 2));
    }
  }
  useEffect(() => {
    let live = true;
    setError('');
    const from = target.id ?? target.copy;
    if (!from) {
      setItem(
        blankItem('choice', {
          qualification: course,
          ...firstPlace(start, course, target.spec, target.unit),
        }),
      );
      return;
    }
    call<FullQuestion>('question', { id: from })
      .then((q) => {
        if (!live) return;
        if (target.id) return show(q);
        // A copy is a new draft with its own permanent ID.
        setItem({ ...rowToItem(q), id: '', status: 'draft', version: 1 });
        setDirty(true);
      })
      .catch((e) => live && setError(reason(e)));
    return () => {
      live = false;
    };
    // The editor is keyed by target, so this runs once per question.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (patch: Partial<Item>) => {
    setItem((i) => (i ? ({ ...i, ...patch } as Item) : i));
    setDirty(true);
  };

  /** The question as it will be saved, from the form or the JSON view. */
  function row(): QuestionRow {
    if (json === undefined) return cleanRow(itemToRow(item!));
    const parsed = JSON.parse(json) as QuestionRow;
    return { ...parsed, id: saved?.id ?? parsed.id };
  }
  function openJson() {
    setJson(JSON.stringify(editable(cleanRow(itemToRow(item!))), null, 2));
  }
  function closeJson() {
    try {
      const r = row();
      if (!usable({ ...r, id: r.id || 'new' }))
        throw new Error(
          'Some fields this question type needs are missing or have the wrong shape.',
        );
      setItem({ ...rowToItem(r), status: saved?.status ?? 'draft' });
      setJson(undefined);
      setError('');
    } catch (e) {
      setError('The JSON cannot be shown as a form. ' + reason(e));
    }
  }

  async function save(then?: Status) {
    setBusy(true);
    setError('');
    try {
      let q = saved;
      if (dirty || !saved) {
        const r = row();
        q = await call<FullQuestion>('save_question', {
          question: { ...r, id: saved?.id ?? (r.id || newId('q')) },
          expected: saved?.version ?? null,
          note,
        });
      }
      // Kept even if the next step fails: the wording is already saved.
      show(q!);
      setNote('');
      if (then && then !== q!.status) {
        await call('set_status', {
          entity: 'question',
          ids: [q!.id],
          status: then,
        });
        q = await call<FullQuestion>('question', { id: q!.id });
        show(q);
      }
      say(
        q!.status === 'published'
          ? 'Saved. Students see this version the next time they open ExamPrep.'
          : then === 'draft'
            ? 'Unpublished. Students no longer see this question.'
            : 'Saved. Students cannot see it until it is published.',
      );
      onSaved();
    } catch (e) {
      setError(
        e instanceof SyntaxError
          ? 'The JSON is not valid: ' + e.message
          : reason(e),
      );
      onSaved();
    } finally {
      setBusy(false);
    }
  }

  async function upload(file?: File) {
    if (!file || !item) return;
    const type = {
      'image/png': 'png',
      'image/jpeg': 'jpg',
      'image/webp': 'webp',
    }[file.type];
    if (!type) return setError('Use a PNG, JPEG or WebP image.');
    if (file.size > 2 * 1024 * 1024)
      return setError('The image must be smaller than 2 MB.');
    setBusy(true);
    const path = newId('img') + '.' + type;
    const store = admin.client.storage.from('question-assets');
    const { error: failed } = await store.upload(path, file, {
      contentType: file.type,
    });
    setBusy(false);
    if (failed)
      return setError('The image could not be uploaded. ' + failed.message);
    setError('');
    set({
      images: [
        ...(item.images ?? []),
        { src: store.getPublicUrl(path).data.publicUrl, alt: '' },
      ],
    });
  }

  const leave = (go: () => void) => discard(dirty) && go();
  if (!item && json === undefined)
    return (
      <div className="ca-panel">
        <button className="ep-btn ghost small" onClick={onClose}>
          ← All questions
        </button>
        <p role={error ? 'alert' : 'status'}>
          {error || 'Loading the question…'}
        </p>
      </div>
    );
  const status = saved?.status ?? 'draft';
  const protectable = start.types.find(
    (t) => t.kind === item?.kind,
  )?.protectable;
  return (
    <>
      <form
        className="ca-editor"
        {...locked(busy)}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="ca-bar">
          <button
            type="button"
            className="ep-btn ghost small"
            onClick={() => leave(onClose)}
          >
            ← All questions
          </button>
          <strong>
            {saved
              ? saved.id
              : target.copy
                ? 'Copy of ' + target.copy
                : 'New question'}
          </strong>
          <StatusPill status={status} />
          {saved && <span className="ca-muted">Version {saved.version}</span>}
          {dirty && <span className="ca-muted">Unsaved changes</span>}
          <span className="ca-push" />
          {item && json === undefined && (
            <button
              type="button"
              className="ep-btn small"
              onClick={() => setPreview(true)}
            >
              <Eye size={16} aria-hidden="true" /> Preview
            </button>
          )}
          {saved && (
            <>
              <button
                type="button"
                className="ep-btn small"
                onClick={() => leave(() => onOpen({ copy: saved.id }))}
              >
                <Copy size={16} aria-hidden="true" /> Duplicate
              </button>
              <button
                type="button"
                className="ep-btn small"
                onClick={() => setHistory(true)}
              >
                <HistoryIcon size={16} aria-hidden="true" /> History
              </button>
            </>
          )}
          <button
            className="ep-btn small primary"
            disabled={busy || (!dirty && !!saved)}
          >
            <Save size={16} aria-hidden="true" />{' '}
            {status === 'published' ? 'Save and update live question' : 'Save'}
          </button>
          {status === 'published' ? (
            <button
              type="button"
              className="ep-btn small"
              disabled={busy}
              onClick={() => void save('draft')}
            >
              Unpublish
            </button>
          ) : (
            <button
              type="button"
              className="ep-btn small"
              disabled={busy}
              onClick={() => void save('published')}
            >
              Save and publish
            </button>
          )}
        </div>
        {error && (
          <p className="ca-alert" role="alert">
            {error}
          </p>
        )}
        {!!saved?.problems?.length && !dirty && (
          <p className="ca-note">
            To finish before publishing: {saved.problems.join(' ')}
          </p>
        )}
        {json !== undefined ? (
          <section className="ca-panel ca-grid">
            <Area
              code
              rows={28}
              label="Question as JSON"
              hint="For advanced edits. The database checks every field when you save."
              value={json}
              onChange={(v) => {
                setJson(v);
                setDirty(true);
              }}
            />
            <div className="ca-actions wide">
              <button
                type="button"
                className="ep-btn small"
                onClick={closeJson}
              >
                Back to the form
              </button>
            </div>
          </section>
        ) : (
          item && (
            <>
              <section className="ca-panel ca-grid" aria-label="Question">
                <Select
                  label="Question type"
                  value={item.kind}
                  options={start.types.map((t) => [
                    t.kind,
                    KIND_LABEL[t.kind as ItemKind] ?? t.label,
                  ])}
                  onChange={(k) => {
                    setItem(changeKind(item, k as ItemKind));
                    setDirty(true);
                  }}
                />
                <PlaceFields value={item} onChange={set} />
                <Num
                  label="Marks"
                  min={1}
                  max={60}
                  value={item.marks}
                  onChange={(marks) => set({ marks })}
                />
                <Select
                  label="Difficulty"
                  value={String(item.difficulty)}
                  options={[
                    ['1', 'Foundation'],
                    ['2', 'Standard'],
                    ['3', 'Challenging'],
                  ]}
                  onChange={(d) => set({ difficulty: Number(d) as 1 })}
                />
                <Select
                  label="Command word"
                  none="None"
                  value={item.command}
                  options={COMMANDS.map((c) => [
                    c,
                    c[0].toUpperCase() + c.slice(1),
                  ])}
                  onChange={(c) =>
                    set({ command: (c || undefined) as Item['command'] })
                  }
                />
                <Select
                  label="Scenario"
                  none="No scenario"
                  value={item.context}
                  options={start.scenarios
                    .filter((s) => s.course === course)
                    .map((s) => [s.id, s.title])}
                  onChange={(c) => set({ context: c || undefined })}
                />
                <Area
                  label="Question text"
                  rows={3}
                  value={item.prompt}
                  onChange={(prompt) => set({ prompt })}
                />
              </section>
              <section className="ca-panel ca-grid" aria-label="Answer">
                <h3>Answer and marking</h3>
                <KindFields item={item} set={set} />
                <Area
                  label="Model answer"
                  rows={4}
                  hint={
                    'Mark the words that earn each mark like this: [[the words|Point 1]].'
                  }
                  value={item.model}
                  onChange={(model) =>
                    set({
                      model:
                        model || (item.kind === 'written' ? '' : undefined),
                    })
                  }
                />
                <Lines
                  label="Common mistakes"
                  hint="One per line. Shown in feedback."
                  {...plain}
                  value={item.misconceptions ?? []}
                  onChange={(m) =>
                    set({ misconceptions: m.length ? m : undefined })
                  }
                />
                <Area
                  label="How to improve"
                  rows={2}
                  value={item.improve}
                  onChange={(improve) => set({ improve: improve || undefined })}
                />
              </section>
              <section
                className="ca-panel ca-grid"
                aria-label="Support and pictures"
              >
                <h3>Hints and pictures</h3>
                <Lines
                  label="Hints"
                  hint="One per line, shown one at a time."
                  {...plain}
                  value={item.hints ?? (item.hint ? [item.hint] : [])}
                  onChange={(h) =>
                    set({ hint: h[0], hints: h.length > 1 ? h : undefined })
                  }
                />
                {item.kind !== 'label' && (
                  <Select
                    label="Diagram"
                    none="None"
                    value={item.figure}
                    options={figures}
                    onChange={(f) =>
                      set({ figure: (f || undefined) as Item['figure'] })
                    }
                  />
                )}
                <fieldset className="ca-rows wide">
                  <legend>Uploaded pictures</legend>
                  {(item.images ?? []).map((img, i) => (
                    <div className="ca-row" key={img.src}>
                      <img className="ca-thumb" src={img.src} alt="" />
                      <input
                        aria-label={`Description of picture ${i + 1}`}
                        placeholder="Describe the picture (needed)"
                        value={img.alt}
                        onChange={(e) =>
                          set({
                            images: item.images!.map((x, n) =>
                              n === i ? { ...x, alt: e.target.value } : x,
                            ),
                          })
                        }
                      />
                      <button
                        type="button"
                        className="ca-icon"
                        aria-label={`Remove picture ${i + 1}`}
                        onClick={() => {
                          const left = item.images!.filter((_, n) => n !== i);
                          set({ images: left.length ? left : undefined });
                        }}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                  <label className="ep-btn small ca-upload">
                    <ImagePlus size={16} aria-hidden="true" /> Upload a picture
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => {
                        void upload(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </fieldset>
              </section>
              <HelpFields item={item} set={set} />
              <section className="ca-panel ca-grid" aria-label="Exam details">
                <h3>Exam details</h3>
                <Select
                  label="Exam section"
                  none="Not set"
                  value={item.section}
                  options={[
                    ['A', 'Section A'],
                    ['B', 'Section B'],
                  ]}
                  onChange={(s) =>
                    set({ section: (s || undefined) as Item['section'] })
                  }
                />
                <Select
                  label="Exam format"
                  none="Not set"
                  value={item.format}
                  options={OCR_FORMATS.map((f) => [f.id, `${f.id} ${f.name}`])}
                  onChange={(f) =>
                    set({ format: (f || undefined) as Item['format'] })
                  }
                />
                <Select
                  label="Practice style"
                  value={item.style}
                  options={Object.entries(STYLE_LABEL)}
                  onChange={(s) => set({ style: s as Item['style'] })}
                />
                <Text
                  label="Question group"
                  hint="Parts with the same group stay together, e.g. 10"
                  value={item.group}
                  onChange={(g) => set({ group: g || undefined })}
                />
                <Text
                  label="Part"
                  hint="e.g. (a)"
                  value={item.part}
                  onChange={(p) => set({ part: p || undefined })}
                />
                <Text
                  label="Source"
                  value={item.source}
                  onChange={(s) => set({ source: s || undefined })}
                />
                <Text
                  label="Tags"
                  hint="Separated by commas. “quick-marks” adds it to Quick Marks."
                  value={(item.tags ?? []).join(', ')}
                  onChange={(t) =>
                    set({ tags: t.trim() ? t.split(/,\s*/) : undefined })
                  }
                />
                {protectable ? (
                  <Check
                    label="Exam only: keep the answers on the server and never use it in topic practice"
                    checked={item.visibility === 'protected'}
                    onChange={(on) =>
                      set({ visibility: on ? 'protected' : undefined })
                    }
                  />
                ) : (
                  <p className="ca-muted">
                    This question type can only be used for practice.
                  </p>
                )}
                <Text
                  wide
                  label="Note about this change"
                  hint="Optional. Shown in the version history."
                  value={note}
                  onChange={setNote}
                />
                <div className="ca-actions wide">
                  <button
                    type="button"
                    className="ep-btn ghost small"
                    onClick={openJson}
                  >
                    Edit as JSON
                  </button>
                </div>
              </section>
            </>
          )
        )}
      </form>
      {/* Outside the form: buttons in here must not submit it. */}
      {preview && item && (
        <Preview
          items={[{ ...item, id: item.id || 'preview' }]}
          onClose={() => setPreview(false)}
        />
      )}
      {history && saved && (
        <HistoryPanel
          entity="question"
          id={saved.id}
          current={saved.version}
          onClose={() => setHistory(false)}
          onRestored={() => {
            setHistory(false);
            void call<FullQuestion>('question', { id: saved.id }).then(show);
            onSaved();
          }}
        />
      )}
    </>
  );
}

/** Server-kept fields are left out of the JSON view. */
function editable(q: QuestionRow) {
  const {
    status: _s,
    version: _v,
    position: _p,
    course: _c,
    provenance: _pr,
    ...rest
  } = q as FullQuestion;
  delete (rest as Partial<FullQuestion>).problems;
  delete (rest as Partial<FullQuestion>).reviewed_at;
  delete (rest as { updated_at?: string }).updated_at;
  return rest;
}
