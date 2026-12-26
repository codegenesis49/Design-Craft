// Original sound effects and music, played note by note with the Web Audio
// API. No audio files, no samples and no network requests.

export type Sound =
  | 'pop'
  | 'count'
  | 'go'
  | 'lock'
  | 'tick'
  | 'allin'
  | 'reveal'
  | 'correct'
  | 'wrong'
  | 'whoosh'
  | 'drumroll'
  | 'fanfare'
  | 'streak'
  | 'coin'
  | 'jump'
  | 'bump';
export type Tune = 'lobby' | 'question';

type Ctx = BaseAudioContext;
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

let noiseBuffer: { ctx: Ctx; buffer: AudioBuffer } | null = null;
function noise(ctx: Ctx) {
  if (noiseBuffer?.ctx === ctx) return noiseBuffer.buffer;
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noiseBuffer = { ctx, buffer };
  return buffer;
}

/** One note that swells quickly and dies away. */
function note(
  ctx: Ctx,
  out: AudioNode,
  at: number,
  midi: number,
  length: number,
  volume: number,
  type: OscillatorType = 'triangle',
  slideTo?: number,
) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(hz(midi), at);
  if (slideTo !== undefined)
    o.frequency.exponentialRampToValueAtTime(hz(slideTo), at + length * 0.8);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(volume, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + length + 0.02);
}

/** A burst of filtered noise: drums, whooshes and sparkle. */
function hiss(
  ctx: Ctx,
  out: AudioNode,
  at: number,
  length: number,
  volume: number,
  from: number,
  to = from,
) {
  const s = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  s.buffer = noise(ctx);
  s.loop = true;
  f.type = 'bandpass';
  f.Q.value = 0.9;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(to, at + length);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(volume, at + length * 0.2);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  s.connect(f).connect(g).connect(out);
  s.start(at, Math.random() * 0.5);
  s.stop(at + length + 0.02);
}

/** A round bell: a note with a quiet octave and twelfth above it. */
function bell(ctx: Ctx, out: AudioNode, at: number, midi: number, length: number, volume: number) {
  note(ctx, out, at, midi, length, volume, 'sine');
  note(ctx, out, at, midi + 12, length * 0.6, volume * 0.35, 'sine');
  note(ctx, out, at, midi + 19, length * 0.35, volume * 0.18, 'sine');
}

