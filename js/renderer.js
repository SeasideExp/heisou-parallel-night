'use strict';

/* ============================================================================
   6. PSEUDO-3D NIGHT ELEVATED QUAD-TRACK RENDERER
   ============================================================================ */
const mainCanvas = document.getElementById('main-canvas');
const mainCtx = mainCanvas.getContext('2d', { alpha: false });
const speedoCanvas = document.getElementById('speedo-canvas');
const speedoCtx = speedoCanvas.getContext('2d');

// Pre-rendered radial glow sprites (eliminates per-frame createRadialGradient allocations)
function createGlowSprite(innerRgba, midRgba, outerRgba) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const gctx = c.getContext('2d');
  const g = gctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  g.addColorStop(0, innerRgba);
  g.addColorStop(0.28, midRgba);
  g.addColorStop(1, outerRgba);
  gctx.fillStyle = g;
  gctx.fillRect(0, 0, 64, 64);
  return c;
}
const GLOW_SPRITES = {
  green: createGlowSprite('rgba(255,255,255,1)', 'rgba(38,240,146,0.92)', 'rgba(38,240,146,0)'),
  red: createGlowSprite('rgba(255,255,255,1)', 'rgba(255,59,82,0.95)', 'rgba(255,59,82,0)'),
  amber: createGlowSprite('rgba(255,255,255,1)', 'rgba(255,184,48,0.94)', 'rgba(255,184,48,0)'),
  white: createGlowSprite('rgba(255,252,232,0.98)', 'rgba(255,240,190,0.55)', 'rgba(255,240,190,0)'),
  beacon: createGlowSprite('rgba(255,65,92,0.95)', 'rgba(255,65,92,0.45)', 'rgba(255,65,92,0)'),
  spark: createGlowSprite('rgba(245,253,255,1)', 'rgba(90,205,255,0.92)', 'rgba(30,130,255,0)')
};

// Offscreen cache for static night sky + stars + city skyline buildings & windows
let _skyCacheCanvas = null;
let _skyCacheW = 0;
let _skyCacheH = 0;

// Offscreen caches for full-screen / large gradients (eliminates ALL per-frame gradient allocations!)
let _hlConeCanvas = null;
let _hlConeW = 0;
let _hlConeH = 0;
let _fogCanvas = null;
let _fogW = 0;
let _fogH = 0;
let _stWashCanvas = null;
let _sideGlowNormalCanvas = null;
let _sideGlowPerfectCanvas = null;

function ensureHeadlightConeCache(W, H) {
  const cw = Math.max(1, Math.round(W));
  const ch = Math.max(1, Math.round(H * 0.55));
  if (_hlConeCanvas && _hlConeW === cw && _hlConeH === ch) return _hlConeCanvas;
  _hlConeCanvas = document.createElement('canvas');
  _hlConeCanvas.width = cw;
  _hlConeCanvas.height = ch;
  _hlConeW = cw;
  _hlConeH = ch;
  const hctx = _hlConeCanvas.getContext('2d');
  const cx = cw * 0.34;
  const g = hctx.createRadialGradient(cx, ch * 1.07, 10, cx, ch * 0.67, cw * 0.34);
  g.addColorStop(0, 'rgba(210, 232, 255, 0.14)');
  g.addColorStop(1, 'rgba(210, 232, 255, 0)');
  hctx.fillStyle = g;
  hctx.fillRect(0, 0, cw, ch);
  return _hlConeCanvas;
}

