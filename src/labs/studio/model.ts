// Classes, assignments and submissions. One assignment can mix activities
// from any lab; each item pins the activity version it was set with, plus
// the mode and feedback policy chosen by the teacher.
import { activity, type FeedbackPolicy, type MarkResult, type Mode } from '../core/activity';
import type { QualificationId } from '../core/curriculum';

export type Pupil = { id: string; name: string };
export type ClassGroup = { id: string; name: string; qualification: QualificationId; joinCode: string; pupils: Pupil[]; createdAt: string };

export type Stage = 'do-now' | 'i-do' | 'we-do' | 'you-do' | 'exit' | 'homework';
export const STAGES: Record<Stage, string> = { 'do-now': 'Do now', 'i-do': 'I do', 'we-do': 'We do', 'you-do': 'You do', exit: 'Exit task', homework: 'Homework' };
export type AssignmentItem = { activityId: string; version: number; mode: Mode; feedback: FeedbackPolicy; stage?: Stage };
export type Assignment = {
  id: string;
  classId: string;
  title: string;
  kind: 'classwork' | 'homework' | 'assessment';
  instructions: string;
  due: string | null;
  gamified: boolean;
  items: AssignmentItem[];
  status: 'draft' | 'published';
  createdAt: string;
};

export type Submission = {
  id: string;
  assignmentId: string;
  activityId: string;
  version: number;
  pupilId: string;
  /** The structured artefact itself: circuit graph, code, configuration. */
  artefact: unknown;
  result: MarkResult;
  attempt: number;
  submittedAt: string;
};

export type ItemProgress = { activityId: string; best: number | null; max: number; attempts: number; misconceptions: string[] };
export type PupilProgress = { pupil: Pupil; items: ItemProgress[]; total: number; max: number };

/** Aggregates submissions into per-pupil, per-objective and misconception views. */
export function summarise(a: Assignment, pupils: Pupil[], subs: Submission[]) {
  const latest = new Map<string, Submission>();
  const attempts = new Map<string, number>();
  const best = new Map<string, Submission>();
  for (const s of subs.filter((x) => x.assignmentId === a.id)) {
    const k = `${s.pupilId}|${s.activityId}`;
    attempts.set(k, (attempts.get(k) ?? 0) + 1);
    if (!latest.has(k) || latest.get(k)!.submittedAt < s.submittedAt) latest.set(k, s);
    if (!best.has(k) || best.get(k)!.result.score < s.result.score) best.set(k, s);
  }
  const rows: PupilProgress[] = pupils.map((pupil) => {
    const items = a.items.map((it) => {
      const k = `${pupil.id}|${it.activityId}`;
      const b = best.get(k);
      const l = latest.get(k);
      return {
        activityId: it.activityId,
        best: b ? b.result.score : null,
        max: b?.result.max ?? activity(it.activityId, it.version)?.criteria.reduce((m, c) => m + c.marks, 0) ?? 0,
        attempts: attempts.get(k) ?? 0,
        misconceptions: (l?.result.criteria ?? []).filter((c) => !c.met && c.misconception).map((c) => c.misconception!),
      };
    });
    return {
      pupil,
      items,
      total: items.reduce((s, i) => s + (i.best ?? 0), 0),
      max: items.reduce((s, i) => s + i.max, 0),
    };
  });
  const objectives = new Map<string, { awarded: number; possible: number }>();
  const misconceptions = new Map<string, { count: number; pupils: Set<string>; activity: string; criterion: string }>();
  for (const s of best.values())
    for (const c of s.result.criteria) {
      const o = objectives.get(c.objective) ?? { awarded: 0, possible: 0 };
      o.awarded += c.awarded;
      o.possible += c.marks;
      objectives.set(c.objective, o);
    }
  for (const s of latest.values())
    for (const c of s.result.criteria)
      if (!c.met && c.misconception) {
        const m = misconceptions.get(c.misconception) ?? { count: 0, pupils: new Set(), activity: s.activityId, criterion: c.label };
        m.count++;
        m.pupils.add(s.pupilId);
        misconceptions.set(c.misconception, m);
      }
  return { rows, objectives, misconceptions };
}

/** Where to send a pupil who shows a misconception. */
export const NEXT_STEPS: Record<string, { label: string; route: string }> = {
  'and-or-confusion': { label: 'Two-key safety press (AND practice)', route: '/systemscraft/logic/machine' },
  'input-not-connected': { label: 'LogicCraft free build', route: '/systemscraft/logic/sandbox' },
  'incorrect-logic': { label: 'Automatic shop door (NOT practice)', route: '/systemscraft/logic/door' },
  'output-always-on': { label: 'LogicCraft free build', route: '/systemscraft/logic/sandbox' },
  'sequence-order': { label: 'Control the traffic (guided PRIMM)', route: '/codecraft/traffic/sequence' },
  'no-iteration': { label: 'Python challenge: times table', route: '/codecraft/challenge/times-table' },
  'boundary-value': { label: 'Python challenge: pass or fail boundaries', route: '/codecraft/challenge/pass-or-fail' },
  'no-trigger-rule': { label: 'Smart home rules', route: '/emerging/iot/smart-home' },
  'ignores-sensor': { label: 'Sensor-controlled junction', route: '/codecraft/traffic/sensor' },
  'no-hysteresis': { label: 'Smart thermostat: switching margin', route: '/systemscraft/embedded/thermostat' },
  'no-off-rule': { label: 'Greenhouse automation rules', route: '/emerging/iot/greenhouse' },
  'default-credentials': { label: 'CyberCraft firewall mission', route: '/cybercraft/firewall.html' },
  'device-wrong-place': { label: 'Smart home: placing sensors', route: '/emerging/iot/smart-home' },
};

export const MISCONCEPTIONS: Record<string, string> = {
  'and-or-confusion': 'Uses OR where both conditions must be true (AND).',
  'output-always-on': 'Output is always on: inputs not affecting it.',
  'input-not-connected': 'A sensor or switch is placed but not wired in.',
  'incorrect-logic': 'Circuit gives the wrong output for some inputs.',
  'sequence-order': 'Traffic light colours in the wrong order.',
  'incomplete-sequence': 'Sequence stops before a full cycle.',
  'wait-timing': 'Misreads what wait() controls.',
  'no-iteration': 'Copies code instead of using a loop.',
  'ignores-sensor': 'Program does not react to the sensor input.',
  'no-selection': 'No if statement on the sensor.',
  'process-as-device': 'Confuses a process (decision) with a device.',
  'ipo-confusion': 'Mixes up inputs and outputs.',
  'no-setback': 'No lower night target, so energy is wasted.',
  'no-hysteresis': 'No switching margin, so the boiler cycles rapidly.',
  'embedded-general-purpose': 'Thinks embedded systems are general-purpose computers.',
  'device-not-connected': 'Device added but not connected to the controller.',
  'device-wrong-place': 'Puts a sensor or device in a room where it cannot do its job.',
  'threshold-too-late': 'Automation threshold set too late to keep conditions safe.',
  'no-vent-rule': 'No rule controls the vent.',
  'no-off-rule': 'A rule turns an actuator on but nothing turns it off.',
  'default-credentials': 'Leaves the default password on a connected device.',
  'no-trigger-rule': 'No rule reacts to the sensor, so nothing happens.',
  'runtime-error': 'The program stops with an error for some inputs.',
  'boundary-value': 'Gets the boundary value wrong (for example > instead of >=).',
};
