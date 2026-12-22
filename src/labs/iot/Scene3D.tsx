// IoTCraft 3D scene: the greenhouse or the house, the devices pupils place,
// the links to the hub and the data packets travelling to the cloud. It only
// replays what the simulation recorded; nothing is decided here.
import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { clock } from '../core/sim';
import { shortReading, spotOf, typeOf, usableIn, type IoTDesign, type IoTScenario, type Spot } from './engine';
import { running } from './greenhouse';
import { effects } from './smarthome';
import { DeviceModel, Hub, Link, SpotMarker } from './three/Devices';
import { House, Tree } from './three/House';
import { Box, Cyl, RBox, planeGeo, useMats, type V3 } from './three/kit';

export type SceneFrame = {
  t: number;
  state: any;
  sensors: Record<string, number | boolean>;
  actuators: Record<string, boolean>;
};
export type CameraCommand = { n: number; kind: 'left' | 'right' | 'in' | 'out' | 'reset' | 'top' };
export type Projector = (p: V3) => { x: number; y: number; behind: boolean };

const KIND_LINK = { sensor: '#0ea5e9', actuator: '#f97316', network: '#8b5cf6', cloud: '#64748b', app: '#14b8a6' } as const;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const hourOf = (t: number) => (t / 3600) % 24;

// ---------------------------------------------------------------------------
// Camera

function Controls({ cmd, reduced, cam }: { cmd: CameraCommand | null; reduced: boolean; cam: IoTScenario['camera'] }) {
  const { camera, gl } = useThree();
  const ctl = useRef<OrbitControls | null>(null);
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement);
    c.target.set(...cam.target);
    c.enableDamping = !reduced;
    c.minDistance = cam.min;
    c.maxDistance = cam.max;
    c.maxPolarAngle = Math.PI / 2.1;
    c.update();
    ctl.current = c;
    return () => c.dispose();
  }, [camera, gl, reduced, cam]);
  useEffect(() => {
    const c = ctl.current;
    if (!c || !cmd) return;
    const off = camera.position.clone().sub(c.target);
    if (cmd.kind === 'left' || cmd.kind === 'right') off.applyAxisAngle(new THREE.Vector3(0, 1, 0), (cmd.kind === 'left' ? -1 : 1) * (Math.PI / 6));
    if (cmd.kind === 'in') off.multiplyScalar(0.78);
    if (cmd.kind === 'out') off.multiplyScalar(1.28);
    if (cmd.kind === 'reset') {
      c.target.set(...cam.target);
      off.set(cam.position[0] - cam.target[0], cam.position[1] - cam.target[1], cam.position[2] - cam.target[2]);
    }
    if (cmd.kind === 'top') {
      c.target.set(...cam.target);
      off.set(0.01, cam.max * 0.62, 2.5);
    }
    off.setLength(Math.min(cam.max, Math.max(cam.min, off.length())));
    camera.position.copy(c.target).add(off);
    c.update();
  }, [cmd, camera, cam]);
  useFrame(() => ctl.current?.update());
  return null;
}

function ProjectorHook({ into }: { into: React.MutableRefObject<Projector | null> }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const v = new THREE.Vector3();
    into.current = (p) => {
      v.set(...p).project(camera);
      return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height, behind: v.z > 1 };
    };
    return () => {
      into.current = null;
    };
  }, [camera, size, into]);
  return null;
}

// ---------------------------------------------------------------------------
// Sky, sun and reflections follow the clock

const skyVert = `varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.0); }`;
const skyFrag = `uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = normalize(vP).y; gl_FragColor = vec4(mix(bottom, top, pow(max(h,0.0), 0.6)), 1.0); }`;

