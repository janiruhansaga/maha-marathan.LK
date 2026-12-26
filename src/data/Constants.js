export const RACE_CONFIG = {
  LAP_DISTANCE: 1000, // Exact 1000m closed Sri Lankan village marathon circuit
  AVAILABLE_LAPS: [1, 2, 3, 5, 10],
  WATER_STATION_INTERVAL: 250, // Water stations every ~250m (250, 500, 750, 978)
  WATER_STATION_DISTANCES: [250, 500, 750, 978],
  GLUCOSE_STATION_DISTANCES: [180, 420, 670, 880],
  CHECKPOINT_INTERVAL: 250,

  ROAD_HALF_WIDTH: 4.8,
  PLAYER_MAX_LATERAL: 4.1,
  COUNTDOWN_SECONDS: 3,

  // Player physics
  BASE_RUN_SPEED: 11.0,
  WALK_SPEED: 5.8,
  SPRINT_SPEED: 15.6,
  GLUCOSE_BOOST_SPEED: 3.2,
  GLUCOSE_BOOST_DURATION: 3.8,
  LATERAL_SPEED: 7.6,
  GRAVITY: -26.0,
  JUMP_VELOCITY: 10.6,

  // Stamina & Hydration system (balanced so sprinting & stations matter)
  MAX_STAMINA: 100,
  MAX_HYDRATION: 100,
  SPRINT_DRAIN_RATE: 24.0,          // Fast stamina drain while sprinting
  RUN_HYDRATION_DRAIN: 1.55,        // Gradual hydration loss while running
  SPRINT_HYDRATION_DRAIN: 2.8,      // Faster hydration loss while sprinting
  RUN_STAMINA_DRAIN_DEHYDRATED: 3.2,// Running while dehydrated gradually drains stamina
  RUN_STAMINA_DRAIN_NORMAL: 0.9,    // Continuous steady running slowly wears stamina above 65%
  RUN_STAMINA_RECOVER_LOW: 5.0,     // Steady jogging recovers stamina gently when hydrated & below 65%
  WALK_STAMINA_REGEN: 18.0,         // Walking / easing off recovers stamina reliably
  IDLE_STAMINA_REGEN: 24.0,
  EXHAUSTED_THRESHOLD: 20,

  // Water & Glucose replenishment
  WATER_STAMINA_RESTORE: 26,
  WATER_HYDRATION_RESTORE: 42,
  GLUCOSE_MAX_USES: 2,              // STRICTLY 2 uses per glucose pack
  GLUCOSE_STAMINA_RESTORE: 38,
  GLUCOSE_HYDRATION_RESTORE: 12,
  GLUCOSE_USE_COOLDOWN: 1.1,

  // Penalties
  MUD_SLOW_FACTOR: 0.58,
  PUDDLE_SLOW_FACTOR: 0.74,
  STUMBLE_DURATION: 0.62,
  STUMBLE_SPEED_FACTOR: 0.40
};

export const ZONES = [
  { id: 'starting_village', start: 0,   end: 130,  nameEn: 'Starting Village',         nameSi: 'ආරම්භක ගම්මානය' },
  { id: 'village_main',     start: 130, end: 260,  nameEn: 'Village Main Road',        nameSi: 'ගමේ ප්‍රධාන මාර්ගය' },
  { id: 'paddy_road',       start: 260, end: 430,  nameEn: 'Paddy Field Road',         nameSi: 'වෙල්යාය මාර්ගය' },
  { id: 'coconut_grove',    start: 430, end: 575,  nameEn: 'Coconut Plantation',       nameSi: 'පොල් වත්ත' },
  { id: 'tropical_forest',  start: 575, end: 710,  nameEn: 'Tropical Forest Path',     nameSi: 'නිවර්තන වන මාර්ගය' },
  { id: 'festival_square',  start: 710, end: 855,  nameEn: 'Avurudu Festival Section', nameSi: 'අවුරුදු උත්සව කලාපය' },
  { id: 'final_road',       start: 855, end: 950,  nameEn: 'Final Marathon Road',      nameSi: 'අවසන් මැරතන් මාර්ගය' },
  { id: 'finish_line',      start: 950, end: 1000, nameEn: 'Village Finish Arena',     nameSi: 'අවසන් රේඛාව' }
];

