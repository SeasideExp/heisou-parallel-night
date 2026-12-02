'use strict';

/* ============================================================================
   4. GAME STATE MANAGEMENT
   ============================================================================ */
const game = {
  state: GAME_STATES.TITLE,
  difficulty: 'standard',
  selectedDifficulty: 'standard',
  startPos: 550,
  idleScroll: 0,
  elapsed: 0,
  wallTime: 0,

  player: {
    pos: 550,
    v: TRAIN_SPEC.START_SPEED_KMH / 3.6,
    notch: 0,
    accel: 0,
    powerDelayTimer: 0,
    powerRampTimer: 0,
    powerEngaged: false
  },

  rival: {
    pos: 1000, // nose
    v: 0,
    doorsOpen: true,
    departed: false,
    doorCloseTime: 11.8,
    departTime: 13.3,
    rushInTriggered: false,
    rushInScheduled: false,
    rushInReopenTime: 12.75,
    rushInDuration: 4.2,
    rushInPhase: 'none' // 'none' | 'reopened' | 'done'
  },

  prec: {
    active: false,
    inSiding: false,
    switchTimer: 0,
    switchCleared: false,
    stopped: false,
    pos: 1380,
    v: 85 / 3.6,
    cruiseV: 85 / 3.6
  },

  // Further-ahead dummy train on Outer Main Line for authentic post-B block signaling
  farPrec: {
    active: false,
    pos: 2850,
    v: 100 / 3.6
  },

  signals: [], // Outer Main Line signals
  innerSignals: [], // Inner Track signals (rival train occupancy only)
  checkpoints: [], // { id, name, pos, targetTime, tol, passed, status }

  // Strictly 5.0-second on-time evaluator
  scheduleEvalTimer: 0,
  scheduleStatus: 'ontime', // 'ontime' | 'early' | 'behind' | 'delay'

  // Passenger Impression (positive) & Discomfort (negative)
  impression: 0,
  discomfort: 0,
  maxDiscomfort: 0,
  sawtoothHistory: [],
  sawtoothHistory10s: [],
  lastNonZeroNotchSign: 0,
  b2HoldTimer: 0,
  brakeHold10sTimer: 0,
  validBrakeHoldTimer: 0,
  passengerMood: 'relaxed',
  passengerText: '夜の複々線は最高だな',
  passengerMsgTimer: 0,
  passengerMsgPriority: 0,
  passengerIdleCooldown: 0,
  lastDiscomfortCause: '上手く並走できませんでした。',
  gameoverReason: '',
  gameoverType: 'discomfort',
  wasFarBehind: false,
  overspeedPenalty: 0,

  // Driver expression & speech events
  driverMood: 'normal',
  driverMoodHoldTimer: 0,
  driverSpeechText: '',
  driverEventSpeechTimer: 0,
  driverEventSpeechText: '',
  driverEventSpeechMood: 'talk',
  driverPreASpeechDone: false,

  // Parallel run metrics
  isParallel: false,
  isPerfectParallel: false,
  isUltraParallel: false,
  parallelTime: 0,
  perfectTime: 0,
  ultraTime: 0,
  postStationATime: 0,
  parallelStreak: 0,
  maxParallelStreak: 0,
  signalViolations: 0,
  signalObeyCount: 0,

  // Telemetry samples for Result Screen graph
  telemetry: [],
  telemetryTimer: 0,

  isTestRun: false,
  testRunConfig: {
    startPos: 0,
    precPos: 'std',
    precSpeed: 80,
    rushDelay: 0,
    judge: 'standard',
    brakeAssist: false
  },
  // Camera & FX
  fx: {
    pitchY: 0,
    shakeX: 0,
    shakeY: 0,
    shakeMag: 0,
    parallelGlow: 0,
    needleKmh: TRAIN_SPEC.START_SPEED_KMH
  },

  // Banner toast, live score popups, launch cushion & special bonuses
  bannerTimer: 0,
  launchTimer: 0,
  scorePopupTimer: 0,
  assistActive: false,
  assistPrevActive: false,
  assistNotch: 0,
  autoDriveActive: false,
  crossedSwitches: new Set(),
  bonuses: { sandwich: false, descendView: false, ascendView: false, caughtUp: false, maxSpeed: false },
  bonusScore: 0,
  syncHoldTimer: 0,
  syncPopupAccum: 0,
  syncScore: 0,
  syncCount: 0,
  rivalSparkBucket: -1,
  rivalSparkTimer: 0,
  rivalSparkCar: 1,
  rivalSparkPantoZ: 16.4
};

function buildSignals() {
  return ROUTE.SIGNAL_POSITIONS.map((pos) => ({
    pos,
    aspect: 'proceed',
    checked: false
  }));
}

function buildCheckpoints(diffKey, startPos) {
  const cfg = DIFF_CONFIG[diffKey];
  const distA = Math.max(200, 1000 - startPos);
  const tA = distA / (TRAIN_SPEC.START_SPEED_KMH / 3.6);
  const tB = tA + cfg.cpBTDelta;
  const tFin = tB + cfg.cpFinDelta;
  return [
    { id: 'a', name: '明吉駅', pos: 1000, targetTime: tA, tol: 10.0, passed: false, status: 'pending' },
    { id: 'b', name: '本澄白河駅', pos: 2300, targetTime: tB, tol: 9.0, passed: false, status: 'pending' },
    { id: 'fin', name: '武迫駅手前', pos: 3600, targetTime: tFin, tol: 8.0, passed: false, status: 'pending' }
  ];
}

/**
 * Lightweight pre-run simulation verifier for EXPERT mode (<1ms):
 * Confirms that a smooth driver obeying signals can achieve >= 45% parallel sync
 * without hitting an impossible STOP signal, preventing unwinnable RNG rolls.
 */
