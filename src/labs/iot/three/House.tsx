// The smart home: a full-size bungalow with a hall, living room, kitchen,
// bedroom and bathroom, its front garden, drive and street. Walls facing the
// camera turn see-through so pupils can look inside from any side.
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Box, Cyl, RBox, planeGeo, useMats, type Mats, type V3 } from './kit';

export const WALL_H = 2.6;

// ---------------------------------------------------------------------------
// Walls with door and window openings

type Opening = { a: number; b: number; bottom: number; top: number; kind: 'door' | 'window' | 'arch'; leaf?: boolean; frosted?: boolean };

function WallRun({ from, to, t, openings = [], outer, ghost, m }: { from: [number, number]; to: [number, number]; t: number; openings?: Opening[]; outer?: 1 | -1; ghost: boolean; m: Mats }) {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const len = Math.hypot(dx, dz);
  const rotY = -Math.atan2(dz, dx);
  const inner = ghost ? m.ghost : m.paint;
  const outerM = ghost ? m.ghost : outer ? m.brick : m.paint;
  const top = ghost ? m.ghost : m.wallTop;
  // faces: +x, -x, +y, -y, +z, -z
  const faces = useMemo(() => [inner, inner, top, inner, outer === 1 ? outerM : inner, outer === -1 ? outerM : inner], [inner, outerM, top, outer]);
  const pieces = useMemo(() => {
    const out: { x0: number; x1: number; y0: number; y1: number }[] = [];
    const ops = [...openings].sort((p, q) => p.a - q.a);
    let x = 0;
    for (const o of ops) {
      if (o.a > x) out.push({ x0: x, x1: o.a, y0: 0, y1: WALL_H });
      if (o.bottom > 0) out.push({ x0: o.a, x1: o.b, y0: 0, y1: o.bottom });
      if (o.top < WALL_H) out.push({ x0: o.a, x1: o.b, y0: o.top, y1: WALL_H });
      x = o.b;
    }
    if (x < len) out.push({ x0: x, x1: len, y0: 0, y1: WALL_H });
    return out;
  }, [openings, len]);
  const frameM = ghost ? m.ghost : m.frame;
  const solid = pieces.filter((p) => p.y0 === 0);
  return (
    <group position={[from[0], 0, from[1]]} rotation={[0, rotY, 0]}>
      {/* soft contact shadow where the wall meets the floor, on the inside */}
      {!ghost &&
        solid.flatMap((p, i) =>
          ([-1, 1] as const)
            .filter((side) => side !== outer)
            .map((side) => (
              <mesh key={`ao${i}${side}`} position={[(p.x0 + p.x1) / 2, 0.016, side * (t / 2 + 0.16)]} rotation={[-Math.PI / 2, 0, side === 1 ? 0 : Math.PI]} material={aoMat()} renderOrder={1}>
                <planeGeometry args={[p.x1 - p.x0, 0.32]} />
              </mesh>
            )),
        )}
      {pieces.map((p, i) => (
        <mesh key={i} position={[(p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2, 0]} material={faces} castShadow={!ghost} receiveShadow>
          <boxGeometry args={[p.x1 - p.x0, p.y1 - p.y0, t]} />
        </mesh>
      ))}
      {openings.map((o, i) => {
        const w = o.b - o.a;
        const h = o.top - o.bottom;
        const cx = (o.a + o.b) / 2;
        const cy = (o.bottom + o.top) / 2;
        if (o.kind === 'window')
          return (
            <group key={i} position={[cx, cy, 0]}>
              {/* frame, mullion, transom, glass and sills */}
              <Box s={[w, 0.07, t * 0.6]} p={[0, h / 2 - 0.035, 0]} m={frameM} cast={false} />
              <Box s={[w, 0.07, t * 0.6]} p={[0, -h / 2 + 0.035, 0]} m={frameM} cast={false} />
              <Box s={[0.07, h, t * 0.6]} p={[-w / 2 + 0.035, 0, 0]} m={frameM} cast={false} />
              <Box s={[0.07, h, t * 0.6]} p={[w / 2 - 0.035, 0, 0]} m={frameM} cast={false} />
              {w > 1.1 && <Box s={[0.05, h, t * 0.5]} p={[0, 0, 0]} m={frameM} cast={false} />}
              <Box s={[w, 0.05, t * 0.5]} p={[0, h * 0.18, 0]} m={frameM} cast={false} />
              <mesh position={[0, 0, 0]} material={ghost ? m.ghost : o.frosted ? m.frosted : m.glass}>
                <planeGeometry args={[w - 0.08, h - 0.08]} />
              </mesh>
              {!ghost && <Box s={[w + 0.16, 0.04, 0.2]} p={[0, -h / 2 - 0.02, outer ? -outer * (t / 2 + 0.06) : 0.1]} m={m.white} cast={false} />}
              {!ghost && outer && <Box s={[w + 0.12, 0.06, 0.12]} p={[0, -h / 2 - 0.03, outer * (t / 2 + 0.04)]} m={m.concrete} cast={false} />}
            </group>
          );
        // doors and arches: an architrave on both sides
        return (
          <group key={i} position={[cx, 0, 0]}>
            {[-1, 1].map((side) => (
              <group key={side} position={[0, 0, side * (t / 2 + 0.01)]}>
                <Box s={[0.07, h, 0.02]} p={[-w / 2 - 0.035, h / 2, 0]} m={frameM} cast={false} />
                <Box s={[0.07, h, 0.02]} p={[w / 2 + 0.035, h / 2, 0]} m={frameM} cast={false} />
                <Box s={[w + 0.14, 0.07, 0.02]} p={[0, h + 0.035, 0]} m={frameM} cast={false} />
              </group>
            ))}
            {o.leaf && (
              <group position={[0, h / 2, 0]}>
                <Box s={[w - 0.04, h - 0.02, 0.05]} m={ghost ? m.ghost : m.white} />
                <mesh position={[0, h * 0.18, 0]} material={ghost ? m.ghost : m.glass}>
                  <boxGeometry args={[w - 0.3, h * 0.45, 0.055]} />
                </mesh>
                <Box s={[0.12, 0.02, 0.1]} p={[w / 2 - 0.12, -0.05, 0]} m={m.chrome} cast={false} />
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
}

let ao: THREE.MeshBasicMaterial | null = null;
/** A gradient from a soft shadow at the wall to nothing, 32 cm out. */
function aoMat() {
  if (ao) return ao;
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.38)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 64);
  const tex = new THREE.CanvasTexture(c);
  ao = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  return ao;
}

type Side = 'front' | 'back' | 'left' | 'right';

/** Which outside walls are between the camera and the rooms. */
function useFacing(see: boolean) {
  const [faced, setFaced] = useState<Record<Side, boolean>>({ front: true, back: false, left: false, right: true });
  useFrame(({ camera }) => {
    const p = camera.position;
    const next = { front: see || p.z > 6.2, back: see || p.z < -6.2, left: see || p.x < -7.7, right: see || p.x > 7.7 };
    if ((Object.keys(next) as Side[]).some((k) => next[k] !== faced[k])) setFaced(next);
  });
  return faced;
}

// ---------------------------------------------------------------------------
// Furniture and fittings

function Radiator({ at, rotY = 0, len = 1.2, hot, m }: { at: V3; rotY?: number; len?: number; hot: boolean; m: Mats }) {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.4 }), []);
  useFrame((_, dt) => {
    const target = hot ? 0.35 : 0;
    mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, target, Math.min(1, dt * 2));
    mat.emissive.set('#ff7a33');
  });
  const fins = Math.round(len / 0.08);
  return (
    <group position={at} rotation={[0, rotY, 0]}>
      <Box s={[len, 0.6, 0.05]} p={[0, 0, 0]} m={mat} />
      {Array.from({ length: fins }, (_, i) => (
        <Box key={i} s={[0.03, 0.62, 0.075]} p={[-len / 2 + 0.04 + (i * (len - 0.08)) / (fins - 1), 0, 0.01]} m={mat} cast={false} />
      ))}
      <Box s={[len + 0.04, 0.04, 0.09]} p={[0, 0.31, 0.01]} m={mat} cast={false} />
      <Cyl rt={0.012} h={0.18} p={[-len / 2 - 0.05, -0.32, 0.02]} m={m.chrome} />
      <Cyl rt={0.012} h={0.18} p={[len / 2 + 0.05, -0.32, 0.02]} m={m.chrome} />
      {hot && <pointLight position={[0, 0.2, 0.3]} color="#ff9a5a" intensity={0.6} distance={1.6} />}
    </group>
  );
}

function TowelRail({ at, hot, m }: { at: V3; hot: boolean; m: Mats }) {
  const mat = hot ? m.steel : m.chrome;
  return (
    <group position={at}>
      <Cyl rt={0.016} h={0.9} p={[-0.3, 0.45, 0]} m={mat} />
      <Cyl rt={0.016} h={0.9} p={[0.3, 0.45, 0]} m={mat} />
      {[0.1, 0.3, 0.5, 0.7, 0.85].map((y) => (
        <Cyl key={y} rt={0.012} h={0.6} p={[0, y, 0]} r={[0, 0, Math.PI / 2]} m={mat} />
      ))}
      <Box s={[0.5, 0.5, 0.04]} p={[0, 0.45, 0.03]} m={m.throw} />
      {hot && <pointLight position={[0, 0.5, 0.3]} color="#ff9a5a" intensity={0.4} distance={1.2} />}
    </group>
  );
}

function Plant({ at, size = 1, m }: { at: V3; size?: number; m: Mats }) {
  const leaves = useMemo(() => {
    const out: { p: V3; s: number; k: number }[] = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      out.push({ p: [Math.cos(a) * 0.16, 0.55 + (i % 3) * 0.12, Math.sin(a) * 0.16], s: 0.16 + (i % 2) * 0.05, k: i % 3 });
    }
    return out;
  }, []);
  return (
    <group position={at} scale={size}>
      <Cyl rt={0.17} rb={0.13} h={0.34} p={[0, 0.17, 0]} m={m.potGrey} />
      <Cyl rt={0.15} h={0.02} p={[0, 0.33, 0]} m={m.soil} cast={false} />
      <Cyl rt={0.012} h={0.4} p={[0, 0.5, 0]} m={m.trunk} />
      {leaves.map((l, i) => (
        <mesh key={i} position={l.p} scale={[1, 1.4, 1]} material={[m.leaf, m.leaf2, m.leaf3][l.k]} castShadow>
          <icosahedronGeometry args={[l.s, 1]} />
        </mesh>
      ))}
    </group>
  );
}

function Pendant({ at, m }: { at: V3; m: Mats }) {
  return (
    <group position={at}>
      <Cyl rt={0.004} h={0.5} p={[0, -0.25, 0]} m={m.blackMatte} cast={false} />
      <mesh position={[0, -0.6, 0]} material={m.shade} castShadow>
        <cylinderGeometry args={[0.12, 0.24, 0.22, 28, 1, true]} />
      </mesh>
    </group>
  );
}

function Lamp({ at, on, floor, m }: { at: V3; on: boolean; floor?: boolean; m: Mats }) {
  const h = floor ? 1.5 : 0.38;
  return (
    <group position={at}>
      <Cyl rt={floor ? 0.16 : 0.08} h={0.03} p={[0, 0.015, 0]} m={m.blackMatte} />
      <Cyl rt={0.012} h={h} p={[0, h / 2, 0]} m={floor ? m.brass : m.ceramic} />
      <mesh position={[0, h + 0.08, 0]} material={on ? m.shadeOn : m.shade} castShadow>
        <cylinderGeometry args={[floor ? 0.16 : 0.1, floor ? 0.24 : 0.15, floor ? 0.3 : 0.2, 28, 1, true]} />
      </mesh>
      <pointLight position={[0, h, 0]} color="#ffcf8a" intensity={on ? (floor ? 14 : 7) : 0} distance={floor ? 4.5 : 3.5} decay={1.4} />
    </group>
  );
}

function Chair({ at, rotY, m }: { at: V3; rotY: number; m: Mats }) {
  return (
    <group position={at} rotation={[0, rotY, 0]}>
      <RBox s={[0.44, 0.05, 0.42]} p={[0, 0.46, 0]} m={m.woodLight} rad={0.02} />
      <RBox s={[0.44, 0.45, 0.04]} p={[0, 0.72, -0.2]} m={m.woodLight} rad={0.02} />
      {[[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]].map(([x, z], i) => (
        <Box key={i} s={[0.035, 0.45, 0.035]} p={[x, 0.225, z]} m={m.woodMid} />
      ))}
    </group>
  );
}

function Books({ at, len, m, seed = 1 }: { at: V3; len: number; m: Mats; seed?: number }) {
  const books = useMemo(() => {
    const out: { x: number; w: number; h: number; k: number }[] = [];
    let x = 0;
    let s = seed;
    const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    while (x < len - 0.05) {
      const w = 0.025 + r() * 0.03;
      out.push({ x: x + w / 2, w, h: 0.18 + r() * 0.08, k: Math.floor(r() * 5) });
      x += w + 0.002;
      if (r() > 0.92) x += 0.08;
    }
    return out;
  }, [len, seed]);
  return (
    <group position={at}>
      {books.map((b, i) => (
        <Box key={i} s={[0.2, b.h, b.w]} p={[0, b.h / 2, -len / 2 + b.x]} m={m.book[b.k]} cast={false} />
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// People

type Node = 'hall' | 'living' | 'kitchen' | 'bed' | 'bath' | 'porch' | 'out';
const STAND: Record<Node, V3> = {
  hall: [-4.7, 0, 2.6],
  living: [0.6, 0, 3.3],
  kitchen: [0.5, 0, -3.7],
  bed: [-3.7, 0, -1.9],
  bath: [4.6, 0, -2.0],
  porch: [-4.75, 0, 6.1],
  out: [-4.75, 0, 11.8],
};
const LINKS: [Node, Node, V3][] = [
  ['hall', 'living', [-3, 0, 2.5]],
  ['hall', 'bed', [-4.15, 0, 0]],
  ['hall', 'porch', [-4.75, 0, 5]],
  ['living', 'kitchen', [1.25, 0, 0]],
  ['living', 'bath', [4.45, 0, 0]],
  ['porch', 'out', [-4.75, 0, 9]],
];
function route(a: Node, b: Node): V3[] {
  if (a === b) return [STAND[b]];
  const prev = new Map<Node, [Node, V3]>();
  const q: Node[] = [a];
  const seen = new Set([a]);
  while (q.length) {
    const n = q.shift()!;
    for (const [x, y, door] of LINKS) {
      const next = x === n ? y : y === n ? x : null;
      if (!next || seen.has(next)) continue;
      seen.add(next);
      prev.set(next, [n, door]);
      q.push(next);
    }
  }
  const path: V3[] = [STAND[b]];
  let cur = b;
  while (cur !== a && prev.has(cur)) {
    const [p, door] = prev.get(cur)!;
    path.unshift(door);
    cur = p;
  }
  return path;
}

export function Person({ room, lying, shirt, skin, parcel, reduced, m }: { room: Node; lying?: boolean; shirt: THREE.Material; skin: THREE.Material; parcel?: boolean; reduced: boolean; m: Mats }) {
  const g = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const state = useRef({ at: room, queue: [] as V3[], phase: 0 });
  if (state.current.at !== room) {
    state.current.queue = reduced ? [STAND[room]] : route(state.current.at, room);
    state.current.at = room;
  }
  useFrame((_, dt) => {
    const o = g.current;
    if (!o) return;
    const s = state.current;
    const target = s.queue[0];
    let moving = false;
    if (target) {
      const dx = target[0] - o.position.x;
      const dz = target[2] - o.position.z;
      const d = Math.hypot(dx, dz);
      const step = reduced ? d : Math.min(d, dt * 2.2);
      if (d < 0.02 || reduced) {
        o.position.set(target[0], 0, target[2]);
        s.queue.shift();
      } else {
        o.position.x += (dx / d) * step;
        o.position.z += (dz / d) * step;
        o.rotation.y = Math.atan2(dx, dz);
        moving = true;
      }
    }
    s.phase += moving ? dt * 9 : 0;
    const swing = moving ? Math.sin(s.phase) * 0.55 : 0;
    if (legL.current) legL.current.rotation.x = swing;
    if (legR.current) legR.current.rotation.x = -swing;
    if (armL.current) armL.current.rotation.x = parcel ? -0.9 : -swing * 0.8;
    if (armR.current) armR.current.rotation.x = parcel ? -0.9 : swing * 0.8;
    const lie = lying && !moving && !s.queue.length;
    o.visible = !(s.at === 'out' && !s.queue.length);
    const body = o.children[0] as THREE.Group;
    if (lie) {
      body.position.set(-5.25 - o.position.x, 0.72, -2.25 - o.position.z);
      body.rotation.set(-Math.PI / 2, 0, 0);
      o.rotation.y = -Math.PI / 2;
    } else {
      body.position.set(0, 0, 0);
      body.rotation.set(0, 0, 0);
    }
  });
  return (
    <group ref={g} position={STAND[room]}>
      <group>
        {/* legs */}
        {[[-0.1, legL], [0.1, legR]].map(([x, ref], i) => (
          <group key={i} ref={ref as React.RefObject<THREE.Group>} position={[x as number, 0.9, 0]}>
            <mesh position={[0, -0.42, 0]} material={m.jeans} castShadow>
              <capsuleGeometry args={[0.075, 0.7, 4, 10]} />
            </mesh>
            <RBox s={[0.12, 0.08, 0.26]} p={[0, -0.86, 0.05]} m={m.shoe} rad={0.03} />
          </group>
        ))}
        {/* body, arms, head */}
        <RBox s={[0.44, 0.62, 0.25]} p={[0, 1.22, 0]} m={shirt} rad={0.1} />
        {[[-0.27, armL], [0.27, armR]].map(([x, ref], i) => (
          <group key={i} ref={ref as React.RefObject<THREE.Group>} position={[x as number, 1.47, 0]}>
            <mesh position={[0, -0.28, 0]} material={shirt} castShadow>
              <capsuleGeometry args={[0.06, 0.45, 4, 10]} />
            </mesh>
            <mesh position={[0, -0.58, 0]} material={skin}>
              <sphereGeometry args={[0.055, 12, 10]} />
            </mesh>
          </group>
        ))}
        <Cyl rt={0.05} h={0.1} p={[0, 1.57, 0]} m={skin} />
        <mesh position={[0, 1.71, 0]} material={skin} castShadow scale={[1, 1.12, 1]}>
          <sphereGeometry args={[0.115, 20, 16]} />
        </mesh>
        <mesh position={[0, 1.75, -0.015]} material={m.hair} scale={[1.05, 1.0, 1.08]}>
          <sphereGeometry args={[0.118, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
        </mesh>
        {parcel && <RBox s={[0.42, 0.3, 0.32]} p={[0, 1.1, 0.33]} m={m.cardboard} rad={0.01} />}
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Outside: garden, drive, street

export function Tree({ at, s = 1, m }: { at: V3; s?: number; m: Mats }) {
  const blobs: [V3, number, number][] = [
    [[0, 3.2, 0], 1.3, 0], [[0.8, 2.8, 0.3], 0.95, 1], [[-0.7, 2.9, -0.2], 1.0, 2], [[0.1, 3.9, -0.4], 0.9, 1], [[-0.3, 2.6, 0.7], 0.85, 0],
  ];
  return (
    <group position={at} scale={s}>
      <Cyl rt={0.13} rb={0.2} h={2.6} p={[0, 1.3, 0]} m={m.trunk} seg={10} />
      {blobs.map(([p, r, k], i) => (
        <mesh key={i} position={p} material={[m.leaf, m.leaf2, m.leaf3][k]} castShadow receiveShadow>
          <icosahedronGeometry args={[r, 2]} />
        </mesh>
      ))}
    </group>
  );
}

function Car({ at, rotY, m }: { at: V3; rotY: number; m: Mats }) {
  return (
    <group position={at} rotation={[0, rotY, 0]}>
      <RBox s={[1.78, 0.62, 4.2]} p={[0, 0.62, 0]} m={m.carPaint} rad={0.22} />
      <RBox s={[1.6, 0.5, 2.2]} p={[0, 1.12, -0.25]} m={m.carGlass} rad={0.2} />
      <RBox s={[1.5, 0.08, 1.9]} p={[0, 1.38, -0.25]} m={m.carPaint} rad={0.04} />
      {[[-0.82, 1.35], [0.82, 1.35], [-0.82, -1.35], [0.82, -1.35]].map(([x, z], i) => (
        <group key={i} position={[x, 0.34, z]} rotation={[0, 0, Math.PI / 2]}>
          <Cyl rt={0.34} h={0.24} m={m.tyre} />
          <Cyl rt={0.2} h={0.25} m={m.chrome} />
        </group>
      ))}
      {[-0.6, 0.6].map((x) => (
        <group key={x}>
          <RBox s={[0.36, 0.12, 0.05]} p={[x, 0.75, 2.1]} m={m.lightLens} rad={0.02} />
          <RBox s={[0.36, 0.1, 0.05]} p={[x, 0.78, -2.1]} m={m.rearLens} rad={0.02} />
        </group>
      ))}
    </group>
  );
}

function Fence({ from, to, m }: { from: [number, number]; to: [number, number]; m: Mats }) {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const len = Math.hypot(dx, dz);
  const n = Math.max(1, Math.round(len / 1.8));
  return (
    <group position={[from[0], 0, from[1]]} rotation={[0, -Math.atan2(dz, dx), 0]}>
      {Array.from({ length: n }, (_, i) => (
        <group key={i} position={[(len / n) * (i + 0.5), 0, 0]}>
          <Box s={[len / n - 0.04, 1.5, 0.03]} p={[0, 0.85, 0]} m={m.fence} />
          {[0.3, 0.85, 1.4].map((y) => (
            <Box key={y} s={[len / n - 0.04, 0.06, 0.05]} p={[0, y, 0.035]} m={m.woodMid} cast={false} />
          ))}
        </group>
      ))}
      {Array.from({ length: n + 1 }, (_, i) => (
        <Box key={i} s={[0.1, 1.7, 0.1]} p={[(len / n) * i, 0.85, 0]} m={m.woodDark} />
      ))}
    </group>
  );
}

function Outside({ m, night }: { m: Mats; night: boolean }) {
  const flowers = useMemo(() => {
    const out: { p: V3; c: string }[] = [];
    const cols = ['#e05a6d', '#f2c14e', '#ffffff', '#9a6fd1', '#f08a4b'];
    for (let i = 0; i < 46; i++) {
      const x = -6.2 + (i % 23) * 0.55 + ((i * 37) % 7) * 0.03;
      if (x > -5.5 && x < -3.9) continue;
      if (x > 0.9 && x < 4.6) continue;
      out.push({ p: [x, 0.18 + (i % 3) * 0.05, 5.45 + Math.floor(i / 23) * 0.3], c: cols[i % 5] });
    }
    return out;
  }, []);
  const flowerMats = useMemo(() => Object.fromEntries(['#e05a6d', '#f2c14e', '#ffffff', '#9a6fd1', '#f08a4b'].map((c) => [c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })])), []);
  return (
    <group>
      <mesh geometry={planeGeo(120, 120, 2)} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} material={m.grass} receiveShadow />
      {/* path, porch step and drive */}
      <mesh geometry={planeGeo(1.3, 6.1, 1.2)} rotation={[-Math.PI / 2, 0, 0]} position={[-4.75, 0.004, 8.15]} material={m.paving} receiveShadow />
      <Box s={[1.7, 0.14, 0.7]} p={[-4.75, 0.07, 5.47]} m={m.concrete} />
      <mesh geometry={planeGeo(3.6, 6.1, 1)} rotation={[-Math.PI / 2, 0, 0]} position={[2.75, 0.004, 8.15]} material={m.blockPave} receiveShadow />
      {/* porch canopy and lantern */}
      <group position={[-4.75, 2.62, 5.5]}>
        <Box s={[1.9, 0.08, 0.95]} r={[0.18, 0, 0]} m={m.woodDark} />
        {[-0.85, 0.85].map((x) => (
          <Box key={x} s={[0.06, 0.06, 0.7]} p={[x, -0.25, -0.1]} r={[-0.6, 0, 0]} m={m.woodDark} />
        ))}
      </group>
      <group position={[-5.55, 2.05, 5.2]}>
        <RBox s={[0.16, 0.26, 0.16]} m={night ? m.shadeOn : m.blackMatte} rad={0.02} />
        {night && <pointLight color="#ffcf8a" intensity={2.5} distance={4} decay={1.6} />}
      </group>
      {/* flower beds along the front */}
      <Box s={[12.6, 0.12, 0.75]} p={[0, 0.06, 5.6]} m={m.soil} cast={false} />
      {flowers.map((f, i) => (
        <group key={i} position={f.p}>
          <Cyl rt={0.008} h={0.2} p={[0, -0.08, 0]} m={m.leaf} cast={false} seg={5} />
          <mesh material={flowerMats[f.c]}>
            <icosahedronGeometry args={[0.055, 0]} />
          </mesh>
        </group>
      ))}
      <Plant at={[-3.95, 0.14, 5.55]} size={1.4} m={m} />
      {/* hedge, fences, pavement and road */}
      <RBox s={[8.4, 1.0, 0.7]} p={[-9.35 + 4.2 + 0.15, 0.5, 11.1]} m={m.hedge} rad={0.25} />
      <RBox s={[4.2, 1.0, 0.7]} p={[7.15, 0.5, 11.1]} m={m.hedge} rad={0.25} />
      <Fence from={[-9.2, -8.5]} to={[9.2, -8.5]} m={m} />
      <Fence from={[-9.2, -8.5]} to={[-9.2, 10.8]} m={m} />
      <Fence from={[9.2, -8.5]} to={[9.2, 10.8]} m={m} />
      <mesh geometry={planeGeo(60, 1.8, 1.2)} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 12.35]} material={m.paving} receiveShadow />
      <Box s={[60, 0.14, 0.18]} p={[0, 0.03, 13.3]} m={m.kerb} cast={false} />
      <mesh geometry={planeGeo(60, 7, 2)} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 16.9]} material={m.tarmac} receiveShadow />
      {Array.from({ length: 12 }, (_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[-27 + i * 5, 0.008, 16.9]} material={m.roadLine}>
          <planeGeometry args={[2.4, 0.14]} />
        </mesh>
      ))}
      {/* street lamp */}
      <group position={[7.4, 0, 12.6]}>
        <Cyl rt={0.06} rb={0.09} h={5} p={[0, 2.5, 0]} m={m.blackMatte} seg={10} />
        <Box s={[0.12, 0.08, 1.1]} p={[0, 4.95, 0.5]} m={m.blackMatte} />
        <RBox s={[0.36, 0.12, 0.5]} p={[0, 4.88, 1.0]} m={night ? m.shadeOn : m.blackMatte} rad={0.04} />
        {night && <pointLight position={[0, 4.6, 1.0]} color="#ffd59a" intensity={10} distance={12} decay={1.4} />}
      </group>
      {/* bins */}
      {[[7.1, 2.6, m.blackMatte], [7.1, 3.4, m.leaf2]].map(([x, z, mat], i) => (
        <group key={i} position={[x as number, 0, z as number]}>
          <RBox s={[0.58, 1.0, 0.7]} p={[0, 0.5, 0]} m={mat as THREE.Material} rad={0.04} />
          <RBox s={[0.62, 0.05, 0.74]} p={[0, 1.02, 0]} m={mat as THREE.Material} rad={0.02} />
        </group>
      ))}
      <Car at={[2.75, 0, 8.4]} rotY={Math.PI} m={m} />
      <Tree at={[-7.6, 0, -6.9]} s={1.1} m={m} />
      <Tree at={[7.8, 0, -7.2]} s={0.9} m={m} />
      <Tree at={[-7.9, 0, 9.2]} s={0.95} m={m} />
      <Tree at={[-13, 0, 2]} s={1.3} m={m} />
      <Tree at={[13, 0, -3]} s={1.2} m={m} />
    </group>
  );
}

// ---------------------------------------------------------------------------

export type HouseView = {
  temps: Record<string, number>;
  room: Node;
  courier: boolean;
  doorOpen: boolean;
  fridgeOpen: boolean;
  lit: Set<string>;
  /** Sockets whose lamp is switched on by a smart plug. */
  litSpots: Set<string>;
  heated: Set<string>;
  /** Spot ids that hold a pupil's device, so the house leaves them free. */
  taken: Set<string>;
  hour: number;
};

export function House({ v, seeThrough, reduced }: { v: HouseView; seeThrough: boolean; reduced: boolean }) {
  const m = useMats();
  const faced = useFacing(seeThrough);
  const door = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (!door.current) return;
    const target = v.doorOpen || v.courier ? -1.35 : 0;
    door.current.rotation.y = reduced ? target : THREE.MathUtils.lerp(door.current.rotation.y, target, Math.min(1, dt * 4));
  });
  const night = v.hour < 7.9 || v.hour > 16.1;
  const tvOn = v.room === 'living' && v.hour >= 17.6 && v.hour < 22.5;
  const lyingDown = v.room === 'bed' && (v.hour >= 22.6 || v.hour < 6.95);
  const plug = (id: string) => v.taken.has(id);
  return (
    <group>
      <Outside m={m} night={night} />
      {/* slab and floors */}
      <Box s={[13.3, 0.16, 10.3]} p={[0, -0.07, 0]} m={m.concrete} />
      <mesh geometry={planeGeo(3.5, 5, 1)} rotation={[-Math.PI / 2, 0, 0]} position={[-4.75, 0.012, 2.5]} material={m.floorOak} receiveShadow />
      <mesh geometry={planeGeo(9.5, 5, 1)} rotation={[-Math.PI / 2, 0, 0]} position={[1.75, 0.012, 2.5]} material={m.floorAsh} receiveShadow />
      <mesh geometry={planeGeo(4.5, 5, 1)} rotation={[-Math.PI / 2, 0, 0]} position={[1.25, 0.012, -2.5]} material={m.floorKitchen} receiveShadow />
      <mesh geometry={planeGeo(5.5, 5, 1)} rotation={[-Math.PI / 2, 0, 0]} position={[-3.75, 0.012, -2.5]} material={m.carpetBed} receiveShadow />
      <mesh geometry={planeGeo(3, 5, 1)} rotation={[-Math.PI / 2, 0, 0]} position={[5, 0.012, -2.5]} material={m.floorBath} receiveShadow />

      {/* outside walls */}
      <WallRun from={[-6.62, 5]} to={[6.62, 5]} t={0.24} outer={1} ghost={faced.front} m={m}
        openings={[
          { a: 1.37, b: 2.37, bottom: 0, top: 2.1, kind: 'door' },
          { a: 6.12, b: 8.12, bottom: 0.9, top: 2.1, kind: 'window' },
          { a: 9.62, b: 11.62, bottom: 0.9, top: 2.1, kind: 'window' },
        ]} />
      <WallRun from={[6.62, -5]} to={[-6.62, -5]} t={0.24} outer={1} ghost={faced.back} m={m}
        openings={[
          { a: 3.32, b: 4.22, bottom: 0, top: 2.1, kind: 'door', leaf: true },
          { a: 4.92, b: 6.32, bottom: 1.1, top: 2.1, kind: 'window' },
          { a: 10.12, b: 11.62, bottom: 0.9, top: 2.1, kind: 'window' },
        ]} />
      <WallRun from={[-6.5, -5]} to={[-6.5, 5]} t={0.24} outer={1} ghost={faced.left} m={m} openings={[]} />
      <WallRun from={[6.5, 5]} to={[6.5, -5]} t={0.24} outer={1} ghost={faced.right} m={m}
        openings={[{ a: 7.6, b: 8.6, bottom: 1.2, top: 2.1, kind: 'window', frosted: true }]} />
      {/* inside walls */}
      <WallRun from={[-3, 0]} to={[-3, 5]} t={0.12} ghost={seeThrough} m={m} openings={[{ a: 2, b: 3, bottom: 0, top: 2.05, kind: 'arch' }]} />
      <WallRun from={[-6.5, 0]} to={[6.5, 0]} t={0.12} ghost={seeThrough} m={m}
        openings={[
          { a: 1.9, b: 2.8, bottom: 0, top: 2.05, kind: 'arch' },
          { a: 7.0, b: 8.5, bottom: 0, top: 2.1, kind: 'arch' },
          { a: 10.5, b: 11.4, bottom: 0, top: 2.05, kind: 'arch' },
        ]} />
      <WallRun from={[-1, -5]} to={[-1, 0]} t={0.12} ghost={seeThrough} m={m} />
      <WallRun from={[3.5, -5]} to={[3.5, 0]} t={0.12} ghost={seeThrough} m={m} />

      {/* front door, swings open when someone comes in or out */}
      <group position={[-5.25, 0, 4.95]}>
        <group ref={door}>
          <Box s={[1.0, 2.08, 0.06]} p={[0.5, 1.04, 0]} m={faced.front ? m.ghost : m.door} />
          {!faced.front && (
            <>
              <Box s={[0.36, 0.5, 0.065]} p={[0.5, 1.55, 0]} m={m.glass} cast={false} />
              {[0.35, 0.65].map((x) => (
                <Box key={x} s={[0.3, 0.55, 0.07]} p={[x, 0.55, 0]} m={m.door} cast={false} />
              ))}
              <Box s={[0.04, 0.2, 0.06]} p={[0.88, 1.0, 0.06]} m={m.brass} cast={false} />
              <Box s={[0.04, 0.2, 0.06]} p={[0.88, 1.0, -0.06]} m={m.brass} cast={false} />
              <Box s={[0.3, 0.05, 0.02]} p={[0.5, 0.9, 0.04]} m={m.brass} cast={false} />
            </>
          )}
        </group>
      </group>

      {/* ---- hall ---- */}
      <RBox s={[0.4, 0.04, 1.7]} p={[-6.17, 0.78, 2.15]} m={m.oak} rad={0.01} />
      {[[1.35], [2.95]].map(([z]) => (
        <group key={z}>
          <Box s={[0.04, 0.76, 0.04]} p={[-6.33, 0.38, z]} m={m.woodDark} />
          <Box s={[0.04, 0.76, 0.04]} p={[-6.0, 0.38, z]} m={m.woodDark} />
        </group>
      ))}
      <mesh position={[-6.36, 1.5, 2.15]} rotation={[0, Math.PI / 2, 0]} material={m.chrome}>
        <planeGeometry args={[0.6, 0.8]} />
      </mesh>
      <Box s={[0.03, 0.86, 0.66]} p={[-6.365, 1.5, 2.15]} m={m.woodDark} cast={false} />
      <Lamp at={[-6.17, 0.8, 2.85]} on={v.litSpots.has('hall-socket')} m={m} />
      <Box s={[1.0, 0.012, 0.6]} p={[-4.75, 0.018, 4.4]} m={m.mat} cast={false} />
      <Box s={[0.05, 0.05, 0.9]} p={[-3.1, 1.75, 3.6]} m={m.woodDark} cast={false} />
      <RBox s={[0.16, 0.85, 0.42]} p={[-3.2, 1.3, 3.35]} m={m.coat} rad={0.07} />
      <RBox s={[0.16, 0.75, 0.38]} p={[-3.2, 1.36, 3.85]} m={m.coat2} rad={0.07} />
      <Radiator at={[-6.33, 0.62, 3.95]} rotY={Math.PI / 2} len={0.8} hot={v.heated.has('hall')} m={m} />

      {/* ---- living room ---- */}
      <Box s={[3.2, 0.012, 2.3]} p={[1.9, 0.02, 2.6]} m={m.rugLiving} cast={false} />
      <group position={[1.95, 0, 2.6]}>
        <RBox s={[0.95, 0.42, 2.4]} p={[0.05, 0.23, 0]} m={m.sofa} rad={0.06} />
        <RBox s={[0.24, 0.82, 2.4]} p={[-0.38, 0.5, 0]} m={m.sofa} rad={0.08} />
        <RBox s={[0.95, 0.6, 0.2]} p={[0.05, 0.32, -1.1]} m={m.sofa} rad={0.08} />
        <RBox s={[0.95, 0.6, 0.2]} p={[0.05, 0.32, 1.1]} m={m.sofa} rad={0.08} />
        <RBox s={[0.68, 0.16, 0.98]} p={[0.12, 0.51, -0.5]} m={m.sofa} rad={0.07} />
        <RBox s={[0.68, 0.16, 0.98]} p={[0.12, 0.51, 0.5]} m={m.sofa} rad={0.07} />
        <RBox s={[0.16, 0.48, 0.98]} p={[-0.2, 0.78, -0.5]} r={[0, 0, -0.12]} m={m.sofa} rad={0.07} />
        <RBox s={[0.16, 0.48, 0.98]} p={[-0.2, 0.78, 0.5]} r={[0, 0, -0.12]} m={m.sofa} rad={0.07} />
        <RBox s={[0.12, 0.38, 0.38]} p={[-0.05, 0.75, -0.8]} r={[0, 0.3, -0.2]} m={m.cushion} rad={0.06} />
        <RBox s={[0.12, 0.38, 0.38]} p={[-0.05, 0.75, 0.82]} r={[0, -0.3, -0.2]} m={m.throw} rad={0.06} />
        {[[-0.35, -1.1], [-0.35, 1.1], [0.45, -1.1], [0.45, 1.1]].map(([x, z], i) => (
          <Cyl key={i} rt={0.025} h={0.06} p={[x, 0.01, z]} m={m.woodDark} seg={8} />
        ))}
      </group>
      <group position={[3.55, 0, 2.6]}>
        <RBox s={[0.7, 0.05, 1.2]} p={[0, 0.42, 0]} m={m.oak} rad={0.015} />
        <RBox s={[0.6, 0.03, 1.1]} p={[0, 0.14, 0]} m={m.oak} rad={0.01} />
        {[[-0.3, -0.55], [0.3, -0.55], [-0.3, 0.55], [0.3, 0.55]].map(([x, z], i) => (
          <Box key={i} s={[0.04, 0.4, 0.04]} p={[x, 0.2, z]} m={m.woodDark} />
        ))}
        <Cyl rt={0.08} h={0.08} p={[0.05, 0.48, 0.25]} m={m.ceramic} />
        <Books at={[-0.05, 0.445, -0.2]} len={0.25} m={m} seed={7} />
      </group>
      <group position={[6.13, 0, 2.75]}>
        <RBox s={[0.45, 0.5, 2.3]} p={[0, 0.27, 0]} m={m.woodMid} rad={0.02} />
        {[-0.75, 0, 0.75].map((z) => (
          <Box key={z} s={[0.01, 0.4, 0.7]} p={[-0.23, 0.27, z]} m={m.woodDark} cast={false} />
        ))}
        <Box s={[0.05, 0.03, 0.3]} p={[0.02, 0.535, -0.05]} m={m.blackMatte} />
        <Box s={[0.03, 0.14, 0.06]} p={[0.02, 0.6, -0.05]} m={m.blackMatte} />
        <RBox s={[0.05, 0.74, 1.3]} p={[0.04, 1.05, -0.05]} m={m.blackGloss} rad={0.01} />
        <mesh position={[0.012, 1.05, -0.05]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[1.24, 0.68]} />
          <meshStandardMaterial color={tvOn ? '#5f8fbf' : '#06080b'} emissive={tvOn ? '#4a7fb5' : '#000000'} emissiveIntensity={tvOn ? 0.9 : 0} roughness={0.1} />
        </mesh>
        {tvOn && <pointLight position={[-0.6, 1.05, -0.05]} color="#8fb6e8" intensity={1.4} distance={4} />}
      </group>
      <group position={[-2.78, 0, 0.95]}>
        <Box s={[0.32, 1.9, 1.0]} p={[0, 0.95, 0]} m={m.oak} />
        {[0.05, 0.5, 0.95, 1.4, 1.85].map((y) => (
          <Box key={y} s={[0.3, 0.03, 0.96]} p={[0.02, y, 0]} m={m.woodMid} cast={false} />
        ))}
        {[0.065, 0.515, 0.965, 1.415].map((y, i) => (
          <Books key={y} at={[0.03, y, 0]} len={0.92} m={m} seed={i * 13 + 3} />
        ))}
      </group>
      <Lamp at={[-2.5, 0, 4.45]} on={v.litSpots.has('living-socket')} floor m={m} />
      <Plant at={[5.9, 0, 4.45]} size={1.5} m={m} />
      <Plant at={[-0.9, 0, 4.5]} size={1.1} m={m} />
      {!faced.front && [[-0.5, 1.5], [3, 5]].map(([a, b]) => (
        <group key={a}>
          <RBox s={[0.34, 2.3, 0.08]} p={[a - 0.12, 1.2, 4.8]} m={m.curtain} rad={0.035} />
          <RBox s={[0.34, 2.3, 0.08]} p={[b + 0.12, 1.2, 4.8]} m={m.curtain} rad={0.035} />
          <Cyl rt={0.015} h={b - a + 0.8} p={[(a + b) / 2, 2.38, 4.8]} r={[0, 0, Math.PI / 2]} m={m.brass} />
        </group>
      ))}
      <Radiator at={[4.0, 0.62, 4.82]} rotY={Math.PI} len={1.2} hot={v.heated.has('living')} m={m} />

      {/* ---- kitchen ---- */}
      <group>
        <RBox s={[2.3, 0.84, 0.6]} p={[1.05, 0.43, -4.58]} m={m.cabinetSage} rad={0.01} />
        {[0, 1, 2, 3].map((i) => (
          <group key={i}>
            <Box s={[0.54, 0.7, 0.01]} p={[-0.07 + 0.25 + i * 0.57, 0.48, -4.275]} m={m.cabinetSage} cast={false} />
            <Box s={[0.18, 0.02, 0.025]} p={[-0.07 + 0.25 + i * 0.57, 0.78, -4.26]} m={m.steel} cast={false} />
          </group>
        ))}
        <RBox s={[2.36, 0.04, 0.64]} p={[1.05, 0.9, -4.56]} m={m.worktop} rad={0.01} />
        <Box s={[0.6, 0.03, 0.42]} p={[1.05, 0.905, -4.55]} m={m.steel} cast={false} />
        <Box s={[0.52, 0.02, 0.34]} p={[1.05, 0.91, -4.55]} m={m.blackMatte} cast={false} />
        <Cyl rt={0.015} h={0.32} p={[1.05, 1.06, -4.8]} m={m.chrome} />
        <mesh position={[1.05, 1.22, -4.72]} rotation={[0, Math.PI / 2, 0]} material={m.chrome}>
          <torusGeometry args={[0.08, 0.013, 8, 16, Math.PI]} />
        </mesh>
        {/* kettle and a bowl of fruit */}
        <Cyl rt={0.08} rb={0.1} h={0.22} p={[1.95, 1.03, -4.62]} m={m.steel} />
        <Cyl rt={0.14} rb={0.08} h={0.08} p={[0.3, 0.96, -4.5]} m={m.ceramic} />
        {[[0.26, -4.47, '#d9472b'], [0.34, -4.52, '#e6b422'], [0.3, -4.44, '#6fae3a']].map(([x, z, c], i) => (
          <mesh key={i} position={[x as number, 1.02, z as number]}>
            <sphereGeometry args={[0.045, 12, 10]} />
            <meshStandardMaterial color={c as string} roughness={0.4} />
          </mesh>
        ))}
        {/* side run with the hob and oven */}
        <RBox s={[0.6, 0.84, 2.3]} p={[-0.64, 0.43, -2.75]} m={m.cabinetSage} rad={0.01} />
        <RBox s={[0.64, 0.04, 2.34]} p={[-0.62, 0.9, -2.75]} m={m.worktop} rad={0.01} />
        <Box s={[0.5, 0.012, 0.56]} p={[-0.62, 0.925, -2.6]} m={m.blackGloss} cast={false} />
        {[[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]].map(([x, z], i) => (
          <mesh key={i} position={[-0.62 + x, 0.933, -2.6 + z]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.06, 0.075, 24]} />
            <meshStandardMaterial color="#3a3d42" />
          </mesh>
        ))}
        <Box s={[0.01, 0.55, 0.56]} p={[-0.335, 0.48, -2.6]} m={m.blackGloss} cast={false} />
        <Box s={[0.025, 0.02, 0.4]} p={[-0.32, 0.8, -2.6]} m={m.steel} cast={false} />
        {/* dining table and chairs */}
        <group position={[1.9, 0, -2.4]}>
          <RBox s={[1.4, 0.05, 0.85]} p={[0, 0.75, 0]} m={m.oak} rad={0.015} />
          {[[-0.62, -0.36], [0.62, -0.36], [-0.62, 0.36], [0.62, 0.36]].map(([x, z], i) => (
            <Box key={i} s={[0.05, 0.73, 0.05]} p={[x, 0.365, z]} m={m.woodDark} />
          ))}
          <Chair at={[-0.35, 0, -0.62]} rotY={0} m={m} />
          <Chair at={[0.35, 0, -0.62]} rotY={0} m={m} />
          <Chair at={[-0.35, 0, 0.62]} rotY={Math.PI} m={m} />
          <Chair at={[0.35, 0, 0.62]} rotY={Math.PI} m={m} />
          <Cyl rt={0.06} rb={0.05} h={0.18} p={[0, 0.86, 0]} m={m.ceramic} />
        </group>
        {!plug('kitchen-fridge') && <Fridge smart={false} open={v.fridgeOpen} m={m} />}
      </group>

      {/* ---- bedroom ---- */}
      <Box s={[2.2, 0.012, 1.7]} p={[-4.1, 0.02, -2.5]} m={m.rugBed} cast={false} />
      <group position={[-5.3, 0, -2.5]}>
        <RBox s={[2.1, 0.3, 1.66]} p={[0, 0.2, 0]} m={m.woodMid} rad={0.03} />
        <RBox s={[2.0, 0.22, 1.56]} p={[0, 0.45, 0]} m={m.pillow} rad={0.06} />
        <RBox s={[1.45, 0.1, 1.64]} p={[0.32, 0.6, 0]} m={m.duvet} rad={0.05} />
        <RBox s={[0.5, 0.11, 1.66]} p={[0.75, 0.62, 0]} m={m.throw} rad={0.05} />
        <RBox s={[0.38, 0.14, 0.62]} p={[-0.78, 0.62, -0.38]} r={[0, 0, 0.25]} m={m.pillow} rad={0.06} />
        <RBox s={[0.38, 0.14, 0.62]} p={[-0.78, 0.62, 0.38]} r={[0, 0, 0.25]} m={m.pillow} rad={0.06} />
        <RBox s={[0.1, 1.15, 1.75]} p={[-1.03, 0.6, 0]} m={m.sofa} rad={0.04} />
      </group>
      {[-3.78, -1.22].map((z) => (
        <RBox key={z} s={[0.45, 0.58, 0.45]} p={[-6.12, 0.3, z]} m={m.oak} rad={0.02} />
      ))}
      <Lamp at={[-6.12, 0.59, -3.78]} on={v.litSpots.has('bed-socket')} m={m} />
      <group position={[-1.95, 0, -4.55]}>
        <RBox s={[1.5, 2.1, 0.6]} p={[0, 1.05, 0]} m={m.woodLight} rad={0.02} />
        <Box s={[0.01, 2.0, 0.01]} p={[0, 1.05, 0.305]} m={m.woodDark} cast={false} />
        {[-0.08, 0.08].map((x) => (
          <Box key={x} s={[0.02, 0.3, 0.03]} p={[x, 1.1, 0.32]} m={m.steel} cast={false} />
        ))}
      </group>
      <Radiator at={[-4.25, 0.62, -4.82]} len={1.2} hot={v.heated.has('bed')} m={m} />
      {!faced.back && [[-5, -3.5]].map(([a, b]) => (
        <group key={a}>
          <RBox s={[0.3, 2.2, 0.08]} p={[a - 0.1, 1.2, -4.8]} m={m.curtain} rad={0.035} />
          <RBox s={[0.3, 2.2, 0.08]} p={[b + 0.1, 1.2, -4.8]} m={m.curtain} rad={0.035} />
        </group>
      ))}

      {/* ---- bathroom ---- */}
      <group position={[4.5, 0, -4.47]}>
        <RBox s={[1.72, 0.56, 0.78]} p={[0, 0.28, 0]} m={m.ceramic} rad={0.06} />
        <RBox s={[1.5, 0.04, 0.56]} p={[0, 0.54, 0]} m={m.water} rad={0.02} />
        <Cyl rt={0.015} h={0.2} p={[0.7, 0.68, -0.28]} m={m.chrome} />
      </group>
      <group position={[6.1, 0, -1.4]}>
        <RBox s={[0.48, 0.4, 0.36]} p={[0, 0.2, 0]} m={m.ceramic} rad={0.08} />
        <RBox s={[0.54, 0.05, 0.4]} p={[-0.02, 0.42, 0]} m={m.ceramic} rad={0.025} />
        <RBox s={[0.2, 0.42, 0.42]} p={[0.2, 0.64, 0]} m={m.ceramic} rad={0.03} />
      </group>
      <group position={[3.82, 0, -2.85]}>
        <Cyl rt={0.08} rb={0.11} h={0.75} p={[0, 0.375, 0]} m={m.ceramic} />
        <RBox s={[0.42, 0.14, 0.56]} p={[0.02, 0.82, 0]} m={m.ceramic} rad={0.05} />
        <Cyl rt={0.012} h={0.15} p={[-0.13, 0.95, 0]} m={m.chrome} />
        <mesh position={[-0.235, 1.5, 0]} rotation={[0, Math.PI / 2, 0]} material={m.chrome}>
          <planeGeometry args={[0.5, 0.65]} />
        </mesh>
      </group>
      <TowelRail at={[5.7, 0.15, -0.12]} hot={v.heated.has('bath')} m={m} />

      {/* plain lights in rooms without a smart bulb */}
      {(['hall', 'living', 'kitchen', 'bed', 'bath'] as const).map((r) =>
        plug(`${r}-light`) ? null : <Pendant key={r} at={{ hall: [-4.75, 2.6, 2.5], living: [1.75, 2.6, 2.5], kitchen: [1.25, 2.6, -2.4], bed: [-3.75, 2.6, -2.5], bath: [5, 2.6, -2.5] }[r] as V3} m={m} />,
      )}

      <Person room={v.room} lying={lyingDown} shirt={m.shirtTeal} skin={m.skin} reduced={reduced} m={m} />
      <Person room={v.courier ? 'porch' : 'out'} shirt={m.hiVis} skin={m.skin2} parcel reduced={reduced} m={m} />
    </group>
  );
}

