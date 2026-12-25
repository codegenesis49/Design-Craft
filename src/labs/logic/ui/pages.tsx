// LogicCraft pages: homepage, challenge library, challenge player, free
// circuit builder, My Projects and progress.
import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  BookOpen, Bug, CheckCircle2, Circle, Cpu, FolderOpen, Gamepad2, GraduationCap, Grid3x3, Sigma, Star, Trophy, Zap, Flame,
} from 'lucide-react';
import { LabShell } from '../../shell';
import { useArtefact, useProgress } from '../../core/store';
import type { Mode } from '../../core/activity';
import { useLearning, teacher as isTeacher } from '../../../learning/session';
import { useChallengeSource } from '../remote';
import {
  CHALLENGES, challengeActivity, challengeById, expectedAst, expectedText, letters, markChallenge, outputDef, startCircuit, varDefs, type Challenge,
  type ChallengeResult, type ChallengeWork, type Tier,
  nextChallenge,
} from '../challenges';
import { ENVIRONMENTS, type EnvId } from '../environments';
import { useMastery, topicsFor, statusOf, streak, STATUSES, TOPIC_LABEL, CORE_TOPICS, topicState } from '../mastery';
import { useProjects, type LogicProject } from '../projects';
import { combinationsOf, evalAst, parse, tableOf, toText, variables } from '../expr';
import { Studio, type StudioWork } from './Studio';
import { uid } from './Canvas';
import '../logiccraft.css';

export const ACCENT = '#7c3aed';
export const LOGIC_NAV = [
  ['/systemscraft/logic/builder', 'Circuit Editor', '/systemscraft/logic/projects'],
  ['/systemscraft/logic/challenges', 'Challenges', '/systemscraft/logic/challenge/'],
] as const;

const TIERS: [Tier, string][] = [
  ['beginner', 'Beginner'],
  ['intermediate', 'Intermediate'],
  ['advanced', 'Advanced'],
  ['mastery', 'Debugging and mastery'],
];

function useTeacher() {
  const { user, client } = useLearning();
  return isTeacher(user) || !client;
}

// ---------------------------------------------------------------------------
// Homepage

const MODES = [
  { to: 'learn', icon: BookOpen, title: 'Learn Logic', text: 'Interactive explanations of inputs, gates and truth tables.' },
  { to: 'builder', icon: Cpu, title: 'Circuit Builder', text: 'Build anything, in any environment.' },
  { to: 'challenges?f=real-world', icon: Zap, title: 'Real-world Challenges', text: 'Streetlight, alarm, doors, greenhouse and more.' },
  { to: 'truth-tables', icon: Grid3x3, title: 'Truth Table Lab', text: 'Watch, complete, predict and construct.' },
  { to: 'expressions', icon: Sigma, title: 'Expression Lab', text: 'Expressions, circuits and tables, both ways.' },
  { to: 'challenges?f=debug', icon: Bug, title: 'Debugging Lab', text: 'Find and repair faulty circuits.' },
  { to: 'arcade', icon: Gamepad2, title: 'Logic Arcade', text: 'Six games, each with an untimed practice option.' },
  { to: 'exam', icon: GraduationCap, title: 'Exam Practice', text: 'GCSE J277 2.4 style questions with marks.' },
  { to: 'projects', icon: FolderOpen, title: 'My Projects', text: 'Save and reopen your circuits.' },
];

