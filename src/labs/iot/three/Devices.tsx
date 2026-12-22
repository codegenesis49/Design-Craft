// The devices pupils place: a model for each kind of smart device, the places
// they can go while a device is being placed, the hub, and the links and data
// packets between them.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { DeviceType, Placed, Spot } from '../engine';
import { Box, Cyl, RBox, useMats, type Mats, type V3 } from './kit';
import { Fridge } from './House';
import { phoneScreen } from './textures';

// ---------------------------------------------------------------------------
// Sprites: labels, selection rings and spot markers

function canvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeLabel(text: string, bg: string, fg: string) {
  const scale = 2;
  const font = `600 ${28 * scale}px Lexend, "Segoe UI", sans-serif`;
  const probe = document.createElement('canvas').getContext('2d')!;
  probe.font = font;
  const w = Math.ceil(probe.measureText(text).width) + 36 * scale;
  const h = 52 * scale;
  const tex = canvasTex(w, h, (ctx) => {
    ctx.font = font;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 18 * scale);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(text, w / 2, h / 2 + 2);
  });
  return { tex, aspect: w / h };
}

export function Label({ text, position, bg = '#1f2937', fg = '#ffffff', size = 0.34 }: { text: string; position: V3; bg?: string; fg?: string; size?: number }) {
  const { tex, aspect } = useMemo(() => makeLabel(text, bg, fg), [text, bg, fg]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <sprite position={position} scale={[size * aspect, size, 1]} renderOrder={20}>
      <spriteMaterial map={tex} depthTest={false} transparent />
    </sprite>
  );
}

let ringTex: THREE.Texture | null = null;
let plusTex: THREE.Texture | null = null;
const ring = () =>
  (ringTex ??= canvasTex(128, 128, (ctx) => {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(64, 64, 52, 0, Math.PI * 2);
    ctx.stroke();
  }));
const plus = () =>
  (plusTex ??= canvasTex(128, 128, (ctx) => {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(64, 64, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(58, 30, 12, 68);
    ctx.fillRect(30, 58, 68, 12);
  }));

/** A place where the device being placed can go. */
export function SpotMarker({ spot, hover, onPick, reduced }: { spot: Spot; hover: boolean; onPick: (id: string) => void; reduced: boolean }) {
  const s = useRef<THREE.Sprite>(null);
  useFrame(({ clock }) => {
    if (!s.current) return;
    const k = hover ? 0.55 : 0.36 + (reduced ? 0 : 0.05 * Math.sin(clock.elapsedTime * 4));
    s.current.scale.set(k, k, 1);
  });
  return (
    <sprite
      ref={s}
      position={spot.at}
      renderOrder={30}
      onClick={(e) => {
        e.stopPropagation();
        onPick(spot.id);
      }}
      onPointerOver={() => (document.body.style.cursor = 'copy')}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <spriteMaterial map={plus()} color={hover ? '#facc15' : '#38bdf8'} depthTest={false} transparent />
    </sprite>
  );
}

// ---------------------------------------------------------------------------
// Device models. Each faces +z, away from the wall or surface it sits on.

function Led({ p, online, connects, r = 0.008 }: { p: V3; online: boolean; connects: boolean; r?: number }) {
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (mat.current) mat.current.emissiveIntensity = online ? 1.2 + 0.8 * Math.abs(Math.sin(clock.elapsedTime * 2.5)) : 0.6;
  });
  const c = !connects ? '#94a3b8' : online ? '#22c55e' : '#ef4444';
  return (
    <mesh position={p}>
      <sphereGeometry args={[r, 8, 8]} />
      <meshStandardMaterial ref={mat} color={c} emissive={c} />
    </mesh>
  );
}

function Spinner({ on, reduced, m }: { on: boolean; reduced: boolean; m: Mats }) {
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (g.current && on && !reduced) g.current.rotation.z += dt * 18;
  });
  return (
    <group ref={g} position={[0, 0, 0.04]}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Box key={i} s={[0.05, 0.16, 0.01]} p={[Math.sin((i * 2 * Math.PI) / 5) * 0.09, Math.cos((i * 2 * Math.PI) / 5) * 0.09, 0]} r={[0.3, 0, (-i * 2 * Math.PI) / 5]} m={m.white} cast={false} />
      ))}
    </group>
  );
}

