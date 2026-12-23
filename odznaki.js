/* ==========================================================================
   MECEPY GRY — System 114 Odznak (74 Uniwersalne + 40 Dedykowanych)
   Plik: odznaki.js
   Architektura:
     - 32 odznaki jawne (z paskami postępu)
     - 82 odznaki tajne (ukryte do momentu odblokowania — zero zaśmiecania UI)
     - 4 rangi odznak: Brąz (+25 PR), Srebro (+60 PR), Złoto (+130 PR), Platyna (+250 PR)
     - Automatyczny odczyt meta-danych Pasjansa, Sapera, 2048 i Kolonii Króla
   Zero emoji · 100% SVG · Eksport globalny: window.MecepyBadges
   ========================================================================== */
(function () {
  'use strict';

  const TIERS = Object.freeze({
    bronze:   { id: 'bronze',   label: 'Brąz',    pr: 25,  color: '#d98a4e', light: '#f4c095', bg: 'rgba(217, 138, 78, 0.14)' },
    silver:   { id: 'silver',   label: 'Srebro',  pr: 60,  color: '#cbd5e1', light: '#f8fafc', bg: 'rgba(203, 213, 225, 0.14)' },
    gold:     { id: 'gold',     label: 'Złoto',   pr: 130, color: '#fbbf24', light: '#fef08a', bg: 'rgba(251, 191, 36, 0.15)' },
    platinum: { id: 'platinum', label: 'Platyna', pr: 250, color: '#38bdf8', light: '#e0f2fe', bg: 'rgba(56, 189, 248, 0.16)' }
  });

  const SCOPES = Object.freeze({
    universal: { id: 'universal', label: 'Uniwersalne' },
    pasjans:   { id: 'pasjans',   label: 'Pasjans' },
    saper:     { id: 'saper',     label: 'Saper' },
    '2048':    { id: '2048',      label: '2048' },
    kolonia:   { id: 'kolonia',   label: 'Kolonia Króla' }
  });

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function readJsonLS(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function prog(cur, max, suffix = '') {
    const c = Math.max(0, Number(cur) || 0);
    const m = Math.max(1, Number(max) || 1);
    const clamped = Math.min(c, m);
    return {
      cur: clamped,
      max: m,
      pct: Math.round((clamped / m) * 100),
      label: suffix ? `${clamped} / ${m} ${suffix}` : `${clamped} / ${m}`
    };
  }

  // =========================================================================
  // 1. KONTEKST EWALUACJI (UNIWERSALNY + ODCZYT META-DANYCH WSZYSTKICH GIER)
  // =========================================================================
  function buildEvalContext(stats, favorites, gamesList) {
    const s = stats || {};
    const perGame = (s.perGame && typeof s.perGame === 'object') ? s.perGame : {};
    const list = Array.isArray(gamesList) ? gamesList : (Array.isArray(window.GRY_LISTA) ? window.GRY_LISTA : []);
    const activeGames = list.filter((g) => g && g.aktywna !== false);
    const gameById = new Map(list.map((g) => [String(g.id || '').toLowerCase(), g]));

    let distinctPlayed = 0;
    let distinctWon = 0;
    let maxSingleGameWins = 0;
    let sumBestScores = 0;
    let maxSingleScore = 0;
    const wonCategories = new Set();

    Object.entries(perGame).forEach(([gid, entry]) => {
      if (!entry) return;
      const played = Number(entry.played) || 0;
      const won = Number(entry.won) || 0;
      const bestScore = Number(entry.bestScore) || 0;

      if (played > 0) distinctPlayed++;
      if (won > 0) {
        distinctWon++;
        if (won > maxSingleGameWins) maxSingleGameWins = won;
        const meta = gameById.get(gid);
        if (meta && meta.kategoria) wonCategories.add(meta.kategoria);
      }
      if (bestScore > 0) {
        sumBestScores += bestScore;
        if (bestScore > maxSingleScore) maxSingleScore = bestScore;
      }
    });

    const activePlayedCount = activeGames.filter((g) => {
      const e = perGame[String(g.id).toLowerCase()];
      return e && (Number(e.played) || 0) > 0;
    }).length;

    const activeWonCount = activeGames.filter((g) => {
      const e = perGame[String(g.id).toLowerCase()];
      return e && (Number(e.won) || 0) > 0;
    }).length;

    const favCount = favorites instanceof Set
      ? favorites.size
      : (Array.isArray(favorites) ? favorites.length : 0);

    // Odczyt zapisów specyficznych dla 4 kartridży
    const pas = readJsonLS('mecepy_pasjans_meta_v1');
    const pasStats = (pas.stats && typeof pas.stats === 'object') ? pas.stats : {};
    const pasDone = Array.isArray(pas.academyDone) ? pas.academyDone.length : 0;

    const sap = readJsonLS('mecepy_saper_meta_v1');
    const sapStats = (sap.stats && typeof sap.stats === 'object') ? sap.stats : {};

    const f2 = readJsonLS('mecepy_2048_meta_v1');
    const f2Stats = (f2.stats && typeof f2.stats === 'object') ? f2.stats : {};
    const f2Done = Array.isArray(f2.academyDone) ? f2.academyDone.length : 0;

    const kolRec = readJsonLS('mecepy_kolonia_records_v1');
    const kolTut = readJsonLS('mecepy_kolonia_tutorial_progress_v1');
    const kolPerGame = perGame.kolonia || {};
    const kolBestScore = Math.max(Number(kolRec.bestScore) || 0, Number(kolPerGame.bestScore) || 0);

    let f2MaxTile = 0;
    Object.values(f2Stats).forEach((m) => {
      if (m && (Number(m.bestTile) || 0) > f2MaxTile) f2MaxTile = Number(m.bestTile) || 0;
    });

    let sapBest3BVs = 0;
    Object.values(sapStats).forEach((m) => {
      if (m && (Number(m.best3BVs) || 0) > sapBest3BVs) sapBest3BVs = Number(m.best3BVs) || 0;
    });

    const totalPlayed = Number(s.totalPlayed) || 0;
    const totalWon = Number(s.totalWon) || 0;
    const totalTimeSec = Number(s.totalTimeSec) || 0;
    const winRate = totalPlayed > 0 ? Math.round((totalWon / totalPlayed) * 100) : 0;

    return {
      totalPlayed,
      totalWon,
      totalTimeSec,
      winRate,
      distinctPlayed,
      distinctWon,
      maxSingleGameWins,
      sumBestScores,
      maxSingleScore,
      wonCategoriesCount: wonCategories.size,
      activeGamesCount: activeGames.length,
      activePlayedCount,
      activeWonCount,
      favCount,

      // Liczniki globalne z engine.js (z bezpiecznym fallbackiem do 0)
      currentWinStreak: Number(s.currentWinStreak) || 0,
      bestWinStreak: Number(s.bestWinStreak) || 0,
      crossGameWinStreak: Number(s.crossGameWinStreak) || 0,
      recordsBroken: Number(s.recordsBroken) || 0,
      cleanWins: Number(s.cleanWins) || 0,
      fastestWinSec: s.fastestWinSec > 0 ? Number(s.fastestWinSec) : null,
      longestWinSec: Number(s.longestWinSec) || 0,
      maxMovesWin: Number(s.maxMovesWin) || 0,
      nightGames: Number(s.nightGames) || 0,
      morningGames: Number(s.morningGames) || 0,
      weekendWins: Number(s.weekendWins) || 0,
      bestDayStreak: Number(s.bestDayStreak) || 0,
      currentDayStreak: Number(s.currentDayStreak) || 0,
      maxGamesInDay: Number(s.maxGamesInDay) || 0,
      maxWinsInDay: Number(s.maxWinsInDay) || 0,
      rouletteWins: Number(s.rouletteWins) || 0,
      jsonExports: Number(s.jsonExports) || 0,
      comeback3Wins: Number(s.comeback3Wins) || 0,
      comeback5Wins: Number(s.comeback5Wins) || 0,

      // Konteksty 4 kartridży
      pas: { stats: pasStats, academyDone: pasDone },
      sap: { stats: sapStats, best3BVs: sapBest3BVs },
      f2:  { stats: f2Stats, academyDone: f2Done, maxTile: f2MaxTile },
      kol: {
        bestWave: Math.max(0, Number(kolRec.bestWave) || 0),
        totalWavesCleared: Math.max(0, Number(kolRec.totalWavesCleared) || 0),
        totalKills: Math.max(0, Number(kolRec.totalKills) || 0),
        totalBlocksBuilt: Math.max(0, Number(kolRec.totalBlocksBuilt) || 0),
        bestScore: kolBestScore,
        tutorialDone: Boolean(kolTut.completed)
      }
    };
  }

  // =========================================================================
  // 2. DEFINICJA 114 ODZNAK (74 UNIWERSALNE + 40 DEDYKOWANYCH)
  //    32 JAWNYCH (secret: false) · 82 TAJNE (secret: true)
  // =========================================================================
  const BADGE_DEFS = Object.freeze([
    // --- A. ODKRYWCA I BIBLIOTEKA (10: 4 jawne, 6 tajnych) ---
    { id: 'first_play',        name: 'Pierwszy Krok',           desc: 'Rozegraj swoją pierwszą partię w dowolnej grze.',                            tier: 'bronze',   scope: 'universal', icon: 'play',     secret: false, check: (c) => c.totalPlayed >= 1, progress: (c) => prog(c.totalPlayed, 1) },
    { id: 'first_win',         name: 'Pierwsze Zwycięstwo',     desc: 'Wygraj swoją pierwszą partię w bibliotece.',                                 tier: 'bronze',   scope: 'universal', icon: 'star',     secret: false, check: (c) => c.totalWon >= 1, progress: (c) => prog(c.totalWon, 1) },
    { id: 'games_2',           name: 'Podwójny Start',          desc: 'Wypróbuj co najmniej 2 różne gry z konsoli.',                                tier: 'bronze',   scope: 'universal', icon: 'compass',  secret: true,  check: (c) => c.distinctPlayed >= 2 },
    { id: 'explorer',          name: 'Odkrywca Kartridży',      desc: 'Zagraj w co najmniej 3 różne gry z biblioteki.',                             tier: 'bronze',   scope: 'universal', icon: 'compass',  secret: false, check: (c) => c.distinctPlayed >= 3, progress: (c) => prog(c.distinctPlayed, 3, 'gier') },
    { id: 'games_5',           name: 'Kolekcjoner Kartridży',   desc: 'Zagraj w co najmniej 5 różnych gier z biblioteki.',                          tier: 'silver',   scope: 'universal', icon: 'layers',   secret: false, check: (c) => c.distinctPlayed >= 5, progress: (c) => prog(c.distinctPlayed, 5, 'gier') },
    { id: 'games_10',          name: 'Koneser Biblioteki',      desc: 'Zagraj w 10 różnych gier w konsoli MECEPY GRY.',                             tier: 'gold',     scope: 'universal', icon: 'layers',   secret: true,  check: (c) => c.distinctPlayed >= 10 },
    { id: 'all_active_played', name: 'Kompletny Przegląd',      desc: 'Uruchom każdą aktualnie aktywną grę w bibliotece (min. 3).',                 tier: 'silver',   scope: 'universal', icon: 'check',    secret: true,  check: (c) => c.activeGamesCount >= 3 && c.activePlayedCount >= c.activeGamesCount },
    { id: 'all_active_won',    name: 'Mistrz Kolekcji',         desc: 'Wygraj przynajmniej raz w każdej aktywnej grze w bibliotece (min. 3).',      tier: 'gold',     scope: 'universal', icon: 'crown',    secret: true,  check: (c) => c.activeGamesCount >= 3 && c.activeWonCount >= c.activeGamesCount },
    { id: 'cat_3_wins',        name: 'Wszechstronny Gracz',     desc: 'Wygraj co najmniej po jednej partii w 3 różnych kategoriach gier.',          tier: 'silver',   scope: 'universal', icon: 'gem',      secret: false, check: (c) => c.wonCategoriesCount >= 3, progress: (c) => prog(c.wonCategoriesCount, 3, 'kat.') },
    { id: 'cat_5_wins',        name: 'Mistrz Gatunków',         desc: 'Zdobądź zwycięstwo w każdej z 5 kategorii biblioteki.',                      tier: 'platinum', scope: 'universal', icon: 'crown',    secret: true,  check: (c) => c.wonCategoriesCount >= 5 },

    // --- B. AKTYWNOŚĆ I LICZBA PARTII (10: 4 jawne, 6 tajnych) ---
    { id: 'played_5',          name: 'Rozgrzewka',              desc: 'Rozegraj łącznie 5 partii w dowolnych grach.',                               tier: 'bronze',   scope: 'universal', icon: 'play',     secret: false, check: (c) => c.totalPlayed >= 5, progress: (c) => prog(c.totalPlayed, 5) },
    { id: 'played_15',         name: 'W Rytmie Gry',            desc: 'Rozegraj łącznie 15 partii w dowolnych grach.',                              tier: 'bronze',   scope: 'universal', icon: 'play',     secret: true,  check: (c) => c.totalPlayed >= 15 },
    { id: 'played_30',         name: 'Stały Bywalec',           desc: 'Rozegraj łącznie 30 partii w konsoli.',                                      tier: 'silver',   scope: 'universal', icon: 'shield',   secret: false, check: (c) => c.totalPlayed >= 30, progress: (c) => prog(c.totalPlayed, 30) },
    { id: 'played_75',         name: 'Wytrwały Gracz',          desc: 'Rozegraj łącznie 75 partii w konsoli.',                                      tier: 'silver',   scope: 'universal', icon: 'shield',   secret: true,  check: (c) => c.totalPlayed >= 75 },
    { id: 'played_150',        name: 'Weteran Stołu',           desc: 'Rozegraj łącznie 150 partii w dowolnych grach.',                             tier: 'gold',     scope: 'universal', icon: 'medal',    secret: false, check: (c) => c.totalPlayed >= 150, progress: (c) => prog(c.totalPlayed, 150) },
    { id: 'played_300',        name: 'Maratończyk Konsoli',     desc: 'Rozegraj łącznie 300 partii w dowolnych grach.',                             tier: 'gold',     scope: 'universal', icon: 'medal',    secret: true,  check: (c) => c.totalPlayed >= 300 },
    { id: 'played_500',        name: 'Legenda MECEPY',          desc: 'Rozegraj łącznie 500 partii w dowolnych grach.',                             tier: 'platinum', scope: 'universal', icon: 'crown',    secret: false, check: (c) => c.totalPlayed >= 500, progress: (c) => prog(c.totalPlayed, 500) },
    { id: 'played_1000',       name: 'Tysięczny Kartridż',      desc: 'Przekrocz barierę 1 000 rozegranych partii.',                                tier: 'platinum', scope: 'universal', icon: 'crown',    secret: true,  check: (c) => c.totalPlayed >= 1000 },
    { id: 'day_5_games',       name: 'Intensywny Dzień',        desc: 'Rozegraj 5 partii w ciągu jednego dnia.',                                    tier: 'bronze',   scope: 'universal', icon: 'flame',    secret: true,  check: (c) => c.maxGamesInDay >= 5 },
    { id: 'day_15_games',      name: 'Sesja bez Końca',         desc: 'Rozegraj 15 partii w ciągu jednego dnia.',                                   tier: 'silver',   scope: 'universal', icon: 'flame',    secret: true,  check: (c) => c.maxGamesInDay >= 15 },

    // --- C. ZWYCIĘSTWA I SKUTECZNOŚĆ (12: 4 jawne, 8 tajnych) ---
    { id: 'wins_5',            name: 'Pięć Pucharów',           desc: 'Zdobądź łącznie 5 wygranych partii.',                                        tier: 'bronze',   scope: 'universal', icon: 'trophy',   secret: false, check: (c) => c.totalWon >= 5, progress: (c) => prog(c.totalWon, 5) },
    { id: 'wins_10',           name: 'Dwucyfrowy Bilans',       desc: 'Zdobądź łącznie 10 wygranych partii.',                                       tier: 'bronze',   scope: 'universal', icon: 'trophy',   secret: true,  check: (c) => c.totalWon >= 10 },
    { id: 'master_25',         name: 'Mistrz Konsoli',          desc: 'Wygraj łącznie 25 partii w dowolnych grach.',                                tier: 'silver',   scope: 'universal', icon: 'trophy',   secret: false, check: (c) => c.totalWon >= 25, progress: (c) => prog(c.totalWon, 25) },
    { id: 'wins_50',           name: 'Łowca Zwycięstw',         desc: 'Wygraj łącznie 50 partii w dowolnych grach.',                                tier: 'silver',   scope: 'universal', icon: 'medal',    secret: false, check: (c) => c.totalWon >= 50, progress: (c) => prog(c.totalWon, 50) },
    { id: 'wins_100',          name: 'Setka na Koncie',         desc: 'Wygraj łącznie 100 partii w dowolnych grach.',                               tier: 'gold',     scope: 'universal', icon: 'trophy',   secret: false, check: (c) => c.totalWon >= 100, progress: (c) => prog(c.totalWon, 100) },
    { id: 'wins_250',          name: 'Niepowstrzymany',         desc: 'Wygraj łącznie 250 partii w dowolnych grach.',                               tier: 'platinum', scope: 'universal', icon: 'crown',    secret: true,  check: (c) => c.totalWon >= 250 },
    { id: 'wins_500',          name: 'Absolutna Dominacja',     desc: 'Wygraj łącznie 500 partii w dowolnych grach.',                               tier: 'platinum', scope: 'universal', icon: 'crown',    secret: true,  check: (c) => c.totalWon >= 500 },
    { id: 'single_game_10',    name: 'Specjalista',             desc: 'Wygraj 10 partii w jednej wybranej grze.',                                   tier: 'silver',   scope: 'universal', icon: 'target',   secret: true,  check: (c) => c.maxSingleGameWins >= 10 },
    { id: 'single_game_30',    name: 'Ekspert Tytułu',          desc: 'Wygraj 30 partii w jednej wybranej grze.',                                   tier: 'gold',     scope: 'universal', icon: 'target',   secret: true,  check: (c) => c.maxSingleGameWins >= 30 },
    { id: 'winrate_60',        name: 'Solidna Skuteczność',     desc: 'Osiągnij co najmniej 60% wygranych przy min. 15 partiach.',                  tier: 'silver',   scope: 'universal', icon: 'brain',    secret: true,  check: (c) => c.totalPlayed >= 15 && c.winRate >= 60 },
    { id: 'winrate_75',        name: 'Chirurgiczna Precyzja',   desc: 'Osiągnij co najmniej 75% wygranych przy min. 25 partiach.',                  tier: 'gold',     scope: 'universal', icon: 'brain',    secret: true,  check: (c) => c.totalPlayed >= 25 && c.winRate >= 75 },
    { id: 'day_5_wins',        name: 'Złoty Dzień',             desc: 'Wygraj 5 partii w ciągu jednego dnia.',                                      tier: 'silver',   scope: 'universal', icon: 'star',     secret: true,  check: (c) => c.maxWinsInDay >= 5 },

    // --- D. SERIE ZWYCIĘSTW I POWROTY (8: 3 jawne, 5 tajnych) ---
    { id: 'streak_3',          name: 'Gorąca Passa',            desc: 'Wygraj 3 partie z rzędu w dowolnych grach.',                                 tier: 'bronze',   scope: 'universal', icon: 'flame',    secret: false, check: (c) => c.bestWinStreak >= 3, progress: (c) => prog(c.bestWinStreak, 3) },
    { id: 'streak_5',          name: 'Na Fali',                 desc: 'Wygraj 5 partii z rzędu bez porażki.',                                       tier: 'silver',   scope: 'universal', icon: 'flame',    secret: false, check: (c) => c.bestWinStreak >= 5, progress: (c) => prog(c.bestWinStreak, 5) },
    { id: 'streak_10',         name: 'Maszyna do Zwycięstw',    desc: 'Wygraj 10 partii z rzędu bez porażki.',                                      tier: 'gold',     scope: 'universal', icon: 'bolt',     secret: false, check: (c) => c.bestWinStreak >= 10, progress: (c) => prog(c.bestWinStreak, 10) },
    { id: 'streak_15',         name: 'Niedotykalny',            desc: 'Wygraj 15 partii z rzędu bez porażki.',                                      tier: 'gold',     scope: 'universal', icon: 'bolt',     secret: true,  check: (c) => c.bestWinStreak >= 15 },
    { id: 'streak_25',         name: 'Perfekcyjna Seria',       desc: 'Wygraj 25 partii z rzędu bez ani jednej porażki.',                           tier: 'platinum', scope: 'universal', icon: 'crown',    secret: true,  check: (c) => c.bestWinStreak >= 25 },
    { id: 'comeback_3',        name: 'Przełamanie',             desc: 'Wygraj partię bezpośrednio po serii co najmniej 3 porażek.',                 tier: 'bronze',   scope: 'universal', icon: 'shield',   secret: true,  check: (c) => c.comeback3Wins >= 1 },
    { id: 'comeback_5',        name: 'Stalowe Nerwy',           desc: 'Wygraj partię bezpośrednio po serii co najmniej 5 porażek.',                 tier: 'silver',   scope: 'universal', icon: 'shield',   secret: true,  check: (c) => c.comeback5Wins >= 1 },
    { id: 'cross_game_streak', name: 'Zwycięski Wielobój',      desc: 'Wygraj kolejno po sobie w 2 różnych grach bez porażki po drodze.',           tier: 'silver',   scope: 'universal', icon: 'layers',   secret: true,  check: (c) => c.crossGameWinStreak >= 2 },

    // --- E. REKORDY I PUNKTY GLOBALNE (10: 3 jawne, 7 tajnych) ---
    { id: 'record_1',          name: 'Pierwszy Rekord',         desc: 'Ustanów lub pobij swój rekord życiowy w dowolnej grze.',                     tier: 'bronze',   scope: 'universal', icon: 'star',     secret: false, check: (c) => c.recordsBroken >= 1, progress: (c) => prog(c.recordsBroken, 1) },
    { id: 'record_5',          name: 'Łowca Rekordów',          desc: 'Pobij własny rekord życiowy łącznie 5 razy.',                                tier: 'silver',   scope: 'universal', icon: 'target',   secret: false, check: (c) => c.recordsBroken >= 5, progress: (c) => prog(c.recordsBroken, 5) },
    { id: 'record_15',         name: 'Przełamywanie Barier',    desc: 'Pobij własny rekord życiowy łącznie 15 razy.',                               tier: 'silver',   scope: 'universal', icon: 'target',   secret: true,  check: (c) => c.recordsBroken >= 15 },
    { id: 'record_40',         name: 'Perfekcjonista',          desc: 'Pobij własny rekord życiowy łącznie 40 razy.',                               tier: 'gold',     scope: 'universal', icon: 'gem',      secret: false, check: (c) => c.recordsBroken >= 40, progress: (c) => prog(c.recordsBroken, 40) },
    { id: 'record_100',        name: 'Wieczny Progres',         desc: 'Pobij własny rekord życiowy łącznie 100 razy.',                              tier: 'platinum', scope: 'universal', icon: 'gem',      secret: true,  check: (c) => c.recordsBroken >= 100 },
    { id: 'sum_score_5k',      name: 'Pierwsze Tysiące',        desc: 'Osiągnij łączną sumę rekordów punktowych min. 5 000 pkt.',                   tier: 'bronze',   scope: 'universal', icon: 'medal',    secret: true,  check: (c) => c.sumBestScores >= 5000 },
    { id: 'sum_score_15k',     name: 'Wysoka Poprzeczka',       desc: 'Osiągnij łączną sumę rekordów punktowych min. 15 000 pkt.',                  tier: 'silver',   scope: 'universal', icon: 'medal',    secret: false, check: (c) => c.sumBestScores >= 15000, progress: (c) => prog(c.sumBestScores, 15000, 'pkt') },
    { id: 'sum_score_50k',     name: 'Kolekcjoner Punktów',     desc: 'Osiągnij łączną sumę rekordów punktowych min. 50 000 pkt.',                  tier: 'gold',     scope: 'universal', icon: 'trophy',   secret: true,  check: (c) => c.sumBestScores >= 50000 },
    { id: 'sum_score_150k',    name: 'Skarbiec Rekordów',       desc: 'Osiągnij łączną sumę rekordów punktowych min. 150 000 pkt.',                 tier: 'platinum', scope: 'universal', icon: 'crown',    secret: true,  check: (c) => c.sumBestScores >= 150000 },
    { id: 'single_score_10k',  name: 'Pięć Cyfr',               desc: 'Zdobądź co najmniej 10 000 pkt w pojedynczym rekordzie gry.',                tier: 'gold',     scope: 'universal', icon: 'bolt',     secret: true,  check: (c) => c.maxSingleScore >= 10000 },

    // --- F. CZYSTA GRA, TEMPO I STYL (10: 3 jawne, 7 tajnych) ---
    { id: 'clean_1',           name: 'Bez Podpórek',            desc: 'Wygraj partię bez użycia Pomocy (H) ani Cofania (Ctrl+Z).',                  tier: 'bronze',   scope: 'universal', icon: 'brain',    secret: false, check: (c) => c.cleanWins >= 1, progress: (c) => prog(c.cleanWins, 1) },
    { id: 'clean_10',          name: 'Czysty Umysł',            desc: 'Wygraj 10 partii bez użycia Pomocy i Cofania.',                              tier: 'silver',   scope: 'universal', icon: 'brain',    secret: false, check: (c) => c.cleanWins >= 10, progress: (c) => prog(c.cleanWins, 10) },
    { id: 'clean_30',          name: 'Żelazna Logika',          desc: 'Wygraj 30 partii bez użycia Pomocy i Cofania.',                              tier: 'gold',     scope: 'universal', icon: 'shield',   secret: true,  check: (c) => c.cleanWins >= 30 },
    { id: 'clean_75',          name: 'Absolutna Samodzielność', desc: 'Wygraj 75 partii bez użycia Pomocy i Cofania.',                              tier: 'platinum', scope: 'universal', icon: 'crown',    secret: true,  check: (c) => c.cleanWins >= 75 },
    { id: 'speed_120',         name: 'Błyskawica',              desc: 'Wygraj dowolną partię w czasie poniżej 2 minut.',                            tier: 'bronze',   scope: 'universal', icon: 'bolt',     secret: false, check: (c) => c.fastestWinSec !== null && c.fastestWinSec <= 120 },
    { id: 'speed_60',          name: 'Sprinter',                desc: 'Wygraj dowolną partię w czasie poniżej 60 sekund.',                          tier: 'silver',   scope: 'universal', icon: 'bolt',     secret: true,  check: (c) => c.fastestWinSec !== null && c.fastestWinSec <= 60 },
    { id: 'speed_30',          name: 'Szybciej niż Myśl',       desc: 'Wygraj dowolną partię w czasie poniżej 30 sekund.',                          tier: 'gold',     scope: 'universal', icon: 'bolt',     secret: true,  check: (c) => c.fastestWinSec !== null && c.fastestWinSec <= 30 },
    { id: 'marathon_10m',      name: 'Cierpliwy Strateg',       desc: 'Wygraj partię trwającą co najmniej 10 minut.',                               tier: 'bronze',   scope: 'universal', icon: 'clock',    secret: true,  check: (c) => c.longestWinSec >= 600 },
    { id: 'marathon_20m',      name: 'Głęboka Koncentracja',    desc: 'Wygraj partię trwającą co najmniej 20 minut.',                               tier: 'silver',   scope: 'universal', icon: 'clock',    secret: true,  check: (c) => c.longestWinSec >= 1200 },
    { id: 'moves_150_win',     name: 'Długa Rozgrywka',         desc: 'Wygraj partię po wykonaniu co najmniej 150 ruchów.',                         tier: 'silver',   scope: 'universal', icon: 'layers',   secret: true,  check: (c) => c.maxMovesWin >= 150 },

    // --- G. CZAS, REGULARNOŚĆ, NAWYKI I KONSOLA (14: 3 jawne, 11 tajnych) ---
    { id: 'time_30',           name: 'Pół Godziny przy Stole',  desc: 'Spędź łącznie 30 minut w aktywnej rozgrywce.',                               tier: 'bronze',   scope: 'universal', icon: 'clock',    secret: false, check: (c) => c.totalTimeSec >= 1800, progress: (c) => prog(Math.floor(c.totalTimeSec / 60), 30, 'min') },
    { id: 'time_2h',           name: 'Dwie Godziny w Grze',     desc: 'Spędź łącznie 2 godziny w aktywnej rozgrywce.',                              tier: 'silver',   scope: 'universal', icon: 'clock',    secret: false, check: (c) => c.totalTimeSec >= 7200, progress: (c) => prog(Math.floor(c.totalTimeSec / 60), 120, 'min') },
    { id: 'time_10h',          name: 'Weteran Godzinowy',       desc: 'Spędź łącznie 10 godzin w aktywnej rozgrywce.',                              tier: 'gold',     scope: 'universal', icon: 'clock',    secret: true,  check: (c) => c.totalTimeSec >= 36000 },
    { id: 'time_25h',          name: 'Drugi Dom',               desc: 'Spędź łącznie 25 godzin w aktywnej rozgrywce.',                              tier: 'platinum', scope: 'universal', icon: 'crown',    secret: true,  check: (c) => c.totalTimeSec >= 90000 },
    { id: 'days_3_streak',     name: 'Codzienny Rytuał',        desc: 'Rozegraj partię przez 3 kolejne dni z rzędu.',                               tier: 'silver',   scope: 'universal', icon: 'calendar', secret: false, check: (c) => c.bestDayStreak >= 3, progress: (c) => prog(c.bestDayStreak, 3, 'dni') },
    { id: 'days_7_streak',     name: 'Tydzień w Formie',        desc: 'Rozegraj partię przez 7 kolejnych dni z rzędu.',                             tier: 'gold',     scope: 'universal', icon: 'calendar', secret: true,  check: (c) => c.bestDayStreak >= 7 },
    { id: 'days_14_streak',    name: 'Dwutygodniowy Nawyk',     desc: 'Rozegraj partię przez 14 kolejnych dni z rzędu.',                            tier: 'gold',     scope: 'universal', icon: 'calendar', secret: true,  check: (c) => c.bestDayStreak >= 14 },
    { id: 'days_30_streak',    name: 'Miesiąc bez Przerwy',     desc: 'Rozegraj partię przez 30 kolejnych dni z rzędu.',                            tier: 'platinum', scope: 'universal', icon: 'calendar', secret: true,  check: (c) => c.bestDayStreak >= 30 },
    { id: 'night_owl',         name: 'Nocny Marek',             desc: 'Ukończ partię w godzinach nocnych (00:00–04:59).',                           tier: 'bronze',   scope: 'universal', icon: 'moon',     secret: true,  check: (c) => c.nightGames >= 1 },
    { id: 'early_bird',        name: 'Ranny Ptaszek',           desc: 'Ukończ partię wczesnym rankiem (05:00–07:59).',                              tier: 'bronze',   scope: 'universal', icon: 'sun',      secret: true,  check: (c) => c.morningGames >= 1 },
    { id: 'weekend_win',       name: 'Weekendowy Relaks',       desc: 'Wygraj partię w sobotę lub niedzielę.',                                      tier: 'bronze',   scope: 'universal', icon: 'star',     secret: true,  check: (c) => c.weekendWins >= 1 },
    { id: 'fav_curator',       name: 'Kurator Ulubionych',      desc: 'Dodaj co najmniej 2 gry do swoich Ulubionych.',                              tier: 'bronze',   scope: 'universal', icon: 'heart',    secret: true,  check: (c) => c.favCount >= 2 },
    { id: 'roulette_win',      name: 'Szczęście w Ruletce',     desc: 'Wylosuj grę przyciskiem Losuj (Ruletka) i wygraj tę partię.',                tier: 'silver',   scope: 'universal', icon: 'compass',  secret: true,  check: (c) => c.rouletteWins >= 1 },
    { id: 'json_backup',       name: 'Przezorny Archiwista',    desc: 'Wyeksportuj kopię zapasową swoich postępów do pliku JSON.',                  tier: 'bronze',   scope: 'universal', icon: 'save',     secret: true,  check: (c) => c.jsonExports >= 1 },

    // --- H. DEDYKOWANE: PASJANS — KOLEKCJA 6 W 1 (10: 2 jawne, 8 tajnych) ---
    { id: 'sol_klondike_win',  name: 'Klasyk Stołu',            desc: 'Wygraj partię w Pasjansie Klondike.',                                        tier: 'bronze',   scope: 'pasjans',   icon: 'cards',    secret: false, check: (c) => ((c.pas.stats.klondike && c.pas.stats.klondike.won) || 0) >= 1, progress: (c) => prog((c.pas.stats.klondike && c.pas.stats.klondike.won) || 0, 1) },
    { id: 'sol_academy_all',   name: 'Dyplom Karciany',         desc: 'Ukończ wszystkie 6 lekcji Akademii Pasjansa.',                               tier: 'silver',   scope: 'pasjans',   icon: 'cap',      secret: false, check: (c) => c.pas.academyDone >= 6, progress: (c) => prog(c.pas.academyDone, 6, 'lekcji') },
    { id: 'sol_academy_first', name: 'Pierwsza Lekcja Kart',    desc: 'Ukończ swoją pierwszą lekcję w Akademii Pasjansa.',                          tier: 'bronze',   scope: 'pasjans',   icon: 'cap',      secret: true,  check: (c) => c.pas.academyDone >= 1 },
    { id: 'sol_freecell_win',  name: 'Strateg FreeCell',        desc: 'Wygraj partię w trybie FreeCell.',                                           tier: 'silver',   scope: 'pasjans',   icon: 'cards',    secret: true,  check: (c) => ((c.pas.stats.freecell && c.pas.stats.freecell.won) || 0) >= 1 },
    { id: 'sol_spider_win',    name: 'Poskramiacz Pająka',      desc: 'Wygraj partię w Pasjansie Pająk (Spider).',                                  tier: 'gold',     scope: 'pasjans',   icon: 'cards',    secret: true,  check: (c) => ((c.pas.stats.spider && c.pas.stats.spider.won) || 0) >= 1 },
    { id: 'sol_tripeaks_win',  name: 'Zdobywca Szczytów',       desc: 'Oczyść wszystkie trzy szczyty w TriPeaks.',                                  tier: 'bronze',   scope: 'pasjans',   icon: 'cards',    secret: true,  check: (c) => ((c.pas.stats.tripeaks && c.pas.stats.tripeaks.won) || 0) >= 1 },
    { id: 'sol_pyramid_win',   name: 'Architekt Piramidy',      desc: 'Rozbierz całą Piramidę sumując pary do 13.',                                 tier: 'silver',   scope: 'pasjans',   icon: 'cards',    secret: true,  check: (c) => ((c.pas.stats.pyramid && c.pas.stats.pyramid.won) || 0) >= 1 },
    { id: 'sol_all_classics',  name: 'Mistrz Talii',            desc: 'Wygraj co najmniej raz w każdym z 5 klasycznych trybów Pasjansa.',           tier: 'gold',     scope: 'pasjans',   icon: 'crown',    secret: true,  check: (c) => ['klondike', 'spider', 'freecell', 'tripeaks', 'pyramid'].every((k) => ((c.pas.stats[k] && c.pas.stats[k].won) || 0) >= 1) },
    { id: 'sol_inf_wave3',     name: 'Fala za Falą',            desc: 'Dotrzyj co najmniej do Fali #3 w MECEPY INFINITE.',                          tier: 'silver',   scope: 'pasjans',   icon: 'flame',    secret: true,  check: (c) => ((c.pas.stats.infinite && c.pas.stats.infinite.bestWave) || 0) >= 3 },
    { id: 'sol_inf_master',    name: 'Nieskończony Wędrowiec',  desc: 'Dotrzyj do Fali #6 lub osiągnij Combo x10 w MECEPY INFINITE.',               tier: 'platinum', scope: 'pasjans',   icon: 'crown',    secret: true,  check: (c) => ((c.pas.stats.infinite && c.pas.stats.infinite.bestWave) || 0) >= 6 || ((c.pas.stats.infinite && c.pas.stats.infinite.bestCombo) || 0) >= 10 },

    // --- I. DEDYKOWANE: SAPER — EDYCJA TAKTYCZNA (10: 2 jawne, 8 tajnych) ---
    { id: 'sap_classic_win',   name: 'Saper Polowy',            desc: 'Oczyść planszę w trybie Klasycznym Sapera.',                                 tier: 'bronze',   scope: 'saper',     icon: 'mine',     secret: false, check: (c) => ((c.sap.stats.classic && c.sap.stats.classic.won) || 0) >= 1, progress: (c) => prog((c.sap.stats.classic && c.sap.stats.classic.won) || 0, 1) },
    { id: 'sap_sector_3',      name: 'Zwiadowca Sektora',       desc: 'Dotrzyj co najmniej do Sektora #3 w MECEPY SEKTOR.',                         tier: 'silver',   scope: 'saper',     icon: 'target',   secret: false, check: (c) => ((c.sap.stats.sector && c.sap.stats.sector.bestSector) || 0) >= 3, progress: (c) => prog((c.sap.stats.sector && c.sap.stats.sector.bestSector) || 0, 3, 'sekt.') },
    { id: 'sap_tutorial_win',  name: 'Zaliczenie Poligonu',     desc: 'Ukończ lekcję w Akademii Sapera.',                                           tier: 'bronze',   scope: 'saper',     icon: 'cap',      secret: true,  check: (c) => ((c.sap.stats.tutorial && c.sap.stats.tutorial.won) || 0) >= 1 },
    { id: 'sap_noguess_win',   name: 'Czysta Dedukcja',         desc: 'Wygraj partię w trybie Czysta Logika (No-Guess).',                           tier: 'silver',   scope: 'saper',     icon: 'brain',    secret: true,  check: (c) => ((c.sap.stats.noguess && c.sap.stats.noguess.won) || 0) >= 1 },
    { id: 'sap_hex_win',       name: 'Sześciokątny Zmysł',      desc: 'Oczyść sześciokątną planszę w trybie Saper Hex.',                            tier: 'silver',   scope: 'saper',     icon: 'mine',     secret: true,  check: (c) => ((c.sap.stats.hex && c.sap.stats.hex.won) || 0) >= 1 },
    { id: 'sap_cube_win',      name: 'Władca Sześcianu',        desc: 'Odminuj wszystkie 6 kolorowych ścianek w Kostce 3D.',                        tier: 'gold',     scope: 'saper',     icon: 'cube',     secret: true,  check: (c) => ((c.sap.stats.cube && c.sap.stats.cube.won) || 0) >= 1 },
    { id: 'sap_sector_6',      name: 'Saper Ekspedycyjny',      desc: 'Dotrzyj co najmniej do Sektora #6 w MECEPY SEKTOR.',                         tier: 'gold',     scope: 'saper',     icon: 'shield',   secret: true,  check: (c) => ((c.sap.stats.sector && c.sap.stats.sector.bestSector) || 0) >= 6 },
    { id: 'sap_sector_10',     name: 'Niezniszczalny Saper',    desc: 'Dotrzyj co najmniej do Sektora #10 w MECEPY SEKTOR.',                        tier: 'platinum', scope: 'saper',     icon: 'crown',    secret: true,  check: (c) => ((c.sap.stats.sector && c.sap.stats.sector.bestSector) || 0) >= 10 },
    { id: 'sap_fast_classic',  name: 'Refleks Sapera',          desc: 'Wygraj klasycznego Sapera w czasie poniżej 45 sekund.',                      tier: 'gold',     scope: 'saper',     icon: 'bolt',     secret: true,  check: (c) => Boolean(c.sap.stats.classic && c.sap.stats.classic.bestTime !== null && c.sap.stats.classic.bestTime <= 45) },
    { id: 'sap_3bvs_pro',      name: 'Szybkie Oko',             desc: 'Osiągnij tempo co najmniej 1.50 3BV/s w wygranej partii Sapera.',            tier: 'platinum', scope: 'saper',     icon: 'bolt',     secret: true,  check: (c) => c.sap.best3BVs >= 1.5 },

    // --- J. DEDYKOWANE: 2048 — EDYCJA FUZJI (10: 2 jawne, 8 tajnych) ---
    { id: 'f2_tile_1024',      name: 'Pół Drogi do Szczytu',    desc: 'Zbuduj kafelek 1024 w dowolnym trybie 2048.',                                tier: 'bronze',   scope: '2048',      icon: 'grid',     secret: false, check: (c) => c.f2.maxTile >= 1024, progress: (c) => prog(c.f2.maxTile, 1024) },
    { id: 'f2_tile_2048',      name: 'Pierwsze 2048',           desc: 'Zbuduj kafelek 2048 w dowolnym trybie gry.',                                 tier: 'silver',   scope: '2048',      icon: 'grid',     secret: false, check: (c) => c.f2.maxTile >= 2048, progress: (c) => prog(c.f2.maxTile, 2048) },
    { id: 'f2_academy_all',    name: 'Architekt Łańcucha',      desc: 'Ukończ wszystkie 3 lekcje Akademii 2048.',                                   tier: 'silver',   scope: '2048',      icon: 'cap',      secret: true,  check: (c) => c.f2.academyDone >= 3 },
    { id: 'f2_tile_4096',      name: 'Ponad Limit',             desc: 'Zbuduj kafelek 4096 lub wyższy po kontynuacji gry.',                         tier: 'platinum', scope: '2048',      icon: 'crown',    secret: true,  check: (c) => c.f2.maxTile >= 4096 },
    { id: 'f2_fibo_987',       name: 'Złoty Ciąg',              desc: 'Osiągnij kafelek co najmniej 987 w trybie Fibonacci.',                       tier: 'silver',   scope: '2048',      icon: 'gem',      secret: true,  check: (c) => ((c.f2.stats.fibonacci && c.f2.stats.fibonacci.bestTile) || 0) >= 987 },
    { id: 'f2_fibo_win',       name: 'Mistrz Fibonacciego',     desc: 'Osiągnij kafelek 2584 w trybie Fibonacci.',                                  tier: 'gold',     scope: '2048',      icon: 'gem',      secret: true,  check: (c) => ((c.f2.stats.fibonacci && c.f2.stats.fibonacci.bestTile) || 0) >= 2584 },
    { id: 'f2_hex_512',        name: 'Sześć Osi Fuzji',         desc: 'Zbuduj kafelek co najmniej 512 w trybie 2048 Hex.',                          tier: 'silver',   scope: '2048',      icon: 'grid',     secret: true,  check: (c) => ((c.f2.stats.hex && c.f2.stats.hex.bestTile) || 0) >= 512 },
    { id: 'f2_cube_512',       name: 'Wielowymiarowa Fuzja',    desc: 'Zbuduj kafelek co najmniej 512 w Sześcianie 3x3x3.',                         tier: 'gold',     scope: '2048',      icon: 'cube',     secret: true,  check: (c) => ((c.f2.stats.cube && c.f2.stats.cube.bestTile) || 0) >= 512 },
    { id: 'f2_fusion_15k',     name: 'Alchemik Fuzji',          desc: 'Zdobądź co najmniej 15 000 pkt w trybie MECEPY FUZJA.',                      tier: 'gold',     scope: '2048',      icon: 'bolt',     secret: true,  check: (c) => ((c.f2.stats.fusion && c.f2.stats.fusion.bestScore) || 0) >= 15000 },
    { id: 'f2_fusion_40k',     name: 'Władca Osobliwości',      desc: 'Zdobądź co najmniej 40 000 pkt w trybie MECEPY FUZJA.',                      tier: 'platinum', scope: '2048',      icon: 'crown',    secret: true,  check: (c) => ((c.f2.stats.fusion && c.f2.stats.fusion.bestScore) || 0) >= 40000 },

    // --- K. DEDYKOWANE: ŚREDNIOWIECZNA KOLONIA KRÓLA (10: 2 jawne, 8 tajnych) ---
    { id: 'kol_wave_1',        name: 'Pierwsza Obrona Murów',   desc: 'Odeprzyj pierwszą falę najeźdźców w Średniowiecznej Kolonii Króla.',         tier: 'bronze',   scope: 'kolonia',   icon: 'castle',   secret: false, check: (c) => c.kol.bestWave >= 1 || c.kol.totalWavesCleared >= 1, progress: (c) => prog(Math.max(c.kol.bestWave, c.kol.totalWavesCleared), 1, 'fala') },
    { id: 'kol_wave_5',        name: 'Kasztelan Bastionu',      desc: 'Odeprzyj co najmniej 5 fal i przeżyj pierwszy szturm bossa w jednej grze.',  tier: 'silver',   scope: 'kolonia',   icon: 'castle',   secret: false, check: (c) => c.kol.bestWave >= 5, progress: (c) => prog(c.kol.bestWave, 5, 'fal') },
    { id: 'kol_tutorial',      name: 'Absolwent Poligonu',      desc: 'Ukończ wszystkie lekcje interaktywnego tutorialu Kolonii Króla.',            tier: 'bronze',   scope: 'kolonia',   icon: 'cap',      secret: true,  check: (c) => c.kol.tutorialDone },
    { id: 'kol_wave_10',       name: 'Niezłomna Cytadela',      desc: 'Odeprzyj co najmniej 10 fal w jednej kampanii Kolonii Króla.',               tier: 'gold',     scope: 'kolonia',   icon: 'shield',   secret: true,  check: (c) => c.kol.bestWave >= 10 },
    { id: 'kol_wave_20',       name: 'Legenda Korony',          desc: 'Przetrwaj 20 fal i przechytrz w pełni rozwinięte adaptacyjne AI wrogów.',    tier: 'platinum', scope: 'kolonia',   icon: 'crown',    secret: true,  check: (c) => c.kol.bestWave >= 20 },
    { id: 'kol_kills_100',     name: 'Strażnik Wschodniej Bramy', desc: 'Pokonaj łącznie 100 najeźdźców pod murami swoich kolonii.',                tier: 'bronze',   scope: 'kolonia',   icon: 'target',   secret: true,  check: (c) => c.kol.totalKills >= 100 },
    { id: 'kol_kills_500',     name: 'Młot na Oblężników',      desc: 'Pokonaj łącznie 500 najeźdźców w historii swoich kampanii.',                 tier: 'gold',     scope: 'kolonia',   icon: 'flame',    secret: true,  check: (c) => c.kol.totalKills >= 500 },
    { id: 'kol_builder_50',    name: 'Królewski Budowniczy',    desc: 'Wznieś łącznie 50 konstrukcji obronnych lub budynków kolonii.',              tier: 'silver',   scope: 'kolonia',   icon: 'castle',   secret: true,  check: (c) => c.kol.totalBlocksBuilt >= 50 },
    { id: 'kol_score_5k',      name: 'Złoty Skarbiec',          desc: 'Osiągnij wynik co najmniej 5 000 pkt w pojedynczej kampanii Kolonii.',       tier: 'silver',   scope: 'kolonia',   icon: 'medal',    secret: true,  check: (c) => c.kol.bestScore >= 5000 },
    { id: 'kol_score_20k',     name: 'Imperator Twierdzy',      desc: 'Osiągnij wynik co najmniej 20 000 pkt w pojedynczej kampanii Kolonii.',      tier: 'platinum', scope: 'kolonia',   icon: 'crown',    secret: true,  check: (c) => c.kol.bestScore >= 20000 }
  ]);

  // =========================================================================
  // 3. WEKTOROWE IKONY ODZNAK (26 SYMBOLI + 4 KSZTAŁTY RANG)
  // =========================================================================
  const ICON_PATHS = Object.freeze({
    play:     '<polygon points="20,16 32,24 20,32" fill="currentColor"/>',
    star:     '<polygon points="24,13 27.1,19.8 34.4,20.7 29,25.6 30.5,32.8 24,29.1 17.5,32.8 19,25.6 13.6,20.7 20.9,19.8" fill="currentColor"/>',
    trophy:   '<path d="M17 16h14v6c0 4-3.1 7.2-7 7.2S17 26 17 22v-6Z" fill="currentColor"/><path d="M17 18h-3c0 3.6 1.4 5.5 3.4 6M31 18h3c0 3.6-1.4 5.5-3.4 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><line x1="24" y1="29.2" x2="24" y2="33.5" stroke="currentColor" stroke-width="2.4"/><line x1="19" y1="34" x2="29" y2="34" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
    crown:    '<path d="M14 31L12.5 19l6.2 4.5L24 15l5.3 8.5L35.5 19 34 31H14Z" fill="currentColor"/>',
    flame:    '<path d="M24 13c2.5 3.6 7.5 6.4 7.5 12.2A7.5 7.5 0 0 1 24 33a7.5 7.5 0 0 1-7.5-7.8c0-3 1.7-5.5 3.5-7.4 0 2.2 1.2 3.4 2.2 3.8-.5-3.1.8-6.2 1.8-8.6Z" fill="currentColor"/>',
    bolt:     '<polygon points="25.5,12.5 16.5,25 23,25 22,35.5 31.5,22.5 24.8,22.5" fill="currentColor"/>',
    shield:   '<path d="M24 13l9 3.6v6.4c0 5-3.7 8.8-9 10.5-5.3-1.7-9-5.5-9-10.5v-6.4L24 13Z" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><polyline points="20 23.5 22.8 26.3 28.5 20.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    castle:   '<path d="M14 34V18h4v-4h3v4h6v-4h3v4h4v16H14Z" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M21 34v-7a3 3 0 0 1 6 0v7" fill="none" stroke="currentColor" stroke-width="1.9"/>',
    compass:  '<circle cx="24" cy="24" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/><polygon points="24,16.5 27,24 24,31.5 21,24" fill="currentColor"/>',
    clock:    '<circle cx="24" cy="24" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/><polyline points="24 18.5 24 24 28.5 26.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    calendar: '<rect x="15" y="16" width="18" height="16" rx="2.8" fill="none" stroke="currentColor" stroke-width="2"/><line x1="15" y1="21.5" x2="33" y2="21.5" stroke="currentColor" stroke-width="1.8"/><line x1="20" y1="13.5" x2="20" y2="17.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><line x1="28" y1="13.5" x2="28" y2="17.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    target:   '<circle cx="24" cy="24" r="9.5" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="24" cy="24" r="5.2" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="24" cy="24" r="2.2" fill="currentColor"/>',
    gem:      '<polygon points="24,13 33.5,21.5 24,35 14.5,21.5" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><line x1="14.5" y1="21.5" x2="33.5" y2="21.5" stroke="currentColor" stroke-width="1.5"/>',
    medal:    '<circle cx="24" cy="26" r="7.5" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="2"/><polyline points="19 13 21.5 19.5 26.5 19.5 29 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    brain:    '<circle cx="24" cy="24" r="9" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M24 15v18M18.5 20.5h11M18.5 27.5h11" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    layers:   '<polygon points="24,14 34,19.5 24,25 14,19.5" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><polyline points="14 25 24 30.5 34 25" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    check:    '<polyline points="16 24.5 21.5 30 32.5 18" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
    moon:     '<path d="M29.5 27.2A8.5 8.5 0 0 1 19.8 15a8.5 8.5 0 1 0 9.7 12.2Z" fill="currentColor"/>',
    sun:      '<circle cx="24" cy="24" r="4.6" fill="currentColor"/><path d="M24 13.5v3M24 31.5v3M13.5 24h3M31.5 24h3M16.6 16.6l2.1 2.1M29.3 29.3l2.1 2.1M31.4 16.6l-2.1 2.1M18.7 29.3l-2.1 2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    heart:    '<path d="M24 32.5s-9-5.6-9-11.2a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 5.6-9 11.2-9 11.2Z" fill="currentColor"/>',
    save:     '<path d="M16 15h12l4 4v14H16V15Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><rect x="19" y="15" width="7" height="5" fill="currentColor"/><rect x="19" y="25" width="10" height="8" fill="none" stroke="currentColor" stroke-width="1.6"/>',
    cards:    '<rect x="15" y="17" width="12" height="17" rx="2.2" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8"/><rect x="21" y="14" width="12" height="17" rx="2.2" fill="#0d1424" stroke="currentColor" stroke-width="1.8"/><polygon points="27,19.5 30,22.5 27,25.5 24,22.5" fill="currentColor"/>',
    cap:      '<polygon points="24,14 35,19.5 24,25 13,19.5" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M17.5 22v5.5c0 1.6 2.9 3 6.5 3s6.5-1.4 6.5-3V22" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    mine:     '<circle cx="24" cy="24" r="5" fill="currentColor"/><path d="M24 14v3.5M24 30.5V34M14 24h3.5M30.5 24H34M17 17l2.5 2.5M28.5 28.5L31 31M31 17l-2.5 2.5M19.5 28.5L17 31" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    cube:     '<polygon points="24,13 33.5,18.5 33.5,29.5 24,35 14.5,29.5 14.5,18.5" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><polyline points="14.5 18.5 24 24 33.5 18.5" fill="none" stroke="currentColor" stroke-width="1.7"/><line x1="24" y1="24" x2="24" y2="35" stroke="currentColor" stroke-width="1.7"/>',
    grid:     '<rect x="15" y="15" width="7.5" height="7.5" rx="1.6" fill="currentColor"/><rect x="25.5" y="15" width="7.5" height="7.5" rx="1.6" fill="currentColor" fill-opacity="0.45"/><rect x="15" y="25.5" width="7.5" height="7.5" rx="1.6" fill="currentColor" fill-opacity="0.45"/><rect x="25.5" y="25.5" width="7.5" height="7.5" rx="1.6" fill="currentColor"/>'
  });

  function renderBadgeIcon(badge, size = 46) {
    const t = TIERS[badge.tier] || TIERS.bronze;
    const col = badge.unlocked ? t.color : '#64748b';
    const lit = badge.unlocked ? t.light : '#94a3b8';
    const inner = ICON_PATHS[badge.icon] || ICON_PATHS.star;

    let frame = '';
    if (badge.tier === 'platinum') {
      frame = `
        <polygon points="24,2 43,13 43,35 24,46 5,35 5,13" fill="currentColor" fill-opacity="0.18" stroke="${lit}" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="24,6 39,15 39,33 24,42 9,33 9,15" fill="none" stroke="currentColor" stroke-opacity="0.65" stroke-width="1.1"/>
      `;
    } else if (badge.tier === 'gold') {
      frame = `
        <polygon points="24,3 42,13.5 42,34.5 24,45 6,34.5 6,13.5" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
        <circle cx="24" cy="24" r="15.5" fill="none" stroke="${lit}" stroke-opacity="0.35" stroke-width="1"/>
      `;
    } else if (badge.tier === 'silver') {
      frame = `
        <path d="M 8 11 L 24 4 L 40 11 L 38 33 L 24 44 L 10 33 Z" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>
      `;
    } else {
      frame = `
        <rect x="6" y="6" width="36" height="36" rx="10" fill="currentColor" fill-opacity="0.13" stroke="currentColor" stroke-width="1.8"/>
      `;
    }

    return `
      <svg width="${size}" height="${size}" viewBox="0 0 48 48" style="color:${col};" aria-hidden="true">
        ${frame}
        ${inner}
      </svg>
    `;
  }

  // =========================================================================
  // 4. EWALUACJA WSZYSTKICH 114 ODZNAK + WIDOCZNOŚĆ (JAWNE + ODKRYTE TAJNE)
  // =========================================================================
  function evaluateAll(stats, favorites, gamesList) {
    const ctx = buildEvalContext(stats, favorites, gamesList);
    let unlockedCount = 0;
    let publicTotal = 0;
    let publicUnlocked = 0;
    let secretTotal = 0;
    let secretUnlocked = 0;
    let earnedPR = 0;
    let maxPR = 0;

    const all = BADGE_DEFS.map((def) => {
      const tierMeta = TIERS[def.tier] || TIERS.bronze;
      const unlocked = Boolean(def.check(ctx));
      const progress = (!unlocked && !def.secret && typeof def.progress === 'function')
        ? def.progress(ctx)
        : null;

      maxPR += tierMeta.pr;
      if (def.secret) secretTotal++;
      else publicTotal++;

      if (unlocked) {
        unlockedCount++;
        earnedPR += tierMeta.pr;
        if (def.secret) secretUnlocked++;
        else publicUnlocked++;
      }

      return {
        id: def.id,
        name: def.name,
        desc: def.desc,
        tier: def.tier,
        tierLabel: tierMeta.label,
        tierColor: tierMeta.color,
        pr: tierMeta.pr,
        scope: def.scope,
        scopeLabel: (SCOPES[def.scope] && SCOPES[def.scope].label) || def.scope,
        icon: def.icon,
        secret: Boolean(def.secret),
        unlocked,
        progress
      };
    });

    // Widoczne na liście = wszystkie jawne + WYŁĄCZNIE już zdobyte tajne (zero zaśmiecania!)
    const visible = all.filter((b) => !b.secret || b.unlocked);

    return {
      all,
      visible,
      totalCount: all.length,
      unlockedCount,
      publicTotal,
      publicUnlocked,
      secretTotal,
      secretUnlocked,
      secretHiddenRemaining: Math.max(0, secretTotal - secretUnlocked),
      earnedPR,
      maxPR,
      ctx
    };
  }

  function filterVisible(evalRes, { filter = 'all', scope = 'all' } = {}) {
    if (!evalRes || !Array.isArray(evalRes.visible)) return [];
    const list = evalRes.visible.filter((b) => {
      if (scope !== 'all' && b.scope !== scope) return false;
      if (filter === 'unlocked') return b.unlocked;
      if (filter === 'locked') return !b.unlocked;
      if (filter === 'secret') return b.secret && b.unlocked;
      return true;
    });

    const tierOrder = { platinum: 4, gold: 3, silver: 2, bronze: 1 };
    list.sort((a, b) => {
      if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
      if (a.unlocked) {
        if (a.secret !== b.secret) return a.secret ? -1 : 1;
        return (tierOrder[b.tier] || 0) - (tierOrder[a.tier] || 0);
      }
      const pa = a.progress ? a.progress.pct : 0;
      const pb = b.progress ? b.progress.pct : 0;
      return (pb - pa) || ((tierOrder[a.tier] || 0) - (tierOrder[b.tier] || 0));
    });

    return list;
  }

  function renderBadgeCardHtml(b) {
    const secretTag = b.secret
      ? '<span class="mb-tag mb-tag-secret">Tajne</span>'
      : '';
    const scopeTag = b.scope !== 'universal'
      ? `<span class="mb-tag">${esc(b.scopeLabel)}</span>`
      : '';
    const progressHtml = (!b.unlocked && b.progress)
      ? `
          <div class="mb-prog-wrap">
            <div class="mb-prog-bar"><span style="width:${b.progress.pct}%;background:${esc(b.tierColor)};"></span></div>
            <span class="mb-prog-txt">${esc(b.progress.label)}</span>
          </div>
        `
      : '';

    return `
      <article class="mb-card ${b.unlocked ? 'is-unlocked' : 'is-locked'} ${b.secret ? 'is-secret' : ''}" style="--mb-col:${esc(b.tierColor)};">
        <div class="mb-art">${renderBadgeIcon(b, 46)}</div>
        <div class="mb-body">
          <div class="mb-head">
            <strong class="mb-name">${esc(b.name)}</strong>
            <span class="mb-pr">+${b.pr} PR</span>
          </div>
          <p class="mb-desc">${esc(b.desc)}</p>
          <div class="mb-meta">
            <span class="mb-tag mb-tag-tier">${esc(b.tierLabel)}</span>
            ${secretTag}
            ${scopeTag}
          </div>
          ${progressHtml}
        </div>
      </article>
    `;
  }

  window.MecepyBadges = Object.freeze({
    TIERS,
    SCOPES,
    BADGE_DEFS,
    buildEvalContext,
    evaluateAll,
    filterVisible,
    renderBadgeIcon,
    renderBadgeCardHtml
  });
})();
