'use strict';

function setOverlayHidden(id, hidden) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.toggle('hidden', hidden);
  if ('inert' in el) {
    el.inert = hidden;
  }
  if (hidden && document.activeElement && el.contains(document.activeElement)) {
    if (typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  }
}

function setPassengerVoice(text, mood, priority, duration = 3.4) {
  if (game.passengerMsgTimer > 0 && priority < game.passengerMsgPriority) return;
  game.passengerText = text;
  game.passengerMood = mood;
  game.passengerMsgPriority = priority;
  game.passengerMsgTimer = duration;
}

function showBanner(text, type = 'info', duration = 2.6) {
  const el = document.getElementById('event-banner');
  el.textContent = text;
  el.className = 'show ' + type;
  game.bannerTimer = duration;
}

function pushScorePopup(label, pts, tone = 'good') {
  const stack = document.getElementById('score-popup-stack');
  if (!stack) return;
  const item = document.createElement('div');
  item.className = 'score-pop' + (tone === 'perfect' ? ' perfect' : tone === 'penalty' ? ' penalty' : '');
  const sign = pts >= 0 ? '+' : '';
  const lblSpan = document.createElement('span');
  lblSpan.className = 'score-pop-label';
  lblSpan.textContent = label;
  const ptsSpan = document.createElement('span');
  ptsSpan.textContent = `${sign}${pts}`;
  item.appendChild(lblSpan);
  item.appendChild(ptsSpan);
  stack.appendChild(item);
  while (stack.children.length > 5) {
    stack.removeChild(stack.firstChild);
  }
  setTimeout(() => {
    if (item.parentNode) item.parentNode.removeChild(item);
  }, 1900);
}


/* ============================================================================
   8. CONSOLE DOM SYNCHRONIZATION
   ============================================================================ */
function updateNotchUI() {
  const n = game.player.notch;
  const labelEl = document.getElementById('mascon-current-notch');
  const tbarEl = document.getElementById('mascon-tbar');
  if (labelEl) {
    labelEl.textContent = n === 0 ? 'N' : (n > 0 ? `P${n}` : `B${-n}`);
    labelEl.className = 'oh-current-notch ' + (n === 0 ? 'neutral' : (n > 0 ? 'power' : 'brake'));
  }
  if (tbarEl) {
    // Vertical one-handle mascon: -5 (B5) -> top 12%, 0 (N) -> 52%, +4 (P4) -> 88%
    const pct = 52 + (n / 5) * 38;
    tbarEl.style.top = `${Math.max(12, Math.min(88, pct)).toFixed(1)}%`;
    tbarEl.className = 'oh-tbar ' + (n === 0 ? 'neutral' : (n > 0 ? 'power' : 'brake'));
  }
}

function updateRouteTicksUI() {
  const span = Math.max(100, ROUTE.END_GAME_Z - game.startPos);
  const pctA = Math.max(0, Math.min(100, ((1000 - game.startPos) / span) * 100));
  const pctB = Math.max(0, Math.min(100, ((2300 - game.startPos) / span) * 100));
  document.getElementById('tick-a').style.left = pctA.toFixed(2) + '%';
  document.getElementById('tick-b').style.left = pctB.toFixed(2) + '%';
  document.getElementById('rn-start').textContent = `START ${game.startPos}m`;
}

