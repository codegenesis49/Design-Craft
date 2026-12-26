// Draws every character on the page with one 3D context. Each character owns
// an ordinary small canvas; frames are drawn together on a hidden sheet and
// copied out. A class of thirty therefore costs one context, not thirty.
import { AmbientLight, DirectionalLight, PMREMGenerator, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildCharacter, type Acting, type Rig } from './characters3d';
import type { Look } from './look';

type Member = Acting & {
  canvas: HTMLCanvasElement;
  paper: CanvasRenderingContext2D;
  rig: Rig;
  born: number;
  size: number;
  drawn: boolean;
  /** Close enough to see the face, for heroes in small boxes. */
  close: boolean;
  tiny: boolean;
  /** A hero still being fetched. */
  waiting: boolean;
};

const SHEET = 1024;
/** Canvases smaller than this show heroes from the waist up. */
const CLOSE = 170;
const members = new Set<Member>();
type Set3D = { scene: Scene; camera: PerspectiveCamera };
let gl: { renderer: WebGLRenderer; toys: Set3D; people: Set3D; near: PerspectiveCamera; face: PerspectiveCamera } | null = null;
let id = 0;
let last = 0;
let tick = 0;
// Slower computers draw part of the class on each frame.
let share = 1;
let slow = 0;

export const ROOM = 0.85;
/** Lamps for heroes. */
export function studio() {
  const lamp = new DirectionalLight('#fff4e8', 2.1);
  lamp.position.set(-2.5, 4.5, 7);
  const edge = new DirectionalLight('#a9bcff', 3);
  edge.position.set(4, 4, -5);
  return [lamp, edge];
}
/** A plain room to reflect, made once for each 3D context. */
export function room(renderer: WebGLRenderer) {
  const maker = new PMREMGenerator(renderer);
  const { texture } = maker.fromScene(new RoomEnvironment(), 0.04);
  maker.dispose();
  return texture;
}

function open() {
  if (gl) return gl;
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(SHEET, SHEET, false);
  renderer.setScissorTest(true);
  const scene = new Scene();
  scene.add(new AmbientLight('#ffffff', 1.7));
  const sun = new DirectionalLight('#fff6e6', 2.6);
  sun.position.set(-3, 6, 7);
  const rim = new DirectionalLight('#9db4ff', 1.8);
  rim.position.set(4, 3, -5);
  scene.add(sun, rim);
  const camera = new PerspectiveCamera(28.6, 1, 0.1, 40);
  camera.position.set(0, 2.35, 8.2);
  camera.lookAt(0, 1.77, 0);
  // Heroes are lit like a photograph: soft light from a room, a warm lamp in
  // front and a cool edge from behind.
  const photo = new Scene();
  photo.add(...studio());
  photo.environment = room(renderer);
  photo.environmentIntensity = ROOM;
  // Head to waist, with space for raised hands.
  const near = new PerspectiveCamera(28.6, 1, 0.1, 40);
  near.position.set(0, 2.6, 4.4);
  near.lookAt(0, 2.46, 0);
  // Head and shoulders, for the smallest pictures.
  const face = new PerspectiveCamera(28.6, 1, 0.1, 40);
  face.position.set(0, 2.62, 2.9);
  face.lookAt(0, 2.55, 0);
  renderer.domElement.addEventListener('webglcontextlost', () => {
    // Start again with a new context when the browser takes this one away.
    gl = null;
    members.forEach((m) => (m.drawn = false));
  });
  gl = { renderer, toys: { scene, camera }, people: { scene: photo, camera }, near, face };
  return gl;
}

function draw(list: Member[], now: number) {
  const { renderer, toys, people, near, face } = open();
  const bySize = new Map<number, Member[]>();
  for (const m of list) bySize.set(m.size, [...(bySize.get(m.size) ?? []), m]);
  for (const [size, group] of bySize) {
    const across = Math.floor(SHEET / size);
    const batch = across * across;
    for (let from = 0; from < group.length; from += batch) {
      const part = group.slice(from, from + batch);
      part.forEach((m, i) => {
        const x = (i % across) * size;
        const y = Math.floor(i / across) * size;
        // The sheet counts from the bottom, a page canvas from the top.
        renderer.setViewport(x, SHEET - y - size, size, size);
        renderer.setScissor(x, SHEET - y - size, size, size);
        m.rig.pose((now - m.born) / 1000, m);
        const { scene, camera } = m.rig.human ? people : toys;
        scene.add(m.rig.root);
        renderer.render(scene, !m.close ? camera : m.tiny ? face : near);
        scene.remove(m.rig.root);
      });
      part.forEach((m, i) => {
        m.paper.clearRect(0, 0, size, size);
        m.paper.drawImage(renderer.domElement, (i % across) * size, Math.floor(i / across) * size, size, size, 0, 0, size, size);
        if (m.close) {
          // The body fades out below the chest instead of being cut off.
          const fade = m.paper.createLinearGradient(0, size * 0.74, 0, size * 0.97);
          fade.addColorStop(0, 'rgba(0,0,0,0)');
          fade.addColorStop(1, '#000');
          m.paper.globalCompositeOperation = 'destination-out';
          m.paper.fillStyle = fade;
          m.paper.fillRect(0, size * 0.74, size, size * 0.26 + 1);
          m.paper.globalCompositeOperation = 'source-over';
        }
        m.drawn = true;
      });
    }
  }
}

function frame(now: number) {
  id = 0;
  const wait = now - last;
  if (wait < 30) return start();
  last = now;
  tick++;
  if (wait < 400) {
    slow = slow * 0.9 + wait * 0.1;
    if (slow > 75 && share < 4) {
      share++;
      slow = 40;
    }
  }
  const due: Member[] = [];
  let n = 0;
  for (const m of members) {
    if (m.waiting || (m.still && m.drawn)) continue;
    if (++n % share !== tick % share && m.drawn) continue;
    if (m.canvas.isConnected) due.push(m);
  }
  if (due.length) draw(due, now);
  start();
}
function start() {
  // Still pictures need drawing once, not a running clock.
  if (!id && [...members].some((m) => !m.waiting && (!m.still || !m.drawn))) id = requestAnimationFrame(frame);
}

/**
 * Puts a character on a canvas. Throws where 3D is unavailable. `onReady` is
 * told when a hero has been fetched, or that they could not be.
 */
export function join(canvas: HTMLCanvasElement, look: Look, css: number, acting: Acting, onReady?: (ok: boolean) => void) {
  open();
  const paper = canvas.getContext('2d');
  if (!paper) throw new Error('No canvas');
  const size = Math.min(800, Math.round(css * Math.min(window.devicePixelRatio || 1, 2)));
  // Setting a size wipes the canvas, so a changed character would blink.
  // An untouched canvas is 300 by 150, so the width alone can match by chance.
  if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
  const m: Member = { ...acting, canvas, paper, rig: buildCharacter(look, size < 400), born: performance.now(), size, drawn: false, close: false, tiny: css < 125, waiting: false };
  m.close = !!m.rig.human && css < CLOSE;
  members.add(m);
  if (m.rig.ready) {
    m.waiting = true;
    m.rig.ready.then(
      () => {
        m.waiting = false;
        m.born = performance.now();
        start();
        onReady?.(true);
      },
      () => onReady?.(false),
    );
  }
  start();
  return {
    act(next: Acting) {
      if (next.mood !== m.mood) m.born = performance.now() - (next.enter ? 1000 : 0);
      Object.assign(m, next);
      m.drawn = false;
      start();
    },
    leave: () => void members.delete(m),
  };
}
