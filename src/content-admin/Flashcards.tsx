import { useCallback, useEffect, useState } from 'react';
import { Copy, History as HistoryIcon, Plus } from 'lucide-react';
import {
  CARD_KIND_LABEL,
  type CardKind,
  type Flashcard,
} from '../examprep/bank/flashcards';
import { VISUALS } from '../examprep/catalogue';
import { FlashCardView } from '../examprep/ui/Flashcards';
import { newId, reason, useAdmin, type CardRow, type Status } from './api';
import {
  Area,
  discard,
  Lines,
  Modal,
  plain,
  Select,
  StatusPill,
  Text,
  useUnsaved,
} from './controls';
import { inSpec } from './filters';
import { HistoryPanel } from './History';
import { firstPlace, PlaceFields } from './place';

const statusOf = (c: CardRow): Status =>
  c.published
    ? 'published'
    : c.review_status === 'reviewed'
      ? 'reviewed'
      : 'draft';

export function Flashcards({ open: wanted }: { open?: string }) {
  const { call, course, start, say } = useAdmin();
  const [cards, setCards] = useState<CardRow[]>();
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [spec, setSpec] = useState('');
  const [status, setStatus] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [limit, setLimit] = useState(60);
  const [edit, setEdit] = useState<{ card: CardRow; isNew: boolean }>();
  const load = useCallback(async () => {
    try {
      const list = await call<CardRow[]>('flashcards', { course });
      setCards(list);
      setError('');
      return list;
    } catch (e) {
      setError(reason(e));
    }
  }, [call, course]);
  useEffect(() => {
    setCards(undefined);
    setPicked([]);
    void load().then((list) => {
      const card = wanted && list?.find((c) => c.id === wanted);
      if (card) setEdit({ card, isNew: false });
    });
  }, [load, wanted]);
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const found = (cards ?? []).filter(
    (c) =>
      (!spec || inSpec(c.spec, spec)) &&
      (!status ||
        statusOf(c) === status ||
        (status === 'unreviewed' && c.review_status !== 'reviewed')) &&
      words.every((w) =>
        `${c.id} ${c.front} ${c.back}`.toLowerCase().includes(w),
      ),
  );
  const chosen = picked.filter((id) => found.some((c) => c.id === id));
  async function change(to: Status) {
    setError('');
    try {
      await call('set_status', {
        entity: 'flashcard',
        ids: chosen,
        status: to,
      });
      say(
        `${chosen.length} ${chosen.length === 1 ? 'flashcard' : 'flashcards'} ${to === 'published' ? 'published' : 'unpublished'}.`,
      );
      setPicked([]);
      await load();
    } catch (e) {
      setError(reason(e));
    }
  }
  const blank = (): CardRow => {
    const { unit: _u, ...at } = firstPlace(start, course, spec);
    return {
      id: '',
      v: 1,
      qualification: course,
      ...at,
      kind: 'definition',
      front: '',
      back: '',
      answers: null,
      visual: null,
      note: null,
      published: false,
      review_status: 'needs_review',
    };
  };
  return (
    <>
      <div className="ca-head">
        <h2>Flashcards</h2>
        <button
          className="ep-btn primary"
          onClick={() => setEdit({ card: blank(), isNew: true })}
        >
          <Plus size={18} aria-hidden="true" /> New flashcard
        </button>
      </div>
      <p className="ca-muted">
        Flashcards are for recall. They are separate from exam questions and
        never appear in papers.
      </p>
      <div className="ca-filters" role="search">
        <Text label="Search" value={text} onChange={setText} />
        <Select
          label="Specification reference"
          none="All"
          value={spec}
          options={start.specs
            .filter((s) => s.course === course)
            .map((s) => [s.code, `${s.code} ${s.title}`])}
          onChange={setSpec}
        />
        <Select
          label="Status"
          none="All"
          value={status}
          options={[
            ['draft', 'Draft'],
            ['reviewed', 'Reviewed'],
            ['published', 'Published'],
            ['unreviewed', 'Not reviewed yet'],
          ]}
          onChange={setStatus}
        />
      </div>
      {error && (
        <p className="ca-alert" role="alert">
          {error}
        </p>
      )}
      {!cards && !error && <p role="status">Loading flashcards…</p>}
      {cards && (
        <>
          <div className="ca-bar">
            <label className="ca-check">
              <input
                type="checkbox"
                checked={!!found.length && chosen.length === found.length}
                onChange={(e) =>
                  setPicked(e.target.checked ? found.map((c) => c.id) : [])
                }
              />{' '}
              Select all {found.length}
            </label>
            <span role="status">
              {found.length} of {cards.length} cards
            </span>
            <span className="ca-push" />
            {!!chosen.length && (
              <>
                <button
                  className="ep-btn small"
                  onClick={() => void change('draft')}
                >
                  Unpublish {chosen.length}
                </button>
                <button
                  className="ep-btn small primary"
                  onClick={() => void change('published')}
                >
                  Publish {chosen.length}
                </button>
              </>
            )}
          </div>
          <ul className="ca-list">
            {found.slice(0, limit).map((c) => (
              <li key={c.id}>
                <input
                  type="checkbox"
                  aria-label={'Select ' + c.front}
                  checked={picked.includes(c.id)}
                  onChange={(e) =>
                    setPicked((p) =>
                      e.target.checked
                        ? [...p, c.id]
                        : p.filter((x) => x !== c.id),
                    )
                  }
                />
                <button
                  className="ca-open"
                  onClick={() => setEdit({ card: c, isNew: false })}
                >
                  <strong>{c.front}</strong>
                  <small>
                    {c.back} · {c.spec} · {CARD_KIND_LABEL[c.kind as CardKind]}
                  </small>
                </button>
                {c.review_status !== 'reviewed' && (
                  <span className="ca-pill">Not reviewed</span>
                )}
                <StatusPill status={statusOf(c)} />
              </li>
            ))}
          </ul>
          {found.length > limit && (
            <button className="ep-btn" onClick={() => setLimit(limit + 60)}>
              Show more
            </button>
          )}
        </>
      )}
      {edit && (
        <CardEditor
          key={edit.card.id + edit.card.v}
          {...edit}
          onClose={() => setEdit(undefined)}
          onSaved={() => {
            setEdit(undefined);
            void load();
          }}
          onCopy={(c) =>
            setEdit({
              card: {
                ...c,
                id: '',
                v: 1,
                published: false,
                review_status: 'needs_review',
              },
              isNew: true,
            })
          }
        />
      )}
    </>
  );
}