function updateConsoleDOM() {
  // 1. Governing Signal & Speedometer overflow digital callout (>= 103 km/h)
  const gov = getActiveGoverningLimit();
  const calloutEl = document.getElementById('speedo-overflow-callout');
  const curKmh = game.player.v * 3.6;
  if (game.state === GAME_STATES.PLAYING && curKmh >= 103) {
    calloutEl.textContent = `${Math.round(curKmh)} km/h`;
    calloutEl.classList.add('show');
    calloutEl.classList.toggle('over', gov.limit < 120 && curKmh > gov.limit + 1.0);
  } else {
    calloutEl.classList.remove('show', 'over');
  }

  // Brake Assist & Novice Auto-Drive Badges
  const assistEl = document.getElementById('assist-badge');
  if (assistEl) {
    assistEl.classList.toggle('active', game.state === GAME_STATES.PLAYING && game.assistActive);
  }
  const autoEl = document.getElementById('auto-drive-badge');
  if (autoEl) {
    autoEl.classList.toggle('active', game.state === GAME_STATES.PLAYING && game.autoDriveActive);
  }

  // 2. Parallel Sync Floating Badge
  const pBadge = document.getElementById('parallel-badge');
  const syncTitle = document.getElementById('sync-title-text');
  const syncSub = document.getElementById('sync-sub-text');
  if (game.state === GAME_STATES.PLAYING && game.isParallel) {
    pBadge.classList.add('active');
    pBadge.classList.toggle('perfect', game.isPerfectParallel || game.isUltraParallel);
    syncTitle.textContent = game.isUltraParallel
      ? 'ULTRA SYNC'
      : (game.isPerfectParallel ? 'PERFECT SYNC' : 'PARALLEL SYNC');
    syncSub.textContent = game.isUltraParallel
      ? '超先頭並走中！'
      : (game.isPerfectParallel ? '先頭並走中！' : '並走維持中');
  } else {
    pBadge.classList.remove('active', 'perfect');
  }

  // 3. Driver Expression (4 Custom Portraits: normal / anxious / talk / parallel) & Speech Bubble
  const drvFrame = document.getElementById('driver-frame');
  const drvPill = document.getElementById('driver-status-pill');
  const drvBubble = document.getElementById('driver-speech-bubble');
  drvFrame.className = 'square-portrait-wrap';
  drvPill.className = 'driver-status-pill';
  document.getElementById('drv-img-normal').style.display = game.driverMood === 'normal' ? '' : 'none';
  document.getElementById('drv-img-anxious').style.display = game.driverMood === 'anxious' ? '' : 'none';
  document.getElementById('drv-img-talk').style.display = game.driverMood === 'talk' ? '' : 'none';
  document.getElementById('drv-img-parallel').style.display = game.driverMood === 'parallel' ? '' : 'none';
  if (game.driverMood === 'parallel') {
    drvFrame.classList.add('mood-parallel');
    drvPill.classList.add('parallel');
    drvPill.textContent = 'PARALLEL!';
  } else if (game.driverMood === 'anxious') {
    drvFrame.classList.add('mood-anxious');
    drvPill.classList.add('anxious');
    drvPill.textContent = 'ALERT!';
  } else if (game.driverMood === 'talk') {
    drvPill.textContent = 'SPEAKING';
  } else {
    drvPill.textContent = 'FOCUSED';
  }
  if (game.state === GAME_STATES.PLAYING && game.driverSpeechText) {
    if (drvBubble.textContent !== game.driverSpeechText) drvBubble.textContent = game.driverSpeechText;
    drvBubble.classList.add('visible');
  } else {
    drvBubble.classList.remove('visible');
  }

  // 4. Passenger Voice (LINE-style popup only when timer > 0) & Discomfort Meter
  const paxToast = document.getElementById('passenger-toast');
  const paxFrame = document.getElementById('passenger-frame');
  const paxTag = document.getElementById('passenger-mood-tag');
  const bubble = document.getElementById('passenger-bubble');
  const showToast = game.state === GAME_STATES.PLAYING && game.passengerMsgTimer > 0;
  paxToast.classList.toggle('visible', showToast);

  paxFrame.className = 'passenger-icon-box';
  bubble.className = 'line-bubble';
  document.getElementById('pax-face-relaxed').style.display = game.passengerMood === 'relaxed' ? '' : 'none';
  document.getElementById('pax-face-delighted').style.display = game.passengerMood === 'delighted' ? '' : 'none';
  document.getElementById('pax-face-uneasy').style.display = game.passengerMood === 'uneasy' ? '' : 'none';
  document.getElementById('pax-face-annoyed').style.display = game.passengerMood === 'annoyed' ? '' : 'none';

  if (game.passengerMood === 'delighted') {
    paxFrame.classList.add('delighted');
    bubble.classList.add('happy');
    paxTag.textContent = '感動';
    paxTag.style.color = 'var(--cyan)';
  } else if (game.passengerMood === 'uneasy') {
    paxFrame.classList.add('uneasy');
    bubble.classList.add('warn');
    paxTag.textContent = '違和感';
    paxTag.style.color = 'var(--amber)';
  } else if (game.passengerMood === 'annoyed') {
    paxFrame.classList.add('annoyed');
    bubble.classList.add('danger');
    paxTag.textContent = '不満';
    paxTag.style.color = 'var(--crimson)';
  } else {
    paxTag.textContent = '快適';
    paxTag.style.color = 'var(--emerald)';
  }
  if (bubble.textContent !== game.passengerText) {
    bubble.textContent = game.passengerText;
  }

  const discPct = Math.round(game.discomfort);
  const pctEl = document.getElementById('suspicion-pct');
  pctEl.textContent = String(discPct).padStart(3, '0') + '%';
  pctEl.style.color = discPct >= 65 ? 'var(--crimson)' : (discPct >= 30 ? 'var(--amber)' : 'var(--emerald)');

  // 5. 5.0-Second On-Time Indicator (Sweep bar + status; dot removed)
  const sJp = document.getElementById('schedule-jp');
  const sEn = document.getElementById('schedule-en');
  sJp.className = 'schedule-jp';
  if (game.scheduleStatus === 'early') {
    sJp.classList.add('early');
    sJp.textContent = '早通傾向';
    sEn.textContent = 'AHEAD';
  } else if (game.scheduleStatus === 'behind') {
    sJp.classList.add('behind');
    sJp.textContent = 'やや遅延';
    sEn.textContent = 'SLIGHT DELAY';
  } else if (game.scheduleStatus === 'delay') {
    sJp.classList.add('delay');
    sJp.textContent = '遅延警告';
    sEn.textContent = 'DELAY ALERT';
  } else {
    sJp.textContent = '定通見込';
    sEn.textContent = 'ON SCHEDULE';
  }
  document.getElementById('sweep-fill').style.width = ((game.scheduleEvalTimer / 5.0) * 100).toFixed(1) + '%';

  // 6. Upper-Left Signal Indicator (upcoming signal + distance in meters; 抑速 blinks Y+G every 0.75s)
  const nextSig = getNextSignal();
  const displayAspect = nextSig ? nextSig.aspect : gov.aspect;
  const m0 = document.getElementById('msig-0');
  const m1 = document.getElementById('msig-1');
  const m2 = document.getElementById('msig-2');
  const m3 = document.getElementById('msig-3');
  const sAspJp = document.getElementById('sig-aspect-jp');
  const sAspSub = document.getElementById('sig-aspect-sub');
  const sDistEl = document.getElementById('sig-dist-text');
  const blinkOn = Math.floor(game.wallTime / 0.75) % 2 === 0;
  m0.className = 'sig-dot';
  m1.className = 'sig-dot';
  m2.className = 'sig-dot';
  m3.className = 'sig-dot';

  if (displayAspect === 'stop') {
    m1.classList.add('red');
    sAspJp.textContent = '停止';
    sAspJp.style.color = 'var(--crimson)';
    sAspSub.textContent = 'STOP 0';
  } else if (displayAspect === 'caution') {
    m2.classList.add('amber');
    sAspJp.textContent = '注意';
    sAspJp.style.color = 'var(--amber)';
    sAspSub.textContent = 'MAX 45';
  } else if (displayAspect === 'decel') {
    m0.classList.add('amber');
    m3.classList.add('green');
    sAspJp.textContent = '減速';
    sAspJp.style.color = 'var(--amber)';
    sAspSub.textContent = 'MAX 75';
  } else if (displayAspect === 'reduced') {
    if (blinkOn) {
      m0.classList.add('amber');
      m3.classList.add('green');
    }
    sAspJp.textContent = '抑速';
    sAspJp.style.color = 'var(--cyan)';
    sAspSub.textContent = 'MAX 105';
  } else {
    m3.classList.add('green');
    sAspJp.textContent = '進行';
    sAspJp.style.color = 'var(--emerald)';
    sAspSub.textContent = 'PROCEED';
  }

  if (nextSig) {
    const distM = Math.max(0, Math.round(nextSig.pos - game.player.pos));
    sDistEl.textContent = `あと ${distM}m`;
  } else {
    sDistEl.textContent = '最終区間';
  }

  // 7. Route Progress Bar
  const span = Math.max(100, ROUTE.END_GAME_Z - game.startPos);
  const pPct = Math.max(0, Math.min(100, ((game.player.pos - game.startPos) / span) * 100));
  const rPct = Math.max(0, Math.min(100, ((game.rival.pos - game.startPos) / span) * 100));
  document.getElementById('route-progress-fill').style.width = pPct.toFixed(2) + '%';
  document.getElementById('route-player-dot').style.left = pPct.toFixed(2) + '%';
  document.getElementById('route-rival-dot').style.left = rPct.toFixed(2) + '%';
  document.getElementById('rn-a').classList.toggle('passed', game.player.pos >= 1000);
  document.getElementById('rn-b').classList.toggle('passed', game.player.pos >= 2300);

  // 8. Left-Side Vertical Zoomed Parallel Radar (Self 8-car fixed at top=40px, Rival 6-car synced)
  const relM = game.rival.pos - game.player.pos; // + = rival ahead (upward), - = rival behind (downward)
  const pzRival = document.getElementById('pz-rival-train');
  const pzDelta = document.getElementById('pz-delta-text');
  const pxPerMeter = 0.50; // 20m car = 10px (8.5px body + 1.5px gap)
  const rivalTopPx = 44 - relM * pxPerMeter;
  pzRival.style.top = rivalTopPx.toFixed(1) + 'px';
  pzRival.classList.toggle('synced', game.isParallel);
  const roundedDelta = Math.round(relM);
  pzDelta.textContent = roundedDelta >= 0 ? `相手 +${roundedDelta}m` : `相手 ${roundedDelta}m`;
  pzDelta.classList.toggle('synced', game.isParallel);
}

