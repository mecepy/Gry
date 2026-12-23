/* ==========================================================================
   # MODUŁ: gra-kolonia-menu.js
   # ETAP: Etap 4 — Menu i tutorial (Waga 4 / Średnia)
   # ZAKRES: Niezależne menu tytułowe gry z własną stylistyką (niezależną od
             motywu konsoli) i animowanym tłem Canvas (panorama zamku Króla,
             paralaksa chmur, drżące pochodnie, iskry i odległy front),
             zaawansowany generator rozgrywki przed startem (poziom trudności,
             seed, presety terenu, gęstość złóż, tempo fal, przełączniki wody,
             lasów, jaskiń, rzadkich rud i mgły odkrycia) z panelem ostrzeżeń
             o konkretnych konsekwencjach wyłączeń, import zapisu .json,
             wejście do tutorialu oraz wspólny panel ustawień działający
             zarówno w menu startowym, jak i jako nakładka w trakcie gry
             (z opcją powrotu do tutorialu w dowolnym momencie).
   # ZALEŻNOŚCI: Opcjonalnie window.KoloniaSwiat (presety, domyślny konfig i
                 walidator ostrzeżeń), window.KoloniaDLC (podgląd bonusów
                 konta), window.KoloniaZapis (walidacja importu .json).
   # SEKCJE:
     - [01] Stałe, domyślne ustawienia, poziomy trudności i klucz zapisu
     - [02] Biblioteka wektorowych ikon SVG (zero emoji)
     - [03] Autonomiczne style CSS (izolowane prefiksem kol-menu-)
     - [04] Silnik animowanego tła Canvas (zamek, chmury, pochodnie, iskry)
     - [05] Zarządzanie ustawieniami (normalizacja, zapis, nasłuch na żywo)
     - [06] Generator świata przed startem i panel ostrzeżeń o wyłączeniach
     - [07] Widok główny menu, podgląd DLC/rangi i import zapisu .json
     - [08] Wspólny panel ustawień (menu startowe + modal w trakcie gry)
     - [09] Montowanie menu oraz nakładki pauzy z pełnym sprzątaniem zasobów
     - [10] Publiczne API modułu window.KoloniaMenu
   ========================================================================== */
