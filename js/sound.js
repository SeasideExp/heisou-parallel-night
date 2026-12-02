'use strict';

/* ============================================================================
   3. WEB AUDIO SYNTHESIZER (IGBT-VVVF, Long-Rail Run, Joint, Notch, ATS, Chime)
   ============================================================================ */
/* ---------- Procedural seamless buffers for train running sound ---------- */
// 4.0s stereo long-welded-rail rolling loop recorded "at" 90 km/h (playbackRate = v / 90)
function createSeamlessRunBuffer(ctx) {
  const sr = ctx.sampleRate;
  const loopSamples = Math.floor(sr * 4.0);
  const fadeSamples = Math.floor(sr * 0.55);
  const warmupSamples = Math.floor(sr * 0.4);
  const totalRaw = warmupSamples + loopSamples + fadeSamples;
  const rawL = new Float32Array(totalRaw);
  const rawR = new Float32Array(totalRaw);

  let b0c = 0, b1c = 0, b2c = 0, b3c = 0, b4c = 0, b5c = 0, b6c = 0;
  let brownC = 0, brownL = 0, brownR = 0;
  let lp1L = 0, lp2L = 0, lp1R = 0, lp2R = 0;
  let bpL1 = 0, bpL2 = 0, bpR1 = 0, bpR2 = 0;
  const wheelFreq = 9.25;

  for (let i = 0; i < totalRaw; i++) {
    const wC = Math.random() * 2 - 1;
    const wL = Math.random() * 2 - 1;
    const wR = Math.random() * 2 - 1;

    b0c = 0.99886 * b0c + wC * 0.0555179;
    b1c = 0.99332 * b1c + wC * 0.0750759;
    b2c = 0.96900 * b2c + wC * 0.1538520;
    b3c = 0.86650 * b3c + wC * 0.3104856;
    b4c = 0.55000 * b4c + wC * 0.5329522;
    b5c = -0.7616 * b5c - wC * 0.0168980;
    const pinkC = (b0c + b1c + b2c + b3c + b4c + b5c + b6c + wC * 0.5362) * 0.06;
    b6c = wC * 0.115926;

    brownC = (brownC + 0.025 * wC) / 1.025;
    brownL = (brownL + 0.028 * wL) / 1.028;
    brownR = (brownR + 0.028 * wR) / 1.028;

    const t = i / sr;
    const wheelMod = 1.0 + 0.06 * Math.sin(2 * Math.PI * wheelFreq * t) + 0.03 * Math.sin(2 * Math.PI * wheelFreq * 2 * t + 1.1);

    const sL = (pinkC * 0.72 + brownC * 1.8 + brownL * 0.55 + wL * 0.05) * wheelMod;
    const sR = (pinkC * 0.72 + brownC * 1.8 + brownR * 0.55 + wR * 0.05) * wheelMod;

    lp1L += 0.14 * (sL - lp1L);
    lp2L += 0.035 * (sL - lp2L);
    bpL1 += 0.22 * ((sL - lp1L) - bpL1);
    bpL2 += 0.08 * (bpL1 - bpL2);
    lp1R += 0.14 * (sR - lp1R);
    lp2R += 0.035 * (sR - lp2R);
    bpR1 += 0.22 * ((sR - lp1R) - bpR1);
    bpR2 += 0.08 * (bpR1 - bpR2);

    rawL[i] = lp2L * 1.7 + (lp1L - lp2L) * 0.95 + bpL2 * 0.85;
    rawR[i] = lp2R * 1.7 + (lp1R - lp2R) * 0.95 + bpR2 * 0.85;
  }

  const outL = new Float32Array(loopSamples);
  const outR = new Float32Array(loopSamples);
  for (let i = 0; i < loopSamples; i++) {
    outL[i] = rawL[warmupSamples + i];
    outR[i] = rawR[warmupSamples + i];
  }
  // Equal-power crossfade at loop seam
  for (let i = 0; i < fadeSamples; i++) {
    const ph = (i / fadeSamples) * (Math.PI * 0.5);
    outL[i] = rawL[warmupSamples + i] * Math.sin(ph) + rawL[warmupSamples + loopSamples + i] * Math.cos(ph);
    outR[i] = rawR[warmupSamples + i] * Math.sin(ph) + rawR[warmupSamples + loopSamples + i] * Math.cos(ph);
  }
  // Stereo RMS balance
  let sumL = 0, sumR = 0;
  for (let i = 0; i < loopSamples; i++) { sumL += outL[i] * outL[i]; sumR += outR[i] * outR[i]; }
  const scaleL = 0.20 / (Math.sqrt(sumL / loopSamples) || 1);
  const scaleR = 0.20 / (Math.sqrt(sumR / loopSamples) || 1);

  const buffer = ctx.createBuffer(2, loopSamples, sr);
  const chL = buffer.getChannelData(0);
  const chR = buffer.getChannelData(1);
  for (let i = 0; i < loopSamples; i++) {
    chL[i] = Math.max(-0.98, Math.min(0.98, outL[i] * scaleL));
    chR[i] = Math.max(-0.98, Math.min(0.98, outR[i] * scaleR));
  }
  return buffer;
}

