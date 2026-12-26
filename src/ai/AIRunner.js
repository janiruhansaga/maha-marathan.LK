import * as THREE from 'three';
import { RACE_CONFIG } from '../data/Constants.js';
import { RunnerModel } from '../player/RunnerModel.js';
import { clamp, damp } from '../utils/MathUtils.js';

/**
 * Multi-lap Autonomous AI Marathon Competitor with 6-state race AI:
 * 'starting' | 'running' | 'sprinting' | 'recovering' | 'avoiding_obstacle' | 'finishing'
 */
export class AIRunner {
  constructor(profile, track, startLaneOffset, castShadow = true) {
    this.profile = profile;
    this.track = track;
    this.startLaneOffset = startLaneOffset;
    this.model = new RunnerModel(profile, castShadow);
    this.worldPos = new THREE.Vector3();
    this.reset();
  }

  get mesh() {
    return this.model.group;
  }

  reset() {
    this.distance = -1.8;
    this.lateral = this.startLaneOffset;
    this.targetLateral = this.profile.lanePreference;
    this.heightAboveGround = 0;
    this.vy = 0;
    this.speed = 0;
    this.lateralVel = 0;

    this.stamina = RACE_CONFIG.MAX_STAMINA;
    this.aiState = 'starting';
    this.reactionDelay = 0.12 + Math.random() * 0.28;
    this.reactionTimer = 0;
    this.decisionTimer = 0.6 + Math.random() * 1.4;
    this.paceNoise = 1.0;

    this.stumbleTimer = 0;
    this.surfaceSlowFactor = 1.0;

    this.finished = false;
    this.finishTime = null;
    this.finishRank = null;
    this.completedLaps = 0;

    this._syncTransform(0, 0);
  }

  triggerStumble() {
    if (this.stumbleTimer > 0) return;
    this.stumbleTimer = RACE_CONFIG.STUMBLE_DURATION * 0.85;
    this.speed *= 0.45;
  }

  applySurfaceSlow(factor) {
    this.surfaceSlowFactor = Math.min(this.surfaceSlowFactor, factor);
  }

