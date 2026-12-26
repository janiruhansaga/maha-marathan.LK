import { RACE_CONFIG } from '../data/Constants.js';
import { formatTime } from '../utils/MathUtils.js';

/**
 * Complete Friends Multiplayer UI Suite:
 * - Friends Multiplayer Menu (CREATE ROOM / JOIN ROOM / ENTER ROOM CODE / BACK TO MAIN MENU)
 * - Create Room Screen (Username, Bib #, Laps 1/2/3/5/10, Optional AI Runners)
 * - Join Room Screen (Room Code, Username, Bib #, Inline Server Validation Errors)
 * - Waiting Lobby (6-Char Room Code, Copy Code, Share Invitation, Live Player List, Ready Status, Host Kick & Controls)
 * - In-Game Connection Pill, Reconnection Banner & Live Multiplayer Leaderboard
 * - Final Multiplayer Results Screen
 */
export class MultiplayerUI {
  constructor(rootEl, i18n, storage, callbacks) {
    this.root = rootEl;
    this.i18n = i18n;
    this.storage = storage;
    this.callbacks = callbacks;
    this.currentRoom = null;
    this.localPlayerId = null;

    this._buildScreens();
    this._bindEvents();
    this.refreshTranslations();
  }

  _buildScreens() {
    const s = this.storage.getSettings();
    const defaultName = s.username || '';
    const defaultBib = s.raceNumber || '01';
    const lapChipsHtml = RACE_CONFIG.AVAILABLE_LAPS.map(
      (n) => `<button type="button" class="lap-chip ${s.selectedLaps === n ? 'active' : ''}" data-mp-create-lap="${n}">${n}</button>`
    ).join('');

    // 1. Friends Multiplayer Hub Menu
    this.hubScreen = document.createElement('div');
    this.hubScreen.className = 'screen mp-screen hidden';
    this.hubScreen.innerHTML = `
      <div class="screen-bg" style="background-image:url('./assets/images/menu-bg.jpg')"></div>
      <div class="screen-scrim"></div>
      <div class="modal-card mp-card">
        <div class="mp-top-strip">
          <span class="mp-conn-pill disconnected" id="mp-hub-conn">● Offline</span>
        </div>
        <h2 class="modal-title mp-center-title" data-i18n="mpTitle">FRIENDS MULTIPLAYER</h2>
        <p class="mp-subtitle" data-i18n="mpSubtitle">Race live online in a private Sri Lankan Avurudu room (Up to 8 Friends)</p>

        <div class="mp-hub-actions">
          <button type="button" class="btn btn-primary btn-lg" id="mp-open-create" data-i18n="mpCreateRoom">CREATE ROOM</button>
          <button type="button" class="btn btn-secondary btn-lg" id="mp-open-join" data-i18n="mpJoinRoom">JOIN ROOM</button>
        </div>

        <div class="mp-quick-code-box">
          <label for="mp-quick-code-input" data-i18n="mpEnterCode">ENTER ROOM CODE</label>
          <div class="mp-quick-code-row">
            <input type="text" id="mp-quick-code-input" class="mp-code-input" maxlength="6" placeholder="ABC123" autocomplete="off" />
            <button type="button" class="btn btn-primary" id="mp-quick-go-btn" data-i18n="mpJoinRoom">JOIN ROOM</button>
          </div>
        </div>

        <div class="mp-footer-bar">
          <button type="button" class="btn btn-outline" id="mp-back-main" data-i18n="mpBackToMain">BACK TO MAIN MENU</button>
        </div>
      </div>
    `;

    // 2. Create Room Screen
    this.createScreen = document.createElement('div');
    this.createScreen.className = 'screen mp-screen hidden';
    this.createScreen.innerHTML = `
      <div class="screen-bg" style="background-image:url('./assets/images/menu-bg.jpg')"></div>
      <div class="screen-scrim"></div>
      <div class="modal-card mp-card">
        <h2 class="modal-title" data-i18n="mpCreateRoom">CREATE ROOM</h2>
        <div class="mp-error-banner hidden" id="mp-create-error"></div>

        <div class="mp-form">
          <div class="mp-field">
            <label for="mp-create-name" data-i18n="mpUsername">YOUR USERNAME</label>
            <input type="text" id="mp-create-name" class="mp-text-input" maxlength="16" value="${defaultName}" placeholder="e.g. Kasun" autocomplete="off" />
          </div>

          <div class="mp-field">
            <label for="mp-create-bib" data-i18n="raceNumberLabel">BIB NUMBER</label>
            <input type="text" id="mp-create-bib" class="mp-text-input" maxlength="6" value="${defaultBib}" placeholder="01, 99, 2026" autocomplete="off" />
          </div>

          <div class="mp-field">
            <label data-i18n="lapsLabel">MARATHON LAPS</label>
            <div class="lap-chips" id="mp-create-laps">${lapChipsHtml}</div>
          </div>

          <label class="mp-checkbox-row">
            <input type="checkbox" id="mp-create-ai" />
            <span data-i18n="mpIncludeAI">Include AI Village Runners</span>
          </label>
        </div>

        <div class="mp-btn-row">
          <button type="button" class="btn btn-outline" id="mp-create-back" data-i18n="back">BACK</button>
          <button type="button" class="btn btn-primary" id="mp-create-submit" data-i18n="mpCreateBtn">CREATE PRIVATE ROOM</button>
        </div>
      </div>
    `;

    // 3. Join Room Screen
    this.joinScreen = document.createElement('div');
    this.joinScreen.className = 'screen mp-screen hidden';
    this.joinScreen.innerHTML = `
      <div class="screen-bg" style="background-image:url('./assets/images/menu-bg.jpg')"></div>
      <div class="screen-scrim"></div>
      <div class="modal-card mp-card">
        <h2 class="modal-title" data-i18n="mpJoinRoom">JOIN ROOM</h2>
        <div class="mp-error-banner hidden" id="mp-join-error"></div>

        <div class="mp-form">
          <div class="mp-field">
            <label for="mp-join-code" data-i18n="mpRoomCode">ROOM CODE</label>
            <input type="text" id="mp-join-code" class="mp-code-input" maxlength="6" placeholder="ABC123" autocomplete="off" />
          </div>

          <div class="mp-field">
            <label for="mp-join-name" data-i18n="mpUsername">YOUR USERNAME</label>
            <input type="text" id="mp-join-name" class="mp-text-input" maxlength="16" value="${defaultName}" placeholder="e.g. Nimali" autocomplete="off" />
          </div>

          <div class="mp-field">
            <label for="mp-join-bib" data-i18n="raceNumberLabel">BIB NUMBER</label>
            <input type="text" id="mp-join-bib" class="mp-text-input" maxlength="6" value="${defaultBib}" placeholder="01, 99, 2026" autocomplete="off" />
          </div>
        </div>

        <div class="mp-btn-row">
          <button type="button" class="btn btn-outline" id="mp-join-back" data-i18n="back">BACK</button>
          <button type="button" class="btn btn-primary" id="mp-join-submit" data-i18n="mpJoinBtn">JOIN PRIVATE ROOM</button>
        </div>
      </div>
    `;

    // 4. Waiting Lobby Screen
    const lobbyLapChips = RACE_CONFIG.AVAILABLE_LAPS.map(
      (n) => `<button type="button" class="lap-chip" data-mp-lobby-lap="${n}">${n}</button>`
    ).join('');

    this.lobbyScreen = document.createElement('div');
    this.lobbyScreen.className = 'screen mp-screen hidden';
    this.lobbyScreen.innerHTML = `
      <div class="screen-bg" style="background-image:url('./assets/images/menu-bg.jpg')"></div>
      <div class="screen-scrim"></div>
      <div class="modal-card mp-lobby-card">
        <div class="mp-lobby-header">
          <div>
            <h2 class="modal-title" data-i18n="mpLobbyTitle">MULTIPLAYER LOBBY</h2>
            <p class="mp-lobby-meta" id="mp-lobby-host-meta"></p>
          </div>
          <span class="mp-conn-pill connected" id="mp-lobby-conn">● Connected</span>
        </div>

        <div class="mp-code-banner">
          <div class="mp-code-display">
            <span class="mp-code-kicker" data-i18n="mpRoomCode">ROOM CODE</span>
            <strong class="mp-code-value" id="mp-lobby-code">------</strong>
          </div>
          <div class="mp-code-actions">
            <button type="button" class="btn btn-secondary btn-sm" id="mp-copy-code-btn" data-i18n="mpCopyCode">COPY ROOM CODE</button>
            <button type="button" class="btn btn-primary btn-sm" id="mp-share-invite-btn" data-i18n="mpShareInvite">SHARE INVITATION</button>
          </div>
        </div>

        <div class="mp-error-banner hidden" id="mp-lobby-notice"></div>

        <div class="mp-lobby-controls" id="mp-host-settings-bar">
          <div class="mp-lobby-laps-wrap">
            <span class="mp-mini-label" data-i18n="lapsLabel">MARATHON LAPS</span>
            <div class="lap-chips" id="mp-lobby-laps">${lobbyLapChips}</div>
          </div>
          <label class="mp-checkbox-row mp-lobby-ai-toggle">
            <input type="checkbox" id="mp-lobby-ai-check" />
            <span data-i18n="mpIncludeAI">Include AI Village Runners</span>
          </label>
        </div>

        <div class="mp-players-header">
          <span data-i18n="mpPlayers">PLAYERS</span>
          <strong id="mp-player-count">1 / 8</strong>
        </div>
        <div class="mp-player-list" id="mp-player-list"></div>

        <p class="mp-ready-hint" id="mp-ready-hint"></p>

        <div class="mp-lobby-footer">
          <button type="button" class="btn btn-outline" id="mp-leave-room-btn" data-i18n="mpLeaveRoom">LEAVE ROOM</button>
          <button type="button" class="btn btn-secondary" id="mp-toggle-ready-btn" data-i18n="mpMarkReady">MARK READY</button>
          <button type="button" class="btn btn-primary hidden" id="mp-start-race-btn" data-i18n="mpStartRace">START MULTIPLAYER RACE</button>
        </div>
      </div>
    `;

    // 5. Final Multiplayer Results Screen
    this.resultsScreen = document.createElement('div');
    this.resultsScreen.className = 'screen mp-screen hidden';
    this.resultsScreen.innerHTML = `
      <div class="screen-bg" style="background-image:url('./assets/images/results-bg.jpg')"></div>
      <div class="screen-scrim"></div>
      <div class="modal-card results-card">
        <div class="results-banner">
          <h2 class="modal-title" data-i18n="raceComplete">RACE COMPLETE!</h2>
          <p class="results-laps-sub" id="mp-res-subtitle"></p>
        </div>
        <div class="standings-table" id="mp-res-standings"></div>
        <div class="results-actions">
          <button type="button" class="btn btn-primary hidden" id="mp-res-return-lobby" data-i18n="mpReturnLobby">RETURN TO LOBBY</button>
          <button type="button" class="btn btn-outline" id="mp-res-leave" data-i18n="mpLeaveRoom">LEAVE ROOM</button>
        </div>
      </div>
    `;

    // 6. In-Game Live Multiplayer HUD Overlay (Connection Pill, Reconnect Banner & Mini Leaderboard)
    this.inGameOverlay = document.createElement('div');
    this.inGameOverlay.className = 'mp-ingame-overlay hidden';
    this.inGameOverlay.innerHTML = `
      <div class="mp-ingame-conn" id="mp-ingame-conn">● Connected</div>
      <div class="mp-reconnect-banner hidden" id="mp-reconnect-banner">⚠ Reconnecting to server...</div>
      <div class="mp-live-board" id="mp-live-board">
        <div class="mp-board-title" data-i18n="mpLiveStandings">LIVE STANDINGS</div>
        <div class="mp-board-rows" id="mp-live-board-rows"></div>
      </div>
    `;

    this.root.append(
      this.hubScreen,
      this.createScreen,
      this.joinScreen,
      this.lobbyScreen,
      this.resultsScreen,
      this.inGameOverlay
    );

    this.selectedCreateLaps = s.selectedLaps || 1;
  }

