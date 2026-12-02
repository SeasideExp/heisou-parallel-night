'use strict';

/* ============================================================================
   10. CANVAS SIZING, STATE TRANSITIONS & INPUT CONTROLS
   ============================================================================ */
let mainW = 800, mainH = 500;
let speedoW = 240, speedoH = 120;


function blurActiveElement() {
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
}

function hideAllSubModals() {
  setOverlayHidden('help-overlay', true);
  setOverlayHidden('score-overlay', true);
  setOverlayHidden('memo-overlay', true);
  setOverlayHidden('audio-overlay', true);
  setOverlayHidden('testrun-overlay', true);
  setOverlayHidden('about-overlay', true);
}

function startGame(isTestRun = false) {
  game.isTestRun = Boolean(isTestRun);
  sound.init();
  resetRun();
  hudUpdateTimer = 0;
  game.launchTimer = 2.5;
  game.state = GAME_STATES.PLAYING;
  hideAllSubModals();
  setOverlayHidden('title-overlay', true);
  setOverlayHidden('pause-overlay', true);
  setOverlayHidden('result-overlay', true);
  blurActiveElement();
  document.getElementById('launch-sub-text').textContent = game.isTestRun
    ? `試運転モード（${DIFF_CONFIG[game.difficulty].jp}判定・スコア非記録）`
    : DIFF_CONFIG[game.difficulty].launchText;
  document.getElementById('launch-overlay').classList.add('show');
  sound.playLaunchHorn();
  sound.playGameBgm();
}

function pauseGame() {
  if (game.state !== GAME_STATES.PLAYING) return;
  game.state = GAME_STATES.PAUSED;
  sound.updateContinuous(0, 0, false);
  sound.pauseBgm();
  document.getElementById('launch-overlay').classList.remove('show');
  setOverlayHidden('pause-overlay', false);
}

function resumeGame() {
  if (game.state !== GAME_STATES.PAUSED) return;
  game.state = GAME_STATES.PLAYING;
  sound.resumeBgm();
  setOverlayHidden('pause-overlay', true);
  blurActiveElement();
  if (game.launchTimer > 0) {
    document.getElementById('launch-overlay').classList.add('show');
  }
}

function returnToTitle() {
  game.state = GAME_STATES.TITLE;
  game.isTestRun = false;
  game.difficulty = game.selectedDifficulty;
  game.launchTimer = 0;
  game.passengerMsgTimer = 0;
  game.driverSpeechText = '';
  game.assistActive = false;
  game.autoDriveActive = false;
  hudUpdateTimer = 0;
  sound.updateContinuous(0, 0, false);
  sound.playTitleBgm();
  document.getElementById('launch-overlay').classList.remove('show');
  hideAllSubModals();
  setOverlayHidden('pause-overlay', true);
  setOverlayHidden('result-overlay', true);
  setOverlayHidden('title-overlay', false);
  document.getElementById('parallel-badge').classList.remove('active', 'perfect');
  document.getElementById('event-banner').className = '';
  document.getElementById('driver-speech-bubble').classList.remove('visible');
  document.getElementById('passenger-toast').classList.remove('visible');
  document.getElementById('speedo-overflow-callout').classList.remove('show', 'over');
  document.getElementById('assist-badge').classList.remove('active');
  document.getElementById('auto-drive-badge').classList.remove('active');
  document.getElementById('score-popup-stack').innerHTML = '';
}

function toggleSound() {
  sound.init();
  const next = !sound.enabled;
  sound.setEnabled(next);
  const btn = document.getElementById('btn-sound');
  btn.classList.toggle('muted', !next);
  document.getElementById('sound-icon').textContent = next ? '🔊' : '🔇';
  document.getElementById('sound-label').textContent = next ? 'ON' : 'OFF';
}

// Difficulty selector
document.querySelectorAll('#diff-grid .diff-card').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll('#diff-grid .diff-card').forEach((c) => c.classList.remove('selected'));
    card.classList.add('selected');
    game.selectedDifficulty = card.dataset.diff;
    game.difficulty = game.selectedDifficulty;
    document.getElementById('hud-diff-pill').textContent = DIFF_CONFIG[game.difficulty].code;
  });
});