/* ============================================================================
   9. RESULT, GAME OVER & TELEMETRY GRAPH
   ============================================================================ */
function populateResultModal(isGameOver) {
  const syncRatio = game.postStationATime > 0.5
    ? Math.min(1, (game.parallelTime + game.perfectTime * 0.2 + game.ultraTime * 0.35) / game.postStationATime)
    : 0;
  const syncPct = Math.round(syncRatio * 100);
  const impressionPct = Math.round(Math.min(100, game.impression));
  const effectiveDiscomfort = Math.round(Math.max(game.discomfort, game.maxDiscomfort * 0.7));

  const cfg = DIFF_CONFIG[game.difficulty];
  const okCps = game.checkpoints.filter((c) => c.status === 'ok').length;
  const pMult = cfg.parallelMult || 1.0;
  const parallelPts = isGameOver ? Math.round(syncPct * 20 * pMult) : Math.round(syncPct * 55 * pMult);
  const impressionPts = isGameOver ? 0 : Math.round(impressionPct * 25);
  const discomfortPenalty = Math.round(effectiveDiscomfort * (cfg.discomfortPenaltyMult || 45));
  const cpPts = isGameOver ? 0 : okCps * 500;
  const signalObeyPts = isGameOver ? 0 : (game.signalObeyCount || 0) * 200;
  const bonusPts = (game.bonusScore || 0) + (game.syncScore || 0);
  const signalPenaltyPts = game.signalViolations * 2000;
  const overspeedPenaltyPts = game.overspeedPenalty || 0;
  const rawScore = Math.max(0, parallelPts + impressionPts + cpPts + signalObeyPts + bonusPts - discomfortPenalty - signalPenaltyPts - overspeedPenaltyPts);

  // Populate detailed score breakdown in Result modal (separated Impression + and stronger Discomfort -)
  const bdEl = document.getElementById('res-score-breakdown');
  if (bdEl) {
    const rows = [
      `<div class="sb-row"><span>並走評価スコア (${syncPct}% × ${pMult.toFixed(1)}倍${isGameOver ? '・中断' : ''})</span><strong>+${parallelPts.toLocaleString()}</strong></div>`,
      `<div class="sb-row bonus"><span>感動ボーナス (感動 ${impressionPct}%${isGameOver ? '・中断無効' : ''})</span><strong>+${impressionPts.toLocaleString()}</strong></div>`,
      `<div class="sb-row"><span>定通チェックポイント (${okCps}/3 地点${isGameOver ? '・中断無効' : ''})</span><strong>+${cpPts.toLocaleString()}</strong></div>`
    ];
    if (signalObeyPts > 0) rows.push(`<div class="sb-row bonus"><span>信号遵守ボーナス (${game.signalObeyCount}回 × +200)</span><strong>+${signalObeyPts.toLocaleString()}</strong></div>`);
    if (game.syncScore > 0) rows.push(`<div class="sb-row bonus"><span>特別ボーナス：シンクロ！</span><strong>+${game.syncScore.toLocaleString()}</strong></div>`);
    if (game.bonuses.caughtUp) rows.push(`<div class="sb-row bonus"><span>特別ボーナス：追いついた！</span><strong>+5,000</strong></div>`);
    if (game.bonuses.maxSpeed) rows.push(`<div class="sb-row bonus"><span>特別ボーナス：夜の複々線、最高速度で</span><strong>+200</strong></div>`);
    if (game.bonuses.sandwich) rows.push(`<div class="sb-row bonus"><span>特別ボーナス：電車サンドイッチ</span><strong>+300</strong></div>`);
    if (game.bonuses.descendView) rows.push(`<div class="sb-row bonus"><span>特別ボーナス：下って行く並走が最高！</span><strong>+250</strong></div>`);
    if (game.bonuses.ascendView) rows.push(`<div class="sb-row bonus"><span>特別ボーナス：登ってくる並走が最高！</span><strong>+500</strong></div>`);
    if (discomfortPenalty > 0) rows.push(`<div class="sb-row penalty"><span>違和感ペナルティ (評価値 ${effectiveDiscomfort}% × ${cfg.discomfortPenaltyMult})</span><strong>-${discomfortPenalty.toLocaleString()}</strong></div>`);
    if (signalPenaltyPts > 0) rows.push(`<div class="sb-row penalty"><span>速度照査違反ペナルティ (${game.signalViolations}回 × -2,000)</span><strong>-${signalPenaltyPts.toLocaleString()}</strong></div>`);
    if (overspeedPenaltyPts > 0) rows.push(`<div class="sb-row penalty"><span>速度違反ペナルティ (超過km/h × -200)</span><strong>-${overspeedPenaltyPts.toLocaleString()}</strong></div>`);
    bdEl.innerHTML = rows.join('');
  }

  let grade = 'C';
  if (isGameOver) {
    grade = (game.gameoverType === 'left_behind' || game.gameoverType === 'speed_violations') ? 'E' : 'D';
  } else if (rawScore >= 20000 && game.signalViolations === 0 && effectiveDiscomfort <= 3 && game.syncScore > 0) {
    grade = 'SS';
  } else if (rawScore >= 8200 && game.signalViolations === 0 && effectiveDiscomfort <= 20) {
    grade = 'S';
  } else if (rawScore >= 6400 && game.signalViolations === 0 && effectiveDiscomfort <= 49) {
    grade = 'A';
  } else if (rawScore >= 4400) {
    grade = 'B';
  }

  document.getElementById('res-eyebrow').textContent = isGameOver
    ? (game.gameoverType === 'left_behind'
      ? 'OPERATION ABORTED — LEFT BEHIND'
      : game.gameoverType === 'speed_violations'
        ? 'OPERATION ABORTED — SPEED VIOLATIONS'
        : 'OPERATION ABORTED — PASSENGER DISTRUST')
    : 'ARRIVING 武迫 — RUN COMPLETE';
  document.getElementById('res-title').textContent = isGameOver
    ? (game.gameoverType === 'left_behind'
      ? '追いつけない！'
      : game.gameoverType === 'speed_violations'
        ? '度重なる速度超過'
        : 'GAME OVER')
    : 'OPERATION REPORT';
  const testRunSuffix = game.isTestRun ? '・試運転' : '';
  document.getElementById('res-subtitle').textContent = isGameOver
    ? (game.gameoverType === 'left_behind'
      ? `相手列車から300m以上離脱（${Math.round(game.player.pos)}m地点で乗務中断${testRunSuffix}）`
      : game.gameoverType === 'speed_violations'
        ? `上級判定で速度超過2回（${Math.round(game.player.pos)}m地点で乗務中断${testRunSuffix}）`
        : `違和感100%到達（${Math.round(game.player.pos)}m地点で乗務中断${testRunSuffix}）`)
    : (game.isTestRun
      ? '武迫駅減速開始地点(3600m)到達・試運転モード（スコア非記録）'
      : `武迫駅減速開始地点(3600m)到達・${DIFF_CONFIG[game.difficulty].jp}モード評価`);

  const gBadge = document.getElementById('res-grade');
  gBadge.textContent = grade;
  gBadge.className = 'grade-badge grade-' + grade;

  const goBox = document.getElementById('res-gameover-box');
  if (isGameOver) {
    goBox.style.display = 'block';
    goBox.textContent = game.gameoverReason;
  } else {
    goBox.style.display = 'none';
  }

  document.getElementById('res-sync').textContent = syncPct + '%';
  document.getElementById('res-comfort').textContent = impressionPct + '%';
  const sigEl = document.getElementById('res-signals');
  if (game.signalViolations === 0) {
    sigEl.textContent = 'PERFECT';
    sigEl.style.color = 'var(--emerald)';
  } else {
    sigEl.textContent = `${game.signalViolations} MISS`;
    sigEl.style.color = 'var(--crimson)';
  }
  document.getElementById('res-score').textContent = rawScore.toLocaleString();

  // Prepare SNS share summary
  const clearComments = {
    SS: '超・極上の並走を魅せました',
    S: '極上の並走を魅せました',
    A: '中々上手く並走できました',
    B: 'まぁまぁ並走できました',
    C: '普通の運転でした'
  };
  const shareComment = isGameOver
    ? (game.gameoverReason || game.lastDiscomfortCause || '上手く並走できませんでした。')
    : (clearComments[grade] || '普通の運転でした');
  const shareLines = [
    '夜間の電車並走劇！',
    shareComment,
    `${cfg.jp} ／ ランク：${grade} ／ スコア：${rawScore.toLocaleString()}pt`
  ];
  if ((game.syncCount || 0) > 0) {
    shareLines.push(`シンクロ獲得：${game.syncCount}回`);
  }
  shareLines.push(
    'https://seasideexp.github.io/heisou-parallel-night/',
    '#並走PARALLEL_NIGHT'
  );
  game.lastShareText = shareLines.join('\n');

  const shareCol = document.querySelector('.res-share-col');
  const chartShareRow = document.querySelector('.res-chart-share-row');
  if (shareCol && chartShareRow) {
    shareCol.style.display = game.isTestRun ? 'none' : 'flex';
    chartShareRow.style.gridTemplateColumns = game.isTestRun ? '1fr' : '';
  }

  // Save run record to localStorage (skip during Test Run mode!)
  if (!game.isTestRun) {
    const earnedBonuses = [];
    if (game.syncScore > 0) earnedBonuses.push('sync');
    if (game.bonuses.sandwich) earnedBonuses.push('sandwich');
    if (game.bonuses.descendView) earnedBonuses.push('descendView');
    if (game.bonuses.ascendView) earnedBonuses.push('ascendView');
    if (game.bonuses.caughtUp) earnedBonuses.push('caughtUp');
    if (game.bonuses.maxSpeed) earnedBonuses.push('maxSpeed');
    saveRunRecord(game.difficulty, grade, rawScore, earnedBonuses);
  }

  setOverlayHidden('result-overlay', false);
  requestAnimationFrame(() => drawTelemetryChart());
}

