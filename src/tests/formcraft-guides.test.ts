import { describe, expect, it } from 'vitest';
import { skills } from '../learning/model';
import { skillGuides } from '../learning/formcraft/skillGuides';

describe('FormCraft challenge guides', () => {
  it('give every challenge steps, test data and a quiz', () => {
    expect(skillGuides).toHaveLength(skills.length);
    for (const guide of skillGuides) {
      expect(guide.steps.length).toBeGreaterThanOrEqual(3);
      expect(guide.tests.length).toBeGreaterThanOrEqual(2);
      expect(guide.tests.some((t) => t.kind !== 'Normal')).toBe(true);
      expect(guide.quiz.length).toBe(3);
      for (const q of guide.quiz) {
        expect(q.options[q.answer], q.question).toBeTruthy();
        expect(new Set(q.options).size).toBe(q.options.length);
      }
    }
  });
});
