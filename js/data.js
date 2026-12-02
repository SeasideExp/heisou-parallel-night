'use strict';

const APP_VERSION = 'Ver.0.26b';

/* ============================================================================
   1. CONSTANTS, ROUTE GEOMETRY & CONFIGURATION
   ============================================================================ */
const GAME_STATES = {
  TITLE: 'TITLE',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  RESULT: 'RESULT',
  GAMEOVER: 'GAMEOVER'
};

// 駅名は全て架空のものです
const ROUTE = {
  MIN_Z: 0,
  MAX_Z: 4000,
  END_GAME_Z: 3600,
  STATION_A: { start: 800, end: 1000, name: '明吉駅' },
  STATION_B: { start: 2100, end: 2300, name: '本澄白河駅' },
  STATION_C: { start: 3800, end: 4000, name: '武迫駅' },
  // Realistic ~400m block spacing including B-siding entry (1910m) + dummy blocks beyond C (3930..5130m)
  SIGNAL_POSITIONS: [230, 630, 1030, 1430, 1910, 2330, 2730, 3130, 3530, 3930, 4330, 4730, 5130]
};

const TRAIN_SPEC = {
  MAX_SPEED_KMH: 120,
  MAX_SPEED_MS: 120 / 3.6,
  START_SPEED_KMH: 100,
  RIVAL_CARS: 6,
  CAR_LEN: 20,
  CAR_GAP: 0.5,
  RIVAL_TOTAL_LEN: 6 * 20 + 5 * 0.5, // 122.5m (20m x 6両, 連結間0.5m)
  PREC_CARS: 8,
  PREC_TOTAL_LEN: 8 * 20 + 7 * 0.5   // 163.5m (20m x 8両, 連結間0.5m)
};

const DIFF_CONFIG = {
  novice: {
    code: 'NOVICE',
    jp: '初級',
    startPos: 550,
    hasPreceding: false,
    hasRushIn: false,
    parallelMult: 1.0,
    discomfortMult: 1.0,
    discomfortPenaltyMult: 45,
    cpBTDelta: 47.5,
    cpFinDelta: 46.5,
    launchText: '明吉駅進入まで、自動で進行します'
  },
  standard: {
    code: 'STANDARD',
    jp: '中級',
    startPos: 250,
    hasPreceding: true,
    hasRushIn: false,
    parallelMult: 1.5,
    discomfortMult: 1.2,
    discomfortPenaltyMult: 45,
    cpBTDelta: 52.0,
    cpFinDelta: 50.0,
    launchText: '各駅停車が先行しています'
  },
  expert: {
    code: 'EXPERT',
    jp: '上級',
    startPos: 0,
    hasPreceding: true,
    hasRushIn: true,
    parallelMult: 3.5,
    discomfortMult: 2.5,
    discomfortPenaltyMult: 65,
    cpBTDelta: 52.0,
    cpFinDelta: 50.0,
    launchText: 'すべて手動で運転してください'
  }
};

// Smooth cosine interpolation helper
function smoothStep(t) {
  const c = Math.max(0, Math.min(1, t));
  return 0.5 - 0.5 * Math.cos(Math.PI * c);
}

/**
 * Inner Track (Rival Track) horizontal offset X(z)
 * Default: +4.2m. Curves out to +6.8m around Station A island platform (Outer [Platform] Inner),
 * returns to +4.2m, then curves out to +9.6m around Station B island platform, then returns to +4.2m.
 */
function getInnerTrackX(z) {
  if (z <= 600) return 4.2;
  if (z < 780) return 4.2 + 2.6 * smoothStep((z - 600) / 180);
  if (z <= 1040) return 6.8;
  if (z < 1240) return 6.8 - 2.6 * smoothStep((z - 1040) / 200);
  if (z <= 1850) return 4.2;
  if (z < 2080) return 4.2 + 5.4 * smoothStep((z - 1850) / 230);
  if (z <= 2320) return 9.6;
  if (z < 2580) return 9.6 - 5.4 * smoothStep((z - 2320) / 260);
  return 4.2;
}

/**
 * Inner Track vertical elevation Y(z) relative to Outer Main (0m)
 * 2400m -> 3200m: dips down to -5.7m (1.5x steeper grade separation) and climbs back to 0m at 3200m.
 */
function getInnerTrackY(z) {
  if (z <= 2400 || z >= 3200) return 0;
  if (z < 2760) return -5.7 * smoothStep((z - 2400) / 360);
  if (z <= 2840) return -5.7;
  return -5.7 * (1 - smoothStep((z - 2840) / 360));
}

/**
 * Outer Siding (Station B待避線) horizontal offset X(z)
 * Branches from 0m at 1920m -> +3.8m at 2080m -> merges back to 0m at 2460m.
 */
function getOuterSidingX(z) {
  if (z <= 1920 || z >= 2460) return 0;
  if (z < 2080) return 3.8 * smoothStep((z - 1920) / 160);
  if (z <= 2320) return 3.8;
  return 3.8 * (1 - smoothStep((z - 2320) / 140));
}