const SCORE_STORAGE_KEY = 'parallel_night_scores_v1';
const SPECIAL_BONUS_SHORT = {
  sync: 'シンクロ',
  sandwich: 'サンド',
  descendView: '下り',
  ascendView: '登り',
  caughtUp: '追いつき',
  maxSpeed: '120km'
};

const VALID_GRADES = new Set(['SS', 'S', 'A', 'B', 'C', 'D', 'E', 'F']);

function sanitizeRecord(rec) {
  if (!rec || typeof rec !== 'object') return null;
  const grade = VALID_GRADES.has(rec.grade) ? rec.grade : 'C';
  const score = Number.isFinite(Number(rec.score)) ? Math.max(0, Math.round(Number(rec.score))) : 0;
  const date = typeof rec.date === 'string' && /^\d{8}$/.test(rec.date) ? rec.date : '';
  const bonuses = Array.isArray(rec.bonuses)
    ? rec.bonuses.filter((k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(SPECIAL_BONUS_SHORT, k))
    : [];
  return { grade, score, date, bonuses };
}

function loadScoreStore() {
  const empty = {
    novice: { records: [] },
    standard: { records: [] },
    expert: { records: [] }
  };
  try {
    const raw = localStorage.getItem(SCORE_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    ['novice', 'standard', 'expert'].forEach((k) => {
      if (parsed && parsed[k] && Array.isArray(parsed[k].records)) {
        empty[k].records = parsed[k].records.map(sanitizeRecord).filter(Boolean);
      }
    });
  } catch (e) {
    // Ignore storage errors (e.g. private browsing)
  }
  return empty;
}

function saveRunRecord(diffKey, grade, score, earnedBonuses) {
  const store = loadScoreStore();
  const bucket = store[diffKey] || store.standard;
  const now = new Date();
  const y = String(now.getFullYear());
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  bucket.records.push({
    grade,
    score,
    date: y + m + d,
    bonuses: Array.isArray(earnedBonuses) ? earnedBonuses.slice() : []
  });
  bucket.records.sort((a, b) => b.score - a.score);
  bucket.records = bucket.records.slice(0, 10);

  try {
    localStorage.setItem(SCORE_STORAGE_KEY, JSON.stringify(store));
  } catch (e) {
    // Ignore storage errors
  }
}

function formatScoreDateHtml(yyyymmdd) {
  if (!yyyymmdd || yyyymmdd.length !== 8) return '--';
  const y = yyyymmdd.slice(0, 4);
  const m = yyyymmdd.slice(4, 6);
  const d = yyyymmdd.slice(6, 8);
  return `${y}<span class="score-date-unit">年</span>${m}<span class="score-date-unit">月</span>${d}<span class="score-date-unit">日</span>`;
}

function renderScoreModal(diffKey) {
  const store = loadScoreStore();
  const bucket = store[diffKey] || { records: [] };
  const diffLabel = DIFF_CONFIG[diffKey] ? DIFF_CONFIG[diffKey].jp : diffKey;
  document.getElementById('score-diff-label').textContent = diffLabel;

  const listEl = document.getElementById('score-list');
  if (!bucket.records.length) {
    listEl.innerHTML = '<div class="score-empty">まだ記録がありません</div>';
  } else {
    listEl.innerHTML = bucket.records.map((rec, idx) => {
      const bList = Array.isArray(rec.bonuses) ? rec.bonuses : [];
      const bonusHtml = bList.length
        ? `<div class="score-row-bonuses">${bList.map((k) => `<span class="score-mini-tag">${SPECIAL_BONUS_SHORT[k] || k}</span>`).join('')}</div>`
        : '';
      return `
        <div class="score-row">
          <div class="score-row-main">
            <span class="score-rank-num">#${idx + 1}</span>
            <span class="score-grade-pill grade-${rec.grade}">${rec.grade}</span>
            <span class="score-val">${Number(rec.score).toLocaleString()} pt</span>
            <span class="score-date">${formatScoreDateHtml(rec.date)}</span>
          </div>
          ${bonusHtml}
        </div>
      `;
    }).join('');
  }
}

function triggerResult() {
  game.state = GAME_STATES.RESULT;
  sound.updateContinuous(0, 0, false);
  sound.stopBgm();
  sound.playFinishFanfare(game.signalViolations === 0 && game.discomfort < 50);
  updateConsoleDOM();
  populateResultModal(false);
}

function triggerGameOver() {
  game.state = GAME_STATES.GAMEOVER;
  game.gameoverReason = game.lastDiscomfortCause;
  sound.updateContinuous(0, 0, false);
  sound.stopBgm();
  sound.playFinishFanfare(false);
  updateConsoleDOM();
  populateResultModal(true);
}

