import { AnimationClip, LinearMipmapLinearFilter, PropertyBinding, QuaternionKeyframeTrack, Texture, VectorKeyframeTrack } from 'three';
import { GLTFLoader, type GLTF, type GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Loads a character. The pictures inside the file are decoded straight from it:
 * three.js would fetch them as blob: addresses, which the site's security rules
 * do not allow.
 */
const loader = new GLTFLoader().register((parser: GLTFParser) => ({
  name: 'pictures-inside-the-file',
  async loadTexture(index: number) {
    const { textures, images } = parser.json;
    const image = images[textures[index].extensions?.EXT_texture_webp?.source ?? textures[index].source];
    const bytes: ArrayBuffer = await parser.getDependency('bufferView', image.bufferView);
    const bitmap = await createImageBitmap(new Blob([bytes], { type: image.mimeType }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const texture = new Texture(bitmap);
    texture.flipY = false;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    parser.associations.set(texture, { textures: index });
    return texture;
  },
}));

export const loadModel = (url: string): Promise<GLTF> => loader.loadAsync(url);

type Written = { name: string; long: number; tracks: [bone: string, kind: 'q' | 'p' | 's', steps: number][] }[];

/** The moves of a character, written by scripts/avatars/collection/game.mjs. */
export async function loadMoves(url: string): Promise<AnimationClip[]> {
  const got = await fetch(url);
  if (!got.ok) throw new Error(`${url}: ${got.status}`);
  const raw = await got.arrayBuffer();
  const long = new DataView(raw).getUint32(0, true);
  const clips = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, long))) as Written;
  let at = 4 + long;
  return clips.map(
    ({ name, long: seconds, tracks }) =>
      new AnimationClip(
        name,
        seconds,
        tracks.map(([bone, kind, steps]) => {
          const times = Float32Array.from({ length: steps }, (_, i) => (steps > 1 ? (i / (steps - 1)) * seconds : 0));
          const node = PropertyBinding.sanitizeNodeName(bone);
          if (kind === 'q') {
            const values = Float32Array.from(new Int16Array(raw, at, steps * 4), (v) => v / 32767);
            at += steps * 8;
            return new QuaternionKeyframeTrack(`${node}.quaternion`, times as unknown as number[], values as unknown as number[]);
          }
          const values = new Float32Array(raw.slice(at, at + steps * 12));
          at += steps * 12;
          return new VectorKeyframeTrack(`${node}.${kind === 'p' ? 'position' : 'scale'}`, times as unknown as number[], values as unknown as number[]);
        }),
      ),
  );
}
