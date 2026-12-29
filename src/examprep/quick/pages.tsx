// Quick Marks: choose a test, answer it, see how it went, look back.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, CircleDashed, CircleHelp, Clock, History, Home, Layers, LifeBuoy,
  ListChecks, Play, Printer, RotateCcw, Shuffle, Sparkles, Target, XCircle, Zap,
} from 'lucide-react';
import { home, teacher, useLearning } from '../../learning/session';
import { addLoaded, findItems, getItem, getTopic, openAccess, qualifications, specPoints, topicsOf, unitOfPoint } from '../bank';
import { fetchQuestions, LIMITED, OFFLINE, useMember } from '../content/load';
import { formatLabel } from '../format';
import { attemptsFor, csPath } from '../j277';
import { marksItself } from '../marking';
import { recordAttempt, type Store } from '../store';
import type { Item, Outcome } from '../types';
import './quick.css';
import { LessonDrawer } from '../ui/Help';
import { lessonPath, libraryRoot } from '../../lessons/pages';
import { Player } from '../ui/Player';
import { SupportPicker } from '../ui/Specs';
import {
  addHelp, answer, choose, clock, covered, DEFAULT_SIZE, finish, flag, HELP_LABEL, isAnswered, isMarked, percent, results, revise, similar, SIZES,
  start, STATE_LABEL, stateOf, subtopicName, titleOf, unmarked,
  type HelpKind, type QuickFilters, type QuickSession, type Source, type State, type Tally,
} from './session';
import { askedVersions, type QuickStore } from './store';

