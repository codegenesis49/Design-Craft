import { useState } from 'react';
import { Link, Route, Routes, useParams } from 'react-router-dom';
import { ArrowDownWideNarrow, ArrowRight, BookOpen, CheckCircle2, Puzzle, ScrollText, TerminalSquare, Trophy } from 'lucide-react';
import '@fontsource/lexend/400.css';
import '@fontsource/lexend/600.css';
import { LabShell } from '../shell';
import { useArtefact, useProgress } from '../core/store';
import type { Mode } from '../core/activity';
import { CodeActivity } from './CodeActivity';
import { EditorPage } from './Editor';
import { PuzzleList, PuzzlePage, puzzlesDone } from './Puzzles';
import { PUZZLES } from './puzzles';
import { AlgorithmList, AlgorithmPage, algorithmsDone } from './Algorithms';
import { ALGORITHMS } from './algorithms';
import { CheatSheet } from './CheatSheet';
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
            <h2 className="cx-kind">
              {g.level}
              <small>
                {g.items.filter((c) => progress[c.id]?.passed).length} of {g.items.length} done
              </small>
            </h2>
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
  const tiles = [
    { to: '/codecraft/learn', icon: BookOpen, title: 'Lessons', text: 'Short lessons with code you can run.', done: learnt, of: LESSONS.length },
    { to: '/codecraft/puzzles', icon: Puzzle, title: 'Puzzles', text: 'Predict, reorder, fix and trace code.', done: puzzlesDone(progress), of: PUZZLES.length },
    { to: '/codecraft/challenges', icon: Trophy, title: 'Challenges', text: 'Write a whole program on your own.', done: solved, of: CHALLENGE_COUNT },
    { to: '/codecraft/algorithms', icon: ArrowDownWideNarrow, title: 'Algorithms', text: 'Watch searches and sorts, then test yourself.', done: algorithmsDone(progress), of: ALGORITHMS.length },
    { to: '/codecraft/python', icon: TerminalSquare, title: 'Python Editor', text: 'Write, save and download your own programs.' },
    { to: '/codecraft/cheat-sheet', icon: ScrollText, title: 'Cheat sheet', text: 'Python next to the OCR exam language.' },
  ];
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
          {tiles.map(({ to, icon: Icon, title, text, done, of }) => (
            <Link key={to} to={to}>
              <Icon size={26} aria-hidden="true" />
              <b>{title}</b>
              <small>{text}</small>
              {of && (
                <>
                  <progress value={done} max={of} aria-hidden="true" />
                  <span>{done} of {of} done</span>
                </>
              )}
            </Link>
          ))}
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
      <Route path="puzzles" element={<PuzzleList />} />
      <Route path="puzzle/:slug" element={<PuzzlePage />} />
      <Route path="algorithms" element={<AlgorithmList />} />
      <Route path="algorithms/:slug" element={<AlgorithmPage />} />
      <Route path="cheat-sheet" element={<CheatSheet />} />
    </Routes>
  );
}