  _bindEvents() {
    const click = () => this.callbacks.onUIClick?.();

    // Hub buttons
    this.hubScreen.querySelector('#mp-open-create').addEventListener('click', () => {
      click();
      this.showCreateScreen();
    });
    this.hubScreen.querySelector('#mp-open-join').addEventListener('click', () => {
      click();
      this.showJoinScreen('');
    });
    this.hubScreen.querySelector('#mp-quick-go-btn').addEventListener('click', () => {
      click();
      const code = this.hubScreen.querySelector('#mp-quick-code-input').value.trim().toUpperCase();
      this.showJoinScreen(code);
    });
    this.hubScreen.querySelector('#mp-back-main').addEventListener('click', () => {
      click();
      this.hideAll();
      this.callbacks.onBackToMain?.();
    });

    // Uppercase auto-format on code inputs
    for (const sel of ['#mp-quick-code-input', '#mp-join-code']) {
      const inp = this.root.querySelector(sel);
      inp.addEventListener('input', () => {
        inp.value = inp.value.replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 6);
      });
    }

    // Create screen
    this.createScreen.querySelectorAll('[data-mp-create-lap]').forEach((chip) => {
      chip.addEventListener('click', () => {
        click();
        this.selectedCreateLaps = Number(chip.dataset.mpCreateLap);
        this.createScreen.querySelectorAll('[data-mp-create-lap]').forEach((c) => {
          c.classList.toggle('active', Number(c.dataset.mpCreateLap) === this.selectedCreateLaps);
        });
      });
    });

