// Flashcards: choose a deck from the specification hierarchy, study in
// Flip or Type-answer mode, rate each card (Again / Not sure / Got it) and
// review on a spaced schedule. Keyboard: Space or Enter flips, 1 2 3 rate,
// Left and Right move, B bookmarks.
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { LessonDrawer } from './Help';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Check,
  Layers,
  RotateCcw,
  Shuffle,
  X,
  BookOpen,
} from 'lucide-react';
import { topics, R050_SPEC } from '../bank';
import {
  CARD_KIND_LABEL,
  cardKey,
  type CardKind,
  type CardVisual,
  type Flashcard,
} from '../bank/flashcards';
import {
  RATING_LABEL,
  cardLevel,
  cardStats,
  deckCards,
  incorrectCards,
  queue,
  rate,
  stateOf,
  weakSpecs,
  type Rating,
} from '../flash';
import { matches } from '../answers';
import { toggle, type Store } from '../store';
import { Figure } from './Art';
import { ReadAloud } from './Reading';

import { units } from '../j277';
import { paperOnePoints } from '../bank/paperOne';
import { paperTwoPoints } from '../bank/paperTwo';
const deckPath = (cs: boolean) => cs ? '/examprep/spec/j277/flashcards' : '/examprep/flashcards';
const NUMBER = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
const pct = (x: number | null) =>
  x === null ? '–' : Math.round(x * 100) + '%';

type SetName = 'due' | 'all' | 'bookmarks' | 'incorrect';

