import { HUD } from './HUD.js';
import { RACE_CONFIG } from '../data/Constants.js';
import { formatTime } from '../utils/MathUtils.js';

export class UIManager {
  constructor(rootEl, i18n, storage, callbacks) {
    this.root = rootEl;
    this.i18n = i18n;
    this.storage = storage;
    this.callbacks = callbacks;

    this.hud = new HUD(rootEl, i18n, {
      onPause: () => this.callbacks.onPause?.(),
      onCycleCamera: () => this.callbacks.onCycleCamera?.(),
      onToggleCameraMode: () => this.callbacks.onToggleCameraMode?.(),
      onInteract: () => this.callbacks.onInteract?.(),
      onUseGlucose: () => this.callbacks.onUseGlucose?.()
    });

    this._buildScreens();
    this._bindEvents();
    this.refreshTranslations();
  }

  _buildScreens() {
    const initSettings = this.storage.getSettings();

    // 1. Loading Screen
    this.loadingScreen = document.createElement('div');
    this.loadingScreen.className = 'screen loading-screen';
    this.loadingScreen.innerHTML = `
      <div class="screen-bg" style="background-image:url('./assets/images/menu-bg.jpg')"></div>
      <div class="screen-scrim"></div>
      <div class="loading-card">
        <img src="./assets/images/logo.jpg" alt="Maha Marathan Tharagaya Logo" class="brand-emblem" />
        <h1 class="brand-title-si">මහා මැරතන් තරගය</h1>
        <p class="brand-title-en">MAHA MARATHAN THARAGAYA</p>
        <div class="loading-bar-wrap">
          <div class="loading-bar-fill" id="loading-bar-fill"></div>
        </div>
        <p class="loading-text" id="loading-status" data-i18n="loadingAssets">Loading Avurudu World & Assets...</p>
      </div>
    `;

    // 2. Main Menu Screen (with Custom Race Number & Lap Selector right before Start Race!)
    const lapButtonsHtml = RACE_CONFIG.AVAILABLE_LAPS.map(
      (n) => `<button type="button" class="lap-chip ${initSettings.selectedLaps === n ? 'active' : ''}" data-lap-val="${n}">${n}</button>`
    ).join('');

    this.menuScreen = document.createElement('div');
    this.menuScreen.className = 'screen menu-screen hidden';
    this.menuScreen.innerHTML = `
      <div class="screen-bg" style="background-image:url('./assets/images/menu-bg.jpg')"></div>
      <div class="screen-scrim menu-scrim"></div>
      <div class="menu-layout">
        <div class="menu-header-bar">
          <div class="lang-switch">
            <button type="button" class="lang-btn" data-lang="si">සිංහල</button>
            <button type="button" class="lang-btn" data-lang="en">English</button>
          </div>
          <div class="best-badge" id="menu-best-badge"></div>
        </div>

        <div class="menu-hero">
          <img src="./assets/images/logo.jpg" alt="Avurudu Marathon Emblem" class="brand-emblem menu-emblem" />
          <h1 class="hero-title" data-i18n="gameTitle">MAHA MARATHAN THARAGAYA</h1>
          <p class="hero-subtitle" data-i18n="gameSubtitle">Sri Lankan Avurudu Village Marathon</p>
        </div>

        <div class="prerace-setup-card">
          <div class="setup-field">
            <label for="input-race-number" data-i18n="raceNumberLabel">BIB NUMBER</label>
            <div class="bib-input-wrap">
              <span class="bib-hash">#</span>
              <input
                type="text"
                id="input-race-number"
                class="bib-input"
                maxlength="6"
                value="${initSettings.raceNumber}"
                placeholder="01, 99, 2026"
                autocomplete="off"
              />
            </div>
          </div>

          <div class="setup-field setup-laps">
            <label data-i18n="lapsLabel">MARATHON LAPS</label>
            <div class="lap-chips" id="menu-lap-chips">
              ${lapButtonsHtml}
            </div>
          </div>
        </div>

        <div class="menu-actions">
          <div class="menu-primary-row">
            <button type="button" class="btn btn-primary btn-lg" id="btn-start-race" data-i18n="pressStart">START RACE</button>
            <button type="button" class="btn btn-multiplayer btn-lg" id="btn-friends-mp" data-i18n="friendsMultiplayer">FRIENDS MULTIPLAYER</button>
          </div>
          <div class="menu-grid">
            <button type="button" class="btn btn-secondary" id="btn-how-to-play" data-i18n="howToPlay">HOW TO PLAY</button>
            <button type="button" class="btn btn-secondary" id="btn-leaderboard" data-i18n="leaderboard">RECORDS</button>
            <button type="button" class="btn btn-secondary" id="btn-settings" data-i18n="settings">SETTINGS</button>
            <button type="button" class="btn btn-secondary" id="btn-credits" data-i18n="credits">CREDITS</button>
          </div>
        </div>
      </div>
    `;

    // 3. Pause Menu Screen
    this.pauseScreen = document.createElement('div');
    this.pauseScreen.className = 'screen modal-screen hidden';
    this.pauseScreen.innerHTML = `
      <div class="modal-card compact-card">
        <h2 class="modal-title" data-i18n="paused">RACE PAUSED</h2>
        <div class="modal-stack">
          <button type="button" class="btn btn-primary" id="btn-resume" data-i18n="resume">RESUME</button>
          <button type="button" class="btn btn-secondary" id="btn-restart-pause" data-i18n="restart">RESTART RACE</button>
          <button type="button" class="btn btn-secondary" id="btn-settings-pause" data-i18n="settings">SETTINGS</button>
          <button type="button" class="btn btn-outline" id="btn-mainmenu-pause" data-i18n="mainMenu">MAIN MENU</button>
        </div>
      </div>
    `;

    // 4. Results Screen
    this.resultsScreen = document.createElement('div');
    this.resultsScreen.className = 'screen results-screen hidden';
    this.resultsScreen.innerHTML = `
      <div class="screen-bg" style="background-image:url('./assets/images/results-bg.jpg')"></div>
      <div class="screen-scrim"></div>
      <div class="modal-card results-card">
        <div class="results-banner">
          <span class="record-tag hidden" id="res-new-record" data-i18n="newRecord">NEW VILLAGE RECORD!</span>
          <h2 class="modal-title" data-i18n="raceComplete">RACE COMPLETE!</h2>
          <p class="results-laps-sub" id="res-laps-sub"></p>
        </div>

        <div class="results-stats-grid">
          <div class="stat-box">
            <span class="stat-label" data-i18n="finalPosition">Final Position</span>
            <strong class="stat-value gold" id="res-pos-val">1st</strong>
          </div>
          <div class="stat-box">
            <span class="stat-label" data-i18n="completionTime">Completion Time</span>
            <strong class="stat-value" id="res-time-val">01:32.45</strong>
          </div>
          <div class="stat-box">
            <span class="stat-label" data-i18n="bestTime">Best Time</span>
            <strong class="stat-value" id="res-best-val">01:32.45</strong>
          </div>
        </div>

        <h3 class="section-heading" data-i18n="rankings">Marathon Standings</h3>
        <div class="standings-table" id="res-standings-list"></div>

        <div class="results-actions">
          <button type="button" class="btn btn-primary" id="btn-play-again" data-i18n="playAgain">PLAY AGAIN</button>
          <button type="button" class="btn btn-secondary" id="btn-results-menu" data-i18n="mainMenu">MAIN MENU</button>
        </div>
      </div>
    `;

    // 5. Sub-Modal (Settings / How to Play / Records / Credits)
    this.subModal = document.createElement('div');
    this.subModal.className = 'screen modal-screen submodal-screen hidden';
    this.subModal.innerHTML = `
      <div class="modal-card submodal-card">
        <div class="modal-header">
          <h2 class="modal-title" id="submodal-title"></h2>
          <button type="button" class="close-x" id="submodal-close" aria-label="Close">✕</button>
        </div>
        <div class="submodal-body" id="submodal-body"></div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" id="submodal-back" data-i18n="back">BACK</button>
        </div>
      </div>
    `;

    this.root.append(
      this.loadingScreen,
      this.menuScreen,
      this.pauseScreen,
      this.resultsScreen,
      this.subModal
    );
  }

