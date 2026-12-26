// The focused question experience used by topic practice and mock papers.
// One question (or one part of a connected group) is shown at a time, with
// its scenario above it and a collapsible navigator beside it.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Flag,
  ListChecks,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import type { Context, Item, Outcome } from '../types';
import { contexts as bankContexts, getItem, getTopic } from '../bank';
import { formatLabel } from '../format';
import type { HelpKind } from '../quick/session';
import { LoadMessage, useQuestions } from '../content/load';
import { applySupport, type SupportLevel } from '../support';
import { termsIn } from '../content/learning';
import { ReadAloud, speakable } from './Reading';
import { answered, mark } from '../marking';
import { ResponseFor } from './Responses';
import { Feedback } from './Feedback';
import { Figure } from './Art';
import { HelpArea, useTerms } from './Help';
import { Seed } from './order';
import { TermInfo, TermsCtx } from './Terms';

export type Slot = {
  value: unknown;
  checked?: boolean;
  v?: number; // question version answered; absent: version 1
};

export type PlayerProps = {
  title: string;
  ids: string[];
  /** Fixed copies of the questions and scenarios (papers, previews). */
  items?: Item[];
  contexts?: Record<string, Context>;
  mode: 'practice' | 'exam';
  labels?: Record<string, string>; // question numbers, e.g. "10(a)"
  get: (id: string) => Slot | undefined;
  set: (id: string, slot: Slot) => void;
  onChecked?: (id: string, o: Outcome) => void; // practice: record evidence
  flags: string[];
  onFlag: (id: string) => void;
  reviewed?: string[];
  timer?: ReactNode;
  onExit: () => void;
  exitLabel?: string;
  finish?: ReactNode; // exam: submit button
  submitted?: boolean;
  start?: number;
  /** Scaffolding level (support.ts). Hints show in exam mode only with full support. */
  support?: SupportLevel;
  /** Worked example rows (topic practice only; they reduce the marks). */
  examples?: boolean;
  /** Copies to use in place of the bank's (the version that was asked). */
  swap?: Record<string, Item>;
  /** Called by the last button, in place of onExit. */
  onFinish?: () => void;
  onIndex?: (n: number) => void;
  /** Help beside the question. Off in exam mode unless a teacher allows it. */
  help?: boolean;
  onHelp?: (id: string, kind: HelpKind) => void;
  /** Mixes the answer options, the same way for as long as the seed is the same. */
  seed?: string;
  /** Looking back at answers that can no longer change. */
  review?: boolean;
  /** Something to say above the feedback. */
  note?: (id: string) => ReactNode;
};

