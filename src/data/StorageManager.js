const STORAGE_KEY = 'maha_marathan_tharagaya_v1';

const DEFAULT_DATA = {
  settings: {
    language: 'en',
    graphics: 'medium',
    musicVolume: 0.45,
    sfxVolume: 0.75,
    ambientVolume: 0.5,
    cameraPreset: 1,       // 0: near, 1: normal, 2: far
    cameraMode: 'third',   // 'third' | 'first'
    raceNumber: '01',      // Custom player marathon bib number
    username: '',          // Preferred Friends Multiplayer username
    selectedLaps: 1        // 1, 2, 3, 5, or 10
  },
  stats: {
    bestTime: null,
    racesCompleted: 0,
    wins: 0,
    history: []
  }
};

export function sanitizeRaceNumber(raw) {
  const cleaned = String(raw ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 6);
  return cleaned.length > 0 ? cleaned : '01';
}

export class StorageManager {
  constructor() {
    this.data = this._load();
  }

  _load() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_DATA);
      const parsed = JSON.parse(raw);
      const mergedSettings = { ...DEFAULT_DATA.settings, ...(parsed.settings || {}) };
      mergedSettings.raceNumber = sanitizeRaceNumber(mergedSettings.raceNumber);
      if (![1, 2, 3, 5, 10].includes(Number(mergedSettings.selectedLaps))) {
        mergedSettings.selectedLaps = 1;
      }
      return {
        settings: mergedSettings,
        stats: {
          ...DEFAULT_DATA.stats,
          ...(parsed.stats || {}),
          history: Array.isArray(parsed.stats?.history) ? parsed.stats.history : []
        }
      };
    } catch {
      return structuredClone(DEFAULT_DATA);
    }
  }

  _save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota restrictions gracefully
    }
  }

  getSettings() {
    return { ...this.data.settings };
  }

  updateSettings(partial) {
    const next = { ...this.data.settings, ...partial };
    if (partial.raceNumber !== undefined) {
      next.raceNumber = sanitizeRaceNumber(partial.raceNumber);
    }
    this.data.settings = next;
    this._save();
    return this.getSettings();
  }

  getStats() {
    return {
      ...this.data.stats,
      history: [...this.data.stats.history]
    };
  }

  recordRaceResult({ position, time, laps = 1, raceNumber = '01', date = new Date().toISOString() }) {
    const stats = this.data.stats;
    stats.racesCompleted += 1;
    if (position === 1) stats.wins += 1;

    const sameLapTimes = stats.history.filter((h) => (h.laps || 1) === laps).map((h) => h.time);
    const prevBestForLaps = sameLapTimes.length ? Math.min(...sameLapTimes) : null;
    const isNewRecord = prevBestForLaps === null || time < prevBestForLaps;

    if (stats.bestTime === null || time < stats.bestTime) {
      stats.bestTime = time;
    }

    stats.history.push({ position, time, laps, raceNumber, date });
    stats.history.sort((a, b) => a.time - b.time);
    if (stats.history.length > 15) {
      stats.history = stats.history.slice(0, 15);
    }

    this._save();
    return { isNewRecord, bestTime: isNewRecord ? time : prevBestForLaps };
  }

  clearRecords() {
    this.data.stats = structuredClone(DEFAULT_DATA.stats);
    this._save();
  }
}
