/* ==========================================================================
   MECEPY GRY — Saper Edycja Taktyczna: Silnik Stołu, SVG, Sklep i UI
   Plik: gra-saper-silnik.js
   Tryby: Tutorial (Akademia), Klasyczny (+Własny), No-Guess, Hex, Kostka 3D,
          MECEPY SEKTOR (4 trudności + punkty za czysty teren + 12 gadżetów).
   Zero emoji · 100% SVG · Eksport globalny: window.MinesCore
   ========================================================================== */
(function () {
  'use strict';

  const META_STORAGE_KEY = 'mecepy_saper_meta_v1';

  // 6 kolorowych ścianek Kostki 3D (układ i rotacje mini-kostki CSS 3D)
  const CUBE_FACES = Object.freeze([
    { id: 'front',  name: 'Zielona (Przód)',     short: 'PRZÓD', color: '#22c55e', rotX: 0,   rotY: 0 },
    { id: 'right',  name: 'Czerwona (Prawo)',    short: 'PRAWO', color: '#ef4444', rotX: 0,   rotY: -90 },
    { id: 'back',   name: 'Niebieska (Tył)',     short: 'TYŁ',   color: '#3b82f6', rotX: 0,   rotY: 180 },
    { id: 'left',   name: 'Pomarańczowa (Lewo)', short: 'LEWO',  color: '#f97316', rotX: 0,   rotY: 90 },
    { id: 'top',    name: 'Biała (Góra)',        short: 'GÓRA',  color: '#e2e8f0', rotX: -90, rotY: 0 },
    { id: 'bottom', name: 'Żółta (Dół)',         short: 'DÓŁ',   color: '#eab308', rotX: 90,  rotY: 0 }
  ]);
  const CUBE_FACE_MAP = new Map(CUBE_FACES.map((f) => [f.id, f]));

  // 4 poziomy trudności dla autorskiego trybu MECEPY SEKTOR
  const SECTOR_DIFFS = Object.freeze([
    { id: 'scout',  label: 'Zwiadowca',      size: 8,  density: 0.125, rewardMult: 1.35, costMult: 0.85, reinforcedFrom: 99, reinforcedChance: 0.00 },
    { id: 'tactic', label: 'Taktyk',         size: 9,  density: 0.155, rewardMult: 1.00, costMult: 1.00, reinforcedFrom: 4,  reinforcedChance: 0.06 },
    { id: 'combat', label: 'Saper Bojowy',   size: 10, density: 0.185, rewardMult: 1.25, costMult: 0.94, reinforcedFrom: 2,  reinforcedChance: 0.11 },
    { id: 'master', label: 'Mistrz Sektora', size: 11, density: 0.212, rewardMult: 1.55, costMult: 0.96, reinforcedFrom: 1,  reinforcedChance: 0.18 }
  ]);
  const SECTOR_DIFF_MAP = new Map(SECTOR_DIFFS.map((d) => [d.id, d]));

  // 12 jednorazowych gadżetów taktycznych do kupienia za punkty w MECEPY SEKTOR
  const GADGET_CATALOG = Object.freeze([
    { id: 'radar',     name: 'Skaner 3x3',       cost: 140, target: 'cell', desc: 'Bezpiecznie odkrywa czyste pola 3x3 i automatycznie flaguje miny w oknie.' },
    { id: 'impulse',   name: 'Wykrywacz Min',    cost: 110, target: 'none', desc: 'Podświetla 3 losowe nieoznaczone miny na planszy bez ich detonacji.' },
    { id: 'shield',    name: 'Tarcza Reaktywna', cost: 175, target: 'none', desc: 'Jednorazowy pancerz — pochłania trafienie w minę i neutralizuje pole.' },
    { id: 'drone',     name: 'Saper-Dron',       cost: 160, target: 'cell', desc: 'Bezpiecznie odsłania cały wiersz wybranego pola z pominięciem min.' },
    { id: 'pliers',    name: 'Kleszcze',         cost: 95,  target: 'cell', desc: 'Rozbraja wskazaną minę na planszy z premią punktową za precyzję.' },
    { id: 'sonar',     name: 'Sonar 5x5',        cost: 115, target: 'cell', desc: 'Ujawnia dokładną sumę min w kwadracie 5x5 wokół wybranego pola.' },
    { id: 'anchor',    name: 'Kotwica Czasu',    cost: 85,  target: 'none', desc: 'Zamraża stoper sektora na 25 sekund, chroniąc premię czasową.' },
    { id: 'overclock', name: 'Overclock x2',     cost: 145, target: 'none', desc: 'Przez 12 kolejnych ruchów podwaja punkty za czyste tereny.' },
    { id: 'blanket',   name: 'Bezpieczny Skok',  cost: 125, target: 'none', desc: 'Następne kliknięcie nie może trafić w minę (przenosi ją w inne miejsce).' },
    { id: 'magnet',    name: 'Magnes Flag',      cost: 105, target: 'none', desc: 'Automatycznie stawia flagi na wszystkich 100% pewnych polach z liczb.' },
    { id: 'flare',     name: 'Flara Terenu',     cost: 80,  target: 'none', desc: 'Zdejmuje znaki ? i podświetla wszystkie zakryte pola przy liczbach.' },
    { id: 'emp',       name: 'Ładunek EMP',      cost: 195, target: 'cell', desc: 'Neutralizuje miny wokół wybranego pola i przelicza sąsiednie liczby.' }
  ]);
  const GADGET_MAP = new Map(GADGET_CATALOG.map((g) => [g.id, g]));

  // Katalog 6 trybów gry
  const MODES = Object.freeze([
    {
      id: 'tutorial',
      name: 'Tutorial (Akademia)',
      badge: 'Nauka na żywo',
      accent: '#34d399',
      shortDesc: 'Interaktywna nauka Sapera krok po kroku: znaczenie cyfr, pewne flagi, Chording, wzorce 1-2-1 i egzamin.',
      options: [
        { id: 'basics',   label: 'Podstawy' },
        { id: 'patterns', label: 'Wzorce' },
        { id: 'exam',     label: 'Egzamin' }
      ],
      defaultOpt: 'basics'
    },
    {
      id: 'classic',
      name: 'Klasyczny',
      badge: 'Na czas',
      accent: '#38bdf8',
      shortDesc: 'Tradycyjny Saper z bezpiecznym otwarciem, Chordingiem, wyliczaniem 3BV oraz trybem Własnym.',
      options: [
        { id: 'easy',   label: '9x9 (10)' },
        { id: 'medium', label: '16x16 (40)' },
        { id: 'expert', label: '30x16 (99)' },
        { id: 'custom', label: 'Własny' }
      ],
      defaultOpt: 'medium'
    },
    {
      id: 'noguess',
      name: 'Czysta Logika',
      badge: 'No-Guess',
      accent: '#a78bfa',
      shortDesc: 'Plansze weryfikowane solverem — 100% dedukcji od pierwszego ruchu, zero sytuacji 50/50.',
      options: [
        { id: 'g9',  label: '9x9 (12)' },
        { id: 'g16', label: '16x16 (38)' },
        { id: 'g24', label: '24x16 (72)' }
      ],
      defaultOpt: 'g16'
    },
    {
      id: 'hex',
      name: 'Saper Hex',
      badge: '6-kątny',
      accent: '#2dd4bf',
      shortDesc: 'Plansza sześciokątna SVG (6 sąsiadów zamiast 8) — zupełnie nowe układy liczb i kaskady.',
      options: [
        { id: 'small',  label: 'Mały' },
        { id: 'medium', label: 'Średni' },
        { id: 'large',  label: 'Duży' }
      ],
      defaultOpt: 'medium'
    },
    {
      id: 'cube',
      name: 'Kostka 3D',
      badge: '6 ścianek',
      accent: '#fbbf24',
      shortDesc: 'Sześcian o 6 kolorowych ściankach: obracaj kostkę, przeskakuj między kolorami i licz miny przez krawędzie.',
      options: [
        { id: 'c3', label: '3x3 (54)' },
        { id: 'c4', label: '4x4 (96)' },
        { id: 'c5', label: '5x5 (150)' }
      ],
      defaultOpt: 'c4'
    },
    {
      id: 'sector',
      name: 'MECEPY SEKTOR',
      badge: 'Tryb Autorski',
      accent: '#f97316',
      featured: true,
      shortDesc: 'Nieskończone sektory z 4 poziomami trudności, punktami za czyste tereny i sklepem 12 jednorazowych gadżetów.',
      options: SECTOR_DIFFS.map((d) => ({ id: d.id, label: d.label })),
      defaultOpt: 'tactic'
    }
  ]);
  const MODE_MAP = new Map(MODES.map((m) => [m.id, m]));

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function isReducedMotion() {
    if (document.documentElement.dataset.reduceMotion === 'on') return true;
    try {
      return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      return false;
    }
  }

  // =========================================================================
  // 1. DETERMINISTYCZNY GENERATOR ROZDAŃ (SEED + PLANSZA DNIA)
  // =========================================================================
  function createRng(seed) {
    let a = (Number(seed) >>> 0) || 1;
    return function next() {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randomSeed() {
    return Math.floor(10000 + Math.random() * 899999);
  }

  function getDailySeed(modeId = 'classic') {
    const d = new Date();
    let hash = (d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()) >>> 0;
    const str = String(modeId || 'classic');
    for (let i = 0; i < str.length; i++) {
      hash = ((hash * 31) + str.charCodeAt(i)) >>> 0;
    }
    return 10000 + (hash % 899999);
  }

  function getDailyLabel() {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
  }

  // =========================================================================
  // 2. PAMIĘĆ USTAWIEŃ I STATYSTYK PER TRYB
  // =========================================================================
  function defaultMeta() {
    return {
      hintMode: 'auto', // 'auto' | 'highlight'
      questionMarks: true,
      tutorialGuard: true,
      lastMode: 'classic',
      lastOptions: {
        tutorial: 'basics',
        classic: 'medium',
        noguess: 'g16',
        hex: 'medium',
        cube: 'c4',
        sector: 'tactic'
      },
      customConfig: { cols: 14, rows: 12, mines: 26 },
      stats: {}
    };
  }

  let metaCache = null;

  function loadMeta() {
    if (metaCache) return metaCache;
    const base = defaultMeta();
    try {
      const raw = JSON.parse(localStorage.getItem(META_STORAGE_KEY) || '{}');
      if (raw && typeof raw === 'object') {
        if (raw.hintMode === 'auto' || raw.hintMode === 'highlight') base.hintMode = raw.hintMode;
        if (typeof raw.questionMarks === 'boolean') base.questionMarks = raw.questionMarks;
        if (typeof raw.tutorialGuard === 'boolean') base.tutorialGuard = raw.tutorialGuard;
        if (MODE_MAP.has(raw.lastMode)) base.lastMode = raw.lastMode;
        if (raw.lastOptions && typeof raw.lastOptions === 'object') {
          base.lastOptions = Object.assign(base.lastOptions, raw.lastOptions);
        }
        if (raw.customConfig && typeof raw.customConfig === 'object') {
          base.customConfig = Object.assign(base.customConfig, raw.customConfig);
        }
        if (raw.stats && typeof raw.stats === 'object') base.stats = raw.stats;
      }
    } catch (e) {}
    metaCache = base;
    return metaCache;
  }

  function saveMeta() {
    if (!metaCache) return;
    try {
      localStorage.setItem(META_STORAGE_KEY, JSON.stringify(metaCache));
    } catch (e) {}
  }

  function getModeStats(modeId) {
    const m = loadMeta();
    if (!m.stats[modeId]) {
      m.stats[modeId] = {
        played: 0,
        won: 0,
        bestScore: 0,
        bestTime: null,
        bestSector: 0,
        best3BVs: 0
      };
    }
    return m.stats[modeId];
  }

  function recordModeResult(modeId, { won = false, score = 0, timeSec = 0, sector = 0, bvps = 0 } = {}) {
    const st = getModeStats(modeId);
    st.played += 1;
    if (won) {
      st.won += 1;
      if (timeSec > 0 && (st.bestTime === null || timeSec < st.bestTime)) {
        st.bestTime = Math.round(timeSec);
      }
      if (bvps > st.best3BVs) st.best3BVs = Math.round(bvps * 100) / 100;
    }
    if (score > st.bestScore) st.bestScore = Math.round(score);
    if (sector > st.bestSector) st.bestSector = Math.round(sector);
    saveMeta();
    return st;
  }

  function getGadgetPrice(gadgetId, diffId = 'tactic') {
    const g = GADGET_MAP.get(gadgetId);
    if (!g) return 100;
    const diff = SECTOR_DIFF_MAP.get(diffId) || SECTOR_DIFFS[1];
    return Math.max(40, Math.round((g.cost * diff.costMult) / 5) * 5);
  }

  // =========================================================================
  // 3. IKONY WEKTOROWE SVG (100% SVG, ZERO EMOJI)
  // =========================================================================
  const SVG_ICONS = Object.freeze({
    mine:      '<circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.2 5.2l2.2 2.2M16.6 16.6l2.2 2.2M18.8 5.2l-2.2 2.2M7.4 16.6l-2.2 2.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="10.4" cy="10.4" r="1.2" fill="#ffffff" opacity="0.8"/>',
    mine2:     '<polygon points="12,2.5 21.5,12 12,21.5 2.5,12" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3.6" fill="currentColor"/><text x="12" y="14.2" text-anchor="middle" font-family="Inter,sans-serif" font-size="6.5" font-weight="900" fill="#070a10">2</text>',
    flag:      '<line x1="6" y1="3.5" x2="6" y2="20.5" stroke="#e2e8f0" stroke-width="2.1" stroke-linecap="round"/><path d="M6.5 4.2L19 8.6 6.5 13.4Z" fill="currentColor"/><line x1="4" y1="20.5" x2="11" y2="20.5" stroke="#e2e8f0" stroke-width="2.1" stroke-linecap="round"/>',
    question:  '<path d="M9.2 9a3 3 0 0 1 5.6 1.2c0 2-2.8 2.4-2.8 4.3" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/><circle cx="12" cy="18.2" r="1.3" fill="currentColor"/>',
    energy:    '<polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2" fill="currentColor"/>',
    shovel:    '<path d="M14.5 4.5l5 5-8.5 8.5-4.5.5.5-4.5 7.5-9.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><line x1="12" y1="7" x2="17" y2="12" stroke="currentColor" stroke-width="1.8"/>',
    radar:     '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-opacity="0.5" stroke-width="1.4"/><path d="M12 12L18 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>',
    impulse:   '<circle cx="12" cy="12" r="2.6" fill="currentColor"/><path d="M7.5 7.5a6.5 6.5 0 0 0 0 9M16.5 7.5a6.5 6.5 0 0 1 0 9M4.5 4.5a10.5 10.5 0 0 0 0 15M19.5 4.5a10.5 10.5 0 0 1 0 15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    shield:    '<path d="M12 3l8 3.2v5.8c0 4.8-3.4 8.2-8 9.6-4.6-1.4-8-4.8-8-9.6V6.2L12 3Z" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><polyline points="8.5 12 11 14.5 15.8 9.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    drone:     '<line x1="3" y1="12" x2="21" y2="12" stroke="currentColor" stroke-width="2" stroke-dasharray="3 2"/><rect x="8" y="8" width="8" height="8" rx="2.5" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>',
    pliers:    '<path d="M6 19l5.5-7M18 19l-5.5-7M9.5 4.5C8 7 8.5 10 12 12c3.5-2 4-5 2.5-7.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
    sonar:     '<rect x="3.5" y="3.5" width="17" height="17" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.5 2"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>',
    anchor:    '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><polyline points="12 7 12 12 15.5 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><line x1="9" y1="2.5" x2="15" y2="2.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    overclock: '<polygon points="13 2.5 5 13 11.5 13 10.5 21.5 19 10.5 12.5 10.5 13 2.5" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    blanket:   '<path d="M4 12a8 8 0 0 1 16 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><polyline points="16 8 20 12 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="7" cy="17" r="2.5" fill="currentColor"/>',
    magnet:    '<path d="M6 4v8a6 6 0 0 0 12 0V4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><line x1="4" y1="6.5" x2="8" y2="6.5" stroke="currentColor" stroke-width="2.2"/><line x1="16" y1="6.5" x2="20" y2="6.5" stroke="currentColor" stroke-width="2.2"/>',
    flare:     '<circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    emp:       '<circle cx="12" cy="12" r="8.5" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.8"/><path d="M12.8 6.5L8.5 12.5h3.2l-.7 5 4.5-6.2h-3.2l.5-4.8Z" fill="currentColor"/>',
    cap:       '<polygon points="12,4 22,9 12,14 2,9" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M6 11v5.2c0 1.4 2.7 2.8 6 2.8s6-1.4 6-2.8V11" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    arrowUp:   '<polyline points="18 15 12 9 6 15" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>',
    arrowDown: '<polyline points="6 9 12 15 18 9" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>',
    arrowLeft: '<polyline points="15 18 9 12 15 6" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>',
    arrowRight:'<polyline points="9 18 15 12 9 6" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>'
  });

  function renderIcon(name, size = 18, cls = '') {
    const inner = SVG_ICONS[name] || SVG_ICONS.mine;
    return `<svg class="${esc(cls)}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
  }

  // 6 wektorowych miniatur kart trybów (ViewBox 180x86)
  function renderModeArt(modeId, accent = '#38bdf8') {
    const acc = esc(accent);
    switch (modeId) {
      case 'tutorial':
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <rect x="26" y="10" width="128" height="66" rx="10" fill="rgba(14,22,38,0.9)" stroke="${acc}" stroke-opacity="0.5" stroke-width="1.4"/>
            <g transform="translate(38 18)">
              <rect x="0" y="0" width="22" height="22" rx="4" fill="#18243b" stroke="rgba(255,255,255,0.14)"/>
              <rect x="26" y="0" width="22" height="22" rx="4" fill="#0d1526" stroke="rgba(255,255,255,0.1)"/>
              <text x="37" y="15.5" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="12" font-weight="800" fill="#38bdf8">1</text>
              <rect x="52" y="0" width="22" height="22" rx="4" fill="#0d1526" stroke="rgba(255,255,255,0.1)"/>
              <text x="63" y="15.5" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="12" font-weight="800" fill="#34d399">2</text>
              <rect x="78" y="0" width="22" height="22" rx="4" fill="#0d1526" stroke="rgba(255,255,255,0.1)"/>
              <text x="89" y="15.5" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="12" font-weight="800" fill="#38bdf8">1</text>
              <rect x="26" y="26" width="22" height="22" rx="4" fill="rgba(52,211,153,0.18)" stroke="${acc}" stroke-width="1.8"/>
              <line x1="34" y1="31" x2="34" y2="43" stroke="#e2e8f0" stroke-width="1.7"/>
              <polygon points="34.5,31 43,34.2 34.5,37.5" fill="#f43f5e"/>
              <rect x="52" y="26" width="22" height="22" rx="4" fill="#18243b" stroke="rgba(255,255,255,0.14)"/>
              <rect x="78" y="26" width="22" height="22" rx="4" fill="rgba(52,211,153,0.18)" stroke="${acc}" stroke-width="1.8"/>
              <line x1="86" y1="31" x2="86" y2="43" stroke="#e2e8f0" stroke-width="1.7"/>
              <polygon points="86.5,31 95,34.2 86.5,37.5" fill="#f43f5e"/>
            </g>
          </svg>
        `;
      case 'classic':
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <g transform="translate(36 9)">
              <rect x="0" y="0" width="108" height="68" rx="9" fill="#0f172a" stroke="rgba(255,255,255,0.16)" stroke-width="1.3"/>
              <g fill="#1e2b45" stroke="rgba(255,255,255,0.11)">
                <rect x="7" y="7" width="19" height="19" rx="3.5"/><rect x="30" y="7" width="19" height="19" rx="3.5" fill="#0c1322"/>
                <rect x="53" y="7" width="19" height="19" rx="3.5" fill="#0c1322"/><rect x="76" y="7" width="19" height="19" rx="3.5"/>
                <rect x="7" y="30" width="19" height="19" rx="3.5" fill="#0c1322"/><rect x="30" y="30" width="19" height="19" rx="3.5" fill="#0c1322"/>
                <rect x="53" y="30" width="19" height="19" rx="3.5" fill="rgba(244,63,94,0.18)" stroke="rgba(244,63,94,0.5)"/>
                <rect x="76" y="30" width="19" height="19" rx="3.5"/>
              </g>
              <text x="39.5" y="21" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="11.5" font-weight="800" fill="${acc}">1</text>
              <text x="62.5" y="21" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="11.5" font-weight="800" fill="#34d399">2</text>
              <text x="39.5" y="44" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="11.5" font-weight="800" fill="#fbbf24">3</text>
              <circle cx="62.5" cy="39.5" r="4" fill="#f43f5e"/>
              <path d="M62.5 33v13M56 39.5h13" stroke="#f43f5e" stroke-width="1.4" stroke-linecap="round"/>
              <rect x="7" y="53" width="90" height="8" rx="4" fill="rgba(56,189,248,0.16)"/>
            </g>
          </svg>
        `;
      case 'noguess':
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <rect x="30" y="10" width="120" height="66" rx="10" fill="rgba(16,22,40,0.9)" stroke="${acc}" stroke-opacity="0.55" stroke-width="1.5"/>
            <path d="M48 44l14 14 28-30" fill="none" stroke="${acc}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
            <rect x="100" y="22" width="36" height="14" rx="4" fill="rgba(167,139,250,0.18)" stroke="${acc}" stroke-width="1.1"/>
            <text x="118" y="32" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="8.5" font-weight="800" fill="#f8fafc">100%</text>
            <text x="118" y="54" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="9" font-weight="700" fill="#94a3b8">SOLVER</text>
          </svg>
        `;
      case 'hex':
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <g fill="#16233a" stroke="rgba(255,255,255,0.18)" stroke-width="1.3">
              <polygon points="72,14 85,21.5 85,36.5 72,44 59,36.5 59,21.5"/>
              <polygon points="98,14 111,21.5 111,36.5 98,44 85,36.5 85,21.5" fill="#0c1526"/>
              <polygon points="124,14 137,21.5 137,36.5 124,44 111,36.5 111,21.5"/>
              <polygon points="59,37 72,44.5 72,59.5 59,67 46,59.5 46,44.5"/>
              <polygon points="85,37 98,44.5 98,59.5 85,67 72,59.5 72,44.5" fill="rgba(45,212,191,0.18)" stroke="${acc}" stroke-width="1.8"/>
              <polygon points="111,37 124,44.5 124,59.5 111,67 98,59.5 98,44.5" fill="#0c1526"/>
            </g>
            <text x="98" y="33.5" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="11.5" font-weight="800" fill="${acc}">2</text>
            <text x="85" y="56.5" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="11.5" font-weight="800" fill="#ffffff">3</text>
            <text x="111" y="56.5" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="11.5" font-weight="800" fill="#38bdf8">1</text>
          </svg>
        `;
      case 'cube':
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <g transform="translate(90 44)">
              <polygon points="0,-34 32,-17 0,0 -32,-17" fill="#e2e8f0" fill-opacity="0.9" stroke="#0f172a" stroke-width="1.4"/>
              <line x1="-16" y1="-25.5" x2="16" y2="-8.5" stroke="#0f172a" stroke-opacity="0.45" stroke-width="1"/>
              <line x1="16" y1="-25.5" x2="-16" y2="-8.5" stroke="#0f172a" stroke-opacity="0.45" stroke-width="1"/>
              <polygon points="-32,-17 0,0 0,34 -32,17" fill="#22c55e" fill-opacity="0.88" stroke="#0f172a" stroke-width="1.4"/>
              <line x1="-16" y1="-8.5" x2="-16" y2="25.5" stroke="#0f172a" stroke-opacity="0.45" stroke-width="1"/>
              <line x1="-32" y1="0" x2="0" y2="17" stroke="#0f172a" stroke-opacity="0.45" stroke-width="1"/>
              <polygon points="0,0 32,-17 32,17 0,34" fill="#ef4444" fill-opacity="0.88" stroke="#0f172a" stroke-width="1.4"/>
              <line x1="16" y1="-8.5" x2="16" y2="25.5" stroke="#0f172a" stroke-opacity="0.45" stroke-width="1"/>
              <line x1="0" y1="17" x2="32" y2="0" stroke="#0f172a" stroke-opacity="0.45" stroke-width="1"/>
            </g>
            <text x="148" y="47" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="10" font-weight="800" fill="${acc}">3D</text>
          </svg>
        `;
      case 'sector':
      default:
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <rect x="18" y="10" width="144" height="66" rx="11" fill="rgba(16,20,34,0.92)" stroke="${acc}" stroke-width="1.7"/>
            <circle cx="56" cy="43" r="20" fill="${acc}" fill-opacity="0.14" stroke="${acc}" stroke-width="1.5"/>
            <circle cx="56" cy="43" r="10" fill="none" stroke="${acc}" stroke-opacity="0.6" stroke-width="1.2" stroke-dasharray="3 2"/>
            <line x1="56" y1="43" x2="69" y2="30" stroke="${acc}" stroke-width="2.2" stroke-linecap="round"/>
            <circle cx="56" cy="43" r="2.6" fill="${acc}"/>
            <text x="118" y="37" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="11.5" font-weight="800" fill="#f8fafc">SEKTOR</text>
            <text x="118" y="53" text-anchor="middle" font-family="Inter,sans-serif" font-size="8.5" font-weight="700" fill="${acc}">12 GADŻETÓW</text>
          </svg>
        `;
    }
  }

  // =========================================================================
  // 4. OBRACANA MINI-KOSTKA 3D (PODGLĄD AKTYWNEJ ŚCIANKI W KOSTCE 3D)
  // =========================================================================
  function renderMiniCube(activeFaceId) {
    const f = CUBE_FACE_MAP.get(activeFaceId) || CUBE_FACES[0];
    return `
      <div class="ms-mini-cube-scene" aria-hidden="true">
        <div class="ms-mini-cube" style="transform: rotateX(${f.rotX - 14}deg) rotateY(${f.rotY + 18}deg);">
          <span class="ms-mc-face ms-mc-front"  style="--fc:#22c55e;">P</span>
          <span class="ms-mc-face ms-mc-back"   style="--fc:#3b82f6;">T</span>
          <span class="ms-mc-face ms-mc-right"  style="--fc:#ef4444;">R</span>
          <span class="ms-mc-face ms-mc-left"   style="--fc:#f97316;">L</span>
          <span class="ms-mc-face ms-mc-top"    style="--fc:#e2e8f0;color:#0f172a;">G</span>
          <span class="ms-mc-face ms-mc-bottom" style="--fc:#eab308;color:#0f172a;">D</span>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 5. STYLE CSS (PLANSZA, ADAPTACYJNA OBWÓDKA SVG 3x3 PC, HEX, KOSTKA 3D)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('mgMinesStyles')) return;
    const style = document.createElement('style');
    style.id = 'mgMinesStyles';
    style.textContent = `
      .ms-root {
        width: 100%;
        min-height: min(66vh, 640px);
        border-radius: 16px;
        background: radial-gradient(ellipse 85% 70% at 50% 8%, rgba(24, 34, 58, 0.92), rgba(8, 12, 22, 0.98));
        border: 1px solid rgba(255, 255, 255, 0.1);
        padding: 14px;
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 12px;
        user-select: none;
        -webkit-user-select: none;
      }

      /* Pasek subbar */
      .ms-subbar { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
      .ms-subbar-group { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .ms-pill-tag {
        padding: 4px 9px;
        border-radius: 999px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.7rem;
        font-weight: 700;
        color: #cbd5e1;
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(255, 255, 255, 0.12);
      }

      /* Ekran startowy (wybór 6 trybów) */
      .ms-launcher { width: 100%; display: flex; flex-direction: column; gap: 14px; }
      .ms-launcher-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
      .ms-launcher-title { margin: 2px 0 0; font-family: 'Space Grotesk', 'Inter', sans-serif; font-size: clamp(1.22rem, 2.2vw, 1.54rem); font-weight: 700; color: #f8fafc; }
      .ms-launcher-sub { margin: 3px 0 0; font-size: 0.8rem; color: #94a3b8; }

      .ms-resume-banner {
        display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
        padding: 12px 15px; border-radius: 14px;
        background: linear-gradient(125deg, rgba(52, 211, 153, 0.16), rgba(15, 23, 42, 0.85));
        border: 1px solid rgba(52, 211, 153, 0.44);
      }
      .ms-resume-banner strong { display: block; font-size: 0.9rem; color: #f8fafc; }
      .ms-resume-banner span { font-size: 0.76rem; color: #a7f3d0; }

      .ms-mode-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
      .ms-mode-card {
        --m-acc: #38bdf8;
        display: flex; flex-direction: column; gap: 9px; padding: 13px 14px; border-radius: 15px;
        background: linear-gradient(165deg, rgba(22, 31, 49, 0.92) 0%, rgba(11, 16, 28, 0.96) 100%);
        border: 1px solid rgba(255, 255, 255, 0.11);
        border-top: 3px solid var(--m-acc);
        color: #f3f5f9;
        transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, box-shadow 0.2s ease;
      }
      .ms-mode-card:hover {
        transform: translateY(-3px);
        border-color: color-mix(in srgb, var(--m-acc) 72%, #ffffff);
        box-shadow: 0 18px 34px -18px color-mix(in srgb, var(--m-acc) 62%, transparent);
      }
      .ms-mode-card.is-featured {
        background:
          radial-gradient(circle at 86% 14%, color-mix(in srgb, var(--m-acc) 22%, transparent), transparent 58%),
          linear-gradient(165deg, rgba(28, 34, 54, 0.96) 0%, rgba(11, 16, 28, 0.98) 100%);
        border-color: color-mix(in srgb, var(--m-acc) 48%, rgba(255, 255, 255, 0.16));
      }
      .ms-m-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
      .ms-m-badge {
        padding: 2px 8px; border-radius: 999px; font-size: 0.65rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em;
        color: var(--m-acc); background: color-mix(in srgb, var(--m-acc) 14%, transparent); border: 1px solid color-mix(in srgb, var(--m-acc) 42%, transparent);
      }
      .ms-m-stat { font-size: 0.69rem; font-weight: 700; color: #94a3b8; font-variant-numeric: tabular-nums; }
      .ms-m-art { height: 86px; border-radius: 10px; background: rgba(7, 10, 18, 0.8); border: 1px solid rgba(255, 255, 255, 0.06); display: grid; place-items: center; padding: 6px; }
      .ms-m-art svg { width: 100%; height: 100%; max-width: 175px; }
      .ms-m-name { font-family: 'Space Grotesk', 'Inter', sans-serif; font-size: 1rem; font-weight: 700; color: #f8fafc; }
      .ms-m-desc { font-size: 0.74rem; line-height: 1.42; color: #a7b1c4; min-height: 42px; }
      .ms-m-opts { display: flex; gap: 5px; flex-wrap: wrap; }
      .ms-m-opt {
        flex: 1 1 auto; min-width: 58px; padding: 5px 7px; border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.14); background: rgba(255, 255, 255, 0.04);
        color: #cbd5e1; font-family: inherit; font-size: 0.69rem; font-weight: 700; cursor: pointer;
      }
      .ms-m-opt:hover { border-color: rgba(255, 255, 255, 0.32); color: #ffffff; }
      .ms-m-opt.active { background: color-mix(in srgb, var(--m-acc) 22%, rgba(255, 255, 255, 0.06)); border-color: var(--m-acc); color: #ffffff; }
      .ms-m-actions { display: flex; gap: 6px; margin-top: auto; }
      .ms-m-actions .mg-btn { flex: 1; }

      /* Konfigurator Własny w trybie Klasycznym */
      .ms-custom-box {
        padding: 9px 10px; border-radius: 10px; background: rgba(7, 10, 18, 0.78);
        border: 1px solid rgba(56, 189, 248, 0.35); display: flex; flex-direction: column; gap: 6px;
      }
      .ms-custom-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 0.71rem; color: #cbd5e1; }
      .ms-custom-row input[type="range"] { width: 110px; accent-color: #38bdf8; }

      /* Pasek statusu podczas gry (miny, narzędzie mobilne, mnożnik) */
      .ms-hud-bar {
        display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
        padding: 9px 13px; border-radius: 13px; background: rgba(7, 10, 18, 0.8);
        border: 1px solid rgba(255, 255, 255, 0.12);
      }
      .ms-hud-metrics { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
      .ms-hud-item { display: flex; flex-direction: column; line-height: 1.15; }
      .ms-hud-item span { font-size: 0.6rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #94a3b8; }
      .ms-hud-item strong { font-family: 'Space Grotesk', sans-serif; font-size: 0.98rem; font-weight: 700; color: #f8fafc; font-variant-numeric: tabular-nums; }

      .ms-tool-switch {
        display: inline-flex; padding: 3px; border-radius: 10px; background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.14); gap: 3px;
      }
      .ms-tool-btn {
        display: inline-flex; align-items: center; gap: 5px; padding: 6px 10px; border: none; border-radius: 8px;
        background: transparent; color: #94a3b8; font-family: inherit; font-size: 0.74rem; font-weight: 700; cursor: pointer;
      }
      .ms-tool-btn.active { background: var(--mg-accent, #f97316); color: var(--mg-accent-contrast, #070a10); }

      /* Plansza kwadratowa */
      .ms-board-scroll {
        width: 100%; overflow-x: auto; display: flex; justify-content: center; align-items: center;
        padding: 6px 2px; min-height: 240px;
      }
      .ms-grid {
        position: relative;
        display: grid; gap: var(--ms-gap, 3px); padding: 9px; border-radius: 14px;
        background: rgba(7, 10, 18, 0.88); border: 1.5px solid var(--ms-board-border, rgba(255, 255, 255, 0.14));
        box-shadow: 0 18px 40px -20px rgba(0, 0, 0, 0.95);
      }

      /* Cieniutka, organiczna warstwa SVG podświetlenia 3x3 (wyłącznie mysz na PC) */
      .ms-hover-svg {
        display: none;
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 6;
        overflow: visible;
      }
      .ms-hover-group {
        transform-box: fill-box;
        transform-origin: center;
        will-change: transform, opacity, filter;
      }
      .ms-hover-solid {
        fill: none;
        stroke: rgba(226, 232, 240, 0.34);
        stroke-width: 1.1;
        stroke-linecap: round;
        stroke-linejoin: round;
        vector-effect: non-scaling-stroke;
      }
      .ms-hover-fog {
        fill: none;
        stroke: rgba(148, 197, 255, 0.21);
        stroke-width: 0.95;
        stroke-dasharray: 3.5 5.5;
        stroke-linecap: round;
        stroke-linejoin: round;
        vector-effect: non-scaling-stroke;
        animation: msFogDrift 2.6s linear infinite;
      }
      .ms-hover-fog-blur {
        fill: none;
        stroke: rgba(148, 197, 255, 0.12);
        stroke-width: 1.8;
        stroke-dasharray: 4 7;
        stroke-linecap: round;
        stroke-linejoin: round;
        filter: blur(1.3px);
        animation: msFogDrift 3.6s linear infinite reverse;
      }
      .ms-hover-svg.is-gadget .ms-hover-solid {
        stroke: color-mix(in srgb, var(--mg-accent, #f97316) 62%, #ffffff);
      }
      .ms-hover-svg.is-gadget .ms-hover-fog {
        stroke: color-mix(in srgb, var(--mg-accent, #f97316) 40%, transparent);
      }
      .ms-hover-svg.is-gadget .ms-hover-fog-blur {
        stroke: color-mix(in srgb, var(--mg-accent, #f97316) 20%, transparent);
      }

      @media (hover: hover) and (pointer: fine) {
        .ms-hover-svg { display: block; }
        .ms-hex-poly.is-hex-nb-open {
          stroke: rgba(226, 232, 240, 0.36);
          stroke-width: 1.3;
        }
        .ms-hex-poly.is-hex-nb-fog {
          stroke: rgba(148, 197, 255, 0.24);
          stroke-width: 1.1;
          stroke-dasharray: 3 4;
        }
      }

      @keyframes msFogDrift {
        from { stroke-dashoffset: 0; }
        to   { stroke-dashoffset: -18; }
      }

      .ms-cell {
        position: relative;
        width: var(--ms-cell, 34px);
        height: var(--ms-cell, 34px);
        border-radius: var(--ms-rad, 7px);
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: linear-gradient(155deg, #25334e 0%, #172136 100%);
        color: #f8fafc;
        font-family: 'Space Grotesk', 'Inter', sans-serif;
        font-size: calc(var(--ms-cell, 34px) * 0.52);
        font-weight: 800;
        display: grid;
        place-items: center;
        cursor: pointer;
        padding: 0;
        touch-action: manipulation;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 2px 4px rgba(0, 0, 0, 0.45);
        transition: transform 0.1s ease, background 0.14s ease, border-color 0.14s ease;
      }
      .ms-cell:hover:not(.is-open) { border-color: var(--mg-accent, #38bdf8); filter: brightness(1.12); }
      .ms-cell:active:not(.is-open) { transform: scale(0.94); }
      .ms-cell.is-open {
        background: rgba(9, 14, 26, 0.92);
        border-color: rgba(255, 255, 255, 0.06);
        box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.65);
        cursor: default;
        animation: msCellPop 0.18s cubic-bezier(0.22, 1, 0.36, 1) both;
      }
      .ms-cell.is-open.is-chordable { cursor: pointer; }
      .ms-cell.is-open.is-chordable:hover { border-color: rgba(255, 255, 255, 0.24); }
      .ms-cell.is-flag { color: #f43f5e; border-color: rgba(244, 63, 94, 0.5); background: linear-gradient(155deg, #321d2d 0%, #1c1322 100%); }
      .ms-cell.is-question { color: #fbbf24; border-color: rgba(251, 191, 36, 0.45); }
      .ms-cell.is-mine { color: #fb7185; background: rgba(127, 29, 29, 0.72); border-color: #f87171; }
      .ms-cell.is-exploded { color: #ffffff; background: #dc2626; border-color: #fecaca; animation: msBoom 0.36s ease; }
      .ms-cell.is-disarmed { color: #34d399; background: rgba(16, 62, 46, 0.72); border-color: rgba(52, 211, 153, 0.55); }
      .ms-cell.is-energy:not(.is-open) { border-color: rgba(251, 191, 36, 0.65); box-shadow: inset 0 0 10px rgba(251, 191, 36, 0.22); }
      .ms-cell.is-energy-dot::after {
        content: ''; position: absolute; right: 3px; top: 3px; width: 5px; height: 5px; border-radius: 50%;
        background: #fbbf24; box-shadow: 0 0 6px #fbbf24;
      }
      .ms-cell.is-revealed-mine { border-color: #f43f5e !important; box-shadow: 0 0 0 2px rgba(244, 63, 94, 0.7), inset 0 0 12px rgba(244, 63, 94, 0.35); }
      .ms-cell.is-flare { border-color: #38bdf8 !important; box-shadow: inset 0 0 10px rgba(56, 189, 248, 0.35); }
      .ms-cell.is-hint {
        border-color: #34d399 !important;
        box-shadow: 0 0 0 2.5px #34d399, 0 0 18px rgba(52, 211, 153, 0.85) !important;
        z-index: 10;
        animation: msHintPulse 0.75s ease-in-out infinite;
      }
      .ms-cell.is-hint-flag {
        border-color: #f43f5e !important;
        box-shadow: 0 0 0 2.5px #f43f5e, 0 0 18px rgba(244, 63, 94, 0.85) !important;
        z-index: 10;
        animation: msHintPulse 0.75s ease-in-out infinite;
      }
      .ms-cell.is-clue-hl {
        border-color: #fbbf24 !important;
        box-shadow: 0 0 0 2px rgba(251, 191, 36, 0.75) !important;
      }
      .ms-cell.is-sonar-tag::before {
        content: attr(data-sonar); position: absolute; inset: 0; background: rgba(56, 189, 248, 0.86); color: #070a10;
        font-size: 0.72rem; font-weight: 900; display: grid; place-items: center; border-radius: inherit;
      }

      /* Kolory cyfr Sapera (1..12 pod Wzmocnione Miny) */
      .ms-n1 { color: #38bdf8; }
      .ms-n2 { color: #34d399; }
      .ms-n3 { color: #fb7185; }
      .ms-n4 { color: #a78bfa; }
      .ms-n5 { color: #f59e0b; }
      .ms-n6 { color: #2dd4bf; }
      .ms-n7 { color: #f472b6; }
      .ms-n8 { color: #e2e8f0; }
      .ms-n9 { color: #fde047; }

      /* Siatka Hex SVG */
      .ms-hex-svg { display: block; max-width: 100%; height: auto; overflow: visible; }
      .ms-hex-poly {
        fill: #1c2942; stroke: rgba(255, 255, 255, 0.16); stroke-width: 1.6;
        cursor: pointer; transition: fill 0.14s ease, stroke 0.14s ease;
      }
      .ms-hex-poly:hover:not(.is-open) { fill: #293b5e; stroke: #2dd4bf; }
      .ms-hex-poly.is-open { fill: #0a101f; stroke: rgba(255, 255, 255, 0.08); }
      .ms-hex-poly.is-flag { fill: #33192a; stroke: #f43f5e; }
      .ms-hex-poly.is-question { fill: #2f2616; stroke: #fbbf24; }
      .ms-hex-poly.is-mine { fill: #7f1d1d; stroke: #f87171; }
      .ms-hex-poly.is-exploded { fill: #dc2626; stroke: #ffffff; }
      .ms-hex-poly.is-hint { stroke: #34d399 !important; stroke-width: 2.8; }
      .ms-hex-poly.is-hint-flag { stroke: #f43f5e !important; stroke-width: 2.8; }
      .ms-hex-text { font-family: 'Space Grotesk', sans-serif; font-weight: 800; pointer-events: none; user-select: none; }

      /* Kostka 3D (Sześcian): pasek 6 ścianek, przyciski krawędziowe i mini-kostka CSS 3D */
      .ms-cube-bar {
        display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
        padding: 10px 12px; border-radius: 13px; background: rgba(7, 10, 18, 0.78); border: 1px solid rgba(255, 255, 255, 0.12);
      }
      .ms-cube-faces { display: flex; gap: 6px; flex-wrap: wrap; flex: 1; }
      .ms-face-btn {
        --fc: #22c55e;
        display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 9px;
        background: rgba(255, 255, 255, 0.04); border: 1.5px solid rgba(255, 255, 255, 0.12);
        color: #cbd5e1; font-family: inherit; font-size: 0.72rem; font-weight: 700; cursor: pointer;
      }
      .ms-face-btn:hover { border-color: var(--fc); color: #ffffff; }
      .ms-face-btn.active { background: color-mix(in srgb, var(--fc) 20%, rgba(10, 15, 28, 0.9)); border-color: var(--fc); color: #ffffff; }
      .ms-face-btn.is-cleared { opacity: 0.65; }
      .ms-face-dot { width: 10px; height: 10px; border-radius: 3px; background: var(--fc); flex-shrink: 0; }

      .ms-cube-stage {
        display: grid;
        grid-template-columns: 40px auto 40px;
        grid-template-rows: 36px auto 36px;
        align-items: center;
        justify-items: center;
        gap: 8px;
        margin: 0 auto;
      }
      .ms-rot-btn {
        --fc: #38bdf8;
        display: inline-flex; align-items: center; justify-content: center; gap: 4px;
        border-radius: 9px; border: 1.5px solid color-mix(in srgb, var(--fc) 65%, rgba(255, 255, 255, 0.15));
        background: color-mix(in srgb, var(--fc) 14%, rgba(10, 15, 28, 0.88));
        color: #f8fafc; font-family: inherit; font-size: 0.68rem; font-weight: 800; cursor: pointer;
        transition: transform 0.15s ease, filter 0.15s ease;
      }
      .ms-rot-btn:hover { filter: brightness(1.2); transform: scale(1.04); }
      .ms-rot-top    { grid-column: 2; grid-row: 1; padding: 5px 16px; min-width: 120px; }
      .ms-rot-bottom { grid-column: 2; grid-row: 3; padding: 5px 16px; min-width: 120px; }
      .ms-rot-left   { grid-column: 1; grid-row: 2; width: 38px; height: 110px; flex-direction: column; }
      .ms-rot-right  { grid-column: 3; grid-row: 2; width: 38px; height: 110px; flex-direction: column; }
      .ms-cube-center { grid-column: 2; grid-row: 2; }

      .ms-mini-cube-scene { width: 46px; height: 46px; perspective: 180px; display: grid; place-items: center; flex-shrink: 0; }
      .ms-mini-cube {
        width: 30px; height: 30px; position: relative; transform-style: preserve-3d;
        transition: transform 0.42s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .ms-mc-face {
        position: absolute; inset: 0; border-radius: 4px; background: var(--fc); opacity: 0.92;
        border: 1.5px solid rgba(7, 10, 18, 0.85); color: #ffffff; font-size: 0.64rem; font-weight: 900;
        display: grid; place-items: center; backface-visibility: visible;
      }
      .ms-mc-front  { transform: rotateY(0deg) translateZ(15px); }
      .ms-mc-back   { transform: rotateY(180deg) translateZ(15px); }
      .ms-mc-right  { transform: rotateY(90deg) translateZ(15px); }
      .ms-mc-left   { transform: rotateY(-90deg) translateZ(15px); }
      .ms-mc-top    { transform: rotateX(90deg) translateZ(15px); }
      .ms-mc-bottom { transform: rotateX(-90deg) translateZ(15px); }

      /* Panel mentora Tutoriala (Akademia Sapera) */
      .ms-mentor-panel {
        display: flex; flex-direction: column; gap: 10px; padding: 13px 15px; border-radius: 14px;
        background: linear-gradient(135deg, rgba(16, 48, 38, 0.86), rgba(11, 18, 32, 0.94));
        border: 1px solid rgba(52, 211, 153, 0.48);
      }
      .ms-mentor-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
      .ms-mentor-title { display: inline-flex; align-items: center; gap: 8px; font-family: 'Space Grotesk', sans-serif; font-size: 0.95rem; font-weight: 700; color: #6ee7b7; }
      .ms-mentor-body { font-size: 0.82rem; line-height: 1.5; color: #e2e8f0; }
      .ms-mentor-inspect {
        padding: 7px 10px; border-radius: 9px; background: rgba(7, 10, 18, 0.62);
        border: 1px solid rgba(255, 255, 255, 0.1); font-size: 0.75rem; color: #bae6fd;
      }
      .ms-mentor-actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }

      /* Sklep i ekwipunek gadżetów MECEPY SEKTOR */
      .ms-sector-dock {
        display: flex; flex-direction: column; gap: 9px; padding: 11px 13px; border-radius: 14px;
        background: rgba(7, 10, 18, 0.84); border: 1px solid color-mix(in srgb, var(--mg-accent, #f97316) 42%, rgba(255, 255, 255, 0.12));
      }
      .ms-sector-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
      .ms-wallet-pill {
        display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 999px;
        background: rgba(251, 191, 36, 0.16); border: 1px solid rgba(251, 191, 36, 0.5);
        color: #fde68a; font-family: 'Space Grotesk', sans-serif; font-size: 0.82rem; font-weight: 800; font-variant-numeric: tabular-nums;
      }
      .ms-active-buffs { display: flex; gap: 6px; flex-wrap: wrap; }
      .ms-buff-chip {
        padding: 3px 8px; border-radius: 999px; font-size: 0.68rem; font-weight: 800;
        background: rgba(56, 189, 248, 0.16); border: 1px solid rgba(56, 189, 248, 0.45); color: #bae6fd;
      }
      .ms-inv-row { display: flex; gap: 6px; flex-wrap: wrap; }
      .ms-inv-btn {
        display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 9px;
        background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.18);
        color: #f8fafc; font-family: inherit; font-size: 0.74rem; font-weight: 700; cursor: pointer;
      }
      .ms-inv-btn:hover { border-color: var(--mg-accent, #f97316); }
      .ms-inv-btn.is-armed { background: var(--mg-accent, #f97316); color: #070a10; border-color: #ffffff; }
      .ms-inv-qty { padding: 1px 6px; border-radius: 999px; background: rgba(0, 0, 0, 0.32); font-size: 0.68rem; }

      .ms-shop-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 7px; }
      .ms-shop-card {
        display: flex; flex-direction: column; gap: 5px; padding: 8px 9px; border-radius: 10px;
        background: rgba(16, 23, 38, 0.9); border: 1px solid rgba(255, 255, 255, 0.1);
        color: #e2e8f0; text-align: left;
      }
      .ms-shop-top { display: flex; align-items: center; justify-content: space-between; gap: 5px; font-size: 0.74rem; font-weight: 800; color: #f8fafc; }
      .ms-shop-name { display: inline-flex; align-items: center; gap: 5px; color: var(--mg-accent, #f97316); }
      .ms-shop-desc { font-size: 0.68rem; line-height: 1.35; color: #94a3b8; flex: 1; }
      .ms-shop-buy {
        width: 100%; padding: 5px 8px; border-radius: 7px; border: 1px solid rgba(251, 191, 36, 0.45);
        background: rgba(251, 191, 36, 0.14); color: #fde68a; font-family: inherit; font-size: 0.7rem; font-weight: 800; cursor: pointer;
      }
      .ms-shop-buy:hover:not(:disabled) { background: rgba(251, 191, 36, 0.28); color: #ffffff; }
      .ms-shop-buy:disabled { opacity: 0.42; cursor: not-allowed; border-color: rgba(255, 255, 255, 0.1); color: #64748b; }

      /* Modal Instrukcji (3 zakładki) */
      .ms-guide-backdrop {
        position: fixed; inset: 0; z-index: 710; background: rgba(4, 6, 11, 0.86); backdrop-filter: blur(12px);
        display: none; align-items: center; justify-content: center; padding: 16px;
      }
      .ms-guide-backdrop.open { display: flex; }
      .ms-guide-box {
        width: min(820px, 100%); max-height: 88vh; overflow-y: auto;
        background: var(--mg-surface-solid, #111726); border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 20px; padding: 20px; display: flex; flex-direction: column; gap: 14px; color: var(--mg-text, #f3f5f9);
      }
      .ms-guide-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
      .ms-guide-tab {
        padding: 7px 13px; border-radius: 10px; border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(255, 255, 255, 0.04); color: #a8b2c6; font-family: inherit; font-size: 0.78rem; font-weight: 700; cursor: pointer;
      }
      .ms-guide-tab.active { background: color-mix(in srgb, var(--mg-accent, #f97316) 20%, transparent); border-color: var(--mg-accent, #f97316); color: #ffffff; }
      .ms-guide-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .ms-guide-item { padding: 12px; border-radius: 12px; background: rgba(7, 10, 18, 0.72); border: 1px solid rgba(255, 255, 255, 0.09); display: flex; flex-direction: column; gap: 5px; }
      .ms-guide-item h4 { margin: 0; font-size: 0.86rem; color: #f8fafc; display: flex; align-items: center; justify-content: space-between; gap: 6px; }
      .ms-guide-item p { margin: 0; font-size: 0.76rem; line-height: 1.5; color: #a8b2c6; }
      .ms-guide-list { margin: 0; padding-left: 18px; font-size: 0.79rem; line-height: 1.55; color: #cbd5e1; display: flex; flex-direction: column; gap: 6px; }

      @keyframes msCellPop { from { transform: scale(0.86); opacity: 0.65; } to { transform: scale(1); opacity: 1; } }
      @keyframes msBoom { 0% { transform: scale(1); } 45% { transform: scale(1.2); } 100% { transform: scale(1); } }
      @keyframes msHintPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.06); } }

      @media (max-width: 1080px) {
        .ms-mode-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .ms-shop-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      }
      @media (max-width: 720px) {
        .ms-root { padding: 10px 8px; }
        .ms-mode-grid, .ms-guide-grid { grid-template-columns: minmax(0, 1fr); }
        .ms-shop-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 6. EKRAN WYBORU 6 TRYBÓW SAPERA + KONFIGURATOR WŁASNY
  // =========================================================================
  function renderLauncher(container, { savedSession, onStart, onResume, onOpenGuide }) {
    const meta = loadMeta();
    const dailyLabel = getDailyLabel();

    let resumeHtml = '';
    if (savedSession && savedSession.data && MODE_MAP.has(savedSession.data.mode)) {
      const mMeta = MODE_MAP.get(savedSession.data.mode);
      resumeHtml = `
        <div class="ms-resume-banner">
          <div>
            <strong>Zapisana partia: ${esc(mMeta.name)}</strong>
            <span>${esc(savedSession.summary || `Wynik: ${savedSession.score} · Czas: ${window.GameEngine.formatTime(savedSession.timeSec)}`)}</span>
          </div>
          <button type="button" class="mg-btn mg-btn-primary mg-btn-sm" id="btnMsResume">Kontynuuj partię</button>
        </div>
      `;
    }

    const buildCustomBox = () => {
      const cfg = meta.customConfig;
      const maxMines = Math.max(5, Math.floor(cfg.cols * cfg.rows * 0.45));
      if (cfg.mines > maxMines) cfg.mines = maxMines;
      const pct = Math.round((cfg.mines / (cfg.cols * cfg.rows)) * 100);
      return `
        <div class="ms-custom-box" id="msCustomBox">
          <div class="ms-custom-row">
            <span>Szerokość: <strong id="msCustColsVal">${cfg.cols}</strong></span>
            <input type="range" id="msCustCols" min="6" max="30" value="${cfg.cols}" />
          </div>
          <div class="ms-custom-row">
            <span>Wysokość: <strong id="msCustRowsVal">${cfg.rows}</strong></span>
            <input type="range" id="msCustRows" min="6" max="20" value="${cfg.rows}" />
          </div>
          <div class="ms-custom-row">
            <span>Miny: <strong id="msCustMinesVal">${cfg.mines} (${pct}%)</strong></span>
            <input type="range" id="msCustMines" min="5" max="${maxMines}" value="${cfg.mines}" />
          </div>
        </div>
      `;
    };

    const cardsHtml = MODES.map((m) => {
      const st = getModeStats(m.id);
      const picked = meta.lastOptions[m.id] || m.defaultOpt;
      let statText = 'Brak partii';
      if (m.id === 'sector') {
        statText = st.bestSector > 0 ? `Sektor: ${st.bestSector} · Rekord: ${st.bestScore}` : 'Nowy tryb';
      } else if (m.id === 'tutorial') {
        statText = st.won > 0 ? `Ukończono: ${st.won}` : 'Start od zera';
      } else if (st.won > 0) {
        const tStr = st.bestTime !== null ? window.GameEngine.formatTime(st.bestTime) : '—';
        statText = `Wygrane: ${st.won} · Czas: ${tStr}`;
      } else if (st.played > 0) {
        statText = `Partie: ${st.played}`;
      }

      const optsHtml = `<div class="ms-m-opts">${m.options.map((o) => `
        <button type="button" class="ms-m-opt ${picked === o.id ? 'active' : ''}" data-ms-opt="${esc(m.id)}" data-ms-val="${esc(o.id)}">${esc(o.label)}</button>
      `).join('')}</div>`;

      const customExtra = (m.id === 'classic' && picked === 'custom') ? buildCustomBox() : '';
      const hideDaily = m.id === 'tutorial';

      return `
        <article class="ms-mode-card ${m.featured ? 'is-featured' : ''}" style="--m-acc:${esc(m.accent)};">
          <div class="ms-m-top">
            <span class="ms-m-badge">${esc(m.badge)}</span>
            <span class="ms-m-stat">${esc(statText)}</span>
          </div>
          <div class="ms-m-art">${renderModeArt(m.id, m.accent)}</div>
          <div class="ms-m-name">${esc(m.name)}</div>
          <div class="ms-m-desc">${esc(m.shortDesc)}</div>
          ${optsHtml}
          <div data-custom-slot="${esc(m.id)}">${customExtra}</div>
          <div class="ms-m-actions">
            <button type="button" class="mg-btn mg-btn-primary mg-btn-sm" data-ms-start="${esc(m.id)}">${m.id === 'tutorial' ? 'Rozpocznij naukę' : 'Graj'}</button>
            ${hideDaily ? '' : `<button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" data-ms-daily="${esc(m.id)}" title="Plansza Dnia (${esc(dailyLabel)})">Dnia</button>`}
          </div>
        </article>
      `;
    }).join('');

    container.innerHTML = `
      <div class="ms-launcher">
        <div class="ms-launcher-head">
          <div>
            <span class="mg-eyebrow">6 trybów · No-Guess · Hex · Kostka 3D · 12 Gadżetów</span>
            <h3 class="ms-launcher-title">Saper — Edycja Taktyczna</h3>
            <p class="ms-launcher-sub">Wybierz Akademię Sapera, klasyczną grę na czas, Kostkę 3D albo tryb MECEPY SEKTOR. Plansza Dnia: ${esc(dailyLabel)}.</p>
          </div>
          <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" id="btnMsGuideOpen">Instrukcja, wzorce i gadżety</button>
        </div>

        ${resumeHtml}

        <div class="ms-mode-grid">${cardsHtml}</div>
      </div>
    `;

    const bindCustomSliders = () => {
      const box = container.querySelector('#msCustomBox');
      if (!box) return;
      const cIn = box.querySelector('#msCustCols');
      const rIn = box.querySelector('#msCustRows');
      const mIn = box.querySelector('#msCustMines');
      const sync = () => {
        const cols = parseInt(cIn.value, 10) || 14;
        const rows = parseInt(rIn.value, 10) || 12;
        const maxM = Math.max(5, Math.floor(cols * rows * 0.45));
        mIn.max = String(maxM);
        let mines = Math.min(maxM, Math.max(5, parseInt(mIn.value, 10) || 20));
        mIn.value = String(mines);
        meta.customConfig = { cols, rows, mines };
        saveMeta();
        box.querySelector('#msCustColsVal').textContent = String(cols);
        box.querySelector('#msCustRowsVal').textContent = String(rows);
        box.querySelector('#msCustMinesVal').textContent = `${mines} (${Math.round((mines / (cols * rows)) * 100)}%)`;
      };
      [cIn, rIn, mIn].forEach((el) => el.addEventListener('input', sync));
    };
    bindCustomSliders();

    const resBtn = container.querySelector('#btnMsResume');
    if (resBtn && typeof onResume === 'function') resBtn.addEventListener('click', onResume);

    const gBtn = container.querySelector('#btnMsGuideOpen');
    if (gBtn && typeof onOpenGuide === 'function') gBtn.addEventListener('click', () => onOpenGuide('modes'));

    container.addEventListener('click', (e) => {
      const optBtn = e.target.closest('[data-ms-opt]');
      if (optBtn) {
        const mid = optBtn.dataset.msOpt;
        const val = optBtn.dataset.msVal;
        meta.lastOptions[mid] = val;
        saveMeta();
        if (window.GameSound) window.GameSound.playClick();
        container.querySelectorAll(`[data-ms-opt="${mid}"]`).forEach((b) => {
          b.classList.toggle('active', b.dataset.msVal === val);
        });
        if (mid === 'classic') {
          const slot = container.querySelector('[data-custom-slot="classic"]');
          if (slot) {
            slot.innerHTML = val === 'custom' ? buildCustomBox() : '';
            if (val === 'custom') bindCustomSliders();
          }
        }
        return;
      }

      const startBtn = e.target.closest('[data-ms-start]');
      if (startBtn && typeof onStart === 'function') {
        const mid = startBtn.dataset.msStart;
        const opt = meta.lastOptions[mid] || (MODE_MAP.get(mid) && MODE_MAP.get(mid).defaultOpt);
        meta.lastMode = mid;
        saveMeta();
        onStart({
          mode: mid,
          option: opt,
          seed: randomSeed(),
          daily: false,
          custom: Object.assign({}, meta.customConfig)
        });
        return;
      }

      const dailyBtn = e.target.closest('[data-ms-daily]');
      if (dailyBtn && typeof onStart === 'function') {
        const mid = dailyBtn.dataset.msDaily;
        const opt = meta.lastOptions[mid] || (MODE_MAP.get(mid) && MODE_MAP.get(mid).defaultOpt);
        meta.lastMode = mid;
        saveMeta();
        onStart({
          mode: mid,
          option: opt,
          seed: getDailySeed(mid),
          daily: true,
          custom: Object.assign({}, meta.customConfig)
        });
      }
    });
  }

  // =========================================================================
  // 7. MODAL PEŁNEJ INSTRUKCJI (3 ZAKŁADKI: TRYBY, STEROWANIE/GADŻETY, WZORCE)
  // =========================================================================
  let guideEl = null;

  function openGuideModal(initialTab = 'modes') {
    if (!guideEl) {
      guideEl = document.createElement('div');
      guideEl.className = 'ms-guide-backdrop';
      guideEl.setAttribute('role', 'dialog');
      guideEl.setAttribute('aria-modal', 'true');
      guideEl.setAttribute('aria-label', 'Instrukcja gry Saper');
      document.body.appendChild(guideEl);
      guideEl.addEventListener('click', (e) => {
        if (e.target === guideEl || e.target.closest('#btnCloseMsGuide')) closeGuideModal();
      });
    }

    let tab = initialTab;

    const renderBody = () => {
      if (tab === 'modes') {
        return `
          <div class="ms-guide-grid">
            <div class="ms-guide-item">
              <h4><span>1. Tutorial (Akademia)</span><span class="ms-m-badge" style="--m-acc:#34d399;">Na żywo</span></h4>
              <p>Prowadzi Cię przez prawdziwą planszę krok po kroku. Panel mentora tłumaczy, co oznaczają cyfry, kiedy flagować, jak działa Chording oraz jak rozwiązywać wzorce 1-2-1 i 1-2-2-1.</p>
            </div>
            <div class="ms-guide-item">
              <h4><span>2. Klasyczny (+Własny)</span><span class="ms-m-badge" style="--m-acc:#38bdf8;">9x9 / 16x16 / 30x16</span></h4>
              <p>Klasyczny Saper na czas z gwarantowanym bezpiecznym otwarciem na 1. kliknięciu, pomiarem 3BV/s oraz suwakami trybu Własnego.</p>
            </div>
            <div class="ms-guide-item">
              <h4><span>3. Czysta Logika</span><span class="ms-m-badge" style="--m-acc:#a78bfa;">No-Guess</span></h4>
              <p>Wbudowany solver sprawdza planszę przy generowaniu — każde rozdanie ma gwarantowaną ścieżkę czystej dedukcji bez ani jednego losowego zgadywania 50/50.</p>
            </div>
            <div class="ms-guide-item">
              <h4><span>4. Saper Hex</span><span class="ms-m-badge" style="--m-acc:#2dd4bf;">6 sąsiadów</span></h4>
              <p>Siatka sześciokątów SVG. Każde pole ma maksymalnie 6 sąsiadów zamiast 8, co tworzy szybsze i zupełnie inne wzorce logiczne.</p>
            </div>
            <div class="ms-guide-item">
              <h4><span>5. Kostka 3D (Sześcian)</span><span class="ms-m-badge" style="--m-acc:#fbbf24;">6 kolorów</span></h4>
              <p>6 kolorowych ścianek połączonych prawdziwą topologią sześcianu. Liczby przy krawędziach zliczają też miny na sąsiedniej ściance, a zera rozlewają się przez krawędź. Obracasz przyciskami krawędziowymi, WASD lub klikając kolory u góry.</p>
            </div>
            <div class="ms-guide-item" style="border-color:rgba(249,115,22,0.45);">
              <h4><span>6. MECEPY SEKTOR</span><span class="ms-m-badge" style="--m-acc:#f97316;">4 trudności</span></h4>
              <p>Nieskończone fale sektorów. Odkrywanie czystych terenów daje punkty, za które kupujesz 12 jednorazowych gadżetów w Sklepie. W wyższych sektorach pojawiają się Ogniwa Energii i Wzmocnione Miny (liczone jako 2).</p>
            </div>
          </div>
        `;
      }

      if (tab === 'controls') {
        const gList = GADGET_CATALOG.map((g) => `
          <li><strong>${esc(g.name)} (${g.cost} pkt bazowo):</strong> ${esc(g.desc)}</li>
        `).join('');
        return `
          <ul class="ms-guide-list">
            <li><strong>PC:</strong> Lewy klik odkrywa pole. Prawy klik stawia flagę (kolejny prawy: znak ?, potem czysto). Kliknięcie odkrytej liczby z kompletem flag wokół wykonuje <strong>Chording</strong>. Zatrzymanie myszy na polu rysuje cienki, adaptacyjny kontur 3x3 dopasowany do granicy odkrytego i nieodkrytego terenu.</li>
            <li><strong>Telefon / Dotyk:</strong> przełączaj duży przycisk <em>Odkryj / Flaga</em> nad planszą albo przytrzymaj palec na polu (long-press), aby postawić flagę.</li>
            <li><strong>Kostka 3D:</strong> klawisze <strong>W / A / S / D</strong> lub strzałki obracają kostkę; pasek 6 kolorów u góry pozwala natychmiast przeskoczyć na dowolną ściankę.</li>
            <li><strong>Pomoc AI (klawisz H / żarówka):</strong> solver znajduje 100% pewny ruch i w trybie <em>Auto-ruch</em> sam go wykonuje (w Kostce 3D sam obróci sześcian na właściwy kolor).</li>
          </ul>
          <h4 style="margin:6px 0 0;font-size:0.84rem;color:#f97316;text-transform:uppercase;letter-spacing:0.08em;">Arsenał 12 gadżetów (MECEPY SEKTOR)</h4>
          <ul class="ms-guide-list">${gList}</ul>
        `;
      }

      return `
        <ul class="ms-guide-list">
          <li><strong>Podstawa (liczba = zakryte pola):</strong> jeśli na odkrytym polu stoi <code>2</code> i dotyka ono dokładnie 2 zakrytych pól, oba są na 100% minami — oflaguj je.</li>
          <li><strong>Chording (liczba = flagi):</strong> jeśli wokół liczby <code>2</code> stoją już 2 flagi, wszystkie pozostałe zakryte pola obok są bezpieczne. Kliknij bezpośrednio w cyfrę <code>2</code>, aby odsłonić je jednym ruchem.</li>
          <li><strong>Wzorzec 1-1 przy krawędzi:</strong> gdy przy samej ścianie leżą obok siebie dwie jedynki <code>1-1</code> z trzema zakrytymi polami, trzecie pole (dalej od ściany) jest zawsze bezpieczne.</li>
          <li><strong>Wzorzec 1-2-1 w linii:</strong> przy prostej krawędzi z zakrytymi polami nad ciągiem <code>1-2-1</code>, miny zawsze stoją nad obiema jedynkami, a pole nad dwójką jest bezpieczne.</li>
          <li><strong>Wzorzec 1-2-2-1 w linii:</strong> miny zawsze leżą nad dwiema środkowymi dwójkami, natomiast pola nad zewnętrznymi jedynkami są bezpieczne.</li>
          <li><strong>Czym jest 3BV i 3BV/s:</strong> turniejowy wskaźnik minimalnej liczby kliknięć potrzebnych do oczyszczenia planszy bez flag. Im wyższe <code>3BV/s</code>, tym szybciej myślisz i klikasz.</li>
        </ul>
      `;
    };

    const draw = () => {
      guideEl.innerHTML = `
        <div class="ms-guide-box">
          <div class="mg-modal-head">
            <div>
              <h2>Instrukcja — Saper Edycja Taktyczna</h2>
              <p class="mg-muted-sm">Wszystkie 6 trybów, obsługa Kostki 3D, sklep 12 gadżetów i wzorce logiczne.</p>
            </div>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" id="btnCloseMsGuide">Zamknij</button>
          </div>
          <div class="ms-guide-tabs">
            <button type="button" class="ms-guide-tab ${tab === 'modes' ? 'active' : ''}" data-mgtab="modes">Tryby (6)</button>
            <button type="button" class="ms-guide-tab ${tab === 'controls' ? 'active' : ''}" data-mgtab="controls">Sterowanie i 12 gadżetów</button>
            <button type="button" class="ms-guide-tab ${tab === 'patterns' ? 'active' : ''}" data-mgtab="patterns">Wzorce logiczne i 3BV</button>
          </div>
          <div>${renderBody()}</div>
        </div>
      `;
      guideEl.querySelectorAll('[data-mgtab]').forEach((b) => {
        b.addEventListener('click', () => {
          tab = b.dataset.mgtab;
          if (window.GameSound) window.GameSound.playTabSwitch();
          draw();
        });
      });
    };

    draw();
    guideEl.classList.add('open');
    if (window.GameSound) window.GameSound.playClick();
  }

  function closeGuideModal() {
    if (guideEl) guideEl.classList.remove('open');
  }

  window.MinesCore = Object.freeze({
    CUBE_FACES,
    CUBE_FACE_MAP,
    SECTOR_DIFFS,
    SECTOR_DIFF_MAP,
    GADGET_CATALOG,
    GADGET_MAP,
    MODES,
    MODE_MAP,
    esc,
    isReducedMotion,
    createRng,
    randomSeed,
    getDailySeed,
    getDailyLabel,
    loadMeta,
    saveMeta,
    getModeStats,
    recordModeResult,
    getGadgetPrice,
    renderIcon,
    renderModeArt,
    renderMiniCube,
    injectStyles,
    renderLauncher,
    openGuideModal,
    closeGuideModal
  });
})();
