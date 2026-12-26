import { RACE_CONFIG } from '../data/Constants.js';
import { formatTime } from '../utils/MathUtils.js';

export class HUD {
  constructor(container, i18n, callbacks) {
    this.i18n = i18n;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'hud-overlay hidden';
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="hud-left-cluster">
          <div class="hud-card hud-position">
            <span class="hud-label" data-i18n="position">POS</span>
            <span class="hud-big" id="hud-pos-val">1st</span>
            <span class="hud-sub" id="hud-total-val">/ 6</span>
          </div>
          <div class="hud-card hud-lap-bib">
            <div class="hud-lap-row">
              <span class="hud-label" data-i18n="lap">LAP</span>
              <strong class="hud-lap-val" id="hud-lap-val">1 / 1</strong>
            </div>
            <div class="hud-bib-row">
              <span class="hud-label" data-i18n="bib">BIB</span>
              <strong class="hud-bib-val" id="hud-bib-val">#01</strong>
            </div>
          </div>
        </div>

        <div class="hud-center-track">
          <div class="hud-zone-badge" id="hud-zone-name">Starting Village</div>
          <div class="hud-progress-bar">
            <div class="hud-progress-fill" id="hud-progress-fill"></div>
            <div class="hud-runner-dots" id="hud-runner-dots"></div>
          </div>
          <div class="hud-metrics-row">
            <span><strong data-i18n="time">TIME</strong>: <em id="hud-time-val">00:00.00</em></span>
            <span><strong data-i18n="completed">DONE</strong>: <em id="hud-done-val">0m</em></span>
            <span><strong data-i18n="remaining">LEFT</strong>: <em id="hud-rem-val">1000m</em></span>
          </div>
        </div>

        <div class="hud-top-actions">
          <button type="button" class="hud-cam-pill" id="hud-cam-mode-btn" title="Switch 1st/3rd Person Camera (V)">
            <span>👁</span>
            <span id="hud-cam-mode-label">3RD PERSON</span>
          </button>
          <button type="button" class="hud-icon-btn" id="hud-cam-dist-btn" title="3P Distance (C)">🎥</button>
          <button type="button" class="hud-icon-btn" id="hud-pause-btn" title="Pause (Esc)">❚❚</button>
        </div>
      </div>

      <div class="hud-countdown hidden" id="hud-countdown">3</div>

      <div class="hud-checkpoint-toast hidden" id="hud-checkpoint-toast">
        <span class="toast-kicker" id="hud-toast-kicker">CHECKPOINT REACHED</span>
        <strong id="hud-checkpoint-text"></strong>
      </div>

      <button type="button" class="hud-interact-prompt hidden" id="hud-interact-prompt">
        <span class="prompt-icon" id="hud-prompt-icon">💧</span>
        <span class="prompt-text" id="hud-prompt-text">Press E — Collect & Drink Water</span>
      </button>

      <div class="hud-bottom">
        <div class="hud-vitals-panel">
          <div class="hud-vital-block">
            <div class="hud-stamina-header">
              <span class="hud-label" data-i18n="stamina">STAMINA</span>
              <span class="hud-state-pill" id="hud-state-pill">RUNNING</span>
              <span class="hud-speed-val" id="hud-speed-val">0 km/h</span>
            </div>
            <div class="stamina-track">
              <div class="stamina-fill" id="hud-stamina-fill"></div>
            </div>
          </div>

          <div class="hud-subvitals-row">
            <div class="hud-hydration-block">
              <div class="hud-mini-header">
                <span class="hud-label">💧 <span data-i18n="hydration">HYDRATION</span></span>
                <span class="hud-mini-val" id="hud-hyd-val">100%</span>
              </div>
              <div class="hydration-track">
                <div class="hydration-fill" id="hud-hyd-fill"></div>
              </div>
            </div>

            <button type="button" class="hud-glucose-card empty" id="hud-glucose-btn" title="Consume Glucose (F)">
              <span class="hud-label">⚡ <span data-i18n="glucose">GLUCOSE</span> [F]</span>
              <div class="glucose-pips" id="hud-glucose-pips">
                <span class="g-pip"></span>
                <span class="g-pip"></span>
                <strong class="g-count" id="hud-glucose-count">0 / 2</strong>
              </div>
            </button>
          </div>
        </div>
      </div>
    `;

    container.appendChild(this.root);

    this.elPos = this.root.querySelector('#hud-pos-val');
    this.elTotalRunners = this.root.querySelector('#hud-total-val');
    this.elLap = this.root.querySelector('#hud-lap-val');
    this.elBib = this.root.querySelector('#hud-bib-val');
    this.elZone = this.root.querySelector('#hud-zone-name');
    this.elProgressFill = this.root.querySelector('#hud-progress-fill');
    this.elDots = this.root.querySelector('#hud-runner-dots');
    this.elTime = this.root.querySelector('#hud-time-val');
    this.elDone = this.root.querySelector('#hud-done-val');
    this.elRem = this.root.querySelector('#hud-rem-val');
    this.elCamLabel = this.root.querySelector('#hud-cam-mode-label');

    this.elStaminaFill = this.root.querySelector('#hud-stamina-fill');
    this.elHydFill = this.root.querySelector('#hud-hyd-fill');
    this.elHydVal = this.root.querySelector('#hud-hyd-val');
    this.elStatePill = this.root.querySelector('#hud-state-pill');
    this.elSpeed = this.root.querySelector('#hud-speed-val');

    this.elGlucoseBtn = this.root.querySelector('#hud-glucose-btn');
    this.elGlucosePips = this.root.querySelectorAll('.g-pip');
    this.elGlucoseCount = this.root.querySelector('#hud-glucose-count');

    this.elCountdown = this.root.querySelector('#hud-countdown');
    this.elToast = this.root.querySelector('#hud-checkpoint-toast');
    this.elToastKicker = this.root.querySelector('#hud-toast-kicker');
    this.elToastText = this.root.querySelector('#hud-checkpoint-text');

    this.elPrompt = this.root.querySelector('#hud-interact-prompt');
    this.elPromptIcon = this.root.querySelector('#hud-prompt-icon');
    this.elPromptText = this.root.querySelector('#hud-prompt-text');

    this.root.querySelector('#hud-pause-btn').addEventListener('click', () => {
      this.callbacks.onPause?.();
    });
    this.root.querySelector('#hud-cam-mode-btn').addEventListener('click', () => {
      this.callbacks.onToggleCameraMode?.();
    });
    this.root.querySelector('#hud-cam-dist-btn').addEventListener('click', () => {
      this.callbacks.onCycleCamera?.();
    });
    this.elPrompt.addEventListener('click', () => {
      this.callbacks.onInteract?.();
    });
    this.elGlucoseBtn.addEventListener('click', () => {
      this.callbacks.onUseGlucose?.();
    });

    this._toastTimer = null;
    this._countdownTimer = null;
    this.updateLabels();
  }

  updateLabels() {
    this.root.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = this.i18n.t(el.dataset.i18n);
    });
  }

  setVisible(show) {
    this.root.classList.toggle('hidden', !show);
  }

  showCountdown(value) {
    if (this._countdownTimer) clearTimeout(this._countdownTimer);
    this.elCountdown.classList.remove('hidden', 'go-pulse');
    void this.elCountdown.offsetWidth;

    if (value === 'GO') {
      this.elCountdown.textContent = this.i18n.t('go');
      this.elCountdown.classList.add('go-pulse');
      this._countdownTimer = setTimeout(() => {
        this.elCountdown.classList.add('hidden');
      }, 950);
    } else {
      this.elCountdown.textContent = String(value);
    }
  }

  hideCountdown() {
    this.elCountdown.classList.add('hidden');
  }

  showToast(kicker, message, durationMs = 2300) {
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this.elToastKicker.textContent = kicker;
    this.elToastText.textContent = message;
    this.elToast.classList.remove('hidden');
    this._toastTimer = setTimeout(() => {
      this.elToast.classList.add('hidden');
    }, durationMs);
  }

  showCheckpoint(distance, zone) {
    const zoneName = this.i18n.lang === 'si' ? zone.nameSi : zone.nameEn;
    this.showToast(this.i18n.t('checkpointReached'), `${distance}m — ${zoneName}`);
  }

  showLapBanner(currentLap, totalLaps) {
    const isFinal = currentLap === totalLaps;
    const kicker = isFinal ? this.i18n.t('finalLap') : this.i18n.t('lapComplete');
    this.showToast(kicker, `${this.i18n.t('lap')} ${currentLap} / ${totalLaps}`, 2800);
  }

  setInteractionPrompt(type) {
    if (!type) {
      this.elPrompt.classList.add('hidden');
      return;
    }
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 920;
    this.elPrompt.classList.remove('hidden', 'prompt-water', 'prompt-glucose');
    if (type === 'water') {
      this.elPrompt.classList.add('prompt-water');
      this.elPromptIcon.textContent = '💧';
      this.elPromptText.textContent = this.i18n.t(isTouch ? 'promptWaterTouch' : 'promptWater');
    } else if (type === 'glucose') {
      this.elPrompt.classList.add('prompt-glucose');
      this.elPromptIcon.textContent = '⚡';
      this.elPromptText.textContent = this.i18n.t(isTouch ? 'promptGlucoseTouch' : 'promptGlucose');
    }
  }

  update(player, raceManager, track, cameraMode = 'third', standingsOverride = null) {
    const standings = standingsOverride || raceManager.getStandings();
    const playerStanding = standings.find((s) => s.isPlayer);
    const pos = playerStanding ? playerStanding.rank : 1;

    this.elPos.textContent = this.i18n.ordinal(pos);
    if (this.elTotalRunners) this.elTotalRunners.textContent = `/ ${standings.length}`;
    this.elLap.textContent = `${raceManager.currentLap} / ${raceManager.totalLaps}`;
    this.elBib.textContent = `#${player.profile.bib}`;
    this.elTime.textContent = formatTime(raceManager.raceTime);

    const totalDist = raceManager.totalDistance;
    const doneMeters = Math.max(0, Math.min(totalDist, Math.floor(player.distance)));
    const remaining = Math.max(0, Math.ceil(totalDist - Math.max(0, player.distance)));
    this.elDone.textContent = `${doneMeters}m`;
    this.elRem.textContent = `${remaining}m`;

    const pct = Math.max(0, Math.min(100, (Math.max(0, player.distance) / totalDist) * 100));
    this.elProgressFill.style.width = `${pct.toFixed(1)}%`;

    let dotsHtml = '';
    for (let i = 0; i < standings.length; i++) {
      const s = standings[i];
      const sp = Math.max(0, Math.min(100, (s.distance / totalDist) * 100));
      const cls = s.isPlayer ? 'runner-dot player-dot' : 'runner-dot ai-dot';
      dotsHtml += `<span class="${cls}" style="left:${sp.toFixed(1)}%"></span>`;
    }
    this.elDots.innerHTML = dotsHtml;

    const zone = track.getZoneAt(player.distance);
    this.elZone.textContent = this.i18n.lang === 'si' ? zone.nameSi : zone.nameEn;

    this.elCamLabel.textContent = cameraMode === 'first' ? this.i18n.t('camFirst') : this.i18n.t('camThird');

    // Stamina bar & runner state pill
    const staminaPct = Math.max(0, Math.min(100, player.stamina));
    this.elStaminaFill.style.width = `${staminaPct.toFixed(1)}%`;
    this.elStaminaFill.classList.toggle('low', staminaPct < 25 || player.isExhausted);
    this.elStaminaFill.classList.toggle('boosted', player.boostTimer > 0);

    // Hydration bar
    const hydPct = Math.max(0, Math.min(100, player.hydration));
    this.elHydFill.style.width = `${hydPct.toFixed(1)}%`;
    this.elHydFill.classList.toggle('low', hydPct < 30);
    this.elHydVal.textContent = `${Math.round(hydPct)}%`;

    // Glucose remaining uses (strictly 0..2)
    const gUses = player.glucoseUses;
    this.elGlucoseBtn.classList.toggle('empty', gUses <= 0);
    this.elGlucoseBtn.classList.toggle('ready', gUses > 0);
    this.elGlucosePips.forEach((pip, idx) => {
      pip.classList.toggle('filled', idx < gUses);
    });
    this.elGlucoseCount.textContent = gUses > 0
      ? `${gUses} / ${RACE_CONFIG.GLUCOSE_MAX_USES}`
      : `${this.i18n.t('glucoseEmpty')} (0/2)`;

    const kmh = Math.round(Math.abs(player.speed) * 2.1);
    this.elSpeed.textContent = `${kmh} km/h`;

    if (player.boostTimer > 0) {
      this.elStatePill.textContent = this.i18n.t('boosted');
      this.elStatePill.className = 'hud-state-pill boosted';
    } else if (player.model.drinkTimer > 0) {
      this.elStatePill.textContent = this.i18n.t('drinking');
      this.elStatePill.className = 'hud-state-pill drinking';
    } else if (player.isExhausted) {
      this.elStatePill.textContent = this.i18n.t('exhausted');
      this.elStatePill.className = 'hud-state-pill exhausted';
    } else if (player.isSprinting) {
      this.elStatePill.textContent = this.i18n.t('sprinting');
      this.elStatePill.className = 'hud-state-pill sprinting';
    } else {
      this.elStatePill.textContent = this.i18n.t('running');
      this.elStatePill.className = 'hud-state-pill';
    }
  }
}
