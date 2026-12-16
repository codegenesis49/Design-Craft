import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PenLine, Printer, Trash2 } from 'lucide-react';
import { useLearning } from '../learning/session';
import {
  ASSESSMENT_LABEL,
  REVEAL_LABEL,
  Report,
  RevealPolicy,
  SessionSummary,
  VISIBILITY_LABEL,
  Visibility,
  formatCode,
  wb,
} from './api';
import { timeAgo } from './common';
import './whiteboard.css';

// Teacher area inside the dashboard: create a session, see recent sessions
// and read a session's record.
export default function TeacherWhiteboard() {
  const { pathname } = useLocation();
  const [, , , view, id] = pathname.split('/');
  if (view === 'report' && id) return <SessionReport id={id} />;
  return <MyWhiteboards />;
}

function MyWhiteboards() {
  const { client } = useLearning();
  const [sessions, setSessions] = useState<SessionSummary[]>();
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      setSessions(await wb<SessionSummary[]>(client, 'sessions'));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load sessions.');
    }
  }, [client]);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <div className="wb-teacher-home">
      <header className="wb-home-head">
        <div>
          <div className="overline">Think · Respond · Discuss · Improve</div>
          <h1>Digital Whiteboard</h1>
          <p>
            Ask questions, collect live responses and check every pupil&apos;s
            understanding.
          </p>
        </div>
      </header>
      <CreateForm />
      <section>
        <h2>Recent sessions</h2>
        {error && <p role="alert">{error}</p>}
        {!sessions ? (
          !error && <p role="status">Loading…</p>
        ) : sessions.length === 0 ? (
          <p>No sessions yet. Create one above.</p>
        ) : (
          <table className="wb-table">
            <thead>
              <tr>
                <th>Session</th>
                <th>Date</th>
                <th>Pupils</th>
                <th>Questions</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td>
                    <strong>{s.title}</strong>
                    <div className="wb-muted">
                      {[s.class_name, s.topic].filter(Boolean).join(' · ')}
                    </div>
                  </td>
                  <td>{timeAgo(s.created_at)}</td>
                  <td>{s.participants}</td>
                  <td>{s.questions}</td>
                  <td>
                    {s.status === 'active' ? (
                      <span className="wb-chip ok">
                        Active · {formatCode(s.code)}
                      </span>
                    ) : (
                      'Completed'
                    )}
                  </td>
                  <td className="wb-row">
                    {s.status === 'active' && (
                      <Link
                        className="action primary"
                        to={'/teacher/whiteboard/host/' + s.id}
                      >
                        Open
                      </Link>
                    )}
                    <Link
                      className="action outline"
                      to={'/teacher/whiteboard/report/' + s.id}
                    >
                      Report
                    </Link>
                    <button
                      className="icon-btn"
                      aria-label={'Delete ' + s.title}
                      title="Delete session and all its responses"
                      onClick={async () => {
                        if (
                          !confirm(
                            `Delete "${s.title}" and every response in it? This cannot be undone.`,
                          )
                        )
                          return;
                        try {
                          await wb(client, 'delete_session', { id: s.id });
                          void load();
                        } catch (e) {
                          setError(
                            e instanceof Error
                              ? e.message
                              : 'Could not delete.',
                          );
                        }
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="wb-later">
        <h2>Coming in later phases</h2>
        <p>
          A personal question bank, saved question sets, class misconception
          reports and CSV export are planned for Phase 2 and 3. For now, prepare
          a lesson&apos;s questions inside a session with{' '}
          <strong>New Question → Save for later</strong>; they stay hidden from
          pupils until you publish them.
        </p>
      </section>
    </div>
  );
}

export function CreateForm() {
  const { client } = useLearning();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [className, setClassName] = useState('');
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('submitted');
  const [reveal, setReveal] = useState<RevealPolicy>('teacher');
  const [approval, setApproval] = useState(false);
  const [limit, setLimit] = useState(40);
  const [retention, setRetention] = useState(30);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await wb<{ id: string }>(client, 'create_session', {
        title,
        class_name: className,
        subject,
        topic,
        visibility,
        reveal_policy: reveal,
        approval_required: approval,
        participant_limit: limit,
        retention_days: retention,
      });
      navigate('/teacher/whiteboard/host/' + r.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not create the session.',
      );
      setBusy(false);
    }
  }
  return (
    <form className="panel wb-create" onSubmit={create}>
      <h2>
        <PenLine size={20} /> Create Whiteboard
      </h2>
      <label className="wb-field">
        Session title <small>(optional, e.g. Year 11 Computer Science)</small>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={80}
          placeholder="Leave blank for an automatic title"
        />
      </label>
      <details>
        <summary>More options</summary>
        <div className="wb-create-grid">
          <label className="wb-field">
            Class
            <input
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              maxLength={60}
            />
          </label>
          <label className="wb-field">
            Subject
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={60}
            />
          </label>
          <label className="wb-field">
            Topic
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              maxLength={120}
              placeholder="e.g. Network protocols and TCP/IP layering"
            />
          </label>
          <label className="wb-field">
            What you see
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as Visibility)}
            >
              {(Object.keys(VISIBILITY_LABEL) as Visibility[]).map((v) => (
                <option key={v} value={v}>
                  {VISIBILITY_LABEL[v]}
                </option>
              ))}
            </select>
          </label>
          <label className="wb-field">
            Reveal model answers
            <select
              value={reveal}
              onChange={(e) => setReveal(e.target.value as RevealPolicy)}
            >
              {(Object.keys(REVEAL_LABEL) as RevealPolicy[]).map((v) => (
                <option key={v} value={v}>
                  {REVEAL_LABEL[v]}
                </option>
              ))}
            </select>
          </label>
          <label className="wb-field">
            Participant limit
            <input
              type="number"
              min={1}
              max={100}
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
            />
          </label>
          <label className="wb-field">
            Keep responses for (days)
            <input
              type="number"
              min={1}
              max={365}
              value={retention}
              onChange={(e) => setRetention(Number(e.target.value))}
            />
          </label>
          <label className="wb-check">
            <input
              type="checkbox"
              checked={approval}
              onChange={(e) => setApproval(e.target.checked)}
            />{' '}
            Let pupils in one by one
          </label>
        </div>
      </details>
      {error && <p role="alert">{error}</p>}
      <button className="action primary" disabled={busy}>
        {busy ? 'Creating…' : 'Create and open'}
      </button>
      <small className="wb-muted">
        Starting a session ends any other active whiteboard session of yours.
      </small>
    </form>
  );
}

