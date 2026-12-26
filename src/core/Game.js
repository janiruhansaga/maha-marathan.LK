import * as THREE from 'three';
import { StorageManager } from '../data/StorageManager.js';
import { createI18n } from '../data/i18n.js';
import { GraphicsManager } from './GraphicsManager.js';
import { AssetLoader } from './AssetLoader.js';
import { SriLankanWorld } from '../world/SriLankanWorld.js';
import { InputManager } from '../controls/InputManager.js';
import { TouchControls } from '../controls/TouchControls.js';
import { PlayerController } from '../player/PlayerController.js';
import { AIManager } from '../ai/AIManager.js';
import { ObstacleManager } from '../race/ObstacleManager.js';
import { StationManager } from '../race/StationManager.js';
import { RaceManager } from '../race/RaceManager.js';
import { ThirdPersonCamera } from '../camera/ThirdPersonCamera.js';
import { AudioManager } from '../audio/AudioManager.js';
import { UIManager } from '../ui/UIManager.js';
import { MultiplayerClient } from '../network/MultiplayerClient.js';
import { RemotePlayerManager } from '../multiplayer/RemotePlayerManager.js';
import { MultiplayerUI } from '../ui/MultiplayerUI.js';
import { RACE_CONFIG } from '../data/Constants.js';

