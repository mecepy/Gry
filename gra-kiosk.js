/* ==========================================================================
   MECEPY GRY — Kiosk Mecepy (Symulator Kiosku 2D): Główny Kontroler
   Plik: gra-kiosk.js (v1.0 — Etap 7/8 + 8/8)
   Zakres:
     - Automatyczne ładowanie 4 modułów (dane, klienci, produkty, grafika)
     - Silnik audio Web Audio API (12 efektów SFX + Radio PRL z 3 stacjami)
     - Panorama 2D + płynny obrót (A/D, Q/W/E) + Edge Panning przy Drag & Drop
     - Obsługa kasy i terminala przez mysz oraz Numpad + Enter
     - Szuflada na 15 nominałów Banku Mecepy (6 banknotów + 9 monet)
     - Kontrola wieku 18+ z Dowodem Osobistym i Lupa do wykrywania fałszywek
     - Paczka w Kiosku, wygrane zdrapki, Zeszyt Hurtowni, Ulepszenia, Raport Dnia
   Rejestracja: GameEngine.register('kiosk', ...)
   Zero emoji · 100% Canvas 2D + SVG
   ========================================================================== */
(function () {
  'use strict';

  const GAME_ID = 'kiosk';
  const STYLE_ID = 'ksk-v1-0-styles';
  const CACHE_VER = '1';

  const MODULE_FILES = Object.freeze([
    { file: 'gra-kiosk-dane.js',     globalName: 'KioskDane' },
    { file: 'gra-kiosk-klienci.js',  globalName: 'KioskKlienci' },
    { file: 'gra-kiosk-produkty.js', globalName: 'KioskProdukty' },
    { file: 'gra-kiosk-grafika.js',  globalName: 'KioskGrafika' }
  ]);

  let depsPromise = null;

  function loadScriptFile(filename, globalName) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-ksk-dep="${filename}"]`);
      if (existing && existing.dataset.loaded === '1' && window[globalName]) {
        resolve();
        return;
      }
      if (existing) existing.remove();

      const script = document.createElement('script');
      const isLocal = window.location && window.location.protocol === 'file:';
      script.src = isLocal ? filename : `${filename}?v=${CACHE_VER}`;
      script.async = false;
      script.dataset.kskDep = filename;
      script.onload = () => {
        if (!window[globalName]) {
          script.remove();
          reject(new Error(`Plik ${filename} załadował się, ale nie utworzył ${globalName}.`));
          return;
        }
        script.dataset.loaded = '1';
        resolve();
      };
      script.onerror = () => {
        script.remove();
        reject(new Error(`Nie znaleziono pliku ${filename}. Upewnij się, że leży obok index.html.`));
      };
      document.body.appendChild(script);
    });
  }

  function ensureDependencies() {
    if (window.KioskDane && window.KioskKlienci && window.KioskProdukty && window.KioskGrafika) {
      return Promise.resolve();
    }
    if (depsPromise) return depsPromise;

    depsPromise = MODULE_FILES.reduce((chain, item) => {
      return chain.then(() => {
        if (window[item.globalName]) return Promise.resolve();
        return loadScriptFile(item.file, item.globalName);
      });
    }, Promise.resolve()).catch((err) => {
      depsPromise = null;
      throw err;
    });

    return depsPromise;
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function hitRect(px, py, r) {
    return Boolean(r && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h);
  }

  function formatDayClock(dayTimeSec, dayDurationSec) {
    const ratio = Math.max(0, Math.min(1, (dayTimeSec || 0) / Math.max(1, dayDurationSec || 210)));
    const totalMins = Math.floor(7 * 60 + ratio * (13.5 * 60)); // 07:00 -> 20:30
    const hh = Math.floor(totalMins / 60);
    const mm = totalMins % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  // =========================================================================
  // 1. SILNIK AUDIO WEB AUDIO + RADIO PRL (3 STACJE + 12 EFEKTÓW SFX)
  // =========================================================================
  const RADIO_STATIONS = Object.freeze([
    {
      name: 'Radio Ruch 89.4 FM',
      desc: 'Retro synth z lat 80.',
      stepDur: 0.21,
      root: 220.0,
      scale: [0, 2, 3, 5, 7, 8, 10, 12],
      bass: [0, -1, 0, 3, 5, -1, 4, 2, 0, -1, 0, 5, 4, -1, 2, -1],
      lead: [7, -1, 5, 4, 3, -1, 2, -1, 0, 2, 3, 5, 4, -1, 2, -1],
      wave: 'triangle'
    },
    {
      name: 'Nocna Zmiana 96.2 FM',
      desc: 'Spokojny lo-fi jazz',
      stepDur: 0.28,
      root: 196.0,
      scale: [0, 2, 3, 5, 7, 9, 10, 12],
      bass: [0, -1, -1, 4, 2, -1, -1, 5, 3, -1, -1, 0, 4, -1, 2, -1],
      lead: [4, -1, 7, -1, 5, 3, -1, 2, 4, -1, 5, -1, 3, -1, 0, -1],
      wave: 'sine'
    },
    {
      name: 'Osiedlowe Hity 102.8 FM',
      desc: 'Żywy rytm pod okienko',
      stepDur: 0.175,
      root: 261.63,
      scale: [0, 2, 4, 5, 7, 9, 11, 12],
      bass: [0, 0, -1, 4, 5, 5, -1, 3, 4, 4, -1, 2, 0, 2, 4, -1],
      lead: [0, 2, 4, -1, 7, 5, 4, -1, 5, 4, 2, 4, 2, -1, 0, -1],
      wave: 'sawtooth'
    }
  ]);

  function createKioskAudio(getConsoleSoundOn) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    let ac = null;
    let sfxGain = null;
    let radioGain = null;
    let radioBand = null;
    let noiseBuf = null;
    let timerId = null;

    let masterVol = 0.72;
    let radioEnabled = true;
    let radioStation = 0;
    let paused = false;
    let destroyed = false;
    let step = 0;
    let nextTime = 0;

    function isConsoleOn() {
      return typeof getConsoleSoundOn === 'function' ? Boolean(getConsoleSoundOn()) : true;
    }

    function init() {
      if (destroyed || !AudioCtx) return false;
      if (!ac) {
        try {
          ac = new AudioCtx();

          sfxGain = ac.createGain();
          sfxGain.gain.value = masterVol * 0.65;
          sfxGain.connect(ac.destination);

          // Analogowy filtr pasmowy imitujący mały głośnik radia Unitra
          radioBand = ac.createBiquadFilter();
          radioBand.type = 'bandpass';
          radioBand.frequency.value = 1150;
          radioBand.Q.value = 0.72;

          radioGain = ac.createGain();
          radioGain.gain.value = 0.0001;

          radioBand.connect(radioGain);
          radioGain.connect(ac.destination);

          const len = Math.floor(ac.sampleRate * 0.25);
          noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
          const ch = noiseBuf.getChannelData(0);
          for (let i = 0; i < len; i++) {
            ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ac.sampleRate * 0.06));
          }
        } catch (_e) {
          ac = null;
          return false;
        }
      }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      syncGains();
      return true;
    }

    function syncGains() {
      if (!ac || !sfxGain || !radioGain) return;
      const now = ac.currentTime;
      const on = isConsoleOn() && masterVol > 0.01;
      sfxGain.gain.setTargetAtTime(on ? masterVol * 0.62 : 0.0001, now, 0.03);
      const rOn = on && radioEnabled && !paused;
      radioGain.gain.setTargetAtTime(rOn ? masterVol * 0.14 : 0.0001, now, 0.08);
    }

    function freqFromScale(st, deg, octShift = 0) {
      const sc = st.scale;
      const idx = ((deg % sc.length) + sc.length) % sc.length;
      const oct = Math.floor(deg / sc.length) + octShift;
      return st.root * Math.pow(2, (sc[idx] + oct * 12) / 12);
    }

    function scheduleRadioStep(t) {
      const st = RADIO_STATIONS[radioStation % RADIO_STATIONS.length];
      const idx = step % 16;
      const bDeg = st.bass[idx];
      const lDeg = st.lead[idx];

      if (bDeg >= 0) {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freqFromScale(st, bDeg, -1), t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.32, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + st.stepDur * 1.45);
        osc.connect(g); g.connect(radioBand);
        osc.start(t); osc.stop(t + st.stepDur * 1.5);
      }

      if (lDeg >= 0) {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = st.wave;
        osc.frequency.setValueAtTime(freqFromScale(st, lDeg, 0), t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(st.wave === 'sawtooth' ? 0.13 : 0.22, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + st.stepDur * 1.8);
        osc.connect(g); g.connect(radioBand);
        osc.start(t); osc.stop(t + st.stepDur * 1.85);
      }

      // Delikatny puls perkusyjny co 4 kroki
      if (idx % 4 === 0 && noiseBuf) {
        const src = ac.createBufferSource();
        src.buffer = noiseBuf;
        const g = ac.createGain();
        g.gain.setValueAtTime(0.08, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
        src.connect(g); g.connect(radioBand);
        src.start(t);
      }
    }

    function radioLoop() {
      if (destroyed || !ac || ac.state !== 'running') return;
      syncGains();
      if (!radioEnabled || paused || !isConsoleOn() || masterVol <= 0.01) {
        nextTime = ac.currentTime + 0.1;
        return;
      }
      if (nextTime < ac.currentTime - 0.25) nextTime = ac.currentTime + 0.04;
      while (nextTime < ac.currentTime + 0.18) {
        const st = RADIO_STATIONS[radioStation % RADIO_STATIONS.length];
        scheduleRadioStep(nextTime);
        nextTime += st.stepDur;
        step++;
      }
    }

    function unlock() {
      if (!init()) return;
      if (!timerId) {
        nextTime = ac.currentTime + 0.06;
        timerId = window.setInterval(radioLoop, 70);
      }
    }

    function tone(freq, dur, type = 'sine', vol = 0.25, delay = 0, slideTo = null) {
      if (!init() || !isConsoleOn() || masterVol <= 0.01) return;
      const t = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g); g.connect(sfxGain);
      osc.start(t); osc.stop(t + dur + 0.03);
    }

    function noiseBurst(dur, vol = 0.22, filterFreq = 1800, delay = 0) {
      if (!init() || !noiseBuf || !isConsoleOn() || masterVol <= 0.01) return;
      const t = ac.currentTime + delay;
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      const f = ac.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = filterFreq;
      const g = ac.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(sfxGain);
      src.start(t);
    }

    return {
      unlock,
      setVolume(v) { masterVol = Math.max(0, Math.min(1, Number(v) || 0)); syncGains(); },
      setRadioEnabled(on) { radioEnabled = Boolean(on); syncGains(); },
      setStation(idx) {
        radioStation = ((Number(idx) || 0) % RADIO_STATIONS.length + RADIO_STATIONS.length) % RADIO_STATIONS.length;
        noiseBurst(0.14, 0.28, 2800); // szum strojenia skali FM!
        syncGains();
        return RADIO_STATIONS[radioStation];
      },
      getStation() { return RADIO_STATIONS[radioStation % RADIO_STATIONS.length]; },
      setPaused(p) { paused = Boolean(p); syncGains(); },
      playClick() { tone(680, 0.045, 'triangle', 0.18); },
      playKey() { tone(920 + Math.random() * 80, 0.035, 'square', 0.11); },
      playPickup() { tone(360, 0.07, 'triangle', 0.18, 0, 520); },
      playDrop() { tone(260, 0.08, 'triangle', 0.22, 0, 170); },
      playCoin() { tone(2280, 0.12, 'sine', 0.20); tone(3120, 0.14, 'sine', 0.14, 0.025); },
      playBill() { noiseBurst(0.11, 0.24, 3400); },
      playCashBell() {
        tone(1480, 0.34, 'sine', 0.28);
        tone(2960, 0.26, 'triangle', 0.16, 0.01);
        noiseBurst(0.09, 0.18, 900, 0.04);
      },
      playScan() { tone(2150, 0.09, 'square', 0.16); },
      playCard(ok = true) {
        if (ok) {
          tone(1320, 0.09, 'sine', 0.24, 0);
          tone(1760, 0.14, 'sine', 0.26, 0.11);
        } else {
          tone(320, 0.16, 'sawtooth', 0.22, 0);
          tone(240, 0.22, 'sawtooth', 0.22, 0.18);
        }
      },
      playError() { tone(210, 0.18, 'sawtooth', 0.22, 0, 150); },
      playDoorBell() { tone(880, 0.18, 'sine', 0.16, 0); tone(660, 0.26, 'sine', 0.14, 0.14); },
      playWipe() { noiseBurst(0.16, 0.20, 2200); tone(520, 0.12, 'sine', 0.08, 0, 680); },
      playShutter() { noiseBurst(0.22, 0.30, 720); tone(140, 0.22, 'sawtooth', 0.15, 0, 260); },
      playWin() {
        tone(523.25, 0.16, 'triangle', 0.22, 0);
        tone(659.25, 0.16, 'triangle', 0.22, 0.10);
        tone(783.99, 0.24, 'triangle', 0.24, 0.20);
        tone(1046.5, 0.34, 'sine', 0.22, 0.32);
      },
      destroy() {
        destroyed = true;
        if (timerId) { window.clearInterval(timerId); timerId = null; }
        if (ac) { try { ac.close(); } catch (_e) {} ac = null; }
      }
    };
  }

  // =========================================================================
  // 2. DOPRACOWANE STYLE CSS KIOSKU (POST-PRL ZIELONA STAL + MOSIĄDZ + LCD)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .ksk-shell {
        --ksk-green: #183d2e;
        --ksk-green-hi: #245c46;
        --ksk-gold: #e6b85c;
        --ksk-gold-hi: #fef08a;
        --ksk-panel: linear-gradient(180deg, rgba(14, 22, 20, 0.95) 0%, rgba(8, 13, 14, 0.97) 100%);
        --ksk-border: rgba(230, 184, 92, 0.38);

        position: relative;
        width: 100%;
        height: min(83vh, 720px);
        min-height: 560px;
        border-radius: 7px;
        overflow: hidden;
        background: #080d0c;
        color: #f1efe7;
        font-family: 'Inter', system-ui, -apple-system, sans-serif;
        user-select: none;
        box-sizing: border-box;
        border: 1.5px solid var(--ksk-border);
        box-shadow: 0 22px 64px rgba(0, 0, 0, 0.80), inset 0 1px 0 rgba(254, 240, 138, 0.14);
      }
      .ksk-shell * { box-sizing: border-box; }
      :fullscreen .ksk-shell, :-webkit-full-screen .ksk-shell {
        height: 100vh !important; max-height: none !important; border-radius: 0; border: 0;
      }

      .ksk-canvas-wrap { position: absolute; inset: 0; z-index: 1; }
      .ksk-canvas-wrap canvas { width: 100% !important; height: 100% !important; display: block; }

      /* --- MENU GŁÓWNE NA ŻYWEJ SCENIE KIOSKU --- */
      .ksk-menu-scrim {
        position: absolute; inset: 0; z-index: 12;
        background: linear-gradient(90deg, rgba(6, 12, 10, 0.94) 0%, rgba(8, 16, 14, 0.78) 40%, rgba(6, 10, 14, 0.35) 100%);
        display: flex; align-items: stretch; justify-content: space-between;
        padding: 28px 34px; gap: 24px;
      }
      .ksk-menu-left {
        width: 370px; max-width: 100%;
        display: flex; flex-direction: column; justify-content: space-between;
      }
      .ksk-brand-tag {
        display: inline-flex; align-items: center; gap: 8px;
        font-size: 0.68rem; font-weight: 800; letter-spacing: 0.22em;
        text-transform: uppercase; color: var(--ksk-gold);
      }
      .ksk-brand-tag::before { content: ''; width: 22px; height: 1.5px; background: var(--ksk-gold); }
      .ksk-title {
        margin: 8px 0 4px; font-family: 'Space Grotesk', sans-serif;
        font-size: 2.15rem; font-weight: 800; line-height: 1.02;
        letter-spacing: 0.03em; text-transform: uppercase;
        background: linear-gradient(180deg, #fffbeb 0%, #f5cf74 52%, #b57a28 100%);
        -webkit-background-clip: text; -webkit-text-fill-color: transparent;
      }
      .ksk-subtitle { font-size: 0.80rem; color: #cbd5e1; line-height: 1.45; margin: 0; }
      .ksk-menu-nav { display: flex; flex-direction: column; gap: 7px; margin: 16px 0; }
      .ksk-menu-btn {
        display: flex; flex-direction: column; gap: 2px; width: 100%;
        padding: 12px 16px; border: 1px solid rgba(230, 184, 92, 0.24);
        border-left: 3px solid rgba(230, 184, 92, 0.45); border-radius: 4px;
        background: linear-gradient(90deg, rgba(22, 56, 43, 0.78) 0%, rgba(12, 22, 20, 0.42) 100%);
        color: #f1efe7; text-align: left; cursor: pointer;
        transition: all 0.15s ease;
      }
      .ksk-menu-btn:hover {
        border-left-color: var(--ksk-gold-hi); padding-left: 22px;
        background: linear-gradient(90deg, rgba(230, 184, 92, 0.28) 0%, rgba(22, 56, 43, 0.45) 100%);
      }
      .ksk-menu-btn.is-primary {
        border-left-color: var(--ksk-gold-hi);
        background: linear-gradient(90deg, rgba(217, 119, 6, 0.36) 0%, rgba(22, 56, 43, 0.50) 100%);
      }
      .ksk-menu-btn strong { font-family: 'Space Grotesk', sans-serif; font-size: 0.98rem; text-transform: uppercase; letter-spacing: 0.05em; color: #fef3c7; }
      .ksk-menu-btn span { font-size: 0.72rem; color: #94a3b8; }

      .ksk-menu-card {
        align-self: flex-end; width: 320px; max-width: 100%;
        padding: 15px 17px; border-radius: 6px;
        background: var(--ksk-panel); border: 1.5px solid var(--ksk-border);
        box-shadow: 0 18px 46px rgba(0, 0, 0, 0.72);
        backdrop-filter: blur(10px);
        display: flex; flex-direction: column; gap: 10px;
      }
      .ksk-menu-card-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
      .ksk-stat-pill {
        padding: 7px 9px; border-radius: 4px;
        background: rgba(15, 28, 24, 0.75); border: 1px solid rgba(148, 163, 184, 0.16);
        display: flex; flex-direction: column; gap: 2px;
      }
      .ksk-stat-pill span { font-size: 0.63rem; text-transform: uppercase; letter-spacing: 0.08em; color: #94a3b8; font-weight: 700; }
      .ksk-stat-pill strong { font-family: 'Space Grotesk', sans-serif; font-size: 0.96rem; color: #fef3c7; }

      /* --- PRZYCISKI OGÓLNE --- */
      .ksk-btn {
        display: inline-flex; align-items: center; justify-content: center; gap: 5px;
        padding: 6px 11px; border-radius: 4px;
        border: 1px solid rgba(230, 184, 92, 0.34);
        background: linear-gradient(180deg, rgba(28, 52, 43, 0.94) 0%, rgba(16, 30, 26, 0.96) 100%);
        color: #f1efe7; font-size: 0.76rem; font-weight: 700; cursor: pointer;
        transition: all 0.13s ease;
      }
      .ksk-btn:hover:not(:disabled) { border-color: var(--ksk-gold-hi); background: rgba(38, 72, 59, 0.98); color: #fff; }
      .ksk-btn:disabled { opacity: 0.38; cursor: not-allowed; }
      .ksk-btn.is-active { border-color: var(--ksk-gold-hi); background: rgba(230, 184, 92, 0.28); color: #fffbeb; }
      .ksk-btn-gold { background: linear-gradient(180deg, #eab308 0%, #b45309 100%); border-color: #fef08a; color: #090d16; }
      .ksk-btn-green { background: linear-gradient(180deg, #16a34a 0%, #15803d 100%); border-color: #86efac; color: #f0fdf4; }
      .ksk-btn-red { background: linear-gradient(180deg, #dc2626 0%, #991b1b 100%); border-color: #fca5a5; color: #fef2f2; }
      .ksk-btn-blue { background: linear-gradient(180deg, #0284c7 0%, #0369a1 100%); border-color: #7dd3fc; color: #f0f9ff; }
      .ksk-btn-xs { padding: 4px 8px; font-size: 0.70rem; }

      /* --- GÓRNY PASEK HUD (3 WYSPY) --- */
      .ksk-hud-top {
        position: absolute; top: 8px; left: 10px; right: 10px; z-index: 20;
        display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;
        pointer-events: none;
      }
      .ksk-island {
        pointer-events: auto;
        background: var(--ksk-panel); border: 1.5px solid var(--ksk-border);
        border-radius: 6px; backdrop-filter: blur(8px);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.58);
        display: inline-flex; align-items: center; gap: 6px; padding: 5px 9px;
      }
      .ksk-money-box {
        display: inline-flex; align-items: center; gap: 5px;
        font-family: 'Space Grotesk', monospace; font-size: 0.90rem; font-weight: 800; color: #86efac;
        padding-right: 8px; border-right: 1px solid rgba(148, 163, 184, 0.2);
      }
      .ksk-rep-box { display: flex; flex-direction: column; gap: 2px; min-width: 124px; }
      .ksk-rep-top { display: flex; align-items: center; justify-content: space-between; font-size: 0.66rem; font-weight: 800; }
      .ksk-rep-track { height: 5px; border-radius: 3px; background: #1e293b; overflow: hidden; }
      .ksk-rep-fill { height: 100%; transition: width 0.25s ease, background 0.25s ease; }

      .ksk-cam-nav { display: inline-flex; align-items: center; gap: 4px; }
      .ksk-day-pill {
        display: inline-flex; align-items: center; gap: 6px;
        padding: 3px 9px; border-radius: 4px;
        background: rgba(230, 184, 92, 0.14); border: 1px solid rgba(230, 184, 92, 0.36);
        font-family: 'Space Grotesk', monospace; font-size: 0.77rem; font-weight: 800; color: #fef08a;
      }

      /* --- DYMEK KLIENTA + CHECKLISTA ZAMÓWIENIA + KONTROLA 18+ --- */
      .ksk-client-bar {
        position: absolute; top: 58px; left: 50%; transform: translateX(-50%); z-index: 22;
        width: min(560px, calc(100% - 24px));
        background: linear-gradient(180deg, rgba(15, 23, 28, 0.94) 0%, rgba(9, 14, 18, 0.96) 100%);
        border: 1.5px solid rgba(230, 184, 92, 0.48); border-radius: 7px;
        padding: 9px 12px; display: none; flex-direction: column; gap: 6px;
        box-shadow: 0 14px 34px rgba(0, 0, 0, 0.68);
        backdrop-filter: blur(8px);
      }
      .ksk-cli-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
      .ksk-cli-name { display: inline-flex; align-items: center; gap: 6px; font-size: 0.80rem; font-weight: 800; color: #fef3c7; }
      .ksk-tier-pill { font-size: 0.62rem; font-weight: 800; text-transform: uppercase; padding: 1px 6px; border-radius: 3px; border: 1px solid currentColor; }
      .ksk-patience-wrap { flex: 1; min-width: 90px; max-width: 150px; display: flex; flex-direction: column; gap: 2px; }
      .ksk-patience-track { height: 6px; border-radius: 3px; background: #1e293b; overflow: hidden; }
      .ksk-patience-fill { height: 100%; transition: width 0.2s linear; }
      .ksk-cli-speech { font-size: 0.81rem; color: #f8fafc; line-height: 1.35; }
      .ksk-cli-items { display: flex; flex-wrap: wrap; gap: 5px; }
      .ksk-item-chip {
        display: inline-flex; align-items: center; gap: 4px;
        padding: 2px 7px; border-radius: 3px; font-size: 0.70rem; font-weight: 700;
        background: rgba(30, 41, 59, 0.85); border: 1px solid rgba(148, 163, 184, 0.28); color: #e2e8f0;
      }
      .ksk-item-chip.is-done { background: rgba(22, 163, 74, 0.24); border-color: #4ade80; color: #bbf7d0; text-decoration: line-through; }
      .ksk-item-chip.is-18 { border-color: rgba(248, 113, 113, 0.65); }
      .ksk-cli-actions { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }

      /* --- DOLNY INTERAKTYWNY PANEL KASY / TERMINALA / SZUFLADY 15 NOMINAŁÓW --- */
      .ksk-pos-dock {
        position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%); z-index: 25;
        width: min(860px, calc(100% - 20px));
        background: linear-gradient(180deg, rgba(16, 23, 28, 0.97) 0%, rgba(8, 12, 16, 0.99) 100%);
        border: 1.5px solid rgba(230, 184, 92, 0.56); border-radius: 8px;
        padding: 10px 12px; display: none; flex-direction: column; gap: 8px;
        box-shadow: 0 20px 52px rgba(0, 0, 0, 0.85);
      }
      .ksk-pos-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
      .ksk-lcd-box {
        display: flex; align-items: center; gap: 10px; padding: 6px 12px; border-radius: 5px;
        background: #052e16; border: 1.5px solid #22c55e;
        font-family: 'Space Grotesk', monospace; color: #4ade80;
      }
      .ksk-lcd-box.is-card { background: #082f49; border-color: #38bdf8; color: #7dd3fc; }
      .ksk-lcd-val { font-size: 1.25rem; font-weight: 800; min-width: 96px; text-align: right; letter-spacing: 0.04em; }

      .ksk-numpad { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
      .ksk-np-btn {
        min-width: 34px; height: 30px; border-radius: 4px; border: 1px solid rgba(148, 163, 184, 0.30);
        background: #1e293b; color: #f8fafc; font-family: 'Space Grotesk', monospace;
        font-size: 0.84rem; font-weight: 800; cursor: pointer;
      }
      .ksk-np-btn:hover { border-color: #fde047; background: #334155; }

      .ksk-pricelist-strip {
        display: flex; flex-wrap: wrap; gap: 6px; padding: 5px 8px; border-radius: 4px;
        background: rgba(254, 249, 195, 0.10); border: 1px dashed rgba(253, 224, 71, 0.38);
        font-size: 0.72rem; color: #fef08a;
      }

      /* Szuflada z 6 banknotami Banku Mecepy + 9 monetami */
      .ksk-drawer-wrap { display: flex; flex-direction: column; gap: 6px; padding-top: 6px; border-top: 1px solid rgba(148, 163, 184, 0.22); }
      .ksk-drawer-summary { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-size: 0.76rem; }
      .ksk-notes-row { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; }
      .ksk-note-slot {
        padding: 4px; border-radius: 4px; border: 1.5px solid rgba(230, 184, 92, 0.35);
        background: #0f172a; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 2px;
        transition: transform 0.1s ease, border-color 0.12s ease;
      }
      .ksk-note-slot:hover { transform: translateY(-2px); border-color: #fde047; }
      .ksk-note-slot img { width: 100%; height: auto; border-radius: 2px; display: block; }
      .ksk-note-slot span { font-size: 0.66rem; font-weight: 800; color: #fef3c7; }

      .ksk-coins-row { display: grid; grid-template-columns: repeat(9, minmax(0, 1fr)); gap: 5px; }
      .ksk-coin-slot {
        padding: 5px 2px; border-radius: 5px; border: 1px solid rgba(148, 163, 184, 0.28);
        background: rgba(30, 41, 59, 0.90); color: #f8fafc; cursor: pointer;
        display: flex; flex-direction: column; align-items: center; gap: 3px;
        font-family: 'Space Grotesk', monospace; font-size: 0.70rem; font-weight: 800;
      }
      .ksk-coin-slot:hover { border-color: #fde047; background: rgba(51, 65, 85, 0.95); }
      .ksk-coin-disc { width: 22px; height: 22px; border-radius: 50%; border: 2px solid var(--c-rim); background: radial-gradient(circle, var(--c-in) 54%, var(--c-out) 58%); display: flex; align-items: center; justify-content: center; font-size: 0.56rem; color: #090d16; font-weight: 900; }

      /* --- OKNA MODALNE (DOWÓD 18+, LUPA BANKNOTU, HURTOWNIA, ULEPSZENIA, RAPORT) --- */
      .ksk-modal-bg {
        position: absolute; inset: 0; z-index: 40;
        background: rgba(4, 8, 12, 0.80); backdrop-filter: blur(5px);
        display: flex; align-items: center; justify-content: center; padding: 16px;
      }
      .ksk-modal-card {
        width: 100%; max-width: 640px; max-height: 92%;
        background: linear-gradient(180deg, #131f1c 0%, #091012 100%);
        border: 1.5px solid rgba(230, 184, 92, 0.52); border-radius: 8px;
        overflow: hidden; display: flex; flex-direction: column;
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.88);
      }
      .ksk-modal-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 12px 16px; border-bottom: 1px solid rgba(230, 184, 92, 0.24);
        background: linear-gradient(90deg, rgba(22, 56, 43, 0.65), transparent);
      }
      .ksk-modal-head h3 { margin: 0; font-family: 'Space Grotesk', sans-serif; font-size: 0.96rem; text-transform: uppercase; letter-spacing: 0.06em; color: #fef08a; }
      .ksk-modal-body { flex: 1; overflow-y: auto; padding: 14px 16px; display: flex; flex-direction: column; gap: 11px; }
      .ksk-modal-foot { padding: 10px 16px; border-top: 1px solid rgba(230, 184, 92, 0.22); background: rgba(6, 10, 12, 0.85); display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
      .ksk-x-btn { background: transparent; border: 0; color: #94a3b8; font-size: 1.25rem; cursor: pointer; line-height: 1; }
      .ksk-x-btn:hover { color: #fff; }

      /* Karta Dowodu Osobistego 18+ */
      .ksk-id-doc {
        background: linear-gradient(135deg, #e0f2fe 0%, #f1f5f9 48%, #dcfce7 100%);
        color: #0f172a; border-radius: 10px; border: 2px solid #64748b;
        padding: 14px 16px; display: flex; flex-direction: column; gap: 10px;
        box-shadow: inset 0 0 0 2px rgba(255,255,255,0.65), 0 12px 30px rgba(0,0,0,0.45);
      }
      .ksk-id-top { display: flex; justify-content: space-between; align-items: center; border-bottom: 1.5px solid #94a3b8; padding-bottom: 6px; font-size: 0.72rem; font-weight: 800; letter-spacing: 0.06em; color: #1e3a8a; }
      .ksk-id-main { display: flex; gap: 14px; align-items: center; }
      .ksk-id-photo { width: 88px; height: 108px; border-radius: 5px; border: 2px solid #475569; object-fit: cover; flex-shrink: 0; background: #cbd5e1; }
      .ksk-id-fields { flex: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .ksk-id-field span { display: block; font-size: 0.60rem; text-transform: uppercase; color: #475569; font-weight: 700; }
      .ksk-id-field strong { font-family: 'Space Grotesk', monospace; font-size: 0.94rem; color: #0f172a; }
      .ksk-id-dob { grid-column: 1 / -1; background: rgba(254, 240, 138, 0.75); border: 1.5px solid #ca8a04; border-radius: 5px; padding: 6px 9px; }
      .ksk-id-dob strong { font-size: 1.15rem; color: #7c2d12; }

      /* Siatki Hurtowni i Ulepszeń */
      .ksk-tabs { display: flex; gap: 5px; flex-wrap: wrap; }
      .ksk-shop-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .ksk-shop-card {
        padding: 9px 10px; border-radius: 5px;
        background: rgba(15, 28, 25, 0.84); border: 1px solid rgba(148, 163, 184, 0.22);
        display: flex; align-items: center; gap: 9px;
      }
      .ksk-shop-card.is-owned { border-color: rgba(74, 222, 128, 0.55); background: rgba(22, 163, 74, 0.12); }
      .ksk-shop-thumb { width: 46px; height: 46px; border-radius: 4px; background: #091014; border: 1px solid rgba(230, 184, 92, 0.28); flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
      .ksk-shop-thumb img { width: 40px; height: 40px; display: block; }
      .ksk-shop-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
      .ksk-shop-info strong { font-size: 0.79rem; color: #fef3c7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .ksk-shop-info span { font-size: 0.68rem; color: #94a3b8; line-height: 1.3; }

      /* Raport Dnia */
      .ksk-report-rows { display: flex; flex-direction: column; gap: 6px; }
      .ksk-report-row { display: flex; justify-content: space-between; align-items: center; padding: 7px 10px; border-radius: 4px; background: rgba(15, 25, 24, 0.78); font-size: 0.80rem; }
      .ksk-report-row.is-total { background: rgba(230, 184, 92, 0.18); border: 1px solid rgba(230, 184, 92, 0.48); font-weight: 800; color: #fef08a; }

      .ksk-row-opt { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 10px; border-radius: 4px; background: rgba(15, 28, 25, 0.78); border: 1px solid rgba(148, 163, 184, 0.18); font-size: 0.79rem; }

      @media (max-width: 820px) {
        .ksk-menu-scrim { flex-direction: column; padding: 16px; overflow-y: auto; }
        .ksk-menu-left, .ksk-menu-card { width: 100%; }
        .ksk-notes-row { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .ksk-coins-row { grid-template-columns: repeat(5, minmax(0, 1fr)); }
        .ksk-shop-grid { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 3. GENERATORY WIDOKÓW OKIEN MODALNYCH I PANELU KASY
  // =========================================================================
  function buildIdCardModalHtml(session, client, kli, dane) {
    const photo = kli.getClientIdPortrait(client);
    const cutoffStr = `${String(session.date.d).padStart(2, '0')}.${String(session.date.m).padStart(2, '0')}.${session.date.y - 18}`;
    const bribedGr = Math.round((client.totalActualGr || 0) * 1.35);

    return `
      <div class="ksk-modal-card" style="max-width:520px;">
        <div class="ksk-modal-head">
          <h3>Dowód Osobisty — Kontrola Wieku 18+</h3>
          <button type="button" class="ksk-x-btn" data-mod-act="close">×</button>
        </div>
        <div class="ksk-modal-body">
          <div class="ksk-id-doc">
            <div class="ksk-id-top">
              <span>RZECZPOSPOLITA MECEPY · DOWÓD OSOBISTY</span>
              <span>SERIA MC-${String(client.pesel || '0000').slice(0, 4)}</span>
            </div>
            <div class="ksk-id-main">
              <img class="ksk-id-photo" src="${photo}" alt="Zdjęcie dowodowe" />
              <div class="ksk-id-fields">
                <div class="ksk-id-field"><span>Imię</span><strong>${esc(client.name)}</strong></div>
                <div class="ksk-id-field"><span>Nazwisko</span><strong>${esc(client.surname)}</strong></div>
                <div class="ksk-id-field" style="grid-column:1/-1;"><span>Numer PESEL</span><strong>${esc(client.pesel)}</strong></div>
                <div class="ksk-id-field ksk-id-dob">
                  <span>Data urodzenia</span>
                  <strong>${esc(client.dobText)}</strong>
                </div>
              </div>
            </div>
          </div>
          <div class="ksk-row-opt" style="font-size:0.75rem;">
            <span>Dzisiejsza data w kiosku: <strong style="color:#fef08a;">${esc(dane.formatDatePl(session.date))}</strong></span>
            <span>Pełnoletni do: <strong style="color:#4ade80;">${esc(cutoffStr)}</strong></span>
          </div>
          <div style="font-size:0.73rem;color:#cbd5e1;line-height:1.4;">
            Jeśli klient jest niepełnoletni, możesz <strong>odmówić sprzedaży</strong> (+3 Renomy, brak zysku) albo <strong>przymknąć oko i sprzedać</strong> (+35% ceny: ${esc(dane.formatPln(bribedGr))}, ale -10 Renomy i ryzyko mandatu w raporcie dnia).
          </div>
        </div>
        <div class="ksk-modal-foot">
          <button type="button" class="ksk-btn ksk-btn-red" data-mod-act="id-refuse">Odmów sprzedaży 18+</button>
          <div style="display:flex;gap:6px;">
            <button type="button" class="ksk-btn ksk-btn-gold" data-mod-act="id-sell-risk">Przymknij oko / Sprzedaj</button>
            <button type="button" class="ksk-btn ksk-btn-green" data-mod-act="id-accept">Oddaj dowód (OK)</button>
          </div>
        </div>
      </div>
    `;
  }

  function buildMagnifierModalHtml(noteObj, gfx, dane) {
    const imgUrl = gfx.getBanknoteDataUrl(noteObj, 400, 200);
    const spec = dane.BANKNOTE_MAP.get(noteObj.valueGr) || dane.BANKNOTES[0];

    return `
      <div class="ksk-modal-card" style="max-width:520px;">
        <div class="ksk-modal-head">
          <h3>Lupa Banknotu — Kontrola Autentyczności (${esc(spec.label)})</h3>
          <button type="button" class="ksk-x-btn" data-mod-act="close">×</button>
        </div>
        <div class="ksk-modal-body" style="align-items:center;">
          <img src="${imgUrl}" alt="Powiększony banknot Banku Mecepy" style="width:100%;max-width:420px;border-radius:6px;border:2px solid #e6b85c;box-shadow:0 12px 30px rgba(0,0,0,0.7);" />
          <div style="width:100%;font-size:0.74rem;color:#cbd5e1;background:rgba(15,25,24,0.85);padding:9px 11px;border-radius:5px;border:1px solid rgba(148,163,184,0.2);line-height:1.45;">
            <strong style="color:#fef08a;">Punkty kontrolne Banku Mecepy dla ${esc(spec.label)}:</strong><br/>
            1. Napis u góry musi brzmieć dokładnie: <strong>WYDANO PRZEZ BANK MECEPY</strong>.<br/>
            2. Władca w medalionie: <strong>${esc(spec.kingName)}</strong> (z koroną, bez wygłupów).<br/>
            3. Pionowy pasek zabezpieczający po lewej i wyraźny numer seryjny.<br/>
            4. Kolor banknotu zgodny z nominałem <strong>${esc(spec.label)}</strong>.
          </div>
        </div>
        <div class="ksk-modal-foot">
          <button type="button" class="ksk-btn ksk-btn-red" data-mod-act="reject-fake">Odrzuć fałszywkę!</button>
          <button type="button" class="ksk-btn ksk-btn-green" data-mod-act="accept-note">Prawdziwy banknot (OK)</button>
        </div>
      </div>
    `;
  }

  function buildWholesaleModalHtml(session, activeTab, dane, prodMod, gfx) {
    const cats = [
      { id: 'all', label: 'Wszystkie' },
      { id: 'center', label: 'Lada i Tytoń' },
      { id: 'right', label: 'Lodówka i Kawa' },
      { id: 'left', label: 'Prasa i Zdrapki' }
    ];
    const allProds = prodMod.getAllProducts().filter((p) => dane.isProductUnlocked(session, p.id));
    const filtered = activeTab === 'all' ? allProds : allProds.filter((p) => p.zone === activeTab);

    const cards = filtered.map((p) => {
      const stock = Math.max(0, Number(session.stock[p.id]) || 0);
      const unitBuy = Math.round(p.packCostGr / Math.max(1, p.packSize));
      const profit = p.priceGr - unitBuy;
      const canBuy = session.moneyGr >= p.packCostGr && session.deliveries.length < 6;
      const thumb = prodMod.getProductThumbnail(p.id, 48, 48);
      return `
        <div class="ksk-shop-card">
          <div class="ksk-shop-thumb"><img src="${thumb}" alt="" /></div>
          <div class="ksk-shop-info">
            <strong>${esc(p.name)} ${p.age18 ? '<span style="color:#f87171;">[18+]</span>' : ''}</strong>
            <span>Stan: <b style="color:${stock <= 2 ? '#f87171' : '#86efac'};">${stock} szt.</b> · Detal: ${esc(dane.formatPln(p.priceGr))} (+${esc(dane.formatPln(profit))}/szt.)</span>
            <span>Paczka: ${p.packSize} szt. za <b>${esc(dane.formatPln(p.packCostGr))}</b></span>
          </div>
          <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-gold" data-order-prod="${esc(p.id)}" ${canBuy ? '' : 'disabled'}>Zamów</button>
        </div>
      `;
    }).join('');

    const hasFastRestock = dane.hasUpgrade(session, 'eq_fast_restock');
    const delInfo = session.deliveries.length > 0
      ? `Kartony pod ladą: <strong style="color:#fef08a;">${session.deliveries.length}/6</strong>`
      : 'Brak kartonów pod ladą.';

    return `
      <div class="ksk-modal-card">
        <div class="ksk-modal-head">
          <h3>${gfx.renderIconSvg('truck', 16)} Zeszyt Hurtowni · Kasa: ${esc(dane.formatPln(session.moneyGr))}</h3>
          <button type="button" class="ksk-x-btn" data-mod-act="close">×</button>
        </div>
        <div class="ksk-modal-body">
          <div class="ksk-tabs">
            ${cats.map((c) => `<button type="button" class="ksk-btn ksk-btn-xs ${activeTab === c.id ? 'is-active' : ''}" data-shop-tab="${c.id}">${esc(c.label)}</button>`).join('')}
          </div>
          <div class="ksk-shop-grid">${cards}</div>
        </div>
        <div class="ksk-modal-foot">
          <span style="font-size:0.74rem;color:#cbd5e1;">${delInfo}</span>
          <div style="display:flex;gap:6px;">
            ${hasFastRestock && session.deliveries.length > 0 ? '<button type="button" class="ksk-btn ksk-btn-green" data-mod-act="unpack-all">Rozłóż wszystkie kartony</button>' : ''}
            <button type="button" class="ksk-btn" data-mod-act="close">Zamknij</button>
          </div>
        </div>
      </div>
    `;
  }

  function buildUpgradesModalHtml(session, activeTab, dane, gfx) {
    const tabs = [
      { id: 'towar', label: 'Licencje i Regały' },
      { id: 'sprzet', label: 'Sprzęt Kasowy' },
      { id: 'wystroj', label: 'Wystrój i Paczki' }
    ];
    const list = dane.UPGRADES.filter((u) => u.cat === activeTab);
    const cards = list.map((u) => {
      const owned = dane.hasUpgrade(session, u.id);
      const canBuy = !owned && session.moneyGr >= u.costGr;
      return `
        <div class="ksk-shop-card ${owned ? 'is-owned' : ''}">
          <div class="ksk-shop-thumb" style="color:${owned ? '#4ade80' : '#fde047'};">${gfx.renderIconSvg(u.icon === 'card' ? 'card' : (u.icon === 'scan' ? 'scan' : 'upgrade'), 20)}</div>
          <div class="ksk-shop-info">
            <strong>${esc(u.name)}</strong>
            <span>${esc(u.desc)}</span>
          </div>
          ${owned
            ? '<span style="font-size:0.70rem;font-weight:800;color:#4ade80;padding:0 6px;">KUPIONE</span>'
            : `<button type="button" class="ksk-btn ksk-btn-xs ksk-btn-gold" data-buy-upg="${esc(u.id)}" ${canBuy ? '' : 'disabled'}>${esc(dane.formatPln(u.costGr))}</button>`
          }
        </div>
      `;
    }).join('');

    return `
      <div class="ksk-modal-card">
        <div class="ksk-modal-head">
          <h3>${gfx.renderIconSvg('upgrade', 16)} Ulepszenia Kiosku · Kasa: ${esc(dane.formatPln(session.moneyGr))}</h3>
          <button type="button" class="ksk-x-btn" data-mod-act="close">×</button>
        </div>
        <div class="ksk-modal-body">
          <div class="ksk-tabs">
            ${tabs.map((t) => `<button type="button" class="ksk-btn ksk-btn-xs ${activeTab === t.id ? 'is-active' : ''}" data-upg-tab="${t.id}">${esc(t.label)}</button>`).join('')}
          </div>
          <div class="ksk-shop-grid">${cards}</div>
        </div>
        <div class="ksk-modal-foot">
          <span style="font-size:0.73rem;color:#94a3b8;">Zakup licencji towarowej daje po 4 sztuki każdego nowego towaru na start!</span>
          <button type="button" class="ksk-btn" data-mod-act="close">Zamknij</button>
        </div>
      </div>
    `;
  }

  function buildDayReportModalHtml(session, dane) {
    const st = session.dayStats;
    const rentGr = 2200 + session.upgrades.length * 450;
    const netGr = st.revenueGr + st.tipsGr + st.parcelFeesGr - st.wholesaleSpentGr - st.finesGr - rentGr;
    const repTier = dane.getReputationTier(session.reputation);

    return `
      <div class="ksk-modal-card" style="max-width:520px;">
        <div class="ksk-modal-head">
          <h3>Raport Dnia ${session.day} · ${esc(dane.formatDatePl(session.date))}</h3>
        </div>
        <div class="ksk-modal-body">
          <div class="ksk-report-rows">
            <div class="ksk-report-row"><span>Obsłużeni klienci / Odeszli zniecierpliwieni</span><strong>${st.served} / <span style="color:#f87171;">${st.walkedOut}</span></strong></div>
            <div class="ksk-report-row"><span>Utarg ze sprzedaży</span><strong style="color:#86efac;">+${esc(dane.formatPln(st.revenueGr))}</strong></div>
            <div class="ksk-report-row"><span>Napiwki od zadowolonych klientów</span><strong style="color:#fde047;">+${esc(dane.formatPln(st.tipsGr))}</strong></div>
            <div class="ksk-report-row"><span>Prowizja za Paczki w Kiosku i Zdrapki</span><strong style="color:#7dd3fc;">+${esc(dane.formatPln(st.parcelFeesGr))}</strong></div>
            <div class="ksk-report-row"><span>Zakupy w Hurtowni</span><strong style="color:#fca5a5;">-${esc(dane.formatPln(st.wholesaleSpentGr))}</strong></div>
            ${st.finesGr > 0 ? `<div class="ksk-report-row"><span>Mandaty (18+ / fałszywki)</span><strong style="color:#ef4444;">-${esc(dane.formatPln(st.finesGr))}</strong></div>` : ''}
            <div class="ksk-report-row"><span>Czynsz i prąd na kolejny dzień</span><strong style="color:#fca5a5;">-${esc(dane.formatPln(rentGr))}</strong></div>
            <div class="ksk-report-row is-total"><span>Bilans dnia (Saldo po opłatach: ${esc(dane.formatPln(Math.max(0, session.moneyGr - rentGr)))})</span><span>${netGr >= 0 ? '+' : ''}${esc(dane.formatPln(netGr))}</span></div>
          </div>
          <div class="ksk-row-opt" style="font-size:0.74rem;">
            <span>Aktualna Renoma: <strong style="color:${repTier.color};">${Math.round(session.reputation)}/100 (${esc(repTier.label)})</strong></span>
            <span>Fałszywki: <b>${st.fakesCaught}</b> · Nieletni 18+: <b>${st.minorsStopped}</b></span>
          </div>
        </div>
        <div class="ksk-modal-foot">
          <div style="display:flex;gap:6px;">
            <button type="button" class="ksk-btn" data-mod-act="open-shop">Hurtownia</button>
            <button type="button" class="ksk-btn" data-mod-act="open-upg">Ulepszenia</button>
          </div>
          <button type="button" class="ksk-btn ksk-btn-gold" data-mod-act="next-day">Otwórz Dzień ${session.day + 1}</button>
        </div>
      </div>
    `;
  }

  function buildPosDockHtml(session, state, dane, gfx) {
    const active = state.activeClient;
    if (!active || active.state === 'leaving') return '';

    const isCard = active.paymentMethod === 'card';
    const isPayingCash = (active.visitType === 'shopping' && active.paymentMethod === 'cash' && active.state === 'paying') || active.visitType === 'scratch_win';
    const hasPriceList = dane.hasUpgrade(session, 'eq_pricelist');
    const hasScanner = dane.hasUpgrade(session, 'eq_scanner');
    const hasChangeHelper = dane.hasUpgrade(session, 'eq_change_helper');
    const hasAutoTerm = dane.hasUpgrade(session, 'eq_fast_terminal');

    // Lista cen produktów leżących aktualnie na tacce (jeśli gracz kupił ulepszenie Podręczny Cennik)
    let priceStripHtml = '';
    if (hasPriceList && state.trayItems.length > 0 && active.visitType === 'shopping') {
      const chips = state.trayItems.map((it) => {
        const p = window.KioskProdukty ? window.KioskProdukty.getProductById(it.prodId) : dane.PRODUCT_MAP.get(it.prodId);
        return p ? `<span>${esc(p.shortName)}: <b>${esc(dane.formatPln(p.priceGr))}</b></span>` : '';
      }).join(' · ');
      priceStripHtml = `<div class="ksk-pricelist-strip">${chips}</div>`;
    }

    // Sekcja 1: Nabijanie kwoty na Kasie lub Terminalu (Numpad + Enter!)
    if (!isPayingCash && active.visitType === 'shopping') {
      const curRaw = state.posInputStr || '0';
      const curGr = dane.parsePlnInputToGr(curRaw);
      const keys = ['7','8','9','4','5','6','1','2','3','0',',','⌫'];
      const npHtml = keys.map((k) => `<button type="button" class="ksk-np-btn" data-np-key="${esc(k)}">${esc(k)}</button>`).join('');

      const enterLabel = isCard
        ? (state.terminalStatus === 'ready' ? 'Gotowe — przeciągnij terminal do okienka!' : 'Ustaw kwotę na Terminalu [Enter]')
        : 'Nabij cenę na Kasę [Enter]';

      return `
        ${priceStripHtml}
        <div class="ksk-pos-top">
          <div class="ksk-lcd-box ${isCard ? 'is-card' : ''}">
            <span style="font-size:0.70rem;font-weight:800;">${isCard ? 'TERMINAL KARTA' : 'KASA FISKALNA'}</span>
            <span class="ksk-lcd-val">${esc(dane.formatPlnShort(curGr))} zł</span>
          </div>
          <div class="ksk-numpad">
            ${npHtml}
            <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-red" data-np-key="C">C</button>
            ${hasScanner ? `<button type="button" class="ksk-btn ksk-btn-xs ksk-btn-blue" data-pos-act="scan" title="Skanuje wszystkie produkty na tacce">${gfx.renderIconSvg('scan', 13)} SKAN</button>` : ''}
            ${isCard && hasAutoTerm && state.trayItems.length > 0 ? `<button type="button" class="ksk-btn ksk-btn-xs" data-pos-act="copy-sum">AUTO-KWOTA</button>` : ''}
          </div>
          <button type="button" class="ksk-btn ${isCard ? 'ksk-btn-blue' : 'ksk-btn-gold'}" data-pos-act="confirm-charge" ${state.terminalStatus === 'ready' || state.terminalStatus === 'processing' ? 'disabled' : ''}>${esc(enterLabel)}</button>
        </div>
      `;
    }

    // Sekcja 2: Szuflada na 15 nominałów (6 banknotów Banku Mecepy + 9 monet) — Wydawanie reszty lub wypłata zdrapki!
    if (isPayingCash) {
      const isScratch = active.visitType === 'scratch_win';
      const targetOutGr = isScratch ? (active.scratchPrizeGr || 0) : Math.max(0, active.paidTotalGr - active.chargedGr);
      const givenGr = state.changeTray.reduce((s, v) => s + v, 0);

      const notesHtml = dane.BANKNOTES.map((b) => {
        const url = gfx.getBanknoteDataUrl({ valueGr: b.valueGr, isFake: false }, 150, 75);
        return `
          <button type="button" class="ksk-note-slot" data-add-denom="${b.valueGr}" title="LPM: dodaj ${esc(b.label)} do reszty">
            <img src="${url}" alt="${esc(b.label)}" />
            <span>${esc(b.label)}</span>
          </button>
        `;
      }).join('');

      const coinsHtml = dane.COINS.map((c) => `
        <button type="button" class="ksk-coin-slot" data-add-denom="${c.valueGr}" title="LPM: dodaj ${esc(c.label)} do reszty">
          <span class="ksk-coin-disc" style="--c-out:${c.outer};--c-in:${c.inner};--c-rim:${c.rim};">${esc(c.short)}</span>
          <span>${esc(c.label)}</span>
        </button>
      `).join('');

      const infoLeft = isScratch
        ? `<span>Wypłata ze zdrapki: <strong style="color:#fde047;">${esc(dane.formatPln(targetOutGr))}</strong></span>`
        : `<span>Rachunek: <b>${esc(dane.formatPln(active.chargedGr))}</b> · Dał: <b style="color:#86efac;">${esc(dane.formatPln(active.paidTotalGr))}</b>${hasChangeHelper ? ` · Do wydania: <b style="color:#fde047;">${esc(dane.formatPln(targetOutGr))}</b>` : ''}</span>`;

      const hasNoteToInspect = !isScratch && (active.paymentNotes || []).some((n) => !n.isCoin);

      return `
        <div class="ksk-drawer-wrap">
          <div class="ksk-drawer-summary">
            ${infoLeft}
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span>Na tacce reszty: <strong style="color:#38bdf8;font-family:'Space Grotesk',monospace;">${esc(dane.formatPln(givenGr))}</strong></span>
              ${hasNoteToInspect ? `<button type="button" class="ksk-btn ksk-btn-xs" data-pos-act="inspect-note">${gfx.renderIconSvg('search', 12)} Lupa banknotu</button>` : ''}
              <button type="button" class="ksk-btn ksk-btn-xs" data-pos-act="undo-denom" ${state.changeTray.length === 0 ? 'disabled' : ''}>Cofnij</button>
              <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-red" data-pos-act="clear-denom" ${state.changeTray.length === 0 ? 'disabled' : ''}>Wyczyść</button>
              <button type="button" class="ksk-btn ksk-btn-green" data-pos-act="give-change">${isScratch ? 'Wypłać nagrodę [Enter]' : 'Wydaj resztę i zakończ [Enter]'}</button>
            </div>
          </div>
          <div class="ksk-notes-row">${notesHtml}</div>
          <div class="ksk-coins-row">${coinsHtml}</div>
        </div>
      `;
    }

    return '';
  }
  // === KONIEC CZĘŚCI 1/2 — WKLEJ CZĘŚĆ 2/2 BEZPOŚREDNIO PONIŻEJ ===