function createSeamlessNoiseBuffer(ctx, duration = 3.0) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * duration);
  const fade = Math.floor(sr * 0.25);
  const rawL = new Float32Array(len + fade);
  const rawR = new Float32Array(len + fade);
  for (let i = 0; i < len + fade; i++) {
    const c = (Math.random() * 2 - 1) * 0.65;
    rawL[i] = c + (Math.random() * 2 - 1) * 0.35;
    rawR[i] = c + (Math.random() * 2 - 1) * 0.35;
  }
  const buf = ctx.createBuffer(2, len, sr);
  const chL = buf.getChannelData(0);
  const chR = buf.getChannelData(1);
  for (let i = 0; i < len; i++) { chL[i] = rawL[i]; chR[i] = rawR[i]; }
  for (let i = 0; i < fade; i++) {
    const p = (i / fade) * Math.PI * 0.5;
    chL[i] = rawL[i] * Math.sin(p) + rawL[len + i] * Math.cos(p);
    chR[i] = rawR[i] * Math.sin(p) + rawR[len + i] * Math.cos(p);
  }
  return buf;
}

/* IGBT-VVVF inverter modulation profile (async -> sync 15/9/3 pulse -> 1 pulse) */
const TRACTION_PROFILE = {
  motorHzPerKmh: 1.24,
  gearHzPerKmh: 7.8,
  crossfadeTau: 0.045,
  gearGainScale: 0.72,
  motorToneFilterHz: 1180,
  motorToneQ: 1.1,
  waveType: 'sine',
  getStage(speed) {
    if (speed < 19) {
      const fc = 1020 + speed * 3.2;
      return { id: 'async', mode: 'async', fc, c1Gain: 0.36, c2Gain: 0.08, sb1Gain: 0.52, sb2Gain: 0.16, fundGain: 0.14 };
    } else if (speed < 33) {
      return { id: 'sync15', mode: 'sync', pulse: 15, harmonics: [13, 15, 17, 29, 31], gains: [0.34, 0.20, 0.34, 0.08, 0.08], fundGain: 0.20 };
    } else if (speed < 48) {
      return { id: 'sync9', mode: 'sync', pulse: 9, harmonics: [7, 9, 11, 17, 19], gains: [0.38, 0.22, 0.36, 0.10, 0.10], fundGain: 0.25 };
    } else if (speed < 62) {
      return { id: 'sync3', mode: 'sync', pulse: 3, harmonics: [3, 5, 7, 11, 13], gains: [0.24, 0.38, 0.32, 0.12, 0.10], fundGain: 0.32 };
    }
    return { id: 'p1', mode: 'sync', pulse: 1, harmonics: [1, 5, 7, 11, 13], gains: [0.30, 0.34, 0.28, 0.11, 0.08], fundGain: 0.40 };
  }
};

// Long-welded rail: very subtle weld-seam impact
const LONG_RAIL_JOINT_MULT = 0.12;
const RAIL_SEGMENT_M = 25.0;
const AXLE_OFFSETS = [0.0, 2.1, 13.8, 15.9];

