// The types of assessment. Each one is a list of activities like a lesson, so
// they share one editor, one question picker and one way of marking.
import type { Assess, Delivery } from './model';

export const ASSESS: Record<Assess, { name: string; note: string; block: string; minutes: number; /** Usually done live in class, or set with a date. */ use: 'live' | 'set'; /** How it starts out. The teacher can change all of it. */ delivery: Delivery }> = {
  do_now: { name: 'Do Now', note: 'A timed starter of 5 to 10 minutes.', block: 'do_now', minutes: 6, use: 'live', delivery: { mode: 'live' } },
  knowledge_check: { name: 'Knowledge check', note: 'A few quick questions during a lesson.', block: 'diagnostic', minutes: 5, use: 'live', delivery: { mode: 'live' } },
  classwork: { name: 'Classwork', note: 'Independent work, saved as pupils go.', block: 'workbook', minutes: 15, use: 'set', delivery: { mode: 'set' } },
  homework: { name: 'Homework', note: 'Work with a due date.', block: 'workbook', minutes: 20, use: 'set', delivery: { mode: 'set', late_days: 2 } },
  quiz: { name: 'Quiz', note: 'A set of marked questions.', block: 'quiz', minutes: 10, use: 'live', delivery: { mode: 'live', attempts: 2, shuffle_answers: true, feedback: 'on_submit' } },
  test: { name: 'Topic test', note: 'A longer check at the end of a topic.', block: 'exam_question', minutes: 40, use: 'live', delivery: { mode: 'live', time_limit: 40, shuffle_questions: true, shuffle_answers: true, resubmit: false } },
  unit_test: { name: 'End-of-unit assessment', note: 'Every topic of a unit, in one paper.', block: 'exam_question', minutes: 60, use: 'live', delivery: { mode: 'live', time_limit: 60, resubmit: false } },
  mock: { name: 'Mock examination', note: 'Exam practice across several topics.', block: 'exam_question', minutes: 90, use: 'live', delivery: { mode: 'live', time_limit: 90, resubmit: false } },
  plenary: { name: 'Plenary', note: 'Check the objectives at the end.', block: 'plenary', minutes: 5, use: 'live', delivery: { mode: 'live' } },
  revision: { name: 'Revision booklet', note: 'Questions to work through at home, with model answers.', block: 'workbook', minutes: 45, use: 'set', delivery: { mode: 'set', feedback: 'on_submit' } },
  custom: { name: 'Custom assessment', note: 'Start from nothing and choose everything.', block: 'workbook', minutes: 30, use: 'set', delivery: { mode: 'set' } },
};
export const ASSESS_TYPES = Object.keys(ASSESS) as Assess[];

/** How many questions to suggest at first. */
export const USUAL_QUESTIONS: Record<Assess, number> = { do_now: 5, knowledge_check: 4, classwork: 8, homework: 8, quiz: 10, test: 20, unit_test: 24, mock: 30, plenary: 4, revision: 20, custom: 10 };