// One-handle mascon touch/click controls with long-press repeat
function bindMasconRepeat(elId, delta) {
  const el = document.getElementById(elId);
  if (!el) return;
  let delayTid = null;
  let repeatTid = null;
  const stopRepeat = () => {
    if (delayTid) { clearTimeout(delayTid); delayTid = null; }
    if (repeatTid) { clearInterval(repeatTid); repeatTid = null; }
  };
  const step = () => {
    if (game.state !== GAME_STATES.PLAYING || game.launchTimer > 0) { stopRepeat(); return; }
    sound.init();
    setNotch(game.player.notch + delta);
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    stopRepeat();
    step();
    delayTid = setTimeout(() => {
      repeatTid = setInterval(step, 150);
    }, 260);
  });
  ['pointerup', 'pointerleave', 'pointercancel', 'lostpointercapture', 'contextmenu'].forEach((ev) => {
    el.addEventListener(ev, stopRepeat);
  });
  window.addEventListener('blur', stopRepeat);
}
bindMasconRepeat('btn-notch-brake', -1);
bindMasconRepeat('btn-notch-power', 1);
document.getElementById('btn-notch-neutral').addEventListener('click', () => {
  if (game.state !== GAME_STATES.PLAYING || game.launchTimer > 0) return;
  sound.init();
  setNotch(0);
});

// Overlay & HUD buttons
document.getElementById('btn-start').addEventListener('click', () => startGame(false));
document.getElementById('btn-open-testrun').addEventListener('click', () => {
  setOverlayHidden('testrun-overlay', false);
});
document.getElementById('btn-close-testrun').addEventListener('click', () => {
  setOverlayHidden('testrun-overlay', true);
});
document.getElementById('btn-start-testrun').addEventListener('click', () => startGame(true));
document.querySelectorAll('#testrun-overlay .tr-seg-group').forEach((group) => {
  const key = group.dataset.trKey;
  group.querySelectorAll('.tr-seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      group.querySelectorAll('.tr-seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const v = btn.dataset.val;
      if (key === 'startPos' || key === 'precSpeed') game.testRunConfig[key] = parseInt(v, 10);
      else if (key === 'rushDelay') game.testRunConfig[key] = parseFloat(v);
      else if (key === 'brakeAssist') game.testRunConfig[key] = (v === 'on');
      else game.testRunConfig[key] = v;
    });
  });
});
document.getElementById('btn-open-about').addEventListener('click', (e) => {
  e.stopPropagation();
  setOverlayHidden('about-overlay', false);
});
document.getElementById('btn-close-about').addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  setOverlayHidden('about-overlay', true);
  blurActiveElement();
});

// Sync top-right version badge & about modal version text
const verBadgeEl = document.getElementById('title-ver-badge');
if (verBadgeEl && typeof APP_VERSION !== 'undefined') {
  verBadgeEl.textContent = APP_VERSION;
}
const aboutVerEl = document.getElementById('about-ver-text');
if (aboutVerEl && typeof APP_VERSION !== 'undefined') {
  aboutVerEl.textContent = APP_VERSION;
}
document.getElementById('btn-open-help').addEventListener('click', () => {
  setOverlayHidden('help-overlay', false);
});
document.getElementById('btn-close-help').addEventListener('click', () => {
  setOverlayHidden('help-overlay', true);
});
document.getElementById('btn-open-score').addEventListener('click', () => {
  const activeTab = document.querySelector('#score-tabs .score-tab-btn.active');
  const diffKey = activeTab ? activeTab.dataset.sdiff : 'novice';
  renderScoreModal(diffKey);
  setOverlayHidden('score-overlay', false);
});
document.getElementById('btn-close-score').addEventListener('click', () => {
  setOverlayHidden('score-overlay', true);
});
document.querySelectorAll('#score-tabs .score-tab-btn').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('#score-tabs .score-tab-btn').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    renderScoreModal(tab.dataset.sdiff);
  });
});
document.getElementById('btn-open-memo').addEventListener('click', () => {
  setOverlayHidden('memo-overlay', false);
});
document.getElementById('btn-close-memo').addEventListener('click', () => {
  setOverlayHidden('memo-overlay', true);
});

// Audio settings modal & volume sliders
function syncAudioSlidersUI() {
  const map = [
    ['vol-title-bgm', 'vol-title-bgm-val', 'titleBgm'],
    ['vol-master', 'vol-master-val', 'master'],
    ['vol-bgm', 'vol-bgm-val', 'bgm'],
    ['vol-se', 'vol-se-val', 'se']
  ];
  map.forEach(([inputId, valId, key]) => {
    const pct = Math.round((sound.vols[key] ?? 0.5) * 100);
    const inp = document.getElementById(inputId);
    const lbl = document.getElementById(valId);
    if (inp) inp.value = String(pct);
    if (lbl) lbl.textContent = pct + '%';
  });
  document.querySelectorAll('#audio-bgm-mode .tr-seg-btn').forEach((btn) => {
    const isLight = btn.dataset.light === '1';
    btn.classList.toggle('active', isLight === Boolean(sound.vols.lightBgm));
  });
}
syncAudioSlidersUI();

