// Draws every character on the page with one 3D context. Each character owns
// an ordinary small canvas; frames are drawn together on a hidden sheet and
// copied out. A class of thirty therefore costs one context, not thirty.
import { AmbientLight, DirectionalLight, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { buildCharacter, type Acting, type Rig } from './characters3d';
import type { Look } from './look';

type Member = Acting & {
  canvas: HTMLCanvasElement;
  paper: CanvasRenderingContext2D;
  rig: Rig;
  born: number;
  size: number;
  drawn: boolean;
};

const SHEET = 1024;
const members = new Set<Member>();
let gl: { renderer: WebGLRenderer; scene: Scene; camera: PerspectiveCamera } | null = null;
let id = 0;
let last = 0;
let tick = 0;
// Slower computers draw part of the class on each frame.
let share = 1;
let slow = 0;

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
  renderer.domElement.addEventListener('webglcontextlost', () => {
    // Start again with a new context when the browser takes this one away.
    gl = null;
    members.forEach((m) => (m.drawn = false));
  });
  gl = { renderer, scene, camera };
  return gl;
}

function draw(list: Member[], now: number) {
  const { renderer, scene, camera } = open();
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
        scene.add(m.rig.root);
        renderer.render(scene, camera);
        scene.remove(m.rig.root);
      });
      part.forEach((m, i) => {
        m.paper.clearRect(0, 0, size, size);
        m.paper.drawImage(renderer.domElement, (i % across) * size, Math.floor(i / across) * size, size, size, 0, 0, size, size);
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
    if (m.still && m.drawn) continue;
    if (++n % share !== tick % share && m.drawn) continue;
    if (m.canvas.isConnected) due.push(m);
  }
  if (due.length) draw(due, now);
  start();
}
function start() {
  // Still pictures need drawing once, not a running clock.
  if (!id && [...members].some((m) => !m.still || !m.drawn)) id = requestAnimationFrame(frame);
}

/** Puts a character on a canvas. Throws where 3D is unavailable. */
export function join(canvas: HTMLCanvasElement, look: Look, css: number, acting: Acting) {
  open();
  const paper = canvas.getContext('2d');
  if (!paper) throw new Error('No canvas');
  const size = Math.min(512, Math.round(css * Math.min(window.devicePixelRatio || 1, 2)));
  // Setting a size wipes the canvas, so a changed character would blink.
  if (canvas.width !== size) canvas.width = canvas.height = size;
  const m: Member = { ...acting, canvas, paper, rig: buildCharacter(look), born: performance.now(), size, drawn: false };
  members.add(m);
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
