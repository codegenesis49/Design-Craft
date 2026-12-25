import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  LogIn,
  PenLine,
} from 'lucide-react';
import { teacher, useLearning } from '../learning/session';
import { SessionSummary, formatCode, wb } from './api';
import { timeAgo } from './common';
import './whiteboard.css';

// Public landing page. Pupils reach the join form in one click; teachers
// get their sessions here too.
export default function WhiteboardLanding() {
  const { user, client } = useLearning();
  const isTeacher = teacher(user);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function startHost() {
    if (!client || busy) return;
    setBusy(true);
    setError('');
    try {
      const current = await client.auth.getSession();
      if (current.error) throw current.error;
      if (!current.data.session) {
        const result = await client.auth.signInAnonymously();
        if (result.error) throw result.error;
      }
      const result = await wb<{ id: string }>(client, 'create_session', {
        title: 'Guest whiteboard',
        approval_required: true,
        retention_days: 1,
        expires_hours: 4,
      });
      navigate('/host/whiteboard/host/' + result.id);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not start your whiteboard.',
      );
    } finally {
      setBusy(false);
    }
  }
  const [recent, setRecent] = useState<SessionSummary[]>([]);
  useEffect(() => {
    if (isTeacher)
      wb<SessionSummary[]>(client, 'sessions').then(
        (s) => setRecent(s.slice(0, 5)),
        () => setRecent([]),
      );
  }, [isTeacher, client]);
  return (
    <div className="wb-landing">
      <section className="wb-hero">
        <h1>Digital Whiteboard</h1>
        <p>
          Ask questions, collect live responses and check every pupil&apos;s
          understanding.
        </p>
        <div className="wb-hero-actions">
          {isTeacher ? (
            <Link className="wb-hero-btn create" to="/teacher/whiteboard">
              <PenLine size={22} />
              <span>
                <strong>Create whiteboard</strong>
                <small>Start a new one or open a past one</small>
              </span>
            </Link>
          ) : (
            <button
              className="wb-hero-btn create"
              type="button"
              onClick={() => void startHost()}
              disabled={busy || !client}
            >
              <PenLine size={22} />
              <span>
                <strong>{busy ? 'Creating…' : 'Create whiteboard'}</strong>
                <small>Run one now, no account needed</small>
              </span>
            </button>
          )}
          <Link className="wb-hero-btn join" to="/whiteboard/join">
            <LogIn size={22} />
            <span>
              <strong>Join whiteboard</strong>
              <small>Enter the code from your teacher</small>
            </span>
          </Link>
        </div>
        {error && <p role="alert">{error}</p>}
      </section>
      {isTeacher && (
        <section className="wb-landing-teacher">
          <h2>Recent whiteboards</h2>
          {recent.length === 0 ? (
            <p>No sessions yet.</p>
          ) : (
            <ul className="wb-recent">
              {recent.map((s) => (
                <li key={s.id}>
                  <strong>{s.title}</strong>
                  <span className="wb-muted">
                    {timeAgo(s.created_at)} · {s.participants} pupils
                  </span>
                  {s.status === 'active' ? (
                    <Link to={'/teacher/whiteboard/host/' + s.id}>
                      Open · {formatCode(s.code)}
                    </Link>
                  ) : (
                    <Link to={'/teacher/whiteboard/report/' + s.id}>
                      <ClipboardList size={14} /> Report
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <section className="wb-how">
        <h2>How it works</h2>
        <ol>
          <li>
            <strong>Question</strong> Ask out loud with a blank board, or
            publish a typed question.
          </li>
          <li>
            <strong>Think and respond</strong> Every pupil writes on their own
            board and selects Show my answer.
          </li>
          <li>
            <strong>Inspect and probe</strong> See every answer at once, give
            private feedback and send follow-up questions.
          </li>
          <li>
            <strong>Explain and improve</strong> Reveal the model answer, ask
            for a revised answer and compare it with the first.
          </li>
        </ol>
        <p className="wb-muted">
          Pupils only see their own answers and feedback. Teachers only see what
          pupils write on their whiteboard.
        </p>
      </section>
    </div>
  );
}
