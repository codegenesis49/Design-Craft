// The rules of Cache Dash, without any drawing: running, jumping, coins,
// obstacles, answer gates and the rival racers. Distances are in metres and
// times in seconds, so the same run can be tested without a screen.
import type { GateQuestion } from './questions';

export type Mode = 'race' | 'endless';
export type Pace = 'gentle' | 'normal' | 'fast';
export type Options = {
  mode: Mode;
  pace: Pace;
  /** Seconds to read are worked out from the wording, or there is no limit. */
  untimed: boolean;
};
export type Phase = 'ready' | 'run' | 'read' | 'dash' | 'explain' | 'finished' | 'over';
export type Thing = {
  id: number;
  kind: 'coin' | 'low' | 'high' | 'block';
  lane: number;
  z: number;
  y: number;
  /** Set when it has been collected or knocked over. */
  gone?: number;
};
export type Rival = { name: string; dist: number; pace: number; surge: number };
export type Answered = { q: GateQuestion; chose: number | null; right: boolean };
export type Event =
  | 'coin' | 'jump' | 'slide' | 'move' | 'hit' | 'question' | 'right' | 'wrong' | 'finished' | 'over' | 'heart' | 'overtake';

export const LANE = 2.6;
export const laneX = (lane: number) => (lane - 1) * LANE;
const SPEED: Record<Pace, number> = { gentle: 10, normal: 13.5, fast: 17 };
export const HEARTS = 3;
export const RACE_QUESTIONS = 8;
/** How far ahead the gates wait while a question is being read. */
export const GATE_AHEAD = 27;
const SECTION = 125; // running between two questions
const FINISH_AFTER = 70;
const JUMP = 9.4;
const GRAVITY = 25;
const SLIDE = 0.75;
export const SAFE = 1.6; // no second bump straight after the first

/** Small repeatable random numbers, so a test can replay a track. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Time to read a question: a slow reader's pace, plus time to think. */
export function readingTime(q: GateQuestion) {
  const words = [q.ask, q.item ?? '', ...q.options.map((o) => o ?? '')].join(' ').split(/\s+/).filter(Boolean).length;
  return Math.round(Math.min(45, Math.max(10, 6 + words * 0.6)));
}

export type Game = ReturnType<typeof createGame>;