export function Player(p: PlayerProps) {
  const [index, setIndex] = useState(() =>
    Math.max(0, Math.min(p.start ?? 0, p.ids.length - 1)),
  );
  // The question on screen and the next two, unless the caller has them all.
  const load = useQuestions(p.items ? [] : p.ids.slice(index, index + 3).filter((id) => !p.swap?.[id]));
  const items = useMemo(
    () =>
      p.ids
        .map((id) => p.swap?.[id] ?? (p.items ? p.items.find((i) => i.id === id) : getItem(id)))
        .filter((i): i is Item => !!i)
        .map((i) =>
          p.support
            ? applySupport(i, p.support, { examples: !!p.examples })
            : i,
        ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.ids, p.items, p.swap, p.support, p.examples, load.version],
  );
  const [nav, setNav] = useState(() => window.innerWidth >= 1100);
  const [scenarioOpen, setScenarioOpen] = useState(true);
  const main = useRef<HTMLElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const label = (it: Item, i: number) => p.labels?.[it.id] ?? String(i + 1);
  // Keep the current question visible in the navigator and let Escape
  // close the drawer on small screens.
  useEffect(() => {
    grid.current
      ?.querySelector<HTMLElement>('[aria-current="step"]')
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [index, nav]);
  useEffect(() => {
    if (!nav) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && window.innerWidth < 1100) setNav(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nav]);
  const item = items[index];
  const slot = item ? p.get(item.id) : undefined;
  const value = slot?.value;
  const exam = p.mode === 'exam';
  const showFeedback = p.review || (exam ? !!p.submitted : !!slot?.checked);
  const outcome = item && !item.stub && showFeedback ? mark(item, value) : null;
  useEffect(() => {
    main.current?.scrollTo?.({ top: 0 });
    main.current
      ?.querySelector<HTMLElement>('.ep-q-prompt')
      ?.focus({ preventScroll: true });
  }, [index, item?.stub]);
  const helping = !item?.stub && (p.help ?? !exam);
  const terms = useTerms(item, helping, showFeedback);
  const known = useMemo(
    () => ({ terms, onOpen: () => item && p.onHelp?.(item.id, 'terms') }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [terms, item?.id],
  );
  // A box closed for one organisation opens again for the next one.
  useEffect(() => setScenarioOpen(true), [item?.context]);
  if (!item) return <p role="status">No questions found.</p>;
  const topic = getTopic(item.topic);
  const format = item.stub ? '' : formatLabel(item);
  const contexts = p.contexts ?? bankContexts;
  const ctx = item.context ? contexts[item.context] : undefined;
  const hints = item.hints ?? (item.hint ? [item.hint] : []);
  const prevCtx = index > 0 ? items[index - 1].context : undefined;
  const number = label(item, index);
  const status = (it: Item) => {
    const s = p.get(it.id);
    if (p.review) return answered(it, s?.value) ? 'reviewed' : 'unanswered';
    if (p.reviewed?.includes(it.id) || (!exam && s?.checked)) return 'reviewed';
    return answered(it, s?.value) ? 'answered' : 'unanswered';
  };
  const unanswered = items.filter((it) => status(it) === 'unanswered').length;
  const change = (v: unknown) => !p.review && p.set(item.id, { value: v, checked: false });
  const check = () => {
    const o = mark(item, value);
    p.set(item.id, { value, checked: true });
    p.onChecked?.(item.id, o);
  };
  // Self-assessment or a confirmed short answer updates the stored response
  // and re-records the evidence, without unlocking the answer.
  const amend = (v: unknown) => {
    if (p.review) return;
    p.set(item.id, { value: v, checked: true });
    p.onChecked?.(item.id, mark(item, v));
  };
  const go = (n: number) => {
    const next = Math.max(0, Math.min(items.length - 1, n));
    setIndex(next);
    p.onIndex?.(next);
  };
  const canCheck = !item.stub && answered(item, value);
  return (
    <div className={'ep-player' + (nav ? ' nav-open' : '')}>
      <header className="ep-player-bar">
        <button className="ep-btn ghost small" onClick={p.onExit}>
          <X size={18} aria-hidden="true" /> {p.exitLabel ?? 'Exit'}
        </button>
        <div className="ep-player-title">
          <strong>{p.title}</strong>
          <span>
            Question {index + 1} of {items.length}
            {exam && !p.submitted && ` · ${unanswered} unanswered`}
          </span>
        </div>
        {p.timer}
        <button
          className="ep-btn ghost small ep-nav-toggle"
          onClick={() => setNav(!nav)}
          aria-expanded={nav}
          aria-controls="ep-navigator"
        >
          {nav ? (
            <PanelLeftClose size={18} aria-hidden="true" />
          ) : (
            <PanelLeftOpen size={18} aria-hidden="true" />
          )}
          <span>Questions</span>
        </button>
      </header>
      <div className="ep-progress-line" aria-hidden="true">
        <span style={{ width: `${((index + 1) / items.length) * 100}%` }} />
      </div>
      <div className="ep-player-body">
        <nav
          id="ep-navigator"
          className="ep-navigator"
          aria-label="Question navigator"
          hidden={!nav}
        >
          <p className="ep-nav-head">
            Questions{' '}
            <small>
              {items.length - unanswered} of {items.length} answered
            </small>
          </p>
          <div className="ep-nav-grid" ref={grid}>
            {items.map((it, i) => {
              const st = status(it);
              const flagged = p.flags.includes(it.id);
              return (
                <button
                  key={it.id}
                  className={
                    'ep-nav-q ' +
                    st +
                    (i === index ? ' current' : '') +
                    (flagged ? ' flagged' : '') +
                    (label(it, i).length > 5 ? ' wide' : '')
                  }
                  aria-current={i === index ? 'step' : undefined}
                  aria-label={`Question ${label(it, i)}, ${st}${flagged ? ', flagged' : ''}`}
                  onClick={() => {
                    go(i);
                    if (window.innerWidth < 1100) setNav(false);
                  }}
                >
                  {label(it, i)}
                  {flagged && (
                    <Flag
                      size={10}
                      className="ep-nav-flag"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
          <ul className="ep-nav-key">
            <li>
              <span className="ep-key unanswered" />
              Unanswered
            </li>
            <li>
              <span className="ep-key answered" />
              Answered
            </li>
            <li>
              <span className="ep-key reviewed">✓</span>Reviewed
            </li>
            <li>
              <span className="ep-key flagged" />
              Flagged
            </li>
            <li>
              <span className="ep-key current" />
              Current question
            </li>
          </ul>
          {p.finish}
        </nav>
        {nav && (
          <button
            className="ep-nav-scrim"
            aria-label="Close question navigator"
            onClick={() => setNav(false)}
          />
        )}
        <main className="ep-player-main" ref={main}>
          {item.stub && <LoadMessage state={load.state} retry={load.retry} />}
          {!item.stub && ctx && (
            <section
              className={'ep-scenario' + (scenarioOpen ? '' : ' closed')}
              aria-label="Scenario"
            >
              <button
                className="ep-scenario-head"
                onClick={() => setScenarioOpen(!scenarioOpen)}
                aria-expanded={scenarioOpen}
              >
                <span className="ep-overline">Scenario</span>
                <strong>{ctx.title}</strong>
                {ctx.id !== prevCtx && !scenarioOpen && (
                  <span className="ep-new">New</span>
                )}
                <ChevronDown size={18} aria-hidden="true" />
              </button>
              {scenarioOpen && (
                <div className="ep-scenario-body">
                  <ReadAloud
                    text={speakable(ctx.paragraphs)}
                    label="Read the scenario aloud"
                  />
                  {ctx.paragraphs.map((t) => (
                    <p key={t}>{t}</p>
                  ))}
                  {ctx.facts && (
                    <dl className="ep-facts">
                      {ctx.facts.map(([k, d]) => (
                        <div key={k}>
                          <dt>{k}</dt>
                          <dd>{d}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              )}
            </section>
          )}
          {!item.stub && <TermsCtx.Provider value={known}><Seed.Provider value={p.seed ?? ''}><article
            className="ep-question"
            style={{ '--topic': topic?.colour } as React.CSSProperties}
          >
            <div className="ep-q-meta">
              {item.spec && (
                <span className="ep-pill topic">
                  {topic?.code} · {item.spec}
                </span>
              )}
              {!exam && format && (
                <span className="ep-pill quiet">{format}</span>
              )}
              {!exam && item.section && (
                <span className="ep-pill quiet">Section {item.section}</span>
              )}
              <ReadAloud
                text={speakable([
                  item.prompt,
                  item.kind === 'choice' || item.kind === 'multi'
                    ? item.options.join('. ')
                    : undefined,
                ])}
              />
              {!p.review && <button
                className={'ep-flag' + (p.flags.includes(item.id) ? ' on' : '')}
                aria-pressed={p.flags.includes(item.id)}
                onClick={() => p.onFlag(item.id)}
              >
                <Flag size={16} aria-hidden="true" />{' '}
                {p.flags.includes(item.id) ? 'Flagged' : 'Flag'}
              </button>}
            </div>
            <div className="ep-q-line">
              <span className="ep-q-number" aria-hidden="true">
                {number}
              </span>
              <h2 className="ep-q-prompt" tabIndex={-1}>
                <span className="ep-sr">Question {number}. </span>
                {item.prompt}
                {[...new Set(termsIn(item.prompt, terms))].slice(0, 3).map((t) => <TermInfo key={t.id} term={t} />)}
              </h2>
              <span className="ep-q-marks">
                [{item.marks}]
                <span className="ep-sr">
                  {' '}
                  {item.marks === 1 ? 'mark' : 'marks'}
                </span>
              </span>
            </div>
            {item.figure && item.kind !== 'label' && (
              <div className="ep-figure-box">
                <Figure name={item.figure} />
              </div>
            )}
            {item.images?.map((img) => (
              <div className="ep-figure-box" key={img.src}>
                <img className="ep-q-image" src={img.src} alt={img.alt} />
              </div>
            ))}
            {(helping || p.support === 'full') && (
              <HelpArea
                key={item.id}
                item={item}
                busy={p.ids}
                terms={terms}
                hints={hints}
                after={showFeedback}
                only={helping ? undefined : 'hints'}
                onHelp={(k) => p.onHelp?.(item.id, k)}
              />
            )}
            <ResponseFor
              item={item}
              value={value}
              onChange={change}
              locked={showFeedback}
              reveal={showFeedback && !!outcome && !outcome.pending}
            />
            {p.note?.(item.id)}
            {outcome && (
              <Feedback
                item={item}
                outcome={outcome}
                value={value}
                onChange={amend}
                onRetry={
                  exam || p.review
                    ? undefined
                    : () => p.set(item.id, { value, checked: false })
                }
              />
            )}
          </article></Seed.Provider></TermsCtx.Provider>}
        </main>
      </div>
      <footer className="ep-player-foot">
        <button
          className="ep-btn"
          onClick={() => go(index - 1)}
          disabled={index === 0}
        >
          <ArrowLeft size={18} aria-hidden="true" /> <span>Previous</span>
        </button>
        {!exam && !p.review && !item.stub && !showFeedback && (
          <button
            className="ep-btn primary"
            onClick={check}
            disabled={!canCheck}
          >
            <Check size={18} aria-hidden="true" />{' '}
            {item.kind === 'written' || item.kind === 'practical'
              ? 'Submit for marking'
              : 'Check answer'}
          </button>
        )}
        {exam && !p.submitted && (
          <span className="ep-saved" aria-live="polite">
            {canCheck ? 'Answer saved' : 'Not answered yet'}
          </span>
        )}
        {index < items.length - 1 ? (
          <button className="ep-btn" onClick={() => go(index + 1)}>
            <span>Next</span> <ArrowRight size={18} aria-hidden="true" />
          </button>
        ) : exam && !p.submitted ? (
          p.finish
        ) : (
          <button className="ep-btn" onClick={p.onFinish ?? p.onExit}>
            <ListChecks size={18} aria-hidden="true" /> <span>Finish</span>
          </button>
        )}
      </footer>
    </div>
  );
}
