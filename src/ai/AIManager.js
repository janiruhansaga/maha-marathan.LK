import * as THREE from 'three';
import { AI_PROFILES } from '../data/Constants.js';
import { AIRunner } from './AIRunner.js';

export class AIManager {
  constructor(track, castShadow = true) {
    this.track = track;
    this.group = new THREE.Group();

    const startLanes = [-2.9, -1.45, 1.35, 2.55, 3.6];
    this.runners = AI_PROFILES.map((profile, idx) => {
      const ai = new AIRunner(profile, track, startLanes[idx], castShadow);
      this.group.add(ai.mesh);
      return ai;
    });
  }

  reset() {
    for (const ai of this.runners) {
      ai.reset();
    }
  }

  update(dt, raceState, obstacleManager, player, totalRaceDistance) {
    const allRunners = [player, ...this.runners];
    for (let i = 0; i < this.runners.length; i++) {
      const ai = this.runners[i];
      const upcoming = obstacleManager.getUpcomingObstacles(ai.distance, 14);
      ai.update(dt, raceState, upcoming, allRunners, player.distance, totalRaceDistance);
      obstacleManager.resolveCollisions(ai);
    }
  }
}
