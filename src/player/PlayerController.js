import * as THREE from 'three';
import { RACE_CONFIG, PLAYER_PROFILE } from '../data/Constants.js';
import { RunnerModel } from './RunnerModel.js';
import { clamp, damp } from '../utils/MathUtils.js';

export class PlayerController {
  constructor(track, inputManager, audioManager, castShadow = true, initialBib = '01') {
    this.track = track;
    this.input = inputManager;
    this.audio = audioManager;

    this.profile = { ...PLAYER_PROFILE, bib: initialBib };
    this.model = new RunnerModel(this.profile, castShadow);
    this.model.onFootstep = (isSprint) => {
      if (this.audio && this.heightAboveGround <= 0.08 && this.speed > 1.2) {
        this.audio.playFootstep(isSprint);
      }
    };

    this.worldPos = new THREE.Vector3();
    this.reset();
  }

  get mesh() {
    return this.model.group;
  }

  setBibNumber(bib) {
    this.profile.bib = String(bib || '01');
    this.model.setBibNumber(this.profile.bib);
  }

  reset() {
    this.distance = -1.8;
    this.lateral = 0;
    this.heightAboveGround = 0;
    this.vy = 0;
    this.speed = 0;
    this.lateralVel = 0;

    this.stamina = RACE_CONFIG.MAX_STAMINA;
    this.hydration = RACE_CONFIG.MAX_HYDRATION;
    this.glucoseUses = 0;       // 0..2 strictly (2 uses per collected glucose pack)
    this.glucoseCooldown = 0;

    this.isExhausted = false;
    this.isSprinting = false;
    this.boostTimer = 0;
    this.stumbleTimer = 0;
    this.surfaceSlowFactor = 1.0;

    this.finished = false;
    this.finishTime = null;
    this.finishRank = null;
    this.justStumbled = false;
    this.justLanded = false;

    this.model.drinkTimer = 0;
    this.model.glucoseTimer = 0;
    this.model.setFirstPersonHidden(false);
    this._syncWorldTransform(0, 0);
  }

  /**
   * Called when collecting a water bottle at a 250m Water Station.
   * Drinks smoothly while running — never stops the runner!
   */
  collectAndDrinkWater() {
    this.hydration = clamp(
      this.hydration + RACE_CONFIG.WATER_HYDRATION_RESTORE,
      0,
      RACE_CONFIG.MAX_HYDRATION
    );
    this.stamina = clamp(
      this.stamina + RACE_CONFIG.WATER_STAMINA_RESTORE,
      0,
      RACE_CONFIG.MAX_STAMINA
    );
    if (this.stamina >= RACE_CONFIG.EXHAUSTED_THRESHOLD) {
      this.isExhausted = false;
    }
    this.model.triggerDrinkAnimation(1.65);
    if (this.audio) this.audio.playWaterHandoverAndDrink();
  }

  /**
   * Collects a fresh Glucose Energy Pack from a roadside Glucose Table.
   * Each pack strictly has EXACTLY TWO USES (never unlimited!).
   */
  pickupGlucosePack() {
    this.glucoseUses = RACE_CONFIG.GLUCOSE_MAX_USES; // Strictly 2 uses
    this.glucoseCooldown = 0.25;
    if (this.audio) this.audio.playGlucosePickup();
  }

  /**
   * Consumes ONE use of the player's Glucose Pack while running.
   * Strictly enforces 2 uses -> 1 use -> 0 (empty, cannot be used again).
   */
  useGlucose() {
    if (this.glucoseUses <= 0) {
      return { used: false, reason: 'empty', remaining: 0 };
    }
    if (this.glucoseCooldown > 0) {
      return { used: false, reason: 'cooldown', remaining: this.glucoseUses };
    }

    this.glucoseUses = Math.max(0, this.glucoseUses - 1);
    this.glucoseCooldown = RACE_CONFIG.GLUCOSE_USE_COOLDOWN;

    this.stamina = clamp(
      this.stamina + RACE_CONFIG.GLUCOSE_STAMINA_RESTORE,
      0,
      RACE_CONFIG.MAX_STAMINA
    );
    this.hydration = clamp(
      this.hydration + RACE_CONFIG.GLUCOSE_HYDRATION_RESTORE,
      0,
      RACE_CONFIG.MAX_HYDRATION
    );
    this.isExhausted = false;
    this.boostTimer = RACE_CONFIG.GLUCOSE_BOOST_DURATION;
    this.model.triggerGlucoseAnimation(1.45);
    if (this.audio) this.audio.playGlucoseConsume();

    return { used: true, remaining: this.glucoseUses };
  }