/**
 * Downbound (下り線) mirrored quad-track corridor to the right of Up Inner Track:
 * Down Inner mirrors Up Inner (with matching 2400-3200m grade separation dip).
 * Down Outer mirrors Up Outer relative to Down Inner.
 */
function getDownInnerTrackX(z) {
  return getInnerTrackX(z) + 4.4;
}

function getDownInnerTrackY(z) {
  return getInnerTrackY(z);
}

function getDownOuterTrackX(z) {
  return getDownInnerTrackX(z) + getInnerTrackX(z);
}

function getDownOuterTrackY() {
  return 0;
}

/**
 * Unified acceleration/braking model inspired by standard commuter EMU notching curves
 * (Fig. 5 Powering: constant-torque -> field-weakening WF1/WF2/WF3 hyperbolic drop;
 *  Fig. 6 Braking: constant service braking -> high-speed 950V fade above 85 km/h).
 * Slightly exaggerated for responsive browser gameplay.
 */
function computeAccel(vMs, notch) {
  const kmh = vMs * 3.6;
  // Realistic EMU Davis running resistance (smooth coasting at 100 km/h)
  const drag = 0.018 + 0.00018 * vMs + 0.000016 * vMs * vMs;

  if (notch > 0) {
    // Powering notches P1-P4: distinct base torque & field-weakening knee speeds
    const baseA = [0, 0.42, 0.74, 1.04, 1.32][notch] || 0;
    const kneeKmh = [0, 32, 40, 48, 54][notch] || 40;
    let tractiveA = baseA;
    if (kmh > kneeKmh) {
      // Inverse-speed + weak-field curve drop (mimicking Fig. 5 P-series & WF1-WF3)
      const r = kneeKmh / Math.max(kneeKmh, kmh);
      tractiveA = baseA * Math.pow(r, 1.35);
    }
    // Soft balancing speed ceiling per notch (P1~78, P2~96, P3~110, P4~122)
    const balKmh = [0, 78, 96, 110, 123][notch] || 120;
    if (kmh > balKmh - 10) {
      const fade = Math.max(0, (balKmh - kmh) / 10);
      tractiveA *= fade;
    }
    return tractiveA - drag;
  }

  if (notch < 0) {
    // Braking notches B1-B5 (Fig. 6): linear service steps + high-speed fade above 85 km/h
    const brakeTable = [0, 0.28, 0.56, 0.86, 1.16, 1.48];
    const baseB = brakeTable[Math.min(5, -notch)] || 0;
    const highSpeedFade = kmh > 85 ? Math.max(0.76, 1 - 0.20 * ((kmh - 85) / 35)) : 1.0;
    return -(baseB * highSpeedFade + drag);
  }

  return -drag * 1.3;
}

/**
 * Simulate rival acceleration from 0 to targetKmh at P4 so Station A departure timing
 * aligns rival's nose with a player maintaining 100 km/h from startPos.
 */
function calcRivalAccelToCruise(targetKmh) {
  let v = 0;
  let d = 0;
  let t = 0;
  const dt = 0.02;
  const targetMs = targetKmh / 3.6;
  while (v < targetMs - 0.15 && t < 60) {
    const a = computeAccel(v, 4);
    if (a <= 0.01) break;
    v += a * dt;
    d += v * dt;
    t += dt;
  }
  return { tAcc: t, dAcc: d };
}

/* ============================================================================
   2. PROCEDURAL NIGHT SKYLINE & STARFIELD DATA
   ============================================================================ */
const SKY_STARS = [];
for (let i = 0; i < 65; i++) {
  SKY_STARS.push({
    u: (Math.sin(i * 127.1 + 11.3) * 43758.5453) % 1,
    v: (Math.sin(i * 311.7 + 5.7) * 23421.631) % 1,
    r: 0.7 + (i % 3) * 0.45,
    phase: i * 0.8
  });
}
SKY_STARS.forEach((s) => {
  s.u = Math.abs(s.u);
  s.v = Math.abs(s.v) * 0.72;
});

const SKYLINE_BUILDINGS = [];
{
  let cursor = -0.04;
  let idx = 0;
  while (cursor < 1.06) {
    const seed = Math.abs(Math.sin(idx * 78.233 + 1.9));
    const seed2 = Math.abs(Math.cos(idx * 41.17 + 3.1));
    const w = 0.018 + seed * 0.036;
    const h = 0.055 + seed2 * 0.19;
    const hasBeacon = h > 0.175 && idx % 3 === 0;
    const windows = [];
    const cols = Math.max(2, Math.floor(w * 140));
    const rows = Math.max(3, Math.floor(h * 75));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wSeed = Math.abs(Math.sin((idx * 31 + r * 17 + c * 13) * 19.7));
        if (wSeed > 0.62) {
          windows.push({
            rx: (c + 0.5) / cols,
            ry: (r + 0.5) / rows,
            warm: wSeed > 0.78
          });
        }
      }
    }
    SKYLINE_BUILDINGS.push({
      x: cursor,
      w,
      h,
      tone: 12 + Math.floor(seed * 14),
      hasBeacon,
      beaconPhase: idx * 1.1,
      windows
    });
    cursor += w * (0.78 + seed2 * 0.35);
    idx++;
  }
}

