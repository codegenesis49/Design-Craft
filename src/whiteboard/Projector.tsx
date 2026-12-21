import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Projection, formatCode, joinLink, useLiveState, wb } from './api';
import { Logo, QrCode, useWhiteboardTheme } from './common';
import { DisplayView } from './Display';
import { ClockTimer } from './Timer';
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
        {data.status === 'active' && (
          <ClockTimer timer={data.round?.timer ?? null} big />
        )}
        {data.status === 'active' && !data.join_locked && (
          <span className="wb-projector-code">
            Join at ITCraft Lab · Digital Whiteboard · code{' '}
            <b>{formatCode(data.code)}</b>
          </span>
        )}
      </header>
      <main>
        <DisplayView data={data} />
        {data.status === 'active' &&
          r &&
          !data.responses.length &&
          !r.answer &&
          r.participants === 0 &&
          !data.join_locked && (
            <div className="wb-projector-join">
              <QrCode text={joinLink(data.code)} size={280} />
              <div className="wb-big-code">{formatCode(data.code)}</div>
            </div>
          )}
      </main>
    </div>
  );
}