export function FlashHome({ store, cs = false }: { store: Store; cs?: boolean }) {
  const st = store.state;
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const areas = cs ? units.map((u) => ({ id: u.code, code: u.code, title: u.title })) : topics.filter((t) => t.qualification === 'j836-r050');
  const [topic, setTopic] = useState(areas.find(a=>a.id===params.get('topic'))?.id ?? '');
  const [kinds, setKinds] = useState<CardKind[]>([]);
  const [mode, setMode] = useState<'flip' | 'type'>('flip');
  const [order, setOrder] = useState<'seq' | 'shuffle'>('seq');
  const [set, setSet] = useState<SetName>('due');
  const t = areas.find((x) => x.id === topic);
  const points = !t ? [] : cs ? [...paperOnePoints, ...paperTwoPoints].filter((p) => p.code.startsWith(t.code + '.')) : R050_SPEC.filter((p) => p.topic === t.code);
  const [spec, setSpec] = useState(() => points.find(p=>p.code===params.get('spec'))?.code ?? '');
  const deck = deckCards({
    topic: topic || undefined,
    spec: spec || undefined,
    kinds,
  });
  const usable = mode === 'type' ? deck.filter((c) => c.answers) : deck;
  const count = queue(st, usable, { set, shuffle: false }).length;
  const stats = cardStats(st);
  const weak = cs ? [] : weakSpecs(st);
  const wrong = incorrectCards(st);
  const start = (q: Record<string, string>) =>
    navigate(deckPath(cs) + '/study?' + new URLSearchParams(q));
  return (
    <section className="ep-p-page ep-fc-home">
      <header className="ep-p-head">
        <p className="ep-p-kicker">
          {(cs ? 'J277' : 'R050') + ' · all ' + NUMBER[areas.length] + ' topic areas'}
        </p>
        <h1>Flashcards</h1>
        <p>
          Learn the key terms, then test yourself. Cards you find hard come back
          sooner; cards you know come back later.
        </p>
      </header>
      <div className="ep-stats" aria-label="Your flashcard progress">
        <div className="ep-stat">
          <strong>
            {stats.studied}
            <small> / {stats.total}</small>
          </strong>
          <span>cards studied</span>
        </div>
        <div className="ep-stat">
          <strong>{stats.due}</strong>
          <span>due for review</span>
        </div>
        <div className="ep-stat">
          <strong>{stats.secure}</strong>
          <span>secure (recalled over spaced reviews)</span>
        </div>
        <div className="ep-stat">
          <strong>{pct(stats.confidence)}</strong>
          <span>your confidence (self-rated)</span>
        </div>
        <div className="ep-stat">
          <strong>{pct(stats.accuracy)}</strong>
          <span>typed answers correct ({stats.typed} typed)</span>
        </div>
      </div>

      {weak.length > 0 && (
        <section className="ep-fc-recs" aria-label="Recommended for you">
          <h2 className="ep-p-h2">Recommended from your question results</h2>
          <ul className="ep-p-list">
            {weak.slice(0, 3).map((w) => (
              <li key={w.spec}>
                <div className="ep-p-row ep-p-point">
                  <span className="ep-p-code">{w.spec}</span>
                  <span className="ep-p-main">
                    <strong>{w.title}</strong>
                    <span className="ep-p-meta">
                      {w.score} / {w.max} marks on your first try at {w.items}{' '}
                      questions
                    </span>
                  </span>
                  <span className="ep-row">
                    <button
                      className="ep-btn primary"
                      onClick={() =>
                        start({ spec: w.spec, set: 'all', mode: 'flip' })
                      }
                    >
                      Flashcards
                    </button>
                    <Link
                      className="ep-btn"
                      to={`/examprep/practice?course=${cs ? 'j277' : 'j836-r050'}&spec=${w.spec}`}
                    >
                      Practise questions
                    </Link>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="ep-panel ep-fc-builder" aria-label="Choose cards">
        <h2 className="ep-p-h2">Choose your cards</h2>
        <div className="ep-fc-grid">
          <label className="ep-field">
            <span>Topic area</span>
            <select
              className="ep-input"
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value);
                setSpec('');
              }}
            >
              <option value="">All topic areas</option>
              {areas
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.code} · {x.title}
                  </option>
                ))}
            </select>
          </label>
          <label className="ep-field">
            <span>Specification point</span>
            <select
              className="ep-input"
              value={spec}
              disabled={!t}
              onChange={(e) => setSpec(e.target.value)}
            >
              <option value="">
                {t ? 'All of ' + t.code : 'Choose a topic first'}
              </option>
              {points.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.code} · {p.title}
                </option>
              ))}
            </select>
          </label>
        </div>
        <fieldset className="ep-fc-kinds">
          <legend>Card types</legend>
          {((Object.keys(CARD_KIND_LABEL) as CardKind[]).filter(k=>deckCards({kinds:[k]}).length > 0)).map((k) => (
            <button
              key={k}
              type="button"
              className="ep-chip"
              aria-pressed={kinds.includes(k)}
              onClick={() =>
                setKinds((ks) =>
                  ks.includes(k) ? ks.filter((x) => x !== k) : [...ks, k],
                )
              }
            >
              {CARD_KIND_LABEL[k]}
            </button>
          ))}
          <span className="ep-muted small">
            {kinds.length ? '' : 'All types'}
          </span>
        </fieldset>
        <div className="ep-fc-grid">
          <fieldset className="ep-fc-opt">
            <legend>Mode</legend>
            <div className="ep-seg">
              <button
                aria-pressed={mode === 'flip'}
                onClick={() => setMode('flip')}
              >
                Flip
              </button>
              <button
                aria-pressed={mode === 'type'}
                onClick={() => setMode('type')}
              >
                Type the answer
              </button>
            </div>
          </fieldset>
          <fieldset className="ep-fc-opt">
            <legend>Order</legend>
            <div className="ep-seg">
              <button
                aria-pressed={order === 'seq'}
                onClick={() => setOrder('seq')}
              >
                In order
              </button>
              <button
                aria-pressed={order === 'shuffle'}
                onClick={() => setOrder('shuffle')}
              >
                <Shuffle size={14} aria-hidden="true" /> Shuffle
              </button>
            </div>
          </fieldset>
          <fieldset className="ep-fc-opt">
            <legend>Cards</legend>
            <div className="ep-seg">
              {(
                [
                  ['due', 'Due and new'],
                  ['all', 'All'],
                  ['bookmarks', 'Bookmarked'],
                  ['incorrect', 'Got wrong'],
                ] as [SetName, string][]
              ).map(([k, l]) => (
                <button
                  key={k}
                  aria-pressed={set === k}
                  onClick={() => setSet(k)}
                >
                  {l}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        {mode === 'type' && (
          <p className="ep-muted small">
            Type mode uses only cards with a short answer, such as a term or a
            symbol. Explanation cards are flip-only, because a short typed check
            cannot mark an explanation fairly.
          </p>
        )}
        <button
          className="ep-btn primary big"
          disabled={!count}
          onClick={() =>
            start({
              ...(topic ? { topic } : {}),
              ...(spec ? { spec } : {}),
              ...(kinds.length ? { kinds: kinds.join(',') } : {}),
              mode,
              order,
              set,
            })
          }
        >
          <Layers size={18} aria-hidden="true" /> Study {count}{' '}
          {count === 1 ? 'card' : 'cards'}
        </button>
        {wrong.length > 0 && set !== 'incorrect' && (
          <button
            className="ep-btn"
            onClick={() => start({ set: 'incorrect', mode: 'flip' })}
          >
            <RotateCcw size={16} aria-hidden="true" /> Revise {wrong.length}{' '}
            cards you got wrong
          </button>
        )}
      </section>

      <h2 className="ep-p-h2">Progress by topic</h2>
      <ul className="ep-p-list">
        {areas
          .map((x) => {
            const cards = deckCards({ topic: x.id });
            const lv = cards.map((c) => cardLevel(c, stateOf(st, c)));
            const secure = lv.filter((l) => l === 'secure').length;
            const learning = lv.filter((l) => l === 'learning').length;
            return (
              <li key={x.id}>
                <div className="ep-p-row ep-p-point">
                  <span className="ep-p-code">{x.code}</span>
                  <span className="ep-p-main">
                    <strong>{x.title}</strong>
                    <span className="ep-p-meta">
                      {cards.length} cards · {secure} secure · {learning}{' '}
                      learning · {cards.length - secure - learning} new
                    </span>
                    <span className="ep-fc-bar" aria-hidden="true">
                      <span
                        className="secure"
                        style={{ width: (secure / cards.length) * 100 + '%' }}
                      />
                      <span
                        className="learning"
                        style={{ width: (learning / cards.length) * 100 + '%' }}
                      />
                    </span>
                  </span>
                  <button
                    className="ep-btn"
                    onClick={() =>
                      start({ topic: x.id, set: 'due', mode: 'flip' })
                    }
                  >
                    Study
                  </button>
                </div>
              </li>
            );
          })}
      </ul>
      <p className="ep-footnote">
        Your flashcard progress is saved on this device for your account (or for
        this session if you are a visitor). Confidence is how you rated
        yourself; typed accuracy is what you showed. A card becomes secure only
        after correct recall on spaced reviews.
      </p>
    </section>
  );
}

export function FlashStudy({ store, cs = false }: { store: Store; cs?: boolean }) {
  const [params] = useSearchParams();
  // A new deck (new query string) starts a fresh session.
  return <Study cs={cs} key={params.toString()} store={store} />;
}

function Study({ store, cs = false }: { store: Store; cs?: boolean }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const mode = params.get('mode') === 'type' ? 'type' : 'flip';
  const set = (params.get('set') as SetName) ?? 'due';
  const [cards, setCards] = useState<Flashcard[]>(() => {
    const deck = deckCards({
      topic: params.get('topic') ?? undefined,
      spec: params.get('spec') ?? undefined,
      kinds: (params.get('kinds')?.split(',') as CardKind[]) ?? undefined,
    });
    return queue(
      store.state,
      mode === 'type' ? deck.filter((c) => c.answers) : deck,
      {
        set,
        shuffle: params.get('order') === 'shuffle',
      },
    );
  });
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [typed, setTyped] = useState('');
  const [checked, setChecked] = useState<boolean | null>(null);
  const [tally, setTally] = useState<Record<Rating, number>>({
    again: 0,
    unsure: 0,
    got: 0,
  });
  const [reading, setReading] = useState(false);
  const requeued = useRef(new Set<string>());
  const input = useRef<HTMLInputElement>(null);
  const done = i >= cards.length;
  const c = cards[i];
  const marked = !!c && !!store.state.cardMarks?.includes(c.id);

  useEffect(() => {
    setFlipped(false);
    setTyped('');
    setChecked(null);
    if (mode === 'type') input.current?.focus();
  }, [i, mode]);

  const check = () => {
    if (!c?.answers || !typed.trim()) return;
    setChecked(c.answers.some((a) => cs ? typed.trim().toLowerCase().replace(/\s+/g, ' ') === a.toLowerCase() : matches(typed, a)));
    setFlipped(true);
  };
  const doRate = (r: Rating) => {
    if (!c || !flipped) return;
    if (checked === false && r === 'got') return; // demonstrated wrong
    store.update((st) => ({
      ...st,
      cards: {
        ...st.cards,
        [cardKey(c)]: rate(st.cards?.[cardKey(c)], r, {
          typed: mode === 'type' ? checked : undefined,
        }),
      },
    }));
    setTally((t) => ({ ...t, [r]: t[r] + 1 }));
    // "Again" brings the card back once later in this session.
    if (r === 'again' && !requeued.current.has(c.id)) {
      requeued.current.add(c.id);
      setCards((cs) => [...cs, c]);
    }
    setI((n) => n + 1);
  };
  const bookmark = () =>
    c &&
    store.update((st) => ({
      ...st,
      cardMarks: toggle(st.cardMarks ?? [], c.id),
    }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (reading) return; // the lesson is open over the card
      const inField = (e.target as HTMLElement)?.tagName === 'INPUT';
      if (done) return;
      if (inField) {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (checked === null) check();
        }
        return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        if ((e.target as HTMLElement)?.tagName === 'BUTTON') return;
        e.preventDefault();
        if (mode === 'flip') setFlipped((f) => !f);
      } else if (e.key === '1') doRate('again');
      else if (e.key === '2') doRate('unsure');
      else if (e.key === '3') doRate('got');
      else if (e.key === 'ArrowRight')
        setI((n) => Math.min(cards.length, n + 1));
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1));
      else if (e.key.toLowerCase() === 'b') bookmark();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!cards.length)
    return (
      <div className="ep-empty">
        <h1>No cards to study</h1>
        <p>
          {set === 'due'
            ? 'Nothing is due right now. Choose All to keep going.'
            : 'No cards match this choice.'}
        </p>
        <Link className="ep-btn primary" to={deckPath(cs)}>
          Back to flashcards
        </Link>
      </div>
    );

  if (done) {
    const total = tally.again + tally.unsure + tally.got;
    return (
      <section className="ep-p-page ep-fc-done">
        <header className="ep-p-head">
          <p className="ep-p-kicker">Session complete</p>
          <h1>{total} cards reviewed</h1>
          <p>
            Got it: {tally.got} · Not sure: {tally.unsure} · Again:{' '}
            {tally.again}
          </p>
          <p className="ep-muted">
            Cards you rated Again come back in about 10 minutes; Not sure
            tomorrow; Got it in 1 to 30 days, longer each time.
          </p>
        </header>
        <div className="ep-row">
          <Link className="ep-btn primary" to={deckPath(cs)}>
            Back to flashcards
          </Link>
          <button className="ep-btn" onClick={() => navigate(0)}>
            <RotateCcw size={16} aria-hidden="true" /> Study again
          </button>
        </div>
      </section>
    );
  }

  const level = cardLevel(c, stateOf(store.state, c));
  const speak = flipped ? `${c.front}. Answer: ${c.back}` : c.front;
  return (
    <section className="ep-fc-study" aria-label="Flashcard study">
      <header className="ep-fc-top">
        <Link className="ep-btn ghost small" to={deckPath(cs)}>
          <X size={18} aria-hidden="true" /> Finish
        </Link>
        <div className="ep-player-title">
          <strong>
            Card {Math.min(i + 1, cards.length)} of {cards.length}
          </strong>
          <span>
            {c.spec} · {CARD_KIND_LABEL[c.kind]} ·{' '}
            {mode === 'type' ? 'Type the answer' : 'Flip'}
          </span>
        </div>
        <ReadAloud text={speak} />
        <button
          className={'ep-flag' + (marked ? ' on' : '')}
          aria-pressed={marked}
          onClick={bookmark}
        >
          {marked ? (
            <BookmarkCheck size={16} aria-hidden="true" />
          ) : (
            <Bookmark size={16} aria-hidden="true" />
          )}{' '}
          {marked ? 'Bookmarked' : 'Bookmark'}
        </button>
      </header>
      <div className="ep-progress-line" aria-hidden="true">
        <span style={{ width: `${(i / cards.length) * 100}%` }} />
      </div>
      <div className="ep-fc-stage">
        <FlashCardView
          card={c}
          flipped={flipped}
          onFlip={mode === 'flip' ? () => setFlipped((f) => !f) : undefined}
          result={checked}
        />
        <p className="ep-sr" aria-live="polite">
          {flipped ? `Answer: ${c.back}` : ''}
        </p>
        {mode === 'type' && (
          <div className="ep-fc-type">
            <label className="ep-field">
              <span>Your answer</span>
              <input
                ref={input}
                className={
                  'ep-input' +
                  (checked === true ? ' good' : checked === false ? ' bad' : '')
                }
                value={typed}
                disabled={checked !== null}
                maxLength={80}
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => setTyped(e.target.value)}
              />
            </label>
            {checked === null ? (
              <div className="ep-row">
                <button
                  className="ep-btn primary"
                  disabled={!typed.trim()}
                  onClick={check}
                >
                  <Check size={16} aria-hidden="true" /> Check
                </button>
                <button
                  className="ep-btn ghost"
                  onClick={() => {
                    setChecked(false);
                    setFlipped(true);
                  }}
                >
                  I don’t know
                </button>
              </div>
            ) : (
              <p
                className={'ep-fc-verdict ' + (checked ? 'good' : 'bad')}
                role="status"
              >
                {checked
                  ? 'Correct.'
                  : `Not quite. The answer is: ${c.answers![0]}.`}
              </p>
            )}
          </div>
        )}
        {flipped ? (
          <div
            className="ep-fc-rate"
            role="group"
            aria-label="How well did you know it?"
          >
            {(['again', 'unsure', 'got'] as Rating[]).map((r, n) => (
              <button
                key={r}
                className={'ep-btn ep-fc-' + r}
                disabled={checked === false && r === 'got'}
                onClick={() => doRate(r)}
              >
                <kbd>{n + 1}</kbd> {RATING_LABEL[r]}
              </button>
            ))}
          </div>
        ) : (
          mode === 'flip' && (
            <button className="ep-btn primary" onClick={() => setFlipped(true)}>
              Show answer <kbd>Space</kbd>
            </button>
          )
        )}
        <button type="button" className="ep-btn ghost small" onClick={() => setReading(true)}>
          <BookOpen size={16} aria-hidden="true" /> Read the lesson
        </button>
        {reading && (
          <LessonDrawer
            at={{ unit: c.qualification === 'j277' ? `j277-p${c.topic.slice(0, 1)}` : c.qualification, spec: c.spec, about: `${c.front} ${c.back}` }}
            back="Back to the card"
            onClose={() => setReading(false)}
          />
        )}
        <div className="ep-fc-nav">
          <button
            className="ep-btn ghost small"
            disabled={i === 0}
            onClick={() => setI((n) => Math.max(0, n - 1))}
          >
            <ArrowLeft size={16} aria-hidden="true" /> Previous
          </button>
          <span className="ep-muted small">
            {level === 'secure'
              ? 'Secure'
              : level === 'learning'
                ? 'Learning'
                : 'New card'}
          </span>
          <button
            className="ep-btn ghost small"
            onClick={() => setI((n) => Math.min(cards.length, n + 1))}
          >
            Skip <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
        <p className="ep-muted small ep-fc-keys">
          Keys: Space flip · 1 Again · 2 Not sure · 3 Got it · ← → move · B
          bookmark
        </p>
      </div>
    </section>
  );
}

