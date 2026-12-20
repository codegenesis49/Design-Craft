import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

// Every Digital Whiteboard request goes through one server function, which
// checks the caller each time. The browser never reads whiteboard tables,
// never receives other pupils' answers, and never receives a model answer
// before it is revealed.
export async function wb<T = unknown>(
  client: SupabaseClient | null,
  action: string,
  payload: object = {},
): Promise<T> {
  if (!client)
    throw new Error('Digital Whiteboard is unavailable on this deployment.');
  const { data, error } = await client.rpc('whiteboard', { action, payload });
  if (error) {
    if (
      /whiteboard/.test(error.message) &&
      /(not find|does not exist)/.test(error.message)
    )
      throw new Error(
        'Digital Whiteboard has not been set up on the server yet.',
      );
    if (error.code === 'P0001') throw new Error(error.message);
    throw new Error('Could not reach the server. Check your connection.');
  }
  if (action === 'join' && data && typeof data.join_error === 'string')
    throw new Error(data.join_error);
  return data as T;
}

export type Visibility = 'live' | 'submitted' | 'show_me';
export type RevealPolicy = 'teacher' | 'all_submitted' | 'individual';
export type Assessment =
  | 'not_assessed'
  | 'correct'
  | 'partial'
  | 'incorrect'
  | 'probe';

export type SessionInfo = {
  id: string;
  title: string;
  class_name: string;
  subject: string;
  topic: string;
  code: string;
  status: 'active' | 'ended';
  join_locked: boolean;
  approval_required: boolean;
  participant_limit: number;
  visibility: Visibility;
  reveal_policy: RevealPolicy;
  retention_days: number;
  created_at: string;
  expires_at: string;
  ended_at: string | null;
  projection: {
    response_ids?: string[];
    show_answer?: boolean;
    show_names?: boolean;
    share?: boolean;
  };
};
export type Timer = {
  seconds: number;
  started_at: string;
  ends_at: string;
  server_time: string;
} | null;
export type QuestionType = 'free_text' | 'multiple_choice';
export type OptionKey = { correct: boolean; feedback: string };
export type TeacherResponse = {
  id: string;
  participant_id: string;
  attempt: number;
  status: 'draft' | 'submitted';
  version: number;
  updated_at: string;
  submitted_at: string | null;
  writing: boolean;
  length: number;
  content: string | null;
  choice: number | null;
  auto_correct: boolean | null;
  assessment: Assessment;
  comment: string;
  revision_note: string;
};
export type TeacherRound = {
  id: string;
  number: number;
  kind: 'class' | 'followup';
  status: 'open' | 'locked' | 'closed';
  responses_visible: boolean;
  answer_revealed: boolean;
  opened_at: string;
  parent_response_id: string | null;
  timer: Timer;
  question: {
    id: string;
    text: string;
    type: QuestionType;
    origin: string;
    options: string[];
    model_answer: string;
    explanation: string;
    option_keys: OptionKey[];
  } | null;
  recipients: string[];
  responses: TeacherResponse[];
};
export type Participant = {
  id: string;
  name: string;
  status: 'pending' | 'active' | 'removed';
  signed_in: boolean;
  connected: boolean;
  joined_at: string;
};
export type DraftQuestion = {
  id: string;
  text: string;
  status: 'draft' | 'published';
  type: QuestionType;
  options: string[];
  updated_at: string;
  model_answer: string;
  explanation: string;
  option_keys: OptionKey[];
};
export type TeacherState = {
  session: SessionInfo;
  teacher_topic: string;
  server_time: string;
  round: TeacherRound | null;
  participants: Participant[];
  questions: DraftQuestion[];
  followups: TeacherRound[];
};
export type SessionSummary = {
  id: string;
  title: string;
  class_name: string;
  topic: string;
  code: string;
  status: 'active' | 'ended';
  created_at: string;
  ended_at: string | null;
  participants: number;
  questions: number;
};
export type Report = {
  session: SessionInfo;
  participants: { id: string; name: string; status: string }[];
  rounds: TeacherRound[];
};
export type PupilRound = {
  id: string;
  number: number;
  kind: 'class' | 'followup';
  status: 'open' | 'locked' | 'closed';
  question: {
    id: string;
    text: string;
    type: QuestionType;
    options: string[];
    origin?: string;
  } | null;
  timer: Timer;
  answer: {
    model_answer: string;
    explanation: string;
    correct_options: number[];
    choice_feedback: string | null;
    choice_correct: boolean | null;
  } | null;
  response: {
    id: string;
    attempt: number;
    content: string;
    choice: number | null;
    status: 'draft' | 'submitted';
    version: number;
    submitted_at: string | null;
    original: string | null;
  } | null;
  feedback: { attempt: number; comment: string; revision_note: string }[];
};
export type PupilState = {
  title: string;
  status: 'active' | 'ended';
  name: string;
  membership: 'pending' | 'active';
  class_topic: string;
  visibility: Visibility;
  reveal_policy: RevealPolicy;
  teacher_connected: boolean;
  round: PupilRound | null;
  followups: PupilRound[];
  /** The class display, when the teacher shares it to pupils' devices. */
  display: Display | null;
};
export type Display = {
  title: string;
  status: string;
  join_locked: boolean;
  round: {
    number: number;
    status: string;
    timer: Timer;
    question: string | null;
    options: string[] | null;
    answer: {
      model_answer: string;
      explanation: string;
      correct_options: number[];
      counts: number[];
    } | null;
    submitted: number;
    participants: number;
  } | null;
  responses: { label: string; content: string }[];
};
export type Projection = Display & { code: string; teacher_topic: string };