  triggerStumble() {
    if (this.stumbleTimer > 0) return;
    this.stumbleTimer = RACE_CONFIG.STUMBLE_DURATION;
    this.speed *= 0.42;
    this.justStumbled = true;
    if (this.audio) this.audio.playStumble();
  }

  applySurfaceSlow(factor) {
    this.surfaceSlowFactor = Math.min(this.surfaceSlowFactor, factor);
  }

  update(dt, raceState) {
    this.justStumbled = false;
    this.justLanded = false;

    if (this.glucoseCooldown > 0) {
      this.glucoseCooldown = Math.max(0, this.glucoseCooldown - dt);
    }

    if (raceState === 'countdown' || raceState === 'menu') {
      this.speed = 0;
      this._syncWorldTransform(0, 0);
      this.model.update(dt, 'idle', 0, 0);
      this.surfaceSlowFactor = 1.0;
      return;
    }

    if (this.finished) {
      this.speed = damp(this.speed, 0, 3.2, dt);
      this.distance += this.speed * dt;
      this._updateVertical(dt);
      this._syncWorldTransform(0, dt);
      const endAnim = this.speed > 1.2 ? 'walk' : (this.finishRank <= 3 ? 'victory' : 'exhausted');
      this.model.update(dt, endAnim, this.speed, this.heightAboveGround);
      this.surfaceSlowFactor = 1.0;
      return;
    }

    const forwardIn = this.input.getForward();
    const steerIn = this.input.getSteer();
    const wantsSprint = this.input.isSprinting();
    const wantsJump = this.input.consumeJump();

    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);

    if (wantsJump && this.heightAboveGround <= 0.05 && this.stumbleTimer <= 0) {
      this.vy = RACE_CONFIG.JUMP_VELOCITY;
      this.heightAboveGround = 0.06;
      this.stamina = clamp(this.stamina - 5.5, 0, RACE_CONFIG.MAX_STAMINA);
      if (this.audio) this.audio.playJump();
    }

    const isMovingForward = forwardIn > 0.12;
    const isWalkingSlowly = forwardIn > 0.05 && forwardIn < 0.55;
    const canSprint = !this.isExhausted && this.stamina > 0.5 && isMovingForward && this.stumbleTimer <= 0;
    this.isSprinting = wantsSprint && canSprint;

    // Balanced Stamina & Hydration System (prevents unlimited sprinting, rewards Water & Glucose!)
    if (this.isSprinting) {
      this.stamina -= RACE_CONFIG.SPRINT_DRAIN_RATE * dt;
      this.hydration -= RACE_CONFIG.SPRINT_HYDRATION_DRAIN * dt;
      if (this.stamina <= 0) {
        this.stamina = 0;
        this.isExhausted = true;
        this.isSprinting = false;
      }
    } else if (isMovingForward && !isWalkingSlowly) {
      this.hydration -= RACE_CONFIG.RUN_HYDRATION_DRAIN * dt;
      if (this.hydration <= 28) {
        // Dehydrated running gradually drains stamina until player drinks water!
        this.stamina -= RACE_CONFIG.RUN_STAMINA_DRAIN_DEHYDRATED * dt;
      } else if (this.stamina > 68) {
        // Continuous running gradually consumes upper stamina reserve
        this.stamina -= RACE_CONFIG.RUN_STAMINA_DRAIN_NORMAL * dt;
      } else {
        // Hydrated steady pace allows modest recovery up to 68%
        this.stamina += RACE_CONFIG.RUN_STAMINA_RECOVER_LOW * dt;
      }
    } else if (isWalkingSlowly) {
      this.stamina += RACE_CONFIG.WALK_STAMINA_REGEN * dt;
    } else {
      this.stamina += RACE_CONFIG.IDLE_STAMINA_REGEN * dt;
    }

