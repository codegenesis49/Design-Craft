// Development only: look round the characters and try their moves.
//   npx vite --port 4260, then open /dev/characters/
// The site's build does not include this page.
import { Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { AVATARS } from '../../src/live/look';
import { MOVES, createActor, type Actor, type GameMove, type ModelId, type Move } from '../../src/live/models/actor';
import { loadModel } from '../../src/live/models/load';
import { createStage } from '../../src/live/models/stage';

const models = import.meta.glob<string>('./models/*.glb', { query: '?url', import: 'default', eager: true });
const originals = import.meta.glob<string>('./original/*.webp', { query: '?url', import: 'default', eager: true });

/** Which characters have been modelled, by their place in the list. */
const READY: Record<number, ModelId> = { 2: 'ninja', 5: 'glitch', 25: 'capy' };
const SAID: Record<Move, string> = {
  idle: 'Idle', walk: 'Walk', run: 'Run', jump: 'Jump', correct: 'Correct answer', wrong: 'Wrong answer', streak: 'Winning streak', win: 'Winner',
};
const VIEWS: [string, number][] = [['Front', 0], ['Three-quarter', -0.6], ['Left', -Math.PI / 2], ['Right', Math.PI / 2], ['Back', Math.PI]];

const el = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const box = (id: string) => el<HTMLInputElement>('#' + id);
const canvas = el<HTMLCanvasElement>('#view');
const art = el('#art');
const note = el('#note');
const picture = (i: number) => originals[`./original/${String(i + 1).padStart(2, '0')}.webp`];

const stage = createStage(canvas);
const orbit = new OrbitControls(stage.camera, canvas);
orbit.enableDamping = true;
orbit.enablePan = false;
orbit.minDistance = 1.2;
orbit.maxDistance = 9;
orbit.maxPolarAngle = Math.PI * 0.56;
orbit.target.set(0, 1.02, 0);

let actor: Actor | null = null;
let who = -1;
let move: Move = 'idle';
let clock = 0;

function button(into: string, text: string, press: () => void) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.addEventListener('click', press);
  el(into).append(b);
  return b;
}
const press = (all: HTMLButtonElement[], n: number) => all.forEach((b, i) => b.setAttribute('aria-pressed', String(i === n)));

function look(turn: number, up = 0.05, far = 5.6) {
  stage.camera.position.set(Math.sin(turn) * Math.cos(up) * far, 1.02 + Math.sin(up) * far, Math.cos(turn) * Math.cos(up) * far);
  orbit.update();
}
for (const [name, turn] of VIEWS) button('.views', name, () => ((box('spin').checked = false), look(turn)));

function play(m: Move) {
  move = m;
  clock = 0;
  press(moves, MOVES.indexOf(m));
}
const moves = MOVES.map((m) => button('.moves', SAID[m], () => play(m)));

const cast = AVATARS.map((a, i) => {
  const b = button('.cast', '', () => void choose(i));
  b.title = a.name;
  const img = new Image();
  img.src = picture(i);
  img.alt = a.name;
  b.append(img);
  if (READY[i]) b.dataset.ready = '';
  return b;
});

async function choose(i: number) {
  if (who === i) return;
  who = i;
  press(cast, i);
  const id = READY[i];
  el('#name').textContent = AVATARS[i].name;
  el('#kind').textContent = id ? 'Rebuilt as a 3D model.' : 'Not rebuilt yet. This is the original artwork.';
  el<HTMLImageElement>('#art img').src = picture(i);
  el<HTMLImageElement>('#art img').alt = `Original artwork of ${AVATARS[i].name}`;
  for (const b of moves) b.disabled = !id;
  if (actor) {
    stage.scene.remove(actor.root);
    actor.dispose();
    actor = null;
  }
  layout();
  if (!id) return void (note.textContent = '');
  note.textContent = 'Loading the character…';
  try {
    const gltf = await loadModel(models[`./models/${id}.glb`]);
    if (who !== i) return;
    actor = createActor(id, gltf);
    stage.scene.add(actor.root);
    note.textContent = '';
    clock = 0;
  } catch {
    note.textContent = 'This character could not be loaded. Choose it again to retry.';
    who = -1;
  }
}

function layout() {
  const flat = !READY[who];
  canvas.hidden = flat;
  art.hidden = !flat && !box('compare').checked;
}
box('compare').addEventListener('change', layout);

new ResizeObserver(() => {
  const { clientWidth: w, clientHeight: h } = canvas;
  if (!w || !h) return;
  stage.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  stage.renderer.setSize(w, h, false);
  stage.camera.aspect = w / h;
  // Keep the arms in the picture on a narrow screen.
  stage.camera.fov = w / h < 0.72 ? 26 * Math.min(1.7, 0.72 / (w / h)) : 26;
  stage.camera.updateProjectionMatrix();
}).observe(canvas);

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const at = new Vector3();
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  requestAnimationFrame(frame);
  if (document.hidden || !actor || canvas.hidden) return;
  clock += dt * (box('slow').checked ? 0.25 : 1);
  orbit.autoRotate = box('spin').checked;
  orbit.autoRotateSpeed = 3;
  orbit.update();
  actor.pose(clock, move, { effects: box('effects').checked, still: calm.matches && move === 'idle' });
  at.copy(stage.camera.position).sub(orbit.target);
  stage.draw(Math.atan2(at.x, at.z));
}
play('idle');
look(-0.45);
void choose(2);
requestAnimationFrame(frame);

// For the checks in scripts/review/characters.mjs.
Object.assign(window, {
  __viewer: {
    choose,
    ready: () => !!actor,
    /** Draws one moment from one side. */
    shot(m: GameMove, t: number, turn: number, up = 0.05, far = 5.6, effects = true) {
      look(turn, up, far);
      orbit.enableDamping = false;
      orbit.update();
      actor!.pose(0, m, { effects });
      for (let s = 0; s <= 1; s += 0.5) actor!.pose(Math.max(0.31, t), m, { effects });
      stage.draw(turn);
    },
    stage,
  },
});
