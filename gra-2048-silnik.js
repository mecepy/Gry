/* ==========================================================================
   MECEPY GRY — 2048 Edycja Fuzji: Silnik Stołu, Palety, SVG, Sklep i UI
   Plik: gra-2048-silnik.js (Etap 1/4)
   Tryby: Akademia 2048, Klasyczny (3x3-6x6), Fibonacci, 2048 Hex (6 osi),
          Sześcian 3x3x3 (3 warstwy), MECEPY FUZJA (4 trudności + 10 gadżetów).
   Zero emoji · 100% SVG · Eksport globalny: window.Fusion2048Core
   ========================================================================== */
(function () {
  'use strict';

  const META_STORAGE_KEY = 'mecepy_2048_meta_v1';

  // 4 palety wizualne kafelków (kropki w pasku stołu)
  const PALETTES = Object.freeze([
    { id: 'neon',    label: 'Neon Cyber',         swatch: '#38bdf8' },
    { id: 'amber',   label: 'Bursztyn Klasyk',    swatch: '#f59e0b' },
    { id: 'thermal', label: 'Termowizja',         swatch: '#ec4899' },
    { id: 'mono',    label: 'Monochrom Taktyczny',swatch: '#94a3b8' }
  ]);

  // 4 poziomy trudności dla autorskiego trybu MECEPY FUZJA
  const FUSION_DIFFS = Object.freeze([
    {
      id: 'stable',
      label: 'Stabilny',
      rewardMult: 1.35,
      costMult: 0.85,
      goldChance: 0.14,
      iceChance: 0.04,
      overloadChance: 0.00,
      wildChance: 0.05,
      highSpawnChance: 0.08
    },
    {
      id: 'standard',
      label: 'Standard',
      rewardMult: 1.00,
      costMult: 1.00,
      goldChance: 0.12,
      iceChance: 0.08,
      overloadChance: 0.05,
      wildChance: 0.04,
      highSpawnChance: 0.12
    },
    {
      id: 'overload',
      label: 'Przeciążenie',
      rewardMult: 1.30,
      costMult: 0.94,
      goldChance: 0.14,
      iceChance: 0.11,
      overloadChance: 0.11,
      wildChance: 0.03,
      highSpawnChance: 0.18
    },
    {
      id: 'singularity',
      label: 'Osobliwość',
      rewardMult: 1.65,
      costMult: 0.96,
      goldChance: 0.16,
      iceChance: 0.14,
      overloadChance: 0.16,
      wildChance: 0.03,
      highSpawnChance: 0.25
    }
  ]);
  const FUSION_DIFF_MAP = new Map(FUSION_DIFFS.map((d) => [d.id, d]));

  // 10 jednorazowych gadżetów taktycznych do kupienia za kredyty fuzji
  const GADGET_CATALOG = Object.freeze([
    { id: 'hammer',  name: 'Młot',            cost: 120, target: 'cell',     desc: 'Usuwa dowolny wybrany kafelek albo rozbija nieruchomy Blok Gruzu.' },
    { id: 'swap',    name: 'Zamiana (Swap)',  cost: 140, target: 'twoCells', desc: 'Zamienia miejscami dwa wskazane kafelki (ratuje narożnik i łańcuch).' },
    { id: 'boost',   name: 'Podwojenie x2',   cost: 210, target: 'cell',     desc: 'Podwaja wartość wybranego kafelka (np. 128 w 256).' },
    { id: 'vacuum',  name: 'Odkurzacz 2/4',   cost: 160, target: 'none',     desc: 'Natychmiast czyści całą planszę z drobnych kafelków 2 i 4.' },
    { id: 'sort',    name: 'Sortownik Węża',  cost: 240, target: 'none',     desc: 'Układa wszystkie kafelki w idealny malejący łańcuch od lewego górnego rogu.' },
    { id: 'stasis',  name: 'Staza Spawnu',    cost: 130, target: 'none',     desc: 'Przez 3 kolejne ruchy na planszy nie pojawiają się nowe kafelki.' },
    { id: 'wild',    name: 'Joker WILD',      cost: 190, target: 'none',     desc: 'Zrzuca na wolne pole Dziki Kafelek łączący się z dowolną liczbą.' },
    { id: 'thermal', name: 'Impuls Cieplny',  cost: 110, target: 'none',     desc: 'Rozmraża wszystkie pola Lodu i resetuje liczniki Przeciążenia.' },
    { id: 'split',   name: 'Rozdzielacz',     cost: 135, target: 'cell',     desc: 'Dzieli kafelek (>=4) na dwie połowy, wykorzystując wolne sąsiednie pole.' },
    { id: 'rewind',  name: 'Cofnięcie 3',     cost: 150, target: 'none',     desc: 'Cofa 3 ostatnie ruchy naraz bez przerywania aktualnego Combo.' }
  ]);
  const GADGET_MAP = new Map(GADGET_CATALOG.map((g) => [g.id, g]));

  // Katalog 6 trybów gry
  const MODES = Object.freeze([
    {
      id: 'academy',
      name: 'Akademia 2048',
      badge: 'Nauka na żywo',
      accent: '#34d399',
      shortDesc: 'Interaktywny trening strategii mistrzowskiej: Zasada Narożnika, Łańcuch Węża oraz Ratunek z opresji.',
      options: [
        { id: 'corner', label: 'Narożnik' },
        { id: 'snake',  label: 'Wąż' },
        { id: 'rescue', label: 'Ratunek' }
      ],
      defaultOpt: 'corner'
    },
    {
      id: 'classic',
      name: 'Klasyczny',
      badge: 'Potęgi 2',
      accent: '#38bdf8',
      shortDesc: 'Płynne 2048 na planszach 3x3 do 6x6 z możliwością dalszej gry po 2048 (4096, 8192...) i Seedem.',
      options: [
        { id: 's3', label: '3x3' },
        { id: 's4', label: '4x4' },
        { id: 's5', label: '5x5' },
        { id: 's6', label: '6x6' }
      ],
      defaultOpt: 's4'
    },
    {
      id: 'fibonacci',
      name: 'Fibonacci',
      badge: '1+2=3 · 2+3=5',
      accent: '#a78bfa',
      shortDesc: 'Łącz sąsiednie liczby ciągu Fibonacciego (1+1=2, 1+2=3, 2+3=5...) aż do 2584 i wyżej.',
      options: [
        { id: 'f4', label: '4x4' },
        { id: 'f5', label: '5x5' }
      ],
      defaultOpt: 'f4'
    },
    {
      id: 'hex',
      name: '2048 Hex',
      badge: '6 kierunków',
      accent: '#2dd4bf',
      shortDesc: 'Plansza sześciokątna SVG z 6 osiami przesuwu — nowe kąty ataku, przyciski kierunkowe i 6-osiowy swipe.',
      options: [
        { id: 'small',  label: '19 pól' },
        { id: 'medium', label: '37 pól' }
      ],
      defaultOpt: 'small'
    },
    {
      id: 'cube',
      name: 'Sześcian 3x3x3',
      badge: '3 warstwy',
      accent: '#fbbf24',
      shortDesc: 'Trzy połączone warstwy 3x3 (Góra, Środek, Dół). Przesuwaj kafelki na płaszczyźnie i między warstwami.',
      options: [
        { id: 'std', label: 'Cel 1024' },
        { id: 'exp', label: 'Cel 2048' }
      ],
      defaultOpt: 'std'
    },
    {
      id: 'fusion',
      name: 'MECEPY FUZJA',
      badge: 'Tryb Autorski',
      accent: '#f97316',
      featured: true,
      shortDesc: '4 trudności, kafelki specjalne (Złote, Lód, Przeciążenie, WILD), combo fuzji i sklep 10 jednorazowych gadżetów.',
      options: FUSION_DIFFS.map((d) => ({ id: d.id, label: d.label })),
      defaultOpt: 'standard'
    }
  ]);
  const MODE_MAP = new Map(MODES.map((m) => [m.id, m]));

  // Mapowanie dowolnej wartości (potęgi 2 lub Fibonacciego) na poziom koloru 1..13
  const FIBO_LIST = Object.freeze([1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987, 1597, 2584, 4181, 6765, 10946]);

  function getTileTier(value, isFibonacci = false) {
    if (!value || value <= 0) return 0;
    if (isFibonacci) {
      const idx = FIBO_LIST.indexOf(value);
      if (idx >= 0) return Math.min(13, Math.max(1, Math.floor(idx * 0.72) + 1));
    }
    const p = Math.round(Math.log2(Math.max(1, value)));
    return Math.max(1, Math.min(13, p));
  }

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
  // 2. PAMIĘĆ USTAWIEŃ, STATYSTYK PER TRYB I POSTĘPU AKADEMII
  // =========================================================================
  function defaultMeta() {
    return {
      palette: 'neon',
      hintMode: 'auto', // 'auto' | 'highlight'
      academyGuard: true,
      academyDone: [],
      lastMode: 'classic',
      lastOptions: {
        academy: 'corner',
        classic: 's4',
        fibonacci: 'f4',
        hex: 'small',
        cube: 'std',
        fusion: 'standard'
      },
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
        if (PALETTES.some((p) => p.id === raw.palette)) base.palette = raw.palette;
        if (raw.hintMode === 'auto' || raw.hintMode === 'highlight') base.hintMode = raw.hintMode;
        if (typeof raw.academyGuard === 'boolean') base.academyGuard = raw.academyGuard;
        if (Array.isArray(raw.academyDone)) {
          base.academyDone = Array.from(new Set(raw.academyDone.map(String)));
        }
        if (MODE_MAP.has(raw.lastMode)) base.lastMode = raw.lastMode;
        if (raw.lastOptions && typeof raw.lastOptions === 'object') {
          base.lastOptions = Object.assign(base.lastOptions, raw.lastOptions);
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
        bestTile: 0
      };
    }
    return m.stats[modeId];
  }

  function recordModeResult(modeId, { won = false, score = 0, bestTile = 0 } = {}) {
    const st = getModeStats(modeId);
    st.played += 1;
    if (won) st.won += 1;
    if (score > st.bestScore) st.bestScore = Math.round(score);
    if (bestTile > st.bestTile) st.bestTile = Math.round(bestTile);
    saveMeta();
    return st;
  }

  function getCompletedLessons() {
    return new Set(loadMeta().academyDone || []);
  }

  function markLessonComplete(lessonId) {
    if (!lessonId) return false;
    const m = loadMeta();
    if (!Array.isArray(m.academyDone)) m.academyDone = [];
    if (m.academyDone.indexOf(lessonId) < 0) {
      m.academyDone.push(lessonId);
      saveMeta();
      return true;
    }
    return false;
  }

  function getGadgetPrice(gadgetId, diffId = 'standard') {
    const g = GADGET_MAP.get(gadgetId);
    if (!g) return 120;
    const diff = FUSION_DIFF_MAP.get(diffId) || FUSION_DIFFS[1];
    return Math.max(50, Math.round((g.cost * diff.costMult) / 5) * 5);
  }

  // =========================================================================
  // 3. WEKTOROWE IKONY SVG (100% SVG, ZERO EMOJI)
  // =========================================================================
  const SVG_ICONS = Object.freeze({
    hammer:  '<path d="M14.5 4.5l5 5-2.5 2.5-5-5 2.5-2.5Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><line x1="12" y1="9.5" x2="4.5" y2="19.5" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>',
    swap:    '<polyline points="17 3 21 7 17 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><line x1="3" y1="7" x2="21" y2="7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><polyline points="7 21 3 17 7 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><line x1="21" y1="17" x2="3" y2="17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    boost:   '<polygon points="13 2 4.5 13 11.5 13 10.5 22 19.5 11 12.5 11 13 2" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    vacuum:  '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="4 2.5"/><path d="M12 7v10M7 12h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>',
    sort:    '<path d="M4 6h14a2 2 0 0 1 0 4H6a2 2 0 0 0 0 4h14a2 2 0 0 1 0 4H5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><polyline points="8 15 5 18 8 21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    stasis:  '<circle cx="12" cy="12" r="8.5" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.8"/><rect x="9" y="8" width="2.2" height="8" rx="1" fill="currentColor"/><rect x="12.8" y="8" width="2.2" height="8" rx="1" fill="currentColor"/>',
    wild:    '<polygon points="12 2.5 14.9 8.6 21.5 9.5 16.7 14.1 17.9 20.8 12 17.6 6.1 20.8 7.3 14.1 2.5 9.5 9.1 8.6 12 2.5" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    thermal: '<circle cx="12" cy="12" r="4.2" fill="currentColor"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    split:   '<line x1="12" y1="4" x2="12" y2="20" stroke="currentColor" stroke-width="1.8" stroke-dasharray="2.5 2"/><polyline points="7 8 3 12 7 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><polyline points="17 8 21 12 17 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    rewind:  '<polyline points="9 14 4 9 9 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 20v-7a4 4 0 0 0-4-4H4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    ice:     '<line x1="12" y1="3" x2="12" y2="21" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><line x1="4.2" y1="7.5" x2="19.8" y2="16.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><line x1="19.8" y1="7.5" x2="4.2" y2="16.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    rubble:  '<polygon points="4 17 7 7 15 5 20 11 18 19 8 20" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><polyline points="7 7 12 12 18 11" fill="none" stroke="currentColor" stroke-width="1.5"/>',
    cap:     '<polygon points="12 4 22 9 12 14 2 9" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M6 11v5.2c0 1.4 2.7 2.8 6 2.8s6-1.4 6-2.8V11" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    coin:    '<circle cx="12" cy="12" r="8.5" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.9"/><polygon points="12 7 15 12 12 17 9 12" fill="currentColor"/>',
    up:      '<polyline points="18 15 12 9 6 15" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>',
    down:    '<polyline points="6 9 12 15 18 9" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>',
    left:    '<polyline points="15 18 9 12 15 6" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>',
    right:   '<polyline points="9 18 15 12 9 6" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>',
    layerUp: '<polygon points="12 4 20 8.5 12 13 4 8.5" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><polyline points="4 14 12 18.5 20 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    layerDn: '<polyline points="4 9 12 4.5 20 9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><polygon points="12 11 20 15.5 12 20 4 15.5" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>'
  });

  function renderIcon(name, size = 18, cls = '') {
    const inner = SVG_ICONS[name] || SVG_ICONS.coin;
    return `<svg class="${esc(cls)}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
  }

  // 6 wektorowych miniatur kart trybów (ViewBox 180x86)
  function renderModeArt(modeId, accent = '#38bdf8') {
    const acc = esc(accent);
    switch (modeId) {
      case 'academy':
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <rect x="26" y="8" width="128" height="70" rx="10" fill="rgba(14,22,38,0.92)" stroke="${acc}" stroke-opacity="0.55" stroke-width="1.4"/>
            <g transform="translate(38 16)">
              <rect x="0" y="0" width="24" height="24" rx="5" fill="${acc}" fill-opacity="0.26" stroke="${acc}" stroke-width="1.6"/>
              <text x="12" y="15.5" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="9.5" font-weight="800" fill="#ffffff">256</text>
              <rect x="28" y="0" width="24" height="24" rx="5" fill="#1e2d4a" stroke="rgba(255,255,255,0.16)"/>
              <text x="40" y="15.5" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="9.5" font-weight="800" fill="#bae6fd">128</text>
              <rect x="56" y="0" width="24" height="24" rx="5" fill="#18243d" stroke="rgba(255,255,255,0.12)"/>
              <text x="68" y="15.5" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="10" font-weight="800" fill="#94a3b8">64</text>
              <rect x="84" y="0" width="24" height="24" rx="5" fill="#131c30" stroke="rgba(255,255,255,0.1)"/>
              <text x="96" y="15.5" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="10" font-weight="800" fill="#64748b">32</text>
              <path d="M96 29v10H12" fill="none" stroke="${acc}" stroke-width="2" stroke-linecap="round" stroke-dasharray="4 3"/>
              <polyline points="17 34 11 39 17 44" fill="none" stroke="${acc}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </g>
          </svg>
        `;
      case 'classic':
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <rect x="52" y="6" width="76" height="74" rx="10" fill="#0d1526" stroke="rgba(255,255,255,0.16)" stroke-width="1.3"/>
            <rect x="58" y="12" width="30" height="30" rx="6" fill="${acc}" fill-opacity="0.28" stroke="${acc}" stroke-width="1.5"/>
            <text x="73" y="31" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="10.5" font-weight="800" fill="#ffffff">2048</text>
            <rect x="92" y="12" width="30" height="30" rx="6" fill="#1e2d49" stroke="rgba(255,255,255,0.14)"/>
            <text x="107" y="31" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="11" font-weight="800" fill="#7dd3fc">512</text>
            <rect x="58" y="45" width="30" height="30" rx="6" fill="#17233b" stroke="rgba(255,255,255,0.1)"/>
            <text x="73" y="64" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="11" font-weight="800" fill="#94a3b8">128</text>
            <rect x="92" y="45" width="30" height="30" rx="6" fill="#111a2e" stroke="rgba(255,255,255,0.08)"/>
            <text x="107" y="64" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="11" font-weight="800" fill="#64748b">64</text>
          </svg>
        `;
      case 'fibonacci':
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <rect x="20" y="12" width="140" height="62" rx="11" fill="rgba(16,20,38,0.92)" stroke="${acc}" stroke-opacity="0.5" stroke-width="1.4"/>
            <g font-family="Space Grotesk,sans-serif" font-weight="800" text-anchor="middle">
              <rect x="30" y="24" width="26" height="26" rx="6" fill="#1b2242" stroke="rgba(167,139,250,0.4)"/>
              <text x="43" y="41" font-size="11" fill="#ddd6fe">13</text>
              <text x="65" y="41" font-size="12" fill="${acc}">+</text>
              <rect x="74" y="24" width="26" height="26" rx="6" fill="#252152" stroke="rgba(167,139,250,0.6)"/>
              <text x="87" y="41" font-size="11" fill="#ede9fe">21</text>
              <text x="109" y="41" font-size="12" fill="${acc}">=</text>
              <rect x="118" y="24" width="32" height="26" rx="6" fill="${acc}" fill-opacity="0.28" stroke="${acc}" stroke-width="1.6"/>
              <text x="134" y="41" font-size="11.5" fill="#ffffff">34</text>
            </g>
            <text x="90" y="66" text-anchor="middle" font-family="Inter,sans-serif" font-size="8.2" font-weight="700" fill="#94a3b8">1 · 2 · 3 · 5 · 8 · 13 · 21 · 34</text>
          </svg>
        `;
      case 'hex':
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <g fill="#152339" stroke="rgba(255,255,255,0.16)" stroke-width="1.3">
              <polygon points="75,14 88,21.5 88,36.5 75,44 62,36.5 62,21.5"/>
              <polygon points="103,14 116,21.5 116,36.5 103,44 90,36.5 90,21.5" fill="#1d3545"/>
              <polygon points="61,38 74,45.5 74,60.5 61,68 48,60.5 48,45.5"/>
              <polygon points="89,38 102,45.5 102,60.5 89,68 76,60.5 76,45.5" fill="rgba(45,212,191,0.22)" stroke="${acc}" stroke-width="1.8"/>
              <polygon points="117,38 130,45.5 130,60.5 117,68 104,60.5 104,45.5"/>
            </g>
            <g font-family="Space Grotesk,sans-serif" font-weight="800" text-anchor="middle">
              <text x="103" y="33" font-size="10.5" fill="#99f6e4">16</text>
              <text x="89" y="57" font-size="10.5" fill="#ffffff">64</text>
              <text x="61" y="57" font-size="10.5" fill="#64748b">8</text>
            </g>
          </svg>
        `;
      case 'cube':
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <g transform="translate(90 44)">
              <polygon points="0,-34 38,-20 0,-6 -38,-20" fill="rgba(251,191,36,0.26)" stroke="${acc}" stroke-width="1.5"/>
              <polygon points="0,-14 38,0 0,14 -38,0" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" stroke-width="1.4"/>
              <polygon points="0,6 38,20 0,34 -38,20" fill="rgba(167,139,250,0.18)" stroke="#a78bfa" stroke-width="1.4"/>
            </g>
            <text x="150" y="34" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="9.5" font-weight="800" fill="${acc}">3×3×3</text>
            <text x="150" y="48" text-anchor="middle" font-family="Inter,sans-serif" font-size="8" font-weight="700" fill="#94a3b8">27 PÓL</text>
          </svg>
        `;
      case 'fusion':
      default:
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <rect x="18" y="10" width="144" height="66" rx="11" fill="rgba(18,22,38,0.94)" stroke="${acc}" stroke-width="1.7"/>
            <rect x="30" y="23" width="38" height="38" rx="8" fill="rgba(249,115,22,0.25)" stroke="${acc}" stroke-width="1.7"/>
            <text x="49" y="46" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="12" font-weight="800" fill="#ffffff">WILD</text>
            <text x="115" y="37" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="11.5" font-weight="800" fill="#f8fafc">FUZJA</text>
            <text x="115" y="53" text-anchor="middle" font-family="Inter,sans-serif" font-size="8.5" font-weight="700" fill="${acc}">10 GADŻETÓW</text>
          </svg>
        `;
    }
  }

  // =========================================================================
  // 4. STYLE CSS (4 PALETY, ANIMOWANA SIATKA 2D, HEX, SZEŚCIAN, SKLEP, MENTOR)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('mg2048Styles')) return;
    const style = document.createElement('style');
    style.id = 'mg2048Styles';
    style.textContent = `
      .f2-root {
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

        /* Domyślna paleta: Neon Cyber */
        --t1-bg: #17233a; --t1-fg: #cbd5e1; --t1-bd: rgba(148,163,184,0.28);
        --t2-bg: #1b2d4d; --t2-fg: #e2e8f0; --t2-bd: rgba(56,189,248,0.34);
        --t3-bg: #0f3b57; --t3-fg: #bae6fd; --t3-bd: rgba(56,189,248,0.58);
        --t4-bg: #0e4f63; --t4-fg: #a5f3fc; --t4-bd: rgba(34,211,238,0.68);
        --t5-bg: #0d5c52; --t5-fg: #a7f3d0; --t5-bd: rgba(52,211,153,0.72);
        --t6-bg: #166534; --t6-fg: #dcfce7; --t6-bd: rgba(74,222,128,0.75);
        --t7-bg: #3b2d7a; --t7-fg: #ede9fe; --t7-bd: rgba(167,139,250,0.75);
        --t8-bg: #6b21a8; --t8-fg: #f5d0fe; --t8-bd: rgba(192,132,252,0.8);
        --t9-bg: #9d174d; --t9-fg: #fce7f3; --t9-bd: rgba(244,114,182,0.82);
        --t10-bg: #c2410c; --t10-fg: #ffedd5; --t10-bd: rgba(251,146,60,0.9);
        --t11-bg: linear-gradient(145deg,#f59e0b,#ea580c); --t11-fg: #ffffff; --t11-bd: #fde047;
        --t12-bg: linear-gradient(145deg,#ec4899,#8b5cf6); --t12-fg: #ffffff; --t12-bd: #f5d0fe;
        --t13-bg: linear-gradient(145deg,#22d3ee,#f97316); --t13-fg: #ffffff; --t13-bd: #ffffff;
      }

      /* Paleta: Bursztyn Klasyk */
      .f2-root[data-palette="amber"] {
        --t1-bg: #29231d; --t1-fg: #e7dfd5; --t1-bd: rgba(231,223,213,0.22);
        --t2-bg: #3b3126; --t2-fg: #f5ebe0; --t2-bd: rgba(245,235,224,0.28);
        --t3-bg: #7c4a21; --t3-fg: #fff7ed; --t3-bd: rgba(251,146,60,0.45);
        --t4-bg: #9a4a18; --t4-fg: #fff7ed; --t4-bd: rgba(251,146,60,0.62);
        --t5-bg: #b8421b; --t5-fg: #ffffff; --t5-bd: rgba(248,113,113,0.62);
        --t6-bg: #c83328; --t6-fg: #ffffff; --t6-bd: rgba(252,165,165,0.65);
        --t7-bg: #b5861b; --t7-fg: #ffffff; --t7-bd: rgba(253,224,71,0.65);
        --t8-bg: #c99214; --t8-fg: #ffffff; --t8-bd: rgba(253,224,71,0.75);
        --t9-bg: #d99b0e; --t9-fg: #ffffff; --t9-bd: rgba(254,240,138,0.8);
        --t10-bg: #eab308; --t10-fg: #1c1917; --t10-bd: #fef08a;
        --t11-bg: linear-gradient(145deg,#fde047,#f59e0b); --t11-fg: #1c1917; --t11-bd: #ffffff;
        --t12-bg: linear-gradient(145deg,#fb923c,#dc2626); --t12-fg: #ffffff; --t12-bd: #fde047;
        --t13-bg: linear-gradient(145deg,#ffffff,#f59e0b); --t13-fg: #1c1917; --t13-bd: #ffffff;
      }

      /* Paleta: Termowizja */
      .f2-root[data-palette="thermal"] {
        --t1-bg: #151433; --t1-fg: #c7d2fe; --t1-bd: rgba(129,140,248,0.3);
        --t2-bg: #1e1b54; --t2-fg: #e0e7ff; --t2-bd: rgba(129,140,248,0.45);
        --t3-bg: #311d75; --t3-fg: #ede9fe; --t3-bd: rgba(167,139,250,0.55);
        --t4-bg: #581c87; --t4-fg: #f3e8ff; --t4-bd: rgba(192,132,252,0.65);
        --t5-bg: #86198f; --t5-fg: #fae8ff; --t5-bd: rgba(232,121,249,0.72);
        --t6-bg: #be185d; --t6-fg: #fce7f3; --t6-bd: rgba(244,114,182,0.75);
        --t7-bg: #dc2626; --t7-fg: #fee2e2; --t7-bd: rgba(248,113,113,0.8);
        --t8-bg: #ea580c; --t8-fg: #ffedd5; --t8-bd: rgba(251,146,60,0.85);
        --t9-bg: #f59e0b; --t9-fg: #1c1917; --t9-bd: #fde047;
        --t10-bg: #facc15; --t10-fg: #1c1917; --t10-bd: #fef9c3;
        --t11-bg: linear-gradient(145deg,#fef08a,#f97316); --t11-fg: #1c1917; --t11-bd: #ffffff;
        --t12-bg: linear-gradient(145deg,#ffffff,#f43f5e); --t12-fg: #111827; --t12-bd: #ffffff;
        --t13-bg: linear-gradient(145deg,#ffffff,#38bdf8); --t13-fg: #0f172a; --t13-bd: #ffffff;
      }

      /* Paleta: Monochrom Taktyczny */
      .f2-root[data-palette="mono"] {
        --t1-bg: #141923; --t1-fg: #94a3b8; --t1-bd: rgba(148,163,184,0.22);
        --t2-bg: #1d2432; --t2-fg: #cbd5e1; --t2-bd: rgba(148,163,184,0.3);
        --t3-bg: #273042; --t3-fg: #e2e8f0; --t3-bd: rgba(203,213,225,0.34);
        --t4-bg: #334155; --t4-fg: #f1f5f9; --t4-bd: rgba(203,213,225,0.42);
        --t5-bg: #475569; --t5-fg: #ffffff; --t5-bd: rgba(226,232,240,0.5);
        --t6-bg: #5a697f; --t6-fg: #ffffff; --t6-bd: rgba(241,245,249,0.56);
        --t7-bg: #6e7f98; --t7-fg: #ffffff; --t7-bd: rgba(248,250,252,0.62);
        --t8-bg: #94a3b8; --t8-fg: #0f172a; --t8-bd: #e2e8f0;
        --t9-bg: #cbd5e1; --t9-fg: #0f172a; --t9-bd: #ffffff;
        --t10-bg: #e2e8f0; --t10-fg: #0f172a; --t10-bd: #ffffff;
        --t11-bg: linear-gradient(145deg,#ffffff,#cbd5e1); --t11-fg: #0f172a; --t11-bd: var(--mg-accent,#f97316);
        --t12-bg: linear-gradient(145deg,#ffffff,#94a3b8); --t12-fg: #0f172a; --t12-bd: var(--mg-accent,#f97316);
        --t13-bg: linear-gradient(145deg,#ffffff,#f8fafc); --t13-fg: #0f172a; --t13-bd: var(--mg-accent,#f97316);
      }

      /* Pasek subbar */
      .f2-subbar { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
      .f2-subbar-group { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .f2-pill-tag {
        padding: 4px 9px; border-radius: 999px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.7rem; font-weight: 700; color: #cbd5e1;
        background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.12);
      }
      .f2-pal-dots {
        display: inline-flex; align-items: center; gap: 4px; padding: 3px 6px;
        border-radius: 999px; background: rgba(7, 10, 17, 0.65); border: 1px solid rgba(255, 255, 255, 0.12);
      }
      .f2-pal-dot {
        width: 16px; height: 16px; border-radius: 50%; border: 1.5px solid rgba(255, 255, 255, 0.25);
        cursor: pointer; padding: 0; transition: transform 0.16s ease, border-color 0.16s ease;
      }
      .f2-pal-dot:hover { transform: scale(1.16); }
      .f2-pal-dot.active { border-color: #ffffff; box-shadow: 0 0 0 2px var(--mg-accent, #f97316); }

      /* Ekran startowy (wybór 6 trybów) */
      .f2-launcher { width: 100%; display: flex; flex-direction: column; gap: 14px; }
      .f2-launcher-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
      .f2-launcher-title { margin: 2px 0 0; font-family: 'Space Grotesk', 'Inter', sans-serif; font-size: clamp(1.22rem, 2.2vw, 1.54rem); font-weight: 700; color: #f8fafc; }
      .f2-launcher-sub { margin: 3px 0 0; font-size: 0.8rem; color: #94a3b8; }

      .f2-resume-banner {
        display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
        padding: 12px 15px; border-radius: 14px;
        background: linear-gradient(125deg, rgba(52, 211, 153, 0.16), rgba(15, 23, 42, 0.85));
        border: 1px solid rgba(52, 211, 153, 0.44);
      }
      .f2-resume-banner strong { display: block; font-size: 0.9rem; color: #f8fafc; }
      .f2-resume-banner span { font-size: 0.76rem; color: #a7f3d0; }

      .f2-mode-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
      .f2-mode-card {
        --m-acc: #38bdf8;
        display: flex; flex-direction: column; gap: 9px; padding: 13px 14px; border-radius: 15px;
        background: linear-gradient(165deg, rgba(22, 31, 49, 0.92) 0%, rgba(11, 16, 28, 0.96) 100%);
        border: 1px solid rgba(255, 255, 255, 0.11);
        border-top: 3px solid var(--m-acc);
        color: #f3f5f9;
        transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, box-shadow 0.2s ease;
      }
      .f2-mode-card:hover {
        transform: translateY(-3px);
        border-color: color-mix(in srgb, var(--m-acc) 72%, #ffffff);
        box-shadow: 0 18px 34px -18px color-mix(in srgb, var(--m-acc) 62%, transparent);
      }
      .f2-mode-card.is-featured {
        background:
          radial-gradient(circle at 86% 14%, color-mix(in srgb, var(--m-acc) 22%, transparent), transparent 58%),
          linear-gradient(165deg, rgba(28, 34, 54, 0.96) 0%, rgba(11, 16, 28, 0.98) 100%);
        border-color: color-mix(in srgb, var(--m-acc) 48%, rgba(255, 255, 255, 0.16));
      }
      .f2-m-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
      .f2-m-badge {
        padding: 2px 8px; border-radius: 999px; font-size: 0.65rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em;
        color: var(--m-acc); background: color-mix(in srgb, var(--m-acc) 14%, transparent); border: 1px solid color-mix(in srgb, var(--m-acc) 42%, transparent);
      }
      .f2-m-stat { font-size: 0.69rem; font-weight: 700; color: #94a3b8; font-variant-numeric: tabular-nums; }
      .f2-m-art { height: 86px; border-radius: 10px; background: rgba(7, 10, 18, 0.8); border: 1px solid rgba(255, 255, 255, 0.06); display: grid; place-items: center; padding: 6px; }
      .f2-m-art svg { width: 100%; height: 100%; max-width: 175px; }
      .f2-m-name { font-family: 'Space Grotesk', 'Inter', sans-serif; font-size: 1rem; font-weight: 700; color: #f8fafc; }
      .f2-m-desc { font-size: 0.74rem; line-height: 1.42; color: #a7b1c4; min-height: 42px; }
      .f2-m-opts { display: flex; gap: 5px; flex-wrap: wrap; }
      .f2-m-opt {
        flex: 1 1 auto; min-width: 54px; padding: 5px 7px; border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.14); background: rgba(255, 255, 255, 0.04);
        color: #cbd5e1; font-family: inherit; font-size: 0.69rem; font-weight: 700; cursor: pointer;
      }
      .f2-m-opt:hover { border-color: rgba(255, 255, 255, 0.32); color: #ffffff; }
      .f2-m-opt.active { background: color-mix(in srgb, var(--m-acc) 22%, rgba(255, 255, 255, 0.06)); border-color: var(--m-acc); color: #ffffff; }
      .f2-m-actions { display: flex; gap: 6px; margin-top: auto; }
      .f2-m-actions .mg-btn { flex: 1; }

      /* Pasek HUD nad planszą */
      .f2-hud-bar {
        display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
        padding: 9px 13px; border-radius: 13px; background: rgba(7, 10, 18, 0.8);
        border: 1px solid rgba(255, 255, 255, 0.12);
      }
      .f2-hud-metrics { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
      .f2-hud-item { display: flex; flex-direction: column; line-height: 1.15; }
      .f2-hud-item span { font-size: 0.6rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #94a3b8; }
      .f2-hud-item strong { font-family: 'Space Grotesk', sans-serif; font-size: 0.98rem; font-weight: 700; color: #f8fafc; font-variant-numeric: tabular-nums; }

      /* === PLANSZA 2D (ANIMOWANA WARSTWA KAFELKÓW) === */
      .f2-stage-area {
        width: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center;
        gap: 12px; position: relative; touch-action: none;
      }
      .f2-board-shell {
        --f2-size: 4;
        --f2-cell: 84px;
        --f2-gap: 9px;
        --f2-pad: 10px;
        position: relative;
        width: calc(var(--f2-size) * var(--f2-cell) + (var(--f2-size) - 1) * var(--f2-gap) + var(--f2-pad) * 2);
        height: calc(var(--f2-size) * var(--f2-cell) + (var(--f2-size) - 1) * var(--f2-gap) + var(--f2-pad) * 2);
        padding: var(--f2-pad);
        border-radius: 16px;
        background: rgba(7, 10, 18, 0.88);
        border: 1.5px solid rgba(255, 255, 255, 0.14);
        box-shadow: 0 22px 46px -22px rgba(0, 0, 0, 0.96);
        touch-action: none;
      }
      .f2-cell-bg-grid {
        display: grid;
        grid-template-columns: repeat(var(--f2-size), var(--f2-cell));
        grid-template-rows: repeat(var(--f2-size), var(--f2-cell));
        gap: var(--f2-gap);
      }
      .f2-bg-slot {
        border-radius: 10px;
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.05);
      }
      .f2-tile-layer {
        position: absolute;
        inset: var(--f2-pad);
        pointer-events: none;
      }
      .f2-tile {
        position: absolute;
        left: 0;
        top: 0;
        width: var(--f2-cell);
        height: var(--f2-cell);
        border-radius: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: 'Space Grotesk', 'Inter', sans-serif;
        font-weight: 800;
        letter-spacing: -0.02em;
        background: var(--t1-bg);
        color: var(--t1-fg);
        border: 1.5px solid var(--t1-bd);
        box-shadow: 0 6px 16px -8px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(255, 255, 255, 0.16);
        pointer-events: auto;
        cursor: default;
        will-change: transform;
        transition: transform 0.135s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.15s ease, box-shadow 0.15s ease;
      }
      .f2-tile.is-clickable { cursor: pointer; }
      .f2-tile.is-clickable:hover { border-color: #ffffff; filter: brightness(1.12); z-index: 20; }
      .f2-tile.is-selected { border-color: #34d399 !important; box-shadow: 0 0 0 3px #34d399, 0 0 20px rgba(52,211,153,0.7) !important; z-index: 25; }

      .f2-tile[data-tier="1"]  { background: var(--t1-bg);  color: var(--t1-fg);  border-color: var(--t1-bd); }
      .f2-tile[data-tier="2"]  { background: var(--t2-bg);  color: var(--t2-fg);  border-color: var(--t2-bd); }
      .f2-tile[data-tier="3"]  { background: var(--t3-bg);  color: var(--t3-fg);  border-color: var(--t3-bd); }
      .f2-tile[data-tier="4"]  { background: var(--t4-bg);  color: var(--t4-fg);  border-color: var(--t4-bd); }
      .f2-tile[data-tier="5"]  { background: var(--t5-bg);  color: var(--t5-fg);  border-color: var(--t5-bd); }
      .f2-tile[data-tier="6"]  { background: var(--t6-bg);  color: var(--t6-fg);  border-color: var(--t6-bd); }
      .f2-tile[data-tier="7"]  { background: var(--t7-bg);  color: var(--t7-fg);  border-color: var(--t7-bd); }
      .f2-tile[data-tier="8"]  { background: var(--t8-bg);  color: var(--t8-fg);  border-color: var(--t8-bd); }
      .f2-tile[data-tier="9"]  { background: var(--t9-bg);  color: var(--t9-fg);  border-color: var(--t9-bd); }
      .f2-tile[data-tier="10"] { background: var(--t10-bg); color: var(--t10-fg); border-color: var(--t10-bd); }
      .f2-tile[data-tier="11"] { background: var(--t11-bg); color: var(--t11-fg); border-color: var(--t11-bd); box-shadow: 0 0 22px -6px rgba(251,191,36,0.75); }
      .f2-tile[data-tier="12"] { background: var(--t12-bg); color: var(--t12-fg); border-color: var(--t12-bd); box-shadow: 0 0 24px -5px rgba(236,72,153,0.75); }
      .f2-tile[data-tier="13"] { background: var(--t13-bg); color: var(--t13-fg); border-color: var(--t13-bd); box-shadow: 0 0 28px -4px rgba(34,211,238,0.85); }

      /* Kafelki specjalne w MECEPY FUZJA */
      .f2-tile.is-gold {
        border: 2px solid #fbbf24 !important;
        box-shadow: 0 0 18px -4px rgba(251, 191, 36, 0.85), inset 0 0 12px rgba(251, 191, 36, 0.25);
      }
      .f2-tile.is-ice {
        border: 2px solid #7dd3fc !important;
        box-shadow: inset 0 0 14px rgba(125, 211, 252, 0.45), 0 0 14px -4px rgba(56, 189, 248, 0.7);
      }
      .f2-tile.is-overload {
        border: 2px solid #f43f5e !important;
        box-shadow: 0 0 18px -4px rgba(244, 63, 94, 0.85);
      }
      .f2-tile.is-rubble {
        background: repeating-linear-gradient(135deg, #27272a 0 6px, #18181b 6px 12px) !important;
        color: #71717a !important;
        border: 2px solid #52525b !important;
      }
      .f2-tile.is-wild {
        background: linear-gradient(135deg, #f97316 0%, #eab308 35%, #22c55e 68%, #38bdf8 100%) !important;
        color: #070a10 !important;
        border: 2px solid #ffffff !important;
        box-shadow: 0 0 22px -4px rgba(251, 191, 36, 0.9);
      }

      .f2-tile-badge {
        position: absolute;
        right: 4px;
        top: 4px;
        padding: 1px 5px;
        border-radius: 5px;
        font-size: 0.58rem;
        font-weight: 900;
        line-height: 1.2;
        letter-spacing: 0.03em;
        pointer-events: none;
      }
      .f2-badge-gold { background: #fbbf24; color: #0f172a; }
      .f2-badge-ice  { background: #0284c7; color: #ffffff; display: inline-flex; align-items: center; gap: 2px; }
      .f2-badge-over { background: #e11d48; color: #ffffff; }

      .f2-tile-inner {
        display: flex; align-items: center; justify-content: center; width: 100%; height: 100%;
      }
      .f2-tile.is-new .f2-tile-inner    { animation: f2Spawn 0.18s cubic-bezier(0.34, 1.56, 0.64, 1) both; }
      .f2-tile.is-merged .f2-tile-inner { animation: f2Merge 0.22s cubic-bezier(0.34, 1.56, 0.64, 1) both; }

      /* === PLANSZA HEX SVG (6 KIERUNKÓW) === */
      .f2-hex-wrap { display: flex; flex-direction: column; align-items: center; gap: 10px; width: 100%; }
      .f2-hex-svg { display: block; max-width: 100%; height: auto; overflow: visible; touch-action: none; }
      .f2-hex-cell { stroke-width: 1.8; transition: fill 0.14s ease, stroke 0.14s ease; }
      .f2-hex-txt { font-family: 'Space Grotesk', sans-serif; font-weight: 800; pointer-events: none; user-select: none; }

      .f2-dir-pad {
        display: flex; align-items: center; justify-content: center; gap: 6px; flex-wrap: wrap;
      }
      .f2-dir-btn {
        display: inline-flex; align-items: center; gap: 5px; padding: 7px 11px; border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.16); background: rgba(255, 255, 255, 0.05);
        color: #e2e8f0; font-family: inherit; font-size: 0.74rem; font-weight: 700; cursor: pointer;
        transition: all 0.14s ease;
      }
      .f2-dir-btn:hover { border-color: var(--mg-accent, #f97316); color: #ffffff; background: rgba(255,255,255,0.1); }
      .f2-dir-btn.is-hint-dir {
        background: rgba(52, 211, 153, 0.22) !important;
        border-color: #34d399 !important;
        color: #ffffff !important;
        box-shadow: 0 0 18px rgba(52, 211, 153, 0.7);
      }

      /* === SZEŚCIAN 3x3x3 (3 POŁĄCZONE WARSTWY) === */
      .f2-cube-layers {
        display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; width: 100%; max-width: 780px;
      }
      .f2-layer-card {
        display: flex; flex-direction: column; align-items: center; gap: 8px;
        padding: 10px; border-radius: 14px; background: rgba(7, 10, 18, 0.82);
        border: 1.5px solid rgba(255, 255, 255, 0.12);
      }
      .f2-layer-head {
        width: 100%; display: flex; align-items: center; justify-content: space-between;
        font-size: 0.72rem; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase;
      }
      .f2-layer-grid {
        display: grid; grid-template-columns: repeat(3, var(--lc, 58px)); grid-template-rows: repeat(3, var(--lc, 58px)); gap: 6px;
      }
      .f2-layer-cell {
        position: relative; border-radius: 8px; display: grid; place-items: center;
        font-family: 'Space Grotesk', sans-serif; font-weight: 800; font-size: 0.96rem;
        background: rgba(255, 255, 255, 0.04); border: 1.5px solid rgba(255, 255, 255, 0.07); color: #64748b;
      }
      .f2-layer-cell.has-val { box-shadow: 0 5px 12px -6px rgba(0,0,0,0.85); }
      .f2-layer-cell[data-tier="1"]  { background: var(--t1-bg);  color: var(--t1-fg);  border-color: var(--t1-bd); }
      .f2-layer-cell[data-tier="2"]  { background: var(--t2-bg);  color: var(--t2-fg);  border-color: var(--t2-bd); }
      .f2-layer-cell[data-tier="3"]  { background: var(--t3-bg);  color: var(--t3-fg);  border-color: var(--t3-bd); }
      .f2-layer-cell[data-tier="4"]  { background: var(--t4-bg);  color: var(--t4-fg);  border-color: var(--t4-bd); }
      .f2-layer-cell[data-tier="5"]  { background: var(--t5-bg);  color: var(--t5-fg);  border-color: var(--t5-bd); }
      .f2-layer-cell[data-tier="6"]  { background: var(--t6-bg);  color: var(--t6-fg);  border-color: var(--t6-bd); }
      .f2-layer-cell[data-tier="7"]  { background: var(--t7-bg);  color: var(--t7-fg);  border-color: var(--t7-bd); }
      .f2-layer-cell[data-tier="8"]  { background: var(--t8-bg);  color: var(--t8-fg);  border-color: var(--t8-bd); }
      .f2-layer-cell[data-tier="9"]  { background: var(--t9-bg);  color: var(--t9-fg);  border-color: var(--t9-bd); }
      .f2-layer-cell[data-tier="10"] { background: var(--t10-bg); color: var(--t10-fg); border-color: var(--t10-bd); }
      .f2-layer-cell[data-tier="11"] { background: var(--t11-bg); color: var(--t11-fg); border-color: var(--t11-bd); }
      .f2-layer-cell[data-tier="12"] { background: var(--t12-bg); color: var(--t12-fg); border-color: var(--t12-bd); }
      .f2-layer-cell[data-tier="13"] { background: var(--t13-bg); color: var(--t13-fg); border-color: var(--t13-bd); }

      /* Baner podpowiedzi kierunku AI */
      .f2-hint-banner {
        display: flex; align-items: center; justify-content: center; gap: 10px; flex-wrap: wrap;
        padding: 8px 13px; border-radius: 11px; background: rgba(16, 48, 38, 0.86);
        border: 1px solid rgba(52, 211, 153, 0.52); font-size: 0.78rem; font-weight: 700; color: #a7f3d0;
      }

      /* Panel mentora Akademii 2048 + Wskaźnik zdrowia planszy */
      .f2-mentor-panel {
        display: flex; flex-direction: column; gap: 10px; padding: 13px 15px; border-radius: 14px;
        background: linear-gradient(135deg, rgba(16, 48, 38, 0.86), rgba(11, 18, 32, 0.94));
        border: 1px solid rgba(52, 211, 153, 0.48);
      }
      .f2-mentor-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
      .f2-mentor-title { display: inline-flex; align-items: center; gap: 8px; font-family: 'Space Grotesk', sans-serif; font-size: 0.95rem; font-weight: 700; color: #6ee7b7; }
      .f2-mentor-body { font-size: 0.82rem; line-height: 1.5; color: #e2e8f0; }
      .f2-health-bar {
        display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
        padding: 7px 10px; border-radius: 9px; background: rgba(7, 10, 18, 0.62);
        border: 1px solid rgba(255, 255, 255, 0.1); font-size: 0.74rem; color: #bae6fd;
      }
      .f2-mentor-actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }

      /* Sklep i ekwipunek gadżetów MECEPY FUZJA */
      .f2-fusion-dock {
        display: flex; flex-direction: column; gap: 9px; padding: 11px 13px; border-radius: 14px;
        background: rgba(7, 10, 18, 0.84); border: 1px solid color-mix(in srgb, var(--mg-accent, #f97316) 42%, rgba(255, 255, 255, 0.12));
      }
      .f2-fusion-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
      .f2-wallet-pill {
        display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 999px;
        background: rgba(251, 191, 36, 0.16); border: 1px solid rgba(251, 191, 36, 0.5);
        color: #fde68a; font-family: 'Space Grotesk', sans-serif; font-size: 0.82rem; font-weight: 800; font-variant-numeric: tabular-nums;
      }
      .f2-buff-chip {
        padding: 3px 8px; border-radius: 999px; font-size: 0.68rem; font-weight: 800;
        background: rgba(56, 189, 248, 0.16); border: 1px solid rgba(56, 189, 248, 0.45); color: #bae6fd;
      }
      .f2-inv-row { display: flex; gap: 6px; flex-wrap: wrap; }
      .f2-inv-btn {
        display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 9px;
        background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.18);
        color: #f8fafc; font-family: inherit; font-size: 0.74rem; font-weight: 700; cursor: pointer;
      }
      .f2-inv-btn:hover { border-color: var(--mg-accent, #f97316); }
      .f2-inv-btn.is-armed { background: var(--mg-accent, #f97316); color: #070a10; border-color: #ffffff; }
      .f2-inv-qty { padding: 1px 6px; border-radius: 999px; background: rgba(0, 0, 0, 0.32); font-size: 0.68rem; }

      .f2-shop-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 7px; }
      .f2-shop-card {
        display: flex; flex-direction: column; gap: 5px; padding: 8px 9px; border-radius: 10px;
        background: rgba(16, 23, 38, 0.9); border: 1px solid rgba(255, 255, 255, 0.1); color: #e2e8f0;
      }
      .f2-shop-top { display: flex; align-items: center; justify-content: space-between; gap: 4px; font-size: 0.72rem; font-weight: 800; color: #f8fafc; }
      .f2-shop-name { display: inline-flex; align-items: center; gap: 5px; color: var(--mg-accent, #f97316); }
      .f2-shop-desc { font-size: 0.67rem; line-height: 1.35; color: #94a3b8; flex: 1; }
      .f2-shop-buy {
        width: 100%; padding: 5px 8px; border-radius: 7px; border: 1px solid rgba(251, 191, 36, 0.45);
        background: rgba(251, 191, 36, 0.14); color: #fde68a; font-family: inherit; font-size: 0.7rem; font-weight: 800; cursor: pointer;
      }
      .f2-shop-buy:hover:not(:disabled) { background: rgba(251, 191, 36, 0.28); color: #ffffff; }
      .f2-shop-buy:disabled { opacity: 0.42; cursor: not-allowed; border-color: rgba(255, 255, 255, 0.1); color: #64748b; }

      /* Modal Instrukcji (3 zakładki) */
      .f2-guide-backdrop {
        position: fixed; inset: 0; z-index: 720; background: rgba(4, 6, 11, 0.86); backdrop-filter: blur(12px);
        display: none; align-items: center; justify-content: center; padding: 16px;
      }
      .f2-guide-backdrop.open { display: flex; }
      .f2-guide-box {
        width: min(820px, 100%); max-height: 88vh; overflow-y: auto;
        background: var(--mg-surface-solid, #111726); border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 20px; padding: 20px; display: flex; flex-direction: column; gap: 14px; color: var(--mg-text, #f3f5f9);
      }
      .f2-guide-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
      .f2-guide-tab {
        padding: 7px 13px; border-radius: 10px; border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(255, 255, 255, 0.04); color: #a8b2c6; font-family: inherit; font-size: 0.78rem; font-weight: 700; cursor: pointer;
      }
      .f2-guide-tab.active { background: color-mix(in srgb, var(--mg-accent, #f97316) 20%, transparent); border-color: var(--mg-accent, #f97316); color: #ffffff; }
      .f2-guide-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .f2-guide-item { padding: 12px; border-radius: 12px; background: rgba(7, 10, 18, 0.72); border: 1px solid rgba(255, 255, 255, 0.09); display: flex; flex-direction: column; gap: 5px; }
      .f2-guide-item h4 { margin: 0; font-size: 0.86rem; color: #f8fafc; display: flex; align-items: center; justify-content: space-between; gap: 6px; }
      .f2-guide-item p { margin: 0; font-size: 0.76rem; line-height: 1.5; color: #a8b2c6; }
      .f2-guide-list { margin: 0; padding-left: 18px; font-size: 0.79rem; line-height: 1.55; color: #cbd5e1; display: flex; flex-direction: column; gap: 6px; }

      @keyframes f2Spawn { from { transform: scale(0.35); opacity: 0; } to { transform: scale(1); opacity: 1; } }
      @keyframes f2Merge { 0% { transform: scale(0.92); } 45% { transform: scale(1.16); } 100% { transform: scale(1); } }

      @media (max-width: 1080px) {
        .f2-mode-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .f2-shop-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      }
      @media (max-width: 720px) {
        .f2-root { padding: 10px 8px; }
        .f2-mode-grid, .f2-guide-grid, .f2-cube-layers { grid-template-columns: minmax(0, 1fr); }
        .f2-shop-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 5. EKRAN WYBORU 6 TRYBÓW 2048
  // =========================================================================
  function renderLauncher(container, { savedSession, onStart, onResume, onOpenGuide }) {
    const meta = loadMeta();
    const dailyLabel = getDailyLabel();
    const doneLessons = getCompletedLessons();

    let resumeHtml = '';
    if (savedSession && savedSession.data && MODE_MAP.has(savedSession.data.mode)) {
      const mMeta = MODE_MAP.get(savedSession.data.mode);
      resumeHtml = `
        <div class="f2-resume-banner">
          <div>
            <strong>Zapisana partia: ${esc(mMeta.name)}</strong>
            <span>${esc(savedSession.summary || `Wynik: ${savedSession.score} · Ruchy: ${savedSession.moves}`)}</span>
          </div>
          <button type="button" class="mg-btn mg-btn-primary mg-btn-sm" id="btnF2Resume">Kontynuuj partię</button>
        </div>
      `;
    }

    const cardsHtml = MODES.map((m) => {
      const st = getModeStats(m.id);
      const picked = meta.lastOptions[m.id] || m.defaultOpt;
      let statText = 'Brak partii';
      if (m.id === 'academy') {
        statText = `Lekcje: ${doneLessons.size} / 3`;
      } else if (st.bestTile > 0) {
        statText = `Max: ${st.bestTile} · Rekord: ${st.bestScore}`;
      } else if (st.played > 0) {
        statText = `Partie: ${st.played}`;
      }

      const optsHtml = `<div class="f2-m-opts">${m.options.map((o) => {
        const isDoneOpt = m.id === 'academy' && doneLessons.has(o.id);
        return `
          <button type="button" class="f2-m-opt ${picked === o.id ? 'active' : ''}" data-f2-opt="${esc(m.id)}" data-f2-val="${esc(o.id)}">
            ${esc(o.label)}${isDoneOpt ? ' · OK' : ''}
          </button>
        `;
      }).join('')}</div>`;

      return `
        <article class="f2-mode-card ${m.featured ? 'is-featured' : ''}" style="--m-acc:${esc(m.accent)};">
          <div class="f2-m-top">
            <span class="f2-m-badge">${esc(m.badge)}</span>
            <span class="f2-m-stat">${esc(statText)}</span>
          </div>
          <div class="f2-m-art">${renderModeArt(m.id, m.accent)}</div>
          <div class="f2-m-name">${esc(m.name)}</div>
          <div class="f2-m-desc">${esc(m.shortDesc)}</div>
          ${optsHtml}
          <div class="f2-m-actions">
            <button type="button" class="mg-btn mg-btn-primary mg-btn-sm" data-f2-start="${esc(m.id)}">${m.id === 'academy' ? 'Rozpocznij lekcję' : 'Graj'}</button>
            ${m.id === 'academy' ? '' : `<button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" data-f2-daily="${esc(m.id)}" title="Plansza Dnia (${esc(dailyLabel)})">Dnia</button>`}
          </div>
        </article>
      `;
    }).join('');

    container.innerHTML = `
      <div class="f2-launcher">
        <div class="f2-launcher-head">
          <div>
            <span class="mg-eyebrow">6 trybów · Akademia · Fibonacci · Hex · 3x3x3 · 10 Gadżetów</span>
            <h3 class="f2-launcher-title">2048 — Edycja Fuzji</h3>
            <p class="f2-launcher-sub">Opanuj strategię węża w Akademii, sprawdź Fibonacciego, planszę Hex, Sześcian 3x3x3 lub MECEPY FUZJA. Plansza Dnia: ${esc(dailyLabel)}.</p>
          </div>
          <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" id="btnF2GuideOpen">Instrukcja, strategia i gadżety</button>
        </div>

        ${resumeHtml}

        <div class="f2-mode-grid">${cardsHtml}</div>
      </div>
    `;

    const resBtn = container.querySelector('#btnF2Resume');
    if (resBtn && typeof onResume === 'function') resBtn.addEventListener('click', onResume);

    const gBtn = container.querySelector('#btnF2GuideOpen');
    if (gBtn && typeof onOpenGuide === 'function') gBtn.addEventListener('click', () => onOpenGuide('modes'));

    container.addEventListener('click', (e) => {
      const optBtn = e.target.closest('[data-f2-opt]');
      if (optBtn) {
        const mid = optBtn.dataset.f2Opt;
        const val = optBtn.dataset.f2Val;
        meta.lastOptions[mid] = val;
        saveMeta();
        if (window.GameSound) window.GameSound.playClick();
        container.querySelectorAll(`[data-f2-opt="${mid}"]`).forEach((b) => {
          b.classList.toggle('active', b.dataset.f2Val === val);
        });
        return;
      }

      const startBtn = e.target.closest('[data-f2-start]');
      if (startBtn && typeof onStart === 'function') {
        const mid = startBtn.dataset.f2Start;
        const opt = meta.lastOptions[mid] || (MODE_MAP.get(mid) && MODE_MAP.get(mid).defaultOpt);
        meta.lastMode = mid;
        saveMeta();
        onStart({ mode: mid, option: opt, seed: randomSeed(), daily: false });
        return;
      }

      const dailyBtn = e.target.closest('[data-f2-daily]');
      if (dailyBtn && typeof onStart === 'function') {
        const mid = dailyBtn.dataset.f2Daily;
        const opt = meta.lastOptions[mid] || (MODE_MAP.get(mid) && MODE_MAP.get(mid).defaultOpt);
        meta.lastMode = mid;
        saveMeta();
        onStart({ mode: mid, option: opt, seed: getDailySeed(mid), daily: true });
      }
    });
  }

  // =========================================================================
  // 6. MODAL PEŁNEJ INSTRUKCJI (3 ZAKŁADKI)
  // =========================================================================
  let guideEl = null;

  function openGuideModal(initialTab = 'modes') {
    if (!guideEl) {
      guideEl = document.createElement('div');
      guideEl.className = 'f2-guide-backdrop';
      guideEl.setAttribute('role', 'dialog');
      guideEl.setAttribute('aria-modal', 'true');
      guideEl.setAttribute('aria-label', 'Instrukcja gry 2048');
      document.body.appendChild(guideEl);
      guideEl.addEventListener('click', (e) => {
        if (e.target === guideEl || e.target.closest('#btnCloseF2Guide')) closeGuideModal();
      });
    }

    let tab = initialTab;

    const renderBody = () => {
      if (tab === 'modes') {
        return `
          <div class="f2-guide-grid">
            <div class="f2-guide-item">
              <h4><span>1. Akademia 2048</span><span class="f2-m-badge" style="--m-acc:#34d399;">3 lekcje</span></h4>
              <p>Uczy prawdziwych technik mistrzowskich na żywo: trzymania największego kafelka w rogu, budowania malejącego łańcucha węża oraz ratowania zablokowanej linii.</p>
            </div>
            <div class="f2-guide-item">
              <h4><span>2. Klasyczny</span><span class="f2-m-badge" style="--m-acc:#38bdf8;">3x3 · 4x4 · 5x5 · 6x6</span></h4>
              <p>Klasyczne 2048 z płynną animacją kafelków. Po osiągnięciu 2048 możesz kliknąć kontynuację i polować na 4096, 8192 oraz wyższe potęgi.</p>
            </div>
            <div class="f2-guide-item">
              <h4><span>3. Fibonacci</span><span class="f2-m-badge" style="--m-acc:#a78bfa;">1+2=3 · 2+3=5</span></h4>
              <p>Łączą się dwie jedynki (1+1=2) oraz dowolne dwie sąsiednie liczby z ciągu Fibonacciego (1+2=3, 2+3=5, 3+5=8...). Cel zwycięstwa to 2584.</p>
            </div>
            <div class="f2-guide-item">
              <h4><span>4. 2048 Hex</span><span class="f2-m-badge" style="--m-acc:#2dd4bf;">6 osi</span></h4>
              <p>Siatka sześciokątów z 6 kierunkami ruchu: Lewo, Prawo, Góra-Lewo, Góra-Prawo, Dół-Lewo i Dół-Prawo. Sterujesz klawiszami Q/E/A/D/Z/C, przyciskami lub 6-kierunkowym swipe.</p>
            </div>
            <div class="f2-guide-item">
              <h4><span>5. Sześcian 3x3x3</span><span class="f2-m-badge" style="--m-acc:#fbbf24;">3 warstwy</span></h4>
              <p>Trzy połączone warstwy 3x3 (Góra, Środek, Dół). Strzałki/WASD przesuwają kafelki równocześnie na wszystkich 3 warstwach, a klawisze Q/E (lub przyciski warstw) przesuwają kafelki w głąb i w górę między warstwami.</p>
            </div>
            <div class="f2-guide-item" style="border-color:rgba(249,115,22,0.45);">
              <h4><span>6. MECEPY FUZJA</span><span class="f2-m-badge" style="--m-acc:#f97316;">10 gadżetów</span></h4>
              <p>Autorski tryb z 4 poziomami trudności, kafelkami specjalnymi (Złote x2, Lód, Przeciążenie, WILD) oraz ekonomią kredytów za multi-fuzje i combo na jednorazowe gadżety.</p>
            </div>
          </div>
        `;
      }

      if (tab === 'controls') {
        const gList = GADGET_CATALOG.map((g) => `
          <li><strong>${esc(g.name)} (${g.cost} pkt bazowo):</strong> ${esc(g.desc)}</li>
        `).join('');
        return `
          <ul class="f2-guide-list">
            <li><strong>Tryby 2D (Klasyczny, Fibonacci, Akademia, Fuzja):</strong> Strzałki lub W/A/S/D, gesty swipe na planszy albo ekranowy D-Pad.</li>
            <li><strong>2048 Hex (6 kierunków):</strong> Klawisze <strong>Q / E</strong> (góra-lewo / góra-prawo), <strong>A / D</strong> (lewo / prawo), <strong>Z / C</strong> (dół-lewo / dół-prawo), przyciski pod planszą lub swipe pod kątem.</li>
            <li><strong>Sześcian 3x3x3:</strong> Strzałki / WASD przesuwają w poziomie i pionie na wszystkich warstwach, a <strong>Q</strong> (W górę warstw) i <strong>E</strong> (W głąb warstw) łączą kafelki między warstwami.</li>
            <li><strong>Pomoc AI (H) i Cofnij (Ctrl+Z):</strong> Solver AI ocenia wszystkie kierunki pod kątem narożnika, monotoniczności i wolnych pól. W trybie Auto-ruch sam wykonuje najlepszy ruch.</li>
          </ul>
          <h4 style="margin:6px 0 0;font-size:0.84rem;color:#f97316;text-transform:uppercase;letter-spacing:0.08em;">Sklep 10 gadżetów (MECEPY FUZJA)</h4>
          <ul class="f2-guide-list">${gList}</ul>
        `;
      }

      return `
        <ul class="f2-guide-list">
          <li><strong>Zasada Narożnika:</strong> wybierz jeden róg (np. lewy górny) i trzymaj tam zawsze największą liczbę. Nie wysuwaj jej bez absolutnej konieczności.</li>
          <li><strong>Zakazany Kierunek:</strong> jeśli Twój król siedzi w lewym górnym rogu, graj głównie w <strong>Górę</strong> i w <strong>Lewo</strong> (czasem w Prawo), a kierunku <strong>Dół</strong> używaj tylko w ostateczności, gdy pierwsza linia jest pełna.</li>
          <li><strong>Łańcuch Węża:</strong> buduj malejącą kolejkę w pierwszym rzędzie (np. <code>512 - 256 - 128 - 64</code>), a potem zawracaj w drugim rzędzie (<code>32 - 16 - 8 - 4</code>). Jedno połączenie uruchomi wtedy całą lawinę.</li>
          <li><strong>Blokada Ściany (Wall Lock):</strong> trzymaj górny rząd w pełni zapełniony czterema różnymi liczbami — dzięki temu ruch w Prawo nigdy nie wyciągnie największego kafelka z narożnika.</li>
          <li><strong>MECEPY FUZJA:</strong> pilnuj liczników Przeciążenia (czerwona obwódka), bo po wyzerowaniu zamieniają się w stały Blok Gruzu, który usunie już tylko Młot.</li>
        </ul>
      `;
    };

    const draw = () => {
      guideEl.innerHTML = `
        <div class="f2-guide-box">
          <div class="mg-modal-head">
            <div>
              <h2>Instrukcja — 2048 Edycja Fuzji</h2>
              <p class="mg-muted-sm">Wszystkie 6 trybów, obsługa Hex i Sześcianu 3x3x3, 10 gadżetów oraz strategia mistrzowska.</p>
            </div>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" id="btnCloseF2Guide">Zamknij</button>
          </div>
          <div class="f2-guide-tabs">
            <button type="button" class="f2-guide-tab ${tab === 'modes' ? 'active' : ''}" data-f2tab="modes">Tryby (6)</button>
            <button type="button" class="f2-guide-tab ${tab === 'controls' ? 'active' : ''}" data-f2tab="controls">Sterowanie i 10 gadżetów</button>
            <button type="button" class="f2-guide-tab ${tab === 'strategy' ? 'active' : ''}" data-f2tab="strategy">Strategia 2048</button>
          </div>
          <div>${renderBody()}</div>
        </div>
      `;
      guideEl.querySelectorAll('[data-f2tab]').forEach((b) => {
        b.addEventListener('click', () => {
          tab = b.dataset.f2tab;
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

  window.Fusion2048Core = Object.freeze({
    PALETTES,
    FUSION_DIFFS,
    FUSION_DIFF_MAP,
    GADGET_CATALOG,
    GADGET_MAP,
    MODES,
    MODE_MAP,
    FIBO_LIST,
    getTileTier,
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
    getCompletedLessons,
    markLessonComplete,
    getGadgetPrice,
    renderIcon,
    renderModeArt,
    injectStyles,
    renderLauncher,
    openGuideModal,
    closeGuideModal
  });
})();
