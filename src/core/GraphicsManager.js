import * as THREE from 'three';
import { GRAPHICS_PRESETS } from '../data/Constants.js';

export class GraphicsManager {
  constructor(canvas, initialQuality = 'medium') {
    this.canvas = canvas;
    this.quality = GRAPHICS_PRESETS[initialQuality] ? initialQuality : 'medium';
    const preset = this.getPreset();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: preset.antialias,
      powerPreference: 'high-performance',
      stencil: false
    });

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.applyPreset(this.quality);
    this.resize(window.innerWidth, window.innerHeight);
  }

  getPreset() {
    return GRAPHICS_PRESETS[this.quality] || GRAPHICS_PRESETS.medium;
  }

  applyPreset(quality, scene = null, sunLight = null) {
    this.quality = GRAPHICS_PRESETS[quality] ? quality : 'medium';
    const preset = this.getPreset();

    const dpr = Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = preset.shadows;

    if (sunLight) {
      sunLight.castShadow = preset.shadows;
      if (sunLight.shadow) {
        sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
        if (sunLight.shadow.map) {
          sunLight.shadow.map.dispose();
          sunLight.shadow.map = null;
        }
      }
    }

    if (scene && scene.fog) {
      scene.fog.near = preset.fogNear;
      scene.fog.far = preset.fogFar;
    }
  }

  resize(width, height, camera = null) {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    const preset = this.getPreset();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap));
    this.renderer.setSize(w, h, false);

    if (camera) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }

  getMaxAnisotropy() {
    return this.renderer.capabilities.getMaxAnisotropy();
  }

  dispose() {
    this.renderer.dispose();
  }
}
