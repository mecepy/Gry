/* ==========================================================================
   # MODUŁ: gra-kolonia-dlc.js
   # ETAP: Etap 5 — Zapis, DLC i spięcie rdzenia (Waga 5 / Uzupełniająca)
   # ZAKRES: Opcjonalna warstwa dodatków (DLC) za rangę globalną konta w
             konsoli, punkty PR/XP oraz osiągnięcia i rekordy z pozostałych
             gier (np. Saper -> Mina Lądowa i Weteran Saperów, Pasjans ->
             Łuk Dworski i Heraldyka Dworska). Zawiera wbudowany system
             anty-exploitowy naliczania XP oparty o stosunek punktów do czasu,
             aktywną grę, miękki limit XP na minutę (soft-cap), tłumienie
             krótkich sesji oraz premię za różnorodność wielu gier w konsoli
             (eliminacja farmienia poziomów przez bugowanie jednej gry).
   # ZALEŻNOŚCI: Brak twardych zależności; opcjonalnie integruje się z
                 window.GameEngine (Storage), window.KoloniaEkonomia,
                 window.KoloniaJednostki oraz window.KoloniaObronaKatalog.
   # SEKCJE:
     - [01] Stałe rang konsoli, progi DLC, klucze odblokowań i konfiguracja anty-XP
     - [02] Wektorowe ikony SVG odznak DLC (zero emoji)
     - [03] Mostek odczytu profilu konsoli i rekordów innych gier (Storage)
     - [04] Silnik anty-exploitowy XP (punkty/czas, soft-cap/min, wielogrowość)
     - [05] Kalkulator wyniku i aktywnych kamieni milowych dla Kolonii Króla
     - [06] Rozwiązywanie uprawnień DLC i widok przeglądu pod Menu (getDlcOverview)
     - [07] Synchronizacja DLC z ekonomią, jednostkami, katalogiem i skórkami
     - [08] Publiczne API modułu window.KoloniaDLC
   ========================================================================== */