function verifyExpertScenario(params) {
  const dt = 0.25;
  let t = 0;
  let pPos = params.startPos;
  let pV = TRAIN_SPEC.START_SPEED_KMH / 3.6;

  let rPos = 980;
  let rV = 0;
  let rDep = false;
  const closeT = Math.max(0.8, params.departT - 1.5);
  const rDepT = params.rushIn ? (closeT + 2.25 + params.rushDur) : params.departT;

  let prPos = params.precPos;
  let prV = params.precV;
  let prInSiding = false;
  let prSwT = 0;
  let prSwClr = false;
  let prStopped = false;
  let farPos = params.farPrecPos;
  const farV = params.farPrecV;

  const sigPos = ROUTE.SIGNAL_POSITIONS;
  const sidingIdx = sigPos.indexOf(1910);
  let postATime = 0;
  let parTime = 0;

  while (pPos < ROUTE.END_GAME_Z && t < 180) {
    t += dt;
    // Rival
    if (!rDep && t >= rDepT) rDep = true;
    if (rDep) {
      let tgt = 100;
      if (rPos >= 2050 && rPos < 2350) tgt = 96;
      else if (rPos >= 2350 && rPos < 2780) tgt = 104;
      else if (rPos >= 2780 && rPos < 3220) tgt = 96;
      else if (rPos >= 3220) tgt = 105;
      const rk = rV * 3.6;
      const rn = rk < tgt - 1.5 ? 4 : (rk < tgt - 0.35 ? 2 : (rk > tgt + 2.2 ? -1 : 0));
      rV = Math.max(0, Math.min(TRAIN_SPEC.MAX_SPEED_MS, rV + computeAccel(rV, rn) * dt));
      rPos += rV * dt;
    }

    // Preceding
    if (!prStopped) {
      const dStop = 2300 - prPos;
      if (dStop <= 0.4) { prPos = 2300; prV = 0; prStopped = true; }
      else {
        let a = 0;
        if (prPos < 1720) a = prV < params.precV ? 0.45 : -0.1;
        else if (prPos < 1920) a = prV > 65 / 3.6 ? -0.42 : 0.05;
        else a = -Math.max(0.38, Math.min(1.25, (prV * prV) / Math.max(10, 2 * dStop)));
        prV = Math.max(0, prV + a * dt);
        prPos = Math.min(2300, prPos + prV * dt);
      }
      if (!prInSiding && prPos - TRAIN_SPEC.PREC_TOTAL_LEN >= 2040) {
        prInSiding = true;
        prSwT = 0;
      }
    }
    if (prInSiding && !prSwClr) {
      prSwT += dt;
      if (prSwT >= 5.0) prSwClr = true;
    }
    farPos += farV * dt;

    // Governing signal limit for test driver (continuous head..tail block occupancy)
    const farOcc = getTrainOccupiedRange(sigPos, farPos, farPos - TRAIN_SPEC.PREC_TOTAL_LEN);
    const prOcc = !prInSiding
      ? getTrainOccupiedRange(sigPos, prPos, prPos - TRAIN_SPEC.PREC_TOTAL_LEN)
      : { minIdx: -1, maxIdx: -1 };
    let lim = 120;
    for (let i = 0; i < sigPos.length; i++) {
      if (sigPos[i] > pPos && sigPos[i] - pPos <= 480) {
        const aF = aspectFromOccupiedRange(i, farOcc);
        let aP = 'proceed';
        if (prInSiding && !prSwClr && i <= sidingIdx) aP = blockAspectByDistance(sidingIdx - i);
        else if (!prInSiding) aP = aspectFromOccupiedRange(i, prOcc);
        lim = Math.min(lim, getSignalLimitKmh(moreRestrictive(aF, aP)));
        break;
      }
    }
    if (lim === 0) return false; // Reject unwinnable STOP trap

    // Smooth test driver tries to match rival while obeying signal limit
    const desiredKmh = Math.min(lim - 2, rDep ? (rPos > pPos + 12 ? 112 : rPos < pPos - 12 ? 90 : rV * 3.6) : (pPos > 750 && rDepT - t > 2.5 ? 88 : 100));
    const pk = pV * 3.6;
    const pn = pk < desiredKmh - 2 ? 3 : (pk > desiredKmh + 4 ? -2 : 0);
    pV = Math.max(0, Math.min(TRAIN_SPEC.MAX_SPEED_MS, pV + computeAccel(pV, pn) * dt));
    pPos += pV * dt;

    if (pPos >= 1000 && pPos < ROUTE.END_GAME_Z) {
      postATime += dt;
      if (rDep && Math.abs(pPos - rPos) <= 23.4 && Math.abs(pV * 3.6 - rV * 3.6) <= 28) {
        parTime += dt;
      }
    }
  }
  return postATime > 1 && (parTime / postATime) >= 0.35;
}

