import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Projection, formatCode, joinLink, useLiveState, wb } from './api';
import { Logo, QrCode, useWhiteboardTheme } from './common';
import './whiteboard.css';

// Classroom display for a projector. It shows only what the teacher chose:
// no private feedback, no assessments, and names only when switched on.
export default function WhiteboardProjector({
  client,
}: {
  client: SupabaseClient | null;
}) {
  const { pathname } = useLocation();
  const id = pathname.split('/')[4] ?? '';
  const theme = useWhiteboardTheme();
  const [topic, setTopic] = useState<string | null>(null);
  const load = useCallback(
    () => wb<Projection>(client, 'projection', { id }),
    [client, id],
  );
  const { data, error } = useLiveState(client, load, { ms: 2500, topic });
  useEffect(() => {
    if (data?.teacher_topic) setTopic(data.teacher_topic);
  }, [data?.teacher_topic]);
  if (!data)
    return (
      <div className="wb-app wb-projector" data-theme={theme.value}>
        <p role="status">{error || 'Loading…'}</p>
      </div>
    );
  const r = data.round;
  return (
    <div className="wb-app wb-projector" data-theme={theme.value}>
      <header>
        <Logo to="/whiteboard" />
        <strong>{data.title}</strong>
        {data.status === 'active' && !data.join_locked && (
          <span className="wb-projector-code">
            Join at ITCraft Lab · Digital Whiteboard · code{' '}
            <b>{formatCode(data.code)}</b>
          </span>
        )}
      </header>
      <main>
        {data.status !== 'active' ? (
          <h1>This session has ended.</h1>
        ) : !r ? null : (
          <>
            <h1 className="wb-projector-q">
              {r.question ?? 'Write your answer on your whiteboard.'}
            </h1>
            <p className="wb-projector-count">
              {r.submitted} of {r.participants} answers submitted
              {r.status === 'locked' && ' · boards locked'}
            </p>
            {data.responses.length > 0 && (
              <div
                className="wb-compare"
                style={{
                  gridTemplateColumns: `repeat(${Math.min(data.responses.length, 3)}, minmax(0, 1fr))`,
                }}
              >
                {data.responses.map((x) => (
                  <figure key={x.label}>
                    <figcaption>{x.label}</figcaption>
                    <blockquote>{x.content || '(blank)'}</blockquote>
                  </figure>
                ))}
              </div>
            )}
            {r.answer && (
              <section className="wb-answer big">
                {r.answer.model_answer && (
                  <p>
                    <strong>Model answer:</strong> {r.answer.model_answer}
                  </p>
                )}
                {r.answer.explanation && (
                  <p>
                    <strong>Explanation:</strong> {r.answer.explanation}
                  </p>
                )}
              </section>
            )}
            {!data.responses.length &&
              !r.answer &&
              r.participants === 0 &&
              !data.join_locked && (
                <div className="wb-projector-join">
                  <QrCode text={joinLink(data.code)} size={280} />
                  <div className="wb-big-code">{formatCode(data.code)}</div>
                </div>
              )}
          </>
        )}
      </main>
    </div>
  );
}
