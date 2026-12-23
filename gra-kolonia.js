/* ==========================================================================
   # MODUŁ: gra-kolonia.js
   # ETAP: Etap 5 — Zapis, DLC i spięcie rdzenia (Waga 5 / Kontroler główny)
   # ZAKRES: Główny kontroler gry „Średniowieczna Kolonia Króla (2D)” łączący
             wszystkie 12 modułów w płaskiej strukturze Gry/ z GameEngine v2.0:
             dynamiczny loader podmodułów, pełna pętla czasu rzeczywistego,
             renderer Canvas 2D w przekroju bocznym (wzgórza, podziemny
             blindness, Lighting2D, Tron Króla po lewej, front po prawej,
             drabiny, kładki, pociski, fizyka chwytu People Playground),
             intuicyjny przełącznik interfejsu (Menu Budowania z filtrami i
             podfiltrami ról / Menu Interakcji z kartą inspekcji i awansów
             ludzi oraz budynków / kontekstowy Tryb Walki z najemnikami),
             obsługa kamery, tutorialu z powrotem w dowolnym momencie,
             eksportu/importu .json, raportowania uczciwego XP oraz pełne
             sprzątanie zasobów przy wyjściu z gry.
   # ZALEŻNOŚCI: Dynamicznie dociąga z katalogu Gry/ (lub ścieżki skryptu):
                 gra-kolonia-jednostki.js, gra-kolonia-wrogowie.js,
                 gra-kolonia-obrona-katalog.js, gra-kolonia-swiat.js,
                 gra-kolonia-ekonomia.js, gra-kolonia-obrona.js,
                 gra-kolonia-ai.js, gra-kolonia-fizyka-chwyt.js,
                 gra-kolonia-menu.js, gra-kolonia-tutorial.js,
                 gra-kolonia-zapis.js, gra-kolonia-dlc.js.
   # SEKCJE:
     - [01] Stałe kontrolera, lista modułów loadera i tryby UI
     - [02] Dynamiczny loader 12 modułów (płaska struktura Gry/)
     - [03] Wektorowe ikony SVG (zero emoji) i izolowane style CSS HUD (kol-ui-)
     - [04] Fabryka sesji nowej kolonii i startowy garnizon przy Tronie Króla
     - [05] Renderer Canvas 2D (teren, blindness, Lighting2D, byty, fizyka)
     - [06] Obsługa kamery, myszy, skrótów klawiszowych, kopania i chwytania
     - [07] Panel HUD: górny pasek zasobów/fali, przełącznik trybów UI i dolny dok
     - [08] Menu Budowania (filtry + podfiltry ról + rekrutacja), Menu Interakcji
            (karta mieszkańca/budynku i awanse) oraz Tryb Walki (najemnicy)
     - [09] Główna instancja gry, pętla czasu rzeczywistego i integracja tutorialu
     - [10] Rejestracja w GameEngine v2.0 i eksport window.KoloniaGra
   ========================================================================== */
