// Evidence-based mastery and rule-based recommendations. No AI inference:
// every rule here can be read and checked by a teacher.
import type { Item, TopicArea } from './types';
import { allItems, findItems, getItem } from './bank';
import type { Attempt, ExamState } from './store';

export type Mastery =
  | 'Beginner'
  | 'Developing'
  | 'Secure'
  | 'Advanced'
  | 'Master';
export const MASTERY_LEVELS: Mastery[] = [
  'Beginner',
  'Developing',
  'Secure',
  'Advanced',
  'Master',
];

export type TopicEvidence = {
  available: number;
  attempted: number; // distinct items with an attempt
  completed: number; // distinct items with full marks at least once
  marks: number; // first-attempt marks (weighted)
  max: number;
  accuracy: number | null; // 0–1, first attempts only
  coverage: number; // share of sub-topics with evidence
  multiMarkShare: number; // share of evidence from items worth 2+ marks
  mastery: Mastery | null; // null: not enough evidence yet
  why: string;
};

const first = (list?: Attempt[]) => list?.find((a) => !a.pending);
/** Guided work (full support) shows progress but is never evidence of mastery. */
const firstUnaided = (list?: Attempt[]) =>
  list?.find((a) => !a.pending && a.support !== 'full');

export function topicEvidence(
  topic: TopicArea,
  state: ExamState,
): TopicEvidence {
  const pool = findItems({ topic: topic.id });
  let marks = 0;
  let max = 0;
  let multi = 0;
  let attempted = 0;
  let completed = 0;
  let higher = 0;
  const subtopics = new Set<string>();
  let guidedOnly = 0;
  for (const item of pool) {
    const list = state.attempts[item.id];
    const a = firstUnaided(list);
    if (!a) {
      if (first(list)) guidedOnly++;
      continue;
    }
    attempted++;
    if (list!.some((x) => !x.pending && x.score === x.max)) completed++;
    // Self-assessed marks count half: they are honest effort, not verified.
    const weight = a.auto ? 1 : 0.5;
    marks += a.score * weight;
    max += a.max * weight;
    if (item.marks >= 2) multi += a.max * weight;
    if (item.difficulty === 3 && a.score / a.max >= 0.6) higher++;
    subtopics.add(item.subtopic);
  }
  const accuracy = max ? marks / max : null;
  const coverage = subtopics.size / topic.subtopics.length;
  const multiMarkShare = max ? multi / max : 0;
  let mastery: Mastery | null = null;
  let why = '';
  if (attempted < 3 || max < 6) {
    why = guidedOnly
      ? `${guidedOnly} questions answered with full support. Answer some with less help to see a mastery level.`
      : 'Answer at least three questions worth six marks in total to see a mastery level.';
  } else {
    const acc = accuracy!;
    mastery =
      acc < 0.4
        ? 'Beginner'
        : acc < 0.6
          ? 'Developing'
          : acc < 0.75
            ? 'Secure'
            : acc < 0.9
              ? 'Advanced'
              : 'Master';
    // Each cap only ever lowers the level, so the strictest one wins.
    const cap = (level: Mastery, reason: string) => {
      if (MASTERY_LEVELS.indexOf(mastery!) > MASTERY_LEVELS.indexOf(level)) {
        mastery = level;
        why = reason;
      }
    };
    if (multiMarkShare < 0.3)
      cap(
        'Developing',
        'Most of your evidence is from one-mark questions. Try multi-mark questions to move beyond Developing.',
      );
    if (coverage < 0.5)
      cap(
        'Developing',
        'Practise more of the sub-topics to move beyond Developing.',
      );
    if (coverage < 0.75)
      cap(
        'Secure',
        'Cover at least three quarters of the sub-topics to reach Advanced.',
      );
    if (higher === 0)
      cap(
        'Advanced',
        'Score well on a challenging (three-star) question to reach Master.',
      );
    if (coverage < 1)
      cap('Advanced', 'Show evidence in every sub-topic to reach Master.');
    if (!why)
      why = `Based on ${attempted} questions: ${Math.round(acc * 100)}% of marks on first attempts.`;
  }
  return {
    available: pool.length,
    attempted,
    completed,
    marks,
    max,
    accuracy,
    coverage,
    multiMarkShare,
    mastery,
    why,
  };
}

// ----------------------------------------------------------- misconceptions

export type Rule = {
  tag: string;
  title: string;
  advice: string;
  practice: { label: string; filter: Parameters<typeof findItems>[0] };
  technique?: string; // command word to study
};