function Sky({ t, daylight: [rise, set] }: { t: number; daylight: [number, number] }) {
  const { scene, gl } = useThree();
  const h = hourOf(t);
  const elev = h < rise || h > set ? 0 : Math.sin((Math.PI * (h - rise)) / (set - rise));
  const sky = useMemo(() => new THREE.ShaderMaterial({ uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } }, vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false, fog: false }), []);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    return () => {
      env.dispose();
      pmrem.dispose();
      scene.environment = null;
    };
  }, [gl, scene]);
  useEffect(() => {
    const k = Math.min(1, elev * 2.2);
    const top = new THREE.Color('#0b1430').lerp(new THREE.Color('#4f8fd6'), k);
    const bottom = new THREE.Color('#1c2846').lerp(new THREE.Color('#cfe5f5'), k);
    if (elev > 0 && elev < 0.3) bottom.lerp(new THREE.Color('#f3b386'), 0.5 * (1 - elev / 0.3));
    sky.uniforms.top.value.copy(top);
    sky.uniforms.bottom.value.copy(bottom);
    scene.fog = new THREE.Fog(bottom, 45, 120);
    (scene as any).environmentIntensity = 0.08 + 0.32 * k;
  }, [scene, sky, elev]);
  const angle = (Math.PI * (h - rise)) / (set - rise);
  const day = elev > 0.02;
  return (
    <>
      <mesh material={sky} renderOrder={-1}>
        <sphereGeometry args={[150, 32, 16]} />
      </mesh>
      <hemisphereLight args={[day ? '#dfefff' : '#6f84b8', day ? '#6a7a4a' : '#1a2233', day ? 0.12 + elev * 0.22 : 0.2]} />
      <directionalLight
        position={day ? [Math.cos(angle) * -22, 5 + elev * 24, 10] : [12, 20, -8]}
        intensity={day ? 0.35 + elev * 2.1 : 0.32}
        color={!day ? '#9fb4e6' : elev < 0.2 ? '#ffc890' : '#fff6e5'}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-17}
        shadow-camera-right={17}
        shadow-camera-top={17}
        shadow-camera-bottom={-17}
        shadow-camera-far={80}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      {day ? (
        <mesh position={[Math.cos(angle) * -70, 8 + elev * 60, 40]}>
          <sphereGeometry args={[3, 24, 24]} />
          <meshBasicMaterial color="#fff2b3" fog={false} />
        </mesh>
      ) : (
        <mesh position={[40, 45, -60]}>
          <sphereGeometry args={[2, 24, 24]} />
          <meshBasicMaterial color="#e8edf5" fog={false} />
        </mesh>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Greenhouse

const ROOF = Math.atan(1.2 / 2.5);

function Greenhouse({ f, d, reduced }: { f: SceneFrame; d: IoTDesign; reduced: boolean }) {
  const m = useMats();
  const s = f.state as { temp: number; soil: number };
  const r = running(d, f.actuators);
  const vent = useRef<THREE.Group>(null);
  const drops = useRef<THREE.Group>(null);
  const heat = Math.max(0, Math.min(1, (s.temp - 18) / 18));
  const glassMat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#d4ecf7', transparent: true, opacity: 0.18, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }), []);
  glassMat.color.set(new THREE.Color('#d4ecf7').lerp(new THREE.Color('#ff9a7a'), heat * 0.7));
  const wilt = s.soil < 30;
  const scorch = s.temp > 34;
  const leafMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.7 }), []);
  leafMat.color.set(scorch ? '#c27c1a' : wilt ? '#9a9a3a' : '#2f8a3e');
  const soilMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 1 }), []);
  soilMat.map = m.soilBed.map;
  soilMat.color.set(new THREE.Color('#b39066').lerp(new THREE.Color('#4a3020'), Math.min(1, s.soil / 80)));
  useFrame(({ clock: c }, dt) => {
    if (vent.current) {
      const target = r.vent ? -0.9 : 0;
      vent.current.rotation.x = reduced ? target : lerp(vent.current.rotation.x, target, Math.min(1, dt * 4));
    }
    if (drops.current)
      drops.current.children.forEach((ch, i) => {
        ch.visible = r.pump;
        ch.position.y = 0.42 - ((c.elapsedTime * 1.4 + i * 0.37) % 1) * 0.3;
      });
  });
  const posts: V3[] = [[-4, 1.3, -2.5], [4, 1.3, -2.5], [-4, 1.3, 2.5], [4, 1.3, 2.5], [0, 1.3, -2.5], [0, 1.3, 2.5]];
  const plants = useMemo(() => {
    const out: V3[] = [];
    for (const z of [-1.25, 1.25]) for (const x of [-2.2, -1.1, 0, 1.1, 2.2]) out.push([x, 0.4, z]);
    return out;
  }, []);
  const pipes = d.devices.some((p) => p.type === 'water-pump' && p.spot);
  return (
    <group>
      <mesh geometry={planeGeo(120, 120, 2)} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} material={m.grass} receiveShadow />
      <mesh geometry={planeGeo(8, 5, 1)} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} material={m.gravel} receiveShadow />
      <mesh geometry={planeGeo(1.2, 8, 1.2)} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 6.5]} material={m.paving} receiveShadow />
      <Tree at={[-9, 0, -6]} s={1.2} m={m} />
      <Tree at={[10, 0, -5]} s={1} m={m} />
      <Tree at={[-10, 0, 6]} s={0.9} m={m} />
      {[-1.25, 1.25].map((z) => (
        <group key={z}>
          <Box s={[5.8, 0.4, 1.2]} p={[0, 0.2, z]} m={m.woodMid} />
          <mesh position={[0, 0.405, z]} rotation={[-Math.PI / 2, 0, 0]} material={soilMat} receiveShadow>
            <planeGeometry args={[5.6, 1.0]} />
          </mesh>
        </group>
      ))}
      {plants.map((p, i) => (
        <group key={i} position={p} scale={[1, wilt ? 0.75 : 1, 1]}>
          <Cyl rt={0.02} rb={0.03} h={0.6} p={[0, 0.3, 0]} m={m.leaf2} seg={6} />
          {[0, 1, 2, 3, 4].map((k) => (
            <mesh key={k} position={[Math.cos(k * 1.3) * 0.16, 0.35 + k * 0.1, Math.sin(k * 1.3) * 0.16]} rotation={[wilt ? 0.6 : 0.2, k * 1.3, 0.5]} material={leafMat} castShadow>
              <sphereGeometry args={[0.13, 10, 6]} />
            </mesh>
          ))}
          {!wilt && !scorch && [0, 1, 2].map((k) => (
            <mesh key={k} position={[Math.cos(k * 2.1) * 0.13, 0.55 + k * 0.08, Math.sin(k * 2.1) * 0.13]}>
              <sphereGeometry args={[0.05, 12, 10]} />
              <meshStandardMaterial color="#d7261e" roughness={0.3} />
            </mesh>
          ))}
        </group>
      ))}
      {/* water tank, pipes and drips */}
      <Cyl rt={0.32} rb={0.3} h={0.62} p={[-3.3, 0.31, -1.6]} m={m.tank} />
      {pipes &&
        [-1.25, 1.25].map((z) => (
          <Cyl key={z} rt={0.02} h={5.8} p={[-0.2, 0.44, z]} r={[0, 0, Math.PI / 2]} m={m.pipe} />
        ))}
      {pipes && <Cyl rt={0.02} h={1.4} p={[-3.2, 0.44, -0.6]} r={[Math.PI / 2, 0, 0]} m={m.pipe} />}
      <group ref={drops}>
        {pipes &&
          plants.map((p, i) => (
            <mesh key={i} position={[p[0] + 0.2, 0.4, p[2]]} material={m.water}>
              <sphereGeometry args={[0.035, 8, 8]} />
            </mesh>
          ))}
      </group>
      {/* frame */}
      {posts.map((p, i) => (
        <Box key={i} s={[0.07, 2.6, 0.07]} p={p} m={m.greenFrame} />
      ))}
      <Box s={[8.1, 0.07, 0.07]} p={[0, 3.8, 0]} m={m.greenFrame} />
      <Box s={[8.1, 0.06, 0.06]} p={[0, 2.6, -2.5]} m={m.greenFrame} />
      <Box s={[8.1, 0.06, 0.06]} p={[0, 2.6, 2.5]} m={m.greenFrame} />
      {(
        [
          [[0, 1.3, -2.5], [8, 2.6], 0],
          [[0, 1.3, 2.5], [8, 2.6], 0],
          [[-4, 1.3, 0], [5, 2.6], Math.PI / 2],
          [[4, 1.3, 0], [5, 2.6], Math.PI / 2],
        ] as [V3, [number, number], number][]
      ).map(([p, size, ry], i) => (
        <mesh key={i} position={p} rotation={[0, ry, 0]} material={glassMat}>
          <planeGeometry args={size} />
        </mesh>
      ))}
      {[-4, 4].map((x) => (
        <mesh key={x} position={[x, 2.6, 0]} rotation={[0, Math.PI / 2, 0]} material={glassMat}>
          <shapeGeometry args={[new THREE.Shape([new THREE.Vector2(-2.5, 0), new THREE.Vector2(2.5, 0), new THREE.Vector2(0, 1.2)])]} />
        </mesh>
      ))}
      <mesh position={[0, 3.2, 1.25]} rotation={[Math.PI / 2 - ROOF, 0, 0]} material={glassMat}>
        <planeGeometry args={[8, 2.77]} />
      </mesh>
      {[-2.6, 2.6].map((x) => (
        <mesh key={x} position={[x, 3.2, -1.25]} rotation={[-(Math.PI / 2 - ROOF), 0, 0]} material={glassMat}>
          <planeGeometry args={[2.8, 2.77]} />
        </mesh>
      ))}
      <group position={[0, 3.8, 0]}>
        <group ref={vent}>
          <group position={[0, -0.6 * Math.sin(ROOF), -0.6 * Math.cos(ROOF) - 0.1]} rotation={[-(Math.PI / 2 - ROOF), 0, 0]}>
            <Box s={[2.4, 1.3, 0.03]} m={glassMat} cast={false} />
            <Box s={[2.44, 0.05, 0.05]} p={[0, 0.65, 0]} m={m.greenFrame} />
            <Box s={[2.44, 0.05, 0.05]} p={[0, -0.65, 0]} m={m.greenFrame} />
          </group>
        </group>
      </group>
      {/* the hub's bench */}
      <RBox s={[1.2, 0.05, 0.5]} p={[-3.2, 0.95, 1.6]} m={m.oak} rad={0.01} />
      {[[-3.75, 1.4], [-2.65, 1.4], [-3.75, 1.8], [-2.65, 1.8]].map(([x, z], i) => (
        <Box key={i} s={[0.05, 0.93, 0.05]} p={[x, 0.465, z]} m={m.woodDark} />
      ))}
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
  placing,
  hoverSpot,
  onPick,
  projector,
  seeThrough,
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
  /** Spots the device being placed can go in. */
  placing: Spot[];
  hoverSpot: string | null;
  onPick: (spot: string) => void;
  projector: React.MutableRefObject<Projector | null>;
  seeThrough: boolean;
}) {
  const sc = scenario;
  const d = design;
  const w = sc;
  const usable = (id: string) => usableIn(w, d, id);
  const network = d.devices.find((p) => typeOf(w, d, p.id)?.kind === 'network' && usable(p.id));
  const cloud = d.devices.find((p) => typeOf(w, d, p.id)?.kind === 'cloud');
  const app = d.devices.find((p) => typeOf(w, d, p.id)?.kind === 'app');
  const posOf = (id: string): V3 | undefined => {
    const p = d.devices.find((x) => x.id === id);
    if (!p) return undefined;
    const s = spotOf(w, p);
    if (s) return p.type === 'smart-fridge' ? [s.at[0], 1.75, s.at[2] + 0.3] : s.at;
    return sc.online[p.type];
  };
  const houseView = useMemo(() => {
    if (sc.scene !== 'home') return null;
    const { lit, heated } = effects(d, frame.actuators);
    const litSpots = new Set(d.devices.filter((p) => p.type === 'smart-plug' && frame.actuators[p.id] && spotOf(w, p)?.effect === 'light').map((p) => p.spot!));
    return { ...frame.state, lit, heated, litSpots, taken: new Set(d.devices.map((p) => p.spot).filter(Boolean) as string[]), hour: hourOf(frame.t) };
  }, [sc, d, frame, w]);
  const time = clock(frame.t);
  return (
    <div className="iotc-canvas" role="img" aria-label={label}>
      <Canvas shadows="percentage" resize={{ scroll: false, debounce: 0 }} dpr={[1, 1.75]} camera={{ position: sc.camera.position, fov: 40, near: 0.1, far: 400 }} onPointerMissed={() => onSelect(null)} gl={{ preserveDrawingBuffer: true, antialias: true, toneMappingExposure: 0.9 }}>
        <Controls cmd={cmd} reduced={reduced} cam={sc.camera} />
        <ProjectorHook into={projector} />
        <Sky t={frame.t} daylight={sc.daylight} />
        {sc.scene === 'greenhouse' ? <Greenhouse f={frame} d={d} reduced={reduced} /> : <House v={houseView as any} seeThrough={seeThrough} reduced={reduced} />}
        <Hub at={sc.hub} active={playing} />
        {d.devices.map((p, i) => {
          const t = typeOf(w, d, p.id);
          const at = posOf(p.id);
          if (!t || !at) return null;
          const spot = spotOf(w, p);
          const on = usable(p.id);
          const reading = on && t.sensor ? shortReading(t, frame.sensors[p.id]) : undefined;
          return (
            <group key={p.id}>
              <DeviceModel p={p} t={t} spot={spot} at={spot ? spot.at : at} on={!!frame.actuators[p.id]} online={on} selected={selected === p.id} reading={reading} onSelect={onSelect} reduced={reduced} time={time} />
              {on && t.connects && t.kind !== 'network' && <Link from={at} to={sc.hub} colour={KIND_LINK[t.kind]} packets={playing && (t.kind === 'sensor' || !!frame.actuators[p.id])} reduced={reduced} offset={i * 0.17} />}
            </group>
          );
        })}
        {network && <Link from={sc.hub} to={posOf(network.id)!} colour="#8b5cf6" packets={playing} reduced={reduced} speed={0.6} />}
        {network && cloud && <Link from={posOf(network.id)!} to={posOf(cloud.id)!} colour="#8b5cf6" packets={playing} reduced={reduced} speed={0.5} offset={0.4} />}
        {network && cloud && app && <Link from={posOf(cloud.id)!} to={posOf(app.id)!} colour="#14b8a6" packets={playing} reduced={reduced} speed={0.5} offset={0.7} />}
        {placing.map((s) => (
          <SpotMarker key={s.id} spot={s} hover={hoverSpot === s.id} onPick={onPick} reduced={reduced} />
        ))}
      </Canvas>
    </div>
  );
}
