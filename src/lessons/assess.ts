// The types of assessment. Each one is a list of activities like a lesson, so
// they share one editor, one question picker and one way of marking.
import type { Assess } from './model';

export const ASSESS: Record<Assess, { name: string; note: string; block: string; minutes: number; /** Usually done live in class, or set with a date. */ use: 'live' | 'set' }> = {
  do_now: { name: 'Do Now', note: 'A timed starter of 5 to 10 minutes.', block: 'do_now', minutes: 6, use: 'live' },
  knowledge_check: { name: 'Knowledge check', note: 'A few quick questions during a lesson.', block: 'diagnostic', minutes: 5, use: 'live' },
  classwork: { name: 'Classwork', note: 'Independent work, saved as pupils go.', block: 'workbook', minutes: 15, use: 'set' },
  homework: { name: 'Homework', note: 'Work with a due date.', block: 'workbook', minutes: 20, use: 'set' },
  quiz: { name: 'Quiz', note: 'A set of marked questions.', block: 'quiz', minutes: 10, use: 'live' },
  test: { name: 'Test', note: 'A longer check at the end of a topic.', block: 'exam_question', minutes: 40, use: 'live' },
  mock: { name: 'Mock examination', note: 'Exam practice across several topics.', block: 'exam_question', minutes: 90, use: 'live' },
  plenary: { name: 'Plenary', note: 'Check the objectives at the end.', block: 'plenary', minutes: 5, use: 'live' },
};
export const ASSESS_TYPES = Object.keys(ASSESS) as Assess[];