function ensureOverlayGradCaches(W, H) {
  const cw = Math.max(1, Math.round(W));
  const ch = Math.max(1, Math.round(H));
  if (_fogCanvas && _fogW === cw && _fogH === ch) return;
  _fogW = cw;
  _fogH = ch;

  // 1. Horizon fog (strength = 1.0, modulated by globalAlpha)
  const fH = Math.max(1, Math.round(ch * 0.5));
  _fogCanvas = document.createElement('canvas');
  _fogCanvas.width = cw;
  _fogCanvas.height = fH;
  const fctx = _fogCanvas.getContext('2d');
  const fx = cw * 0.34;
  const fy = fH * 0.5 + 4;
  const fg = fctx.createRadialGradient(fx, fy, 4, fx, fy, cw * 0.28);
  fg.addColorStop(0, 'rgba(1, 2, 6, 0.72)');
  fg.addColorStop(0.55, 'rgba(1, 2, 6, 0.34)');
  fg.addColorStop(1, 'rgba(1, 2, 6, 0)');
  fctx.fillStyle = fg;
  fctx.fillRect(0, 0, cw, fH);

  // 2. Station canopy wash (1px wide vertical gradient stretched to W x H)
  _stWashCanvas = document.createElement('canvas');
  _stWashCanvas.width = 1;
  _stWashCanvas.height = ch;
  const wctx = _stWashCanvas.getContext('2d');
  const wg = wctx.createLinearGradient(0, 0, 0, ch);
  wg.addColorStop(0, 'rgba(220, 240, 255, 0.18)');
  wg.addColorStop(0.55, 'rgba(210, 232, 255, 0.08)');
  wg.addColorStop(1, 'rgba(210, 232, 255, 0)');
  wctx.fillStyle = wg;
  wctx.fillRect(0, 0, 1, ch);

  // 3. Parallel side glow (1px tall horizontal gradients stretched to 0.45W x H)
  const sgW = Math.max(1, Math.round(cw * 0.45));
  const makeSide = (midRgba) => {
    const c = document.createElement('canvas');
    c.width = sgW;
    c.height = 1;
    const sctx = c.getContext('2d');
    const sg = sctx.createLinearGradient(sgW, 0, 0, 0);
    sg.addColorStop(0, 'rgba(255, 226, 165, 0.16)');
    sg.addColorStop(0.5, midRgba);
    sg.addColorStop(1, 'rgba(38, 240, 146, 0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, sgW, 1);
    return c;
  };
  _sideGlowNormalCanvas = makeSide('rgba(38, 240, 146, 0.08)');
  _sideGlowPerfectCanvas = makeSide('rgba(56, 214, 255, 0.10)');
}

function ensureSkyCache(W, H) {
  const cw = Math.max(1, Math.round(W));
  const ch = Math.max(1, Math.round(H));
  if (_skyCacheCanvas && _skyCacheW === cw && _skyCacheH === ch) return _skyCacheCanvas;
  _skyCacheCanvas = document.createElement('canvas');
  _skyCacheCanvas.width = cw;
  _skyCacheCanvas.height = ch;
  _skyCacheW = cw;
  _skyCacheH = ch;

  const sctx = _skyCacheCanvas.getContext('2d');
  const baseVy = ch * 0.43;
  const skyGrad = sctx.createLinearGradient(0, 0, 0, ch);
  skyGrad.addColorStop(0, '#000103');
  skyGrad.addColorStop(0.36, '#010207');
  skyGrad.addColorStop(0.54, '#02050d');
  skyGrad.addColorStop(0.65, '#010308');
  skyGrad.addColorStop(1, '#000103');
  sctx.fillStyle = skyGrad;
  sctx.fillRect(0, 0, cw, ch);

  const glowGrad = sctx.createRadialGradient(cw * 0.32, baseVy + 10, 10, cw * 0.32, baseVy + 10, cw * 0.62);
  glowGrad.addColorStop(0, 'rgba(24, 46, 88, 0.045)');
  glowGrad.addColorStop(0.45, 'rgba(140, 88, 42, 0.015)');
  glowGrad.addColorStop(1, 'rgba(0, 1, 3, 0)');
  sctx.fillStyle = glowGrad;
  sctx.fillRect(0, 0, cw, ch);

  // Stars (pre-rendered)
  for (let i = 0; i < SKY_STARS.length; i++) {
    const st = SKY_STARS[i];
    const alpha = (0.42 + 0.36 * Math.sin(st.phase)).toFixed(2);
    sctx.fillStyle = `rgba(210, 232, 255, ${alpha})`;
    sctx.fillRect(st.u * cw, st.v * baseVy, st.r, st.r);
  }

  // City skyline buildings + windows (pre-rendered)
  const horizonY = baseVy + 6;
  for (let i = 0; i < SKYLINE_BUILDINGS.length; i++) {
    const b = SKYLINE_BUILDINGS[i];
    const bx = b.x * cw;
    const bw = b.w * cw;
    const bh = b.h * ch;
    const by = horizonY - bh;
    sctx.fillStyle = `rgb(${b.tone}, ${b.tone + 6}, ${b.tone + 20})`;
    sctx.fillRect(bx, by, bw, bh + 60);
    for (let wi = 0; wi < b.windows.length; wi++) {
      const win = b.windows[wi];
      sctx.fillStyle = win.warm ? 'rgba(255, 224, 155, 0.58)' : 'rgba(130, 220, 255, 0.42)';
      sctx.fillRect(bx + win.rx * bw, by + win.ry * bh, 1.5, 1.5);
    }
  }

  // Smoothly fade the lower half of the distant buildings into the dark night backdrop
  const bldgFadeTop = horizonY - ch * 0.14;
  const bldgFadeBot = horizonY + 12;
  const bldgFadeGrad = sctx.createLinearGradient(0, bldgFadeTop, 0, bldgFadeBot);
  bldgFadeGrad.addColorStop(0, 'rgba(1, 3, 8, 0)');
  bldgFadeGrad.addColorStop(0.55, 'rgba(1, 3, 8, 0.65)');
  bldgFadeGrad.addColorStop(1, 'rgba(1, 3, 8, 1)');
  sctx.fillStyle = bldgFadeGrad;
  sctx.fillRect(0, bldgFadeTop, cw, ch - bldgFadeTop);

  return _skyCacheCanvas;
}

function drawElevatedView(ctx, W, H) {
  const isIdle = game.state === GAME_STATES.TITLE;
  const basePos = isIdle ? game.idleScroll : game.player.pos;
  // Pull camera eye 5.5m behind train nose so nose-to-nose parallel running displays rival front car cleanly!
  const camPos = isIdle ? basePos : basePos - 5.5;
  const kmh = isIdle ? 88 : game.player.v * 3.6;

  // Fixed forward cab camera yawed ~20 degrees toward the Inner Track (+X)
  const YAW_RAD = (20 * Math.PI) / 180;
  const cosY = Math.cos(YAW_RAD);
  const sinY = Math.sin(YAW_RAD);
  const swayAmp = Math.min(4.2, (kmh / 100) * 3.2);
  const swayX = isIdle || game.state === GAME_STATES.RESULT ? 0 : Math.sin(basePos * 0.14) * swayAmp;
  const camCenterX = W * 0.5 + swayX + game.fx.shakeX;
  const vy = H * 0.43 + game.fx.pitchY + game.fx.shakeY;
  const FOV = Math.min(W, H * 1.65) * 0.62; // Slightly telephoto lens feel
  const vx = camCenterX - FOV * Math.tan(YAW_RAD); // Vanishing point of straight rails
  const RAIL_Y = -1.65;

  function proj(x, y, z) {
    const rx = x * cosY - z * sinY;
    const rz = x * sinY + z * cosY;
    const s = FOV / Math.max(0.5, rz);
    return { x: camCenterX + rx * s, y: vy - y * s, s };
  }

  /* --- A. NIGHT SKY & DISTANT CITY SKYLINE (Darker Midnight Atmosphere) --- */
  // Smooth station proximity brightness (0 outside stations, 1 when passing through A/B/C)
  function getStationProximity(pos) {
    const stations = [ROUTE.STATION_A, ROUTE.STATION_B, ROUTE.STATION_C];
    let best = 0;
    for (let i = 0; i < stations.length; i++) {
      const st = stations[i];
      if (pos >= st.start && pos <= st.end) return 1.0;
      const d = pos < st.start ? st.start - pos : pos - st.end;
      if (d < 90) best = Math.max(best, 1 - d / 90);
    }
    return best;
  }
  const inStationLight = isIdle ? 0 : getStationProximity(basePos);
  const parallelLight = isIdle ? 0 : game.fx.parallelGlow;

  // Blit cached night sky + stars + city skyline in 1 drawImage call
  const skyCache = ensureSkyCache(W, H);
  const skyShiftY = Math.round(vy - H * 0.43);
  ctx.fillStyle = '#000103';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(skyCache, 0, skyShiftY, W, H);

  // Blinking aviation beacons only (using pre-rendered sprite)
  const horizonY = vy + 6;
  for (let i = 0; i < SKYLINE_BUILDINGS.length; i++) {
    const b = SKYLINE_BUILDINGS[i];
    if (!b.hasBeacon) continue;
    if (Math.sin(game.wallTime * 2.6 + b.beaconPhase) > 0.15) {
      const cx = (b.x + b.w * 0.5) * W;
      const cy = horizonY - b.h * H - 2;
      ctx.drawImage(GLOW_SPRITES.beacon, cx - 7, cy - 7, 14, 14);
      ctx.fillStyle = '#ff5a72';
      ctx.fillRect(cx - 1, cy - 1, 2, 2);
    }
  }

  /* --- B. BACK-TO-FRONT SLICE RENDERING ENGINE (STEP = 8, FAR_Z = 520) --- */
  const STEP = 8;
  const FAR_Z = 520;
  const startIdx = Math.floor((camPos + FAR_Z) / STEP);
  const overheadStartIdx = Math.min(startIdx, Math.floor((camPos + 320) / STEP));
  const endIdx = Math.floor((camPos + 1.2) / STEP);

  // Collect pilot lamps & bright signals to add crisp post-atmosphere bloom
  const pilotLampGlows = [];
  const signalLampGlows = [];

  function getStationAt(zMid) {
    if (zMid >= ROUTE.STATION_A.start && zMid <= ROUTE.STATION_A.end) return 'A';
    if (zMid >= ROUTE.STATION_B.start && zMid <= ROUTE.STATION_B.end) return 'B';
    if (zMid >= ROUTE.STATION_C.start && zMid <= ROUTE.STATION_C.end) return 'C';
    return null;
  }

  function overlapsAnyStation(z0, z1) {
    const sts = [ROUTE.STATION_A, ROUTE.STATION_B, ROUTE.STATION_C];
    for (let i = 0; i < sts.length; i++) {
      if (z1 >= sts[i].start && z0 <= sts[i].end) return true;
    }
    return false;
  }

  function drawQuad(p1, p2, p3, p4, fillStyle, strokeStyle, lineWidth) {
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth || 1;
      ctx.stroke();
    }
  }

  // Draw rails + sleepers on any track given X(z) and Y(z)
  function drawTrackRails(segNear, segFar, getX, getY, isSelf, isBrightZone, drawSleeper, isInnerTrack) {
    const zFar = segFar - camPos;
    const zNear = Math.max(1.2, segNear - camPos);
    if (zFar <= 1.2 || zFar <= zNear + 0.001) return;

    // Quadratic distance fog curve: crisp foreground, rapidly darkening into midnight fog in the distance
    const rawFade = Math.max(0, Math.min(1, 1 - zNear / FAR_Z));
    const fade = Math.max(0.02, rawFade * rawFade);
    const xN = getX(segNear);
    const yN = RAIL_Y + getY(segNear);
    const xF = getX(segFar);
    const yF = RAIL_Y + getY(segFar);

    if (drawSleeper && zNear < 100) {
      // 現状の3倍密度（8mスライスあたり9本 ≒ 約0.89m間隔）を前方100m範囲のみ一括strokeで高速描画
      const SLEEPER_COUNT = 9;
      const sleeperFarZ = Math.min(100, segNear + STEP - camPos);
      const midSz = (zNear + sleeperFarZ) * 0.5;
      const farFade = midSz > 78 ? Math.max(0, (100 - midSz) / 22) : 1.0;
      const nearFade = midSz < 10 ? Math.max(0, (midSz - 2.0) / 8.0) : 1.0;
      const sAlpha = 0.58 * farFade * nearFade;
      if (sAlpha > 0.01) {
        const sFade = Math.max(0.08, Math.min(1, 1 - midSz / 120));
        const refProj = proj(xN, yN, Math.max(2.0, midSz));
        ctx.strokeStyle = `rgba(${Math.round(52 * sFade)}, ${Math.round(58 * sFade)}, ${Math.round(72 * sFade)}, ${sAlpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(0.8, 0.11 * refProj.s);
        ctx.beginPath();
        for (let sk = 0; sk < SLEEPER_COUNT; sk++) {
          const sWz = segNear + sk * (STEP / SLEEPER_COUNT);
          const sz = sWz - camPos;
          if (sz <= 2.0 || sz >= 100) continue;
          const sx = getX(sWz);
          const sy = RAIL_Y + getY(sWz);
          const slL = proj(sx - 0.86, sy, sz);
          const slR = proj(sx + 0.86, sy, sz);
          ctx.moveTo(slL.x, slL.y);
          ctx.lineTo(slR.x, slR.y);
        }
        ctx.stroke();
      }
    }

    // Narrow Gauge 1067mm (half-gauge = 0.5335m)
    const railNL = proj(xN - 0.5335, yN + 0.14, zNear);
    const railFL = proj(xF - 0.5335, yF + 0.14, zFar);
    const railNR = proj(xN + 0.5335, yN + 0.14, zNear);
    const railFR = proj(xF + 0.5335, yF + 0.14, zFar);

    // Self headlight glint + Rival headlight illumination ahead of rival nose on inner track!
    let headlightNear = isSelf ? Math.pow(Math.max(0, 1 - Math.max(0, segNear - basePos) / 52), 1.75) : 0;
    if (isInnerTrack && !isIdle) {
      const aheadOfRival = segNear - game.rival.pos;
      if (aheadOfRival >= -2 && aheadOfRival <= 58) {
        const rivalBeam = Math.pow(Math.max(0, 1 - Math.max(0, aheadOfRival) / 58), 1.6);
        headlightNear = Math.max(headlightNear, rivalBeam * 0.88);
      }
    }

    const stationBoost = isBrightZone ? Math.max(0.32, fade * 0.85) : 0;
    const alpha = Math.min(0.96, Math.max(0.14 * fade, headlightNear * 0.96, stationBoost));
    const rC = Math.round(135 + headlightNear * 115 + (isBrightZone ? 45 : 0));
    const gC = Math.round(165 + headlightNear * 85 + (isBrightZone ? 40 : 0));
    const bC = Math.round(195 + headlightNear * 55 + (isBrightZone ? 30 : 0));

    ctx.strokeStyle = `rgba(${Math.min(255, rC)}, ${Math.min(255, gC)}, ${Math.min(255, bC)}, ${alpha.toFixed(3)})`;
    ctx.lineWidth = Math.max(1.0, Math.min(3.6, 0.075 * railNL.s));
    ctx.beginPath();
    ctx.moveTo(railFL.x, railFL.y);
    ctx.lineTo(railNL.x, railNL.y);
    ctx.moveTo(railFR.x, railFR.y);
    ctx.lineTo(railNR.x, railNR.y);
    ctx.stroke();
  }

  // Draw one slice of a multi-car train (Rival, Preceding, or Downbound Opposing) clipped strictly to [sNear, sFar]
  function drawTrainInSlice(sNear, sFar, trainHeadPos, numCars, getX, getY, isRival, isOpposing = false) {
    const halfW = 1.38;
    const floorH = 0.34;
    const roofH = 3.22;

    // Draw strictly back-to-front: ci = 0 (farthest lead car) -> numCars - 1 (nearest tail car)
    // Prevents farther car's rear coupler face from overlapping nearer car's side wall!
    for (let ci = 0; ci < numCars; ci++) {
      const carNose = trainHeadPos - ci * (TRAIN_SPEC.CAR_LEN + TRAIN_SPEC.CAR_GAP);
      const carTail = carNose - TRAIN_SPEC.CAR_LEN;
      if (carNose <= sNear || carTail >= sFar) continue;

      const cNear = Math.max(sNear, carTail);
      const cFar = Math.min(sFar, carNose);
      const zNear = Math.max(1.2, cNear - camPos);
      const zFar = cFar - camPos;
      if (zFar <= 1.2 || zFar <= zNear + 0.001) continue;

      const fade = Math.max(0.14, Math.min(1, 1 - zNear / FAR_Z));
      // Rigid-body linear interpolation between car tail & nose prevents 8m-slice waving on curves/grades!
      const carXTail = getX(carTail);
      const carXNose = getX(carNose);
      const carYTail = getY(carTail);
      const carYNose = getY(carNose);
      const rigidX = (z) => carXTail + (carXNose - carXTail) * ((z - carTail) / TRAIN_SPEC.CAR_LEN);
      const rigidY = (z) => carYTail + (carYNose - carYTail) * ((z - carTail) / TRAIN_SPEC.CAR_LEN);

      const xN = rigidX(cNear);
      const yN = RAIL_Y + rigidY(cNear);
      const xF = rigidX(cFar);
      const yF = RAIL_Y + rigidY(cFar);

      // Roof (visible when rival descends at 2400m-3200m)
      const rNL = proj(xN - halfW, yN + roofH, zNear);
      const rNR = proj(xN + halfW, yN + roofH, zNear);
      const rFL = proj(xF - halfW, yF + roofH, zFar);
      const rFR = proj(xF + halfW, yF + roofH, zFar);
      if (yN + roofH < 0.25 || yF + roofH < 0.25) {
        drawQuad(
          rFL, rFR, rNR, rNL,
          `rgba(${Math.round(52 * fade)}, ${Math.round(64 * fade)}, ${Math.round(86 * fade)}, 0.98)`
        );
      }

      // Central Rooftop Cooler Box (1 per car at 6.5m..13.5m, with near end-cap polygon!)
      {
        const clStart = carTail + 6.5;
        const clEnd = carTail + 13.5;
        const cl0 = Math.max(cNear, clStart);
        const cl1 = Math.min(cFar, clEnd);
        if (cl1 > cl0 + 0.04) {
          const czN = Math.max(1.2, cl0 - camPos);
          const czF = cl1 - camPos;
          const cxN = rigidX(cl0);
          const cyN = RAIL_Y + rigidY(cl0);
          const cxF = rigidX(cl1);
          const cyF = RAIL_Y + rigidY(cl1);
          const cHalfW = 0.72;
          const cH = 0.44;
          // Cooler left side wall
          drawQuad(
            proj(cxF - cHalfW, cyF + roofH + cH, czF),
            proj(cxN - cHalfW, cyN + roofH + cH, czN),
            proj(cxN - cHalfW, cyN + roofH, czN),
            proj(cxF - cHalfW, cyF + roofH, czF),
            `rgba(${Math.round(92 * fade + 24)}, ${Math.round(98 * fade + 26)}, ${Math.round(110 * fade + 30)}, 0.98)`,
            `rgba(42, 48, 60, ${(0.7 * fade).toFixed(2)})`,
            0.8
          );
          // Cooler top lid (visible when dipping down)
          if (cyN + roofH + cH < 0.35 || cyF + roofH + cH < 0.35) {
            drawQuad(
              proj(cxF - cHalfW, cyF + roofH + cH, czF),
              proj(cxF + cHalfW, cyF + roofH + cH, czF),
              proj(cxN + cHalfW, cyN + roofH + cH, czN),
              proj(cxN - cHalfW, cyN + roofH + cH, czN),
              `rgba(${Math.round(112 * fade + 28)}, ${Math.round(118 * fade + 30)}, ${Math.round(130 * fade + 34)}, 0.96)`
            );
          }
          // Cooler near end-cap polygon (closes the front/near face of the cooler box!)
          if (clStart >= sNear && clStart < sFar && clStart - camPos > 1.2) {
            const capZ = clStart - camPos;
            const capX = rigidX(clStart);
            const capY = RAIL_Y + rigidY(clStart);
            drawQuad(
              proj(capX - cHalfW, capY + roofH + cH, capZ),
              proj(capX + cHalfW, capY + roofH + cH, capZ),
              proj(capX + cHalfW, capY + roofH, capZ),
              proj(capX - cHalfW, capY + roofH, capZ),
              `rgba(${Math.round(74 * fade + 20)}, ${Math.round(80 * fade + 22)}, ${Math.round(92 * fade + 26)}, 0.99)`,
              `rgba(42, 48, 60, ${(0.75 * fade).toFixed(2)})`,
              0.8
            );
          }
        }
      }

      // Single-Arm Pantographs ("＜ ＞" outward pair on 2nd car ci===1 and 2nd-to-last car ci===numCars-2)
      if (ci === 1 || ci === numCars - 2) {
        const pantoSpecs = [
          { zLocal: 3.6, dir: -1 },  // Rear-facing ＜
          { zLocal: 16.4, dir: 1 }   // Front-facing ＞
        ];
        for (let pi = 0; pi < pantoSpecs.length; pi++) {
          const pzW = carTail + pantoSpecs[pi].zLocal;
          if (pzW > sNear && pzW <= sFar) {
            const pz = pzW - camPos;
            if (pz > 1.4 && pz < FAR_Z) {
              const dir = pantoSpecs[pi].dir;
              const px = getX(pzW);
              const py = RAIL_Y + getY(pzW) + roofH;
              const pBase = proj(px, py + 0.06, pz);
              const pKnee = proj(px, py + 0.58, Math.max(1.2, pz + dir * 0.85));
              const pTop = proj(px, py + 1.06, pz);
              const pShoeL = proj(px - 0.56, py + 1.06, pz);
              const pShoeR = proj(px + 0.56, py + 1.06, pz);

              ctx.strokeStyle = `rgba(${Math.round(165 * fade + 40)}, ${Math.round(176 * fade + 42)}, ${Math.round(196 * fade + 46)}, ${(0.92 * fade + 0.08).toFixed(2)})`;
              ctx.lineWidth = Math.max(1.1, 0.075 * pBase.s);
              ctx.lineCap = 'round';
              ctx.lineJoin = 'round';
              ctx.beginPath();
              ctx.moveTo(pBase.x, pBase.y);
              ctx.lineTo(pKnee.x, pKnee.y);
              ctx.lineTo(pTop.x, pTop.y);
              ctx.stroke();

              // Collector shoe bar (摺板)
              ctx.lineWidth = Math.max(1.4, 0.095 * pTop.s);
              ctx.beginPath();
              ctx.moveTo(pShoeL.x, pShoeL.y);
              ctx.lineTo(pShoeR.x, pShoeR.y);
              ctx.stroke();
            }
          }
        }
      }

      // Left side wall (facing player at x=0, visible whenever car is to our right)
      if (xN > 0.6 || xF > 0.6) {
        const sNT = proj(xN - halfW, yN + roofH, zNear);
        const sNB = proj(xN - halfW, yN + floorH, zNear);
        const sFT = proj(xF - halfW, yF + roofH, zFar);
        const sFB = proj(xF - halfW, yF + floorH, zFar);

        // Modern stainless-steel commuter EMU body
        const bodyCol = `rgba(${Math.round(86 * fade + 28)}, ${Math.round(92 * fade + 30)}, ${Math.round(104 * fade + 34)}, 0.99)`;
        drawQuad(sFT, sNT, sNB, sFB, bodyCol);

        // Dark underframe equipment skirt below car floor
        const ufNT = proj(xN - halfW + 0.08, yN + floorH, zNear);
        const ufNB = proj(xN - halfW + 0.08, yN + 0.06, zNear);
        const ufFT = proj(xF - halfW + 0.08, yF + floorH, zFar);
        const ufFB = proj(xF - halfW + 0.08, yF + 0.06, zFar);
        drawQuad(ufFT, ufNT, ufNB, ufFB, `rgba(${Math.round(16 * fade + 5)}, ${Math.round(20 * fade + 6)}, ${Math.round(28 * fade + 8)}, 0.98)`);

        // Helper to draw a clipped rectangular feature on the left side wall
        function drawSideRect(localStart, localEnd, yLo, yHi, fillCol, strokeCol, xOff = -0.015) {
          const w0 = Math.max(cNear, carTail + localStart);
          const w1 = Math.min(cFar, carTail + localEnd);
          if (w1 <= w0 + 0.03) return;
          const wzN = Math.max(1.2, w0 - camPos);
          const wzF = w1 - camPos;
          const wxN = rigidX(w0) - halfW + xOff;
          const wyN = RAIL_Y + rigidY(w0);
          const wxF = rigidX(w1) - halfW + xOff;
          const wyF = RAIL_Y + rigidY(w1);
          drawQuad(
            proj(wxF, wyF + yHi, wzF),
            proj(wxN, wyN + yHi, wzN),
            proj(wxN, wyN + yLo, wzN),
            proj(wxF, wyF + yLo, wzF),
            fillCol,
            strokeCol,
            strokeCol ? 0.8 : 0
          );
        }

        // Band color: Rival (Inner) = #A59564 (165,149,100), Preceding (Outer) = #4A0000 (74,0,0)
        const bandCol = isRival
          ? `rgba(${Math.round(135 + 30 * fade)}, ${Math.round(121 + 28 * fade)}, ${Math.round(80 + 20 * fade)}, ${(0.94 * fade + 0.06).toFixed(2)})`
          : `rgba(${Math.round(52 + 22 * fade)}, 0, 0, ${(0.94 * fade + 0.06).toFixed(2)})`;

        // 1. Upper roofline continuous stripe
        drawSideRect(0.05, 19.95, 2.82, 2.98, bandCol);

        // Fast lightweight side-wall path for opposing (downbound) trains (~80% fewer draw calls!)
        if (isOpposing) {
          drawSideRect(0.15, 19.85, 0.96, 1.32, bandCol);
          const oppWinCol = `rgba(255, 238, 188, ${(0.75 + 0.20 * fade).toFixed(2)})`;
          drawSideRect(1.0, 4.6, 1.52, 2.52, oppWinCol);
          drawSideRect(5.6, 9.4, 1.52, 2.52, oppWinCol);
          drawSideRect(10.6, 14.4, 1.52, 2.52, oppWinCol);
          drawSideRect(15.4, 19.0, 1.52, 2.52, oppWinCol);
        } else {
        // 2. Central side LED destination display embedded in upper band
        drawSideRect(9.35, 10.65, 2.80, 2.97, `rgba(18, 22, 30, 0.98)`, `rgba(160, 175, 195, ${(0.5 * fade).toFixed(2)})`, -0.02);
        drawSideRect(9.50, 10.50, 2.84, 2.93, `rgba(255, 210, 120, ${(0.72 * fade + 0.15).toFixed(2)})`, null, -0.022);

        const isLeadCar = ci === 0;
        const isTailCarSide = ci === numCars - 1;

        // 3. Waist belt segments (lowered to match expanded passenger windows, interrupted by doors)
        const waistSegments = [
          [0.15, 2.35],
          [3.85, 7.15],
          [8.65, 11.35],
          [12.85, 16.15],
          [17.65, 19.85]
        ];
        for (let wi = 0; wi < waistSegments.length; wi++) {
          drawSideRect(waistSegments[wi][0], waistSegments[wi][1], 0.96, 1.32, bandCol);
        }

        // 4. End-car thin yellow safety lines + fall-prevention hood (転落防止幌) on gangway ends
        const endSafeCol = `rgba(245, 215, 65, ${(0.85 * fade).toFixed(2)})`;
        const hoodCol = `rgba(${Math.round(32 * fade + 10)}, ${Math.round(36 * fade + 12)}, ${Math.round(44 * fade + 14)}, 0.96)`;
        const hoodRimCol = `rgba(${Math.round(58 * fade + 16)}, ${Math.round(64 * fade + 18)}, ${Math.round(76 * fade + 22)}, 0.90)`;
        if (!isTailCarSide) {
          drawSideRect(0.02, 0.16, 0.44, 2.80, endSafeCol);
          // Fall-prevention hood bridging half of the 0.5m coupler gap at rear
          drawSideRect(-0.26, 0.02, 0.55, 2.68, hoodCol, hoodRimCol, 0.03);
        }
        if (!isLeadCar) {
          drawSideRect(19.84, 19.98, 0.44, 2.80, endSafeCol);
          // Fall-prevention hood bridging half of the 0.5m coupler gap at front
          drawSideRect(19.98, 20.26, 0.55, 2.68, hoodCol, hoodRimCol, 0.03);
        }

        // 5. Large passenger windows (expanded downward to y=1.50; end windows replaced by unlit crew doors on lead/tail ends)
        const winCol = `rgba(255, 238, 188, ${(0.78 + 0.20 * fade).toFixed(2)})`;
        const winFrameCol = `rgba(42, 52, 68, ${(0.85 * fade + 0.1).toFixed(2)})`;
        const unlitCabGlass = `rgba(${Math.round(14 * fade + 5)}, ${Math.round(22 * fade + 8)}, ${Math.round(34 * fade + 12)}, 0.97)`;
        const crewDoorPanel = `rgba(${Math.round(98 * fade + 30)}, ${Math.round(104 * fade + 32)}, ${Math.round(116 * fade + 36)}, 0.99)`;

        // Helper to draw a clipped rounded-corner quad on the left side wall (for R-corner windows & door glass)
        function drawRoundedSideRect(localStart, localEnd, yLo, yHi, fillCol, strokeCol, xOff = -0.015, rFrac = 0.16) {
          // Far-train LOD: beyond 130m, use fast plain quad instead of rounded path
          if (zNear > 130) {
            drawSideRect(localStart, localEnd, yLo, yHi, fillCol, strokeCol, xOff);
            return;
          }
          const w0 = Math.max(cNear, carTail + localStart);
          const w1 = Math.min(cFar, carTail + localEnd);
          if (w1 <= w0 + 0.03) return;
          const wzN = Math.max(1.2, w0 - camPos);
          const wzF = w1 - camPos;
          const wxN = rigidX(w0) - halfW + xOff;
          const wyN = RAIL_Y + rigidY(w0);
          const wxF = rigidX(w1) - halfW + xOff;
          const wyF = RAIL_Y + rigidY(w1);
          const p0 = proj(wxF, wyF + yHi, wzF);
          const p1 = proj(wxN, wyN + yHi, wzN);
          const p2 = proj(wxN, wyN + yLo, wzN);
          const p3 = proj(wxF, wyF + yLo, wzF);
          const pts = [p0, p1, p2, p3];
          const r = Math.min(0.28, rFrac);
          ctx.beginPath();
          for (let k = 0; k < 4; k++) {
            const prev = pts[(k + 3) % 4];
            const curr = pts[k];
            const next = pts[(k + 1) % 4];
            const ax = curr.x + (prev.x - curr.x) * r;
            const ay = curr.y + (prev.y - curr.y) * r;
            const bx = curr.x + (next.x - curr.x) * r;
            const by = curr.y + (next.y - curr.y) * r;
            if (k === 0) ctx.moveTo(ax, ay);
            else ctx.lineTo(ax, ay);
            ctx.quadraticCurveTo(curr.x, curr.y, bx, by);
          }
          ctx.closePath();
          if (fillCol) { ctx.fillStyle = fillCol; ctx.fill(); }
          if (strokeCol) { ctx.strokeStyle = strokeCol; ctx.lineWidth = 0.85; ctx.stroke(); }
        }

        // Rear end of car: crew cab door (unlit) on tail car, else small lit passenger window
        if (isTailCarSide) {
          drawSideRect(0.45, 1.40, 0.48, 2.70, crewDoorPanel, winFrameCol, -0.012);
          drawRoundedSideRect(0.60, 1.25, 1.62, 2.54, unlitCabGlass, winFrameCol, -0.018, 0.16);
        } else {
          drawRoundedSideRect(0.55, 1.95, 1.50, 2.66, winCol, winFrameCol, -0.015, 0.14);
        }

        // 3 wide double-pane passenger windows between doors (R-cornered, expanded downward to y=1.50)
        const midWins = [
          [4.35, 6.65],
          [9.05, 10.95],
          [13.35, 15.65]
        ];
        for (let wi = 0; wi < midWins.length; wi++) {
          const s = midWins[wi][0];
          const e = midWins[wi][1];
          drawRoundedSideRect(s, e, 1.50, 2.66, winCol, winFrameCol, -0.015, 0.12);
          const mid = (s + e) * 0.5;
          drawSideRect(mid - 0.04, mid + 0.04, 1.50, 2.66, winFrameCol, null, -0.02);
        }

        // Front end of car: crew cab door (unlit) on lead car, else small lit passenger window
        if (isLeadCar) {
          drawSideRect(18.60, 19.55, 0.48, 2.70, crewDoorPanel, winFrameCol, -0.012);
          drawRoundedSideRect(18.75, 19.40, 1.62, 2.54, unlitCabGlass, winFrameCol, -0.018, 0.16);
        } else {
          drawRoundedSideRect(18.05, 19.45, 1.50, 2.66, winCol, winFrameCol, -0.015, 0.14);
        }

        // 6. Four double-leaf stainless sliding doors with R-cornered twin glass panes & center seam
        const doorPositions = [2.40, 7.20, 11.40, 16.20]; // each 1.40m wide
        const doorPanelCol = `rgba(${Math.round(108 * fade + 32)}, ${Math.round(114 * fade + 34)}, ${Math.round(126 * fade + 38)}, 0.99)`;
        const doorSeamCol = `rgba(28, 36, 48, ${(0.85 * fade + 0.1).toFixed(2)})`;
        const doorGlassCol = `rgba(255, 234, 178, ${(0.72 + 0.22 * fade).toFixed(2)})`;
        for (let di = 0; di < doorPositions.length; di++) {
          const ds = doorPositions[di];
          const de = ds + 1.40;
          const dMid = ds + 0.70;
          drawSideRect(ds, de, 0.46, 2.74, doorPanelCol, doorSeamCol, -0.012);
          drawSideRect(dMid - 0.03, dMid + 0.03, 0.46, 2.74, doorSeamCol, null, -0.016);
          drawRoundedSideRect(ds + 0.14, dMid - 0.12, 1.70, 2.62, doorGlassCol, doorSeamCol, -0.018, 0.18);
          drawRoundedSideRect(dMid + 0.12, de - 0.14, 1.70, 2.62, doorGlassCol, doorSeamCol, -0.018, 0.18);
        }

        // RIVAL SIDE PILOT LAMP (戸閉灯) positioned right beside the central LED destination display!
        if (isRival) {
          const lampWorldZ = carTail + 10.95;
          if (lampWorldZ > sNear && lampWorldZ <= sFar) {
            const lz = lampWorldZ - camPos;
            if (lz > 1.3 && lz < FAR_Z) {
              const lx = getX(lampWorldZ) - halfW - 0.04;
              const ly = RAIL_Y + getY(lampWorldZ) + 2.89;
              const lp = proj(lx, ly, lz);
              if (game.rival.doorsOpen) {
                pilotLampGlows.push({ x: lp.x, y: lp.y, s: lp.s, z: lz });
              } else {
                const r = Math.max(1.2, 0.065 * lp.s);
                ctx.fillStyle = 'rgba(42, 36, 30, 0.85)';
                ctx.beginPath();
                ctx.arc(lp.x, lp.y, r, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }
        } // end !isOpposing detailed side wall
      }

      // Rear end face (visible when carTail falls within this slice)
      if (carTail >= sNear && carTail < sFar && carTail - camPos > 1.2) {
        const tz = carTail - camPos;
        const tx = getX(carTail);
        const ty = RAIL_Y + getY(carTail);
        const eTL = proj(tx - halfW, ty + roofH, tz);
        const eTR = proj(tx + halfW, ty + roofH, tz);
        const eBR = proj(tx + halfW, ty + floorH, tz);
        const eBL = proj(tx - halfW, ty + floorH, tz);

        const isTailCar = ci === numCars - 1;
        // White FRP end mask on tail car; dark steel coupler end on intermediate cars
        const endCol = isTailCar
          ? `rgba(${Math.round(175 * fade + 42)}, ${Math.round(182 * fade + 45)}, ${Math.round(195 * fade + 48)}, 0.99)`
          : `rgba(${Math.round(24 * fade + 8)}, ${Math.round(28 * fade + 10)}, ${Math.round(36 * fade + 12)}, 0.98)`;
        drawQuad(eTL, eTR, eBR, eBL, endCol, `rgba(110, 140, 180, ${(0.28 * fade).toFixed(2)})`, 1);

        if (isTailCar) {
          // Commuter EMU Front/Rear Face Layout (unlit dark cab windows, offset gangway door, thin belt, lower taillights)
          const maskCol = `rgba(${Math.round(18 * fade + 7)}, ${Math.round(23 * fade + 9)}, ${Math.round(33 * fade + 12)}, 0.99)`;
          const darkGlass = `rgba(${Math.round(9 * fade + 3)}, ${Math.round(15 * fade + 5)}, ${Math.round(24 * fade + 8)}, 0.99)`;
          const frameLine = `rgba(74, 88, 112, ${(0.65 * fade + 0.12).toFixed(2)})`;

          // Full black-out upper mask frame
          drawQuad(
            proj(tx - 1.18, ty + 2.98, tz), proj(tx + 1.18, ty + 2.98, tz),
            proj(tx + 1.18, ty + 1.46, tz), proj(tx - 1.18, ty + 1.46, tz),
            maskCol
          );

          // Left symmetric unlit glass pane
          drawQuad(
            proj(tx - 1.12, ty + 2.86, tz), proj(tx - 0.44, ty + 2.86, tz),
            proj(tx - 0.44, ty + 1.66, tz), proj(tx - 1.12, ty + 1.66, tz),
            darkGlass, frameLine, 0.8
          );

          // Centered emergency gangway door (extends down to lower skirt)
          drawQuad(
            proj(tx - 0.34, ty + 2.74, tz), proj(tx + 0.34, ty + 2.74, tz),
            proj(tx + 0.34, ty + 0.72, tz), proj(tx - 0.34, ty + 0.72, tz),
            null, frameLine, 1.0
          );
          // Centered gangway door unlit window
          drawQuad(
            proj(tx - 0.26, ty + 2.64, tz), proj(tx + 0.26, ty + 2.64, tz),
            proj(tx + 0.26, ty + 1.68, tz), proj(tx - 0.26, ty + 1.68, tz),
            darkGlass, frameLine, 0.8
          );
          // Centered top LED destination display above gangway door
          drawQuad(
            proj(tx - 0.30, ty + 2.94, tz), proj(tx + 0.30, ty + 2.94, tz),
            proj(tx + 0.30, ty + 2.78, tz), proj(tx - 0.30, ty + 2.78, tz),
            `rgba(20, 14, 18, 0.96)`, `rgba(255, 110, 90, ${(0.35 * fade).toFixed(2)})`, 0.7
          );

          // Right symmetric unlit driver windshield
          drawQuad(
            proj(tx + 0.44, ty + 2.86, tz), proj(tx + 1.12, ty + 2.86, tz),
            proj(tx + 1.12, ty + 1.66, tz), proj(tx + 0.44, ty + 1.66, tz),
            darkGlass, frameLine, 0.8
          );

          // Thin horizontal front/rear belt stripe right below mask (#A59564 for Rival, #4A0000 for Preceding)
          drawQuad(
            proj(tx - 1.24, ty + 1.40, tz), proj(tx + 1.24, ty + 1.40, tz),
            proj(tx + 1.24, ty + 1.24, tz), proj(tx - 1.24, ty + 1.24, tz),
            isRival ? 'rgba(165, 149, 100, 0.95)' : 'rgba(74, 0, 0, 0.95)'
          );

          // Rear/Front Skirt (排障器) polygon below floorH (y = 0.06..0.36)
          const skirtCol = `rgba(${Math.round(52 * fade + 16)}, ${Math.round(58 * fade + 18)}, ${Math.round(68 * fade + 22)}, 0.99)`;
          drawQuad(
            proj(tx - 1.28, ty + 0.36, tz), proj(tx + 1.28, ty + 0.36, tz),
            proj(tx + 1.16, ty + 0.06, tz), proj(tx - 1.16, ty + 0.06, tz),
            skirtCol, `rgba(95, 110, 132, ${(0.45 * fade).toFixed(2)})`, 0.8
          );
          // Center coupler block on skirt
          drawQuad(
            proj(tx - 0.24, ty + 0.42, tz), proj(tx + 0.24, ty + 0.42, tz),
            proj(tx + 0.22, ty + 0.16, tz), proj(tx - 0.22, ty + 0.16, tz),
            `rgba(${Math.round(24 * fade + 8)}, ${Math.round(28 * fade + 10)}, ${Math.round(36 * fade + 12)}, 0.99)`
          );

          if (isOpposing) {
            // Downbound opposing train: 2 bright headlights at TOP-LEFT and TOP-RIGHT (using cached sprite)
            const hlL = proj(tx - 0.92, ty + 2.98, tz);
            const hlR = proj(tx + 0.92, ty + 2.98, tz);
            const hRad = Math.max(2.2, 0.12 * hlL.s);
            const hHalo = hRad * 6.0;
            ctx.drawImage(GLOW_SPRITES.white, hlL.x - hHalo, hlL.y - hHalo, hHalo * 2, hHalo * 2);
            ctx.drawImage(GLOW_SPRITES.white, hlR.x - hHalo, hlR.y - hHalo, hHalo * 2, hHalo * 2);
            ctx.fillStyle = '#fffef0';
            ctx.beginPath();
            ctx.arc(hlL.x, hlL.y, hRad, 0, Math.PI * 2);
            ctx.arc(hlR.x, hlR.y, hRad, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const tlL = proj(tx - 0.95, ty + 0.92, tz);
            const tlR = proj(tx + 0.95, ty + 0.92, tz);
            const rad = Math.max(2.0, 0.11 * tlL.s);
            const tHalo = rad * 4.8;
            ctx.drawImage(GLOW_SPRITES.red, tlL.x - tHalo, tlL.y - tHalo, tHalo * 2, tHalo * 2);
            ctx.drawImage(GLOW_SPRITES.red, tlR.x - tHalo, tlR.y - tHalo, tHalo * 2, tHalo * 2);
            ctx.fillStyle = '#ff6580';
            ctx.beginPath();
            ctx.arc(tlL.x, tlL.y, rad, 0, Math.PI * 2);
            ctx.arc(tlR.x, tlR.y, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  }

  // Draw track-parallel dummy station signboard (no text, hung from canopy parallel to rails)
  function drawParallelSignboard(signX, signZ, stripeCol, fade) {
    const z0 = signZ - 1.5 - camPos;
    const z1 = signZ + 1.5 - camPos;
    if (z1 <= 1.2 || z0 >= FAR_Z) return;
    const zn = Math.max(1.2, z0);
    const zf = z1;
    const yTop = 2.68;
    const yBot = 2.02;
    const roofY = 3.15;

    // Suspension hangers to canopy ceiling
    const h1T = proj(signX, roofY, zn + (zf - zn) * 0.22);
    const h1B = proj(signX, yTop, zn + (zf - zn) * 0.22);
    const h2T = proj(signX, roofY, zn + (zf - zn) * 0.78);
    const h2B = proj(signX, yTop, zn + (zf - zn) * 0.78);
    ctx.strokeStyle = `rgba(120, 138, 165, ${(0.75 * fade).toFixed(2)})`;
    ctx.lineWidth = Math.max(1, 0.04 * h1T.s);
    ctx.beginPath();
    ctx.moveTo(h1T.x, h1T.y); ctx.lineTo(h1B.x, h1B.y);
    ctx.moveTo(h2T.x, h2T.y); ctx.lineTo(h2B.x, h2B.y);
    ctx.stroke();

    // Illuminated white signboard panel (parallel to track)
    drawQuad(
      proj(signX, yTop, zf), proj(signX, yTop, zn),
      proj(signX, yBot, zn), proj(signX, yBot, zf),
      `rgba(235, 244, 255, ${(0.90 * fade).toFixed(2)})`,
      `rgba(160, 182, 210, ${(0.55 * fade).toFixed(2)})`,
      0.8
    );
    // Line-color stripe band (dummy graphic, no text)
    drawQuad(
      proj(signX - 0.01, yBot + 0.22, zf), proj(signX - 0.01, yBot + 0.22, zn),
      proj(signX - 0.01, yBot + 0.06, zn), proj(signX - 0.01, yBot + 0.06, zf),
      stripeCol
    );
    // Subtle abstract dummy station bar in upper center (no characters)
    const zMid0 = zn + (zf - zn) * 0.26;
    const zMid1 = zn + (zf - zn) * 0.74;
    drawQuad(
      proj(signX - 0.01, yBot + 0.44, zMid1), proj(signX - 0.01, yBot + 0.44, zMid0),
      proj(signX - 0.01, yBot + 0.34, zMid0), proj(signX - 0.01, yBot + 0.34, zMid1),
      `rgba(24, 38, 62, ${(0.62 * fade).toFixed(2)})`
    );
  }

  // Draw station platform segment (A & B = island, C = far right)
  function drawPlatformSlice(stationId, sNear, sFar, zNear, zFar, fade, idx, gridWzNear) {
    const pTopY = -0.82;
    const roofY = 3.15;

    if (stationId === 'C') {
      const pEdgeX = 5.65;
      const pBackX = 9.6;

      drawQuad(
        proj(pEdgeX, pTopY, zFar), proj(pBackX, pTopY, zFar),
        proj(pBackX, pTopY, zNear), proj(pEdgeX, pTopY, zNear),
        `rgba(${Math.round(140 * fade)}, ${Math.round(150 * fade)}, ${Math.round(168 * fade)}, 0.96)`
      );
      drawQuad(
        proj(pEdgeX + 0.18, pTopY + 0.01, zFar), proj(pEdgeX + 0.44, pTopY + 0.01, zFar),
        proj(pEdgeX + 0.44, pTopY + 0.01, zNear), proj(pEdgeX + 0.18, pTopY + 0.01, zNear),
        `rgba(${Math.round(248 * fade)}, ${Math.round(200 * fade)}, ${Math.round(48 * fade)}, 0.95)`
      );
      drawQuad(
        proj(pEdgeX, pTopY, zFar), proj(pEdgeX, RAIL_Y, zFar),
        proj(pEdgeX, RAIL_Y, zNear), proj(pEdgeX, pTopY, zNear),
        `rgba(${Math.round(58 * fade)}, ${Math.round(66 * fade)}, ${Math.round(82 * fade)}, 0.98)`
      );
      drawQuad(
        proj(pBackX, roofY, zFar), proj(pBackX, pTopY, zFar),
        proj(pBackX, pTopY, zNear), proj(pBackX, roofY, zNear),
        `rgba(${Math.round(32 * fade)}, ${Math.round(46 * fade)}, ${Math.round(70 * fade)}, 0.78)`
      );
      drawQuad(
        proj(pEdgeX - 0.1, roofY, zFar), proj(pBackX + 0.2, roofY, zFar),
        proj(pBackX + 0.2, roofY, zNear), proj(pEdgeX - 0.1, roofY, zNear),
        `rgba(${Math.round(72 * fade)}, ${Math.round(84 * fade)}, ${Math.round(108 * fade)}, 0.94)`
      );

      if (Math.abs(sNear - gridWzNear) < 0.05) {
        const l1 = proj(pEdgeX + 1.0, roofY - 0.06, zNear);
        const l2 = proj(pBackX - 0.9, roofY - 0.06, zNear);
        ctx.strokeStyle = `rgba(235, 248, 255, ${Math.min(1, fade * 1.15).toFixed(2)})`;
        ctx.lineWidth = Math.max(1.4, 0.11 * l1.s);
        ctx.beginPath();
        ctx.moveTo(l1.x, l1.y);
        ctx.lineTo(l2.x, l2.y);
        ctx.stroke();

        if (idx % 2 === 0 && sNear - camPos > 1.2) {
          const cT = proj(pEdgeX + 2.4, roofY, zNear);
          const cB = proj(pEdgeX + 2.4, pTopY, zNear);
          ctx.strokeStyle = `rgba(${Math.round(135 * fade)}, ${Math.round(150 * fade)}, ${Math.round(176 * fade)}, 0.95)`;
          ctx.lineWidth = Math.max(1.5, 0.22 * cT.s);
          ctx.beginPath();
          ctx.moveTo(cT.x, cT.y);
          ctx.lineTo(cB.x, cB.y);
          ctx.stroke();
        }
      }

      // 3 equally spaced track-parallel dummy signboards at Station C
      const cSigns = [3850, 3900, 3950];
      for (let si = 0; si < cSigns.length; si++) {
        if (cSigns[si] > sNear && cSigns[si] <= sFar) {
          drawParallelSignboard(pEdgeX + 1.6, cSigns[si], `rgba(38, 195, 255, ${(0.95 * fade).toFixed(2)})`, fade);
        }
      }

      // Near end-cap polygon at Station C entrance (3800m)
      if (3800 >= sNear && 3800 < sFar && 3800 - camPos > 1.2) {
        const cz = 3800 - camPos;
        drawQuad(
          proj(pEdgeX, pTopY, cz), proj(pBackX, pTopY, cz),
          proj(pBackX, RAIL_Y, cz), proj(pEdgeX, RAIL_Y, cz),
          `rgba(${Math.round(68 * fade)}, ${Math.round(78 * fade)}, ${Math.round(96 * fade)}, 0.99)`
        );
      }
    } else if (stationId === 'A' || stationId === 'B') {
      // Island Platform:
      // Station A: Outer Main (0m) [Platform 1.55..5.25] Inner Track (6.8m)
      // Station B: Outer Siding (3.8m) [Platform 5.25..8.20] Inner Track (9.6m)
      const pL = stationId === 'A' ? 1.55 : 5.25;
      const pR = stationId === 'A' ? 5.25 : 8.20;
      const signPositions = stationId === 'A' ? [850, 900, 950] : [2150, 2200, 2250];
      const signStripe = stationId === 'A'
        ? `rgba(56, 214, 255, ${(0.95 * fade).toFixed(2)})`
        : `rgba(38, 240, 146, ${(0.95 * fade).toFixed(2)})`;

      drawQuad(
        proj(pL, pTopY, zFar), proj(pR, pTopY, zFar),
        proj(pR, pTopY, zNear), proj(pL, pTopY, zNear),
        `rgba(${Math.round(142 * fade)}, ${Math.round(152 * fade)}, ${Math.round(170 * fade)}, 0.97)`
      );
      drawQuad(
        proj(pL + 0.14, pTopY + 0.01, zFar), proj(pL + 0.36, pTopY + 0.01, zFar),
        proj(pL + 0.36, pTopY + 0.01, zNear), proj(pL + 0.14, pTopY + 0.01, zNear),
        `rgba(${Math.round(248 * fade)}, ${Math.round(202 * fade)}, ${Math.round(52 * fade)}, 0.96)`
      );
      drawQuad(
        proj(pR - 0.36, pTopY + 0.01, zFar), proj(pR - 0.14, pTopY + 0.01, zFar),
        proj(pR - 0.14, pTopY + 0.01, zNear), proj(pR - 0.36, pTopY + 0.01, zNear),
        `rgba(${Math.round(248 * fade)}, ${Math.round(202 * fade)}, ${Math.round(52 * fade)}, 0.96)`
      );
      drawQuad(
        proj(pL, pTopY, zFar), proj(pL, RAIL_Y, zFar),
        proj(pL, RAIL_Y, zNear), proj(pL, pTopY, zNear),
        `rgba(${Math.round(62 * fade)}, ${Math.round(72 * fade)}, ${Math.round(92 * fade)}, 0.98)`
      );

      // Platform Safety Fence (ホーム柵: 白い壁) at both ends (~1 car = 20m) on Outer Up Track side
      const stObj = stationId === 'A' ? ROUTE.STATION_A : ROUTE.STATION_B;
      const fenceRanges = [
        [stObj.start, stObj.start + 20],
        [stObj.end - 20, stObj.end]
      ];
      for (let fi = 0; fi < fenceRanges.length; fi++) {
        const fNear = Math.max(sNear, fenceRanges[fi][0]);
        const fFar = Math.min(sFar, fenceRanges[fi][1]);
        if (fFar > fNear + 0.05) {
          const fzN = Math.max(1.2, fNear - camPos);
          const fzF = fFar - camPos;
          if (fzF > fzN + 0.001) {
            const fenceX = pL + 0.08;
            const fenceTopY = pTopY + 1.15;
            const fenceCol = `rgba(${Math.round(215 * fade + 32)}, ${Math.round(222 * fade + 30)}, ${Math.round(230 * fade + 24)}, 0.97)`;
            const fenceEdge = `rgba(${Math.round(110 * fade + 24)}, ${Math.round(122 * fade + 26)}, ${Math.round(140 * fade + 28)}, 0.85)`;
            drawQuad(
              proj(fenceX, fenceTopY, fzF), proj(fenceX, pTopY, fzF),
              proj(fenceX, pTopY, fzN), proj(fenceX, fenceTopY, fzN),
              fenceCol, fenceEdge, 0.8
            );
          }
        }
      }
      drawQuad(
        proj(pL - 0.25, roofY, zFar), proj(pR + 0.25, roofY, zFar),
        proj(pR + 0.25, roofY, zNear), proj(pL - 0.25, roofY, zNear),
        `rgba(${Math.round(70 * fade)}, ${Math.round(82 * fade)}, ${Math.round(106 * fade)}, 0.94)`
      );

      if (Math.abs(sNear - gridWzNear) < 0.05) {
        const l1 = proj(pL + 0.6, roofY - 0.06, zNear);
        const l2 = proj(pR - 0.6, roofY - 0.06, zNear);
        ctx.strokeStyle = `rgba(240, 250, 255, ${Math.min(1, fade * 1.15).toFixed(2)})`;
        ctx.lineWidth = Math.max(1.4, 0.11 * l1.s);
        ctx.beginPath();
        ctx.moveTo(l1.x, l1.y);
        ctx.lineTo(l2.x, l2.y);
        ctx.stroke();

        if (idx % 2 === 0 && sNear - camPos > 1.2) {
          const cT = proj((pL + pR) * 0.5, roofY, zNear);
          const cB = proj((pL + pR) * 0.5, pTopY, zNear);
          ctx.strokeStyle = `rgba(${Math.round(145 * fade)}, ${Math.round(160 * fade)}, ${Math.round(188 * fade)}, 0.95)`;
          ctx.lineWidth = Math.max(1.8, 0.24 * cT.s);
          ctx.beginPath();
          ctx.moveTo(cT.x, cT.y);
          ctx.lineTo(cB.x, cB.y);
          ctx.stroke();
        }
      }

      // 3 equally spaced track-parallel dummy signboards along island centerline
      const signX = (pL + pR) * 0.5;
      for (let si = 0; si < signPositions.length; si++) {
        if (signPositions[si] > sNear && signPositions[si] <= sFar) {
          drawParallelSignboard(signX, signPositions[si], signStripe, fade);
        }
      }

      // Near end-cap polygon at Station A (800m) / Station B (2100m) platform entrance
      const stStart = stationId === 'A' ? ROUTE.STATION_A.start : ROUTE.STATION_B.start;
      if (stStart >= sNear && stStart < sFar && stStart - camPos > 1.2) {
        const cz = stStart - camPos;
        drawQuad(
          proj(pL, pTopY, cz), proj(pR, pTopY, cz),
          proj(pR, RAIL_Y, cz), proj(pL, RAIL_Y, cz),
          `rgba(${Math.round(72 * fade)}, ${Math.round(82 * fade)}, ${Math.round(102 * fade)}, 0.99)`
        );
        // Subtle platform end safety railing
        drawQuad(
          proj(pL + 0.1, pTopY + 0.95, cz), proj(pR - 0.1, pTopY + 0.95, cz),
          proj(pR - 0.1, pTopY + 0.85, cz), proj(pL + 0.1, pTopY + 0.85, cz),
          `rgba(${Math.round(135 * fade)}, ${Math.round(150 * fade)}, ${Math.round(176 * fade)}, 0.90)`
        );
      }
    }
  }

  // Draw sleek single-beam aesthetic catenary gantry (美観形・角R・ビーム1本)
  // Automatically separates into Outer + Sunken Inner gantries on 2400m-3200m grade separation!
  // mode: 'rightMast' (Pass 1 BEHIND rival) | 'innerSunkenOverhead' (Pass 2B OVER rival, BEHIND retaining wall) | 'overhead' (Pass 5)
  function drawCatenaryGantry(wz, z, fade, inX, inY, hasStation, mode = 'overhead') {
    if (z <= 1.6 || z > 320) return;
    const isSunken = inY < -0.12;
    const cornerR = 0.65;
    const col = `rgba(${Math.round(58 * fade + 12)}, ${Math.round(70 * fade + 15)}, ${Math.round(92 * fade + 20)}, ${(0.88 * fade + 0.08).toFixed(2)})`;
    ctx.strokeStyle = col;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (isSunken) {
      const innerBeamY = RAIL_Y + inY + 5.15;
      const innerLeftX = 2.25;
      const innerRightX = inX + 2.28;

      if (mode === 'rightMast') {
        // Sunken Inner Gantry RIGHT mast (Pass 1, BEHIND Rival Train)
        const pRT_in = proj(innerRightX - cornerR, innerBeamY, z);
        const pRT = proj(innerRightX, innerBeamY, z);
        const pRT_dn = proj(innerRightX, innerBeamY - cornerR, z);
        const pRB = proj(innerRightX, RAIL_Y + inY - 0.04, z);
        ctx.lineWidth = Math.max(1.1, 0.22 * pRT.s);
        ctx.beginPath();
        ctx.moveTo(pRT_in.x, pRT_in.y);
        ctx.quadraticCurveTo(pRT.x, pRT.y, pRT_dn.x, pRT_dn.y);
        ctx.lineTo(pRB.x, pRB.y);
        ctx.stroke();
        return;
      }

      if (mode === 'innerSunkenOverhead') {
        // Sunken Inner Gantry LEFT mast + overhead beam (Pass 2B, OVER Rival Train, BEHIND Retaining Wall!)
        const pLB = proj(innerLeftX, RAIL_Y + inY - 0.04, z);
        const pLT_dn = proj(innerLeftX, innerBeamY - cornerR, z);
        const pLT = proj(innerLeftX, innerBeamY, z);
        const pLT_in = proj(innerLeftX + cornerR, innerBeamY, z);
        const pRT_in = proj(innerRightX - cornerR, innerBeamY, z);
        ctx.lineWidth = Math.max(1.1, 0.22 * pLT.s);
        ctx.beginPath();
        ctx.moveTo(pLB.x, pLB.y);
        ctx.lineTo(pLT_dn.x, pLT_dn.y);
        ctx.quadraticCurveTo(pLT.x, pLT.y, pLT_in.x, pLT_in.y);
        ctx.lineTo(pRT_in.x, pRT_in.y);
        ctx.stroke();

        // Dropper above sunken Inner Track
        const dTop = proj(inX, innerBeamY, z);
        const dBot = proj(inX, RAIL_Y + inY + 4.35, z);
        ctx.lineWidth = Math.max(0.7, 0.08 * dTop.s);
        ctx.beginPath();
        ctx.moveTo(dTop.x, dTop.y);
        ctx.lineTo(dBot.x, dBot.y);
        ctx.stroke();
        return;
      }

      // mode === 'overhead': Separate Outer Track Gantry ONLY (-2.42 .. +2.15)
      const outerBeamY = RAIL_Y + 5.15;
      const leftX = -2.42;
      const rightX = 2.15;
      const pLB = proj(leftX, RAIL_Y - 0.04, z);
      const pLT_dn = proj(leftX, outerBeamY - cornerR, z);
      const pLT = proj(leftX, outerBeamY, z);
      const pLT_in = proj(leftX + cornerR, outerBeamY, z);
      const pRT_in = proj(rightX - cornerR, outerBeamY, z);
      const pRT = proj(rightX, outerBeamY, z);
      const pRT_dn = proj(rightX, outerBeamY - cornerR, z);
      const pRB = proj(rightX, RAIL_Y - 0.04, z);

      ctx.lineWidth = Math.max(1.2, 0.24 * pLT.s);
      ctx.beginPath();
      ctx.moveTo(pLB.x, pLB.y);
      ctx.lineTo(pLT_dn.x, pLT_dn.y);
      ctx.quadraticCurveTo(pLT.x, pLT.y, pLT_in.x, pLT_in.y);
      ctx.lineTo(pRT_in.x, pRT_in.y);
      ctx.quadraticCurveTo(pRT.x, pRT.y, pRT_dn.x, pRT_dn.y);
      ctx.lineTo(pRB.x, pRB.y);
      ctx.stroke();

      const dTop = proj(0, outerBeamY, z);
      const dBot = proj(0, RAIL_Y + 4.35, z);
      ctx.lineWidth = Math.max(0.7, 0.08 * dTop.s);
      ctx.beginPath();
      ctx.moveTo(dTop.x, dTop.y);
      ctx.lineTo(dBot.x, dBot.y);
      ctx.stroke();
      return;
    }

    if (mode === 'innerSunkenOverhead') return;

    // Standard level section: shared gantry spanning Outer + Inner tracks
    const beamY = RAIL_Y + 5.15;
    const leftX = -2.42;
    const rightX = hasStation ? 2.25 : inX + 2.28;

    const pLB = proj(leftX, RAIL_Y - 0.04, z);
    const pLT_dn = proj(leftX, beamY - cornerR, z);
    const pLT = proj(leftX, beamY, z);
    const pLT_in = proj(leftX + cornerR, beamY, z);
    const pRT_in = proj(rightX - cornerR, beamY, z);
    const pRT = proj(rightX, beamY, z);
    const pRT_dn = proj(rightX, beamY - cornerR, z);
    const pRB = proj(rightX, RAIL_Y + (hasStation ? 0 : inY) - 0.04, z);

    ctx.lineWidth = Math.max(1.2, 0.24 * pLT.s);

    if (mode === 'rightMast') {
      if (hasStation) return;
      ctx.beginPath();
      ctx.moveTo(pRT_in.x, pRT_in.y);
      ctx.quadraticCurveTo(pRT.x, pRT.y, pRT_dn.x, pRT_dn.y);
      ctx.lineTo(pRB.x, pRB.y);
      ctx.stroke();
      return;
    }

    ctx.beginPath();
    ctx.moveTo(pLB.x, pLB.y);
    ctx.lineTo(pLT_dn.x, pLT_dn.y);
    ctx.quadraticCurveTo(pLT.x, pLT.y, pLT_in.x, pLT_in.y);
    ctx.lineTo(hasStation ? pRT.x : pRT_in.x, hasStation ? pRT.y : pRT_in.y);
    ctx.stroke();

    const dTop = proj(0, beamY, z);
    const dBot = proj(0, RAIL_Y + 4.35, z);
    ctx.lineWidth = Math.max(0.7, 0.08 * dTop.s);
    ctx.beginPath();
    ctx.moveTo(dTop.x, dTop.y);
    ctx.lineTo(dBot.x, dBot.y);
    ctx.stroke();
  }

  function drawBlockSignal(sig, fade, customX = null, intensity = 1.0, customYOff = 0, sharedMastX = null, drawPole = true) {
    const z = sig.pos - camPos;
    if (z <= 1.5 || z >= 980) return;

    const mastX = sharedMastX !== null ? sharedMastX : (customX !== null ? customX + 0.35 : -2.18);
    const headX = customX !== null ? customX : -1.78;
    const baseY = RAIL_Y + customYOff;
    const headBotY = baseY + 2.85;
    const headTopY = baseY + 4.35;

    const mBot = proj(mastX, baseY, z);
    const mTop = proj(mastX, headTopY + 0.25, z);
    const armL = proj(mastX, (headBotY + headTopY) * 0.5, z);
    const armR = proj(headX, (headBotY + headTopY) * 0.5, z);

    // Signal pole & bracket
    ctx.strokeStyle = `rgba(${Math.round(85 * fade + 22)}, ${Math.round(98 * fade + 25)}, ${Math.round(122 * fade + 30)}, ${(0.96 * Math.max(0.35, intensity)).toFixed(2)})`;
    ctx.lineWidth = Math.max(0.5, 0.14 * mTop.s);
    ctx.beginPath();
    if (drawPole) {
      ctx.moveTo(mBot.x, mBot.y);
      ctx.lineTo(mTop.x, mTop.y);
    }
    if (sharedMastX === null) {
      ctx.moveTo(armL.x, armL.y);
      ctx.lineTo(armR.x, armR.y);
    }
    ctx.stroke();

    // Signal housing (vertical pill/box) — 遠方ほど自然に小さくなるよう下限を緩和
    const hTop = proj(headX, headTopY, z);
    const hBot = proj(headX, headBotY, z);
    const boxH = Math.max(2.6, hBot.y - hTop.y);
    const boxW = Math.max(1.4, boxH * 0.34);
    const cx = hTop.x;
    const topY = hTop.y;

    ctx.fillStyle = '#070b14';
    ctx.strokeStyle = `rgba(46, 52, 62, ${(0.78 * fade + 0.18).toFixed(2)})`;
    ctx.lineWidth = Math.max(0.5, 0.04 * hTop.s);
    ctx.beginPath();
    ctx.roundRect(cx - boxW / 2, topY, boxW, boxH, Math.min(6, boxW * 0.42));
    ctx.fill();
    ctx.stroke();

    // 4 vertical lamp slots (5 aspects):
    // [0] Amber (減速/抑速 上灯), [1] Red (停止), [2] Amber (注意: 下から2つ目), [3] Green (進行/減速/抑速 下灯)
    const blinkOn = Math.floor(game.wallTime / 0.75) % 2 === 0;
    const lampColors = [null, null, null, null];
    if (sig.aspect === 'stop') {
      lampColors[1] = '#ff3b52';
    } else if (sig.aspect === 'caution') {
      lampColors[2] = '#ffb830';
    } else if (sig.aspect === 'reduced') {
      if (blinkOn) {
        lampColors[0] = '#ffb830';
        lampColors[3] = '#26f092';
      }
    } else if (sig.aspect === 'decel') {
      lampColors[0] = '#ffb830';
      lampColors[3] = '#26f092';
    } else {
      lampColors[3] = '#26f092';
    }

    // 灯火の発光サイズは遠方でも従来と同等の視認性・発光量を維持
    const glowR = Math.max(1.5, boxW * 0.28);
    const unlitR = Math.max(0.45, boxW * 0.24);
    for (let li = 0; li < 4; li++) {
      const ly = topY + boxH * (0.16 + li * 0.226);
      const col = lampColors[li];
      if (col) {
        signalLampGlows.push({ x: cx, y: ly, r: glowR, color: col, z, intensity });
      } else {
        ctx.fillStyle = 'rgba(30, 40, 56, 0.85)';
        ctx.beginPath();
        ctx.arc(cx, ly, unlitR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Draw one slice [sNear, sFar] — Split into 3 clean depth layers so trains render as WHOLE rigid cars (zero 8m-slice waving!)
  function drawInnerLayerSlice(sNear, sFar, idx, gridWzNear) {
    const zFar = sFar - camPos;
    const zNear = Math.max(1.2, sNear - camPos);
    if (zFar <= 1.2 || zFar <= zNear + 0.001) return;

    const rawFade = Math.max(0, Math.min(1, 1 - zNear / FAR_Z));
    const fade = Math.max(0.02, rawFade * rawFade);
    const sMid = (sNear + sFar) * 0.5;
    const stationId = isIdle ? null : getStationAt(sMid);

    const inXN = getInnerTrackX(sNear);
    const inYN = getInnerTrackY(sNear);
    const inXF = getInnerTrackX(sFar);
    const inYF = getInnerTrackY(sFar);

    const innerDeckLeftN = 2.12;
    const innerDeckLeftF = 2.12;
    const innerRightWallN = inXN + 2.2;
    const innerRightWallF = inXF + 2.2;

    const deckShade = idx % 2 === 0 ? 1.0 : 0.90;
    const sliceStationBoost = stationId ? 4.2 : 1.0;
    const rivalNearby = !isIdle && sMid <= game.rival.pos + 18 && sMid >= game.rival.pos - TRAIN_SPEC.RIVAL_TOTAL_LEN - 18;
    const innerLightMult = (0.20 + (rivalNearby ? 0.34 : 0) + parallelLight * 0.22) * sliceStationBoost;
    const innerDeckCol = `rgba(${Math.round(28 * fade * deckShade * innerLightMult)}, ${Math.round(36 * fade * deckShade * innerLightMult)}, ${Math.round(50 * fade * deckShade * innerLightMult)}, 0.98)`;
    drawQuad(
      proj(innerDeckLeftF, RAIL_Y + inYF - 0.04, zFar),
      proj(innerRightWallF, RAIL_Y + inYF - 0.04, zFar),
      proj(innerRightWallN, RAIL_Y + inYN - 0.04, zNear),
      proj(innerDeckLeftN, RAIL_Y + inYN - 0.04, zNear),
      innerDeckCol
    );

    drawTrackRails(sNear, sFar, getInnerTrackX, getInnerTrackY, false, !!stationId, Math.abs(sNear - gridWzNear) < 0.05, true);

    // Scissors Crossing RIGHT HALF (Inner Track side x >= 2.1) drawn in Pass 1 BEFORE Rival Train
    if (!isIdle && sFar > 1050 && sNear < 1130) {
      const scA = (z) => getInnerTrackX(z) * Math.max(0, Math.min(1, (z - 1050) / 80));
      const scB = (z) => getInnerTrackX(z) * (1 - Math.max(0, Math.min(1, (z - 1050) / 80)));
      const scA_N = Math.max(sNear, 1090), scA_F = Math.min(sFar, 1130);
      if (scA_F > scA_N + 0.05) drawTrackRails(scA_N, scA_F, scA, () => 0, false, false, false, false);
      const scB_N = Math.max(sNear, 1050), scB_F = Math.min(sFar, 1090);
      if (scB_F > scB_N + 0.05) drawTrackRails(scB_N, scB_F, scB, () => 0, false, false, false, false);
    }

    if (stationId === 'C') {
      drawPlatformSlice('C', sNear, sFar, zNear, zFar, fade, idx, gridWzNear);
    }

    // Right-side gantry mast drawn in Pass 1 so Rival Train cleanly occludes it!
    if (Math.abs(sNear - gridWzNear) < 0.05 && idx % 5 === 0) {
      drawCatenaryGantry(sNear, zNear, fade, inXN, inYN, !!stationId, 'rightMast');
    }
  }

  function drawOuterLayerSlice(sNear, sFar, idx, gridWzNear) {
    const zFar = sFar - camPos;
    const zNear = Math.max(1.2, sNear - camPos);
    if (zFar <= 1.2 || zFar <= zNear + 0.001) return;

    const rawFade = Math.max(0, Math.min(1, 1 - zNear / FAR_Z));
    const fade = Math.max(0.02, rawFade * rawFade);
    const sMid = (sNear + sFar) * 0.5;
    const midZ = (sNear + sFar) * 0.5;
    const stationId = isIdle ? null : getStationAt(sMid);

    const inYN = getInnerTrackY(sNear);
    const inYF = getInnerTrackY(sFar);
    const isSunken = inYN < -0.12 || inYF < -0.12;
    const deckShade = idx % 2 === 0 ? 1.0 : 0.90;
    const sliceStationBoost = stationId ? 4.2 : 1.0;

    // 4. STATION A & B ISLAND PLATFORMS (Cleanly occlude Rival Train behind them!)
    if (stationId === 'A' || stationId === 'B') {
      drawPlatformSlice(stationId, sNear, sFar, zNear, zFar, fade, idx, gridWzNear);
    }

    // 5. GRADE SEPARATION CONCRETE RETAINING / DROP-OFF WALL (2400m - 3200m)
    if (isSunken) {
      const wallCol = `rgba(${Math.round(48 * fade * deckShade)}, ${Math.round(58 * fade * deckShade)}, ${Math.round(76 * fade * deckShade)}, 0.99)`;
      drawQuad(
        proj(2.15, RAIL_Y - 0.04, zFar),
        proj(2.15, RAIL_Y + inYF - 0.04, zFar),
        proj(2.15, RAIL_Y + inYN - 0.04, zNear),
        proj(2.15, RAIL_Y - 0.04, zNear),
        wallCol
      );
      drawQuad(
        proj(2.15, RAIL_Y + 0.72, zFar),
        proj(2.15, RAIL_Y - 0.04, zFar),
        proj(2.15, RAIL_Y - 0.04, zNear),
        proj(2.15, RAIL_Y + 0.72, zNear),
        `rgba(${Math.round(62 * fade)}, ${Math.round(74 * fade)}, ${Math.round(96 * fade)}, 0.98)`
      );
    }

    // 6. OUTER MAIN VIADUCT DECK (Self Track + Station B Outer Siding Area)
    const hasSiding = !isIdle && sFar > 1920 && sNear < 2460;
    const baseOuterRight = stationId === 'A' ? 1.55 : 2.15;
    const outerRightEdgeN = hasSiding ? Math.max(2.15, getOuterSidingX(sNear) + 1.45) : baseOuterRight;
    const outerRightEdgeF = hasSiding ? Math.max(2.15, getOuterSidingX(sFar) + 1.45) : baseOuterRight;

    const outerLightMult = (0.18 + inStationLight * 0.52) * sliceStationBoost;
    const outerDeckCol = `rgba(${Math.round(30 * fade * deckShade * outerLightMult)}, ${Math.round(38 * fade * deckShade * outerLightMult)}, ${Math.round(52 * fade * deckShade * outerLightMult)}, 0.99)`;
    drawQuad(
      proj(-2.35, RAIL_Y - 0.04, zFar),
      proj(outerRightEdgeF, RAIL_Y - 0.04, zFar),
      proj(outerRightEdgeN, RAIL_Y - 0.04, zNear),
      proj(-2.35, RAIL_Y - 0.04, zNear),
      outerDeckCol
    );

    // Left Concrete Sound-Barrier Parapet Wall (2x height: 2.64m blocking side skyline)
    const paraCol = `rgba(${Math.round(44 * fade * deckShade * outerLightMult)}, ${Math.round(54 * fade * deckShade * outerLightMult)}, ${Math.round(70 * fade * deckShade * outerLightMult)}, 0.99)`;
    drawQuad(
      proj(-2.35, RAIL_Y + 2.64, zFar),
      proj(-2.35, RAIL_Y - 0.04, zFar),
      proj(-2.35, RAIL_Y - 0.04, zNear),
      proj(-2.35, RAIL_Y + 2.64, zNear),
      paraCol
    );
    const prN = proj(-2.35, RAIL_Y + 2.64, zNear);
    const prF = proj(-2.35, RAIL_Y + 2.64, zFar);
    ctx.strokeStyle = `rgba(150, 185, 225, ${(0.36 * fade).toFixed(2)})`;
    ctx.lineWidth = Math.max(1, 0.045 * prN.s);
    ctx.beginPath();
    ctx.moveTo(prF.x, prF.y);
    ctx.lineTo(prN.x, prN.y);
    ctx.stroke();

    // Scissors Crossing LEFT HALF (Outer Track side x <= 2.1) drawn in Pass 3 ON TOP of Outer Deck (never touches Rival Train!)
    if (!isIdle && sFar > 1050 && sNear < 1130) {
      const scA = (z) => getInnerTrackX(z) * Math.max(0, Math.min(1, (z - 1050) / 80));
      const scB = (z) => getInnerTrackX(z) * (1 - Math.max(0, Math.min(1, (z - 1050) / 80)));
      const scA_N = Math.max(sNear, 1050), scA_F = Math.min(sFar, 1090);
      if (scA_F > scA_N + 0.05) drawTrackRails(scA_N, scA_F, scA, () => 0, true, false, false, false);
      const scB_N = Math.max(sNear, 1090), scB_F = Math.min(sFar, 1130);
      if (scB_F > scB_N + 0.05) drawTrackRails(scB_N, scB_F, scB, () => 0, true, false, false, false);
    }

    // Outer Siding Rails (1920m - 2460m)
    if (hasSiding) {
      drawTrackRails(sNear, sFar, getOuterSidingX, () => 0, false, stationId === 'B', false, false);
    }

    // Self Track (Outer Main) Rails & Sleepers (single 8m pass instead of 4m+4m split)
    drawTrackRails(sNear, sFar, () => 0, () => 0, true, !!stationId, Math.abs(sNear - gridWzNear) < 0.05, false);
  }

  function drawOverheadLayerSlice(sNear, sFar, idx, gridWzNear) {
    const zFar = sFar - camPos;
    const zNear = Math.max(1.2, sNear - camPos);
    if (zFar <= 1.2 || zFar <= zNear + 0.001) return;

    const rawFade = Math.max(0, Math.min(1, 1 - zNear / FAR_Z));
    const fade = Math.max(0.02, rawFade * rawFade);
    const sMid = (sNear + sFar) * 0.5;
    const stationId = isIdle ? null : getStationAt(sMid);
    const inXN = getInnerTrackX(sNear);
    const inYN = getInnerTrackY(sNear);

    // 8. OVERHEAD CATENARY CONTACT WIRES (Outer Main, Inner Track & Station B Siding!) & GANTRY POLES
    if (zNear < 320) {
      const wireGlint = Math.pow(Math.max(0, 1 - Math.max(0, sNear - basePos) / 56), 1.65);
      const wireAlpha = Math.min(0.95, Math.max(0.12 * fade, wireGlint * 0.94, stationId ? 0.55 * fade : 0));
      const wR = Math.round(140 + wireGlint * 115);
      const wG = Math.round(170 + wireGlint * 85);
      const wB = Math.round(205 + wireGlint * 50);
      ctx.strokeStyle = `rgba(${Math.min(255, wR)}, ${Math.min(255, wG)}, ${Math.min(255, wB)}, ${wireAlpha.toFixed(3)})`;

      // Outer Main Line contact wire
      const cwN = proj(0, RAIL_Y + 4.35, zNear);
      const cwF = proj(0, RAIL_Y + 4.35, zFar);
      ctx.lineWidth = Math.max(0.9, Math.min(2.8, (0.032 + wireGlint * 0.03) * cwN.s));
      ctx.beginPath();
      ctx.moveTo(cwF.x, cwF.y);
      ctx.lineTo(cwN.x, cwN.y);
      ctx.stroke();

      // Inner Track contact wire (level sections ONLY; sunken 2400-3200m wire is drawn in Pass 2B behind Retaining Wall!)
      const inXF = getInnerTrackX(sFar);
      const inYF = getInnerTrackY(sFar);
      if (inYN >= -0.12 && inYF >= -0.12) {
        const icwN = proj(inXN, RAIL_Y + inYN + 4.35, zNear);
        const icwF = proj(inXF, RAIL_Y + inYF + 4.35, zFar);
        ctx.strokeStyle = `rgba(${Math.min(255, wR)}, ${Math.min(255, wG)}, ${Math.min(255, wB)}, ${(wireAlpha * 0.85).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.8, Math.min(2.4, (0.028 + wireGlint * 0.024) * icwN.s));
        ctx.beginPath();
        ctx.moveTo(icwF.x, icwF.y);
        ctx.lineTo(icwN.x, icwN.y);
        ctx.stroke();
      }

      // Station B Outer Siding contact wire (1920m - 2460m)
      if (!isIdle && sFar > 1920 && sNear < 2460) {
        const sidN = Math.max(sNear, 1920);
        const sidF = Math.min(sFar, 2460);
        const scwN = proj(getOuterSidingX(sidN), RAIL_Y + 4.35, Math.max(1.2, sidN - camPos));
        const scwF = proj(getOuterSidingX(sidF), RAIL_Y + 4.35, sidF - camPos);
        ctx.lineWidth = Math.max(0.8, Math.min(2.2, 0.028 * scwN.s));
        ctx.beginPath();
        ctx.moveTo(scwF.x, scwF.y);
        ctx.lineTo(scwN.x, scwN.y);
        ctx.stroke();
      }
    }

    if (Math.abs(sNear - gridWzNear) < 0.05 && idx % 5 === 0) {
      drawCatenaryGantry(sNear, zNear, fade, inXN, inYN, !!stationId, 'overhead');
    }
  }

  function flushSignalGlows() {
    for (let i = 0; i < signalLampGlows.length; i++) {
      const sl = signalLampGlows[i];
      const inten = sl.intensity !== undefined ? sl.intensity : 1.0;
      const haloR = Math.max(6, sl.r * (3.6 + 1.6 * inten));
      const sprite = sl.color === '#26f092' ? GLOW_SPRITES.green : (sl.color === '#ff3b52' ? GLOW_SPRITES.red : GLOW_SPRITES.amber);
      ctx.save();
      ctx.globalAlpha = inten;
      ctx.drawImage(sprite, sl.x - haloR, sl.y - haloR, haloR * 2, haloR * 2);
      ctx.fillStyle = sl.color;
      ctx.beginPath();
      ctx.arc(sl.x, sl.y, sl.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    signalLampGlows.length = 0;
  }

  // Find index of next upcoming signal once
  let nextSigIdx = -1;
  if (!isIdle) {
    for (let i = 0; i < game.signals.length; i++) {
      if (game.signals[i].pos > game.player.pos) {
        nextSigIdx = i;
        break;
      }
    }
  }

  // Helper: Dummy unlit signal pole for Downbound tracks (画角的に背面側のため消灯)
  function drawDummyUnlitSignal(sigPos, headX, yOff, fade) {
    const z = sigPos - camPos;
    if (z <= 1.5 || z >= 980) return;
    const mastX = headX + 0.35;
    const baseY = RAIL_Y + yOff;
    const headBotY = baseY + 2.85;
    const headTopY = baseY + 4.35;
    const mBot = proj(mastX, baseY, z);
    const mTop = proj(mastX, headTopY + 0.25, z);
    ctx.strokeStyle = `rgba(${Math.round(58 * fade + 16)}, ${Math.round(66 * fade + 18)}, ${Math.round(82 * fade + 22)}, 0.72)`;
    ctx.lineWidth = Math.max(0.45, 0.12 * mTop.s);
    ctx.beginPath();
    ctx.moveTo(mBot.x, mBot.y);
    ctx.lineTo(mTop.x, mTop.y);
    ctx.stroke();

    const hTop = proj(headX, headTopY, z);
    const hBot = proj(headX, headBotY, z);
    const boxH = Math.max(2.2, hBot.y - hTop.y);
    const boxW = Math.max(1.2, boxH * 0.34);
    ctx.fillStyle = '#070b14';
    ctx.strokeStyle = `rgba(42, 48, 58, ${(0.65 * fade + 0.15).toFixed(2)})`;
    ctx.lineWidth = Math.max(0.4, 0.035 * hTop.s);
    ctx.beginPath();
    ctx.roundRect(hTop.x - boxW / 2, hTop.y, boxW, boxH, Math.min(5, boxW * 0.4));
    ctx.fill();
    ctx.stroke();
  }

  // Execute Multi-Pass Layered Rendering (Proper Z-order: Downbound -> Up Inner -> Up Outer!)
  // Pass 0A: Downbound (下り外側線・下り内側線) Mirrored Viaduct, Simple Rails (LOD: 8m near / 16m mid / 32m far)
  for (let idx = startIdx; idx >= endIdx; ) {
    const gridWzNear = idx * STEP;
    const zNearRaw = gridWzNear - camPos;
    let lodStep = zNearRaw > 320 ? 4 : (zNearRaw > 160 ? 2 : 1);
    if (!isIdle && lodStep > 1) {
      const candStart = Math.max(endIdx, idx - lodStep + 1) * STEP;
      const candEnd = (idx + 1) * STEP;
      if (overlapsAnyStation(candStart, candEnd)) lodStep = 1;
    }
    const prevIdx = Math.max(endIdx, idx - lodStep + 1);
    const sNear = Math.max(prevIdx * STEP, camPos + 1.2);
    const sFar = (idx + 1) * STEP;
    idx = prevIdx - 1;
    if (sFar > ROUTE.MAX_Z + 80 && !isIdle) continue;
    const zFar = sFar - camPos;
    const zNear = Math.max(1.2, sNear - camPos);
    if (zFar <= 1.2 || zFar <= zNear + 0.001) continue;

    const rawFade = Math.max(0, Math.min(1, 1 - zNear / FAR_Z));
    const fade = Math.max(0.02, rawFade * rawFade);
    const sMid = (sNear + sFar) * 0.5;
    const stationId = isIdle ? null : getStationAt(sMid);

    const dInXN = getDownInnerTrackX(sNear);
    const dInYN = getDownInnerTrackY(sNear);
    const dInXF = getDownInnerTrackX(sFar);
    const dInYF = getDownInnerTrackY(sFar);
    const dOutXN = getDownOuterTrackX(sNear);
    const dOutXF = getDownOuterTrackX(sFar);

    const deckCol = `rgba(${Math.round(18 * fade + 5)}, ${Math.round(23 * fade + 7)}, ${Math.round(35 * fade + 11)}, 0.96)`;
    const wallCol = `rgba(${Math.round(34 * fade + 10)}, ${Math.round(42 * fade + 12)}, ${Math.round(58 * fade + 16)}, 0.98)`;
    const subWallCol = `rgba(${Math.round(22 * fade + 6)}, ${Math.round(28 * fade + 8)}, ${Math.round(40 * fade + 12)}, 0.99)`;

    // 1. Down Outer far-right edge retaining wall FIRST (above deck only so it never pokes through!)
    drawQuad(
      proj(dOutXF + 2.2, RAIL_Y + 2.25, zFar), proj(dOutXF + 2.2, RAIL_Y - 0.12, zFar),
      proj(dOutXN + 2.2, RAIL_Y - 0.12, zNear), proj(dOutXN + 2.2, RAIL_Y + 2.25, zNear),
      wallCol
    );

    // 2. Down Outer deck
    drawQuad(
      proj(dOutXF - 2.1, RAIL_Y - 0.12, zFar), proj(dOutXF + 2.2, RAIL_Y - 0.12, zFar),
      proj(dOutXN + 2.2, RAIL_Y - 0.12, zNear), proj(dOutXN - 2.1, RAIL_Y - 0.12, zNear),
      deckCol
    );

    // 3. Down Inner deck
    drawQuad(
      proj(dInXF - 2.1, RAIL_Y + dInYF - 0.12, zFar), proj(dInXF + 2.1, RAIL_Y + dInYF - 0.12, zFar),
      proj(dInXN + 2.1, RAIL_Y + dInYN - 0.12, zNear), proj(dInXN - 2.1, RAIL_Y + dInYN - 0.12, zNear),
      deckCol
    );

    // 4. When Inner Track dips below (2400-3200m) OR immediately before 明吉駅 (600-800m) / before & after 本澄白河駅 (1850-2100m, 2300-2580m):
    //    draw vertical skirt under Down Outer's inner edge + left retaining wall
    const isDownOuterWallZone = (dInYN < -0.10 || dInYF < -0.10)
      || (sMid >= 600 && sMid <= 800)
      || (sMid >= 1850 && sMid <= 2100)
      || (sMid >= 2300 && sMid <= 2580);
    if (isDownOuterWallZone) {
      if (dInYN < -0.10 || dInYF < -0.10) {
        drawQuad(
          proj(dOutXF - 2.1, RAIL_Y - 0.12, zFar), proj(dOutXF - 2.1, RAIL_Y + dInYF - 0.12, zFar),
          proj(dOutXN - 2.1, RAIL_Y + dInYN - 0.12, zNear), proj(dOutXN - 2.1, RAIL_Y - 0.12, zNear),
          subWallCol
        );
      }
      drawQuad(
        proj(dOutXF - 2.1, RAIL_Y + 1.65, zFar), proj(dOutXF - 2.1, RAIL_Y - 0.12, zFar),
        proj(dOutXN - 2.1, RAIL_Y - 0.12, zNear), proj(dOutXN - 2.1, RAIL_Y + 1.65, zNear),
        wallCol
      );
    }

    // Mirrored Downbound Station Island Platform (matching Up platform structure + sealed front/side faces)
    if (stationId) {
      const dpLN = dInXN + 1.55;
      const dpRN = dOutXN - 1.55;
      const dpLF = dInXF + 1.55;
      const dpRF = dOutXF - 1.55;
      if (dpRN > dpLN + 0.6 && dpRF > dpLF + 0.6) {
        const pfY = RAIL_Y + 0.83;
        const pfTopCol = `rgba(${Math.round(86 * fade + 30)}, ${Math.round(96 * fade + 34)}, ${Math.round(114 * fade + 40)}, 0.98)`;
        const pfSideCol = `rgba(${Math.round(48 * fade + 16)}, ${Math.round(56 * fade + 18)}, ${Math.round(70 * fade + 24)}, 0.99)`;
        const pfFrontCol = `rgba(${Math.round(58 * fade + 20)}, ${Math.round(66 * fade + 24)}, ${Math.round(82 * fade + 28)}, 0.99)`;
        // Right vertical face (Down Outer side)
        drawQuad(
          proj(dpRF, pfY, zFar), proj(dpRF, RAIL_Y - 0.08, zFar),
          proj(dpRN, RAIL_Y - 0.08, zNear), proj(dpRN, pfY, zNear),
          pfSideCol
        );
        // Left vertical face (Down Inner side — visible from Up side)
        drawQuad(
          proj(dpLF, pfY, zFar), proj(dpLF, RAIL_Y - 0.08, zFar),
          proj(dpLN, RAIL_Y - 0.08, zNear), proj(dpLN, pfY, zNear),
          pfSideCol
        );
        // Front end-cap face at exact station start (works cleanly across all LOD slice sizes)
        const stObj = stationId === 'A' ? ROUTE.STATION_A : (stationId === 'B' ? ROUTE.STATION_B : ROUTE.STATION_C);
        if (stObj.start >= sNear && stObj.start < sFar && stObj.start - camPos > 1.2) {
          const capZ = stObj.start - camPos;
          const capL = getDownInnerTrackX(stObj.start) + 1.55;
          const capR = getDownOuterTrackX(stObj.start) - 1.55;
          if (capR > capL + 0.6) {
            drawQuad(
              proj(capL, pfY, capZ), proj(capR, pfY, capZ),
              proj(capR, RAIL_Y - 0.08, capZ), proj(capL, RAIL_Y - 0.08, capZ),
              pfFrontCol
            );
          }
        }
        // Platform top deck
        drawQuad(
          proj(dpLF, pfY, zFar), proj(dpRF, pfY, zFar),
          proj(dpRN, pfY, zNear), proj(dpLN, pfY, zNear),
          pfTopCol
        );
        // Yellow tactile edge strips, canopy fascia, fluorescent light & pillars (skip beyond 320m fog)
        if (zNear <= 320) {
          const yCol = `rgba(245, 200, 55, ${(0.85 * fade + 0.12).toFixed(2)})`;
          drawQuad(
            proj(dpLF + 0.18, pfY + 0.02, zFar), proj(dpLF + 0.42, pfY + 0.02, zFar),
            proj(dpLN + 0.42, pfY + 0.02, zNear), proj(dpLN + 0.18, pfY + 0.02, zNear),
            yCol
          );
          drawQuad(
            proj(dpRF - 0.42, pfY + 0.02, zFar), proj(dpRF - 0.18, pfY + 0.02, zFar),
            proj(dpRN - 0.18, pfY + 0.02, zNear), proj(dpRN - 0.42, pfY + 0.02, zNear),
            yCol
          );
          const canY = RAIL_Y + 4.85;
          drawQuad(
            proj(dpLF - 0.15, canY, zFar), proj(dpRF + 0.15, canY, zFar),
            proj(dpRN + 0.15, canY, zNear), proj(dpLN - 0.15, canY, zNear),
            `rgba(${Math.round(62 * fade + 18)}, ${Math.round(74 * fade + 22)}, ${Math.round(96 * fade + 28)}, 0.96)`
          );
          drawQuad(
            proj(dpLF - 0.15, canY, zFar), proj(dpLF - 0.15, canY - 0.24, zFar),
            proj(dpLN - 0.15, canY - 0.24, zNear), proj(dpLN - 0.15, canY, zNear),
            `rgba(${Math.round(48 * fade + 14)}, ${Math.round(58 * fade + 18)}, ${Math.round(76 * fade + 22)}, 0.98)`
          );
          const midPF = (dpLF + dpRF) * 0.5;
          const midPN = (dpLN + dpRN) * 0.5;
          drawQuad(
            proj(midPF - 0.25, canY - 0.06, zFar), proj(midPF + 0.25, canY - 0.06, zFar),
            proj(midPN + 0.25, canY - 0.06, zNear), proj(midPN - 0.25, canY - 0.06, zNear),
            `rgba(225, 244, 255, ${(0.76 * fade + 0.12).toFixed(2)})`
          );
          if (Math.floor(sNear / STEP) % 2 === 0 && zNear > 1.4) {
            const colT = proj(midPN, canY, zNear);
            const colB = proj(midPN, pfY, zNear);
            ctx.strokeStyle = `rgba(${Math.round(135 * fade + 28)}, ${Math.round(150 * fade + 32)}, ${Math.round(176 * fade + 36)}, 0.96)`;
            ctx.lineWidth = Math.max(1.6, 0.24 * colT.s);
            ctx.beginPath();
            ctx.moveTo(colT.x, colT.y);
            ctx.lineTo(colB.x, colB.y);
            ctx.stroke();
          }
        }
      }
    }

    // Simple rails (drawSleeper = false: 下り線は枕木増設なし)
    drawTrackRails(sNear, sFar, getDownOuterTrackX, getDownOuterTrackY, false, !!stationId, false, false);
    drawTrackRails(sNear, sFar, getDownInnerTrackX, getDownInnerTrackY, false, !!stationId, false, false);
  }

  // Pass 0A-2: Downbound Dummy Unlit Signal Poles (culled beyond 420m for performance)
  if (!isIdle && game.signals) {
    for (let i = 0; i < game.signals.length; i++) {
      const sp = game.signals[i].pos;
      if (sp <= camPos + 1.5 || sp >= camPos + 420 || sp > ROUTE.MAX_Z) continue;
      const fD = Math.max(0.08, 1 - (sp - camPos) / 420);
      drawDummyUnlitSignal(sp, getDownOuterTrackX(sp) + 1.85, 0, fD);
      drawDummyUnlitSignal(sp, getDownInnerTrackX(sp) + 1.85, getDownInnerTrackY(sp), fD);
    }
  }

  // Pass 0A-3: Downbound Contact Wires & Catenary Gantries (start from 320m)
  for (let idx = overheadStartIdx; idx >= endIdx; idx--) {
    const gridWzNear = idx * STEP;
    const sNear = Math.max(gridWzNear, camPos + 1.2);
    const sFar = (idx + 1) * STEP;
    if (sFar > ROUTE.MAX_Z + 80 && !isIdle) continue;
    const zFar = sFar - camPos;
    const zNear = Math.max(1.2, sNear - camPos);
    if (zFar <= 1.2 || zNear > 380 || zFar <= zNear + 0.001) continue;

    const rawFade = Math.max(0, Math.min(1, 1 - zNear / FAR_Z));
    const fade = Math.max(0.02, rawFade * rawFade);
    const dInXN = getDownInnerTrackX(sNear);
    const dInYN = getDownInnerTrackY(sNear);
    const dInXF = getDownInnerTrackX(sFar);
    const dInYF = getDownInnerTrackY(sFar);
    const dOutXN = getDownOuterTrackX(sNear);
    const dOutXF = getDownOuterTrackX(sFar);

    if (zNear < 320) {
      const wireAlpha = Math.min(0.45, Math.max(0.08 * fade, 0.22 * fade));
      ctx.strokeStyle = `rgba(140, 165, 198, ${wireAlpha.toFixed(3)})`;
      const dowN = proj(dOutXN, RAIL_Y + 4.35, zNear);
      const dowF = proj(dOutXF, RAIL_Y + 4.35, zFar);
      ctx.lineWidth = Math.max(0.6, Math.min(1.6, 0.024 * dowN.s));
      ctx.beginPath();
      ctx.moveTo(dowF.x, dowF.y);
      ctx.lineTo(dowN.x, dowN.y);
      ctx.stroke();

      const diwN = proj(dInXN, RAIL_Y + dInYN + 4.35, zNear);
      const diwF = proj(dInXF, RAIL_Y + dInYF + 4.35, zFar);
      ctx.beginPath();
      ctx.moveTo(diwF.x, diwF.y);
      ctx.lineTo(diwN.x, diwN.y);
      ctx.stroke();
    }

    if (idx % 5 === 0 && Math.abs(sNear - gridWzNear) < 0.05 && zNear > 1.6 && zNear < FAR_Z) {
      const beamCol = `rgba(${Math.round(52 * fade + 12)}, ${Math.round(62 * fade + 15)}, ${Math.round(82 * fade + 20)}, ${(0.78 * fade + 0.14).toFixed(2)})`;
      const isDownInnerSunken = dInYN < -0.12;
      const rightMastX = dOutXN + 2.15;
      const outerLeftX = isDownInnerSunken ? (dOutXN - 2.10) : (dInXN - 1.95);
      const topY = RAIL_Y + 5.25;
      const curveH = 1.05;
      const curveW = 1.05;

      // Rounded-corner landscape gantry (角R景観形・門型)
      const pRBot = proj(rightMastX, RAIL_Y, zNear);
      const pRKnee = proj(rightMastX, topY - curveH, zNear);
      const pRCorner = proj(rightMastX, topY, zNear);
      const pRIn = proj(rightMastX - curveW, topY, zNear);
      const pLIn = proj(outerLeftX + curveW, topY, zNear);
      const pLCorner = proj(outerLeftX, topY, zNear);
      const pLKnee = proj(outerLeftX, topY - curveH, zNear);
      const pLBot = proj(outerLeftX, RAIL_Y, zNear);

      ctx.strokeStyle = beamCol;
      ctx.lineWidth = Math.max(0.8, 0.18 * pRCorner.s);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pRBot.x, pRBot.y);
      ctx.lineTo(pRKnee.x, pRKnee.y);
      ctx.quadraticCurveTo(pRCorner.x, pRCorner.y, pRIn.x, pRIn.y);
      ctx.lineTo(pLIn.x, pLIn.y);
      ctx.quadraticCurveTo(pLCorner.x, pLCorner.y, pLKnee.x, pLKnee.y);
      ctx.lineTo(pLBot.x, pLBot.y);
      ctx.stroke();

      const drOutT = proj(dOutXN, topY, zNear);
      const drOutB = proj(dOutXN, RAIL_Y + 4.35, zNear);
      ctx.lineWidth = Math.max(0.5, 0.06 * drOutT.s);
      ctx.beginPath();
      ctx.moveTo(drOutT.x, drOutT.y);
      ctx.lineTo(drOutB.x, drOutB.y);
      if (!isDownInnerSunken) {
        const drInT = proj(dInXN, topY, zNear);
        const drInB = proj(dInXN, RAIL_Y + dInYN + 4.35, zNear);
        ctx.moveTo(drInT.x, drInT.y);
        ctx.lineTo(drInB.x, drInB.y);
      }
      ctx.stroke();

      if (isDownInnerSunken) {
        const iTopY = RAIL_Y + dInYN + 5.25;
        const iLX = dInXN - 2.05;
        const iRX = dInXN + 2.05;
        const iLBot = proj(iLX, RAIL_Y + dInYN, zNear);
        const iLKnee = proj(iLX, iTopY - 0.95, zNear);
        const iLCor = proj(iLX, iTopY, zNear);
        const iLIn = proj(iLX + 0.95, iTopY, zNear);
        const iRIn = proj(iRX - 0.95, iTopY, zNear);
        const iRCor = proj(iRX, iTopY, zNear);
        const iRKnee = proj(iRX, iTopY - 0.95, zNear);
        const iRBot = proj(iRX, RAIL_Y + dInYN, zNear);

        ctx.strokeStyle = beamCol;
        ctx.lineWidth = Math.max(0.75, 0.16 * iLCor.s);
        ctx.beginPath();
        ctx.moveTo(iLBot.x, iLBot.y);
        ctx.lineTo(iLKnee.x, iLKnee.y);
        ctx.quadraticCurveTo(iLCor.x, iLCor.y, iLIn.x, iLIn.y);
        ctx.lineTo(iRIn.x, iRIn.y);
        ctx.quadraticCurveTo(iRCor.x, iRCor.y, iRKnee.x, iRKnee.y);
        ctx.lineTo(iRBot.x, iRBot.y);
        ctx.stroke();

        const drInT = proj(dInXN, iTopY, zNear);
        const drInB = proj(dInXN, RAIL_Y + dInYN + 4.35, zNear);
        ctx.lineWidth = Math.max(0.5, 0.06 * drInT.s);
        ctx.beginPath();
        ctx.moveTo(drInT.x, drInT.y);
        ctx.lineTo(drInB.x, drInB.y);
        ctx.stroke();
      }
    }
  }

  // Pass 0B & 0C: Downbound Opposing Trains (Outer first, then Inner — ALWAYS behind Up Inner & Up Outer!)
  if (!isIdle && game.downTrains && game.downTrains.length) {
    for (let i = 0; i < game.downTrains.length; i++) {
      const dtTr = game.downTrains[i];
      if (dtTr.track !== 'outer') continue;
      const trainSpan = dtTr.cars * TRAIN_SPEC.CAR_LEN + Math.max(0, dtTr.cars - 1) * TRAIN_SPEC.CAR_GAP;
      if (dtTr.pos + trainSpan < camPos - 10) continue; // Already passed behind camera
      // Pass trainHeadPos = far-Z end so carTail of last car is at dtTr.pos (facing player with headlights!)
      drawTrainInSlice(camPos + 1.2, camPos + FAR_Z, dtTr.pos + trainSpan, dtTr.cars, getDownOuterTrackX, getDownOuterTrackY, false, true);
    }
    for (let i = 0; i < game.downTrains.length; i++) {
      const dtTr = game.downTrains[i];
      if (dtTr.track !== 'inner') continue;
      const trainSpan = dtTr.cars * TRAIN_SPEC.CAR_LEN + Math.max(0, dtTr.cars - 1) * TRAIN_SPEC.CAR_GAP;
      if (dtTr.pos + trainSpan < camPos - 10) continue; // Already passed behind camera
      drawTrainInSlice(camPos + 1.2, camPos + FAR_Z, dtTr.pos + trainSpan, dtTr.cars, getDownInnerTrackX, getDownInnerTrackY, true, true);
    }
  }

  // Pass 1: Inner Track Viaduct, Scissors Crossing, Rails, Station C & Right Gantry Masts (Far LOD outside stations)
  for (let idx = startIdx; idx >= endIdx; ) {
    const gridWzNear = idx * STEP;
    const zNearRaw = gridWzNear - camPos;
    let lodStep = zNearRaw > 320 ? 4 : (zNearRaw > 160 ? 2 : 1);
    if (!isIdle && lodStep > 1) {
      const candStart = Math.max(endIdx, idx - lodStep + 1) * STEP;
      const candEnd = (idx + 1) * STEP;
      if (overlapsAnyStation(candStart, candEnd)) lodStep = 1;
    }
    const prevIdx = Math.max(endIdx, idx - lodStep + 1);
    const sNear = Math.max(prevIdx * STEP, camPos + 1.2);
    const sFar = (idx + 1) * STEP;
    const useIdx = prevIdx;
    idx = prevIdx - 1;
    if (sFar > ROUTE.MAX_Z + 80 && !isIdle) continue;
    drawInnerLayerSlice(sNear, sFar, useIdx, useIdx * STEP);
  }

  // Pass 1B: Inner Track Signals (drawn & flushed BEFORE Rival Train & Retaining Wall so they NEVER bleed through!)
  if (!isIdle && nextSigIdx >= 0) {
    if (nextSigIdx + 1 < game.innerSignals.length && game.innerSignals[nextSigIdx + 1].pos <= ROUTE.MAX_Z) {
      const in2 = game.innerSignals[nextSigIdx + 1];
      const f2 = Math.max(0.08, 1 - (in2.pos - camPos) / 980);
      drawBlockSignal(in2, f2, getInnerTrackX(in2.pos) + 1.85, 0.3, getInnerTrackY(in2.pos));
    }
    const in1 = game.innerSignals[nextSigIdx];
    if (in1 && in1.pos <= ROUTE.MAX_Z) {
      const f1 = Math.max(0.15, 1 - (in1.pos - camPos) / 980);
      drawBlockSignal(in1, f1, getInnerTrackX(in1.pos) + 1.85, 1.0, getInnerTrackY(in1.pos));
    }
    flushSignalGlows();
  }

  // Pass 2: Rival Train (WHOLE 20m rigid cars, cleanly occludes inner signals, right masts & scissors crossing!)
  if (!isIdle) {
    drawTrainInSlice(camPos + 1.2, camPos + FAR_Z, game.rival.pos, TRAIN_SPEC.RIVAL_CARS, getInnerTrackX, getInnerTrackY, true);
    // Rival Pantograph Electric Spark (exact collector shoe position: carTail + 3.6m or 16.4m, y = roofH + 1.06 = +4.28)
    if (game.rivalSparkTimer > 0) {
      const carNose = game.rival.pos - game.rivalSparkCar * (TRAIN_SPEC.CAR_LEN + TRAIN_SPEC.CAR_GAP);
      const carTail = carNose - TRAIN_SPEC.CAR_LEN;
      const pantoZ = carTail + (game.rivalSparkPantoZ || 16.4);
      const sz = pantoZ - camPos;
      if (sz > 2.0 && sz < FAR_Z) {
        const pt = proj(getInnerTrackX(pantoZ), RAIL_Y + getInnerTrackY(pantoZ) + 4.28, sz);
        const flicker = 0.72 + 0.28 * Math.sin(game.wallTime * 120);
        const sparkR = Math.max(10, Math.min(44, 1.35 * pt.s)) * flicker;
        ctx.save();
        ctx.globalAlpha = Math.min(1, (game.rivalSparkTimer / 0.14) * 1.15);
        ctx.drawImage(GLOW_SPRITES.spark, pt.x - sparkR, pt.y - sparkR, sparkR * 2, sparkR * 2);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(1.8, sparkR * 0.14), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // Pass 2B: Sunken Inner Track Contact Wire + Gantry Overhead Beams (OVER Rival Train, BEHIND Outer Retaining Wall!)
  for (let idx = startIdx; idx >= endIdx; idx--) {
    const gridWzNear = idx * STEP;
    const sNear = Math.max(gridWzNear, camPos + 1.2);
    const sFar = (idx + 1) * STEP;
    const zFar = sFar - camPos;
    const zNear = Math.max(1.2, sNear - camPos);
    if (zFar <= 1.2 || zFar <= zNear + 0.001) continue;

    const inYN = getInnerTrackY(sNear);
    const inYF = getInnerTrackY(sFar);
    if (inYN >= -0.12 && inYF >= -0.12) continue;

    const rawFade = Math.max(0, Math.min(1, 1 - zNear / FAR_Z));
    const fade = Math.max(0.02, rawFade * rawFade);
    const inXN = getInnerTrackX(sNear);
    const inXF = getInnerTrackX(sFar);

    // Sunken Inner Track Contact Wire (occluded by Outer Retaining Wall in Pass 3!)
    if (zNear < 320) {
      const wireGlint = Math.pow(Math.max(0, 1 - Math.max(0, sNear - basePos) / 56), 1.65);
      const wireAlpha = Math.min(0.90, Math.max(0.12 * fade, wireGlint * 0.85));
      const wR = Math.round(140 + wireGlint * 115);
      const wG = Math.round(170 + wireGlint * 85);
      const wB = Math.round(205 + wireGlint * 50);
      const icwN = proj(inXN, RAIL_Y + inYN + 4.35, zNear);
      const icwF = proj(inXF, RAIL_Y + inYF + 4.35, zFar);
      ctx.strokeStyle = `rgba(${Math.min(255, wR)}, ${Math.min(255, wG)}, ${Math.min(255, wB)}, ${wireAlpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(0.8, Math.min(2.4, (0.028 + wireGlint * 0.024) * icwN.s));
      ctx.beginPath();
      ctx.moveTo(icwF.x, icwF.y);
      ctx.lineTo(icwN.x, icwN.y);
      ctx.stroke();
    }

    if (idx % 5 === 0 && Math.abs(sNear - gridWzNear) < 0.05 && zNear > 1.6 && zNear < FAR_Z) {
      drawCatenaryGantry(sNear, zNear, fade, inXN, inYN, false, 'innerSunkenOverhead');
    }
  }

  // Pass 3: Station A & B Island Platforms, Retaining Wall, Outer Viaduct & Rails (Far LOD outside stations)
  for (let idx = startIdx; idx >= endIdx; ) {
    const gridWzNear = idx * STEP;
    const zNearRaw = gridWzNear - camPos;
    let lodStep = zNearRaw > 320 ? 4 : (zNearRaw > 160 ? 2 : 1);
    if (!isIdle && lodStep > 1) {
      const candStart = Math.max(endIdx, idx - lodStep + 1) * STEP;
      const candEnd = (idx + 1) * STEP;
      if (overlapsAnyStation(candStart, candEnd)) lodStep = 1;
    }
    const prevIdx = Math.max(endIdx, idx - lodStep + 1);
    const sNear = Math.max(prevIdx * STEP, camPos + 1.2);
    const sFar = (idx + 1) * STEP;
    const useIdx = prevIdx;
    idx = prevIdx - 1;
    if (sFar > ROUTE.MAX_Z + 80 && !isIdle) continue;
    drawOuterLayerSlice(sNear, sFar, useIdx, useIdx * STEP);
  }

  // Pass 3A: Station B Siding Departure Red Signal (2325m) — Entry Home Signal (1910m) is attached right of outer 1910m signal!
  if (!isIdle) {
    if (2325 > camPos + 1.5 && 2325 < camPos + FAR_Z) {
      const fDep = Math.max(0.08, 1 - (2325 - camPos) / FAR_Z);
      drawBlockSignal({ pos: 2325, aspect: 'stop' }, fDep, 4.85, 1.0);
    }
    flushSignalGlows();
  }

  // Pass 3B: Overhead Gantries BEHIND Preceding Train (start from 320m)
  const precTailZ = (!isIdle && game.prec.active) ? (game.prec.pos - TRAIN_SPEC.PREC_TOTAL_LEN) : Infinity;
  if (precTailZ < Infinity) {
    for (let idx = overheadStartIdx; idx >= endIdx; idx--) {
      const gridWzNear = idx * STEP;
      const sNear = Math.max(gridWzNear, camPos + 1.2);
      const sFar = (idx + 1) * STEP;
      if (sFar > ROUTE.MAX_Z + 80 || sNear < precTailZ) continue;
      drawOverheadLayerSlice(sNear, sFar, idx, gridWzNear);
    }
  }

  // Pass 4: Preceding Train (WHOLE 20m rigid cars on Outer Main / Station B Siding)
  if (!isIdle && game.prec.active) {
    drawTrainInSlice(camPos + 1.2, camPos + FAR_Z, game.prec.pos, TRAIN_SPEC.PREC_CARS, getOuterSidingX, () => 0, false);
  }

  // Pass 5: Overhead Catenary Wires & Rounded Gantries IN FRONT of Preceding Train (start from 320m)
  for (let idx = overheadStartIdx; idx >= endIdx; idx--) {
    const gridWzNear = idx * STEP;
    const sNear = Math.max(gridWzNear, camPos + 1.2);
    const sFar = (idx + 1) * STEP;
    if (sFar > ROUTE.MAX_Z + 80 && !isIdle) continue;
    if (precTailZ < Infinity && sNear >= precTailZ) continue;
    drawOverheadLayerSlice(sNear, sFar, idx, gridWzNear);
  }

  // Pass 5B: 2nd upcoming Outer Main Line signal (0.3x brightness, before fog)
  if (!isIdle && nextSigIdx >= 0) {
    if (nextSigIdx + 1 < game.signals.length && game.signals[nextSigIdx + 1].pos <= ROUTE.MAX_Z) {
      const s2 = game.signals[nextSigIdx + 1];
      const f2 = Math.max(0.08, 1 - (s2.pos - camPos) / 980);
      if (s2.pos === 1910) {
        drawBlockSignal(s2, f2, -2.02, 0.3, 0, -1.78, true);
        const sidAsp = (game.prec.active && !game.prec.inSiding && game.prec.pos < 1915) ? 'proceed' : 'stop';
        drawBlockSignal({ pos: 1910, aspect: sidAsp }, f2, -1.54, 0.15, -0.45, -1.78, false);
      } else {
        drawBlockSignal(s2, f2, null, 0.3);
      }
    }
    flushSignalGlows();
  }

  // Pseudo-fog horizon veil (cached offscreen canvas modulated by globalAlpha)
  ensureOverlayGradCaches(W, H);
  const fogStrength = Math.max(0, 1 - inStationLight);
  if (fogStrength > 0.01 && _fogCanvas) {
    ctx.save();
    ctx.globalAlpha = fogStrength;
    ctx.drawImage(_fogCanvas, 0, vy - H * 0.25, W, H * 0.5);
    ctx.restore();
  }

  // Pass 5C: Nearest (1st upcoming) Outer Main Line signal drawn AFTER fog (completely unaffected by fog!)
  // When it is the 1910m signal, also draw the B-siding home signal attached immediately to its right & slightly lower!
  if (!isIdle && nextSigIdx >= 0) {
    const s1 = game.signals[nextSigIdx];
    if (s1.pos <= ROUTE.MAX_Z) {
      if (s1.pos === 1910) {
        drawBlockSignal(s1, 1.0, -2.02, 1.0, 0, -1.78, true);
        const sidAsp = (game.prec.active && !game.prec.inSiding && game.prec.pos < 1915) ? 'proceed' : 'stop';
        drawBlockSignal({ pos: 1910, aspect: sidAsp }, 1.0, -1.54, 0.5, -0.45, -1.78, false);
      } else {
        drawBlockSignal(s1, 1.0, null, 1.0);
      }
      flushSignalGlows();
    }
  }

  /* --- C. POST-ATMOSPHERE BLOOMS (PILOT LAMPS, PARALLEL AURA) --- */
  // Glowing Rival Side Pilot Lamps (戸閉灯 — RED, pre-rendered sprite within 200m)
  for (let i = 0; i < pilotLampGlows.length; i++) {
    const pl = pilotLampGlows[i];
    if (pl.z >= 200) continue;
    const distFade = Math.max(0, Math.min(1, 1 - pl.z / 200));
    const pulse = (0.88 + 0.12 * Math.sin(game.wallTime * 11 + i)) * distFade;
    const coreR = Math.max(1.2, 0.065 * pl.s);
    const haloR = Math.max(3.5, coreR * 3.6);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.drawImage(GLOW_SPRITES.red, pl.x - haloR, pl.y - haloR, haloR * 2, haloR * 2);
    ctx.restore();

    ctx.fillStyle = `rgba(255, 75, 95, ${(0.95 * distFade).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(pl.x, pl.y, coreR, 0, Math.PI * 2);
    ctx.fill();
  }
  if (signalLampGlows.length) flushSignalGlows();

  // Brighter overhead station canopy wash (cached 1px vertical gradient)
  if (inStationLight > 0.02 && _stWashCanvas) {
    ctx.save();
    ctx.globalAlpha = inStationLight;
    ctx.drawImage(_stWashCanvas, 0, 0, W, H);
    ctx.restore();
  }

  // Subtle right-edge warm/emerald ambient window illumination (cached 1px horizontal gradients)
  if (!isIdle && game.fx.parallelGlow > 0.03) {
    const sgCanvas = game.isPerfectParallel ? _sideGlowPerfectCanvas : _sideGlowNormalCanvas;
    if (sgCanvas) {
      ctx.save();
      ctx.globalAlpha = game.fx.parallelGlow;
      ctx.drawImage(sgCanvas, W * 0.55, 0, W * 0.45, H);
      ctx.restore();
    }
  }

  // Subtle forward headlight cone near bottom of windshield (cached offscreen canvas)
  ctx.drawImage(ensureHeadlightConeCache(W, H), 0, H * 0.45, W, H * 0.55);
}

/* ============================================================================
   7. ANALOG SPEEDOMETER (WHITE DIAL, CROPPED TO 40-60-80-100; 120 EXITS BOTTOM)
   ============================================================================ */
let _speedoDialCanvas = null;
let _speedoDialW = 0;
let _speedoDialH = 0;
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => { _speedoDialCanvas = null; });
}

function ensureSpeedoDialCache(W, H) {
  const cw = Math.max(1, Math.round(W));
  const ch = Math.max(1, Math.round(H));
  if (_speedoDialCanvas && _speedoDialW === cw && _speedoDialH === ch) return _speedoDialCanvas;
  _speedoDialCanvas = document.createElement('canvas');
  _speedoDialCanvas.width = cw;
  _speedoDialCanvas.height = ch;
  _speedoDialW = cw;
  _speedoDialH = ch;

  const dctx = _speedoDialCanvas.getContext('2d');
  const topPad = Math.max(24, ch * 0.18);
  const R = Math.min(cw * 0.44, Math.max(58, ch - topPad + 4));
  const cx = cw * 0.5;
  const cy = ch + 4;
  const degToRad = (d) => (d * Math.PI) / 180;
  const speedToAngle = (s) => degToRad(-90 + ((s - 60) / 20) * 42);

  dctx.beginPath();
  dctx.arc(cx, cy, R + 10, 0, Math.PI * 2);
  dctx.fillStyle = '#070a10';
  dctx.fill();
  dctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  dctx.lineWidth = 2;
  dctx.stroke();

  const faceGrad = dctx.createRadialGradient(cx, cy - R * 0.25, R * 0.1, cx, cy, R);
  faceGrad.addColorStop(0, '#eef3f9');
  faceGrad.addColorStop(0.82, '#d6dee8');
  faceGrad.addColorStop(1, '#aeb8c6');
  dctx.beginPath();
  dctx.arc(cx, cy, R, 0, Math.PI * 2);
  dctx.fillStyle = faceGrad;
  dctx.fill();

  for (let s = 20; s <= 120; s += 2) {
    const ang = speedToAngle(s);
    const isMajor = s % 20 === 0;
    const isMid = s % 10 === 0 && !isMajor;
    const rOuter = R - 5;
    const rInner = rOuter - (isMajor ? 14 : isMid ? 10 : 5.5);
    dctx.strokeStyle = isMajor ? '#121824' : '#3a4659';
    dctx.lineWidth = isMajor ? 2.2 : isMid ? 1.4 : 0.9;
    dctx.beginPath();
    dctx.moveTo(cx + Math.cos(ang) * rOuter, cy + Math.sin(ang) * rOuter);
    dctx.lineTo(cx + Math.cos(ang) * rInner, cy + Math.sin(ang) * rInner);
    dctx.stroke();

    if (isMajor && s >= 40 && s <= 100) {
      const rLabel = rOuter - 25;
      dctx.fillStyle = '#111722';
      dctx.font = `700 ${Math.max(10, Math.round(Math.min(13.5, R * 0.145)))}px "JetBrains Mono", monospace`;
      dctx.textAlign = 'center';
      dctx.textBaseline = 'middle';
      dctx.fillText(String(s), cx + Math.cos(ang) * rLabel, cy + Math.sin(ang) * rLabel);
    }
  }
  return _speedoDialCanvas;
}

function drawSpeedometer(ctx, W, H, dt) {
  const targetKmh = game.state === GAME_STATES.TITLE ? 88 : game.player.v * 3.6;
  game.fx.needleKmh += (targetKmh - game.fx.needleKmh) * Math.min(1, dt * 11);
  const kmh = game.fx.needleKmh;

  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(ensureSpeedoDialCache(W, H), 0, 0, W, H);

  const topPad = Math.max(24, H * 0.18);
  const R = Math.min(W * 0.44, Math.max(58, H - topPad + 4));
  const cx = W * 0.5;
  const cy = H + 4;
  const degToRad = (d) => (d * Math.PI) / 180;
  const speedToAngle = (s) => degToRad(-90 + ((s - 60) / 20) * 42);
  const gov = game.state === GAME_STATES.PLAYING ? getActiveGoverningLimit() : { limit: 120, aspect: 'proceed' };

  // Restricted zone highlight arc on outer rim (when 105 or 75)
  if (gov.limit < 120) {
    ctx.beginPath();
    ctx.arc(cx, cy, R - 4, speedToAngle(gov.limit), speedToAngle(120));
    ctx.strokeStyle = gov.limit <= 75 ? 'rgba(235, 130, 10, 0.85)' : 'rgba(20, 150, 210, 0.78)';
    ctx.lineWidth = 4.5;
    ctx.stroke();
  }

  // Analog Needle (dark crisp railway needle — naturally extends past bottom edge at 120 km/h!)
  const clampedKmh = Math.max(0, Math.min(126, kmh));
  const nAng = speedToAngle(clampedKmh);
  const isOver = gov.limit < 120 && kmh > gov.limit + 1.0;

  const nTipR = R - 9;
  const nTipX = cx + Math.cos(nAng) * nTipR;
  const nTipY = cy + Math.sin(nAng) * nTipR;

  ctx.save();
  ctx.strokeStyle = isOver ? '#e0283c' : '#141a24';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(nTipX, nTipY);
  ctx.stroke();

  // Black circular center hub cap (matching reference photo)
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(12, R * 0.19), 0, Math.PI * 2);
  ctx.fillStyle = '#151a22';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}


function drawTelemetryChart() {
  const canvas = document.getElementById('telemetry-canvas');
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const W = rect.width;
  const H = rect.height;
  const padL = 44;
  const padR = 12;
  const padT = 14;
  const padB = 20;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  ctx.clearRect(0, 0, W, H);

  const data = game.telemetry;
  if (!data || data.length < 2) return;

  // Focus X-axis on post-Station A parallel battle (or full run if ended early)
  const postAData = data.filter((pt) => pt.pPos >= 950);
  const plotData = postAData.length >= 2 ? postAData : data;

  const minT = plotData[0].t;
  const maxT = Math.max(minT + 10, plotData[plotData.length - 1].t);

  // Y-axis: 0m centered, +m = SELF ahead (top), -m = RIVAL ahead (bottom)
  const parBand = game.difficulty === 'expert' ? 23.4 : 39.0;
  const ultraBand = game.difficulty === 'expert' ? 6.0 : 10.0;
  let peakAbs = 60;
  for (let i = 0; i < plotData.length; i++) {
    const g = Math.abs(plotData[i].pPos - plotData[i].rPos);
    if (g > peakAbs) peakAbs = g;
  }
  const maxGap = Math.min(340, Math.ceil(peakAbs / 20) * 20);

  const toX = (t) => padL + ((t - minT) / (maxT - minT)) * plotW;
  const toY = (gap) => {
    const clamped = Math.max(-maxGap, Math.min(maxGap, gap));
    return padT + plotH * 0.5 - (clamped / maxGap) * (plotH * 0.5);
  };

  // Horizontal Parallel Zone Green Band (±parBand around 0m)
  const yParTop = toY(parBand);
  const yParBot = toY(-parBand);
  ctx.fillStyle = 'rgba(38, 240, 146, 0.14)';
  ctx.fillRect(padL, yParTop, plotW, yParBot - yParTop);

  // Inner Ultra-Sync Band (±ultraBand around 0m)
  const yUltTop = toY(ultraBand);
  const yUltBot = toY(-ultraBand);
  ctx.fillStyle = 'rgba(56, 214, 255, 0.14)';
  ctx.fillRect(padL, yUltTop, plotW, yUltBot - yUltTop);

  // Center 0m line (Perfect Alignment)
  const yZero = toY(0);
  ctx.strokeStyle = 'rgba(38, 240, 146, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(padL, yZero);
  ctx.lineTo(W - padR, yZero);
  ctx.stroke();
  ctx.setLineDash([]);

  // Vertical Station Reference Lines (駅 omitted in chart: 明吉 / 本澄白河 / 武迫)
  const stRefs = [
    { z: 1000, label: '明吉' },
    { z: 2300, label: '本澄白河' },
    { z: 3600, label: '武迫' }
  ];
  ctx.font = '600 9px "JetBrains Mono", monospace';
  stRefs.forEach((st) => {
    const hit = plotData.find((pt) => pt.pPos >= st.z);
    if (!hit) return;
    const x = toX(hit.t);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + plotH);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(139, 155, 184, 0.85)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const labelX = Math.max(padL + 16, Math.min(W - padR - 14, x));
    ctx.fillText(st.label, labelX, 2);
  });

  // Y-axis labels (+maxGap SELF先行, 0, -maxGap RIVAL先行)
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(56, 214, 255, 0.85)';
  ctx.fillText(`+${maxGap}m`, padL - 5, padT + 4);
  ctx.fillStyle = 'rgba(38, 240, 146, 0.95)';
  ctx.fillText('0m', padL - 5, yZero);
  ctx.fillStyle = 'rgba(255, 184, 48, 0.85)';
  ctx.fillText(`-${maxGap}m`, padL - 5, padT + plotH - 4);

  // Relative Gap Curve (pPos - rPos)
  ctx.strokeStyle = '#38d6ff';
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  plotData.forEach((pt, idx) => {
    const x = toX(pt.t);
    const y = toY(pt.pPos - pt.rPos);
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Bottom time & direction legend
  ctx.fillStyle = 'rgba(139, 155, 184, 0.72)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`${Math.round(minT)}s`, padL, H - 2);
  ctx.textAlign = 'center';
  ctx.fillText('▲ SELF先行 / ▼ RIVAL先行', padL + plotW * 0.5, H - 2);
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(maxT)}s`, W - padR, H - 2);
}


function resizeCanvases() {
  // Cap DPR at 1.5 to cut fill-rate load by 40-60% on Retina/mobile screens with minimal visual difference
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);

  const mRect = mainCanvas.getBoundingClientRect();
  mainW = Math.max(1, mRect.width);
  mainH = Math.max(1, mRect.height);
  mainCanvas.width = Math.round(mainW * dpr);
  mainCanvas.height = Math.round(mainH * dpr);
  mainCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const sRect = speedoCanvas.getBoundingClientRect();
  speedoW = Math.max(1, sRect.width);
  speedoH = Math.max(1, sRect.height);
  speedoCanvas.width = Math.round(speedoW * dpr);
  speedoCanvas.height = Math.round(speedoH * dpr);
  speedoCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (game.state === GAME_STATES.PAUSED || game.state === GAME_STATES.RESULT || game.state === GAME_STATES.GAMEOVER) {
    drawElevatedView(mainCtx, mainW, mainH);
    drawSpeedometer(speedoCtx, speedoW, speedoH, 0);
  }
  if (game.state === GAME_STATES.RESULT || game.state === GAME_STATES.GAMEOVER) {
    drawTelemetryChart();
  }
}