export const AI_PROFILES = [
  {
    id: 'kasun',
    nameEn: 'Kasun Perera',
    nameSi: 'කසුන් පෙරේරා',
    bib: '02',
    shirtColor: 0xD9381E,
    shortsColor: 0x1F2937,
    skinTone: 0x9C6B49,
    headbandColor: 0xF5C518,
    baseSpeed: 10.75,
    sprintSpeed: 14.9,
    staminaEfficiency: 1.05,
    aggression: 0.78,
    lanePreference: -1.8,
    skill: 0.88
  },
  {
    id: 'nuwan',
    nameEn: 'Nuwan Silva',
    nameSi: 'නුවන් සිල්වා',
    bib: '03',
    shirtColor: 0x15803D,
    shortsColor: 0x111827,
    skinTone: 0x8D5B3C,
    headbandColor: 0xFFFFFF,
    baseSpeed: 10.55,
    sprintSpeed: 14.4,
    staminaEfficiency: 1.12,
    aggression: 0.62,
    lanePreference: 1.8,
    skill: 0.82
  },
  {
    id: 'dilshan',
    nameEn: 'Dilshan Bandara',
    nameSi: 'දිල්ෂාන් බණ්ඩාර',
    bib: '04',
    shirtColor: 0x1D4ED8,
    shortsColor: 0x1E293B,
    skinTone: 0xA87551,
    headbandColor: 0xFACC15,
    baseSpeed: 11.05,
    sprintSpeed: 15.1,
    staminaEfficiency: 0.96,
    aggression: 0.85,
    lanePreference: -0.6,
    skill: 0.92
  },
  {
    id: 'chamara',
    nameEn: 'Chamara Kumara',
    nameSi: 'චාමර කුමාර',
    bib: '05',
    shirtColor: 0xD97706,
    shortsColor: 0x292524,
    skinTone: 0x7D4F32,
    headbandColor: 0x7F1D1D,
    baseSpeed: 10.3,
    sprintSpeed: 14.2,
    staminaEfficiency: 1.15,
    aggression: 0.55,
    lanePreference: 0.8,
    skill: 0.76
  },
  {
    id: 'thilina',
    nameEn: 'Thilina Jayasinghe',
    nameSi: 'තිලිණ ජයසිංහ',
    bib: '06',
    shirtColor: 0x7E22CE,
    shortsColor: 0x18181B,
    skinTone: 0x996644,
    headbandColor: 0xFDE047,
    baseSpeed: 10.65,
    sprintSpeed: 14.7,
    staminaEfficiency: 1.0,
    aggression: 0.70,
    lanePreference: 2.6,
    skill: 0.84
  }
];

export const PLAYER_PROFILE = {
  id: 'player',
  nameEn: 'You',
  nameSi: 'ඔබ',
  bib: '01',
  shirtColor: 0xF5B700,
  accentColor: 0x6B0F1A,
  shortsColor: 0x4A0E1C,
  skinTone: 0x986745,
  headbandColor: 0x6B0F1A
};

export const GRAPHICS_PRESETS = {
  low: {
    labelEn: 'Low (GTX 650 / Older PC)',
    labelSi: 'අඩු (පැරණි පරිගණක)',
    pixelRatioCap: 1.0,
    shadows: false,
    shadowMapSize: 512,
    treeDensity: 0.55,
    grassCount: 220,
    spectatorDensity: 0.6,
    spectatorAnimDist: 45,
    fogNear: 45,
    fogFar: 170,
    antialias: false
  },
  medium: {
    labelEn: 'Medium (Balanced)',
    labelSi: 'මධ්‍යම (සමතුලිත)',
    pixelRatioCap: 1.4,
    shadows: true,
    shadowMapSize: 1024,
    treeDensity: 0.9,
    grassCount: 480,
    spectatorDensity: 0.85,
    spectatorAnimDist: 70,
    fogNear: 60,
    fogFar: 240,
    antialias: true
  },
  high: {
    labelEn: 'High (Rich Detail)',
    labelSi: 'ඉහළ (උසස් තත්ත්වය)',
    pixelRatioCap: 2.0,
    shadows: true,
    shadowMapSize: 2048,
    treeDensity: 1.25,
    grassCount: 820,
    spectatorDensity: 1.0,
    spectatorAnimDist: 105,
    fogNear: 78,
    fogFar: 320,
    antialias: true
  }
};
