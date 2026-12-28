/* ==========================================================================
   MECEPY GRY — Średniowieczna Kolonia Króla: Moduł DLC, Rang i Kroniki
   Plik: gra-kolonia-dlc.js (v10.2 — Etap 7/9: Czysta synchronizacja z
   KoloniaSilnik v10.2 oraz KoloniaGrafika v10.2 [zero martwych odwołań],
   5 pełnych pakietów DLC [Mina + Weteran Saperów + Cech, Posąg Króla,
   Chorąży Dworu, Zakon Żelaznego Muru, Łuk Dworski + Heraldyka],
   ochrona przed dublowaniem statystyk po autozapisie, Kronika Menu
   oraz uczciwy system naliczania PR przez realny czas gry)
   Zależności (opcjonalne): window.GameEngine (Storage), window.MecepyRanks,
                            window.KoloniaSilnik, window.KoloniaGrafika.
   Eksport globalny: window.KoloniaDLC
   ========================================================================== */
(function () {
  'use strict';

  const NAMESPACE = 'KoloniaDLC';
  const SCHEMA_VERSION = 3;
  const GAME_ID = 'kolonia';

  const STORAGE_KEYS = Object.freeze({
    KOLONIA_RECORDS: 'mecepy_kolonia_records_v1',
    RUN_SNAPSHOT:    'mecepy_kolonia_run_snap_v1',
    SAPER_META:      'mecepy_saper_meta_v1',
    PASJANS_META:    'mecepy_pasjans_meta_v1',
    F2048_META:      'mecepy_2048_meta_v1',
    MANUAL_GRANTS:   'mecepy_kolonia_dlc_grants_v1'
  });

  // -------------------------------------------------------------------------
  // [01] KATALOG 5 PAKIETÓW DLC (100% ZGODNY Z SILNIKIEM I GRAFIKĄ v10.2)
  // Progi rang odpowiadają 28 rangom z rangi.js:
  //   index 3 = Srebro I (320 PR)
  //   index 6 = Złoto I (1 000 PR)
  //   index 9 = Platyna I (2 150 PR)
  // -------------------------------------------------------------------------
  const DLC_CATALOG = Object.freeze([
    Object.freeze({
      dlcKey: 'game_saper_master',
      id: 'pack_saper',
      category: 'cross_game',
      sourceGame: 'saper',
      title: 'Mina saperska, Weteran Saperów i Cech',
      requirement: 'Saper: min. 600 pkt rekordu lub 3 wygrane plansze',
      desc: 'Odblokowuje Minę saperską (210 obr. AOE), jednostkę Weterana Saperów (ładunki prochowe z podpaleniem + budowa 2.5x) oraz skórkę Cechu Saperów.',
      unlocksBlocks: Object.freeze(['trap_mine_saper']),
      unlocksUnits: Object.freeze(['dlc_mine_sapper']),
      unlocksSkins: Object.freeze(['sapper_guild']),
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
      title: 'Posąg Króla',
      requirement: 'Ranga globalna konsoli: Srebro I+ (#4/28, 320 PR)',
      desc: 'Odblokowuje złoty Posąg Króla na dziedziniec kolonii (aura +15% szybkości pracy i walki dla wszystkich jednostek). Skórka Królewskiej Gwardii odblokowuje się dodatkowo na Fali 14.',
      unlocksBlocks: Object.freeze(['decor_king_statue']),
      unlocksUnits: Object.freeze([]),
      unlocksSkins: Object.freeze([]),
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
      desc: 'Odblokowuje Chorążego Dworu z tarczą i sztandarem — daje aurę wsparcia oraz okrzyk bojowy już od 1. fali (zanim odblokujesz Dowódcę).',
      unlocksBlocks: Object.freeze([]),
      unlocksUnits: Object.freeze(['dlc_royal_bannerman']),
      unlocksSkins: Object.freeze([]),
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
      desc: 'Odblokowuje mroczną, płytową skórkę Zakonu Żelaznego Muru z błękitnym połyskiem dla wszystkich jednostek.',
      unlocksBlocks: Object.freeze([]),
      unlocksUnits: Object.freeze([]),
      unlocksSkins: Object.freeze(['iron_order']),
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
      title: 'Łuk Dworski i Heraldyka Dworu',
      requirement: 'Pasjans: min. 1 500 pkt rekordu lub 2 wygrane rozdania',
      desc: 'Odblokowuje Łuk Dworski (aura +12% złota z pokonanych wrogów, można stawiać strzelców na koronie) oraz skórkę Heraldyki Dworu.',
      unlocksBlocks: Object.freeze(['decor_card_arch']),
      unlocksUnits: Object.freeze([]),
      unlocksSkins: Object.freeze(['card_noble']),
      icon: 'arch',
      accent: '#c084fc',
      thresholdScore: 1500,
      thresholdWins: 2
    })
  ]);

  // -------------------------------------------------------------------------
  // [02] POMOCNICY I WEKTOROWE IKONY SVG ODZNAK DLC (ZERO EMOJI)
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
  // [03] BEZPIECZNY ODCZYT STORAGE, RANG KONSOLI I REKORDÓW INNYCH GIER
  // -------------------------------------------------------------------------
  function readJsonLS(key, fallback = null) {
    try {
      if (!window.localStorage) return fallback;
      const raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (_err) {
      return fallback;
    }
  }

  function writeJsonLS(key, value) {
    try {
      if (!window.localStorage) return false;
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

    if (window.GameEngine && window.GameEngine.Storage && typeof window.GameEngine.Storage.getGameStats === 'function') {
      const gs = window.GameEngine.Storage.getGameStats(gameId);
      if (gs) {
        score = Math.max(score, Number(gs.bestScore) || 0);
        wins = Math.max(wins, Number(gs.won) || 0);
      }
    }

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
  // [04] TRWAŁY REJESTR REKORDÓW KOLONII KRÓLA (ODZNAKI + KRONIKA MENU)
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
      victoriesCount: Math.max(0, Number(base.victoriesCount) || 0),
      lastPlayedAt: base.lastPlayedAt || null
    };
  }

  function saveKoloniaRecords(records) {
    return writeJsonLS(STORAGE_KEYS.KOLONIA_RECORDS, records);
  }

  function getRunSnapshotKey(session) {
    const cfg = session && session.world && session.world.config;
    if (!cfg || !cfg.seed) return '';
    return `${String(cfg.seed).trim()}|${cfg.difficulty || 'normal'}|${cfg.mapSize || 'standard'}`;
  }

  function readRunSnapshots() {
    const raw = readJsonLS(STORAGE_KEYS.RUN_SNAPSHOT, null);
    return (raw && typeof raw === 'object') ? raw : {};
  }

  function writeRunSnapshots(map) {
    // Ogranicz rozmiar do maks. 12 ostatnich kampanii
    const entries = Object.entries(map || {});
    if (entries.length > 12) {
      entries.sort((a, b) => ((b[1] && b[1].updatedAt) || 0) - ((a[1] && a[1].updatedAt) || 0));
      const trimmed = {};
      for (let i = 0; i < 12; i++) trimmed[entries[i][0]] = entries[i][1];
      return writeJsonLS(STORAGE_KEYS.RUN_SNAPSHOT, trimmed);
    }
    return writeJsonLS(STORAGE_KEYS.RUN_SNAPSHOT, map);
  }

  function clearRunSnapshotFor(session) {
    const key = getRunSnapshotKey(session);
    if (!key) return;
    const snaps = readRunSnapshots();
    if (snaps[key]) {
      delete snaps[key];
      writeRunSnapshots(snaps);
    }
  }

  // -------------------------------------------------------------------------
  // [05] KALKULATOR WYNIKU I RAPORTOWANIE UCZCIWEGO PR PRZEZ REALNY CZAS
  // -------------------------------------------------------------------------
  function computeKoloniaSessionMetrics(session, deltaPlaySec = null) {
    if (!session || typeof session !== 'object') {
      return {
        rawScore: 0,
        activePlaySec: 0,
        movesCount: 0,
        difficultyLevel: 2,
        isTutorial: false,
        wavesCleared: 0,
        totalKills: 0,
        totalBlocksBuilt: 0
      };
    }

    const eco = session.economy;
    const def = session.defense;
    const world = session.world;
    const sil = window.KoloniaSilnik || null;

    const wavesCleared = (eco && eco.progress && eco.progress.wavesCleared) || 0;
    const totalKills = (eco && eco.progress && eco.progress.totalKills) || 0;
    const totalBlocksBuilt = (eco && eco.progress && eco.progress.totalBlocksBuilt) || 0;
    const totalCrowns = (eco && eco.progress && eco.progress.totalCrownsEarned) || 0;
    const throneRatio = def && def.throne && def.throne.maxHp > 0
      ? clampNum(def.throne.hp / def.throne.maxHp, 0, 1, 1)
      : 1;

    const diff = (world && world.config && world.config.difficulty) || 'normal';
    const diffSpec = sil && sil.DIFFICULTIES && sil.DIFFICULTIES[diff] ? sil.DIFFICULTIES[diff] : null;
    const diffMult = diffSpec && Number.isFinite(diffSpec.scoreMult)
      ? diffSpec.scoreMult
      : (diff === 'easy' ? 0.85 : (diff === 'hard' ? 1.35 : 1.0));
    const difficultyLevel = diff === 'easy' ? 1 : (diff === 'hard' ? 3 : 2);

    const rawScore = Math.round(
      (wavesCleared * 240 + totalKills * 18 + totalBlocksBuilt * 12 + totalCrowns * 0.45) *
      (0.75 + throneRatio * 0.25) *
      diffMult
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
    const stStats = session.sessionStats || (session.sessionStats = {});
    const totalSimSec = Math.round((session.economy && session.economy.progress && session.economy.progress.playTimeSec) || 0);

    // Ochrona przed podwójnym doliczeniem zabójstw i budowli po wczytaniu autozapisu
    const snapKey = getRunSnapshotKey(session);
    if (!stStats._dlcWatermarkReady && snapKey) {
      const snaps = readRunSnapshots();
      const prevSnap = snaps[snapKey];
      if (
        prevSnap &&
        metrics.wavesCleared >= (Number(prevSnap.wavesCleared) || 0) &&
        metrics.totalKills >= (Number(prevSnap.totalKills) || 0) &&
        metrics.totalBlocksBuilt >= (Number(prevSnap.totalBlocksBuilt) || 0) &&
        totalSimSec >= (Number(prevSnap.playTimeSec) || 0)
      ) {
        stStats._recordedKills = Math.max(Number(stStats._recordedKills) || 0, Number(prevSnap.totalKills) || 0);
        stStats._recordedBlocks = Math.max(Number(stStats._recordedBlocks) || 0, Number(prevSnap.totalBlocksBuilt) || 0);
      }
      stStats._dlcWatermarkReady = true;
    }

    const prevRecKills = Number(stStats._recordedKills) || 0;
    const prevRecBlocks = Number(stStats._recordedBlocks) || 0;
    const deltaKills = Math.max(0, metrics.totalKills - prevRecKills);
    const deltaBlocks = Math.max(0, metrics.totalBlocksBuilt - prevRecBlocks);
    stStats._recordedKills = Math.max(prevRecKills, metrics.totalKills);
    stStats._recordedBlocks = Math.max(prevRecBlocks, metrics.totalBlocksBuilt);

    records.bestWave = Math.max(records.bestWave, metrics.wavesCleared);
    records.bestScore = Math.max(records.bestScore, metrics.rawScore);
    if (options.waveJustCleared) records.totalWavesCleared += 1;
    records.totalKills += deltaKills;
    records.totalBlocksBuilt += deltaBlocks;
    records.totalPlaySec += Math.round(metrics.activePlaySec);
    if (options.sessionEnded) records.sessionsCompleted += 1;
    if (options.campaignVictory) records.victoriesCount += 1;
    records.lastPlayedAt = new Date().toISOString();
    saveKoloniaRecords(records);

    if (options.sessionEnded) {
      clearRunSnapshotFor(session);
    } else if (snapKey) {
      const snaps = readRunSnapshots();
      snaps[snapKey] = {
        wavesCleared: metrics.wavesCleared,
        totalKills: metrics.totalKills,
        totalBlocksBuilt: metrics.totalBlocksBuilt,
        playTimeSec: totalSimSec,
        updatedAt: Date.now()
      };
      writeRunSnapshots(snaps);
    }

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
        cleanWin: Boolean(options.isPerfectWave),
        winStreak: Math.max(1, metrics.wavesCleared),
        isNewRecord: metrics.rawScore > 0 && metrics.rawScore >= records.bestScore
      });

      const waveShare = options.campaignVictory ? 1.0 : 0.55;
      prGranted = Math.max(0, Math.round((Number(prEval.pr) || 0) * waveShare));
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
      xpGranted: prGranted,
      note,
      rankInfo: readConsoleRankInfo(),
      newlyUnlockedKeys,
      metrics
    };
  }

  // -------------------------------------------------------------------------
  // [06] ROZWIĄZYWANIE UPRAWNIEŃ DLC, PRZEGLĄD I KRONIKA MENU GŁÓWNEGO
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
      records: loadKoloniaRecords(),
      items
    };
  }

  function getMenuChronicleSummary() {
    const r = readConsoleRankInfo();
    const cur = r.current || { index: 0, name: 'Brąz I', primary: '#d98a4e' };
    const totalRanks = (window.MecepyRanks && window.MecepyRanks.RANKS) ? window.MecepyRanks.RANKS.length : 28;
    const rec = loadKoloniaRecords();
    const unlockedKeys = resolveUnlockedDlcKeys();
    const finalWave = (window.KoloniaSilnik && window.KoloniaSilnik.FINAL_WAVE) || 30;

    return {
      rankName: cur.name,
      rankIndex: cur.index,
      totalRanks,
      rankColor: cur.primary || '#e6b85c',
      totalPr: r.pr || 0,
      progressPct: clampNum(r.progressPct, 0, 100, 0),
      neededPR: r.neededPR || 0,
      nextRankName: r.next ? r.next.name : null,
      bestWave: rec.bestWave,
      finalWave,
      bestScore: rec.bestScore,
      totalKills: rec.totalKills,
      totalWavesCleared: rec.totalWavesCleared,
      totalBlocksBuilt: rec.totalBlocksBuilt,
      totalPlaySec: rec.totalPlaySec,
      victoriesCount: rec.victoriesCount,
      unlockedDlcCount: unlockedKeys.length,
      totalDlcCount: DLC_CATALOG.length
    };
  }

  // -------------------------------------------------------------------------
  // [07] SYNCHRONIZACJA DLC I WALIDACJA SPÓJNOŚCI Z SILNIKIEM/GRAFIKĄ v10.2
  // -------------------------------------------------------------------------
  function syncDlcToSession(target) {
    const unlockedKeys = resolveUnlockedDlcKeys();
    if (!target || typeof target !== 'object') return unlockedKeys;

    if (Array.isArray(target.dlcKeys)) {
      target.dlcKeys = unlockedKeys.slice();
    } else if (target.economy && target.economy.progress) {
      target.dlcKeys = unlockedKeys.slice();
    }
    if (target.economy && target.economy.progress) {
      target.economy.progress.dlcKeys = unlockedKeys.slice();
    } else if (target.progress) {
      target.progress.dlcKeys = unlockedKeys.slice();
    }
    return unlockedKeys;
  }

  function getUnlockedSkinsForUnit(waveNumber = 1) {
    const gfx = window.KoloniaGrafika;
    if (!gfx || !Array.isArray(gfx.UNIT_SKINS)) return [];
    const unlocked = resolveUnlockedDlcKeys();
    const w = Math.max(1, Number(waveNumber) || 1);
    return gfx.UNIT_SKINS.filter((sk) => {
      if (sk.dlcKey && unlocked.indexOf(sk.dlcKey) === -1) return false;
      return w >= (sk.unlockWave || 1);
    });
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

  function verifyCatalogLinks() {
    const sil = window.KoloniaSilnik;
    const gfx = window.KoloniaGrafika;
    const missingBlocks = [];
    const missingUnits = [];
    const missingSkins = [];

    DLC_CATALOG.forEach((item) => {
      item.unlocksBlocks.forEach((id) => {
        if (!sil || !sil.BLOCK_MAP || !sil.BLOCK_MAP.has(id)) missingBlocks.push(id);
      });
      item.unlocksUnits.forEach((id) => {
        if (!sil || !sil.UNIT_MAP || !sil.UNIT_MAP.has(id)) missingUnits.push(id);
      });
      item.unlocksSkins.forEach((id) => {
        if (!gfx || !gfx.UNIT_SKIN_MAP || !gfx.UNIT_SKIN_MAP.has(id)) missingSkins.push(id);
      });
    });

    return {
      ok: missingBlocks.length === 0 && missingUnits.length === 0 && missingSkins.length === 0,
      missingBlocks,
      missingUnits,
      missingSkins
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
    getMenuChronicleSummary,
    computeKoloniaSessionMetrics,
    reportKoloniaProgress,
    resolveUnlockedDlcKeys,
    isDlcKeyUnlocked,
    getDlcOverview,
    syncDlcToSession,
    syncDlcToEconomy: syncDlcToSession,
    getUnlockedSkinsForUnit,
    getAntiExploitStatus,
    verifyCatalogLinks
  });
})();