const AUDIO_STORAGE_KEY = 'parallel_night_audio_v1';

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.initialized = false;
    this.masterGain = null;
    this.bgmPlayer = null;
    this.currentBgmMode = 'none';
    this.vols = {
      titleBgm: 0.5,
      master: 1.0,
      bgm: 0.5,
      se: 1.0,
      lightBgm: false
    };
    this._loadVols();
    this.trainBus = null;
    this.runBuffer = null;
    this.noiseBuffer = null;
    this.banks = [];
    this.activeBankIndex = 0;
    this.currentStageId = null;
    this.motorCurrent = 0;
    this.airBrakePressure = 0;
    this.lastUpdateTime = 0;
    this.lastAxleRailIndex = [-1, -1, -1, -1];
    this.lastPos = null;
  }

  // Kept for compatibility: assigning resets axle joint tracking
  get nextClackPos() { return 0; }
  set nextClackPos(_v) {
    this.lastAxleRailIndex = [-1, -1, -1, -1];
    this.lastPos = null;
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      const ctx = this.ctx;
      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.enabled ? (0.38 * this.vols.master * this.vols.se) : 0;
      this.masterGain.connect(ctx.destination);

      // Train sound bus with gentle limiter
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -8; comp.knee.value = 12; comp.ratio.value = 4;
      comp.attack.value = 0.005; comp.release.value = 0.12;
      this.trainBus = ctx.createGain();
      this.trainBus.gain.value = 0.48; // train sound master (30%)
      this.trainBus.connect(comp);
      comp.connect(this.masterGain);

      this.runBuffer = createSeamlessRunBuffer(ctx);
      this.noiseBuffer = createSeamlessNoiseBuffer(ctx, 3.2);

      this._buildRunLayer();
      this._buildMotorLayer();
      this._buildGearLayer();
      this._buildBrakeShoeLayer();

      this.initialized = true;
      this.applyVolumes();
    } catch (e) {
      // Audio unavailable
    }
  }

  _loadVols() {
    try {
      const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (typeof p.titleBgm === 'number') this.vols.titleBgm = Math.max(0, Math.min(1, p.titleBgm));
      if (typeof p.master === 'number') this.vols.master = Math.max(0, Math.min(1, p.master));
      if (typeof p.bgm === 'number') this.vols.bgm = Math.max(0, Math.min(1, p.bgm));
      if (typeof p.se === 'number') this.vols.se = Math.max(0, Math.min(1, p.se));
      if (typeof p.lightBgm === 'boolean') this.vols.lightBgm = p.lightBgm;
    } catch (e) {
      // Ignore storage errors
    }
  }

  _saveVols() {
    try {
      localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(this.vols));
    } catch (e) {
      // Ignore storage errors
    }
  }

  setVolumeSetting(key, val01) {
    this.vols[key] = Math.max(0, Math.min(1, val01));
    this._saveVols();
    this.applyVolumes();
  }

  setLightBgm(flag) {
    this.vols.lightBgm = Boolean(flag);
    this._saveVols();
    this.applyVolumes();
  }

  _getTargetBgmLevel() {
    return this.currentBgmMode === 'title'
      ? (this.vols.master * this.vols.titleBgm)
      : (this.vols.master * this.vols.bgm);
  }

  _ensureBgmPlayer() {
    if (this.bgmPlayer) return this.bgmPlayer;
    if (!this.initialized) this.init();
    if (window.GameBgmEngine && window.GameBgmEngine.GameBgmPlayer) {
      this.bgmPlayer = new window.GameBgmEngine.GameBgmPlayer({
        ctx: this.ctx || null,
        initialVolume: this._getTargetBgmLevel()
      });
      this.applyVolumes();
    }
    return this.bgmPlayer;
  }

  applyVolumes() {
    if (this.masterGain && this.ctx) {
      const seLevel = this.enabled ? (0.38 * this.vols.master * this.vols.se) : 0;
      this.masterGain.gain.setTargetAtTime(seLevel, this.ctx.currentTime, 0.04);
    }
    if (this.bgmPlayer) {
      this.bgmPlayer.setVolume(this._getTargetBgmLevel());
      this.bgmPlayer.setMuted(!this.enabled);
      if (typeof this.bgmPlayer.setUseSynth === 'function') {
        this.bgmPlayer.setUseSynth(!this.vols.lightBgm);
      }
    }
  }

  playTitleBgm() {
    const bp = this._ensureBgmPlayer();
    const tr = window.GAME_BGM_TRACKS && window.GAME_BGM_TRACKS.shinkansen_124;
    if (!bp || !tr) return;
    if (this.currentBgmMode === 'title' && bp.isPlaying) {
      this.applyVolumes();
      return;
    }
    this.currentBgmMode = 'title';
    bp.play(tr).then((started) => { if (started) this.applyVolumes(); }).catch(() => {});
    this.applyVolumes();
  }

  playGameBgm() {
    const bp = this._ensureBgmPlayer();
    const tr = window.GAME_BGM_TRACKS && window.GAME_BGM_TRACKS.shinkansen_142;
    if (!bp || !tr) return;
    this.currentBgmMode = 'game';
    bp.play(tr).then((started) => { if (started) this.applyVolumes(); }).catch(() => {});
    this.applyVolumes();
  }

  pauseBgm() {
    if (this.bgmPlayer) this.bgmPlayer.pause();
  }

  resumeBgm() {
    if (this.bgmPlayer) this.bgmPlayer.resume().catch(() => {});
  }

  stopBgm() {
    this.currentBgmMode = 'none';
    if (this.bgmPlayer) this.bgmPlayer.stop();
  }

  _buildRunLayer() {
    const ctx = this.ctx;
    this.runSource = ctx.createBufferSource();
    this.runSource.buffer = this.runBuffer;
    this.runSource.loop = true;
    this.runSource.playbackRate.value = 0.1;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 28;
    this.runLowpass = ctx.createBiquadFilter();
    this.runLowpass.type = 'lowpass'; this.runLowpass.frequency.value = 400; this.runLowpass.Q.value = 0.7;
    this.runDynGain = ctx.createGain();
    this.runDynGain.gain.value = 0.0001;
    this.runSource.connect(hp);
    hp.connect(this.runLowpass);
    this.runLowpass.connect(this.runDynGain);
    this.runDynGain.connect(this.trainBus);
    this.runSource.start();
  }

  _buildMotorLayer() {
    const ctx = this.ctx;
    const P = TRACTION_PROFILE;
    this.motorFormantFilter = ctx.createBiquadFilter();
    this.motorFormantFilter.type = 'peaking';
    this.motorFormantFilter.frequency.value = P.motorToneFilterHz;
    this.motorFormantFilter.Q.value = P.motorToneQ;
    this.motorFormantFilter.gain.value = 5.0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 3700;
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) curve[i] = Math.tanh(((i / 128) - 1) * 1.45);
    shaper.curve = curve;

    this.motorMasterGain = ctx.createGain();
    this.motorMasterGain.gain.value = 0;
    this.vvvfBus = ctx.createGain();
    this.vvvfBus.gain.value = 0.36;
    this.vvvfBus.connect(this.motorFormantFilter);
    this.motorFormantFilter.connect(shaper);
    shaper.connect(lp);
    lp.connect(this.motorMasterGain);
    this.motorMasterGain.connect(this.trainBus);

    this.banks = [0, 1].map((idx) => {
      const bankGain = ctx.createGain();
      bankGain.gain.value = idx === 0 ? 1.0 : 0.0;
      bankGain.connect(this.vvvfBus);
      const oscs = [], gains = [];
      for (let k = 0; k < 6; k++) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 440;
        const g = ctx.createGain();
        g.gain.value = 0;
        osc.connect(g); g.connect(bankGain);
        osc.start();
        oscs.push(osc); gains.push(g);
      }
      return { bankGain, oscs, gains };
    });

    this.fundGain = ctx.createGain();
    this.fundGain.gain.value = 0;
    this.fundOsc1 = ctx.createOscillator();
    this.fundOsc1.type = 'triangle'; this.fundOsc1.frequency.value = 50;
    this.fundOsc2 = ctx.createOscillator();
    this.fundOsc2.type = 'sawtooth'; this.fundOsc2.frequency.value = 100;
    const fundLP = ctx.createBiquadFilter();
    fundLP.type = 'lowpass'; fundLP.frequency.value = 650;
    const f1g = ctx.createGain(); f1g.gain.value = 0.65;
    const f2g = ctx.createGain(); f2g.gain.value = 0.28;
    this.fundOsc1.connect(f1g); this.fundOsc2.connect(f2g);
    f1g.connect(fundLP); f2g.connect(fundLP);
    fundLP.connect(this.fundGain);
    this.fundGain.connect(this.vvvfBus);
    this.fundOsc1.start(); this.fundOsc2.start();
  }

  _buildGearLayer() {
    const ctx = this.ctx;
    this.gearGain = ctx.createGain();
    this.gearGain.gain.value = 0;
    this.gearOsc1 = ctx.createOscillator(); this.gearOsc1.type = 'triangle'; this.gearOsc1.frequency.value = 100;
    this.gearOsc2 = ctx.createOscillator(); this.gearOsc2.type = 'sine'; this.gearOsc2.frequency.value = 200;
    this.gearOsc3 = ctx.createOscillator(); this.gearOsc3.type = 'sine'; this.gearOsc3.frequency.value = 300;
    const g1 = ctx.createGain(); g1.gain.value = 0.18;
    const g2 = ctx.createGain(); g2.gain.value = 0.09;
    const g3 = ctx.createGain(); g3.gain.value = 0.035;
    const gearNoise = ctx.createBufferSource();
    gearNoise.buffer = this.noiseBuffer; gearNoise.loop = true;
    this.gearNoiseFilter = ctx.createBiquadFilter();
    this.gearNoiseFilter.type = 'bandpass'; this.gearNoiseFilter.frequency.value = 400; this.gearNoiseFilter.Q.value = 9.0;
    const gnGain = ctx.createGain(); gnGain.gain.value = 0.24;
    this.gearOsc1.connect(g1); g1.connect(this.gearGain);
    this.gearOsc2.connect(g2); g2.connect(this.gearGain);
    this.gearOsc3.connect(g3); g3.connect(this.gearGain);
    gearNoise.connect(this.gearNoiseFilter); this.gearNoiseFilter.connect(gnGain); gnGain.connect(this.gearGain);
    this.gearGain.connect(this.trainBus);
    this.gearOsc1.start(); this.gearOsc2.start(); this.gearOsc3.start(); gearNoise.start();
  }

  _buildBrakeShoeLayer() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer; src.loop = true;
    this.shoeFilter1 = ctx.createBiquadFilter();
    this.shoeFilter1.type = 'bandpass'; this.shoeFilter1.frequency.value = 1850; this.shoeFilter1.Q.value = 26;
    this.shoeFilter2 = ctx.createBiquadFilter();
    this.shoeFilter2.type = 'bandpass'; this.shoeFilter2.frequency.value = 3080; this.shoeFilter2.Q.value = 32;
    const grind = ctx.createBiquadFilter();
    grind.type = 'bandpass'; grind.frequency.value = 460; grind.Q.value = 3.2;
    const a = ctx.createGain(); a.gain.value = 0.34;
    const b = ctx.createGain(); b.gain.value = 0.16;
    const c = ctx.createGain(); c.gain.value = 0.45;
    this.shoeGain = ctx.createGain(); this.shoeGain.gain.value = 0;
    src.connect(this.shoeFilter1); this.shoeFilter1.connect(a); a.connect(this.shoeGain);
    src.connect(this.shoeFilter2); this.shoeFilter2.connect(b); b.connect(this.shoeGain);
    src.connect(grind); grind.connect(c); c.connect(this.shoeGain);
    this.shoeGain.connect(this.trainBus);
    src.start();
  }

  setEnabled(flag) {
    this.enabled = flag;
    this.applyVolumes();
  }

  updateContinuous(kmh, notch, active) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const dt = Math.min(0.1, Math.max(0, now - (this.lastUpdateTime || now)));
    this.lastUpdateTime = now;

    if (!active || !this.enabled) {
      this.motorCurrent = 0;
      this.airBrakePressure = 0;
      this.runDynGain.gain.setTargetAtTime(0, now, 0.08);
      this.motorMasterGain.gain.setTargetAtTime(0, now, 0.08);
      this.gearGain.gain.setTargetAtTime(0, now, 0.08);
      this.shoeGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const P = TRACTION_PROFILE;
    const speed = Math.max(0, kmh);

    // --- Traction current / air brake estimation from notch ---
    let targetCurrent = 0, targetAir = 0;
    if (notch > 0) {
      const pRatio = Math.min(1, notch / 4);
      targetCurrent = pRatio * (speed < 65 ? 1.0 : Math.max(0.55, 1.0 - (speed - 65) / 140));
    } else if (notch < 0) {
      const bRatio = Math.min(1.18, -notch / 5);
      if (speed <= 6.2) {
        targetAir = Math.min(1, bRatio);
      } else if (speed < 8.8) {
        const blend = (speed - 6.2) / 2.6;
        targetCurrent = -bRatio * blend;
        targetAir = Math.min(1, bRatio * (1.0 - blend * 0.85));
      } else {
        targetCurrent = -bRatio * 0.92;
        targetAir = bRatio > 0.72 ? (bRatio - 0.72) * 1.4 : 0.08 * bRatio;
      }
    }
    if (speed <= 0.05) targetCurrent = 0;
    this.motorCurrent += (targetCurrent - this.motorCurrent) * Math.min(1, dt * 6.5);
    this.airBrakePressure += (targetAir - this.airBrakePressure) * Math.min(1, dt * 7.5);
    const absCurrent = Math.abs(this.motorCurrent);

    // --- Running sound (90 km/h reference loop, long rail) ---
    const rate = Math.max(0.08, Math.min(2.2, speed / 90.0));
    this.runSource.playbackRate.setTargetAtTime(rate, now, 0.035);
    let runAmp = 0;
    if (speed > 0.25) {
      const lowFade = Math.min(1.0, (speed - 0.25) / 14.0);
      runAmp = lowFade * (0.14 + 0.72 * Math.pow(Math.min(speed / 95.0, 1.45), 0.78));
    }
    this.runDynGain.gain.setTargetAtTime(runAmp, now, 0.045);
    this.runLowpass.frequency.setTargetAtTime(Math.min(4800, 190 + speed * 32), now, 0.05);

    // --- IGBT-VVVF motor sound (dual-bank crossfade) ---
    const slip = this.motorCurrent > 0.02 ? 2.1 : (this.motorCurrent < -0.02 ? -1.9 : 0);
    const fm = Math.max(1.5, speed * P.motorHzPerKmh + slip);
    const stage = P.getStage(speed);
    if (this.currentStageId !== stage.id) {
      this.currentStageId = stage.id;
      const prevIdx = this.activeBankIndex;
      const nextIdx = 1 - prevIdx;
      this.activeBankIndex = nextIdx;
      this._applyStageToBank(this.banks[nextIdx], stage, fm, now, true);
      this.banks[prevIdx].bankGain.gain.setTargetAtTime(0.0, now, P.crossfadeTau);
      this.banks[nextIdx].bankGain.gain.setTargetAtTime(1.0, now, P.crossfadeTau);
    } else {
      this._applyStageToBank(this.banks[this.activeBankIndex], stage, fm, now, false);
    }
    this.fundOsc1.frequency.setTargetAtTime(Math.max(18, fm), now, 0.025);
    this.fundOsc2.frequency.setTargetAtTime(Math.max(36, fm * 2), now, 0.025);
    this.fundGain.gain.setTargetAtTime(stage.fundGain || 0.25, now, 0.04);

    let motorEnv = 0;
    if (absCurrent > 0.01 && speed > 0.08) {
      const startSmooth = Math.min(1.0, speed / 1.2 + 0.35);
      const highTaper = 1.0 - Math.min(0.22, Math.max(0, (speed - 75) / 220));
      motorEnv = Math.pow(absCurrent, 0.72) * startSmooth * highTaper;
    }
    this.motorMasterGain.gain.setTargetAtTime(motorEnv, now, 0.04);

    // --- Gear meshing ---
    const gearFreq = Math.max(15, speed * P.gearHzPerKmh);
    this.gearOsc1.frequency.setTargetAtTime(gearFreq, now, 0.025);
    this.gearOsc2.frequency.setTargetAtTime(Math.min(4800, gearFreq * 2.0), now, 0.025);
    this.gearOsc3.frequency.setTargetAtTime(Math.min(5800, gearFreq * 3.0), now, 0.025);
    this.gearNoiseFilter.frequency.setTargetAtTime(Math.min(3800, gearFreq * 1.5), now, 0.03);
    let gearAmp = 0;
    if (speed > 0.5) {
      const spdFactor = Math.pow(Math.min(speed / 85, 1.35), 1.05);
      gearAmp = 0.42 * P.gearGainScale * spdFactor * (0.24 + 0.76 * absCurrent);
    }
    this.gearGain.gain.setTargetAtTime(gearAmp, now, 0.04);

    // --- Brake shoe friction ---
    let shoeAmp = 0;
    if (this.airBrakePressure > 0.05 && speed > 0.08 && speed < 38) {
      const lowSpeedPeak = speed < 14 ? (1.0 - Math.abs(speed - 3.5) / 15) : Math.max(0.12, 1.0 - speed / 40);
      const stopFade = Math.min(1.0, speed / 0.55);
      shoeAmp = Math.max(0, lowSpeedPeak) * stopFade * this.airBrakePressure * 0.46;
      this.shoeFilter1.frequency.setTargetAtTime(1580 + Math.min(speed, 15) * 28, now, 0.05);
      this.shoeFilter2.frequency.setTargetAtTime(2720 + Math.min(speed, 15) * 42, now, 0.05);
    }
    this.shoeGain.gain.setTargetAtTime(shoeAmp, now, 0.035);
  }

  _applyStageToBank(bank, stage, fm, now, immediate) {
    const setFreq = (osc, f) => {
      const c = Math.max(20, Math.min(4400, f));
      if (immediate) osc.frequency.setValueAtTime(c, now);
      else osc.frequency.setTargetAtTime(c, now, 0.018);
    };
    const setGain = (g, v) => {
      if (immediate) g.gain.setValueAtTime(v, now);
      else g.gain.setTargetAtTime(v, now, 0.025);
    };
    if (immediate) {
      for (let k = 0; k < 6; k++) {
        bank.oscs[k].type = (k === 0 || k === 2 || k === 3) ? TRACTION_PROFILE.waveType : 'sine';
      }
    }
    if (stage.mode === 'async') {
      const fc = stage.fc;
      setFreq(bank.oscs[0], fc); setGain(bank.gains[0], stage.c1Gain);
      setFreq(bank.oscs[1], fc * 2); setGain(bank.gains[1], stage.c2Gain);
      setFreq(bank.oscs[2], fc + 2 * fm); setGain(bank.gains[2], stage.sb1Gain);
      setFreq(bank.oscs[3], Math.abs(fc - 2 * fm)); setGain(bank.gains[3], stage.sb1Gain * 0.92);
      setFreq(bank.oscs[4], fc + 4 * fm); setGain(bank.gains[4], stage.sb2Gain);
      setFreq(bank.oscs[5], Math.abs(fc - 4 * fm)); setGain(bank.gains[5], stage.sb2Gain * 0.85);
    } else {
      for (let k = 0; k < 6; k++) {
        if (k < stage.harmonics.length) {
          setFreq(bank.oscs[k], fm * stage.harmonics[k]);
          setGain(bank.gains[k], stage.gains[k]);
        } else {
          setGain(bank.gains[k], 0);
        }
      }
    }
  }

  // Per-axle rail joint detection (4 axles, 25 m segments, long-welded rail)
  checkRailClack(pos, vMs) {
    if (!this.initialized || !this.enabled) return;
    if (this.lastPos === null || pos < this.lastPos - 1 || pos > this.lastPos + 60) {
      for (let a = 0; a < 4; a++) {
        this.lastAxleRailIndex[a] = Math.floor((pos - AXLE_OFFSETS[a]) / RAIL_SEGMENT_M);
      }
    }
    this.lastPos = pos;
    const kmh = vMs * 3.6;
    if (kmh <= 1.2) return;
    for (let a = 0; a < 4; a++) {
      const axlePos = pos - AXLE_OFFSETS[a];
      const railIdx = Math.floor(axlePos / RAIL_SEGMENT_M);
      if (railIdx > this.lastAxleRailIndex[a]) {
        this.lastAxleRailIndex[a] = railIdx;
        this._jointImpact(a, kmh);
      }
    }
  }

  _jointImpact(axleIdx, speedKmh) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const speedNorm = Math.min(1.2, Math.max(0.18, speedKmh / 75));
    const frontBack = axleIdx < 2 ? 1.0 : 0.84;
    const amp = LONG_RAIL_JOINT_MULT * speedNorm * frontBack * (0.92 + Math.random() * 0.16);
    if (amp < 0.01) return;

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.setValueAtTime((Math.random() - 0.5) * 0.16, now);
      panner.connect(this.trainBus);
    }
    const dest = panner || this.trainBus;

    const thud = ctx.createOscillator();
    thud.type = 'triangle';
    const basePitch = (axleIdx % 2 === 0 ? 108 : 118) + (Math.random() * 10 - 5);
    thud.frequency.setValueAtTime(basePitch, now);
    thud.frequency.exponentialRampToValueAtTime(38, now + 0.055);
    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.0001, now);
    thudGain.gain.linearRampToValueAtTime(0.42 * amp, now + 0.003);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);
    thud.connect(thudGain); thudGain.connect(dest);
    thud.start(now); thud.stop(now + 0.075);

    const click = ctx.createBufferSource();
    click.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1050 + (axleIdx < 2 ? 180 : -80) + (Math.random() * 140 - 70), now);
    bp.Q.setValueAtTime(2.8, now);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, now);
    cg.gain.linearRampToValueAtTime(0.55 * amp, now + 0.002);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);
    click.connect(bp); bp.connect(cg); cg.connect(dest);
    click.start(now, Math.random() * 2.0, 0.09);
    click.onended = () => {
      try {
        thud.disconnect(); thudGain.disconnect();
        click.disconnect(); bp.disconnect(); cg.disconnect();
        if (panner) panner.disconnect();
      } catch (_) {}
    };
  }

  // Pneumatic brake release hiss, fired when the brake is fully released
  playAirRelease(intensity = 0.8) {
    if (!this.initialized || !this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dur = 0.45 + intensity * 0.45;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(950, now);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400, now);
    bp.frequency.exponentialRampToValueAtTime(1450, now + dur);
    bp.Q.setValueAtTime(1.1, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.32 * intensity, now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(hp); hp.connect(bp); bp.connect(g);
    g.connect(this.trainBus);
    src.start(now, Math.random() * 1.5, dur + 0.05);
    src.onended = () => {
      try { src.disconnect(); hp.disconnect(); bp.disconnect(); g.disconnect(); } catch (_) {}
    };
  }

  // Turnout passage: crisp "da-dan, da-dan" per gap (front bogie pair, then rear bogie pair)
  playSwitchClack(vMs, isScissors = false) {
    if (!this.initialized || !this.enabled || !this.ctx || vMs < 2) return;
    const kmh = vMs * 3.6;
    // Rail gaps along the turnout (point heel, frog, crossing frogs) in metres
    const gaps = isScissors ? [0, 4.5, 9.0, 13.5] : [0, 7.5];
    const speedNorm = Math.min(1.25, Math.max(0.3, kmh / 70));
    const base = this.ctx.currentTime + 0.01;
    gaps.forEach((g, gi) => {
      for (let a = 0; a < 4; a++) {
        const t = base + (g + AXLE_OFFSETS[a]) / vMs;
        const accent = (a % 2 === 1) ? 1.12 : 0.88; // 2nd axle of bogie lands the "dan"
        const frontBack = a < 2 ? 1.0 : 0.86;
        const gapScale = gi === 0 ? 1.0 : 0.92;
        this._switchHit(t, a, speedNorm * accent * frontBack * gapScale * (0.94 + Math.random() * 0.12));
      }
    });
  }

  _switchHit(t, axleIdx, amp) {
    const ctx = this.ctx;
    const dest = (() => {
      if (!ctx.createStereoPanner) return this.trainBus;
      const pn = ctx.createStereoPanner();
      pn.pan.setValueAtTime((Math.random() - 0.5) * 0.2, t);
      pn.connect(this.trainBus);
      return pn;
    })();

    // Heavy wheel drop thud
    const thud = ctx.createOscillator();
    thud.type = 'triangle';
    const p0 = (axleIdx % 2 === 0 ? 120 : 98) + (Math.random() * 8 - 4);
    thud.frequency.setValueAtTime(p0, t);
    thud.frequency.exponentialRampToValueAtTime(36, t + 0.07);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0001, t);
    tg.gain.linearRampToValueAtTime(0.62 * amp, t + 0.003);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    thud.connect(tg); tg.connect(dest);
    thud.start(t); thud.stop(t + 0.1);

    // Body punch (sub)
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(70, t);
    sub.frequency.exponentialRampToValueAtTime(32, t + 0.08);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t);
    sg.gain.linearRampToValueAtTime(0.38 * amp, t + 0.004);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    sub.connect(sg); sg.connect(dest);
    sub.start(t); sub.stop(t + 0.11);

    // Metallic rail-gap click
    const click = ctx.createBufferSource();
    click.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1150 + (axleIdx < 2 ? 160 : -60) + (Math.random() * 120 - 60), t);
    bp.Q.setValueAtTime(3.2, t);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, t);
    cg.gain.linearRampToValueAtTime(0.5 * amp, t + 0.002);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    click.connect(bp); bp.connect(cg); cg.connect(dest);
    click.start(t, Math.random() * 2.0, 0.09);
    sub.onended = () => {
      try {
        thud.disconnect(); tg.disconnect();
        sub.disconnect(); sg.disconnect();
        click.disconnect(); bp.disconnect(); cg.disconnect();
        if (dest !== this.trainBus) dest.disconnect();
      } catch (_) {}
    };
  }

  playNotchClick(notch) {
    if (!this.initialized || !this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(notch === 0 ? 520 : (notch > 0 ? 420 + notch * 35 : 360 + notch * 22), t);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.035);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.045);
    osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
  }

  playAtsAlarm() {
    if (!this.initialized || !this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.16;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(i % 2 === 0 ? 1180 : 940, t);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.14);
      osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
    }
  }

  playDoorReopenChime() {
    if (!this.initialized || !this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [880, 659.25, 880, 659.25];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.14;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.14);
      osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
    });
  }

  playCheckpointChime(ok) {
    if (!this.initialized || !this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = ok ? [587.33, 880] : [440, 392];
    notes.forEach((freq, i) => {
      const t = now + i * 0.09;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.10, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.24);
      osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
    });
  }

  playFinishFanfare(good) {
    if (!this.initialized || !this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = good ? [523.25, 659.25, 783.99, 1046.5] : [392, 349.23, 311.13];
    notes.forEach((freq, i) => {
      const t = now + i * 0.11;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.34);
      osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
    });
  }
  playLaunchHorn() {
    if (!this.initialized || !this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    // 案A：王道ドアチャイム風ピンポーン（E5 → C5 / サイン波＋優しい倍音）
    const notes = [
      { freq: 659.25, start: 0.0, dur: 0.42, gain: 0.24, overtoneGain: 0.06 },
      { freq: 523.25, start: 0.24, dur: 0.72, gain: 0.26, overtoneGain: 0.05 }
    ];
    notes.forEach((n) => {
      const t0 = now + n.start;
      const osc1 = this.ctx.createOscillator();
      const g1 = this.ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(n.freq, t0);
      g1.gain.setValueAtTime(0.0001, t0);
      g1.gain.linearRampToValueAtTime(n.gain, t0 + 0.008);
      g1.gain.exponentialRampToValueAtTime(0.0008, t0 + n.dur);
      osc1.connect(g1);
      g1.connect(this.masterGain);
      osc1.start(t0);
      osc1.stop(t0 + n.dur + 0.03);
      osc1.onended = () => { try { osc1.disconnect(); g1.disconnect(); } catch (_) {} };

      const osc2 = this.ctx.createOscillator();
      const g2 = this.ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(n.freq * 2.0, t0);
      g2.gain.setValueAtTime(0.0001, t0);
      g2.gain.linearRampToValueAtTime(n.overtoneGain, t0 + 0.005);
      g2.gain.exponentialRampToValueAtTime(0.0005, t0 + n.dur * 0.45);
      osc2.connect(g2);
      g2.connect(this.masterGain);
      osc2.start(t0);
      osc2.stop(t0 + n.dur * 0.5);
      osc2.onended = () => { try { osc2.disconnect(); g2.disconnect(); } catch (_) {} };
    });
  }
}

const sound = new SoundEngine();


