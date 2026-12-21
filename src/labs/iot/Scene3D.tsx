// IoTCraft 3D scene: the greenhouse or the house, the devices pupils add,
// the links to the hub and the data packets travelling to the cloud. It only
// replays what the simulation recorded; nothing is decided here.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Asset, IoTDesign, IoTScenario } from './engine';
import { usableIn } from './engine';

export type SceneFrame = {
  t: number;
  state: any;
  sensors: Record<string, number | boolean>;
  actuators: Record<string, boolean>;
};
export type CameraCommand = { n: number; kind: 'left' | 'right' | 'in' | 'out' | 'reset' };

type V3 = [number, number, number];
const KIND_COLOUR: Record<Asset['kind'], string> = {
  sensor: '#0ea5e9',
  actuator: '#f97316',
  network: '#8b5cf6',
  cloud: '#64748b',
  app: '#14b8a6',
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const hourOf = (t: number) => (t / 3600) % 24;

// ---------------------------------------------------------------------------
// Camera

function Controls({ cmd, reduced }: { cmd: CameraCommand | null; reduced: boolean }) {
  const { camera, gl } = useThree();
  const ctl = useRef<OrbitControls | null>(null);
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement);
    c.target.set(0, 1, 0);
    c.enableDamping = !reduced;
    c.minDistance = 6;
    c.maxDistance = 26;
    c.maxPolarAngle = Math.PI / 2.15;
    c.update();
    ctl.current = c;
    return () => c.dispose();
  }, [camera, gl, reduced]);
  useEffect(() => {
    const c = ctl.current;
    if (!c || !cmd) return;
    const off = camera.position.clone().sub(c.target);
    if (cmd.kind === 'left' || cmd.kind === 'right') off.applyAxisAngle(new THREE.Vector3(0, 1, 0), (cmd.kind === 'left' ? -1 : 1) * (Math.PI / 6));
    if (cmd.kind === 'in') off.multiplyScalar(0.8);
    if (cmd.kind === 'out') off.multiplyScalar(1.25);
    if (cmd.kind === 'reset') {
      c.target.set(0, 1, 0);
      off.set(9, 7, 11);
    }
    const len = Math.min(26, Math.max(6, off.length()));
    off.setLength(len);
    camera.position.copy(c.target).add(off);
    c.update();
  }, [cmd, camera]);
  useFrame(() => ctl.current?.update());
  return null;
}

// ---------------------------------------------------------------------------
// Sky and light follow the clock

