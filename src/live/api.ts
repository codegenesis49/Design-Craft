import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

// All ITCraft Live data goes through one server function. The browser never
// reads game tables directly, never sees answers before reveal, and never
// scores anything itself.
export async function live<T = unknown>(
  client: SupabaseClient | null,
  action: string,
  payload: object = {},
): Promise<T> {
  if (!client)
    throw new Error('ITCraft Live is unavailable on this deployment.');
  const { data, error } = await client.rpc('itcraft_live', { action, payload });
  if (error) {
    if (
      /itcraft_live/.test(error.message) &&
      /(not find|does not exist)/.test(error.message)
    )
      throw new Error('ITCraft Live has not been set up on the server yet.');
    throw new Error(error.message);
  }
  if (action === 'join' && data && typeof data.join_error === 'string')
    throw new Error(data.join_error);
  return data as T;
}

export type Qualification = {
  id: string;
  title: string;
  spec_version: string;
  published: number;
};
export type Topic = {
  id: string;
  qualification_id: string;
  parent_id: string | null;
  code: string;
  title: string;
  published: number;
};
export type Catalog = {
  qualifications: Qualification[];
  topics: Topic[];
  admin: boolean;
};
export type Question = {
  id: string;
  qualification_id: string;
  topic_id: string;
  subtopic: string;
  kind: 'multiple_choice' | 'true_false';
  difficulty: 'foundation' | 'intermediate' | 'higher';
  text: string;
  code: string;
  options: string[];
  correct: number;
  explanation: string;
  marks: number;
  misconceptions: string[];
  review_status: 'draft' | 'awaiting_review' | 'reviewed';
  published: boolean;
  source: 'teacher' | 'platform_draft' | 'import';
  mine: boolean;
  platform: boolean;
  /** A platform draft this teacher has already reviewed into their bank. */
  adopted?: boolean;
  version: number;
  updated_at: string;
};
export type GameSummary = {
  id: string;
  title: string;
  pin: string;
  state: GameState;
  created_at: string;
  ended_at: string | null;
  players: number;
  questions: number;
};
export type GameState =
  | 'lobby'
  | 'question_open'
  | 'question_closed'
  | 'answer_revealed'
  | 'leaderboard'
  | 'completed';
export type PublicQuestion = {
  position: number;
  kind: string;
  text: string;
  code: string;
  topic: string;
  options: string[];
  correct?: number;
  explanation?: string;
};
export type Standing = {
  id?: string;
  nickname: string;
  /** Missing until the characters migration is applied. */
  look?: unknown;
  points: number;
  correct?: number;
  answered?: number;
  position?: number;
};
export type HostState = {
  id: string;
  title: string;
  pin: string;
  state: GameState;
  settings: {
    count: number;
    time_limit: number | null;
    scoring: 'accuracy' | 'speed';
    leaderboard: boolean;
    show_explanations: boolean;
  };
  locked: boolean;
  show_leaderboard: boolean;
  index: number;
  total: number;
  remaining_ms: number | null;
  paused: boolean;
  question: (PublicQuestion & { topic_id: string }) | null;
  answers: number;
  distribution: number[];
  players: {
    id: string;
    nickname: string;
    connected: boolean;
    answered: boolean;
  }[];
  leaderboard: Standing[];
};
export type PlayerState = {
  title: string;
  state: GameState;
  nickname: string;
  look?: unknown;
  index: number;
  total: number;
  remaining_ms: number | null;
  time_limit?: number | null;
  paused: boolean;
  question: PublicQuestion | null;
  answer: { choice: number; correct?: boolean; points?: number } | null;
  score: number;
  correct: number;
  leaderboard: Standing[] | null;
};
export type Report = {
  title: string;
  state: GameState;
  created_at: string;
  ended_at: string | null;
  participants: number;
  questions_asked: number;
  responses: number;
  leaderboard: Standing[];
  questions: {
    position: number;
    text: string;
    topic: string;
    topic_code: string;
    options: string[];
    correct: number;
    attempted: number;
    correct_count: number;
    choices: { choice: number; count: number }[];
    misconceptions: string[];
  }[];
  responses_by_player: {
    nickname: string;
    answers: {
      position: number;
      choice: number;
      correct: boolean;
      points: number;
      response_ms: number;
    }[];
  }[];
};

export const STATE_LABEL: Record<GameState, string> = {
  lobby: 'Lobby',
  question_open: 'Question open',
  question_closed: 'Question closed',
  answer_revealed: 'Answer revealed',
  leaderboard: 'Leaderboard',
  completed: 'Completed',
};

// Server polling (about every 1.5 seconds). The server clock decides deadlines;
// the client only counts down between polls for display.
export function usePoll<T>(load: () => Promise<T>, ms = 1500, enabled = true) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const loader = useRef(load);
  loader.current = load;
  const refresh = useCallback(async () => {
    try {
      const next = await loader.current();
      setData(next);
      setError('');
      return next;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Connection lost. Retrying…');
      return undefined;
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
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [enabled, ms, refresh]);
  return { data, error, refresh, setData };
}

export function useCountdown(
  remaining: number | null | undefined,
  paused = false,
) {
  const [now, setNow] = useState(() => Date.now());
  const anchor = useRef({ at: Date.now(), remaining });
  useEffect(() => {
    anchor.current = { at: Date.now(), remaining };
  }, [remaining]);
  useEffect(() => {
    if (remaining == null || paused) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [remaining, paused]);
  if (remaining == null) return null;
  if (paused) return Math.ceil(remaining / 1000);
  return Math.max(
    0,
    Math.ceil((anchor.current.remaining! - (now - anchor.current.at)) / 1000),
  );
}

export const DIFFICULTIES = ['foundation', 'intermediate', 'higher'] as const;
