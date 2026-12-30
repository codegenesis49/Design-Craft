import { describe, expect, it } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { mayPrint } from '../shared/teacherPrint';

const person = (role?: string) => ({ email_confirmed_at: '2026-01-01', app_metadata: role ? { itcraft_role: role } : {} }) as unknown as User;
const pages = ['/examprep/spec/j836/r050-ta1', '/examprep', '/lesson/abc', '/h/abc', '/curriculum/j836-r050/1.1', '/dashboard/curriculum/x', '/guest/curriculum', '/dashboard/lessons/1', '/guest/exam-prep', '/cache-dash', '/join-game', '/assessment'];

describe('printing questions', () => {
  it('is for teachers only', () => {
    for (const p of pages) {
      expect(mayPrint(person('teacher'), p), p).toBe(true);
      expect(mayPrint(person(), p), p).toBe(false);
      expect(mayPrint(null, p), p).toBe(false);
    }
  });
  it('leaves a student’s own work alone', () => {
    for (const p of ['/evidence/mindmap', '/designcraft', '/dashboard/progress', '/sqlcraft', '/', '/lessons-other']) expect(mayPrint(person(), p), p).toBe(true);
  });
});