type Props = { store: Store; quick: QuickStore };
const R050 = 'j836-r050';
const newId = () => crypto.randomUUID?.() ?? `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
export const day = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Every question that marks itself and that this learner may open. */
export function usePool(course: string) {
  const member = useMember();
  return useMemo(() => findItems({ qualification: course }).filter((i) => marksItself(i) && (member || i.sample)), [course, member]);
}
function useBegin({ quick }: Props) {
  const navigate = useNavigate();
  return useCallback((ids: string[], o: { course: string; title: string; filters: QuickFilters; from?: string }, seed = newId()) => {
    const s = start(ids, { id: seed, ...o });
    quick.save(s);
    navigate(`/examprep/quick/${s.id}`);
  }, [navigate, quick]);
}

// --------------------------------------------------------------- setting up

const CHOICES: { id: Source; name: string; about: string }[] = [
  { id: 'mixed', name: 'Mixed topics', about: 'A bit of everything' },
  { id: 'topic', name: 'One topic', about: 'A whole topic area' },
  { id: 'spec', name: 'One specification point', about: 'For example 1.1 or 3.5.2' },
  { id: 'incorrect', name: 'Questions I got wrong', about: 'Ones with marks still to win' },
  { id: 'unseen', name: 'New to me', about: 'Ones I have not tried' },
];

/** Past tests sit on the progress page of the course. */
const pastTests = (course?: string) => (course === 'j277' ? csPath + '?view=progress#quick' : '/examprep/progress#quick');
const cardsFor = (course: string, spec: string) => `${course === 'j277' ? csPath : '/examprep'}/flashcards/study?spec=${spec}&set=all&mode=flip`;
export function QuickSetup({ store, quick }: Props) {
  const [params] = useSearchParams();
  const begin = useBegin({ store, quick });
  const navigate = useNavigate();
  const member = useMember();
  const asked = params.get('topic') ?? undefined;
  const course = params.get('course') ?? (asked ? getTopic(asked)?.qualification : undefined) ?? R050;
  const pool = usePool(course);
  const points = specPoints(course);
  const topics = topicsOf(course);
  const [source, setSource] = useState<Source>(params.get('spec') ? 'spec' : asked ? 'topic' : 'mixed');
  const [topic, setTopic] = useState(asked ?? topics[0]?.id ?? '');
  const [spec, setSpec] = useState(params.get('spec') ?? points[0]?.code ?? '');
  const [size, setSize] = useState<QuickFilters['size']>(DEFAULT_SIZE);
  const seed = useRef(newId());
  const filters: QuickFilters = { source, size, ...(source === 'topic' ? { topic } : {}), ...(source === 'spec' ? { spec } : {}) };
  const attempts = attemptsFor(course, store.state);
  const available = covered(pool, attempts, filters).length;
  const n = size === 'all' ? available : Math.min(size, available);
  const { user } = useLearning();
  const parentCode = points.find(p=>p.code===spec)?.topic;
  const parentTopic = topics.find(t=>t.code===parentCode);
  const toRead = source === 'spec' ? spec : source === 'topic' ? points.find((p) => p.topic === topics.find((t) => t.id === topic)?.code)?.code : undefined;
  const open = quick.list.filter((s) => s.status === 'open' && s.course === course);
  const go = () => {
    const ids = choose({ pool, attempts, filters, seed: seed.current });
    if (ids.length) begin(ids, { course, title: titleOf(filters, course), filters }, seed.current);
  };
  const count = (f: Partial<QuickFilters>) => covered(pool, attempts, { source: 'mixed', size: 'all', ...f }).length;
  return (
    <section className="ep-p-page ep-qm-setup">
      <Link className="ep-p-back" to={`/examprep/spec/${course}`}><ArrowLeft size={18} aria-hidden="true" /> {qualifications.find((q) => q.id === course)?.title ?? 'Back'}</Link>
      <header className="ep-p-head">
        <h1>Quick Marks</h1>
        <p>Questions that are marked as soon as you answer. Your results are kept so you can see how you improve.</p>
      </header>
      {open.length > 0 && (
        <section className="ep-qm-open" aria-labelledby="ep-qm-open">
          <h2 id="ep-qm-open" className="ep-p-h2">Carry on</h2>
          {open.slice(0, 3).map((s) => (
            <Link key={s.id} className="ep-p-row" to={`/examprep/quick/${s.id}`}>
              <span className="ep-p-code"><Play size={20} aria-hidden="true" /></span>
              <span className="ep-p-main"><strong>{s.title}</strong><span className="ep-p-meta">{s.done} of {s.total} answered · started {day(s.startedAt)}</span></span>
              <ArrowRight className="ep-p-go" size={22} aria-hidden="true" />
            </Link>
          ))}
        </section>
      )}
      <form onSubmit={(e) => { e.preventDefault(); go(); }}>
        <fieldset className="ep-qm-pick">
          <legend>What do you want to practise?</legend>
          <div className="ep-qm-choices">
            {CHOICES.map((c) => (
              <label key={c.id} className={source === c.id ? 'on' : ''}>
                <input type="radio" name="source" checked={source === c.id} onChange={() => setSource(c.id)} />
                <span><strong>{c.name}</strong><small>{c.about}</small></span>
              </label>
            ))}
          </div>
          {source === 'topic' && (
            <label className="ep-qm-select">Topic
              <select className="ep-input" value={topic} onChange={(e) => setTopic(e.target.value)}>
                {topics.map((t) => <option key={t.id} value={t.id}>{t.code} {t.title} ({count({ topic: t.id })})</option>)}
              </select>
            </label>
          )}
          {source === 'spec' && (
            <label className="ep-qm-select">Specification point
              <select className="ep-input" value={spec} onChange={(e) => setSpec(e.target.value)}>
                {points.map((p) => <option key={p.code} value={p.code}>{p.code} {p.title} ({count({ spec: p.code })})</option>)}
              </select>
            </label>
          )}
          {source !== 'mixed' && toRead && <p><Link to={lessonPath({ unit: unitOfPoint(course, toRead), spec: toRead }, libraryRoot(user))}><BookOpen size={16} aria-hidden="true" /> Read the lesson first</Link></p>}
        </fieldset>
        <fieldset className="ep-qm-pick">
          <legend>How many questions?</legend>
          <div className="ep-seg wide">
            {SIZES.map((x) => <button key={x} type="button" aria-pressed={size === x} onClick={() => setSize(x)}>{x === 'all' ? 'All' : x}</button>)}
          </div>
          <p className="ep-muted" aria-live="polite">
            {available === 0
              ? source === 'incorrect' ? 'Nothing here yet. Questions you drop marks on collect here.' : source === 'unseen' ? 'You have tried every question here. Well done.' : 'There are no questions here yet.'
              : n < (size === 'all' ? available : size) ? `There are ${available} questions here, so your test will have ${n}.` : `${available} questions to choose from.`}
            {n > 150 && !openAccess && ' You can open 150 different questions a day. A longer test can be finished another day.'}
          </p>
        </fieldset>
        {!available && source==='spec' && parentTopic && count({topic:parentTopic.id})>0 &&
          <button type="button" className="ep-btn" onClick={()=>{setSource('topic'); setTopic(parentTopic.id);}}>
            Practise the whole topic · {parentTopic.title} ({count({topic:parentTopic.id})} questions)
          </button>}
        <SupportPicker store={store} />
        <button className="ep-btn primary big" disabled={!n}><Zap size={20} aria-hidden="true" /> Start {n > 0 && `${n} ${n === 1 ? 'question' : 'questions'}`}</button>
        {teacher(user) && n > 0 && <button type="button" className="ep-btn" onClick={() => navigate('/teacher/papers/questions?' + new URLSearchParams({ type: 'quiz', title: titleOf(filters, course), ids: choose({ pool, attempts, filters, seed: seed.current }).slice(0, 100).join(',') }))}><Printer size={18} aria-hidden="true" /> Print this test</button>}
      </form>
      {!member && <p className="ep-note">{openAccess ? 'You do not need an account. Your results are cleared when you close the browser. ' : 'You are using the free sample. '}<Link to="/login">Sign in</Link> {openAccess ? 'to keep them.' : 'for every question, and to keep your results.'}</p>}
      <p><Link className="ep-btn ghost" to={pastTests(course)}><History size={18} aria-hidden="true" /> Past tests and progress</Link></p>
    </section>
  );
}

// ---------------------------------------------------------------- answering

/** Reading the page counts. Leaving it open does not. */
const IDLE = 180_000;

export function QuickPlay({ store, quick }: Props) {
  const { id = '' } = useParams();
  const saved = quick.get(id);
  if (!saved) return <Missing synced={quick.synced} />;
  if (saved.status === 'finished') return <Navigate replace to={`/examprep/quick/${id}/results`} />;
  return <Playing key={id} first={saved} store={store} quick={quick} />;
}

function Playing({ first, store, quick }: Props & { first: QuickSession }) {
  const navigate = useNavigate();
  const { client } = useLearning();
  const [s, setS] = useState(first);
  const now = useRef(s);
  const clockOn = useRef(0);
  const checked = useRef<unknown>();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const level = store.state.settings.practiceSupport ?? 'reduced';
  // Quick Marks keeps the word banks a question needs to mark itself fairly.
  const support = level === 'none' ? 'reduced' : level;
  const { save } = quick;

  const put = useCallback((next: QuickSession) => {
    const s = { ...next, seconds: next.seconds + clockOn.current };
    clockOn.current = 0;
    now.current = s;
    setS(s);
    save(s);
  }, [save]);
  useEffect(() => {
    let last = Date.now();
    const seen = () => { last = Date.now(); };
    const events = ['pointerdown', 'pointermove', 'keydown', 'scroll'] as const;
    events.forEach((e) => window.addEventListener(e, seen, { passive: true, capture: true }));
    const t = setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - last < IDLE) clockOn.current++;
    }, 1000);
    // Keep the time when the page closes or the learner leaves.
    const keep = () => {
      if (clockOn.current && now.current.status === 'open') {
        now.current = { ...now.current, seconds: now.current.seconds + clockOn.current };
        clockOn.current = 0;
        save(now.current);
      }
    };
    window.addEventListener('pagehide', keep);
    return () => {
      clearInterval(t);
      events.forEach((e) => window.removeEventListener(e, seen, { capture: true }));
      window.removeEventListener('pagehide', keep);
      keep();
    };
  }, [save]);

  const ids = useMemo(() => first.questions.map((q) => q.id), [first]);
  const of = (id: string) => s.questions.find((q) => q.id === id);
  const blank = s.questions.filter((q) => !isAnswered(q));
  const done = async () => {
    setBusy(true);
    setProblem('');
    try {
      const wait = unmarked(now.current).map((q) => q.id);
      const missing = wait.filter((id) => getItem(id)?.stub);
      if (missing.length) {
        const r = await fetchQuestions(client, missing);
        addLoaded(r.items, Object.values(r.contexts));
        if (missing.some((id) => getItem(id)?.stub)) throw new Error(r.limited ? LIMITED : OFFLINE);
      }
      const end = finish(now.current, new Map(wait.flatMap((id) => { const i = getItem(id); return i ? [[id, i] as const] : []; })));
      // These also count towards ordinary ExamPrep progress.
      store.update((st) => end.questions.filter((q) => wait.includes(q.id) && isMarked(q)).reduce(
        (all, q) => recordAttempt(all, q.id, { score: q.score!, max: q.max, auto: true, lines: [], tags: [], source: 'auto' }, 'practice', support), st));
      put(end);
      navigate(`/examprep/quick/${s.id}/results`, { replace: true });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : OFFLINE);
      setBusy(false);
      setAsking(true);
    }
  };
  const ask = () => (blank.length ? setAsking(true) : void done());
  return (
    <>
      {quick.problem && <p className="ep-alert ep-banner" role="alert">{quick.problem}</p>}
      <Player
        title={`Quick Marks · ${s.title}`}
        ids={ids}
        mode="practice"
        support={support}
        seed={s.id}
        start={s.index}
        onIndex={(index) => put({ ...now.current, index })}
        get={(id) => {
          const q = of(id);
          if (!q) return undefined;
          return q.again ? { ...q.again, v: q.v } : { value: q.value, checked: isMarked(q), v: q.v };
        }}
        set={(id, slot) => {
          // A checked answer is saved with its mark, just below.
          if (slot.checked) checked.current = slot.value;
          else put(answer(now.current, id, slot.value, false));
        }}
        onChecked={(id, o: Outcome) => {
          put(answer(now.current, id, checked.current, true, o.score, o.max));
          store.update((st) => recordAttempt(st, id, o, 'practice', support));
        }}
        onHelp={(id, kind: HelpKind) => put(addHelp(now.current, id, kind))}
        flags={s.questions.filter((q) => q.flag).map((q) => q.id)}
        onFlag={(id) => put(flag(now.current, id))}
        note={(id) => {
          const q = of(id);
          return q?.again ? <p className="ep-note">Your first answer counts for this test: {q.score} out of {q.max}. This go is for practice.</p> : null;
        }}
        onExit={() => navigate(`/examprep/quick?course=${s.course}`)}
        exitLabel="Save and exit"
        onFinish={ask}
        finish={<button className="ep-btn primary block" disabled={busy} onClick={ask}><ListChecks size={18} aria-hidden="true" /> Finish test</button>}
      />
      {asking && (
        <Ask onClose={() => setAsking(false)}>
          <h2>Finish this test?</h2>
          {blank.length > 0 && <p>{blank.length === 1 ? '1 question has no answer' : `${blank.length} questions have no answer`}. Unanswered questions score no marks.</p>}
          {problem && <p role="alert" className="ep-alert">{problem}</p>}
          <div className="ep-qm-row">
            <button className="ep-btn" autoFocus onClick={() => setAsking(false)}>Keep going</button>
            <button className="ep-btn primary" disabled={busy} onClick={() => void done()}>{busy ? 'Marking…' : 'Finish and see results'}</button>
          </div>
        </Ask>
      )}
    </>
  );
}
function Ask({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (d.showModal) d.showModal();
    else d.setAttribute('open', '');
  }, []);
  return <dialog ref={ref} className="ep-ask" aria-label="Finish this test" onCancel={(e) => { e.preventDefault(); onClose(); }}>{children}</dialog>;
}
function Missing({ synced }: { synced: boolean }) {
  return (
    <div className="ep-empty">
      <h1>This test is not here</h1>
      <p>{synced ? 'It may still be loading from your account. Check your past tests in a moment.' : 'It may have been taken on another computer. Sign in to see tests from everywhere.'}</p>
      <div className="ep-qm-row"><Link className="ep-btn primary" to="/examprep/quick">New Quick Marks test</Link><Link className="ep-btn" to="/examprep/progress#quick">Past tests</Link></div>
    </div>
  );
}

// ------------------------------------------------------------------ results

const ICON: Record<State, JSX.Element> = {
  full: <CheckCircle2 aria-hidden="true" />, part: <CircleHelp aria-hidden="true" />, wrong: <XCircle aria-hidden="true" />, blank: <CircleDashed aria-hidden="true" />,
};
const said = (n: number) => (n >= 90 ? 'Excellent work' : n >= 70 ? 'Great work' : n >= 50 ? 'Good progress' : n >= 25 ? 'A useful start' : 'Now you know what to revise');

export function QuickResults(props: Props) {
  const { id = '' } = useParams();
  const s = props.quick.get(id);
  if (!s) return <Missing synced={props.quick.synced} />;
  if (s.status === 'open') return <Navigate replace to={`/examprep/quick/${id}`} />;
  return <Finished key={id} s={s} {...props} />;
}

function Finished({ s, store, quick }: Props & { s: QuickSession }) {
  const { user, visitor } = useLearning();
  const begin = useBegin({ store, quick });
  const pool = usePool(s.course);
  const r = useMemo(() => results(s), [s]);
  const next = revise(r);
  const missed = s.questions.filter((q) => (q.score ?? 0) < q.max);
  const usable = (id: string) => pool.some((i) => i.id === id);
  const [picked, setPicked] = useState(() => new Set(missed.filter((q) => usable(q.id)).map((q) => q.id)));
  const [reading, setReading] = useState<Item>();
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => head.current?.focus({ preventScroll: true }), []);
  const again = (ids: string[], title: string) => begin(ids, { course: s.course, title, filters: { source: 'chosen', size: ids.length }, from: s.id });
  const near = useMemo(() => similar(s, pool, attemptsFor(s.course, store.state), s.id + ':near'), [s, pool, store.state]);
  const mistakes = missed.map((q) => q.id).filter(usable);
  const read = (point: string) => {
    const q = missed.find((x) => x.spec === point) ?? s.questions.find((x) => x.spec === point);
    const item = q && getItem(q.id);
    if (item) setReading(item);
  };
  return (
    <section className="ep-qm-results">
      <header className="ep-qm-hero">
        <div className="ep-qm-ring" role="img" aria-label={`${r.percent}% of the marks`} style={{ '--p': r.percent } as React.CSSProperties}>
          <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" /><circle className="on" cx="60" cy="60" r="52" pathLength={100} transform="rotate(-90 60 60)" /></svg>
          <strong>{r.percent}%</strong>
        </div>
        <div>
          <p className="ep-overline">Quick Marks · {s.title}</p>
          <h1 ref={head} tabIndex={-1}>{said(r.percent)}</h1>
          <p className="ep-qm-score"><strong>{r.score}</strong> out of <strong>{r.max}</strong> marks</p>
          <p className="ep-muted">{r.full} of {r.total} questions fully correct ({r.questionPercent}%). The percentage in the ring is marks, so partly correct answers count.</p>
        </div>
      </header>

      <dl className="ep-qm-stats">
        <Stat tone="full" icon={ICON.full} n={r.full} name="Fully correct" />
        <Stat tone="part" icon={ICON.part} n={r.part} name="Partly correct" />
        <Stat tone="wrong" icon={ICON.wrong} n={r.wrong} name="Incorrect" />
        <Stat tone="blank" icon={ICON.blank} n={r.blank} name="Not answered" />
        <Stat icon={<ListChecks aria-hidden="true" />} n={r.total} name="Questions" />
        <Stat icon={<Clock aria-hidden="true" />} n={clock(s.seconds)} name="Time taken" />
        <Stat icon={<LifeBuoy aria-hidden="true" />} n={r.assisted} name="Answered with help" />
      </dl>

      <div className="ep-qm-actions">
        <Link className="ep-btn primary" to={`/examprep/quick/${s.id}/review`}><Check size={18} aria-hidden="true" /> Review all answers</Link>
        {missed.length > 0 && <Link className="ep-btn" to={`/examprep/quick/${s.id}/review?show=missed`}><XCircle size={18} aria-hidden="true" /> Review incorrect answers</Link>}
        {mistakes.length > 0 && <button className="ep-btn" onClick={() => again(mistakes, `Retry: ${s.title}`)}><RotateCcw size={18} aria-hidden="true" /> Retry mistakes</button>}
        {near.length > 0 && <button className="ep-btn" onClick={() => again(near, `Similar to: ${s.title}`)}><Shuffle size={18} aria-hidden="true" /> Attempt similar questions</button>}
      </div>

      <section aria-labelledby="qm-next" className="ep-panel ep-qm-next">
        <h2 id="qm-next"><Target size={20} aria-hidden="true" /> What to revise next</h2>
        {next.length ? (
          <ol>
            {next.map((t) => (
              <li key={t.key}>
                <span><strong>{t.label}</strong><small>{t.score} of {t.max} marks</small></span>
                <span className="ep-qm-row">
                  <button className="ep-btn small" onClick={() => read(t.key)}><BookOpen size={16} aria-hidden="true" /> Read the lesson<span className="ep-sr"> on {t.label}</span></button>
                  <Link className="ep-btn small" to={cardsFor(s.course, t.key)}><Layers size={16} aria-hidden="true" /> Flashcards<span className="ep-sr"> on {t.label}</span></Link>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p><Sparkles size={18} aria-hidden="true" /> Full marks. Try a different topic, or a longer test.</p>
        )}
      </section>

      <div className="ep-two">
        <section className="ep-panel" aria-labelledby="qm-topics"><h2 id="qm-topics">Marks by topic</h2><Bars rows={r.topics} /></section>
        <section className="ep-panel" aria-labelledby="qm-subs"><h2 id="qm-subs">Marks by subtopic</h2><Bars rows={r.subtopics} /></section>
      </div>

      <section className="ep-panel" aria-labelledby="qm-list">
        <h2 id="qm-list">Every question</h2>
        <p className="ep-muted">Tick the ones you want to try again. This test keeps its result.</p>
        <ul className="ep-qm-list">
          {s.questions.map((q, i) => {
            const st = stateOf(q);
            const item = getItem(q.id);
            const name = item && !item.stub ? item.prompt : `${item ? formatLabel(item) + ' · ' : ''}${subtopicName(q)}`;
            return (
              <li key={q.id} className={st}>
                <input type="checkbox" aria-label={`Try question ${i + 1} again`} disabled={!usable(q.id)} checked={picked.has(q.id)}
                  onChange={(e) => setPicked((p) => { const n = new Set(p); if (e.target.checked) n.add(q.id); else n.delete(q.id); return n; })} />
                <span className="ep-qm-state">{ICON[st]}<span className="ep-sr">{STATE_LABEL[st]}</span></span>
                <Link to={`/examprep/quick/${s.id}/review?q=${i + 1}`}><b>{i + 1}.</b> {name}</Link>
                {q.help?.length ? <span className="ep-pill quiet">Help: {q.help.map((h) => HELP_LABEL[h]).join(', ')}</span> : null}
                <span className="ep-qm-got">{q.score ?? 0} / {q.max}</span>
              </li>
            );
          })}
        </ul>
        <button className="ep-btn" disabled={!picked.size} onClick={() => again(s.questions.map((q) => q.id).filter((id) => picked.has(id)), `Retry: ${s.title}`)}>
          <RotateCcw size={18} aria-hidden="true" /> Retry {picked.size || ''} selected {picked.size === 1 ? 'question' : 'questions'}
        </button>
      </section>

      <div className="ep-qm-actions end">
        <Link className="ep-btn primary" to={`/examprep/quick?course=${s.course}`}><Zap size={18} aria-hidden="true" /> Start another Quick Marks test</Link>
        <Link className="ep-btn" to={pastTests(s.course)}><History size={18} aria-hidden="true" /> Past tests</Link>
        <Link className="ep-btn" to={home(user, visitor)}><Home size={18} aria-hidden="true" /> Return to dashboard</Link>
      </div>
      {reading && <LessonDrawer item={reading} onClose={() => setReading(undefined)} />}
    </section>
  );
}
function Stat({ icon, n, name, tone = '' }: { icon: JSX.Element; n: number | string; name: string; tone?: string }) {
  return <div className={tone}><dt>{icon} {name}</dt><dd>{n}</dd></div>;
}
/** Marks won, as a share of the marks there were. One colour: the length is the message. */
export function Bars({ rows }: { rows: Pick<Tally, 'key' | 'label' | 'score' | 'max'>[] }) {
  return (
    <ul className="ep-qm-bars">
      {rows.map((t) => (
        <li key={t.key} title={`${t.label}: ${t.score} of ${t.max} marks`}>
          <span>{t.label}</span><b>{percent(t.score, t.max)}% <small>{t.score}/{t.max}</small></b>
          <i aria-hidden="true"><i style={{ width: `${percent(t.score, t.max)}%` }} /></i>
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------- looking back

export function QuickReview({ quick }: Props) {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { client } = useLearning();
  const s = quick.get(id);
  const only = params.get('show') === 'missed';
  const list = useMemo(() => (s?.questions ?? []).filter((q) => !only || (q.score ?? 0) < q.max), [s, only]);
  // A question edited since the test is shown as it was when it was answered.
  const old = useMemo(() => list.filter((q) => !getItem(q.id) || q.v !== (getItem(q.id)!.version ?? 1)), [list]);
  const [swap, setSwap] = useState<Record<string, Item>>();
  useEffect(() => {
    let live = true;
    if (!old.length) return setSwap({});
    askedVersions(client, old).catch(() => []).then((items) => live && setSwap(Object.fromEntries(items.map((i) => [i.id, i]))));
    return () => { live = false; };
  }, [client, old]);
  // Only questions that still exist can be opened.
  const shown = useMemo(() => list.filter((q) => swap?.[q.id] || getItem(q.id)), [list, swap]);
  if (!s) return <Missing synced={quick.synced} />;
  if (s.status === 'open') return <Navigate replace to={`/examprep/quick/${id}`} />;
  if (!swap) return <p className="ep-empty" role="status">Opening your answers…</p>;
  const back = () => navigate(`/examprep/quick/${id}/results`);
  if (!shown.length) return <div className="ep-empty"><h1>Nothing to review</h1><button className="ep-btn primary" onClick={back}>Back to results</button></div>;
  const number = Object.fromEntries(s.questions.map((q, i) => [q.id, String(i + 1)]));
  const at = shown.findIndex((q) => number[q.id] === params.get('q'));
  return (
    <Player
      title={`${only ? 'Incorrect answers' : 'Your answers'} · ${s.title}`}
      ids={shown.map((q) => q.id)}
      swap={swap}
      mode="practice"
      support="reduced"
      seed={s.id}
      review
      start={Math.max(0, at)}
      labels={number}
      get={(qid) => { const q = s.questions.find((x) => x.id === qid); return q ? { value: q.value, checked: true, v: q.v } : undefined; }}
      set={() => {}}
      flags={s.questions.filter((q) => q.flag).map((q) => q.id)}
      onFlag={() => {}}
      note={(qid) => {
        const q = s.questions.find((x) => x.id === qid)!;
        const changed = q.v !== ((swap[qid] ?? getItem(qid))?.version ?? 1);
        return (
          <p className="ep-note">
            {isAnswered(q) ? `You scored ${q.score ?? 0} out of ${q.max}.` : 'You did not answer this question.'}
            {q.help?.length ? ` Help used: ${q.help.map((h) => HELP_LABEL[h]).join(', ')}.` : ''}
            {changed && ' This question has been updated since your test, so its wording or marks may differ. Your score has not changed.'}
          </p>
        );
      }}
      onExit={back}
      exitLabel="Results"
    />
  );
}