function SessionReport({ id }: { id: string }) {
  const { client } = useLearning();
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState('');
  useEffect(() => {
    wb<Report>(client, 'report', { id }).then(setReport, (e) =>
      setError(e instanceof Error ? e.message : 'Could not load the report.'),
    );
  }, [client, id]);
  if (!report)
    return <p role={error ? 'alert' : 'status'}>{error || 'Loading…'}</p>;
  const name = (pid: string) =>
    report.participants.find((p) => p.id === pid)?.name ?? 'Unknown';
  const s = report.session;
  return (
    <div className="wb-report">
      <div className="wb-row no-print">
        <Link to="/teacher/whiteboard">← My Whiteboards</Link>
        <button className="action outline" onClick={() => window.print()}>
          <Printer size={16} /> Print summary
        </button>
      </div>
      <h1>{s.title}</h1>
      <p className="wb-muted">
        {[s.class_name, s.subject, s.topic].filter(Boolean).join(' · ')} ·{' '}
        {timeAgo(s.created_at)} ·{' '}
        {report.participants.filter((p) => p.status !== 'removed').length}{' '}
        pupils ·{' '}
        {s.status === 'active' ? 'Active session' : 'Completed session'}
      </p>
      {report.rounds.length === 0 && <p>No responses were recorded.</p>}
      {report.rounds.map((r) => (
        <section key={r.id} className="wb-report-round">
          <h2>
            {r.kind === 'followup'
              ? 'Follow-up'
              : r.question
                ? 'Question'
                : 'Quick Whiteboard'}{' '}
            {r.number}
            {r.kind === 'followup' &&
              ` (to ${r.recipients.map(name).join(', ')})`}
          </h2>
          <p className="wb-report-q">
            {r.question?.text ?? 'Spoken question (not recorded)'}
          </p>
          {r.question?.model_answer && (
            <p>
              <strong>Model answer:</strong> {r.question.model_answer}
            </p>
          )}
          {r.question?.explanation && (
            <p>
              <strong>Explanation:</strong> {r.question.explanation}
            </p>
          )}
          <table className="wb-table">
            <thead>
              <tr>
                <th>Pupil</th>
                <th>Answer</th>
                <th>Assessment</th>
                <th>Feedback</th>
              </tr>
            </thead>
            <tbody>
              {r.responses.map((x) => (
                <tr key={x.id}>
                  <td>{name(x.participant_id)}</td>
                  <td>
                    {x.attempt > 1 && (
                      <small className="wb-muted">
                        Revision {x.attempt - 1}:{' '}
                      </small>
                    )}
                    <span className="wb-pre">{x.content || '(blank)'}</span>
                    {x.status !== 'submitted' && (
                      <small className="wb-muted"> (not submitted)</small>
                    )}
                  </td>
                  <td>{ASSESSMENT_LABEL[x.assessment]}</td>
                  <td>
                    {x.comment}
                    {x.revision_note && (
                      <div className="wb-muted">
                        Revision asked: {x.revision_note}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
