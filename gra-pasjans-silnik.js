/* ==========================================================================
   MECEPY GRY — Pasjans Kolekcja 6 w 1: Wspólny Silnik Stołu, Akademii i UI
   Plik: gra-pasjans-silnik.js (Etap 2/4 aktualizacji Pasjansa)
   Moduły: Style stołu (4 sukna) i panelu mentora, RNG z Seed + Rozdanie Dnia,
   Statystyki per tryb + postęp Akademii, Wektorowe miniatury 6 wariantów,
   Ekran wyboru trybu z panelem Akademii, Pełna Instrukcja (3 zakładki),
   Drag & Drop (PC + dotyk), Animacja lotu karty i Fontanna Kart.
   Zero emoji · 100% SVG · Eksport globalny: window.SolitaireCore
   ========================================================================== */
(function () {
  'use strict';

  const META_STORAGE_KEY = 'mecepy_pasjans_meta_v1';

  const FELT_THEMES = Object.freeze([
    { id: 'obsidian', label: 'Obsidian', swatch: '#141c2f' },
    { id: 'green',    label: 'Zieleń',   swatch: '#114431' },
    { id: 'navy',     label: 'Granat',   swatch: '#10294a' },
    { id: 'bordeaux', label: 'Bordo',    swatch: '#491426' }
  ]);

  // Katalog wszystkich 6 wariantów (w tym autorski MECEPY INFINITE)
  const VARIANTS = Object.freeze([
    {
      id: 'klondike',
      name: 'Klondike',
      badge: 'Klasyk',
      accent: '#fb7185',
      shortDesc: 'Najbardziej znany pasjans z 7 kolumnami, 4 stosami bazowymi i dobieraniem ze stosu rezerwowego.',
      options: [
        { id: 'draw1', label: '1 karta' },
        { id: 'draw3', label: '3 karty' }
      ],
      defaultOpt: 'draw1'
    },
    {
      id: 'spider',
      name: 'Pająk (Spider)',
      badge: '104 karty',
      accent: '#38bdf8',
      shortDesc: 'Dwie pełne talie, 10 kolumn i budowanie ciągów od Króla do Asa w jednym kolorze.',
      options: [
        { id: 'suits1', label: '1 kolor' },
        { id: 'suits2', label: '2 kolory' },
        { id: 'suits4', label: '4 kolory' }
      ],
      defaultOpt: 'suits1'
    },
    {
      id: 'freecell',
      name: 'FreeCell',
      badge: 'Strategia',
      accent: '#34d399',
      shortDesc: 'Wszystkie 52 karty odkryte od startu, 4 wolne komórki pomocnicze i automatyczne przenoszenie ciągów.',
      options: [
        { id: 'classic', label: 'Klasyczny' }
      ],
      defaultOpt: 'classic'
    },
    {
      id: 'tripeaks',
      name: 'TriPeaks',
      badge: 'Szybki',
      accent: '#fbbf24',
      shortDesc: 'Zdejmuj karty z trzech szczytów o 1 oczko wyższe lub niższe od stosu i buduj serie combo.',
      options: [
        { id: 'classic', label: '3 szczyty' }
      ],
      defaultOpt: 'classic'
    },
    {
      id: 'pyramid',
      name: 'Piramida',
      badge: 'Suma 13',
      accent: '#a78bfa',
      shortDesc: 'Łącz odsłonięte pary kart o sumie 13 (Król schodzi sam), aby rozebrać całą piramidę.',
      options: [
        { id: 'classic', label: '28 kart' }
      ],
      defaultOpt: 'classic'
    },
    {
      id: 'infinite',
      name: 'MECEPY INFINITE',
      badge: 'Tryb Autorski',
      accent: '#f97316',
      featured: true,
      shortDesc: 'Nieskończone fale stołów z mnożnikiem combo, Złotymi Kartami, Dziką Kartą WILD i przenoszeniem zapasu.',
      options: [
        { id: 'standard', label: 'Nieskończony' },
        { id: 'turbo',    label: 'Mistrzowski' }
      ],
      defaultOpt: 'standard'
    }
  ]);

  const VARIANT_MAP = new Map(VARIANTS.map((v) => [v.id, v]));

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
  // 1. DETERMINISTYCZNY GENERATOR ROZDAŃ (SEED + ROZDANIE DNIA)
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

  function getDailySeed(variantId = 'klondike') {
    const d = new Date();
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const day = d.getDate();
    let hash = (y * 10000 + m * 100 + day) >>> 0;
    const str = String(variantId || 'klondike');
    for (let i = 0; i < str.length; i++) {
      hash = ((hash * 31) + str.charCodeAt(i)) >>> 0;
    }
    return 10000 + (hash % 899999);
  }

  function getDailyLabel() {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
  }

  function seededShuffle(list, seed) {
    const rng = createRng(seed);
    const arr = Array.isArray(list) ? list.slice() : [];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  // =========================================================================
  // 2. PAMIĘĆ USTAWIEŃ, STATYSTYK PER WARIANT I POSTĘPU AKADEMII
  // =========================================================================
  function defaultMeta() {
    return {
      felt: 'obsidian',
      hintMode: 'auto', // 'auto' (karta przeskakuje sama) | 'highlight' (tylko podświetla)
      academyGuard: true,
      academyDone: [],
      lastVariant: 'klondike',
      lastOptions: {
        klondike: 'draw1',
        spider: 'suits1',
        freecell: 'classic',
        tripeaks: 'classic',
        pyramid: 'classic',
        infinite: 'standard'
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
        if (FELT_THEMES.some((f) => f.id === raw.felt)) base.felt = raw.felt;
        if (raw.hintMode === 'auto' || raw.hintMode === 'highlight') base.hintMode = raw.hintMode;
        if (typeof raw.academyGuard === 'boolean') base.academyGuard = raw.academyGuard;
        if (Array.isArray(raw.academyDone)) {
          base.academyDone = Array.from(new Set(raw.academyDone.map(String)));
        }
        if (VARIANT_MAP.has(raw.lastVariant)) base.lastVariant = raw.lastVariant;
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

  function getVariantStats(variantId) {
    const m = loadMeta();
    if (!m.stats[variantId]) {
      m.stats[variantId] = {
        played: 0,
        won: 0,
        bestScore: 0,
        bestTime: null,
        bestWave: 0,
        bestCombo: 0
      };
    }
    return m.stats[variantId];
  }

  function recordVariantResult(variantId, { won = false, score = 0, timeSec = 0, wave = 0, maxCombo = 0 } = {}) {
    const st = getVariantStats(variantId);
    st.played += 1;
    if (won) {
      st.won += 1;
      if (timeSec > 0 && (st.bestTime === null || timeSec < st.bestTime)) {
        st.bestTime = Math.round(timeSec);
      }
    }
    if (score > st.bestScore) st.bestScore = Math.round(score);
    if (wave > st.bestWave) st.bestWave = Math.round(wave);
    if (maxCombo > st.bestCombo) st.bestCombo = Math.round(maxCombo);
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

  // =========================================================================
  // 3. STYLE CSS STOŁU KARCIANEGO, AKADEMII, EKRANU WYBORU I INSTRUKCJI
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('mgSolitaireStyles')) return;
    const style = document.createElement('style');
    style.id = 'mgSolitaireStyles';
    style.textContent = `
      /* === KONTENER GŁÓWNY STOŁU PASJANSA === */
      .sol-root {
        --sol-felt-bg: radial-gradient(ellipse 85% 70% at 50% 10%, rgba(28, 39, 64, 0.92), rgba(9, 13, 23, 0.98));
        --sol-felt-line: rgba(255, 255, 255, 0.08);
        --card-w: 84px;
        --card-h: 118px;
        --card-r: 9px;
        --col-gap: 10px;
        width: 100%;
        min-height: min(66vh, 630px);
        border-radius: 16px;
        background: var(--sol-felt-bg);
        border: 1px solid var(--sol-felt-line);
        padding: 14px;
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 12px;
        overflow: hidden;
        user-select: none;
        -webkit-user-select: none;
        box-shadow: inset 0 1px 0 rgba(255,255,255,0.06);
      }
      .sol-root[data-felt="green"] {
        --sol-felt-bg: radial-gradient(ellipse 85% 75% at 50% 12%, #14533a 0%, #0a2c1f 70%, #071f16 100%);
        --sol-felt-line: rgba(110, 231, 183, 0.18);
      }
      .sol-root[data-felt="navy"] {
        --sol-felt-bg: radial-gradient(ellipse 85% 75% at 50% 12%, #133560 0%, #0a1b36 72%, #071224 100%);
        --sol-felt-line: rgba(125, 211, 252, 0.18);
      }
      .sol-root[data-felt="bordeaux"] {
        --sol-felt-bg: radial-gradient(ellipse 85% 75% at 50% 12%, #5c1931 0%, #2e0c18 72%, #1d070f 100%);
        --sol-felt-line: rgba(251, 113, 133, 0.18);
      }

      /* === PASEK SUBBAR STOŁU === */
      .sol-subbar {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      .sol-subbar-group {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .sol-seed-pill {
        padding: 4px 9px;
        border-radius: 999px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.7rem;
        font-weight: 700;
        color: var(--mg-text-secondary, #a8b2c6);
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.12);
      }
      .sol-felt-dots {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 6px;
        border-radius: 999px;
        background: rgba(7, 10, 17, 0.65);
        border: 1px solid rgba(255, 255, 255, 0.12);
      }
      .sol-felt-dot {
        width: 16px;
        height: 16px;
        border-radius: 50%;
        border: 1.5px solid rgba(255, 255, 255, 0.25);
        cursor: pointer;
        padding: 0;
        transition: transform 0.16s ease, border-color 0.16s ease;
      }
      .sol-felt-dot:hover { transform: scale(1.16); }
      .sol-felt-dot.active { border-color: #ffffff; box-shadow: 0 0 0 2px var(--mg-accent, #f97316); }

      /* === EKRAN WYBORU 6 WARIANTÓW + KARTA AKADEMII === */
      .sol-launcher {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding: 6px 2px;
      }
      .sol-launcher-head {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
      }
      .sol-launcher-title {
        margin: 2px 0 0;
        font-family: 'Space Grotesk', 'Inter', sans-serif;
        font-size: clamp(1.22rem, 2.2vw, 1.54rem);
        font-weight: 700;
        color: #f8fafc;
      }
      .sol-launcher-sub {
        margin: 3px 0 0;
        font-size: 0.8rem;
        color: #94a3b8;
      }

      .sol-resume-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        padding: 12px 15px;
        border-radius: 14px;
        background: linear-gradient(125deg, rgba(52, 211, 153, 0.16), rgba(15, 23, 42, 0.82));
        border: 1px solid rgba(52, 211, 153, 0.44);
      }
      .sol-resume-info strong { display: block; font-size: 0.9rem; color: #f8fafc; }
      .sol-resume-info span { font-size: 0.76rem; color: #a7f3d0; }

      /* Karta startowa Akademii Pasjansa na ekranie wyboru */
      .sol-academy-card {
        display: flex;
        flex-direction: column;
        gap: 11px;
        padding: 14px 16px;
        border-radius: 15px;
        background:
          radial-gradient(ellipse 60% 100% at 90% 15%, rgba(52, 211, 153, 0.16), transparent 65%),
          linear-gradient(155deg, rgba(16, 44, 38, 0.78) 0%, rgba(11, 17, 30, 0.95) 100%);
        border: 1px solid rgba(52, 211, 153, 0.42);
        border-left: 4px solid #34d399;
      }
      .sol-academy-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
      }
      .sol-academy-title {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-family: 'Space Grotesk', 'Inter', sans-serif;
        font-size: 1.02rem;
        font-weight: 700;
        color: #f8fafc;
      }
      .sol-academy-title svg { color: #34d399; flex-shrink: 0; }
      .sol-academy-sub {
        margin: 2px 0 0;
        font-size: 0.76rem;
        color: #a7f3d0;
      }
      .sol-ac-bar {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .sol-ac-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 5px 10px;
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(7, 10, 18, 0.62);
        color: #cbd5e1;
        font-family: inherit;
        font-size: 0.72rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .sol-ac-pill:hover { border-color: #34d399; color: #ffffff; }
      .sol-ac-pill.active {
        background: rgba(52, 211, 153, 0.22);
        border-color: #34d399;
        color: #ffffff;
      }
      .sol-ac-pill.is-done {
        border-color: rgba(52, 211, 153, 0.45);
      }

      /* Panel mentora pod stołem (Akademia na żywo) */
      .sol-mentor-panel {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 13px 15px;
        border-radius: 14px;
        background: linear-gradient(135deg, rgba(16, 48, 38, 0.88), rgba(11, 18, 32, 0.95));
        border: 1px solid rgba(52, 211, 153, 0.48);
        position: relative;
        z-index: 4;
      }
      .sol-mentor-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
      }
      .sol-mentor-title {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-family: 'Space Grotesk', sans-serif;
        font-size: 0.95rem;
        font-weight: 700;
        color: #6ee7b7;
      }
      .sol-mentor-body {
        font-size: 0.82rem;
        line-height: 1.5;
        color: #e2e8f0;
      }
      .sol-mentor-inspect {
        padding: 7px 10px;
        border-radius: 9px;
        background: rgba(7, 10, 18, 0.62);
        border: 1px solid rgba(255, 255, 255, 0.1);
        font-size: 0.75rem;
        color: #bae6fd;
      }
      .sol-mentor-actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }

      .sol-variant-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 12px;
      }
      .sol-variant-card {
        --v-acc: #f97316;
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 13px 14px;
        border-radius: 15px;
        background: linear-gradient(165deg, rgba(22, 31, 49, 0.92) 0%, rgba(11, 16, 28, 0.96) 100%);
        border: 1px solid rgba(255, 255, 255, 0.11);
        border-top: 3px solid var(--v-acc);
        color: #f3f5f9;
        transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, box-shadow 0.2s ease;
      }
      .sol-variant-card:hover {
        transform: translateY(-3px);
        border-color: color-mix(in srgb, var(--v-acc) 75%, #ffffff);
        box-shadow: 0 18px 34px -18px color-mix(in srgb, var(--v-acc) 65%, transparent);
      }
      .sol-variant-card.is-featured {
        background:
          radial-gradient(circle at 85% 15%, color-mix(in srgb, var(--v-acc) 22%, transparent), transparent 58%),
          linear-gradient(165deg, rgba(28, 34, 54, 0.96) 0%, rgba(11, 16, 28, 0.98) 100%);
        border-color: color-mix(in srgb, var(--v-acc) 45%, rgba(255, 255, 255, 0.16));
      }
      .sol-v-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
      .sol-v-badge {
        padding: 2px 8px;
        border-radius: 999px;
        font-size: 0.65rem;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: var(--v-acc);
        background: color-mix(in srgb, var(--v-acc) 14%, transparent);
        border: 1px solid color-mix(in srgb, var(--v-acc) 42%, transparent);
      }
      .sol-v-stat { font-size: 0.69rem; font-weight: 700; color: #94a3b8; font-variant-numeric: tabular-nums; }
      .sol-v-art {
        height: 86px;
        border-radius: 10px;
        background: rgba(7, 10, 18, 0.78);
        border: 1px solid rgba(255, 255, 255, 0.06);
        display: grid;
        place-items: center;
        padding: 6px;
      }
      .sol-v-art svg { width: 100%; height: 100%; max-width: 170px; }
      .sol-v-name { font-family: 'Space Grotesk', 'Inter', sans-serif; font-size: 1rem; font-weight: 700; color: #f8fafc; }
      .sol-v-desc { font-size: 0.74rem; line-height: 1.42; color: #a7b1c4; min-height: 42px; }
      .sol-v-opts { display: flex; gap: 5px; flex-wrap: wrap; }
      .sol-v-opt {
        flex: 1;
        min-width: 64px;
        padding: 5px 8px;
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(255, 255, 255, 0.04);
        color: #cbd5e1;
        font-family: inherit;
        font-size: 0.71rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .sol-v-opt:hover { border-color: rgba(255, 255, 255, 0.3); color: #ffffff; }
      .sol-v-opt.active {
        background: color-mix(in srgb, var(--v-acc) 22%, rgba(255, 255, 255, 0.06));
        border-color: var(--v-acc);
        color: #ffffff;
      }
      .sol-v-actions { display: flex; gap: 6px; margin-top: auto; }
      .sol-v-actions .mg-btn { flex: 1; }

      /* === KARTY I SLOTY NA STOLE === */
      .sol-table {
        width: 100%;
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 14px;
        position: relative;
        z-index: 2;
      }
      .sol-top-row {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--col-gap);
        width: 100%;
      }
      .sol-pile-group {
        display: flex;
        align-items: flex-start;
        gap: var(--col-gap);
      }
      .sol-tableau-row {
        display: grid;
        gap: var(--col-gap);
        width: 100%;
        flex: 1;
        align-items: start;
      }
      .sol-tableau-row.cols-7  { grid-template-columns: repeat(7, minmax(0, 1fr)); }
      .sol-tableau-row.cols-8  { grid-template-columns: repeat(8, minmax(0, 1fr)); }
      .sol-tableau-row.cols-10 { grid-template-columns: repeat(10, minmax(0, 1fr)); }

      .sol-slot {
        position: relative;
        width: var(--card-w);
        height: var(--card-h);
        border-radius: var(--card-r);
        border: 1.5px dashed rgba(255, 255, 255, 0.22);
        background: rgba(0, 0, 0, 0.22);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        transition: border-color 0.16s ease, background 0.16s ease, box-shadow 0.16s ease;
      }
      .sol-slot.is-clickable { cursor: pointer; }
      .sol-slot.is-clickable:hover { border-color: rgba(255, 255, 255, 0.45); background: rgba(255, 255, 255, 0.05); }
      .sol-slot.is-hint-pulse {
        border-color: #34d399 !important;
        box-shadow: 0 0 0 3px #34d399, 0 0 22px rgba(52, 211, 153, 0.75) !important;
      }
      .sol-slot-mark {
        color: rgba(255, 255, 255, 0.24);
        font-family: 'Space Grotesk', sans-serif;
        font-size: 0.92rem;
        font-weight: 800;
        letter-spacing: 0.04em;
        pointer-events: none;
        display: grid;
        place-items: center;
      }
      .sol-col {
        position: relative;
        width: 100%;
        min-height: calc(var(--card-h) + 180px);
        display: flex;
        justify-content: center;
      }
      .sol-col-inner {
        position: relative;
        width: var(--card-w);
        min-height: var(--card-h);
      }

      /* Karta fizyczna na stole */
      .sol-card {
        position: absolute;
        left: 0;
        top: 0;
        width: var(--card-w);
        height: var(--card-h);
        border-radius: var(--card-r);
        background: linear-gradient(168deg, #ffffff 0%, #eef2f6 100%);
        border: 1.5px solid rgba(15, 23, 42, 0.26);
        box-shadow: 0 4px 12px -4px rgba(0, 0, 0, 0.65), 0 1px 0 rgba(255, 255, 255, 0.8) inset;
        color: #0f172a;
        cursor: grab;
        overflow: hidden;
        touch-action: none;
        transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.14s ease, border-color 0.14s ease, opacity 0.14s ease;
      }
      .sol-card.is-red { color: #dc2626; }
      .sol-card.is-back {
        background:
          repeating-linear-gradient(45deg, color-mix(in srgb, var(--mg-accent, #f97316) 22%, transparent) 0 6px, transparent 6px 12px),
          linear-gradient(145deg, #17233d 0%, #0b1120 100%);
        border: 1.8px solid color-mix(in srgb, var(--mg-accent, #f97316) 58%, rgba(255, 255, 255, 0.24));
        cursor: default;
      }
      .sol-card.is-locked { cursor: default; filter: brightness(0.84); }
      .sol-card.is-gold {
        background: linear-gradient(162deg, #fffbeb 0%, #fef3c7 58%, #fde68a 100%);
        border: 2px solid #f59e0b;
        box-shadow: 0 0 18px -4px rgba(251, 191, 36, 0.85), 0 6px 14px -6px rgba(0, 0, 0, 0.75);
      }
      .sol-card.is-selected {
        border-color: var(--mg-accent, #f97316);
        box-shadow: 0 0 0 2.5px var(--mg-accent, #f97316), 0 12px 24px -8px rgba(0, 0, 0, 0.9);
        transform: translateY(-4px);
      }
      .sol-card.is-hint-pulse {
        border-color: #34d399 !important;
        box-shadow: 0 0 0 3px #34d399, 0 0 24px rgba(52, 211, 153, 0.85) !important;
        z-index: 400 !important;
        animation: solHintPulse 0.65s ease-in-out infinite;
      }
      .sol-card.is-dragging-src { opacity: 0.18; pointer-events: none; }

      .sol-drop-valid {
        border-color: rgba(52, 211, 153, 0.65) !important;
        box-shadow: inset 0 0 0 2px rgba(52, 211, 153, 0.32);
      }
      .sol-drop-over {
        border-color: #34d399 !important;
        background: rgba(52, 211, 153, 0.16) !important;
        box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.65) !important;
      }

      /* Pływający duch Drag & Drop i lot karty */
      .sol-drag-ghost {
        position: fixed;
        left: 0;
        top: 0;
        z-index: 1200;
        pointer-events: none;
        will-change: transform;
      }
      .sol-drag-ghost .sol-card {
        box-shadow: 0 18px 34px -8px rgba(0, 0, 0, 0.92);
        cursor: grabbing;
      }
      .sol-flying-card {
        position: fixed;
        z-index: 1300;
        pointer-events: none;
        will-change: transform;
        transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
      }

      /* Pasek statusu dolny na stole (Auto-Ukończenie, Combo, Infinite HUD, Martwy Punkt) */
      .sol-action-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        padding: 9px 13px;
        border-radius: 12px;
        background: rgba(7, 10, 18, 0.84);
        border: 1px solid rgba(255, 255, 255, 0.14);
        backdrop-filter: blur(10px);
      }
      .sol-action-banner.is-ok { border-color: rgba(52, 211, 153, 0.55); background: rgba(16, 46, 36, 0.88); }
      .sol-action-banner.is-warn { border-color: rgba(251, 191, 36, 0.55); background: rgba(46, 32, 12, 0.88); }

      /* Specjalny HUD dla trybu MECEPY INFINITE oraz TriPeaks/Piramidy */
      .sol-inf-hud {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        padding: 10px 14px;
        border-radius: 13px;
        background: rgba(7, 10, 18, 0.76);
        border: 1px solid color-mix(in srgb, var(--mg-accent, #f97316) 36%, rgba(255, 255, 255, 0.12));
      }
      .sol-inf-stats { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
      .sol-inf-chip {
        display: flex;
        flex-direction: column;
        line-height: 1.15;
      }
      .sol-inf-chip span { font-size: 0.6rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #94a3b8; }
      .sol-inf-chip strong { font-family: 'Space Grotesk', sans-serif; font-size: 0.98rem; font-weight: 700; color: #f8fafc; font-variant-numeric: tabular-nums; }
      .sol-combo-bar {
        width: 112px;
        height: 6px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.1);
        overflow: hidden;
        margin-top: 3px;
      }
      .sol-combo-fill {
        height: 100%;
        border-radius: 999px;
        background: linear-gradient(90deg, var(--mg-accent, #f97316), #fbbf24);
        transition: width 0.2s ease;
      }

      /* Plansza pozycjonowana absolutnie dla TriPeaks, Piramidy i MECEPY INFINITE */
      .sol-free-board {
        position: relative;
        width: 100%;
        min-height: 300px;
        margin: 0 auto;
      }
      .sol-dock-bottom {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 16px;
        flex-wrap: wrap;
        padding-top: 6px;
      }
      .sol-stock-badge {
        position: absolute;
        right: -7px;
        bottom: -7px;
        min-width: 24px;
        height: 24px;
        padding: 0 6px;
        border-radius: 999px;
        background: var(--mg-accent, #f97316);
        color: #070a10;
        font-size: 0.72rem;
        font-weight: 800;
        display: grid;
        place-items: center;
        box-shadow: 0 4px 10px rgba(0, 0, 0, 0.7);
        z-index: 20;
        pointer-events: none;
      }

      /* Canvas fontanny kart po wygranej */
      .sol-fountain-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        z-index: 15;
        pointer-events: none;
      }

      /* === MODAL PEŁNEJ INSTRUKCJI OBSŁUGI PASJANSA === */
      .sol-guide-backdrop {
        position: fixed;
        inset: 0;
        z-index: 700;
        background: rgba(4, 6, 11, 0.86);
        backdrop-filter: blur(12px);
        display: none;
        align-items: center;
        justify-content: center;
        padding: 16px;
      }
      .sol-guide-backdrop.open { display: flex; }
      .sol-guide-box {
        width: min(780px, 100%);
        max-height: 88vh;
        overflow-y: auto;
        background: var(--mg-surface-solid, #111726);
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 20px;
        padding: 20px;
        display: flex;
        flex-direction: column;
        gap: 14px;
        color: var(--mg-text, #f3f5f9);
        box-shadow: 0 32px 72px -18px rgba(0, 0, 0, 0.96);
      }
      .sol-guide-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
      .sol-guide-tab {
        padding: 7px 13px;
        border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(255, 255, 255, 0.04);
        color: #a8b2c6;
        font-family: inherit;
        font-size: 0.78rem;
        font-weight: 700;
        cursor: pointer;
      }
      .sol-guide-tab.active {
        background: color-mix(in srgb, var(--mg-accent, #f97316) 20%, transparent);
        border-color: var(--mg-accent, #f97316);
        color: #ffffff;
      }
      .sol-guide-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .sol-guide-item {
        padding: 12px 13px;
        border-radius: 12px;
        background: rgba(7, 10, 18, 0.72);
        border: 1px solid rgba(255, 255, 255, 0.09);
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .sol-guide-item h4 { margin: 0; font-size: 0.88rem; color: #f8fafc; display: flex; align-items: center; justify-content: space-between; gap: 6px; }
      .sol-guide-item p { margin: 0; font-size: 0.77rem; line-height: 1.5; color: #a8b2c6; }
      .sol-guide-list { margin: 0; padding-left: 18px; font-size: 0.79rem; line-height: 1.55; color: #cbd5e1; display: flex; flex-direction: column; gap: 6px; }

      @keyframes solHintPulse {
        0%, 100% { transform: translateY(0) scale(1); }
        50% { transform: translateY(-4px) scale(1.03); }
      }

      /* Responsywność stołu i kart */
      @media (max-width: 1080px) {
        .sol-variant-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @media (max-width: 720px) {
        .sol-root { padding: 10px 8px; --col-gap: 5px; }
        .sol-variant-grid { grid-template-columns: minmax(0, 1fr); }
        .sol-guide-grid { grid-template-columns: minmax(0, 1fr); }
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 4. WEKTOROWE MINIATURY 6 WARIANTÓW (ZERO EMOJI)
  // =========================================================================
  function renderVariantArt(variantId, accent = '#f97316') {
    const acc = esc(accent);
    switch (variantId) {
      case 'klondike':
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <g fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.22)" stroke-width="1.2">
              <rect x="8" y="6" width="22" height="30" rx="4" fill="#182540" stroke="${acc}"/>
              <rect x="78" y="6" width="20" height="28" rx="4"/><rect x="102" y="6" width="20" height="28" rx="4"/>
              <rect x="126" y="6" width="20" height="28" rx="4"/><rect x="150" y="6" width="20" height="28" rx="4"/>
            </g>
            <g>
              <rect x="12" y="44" width="20" height="28" rx="3.5" fill="#f8fafc"/>
              <rect x="38" y="44" width="20" height="28" rx="3.5" fill="#17233d" stroke="rgba(255,255,255,0.2)"/>
              <rect x="38" y="51" width="20" height="28" rx="3.5" fill="#f8fafc"/>
              <rect x="64" y="44" width="20" height="28" rx="3.5" fill="#17233d" stroke="rgba(255,255,255,0.2)"/>
              <rect x="64" y="51" width="20" height="28" rx="3.5" fill="#ffffff" stroke="${acc}" stroke-width="1.4"/>
              <rect x="90" y="44" width="20" height="28" rx="3.5" fill="#17233d"/>
              <rect x="90" y="52" width="20" height="28" rx="3.5" fill="#f8fafc"/>
              <rect x="116" y="44" width="20" height="28" rx="3.5" fill="#f8fafc"/>
              <rect x="142" y="44" width="20" height="28" rx="3.5" fill="#17233d"/>
              <rect x="142" y="52" width="20" height="28" rx="3.5" fill="#f8fafc"/>
            </g>
          </svg>
        `;

      case 'spider':
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <g>
              ${[10, 26, 42, 58, 74, 90, 106, 122, 138, 154].map((x, i) => `
                <rect x="${x}" y="12" width="14" height="22" rx="2.5" fill="#16223b" stroke="rgba(255,255,255,0.18)"/>
                <rect x="${x}" y="20" width="14" height="22" rx="2.5" fill="#1b2947" stroke="rgba(255,255,255,0.18)"/>
                <rect x="${x}" y="${28 + (i % 3) * 7}" width="14" height="24" rx="2.5" fill="${i === 4 || i === 5 ? '#ffffff' : '#e2e8f0'}" stroke="${i === 4 || i === 5 ? acc : 'rgba(15,23,42,0.25)'}" stroke-width="1.2"/>
              `).join('')}
            </g>
            <path d="M56 74 H124" stroke="${acc}" stroke-width="2" stroke-linecap="round" stroke-dasharray="4 4"/>
          </svg>
        `;

      case 'freecell':
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <g fill="rgba(52,211,153,0.1)" stroke="${acc}" stroke-width="1.2">
              <rect x="8" y="6" width="18" height="24" rx="3"/><rect x="29" y="6" width="18" height="24" rx="3"/>
              <rect x="50" y="6" width="18" height="24" rx="3"/><rect x="71" y="6" width="18" height="24" rx="3"/>
            </g>
            <g fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.24)" stroke-width="1.2">
              <rect x="98" y="6" width="18" height="24" rx="3"/><rect x="119" y="6" width="18" height="24" rx="3"/>
              <rect x="140" y="6" width="18" height="24" rx="3"/><rect x="161" y="6" width="14" height="24" rx="3"/>
            </g>
            ${[10, 31, 52, 73, 94, 115, 136, 157].map((x) => `
              <rect x="${x}" y="38" width="16" height="22" rx="3" fill="#e2e8f0"/>
              <rect x="${x}" y="47" width="16" height="22" rx="3" fill="#f8fafc"/>
              <rect x="${x}" y="56" width="16" height="22" rx="3" fill="#ffffff" stroke="rgba(15,23,42,0.2)"/>
            `).join('')}
          </svg>
        `;

      case 'tripeaks':
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <g fill="#16223b" stroke="rgba(255,255,255,0.22)" stroke-width="1">
              <rect x="34" y="10" width="16" height="22" rx="3"/>
              <rect x="82" y="10" width="16" height="22" rx="3"/>
              <rect x="130" y="10" width="16" height="22" rx="3"/>
              <rect x="25" y="24" width="16" height="22" rx="3"/><rect x="43" y="24" width="16" height="22" rx="3"/>
              <rect x="73" y="24" width="16" height="22" rx="3"/><rect x="91" y="24" width="16" height="22" rx="3"/>
              <rect x="121" y="24" width="16" height="22" rx="3"/><rect x="139" y="24" width="16" height="22" rx="3"/>
            </g>
            <g fill="#ffffff" stroke="${acc}" stroke-width="1.2">
              <rect x="16" y="40" width="16" height="22" rx="3"/><rect x="34" y="40" width="16" height="22" rx="3"/>
              <rect x="52" y="40" width="16" height="22" rx="3"/><rect x="70" y="40" width="16" height="22" rx="3"/>
              <rect x="88" y="40" width="16" height="22" rx="3"/><rect x="106" y="40" width="16" height="22" rx="3"/>
              <rect x="124" y="40" width="16" height="22" rx="3"/><rect x="142" y="40" width="16" height="22" rx="3"/>
            </g>
            <rect x="80" y="66" width="20" height="16" rx="3" fill="${acc}"/>
          </svg>
        `;

      case 'pyramid':
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <g fill="#16223b" stroke="rgba(255,255,255,0.22)" stroke-width="1">
              <rect x="82" y="6" width="16" height="21" rx="3"/>
              <rect x="72" y="19" width="16" height="21" rx="3"/><rect x="92" y="19" width="16" height="21" rx="3"/>
              <rect x="62" y="32" width="16" height="21" rx="3"/><rect x="82" y="32" width="16" height="21" rx="3"/><rect x="102" y="32" width="16" height="21" rx="3"/>
            </g>
            <g fill="#ffffff" stroke="${acc}" stroke-width="1.2">
              <rect x="52" y="46" width="16" height="22" rx="3"/><rect x="72" y="46" width="16" height="22" rx="3"/>
              <rect x="92" y="46" width="16" height="22" rx="3"/><rect x="112" y="46" width="16" height="22" rx="3"/>
            </g>
            <text x="90" y="81" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="11" font-weight="800" fill="${acc}">SUMA = 13</text>
          </svg>
        `;

      case 'infinite':
      default:
        return `
          <svg viewBox="0 0 180 86" aria-hidden="true">
            <path d="M52 43c0-13 10-21 21-21 15 0 21 14 34 21 13 7 19 21 34 21 11 0 21-8 21-21s-10-21-21-21c-15 0-21 14-34 21-13 7-19 21-34 21-11 0-21-8-21-21Z"
              fill="none" stroke="${acc}" stroke-width="4.5" stroke-linecap="round" opacity="0.88" transform="translate(-16 0)"/>
            <rect x="20" y="16" width="22" height="30" rx="4" fill="#fef3c7" stroke="#f59e0b" stroke-width="1.6" transform="rotate(-10 31 31)"/>
            <rect x="138" y="38" width="22" height="30" rx="4" fill="#ffffff" stroke="${acc}" stroke-width="1.6" transform="rotate(10 149 53)"/>
            <text x="90" y="47" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="10.5" font-weight="800" letter-spacing="0.12em" fill="#f8fafc">INFINITE</text>
          </svg>
        `;
    }
  }

  // =========================================================================
  // 5. KONSTRUKTOR KARTY NA STOLE + RESPONSIVE SKALA SZEROKOŚCI
  // =========================================================================
  function computeCardSize(rootEl, colsCount = 7) {
    if (!rootEl) return { w: 84, h: 118, gap: 10 };
    const rect = rootEl.getBoundingClientRect();
    const avail = Math.max(280, (rect.width || 720) - 28);
    const gap = avail < 520 ? 4 : (colsCount >= 10 ? 6 : 10);
    const rawW = Math.floor((avail - gap * (colsCount - 1)) / colsCount);
    const maxW = colsCount >= 10 ? 84 : (colsCount === 8 ? 90 : 98);
    const minW = colsCount >= 10 ? 30 : 40;
    const w = Math.max(minW, Math.min(maxW, rawW));
    const h = Math.round(w * (118 / 84));
    rootEl.style.setProperty('--card-w', `${w}px`);
    rootEl.style.setProperty('--card-h', `${h}px`);
    rootEl.style.setProperty('--col-gap', `${gap}px`);
    rootEl.style.setProperty('--card-r', `${w < 54 ? 6 : 9}px`);
    return { w, h, gap };
  }

  function createCardNode(card, opts = {}) {
    const el = document.createElement('div');
    const faceUp = opts.faceUp !== undefined ? Boolean(opts.faceUp) : Boolean(card && card.faceUp);
    const isRed = card && (card.suit === 'hearts' || card.suit === 'diamonds');

    el.className = 'sol-card';
    if (!faceUp) el.classList.add('is-back');
    else if (isRed) el.classList.add('is-red');
    if (opts.locked) el.classList.add('is-locked');
    if (card && card.gold && faceUp) el.classList.add('is-gold');
    if (opts.selected) el.classList.add('is-selected');
    if (opts.extraClass) el.classList.add(opts.extraClass);

    if (card) {
      el.dataset.uid = card.uid || `${card.suit}_${card.rank}`;
      el.dataset.suit = card.suit;
      el.dataset.rank = card.rank;
    }
    if (opts.zone) el.dataset.zone = opts.zone;
    if (opts.col !== undefined) el.dataset.col = String(opts.col);
    if (opts.index !== undefined) el.dataset.index = String(opts.index);

    if (window.GameArt && typeof window.GameArt.renderPlayingCard === 'function') {
      el.innerHTML = window.GameArt.renderPlayingCard(card, {
        faceUp,
        minimal: Boolean(opts.minimal)
      });
    }
    return el;
  }

  // =========================================================================
  // 6. SILNIK DRAG & DROP (MYSZKA + DOTYK) ORAZ SZYBKIE KLIKNIĘCIE
  // =========================================================================
  function createDragController(rootEl, callbacks) {
    let active = null;

    function clearDropHighlights() {
      rootEl.querySelectorAll('.sol-drop-valid, .sol-drop-over').forEach((el) => {
        el.classList.remove('sol-drop-valid', 'sol-drop-over');
      });
    }

    function findBestDropTarget(x, y, validEls) {
      let best = null;
      let bestArea = 0;
      const cardW = active ? active.cardW : 80;
      const cardH = active ? active.cardH : 112;
      const l1 = x - active.offsetX;
      const t1 = y - active.offsetY;
      const r1 = l1 + cardW;
      const b1 = t1 + cardH;

      for (let i = 0; i < validEls.length; i++) {
        const el = validEls[i];
        const rc = el.getBoundingClientRect();
        const ox = Math.max(0, Math.min(r1, rc.right) - Math.max(l1, rc.left));
        const oy = Math.max(0, Math.min(b1, rc.bottom) - Math.max(t1, rc.top));
        const area = ox * oy;
        if (area > bestArea) {
          bestArea = area;
          best = el;
        }
      }
      return best;
    }

    function onPointerDown(e) {
      if (e.button !== undefined && e.button !== 0) return;
      const cardEl = e.target.closest('.sol-card');
      if (!cardEl || !rootEl.contains(cardEl)) return;

      const info = {
        el: cardEl,
        uid: cardEl.dataset.uid,
        zone: cardEl.dataset.zone,
        col: cardEl.dataset.col !== undefined ? Number(cardEl.dataset.col) : -1,
        index: cardEl.dataset.index !== undefined ? Number(cardEl.dataset.index) : -1
      };

      const dragSpec = typeof callbacks.canDrag === 'function' ? callbacks.canDrag(info) : null;
      const rect = cardEl.getBoundingClientRect();

      active = {
        info,
        dragSpec,
        startX: e.clientX,
        startY: e.clientY,
        offsetX: e.clientX - rect.left,
        offsetY: e.clientY - rect.top,
        cardW: rect.width,
        cardH: rect.height,
        startedAt: performance.now(),
        dragging: false,
        ghost: null,
        srcNodes: [],
        validEls: [],
        overEl: null
      };

      window.addEventListener('pointermove', onPointerMove, { passive: false });
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerCancel);
    }

    function beginVisualDrag() {
      if (!active || !active.dragSpec) return;
      active.dragging = true;
      const { cards, overlapY = 26, minimal = false } = active.dragSpec;

      const ghost = document.createElement('div');
      ghost.className = 'sol-drag-ghost';
      ghost.style.width = `${active.cardW}px`;
      ghost.style.height = `${active.cardH + Math.max(0, cards.length - 1) * overlapY}px`;
      ghost.style.setProperty('--card-w', `${active.cardW}px`);
      ghost.style.setProperty('--card-h', `${active.cardH}px`);

      cards.forEach((c, idx) => {
        const node = createCardNode(c, { faceUp: true, minimal });
        node.style.top = `${idx * overlapY}px`;
        node.style.zIndex = String(idx + 1);
        ghost.appendChild(node);
      });

      document.body.appendChild(ghost);
      active.ghost = ghost;

      const uids = new Set(cards.map((c) => c.uid));
      active.srcNodes = Array.from(rootEl.querySelectorAll('.sol-card')).filter((n) => uids.has(n.dataset.uid));
      active.srcNodes.forEach((n) => n.classList.add('is-dragging-src'));

      const allZones = Array.from(rootEl.querySelectorAll('[data-drop-zone]'));
      active.validEls = allZones.filter((el) => {
        if (typeof callbacks.canDrop !== 'function') return false;
        return callbacks.canDrop(active.dragSpec, {
          zone: el.dataset.dropZone,
          col: el.dataset.dropCol !== undefined ? Number(el.dataset.dropCol) : -1,
          el
        });
      });
      active.validEls.forEach((el) => el.classList.add('sol-drop-valid'));

      if (window.GameSound) window.GameSound.playCardFlip(0);
    }

    function onPointerMove(e) {
      if (!active) return;
      const dist = Math.hypot(e.clientX - active.startX, e.clientY - active.startY);
      if (!active.dragging) {
        if (dist < 7 || !active.dragSpec) return;
        beginVisualDrag();
      }
      e.preventDefault();
      if (active.ghost) {
        const x = e.clientX - active.offsetX;
        const y = e.clientY - active.offsetY;
        active.ghost.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      }

      const best = findBestDropTarget(e.clientX, e.clientY, active.validEls);
      if (best !== active.overEl) {
        if (active.overEl) active.overEl.classList.remove('sol-drop-over');
        active.overEl = best;
        if (active.overEl) active.overEl.classList.add('sol-drop-over');
      }
    }

    function cleanupDrag() {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      if (active) {
        if (active.ghost && active.ghost.parentNode) active.ghost.remove();
        active.srcNodes.forEach((n) => n.classList.remove('is-dragging-src'));
      }
      clearDropHighlights();
      active = null;
    }

    function onPointerUp(e) {
      if (!active) return;
      const cur = active;
      const wasDragging = cur.dragging;
      const targetEl = cur.overEl;
      cleanupDrag();

      if (wasDragging) {
        if (targetEl && typeof callbacks.onDrop === 'function') {
          callbacks.onDrop(cur.dragSpec, {
            zone: targetEl.dataset.dropZone,
            col: targetEl.dataset.dropCol !== undefined ? Number(targetEl.dataset.dropCol) : -1,
            el: targetEl
          });
        }
        return;
      }

      if (typeof callbacks.onCardClick === 'function') {
        callbacks.onCardClick(cur.info, e);
      }
    }

    function onPointerCancel() {
      cleanupDrag();
    }

    rootEl.addEventListener('pointerdown', onPointerDown);
    return () => {
      cleanupDrag();
      rootEl.removeEventListener('pointerdown', onPointerDown);
    };
  }

  // =========================================================================
  // 7. ANIMACJA LOTU KARTY (DLA PRZYCISKU POMOCY I AUTO-UKOŃCZENIA)
  // =========================================================================
  function animateCardFly(fromEl, toEl, card, opts = {}) {
    return new Promise((resolve) => {
      if (!fromEl || !toEl || !card || isReducedMotion()) {
        resolve();
        return;
      }
      const r1 = fromEl.getBoundingClientRect();
      const r2 = toEl.getBoundingClientRect();
      if (r1.width < 10 || r2.width < 10) {
        resolve();
        return;
      }

      const fly = createCardNode(card, { faceUp: true, minimal: Boolean(opts.minimal) });
      fly.classList.add('sol-flying-card');
      fly.style.left = `${r1.left}px`;
      fly.style.top = `${r1.top}px`;
      fly.style.width = `${r1.width}px`;
      fly.style.height = `${r1.height}px`;
      fly.style.boxShadow = '0 18px 34px -8px rgba(0,0,0,0.9)';
      document.body.appendChild(fly);

      const dx = r2.left - r1.left;
      const dy = r2.top - r1.top;

      requestAnimationFrame(() => {
        fly.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.03)`;
      });

      const dur = Math.max(120, Number(opts.duration) || 260);
      setTimeout(() => {
        if (fly.isConnected) fly.remove();
        resolve();
      }, dur + 30);
    });
  }

  function flashHintNodes(nodes, durationMs = 620) {
    const list = (Array.isArray(nodes) ? nodes : [nodes]).filter(Boolean);
    list.forEach((n) => n.classList.add('is-hint-pulse'));
    return new Promise((resolve) => {
      setTimeout(() => {
        list.forEach((n) => n.classList.remove('is-hint-pulse'));
        resolve();
      }, durationMs);
    });
  }

  // =========================================================================
  // 8. KLASYCZNA FONTANNA KART NA CANVASIE PO WYGRANEJ
  // =========================================================================
  function startCardFountain(rootEl) {
    if (!rootEl || isReducedMotion()) return () => {};
    const canvas = document.createElement('canvas');
    canvas.className = 'sol-fountain-canvas';
    rootEl.appendChild(canvas);

    const rect = rootEl.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(300, rect.width);
    const H = Math.max(260, rect.height);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const ranks = ['A', 'K', 'Q', 'J', '10', '9', '8'];
    const colors = ['#0f172a', '#dc2626'];
    const cards = [];
    let rafId = null;
    let spawnCount = 0;

    function spawnCard() {
      const fromLeft = spawnCount % 2 === 0;
      cards.push({
        x: fromLeft ? W * 0.22 + Math.random() * W * 0.2 : W * 0.58 + Math.random() * W * 0.2,
        y: 36 + Math.random() * 40,
        vx: (fromLeft ? 1 : -1) * (2.6 + Math.random() * 4.2),
        vy: -3.5 - Math.random() * 4.5,
        w: 58,
        h: 82,
        rank: ranks[spawnCount % ranks.length],
        color: colors[spawnCount % 2],
        rot: (Math.random() - 0.5) * 0.25,
        vrot: (Math.random() - 0.5) * 0.04
      });
      spawnCount++;
    }

    spawnCard();
    let frame = 0;

    function tick() {
      frame++;
      ctx.fillStyle = 'rgba(8, 12, 22, 0.14)';
      ctx.fillRect(0, 0, W, H);

      if (frame % 16 === 0 && spawnCount < 28) spawnCard();

      for (let i = cards.length - 1; i >= 0; i--) {
        const c = cards[i];
        c.x += c.vx;
        c.y += c.vy;
        c.vy += 0.36;
        c.rot += c.vrot;

        if (c.y + c.h > H) {
          c.y = H - c.h;
          c.vy = -Math.abs(c.vy) * 0.78;
        }
        if (c.x < -90 || c.x > W + 90) {
          cards.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.translate(c.x + c.w / 2, c.y + c.h / 2);
        ctx.rotate(c.rot);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = 'rgba(15,23,42,0.35)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(-c.w / 2, -c.h / 2, c.w, c.h, 6) : ctx.rect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = c.color;
        ctx.font = '800 13px Inter, sans-serif';
        ctx.fillText(c.rank, -c.w / 2 + 6, -c.h / 2 + 16);
        ctx.beginPath();
        ctx.arc(0, 4, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (cards.length > 0 || spawnCount < 28) {
        rafId = requestAnimationFrame(tick);
      } else if (canvas.isConnected) {
        canvas.remove();
      }
    }

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (canvas.isConnected) canvas.remove();
    };
  }

  // =========================================================================
  // 9. EKRAN WYBORU 6 WARIANTÓW + KARTA AKADEMII PASJANSA
  // =========================================================================
  function renderLauncher(container, { savedSession, onStart, onStartAcademy, onResume, onOpenGuide }) {
    const meta = loadMeta();
    const dailyLabel = getDailyLabel();
    const academy = window.SolitaireAcademy;
    const completedSet = getCompletedLessons();

    let resumeHtml = '';
    if (savedSession && savedSession.data && VARIANT_MAP.has(savedSession.data.variant)) {
      const vMeta = VARIANT_MAP.get(savedSession.data.variant);
      resumeHtml = `
        <div class="sol-resume-banner">
          <div class="sol-resume-info">
            <strong>Zapisana partia: ${esc(vMeta.name)}</strong>
            <span>${esc(savedSession.summary || `Wynik: ${savedSession.score} · Ruchy: ${savedSession.moves}`)}</span>
          </div>
          <button type="button" class="mg-btn mg-btn-primary mg-btn-sm" id="btnSolResume">Kontynuuj partię</button>
        </div>
      `;
    }

    let academyHtml = '';
    if (academy && Array.isArray(academy.LESSONS)) {
      const lessons = academy.LESSONS;
      const doneCount = lessons.filter((l) => completedSet.has(l.id)).length;
      const nextLesson = lessons.find((l) => !completedSet.has(l.id)) || lessons[0];
      const capSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 4 22 9 12 14 2 9" fill="currentColor" fill-opacity="0.2"/><path d="M6 11v5.2c0 1.4 2.7 2.8 6 2.8s6-1.4 6-2.8V11"/></svg>';

      const pillsHtml = lessons.map((l) => {
        const isDone = completedSet.has(l.id);
        return `
          <button type="button" class="sol-ac-pill ${isDone ? 'is-done' : ''}" data-start-lesson="${esc(l.id)}">
            <span>${esc(l.short)}</span>
            ${isDone ? '<strong style="color:#34d399;">OK</strong>' : ''}
          </button>
        `;
      }).join('');

      academyHtml = `
        <section class="sol-academy-card" aria-label="Akademia Pasjansa">
          <div class="sol-academy-top">
            <div>
              <div class="sol-academy-title">
                ${capSvg}
                <span>Akademia Pasjansa — interaktywny samouczek na żywo</span>
                <span class="sol-v-badge" style="--v-acc:#34d399;">${doneCount} / ${lessons.length} lekcji</span>
              </div>
              <p class="sol-academy-sub">Naucz się wszystkich 6 wariantów bezpośrednio przy stole: mentor pokazuje każdy ruch, tłumaczy zasady i wyjaśnia role kart po najechaniu.</p>
            </div>
            <button type="button" class="mg-btn mg-btn-primary mg-btn-sm" data-start-lesson="${esc(nextLesson.id)}">
              ${doneCount === 0 ? 'Rozpocznij Akademię' : (doneCount >= lessons.length ? 'Powtórz lekcje' : `Kontynuuj: ${esc(nextLesson.short)}`)}
            </button>
          </div>
          <div class="sol-ac-bar">${pillsHtml}</div>
        </section>
      `;
    }

    const cardsHtml = VARIANTS.map((v) => {
      const st = getVariantStats(v.id);
      const pickedOpt = meta.lastOptions[v.id] || v.defaultOpt;
      const statText = v.id === 'infinite'
        ? (st.bestWave > 0 ? `Fala: ${st.bestWave} · Rekord: ${st.bestScore}` : 'Nowy tryb')
        : (st.won > 0 ? `Wygrane: ${st.won} · Rekord: ${st.bestScore}` : (st.played > 0 ? `Partie: ${st.played}` : 'Brak partii'));

      const optsHtml = v.options.length > 1
        ? `<div class="sol-v-opts">${v.options.map((o) => `
            <button type="button" class="sol-v-opt ${pickedOpt === o.id ? 'active' : ''}" data-pick-opt="${esc(v.id)}" data-opt-val="${esc(o.id)}">${esc(o.label)}</button>
          `).join('')}</div>`
        : '';

      return `
        <article class="sol-variant-card ${v.featured ? 'is-featured' : ''}" style="--v-acc:${esc(v.accent)};">
          <div class="sol-v-top">
            <span class="sol-v-badge">${esc(v.badge)}</span>
            <span class="sol-v-stat">${esc(statText)}</span>
          </div>
          <div class="sol-v-art">${renderVariantArt(v.id, v.accent)}</div>
          <div class="sol-v-name">${esc(v.name)}</div>
          <div class="sol-v-desc">${esc(v.shortDesc)}</div>
          ${optsHtml}
          <div class="sol-v-actions">
            <button type="button" class="mg-btn mg-btn-primary mg-btn-sm" data-start-variant="${esc(v.id)}">Graj</button>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" data-daily-variant="${esc(v.id)}" title="Rozdanie Dnia (${esc(dailyLabel)})">Dnia</button>
          </div>
        </article>
      `;
    }).join('');

    container.innerHTML = `
      <div class="sol-launcher">
        <div class="sol-launcher-head">
          <div>
            <span class="mg-eyebrow">Kolekcja 6 wariantów · Akademia · Seed &amp; Pomoc AI</span>
            <h3 class="sol-launcher-title">Wybierz wersję Pasjansa</h3>
            <p class="sol-launcher-sub">Wszystkie klasyki, interaktywna Akademia oraz autorski tryb MECEPY INFINITE. Rozdanie Dnia: ${esc(dailyLabel)}.</p>
          </div>
          <div class="mg-btn-row">
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" id="btnSolGuideOpen">Instrukcja i opis trybów</button>
          </div>
        </div>

        ${resumeHtml}
        ${academyHtml}

        <div class="sol-variant-grid">${cardsHtml}</div>
      </div>
    `;

    const resBtn = container.querySelector('#btnSolResume');
    if (resBtn && typeof onResume === 'function') {
      resBtn.addEventListener('click', () => onResume());
    }
    const guideBtn = container.querySelector('#btnSolGuideOpen');
    if (guideBtn && typeof onOpenGuide === 'function') {
      guideBtn.addEventListener('click', () => onOpenGuide('modes'));
    }

    container.addEventListener('click', (e) => {
      const lessonBtn = e.target.closest('[data-start-lesson]');
      if (lessonBtn && typeof onStartAcademy === 'function') {
        onStartAcademy(lessonBtn.dataset.startLesson);
        return;
      }

      const optBtn = e.target.closest('[data-pick-opt]');
      if (optBtn) {
        const vid = optBtn.dataset.pickOpt;
        const val = optBtn.dataset.optVal;
        meta.lastOptions[vid] = val;
        saveMeta();
        if (window.GameSound) window.GameSound.playClick();
        container.querySelectorAll(`[data-pick-opt="${vid}"]`).forEach((b) => {
          b.classList.toggle('active', b.dataset.optVal === val);
        });
        return;
      }

      const startBtn = e.target.closest('[data-start-variant]');
      if (startBtn && typeof onStart === 'function') {
        const vid = startBtn.dataset.startVariant;
        const opt = meta.lastOptions[vid] || (VARIANT_MAP.get(vid) && VARIANT_MAP.get(vid).defaultOpt) || 'classic';
        meta.lastVariant = vid;
        saveMeta();
        onStart({ variant: vid, option: opt, seed: randomSeed(), daily: false });
        return;
      }

      const dailyBtn = e.target.closest('[data-daily-variant]');
      if (dailyBtn && typeof onStart === 'function') {
        const vid = dailyBtn.dataset.dailyVariant;
        const opt = meta.lastOptions[vid] || (VARIANT_MAP.get(vid) && VARIANT_MAP.get(vid).defaultOpt) || 'classic';
        meta.lastVariant = vid;
        saveMeta();
        onStart({ variant: vid, option: opt, seed: getDailySeed(vid), daily: true });
      }
    });
  }

  // =========================================================================
  // 10. PEŁNA INSTRUKCJA OBSŁUGI (MODAL 3-ZAKŁADKOWY)
  // =========================================================================
  let guideEl = null;

  function openGuideModal(initialTab = 'modes') {
    if (!guideEl) {
      guideEl = document.createElement('div');
      guideEl.className = 'sol-guide-backdrop';
      guideEl.setAttribute('role', 'dialog');
      guideEl.setAttribute('aria-modal', 'true');
      guideEl.setAttribute('aria-label', 'Instrukcja gry Pasjans');
      document.body.appendChild(guideEl);
      guideEl.addEventListener('click', (e) => {
        if (e.target === guideEl || e.target.closest('#btnCloseSolGuide')) {
          closeGuideModal();
        }
      });
    }

    let activeTab = initialTab;

    const renderBody = () => {
      if (activeTab === 'modes') {
        return `
          <div class="sol-guide-grid">
            <div class="sol-guide-item" style="border-color:rgba(52,211,153,0.45);grid-column:1 / -1;">
              <h4><span>Akademia Pasjansa (6 interaktywnych lekcji)</span><span class="sol-v-badge" style="--v-acc:#34d399;">Nauka na żywo</span></h4>
              <p>Specjalnie przygotowane stoły treningowe dla każdego z 6 trybów. Panel mentora pod stołem tłumaczy każdy krok, podświetla zalecane karty, reaguje po najechaniu kursorem na kartę oraz umożliwia automatyczne wykonanie trudniejszego ruchu.</p>
            </div>
            <div class="sol-guide-item">
              <h4><span>1. Klondike</span><span class="sol-v-badge" style="--v-acc:#fb7185;">1 lub 3 karty</span></h4>
              <p>Klasyczny pasjans z 7 kolumnami. Układaj karty malejąco naprzemiennymi kolorami (czerwona na czarną), a na 4 górne stosy bazowe odkładaj kolory od Asa do Króla. Na pustą kolumnę wchodzi tylko Król.</p>
            </div>
            <div class="sol-guide-item">
              <h4><span>2. Pająk (Spider)</span><span class="sol-v-badge" style="--v-acc:#38bdf8;">1 / 2 / 4 kolory</span></h4>
              <p>Dwie talie (104 karty) na 10 kolumnach. Kłaść można każdą kartę o 1 niższą, ale przesuwać całą sekwencję naraz wolno tylko w jednym kolorze. Pełny ciąg od Króla do Asa w jednym kolorze znika automatycznie ze stołu.</p>
            </div>
            <div class="sol-guide-item">
              <h4><span>3. FreeCell</span><span class="sol-v-badge" style="--v-acc:#34d399;">Zero losowości</span></h4>
              <p>Wszystkie 52 karty są odkryte. Masz 4 wolne komórki pomocnicze (po 1 karcie) oraz 4 stosy bazowe. Silnik sam oblicza limit automatycznego przenoszenia wielokartowych ciągów na podstawie wolnych pól.</p>
            </div>
            <div class="sol-guide-item">
              <h4><span>4. TriPeaks</span><span class="sol-v-badge" style="--v-acc:#fbbf24;">Combo</span></h4>
              <p>Oczyść trzy szczyty, zdejmując dowolną odsłoniętą kartę o 1 wyższą lub o 1 niższą od karty na stosie (z zawijaniem As i Król). Długie serie bez dobierania z talii mnożą punkty.</p>
            </div>
            <div class="sol-guide-item">
              <h4><span>5. Piramida</span><span class="sol-v-badge" style="--v-acc:#a78bfa;">Suma 13</span></h4>
              <p>Zdejmuj odsłonięte pary kart, których suma wartości daje 13: Król (13) schodzi sam, Dama (12) + As (1), Walet (11) + 2, 10 + 3, 9 + 4, 8 + 5, 7 + 6. Możesz łączyć karty ze stołu z kartą z talii rezerwowej.</p>
            </div>
            <div class="sol-guide-item" style="border-color:rgba(249,115,22,0.45);">
              <h4><span>6. MECEPY INFINITE</span><span class="sol-v-badge" style="--v-acc:#f97316;">Autorski</span></h4>
              <p>Nieskończona seria fal stołów o zmiennych kształtach. Zdejmujesz karty o +/-1 od stosu. Co 5 kart w combo dostajesz +1 kartę zapasu i ładunek Dzikiej Karty WILD. Złote Karty dają premie punktowe. Po oczyszczeniu fali wchodzisz na kolejną z wyższym mnożnikiem.</p>
            </div>
          </div>
        `;
      }

      if (activeTab === 'controls') {
        return `
          <ul class="sol-guide-list">
            <li><strong>Akademia Pasjansa:</strong> kliknij dowolną lekcję 1–6 na ekranie wyboru. Na dole stołu panel mentora podpowiada następny ruch, a przyciski <em>Pokaż na stole</em> i <em>Wykonaj za mnie</em> pozwalają ćwiczyć w swoim tempie.</li>
            <li><strong>Przycisk Pomocy (żarówka u góry / klawisz H):</strong> uruchamia Doradcę AI. W domyślnym trybie <em>Auto-ruch</em> wybrana karta sama przelatuje na najlepsze dostępne miejsce. Możesz przełączyć Pomoc na <em>Tylko podświetlenie</em> przyciskiem w pasku stołu.</li>
            <li><strong>Szybki klik i Drag &amp; Drop:</strong> przeciągaj karty i całe stosy myszką lub palcem. Pojedyncze kliknięcie karty automatycznie przenosi ją na najlepsze legalne miejsce (w Piramidzie zaznacza pierwszą kartę z pary).</li>
            <li><strong>Cofnij ruch (strzałka u góry / Ctrl+Z):</strong> cofa dowolną liczbę ruchów, w tym ruchy wykonane przez Pomoc.</li>
            <li><strong>Zmień tryb:</strong> wraca na ekran wyboru 6 wariantów i Akademii (bieżąca partia zostaje automatycznie zapisana).</li>
            <li><strong>Powtórz rozdanie:</strong> restartuje dokładnie ten sam numer rozdania (Seed), żeby spróbować innej strategii.</li>
            <li><strong>Rozdanie Dnia (przycisk „Dnia”):</strong> uruchamia stały układ kart przypisany do dzisiejszej daty.</li>
            <li><strong>Kolor sukna (4 kropki w pasku stołu):</strong> zmienia kolor stołu (Obsidian, Zieleń, Granat, Bordo). Rewersy kart dopasowują się automatycznie do aktywnego motywu strony.</li>
            <li><strong>Dokończ automatycznie:</strong> pojawia się w Klondike i FreeCell, gdy wszystkie zakryte karty są odsłonięte — kaskadowo kończy partię.</li>
            <li><strong>Dzika Karta WILD (MECEPY INFINITE):</strong> aktywuje jednorazowy dżoker pozwalający zdjąć dowolną odsłoniętą kartę ze stołu i utrzymać serię combo.</li>
          </ul>
        `;
      }

      return `
        <ul class="sol-guide-list">
          <li><strong>Klondike:</strong> +10 pkt za kartę na stos bazowy, +5 pkt za odsłonięcie zakrytej karty lub przeniesienie z talii na stół. Najpierw odsłaniaj karty w najdłuższych kolumnach.</li>
          <li><strong>Pająk (Spider):</strong> +100 pkt za ukończenie pełnej sekwencji od Króla do Asa (13 kart jednego koloru). Priorytetem jest jak najszybsze otwarcie pustej kolumny roboczej.</li>
          <li><strong>FreeCell:</strong> trzymaj jak najwięcej wolnych komórek pustych — im więcej pustych pól i kolumn, tym dłuższe ciągi kart przeniesiesz jednym ruchem.</li>
          <li><strong>TriPeaks i Piramida:</strong> zdejmuj najpierw karty blokujące dwa górne rzędy. W Piramidzie używaj Królów i kart z talii rezerwowej do odblokowywania centralnych kolumn.</li>
          <li><strong>MECEPY INFINITE:</strong> każda kolejna karta bez dobierania zwiększa mnożnik (do x10). Poluj na Złote Karty (+250 x fala i +1 karta zapasu) oraz zostawiaj Dziką Kartę WILD na moment, gdy seria combo sięga x4 lub wyżej.</li>
          <li><strong>Zapis i synchronizacja:</strong> każda przerwana partia zapisuje się automatycznie. W zakładce Opcje po lewej stronie konsoli możesz wyeksportować wszystkie rekordy do pliku JSON.</li>
        </ul>
      `;
    };

    const renderModal = () => {
      guideEl.innerHTML = `
        <div class="sol-guide-box">
          <div class="mg-modal-head">
            <div>
              <h2>Instrukcja obsługi — Pasjans Kolekcja 6 w 1</h2>
              <p class="mg-muted-sm">Zasady wszystkich trybów, Akademia Pasjansa, znaczenie przycisków oraz wskazówki punktacyjne.</p>
            </div>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" id="btnCloseSolGuide">Zamknij</button>
          </div>
          <div class="sol-guide-tabs">
            <button type="button" class="sol-guide-tab ${activeTab === 'modes' ? 'active' : ''}" data-gtab="modes">Tryby i Akademia</button>
            <button type="button" class="sol-guide-tab ${activeTab === 'controls' ? 'active' : ''}" data-gtab="controls">Przyciski i sterowanie</button>
            <button type="button" class="sol-guide-tab ${activeTab === 'tips' ? 'active' : ''}" data-gtab="tips">Punktacja i porady</button>
          </div>
          <div>${renderBody()}</div>
        </div>
      `;

      guideEl.querySelectorAll('[data-gtab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeTab = btn.dataset.gtab;
          if (window.GameSound) window.GameSound.playTabSwitch();
          renderModal();
        });
      });
    };

    renderModal();
    guideEl.classList.add('open');
    if (window.GameSound) window.GameSound.playClick();
  }

  function closeGuideModal() {
    if (guideEl) guideEl.classList.remove('open');
  }

  window.SolitaireCore = Object.freeze({
    FELT_THEMES,
    VARIANTS,
    VARIANT_MAP,
    esc,
    createRng,
    randomSeed,
    getDailySeed,
    getDailyLabel,
    seededShuffle,
    loadMeta,
    saveMeta,
    getVariantStats,
    recordVariantResult,
    getCompletedLessons,
    markLessonComplete,
    injectStyles,
    renderVariantArt,
    computeCardSize,
    createCardNode,
    createDragController,
    animateCardFly,
    flashHintNodes,
    startCardFountain,
    renderLauncher,
    openGuideModal,
    closeGuideModal
  });
})();
