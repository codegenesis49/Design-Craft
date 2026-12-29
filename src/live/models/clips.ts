// The characters made in Blender (scripts/avatars/collection) in the games.
// Their movement comes with the file; this chooses the right one and the moment
// in it. Every one has the same moves, so nothing here depends on who it is.
import {
  AnimationMixer, Bone, CircleGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, SkinnedMesh, Vector3, type AnimationAction, type Material,
} from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Acting, Rig, Track } from '../characters3d';
import { flames } from '../flames3d';
import { flat, shape } from '../kit3d';
import { SPECIAL, type Look } from '../look';
import { energy } from '../powers3d';
import { GRADE } from './actor';
import { EMBER, eyeLight } from './glow';
import { STORM, leafStorm } from './leaves';

/** The avatars made this way. `scale` gives each a good height in the games. */
export const CLIPS: Record<string, { name: string; scale: number; crown: number; fire?: typeof EMBER; storm?: boolean }> = {
  '36': { name: 'ares', scale: 1.36, crown: 0.86, fire: EMBER },
  '37': { name: 'smiley', scale: 1.84, crown: 1.2 },
  '38': { name: 'scout', scale: 1.66, crown: 0.76, storm: true },
};

/** The games put a seat this high above a character's floor (`gifts3d.ts`). */
const GAME_SEAT = 0.84;
/** Moves that go round and round. The rest stop at their end. */
const ROUND = /^(Idle|Run|Sprint|Sit|Dance\d)$/;
/** Seconds into a move for a picture that does not move. */
const STILL: Record<string, number> = { Victory: 99, Defeat: 99, Dance0: 0.46, Dance1: 1.9, Dance2: 1.9, Dance3: 0, Dance4: 0.28, Dance5: 0.52, Dance6: 0.36, Dance7: 1.6 };
/** When the feet leave the floor and touch it again in `Jump`. */
const TAKE_OFF = 0.2;
const TOUCH = 0.83;
const AIR = (2 * 9.4) / 25; // seconds, from the jump and gravity in Cache Dash
const DROP = 0.34;
const Y = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);

