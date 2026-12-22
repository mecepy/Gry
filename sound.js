/* ==========================================================================
   MECEPY GRY — Proceduralny Silnik Dźwiękowy Gier (Web Audio API)
   Synteza fizyczna i arkadowa: karty (tasowanie, rozdawanie, obrót), plansze,
   combo/merge w skali pentatonicznej, flagi, pauza, fanfary, ruletka i UI.
   Zero plików zewnętrznych · Zero emoji · Eksport globalny: window.GameSound
   ========================================================================== */
(function () {
  'use strict';

  const STORAGE_KEY = 'mecepy_gry_sound_v1';

  // Skala pentatoniczna C-dur (2 oktawy) pod narastające combo i łączenia kafelków
  const PENTATONIC_HZ = Object.freeze([
    261.63, 293.66, 329.63, 392.00, 440.00,
    523.25, 587.33, 659.25, 783.99, 880.00,
    1046.50, 1174.66, 1318.51, 1567.98
  ]);

  const state = {
    enabled: true,
    volume: 0.65,
    ctx: null,
    masterGain: null,
    compressor: null,
    buffers: null,
    lastThrottle: Object.create(null)
  };

  // --- ODCZYT I ZAPIS PREFERENCJI ---
  function loadPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (raw && typeof raw === 'object') {
        if (typeof raw.enabled === 'boolean') state.enabled = raw.enabled;
        if (typeof raw.volume === 'number' && Number.isFinite(raw.volume)) {
          state.volume = Math.max(0, Math.min(1, raw.volume));
        }
      }
    } catch (e) {}
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        enabled: state.enabled,
        volume: Math.round(state.volume * 100) / 100
      }));
    } catch (e) {}
  }

  loadPrefs();

  // --- INICJALIZACJA KONTEKSTU AUDIO I BUFORÓW SZUMU ---
  function ensureContext() {
    if (!state.enabled || state.volume <= 0.001) return null;

    if (!state.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        const ctx = new AudioCtx();
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-16, ctx.currentTime);
        compressor.knee.setValueAtTime(18, ctx.currentTime);
        compressor.ratio.setValueAtTime(6, ctx.currentTime);
        compressor.attack.setValueAtTime(0.004, ctx.currentTime);
        compressor.release.setValueAtTime(0.14, ctx.currentTime);

        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(state.volume * 0.82, ctx.currentTime);

        masterGain.connect(compressor);
        compressor.connect(ctx.destination);

        state.ctx = ctx;
        state.masterGain = masterGain;
        state.compressor = compressor;
        state.buffers = buildNoiseBuffers(ctx);
      } catch (e) {
        return null;
      }
    }

    if (state.ctx && state.ctx.state === 'suspended') {
      try { state.ctx.resume(); } catch (e) {}
    }

    return state.ctx;
  }

  function buildNoiseBuffers(ctx) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 1.8);

    // Szum biały (tarcie kart, iskierki)
    const white = ctx.createBuffer(1, len, sr);
    const wData = white.getChannelData(0);
    for (let i = 0; i < len; i++) {
      wData[i] = Math.random() * 2 - 1;
    }

    // Szum różowy (ciepły szelest papieru i suknianego stołu)
    const pink = ctx.createBuffer(1, len, sr);
    const pData = pink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const x = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + x * 0.0555179;
      b1 = 0.99332 * b1 + x * 0.0750759;
      b2 = 0.96900 * b2 + x * 0.1538520;
      b3 = 0.86650 * b3 + x * 0.3104856;
      b4 = 0.55000 * b4 + x * 0.5329522;
      b5 = -0.7616 * b5 - x * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11;
      b6 = x * 0.115926;
    }

    // Szum brązowy (tłumione uderzenia o blat i planszę)
    const brown = ctx.createBuffer(1, len, sr);
    const brData = brown.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const x = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * x) / 1.02;
      brData[i] = Math.max(-1, Math.min(1, lastOut * 3.4));
    }

    return { white, pink, brown };
  }

  function unlock() {
    if (!state.enabled) return;
    if (!state.ctx) {
      ensureContext();
    } else if (state.ctx.state === 'suspended') {
      try { state.ctx.resume(); } catch (e) {}
    }
  }

  function bindAutoUnlock() {
    const onGesture = () => {
      unlock();
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
    };
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true, passive: true });
  }
  bindAutoUnlock();

  // --- HELPERY SYNTEZY ---
  function canRun(key, minMs) {
    const now = performance.now();
    const prev = state.lastThrottle[key] || 0;
    if (now - prev < minMs) return false;
    state.lastThrottle[key] = now;
    return true;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function connectOut(ctx, node, pan = 0) {
    if (!state.masterGain) return;
    if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(clamp(pan, -0.85, 0.85), ctx.currentTime);
      node.connect(panner);
      panner.connect(state.masterGain);
    } else {
      node.connect(state.masterGain);
    }
  }

  function playTone(ctx, {
    freq = 440,
    endFreq = null,
    startTime = null,
    duration = 0.12,
    attack = 0.004,
    gain = 0.1,
    wave = 'sine',
    pan = 0
  }) {
    const t0 = startTime != null ? startTime : ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(Math.max(30, freq), t0);
    if (endFreq != null && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t0 + Math.max(0.015, duration));
    }

    const peak = Math.max(0.0005, gain);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + Math.min(attack, duration * 0.4));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(g);
    connectOut(ctx, g, pan);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  function playNoiseBurst(ctx, {
    type = 'pink',
    filterType = 'bandpass',
    freq = 1800,
    endFreq = null,
    q = 1.6,
    startTime = null,
    duration = 0.09,
    attack = 0.005,
    gain = 0.12,
    pan = 0
  }) {
    const t0 = startTime != null ? startTime : ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = (state.buffers && state.buffers[type]) || state.buffers.pink;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, freq), t0);
    if (endFreq != null && endFreq !== freq) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + duration);
    }
    filter.Q.setValueAtTime(q, t0);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.max(0.0005, gain), t0 + Math.min(attack, duration * 0.45));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(filter);
    filter.connect(g);
    connectOut(ctx, g, pan);

    src.start(t0, Math.random() * 0.8);
    src.stop(t0 + duration + 0.03);
  }

  // =========================================================================
  // 1. DŹWIĘKI KARCIANE (PASJANS, FREECELL, PAJĄK, OCZKO)
  // =========================================================================
  function playCardFlip(pan = 0) {
    const ctx = ensureContext();
    if (!ctx || !canRun('cardFlip', 38)) return;
    const now = ctx.currentTime;

    // Krótki szelest kartonu + lekkie pstryknięcie
    playNoiseBurst(ctx, {
      type: 'white',
      filterType: 'bandpass',
      freq: 2600,
      endFreq: 4200,
      q: 1.8,
      startTime: now,
      duration: 0.055,
      attack: 0.003,
      gain: 0.14,
      pan
    });
    playTone(ctx, {
      freq: 340,
      endFreq: 190,
      startTime: now + 0.006,
      duration: 0.038,
      attack: 0.002,
      gain: 0.05,
      wave: 'triangle',
      pan
    });
  }

  function playCardDeal(pan = 0) {
    const ctx = ensureContext();
    if (!ctx || !canRun('cardDeal', 35)) return;
    const now = ctx.currentTime;

    playNoiseBurst(ctx, {
      type: 'pink',
      filterType: 'bandpass',
      freq: 1400,
      endFreq: 3100,
      q: 1.5,
      startTime: now,
      duration: 0.075,
      attack: 0.006,
      gain: 0.16,
      pan
    });
    playTone(ctx, {
      freq: 190,
      endFreq: 110,
      startTime: now + 0.025,
      duration: 0.045,
      attack: 0.003,
      gain: 0.06,
      wave: 'sine',
      pan
    });
  }

  function playCardPlace(pan = 0) {
    const ctx = ensureContext();
    if (!ctx || !canRun('cardPlace', 40)) return;
    const now = ctx.currentTime;

    playTone(ctx, {
      freq: 175,
      endFreq: 86,
      startTime: now,
      duration: 0.055,
      attack: 0.002,
      gain: 0.11,
      wave: 'triangle',
      pan
    });
    playNoiseBurst(ctx, {
      type: 'brown',
      filterType: 'lowpass',
      freq: 1450,
      startTime: now,
      duration: 0.045,
      attack: 0.003,
      gain: 0.1,
      pan
    });
  }

  function playCardShuffle(cardsCount = 9) {
    const ctx = ensureContext();
    if (!ctx || !canRun('shuffle', 260)) return;
    const now = ctx.currentTime;
    const n = clamp(Math.round(Number(cardsCount) || 9), 4, 16);

    for (let i = 0; i < n; i++) {
      const t = now + i * 0.028 + rand(0, 0.008);
      const pan = ((i / Math.max(1, n - 1)) - 0.5) * 0.7;
      playNoiseBurst(ctx, {
        type: 'white',
        filterType: 'bandpass',
        freq: 2200 + i * 110,
        q: 2.2,
        startTime: t,
        duration: 0.032,
        attack: 0.002,
        gain: 0.095,
        pan
      });
    }
  }

  // =========================================================================
  // 2. DŹWIĘKI PLANSZ, SIATEK I ARCADE (SAPER, 2048, SUDOKU, SNAKE, TETRIS)
  // =========================================================================
  function playTile(pitchStep = 0) {
    const ctx = ensureContext();
    if (!ctx || !canRun('tile', 30)) return;
    const now = ctx.currentTime;
    const idx = clamp(Math.round(Number(pitchStep) || 0), 0, PENTATONIC_HZ.length - 1);
    const base = pitchStep > 0 ? PENTATONIC_HZ[idx] : 420;

    playTone(ctx, {
      freq: base,
      endFreq: base * 0.84,
      startTime: now,
      duration: 0.055,
      attack: 0.002,
      gain: 0.085,
      wave: 'triangle'
    });
    playTone(ctx, {
      freq: base * 2,
      startTime: now,
      duration: 0.026,
      attack: 0.001,
      gain: 0.028,
      wave: 'sine'
    });
  }

  function playCombo(step = 1) {
    const ctx = ensureContext();
    if (!ctx || !canRun('combo', 42)) return;
    const now = ctx.currentTime;
    const idx = clamp(Math.max(0, Math.round(Number(step) || 1) - 1), 0, PENTATONIC_HZ.length - 2);
    const f1 = PENTATONIC_HZ[idx];
    const f2 = PENTATONIC_HZ[idx + 1];

    playTone(ctx, { freq: f1, startTime: now, duration: 0.11, attack: 0.003, gain: 0.085, wave: 'triangle', pan: -0.14 });
    playTone(ctx, { freq: f2, startTime: now + 0.045, duration: 0.17, attack: 0.004, gain: 0.095, wave: 'sine', pan: 0.14 });
  }

  function playMerge(level = 2) {
    const step = Math.max(1, Math.round(Math.log2(Math.max(2, Number(level) || 2))));
    playCombo(step);
  }

  function playFlag(placed = true) {
    const ctx = ensureContext();
    if (!ctx || !canRun('flag', 45)) return;
    const now = ctx.currentTime;

    if (placed) {
      playTone(ctx, { freq: 587.33, endFreq: 880, startTime: now, duration: 0.075, attack: 0.002, gain: 0.075, wave: 'triangle' });
      playTone(ctx, { freq: 1174.66, startTime: now + 0.035, duration: 0.085, attack: 0.002, gain: 0.045, wave: 'sine' });
    } else {
      playTone(ctx, { freq: 620, endFreq: 340, startTime: now, duration: 0.075, attack: 0.002, gain: 0.068, wave: 'triangle' });
    }
  }

  function playHint() {
    const ctx = ensureContext();
    if (!ctx || !canRun('hint', 120)) return;
    const now = ctx.currentTime;
    playTone(ctx, { freq: 659.25, startTime: now, duration: 0.14, attack: 0.006, gain: 0.065, wave: 'sine', pan: -0.15 });
    playTone(ctx, { freq: 987.77, startTime: now + 0.07, duration: 0.22, attack: 0.006, gain: 0.07, wave: 'sine', pan: 0.15 });
  }

  function playUndo() {
    const ctx = ensureContext();
    if (!ctx || !canRun('undo', 55)) return;
    const now = ctx.currentTime;
    playTone(ctx, { freq: 493.88, endFreq: 329.63, startTime: now, duration: 0.085, attack: 0.003, gain: 0.065, wave: 'triangle' });
  }

  function playError() {
    const ctx = ensureContext();
    if (!ctx || !canRun('err', 95)) return;
    const now = ctx.currentTime;
    playTone(ctx, { freq: 185, endFreq: 148, startTime: now, duration: 0.095, attack: 0.003, gain: 0.09, wave: 'sawtooth' });
    playTone(ctx, { freq: 152, endFreq: 116, startTime: now + 0.075, duration: 0.12, attack: 0.003, gain: 0.085, wave: 'sawtooth' });
  }

  function playTick() {
    const ctx = ensureContext();
    if (!ctx || !canRun('tick', 45)) return;
    playTone(ctx, { freq: 1080, endFreq: 760, duration: 0.022, attack: 0.001, gain: 0.032, wave: 'sine' });
  }

  function playStart() {
    const ctx = ensureContext();
    if (!ctx || !canRun('start', 180)) return;
    const now = ctx.currentTime;
    const notes = [392.00, 523.25, 659.25];
    notes.forEach((f, idx) => {
      playTone(ctx, {
        freq: f,
        startTime: now + idx * 0.055,
        duration: 0.14,
        attack: 0.004,
        gain: 0.068,
        wave: 'triangle',
        pan: (idx - 1) * 0.18
      });
    });
  }

  function playPause(isPaused = true) {
    const ctx = ensureContext();
    if (!ctx || !canRun('pause', 90)) return;
    const now = ctx.currentTime;
    if (isPaused) {
      playTone(ctx, { freq: 523.25, startTime: now, duration: 0.08, attack: 0.003, gain: 0.065, wave: 'triangle' });
      playTone(ctx, { freq: 392.00, startTime: now + 0.065, duration: 0.12, attack: 0.003, gain: 0.065, wave: 'triangle' });
    } else {
      playTone(ctx, { freq: 392.00, startTime: now, duration: 0.08, attack: 0.003, gain: 0.065, wave: 'triangle' });
      playTone(ctx, { freq: 523.25, startTime: now + 0.065, duration: 0.13, attack: 0.003, gain: 0.07, wave: 'triangle' });
    }
  }

  // =========================================================================
  // 3. ZAKOŃCZENIA PARTII I RULETKA LOSOWANIA
  // =========================================================================
  function playWin() {
    const ctx = ensureContext();
    if (!ctx || !canRun('win', 260)) return;
    const now = ctx.currentTime;
    const motif = [
      [523.25, 0.00, 0.14],
      [659.25, 0.09, 0.14],
      [783.99, 0.18, 0.16],
      [1046.50, 0.28, 0.42]
    ];
    motif.forEach(([f, dt, dur], i) => {
      playTone(ctx, {
        freq: f,
        startTime: now + dt,
        duration: dur,
        attack: 0.006,
        gain: 0.082,
        wave: 'triangle',
        pan: (i - 1.5) * 0.16
      });
    });
    // Harmonia tła pod końcowy akord
    playTone(ctx, { freq: 523.25, startTime: now + 0.28, duration: 0.42, attack: 0.01, gain: 0.045, wave: 'sine', pan: -0.25 });
    playTone(ctx, { freq: 783.99, startTime: now + 0.28, duration: 0.42, attack: 0.01, gain: 0.045, wave: 'sine', pan: 0.25 });
  }

  function playNewRecord() {
    const ctx = ensureContext();
    if (!ctx || !canRun('record', 320)) return;
    playWin();
    const now = ctx.currentTime;
    [1318.51, 1567.98, 2093.00].forEach((f, idx) => {
      playTone(ctx, {
        freq: f,
        startTime: now + 0.42 + idx * 0.065,
        duration: 0.28,
        attack: 0.005,
        gain: 0.042,
        wave: 'sine',
        pan: (idx - 1) * 0.28
      });
    });
  }

  function playLose() {
    const ctx = ensureContext();
    if (!ctx || !canRun('lose', 260)) return;
    const now = ctx.currentTime;
    const notes = [
      [392.00, 0.00, 0.16],
      [349.23, 0.14, 0.16],
      [311.13, 0.28, 0.18],
      [261.63, 0.42, 0.36]
    ];
    notes.forEach(([f, dt, dur]) => {
      playTone(ctx, {
        freq: f,
        endFreq: f * 0.96,
        startTime: now + dt,
        duration: dur,
        attack: 0.008,
        gain: 0.072,
        wave: 'triangle'
      });
    });
  }

  function playRouletteTick(progress = 0.5) {
    const ctx = ensureContext();
    if (!ctx || !canRun('rtick', 26)) return;
    const p = clamp(Number(progress) || 0, 0, 1);
    const freq = 480 + p * 460;
    playTone(ctx, {
      freq,
      endFreq: freq * 0.7,
      duration: 0.032,
      attack: 0.001,
      gain: 0.062,
      wave: 'triangle',
      pan: rand(-0.2, 0.2)
    });
  }

  function playRouletteWin() {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.50].forEach((f, idx) => {
      playTone(ctx, {
        freq: f,
        startTime: now + idx * 0.045,
        duration: 0.28,
        attack: 0.006,
        gain: 0.06,
        wave: 'triangle',
        pan: (idx - 1.5) * 0.16
      });
    });
  }

  // =========================================================================
  // 4. MIKRO-INTERAKCJE INTERFEJSU I DIAGNOSTYKA
  // =========================================================================
  function playClick() {
    const ctx = ensureContext();
    if (!ctx || !canRun('click', 30)) return;
    playTone(ctx, { freq: 640, endFreq: 320, duration: 0.024, attack: 0.001, gain: 0.042, wave: 'sine' });
  }

  function playToggle(isOn = true) {
    const ctx = ensureContext();
    if (!ctx || !canRun('toggle', 40)) return;
    playTone(ctx, {
      freq: isOn ? 460 : 540,
      endFreq: isOn ? 700 : 340,
      duration: 0.062,
      attack: 0.003,
      gain: 0.055,
      wave: 'sine'
    });
  }

  function playTabSwitch() {
    const ctx = ensureContext();
    if (!ctx || !canRun('tab', 50)) return;
    playTone(ctx, { freq: 390, endFreq: 580, duration: 0.052, attack: 0.004, gain: 0.045, wave: 'triangle' });
  }

  function playFav(isFav = true) {
    const ctx = ensureContext();
    if (!ctx || !canRun('fav', 55)) return;
    const now = ctx.currentTime;
    if (isFav) {
      playTone(ctx, { freq: 587.33, startTime: now, duration: 0.09, attack: 0.003, gain: 0.06, wave: 'sine' });
      playTone(ctx, { freq: 880.00, startTime: now + 0.055, duration: 0.16, attack: 0.004, gain: 0.065, wave: 'sine' });
    } else {
      playTone(ctx, { freq: 440, endFreq: 293.66, startTime: now, duration: 0.09, attack: 0.003, gain: 0.05, wave: 'sine' });
    }
  }

  function playSliderTick(normVal = 0.5) {
    const ctx = ensureContext();
    if (!ctx || !canRun('slider', 44)) return;
    const n = clamp(Number(normVal) || 0.5, 0, 1);
    playTone(ctx, { freq: 380 + n * 520, duration: 0.02, attack: 0.001, gain: 0.032, wave: 'sine' });
  }

  function playSuccess() {
    const ctx = ensureContext();
    if (!ctx || !canRun('ok', 110)) return;
    const now = ctx.currentTime;
    playTone(ctx, { freq: 523.25, startTime: now, duration: 0.11, attack: 0.004, gain: 0.055, wave: 'triangle' });
    playTone(ctx, { freq: 783.99, startTime: now + 0.065, duration: 0.18, attack: 0.004, gain: 0.06, wave: 'triangle' });
  }

  function playWarn() {
    const ctx = ensureContext();
    if (!ctx || !canRun('warn', 120)) return;
    playTone(ctx, { freq: 310, endFreq: 235, duration: 0.12, attack: 0.003, gain: 0.065, wave: 'triangle' });
  }

  function playTest(kind = 'cardFlip') {
    const map = {
      cardFlip: () => playCardFlip(0),
      cardDeal: () => playCardDeal(0),
      shuffle:  () => playCardShuffle(8),
      tile:     () => playTile(4),
      combo:    () => playCombo(5),
      flag:     () => playFlag(true),
      win:      () => playWin(),
      lose:     () => playLose(),
      hint:     () => playHint(),
      error:    () => playError()
    };
    const fn = map[kind] || playClick;
    fn();
  }

  // --- STEROWANIE PUBLICZNE ---
  function isEnabled() { return state.enabled; }

  function setEnabled(flag) {
    state.enabled = Boolean(flag);
    savePrefs();
    if (state.masterGain && state.ctx) {
      state.masterGain.gain.setTargetAtTime(state.enabled ? state.volume * 0.82 : 0.0001, state.ctx.currentTime, 0.02);
    }
    if (state.enabled) playClick();
    return state.enabled;
  }

  function getVolume() { return state.volume; }

  function setVolume(vol) {
    const v = clamp(Number(vol), 0, 1);
    if (!Number.isFinite(v)) return state.volume;
    state.volume = v;
    savePrefs();
    if (state.masterGain && state.ctx) {
      state.masterGain.gain.setTargetAtTime(state.enabled ? v * 0.82 : 0.0001, state.ctx.currentTime, 0.02);
    }
    return state.volume;
  }

  function getStatus() {
    return {
      supported: Boolean(window.AudioContext || window.webkitAudioContext),
      contextState: state.ctx ? state.ctx.state : 'idle',
      enabled: state.enabled,
      volumePct: Math.round(state.volume * 100)
    };
  }

  window.GameSound = Object.freeze({
    unlock,
    isEnabled,
    setEnabled,
    getVolume,
    setVolume,
    getStatus,
    playCardFlip,
    playCardDeal,
    playCardPlace,
    playCardShuffle,
    playTile,
    playCombo,
    playMerge,
    playFlag,
    playHint,
    playUndo,
    playError,
    playTick,
    playStart,
    playPause,
    playWin,
    playNewRecord,
    playLose,
    playRouletteTick,
    playRouletteWin,
    playClick,
    playToggle,
    playTabSwitch,
    playFav,
    playSliderTick,
    playSuccess,
    playWarn,
    playTest
  });
})();
