// Activity registry. One activity definition is written once and reused as a
// standalone lab task, a step in a mission pathway, or an item inside a
// teacher's assignment. The place it is used only changes the mode and the
// feedback policy, never the definition.

export type LabId = 'logiccraft' | 'codecraft' | 'embedded' | 'iot' | 'systemscraft';

/** How the activity is being used. Demonstration may reveal answers. */
export type Mode = 'demonstration' | 'guided' | 'independent' | 'exam';

/**
 * What the pupil sees after checking:
 * - full: every criterion with explanation and hints
 * - criteria: which criteria passed, with explanation, no hints
 * - score: marks only
 * - none: nothing until the teacher releases results
 */
export type FeedbackPolicy = 'full' | 'criteria' | 'score' | 'none';

export type Criterion = {
  id: string;
  /** Pupil-facing description of what is tested. */
  label: string;
  marks: number;
  objective: string;
};

export type CriterionResult = {
  id: string;
  label: string;
  met: boolean;
  marks: number;
  awarded: number;
  objective: string;
  /** Why it passed or failed, written for the pupil. */
  feedback: string;
  /** A next step when it failed. Hidden unless the policy is "full". */
  hint?: string;
  /** Misconception tag used in teacher reports. */
  misconception?: string;
};

export type MarkResult = {
  score: number;
  max: number;
  criteria: CriterionResult[];
  /** Deterministic marking or a rubric that needs the teacher. */
  method: 'deterministic' | 'rubric';
};

export type ActivityDefinition<Artefact = unknown> = {
  id: string;
  /** Bumped whenever the brief, tests or marks change. Submissions keep it. */
  version: number;
  lab: LabId;
  title: string;
  summary: string;
  /** Pupil-facing requirements, in order. */
  requirements: string[];
  objectives: string[];
  /** Components or API calls the pupil may use. */
  allowed: string[];
  criteria: Criterion[];
  defaultMode: Mode;
  defaultFeedback: FeedbackPolicy;
  /** Starting artefact (empty circuit, starter code, default rules). */
  initial: () => Artefact;
  /** Deterministic marking of a saved artefact. Pure, no DOM. */
  mark: (artefact: Artefact) => MarkResult;
  /** Route that opens the activity in its lab. */
  route: string;
  estimatedMinutes: number;
};

const registry = new Map<string, ActivityDefinition<any>>();

export function register<A>(def: ActivityDefinition<A>) {
  const key = `${def.id}@${def.version}`;
  registry.set(key, def);
  const latest = registry.get(def.id);
  if (!latest || latest.version <= def.version) registry.set(def.id, def);
  return def;
}

export function activity(id: string, version?: number) {
  return registry.get(version ? `${id}@${version}` : id);
}

export function allActivities() {
  return [...registry.entries()]
    .filter(([key]) => !key.includes('@'))
    .map(([, def]) => def);
}

/** Shapes a mark result for the pupil according to the feedback policy. */
export function visibleFeedback(result: MarkResult, policy: FeedbackPolicy) {
  if (policy === 'none') return null;
  if (policy === 'score') return { ...result, criteria: [] };
  if (policy === 'criteria')
    return {
      ...result,
      criteria: result.criteria.map(({ hint: _hint, ...c }) => c),
    };
  return result;
}

export function sumCriteria(
  criteria: Criterion[],
  checks: Record<string, { met: boolean; feedback: string; hint?: string; misconception?: string }>,
  method: MarkResult['method'] = 'deterministic',
): MarkResult {
  const rows = criteria.map((c) => {
    const r = checks[c.id] ?? { met: false, feedback: 'Not checked.' };
    return {
      ...c,
      met: r.met,
      awarded: r.met ? c.marks : 0,
      feedback: r.feedback,
      hint: r.met ? undefined : r.hint,
      misconception: r.met ? undefined : r.misconception,
    };
  });
  return {
    score: rows.reduce((s, r) => s + r.awarded, 0),
    max: criteria.reduce((s, c) => s + c.marks, 0),
    criteria: rows,
    method,
  };
}