const dressed = new WeakSet<GLTF>();
/** Once for each file: the light of the games, and eyes that burn. */
function dress(file: GLTF, fire?: typeof EMBER) {
  if (dressed.has(file)) return;
  dressed.add(file);
  const done = new Set<Material>();
  file.scene.traverse((o) => {
    if (!(o instanceof SkinnedMesh)) return;
    const m = o.material as MeshStandardMaterial;
    if (fire && m.name === 'features') {
      m.color.set('#000000');
      eyeLight(o, m, fire, true);
      return;
    }
    if (done.has(m)) return;
    done.add(m);
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `${GRADE}\n#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'clips';
  });
}

type Now = { name: string; time: number };

class Player {
  readonly root: Group;
  readonly bones: Record<string, Bone> = {};
  /** How fast the ground passes in the two runs. */
  readonly speed: Record<string, number> = {};
  private readonly mixer: AnimationMixer;
  private readonly actions: Record<string, AnimationAction> = {};
  private readonly soles: [Bone, number][] = [];
  now: Now = { name: 'Idle', time: 0 };
  private old: Now | null = null;
  private fade = 1;
  private long = 0.16;

  constructor(file: GLTF) {
    this.root = clone(file.scene) as Group;
    this.root.updateMatrixWorld(true);
    this.root.traverse((o) => {
      if (o instanceof Bone) this.bones[o.name] = o;
      if (o instanceof SkinnedMesh) o.frustumCulled = false;
      if (typeof o.userData.facts === 'string') for (const [k, v] of Object.entries(JSON.parse(o.userData.facts) as Record<string, { speed?: number }>)) if (v.speed) this.speed[k] = v.speed;
    });
    for (const n of ['footl', 'footr', 'toel', 'toer']) this.soles.push([this.bones[n], this.bones[n].getWorldPosition(new Vector3()).y]);
    this.mixer = new AnimationMixer(this.root);
    for (const c of file.animations) {
      const a = this.mixer.clipAction(c);
      a.play();
      a.paused = true;
      a.enabled = false;
      this.actions[c.name] = a;
    }
  }
  length(name: string) {
    return this.actions[name].getClip().duration;
  }
  /** Starts another move, which takes over from this one in `fade` seconds. */
  go(name: string, time = 0, fade = 0.16) {
    if (name === this.now.name) this.now.time = time;
    else {
      this.old = fade ? { ...this.now } : null;
      this.now = { name, time };
      this.fade = 0;
      this.long = fade || 1;
    }
  }
  /** Shows the present moment, `dt` after the last one. */
  show(dt: number) {
    this.fade = Math.min(1, this.fade + dt / this.long);
    if (this.fade === 1) this.old = null;
    const k = this.fade * this.fade * (3 - 2 * this.fade);
    for (const a of Object.values(this.actions)) a.enabled = false;
    const put = ({ name, time }: Now, weight: number) => {
      const a = this.actions[name];
      const long = a.getClip().duration;
      a.enabled = true;
      a.time = ROUND.test(name) ? ((time % long) + long) % long : Math.min(Math.max(0, time), long - 0.0005);
      a.setEffectiveWeight(weight);
    };
    if (this.old) put(this.old, 1 - k);
    put(this.now, this.old ? k : 1);
    this.mixer.update(0);
  }
  /** How far the lower foot is off the ground in the move itself. */
  lift() {
    this.root.updateWorldMatrix(true, true);
    const at = new Vector3();
    return Math.max(0, Math.min(...this.soles.map(([b, y]) => this.root.worldToLocal(b.getWorldPosition(at)).y - y)));
  }
  /** Turns the head towards something, -1 to 1 across and up. */
  face(gaze: [number, number]) {
    const { head } = this.bones;
    const up = head.parent!.getWorldQuaternion(new Quaternion());
    const all = this.root.getWorldQuaternion(new Quaternion());
    const turn = new Quaternion().setFromAxisAngle(Y, gaze[0] * 0.55).multiply(new Quaternion().setFromAxisAngle(X, -gaze[1] * 0.3));
    // From the room to the figure, turned there, and back to the bone.
    turn.premultiply(all).multiply(all.invert());
    head.quaternion.premultiply(up.clone().invert().multiply(turn).multiply(up));
  }
}

export function buildClips(id: string, look: Look, small: boolean, file: Promise<GLTF>): Rig {
  const { scale, fire, crown, storm } = CLIPS[id];
  const holder = new Group();
  const root = new Group();
  const pivot = new Group();
  holder.add(root);
  root.add(pivot);
  const shadow = new Mesh(shape('disc', () => new CircleGeometry(1, 32)), flat('#0b0726', 0.32));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  shadow.scale.setScalar(0.62);
  holder.add(shadow);
  const burn = flames(holder);
  const leaves = storm ? leafStorm(holder, small) : null;
  let p: Player | null = null;
  let power: ReturnType<typeof energy> | null = null;
  const at = [new Vector3(), new Vector3()];
  const spot = new Vector3();

  const rig: Rig = {
    root: holder,
    pose,
    track,
    crown,
    human: true,
    limbs: { root, pivot, arms: [], feet: [new Group(), new Group()], eyes: [], shadow },
    ready: file.then((f) => {
      dress(f, fire);
      p = new Player(f);
      p.root.scale.setScalar(scale);
      pivot.add(p.root);
      rig.limbs.head = p.bones.head;
      if (look.a > 0) power = energy(holder, look.a, small);
    }),
  };
  rig.ready!.catch(() => undefined);

  // Neighbours should not breathe in step.
  const offset = ((look.c * 7 + look.m * 5) % 17) * 0.41;
  const gazed: [number, number] = [0, 0];
  let last = 0;

  function extras(t: number, heat: number, still: boolean, much: number) {
    burn(t, heat, still, much === 1, 0);
    if (!power || !p) return;
    holder.updateWorldMatrix(true, true);
    (['handl', 'handr'] as const).forEach((b, i) => holder.worldToLocal(p!.bones[b].getWorldPosition(at[i])));
    power(t, at[0], at[1], much, still);
  }

  /** The special move is `Victory` with leaves round it, and nobody in it for a moment. */
  function whirl(still = false) {
    if (!leaves || !p) return;
    const there = leaves(p.now.name !== 'Victory' ? null : still ? STORM.down + 0.75 : p.now.time);
    p.root.visible = shadow.visible = there;
  }

  function pose(t: number, { mood, enter, still, gaze, heat = 0 }: Acting) {
    if (!p) return;
    const dt = Math.min(0.1, Math.max(0, t - last));
    last = t;
    const dance = storm && look.m === SPECIAL ? 'Victory' : `Dance${look.m % 8}`;
    let name = { idle: 'Idle', think: 'Idle', nervous: 'Idle', hope: 'Idle', sit: 'Sit', sad: 'Defeat', cheer: 'Victory', dance, run: 'Run' }[mood] ?? 'Idle';
    let time = t;
    let high = 0;
    if (still) time = storm && name === 'Victory' ? STORM.down + 0.75 : (STILL[name] ?? 0.6);
    else if (enter && t < DROP + 0.6 && mood !== 'sit') {
      // Dropped in from above.
      const k = Math.min(1, t / DROP);
      high = (1 - k * k) * 3.8;
      name = k < 1 ? 'Jump' : 'Land';
      time = k < 1 ? 0.6 + 0.23 * k : t - DROP;
    } else if (mood === 'cheer') {
      const long = p.length('Victory');
      if (t >= long) [name, time] = [dance, dance === 'Victory' ? t % long : t - long];
    } else if (name === 'Victory') time = t % p.length(name); else if (name === 'Idle') time = t * (mood === 'nervous' ? 1.6 : 1) + offset;
    else if (mood === 'run') time = (t / 0.667) * p.length('Run');
    p.go(name, time, still || name === 'Jump' || name === 'Land' ? 0 : 0.2);
    p.show(still ? 1 : dt);
    whirl(still);
    p.root.position.set(0, high, 0);
    if (mood === 'sit') {
      // The seat is at one height for everybody, however long the legs.
      holder.updateWorldMatrix(true, true);
      const seat = (n: string) => holder.worldToLocal(p!.bones[n].getWorldPosition(spot)).y;
      p.root.position.y = GAME_SEAT + 0.06 - (seat('thighl') + seat('thighr')) / 2;
    }
    const k = still ? 1 : 0.2;
    gazed[0] += ((gaze?.[0] ?? 0) - gazed[0]) * k;
    gazed[1] += ((gaze?.[1] ?? 0) - gazed[1]) * k;
    if (Math.abs(gazed[0]) + Math.abs(gazed[1]) > 0.02) {
      p.root.updateWorldMatrix(true, true);
      p.face(gazed);
    }
    const off = Math.max(0, high + (mood === 'dance' || mood === 'cheer' ? p.lift() * scale : 0));
    shadow.scale.setScalar(Math.max(0.3, 0.72 - off * 0.25));
    extras(t, heat, still, mood === 'cheer' ? 1 : mood === 'dance' || heat > 0 ? 0.5 : mood === 'sad' ? 0 : 0.18);
  }

  // ---- On the track of Cache Dash
  let air = 0;
  let flying = false;
  let lane = 1;
  let clock = 0;

  function track({ dt, y, speed, sliding, bank, cheer, hit, lane: to }: Track) {
    if (!p) return;
    clock += dt;
    const { now } = p;
    const go = speed > 15.5 ? 'Sprint' : 'Run';
    const ended = !ROUND.test(now.name) && now.time >= p.length(now.name) - 0.001;
    let step = dt;
    if (cheer) {
      if (now.name !== 'Victory' && !/^Dance/.test(now.name)) p.go('Victory');
      else if (now.name === 'Victory' && ended) p.go(storm && look.m === SPECIAL ? 'Victory' : `Dance${look.m % 8}`);
    } else if (y > 0.001) {
      if (!flying) {
        air = 0;
        p.go('Jump', TAKE_OFF, 0.06);
      }
      flying = true;
      air = Math.min(air + dt, AIR);
      step = 0;
      p.now.time = TAKE_OFF + (TOUCH - TAKE_OFF) * (air / AIR);
    } else if (flying) {
      flying = false;
      p.go(sliding ? 'Slide' : 'Land', 0, 0.06);
    } else if (sliding) {
      if (now.name !== 'Slide') p.go('Slide', 0.06, 0.06);
      // Down quickly, then low for as long as the game says so.
      step = 0;
      p.now.time = Math.min(0.72, p.now.time + dt * (p.now.time < 0.27 ? 2.4 : 0.8));
    } else if (hit) p.go('Stumble', 0, 0.05);
    else if (speed < 1) {
      if (now.name !== 'Idle') p.go('Idle', 0, 0.25);
    } else if (to !== lane && now.name !== 'Stumble') p.go(to < lane ? 'Left' : 'Right', 0, 0.05);
    else if (now.name === 'Land' ? now.time > 0.2 : now.name === 'Slide' ? now.time > 0.98 : now.name === 'Left' || now.name === 'Right' || now.name === 'Stumble' ? ended : now.name !== go)
      p.go(go, 0, 0.14);
    lane = to;
    if (p.now.name === 'Run' || p.now.name === 'Sprint') step = dt * Math.min(1.45, Math.max(1, (speed / scale / (p.speed[p.now.name] ?? 4)) * 0.42));
    p.now.time += step;
    p.show(dt);
    whirl();
    // The game lifts the runner, so the height in the move itself is taken off.
    root.position.set(0, flying ? Math.max(0, y - p.lift() * scale) : 0, 0);
    root.rotation.set(0, 0, -bank * 0.6);
    pivot.rotation.set(0, Math.PI, 0);
    shadow.scale.setScalar(Math.max(0.3, 0.7 - y * 0.2));
    extras(clock, 0, false, cheer ? 1 : 0.18);
  }
  return rig;
}
