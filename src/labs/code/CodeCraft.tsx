import { useState } from 'react';
import { Link, Route, Routes, useParams } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, TerminalSquare, Trophy } from 'lucide-react';
import '@fontsource/lexend/400.css';
import '@fontsource/lexend/600.css';
import { LabShell } from '../shell';
import { useArtefact, useProgress } from '../core/store';
import type { Mode } from '../core/activity';
import { CodeActivity } from './CodeActivity';
import { PythonIDE } from './PythonIDE';
import { ChallengeActivity } from './ChallengeActivity';
import { CHALLENGES, challenge, type ChallengeArtefact } from './challenges';
import { CODE_ACTIVITIES, type CodeArtefact } from './traffic';
import { LearnIndex, LessonPage, lessonsDone, nextLesson } from './Learn';
import { LESSONS } from './lessons';
import { ACCENT, CODE_NAV } from './nav';
import './codecraft.css';

const CHALLENGE_COUNT = CHALLENGES.length + CODE_ACTIVITIES.length;

function ModeSelect({ mode, onMode }: { mode: Mode; onMode: (m: Mode) => void }) {
  return (
    <label className="cx-mode">
      How to work
      <select value={mode} onChange={(e) => onMode(e.target.value as Mode)}>
        <option value="guided">With hints and full feedback</option>
        <option value="independent">On my own</option>
        <option value="exam">Exam conditions: score only</option>
      </select>
    </label>
  );
}
const feedbackFor = (mode: Mode) => (mode === 'exam' ? 'score' : mode === 'independent' ? 'criteria' : 'full');

function Missing() {
  return (
    <LabShell title="CodeCraft" accent={ACCENT} back="/codecraft" nav={CODE_NAV}>
      <p className="lx-pad">
        Challenge not found. <Link to="/codecraft/challenges">All challenges</Link>
      </p>
    </LabShell>
  );
}

function TrafficPage() {
  const { slug = '' } = useParams();
  const entry = CODE_ACTIVITIES.find((a) => a.slug === slug);
  return entry ? <TrafficPlayer key={slug} entry={entry} /> : <Missing />;
}

function TrafficPlayer({ entry }: { entry: (typeof CODE_ACTIVITIES)[number] }) {
  const [mode, setMode] = useState<Mode>(entry.def.defaultMode);
  const [artefact, setArtefact] = useArtefact<CodeArtefact>(entry.def.id, entry.def.initial);
  const { record } = useProgress();
  return (
    <LabShell title="CodeCraft" subtitle={entry.def.title} accent={ACCENT} back="/codecraft/challenges" nav={CODE_NAV}>
      <CodeActivity
        key={mode}
        def={entry.def}
        tests={entry.tests}
        artefact={artefact}
        onChange={setArtefact}
        mode={mode}
        feedback={feedbackFor(mode)}
        onCheck={(r) => record(entry.def.id, r)}
        options={<ModeSelect mode={mode} onMode={setMode} />}
      />
    </LabShell>
  );
}

function ChallengePage() {
  const { slug = '' } = useParams();
  const entry = challenge(slug);
  return entry ? <ChallengePlayer key={slug} entry={entry} /> : <Missing />;
}

function ChallengePlayer({ entry }: { entry: NonNullable<ReturnType<typeof challenge>> }) {
  const [mode, setMode] = useState<Mode>('guided');
  const [artefact, setArtefact] = useArtefact<ChallengeArtefact>(entry.def.id, entry.def.initial);
  const { record } = useProgress();
  return (
    <LabShell title="CodeCraft" subtitle={entry.challenge.level} accent={ACCENT} back="/codecraft/challenges" nav={CODE_NAV}>
      <ChallengeActivity
        key={mode}
        challenge={entry.challenge}
        def={entry.def}
        artefact={artefact}
        onChange={setArtefact}
        mode={mode}
        feedback={feedbackFor(mode)}
        onCheck={(r) => record(entry.def.id, r)}
        options={<ModeSelect mode={mode} onMode={setMode} />}
      />
    </LabShell>
  );
}

function EditorPage() {
  const [code, setCode] = useArtefact<string>('code.console', () => 'name = input("What is your name? ")\nfor i in range(3):\n    print("Hello", name, i + 1)\n');
  return (
    <LabShell title="CodeCraft" subtitle="Python Editor" accent={ACCENT} back="/codecraft" nav={CODE_NAV}>
      <PythonIDE code={code} onChange={setCode} />
      <p className="cx-foot">Your code is saved in this browser. Programs that run for more than 6 seconds are stopped.</p>
    </LabShell>
  );
}