/** Schedules one effect. `level` raises the streak sound as the run grows. */
export function schedule(ctx: Ctx, out: AudioNode, kind: Sound, at: number, level = 1) {
  switch (kind) {
    case 'pop': // a player drops into the lobby
      note(ctx, out, at, 60 + (level % 5) * 2, 0.14, 0.3, 'sine', 77 + (level % 5) * 2);
      note(ctx, out, at + 0.09, 84, 0.1, 0.1, 'sine');
      break;
    case 'count':
      bell(ctx, out, at, 67, 0.28, 0.3);
      hiss(ctx, out, at, 0.05, 0.12, 3000);
      break;
    case 'go':
      [67, 71, 74, 79].forEach((n, i) => note(ctx, out, at + i * 0.035, n, 0.55, 0.16, 'sawtooth'));
      hiss(ctx, out, at, 0.5, 0.2, 700, 6000);
      break;
    case 'lock': // answer chosen: a soft double click, never right or wrong
      note(ctx, out, at, 72, 0.09, 0.22, 'triangle');
      note(ctx, out, at + 0.08, 79, 0.14, 0.22, 'triangle');
      break;
    case 'tick':
      note(ctx, out, at, 88, 0.05, 0.16, 'square');
      note(ctx, out, at, 64, 0.06, 0.16, 'triangle');
      break;
    case 'allin':
      [72, 76, 79, 84].forEach((n, i) => bell(ctx, out, at + i * 0.07, n, 0.4, 0.16));
      break;
    case 'reveal':
      hiss(ctx, out, at, 0.35, 0.22, 500, 5000);
      [60, 67, 72, 76].forEach((n) => note(ctx, out, at + 0.28, n, 0.9, 0.12, 'triangle'));
      bell(ctx, out, at + 0.28, 88, 0.8, 0.12);
      break;
    case 'correct':
      [76, 80, 83, 88].forEach((n, i) => bell(ctx, out, at + i * 0.08, n, 0.45, 0.2));
      break;
    case 'wrong': // a gentle wobble down, not a harsh buzzer
      note(ctx, out, at, 58, 0.24, 0.24, 'triangle', 54);
      note(ctx, out, at + 0.2, 53, 0.4, 0.24, 'triangle', 48);
      break;
    case 'whoosh':
      hiss(ctx, out, at, 0.45, 0.8, 400, 4200);
      break;
    case 'drumroll':
      for (let i = 0; i < 30; i++)
        hiss(ctx, out, at + i * 0.05, 0.07, 0.25 + i * 0.022, 260 + (i % 2) * 60);
      break;
    case 'fanfare': {
      const tune: [number, number, number][] = [
        [0, 67, 0.16], [0.16, 67, 0.1], [0.28, 72, 0.3], [0.56, 71, 0.16],
        [0.72, 72, 0.16], [0.88, 76, 0.34], [1.2, 79, 0.9],
      ];
      for (const [t, n, d] of tune) {
        note(ctx, out, at + t, n, d + 0.18, 0.15, 'sawtooth');
        note(ctx, out, at + t, n - 12, d + 0.18, 0.13, 'square');
      }
      [60, 64, 67].forEach((n) => note(ctx, out, at + 1.2, n, 1.2, 0.09, 'sawtooth'));
      hiss(ctx, out, at + 1.2, 1.1, 0.16, 7000);
      break;
    }
    case 'coin': // short and quiet, as many play in a row
      note(ctx, out, at, 83 + (level % 6), 0.06, 0.09, 'sine');
      note(ctx, out, at + 0.045, 90 + (level % 6), 0.13, 0.09, 'sine');
      break;
    case 'jump':
      note(ctx, out, at, 60, 0.16, 0.14, 'triangle', 74);
      break;
    case 'bump':
      note(ctx, out, at, 50, 0.22, 0.3, 'triangle', 38);
      hiss(ctx, out, at, 0.14, 0.2, 500);
      break;
    case 'streak': {
      // Ignite, climb, land. Longer runs start higher and climb further.
      const base = 64 + Math.min(level, 8);
      hiss(ctx, out, at, 0.5, 0.24, 300, 3200);
      const steps = [0, 4, 7, 12, 16, 19, 24].slice(0, Math.min(7, 3 + Math.ceil(level / 2)));
      steps.forEach((s, i) => bell(ctx, out, at + 0.3 + i * 0.075, base + s, 0.4, 0.17));
      const land = at + 0.36 + steps.length * 0.075;
      note(ctx, out, land, 48, 0.3, 0.34, 'sine', 33);
      [0, 4, 7].forEach((s) => note(ctx, out, land, base + s, 0.8, 0.1, 'triangle'));
      hiss(ctx, out, land, 0.6, 0.09, 8000);
    }
  }
}

// Eight bars of chords each. Lobby is bouncy, the question tune is sparser and
// leaves room to think.
const LOBBY = {
  bpm: 112,
  chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62], [57, 60, 64], [50, 53, 57], [53, 57, 60], [55, 59, 64]],
  lead: '4.24.7.42.0.2.4.|7.75.4.2..0.2...|4.24.7.9b.9.7.4.|2.42.0.2.7......',
};
const QUESTION = {
  bpm: 100,
  chords: [[50, 53, 57], [50, 53, 57], [46, 50, 53], [46, 50, 53], [43, 46, 50], [43, 46, 50], [45, 49, 52], [45, 49, 52]],
  lead: '0...3...7...5...|0...3...8...7...|0...3...7...a...|b...7...2.......',
};
const digit = (c: string) => (c === '.' || c === undefined ? null : parseInt(c, 16));