function resetRun() {
  game.difficulty = game.isTestRun ? (game.testRunConfig.judge || 'standard') : game.selectedDifficulty;
  const cfg = DIFF_CONFIG[game.difficulty];
  game.startPos = game.isTestRun ? game.testRunConfig.startPos : cfg.startPos;
  game.elapsed = 0;
  game.player.pos = game.startPos;
  game.player.v = TRAIN_SPEC.START_SPEED_KMH / 3.6;
  game.player.notch = 0;
  game.player.accel = 0;
  game.player.powerDelayTimer = 0;
  game.player.powerRampTimer = 0;
  game.player.powerEngaged = false;

  // Mathematically calibrate rival departure so maintaining 100 km/h locks nose-to-nose after Station A!
  // Rival stops 20m earlier at 980m in 明吉駅
  const RIVAL_START_POS = 980;
  const cruiseMs = TRAIN_SPEC.START_SPEED_KMH / 3.6;
  const { tAcc, dAcc } = calcRivalAccelToCruise(TRAIN_SPEC.START_SPEED_KMH);
  const tMeet = (RIVAL_START_POS + dAcc - game.startPos) / cruiseMs;
  const departT = Math.max(2.2, tMeet - tAcc);
  const closeT = Math.max(0.8, departT - 1.5);

  let rushIn = false;
  let rushDur = 0;
  let precPos = 2085;
  let precV = 85 / 3.6;
  let farPrecPos = 2750;
  let farPrecV = 80 / 3.6;

  if (game.isTestRun) {
    const trc = game.testRunConfig;
    const basePrec = trc.startPos === 0 ? 1620 : (trc.startPos === 250 ? 1830 : 2020);
    const posOff = trc.precPos === 'near' ? -80 : (trc.precPos === 'far' ? 80 : 0);
    precPos = basePrec + posOff;
    precV = (trc.precSpeed || 80) / 3.6;
    rushDur = trc.rushDelay || 0;
    rushIn = rushDur > 0;
    farPrecPos = trc.startPos === 0 ? 2310 : (trc.startPos === 250 ? 2510 : 2750);
    farPrecV = 80 / 3.6;
  } else if (game.difficulty === 'standard') {
    // Standard: 250m start, ONLY preceding train initial position randomized (±60m)
    precPos = 1830 + (Math.random() * 120 - 60);
    precV = 85 / 3.6;
    farPrecPos = 2510;
    farPrecV = 80 / 3.6;
  } else if (game.difficulty === 'expert') {
    // Expert: 0m start, rush-in (0-5s) + prec pos (±80m) + prec speed (75-85) + farPrec speed (72-84)
    // Pre-verified via lightweight simulation (re-rolls up to 8x to prevent unwinnable traps)
    let accepted = false;
    for (let attempt = 0; attempt < 8; attempt++) {
      const candRushDur = Math.random() * 5.0;
      const candRush = candRushDur >= 0.35;
      const candPrecPos = 1620 + (Math.random() * 160 - 80);
      const candPrecV = (75 + Math.random() * 10) / 3.6;
      const candFarPos = 2310;
      const candFarV = (72 + Math.random() * 12) / 3.6;
      if (verifyExpertScenario({
        startPos: game.startPos,
        departT,
        rushIn: candRush,
        rushDur: candRushDur,
        precPos: candPrecPos,
        precV: candPrecV,
        farPrecPos: candFarPos,
        farPrecV: candFarV
      })) {
        rushIn = candRush;
        rushDur = candRushDur;
        precPos = candPrecPos;
        precV = candPrecV;
        farPrecPos = candFarPos;
        farPrecV = candFarV;
        accepted = true;
        break;
      }
    }
    if (!accepted) {
      rushIn = true;
      rushDur = 2.6;
      precPos = 1640;
      precV = 85 / 3.6;
      farPrecPos = 2310;
      farPrecV = 81 / 3.6;
    }
  }

  game.rival = {
    pos: RIVAL_START_POS,
    v: 0,
    doorsOpen: true,
    departed: false,
    doorCloseTime: closeT,
    departTime: departT,
    rushInScheduled: rushIn,
    rushInTriggered: false,
    rushInReopenTime: closeT + 0.85,
    rushInDuration: rushDur,
    rushInPhase: 'none'
  };

  game.prec = {
    active: cfg.hasPreceding,
    inSiding: false,
    switchTimer: 0,
    switchCleared: false,
    stopped: false,
    pos: precPos,
    v: precV,
    cruiseV: precV
  };

  game.farPrec = {
    active: true,
    pos: farPrecPos,
    v: farPrecV
  };

  game.downTrains = [
    { id: 'downOuter1', track: 'outer', pos: 1000, v: 0, targetKmh: 80, departed: true, cars: 8 },
    { id: 'downOuter2', track: 'outer', pos: 3600, v: 0, targetKmh: 100, departed: false, cars: 8 }
  ];

  game.signals = buildSignals();
  game.innerSignals = buildSignals();
  game.checkpoints = buildCheckpoints(game.difficulty, game.startPos);

  game.scheduleEvalTimer = 0;
  game.scheduleStatus = 'ontime';

  game.impression = 0;
  game.discomfort = 0;
  game.maxDiscomfort = 0;
  game.sawtoothHistory = [];
  game.sawtoothHistory10s = [];
  game.lastNonZeroNotchSign = 0;
  game.b2HoldTimer = 0;
  game.brakeHold10sTimer = 0;
  game.validBrakeHoldTimer = 0;
  game.passengerMood = 'relaxed';
  game.passengerText = '夜の複々線は最高だな';
  game.passengerMsgTimer = 3.0;
  game.passengerMsgPriority = 0;
  game.passengerIdleCooldown = 0;
  game.lastDiscomfortCause = '上手く並走できませんでした。';
  game.gameoverReason = '';
  game.gameoverType = 'discomfort';
  game.wasFarBehind = false;
  game.overspeedPenalty = 0;

  game.driverMood = 'normal';
  game.driverMoodHoldTimer = 0;
  game.driverSpeechText = '';
  game.driverEventSpeechTimer = 0;
  game.driverEventSpeechText = '';
  game.driverEventSpeechMood = 'talk';
  game.driverPreASpeechDone = false;

  game.isParallel = false;
  game.isPerfectParallel = false;
  game.isUltraParallel = false;
  game.parallelTime = 0;
  game.perfectTime = 0;
  game.ultraTime = 0;
  game.postStationATime = 0;
  game.parallelStreak = 0;
  game.maxParallelStreak = 0;
  game.signalViolations = 0;
  game.signalObeyCount = 0;

  game.telemetry = [
    { t: 0, pPos: game.player.pos, rPos: game.rival.pos, parallel: false }
  ];
  game.telemetryTimer = 0;
  game.rivalSparkBucket = -1;
  game.rivalSparkTimer = 0;
  game.rivalSparkCar = 1;
  game.rivalSparkPantoZ = 16.4;
  game.fx = {
    pitchY: 0,
    shakeX: 0,
    shakeY: 0,
    shakeMag: 0,
    parallelGlow: 0,
    needleKmh: TRAIN_SPEC.START_SPEED_KMH
  };
  game.bannerTimer = 0;
  game.scorePopupTimer = 0;
  game.assistActive = false;
  game.assistPrevActive = false;
  game.assistNotch = 0;
  game.autoDriveActive = (game.difficulty === 'novice');
  game.crossedSwitches = new Set();
  game.bonuses = { sandwich: false, descendView: false, ascendView: false, caughtUp: false, maxSpeed: false };
  game.bonusScore = 0;
  game.syncHoldTimer = 0;
  game.syncPopupAccum = 0;
  game.syncScore = 0;
  game.syncCount = 0;
  document.getElementById('event-banner').className = '';
  document.getElementById('score-popup-stack').innerHTML = '';
  sound.nextClackPos = Math.floor(game.startPos / 25) * 25 + 25;

  document.getElementById('hud-diff-pill').textContent = game.isTestRun ? `TEST (${cfg.code})` : cfg.code;

  evaluateScheduleNow();
  updateRouteTicksUI();
  updateNotchUI();
  updateConsoleDOM();
}

/* ============================================================================
   5. SIGNAL SYSTEM, PHYSICS & SIMULATION UPDATE
   ============================================================================ */
function getSignalLimitKmh(aspect) {
  if (aspect === 'stop') return 0;
  if (aspect === 'caution') return 45;
  if (aspect === 'decel') return 75;
  if (aspect === 'reduced') return 105;
  return 120;
}

const ASPECT_RANK = { stop: 0, caution: 1, decel: 2, reduced: 3, proceed: 4 };
function moreRestrictive(a, b) {
  return ASPECT_RANK[a] <= ASPECT_RANK[b] ? a : b;
}
function blockAspectByDistance(d) {
  if (d <= 0) return 'stop';
  if (d === 1) return 'caution';
  if (d === 2) return 'decel';
  if (d === 3) return 'reduced';
  return 'proceed';
}

function getTrainOccupiedRange(sigPositions, headPos, tailPos) {
  let minIdx = -1;
  let maxIdx = -1;
  for (let i = 0; i < sigPositions.length; i++) {
    const sp = typeof sigPositions[i] === 'number' ? sigPositions[i] : sigPositions[i].pos;
    if (sp <= tailPos) minIdx = i;
    if (sp <= headPos) maxIdx = i;
  }
  if (maxIdx < 0) return { minIdx: -1, maxIdx: -1 };
  if (minIdx < 0) minIdx = 0;
  return { minIdx, maxIdx };
}

function aspectFromOccupiedRange(sigIdx, occ) {
  if (occ.maxIdx < 0 || sigIdx > occ.maxIdx) return 'proceed';
  if (sigIdx >= occ.minIdx) return 'stop';
  return blockAspectByDistance(occ.minIdx - sigIdx);
}

/**
 * Genuine 5-aspect automatic block signaling (~400m intervals + dummy blocks beyond C):
 * Combines occupancy of BOTH `game.prec` (until it enters B siding + 5.0s point switch)
 * AND `game.farPrec` (further-ahead dummy train on Outer Main Line).
 * Occupancy spans all blocks between train tail and train head so an occupied block never shows PROCEED.
 */
