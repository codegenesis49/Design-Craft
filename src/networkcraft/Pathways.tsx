// Progressive challenge pathways: the always-visible challenge banner, the
// full brief for the side panel, and the challenge gallery. Assessment is
// automatic: every success criterion runs against the pupil's own network
// with the simulator after each change.

import { useMemo, useState } from 'react';
import { Quiz } from './ChallengePanel';
import { Preview } from './Templates';
import {
  pathChallenges,
  pathways,
  type PathChallenge,
  type PathProgress,
  type Pathway,
} from './engine/pathways';
import type { CheckResult } from './engine/scenarios';

export type PathStore = Record<string, PathProgress | undefined>;

export function challengeLink(
  id: string,
  assessment = new URLSearchParams(window.location.hash.split('?')[1]).get(
    'assessment',
  ) === '1',
) {
  const base = window.location.href.split('#')[0];
  return `${base}#/networkcraft/challenge/${id}${assessment ? '?assessment=1' : ''}`;
}

/** XP, completed count and day streak from saved submissions. */
export function summary(store: PathStore) {
  let xp = 0;
  let done = 0;
  const days = new Set<string>();
  for (const c of pathChallenges) {
    const p = store[c.id];
    if (!p?.submitted) continue;
    done++;
    xp += c.xp;
    if (p.quiz) xp += Math.round((p.quiz.score / p.quiz.total) * 50);
    days.add(p.submitted.at.slice(0, 10));
    if (p.quiz) days.add(p.quiz.at.slice(0, 10));
  }
  // Consecutive days with a submission or quiz, ending today or yesterday.
  const key = (x: Date) => x.toISOString().slice(0, 10);
  const d = new Date();
  if (!days.has(key(d))) d.setDate(d.getDate() - 1);
  let streak = 0;
  while (days.has(key(d))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return { xp, done, streak };
}

type PanelProps = {
  controls?: React.ReactNode;
  challenge: PathChallenge;
  results: CheckResult[] | null;
  progress?: PathProgress;
  from: 'previous' | 'starter' | 'resume';
  hintsUsed: number;
  checking: boolean;
  onHint: () => void;
  onTest: () => void;
  onSubmit: () => void;
  onQuizDone: (score: number) => void;
  onNext?: () => void;
  onRestart: () => void;
  onDetails: () => void;
};

/**
 * Always-visible strip above the canvas: the question and every success
 * criterion, checked automatically as the pupil builds. When every
 * criterion passes the work is saved and the next challenge is offered.
 */
export function PathwayBanner({
  challenge: c,
  results,
  progress,
  checking,
  onNext,
  onDetails,
}: PanelProps) {
  const passed = results?.filter((r) => r.pass).length ?? 0;
  const total = c.checks.length;
  const done = !!results && passed === total;
  const submitted = !!progress?.submitted;
  return (
    <section
      className={`nc-path ${done ? 'nc-path-done' : ''}`}
      aria-labelledby="nc-path-q"
    >
      <div className="nc-path-top">
        <span className="nc-chip">
          {c.pathway} · Challenge {c.number}
        </span>
        <span className="nc-chip nc-chip-xp">⭐ {c.xp} XP</span>
        <span className="nc-chip" aria-live="polite">
          {checking ? 'Checking…' : `${passed}/${total} criteria met`}
        </span>
        <span className="nc-path-title">{c.title}</span>
        <span className="nc-spacer" />
        <button className="nc-btn nc-btn-ghost" onClick={onDetails}>
          Scenario, requirements and hints
        </button>
      </div>
      <h2 id="nc-path-q" className="nc-path-question">
        {c.question}
      </h2>
      <ul
        className="nc-path-checks"
        aria-label="Success criteria (checked automatically)"
      >
        {c.checks.map((ch) => {
          const r = results?.find((x) => x.id === ch.id);
          return (
            <li
              key={ch.id}
              className={r?.pass ? 'nc-ok' : ''}
              title={r ? r.evidence : 'Not checked yet'}
            >
              <span aria-hidden="true">{r?.pass ? '✔' : '○'}</span> {ch.label}
              <span className="sr-only">
                {r?.pass ? ' (met)' : ' (not met yet)'}
              </span>
            </li>
          );
        })}
      </ul>
      {done && (
        <div className="nc-path-complete" role="status">
          <strong>
            🏆 Challenge complete{submitted ? ' and saved' : ''}. +{c.xp} XP
          </strong>
          <span className="nc-spacer" />
          {!progress?.quiz && (
            <button className="nc-btn" onClick={onDetails}>
              Exit quiz
            </button>
          )}
          {onNext && (
            <button
              className="nc-btn nc-btn-primary nc-btn-big"
              onClick={onNext}
            >
              Next challenge →
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** Full challenge brief, shown in the right-hand panel's Challenge tab. */
export function PathwayDetails({
  controls,
  challenge: c,
  results,
  progress,
  from,
  hintsUsed,
  onHint,
  onTest,
  onSubmit,
  onQuizDone,
  onNext,
  onRestart,
}: PanelProps) {
  const passed = results?.filter((r) => r.pass).length ?? 0;
  const total = c.checks.length;
  const ready = !!results && passed === total;
  const submitted = !!progress?.submitted;
  const [assessmentCopied, setAssessmentCopied] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <div className="nc-path-details">
      {controls}
      {from === 'previous' && (
        <p className="nc-meta">
          You are working on a copy of your network from challenge{' '}
          {c.number - 1}. Your earlier submission is kept unchanged.
        </p>
      )}
      {from === 'starter' && c.extends && (
        <p className="nc-meta">
          This challenge starts with a ready-made network because there is no
          compatible previous submission.
        </p>
      )}
      <h3>Scenario</h3>
      <p>{c.scenario}</p>
      <h3>Client requirements</h3>
      <ol>
        {c.requirements.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ol>
      <h3>Learning objectives</h3>
      <ul>
        {c.objectives.map((o) => (
          <li key={o}>{o}</li>
        ))}
      </ul>
      <details className="nc-guide">
        <summary>Step-by-step guide (optional support)</summary>
        <ol>
          {c.guide.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ol>
      </details>
      <h3>Success criteria</h3>
      <p className="nc-hint">
        Checked automatically every time you change the network. Test Network
        shows the evidence.
      </p>
      <ul className="nc-criteria" aria-label="Success criteria">
        {c.checks.map((ch) => {
          const r = results?.find((x) => x.id === ch.id);
          return (
            <li
              key={ch.id}
              className={r ? (r.pass ? 'nc-ok' : 'nc-error') : ''}
            >
              <strong>
                <span aria-hidden="true">{r ? (r.pass ? '✔' : '✖') : '○'}</span>{' '}
                {ch.label}
              </strong>
              {r && <small>{r.evidence}</small>}
              {r && !r.pass && r.investigate && (
                <small className="nc-investigate">
                  Investigate: {r.investigate}
                </small>
              )}
            </li>
          );
        })}
      </ul>
      <div className="nc-row nc-path-actions">
        <button className="nc-btn nc-btn-primary" onClick={onTest}>
          Test Network
        </button>
        <button
          className="nc-btn"
          onClick={onSubmit}
          disabled={!ready}
          title="Save this version of your network again"
        >
          {submitted ? 'Save again' : 'Submit Challenge'}
        </button>
        <button
          className="nc-btn"
          onClick={onHint}
          disabled={hintsUsed >= c.hints.length}
        >
          💡 Hint {Math.min(hintsUsed + 1, c.hints.length)}/{c.hints.length}
        </button>
      </div>
      {hintsUsed > 0 && (
        <ol className="nc-hints">
          {c.hints.slice(0, hintsUsed).map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ol>
      )}
      {submitted ? (
        <>
          <Quiz
            key={c.id}
            questions={c.quiz}
            onDone={(score) => onQuizDone(score)}
          />
          {onNext && (
            <button
              className="nc-btn nc-btn-primary nc-btn-big"
              onClick={onNext}
            >
              Next challenge →
            </button>
          )}
        </>
      ) : (
        <p className="nc-hint">
          The exit quiz opens here when every success criterion is met.
        </p>
      )}
      <div className="nc-row nc-path-actions">
        <button
          className="nc-btn nc-btn-ghost"
          onClick={() => {
            void navigator.clipboard
              ?.writeText(challengeLink(c.id))
              .then(() => setCopied(true));
          }}
          title="Copy a link that opens this challenge, for assigning to a class"
        >
          {copied ? 'Link copied' : 'Copy pupil link'}
        </button>
        <button
          className="nc-btn"
          onClick={async () => {
            const url = challengeLink(c.id, true);
            try {
              await navigator.clipboard.writeText(url);
              setAssessmentCopied(true);
            } catch {
              window.prompt('Copy assessment link', url);
            }
          }}
        >
          {assessmentCopied ? 'Assessment link copied' : 'Copy assessment link'}
        </button>
        <small>Assessment links hide Network Intelligence in this lab.</small>
        <button className="nc-btn nc-btn-ghost" onClick={onRestart}>
          Start again
        </button>
      </div>
    </div>
  );
}

function ChallengeCard({
  c,
  p,
  onStart,
}: {
  c: PathChallenge;
  p?: PathProgress;
  onStart: (c: PathChallenge, resume: boolean) => void;
}) {
  const preview = useMemo(() => c.solution(), [c]);
  const best = p?.attempts.reduce(
    (m, a) => (a.passed / a.total > m.passed / m.total ? a : m),
    p.attempts[0],
  );
  const [copied, setCopied] = useState(false);
  return (
    <article className="nc-card nc-cc">
      <Preview topology={preview} />
      <div className="nc-row">
        <span className="nc-chip">#{c.number}</span>
        <span className={`nc-chip nc-chip-${c.difficulty.toLowerCase()}`}>
          {c.difficulty}
        </span>
        <span className="nc-chip nc-chip-xp">⭐ {c.xp}</span>
        {p?.submitted ? (
          <span className="nc-chip nc-chip-done">✔ Completed</span>
        ) : p?.draft ? (
          <span className="nc-chip">In progress</span>
        ) : null}
      </div>
      <h3>{c.title}</h3>
      <p>{c.summary}</p>
      <p className="nc-meta" title={c.objectives.join(' ')}>
        {c.protocols.join(' · ')}
      </p>
      {best && (
        <p className="nc-meta">
          Best attempt: {best.passed}/{best.total} criteria
          {p?.quiz ? ` · quiz ${p.quiz.score}/${p.quiz.total}` : ''}
        </p>
      )}
      <div className="nc-row">
        {p?.draft && (
          <button
            className="nc-btn nc-btn-primary"
            onClick={() => onStart(c, true)}
          >
            Resume
          </button>
        )}
        <button
          className={`nc-btn ${p?.draft ? '' : 'nc-btn-primary'}`}
          onClick={() => onStart(c, false)}
        >
          {p?.draft ? 'Start again' : 'Start Challenge'}
        </button>
        <button
          className="nc-btn nc-btn-ghost"
          title="Copy a link that opens this challenge, for assigning to a class"
          onClick={() =>
            void navigator.clipboard
              ?.writeText(challengeLink(c.id))
              .then(() => setCopied(true))
          }
        >
          {copied ? 'Copied' : 'Link'}
        </button>
      </div>
    </article>
  );
}

export function ChallengeGallery({
  store,
  onStart,
  extra,
}: {
  store: PathStore;
  onStart: (c: PathChallenge, resume: boolean) => void;
  extra?: React.ReactNode;
}) {
  const [path, setPath] = useState<Pathway>('Network Technician');
  const s = summary(store);
  const info = pathways.find((p) => p.id === path)!;
  const playable = pathChallenges.filter((c) => c.pathway === path);
  return (
    <div className="nc-page">
      <h1>Challenges</h1>
      <p className="nc-lead">
        Start small and grow your network one challenge at a time. Each
        challenge can carry on from the network you built in the one before.
      </p>
      <div className="nc-row nc-stats" aria-label="Your progress">
        <span className="nc-chip nc-chip-xp">⭐ {s.xp} XP</span>
        <span className="nc-chip">
          ✔ {s.done}/{pathChallenges.length} challenges
        </span>
        <span className="nc-chip">🔥 {s.streak}-day streak</span>
      </div>
      <div className="nc-seg nc-path-tabs" role="tablist" aria-label="Pathway">
        {pathways.map((p) => (
          <button
            key={p.id}
            role="tab"
            aria-selected={path === p.id}
            className={path === p.id ? 'nc-seg-on' : ''}
            onClick={() => setPath(p.id)}
          >
            {p.id} ({p.range})
          </button>
        ))}
      </div>
      <p className="nc-hint">
        {info.summary} Pathways are learning levels, not professional
        certifications. Teachers can assign any challenge with its link.
      </p>
      {playable.length > 0 && (
        <div className="nc-cards nc-cc-grid">
          {playable.map((c) => (
            <ChallengeCard key={c.id} c={c} p={store[c.id]} onStart={onStart} />
          ))}
        </div>
      )}
      {extra}
    </div>
  );
}
