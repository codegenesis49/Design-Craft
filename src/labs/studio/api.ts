// Storage for classes, assignments and submissions.
//
// LocalStudio keeps everything in this browser (guest teachers, demos and
// offline use). CloudStudio calls the proposed public.labs() RPC from
// supabase/migrations/20261221100000_labs_assignments.sql, which enforces
// teacher ownership and class membership on the server. It is only used when
// VITE_LABS_CLOUD=1, so nothing changes until that migration is approved and
// applied.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Assignment, ClassGroup, Pupil, Submission } from './model';

export interface StudioApi {
  readonly kind: 'local' | 'cloud';
  classes(): Promise<ClassGroup[]>;
  createClass(c: Pick<ClassGroup, 'name' | 'qualification'> & { pupils?: string[] }): Promise<ClassGroup>;
  assignments(classId?: string): Promise<Assignment[]>;
  assignment(id: string): Promise<Assignment | null>;
  saveAssignment(a: Omit<Assignment, 'id' | 'createdAt'> & { id?: string }): Promise<Assignment>;
  submit(s: Omit<Submission, 'id' | 'submittedAt' | 'attempt'>): Promise<Submission>;
  submissions(assignmentId: string): Promise<Submission[]>;
}

const KEY = 'itcraft.labs.studio.v1';
type Db = { classes: ClassGroup[]; assignments: Assignment[]; submissions: Submission[] };

const id = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const code = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

export class LocalStudio implements StudioApi {
  readonly kind = 'local' as const;
  constructor(private storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage) {}
  private read(): Db {
    try {
      return { classes: [], assignments: [], submissions: [], ...JSON.parse(this.storage.getItem(KEY) ?? '{}') };
    } catch {
      return { classes: [], assignments: [], submissions: [] };
    }
  }
  private write(db: Db) {
    this.storage.setItem(KEY, JSON.stringify(db));
  }
  async classes() {
    return this.read().classes;
  }
  async createClass(c: Pick<ClassGroup, 'name' | 'qualification'> & { pupils?: string[] }) {
    const db = this.read();
    const pupils: Pupil[] = (c.pupils ?? []).map((name) => ({ id: id('p'), name }));
    const g: ClassGroup = { id: id('c'), name: c.name.trim() || 'New class', qualification: c.qualification, joinCode: code(), pupils, createdAt: new Date().toISOString() };
    db.classes.push(g);
    this.write(db);
    return g;
  }
  async assignments(classId?: string) {
    return this.read().assignments.filter((a) => !classId || a.classId === classId);
  }
  async assignment(aid: string) {
    return this.read().assignments.find((a) => a.id === aid) ?? null;
  }
  async saveAssignment(a: Omit<Assignment, 'id' | 'createdAt'> & { id?: string }) {
    const db = this.read();
    const existing = a.id ? db.assignments.find((x) => x.id === a.id) : undefined;
    const saved: Assignment = { ...a, id: existing?.id ?? id('a'), createdAt: existing?.createdAt ?? new Date().toISOString() };
    db.assignments = [...db.assignments.filter((x) => x.id !== saved.id), saved];
    this.write(db);
    return saved;
  }
  async submit(s: Omit<Submission, 'id' | 'submittedAt' | 'attempt'>) {
    const db = this.read();
    const attempt = db.submissions.filter((x) => x.assignmentId === s.assignmentId && x.pupilId === s.pupilId && x.activityId === s.activityId).length + 1;
    const saved: Submission = { ...s, id: id('s'), attempt, submittedAt: new Date().toISOString() };
    db.submissions.push(saved);
    this.write(db);
    return saved;
  }
  async submissions(aid: string) {
    return this.read().submissions.filter((s) => s.assignmentId === aid);
  }
}

/** Backend adapter. Every action is authorised inside public.labs(). */
export class CloudStudio implements StudioApi {
  readonly kind = 'cloud' as const;
  constructor(private client: SupabaseClient) {}
  private async call<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
    const { data, error } = await this.client.rpc('labs', { action, payload });
    if (error) throw new Error(error.message);
    return data as T;
  }
  classes() {
    return this.call<ClassGroup[]>('classes');
  }
  createClass(c: Pick<ClassGroup, 'name' | 'qualification'>) {
    return this.call<ClassGroup>('create_class', c);
  }
  assignments(classId?: string) {
    return this.call<Assignment[]>('assignments', { class_id: classId ?? null });
  }
  assignment(aid: string) {
    return this.call<Assignment | null>('assignment', { id: aid });
  }
  saveAssignment(a: Omit<Assignment, 'id' | 'createdAt'> & { id?: string }) {
    return this.call<Assignment>('save_assignment', a);
  }
  submit(s: Omit<Submission, 'id' | 'submittedAt' | 'attempt'>) {
    // The server stores the artefact and the version; for LogicCraft it
    // re-marks the circuit itself and ignores the client score.
    return this.call<Submission>('submit', s);
  }
  submissions(aid: string) {
    return this.call<Submission[]>('submissions', { assignment_id: aid });
  }
}

export function studioApi(client: SupabaseClient | null, signedIn: boolean): StudioApi {
  if (client && signedIn && import.meta.env.VITE_LABS_CLOUD === '1') return new CloudStudio(client);
  return new LocalStudio();
}
