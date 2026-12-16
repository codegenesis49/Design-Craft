// Progressive challenge pathways: the always-visible challenge panel and the
// challenge gallery. Assessment is automatic: Test Network runs every
// success criterion against the pupil's own network with the simulator.

import { useMemo, useState } from 'react';
import { Quiz } from './ChallengePanel';
import { Preview } from './Templates';
import {
  pathChallenges,
  pathways,
  plannedChallenges,
  type PathChallenge,
  type PathProgress,
  type Pathway,
} from './engine/pathways';
import type { CheckResult } from './engine/scenarios';

export type PathStore = Record<string, PathProgress | undefined>;

export function challengeLink(id: string) {
  const base = window.location.href.split('#')[0];
  return `${base}#/networkcraft/challenge/${id}`;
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

export function PathwayPanel({
  challenge: c,
  results,
  progress,
  from,
  hintsUsed,
  onHint,
  onTest,
  onSubmit,
  onQuizDone,
  onExit,
  onNext,
  onRestart,
}: {
  challenge: PathChallenge;
  results: CheckResult[] | null;
  progress?: PathProgress;
  from: 'previous' | 'starter' | 'resume';
  hintsUsed: number;
  onHint: () => void;
  onTest: () => void;
  onSubmit: () => void;
  onQuizDone: (score: number) => void;
  onExit: () => void;
  onNext?: () => void;
  onRestart: () => void;
}) {
  const passed = results?.filter((r) => r.pass).length ?? 0;
  const total = c.checks.length;
  const ready = !!results && passed === total;
  const submitted = !!progress?.submitted;
  const [copied, setCopied] = useState(false);
  return (
    <section className="nc-path" aria-labelledby="nc-path-q">
      <div className="nc-path-top">
        <span className="nc-chip">
          {c.pathway} · Challenge {c.number}
        </span>
        <span className="nc-chip nc-chip-xp">⭐ {c.xp} XP</span>
        <span
          className="nc-chip"
          aria-live="polite"
          title="Success criteria passed in your last test"
        >
          {results
            ? `${passed}/${total} criteria passed`
            : `${total} success criteria`}
        </span>
        {submitted && (
          <span className="nc-chip nc-chip-done">🏆 Practical complete</span>
        )}
        {progress?.quiz && (
          <span className="nc-chip nc-chip-done">
            🧠 Quiz {progress.quiz.score}/{progress.quiz.total}
          </span>
        )}
        <span className="nc-spacer" />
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
        <button className="nc-btn nc-btn-ghost" onClick={onRestart}>
          Start again
        </button>
        <button className="nc-btn nc-btn-ghost" onClick={onExit}>
          Exit challenge
        </button>
      </div>
      <p className="nc-path-title">{c.title}</p>
      <h2 id="nc-path-q" className="nc-path-question">
        {c.question}
      </h2>
      {from === 'previous' && (
        <p className="nc-meta">
          You are working on a copy of your network from challenge{' '}
          {c.number - 1}. Your earlier submission is kept unchanged.
        </p>
      )}
      {from === 'starter' && c.extends && (
        <p className="nc-meta">
          You have not submitted the previous challenge, so this starts from a
          ready-made network.
        </p>
      )}
      <div className="nc-path-grid">
        <div>
          <h3>Scenario</h3>
          <p className="nc-path-scenario">{c.scenario}</p>
          <h3>Learning objectives</h3>
          <ul>
            {c.objectives.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3>Client requirements</h3>
          <ol>
            {c.requirements.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ol>
          <details className="nc-guide">
            <summary>Step-by-step guide (optional support)</summary>
            <ol>
              {c.guide.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ol>
          </details>
        </div>
        <div>
          <h3>Success criteria</h3>
          <ul className="nc-criteria" aria-label="Success criteria">
            {c.checks.map((ch) => {
              const r = results?.find((x) => x.id === ch.id);
              return (
                <li
                  key={ch.id}
                  className={r ? (r.pass ? 'nc-ok' : 'nc-error') : ''}
                >
                  <strong>
                    <span aria-hidden="true">
                      {r ? (r.pass ? '✔' : '✖') : '○'}
                    </span>{' '}
                    {ch.label}
                    <span className="sr-only">
                      {r ? (r.pass ? ' passed' : ' failed') : ' not tested'}
                    </span>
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
            <button
              className="nc-btn nc-btn-primary nc-btn-big"
              onClick={onTest}
            >
              Test Network
            </button>
            <button
              className="nc-btn nc-btn-big"
              onClick={onSubmit}
              disabled={!ready}
              title={
                ready
                  ? 'Save this version and take the exit quiz'
                  : 'Pass every success criterion with Test Network first'
              }
            >
              Submit Challenge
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
          {submitted && (
            <>
              <Quiz
                key={c.id}
                questions={c.quiz}
                onDone={(score) => onQuizDone(score)}
              />
              {onNext && progress?.quiz && (
                <button
                  className="nc-btn nc-btn-primary nc-btn-big"
                  onClick={onNext}
                >
                  Next challenge →
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </section>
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
  const planned = plannedChallenges.filter((c) => c.pathway === path);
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
          ✔ {s.done}/{pathChallenges.length + plannedChallenges.length}{' '}
          challenges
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
      {planned.length > 0 && (
        <>
          <h2>Coming in later phases</h2>
          <ol className="nc-planned" start={planned[0].number}>
            {planned.map((c) => (
              <li key={c.number}>
                {c.title}{' '}
                <span className="nc-meta">(development phase {c.phase})</span>
              </li>
            ))}
          </ol>
        </>
      )}
      {extra}
    </div>
  );
}
