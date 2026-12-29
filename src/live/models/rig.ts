// Puts the modelled characters where the games expect any other character.
import { CircleGeometry, Group, Mesh, Vector3 } from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Acting, Rig } from '../characters3d';
import { flames } from '../flames3d';
import { flat, shape } from '../kit3d';
import { AVATARS, avatarOf, isAvatar, type Look } from '../look';
import { energy } from '../powers3d';
import { SEAT, createActor, type Actor, type GameMove, type ModelId } from './actor';
import { CLIPS, buildClips } from './clips';
import { loadModel, loadMoves } from './load';

/** Which avatars have been modelled. The others are still moving drawings. */
export const MODELS: Record<string, ModelId> = { '03': 'ninja', '06': 'glitch', '26': 'capy' };
const modelOf = (look: Look) => (isAvatar(look) ? MODELS[AVATARS[avatarOf(look)].id] : undefined);
export const isModelled = (look: Look) => !!modelOf(look) || clipsOf(look);
const clipsOf = (look: Look) => isAvatar(look) && AVATARS[avatarOf(look)].id in CLIPS;

/** The games put a seat this high above a character's floor (`gifts3d.ts`). */
const GAME_SEAT = 0.84;
const SCALE = GAME_SEAT / SEAT;
/** How long each one celebrates a right answer before their chosen move. */
const CHEER: Record<ModelId, number> = { ninja: 2.5, glitch: 2.6, capy: 3.1 };

const files = new Map<string, Promise<GLTF>>();
export function fetchModel(look: Look, small: boolean) {
  const { id } = AVATARS[avatarOf(look)];
  const name = id + (small ? 's' : 'm');
  let file = files.get(name);
  if (!file) {
    file = loadModel(`/avatars/${name}.glb`);
    // The Blender ones keep their moves in one file for both sizes.
    if (id in CLIPS) file = Promise.all([file, loadMoves(`/avatars/${id}a.bin`)]).then(([model, animations]) => Object.assign(model, { animations }));
    // A dropped connection should not last for the whole lesson.
    file.catch(() => files.delete(name));
    files.set(name, file);
  }
  return file;
}

export function buildModel(look: Look, small = false): Rig {
  if (clipsOf(look)) return buildClips(AVATARS[avatarOf(look)].id, look, small, fetchModel(look, small));
  const id = modelOf(look)!;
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
  const fire = flames(holder);
  let actor: Actor | null = null;
  let power: ReturnType<typeof energy> | null = null;
  const at = [new Vector3(), new Vector3()];

  const rig: Rig = {
    root: holder,
    pose,
    human: true,
    limbs: { root, pivot, arms: [-1, 1].map((s) => ({ arm: new Group(), s })), feet: [new Group(), new Group()], eyes: [], shadow },
    ready: fetchModel(look, small).then((file) => {
      actor = createActor(id, file, { coats: small ? 0 : 8, rim: 0.42 });
      actor.root.scale.setScalar(SCALE);
      pivot.add(actor.root);
      rig.limbs.head = actor.bones.head;
      if (look.a > 0) power = energy(holder, look.a, small);
    }),
  };
  // Failing to fetch is for the caller to deal with, not the console.
  rig.ready!.catch(() => undefined);

  // Neighbours should not breathe in step.
  const offset = ((look.c * 7 + look.h * 3 + look.m * 5) % 17) * 0.41;

  function pose(t: number, { mood, enter, still, gaze, heat = 0 }: Acting) {
    if (!actor) return;
    const dance = `dance${look.m % 8}` as const;
    let move: GameMove = mood === 'dance' ? dance : mood === 'sad' ? 'wrong' : mood === 'run' ? 'stride' : mood === 'cheer' ? 'correct' : mood;
    let clock = t;
    if (mood === 'cheer' && t >= CHEER[id]) {
      move = dance;
      clock = t - CHEER[id];
    }
    // Only idling may start part of the way in: the rest have a beginning.
    if (mood === 'idle' && !still) clock = enter && t < 0.95 ? t : t + offset;
    actor.pose(clock, move, { still: still && mood !== 'run', gaze, enter });
    const high = Math.max(0, actor.bones.hips.position.y * SCALE - 1);
    shadow.scale.setScalar(Math.max(0.3, 0.72 - high * 0.25));
    fire(t, heat, still, mood === 'cheer', 0);
    if (power) {
      holder.updateWorldMatrix(true, true);
      (['lhand', 'rhand'] as const).forEach((b, i) => holder.worldToLocal(actor!.bones[b].getWorldPosition(at[i])));
      power(t, at[0], at[1], mood === 'cheer' ? 1 : mood === 'dance' || heat > 0 ? 0.5 : mood === 'sad' ? 0 : 0.18, still);
    }
  }
  return rig;
}