function ChallengeList() {
  const { progress } = useProgress();
  let n = 0;
  const groups = [
    ...[...new Set(CHALLENGES.map((c) => c.level))].map((level) => ({
      level,
      items: CHALLENGES.filter((c) => c.level === level).map((c) => ({ id: `code.py.${c.slug}`, to: `/codecraft/challenge/${c.slug}`, title: c.title, text: c.brief.join(' ') })),
    })),
    { level: 'Traffic lights', items: CODE_ACTIVITIES.map(({ def, slug }) => ({ id: def.id, to: `/codecraft/traffic/${slug}`, title: def.title, text: def.summary })) },
  ];
  return (
    <LabShell title="CodeCraft" subtitle="Challenges" accent={ACCENT} back="/codecraft" nav={CODE_NAV}>
      <div className="cx-page">
        <h1>Challenges</h1>
        <p className="cx-lead">Write a program that does the job, then check it.</p>
        {groups.map((g) => (
          <section key={g.level}>
            <h2>{g.level}</h2>
            <ul className="cx-list">
              {g.items.map((c) => {
                n += 1;
                const passed = progress[c.id]?.passed;
                return (
                  <li key={c.id}>
                    <Link to={c.to} className={passed ? 'done' : ''}>
                      <span className="cx-num">{passed ? <CheckCircle2 size={20} aria-label="Done" /> : n}</span>
                      <span>
                        <b>{c.title}</b>
                        <small>{c.text}</small>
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

function Hub() {
  const { progress } = useProgress();
  const learnt = lessonsDone(progress);
  const solved = [...CHALLENGES.map((c) => `code.py.${c.slug}`), ...CODE_ACTIVITIES.map((a) => a.def.id)].filter((id) => progress[id]?.passed).length;
  const next = nextLesson(progress);
  return (
    <LabShell title="CodeCraft" subtitle="Python programming" accent={ACCENT} nav={CODE_NAV}>
      <div className="cx-page">
        <section className="cx-hero">
          <div>
            <h1>Learn Python</h1>
            <p>Read a little, change the code, press Run and see what happens.</p>
            <Link className="cx-btn big" to={`/codecraft/learn/${next.slug}`}>
              {learnt === 0 ? 'Start the first lesson' : learnt === LESSONS.length ? 'Look back at the lessons' : `Continue: ${next.title}`} <ArrowRight size={18} />
            </Link>
          </div>
          <div className="cx-hero-code" aria-hidden="true">
            <pre>
              <i>for</i> i <i>in</i> <b>range</b>(3):{'\n'}
              {'    '}<b>print</b>(<em>"Hello!"</em>)
            </pre>
            <pre className="out">{'Hello!\nHello!\nHello!'}</pre>
          </div>
        </section>
        <nav className="cx-tiles" aria-label="CodeCraft">
          <Link to="/codecraft/learn">
            <BookOpen size={26} aria-hidden="true" />
            <b>Lessons</b>
            <small>Short lessons with code you can run.</small>
            <progress value={learnt} max={LESSONS.length} aria-hidden="true" />
            <span>{learnt} of {LESSONS.length} done</span>
          </Link>
          <Link to="/codecraft/challenges">
            <Trophy size={26} aria-hidden="true" />
            <b>Challenges</b>
            <small>Solve a problem on your own.</small>
            <progress value={solved} max={CHALLENGE_COUNT} aria-hidden="true" />
            <span>{solved} of {CHALLENGE_COUNT} done</span>
          </Link>
          <Link to="/codecraft/python">
            <TerminalSquare size={26} aria-hidden="true" />
            <b>Python Editor</b>
            <small>A blank page for your own programs.</small>
          </Link>
        </nav>
      </div>
    </LabShell>
  );
}

export default function CodeCraftApp() {
  return (
    <Routes>
      <Route index element={<Hub />} />
      <Route path="learn" element={<LearnIndex />} />
      <Route path="learn/:slug" element={<LessonPage />} />
      <Route path="challenges" element={<ChallengeList />} />
      <Route path="challenge/:slug" element={<ChallengePage />} />
      <Route path="traffic/:slug" element={<TrafficPage />} />
      <Route path="python" element={<EditorPage />} />
    </Routes>
  );
}