export function createGame(questions: GateQuestion[], options: Options, seed = Date.now()) {
  if (!questions.length) throw new Error('No questions');
  const random = seeded(seed);
  const pick = (n: number) => Math.floor(random() * n);
  const base = SPEED[options.pace];
  let id = 0;
  let deck = 0;
  let built = 0; // the track is laid out up to here
  let safe = 0;
  let boost = 0;
  let slow = 0;
  let airborne = false;
  let place = 0;
  let events: Event[] = [];

  const g = {
    options,
    phase: 'ready' as Phase,
    time: 0, // running time, without reading or explanations
    dist: 0,
    speed: 0,
    lane: 1,
    x: 0,
    y: 0,
    vy: 0,
    sliding: 0,
    /** Counts down after a bump. */
    hurt: 0,
    boosted: false,
    coins: 0,
    hearts: HEARTS,
    streak: 0,
    bestStreak: 0,
    things: [] as Thing[],
    gate: 0, // where the next gates stand
    question: null as GateQuestion | null,
    /** Reading time left and at the start; null when there is no limit. */
    left: null as number | null,
    limit: 0,
    held: false,
    /** The last answer, shown on the gates as they go by. */
    last: null as Answered | null,
    answered: [] as Answered[],
    finish: null as number | null,
    rivals: [] as Rival[],
    place: 1,
    step,
    start,
    left_: () => move(-1),
    right_: () => move(1),
    choose,
    jump,
    slide,
    go,
    hold,
    resume,
  };

  if (options.mode === 'race')
    g.rivals = [['Pixel', 0.94], ['Widget', 1.0], ['Turbo', 1.06]].map(([name, pace]) => ({
      name: name as string,
      pace: pace as number,
      dist: 0,
      surge: random() * 6,
    }));

  function start() {
    if (g.phase !== 'ready') return;
    layOut(30);
    g.phase = 'run';
  }

  /** Puts coins and obstacles on the track from `from` to the next gates. */
  function layOut(from: number) {
    const first = g.answered.length === 0;
    g.gate = from + (first ? 80 : SECTION);
    // Always enough room to land, see the next obstacle and change lane.
    const gap = Math.max(15, speedNow() * 1.25);
    let row = 0;
    let free = 1;
    // Nothing stands in the last stretch, where the question appears.
    for (let z = from; z < g.gate - GATE_AHEAD - 6; z += gap, row++) {
      const kind = first ? ['coins', 'low', 'block', 'high'][row % 4] : ['low', 'high', 'block', 'block', 'low', 'coins'][pick(6)];
      if (kind === 'low' || kind === 'high') {
        // Across every lane, or with one way round.
        const open = first || random() < 0.45 ? -1 : pick(3);
        for (let l = 0; l < 3; l++) if (l !== open) add(kind, l, z);
        free = open < 0 ? free : open;
        if (kind === 'low') for (let i = -2; i <= 2; i++) add('coin', open < 0 ? free : (open + 1) % 3, z + i * 1.5, 1 + Math.cos((i / 2.6) * (Math.PI / 2)) * 1.25);
        else for (let i = 0; i < 4; i++) add('coin', free, z + 3 + i * 1.6, 0.8);
      } else if (kind === 'block') {
        // Never all three lanes: one is always clear.
        free = pick(3);
        const both = first || random() < 0.6;
        for (let l = 0; l < 3; l++) if (l !== free && (both || l === (free + 1) % 3)) add('block', l, z);
        for (let i = -1; i < 4; i++) add('coin', free, z + i * 1.6, 0.8);
      } else for (let i = 0; i < 6; i++) add('coin', free, z + i * 1.6, 0.8);
    }
    built = g.gate;
  }
  const add = (kind: Thing['kind'], lane: number, z: number, y = 0) => g.things.push({ id: id++, kind, lane, z, y });

  function speedNow() {
    // An endless run gets a little faster with every question.
    const grow = options.mode === 'endless' ? Math.min(1.45, 1 + g.answered.length * 0.025) : 1;
    return base * grow * (slow > 0 ? 0.55 : boost > 0 ? 1.4 : 1);
  }

  const canMove = () => g.phase === 'run' || g.phase === 'read' || g.phase === 'dash';
  function move(by: number) {
    if (!canMove()) return;
    const to = Math.min(2, Math.max(0, g.lane + by));
    if (to !== g.lane) events.push('move');
    g.lane = to;
  }
  function choose(lane: number) {
    if ((g.phase !== 'read' && g.phase !== 'dash') || !g.question || g.question.options[lane] === null) return;
    if (g.lane !== lane) events.push('move');
    g.lane = lane;
  }
  function jump() {
    if (g.phase === 'read') return go();
    if (g.phase !== 'run' || airborne) return;
    airborne = true;
    g.sliding = 0;
    g.vy = JUMP;
    events.push('jump');
  }
  function slide() {
    if (g.phase !== 'run') return;
    if (airborne) g.vy = Math.min(g.vy, -14); // drop out of a jump first
    g.sliding = SLIDE;
    events.push('slide');
  }
  /** Stop reading and run for the chosen gate. */
  function go() {
    if (g.phase !== 'read' || g.question?.options[g.lane] === null) return;
    g.phase = 'dash';
  }
  /** Takes the time limit off this question (used while it is read aloud). */
  function hold() {
    if (g.phase === 'read') {
      g.left = null;
      g.held = true;
    }
  }

  function ask() {
    const q = questions[deck++ % questions.length];
    g.question = q;
    g.limit = readingTime(q);
    g.left = options.untimed ? null : g.limit;
    g.held = false;
    g.last = null;
    g.phase = 'read';
    g.gate = g.dist + GATE_AHEAD;
    g.things = g.things.filter((t) => t.z < g.dist);
    events.push('question');
  }

  function judge() {
    const q = g.question!;
    const chose = q.options[g.lane] === null ? null : g.lane;
    const right = chose === q.answer;
    const a = { q, chose, right };
    g.last = a;
    g.answered.push(a);
    g.question = null;
    if (right) {
      g.streak++;
      g.bestStreak = Math.max(g.bestStreak, g.streak);
      g.coins += reward(g.streak);
      boost = 3.2;
      slow = 0;
      if (options.mode === 'endless' && g.streak % 3 === 0 && g.hearts < HEARTS) {
        g.hearts++;
        events.push('heart');
      }
      events.push('right');
      onwards();
    } else {
      g.streak = 0;
      boost = 0;
      if (options.mode === 'endless') g.hearts--;
      g.phase = 'explain';
      events.push('wrong');
    }
  }
  function onwards() {
    g.phase = 'run';
    if (options.mode === 'race' && g.answered.length >= RACE_QUESTIONS) {
      g.finish = g.dist + FINISH_AFTER;
      for (let z = g.dist + 14; z < g.finish - 6; z += 1.8) add('coin', 1 + Math.round(Math.sin(z / 9)), z, 0.8);
      built = g.finish + 100;
    } else layOut(g.dist + 26);
  }
  /** Carries on after an explanation has been read. */
  function resume() {
    if (g.phase !== 'explain') return;
    if (options.mode === 'endless' && g.hearts <= 0) {
      g.phase = 'over';
      events.push('over');
      return;
    }
    slow = 1.6;
    onwards();
  }

  function rivals(dt: number) {
    for (const r of g.rivals) {
      // Each rival speeds up and tires at its own times, and stays in touch.
      const wave = 1 + Math.sin(g.time * 0.35 + r.surge) * 0.07;
      const lead = r.dist - g.dist;
      const near = lead > 35 ? 0.86 : lead < -45 ? 1.12 : 1;
      r.dist += base * 1.04 * r.pace * wave * near * dt;
    }
    const now = 1 + g.rivals.filter((r) => r.dist > g.dist).length;
    if (place && now < place) events.push('overtake');
    place = g.place = now;
  }

  function step(dt: number): Event[] {
    if (g.phase === 'ready' || g.phase === 'explain' || g.phase === 'over') return flush();
    const target = g.phase === 'finished' ? 0 : g.phase === 'read' ? 6 : g.phase === 'dash' ? base * 1.7 : speedNow();
    g.speed += (target - g.speed) * Math.min(1, dt * 5);
    const before = g.dist;
    g.dist += g.speed * dt;
    g.x += (laneX(g.lane) - g.x) * Math.min(1, dt * 13);
    if (airborne) {
      g.vy -= GRAVITY * dt;
      g.y += g.vy * dt;
      if (g.y <= 0) {
        g.y = g.vy = 0;
        airborne = false;
      }
    }
    if (!airborne) g.sliding = Math.max(0, g.sliding - dt);
    safe = Math.max(0, safe - dt);
    g.hurt = safe;

    if (g.phase === 'read') {
      // Everyone jogs while the question is read, so reading slowly costs nothing.
      g.gate += g.dist - before;
      for (const r of g.rivals) r.dist += g.dist - before;
      if (g.left !== null) {
        g.left -= dt;
        if (g.left <= 0) {
          g.left = 0;
          g.phase = 'dash';
        }
      }
      return flush();
    }
    if (g.phase === 'dash') {
      for (const r of g.rivals) r.dist += g.dist - before;
      if (g.dist >= g.gate) judge();
      return flush();
    }
    if (g.phase === 'finished') return flush();

    g.time += dt;
    boost = Math.max(0, boost - dt);
    slow = Math.max(0, slow - dt);
    g.boosted = boost > 0;
    if (g.rivals.length) rivals(dt);

    for (const t of g.things) {
      if (t.gone !== undefined || t.z > g.dist + 1.2) continue;
      if (t.z < before - 1.2) continue;
      const over = Math.abs(g.x - laneX(t.lane)) < (t.kind === 'coin' ? 1.25 : 1.05);
      if (!over) continue;
      if (t.kind === 'coin') {
        if (Math.abs(t.y - (g.y + 0.9)) > 1.3) continue;
        t.gone = g.time;
        g.coins++;
        events.push('coin');
      } else if (t.z <= g.dist + 0.3 && safe === 0) {
        if (t.kind === 'low' && g.y > 0.75) continue;
        if (t.kind === 'high' && g.sliding > 0 && g.y < 0.4) continue;
        t.gone = g.time;
        // The whole row falls together.
        for (const o of g.things) if (o.kind === t.kind && o.z === t.z) o.gone = g.time;
        safe = SAFE;
        slow = 0.9;
        boost = 0;
        if (options.mode === 'endless') g.hearts--;
        events.push('hit');
        if (options.mode === 'endless' && g.hearts <= 0) {
          g.phase = 'over';
          events.push('over');
          return flush();
        }
      }
    }
    g.things = g.things.filter((t) => t.z > g.dist - 14);

    if (g.finish !== null) {
      if (g.dist >= g.finish) {
        g.phase = 'finished';
        g.lane = 1;
        events.push('finished');
      }
    } else if (!airborne && g.dist >= built - GATE_AHEAD) ask();
    return flush();
  }
  const flush = () => {
    const out = events;
    events = [];
    return out;
  };
  return g;
}

/** Coins for a right answer: ten, and more on a run of right answers. */
export const reward = (streak: number) => 10 + Math.min(streak - 1, 5) * 2;

export const ZONES = ['Circuit Park', 'Server City', 'Cloud Coast'] as const;
export const ZONE_LENGTH = 420;
export const zoneAt = (dist: number) => Math.floor(Math.max(0, dist) / ZONE_LENGTH) % ZONES.length;
