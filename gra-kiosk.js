/* ==========================================================================
   MECEPY GRY — Kiosk Mecepy (Symulator Kiosku 2D): Główny Kontroler
   Plik: gra-kiosk.js (v1.1 — Etap 4/5 + 5/5)
   Zmiany v1.1:
     - Brak limitu czasu na klienta (spokojna rozgrywka oparta na dokładności
       i Serii Bezbłędnych Obsług — Combo)
     - Wbudowany skaner kodów od 1. dnia z automatyczną sumą do przepisania
       (plus przycisk PRZEPISZ [Spacja] po zakupie Integracji Skaner->Kasa)
     - Chowanie dolnego doku, gdy terminal czeka na przeciągnięcie do okienka
     - Lampa UV Banku Mecepy w Lupie, rabat -10% w Hurtowni, podgląd banknotu
       w szufladzie, 5 Eventów Dnia i 6 gości specjalnych z premiami
   Rejestracja: GameEngine.register('kiosk', ...)
   Zero emoji · 100% Canvas 2D + SVG
   ========================================================================== */
(function () {
  'use strict';

  const GAME_ID = 'kiosk';
  const STYLE_ID = 'ksk-v1-1-styles';
  const CACHE_VER = '1.1';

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
  // 1. SILNIK AUDIO WEB AUDIO + RADIO PRL (3 STACJE + 14 EFEKTÓW SFX)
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
        noiseBurst(0.14, 0.28, 2800);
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
      playScan() { tone(2350, 0.075, 'square', 0.14); },
      playUv() { tone(520, 0.18, 'sine', 0.14, 0, 880); },
      playStreak() {
        tone(587.33, 0.11, 'triangle', 0.20, 0);
        tone(880.0, 0.16, 'triangle', 0.22, 0.09);
      },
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
  // 2. STYLE CSS KIOSKU v1.1 (POST-PRL ZIELONA STAL + SKANER + LAMPA UV + COMBO)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const oldStyle = document.getElementById('ksk-v1-0-styles');
    if (oldStyle) oldStyle.remove();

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
        width: 375px; max-width: 100%;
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
        align-self: flex-end; width: 325px; max-width: 100%;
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
      .ksk-btn-uv { background: linear-gradient(180deg, #9333ea 0%, #581c87 100%); border-color: #d8b4fe; color: #faf5ff; }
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
      .ksk-rep-box { display: flex; flex-direction: column; gap: 2px; min-width: 122px; }
      .ksk-rep-top { display: flex; align-items: center; justify-content: space-between; font-size: 0.65rem; font-weight: 800; gap: 6px; }
      .ksk-rep-track { height: 5px; border-radius: 3px; background: #1e293b; overflow: hidden; }
      .ksk-rep-fill { height: 100%; transition: width 0.25s ease, background 0.25s ease; }

      .ksk-streak-pill {
        display: inline-flex; align-items: center; gap: 4px;
        padding: 2px 7px; border-radius: 4px;
        background: rgba(250, 204, 21, 0.14); border: 1px solid rgba(250, 204, 21, 0.42);
        font-family: 'Space Grotesk', monospace; font-size: 0.70rem; font-weight: 800; color: #fde047;
      }
      .ksk-event-pill {
        display: inline-flex; align-items: center; gap: 4px;
        padding: 2px 7px; border-radius: 4px; font-size: 0.66rem; font-weight: 800;
        text-transform: uppercase; letter-spacing: 0.05em; border: 1px solid currentColor;
        background: rgba(9, 13, 22, 0.78);
      }

      .ksk-cam-nav { display: inline-flex; align-items: center; gap: 4px; }
      .ksk-day-pill {
        display: inline-flex; align-items: center; gap: 6px;
        padding: 3px 9px; border-radius: 4px;
        background: rgba(230, 184, 92, 0.14); border: 1px solid rgba(230, 184, 92, 0.36);
        font-family: 'Space Grotesk', monospace; font-size: 0.76rem; font-weight: 800; color: #fef08a;
      }

      /* --- DYMEK KLIENTA + CHECKLISTA ZAMÓWIENIA + KONTROLA 18+ (BEZ TIMERA) --- */
      .ksk-client-bar {
        position: absolute; top: 56px; left: 50%; transform: translateX(-50%); z-index: 22;
        width: min(580px, calc(100% - 24px));
        background: linear-gradient(180deg, rgba(15, 23, 28, 0.94) 0%, rgba(9, 14, 18, 0.96) 100%);
        border: 1.5px solid rgba(230, 184, 92, 0.48); border-radius: 7px;
        padding: 8px 12px; display: none; flex-direction: column; gap: 6px;
        box-shadow: 0 14px 34px rgba(0, 0, 0, 0.68);
        backdrop-filter: blur(8px);
      }
      .ksk-client-bar.is-special {
        border-color: #fde047;
        box-shadow: 0 14px 36px rgba(234, 179, 8, 0.25);
      }
      .ksk-cli-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
      .ksk-cli-name { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 0.80rem; font-weight: 800; color: #fef3c7; }
      .ksk-tier-pill { font-size: 0.62rem; font-weight: 800; text-transform: uppercase; padding: 1px 6px; border-radius: 3px; border: 1px solid currentColor; }
      .ksk-special-tag {
        font-size: 0.62rem; font-weight: 800; text-transform: uppercase; padding: 2px 7px; border-radius: 3px;
        background: linear-gradient(90deg, #eab308, #f59e0b); color: #090d16; letter-spacing: 0.05em;
      }
      .ksk-quality-pill {
        font-size: 0.66rem; font-weight: 800; padding: 2px 7px; border-radius: 3px;
        border: 1px solid rgba(74, 222, 128, 0.42); background: rgba(22, 163, 74, 0.16); color: #86efac;
      }
      .ksk-quality-pill.has-err {
        border-color: rgba(248, 113, 113, 0.55); background: rgba(220, 38, 38, 0.18); color: #fca5a5;
      }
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

      /* --- DOLNY INTERAKTYWNY PANEL SKANERA, KASY I SZUFLADY 15 NOMINAŁÓW --- */
      .ksk-pos-dock {
        position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%); z-index: 25;
        width: min(880px, calc(100% - 20px));
        background: linear-gradient(180deg, rgba(16, 23, 28, 0.97) 0%, rgba(8, 12, 16, 0.99) 100%);
        border: 1.5px solid rgba(230, 184, 92, 0.56); border-radius: 8px;
        padding: 9px 12px; display: none; flex-direction: column; gap: 7px;
        box-shadow: 0 20px 52px rgba(0, 0, 0, 0.85);
      }
      .ksk-scanner-bar {
        display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
        padding: 6px 10px; border-radius: 5px;
        background: linear-gradient(90deg, rgba(12, 74, 110, 0.45), rgba(15, 23, 42, 0.82));
        border: 1px solid rgba(56, 189, 248, 0.48);
      }
      .ksk-scanner-sum {
        display: inline-flex; align-items: center; gap: 8px;
        font-family: 'Space Grotesk', monospace; font-size: 0.82rem; color: #bae6fd;
      }
      .ksk-scanner-sum strong {
        font-size: 1.06rem; color: #fef08a; background: rgba(9, 13, 22, 0.78);
        padding: 2px 8px; border-radius: 4px; border: 1px solid rgba(253, 224, 71, 0.45);
      }

      .ksk-pos-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
      .ksk-lcd-box {
        display: flex; align-items: center; gap: 10px; padding: 6px 11px; border-radius: 5px;
        background: #052e16; border: 1.5px solid #22c55e;
        font-family: 'Space Grotesk', monospace; color: #4ade80;
      }
      .ksk-lcd-box.is-card { background: #082f49; border-color: #38bdf8; color: #7dd3fc; }
      .ksk-lcd-val { font-size: 1.22rem; font-weight: 800; min-width: 92px; text-align: right; letter-spacing: 0.04em; }

      .ksk-numpad { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
      .ksk-np-btn {
        min-width: 33px; height: 29px; border-radius: 4px; border: 1px solid rgba(148, 163, 184, 0.30);
        background: #1e293b; color: #f8fafc; font-family: 'Space Grotesk', monospace;
        font-size: 0.82rem; font-weight: 800; cursor: pointer;
      }
      .ksk-np-btn:hover { border-color: #fde047; background: #334155; }

      .ksk-pricelist-strip {
        display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px;
        padding: 4px 8px; border-radius: 4px;
        background: rgba(254, 249, 195, 0.09); border: 1px dashed rgba(253, 224, 71, 0.35);
        font-size: 0.71rem; color: #fef08a;
      }

      /* Szuflada z 6 banknotami Banku Mecepy + 9 monetami + miniatura banknotu klienta */
      .ksk-drawer-wrap { display: flex; flex-direction: column; gap: 6px; }
      .ksk-drawer-summary { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-size: 0.75rem; }
      .ksk-client-note-preview {
        display: inline-flex; align-items: center; gap: 6px; padding: 3px 7px; border-radius: 4px;
        background: rgba(15, 23, 42, 0.92); border: 1.5px solid rgba(253, 224, 71, 0.55);
        cursor: pointer; color: #fef08a; font-size: 0.69rem; font-weight: 800;
        transition: border-color 0.12s ease, transform 0.1s ease;
      }
      .ksk-client-note-preview:hover { border-color: #ffffff; transform: translateY(-1px); }
      .ksk-client-note-preview.has-uv { border-color: #c084fc; color: #e9d5ff; }
      .ksk-client-note-preview img { width: 54px; height: 27px; border-radius: 2px; display: block; }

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

      /* --- OKNA MODALNE (DOWÓD 18+, LUPA + UV, HURTOWNIA, ULEPSZENIA, RAPORT) --- */
      .ksk-modal-bg {
        position: absolute; inset: 0; z-index: 40;
        background: rgba(4, 8, 12, 0.80); backdrop-filter: blur(5px);
        display: flex; align-items: center; justify-content: center; padding: 16px;
      }
      .ksk-modal-card {
        width: 100%; max-width: 650px; max-height: 92%;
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
      .ksk-modal-head h3 { margin: 0; display: inline-flex; align-items: center; gap: 7px; font-family: 'Space Grotesk', sans-serif; font-size: 0.95rem; text-transform: uppercase; letter-spacing: 0.06em; color: #fef08a; }
      .ksk-modal-body { flex: 1; overflow-y: auto; padding: 14px 16px; display: flex; flex-direction: column; gap: 11px; }
      .ksk-modal-foot { padding: 10px 16px; border-top: 1px solid rgba(230, 184, 92, 0.22); background: rgba(6, 10, 12, 0.85); display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
      .ksk-x-btn { background: transparent; border: 0; color: #94a3b8; font-size: 1.25rem; cursor: pointer; line-height: 1; }
      .ksk-x-btn:hover { color: #fff; }

      /* Lampa UV podświetlenie banknotu */
      .ksk-uv-stage {
        position: relative; width: 100%; max-width: 420px; border-radius: 6px; overflow: hidden;
        border: 2px solid #e6b85c; box-shadow: 0 12px 30px rgba(0, 0, 0, 0.72);
      }
      .ksk-uv-stage.is-uv {
        border-color: #c084fc;
        box-shadow: 0 0 28px rgba(168, 85, 247, 0.55), 0 12px 30px rgba(0, 0, 0, 0.75);
      }
      .ksk-uv-stage.is-uv::after {
        content: ''; position: absolute; inset: 0; pointer-events: none;
        background: radial-gradient(circle at 50% 45%, rgba(168, 85, 247, 0.26), rgba(59, 7, 100, 0.34));
        mix-blend-mode: screen;
      }
      .ksk-uv-report {
        width: 100%; padding: 9px 11px; border-radius: 5px; font-size: 0.75rem; line-height: 1.45;
        border: 1.5px solid #c084fc; background: rgba(59, 7, 100, 0.45); color: #f3e8ff;
      }
      .ksk-uv-report.is-alert { border-color: #f87171; background: rgba(127, 29, 29, 0.48); color: #fecaca; }
      .ksk-uv-report.is-ok { border-color: #4ade80; background: rgba(20, 83, 45, 0.45); color: #bbf7d0; }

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
  // 3. GENERATORY WIDOKÓW OKIEN MODALNYCH I PANELU KASY v1.1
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
            Jeśli klient jest niepełnoletni, możesz <strong>odmówić sprzedaży</strong> (+3 Renomy, brak zysku) albo <strong>przymknąć oko i sprzedać</strong> (+35% ceny na skanerze: ${esc(dane.formatPln(bribedGr))}, ale -10 Renomy i ryzyko mandatu w raporcie dnia).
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

  function buildMagnifierModalHtml(noteObj, session, gfx, dane) {
    const imgUrl = gfx.getBanknoteDataUrl(noteObj, 400, 200);
    const spec = dane.BANKNOTE_MAP.get(noteObj.valueGr) || dane.BANKNOTES[0];
    const hasUv = dane.hasUpgrade(session, 'eq_uv_lamp');

    let uvPanelHtml = '';
    if (hasUv) {
      if (noteObj.isFake) {
        uvPanelHtml = `
          <div class="ksk-uv-report is-alert">
            <strong>${esc(noteObj.uvNote || 'DETEKTOR UV: Wykryto fałszywy banknot!')}</strong><br/>
            <span>Odrzucenie podróbki z Lampą UV daje <b>+5 Renomy</b> (+1 ekstra bonus UV).</span>
          </div>
        `;
      } else {
        uvPanelHtml = `
          <div class="ksk-uv-report is-ok">
            <strong>DETEKTOR UV BANKU MECEPY: Banknot autentyczny!</strong><br/>
            <span>Nitka fluorescencyjna, pigment nominału ${esc(spec.label)} i pieczęć Rodu Mecepych poprawne.</span>
          </div>
        `;
      }
    }

    return `
      <div class="ksk-modal-card" style="max-width:530px;">
        <div class="ksk-modal-head">
          <h3>${gfx.renderIconSvg(hasUv ? 'spark' : 'search', 16)} ${hasUv ? 'Lupa + Lampa UV Banku Mecepy' : 'Lupa Banknotu'} (${esc(spec.label)})</h3>
          <button type="button" class="ksk-x-btn" data-mod-act="close">×</button>
        </div>
        <div class="ksk-modal-body" style="align-items:center;">
          <div class="ksk-uv-stage ${hasUv ? 'is-uv' : ''}">
            <img src="${imgUrl}" alt="Powiększony banknot Banku Mecepy" style="width:100%;display:block;" />
          </div>
          ${uvPanelHtml}
          <div style="width:100%;font-size:0.73rem;color:#cbd5e1;background:rgba(15,25,24,0.85);padding:9px 11px;border-radius:5px;border:1px solid rgba(148,163,184,0.2);line-height:1.45;">
            <strong style="color:#fef08a;">Punkty kontrolne Banku Mecepy dla ${esc(spec.label)}:</strong><br/>
            1. Nagłówek u góry: dokładnie <strong>WYDANO PRZEZ BANK MECEPY</strong>.<br/>
            2. Władca w medalionie: <strong>${esc(spec.kingName)}</strong> (z koroną, bez wygłupów).<br/>
            3. Pionowy pasek zabezpieczający po lewej i wyraźny numer seryjny.<br/>
            4. Paleta barw zgodna z nominałem <strong>${esc(spec.label)}</strong>.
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
    const hasDiscount = dane.hasUpgrade(session, 'eq_fast_restock');

    const cards = filtered.map((p) => {
      const stock = Math.max(0, Number(session.stock[p.id]) || 0);
      const packCostGr = dane.getWholesalePackCostGr(session, p);
      const unitBuy = Math.round(packCostGr / Math.max(1, p.packSize));
      const profit = p.priceGr - unitBuy;
      const canBuy = session.moneyGr >= packCostGr && session.deliveries.length < 6;
      const thumb = prodMod.getProductThumbnail(p.id, 48, 48);
      const costHtml = hasDiscount
        ? `<s style="opacity:0.55;margin-right:4px;">${esc(dane.formatPln(p.packCostGr))}</s><b style="color:#4ade80;">${esc(dane.formatPln(packCostGr))}</b>`
        : `<b>${esc(dane.formatPln(packCostGr))}</b>`;

      return `
        <div class="ksk-shop-card">
          <div class="ksk-shop-thumb"><img src="${thumb}" alt="" /></div>
          <div class="ksk-shop-info">
            <strong>${esc(p.name)} ${p.age18 ? '<span style="color:#f87171;">[18+]</span>' : ''}</strong>
            <span>Stan: <b style="color:${stock <= 2 ? '#f87171' : '#86efac'};">${stock} szt.</b> · Detal: ${esc(dane.formatPln(p.priceGr))} (+${esc(dane.formatPln(profit))}/szt.)</span>
            <span>Paczka: ${p.packSize} szt. za ${costHtml}</span>
          </div>
          <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-gold" data-order-prod="${esc(p.id)}" ${canBuy ? '' : 'disabled'}>Zamów</button>
        </div>
      `;
    }).join('');

    const delInfo = session.deliveries.length > 0
      ? `Kartony pod ladą: <strong style="color:#fef08a;">${session.deliveries.length}/6</strong>${hasDiscount ? ' · <span style="color:#4ade80;">Rabat Hurtownika -10% aktywny!</span>' : ''}`
      : `Brak kartonów pod ladą.${hasDiscount ? ' · <span style="color:#4ade80;">Rabat Hurtownika -10% aktywny!</span>' : ''}`;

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
          <span style="font-size:0.73rem;color:#cbd5e1;">${delInfo}</span>
          <div style="display:flex;gap:6px;">
            ${hasDiscount && session.deliveries.length > 0 ? '<button type="button" class="ksk-btn ksk-btn-green" data-mod-act="unpack-all">Rozłóż wszystkie kartony</button>' : ''}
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
      const iconKey = u.icon === 'card' ? 'card'
        : (u.icon === 'scan' ? 'scan'
        : (u.icon === 'spark' ? 'spark'
        : (u.icon === 'truck' ? 'truck'
        : (u.icon === 'box' || u.icon === 'parcel' ? 'box' : 'upgrade'))));
      return `
        <div class="ksk-shop-card ${owned ? 'is-owned' : ''}">
          <div class="ksk-shop-thumb" style="color:${owned ? '#4ade80' : (u.id === 'eq_uv_lamp' ? '#c084fc' : '#fde047')};">${gfx.renderIconSvg(iconKey, 20)}</div>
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

  function buildDayReportModalHtml(session, dane, kli) {
    const st = session.dayStats;
    const rentGr = 2200 + session.upgrades.length * 450;
    const netGr = st.revenueGr + st.tipsGr + st.parcelFeesGr - st.wholesaleSpentGr - st.finesGr - rentGr;
    const repTier = dane.getReputationTier(session.reputation);
    const dayEvt = kli.getDayEventById(session.dayEvent || 'normal');

    return `
      <div class="ksk-modal-card" style="max-width:540px;">
        <div class="ksk-modal-head">
          <h3>Raport Dnia ${session.day} · ${esc(dane.formatDatePl(session.date))}</h3>
          <span class="ksk-event-pill" style="color:${dayEvt.color};">${esc(dayEvt.badge)}</span>
        </div>
        <div class="ksk-modal-body">
          <div class="ksk-report-rows">
            <div class="ksk-report-row"><span>Obsłużeni klienci (Bezbłędne / Odesłani — brak towaru)</span><strong>${st.served} (<span style="color:#4ade80;">${st.perfectServed || 0}</span> / <span style="color:#f59e0b;">${st.dismissedNoStock || 0}</span>)</strong></div>
            <div class="ksk-report-row"><span>Utarg ze sprzedaży</span><strong style="color:#86efac;">+${esc(dane.formatPln(st.revenueGr))}</strong></div>
            <div class="ksk-report-row"><span>Napiwki i premie gości specjalnych</span><strong style="color:#fde047;">+${esc(dane.formatPln(st.tipsGr))}</strong></div>
            <div class="ksk-report-row"><span>Prowizja za Paczki w Kiosku i Zdrapki</span><strong style="color:#7dd3fc;">+${esc(dane.formatPln(st.parcelFeesGr))}</strong></div>
            <div class="ksk-report-row"><span>Zakupy w Hurtowni</span><strong style="color:#fca5a5;">-${esc(dane.formatPln(st.wholesaleSpentGr))}</strong></div>
            ${st.finesGr > 0 ? `<div class="ksk-report-row"><span>Mandaty (18+ / fałszywki)</span><strong style="color:#ef4444;">-${esc(dane.formatPln(st.finesGr))}</strong></div>` : ''}
            <div class="ksk-report-row"><span>Czynsz i prąd na kolejny dzień</span><strong style="color:#fca5a5;">-${esc(dane.formatPln(rentGr))}</strong></div>
            <div class="ksk-report-row is-total"><span>Bilans dnia (Saldo po opłatach: ${esc(dane.formatPln(Math.max(0, session.moneyGr - rentGr)))})</span><span>${netGr >= 0 ? '+' : ''}${esc(dane.formatPln(netGr))}</span></div>
          </div>
          <div class="ksk-row-opt" style="font-size:0.74rem;">
            <span>Renoma: <strong style="color:${repTier.color};">${Math.round(session.reputation)}/100 (${esc(repTier.label)})</strong></span>
            <span>Seria Combo: <strong style="color:#fde047;">×${session.streak || 0}</strong> (rekord ×${session.bestStreak || 0})</span>
          </div>
          <div class="ksk-row-opt" style="font-size:0.73rem;">
            <span>Złapane fałszywki: <b>${st.fakesCaught}</b></span>
            <span>Zatrzymani nieletni 18+: <b>${st.minorsStopped}</b></span>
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

    // KLUCZOWA POPRAWKA v1.1: gdy terminal czeka na przeciągnięcie do okienka,
    // chowamy dolny dok, żeby nic nie zasłaniało fizycznego terminala na blacie!
    if (state.terminalStatus === 'ready' || state.terminalStatus === 'processing') {
      return '';
    }

    const isCard = active.paymentMethod === 'card';
    const isPayingCash = (active.visitType === 'shopping' && active.paymentMethod === 'cash' && active.state === 'paying') || active.visitType === 'scratch_win';
    const hasClientScreen = dane.hasUpgrade(session, 'eq_pricelist');
    const hasAutoSync = dane.hasUpgrade(session, 'eq_scanner');
    const hasChangeHelper = dane.hasUpgrade(session, 'eq_change_helper');
    const hasUv = dane.hasUpgrade(session, 'eq_uv_lamp');
    const scanSumGr = Math.max(0, Number(state.scannerTotalGr) || 0);

    // Rozpisany paragon po zakupie Ekranu dla Klienta (eq_pricelist)
    let priceStripHtml = '';
    if (hasClientScreen && state.trayItems.length > 0 && active.visitType === 'shopping') {
      const chips = state.trayItems.map((it) => {
        const p = window.KioskProdukty ? window.KioskProdukty.getProductById(it.prodId) : dane.PRODUCT_MAP.get(it.prodId);
        return p ? `<span>${esc(p.shortName)}: <b>${esc(dane.formatPln(p.priceGr))}</b></span>` : '';
      }).join(' · ');
      priceStripHtml = `<div class="ksk-pricelist-strip"><div>${chips}</div><span style="color:#4ade80;font-weight:800;">EKRAN KLIENTA (+15% napiwki)</span></div>`;
    }

    // Sekcja 1: Wbudowany Skaner (od 1. dnia!) + Nabijanie kwoty na Kasę / Terminal (Numpad + Enter)
    if (!isPayingCash && active.visitType === 'shopping') {
      const curRaw = state.posInputStr || '0';
      const curGr = dane.parsePlnInputToGr(curRaw);
      const keys = ['7','8','9','4','5','6','1','2','3','0',',','⌫'];
      const npHtml = keys.map((k) => `<button type="button" class="ksk-np-btn" data-np-key="${esc(k)}">${esc(k)}</button>`).join('');

      const enterLabel = isCard ? 'Ustaw na Terminalu [Enter]' : 'Nabij na Kasę [Enter]';
      const bribeBadge = active.minorBribeActive
        ? '<span style="font-size:0.68rem;font-weight:800;color:#fca5a5;background:rgba(153,27,27,0.45);padding:2px 6px;border-radius:3px;">+35% DYSKRECJA 18+</span>'
        : '';

      return `
        <div class="ksk-scanner-bar">
          <div class="ksk-scanner-sum">
            ${gfx.renderIconSvg('scan', 15)}
            <span>SUMA ZE SKANERA:</span>
            <strong>${esc(dane.formatPln(scanSumGr))}</strong>
            ${bribeBadge}
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            ${hasAutoSync
              ? `<button type="button" class="ksk-btn ksk-btn-xs ksk-btn-blue" data-pos-act="sync-scanner" ${scanSumGr <= 0 ? 'disabled' : ''}>${gfx.renderIconSvg('scan', 12)} PRZEPISZ [Spacja]</button>`
              : '<span style="font-size:0.70rem;color:#94a3b8;">Przepisz kwotę na kasę (Numpad) i zatwierdź Enter</span>'
            }
          </div>
        </div>
        ${priceStripHtml}
        <div class="ksk-pos-top">
          <div class="ksk-lcd-box ${isCard ? 'is-card' : ''}">
            <span style="font-size:0.69rem;font-weight:800;">${isCard ? 'TERMINAL KARTA' : 'KASA FISKALNA'}</span>
            <span class="ksk-lcd-val">${esc(dane.formatPlnShort(curGr))} zł</span>
          </div>
          <div class="ksk-numpad">
            ${npHtml}
            <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-red" data-np-key="C">C</button>
          </div>
          <button type="button" class="ksk-btn ${isCard ? 'ksk-btn-blue' : 'ksk-btn-gold'}" data-pos-act="confirm-charge">${esc(enterLabel)}</button>
        </div>
      `;
    }

    // Sekcja 2: Szuflada na 15 nominałów (6 banknotów Banku Mecepy + 9 monet) + podgląd banknotu klienta!
    if (isPayingCash) {
      const isScratch = active.visitType === 'scratch_win';
      const targetOutGr = isScratch ? (active.scratchPrizeGr || 0) : Math.max(0, active.paidTotalGr - active.chargedGr);
      const givenGr = state.changeTray.reduce((s, v) => s + v, 0);

      const notesHtml = dane.BANKNOTES.map((b) => {
        const url = gfx.getBanknoteDataUrl({ valueGr: b.valueGr, isFake: false }, 150, 75);
        return `
          <button type="button" class="ksk-note-slot" data-add-denom="${b.valueGr}" title="LPM: dodaj ${esc(b.label)} · PPM: cofnij">
            <img src="${url}" alt="${esc(b.label)}" />
            <span>${esc(b.label)}</span>
          </button>
        `;
      }).join('');

      const coinsHtml = dane.COINS.map((c) => `
        <button type="button" class="ksk-coin-slot" data-add-denom="${c.valueGr}" title="LPM: dodaj ${esc(c.label)} · PPM: cofnij">
          <span class="ksk-coin-disc" style="--c-out:${c.outer};--c-in:${c.inner};--c-rim:${c.rim};">${esc(c.short)}</span>
          <span>${esc(c.label)}</span>
        </button>
      `).join('');

      const infoLeft = isScratch
        ? `<span>Wypłata ze zdrapki: <strong style="color:#fde047;">${esc(dane.formatPln(targetOutGr))}</strong></span>`
        : `<span>Rachunek: <b>${esc(dane.formatPln(active.chargedGr))}</b> · Dał: <b style="color:#86efac;">${esc(dane.formatPln(active.paidTotalGr))}</b>${hasChangeHelper ? ` · Do wydania: <b style="color:#fde047;">${esc(dane.formatPln(targetOutGr))}</b>` : ''}</span>`;

      const firstNote = !isScratch ? (active.paymentNotes || []).find((n) => !n.isCoin) : null;
      const notePreviewHtml = firstNote
        ? `<button type="button" class="ksk-client-note-preview ${hasUv ? 'has-uv' : ''}" data-pos-act="inspect-note" title="Kliknij, aby zbadać banknot klienta pod lupą${hasUv ? ' i Lampą UV' : ''}">
             <img src="${gfx.getBanknoteDataUrl(firstNote, 120, 60)}" alt="Banknot klienta" />
             <span>${hasUv ? 'Lupa + UV' : 'Lupa banknotu'}</span>
           </button>`
        : '';

      return `
        <div class="ksk-drawer-wrap">
          <div class="ksk-drawer-summary">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              ${infoLeft}
              ${notePreviewHtml}
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span>Reszta: <strong style="color:#38bdf8;font-family:'Space Grotesk',monospace;">${esc(dane.formatPln(givenGr))}</strong></span>
              <button type="button" class="ksk-btn ksk-btn-xs" data-pos-act="undo-denom" ${state.changeTray.length === 0 ? 'disabled' : ''}>Cofnij</button>
              <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-red" data-pos-act="clear-denom" ${state.changeTray.length === 0 ? 'disabled' : ''}>Wyczyść</button>
              <button type="button" class="ksk-btn ksk-btn-green" data-pos-act="give-change">${isScratch ? 'Wypłać nagrodę [Enter]' : 'Wydaj resztę [Enter]'}</button>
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
   // =========================================================================
  // 4. GŁÓWNY KONTROLER ROZGRYWKI KIOSKU MECEPY v1.1
  // =========================================================================
  function createController(ctx, initialSavedData) {
    const dane = window.KioskDane;
    const kli = window.KioskKlienci;
    const prodMod = window.KioskProdukty;
    const gfx = window.KioskGrafika;

    injectStyles();

    const shell = document.createElement('div');
    shell.className = 'ksk-shell';
    ctx.board.innerHTML = '';
    ctx.board.appendChild(shell);

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.style.display = 'none';
    shell.appendChild(fileInput);

    let destroyed = false;
    let screen = 'menu'; // 'menu' | 'play'
    let settings = dane.loadSettings();
    let session = dane.createSession();

    const audio = createKioskAudio(() => (ctx.sound ? ctx.sound.isEnabled() : true));
    audio.setVolume(settings.masterVolume);
    audio.setRadioEnabled(settings.radioEnabled);
    audio.setStation(settings.radioStation || 0);

    const unlockAudio = () => audio.unlock();
    ctx.on(shell, 'pointerdown', unlockAudio);
    ctx.on(document, 'keydown', unlockAudio);

    const state = {
      cameraX: 1200,
      targetCamX: 1200,
      edgePanDir: 0,
      queue: [],
      activeClient: null,
      spawnTimer: 1.2,
      trayItems: [],
      scannerTotalGr: 0,
      scanFlashTimer: 0,
      dragging: null,
      hoverProductId: null,
      hoverZone: null,
      radioOn: settings.radioEnabled,
      radioStation: settings.radioStation || 0,
      registerFocused: false,
      registerDisplay: '0,00',
      drawerOpen: false,
      posInputStr: '',
      changeTray: [],
      terminalStatus: 'idle', // 'idle' | 'ready' | 'processing' | 'approved' | 'declined'
      terminalDisplay: '0,00',
      terminalProcessTimer: 0,
      modalType: null, // null | 'id' | 'magnifier' | 'shop' | 'upgrades' | 'report' | 'settings'
      modalData: null,
      shopTab: 'all',
      upgTab: 'towar'
    };

    const keysDown = new Set();
    let pointerScreen = { x: 0, y: 0, inside: false };
    let canvasApi = null;
    let loop = null;
    let resizeObs = null;
    let elapsedTime = 0;
    let uiSyncAcc = 0;
    let autosaveAcc = 0;

    let menuScrimEl = null;
    let hudTopEl = null;
    let clientBarEl = null;
    let posDockEl = null;
    let modalBgEl = null;

    // -----------------------------------------------------------------------
    // 4A. POMOCNICY RENOMY, SKANERA, SERII COMBO I MODALI
    // -----------------------------------------------------------------------
    function applyReputation(delta) {
      session.reputation = dane.clamp((Number(session.reputation) || 50) + delta, 0, 100);
      syncHudTop();
    }

    function recordMistake(client, repDelta = 0, breakStreak = true) {
      if (client) client.mistakes = (client.mistakes || 0) + 1;
      if (breakStreak && (session.streak || 0) > 0) {
        session.streak = 0;
      }
      if (repDelta) applyReputation(repDelta);
      syncHudTop();
      syncClientBar();
    }

    function recalcScannerTotal() {
      let sumGr = 0;
      for (let i = 0; i < state.trayItems.length; i++) {
        const it = state.trayItems[i];
        if (it.kind === 'product') {
          const p = prodMod.getProductById(it.prodId);
          if (p) sumGr += p.priceGr;
        }
      }
      if (state.activeClient && state.activeClient.minorBribeActive) {
        sumGr = Math.round(sumGr * 1.35);
      }
      state.scannerTotalGr = sumGr;
      return sumGr;
    }

    function returnTrayItemsToStock() {
      for (let i = 0; i < state.trayItems.length; i++) {
        const it = state.trayItems[i];
        if (it.kind === 'product' && it.prodId) {
          session.stock[it.prodId] = (session.stock[it.prodId] || 0) + 1;
        }
      }
      state.trayItems = [];
      state.scannerTotalGr = 0;
    }

    function resetPosState() {
      state.posInputStr = '';
      state.registerDisplay = '0,00';
      state.terminalDisplay = '0,00';
      state.terminalStatus = 'idle';
      state.terminalProcessTimer = 0;
      state.drawerOpen = false;
      state.changeTray = [];
      state.registerFocused = false;
      state.scannerTotalGr = 0;
    }

    function setPosInputFromString(str) {
      state.posInputStr = str;
      const gr = dane.parsePlnInputToGr(str);
      const formatted = dane.formatPlnShort(gr);
      state.registerDisplay = formatted;
      if (state.activeClient && state.activeClient.paymentMethod === 'card' && state.terminalStatus !== 'processing') {
        state.terminalDisplay = formatted;
      }
      syncPosDock();
    }

    function appendPosKey(key) {
      if (!state.activeClient || state.activeClient.visitType !== 'shopping') return;
      if (state.activeClient.state === 'paying' || state.terminalStatus === 'ready' || state.terminalStatus === 'processing') return;

      audio.playKey();
      let cur = state.posInputStr || '';
      if (key === 'C') {
        setPosInputFromString('');
        return;
      }
      if (key === '⌫') {
        setPosInputFromString(cur.slice(0, -1));
        return;
      }
      if (key === ',' || key === '.') {
        if (cur.indexOf(',') >= 0) return;
        setPosInputFromString((cur || '0') + ',');
        return;
      }
      if (/^[0-9]$/.test(key)) {
        const commaIdx = cur.indexOf(',');
        if (commaIdx >= 0 && cur.length - commaIdx - 1 >= 2) return;
        if (cur.length >= 7) return;
        if (cur === '0' && key === '0') return;
        if (cur === '0' && key !== '0') cur = '';
        setPosInputFromString(cur + key);
      }
    }

    function syncScannerToPos() {
      if (!state.activeClient || state.activeClient.visitType !== 'shopping') return;
      if (!dane.hasUpgrade(session, 'eq_scanner')) {
        ctx.toast('Kup ulepszenie „Integracja Skaner → Kasa”, aby przepisywać sumę jednym klikiem!', 'info');
        return;
      }
      const sumGr = recalcScannerTotal();
      if (sumGr <= 0) return;
      audio.playScan();
      state.scanFlashTimer = 1.0;
      setPosInputFromString(dane.formatPlnShort(sumGr));
    }

    function closeModal() {
      state.modalType = null;
      state.modalData = null;
      if (modalBgEl) {
        modalBgEl.style.display = 'none';
        modalBgEl.innerHTML = '';
      }
    }

    function openModal(type, data = null) {
      state.modalType = type;
      state.modalData = data;
      renderModal();
    }

    function buildSettingsModalHtml() {
      const volPct = Math.round(settings.masterVolume * 100);
      const st = audio.getStation();
      const qOpts = [
        { id: 'low', label: 'Niska' },
        { id: 'medium', label: 'Średnia' },
        { id: 'ultra', label: 'Ultra HD' }
      ];
      return `
        <div class="ksk-modal-card" style="max-width:520px;">
          <div class="ksk-modal-head">
            <h3>${gfx.renderIconSvg('gear', 16)} Ustawienia i Zapis Kiosku</h3>
            <button type="button" class="ksk-x-btn" data-mod-act="close">×</button>
          </div>
          <div class="ksk-modal-body">
            <div class="ksk-row-opt">
              <span>Jakość grafiki</span>
              <div style="display:flex;gap:4px;">
                ${qOpts.map((q) => `<button type="button" class="ksk-btn ksk-btn-xs ${settings.graphicsQuality === q.id ? 'is-active' : ''}" data-set-qual="${q.id}">${q.label}</button>`).join('')}
              </div>
            </div>
            <div class="ksk-row-opt">
              <span>Głośność (<strong data-vol-lbl>${volPct}%</strong>)</span>
              <input type="range" min="0" max="100" step="5" value="${volPct}" data-set-vol="1" style="width:150px;" />
            </div>
            <div class="ksk-row-opt">
              <span>Radio PRL: <strong style="color:#fde047;">${esc(st.name)}</strong></span>
              <div style="display:flex;gap:5px;">
                <button type="button" class="ksk-btn ksk-btn-xs ${settings.radioEnabled ? 'ksk-btn-green' : ''}" data-mod-act="toggle-radio">${settings.radioEnabled ? 'WŁ' : 'WYŁ'}</button>
                <button type="button" class="ksk-btn ksk-btn-xs" data-mod-act="next-station">Zmień falę</button>
              </div>
            </div>
            <div class="ksk-row-opt">
              <span>Auto-obrót przy przeciąganiu (Edge Panning)</span>
              <button type="button" class="ksk-btn ksk-btn-xs ${settings.edgePanning ? 'ksk-btn-green' : ''}" data-toggle-set="edgePanning">${settings.edgePanning ? 'WŁ' : 'WYŁ'}</button>
            </div>
            <div class="ksk-row-opt">
              <span>Cenówki na półkach</span>
              <button type="button" class="ksk-btn ksk-btn-xs ${settings.showPriceTags ? 'ksk-btn-green' : ''}" data-toggle-set="showPriceTags">${settings.showPriceTags ? 'WŁ' : 'WYŁ'}</button>
            </div>
            <div class="ksk-row-opt" style="flex-direction:column;align-items:flex-start;gap:4px;font-size:0.73rem;color:#cbd5e1;">
              <strong style="color:#fde047;">Skróty klawiszowe:</strong>
              <span><b>A / D</b> (lub strzałki) — płynny obrót · <b>Q / W / E</b> — Lewo / Okienko / Prawo</span>
              <span><b>Numpad 0–9, przecinek, Backspace, Enter</b> — obsługa kasy i terminala</span>
              <span><b>Spacja</b> — przepisz ze skanera (po zakupie Integracji) · <b>I</b> — dowód 18+ · <b>M</b> — radio</span>
            </div>
          </div>
          <div class="ksk-modal-foot">
            <div style="display:flex;gap:6px;">
              ${screen === 'play' ? `<button type="button" class="ksk-btn ksk-btn-xs" data-mod-act="export-json">${gfx.renderIconSvg('save', 13)} Zapisz .json</button>` : ''}
              <button type="button" class="ksk-btn ksk-btn-xs" data-mod-act="import-json">${gfx.renderIconSvg('upload', 13)} Wczytaj .json</button>
              ${screen === 'play' ? '<button type="button" class="ksk-btn ksk-btn-xs ksk-btn-red" data-mod-act="to-menu">Menu główne</button>' : ''}
            </div>
            <button type="button" class="ksk-btn ksk-btn-gold" data-mod-act="close">Gotowe</button>
          </div>
        </div>
      `;
    }

    function renderModal() {
      if (!modalBgEl) return;
      if (!state.modalType) {
        modalBgEl.style.display = 'none';
        modalBgEl.innerHTML = '';
        return;
      }

      let html = '';
      if (state.modalType === 'id' && state.activeClient) {
        html = buildIdCardModalHtml(session, state.activeClient, kli, dane);
      } else if (state.modalType === 'magnifier' && state.modalData) {
        html = buildMagnifierModalHtml(state.modalData, session, gfx, dane);
      } else if (state.modalType === 'shop') {
        html = buildWholesaleModalHtml(session, state.shopTab, dane, prodMod, gfx);
      } else if (state.modalType === 'upgrades') {
        html = buildUpgradesModalHtml(session, state.upgTab, dane, gfx);
      } else if (state.modalType === 'report') {
        html = buildDayReportModalHtml(session, dane, kli);
      } else if (state.modalType === 'settings') {
        html = buildSettingsModalHtml();
      }

      if (!html) {
        closeModal();
        return;
      }
      modalBgEl.innerHTML = html;
      modalBgEl.style.display = 'flex';

      const volSlider = modalBgEl.querySelector('[data-set-vol]');
      if (volSlider) {
        volSlider.addEventListener('input', (e) => {
          const pct = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
          settings = dane.saveSettings({ masterVolume: pct / 100 });
          audio.setVolume(settings.masterVolume);
          const lbl = modalBgEl.querySelector('[data-vol-lbl]');
          if (lbl) lbl.textContent = `${pct}%`;
        });
      }
    }

    // -----------------------------------------------------------------------
    // 4B. LOGIKA OBSŁUGI KLIENTÓW (BEZ TIMERA, JAKOŚĆ + SERIE COMBO)
    // -----------------------------------------------------------------------
    function isBasketComplete(client) {
      if (!client || client.visitType !== 'shopping') return false;
      return client.basket.every((b) => (b.givenQty || 0) >= b.qty);
    }

    function spawnNextActiveClient() {
      if (state.activeClient || session.phase !== 'open' || session.shutterJammed) return;
      if (session.dayTimeSec >= session.dayDurationSec) {
        finishCurrentDay();
        return;
      }

      let nextCli = state.queue.shift();
      if (!nextCli) nextCli = kli.generateClient(session);
      state.activeClient = nextCli;
      resetPosState();
      state.trayItems = [];
      audio.playDoorBell();

      if (nextCli.specialBadge) {
        ctx.toast(`Gość specjalny przy okienku: ${nextCli.fullName} (${nextCli.specialBadge})!`, 'info');
      }

      if (nextCli.visitType === 'scratch_win') {
        state.drawerOpen = true;
      }

      syncClientBar();
      syncPosDock();
      syncHudTop();
    }

    function makeClientLeave(mood, speech) {
      const cli = state.activeClient;
      if (!cli) return;
      cli.mood = mood || 'neutral';
      if (speech) cli.currentSpeech = speech;
      cli.state = 'leaving';
      cli.leaveProgress = 0;
      cli.handState = 'idle';
      resetPosState();
      syncClientBar();
      syncPosDock();
    }

    function completeShoppingTransaction(overpaidChangeLossGr = 0) {
      const cli = state.activeClient;
      if (!cli) return;

      const repTier = dane.getReputationTier(session.reputation);
      const dayEvt = kli.getDayEventById(session.dayEvent || 'normal');
      const hasLed = dane.hasUpgrade(session, 'eq_led_sign');
      const hasClientScreen = dane.hasUpgrade(session, 'eq_pricelist');

      const passedFake = cli.paymentMethod === 'cash' && cli.hasFakeNote;
      const illegalMinor = cli.hasAge18Item && !cli.isAdult;
      const isClean = (cli.mistakes || 0) === 0 && !passedFake && !illegalMinor;

      let earnedGr = cli.chargedGr - overpaidChangeLossGr;
      let tipGr = 0;

      if (isClean) {
        session.streak = (session.streak || 0) + 1;
        session.bestStreak = Math.max(session.bestStreak || 0, session.streak);
        session.dayStats.perfectServed = (session.dayStats.perfectServed || 0) + 1;

        const streakInfo = dane.getStreakBonusInfo(session.streak);
        tipGr = Math.round(
          cli.tipBaseGr *
          repTier.tipMult *
          streakInfo.tipMult *
          (dayEvt.tipEventMult || 1.0) *
          (hasLed ? 1.20 : 1.0) *
          (hasClientScreen ? 1.15 : 1.0)
        );

        applyReputation(2);
        if (session.streak > 0 && session.streak % 3 === 0) {
          applyReputation(2);
          audio.playStreak();
          ctx.toast(`SERIA ×${session.streak}! Bonus +2 Renomy i +${streakInfo.tipBoostPct}% do napiwków!`, 'ok');
        }
      } else {
        session.streak = 0;
      }

      // Bonus za czystą szybę (co 2. obsłużony klient)
      if ((session.windowDirt || 0) < 0.15) {
        session.cleanWindowBonusTick = (session.cleanWindowBonusTick || 0) + 1;
        if (session.cleanWindowBonusTick % 2 === 0) {
          applyReputation(1);
        }
      }

      // Niewykryta fałszywka z Banku Mecepy
      if (passedFake) {
        const fakeNote = (cli.paymentNotes || []).find((n) => n.isFake);
        const fakeLoss = fakeNote ? fakeNote.valueGr : 2000;
        earnedGr -= fakeLoss;
        session.dayStats.fakesMissed += 1;
        applyReputation(-4);
        audio.playError();
        ctx.toast(`UWAGA: Przyjąłeś FAŁSZYWY banknot (${dane.formatPln(fakeLoss)})! ${fakeNote && fakeNote.defectHint ? fakeNote.defectHint : ''}`, 'error');
      }

      // Sprzedaż 18+ nieletniemu
      if (illegalMinor) {
        session.dayStats.minorsServed += 1;
        applyReputation(-10);
        if (cli.minorBribeActive) {
          ctx.toast('Sprzedano 18+ nieletniemu za dopłatą! (-10 Renomy, ryzyko mandatu)', 'warn');
        } else {
          ctx.toast('BŁĄD 18+: Sprzedałeś towar 18+ nieletniemu! (-10 Renomy)', 'error');
        }
      }

      session.moneyGr = Math.max(0, session.moneyGr + earnedGr + tipGr);
      session.dayStats.served += 1;
      session.dayStats.revenueGr += Math.max(0, cli.chargedGr);
      session.dayStats.tipsGr += tipGr;
      session.totalStats.served += 1;
      session.totalStats.revenueGr += Math.max(0, cli.chargedGr);

      if (typeof cli.onServedHook === 'function') {
        try { cli.onServedHook(session, { applyRep: applyReputation, toast: ctx.toast }); } catch (_e) {}
      }

      state.trayItems = [];
      state.scannerTotalGr = 0;
      audio.playCashBell();
      const tipTxt = tipGr > 0 ? ` + ${dane.formatPln(tipGr)} napiwku` : '';
      ctx.toast(`Obsłużono: ${dane.formatPln(cli.chargedGr)}${tipTxt}`, 'ok');

      makeClientLeave('happy', tipGr > 0 ? 'Wzorowa obsługa, dziękuję! Zostawiam napiwek!' : 'Dzięki wielkie, do widzenia!');
      syncHudTop();
      updateConsoleScore();
    }

    function confirmCharge() {
      const cli = state.activeClient;
      if (!cli || cli.visitType !== 'shopping' || cli.state === 'leaving' || cli.state === 'paying') return;

      if (!isBasketComplete(cli)) {
        audio.playError();
        ctx.toast('Najpierw połóż na tacce wszystkie zamówione produkty!', 'warn');
        return;
      }

      const chargedGr = dane.parsePlnInputToGr(state.posInputStr);
      const ev = dane.evaluateChargedPrice(cli.totalActualGr, chargedGr, cli.minorBribeActive);

      if (!ev.accepted) {
        recordMistake(cli, ev.repDelta || 0, Boolean(ev.breaksStreak));
        cli.currentSpeech = ev.remark;
        cli.talkTimer = 1.8;
        audio.playError();
        ctx.toast(ev.remark, 'warn');
        syncClientBar();
        return;
      }

      cli.chargedGr = chargedGr;
      if (ev.status === 'slight_over') {
        session.dayStats.overchargeCount += 1;
        recordMistake(cli, ev.repDelta, true);
        ctx.toast(`Zaokrąglono cenę w górę! Klient zapłaci, ale Renoma ${ev.repDelta} pkt i zeruje Serię.`, 'warn');
      } else if (ev.repDelta) {
        applyReputation(ev.repDelta);
      }

      state.targetCamX = 1200;

      if (cli.paymentMethod === 'card') {
        cli.state = 'charging';
        state.terminalStatus = 'ready';
        state.terminalDisplay = dane.formatPlnShort(chargedGr);
        cli.currentSpeech = `${ev.remark} Poproszę terminal — zbliżę kartę!`;
        cli.talkTimer = 1.6;
        audio.playKey();
        ctx.toast('Chwyć terminal po prawej i przeciągnij go do klienta w okienku!', 'info');
      } else {
        if (cli.paidTotalGr < chargedGr) {
          const rebuilt = kli.buildCashPayment(chargedGr, cli.tier, cli.hasFakeNote, session.day);
          cli.paymentNotes = rebuilt.notes;
          cli.paidTotalGr = rebuilt.paidGr;
          cli.hasFakeNote = rebuilt.hasFake;
        }
        cli.expectedChangeGr = Math.max(0, cli.paidTotalGr - chargedGr);
        cli.state = 'paying';
        state.drawerOpen = true;
        state.changeTray = [];
        cli.currentSpeech = `${ev.remark} Proszę, daję ${dane.formatPln(cli.paidTotalGr)}.`;
        cli.talkTimer = 1.6;
        audio.playCashBell();
      }

      syncClientBar();
      syncPosDock();
      syncHudTop();
    }

    function confirmGiveChange() {
      const cli = state.activeClient;
      if (!cli || cli.state === 'leaving') return;

      const givenGr = state.changeTray.reduce((s, v) => s + v, 0);

      // Wypłata nagrody za wygraną Zdrapkę
      if (cli.visitType === 'scratch_win') {
        const prize = cli.scratchPrizeGr || 0;
        if (givenGr < prize) {
          recordMistake(cli, -2, true);
          cli.currentSpeech = `Wygrałem ${dane.formatPln(prize)}, a tu jest tylko ${dane.formatPln(givenGr)}!`;
          cli.talkTimer = 1.6;
          audio.playError();
          syncClientBar();
          return;
        }
        const overpay = givenGr - prize;
        const commissionGr = 250;
        session.moneyGr = Math.max(0, session.moneyGr + commissionGr - overpay);
        session.dayStats.parcelFeesGr += commissionGr;
        session.dayStats.scratchPayoutsGr += prize;
        session.dayStats.served += 1;
        session.totalStats.served += 1;
        if ((cli.mistakes || 0) === 0) {
          session.streak = (session.streak || 0) + 1;
          session.bestStreak = Math.max(session.bestStreak || 0, session.streak);
          session.dayStats.perfectServed = (session.dayStats.perfectServed || 0) + 1;
        }
        applyReputation(2);
        audio.playCashBell();
        ctx.toast(`Wypłacono zdrapkę ${dane.formatPln(prize)} (+${dane.formatPln(commissionGr)} prowizji${overpay > 0 ? `, nadpłata -${dane.formatPln(overpay)}` : ''})!`, 'ok');
        makeClientLeave('happy', 'Ale fart! Dzięki za szybką wypłatę!');
        syncHudTop();
        updateConsoleScore();
        return;
      }

      // Wydanie reszty po zakupach gotówką
      if (cli.state !== 'paying' || cli.paymentMethod !== 'cash') return;
      const expected = Math.max(0, cli.paidTotalGr - cli.chargedGr);
      const ev = dane.evaluateChange(expected, givenGr, cli.strictChange);

      if (!ev.ok) {
        recordMistake(cli, ev.repDelta || -3, Boolean(ev.breaksStreak));
        cli.currentSpeech = ev.remark;
        cli.talkTimer = 1.8;
        audio.playError();
        ctx.toast(ev.remark, 'warn');
        syncClientBar();
        return;
      }

      if (ev.repDelta) applyReputation(ev.repDelta);
      completeShoppingTransaction(ev.lossGr || 0);
    }

    function finishCurrentDay() {
      if (session.phase === 'report') return;
      session.phase = 'report';
      state.queue = [];
      state.dragging = null;
      resetPosState();

      if (session.dayStats.minorsServed > 0) {
        let fines = 0;
        for (let i = 0; i < session.dayStats.minorsServed; i++) {
          if (Math.random() < 0.45) fines += 15000;
        }
        if (fines > 0) {
          session.dayStats.finesGr += fines;
          session.moneyGr = Math.max(0, session.moneyGr - fines);
          ctx.toast(`KONTROLA 18+: Mandat ${dane.formatPln(fines)} za sprzedaż nieletnim!`, 'error');
        }
      }

      dane.saveAutosave(session);
      audio.playWin();
      ctx.fx.confetti({ count: 40 });
      syncClientBar();
      syncPosDock();
      openModal('report');
    }

    function updateConsoleScore() {
      const score = Math.round(session.moneyGr / 100) + session.totalStats.served * 15 + session.totalStats.fakesCaught * 25;
      ctx.setScore(score);
      ctx.setMoves(session.totalStats.served);
    }

    // -----------------------------------------------------------------------
    // 4C. SYNCHRONIZACJA HUD, DYMKA KLIENTA I PANELU KASY
    // -----------------------------------------------------------------------
    function syncHudTop() {
      if (!hudTopEl) return;
      const repTier = dane.getReputationTier(session.reputation);
      const dayEvt = kli.getDayEventById(session.dayEvent || 'normal');
      const moneyEl = hudTopEl.querySelector('[data-hud="money"]');
      const repLblEl = hudTopEl.querySelector('[data-hud="rep-lbl"]');
      const repFillEl = hudTopEl.querySelector('[data-hud="rep-fill"]');
      const streakEl = hudTopEl.querySelector('[data-hud="streak"]');
      const evtEl = hudTopEl.querySelector('[data-hud="event"]');
      const dayEl = hudTopEl.querySelector('[data-hud="day"]');
      const qEl = hudTopEl.querySelector('[data-hud="queue"]');

      if (moneyEl) moneyEl.textContent = dane.formatPln(session.moneyGr);
      if (repLblEl) {
        repLblEl.textContent = `${Math.round(session.reputation)} · ${repTier.label}`;
        repLblEl.style.color = repTier.color;
      }
      if (repFillEl) {
        repFillEl.style.width = `${Math.round(session.reputation)}%`;
        repFillEl.style.background = repTier.color;
      }
      if (streakEl) {
        const s = session.streak || 0;
        streakEl.style.display = s > 0 ? 'inline-flex' : 'none';
        streakEl.textContent = `Combo ×${s}`;
      }
      if (evtEl) {
        evtEl.style.display = dayEvt.id !== 'normal' ? 'inline-flex' : 'none';
        evtEl.style.color = dayEvt.color;
        evtEl.textContent = dayEvt.badge;
        evtEl.title = `${dayEvt.name}: ${dayEvt.desc}`;
      }
      if (dayEl) {
        dayEl.textContent = `Dzień ${session.day} · ${formatDayClock(session.dayTimeSec, session.dayDurationSec)}`;
      }
      if (qEl) {
        const totalWaiting = state.queue.length + (state.activeClient ? 1 : 0);
        qEl.textContent = `Kolejka: ${totalWaiting}`;
      }

      const activeZone = state.targetCamX < 800 ? 'left' : (state.targetCamX > 1600 ? 'right' : 'center');
      hudTopEl.querySelectorAll('[data-cam-zone]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.camZone === activeZone);
      });
    }

    function syncClientBar() {
      if (!clientBarEl) return;
      const cli = state.activeClient;
      if (!cli || session.phase !== 'open') {
        clientBarEl.style.display = 'none';
        return;
      }
      clientBarEl.style.display = 'flex';
      clientBarEl.classList.toggle('is-special', Boolean(cli.specialBadge));

      let chipsHtml = '';
      if (cli.visitType === 'shopping') {
        chipsHtml = cli.basket.map((b) => {
          const p = prodMod.getProductById(b.prodId);
          const done = (b.givenQty || 0) >= b.qty;
          return `<span class="ksk-item-chip ${done ? 'is-done' : ''} ${p && p.age18 ? 'is-18' : ''}">${esc(p ? p.name : b.prodId)} (${b.givenQty || 0}/${b.qty})${p && p.age18 ? ' <b>18+</b>' : ''}</span>`;
        }).join('');
      } else if (cli.visitType === 'parcel') {
        chipsHtml = `<span class="ksk-item-chip" style="border-color:#fde047;color:#fef08a;">Paczka w Kiosku · Kod: <b>${esc(cli.parcelCode)}</b> (po lewej pod ladą [Q])</span>`;
      } else if (cli.visitType === 'scratch_win') {
        chipsHtml = `<span class="ksk-item-chip" style="border-color:#4ade80;color:#bbf7d0;">Wypłata Zdrapki: <b>${esc(dane.formatPln(cli.scratchPrizeGr))}</b></span>`;
      }

      const payTag = cli.visitType === 'shopping'
        ? `<span class="ksk-tier-pill" style="color:${cli.paymentMethod === 'card' ? '#38bdf8' : '#4ade80'};">${cli.paymentMethod === 'card' ? 'KARTA' : 'GOTÓWKA'}</span>`
        : '';

      const specialTag = cli.specialBadge
        ? `<span class="ksk-special-tag">${esc(cli.specialBadge)}</span>`
        : '';

      const m = cli.mistakes || 0;
      const qualityHtml = `<span class="ksk-quality-pill ${m > 0 ? 'has-err' : ''}">${m > 0 ? `Błędy: ${m}` : 'Bezbłędnie'}</span>`;

      const idBtnHtml = cli.hasAge18Item && cli.state !== 'leaving'
        ? `<button type="button" class="ksk-btn ksk-btn-xs ${cli.askedForId ? 'is-active' : 'ksk-btn-red'}" data-cli-act="ask-id">${gfx.renderIconSvg('idcard', 13)} ${cli.askedForId ? 'Dowód [I]' : 'Poproś o dowód [I]'}</button>`
        : '';

      const dismissBtnHtml = cli.state !== 'leaving' && state.terminalStatus !== 'processing'
        ? '<button type="button" class="ksk-btn ksk-btn-xs" data-cli-act="no-stock" title="Odeślij klienta jeśli nie masz towaru (-2 Renomy)">Brak produktu</button>'
        : '';

      clientBarEl.innerHTML = `
        <div class="ksk-cli-head">
          <div class="ksk-cli-name">
            <span>${esc(cli.fullName)}</span>
            ${specialTag}
            <span class="ksk-tier-pill" style="color:${cli.tierColor};">Poz.${cli.tier} ${esc(cli.tierLabel)}</span>
            ${payTag}
          </div>
          ${qualityHtml}
        </div>
        <div class="ksk-cli-speech">„${esc(cli.currentSpeech)}”</div>
        <div class="ksk-cli-actions">
          <div class="ksk-cli-items">${chipsHtml}</div>
          <div style="display:flex;gap:5px;align-items:center;">
            ${idBtnHtml}
            ${dismissBtnHtml}
          </div>
        </div>
      `;
    }

    function syncPosDock() {
      if (!posDockEl) return;
      const cli = state.activeClient;
      const shouldShow = Boolean(
        screen === 'play' &&
        session.phase === 'open' &&
        cli &&
        cli.state !== 'leaving' &&
        state.terminalStatus !== 'ready' &&
        state.terminalStatus !== 'processing' &&
        (
          cli.visitType === 'scratch_win' ||
          cli.state === 'charging' ||
          cli.state === 'paying' ||
          (cli.visitType === 'shopping' && (state.trayItems.length > 0 || state.registerFocused))
        )
      );

      if (!shouldShow) {
        posDockEl.style.display = 'none';
        return;
      }

      const html = buildPosDockHtml(session, state, dane, gfx);
      if (!html) {
        posDockEl.style.display = 'none';
        return;
      }
      posDockEl.innerHTML = html;
      posDockEl.style.display = 'flex';
    }

    // -----------------------------------------------------------------------
    // 4D. OBSŁUGA MYSZY, DRAG & DROP I INTERAKCJI W KIOSKU (CANVAS)
    // -----------------------------------------------------------------------
    function getWorldPoint(e) {
      if (!canvasApi) return { x: 1200, y: 330, sx: 0, sy: 0 };
      const r = canvasApi.canvas.getBoundingClientRect();
      const sx = (e.clientX - r.left) * (canvasApi.width / Math.max(1, r.width));
      const sy = (e.clientY - r.top) * (canvasApi.height / Math.max(1, r.height));
      const wp = gfx.screenToWorld(sx, sy, canvasApi.width, canvasApi.height, state.cameraX);
      return { x: wp.x, y: wp.y, sx, sy };
    }

    function updateHoverState(wx, wy) {
      state.hoverProductId = null;
      state.hoverZone = null;

      if (hitRect(wx, wy, gfx.LAYOUT.registerRect)) state.hoverZone = 'register';
      else if (hitRect(wx, wy, gfx.LAYOUT.terminalRect)) state.hoverZone = 'terminal';
      else if (hitRect(wx, wy, gfx.LAYOUT.scannerRect)) state.hoverZone = 'scanner';
      else if (dane.hasUpgrade(session, 'eq_uv_lamp') && hitRect(wx, wy, gfx.UV_LAMP_RECT)) state.hoverZone = 'uv_lamp';
      else if (hitRect(wx, wy, gfx.LAYOUT.notebookRect)) state.hoverZone = 'notebook';
      else if (hitRect(wx, wy, gfx.LAYOUT.radioRect)) state.hoverZone = 'radio';
      else if (hitRect(wx, wy, gfx.LAYOUT.clothRect)) state.hoverZone = 'cloth';

      const products = prodMod.getAllProducts();
      for (let i = 0; i < products.length; i++) {
        const p = products[i];
        if (!dane.isProductUnlocked(session, p.id)) continue;
        const r = gfx.resolveProductSlotRect(p);
        if (hitRect(wx, wy, r)) {
          state.hoverProductId = p.id;
          break;
        }
      }

      if (canvasApi && canvasApi.canvas) {
        let cur = 'default';
        if (state.dragging) cur = 'grabbing';
        else if (state.hoverProductId || state.hoverZone) cur = 'pointer';
        canvasApi.canvas.style.cursor = cur;
      }
    }

    function openClientNoteMagnifier() {
      if (!state.activeClient || state.activeClient.state !== 'paying' || state.activeClient.paymentMethod !== 'cash') return false;
      const firstNote = (state.activeClient.paymentNotes || []).find((n) => !n.isCoin);
      if (!firstNote) return false;
      if (dane.hasUpgrade(session, 'eq_uv_lamp')) audio.playUv();
      else audio.playBill();
      openModal('magnifier', firstNote);
      return true;
    }

    function bindCanvasEvents(canvas) {
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      canvas.addEventListener('pointerdown', (e) => {
        if (screen !== 'play' || state.modalType || session.phase !== 'open') return;
        if (e.button !== 0) return;
        const pt = getWorldPoint(e);
        pointerScreen = { x: pt.sx, y: pt.sy, inside: true };

        // 1. Zacięta roleta na okienku
        if (session.shutterJammed && (hitRect(pt.x, pt.y, gfx.LAYOUT.shutterHandle) || hitRect(pt.x, pt.y, gfx.LAYOUT.windowRect))) {
          session.shutterJammed = false;
          audio.playShutter();
          ctx.toast('Roleta podniesiona — okienko otwarte!', 'ok');
          return;
        }

        // 2. Zeszyt Hurtowni na ladzie
        if (hitRect(pt.x, pt.y, gfx.LAYOUT.notebookRect)) {
          audio.playClick();
          openModal('shop');
          return;
        }

        // 3. Stare Radio PRL
        if (hitRect(pt.x, pt.y, gfx.LAYOUT.radioRect)) {
          if (!settings.radioEnabled) {
            settings = dane.saveSettings({ radioEnabled: true });
            audio.setRadioEnabled(true);
            state.radioOn = true;
            ctx.toast(`Radio WŁ: ${audio.getStation().name}`, 'info');
          } else {
            const nextIdx = ((settings.radioStation || 0) + 1) % RADIO_STATIONS.length;
            settings = dane.saveSettings({ radioStation: nextIdx });
            state.radioStation = nextIdx;
            const st = audio.setStation(nextIdx);
            ctx.toast(`Radio: ${st.name} (${st.desc})`, 'info');
          }
          return;
        }

        // 4. Szmatka na haczyku (czyszczenie szyby)
        if (hitRect(pt.x, pt.y, gfx.LAYOUT.clothRect)) {
          if ((session.windowDirt || 0) <= 0.03) {
            ctx.toast('Szyba w okienku jest już idealnie czysta!', 'info');
          } else {
            session.windowDirt = Math.max(0, (session.windowDirt || 0) - 0.45);
            audio.playWipe();
            if (session.windowDirt <= 0.03) {
              applyReputation(2);
              ctx.toast('Szyba lśni jak nowa! (+2 Renomy)', 'ok');
            } else {
              ctx.toast('Przetarto szybę — kliknij jeszcze raz, by doczyścić!', 'info');
            }
          }
          return;
        }

        // 5. Kartony z dostawą pod ladą
        const dels = session.deliveries || [];
        for (let i = 0; i < dels.length; i++) {
          const br = gfx.getDeliveryBoxRect(i);
          if (hitRect(pt.x, pt.y, br)) {
            const amt = (e.shiftKey || dane.hasUpgrade(session, 'eq_fast_restock')) ? dels[i].count : 1;
            const res = dane.unpackDeliveryBox(session, dels[i].id, amt);
            if (res.ok) {
              const prod = prodMod.getProductById(res.prodId);
              audio.playDrop();
              ctx.toast(`Wyłożono na półkę: +${res.added}× ${prod ? prod.name : res.prodId}${res.finished ? ' (karton pusty)' : ''}`, 'ok');
            }
            return;
          }
        }

        // 6. Banknot na tacce albo Lampa UV na blacie -> LUPA (+ UV)!
        if (hitRect(pt.x, pt.y, gfx.LAYOUT.trayRect) && openClientNoteMagnifier()) {
          return;
        }
        if (dane.hasUpgrade(session, 'eq_uv_lamp') && hitRect(pt.x, pt.y, gfx.UV_LAMP_RECT)) {
          if (!openClientNoteMagnifier()) {
            audio.playUv();
            ctx.toast('Lampa UV gotowa — użyj jej, gdy klient położy banknot Banku Mecepy!', 'info');
          }
          return;
        }

        // 7. Wbudowany skaner kodów
        if (hitRect(pt.x, pt.y, gfx.LAYOUT.scannerRect)) {
          if (dane.hasUpgrade(session, 'eq_scanner')) {
            syncScannerToPos();
          } else {
            audio.playScan();
            state.scanFlashTimer = 1.0;
            const sumGr = recalcScannerTotal();
            ctx.toast(`Skaner: ${dane.formatPln(sumGr)} (przepisz na kasę lub kup Integrację Skaner → Kasa)`, 'info');
          }
          return;
        }

        // 8. Kasa fiskalna POS-99
        if (hitRect(pt.x, pt.y, gfx.LAYOUT.registerRect)) {
          audio.playKey();
          state.registerFocused = !state.registerFocused;
          syncPosDock();
          return;
        }

        // 9. Przenośny Terminal (chwyć i przeciągnij do klienta, gdy status === 'ready'!)
        if (hitRect(pt.x, pt.y, gfx.LAYOUT.terminalRect)) {
          if (state.terminalStatus === 'ready') {
            audio.playPickup();
            state.dragging = { kind: 'terminal', worldX: pt.x, worldY: pt.y, prevX: pt.x, vx: 0 };
            return;
          }
          audio.playKey();
          state.registerFocused = true;
          syncPosDock();
          return;
        }

        // 10. Chwytanie Paczki w Kiosku z regału pod ladą po lewej
        const parcels = (session.parcels || []).filter((p) => !p.pickedUp);
        for (let i = 0; i < parcels.length; i++) {
          const pr = gfx.getParcelSlotRect(i);
          if (hitRect(pt.x, pt.y, pr)) {
            audio.playPickup();
            state.dragging = {
              kind: 'parcel',
              parcelId: parcels[i].id,
              code: parcels[i].code,
              color: parcels[i].color,
              worldX: pt.x,
              worldY: pt.y,
              prevX: pt.x,
              vx: 0
            };
            return;
          }
        }

        // 11. Chwytanie produktu z dowolnej półki (Drag & Drop!)
        const products = prodMod.getAllProducts();
        for (let i = 0; i < products.length; i++) {
          const prod = products[i];
          if (!dane.isProductUnlocked(session, prod.id)) continue;
          const r = gfx.resolveProductSlotRect(prod);
          if (hitRect(pt.x, pt.y, r)) {
            const stock = Math.max(0, Number(session.stock[prod.id]) || 0);
            if (stock <= 0) {
              audio.playError();
              ctx.toast(`Brak towaru: ${prod.name}. Zamów w Hurtowni!`, 'warn');
              return;
            }
            session.stock[prod.id] = stock - 1;
            audio.playPickup();
            state.dragging = {
              kind: 'product',
              prodId: prod.id,
              worldX: pt.x,
              worldY: pt.y,
              prevX: pt.x,
              vx: 0
            };
            return;
          }
        }
      });

      canvas.addEventListener('pointermove', (e) => {
        if (screen !== 'play') return;
        const pt = getWorldPoint(e);
        pointerScreen = { x: pt.sx, y: pt.sy, inside: true };

        if (state.dragging) {
          state.dragging.vx = (pt.x - (state.dragging.prevX || pt.x)) * 60;
          state.dragging.prevX = pt.x;
          state.dragging.worldX = pt.x;
          state.dragging.worldY = pt.y;
        } else {
          updateHoverState(pt.x, pt.y);
        }
      });

      canvas.addEventListener('pointerleave', () => {
        pointerScreen.inside = false;
        state.edgePanDir = 0;
      });

      const finishDrag = (e) => {
        if (!state.dragging) return;
        const drag = state.dragging;
        state.dragging = null;
        state.edgePanDir = 0;

        const pt = e ? getWorldPoint(e) : { x: drag.worldX, y: drag.worldY };
        const cli = state.activeClient;

        const dropTrayArea = {
          x: gfx.LAYOUT.trayRect.x - 45,
          y: gfx.LAYOUT.windowRect.y + 115,
          w: gfx.LAYOUT.trayRect.w + 90,
          h: gfx.LAYOUT.trayRect.h + 185
        };

        if (drag.kind === 'terminal') {
          if (cli && cli.paymentMethod === 'card' && state.terminalStatus === 'ready' && hitRect(pt.x, pt.y, gfx.LAYOUT.windowRect)) {
            state.terminalStatus = 'processing';
            state.terminalProcessTimer = dane.hasUpgrade(session, 'eq_fast_terminal') ? 0.65 : 1.35;
            cli.handState = 'holding_card';
            cli.currentSpeech = 'Już przykładam kartę...';
            audio.playClick();
            syncClientBar();
            syncPosDock();
          } else {
            audio.playDrop();
          }
          return;
        }

        if (drag.kind === 'parcel') {
          if (cli && cli.visitType === 'parcel' && cli.state !== 'leaving' && hitRect(pt.x, pt.y, dropTrayArea)) {
            if (drag.parcelId === cli.parcelId) {
              const pObj = session.parcels.find((x) => x.id === drag.parcelId);
              if (pObj) pObj.pickedUp = true;
              const feeGr = dane.hasUpgrade(session, 'eq_parcels_pro') ? 650 : 350;
              session.moneyGr += feeGr;
              session.dayStats.parcelFeesGr += feeGr;
              session.dayStats.served += 1;
              session.totalStats.served += 1;
              session.totalStats.parcelsGiven += 1;
              if ((cli.mistakes || 0) === 0) {
                session.streak = (session.streak || 0) + 1;
                session.bestStreak = Math.max(session.bestStreak || 0, session.streak);
                session.dayStats.perfectServed = (session.dayStats.perfectServed || 0) + 1;
              }
              applyReputation(2);
              audio.playCashBell();
              ctx.toast(`Wydano Paczkę ${drag.code}! Prowizja +${dane.formatPln(feeGr)}`, 'ok');
              makeClientLeave('happy', 'Dzięki! Świetnie, że macie tu odbiór paczek!');
              syncHudTop();
              updateConsoleScore();
            } else {
              recordMistake(cli, -1, true);
              cli.currentSpeech = `Hej, to zły numer! Mój kod odbioru to ${cli.parcelCode}!`;
              cli.talkTimer = 1.8;
              audio.playError();
              ctx.toast(`Zła paczka! Klient podał kod ${cli.parcelCode}.`, 'warn');
              syncClientBar();
            }
          } else {
            audio.playDrop();
          }
          return;
        }

        if (drag.kind === 'product') {
          if (cli && cli.visitType === 'shopping' && (cli.state === 'entering' || cli.state === 'ordering') && hitRect(pt.x, pt.y, dropTrayArea)) {
            const needItem = cli.basket.find((b) => b.prodId === drag.prodId && (b.givenQty || 0) < b.qty);
            if (needItem) {
              needItem.givenQty = (needItem.givenQty || 0) + 1;
              state.trayItems.push({ kind: 'product', prodId: drag.prodId });
              recalcScannerTotal();
              state.scanFlashTimer = 1.0;
              audio.playScan();

              if (isBasketComplete(cli)) {
                cli.state = 'charging';
                cli.currentSpeech = cli.paymentMethod === 'card'
                  ? 'Wszystko zeskanowane! Przepisz sumę na terminal, zapłacę kartą.'
                  : 'To wszystko! Przepisz sumę ze skanera na kasę.';
                cli.talkTimer = 1.6;
                state.targetCamX = 1200;
              }
              syncClientBar();
              syncPosDock();
              return;
            }
            session.stock[drag.prodId] = (session.stock[drag.prodId] || 0) + 1;
            const p = prodMod.getProductById(drag.prodId);
            recordMistake(cli, -1, true);
            cli.currentSpeech = `Nie, ${p ? p.name : 'tego'} nie zamawiałem!`;
            cli.talkTimer = 1.4;
            audio.playError();
            syncClientBar();
            return;
          }

          session.stock[drag.prodId] = (session.stock[drag.prodId] || 0) + 1;
          audio.playDrop();
        }
      };

      ctx.on(window, 'pointerup', finishDrag);
    }

    // -----------------------------------------------------------------------
    // 4E. EKRAN MENU GŁÓWNEGO ORAZ BUDOWA UI ROZGRYWKI
    // -----------------------------------------------------------------------
    function buildShellDom() {
      shell.innerHTML = '';
      shell.appendChild(fileInput);

      const canvasWrap = document.createElement('div');
      canvasWrap.className = 'ksk-canvas-wrap';
      shell.appendChild(canvasWrap);

      const rect = shell.getBoundingClientRect();
      const w = Math.max(480, Math.round(rect.width || 960));
      const h = Math.max(420, Math.round(rect.height || 620));
      canvasApi = ctx.canvas.create(canvasWrap, { width: w, height: h, radius: '0px', alpha: false });
      bindCanvasEvents(canvasApi.canvas);

      if (typeof ResizeObserver === 'function') {
        resizeObs = new ResizeObserver(() => {
          if (!canvasApi || !shell.isConnected) return;
          const r = shell.getBoundingClientRect();
          const nw = Math.max(320, Math.round(r.width));
          const nh = Math.max(320, Math.round(r.height));
          if (nw !== canvasApi.width || nh !== canvasApi.height) {
            canvasApi.resize(nw, nh);
          }
        });
        resizeObs.observe(shell);
      }

      hudTopEl = document.createElement('div');
      hudTopEl.className = 'ksk-hud-top';
      hudTopEl.style.display = 'none';
      hudTopEl.innerHTML = `
        <div class="ksk-island">
          <span class="ksk-money-box">${gfx.renderIconSvg('cash', 15)}<span data-hud="money">165,00 zł</span></span>
          <div class="ksk-rep-box" title="Dynamiczna Renoma wpływa na szybkość kolejki i napiwki">
            <div class="ksk-rep-top">
              <span>RENOMA</span>
              <span data-hud="rep-lbl" style="color:#22c55e;">52 · Solidny kiosk</span>
            </div>
            <div class="ksk-rep-track"><div class="ksk-rep-fill" data-hud="rep-fill" style="width:52%;background:#22c55e;"></div></div>
          </div>
          <span class="ksk-streak-pill" data-hud="streak" style="display:none;" title="Seria bezbłędnych obsług (+10% napiwków za poziom, do +40%)">Combo ×0</span>
        </div>

        <div class="ksk-island">
          <div class="ksk-cam-nav">
            <button type="button" class="ksk-btn ksk-btn-xs" data-cam-zone="left" title="Lewe skrzydło: Prasa, Zdrapki i Paczki [Q]">${gfx.renderIconSvg('left', 12)} Prasa [Q]</button>
            <button type="button" class="ksk-btn ksk-btn-xs is-active" data-cam-zone="center" title="Centrum: Okienko, Tytoń 18+ i Kasa [W]">Okienko [W]</button>
            <button type="button" class="ksk-btn ksk-btn-xs" data-cam-zone="right" title="Prawe skrzydło: Lodówka, Małpki 18+ i Kawa [E]">Lodówka [E] ${gfx.renderIconSvg('right', 12)}</button>
          </div>
          <span class="ksk-day-pill">${gfx.renderIconSvg('clock', 13)}<span data-hud="day">Dzień 1 · 07:00</span></span>
          <span class="ksk-event-pill" data-hud="event" style="display:none;">EVENT</span>
          <span style="font-size:0.71rem;color:#cbd5e1;font-weight:700;" data-hud="queue">Kolejka: 0</span>
        </div>

        <div class="ksk-island">
          <button type="button" class="ksk-btn ksk-btn-xs" data-hud-act="shop" title="Zamów towar z Hurtowni">${gfx.renderIconSvg('truck', 13)} Hurtownia</button>
          <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-gold" data-hud-act="upgrades" title="Odblokuj półki, licencje i sprzęt">${gfx.renderIconSvg('upgrade', 13)} Ulepszenia</button>
          <button type="button" class="ksk-btn ksk-btn-xs" data-hud-act="settings" title="Ustawienia, Radio i Zapis [Esc]">${gfx.renderIconSvg('gear', 14)}</button>
        </div>
      `;
      shell.appendChild(hudTopEl);

      clientBarEl = document.createElement('div');
      clientBarEl.className = 'ksk-client-bar';
      shell.appendChild(clientBarEl);

      posDockEl = document.createElement('div');
      posDockEl.className = 'ksk-pos-dock';
      shell.appendChild(posDockEl);

      menuScrimEl = document.createElement('div');
      menuScrimEl.className = 'ksk-menu-scrim';
      shell.appendChild(menuScrimEl);

      modalBgEl = document.createElement('div');
      modalBgEl.className = 'ksk-modal-bg';
      modalBgEl.style.display = 'none';
      shell.appendChild(modalBgEl);

      bindUiEvents();
    }

    function renderMainMenu() {
      screen = 'menu';
      closeModal();
      hudTopEl.style.display = 'none';
      clientBarEl.style.display = 'none';
      posDockEl.style.display = 'none';
      menuScrimEl.style.display = 'flex';
      audio.setPaused(false);

      const auto = dane.getAutosaveSummary();
      const rec = dane.loadRecords();

      menuScrimEl.innerHTML = `
        <div class="ksk-menu-left">
          <div>
            <span class="ksk-brand-tag">MECEPY GRY · SYMULATOR 2D · v1.1</span>
            <h1 class="ksk-title">Kiosk Mecepy</h1>
            <p class="ksk-subtitle">Spokojny symulator kiosku w klimacie PRL (bez timera na klienta!). Skaner sam liczy sumę od 1. dnia — podawaj towar, przepisuj ceny na kasę/terminal, sprawdzaj dowody 18+ i wyłapuj fałszywki Banku Mecepy.</p>
          </div>
          <nav class="ksk-menu-nav">
            ${auto ? `<button type="button" class="ksk-menu-btn is-primary" data-menu-act="continue"><strong>Kontynuuj zmianę</strong><span>Dzień ${auto.day} · Kasa: ${esc(dane.formatPln(auto.moneyGr))} · Renoma: ${Math.round(auto.reputation)}/100</span></button>` : ''}
            <button type="button" class="ksk-menu-btn ${!auto ? 'is-primary' : ''}" data-menu-act="new"><strong>Otwórz nowy kiosk</strong><span>Start: 165,00 zł · Wbudowany skaner · 6 gości specjalnych</span></button>
            <button type="button" class="ksk-menu-btn" data-menu-act="import"><strong>Wczytaj zapis .json</strong><span>Importuj wcześniej wyeksportowany stan kiosku</span></button>
            <button type="button" class="ksk-menu-btn" data-menu-act="settings"><strong>Ustawienia i Radio PRL</strong><span>Jakość grafiki, głośność, stacje FM i skróty klawiszowe</span></button>
          </nav>
          <div style="font-size:0.71rem;color:rgba(203,213,225,0.68);">
            Waluta: <strong style="color:#fde047;">Bank Mecepy</strong> · Sterowanie: Mysz + <strong>Q/W/E</strong> + <strong>Numpad & Enter</strong>
          </div>
        </div>
        <aside class="ksk-menu-card">
          <div style="font-family:'Space Grotesk',sans-serif;font-size:0.80rem;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#fef08a;border-bottom:1px solid rgba(230,184,92,0.24);padding-bottom:6px;">
            Księga Rekordów Kiosku
          </div>
          <div class="ksk-menu-card-grid">
            <div class="ksk-stat-pill"><span>Najdalszy dzień</span><strong>Dzień ${rec.bestDay}</strong></div>
            <div class="ksk-stat-pill"><span>Rekord kasy</span><strong>${esc(dane.formatPln(rec.bestMoneyGr))}</strong></div>
            <div class="ksk-stat-pill"><span>Najdłuższa seria</span><strong>Combo ×${rec.bestStreak || 0}</strong></div>
            <div class="ksk-stat-pill"><span>Złapane fałszywki</span><strong>${rec.totalFakesCaught}</strong></div>
          </div>
          <div style="font-size:0.71rem;color:#cbd5e1;line-height:1.4;">
            <strong style="color:#4ade80;">Nowość v1.1:</strong> Klienci nie mają limitu czasu! Buduj Serię Bezbłędnych Obsług (Combo) i wyłapuj gości specjalnych z premiami.
          </div>
        </aside>
      `;
    }

    function startPlaySession(loadedSession) {
      session = loadedSession || dane.createSession();
      screen = 'play';
      closeModal();
      menuScrimEl.style.display = 'none';
      hudTopEl.style.display = 'flex';

      state.cameraX = 1200;
      state.targetCamX = 1200;
      state.queue = [kli.generateClient(session)];
      state.activeClient = null;
      state.spawnTimer = 0.8;
      state.trayItems = [];
      state.dragging = null;
      resetPosState();

      syncHudTop();
      syncClientBar();
      syncPosDock();
      updateConsoleScore();
      audio.unlock();

      const dayEvt = kli.getDayEventById(session.dayEvent || 'normal');
      if (dayEvt.id !== 'normal') {
        ctx.toast(`Dzień ${session.day} — ${dayEvt.name}: ${dayEvt.desc}`, 'info');
      } else {
        ctx.toast(`Otwarto Kiosk Mecepy — Dzień ${session.day}!`, 'ok');
      }
    }

    function bindUiEvents() {
      menuScrimEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-menu-act]');
        if (!btn) return;
        const act = btn.dataset.menuAct;
        audio.playClick();
        if (act === 'new') startPlaySession(dane.createSession());
        else if (act === 'continue') {
          const r = dane.loadAutosave();
          if (r.ok) startPlaySession(r.session);
          else ctx.toast(r.reason, 'warn');
        } else if (act === 'import') fileInput.click();
        else if (act === 'settings') openModal('settings');
      });

      hudTopEl.addEventListener('click', (e) => {
        const camBtn = e.target.closest('[data-cam-zone]');
        if (camBtn) {
          audio.playClick();
          const z = camBtn.dataset.camZone;
          state.targetCamX = z === 'left' ? 380 : (z === 'right' ? 2020 : 1200);
          syncHudTop();
          return;
        }
        const actBtn = e.target.closest('[data-hud-act]');
        if (!actBtn) return;
        audio.playClick();
        const act = actBtn.dataset.hudAct;
        if (act === 'shop') openModal('shop');
        else if (act === 'upgrades') openModal('upgrades');
        else if (act === 'settings') openModal('settings');
      });

      clientBarEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-cli-act]');
        if (!btn || !state.activeClient) return;
        const act = btn.dataset.cliAct;
        if (act === 'ask-id') {
          state.activeClient.askedForId = true;
          state.activeClient.idCardShown = true;
          audio.playBill();
          openModal('id');
        } else if (act === 'no-stock') {
          returnTrayItemsToStock();
          session.dayStats.dismissedNoStock = (session.dayStats.dismissedNoStock || 0) + 1;
          session.streak = 0;
          applyReputation(-2);
          audio.playError();
          ctx.toast('Odesłano klienta — brak produktu (-2 Renomy, zeruje Serię).', 'warn');
          makeClientLeave('annoyed', 'Szkoda, że nie ma... Wpadnę kiedy indziej.');
        }
      });

      posDockEl.addEventListener('click', (e) => {
        const npBtn = e.target.closest('[data-np-key]');
        if (npBtn) {
          appendPosKey(npBtn.dataset.npKey);
          return;
        }
        const denomBtn = e.target.closest('[data-add-denom]');
        if (denomBtn) {
          const val = parseInt(denomBtn.dataset.addDenom, 10) || 0;
          if (val > 0) {
            state.changeTray.push(val);
            if (val >= 1000) audio.playBill();
            else audio.playCoin();
            syncPosDock();
          }
          return;
        }
        const posBtn = e.target.closest('[data-pos-act]');
        if (!posBtn) return;
        const act = posBtn.dataset.posAct;
        if (act === 'confirm-charge') confirmCharge();
        else if (act === 'give-change') confirmGiveChange();
        else if (act === 'sync-scanner') syncScannerToPos();
        else if (act === 'undo-denom') {
          if (state.changeTray.length > 0) {
            state.changeTray.pop();
            audio.playClick();
            syncPosDock();
          }
        } else if (act === 'clear-denom') {
          state.changeTray = [];
          audio.playClick();
          syncPosDock();
        } else if (act === 'inspect-note') {
          openClientNoteMagnifier();
        }
      });

      posDockEl.addEventListener('contextmenu', (e) => {
        if (e.target.closest('[data-add-denom]') && state.changeTray.length > 0) {
          e.preventDefault();
          state.changeTray.pop();
          audio.playClick();
          syncPosDock();
        }
      });

      modalBgEl.addEventListener('click', (e) => {
        if (e.target === modalBgEl && state.modalType !== 'report') {
          closeModal();
          return;
        }

        const shopTab = e.target.closest('[data-shop-tab]');
        if (shopTab) {
          state.shopTab = shopTab.dataset.shopTab;
          audio.playClick();
          renderModal();
          return;
        }
        const upgTab = e.target.closest('[data-upg-tab]');
        if (upgTab) {
          state.upgTab = upgTab.dataset.upgTab;
          audio.playClick();
          renderModal();
          return;
        }
        const orderBtn = e.target.closest('[data-order-prod]');
        if (orderBtn) {
          const r = dane.orderWholesalePack(session, orderBtn.dataset.orderProd);
          if (r.ok) {
            audio.playCashBell();
            ctx.toast(`Zamówiono karton: ${r.product.packSize}× ${r.product.name} (${dane.formatPln(r.costGr)})`, 'ok');
            syncHudTop();
            renderModal();
          } else {
            audio.playError();
            ctx.toast(r.reason, 'warn');
          }
          return;
        }
        const buyUpgBtn = e.target.closest('[data-buy-upg]');
        if (buyUpgBtn) {
          const r = dane.buyUpgrade(session, buyUpgBtn.dataset.buyUpg);
          if (r.ok) {
            audio.playWin();
            ctx.toast(`Kupiono ulepszenie: ${r.upgrade.name}!`, 'ok');
            syncHudTop();
            syncPosDock();
            renderModal();
          } else {
            audio.playError();
            ctx.toast(r.reason, 'warn');
          }
          return;
        }
        const qualBtn = e.target.closest('[data-set-qual]');
        if (qualBtn) {
          settings = dane.saveSettings({ graphicsQuality: qualBtn.dataset.setQual });
          audio.playClick();
          renderModal();
          return;
        }
        const togSet = e.target.closest('[data-toggle-set]');
        if (togSet) {
          const k = togSet.dataset.toggleSet;
          settings = dane.saveSettings({ [k]: !settings[k] });
          audio.playClick();
          renderModal();
          return;
        }

        const actBtn = e.target.closest('[data-mod-act]');
        if (!actBtn) return;
        const act = actBtn.dataset.modAct;

        if (act === 'close') {
          if (state.modalType !== 'report') closeModal();
        } else if (act === 'id-refuse' && state.activeClient) {
          const cli = state.activeClient;
          closeModal();
          returnTrayItemsToStock();
          if (!cli.isAdult) {
            session.dayStats.minorsStopped += 1;
            session.totalStats.minorsStopped += 1;
            applyReputation(3);
            audio.playWin();
            if (typeof cli.onRefused18Hook === 'function') {
              try { cli.onRefused18Hook(session, { applyRep: applyReputation, toast: ctx.toast }); } catch (_e) {}
            } else {
              ctx.toast('Słuszna odmowa 18+! Nieletni zatrzymany (+3 Renomy).', 'ok');
            }
            makeClientLeave('nervous', 'Eee, no dobra, spróbuję gdzie indziej...');
            syncHudTop();
          } else {
            recordMistake(cli, -6, true);
            audio.playError();
            ctx.toast('Błąd! Ten klient jest pełnoletni (-6 Renomy).', 'error');
            makeClientLeave('angry', 'Przecież mam ukończone 18 lat! Spójrz na datę!');
          }
        } else if (act === 'id-sell-risk' && state.activeClient) {
          const cli = state.activeClient;
          closeModal();
          if (!cli.isAdult) {
            cli.minorBribeActive = true;
            recalcScannerTotal();
            cli.currentSpeech = 'Dzięki szefie! Dorzucam +35% za dyskrecję, tylko cicho!';
            cli.talkTimer = 1.8;
            audio.playKey();
            ctx.toast(`Przymknięto oko! Skaner zaktualizowany (+35%): ${dane.formatPln(Math.round(cli.totalActualGr * 1.35))}`, 'warn');
            syncClientBar();
            syncPosDock();
          }
        } else if (act === 'id-accept') {
          closeModal();
          audio.playClick();
        } else if (act === 'reject-fake' && state.activeClient) {
          const cli = state.activeClient;
          closeModal();
          if (cli.hasFakeNote) {
            const hasUv = dane.hasUpgrade(session, 'eq_uv_lamp');
            const repBonus = hasUv ? 5 : 4;
            session.dayStats.fakesCaught += 1;
            session.totalStats.fakesCaught += 1;
            applyReputation(repBonus);
            audio.playWin();
            const cleanPay = kli.buildCashPayment(cli.chargedGr, cli.tier, false, session.day);
            cli.paymentNotes = cleanPay.notes;
            cli.paidTotalGr = cleanPay.paidGr;
            cli.hasFakeNote = false;
            cli.fakeChecked = true;
            cli.expectedChangeGr = Math.max(0, cli.paidTotalGr - cli.chargedGr);
            cli.currentSpeech = `O rany, faktycznie podróbka! Przepraszam, daję prawdziwe ${dane.formatPln(cli.paidTotalGr)}.`;
            cli.talkTimer = 2.0;
            if (typeof cli.onFakeCaughtHook === 'function') {
              try { cli.onFakeCaughtHook(session, { applyRep: applyReputation, toast: ctx.toast }); } catch (_e) {}
            } else {
              ctx.toast(`Złapałeś fałszywkę Banku Mecepy! (+${repBonus} Renomy${hasUv ? ' z bonusem UV' : ''})`, 'ok');
            }
            syncClientBar();
            syncPosDock();
            syncHudTop();
          } else {
            recordMistake(cli, -5, true);
            cli.currentSpeech = 'Jak to fałszywy?! Prosto z bankomatu Banku Mecepy!';
            cli.talkTimer = 1.8;
            audio.playError();
            ctx.toast('Błąd! Ten banknot jest w 100% prawdziwy (-5 Renomy).', 'error');
            syncClientBar();
          }
        } else if (act === 'accept-note') {
          closeModal();
          audio.playClick();
        } else if (act === 'unpack-all') {
          let totalAdded = 0;
          while (session.deliveries.length > 0) {
            const box = session.deliveries[0];
            const res = dane.unpackDeliveryBox(session, box.id, box.count);
            if (res.ok) totalAdded += res.added;
            else break;
          }
          audio.playDrop();
          ctx.toast(`Rozłożono wszystkie kartony (+${totalAdded} szt. na półki)!`, 'ok');
          renderModal();
        } else if (act === 'open-shop') {
          openModal('shop');
        } else if (act === 'open-upg') {
          openModal('upgrades');
        } else if (act === 'next-day') {
          const { rentGr, dayEvent } = dane.startNextDay(session);
          closeModal();
          state.queue = [kli.generateClient(session)];
          state.activeClient = null;
          state.spawnTimer = 1.0;
          resetPosState();
          syncHudTop();
          syncClientBar();
          syncPosDock();
          audio.playDoorBell();
          const evtObj = kli.getDayEventById(dayEvent || 'normal');
          if (evtObj.id !== 'normal') {
            ctx.toast(`Dzień ${session.day} (${evtObj.name})! Czynsz: -${dane.formatPln(rentGr)}`, 'info');
          } else {
            ctx.toast(`Dzień ${session.day} rozpoczęty! (Czynsz: -${dane.formatPln(rentGr)})`, 'ok');
          }
        } else if (act === 'toggle-radio') {
          const nextOn = !settings.radioEnabled;
          settings = dane.saveSettings({ radioEnabled: nextOn });
          state.radioOn = nextOn;
          audio.setRadioEnabled(nextOn);
          renderModal();
        } else if (act === 'next-station') {
          const nextIdx = ((settings.radioStation || 0) + 1) % RADIO_STATIONS.length;
          settings = dane.saveSettings({ radioStation: nextIdx });
          state.radioStation = nextIdx;
          audio.setStation(nextIdx);
          renderModal();
        } else if (act === 'export-json') {
          const r = dane.exportSaveFile(session);
          ctx.toast(r.ok ? `Wyeksportowano: ${r.filename}` : r.reason, r.ok ? 'ok' : 'error');
        } else if (act === 'import-json') {
          closeModal();
          fileInput.click();
        } else if (act === 'to-menu') {
          dane.saveAutosave(session);
          renderMainMenu();
        }
      });

      fileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(String(reader.result || '{}'));
            const r = dane.deserializeSession(parsed);
            if (!r.ok) {
              audio.playError();
              ctx.toast(r.reason, 'error');
            } else {
              startPlaySession(r.session);
              ctx.toast('Wczytano stan kiosku z pliku .json!', 'ok');
            }
          } catch (_err) {
            audio.playError();
            ctx.toast('Błędny format pliku .json.', 'error');
          }
        };
        reader.readAsText(file, 'utf-8');
        e.target.value = '';
      });
    }

    // -----------------------------------------------------------------------
    // 4F. KLAWIATURA (NUMPAD + ENTER, SPACJA SKANER, Q/W/E, A/D, I, M, ESC)
    // -----------------------------------------------------------------------
    ctx.on(document, 'keydown', (e) => {
      if (destroyed) return;
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const k = e.key;
      const low = k.toLowerCase();

      if (k === 'Escape') {
        if (state.modalType && state.modalType !== 'report') {
          closeModal();
        } else if (state.dragging) {
          if (state.dragging.kind === 'product' && state.dragging.prodId) {
            session.stock[state.dragging.prodId] = (session.stock[state.dragging.prodId] || 0) + 1;
          }
          state.dragging = null;
          state.edgePanDir = 0;
        } else if (screen === 'play' && session.phase === 'open') {
          openModal('settings');
        }
        return;
      }

      if (screen !== 'play' || state.modalType || session.phase !== 'open') return;

      if ((k >= '0' && k <= '9') || k === ',' || k === '.') {
        e.preventDefault();
        appendPosKey(k === '.' ? ',' : k);
        return;
      }
      if (k === 'Backspace') {
        e.preventDefault();
        appendPosKey('⌫');
        return;
      }
      if (k === 'Delete') {
        e.preventDefault();
        appendPosKey('C');
        return;
      }
      if (e.code === 'Space') {
        if (state.activeClient && state.activeClient.visitType === 'shopping' && dane.hasUpgrade(session, 'eq_scanner')) {
          e.preventDefault();
          syncScannerToPos();
        }
        return;
      }
      if (k === 'Enter') {
        e.preventDefault();
        if (!state.activeClient) return;
        if (state.activeClient.visitType === 'scratch_win' || (state.activeClient.paymentMethod === 'cash' && state.activeClient.state === 'paying')) {
          confirmGiveChange();
        } else if (state.activeClient.visitType === 'shopping') {
          confirmCharge();
        }
        return;
      }

      if (low === 'q') { state.targetCamX = 380; syncHudTop(); return; }
      if (low === 'w') { state.targetCamX = 1200; syncHudTop(); return; }
      if (low === 'e') { state.targetCamX = 2020; syncHudTop(); return; }

      if (low === 'i' && state.activeClient && state.activeClient.hasAge18Item && state.activeClient.state !== 'leaving') {
        state.activeClient.askedForId = true;
        state.activeClient.idCardShown = true;
        audio.playBill();
        openModal('id');
        return;
      }

      if (low === 'm') {
        const nextOn = !settings.radioEnabled;
        settings = dane.saveSettings({ radioEnabled: nextOn });
        state.radioOn = nextOn;
        audio.setRadioEnabled(nextOn);
        ctx.toast(nextOn ? `Radio WŁ: ${audio.getStation().name}` : 'Radio WYŁ', 'info');
        return;
      }

      if (low === 'a' || low === 'd' || low === 'arrowleft' || low === 'arrowright') {
        e.preventDefault();
        keysDown.add(low);
      }
    });

    ctx.on(document, 'keyup', (e) => {
      keysDown.delete(String(e.key || '').toLowerCase());
    });

    // -----------------------------------------------------------------------
    // 4G. GŁÓWNA PĘTLA SYMULACJI I RENDERU (60 FPS · BEZ TIMERA NA KLIENTA)
    // -----------------------------------------------------------------------
    function tickFrame(dt) {
      if (destroyed || !canvasApi) return;
      const sysPaused = window.GameEngine && window.GameEngine.Stage && window.GameEngine.Stage.isPaused();
      audio.setPaused(Boolean(sysPaused));
      if (sysPaused) return;

      elapsedTime += dt;
      if (state.scanFlashTimer > 0) state.scanFlashTimer = Math.max(0, state.scanFlashTimer - dt * 2.8);

      if (screen === 'menu') {
        state.cameraX = 1200 + Math.sin(elapsedTime * 0.22) * 320;
        gfx.renderScene(canvasApi.ctx, canvasApi.width, canvasApi.height, session, state, settings, elapsedTime);
        return;
      }

      // 1. Płynny ruch kamery (klawiatura A/D + Edge Panning podczas przeciągania)
      const camSpeed = 940;
      if (keysDown.has('a') || keysDown.has('arrowleft')) state.targetCamX -= camSpeed * dt;
      if (keysDown.has('d') || keysDown.has('arrowright')) state.targetCamX += camSpeed * dt;

      state.edgePanDir = 0;
      if (state.dragging && settings.edgePanning && pointerScreen.inside) {
        const edgeBand = 92;
        if (pointerScreen.x < edgeBand) {
          state.edgePanDir = -1;
          state.targetCamX -= 860 * dt;
        } else if (pointerScreen.x > canvasApi.width - edgeBand) {
          state.edgePanDir = 1;
          state.targetCamX += 860 * dt;
        }
      }

      const tf = gfx.computeViewportTransform(canvasApi.width, canvasApi.height, state.targetCamX);
      state.targetCamX = dane.clamp(state.targetCamX, tf.minCamX, tf.maxCamX);
      state.cameraX += (state.targetCamX - state.cameraX) * Math.min(1, dt * 11);

      if (state.dragging && pointerScreen.inside) {
        const wp = gfx.screenToWorld(pointerScreen.x, pointerScreen.y, canvasApi.width, canvasApi.height, state.cameraX);
        state.dragging.worldX = wp.x;
        state.dragging.worldY = wp.y;
      }

      // 2. Logika czasu dnia, kolejki i autoryzacji terminala (zero timera na klienta!)
      const hardModalPause = state.modalType === 'settings' || state.modalType === 'shop' || state.modalType === 'upgrades' || state.modalType === 'report';
      const softModalSlow = state.modalType === 'id' || state.modalType === 'magnifier';

      if (session.phase === 'open' && !hardModalPause) {
        const simDt = softModalSlow ? dt * 0.25 : dt;
        session.dayTimeSec = Math.min(session.dayDurationSec, session.dayTimeSec + simDt);

        if (session.dayTimeSec < session.dayDurationSec && state.queue.length < 3) {
          const repTier = dane.getReputationTier(session.reputation);
          const dayEvt = kli.getDayEventById(session.dayEvent || 'normal');
          const mult = dayEvt.spawnMult || 1.0;
          state.spawnTimer -= simDt;
          if (state.spawnTimer <= 0) {
            state.queue.push(kli.generateClient(session));
            state.spawnTimer = (repTier.spawnMin + Math.random() * (repTier.spawnMax - repTier.spawnMin)) * mult;
          }
        }

        if (!state.activeClient) {
          if (session.dayTimeSec >= session.dayDurationSec) {
            finishCurrentDay();
          } else if (!session.shutterJammed && state.queue.length > 0) {
            spawnNextActiveClient();
          }
        } else {
          const cli = state.activeClient;
          kli.tickClientAnim(cli, dt);

          if (state.terminalStatus === 'processing') {
            state.terminalProcessTimer -= dt;
            if (state.terminalProcessTimer <= 0) {
              if (cli.cardFailsOnce) {
                cli.cardFailsOnce = false;
                state.terminalStatus = 'declined';
                cli.handState = 'idle';
                audio.playCard(false);
                const cashPay = kli.buildCashPayment(cli.chargedGr, cli.tier, true, session.day);
                cli.paymentMethod = 'cash';
                cli.paymentNotes = cashPay.notes;
                cli.paidTotalGr = cashPay.paidGr;
                cli.hasFakeNote = cashPay.hasFake;
                cli.expectedChangeGr = Math.max(0, cli.paidTotalGr - cli.chargedGr);
                cli.state = 'paying';
                state.drawerOpen = true;
                state.changeTray = [];
                cli.currentSpeech = `Ojej, odrzuciło kartę! Zapłacę gotówką — daję ${dane.formatPln(cli.paidTotalGr)}.`;
                cli.talkTimer = 2.0;
                ctx.toast('Terminal: odmowa środków! Klient płaci gotówką.', 'warn');
                syncClientBar();
                syncPosDock();
              } else {
                state.terminalStatus = 'approved';
                cli.handState = 'idle';
                audio.playCard(true);
                completeShoppingTransaction(0);
              }
            }
          }

          if (cli.state === 'leaving' && cli.leaveProgress >= 1) {
            state.activeClient = null;
            syncClientBar();
            syncPosDock();
            if (session.dayTimeSec >= session.dayDurationSec) {
              finishCurrentDay();
            }
          }
        }

        autosaveAcc += dt;
        if (autosaveAcc >= 35) {
          autosaveAcc = 0;
          dane.saveAutosave(session);
        }
      }

      // 3. Odświeżanie zegara co 0.25s
      uiSyncAcc += dt;
      if (uiSyncAcc >= 0.25) {
        uiSyncAcc = 0;
        syncHudTop();
      }

      // 4. Render pełnej panoramy kiosku 2D
      gfx.renderScene(canvasApi.ctx, canvasApi.width, canvasApi.height, session, state, settings, elapsedTime);
    }

    buildShellDom();

    if (initialSavedData && dane.getAutosaveSummary()) {
      const r = dane.loadAutosave();
      if (r.ok) startPlaySession(r.session);
      else renderMainMenu();
    } else {
      renderMainMenu();
    }

    loop = ctx.loop.create(tickFrame, { maxDt: 0.05 });
    loop.start();

    ctx.addCleanup(() => {
      destroyed = true;
      if (loop) { loop.stop(); loop = null; }
      if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }
      if (canvasApi) { canvasApi.destroy(); canvasApi = null; }
      if (screen === 'play' && session) dane.saveAutosave(session);
      audio.destroy();
    });

    return {
      pause() { if (loop) loop.pause(); audio.setPaused(true); },
      resume() { if (loop) loop.resume(); audio.setPaused(false); },
      getSaveData() {
        if (screen !== 'play' || !session) return null;
        dane.saveAutosave(session);
        return {
          data: { autosave: true },
          summary: `Dzień ${session.day} · Kasa: ${dane.formatPln(session.moneyGr)} · Renoma: ${Math.round(session.reputation)}/100`
        };
      },
      unmount() {
        destroyed = true;
        if (loop) { loop.stop(); loop = null; }
        if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }
        if (canvasApi) { canvasApi.destroy(); canvasApi = null; }
        if (screen === 'play' && session) dane.saveAutosave(session);
        audio.destroy();
      }
    };
  }

  // =========================================================================
  // 5. REJESTRACJA W SILNIKU GIER (window.GameEngine)
  // =========================================================================
  GameEngine.register(GAME_ID, {
    _instance: null,

    mount(ctx, savedData) {
      ctx.setHudConfig({ showScore: true, showTime: false, showMoves: true, showBest: true });
      ctx.input.showTouchPad(false);
      ctx.setUndoAvailable(false);
      ctx.setHintAvailable(false);
      ctx.setSubbar(null);

      ctx.board.innerHTML = '<div class="mg-empty">Ładowanie Kiosku Mecepy v1.1...</div>';

      let cancelled = false;
      ctx.addCleanup(() => { cancelled = true; });

      ensureDependencies()
        .then(() => {
          if (cancelled) return;
          this._instance = createController(ctx, savedData);
        })
        .catch((err) => {
          if (cancelled) return;
          if (ctx.sound) ctx.sound.playError();
          ctx.board.innerHTML = `<div class="mg-empty">${esc(err.message)}</div>`;
          ctx.toast(err.message, 'error');
        });
    },

    pause() { if (this._instance && typeof this._instance.pause === 'function') this._instance.pause(); },
    resume() { if (this._instance && typeof this._instance.resume === 'function') this._instance.resume(); },
    getSaveData() {
      if (this._instance && typeof this._instance.getSaveData === 'function') return this._instance.getSaveData();
      return null;
    },
    unmount() {
      if (this._instance && typeof this._instance.unmount === 'function') this._instance.unmount();
      this._instance = null;
    }
  });
})();