/** A fridge-freezer: plain, or smart with a screen on the door. */
export function Fridge({ smart, open, m }: { smart: boolean; open: boolean; m: Mats }) {
  return (
    <group position={[-0.52, 0, -4.5]}>
      <RBox s={[0.7, 1.85, 0.68]} p={[0, 0.925, 0]} m={m.steel} rad={0.03} />
      <group position={[0.35, 0, 0.345]} rotation={[0, open ? 1.2 : 0, 0]}>
        <RBox s={[0.7, 1.12, 0.05]} p={[-0.35, 0.62, 0]} m={m.steel} rad={0.02} />
        <Box s={[0.025, 0.5, 0.03]} p={[-0.65, 0.95, 0.04]} m={m.chrome} />
      </group>
      <RBox s={[0.7, 0.66, 0.05]} p={[0, 1.53, 0.345]} m={m.steel} rad={0.02} />
      <Box s={[0.025, 0.3, 0.03]} p={[-0.3, 1.45, 0.385]} m={m.chrome} />
      {smart && (
        <mesh position={[0.05, 1.5, 0.372]}>
          <planeGeometry args={[0.32, 0.42]} />
          <meshStandardMaterial color="#123047" emissive="#2d8bd0" emissiveIntensity={0.7} roughness={0.1} />
        </mesh>
      )}
    </group>
  );
}