  _bindEvents() {
    const click = () => this.callbacks.onUIClick?.();

    this.menuScreen.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        click();
        this.callbacks.onLanguageChange?.(btn.dataset.lang);
      });
    });

    // Live custom marathon race bib input
    const bibInput = this.menuScreen.querySelector('#input-race-number');
    bibInput.addEventListener('input', () => {
      const sanitized = bibInput.value.replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 6);
      if (bibInput.value !== sanitized) bibInput.value = sanitized;
      this.callbacks.onRaceNumberChange?.(sanitized || '01');
    });
    bibInput.addEventListener('blur', () => {
      if (!bibInput.value.trim()) {
        bibInput.value = '01';
        this.callbacks.onRaceNumberChange?.('01');
      }
    });

    // Customizable lap chips (1, 2, 3, 5, 10)
    this.menuScreen.querySelectorAll('.lap-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        click();
        const laps = Number(chip.dataset.lapVal);
        this.menuScreen.querySelectorAll('.lap-chip').forEach((c) => {
          c.classList.toggle('active', Number(c.dataset.lapVal) === laps);
        });
        this.callbacks.onLapsChange?.(laps);
      });
    });

    this.menuScreen.querySelector('#btn-start-race').addEventListener('click', () => {
      click();
      this.callbacks.onStartRace?.();
    });
    this.menuScreen.querySelector('#btn-friends-mp').addEventListener('click', () => {
      click();
      this.callbacks.onOpenMultiplayer?.();
    });
    this.menuScreen.querySelector('#btn-how-to-play').addEventListener('click', () => {
      click();
      this.openHowToPlay();
    });
    this.menuScreen.querySelector('#btn-leaderboard').addEventListener('click', () => {
      click();
      this.openLeaderboard();
    });
    this.menuScreen.querySelector('#btn-settings').addEventListener('click', () => {
      click();
      this.openSettings();
    });
    this.menuScreen.querySelector('#btn-credits').addEventListener('click', () => {
      click();
      this.openCredits();
    });

    this.pauseScreen.querySelector('#btn-resume').addEventListener('click', () => {
      click();
      this.callbacks.onResume?.();
    });
    this.pauseScreen.querySelector('#btn-restart-pause').addEventListener('click', () => {
      click();
      this.callbacks.onRestart?.();
    });
    this.pauseScreen.querySelector('#btn-settings-pause').addEventListener('click', () => {
      click();
      this.openSettings();
    });
    this.pauseScreen.querySelector('#btn-mainmenu-pause').addEventListener('click', () => {
      click();
      this.callbacks.onMainMenu?.();
    });

    this.resultsScreen.querySelector('#btn-play-again').addEventListener('click', () => {
      click();
      this.callbacks.onRestart?.();
    });
    this.resultsScreen.querySelector('#btn-results-menu').addEventListener('click', () => {
      click();
      this.callbacks.onMainMenu?.();
    });

    const closeSub = () => {
      click();
      this.subModal.classList.add('hidden');
    };
    this.subModal.querySelector('#submodal-close').addEventListener('click', closeSub);
    this.subModal.querySelector('#submodal-back').addEventListener('click', closeSub);
  }

  setLoadingProgress(ratio) {
    const bar = this.loadingScreen.querySelector('#loading-bar-fill');
    if (bar) bar.style.width = `${Math.round(ratio * 100)}%`;
  }

  hideLoading() {
    this.loadingScreen.classList.add('hidden');
  }

  showMainMenu() {
    this.menuScreen.classList.remove('hidden');
    this.pauseScreen.classList.add('hidden');
    this.resultsScreen.classList.add('hidden');
    this.subModal.classList.add('hidden');
    this.hud.setVisible(false);
    this._refreshBestBadge();
  }

  showGameplay() {
    this.menuScreen.classList.add('hidden');
    this.pauseScreen.classList.add('hidden');
    this.resultsScreen.classList.add('hidden');
    this.subModal.classList.add('hidden');
    this.hud.setVisible(true);
  }

  isSubModalOpen() {
    return !this.subModal.classList.contains('hidden');
  }

  closeSubModal() {
    this.subModal.classList.add('hidden');
  }

  showPause(show) {
    this.pauseScreen.classList.toggle('hidden', !show);
    if (!show) this.subModal.classList.add('hidden');
  }

  showResults(summary, standings) {
    this.hud.setVisible(false);
    this.pauseScreen.classList.add('hidden');
    this.resultsScreen.classList.remove('hidden');

    const lapLabel = summary.laps === 1 ? this.i18n.t('lapSingular') : this.i18n.t('lapPlural');
    this.resultsScreen.querySelector('#res-laps-sub').textContent = `${summary.laps} ${lapLabel} (${summary.laps * RACE_CONFIG.LAP_DISTANCE}m)`;
    this.resultsScreen.querySelector('#res-pos-val').textContent = this.i18n.ordinal(summary.position);
    this.resultsScreen.querySelector('#res-time-val').textContent = formatTime(summary.time);
    this.resultsScreen.querySelector('#res-best-val').textContent = formatTime(summary.bestTime);
    this.resultsScreen.querySelector('#res-new-record').classList.toggle('hidden', !summary.isNewRecord);

    this.updateResultsStandings(standings);
  }

  updateResultsStandings(standings) {
    const list = this.resultsScreen.querySelector('#res-standings-list');
    if (!list) return;
    list.innerHTML = standings
      .map((s) => {
        const baseName = this.i18n.lang === 'si' ? s.profile.nameSi : s.profile.nameEn;
        const status = s.finished
          ? formatTime(s.finishTime)
          : `${Math.round(s.distance)}m (${this.i18n.t('lap')} ${s.lap})`;
        return `
          <div class="standing-row ${s.isPlayer ? 'is-player' : ''}">
            <span class="st-rank">${this.i18n.ordinal(s.rank)}</span>
            <span class="st-bib">#${s.profile.bib}</span>
            <span class="st-name">${baseName}</span>
            <span class="st-time">${status}</span>
          </div>
        `;
      })
      .join('');
  }

  _refreshBestBadge() {
    const stats = this.storage.getStats();
    const badge = this.menuScreen.querySelector('#menu-best-badge');
    if (!badge) return;
    if (stats.bestTime != null) {
      badge.textContent = `🏆 ${this.i18n.t('bestTime')}: ${formatTime(stats.bestTime)}`;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }

  refreshTranslations() {
    const lang = this.i18n.lang;
    this.root.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = this.i18n.t(el.dataset.i18n);
    });
    this.menuScreen.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === lang);
    });
    this.hud.updateLabels();
    this._refreshBestBadge();
  }

  openSettings() {
    const s = this.storage.getSettings();
    this.subModal.querySelector('#submodal-title').textContent = this.i18n.t('settings');
    const body = this.subModal.querySelector('#submodal-body');

    body.innerHTML = `
      <div class="settings-form">
        <div class="setting-row">
          <label>${this.i18n.t('language')}</label>
          <div class="segmented">
            <button type="button" class="seg-btn ${s.language === 'si' ? 'active' : ''}" data-set-lang="si">සිංහල</button>
            <button type="button" class="seg-btn ${s.language === 'en' ? 'active' : ''}" data-set-lang="en">English</button>
          </div>
        </div>

        <div class="setting-row">
          <label>${this.i18n.t('graphicsQuality')}</label>
          <div class="segmented">
            <button type="button" class="seg-btn ${s.graphics === 'low' ? 'active' : ''}" data-set-gfx="low">${this.i18n.t('graphicsLow')}</button>
            <button type="button" class="seg-btn ${s.graphics === 'medium' ? 'active' : ''}" data-set-gfx="medium">${this.i18n.t('graphicsMedium')}</button>
            <button type="button" class="seg-btn ${s.graphics === 'high' ? 'active' : ''}" data-set-gfx="high">${this.i18n.t('graphicsHigh')}</button>
          </div>
        </div>

        <div class="setting-row">
          <label>${this.i18n.t('cameraDistance')}</label>
          <div class="segmented">
            <button type="button" class="seg-btn ${s.cameraPreset === 0 ? 'active' : ''}" data-set-cam="0">${this.i18n.t('camNear')}</button>
            <button type="button" class="seg-btn ${s.cameraPreset === 1 ? 'active' : ''}" data-set-cam="1">${this.i18n.t('camNormal')}</button>
            <button type="button" class="seg-btn ${s.cameraPreset === 2 ? 'active' : ''}" data-set-cam="2">${this.i18n.t('camFar')}</button>
          </div>
        </div>

        <div class="setting-row">
          <label>${this.i18n.t('musicVolume')} (<span id="val-music">${Math.round(s.musicVolume * 100)}%</span>)</label>
          <input type="range" id="rng-music" min="0" max="1" step="0.05" value="${s.musicVolume}" />
        </div>

        <div class="setting-row">
          <label>${this.i18n.t('sfxVolume')} (<span id="val-sfx">${Math.round(s.sfxVolume * 100)}%</span>)</label>
          <input type="range" id="rng-sfx" min="0" max="1" step="0.05" value="${s.sfxVolume}" />
        </div>

        <div class="setting-row">
          <label>${this.i18n.t('ambientVolume')} (<span id="val-amb">${Math.round(s.ambientVolume * 100)}%</span>)</label>
          <input type="range" id="rng-amb" min="0" max="1" step="0.05" value="${s.ambientVolume}" />
        </div>
      </div>
    `;

    body.querySelectorAll('[data-set-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onLanguageChange?.(btn.dataset.setLang);
        this.openSettings();
      });
    });

    body.querySelectorAll('[data-set-gfx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onGraphicsChange?.(btn.dataset.setGfx);
        this.openSettings();
      });
    });

    body.querySelectorAll('[data-set-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onCameraPresetChange?.(Number(btn.dataset.setCam));
        this.openSettings();
      });
    });

    const wireSlider = (id, labelId, key) => {
      const inp = body.querySelector(`#${id}`);
      const lbl = body.querySelector(`#${labelId}`);
      inp.addEventListener('input', () => {
        const val = parseFloat(inp.value);
        lbl.textContent = `${Math.round(val * 100)}%`;
        this.callbacks.onAudioChange?.({ [key]: val });
      });
    };
    wireSlider('rng-music', 'val-music', 'musicVolume');
    wireSlider('rng-sfx', 'val-sfx', 'sfxVolume');
    wireSlider('rng-amb', 'val-amb', 'ambientVolume');

    this.subModal.classList.remove('hidden');
  }

  openHowToPlay() {
    this.subModal.querySelector('#submodal-title').textContent = this.i18n.t('howToPlay');
    this.subModal.querySelector('#submodal-body').innerHTML = `
      <div class="info-section">
        <h3>⌨️ ${this.i18n.t('controlsDesktop')}</h3>
        <ul>
          <li>${this.i18n.t('ctrlMove')}</li>
          <li>${this.i18n.t('ctrlSprint')}</li>
          <li>${this.i18n.t('ctrlJump')}</li>
          <li>${this.i18n.t('ctrlCamera')}</li>
          <li>${this.i18n.t('ctrlItems')}</li>
        </ul>
      </div>
      <div class="info-section">
        <h3>📱 ${this.i18n.t('controlsMobile')}</h3>
        <p>${this.i18n.t('ctrlMobileDesc')}</p>
      </div>
      <div class="info-section">
        <h3>🌴 ${this.i18n.t('tipsTitle')}</h3>
        <ul>
          <li>${this.i18n.t('tip1')}</li>
          <li>${this.i18n.t('tip2')}</li>
          <li>${this.i18n.t('tip3')}</li>
          <li>${this.i18n.t('tip4')}</li>
        </ul>
      </div>
    `;
    this.subModal.classList.remove('hidden');
  }

  openLeaderboard() {
    const stats = this.storage.getStats();
    this.subModal.querySelector('#submodal-title').textContent = this.i18n.t('leaderboard');
    const body = this.subModal.querySelector('#submodal-body');

    const rowsHtml = stats.history.length
      ? stats.history
          .map(
            (r, idx) => `
          <div class="standing-row ${idx === 0 ? 'is-player' : ''}">
            <span class="st-rank">#${idx + 1}</span>
            <span class="st-bib">#${r.raceNumber || '01'}</span>
            <span class="st-name">${this.i18n.ordinal(r.position)} • ${r.laps || 1} ${this.i18n.t((r.laps || 1) === 1 ? 'lapSingular' : 'lapPlural')}</span>
            <span class="st-time">${formatTime(r.time)}</span>
          </div>`
          )
          .join('')
      : `<p class="empty-note">${this.i18n.t('noRecords')}</p>`;

    body.innerHTML = `
      <div class="records-summary">
        <span>${this.i18n.t('racesCompleted')}: <strong>${stats.racesCompleted}</strong></span>
        <span>${this.i18n.t('bestTime')}: <strong>${formatTime(stats.bestTime)}</strong></span>
      </div>
      <div class="standings-table">${rowsHtml}</div>
      <p class="local-notice">${this.i18n.t('localRecordsNotice')}</p>
      ${stats.history.length ? `<button type="button" class="btn btn-outline btn-sm" id="btn-clear-rec">${this.i18n.t('clearRecords')}</button>` : ''}
    `;

    const clearBtn = body.querySelector('#btn-clear-rec');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        this.storage.clearRecords();
        this._refreshBestBadge();
        this.openLeaderboard();
      });
    }

    this.subModal.classList.remove('hidden');
  }

  openCredits() {
    this.subModal.querySelector('#submodal-title').textContent = this.i18n.t('credits');
    this.subModal.querySelector('#submodal-body').innerHTML = `
      <div class="credits-box">
        <img src="./assets/images/logo.jpg" alt="Logo" class="credits-emblem" />
        <h3>${this.i18n.t('creditsTitle')}</h3>
        <p>${this.i18n.t('creditsDesc')}</p>
        <p class="credits-tech">${this.i18n.t('creditsTech')}</p>
        <p class="credits-wish">${this.i18n.t('creditsDedicated')}</p>
      </div>
    `;
    this.subModal.classList.remove('hidden');
  }
}
