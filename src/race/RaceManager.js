import { RACE_CONFIG } from '../data/Constants.js';

export class RaceManager {
  constructor(track, player, aiManager, obstacleManager, stationManager, audioManager, storageManager) {
    this.track = track;
    this.player = player;
    this.aiManager = aiManager;
    this.obstacles = obstacleManager;
    this.stations = stationManager;
    this.audio = audioManager;
    this.storage = storageManager;

    this.state = 'menu'; // 'menu' | 'countdown' | 'racing' | 'paused' | 'finished'
    this.totalLaps = 1;
    this.totalDistance = RACE_CONFIG.LAP_DISTANCE;
    this.multiplayerMode = false;
    this.includeAI = true;

    this.countdownTimer = 0;
    this.lastCountdownDigit = 4;
    this.raceTime = 0;

    // Monotonic progress counters (prevents accidental double lap / checkpoint counting!)
    this.playerCompletedLaps = 0;
    this.nextCheckpointDist = RACE_CONFIG.CHECKPOINT_INTERVAL;
    this.finishedCount = 0;
    this.lastResultSummary = null;

    this.onCountdownTick = null;
    this.onRaceStart = null;
    this.onCheckpoint = null;
    this.onLapComplete = null;
    this.onPlayerFinish = null;
  }

  get currentLap() {
    return Math.min(this.totalLaps, this.playerCompletedLaps + 1);
  }

  setTotalLaps(laps) {
    const valid = RACE_CONFIG.AVAILABLE_LAPS.includes(Number(laps)) ? Number(laps) : 1;
    this.totalLaps = valid;
    this.totalDistance = this.totalLaps * RACE_CONFIG.LAP_DISTANCE;
    this.track.setTotalLaps(this.totalLaps);
  }

  resetToMenu() {
    this.state = 'menu';
    this.raceTime = 0;
    this.countdownTimer = 0;
    this.playerCompletedLaps = 0;
    this.nextCheckpointDist = RACE_CONFIG.CHECKPOINT_INTERVAL;
    this.finishedCount = 0;
    this.lastResultSummary = null;

    this.player.reset();
    this.aiManager.reset();
    this.obstacles.reset();
    if (this.stations) this.stations.reset();
  }

  startRace(laps = this.totalLaps) {
    this.multiplayerMode = false;
    this.includeAI = true;
    this.setTotalLaps(laps);
    this.resetToMenu();
    this.state = 'countdown';
    this.countdownTimer = RACE_CONFIG.COUNTDOWN_SECONDS + 0.65;
    this.lastCountdownDigit = 4;
  }

  startMultiplayerCountdown({ laps = 1, includeAI = false, countdownMs = 3600, startLane = 0 }) {
    this.multiplayerMode = true;
    this.includeAI = Boolean(includeAI);
    this.setTotalLaps(laps);
    this.resetToMenu();
    this.player.lateral = startLane;
    this.player._syncWorldTransform(0, 0);
    this.state = 'countdown';
    this.countdownTimer = Math.max(0.5, countdownMs / 1000);
    this.lastCountdownDigit = 4;
  }

  forceMultiplayerGo(serverElapsed = 0) {
    if (!this.multiplayerMode) return;
    if (this.state !== 'racing') {
      this.state = 'racing';
      this.raceTime = Math.max(0, serverElapsed);
      if (this.audio) {
        this.audio.playCountdownBeep(true);
        this.audio.playCrowdCheer(0.8);
      }
      if (this.onCountdownTick) this.onCountdownTick('GO');
      if (this.onRaceStart) this.onRaceStart();
    }
  }

  pause() {
    if (this.state === 'racing' || this.state === 'countdown') {
      this._stateBeforePause = this.state;
      this.state = 'paused';
      return true;
    }
    return false;
  }

  resume() {
    if (this.state === 'paused') {
      this.state = this._stateBeforePause || 'racing';
      return true;
    }
    return false;
  }

  getCountdownProgress() {
    if (this.state !== 'countdown') return 1;
    const total = RACE_CONFIG.COUNTDOWN_SECONDS + 0.65;
    return 1 - Math.max(0, Math.min(1, this.countdownTimer / total));
  }