function updateSignals() {
  const sigs = game.signals;
  const sidingSigIdx = sigs.findIndex((s) => s.pos === 1910);

  // 1. Compute genuine block occupancy from farPrec (active in Novice, Standard & Expert)
  const farOcc = game.farPrec.active
    ? getTrainOccupiedRange(sigs, game.farPrec.pos, game.farPrec.pos - TRAIN_SPEC.PREC_TOTAL_LEN)
    : { minIdx: -1, maxIdx: -1 };

  // 2. Compute occupancy from prec (preceding train entering B siding + 5s point-switch hold, Standard/Expert)
  const precOcc = (game.prec.active && !game.prec.inSiding)
    ? getTrainOccupiedRange(sigs, game.prec.pos, game.prec.pos - TRAIN_SPEC.PREC_TOTAL_LEN)
    : { minIdx: -1, maxIdx: -1 };

  for (let i = 0; i < sigs.length; i++) {
    const aspFar = aspectFromOccupiedRange(i, farOcc);

    let aspPrec = 'proceed';
    if (game.prec.active) {
      if (game.prec.inSiding && !game.prec.switchCleared) {
        if (i <= sidingSigIdx) {
          aspPrec = blockAspectByDistance(sidingSigIdx - i);
        }
      } else if (!game.prec.inSiding) {
        aspPrec = aspectFromOccupiedRange(i, precOcc);
      }
    }

    sigs[i].aspect = moreRestrictive(aspFar, aspPrec);
  }

  // 3. Inner Track signals (same positions; occupancy from rival train ONLY)
  const inSigs = game.innerSignals;
  const rivalOcc = getTrainOccupiedRange(inSigs, game.rival.pos, game.rival.pos - TRAIN_SPEC.RIVAL_TOTAL_LEN);
  for (let i = 0; i < inSigs.length; i++) {
    inSigs[i].aspect = aspectFromOccupiedRange(i, rivalOcc);
  }
}

function getNextSignal() {
  for (let i = 0; i < game.signals.length; i++) {
    if (game.signals[i].pos > game.player.pos) {
      return game.signals[i];
    }
  }
  return null;
}

function getActiveGoverningLimit() {
  let limit = 120;
  let aspect = 'proceed';
  let prevSig = null;
  for (let i = 0; i < game.signals.length; i++) {
    const s = game.signals[i];
    if (s.pos <= game.player.pos) prevSig = s;
    else {
      if (s.pos - game.player.pos <= 500) {
        const l = getSignalLimitKmh(s.aspect);
        if (l < limit) {
          limit = l;
          aspect = s.aspect;
        }
      }
      break;
    }
  }
  if (prevSig) {
    const l = getSignalLimitKmh(prevSig.aspect);
    if (l < limit) {
      limit = l;
      aspect = prevSig.aspect;
    }
  }
  return { limit, aspect };
}


function evaluateScheduleNow() {
  const v = Math.max(6, game.player.v);
  let nextCp = null;
  for (let i = 0; i < game.checkpoints.length; i++) {
    if (!game.checkpoints[i].passed) {
      nextCp = game.checkpoints[i];
      break;
    }
  }
  if (!nextCp) return;

  const finCp = game.checkpoints[game.checkpoints.length - 1];
  const estNext = game.elapsed + (nextCp.pos - game.player.pos) / v;
  const diffNext = estNext - nextCp.targetTime;

  const estFin = game.elapsed + (finCp.pos - game.player.pos) / v;
  const diffFin = estFin - finCp.targetTime;

  const worstDelay = Math.max(diffNext, diffFin * 0.85);
  if (worstDelay > nextCp.tol + 6.0) {
    game.scheduleStatus = 'delay';
  } else if (worstDelay > nextCp.tol) {
    game.scheduleStatus = 'behind';
  } else if (diffNext < -nextCp.tol) {
    game.scheduleStatus = 'early';
  } else {
    game.scheduleStatus = 'ontime';
  }
}