/** One card with a flip animation. Reusable outside the study screen. */
export function FlashCardView({
  card,
  flipped,
  onFlip,
  result,
}: {
  card: Flashcard;
  flipped: boolean;
  onFlip?: () => void;
  result?: boolean | null;
}) {
  const Face = onFlip ? 'button' : 'div';
  return (
    <div className={'ep-fc-card' + (flipped ? ' flipped' : '')}>
      <Face
        className="ep-fc-inner"
        {...(onFlip
          ? {
              type: 'button' as const,
              onClick: onFlip,
              'aria-label': flipped ? 'Show the question' : 'Show the answer',
            }
          : {})}
      >
        <span className="ep-fc-face front" aria-hidden={flipped}>
          <span className="ep-fc-kind">{CARD_KIND_LABEL[card.kind]}</span>
          {card.visual && <CardArt visual={card.visual} />}
          <span className="ep-fc-text">{card.front}</span>
        </span>
        <span
          className={
            'ep-fc-face back' +
            (result === true ? ' good' : result === false ? ' bad' : '')
          }
          aria-hidden={!flipped}
        >
          <span className="ep-fc-kind">Answer</span>
          <span className="ep-fc-text">{card.back}</span>
          {card.note && <span className="ep-fc-note">{card.note}</span>}
        </span>
      </Face>
    </div>
  );
}

