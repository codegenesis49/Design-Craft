import { LinearMipmapLinearFilter, Texture } from 'three';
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