/** Schedules sixteenth-note number `step` of a tune. */
export function tuneStep(ctx: Ctx, out: AudioNode, tune: Tune, step: number, at: number, urgent = false) {
  const t = tune === 'lobby' ? LOBBY : QUESTION;
  const bar = Math.floor(step / 16) % 8;
  const s = step % 16;
  const chord = t.chords[bar];
  if (tune === 'lobby') {
    if (s % 8 === 0) note(ctx, out, at, 36, 0.2, 0.3, 'sine', 24);
    if (s % 8 === 4) hiss(ctx, out, at, 0.12, 0.13, 1800);
    if (s % 4 === 2) hiss(ctx, out, at, 0.04, 0.07, 9000);
    if ([0, 3, 6, 10, 12].includes(s)) note(ctx, out, at, chord[0] - 12, 0.2, 0.2, 'triangle');
    if (s % 4 === 2) chord.forEach((n) => note(ctx, out, at, n + 12, 0.12, 0.045, 'square'));
  } else {
    if (s % 8 === 0) note(ctx, out, at, chord[0] - 12, 0.5, 0.22, 'triangle');
    if (s % 4 === 0) hiss(ctx, out, at, 0.03, 0.08, 6000);
    if (s % 2 === 0) note(ctx, out, at, chord[(s / 2) % 3] + 12, 0.16, 0.06, 'triangle');
    if (urgent && s % 2 === 0) note(ctx, out, at, 76, 0.04, 0.06, 'square');
  }
  const lead = digit(t.lead.split('|')[Math.floor(bar / 2)][s]);
  if (lead !== null && (tune === 'lobby' || bar % 2 === 1))
    bell(ctx, out, at, (tune === 'lobby' ? 72 : 74) + lead, 0.32, tune === 'lobby' ? 0.1 : 0.06);
}
export const stepLength = (tune: Tune, urgent = false) =>
  60 / (tune === 'lobby' ? LOBBY.bpm : QUESTION.bpm * (urgent ? 1.25 : 1)) / 4;

// ------------------------------------------------------------------ player

let shared: { ctx: AudioContext; effects: GainNode; music: GainNode } | null = null;
function player() {
  // Browsers hold sound back until the first click or key press.
  if (typeof AudioContext === 'undefined' || navigator.userActivation?.hasBeenActive === false)
    return null;
  if (!shared) {
    const ctx = new AudioContext();
    const limit = ctx.createDynamicsCompressor();
    const effects = ctx.createGain();
    const music = ctx.createGain();
    effects.gain.value = 0.9;
    music.gain.value = 0.6;
    effects.connect(limit);
    music.connect(limit);
    limit.connect(ctx.destination);
    shared = { ctx, effects, music };
  }
  if (shared.ctx.state === 'suspended') void shared.ctx.resume().catch(() => undefined);
  return shared;
}

export function playSound(kind: Sound, level?: number) {
  const p = player();
  // Queued sounds would all play at once after the first click, so skip them.
  if (!p || p.ctx.state !== 'running') return;
  schedule(p.ctx, p.effects, kind, p.ctx.currentTime + 0.02, level);
}

/** Starts a tune and returns how to change or stop it. */
export function startTune(tune: Tune) {
  let step = 0;
  let next = 0;
  let urgent = false;
  let bus: GainNode | null = null;
  const id = window.setInterval(() => {
    const p = player();
    if (!p || p.ctx.state !== 'running') return;
    if (!bus) {
      bus = p.ctx.createGain();
      bus.connect(p.music);
    }
    const now = p.ctx.currentTime;
    // After a pause (a hidden tab, for example) carry on from now.
    if (next < now) next = now + 0.05;
    while (next < now + 0.3) {
      tuneStep(p.ctx, bus, tune, step++, next, urgent);
      next += stepLength(tune, urgent);
    }
  }, 100);
  return {
    hurry: (on: boolean) => {
      urgent = on;
    },
    stop: () => {
      window.clearInterval(id);
      if (!bus || !shared) return;
      const now = shared.ctx.currentTime;
      bus.gain.setTargetAtTime(0, now, 0.08);
      const old = bus;
      window.setTimeout(() => old.disconnect(), 800);
    },
  };
}
