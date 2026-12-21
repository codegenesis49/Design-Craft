import { useState } from 'react';
import { Link, Route, Routes, useParams } from 'react-router-dom';
import { CheckCircle2, Circle, TerminalSquare } from 'lucide-react';
import { LabShell } from '../shell';
import { useArtefact, useProgress } from '../core/store';
import type { Mode } from '../core/activity';
import { CodeActivity } from './CodeActivity';
import { PythonIDE } from './PythonIDE';
import { ChallengeActivity } from './ChallengeActivity';
import { CHALLENGES, challenge, type ChallengeArtefact } from './challenges';
import './codecraft.css';
import { CODE_ACTIVITIES, type CodeArtefact } from './traffic';

const ACCENT = '#d97706';

function ActivityPage() {
  const { slug = '' } = useParams();
  const entry = CODE_ACTIVITIES.find((a) => a.slug === slug);
  const [mode, setMode] = useState<Mode>(entry?.def.defaultMode ?? 'guided');
  const [artefact, setArtefact] = useArtefact<CodeArtefact>(entry?.def.id ?? 'code.none', entry?.def.initial ?? (() => ({ code: '', runs: {}, ranCode: null })));
  const { record } = useProgress();
  if (!entry) return <p className="lx-pad">Activity not found.</p>;
  return (
    <LabShell title="CodeCraft" subtitle={entry.def.title} accent={ACCENT} back="/codecraft">
      <div className="lx-modebar">
        <label>
          View as{' '}
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            <option value="guided">Pupil: guided practice (PRIMM)</option>
            <option value="independent">Pupil: independent practice</option>
            <option value="exam">Pupil: exam conditions (no autocomplete, score only)</option>
          </select>
        </label>
      </div>
      <CodeActivity
        key={mode}
        def={entry.def}
        tests={entry.tests}
        artefact={artefact}
        onChange={setArtefact}
        mode={mode}
        feedback={mode === 'exam' ? 'score' : mode === 'independent' ? 'criteria' : 'full'}
        onCheck={(r) => record(entry.def.id, r)}
      />
    </LabShell>
  );
}

function Console() {
  const [code, setCode] = useArtefact<string>('code.console', () => 'name = input("What is your name? ")\nfor i in range(3):\n    print("Hello", name, i + 1)\n');
  return (
    <LabShell title="CodeCraft" subtitle="Python editor" accent={ACCENT} back="/codecraft">
      <PythonIDE code={code} onChange={setCode} />
      <p className="lx-note lx-pad">Python runs in your browser in a sandbox with no internet access, so nothing is sent to a server. Programs stop after 6 seconds.</p>
    </LabShell>
  );
}

function ChallengePage() {
  const { slug = '' } = useParams();
  const entry = challenge(slug);
  const [mode, setMode] = useState<Mode>('guided');
  const [artefact, setArtefact] = useArtefact<ChallengeArtefact>(entry?.def.id ?? 'code.py.none', entry?.def.initial ?? (() => ({ code: '', runs: {}, ranCode: null })));
  const { record } = useProgress();
  if (!entry) return <p className="lx-pad">Challenge not found.</p>;
  return (
    <LabShell title="CodeCraft" subtitle={entry.challenge.title} accent={ACCENT} back="/codecraft">
      <div className="lx-modebar">
        <label>
          View as{' '}
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            <option value="guided">Pupil: guided practice (hints and full feedback)</option>
            <option value="independent">Pupil: independent practice</option>
            <option value="exam">Pupil: exam conditions (no hints, score only)</option>
          </select>
        </label>
      </div>
      <ChallengeActivity
        key={slug + mode}
        challenge={entry.challenge}
        def={entry.def}
        artefact={artefact}
        onChange={setArtefact}
        mode={mode}
        feedback={mode === 'exam' ? 'score' : mode === 'independent' ? 'criteria' : 'full'}
        onCheck={(r) => record(entry.def.id, r)}
      />
    </LabShell>
  );
}

function Hub() {
  const { progress } = useProgress();
  return (
    <LabShell title="CodeCraft" subtitle="Python programming" accent={ACCENT}>
      <div className="lx-hub">
        <header>
          <h1>CodeCraft</h1>
          <p>Write real Python in your browser. Your program can ask questions with input(), and you can watch it run one line at a time. Nothing runs on a server.</p>
        </header>
        <Link to="/codecraft/python" className="lx-card feature">
          <TerminalSquare size={28} />
          <div>
            <h2>Python editor</h2>
            <p>Write any Python. input() waits for you to type, and Step through shows each line and every variable.</p>
          </div>
        </Link>
        <h2>Python challenges</h2>
        <div className="cx-levels">
          {[...new Set(CHALLENGES.map((c) => c.level))].map((level) => (
            <section key={level} className="cx-level">
              <h3>{level}</h3>
              <div className="cx-cards">
                {CHALLENGES.filter((c) => c.level === level).map((c) => {
                  const p = progress[`code.py.${c.slug}`];
                  return (
                    <Link key={c.slug} to={`/codecraft/challenge/${c.slug}`} className="lx-card">
                      <h3>
                        {p?.passed ? <CheckCircle2 size={16} className="ok" /> : <Circle size={16} />} {c.title}
                      </h3>
                      <p>{c.brief[0]}</p>
                      <small>
                        {c.minutes} min{p ? ` · best ${p.best}/${p.max}` : ''}
                      </small>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
        <h2>Programming simulations</h2>
        <div className="lx-grid">
          {CODE_ACTIVITIES.map(({ def, slug }) => {
            const p = progress[def.id];
            return (
              <Link key={slug} to={`/codecraft/traffic/${slug}`} className="lx-card">
                <h3>
                  {p?.passed ? <CheckCircle2 size={16} className="ok" /> : <Circle size={16} />} {def.title}
                </h3>
                <p>{def.summary}</p>
                <small>
                  {def.estimatedMinutes} min{p ? ` · best ${p.best}/${p.max}` : ''}
                </small>
              </Link>
            );
          })}
        </div>
      </div>
    </LabShell>
  );
}

export default function CodeCraftApp() {
  return (
    <Routes>
      <Route index element={<Hub />} />
      <Route path="python" element={<Console />} />
      <Route path="traffic/:slug" element={<ActivityPage />} />
      <Route path="challenge/:slug" element={<ChallengePage />} />
    </Routes>
  );
}
