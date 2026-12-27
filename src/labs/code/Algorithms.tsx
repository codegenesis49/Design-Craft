// Searches and sorts, one step at a time. Watch plays the steps with the
// matching line of code. Test me stops before each decision and asks the
// pupil what happens next, which is what the exam asks them to do.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Shuffle, TerminalSquare, XCircle } from 'lucide-react';
import { LabShell, usePrefs } from '../shell';
import { useProgress, type Progress } from '../core/store';
import { CodeEditor } from './CodeEditor';
import { algoProgressId, algorithm, ALGORITHMS, codeText, randomNumbers, readNumbers, type Algorithm, type Card, type Step } from './algorithms';
import { ACCENT, CODE_NAV } from './nav';
import './codecraft.css';

export const algorithmsDone = (p: Progress) => ALGORITHMS.filter((a) => p[algoProgressId(a)]?.passed).length;
/** The share of questions to get right first time. */
const PASS = 0.8;

export function AlgorithmList() {
  const { progress } = useProgress();
  return (
    <LabShell title="CodeCraft" subtitle="Algorithms" accent={ACCENT} back="/codecraft" nav={CODE_NAV}>
      <div className="cx-page">
        <h1>Searching and sorting</h1>
        <p className="cx-lead">Watch each algorithm work, then test yourself. You need all five for OCR J277.</p>
        {(['search', 'sort'] as const).map((kind) => (
          <section key={kind}>
            <h2>{kind === 'search' ? 'Searching' : 'Sorting'}</h2>
            <ul className="cx-list">
              {ALGORITHMS.filter((a) => a.kind === kind).map((a) => {
                const done = progress[algoProgressId(a)]?.passed;
                return (
                  <li key={a.slug}>
                    <Link to={`/codecraft/algorithms/${a.slug}`} className={done ? 'done' : ''}>
                      <span className="cx-num">{done ? <CheckCircle2 size={20} aria-label="Done" /> : ALGORITHMS.indexOf(a) + 1}</span>
                      <span>
                        <b>{a.title}</b>
                        <small>{a.summary}</small>
                      </span>
                      <ArrowRight size={18} aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </LabShell>
  );
}

const MARK_TEXT: Record<string, string> = { look: 'being compared', done: 'in place', out: 'ruled out', found: 'found', held: 'taken out' };

function Stage({ steps, cards, positions }: { steps: Step[]; cards: Card[]; positions: boolean }) {
  const { reduced } = usePrefs();
  // Room for every step, so that nothing jumps when a row appears.
  const [width, top, rows] = useMemo(() => {
    const all = steps.flatMap((s) => s.cards);
    const min = Math.min(...all.map((c) => c.row));
    return [Math.max(...all.map((c) => c.x)) + 1, min, Math.max(...all.map((c) => c.row)) - min + 1];
  }, [steps]);
  const labels = cards.some((c) => c.label) || steps.some((s) => s.cards.some((c) => c.label));
  const said = [...cards].sort((a, b) => a.row - b.row || a.x - b.x).map((c) => `${c.value}${c.mark ? ` ${MARK_TEXT[c.mark]}` : ''}`).join(', ');
  return (
    <div className="cx-stage-box" style={{ ['--n' as string]: width }}>
      <div
        className={`cx-stage${reduced ? ' still' : ''}${labels ? ' labelled' : ''}`}
        style={{ ['--rows' as string]: rows }}
        role="img"
        aria-label={`The list: ${said}`}
      >
        {cards.map((c) => (
          <div key={c.id} className={`cx-card ${c.mark ?? ''}`} style={{ ['--x' as string]: c.x, ['--y' as string]: c.row - top }}>
            <b>{c.value}</b>
            {c.label && <small>{c.label}</small>}
          </div>
        ))}
        {positions &&
          cards.map((c) => (
            <i key={c.id} style={{ ['--x' as string]: c.id }}>
              {c.id}
            </i>
          ))}
      </div>
    </div>
  );
}

function Facts({ step }: { step: Step }) {
  if (!step.vars.length) return null;
  return (
    <dl className="cx-facts">
      {step.vars.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Watch({ steps, i, setI }: { steps: Step[]; i: number; setI: (f: (i: number) => number) => void }) {
  const [playing, setPlaying] = useState(false);
  const last = steps.length - 1;
  useEffect(() => {
    if (!playing) return;
    if (i >= last) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setI((n) => n + 1), 1700);
    return () => clearTimeout(t);
  }, [playing, i, last, setI]);
  const go = (n: number) => {
    setPlaying(false);
    setI((v) => Math.max(0, Math.min(last, v + n)));
  };
  return (
    <>
      <p className="cx-say" aria-live="polite">{steps[i].text}</p>
      <div className="cx-stepbar">
        <button type="button" className="cx-btn ghost" onClick={() => go(-1)} disabled={i === 0} aria-label="Previous step">
          <ChevronLeft size={18} /> Back
        </button>
        <button type="button" className="cx-btn ghost" onClick={() => { if (i >= last) setI(() => 0); setPlaying(!playing); }}>
          {playing ? <Pause size={16} /> : i >= last ? <RotateCcw size={16} /> : <Play size={16} />} {playing ? 'Pause' : i >= last ? 'Replay' : 'Play'}
        </button>
        <input type="range" min={0} max={last} value={i} onChange={(e) => { setPlaying(false); setI(() => +e.target.value); }} aria-label="Step" />
        <span className="cx-count-steps">{i + 1} / {steps.length}</span>
        <button type="button" className="cx-btn" onClick={() => go(1)} disabled={i >= last} aria-label="Next step">
          Next <ChevronRight size={18} />
        </button>
      </div>
    </>
  );
}

function TestMe({ steps, i, setI, onDone, again }: { steps: Step[]; i: number; setI: (f: (i: number) => number) => void; onDone: (ok: boolean) => void; again: () => void }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const total = useMemo(() => steps.filter((s) => s.ask).length, [steps]);
  const done = steps.slice(0, i + 1).filter((s) => s.ask).length;
  const ask = steps[i + 1]?.ask;
  const next = useRef<HTMLButtonElement>(null);
  // Jump to the step just before the next question, or to the end.
  const forward = (from: number) => {
    let n = from;
    while (n < steps.length - 1 && !steps[n + 1].ask) n++;
    setI(() => n);
    setChosen(null);
  };
  useEffect(() => {
    forward(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (chosen !== null) next.current?.focus();
  }, [chosen]);
  const finished = i === steps.length - 1;
  const reported = useRef(false);
  const ok = score >= total * PASS;
  useEffect(() => {
    if (!finished || reported.current) return;
    reported.current = true;
    onDone(ok);
  }, [finished, ok, onDone]);
  if (finished)
    return (
      <div className="cx-quiz" role="status">
        <p className={ok ? 'cx-win' : 'cx-score'}>
          {ok && <CheckCircle2 size={22} aria-hidden="true" />} You got {score} out of {total}.
        </p>
        <p>{ok ? 'You know how this algorithm works.' : 'Get 8 out of every 10 right to finish. Watch it again, then have another go.'}</p>
        <div className="cx-turn-actions">
          <button type="button" className="cx-btn" onClick={again}>
            <Shuffle size={16} /> Try with new numbers
          </button>
        </div>
      </div>
    );
  if (!ask) return null;
  const right = chosen === ask.answer;
  return (
    <div className="cx-quiz">
      <p className="cx-quiz-count">
        Question {done + 1} of {total}
        <progress value={done} max={total} aria-hidden="true" />
      </p>
      <p className="cx-say">{ask.q}</p>
      <div className="cx-answers" role="group" aria-label="Answers">
        {ask.options.map((o, k) => (
          <button
            key={o}
            type="button"
            disabled={chosen !== null}
            className={chosen === null ? '' : k === ask.answer ? 'right' : k === chosen ? 'wrong' : ''}
            onClick={() => {
              setChosen(k);
              if (k === ask.answer) setScore(score + 1);
            }}
          >
            {o}
          </button>
        ))}
      </div>
      <div role="status">
        {chosen !== null && (
          <p className={right ? 'cx-yes' : 'cx-no'}>
            {right ? <CheckCircle2 size={20} aria-hidden="true" /> : <XCircle size={20} aria-hidden="true" />}
            <span>
              <b>{right ? 'Correct.' : 'Not quite.'}</b> {ask.why}
            </span>
          </p>
        )}
      </div>
      {chosen !== null && (
        <button type="button" className="cx-btn" ref={next} onClick={() => forward(i + 1)}>
          Next <ChevronRight size={18} />
        </button>
      )}
    </div>
  );
}

function OwnNumbers({ a, numbers, target, onUse }: { a: Algorithm; numbers: number[]; target: number; onUse: (n: number[], t: number) => void }) {
  const [text, setText] = useState(numbers.join(', '));
  const [find, setFind] = useState(String(target));
  const [wrong, setWrong] = useState('');
  const sorted = a.slug === 'binary-search';
  return (
    <form
      className="cx-own"
      onSubmit={(e) => {
        e.preventDefault();
        const n = readNumbers(text, sorted);
        const t = a.kind === 'search' ? readNumbers(`${find},0`, false) : [0];
        if (typeof n === 'string') setWrong(n);
        else if (typeof t === 'string' || !find.trim()) setWrong('Type one whole number from 0 to 99 to look for.');
        else onUse(n, t[0]);
      }}
    >
      <label>
        Numbers{sorted && ' (we will put them in order)'}
        <input value={text} onChange={(e) => setText(e.target.value)} inputMode="text" autoComplete="off" />
      </label>
      {a.kind === 'search' && (
        <label className="short">
          Look for
          <input value={find} onChange={(e) => setFind(e.target.value)} inputMode="numeric" autoComplete="off" />
        </label>
      )}
      <button type="submit" className="cx-btn">Use these</button>
      {wrong && <p role="alert">{wrong}</p>}
    </form>
  );
}

function Player({ a }: { a: Algorithm }) {
  const [data, setData] = useState({ numbers: a.numbers, target: a.target ?? 0, id: 0 });
  const [mode, setMode] = useState<'watch' | 'test'>('watch');
  const [i, setI] = useState(0);
  const [own, setOwn] = useState(false);
  const [exam, setExam] = useState(false);
  const { progress, record } = useProgress();
  const navigate = useNavigate();
  const steps = useMemo(() => a.steps(data.numbers, data.target), [a, data]);
  const step = steps[Math.min(i, steps.length - 1)];
  const use = (numbers: number[], target: number) => {
    setData({ numbers, target, id: data.id + 1 });
    setI(0);
    setOwn(false);
  };
  const fresh = () => {
    const r = randomNumbers(a);
    use(r.numbers, r.target);
  };
  const code = (exam && a.exam ? a.exam : a.python)(data.numbers, data.target);
  const line = code.findIndex((l) => l[1] === step.tag) + 1;
  const next = ALGORITHMS[ALGORITHMS.indexOf(a) + 1];
  return (
    <LabShell title="CodeCraft" subtitle="Algorithms" accent={ACCENT} back="/codecraft/algorithms" nav={CODE_NAV}>
      <div className="cx-page cx-algo">
        <header>
          <div>
            <h1>
              {a.title} {progress[algoProgressId(a)]?.passed && <CheckCircle2 size={24} className="ok" aria-label="Done" />}
            </h1>
            <p className="cx-lead">{a.summary}</p>
          </div>
          <div className="cx-switch" role="group" aria-label="Mode">
            {(['watch', 'test'] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setI(0); setData({ ...data, id: data.id + 1 }); }}>
                {m === 'watch' ? 'Watch' : 'Test me'}
              </button>
            ))}
          </div>
        </header>
        <section className="cx-pane" aria-label={mode === 'watch' ? 'Watch' : 'Test me'}>
          <div className="cx-bar">
            <strong>{a.kind === 'search' ? `Looking for ${data.target}` : 'Smallest to largest'}</strong>
            <button type="button" className="cx-btn ghost" onClick={fresh}>
              <Shuffle size={16} /> New numbers
            </button>
            <button type="button" className="cx-btn ghost" aria-expanded={own} onClick={() => setOwn(!own)}>
              Use my own
            </button>
          </div>
          {own && <OwnNumbers a={a} {...data} onUse={use} />}
          <Stage key={`stage-${data.id}`} steps={steps} cards={step.cards} positions={a.slug !== 'merge-sort'} />
          <Facts step={step} />
          {mode === 'watch' ? (
            <Watch key={`watch-${data.id}`} steps={steps} i={Math.min(i, steps.length - 1)} setI={setI} />
          ) : (
            <TestMe
              key={`test-${data.id}`}
              steps={steps}
              i={i}
              setI={setI}
              again={fresh}
              onDone={(ok) => record(algoProgressId(a), { score: ok ? 1 : 0, max: 1, criteria: [], method: 'deterministic' })}
            />
          )}
        </section>
        <div className="cx-two">
          <section className="cx-pane" aria-label="Code">
            <div className="cx-bar">
              {a.exam ? (
                <div className="cx-tabs" role="group" aria-label="Language">
                  <button type="button" aria-pressed={!exam} onClick={() => setExam(false)}>Python</button>
                  <button type="button" aria-pressed={exam} onClick={() => setExam(true)}>OCR exam language</button>
                </div>
              ) : (
                <strong>Python</strong>
              )}
              <button type="button" className="cx-btn ghost cx-right" onClick={() => navigate('/codecraft/python', { state: { name: a.title, code: codeText(a.python(data.numbers, data.target)) } })}>
                <TerminalSquare size={16} /> Open in the editor
              </button>
            </div>
            <CodeEditor key={exam ? 'exam' : 'python'} value={code.map((l) => l[0]).join('\n')} onChange={() => {}} label={exam ? 'OCR exam language' : 'Python'} readOnly runLine={line || null} complete={false} />
            {a.slug === 'merge-sort' && <p className="cx-example">The picture splits every list at the same time, as you would on paper. The code finishes the left half first. The answer is the same.</p>}
          </section>
          <section className="cx-pane cx-know">
            <h2>How it works</h2>
            <ol>
              {a.how.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ol>
            <dl>
              <dt>What it needs</dt>
              <dd>{a.needs}</dd>
              <dt>Good</dt>
              <dd>{a.good}</dd>
              <dt>Not so good</dt>
              <dd>{a.bad}</dd>
            </dl>
            <p className="cx-example">In the exam you must know the steps and use them on a list. You do not have to remember the code.</p>
            {next && (
              <Link className="cx-btn ghost" to={`/codecraft/algorithms/${next.slug}`}>
                Next: {next.title} <ArrowRight size={16} />
              </Link>
            )}
          </section>
        </div>
      </div>
    </LabShell>
  );
}

export function AlgorithmPage() {
  const { slug = '' } = useParams();
  const a = algorithm(slug);
  if (a) return <Player key={slug} a={a} />;
  return (
    <LabShell title="CodeCraft" subtitle="Algorithms" accent={ACCENT} back="/codecraft/algorithms" nav={CODE_NAV}>
      <p className="lx-pad">
        Algorithm not found. <Link to="/codecraft/algorithms">All algorithms</Link>
      </p>
    </LabShell>
  );
}