export const rules: Rule[] = [
  {
    tag: 'mindmap-levels',
    title: 'Main nodes and sub-nodes',
    advice:
      'A main node groups related ideas; a sub-node is one specific detail. Ask: “Is this a heading or an example?”',
    practice: {
      label: 'Mind-map hierarchy practice',
      filter: { tag: 'mindmap-levels' },
    },
  },
  {
    tag: 'explain-development',
    title: 'Developing an explanation',
    advice:
      'You often identify a point without explaining its effect. After each point, add “so…” or “which means…” and link it to the people in the scenario.',
    practice: { label: 'Explain questions', filter: { command: 'explain' } },
    technique: 'explain',
  },
  {
    tag: 'validation-verification',
    title: 'Validation or verification?',
    advice:
      'Validation checks data is sensible (range, presence, format). Verification checks it was entered accurately (double entry, visual check).',
    practice: {
      label: 'Validation and verification',
      filter: { tag: 'validation-verification' },
    },
  },
  {
    tag: 'extended-response',
    title: 'Extended responses',
    advice:
      'Plan each factor in the question, give both sides with developed points, use the scenario, and finish with a supported judgement.',
    practice: {
      label: '9-mark questions',
      filter: { kind: 'written', command: 'discuss' },
    },
    technique: 'discuss',
  },
  {
    tag: 'design-tool-purpose',
    title: 'Choosing the right design tool',
    advice:
      'Wireframe: layout with no colour. Visualisation diagram: finished look with annotations. Flowchart: steps in order. Mind map: ideas around a theme.',
    practice: {
      label: 'Design tool practice',
      filter: { topic: 'r050-ta1', style: ['knowledge', 'guided'] },
    },
  },
  {
    tag: 'flowchart-symbols',
    title: 'Flowchart symbols',
    advice:
      'Oval: start/end. Rectangle: process. Diamond: decision. Parallelogram: input/output.',
    practice: {
      label: 'Flowchart questions',
      filter: { subtopic: 'ta1-flow' },
    },
  },
  {
    tag: 'data-types',
    title: 'Data types',
    advice:
      'Codes with leading zeros or letters are text/alphanumeric. Whole counts are integer. Averages are real. Two states are Boolean.',
    practice: { label: 'Data type questions', filter: { tag: 'data-types' } },
  },
  {
    tag: 'validation-checks',
    title: 'Validation checks',
    advice:
      'Presence: not blank. Range: between limits. Length: number of characters. Format: follows a pattern.',
    practice: {
      label: 'Validation questions',
      filter: { tag: 'validation-checks' },
    },
  },
  {
    tag: 'test-data',
    title: 'Test data and testing',
    advice:
      'Valid is accepted, invalid is rejected, extreme sits on the boundary and is accepted. Technical and user testing are types of testing, not test data.',
    practice: {
      label: 'Testing questions',
      filter: { subtopic: 'ta3-testing' },
    },
  },
  {
    tag: 'primary-secondary',
    title: 'Primary and secondary data',
    advice:
      'Primary: you collect it yourself for this purpose. Secondary: someone else collected it.',
    practice: { label: 'Data collection', filter: { subtopic: 'ta3-collect' } },
  },
  {
    tag: 'virus-worm',
    title: 'Virus or worm?',
    advice:
      'A virus needs a host file and a user to run it. A worm spreads across a network on its own.',
    practice: { label: 'Malware questions', filter: { tag: 'virus-worm' } },
    technique: 'compare',
  },
  {
    tag: 'malware-social',
    title: 'Malware or social engineering?',
    advice:
      'Phishing, pretexting and shoulder surfing trick people. Malware is software.',
    practice: { label: 'Threats', filter: { subtopic: 'ta4-threats' } },
  },
  {
    tag: 'malware-types',
    title: 'Types of malware',
    advice:
      'Match the clue to the type: encrypts files = ransomware; spreads alone = worm; needs a file opened = virus; pretends to be useful = trojan; spies = spyware; adverts = adware; controlled computers = botnet.',
    practice: {
      label: 'Malware questions',
      filter: { tag: 'malware-types' },
    },
  },
  {
    tag: 'physical-logical',
    title: 'Physical or logical security',
    advice:
      'Physical measures stop people reaching hardware (locks, biometrics, RFID). Logical measures are software (firewalls, encryption, permissions).',
    practice: {
      label: 'Prevention measures',
      filter: { subtopic: 'ta4-prevent' },
    },
  },
  {
    tag: 'hacker-permission',
    title: 'Hacker types',
    advice:
      'Only white hat hackers have permission. Grey hat hackers may not mean harm but still have no permission.',
    practice: { label: 'Threats', filter: { tag: 'hacker-permission' } },
  },
  {
    tag: 'legislation',
    title: 'Which law?',
    advice:
      'Computer Misuse Act: unauthorised access. Data Protection Act: personal data. Copyright, Designs and Patents Act: creative work.',
    practice: { label: 'Legislation', filter: { subtopic: 'ta4-law' } },
  },
  {
    tag: 'rest-transit',
    title: 'Data at rest and in transit',
    advice:
      'At rest: stored on a device. In transit: being sent across a network.',
    practice: {
      label: 'At rest and in transit',
      filter: { tag: 'rest-transit' },
    },
  },
  {
    tag: 'connectivity',
    title: 'Types of connectivity',
    advice:
      'Bluetooth pairs nearby devices. Wi-Fi connects to a router. 4G/5G uses the mobile network. A hotspot shares a phone’s mobile data. Read what the scenario has available.',
    practice: { label: 'Connectivity', filter: { tag: 'connectivity' } },
  },
  {
    tag: 'comms-type-channel',
    title: 'Communication types and channels',
    advice:
      'Types are what you make (leaflet, video, website). Channels are how it is delivered (email, messaging, cloud, VoIP).',
    practice: {
      label: 'Digital communications',
      filter: { topic: 'r050-ta5' },
    },
  },
  {
    tag: 'ioe-interaction',
    title: 'D2D and H2D',
    advice:
      'Device to device: no person involved. Human to device: a person gives the device a command.',
    practice: { label: 'IoE interactions', filter: { tag: 'ioe-interaction' } },
  },
  {
    tag: 'ioe-pillars',
    title: 'Pillars of the IoE',
    advice:
      'Things are devices, people use them, data is what they send, processes are the rules that act on the data.',
    practice: { label: 'IoE pillars', filter: { subtopic: 'ta6-use' } },
  },
  {
    tag: 'secure-destruction',
    title: 'Destroying data securely',
    advice:
      'Deleting or formatting leaves data recoverable. Use overwriting software, a magnetic wipe or physical destruction.',
    practice: {
      label: 'Prevention measures',
      filter: { tag: 'secure-destruction' },
    },
  },
];