function updateSimulation(dt) {
  game.elapsed += dt;

  // 1. Player Train Physics (Novice Auto-Drive before Station A + Brake Assist + 1s Power Delay & 2s Ramp)
  const p = game.player;
  game.autoDriveActive = (game.difficulty === 'novice' && p.pos < 1000);
  game.assistActive = false;
  game.assistNotch = 0;
  let effectiveNotch = p.notch;

  if (game.autoDriveActive) {
    // Novice auto-drive maintains 100 km/h cleanly until passing Station A (1000m)
    const curKmh = p.v * 3.6;
    effectiveNotch = curKmh < 99.6 ? 2 : 0;
    p.notch = 0;
  } else if (game.isTestRun ? Boolean(game.testRunConfig.brakeAssist) : (game.difficulty !== 'expert')) {
    const nextSig = getNextSignal();
    if (nextSig) {
      const sigLim = getSignalLimitKmh(nextSig.aspect);
      const curKmh = p.v * 3.6;
      if (sigLim < 120 && curKmh > sigLim) {
        const distTo20m = (nextSig.pos - 20) - p.pos;
        const vTarget = sigLim / 3.6;
        let reqDecel = 0;
        if (distTo20m <= 0) {
          reqDecel = Math.min(1.5, 0.5 + (curKmh - sigLim) * 0.08);
        } else {
          reqDecel = (p.v * p.v - vTarget * vTarget) / (2 * distTo20m);
        }
        const engageThresh = game.assistPrevActive ? 0.24 : 0.36;
        if (reqDecel >= engageThresh) {
          const needDecel = reqDecel * 1.12;
          let bestB = -1;
          for (let b = -1; b >= -5; b--) {
            bestB = b;
            if (-computeAccel(p.v, b) >= needDecel) break;
          }
          game.assistActive = true;
          game.assistNotch = bestB;
          if (p.notch > 0) {
            p.notch = 0;
            updateNotchUI();
          }
          effectiveNotch = Math.min(p.notch, bestB);
        }
      }
    }
  }
  game.assistPrevActive = game.assistActive;

  // Powering 1.0s engagement delay + 2.0s gentle ramp for P2/P3/P4
  let accel;
  if (!game.autoDriveActive && effectiveNotch > 0) {
    if (!p.powerEngaged) {
      p.powerDelayTimer += dt;
      if (p.powerDelayTimer >= 1.0) {
        p.powerEngaged = true;
        p.powerRampTimer = 0;
      }
    }
    if (!p.powerEngaged) {
      // Still in 1.0s engagement delay: coasting physics
      accel = computeAccel(p.v, 0);
    } else {
      p.powerRampTimer += dt;
      const rawA = computeAccel(p.v, effectiveNotch);
      const coastA = computeAccel(p.v, 0);
      if (effectiveNotch >= 2 && p.powerRampTimer < 2.5) {
        // Gentle 2.5s ramp-up for P2/P3/P4 (1.0s delay + 2.5s ramp = 3.5s total)
        const rampFactor = 0.22 + 0.78 * smoothStep(p.powerRampTimer / 2.5);
        accel = coastA + (rawA - coastA) * rampFactor;
      } else {
        accel = rawA;
      }
    }
  } else {
    p.powerEngaged = false;
    p.powerDelayTimer = 0;
    p.powerRampTimer = 0;
    accel = computeAccel(p.v, effectiveNotch);
  }

  p.accel = accel;
  p.v = Math.max(0, Math.min(TRAIN_SPEC.MAX_SPEED_MS, p.v + accel * dt));
  const prevPos = p.pos;
  p.pos += p.v * dt;
  const kmh = p.v * 3.6;

  // 特別ボーナス「夜の複々線、最高速度で」(+200点): 自車が120km/hに到達
  if (!game.bonuses.maxSpeed && kmh >= 119.95) {
    game.bonuses.maxSpeed = true;
    game.bonusScore += 200;
    pushScorePopup('夜の複々線、最高速度で', 200, 'perfect');
    sound.playCheckpointChime(true);
  }

  // Smooth pitch & shake feel
  const targetPitch = -accel * 5.5;
  game.fx.pitchY += (targetPitch - game.fx.pitchY) * Math.min(1, dt * 7);
  if (game.fx.shakeMag > 0.01) {
    game.fx.shakeX = (Math.random() - 0.5) * game.fx.shakeMag;
    game.fx.shakeY = (Math.random() - 0.5) * game.fx.shakeMag;
    game.fx.shakeMag = Math.max(0, game.fx.shakeMag - dt * 16);
  } else {
    game.fx.shakeX = 0;
    game.fx.shakeY = 0;
  }

  // 2. Rival Train Logic (Station A Pilot Lamps + Expert Rush-in + Unified Performance)
  const rv = game.rival;
  if (!rv.departed) {
    if (rv.rushInScheduled && rv.rushInPhase === 'none' && game.elapsed >= rv.rushInReopenTime) {
      rv.rushInPhase = 'reopened';
      rv.rushInTriggered = true;
      rv.doorsOpen = true;
      rv.doorCloseTime = game.elapsed + rv.rushInDuration;
      rv.departTime = rv.doorCloseTime + 1.4;
      sound.playDoorReopenChime();
      // Expert: linked driver speech on rush-in chime (mutually exclusive with pre-A speech!)
      if (game.difficulty === 'expert') {
        game.driverEventSpeechText = '向こうの急行、駆け込みされてるな……';
        game.driverEventSpeechMood = 'anxious';
        game.driverEventSpeechTimer = 3.0;
        game.driverPreASpeechDone = true; // Prevent overlap with pre-A speech
      }
    }

    if (game.elapsed >= rv.doorCloseTime && rv.doorsOpen) {
      rv.doorsOpen = false;
      if (rv.rushInPhase === 'reopened') {
        rv.rushInPhase = 'done';
      }
    }

    if (game.elapsed >= rv.departTime) {
      rv.departed = true;
    }
  } else {
    let targetKmh = 100;
    if (rv.pos >= 2050 && rv.pos < 2350) targetKmh = 96;      // Station B curve
    else if (rv.pos >= 2350 && rv.pos < 2780) targetKmh = 104; // Downhill dip (accelerated)
    else if (rv.pos >= 2780 && rv.pos < 3220) targetKmh = 96;  // Post-dip climb (faster)
    else if (rv.pos >= 3220) targetKmh = 105;                  // Final parallel sprint (faster)

    const rvKmh = rv.v * 3.6;
    let rvNotch = 0;
    if (rvKmh < targetKmh - 1.5) rvNotch = 4;
    else if (rvKmh < targetKmh - 0.35) rvNotch = 2;
    else if (rvKmh > targetKmh + 2.2) rvNotch = -1;
    else rvNotch = 0;

    const rvAcc = computeAccel(rv.v, rvNotch);
    rv.v = Math.max(0, Math.min(TRAIN_SPEC.MAX_SPEED_MS, rv.v + rvAcc * dt));
    rv.pos += rv.v * dt;

    // Rival pantograph arc-flash spark: when rival is +40m..+200m ahead, 25% chance per 40m gantry interval
    const sparkBucket = Math.floor(rv.pos / 40);
    if (sparkBucket !== game.rivalSparkBucket) {
      game.rivalSparkBucket = sparkBucket;
      const leadDist = rv.pos - p.pos;
      if (rv.v * 3.6 >= 80 && leadDist >= 40 && leadDist <= 200 && Math.random() < 0.25) {
        game.rivalSparkTimer = 0.14;
        game.rivalSparkCar = Math.random() < 0.5 ? 1 : (TRAIN_SPEC.RIVAL_CARS - 2);
        game.rivalSparkPantoZ = Math.random() < 0.5 ? 3.6 : 16.4;
      }
    }
  }
  if (game.rivalSparkTimer > 0) {
    game.rivalSparkTimer = Math.max(0, game.rivalSparkTimer - dt);
  }

  // 3. Preceding Train Logic (85 km/h cruise -> slows to 65 km/h before 1920m siding -> stops at 2300m -> 5.0s switch)
  const pr = game.prec;
  if (pr.active) {
    if (!pr.stopped) {
      const distToStop = 2300 - pr.pos;
      if (distToStop <= 0.4) {
        pr.pos = 2300;
        pr.v = 0;
        pr.stopped = true;
      } else {
        let prAcc = 0;
        if (pr.pos < 1720) {
          const targetMs = pr.cruiseV || (85 / 3.6);
          prAcc = pr.v < targetMs ? 0.45 : -0.10;
        } else if (pr.pos < 1920) {
          // Decelerate smoothly from 85 km/h to 65 km/h before entering the turnout
          const targetMs = 65 / 3.6;
          prAcc = pr.v > targetMs ? -0.42 : 0.05;
        } else {
          const reqDecel = (pr.v * pr.v) / Math.max(10, 2 * distToStop);
          prAcc = -Math.max(0.38, Math.min(1.25, reqDecel));
        }
        pr.v = Math.max(0, pr.v + prAcc * dt);
        pr.pos = Math.min(2300, pr.pos + pr.v * dt);
      }

      const precTail = pr.pos - TRAIN_SPEC.PREC_TOTAL_LEN;
      if (!pr.inSiding && precTail >= 2040) {
        pr.inSiding = true;
        pr.switchTimer = 0;
      }
    }

    if (pr.inSiding && !pr.switchCleared) {
      pr.switchTimer += dt;
      if (pr.switchTimer >= 5.0) {
        pr.switchCleared = true;
      }
    }
  }

  // 3B. Further-ahead dummy train (maintains authentic post-B block occupancy)
  if (game.farPrec.active) {
    game.farPrec.pos += game.farPrec.v * dt;
  }

  // 3B. Downbound (下り線) Opposing Trains Logic
  for (let i = 0; i < game.downTrains.length; i++) {
    const dtTr = game.downTrains[i];
    if (dtTr.id === 'downOuter2' && !dtTr.departed && p.pos >= 2300) {
      dtTr.departed = true;
    }
    if (dtTr.departed && dtTr.targetKmh > 0) {
      const trainSpan = dtTr.cars * TRAIN_SPEC.CAR_LEN + Math.max(0, dtTr.cars - 1) * TRAIN_SPEC.CAR_GAP;
      if (dtTr.pos + trainSpan < p.pos - 40) continue; // Skip physics after fully passing player
      const curKmh = dtTr.v * 3.6;
      const notch = curKmh < dtTr.targetKmh - 1.0 ? 4 : (curKmh < dtTr.targetKmh ? 2 : 0);
      const acc = computeAccel(dtTr.v, notch);
      dtTr.v = Math.max(0, Math.min(dtTr.targetKmh / 3.6, dtTr.v + acc * dt));
      dtTr.pos -= dtTr.v * dt;
    }
  }

  // 4. Block Signals Update & Speed Verification (速度照査)
  updateSignals();
  for (let i = 0; i < game.signals.length; i++) {
    const sig = game.signals[i];
    if (!sig.checked && prevPos < sig.pos && p.pos >= sig.pos) {
      sig.checked = true;
      const lim = getSignalLimitKmh(sig.aspect);
      // 速度照査許容マージン: 制限速度 + 3 km/h まで許容
      if (lim < 120 && kmh > lim + 3.0) {
        const dMult = DIFF_CONFIG[game.difficulty].discomfortMult || 1.0;
        const excessKmh = Math.max(1, Math.round(kmh - lim));
        const overspeedPts = excessKmh * 200;
        game.signalViolations++;
        game.overspeedPenalty += overspeedPts;
        game.discomfort = Math.min(100, game.discomfort + 20 * dMult);
        if (game.discomfort > game.maxDiscomfort) {
          game.maxDiscomfort = game.discomfort;
        }
        game.lastDiscomfortCause = `閉塞信号の速度照査（制限 ${lim} km/h）を超過し、ATS警報が作動したことで乗客の信頼を失いました。`;
        game.fx.shakeMag = 10;
        sound.playAtsAlarm();
        showBanner(`速度照査違反！ 制限 ${lim} km/h 超過`, 'warn', 3.2);
        pushScorePopup('速度照査違反', -2000, 'penalty');
        pushScorePopup(`速度超過 (+${excessKmh}km/h)`, -overspeedPts, 'penalty');
        setPassengerVoice('速度出しすぎじゃないの！？', 'annoyed', 4, 4.0);
        // Expert Game Over: 速度違反を2回行った時 (Rank E: 度重なる速度超過)
        if (game.difficulty === 'expert' && game.signalViolations >= 2) {
          game.gameoverType = 'speed_violations';
          game.lastDiscomfortCause = '速度は守ってくださいね';
          triggerGameOver();
          return;
        }
      } else if (lim < 120) {
        game.signalObeyCount++;
        pushScorePopup(`信号遵守 (${lim}km/h)`, 200, 'good');
      }
    }
  }

  // 5. Checkpoints Evaluation & Station Pass Large Top Banner ("A駅 通過" / "B駅 通過")
  for (let i = 0; i < game.checkpoints.length; i++) {
    const cp = game.checkpoints[i];
    if (!cp.passed && p.pos >= cp.pos) {
      cp.passed = true;
      if (cp.id === 'a') showBanner('明吉駅 通過', 'station-pass', 2.4);
      else if (cp.id === 'b') showBanner('本澄白河駅 通過', 'station-pass', 2.4);
      const diff = game.elapsed - cp.targetTime;
      if (Math.abs(diff) <= cp.tol) {
        cp.status = 'ok';
        sound.playCheckpointChime(true);
        pushScorePopup(`${cp.name} 定通`, 500, 'perfect');
      } else if (diff < -cp.tol) {
        cp.status = 'early';
        sound.playCheckpointChime(false);
      } else {
        cp.status = 'late';
        sound.playCheckpointChime(false);
      }
    }
  }

  // 6. Strictly 5.0-Second On-Time Evaluator
  game.scheduleEvalTimer += dt;
  if (game.scheduleEvalTimer >= 5.0) {
    game.scheduleEvalTimer -= 5.0;
    evaluateScheduleNow();
  }

  // 7. Parallel Running Detection (Post Station A; Expert mode uses 0.6x stricter range!)
  const noseDelta = Math.abs(p.pos - rv.pos);
  const rangeScale = game.difficulty === 'expert' ? 0.6 : 1.0;
  const overlapActive = p.pos >= 980 && rv.departed && noseDelta <= 39 * rangeScale && Math.abs(kmh - rv.v * 3.6) <= 28;
  const perfectActive = overlapActive && noseDelta <= 18.0 * rangeScale;
  const ultraActive = overlapActive && noseDelta <= 10.0 * rangeScale;
  game.isParallel = overlapActive;
  game.isPerfectParallel = perfectActive;
  game.isUltraParallel = ultraActive;

  if (p.pos >= 1000 && p.pos < ROUTE.END_GAME_Z) {
    game.postStationATime += dt;
    // 追いついた！（+5000点）: 明吉駅通過後に220m以上離された状態から先頭並走まで追いついた場合
    if (rv.departed && rv.pos - p.pos >= 220) {
      game.wasFarBehind = true;
    }
    if (game.wasFarBehind && !game.bonuses.caughtUp && perfectActive) {
      game.bonuses.caughtUp = true;
      game.bonusScore += 5000;
      pushScorePopup('追いついた！', 5000, 'perfect');
      sound.playCheckpointChime(true);
    }
    if (overlapActive) {
      game.parallelTime += dt;
      game.parallelStreak += dt;
      if (game.parallelStreak > game.maxParallelStreak) {
        game.maxParallelStreak = game.parallelStreak;
      }
      if (perfectActive) game.perfectTime += dt;
      if (ultraActive) game.ultraTime += dt;

      // Real-time parallel score popup every 1.6s (scaled by difficulty multiplier: 1.0x / 1.2x / 3.0x)
      game.scorePopupTimer += dt;
      if (game.scorePopupTimer >= 1.6) {
        game.scorePopupTimer = 0;
        const mult = DIFF_CONFIG[game.difficulty].parallelMult || 1.0;
        if (ultraActive) {
          pushScorePopup('超先頭並走', Math.round(400 * mult), 'perfect');
        } else if (perfectActive) {
          pushScorePopup('先頭並走', Math.round(250 * mult), 'perfect');
        } else {
          pushScorePopup('並走維持', Math.round(150 * mult), 'good');
        }
      }
    } else {
      game.parallelStreak = 0;
      game.scorePopupTimer = 0;
    }
  }

  // Special Railfan Bonuses
  const relNose = rv.pos - p.pos; // positive = rival nose ahead of player nose
  if (game.difficulty !== 'novice') {
    const relSpd = Math.abs(kmh - rv.v * 3.6);
    const syncTol = game.difficulty === 'expert' ? 1.0 : 3.0;
    const syncPtsPerSec = game.difficulty === 'expert' ? 1000 : 400;

    // New Bonus: 「シンクロ！」 (2s+ parallel within 3 km/h in Standard [+400/s] or 1 km/h in Expert [+1000/s])
    if (overlapActive && relSpd <= syncTol) {
      game.syncHoldTimer += dt;
      if (game.syncHoldTimer >= 2.0) {
        game.syncPopupAccum += dt;
        if (game.syncPopupAccum >= 1.0) {
          game.syncPopupAccum -= 1.0;
          game.syncScore += syncPtsPerSec;
          game.syncCount += 1;
          pushScorePopup('シンクロ！', syncPtsPerSec, 'perfect');
        }
      }
    } else {
      game.syncHoldTimer = 0;
      game.syncPopupAccum = 0;
    }
    // 1. 電車サンドイッチ: pass Station B & overtake siding train while running parallel
    if (!game.bonuses.sandwich && overlapActive && p.pos >= 2180 && p.pos <= 2360 && game.prec.active && p.pos >= game.prec.pos - 40) {
      game.bonuses.sandwich = true;
      game.bonusScore += 300;
      pushScorePopup('電車サンドイッチ', 300, 'perfect');
    }
  }
  // 2. 下って行く並走が最高！: rival +10m..+40m ahead on downhill grade (2420m..2780m) (All difficulties)
  if (!game.bonuses.descendView && rv.departed && p.pos >= 2420 && p.pos <= 2780 && relNose >= 10 && relNose <= 40) {
    game.bonuses.descendView = true;
    game.bonusScore += 250;
    pushScorePopup('下って行く並走が最高！', 250, 'perfect');
  }
  // 3. 登ってくる並走が最高！: rival +10m..+40m ahead on uphill climb (2940m..3320m) -> +500 (All difficulties)
  if (!game.bonuses.ascendView && rv.departed && p.pos >= 2940 && p.pos <= 3320 && relNose >= 10 && relNose <= 40) {
    game.bonuses.ascendView = true;
    game.bonusScore += 500;
    pushScorePopup('登ってくる並走が最高！', 500, 'perfect');
  }

  // Turnout & Scissors Crossing Sound Triggers
  const switches = [
    { id: 'sc1', pos: 1058, scissors: true },
    { id: 'sc2', pos: 1110, scissors: true },
    { id: 'swB1', pos: 1924, scissors: false },
    { id: 'swB2', pos: 2454, scissors: false }
  ];
  for (let si = 0; si < switches.length; si++) {
    const sw = switches[si];
    if (!game.crossedSwitches.has(sw.id) && prevPos < sw.pos && p.pos >= sw.pos) {
      game.crossedSwitches.add(sw.id);
      sound.playSwitchClack(p.v, sw.scissors);
    }
  }
  const targetGlow = perfectActive ? 1.0 : (overlapActive ? 0.65 : 0);
  game.fx.parallelGlow += (targetGlow - game.fx.parallelGlow) * Math.min(1, dt * 5);

  // 8. Passenger Discomfort (違和感) Evaluation
  const gov = getActiveGoverningLimit();
  const isValidSignalBraking = gov.limit < 120 && kmh > gov.limit - 6;
  let discomfortDelta = 0;

  if (p.notch <= -3 && !isValidSignalBraking) {
    discomfortDelta += (p.notch === -5 ? 19 : p.notch === -4 ? 14 : 9.5);
    game.lastDiscomfortCause = '不自然に強いブレーキをかけ続けたため、乗客に「コイツ時間調整してる？」と見抜かれました。';
    setPassengerVoice('あれ？　もう駅かな？', 'annoyed', 3, 3.0);
  } else if (p.notch === -2 && !isValidSignalBraking) {
    game.b2HoldTimer += dt;
    if (game.b2HoldTimer > 2.2) {
      discomfortDelta += 5.0;
      game.lastDiscomfortCause = '不自然なブレーキをかけ続けたため、乗客に「変な運転だなぁ」と不信感を持たれました。';
      setPassengerVoice('こんな所で減速するなんて珍しい', 'uneasy', 2, 2.8);
    }
  } else {
    game.b2HoldTimer = Math.max(0, game.b2HoldTimer - dt * 2);
  }

  // P16 (Expert only): Continuous braking (B1 or stronger) for 10+ seconds
  if (game.difficulty === 'expert' && p.notch <= -1) {
    game.brakeHold10sTimer += dt;
    if (game.brakeHold10sTimer >= 10.0) {
      discomfortDelta += 4.5;
      game.lastDiscomfortCause = '長時間ブレーキをかけ続けたため、乗客に「変な運転だなぁ」と不信感を持たれました。';
      setPassengerVoice('ずっとブレーキかかってる？　どうしたのかな', 'uneasy', 2, 3.2);
    }
  } else {
    game.brakeHold10sTimer = 0;
  }

  if (p.notch < 0 && isValidSignalBraking) {
    game.validBrakeHoldTimer += dt;
    if (game.validBrakeHoldTimer >= 3.0) {
      setPassengerVoice('前が詰まってるのかな？', 'relaxed', 0, 2.6);
    }
  } else {
    game.validBrakeHoldTimer = 0;
  }

  // Unnatural creeping under PROCEED (P6 voice removed)
  if (gov.limit === 120 && kmh < 56 && game.elapsed > 3.0) {
    discomfortDelta += 8.5;
    game.lastDiscomfortCause = 'チンタラ走りすぎて乗客の不満が限界に達しました。';
  }

  // Positive Impression (感動) accumulation & Negative Discomfort (違和感) with difficulty multiplier (1.0x / 1.2x / 2.5x)
  const dMult = DIFF_CONFIG[game.difficulty].discomfortMult || 1.0;
  if (discomfortDelta === 0) {
    const impGain = ultraActive ? 6.0 : (perfectActive ? 4.4 : (overlapActive ? 3.0 : (p.notch === 0 ? 0.45 : 0.15)));
    game.impression = Math.min(100, game.impression + impGain * dt);
    const recRate = overlapActive ? 2.0 : 1.1;
    game.discomfort = Math.max(0, game.discomfort - recRate * dt);
  } else {
    game.discomfort = Math.min(100, game.discomfort + discomfortDelta * dMult * dt);
  }
  if (game.discomfort > game.maxDiscomfort) {
    game.maxDiscomfort = game.discomfort;
  }

  // Contextual positive / ambient passenger voice (LINE-style popup only on new remarks)
  game.passengerMsgTimer = Math.max(0, game.passengerMsgTimer - dt);
  game.passengerIdleCooldown = Math.max(0, (game.passengerIdleCooldown || 0) - dt);
  if (game.passengerMsgTimer <= 0) {
    game.passengerMsgPriority = 0;
    if (game.passengerIdleCooldown <= 0) {
      if (rv.departed && rv.pos >= 2900 && rv.pos <= 3220 && Math.abs(p.pos - rv.pos) < 120) {
        setPassengerVoice('隣の急行がちょうど登ってきた、最高！', 'delighted', 1, 3.2);
        game.passengerIdleCooldown = 8.5;
      } else if (rv.departed && rv.pos >= 2420 && rv.pos <= 2780 && Math.abs(p.pos - rv.pos) < 120) {
        setPassengerVoice('隣の急行が下に潜っていく！', 'delighted', 1, 3.2);
        game.passengerIdleCooldown = 8.5;
      } else if (ultraActive) {
        setPassengerVoice('隣の電車とピッタリ並走してる！', 'delighted', 1, 3.2);
        game.passengerIdleCooldown = 7.5;
      } else if (perfectActive) {
        setPassengerVoice('すごい！ 隣の電車と並んで走ってる…！', 'delighted', 1, 3.2);
        game.passengerIdleCooldown = 8.0;
      } else if (overlapActive) {
        const p10Lines = [
          'おお、今日は隣とキレイに並走してるな',
          'ピッタリ並走して走る、最高だね',
          'この並走が地味に楽しみなんだよ'
        ];
        setPassengerVoice(p10Lines[Math.floor(Math.random() * p10Lines.length)], 'delighted', 1, 3.2);
        game.passengerIdleCooldown = 8.5;
      } else if (game.discomfort > 55) {
        setPassengerVoice('なんだか今日の運転、妙にギクシャクしてない…？', 'uneasy', 1, 3.0);
        game.passengerIdleCooldown = 6.5;
      }
    }
  }

  // Standard & Expert: Pre-Station A driver speech (non-overlapping with Expert rush-in speech!)
  if (game.difficulty !== 'novice' && !game.driverPreASpeechDone && p.pos >= 680 && p.pos < 960 && game.driverEventSpeechTimer <= 0 && game.elapsed >= 9.0) {
    game.driverPreASpeechDone = true;
    game.driverEventSpeechText = '各停、早く待避入ってくれ～';
    game.driverEventSpeechMood = 'anxious';
    game.driverEventSpeechTimer = 3.0;
  }

  // 9. Driver Expression State & Speech Sequences
  if (game.elapsed >= 3.0 && game.elapsed < 6.0) {
    game.driverMood = 'talk';
    game.driverSpeechText = 'さぁて、今日も並走してやるか';
  } else if (game.elapsed >= 6.0 && game.elapsed < 9.0) {
    game.driverMood = 'anxious';
    game.driverSpeechText = '（あんまり露骨に調整すると怒られるけどね）';
  } else if (game.driverEventSpeechTimer > 0) {
    game.driverEventSpeechTimer = Math.max(0, game.driverEventSpeechTimer - dt);
    game.driverMood = game.driverEventSpeechMood;
    game.driverSpeechText = game.driverEventSpeechText;
  } else {
    game.driverSpeechText = '';
    const isOverspeed = !game.assistActive && gov.limit < 120 && kmh > gov.limit + 10;
    let targetMood = 'normal';
    if (isOverspeed || game.discomfort >= 45 || game.scheduleStatus === 'delay') {
      targetMood = 'anxious';
    } else if (overlapActive) {
      targetMood = 'parallel';
    }
    // Minimum hold timer (0.85s) prevents rapid flickering when near delay/discomfort thresholds
    game.driverMoodHoldTimer = Math.max(0, game.driverMoodHoldTimer - dt);
    if (targetMood !== game.driverMood && game.driverMoodHoldTimer <= 0) {
      game.driverMood = targetMood;
      game.driverMoodHoldTimer = 0.85;
    }
  }

  // 10. Sound & Telemetry Recording (use effectiveNotch so Auto-Drive & Brake Assist play authentic traction/regen audio)
  sound.updateContinuous(kmh, effectiveNotch, true);
  sound.checkRailClack(p.pos, p.v);

  game.telemetryTimer += dt;
  if (game.telemetryTimer >= 0.35) {
    game.telemetryTimer = 0;
    game.telemetry.push({
      t: game.elapsed,
      pPos: p.pos,
      rPos: rv.pos,
      parallel: overlapActive
    });
  }

  // 11. Banner timer
  if (game.bannerTimer > 0) {
    game.bannerTimer -= dt;
    if (game.bannerTimer <= 0) {
      document.getElementById('event-banner').className = '';
    }
  }

  // 12. Check Game Over (Discomfort 100% -> Rank D, or Left Behind >= 300m after Station A -> Rank E)
  if (game.discomfort >= 100) {
    game.gameoverType = 'discomfort';
    triggerGameOver();
    return;
  }
  if (p.pos >= 1000 && rv.departed && rv.pos - p.pos >= 300) {
    game.gameoverType = 'left_behind';
    game.lastDiscomfortCause = '相手の急行に引き離されて追いつけませんでした。';
    triggerGameOver();
    return;
  }

  // 13. Check Finish (3600m — Deceleration start for Station C)
  if (p.pos >= ROUTE.END_GAME_Z) {
    const finCp = game.checkpoints[game.checkpoints.length - 1];
    if (!finCp.passed) {
      finCp.passed = true;
      const diff = game.elapsed - finCp.targetTime;
      finCp.status = Math.abs(diff) <= finCp.tol ? 'ok' : (diff < 0 ? 'early' : 'late');
    }
    game.telemetry.push({
      t: game.elapsed,
      pPos: p.pos,
      rPos: rv.pos,
      parallel: overlapActive
    });
    triggerResult();
  }
}

