/* ==========================================================================
   MECEPY GRY — Średniowieczna Kolonia Króla: Główny Kontroler Modułu
   Plik: gra-kolonia.js (Krok 5/5)
   Rejestracja: GameEngine.register('kolonia', ...)
   Zależności ładowane automatycznie (płaska struktura obok index.html):
     - gra-kolonia-grafika.js
     - gra-kolonia-silnik.js
     - gra-kolonia-dlc.js
   Wykorzystuje GameEngine v2.0: Canvas, Camera, Lighting2D, Particles,
   Loop, Storage, FX oraz GameSound.
   Zero emoji · 100% Canvas 2D + SVG
   ========================================================================== */
(function () {
  'use strict';

  const GAME_ID = 'kolonia';
  const STYLE_ID = 'kol-v2-styles';
  const MODULE_FILES = Object.freeze([
    { file: 'gra-kolonia-grafika.js', globalName: 'KoloniaGrafika' },
    { file: 'gra-kolonia-silnik.js',  globalName: 'KoloniaSilnik' },
    { file: 'gra-kolonia-dlc.js',     globalName: 'KoloniaDLC' }
  ]);

  let depsPromise = null;

  function loadScriptFile(filename) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-kol2-dep="${filename}"]`);
      if (existing && existing.dataset.loaded === '1') {
        resolve();
        return;
      }
      const script = document.createElement('script');
      const isLocal = window.location && window.location.protocol === 'file:';
      script.src = isLocal ? filename : `${filename}?v=7`;
      script.async = false;
      script.dataset.kol2Dep = filename;
      script.onload = () => {
        script.dataset.loaded = '1';
        resolve();
      };
      script.onerror = () => {
        script.remove();
        reject(new Error(`Nie udało się wczytać pliku ${filename}. Upewnij się, że leży obok index.html.`));
      };
      document.body.appendChild(script);
    });
  }

  function ensureDependencies() {
    if (window.KoloniaGrafika && window.KoloniaSilnik) {
      return Promise.resolve();
    }
    if (depsPromise) return depsPromise;

    depsPromise = MODULE_FILES.reduce((chain, item) => {
      return chain.then(() => {
        if (window[item.globalName]) return Promise.resolve();
        return loadScriptFile(item.file);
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

  function formatTimer(sec) {
    const s = Math.max(0, Math.ceil(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  // =========================================================================
  // 1. IZOLOWANE STYLE CSS (CZYTELNY INTERFEJS GRY, ZERO ŚCIANY TEKSTU)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .kol-shell {
        position: relative;
        width: 100%;
        height: min(78vh, 690px);
        min-height: 540px;
        border-radius: 14px;
        overflow: hidden;
        background: radial-gradient(circle at 22% 18%, #18233a 0%, #0b101b 65%, #070a12 100%);
        color: #f1f5f9;
        font-family: 'Inter', system-ui, -apple-system, sans-serif;
        user-select: none;
        box-sizing: border-box;
        border: 1px solid rgba(148, 163, 184, 0.22);
      }
      .kol-shell * { box-sizing: border-box; }
      :fullscreen .kol-shell, :-webkit-full-screen .kol-shell {
        height: 100vh !important;
        max-height: none !important;
        border-radius: 0;
        border: 0;
      }

      /* --- EKRAN STARTOWY I GENERATOR ŚWIATA --- */
      .kol-menu-wrap {
        position: absolute;
        inset: 0;
        overflow-y: auto;
        padding: 22px 24px 28px;
        display: flex;
        flex-direction: column;
        gap: 16px;
        background:
          radial-gradient(circle at 80% 12%, rgba(251, 191, 36, 0.14), transparent 44%),
          radial-gradient(circle at 12% 85%, rgba(56, 189, 248, 0.10), transparent 42%),
          linear-gradient(180deg, #0b1120 0%, #070a12 100%);
      }
      .kol-menu-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        flex-wrap: wrap;
        padding-bottom: 12px;
        border-bottom: 1px solid rgba(148, 163, 184, 0.18);
      }
      .kol-menu-brand {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .kol-menu-crest {
        width: 44px;
        height: 44px;
        border-radius: 11px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(251, 191, 36, 0.14);
        border: 1px solid rgba(251, 191, 36, 0.45);
      }
      .kol-menu-title {
        margin: 0;
        font-family: 'Space Grotesk', 'Inter', sans-serif;
        font-size: 1.35rem;
        font-weight: 700;
        color: #f8fafc;
        letter-spacing: -0.01em;
      }
      .kol-menu-sub {
        margin: 2px 0 0;
        font-size: 0.8rem;
        color: #94a3b8;
      }
      .kol-menu-tabs {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
      }
      .kol-tab-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 7px 13px;
        border-radius: 9px;
        border: 1px solid rgba(148, 163, 184, 0.24);
        background: rgba(30, 41, 59, 0.65);
        color: #cbd5e1;
        font-size: 0.8rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .kol-tab-btn:hover { border-color: #fbbf24; color: #ffffff; }
      .kol-tab-btn.is-active {
        background: rgba(251, 191, 36, 0.2);
        border-color: #fbbf24;
        color: #fef3c7;
      }

      .kol-home-grid {
        display: grid;
        grid-template-columns: 1.25fr 1fr;
        gap: 16px;
        align-items: start;
      }
      .kol-panel {
        background: rgba(15, 23, 42, 0.84);
        border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 13px;
        padding: 16px 18px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .kol-panel h3 {
        margin: 0;
        font-size: 0.96rem;
        font-weight: 700;
        color: #f8fafc;
      }
      .kol-panel p {
        margin: 0;
        font-size: 0.82rem;
        line-height: 1.5;
        color: #cbd5e1;
      }
      .kol-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        padding: 8px 14px;
        border-radius: 9px;
        border: 1px solid rgba(148, 163, 184, 0.28);
        background: rgba(30, 41, 59, 0.9);
        color: #f8fafc;
        font-size: 0.82rem;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.13s ease, border-color 0.13s ease, transform 0.08s ease;
      }
      .kol-btn:hover:not(:disabled) {
        background: rgba(51, 65, 85, 0.96);
        border-color: #fbbf24;
      }
      .kol-btn:active:not(:disabled) { transform: translateY(1px); }
      .kol-btn:disabled { opacity: 0.42; cursor: not-allowed; }
      .kol-btn-gold {
        background: linear-gradient(135deg, #f59e0b, #d97706);
        border-color: rgba(254, 240, 138, 0.7);
        color: #090d16;
        font-weight: 800;
      }
      .kol-btn-gold:hover:not(:disabled) {
        background: linear-gradient(135deg, #fbbf24, #f59e0b);
        border-color: #fef08a;
        color: #090d16;
      }
      .kol-btn-red {
        background: linear-gradient(135deg, #ef4444, #b91c1c);
        border-color: rgba(254, 202, 202, 0.65);
        color: #ffffff;
        font-weight: 700;
      }
      .kol-btn-red:hover:not(:disabled) {
        background: linear-gradient(135deg, #f87171, #dc2626);
        border-color: #fecaca;
      }
      .kol-btn-green {
        background: linear-gradient(135deg, #10b981, #047857);
        border-color: rgba(167, 243, 208, 0.65);
        color: #ffffff;
        font-weight: 700;
      }
      .kol-btn-green:hover:not(:disabled) {
        background: linear-gradient(135deg, #34d399, #059669);
      }
      .kol-btn-sm { padding: 5px 10px; font-size: 0.76rem; border-radius: 7px; }

      .kol-resume-box {
        padding: 12px 14px;
        border-radius: 10px;
        background: rgba(16, 185, 129, 0.12);
        border: 1px solid rgba(52, 211, 153, 0.42);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
      }
      .kol-gen-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .kol-choice-card {
        padding: 11px 12px;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.24);
        background: rgba(30, 41, 59, 0.62);
        color: #f1f5f9;
        text-align: left;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 4px;
        transition: border-color 0.13s ease, background 0.13s ease;
      }
      .kol-choice-card:hover { border-color: #fbbf24; }
      .kol-choice-card.is-selected {
        background: rgba(251, 191, 36, 0.16);
        border-color: #fbbf24;
      }
      .kol-choice-card strong { font-size: 0.85rem; color: #f8fafc; }
      .kol-choice-card span { font-size: 0.74rem; color: #94a3b8; line-height: 1.35; }

      .kol-diff-row {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
      }
      .kol-field-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        padding: 8px 10px;
        border-radius: 9px;
        background: rgba(30, 41, 59, 0.55);
        border: 1px solid rgba(148, 163, 184, 0.16);
        font-size: 0.82rem;
      }
      .kol-input {
        padding: 7px 11px;
        border-radius: 8px;
        border: 1px solid rgba(148, 163, 184, 0.3);
        background: #090d16;
        color: #f8fafc;
        font-size: 0.84rem;
        font-family: inherit;
        min-width: 170px;
      }
      .kol-dlc-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .kol-dlc-card {
        padding: 12px;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.22);
        background: rgba(30, 41, 59, 0.62);
        display: flex;
        gap: 10px;
        align-items: flex-start;
      }
      .kol-dlc-card.is-unlocked {
        border-color: rgba(52, 211, 153, 0.5);
        background: rgba(16, 185, 129, 0.1);
      }

      /* --- WIDOK ROZGRYWKI I CZYSTY HUD --- */
      .kol-canvas-host {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
      }
      .kol-canvas-host canvas {
        width: 100% !important;
        height: 100% !important;
        border-radius: 0 !important;
        display: block;
        cursor: crosshair;
      }

      .kol-topbar {
        position: absolute;
        top: 10px;
        left: 10px;
        right: 10px;
        z-index: 25;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        pointer-events: none;
      }
      .kol-bar-cluster {
        pointer-events: auto;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        padding: 5px 8px;
        border-radius: 11px;
        background: rgba(9, 13, 22, 0.88);
        border: 1px solid rgba(148, 163, 184, 0.24);
        backdrop-filter: blur(8px);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
      }
      .kol-res-item {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 7px;
        border-radius: 7px;
        background: rgba(30, 41, 59, 0.72);
        font-size: 0.8rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: #f8fafc;
      }
      .kol-res-item .kol-rate {
        font-size: 0.67rem;
        font-weight: 600;
        color: #34d399;
      }
      .kol-res-item.is-low {
        background: rgba(185, 28, 28, 0.38);
        border: 1px solid rgba(248, 113, 113, 0.65);
        color: #fecaca;
      }
      .kol-wave-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 10px;
        border-radius: 8px;
        background: rgba(251, 191, 36, 0.16);
        border: 1px solid rgba(251, 191, 36, 0.45);
        color: #fde68a;
        font-size: 0.79rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
      }
      .kol-wave-pill.is-active {
        background: rgba(220, 38, 38, 0.75);
        border-color: #fca5a5;
        color: #ffffff;
        animation: kolPulse 1.5s infinite ease-in-out;
      }
      @keyframes kolPulse {
        0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.45); }
        50% { box-shadow: 0 0 0 6px rgba(239, 68, 68, 0); }
      }

      /* --- NIEBLOKUJĄCA CHECKLISTA 4 KROKÓW --- */
      .kol-guide-card {
        position: absolute;
        top: 64px;
        left: 12px;
        z-index: 22;
        width: 248px;
        padding: 10px 12px;
        border-radius: 11px;
        background: rgba(9, 13, 22, 0.86);
        border: 1px solid rgba(251, 191, 36, 0.35);
        backdrop-filter: blur(6px);
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
      }
      .kol-guide-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 6px;
        font-size: 0.75rem;
        font-weight: 700;
        color: #fde68a;
      }
      .kol-guide-close {
        background: transparent;
        border: 0;
        color: #94a3b8;
        font-size: 1rem;
        line-height: 1;
        cursor: pointer;
        padding: 0 4px;
      }
      .kol-guide-close:hover { color: #ffffff; }
      .kol-guide-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: 0.73rem;
        color: #cbd5e1;
      }
      .kol-guide-list li.is-done {
        color: #6ee7b7;
        text-decoration: line-through;
        opacity: 0.78;
      }

      /* --- PRZYCISKI KAMERY (PRAWY DÓŁ NAD DOKIEM) --- */
      .kol-cam-pad {
        position: absolute;
        right: 12px;
        bottom: 132px;
        z-index: 23;
        display: flex;
        gap: 5px;
      }

      /* --- KARTA INSPEKTORA (PRAWY GÓRNY RÓG) --- */
      .kol-inspector {
        position: absolute;
        top: 64px;
        right: 12px;
        z-index: 24;
        width: 264px;
        padding: 12px;
        border-radius: 12px;
        background: rgba(9, 13, 22, 0.92);
        border: 1px solid rgba(56, 189, 248, 0.45);
        backdrop-filter: blur(8px);
        box-shadow: 0 12px 30px rgba(0, 0, 0, 0.55);
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      /* --- DOLNY DOK NARZĘDZI I KLOCKÓW --- */
      .kol-dock {
        position: absolute;
        left: 10px;
        right: 10px;
        bottom: 10px;
        z-index: 26;
        padding: 9px 11px;
        border-radius: 13px;
        background: rgba(9, 13, 22, 0.92);
        border: 1px solid rgba(148, 163, 184, 0.26);
        backdrop-filter: blur(8px);
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.6);
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .kol-dock-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      .kol-tool-bar, .kol-cat-bar {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
      }
      .kol-tool-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 11px;
        border-radius: 8px;
        border: 1px solid rgba(148, 163, 184, 0.26);
        background: rgba(30, 41, 59, 0.8);
        color: #cbd5e1;
        font-size: 0.78rem;
        font-weight: 700;
        cursor: pointer;
      }
      .kol-tool-btn:hover:not(:disabled) { border-color: #fbbf24; color: #ffffff; }
      .kol-tool-btn.is-active {
        background: rgba(251, 191, 36, 0.24);
        border-color: #fbbf24;
        color: #fef3c7;
      }
      .kol-tool-btn:disabled { opacity: 0.4; cursor: not-allowed; }
      .kol-cat-chip {
        padding: 4px 10px;
        border-radius: 7px;
        border: 1px solid rgba(148, 163, 184, 0.22);
        background: rgba(15, 23, 42, 0.85);
        color: #94a3b8;
        font-size: 0.74rem;
        font-weight: 600;
        cursor: pointer;
      }
      .kol-cat-chip.is-active {
        background: rgba(56, 189, 248, 0.2);
        border-color: #38bdf8;
        color: #e0f2fe;
      }
      .kol-cards-row {
        display: flex;
        gap: 7px;
        overflow-x: auto;
        padding-bottom: 2px;
      }
      .kol-item-card {
        flex: 0 0 auto;
        min-width: 144px;
        padding: 7px 9px;
        border-radius: 9px;
        border: 1px solid rgba(148, 163, 184, 0.22);
        background: rgba(30, 41, 59, 0.74);
        color: #f8fafc;
        display: flex;
        align-items: center;
        gap: 9px;
        text-align: left;
        cursor: pointer;
        transition: border-color 0.12s ease, transform 0.08s ease;
      }
      .kol-item-card:hover:not(:disabled) {
        border-color: #fbbf24;
        transform: translateY(-1px);
      }
      .kol-item-card.is-selected {
        background: rgba(56, 189, 248, 0.22);
        border-color: #38bdf8;
      }
      .kol-item-card.is-locked { opacity: 0.45; cursor: not-allowed; }
      .kol-item-card.is-poor { border-color: rgba(248, 113, 113, 0.35); }
      .kol-item-thumb {
        width: 38px;
        height: 38px;
        border-radius: 7px;
        background: rgba(9, 13, 22, 0.8);
        border: 1px solid rgba(148, 163, 184, 0.16);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .kol-item-thumb img { width: 34px; height: 34px; display: block; }
      .kol-item-info { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
      .kol-item-name { font-size: 0.77rem; font-weight: 700; white-space: nowrap; }
      .kol-item-cost {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.7rem;
        color: #cbd5e1;
      }
      .kol-item-cost span { display: inline-flex; align-items: center; gap: 2px; }
      .kol-dock-hint {
        font-size: 0.74rem;
        color: #94a3b8;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
      }

      /* --- MODAL USTAWIEŃ W TRAKCIE GRY --- */
      .kol-modal-bg {
        position: absolute;
        inset: 0;
        z-index: 50;
        background: rgba(5, 8, 15, 0.78);
        backdrop-filter: blur(5px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 18px;
      }
      .kol-modal-card {
        width: 100%;
        max-width: 460px;
        background: #0f172a;
        border: 1px solid rgba(148, 163, 184, 0.3);
        border-radius: 14px;
        padding: 18px 20px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        box-shadow: 0 22px 54px rgba(0, 0, 0, 0.72);
      }

      @media (max-width: 820px) {
        .kol-home-grid, .kol-gen-grid, .kol-dlc-grid, .kol-diff-row {
          grid-template-columns: 1fr;
        }
        .kol-guide-card { display: none; }
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 2. KONTROLER INSTANCJI KOLONII KRÓLA
  // =========================================================================
  function createController(ctx, initialSavedData) {
    const gfx = window.KoloniaGrafika;
    const sil = window.KoloniaSilnik;
    const dlc = window.KoloniaDLC || null;
    const ts = gfx.TILE_SIZE;

    injectStyles();

    const shell = document.createElement('div');
    shell.className = 'kol-shell';
    ctx.board.innerHTML = '';
    ctx.board.appendChild(shell);

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.style.display = 'none';
    shell.appendChild(fileInput);

    let destroyed = false;
    let screen = 'menu'; // 'menu' | 'play'
    let menuTab = 'home'; // 'home' | 'generator' | 'settings' | 'dlc'
    let settings = sil.loadSettings();
    let genConfig = Object.assign({}, sil.DEFAULT_WORLD_CONFIG, { seed: sil.randomSeedText() });
    let session = null;
    let modalOpen = false;

    // Moduły GameEngine v2.0 aktywne podczas rozgrywki
    let canvasApi = null;
    let camera = null;
    let particles = null;
    let lighting = null;
    let loop = null;
    let resizeObs = null;

    // Elementy DOM aktywnej gry
    let topBarEl = null;
    let dockEl = null;
    let guideEl = null;
    let inspectorEl = null;
    let modalEl = null;

    let elapsedTime = 0;
    let hudAcc = 0;
    let prevWavePhase = 'prep';
    const keysDown = new Set();
    const pointer = {
      inside: false,
      worldX: 0,
      worldY: 0,
      panning: false,
      panX: 0,
      panY: 0,
      digDragging: false,
      digStartX: 0,
      digStartY: 0
    };

    function playSfx(method, arg) {
      const s = ctx.sound;
      if (s && typeof s[method] === 'function') {
        try { s[method](arg); } catch (_e) {}
      }
    }

    function costHtml(cost) {
      if (!cost) return '<span>Darmowe</span>';
      const order = ['gold', 'wood', 'stone', 'iron', 'food'];
      const names = { gold: 'Złoto', wood: 'Drewno', stone: 'Kamień', iron: 'Żelazo', food: 'Żywność' };
      const parts = [];
      for (let i = 0; i < order.length; i++) {
        const k = order[i];
        if (cost[k] > 0) {
          parts.push(`<span title="${names[k]}">${gfx.renderIconSvg(k, 13)}${cost[k]}</span>`);
        }
      }
      return parts.join('');
    }

    function importJsonFile(file) {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '{}'));
          const res = sil.deserializeSession(parsed);
          if (!res.ok) {
            playSfx('playError');
            ctx.toast(res.reason || 'Nieprawidłowy plik zapisu.', 'error');
            return;
          }
          playSfx('playStart');
          ctx.toast('Wczytano kolonię z pliku .json!', 'ok');
          startGameplay(res.session);
        } catch (_err) {
          playSfx('playError');
          ctx.toast('Błąd odczytu pliku .json.', 'error');
        }
      };
      reader.readAsText(file, 'utf-8');
    }

    fileInput.addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) importJsonFile(f);
      e.target.value = '';
    });

    // =======================================================================
    // 3. EKRAN STARTOWY Z GENERATOREM ŚWIATA, USTAWIENIAMI I DLC
    // =======================================================================
    function teardownGameplay() {
      if (loop) { loop.stop(); loop = null; }
      if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }
      if (canvasApi) { canvasApi.destroy(); canvasApi = null; }
      camera = null;
      particles = null;
      lighting = null;
      topBarEl = null;
      dockEl = null;
      guideEl = null;
      inspectorEl = null;
      modalEl = null;
      modalOpen = false;
      keysDown.clear();
    }

    function renderMenu(tab = menuTab) {
      teardownGameplay();
      screen = 'menu';
      menuTab = tab;

      const auto = sil.getAutosaveSummary();
      let bodyHtml = '';

      if (menuTab === 'home') {
        const resumeBox = auto
          ? `
            <div class="kol-resume-box">
              <div>
                <strong style="display:block;font-size:0.88rem;color:#a7f3d0;">Zapisana kolonia gotowa do wznowienia</strong>
                <span style="font-size:0.76rem;color:#cbd5e1;">Fala ${auto.wave} · Ludzie: ${auto.people} · Złoto: ${auto.gold} · Seed: ${esc(auto.seed)}</span>
              </div>
              <button type="button" class="kol-btn kol-btn-green" data-menu-act="continue">Kontynuuj kolonię</button>
            </div>
          `
          : '';

        bodyHtml = `
          ${resumeBox}
          <div class="kol-home-grid">
            <div class="kol-panel">
              <h3>Zbuduj twierdzę i broń Tronu Króla</h3>
              <p>
                Wznoś mury, bramy, schody i wieże łucznicze na przejrzystej siatce 2D.
                Twoi robotnicy, górnicy, łucznicy i rycerze sami planują trasy po schodach i szybach,
                kopią podziemne złoża żelaza i złota, zajmują mury obronne i odpierają kolejne fale najeźdźców.
              </p>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
                <button type="button" class="kol-btn kol-btn-gold" data-menu-tab="generator">${gfx.renderIconSvg('crown', 16)} Nowa kampania (Generator świata)</button>
                <button type="button" class="kol-btn" data-menu-act="import">${gfx.renderIconSvg('upload', 15)} Wczytaj zapis (.json)</button>
              </div>
            </div>

            <div class="kol-panel">
              <h3>Sterowanie w pigułce</h3>
              <p><strong>Kamera:</strong> WASD, strzałki lub przeciąganie prawym przyciskiem myszy. Zoom kółkiem myszy.</p>
              <p><strong>Budowanie i obrót:</strong> Wybierz budowlę w dolnym pasku, kliknij na siatce (klawisz <strong>R</strong> obraca schody i kolce).</p>
              <p><strong>Podziemia:</strong> Wybierz <strong>Kop [2]</strong> i zaznacz prostokąt na ziemi — górnicy sami zejdą po szybach i wydobędą rudy.</p>
              <p><strong>Obrona:</strong> Kliknij <strong>Szturm teraz</strong>, kiedy jesteś gotowy, a w kryzysie wezwij Najemników.</p>
            </div>
          </div>
        `;
      } else if (menuTab === 'generator') {
        const presetCards = sil.WORLD_PRESETS.map((p) => `
          <button type="button" class="kol-choice-card ${genConfig.presetId === p.id ? 'is-selected' : ''}" data-gen-preset="${esc(p.id)}">
            <strong>${esc(p.name)}</strong>
            <span>${esc(p.desc)}</span>
          </button>
        `).join('');

        const diffCards = Object.values(sil.DIFFICULTIES).map((d) => `
          <button type="button" class="kol-choice-card ${genConfig.difficulty === d.id ? 'is-selected' : ''}" data-gen-diff="${esc(d.id)}">
            <strong>${esc(d.label)}</strong>
            <span>${esc(d.desc)}</span>
          </button>
        `).join('');

        const tempoOpts = [
          { id: 'slow',   label: 'Spokojne' },
          { id: 'normal', label: 'Normalne' },
          { id: 'fast',   label: 'Szybkie' }
        ].map((t) => `
          <button type="button" class="kol-btn kol-btn-sm ${genConfig.waveTempo === t.id ? 'kol-btn-gold' : ''}" data-gen-tempo="${t.id}">${t.label}</button>
        `).join('');

        bodyHtml = `
          <div class="kol-panel">
            <h3>1. Ziarno (Seed) i ukształtowanie terenu</h3>
            <div class="kol-field-row">
              <span>Seed świata (ten sam kod tworzy identyczną mapę):</span>
              <div style="display:flex;gap:6px;align-items:center;">
                <input type="text" class="kol-input" id="kolGenSeed" value="${esc(genConfig.seed)}" maxlength="28" autocomplete="off" />
                <button type="button" class="kol-btn kol-btn-sm" data-menu-act="rand-seed">Losuj</button>
              </div>
            </div>
            <div class="kol-gen-grid">${presetCards}</div>
          </div>

          <div class="kol-panel">
            <h3>2. Poziom trudności i zasady świata</h3>
            <div class="kol-diff-row">${diffCards}</div>

            <div class="kol-field-row">
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                <input type="checkbox" id="kolGenWater" ${genConfig.waterEnabled ? 'checked' : ''} />
                <span>Naturalne fosy i rozlewiska wodne (spowalniają wrogów)</span>
              </label>
            </div>

            <div class="kol-field-row">
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                <input type="checkbox" id="kolGenFog" ${genConfig.undergroundFog ? 'checked' : ''} />
                <span>Podziemna mgła odkrycia (złoża odkrywasz kopiąc i stawiając pochodnie)</span>
              </label>
            </div>

            <div class="kol-field-row">
              <span>Tempo nadciągania fal:</span>
              <div style="display:flex;gap:6px;">${tempoOpts}</div>
            </div>

            <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:4px;">
              <button type="button" class="kol-btn" data-menu-tab="home">Wróć</button>
              <button type="button" class="kol-btn kol-btn-gold" data-menu-act="start-new">${gfx.renderIconSvg('crown', 16)} Utwórz kolonię i graj</button>
            </div>
          </div>
        `;
      } else if (menuTab === 'settings') {
        bodyHtml = `
          <div class="kol-panel">
            <h3>Ustawienia grafiki, kamery i interfejsu</h3>
            ${buildSettingsFieldsHtml()}
            <div style="display:flex;justify-content:flex-end;margin-top:6px;">
              <button type="button" class="kol-btn" data-menu-tab="home">Powrót</button>
            </div>
          </div>
        `;
      } else if (menuTab === 'dlc') {
        const ov = dlc ? dlc.getDlcOverview() : { rankLabel: 'Brąz I', antiExploitNote: '', items: [] };
        const cards = ov.items.map((it) => `
          <div class="kol-dlc-card ${it.unlocked ? 'is-unlocked' : ''}">
            <div style="flex-shrink:0;padding-top:2px;">${it.svgHtml || ''}</div>
            <div style="display:flex;flex-direction:column;gap:3px;">
              <strong style="font-size:0.84rem;color:${it.unlocked ? '#a7f3d0' : '#e2e8f0'};">${esc(it.title)}</strong>
              <span style="font-size:0.74rem;color:#cbd5e1;">${esc(it.desc)}</span>
              <span style="font-size:0.72rem;color:${it.unlocked ? '#34d399' : '#fbbf24'};font-weight:600;">${esc(it.progressText)}</span>
            </div>
          </div>
        `).join('');

        bodyHtml = `
          <div class="kol-panel">
            <h3>Twoja ranga w konsoli i dodatki DLC</h3>
            <p><strong style="color:#fbbf24;">${esc(ov.rankLabel)}</strong></p>
            <p style="font-size:0.76rem;color:#94a3b8;">${esc(ov.antiExploitNote)}</p>
            <div class="kol-dlc-grid">${cards}</div>
          </div>
        `;
      }

      shell.innerHTML = '';
      shell.appendChild(fileInput);

      const wrap = document.createElement('div');
      wrap.className = 'kol-menu-wrap';
      wrap.innerHTML = `
        <header class="kol-menu-head">
          <div class="kol-menu-brand">
            <div class="kol-menu-crest">${gfx.renderIconSvg('crown', 24)}</div>
            <div>
              <h2 class="kol-menu-title">Średniowieczna Kolonia Króla</h2>
              <p class="kol-menu-sub">Strategia 2D na siatce · Inteligentne AI (A*) · Silnik GameEngine v2.0</p>
            </div>
          </div>
          <nav class="kol-menu-tabs">
            <button type="button" class="kol-tab-btn ${menuTab === 'home' ? 'is-active' : ''}" data-menu-tab="home">Start</button>
            <button type="button" class="kol-tab-btn ${menuTab === 'generator' ? 'is-active' : ''}" data-menu-tab="generator">Generator świata</button>
            <button type="button" class="kol-tab-btn ${menuTab === 'settings' ? 'is-active' : ''}" data-menu-tab="settings">Ustawienia</button>
            <button type="button" class="kol-tab-btn ${menuTab === 'dlc' ? 'is-active' : ''}" data-menu-tab="dlc">Dodatki DLC</button>
          </nav>
        </header>
        ${bodyHtml}
      `;
      shell.appendChild(wrap);

      // Obsługa zdarzeń w Menu
      wrap.addEventListener('click', (e) => {
        const tabBtn = e.target.closest('[data-menu-tab]');
        if (tabBtn) {
          playSfx('playTabSwitch');
          renderMenu(tabBtn.dataset.menuTab);
          return;
        }
        const presetBtn = e.target.closest('[data-gen-preset]');
        if (presetBtn) {
          genConfig.presetId = presetBtn.dataset.genPreset;
          playSfx('playClick');
          renderMenu('generator');
          return;
        }
        const diffBtn = e.target.closest('[data-gen-diff]');
        if (diffBtn) {
          genConfig.difficulty = diffBtn.dataset.genDiff;
          playSfx('playClick');
          renderMenu('generator');
          return;
        }
        const tempoBtn = e.target.closest('[data-gen-tempo]');
        if (tempoBtn) {
          genConfig.waveTempo = tempoBtn.dataset.genTempo;
          playSfx('playClick');
          renderMenu('generator');
          return;
        }
        const actBtn = e.target.closest('[data-menu-act]');
        if (!actBtn) return;
        const act = actBtn.dataset.menuAct;
        if (act === 'rand-seed') {
          genConfig.seed = sil.randomSeedText();
          const inp = wrap.querySelector('#kolGenSeed');
          if (inp) inp.value = genConfig.seed;
          playSfx('playClick');
        } else if (act === 'start-new') {
          const inp = wrap.querySelector('#kolGenSeed');
          if (inp) genConfig.seed = inp.value.trim() || sil.randomSeedText();
          const fresh = sil.createSession(genConfig);
          playSfx('playStart');
          startGameplay(fresh);
        } else if (act === 'continue') {
          const res = sil.loadAutosave();
          if (res.ok && res.session) {
            playSfx('playStart');
            startGameplay(res.session);
          } else {
            playSfx('playError');
            ctx.toast(res.reason || 'Nie udało się wznowić zapisu.', 'warn');
          }
        } else if (act === 'import') {
          fileInput.click();
        }
      });

      const seedInput = wrap.querySelector('#kolGenSeed');
      if (seedInput) {
        seedInput.addEventListener('input', (e) => { genConfig.seed = e.target.value; });
      }
      const waterChk = wrap.querySelector('#kolGenWater');
      if (waterChk) {
        waterChk.addEventListener('change', (e) => {
          genConfig.waterEnabled = e.target.checked;
          playSfx('playToggle', genConfig.waterEnabled);
        });
      }
      const fogChk = wrap.querySelector('#kolGenFog');
      if (fogChk) {
        fogChk.addEventListener('change', (e) => {
          genConfig.undergroundFog = e.target.checked;
          playSfx('playToggle', genConfig.undergroundFog);
        });
      }
      bindSettingsInputs(wrap);
    }

    function buildSettingsFieldsHtml() {
      return `
        <div class="kol-field-row">
          <span>Prędkość przesuwania kamery: <strong data-set-cam-lbl>${settings.cameraSpeed.toFixed(1)}x</strong></span>
          <input type="range" data-set-input="cameraSpeed" min="0.5" max="2.0" step="0.1" value="${settings.cameraSpeed}" style="width:150px;" />
        </div>
        <div class="kol-field-row">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
            <input type="checkbox" data-set-chk="showLighting" ${settings.showLighting ? 'checked' : ''} />
            <span>Dynamiczne oświetlenie 2D (pochodnie, chaty, zmrok podczas fali)</span>
          </label>
        </div>
        <div class="kol-field-row">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
            <input type="checkbox" data-set-chk="showDamageNumbers" ${settings.showDamageNumbers ? 'checked' : ''} />
            <span>Pływające liczby obrażeń i komunikaty wydobycia</span>
          </label>
        </div>
        <div class="kol-field-row">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
            <input type="checkbox" data-set-chk="showTutorialHints" ${settings.showTutorialHints ? 'checked' : ''} />
            <span>Pokaż skróconą checklistę startową (4 kroki w rogu)</span>
          </label>
        </div>
      `;
    }

    function bindSettingsInputs(rootEl) {
      const rng = rootEl.querySelector('[data-set-input="cameraSpeed"]');
      if (rng) {
        rng.addEventListener('input', (e) => {
          settings = sil.saveSettings({ cameraSpeed: Number(e.target.value) });
          const lbl = rootEl.querySelector('[data-set-cam-lbl]');
          if (lbl) lbl.textContent = `${settings.cameraSpeed.toFixed(1)}x`;
        });
      }
      rootEl.querySelectorAll('[data-set-chk]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const key = chk.dataset.setChk;
          settings = sil.saveSettings({ [key]: chk.checked });
          playSfx('playToggle', chk.checked);
          if (screen === 'play') updateGuideVisibility();
        });
      });
    }

    // =======================================================================
    // 4. URUCHOMIENIE ROZGRYWKI NA SILNIKU GameEngine v2.0
    // =======================================================================
    function startGameplay(newSession) {
      teardownGameplay();
      screen = 'play';
      session = newSession;
      prevWavePhase = session.defense.phase;
      elapsedTime = 0;
      hudAcc = 0;

      shell.innerHTML = '';
      shell.appendChild(fileInput);

      // 1. Kontener Canvas (GameEngine.Canvas)
      const canvasHost = document.createElement('div');
      canvasHost.className = 'kol-canvas-host';
      shell.appendChild(canvasHost);

      const rect = shell.getBoundingClientRect();
      const initW = Math.max(480, Math.round(rect.width || 900));
      const initH = Math.max(420, Math.round(rect.height || 620));

      canvasApi = ctx.canvas.create(canvasHost, {
        width: initW,
        height: initH,
        radius: '0px',
        alpha: false
      });

      // 2. Kamera 2D (GameEngine.Camera) wycelowana w Warownię Króla i wioskę
      const worldW = session.world.width * ts;
      const worldH = session.world.height * ts;
      camera = ctx.camera.create({
        width: initW,
        height: initH,
        x: Math.max(initW * 0.5, 14 * ts),
        y: (session.world.kingGroundY - 2) * ts,
        zoom: 1.0,
        minZoom: 0.65,
        maxZoom: 1.65,
        bounds: { minX: 0, minY: 0, maxX: worldW, maxY: worldH }
      });

      // 3. Cząsteczki i dynamiczne oświetlenie (GameEngine.Particles + Lighting2D)
      particles = ctx.particles.create({ max: 360 });
      lighting = ctx.lighting.create({ width: initW, height: initH, scale: 0.5 });

      // Responsywne skalowanie Canvasu, Kamery i Oświetlenia
      const handleResize = () => {
        if (!canvasApi || !shell.isConnected) return;
        const r = shell.getBoundingClientRect();
        const w = Math.max(320, Math.round(r.width));
        const h = Math.max(320, Math.round(r.height));
        if (w !== canvasApi.width || h !== canvasApi.height) {
          canvasApi.resize(w, h);
          if (camera) camera.setViewport(w, h);
          if (lighting) lighting.resize(w, h);
        }
      };
      if (typeof ResizeObserver === 'function') {
        resizeObs = new ResizeObserver(handleResize);
        resizeObs.observe(shell);
      }

      // 4. Statyczny szkielet górnego paska (NIGDY nie wyciera DOM co 0.5s!)
      topBarEl = document.createElement('div');
      topBarEl.className = 'kol-topbar';
      topBarEl.innerHTML = `
        <div class="kol-bar-cluster" aria-label="Zasoby kolonii">
          <span class="kol-res-item" title="Złoto">${gfx.renderIconSvg('gold', 15)}<span data-v="gold">0</span><span class="kol-rate" data-r="gold"></span></span>
          <span class="kol-res-item" title="Drewno">${gfx.renderIconSvg('wood', 15)}<span data-v="wood">0</span><span class="kol-rate" data-r="wood"></span></span>
          <span class="kol-res-item" title="Kamień">${gfx.renderIconSvg('stone', 15)}<span data-v="stone">0</span><span class="kol-rate" data-r="stone"></span></span>
          <span class="kol-res-item" title="Żelazo">${gfx.renderIconSvg('iron', 15)}<span data-v="iron">0</span><span class="kol-rate" data-r="iron"></span></span>
          <span class="kol-res-item" data-wrap="food" title="Żywność">${gfx.renderIconSvg('food', 15)}<span data-v="food">0</span><span class="kol-rate" data-r="food"></span></span>
          <span class="kol-res-item" title="Mieszkańcy / Wolne łóżka">${gfx.renderIconSvg('people', 15)}<span data-v="pop">0/0</span></span>
          <span class="kol-res-item" title="Wytrzymałość Tronu Króla">${gfx.renderIconSvg('shield', 15)}<span data-v="throne">1500</span></span>
        </div>

        <div class="kol-bar-cluster">
          <span class="kol-wave-pill" data-el="wave-pill">${gfx.renderIconSvg('sword', 14)}<span data-v="wave">Fala 1</span></span>
          <button type="button" class="kol-btn kol-btn-sm" data-top-act="delay">+30s</button>
          <button type="button" class="kol-btn kol-btn-sm kol-btn-red" data-top-act="call-wave">Szturm teraz</button>
          <button type="button" class="kol-btn kol-btn-sm kol-btn-green" data-top-act="repair-all" style="display:none;">${gfx.renderIconSvg('wrench', 13)}<span data-v="repair-txt">Napraw</span></button>
        </div>

        <div class="kol-bar-cluster">
          <button type="button" class="kol-btn kol-btn-sm" data-top-act="export" title="Eksportuj kolonię do pliku .json">${gfx.renderIconSvg('save', 14)} Zapisz</button>
          <button type="button" class="kol-btn kol-btn-sm" data-top-act="open-modal">Menu</button>
        </div>
      `;
      shell.appendChild(topBarEl);

      // 5. Checklista 4 kroków (nieblokująca)
      guideEl = document.createElement('aside');
      guideEl.className = 'kol-guide-card';
      shell.appendChild(guideEl);

      // 6. Karta inspektora (pokazywana po kliknięciu postaci lub budynku)
      inspectorEl = document.createElement('aside');
      inspectorEl.className = 'kol-inspector';
      inspectorEl.style.display = 'none';
      shell.appendChild(inspectorEl);

      // 7. Mini-pad kamery
      const camPad = document.createElement('div');
      camPad.className = 'kol-cam-pad';
      camPad.innerHTML = `
        <button type="button" class="kol-btn kol-btn-sm" data-cam-act="king" title="Wyśrodkuj na Zamku Króla">Zamek</button>
        <button type="button" class="kol-btn kol-btn-sm" data-cam-act="front" title="Przesuń na linię frontu">Front</button>
        <button type="button" class="kol-btn kol-btn-sm" data-cam-act="zoom-in" title="Przybliż">+</button>
        <button type="button" class="kol-btn kol-btn-sm" data-cam-act="zoom-out" title="Oddal">-</button>
      `;
      shell.appendChild(camPad);

      // 8. Dolny dok narzędzi i klocków
      dockEl = document.createElement('div');
      dockEl.className = 'kol-dock';
      shell.appendChild(dockEl);

      // Delegowane zdarzenia UI (1 raz — nic nie znika podczas klikania!)
      bindTopBarEvents(topBarEl);
      bindCamPadEvents(camPad);
      bindDockEvents(dockEl);
      bindInspectorEvents(inspectorEl);
      bindCanvasPointerEvents(canvasApi.canvas);

      updateTopBarValues();
      renderDock();
      updateGuideVisibility();

      // 9. Pętla czasu rzeczywistego (GameEngine.Loop)
      loop = ctx.loop.create((dt) => {
        if (destroyed || screen !== 'play' || !session) return;
        const paused = modalOpen || (window.GameEngine && window.GameEngine.Stage.isPaused());
        if (!paused) {
          elapsedTime += dt;
          tickCameraKeyboard(dt);
          sil.tickSimulation(session, dt, simCallbacks);
          if (particles) particles.update(dt);
          if (camera) camera.update(dt);

          // Wykrycie zmiany fazy (np. start fali z timera lub jej zakończenie)
          if (session.defense.phase !== prevWavePhase) {
            prevWavePhase = session.defense.phase;
            if (prevWavePhase === 'active') {
              session.tool = 'units';
            }
            renderDock();
          }

          // Okresowe odświeżanie samych liczb w HUD (co 0.25s)
          hudAcc += dt;
          if (hudAcc >= 0.25) {
            hudAcc = 0;
            updateTopBarValues();
            updateDockAffordability();
            updateGuideVisibility();
            if (session.selectedUnitId || session.selectedStructId) {
              renderInspector();
            }
          }

          // Autozapis co 45s w czasie pokoju
          if (session.sessionStats.autosaveAccSec >= 45 && session.defense.phase === 'prep') {
            session.sessionStats.autosaveAccSec = 0;
            sil.saveAutosave(session);
          }
        }

        gfx.renderScene(canvasApi, session, {
          camera,
          particles,
          lighting: settings.showLighting ? lighting : null,
          pointer,
          time: elapsedTime,
          dt,
          canPlaceHere: (gx, gy) => sil.canPlaceStructure(session, session.selectedBlockId, gx, gy).ok
        });
      }, { maxDt: 0.05 });

      loop.start();
    }

    // Callbacki zdarzeń symulacji -> cząsteczki, wstrząs kamery, dźwięki, PR i DLC
    const simCallbacks = {
      onToast(msg) { ctx.toast(msg, 'info'); },
      onShoot() { playSfx('playTile', 5); },
      onHit(x, y, dmg, color) {
        const wx = x * ts + ts * 0.5;
        const wy = y * ts + ts * 0.3;
        if (particles) {
          particles.burst(wx, wy, { count: 6, speedMin: 35, speedMax: 110, colors: [color, '#ffffff'], lifeMin: 0.2, lifeMax: 0.45, sizeMin: 2, sizeMax: 3.5 });
          if (settings.showDamageNumbers) {
            particles.floatingText(wx, wy - 10, `-${dmg}`, { color, size: 13, life: 0.7 });
          }
        }
      },
      onDigComplete(x, y, tid, rewardTxt) {
        const wx = x * ts + ts * 0.5;
        const wy = y * ts + ts * 0.5;
        playSfx('playTile', 2);
        if (particles) {
          const col = tid === sil.TILES.ORE_GOLD ? '#fde047' : (tid === sil.TILES.ORE_IRON ? '#7dd3fc' : '#94a3b8');
          particles.burst(wx, wy, { count: 14, gravity: 240, colors: [col, '#64748b'], sizeMin: 2.5, sizeMax: 5 });
          if (rewardTxt && settings.showDamageNumbers) {
            particles.floatingText(wx, wy - 8, rewardTxt, { color: col, size: 13, life: 0.95 });
          }
        }
      },
      onEnemyKilled(e) {
        const wx = e.x * ts + ts * 0.5;
        const wy = e.y * ts + ts * 0.5;
        if (particles) {
          particles.burst(wx, wy, { count: 16, colors: ['#ef4444', '#fbbf24'], gravity: 180 });
          if (settings.showDamageNumbers) {
            particles.floatingText(wx, wy - 14, `+${e.reward} Złota`, { color: '#fde047', size: 13 });
          }
        }
      },
      onStructHit(st, rawDmg, isRam) {
        const wx = (st.x + st.w * 0.5) * ts;
        const wy = (st.y - st.h * 0.5 + 0.5) * ts;
        if (particles) {
          particles.burst(wx, wy, { count: isRam ? 12 : 5, colors: ['#94a3b8', '#d97706'], gravity: 260 });
        }
        if (isRam && camera) camera.addTrauma(0.28);
      },
      onStructDestroyed(st) {
        const wx = (st.x + st.w * 0.5) * ts;
        const wy = (st.y - st.h * 0.5 + 0.5) * ts;
        playSfx('playWarn');
        if (camera) camera.addTrauma(0.4);
        if (particles) particles.burst(wx, wy, { count: 24, colors: ['#cbd5e1', '#b45309', '#f97316'], gravity: 280 });
      },
      onExplosion(x, y) {
        const wx = x * ts + ts * 0.5;
        const wy = y * ts + ts * 0.5;
        playSfx('playLose');
        if (camera) camera.addTrauma(0.75);
        if (particles) {
          particles.ring(wx, wy, { startRadius: 10, endRadius: 96, color: '#fb923c', life: 0.45 });
          particles.burst(wx, wy, { count: 36, speedMin: 70, speedMax: 290, colors: ['#fef08a', '#f97316', '#ef4444'], gravity: 140 });
        }
      },
      onThroneHit(dmg) {
        if (camera) camera.addTrauma(0.35);
        const wx = (session.world.kingX + 0.5) * ts;
        const wy = (session.world.kingGroundY - 1.5) * ts;
        if (particles && settings.showDamageNumbers) {
          particles.floatingText(wx, wy, `Tron -${dmg}`, { color: '#f87171', size: 15 });
        }
      },
      onWaveStart(num, profileName) {
        playSfx('playWarn');
        ctx.toast(`Fala ${num}: ${profileName}!`, 'warn');
        updateTopBarValues();
        renderDock();
      },
      onWaveWon(clearedNum, bonusGold) {
        playSfx('playWin');
        ctx.fx.confetti({ count: 55 });

        let extraMsg = '';
        if (dlc) {
          const deltaSec = session.sessionStats.xpDeltaPlaySec || 0;
          const prRes = dlc.reportKoloniaProgress(session, deltaSec, { waveJustCleared: true });
          session.sessionStats.xpDeltaPlaySec = 0;
          session.dlcKeys = dlc.resolveUnlockedDlcKeys();
          if (prRes.prGranted > 0) extraMsg = ` · +${prRes.prGranted} PR`;
        }

        sil.saveAutosave(session);
        ctx.toast(`Fala ${clearedNum} odparta! +${bonusGold} Złota${extraMsg}`, 'ok');
        updateTopBarValues();
        renderDock();
      },
      onDefeat() {
        const metrics = dlc ? dlc.computeKoloniaSessionMetrics(session) : { rawScore: Math.round(session.resources.gold), wavesCleared: 0, totalKills: 0 };
        if (dlc) {
          dlc.reportKoloniaProgress(session, session.sessionStats.xpDeltaPlaySec || 0, { sessionEnded: true });
          session.sessionStats.xpDeltaPlaySec = 0;
        }
        try { localStorage.removeItem('mecepy_kolonia_autosave_v2'); } catch (_e) {}
        ctx.clearSession();

        ctx.lose({
          score: metrics.rawScore,
          title: `Tron Króla upadł na fali ${session.defense.waveNumber}`,
          subtitle: `Odparte fale: ${session.economy.progress.wavesCleared} · Pokonani wrogowie: ${session.economy.progress.totalKills} · Seed: ${session.world.config.seed}`,
          extraStats: [
            { label: 'Wynik', value: String(metrics.rawScore) },
            { label: 'Odparte fale', value: String(session.economy.progress.wavesCleared) },
            { label: 'Pokonani', value: String(session.economy.progress.totalKills) }
          ]
        });
      }
    };

    // =======================================================================
    // 5. AKTUALIZACJA HUD BEZ PRZEŁADOWYWANIA PRZYCISKÓW (PEWNE KLIKNIĘCIA)
    // =======================================================================
    function updateTopBarValues() {
      if (!topBarEl || !session) return;
      const res = session.resources;
      const rates = session.ratesPerMin;
      const def = session.defense;
      const isWave = def.phase === 'active';

      const setV = (k, val) => {
        const el = topBarEl.querySelector(`[data-v="${k}"]`);
        if (el) el.textContent = String(val);
      };
      const setR = (k, val) => {
        const el = topBarEl.querySelector(`[data-r="${k}"]`);
        if (!el) return;
        const n = Math.round(val || 0);
        el.textContent = n === 0 ? '' : (n > 0 ? `+${n}` : `${n}`);
        el.style.color = n < 0 ? '#f87171' : '#34d399';
      };

      setV('gold', Math.floor(res.gold));
      setV('wood', Math.floor(res.wood));
      setV('stone', Math.floor(res.stone));
      setV('iron', Math.floor(res.iron));
      setV('food', Math.floor(res.food));
      setR('gold', rates.gold);
      setR('wood', rates.wood);
      setR('stone', rates.stone);
      setR('iron', rates.iron);
      setR('food', rates.food);

      const foodWrap = topBarEl.querySelector('[data-wrap="food"]');
      if (foodWrap) foodWrap.classList.toggle('is-low', res.food < 20);

      const pop = session.units.filter((u) => u.hp > 0 && u.contractSec <= 0).length;
      const beds = sil.getBedsCapacity(session);
      setV('pop', `${pop}/${beds}`);
      setV('throne', `${Math.ceil(def.throne.hp)}`);

      // Stan fali i widoczność przycisków
      const pill = topBarEl.querySelector('[data-el="wave-pill"]');
      const delayBtn = topBarEl.querySelector('[data-top-act="delay"]');
      const callBtn = topBarEl.querySelector('[data-top-act="call-wave"]');
      const repairBtn = topBarEl.querySelector('[data-top-act="repair-all"]');

      if (pill) pill.classList.toggle('is-active', isWave);
      if (isWave) {
        const left = def.enemies.length + def.spawnQueue.length;
        setV('wave', `Fala ${def.waveNumber} · Wrogowie: ${left}`);
        if (delayBtn) delayBtn.style.display = 'none';
        if (callBtn) callBtn.style.display = 'none';
      } else {
        setV('wave', `Fala ${def.waveNumber} za ${formatTimer(def.prepRemainingSec)}`);
        if (delayBtn) {
          delayBtn.style.display = '';
          const cost = 30 + def.waveNumber * 10;
          delayBtn.textContent = `+30s (${cost})`;
          delayBtn.disabled = def.delaysUsed >= def.maxDelaysPerWave || res.gold < cost;
        }
        if (callBtn) callBtn.style.display = '';
      }

      const rep = sil.getRepairAllInfo(session);
      if (repairBtn) {
        repairBtn.style.display = rep.available ? '' : 'none';
        if (rep.available) setV('repair-txt', `Napraw (${rep.count})`);
      }

      // Synchronizacja wyniku z górnym paskiem konsoli MECEPY GRY
      if (dlc) {
        const m = dlc.computeKoloniaSessionMetrics(session);
        ctx.setScore(m.rawScore);
        ctx.setMoves(m.totalBlocksBuilt);
      }
    }

    function updateGuideVisibility() {
      if (!guideEl || !session) return;
      const g = session.guide;
      const allDone = g.steps.builtBlock && g.steps.dugTile && g.steps.startedWave && g.steps.wonWave;
      if (!settings.showTutorialHints || g.dismissed || allDone) {
        guideEl.style.display = 'none';
        return;
      }
      guideEl.style.display = '';
      guideEl.innerHTML = `
        <div class="kol-guide-head">
          <span>Szybki start (4 kroki)</span>
          <button type="button" class="kol-guide-close" data-guide-close="1" title="Ukryj">×</button>
        </div>
        <ul class="kol-guide-list">
          <li class="${g.steps.builtBlock ? 'is-done' : ''}">1. Postaw budowlę na siatce (np. Mur lub Schody)</li>
          <li class="${g.steps.dugTile ? 'is-done' : ''}">2. Wykop ziemię narzędziem Kop [2]</li>
          <li class="${g.steps.startedWave ? 'is-done' : ''}">3. Wywołaj atak przyciskiem „Szturm teraz”</li>
          <li class="${g.steps.wonWave ? 'is-done' : ''}">4. Odeprzyj 1. falę i zgarnij złoto</li>
        </ul>
      `;
      const closeBtn = guideEl.querySelector('[data-guide-close]');
      if (closeBtn) {
        closeBtn.addEventListener('click', () => {
          session.guide.dismissed = true;
          updateGuideVisibility();
        });
      }
    }

    // =======================================================================
    // 6. DOLNY DOK (BUDUJ / KOP / LUDZIE / INSPEKCJA / ROZBIERZ)
    // =======================================================================
    function renderDock() {
      if (!dockEl || !session) return;
      const isWave = session.defense.phase === 'active';
      const tool = session.tool;

      const toolsHtml = `
        <div class="kol-tool-bar">
          <button type="button" class="kol-tool-btn ${tool === 'build' ? 'is-active' : ''}" data-set-tool="build" ${isWave ? 'disabled' : ''}>${gfx.renderIconSvg('build', 14)} Buduj [1]</button>
          <button type="button" class="kol-tool-btn ${tool === 'dig' ? 'is-active' : ''}" data-set-tool="dig" ${isWave ? 'disabled' : ''}>${gfx.renderIconSvg('pickaxe', 14)} Kop [2]</button>
          <button type="button" class="kol-tool-btn ${tool === 'units' ? 'is-active' : ''}" data-set-tool="units">${gfx.renderIconSvg('people', 14)} ${isWave ? 'Najemnicy [3]' : 'Ludzie [3]'}</button>
          <button type="button" class="kol-tool-btn ${tool === 'inspect' ? 'is-active' : ''}" data-set-tool="inspect">${gfx.renderIconSvg('book', 14)} Inspekcja [4]</button>
          <button type="button" class="kol-tool-btn ${tool === 'salvage' ? 'is-active' : ''}" data-set-tool="salvage" ${isWave ? 'disabled' : ''}>${gfx.renderIconSvg('trash', 14)} Rozbierz [5]</button>
        </div>
      `;

      let rightTopHtml = '';
      let contentHtml = '';
      let hintText = '';

      if (tool === 'build' && !isWave) {
        const cats = [
          { id: 'obrona',    label: 'Obrona' },
          { id: 'przejscia', label: 'Schody i Szyby' },
          { id: 'kolonia',   label: 'Kolonia' },
          { id: 'dlc',       label: 'Dodatki DLC' }
        ];
        rightTopHtml = `
          <div class="kol-cat-bar">
            ${cats.map((c) => `<button type="button" class="kol-cat-chip ${session.buildCat === c.id ? 'is-active' : ''}" data-set-cat="${c.id}">${c.label}</button>`).join('')}
            <button type="button" class="kol-btn kol-btn-sm" data-dock-act="rotate" title="Obróć kierunek schodów i kolców (R)">${gfx.renderIconSvg('rotate', 13)} Obróć (${session.buildDir === 1 ? 'Prawo' : 'Lewo'})</button>
          </div>
        `;

        const list = sil.BLOCKS.filter((b) => b.cat === session.buildCat);
        contentHtml = `<div class="kol-cards-row">${list.map((b) => {
          const unlocked = sil.isDlcUnlocked(session, b.dlcKey);
          const thumb = gfx.getStructureThumbnail(b.id, b.w, b.h, session.buildDir);
          const sel = session.selectedBlockId === b.id;
          return `
            <button type="button" class="kol-item-card ${sel ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}" data-pick-block="${b.id}" ${!unlocked ? 'disabled' : ''}>
              <div class="kol-item-thumb"><img src="${thumb}" alt="" /></div>
              <div class="kol-item-info">
                <div class="kol-item-name">${esc(b.name)}</div>
                <div class="kol-item-cost">${unlocked ? costHtml(b.cost) : '<span style="color:#fbbf24;">Zablokowane DLC</span>'}</div>
              </div>
            </button>
          `;
        }).join('')}</div>`;

        const activeDef = sil.BLOCK_MAP.get(session.selectedBlockId);
        hintText = activeDef
          ? `<strong>${esc(activeDef.name)}:</strong> ${esc(activeDef.desc)}`
          : 'Kliknij kafelek na mapie, aby postawić wybraną budowlę.';
      } else if (tool === 'units') {
        const list = sil.UNITS.filter((u) => (isWave ? u.group === 'merc' : true));
        contentHtml = `<div class="kol-cards-row">${list.map((u) => {
          const isMerc = u.group === 'merc';
          return `
            <button type="button" class="kol-item-card" data-recruit-unit="${u.id}" style="${isMerc ? 'border-color:rgba(244,63,94,0.45);' : ''}">
              <div class="kol-item-thumb">${gfx.renderIconSvg(isMerc ? 'sword' : (u.group === 'army' ? 'shield' : 'people'), 20)}</div>
              <div class="kol-item-info">
                <div class="kol-item-name">${esc(u.name)}</div>
                <div class="kol-item-cost">${costHtml(u.cost)}</div>
              </div>
            </button>
          `;
        }).join('')}</div>`;
        hintText = isWave
          ? 'Podczas fali możesz wzywać Najemników na 60-sekundowe wsparcie za Złoto.'
          : 'Rekrutuj robotników, górników, rolników oraz żołnierzy. Łucznicy sami wchodzą po schodach na mury!';
      } else if (tool === 'dig') {
        hintText = 'Przytrzymaj lewy przycisk myszy na ziemi lub skale i przeciągnij prostokąt — górnicy oraz robotnicy sami tam zejdą i wykopią tunel.';
      } else if (tool === 'inspect') {
        hintText = 'Kliknij dowolnego mieszkańca, żołnierza albo budowlę na mapie, aby sprawdzić jego stan, HP i dostępne akcje (np. otwarcie bramy).';
      } else if (tool === 'salvage') {
        hintText = 'Kliknij wybraną budowlę na mapie, aby ją rozebrać i odzyskać 65% kosztów surowców.';
      }

      dockEl.innerHTML = `
        <div class="kol-dock-top">${toolsHtml}${rightTopHtml}</div>
        ${contentHtml}
        <div class="kol-dock-hint"><span>${hintText}</span><span>WASD / PPM: kamera · Kółko: zoom · R: obrót</span></div>
      `;
      updateDockAffordability();
    }

    function updateDockAffordability() {
      if (!dockEl || !session) return;
      dockEl.querySelectorAll('[data-pick-block]').forEach((btn) => {
        const def = sil.BLOCK_MAP.get(btn.dataset.pickBlock);
        if (!def) return;
        const poor = !canAffordQuick(session.resources, def.cost);
        btn.classList.toggle('is-poor', poor);
      });
      dockEl.querySelectorAll('[data-recruit-unit]').forEach((btn) => {
        const def = sil.UNIT_MAP.get(btn.dataset.recruitUnit);
        if (!def) return;
        const poor = !canAffordQuick(session.resources, def.cost);
        btn.classList.toggle('is-poor', poor);
      });
    }

    function canAffordQuick(res, cost) {
      if (!cost) return true;
      for (const k in cost) {
        if ((res[k] || 0) < cost[k]) return false;
      }
      return true;
    }

    function renderInspector() {
      if (!inspectorEl || !session) return;
      const u = session.selectedUnitId ? session.units.find((x) => x.id === session.selectedUnitId && x.hp > 0) : null;
      const st = session.selectedStructId ? session.world.structures.get(session.selectedStructId) : null;

      if (!u && !st) {
        inspectorEl.style.display = 'none';
        return;
      }

      inspectorEl.style.display = 'flex';

      if (u) {
        const uDef = sil.UNIT_MAP.get(u.role) || { name: u.role, dmg: 10 };
        inspectorEl.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:0.9rem;color:#7dd3fc;">${esc(u.name)} · ${esc(uDef.name)}</strong>
            <button type="button" class="kol-guide-close" data-insp-act="close">×</button>
          </div>
          <div style="font-size:0.77rem;color:#cbd5e1;">
            Zdrowie: <strong>${Math.ceil(u.hp)} / ${u.maxHp}</strong> · Atak: <strong>${uDef.dmg}</strong> · Zabójstwa: <strong>${u.kills || 0}</strong>
          </div>
          <div style="font-size:0.77rem;color:#fde68a;">Zadanie AI: <strong>${esc(u.stateLabel || 'Gotowy')}</strong></div>
          ${u.contractSec > 0 ? `<div style="font-size:0.75rem;color:#fda4af;">Pozostały kontrakt: ${Math.ceil(u.contractSec)}s</div>` : ''}
          <div style="display:flex;gap:6px;">
            <button type="button" class="kol-btn kol-btn-sm" data-insp-act="focus-unit">Pokaż na mapie</button>
          </div>
        `;
      } else if (st) {
        const bDef = sil.BLOCK_MAP.get(st.defId) || { name: st.defId, desc: '' };
        const isWave = session.defense.phase === 'active';
        inspectorEl.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:0.9rem;color:#fde68a;">${esc(bDef.name)}</strong>
            <button type="button" class="kol-guide-close" data-insp-act="close">×</button>
          </div>
          <div style="font-size:0.77rem;color:#cbd5e1;">
            Wytrzymałość: <strong>${Math.ceil(st.hp)} / ${st.maxHp}</strong> · Pancerz: <strong>${bDef.armor || 0}</strong>
          </div>
          <div style="font-size:0.74rem;color:#94a3b8;">${esc(bDef.desc)}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${bDef.isGate ? `<button type="button" class="kol-btn kol-btn-sm" data-insp-act="toggle-gate">${st.isOpen ? 'Zamknij bramę' : 'Otwórz bramę'}</button>` : ''}
            ${bDef.rotatable && !isWave ? `<button type="button" class="kol-btn kol-btn-sm" data-insp-act="rotate-struct">Obróć</button>` : ''}
            ${!isWave ? `<button type="button" class="kol-btn kol-btn-sm kol-btn-red" data-insp-act="salvage-struct">Rozbierz (+65%)</button>` : ''}
          </div>
        `;
      }
    }

    function openInGameModal() {
      if (modalEl) return;
      modalOpen = true;
      modalEl = document.createElement('div');
      modalEl.className = 'kol-modal-bg';
      modalEl.innerHTML = `
        <div class="kol-modal-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h3 style="margin:0;font-size:1rem;">Menu i ustawienia kolonii</h3>
            <button type="button" class="kol-btn kol-btn-sm" data-mod-act="close">Wznów grę</button>
          </div>
          ${buildSettingsFieldsHtml()}
          <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:6px;border-top:1px solid rgba(148,163,184,0.18);">
            <button type="button" class="kol-btn kol-btn-sm" data-mod-act="export">${gfx.renderIconSvg('save', 14)} Zapisz plik (.json)</button>
            <button type="button" class="kol-btn kol-btn-sm" data-mod-act="import">${gfx.renderIconSvg('upload', 14)} Wczytaj (.json)</button>
            <button type="button" class="kol-btn kol-btn-sm kol-btn-red" data-mod-act="main-menu">Menu główne</button>
          </div>
        </div>
      `;
      shell.appendChild(modalEl);
      bindSettingsInputs(modalEl);

      modalEl.addEventListener('click', (e) => {
        if (e.target === modalEl) { closeInGameModal(); return; }
        const btn = e.target.closest('[data-mod-act]');
        if (!btn) return;
        const act = btn.dataset.modAct;
        if (act === 'close') closeInGameModal();
        else if (act === 'export') {
          const r = sil.exportSaveFile(session);
          ctx.toast(r.ok ? `Zapisano: ${r.filename}` : r.reason, r.ok ? 'ok' : 'error');
        } else if (act === 'import') {
          closeInGameModal();
          fileInput.click();
        } else if (act === 'main-menu') {
          sil.saveAutosave(session);
          closeInGameModal();
          renderMenu('home');
        }
      });
    }

    function closeInGameModal() {
      if (modalEl) { modalEl.remove(); modalEl = null; }
      modalOpen = false;
    }

    // =======================================================================
    // 7. OBSŁUGA ZDARZEŃ HUD, KAMERY, MYSZY I KLAWIATURY
    // =======================================================================
    function bindTopBarEvents(el) {
      el.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-top-act]');
        if (!btn || !session) return;
        const act = btn.dataset.topAct;

        if (act === 'call-wave') {
          const r = sil.startWaveNow(session, simCallbacks);
          if (!r.ok) {
            playSfx('playError');
            ctx.toast(r.reason, 'warn');
          } else {
            // Lekko przesuń uwagę na front, jeśli kamera jest daleko po lewej
            updateTopBarValues();
            renderDock();
          }
        } else if (act === 'delay') {
          const r = sil.delayWave(session);
          if (r.ok) {
            playSfx('playClick');
            ctx.toast(`Opóźniono falę o +${r.addedSec}s.`, 'info');
            updateTopBarValues();
          } else {
            playSfx('playError');
            ctx.toast(r.reason, 'warn');
          }
        } else if (act === 'repair-all') {
          const r = sil.repairAllStructures(session);
          if (r.ok) {
            playSfx('playTile', 4);
            ctx.toast(`Naprawiono ${r.repaired} uszkodzonych budowli.`, 'ok');
            updateTopBarValues();
          } else {
            playSfx('playError');
            ctx.toast(r.reason, 'warn');
          }
        } else if (act === 'export') {
          const r = sil.exportSaveFile(session);
          playSfx(r.ok ? 'playClick' : 'playError');
          ctx.toast(r.ok ? `Zapisano: ${r.filename}` : r.reason, r.ok ? 'ok' : 'error');
        } else if (act === 'open-modal') {
          playSfx('playClick');
          openInGameModal();
        }
      });
    }

    function bindCamPadEvents(el) {
      el.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-cam-act]');
        if (!btn || !camera || !session) return;
        const act = btn.dataset.camAct;
        playSfx('playClick');
        if (act === 'king') {
          camera.setPosition(Math.max(camera.width * 0.5, 13 * ts), (session.world.kingGroundY - 2) * ts);
        } else if (act === 'front') {
          let fx = 24;
          if (session.defense.enemies.length > 0) {
            fx = session.defense.enemies[0].x - 3;
          } else {
            session.world.structures.forEach((st) => { if (st.x > fx) fx = st.x; });
          }
          camera.setPosition(fx * ts, (session.world.kingGroundY - 2) * ts);
        } else if (act === 'zoom-in') {
          camera.setZoom(camera.zoom + 0.18);
        } else if (act === 'zoom-out') {
          camera.setZoom(camera.zoom - 0.18);
        }
      });
    }

    function bindDockEvents(el) {
      el.addEventListener('click', (e) => {
        if (!session) return;

        const toolBtn = e.target.closest('[data-set-tool]');
        if (toolBtn) {
          session.tool = toolBtn.dataset.setTool;
          playSfx('playClick');
          renderDock();
          return;
        }
        const catBtn = e.target.closest('[data-set-cat]');
        if (catBtn) {
          session.buildCat = catBtn.dataset.setCat;
          const first = sil.BLOCKS.find((b) => b.cat === session.buildCat && sil.isDlcUnlocked(session, b.dlcKey));
          if (first) {
            session.selectedBlockId = first.id;
            session.selectedBlockDef = first;
          }
          playSfx('playTabSwitch');
          renderDock();
          return;
        }
        const dockAct = e.target.closest('[data-dock-act]');
        if (dockAct && dockAct.dataset.dockAct === 'rotate') {
          session.buildDir = session.buildDir === 1 ? -1 : 1;
          playSfx('playClick');
          renderDock();
          return;
        }
        const blockBtn = e.target.closest('[data-pick-block]');
        if (blockBtn) {
          const def = sil.BLOCK_MAP.get(blockBtn.dataset.pickBlock);
          if (def) {
            session.selectedBlockId = def.id;
            session.selectedBlockDef = def;
            session.tool = 'build';
            playSfx('playClick');
            renderDock();
          }
          return;
        }
        const recBtn = e.target.closest('[data-recruit-unit]');
        if (recBtn) {
          const r = sil.recruitUnit(session, recBtn.dataset.recruitUnit, {
            onRecruit(u) {
              if (particles) {
                particles.burst(u.x * ts + ts * 0.5, u.y * ts + ts * 0.5, { count: 14, colors: ['#38bdf8', '#fde047'] });
              }
            }
          });
          if (r.ok) {
            playSfx('playTile', 4);
            ctx.toast(`Zrekrutowano: ${r.unit.name} (${sil.UNIT_MAP.get(r.unit.role).name})`, 'ok');
            updateTopBarValues();
            updateDockAffordability();
          } else {
            playSfx('playError');
            ctx.toast(r.reason, 'warn');
          }
        }
      });
    }

    function bindInspectorEvents(el) {
      el.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-insp-act]');
        if (!btn || !session) return;
        const act = btn.dataset.inspAct;

        if (act === 'close') {
          session.selectedUnitId = null;
          session.selectedStructId = null;
          renderInspector();
        } else if (act === 'focus-unit' && camera) {
          const u = session.units.find((x) => x.id === session.selectedUnitId);
          if (u) camera.setPosition(u.x * ts, u.y * ts);
        } else if (act === 'toggle-gate') {
          const r = sil.toggleGateAt(session, session.selectedStructId);
          if (r.ok) {
            playSfx('playClick');
            renderInspector();
          }
        } else if (act === 'rotate-struct') {
          const st = session.world.structures.get(session.selectedStructId);
          if (st) {
            const r = sil.rotateStructureAt(session, st.x, st.y);
            if (r.ok) { playSfx('playClick'); renderInspector(); }
          }
        } else if (act === 'salvage-struct') {
          const st = session.world.structures.get(session.selectedStructId);
          if (st) {
            const r = sil.salvageStructureAt(session, st.x, st.y);
            if (r.ok) {
              playSfx('playTile', 1);
              ctx.toast('Rozebrano budowlę (+65% zwrotu).', 'info');
              updateTopBarValues();
              renderInspector();
            }
          }
        }
      });
    }

    function updatePointerTile(canvas, e) {
      if (!camera || !canvasApi) return;
      const rect = canvas.getBoundingClientRect();
      const sx = (e.clientX - rect.left) * (canvasApi.width / Math.max(1, rect.width));
      const sy = (e.clientY - rect.top) * (canvasApi.height / Math.max(1, rect.height));
      const wp = camera.screenToWorld(sx, sy);
      pointer.worldX = wp.x / ts;
      pointer.worldY = wp.y / ts;
    }

    function bindCanvasPointerEvents(canvas) {
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      canvas.addEventListener('pointerdown', (e) => {
        if (!session || modalOpen) return;
        updatePointerTile(canvas, e);
        pointer.inside = true;

        if (e.button === 2 || e.button === 1) {
          pointer.panning = true;
          pointer.panX = e.clientX;
          pointer.panY = e.clientY;
          return;
        }
        if (e.button !== 0) return;

        const gx = Math.floor(pointer.worldX);
        const gy = Math.floor(pointer.worldY);

        if (session.tool === 'build') {
          const r = sil.placeStructure(session, session.selectedBlockId, gx, gy, session.buildDir, {
            onBuild(st) {
              if (particles) {
                particles.burst((st.x + st.w * 0.5) * ts, (st.y - st.h * 0.5 + 0.5) * ts, {
                  count: 14, colors: ['#fde047', '#cbd5e1'], gravity: 180
                });
              }
            }
          });
          if (r.ok) {
            playSfx('playTile', 3);
            updateTopBarValues();
            updateDockAffordability();
            updateGuideVisibility();
          } else {
            playSfx('playError');
            ctx.toast(r.reason, 'warn');
          }
          return;
        }

        if (session.tool === 'dig') {
          if (session.defense.phase === 'active') {
            ctx.toast('Kopanie jest wstrzymane podczas aktywnej fali.', 'warn');
            return;
          }
          pointer.digDragging = true;
          pointer.digStartX = gx;
          pointer.digStartY = gy;
          return;
        }

        if (session.tool === 'salvage') {
          const r = sil.salvageStructureAt(session, gx, gy);
          if (r.ok) {
            playSfx('playTile', 1);
            ctx.toast('Rozebrano budowlę (+65% surowców).', 'info');
            updateTopBarValues();
            renderInspector();
          } else {
            playSfx('playError');
            if (r.reason) ctx.toast(r.reason, 'warn');
          }
          return;
        }

        // Tryb Inspekcji (lub domyślne kliknięcie w trybie Ludzie)
        let hitUnit = null;
        for (let i = 0; i < session.units.length; i++) {
          const u = session.units[i];
          if (u.hp > 0 && Math.hypot(u.x + 0.5 - pointer.worldX, u.y + 0.5 - pointer.worldY) < 0.85) {
            hitUnit = u;
            break;
          }
        }
        if (hitUnit) {
          session.selectedUnitId = hitUnit.id;
          session.selectedStructId = null;
          playSfx('playClick');
          renderInspector();
          return;
        }
        const st = sil.getStructureAt(session.world, gx, gy);
        if (st) {
          session.selectedStructId = st.uid;
          session.selectedUnitId = null;
          playSfx('playClick');
          renderInspector();
        } else {
          session.selectedUnitId = null;
          session.selectedStructId = null;
          renderInspector();
        }
      });

      canvas.addEventListener('pointermove', (e) => {
        if (!session) return;
        pointer.inside = true;
        if (pointer.panning && camera) {
          const dx = (e.clientX - pointer.panX) / camera.zoom;
          const dy = (e.clientY - pointer.panY) / camera.zoom;
          camera.setPosition(camera.x - dx * settings.cameraSpeed, camera.y - dy * settings.cameraSpeed);
          pointer.panX = e.clientX;
          pointer.panY = e.clientY;
        }
        updatePointerTile(canvas, e);
      });

      const finishPointer = () => {
        pointer.panning = false;
        if (pointer.digDragging && session) {
          pointer.digDragging = false;
          const r = sil.addDigRect(session, pointer.digStartX, pointer.digStartY, Math.floor(pointer.worldX), Math.floor(pointer.worldY));
          if (r.ok && r.added > 0) {
            playSfx('playFlag', true);
            ctx.toast(`Wyznaczono do wykopania: ${r.added} pól. Górnicy ruszają!`, 'ok');
            updateGuideVisibility();
          }
        }
      };

      canvas.addEventListener('pointerup', finishPointer);
      canvas.addEventListener('pointerleave', () => {
        pointer.inside = false;
        finishPointer();
      });

      canvas.addEventListener('wheel', (e) => {
        if (!camera || modalOpen) return;
        e.preventDefault();
        const nextZoom = camera.zoom + (e.deltaY > 0 ? -0.12 : 0.12);
        camera.setZoom(nextZoom);
      }, { passive: false });
    }

    function tickCameraKeyboard(dt) {
      if (!camera) return;
      const spd = (520 * settings.cameraSpeed) / camera.zoom;
      let dx = 0;
      let dy = 0;
      if (keysDown.has('a') || keysDown.has('arrowleft')) dx -= 1;
      if (keysDown.has('d') || keysDown.has('arrowright')) dx += 1;
      if (keysDown.has('w') || keysDown.has('arrowup')) dy -= 1;
      if (keysDown.has('s') || keysDown.has('arrowdown')) dy += 1;
      if (dx !== 0 || dy !== 0) {
        camera.setPosition(camera.x + dx * spd * dt, camera.y + dy * spd * dt);
      }
    }

    ctx.on(document, 'keydown', (e) => {
      if (destroyed || screen !== 'play' || !session || modalOpen) return;
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      keysDown.add(k);

      const isWave = session.defense.phase === 'active';
      if (k === 'r' && !isWave) {
        session.buildDir = session.buildDir === 1 ? -1 : 1;
        playSfx('playClick');
        renderDock();
      } else if (k === '1' && !isWave) {
        session.tool = 'build';
        renderDock();
      } else if (k === '2' && !isWave) {
        session.tool = 'dig';
        renderDock();
      } else if (k === '3') {
        session.tool = 'units';
        renderDock();
      } else if (k === '4') {
        session.tool = 'inspect';
        renderDock();
      } else if (k === '5' && !isWave) {
        session.tool = 'salvage';
        renderDock();
      }
    });

    ctx.on(document, 'keyup', (e) => {
      keysDown.delete(String(e.key || '').toLowerCase());
    });

    ctx.addCleanup(() => {
      destroyed = true;
      if (session && session.defense.phase !== 'defeat') {
        sil.saveAutosave(session);
      }
      teardownGameplay();
    });

    // Jeśli gracz kliknął „Wznów” z paska zapisanych partii konsoli, wznów bezpośrednio!
    if (initialSavedData && sil.getAutosaveSummary()) {
      const resumed = sil.loadAutosave();
      if (resumed.ok && resumed.session) {
        startGameplay(resumed.session);
      } else {
        renderMenu('home');
      }
    } else {
      renderMenu('home');
    }

    return {
      pause() { if (loop) loop.pause(); },
      resume() { if (loop) loop.resume(); },
      getSaveData() {
        if (!session || session.defense.phase === 'defeat') return null;
        sil.saveAutosave(session);
        return {
          data: { autosave: true },
          summary: `Fala ${session.defense.waveNumber} · Ludzie: ${session.units.length} · Złoto: ${Math.floor(session.resources.gold)}`
        };
      },
      unmount() {
        destroyed = true;
        if (session && session.defense.phase !== 'defeat') {
          sil.saveAutosave(session);
        }
        teardownGameplay();
      }
    };
  }

  // =========================================================================
  // 8. REJESTRACJA W UNIWERSALNYM SILNIKU GIER (window.GameEngine)
  // =========================================================================
  GameEngine.register(GAME_ID, {
    _instance: null,

    mount(ctx, savedData) {
      ctx.setHudConfig({ showScore: true, showTime: true, showMoves: true, showBest: true });
      ctx.input.showTouchPad(false);
      ctx.setUndoAvailable(false);
      ctx.setHintAvailable(false);
      ctx.setSubbar(null);

      ctx.board.innerHTML = '<div class="mg-empty">Ładowanie modułów Średniowiecznej Kolonii Króla...</div>';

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

    pause() {
      if (this._instance && typeof this._instance.pause === 'function') this._instance.pause();
    },

    resume() {
      if (this._instance && typeof this._instance.resume === 'function') this._instance.resume();
    },

    getSaveData() {
      if (this._instance && typeof this._instance.getSaveData === 'function') {
        return this._instance.getSaveData();
      }
      return null;
    },

    unmount() {
      if (this._instance && typeof this._instance.unmount === 'function') {
        this._instance.unmount();
      }
      this._instance = null;
    }
  });
})();