export function Hub() {
  const { record } = useMastery();
  const { progress } = useProgress();
  const st = statusOf(record);
  const done = CHALLENGES.filter((c) => progress[c.id]?.passed).length;
  const next = CHALLENGES.find((c) => !progress[c.id]?.passed);
  return (
    <LabShell title="LogicCraft" subtitle="Boolean logic and automation studio" accent={ACCENT} nav={LOGIC_NAV} back="/labs">
      <div className="lg-hub">
        <section className="lg-hero">
          <div>
            <span className="lg-kicker">OCR J277 2.4 Boolean logic · KS3 Computing</span>
            <h1>LogicCraft</h1>
            <p>Build logic circuits, connect them to real places and watch them work. The streetlight only switches on when it is dark and the cat walks past, if your circuit is right.</p>
            <div className="lg-row">
              <Link className="lg-check" to="challenge/11">Try the streetlight</Link>
              {next && <Link className="lg-btn" to={`challenge/${next.n}`}>Next challenge: {next.title}</Link>}
            </div>
          </div>
          <HeroScene />
        </section>
        <section className="lg-stats" aria-label="Your progress">
          <div><Trophy size={18} /> <b>{st.current?.title ?? 'Not started'}</b><small>{st.next ? `Next: ${st.next.title}` : 'Top status reached'}</small></div>
          <div><Star size={18} /> <b>{record.xp} XP</b><small>{Object.values(record.stars).reduce((a, b) => a + b, 0)} stars</small></div>
          <div><Flame size={18} /> <b>{streak(record.days)} day streak</b><small>Practise on consecutive days</small></div>
          <div><CheckCircle2 size={18} /> <b>{done} / {CHALLENGES.length}</b><small>challenges complete</small></div>
          <Link to="progress" className="lg-btn">My progress</Link>
        </section>
        <nav className="lg-modes" aria-label="LogicCraft modes">
          {MODES.map((m) => (
            <Link key={m.to} to={m.to} className="lg-mode">
              <m.icon size={22} />
              <span>
                <b>{m.title}</b>
                <small>{m.text}</small>
              </span>
            </Link>
          ))}
        </nav>
      </div>
    </LabShell>
  );
}