export const VISIBILITY_LABEL: Record<Visibility, string> = {
  live: 'Live writing (see boards as pupils type)',
  submitted: 'See answers when submitted',
  show_me: 'Show Me (hidden until you show them)',
};
export const REVEAL_LABEL: Record<RevealPolicy, string> = {
  teacher: 'When I select Reveal Answer',
  all_submitted: 'When every connected pupil has submitted',
  individual: 'To each pupil straight after they submit',
};
export const ASSESSMENT_LABEL: Record<Assessment, string> = {
  not_assessed: 'Not yet assessed',
  correct: 'Correct',
  partial: 'Partially correct',
  incorrect: 'Incorrect',
  probe: 'Needs further probing',
};

export function formatCode(code: string) {
  return code.slice(0, 3) + ' ' + code.slice(3);
}
export function joinLink(code: string) {
  return (
    window.location.origin +
    window.location.pathname +
    '#/whiteboard/join?code=' +
    code
  );
}

/**
 * Authoritative state from the server, refreshed on a timer and immediately
 * when a real-time "changed" message arrives on the session's channel. The
 * real-time message carries no data; it only says "fetch again", so a lost
 * message costs at most one polling interval.
 */
export function useLiveState<T>(
  client: SupabaseClient | null,
  load: () => Promise<T>,
  options: { ms: number; topic?: string | null; enabled?: boolean },
) {
  const { ms, topic, enabled = true } = options;
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [online, setOnline] = useState(true);
  const [realtime, setRealtime] = useState(false);
  const loader = useRef(load);
  loader.current = load;
  const busy = useRef(false);
  const again = useRef(false);
  const refresh = useCallback(async (): Promise<T | undefined> => {
    if (busy.current) {
      again.current = true;
      return undefined;
    }
    busy.current = true;
    try {
      const next = await loader.current();
      setData(next);
      setError('');
      setOnline(true);
      return next;
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Connection lost.';
      setError(message);
      setOnline(!/Could not reach/.test(message));
      return undefined;
    } finally {
      busy.current = false;
      if (again.current) {
        again.current = false;
        void refresh();
      }
    }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    let stop = false;
    let timer = 0;
    const tick = async () => {
      if (stop) return;
      if (document.visibilityState !== 'hidden') await refresh();
      if (!stop) timer = window.setTimeout(tick, ms);
    };
    void tick();
    const wake = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      stop = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
    };
  }, [enabled, ms, refresh]);
  useEffect(() => {
    if (!client || !topic || !enabled) return;
    let pending = 0;
    const channel = client
      .channel(topic)
      .on('broadcast', { event: '*' }, () => {
        window.clearTimeout(pending);
        pending = window.setTimeout(() => void refresh(), 150);
      })
      .subscribe((status) => setRealtime(status === 'SUBSCRIBED'));
    return () => {
      window.clearTimeout(pending);
      setRealtime(false);
      void client.removeChannel(channel);
    };
  }, [client, topic, enabled, refresh]);
  return { data, error, online, realtime, refresh, setData };
}