export class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.uiRoot = document.getElementById('ui-root');

    this.storage = new StorageManager();
    this.settings = this.storage.getSettings();
    this.i18n = createI18n(this.settings.language);
    this.i18n.setLang(this.settings.language);

    this.audio = new AudioManager(this.settings);
    this.input = new InputManager();
    this.graphics = new GraphicsManager(this.canvas, this.settings.graphics);
    this.scene = new THREE.Scene();

    this.isMultiplayer = false;
    this.mpClient = new MultiplayerClient();

    this.ui = new UIManager(this.uiRoot, this.i18n, this.storage, {
      onUIClick: () => {
        this.audio.unlock();
        this.audio.playUIClick();
      },
      onStartRace: () => this.startSinglePlayerRace(),
      onOpenMultiplayer: () => this.openMultiplayerMenu(),
      onPause: () => this.togglePause(),
      onResume: () => this.resumeRace(),
      onRestart: () => (this.isMultiplayer ? this.leaveMultiplayerRoom() : this.startSinglePlayerRace()),
      onMainMenu: () => (this.isMultiplayer ? this.leaveMultiplayerRoom() : this.returnToMainMenu()),
      onCycleCamera: () => this.cycleCameraPreset(),
      onToggleCameraMode: () => this.toggleCameraMode(),
      onInteract: () => this.input.queueTouchInteract(),
      onUseGlucose: () => this.input.queueTouchGlucose(),
      onLanguageChange: (lang) => this.setLanguage(lang),
      onGraphicsChange: (quality) => this.setGraphicsQuality(quality),
      onCameraPresetChange: (preset) => this.setCameraPreset(preset),
      onAudioChange: (vols) => this.setAudioVolumes(vols),
      onRaceNumberChange: (num) => this.setRaceNumber(num),
      onLapsChange: (laps) => this.setSelectedLaps(laps)
    });

    this.mpUI = new MultiplayerUI(this.uiRoot, this.i18n, this.storage, {
      onUIClick: () => {
        this.audio.unlock();
        this.audio.playUIClick();
      },
      onBackToMain: () => this.returnToMainMenu(),
      onCreateRoom: (opts) => this._handleCreateRoom(opts),
      onJoinRoom: (opts) => this._handleJoinRoom(opts),
      onToggleReady: (ready) => this.mpClient.setReady(ready),
      onUpdateSettings: (partial) => this.mpClient.updateSettings(partial),
      onKickPlayer: (targetId) => this.mpClient.kickPlayer(targetId),
      onStartMultiplayerRace: () => this._handleHostStartRace(),
      onReturnToLobby: () => this.mpClient.returnToLobby(),
      onLeaveRoom: () => this.leaveMultiplayerRoom()
    });

    this.touchControls = new TouchControls(this.uiRoot, this.input, this.i18n);

    this.lastTime = 0;
    this.elapsedTime = 0;
    this.rafId = null;
    this._resultsRefreshAccum = 0;
    this._mpHudAccum = 0;
    this._mpPauseOpen = false;

    this._onResize = this._onResize.bind(this);
    this._loop = this._loop.bind(this);
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);

    const unlockOnce = () => {
      this.audio.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    window.addEventListener('keydown', unlockOnce);

    this._bindMultiplayerEvents();
  }

  async init() {
    this.assetLoader = new AssetLoader(this.graphics.getMaxAnisotropy());
    const textures = await this.assetLoader.loadAll((progress) => {
      this.ui.setLoadingProgress(progress);
    });

    const preset = this.graphics.getPreset();
    this.world = new SriLankanWorld(this.scene, textures, preset);
    this.obstacles = new ObstacleManager(this.world.track, textures, preset.shadows);
    this.scene.add(this.obstacles.group);

    this.stations = new StationManager(this.world.track, preset.shadows);
    this.scene.add(this.stations.group);

    this.player = new PlayerController(
      this.world.track,
      this.input,
      this.audio,
      preset.shadows,
      this.settings.raceNumber
    );
    this.scene.add(this.player.mesh);

    this.aiManager = new AIManager(this.world.track, preset.shadows);
    this.scene.add(this.aiManager.group);

    this.remotePlayers = new RemotePlayerManager(this.world.track, false);
    this.scene.add(this.remotePlayers.group);

    this.cameraRig = new ThirdPersonCamera(
      this.world.track,
      this.settings.cameraPreset,
      this.settings.cameraMode
    );
    this.scene.add(this.cameraRig.camera);
    this._onResize();

    this.race = new RaceManager(
      this.world.track,
      this.player,
      this.aiManager,
      this.obstacles,
      this.stations,
      this.audio,
      this.storage
    );
    this.race.setTotalLaps(this.settings.selectedLaps);

    this.race.onCountdownTick = (val) => this.ui.hud.showCountdown(val);
    this.race.onCheckpoint = (dist, zone) => this.ui.hud.showCheckpoint(dist, zone);
    this.race.onLapComplete = (currentLap, totalLaps) => this.ui.hud.showLapBanner(currentLap, totalLaps);
    this.race.onPlayerFinish = (summary) => {
      if (this.isMultiplayer) return;
      this.touchControls.setVisible(false);
      this.ui.hud.setInteractionPrompt(null);
      setTimeout(() => {
        if (this.race.state === 'finished' && !this.isMultiplayer) {
          this.ui.showResults(summary, this.race.getStandings());
        }
      }, 1350);
    };

    this.race.resetToMenu();
    this.ui.hideLoading();
    this.ui.showMainMenu();

    // Support direct room invitation links (?room=ABCDEF) OR seamless tab reconnect!
    const urlParams = new URLSearchParams(window.location.search);
    const inviteCode = urlParams.get('room');
    const savedSession = this.mpClient.getSavedRoomSession();
    if (inviteCode && inviteCode.trim().length === 6) {
      this.openMultiplayerMenu();
      this.mpUI.showJoinScreen(inviteCode.trim().toUpperCase());
    } else if (savedSession?.roomCode) {
      this.mpClient.connect();
      this._handleJoinRoom(savedSession, true);
    }

    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this._loop);
  }

  // ==================== MULTIPLAYER NETWORK HANDLERS ====================
  _bindMultiplayerEvents() {
    this.mpClient.on('connection', ({ state, pingMs }) => {
      this.mpUI.updateConnectionStatus(state, pingMs);
    });

    this.mpClient.on('roomUpdated', (room) => {
      if (!this.remotePlayers) return;
      this.remotePlayers.syncRoomPlayers(room, this.mpClient.playerId);

      if (room.state === 'lobby') {
        this._mpPauseOpen = false;
        this.ui.showPause(false);
        this.ui.hud.setVisible(false);
        this.ui.hud.setInteractionPrompt(null);
        this.touchControls.setVisible(false);
        this.mpUI.showInGame(false);
        this.race.resetToMenu();
        this.mpUI.showLobby(room, this.mpClient.playerId);
      } else {
        this.mpUI.updateLobby(room, this.mpClient.playerId);
      }
    });

    this.mpClient.on('kicked', (data) => {
      this.isMultiplayer = false;
      this.remotePlayers.clear();
      this.aiManager.group.visible = true;
      this.touchControls.setVisible(false);
      this.ui.hud.setVisible(false);
      this.mpUI.showHub();
      this.ui.hud.showToast('MULTIPLAYER', data?.message || 'Removed from room by host.', 3000);
    });

    this.mpClient.on('roomLost', (data) => {
      this.isMultiplayer = false;
      this.remotePlayers.clear();
      this.aiManager.group.visible = true;
      this.touchControls.setVisible(false);
      this.ui.hud.setVisible(false);
      this.mpUI.showHub();
      this.mpUI.setJoinError(data?.message || 'Room expired.');
    });

    this.mpClient.on('notice', (notice) => {
      if (notice.type === 'disconnected') {
        this.ui.hud.showToast('MULTIPLAYER', `${notice.username} disconnected${notice.hostTransferred ? ' (Host transferred)' : ''}`, 2400);
      } else if (notice.type === 'reconnected') {
        this.ui.hud.showToast('MULTIPLAYER', `${notice.username} reconnected!`, 2200);
      }
    });

    this.mpClient.on('raceCountdown', ({ room, countdownMs }) => {
      this.isMultiplayer = true;
      this._mpPauseOpen = false;
      this.remotePlayers.syncRoomPlayers(room, this.mpClient.playerId);

      const me = room.players.find((p) => p.playerId === this.mpClient.playerId);
      if (me) {
        this.player.setBibNumber(me.bib);
        this.player.profile.nameEn = me.username;
        this.player.profile.nameSi = me.username;
      }

      this.aiManager.group.visible = Boolean(room.includeAI);
      this.race.startMultiplayerCountdown({
        laps: room.laps,
        includeAI: room.includeAI,
        countdownMs,
        startLane: me?.laneOffset ?? 0
      });

      this.cameraRig.resetForRaceStart(this.player);
      this.ui.hud.hideCountdown();
      this.ui.hud.setInteractionPrompt(null);
      this.ui.showGameplay();
      this.mpUI.showInGame(true);
      this.touchControls.setVisible(true);
    });

    this.mpClient.on('raceGo', () => {
      if (!this.isMultiplayer) return;
      this.race.forceMultiplayerGo(0);
    });

    this.mpClient.on('raceSnapshot', (snapshot) => {
      if (!this.isMultiplayer) return;
      this.remotePlayers.applySnapshot(snapshot, this.mpClient.playerId);

      // Keep local authoritative time & finished leaderboard in sync
      if (this.race.state === 'racing' && snapshot.elapsed > 0) {
        this.race.raceTime = snapshot.elapsed;
      }
      if (this.player.finished && this.mpClient.room) {
        this.mpUI.updateMultiplayerResults(this._getCombinedMultiplayerStandings());
      }
    });

    this.mpClient.on('playerEvent', (ev) => {
      if (!this.isMultiplayer) return;
      this.remotePlayers.handlePlayerEvent(ev, this.mpClient.playerId);
    });

    this.mpClient.on('playerFinished', (ev) => {
      if (!this.isMultiplayer) return;
      if (ev.playerId === this.mpClient.playerId && !this.player.finished) {
        this.player.finished = true;
        this.player.finishTime = ev.finishTime;
        this.player.finishRank = ev.rank;
        this.race.state = 'finished';
        this.audio.playFinishFanfare(ev.rank === 1);
        this.audio.playCrowdCheer(1.0);
        this.touchControls.setVisible(false);
        this.ui.hud.setInteractionPrompt(null);
        this.mpUI.showInGame(false);

        setTimeout(() => {
          if (this.isMultiplayer && this.mpClient.room) {
            this.mpUI.showMultiplayerResults(
              this.mpClient.room,
              this._getCombinedMultiplayerStandings(),
              this.mpClient.isHost
            );
          }
        }, 1250);
      }
    });

    this.mpClient.on('reconnected', (res) => {
      this._restoreMultiplayerStateAfterRejoin(res);
    });
  }

  _restoreMultiplayerStateAfterRejoin(res) {
    if (!res?.ok || !res.room) return;
    this.isMultiplayer = true;
    const room = res.room;
    this.remotePlayers.syncRoomPlayers(room, this.mpClient.playerId);
    this.aiManager.group.visible = Boolean(room.includeAI);

    if (room.state === 'lobby') {
      this.ui.menuScreen.classList.add('hidden');
      this.mpUI.showLobby(room, this.mpClient.playerId);
    } else if (room.state === 'racing' && res.snapshot) {
      this.race.multiplayerMode = true;
      this.race.includeAI = Boolean(room.includeAI);
      this.race.setTotalLaps(room.laps);
      this.race.state = 'racing';
      this.race.raceTime = res.snapshot.elapsed || 0;

      const mySnap = res.snapshot.players.find((p) => p.id === this.mpClient.playerId);
      if (mySnap) {
        this.player.distance = mySnap.d;
        this.player.lateral = mySnap.lat;
        this.player.stamina = mySnap.st;
        this.player.hydration = mySnap.hyd;
        this.player.glucoseUses = mySnap.g;
        this.race.playerCompletedLaps = Math.max(0, (mySnap.lap || 1) - 1);
        this.player.finished = Boolean(mySnap.fin);
        this.player.finishTime = mySnap.ft;
      }
      this.remotePlayers.applySnapshot(res.snapshot, this.mpClient.playerId);
      this.ui.showGameplay();
      this.mpUI.showInGame(true);
      this.touchControls.setVisible(true);
      this.ui.hud.showToast('MULTIPLAYER', 'Reconnected to live race!', 2200);
    }
  }

  openMultiplayerMenu() {
    this.audio.unlock();
    this.mpClient.connect();
    this.ui.menuScreen.classList.add('hidden');
    this.mpUI.showHub();
  }

  async _handleCreateRoom({ username, bib, laps, includeAI }) {
    this.storage.updateSettings({ username, raceNumber: bib, selectedLaps: laps });
    this.settings = this.storage.getSettings();
    this.player.setBibNumber(this.settings.raceNumber);

    const res = await this.mpClient.createRoom({
      username: username || `Runner_${this.settings.raceNumber}`,
      bib: this.settings.raceNumber,
      laps,
      includeAI
    });

    if (!res.ok) {
      this.mpUI.setCreateError(res.message || 'Could not create room.');
      return;
    }

    this.isMultiplayer = true;
    this.remotePlayers.syncRoomPlayers(res.room, this.mpClient.playerId);
    this.mpUI.showLobby(res.room, this.mpClient.playerId);
  }

  async _handleJoinRoom({ roomCode, username, bib }, silent = false) {
    if (username) this.storage.updateSettings({ username });
    if (bib) this.storage.updateSettings({ raceNumber: bib });
    this.settings = this.storage.getSettings();
    this.player.setBibNumber(this.settings.raceNumber);

    const res = await this.mpClient.joinRoom({
      roomCode,
      username: username || this.settings.username || `Runner_${this.settings.raceNumber}`,
      bib: this.settings.raceNumber
    });

    if (!res.ok) {
      if (!silent) this.mpUI.setJoinError(res.message || 'Failed to join room.');
      else this.mpClient._clearSavedRoom();
      return;
    }

    this.isMultiplayer = true;
    if (res.reconnected && res.room.state !== 'lobby') {
      this._restoreMultiplayerStateAfterRejoin(res);
    } else {
      this.ui.menuScreen.classList.add('hidden');
      this.remotePlayers.syncRoomPlayers(res.room, this.mpClient.playerId);
      this.mpUI.showLobby(res.room, this.mpClient.playerId);
    }
  }

  async _handleHostStartRace() {
    const res = await this.mpClient.startRace();
    if (!res.ok) {
      this.mpUI.showLobbyNotice(res.message || 'Cannot start race yet.');
      setTimeout(() => this.mpUI.showLobbyNotice(''), 2500);
    }
  }

  async leaveMultiplayerRoom() {
    await this.mpClient.leaveRoom();
    this.isMultiplayer = false;
    this._mpPauseOpen = false;
    this.remotePlayers.clear();
    this.aiManager.group.visible = true;
    this.mpUI.hideAll();
    this.returnToMainMenu();
  }

  _getCombinedMultiplayerStandings() {
    const entries = [
      {
        isPlayer: true,
        profile: this.player.profile,
        distance: Math.max(0, Math.min(this.race.totalDistance, this.player.distance)),
        lap: this.race.currentLap,
        finished: this.player.finished,
        finishTime: this.player.finishTime
      },
      ...this.remotePlayers.getRunners().map((r) => ({
        isPlayer: false,
        profile: r.profile,
        distance: Math.max(0, Math.min(this.race.totalDistance, r.distance)),
        lap: r.lap,
        finished: r.finished,
        finishTime: r.finishTime
      }))
    ];

    if (this.race.includeAI) {
      for (const ai of this.aiManager.runners) {
        entries.push({
          isPlayer: false,
          profile: ai.profile,
          distance: Math.max(0, Math.min(this.race.totalDistance, ai.distance)),
          lap: Math.min(this.race.totalLaps, Math.floor(Math.max(0, ai.distance) / RACE_CONFIG.LAP_DISTANCE) + 1),
          finished: ai.finished,
          finishTime: ai.finishTime
        });
      }
    }

    entries.sort((a, b) => {
      if (a.finished && b.finished) return (a.finishTime ?? 9999) - (b.finishTime ?? 9999);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.distance - a.distance;
    });

    return entries.map((e, idx) => ({ ...e, rank: idx + 1 }));
  }

  // ==================== SINGLE-PLAYER & SHARED LIFECYCLE ====================
  startSinglePlayerRace() {
    this.audio.unlock();
    this.isMultiplayer = false;
    this._mpPauseOpen = false;
    this.mpUI.hideAll();
    this.remotePlayers.clear();
    this.aiManager.group.visible = true;
    this.player.profile.nameEn = 'You';
    this.player.profile.nameSi = 'ඔබ';
    this.player.setBibNumber(this.settings.raceNumber);

    this.race.startRace(this.settings.selectedLaps);
    this.cameraRig.resetForRaceStart(this.player);
    this.ui.hud.hideCountdown();
    this.ui.hud.setInteractionPrompt(null);
    this.ui.showGameplay();
    this.touchControls.setVisible(true);
  }

  togglePause() {
    if (this.isMultiplayer) {
      // In online multiplayer, open options overlay without freezing the live race!
      this._mpPauseOpen = !this._mpPauseOpen;
      this.ui.showPause(this._mpPauseOpen);
      this.touchControls.setVisible(!this._mpPauseOpen);
      return;
    }

    if (this.race.state === 'paused') {
      this.resumeRace();
    } else if (this.race.pause()) {
      this.ui.showPause(true);
      this.touchControls.setVisible(false);
    }
  }

  resumeRace() {
    if (this.isMultiplayer) {
      this._mpPauseOpen = false;
      this.ui.showPause(false);
      this.touchControls.setVisible(true);
      return;
    }
    if (this.race.resume()) {
      this.ui.showPause(false);
      this.touchControls.setVisible(true);
      this.lastTime = performance.now();
    }
  }

  returnToMainMenu() {
    this.race.resetToMenu();
    this.ui.hud.hideCountdown();
    this.ui.hud.setInteractionPrompt(null);
    this.touchControls.setVisible(false);
    this.mpUI.hideAll();
    this.ui.showMainMenu();
  }

  toggleCameraMode() {
    if (!this.cameraRig) return;
    const mode = this.cameraRig.toggleMode();
    this.settings = this.storage.updateSettings({ cameraMode: mode });
  }

  cycleCameraPreset() {
    if (!this.cameraRig) return;
    const next = this.cameraRig.cyclePreset();
    this.settings = this.storage.updateSettings({ cameraPreset: next });
  }

  setCameraPreset(preset) {
    this.settings = this.storage.updateSettings({ cameraPreset: preset });
    if (this.cameraRig) this.cameraRig.setPreset(preset);
  }

  setRaceNumber(num) {
    this.settings = this.storage.updateSettings({ raceNumber: num });
    if (this.player) this.player.setBibNumber(this.settings.raceNumber);
  }

  setSelectedLaps(laps) {
    this.settings = this.storage.updateSettings({ selectedLaps: laps });
    if (this.race) this.race.setTotalLaps(this.settings.selectedLaps);
  }

  setLanguage(lang) {
    this.i18n.setLang(lang);
    this.settings = this.storage.updateSettings({ language: lang });
    this.ui.refreshTranslations();
    this.mpUI.refreshTranslations();
    this.touchControls.updateLabels();
  }

  setGraphicsQuality(quality) {
    this.settings = this.storage.updateSettings({ graphics: quality });
    this.graphics.applyPreset(quality, this.scene, this.world?.sunLight);
    if (this.world) this.world.rebuildProps(this.graphics.getPreset());
  }

  setAudioVolumes(vols) {
    this.settings = this.storage.updateSettings(vols);
    this.audio.setVolumes(this.settings);
  }

  _onResize() {
    this.graphics.resize(window.innerWidth, window.innerHeight, this.cameraRig?.camera);
    if (this.race && (this.race.state === 'racing' || this.race.state === 'countdown') && !this._mpPauseOpen) {
      this.touchControls.setVisible(true);
    }
  }

  _handleStationsAndItems() {
    const currentLap = this.race.currentLap;
    const { nearbyWaterStation, nearbyGlucoseStation } = this.stations.update(
      this.elapsedTime,
      this.player,
      currentLap
    );

    const wantsInteract = this.input.consumeInteract();
    const wantsGlucose = this.input.consumeGlucose();

    let promptType = null;
    if (this.race.state === 'racing' && !this.player.finished) {
      const roadHalf = this.world.track.getRoadHalfWidth(this.player.distance);
      const lapD = this.world.track.wrapDistance(this.player.distance);

      // 1. Water Station (Independent per player in Multiplayer & Singleplayer!)
      if (nearbyWaterStation) {
        promptType = 'water';
        const closeEdgePass =
          Math.abs(this.player.lateral) >= roadHalf - 1.55 &&
          Math.abs(lapD - nearbyWaterStation.d) < 2.2;

        if (wantsInteract || closeEdgePass) {
          if (this.stations.collectWater(nearbyWaterStation, currentLap)) {
            this.player.collectAndDrinkWater();
            this.ui.hud.showToast('💧 ' + this.i18n.t('drinking'), this.i18n.t('waterCollectedMsg'), 1800);
            promptType = null;
            if (this.isMultiplayer) {
              this.mpClient.collectWater(nearbyWaterStation.index).then((res) => {
                if (res?.ok) {
                  this.player.stamina = res.stamina;
                  this.player.hydration = res.hydration;
                }
              });
            }
          }
        }
      }
      // 2. Glucose Station (Independent per player, STRICTLY 2 Uses!)
      else if (nearbyGlucoseStation) {
        promptType = 'glucose';
        const onTableSide =
          nearbyGlucoseStation.side * this.player.lateral >= roadHalf - 1.65 &&
          Math.abs(lapD - nearbyGlucoseStation.d) < 2.3;

        if (wantsInteract || onTableSide) {
          if (this.stations.collectGlucose(nearbyGlucoseStation, currentLap)) {
            this.player.pickupGlucosePack();
            this.ui.hud.showToast('⚡ ' + this.i18n.t('glucose'), this.i18n.t('glucoseCollectedMsg'), 2200);
            promptType = null;
            if (this.isMultiplayer) {
              this.mpClient.collectGlucose(nearbyGlucoseStation.index).then((res) => {
                if (res?.ok) this.player.glucoseUses = res.glucoseUses;
              });
            }
          }
        }
      }

      // 3. Consume Glucose (Strictly 2 -> 1 -> 0 Empty, Server-Validated in Multiplayer!)
      if (wantsGlucose) {
        const res = this.player.useGlucose();
        if (res.used) {
          const msg = res.remaining > 0
            ? this.i18n.t('glucoseUsedMsg').replace('{left}', String(res.remaining))
            : this.i18n.t('glucoseDepletedMsg');
          this.ui.hud.showToast('⚡ ' + this.i18n.t('boosted'), msg, 2000);
          if (this.isMultiplayer) {
            this.mpClient.useGlucose().then((srv) => {
              if (srv?.ok) {
                this.player.glucoseUses = srv.glucoseUses;
                this.player.stamina = srv.stamina;
              } else if (srv && srv.glucoseUses !== undefined) {
                this.player.glucoseUses = srv.glucoseUses;
              }
            });
          }
        } else if (res.reason === 'empty') {
          this.audio.playUIClick();
        }
      }
    }

    this.ui.hud.setInteractionPrompt(promptType);
    this.touchControls.updateContext(promptType, this.player.glucoseUses);
  }

  _loop(now) {
    this.rafId = requestAnimationFrame(this._loop);

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.input.consumePause()) {
      if (this.ui.isSubModalOpen()) {
        this.ui.closeSubModal();
      } else if (this.race.state === 'racing' || this.race.state === 'countdown' || this.race.state === 'paused') {
        this.togglePause();
      }
    }
    if (this.input.consumeCameraCycle()) this.cycleCameraPreset();
    if (this.input.consumeCameraModeToggle()) {
      if (this.race.state === 'racing' || this.race.state === 'countdown') {
        this.toggleCameraMode();
      }
    }

    const simulationPaused = !this.isMultiplayer && this.race.state === 'paused';

    if (!simulationPaused) {
      this.elapsedTime += dt;

      this.race.update(dt);
      this.player.update(dt, this.race.state);

      if (this.race.state === 'racing') {
        this.obstacles.resolveCollisions(this.player);
        if (this.player.justStumbled) this.cameraRig.addShake(0.32, 0.35);
        else if (this.player.justLanded) this.cameraRig.addShake(0.1, 0.14);
      }

      this._handleStationsAndItems();

      if (!this.isMultiplayer || this.race.includeAI) {
        this.aiManager.update(dt, this.race.state, this.obstacles, this.player, this.race.totalDistance);
      }
      if (this.isMultiplayer) {
        this.remotePlayers.update(dt);

        // Stream compact local player state to server at ~15 Hz
        if (this.race.state === 'racing' || this.race.state === 'finished') {
          this.mpClient.sendPlayerState({
            d: this.player.distance,
            lat: this.player.lateral,
            y: this.player.heightAboveGround,
            yaw: this.player.model.group.rotation.y,
            spd: this.player.speed,
            anim: this.player.model.state,
            st: this.player.stamina,
            hyd: this.player.hydration
          });
        }
      }

      this.obstacles.update(this.elapsedTime);

      const nearbySpectators = this.world.update(this.player.worldPos, dt);
      if (this.race.state === 'racing') {
        this.audio.updateCrowdProximity(nearbySpectators, dt);
      }

      this.cameraRig.update(dt, this.player, this.race.state, this.race.getCountdownProgress());

      if (this.race.state === 'racing' || this.race.state === 'countdown') {
        const standings = this.isMultiplayer
          ? this._getCombinedMultiplayerStandings()
          : this.race.getStandings();

        this.ui.hud.update(this.player, this.race, this.world.track, this.cameraRig.mode, standings);

        if (this.isMultiplayer) {
          this._mpHudAccum += dt;
          if (this._mpHudAccum >= 0.25) {
            this._mpHudAccum = 0;
            this.mpUI.updateLiveLeaderboard(standings);
          }
        }
      } else if (this.race.state === 'finished' && !this.isMultiplayer) {
        this._resultsRefreshAccum += dt;
        if (this._resultsRefreshAccum >= 0.4) {
          this._resultsRefreshAccum = 0;
          this.ui.updateResultsStandings(this.race.getStandings());
        }
      }
    }

    this.graphics.renderer.render(this.scene, this.cameraRig.camera);
  }
}