function HeroScene() {
  return (
    <svg viewBox="0 0 420 220" className="lg-hero-art" role="img" aria-label="A darkness sensor and a motion sensor feeding an AND gate that lights a streetlight">
      <rect width="420" height="220" rx="18" fill="#0f1a33" />
      {[[40, 30], [120, 50], [300, 24], [380, 60]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.6" fill="#fff" />)}
      <path d="M352,38 a18,18 0 1 0 20,26 a14,14 0 1 1 -20,-26 Z" fill="#fbe7a6" />
      <g className="lg-hero-wire on"><path d="M70,90 H140 V105 H170" /><path d="M70,140 H140 V125 H170" /><path d="M228,115 H300 V70 H318" /></g>
      <rect x="20" y="74" width="54" height="32" rx="8" fill="#13324a" stroke="#22d3ee" /><text x="47" y="95" textAnchor="middle" fill="#a5f3fc" fontSize="12">DARK 1</text>
      <rect x="20" y="124" width="54" height="32" rx="8" fill="#13324a" stroke="#22d3ee" /><text x="47" y="145" textAnchor="middle" fill="#a5f3fc" fontSize="11">MOVE 1</text>
      <path d="M170,92 H196 A23,23 0 0 1 196,138 H170 Z" fill="#1f3b2b" stroke="#39e896" strokeWidth="3" />
      <text x="192" y="120" textAnchor="middle" fill="#bbf7d0" fontSize="11" fontWeight="800">AND</text>
      <path d="M340,200 V70 Q340,56 326,56 H306" stroke="#a9b3c2" strokeWidth="6" fill="none" />
      <rect x="290" y="52" width="36" height="16" rx="8" fill="#fff3b0" />
      <polygon points="296,68 322,68 360,200 250,200" fill="#fff3b0" opacity="0.28" />
      <g transform="translate(286,192)"><ellipse rx="16" ry="8" fill="#334155" /><circle cx="16" cy="-8" r="7" fill="#334155" /></g>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Challenge library

export function ChallengeList() {
  const [params, setParams] = useSearchParams();
  const f = params.get('f') ?? 'all';
  const { progress } = useProgress();
  const { record } = useMastery();
  const list = CHALLENGES.filter((c) => (f === 'real-world' ? c.env !== 'bench' && c.kind !== 'expression' : f === 'debug' ? c.kind === 'debug' || c.kind === 'optimise' : true));
  const title = f === 'real-world' ? 'Real-world Challenges' : f === 'debug' ? 'Debugging Lab' : 'Challenges';
  return (
    <LabShell title="LogicCraft" subtitle={title} accent={ACCENT} nav={LOGIC_NAV} back="/systemscraft/logic">
      <div className="lg-page">
        <header className="lg-page-head">
          <h1>{title}</h1>
          <div className="lg-seg" role="group" aria-label="Filter">
            {[['all', `All ${CHALLENGES.length}`], ['real-world', 'Real-world'], ['debug', 'Debugging']].map(([k, l]) => (
              <button key={k} className={f === k ? 'on' : ''} aria-pressed={f === k} onClick={() => setParams(k === 'all' ? {} : { f: k })}>{l}</button>
            ))}
          </div>
        </header>
        {f === 'debug' && (
          <p className="lg-lead">Each circuit is deliberately wrong. Read the requirement, run the simulation, observe the incorrect behaviour, use the wire probe and truth table to find the fault, repair it and test your solution.</p>
        )}
        {TIERS.map(([tier, label]) => {
          const items = list.filter((c) => c.tier === tier);
          if (!items.length) return null;
          return (
            <section key={tier}>
              <h2 className="lg-h2">{label}</h2>
              <ol className="lg-challenges">
                {items.map((c) => {
                  const p = progress[c.id];
                  const stars = record.stars[c.id] ?? 0;
                  return (
                    <li key={c.id}>
                      <Link to={`/systemscraft/logic/challenge/${c.n}`} className={`lg-challenge${p?.passed ? ' done' : ''}`}>
                        <span className="lg-num">{c.n}</span>
                        <span className="lg-ch-body">
                          <b>{c.title}</b>
                          <small>{ENVIRONMENTS[c.env].title} · {c.vars.length} input{c.vars.length > 1 ? 's' : ''} · {c.minutes} min</small>
                        </span>
                        <span className="lg-stars" aria-label={`${stars} of 3 stars`}>
                          {[0, 1, 2].map((i) => <Star key={i} size={14} className={i < stars ? 'on' : ''} />)}
                        </span>
                        {p?.passed ? <CheckCircle2 size={18} className="ok" /> : <Circle size={18} />}
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
    </LabShell>
  );
}

// ---------------------------------------------------------------------------
// Challenge player

export function ChallengePage() {
  const { n = '' } = useParams();
  const c = challengeById(n);
  const source = useChallengeSource();
  if (!c && source === 'loading') return <p className="lx-pad" role="status">Loading the challenge…</p>;
  if (!c) return <p className="lx-pad">Challenge not found. <Link to="/systemscraft/logic/challenges">All challenges</Link></p>;
  return <ChallengePlayer key={c.id} c={c} />;
}

function ChallengePlayer({ c }: { c: Challenge }) {
  const teacher = useTeacher();
  const [mode, setMode] = useState<Mode>(c.tier === 'mastery' ? 'independent' : 'guided');
  const initial = useCallback(() => ({ circuit: startCircuit(c), tested: [], hintsUsed: 0 }) as StudioWork, [c]);
  const [work, setWork, reset] = useArtefact<StudioWork>(c.rev ? `${c.id}.r${c.rev}` : c.id, initial);
  const [version, setVersion] = useState(0);
  const { record: recordProgress } = useProgress();
  const mastery = useMastery();
  const projects = useProjects();
  const [toast, setToast] = useState<{ text: string; big?: boolean } | null>(null);
  const navigate = useNavigate();
  const next = nextChallenge(c);

  const onCheck = (r: ChallengeResult) => {
    recordProgress(c.id, r);
    const correct = r.score === r.max;
    const works = r.criteria.filter((x) => x.id !== 'tested').every((x) => x.met);
    const out = mastery.attempt({ activity: c.id, context: `${c.env}:${c.kind}`, topics: topicsFor(c.expected, c.kind, c.env, c.tier), correct, hints: work.hintsUsed ?? 0, tier: c.tier });
    setToast(
      out.newStatus
        ? { text: `New status: ${out.newStatus}!`, big: true }
        : correct
          ? { text: `+${out.xp} XP. Your circuit works! Answer the quick check for your last star.`, big: true }
          : works
            ? { text: `+${out.xp} XP. Your circuit works! Try every combination in the simulation for the next star.`, big: true }
            : { text: `+${out.xp} XP for trying. Read the feedback and try again.` },
    );
    setTimeout(() => setToast(null), 4000);
  };

  const restart = () => {
    reset();
    setVersion((v) => v + 1);
  };

  if (c.kind === 'table' || c.kind === 'expression' || c.kind === 'equivalence')
    return (
      <LabShell title="LogicCraft" subtitle={`${c.n}. ${c.title}`} accent={ACCENT} nav={LOGIC_NAV} back="/systemscraft/logic/challenges">
        <div className="lg-modebar">
          <label>
            Mode{' '}
            <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
              <option value="guided">Guided practice</option>
              <option value="independent">Independent practice</option>
              <option value="exam">Exam conditions</option>
              {teacher && <option value="demonstration">Teacher demonstration</option>}
            </select>
          </label>
          <button className="lg-btn" onClick={restart}>Restart challenge</button>
          {next && <Link className="lg-btn" to={`/systemscraft/logic/challenge/${next.n}`}>Next: {next.title}</Link>}
          {toast && <span className={`lg-toast${toast.big ? ' big' : ''}`} role="status">{toast.text}</span>}
        </div>
        <div className="lg-page narrow">
          <QuestionChallenge c={c} work={work} setWork={setWork} mode={mode} onCheck={onCheck} />
        </div>
      </LabShell>
    );

  return (
    <LabShell title="LogicCraft" subtitle={`${c.n}. ${c.title}`} accent={ACCENT} nav={LOGIC_NAV} back="/systemscraft/logic/challenges">
      <Studio
        key={version}
        challenge={c}
        work={work}
        onWork={setWork}
        mode={mode}
        setMode={setMode}
        onCheck={onCheck}
        onRestart={restart}
        next={next ? { to: `/systemscraft/logic/challenge/${next.n}`, title: next.title } : null}
        toast={toast}
        teacher={teacher}
        onSaveProject={(w) => {
          const p = projects.save({ id: uid('p'), name: w.name ?? c.title, circuit: w.circuit, env: c.env, challenge: c.id, tested: w.tested });
          setToast({ text: `Saved “${p.name}” to My Projects.` });
          setTimeout(() => setToast(null), 3000);
          void navigate;
        }}
      />
    </LabShell>
  );
}

/** Truth-table, expression and equivalence challenges. */
function QuestionChallenge({ c, work, setWork, mode, onCheck }: { c: Challenge; work: ChallengeWork; setWork: (w: StudioWork) => void; mode: Mode; onCheck: (r: ChallengeResult) => void }) {
  const [result, setResult] = useState<ChallengeResult | null>(null);
  const names = letters(c);
  const rows = combinationsOf(c.vars);
  const check = () => {
    const r = markChallenge(c, work);
    setResult(r);
    onCheck(r);
  };
  const parsed = c.kind === 'expression' && work.expression ? parse(work.expression) : null;
  return (
    <section className="lg-question">
      <span className="lg-kicker">Challenge {c.n} · {c.tier}</span>
      <h1 className="lg-h2">{c.title}</h1>
      <p className="lg-brief">{c.brief}</p>
      {c.kind !== 'equivalence' && (
        <ul className="lg-meanings">
          {varDefs(c).map((v, i) => (
            <li key={v.id}><b>{String.fromCharCode(65 + i)}</b> = 1 when {v.on}.</li>
          ))}
          <li className="out"><b>Q</b> = the {outputDef(c).label.toLowerCase()}</li>
        </ul>
      )}
      {c.kind === 'table' && (
        <table className="lg-table big">
          <thead>
            <tr>
              {c.vars.map((v) => <th key={v}>{names[v]}</th>)}
              <th>Q = {expectedText(c)}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const k = c.vars.map((v) => (r[v] ? 1 : 0)).join('');
              const a = work.answers?.[k];
              const row = result?.rows.find((x) => x.key === k);
              return (
                <tr key={k} className={row && mode !== 'exam' ? (row.correct ? 'right' : 'wrong') : ''}>
                  {c.vars.map((v) => <td key={v}>{r[v] ? 1 : 0}</td>)}
                  <td>
                    <div className="lg-bitpick" role="group" aria-label={`Q for row ${k}`}>
                      {[0, 1].map((b) => (
                        <button key={b} className={a === !!b ? 'on' : ''} aria-pressed={a === !!b} onClick={() => setWork({ ...work, answers: { ...work.answers, [k]: !!b } })}>{b}</button>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {c.kind === 'expression' && (
        <>
          <label className="lg-field big">
            Q =
            <input value={work.expression ?? ''} onChange={(e) => setWork({ ...work, expression: e.target.value })} placeholder="for example A AND (B OR C)" spellCheck={false} autoComplete="off" />
          </label>
          <div className="lg-row">
            {['AND', 'OR', 'NOT', '(', ')', 'A', 'B', 'C'].map((t) => (
              <button key={t} className="lg-btn" onClick={() => setWork({ ...work, expression: `${work.expression ?? ''}${work.expression && !/[ (]$/.test(work.expression) && t !== ')' ? ' ' : ''}${t}` })}>{t}</button>
            ))}
            <button className="lg-btn" onClick={() => setWork({ ...work, expression: '' })}>Clear</button>
          </div>
          {parsed && !parsed.ok && <p className="lg-note warn" role="status">{parsed.error}</p>}
          {parsed?.ok && <p className="lg-note">Reads as: {toText(parsed.ast)}</p>}
        </>
      )}
      {c.kind === 'equivalence' && (
        <>
          <p className="lg-given">Q = {expectedText(c)}</p>
          <div className="lg-options">
            {c.options!.map((o, i) => (
              <button key={o} className={`lg-option${work.choice === i ? ' on' : ''}${result && mode !== 'exam' ? (i === c.answer && work.choice === i ? ' right' : work.choice === i ? ' wrong' : '') : ''}`} aria-pressed={work.choice === i} onClick={() => setWork({ ...work, choice: i })}>
                Q = {o}
              </button>
            ))}
          </div>
        </>
      )}
      <button className="lg-check" onClick={check}>Check my answer</button>
      {result && (
        <div className={`lg-score ${result.score === result.max ? 'ok' : 'fail'}`}>
          <strong>{result.score} / {result.max}</strong>
          <span>{mode === 'exam' ? '' : result.criteria.filter((x) => !x.met).map((x) => x.feedback).join(' ') || 'Correct.'}</span>
        </div>
      )}
      {result && mode !== 'exam' && result.score < result.max && c.hints[0] && <p className="lg-hint">Hint: {c.hints[Math.min(c.hints.length - 1, (work.hintsUsed ?? 0))]}</p>}
      {c.kind === 'expression' && result?.score === result?.max && <ExprPreview expression={work.expression ?? ''} />}
    </section>
  );
}

function ExprPreview({ expression }: { expression: string }) {
  const p = parse(expression);
  if (!p.ok) return null;
  const t = tableOf(p.ast);
  return (
    <table className="lg-table">
      <thead><tr>{t.vars.map((v) => <th key={v}>{v}</th>)}{t.columns.map((col) => <th key={col} className="mid">{col}</th>)}<th>Q</th></tr></thead>
      <tbody>{t.rows.map((r, i) => <tr key={i}>{t.vars.map((v) => <td key={v}>{r.inputs[v] ? 1 : 0}</td>)}{r.mids.map((m, j) => <td key={j} className={`mid${m ? ' one' : ''}`}>{m ? 1 : 0}</td>)}<td className={r.out ? 'one' : ''}>{r.out ? 1 : 0}</td></tr>)}</tbody>
    </table>
  );
}

// ---------------------------------------------------------------------------
// Circuit Builder (free build) and My Projects

export function Builder() {
  const { id } = useParams();
  const projects = useProjects();
  const existing = id ? projects.get(id) : undefined;
  const teacher = useTeacher();
  const [params] = useSearchParams();
  const startEnv = (params.get('env') as EnvId) || existing?.env || 'bench';
  const key = id ? `logic.project.${id}` : `logic.builder.${startEnv}`;
  const initial = useCallback(() => ({ circuit: existing?.circuit ?? { nodes: [], wires: [] }, tested: existing?.tested ?? [], name: existing?.name, env: startEnv }) as StudioWork, [existing, startEnv]);
  const [work, setWork] = useArtefact<StudioWork>(key, initial);
  const navigate = useNavigate();
  const [note, setNote] = useState('');
  if (id && !existing) return <p className="lx-pad">Project not found. <Link to="/systemscraft/logic/projects">My Projects</Link></p>;
  const env = work.env ?? 'bench';
  return (
    <LabShell title="LogicCraft" subtitle={existing ? existing.name : 'Circuit Builder'} accent={ACCENT} nav={LOGIC_NAV} back="/systemscraft/logic">
      <Studio
        key={`${key}:${env}`}
        work={{ ...work, env }}
        onWork={setWork}
        mode="guided"
        teacher={teacher}
        title={existing?.name ?? 'Untitled circuit'}
        header={
          <>
            <label className="lg-envpick">
              Scene{' '}
              <select value={env} onChange={(e) => (id ? setWork({ ...work, env: e.target.value as EnvId }) : navigate(`/systemscraft/logic/builder?env=${e.target.value}`))}>
                {Object.values(ENVIRONMENTS).map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
              </select>
            </label>
            <span className="lg-task-brief">{ENVIRONMENTS[env].blurb}</span>
            {note && <span className="lg-toast" role="status">{note}</span>}
          </>
        }
        onSaveProject={(w) => {
          const p = projects.save({ id: id ?? uid('p'), name: w.name?.trim() || 'Untitled circuit', circuit: w.circuit, env, tested: w.tested });
          setNote(`Saved “${p.name}”.`);
          if (!id) navigate(`/systemscraft/logic/projects/${p.id}`);
        }}
      />
    </LabShell>
  );
}

export function Projects() {
  const { projects, remove, save } = useProjects();
  const [error, setError] = useState('');
  const download = (p: LogicProject) => {
    const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${p.name.replace(/[^\w-]+/g, '_')}.logiccraft.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <LabShell title="LogicCraft" subtitle="My Projects" accent={ACCENT} nav={LOGIC_NAV} back="/systemscraft/logic">
      <div className="lg-page">
        <header className="lg-page-head">
          <h1>My Projects</h1>
          <div className="lg-row">
            <Link className="lg-check" to="/systemscraft/logic/builder">New circuit</Link>
            <label className="lg-btn">
              Import a project file
              <input
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (f.size > 500_000) return setError('That file is too large.');
                  try {
                    const { validProject } = await import('../projects');
                    const data = JSON.parse(await f.text());
                    if (!validProject(data)) throw new Error();
                    save({ ...data, id: uid('p') });
                    setError('');
                  } catch {
                    setError('That is not a LogicCraft project file.');
                  }
                }}
              />
            </label>
          </div>
        </header>
        {error && <p className="lg-note warn" role="alert">{error}</p>}
        {!projects.length && <p className="lg-lead">Nothing saved yet. Press Save in the studio toolbar to keep a circuit here.</p>}
        <ul className="lg-projects">
          {projects.map((p) => (
            <li key={p.id}>
              <Link to={`/systemscraft/logic/projects/${p.id}`}>
                <b>{p.name}</b>
                <small>
                  {ENVIRONMENTS[p.env]?.title ?? 'Bench'} · {p.circuit.nodes.length} components · {new Date(p.updatedAt).toLocaleString()}
                  {p.challenge ? ` · from ${challengeActivity(challengeById(p.challenge.replace('logic.c', ''))!)?.title ?? ''}` : ''}
                </small>
              </Link>
              <button className="lg-btn" onClick={() => download(p)}>Download</button>
              <button className="lg-btn danger" onClick={() => confirm(`Delete “${p.name}”?`) && remove(p.id)}>Delete</button>
            </li>
          ))}
        </ul>
      </div>
    </LabShell>
  );
}

// ---------------------------------------------------------------------------
// Progress: status, badges, topic mastery and the optional leaderboard

export function ProgressPage() {
  const { record, save } = useMastery();
  const st = statusOf(record);
  const [alias, setAlias] = useState(record.alias ?? '');
  const total = useMemo(() => record.attempts.length, [record]);
  return (
    <LabShell title="LogicCraft" subtitle="My progress" accent={ACCENT} nav={LOGIC_NAV} back="/systemscraft/logic">
      <div className="lg-page">
        <h1>My progress</h1>
        <section className="lg-stats">
          <div><Trophy size={18} /> <b>{st.current?.title ?? 'Not started'}</b><small>{st.next ? `Next: ${st.next.title} (${st.next.means.toLowerCase()})` : 'Top status reached'}</small></div>
          <div><Star size={18} /> <b>{record.xp} XP</b><small>{Object.values(record.stars).reduce((a, b) => a + b, 0)} stars</small></div>
          <div><Flame size={18} /> <b>{streak(record.days)} day streak</b><small>{record.days.length} days practised</small></div>
          <div><CheckCircle2 size={18} /> <b>{total}</b><small>attempts recorded</small></div>
        </section>
        <h2 className="lg-h2">Status badges</h2>
        <ol className="lg-badges">
          {STATUSES.map((s) => (
            <li key={s.id} className={st.earned.includes(s.id) ? 'earned' : ''}>
              <span className="lg-badge-art" aria-hidden="true"><Trophy size={22} /></span>
              <b>{s.title}</b>
              <small>{s.means}</small>
            </li>
          ))}
        </ol>
        <h2 className="lg-h2">Topic mastery</h2>
        <p className="lg-note">A topic is mastered after at least three correct answers in at least two different contexts, with four of your last five attempts correct.</p>
        <ul className="lg-topics">
          {CORE_TOPICS.concat('independent').map((t) => {
            const s = topicState(record, t);
            return (
              <li key={t} className={s.mastered ? 'mastered' : ''}>
                <b>{TOPIC_LABEL[t]}</b>
                <span className="lg-bar"><i style={{ width: `${Math.min(100, (s.correct / 3) * 50 + (s.contexts >= 2 ? 25 : 0) + s.recent * 25)}%` }} /></span>
                <small>{s.mastered ? 'Mastered' : `${s.correct} correct · ${s.contexts} context${s.contexts === 1 ? '' : 's'}`}</small>
              </li>
            );
          })}
        </ul>
        <h2 className="lg-h2">Personal bests</h2>
        <ul className="lg-values">
          {Object.entries(record.best).length ? Object.entries(record.best).map(([g, s]) => <li key={g}><b>{g}</b> <span>{s}</span></li>) : <li>Play the Logic Arcade to set personal bests.</li>}
        </ul>
        <h2 className="lg-h2">Class leaderboard (optional)</h2>
        <p className="lg-note">
          The leaderboard only ever shows an alias you choose, never your name. Your teacher decides whether it is switched on for your class; until then nothing is shared.
        </p>
        <div className="lg-row">
          <label className="lg-field">
            Alias
            <input value={alias} maxLength={20} onChange={(e) => setAlias(e.target.value.replace(/[^\w -]/g, ''))} placeholder="for example Gate Wizard" />
          </label>
          <label className="lg-check-row">
            <input type="checkbox" checked={!!record.leaderboard} onChange={(e) => save({ ...record, leaderboard: e.target.checked, alias })} /> Take part when my teacher enables it
          </label>
          <button className="lg-btn" onClick={() => save({ ...record, alias })}>Save alias</button>
        </div>
      </div>
    </LabShell>
  );
}

export { expectedAst, evalAst, variables };