function Sky({ t }: { t: number }) {
  const { scene } = useThree();
  const sun = useRef<THREE.DirectionalLight>(null);
  const amb = useRef<THREE.HemisphereLight>(null);
  const h = hourOf(t);
  const elev = Math.max(0, Math.sin((Math.PI * (h - 6)) / 14));
  useEffect(() => {
    const night = new THREE.Color('#0f1b33');
    const day = new THREE.Color('#a7d8f5');
    const dusk = new THREE.Color('#f6b48a');
    const c = night.clone().lerp(day, Math.min(1, elev * 2.2));
    if (elev > 0 && elev < 0.25) c.lerp(dusk, 0.35 * (1 - elev / 0.25));
    scene.background = c;
    scene.fog = new THREE.Fog(c, 28, 60);
  }, [scene, elev]);
  const angle = (Math.PI * (h - 6)) / 14;
  return (
    <>
      <hemisphereLight ref={amb} args={['#ffffff', '#5b7f3a', 0.35 + elev * 0.55]} />
      <directionalLight
        ref={sun}
        position={[Math.cos(angle) * -14, 4 + elev * 14, 6]}
        intensity={0.15 + elev * 1.6}
        color={elev < 0.2 ? '#ffd7a8' : '#fff8e8'}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      {elev > 0.02 && (
        <mesh position={[Math.cos(angle) * -18, 2 + elev * 16, -14]}>
          <sphereGeometry args={[1.1, 24, 24]} />
          <meshBasicMaterial color="#ffd34d" />
        </mesh>
      )}
      {elev <= 0.02 && (
        <mesh position={[10, 12, -16]}>
          <sphereGeometry args={[0.7, 24, 24]} />
          <meshBasicMaterial color="#e5e7eb" />
        </mesh>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Labels drawn on a canvas, in Lexend where the font has loaded

function makeLabel(text: string, bg: string, fg: string) {
  const c = document.createElement('canvas');
  const scale = 2;
  const ctx = c.getContext('2d')!;
  const font = `600 ${28 * scale}px Lexend, "Segoe UI", sans-serif`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 36 * scale;
  const h = 52 * scale;
  c.width = w;
  c.height = h;
  ctx.font = font;
  ctx.fillStyle = bg;
  const r = 18 * scale;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, r);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, aspect: w / h };
}

export function Label({ text, position, bg = '#1f2937', fg = '#ffffff', size = 0.42 }: { text: string; position: V3; bg?: string; fg?: string; size?: number }) {
  const { tex, aspect } = useMemo(() => makeLabel(text, bg, fg), [text, bg, fg]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <sprite position={position} scale={[size * aspect, size, 1]} renderOrder={10}>
      <spriteMaterial map={tex} depthTest={false} transparent />
    </sprite>
  );
}

// ---------------------------------------------------------------------------
// Links and data packets

function curveBetween(a: V3, b: V3) {
  const mid = new THREE.Vector3((a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 1.2, (a[2] + b[2]) / 2);
  return new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a), mid, new THREE.Vector3(...b));
}

function Link({ from, to, colour, packets, reduced, offset = 0, speed = 0.45 }: { from: V3; to: V3; colour: string; packets: boolean; reduced: boolean; offset?: number; speed?: number }) {
  const curve = useMemo(() => curveBetween(from, to), [from, to]);
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry().setFromPoints(curve.getPoints(32));
    const m = new THREE.LineDashedMaterial({ color: colour, dashSize: 0.18, gapSize: 0.12, transparent: true, opacity: 0.9 });
    const l = new THREE.Line(g, m);
    l.computeLineDistances();
    return l;
  }, [curve, colour]);
  useEffect(() => () => {
    line.geometry.dispose();
    (line.material as THREE.Material).dispose();
  }, [line]);
  const dot = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!dot.current) return;
    const k = (clock.elapsedTime * speed + offset) % 1;
    dot.current.position.copy(curve.getPoint(k));
  });
  return (
    <group>
      <primitive object={line} />
      {packets && !reduced && (
        <mesh ref={dot}>
          <sphereGeometry args={[0.1, 12, 12]} />
          <meshBasicMaterial color={colour} />
        </mesh>
      )}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Devices

function DeviceModel({ asset, added, online, selected, reading, onSelect, reduced }: { asset: Asset; added: boolean; online: boolean; selected: boolean; reading?: string; onSelect: (id: string) => void; reduced: boolean }) {
  const led = useRef<THREE.MeshStandardMaterial>(null);
  const ring = useRef<THREE.Mesh>(null);
  const [hover, setHover] = useState(false);
  useFrame(({ clock }) => {
    if (led.current) led.current.emissiveIntensity = online ? (reduced ? 1.2 : 0.8 + 0.6 * Math.abs(Math.sin(clock.elapsedTime * 3))) : 0.1;
    if (ring.current && !reduced) ring.current.rotation.z = clock.elapsedTime * 0.8;
  });
  const colour = KIND_COLOUR[asset.kind];
  const events = {
    onClick: (e: any) => {
      e.stopPropagation();
      onSelect(asset.id);
    },
    onPointerOver: (e: any) => {
      e.stopPropagation();
      setHover(true);
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      setHover(false);
      document.body.style.cursor = '';
    },
  };
  if (!added)
    return (
      <group position={asset.at}>
        <mesh {...events} rotation={[-Math.PI / 2, 0, 0]} ref={ring}>
          <torusGeometry args={[0.32, 0.04, 8, 32, Math.PI * 1.6]} />
          <meshBasicMaterial color={selected || hover ? '#facc15' : colour} transparent opacity={0.85} />
        </mesh>
        <mesh {...events}>
          <boxGeometry args={[0.34, 0.34, 0.34]} />
          <meshStandardMaterial color={colour} transparent opacity={0.22} />
        </mesh>
        {(hover || selected) && <Label text={`Add ${asset.label.toLowerCase()} here`} position={[0, 0.75, 0]} bg="#facc15" fg="#1f2937" size={0.36} />}
      </group>
    );
  const body =
    asset.kind === 'cloud' ? (
      <group {...events}>
        {[[-0.55, 0, 0, 0.55], [0, 0.2, 0, 0.7], [0.6, 0, 0, 0.5], [0.25, -0.1, 0.3, 0.45]].map(([x, y, z, r], i) => (
          <mesh key={i} position={[x, y, z]}>
            <sphereGeometry args={[r, 20, 20]} />
            <meshStandardMaterial color={online ? '#f8fafc' : '#94a3b8'} />
          </mesh>
        ))}
      </group>
    ) : asset.kind === 'app' ? (
      <group {...events} rotation={[0, -0.5, 0]}>
        <mesh>
          <boxGeometry args={[0.7, 1.3, 0.08]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
        <mesh position={[0, 0, 0.045]}>
          <planeGeometry args={[0.6, 1.1]} />
          <meshStandardMaterial ref={led} color="#14b8a6" emissive="#14b8a6" />
        </mesh>
      </group>
    ) : asset.kind === 'network' ? (
      <group {...events}>
        <mesh>
          <boxGeometry args={[0.8, 0.2, 0.5]} />
          <meshStandardMaterial color="#f1f5f9" />
        </mesh>
        {[-0.25, 0.25].map((x) => (
          <mesh key={x} position={[x, 0.32, -0.15]}>
            <cylinderGeometry args={[0.03, 0.03, 0.5]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
        ))}
        <mesh position={[0.28, 0.02, 0.26]}>
          <sphereGeometry args={[0.05, 10, 10]} />
          <meshStandardMaterial ref={led} color={online ? '#22c55e' : '#64748b'} emissive={online ? '#22c55e' : '#000000'} />
        </mesh>
      </group>
    ) : (
      <group {...events}>
        <mesh castShadow>
          <boxGeometry args={[0.36, 0.36, 0.22]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
        <mesh position={[0, 0, 0.115]}>
          <circleGeometry args={[0.12, 20]} />
          <meshStandardMaterial color={colour} />
        </mesh>
        <mesh position={[0.12, 0.12, 0.12]}>
          <sphereGeometry args={[0.04, 10, 10]} />
          <meshStandardMaterial ref={led} color={online ? '#22c55e' : '#ef4444'} emissive={online ? '#22c55e' : '#ef4444'} />
        </mesh>
      </group>
    );
  return (
    <group position={asset.at}>
      {body}
      {(selected || hover) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.3, 0]}>
          <ringGeometry args={[0.42, 0.5, 32]} />
          <meshBasicMaterial color="#facc15" side={THREE.DoubleSide} />
        </mesh>
      )}
      {reading ? (
        <Label text={reading} position={[0, asset.kind === 'cloud' ? 1.1 : 0.6, 0]} bg="#0f172a" />
      ) : (
        (hover || selected) && <Label text={online ? asset.label : `${asset.label}: not connected`} position={[0, 0.65, 0]} bg={online ? '#0f172a' : '#b91c1c'} size={0.36} />
      )}
    </group>
  );
}

function Hub({ at, active }: { at: V3; active: boolean }) {
  const screen = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (screen.current) screen.current.emissiveIntensity = active ? 0.6 + 0.3 * Math.sin(clock.elapsedTime * 2) : 0.3;
  });
  return (
    <group position={at}>
      <mesh castShadow>
        <boxGeometry args={[0.8, 0.5, 0.5]} />
        <meshStandardMaterial color="#1e293b" />
      </mesh>
      <mesh position={[0, 0.05, 0.255]}>
        <planeGeometry args={[0.6, 0.28]} />
        <meshStandardMaterial ref={screen} color="#22d3ee" emissive="#22d3ee" />
      </mesh>
      <Label text="Hub" position={[0, 0.62, 0]} bg="#0e7490" size={0.34} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Greenhouse

const ROOF = Math.atan(1.2 / 2.5);

function Greenhouse({ f, d, reduced }: { f: SceneFrame; d: IoTDesign; reduced: boolean }) {
  const s = f.state as { temp: number; soil: number };
  const vent = useRef<THREE.Group>(null);
  const drops = useRef<THREE.Group>(null);
  const heat = Math.max(0, Math.min(1, (s.temp - 18) / 18));
  const glass = new THREE.Color('#bfe6ff').lerp(new THREE.Color('#ff7a59'), heat);
  const wilt = s.soil < 30;
  const scorch = s.temp > 34;
  const leaf = scorch ? '#d97706' : wilt ? '#a3a33a' : '#22a447';
  const soil = new THREE.Color('#c09a6b').lerp(new THREE.Color('#4b3121'), Math.min(1, s.soil / 80));
  useFrame(({ clock }, dt) => {
    if (vent.current) {
      const target = f.actuators.vent ? -0.9 : 0;
      const cur = vent.current.rotation.x;
      vent.current.rotation.x = reduced ? target : lerp(cur, target, Math.min(1, dt * 4));
    }
    if (drops.current)
      drops.current.children.forEach((c, i) => {
        c.visible = !!f.actuators.pump;
        c.position.y = 0.42 - (((clock.elapsedTime * 1.4 + i * 0.37) % 1) * 0.3);
      });
  });
  const posts: V3[] = [[-4, 1.3, -2.5], [4, 1.3, -2.5], [-4, 1.3, 2.5], [4, 1.3, 2.5]];
  const plants: V3[] = [];
  for (const z of [-1.25, 1.25]) for (const x of [-2, -1, 0, 1, 2]) plants.push([x, 0.4, z]);
  const pipes = d.devices.includes('pump');
  return (
    <group>
      {/* floor and beds */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <planeGeometry args={[8, 5]} />
        <meshStandardMaterial color="#d6cfc2" />
      </mesh>
      {[-1.25, 1.25].map((z) => (
        <mesh key={z} position={[0, 0.2, z]} receiveShadow castShadow>
          <boxGeometry args={[5.4, 0.4, 1.1]} />
          <meshStandardMaterial color={soil} />
        </mesh>
      ))}
      {plants.map((p, i) => (
        <group key={i} position={p} scale={[1, wilt ? 0.7 : 1, 1]}>
          <mesh position={[0, 0.3, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.05, 0.6]} />
            <meshStandardMaterial color="#3f7d2a" />
          </mesh>
          <mesh position={[0, 0.68, 0]} castShadow rotation={[wilt ? 0.5 : 0, 0, 0]}>
            <icosahedronGeometry args={[0.3, 1]} />
            <meshStandardMaterial color={leaf} flatShading />
          </mesh>
          <mesh position={[0, 0.98, 0]}>
            <sphereGeometry args={[0.08, 10, 10]} />
            <meshStandardMaterial color={wilt || scorch ? '#a16207' : '#ef4444'} />
          </mesh>
        </group>
      ))}
      {/* pipes and drips */}
      {pipes &&
        [-1.25, 1.25].map((z) => (
          <mesh key={z} position={[-0.3, 0.45, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.04, 0.04, 6]} />
            <meshStandardMaterial color="#1d4ed8" />
          </mesh>
        ))}
      {pipes && (
        <mesh position={[-3.3, 0.3, -1.6]} castShadow>
          <cylinderGeometry args={[0.3, 0.3, 0.6, 20]} />
          <meshStandardMaterial color="#2563eb" />
        </mesh>
      )}
      <group ref={drops}>
        {pipes && plants.map((p, i) => (
          <mesh key={i} position={[p[0] + 0.25, 0.4, p[2]]}>
            <sphereGeometry args={[0.05, 8, 8]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={0.4} />
          </mesh>
        ))}
      </group>
      {/* frame */}
      {posts.map((p, i) => (
        <mesh key={i} position={p} castShadow>
          <boxGeometry args={[0.1, 2.6, 0.1]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
      ))}
      <mesh position={[0, 3.8, 0]}>
        <boxGeometry args={[8.1, 0.1, 0.1]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      {/* glass walls */}
      {(
        [
          [[0, 1.3, -2.5], [8, 2.6], 0],
          [[0, 1.3, 2.5], [8, 2.6], 0],
          [[-4, 1.3, 0], [5, 2.6], Math.PI / 2],
          [[4, 1.3, 0], [5, 2.6], Math.PI / 2],
        ] as [V3, [number, number], number][]
      ).map(([p, size, ry], i) => (
        <mesh key={i} position={p} rotation={[0, ry, 0]}>
          <planeGeometry args={size} />
          <meshStandardMaterial color={glass} transparent opacity={0.16} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}
      {/* gable ends */}
      {[-4, 4].map((x) => (
        <mesh key={x} position={[x, 2.6, 0]} rotation={[0, Math.PI / 2, 0]}>
          <shapeGeometry args={[new THREE.Shape([new THREE.Vector2(-2.5, 0), new THREE.Vector2(2.5, 0), new THREE.Vector2(0, 1.2)])]} />
          <meshStandardMaterial color={glass} transparent opacity={0.16} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}
      {/* roof: south slope whole, north slope with the vent */}
      <mesh position={[0, 3.2, 1.25]} rotation={[Math.PI / 2 - ROOF, 0, 0]}>
        <planeGeometry args={[8, 2.77]} />
        <meshStandardMaterial color={glass} transparent opacity={0.2} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {[-2.6, 2.6].map((x) => (
        <mesh key={x} position={[x, 3.2, -1.25]} rotation={[-(Math.PI / 2 - ROOF), 0, 0]}>
          <planeGeometry args={[2.8, 2.77]} />
          <meshStandardMaterial color={glass} transparent opacity={0.2} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}
      <group position={[0, 3.8, 0]} rotation={[0, 0, 0]}>
        <group ref={vent}>
          <mesh position={[0, -0.6 * Math.sin(ROOF), -0.6 * Math.cos(ROOF) - 0.1]} rotation={[-(Math.PI / 2 - ROOF), 0, 0]}>
            <boxGeometry args={[2.4, 1.3, 0.05]} />
            <meshStandardMaterial color={d.devices.includes('vent') ? '#93c5fd' : glass} transparent opacity={0.55} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Smart home

const ROOMS: Record<string, V3> = { hall: [-2.4, 0, 1.6], living: [1.3, 0, 0.6], bed: [-2.4, 0, -1.6], out: [-2.2, 0, 6.5], porch: [-2.2, 0, 4.2] };

function Person({ to, colour, visible = true, parcel = false, reduced }: { to: V3; colour: string; visible?: boolean; parcel?: boolean; reduced: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (!g.current) return;
    const p = g.current.position;
    const k = reduced ? 1 : Math.min(1, dt * 3);
    p.x = lerp(p.x, to[0], k);
    p.z = lerp(p.z, to[2], k);
  });
  return (
    <group ref={g} position={to} visible={visible}>
      <mesh position={[0, 0.55, 0]} castShadow>
        <capsuleGeometry args={[0.22, 0.6, 6, 12]} />
        <meshStandardMaterial color={colour} />
      </mesh>
      <mesh position={[0, 1.2, 0]} castShadow>
        <sphereGeometry args={[0.2, 16, 16]} />
        <meshStandardMaterial color="#f2c9a0" />
      </mesh>
      {parcel && (
        <mesh position={[0, 0.7, 0.3]}>
          <boxGeometry args={[0.4, 0.3, 0.3]} />
          <meshStandardMaterial color="#c08443" />
        </mesh>
      )}
    </group>
  );
}

function Wall({ from, to, h = 1.6, colour = '#f5efe3' }: { from: [number, number]; to: [number, number]; h?: number; colour?: string }) {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const len = Math.hypot(dx, dz);
  return (
    <mesh position={[(from[0] + to[0]) / 2, h / 2, (from[1] + to[1]) / 2]} rotation={[0, -Math.atan2(dz, dx), 0]} castShadow receiveShadow>
      <boxGeometry args={[len, h, 0.12]} />
      <meshStandardMaterial color={colour} />
    </mesh>
  );
}

function Home({ f, d, reduced }: { f: SceneFrame; d: IoTDesign; reduced: boolean }) {
  const s = f.state as { temp: number; room: string; courier: boolean; doorOpen: boolean };
  const door = useRef<THREE.Group>(null);
  const bulb = useRef<THREE.PointLight>(null);
  const lampOn = !!f.actuators.lamp;
  const heatOn = !!f.actuators.heater;
  useFrame((_, dt) => {
    if (door.current) {
      const target = s.doorOpen ? -1.3 : 0;
      door.current.rotation.y = reduced ? target : lerp(door.current.rotation.y, target, Math.min(1, dt * 5));
    }
  });
  const warm = Math.max(0, Math.min(1, (s.temp - 12) / 12));
  const living = new THREE.Color('#cbd5e1').lerp(new THREE.Color('#fcd9a8'), warm);
  return (
    <group>
      {/* floors */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-2.25, 0.02, 0]} receiveShadow>
        <planeGeometry args={[2.5, 6]} />
        <meshStandardMaterial color="#d9c4a1" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.25, 0.02, 0]} receiveShadow>
        <planeGeometry args={[4.5, 6]} />
        <meshStandardMaterial color={living} />
      </mesh>
      {/* outer walls (front wall low so you can see in) */}
      <Wall from={[-3.5, -3]} to={[3.5, -3]} />
      <Wall from={[-3.5, -3]} to={[-3.5, 3]} />
      <Wall from={[3.5, -3]} to={[3.5, 3]} />
      <Wall from={[-3.5, 3]} to={[-2.65, 3]} h={0.6} />
      <Wall from={[-1.75, 3]} to={[3.5, 3]} h={0.6} />
      {/* inside walls */}
      <Wall from={[-1, -3]} to={[-1, 1]} colour="#eadfca" />
      <Wall from={[-1, 2]} to={[-1, 3]} colour="#eadfca" />
      <Wall from={[-3.5, 0]} to={[-2.7, 0]} colour="#eadfca" />
      <Wall from={[-1.8, 0]} to={[-1, 0]} colour="#eadfca" />
      {/* front door */}
      <group position={[-2.65, 0, 3]}>
        <group ref={door}>
          <mesh position={[0.45, 0.75, 0]} castShadow>
            <boxGeometry args={[0.9, 1.5, 0.08]} />
            <meshStandardMaterial color="#7c3aed" />
          </mesh>
        </group>
      </group>
      {/* furniture */}
      <mesh position={[-2.3, 0.25, -1.9]} castShadow>
        <boxGeometry args={[1.4, 0.5, 1.8]} />
        <meshStandardMaterial color="#93c5fd" />
      </mesh>
      <mesh position={[-2.3, 0.55, -2.6]}>
        <boxGeometry args={[1.2, 0.2, 0.4]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <mesh position={[1.3, 0.3, 1.9]} castShadow>
        <boxGeometry args={[2.2, 0.6, 0.8]} />
        <meshStandardMaterial color="#0f766e" />
      </mesh>
      <mesh position={[1.3, 0.75, 2.25]} castShadow>
        <boxGeometry args={[2.2, 0.5, 0.2]} />
        <meshStandardMaterial color="#115e59" />
      </mesh>
      <mesh position={[1.3, 0.9, -2.85]}>
        <boxGeometry args={[1.6, 0.9, 0.08]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
      {/* radiator */}
      <mesh position={[3.35, 0.5, -1.8]} castShadow>
        <boxGeometry args={[0.15, 0.7, 1.3]} />
        <meshStandardMaterial color={heatOn ? '#fb923c' : '#e2e8f0'} emissive={heatOn ? '#f97316' : '#000000'} emissiveIntensity={heatOn ? 0.7 : 0} />
      </mesh>
      {heatOn && <pointLight position={[3, 0.8, -1.8]} color="#fb923c" intensity={1.2} distance={3} />}
      {/* hall lamp */}
      <mesh position={[-2.2, 2.35, 1.3]}>
        <cylinderGeometry args={[0.01, 0.01, 0.6]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh position={[-2.2, 2.0, 1.3]}>
        <sphereGeometry args={[0.16, 16, 16]} />
        <meshStandardMaterial color={lampOn ? '#fff7cc' : '#cbd5e1'} emissive={lampOn ? '#fde047' : '#000000'} emissiveIntensity={lampOn ? 1.4 : 0} />
      </mesh>
      <pointLight ref={bulb} position={[-2.2, 1.9, 1.3]} color="#ffe08a" intensity={lampOn ? 6 : 0} distance={5} castShadow={false} />
      {/* motion beam */}
      {d.devices.includes('motion') && d.connected.motion && (
        <mesh position={[-2.45, 1.2, 1.4]} rotation={[0.5, 0, 0]}>
          <coneGeometry args={[0.9, 1.8, 20, 1, true]} />
          <meshBasicMaterial color={f.sensors.motion ? '#f43f5e' : '#38bdf8'} transparent opacity={0.12} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
      {/* path */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-2.2, 0.015, 5]}>
        <planeGeometry args={[1, 4]} />
        <meshStandardMaterial color="#cbd5e1" />
      </mesh>
      <Person to={ROOMS[s.room] ?? ROOMS.out} colour="#0d9488" visible={s.room !== 'out'} reduced={reduced} />
      <Person to={ROOMS.porch} colour="#ea580c" visible={s.courier} parcel reduced={reduced} />
      {f.actuators.phone && <Label text="Front door opened" position={[6.4, 4.4, 1]} bg="#dc2626" />}
    </group>
  );
}

// ---------------------------------------------------------------------------

export function IoTScene3D({
  scenario,
  design,
  frame,
  reduced,
  playing,
  selected,
  onSelect,
  cmd,
  label,
}: {
  scenario: IoTScenario;
  design: IoTDesign;
  frame: SceneFrame;
  reduced: boolean;
  playing: boolean;
  selected: string | null;
  onSelect: (id: string | null) => void;
  cmd: CameraCommand | null;
  label: string;
}) {
  const usable = (id: string) => usableIn(design, scenario.assets, id);
  const gateway = scenario.assets.find((a) => a.kind === 'network');
  const cloud = scenario.assets.find((a) => a.kind === 'cloud');
  const app = scenario.assets.find((a) => a.kind === 'app');
  const online = !!gateway && usable(gateway.id);
  const cloudOn = online && !!cloud && design.devices.includes(cloud.id);
  return (
    <div className="iotc-canvas" role="img" aria-label={label}>
      <Canvas shadows="percentage" resize={{ scroll: false, debounce: 0 }} dpr={[1, 1.75]} camera={{ position: [9, 7, 11], fov: 42 }} onPointerMissed={() => onSelect(null)} gl={{ preserveDrawingBuffer: true }}>
        <Controls cmd={cmd} reduced={reduced} />
        <Sky t={frame.t} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[30, 48]} />
          <meshStandardMaterial color={scenario.scene === 'home' ? '#7fa86a' : '#86b866'} />
        </mesh>
        {scenario.scene === 'greenhouse' ? <Greenhouse f={frame} d={design} reduced={reduced} /> : <Home f={frame} d={design} reduced={reduced} />}
        <Hub at={scenario.hub as V3} active={playing} />
        {scenario.assets.map((a, i) => {
          const added = design.devices.includes(a.id);
          const on = usable(a.id);
          const reading = added && on && a.kind === 'sensor' ? scenario.label(a.id, frame.sensors) : undefined;
          return (
            <group key={a.id}>
              <DeviceModel asset={a} added={added} online={on} selected={selected === a.id} reading={reading} onSelect={onSelect} reduced={reduced} />
              {added && on && a.connects && a.kind !== 'network' && (
                <Link from={a.at} to={scenario.hub as V3} colour={a.kind === 'sensor' ? '#0ea5e9' : '#f97316'} packets={playing && (a.kind === 'sensor' || !!frame.actuators[a.id])} reduced={reduced} offset={i * 0.17} />
              )}
            </group>
          );
        })}
        {online && gateway && <Link from={scenario.hub as V3} to={gateway.at} colour="#8b5cf6" packets={playing} reduced={reduced} speed={0.6} />}
        {cloudOn && cloud && <Link from={gateway!.at} to={cloud.at} colour="#8b5cf6" packets={playing} reduced={reduced} speed={0.5} offset={0.4} />}
        {cloudOn && cloud && app && design.devices.includes(app.id) && <Link from={cloud.at} to={app.at} colour="#14b8a6" packets={playing} reduced={reduced} speed={0.5} offset={0.7} />}
      </Canvas>
    </div>
  );
}