document.querySelectorAll('#audio-bgm-mode .tr-seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const isLight = btn.dataset.light === '1';
    sound.setLightBgm(isLight);
    syncAudioSlidersUI();
  });
});

document.getElementById('btn-open-audio').addEventListener('click', () => {
  sound.init();
  if (game.state === GAME_STATES.TITLE) sound.playTitleBgm();
  syncAudioSlidersUI();
  setOverlayHidden('audio-overlay', false);
});
document.getElementById('btn-close-audio').addEventListener('click', () => {
  setOverlayHidden('audio-overlay', true);
});
[
  ['vol-title-bgm', 'vol-title-bgm-val', 'titleBgm'],
  ['vol-master', 'vol-master-val', 'master'],
  ['vol-bgm', 'vol-bgm-val', 'bgm'],
  ['vol-se', 'vol-se-val', 'se']
].forEach(([inputId, valId, key]) => {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  inp.addEventListener('input', () => {
    const pct = parseInt(inp.value, 10) || 0;
    document.getElementById(valId).textContent = pct + '%';
    sound.setVolumeSetting(key, pct / 100);
  });
});

// Auto-start Title BGM (124bpm) on first user gesture while on Title screen (skip if clicking Start)
window.addEventListener('pointerdown', (e) => {
  if (game.state !== GAME_STATES.TITLE) return;
  if (e.target && e.target.closest && e.target.closest('#btn-start, #btn-start-testrun')) return;
  sound.init();
  sound.playTitleBgm();
}, { once: true });
document.getElementById('btn-sound').addEventListener('click', toggleSound);
document.getElementById('btn-pause').addEventListener('click', () => {
  if (game.state === GAME_STATES.PLAYING) pauseGame();
  else if (game.state === GAME_STATES.PAUSED) resumeGame();
});
document.getElementById('btn-quick-restart').addEventListener('click', () => {
  if (game.state !== GAME_STATES.TITLE) startGame(game.isTestRun);
});
document.getElementById('btn-resume').addEventListener('click', resumeGame);
document.getElementById('btn-pause-retry').addEventListener('click', () => startGame(game.isTestRun));
document.getElementById('btn-pause-title').addEventListener('click', returnToTitle);
document.getElementById('btn-res-retry').addEventListener('click', () => startGame(game.isTestRun));
document.getElementById('btn-res-title').addEventListener('click', returnToTitle);
let copyResetTid = null;
document.getElementById('btn-res-copy').addEventListener('click', () => {
  const text = game.lastShareText || '';
  if (!text) return;
  const btn = document.getElementById('btn-res-copy');
  const markCopied = () => {
    if (!btn) return;
    if (copyResetTid) clearTimeout(copyResetTid);
    btn.textContent = 'コピー完了';
    copyResetTid = setTimeout(() => {
      btn.textContent = 'SNSコピー';
      copyResetTid = null;
    }, 1800);
  };
  const fallbackCopy = () => {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    markCopied();
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(markCopied).catch(fallbackCopy);
  } else {
    fallbackCopy();
  }
});
document.getElementById('btn-res-x').addEventListener('click', () => {
  const text = game.lastShareText || '';
  if (!text) return;
  const url = 'https://x.com/intent/tweet?text=' + encodeURIComponent(text);
  window.open(url, '_blank', 'noopener,noreferrer');
});