  /**
   * Computes true rankings across all laps using total cumulative distance (or finishTime once finished).
   */
  getStandings() {
    const all = [
      { runner: this.player, isPlayer: true },
      ...this.aiManager.runners.map((r) => ({ runner: r, isPlayer: false }))
    ];

    all.sort((a, b) => {
      if (a.runner.finished && b.runner.finished) {
        return a.runner.finishTime - b.runner.finishTime;
      }
      if (a.runner.finished) return -1;
      if (b.runner.finished) return 1;
      return b.runner.distance - a.runner.distance;
    });

    return all.map((entry, idx) => ({
      rank: idx + 1,
      isPlayer: entry.isPlayer,
      profile: entry.runner.profile,
      distance: Math.max(0, Math.min(this.totalDistance, entry.runner.distance)),
      lap: Math.min(
        this.totalLaps,
        Math.floor(Math.max(0, entry.runner.distance) / RACE_CONFIG.LAP_DISTANCE) + 1
      ),
      finished: entry.runner.finished,
      finishTime: entry.runner.finishTime,
      runner: entry.runner
    }));
  }

  update(dt) {
    if (this.state === 'paused') return;

    if (this.state === 'countdown') {
      this.countdownTimer -= dt;
      const digit = Math.ceil(this.countdownTimer - 0.15);

      if (digit !== this.lastCountdownDigit && digit >= 1 && digit <= 3) {
        this.lastCountdownDigit = digit;
        if (this.audio) this.audio.playCountdownBeep(false);
        if (this.onCountdownTick) this.onCountdownTick(digit);
      }

      if (this.countdownTimer <= 0 && !this.multiplayerMode) {
        this.state = 'racing';
        if (this.audio) {
          this.audio.playCountdownBeep(true);
          this.audio.playCrowdCheer(0.8);
        }
        if (this.onCountdownTick) this.onCountdownTick('GO');
        if (this.onRaceStart) this.onRaceStart();
      }
      return;
    }

    if (this.state === 'racing' || this.state === 'finished') {
      this.raceTime += dt;

      if (!this.player.finished) {
        // 1. Accurate monotonic Lap Completion Detection (immune to backing up / double-counting!)
        const nextLapThreshold = (this.playerCompletedLaps + 1) * RACE_CONFIG.LAP_DISTANCE;
        if (this.player.distance >= nextLapThreshold && this.playerCompletedLaps < this.totalLaps - 1) {
          this.playerCompletedLaps += 1;
          if (this.audio) {
            this.audio.playCheckpoint();
            this.audio.playCrowdCheer(0.95);
          }
          if (this.onLapComplete) {
            this.onLapComplete(this.currentLap, this.totalLaps);
          }
        }

        // 2. Checkpoints every 250m (skip exact lap finish thresholds so toasts don't collide)
        if (
          this.player.distance >= this.nextCheckpointDist &&
          this.nextCheckpointDist < this.totalDistance
        ) {
          const isLapBoundary = this.nextCheckpointDist % RACE_CONFIG.LAP_DISTANCE === 0;
          if (!isLapBoundary) {
            const zone = this.track.getZoneAt(this.nextCheckpointDist);
            if (this.audio) this.audio.playCheckpoint();
            if (this.onCheckpoint) this.onCheckpoint(this.nextCheckpointDist, zone);
          }
          this.nextCheckpointDist += RACE_CONFIG.CHECKPOINT_INTERVAL;
        }
      }

      // 3. Finish Line Detection (In Multiplayer, server-authoritative race:playerFinished controls player finish!)
      const runnersToCheck = this.multiplayerMode
        ? (this.includeAI ? this.aiManager.runners : [])
        : [this.player, ...this.aiManager.runners];

      for (const r of runnersToCheck) {
        if (!r.finished && r.distance >= this.totalDistance) {
          r.finished = true;
          r.finishTime = this.raceTime;
          this.finishedCount += 1;
          r.finishRank = this.finishedCount;

          if (r === this.player) {
            this.playerCompletedLaps = this.totalLaps;
            this.state = 'finished';
            if (this.audio) {
              this.audio.playFinishFanfare(r.finishRank === 1);
              this.audio.playCrowdCheer(1.0);
            }
            const recordMeta = this.storage.recordRaceResult({
              position: r.finishRank,
              time: r.finishTime,
              laps: this.totalLaps,
              raceNumber: this.player.profile.bib
            });
            this.lastResultSummary = {
              position: r.finishRank,
              time: r.finishTime,
              laps: this.totalLaps,
              isNewRecord: recordMeta.isNewRecord,
              bestTime: recordMeta.bestTime
            };
            if (this.onPlayerFinish) {
              this.onPlayerFinish(this.lastResultSummary, this.getStandings());
            }
          }
        }
      }
    }
  }
}