/** Small drawings of the DesignCraft symbols used on recognition cards. */
export function CardArt({ visual }: { visual: CardVisual }) {
  const s = {
    fill: 'var(--ep-card)',
    stroke: 'var(--ep-ink)',
    strokeWidth: 3,
  };
  const art: Partial<Record<CardVisual, JSX.Element>> = {
    'flow-terminator': (
      <rect x="20" y="30" width="160" height="60" rx="30" {...s} />
    ),
    'flow-process': <rect x="30" y="30" width="140" height="60" {...s} />,
    'flow-decision': <polygon points="100,15 175,60 100,105 25,60" {...s} />,
    'flow-io': <polygon points="50,30 180,30 150,90 20,90" {...s} />,
    'flow-arrow': (
      <g {...s}>
        <line x1="30" y1="60" x2="160" y2="60" />
        <polygon points="160,48 182,60 160,72" fill="var(--ep-ink)" />
      </g>
    ),
    'wire-image': (
      <g {...s}>
        <rect x="40" y="15" width="120" height="90" />
        <line x1="40" y1="15" x2="160" y2="105" />
        <line x1="160" y1="15" x2="40" y2="105" />
      </g>
    ),
    'wire-nav': (
      <g {...s}>
        <rect x="10" y="20" width="180" height="80" fill="none" />
        <rect x="10" y="20" width="180" height="22" fill="var(--ep-soft)" />
        {[30, 70, 110, 150].map((x) => (
          <line key={x} x1={x} y1="31" x2={x + 25} y2="31" />
        ))}
      </g>
    ),
    'wire-text': (
      <g {...s}>
        {[30, 50, 70, 90].map((y, n) => (
          <line key={y} x1="30" y1={y} x2={n === 3 ? 120 : 170} y2={y} />
        ))}
      </g>
    ),
    'wire-button': <rect x="50" y="40" width="100" height="40" rx="8" {...s} />,
    'mind-central': <MindArt hi="central" />,
    'mind-sub': <MindArt hi="sub" />,
  };
  const el = art[visual];
  if (!el)
    return (
      <span className="ep-fc-figure">
        <Figure name={visual as never} />
      </span>
    );
  return (
    <svg className="ep-fc-art" viewBox="0 0 200 120" aria-hidden="true">
      {el}
    </svg>
  );
}

function MindArt({ hi }: { hi: 'central' | 'sub' }) {
  const on = (x: boolean) => ({
    fill: x ? 'var(--ep-primary)' : 'var(--ep-card)',
    stroke: 'var(--ep-ink)',
    strokeWidth: 2.5,
  });
  return (
    <g>
      <g stroke="var(--ep-ink)" strokeWidth="2">
        <line x1="100" y1="60" x2="45" y2="30" />
        <line x1="100" y1="60" x2="155" y2="30" />
        <line x1="100" y1="60" x2="155" y2="92" />
        <line x1="45" y1="30" x2="15" y2="12" />
        <line x1="45" y1="30" x2="15" y2="52" />
      </g>
      <ellipse cx="100" cy="60" rx="30" ry="16" {...on(hi === 'central')} />
      <rect x="25" y="22" width="40" height="16" rx="6" {...on(false)} />
      <rect x="135" y="22" width="40" height="16" rx="6" {...on(false)} />
      <rect x="135" y="84" width="40" height="16" rx="6" {...on(false)} />
      <circle cx="15" cy="12" r="7" {...on(hi === 'sub')} />
      <circle cx="15" cy="52" r="7" {...on(hi === 'sub')} />
    </g>
  );
}