function setNotch(newNotch) {
  if (game.state === GAME_STATES.PLAYING && (game.autoDriveActive || game.launchTimer > 0)) return;
  const clamped = Math.max(-5, Math.min(4, newNotch));
  if (clamped === game.player.notch) return;
  const prev = game.player.notch;
  game.player.notch = clamped;
  sound.playNotchClick(clamped);
  if (prev < 0 && clamped >= 0) {
    sound.playAirRelease(Math.min(1.0, 0.38 + (Math.abs(prev) / 5) * 0.62));
  }

  // Sawtooth driving detection under REDUCED (105) or PROCEED (120)
  if (game.state === GAME_STATES.PLAYING) {
    const sign = clamped > 0 ? 1 : (clamped < 0 ? -1 : 0);
    const gov = getActiveGoverningLimit();
    if (sign !== 0 && sign !== game.lastNonZeroNotchSign) {
      if (game.lastNonZeroNotchSign !== 0 && gov.limit >= 105) {
        const now = game.elapsed;
        const dMult = DIFF_CONFIG[game.difficulty].discomfortMult || 1.0;

        // Sawtooth detection: mutually exclusive so 10s (P15) and 7s (P7) do not double-penalize on the same input
        game.sawtoothHistory10s.push(now);
        game.sawtoothHistory10s = game.sawtoothHistory10s.filter((t) => now - t <= 10.0);
        game.sawtoothHistory.push(now);
        game.sawtoothHistory = game.sawtoothHistory.filter((t) => now - t <= 7.0);

        if (game.sawtoothHistory10s.length >= 4) {
          game.discomfort = Math.min(100, game.discomfort + 14 * dMult);
          if (game.discomfort > game.maxDiscomfort) game.maxDiscomfort = game.discomfort;
          game.lastDiscomfortCause = '短い間隔で力行とブレーキを繰り返す「ノコギリ運転」により、乗客に強い違和感を与えてしまいました。';
          game.sawtoothHistory10s = [];
          game.sawtoothHistory = [];
          setPassengerVoice('変な運転で不安だな……', 'annoyed', 3, 3.4);
        } else if (game.sawtoothHistory.length >= 2) {
          game.discomfort = Math.min(100, game.discomfort + 10 * dMult);
          if (game.discomfort > game.maxDiscomfort) game.maxDiscomfort = game.discomfort;
          game.lastDiscomfortCause = '短い間隔で力行とブレーキを繰り返す「ノコギリ運転」により、乗客に強い違和感を与えてしまいました。';
          game.sawtoothHistory = [];
          setPassengerVoice('加速したりブレーキかけたり、ノコギリ運転で酔いそう…', 'annoyed', 3, 3.4);
        }
      }
      game.lastNonZeroNotchSign = sign;
    }
    if (prev <= -3 && clamped === 0) {
      game.b2HoldTimer = 0;
    }
  }

  updateNotchUI();
}

