/* ==========================================================================
   # MODUŁ: gra-kolonia-dlc.js
   # ETAP: Etap 5 — Zapis, DLC i spięcie rdzenia (Waga 5 / Uzupełniająca)
   # ZAKRES: Opcjonalna warstwa dodatków (DLC) spięta bezpośrednio z 28
             rangami globalnymi konsoli (rangi.js / GameEngine.Storage),
             rekordami innych gier (Saper -> Mina Lądowa i Weteran Saperów,
             Pasjans -> Łuk Dworski i Heraldyka Dworska) oraz globalnym,
             anty-exploitowym systemem naliczania PR przez czas aktywnej gry.
             Zapisuje również trwałe statystyki kampanii (mecepy_kolonia_records_v1)
             odczytywane przez 10 dedykowanych odznak w odznaki.js.
   # ZALEŻNOŚCI: Opcjonalnie window.GameEngine (Storage), window.MecepyRanks,
                 window.KoloniaEkonomia, window.KoloniaJednostki oraz
                 window.KoloniaObronaKatalog.
   # SEKCJE:
     - [01] Stałe kluczy zapisu, katalog dodatków DLC i progi rang (rangi.js)
     - [02] Wektorowe ikony SVG odznak DLC (zero emoji)
     - [03] Mostek odczytu rangi konsoli oraz rekordów Sapera i Pasjansa
     - [04] Trwały rejestr rekordów Kolonii Króla (pod odznaki.js)
     - [05] Kalkulator wyniku i raportowanie uczciwego PR przez czas
     - [06] Rozwiązywanie uprawnień DLC i widok przeglądu pod Menu
     - [07] Synchronizacja DLC z ekonomią, jednostkami i skórkami
     - [08] Publiczne API modułu window.KoloniaDLC
   ========================================================================== */