(function () {
  'use strict';

  const NAMESPACE = 'KoloniaDLC';
  const SCHEMA_VERSION = 1;
  const GAME_ID = 'kolonia';

  // Klucze pamięci (zgodne z lokalnym zapisem konsoli oraz fallbackiem localStorage)
  const STORAGE_KEYS = Object.freeze({
    GLOBAL_PROFILE:   'mecepy_console_profile_v1',
    GLOBAL_XP_LEDGER: 'mecepy_console_xp_ledger_v1',
    KOLONIA_RECORDS:  'mecepy_kolonia_records_v1',
    // Typowe klucze rekordów innych kartridży w konsoli (sprawdzane bezinwazyjnie)
    SAPER_CANDIDATES:   Object.freeze(['mecepy_saper_stats', 'saper_stats', 'saper_best', 'mecepy_game_saper', 'minesweeper_stats']),
    PASJANS_CANDIDATES: Object.freeze(['mecepy_pasjans_stats', 'pasjans_stats', 'pasjans_best', 'mecepy_game_pasjans', 'solitaire_stats'])
  });

  // -------------------------------------------------------------------------
  // [01] STAŁE RANG KONSOLI, PROGI DLC, KLUCZE ODBLOKOWAŃ I KONFIGURACJA ANTY-XP
  // -------------------------------------------------------------------------
  const CONSOLE_RANKS = Object.freeze([
    Object.freeze({ tier: 1, name: 'Rekrut Konsoli',       minXp: 0,     minDistinctGames: 1, accent: '#94a3b8' }),
    Object.freeze({ tier: 2, name: 'Zwiadowca Królestwa',   minXp: 450,   minDistinctGames: 1, accent: '#34d399' }),
    Object.freeze({ tier: 3, name: 'Kasztelan Konsoli',     minXp: 1350,  minDistinctGames: 2, accent: '#38bdf8' }),
    Object.freeze({ tier: 4, name: 'Marszałek Korony',      minXp: 2900,  minDistinctGames: 2, accent: '#fbbf24' }),
    Object.freeze({ tier: 5, name: 'Arcymistrz Kartridży',  minXp: 5200,  minDistinctGames: 3, accent: '#c084fc' })
  ]);

  /**
   * Parametry systemu anty-exploitowego XP:
   * - Zamiast wypłacać XP wprost od surowych punktów (co pozwalało nabijać
   *   poziomy w 2048 w kilkanaście sekund), przeliczamy wynik na punkty/czas.
   * - Krótka sesja ma mocne tłumienie rozgrzewkowe.
   * - Istnieje miękki pułap XP na minutę oraz pułap godzinny dla jednej gry.
   * - Długa, realna rozgrywka z aktywnymi kamieniami milowymi daje pełny XP,
   *   a granie w różne gry konsoli daje premię różnorodności.
   */
  const XP_FAIRNESS_CONFIG = Object.freeze({
    MIN_SESSION_SEC_FOR_ANY_XP: 25,    // Poniżej 25s aktywnej gry: 0 XP (blokada spam-restartu)
    WARMUP_FULL_SEC:            120,   // Pełny mnożnik czasowy po 2 minutach realnej gry
    BASE_XP_PER_MIN:            26,    // Bazowe tempo przyrostu przy stabilnej grze
    MAX_XP_PER_MIN_HARD_CAP:    48,    // Twardy sufit XP/min nawet przy ogromnym wyniku
    MIN_PAYOUT_COOLDOWN_SEC:    20,    // Minimalny odstęp między kolejnymi wypłatami XP
    ROLLING_WINDOW_MS:          3600 * 1000,      // Okno 60 minut dla limitu jednej gry
    DIVERSITY_WINDOW_MS:        24 * 3600 * 1000, // Okno 24h zliczające różne gry w konsoli
    SINGLE_GAME_HOUR_SOFTCAP:   720,   // Po 720 XP/h z jednej gry włącza się silne tłumienie
    SINGLE_GAME_HOUR_HARDCAP:   1050,  // Twardy limit godzinny z jednej gry
    DIVERSITY_BONUS_2_GAMES:    1.15,  // +15% XP za grę w min. 2 różne gry
    DIVERSITY_BONUS_3_GAMES:    1.30,  // +30% XP za grę w min. 3 różne gry
    AFK_MILESTONE_PENALTY:      0.18,  // Kara, jeśli czas leci, a brak realnych akcji/fal
    MAX_LEDGER_ENTRIES:         120
  });

  /**
   * Katalog opcjonalnych dodatków DLC (klucze w 100% zgodne z
   * gra-kolonia-jednostki.js oraz gra-kolonia-obrona-katalog.js).
   */
  const DLC_CATALOG = Object.freeze([
    Object.freeze({
      dlcKey: 'game_saper_master',
      id: 'pack_saper',
      category: 'cross_game',
      sourceGame: 'saper',
      title: 'Mina Lądowa i Weteran Saperów',
      requirement: 'Wysoki wynik w grze Saper (min. 600 pkt lub 3 wygrane plansze)',
      desc: 'Odblokowuje opcjonalną Minę Lądową do stawiania za Korony w Menu Budowania (Obrona), jednostkę Weterana Saperów oraz skórkę Cechu Saperów.',
      unlocksBlocks: ['trap_mine_saper'],
      unlocksUnits: ['dlc_mine_sapper'],
      unlocksSkins: ['sapper_guild'],
      icon: 'mine',
      accent: '#f97316',
      thresholdScore: 600,
      thresholdWins: 3
    }),
    Object.freeze({
      dlcKey: 'rank_tier_2',
      id: 'pack_rank_2',
      category: 'console_rank',
      sourceGame: 'console',
      title: 'Złota Gwardia i Posąg Króla',
      requirement: 'Ranga globalna konsoli: Poziom 2+ (450 XP)',
      desc: 'Odblokowuje prestiżową skórkę Złotej Gwardii Korony dla żołnierzy oraz ozdobny Posąg Króla na dziedziniec kolonii.',
      unlocksBlocks: ['decor_king_statue'],
      unlocksUnits: [],
      unlocksSkins: ['royal_gold'],
      icon: 'crown',
      accent: '#fbbf24',
      requiredRankTier: 2
    }),
    Object.freeze({
      dlcKey: 'rank_tier_3',
      id: 'pack_rank_3',
      category: 'console_rank',
      sourceGame: 'console',
      title: 'Chorąży Dworu',
      requirement: 'Ranga globalna konsoli: Poziom 3+ (1350 XP, min. 2 różne gry)',
      desc: 'Odblokowuje opcjonalną jednostkę Chorążego Dworu niosącego sztandar królewski na murach (alternatywny styl gry bez psucia balansu).',
      unlocksBlocks: [],
      unlocksUnits: ['dlc_royal_bannerman'],
      unlocksSkins: [],
      icon: 'banner',
      accent: '#a78bfa',
      requiredRankTier: 3
    }),
    Object.freeze({
      dlcKey: 'rank_tier_4',
      id: 'pack_rank_4',
      category: 'console_rank',
      sourceGame: 'console',
      title: 'Zakon Żelaznego Muru',
      requirement: 'Ranga globalna konsoli: Poziom 4+ (2900 XP, min. 2 różne gry)',
      desc: 'Odblokowuje mroczną, płytową skórkę Zakonu Żelaznego Muru z przyłbicą dla piechoty i gwardii.',
      unlocksBlocks: [],
      unlocksUnits: [],
      unlocksSkins: ['iron_order'],
      icon: 'shield',
      accent: '#38bdf8',
      requiredRankTier: 4
    }),
    Object.freeze({
      dlcKey: 'game_pasjans_master',
      id: 'pack_pasjans',
      category: 'cross_game',
      sourceGame: 'pasjans',
      title: 'Heraldyka i Łuk Dworski',
      requirement: 'Osiągnięcie w grze Pasjans (min. 1500 pkt lub 2 ukończone rozdania)',
      desc: 'Odblokowuje szlachecką skórkę Heraldyki Dworskiej dla jednostek oraz ozdobny Łuk Dworski w zakładce Ozdobne.',
      unlocksBlocks: ['decor_card_arch'],
      unlocksUnits: [],
      unlocksSkins: ['card_noble'],
      icon: 'arch',
      accent: '#c084fc',
      thresholdScore: 1500,
      thresholdWins: 2
    })
  ]);

  // -------------------------------------------------------------------------
  // [02] WEKTOROWE IKONY SVG ODZNAK DLC (ZERO EMOJI)
  // -------------------------------------------------------------------------
  function escXml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function renderDlcIconSvg(iconKey, accent = '#fbbf24', size = 20) {
    const s = Math.max(14, Math.min(48, Number(size) || 20));
    const col = escXml(accent);
    const c = `width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`;

    switch (iconKey) {
      case 'mine':
        return `<svg ${c}><circle cx="12" cy="12" r="6"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M19.1 4.9l-2.8 2.8M7.7 16.3l-2.8 2.8"/><circle cx="12" cy="12" r="2" fill="${col}"/></svg>`;
      case 'crown':
        return `<svg ${c}><path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18z"/><line x1="4" y1="21" x2="20" y2="21"/></svg>`;
      case 'banner':
        return `<svg ${c}><line x1="6" y1="3" x2="6" y2="21"/><polygon points="6,4 19,8 6,14" fill="${col}" fill-opacity="0.22"/></svg>`;
      case 'shield':
        return `<svg ${c}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="12" y1="6" x2="12" y2="18"/></svg>`;
      case 'arch':
        return `<svg ${c}><path d="M4 21V11a8 8 0 0 1 16 0v10"/><path d="M8 21v-8a4 4 0 0 1 8 0v8"/><line x1="2" y1="21" x2="22" y2="21"/></svg>`;
      default:
        return `<svg ${c}><circle cx="12" cy="8" r="6"/><path d="M8.2 13.9L7 22l5-3 5 3-1.2-8.1"/></svg>`;
    }
  }

  // -------------------------------------------------------------------------
  // [03] MOSTEK ODCZYTU PROFILU KONSOLI I REKORDÓW INNYCH GIER (STORAGE)
  // -------------------------------------------------------------------------
  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function storageGet(key, fallback = null) {
    try {
      if (window.GameEngine && window.GameEngine.Storage && typeof window.GameEngine.Storage.get === 'function') {
        const val = window.GameEngine.Storage.get(key, undefined);
        if (val !== undefined && val !== null) return val;
      }
    } catch (_err) {}

    try {
      const raw = window.localStorage.getItem(key);
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch (_err) {
      return fallback;
    }
  }

  function storageSet(key, value) {
    let ok = false;
    try {
      if (window.GameEngine && window.GameEngine.Storage && typeof window.GameEngine.Storage.set === 'function') {
        window.GameEngine.Storage.set(key, value);
        ok = true;
      }
    } catch (_err) {}

    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      ok = true;
    } catch (_err) {}
    return ok;
  }

  function extractNumericBest(obj, scoreFields, winFields) {
    let bestScore = 0;
    let bestWins = 0;
    if (typeof obj === 'number' && Number.isFinite(obj)) {
      return { score: Math.max(0, obj), wins: 0 };
    }
    if (!obj || typeof obj !== 'object') {
      return { score: 0, wins: 0 };
    }
    scoreFields.forEach((f) => {
      const v = Number(obj[f]);
      if (Number.isFinite(v) && v > bestScore) bestScore = v;
    });
    winFields.forEach((f) => {
      const v = Number(obj[f]);
      if (Number.isFinite(v) && v > bestWins) bestWins = v;
    });
    return { score: bestScore, wins: bestWins };
  }

  function readExternalGameStats(candidateKeys, consoleProfile, gameKey) {
    const scoreFields = ['bestScore', 'highScore', 'maxScore', 'score', 'rekord', 'points', 'best'];
    const winFields = ['wins', 'won', 'victories', 'completed', 'wygrane', 'cleared'];
    let score = 0;
    let wins = 0;

    // 1. Próba odczytu ze wspólnego profilu konsoli (jeśli gry raportują centralnie)
    if (consoleProfile && consoleProfile.games && consoleProfile.games[gameKey]) {
      const fromProf = extractNumericBest(consoleProfile.games[gameKey], scoreFields, winFields);
      score = Math.max(score, fromProf.score);
      wins = Math.max(wins, fromProf.wins);
    }

    // 2. Próba odczytu z bezpośrednich kluczy danego kartridża w Storage / localStorage
    if (Array.isArray(candidateKeys)) {
      candidateKeys.forEach((k) => {
        const raw = storageGet(k, null);
        if (raw != null) {
          const parsed = extractNumericBest(raw, scoreFields, winFields);
          score = Math.max(score, parsed.score);
          wins = Math.max(wins, parsed.wins);
        }
      });
    }

    return { score, wins };
  }

  function loadGlobalConsoleProfile() {
    const raw = storageGet(STORAGE_KEYS.GLOBAL_PROFILE, null);
    const base = raw && typeof raw === 'object' ? raw : {};

    // Opcjonalny odczyt z zewnętrznego obiektu rangi konsoli, jeśli istnieje w window
    let extXp = 0;
    let extPr = 0;
    let extBadges = [];
    if (window.MecepyProfile && typeof window.MecepyProfile === 'object') {
      extXp = Number(window.MecepyProfile.xp || window.MecepyProfile.totalXp) || 0;
      extPr = Number(window.MecepyProfile.pr || window.MecepyProfile.points) || 0;
      if (Array.isArray(window.MecepyProfile.badges)) extBadges = window.MecepyProfile.badges.slice();
    }

    const totalXp = Math.max(Number(base.totalXp) || 0, extXp);
    const totalPr = Math.max(Number(base.totalPr) || 0, extPr);
    const gamesPlayed = base.games && typeof base.games === 'object' ? Object.assign({}, base.games) : {};
    const badges = Array.from(new Set([].concat(Array.isArray(base.badges) ? base.badges : [], extBadges)));

    return {
      schemaVersion: SCHEMA_VERSION,
      totalXp,
      totalPr,
      badges,
      games: gamesPlayed,
      manualDlcGrants: Array.isArray(base.manualDlcGrants) ? base.manualDlcGrants.slice() : [],
      updatedAt: base.updatedAt || null
    };
  }

  function saveGlobalConsoleProfile(profile) {
    profile.updatedAt = new Date().toISOString();
    return storageSet(STORAGE_KEYS.GLOBAL_PROFILE, profile);
  }

  function loadKoloniaRecords() {
    const raw = storageGet(STORAGE_KEYS.KOLONIA_RECORDS, null);
    const base = raw && typeof raw === 'object' ? raw : {};
    return {
      bestWave: Math.max(0, Number(base.bestWave) || 0),
      bestScore: Math.max(0, Number(base.bestScore) || 0),
      totalWavesCleared: Math.max(0, Number(base.totalWavesCleared) || 0),
      totalKills: Math.max(0, Number(base.totalKills) || 0),
      totalPlaySec: Math.max(0, Number(base.totalPlaySec) || 0),
      sessionsCompleted: Math.max(0, Number(base.sessionsCompleted) || 0),
      lastPlayedAt: base.lastPlayedAt || null
    };
  }

  function resolveConsoleRank(profile, distinctGamesCount = 1) {
    const xp = Math.max(0, Number(profile && profile.totalXp) || 0);
    const games = Math.max(1, Number(distinctGamesCount) || 1);
    let current = CONSOLE_RANKS[0];

    for (let i = 0; i < CONSOLE_RANKS.length; i++) {
      const r = CONSOLE_RANKS[i];
      if (xp >= r.minXp && games >= r.minDistinctGames) {
        current = r;
      }
    }

    const nextRank = CONSOLE_RANKS.find((r) => r.tier === current.tier + 1) || null;
    return {
      current,
      next: nextRank,
      xp,
      distinctGamesCount: games,
      xpToNext: nextRank ? Math.max(0, nextRank.minXp - xp) : 0,
      needsMoreGamesForNext: nextRank ? Math.max(0, nextRank.minDistinctGames - games) : 0
    };
  }

  // -------------------------------------------------------------------------
  // [04] SILNIK ANTY-EXPLOITOWY XP (PUNKTY/CZAS, SOFT-CAP/MIN, WIELOGROWOŚĆ)
  // -------------------------------------------------------------------------
  function loadAntiFarmLedger() {
    const raw = storageGet(STORAGE_KEYS.GLOBAL_XP_LEDGER, null);
    const base = raw && typeof raw === 'object' ? raw : {};
    return {
      v: SCHEMA_VERSION,
      entries: Array.isArray(base.entries) ? base.entries.slice(-XP_FAIRNESS_CONFIG.MAX_LEDGER_ENTRIES) : [],
      lastPayoutByGame: base.lastPayoutByGame && typeof base.lastPayoutByGame === 'object'
        ? Object.assign({}, base.lastPayoutByGame)
        : {}
    };
  }

  function saveAntiFarmLedger(ledger) {
    ledger.entries = ledger.entries.slice(-XP_FAIRNESS_CONFIG.MAX_LEDGER_ENTRIES);
    return storageSet(STORAGE_KEYS.GLOBAL_XP_LEDGER, ledger);
  }

  function summarizeLedgerWindow(ledger, gameId, nowMs) {
    const hourAgo = nowMs - XP_FAIRNESS_CONFIG.ROLLING_WINDOW_MS;
    const dayAgo = nowMs - XP_FAIRNESS_CONFIG.DIVERSITY_WINDOW_MS;
    let xpThisGameLastHour = 0;
    let totalXpLastHour = 0;
    const distinctGames24h = new Set();

    (ledger.entries || []).forEach((e) => {
      if (!e || !Number.isFinite(e.ts)) return;
      if (e.ts >= dayAgo && e.gameId && e.xp > 0) {
        distinctGames24h.add(e.gameId);
      }
      if (e.ts >= hourAgo) {
        totalXpLastHour += Number(e.xp) || 0;
        if (e.gameId === gameId) {
          xpThisGameLastHour += Number(e.xp) || 0;
        }
      }
    });

    const lastPayoutTs = Number((ledger.lastPayoutByGame && ledger.lastPayoutByGame[gameId]) || 0);
    const cooldownLeftSec = Math.max(0, Math.ceil((lastPayoutTs + XP_FAIRNESS_CONFIG.MIN_PAYOUT_COOLDOWN_SEC * 1000 - nowMs) / 1000));

    return {
      xpThisGameLastHour,
      totalXpLastHour,
      distinctGames24h: Array.from(distinctGames24h),
      distinctGamesCount: distinctGames24h.size,
      cooldownLeftSec
    };
  }

  /**
   * Czysty kalkulator uczciwego XP (anty-exploit / anty-farming).
   *
   * Jak działa wzór:
   *  1. Sesja tutorialu lub gra krótsza niż 25 sekund = 0 XP.
   *  2. Punkty przeliczane są na tempo w czasie (punkty/min) i kompresowane
   *     logarytmicznie — nagłe nabicie milionów punktów w kilka sekund nie
   *     daje przeskoku poziomu.
   *  3. Krótka sesja (< 2 min) podlega kwadratowemu tłumieniu rozgrzewkowemu.
   *  4. Czas bez realnych kamieni milowych (AFK) jest tłumiony do 18%.
   *  5. Twardy sufit XP/min ogranicza maksymalne tempo przyrostu.
   *  6. Miękki i twardy limit godzinny dla jednej gry blokuje farmienie na
   *     jednym zbugowanym tytule, a granie w 2-3 różne gry daje premię (+15%/+30%).
   */
  function evaluateFairXp(params = {}) {
    const nowMs = Number(params.nowMs) || Date.now();
    const gameId = String(params.gameId || GAME_ID);
    const rawScore = Math.max(0, Number(params.rawScore) || 0);
    const activePlaySec = Math.max(0, Number(params.activePlaySec) || 0);
    const milestonesCount = Math.max(0, Number(params.milestonesCount) || 0);
    const difficultyMult = clampNum(params.difficultyMult, 0.7, 1.5, 1.0);
    const isTutorial = Boolean(params.isTutorial);

    const ledger = params.ledger || loadAntiFarmLedger();
    const winStats = summarizeLedgerWindow(ledger, gameId, nowMs);

    if (isTutorial) {
      return {
        xpGranted: 0,
        prGranted: 0,
        blockedReason: 'Poligon tutorialu nie nalicza globalnego XP konsoli.',
        diagnostics: { activePlaySec, rawScore, winStats }
      };
    }

    if (activePlaySec < XP_FAIRNESS_CONFIG.MIN_SESSION_SEC_FOR_ANY_XP) {
      return {
        xpGranted: 0,
        prGranted: 0,
        blockedReason: `Sesja zbyt krótka (${Math.floor(activePlaySec)}s / min. ${XP_FAIRNESS_CONFIG.MIN_SESSION_SEC_FOR_ANY_XP}s) — ochrona przed szybkim farmieniem.`,
        diagnostics: { activePlaySec, rawScore, winStats }
      };
    }

    if (winStats.cooldownLeftSec > 0 && !params.ignoreCooldown) {
      return {
        xpGranted: 0,
        prGranted: 0,
        blockedReason: `Aktywna blokada czasowa między wypłatami XP (pozostało ${winStats.cooldownLeftSec}s).`,
        diagnostics: { activePlaySec, rawScore, winStats }
      };
    }

    const activeMinutes = activePlaySec / 60;

    // 1. Krzywa rozgrzewki dla krótkich gier (pełna wydajność od 2 minut ciągłej gry)
    const warmupRatio = Math.min(1.0, activePlaySec / XP_FAIRNESS_CONFIG.WARMUP_FULL_SEC);
    const warmupFactor = Math.pow(warmupRatio, 1.65);

    // 2. Przeliczenie punktów przez czas (punkty na minutę, silna kompresja logarytmiczna)
    const pointsPerMin = rawScore / Math.max(0.4, activeMinutes);
    const engagementFactor = clampNum(
      0.35 + 0.85 * Math.min(1.0, Math.log10(1 + pointsPerMin / 45) / 1.5),
      0.35,
      1.20,
      0.6
    );

    // 3. Ochrona anty-AFK: wymagane realne zdarzenia/kamienie milowe proporcjonalne do czasu
    const expectedMinMilestones = Math.max(1, Math.floor(activeMinutes / 3.5));
    const activityFactor = milestonesCount <= 0
      ? XP_FAIRNESS_CONFIG.AFK_MILESTONE_PENALTY
      : Math.min(1.0, 0.45 + 0.55 * Math.min(1.0, milestonesCount / expectedMinMilestones));

    // 4. Wyliczenie bazowego XP w czasie z twardym sufitem na minutę
    const uncappedXpPerMin = XP_FAIRNESS_CONFIG.BASE_XP_PER_MIN * engagementFactor * difficultyMult * activityFactor;
    const cappedXpPerMin = Math.min(XP_FAIRNESS_CONFIG.MAX_XP_PER_MIN_HARD_CAP, uncappedXpPerMin);
    const timeScaledXp = activeMinutes * cappedXpPerMin * warmupFactor;

    // 5. Premia wielogrowości (granie w różne gry konsoli w oknie 24h)
    const projectedGames = new Set(winStats.distinctGames24h);
    projectedGames.add(gameId);
    const distinctCount = projectedGames.size;
    let diversityMult = 1.0;
    if (distinctCount >= 3) diversityMult = XP_FAIRNESS_CONFIG.DIVERSITY_BONUS_3_GAMES;
    else if (distinctCount >= 2) diversityMult = XP_FAIRNESS_CONFIG.DIVERSITY_BONUS_2_GAMES;

    // 6. Tłumienie godzinne jednej gry (single-game saturation)
    let saturationMult = 1.0;
    const usedThisHour = winStats.xpThisGameLastHour;
    if (usedThisHour >= XP_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_HARDCAP) {
      saturationMult = 0.0;
    } else if (usedThisHour >= XP_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_SOFTCAP) {
      const span = Math.max(1, XP_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_HARDCAP - XP_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_SOFTCAP);
      const ratio = (usedThisHour - XP_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_SOFTCAP) / span;
      saturationMult = clampNum(1 - ratio * 0.82, 0.12, 1.0, 0.25);
    }

    const remainingHardCap = Math.max(0, XP_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_HARDCAP - usedThisHour);
    const finalXp = Math.min(remainingHardCap, Math.floor(timeScaledXp * diversityMult * saturationMult));
    const finalPr = Math.floor(finalXp * 0.45);

    let note = 'Uczciwy przyrost XP na podstawie czasu i wyników.';
    if (saturationMult === 0) {
      note = 'Osiągnięto godzinny limit XP dla tej gry — zagraj w inną grę z konsoli lub odczekaj okno czasowe.';
    } else if (saturationMult < 1) {
      note = 'Miękki limit godzinny jednej gry zmniejszył przyrost XP. Zmiana gry w konsoli przywraca pełne tempo i daje premię różnorodności.';
    } else if (warmupFactor < 0.99) {
      note = 'Krótka sesja — dłuższa, stabilna gra podnosi mnożnik czasu do 100%.';
    } else if (distinctCount >= 2) {
      note = `Aktywna premia wielogrowości (${distinctCount} gry w ostatnich 24h: x${diversityMult.toFixed(2)}).`;
    }

    return {
      xpGranted: Math.max(0, finalXp),
      prGranted: Math.max(0, finalPr),
      blockedReason: finalXp <= 0 ? note : null,
      note,
      diagnostics: {
        activePlaySec: Math.round(activePlaySec),
        activeMinutes: Math.round(activeMinutes * 100) / 100,
        pointsPerMin: Math.round(pointsPerMin),
        warmupFactor: Math.round(warmupFactor * 100) / 100,
        engagementFactor: Math.round(engagementFactor * 100) / 100,
        activityFactor: Math.round(activityFactor * 100) / 100,
        cappedXpPerMin: Math.round(cappedXpPerMin * 10) / 10,
        diversityMult,
        distinctGames24h: distinctCount,
        saturationMult: Math.round(saturationMult * 100) / 100,
        usedThisGameLastHour: usedThisHour
      }
    };
  }

  /**
   * Zatwierdza i zapisuje uczciwie wyliczone XP w globalnym profilu konsoli
   * oraz w księdze anty-exploitowej, zwracając informacje o ewentualnym
   * awansie rangi i świeżo odblokowanych kluczach DLC.
   */
  function commitSessionXp(params = {}) {
    const nowMs = Number(params.nowMs) || Date.now();
    const gameId = String(params.gameId || GAME_ID);
    const ledger = loadAntiFarmLedger();
    const prevUnlocked = resolveUnlockedDlcKeys();

    const evalRes = evaluateFairXp(Object.assign({}, params, { ledger, nowMs }));
    const profile = loadGlobalConsoleProfile();

    if (evalRes.xpGranted > 0) {
      profile.totalXp += evalRes.xpGranted;
      profile.totalPr += evalRes.prGranted;
      if (!profile.games[gameId]) {
        profile.games[gameId] = { bestScore: 0, wins: 0, totalXp: 0, sessions: 0 };
      }
      const g = profile.games[gameId];
      g.bestScore = Math.max(Number(g.bestScore) || 0, Math.round(Number(params.rawScore) || 0));
      if (params.wonMilestone) g.wins = (Number(g.wins) || 0) + 1;
      g.totalXp = (Number(g.totalXp) || 0) + evalRes.xpGranted;
      g.sessions = (Number(g.sessions) || 0) + 1;
      g.lastPlayedAt = new Date(nowMs).toISOString();

      ledger.entries.push({
        ts: nowMs,
        gameId,
        xp: evalRes.xpGranted,
        sec: Math.round(Number(params.activePlaySec) || 0),
        score: Math.round(Number(params.rawScore) || 0)
      });
      ledger.lastPayoutByGame[gameId] = nowMs;

      saveGlobalConsoleProfile(profile);
      saveAntiFarmLedger(ledger);
    }

    const nextUnlocked = resolveUnlockedDlcKeys();
    const newlyUnlockedKeys = nextUnlocked.filter((k) => prevUnlocked.indexOf(k) === -1);
    const rankInfo = resolveConsoleRank(profile, Math.max(1, Object.keys(profile.games).length));

    return {
      ok: evalRes.xpGranted > 0,
      xpGranted: evalRes.xpGranted,
      prGranted: evalRes.prGranted,
      note: evalRes.note || evalRes.blockedReason,
      diagnostics: evalRes.diagnostics,
      rankInfo,
      newlyUnlockedKeys
    };
  }

  // -------------------------------------------------------------------------
  // [05] KALKULATOR WYNIKU I AKTYWNYCH KAMIENI MILOWYCH DLA KOLONII KRÓLA
  // -------------------------------------------------------------------------
  function computeKoloniaSessionMetrics(session, deltaPlaySec = null) {
    if (!session || typeof session !== 'object') {
      return { rawScore: 0, activePlaySec: 0, milestonesCount: 0, difficultyMult: 1.0, isTutorial: false };
    }
    const eco = session.economy;
    const def = session.defense;
    const world = session.world;

    const wavesCleared = (eco && eco.progress && eco.progress.wavesCleared) || 0;
    const totalKills = (eco && eco.progress && eco.progress.totalKills) || 0;
    const totalBlocks = (eco && eco.progress && eco.progress.totalBlocksBuilt) || 0;
    const totalCrowns = (eco && eco.progress && eco.progress.totalCrownsEarned) || 0;
    const throneRatio = def && def.throne && def.throne.maxHp > 0
      ? clampNum(def.throne.hp / def.throne.maxHp, 0, 1, 1)
      : 1;

    const diff = (world && world.config && world.config.difficulty) || 'normal';
    const diffMult = diff === 'easy' ? 0.85 : (diff === 'hard' ? 1.18 : (diff === 'nightmare' ? 1.35 : 1.0));

    const rawScore = Math.round(
      (wavesCleared * 240 + totalKills * 18 + totalBlocks * 12 + totalCrowns * 0.45) * (0.75 + throneRatio * 0.25) * diffMult
    );

    const activePlaySec = deltaPlaySec != null
      ? Math.max(0, Number(deltaPlaySec) || 0)
      : Math.max(0, (eco && eco.progress && eco.progress.playTimeSec) || 0);

    const milestonesCount = wavesCleared * 2 + Math.floor(totalKills / 6) + Math.floor(totalBlocks / 5);

    return {
      rawScore,
      activePlaySec,
      milestonesCount,
      difficultyMult: diffMult,
      isTutorial: Boolean(session.isTutorialSandbox),
      wavesCleared,
      totalKills
    };
  }

  /**
   * Zapisuje rekordy Kolonii Króla i przyznaje uczciwe XP za odcinek rozgrywki
   * (np. po każdej wygranej fali albo przy zakończeniu wyprawy).
   */
  function reportKoloniaProgress(session, deltaActiveSec, options = {}) {
    if (!session || session.isTutorialSandbox) {
      return { ok: false, xpGranted: 0, note: 'Poligon tutorialu nie raportuje postępu do konsoli.' };
    }

    const metrics = computeKoloniaSessionMetrics(session, deltaActiveSec);
    const records = loadKoloniaRecords();
    records.bestWave = Math.max(records.bestWave, metrics.wavesCleared);
    records.bestScore = Math.max(records.bestScore, metrics.rawScore);
    if (options.waveJustCleared) records.totalWavesCleared += 1;
    records.totalPlaySec += Math.round(metrics.activePlaySec);
    records.lastPlayedAt = new Date().toISOString();
    storageSet(STORAGE_KEYS.KOLONIA_RECORDS, records);

    return commitSessionXp({
      gameId: GAME_ID,
      rawScore: metrics.rawScore,
      activePlaySec: metrics.activePlaySec,
      milestonesCount: metrics.milestonesCount,
      difficultyMult: metrics.difficultyMult,
      isTutorial: false,
      wonMilestone: Boolean(options.waveJustCleared)
    });
  }

  // -------------------------------------------------------------------------
  // [06] ROZWIĄZYWANIE UPRAWNIEŃ DLC I WIDOK PRZEGLĄDU POD MENU (getDlcOverview)
  // -------------------------------------------------------------------------
  function evaluateSingleDlcItem(item, context) {
    if (context.profile.manualDlcGrants.indexOf(item.dlcKey) >= 0) {
      return { unlocked: true, progressText: 'Odblokowane na koncie' };
    }

    if (item.category === 'console_rank') {
      const reqTier = item.requiredRankTier || 2;
      const unlocked = context.rankInfo.current.tier >= reqTier;
      return {
        unlocked,
        progressText: unlocked
          ? `Odblokowane (Ranga ${context.rankInfo.current.tier})`
          : `Aktualna ranga: ${context.rankInfo.current.tier}/${reqTier} (${context.rankInfo.xp} XP)`
      };
    }

    if (item.sourceGame === 'saper') {
      const st = context.saperStats;
      const unlocked = st.score >= item.thresholdScore || st.wins >= item.thresholdWins;
      return {
        unlocked,
        progressText: unlocked
          ? `Zaliczono (Saper: ${st.score} pkt, ${st.wins} wygr.)`
          : `Saper: ${st.score}/${item.thresholdScore} pkt lub ${st.wins}/${item.thresholdWins} wygr.`
      };
    }

    if (item.sourceGame === 'pasjans') {
      const st = context.pasjansStats;
      const unlocked = st.score >= item.thresholdScore || st.wins >= item.thresholdWins;
      return {
        unlocked,
        progressText: unlocked
          ? `Zaliczono (Pasjans: ${st.score} pkt, ${st.wins} rozdań)`
          : `Pasjans: ${st.score}/${item.thresholdScore} pkt lub ${st.wins}/${item.thresholdWins} rozdań`
      };
    }

    return { unlocked: false, progressText: 'Wymaga spełnienia warunku' };
  }

  function buildEvaluationContext() {
    const profile = loadGlobalConsoleProfile();
    const ledger = loadAntiFarmLedger();
    const winStats = summarizeLedgerWindow(ledger, GAME_ID, Date.now());
    const distinctGames = Math.max(
      1,
      Object.keys(profile.games || {}).length,
      winStats.distinctGamesCount
    );
    const rankInfo = resolveConsoleRank(profile, distinctGames);
    const saperStats = readExternalGameStats(STORAGE_KEYS.SAPER_CANDIDATES, profile, 'saper');
    const pasjansStats = readExternalGameStats(STORAGE_KEYS.PASJANS_CANDIDATES, profile, 'pasjans');

    return { profile, ledger, winStats, rankInfo, saperStats, pasjansStats };
  }

  function resolveUnlockedDlcKeys() {
    const ctx = buildEvaluationContext();
    const keys = [];
    DLC_CATALOG.forEach((item) => {
      const res = evaluateSingleDlcItem(item, ctx);
      if (res.unlocked) keys.push(item.dlcKey);
    });
    return keys;
  }

  function isDlcKeyUnlocked(dlcKey) {
    if (!dlcKey) return true;
    return resolveUnlockedDlcKeys().indexOf(dlcKey) >= 0;
  }

  /**
   * Zwraca pełny obiekt widoku używany bezpośrednio przez gra-kolonia-menu.js
   * w zakładce „Dodatki konsoli i DLC”.
   */
  function getDlcOverview() {
    const ctx = buildEvaluationContext();
    const r = ctx.rankInfo;
    const nextPart = r.next
      ? ` | Do rangi ${r.next.tier} (${r.next.name}): ${r.xpToNext} XP`
        + (r.needsMoreGamesForNext > 0 ? ` + zagraj w jeszcze ${r.needsMoreGamesForNext} inną grę` : '')
      : ' | Maksymalna ranga konsoli';

    const items = DLC_CATALOG.map((item) => {
      const ev = evaluateSingleDlcItem(item, ctx);
      return {
        id: item.id,
        dlcKey: item.dlcKey,
        category: item.category,
        title: item.title,
        requirement: item.requirement,
        desc: item.desc,
        unlocked: ev.unlocked,
        progressText: ev.progressText,
        accent: item.accent,
        svgHtml: renderDlcIconSvg(item.icon, ev.unlocked ? item.accent : '#64748b', 20),
        unlocksBlocks: item.unlocksBlocks.slice(),
        unlocksUnits: item.unlocksUnits.slice(),
        unlocksSkins: item.unlocksSkins.slice()
      };
    });

    return {
      rankTier: r.current.tier,
      rankName: r.current.name,
      totalXp: r.xp,
      totalPr: ctx.profile.totalPr,
      distinctGamesCount: r.distinctGamesCount,
      rankLabel: `Poziom ${r.current.tier}: ${r.current.name} (${r.xp} XP, ${ctx.profile.totalPr} PR)${nextPart}`,
      antiExploitNote: `XP konsoli przeliczane jest w czasie (${ctx.winStats.xpThisGameLastHour}/${XP_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_HARDCAP} XP z Kolonii w ostatniej godzinie).`,
      items
    };
  }

  // -------------------------------------------------------------------------
  // [07] SYNCHRONIZACJA DLC Z EKONOMIĄ, JEDNOSTKAMI, KATALOGIEM I SKÓRKAMI
  // -------------------------------------------------------------------------
  function syncDlcToEconomy(economy) {
    const unlockedKeys = resolveUnlockedDlcKeys();
    if (!economy || !economy.progress) return unlockedKeys;

    const merged = Array.from(new Set([].concat(
      Array.isArray(economy.progress.dlcKeys) ? economy.progress.dlcKeys : [],
      unlockedKeys
    )));
    economy.progress.dlcKeys = merged;

    const ecoMod = window.KoloniaEkonomia;
    if (ecoMod && typeof ecoMod.evaluateProgressionUnlocks === 'function') {
      ecoMod.evaluateProgressionUnlocks(economy);
    }
    return merged;
  }

  function getUnlockedSkinsForUnit(unitId) {
    const uMod = window.KoloniaJednostki;
    const keys = resolveUnlockedDlcKeys();
    if (uMod && typeof uMod.getAvailableSkins === 'function') {
      return uMod.getAvailableSkins(unitId, keys);
    }
    return [];
  }

  function getAntiExploitStatus(gameId = GAME_ID) {
    const ledger = loadAntiFarmLedger();
    const stats = summarizeLedgerWindow(ledger, gameId, Date.now());
    return {
      gameId,
      xpLastHour: stats.xpThisGameLastHour,
      softCapHour: XP_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_SOFTCAP,
      hardCapHour: XP_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_HARDCAP,
      distinctGames24h: stats.distinctGames24h,
      distinctGamesCount: stats.distinctGamesCount,
      cooldownLeftSec: stats.cooldownLeftSec,
      isSaturated: stats.xpThisGameLastHour >= XP_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_SOFTCAP
    };
  }

  // -------------------------------------------------------------------------
  // [08] PUBLICZNE API MODUŁU window.KoloniaDLC
  // -------------------------------------------------------------------------
  window[NAMESPACE] = Object.freeze({
    SCHEMA_VERSION,
    GAME_ID,
    CONSOLE_RANKS,
    XP_FAIRNESS_CONFIG,
    DLC_CATALOG,
    renderDlcIconSvg,
    loadGlobalConsoleProfile,
    loadKoloniaRecords,
    resolveConsoleRank,
    evaluateFairXp,
    commitSessionXp,
    computeKoloniaSessionMetrics,
    reportKoloniaProgress,
    resolveUnlockedDlcKeys,
    isDlcKeyUnlocked,
    getDlcOverview,
    syncDlcToEconomy,
    getUnlockedSkinsForUnit,
    getAntiExploitStatus
  });
})();