function CardEditor({
  card,
  isNew,
  onClose,
  onSaved,
  onCopy,
}: {
  card: CardRow;
  isNew: boolean;
  onClose: () => void;
  onSaved: () => void;
  onCopy: (c: CardRow) => void;
}) {
  const { call, say } = useAdmin();
  const [c, setC] = useState(card);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [history, setHistory] = useState(false);
  useUnsaved(dirty);
  const set = (p: Partial<CardRow>) => {
    setC((x) => ({ ...x, ...p }));
    setDirty(true);
  };
  const status = statusOf(card);
  async function save(then?: Status) {
    setBusy(true);
    setError('');
    try {
      const saved =
        dirty || isNew
          ? await call<CardRow>('save_flashcard', {
              card: { ...c, id: c.id || newId('card'), status: 'draft' },
              expected: isNew ? null : card.v,
            })
          : c;
      if (then && then !== status)
        await call('set_status', {
          entity: 'flashcard',
          ids: [saved.id],
          status: then,
        });
      say(
        then === 'published'
          ? 'Saved and published.'
          : then === 'draft'
            ? 'Unpublished.'
            : 'Flashcard saved.',
      );
      onSaved();
    } catch (e) {
      setError(reason(e));
      setBusy(false);
    }
  }
  const view: Flashcard = {
    ...(c as unknown as Flashcard),
    front: c.front || 'Front of the card',
    back: c.back || 'Back of the card',
    answers: c.answers ?? undefined,
    visual: (c.visual ?? undefined) as Flashcard['visual'],
    note: c.note ?? undefined,
  };
  return (
    <Modal
      title={isNew ? 'New flashcard' : 'Edit flashcard'}
      onClose={() => discard(dirty) && onClose()}
    >
      {error && (
        <p className="ca-alert" role="alert">
          {error}
        </p>
      )}
      <div className="ca-card">
        <div className="ca-grid">
          <PlaceFields
            value={c}
            onChange={({ topic, subtopic, spec }) =>
              set({ topic, subtopic, spec })
            }
          />
          <Select
            label="Card type"
            value={c.kind}
            options={Object.entries(CARD_KIND_LABEL)}
            onChange={(kind) => set({ kind })}
          />
          <Select
            label="Picture"
            none="None"
            value={c.visual ?? ''}
            options={[...VISUALS].map((v) => [
              v,
              v[0].toUpperCase() + v.slice(1).replace(/-/g, ' '),
            ])}
            onChange={(v) => set({ visual: v || null })}
          />
          <Area
            label="Front"
            value={c.front}
            onChange={(front) => set({ front })}
          />
          <Area
            label="Back"
            value={c.back}
            onChange={(back) => set({ back })}
          />
          <Lines
            label="Accepted typed answers"
            hint="One per line. Leave empty for flip-only cards."
            {...plain}
            value={c.answers ?? []}
            onChange={(a) => set({ answers: a.length ? a : null })}
          />
          <Text
            label="Memory hook"
            value={c.note ?? ''}
            onChange={(n) => set({ note: n || null })}
          />
        </div>
        <div>
          <p className="ca-muted">
            Student view. Select the card to turn it over.
          </p>
          <FlashCardView
            card={view}
            flipped={flipped}
            onFlip={() => setFlipped(!flipped)}
          />
        </div>
      </div>
      <div className="ca-actions">
        <button
          className="ep-btn primary"
          disabled={busy || (!dirty && !isNew)}
          onClick={() => void save()}
        >
          Save
        </button>
        {status === 'published' ? (
          <button
            className="ep-btn"
            disabled={busy}
            onClick={() => void save('draft')}
          >
            Unpublish
          </button>
        ) : (
          <button
            className="ep-btn"
            disabled={busy}
            onClick={() => void save('published')}
          >
            Save and publish
          </button>
        )}
        {!isNew && (
          <>
            <button
              className="ep-btn"
              onClick={() => discard(dirty) && onCopy(c)}
            >
              <Copy size={16} aria-hidden="true" /> Duplicate
            </button>
            <button className="ep-btn" onClick={() => setHistory(true)}>
              <HistoryIcon size={16} aria-hidden="true" /> History
            </button>
          </>
        )}
      </div>
      {history && (
        <HistoryPanel
          entity="flashcard"
          id={card.id}
          current={card.v}
          onClose={() => setHistory(false)}
          onRestored={onSaved}
        />
      )}
    </Modal>
  );
}
