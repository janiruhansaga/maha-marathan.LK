import * as THREE from 'three';
import {
  createDirtFallbackTexture,
  createGrassFallbackTexture,
  createPaddyTexture,
  createMudTexture,
  createRoofFallbackTexture
} from '../utils/ProceduralTextures.js';

export class AssetLoader {
  constructor(maxAnisotropy = 4) {
    this.textureLoader = new THREE.TextureLoader();
    this.maxAnisotropy = Math.min(4, maxAnisotropy);
    this.textures = {};
  }

  _configureTexture(tex, repeatX = 1, repeatY = 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  }

  _loadTexture(url, fallbackFn, repeatX = 1, repeatY = 1) {
    return new Promise((resolve) => {
      this.textureLoader.load(
        url,
        (tex) => resolve(this._configureTexture(tex, repeatX, repeatY)),
        undefined,
        () => {
          const fb = fallbackFn();
          resolve(this._configureTexture(fb, repeatX, repeatY));
        }
      );
    });
  }

  async loadAll(onProgress = () => {}) {
    const jobs = [
      { key: 'dirtRoad', url: './assets/textures/dirt-road.jpg', fb: createDirtFallbackTexture, rx: 2, ry: 120 },
      { key: 'grass', url: './assets/textures/grass.jpg', fb: createGrassFallbackTexture, rx: 18, ry: 120 },
      { key: 'paddy', url: null, fb: createPaddyTexture, rx: 10, ry: 22 },
      { key: 'bark', url: './assets/textures/palm-bark.jpg', fb: createMudTexture, rx: 1, ry: 5 },
      { key: 'wall', url: './assets/textures/village-wall.jpg', fb: createDirtFallbackTexture, rx: 2, ry: 1 },
      { key: 'mud', url: './assets/textures/mud.jpg', fb: createMudTexture, rx: 2, ry: 2 },
      { key: 'roof', url: './assets/textures/roof-tiles.jpg', fb: createRoofFallbackTexture, rx: 3, ry: 2 }
    ];

    let completed = 0;
    const total = jobs.length;

    await Promise.all(
      jobs.map(async (job) => {
        const tex = job.url
          ? await this._loadTexture(job.url, job.fb, job.rx, job.ry)
          : this._configureTexture(job.fb(), job.rx, job.ry);
        this.textures[job.key] = tex;
        completed += 1;
        onProgress(completed / total);
      })
    );

    return this.textures;
  }

  get(key) {
    return this.textures[key];
  }

  dispose() {
    for (const tex of Object.values(this.textures)) {
      if (tex && typeof tex.dispose === 'function') {
        tex.dispose();
      }
    }
    this.textures = {};
  }
}
