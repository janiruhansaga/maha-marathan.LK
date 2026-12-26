import { TrackSpline } from './TrackSpline.js';
import { SkyAndLighting } from './SkyAndLighting.js';
import { TerrainBuilder } from './TerrainBuilder.js';
import { EnvironmentProps } from './EnvironmentProps.js';

export class SriLankanWorld {
  constructor(scene, textures, graphicsPreset) {
    this.scene = scene;
    this.textures = textures;
    this.track = new TrackSpline();

    this.skyAndLighting = new SkyAndLighting(scene, graphicsPreset);
    this.terrain = new TerrainBuilder(this.track, textures);
    this.props = new EnvironmentProps(this.track, textures, graphicsPreset);

    this.scene.add(this.terrain.group);
    this.scene.add(this.props.group);
    this.elapsed = 0;
  }

  get sunLight() {
    return this.skyAndLighting.sunLight;
  }

  rebuildProps(graphicsPreset) {
    this.scene.remove(this.props.group);
    this.props.dispose();
    this.props = new EnvironmentProps(this.track, this.textures, graphicsPreset);
    this.scene.add(this.props.group);
  }

  update(anchorPos, dt) {
    this.elapsed += dt;
    this.skyAndLighting.update(anchorPos, dt);
    return this.props.update(this.elapsed, anchorPos);
  }

  dispose() {
    this.scene.remove(this.terrain.group);
    this.scene.remove(this.props.group);
    this.terrain.dispose();
    this.props.dispose();
    this.skyAndLighting.dispose();
  }
}
