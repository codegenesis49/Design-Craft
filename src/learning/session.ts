import { createContext, useContext } from 'react';
import type { SupabaseClient, User } from '@supabase/supabase-js';
export type Visitor = {
  id: string;
  nickname: string;
  ticket?: string;
  className?: string;
  /** Came in without a nickname: guest work stays in this browser, as before. */
  browser?: true;
};
/** A guest who pressed "Start as a guest" or "Continue as guest". */
export const browserGuest: Visitor = { id: 'guest', nickname: '', browser: true };
/** Work that ends with the tab: a nicknamed guest, not a class session. */
export const temporaryGuest = (v?: Visitor | null) =>
  !!v && !v.ticket && !v.browser;
const guestPages =
  /^\/dashboard(\/(labs|projects|challenges|exam-prep|my-projects|progress|settings))?\/?$/;
/** Where a guest finds a dashboard page, or null if it needs an account. */
export function guestPage(path: string) {
  if (path === '/dashboard/curriculum' || path.startsWith('/dashboard/curriculum/'))
    return path.slice('/dashboard'.length);
  const found = guestPages.exec(path);
  return found && '/guest' + (found[1] ?? '/dashboard');
}
export const classroomEnabled =
  import.meta.env.VITE_CLASSROOM_ENABLED === 'true';
export function teacher(user?: User | null) {
  return (
    !!user?.email_confirmed_at && user.app_metadata?.itcraft_role === 'teacher'
  );
}
export const Learning = createContext<{
  client: SupabaseClient | null;
  user: User | null;
  visitor: Visitor | null;
  start: (v: Visitor | null) => void;
}>({ client: null, user: null, visitor: null, start: () => {} });
export const useLearning = () => useContext(Learning);
export function home(user: User | null, visitor: Visitor | null) {
  return teacher(user)
    ? '/teacher/dashboard'
    : user || visitor?.ticket
      ? '/dashboard'
      : visitor
        ? '/guest/dashboard'
        : '/';
}
export async function classroom(
  client: SupabaseClient | null,
  action: string,
  payload: object = {},
) {
  if (!client || !classroomEnabled)
    throw new Error('Class sessions are unavailable on this deployment.');
  const { data, error } = await client.rpc('itcraft_classroom', {
    action,
    payload,
  });
  if (error)
    throw new Error(
      error.code === 'P0001'
        ? error.message
        : 'Could not access the classroom. Check your connection and session.',
    );
  return data;
}