function Cloud({ m, dim }: { m: Mats; dim: boolean }) {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), []);
  mat.color.set(dim ? '#cbd5e1' : '#ffffff');
  return (
    <group>
      {[[-0.6, 0, 0, 0.55], [0, 0.22, 0, 0.72], [0.62, 0, 0.05, 0.52], [0.25, -0.12, 0.35, 0.45], [-0.25, -0.1, -0.3, 0.5]].map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]} material={mat}>
          <icosahedronGeometry args={[r, 3]} />
        </mesh>
      ))}
      <Box s={[0.5, 0.1, 0.3]} p={[0, -0.25, 0.3]} m={m.blackGloss} cast={false} />
    </group>
  );
}

function Phone({ alert, time, m }: { alert: boolean; time: string; m: Mats }) {
  const tex = useMemo(() => phoneScreen(alert, time), [alert, time]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <group scale={2.2}>
      <RBox s={[0.36, 0.72, 0.035]} m={m.blackGloss} rad={0.04} />
      <mesh position={[0, 0, 0.019]}>
        <planeGeometry args={[0.32, 0.64]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Model({ t, spot, on, online, reduced, m }: { t: DeviceType; spot?: Spot; on: boolean; online: boolean; reduced: boolean; m: Mats }) {
  const led = (p: V3, r?: number) => <Led p={p} online={online} connects={t.connects} r={r} />;
  const ceiling = spot?.mount === 'ceiling' || spot?.mount === 'light';
  switch (t.type) {
    case 'motion-sensor':
      return ceiling ? (
        <group>
          <Cyl rt={0.06} h={0.03} p={[0, -0.02, 0]} m={m.plastic} />
          <mesh position={[0, -0.04, 0]} material={m.frosted}>
            <sphereGeometry args={[0.035, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
          </mesh>
          {led([0.045, -0.036, 0])}
        </group>
      ) : (
        <group>
          <RBox s={[0.08, 0.1, 0.05]} p={[0, 0, 0.025]} m={m.plastic} rad={0.015} />
          <mesh position={[0, 0.005, 0.05]} material={m.frosted} scale={[1, 1, 0.8]}>
            <sphereGeometry args={[0.03, 16, 10]} />
          </mesh>
          {led([0.025, -0.035, 0.052])}
        </group>
      );
    case 'door-sensor':
      return (
        <group>
          <RBox s={[0.035, 0.09, 0.022]} p={[-0.03, 0, 0.012]} m={m.plastic} rad={0.008} />
          <RBox s={[0.022, 0.05, 0.022]} p={[0.025, 0, 0.012]} m={m.plastic} rad={0.008} />
          {led([-0.03, 0.03, 0.025], 0.005)}
        </group>
      );
    case 'temp-sensor':
      if (spot?.mount === 'outside' || spot?.mount === 'hang') {
        // a louvred screen, like a weather station
        return (
          <group>
            {spot.mount === 'outside' && <Box s={[0.08, spot.at[1], 0.08]} p={[0, -spot.at[1] / 2, 0]} m={m.woodMid} />}
            {spot.mount === 'hang' && <Cyl rt={0.004} h={1.6} p={[0, 0.88, 0]} m={m.steel} cast={false} />}
            <RBox s={[0.16, 0.18, 0.16]} m={m.white} rad={0.01} />
            {[-0.05, 0, 0.05].map((y) => (
              <Box key={y} s={[0.17, 0.012, 0.17]} p={[0, y, 0]} m={m.plastic} cast={false} />
            ))}
            {led([0.06, -0.07, 0.082])}
          </group>
        );
      }
      return (
        <group>
          <RBox s={[0.09, 0.09, 0.022]} p={[0, 0, 0.011]} m={m.plastic} rad={0.012} />
          <Box s={[0.055, 0.035, 0.004]} p={[0, 0.012, 0.023]} m={m.blackGloss} cast={false} />
          {led([0.03, -0.03, 0.023], 0.005)}
        </group>
      );
    case 'humidity-sensor':
      return (
        <group>
          <Cyl rt={0.004} h={1.6} p={[0, 0.88, 0]} m={m.steel} cast={false} />
          <RBox s={[0.1, 0.14, 0.06]} m={m.plastic} rad={0.015} />
          <Cyl rt={0.02} h={0.02} p={[0, 0.02, 0.035]} r={[Math.PI / 2, 0, 0]} m={m.blackGloss} />
          {led([0.035, -0.05, 0.032])}
        </group>
      );
    case 'doorbell':
      return (
        <group>
          <RBox s={[0.06, 0.16, 0.03]} p={[0, 0, 0.015]} m={m.blackGloss} rad={0.012} />
          <Cyl rt={0.016} h={0.01} p={[0, 0.045, 0.031]} r={[Math.PI / 2, 0, 0]} m={m.blackMatte} />
          <mesh position={[0, -0.035, 0.031]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.016, 0.004, 8, 20]} />
            <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={online ? 1.5 : 0.2} />
          </mesh>
        </group>
      );
    case 'camera':
      return (
        <group>
          <Box s={[0.05, 0.05, 0.08]} p={[0, 0, 0.04]} m={m.plastic} />
          <group position={[0, -0.02, 0.1]} rotation={[0.35, 0, 0]}>
            <RBox s={[0.08, 0.08, 0.14]} m={m.plastic} rad={0.03} />
            <Cyl rt={0.025} h={0.02} p={[0, 0, 0.07]} r={[Math.PI / 2, 0, 0]} m={m.blackGloss} />
          </group>
          {led([0.03, 0.02, 0.14], 0.006)}
        </group>
      );
    case 'smoke-alarm':
      return (
        <group>
          <Cyl rt={0.075} h={0.04} p={[0, -0.02, 0]} m={m.plastic} />
          <Cyl rt={0.04} h={0.01} p={[0, -0.045, 0]} m={m.white} />
          {led([0.05, -0.042, 0], 0.006)}
        </group>
      );
    case 'smart-bulb':
      return (
        <group>
          <Cyl rt={0.004} h={0.45} p={[0, -0.225, 0]} m={m.blackMatte} cast={false} />
          <Cyl rt={0.025} h={0.06} p={[0, -0.47, 0]} m={m.brass} />
          <mesh position={[0, -0.56, 0]} material={on ? m.bulbOn : m.bulbOff} scale={[1, 1.2, 1]}>
            <sphereGeometry args={[0.065, 20, 16]} />
          </mesh>
          <pointLight position={[0, -0.62, 0]} color="#ffd9a0" intensity={on ? 28 : 0} distance={10} decay={1.3} castShadow shadow-mapSize={[256, 256]} shadow-bias={-0.002} shadow-camera-near={0.1} shadow-camera-far={10} />
          {led([0.03, -0.45, 0.02], 0.006)}
        </group>
      );
    case 'radiator-valve':
      return (
        <group>
          <Cyl rt={0.032} h={0.11} p={[0, 0.02, 0.05]} m={m.plastic} />
          <mesh position={[0, 0.08, 0.05]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.03, 0.005, 8, 20]} />
            <meshStandardMaterial color={on ? '#fb923c' : '#94a3b8'} emissive={on ? '#f97316' : '#000000'} emissiveIntensity={on ? 1.5 : 0} />
          </mesh>
          {led([0.02, 0.0, 0.085], 0.006)}
        </group>
      );
    case 'smart-plug':
      return (
        <group>
          <Box s={[0.14, 0.09, 0.01]} p={[0, 0, 0.005]} m={m.white} cast={false} />
          <RBox s={[0.07, 0.085, 0.05]} p={[0, 0, 0.035]} m={m.plastic} rad={0.015} />
          <mesh position={[0, 0, 0.061]}>
            <ringGeometry args={[0.012, 0.018, 20]} />
            <meshStandardMaterial color={on ? '#22c55e' : '#cbd5e1'} emissive={on ? '#22c55e' : '#000000'} emissiveIntensity={on ? 1.6 : 0} />
          </mesh>
          {led([0.025, 0.03, 0.061], 0.005)}
        </group>
      );
    case 'smart-speaker':
      return (
        <group position={[0, 0.09, 0]}>
          <Cyl rt={0.065} h={0.18} m={m.potGrey} />
          <mesh position={[0, 0.091, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.035, 0.05, 24]} />
            <meshStandardMaterial color={on ? '#38bdf8' : '#475569'} emissive={on ? '#38bdf8' : '#000000'} emissiveIntensity={on ? 2 : 0} />
          </mesh>
          {led([0.05, 0.05, 0.035], 0.006)}
        </group>
      );
    case 'smart-fridge':
      return null;
    case 'router':
    case 'gateway': {
      const post = spot?.mount === 'outside';
      const wall = spot?.mount === 'post';
      return (
        <group>
          {post && <Box s={[0.08, spot!.at[1], 0.08]} p={[0, -spot!.at[1] / 2, 0]} m={m.woodMid} />}
          <group position={wall ? [0, 0, 0.06] : post ? [0, 0.08, 0] : [0, 0.02, 0]} rotation={wall ? [Math.PI / 2, 0, 0] : [0, 0, 0]}>
            <RBox s={[0.26, 0.045, 0.17]} m={t.type === 'router' ? m.blackMatte : m.plastic} rad={0.015} />
            {[-0.09, 0, 0.09].map((x, i) => (
              <Cyl key={x} rt={0.006} h={0.18} p={[x, 0.1, -0.07]} r={[(i - 1) * 0.15, 0, (i - 1) * -0.2]} m={m.blackMatte} />
            ))}
            {[-0.06, -0.03, 0, 0.03].map((x) => (
              <Led key={x} p={[x, 0.01, 0.086]} online={online} connects r={0.005} />
            ))}
          </group>
        </group>
      );
    }
    case 'soil-sensor':
      return (
        <group>
          <Box s={[0.01, 0.16, 0.01]} p={[-0.015, -0.06, 0]} m={m.steel} />
          <Box s={[0.01, 0.16, 0.01]} p={[0.015, -0.06, 0]} m={m.steel} />
          <RBox s={[0.07, 0.1, 0.03]} p={[0, 0.07, 0]} m={m.leaf2} rad={0.01} />
          {led([0.02, 0.1, 0.017], 0.006)}
        </group>
      );
    case 'light-sensor':
      return (
        <group>
          {spot?.mount === 'outside' && <Box s={[0.08, spot.at[1], 0.08]} p={[0, -spot.at[1] / 2, 0]} m={m.woodMid} />}
          {spot?.mount === 'hang' && <Cyl rt={0.004} h={1.6} p={[0, 0.88, 0]} m={m.steel} cast={false} />}
          <RBox s={[0.1, 0.05, 0.1]} m={m.plastic} rad={0.012} />
          <mesh position={[0, 0.03, 0]}>
            <sphereGeometry args={[0.03, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#fde68a" roughness={0.1} transparent opacity={0.8} />
          </mesh>
          {led([0.035, 0.0, 0.052], 0.006)}
        </group>
      );
    case 'vent-motor':
      return (
        <group>
          <RBox s={[0.22, 0.1, 0.12]} m={m.blackMatte} rad={0.015} />
          <Cyl rt={0.012} h={on ? 0.42 : 0.22} p={[0, -0.05 - (on ? 0.21 : 0.11), 0.02]} m={m.chrome} />
          {led([0.08, 0.0, 0.062])}
        </group>
      );
    case 'water-pump':
      return (
        <group>
          <RBox s={[0.26, 0.16, 0.2]} p={[0, 0.08, 0]} m={m.door} rad={0.02} />
          <Cyl rt={0.06} h={0.18} p={[0.16, 0.08, 0]} r={[0, 0, Math.PI / 2]} m={m.steel} />
          {led([-0.08, 0.14, 0.1])}
        </group>
      );
    case 'fan':
      return (
        <group>
          <mesh position={[0, 0, 0.05]}>
            <torusGeometry args={[0.15, 0.015, 8, 28]} />
            <meshStandardMaterial color="#e5e7eb" roughness={0.4} />
          </mesh>
          <Cyl rt={0.035} h={0.06} p={[0, 0, 0.03]} r={[Math.PI / 2, 0, 0]} m={m.plastic} />
          <Spinner on={on} reduced={reduced} m={m} />
          {led([0.12, -0.12, 0.05])}
        </group>
      );
    case 'grow-light':
      return (
        <group>
          <Cyl rt={0.003} h={0.4} p={[-0.35, 0.2, 0]} m={m.steel} cast={false} />
          <Cyl rt={0.003} h={0.4} p={[0.35, 0.2, 0]} m={m.steel} cast={false} />
          <RBox s={[0.9, 0.05, 0.12]} m={m.blackMatte} rad={0.015} />
          <mesh position={[0, -0.027, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.84, 0.09]} />
            <meshStandardMaterial color={on ? '#f0abfc' : '#334155'} emissive={on ? '#e879f9' : '#000000'} emissiveIntensity={on ? 2.5 : 0} />
          </mesh>
          <pointLight position={[0, -0.2, 0]} color="#f0abfc" intensity={on ? 5 : 0} distance={4} />
        </group>
      );
  }
  return <RBox s={[0.12, 0.12, 0.12]} m={m.plastic} />;
}

export function DeviceModel({
  p,
  t,
  spot,
  at,
  on,
  online,
  selected,
  reading,
  onSelect,
  reduced,
  time,
}: {
  p: Placed;
  t: DeviceType;
  spot?: Spot;
  at: V3;
  on: boolean;
  online: boolean;
  selected: boolean;
  reading?: string;
  onSelect: (id: string) => void;
  reduced: boolean;
  time: string;
}) {
  const m = useMats();
  const [hover, setHover] = useState(false);
  const events = {
    onClick: (e: any) => {
      e.stopPropagation();
      onSelect(p.id);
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
  const big = t.kind === 'cloud' || t.kind === 'app';
  const labelY = big ? 1.2 : t.type === 'smart-bulb' ? -0.15 : t.type === 'smart-fridge' ? 2.15 : 0.3;
  return (
    <group>
      {t.type === 'smart-fridge' ? (
        <group {...events}>
          <Fridge smart open={false} m={m} />
          <Led p={[0.18, 1.73, -4.15]} online={online} connects />
        </group>
      ) : (
        <group position={at} rotation={[0, spot?.rotY ?? 0, 0]} {...events}>
          {t.kind === 'cloud' ? <Cloud m={m} dim={!online} /> : t.kind === 'app' ? <Phone alert={on} time={time} m={m} /> : <Model t={t} spot={spot} on={on} online={online} reduced={reduced} m={m} />}
          {/* an invisible, larger target so small devices are easy to click */}
          <mesh visible={false}>
            <sphereGeometry args={[big ? 0.9 : 0.16, 8, 8]} />
          </mesh>
        </group>
      )}
      {(selected || hover) && (
        <sprite position={t.type === 'smart-fridge' ? [-0.52, 1.0, -4.1] : at} scale={big || t.type === 'smart-fridge' ? [2, 2, 1] : [0.5, 0.5, 1]} renderOrder={25}>
          <spriteMaterial map={ring()} depthTest={false} transparent />
        </sprite>
      )}
      {reading ? (
        <Label text={reading} position={[(t.type === 'smart-fridge' ? -0.52 : at[0]), (t.type === 'smart-fridge' ? 0 : at[1]) + labelY, t.type === 'smart-fridge' ? -4.2 : at[2]]} bg="#0f172a" />
      ) : (
        (hover || selected) && <Label text={online ? t.label : `${t.label}: not connected`} position={[at[0], at[1] + labelY + (t.type === 'smart-fridge' ? 0 : 0.05), at[2]]} bg={online ? '#0f172a' : '#b91c1c'} size={0.3} />
      )}
    </group>
  );
}

export function Hub({ at, active, stand }: { at: V3; active: boolean; stand?: boolean }) {
  const m = useMats();
  const ringMat = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (ringMat.current) ringMat.current.emissiveIntensity = active ? 1.2 + 0.8 * Math.sin(clock.elapsedTime * 2.5) : 0.8;
  });
  return (
    <group position={at}>
      {stand && <Box s={[0.5, at[1] - 0.02, 0.4]} p={[0, -(at[1] - 0.02) / 2 - 0.03, 0]} m={m.woodMid} />}
      <RBox s={[0.24, 0.07, 0.24]} p={[0, 0.035, 0]} m={m.plastic} rad={0.04} />
      <mesh position={[0, 0.072, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.06, 0.08, 32]} />
        <meshStandardMaterial ref={ringMat} color="#22d3ee" emissive="#22d3ee" />
      </mesh>
      <Label text="Hub" position={[0, 0.38, 0]} bg="#0e7490" size={0.28} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Links and data packets

function curveBetween(a: V3, b: V3) {
  const lift = Math.min(1.6, 0.5 + new THREE.Vector3(...a).distanceTo(new THREE.Vector3(...b)) * 0.15);
  const mid = new THREE.Vector3((a[0] + b[0]) / 2, Math.max(a[1], b[1]) + lift, (a[2] + b[2]) / 2);
  return new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a), mid, new THREE.Vector3(...b));
}

export function Link({ from, to, colour, packets, reduced, offset = 0, speed = 0.45 }: { from: V3; to: V3; colour: string; packets: boolean; reduced: boolean; offset?: number; speed?: number }) {
  const curve = useMemo(() => curveBetween(from, to), [from, to]);
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry().setFromPoints(curve.getPoints(40));
    const mat = new THREE.LineDashedMaterial({ color: colour, dashSize: 0.16, gapSize: 0.1, transparent: true, opacity: 0.95, depthTest: false });
    const l = new THREE.Line(g, mat);
    l.computeLineDistances();
    l.renderOrder = 15;
    return l;
  }, [curve, colour]);
  useEffect(
    () => () => {
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    },
    [line],
  );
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
        <mesh ref={dot} renderOrder={16}>
          <sphereGeometry args={[0.07, 12, 12]} />
          <meshBasicMaterial color={colour} depthTest={false} />
        </mesh>
      )}
    </group>
  );
}