// Keyboard controls
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key;
  if (['ArrowUp', 'ArrowDown', 'Space', ' '].includes(key) || e.code === 'Space') {
    if (game.state === GAME_STATES.PLAYING) e.preventDefault();
  }

  if (key === 'Escape') {
    if (e.repeat) return;
    if (game.state === GAME_STATES.TITLE) {
      const subOrder = ['memo-overlay', 'score-overlay', 'help-overlay', 'audio-overlay', 'testrun-overlay', 'about-overlay'];
      for (let i = 0; i < subOrder.length; i++) {
        const el = document.getElementById(subOrder[i]);
        if (el && !el.classList.contains('hidden')) {
          setOverlayHidden(subOrder[i], true);
          return;
        }
      }
      return;
    }
    if (game.state === GAME_STATES.PLAYING) pauseGame();
    else if (game.state === GAME_STATES.PAUSED) resumeGame();
    return;
  }
  if (key === 'm' || key === 'M') {
    if (e.repeat) return;
    toggleSound();
    return;
  }
  if ((key === 'r' || key === 'R') && game.state !== GAME_STATES.TITLE) {
    if (e.repeat) return;
    startGame(game.isTestRun);
    return;
  }
  if (key === 'Enter' && (game.state === GAME_STATES.RESULT || game.state === GAME_STATES.GAMEOVER)) {
    if (e.repeat) return;
    const active = document.activeElement;
    if (active && active !== document.body && active.id !== 'btn-res-retry' && active.matches && active.matches('button, a, input, select, textarea')) {
      return;
    }
    e.preventDefault();
    startGame(game.isTestRun);
    return;
  }
  if (game.state !== GAME_STATES.PLAYING || game.launchTimer > 0) return;

  // Real one-handle mascon direction: UP (W/↑) = Brake, DOWN (S/↓) = Power
  if (key === 'w' || key === 'W' || key === 'ArrowUp') {
    setNotch(game.player.notch - 1);
  } else if (key === 's' || key === 'S' || key === 'ArrowDown') {
    setNotch(game.player.notch + 1);
  } else if (e.code === 'Space' || key === 'n' || key === 'N') {
    if (e.repeat) return;
    setNotch(0);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === GAME_STATES.PLAYING) {
    pauseGame();
  }
});

window.addEventListener('resize', resizeCanvases);

/* ============================================================================
   11. MAIN ANIMATION LOOP
   ============================================================================ */
let lastTs = performance.now();
let hudUpdateTimer = 0;
let titleRenderTimer = 0.07; // Draw immediately on first frame
let speedoRenderTimer = 0.04;
function frame(ts) {
  const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
  lastTs = ts;
  game.wallTime += dt;

  if (game.state === GAME_STATES.TITLE) {
    game.idleScroll = (game.idleScroll + 26 * dt) % 1800;
    titleRenderTimer += dt;
    // Title screen background is blurred: 15fps (~66ms) is plenty and saves CPU/GPU
    if (titleRenderTimer >= 0.066) {
      const renderDt = titleRenderTimer;
      titleRenderTimer = 0;
      drawElevatedView(mainCtx, mainW, mainH);
      drawSpeedometer(speedoCtx, speedoW, speedoH, renderDt);
    }
    requestAnimationFrame(frame);
    return;
  }

  if (game.state === GAME_STATES.PLAYING) {
    if (game.launchTimer > 0) {
      game.launchTimer = Math.max(0, game.launchTimer - dt);
      if (game.launchTimer <= 0) {
        document.getElementById('launch-overlay').classList.remove('show');
      }
    } else {
      updateSimulation(dt);
      hudUpdateTimer += dt;
      if (hudUpdateTimer >= 0.066) {
        hudUpdateTimer = 0;
        updateConsoleDOM();
      }
    }
    drawElevatedView(mainCtx, mainW, mainH);
    speedoRenderTimer += dt;
    // Speedometer needle updates at 30fps (~33ms)
    if (speedoRenderTimer >= 0.033) {
      const sDt = speedoRenderTimer;
      speedoRenderTimer = 0;
      drawSpeedometer(speedoCtx, speedoW, speedoH, sDt);
    }
  }

  requestAnimationFrame(frame);
}

// Close sub-modals on backdrop click
['help-overlay', 'score-overlay', 'memo-overlay', 'audio-overlay', 'testrun-overlay', 'about-overlay'].forEach((id) => {
  const ov = document.getElementById(id);
  if (!ov) return;
  ov.addEventListener('click', (e) => {
    if (e.target === ov) {
      e.stopPropagation();
      setOverlayHidden(id, true);
      blurActiveElement();
    }
  });
});

// Preload all 4 driver portraits to prevent flicker on first expression change
['driver_normal.webp', 'driver_anxious.webp', 'driver_talk.webp', 'driver_parallel.webp'].forEach((f) => {
  const img = new Image();
  img.src = 'assets/' + f;
});

// Initialize overlay inert states, layout and start render loop
document.querySelectorAll('.overlay-backdrop').forEach((ov) => {
  if ('inert' in ov) ov.inert = ov.classList.contains('hidden');
});
resizeCanvases();
resetRun();
requestAnimationFrame(frame);
