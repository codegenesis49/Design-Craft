// Email-free student accounts and class places. Accounts are made by the
// `classroom` Edge Function, which alone may talk to Supabase Auth as an
// administrator. Everything else goes through public.classroom, which checks
// who is asking (supabase/migrations/20270101090000_class_registration.sql).
import type { SupabaseClient, User } from '@supabase/supabase-js';

export type Status = 'pending' | 'approved' | 'rejected' | 'suspended' | 'removed' | 'blocked';
export type Place = { id: string; name: string; status: Status; requested_at: string };
export type Me = { login_id: string | null; name: string; classes: Place[] };
export type Invite = { name: string; approval: 'automatic' | 'manual' };
export type Settings = {
  id: string;
  name: string;
  code: string;
  open: boolean;
  approval: 'automatic' | 'manual';
  expires_at: string | null;
  pending: number;
};
export type Student = {
  id: string;
  name: string;
  first_name: string;
  last_name: string;
  login_id: string | null;
  /** Who can reset the password: this teacher, another one, or the student. */
  managed: 'you' | 'other' | 'self';
  status: Status;
  requested_at: string;
  decided_at: string | null;
  joined_at: string | null;
  last_active: string | null;
};
export type ClassDetails = Settings & { students: Student[] };
export type Profile = Student & { class: string; classes: string[]; history: { kind: string; at: string }[] };

export class Problem extends Error {
  constructor(message: string, readonly field?: string) {
    super(message);
  }
}
const OFFLINE = 'Could not reach the server. Check your connection and try again.';

export async function classroom<T = unknown>(client: SupabaseClient | null, action: string, payload: object = {}): Promise<T> {
  if (!client) throw new Problem('Classes are unavailable on this deployment.');
  const { data, error } = await client.rpc('classroom', { action, payload });
  if (error) {
    if (error.code === 'PGRST202') throw new Problem('Class registration has not been set up on the server yet.');
    throw new Problem(error.code === 'P0001' ? error.message : OFFLINE);
  }
  if (data && typeof data === 'object' && 'join_error' in data) throw new Problem(String(data.join_error), 'code');
  return data as T;
}

export type Tokens = { access_token: string; refresh_token: string };
export type Entered = { login_id: string; session: Tokens | null; status?: Status; class?: string };

/** Registering, signing in without an email address, and using a reset code. */
export async function account(client: SupabaseClient | null, action: 'register' | 'sign_in' | 'reset', details: object): Promise<Entered> {
  if (!client) throw new Problem('Account access is unavailable on this deployment.');
  const { data, error } = await client.functions.invoke('classroom', { body: { action, ...details } });
  if (!error) return data as Entered;
  const reply = error.context instanceof Response ? await error.context.json().catch(() => null) : null;
  throw new Problem(typeof reply?.error === 'string' ? reply.error : OFFLINE, reply?.field);
}

/** Made by joining a class, so it has a login ID and no email address. */
export const classAccount = (user?: User | null) => user?.app_metadata?.classroom_account === true;

const site = () => window.location.origin + window.location.pathname;
/** https://itcraftlab.uk/#/join/ABC123 */
export const inviteLink = (code: string) => site() + '#/join/' + code;
export const cleanCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);

const WAY = 'itcraft.signin';
/** Opens the sign-in page on the kind of account last used on this computer. */
export const usedClassAccount = () => {
  try { return localStorage.getItem(WAY) === 'class'; } catch { return false; }
};
export const noteWay = (way: 'class' | 'email') => {
  try { localStorage.setItem(WAY, way); } catch { /* storage is blocked */ }
};