  update(dt, raceState, obstaclesAhead, allRunners, playerDistance, totalRaceDistance) {
    if (raceState === 'menu' || raceState === 'countdown') {
      this.speed = 0;
      this._syncTransform(0, 0);
      this.model.update(dt, 'idle', 0, 0);
      this.surfaceSlowFactor = 1.0;
      return;
    }

    if (this.finished) {
      this.speed = damp(this.speed, 0, 3.0, dt);
      this.distance += this.speed * dt;
      this._updateVertical(dt);
      this._syncTransform(0, dt);
      const anim = this.speed > 1.0 ? 'walk' : (this.finishRank <= 3 ? 'victory' : 'exhausted');
      this.model.update(dt, anim, this.speed, this.heightAboveGround);
      this.surfaceSlowFactor = 1.0;
      return;
    }

    if (this.aiState === 'starting') {
      this.reactionTimer += dt;
      if (this.reactionTimer >= this.reactionDelay) {
        this.aiState = 'running';
      } else {
        this.model.update(dt, 'idle', 0, 0);
        return;
      }
    }

    if (this.stumbleTimer > 0) {
      this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    }

    const roadLimit = Math.max(2.3, this.track.getRoadHalfWidth(this.distance) - 0.65);

    this.decisionTimer -= dt;
    if (this.decisionTimer <= 0) {
      this.decisionTimer = 0.8 + Math.random() * 1.4;
      this.paceNoise = 0.96 + Math.random() * 0.08;

      const remaining = totalRaceDistance - this.distance;
      const distToPlayer = playerDistance - this.distance;

      if (remaining < 190) {
        this.aiState = this.stamina > 12 ? 'finishing' : 'recovering';
      } else if (this.stamina < 24) {
        this.aiState = 'recovering';
      } else if (this.aiState === 'recovering' && this.stamina > 58) {
        this.aiState = 'running';
      } else if (this.aiState === 'running') {
        const chaseBoost = distToPlayer > 14 ? 0.25 : 0;
        if (this.stamina > 52 && Math.random() < this.profile.aggression * 0.45 + chaseBoost) {
          this.aiState = 'sprinting';
        }
      } else if (this.aiState === 'sprinting') {
        if (this.stamina < 30 || Math.random() < 0.38) {
          this.aiState = 'running';
        }
      }

      this.targetLateral = clamp(
        this.profile.lanePreference + (Math.random() - 0.5) * 1.8,
        -roadLimit,
        roadLimit
      );
    }

    // Obstacle avoidance & jumping using closed-loop distAhead
    let avoidSteerTarget = null;
    for (let i = 0; i < obstaclesAhead.length; i++) {
      const o = obstaclesAhead[i];
      const distAhead = o.distAhead;
      if (distAhead < 0.2 || distAhead > 12.5) continue;

      const latGap = this.lateral - o.lat;
      if (Math.abs(latGap) < o.halfWidth + 0.75) {
        this.aiState = this.aiState === 'finishing' ? 'finishing' : 'avoiding_obstacle';

        if (o.behavior === 'solid' && distAhead < 3.4 && distAhead > 1.0 && this.heightAboveGround <= 0.05) {
          if (Math.random() < this.profile.skill) {
            this.vy = RACE_CONFIG.JUMP_VELOCITY * 0.96;
            this.heightAboveGround = 0.06;
          }
        } else {
          const dodgeDir = o.lat > 0.2 ? -1 : (o.lat < -0.2 ? 1 : (latGap >= 0 ? 1 : -1));
          avoidSteerTarget = clamp(o.lat + dodgeDir * (o.halfWidth + 1.15), -roadLimit, roadLimit);
        }
        break;
      }
    }

    if (avoidSteerTarget === null && this.aiState === 'avoiding_obstacle') {
      this.aiState = this.stamina < 25 ? 'recovering' : 'running';
    }

    // Overtaking behavior
    let desiredLat = avoidSteerTarget !== null ? avoidSteerTarget : this.targetLateral;
    for (let i = 0; i < allRunners.length; i++) {
      const other = allRunners[i];
      if (other === this) continue;
      const ahead = other.distance - this.distance;
      if (ahead > 0.3 && ahead < 4.5 && Math.abs(other.lateral - this.lateral) < 0.85) {
        const passSide = other.lateral >= 0 ? -1 : 1;
        desiredLat = clamp(other.lateral + passSide * 1.25, -roadLimit, roadLimit);
        break;
      }
    }

    // Stamina & Speed
    const isFastState = (this.aiState === 'sprinting' || this.aiState === 'finishing') && this.stamina > 2;
    if (isFastState) {
      this.stamina = Math.max(0, this.stamina - (RACE_CONFIG.SPRINT_DRAIN_RATE / this.profile.staminaEfficiency) * dt);
      if (this.stamina <= 1) this.aiState = 'recovering';
    } else {
      this.stamina = Math.min(RACE_CONFIG.MAX_STAMINA, this.stamina + 9.5 * dt);
    }

    const gapToPlayer = playerDistance - this.distance;
    const subtleCatchup = clamp(gapToPlayer * 0.0035, -0.05, 0.06);

    let targetSpeed = this.profile.baseSpeed * this.paceNoise * (1 + subtleCatchup);
    if (isFastState) targetSpeed = this.profile.sprintSpeed * (0.97 + subtleCatchup * 0.5);
    else if (this.aiState === 'recovering') targetSpeed *= 0.88;

    if (this.stumbleTimer > 0) targetSpeed *= RACE_CONFIG.STUMBLE_SPEED_FACTOR;
    if (this.heightAboveGround <= 0.06) targetSpeed *= this.surfaceSlowFactor;

    this.speed = damp(this.speed, targetSpeed, 6.2, dt);
    this.distance += this.speed * dt;

    // Accurate monotonic AI lap tracking
    const lapsDone = Math.floor(Math.max(0, this.distance) / RACE_CONFIG.LAP_DISTANCE);
    if (lapsDone > this.completedLaps) {
      this.completedLaps = lapsDone;
    }

    const latDiff = desiredLat - this.lateral;
    const steerCmd = clamp(latDiff * 1.8, -1, 1);
    this.lateralVel = damp(this.lateralVel, steerCmd * (RACE_CONFIG.LATERAL_SPEED * 0.82), 9, dt);
    this.lateral = clamp(this.lateral + this.lateralVel * dt, -roadLimit, roadLimit);

    this._updateVertical(dt);
    this._syncTransform(steerCmd, dt);

    let animState = 'run';
    if (this.heightAboveGround > 0.12) animState = 'jump';
    else if (this.stumbleTimer > 0) animState = 'stumble';
    else if (isFastState) animState = 'sprint';

    this.model.update(dt, animState, this.speed, this.heightAboveGround);
    this.surfaceSlowFactor = 1.0;
  }

  _updateVertical(dt) {
    if (this.heightAboveGround > 0 || this.vy > 0) {
      this.vy += RACE_CONFIG.GRAVITY * dt;
      this.heightAboveGround += this.vy * dt;
      if (this.heightAboveGround <= 0) {
        this.heightAboveGround = 0;
        this.vy = 0;
      }
    }
  }

  _syncTransform(steerCmd, dt) {
    const frame = this.track.getFrame(this.distance);
    this.track.getWorldPosition(this.distance, this.lateral, this.worldPos);
    this.worldPos.y += this.heightAboveGround;
    this.model.group.position.copy(this.worldPos);

    const targetYaw = frame.heading - steerCmd * 0.2;
    if (dt > 0) {
      let diff = targetYaw - this.model.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.model.group.rotation.y += diff * (1 - Math.exp(-9 * dt));
    } else {
      this.model.group.rotation.y = targetYaw;
    }
  }
}