(function () {
  'use strict';

  const GAME_ID = 'kolonia';
  const GAME_TITLE = 'Średniowieczna Kolonia Króla';
  const STYLE_TAG_ID = 'kol-ui-hud-styles';

  // -------------------------------------------------------------------------
  // [01] STAŁE KONTROLERA, LISTA MODUŁÓW LOADERA I TRYBY UI
  // -------------------------------------------------------------------------
  const MODULE_MANIFEST = Object.freeze([
    { file: 'gra-kolonia-jednostki.js',      globalName: 'KoloniaJednostki' },
    { file: 'gra-kolonia-wrogowie.js',       globalName: 'KoloniaWrogowie' },
    { file: 'gra-kolonia-obrona-katalog.js', globalName: 'KoloniaObronaKatalog' },
    { file: 'gra-kolonia-swiat.js',          globalName: 'KoloniaSwiat' },
    { file: 'gra-kolonia-ekonomia.js',       globalName: 'KoloniaEkonomia' },
    { file: 'gra-kolonia-obrona.js',         globalName: 'KoloniaObrona' },
    { file: 'gra-kolonia-ai.js',             globalName: 'KoloniaAI' },
    { file: 'gra-kolonia-fizyka-chwyt.js',   globalName: 'KoloniaFizykaChwyt' },
    { file: 'gra-kolonia-menu.js',           globalName: 'KoloniaMenu' },
    { file: 'gra-kolonia-tutorial.js',       globalName: 'KoloniaTutorial' },
    { file: 'gra-kolonia-zapis.js',          globalName: 'KoloniaZapis' },
    { file: 'gra-kolonia-dlc.js',            globalName: 'KoloniaDLC' }
  ]);

  const UI_MODES = Object.freeze({
    BUILD:    'build',    // Menu Budowania z filtrami i narzędziami
    INTERACT: 'interact', // Menu Interakcji z ludźmi (inspekcja, role, awanse) i obiektami
    COMBAT:   'combat'    // Kontekstowy Tryb Walki (najemnicy, stan tronu, fale, AI)
  });

  const BUILD_TOOLS = Object.freeze({
    PLACE:   'place',   // Stawianie wybranego obiektu z katalogu
    DIG:     'dig',     // Zaznaczanie prostokąta do kopania (mgła odkrycia)
    GRAB:    'grab',    // Chwytanie i wyrywanie w stylu People Playground
    ROTATE:  'rotate',  // Obracanie istniejącej konstrukcji
    SALVAGE: 'salvage', // Rozbiórka konstrukcji ze zwrotem surowców
    RECRUIT: 'recruit'  // Szkolenie nowych mieszkańców i żołnierzy
  });

  function detectBaseDirectory() {
    try {
      const current = document.currentScript;
      if (current && current.src) {
        return current.src.substring(0, current.src.lastIndexOf('/') + 1);
      }
      const scripts = document.getElementsByTagName('script');
      for (let i = scripts.length - 1; i >= 0; i--) {
        const src = scripts[i].src || '';
        if (src.indexOf('gra-kolonia.js') >= 0) {
          return src.substring(0, src.lastIndexOf('/') + 1);
        }
      }
    } catch (_err) {}
    return 'Gry/';
  }

  const BASE_DIR = detectBaseDirectory();

  // -------------------------------------------------------------------------
  // [02] DYNAMICZNY LOADER 12 MODUŁÓW (PŁASKA STRUKTURA Gry/)
  // -------------------------------------------------------------------------
  const loadedScriptPromises = new Map();

  function loadSingleScript(src) {
    if (loadedScriptPromises.has(src)) {
      return loadedScriptPromises.get(src);
    }
    const promise = new Promise((resolve, reject) => {
      const existing = Array.from(document.getElementsByTagName('script')).find(
        (s) => s.src && s.src.indexOf(src) >= 0
      );
      if (existing && existing.getAttribute('data-kol-loaded') === '1') {
        resolve();
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.async = false;
      script.onload = () => {
        script.setAttribute('data-kol-loaded', '1');
        resolve();
      };
      script.onerror = () => {
        loadedScriptPromises.delete(src);
        reject(new Error(`Nie udało się załadować modułu: ${src}`));
      };
      document.head.appendChild(script);
    });
    loadedScriptPromises.set(src, promise);
    return promise;
  }

  async function ensureAllModulesLoaded(onProgress) {
    for (let i = 0; i < MODULE_MANIFEST.length; i++) {
      const mod = MODULE_MANIFEST[i];
      if (!window[mod.globalName]) {
        if (typeof onProgress === 'function') {
          onProgress(i + 1, MODULE_MANIFEST.length, mod.file);
        }
        await loadSingleScript(`${BASE_DIR}${mod.file}`);
      }
    }
  }

  // -------------------------------------------------------------------------
  // [03] WEKTOROWE IKONY SVG (ZERO EMOJI) I IZOLOWANE STYLE CSS HUD (kol-ui-)
  // -------------------------------------------------------------------------
  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function formatSec(sec) {
    const s = Math.max(0, Math.ceil(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function formatCostInline(cost) {
    if (!cost) return 'Darmowe';
    const parts = [];
    if (cost.crowns) parts.push(`${cost.crowns} Kor.`);
    if (cost.wood)   parts.push(`${cost.wood} Dr.`);
    if (cost.stone)  parts.push(`${cost.stone} Kam.`);
    if (cost.ore)    parts.push(`${cost.ore} Rud.`);
    if (cost.food)   parts.push(`${cost.food} Żyw.`);
    return parts.length ? parts.join(' · ') : 'Darmowe';
  }

  function hudIconSvg(name, size = 15) {
    const s = Math.max(12, Math.min(36, Number(size) || 15));
    const c = `width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`;
    switch (name) {
      case 'build':    return `<svg ${c}><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`;
      case 'users':    return `<svg ${c}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;
      case 'swords':   return `<svg ${c}><polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" y1="19" x2="19" y2="13"/><line x1="16" y1="16" x2="20" y2="20"/><line x1="19" y1="21" x2="21" y2="19"/></svg>`;
      case 'pickaxe':  return `<svg ${c}><path d="M14.5 5.5L18.5 9.5"/><path d="M4 20l11-11"/><path d="M12 3c4 0 7 3 7 7"/></svg>`;
      case 'hand':     return `<svg ${c}><path d="M18 11V6a2 2 0 0 0-4 0v4"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M6 14a6 6 0 0 0 12 0v-3"/></svg>`;
      case 'rotate':   return `<svg ${c}><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`;
      case 'trash':    return `<svg ${c}><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>`;
      case 'wrench':   return `<svg ${c}><path d="M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8l7.1-7.1 2.5 2.5"/></svg>`;
      case 'clock':    return `<svg ${c}><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
      case 'crown':    return `<svg ${c}><path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18z"/><line x1="4" y1="21" x2="20" y2="21"/></svg>`;
      case 'settings': return `<svg ${c}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c0 .69.4 1.31 1.02 1.58.16.07.33.11.49.11H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;
      case 'save':     return `<svg ${c}><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`;
      case 'book':     return `<svg ${c}><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`;
      case 'plus':     return `<svg ${c}><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
      case 'arrow-up': return `<svg ${c}><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>`;
      case 'shield':   return `<svg ${c}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`;
      default:         return `<svg ${c}><circle cx="12" cy="12" r="8"/></svg>`;
    }
  }

  function ensureHudStyles() {
    if (document.getElementById(STYLE_TAG_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_TAG_ID;
    style.textContent = `
      .kol-ui-shell {
        position: relative;
        width: 100%;
        height: 100%;
        min-height: 580px;
        overflow: hidden;
        background: #090d16;
        color: #f1f5f9;
        font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
        user-select: none;
        box-sizing: border-box;
      }
      .kol-ui-shell * { box-sizing: border-box; }
      .kol-ui-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
        cursor: crosshair;
      }
      .kol-ui-topbar {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        z-index: 25;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        padding: 8px 12px;
        background: linear-gradient(180deg, rgba(8, 12, 22, 0.94) 0%, rgba(15, 23, 42, 0.86) 100%);
        border-bottom: 1px solid rgba(148, 163, 184, 0.24);
        backdrop-filter: blur(6px);
      }
      .kol-ui-res-group, .kol-ui-wave-group, .kol-ui-top-actions {
        display: flex;
        align-items: center;
        gap: 7px;
        flex-wrap: wrap;
      }
      .kol-ui-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 9px;
        border-radius: 8px;
        background: rgba(30, 41, 59, 0.82);
        border: 1px solid rgba(148, 163, 184, 0.22);
        font-size: 12px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      .kol-ui-pill .lbl { color: #94a3b8; font-weight: 500; }
      .kol-ui-pill .rate { font-size: 10.5px; color: #34d399; }
      .kol-ui-pill.is-warn { border-color: rgba(248, 113, 113, 0.65); color: #fecaca; }
      .kol-ui-pill.is-gold { border-color: rgba(251, 191, 36, 0.5); color: #fde68a; }
      .kol-ui-pill.is-wave-active {
        background: rgba(153, 27, 27, 0.68);
        border-color: rgba(248, 113, 113, 0.8);
        color: #fee2e2;
      }
      .kol-ui-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 5px 10px;
        border-radius: 7px;
        border: 1px solid rgba(148, 163, 184, 0.3);
        background: rgba(30, 41, 59, 0.9);
        color: #f8fafc;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.12s ease, border-color 0.12s ease;
      }
      .kol-ui-btn:hover:not(:disabled) {
        background: rgba(51, 65, 85, 0.96);
        border-color: #fbbf24;
      }
      .kol-ui-btn:disabled { opacity: 0.42; cursor: not-allowed; }
      .kol-ui-btn-gold {
        background: linear-gradient(135deg, #d97706, #b45309);
        border-color: rgba(253, 224, 71, 0.6);
        color: #fffbeb;
      }
      .kol-ui-btn-emerald {
        background: linear-gradient(135deg, #059669, #047857);
        border-color: rgba(110, 231, 183, 0.6);
        color: #ecfdf5;
      }
      .kol-ui-btn-crimson {
        background: linear-gradient(135deg, #dc2626, #991b1b);
        border-color: rgba(252, 165, 165, 0.6);
        color: #fef2f2;
      }
      .kol-ui-btn.is-active {
        background: rgba(14, 116, 144, 0.65);
        border-color: #38bdf8;
        color: #ffffff;
      }
      .kol-ui-bottom-dock {
        position: absolute;
        left: 10px;
        right: 10px;
        bottom: 10px;
        z-index: 26;
        background: rgba(12, 18, 32, 0.93);
        border: 1px solid rgba(148, 163, 184, 0.28);
        border-radius: 13px;
        padding: 10px 12px;
        backdrop-filter: blur(8px);
        box-shadow: 0 18px 44px rgba(0, 0, 0, 0.62);
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .kol-ui-dock-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        border-bottom: 1px solid rgba(148, 163, 184, 0.18);
        padding-bottom: 7px;
      }
      .kol-ui-mode-tabs, .kol-ui-filter-row, .kol-ui-tool-row {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .kol-ui-mode-tab {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border-radius: 8px;
        border: 1px solid rgba(148, 163, 184, 0.28);
        background: rgba(30, 41, 59, 0.72);
        color: #cbd5e1;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
      }
      .kol-ui-mode-tab.is-active {
        background: rgba(217, 119, 6, 0.34);
        border-color: #fbbf24;
        color: #fef3c7;
      }
      .kol-ui-mode-tab.is-combat.is-active {
        background: rgba(185, 28, 28, 0.55);
        border-color: #f87171;
        color: #fee2e2;
      }
      .kol-ui-cards-strip {
        display: flex;
        align-items: stretch;
        gap: 8px;
        overflow-x: auto;
        padding-bottom: 3px;
      }
      .kol-ui-card {
        flex: 0 0 166px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 5px;
        padding: 8px 9px;
        border-radius: 9px;
        border: 1px solid rgba(148, 163, 184, 0.24);
        background: rgba(30, 41, 59, 0.78);
        color: #f1f5f9;
        text-align: left;
        cursor: pointer;
        transition: border-color 0.12s ease, transform 0.1s ease;
      }
      .kol-ui-card:hover:not(:disabled) {
        border-color: #fbbf24;
        transform: translateY(-1px);
      }
      .kol-ui-card.is-selected {
        border-color: #38bdf8;
        background: rgba(14, 116, 144, 0.34);
      }
      .kol-ui-card.is-locked {
        opacity: 0.48;
        cursor: not-allowed;
      }
      .kol-ui-card-top {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .kol-ui-card-name {
        font-size: 12px;
        font-weight: 700;
        line-height: 1.2;
      }
      .kol-ui-card-badge {
        font-size: 9.5px;
        font-weight: 700;
        letter-spacing: 0.05em;
        color: #fbbf24;
      }
      .kol-ui-card-cost {
        font-size: 10.5px;
        color: #cbd5e1;
      }
      .kol-ui-card-warn {
        font-size: 10px;
        color: #fca5a5;
        line-height: 1.25;
      }
      .kol-ui-inspector-wrap {
        display: grid;
        grid-template-columns: minmax(240px, 340px) 1fr;
        gap: 12px;
        align-items: start;
      }
      .kol-ui-inspector-box {
        background: rgba(15, 23, 42, 0.88);
        border: 1px solid rgba(56, 189, 248, 0.36);
        border-radius: 10px;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .kol-ui-stat-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 6px;
        font-size: 11px;
      }
      .kol-ui-stat-cell {
        padding: 5px 7px;
        border-radius: 6px;
        background: rgba(30, 41, 59, 0.72);
        border: 1px solid rgba(148, 163, 184, 0.16);
      }
      .kol-ui-stat-cell span { display: block; color: #94a3b8; font-size: 10px; }
      .kol-ui-stat-cell strong { color: #f8fafc; font-size: 12px; }
      .kol-ui-toast-bar {
        position: absolute;
        top: 56px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 38;
        padding: 8px 14px;
        border-radius: 9px;
        background: rgba(15, 23, 42, 0.94);
        border: 1px solid rgba(251, 191, 36, 0.55);
        color: #fef3c7;
        font-size: 12.5px;
        font-weight: 600;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55);
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.2s ease;
      }
      .kol-ui-toast-bar.is-visible { opacity: 1; }
      .kol-ui-defeat-overlay {
        position: absolute;
        inset: 0;
        z-index: 55;
        background: rgba(8, 10, 18, 0.84);
        backdrop-filter: blur(6px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
      }
      .kol-ui-defeat-card {
        max-width: 520px;
        width: 100%;
        background: #0f172a;
        border: 1px solid rgba(248, 113, 113, 0.55);
        border-radius: 14px;
        padding: 22px 24px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.75);
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .kol-ui-loader {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 10px;
        background: #090d16;
        color: #f8fafc;
        font-size: 14px;
      }
      @media (max-width: 820px) {
        .kol-ui-inspector-wrap { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }

  // -------------------------------------------------------------------------
  // [04] FABRYKA SESJI NOWEJ KOLONII I STARTOWY GARNIZON PRZY TRONIE KRÓLA
  // -------------------------------------------------------------------------
  function createFreshColonySession(worldConfig, settings) {
    const sw = window.KoloniaSwiat;
    const ecoMod = window.KoloniaEkonomia;
    const obrMod = window.KoloniaObrona;
    const uMod = window.KoloniaJednostki;
    const catMod = window.KoloniaObronaKatalog;
    const aiMod = window.KoloniaAI;
    const physMod = window.KoloniaFizykaChwyt;
    const dlcMod = window.KoloniaDLC;

    const world = sw.createWorld(worldConfig);
    const rng = sw.createPrng(world.config.seedInt);
    const economy = ecoMod.createEconomyState({
      difficulty: world.config.difficulty,
      dlcKeys: dlcMod ? dlcMod.resolveUnlockedDlcKeys() : []
    });
    const defense = obrMod.createDefenseState({
      waveTempoMult: world.config.waveTempoMult,
      rng: () => rng.next()
    });

    // Nowa gra ZAWSZE tworzy czystą pamięć Adaptacyjnego AI (reset od zera)
    const ai = aiMod.resetAiMemory(aiMod.createAiState());
    aiMod.buildKingFlowField(world, ai);
    const physics = physMod.createPhysicsState();

    // Startowa infrastruktura przy Tronie Króla po lewej stronie
    const placeInstant = (blockId, offsetFromKing) => {
      const def = catMod.getBlock(blockId);
      if (!def) return null;
      const gx = Math.min(world.enemySpawnZone.startX - 10, world.kingZone.endX + offsetFromKing);
      const gy = (world.surfaceY[gx] || world.kingZone.groundY) - 1;
      const inst = catMod.createBlockInstance(blockId, {
        gridX: gx,
        gridY: gy,
        isUnderConstruction: false
      });
      sw.registerStructureOnGrid(world, inst, def);
      return inst;
    };

    placeInstant('cottage_beds', 2);
    placeInstant('cottage_beds', 5);
    placeInstant('farm_wheat', 9);
    placeInstant('wall_wood', 18);
    placeInstant('gate_wood', 19);

    // Startowa załoga kolonii (budowniczy, rolnik, górnik, pikinier, łucznik)
    const units = [];
    const spawnStarter = (unitId, offsetFromKing) => {
      const gx = Math.min(world.enemySpawnZone.startX - 10, world.kingZone.endX + offsetFromKing);
      const gy = (world.surfaceY[gx] || world.kingZone.groundY) - 1;
      units.push(uMod.createUnitInstance(unitId, { x: gx, y: gy, rng: () => rng.next() }));
    };

    spawnStarter('peasant_worker', 3);
    spawnStarter('farmer', 10);
    spawnStarter('miner', 13);
    spawnStarter('pikeman', 17);
    spawnStarter('archer', 16);

    if (dlcMod) dlcMod.syncDlcToEconomy(economy);
    ecoMod.computeStorageCapacities(economy, world);
    ecoMod.reconcileHousingAndAssignments(economy, world, units);
    ecoMod.evaluateProgressionUnlocks(economy);
    sw.refreshVisibility(world, units);

    const ts = sw.TILE_SIZE;
    return {
      isTutorialSandbox: false,
      world,
      economy,
      defense,
      units,
      ai,
      physics,
      rng,
      settings,
      camera: {
        x: Math.max(0, (world.kingZone.throneX - 2) * ts),
        y: Math.max(0, (world.kingZone.groundY - 12) * ts),
        zoom: 1.0
      },
      uiMode: UI_MODES.BUILD,
      uiState: {
        mode: UI_MODES.BUILD,
        buildFilter: 'defense',
        roleSubfilter: 'all_roles',
        selectedBlockId: 'wall_wood',
        selectedOrientation: 0,
        selectedUnitUid: null,
        selectedStructureUid: null,
        tool: BUILD_TOOLS.PLACE
      },
      sessionStats: {
        sessionStartedAt: Date.now(),
        xpDeltaPlaySec: 0,
        lastAutosaveSec: 0,
        lastXpCommitSec: 0,
        lastXpReportText: ''
      }
    };
  }

  // -------------------------------------------------------------------------
  // [05] RENDERER CANVAS 2D (TEREN, BLINDNESS, LIGHTING2D, BYTY, FIZYKA)
  // -------------------------------------------------------------------------
  function renderWorldCanvas(canvas, session, pointerState) {
    const ctx = canvas.getContext('2d');
    if (!ctx || !session || !session.world) return;

    const sw = window.KoloniaSwiat;
    const cat = window.KoloniaObronaKatalog;
    const uMod = window.KoloniaJednostki;
    const eMod = window.KoloniaWrogowie;
    const physMod = window.KoloniaFizykaChwyt;

    const world = session.world;
    const defense = session.defense;
    const ai = session.ai;
    const cam = session.camera;
    const settings = session.settings || {};
    const lightMode = Boolean(settings.lightAnimations);
    const ts = world.tileSize || sw.TILE_SIZE;

    const viewW = canvas.clientWidth || 960;
    const viewH = canvas.clientHeight || 580;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const needW = Math.round(viewW * dpr);
    const needH = Math.round(viewH * dpr);
    if (canvas.width !== needW || canvas.height !== needH) {
      canvas.width = needW;
      canvas.height = needH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Niebo reagujące na fazę walki
    const isWave = Boolean(defense && defense.phase === 'active');
    const sky = ctx.createLinearGradient(0, 0, 0, viewH);
    if (isWave) {
      sky.addColorStop(0, '#140b16');
      sky.addColorStop(0.55, '#331524');
      sky.addColorStop(1, '#1b1420');
    } else {
      sky.addColorStop(0, '#0f172a');
      sky.addColorStop(0.52, '#1e3a5f');
      sky.addColorStop(1, '#334155');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewW, viewH);

    // 2. Transformacja kamery
    ctx.save();
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    const minTileX = Math.max(0, Math.floor(cam.x / ts) - 1);
    const maxTileX = Math.min(world.width - 1, Math.ceil((cam.x + viewW / cam.zoom) / ts) + 1);
    const minTileY = Math.max(0, Math.floor(cam.y / ts) - 1);
    const maxTileY = Math.min(world.height - 1, Math.ceil((cam.y + viewH / cam.zoom) / ts) + 1);

    // 3. Kafelki terenu i podziemna mgła odkrycia (blindness)
    for (let y = minTileY; y <= maxTileY; y++) {
      for (let x = minTileX; x <= maxTileX; x++) {
        const px = x * ts;
        const py = y * ts;
        const fogState = world.getFog(x, y);

        if (world.config.undergroundBlindness && fogState === sw.FOG.HIDDEN) {
          ctx.fillStyle = '#070a12';
          ctx.fillRect(px, py, ts + 0.5, ts + 0.5);
          continue;
        }

        const tid = world.getTile(x, y);
        if (tid !== sw.TILES.AIR) {
          const meta = sw.TILE_META[tid];
          if (meta) {
            ctx.fillStyle = meta.color;
            ctx.fillRect(px, py, ts + 0.5, ts + 0.5);

            if (meta.topColor) {
              ctx.fillStyle = meta.topColor;
              ctx.fillRect(px, py, ts + 0.5, 6);
            }
            if (meta.oreTint) {
              ctx.fillStyle = meta.oreTint;
              ctx.fillRect(px + 6, py + 7, 7, 7);
              ctx.fillRect(px + 18, py + 16, 6, 6);
              ctx.fillRect(px + 9, py + 21, 5, 4);
            }
            if (tid === sw.TILES.WATER) {
              ctx.fillStyle = 'rgba(125, 211, 252, 0.35)';
              ctx.fillRect(px, py + 2, ts, 4);
            }
          }
        } else if (y > (world.surfaceY[x] || 26)) {
          // Odkopany tunel podziemny (ciemne tło jaskini)
          ctx.fillStyle = '#181c28';
          ctx.fillRect(px, py, ts + 0.5, ts + 0.5);
        }

        // Przyciemnienie zbadanej, ale nieobserwowanej strefy pod ziemią
        if (world.config.undergroundBlindness && fogState === sw.FOG.EXPLORED) {
          ctx.fillStyle = 'rgba(4, 7, 15, 0.45)';
          ctx.fillRect(px, py, ts + 0.5, ts + 0.5);
        }
      }
    }

    // 4. Opcjonalna siatka budowania
    if (settings.showGrid !== false && session.uiMode === UI_MODES.BUILD) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1 / cam.zoom;
      ctx.beginPath();
      for (let x = minTileX; x <= maxTileX; x++) {
        ctx.moveTo(x * ts, minTileY * ts);
        ctx.lineTo(x * ts, (maxTileY + 1) * ts);
      }
      for (let y = minTileY; y <= maxTileY; y++) {
        ctx.moveTo(minTileX * ts, y * ts);
        ctx.lineTo((maxTileX + 1) * ts, y * ts);
      }
      ctx.stroke();
    }

    // 5. Zlecenia kopania
    if (world.digOrders && world.digOrders.size > 0) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
      ctx.lineWidth = 1.5 / cam.zoom;
      world.digOrders.forEach((ord) => {
        if (ord.x < minTileX || ord.x > maxTileX || ord.y < minTileY || ord.y > maxTileY) return;
        ctx.fillRect(ord.x * ts + 2, ord.y * ts + 2, ts - 4, ts - 4);
        ctx.strokeRect(ord.x * ts + 2, ord.y * ts + 2, ts - 4, ts - 4);
      });
    }

    // 6. Tron Króla na stałe po lewej stronie
    const tx = world.kingZone.throneX * ts;
    const ty = world.kingZone.throneY * ts;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(tx - ts * 1.1, ty - ts * 2.1, ts * 3.2, ts * 3.1);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.strokeRect(tx - ts * 1.1, ty - ts * 2.1, ts * 3.2, ts * 3.1);
    // Złota korona i postać Króla
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(tx + 4, ty - 14, 24, 34);
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(tx + 16, ty - 22, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(tx + 7, ty - 28);
    ctx.lineTo(tx + 10, ty - 38);
    ctx.lineTo(tx + 16, ty - 31);
    ctx.lineTo(tx + 22, ty - 38);
    ctx.lineTo(tx + 25, ty - 28);
    ctx.closePath();
    ctx.fill();

    // Pasek HP Tronu Króla
    if (defense && defense.throne) {
      const hpRatio = clampNum(defense.throne.hp / Math.max(1, defense.throne.maxHp), 0, 1, 1);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(tx - 26, ty - ts * 2.55, 84, 8);
      ctx.fillStyle = hpRatio > 0.45 ? '#fbbf24' : '#ef4444';
      ctx.fillRect(tx - 25, ty - ts * 2.55 + 1, 82 * hpRatio, 6);
    }

    // Oznaczenie strefy natarcia wrogów po prawej stronie
    const ex = world.enemySpawnZone.spawnX * ts;
    const ey = (world.enemySpawnZone.groundY - 2) * ts;
    ctx.fillStyle = 'rgba(220, 38, 38, 0.85)';
    ctx.fillRect(ex, ey - 38, 4, 68);
    ctx.beginPath();
    ctx.moveTo(ex + 4, ey - 36);
    ctx.lineTo(ex - 26, ey - 24);
    ctx.lineTo(ex + 4, ey - 12);
    ctx.closePath();
    ctx.fill();

    // 7. Konstrukcje na siatce (z podświetleniem zaznaczonej, HP, budową i światłem)
    const lights = [];
    world.structures.forEach((st) => {
      const def = cat ? cat.getBlock(st.defId) : null;
      if (!def) return;
      const bw = (def.widthTiles || 1) * ts;
      const bh = (def.heightTiles || 1) * ts;
      const bx = st.gridX * ts;
      const by = (st.gridY - (def.heightTiles || 1) + 1) * ts;

      if (bx + bw < cam.x - ts || bx > cam.x + viewW / cam.zoom + ts) return;

      ctx.save();
      if (st.isUnderConstruction) ctx.globalAlpha = 0.55;
      ctx.fillStyle = def.visual.primary;
      ctx.fillRect(bx + 1, by + 1, bw - 2, bh - 2);
      ctx.strokeStyle = session.uiState.selectedStructureUid === st.uid ? '#38bdf8' : def.visual.secondary;
      ctx.lineWidth = session.uiState.selectedStructureUid === st.uid ? 2.5 : 1.5;
      ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);

      // Akcent detalu (brama otwarta/zamknięta, orientacja, symbol)
      if (def.material === 'gate') {
        ctx.fillStyle = st.isOpen ? 'rgba(15,23,42,0.35)' : def.visual.secondary;
        ctx.fillRect(bx + 5, by + 5, bw - 10, bh - 6);
        if (!st.isOpen) {
          ctx.strokeStyle = def.visual.accent;
          ctx.beginPath();
          ctx.moveTo(bx + bw * 0.5, by + 6);
          ctx.lineTo(bx + bw * 0.5, by + bh - 2);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = def.visual.accent;
        ctx.fillRect(bx + 4, by + 4, Math.min(10, bw - 8), 4);
      }

      if (def.rotatable) {
        ctx.fillStyle = '#f8fafc';
        const dirSign = st.orientation === 180 ? -1 : 1;
        const cx = bx + bw * 0.5;
        const cy = by + bh * 0.5;
        ctx.beginPath();
        ctx.moveTo(cx + dirSign * 6, cy);
        ctx.lineTo(cx - dirSign * 4, cy - 4);
        ctx.lineTo(cx - dirSign * 4, cy + 4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Pasek budowy lub pasek uszkodzeń HP
      if (st.isUnderConstruction) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(bx + 2, by - 7, bw - 4, 5);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(bx + 3, by - 6, (bw - 6) * clampNum(st.buildProgress, 0, 1, 0), 3);
      } else if (st.hp < st.maxHp) {
        const r = clampNum(st.hp / Math.max(1, st.maxHp), 0, 1, 0);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(bx + 2, by - 7, bw - 4, 5);
        ctx.fillStyle = r > 0.5 ? '#22c55e' : (r > 0.25 ? '#eab308' : '#ef4444');
        ctx.fillRect(bx + 3, by - 6, (bw - 6) * r, 3);
      }

      if (def.lighting && !st.isUnderConstruction && !lightMode) {
        lights.push({
          x: bx + bw * 0.5,
          y: by + bh * 0.4,
          r: def.lighting.radius * ts,
          color: def.lighting.color,
          flicker: def.lighting.flicker
        });
      }
    });

    // 8. Taktyczne obiekty wroga: drabiny na murach i kładki na fosach
    if (ai && ai.ladders) {
      ai.ladders.forEach((lad) => {
        const lx = lad.x * ts + 8;
        const topY = lad.topY * ts;
        const botY = (lad.baseY + 1) * ts;
        ctx.strokeStyle = lad.reinforced ? '#cbd5e1' : '#d97706';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(lx, topY);
        ctx.lineTo(lx, botY);
        ctx.moveTo(lx + 12, topY);
        ctx.lineTo(lx + 12, botY);
        for (let ry = topY + 6; ry < botY; ry += 10) {
          ctx.moveTo(lx, ry);
          ctx.lineTo(lx + 12, ry);
        }
        ctx.stroke();
      });
    }
    if (ai && ai.bridges) {
      ctx.fillStyle = '#92400e';
      ai.bridges.forEach((br) => {
        ctx.fillRect(br.x * ts, br.y * ts + ts - 8, ts, 8);
      });
    }

    // 9. Własne jednostki kolonii i najemnicy
    if (Array.isArray(session.units)) {
      session.units.forEach((u) => {
        if (!u || u.state === 'dead') return;
        const def = uMod ? uMod.getUnit(u.defId) : null;
        const ux = u.x * ts + ts * 0.5;
        const uy = u.y * ts + ts * 0.5;
        const accent = def ? def.visual.accent : '#38bdf8';
        const bodyCol = def ? def.visual.secondary : '#1e293b';
        const isSelected = session.uiState.selectedUnitUid === u.uid;

        ctx.save();
        ctx.translate(ux, uy);
        if (u.dragState && u.dragState.angle) {
          ctx.rotate(u.dragState.angle);
        }

        if (isSelected) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, -2, 16, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Tułów i głowa
        ctx.fillStyle = bodyCol;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.8;
        ctx.fillRect(-7, -4, 14, 15);
        ctx.strokeRect(-7, -4, 14, 15);
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(0, -10, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.fillRect(-6, -15, 12, 3.5);
        ctx.restore();

        // Pasek HP / kontraktu najemnika
        if (u.hp < u.maxHp) {
          const r = clampNum(u.hp / Math.max(1, u.maxHp), 0, 1, 1);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(ux - 11, uy - 23, 22, 4);
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(ux - 10, uy - 22, 20 * r, 2);
        }
        if (u.contractRemainingSec !== null && u.contractTotalSec > 0) {
          const cr = clampNum(u.contractRemainingSec / u.contractTotalSec, 0, 1, 0);
          ctx.fillStyle = '#4c0519';
          ctx.fillRect(ux - 11, uy - 28, 22, 3);
          ctx.fillStyle = '#f43f5e';
          ctx.fillRect(ux - 11, uy - 28, 22 * cr, 3);
        }
      });
    }

    // 10. Jednostki wroga nacierające ze wschodu
    if (defense && Array.isArray(defense.enemies)) {
      defense.enemies.forEach((e) => {
        if (!e || e.state === 'dead') return;
        const def = eMod ? eMod.getEnemy(e.defId) : null;
        const exPx = e.x * ts + ts * 0.5;
        const eyPx = e.y * ts + ts * 0.5;
        const prim = def ? def.visual.primary : '#ef4444';
        const sec = def ? def.visual.secondary : '#1f2937';
        const isBig = def && (def.archetype === 'siege' || def.archetype === 'boss');

        ctx.fillStyle = sec;
        ctx.strokeStyle = prim;
        ctx.lineWidth = isBig ? 2.4 : 1.7;
        const w = isBig ? 24 : 14;
        const h = isBig ? 22 : 15;
        ctx.fillRect(exPx - w * 0.5, eyPx - h + 11, w, h);
        ctx.strokeRect(exPx - w * 0.5, eyPx - h + 11, w, h);

        ctx.fillStyle = '#fca5a5';
        ctx.beginPath();
        ctx.arc(exPx, eyPx - h + 5, isBig ? 7 : 5, 0, Math.PI * 2);
        ctx.fill();

        const hpR = clampNum(e.hp / Math.max(1, e.maxHp), 0, 1, 1);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(exPx - 12, eyPx - h - 7, 24, 4);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(exPx - 11, eyPx - h - 6, 22 * hpR, 2);
      });
    }

    // 11. Fizyka chwytu (People Playground): luźne bloki, podgląd kratki, lina sprężyny, kurz i cytaty
    if (physMod && session.physics) {
      const ov = physMod.getRenderOverlayData(session.physics, session.units);

      ov.snapPreviews.forEach((sp) => {
        const sx = sp.gridX * ts;
        const sy = (sp.gridY - sp.heightTiles + 1) * ts;
        ctx.strokeStyle = sp.isFallback ? 'rgba(148, 163, 184, 0.7)' : 'rgba(52, 211, 153, 0.9)';
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 2;
        ctx.strokeRect(sx + 1, sy + 1, sp.widthTiles * ts - 2, sp.heightTiles * ts - 2);
        ctx.setLineDash([]);
      });

      ov.looseBlocks.forEach((lb) => {
        const def = cat ? cat.getBlock(lb.defId) : null;
        if (!def) return;
        const bw = lb.widthTiles * ts;
        const bh = lb.heightTiles * ts;
        ctx.save();
        ctx.translate(lb.x * ts + ts * 0.5, lb.y * ts + ts * 0.5);
        ctx.rotate(lb.angle || 0);
        ctx.fillStyle = def.visual.primary;
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.fillRect(-bw * 0.5, -bh * 0.5, bw, bh);
        ctx.strokeRect(-bw * 0.5, -bh * 0.5, bw, bh);
        ctx.restore();
      });

      if (ov.tether) {
        ctx.strokeStyle = ov.tether.color;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(ov.tether.fromX * ts + ts * 0.5, ov.tether.fromY * ts + ts * 0.5);
        ctx.lineTo(ov.tether.toX * ts + ts * 0.5, ov.tether.toY * ts + ts * 0.5);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (ov.tearRing && ov.tearRing.progress > 0.05) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(
          ov.tearRing.gridX * ts + ts * 0.5,
          ov.tearRing.gridY * ts + ts * 0.5,
          ts * 0.65,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * ov.tearRing.progress
        );
        ctx.stroke();
      }

      ov.particles.forEach((pt) => {
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = clampNum(pt.ttl / pt.maxTtl, 0, 1, 0.5);
        ctx.fillRect(pt.x * ts, pt.y * ts, pt.size, pt.size);
      });
      ctx.globalAlpha = 1;

      if (settings.showGrabQuotes !== false) {
        ctx.font = '600 11px Segoe UI, sans-serif';
        ov.speechBubbles.forEach((b) => {
          const bx = b.x * ts + ts * 0.5;
          const by = b.y * ts;
          const tw = ctx.measureText(b.text).width + 12;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
          ctx.fillRect(bx - tw * 0.5, by - 16, tw, 18);
          ctx.strokeStyle = b.color;
          ctx.lineWidth = 1;
          ctx.strokeRect(bx - tw * 0.5, by - 16, tw, 18);
          ctx.fillStyle = '#f8fafc';
          ctx.textAlign = 'center';
          ctx.fillText(b.text, bx, by - 4);
        });
      }
    }

    // 12. Pociski (wieże + jednostki)
    const drawProj = (p) => {
      ctx.fillStyle = p.color || '#fde047';
      ctx.beginPath();
      ctx.arc(p.x * ts + ts * 0.5, p.y * ts + ts * 0.5, 3.4, 0, Math.PI * 2);
      ctx.fill();
    };
    if (defense && defense.projectiles) defense.projectiles.forEach(drawProj);
    if (ai && ai.unitProjectiles) ai.unitProjectiles.forEach(drawProj);

    // 13. Warstwa oświetlenia Lighting2D (pochodnie, mennice, kuźnie, szyby)
    if (lights.length > 0) {
      const flick = 0.92 + Math.sin(performance.now() * 0.012) * 0.08;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      lights.forEach((l) => {
        const rad = l.flicker ? l.r * flick : l.r;
        const grad = ctx.createRadialGradient(l.x, l.y, 2, l.x, l.y, rad);
        grad.addColorStop(0, 'rgba(251, 191, 36, 0.24)');
        grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(l.x, l.y, rad, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }

    // 14. Podgląd stawiania klocka lub prostokąta kopania pod kursorem
    if (pointerState && pointerState.inside && !isWave && session.uiMode === UI_MODES.BUILD) {
      if (session.uiState.tool === BUILD_TOOLS.PLACE && cat) {
        const def = cat.getBlock(session.uiState.selectedBlockId);
        if (def) {
          const gx = Math.floor(pointerState.worldX);
          const gy = Math.floor(pointerState.worldY);
          const check = sw.canPlaceStructure(world, def, gx, gy, { isWaveActive: isWave });
          const bx = gx * ts;
          const by = (gy - (def.heightTiles || 1) + 1) * ts;
          ctx.fillStyle = check.ok ? 'rgba(52, 211, 153, 0.32)' : 'rgba(239, 68, 68, 0.34)';
          ctx.strokeStyle = check.ok ? '#34d399' : '#f87171';
          ctx.lineWidth = 2;
          ctx.fillRect(bx, by, (def.widthTiles || 1) * ts, (def.heightTiles || 1) * ts);
          ctx.strokeRect(bx, by, (def.widthTiles || 1) * ts, (def.heightTiles || 1) * ts);
        }
      } else if (session.uiState.tool === BUILD_TOOLS.DIG && pointerState.digDragging) {
        const x1 = Math.min(pointerState.digStartX, Math.floor(pointerState.worldX));
        const x2 = Math.max(pointerState.digStartX, Math.floor(pointerState.worldX));
        const y1 = Math.min(pointerState.digStartY, Math.floor(pointerState.worldY));
        const y2 = Math.max(pointerState.digStartY, Math.floor(pointerState.worldY));
        ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.fillRect(x1 * ts, y1 * ts, (x2 - x1 + 1) * ts, (y2 - y1 + 1) * ts);
        ctx.strokeRect(x1 * ts, y1 * ts, (x2 - x1 + 1) * ts, (y2 - y1 + 1) * ts);
      }
    }

    // 15. Unoszące się teksty bitewne i powiadomienia świata
    if (settings.showDamageNumbers !== false && defense && defense.floatingTexts) {
      ctx.font = '700 12px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      defense.floatingTexts.forEach((ft) => {
        ctx.globalAlpha = clampNum(ft.ttl / Math.max(0.1, ft.maxTtl), 0, 1, 1);
        ctx.fillStyle = ft.color || '#f8fafc';
        ctx.fillText(ft.text, ft.x * ts + ts * 0.5, ft.y * ts);
      });
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // [06] OBSŁUGA KAMERY, MYSZY, SKRÓTÓW KLAWISZOWYCH, KOPANIA I CHWYTANIA
  // -------------------------------------------------------------------------
  function screenToWorldTile(canvas, session, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = session.camera;
    const ts = session.world ? session.world.tileSize : 32;
    return {
      worldX: (cam.x + sx / cam.zoom) / ts,
      worldY: (cam.y + sy / cam.zoom) / ts
    };
  }

  function clampCamera(canvas, session) {
    if (!session || !session.world) return;
    const cam = session.camera;
    const ts = session.world.tileSize || 32;
    const viewW = (canvas.clientWidth || 960) / cam.zoom;
    const viewH = (canvas.clientHeight || 580) / cam.zoom;
    const maxX = Math.max(0, session.world.width * ts - viewW);
    const maxY = Math.max(0, session.world.height * ts - viewH);
    cam.x = clampNum(cam.x, -40, maxX + 40, 0);
    cam.y = clampNum(cam.y, -40, maxY + 40, 0);
  }

  // -------------------------------------------------------------------------
  // [07] PANEL HUD: GÓRNY PASEK ZASOBÓW/FALI, PRZEŁĄCZNIK TRYBÓW UI I DOLNY DOK
  // -------------------------------------------------------------------------
  function buildTopBarHtml(session) {
    const ecoMod = window.KoloniaEkonomia;
    const obrMod = window.KoloniaObrona;
    const ecoSnap = ecoMod.getEconomySnapshot(session.economy);
    const defSnap = obrMod.getDefenseHudSnapshot(session.defense, session.world, session.economy);

    const stock = ecoSnap.stock;
    const rates = ecoSnap.ratesPerMin;
    const foodWarn = ecoSnap.report.foodShortage || stock.food < 20;
    const bedWarn = ecoSnap.beds.free <= 0 && ecoSnap.beds.occupied < ecoSnap.population.civil + ecoSnap.population.military;

    const waveControlHtml = defSnap.isWaveActive
      ? `<span class="kol-ui-pill is-wave-active">${hudIconSvg('swords', 14)} FALA ${defSnap.waveNumber}: ${escHtml(defSnap.waveProfileName)} · Wrogowie: ${defSnap.enemiesAlive}</span>`
      : `<span class="kol-ui-pill is-gold">${hudIconSvg('clock', 14)} Fala ${defSnap.waveNumber} za ${formatSec(defSnap.prepRemainingSec)}</span>
         <button type="button" class="kol-ui-btn" data-hud-act="delay-wave" ${defSnap.delays.remainingForWave <= 0 ? 'disabled' : ''} title="Opóźnij nadejście fali za Korony">
           +${defSnap.delays.stepSec}s (${defSnap.delayCost} Kor. · lim. ${defSnap.delays.remainingForWave}/${defSnap.delays.limitForWave})
         </button>
         <button type="button" class="kol-ui-btn kol-ui-btn-crimson" data-hud-act="call-wave" title="Wywołaj falę wcześniej za premię Koron">Szturm teraz</button>`;

    const repairBtnHtml = defSnap.repairAll.available
      ? `<button type="button" class="kol-ui-btn kol-ui-btn-emerald" data-hud-act="repair-all" title="Jednorazowa naprawa uszkodzonych i zniszczonych konstrukcji">
           ${hudIconSvg('wrench', 14)} Napraw wszystko (${defSnap.repairAll.totalItems} · ${formatCostInline(defSnap.repairAll.cost)})
         </button>`
      : '';

    return `
      <div class="kol-ui-res-group">
        <span class="kol-ui-pill is-gold">${hudIconSvg('crown', 14)} ${Math.floor(stock.crowns)} <span class="rate">+${rates.crowns}/m</span></span>
        <span class="kol-ui-pill"><span class="lbl">Dr.</span> ${Math.floor(stock.wood)} <span class="rate">+${rates.wood}/m</span></span>
        <span class="kol-ui-pill"><span class="lbl">Kam.</span> ${Math.floor(stock.stone)} <span class="rate">+${rates.stone}/m</span></span>
        <span class="kol-ui-pill"><span class="lbl">Rud.</span> ${Math.floor(stock.ore)} <span class="rate">+${rates.ore}/m</span></span>
        <span class="kol-ui-pill ${foodWarn ? 'is-warn' : ''}"><span class="lbl">Żyw.</span> ${Math.floor(stock.food)} <span class="rate">+${rates.food}/m</span></span>
        <span class="kol-ui-pill ${bedWarn ? 'is-warn' : ''}">${hudIconSvg('users', 13)} ${ecoSnap.population.total} · Łóżka ${ecoSnap.beds.occupied}/${ecoSnap.beds.total}</span>
        <span class="kol-ui-pill" title="Wytrzymałość Tronu Króla po lewej">${hudIconSvg('shield', 13)} Tron ${Math.ceil(defSnap.throne.hp)}/${defSnap.throne.maxHp}</span>
      </div>

      <div class="kol-ui-wave-group">
        ${waveControlHtml}
        ${repairBtnHtml}
      </div>

      <div class="kol-ui-top-actions">
        <button type="button" class="kol-ui-btn" data-hud-act="quick-save" title="Eksportuj pełny zapis do pliku .json">${hudIconSvg('save', 14)} Zapisz .json</button>
        <button type="button" class="kol-ui-btn" data-hud-act="open-tutorial" title="Otwórz lub wróć do tutorialu">${hudIconSvg('book', 14)} Tutorial</button>
        <button type="button" class="kol-ui-btn" data-hud-act="open-settings" title="Ustawienia gry, kamery i menu">${hudIconSvg('settings', 14)} Opcje</button>
      </div>
    `;
  }

  // -------------------------------------------------------------------------
  // [08] MENU BUDOWANIA (FILTRY + PODFILTRY RÓL + REKRUTACJA),
  //      MENU INTERAKCJI (KARTA MIESZKAŃCA/BUDYNKU) ORAZ TRYB WALKI (NAJEMNICY)
  // -------------------------------------------------------------------------
  function buildDockHtml(session) {
    const cat = window.KoloniaObronaKatalog;
    const uMod = window.KoloniaJednostki;
    const obrMod = window.KoloniaObrona;
    const aiMod = window.KoloniaAI;
    const dlcMod = window.KoloniaDLC;

    const isWave = Boolean(session.defense && session.defense.phase === obrMod.WAVE_PHASES.ACTIVE);
    const mode = session.uiMode;
    const ui = session.uiState;

    const modeTabs = `
      <div class="kol-ui-mode-tabs">
        <button type="button" class="kol-ui-mode-tab ${mode === UI_MODES.BUILD ? 'is-active' : ''}" data-mode="${UI_MODES.BUILD}" ${isWave ? 'disabled title="Zablokowane podczas aktywnej fali"' : ''}>
          ${hudIconSvg('build', 14)} Menu Budowania
        </button>
        <button type="button" class="kol-ui-mode-tab ${mode === UI_MODES.INTERACT ? 'is-active' : ''}" data-mode="${UI_MODES.INTERACT}">
          ${hudIconSvg('users', 14)} Menu Interakcji (${session.units.filter((u) => u.state !== 'dead').length})
        </button>
        <button type="button" class="kol-ui-mode-tab is-combat ${mode === UI_MODES.COMBAT ? 'is-active' : ''}" data-mode="${UI_MODES.COMBAT}">
          ${hudIconSvg('swords', 14)} Tryb Walki i Najemnicy
        </button>
      </div>
    `;

    // --- TRYB 1: MENU BUDOWANIA ---
    if (mode === UI_MODES.BUILD) {
      const vm = cat.buildCatalogViewModel({
        filter: ui.buildFilter,
        roleSubfilter: ui.roleSubfilter,
        progress: {
          wave: session.economy.progress.wavesCleared,
          totalCrowns: session.economy.progress.totalCrownsEarned,
          playTimeSec: session.economy.progress.playTimeSec,
          dlcKeys: session.economy.progress.dlcKeys
        },
        worldConfig: session.world.config,
        isWaveActive: isWave
      });

      const toolsHtml = `
        <div class="kol-ui-tool-row">
          <button type="button" class="kol-ui-btn ${ui.tool === BUILD_TOOLS.PLACE ? 'is-active' : ''}" data-tool="${BUILD_TOOLS.PLACE}">${hudIconSvg('build', 13)} Buduj</button>
          <button type="button" class="kol-ui-btn ${ui.tool === BUILD_TOOLS.DIG ? 'is-active' : ''}" data-tool="${BUILD_TOOLS.DIG}">${hudIconSvg('pickaxe', 13)} Kop tunel</button>
          <button type="button" class="kol-ui-btn ${ui.tool === BUILD_TOOLS.GRAB ? 'is-active' : ''}" data-tool="${BUILD_TOOLS.GRAB}" title="Chwytaj ludzi i wyrywaj klocki jak w People Playground">${hudIconSvg('hand', 13)} Chwyć/Wyrwij</button>
          <button type="button" class="kol-ui-btn ${ui.tool === BUILD_TOOLS.ROTATE ? 'is-active' : ''}" data-tool="${BUILD_TOOLS.ROTATE}" title="Obróć konstrukcję (skrót R)">${hudIconSvg('rotate', 13)} Obróć (R)</button>
          <button type="button" class="kol-ui-btn ${ui.tool === BUILD_TOOLS.SALVAGE ? 'is-active' : ''}" data-tool="${BUILD_TOOLS.SALVAGE}">${hudIconSvg('trash', 13)} Rozbierz</button>
          <button type="button" class="kol-ui-btn ${ui.tool === BUILD_TOOLS.RECRUIT ? 'is-active' : ''}" data-tool="${BUILD_TOOLS.RECRUIT}">${hudIconSvg('plus', 13)} Szkolenie ludzi</button>
        </div>
      `;

      // Podwidok rekrutacji jednostek w Menu Budowania
      if (ui.tool === BUILD_TOOLS.RECRUIT) {
        const recruitables = uMod.listUnits().filter((u) => u.category !== 'mercenary');
        const cards = recruitables.map((u) => {
          const unlocked = uMod.isUnlocked(u.id, {
            wave: session.economy.progress.wavesCleared,
            totalCrowns: session.economy.progress.totalCrownsEarned,
            playTimeSec: session.economy.progress.playTimeSec,
            population: session.units.length,
            dlcKeys: session.economy.progress.dlcKeys
          });
          return `
            <button type="button" class="kol-ui-card ${!unlocked ? 'is-locked' : ''}" data-recruit-unit="${escHtml(u.id)}" ${!unlocked || isWave ? 'disabled' : ''}>
              <div class="kol-ui-card-top">
                ${uMod.renderUnitSvg(u.id, { size: 32 })}
                <div>
                  <div class="kol-ui-card-badge">${escHtml(u.visual.badge)}</div>
                  <div class="kol-ui-card-name">${escHtml(u.name)}</div>
                </div>
              </div>
              <div class="kol-ui-card-cost">${escHtml(formatCostInline(u.recruitCost))} · ${u.trainTimeSec}s</div>
            </button>
          `;
        }).join('');

        return `
          <div class="kol-ui-dock-header">${modeTabs}${toolsHtml}</div>
          <div class="kol-ui-cards-strip">${cards}</div>
        `;
      }

      const filtersHtml = vm.filters.map((f) => `
        <button type="button" class="kol-ui-btn ${ui.buildFilter === f.id ? 'is-active' : ''}" data-bfilter="${escHtml(f.id)}">
          ${escHtml(f.label)}
        </button>
      `).join('');

      const roleSubHtml = ui.buildFilter === 'roles'
        ? `<div class="kol-ui-filter-row">
             ${vm.roleSubfilters.map((rf) => `
               <button type="button" class="kol-ui-btn ${ui.roleSubfilter === rf.id ? 'is-active' : ''}" style="padding:3px 8px;font-size:11px;" data-rsub="${escHtml(rf.id)}">
                 ${escHtml(rf.label)}
               </button>
             `).join('')}
           </div>`
        : '';

      const cardsHtml = vm.items.map((item) => `
        <button type="button" class="kol-ui-card ${ui.selectedBlockId === item.id ? 'is-selected' : ''} ${!item.canPlaceNow ? 'is-locked' : ''}" data-select-block="${escHtml(item.id)}" ${!item.canPlaceNow ? 'disabled' : ''} title="${escHtml(item.lockReason || item.description)}">
          <div class="kol-ui-card-top">
            ${item.svgHtml}
            <div>
              <div class="kol-ui-card-badge">${escHtml(item.badge)}</div>
              <div class="kol-ui-card-name">${escHtml(item.shortName)}</div>
            </div>
          </div>
          <div class="kol-ui-card-cost">${escHtml(formatCostInline(item.cost))} · HP ${item.hp}</div>
          ${item.warningText ? `<div class="kol-ui-card-warn">${escHtml(item.warningText)}</div>` : ''}
        </button>
      `).join('');

      return `
        <div class="kol-ui-dock-header">${modeTabs}${toolsHtml}</div>
        <div class="kol-ui-filter-row">${filtersHtml}</div>
        ${roleSubHtml}
        <div class="kol-ui-cards-strip">${cardsHtml}</div>
      `;
    }

    // --- TRYB 2: MENU INTERAKCJI (INSPEKTOR LUDZI, ROLE, POZIOMY, AWANSE) ---
    if (mode === UI_MODES.INTERACT) {
      const aliveUnits = session.units.filter((u) => u && u.state !== 'dead');
      const selUnit = aliveUnits.find((u) => u.uid === ui.selectedUnitUid) || null;
      const selStruct = ui.selectedStructureUid && session.world.structures.get(ui.selectedStructureUid);

      let inspectorHtml = `
        <div class="kol-ui-inspector-box">
          <div style="font-size:13px;font-weight:700;color:#7dd3fc;">Inspektor kolonii</div>
          <div style="font-size:12px;color:#cbd5e1;line-height:1.45;">
            Kliknij dowolnego mieszkańca na mapie lub na liście po prawej, aby zobaczyć gdzie pracuje, jaką ma rolę, poziom, morale i łóżko, oraz żeby go ulepszyć lub awansować. Możesz też kliknąć konstrukcję (np. bramę lub wieżę).
          </div>
        </div>
      `;

      if (selUnit) {
        const ivm = uMod.buildInspectorViewModel(selUnit, {
          waterEnabled: session.world.config.waterEnabled !== false,
          isWaveActive: isWave,
          stock: session.economy.stock,
          progress: {
            wave: session.economy.progress.wavesCleared,
            totalCrowns: session.economy.progress.totalCrownsEarned,
            playTimeSec: session.economy.progress.playTimeSec,
            population: aliveUnits.length,
            dlcKeys: session.economy.progress.dlcKeys
          }
        });

        const roleOpts = Object.values(uMod.ROLE_META).map((rm) =>
          `<option value="${rm.id}" ${ivm.role === rm.id ? 'selected' : ''}>${escHtml(rm.label)}</option>`
        ).join('');

        const postureOpts = ivm.availablePostures.map((p) =>
          `<option value="${p.id}" ${ivm.posture === p.id ? 'selected' : ''}>${escHtml(p.label)}</option>`
        ).join('');

        const skins = dlcMod ? dlcMod.getUnlockedSkinsForUnit(ivm.defId) : [];
        const skinSelect = skins.length > 1
          ? `<select class="kol-ui-btn" data-unit-skin="${escHtml(ivm.uid)}" style="padding:4px 7px;">
               ${skins.map((sk) => `<option value="${sk.id}" ${selUnit.skinId === sk.id ? 'selected' : ''}>Skórka: ${escHtml(sk.name)}</option>`).join('')}
             </select>`
          : '';

        inspectorHtml = `
          <div class="kol-ui-inspector-box">
            <div style="display:flex;align-items:center;gap:10px;">
              ${ivm.svgHtml}
              <div style="min-width:0;flex:1;">
                <div style="font-size:10px;font-weight:700;color:${escHtml(ivm.accent)};">${escHtml(ivm.badge)} · Poz. ${ivm.level}/${ivm.maxLevel}</div>
                <div style="font-size:14px;font-weight:800;">${escHtml(ivm.name)} <span style="font-weight:500;color:#94a3b8;">(${escHtml(ivm.className)})</span></div>
                <div style="font-size:11.5px;color:#cbd5e1;">Praca: <strong>${escHtml(ivm.workplaceLabel)}</strong> · Łóżko: ${ivm.hasBed ? 'Tak' : 'Brak'}</div>
              </div>
            </div>

            <div class="kol-ui-stat-grid">
              <div class="kol-ui-stat-cell"><span>HP</span><strong>${ivm.hp}/${ivm.maxHp}</strong></div>
              <div class="kol-ui-stat-cell"><span>Atak / Panc.</span><strong>${ivm.stats.atk} / ${ivm.stats.armor}</strong></div>
              <div class="kol-ui-stat-cell"><span>Wydajność</span><strong>${ivm.stats.efficiencyPct}%</strong></div>
              <div class="kol-ui-stat-cell"><span>Morale</span><strong>${ivm.moralePct}%</strong></div>
              <div class="kol-ui-stat-cell"><span>Głód</span><strong>${ivm.hungerPct}%</strong></div>
              <div class="kol-ui-stat-cell"><span>Zabójstwa</span><strong>${ivm.lifetime.kills}</strong></div>
            </div>

            ${ivm.contract ? `<div style="font-size:11px;color:#fda4af;">Kontrakt najemnika: <strong>${formatSec(ivm.contract.remainingSec)}</strong> · Po fali: ${escHtml(ivm.contract.postWaveRoles.join(', '))}</div>` : ''}

            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
              ${ivm.actions.levelUpCost ? `
                <button type="button" class="kol-ui-btn kol-ui-btn-gold" data-unit-act="levelup" data-uid="${escHtml(ivm.uid)}" ${!ivm.actions.canLevelUp ? 'disabled' : ''}>
                  ${hudIconSvg('arrow-up', 13)} Ulepsz poz. (${escHtml(formatCostInline(ivm.actions.levelUpCost))})
                </button>` : ''}
              ${ivm.actions.nextTierName ? `
                <button type="button" class="kol-ui-btn kol-ui-btn-emerald" data-unit-act="promote" data-uid="${escHtml(ivm.uid)}" ${!ivm.actions.canPromote ? 'disabled' : ''}>
                  Awans: ${escHtml(ivm.actions.nextTierName)} (${escHtml(formatCostInline(ivm.actions.promoteCost))})
                </button>` : ''}
              ${ivm.contract ? `
                <button type="button" class="kol-ui-btn kol-ui-btn-crimson" data-unit-act="extend-merc" data-uid="${escHtml(ivm.uid)}">
                  Przedłuż kontrakt
                </button>` : ''}
              <select class="kol-ui-btn" data-unit-role="${escHtml(ivm.uid)}" ${isWave ? 'disabled' : ''} title="Zmień rolę mieszkańca">
                ${roleOpts}
              </select>
              <select class="kol-ui-btn" data-unit-posture="${escHtml(ivm.uid)}" title="Postawa bojowa">
                ${postureOpts}
              </select>
              ${skinSelect}
              <button type="button" class="kol-ui-btn" data-unit-act="focus" data-uid="${escHtml(ivm.uid)}">Pokaż</button>
            </div>
          </div>
        `;
      } else if (selStruct) {
        const bDef = cat.getBlock(selStruct.defId);
        const upgCost = cat.computeUpgradeCost(selStruct);
        inspectorHtml = `
          <div class="kol-ui-inspector-box">
            <div style="display:flex;align-items:center;gap:10px;">
              ${cat.renderBlockSvg(selStruct.defId, { size: 42 })}
              <div>
                <div style="font-size:10px;font-weight:700;color:#fbbf24;">${escHtml(bDef.visual.badge)} · Poz. ${selStruct.level}/${bDef.stats.maxLevel}</div>
                <div style="font-size:14px;font-weight:800;">${escHtml(bDef.name)}</div>
                <div style="font-size:11.5px;color:#cbd5e1;">HP: ${Math.ceil(selStruct.hp)}/${selStruct.maxHp} · Pancerz: ${bDef.stats.armor}</div>
              </div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${upgCost ? `<button type="button" class="kol-ui-btn kol-ui-btn-gold" data-struct-act="upgrade" data-uid="${escHtml(selStruct.uid)}" ${isWave ? 'disabled' : ''}>Ulepsz (${escHtml(formatCostInline(upgCost))})</button>` : ''}
              ${bDef.rotatable ? `<button type="button" class="kol-ui-btn" data-struct-act="rotate" data-uid="${escHtml(selStruct.uid)}" ${isWave ? 'disabled' : ''}>Obróć</button>` : ''}
              ${bDef.material === 'gate' ? `<button type="button" class="kol-ui-btn" data-struct-act="toggle-gate" data-uid="${escHtml(selStruct.uid)}">${selStruct.isOpen ? 'Zamknij bramę' : 'Otwórz bramę'}</button>` : ''}
              <button type="button" class="kol-ui-btn kol-ui-btn-crimson" data-struct-act="salvage" data-uid="${escHtml(selStruct.uid)}" ${isWave ? 'disabled' : ''}>Rozbierz</button>
            </div>
          </div>
        `;
      }

      const rosterHtml = aliveUnits.map((u) => {
        const def = uMod.getUnit(u.defId);
        const rLabel = uMod.ROLE_META[u.role] ? uMod.ROLE_META[u.role].label : u.role;
        return `
          <button type="button" class="kol-ui-card ${ui.selectedUnitUid === u.uid ? 'is-selected' : ''}" data-select-unit="${escHtml(u.uid)}">
            <div class="kol-ui-card-top">
              ${uMod.renderUnitSvg(u.defId, { size: 30, skinId: u.skinId })}
              <div>
                <div class="kol-ui-card-badge">${escHtml(rLabel)} · P${u.level}</div>
                <div class="kol-ui-card-name">${escHtml(u.displayName)}</div>
              </div>
            </div>
            <div class="kol-ui-card-cost">${escHtml(def ? def.name : u.defId)} · HP ${Math.ceil(u.hp)}/${u.maxHp}</div>
          </button>
        `;
      }).join('');

      return `
        <div class="kol-ui-dock-header">
          ${modeTabs}
          <div style="font-size:11.5px;color:#94a3b8;">Kliknij ludzika na mapie lub liście · Możesz też łapać ich myszką (tryb Chwyć)</div>
        </div>
        <div class="kol-ui-inspector-wrap">
          ${inspectorHtml}
          <div class="kol-ui-cards-strip">${rosterHtml}</div>
        </div>
      `;
    }

    // --- TRYB 3: KONTEKSTOWY TRYB WALKI I NAJEMNICY ---
    const mercs = uMod.listUnits({ onlyMercenaries: true });
    const aiSnap = aiMod ? aiMod.getAiKnowledgeSnapshot(session.ai) : { learningPct: 0, topAdaptations: [] };
    const topAiTxt = aiSnap.topAdaptations.length
      ? aiSnap.topAdaptations.map((a) => a.label).join(' · ')
      : 'Wróg dopiero rozpoznaje Twoją obronę (pamięć AI zeruje się w nowej grze).';

    const mercCards = mercs.map((m) => {
      const canAfford = session.economy.stock.crowns >= m.recruitCost.crowns;
      return `
        <button type="button" class="kol-ui-card ${!canAfford ? 'is-locked' : ''}" data-hire-merc="${escHtml(m.id)}" ${!canAfford ? 'disabled' : ''}>
          <div class="kol-ui-card-top">
            ${uMod.renderUnitSvg(m.id, { size: 32 })}
            <div>
              <div class="kol-ui-card-badge" style="color:#fda4af;">KONTRAKT · ${escHtml(m.contract.gameHoursLabel)}</div>
              <div class="kol-ui-card-name">${escHtml(m.name)}</div>
            </div>
          </div>
          <div class="kol-ui-card-cost">${m.recruitCost.crowns} Koron · ${escHtml(m.contract.specialtyDesc)}</div>
        </button>
      `;
    }).join('');

    return `
      <div class="kol-ui-dock-header">
        ${modeTabs}
        <div style="font-size:12px;color:#fca5a5;">
          ${isWave ? 'Budowanie zablokowane na czas fali — wezwij najemników lub przestaw postawy obrońców.' : 'Możesz nająć najemników awaryjnie w trakcie fali albo zawczasu przed atakiem.'}
        </div>
      </div>
      <div style="font-size:11.5px;color:#cbd5e1;">
        <strong style="color:#fbbf24;">Wywiad — Adaptacyjne AI (${aiSnap.learningPct}%):</strong> ${escHtml(topAiTxt)}
      </div>
      <div class="kol-ui-cards-strip">${mercCards}</div>
    `;
  }

  // -------------------------------------------------------------------------
  // [09] GŁÓWNA INSTANCJA GRY, PĘTLA CZASU RZECZYWISTEGO I INTEGRACJA TUTORIALU
  // -------------------------------------------------------------------------
  function createColonyGameInstance(container, engineCtx = {}) {
    ensureHudStyles();

    const cleanups = [];
    const registerCleanup = (fn) => {
      cleanups.push(fn);
      if (engineCtx && typeof engineCtx.addCleanup === 'function') {
        engineCtx.addCleanup(fn);
      }
    };

    const shell = document.createElement('div');
    shell.className = 'kol-ui-shell';
    container.innerHTML = '';
    container.appendChild(shell);

    let destroyed = false;
    let rafId = 0;
    let lastFrameMs = 0;
    let hudThrottleSec = 0;
    let menuHandle = null;
    let settingsModalHandle = null;
    let tutorialController = null;
    let tutorialOverlay = null;
    let activeSession = null;
    let prevWaveActive = false;

    // Elementy DOM widoku rozgrywki
    let canvasEl = null;
    let topBarEl = null;
    let dockEl = null;
    let toastEl = null;
    let toastTimer = 0;
    let defeatEl = null;

    const keysDown = new Set();
    const pointer = {
      inside: false,
      worldX: 0,
      worldY: 0,
      panning: false,
      panLastX: 0,
      panLastY: 0,
      digDragging: false,
      digStartX: 0,
      digStartY: 0
    };

    function showToast(msg, durationMs = 2600) {
      if (!toastEl || !msg) return;
      toastEl.textContent = String(msg);
      toastEl.classList.add('is-visible');
      if (toastTimer) window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => {
        if (toastEl) toastEl.classList.remove('is-visible');
      }, durationMs);
    }

    function notifyTutorial(eventName, payload) {
      if (tutorialController && typeof tutorialController.notifyAction === 'function') {
        tutorialController.notifyAction(eventName, payload);
      }
    }

    function applyUiScale(settings) {
      const scale = clampNum(settings && settings.uiScale, 0.85, 1.25, 1.0);
      if (topBarEl) topBarEl.style.fontSize = `${Math.round(12 * scale)}px`;
      if (dockEl) dockEl.style.transformOrigin = 'bottom center';
    }

    function stopGameLoop() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function teardownGameplayDom() {
      stopGameLoop();
      if (settingsModalHandle) {
        settingsModalHandle.close();
        settingsModalHandle = null;
      }
      if (tutorialOverlay) {
        tutorialOverlay.destroy();
        tutorialOverlay = null;
      }
      tutorialController = null;
      keysDown.clear();
      canvasEl = null;
      topBarEl = null;
      dockEl = null;
      toastEl = null;
      defeatEl = null;
    }

    function openMainMenuView(initialView) {
      teardownGameplayDom();
      const menuMod = window.KoloniaMenu;
      const saveMod = window.KoloniaZapis;

      menuHandle = menuMod.mountMainMenu(shell, {
        initialView: initialView || menuMod.MENU_VIEWS.HOME,
        hasActiveSession: Boolean(activeSession && !activeSession.isTutorialSandbox) || Boolean(saveMod && saveMod.hasQuickAuto()),
        onContinueGame(settings) {
          if (activeSession && !activeSession.isTutorialSandbox) {
            activeSession.settings = settings;
            enterGameplayView(activeSession);
          } else if (saveMod && saveMod.hasQuickAuto()) {
            const res = saveMod.loadQuickAuto();
            if (res.ok && res.session) {
              res.session.settings = settings;
              activeSession = res.session;
              enterGameplayView(activeSession);
            }
          }
        },
        onStartNewGame(worldConfig, settings) {
          activeSession = createFreshColonySession(worldConfig, settings);
          enterGameplayView(activeSession);
        },
        onStartTutorial(settings) {
          launchTutorialMode(window.KoloniaTutorial.TUTORIAL_MODES.STANDALONE, null, settings);
        },
        onImportSave(parsedJson, _fileName, settings) {
          const res = saveMod.restoreFromPayload(parsedJson);
          if (!res.ok) return res;
          res.session.settings = settings;
          activeSession = res.session;
          enterGameplayView(activeSession);
          showToast('Wczytano zapis kolonii z pliku .json.');
          return { ok: true };
        },
        onSettingsChange(newSettings) {
          if (activeSession) activeSession.settings = newSettings;
        },
        onExitToConsole: typeof engineCtx.onExit === 'function' ? engineCtx.onExit : null
      });
    }

    function launchTutorialMode(mode, sessionToPreserve, settings) {
      const tutMod = window.KoloniaTutorial;
      const menuMod = window.KoloniaMenu;
      const sandbox = tutMod.bootstrapTutorialSandbox();
      sandbox.rng = window.KoloniaSwiat.createPrng(sandbox.world.config.seedInt);
      sandbox.settings = settings || menuMod.loadSettings();
      sandbox.camera = {
        x: Math.max(0, (sandbox.world.kingZone.throneX - 1) * sandbox.world.tileSize),
        y: Math.max(0, (sandbox.world.kingZone.groundY - 12) * sandbox.world.tileSize),
        zoom: 1.0
      };
      sandbox.uiMode = UI_MODES.BUILD;
      sandbox.uiState = {
        mode: UI_MODES.BUILD,
        buildFilter: 'defense',
        roleSubfilter: 'all_roles',
        selectedBlockId: 'wall_wood',
        selectedOrientation: 0,
        selectedUnitUid: null,
        selectedStructureUid: null,
        tool: BUILD_TOOLS.PLACE
      };

      activeSession = sandbox;
      enterGameplayView(activeSession);

      tutorialController = tutMod.createTutorialController({
        mode,
        liveSessionToPreserve: sessionToPreserve,
        onStepFocus(step) {
          focusCameraOnTutorialStep(step);
        }
      });

      tutorialOverlay = tutMod.mountTutorialOverlay(shell, tutorialController, {
        onFocusStep(step) {
          focusCameraOnTutorialStep(step);
        },
        onExit(exitRes) {
          tutorialOverlay = null;
          tutorialController = null;
          if (exitRes.mode === tutMod.TUTORIAL_MODES.IN_GAME_RETURN && exitRes.restoredSession) {
            activeSession = exitRes.restoredSession;
            enterGameplayView(activeSession);
            showToast('Przywrócono Twoją kolonię bez żadnych strat.');
          } else {
            activeSession = null;
            openMainMenuView();
          }
        }
      });
    }

    function focusCameraOnTutorialStep(step) {
      if (!step || !activeSession || !canvasEl) return;
      const ts = activeSession.world.tileSize || 32;
      if (Number.isFinite(step.cameraFocusX)) {
        const viewW = (canvasEl.clientWidth || 960) / activeSession.camera.zoom;
        activeSession.camera.x = step.cameraFocusX * ts - viewW * 0.45;
        clampCamera(canvasEl, activeSession);
      }
      if (step.recommendedUiMode && activeSession.defense.phase !== 'active') {
        activeSession.uiMode = step.recommendedUiMode;
        activeSession.uiState.mode = step.recommendedUiMode;
      }
      if (step.recommendedFilter) {
        activeSession.uiState.buildFilter = step.recommendedFilter;
      }
      refreshHudDom();
    }

    function renderDefeatScreen(xpReport) {
      if (defeatEl || !activeSession) return;
      const eco = activeSession.economy.progress;
      defeatEl = document.createElement('div');
      defeatEl.className = 'kol-ui-defeat-overlay';
      defeatEl.innerHTML = `
        <div class="kol-ui-defeat-card">
          <h2 style="margin:0;color:#fca5a5;">Tron Króla upadł na fali ${activeSession.defense.waveNumber}</h2>
          <p style="margin:0;font-size:13px;color:#cbd5e1;line-height:1.5;">
            Odparte fale: <strong>${eco.wavesCleared}</strong> · Pokonani wrogowie: <strong>${eco.totalKills}</strong> · Zbudowane obiekty: <strong>${eco.totalBlocksBuilt}</strong>
          </p>
          <div style="padding:10px 12px;border-radius:8px;background:rgba(30,41,59,0.85);font-size:12.5px;color:#fde68a;">
            ${xpReport && xpReport.xpGranted > 0
              ? `Przyznano uczciwe XP konsoli: +${xpReport.xpGranted} XP (+${xpReport.prGranted} PR). ${escHtml(xpReport.note || '')}`
              : escHtml((xpReport && xpReport.note) || 'Koniec wyprawy. Nowa gra zawsze resetuje pamięć adaptacyjnego AI wrogów.')}
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
            <button type="button" class="kol-ui-btn" data-defeat-act="menu">Menu główne</button>
            <button type="button" class="kol-ui-btn kol-ui-btn-gold" data-defeat-act="retry">Nowa gra (Generator)</button>
          </div>
        </div>
      `;
      defeatEl.querySelector('[data-defeat-act="menu"]').addEventListener('click', () => {
        activeSession = null;
        openMainMenuView();
      });
      defeatEl.querySelector('[data-defeat-act="retry"]').addEventListener('click', () => {
        activeSession = null;
        openMainMenuView(window.KoloniaMenu.MENU_VIEWS.GENERATOR);
      });
      shell.appendChild(defeatEl);
    }

    function refreshHudDom() {
      if (!activeSession || !topBarEl || !dockEl) return;
      topBarEl.innerHTML = buildTopBarHtml(activeSession);
      dockEl.innerHTML = buildDockHtml(activeSession);
      bindHudEvents();
    }

    function bindHudEvents() {
      if (!activeSession || !topBarEl || !dockEl) return;
      const obr = window.KoloniaObrona;
      const eco = window.KoloniaEkonomia;
      const uMod = window.KoloniaJednostki;
      const saveMod = window.KoloniaZapis;
      const menuMod = window.KoloniaMenu;
      const tutMod = window.KoloniaTutorial;
      const isWave = activeSession.defense.phase === obr.WAVE_PHASES.ACTIVE;

      // Akcje górnego paska
      topBarEl.querySelectorAll('[data-hud-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.getAttribute('data-hud-act');
          if (act === 'delay-wave') {
            const res = obr.delayNextWave(activeSession.defense, activeSession.economy);
            showToast(res.ok ? `Fala przesunięta o +${res.addedSec}s.` : res.reason);
            if (res.ok) notifyTutorial(tutMod.TUTORIAL_EVENTS.WAVE_DELAYED);
            refreshHudDom();
          } else if (act === 'call-wave') {
            const aiSnap = window.KoloniaAI.getAiKnowledgeSnapshot(activeSession.ai);
            const res = obr.callWaveEarly(activeSession.defense, activeSession.world, activeSession.economy, aiSnap, {
              rng: () => activeSession.rng.next()
            });
            if (res.ok) {
              notifyTutorial(tutMod.TUTORIAL_EVENTS.WAVE_STARTED);
              showToast(`Nadciąga fala ${activeSession.defense.waveNumber}!`);
            }
            refreshHudDom();
          } else if (act === 'repair-all') {
            const res = obr.repairAllAfterWave(activeSession.defense, activeSession.world, activeSession.economy);
            showToast(res.ok ? `Naprawiono ${res.repairedDamaged + res.rebuiltDestroyed} obiektów.` : res.reason);
            if (res.ok) notifyTutorial(tutMod.TUTORIAL_EVENTS.REPAIR_ALL_USED);
            refreshHudDom();
          } else if (act === 'quick-save') {
            const res = saveMod.exportToFile(activeSession);
            showToast(res.ok ? `Wyeksportowano zapis: ${res.filename}` : res.reason);
          } else if (act === 'open-tutorial') {
            if (activeSession.isTutorialSandbox) {
              showToast('Jesteś już na poligonie tutorialu.');
              return;
            }
            const preserved = activeSession;
            launchTutorialMode(tutMod.TUTORIAL_MODES.IN_GAME_RETURN, preserved, preserved.settings);
          } else if (act === 'open-settings') {
            if (settingsModalHandle) return;
            settingsModalHandle = menuMod.openInGameSettingsModal(shell, activeSession.settings, {
              onSettingsChange(nextSettings) {
                activeSession.settings = nextSettings;
                applyUiScale(nextSettings);
              },
              onOpenTutorial() {
                if (activeSession && !activeSession.isTutorialSandbox) {
                  launchTutorialMode(tutMod.TUTORIAL_MODES.IN_GAME_RETURN, activeSession, activeSession.settings);
                }
              },
              onExportSave() {
                const res = saveMod.exportToFile(activeSession);
                showToast(res.ok ? `Zapisano plik: ${res.filename}` : res.reason);
              },
              onImportSave(parsedJson) {
                const res = saveMod.restoreFromPayload(parsedJson);
                if (res.ok && res.session) {
                  activeSession = res.session;
                  enterGameplayView(activeSession);
                  showToast('Wczytano zapis z pliku .json.');
                } else {
                  showToast(res.reason || 'Błąd wczytywania zapisu.');
                }
              },
              onReturnToMainMenu() {
                if (activeSession && !activeSession.isTutorialSandbox) {
                  saveMod.saveQuickAuto(activeSession);
                }
                openMainMenuView();
              },
              onClose() {
                settingsModalHandle = null;
              }
            });
          }
        });
      });

      // Przełącznik 3 głównych trybów UI: Budowanie / Interakcje / Walka
      dockEl.querySelectorAll('[data-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextMode = btn.getAttribute('data-mode');
          if (nextMode === UI_MODES.BUILD && isWave) {
            showToast('Menu Budowania jest zablokowane podczas aktywnej fali.');
            return;
          }
          activeSession.uiMode = nextMode;
          activeSession.uiState.mode = nextMode;
          if (nextMode === UI_MODES.INTERACT) {
            notifyTutorial(tutMod.TUTORIAL_EVENTS.UI_MODE_INTERACT);
          }
          refreshHudDom();
        });
      });

      // Narzędzia i filtry Menu Budowania
      dockEl.querySelectorAll('[data-tool]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeSession.uiState.tool = btn.getAttribute('data-tool');
          refreshHudDom();
        });
      });

      dockEl.querySelectorAll('[data-bfilter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const f = btn.getAttribute('data-bfilter');
          activeSession.uiState.buildFilter = f;
          activeSession.uiState.tool = BUILD_TOOLS.PLACE;
          notifyTutorial(tutMod.TUTORIAL_EVENTS.BUILD_FILTER_USED, { filter: f });
          refreshHudDom();
        });
      });

      dockEl.querySelectorAll('[data-rsub]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeSession.uiState.roleSubfilter = btn.getAttribute('data-rsub');
          refreshHudDom();
        });
      });

      dockEl.querySelectorAll('[data-select-block]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeSession.uiState.selectedBlockId = btn.getAttribute('data-select-block');
          activeSession.uiState.tool = BUILD_TOOLS.PLACE;
          refreshHudDom();
        });
      });

      dockEl.querySelectorAll('[data-recruit-unit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const unitId = btn.getAttribute('data-recruit-unit');
          const res = eco.enqueueTraining(activeSession.economy, unitId, isWave);
          showToast(res.ok ? 'Dodano jednostkę do kolejki szkolenia.' : res.reason);
          refreshHudDom();
        });
      });

      // Akcje Menu Interakcji (wybór ludzika, ulepszenie, awans, rola, postawa, skórka, budynek)
      dockEl.querySelectorAll('[data-select-unit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeSession.uiState.selectedUnitUid = btn.getAttribute('data-select-unit');
          activeSession.uiState.selectedStructureUid = null;
          notifyTutorial(tutMod.TUTORIAL_EVENTS.UNIT_INSPECTED);
          refreshHudDom();
        });
      });

      dockEl.querySelectorAll('[data-unit-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.getAttribute('data-unit-act');
          const uid = btn.getAttribute('data-uid');
          const u = activeSession.units.find((it) => it && it.uid === uid);
          if (!u) return;

          if (act === 'levelup') {
            const res = uMod.upgradeUnitLevel(u, activeSession.economy.stock, {
              isWaveActive: isWave,
              waterEnabled: activeSession.world.config.waterEnabled !== false
            });
            showToast(res.ok ? `${u.displayName} awansuje na poziom ${res.newLevel}!` : res.reason);
            if (res.ok) notifyTutorial(tutMod.TUTORIAL_EVENTS.UNIT_UPGRADED);
          } else if (act === 'promote') {
            const res = uMod.promoteUnitTier(u, activeSession.economy.stock, {
              wave: activeSession.economy.progress.wavesCleared,
              totalCrowns: activeSession.economy.progress.totalCrownsEarned,
              playTimeSec: activeSession.economy.progress.playTimeSec,
              dlcKeys: activeSession.economy.progress.dlcKeys
            }, { isWaveActive: isWave });
            showToast(res.ok ? `Awansowano jednostkę ${u.displayName}!` : res.reason);
            if (res.ok) notifyTutorial(tutMod.TUTORIAL_EVENTS.UNIT_UPGRADED);
          } else if (act === 'extend-merc') {
            const res = obr.extendMercenaryContract(activeSession.defense, activeSession.economy, u);
            showToast(res.ok ? 'Przedłużono kontrakt najemnika.' : res.reason);
          } else if (act === 'focus' && canvasEl) {
            const ts = activeSession.world.tileSize || 32;
            const viewW = (canvasEl.clientWidth || 960) / activeSession.camera.zoom;
            activeSession.camera.x = u.x * ts - viewW * 0.5;
            clampCamera(canvasEl, activeSession);
          }
          refreshHudDom();
        });
      });

      dockEl.querySelectorAll('[data-unit-role]').forEach((sel) => {
        sel.addEventListener('change', () => {
          const u = activeSession.units.find((it) => it && it.uid === sel.getAttribute('data-unit-role'));
          if (!u) return;
          const res = uMod.assignUnitRole(u, sel.value, { isWaveActive: isWave });
          showToast(res.ok ? `Zmieniono rolę na: ${uMod.ROLE_META[sel.value].label}` : res.reason);
          refreshHudDom();
        });
      });

      dockEl.querySelectorAll('[data-unit-posture]').forEach((sel) => {
        sel.addEventListener('change', () => {
          const u = activeSession.units.find((it) => it && it.uid === sel.getAttribute('data-unit-posture'));
          if (!u) return;
          u.posture = sel.value;
          refreshHudDom();
        });
      });

      dockEl.querySelectorAll('[data-unit-skin]').forEach((sel) => {
        sel.addEventListener('change', () => {
          const u = activeSession.units.find((it) => it && it.uid === sel.getAttribute('data-unit-skin'));
          if (!u) return;
          u.skinId = sel.value;
          refreshHudDom();
        });
      });

      dockEl.querySelectorAll('[data-struct-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.getAttribute('data-struct-act');
          const uid = btn.getAttribute('data-uid');
          let res = { ok: false };
          if (act === 'upgrade') res = obr.upgradeStructure(activeSession.defense, activeSession.world, activeSession.economy, uid);
          else if (act === 'rotate') {
            res = obr.rotateStructure(activeSession.defense, activeSession.world, uid);
            if (res.ok) notifyTutorial(tutMod.TUTORIAL_EVENTS.STRUCTURE_ROTATED);
          } else if (act === 'toggle-gate') res = obr.toggleGate(activeSession.world, uid);
          else if (act === 'salvage') {
            res = obr.salvageStructure(activeSession.defense, activeSession.world, activeSession.economy, uid);
            if (res.ok) activeSession.uiState.selectedStructureUid = null;
          }
          if (!res.ok && res.reason) showToast(res.reason);
          refreshHudDom();
        });
      });

      // Najemnicy w Trybie Walki
      dockEl.querySelectorAll('[data-hire-merc]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const mercId = btn.getAttribute('data-hire-merc');
          const res = obr.hireInterventionMercenary(
            activeSession.defense,
            activeSession.economy,
            activeSession.world,
            activeSession.units,
            mercId
          );
          showToast(res.ok ? 'Najemnik ruszył na front!' : res.reason);
          if (res.ok) notifyTutorial(tutMod.TUTORIAL_EVENTS.MERCENARY_HIRED);
          refreshHudDom();
        });
      });
    }

    function enterGameplayView(session) {
      if (menuHandle) {
        menuHandle.destroy();
        menuHandle = null;
      }
      teardownGameplayDom();

      activeSession = session;
      prevWaveActive = session.defense.phase === window.KoloniaObrona.WAVE_PHASES.ACTIVE;

      shell.innerHTML = '';
      canvasEl = document.createElement('canvas');
      canvasEl.className = 'kol-ui-canvas';

      topBarEl = document.createElement('div');
      topBarEl.className = 'kol-ui-topbar';

      toastEl = document.createElement('div');
      toastEl.className = 'kol-ui-toast-bar';

      dockEl = document.createElement('div');
      dockEl.className = 'kol-ui-bottom-dock';

      shell.appendChild(canvasEl);
      shell.appendChild(topBarEl);
      shell.appendChild(toastEl);
      shell.appendChild(dockEl);

      applyUiScale(session.settings);
      bindCanvasInputs(canvasEl);
      refreshHudDom();

      lastFrameMs = performance.now();
      rafId = window.requestAnimationFrame(mainLoop);
    }

    function bindCanvasInputs(canvas) {
      const sw = window.KoloniaSwiat;
      const eco = window.KoloniaEkonomia;
      const obr = window.KoloniaObrona;
      const cat = window.KoloniaObronaKatalog;
      const phys = window.KoloniaFizykaChwyt;
      const tut = window.KoloniaTutorial;

      canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      canvas.addEventListener('pointerdown', (e) => {
        if (!activeSession) return;
        const pos = screenToWorldTile(canvas, activeSession, e.clientX, e.clientY);
        pointer.worldX = pos.worldX;
        pointer.worldY = pos.worldY;
        pointer.inside = true;

        // Prawy lub środkowy przycisk = płynne przesuwanie kamery
        if (e.button === 2 || e.button === 1) {
          pointer.panning = true;
          pointer.panLastX = e.clientX;
          pointer.panLastY = e.clientY;
          return;
        }
        if (e.button !== 0) return;

        const isWave = activeSession.defense.phase === obr.WAVE_PHASES.ACTIVE;
        const mode = activeSession.uiMode;
        const tool = activeSession.uiState.tool;
        const gx = Math.floor(pos.worldX);
        const gy = Math.floor(pos.worldY);

        // 1. Tryb Interakcji lub narzędzie Chwyć/Wyrwij (People Playground)
        if (mode === UI_MODES.INTERACT || (mode === UI_MODES.BUILD && tool === BUILD_TOOLS.GRAB)) {
          if (!isWave) {
            const grabRes = phys.beginPointerGrab(
              activeSession.physics,
              activeSession.world,
              activeSession.units,
              pos.worldX,
              pos.worldY,
              { isWaveActive: isWave }
            );
            if (grabRes.ok && grabRes.kind === 'unit') {
              activeSession.uiState.selectedUnitUid = grabRes.uid;
              activeSession.uiState.selectedStructureUid = null;
              notifyTutorial(tut.TUTORIAL_EVENTS.UNIT_GRABBED);
              notifyTutorial(tut.TUTORIAL_EVENTS.UNIT_INSPECTED);
              refreshHudDom();
              return;
            }
            if (grabRes.ok) return;
          }
          // Wybór obiektu / jednostki kliknięciem także w trakcie fali
          const picked = phys.pickTargetAt(activeSession.physics, activeSession.world, activeSession.units, pos.worldX, pos.worldY);
          if (picked && picked.kind === 'unit') {
            activeSession.uiState.selectedUnitUid = picked.uid;
            activeSession.uiState.selectedStructureUid = null;
            notifyTutorial(tut.TUTORIAL_EVENTS.UNIT_INSPECTED);
            refreshHudDom();
          } else {
            const st = sw.getStructureAt(activeSession.world, gx, gy);
            if (st) {
              activeSession.uiState.selectedStructureUid = st.uid;
              activeSession.uiState.selectedUnitUid = null;
              refreshHudDom();
            }
          }
          return;
        }

        // 2. Tryb Budowania (blokowany podczas fali)
        if (mode === UI_MODES.BUILD) {
          if (isWave) {
            showToast('Budowanie i kopanie są zablokowane podczas aktywnej fali.');
            return;
          }
          if (tool === BUILD_TOOLS.DIG) {
            pointer.digDragging = true;
            pointer.digStartX = gx;
            pointer.digStartY = gy;
            return;
          }
          if (tool === BUILD_TOOLS.PLACE) {
            const bId = activeSession.uiState.selectedBlockId;
            const bDef = cat.getBlock(bId);
            const res = eco.enqueueConstruction(
              activeSession.economy,
              activeSession.world,
              bId,
              gx,
              gy,
              activeSession.uiState.selectedOrientation || 0,
              isWave
            );
            if (res.ok) {
              notifyTutorial(tut.TUTORIAL_EVENTS.STRUCTURE_PLACED, { filter: bDef ? bDef.filter : null });
            } else {
              showToast(res.reason);
            }
            refreshHudDom();
            return;
          }
          if (tool === BUILD_TOOLS.ROTATE) {
            const st = sw.getStructureAt(activeSession.world, gx, gy);
            if (st) {
              const res = obr.rotateStructure(activeSession.defense, activeSession.world, st.uid);
              showToast(res.ok ? 'Obrócono konstrukcję.' : res.reason);
              if (res.ok) notifyTutorial(tut.TUTORIAL_EVENTS.STRUCTURE_ROTATED);
            }
            return;
          }
          if (tool === BUILD_TOOLS.SALVAGE) {
            const st = sw.getStructureAt(activeSession.world, gx, gy);
            if (st) {
              const res = obr.salvageStructure(activeSession.defense, activeSession.world, activeSession.economy, st.uid);
              showToast(res.ok ? 'Rozebrano konstrukcję i odzyskano część surowców.' : res.reason);
              refreshHudDom();
            }
          }
        }
      });

      canvas.addEventListener('pointermove', (e) => {
        if (!activeSession) return;
        const pos = screenToWorldTile(canvas, activeSession, e.clientX, e.clientY);
        pointer.worldX = pos.worldX;
        pointer.worldY = pos.worldY;
        pointer.inside = true;

        if (pointer.panning) {
          const sens = clampNum(activeSession.settings && activeSession.settings.cameraSpeed, 0.5, 2.2, 1.0);
          const dx = (e.clientX - pointer.panLastX) / activeSession.camera.zoom * sens;
          const dy = (e.clientY - pointer.panLastY) / activeSession.camera.zoom * sens;
          activeSession.camera.x -= dx;
          activeSession.camera.y -= dy;
          pointer.panLastX = e.clientX;
          pointer.panLastY = e.clientY;
          clampCamera(canvas, activeSession);
          notifyTutorial(tut.TUTORIAL_EVENTS.CAMERA_MOVED);
          return;
        }

        if (activeSession.physics && activeSession.physics.pointer.isDown) {
          const upd = phys.updatePointerGrab(
            activeSession.physics,
            activeSession.world,
            activeSession.ai,
            activeSession.defense,
            pos.worldX,
            pos.worldY,
            0.016
          );
          if (upd.tornOut) {
            notifyTutorial(tut.TUTORIAL_EVENTS.BLOCK_TORN_OUT);
          }
        }
      });

      const handlePointerUp = () => {
        if (!activeSession) return;
        if (pointer.panning) {
          pointer.panning = false;
        }
        if (pointer.digDragging) {
          pointer.digDragging = false;
          const res = sw.addDigOrderRect(
            activeSession.world,
            pointer.digStartX,
            pointer.digStartY,
            Math.floor(pointer.worldX),
            Math.floor(pointer.worldY),
            activeSession.defense.phase === obr.WAVE_PHASES.ACTIVE
          );
          if (res.ok && res.added > 0) {
            showToast(`Zlecono kopanie ${res.added} kafelków.`);
            notifyTutorial(tut.TUTORIAL_EVENTS.DIG_ORDERED);
          }
        }
        if (activeSession.physics && activeSession.physics.pointer.isDown) {
          const rel = phys.releasePointerGrab(activeSession.physics, activeSession.units);
          if (rel.wasClick && rel.releasedKind === phys.GRAB_MODES.TEARING_BLOCK) {
            activeSession.uiState.selectedStructureUid = rel.uid;
            activeSession.uiState.selectedUnitUid = null;
            refreshHudDom();
          }
        }
      };

      canvas.addEventListener('pointerup', handlePointerUp);
      canvas.addEventListener('pointerleave', () => {
        pointer.inside = false;
        pointer.panning = false;
      });

      canvas.addEventListener('wheel', (e) => {
        if (!activeSession) return;
        e.preventDefault();
        const sens = clampNum(activeSession.settings && activeSession.settings.scrollSensitivity, 0.5, 2.0, 1.0);
        const factor = e.deltaY > 0 ? (1 - 0.1 * sens) : (1 + 0.1 * sens);
        activeSession.camera.zoom = clampNum(activeSession.camera.zoom * factor, 0.55, 1.9, 1.0);
        clampCamera(canvas, activeSession);
        notifyTutorial(tut.TUTORIAL_EVENTS.CAMERA_ZOOMED);
      }, { passive: false });
    }

    // Skróty klawiszowe (kamera WASD/Strzałki, R = obrót, 1/2/3 = tryby UI)
    const onKeyDown = (e) => {
      if (!activeSession || !canvasEl || settingsModalHandle) return;
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      const k = e.key.toLowerCase();
      keysDown.add(k);

      if (k === 'r' && activeSession.defense.phase !== 'active') {
        activeSession.uiState.selectedOrientation = activeSession.uiState.selectedOrientation === 180 ? 0 : 180;
        if (activeSession.uiState.selectedStructureUid) {
          const res = window.KoloniaObrona.rotateStructure(
            activeSession.defense,
            activeSession.world,
            activeSession.uiState.selectedStructureUid
          );
          if (res.ok) notifyTutorial(window.KoloniaTutorial.TUTORIAL_EVENTS.STRUCTURE_ROTATED);
        } else {
          notifyTutorial(window.KoloniaTutorial.TUTORIAL_EVENTS.STRUCTURE_ROTATED);
          showToast(`Obrót stawiania: ${activeSession.uiState.selectedOrientation === 180 ? 'Lewo' : 'Prawo'}.`);
        }
      } else if (k === '1' && activeSession.defense.phase !== 'active') {
        activeSession.uiMode = UI_MODES.BUILD;
        activeSession.uiState.mode = UI_MODES.BUILD;
        refreshHudDom();
      } else if (k === '2') {
        activeSession.uiMode = UI_MODES.INTERACT;
        activeSession.uiState.mode = UI_MODES.INTERACT;
        notifyTutorial(window.KoloniaTutorial.TUTORIAL_EVENTS.UI_MODE_INTERACT);
        refreshHudDom();
      } else if (k === '3') {
        activeSession.uiMode = UI_MODES.COMBAT;
        activeSession.uiState.mode = UI_MODES.COMBAT;
        refreshHudDom();
      }
    };

    const onKeyUp = (e) => {
      keysDown.delete(e.key.toLowerCase());
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    registerCleanup(() => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    });

    // Główna pętla czasu rzeczywistego (realtime — bez pauzy taktycznej)
    function mainLoop(nowMs) {
      if (destroyed || !activeSession || !canvasEl) return;
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;

      const ecoMod = window.KoloniaEkonomia;
      const obrMod = window.KoloniaObrona;
      const aiMod = window.KoloniaAI;
      const physMod = window.KoloniaFizykaChwyt;
      const dlcMod = window.KoloniaDLC;
      const saveMod = window.KoloniaZapis;
      const tutMod = window.KoloniaTutorial;

      // 1. Płynny ruch kamery z klawiatury
      const camSpd = 460 * clampNum(activeSession.settings && activeSession.settings.cameraSpeed, 0.5, 2.2, 1.0) / activeSession.camera.zoom;
      let camMoved = false;
      if (keysDown.has('a') || keysDown.has('arrowleft'))  { activeSession.camera.x -= camSpd * dt; camMoved = true; }
      if (keysDown.has('d') || keysDown.has('arrowright')) { activeSession.camera.x += camSpd * dt; camMoved = true; }
      if (keysDown.has('w') || keysDown.has('arrowup'))    { activeSession.camera.y -= camSpd * dt; camMoved = true; }
      if (keysDown.has('s') || keysDown.has('arrowdown'))  { activeSession.camera.y += camSpd * dt; camMoved = true; }
      if (camMoved) {
        clampCamera(canvasEl, activeSession);
        notifyTutorial(tutMod.TUTORIAL_EVENTS.CAMERA_MOVED);
      }

      const isWaveActive = activeSession.defense.phase === obrMod.WAVE_PHASES.ACTIVE;
      const prevLooseCount = activeSession.physics ? activeSession.physics.looseBlocks.size : 0;

      // 2. Automatyczne przełączenie paska UI w Tryb Walki po starcie fali
      if (isWaveActive && !prevWaveActive) {
        prevWaveActive = true;
        activeSession.uiMode = UI_MODES.COMBAT;
        activeSession.uiState.mode = UI_MODES.COMBAT;
        notifyTutorial(tutMod.TUTORIAL_EVENTS.WAVE_STARTED);
        refreshHudDom();
      } else if (!isWaveActive && prevWaveActive) {
        prevWaveActive = false;
        refreshHudDom();
      }

      // 3. Ekonomia, kolejki budowy/kopania/szkolenia i przyrost naturalny
      const prodRes = ecoMod.tickEconomyProduction(activeSession.economy, activeSession.world, activeSession.units, dt, {
        isWaveActive
      });
      if (prodRes.bornUnits && prodRes.bornUnits.length > 0) {
        prodRes.bornUnits.forEach((u) => activeSession.units.push(u));
        showToast(`Nowy osadnik dołączył do kolonii!`);
      }

      const qRes = ecoMod.tickQueues(activeSession.economy, activeSession.world, activeSession.units, dt, {
        isWaveActive
      });
      if (qRes.trainedUnits && qRes.trainedUnits.length > 0) {
        qRes.trainedUnits.forEach((u) => activeSession.units.push(u));
      }
      if (qRes.dugTiles && qRes.dugTiles.length > 0) {
        notifyTutorial(tutMod.TUTORIAL_EVENTS.FOG_REVEALED);
      }

      // 4. Obrona, fale, wieże, pułapki i raportowanie uczciwego XP po fali
      obrMod.tickDefenseSystems(activeSession.defense, activeSession.world, activeSession.economy, activeSession.units, dt, {
        aiKnowledge: aiMod.getAiKnowledgeSnapshot(activeSession.ai),
        rng: () => activeSession.rng.next(),
        onWaveEnded(telemetry, playerWon) {
          aiMod.recordWaveOutcomeAndLearn(activeSession.ai, activeSession.world, telemetry, playerWon);
          const hasDamage = activeSession.defense.repairAllAvailable;
          notifyTutorial(tutMod.TUTORIAL_EVENTS.WAVE_WON, { hasDamageToRepair: hasDamage });

          if (!activeSession.isTutorialSandbox && dlcMod) {
            const deltaSec = activeSession.sessionStats.xpDeltaPlaySec || 0;
            const xpRes = dlcMod.reportKoloniaProgress(activeSession, deltaSec, { waveJustCleared: true });
            activeSession.sessionStats.xpDeltaPlaySec = 0;
            dlcMod.syncDlcToEconomy(activeSession.economy);
            if (xpRes.xpGranted > 0) {
              showToast(`Fala odparta! +${xpRes.xpGranted} XP konsoli.`);
            }
          }
          if (!activeSession.isTutorialSandbox && saveMod) {
            saveMod.saveQuickAuto(activeSession);
          }
          refreshHudDom();
        },
        onDefeat(telemetry) {
          aiMod.recordWaveOutcomeAndLearn(activeSession.ai, activeSession.world, telemetry, false);
          let xpRes = null;
          if (!activeSession.isTutorialSandbox && dlcMod) {
            xpRes = dlcMod.reportKoloniaProgress(activeSession, activeSession.sessionStats.xpDeltaPlaySec || 0);
            activeSession.sessionStats.xpDeltaPlaySec = 0;
          }
          renderDefeatScreen(xpRes);
        }
      });

      // 5. AI wrogów (wielotorowe) i jednostek własnych
      aiMod.tickEnemiesAI(activeSession.ai, activeSession.world, activeSession.defense, activeSession.economy, activeSession.units, dt, {
        onDefeat(telemetry) {
          aiMod.recordWaveOutcomeAndLearn(activeSession.ai, activeSession.world, telemetry, false);
          let xpRes = null;
          if (!activeSession.isTutorialSandbox && dlcMod) {
            xpRes = dlcMod.reportKoloniaProgress(activeSession, activeSession.sessionStats.xpDeltaPlaySec || 0);
            activeSession.sessionStats.xpDeltaPlaySec = 0;
          }
          renderDefeatScreen(xpRes);
        }
      });
      aiMod.tickUnitsAI(activeSession.ai, activeSession.world, activeSession.defense, activeSession.economy, activeSession.units, dt);

      // 6. Fizyka chwytu (People Playground) i wykrywanie dokowania dla tutorialu
      physMod.tickPhysics(activeSession.physics, activeSession.world, activeSession.ai, activeSession.defense, activeSession.units, dt);
      if (prevLooseCount > 0 && activeSession.physics.looseBlocks.size < prevLooseCount) {
        notifyTutorial(tutMod.TUTORIAL_EVENTS.BLOCK_SNAPPED);
      }

      // 7. Licznik czasu do anty-exploitowego XP oraz okresowy autozapis (co 45s)
      if (!activeSession.isTutorialSandbox && activeSession.sessionStats) {
        activeSession.sessionStats.xpDeltaPlaySec += dt;
        activeSession.sessionStats.lastAutosaveSec += dt;
        if (activeSession.sessionStats.lastAutosaveSec >= 45 && !isWaveActive) {
          activeSession.sessionStats.lastAutosaveSec = 0;
          saveMod.saveQuickAuto(activeSession);
        }
      }

      // 8. Rysowanie klatki Canvas + lekkie odświeżanie HUD (2x/s, bez zrywania focusu)
      renderWorldCanvas(canvasEl, activeSession, pointer);
      hudThrottleSec += dt;
      if (hudThrottleSec >= 0.5) {
        hudThrottleSec = 0;
        if (topBarEl) {
          topBarEl.innerHTML = buildTopBarHtml(activeSession);
          bindHudEvents();
        }
      }

      rafId = window.requestAnimationFrame(mainLoop);
    }

    // Ekran ładowania 12 modułów -> wejście do niezależnego menu tytułowego
    const loader = document.createElement('div');
    loader.className = 'kol-ui-loader';
    loader.innerHTML = `<div style="font-weight:700;color:#fbbf24;">${GAME_TITLE}</div><div data-load-txt>Ładowanie modułów kolonii...</div>`;
    shell.appendChild(loader);

    ensureAllModulesLoaded((cur, total, file) => {
      const txt = loader.querySelector('[data-load-txt]');
      if (txt) txt.textContent = `Ładowanie modułu ${cur}/${total}: ${file}`;
    }).then(() => {
      if (destroyed) return;
      openMainMenuView();
    }).catch((err) => {
      if (destroyed) return;
      loader.innerHTML = `<div style="color:#fca5a5;font-weight:700;">Błąd ładowania modułów gry</div><div style="font-size:12.5px;color:#cbd5e1;">${escHtml(err && err.message ? err.message : 'Sprawdź obecność plików gra-kolonia-*.js w katalogu Gry/')}</div>`;
    });

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      if (activeSession && !activeSession.isTutorialSandbox && window.KoloniaZapis) {
        window.KoloniaZapis.saveQuickAuto(activeSession);
      }
      if (menuHandle) {
        menuHandle.destroy();
        menuHandle = null;
      }
      teardownGameplayDom();
      cleanups.forEach((fn) => {
        try { fn(); } catch (_err) {}
      });
      cleanups.length = 0;
      if (shell.parentNode) shell.parentNode.removeChild(shell);
    }

    return {
      destroy,
      unmount: destroy,
      getActiveSession: () => activeSession,
      openMenu: () => openMainMenuView()
    };
  }

  // -------------------------------------------------------------------------
  // [10] REJESTRACJA W GameEngine v2.0 I EKSPORT window.KoloniaGra
  // -------------------------------------------------------------------------
  const gameDescriptor = {
    id: GAME_ID,
    name: GAME_TITLE,
    title: GAME_TITLE,
    category: 'Strategia / Obrona',
    version: '1.0.0',
    mount(container, ctx) {
      return createColonyGameInstance(container, ctx || {});
    },
    init(container, ctx) {
      return createColonyGameInstance(container, ctx || {});
    }
  };

  if (window.GameEngine && typeof window.GameEngine.register === 'function') {
    try {
      if (window.GameEngine.register.length >= 2) {
        window.GameEngine.register(GAME_ID, gameDescriptor);
      } else {
        window.GameEngine.register(gameDescriptor);
      }
    } catch (_err) {
      try {
        window.GameEngine.register(gameDescriptor);
      } catch (_err2) {}
    }
  }

  window.KoloniaGra = Object.freeze({
    GAME_ID,
    GAME_TITLE,
    UI_MODES,
    BUILD_TOOLS,
    MODULE_MANIFEST,
    ensureAllModulesLoaded,
    mount: createColonyGameInstance,
    descriptor: gameDescriptor
  });
})();