    this.stamina = clamp(this.stamina, 0, RACE_CONFIG.MAX_STAMINA);
    this.hydration = clamp(this.hydration, 0, RACE_CONFIG.MAX_HYDRATION);
    if (this.isExhausted && this.stamina >= RACE_CONFIG.EXHAUSTED_THRESHOLD) {
      this.isExhausted = false;
    }

    // Target forward speed
    let targetSpeed = 0;
    if (forwardIn > 0.05) {
      const dehydrationPenalty = this.hydration < 18 ? 0.87 : 1.0;
      const base = (this.isSprinting ? RACE_CONFIG.SPRINT_SPEED : RACE_CONFIG.BASE_RUN_SPEED) * dehydrationPenalty;
      targetSpeed = base * clamp(forwardIn, 0.35, 1.0);
    } else if (forwardIn < -0.05) {
      targetSpeed = RACE_CONFIG.WALK_SPEED * 0.45 * forwardIn;
    }

    if (this.boostTimer > 0 && forwardIn > 0.05) {
      targetSpeed += RACE_CONFIG.GLUCOSE_BOOST_SPEED;
    }
    if (this.stumbleTimer > 0) {
      targetSpeed *= RACE_CONFIG.STUMBLE_SPEED_FACTOR;
    }
    if (this.heightAboveGround <= 0.06) {
      targetSpeed *= this.surfaceSlowFactor;
    }

    const accelLambda = targetSpeed > this.speed ? 6.8 : 8.5;
    this.speed = damp(this.speed, targetSpeed, accelLambda, dt);
    this.distance = Math.max(-2.5, this.distance + this.speed * dt);

    const roadLimit = Math.max(2.5, this.track.getRoadHalfWidth(this.distance) - 0.55);
    const targetLatVel = steerIn * RACE_CONFIG.LATERAL_SPEED * (this.stumbleTimer > 0 ? 0.5 : 1);
    this.lateralVel = damp(this.lateralVel, targetLatVel, 12, dt);
    this.lateral = clamp(this.lateral + this.lateralVel * dt, -roadLimit, roadLimit);

    this._updateVertical(dt);
    this._syncWorldTransform(steerIn, dt);

    let animState = 'idle';
    if (this.heightAboveGround > 0.12) animState = 'jump';
    else if (this.stumbleTimer > 0) animState = 'stumble';
    else if (Math.abs(this.speed) < 0.8) animState = 'idle';
    else if (this.isSprinting || this.boostTimer > 0) animState = 'sprint';
    else if (Math.abs(this.speed) < 5.6) animState = 'walk';
    else animState = 'run';

    this.model.update(dt, animState, Math.abs(this.speed), this.heightAboveGround);
    this.surfaceSlowFactor = 1.0;
  }

  _updateVertical(dt) {
    if (this.heightAboveGround > 0 || this.vy > 0) {
      this.vy += RACE_CONFIG.GRAVITY * dt;
      this.heightAboveGround += this.vy * dt;
      if (this.heightAboveGround <= 0) {
        this.heightAboveGround = 0;
        if (this.vy < -5) this.justLanded = true;
        this.vy = 0;
      }
    }
  }

  _syncWorldTransform(steerIn, dt) {
    const frame = this.track.getFrame(this.distance);
    this.track.getWorldPosition(this.distance, this.lateral, this.worldPos);
    this.worldPos.y += this.heightAboveGround;

    this.model.group.position.copy(this.worldPos);
    const targetYaw = frame.heading - steerIn * 0.24;
    if (dt > 0) {
      // Shortest-angle yaw interpolation around closed 360° circuit!
      let diff = targetYaw - this.model.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.model.group.rotation.y += diff * (1 - Math.exp(-10 * dt));
    } else {
      this.model.group.rotation.y = targetYaw;
    }
  }
}
