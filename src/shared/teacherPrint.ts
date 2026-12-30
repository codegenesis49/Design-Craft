// Printing questions is for teachers. For everyone else the pages that show
// them print a short message instead, also from the browser's own Print
// command. It stops easy copying, not a screenshot. Pages with a student's own
// work, such as a design, still print.
import { useEffect } from 'react';
import type { User } from '@supabase/supabase-js';
import { teacher } from '../learning/session';

const QUESTIONS =
  /^\/(examprep|lesson|h|curriculum|assessment|cache-dash|join-game|whiteboard\/join|(dashboard|guest)\/(curriculum|lessons|exam-prep|homework|classwork))(\/|$)/;
export const mayPrint = (user: User | null | undefined, path: string) => teacher(user) || !QUESTIONS.test(path);

export function useTeacherPrint(user: User | null | undefined, path: string) {
  const allowed = mayPrint(user, path);
  useEffect(() => {
    document.documentElement.toggleAttribute('data-no-print', !allowed);
    return () => document.documentElement.removeAttribute('data-no-print');
  }, [allowed]);
}
