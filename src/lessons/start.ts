// Starting a lesson with a class, from any page.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLearning } from '../learning/session';
import { homework, type ClassRow } from '../homework/api';
import { lessonLive, message, useLoad } from './api';

export function useClasses() {
  const { client } = useLearning();
  return useLoad<ClassRow[]>(() => homework<ClassRow[]>(client, 'classes'), 'classes');
}
type Started = { id?: string; code?: string; running?: string; title?: string };
export function useStart() {
  const { client } = useLearning();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function start(lesson: string, classId?: string | null, planItem?: string, slot?: string) {
    setBusy(true);
    setError('');
    try {
      const payload = { lesson, class_id: classId || undefined, plan_item: planItem, timetable: slot };
      let r = await lessonLive<Started>(client, 'start', payload);
      if (r.running) {
        // The class is already in a lesson. Carry on with it, or end it.
        if (!confirm(`This class is already in “${r.title}”. End that one and start this instead?`)) return navigate('/teacher/lessons/live/' + r.running);
        r = await lessonLive<Started>(client, 'start', { ...payload, replace: true });
      }
      navigate('/teacher/lessons/live/' + r.id);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return { start, busy, error, setError };
}
