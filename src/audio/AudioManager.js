/**
 * Complete Web Audio API Soundscape for Maha Marathan Tharagaya:
 * - Festive Sri Lankan Avurudu 6/8 Raban drum & flute melody loop
 * - Village ambience: tropical breeze & iconic Avurudu Koha bird calls
 * - Crowd cheering & spectator clapping (proximity-reactive & race milestones!)
 * - Water bottle handover & refreshing drinking sounds
 * - Glucose pickup & fizzy energy consumption sounds
 * - Running & sprinting footsteps, jump, stumble, countdown, checkpoints, finish fanfare, UI clicks
 */
export class AudioManager {
  constructor(initialVolumes = {}) {
    this.ctx = null;
    this.initialized = false;
    this.musicRunning = false;
    this.musicTimer = null;
    this.ambientTimer = null;
    this.windNode = null;
    this.beatIndex = 0;
    this._clapCooldown = 0;

    this.volumes = {
      music: initialVolumes.musicVolume ?? 0.45,
      sfx: initialVolumes.sfxVolume ?? 0.75,
      ambient: initialVolumes.ambientVolume ?? 0.5
    };
  }

  unlock() {
    if (!this.initialized) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.9;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.volumes.music;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.volumes.sfx;
      this.sfxGain.connect(this.masterGain);

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = this.volumes.ambient;
      this.ambientGain.connect(this.masterGain);

      const len = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.initialized = true;
      this._startAmbience();
      this.startMusic();
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setVolumes({ musicVolume, sfxVolume, ambientVolume }) {
    if (musicVolume !== undefined) this.volumes.music = musicVolume;
    if (sfxVolume !== undefined) this.volumes.sfx = sfxVolume;
    if (ambientVolume !== undefined) this.volumes.ambient = ambientVolume;

    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    this.musicGain.gain.setTargetAtTime(this.volumes.music, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.volumes.sfx, now, 0.04);
    this.ambientGain.gain.setTargetAtTime(this.volumes.ambient, now, 0.04);
  }

  // ================= AVURUDU MUSIC (RABAN + TROPICAL FLUTE) =================
  startMusic() {
    if (!this.initialized || this.musicRunning) return;
    this.musicRunning = true;

    const melodyHz = [
      587.33, 659.25, 739.99, 880.00, 739.99, 659.25,
      587.33, 0,      739.99, 880.00, 987.77, 880.00,
      739.99, 659.25, 587.33, 493.88, 587.33, 0,
      659.25, 739.99, 880.00, 739.99, 659.25, 587.33
    ];
    const rabanPattern = [1, 0, 2, 1, 2, 0];

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.volumes.music <= 0.005) return;

      const now = this.ctx.currentTime;
      const step = this.beatIndex % melodyHz.length;
      const drumHit = rabanPattern[this.beatIndex % rabanPattern.length];

      if (drumHit === 1) this._playRaban(now, 128, 72, 0.22, 0.25);
      else if (drumHit === 2) this._playRaban(now, 290, 170, 0.12, 0.14);

      const freq = melodyHz[step];
      if (freq > 0) this._playFluteNote(now, freq, 0.22, 0.11);

      if (step % 6 === 0) {
        const bassFreq = step === 12 ? 196.0 : 146.83;
        this._playFluteNote(now, bassFreq, 0.7, 0.08, 'triangle');
      }
      this.beatIndex += 1;
    }, 195);
  }

  _playRaban(time, startFreq, endFreq, dur, gainLevel) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(endFreq, time + dur);
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(gainLevel, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  _playFluteNote(time, freq, dur, gainLevel, type = 'sine') {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(gainLevel, time + 0.035);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  // ================= VILLAGE AMBIENCE & PROXIMITY CROWD CHEERING =================
  _startAmbience() {
    if (!this.initialized) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.08;

    src.connect(filter);
    filter.connect(windGain);
    windGain.connect(this.ambientGain);
    src.start();
    this.windNode = src;

    this.ambientTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.volumes.ambient <= 0.005) return;
      if (Math.random() < 0.55) this._playKohaCall();
      else this._playMorningBirdChirp();
    }, 5800);
  }

  _playKohaCall() {
    const now = this.ctx.currentTime;
    const base = 760 + Math.random() * 90;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.58;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * (1 + i * 0.08), t);
      osc.frequency.exponentialRampToValueAtTime(base * (1.28 + i * 0.1), t + 0.34);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(g);
      g.connect(this.ambientGain);
      osc.start(t);
      osc.stop(t + 0.45);
    }
  }

  _playMorningBirdChirp() {
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.13;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2200 + Math.random() * 600, t);
      osc.frequency.exponentialRampToValueAtTime(3100, t + 0.07);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.045, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(g);
      g.connect(this.ambientGain);
      osc.start(t);
      osc.stop(t + 0.1);
    }
  }

  /**
   * Plays soft periodic spectator clapping & village cheering as the player runs past crowded sections!
   */
  updateCrowdProximity(nearbySpectators, dt) {
    if (!this.initialized || this.ctx.state !== 'running') return;
    if (this._clapCooldown > 0) {
      this._clapCooldown -= dt;
      return;
    }
    if (nearbySpectators >= 3) {
      this._playSpectatorClaps(Math.min(6, Math.ceil(nearbySpectators / 2)));
      if (nearbySpectators >= 7 && Math.random() < 0.45) {
        this.playCrowdCheer(0.42);
      }
      this._clapCooldown = 2.4 + Math.random() * 1.6;
    }
  }

  _playSpectatorClaps(count = 4) {
    const now = this.ctx.currentTime;
    for (let i = 0; i < count; i++) {
      const t = now + i * (0.14 + Math.random() * 0.09);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1150 + Math.random() * 450;
      bp.Q.value = 2.2;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.ambientGain);
      src.start(t, Math.random(), 0.075);
    }
  }

  playCrowdCheer(intensity = 0.75) {
    if (!this.initialized || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Warm resonant crowd swell (filtered noise + bright cheer harmonic)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(680, now);
    bp.frequency.linearRampToValueAtTime(1180, now + 0.55);
    bp.frequency.linearRampToValueAtTime(820, now + 1.55);
    bp.Q.value = 1.6;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24 * intensity, now + 0.28);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.65);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.ambientGain);
    src.start(now, 0, 1.7);

    // Layer joyful rhythmic claps inside the cheer!
    this._playSpectatorClaps(6);
  }

  // ================= WATER & GLUCOSE STATION SOUND EFFECTS =================
  playWaterHandoverAndDrink() {
    if (!this.initialized || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 1. Crisp plastic bottle grab / handover pop
    const grabOsc = this.ctx.createOscillator();
    const grabGain = this.ctx.createGain();
    grabOsc.type = 'triangle';
    grabOsc.frequency.setValueAtTime(340, now);
    grabOsc.frequency.exponentialRampToValueAtTime(620, now + 0.07);
    grabGain.gain.setValueAtTime(0.2, now);
    grabGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    grabOsc.connect(grabGain);
    grabGain.connect(this.sfxGain);
    grabOsc.start(now);
    grabOsc.stop(now + 0.1);

    // 2. Three realistic refreshing drinking gulps while running
    for (let i = 0; i < 3; i++) {
      const t = now + 0.16 + i * 0.24;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240 + i * 25, t);
      osc.frequency.exponentialRampToValueAtTime(490 + i * 30, t + 0.11);
      osc.frequency.exponentialRampToValueAtTime(280, t + 0.17);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.2, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.2);
    }
  }

  playGlucosePickup() {
    if (!this.initialized || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Crisp pouch rustle + double chime (indicating 2 uses ready!)
    [659.25, 880.0].forEach((hz, i) => {
      const t = now + i * 0.08;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, t);
      g.gain.setValueAtTime(0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  playGlucoseConsume() {
    if (!this.initialized || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Fizzy energy drink swoosh
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2200;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.12, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(hp);
    hp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(now, 0.2, 0.3);

    // Rising energy surge arpeggio
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((hz, idx) => {
      const t = now + 0.05 + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, t);
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  // ================= CORE GAMEPLAY SOUND EFFECTS =================
  playFootstep(isSprint = false) {
    if (!this.initialized || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isSprint ? 520 + Math.random() * 140 : 380 + Math.random() * 100;
    filter.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(isSprint ? 0.16 : 0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now, Math.random() * 1.2, 0.08);
  }

  playJump() {
    if (!this.initialized || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.16);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playStumble() {
    if (!this.initialized || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.24);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  playCountdownBeep(isGo = false) {
    if (!this.initialized || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isGo ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    if (isGo) osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.25);
    const dur = isGo ? 0.45 : 0.22;
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  playCheckpoint() {
    if (!this.initialized || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [587.33, 880.0].forEach((hz, i) => {
      const t = now + i * 0.09;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t);
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  playFinishFanfare(won = true) {
    if (!this.initialized || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = won
      ? [587.33, 739.99, 880.0, 1174.66, 987.77, 1174.66]
      : [587.33, 659.25, 739.99, 880.0];
    notes.forEach((hz, i) => {
      const t = now + i * 0.11;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, t);
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.42);
    });
  }

  playUIClick() {
    if (!this.initialized || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.05);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  dispose() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    if (this.ambientTimer) clearInterval(this.ambientTimer);
    if (this.windNode) {
      try { this.windNode.stop(); } catch {}
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
    }
  }
}