(function () {
  'use strict';

  const NAMESPACE = 'KoloniaMenu';
  const SCHEMA_VERSION = 1;
  const SETTINGS_STORAGE_KEY = 'mecepy_kolonia_settings_v1';
  const STYLE_TAG_ID = 'kol-menu-autonomous-styles';

  // -------------------------------------------------------------------------
  // [01] STAŁE, DOMYŚLNE USTAWIENIA, POZIOMY TRUDNOŚCI I KLUCZ ZAPISU
  // -------------------------------------------------------------------------
  const MENU_VIEWS = Object.freeze({
    HOME:      'home',
    GENERATOR: 'generator',
    SETTINGS:  'settings',
    DLC:       'dlc'
  });

  const DIFFICULTY_META = Object.freeze([
    Object.freeze({
      id: 'easy',
      name: 'Spokojne Królestwo',
      badge: 'ŁATWY',
      accent: '#34d399',
      summary: 'Większe zapasy na starcie, słabsze fale (0.78x) i wyższe nagrody w Koronach.'
    }),
    Object.freeze({
      id: 'normal',
      name: 'Królewski Balans',
      badge: 'ZALECANY',
      accent: '#fbbf24',
      summary: 'Domyślny, pełny balans ekonomii, adaptacyjnego AI i wielotorowych oblężeń.'
    }),
    Object.freeze({
      id: 'hard',
      name: 'Żelazne Oblężenie',
      badge: 'TRUDNY',
      accent: '#f97316',
      summary: 'Silniejsi napastnicy (1.24x), szybsza presja fal i mniejsze zapasy startowe.'
    }),
    Object.freeze({
      id: 'nightmare',
      name: 'Korona w Płomieniach',
      badge: 'KOSZMAR',
      accent: '#ef4444',
      summary: 'Brutalne fale (1.52x), ciasna ekonomia i bezlitosne przełamywanie słabych punktów.'
    })
  ]);

  const DEFAULT_SETTINGS = Object.freeze({
    schemaVersion: SCHEMA_VERSION,
    masterVolume: 0.75,      // 0..1
    sfxVolume: 0.85,         // 0..1
    musicVolume: 0.55,       // 0..1
    muted: false,
    cameraSpeed: 1.0,        // 0.5..2.2
    scrollSensitivity: 1.0,  // 0.5..2.0
    edgeScroll: false,       // Przesuwanie kamery krawędzią ekranu
    showGrid: true,          // Siatka budowania
    showHints: true,         // Podpowiedzi kontekstowe
    showDamageNumbers: true, // Unoszące się obrażenia i komunikaty
    showGrabQuotes: true,    // Komiczne dymki cytatów (People Playground)
    uiScale: 1.0,            // 0.85..1.25
    lightAnimations: false   // Tryb lekkich animacji (mniej cząsteczek i poświat)
  });

  // -------------------------------------------------------------------------
  // [02] BIBLIOTEKA WEKTOROWYCH IKON SVG (ZERO EMOJI)
  // -------------------------------------------------------------------------
  function iconSvg(name, size = 18) {
    const s = Math.max(12, Math.min(48, Number(size) || 18));
    const common = `width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`;

    switch (name) {
      case 'crown':
        return `<svg ${common}><path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18z"/><line x1="4" y1="21" x2="20" y2="21"/></svg>`;
      case 'castle':
        return `<svg ${common}><path d="M4 21V8h3V5h2v3h6V5h2v3h3v13H4z"/><path d="M10 21v-5a2 2 0 0 1 4 0v5"/></svg>`;
      case 'play':
        return `<svg ${common}><polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/></svg>`;
      case 'book':
        return `<svg ${common}><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`;
      case 'upload':
        return `<svg ${common}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`;
      case 'download':
        return `<svg ${common}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
      case 'settings':
        return `<svg ${common}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;
      case 'warning':
        return `<svg ${common}><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
      case 'check':
        return `<svg ${common}><polyline points="20 6 9 17 4 12"/></svg>`;
      case 'shield':
        return `<svg ${common}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`;
      case 'dice':
        return `<svg ${common}><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1" fill="currentColor"/></svg>`;
      case 'back':
        return `<svg ${common}><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`;
      case 'close':
        return `<svg ${common}><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
      case 'award':
        return `<svg ${common}><circle cx="12" cy="8" r="6"/><path d="M8.21 13.89L7 22l5-3 5 3-1.21-8.12"/></svg>`;
      case 'exit':
        return `<svg ${common}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`;
      default:
        return `<svg ${common}><circle cx="12" cy="12" r="8"/></svg>`;
    }
  }

  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // -------------------------------------------------------------------------
  // [03] AUTONOMICZNE STYLE CSS (IZOLOWANE PREFIKSEM kol-menu-)
  // -------------------------------------------------------------------------
  function ensureAutonomousStyles() {
    if (document.getElementById(STYLE_TAG_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_TAG_ID;
    style.textContent = `
      .kol-menu-root {
        position: relative;
        width: 100%;
        height: 100%;
        min-height: 540px;
        overflow: hidden;
        background: #0b0f19;
        color: #f1f5f9;
        font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
        user-select: none;
        box-sizing: border-box;
      }
      .kol-menu-root *, .kol-menu-modal-backdrop * {
        box-sizing: border-box;
      }
      .kol-menu-bg-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
        z-index: 0;
      }
      .kol-menu-vignette {
        position: absolute;
        inset: 0;
        z-index: 1;
        pointer-events: none;
        background:
          radial-gradient(circle at 22% 58%, rgba(251, 146, 60, 0.14), transparent 46%),
          radial-gradient(circle at 84% 68%, rgba(239, 68, 68, 0.12), transparent 42%),
          linear-gradient(90deg, rgba(8, 12, 22, 0.86) 0%, rgba(8, 12, 22, 0.56) 48%, rgba(8, 12, 22, 0.72) 100%);
      }
      .kol-menu-layer {
        position: relative;
        z-index: 2;
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        padding: 24px 28px;
        overflow-y: auto;
      }
      .kol-menu-home-grid {
        display: grid;
        grid-template-columns: minmax(290px, 410px) 1fr;
        gap: 28px;
        align-items: center;
        margin: auto 0;
        max-width: 1180px;
        width: 100%;
        align-self: center;
      }
      .kol-menu-panel {
        background: rgba(15, 23, 42, 0.86);
        border: 1px solid rgba(251, 191, 36, 0.28);
        border-radius: 14px;
        padding: 22px 24px;
        backdrop-filter: blur(8px);
        box-shadow: 0 22px 48px rgba(0, 0, 0, 0.55);
      }
      .kol-menu-eyebrow {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: #fbbf24;
        margin-bottom: 8px;
      }
      .kol-menu-title {
        margin: 0 0 8px 0;
        font-size: 30px;
        line-height: 1.12;
        font-weight: 800;
        color: #f8fafc;
        text-shadow: 0 3px 16px rgba(0, 0, 0, 0.65);
      }
      .kol-menu-subtitle {
        margin: 0 0 20px 0;
        font-size: 13.5px;
        line-height: 1.48;
        color: #cbd5e1;
      }
      .kol-menu-btn-stack {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .kol-menu-btn {
        display: inline-flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        width: 100%;
        padding: 11px 15px;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.24);
        background: rgba(30, 41, 59, 0.85);
        color: #f8fafc;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: transform 0.12s ease, background 0.15s ease, border-color 0.15s ease;
        text-align: left;
      }
      .kol-menu-btn:hover:not(:disabled) {
        background: rgba(51, 65, 85, 0.95);
        border-color: rgba(251, 191, 36, 0.55);
        transform: translateY(-1px);
      }
      .kol-menu-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
      .kol-menu-btn-primary {
        background: linear-gradient(135deg, #d97706 0%, #b45309 100%);
        border-color: rgba(253, 224, 71, 0.55);
        color: #fffbeb;
        box-shadow: 0 8px 22px rgba(217, 119, 6, 0.32);
      }
      .kol-menu-btn-primary:hover:not(:disabled) {
        background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
        border-color: #fde047;
      }
      .kol-menu-btn-accent {
        background: rgba(14, 116, 144, 0.35);
        border-color: rgba(56, 189, 248, 0.42);
        color: #e0f2fe;
      }
      .kol-menu-btn-danger {
        background: rgba(153, 27, 27, 0.38);
        border-color: rgba(248, 113, 113, 0.45);
        color: #fee2e2;
      }
      .kol-menu-btn-left {
        display: inline-flex;
        align-items: center;
        gap: 10px;
      }
      .kol-menu-btn-tag {
        font-size: 11px;
        font-weight: 700;
        padding: 2px 7px;
        border-radius: 6px;
        background: rgba(15, 23, 42, 0.55);
        color: #fde68a;
        letter-spacing: 0.04em;
      }
      .kol-menu-brief {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
      }
      .kol-menu-brief-card {
        background: rgba(15, 23, 42, 0.72);
        border: 1px solid rgba(148, 163, 184, 0.18);
        border-radius: 11px;
        padding: 14px 16px;
      }
      .kol-menu-brief-card h4 {
        margin: 0 0 6px 0;
        font-size: 13px;
        color: #fbbf24;
        display: flex;
        align-items: center;
        gap: 7px;
      }
      .kol-menu-brief-card p {
        margin: 0;
        font-size: 12.5px;
        line-height: 1.45;
        color: #cbd5e1;
      }
      .kol-menu-subview {
        max-width: 1120px;
        width: 100%;
        margin: auto;
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .kol-menu-subhead {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        flex-wrap: wrap;
        border-bottom: 1px solid rgba(148, 163, 184, 0.2);
        padding-bottom: 12px;
      }
      .kol-menu-subhead h2 {
        margin: 0;
        font-size: 20px;
        display: inline-flex;
        align-items: center;
        gap: 10px;
        color: #f8fafc;
      }
      .kol-menu-gen-grid {
        display: grid;
        grid-template-columns: minmax(0, 1.35fr) minmax(280px, 0.95fr);
        gap: 18px;
        align-items: start;
      }
      .kol-menu-field-group {
        margin-bottom: 14px;
      }
      .kol-menu-label {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 12.5px;
        font-weight: 600;
        color: #e2e8f0;
        margin-bottom: 6px;
      }
      .kol-menu-label span.val {
        color: #fbbf24;
        font-variant-numeric: tabular-nums;
      }
      .kol-menu-input-row {
        display: flex;
        gap: 8px;
      }
      .kol-menu-input, .kol-menu-select {
        width: 100%;
        padding: 9px 11px;
        border-radius: 8px;
        border: 1px solid rgba(148, 163, 184, 0.3);
        background: rgba(15, 23, 42, 0.9);
        color: #f8fafc;
        font-size: 13.5px;
      }
      .kol-menu-range {
        width: 100%;
        accent-color: #f59e0b;
        cursor: pointer;
      }
      .kol-menu-diff-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .kol-menu-diff-card {
        padding: 10px 11px;
        border-radius: 9px;
        border: 1px solid rgba(148, 163, 184, 0.24);
        background: rgba(30, 41, 59, 0.6);
        cursor: pointer;
        text-align: left;
        color: #f1f5f9;
        transition: border-color 0.14s ease, background 0.14s ease;
      }
      .kol-menu-diff-card.is-active {
        border-color: #fbbf24;
        background: rgba(217, 119, 6, 0.2);
      }
      .kol-menu-diff-card .head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-weight: 700;
        font-size: 13px;
        margin-bottom: 3px;
      }
      .kol-menu-diff-card .desc {
        font-size: 11.5px;
        line-height: 1.35;
        color: #cbd5e1;
      }
      .kol-menu-toggle-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .kol-menu-toggle {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 9px 11px;
        border-radius: 8px;
        background: rgba(30, 41, 59, 0.65);
        border: 1px solid rgba(148, 163, 184, 0.2);
        font-size: 12.5px;
        cursor: pointer;
      }
      .kol-menu-toggle input {
        width: 16px;
        height: 16px;
        accent-color: #f59e0b;
        cursor: pointer;
      }
      .kol-menu-warnings-box {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .kol-menu-warn-ok {
        padding: 13px 14px;
        border-radius: 10px;
        border: 1px solid rgba(52, 211, 153, 0.42);
        background: rgba(6, 78, 59, 0.35);
        color: #d1fae5;
        font-size: 12.5px;
        line-height: 1.45;
      }
      .kol-menu-warn-card {
        padding: 12px 13px;
        border-radius: 10px;
        border: 1px solid rgba(251, 191, 36, 0.45);
        background: rgba(120, 53, 15, 0.36);
        color: #fef3c7;
        font-size: 12.5px;
      }
      .kol-menu-warn-card.sev-high {
        border-color: rgba(248, 113, 113, 0.65);
        background: rgba(127, 29, 29, 0.42);
        color: #fee2e2;
      }
      .kol-menu-warn-card.sev-info {
        border-color: rgba(56, 189, 248, 0.48);
        background: rgba(12, 74, 110, 0.38);
        color: #e0f2fe;
      }
      .kol-menu-warn-title {
        display: flex;
        align-items: center;
        gap: 7px;
        font-weight: 700;
        margin-bottom: 6px;
      }
      .kol-menu-warn-list {
        margin: 0;
        padding-left: 18px;
        line-height: 1.4;
      }
      .kol-menu-settings-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px;
      }
      .kol-menu-settings-sec {
        background: rgba(30, 41, 59, 0.52);
        border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 10px;
        padding: 14px 15px;
      }
      .kol-menu-settings-sec h3 {
        margin: 0 0 12px 0;
        font-size: 13.5px;
        text-transform: uppercase;
        letter-spacing: 0.07em;
        color: #fbbf24;
      }
      .kol-menu-footer-actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        padding-top: 8px;
        border-top: 1px solid rgba(148, 163, 184, 0.18);
      }
      .kol-menu-footer-actions .kol-menu-btn {
        width: auto;
        min-width: 150px;
        justify-content: center;
      }
      .kol-menu-modal-backdrop {
        position: absolute;
        inset: 0;
        z-index: 60;
        background: rgba(5, 8, 16, 0.78);
        backdrop-filter: blur(6px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 18px;
        color: #f1f5f9;
        font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      }
      .kol-menu-modal-card {
        width: 100%;
        max-width: 820px;
        max-height: 92%;
        overflow-y: auto;
        background: #0f172a;
        border: 1px solid rgba(251, 191, 36, 0.35);
        border-radius: 14px;
        padding: 20px 22px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.7);
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .kol-menu-toast {
        padding: 9px 12px;
        border-radius: 8px;
        background: rgba(15, 23, 42, 0.92);
        border: 1px solid rgba(251, 191, 36, 0.45);
        color: #fef3c7;
        font-size: 12.5px;
      }
      @media (max-width: 860px) {
        .kol-menu-home-grid,
        .kol-menu-gen-grid,
        .kol-menu-settings-grid {
          grid-template-columns: 1fr;
        }
        .kol-menu-brief,
        .kol-menu-diff-grid,
        .kol-menu-toggle-grid {
          grid-template-columns: 1fr;
        }
      }
    `;
    document.head.appendChild(style);
  }

  // -------------------------------------------------------------------------
  // [04] SILNIK ANIMOWANEGO TŁA CANVAS (ZAMEK, CHMURY, POCHODNIE, ISKRY)
  // -------------------------------------------------------------------------
  function createAnimatedBackground(canvas, getSettingsFn) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return { start() {}, stop() {} };

    let rafId = 0;
    let running = false;
    let width = 1000;
    let height = 600;
    let lastTime = 0;
    let elapsed = 0;

    // Deterministyczne gwiazdy, chmury i iskry z pochodni
    const stars = [];
    for (let i = 0; i < 64; i++) {
      stars.push({
        x: (i * 137.5 % 100) / 100,
        y: (i * 43.1 % 46) / 100,
        r: 0.7 + (i % 3) * 0.55,
        phase: i * 0.9
      });
    }

    const clouds = [
      { x: 0.12, y: 0.16, w: 190, h: 36, speed: 6.5, alpha: 0.14 },
      { x: 0.48, y: 0.11, w: 250, h: 42, speed: 9.2, alpha: 0.12 },
      { x: 0.78, y: 0.22, w: 210, h: 34, speed: 5.1, alpha: 0.15 },
      { x: 0.32, y: 0.27, w: 165, h: 28, speed: 12.0, alpha: 0.09 }
    ];

    const embers = [];
    for (let i = 0; i < 36; i++) {
      embers.push({
        x: Math.random(),
        y: 0.45 + Math.random() * 0.5,
        vx: -8 + Math.random() * 24,
        vy: -14 - Math.random() * 26,
        size: 1.2 + Math.random() * 2.2,
        life: Math.random()
      });
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = Math.max(320, Math.round(rect.width || 960));
      height = Math.max(300, Math.round(rect.height || 580));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawFrame(dt) {
      const settings = typeof getSettingsFn === 'function' ? getSettingsFn() : DEFAULT_SETTINGS;
      const lightMode = Boolean(settings && settings.lightAnimations);
      elapsed += dt;

      // 1. Niebo o zmierzchu nad królestwem
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#070b14');
      sky.addColorStop(0.42, '#131d33');
      sky.addColorStop(0.75, '#2b2434');
      sky.addColorStop(1, '#141722');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Księżyc nad wschodnią linią lasu
      const moonX = width * 0.74;
      const moonY = height * 0.19;
      const moonGlow = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 95);
      moonGlow.addColorStop(0, 'rgba(254, 243, 199, 0.34)');
      moonGlow.addColorStop(1, 'rgba(254, 243, 199, 0)');
      ctx.fillStyle = moonGlow;
      ctx.beginPath();
      ctx.arc(moonX, moonY, 95, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(moonX, moonY, 22, 0, Math.PI * 2);
      ctx.fill();

      // 2. Gwiazdy
      for (let i = 0; i < stars.length; i++) {
        const st = stars[i];
        const twinkle = lightMode ? 0.55 : (0.35 + 0.65 * Math.abs(Math.sin(elapsed * 1.4 + st.phase)));
        ctx.fillStyle = `rgba(226, 232, 240, ${(twinkle * 0.75).toFixed(2)})`;
        ctx.fillRect(st.x * width, st.y * height, st.r * 1.6, st.r * 1.6);
      }

      // 3. Chmury w paralaksie
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        if (!lightMode) {
          c.x = (c.x + (c.speed * dt) / width) % 1.25;
        }
        const cx = c.x * width - 120;
        const cy = c.y * height;
        ctx.fillStyle = `rgba(148, 163, 184, ${c.alpha})`;
        ctx.beginPath();
        ctx.ellipse(cx, cy, c.w * 0.5, c.h * 0.5, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + c.w * 0.28, cy - 6, c.w * 0.32, c.h * 0.44, 0, 0, Math.PI * 2);
        ctx.ellipse(cx - c.w * 0.25, cy + 3, c.w * 0.28, c.h * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Dalekie wzgórza (wschód -> zachód, styl widoku bocznego 2D)
      const groundBase = height * 0.76;
      ctx.fillStyle = '#141d2e';
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += 28) {
        const hill = Math.sin(x * 0.0065) * 34 + Math.cos(x * 0.014) * 14;
        ctx.lineTo(x, groundBase - 55 + hill);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();

      // 5. Pierwszy plan: płaski taras Tronu Króla po lewej i pagórki po prawej
      ctx.fillStyle = '#0c121e';
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += 20) {
        const blend = Math.min(1, Math.max(0, (x - width * 0.34) / (width * 0.18)));
        const hWave = (Math.sin(x * 0.011 + 1.2) * 24 + Math.cos(x * 0.023) * 10) * blend;
        ctx.lineTo(x, groundBase + hWave);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();

      // 6. Sylwetka Zamku Króla po lewej stronie (wieża tronowa, mur, blanki, sztandar)
      const castleX = Math.max(24, width * 0.07);
      const castleBaseY = groundBase + 4;
      ctx.fillStyle = '#111827';
      // Główna wieża
      ctx.fillRect(castleX, castleBaseY - 175, 76, 175);
      // Mur obronny i wieża prawa
      ctx.fillRect(castleX + 76, castleBaseY - 108, 128, 108);
      ctx.fillRect(castleX + 188, castleBaseY - 146, 56, 146);

      // Blanki
      for (let bx = 0; bx < 76; bx += 18) {
        ctx.fillRect(castleX + bx, castleBaseY - 189, 11, 14);
      }
      for (let bx = 0; bx < 120; bx += 20) {
        ctx.fillRect(castleX + 78 + bx, castleBaseY - 120, 12, 12);
      }
      for (let bx = 0; bx < 56; bx += 18) {
        ctx.fillRect(castleX + 188 + bx, castleBaseY - 158, 11, 12);
      }

      // Powiewający królewski sztandar
      const waveFlag = lightMode ? 0 : Math.sin(elapsed * 4.2) * 5;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(castleX + 38, castleBaseY - 189);
      ctx.lineTo(castleX + 38, castleBaseY - 232);
      ctx.stroke();

      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(castleX + 39, castleBaseY - 230);
      ctx.quadraticCurveTo(castleX + 64, castleBaseY - 226 + waveFlag, castleX + 82, castleBaseY - 221 - waveFlag * 0.6);
      ctx.lineTo(castleX + 39, castleBaseY - 208);
      ctx.closePath();
      ctx.fill();

      // 7. Drżące pochodnie na murach zamku i okna sali tronowej
      const flicker = lightMode ? 1.0 : (0.88 + Math.sin(elapsed * 13.7) * 0.07 + Math.cos(elapsed * 21.3) * 0.05);
      const torches = [
        { x: castleX + 20, y: castleBaseY - 142, r: 58 },
        { x: castleX + 132, y: castleBaseY - 116, r: 66 },
        { x: castleX + 216, y: castleBaseY - 132, r: 62 },
        // Odległe pochodnie nadciągających wrogów po prawej stronie
        { x: width * 0.84, y: groundBase - 14, r: 34, enemy: true },
        { x: width * 0.90, y: groundBase - 8, r: 28, enemy: true }
      ];

      for (let i = 0; i < torches.length; i++) {
        const t = torches[i];
        const rad = t.r * flicker;
        const grad = ctx.createRadialGradient(t.x, t.y, 2, t.x, t.y, rad);
        if (t.enemy) {
          grad.addColorStop(0, 'rgba(248, 113, 113, 0.85)');
          grad.addColorStop(0.4, 'rgba(220, 38, 38, 0.25)');
          grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
        } else {
          grad.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
          grad.addColorStop(0.35, 'rgba(249, 115, 22, 0.34)');
          grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(t.x, t.y, rad, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = t.enemy ? '#fca5a5' : '#fef08a';
        ctx.beginPath();
        ctx.arc(t.x, t.y, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ciepłe okno sali Króla
      ctx.fillStyle = 'rgba(251, 191, 36, 0.82)';
      ctx.fillRect(castleX + 31, castleBaseY - 122, 14, 24);

      // 8. Unoszące się iskry z pochodni
      if (!lightMode) {
        for (let i = 0; i < embers.length; i++) {
          const e = embers[i];
          e.life += dt * 0.22;
          if (e.life >= 1) {
            e.life = 0;
            e.x = (castleX + Math.random() * 260) / width;
            e.y = (castleBaseY - 80 - Math.random() * 70) / height;
          }
          const px = e.x * width + e.vx * e.life * 2.2;
          const py = e.y * height + e.vy * e.life * 3.4;
          const alpha = Math.sin(e.life * Math.PI) * 0.78;
          ctx.fillStyle = `rgba(251, 146, 60, ${alpha.toFixed(2)})`;
          ctx.fillRect(px, py, e.size, e.size);
        }
      }
    }

    function loop(ts) {
      if (!running) return;
      const dt = lastTime ? Math.min(0.05, (ts - lastTime) / 1000) : 0.016;
      lastTime = ts;
      drawFrame(dt);
      rafId = window.requestAnimationFrame(loop);
    }

    const onResize = () => {
      resize();
      drawFrame(0);
    };

    return {
      start() {
        if (running) return;
        running = true;
        lastTime = 0;
        resize();
        window.addEventListener('resize', onResize);
        rafId = window.requestAnimationFrame(loop);
      },
      stop() {
        running = false;
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        window.removeEventListener('resize', onResize);
      }
    };
  }

  // -------------------------------------------------------------------------
  // [05] ZARZĄDZANIE USTAWIENIAMI (NORMALIZACJA, ZAPIS, NASŁUCH NA ŻYWO)
  // -------------------------------------------------------------------------
  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function normalizeSettings(raw = {}) {
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
      schemaVersion: SCHEMA_VERSION,
      masterVolume:      clampNum(s.masterVolume, 0, 1, DEFAULT_SETTINGS.masterVolume),
      sfxVolume:         clampNum(s.sfxVolume, 0, 1, DEFAULT_SETTINGS.sfxVolume),
      musicVolume:       clampNum(s.musicVolume, 0, 1, DEFAULT_SETTINGS.musicVolume),
      muted:             Boolean(s.muted),
      cameraSpeed:       clampNum(s.cameraSpeed, 0.5, 2.2, DEFAULT_SETTINGS.cameraSpeed),
      scrollSensitivity: clampNum(s.scrollSensitivity, 0.5, 2.0, DEFAULT_SETTINGS.scrollSensitivity),
      edgeScroll:        Boolean(s.edgeScroll),
      showGrid:          s.showGrid !== false,
      showHints:         s.showHints !== false,
      showDamageNumbers: s.showDamageNumbers !== false,
      showGrabQuotes:    s.showGrabQuotes !== false,
      uiScale:           clampNum(s.uiScale, 0.85, 1.25, DEFAULT_SETTINGS.uiScale),
      lightAnimations:   Boolean(s.lightAnimations)
    };
  }

  function loadSettings() {
    try {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return normalizeSettings(DEFAULT_SETTINGS);
      return normalizeSettings(JSON.parse(raw));
    } catch (_err) {
      return normalizeSettings(DEFAULT_SETTINGS);
    }
  }

  function saveSettings(settings) {
    const clean = normalizeSettings(settings);
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(clean));
    } catch (_err) {
      // Ignorujemy brak dostępu do localStorage (np. tryb prywatny)
    }
    return clean;
  }

  // -------------------------------------------------------------------------
  // [06] GENERATOR ŚWIATA PRZED STARTEM I PANEL OSTRZEŻEŃ O WYŁĄCZENIACH
  // -------------------------------------------------------------------------
  function getDefaultWorldDraft() {
    const sw = window.KoloniaSwiat;
    if (sw && typeof sw.normalizeWorldConfig === 'function') {
      return sw.normalizeWorldConfig(sw.DEFAULT_WORLD_CONFIG);
    }
    return {
      seed: `KOL-${Math.floor(100000 + Math.random() * 899999)}`,
      presetId: 'classic_hills',
      difficulty: 'normal',
      widthTiles: 160,
      heightTiles: 64,
      surfaceBaseY: 26,
      waterEnabled: true,
      forestsEnabled: true,
      cavesEnabled: true,
      specialOresEnabled: true,
      undergroundBlindness: true,
      oreDensityMult: 1.0,
      waveTempoMult: 1.0
    };
  }

  function getPresetsList() {
    const sw = window.KoloniaSwiat;
    if (sw && sw.TERRAIN_PRESETS) {
      return Object.values(sw.TERRAIN_PRESETS);
    }
    return [
      { id: 'classic_hills', name: 'Klasyczne Wzgórza (Zalecany)', description: 'Zbalansowane pagórki, naturalne niecki pod fosy i bogate złoża rud.' }
    ];
  }

  function computeWarnings(draftConfig) {
    const sw = window.KoloniaSwiat;
    if (sw && typeof sw.validateWorldConfigWarnings === 'function') {
      return sw.validateWorldConfigWarnings(draftConfig);
    }
    const list = [];
    if (!draftConfig.waterEnabled) {
      list.push({
        code: 'NO_WATER',
        severity: 'high',
        title: 'Wyłączono wodę w świecie',
        consequences: [
          'Brak możliwości napełniania fos wodnych.',
          'Młyny wodne będą zablokowane.',
          'Wolniejszy wzrost upraw i brak wrogich pływaków.'
        ]
      });
    }
    return list;
  }

  function renderGeneratorView(draft, onAction) {
    const presets = getPresetsList();
    const warnings = computeWarnings(draft);
    const activePreset = presets.find((p) => p.id === draft.presetId) || presets[0];

    const diffHtml = DIFFICULTY_META.map((d) => `
      <button type="button" class="kol-menu-diff-card ${draft.difficulty === d.id ? 'is-active' : ''}" data-gen-diff="${d.id}">
        <div class="head">
          <span>${escHtml(d.name)}</span>
          <span style="font-size:10px;color:${d.accent};letter-spacing:0.06em;">${escHtml(d.badge)}</span>
        </div>
        <div class="desc">${escHtml(d.summary)}</div>
      </button>
    `).join('');

    const presetOptions = presets.map((p) =>
      `<option value="${escHtml(p.id)}" ${draft.presetId === p.id ? 'selected' : ''}>${escHtml(p.name)}</option>`
    ).join('');

    const warningsHtml = warnings.length === 0
      ? `<div class="kol-menu-warn-ok">
           <div class="kol-menu-warn-title">${iconSvg('check', 16)} Domyślny, pełny balans aktywny</div>
           Wszystkie mechaniki świata są włączone (woda, fosy, młyny, lasy, jaskinie, rzadkie rudy oraz podziemna mgła odkrycia). To najbardziej kompletna konfiguracja gry.
         </div>`
      : warnings.map((w) => `
          <div class="kol-menu-warn-card sev-${escHtml(w.severity || 'medium')}">
            <div class="kol-menu-warn-title">${iconSvg('warning', 16)} ${escHtml(w.title)}</div>
            <ul class="kol-menu-warn-list">
              ${(w.consequences || []).map((c) => `<li>${escHtml(c)}</li>`).join('')}
            </ul>
          </div>
        `).join('');

    const wrap = document.createElement('div');
    wrap.className = 'kol-menu-subview kol-menu-panel';
    wrap.innerHTML = `
      <div class="kol-menu-subhead">
        <h2>${iconSvg('castle', 22)} Generator Świata i Rozgrywki</h2>
        <button type="button" class="kol-menu-btn" style="width:auto;" data-action="go-home">
          <span class="kol-menu-btn-left">${iconSvg('back', 16)} Powrót do menu</span>
        </button>
      </div>

      <div class="kol-menu-gen-grid">
        <div>
          <div class="kol-menu-field-group">
            <div class="kol-menu-label"><span>Poziom trudności</span></div>
            <div class="kol-menu-diff-grid">${diffHtml}</div>
          </div>

          <div class="kol-menu-field-group">
            <div class="kol-menu-label"><span>Preset ukształtowania terenu (wzgórza i doliny)</span></div>
            <select class="kol-menu-select" data-gen-field="presetId">${presetOptions}</select>
            <div style="font-size:12px;color:#94a3b8;margin-top:5px;">${escHtml(activePreset.description)}</div>
          </div>

          <div class="kol-menu-field-group">
            <div class="kol-menu-label"><span>Seed generatora świata</span></div>
            <div class="kol-menu-input-row">
              <input type="text" class="kol-menu-input" maxlength="24" value="${escHtml(draft.seed)}" data-gen-field="seed" placeholder="Wpisz własny seed lub wylosuj" />
              <button type="button" class="kol-menu-btn" style="width:auto;white-space:nowrap;" data-action="reroll-seed">
                <span class="kol-menu-btn-left">${iconSvg('dice', 16)} Losuj</span>
              </button>
            </div>
          </div>

          <div class="kol-menu-field-group">
            <div class="kol-menu-label">
              <span>Szerokość królestwa</span>
              <span class="val" data-label-for="widthTiles">${draft.widthTiles} kafelków</span>
            </div>
            <input type="range" class="kol-menu-range" min="120" max="240" step="10" value="${draft.widthTiles}" data-gen-range="widthTiles" />
          </div>

          <div class="kol-menu-field-group">
            <div class="kol-menu-label">
              <span>Gęstość podziemnych złóż rud</span>
              <span class="val" data-label-for="oreDensityMult">${Math.round(draft.oreDensityMult * 100)}%</span>
            </div>
            <input type="range" class="kol-menu-range" min="0.5" max="1.8" step="0.1" value="${draft.oreDensityMult}" data-gen-range="oreDensityMult" />
          </div>

          <div class="kol-menu-field-group">
            <div class="kol-menu-label">
              <span>Tempo nadchodzących fal</span>
              <span class="val" data-label-for="waveTempoMult">${Math.round(draft.waveTempoMult * 100)}%</span>
            </div>
            <input type="range" class="kol-menu-range" min="0.7" max="1.6" step="0.1" value="${draft.waveTempoMult}" data-gen-range="waveTempoMult" />
          </div>

          <div class="kol-menu-field-group">
            <div class="kol-menu-label"><span>Elementy generowanego świata</span></div>
            <div class="kol-menu-toggle-grid">
              <label class="kol-menu-toggle"><span>Woda i niecki pod fosy</span><input type="checkbox" ${draft.waterEnabled ? 'checked' : ''} data-gen-check="waterEnabled" /></label>
              <label class="kol-menu-toggle"><span>Lasy startowe na powierzchni</span><input type="checkbox" ${draft.forestsEnabled ? 'checked' : ''} data-gen-check="forestsEnabled" /></label>
              <label class="kol-menu-toggle"><span>Naturalne jaskinie podziemne</span><input type="checkbox" ${draft.cavesEnabled ? 'checked' : ''} data-gen-check="cavesEnabled" /></label>
              <label class="kol-menu-toggle"><span>Złoto i rzadkie minerały</span><input type="checkbox" ${draft.specialOresEnabled ? 'checked' : ''} data-gen-check="specialOresEnabled" /></label>
              <label class="kol-menu-toggle"><span>Podziemna mgła odkrycia</span><input type="checkbox" ${draft.undergroundBlindness ? 'checked' : ''} data-gen-check="undergroundBlindness" /></label>
            </div>
          </div>
        </div>

        <div class="kol-menu-warnings-box">
          <div class="kol-menu-label"><span>Analiza konsekwencji ustawień</span></div>
          ${warningsHtml}
          <div style="margin-top:6px;">
            <button type="button" class="kol-menu-btn" data-action="reset-gen-defaults">
              <span class="kol-menu-btn-left">${iconSvg('shield', 16)} Przywróć zalecany balans</span>
            </button>
          </div>
        </div>
      </div>

      <div class="kol-menu-footer-actions">
        <button type="button" class="kol-menu-btn" data-action="go-home">
          <span class="kol-menu-btn-left">${iconSvg('back', 16)} Anuluj</span>
        </button>
        <button type="button" class="kol-menu-btn kol-menu-btn-primary" data-action="confirm-start">
          <span class="kol-menu-btn-left">${iconSvg('play', 16)} Rozpocznij nową kolonię</span>
        </button>
      </div>
    `;

    // Podpięcie zdarzeń generatora
    wrap.querySelectorAll('[data-gen-diff]').forEach((btn) => {
      btn.addEventListener('click', () => onAction('set-diff', btn.getAttribute('data-gen-diff')));
    });
    const presetSel = wrap.querySelector('[data-gen-field="presetId"]');
    if (presetSel) {
      presetSel.addEventListener('change', () => onAction('set-field', { key: 'presetId', value: presetSel.value }));
    }
    const seedInput = wrap.querySelector('[data-gen-field="seed"]');
    if (seedInput) {
      seedInput.addEventListener('input', () => onAction('set-seed-silent', seedInput.value));
    }
    wrap.querySelectorAll('[data-gen-range]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const key = inp.getAttribute('data-gen-range');
        const val = Number(inp.value);
        onAction('set-range-live', { key, value: val });
        const lbl = wrap.querySelector(`[data-label-for="${key}"]`);
        if (lbl) {
          lbl.textContent = key === 'widthTiles' ? `${val} kafelków` : `${Math.round(val * 100)}%`;
        }
      });
    });
    wrap.querySelectorAll('[data-gen-check]').forEach((chk) => {
      chk.addEventListener('change', () => {
        onAction('set-field', { key: chk.getAttribute('data-gen-check'), value: chk.checked });
      });
    });
    wrap.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => onAction(btn.getAttribute('data-action')));
    });

    return wrap;
  }

  // -------------------------------------------------------------------------
  // [07] WIDOK GŁÓWNY MENU, PODGLĄD DLC/RANGI I IMPORT ZAPISU .JSON
  // -------------------------------------------------------------------------
  function renderHomeView(state, onAction) {
    const wrap = document.createElement('div');
    wrap.className = 'kol-menu-home-grid';

    const continueBtn = state.hasActiveSession
      ? `<button type="button" class="kol-menu-btn kol-menu-btn-primary" data-action="continue-game">
           <span class="kol-menu-btn-left">${iconSvg('play', 17)} Kontynuuj obecną kolonię</span>
           <span class="kol-menu-btn-tag">AKTYWNA</span>
         </button>`
      : '';

    const newGameClass = state.hasActiveSession ? 'kol-menu-btn' : 'kol-menu-btn kol-menu-btn-primary';

    wrap.innerHTML = `
      <div class="kol-menu-panel">
        <div class="kol-menu-eyebrow">${iconSvg('crown', 15)} ŚREDNIOWIECZNA KOLONIA 2D</div>
        <h1 class="kol-menu-title">Kolonia Króla</h1>
        <p class="kol-menu-subtitle">
          Wznoś fortyfikacje, kop podziemne szyby przez mgłę odkrycia, karm poddanych i odpieraj uczące się fale najeźdźców nacierające ze wschodu.
        </p>

        <div class="kol-menu-btn-stack">
          ${continueBtn}
          <button type="button" class="${newGameClass}" data-action="open-generator">
            <span class="kol-menu-btn-left">${iconSvg('castle', 17)} Nowa gra (Generator świata)</span>
            <span class="kol-menu-btn-tag">START</span>
          </button>
          <button type="button" class="kol-menu-btn kol-menu-btn-accent" data-action="start-tutorial">
            <span class="kol-menu-btn-left">${iconSvg('book', 17)} Rozgrywka z tutorialem</span>
            <span class="kol-menu-btn-tag">SZKOLENIE</span>
          </button>
          <button type="button" class="kol-menu-btn" data-action="import-save">
            <span class="kol-menu-btn-left">${iconSvg('upload', 17)} Wczytaj zapis z pliku (.json)</span>
          </button>
          <button type="button" class="kol-menu-btn" data-action="open-dlc">
            <span class="kol-menu-btn-left">${iconSvg('award', 17)} Dodatki konsoli i DLC</span>
            <span class="kol-menu-btn-tag">OPCJONALNE</span>
          </button>
          <button type="button" class="kol-menu-btn" data-action="open-settings">
            <span class="kol-menu-btn-left">${iconSvg('settings', 17)} Ustawienia gry i kamery</span>
          </button>
          ${state.canExitToConsole ? `
          <button type="button" class="kol-menu-btn" data-action="exit-console">
            <span class="kol-menu-btn-left">${iconSvg('exit', 17)} Powrót do konsoli</span>
          </button>` : ''}
        </div>

        ${state.statusMessage ? `<div class="kol-menu-toast" style="margin-top:12px;">${escHtml(state.statusMessage)}</div>` : ''}
      </div>

      <div class="kol-menu-brief">
        <div class="kol-menu-brief-card">
          <h4>${iconSvg('shield', 16)} Czas rzeczywisty i najemnicy</h4>
          <p>Brak pauzy taktycznej podczas budowy. W trakcie aktywnej fali budowanie jest zablokowane, ale możesz ratować front czasowymi kontraktami najemników.</p>
        </div>
        <div class="kol-menu-brief-card">
          <h4>${iconSvg('castle', 16)} Siatka i fizyka chwytu</h4>
          <p>Stawiaj klocki kliknięciem albo chwytaj i wyrywaj obiekty oraz ludzi myszką w stylu People Playground — po chwili bez dotykania same ułożą się w siatce.</p>
        </div>
        <div class="kol-menu-brief-card">
          <h4>${iconSvg('warning', 16)} Adaptacyjne AI wrogów</h4>
          <p>Niszczyciele, drabiniarze, podkopywacze i pływacy stopniowo uczą się słabości Twojej obrony w ramach jednej gry. Nowa gra zawsze zeruje ich pamięć.</p>
        </div>
        <div class="kol-menu-brief-card">
          <h4>${iconSvg('award', 16)} Zapisy .json i dodatki konsoli</h4>
          <p>Eksportuj pełny stan kolonii do przenośnego pliku zapisu. Ranga konta i wyniki z innych gier (np. Saper) odblokowują opcjonalne dodatki.</p>
        </div>
      </div>
    `;

    wrap.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => onAction(btn.getAttribute('data-action')));
    });
    return wrap;
  }

  function renderDlcView(onAction) {
    const dlcMod = window.KoloniaDLC;
    const summary = dlcMod && typeof dlcMod.getDlcOverview === 'function'
      ? dlcMod.getDlcOverview()
      : {
          rankLabel: 'Sprawdzane po załadowaniu modułu DLC',
          items: [
            { title: 'Mina Lądowa i Weteran Saperów', requirement: 'Wysoki wynik w grze Saper', unlocked: false, desc: 'Opcjonalna pułapka wybuchowa i jednostka saperska do zakupu za Korony.' },
            { title: 'Złota Gwardia i Posąg Króla', requirement: 'Ranga konta na stronie (Poziom 2+)', unlocked: false, desc: 'Skórka królewskiej gwardii i ozdobny pomnik na dziedziniec.' },
            { title: 'Chorąży Dworu', requirement: 'Ranga konta na stronie (Poziom 3+)', unlocked: false, desc: 'Alternatywna jednostka sztandarowa bez psucia podstawowego balansu.' },
            { title: 'Heraldyka i Łuk Dworski', requirement: 'Osiągnięcie w grze Pasjans', unlocked: false, desc: 'Skórka heraldyczna oraz ozdobny łuk na mury.' }
          ]
        };

    const wrap = document.createElement('div');
    wrap.className = 'kol-menu-subview kol-menu-panel';
    wrap.innerHTML = `
      <div class="kol-menu-subhead">
        <h2>${iconSvg('award', 22)} Dodatki za konto konsoli i osiągnięcia (DLC)</h2>
        <button type="button" class="kol-menu-btn" style="width:auto;" data-action="go-home">
          <span class="kol-menu-btn-left">${iconSvg('back', 16)} Powrót</span>
        </button>
      </div>
      <div class="kol-menu-warn-ok">
        Dodatki są w pełni opcjonalne — podstawowa gra jest zaprojektowana i zbalansowana tak, aby dało się ją przechodzić bez żadnych bonusów DLC.
        ${summary.rankLabel ? `<div style="margin-top:4px;font-weight:700;">Status konta: ${escHtml(summary.rankLabel)}</div>` : ''}
      </div>
      <div class="kol-menu-brief">
        ${(summary.items || []).map((it) => `
          <div class="kol-menu-brief-card" style="border-color:${it.unlocked ? 'rgba(52,211,153,0.5)' : 'rgba(148,163,184,0.22)'};">
            <h4 style="justify-content:space-between;">
              <span>${escHtml(it.title)}</span>
              <span style="font-size:10.5px;color:${it.unlocked ? '#34d399' : '#94a3b8'};">${it.unlocked ? 'ODBLOKOWANE' : 'ZABLOKOWANE'}</span>
            </h4>
            <p style="margin-bottom:6px;">${escHtml(it.desc)}</p>
            <div style="font-size:11.5px;color:#fbbf24;">Warunek: ${escHtml(it.requirement)}</div>
          </div>
        `).join('')}
      </div>
    `;

    wrap.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => onAction(btn.getAttribute('data-action')));
    });
    return wrap;
  }

  // -------------------------------------------------------------------------
  // [08] WSPÓLNY PANEL USTAWIEŃ (MENU STARTOWE + MODAL W TRAKCIE GRY)
  // -------------------------------------------------------------------------
  function buildSettingsBody(settings, onChange) {
    const grid = document.createElement('div');
    grid.className = 'kol-menu-settings-grid';
    grid.innerHTML = `
      <div class="kol-menu-settings-sec">
        <h3>Audio i dźwięk</h3>
        <div class="kol-menu-field-group">
          <div class="kol-menu-label"><span>Głośność ogólna</span><span class="val" data-sval="masterVolume">${Math.round(settings.masterVolume * 100)}%</span></div>
          <input type="range" class="kol-menu-range" min="0" max="1" step="0.05" value="${settings.masterVolume}" data-srange="masterVolume" />
        </div>
        <div class="kol-menu-field-group">
          <div class="kol-menu-label"><span>Efekty walki i budowy (SFX)</span><span class="val" data-sval="sfxVolume">${Math.round(settings.sfxVolume * 100)}%</span></div>
          <input type="range" class="kol-menu-range" min="0" max="1" step="0.05" value="${settings.sfxVolume}" data-srange="sfxVolume" />
        </div>
        <div class="kol-menu-field-group">
          <div class="kol-menu-label"><span>Muzyka i tło zamku</span><span class="val" data-sval="musicVolume">${Math.round(settings.musicVolume * 100)}%</span></div>
          <input type="range" class="kol-menu-range" min="0" max="1" step="0.05" value="${settings.musicVolume}" data-srange="musicVolume" />
        </div>
        <label class="kol-menu-toggle"><span>Wycisz wszystkie dźwięki</span><input type="checkbox" ${settings.muted ? 'checked' : ''} data-scheck="muted" /></label>
      </div>

      <div class="kol-menu-settings-sec">
        <h3>Kamera i interfejs</h3>
        <div class="kol-menu-field-group">
          <div class="kol-menu-label"><span>Szybkość przesuwania kamery</span><span class="val" data-sval="cameraSpeed">${Math.round(settings.cameraSpeed * 100)}%</span></div>
          <input type="range" class="kol-menu-range" min="0.5" max="2.2" step="0.1" value="${settings.cameraSpeed}" data-srange="cameraSpeed" />
        </div>
        <div class="kol-menu-field-group">
          <div class="kol-menu-label"><span>Czułość przewijania i zoomu</span><span class="val" data-sval="scrollSensitivity">${Math.round(settings.scrollSensitivity * 100)}%</span></div>
          <input type="range" class="kol-menu-range" min="0.5" max="2.0" step="0.1" value="${settings.scrollSensitivity}" data-srange="scrollSensitivity" />
        </div>
        <div class="kol-menu-field-group">
          <div class="kol-menu-label"><span>Skala interfejsu (HUD)</span><span class="val" data-sval="uiScale">${Math.round(settings.uiScale * 100)}%</span></div>
          <input type="range" class="kol-menu-range" min="0.85" max="1.25" step="0.05" value="${settings.uiScale}" data-srange="uiScale" />
        </div>
        <div style="display:flex;flex-direction:column;gap:7px;">
          <label class="kol-menu-toggle"><span>Siatka budowania na ekranie</span><input type="checkbox" ${settings.showGrid ? 'checked' : ''} data-scheck="showGrid" /></label>
          <label class="kol-menu-toggle"><span>Podpowiedzi i etykiety</span><input type="checkbox" ${settings.showHints ? 'checked' : ''} data-scheck="showHints" /></label>
          <label class="kol-menu-toggle"><span>Komiczne dymki przy chwytaniu</span><input type="checkbox" ${settings.showGrabQuotes ? 'checked' : ''} data-scheck="showGrabQuotes" /></label>
          <label class="kol-menu-toggle"><span>Przesuwanie kamery krawędzią</span><input type="checkbox" ${settings.edgeScroll ? 'checked' : ''} data-scheck="edgeScroll" /></label>
          <label class="kol-menu-toggle"><span>Tryb lekkich animacji (wydajność)</span><input type="checkbox" ${settings.lightAnimations ? 'checked' : ''} data-scheck="lightAnimations" /></label>
        </div>
      </div>
    `;

    grid.querySelectorAll('[data-srange]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const key = inp.getAttribute('data-srange');
        const val = Number(inp.value);
        const lbl = grid.querySelector(`[data-sval="${key}"]`);
        if (lbl) lbl.textContent = `${Math.round(val * 100)}%`;
        onChange(key, val);
      });
    });

    grid.querySelectorAll('[data-scheck]').forEach((chk) => {
      chk.addEventListener('change', () => {
        onChange(chk.getAttribute('data-scheck'), chk.checked);
      });
    });

    return grid;
  }

  function renderSettingsView(settings, onSettingChange, onAction) {
    const wrap = document.createElement('div');
    wrap.className = 'kol-menu-subview kol-menu-panel';
    wrap.innerHTML = `
      <div class="kol-menu-subhead">
        <h2>${iconSvg('settings', 22)} Ustawienia gry, audio i kamery</h2>
        <button type="button" class="kol-menu-btn" style="width:auto;" data-action="go-home">
          <span class="kol-menu-btn-left">${iconSvg('back', 16)} Powrót</span>
        </button>
      </div>
    `;

    wrap.appendChild(buildSettingsBody(settings, onSettingChange));

    const footer = document.createElement('div');
    footer.className = 'kol-menu-footer-actions';
    footer.innerHTML = `
      <button type="button" class="kol-menu-btn" data-action="reset-settings">Przywróć domyślne</button>
      <button type="button" class="kol-menu-btn kol-menu-btn-primary" data-action="go-home">Zapisz i wróć</button>
    `;
    wrap.appendChild(footer);

    wrap.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => onAction(btn.getAttribute('data-action')));
    });

    return wrap;
  }

  // -------------------------------------------------------------------------
  // [09] MONTOWANIE MENU ORAZ NAKŁADKI PAUZY Z PEŁNYM SPRZĄTANIEM ZASOBÓW
  // -------------------------------------------------------------------------
  function triggerJsonFilePick(onFileLoaded, onError) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    document.body.appendChild(input);

    const cleanup = () => {
      if (input.parentNode) input.parentNode.removeChild(input);
    };

    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (!file) {
        cleanup();
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        cleanup();
        try {
          const parsed = JSON.parse(String(reader.result || '{}'));
          if (typeof onFileLoaded === 'function') onFileLoaded(parsed, file.name);
        } catch (_err) {
          if (typeof onError === 'function') onError('Nie udało się odczytać pliku .json — sprawdz poprawność zapisu.');
        }
      };
      reader.onerror = () => {
        cleanup();
        if (typeof onError === 'function') onError('Błąd odczytu pliku z dysku.');
      };
      reader.readAsText(file);
    });

    input.click();
  }

  function mountMainMenu(container, callbacks = {}) {
    if (!container) {
      throw new Error(`[${NAMESPACE}] Wymagany kontener DOM do zamontowania menu.`);
    }
    ensureAutonomousStyles();

    const state = {
      view: callbacks.initialView || MENU_VIEWS.HOME,
      hasActiveSession: Boolean(callbacks.hasActiveSession),
      canExitToConsole: typeof callbacks.onExitToConsole === 'function',
      settings: normalizeSettings(callbacks.initialSettings || loadSettings()),
      worldDraft: getDefaultWorldDraft(),
      statusMessage: ''
    };

    const root = document.createElement('div');
    root.className = 'kol-menu-root';

    const canvas = document.createElement('canvas');
    canvas.className = 'kol-menu-bg-canvas';
    const vignette = document.createElement('div');
    vignette.className = 'kol-menu-vignette';
    const layer = document.createElement('div');
    layer.className = 'kol-menu-layer';

    root.appendChild(canvas);
    root.appendChild(vignette);
    root.appendChild(layer);
    container.innerHTML = '';
    container.appendChild(root);

    const bgAnim = createAnimatedBackground(canvas, () => state.settings);
    bgAnim.start();

    function notifySettings() {
      saveSettings(state.settings);
      if (typeof callbacks.onSettingsChange === 'function') {
        callbacks.onSettingsChange(Object.assign({}, state.settings));
      }
    }

    function handleAction(action, payload) {
      switch (action) {
        case 'go-home':
          state.view = MENU_VIEWS.HOME;
          render();
          break;
        case 'open-generator':
          state.view = MENU_VIEWS.GENERATOR;
          render();
          break;
        case 'open-settings':
          state.view = MENU_VIEWS.SETTINGS;
          render();
          break;
        case 'open-dlc':
          state.view = MENU_VIEWS.DLC;
          render();
          break;
        case 'continue-game':
          if (typeof callbacks.onContinueGame === 'function') {
            callbacks.onContinueGame(Object.assign({}, state.settings));
          }
          break;
        case 'start-tutorial':
          if (typeof callbacks.onStartTutorial === 'function') {
            callbacks.onStartTutorial(Object.assign({}, state.settings));
          }
          break;
        case 'import-save':
          triggerJsonFilePick(
            (data, fileName) => {
              if (typeof callbacks.onImportSave === 'function') {
                const res = callbacks.onImportSave(data, fileName, Object.assign({}, state.settings));
                if (res && res.ok === false) {
                  state.statusMessage = res.reason || 'Plik zapisu jest niezgodny z wersją gry.';
                  render();
                }
              }
            },
            (errMsg) => {
              state.statusMessage = errMsg;
              render();
            }
          );
          break;
        case 'exit-console':
          if (typeof callbacks.onExitToConsole === 'function') {
            callbacks.onExitToConsole();
          }
          break;
        case 'set-diff':
          state.worldDraft.difficulty = payload;
          render();
          break;
        case 'set-field':
          if (payload && payload.key) {
            state.worldDraft[payload.key] = payload.value;
            render();
          }
          break;
        case 'set-seed-silent':
          state.worldDraft.seed = String(payload || '');
          break;
        case 'set-range-live':
          if (payload && payload.key) {
            state.worldDraft[payload.key] = payload.value;
          }
          break;
        case 'reroll-seed':
          state.worldDraft.seed = `KOL-${Math.floor(100000 + Math.random() * 899999)}`;
          render();
          break;
        case 'reset-gen-defaults':
          state.worldDraft = getDefaultWorldDraft();
          render();
          break;
        case 'confirm-start':
          if (typeof callbacks.onStartNewGame === 'function') {
            const sw = window.KoloniaSwiat;
            const finalConfig = sw && typeof sw.normalizeWorldConfig === 'function'
              ? sw.normalizeWorldConfig(state.worldDraft)
              : Object.assign({}, state.worldDraft);
            callbacks.onStartNewGame(finalConfig, Object.assign({}, state.settings));
          }
          break;
        case 'reset-settings':
          state.settings = normalizeSettings(DEFAULT_SETTINGS);
          notifySettings();
          render();
          break;
        default:
          break;
      }
    }

    function render() {
      layer.innerHTML = '';
      if (state.view === MENU_VIEWS.GENERATOR) {
        layer.appendChild(renderGeneratorView(state.worldDraft, handleAction));
      } else if (state.view === MENU_VIEWS.SETTINGS) {
        layer.appendChild(
          renderSettingsView(
            state.settings,
            (key, val) => {
              state.settings[key] = val;
              notifySettings();
            },
            handleAction
          )
        );
      } else if (state.view === MENU_VIEWS.DLC) {
        layer.appendChild(renderDlcView(handleAction));
      } else {
        layer.appendChild(renderHomeView(state, handleAction));
      }
    }

    render();

    return {
      openView(viewName) {
        if (Object.values(MENU_VIEWS).indexOf(viewName) >= 0) {
          state.view = viewName;
          render();
        }
      },
      setStatusMessage(msg) {
        state.statusMessage = String(msg || '');
        if (state.view === MENU_VIEWS.HOME) render();
      },
      updateContinueState(hasActive) {
        state.hasActiveSession = Boolean(hasActive);
        if (state.view === MENU_VIEWS.HOME) render();
      },
      getSettings() {
        return Object.assign({}, state.settings);
      },
      getWorldConfig() {
        return Object.assign({}, state.worldDraft);
      },
      destroy() {
        bgAnim.stop();
        if (root.parentNode) root.parentNode.removeChild(root);
      }
    };
  }

  /**
   * Nakładka ustawień i pauzy w trakcie aktywnej rozgrywki:
   * pozwala zmieniać ustawienia na żywo, wyeksportować/zaimportować save .json,
   * WRÓCIĆ DO TUTORIALU w dowolnym momencie albo wyjść do menu tytułowego.
   */
  function openInGameSettingsModal(container, currentSettings, callbacks = {}) {
    if (!container) return null;
    ensureAutonomousStyles();

    const localSettings = normalizeSettings(currentSettings || loadSettings());
    const backdrop = document.createElement('div');
    backdrop.className = 'kol-menu-modal-backdrop';

    const card = document.createElement('div');
    card.className = 'kol-menu-modal-card';

    card.innerHTML = `
      <div class="kol-menu-subhead">
        <h2>${iconSvg('settings', 20)} Ustawienia i zarządzanie rozgrywką</h2>
        <button type="button" class="kol-menu-btn" style="width:auto;" data-modal-act="close">
          <span class="kol-menu-btn-left">${iconSvg('close', 16)} Wróć do gry</span>
        </button>
      </div>
      <div class="kol-menu-toast">
        Pamiętaj: Kolonia Króla działa w czasie rzeczywistym — zmiana ustawień jest natychmiastowa. Z tego panelu możesz w każdej chwili zapisać grę do pliku lub wrócić do tutorialu.
      </div>
    `;

    const settingsBody = buildSettingsBody(localSettings, (key, val) => {
      localSettings[key] = val;
      saveSettings(localSettings);
      if (typeof callbacks.onSettingsChange === 'function') {
        callbacks.onSettingsChange(Object.assign({}, localSettings));
      }
    });
    card.appendChild(settingsBody);

    const quickRow = document.createElement('div');
    quickRow.className = 'kol-menu-footer-actions';
    quickRow.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="kol-menu-btn kol-menu-btn-accent" data-modal-act="tutorial">
          <span class="kol-menu-btn-left">${iconSvg('book', 16)} Wróć do tutorialu</span>
        </button>
        <button type="button" class="kol-menu-btn" data-modal-act="export-save">
          <span class="kol-menu-btn-left">${iconSvg('download', 16)} Zapisz do pliku (.json)</span>
        </button>
        <button type="button" class="kol-menu-btn" data-modal-act="import-save">
          <span class="kol-menu-btn-left">${iconSvg('upload', 16)} Wczytaj zapis (.json)</span>
        </button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="kol-menu-btn kol-menu-btn-danger" data-modal-act="main-menu">
          <span class="kol-menu-btn-left">${iconSvg('exit', 16)} Menu główne</span>
        </button>
        <button type="button" class="kol-menu-btn kol-menu-btn-primary" data-modal-act="close">
          <span class="kol-menu-btn-left">${iconSvg('play', 16)} Wznów rozgrywkę</span>
        </button>
      </div>
    `;
    card.appendChild(quickRow);
    backdrop.appendChild(card);
    container.appendChild(backdrop);

    let closed = false;
    function close() {
      if (closed) return;
      closed = true;
      window.removeEventListener('keydown', onKeyDown);
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      if (typeof callbacks.onClose === 'function') callbacks.onClose();
    }

    function onKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    }

    window.addEventListener('keydown', onKeyDown);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });

    card.querySelectorAll('[data-modal-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.getAttribute('data-modal-act');
        if (act === 'close') {
          close();
        } else if (act === 'tutorial') {
          close();
          if (typeof callbacks.onOpenTutorial === 'function') callbacks.onOpenTutorial();
        } else if (act === 'export-save') {
          if (typeof callbacks.onExportSave === 'function') callbacks.onExportSave();
        } else if (act === 'import-save') {
          triggerJsonFilePick((data, name) => {
            close();
            if (typeof callbacks.onImportSave === 'function') callbacks.onImportSave(data, name);
          });
        } else if (act === 'main-menu') {
          close();
          if (typeof callbacks.onReturnToMainMenu === 'function') callbacks.onReturnToMainMenu();
        }
      });
    });

    return { close };
  }

  // -------------------------------------------------------------------------
  // [10] PUBLICZNE API MODUŁU window.KoloniaMenu
  // -------------------------------------------------------------------------
  window[NAMESPACE] = Object.freeze({
    SCHEMA_VERSION,
    MENU_VIEWS,
    DIFFICULTY_META,
    DEFAULT_SETTINGS,
    iconSvg,
    normalizeSettings,
    loadSettings,
    saveSettings,
    getDefaultWorldDraft,
    triggerJsonFilePick,
    mountMainMenu,
    openInGameSettingsModal
  });
})();