export type Recommendation = { rule: Rule; count: number; items: Item[] };

/** Misconceptions seen at least twice (or once in a multi-mark item), most frequent first. */
export function recommendations(state: ExamState): Recommendation[] {
  const counts = new Map<string, number>();
  for (const [id, list] of Object.entries(state.attempts)) {
    const item = getItem(id);
    for (const a of list)
      for (const t of a.tags ?? [])
        counts.set(t, (counts.get(t) ?? 0) + (item && item.marks >= 4 ? 2 : 1));
  }
  return rules
    .map((rule) => ({
      rule,
      count: counts.get(rule.tag) ?? 0,
      items: findItems({ ...rule.practice.filter, qualification: 'j836-r050' }),
    }))
    .filter((r) => r.count >= 2 && r.items.length)
    .sort((a, b) => b.count - a.count);
}

/** The next activity: unfinished review first, then the weakest topic, then new topics. */
export function nextActivity(state: ExamState, topics: TopicArea[]) {
  const recs = recommendations(state);
  if (recs.length)
    return {
      kind: 'revision' as const,
      label: recs[0].rule.title,
      detail: recs[0].rule.advice,
    };
  const ev = topics.map((t) => ({ t, e: topicEvidence(t, state) }));
  const started = ev.filter(
    (x) => x.e.attempted > 0 && x.e.attempted < x.e.available,
  );
  started.sort((a, b) => (a.e.accuracy ?? 0) - (b.e.accuracy ?? 0));
  if (started.length)
    return {
      kind: 'topic' as const,
      topic: started[0].t,
      label: `Continue ${started[0].t.code}`,
      detail: started[0].t.title,
    };
  const fresh = ev.find((x) => x.e.attempted === 0);
  if (fresh)
    return {
      kind: 'topic' as const,
      topic: fresh.t,
      label: `Start ${fresh.t.code}`,
      detail: fresh.t.title,
    };
  return {
    kind: 'mock' as const,
    label: 'Try a full mock paper',
    detail: '70 marks · 90 minutes',
  };
}

export const totals = (state: ExamState) => {
  let attempted = 0,
    completed = 0,
    marks = 0,
    max = 0;
  for (const item of allItems) {
    const list = state.attempts[item.id];
    const a = first(list);
    if (!a) continue;
    attempted++;
    if (list!.some((x) => !x.pending && x.score === x.max)) completed++;
    const best = Math.max(
      ...list!.filter((x) => !x.pending).map((x) => x.score),
    );
    marks += best;
    max += a.max;
  }
  return { attempted, completed, marks, max };
};

// ------------------------------------------------- progress breakdowns
type Tally = { marks: number; max: number; n: number };
const add = (m: Map<string, Tally>, k: string, a: Attempt) => {
  const t = m.get(k) ?? { marks: 0, max: 0, n: 0 };
  t.marks += a.score;
  t.max += a.max;
  t.n++;
  m.set(k, t);
};

/** First-attempt results split by support level, command word and spec point. */
export function breakdown(state: ExamState) {
  const support = new Map<string, Tally>();
  const command = new Map<string, Tally>();
  const spec = new Map<string, Tally>();
  let improved = 0;
  let retried = 0;
  let firstSum = 0;
  let bestSum = 0;
  for (const [id, list] of Object.entries(state.attempts)) {
    const item = getItem(id);
    const done = list.filter((a) => !a.pending);
    const a = done[0];
    if (!item || !a || item.qualification === 'j277') continue; // J277 has its own page
    add(support, a.support ?? 'none', a);
    if (item.command) add(command, item.command, a);
    if (item.spec) add(spec, item.spec, a);
    if (done.length > 1) {
      retried++;
      const best = Math.max(...done.map((x) => x.score));
      if (best > a.score) improved++;
      firstSum += a.score / a.max;
      bestSum += best / a.max;
    }
  }
  return {
    support,
    command,
    spec,
    improvement: {
      retried,
      improved,
      first: retried ? firstSum / retried : null,
      best: retried ? bestSum / retried : null,
    },
  };
}