(function () {
  'use strict';

  const NAMESPACE = 'KoloniaDLC';
  const SCHEMA_VERSION = 2;
  const GAME_ID = 'kolonia';

  const STORAGE_KEYS = Object.freeze({
    KOLONIA_RECORDS: 'mecepy_kolonia_records_v1',
    SAPER_META:      'mecepy_saper_meta_v1',
    PASJANS_META:    'mecepy_pasjans_meta_v1',
    F2048_META:      'mecepy_2048_meta_v1',
    MANUAL_GRANTS:   'mecepy_kolonia_dlc_grants_v1'
  });

  // -------------------------------------------------------------------------
  // [01] STAŁE KLUCZY ZAPISU, KATALOG DODATKÓW DLC I PROGI RANG (rangi.js)
  // -------------------------------------------------------------------------
  /**
   * Katalog opcjonalnych dodatków DLC (klucze w 100% zgodne z
   * gra-kolonia-jednostki.js oraz gra-kolonia-obrona-katalog.js).
   * Progi rang odwołują się wprost do 28 rang z rangi.js:
   *   index 3 = Srebro I (320 PR)
   *   index 6 = Złoto I (1000 PR)
   *   index 9 = Platyna I (2150 PR)
   */
  const DLC_CATALOG = Object.freeze([
    Object.freeze({
      dlcKey: 'game_saper_master',
      id: 'pack_saper',
      category: 'cross_game',
      sourceGame: 'saper',
      title: 'Mina Lądowa i Weteran Saperów',
      requirement: 'Saper: min. 600 pkt rekordu lub 3 wygrane plansze',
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
      requirement: 'Ranga globalna konsoli: Srebro I+ (#4/28, 320 PR)',
      desc: 'Odblokowuje prestiżową skórkę Złotej Gwardii Korony dla żołnierzy oraz ozdobny Posąg Króla na dziedziniec kolonii.',
      unlocksBlocks: ['decor_king_statue'],
      unlocksUnits: [],
      unlocksSkins: ['royal_gold'],
      icon: 'crown',
      accent: '#fbbf24',
      requiredRankIndex: 3,
      requiredRankName: 'Srebro I'
    }),
    Object.freeze({
      dlcKey: 'rank_tier_3',
      id: 'pack_rank_3',
      category: 'console_rank',
      sourceGame: 'console',
      title: 'Chorąży Dworu',
      requirement: 'Ranga globalna konsoli: Złoto I+ (#7/28, 1 000 PR)',
      desc: 'Odblokowuje opcjonalną jednostkę Chorążego Dworu niosącego sztandar królewski na murach (alternatywny styl gry bez psucia balansu).',
      unlocksBlocks: [],
      unlocksUnits: ['dlc_royal_bannerman'],
      unlocksSkins: [],
      icon: 'banner',
      accent: '#a78bfa',
      requiredRankIndex: 6,
      requiredRankName: 'Złoto I'
    }),
    Object.freeze({
      dlcKey: 'rank_tier_4',
      id: 'pack_rank_4',
      category: 'console_rank',
      sourceGame: 'console',
      title: 'Zakon Żelaznego Muru',
      requirement: 'Ranga globalna konsoli: Platyna I+ (#10/28, 2 150 PR)',
      desc: 'Odblokowuje mroczną, płytową skórkę Zakonu Żelaznego Muru z przyłbicą dla piechoty i gwardii.',
      unlocksBlocks: [],
      unlocksUnits: [],
      unlocksSkins: ['iron_order'],
      icon: 'shield',
      accent: '#38bdf8',
      requiredRankIndex: 9,
      requiredRankName: 'Platyna I'
    }),
    Object.freeze({
      dlcKey: 'game_pasjans_master',
      id: 'pack_pasjans',
      category: 'cross_game',
      sourceGame: 'pasjans',
      title: 'Heraldyka i Łuk Dworski',
      requirement: 'Pasjans: min. 1 500 pkt rekordu lub 2 wygrane rozdania',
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

  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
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
  // [03] MOSTEK ODCZYTU RANGI KONSOLI ORAZ REKORDÓW SAPERA I PASJANSA
  // -------------------------------------------------------------------------
  function readJsonLS(key, fallback = null) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (_err) {
      return fallback;
    }
  }

  function writeJsonLS(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function readConsoleRankInfo() {
    if (window.GameEngine && window.GameEngine.Storage && typeof window.GameEngine.Storage.getRankInfo === 'function') {
      return window.GameEngine.Storage.getRankInfo();
    }
    if (window.MecepyRanks && typeof window.MecepyRanks.getRankForPR === 'function') {
      return window.MecepyRanks.getRankForPR(0);
    }
    return {
      pr: 0,
      current: { index: 0, id: 'bronze_1', name: 'Brąz I', primary: '#d98a4e', minPR: 0 },
      next: null,
      progressPct: 0,
      neededPR: 0,
      isMax: false
    };
  }

  function readCrossGameStats(gameId, metaStorageKey) {
    let score = 0;
    let wins = 0;

    // 1. Odczyt z centralnego GameEngine.Storage (mecepy_gry_data_v1)
    if (window.GameEngine && window.GameEngine.Storage && typeof window.GameEngine.Storage.getGameStats === 'function') {
      const gs = window.GameEngine.Storage.getGameStats(gameId);
      if (gs) {
        score = Math.max(score, Number(gs.bestScore) || 0);
        wins = Math.max(wins, Number(gs.won) || 0);
      }
    }

    // 2. Odczyt z dedykowanych statystyk kartridża (np. mecepy_saper_meta_v1 / mecepy_pasjans_meta_v1)
    const meta = readJsonLS(metaStorageKey, null);
    if (meta && meta.stats && typeof meta.stats === 'object') {
      let sumModeWins = 0;
      Object.values(meta.stats).forEach((entry) => {
        if (!entry || typeof entry !== 'object') return;
        const sc = Number(entry.bestScore || entry.score || 0);
        const w = Number(entry.won || entry.wins || 0);
        if (sc > score) score = sc;
        sumModeWins += Math.max(0, w);
      });
      if (sumModeWins > wins) wins = sumModeWins;
    }

    return { score: Math.round(score), wins: Math.round(wins) };
  }

  function loadManualGrants() {
    const raw = readJsonLS(STORAGE_KEYS.MANUAL_GRANTS, []);
    return Array.isArray(raw) ? raw.map(String) : [];
  }

  // -------------------------------------------------------------------------
  // [04] TRWAŁY REJESTR REKORDÓW KOLONII KRÓLA (POD odznaki.js)
  // -------------------------------------------------------------------------
  function loadKoloniaRecords() {
    const raw = readJsonLS(STORAGE_KEYS.KOLONIA_RECORDS, null);
    const base = raw && typeof raw === 'object' ? raw : {};
    return {
      bestWave: Math.max(0, Number(base.bestWave) || 0),
      bestScore: Math.max(0, Number(base.bestScore) || 0),
      totalWavesCleared: Math.max(0, Number(base.totalWavesCleared) || 0),
      totalKills: Math.max(0, Number(base.totalKills) || 0),
      totalBlocksBuilt: Math.max(0, Number(base.totalBlocksBuilt) || 0),
      totalPlaySec: Math.max(0, Number(base.totalPlaySec) || 0),
      sessionsCompleted: Math.max(0, Number(base.sessionsCompleted) || 0),
      lastPlayedAt: base.lastPlayedAt || null
    };
  }

  function saveKoloniaRecords(records) {
    return writeJsonLS(STORAGE_KEYS.KOLONIA_RECORDS, records);
  }

  // -------------------------------------------------------------------------
  // [05] KALKULATOR WYNIKU I RAPORTOWANIE UCZCIWEGO PR PRZEZ CZAS
  // -------------------------------------------------------------------------
  function computeKoloniaSessionMetrics(session, deltaPlaySec = null) {
    if (!session || typeof session !== 'object') {
      return { rawScore: 0, activePlaySec: 0, movesCount: 0, difficultyLevel: 2, isTutorial: false, wavesCleared: 0, totalKills: 0, totalBlocksBuilt: 0 };
    }
    const eco = session.economy;
    const def = session.defense;
    const world = session.world;

    const wavesCleared = (eco && eco.progress && eco.progress.wavesCleared) || 0;
    const totalKills = (eco && eco.progress && eco.progress.totalKills) || 0;
    const totalBlocksBuilt = (eco && eco.progress && eco.progress.totalBlocksBuilt) || 0;
    const totalCrowns = (eco && eco.progress && eco.progress.totalCrownsEarned) || 0;
    const throneRatio = def && def.throne && def.throne.maxHp > 0
      ? clampNum(def.throne.hp / def.throne.maxHp, 0, 1, 1)
      : 1;

    const diff = (world && world.config && world.config.difficulty) || 'normal';
    const diffMult = diff === 'easy' ? 0.85 : (diff === 'hard' ? 1.18 : (diff === 'nightmare' ? 1.35 : 1.0));
    const difficultyLevel = diff === 'easy' ? 1 : (diff === 'hard' || diff === 'nightmare' ? 3 : 2);

    const rawScore = Math.round(
      (wavesCleared * 240 + totalKills * 18 + totalBlocksBuilt * 12 + totalCrowns * 0.45) * (0.75 + throneRatio * 0.25) * diffMult
    );

    const activePlaySec = deltaPlaySec != null
      ? Math.max(0, Number(deltaPlaySec) || 0)
      : Math.max(0, (eco && eco.progress && eco.progress.playTimeSec) || 0);

    const movesCount = totalBlocksBuilt + wavesCleared * 6 + Math.floor(totalKills / 2);

    return {
      rawScore,
      activePlaySec,
      movesCount,
      difficultyLevel,
      isTutorial: Boolean(session.isTutorialSandbox),
      wavesCleared,
      totalKills,
      totalBlocksBuilt
    };
  }

  /**
   * Aktualizuje trwałe rekordy Kolonii Króla (odczytywane przez odznaki.js)
   * oraz przyznaje uczciwe punkty PR przez globalny system anty-exploitowy
   * w rangi.js i GameEngine.Storage.addMatchPR.
   */
  function reportKoloniaProgress(session, deltaActiveSec, options = {}) {
    if (!session || session.isTutorialSandbox) {
      return {
        ok: false,
        prGranted: 0,
        xpGranted: 0,
        note: 'Poligon tutorialu nie nalicza globalnych punktów PR konsoli.'
      };
    }

    const metrics = computeKoloniaSessionMetrics(session, deltaActiveSec);
    const records = loadKoloniaRecords();

    // Przyrostowe naliczanie zabójstw i budowli, aby uniknąć podwójnego liczenia między falami
    const stStats = session.sessionStats || (session.sessionStats = {});
    const prevRecKills = Number(stStats._recordedKills) || 0;
    const prevRecBlocks = Number(stStats._recordedBlocks) || 0;
    const deltaKills = Math.max(0, metrics.totalKills - prevRecKills);
    const deltaBlocks = Math.max(0, metrics.totalBlocksBuilt - prevRecBlocks);
    stStats._recordedKills = metrics.totalKills;
    stStats._recordedBlocks = metrics.totalBlocksBuilt;

    records.bestWave = Math.max(records.bestWave, metrics.wavesCleared);
    records.bestScore = Math.max(records.bestScore, metrics.rawScore);
    if (options.waveJustCleared) records.totalWavesCleared += 1;
    records.totalKills += deltaKills;
    records.totalBlocksBuilt += deltaBlocks;
    records.totalPlaySec += Math.round(metrics.activePlaySec);
    if (options.sessionEnded) records.sessionsCompleted += 1;
    records.lastPlayedAt = new Date().toISOString();
    saveKoloniaRecords(records);

    // Wyliczenie uczciwego PR przez rangi.js (punkty przez czas, limit godzinny, wielogrowość)
    let prGranted = 0;
    let note = '';
    const prevUnlocked = resolveUnlockedDlcKeys();
    const rApi = window.MecepyRanks;
    const storage = window.GameEngine && window.GameEngine.Storage;

    if (options.waveJustCleared && rApi && typeof rApi.evaluateMatchPR === 'function') {
      const prEval = rApi.evaluateMatchPR({
        gameId: GAME_ID,
        won: true,
        score: metrics.rawScore,
        timeSec: metrics.activePlaySec,
        moves: Math.max(10, metrics.movesCount),
        difficulty: metrics.difficultyLevel,
        cleanWin: false,
        winStreak: 1,
        isNewRecord: false
      });

      // Skalujemy wypłatę międzyfalową do rozsądnego kawałka (ok. 55% pełnej partii),
      // aby długie kampanie nagradzały każdą obronioną falę bez rozbijania balansu PR
      prGranted = Math.max(0, Math.round((Number(prEval.pr) || 0) * 0.55));
      note = prEval.note || '';

      if (prGranted > 0 && storage && typeof storage.addMatchPR === 'function') {
        storage.addMatchPR(GAME_ID, prGranted, {
          timeSec: metrics.activePlaySec,
          score: metrics.rawScore,
          notify: true
        });
      } else if (storage && typeof storage.syncProgress === 'function') {
        storage.syncProgress({ notify: true });
      }
    } else if (storage && typeof storage.syncProgress === 'function') {
      storage.syncProgress({ notify: true });
    }

    const nextUnlocked = resolveUnlockedDlcKeys();
    const newlyUnlockedKeys = nextUnlocked.filter((k) => prevUnlocked.indexOf(k) === -1);

    return {
      ok: prGranted > 0,
      prGranted,
      xpGranted: prGranted, // Alias zgodności wstecznej
      note,
      rankInfo: readConsoleRankInfo(),
      newlyUnlockedKeys,
      metrics
    };
  }

  // -------------------------------------------------------------------------
  // [06] ROZWIĄZYWANIE UPRAWNIEŃ DLC I WIDOK PRZEGLĄDU POD MENU
  // -------------------------------------------------------------------------
  function buildEvaluationContext() {
    const rankInfo = readConsoleRankInfo();
    const saperStats = readCrossGameStats('saper', STORAGE_KEYS.SAPER_META);
    const pasjansStats = readCrossGameStats('pasjans', STORAGE_KEYS.PASJANS_META);
    const manualGrants = loadManualGrants();
    const fairness = (window.MecepyRanks && typeof window.MecepyRanks.getPrFairnessStatus === 'function')
      ? window.MecepyRanks.getPrFairnessStatus(GAME_ID)
      : { prThisGameHour: 0, softCapHour: 420, hardCapHour: 620, distinctGamesCount: 1, isSoftCapped: false, isHardCapped: false };

    return { rankInfo, saperStats, pasjansStats, manualGrants, fairness };
  }

  function evaluateSingleDlcItem(item, ctx) {
    if (ctx.manualGrants.indexOf(item.dlcKey) >= 0) {
      return { unlocked: true, progressText: 'Odblokowane na koncie' };
    }

    if (item.category === 'console_rank') {
      const curIdx = (ctx.rankInfo && ctx.rankInfo.current) ? ctx.rankInfo.current.index : 0;
      const reqIdx = item.requiredRankIndex || 3;
      const unlocked = curIdx >= reqIdx;
      const curName = (ctx.rankInfo && ctx.rankInfo.current && ctx.rankInfo.current.name) || 'Brąz I';
      return {
        unlocked,
        progressText: unlocked
          ? `Odblokowane (${curName})`
          : `Obecna ranga: ${curName} (#${curIdx + 1}/28) · wymagane: ${item.requiredRankName}`
      };
    }

    if (item.sourceGame === 'saper') {
      const st = ctx.saperStats;
      const unlocked = st.score >= item.thresholdScore || st.wins >= item.thresholdWins;
      return {
        unlocked,
        progressText: unlocked
          ? `Zaliczono (Saper: ${st.score} pkt, ${st.wins} wygr.)`
          : `Saper: ${st.score}/${item.thresholdScore} pkt lub ${st.wins}/${item.thresholdWins} wygr.`
      };
    }

    if (item.sourceGame === 'pasjans') {
      const st = ctx.pasjansStats;
      const unlocked = st.score >= item.thresholdScore || st.wins >= item.thresholdWins;
      return {
        unlocked,
        progressText: unlocked
          ? `Zaliczono (Pasjans: ${st.score} pkt, ${st.wins} wygr.)`
          : `Pasjans: ${st.score}/${item.thresholdScore} pkt lub ${st.wins}/${item.thresholdWins} wygr.`
      };
    }

    return { unlocked: false, progressText: 'Wymaga spełnienia warunku' };
  }

  function resolveUnlockedDlcKeys() {
    const ctx = buildEvaluationContext();
    const keys = [];
    DLC_CATALOG.forEach((item) => {
      if (evaluateSingleDlcItem(item, ctx).unlocked) {
        keys.push(item.dlcKey);
      }
    });
    return keys;
  }

  function isDlcKeyUnlocked(dlcKey) {
    if (!dlcKey) return true;
    return resolveUnlockedDlcKeys().indexOf(dlcKey) >= 0;
  }

  function getDlcOverview() {
    const ctx = buildEvaluationContext();
    const r = ctx.rankInfo;
    const cur = r.current || { index: 0, name: 'Brąz I' };
    const totalRanks = (window.MecepyRanks && window.MecepyRanks.RANKS) ? window.MecepyRanks.RANKS.length : 28;
    const nextPart = r.next
      ? ` · Do ${r.next.name}: ${r.neededPR} PR`
      : ' · Maksymalna ranga konsoli';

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
      rankIndex: cur.index,
      rankName: cur.name,
      totalPr: r.pr || 0,
      rankLabel: `${cur.name} (#${cur.index + 1}/${totalRanks} · ${(r.pr || 0).toLocaleString('pl-PL')} PR)${nextPart}`,
      antiExploitNote: `Anty-exploit PR: ${ctx.fairness.prThisGameHour}/${ctx.fairness.hardCapHour} PR z Kolonii w ostatniej godzinie.`,
      items
    };
  }

  // -------------------------------------------------------------------------
  // [07] SYNCHRONIZACJA DLC Z EKONOMIĄ, JEDNOSTKAMI I SKÓRKAMI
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

  function getAntiExploitStatus() {
    if (window.MecepyRanks && typeof window.MecepyRanks.getPrFairnessStatus === 'function') {
      return window.MecepyRanks.getPrFairnessStatus(GAME_ID);
    }
    return {
      gameId: GAME_ID,
      prThisGameHour: 0,
      softCapHour: 420,
      hardCapHour: 620,
      distinctGames24h: [],
      distinctGamesCount: 1,
      isSoftCapped: false,
      isHardCapped: false
    };
  }

  // -------------------------------------------------------------------------
  // [08] PUBLICZNE API MODUŁU window.KoloniaDLC
  // -------------------------------------------------------------------------
  window[NAMESPACE] = Object.freeze({
    SCHEMA_VERSION,
    GAME_ID,
    DLC_CATALOG,
    renderDlcIconSvg,
    loadKoloniaRecords,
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