    this.createScreen.querySelector('#mp-create-back').addEventListener('click', () => {
      click();
      this.showHub();
    });
    this.createScreen.querySelector('#mp-create-submit').addEventListener('click', () => {
      click();
      const username = this.createScreen.querySelector('#mp-create-name').value.trim();
      const bib = this.createScreen.querySelector('#mp-create-bib').value.trim() || '01';
      const includeAI = this.createScreen.querySelector('#mp-create-ai').checked;
      this.setCreateError('');
      this.callbacks.onCreateRoom?.({
        username,
        bib,
        laps: this.selectedCreateLaps,
        includeAI
      });
    });

    // Join screen
    this.joinScreen.querySelector('#mp-join-back').addEventListener('click', () => {
      click();
      this.showHub();
    });
    this.joinScreen.querySelector('#mp-join-submit').addEventListener('click', () => {
      click();
      const roomCode = this.joinScreen.querySelector('#mp-join-code').value.trim().toUpperCase();
      const username = this.joinScreen.querySelector('#mp-join-name').value.trim();
      const bib = this.joinScreen.querySelector('#mp-join-bib').value.trim() || '01';
      this.setJoinError('');
      this.callbacks.onJoinRoom?.({ roomCode, username, bib });
    });

    // Lobby controls
    this.lobbyScreen.querySelector('#mp-copy-code-btn').addEventListener('click', async () => {
      click();
      const code = this.currentRoom?.code || '';
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
      } catch {}
      const btn = this.lobbyScreen.querySelector('#mp-copy-code-btn');
      btn.textContent = this.i18n.t('mpCopied');
      setTimeout(() => {
        btn.textContent = this.i18n.t('mpCopyCode');
      }, 1800);
    });

    this.lobbyScreen.querySelector('#mp-share-invite-btn').addEventListener('click', async () => {
      click();
      const code = this.currentRoom?.code || '';
      if (!code) return;
      const url = `${window.location.origin}${window.location.pathname}?room=${code}`;
      const inviteText = `Join my Maha Marathan Tharagaya Avurudu race! Room Code: ${code} — ${url}`;
      const btn = this.lobbyScreen.querySelector('#mp-share-invite-btn');
      if (navigator.share) {
        try {
          await navigator.share({ title: 'Maha Marathan Tharagaya', text: inviteText, url });
          return;
        } catch {}
      }
      try {
        await navigator.clipboard.writeText(inviteText);
      } catch {}
      btn.textContent = this.i18n.t('mpInviteCopied');
      setTimeout(() => {
        btn.textContent = this.i18n.t('mpShareInvite');
      }, 2200);
    });

    this.lobbyScreen.querySelectorAll('[data-mp-lobby-lap]').forEach((chip) => {
      chip.addEventListener('click', () => {
        click();
        this.callbacks.onUpdateSettings?.({ laps: Number(chip.dataset.mpLobbyLap) });
      });
    });

    this.lobbyScreen.querySelector('#mp-lobby-ai-check').addEventListener('change', (e) => {
      this.callbacks.onUpdateSettings?.({ includeAI: e.target.checked });
    });

    this.lobbyScreen.querySelector('#mp-toggle-ready-btn').addEventListener('click', () => {
      click();
      const me = this.currentRoom?.players?.find((p) => p.playerId === this.localPlayerId);
      this.callbacks.onToggleReady?.(!(me?.ready));
    });

    this.lobbyScreen.querySelector('#mp-start-race-btn').addEventListener('click', () => {
      click();
      this.callbacks.onStartMultiplayerRace?.();
    });

    this.lobbyScreen.querySelector('#mp-leave-room-btn').addEventListener('click', () => {
      click();
      this.callbacks.onLeaveRoom?.();
    });

    // Results screen buttons
    this.resultsScreen.querySelector('#mp-res-return-lobby').addEventListener('click', () => {
      click();
      this.callbacks.onReturnToLobby?.();
    });
    this.resultsScreen.querySelector('#mp-res-leave').addEventListener('click', () => {
      click();
      this.callbacks.onLeaveRoom?.();
    });
  }

  hideAll() {
    this.hubScreen.classList.add('hidden');
    this.createScreen.classList.add('hidden');
    this.joinScreen.classList.add('hidden');
    this.lobbyScreen.classList.add('hidden');
    this.resultsScreen.classList.add('hidden');
    this.inGameOverlay.classList.add('hidden');
  }

  showHub() {
    this.hideAll();
    this.hubScreen.classList.remove('hidden');
  }

  showCreateScreen() {
    const s = this.storage.getSettings();
    this.createScreen.querySelector('#mp-create-bib').value = s.raceNumber || '01';
    if (s.username) this.createScreen.querySelector('#mp-create-name').value = s.username;
    this.setCreateError('');
    this.hideAll();
    this.createScreen.classList.remove('hidden');
  }

  showJoinScreen(prefillCode = '') {
    const s = this.storage.getSettings();
    this.joinScreen.querySelector('#mp-join-bib').value = s.raceNumber || '01';
    if (s.username) this.joinScreen.querySelector('#mp-join-name').value = s.username;
    if (prefillCode) this.joinScreen.querySelector('#mp-join-code').value = prefillCode;
    this.setJoinError('');
    this.hideAll();
    this.joinScreen.classList.remove('hidden');
  }

  setCreateError(msg) {
    const el = this.createScreen.querySelector('#mp-create-error');
    el.textContent = msg || '';
    el.classList.toggle('hidden', !msg);
  }

  setJoinError(msg) {
    const el = this.joinScreen.querySelector('#mp-join-error');
    el.textContent = msg || '';
    el.classList.toggle('hidden', !msg);
  }

  showLobbyNotice(msg) {
    const el = this.lobbyScreen.querySelector('#mp-lobby-notice');
    el.textContent = msg || '';
    el.classList.toggle('hidden', !msg);
  }

  showLobby(room, localPlayerId) {
    this.hideAll();
    this.lobbyScreen.classList.remove('hidden');
    this.updateLobby(room, localPlayerId);
  }

  updateLobby(room, localPlayerId) {
    if (!room) return;
    this.currentRoom = room;
    this.localPlayerId = localPlayerId;

    const isHost = room.hostId === localPlayerId;
    const hostPlayer = room.players.find((p) => p.playerId === room.hostId);
    const me = room.players.find((p) => p.playerId === localPlayerId);

    this.lobbyScreen.querySelector('#mp-lobby-code').textContent = room.code;
    this.lobbyScreen.querySelector('#mp-lobby-host-meta').textContent =
      `${this.i18n.t('mpHost')}: ${hostPlayer ? hostPlayer.username : '---'} • ${room.laps} ${this.i18n.t(room.laps === 1 ? 'lapSingular' : 'lapPlural')} (${room.totalDistance}m)`;
    this.lobbyScreen.querySelector('#mp-player-count').textContent = `${room.players.length} / ${room.maxPlayers}`;

    // Host-only lap & AI settings
    const hostBar = this.lobbyScreen.querySelector('#mp-host-settings-bar');
    hostBar.classList.toggle('readonly-bar', !isHost);
    this.lobbyScreen.querySelectorAll('[data-mp-lobby-lap]').forEach((chip) => {
      const val = Number(chip.dataset.mpLobbyLap);
      chip.classList.toggle('active', val === room.laps);
      chip.disabled = !isHost;
    });
    const aiCheck = this.lobbyScreen.querySelector('#mp-lobby-ai-check');
    aiCheck.checked = Boolean(room.includeAI);
    aiCheck.disabled = !isHost;

    // Player list
    const listEl = this.lobbyScreen.querySelector('#mp-player-list');
    listEl.innerHTML = room.players
      .map((p) => {
        const isMe = p.playerId === localPlayerId;
        const statusCls = p.ready ? 'ready' : 'not-ready';
        const statusTxt = p.ready ? this.i18n.t('mpReady') : this.i18n.t('mpNotReady');
        const kickBtn = isHost && !isMe
          ? `<button type="button" class="btn-kick" data-kick-id="${p.playerId}">${this.i18n.t('mpRemove')}</button>`
          : '';
        return `
          <div class="mp-player-row ${isMe ? 'is-me' : ''} ${!p.connected ? 'is-offline' : ''}">
            <span class="mp-dot ${p.connected ? 'online' : 'offline'}"></span>
            <span class="mp-bib-tag">#${p.bib}</span>
            <span class="mp-p-name">
              ${p.username}
              ${p.isHost ? `<span class="mp-host-crown">👑 ${this.i18n.t('mpHost')}</span>` : ''}
            </span>
            <span class="mp-ready-pill ${statusCls}">${statusTxt}</span>
            ${kickBtn}
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-kick-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onKickPlayer?.(btn.dataset.kickId);
      });
    });

    // Ready button
    const readyBtn = this.lobbyScreen.querySelector('#mp-toggle-ready-btn');
    readyBtn.textContent = me?.ready ? this.i18n.t('mpCancelReady') : this.i18n.t('mpMarkReady');
    readyBtn.classList.toggle('btn-ready-active', Boolean(me?.ready));

    // Host Start button (enabled ONLY when all connected players are READY!)
    const startBtn = this.lobbyScreen.querySelector('#mp-start-race-btn');
    const hintEl = this.lobbyScreen.querySelector('#mp-ready-hint');
    startBtn.classList.toggle('hidden', !isHost);
    startBtn.disabled = !room.allReady;

    if (isHost) {
      hintEl.textContent = room.allReady ? '' : this.i18n.t('mpWaitingReady');
    } else {
      hintEl.textContent = this.i18n.t('mpWaitingHost');
    }
  }

  showInGame(show) {
    if (show) {
      this.hubScreen.classList.add('hidden');
      this.createScreen.classList.add('hidden');
      this.joinScreen.classList.add('hidden');
      this.lobbyScreen.classList.add('hidden');
      this.resultsScreen.classList.add('hidden');
    }
    this.inGameOverlay.classList.toggle('hidden', !show);
  }

  updateLiveLeaderboard(standings) {
    const rowsEl = this.inGameOverlay.querySelector('#mp-live-board-rows');
    if (!rowsEl) return;
    rowsEl.innerHTML = standings
      .slice(0, 8)
      .map((s) => {
        const right = s.finished
          ? formatTime(s.finishTime)
          : `L${s.lap} · ${Math.round(s.distance)}m`;
        return `
          <div class="mp-board-row ${s.isPlayer ? 'is-me' : ''}">
            <span class="mp-b-rank">${s.rank}.</span>
            <span class="mp-b-name">#${s.profile.bib} ${s.profile.nameEn}</span>
            <span class="mp-b-meta">${right}</span>
          </div>
        `;
      })
      .join('');
  }

  showMultiplayerResults(room, standings, isHost) {
    this.hideAll();
    this.resultsScreen.classList.remove('hidden');

    const lapLabel = room.laps === 1 ? this.i18n.t('lapSingular') : this.i18n.t('lapPlural');
    this.resultsScreen.querySelector('#mp-res-subtitle').textContent =
      `Room ${room.code} • ${room.laps} ${lapLabel} (${room.totalDistance}m)`;

    this.updateMultiplayerResults(standings);
    this.resultsScreen.querySelector('#mp-res-return-lobby').classList.toggle('hidden', !isHost);
  }

  updateMultiplayerResults(standings) {
    const list = this.resultsScreen.querySelector('#mp-res-standings');
    if (!list) return;
    list.innerHTML = standings
      .map((s) => {
        const status = s.finished
          ? formatTime(s.finishTime)
          : `${Math.round(s.distance)}m (${this.i18n.t('lap')} ${s.lap})`;
        return `
          <div class="standing-row ${s.isPlayer ? 'is-player' : ''}">
            <span class="st-rank">${this.i18n.ordinal(s.rank)}</span>
            <span class="st-bib">#${s.profile.bib}</span>
            <span class="st-name">${s.profile.nameEn}</span>
            <span class="st-time">${status}</span>
          </div>
        `;
      })
      .join('');
  }

  updateConnectionStatus(state, pingMs) {
    let label = this.i18n.t('mpDisconnected');
    if (state === 'connected') {
      label = `${this.i18n.t('mpConnected')}${pingMs != null ? ` (${pingMs}ms)` : ''}`;
    } else if (state === 'connecting') {
      label = this.i18n.t('mpConnecting');
    } else if (state === 'reconnecting') {
      label = this.i18n.t('mpReconnecting');
    }

    for (const id of ['#mp-hub-conn', '#mp-lobby-conn', '#mp-ingame-conn']) {
      const el = this.root.querySelector(id);
      if (!el) continue;
      el.textContent = `● ${label}`;
      el.className = `mp-conn-pill ${state}`;
      if (id === '#mp-ingame-conn') el.classList.add('mp-ingame-conn');
    }

    const banner = this.inGameOverlay.querySelector('#mp-reconnect-banner');
    if (banner) {
      banner.textContent = `⚠ ${this.i18n.t('mpReconnecting')}`;
      banner.classList.toggle('hidden', state !== 'reconnecting');
    }
  }

  refreshTranslations() {
    this.root.querySelectorAll('.mp-screen [data-i18n], .mp-ingame-overlay [data-i18n]').forEach((el) => {
      el.textContent = this.i18n.t(el.dataset.i18n);
    });
    if (this.currentRoom) {
      this.updateLobby(this.currentRoom, this.localPlayerId);
    }
  }
}
