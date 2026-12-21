import { useEffect, useState } from 'react';
import { Link, Route, Routes, useParams } from 'react-router-dom';
import { CheckCircle2, Circle, Play, TerminalSquare } from 'lucide-react';
import { LabShell } from '../shell';
import { useArtefact, useProgress } from '../core/store';
import type { Mode } from '../core/activity';
import { CodeActivity } from './CodeActivity';
import { CodeEditor } from './CodeEditor';
import { preload, runPython, type PyResult } from './runtime';
import { CODE_ACTIVITIES, type CodeArtefact } from './traffic';

const ACCENT = '#d97706';

function ActivityPage() {
  const { slug = '' } = useParams();
  const entry = CODE_ACTIVITIES.find((a) => a.slug === slug);
  const [mode, setMode] = useState<Mode>(entry?.def.defaultMode ?? 'guided');
  const [artefact, setArtefact] = useArtefact<CodeArtefact>(entry?.def.id ?? 'code.none', entry?.def.initial ?? (() => ({ code: '', runs: {}, ranCode: null })));
  const { record } = useProgress();
  if (!entry) return <p className="lab-pad">Activity not found.</p>;
  return (
    <LabShell title="CodeCraft" subtitle={entry.def.title} accent={ACCENT} back="/codecraft">
      <div className="lab-modebar">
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
  const [stdin, setStdin] = useState('Sam');
  const [out, setOut] = useState<PyResult | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => void preload(), []);
  return (
    <LabShell title="CodeCraft" subtitle="Python console" accent={ACCENT} back="/codecraft">
      <div className="cc-console-page">
        <section className="cc-code">
          <div className="cc-bar">
            <strong>main.py</strong>
            <button
              className="lab-btn primary sm"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setOut(await runPython(code, { world: 'console', stdin: stdin.split('\n') }));
                setBusy(false);
              }}
            >
              <Play size={14} /> {busy ? 'Running…' : 'Run'}
            </button>
          </div>
          <CodeEditor value={code} onChange={setCode} label="Python code" errorLine={out?.error?.line ?? null} />
        </section>
        <section className="cc-sim">
          <h3>Input (one line per input() call)</h3>
          <textarea rows={4} value={stdin} onChange={(e) => setStdin(e.target.value)} aria-label="Program input" />
          <h3>Output</h3>
          <pre className="cc-console tall" aria-live="polite">
            {out?.events
              .filter((e) => e.kind === 'print' || e.kind === 'input')
              .map((e, i) => (
                <span key={i} className={e.kind === 'input' ? 'in' : ''}>
                  {e.text}
                  {'\n'}
                </span>
              ))}
          </pre>
          {out?.error && (
            <p className="cc-error" role="alert">
              {out.error.type}
              {out.error.line ? ` on line ${out.error.line}` : ''}: {out.error.message}
            </p>
          )}
          {out?.stopped && <p className="lab-note">{out.stopped}</p>}
          <p className="lab-note">Python runs in your browser in an isolated sandbox with no network access. Programs stop after 6 seconds.</p>
        </section>
      </div>
    </LabShell>
  );
}

function Hub() {
  const { progress } = useProgress();
  return (
    <LabShell title="CodeCraft" subtitle="Python programming" accent={ACCENT}>
      <div className="lab-hub">
        <header>
          <h1>CodeCraft</h1>
          <p>Write real Python and watch it control simulated devices. Every run is recorded, so you can replay it step by step and see which line changed what.</p>
        </header>
        <h2>Programming simulations</h2>
        <div className="lab-grid">
          {CODE_ACTIVITIES.map(({ def, slug }) => {
            const p = progress[def.id];
            return (
              <Link key={slug} to={`/codecraft/traffic/${slug}`} className="lab-card">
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
        <h2>Practice</h2>
        <Link to="/codecraft/python" className="lab-card feature">
          <TerminalSquare size={28} />
          <div>
            <h2>Python console</h2>
            <p>Plain Python with input() and print(), for everyday practice.</p>
          </div>
        </Link>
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
    </Routes>
  );
}
