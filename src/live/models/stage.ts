// The lights and floor that the modelled characters stand in.
import {
  NeutralToneMapping, CircleGeometry, DirectionalLight, Group, Mesh, MeshBasicMaterial, Object3D, PCFSoftShadowMap, PMREMGenerator,
  PerspectiveCamera, Scene, ShadowMaterial, SRGBColorSpace, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function createStage(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene();
  const soft = new PMREMGenerator(renderer);
  const room = soft.fromScene(new RoomEnvironment(), 0.03);
  scene.environment = room.texture;
  scene.environmentIntensity = 0.6;

  // The lights turn with the camera, so every side is lit like the artwork:
  // warm from the front, with a violet edge from behind.
  const rig = new Group();
  const middle = new Object3D();
  middle.position.y = 1;
  const key = new DirectionalLight('#fff3e8', 2.9);
  key.position.set(1.9, 3.6, 3.4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 1.9, bottom: -1.7, near: 0.5, far: 9 });
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.014;
  key.shadow.radius = 5;
  const fill = new DirectionalLight('#8fb4ff', 0.55);
  fill.position.set(-2.6, 1.2, 2.4);
  const left = new DirectionalLight('#a33dff', 5.5);
  left.position.set(-3, 2.1, -2.3);
  const right = new DirectionalLight('#8a5cff', 3.2);
  right.position.set(3, 1.7, -2.6);
  for (const l of [key, fill, left, right]) {
    l.target = middle;
    rig.add(l);
  }
  scene.add(rig, middle);

  const floor = new Mesh(new CircleGeometry(3, 48), new ShadowMaterial({ opacity: 0.34 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const disc = new Mesh(new CircleGeometry(1.15, 64), new MeshBasicMaterial({ color: '#2f2766', toneMapped: false }));
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = -0.004;
  scene.add(disc, floor);

  const camera = new PerspectiveCamera(26, 1, 0.1, 40);
  return {
    renderer,
    scene,
    camera,
    /** Draws one frame. `turn` is where the camera is, going round. */
    draw(turn: number) {
      rig.rotation.y = turn;
      renderer.render(scene, camera);
    },
    dispose() {
      room.dispose();
      soft.dispose();
      renderer.dispose();
    },
  };
}
