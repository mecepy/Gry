/* ==========================================================================
   MECEPY GRY — Kiosk Mecepy (Symulator Kiosku 2D): Główny Kontroler v3.7 ADAPTIVE+
   Plik: gra-kiosk.js (v3.7 ADAPTIVE+ — Część 1/2: Loader Modułów v3.7,
   Inteligentny Dyrektor Trudności i Marży AI v3.7, 8-Stacyjne Radio PRL A/B +
   23 SFX zsynchronizowane z GameSound, Style Desktop + Mobile, Modale v3.7
   [w tym Zeszyt Kioskarza, Hurtownia z filtrami Braki/Promocje + Ekspozytor +
   Stojak Podst.] oraz Konsola Płatnicza 3×4)
   Zgodność: engine.js v2.0, app.js, sound.js, art-svg.js,
             gra-kiosk-dane.js v3.6, gra-kiosk-klienci.js v3.7,
             gra-kiosk-produkty.js v3.6, gra-kiosk-grafika.js v3.6
   Rejestracja: GameEngine.register('kiosk', ...)
   Zero emoji · 100% Canvas 2D + SVG + Web Audio API
   ========================================================================== */
(function () {
  'use strict';

  const GAME_ID = 'kiosk';
  const STYLE_ID = 'ksk-v3-7-styles';
  const CACHE_VER = '3.7';

  const MODULE_FILES = Object.freeze([
    { file: 'gra-kiosk-dane.js',     globalName: 'KioskDane' },
    { file: 'gra-kiosk-klienci.js',  globalName: 'KioskKlienci' },
    { file: 'gra-kiosk-produkty.js', globalName: 'KioskProdukty' },
    { file: 'gra-kiosk-grafika.js',  globalName: 'KioskGrafika' }
  ]);

  let depsPromise = null;

  function loadScriptFile(filename, globalName) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-ksk-dep="${filename}"]`);
      if (existing && existing.dataset.loaded === '1' && window[globalName]) {
        resolve();
        return;
      }
      if (existing) existing.remove();

      const script = document.createElement('script');
      const isLocal = window.location && window.location.protocol === 'file:';
      script.src = isLocal ? filename : `${filename}?v=${CACHE_VER}`;
      script.async = false;
      script.dataset.kskDep = filename;
      script.onload = () => {
        if (!window[globalName]) {
          script.remove();
          reject(new Error(`Plik ${filename} załadował się, ale nie utworzył ${globalName}.`));
          return;
        }
        script.dataset.loaded = '1';
        resolve();
      };
      script.onerror = () => {
        script.remove();
        reject(new Error(`Nie znaleziono pliku ${filename}. Upewnij się, że leży obok index.html.`));
      };
      document.body.appendChild(script);
    });
  }

  function ensureDependencies() {
    if (window.KioskDane && window.KioskKlienci && window.KioskProdukty && window.KioskGrafika) {
      return Promise.resolve();
    }
    if (depsPromise) return depsPromise;

    depsPromise = MODULE_FILES.reduce((chain, item) => {
      return chain.then(() => {
        if (window[item.globalName]) return Promise.resolve();
        return loadScriptFile(item.file, item.globalName);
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

  function hitRect(px, py, r) {
    return Boolean(r && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h);
  }

  function formatDayClock(dayTimeSec, dayDurationSec) {
    const ratio = Math.max(0, Math.min(1, (dayTimeSec || 0) / Math.max(1, dayDurationSec || 420)));
    const totalMins = Math.floor(7 * 60 + ratio * (13.5 * 60));
    const hh = Math.floor(totalMins / 60);
    const mm = totalMins % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  function midiToHz(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function getNextLoyaltyMilestone(visits) {
    const v = Math.max(0, Number(visits) || 0);
    if (v < 3) return 3;
    if (v < 5) return 5;
    if (v < 10) return 10;
    return Math.floor(v / 5) * 5 + 5;
  }

  // =========================================================================
  // 0. INTELIGENTNY DYREKTOR ROZGRYWKI v3.7 (ADAPTACYJNA TRUDNOŚĆ I MARŻA AI)
  //    Zoptymalizowany pod średni poziom (normal), reaguje na finanse, renomę,
  //    stan zapasów, serię combo, porę dnia, 10 Eventów Dnia i losowość.
  // =========================================================================
  function resolveDifficultyIds(dane) {
    const list = Array.isArray(dane && dane.DIFFICULTIES) ? dane.DIFFICULTIES : [];
    const easy = (list.find((d) => d.id === 'easy') || list[0] || { id: 'easy' }).id;
    const normal = (list.find((d) => d.id === 'normal') || list[Math.floor(list.length / 2)] || { id: 'normal' }).id;
    const hard = (list.find((d) => d.id === 'hard') || list[list.length - 1] || { id: 'hard' }).id;
    return { easy, normal, hard };
  }

  function resolveMarginIds(dane) {
    const modes = Array.isArray(dane && dane.MARGIN_MODES) ? dane.MARGIN_MODES : [];
    if (modes.length === 0) return { low: 'low', normal: 'normal', high: 'high' };
    const sorted = modes.slice().sort((a, b) => {
      const ma = Number(a.priceMult != null ? a.priceMult : (a.mult != null ? a.mult : (a.retailMult != null ? a.retailMult : 1)));
      const mb = Number(b.priceMult != null ? b.priceMult : (b.mult != null ? b.mult : (b.retailMult != null ? b.retailMult : 1)));
      return ma - mb;
    });
    const low = sorted[0].id;
    const high = sorted[sorted.length - 1].id;
    const midObj = modes.find((m) => m.id === 'normal' || m.id === 'standard') || sorted[Math.floor(sorted.length / 2)] || modes[0];
    return { low, normal: midObj.id, high };
  }

  function createAdaptiveDirector(dane) {
    const diffIds = resolveDifficultyIds(dane);
    const marginIds = resolveMarginIds(dane);

    const mem = {
      timerSec: 75,
      consecutiveHard: 0,
      consecutiveEasy: 0,
      shiftsToday: 0,
      lastTempoLabel: 'Standardowe tempo ruchu',
      lastMarketReason: 'Rynek osiedlowy w równowadze'
    };

    function rollNextInterval() {
      return 64 + Math.random() * 32; // Co ~64–96 s między klientami
    }

    function evaluate(session, dayEvt, trigger, lowStockRatio = 0) {
      const day = Math.max(1, Number(session.day) || 1);
      const moneyGr = Number(session.moneyGr) || 0;
      const rep = Number(session.reputation) || 50;
      const streak = Number(session.streak) || 0;
      const dayRatio = dane.clamp((Number(session.dayTimeSec) || 0) / Math.max(1, Number(session.dayDurationSec) || 420), 0, 1);

      const prevDiff = session.difficulty || diffIds.normal;
      const prevMarginSpec = typeof dane.getMarginSpec === 'function' ? dane.getMarginSpec(session) : null;
      const prevMarginId = prevMarginSpec ? prevMarginSpec.id : marginIds.normal;

      // --- 1. Indeks presji (0.0 = średni poziom trudności jako naturalna baza) ---
      let pressure = 0;

      if (moneyGr < 0) pressure -= 0.72;
      else if (moneyGr < 7000) pressure -= 0.38;
      else if (moneyGr > 70000 && day >= 5) pressure += 0.42;
      else if (moneyGr > 36000 && day >= 3) pressure += 0.24;

      if (rep < 35) pressure -= 0.48;
      else if (rep < 46) pressure -= 0.20;
      else if (rep >= 75) pressure += 0.24;

      if (streak >= 8) pressure += 0.40;
      else if (streak >= 4) pressure += 0.22;
      else if (streak === 0 && (session.dayStats && (session.dayStats.dismissedNoStock || 0) >= 2)) pressure -= 0.26;

      // Gdy półki pustoszeją (>40% niskich stanów), dyrektor nie wrzuca sztucznego szczytu
      if (lowStockRatio >= 0.45) pressure -= 0.42;
      else if (lowStockRatio >= 0.30) pressure -= 0.20;

      const isMorningRush = dayRatio >= 0.08 && dayRatio <= 0.28;
      const isAfternoonRush = dayRatio >= 0.56 && dayRatio <= 0.80;
      const isQuietWindow = (dayRatio >= 0.32 && dayRatio <= 0.48) || dayRatio > 0.85;
      if (isAfternoonRush) pressure += 0.25;
      else if (isMorningRush) pressure += 0.19;
      else if (isQuietWindow) pressure -= 0.22;

      if (dayEvt && typeof dayEvt.spawnMult === 'number') {
        if (dayEvt.spawnMult <= 0.80) pressure += 0.20;
        else if (dayEvt.spawnMult >= 1.15) pressure -= 0.18;
      }

      if (mem.consecutiveHard >= 2) pressure -= 0.65;
      else if (mem.consecutiveHard === 1) pressure -= 0.18;
      if (mem.consecutiveEasy >= 2) pressure += 0.42;

      const noise = (Math.random() - 0.5) * 0.90;
      const score = pressure + noise;

      let nextDiff = diffIds.normal;
      if (day === 1) {
        nextDiff = score <= -0.38 ? diffIds.easy : diffIds.normal;
      } else {
        if (score <= -0.52) nextDiff = diffIds.easy;
        else if (score >= 0.58 && lowStockRatio < 0.45) nextDiff = diffIds.hard;
        else nextDiff = diffIds.normal;
      }

      if (nextDiff === diffIds.hard) {
        mem.consecutiveHard += 1;
        mem.consecutiveEasy = 0;
      } else if (nextDiff === diffIds.easy) {
        mem.consecutiveEasy += 1;
        mem.consecutiveHard = 0;
      } else {
        mem.consecutiveHard = 0;
        mem.consecutiveEasy = 0;
      }

      // --- 2. Koniunktura cenowa / marża rynkowa (z bazą na 0% / normal) ---
      let marketScore = 0;
      if (rep < 40) marketScore -= 0.46;
      else if (rep >= 68) marketScore += 0.24;

      if (isMorningRush || isAfternoonRush) marketScore += 0.24;
      else if (isQuietWindow) marketScore -= 0.20;

      if (dayEvt && (dayEvt.id === 'payday' || dayEvt.id === 'match_day' || dayEvt.id === 'heatwave' || dayEvt.id === 'retro_festival')) {
        marketScore += 0.22;
      } else if (dayEvt && (dayEvt.id === 'school_rush' || dayEvt.id === 'counterfeit_wave')) {
        marketScore -= 0.14;
      }

      if (moneyGr < 0 && rep >= 50) marketScore += 0.26;
      if (nextDiff === diffIds.hard) marketScore += 0.18;
      if (nextDiff === diffIds.easy) marketScore -= 0.16;

      marketScore += (Math.random() - 0.5) * 0.88;

      let nextMarginId = marginIds.normal;
      if (day === 1 && trigger === 'day_start') {
        nextMarginId = marginIds.normal;
      } else if (marketScore <= -0.54) {
        nextMarginId = marginIds.low;
      } else if (marketScore >= 0.58) {
        nextMarginId = marginIds.high;
      } else {
        nextMarginId = marginIds.normal;
      }

      session.difficulty = nextDiff;
      if (typeof dane.setMarginMode === 'function') {
        dane.setMarginMode(session, nextMarginId);
      }

      mem.timerSec = rollNextInterval();
      if (trigger === 'mid_day') mem.shiftsToday += 1;
      else mem.shiftsToday = 0;

      const diffChanged = nextDiff !== prevDiff;
      const marginChanged = nextMarginId !== prevMarginId;

      if (nextDiff === diffIds.hard) mem.lastTempoLabel = 'Godzina szczytu — klienci się spieszą';
      else if (nextDiff === diffIds.easy) mem.lastTempoLabel = 'Spokojniejsza pora przy okienku';
      else mem.lastTempoLabel = 'Standardowe tempo ruchu';

      if (nextMarginId === marginIds.high) mem.lastMarketReason = 'Wzmożony popyt na osiedlu — wyższe ceny detaliczne (+15%)';
      else if (nextMarginId === marginIds.low) mem.lastMarketReason = 'Osiedlowa obniżka (-10%) — większy ruch i łatwiejsza renoma';
      else mem.lastMarketReason = 'Rynek osiedlowy w równowadze (0%)';

      let toastText = null;
      let toastKind = 'info';

      if (trigger === 'mid_day') {
        if (diffChanged && nextDiff === diffIds.hard) {
          toastText = 'Godzina szczytu przy okienku! Klienci się spieszą — uważaj na cierpliwość.';
          toastKind = 'warn';
        } else if (diffChanged && nextDiff === diffIds.easy) {
          toastText = 'Ruch lekko wyhamował — spokojniejsza pora na ogarnięcie półek.';
          toastKind = 'info';
        } else if (marginChanged && nextMarginId === marginIds.high) {
          toastText = 'Skok popytu na osiedlu! Ceny detaliczne wzrosły o +15%.';
          toastKind = 'ok';
        } else if (marginChanged && nextMarginId === marginIds.low) {
          toastText = 'Konkurencja tnie ceny: rynek obniżył detal o -10% (większy ruch i łatwiejsza renoma).';
          toastKind = 'info';
        } else if (diffChanged && nextDiff === diffIds.normal) {
          toastText = 'Ruch wrócił do normalnego rytmu.';
          toastKind = 'info';
        }
      }

      return {
        diffChanged,
        marginChanged,
        difficulty: nextDiff,
        marginId: nextMarginId,
        tempoLabel: mem.lastTempoLabel,
        marketReason: mem.lastMarketReason,
        toastText,
        toastKind
      };
    }

    return {
      resetForNewSession(session, dayEvt) {
        mem.consecutiveHard = 0;
        mem.consecutiveEasy = 0;
        mem.shiftsToday = 0;
        return evaluate(session, dayEvt, 'day_start', 0);
      },
      onDayStart(session, dayEvt, lowStockRatio = 0) {
        mem.shiftsToday = 0;
        return evaluate(session, dayEvt, 'day_start', lowStockRatio);
      },
      tick(dt, session, dayEvt, canSwitchNow, lowStockRatio = 0) {
        mem.timerSec -= dt;
        if (mem.timerSec <= 0 && canSwitchNow) {
          return evaluate(session, dayEvt, 'mid_day', lowStockRatio);
        }
        return null;
      },
      getStatus() {
        return {
          tempoLabel: mem.lastTempoLabel,
          marketReason: mem.lastMarketReason,
          shiftsToday: mem.shiftsToday
        };
      }
    };
  }

  // =========================================================================
  // 1. STUDYJNY SILNIK MUZYCZNY RADIA PRL (8 STACJI FM · SEKCJE A/B)
  //    Zsynchronizowany z GameSound (sound.js): respektuje ciszę i głośność konsoli
  // =========================================================================
  const RADIO_STATIONS = Object.freeze([
    {
      name: 'Nocna Zmiana 96.2 FM',
      desc: 'Ciepły lo-fi jazz · Rhodes EP (A/B)',
      bpm: 74, swing: 0.032, lpFreq: 2150, delayTime: 0.34, delayFeedback: 0.27, padVol: 0.042,
      leadStyle: 'ep', chordInst: 'ep', drumStyle: 'lofi',
      chordsA: [[50,57,60,64,67], [43,53,59,64,67], [48,55,59,62,64], [45,55,57,62,64]],
      chordsB: [[53,57,60,64,69], [52,55,59,62,67], [50,57,60,65,69], [43,53,59,62,67]],
      bassA: [38, 43, 36, 45],
      bassB: [41, 40, 38, 43],
      bassPattern: [0,-1,-1,-1,-1,-1,7,-1, 0,-1,-1,5,-1,-1,2,-1],
      chordSteps: [0, 6, 10],
      melodyA: [
        74,-1,-1,72,-1,-1,69,-1, -1,-1,72,-1,74,-1,-1,-1,
        71,-1,-1,69,-1,-1,67,-1, -1,-1,-1,69,71,-1,-1,-1,
        76,-1,-1,74,-1,-1,72,-1, 67,-1,-1,-1,71,-1,-1,-1,
        69,-1,-1,-1,72,-1,71,-1, 69,-1,-1,-1,-1,-1,-1,-1
      ],
      melodyB: [
        76,-1,-1,79,-1,-1,76,-1, 74,-1,-1,72,-1,-1,-1,-1,
        74,-1,-1,76,-1,-1,71,-1, -1,-1,69,-1,67,-1,-1,-1,
        72,-1,-1,74,-1,-1,76,-1, 74,-1,-1,72,69,-1,-1,-1,
        71,-1,-1,-1,69,-1,67,-1, -1,-1,-1,-1,-1,-1,-1,-1
      ]
    },
    {
      name: 'Złote Lata 89.4 FM',
      desc: 'Nostalgiczny synth-lounge lat 80.',
      bpm: 88, swing: 0.012, lpFreq: 2550, delayTime: 0.31, delayFeedback: 0.29, padVol: 0.052,
      leadStyle: 'warm', chordInst: 'ep', drumStyle: 'lounge',
      chordsA: [[45,52,55,59,64], [41,48,52,57,60], [48,55,59,62,67], [43,50,55,59,64]],
      chordsB: [[41,48,53,57,60], [43,50,55,59,62], [45,52,57,60,64], [40,47,52,56,59]],
      bassA: [33, 41, 36, 43],
      bassB: [41, 43, 33, 40],
      bassPattern: [0,-1,-1,0,-1,-1,7,-1, 0,-1,5,-1,-1,-1,7,-1],
      chordSteps: [0, 8, 14],
      melodyA: [
        72,-1,-1,-1,71,-1,67,-1, 69,-1,-1,-1,-1,-1,64,-1,
        69,-1,-1,-1,72,-1,71,-1, 69,-1,-1,-1,-1,-1,-1,-1,
        74,-1,-1,72,-1,-1,71,-1, 67,-1,-1,-1,64,-1,-1,-1,
        67,-1,-1,69,-1,-1,71,-1, 69,-1,-1,-1,-1,-1,-1,-1
      ],
      melodyB: [
        76,-1,-1,-1,74,-1,72,-1, 71,-1,-1,69,-1,-1,-1,-1,
        74,-1,-1,-1,76,-1,74,-1, 71,-1,-1,-1,-1,-1,-1,-1,
        72,-1,-1,76,-1,-1,74,-1, 72,-1,-1,69,67,-1,-1,-1,
        69,-1,-1,-1,68,-1,64,-1, -1,-1,-1,-1,-1,-1,-1,-1
      ]
    },
    {
      name: 'Poranna Kawa 101.5 FM',
      desc: 'Słoneczna bossa nova · Gitara nylonowa',
      bpm: 84, swing: 0.018, lpFreq: 2450, delayTime: 0.27, delayFeedback: 0.20, padVol: 0.032,
      leadStyle: 'pluck', chordInst: 'pluck', drumStyle: 'bossa',
      chordsA: [[41,48,53,57,64], [43,50,55,58,62], [48,52,58,62,67], [45,52,55,60,64]],
      chordsB: [[46,53,57,60,65], [45,52,55,60,64], [43,50,55,58,62], [48,52,58,62,67]],
      bassA: [41, 43, 36, 45],
      bassB: [34, 45, 43, 36],
      bassPattern: [0,-1,-1,0,-1,-1,7,-1, 0,-1,-1,0,-1,-1,5,-1],
      chordSteps: [0, 3, 6, 10, 14],
      melodyA: [
        69,-1,-1,72,-1,-1,76,-1, -1,-1,74,-1,72,-1,-1,-1,
        70,-1,-1,69,-1,-1,67,-1, -1,-1,69,-1,70,-1,-1,-1,
        74,-1,-1,72,-1,-1,70,-1, 67,-1,-1,-1,69,-1,-1,-1,
        72,-1,-1,-1,69,-1,67,-1, 69,-1,-1,-1,-1,-1,-1,-1
      ],
      melodyB: [
        77,-1,-1,76,-1,-1,74,-1, 72,-1,-1,69,-1,-1,-1,-1,
        76,-1,-1,74,-1,-1,72,-1, -1,-1,70,-1,69,-1,-1,-1,
        70,-1,-1,72,-1,-1,74,-1, 70,-1,-1,67,-1,-1,-1,-1,
        72,-1,-1,-1,70,-1,69,-1, 67,-1,-1,-1,-1,-1,-1,-1
      ]
    },
    {
      name: 'Osiedlowy Chill 104.8 FM',
      desc: 'Wieczorny downtempo · Echo taśmowe',
      bpm: 78, swing: 0.024, lpFreq: 1950, delayTime: 0.39, delayFeedback: 0.33, padVol: 0.048,
      leadStyle: 'ep', chordInst: 'ep', drumStyle: 'chill',
      chordsA: [[40,47,54,55,59], [48,52,55,59,64], [45,52,55,59,64], [47,54,57,62,66]],
      chordsB: [[48,55,59,62,67], [43,50,55,59,62], [45,52,55,60,64], [47,54,59,63,66]],
      bassA: [40, 36, 33, 35],
      bassB: [36, 43, 33, 35],
      bassPattern: [0,-1,-1,-1,-1,7,-1,-1, 0,-1,-1,-1,5,-1,-1,-1],
      chordSteps: [0, 10],
      melodyA: [
        71,-1,-1,-1,74,-1,-1,-1, 76,-1,-1,74,71,-1,-1,-1,
        67,-1,-1,-1,71,-1,-1,-1, 72,-1,-1,-1,-1,-1,-1,-1,
        72,-1,-1,71,-1,-1,69,-1, 67,-1,-1,-1,64,-1,-1,-1,
        66,-1,-1,-1,69,-1,-1,-1, 71,-1,-1,-1,-1,-1,-1,-1
      ],
      melodyB: [
        76,-1,-1,-1,74,-1,-1,-1, 71,-1,-1,67,-1,-1,-1,-1,
        74,-1,-1,-1,71,-1,-1,-1, 67,-1,-1,-1,-1,-1,-1,-1,
        72,-1,-1,71,-1,-1,69,-1, 64,-1,-1,-1,67,-1,-1,-1,
        66,-1,-1,-1,71,-1,-1,-1, -1,-1,-1,-1,-1,-1,-1,-1
      ]
    },
    {
      name: 'Późny Blues 92.6 FM',
      desc: 'Zadymiony blues-jazz · Ciepłe organy',
      bpm: 68, swing: 0.040, lpFreq: 1850, delayTime: 0.36, delayFeedback: 0.24, padVol: 0.036,
      leadStyle: 'warm', chordInst: 'organ', drumStyle: 'lofi',
      chordsA: [[45,52,55,58,64], [50,57,60,64,69], [45,52,55,60,64], [40,47,50,56,62]],
      chordsB: [[50,57,60,65,69], [48,55,58,64,67], [45,52,55,60,64], [40,47,50,56,59]],
      bassA: [33, 38, 33, 40],
      bassB: [38, 36, 33, 40],
      bassPattern: [0,-1,-1,-1,3,-1,5,-1, 7,-1,-1,-1,5,-1,3,-1],
      chordSteps: [0, 6, 12],
      melodyA: [
        69,-1,-1,72,-1,-1,74,-1, 75,-1,74,-1,72,-1,69,-1,
        74,-1,-1,-1,72,-1,69,-1, -1,-1,-1,-1,-1,-1,-1,-1,
        72,-1,-1,69,-1,-1,67,-1, 64,-1,-1,67,69,-1,-1,-1,
        68,-1,-1,-1,64,-1,-1,-1, -1,-1,-1,-1,-1,-1,-1,-1
      ],
      melodyB: [
        77,-1,-1,76,-1,-1,74,-1, 72,-1,-1,69,-1,-1,-1,-1,
        76,-1,-1,74,-1,-1,72,-1, 67,-1,-1,-1,-1,-1,-1,-1,
        69,-1,-1,72,-1,-1,75,-1, 74,-1,-1,72,69,-1,-1,-1,
        71,-1,-1,-1,68,-1,64,-1, -1,-1,-1,-1,-1,-1,-1,-1
      ]
    },
    {
      name: 'Deszczowy Ambient 107.1 FM',
      desc: 'Kojący ambient · Spokojna zmiana',
      bpm: 64, swing: 0.0, lpFreq: 1680, delayTime: 0.46, delayFeedback: 0.38, padVol: 0.062,
      leadStyle: 'ep', chordInst: 'ep', drumStyle: 'none',
      chordsA: [[48,55,59,64,67], [45,52,55,60,64], [41,48,52,57,60], [43,50,55,59,62]],
      chordsB: [[45,52,59,60,64], [41,48,53,57,64], [48,55,59,62,67], [43,50,55,62,64]],
      bassA: [36, 33, 41, 43],
      bassB: [33, 41, 36, 43],
      bassPattern: [0,-1,-1,-1,-1,-1,-1,-1, -1,-1,-1,-1,-1,-1,-1,-1],
      chordSteps: [0],
      melodyA: [
        76,-1,-1,-1,-1,-1,74,-1, -1,-1,-1,-1,72,-1,-1,-1,
        -1,-1,-1,-1,71,-1,-1,-1, 69,-1,-1,-1,-1,-1,-1,-1,
        72,-1,-1,-1,-1,-1,76,-1, -1,-1,-1,-1,74,-1,-1,-1,
        -1,-1,-1,-1,71,-1,-1,-1, -1,-1,-1,-1,-1,-1,-1,-1
      ],
      melodyB: [
        79,-1,-1,-1,-1,-1,76,-1, -1,-1,-1,-1,74,-1,-1,-1,
        72,-1,-1,-1,-1,-1,-1,-1, 69,-1,-1,-1,-1,-1,-1,-1,
        74,-1,-1,-1,-1,-1,72,-1, -1,-1,-1,-1,71,-1,-1,-1,
        67,-1,-1,-1,-1,-1,-1,-1, -1,-1,-1,-1,-1,-1,-1,-1
      ]
    },
    // --- 2 NOWE STACJE RADIA PRL (v3.7) ---
    {
      name: 'Śląski Synthwave 98.8 FM',
      desc: 'Neonowy outrun lat 80. · Pulsujący bas',
      bpm: 102, swing: 0.0, lpFreq: 2850, delayTime: 0.29, delayFeedback: 0.34, padVol: 0.056,
      leadStyle: 'warm', chordInst: 'organ', drumStyle: 'synth',
      chordsA: [[45,52,57,60,64], [41,48,53,57,60], [48,55,60,64,67], [43,50,55,59,62]],
      chordsB: [[50,57,62,65,69], [45,52,57,60,64], [41,48,53,57,60], [40,47,52,56,59]],
      bassA: [33, 29, 36, 31],
      bassB: [38, 33, 29, 28],
      bassPattern: [0,-1,0,-1,12,-1,0,-1, 0,-1,0,-1,7,-1,5,-1],
      chordSteps: [0, 8],
      melodyA: [
        76,-1,72,-1,69,-1,-1,-1, 72,-1,74,-1,76,-1,-1,-1,
        77,-1,76,-1,72,-1,-1,-1, 69,-1,-1,-1,-1,-1,-1,-1,
        79,-1,76,-1,72,-1,-1,-1, 74,-1,76,-1,79,-1,-1,-1,
        74,-1,-1,-1,71,-1,67,-1, -1,-1,-1,-1,-1,-1,-1,-1
      ],
      melodyB: [
        81,-1,77,-1,74,-1,-1,-1, 76,-1,77,-1,74,-1,-1,-1,
        76,-1,72,-1,69,-1,-1,-1, 72,-1,-1,-1,-1,-1,-1,-1,
        77,-1,76,-1,74,-1,72,-1, 69,-1,72,-1,74,-1,-1,-1,
        76,-1,-1,-1,71,-1,68,-1, -1,-1,-1,-1,-1,-1,-1,-1
      ]
    },
    {
      name: 'Kioskowe Reggae & Dub 103.3 FM',
      desc: 'Słoneczny skank · Głęboki bas z echem',
      bpm: 76, swing: 0.028, lpFreq: 2050, delayTime: 0.39, delayFeedback: 0.42, padVol: 0.030,
      leadStyle: 'pluck', chordInst: 'pluck', drumStyle: 'dub',
      chordsA: [[48,55,60,64,67], [48,55,60,64,67], [45,52,57,60,64], [43,50,55,59,62]],
      chordsB: [[41,48,53,57,60], [43,50,55,59,62], [48,55,60,64,67], [43,50,55,59,62]],
      bassA: [36, 36, 33, 31],
      bassB: [29, 31, 36, 31],
      bassPattern: [0,-1,-1,0,-1,-1,7,-1, -1,-1,5,-1,3,-1,0,-1],
      chordSteps: [2, 6, 10, 14],
      melodyA: [
        -1,-1,76,-1,72,-1,-1,-1, 74,-1,72,-1,67,-1,-1,-1,
        -1,-1,72,-1,76,-1,79,-1, -1,-1,76,-1,-1,-1,-1,-1,
        -1,-1,72,-1,69,-1,-1,-1, 72,-1,74,-1,72,-1,-1,-1,
        -1,-1,71,-1,67,-1,-1,-1, -1,-1,-1,-1,-1,-1,-1,-1
      ],
      melodyB: [
        -1,-1,77,-1,74,-1,-1,-1, 72,-1,69,-1,-1,-1,-1,-1,
        -1,-1,74,-1,76,-1,74,-1, 71,-1,-1,-1,-1,-1,-1,-1,
        -1,-1,76,-1,72,-1,74,-1, 76,-1,79,-1,-1,-1,-1,-1,
        -1,-1,74,-1,71,-1,67,-1, -1,-1,-1,-1,-1,-1,-1,-1
      ]
    }
  ]);

  function createKioskAudio(getConsoleSoundOn, getConsoleVolume) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    let ac = null;
    let sfxGain = null;
    let radioBus = null;
    let radioWarmLP = null;
    let radioHighPass = null;
    let radioDelay = null;
    let radioDelayFb = null;
    let radioDelayWet = null;
    let radioComp = null;
    let radioGain = null;
    let vinylGain = null;
    let vinylSrc = null;
    let noiseBuf = null;
    let pinkNoiseBuf = null;
    let timerId = null;

    let masterVol = 0.72;
    let radioVol = 0.56;
    let radioEnabled = true;
    let radioStation = 0;
    let paused = false;
    let destroyed = false;
    let step = 0;
    let nextTime = 0;

    function isConsoleOn() {
      return typeof getConsoleSoundOn === 'function' ? Boolean(getConsoleSoundOn()) : true;
    }

    function getEffectiveMaster() {
      const cVol = typeof getConsoleVolume === 'function' ? Math.max(0, Math.min(1, Number(getConsoleVolume()) || 0)) : 1;
      return masterVol * cVol;
    }

    function buildNoiseBuffers(ctx) {
      const len = Math.floor(ctx.sampleRate * 0.32);
      const wBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const wData = wBuf.getChannelData(0);
      for (let i = 0; i < len; i++) wData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.08));

      const pLen = Math.floor(ctx.sampleRate * 2.0);
      const pBuf = ctx.createBuffer(1, pLen, ctx.sampleRate);
      const pData = pBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < pLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        let sample = (b0 + b1 + b2) * 0.16;
        if (Math.random() < 0.00018) sample += (Math.random() - 0.5) * 0.30;
        pData[i] = sample;
      }
      return { wBuf, pBuf };
    }

    function applyStationFilter() {
      if (!ac || !radioWarmLP || !radioDelay || !radioDelayFb) return;
      const st = RADIO_STATIONS[radioStation % RADIO_STATIONS.length];
      const now = ac.currentTime;
      radioWarmLP.frequency.setTargetAtTime(st.lpFreq || 2200, now, 0.08);
      radioDelay.delayTime.setTargetAtTime(st.delayTime || 0.32, now, 0.08);
      radioDelayFb.gain.setTargetAtTime(st.delayFeedback || 0.25, now, 0.08);
    }

    function init() {
      if (destroyed || !AudioCtx) return false;
      if (!ac) {
        try {
          ac = new AudioCtx();
          sfxGain = ac.createGain();
          sfxGain.gain.value = getEffectiveMaster() * 0.65;
          sfxGain.connect(ac.destination);

          radioBus = ac.createGain(); radioBus.gain.value = 1.0;
          radioHighPass = ac.createBiquadFilter(); radioHighPass.type = 'highpass'; radioHighPass.frequency.value = 72;
          radioWarmLP = ac.createBiquadFilter(); radioWarmLP.type = 'lowpass'; radioWarmLP.frequency.value = 2200; radioWarmLP.Q.value = 0.65;

          radioDelay = ac.createDelay(1.0); radioDelay.delayTime.value = 0.34;
          const delayLP = ac.createBiquadFilter(); delayLP.type = 'lowpass'; delayLP.frequency.value = 1420;
          radioDelayFb = ac.createGain(); radioDelayFb.gain.value = 0.25;
          radioDelayWet = ac.createGain(); radioDelayWet.gain.value = 0.25;

          radioComp = ac.createDynamicsCompressor();
          radioComp.threshold.value = -16; radioComp.knee.value = 18; radioComp.ratio.value = 3.5;
          radioComp.attack.value = 0.008; radioComp.release.value = 0.18;

          radioGain = ac.createGain(); radioGain.gain.value = 0.0001;

          radioBus.connect(radioHighPass);
          radioHighPass.connect(radioWarmLP);
          radioWarmLP.connect(radioComp);
          radioWarmLP.connect(radioDelay);
          radioDelay.connect(delayLP);
          delayLP.connect(radioDelayFb);
          radioDelayFb.connect(radioDelay);
          delayLP.connect(radioDelayWet);
          radioDelayWet.connect(radioComp);
          radioComp.connect(radioGain);
          radioGain.connect(ac.destination);

          const bufs = buildNoiseBuffers(ac);
          noiseBuf = bufs.wBuf; pinkNoiseBuf = bufs.pBuf;

          vinylSrc = ac.createBufferSource(); vinylSrc.buffer = pinkNoiseBuf; vinylSrc.loop = true;
          const vFilt = ac.createBiquadFilter(); vFilt.type = 'bandpass'; vFilt.frequency.value = 1050; vFilt.Q.value = 0.8;
          vinylGain = ac.createGain(); vinylGain.gain.value = 0.011;
          vinylSrc.connect(vFilt); vFilt.connect(vinylGain); vinylGain.connect(radioComp);
          vinylSrc.start();
          applyStationFilter();
        } catch (_e) {
          ac = null; return false;
        }
      }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      syncGains();
      return true;
    }

    function syncGains() {
      if (!ac || !sfxGain || !radioGain) return;
      const now = ac.currentTime;
      const eff = getEffectiveMaster();
      const on = isConsoleOn() && eff > 0.01;
      sfxGain.gain.setTargetAtTime(on ? eff * 0.62 : 0.0001, now, 0.03);
      const rOn = on && radioEnabled && !paused && radioVol > 0.01;
      radioGain.gain.setTargetAtTime(rOn ? eff * radioVol * 0.56 : 0.0001, now, 0.12);
    }

    function playEPNote(midi, t, dur, vel = 0.085, detuneCents = 0) {
      const hz = midiToHz(midi);
      const osc1 = ac.createOscillator(); osc1.type = 'sine'; osc1.frequency.setValueAtTime(hz, t);
      if (detuneCents) osc1.detune.setValueAtTime(detuneCents, t);
      const osc2 = ac.createOscillator(); osc2.type = 'sine'; osc2.frequency.setValueAtTime(hz * 2, t);
      const g2 = ac.createGain();
      g2.gain.setValueAtTime(0.0001, t); g2.gain.linearRampToValueAtTime(vel * 0.22, t + 0.012);
      g2.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.28, dur * 0.45));
      const g1 = ac.createGain();
      g1.gain.setValueAtTime(0.0001, t); g1.gain.linearRampToValueAtTime(vel, t + 0.016);
      g1.gain.exponentialRampToValueAtTime(Math.max(0.0004, vel * 0.34), t + dur * 0.45);
      g1.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc1.connect(g1); osc2.connect(g2); g1.connect(radioBus); g2.connect(radioBus);
      osc1.start(t); osc1.stop(t + dur + 0.04); osc2.start(t); osc2.stop(t + dur + 0.04);
    }

    function playPluckNote(midi, t, dur, vel = 0.09) {
      const hz = midiToHz(midi);
      const osc = ac.createOscillator(); osc.type = 'triangle'; osc.frequency.setValueAtTime(hz, t);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.min(3400, hz * 5.2), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(360, hz * 1.4), t + Math.min(0.45, dur));
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel, t + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(lp); lp.connect(g); g.connect(radioBus);
      osc.start(t); osc.stop(t + dur + 0.04);
    }

    function playWarmLead(midi, t, dur, vel = 0.072) {
      const hz = midiToHz(midi);
      const osc = ac.createOscillator(); osc.type = 'triangle'; osc.frequency.setValueAtTime(hz, t);
      const lfo = ac.createOscillator(); lfo.type = 'sine'; lfo.frequency.setValueAtTime(4.8, t);
      const lfoG = ac.createGain(); lfoG.gain.setValueAtTime(3.2, t);
      lfo.connect(lfoG); lfoG.connect(osc.detune);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(1650, t);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel, t + 0.045);
      g.gain.setValueAtTime(vel * 0.82, t + dur * 0.65); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(lp); lp.connect(g); g.connect(radioBus);
      osc.start(t); osc.stop(t + dur + 0.05); lfo.start(t); lfo.stop(t + dur + 0.05);
    }

    function playOrganChord(chordMidis, t, dur, vel = 0.060) {
      const peak = vel / Math.max(3, chordMidis.length);
      for (let i = 0; i < chordMidis.length; i++) {
        const hz = midiToHz(chordMidis[i]);
        const osc = ac.createOscillator(); osc.type = 'sine'; osc.frequency.setValueAtTime(hz, t);
        const osc3 = ac.createOscillator(); osc3.type = 'sine'; osc3.frequency.setValueAtTime(hz * 2, t);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.025);
        g.gain.setValueAtTime(peak * 0.85, t + dur * 0.78); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        const g3 = ac.createGain(); g3.gain.setValueAtTime(peak * 0.25, t); g3.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g); osc3.connect(g3); g.connect(radioBus); g3.connect(radioBus);
        osc.start(t); osc.stop(t + dur + 0.04); osc3.start(t); osc3.stop(t + dur + 0.04);
      }
    }

    function playWarmPadChord(chordMidis, t, dur, vol) {
      for (let i = 0; i < chordMidis.length; i++) {
        const osc = ac.createOscillator(); osc.type = 'triangle'; osc.frequency.setValueAtTime(midiToHz(chordMidis[i]), t);
        osc.detune.setValueAtTime((i % 2 === 0 ? -4 : 4), t);
        const g = ac.createGain(); const peak = vol / Math.max(3, chordMidis.length);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + dur * 0.28);
        g.gain.setValueAtTime(peak * 0.88, t + dur * 0.72); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g); g.connect(radioBus); osc.start(t); osc.stop(t + dur + 0.05);
      }
    }

    function playWarmBass(midi, t, dur, vel = 0.23) {
      const hz = midiToHz(midi);
      const osc = ac.createOscillator(); osc.type = 'triangle'; osc.frequency.setValueAtTime(hz, t);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(420, t); lp.frequency.exponentialRampToValueAtTime(190, t + dur);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel, t + 0.014); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(lp); lp.connect(g); g.connect(radioBus); osc.start(t); osc.stop(t + dur + 0.04);
    }

    function playLoFiKick(t, vel = 0.22) {
      const osc = ac.createOscillator(); osc.type = 'sine'; osc.frequency.setValueAtTime(102, t); osc.frequency.exponentialRampToValueAtTime(46, t + 0.12);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(g); g.connect(radioBus); osc.start(t); osc.stop(t + 0.18);
    }

    function playBrushHat(t, vel = 0.032, open = false) {
      if (!noiseBuf) return;
      const src = ac.createBufferSource(); src.buffer = noiseBuf;
      const filt = ac.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = open ? 4100 : 5200; filt.Q.value = 1.6;
      const g = ac.createGain(); g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (open ? 0.12 : 0.042));
      src.connect(filt); filt.connect(g); g.connect(radioBus); src.start(t);
    }

    function playSoftRim(t, vel = 0.052) {
      if (noiseBuf) {
        const src = ac.createBufferSource(); src.buffer = noiseBuf;
        const filt = ac.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = 1550; filt.Q.value = 2.0;
        const g = ac.createGain(); g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
        src.connect(filt); filt.connect(g); g.connect(radioBus); src.start(t);
      }
      const osc = ac.createOscillator(); osc.type = 'triangle'; osc.frequency.setValueAtTime(220, t); osc.frequency.exponentialRampToValueAtTime(140, t + 0.045);
      const g2 = ac.createGain(); g2.gain.setValueAtTime(vel * 0.65, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      osc.connect(g2); g2.connect(radioBus); osc.start(t); osc.stop(t + 0.06);
    }

    function scheduleRadioStep(t) {
      const st = RADIO_STATIONS[radioStation % RADIO_STATIONS.length];
      const stepDur = 60 / st.bpm / 4;
      const pos128 = step % 128;
      const isSectionB = pos128 >= 64;
      const pos64 = pos128 % 64;
      const bar = Math.floor(pos64 / 16);
      const beatStep = pos64 % 16;
      const ts = t + ((beatStep % 2 === 1) ? (st.swing || 0) : 0);

      const chord = (isSectionB ? st.chordsB : st.chordsA)[bar];
      const rootMidi = (isSectionB ? st.bassB : st.bassA)[bar];
      const melodyArr = isSectionB ? st.melodyB : st.melodyA;

      if (beatStep === 0) playWarmPadChord(chord, ts, stepDur * 15.6, st.padVol || 0.042);

      if (st.chordSteps.indexOf(beatStep) >= 0) {
        if (st.chordInst === 'organ') playOrganChord(chord, ts, stepDur * 5.4, beatStep === 0 ? 0.062 : 0.046);
        else if (st.chordInst === 'pluck') {
          const pluckDur = st.drumStyle === 'dub' ? stepDur * 2.2 : stepDur * 3.8;
          for (let i = 0; i < chord.length; i++) playPluckNote(chord[i], ts + i * 0.014, pluckDur, beatStep === 0 ? 0.065 : 0.050);
        } else {
          const vel = beatStep === 0 ? 0.070 : 0.050;
          for (let i = 0; i < chord.length; i++) playEPNote(chord[i], ts + i * 0.015, stepDur * 5.2, vel, (i - 2) * 2.2);
        }
      }

      const bShift = st.bassPattern[beatStep];
      if (bShift >= 0) playWarmBass(rootMidi + bShift, ts, stepDur * (st.drumStyle === 'synth' ? 1.8 : 3.2), st.drumStyle === 'dub' ? 0.25 : 0.22);

      const melMidi = melodyArr[pos64];
      if (melMidi > 0) {
        const humanVel = 0.076 + ((pos64 * 17) % 5) * 0.005;
        if (st.leadStyle === 'pluck') playPluckNote(melMidi, ts + 0.005, stepDur * 3.8, humanVel * 1.1);
        else if (st.leadStyle === 'warm') playWarmLead(melMidi, ts + 0.005, stepDur * 4.6, humanVel * 0.92);
        else playEPNote(melMidi, ts + 0.006, stepDur * 4.4, humanVel, 3.0);
      }

      if (st.drumStyle === 'lofi') {
        if (beatStep === 0 || beatStep === 10) playLoFiKick(ts, 0.21);
        if (beatStep === 4 || beatStep === 12) playSoftRim(ts, 0.050);
        if (beatStep % 2 === 0) playBrushHat(ts, beatStep % 4 === 0 ? 0.030 : 0.016, beatStep === 14);
      } else if (st.drumStyle === 'bossa') {
        if (beatStep === 0 || beatStep === 3 || beatStep === 8 || beatStep === 11) playLoFiKick(ts, 0.16);
        if (beatStep === 0 || beatStep === 3 || beatStep === 6 || beatStep === 10 || beatStep === 14) playSoftRim(ts, 0.042);
        playBrushHat(ts, beatStep % 2 === 0 ? 0.026 : 0.013, false);
      } else if (st.drumStyle === 'lounge') {
        if (beatStep === 0 || beatStep === 8) playLoFiKick(ts, 0.19);
        if (beatStep === 4 || beatStep === 12) playSoftRim(ts, 0.046);
        if (beatStep % 2 === 0) playBrushHat(ts, 0.024, beatStep === 6 || beatStep === 14);
      } else if (st.drumStyle === 'chill') {
        if (beatStep === 0 || beatStep === 9) playLoFiKick(ts, 0.22);
        if (beatStep === 4 || beatStep === 12) playSoftRim(ts, 0.040);
        if (beatStep % 4 === 2) playBrushHat(ts, 0.028, true);
      } else if (st.drumStyle === 'synth') {
        if (beatStep % 4 === 0) playLoFiKick(ts, 0.22);
        if (beatStep === 4 || beatStep === 12) playSoftRim(ts, 0.062);
        if (beatStep % 2 === 1) playBrushHat(ts, 0.028, beatStep === 15);
      } else if (st.drumStyle === 'dub') {
        if (beatStep === 0 || beatStep === 8) playLoFiKick(ts, 0.23);
        if (beatStep === 8) playSoftRim(ts, 0.056);
        if (beatStep % 2 === 0) playBrushHat(ts, beatStep === 2 || beatStep === 10 ? 0.032 : 0.015, beatStep === 14);
      }
    }

    function radioLoop() {
      if (destroyed || !ac || ac.state !== 'running') return;
      syncGains();
      if (!radioEnabled || paused || !isConsoleOn() || getEffectiveMaster() <= 0.01 || radioVol <= 0.01) {
        nextTime = ac.currentTime + 0.1; return;
      }
      if (nextTime < ac.currentTime - 0.30) nextTime = ac.currentTime + 0.05;
      while (nextTime < ac.currentTime + 0.22) {
        const st = RADIO_STATIONS[radioStation % RADIO_STATIONS.length];
        scheduleRadioStep(nextTime);
        nextTime += 60 / st.bpm / 4;
        step++;
      }
    }

    function unlock() {
      if (!init()) return;
      if (!timerId) { nextTime = ac.currentTime + 0.06; timerId = window.setInterval(radioLoop, 65); }
    }

    function tone(freq, dur, type = 'sine', vol = 0.25, delay = 0, slideTo = null) {
      if (!init() || !isConsoleOn() || getEffectiveMaster() <= 0.01) return;
      const t = ac.currentTime + delay;
      const osc = ac.createOscillator(); const g = ac.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g); g.connect(sfxGain); osc.start(t); osc.stop(t + dur + 0.03);
    }

    function noiseBurst(dur, vol = 0.22, filterFreq = 1800, delay = 0) {
      if (!init() || !noiseBuf || !isConsoleOn() || getEffectiveMaster() <= 0.01) return;
      const t = ac.currentTime + delay;
      const src = ac.createBufferSource(); src.buffer = noiseBuf;
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = filterFreq;
      const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(sfxGain); src.start(t);
    }

    return {
      unlock,
      syncGains,
      setVolume(v) { masterVol = Math.max(0, Math.min(1, Number(v) || 0)); syncGains(); },
      setRadioVolume(v) { radioVol = Math.max(0, Math.min(1, Number(v) || 0)); syncGains(); },
      setRadioEnabled(on) { radioEnabled = Boolean(on); syncGains(); },
      setStation(idx) {
        radioStation = ((Number(idx) || 0) % RADIO_STATIONS.length + RADIO_STATIONS.length) % RADIO_STATIONS.length;
        step = 0; noiseBurst(0.11, 0.16, 2200); applyStationFilter(); syncGains();
        return RADIO_STATIONS[radioStation];
      },
      getStation() { return RADIO_STATIONS[radioStation % RADIO_STATIONS.length]; },
      setPaused(p) { paused = Boolean(p); syncGains(); },
      playClick() { tone(620, 0.04, 'triangle', 0.15); },
      playDialogTick() { tone(490, 0.045, 'sine', 0.13, 0, 620); },
      playUnderSwitch(down = true) { tone(down ? 410 : 270, 0.10, 'triangle', 0.15, 0, down ? 235 : 440); },
      playKey() { noiseBurst(0.028, 0.14, 2400); tone(760 + Math.random() * 45, 0.026, 'triangle', 0.11); },
      playLightSwitch(on = true) { noiseBurst(0.035, 0.24, on ? 2600 : 1700); tone(on ? 520 : 340, 0.035, 'triangle', 0.16, 0, on ? 720 : 240); },
      playFluorescentStart() { noiseBurst(0.04, 0.16, 2900, 0.02); tone(100, 0.18, 'sawtooth', 0.045, 0.03); noiseBurst(0.03, 0.14, 3200, 0.24); tone(100, 0.16, 'triangle', 0.035, 0.26); },
      playFastForward() { tone(440, 0.08, 'sine', 0.14, 0, 660); tone(660, 0.10, 'sine', 0.14, 0.07, 880); },
      playSuspectAlert() { tone(587.33, 0.09, 'triangle', 0.16, 0); tone(523.25, 0.14, 'triangle', 0.16, 0.10); },
      playPickup() { tone(360, 0.07, 'triangle', 0.17, 0, 520); },
      playDrop() { tone(260, 0.08, 'triangle', 0.20, 0, 170); },
      playCoin() { tone(2280, 0.11, 'sine', 0.18); tone(3120, 0.13, 'sine', 0.12, 0.025); },
      playBill() { noiseBurst(0.10, 0.22, 3200); },
      playCashBell() { tone(1480, 0.34, 'sine', 0.25); tone(2960, 0.24, 'triangle', 0.14, 0.01); noiseBurst(0.09, 0.16, 900, 0.04); },
      playScan() { tone(2150, 0.065, 'triangle', 0.16); tone(2850, 0.050, 'sine', 0.11, 0.035); },
      playScanDenied() { tone(320, 0.09, 'triangle', 0.20, 0, 260); tone(220, 0.13, 'triangle', 0.20, 0.09, 175); },
      playParcelBeep(ok = true) {
        if (ok) { tone(1180, 0.08, 'triangle', 0.20, 0); tone(1760, 0.14, 'triangle', 0.20, 0.08); }
        else { tone(280, 0.13, 'triangle', 0.20, 0); tone(200, 0.16, 'triangle', 0.20, 0.12); }
      },
      playUv() { tone(520, 0.16, 'sine', 0.14, 0, 860); },
      playStreak() { tone(587.33, 0.11, 'triangle', 0.18, 0); tone(880.0, 0.16, 'triangle', 0.20, 0.09); },
      playShiftPulse(up = true) {
        tone(up ? 440 : 520, 0.09, 'sine', 0.13, 0, up ? 660 : 390);
      },
      playLoyaltyFanfare() {
        tone(659.25, 0.10, 'triangle', 0.18, 0);
        tone(783.99, 0.12, 'triangle', 0.18, 0.09);
        tone(1046.5, 0.22, 'sine', 0.20, 0.19);
      },
      playCard(ok = true) {
        if (ok) { tone(1320, 0.09, 'sine', 0.22, 0); tone(1760, 0.14, 'sine', 0.24, 0.11); }
        else { tone(320, 0.15, 'triangle', 0.22, 0); tone(240, 0.20, 'triangle', 0.22, 0.17); }
      },
      playError() { tone(215, 0.16, 'triangle', 0.22, 0, 155); },
      playDoorBell() { tone(880, 0.18, 'sine', 0.16, 0); tone(660, 0.28, 'sine', 0.14, 0.14); },
      playWipe() { noiseBurst(0.15, 0.18, 2200); tone(520, 0.11, 'sine', 0.08, 0, 680); },
      playShutter() { noiseBurst(0.20, 0.26, 720); tone(140, 0.20, 'triangle', 0.15, 0, 250); },
      playWin() {
        tone(523.25, 0.16, 'triangle', 0.20, 0); tone(659.25, 0.16, 'triangle', 0.20, 0.10);
        tone(783.99, 0.24, 'triangle', 0.22, 0.20); tone(1046.5, 0.34, 'sine', 0.20, 0.32);
      },
      destroy() {
        destroyed = true;
        if (timerId) { window.clearInterval(timerId); timerId = null; }
        if (vinylSrc) { try { vinylSrc.stop(); } catch (_e) {} vinylSrc = null; }
        if (ac) { try { ac.close(); } catch (_e) {} ac = null; }
      }
    };
  }

  // =========================================================================
  // 2. STYLE CSS KIOSKU v3.7 ADAPTIVE+ (DESKTOP + MOBILE + ZESZYT KIOSKARZA)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    [
      'ksk-v1-0-styles', 'ksk-v1-1-styles', 'ksk-v2-0-styles', 'ksk-v2-2-styles',
      'ksk-v2-2-1-styles', 'ksk-v2-3-styles', 'ksk-v2-3-1-styles', 'ksk-v3-0-styles',
      'ksk-v3-3-styles', 'ksk-v3-4-styles', 'ksk-v3-5-styles', 'ksk-v3-6-styles'
    ].forEach((id) => {
      const old = document.getElementById(id);
      if (old) old.remove();
    });

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .ksk-shell {
        --ksk-green: #183d2e;
        --ksk-green-hi: #245c46;
        --ksk-gold: #e6b85c;
        --ksk-gold-hi: #fef08a;
        --ksk-panel: linear-gradient(180deg, rgba(14, 22, 20, 0.95) 0%, rgba(8, 13, 14, 0.97) 100%);
        --ksk-border: rgba(230, 184, 92, 0.40);

        position: relative;
        width: 100%;
        height: min(85dvh, 730px);
        min-height: 520px;
        border-radius: 7px;
        overflow: hidden;
        background: #080d0c;
        color: #f1efe7;
        font-family: 'Inter', system-ui, -apple-system, sans-serif;
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
        overscroll-behavior: contain;
        box-sizing: border-box;
        border: 1.5px solid var(--ksk-border);
        box-shadow: 0 22px 64px rgba(0, 0, 0, 0.80), inset 0 1px 0 rgba(254, 240, 138, 0.14);
      }
      .ksk-shell * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
      :fullscreen .ksk-shell, :-webkit-full-screen .ksk-shell {
        height: 100dvh !important; max-height: none !important; border-radius: 0; border: 0;
      }

      .ksk-canvas-wrap { position: absolute; inset: 0; z-index: 1; touch-action: none; }
      .ksk-canvas-wrap canvas { width: 100% !important; height: 100% !important; display: block; touch-action: none; }

      [data-win-drag] { cursor: grab; touch-action: none; }
      [data-win-drag]:active { cursor: grabbing; }
      .ksk-win-controls { display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0; }
      .ksk-win-ctrl {
        display: inline-flex; align-items: center; justify-content: center;
        width: 22px; height: 22px; border-radius: 4px;
        border: 1px solid rgba(148, 163, 184, 0.34);
        background: rgba(15, 23, 42, 0.84); color: #e2e8f0;
        font-size: 0.78rem; font-weight: 800; line-height: 1; cursor: pointer;
      }
      .ksk-win-ctrl:hover { border-color: #fde047; color: #fef08a; background: rgba(30, 41, 59, 0.96); }

      /* --- MENU GŁÓWNE („ODPALASZ I GRASZ”) --- */
      .ksk-menu-scrim {
        position: absolute; inset: 0; z-index: 12;
        background: linear-gradient(90deg, rgba(6, 12, 10, 0.94) 0%, rgba(8, 16, 14, 0.78) 40%, rgba(6, 10, 14, 0.35) 100%);
        display: flex; align-items: stretch; justify-content: space-between;
        padding: 26px 32px; gap: 22px; overflow-y: auto; -webkit-overflow-scrolling: touch;
      }
      .ksk-menu-left { width: 416px; max-width: 100%; display: flex; flex-direction: column; justify-content: space-between; gap: 14px; }
      .ksk-brand-tag { display: inline-flex; align-items: center; gap: 8px; font-size: 0.68rem; font-weight: 800; letter-spacing: 0.22em; text-transform: uppercase; color: var(--ksk-gold); }
      .ksk-brand-tag::before { content: ''; width: 22px; height: 1.5px; background: var(--ksk-gold); }
      .ksk-title {
        margin: 8px 0 6px; font-family: 'Space Grotesk', sans-serif; font-size: 2.15rem; font-weight: 800; line-height: 1.02;
        letter-spacing: 0.03em; text-transform: uppercase;
        background: linear-gradient(180deg, #fffbeb 0%, #f5cf74 52%, #b57a28 100%);
        -webkit-background-clip: text; -webkit-text-fill-color: transparent;
      }
      .ksk-subtitle { font-size: 0.80rem; color: #cbd5e1; line-height: 1.46; margin: 0; }

      .ksk-menu-nav { display: flex; flex-direction: column; gap: 7px; margin: 10px 0 0; }
      .ksk-menu-btn {
        display: flex; flex-direction: column; gap: 2px; width: 100%;
        padding: 11px 16px; border: 1px solid rgba(230, 184, 92, 0.24);
        border-left: 3px solid rgba(230, 184, 92, 0.45); border-radius: 4px;
        background: linear-gradient(90deg, rgba(22, 56, 43, 0.78) 0%, rgba(12, 22, 20, 0.42) 100%);
        color: #f1efe7; text-align: left; cursor: pointer; transition: all 0.15s ease;
      }
      .ksk-menu-btn:hover { border-left-color: var(--ksk-gold-hi); padding-left: 22px; background: linear-gradient(90deg, rgba(230, 184, 92, 0.28) 0%, rgba(22, 56, 43, 0.45) 100%); }
      .ksk-menu-btn.is-primary { border-left-color: var(--ksk-gold-hi); background: linear-gradient(90deg, rgba(217, 119, 6, 0.36) 0%, rgba(22, 56, 43, 0.50) 100%); }
      .ksk-menu-btn strong { font-family: 'Space Grotesk', sans-serif; font-size: 0.94rem; text-transform: uppercase; letter-spacing: 0.05em; color: #fef3c7; }
      .ksk-menu-btn span { font-size: 0.72rem; color: #94a3b8; }

      .ksk-menu-card {
        align-self: flex-end; width: 344px; max-width: 100%; padding: 15px 17px; border-radius: 6px;
        background: var(--ksk-panel); border: 1.5px solid var(--ksk-border);
        box-shadow: 0 18px 46px rgba(0, 0, 0, 0.72); backdrop-filter: blur(10px);
        display: flex; flex-direction: column; gap: 10px;
      }
      .ksk-menu-card-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
      .ksk-stat-pill { padding: 7px 9px; border-radius: 4px; background: rgba(15, 28, 24, 0.75); border: 1px solid rgba(148, 163, 184, 0.16); display: flex; flex-direction: column; gap: 2px; }
      .ksk-stat-pill span { font-size: 0.63rem; text-transform: uppercase; letter-spacing: 0.08em; color: #94a3b8; font-weight: 700; }
      .ksk-stat-pill strong { font-family: 'Space Grotesk', sans-serif; font-size: 0.96rem; color: #fef3c7; }

      /* --- PRZYCISKI --- */
      .ksk-btn {
        display: inline-flex; align-items: center; justify-content: center; gap: 5px;
        padding: 6px 11px; border-radius: 4px; border: 1px solid rgba(230, 184, 92, 0.34);
        background: linear-gradient(180deg, rgba(28, 52, 43, 0.94) 0%, rgba(16, 30, 26, 0.96) 100%);
        color: #f1efe7; font-size: 0.74rem; font-weight: 700; cursor: pointer;
        transition: all 0.13s ease; white-space: nowrap;
      }
      .ksk-btn:hover:not(:disabled) { border-color: var(--ksk-gold-hi); background: rgba(38, 72, 59, 0.98); color: #fff; }
      .ksk-btn:disabled { opacity: 0.38; cursor: not-allowed; }
      .ksk-btn.is-active { border-color: var(--ksk-gold-hi); background: rgba(230, 184, 92, 0.28); color: #fffbeb; }
      .ksk-btn-gold { background: linear-gradient(180deg, #eab308 0%, #b45309 100%); border-color: #fef08a; color: #090d16; }
      .ksk-btn-gold:hover:not(:disabled) { background: linear-gradient(180deg, #facc15 0%, #ca8a04 100%); color: #090d16; }
      .ksk-btn-green { background: linear-gradient(180deg, #16a34a 0%, #15803d 100%); border-color: #86efac; color: #f0fdf4; }
      .ksk-btn-green:hover:not(:disabled) { background: linear-gradient(180deg, #22c55e 0%, #16a34a 100%); color: #ffffff; }
      .ksk-btn-red { background: linear-gradient(180deg, #dc2626 0%, #991b1b 100%); border-color: #fca5a5; color: #fef2f2; }
      .ksk-btn-blue { background: linear-gradient(180deg, #0284c7 0%, #0369a1 100%); border-color: #7dd3fc; color: #f0f9ff; }
      .ksk-btn-uv { background: linear-gradient(180deg, #9333ea 0%, #581c87 100%); border-color: #d8b4fe; color: #faf5ff; }
      .ksk-btn-xs { padding: 4px 7px; font-size: 0.68rem; }

      /* --- GÓRNY PASEK HUD --- */
      .ksk-hud-top {
        position: absolute; top: 6px; left: 8px; right: 8px; z-index: 20;
        display: flex; align-items: flex-start; justify-content: space-between; gap: 5px;
        pointer-events: none; flex-wrap: wrap;
      }
      .ksk-island {
        pointer-events: auto; background: var(--ksk-panel); border: 1.5px solid var(--ksk-border);
        border-radius: 6px; backdrop-filter: blur(8px); box-shadow: 0 10px 28px rgba(0, 0, 0, 0.58);
        display: inline-flex; align-items: center; gap: 4px; padding: 4px 6px; max-width: 100%;
      }
      .ksk-money-box { display: inline-flex; align-items: center; gap: 4px; font-family: 'Space Grotesk', monospace; font-size: 0.84rem; font-weight: 800; color: #86efac; padding-right: 6px; border-right: 1px solid rgba(148, 163, 184, 0.2); }
      .ksk-money-box.is-debt { color: #f87171; animation: kskPulseRed 1.4s ease-in-out infinite; border-radius: 3px; padding: 1px 5px; background: rgba(185, 28, 28, 0.26); }
      .ksk-rep-box { display: flex; flex-direction: column; gap: 2px; min-width: 96px; }
      .ksk-rep-top { display: flex; align-items: center; justify-content: space-between; font-size: 0.60rem; font-weight: 800; gap: 4px; }
      .ksk-rep-track { height: 5px; border-radius: 3px; background: #1e293b; overflow: hidden; }
      .ksk-rep-fill { height: 100%; transition: width 0.25s ease, background 0.25s ease; }
      .ksk-streak-pill { display: inline-flex; align-items: center; gap: 4px; padding: 2px 6px; border-radius: 4px; background: rgba(250, 204, 21, 0.14); border: 1px solid rgba(250, 204, 21, 0.42); font-family: 'Space Grotesk', monospace; font-size: 0.65rem; font-weight: 800; color: #fde047; }
      .ksk-challenge-pill { display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 4px; background: rgba(14, 165, 233, 0.16); border: 1px solid rgba(56, 189, 248, 0.45); font-size: 0.64rem; font-weight: 800; color: #bae6fd; cursor: pointer; }
      .ksk-challenge-pill.is-done { background: rgba(22, 163, 74, 0.24); border-color: #4ade80; color: #bbf7d0; }
      .ksk-event-pill { display: inline-flex; align-items: center; gap: 4px; padding: 2px 6px; border-radius: 4px; font-size: 0.61rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; border: 1px solid currentColor; background: rgba(9, 13, 22, 0.78); cursor: pointer; }
      .ksk-cam-nav { display: inline-flex; align-items: center; gap: 3px; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
      .ksk-cam-nav::-webkit-scrollbar { display: none; }
      .ksk-day-pill { display: inline-flex; align-items: center; gap: 4px; padding: 3px 6px; border-radius: 4px; background: rgba(230, 184, 92, 0.14); border: 1px solid rgba(230, 184, 92, 0.36); font-family: 'Space Grotesk', monospace; font-size: 0.70rem; font-weight: 800; color: #fef08a; }
      .ksk-skip-quiet-btn { animation: kskQuietPulse 1.9s ease-in-out infinite; }
      @keyframes kskQuietPulse {
        0%, 100% { box-shadow: 0 0 0 0 rgba(250, 204, 21, 0.48); }
        50% { box-shadow: 0 0 0 4px rgba(250, 204, 21, 0.08); }
      }

      /* --- PASEK „TRZYMASZ W RĘCE” (TRYB DOTYKOWY / MOBILNY TAP-TO-HOLD) --- */
      .ksk-held-bar {
        position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%); z-index: 28;
        display: none; align-items: center; gap: 7px; flex-wrap: wrap; justify-content: center;
        max-width: calc(100% - 16px); padding: 7px 11px; border-radius: 10px;
        background: linear-gradient(180deg, rgba(16, 30, 28, 0.97) 0%, rgba(8, 14, 18, 0.99) 100%);
        border: 2px solid #fde047; box-shadow: 0 14px 36px rgba(0, 0, 0, 0.86);
      }
      .ksk-held-thumb { width: 34px; height: 34px; border-radius: 5px; background: #091014; border: 1px solid rgba(230,184,92,0.45); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .ksk-held-thumb img { width: 30px; height: 30px; display: block; }
      .ksk-held-info { display: flex; flex-direction: column; gap: 1px; min-width: 105px; }
      .ksk-held-info strong { font-size: 0.78rem; color: #fef3c7; }
      .ksk-held-info span { font-size: 0.67rem; font-weight: 700; }

      /* --- DYMEK KLIENTA --- */
      .ksk-client-bubble {
        position: absolute; z-index: 22;
        width: 278px; max-width: calc(100% - 16px);
        background: linear-gradient(180deg, rgba(13, 22, 27, 0.95) 0%, rgba(8, 13, 17, 0.97) 100%);
        border: 1.5px solid rgba(230, 184, 92, 0.56); border-radius: 8px;
        padding: 7px 9px; display: none; flex-direction: column; gap: 6px;
        box-shadow: 0 12px 30px rgba(0, 0, 0, 0.68); backdrop-filter: blur(7px);
      }
      .ksk-client-bubble::before {
        content: ''; position: absolute; left: -9px; top: 30px;
        border-width: 7px 9px 7px 0; border-style: solid;
        border-color: transparent rgba(230, 184, 92, 0.62) transparent transparent;
      }
      .ksk-client-bubble.is-docked-away::before,
      .ksk-client-bubble.is-custom-pos::before,
      .ksk-client-bubble.is-minimized::before { display: none; }
      .ksk-client-bubble.is-docked-away { left: 10px !important; top: 58px !important; width: 256px; border-color: rgba(56, 189, 248, 0.52); }
      .ksk-client-bubble.is-minimized { width: auto; padding: 5px 9px; border-radius: 999px; flex-direction: row; align-items: center; gap: 7px; border-color: #fde047; cursor: pointer; }
      .ksk-client-bubble.is-special { border-color: #fde047; box-shadow: 0 12px 32px rgba(234, 179, 8, 0.28); }
      .ksk-client-bubble.is-alert-red { border-color: #ef4444; box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.35), 0 12px 28px rgba(0, 0, 0, 0.72); }

      .ksk-cli-head { display: flex; align-items: center; justify-content: space-between; gap: 5px; padding-bottom: 3px; border-bottom: 1px dashed rgba(148, 163, 184, 0.22); }
      .ksk-cli-name { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; font-size: 0.73rem; font-weight: 800; color: #fef3c7; }
      .ksk-tier-pill { font-size: 0.57rem; font-weight: 800; text-transform: uppercase; padding: 1px 5px; border-radius: 3px; border: 1px solid currentColor; }
      .ksk-special-tag { font-size: 0.57rem; font-weight: 800; text-transform: uppercase; padding: 1.5px 6px; border-radius: 3px; background: linear-gradient(90deg, #eab308, #f59e0b); color: #090d16; }
      .ksk-regular-tag { font-size: 0.57rem; font-weight: 800; text-transform: uppercase; padding: 1px 5px; border-radius: 3px; background: rgba(22, 163, 74, 0.24); border: 1px solid #4ade80; color: #bbf7d0; }
      .ksk-patience-bar { height: 4px; border-radius: 2px; background: rgba(30, 41, 59, 0.9); overflow: hidden; }
      .ksk-patience-fill { height: 100%; transition: width 0.25s linear, background 0.25s ease; }
      .ksk-speech-box { position: relative; padding: 6px 8px; border-radius: 5px; background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(148, 163, 184, 0.22); font-size: 0.75rem; color: #f8fafc; line-height: 1.34; }
      .ksk-speech-box.is-clickable { cursor: pointer; border-color: rgba(253, 224, 71, 0.55); background: rgba(234, 179, 8, 0.10); }
      .ksk-dialog-foot { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: 5px; padding-top: 4px; border-top: 1px dashed rgba(253, 224, 71, 0.26); font-size: 0.65rem; font-weight: 800; color: #fde047; }
      .ksk-req-list { display: flex; flex-direction: column; gap: 4px; }
      .ksk-req-head { display: flex; align-items: center; justify-content: space-between; font-size: 0.63rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: #94a3b8; }
      .ksk-req-chip { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 4px 7px; border-radius: 4px; font-size: 0.71rem; font-weight: 700; background: rgba(30, 41, 59, 0.84); border: 1px solid rgba(148, 163, 184, 0.30); color: #e2e8f0; }
      .ksk-req-chip.is-green { background: rgba(22, 163, 74, 0.26); border-color: #4ade80; color: #bbf7d0; }
      .ksk-req-chip.is-yellow { background: rgba(202, 138, 4, 0.28); border-color: #facc15; color: #fef08a; }
      .ksk-req-chip.is-blue { background: rgba(14, 165, 233, 0.24); border-color: #38bdf8; color: #e0f2fe; }
      .ksk-req-chip.is-red { background: rgba(185, 28, 28, 0.32); border-color: #f87171; color: #fecaca; }
      .ksk-req-chip.is-cancelled { background: rgba(127, 29, 29, 0.36); border-color: #ef4444; color: #fca5a5; text-decoration: line-through; }
      .ksk-req-chip.is-addon { border-color: #fde047; background: rgba(234, 179, 8, 0.18); }
      .ksk-req-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; background: #64748b; }
      .ksk-req-chip.is-green .ksk-req-dot { background: #4ade80; box-shadow: 0 0 6px #4ade80; }
      .ksk-req-chip.is-yellow .ksk-req-dot { background: #facc15; box-shadow: 0 0 6px #facc15; }
      .ksk-req-chip.is-blue .ksk-req-dot { background: #38bdf8; box-shadow: 0 0 6px #38bdf8; }
      .ksk-req-chip.is-red .ksk-req-dot, .ksk-req-chip.is-cancelled .ksk-req-dot { background: #ef4444; box-shadow: 0 0 6px #ef4444; }
      .ksk-wrong-alert { padding: 4px 7px; border-radius: 4px; font-size: 0.69rem; font-weight: 800; background: rgba(185, 28, 28, 0.44); border: 1px solid #f87171; color: #fef2f2; }
      .ksk-cli-actions { display: flex; align-items: center; justify-content: space-between; gap: 5px; flex-wrap: wrap; }

      /* --- KONSOLA PŁATNICZA 3×4 --- */
      .ksk-pos-dock {
        position: absolute; left: 50%; bottom: 6px; transform: translateX(-50%); z-index: 25;
        width: min(818px, calc(100% - 14px)); max-height: 78%; overflow-y: auto; -webkit-overflow-scrolling: touch;
        background: linear-gradient(180deg, rgba(24, 34, 42, 0.96) 0%, rgba(11, 17, 23, 0.98) 55%, rgba(7, 11, 16, 0.99) 100%);
        border: 1.5px solid rgba(230, 184, 92, 0.62); border-radius: 9px;
        padding: 6px 9px 7px; display: none; flex-direction: column; gap: 5px;
        box-shadow: 0 18px 46px rgba(0, 0, 0, 0.86), inset 0 1px 0 rgba(254, 240, 138, 0.16);
      }
      .ksk-pos-dock.is-custom-pos { transform: none; bottom: auto; }
      .ksk-pos-dock.is-mini {
        left: 8px !important; top: auto !important; bottom: 8px !important; transform: none !important;
        width: auto; max-width: calc(100% - 16px); padding: 5px 9px; border-radius: 999px;
        flex-direction: row; align-items: center; flex-wrap: wrap; gap: 7px; overflow: visible;
        background: linear-gradient(180deg, rgba(16, 26, 28, 0.95) 0%, rgba(8, 14, 17, 0.98) 100%);
      }
      .ksk-pos-mini-sum { display: inline-flex; align-items: center; gap: 6px; font-family: 'Space Grotesk', monospace; font-size: 0.76rem; font-weight: 800; color: #fef08a; }
      .ksk-pos-bar-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 2px 2px 4px; border-bottom: 1px solid rgba(148, 163, 184, 0.18); }
      .ksk-pos-bar-left { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; flex: 1; min-width: 0; }
      .ksk-drag-grip { font-size: 0.70rem; color: #94a3b8; letter-spacing: 1px; padding-right: 4px; }

      .ksk-pay-grid { display: grid; grid-template-columns: 256px minmax(0, 1fr); gap: 9px; align-items: stretch; }
      .ksk-readout-panel { background: linear-gradient(180deg, #061812 0%, #040f0c 100%); border: 1.5px solid rgba(74, 222, 128, 0.42); border-radius: 6px; padding: 5px 8px; display: flex; flex-direction: column; justify-content: space-between; gap: 2px; box-shadow: inset 0 2px 12px rgba(0, 0, 0, 0.72); }
      .ksk-readout-panel.is-card { background: linear-gradient(180deg, #061928 0%, #040e18 100%); border-color: rgba(56, 189, 248, 0.50); }
      .ksk-readout-panel.is-parcel { background: linear-gradient(180deg, #211405 0%, #120b03 100%); border-color: rgba(250, 204, 21, 0.56); }
      .ksk-ro-header { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding-bottom: 3px; border-bottom: 1px dashed rgba(148, 163, 184, 0.24); font-size: 0.61rem; font-weight: 800; letter-spacing: 0.09em; text-transform: uppercase; color: #94a3b8; }
      .ksk-ro-badge { padding: 1px 5px; border-radius: 3px; font-size: 0.58rem; font-weight: 800; background: rgba(34, 197, 94, 0.18); color: #86efac; border: 1px solid rgba(74, 222, 128, 0.45); }
      .ksk-readout-panel.is-card .ksk-ro-badge { background: rgba(56, 189, 248, 0.18); color: #7dd3fc; border-color: rgba(56, 189, 248, 0.5); }
      .ksk-readout-panel.is-parcel .ksk-ro-badge { background: rgba(250, 204, 21, 0.18); color: #fef08a; border-color: rgba(250, 204, 21, 0.5); }

      .ksk-ro-row { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; font-family: 'Space Grotesk', monospace; font-size: 0.70rem; color: #94a3b8; padding: 1px 4px; border-radius: 3px; }
      .ksk-ro-row strong { font-size: 0.84rem; color: #e2e8f0; letter-spacing: 0.02em; }
      .ksk-ro-row.is-active { background: rgba(74, 222, 128, 0.14); border: 1px solid rgba(74, 222, 128, 0.45); color: #bbf7d0; padding: 2px 5px; }
      .ksk-ro-row.is-active strong { font-size: 1.04rem; color: #4ade80; }
      .ksk-readout-panel.is-card .ksk-ro-row.is-active { background: rgba(56, 189, 248, 0.16); border-color: rgba(56, 189, 248, 0.52); color: #e0f2fe; }
      .ksk-readout-panel.is-card .ksk-ro-row.is-active strong { color: #7dd3fc; }
      .ksk-readout-panel.is-parcel .ksk-ro-row.is-active { background: rgba(250, 204, 21, 0.16); border-color: rgba(250, 204, 21, 0.55); color: #fef9c3; }
      .ksk-readout-panel.is-parcel .ksk-ro-row.is-active strong { color: #fde047; font-size: 1.22rem; letter-spacing: 0.22em; }
      .ksk-ro-row.is-change-target { background: rgba(234, 179, 8, 0.16); border: 1px solid rgba(250, 204, 21, 0.45); color: #fef08a; padding: 2px 5px; }
      .ksk-ro-row.is-change-target strong { font-size: 0.96rem; color: #fde047; }
      .ksk-ro-row.is-change-given strong { font-size: 0.96rem; color: #38bdf8; }

      .ksk-keypad-shell { display: grid; grid-template-columns: minmax(0, 1fr) 156px; gap: 8px; align-items: stretch; }
      .ksk-numpad-3x4 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; }
      .ksk-key3d {
        height: 31px; border-radius: 5px; border: 1px solid rgba(148, 163, 184, 0.34); border-bottom: 2.5px solid #090d16;
        background: linear-gradient(180deg, #334155 0%, #1e293b 100%); color: #f8fafc;
        font-family: 'Space Grotesk', monospace; font-size: 0.96rem; font-weight: 800; cursor: pointer;
        display: flex; align-items: center; justify-content: center;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
      }
      .ksk-key3d:hover:not(:disabled) { border-color: #fde047; background: linear-gradient(180deg, #475569 0%, #273549 100%); }
      .ksk-key3d:active:not(:disabled) { transform: translateY(1.5px); border-bottom-width: 1px; }
      .ksk-key3d.is-util { background: linear-gradient(180deg, #475569 0%, #263244 100%); color: #fde047; }
      .ksk-key3d.is-back { background: linear-gradient(180deg, #7f1d1d 0%, #450a0a 100%); border-color: rgba(248, 113, 113, 0.45); color: #fecaca; }

      .ksk-keypad-actions { display: flex; flex-direction: column; gap: 5px; justify-content: space-between; }
      .ksk-keypad-actions .ksk-btn { width: 100%; padding: 6px 8px; font-size: 0.72rem; }
      .ksk-keypad-actions .ksk-btn-enter { flex: 1; font-size: 0.77rem; font-family: 'Space Grotesk', sans-serif; }

      .ksk-scan-pill { display: inline-flex; align-items: center; gap: 4px; padding: 2px 6px; border-radius: 4px; font-size: 0.67rem; font-weight: 700; background: rgba(30, 41, 59, 0.92); border: 1px solid rgba(74, 222, 128, 0.45); color: #e2e8f0; }
      .ksk-scan-pill.is-yellow { border-color: #facc15; color: #fef08a; }
      .ksk-scan-pill.is-cancel-target { background: rgba(153, 27, 27, 0.72); border-color: #f87171; color: #fef2f2; animation: kskPulseRed 1.1s ease-in-out infinite; }
      .ksk-scan-rm { display: inline-flex; align-items: center; justify-content: center; border: 0; border-radius: 3px; padding: 1px 5px; cursor: pointer; background: rgba(220, 38, 38, 0.85); color: #fff; font-size: 0.66rem; font-weight: 800; }
      @keyframes kskPulseRed {
        0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.55); }
        50% { box-shadow: 0 0 0 4px rgba(239, 68, 68, 0.12); }
      }

      .ksk-suspect-banner {
        display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
        padding: 4px 9px; border-radius: 5px;
        background: linear-gradient(90deg, rgba(146, 64, 14, 0.58) 0%, rgba(127, 29, 29, 0.46) 100%);
        border: 1.5px solid #fde047; color: #fef9c3; font-size: 0.71rem; font-weight: 700;
        animation: kskQuietPulse 1.5s ease-in-out infinite;
      }
      .ksk-credit-banner {
        display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
        padding: 5px 9px; border-radius: 5px;
        background: linear-gradient(90deg, rgba(22, 101, 52, 0.52) 0%, rgba(14, 116, 144, 0.45) 100%);
        border: 1.5px solid #4ade80; color: #dcfce7; font-size: 0.71rem; font-weight: 700;
      }

      .ksk-drawer-right { display: flex; flex-direction: column; gap: 4px; }
      .ksk-change-chips { display: flex; align-items: center; justify-content: space-between; gap: 5px; flex-wrap: wrap; padding: 3px 6px; border-radius: 4px; background: rgba(15, 23, 42, 0.74); border: 1px solid rgba(56, 189, 248, 0.28); min-height: 24px; }
      .ksk-change-chip-list { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; flex: 1; }
      .ksk-change-chip { display: inline-flex; align-items: center; gap: 3px; padding: 2px 6px; border-radius: 3px; cursor: pointer; background: rgba(56, 189, 248, 0.16); border: 1px solid rgba(56, 189, 248, 0.48); color: #e0f2fe; font-family: 'Space Grotesk', monospace; font-size: 0.65rem; font-weight: 800; }

      .ksk-notes-row { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 4px; }
      .ksk-note-slot { padding: 2px; border-radius: 4px; border: 1.5px solid rgba(230, 184, 92, 0.36); border-bottom: 2px solid #090d16; background: #0f172a; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 1px; }
      .ksk-note-slot img { width: 100%; height: auto; border-radius: 2px; display: block; }
      .ksk-note-slot span { font-size: 0.61rem; font-weight: 800; color: #fef3c7; }

      .ksk-coins-row { display: grid; grid-template-columns: repeat(9, minmax(0, 1fr)); gap: 3px; }
      .ksk-coin-slot { padding: 3px 1px; border-radius: 4px; border: 1px solid rgba(148, 163, 184, 0.30); border-bottom: 2px solid #090d16; background: linear-gradient(180deg, #273449 0%, #162030 100%); color: #f8fafc; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 1px; font-family: 'Space Grotesk', monospace; font-size: 0.62rem; font-weight: 800; }
      .ksk-coin-disc { width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid var(--c-rim); background: radial-gradient(circle, var(--c-in) 54%, var(--c-out) 58%); display: flex; align-items: center; justify-content: center; font-size: 0.50rem; color: #090d16; font-weight: 900; }
      .ksk-drawer-foot { display: flex; align-items: center; justify-content: space-between; gap: 5px; flex-wrap: wrap; }

      /* --- MODALE, KONIUNKTURA I ZESZYT KIOSKARZA --- */
      .ksk-modal-bg { position: absolute; inset: 0; z-index: 40; background: rgba(4, 8, 12, 0.72); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; padding: 12px; }
      .ksk-modal-bg.is-floating { background: transparent; backdrop-filter: none; pointer-events: none; }
      .ksk-modal-bg.is-floating .ksk-modal-card { pointer-events: auto; position: absolute; }
      .ksk-modal-card { width: 100%; max-width: 752px; max-height: 94%; background: linear-gradient(180deg, #131f1c 0%, #091012 100%); border: 1.5px solid rgba(230, 184, 92, 0.56); border-radius: 8px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 24px 64px rgba(0, 0, 0, 0.88); }
      .ksk-modal-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 14px; border-bottom: 1px solid rgba(230, 184, 92, 0.24); background: linear-gradient(90deg, rgba(22, 56, 43, 0.72), rgba(12, 22, 20, 0.45)); }
      .ksk-modal-head h3 { margin: 0; display: inline-flex; align-items: center; gap: 7px; font-family: 'Space Grotesk', sans-serif; font-size: 0.90rem; text-transform: uppercase; letter-spacing: 0.05em; color: #fef08a; }
      .ksk-modal-body { flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
      .ksk-modal-foot { padding: 9px 14px; border-top: 1px solid rgba(230, 184, 92, 0.22); background: rgba(6, 10, 12, 0.88); display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }

      .ksk-market-strip {
        display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
        padding: 7px 10px; border-radius: 5px;
        background: rgba(15, 28, 25, 0.86); border: 1px solid rgba(230, 184, 92, 0.30);
        font-size: 0.72rem; color: #cbd5e1;
      }
      .ksk-mkt-badge {
        display: inline-block; padding: 0 4px; border-radius: 3px; font-size: 0.61rem; font-weight: 800;
        vertical-align: middle; margin-left: 3px;
      }
      .ksk-mkt-badge.is-promo { background: rgba(22, 163, 74, 0.26); color: #4ade80; border: 1px solid rgba(74, 222, 128, 0.5); }
      .ksk-mkt-badge.is-hike { background: rgba(185, 28, 28, 0.28); color: #fca5a5; border: 1px solid rgba(248, 113, 113, 0.5); }

      .ksk-ledger-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .ksk-reg-card {
        padding: 8px 10px; border-radius: 6px;
        background: rgba(15, 28, 25, 0.86); border: 1px solid rgba(148, 163, 184, 0.22);
        display: flex; flex-direction: column; gap: 4px;
      }
      .ksk-reg-card.is-known { border-color: rgba(74, 222, 128, 0.48); background: rgba(20, 52, 40, 0.52); }
      .ksk-reg-card.is-debt { border-color: rgba(250, 204, 21, 0.72); }
      .ksk-reg-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
      .ksk-reg-top strong { font-size: 0.78rem; color: #fef3c7; }
      .ksk-reg-meta { font-size: 0.67rem; color: #94a3b8; line-height: 1.35; }
      .ksk-reg-bar { height: 4px; border-radius: 2px; background: rgba(15, 23, 42, 0.85); overflow: hidden; margin-top: 2px; }
      .ksk-reg-bar > div { height: 100%; background: linear-gradient(90deg, #4ade80, #fde047); }

      .ksk-modal-pill {
        position: absolute; right: 10px; bottom: 10px; z-index: 41; display: none; align-items: center; gap: 7px;
        padding: 6px 11px; border-radius: 999px; background: linear-gradient(180deg, rgba(22, 56, 43, 0.96) 0%, rgba(10, 22, 18, 0.98) 100%);
        border: 1.5px solid #fde047; color: #fef08a; font-family: 'Space Grotesk', sans-serif; font-size: 0.75rem; font-weight: 800; cursor: pointer;
        box-shadow: 0 12px 30px rgba(0, 0, 0, 0.78);
      }

      .ksk-uv-stage { position: relative; width: 100%; max-width: 430px; border-radius: 6px; overflow: hidden; border: 2px solid #e6b85c; }
      .ksk-uv-stage.is-uv { border-color: #c084fc; box-shadow: 0 0 28px rgba(168, 85, 247, 0.55); }
      .ksk-uv-stage.is-uv::after { content: ''; position: absolute; inset: 0; pointer-events: none; background: radial-gradient(circle at 50% 45%, rgba(168, 85, 247, 0.26), rgba(59, 7, 100, 0.34)); mix-blend-mode: screen; }
      .ksk-uv-report { width: 100%; padding: 9px 11px; border-radius: 5px; font-size: 0.75rem; line-height: 1.45; border: 1.5px solid #c084fc; background: rgba(59, 7, 100, 0.45); color: #f3e8ff; }
      .ksk-uv-report.is-alert { border-color: #f87171; background: rgba(127, 29, 29, 0.48); color: #fecaca; }
      .ksk-uv-report.is-ok { border-color: #4ade80; background: rgba(20, 83, 45, 0.45); color: #bbf7d0; }

      .ksk-id-doc { background: linear-gradient(135deg, #e0f2fe 0%, #f1f5f9 48%, #dcfce7 100%); color: #0f172a; border-radius: 10px; border: 2px solid #64748b; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; }
      .ksk-id-top { display: flex; justify-content: space-between; align-items: center; border-bottom: 1.5px solid #94a3b8; padding-bottom: 5px; font-size: 0.70rem; font-weight: 800; color: #1e3a8a; }
      .ksk-id-main { display: flex; gap: 12px; align-items: center; }
      .ksk-id-photo { width: 80px; height: 98px; border-radius: 5px; border: 2px solid #475569; object-fit: cover; flex-shrink: 0; background: #cbd5e1; }
      .ksk-id-fields { flex: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
      .ksk-id-field span { display: block; font-size: 0.58rem; text-transform: uppercase; color: #475569; font-weight: 700; }
      .ksk-id-field strong { font-family: 'Space Grotesk', monospace; font-size: 0.90rem; color: #0f172a; }
      .ksk-id-dob { grid-column: 1 / -1; background: rgba(254, 240, 138, 0.75); border: 1.5px solid #ca8a04; border-radius: 5px; padding: 5px 8px; }
      .ksk-id-dob strong { font-size: 1.08rem; color: #7c2d12; }

      .ksk-tabs { display: flex; gap: 4px; flex-wrap: wrap; }
      .ksk-shop-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .ksk-shop-card { padding: 8px 10px; border-radius: 5px; background: rgba(15, 28, 25, 0.84); border: 1px solid rgba(148, 163, 184, 0.22); display: flex; align-items: center; gap: 9px; }
      .ksk-shop-card.is-owned { border-color: rgba(74, 222, 128, 0.55); background: rgba(22, 163, 74, 0.12); }
      .ksk-shop-card.is-hit { border-color: rgba(250, 204, 21, 0.75); background: rgba(234, 179, 8, 0.12); }
      .ksk-shop-card.is-decor-off { border-color: rgba(148, 163, 184, 0.40); background: rgba(30, 41, 59, 0.45); }
      .ksk-shop-thumb { width: 46px; height: 46px; border-radius: 4px; background: #091014; border: 1px solid rgba(230, 184, 92, 0.28); flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
      .ksk-shop-thumb img { width: 42px; height: 42px; display: block; }
      .ksk-shop-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
      .ksk-shop-info strong { font-size: 0.78rem; color: #fef3c7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .ksk-shop-info span { font-size: 0.67rem; color: #94a3b8; line-height: 1.3; }
      .ksk-shop-btns { display: flex; flex-direction: column; gap: 4px; align-items: stretch; flex-shrink: 0; }

      .ksk-report-rows { display: flex; flex-direction: column; gap: 6px; }
      .ksk-report-row { display: flex; justify-content: space-between; align-items: center; padding: 7px 10px; border-radius: 4px; background: rgba(15, 25, 24, 0.78); font-size: 0.79rem; }
      .ksk-report-row.is-total { background: rgba(230, 184, 92, 0.18); border: 1px solid rgba(230, 184, 92, 0.48); font-weight: 800; color: #fef08a; }
      .ksk-row-opt { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 10px; border-radius: 4px; background: rgba(15, 28, 25, 0.78); border: 1px solid rgba(148, 163, 184, 0.18); font-size: 0.78rem; flex-wrap: wrap; }

      @media (pointer: coarse) {
        .ksk-btn { min-height: 32px; }
        .ksk-btn-xs { min-height: 29px; padding: 4px 8px; }
        .ksk-key3d { height: 38px; font-size: 1.04rem; }
        .ksk-win-ctrl { width: 28px; height: 28px; font-size: 0.90rem; }
      }
      @media (max-width: 820px) {
        .ksk-shell { height: min(88dvh, 680px); min-height: 440px; border-radius: 4px; }
        .ksk-menu-scrim { flex-direction: column; padding: 14px; gap: 14px; }
        .ksk-menu-left, .ksk-menu-card { width: 100%; }
        .ksk-title { font-size: 1.65rem; }
        .ksk-hud-top { top: 4px; left: 4px; right: 4px; gap: 4px; }
        .ksk-island { padding: 3px 5px; gap: 3px; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
        .ksk-island::-webkit-scrollbar { display: none; }
        .ksk-rep-box { min-width: 78px; }
        .ksk-money-box { font-size: 0.76rem; }
        .ksk-client-bubble { width: 244px; padding: 6px 8px; }
        .ksk-client-bubble.is-docked-away { top: 82px !important; left: 6px !important; width: 224px; }
        .ksk-pay-grid { grid-template-columns: 1fr; gap: 6px; }
        .ksk-keypad-shell { grid-template-columns: minmax(0, 1fr) 122px; }
        .ksk-notes-row { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .ksk-coins-row { grid-template-columns: repeat(5, minmax(0, 1fr)); }
        .ksk-shop-grid, .ksk-ledger-grid { grid-template-columns: 1fr; }
        .ksk-modal-bg { padding: 6px; }
        .ksk-modal-card { max-height: 96%; }
        .ksk-id-main { flex-direction: column; align-items: flex-start; }
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 3. GENERATORY MODALI I KONSOLI PŁATNICZEJ 3×4 (v3.7 ADAPTIVE+)
  // =========================================================================
  function buildModalHeaderControls(canMinimize = true, canClose = true, closeTitle = 'Zamknij [Esc]') {
    return `
      <div class="ksk-win-controls">
        ${canMinimize ? '<button type="button" class="ksk-win-ctrl" data-mod-act="minimize" title="Zwiń okno do ikonki">—</button>' : ''}
        ${canClose ? `<button type="button" class="ksk-win-ctrl" data-mod-act="close" title="${esc(closeTitle)}">×</button>` : ''}
      </div>
    `;
  }

  function buildIdCardModalHtml(session, client, kli, dane) {
    const photo = kli.getClientIdPortrait(client);
    const cutoffStr = `${String(session.date.d).padStart(2, '0')}.${String(session.date.m).padStart(2, '0')}.${session.date.y - 18}`;
    const baseVal = client.totalActualGr > 0 ? client.totalActualGr : 2000;
    const bribedGr = Math.round(baseVal * 1.60);
    const nextMinorNum = (session.dayStats.minorsServed || 0) + 1;
    const finePct = Math.round(dane.getProgressiveMinorFineChance(nextMinorNum) * 100);

    return `
      <div class="ksk-modal-card" style="max-width:520px;">
        <div class="ksk-modal-head" data-win-drag="modal" title="Chwyć i przeciągnij okno">
          <h3>Dowód Osobisty — Kontrola Wieku 18+</h3>
          ${buildModalHeaderControls(true, true)}
        </div>
        <div class="ksk-modal-body">
          <div class="ksk-id-doc">
            <div class="ksk-id-top">
              <span>RZECZPOSPOLITA MECEPY · DOWÓD OSOBISTY</span>
              <span>SERIA MC-${String(client.pesel || '0000').slice(0, 4)}</span>
            </div>
            <div class="ksk-id-main">
              <img class="ksk-id-photo" src="${photo}" alt="Zdjęcie dowodowe" />
              <div class="ksk-id-fields">
                <div class="ksk-id-field"><span>Imię</span><strong>${esc(client.name)}</strong></div>
                <div class="ksk-id-field"><span>Nazwisko</span><strong>${esc(client.surname)}</strong></div>
                <div class="ksk-id-field" style="grid-column:1/-1;"><span>Numer PESEL</span><strong>${esc(client.pesel)}</strong></div>
                <div class="ksk-id-field ksk-id-dob"><span>Data urodzenia</span><strong>${esc(client.dobText)}</strong></div>
              </div>
            </div>
          </div>
          <div class="ksk-row-opt" style="font-size:0.75rem;">
            <span>Dzisiejsza data: <strong style="color:#fef08a;">${esc(dane.formatDatePl(session.date))}</strong></span>
            <span>Pełnoletni do: <strong style="color:#4ade80;">${esc(cutoffStr)}</strong></span>
          </div>
          <div style="font-size:0.72rem;color:#cbd5e1;line-height:1.45;">
            Jeśli klient jest niepełnoletni, możesz <strong>odmówić</strong> (+3 Renomy) albo <strong>przymknąć oko</strong> (+60% ceny${client.totalActualGr > 0 ? `: ${esc(dane.formatPln(bribedGr))}` : ''}, kara Renomy i <strong>${finePct}%</strong> ryzyka mandatu 150 zł).
          </div>
        </div>
        <div class="ksk-modal-foot">
          <button type="button" class="ksk-btn ksk-btn-red" data-mod-act="id-refuse">Odmów 18+</button>
          <div style="display:flex;gap:6px;">
            <button type="button" class="ksk-btn ksk-btn-gold" data-mod-act="id-sell-risk">Przymknij oko (+60%)</button>
            <button type="button" class="ksk-btn ksk-btn-green" data-mod-act="id-accept">Oddaj dowód</button>
          </div>
        </div>
      </div>
    `;
  }

  function buildMagnifierModalHtml(noteObj, session, gfx, dane) {
    const imgUrl = gfx.getBanknoteDataUrl(noteObj, 420, 210);
    const spec = dane.BANKNOTE_MAP.get(noteObj.valueGr) || dane.BANKNOTES[0];
    const hasUv = dane.hasUpgrade(session, 'eq_uv_lamp');
    const wearSpec = (!noteObj.isFake && noteObj.wearType && dane.BANKNOTE_WEAR_MAP)
      ? dane.BANKNOTE_WEAR_MAP.get(noteObj.wearType)
      : null;

    let uvPanelHtml = '';
    if (hasUv) {
      if (noteObj.isFake) {
        uvPanelHtml = `<div class="ksk-uv-report is-alert"><strong>${esc(noteObj.uvNote || 'DETEKTOR UV: Wykryto fałszywy banknot!')}</strong><br/><span>Odrzucenie podróbki z Lampą UV daje <b>+5 Renomy</b>.</span></div>`;
      } else {
        const okTxt = wearSpec ? wearSpec.uvNote : `DETEKTOR UV: Banknot autentyczny (${spec.label})!`;
        uvPanelHtml = `<div class="ksk-uv-report is-ok"><strong>${esc(okTxt)}</strong></div>`;
      }
    }

    const wearNoticeHtml = (!hasUv && noteObj.suspectAlert)
      ? `<div style="width:100%;font-size:0.72rem;color:#fef08a;background:rgba(146,64,14,0.34);padding:7px 10px;border-radius:5px;border:1px solid rgba(250,204,21,0.45);line-height:1.4;">
           <strong>Wskazówka:</strong> Uszkodzenie obiegowe (naderwany róg, zagięcie, plamka) <b>nie czyni</b> banknotu fałszywką! Sprawdź 4 punkty poniżej.
         </div>`
      : '';

    return `
      <div class="ksk-modal-card" style="max-width:540px;">
        <div class="ksk-modal-head" data-win-drag="modal">
          <h3>${gfx.renderIconSvg(hasUv ? 'spark' : 'search', 16)} ${hasUv ? 'Lupa + Lampa UV' : 'Lupa Banknotu'} (${esc(spec.label)})</h3>
          ${buildModalHeaderControls(true, true)}
        </div>
        <div class="ksk-modal-body" style="align-items:center;">
          <div class="ksk-uv-stage ${hasUv ? 'is-uv' : ''}">
            <img src="${imgUrl}" alt="Powiększony banknot Banku Mecepy" style="width:100%;display:block;" />
          </div>
          ${uvPanelHtml}
          ${wearNoticeHtml}
          <div style="width:100%;font-size:0.72rem;color:#cbd5e1;background:rgba(15,25,24,0.85);padding:9px 11px;border-radius:5px;border:1px solid rgba(148,163,184,0.2);line-height:1.45;">
            <strong style="color:#fef08a;">Punkty kontrolne dla ${esc(spec.label)}:</strong><br/>
            1. Nagłówek: <strong>WYDANO PRZEZ BANK MECEPY</strong> · 2. Władca: <strong>${esc(spec.kingName)}</strong>.<br/>
            3. Pionowy pasek zabezpieczający i numer seryjny · 4. Kolor zgodny z nominałem.
          </div>
        </div>
        <div class="ksk-modal-foot">
          <button type="button" class="ksk-btn ksk-btn-red" data-mod-act="reject-fake">Odrzuć fałszywkę!</button>
          <button type="button" class="ksk-btn ksk-btn-green" data-mod-act="accept-note">Oryginał (Przyjmij)</button>
        </div>
      </div>
    `;
  }

  function buildWholesaleModalHtml(session, activeTab, directorStatus, dane, prodMod, gfx) {
    const isReportPhase = session.phase === 'report';
    const allProds = prodMod.getAllProducts().filter((p) => dane.isProductUnlocked(session, p.id));

    const lowList = allProds.filter((p) => (Math.max(0, Number(session.stock[p.id]) || 0)) <= 2);
    const promoList = allProds.filter((p) => dane.getProductMarketInfo(session, p).wholesaleTrend < 0);

    const cats = [
      { id: 'all',          label: 'Wszystkie' },
      { id: 'low',          label: `Braki (${lowList.length})` },
      { id: 'promo',        label: `Promocje (${promoList.length})` },
      { id: 'counter_rack', label: 'Ekspozytor' },
      { id: 'basics_rack',  label: 'Stojak Podst.' },
      { id: 'center',       label: 'Lada i Tytoń' },
      { id: 'right',        label: 'Lodówka i Kawa' },
      { id: 'left',         label: 'Prasa i Zdrapki' },
      { id: 'right_ext',    label: 'Nowy Regał' },
      { id: 'under_left',   label: 'Dół: GSM/Retro' },
      { id: 'under_center', label: 'Dół: Środek' },
      { id: 'under_right',  label: 'Dół: Kram/Szama' }
    ];

    let filtered = allProds;
    if (activeTab === 'low') filtered = lowList;
    else if (activeTab === 'promo') filtered = promoList;
    else if (activeTab !== 'all') filtered = allProds.filter((p) => p.zone === activeTab);

    const discPct = dane.getWholesaleDiscountPct(session);
    const delCap = dane.getDeliveryCap(session);
    const hasFastRestock = dane.hasUpgrade(session, 'eq_fast_restock');
    const hitId = session.hitOfDayProdId || null;
    const curMargin = dane.getMarginSpec(session);
    const debtLim = dane.DEBT_WHOLESALE_LIMIT_GR;

    const emptyMsg = activeTab === 'low'
      ? 'Świetnie — żadna z odblokowanych półek nie ma niskiego stanu (≤2 szt.)!'
      : (activeTab === 'promo'
          ? 'Brak aktywnych promocji hurtowych wśród odblokowanych towarów dzisiaj.'
          : 'Brak odblokowanych towarów w tej strefie — sprawdź Licencje w Ulepszeniach!');

    const cards = filtered.length === 0
      ? `<div style="grid-column:1/-1;font-size:0.78rem;color:#94a3b8;text-align:center;padding:18px;">${esc(emptyMsg)}</div>`
      : filtered.map((p) => {
          const stock = Math.max(0, Number(session.stock[p.id]) || 0);
          const mkt = dane.getProductMarketInfo(session, p);
          const packCostGr = dane.getWholesalePackCostGr(session, p);
          const unitBuy = Math.round(packCostGr / Math.max(1, p.packSize));
          const profit = mkt.effectivePriceGr - unitBuy;
          const canBuy = (session.moneyGr - packCostGr >= debtLim) && session.deliveries.length < delCap;
          const thumb = prodMod.getProductThumbnail(p.id, 48, 48);
          const isHit = hitId === p.id;

          let mktBadge = '';
          if (mkt.wholesaleTrend < 0) mktBadge = `<span class="ksk-mkt-badge is-promo">HURT -${Math.round((1 - mkt.wholesaleMult) * 100)}%</span>`;
          else if (mkt.wholesaleTrend > 0) mktBadge = `<span class="ksk-mkt-badge is-hike">HURT +${Math.round((mkt.wholesaleMult - 1) * 100)}%</span>`;

          const retailColor = mkt.retailTrend > 0 ? '#fca5a5' : (mkt.retailTrend < 0 ? '#4ade80' : '#e2e8f0');
          const retailArrow = mkt.retailTrend > 0 ? '▲ ' : (mkt.retailTrend < 0 ? '▼ ' : '');
          const costHtml = packCostGr !== p.packCostGr
            ? `<s style="opacity:0.55;margin-right:4px;">${esc(dane.formatPln(p.packCostGr))}</s><b style="color:${packCostGr < p.packCostGr ? '#4ade80' : '#fca5a5'};">${esc(dane.formatPln(packCostGr))}</b>`
            : `<b>${esc(dane.formatPln(packCostGr))}</b>`;

          return `
            <div class="ksk-shop-card ${isHit ? 'is-hit' : ''}">
              <div class="ksk-shop-thumb"><img src="${thumb}" alt="" /></div>
              <div class="ksk-shop-info">
                <strong>${isHit ? '<span style="color:#fde047;">★ </span>' : ''}${esc(p.name)} ${p.age18 ? '<span style="color:#f87171;">[18+]</span>' : ''}${mktBadge}</strong>
                <span>Stan: <b style="color:${stock <= 2 ? '#f87171' : '#86efac'};">${stock} szt.</b> · Detal: <b style="color:${retailColor};">${retailArrow}${esc(dane.formatPln(mkt.effectivePriceGr))}</b> (${profit >= 0 ? '+' : ''}${esc(dane.formatPln(profit))}/szt.)</span>
                <span>Paczka: ${p.packSize} szt. za ${costHtml}</span>
              </div>
              <div class="ksk-shop-btns">
                <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-gold" data-order-prod="${esc(p.id)}" ${canBuy ? '' : 'disabled'}>Zamów</button>
                <button type="button" class="ksk-btn ksk-btn-xs ${isHit ? 'ksk-btn-green' : ''}" data-set-hit="${esc(p.id)}" title="Wystaw karteczkę HIT DNIA na szybie (większy popyt)">${isHit ? '★ HIT' : 'Hit Dnia'}</button>
              </div>
            </div>
          `;
        }).join('');

    const hitProd = hitId ? prodMod.getProductById(hitId) : null;
    const delInfo = `Kartony: <strong style="color:#fef08a;">${session.deliveries.length}/${delCap}</strong>${discPct > 0 ? ` · <span style="color:#4ade80;">Rabat -${discPct}%</span>` : ''} · Kredyt hurtowni do <strong style="color:#fca5a5;">${esc(dane.formatPln(debtLim))}</strong>${hitProd ? ` · Hit: <strong style="color:#fde047;">${esc(hitProd.shortName)}</strong>` : ''}`;
    const marketReason = (directorStatus && directorStatus.marketReason) || 'Rynek osiedlowy w równowadze';
    const tempoLabel = (directorStatus && directorStatus.tempoLabel) || 'Standardowe tempo ruchu';

    return `
      <div class="ksk-modal-card">
        <div class="ksk-modal-head" data-win-drag="modal">
          <h3>${gfx.renderIconSvg('truck', 16)} Zeszyt Hurtowni · Kasa: <span style="color:${session.moneyGr < 0 ? '#f87171' : '#86efac'};">${esc(dane.formatPln(session.moneyGr))}</span></h3>
          ${buildModalHeaderControls(!isReportPhase, true, isReportPhase ? 'Wróć do Raportu Dnia' : 'Zamknij [Esc]')}
        </div>
        <div class="ksk-modal-body">
          <div class="ksk-market-strip">
            <span>Koniunktura rynku: <strong style="color:${curMargin.color};">${esc(curMargin.label)}</strong> — ${esc(marketReason)}</span>
            <span style="font-size:0.67rem;color:#94a3b8;">Ruch: <strong style="color:#fef3c7;">${esc(tempoLabel)}</strong></span>
          </div>
          <div class="ksk-tabs">
            ${cats.map((c) => `<button type="button" class="ksk-btn ksk-btn-xs ${activeTab === c.id ? 'is-active' : ''}" data-shop-tab="${c.id}">${esc(c.label)}</button>`).join('')}
          </div>
          <div class="ksk-shop-grid">${cards}</div>
        </div>
        <div class="ksk-modal-foot">
          <span style="font-size:0.71rem;color:#cbd5e1;">${delInfo}</span>
          <div style="display:flex;gap:6px;">
            ${hasFastRestock && session.deliveries.length > 0 ? '<button type="button" class="ksk-btn ksk-btn-green" data-mod-act="unpack-all">Rozłóż wszystkie kartony</button>' : ''}
            <button type="button" class="ksk-btn ${isReportPhase ? 'ksk-btn-gold' : ''}" data-mod-act="close">${isReportPhase ? 'Wróć do Raportu' : 'Zamknij'}</button>
          </div>
        </div>
      </div>
    `;
  }

  // NOWY MODAL v3.7: Zeszyt Kioskarza (Bywalcy, Długi „Na krechę”, Event Dnia i Rynek)
  function buildLedgerModalHtml(session, activeTab, directorStatus, dane, kli, prodMod, gfx) {
    const isReportPhase = session.phase === 'report';
    const regulars = (kli && Array.isArray(kli.RECURRING_REGULARS)) ? kli.RECURRING_REGULARS : [];
    const visitsMap = (session && session._regularVisits) || {};
    const creditMap = (session && session.creditTabs) || {};
    const dayEvt = kli.getDayEventById(session.dayEvent || 'normal');
    const curMargin = dane.getMarginSpec(session);

    const knownCount = regulars.filter((r) => (Number(visitsMap[r.id]) || 0) > 0).length;
    const totalCreditGr = Object.values(creditMap).reduce((s, v) => s + (Number(v) || 0), 0);

    const tabs = [
      { id: 'regulars', label: `Stali Bywalcy (${knownCount}/${regulars.length})` },
      { id: 'market',   label: 'Rynek, Event i Koniunktura' }
    ];

    let bodyContent = '';
    if (activeTab === 'market') {
      const allProds = prodMod.getAllProducts().filter((p) => dane.isProductUnlocked(session, p.id));
      const promos = allProds.filter((p) => dane.getProductMarketInfo(session, p).wholesaleTrend < 0);
      const hikes = allProds.filter((p) => dane.getProductMarketInfo(session, p).wholesaleTrend > 0);
      const ch = session.dailyChallenge;

      bodyContent = `
        <div class="ksk-row-opt" style="border-color:${dayEvt.color};">
          <div style="display:flex;flex-direction:column;gap:2px;">
            <strong style="color:${dayEvt.color};">Wydarzenie Dnia ${session.day}: ${esc(dayEvt.name)}</strong>
            <span style="font-size:0.72rem;color:#cbd5e1;">${esc(dayEvt.desc)}</span>
          </div>
          <span class="ksk-event-pill" style="color:${dayEvt.color};">${esc(dayEvt.badge)}</span>
        </div>

        <div class="ksk-row-opt">
          <div style="display:flex;flex-direction:column;gap:2px;">
            <strong style="color:#fef08a;">Koniunktura i rytm osiedla (sterowane automatycznie)</strong>
            <span style="font-size:0.72rem;color:#cbd5e1;">Ceny rynkowe: <b style="color:${curMargin.color};">${esc(curMargin.label)}</b> — ${esc((directorStatus && directorStatus.marketReason) || 'Rynek w równowadze')}</span>
            <span style="font-size:0.71rem;color:#94a3b8;">Tempo przy okienku: <b style="color:#fef3c7;">${esc((directorStatus && directorStatus.tempoLabel) || 'Standardowe tempo ruchu')}</b></span>
          </div>
        </div>

        ${ch ? `
          <div class="ksk-row-opt" style="border-color:${ch.completed ? '#4ade80' : 'rgba(56,189,248,0.45)'};">
            <div style="display:flex;flex-direction:column;gap:2px;">
              <strong style="color:${ch.completed ? '#4ade80' : '#7dd3fc'};">Wyzwanie Dnia: ${esc(ch.title)}</strong>
              <span style="font-size:0.71rem;color:#cbd5e1;">Nagroda: <b>+${esc(dane.formatPln(ch.rewardGr))}</b> oraz <b>+${ch.rewardRep} Renomy</b></span>
            </div>
            <strong style="color:${ch.completed ? '#4ade80' : '#fef08a'};">${ch.completed ? 'UKOŃCZONE ✓' : `${ch.progress || 0}/${ch.target}`}</strong>
          </div>
        ` : ''}

        <div class="ksk-ledger-grid">
          <div class="ksk-reg-card is-known">
            <div class="ksk-reg-top"><strong style="color:#4ade80;">Dzisiejsze promocje w Hurtowni (-25%)</strong></div>
            <div class="ksk-reg-meta">
              ${promos.length > 0
                ? promos.map((p) => `• <b>${esc(p.name)}</b> — paczka za ${esc(dane.formatPln(dane.getWholesalePackCostGr(session, p)))}`).join('<br/>')
                : 'Brak aktywnych obniżek hurtowych dla obecnych licencji.'}
            </div>
          </div>
          <div class="ksk-reg-card">
            <div class="ksk-reg-top"><strong style="color:#fca5a5;">Dzisiejsze podwyżki hurtowe (+20%/+25%)</strong></div>
            <div class="ksk-reg-meta">
              ${hikes.length > 0
                ? hikes.map((p) => `• <b>${esc(p.name)}</b> — paczka za ${esc(dane.formatPln(dane.getWholesalePackCostGr(session, p)))}`).join('<br/>')
                : 'Brak podwyżek w hurtowni dzisiaj.'}
            </div>
          </div>
        </div>
      `;
    } else {
      const sortedRegs = regulars.slice().sort((a, b) => {
        const da = Number(creditMap[a.id]) || 0;
        const db = Number(creditMap[b.id]) || 0;
        if (db !== da) return db - da;
        return (Number(visitsMap[b.id]) || 0) - (Number(visitsMap[a.id]) || 0);
      });

      const cardsHtml = sortedRegs.map((r) => {
        const visits = Math.max(0, Number(visitsMap[r.id]) || 0);
        const debtGr = Math.max(0, Number(creditMap[r.id]) || 0);
        const nextMile = getNextLoyaltyMilestone(visits);
        const pct = Math.min(100, Math.round((visits / Math.max(1, nextMile)) * 100));
        const favNames = (r.preferredItems || []).slice(0, 4).map((id) => {
          const pr = prodMod.getProductById(id);
          return pr ? pr.shortName : null;
        }).filter(Boolean).join(', ');

        return `
          <div class="ksk-reg-card ${visits > 0 ? 'is-known' : ''} ${debtGr > 0 ? 'is-debt' : ''}">
            <div class="ksk-reg-top">
              <strong>${esc(r.name)} ${esc(r.surname)}</strong>
              <span class="ksk-regular-tag">${esc(r.badge)}</span>
            </div>
            <div class="ksk-reg-meta">
              Wizyty: <b style="color:${visits > 0 ? '#4ade80' : '#64748b'};">${visits}</b> · Następna premia lojalnościowa: <b>#${nextMile}</b>
              ${debtGr > 0 ? `<br/><span style="color:#fde047;">Zeszyt „Na krechę”: <b>${esc(dane.formatPln(debtGr))}</b> (odda przy następnej wizycie)</span>` : ''}
              ${visits > 0 && favNames ? `<br/>Lubi: <span style="color:#e2e8f0;">${esc(favNames)}</span>` : '<br/><span style="opacity:0.65;">Jeszcze Cię nie odwiedził(a) — wypatruj przy okienku!</span>'}
            </div>
            <div class="ksk-reg-bar"><div style="width:${pct}%;"></div></div>
          </div>
        `;
      }).join('');

      bodyContent = `
        <div class="ksk-market-strip">
          <span>Poznani stali bywalcy: <strong style="color:#4ade80;">${knownCount}/${regulars.length}</strong> (premie przy 3., 5., 10. wizycie!)</span>
          <span>Otwarty Zeszyt „Na krechę”: <strong style="color:${totalCreditGr > 0 ? '#fde047' : '#94a3b8'};">${esc(dane.formatPln(totalCreditGr))}</strong></span>
        </div>
        <div class="ksk-ledger-grid">${cardsHtml}</div>
      `;
    }

    return `
      <div class="ksk-modal-card">
        <div class="ksk-modal-head" data-win-drag="modal">
          <h3>${gfx.renderIconSvg('book', 16)} Zeszyt Kioskarza — Bywalcy, Krecha i Rynek</h3>
          ${buildModalHeaderControls(!isReportPhase, true, isReportPhase ? 'Wróć do Raportu Dnia' : 'Zamknij [Esc]')}
        </div>
        <div class="ksk-modal-body">
          <div class="ksk-tabs">
            ${tabs.map((t) => `<button type="button" class="ksk-btn ksk-btn-xs ${activeTab === t.id ? 'is-active' : ''}" data-ledger-tab="${t.id}">${esc(t.label)}</button>`).join('')}
          </div>
          ${bodyContent}
        </div>
        <div class="ksk-modal-foot">
          <span style="font-size:0.71rem;color:#94a3b8;">Skrót klawiszowy: <b>[K]</b> — szybki podgląd bywalców, długów i promocji dnia.</span>
          <div style="display:flex;gap:6px;">
            <button type="button" class="ksk-btn ksk-btn-xs" data-mod-act="open-shop-promo">Promocje w Hurtowni</button>
            <button type="button" class="ksk-btn ${isReportPhase ? 'ksk-btn-gold' : ''}" data-mod-act="close">${isReportPhase ? 'Wróć do Raportu' : 'Zamknij'}</button>
          </div>
        </div>
      </div>
    `;
  }

  function buildUpgradesModalHtml(session, activeTab, dane, gfx) {
    const isReportPhase = session.phase === 'report';
    const tabs = dane.UPGRADE_CATEGORIES || [
      { id: 'towar', label: 'Licencje i Towar' }, { id: 'sprzet', label: 'Sprzęt i Ergonomia' },
      { id: 'logistyka', label: 'Logistyka i Paczki' }, { id: 'wizerunek', label: 'Wizerunek i Ruch' }
    ];
    const list = dane.UPGRADES.filter((u) => u.cat === activeTab);
    const ownedTotal = session.upgrades.length;
    const inDebt = session.moneyGr < 0;

    const cards = list.map((u) => {
      const owned = dane.hasUpgrade(session, u.id);
      const canBuy = !owned && !inDebt && session.moneyGr >= u.costGr;
      const iconKey = u.icon === 'card' ? 'card'
        : (u.icon === 'scan' ? 'scan'
        : (u.icon === 'spark' ? 'spark'
        : (u.icon === 'truck' ? 'truck'
        : (u.icon === 'box' || u.icon === 'parcel' ? 'box' : 'upgrade'))));
      return `
        <div class="ksk-shop-card ${owned ? 'is-owned' : ''}">
          <div class="ksk-shop-thumb" style="color:${owned ? '#4ade80' : (u.id === 'eq_uv_lamp' ? '#c084fc' : '#fde047')};">${gfx.renderIconSvg(iconKey, 20)}</div>
          <div class="ksk-shop-info">
            <strong>${esc(u.name)}</strong>
            <span>${esc(u.desc)}</span>
          </div>
          ${owned
            ? '<span style="font-size:0.70rem;font-weight:800;color:#4ade80;padding:0 6px;">KUPIONE</span>'
            : `<button type="button" class="ksk-btn ksk-btn-xs ksk-btn-gold" data-buy-upg="${esc(u.id)}" ${canBuy ? '' : 'disabled'}>${esc(dane.formatPln(u.costGr))}</button>`
          }
        </div>
      `;
    }).join('');

    return `
      <div class="ksk-modal-card">
        <div class="ksk-modal-head" data-win-drag="modal">
          <h3>${gfx.renderIconSvg('upgrade', 16)} Ulepszenia (${ownedTotal}/${dane.UPGRADES.length}) · Kasa: <span style="color:${inDebt ? '#f87171' : '#86efac'};">${esc(dane.formatPln(session.moneyGr))}</span></h3>
          ${buildModalHeaderControls(!isReportPhase, true, isReportPhase ? 'Wróć do Raportu Dnia' : 'Zamknij [Esc]')}
        </div>
        <div class="ksk-modal-body">
          ${inDebt ? '<div class="ksk-wrong-alert">Jesteś na debecie — spłać najpierw minus na koncie, aby kupować ulepszenia.</div>' : ''}
          <div class="ksk-tabs">
            ${tabs.map((t) => `<button type="button" class="ksk-btn ksk-btn-xs ${activeTab === t.id ? 'is-active' : ''}" data-upg-tab="${t.id}">${esc(t.label)}</button>`).join('')}
          </div>
          <div class="ksk-shop-grid">${cards}</div>
        </div>
        <div class="ksk-modal-foot">
          <span style="font-size:0.73rem;color:#94a3b8;">Każda licencja towarowa daje po 4 sztuki nowych produktów na start!</span>
          <button type="button" class="ksk-btn ${isReportPhase ? 'ksk-btn-gold' : ''}" data-mod-act="close">${isReportPhase ? 'Wróć do Raportu' : 'Zamknij'}</button>
        </div>
      </div>
    `;
  }

  function buildDecorationsModalHtml(session, activeTab, dane, gfx) {
    const isReportPhase = session.phase === 'report';
    const tabs = dane.DECORATION_CATEGORIES || [
      { id: 'all', label: 'Wszystkie' }, { id: 'rosliny', label: 'Rośliny' },
      { id: 'swiatlo', label: 'Światło & Neon' }, { id: 'klimat', label: 'Klimat PRL & Gadżety' }
    ];
    const list = activeTab === 'all'
      ? dane.DECORATIONS
      : dane.DECORATIONS.filter((d) => d.cat === activeTab);
    const ownedCount = (session.decorations || []).length;
    const activeCount = (session.activeDecorations || []).length;
    const tipPct = Math.round((dane.getDecorationTipMult(session) - 1) * 100);
    const inDebt = session.moneyGr < 0;

    const cards = list.map((d) => {
      const owned = dane.hasDecoration(session, d.id);
      const active = dane.isDecorationActive(session, d.id);
      const canBuy = !owned && !inDebt && session.moneyGr >= d.costGr;
      const thumb = typeof gfx.getDecorationThumbnail === 'function' ? gfx.getDecorationThumbnail(d.id, 52, 52) : '';

      const actionBtn = !owned
        ? `<button type="button" class="ksk-btn ksk-btn-xs ksk-btn-gold" data-buy-decor="${esc(d.id)}" ${canBuy ? '' : 'disabled'}>${esc(dane.formatPln(d.costGr))}</button>`
        : `<button type="button" class="ksk-btn ksk-btn-xs ${active ? 'ksk-btn-green' : ''}" data-toggle-decor="${esc(d.id)}">${active ? 'Wystawiona' : 'Schowana'}</button>`;

      return `
        <div class="ksk-shop-card ${owned ? (active ? 'is-owned' : 'is-decor-off') : ''}">
          <div class="ksk-shop-thumb">${thumb ? `<img src="${thumb}" alt="" />` : gfx.renderIconSvg('decor', 20)}</div>
          <div class="ksk-shop-info">
            <strong>${esc(d.name)}</strong>
            <span>Miejsce: <b style="color:#fde047;">${esc(d.spot)}</b></span>
            <span>${esc(d.desc)}</span>
          </div>
          ${actionBtn}
        </div>
      `;
    }).join('');

    return `
      <div class="ksk-modal-card">
        <div class="ksk-modal-head" data-win-drag="modal">
          <h3>${gfx.renderIconSvg('decor', 16)} Wystrój Kiosku (${ownedCount}/${dane.DECORATIONS.length}) · Kasa: <span style="color:${inDebt ? '#f87171' : '#86efac'};">${esc(dane.formatPln(session.moneyGr))}</span></h3>
          ${buildModalHeaderControls(!isReportPhase, true, isReportPhase ? 'Wróć do Raportu Dnia' : 'Zamknij [Esc]')}
        </div>
        <div class="ksk-modal-body">
          ${inDebt ? '<div class="ksk-wrong-alert">Jesteś na debecie — spłać najpierw minus, aby kupować nowe ozdoby.</div>' : ''}
          <div class="ksk-tabs">
            ${tabs.map((t) => `<button type="button" class="ksk-btn ksk-btn-xs ${activeTab === t.id ? 'is-active' : ''}" data-decor-tab="${t.id}">${esc(t.label)}</button>`).join('')}
          </div>
          <div class="ksk-shop-grid">${cards}</div>
        </div>
        <div class="ksk-modal-foot">
          <span style="font-size:0.73rem;color:#cbd5e1;">Wystawione ozdoby: <strong style="color:#4ade80;">${activeCount}</strong> · Bonus do napiwków: <strong style="color:#fde047;">+${tipPct}%</strong></span>
          <button type="button" class="ksk-btn ${isReportPhase ? 'ksk-btn-gold' : ''}" data-mod-act="close">${isReportPhase ? 'Wróć do Raportu' : 'Zamknij'}</button>
        </div>
      </div>
    `;
  }

  function buildDayReportModalHtml(session, dane, kli) {
    const st = session.dayStats;
    const rentGr = dane.getDailyRentGr(session);
    const elecGr = Math.round(Number(st.electricityGr) || 0);
    const taxGr = dane.getHighRevenueTaxGr(session);
    const interestGr = dane.getDebtInterestGr(session);
    const totalBillsGr = rentGr + elecGr + taxGr + interestGr;
    const projectedBalanceGr = session.moneyGr - totalBillsGr;

    const netGr = st.revenueGr + st.tipsGr + st.parcelFeesGr + (st.challengeRewardGr || 0) - st.wholesaleSpentGr - st.finesGr - totalBillsGr;
    const repTier = dane.getReputationTier(session.reputation);
    const dayEvt = kli.getDayEventById(session.dayEvent || 'normal');
    const ch = session.dailyChallenge;
    const openCreditGr = Object.values(session.creditTabs || {}).reduce((s, v) => s + (Number(v) || 0), 0);

    return `
      <div class="ksk-modal-card" style="max-width:590px;">
        <div class="ksk-modal-head" data-win-drag="modal">
          <h3>Raport Dnia ${session.day} · ${esc(dane.formatDatePl(session.date))}</h3>
          <span class="ksk-event-pill" style="color:${dayEvt.color};">${esc(dayEvt.badge)}</span>
        </div>
        <div class="ksk-modal-body">
          <div class="ksk-report-rows">
            <div class="ksk-report-row"><span>Obsłużeni klienci (Bezbłędne / Brak towaru)</span><strong>${st.served} (<span style="color:#4ade80;">${st.perfectServed || 0}</span> / <span style="color:#f59e0b;">${st.dismissedNoStock || 0}</span>)</strong></div>
            <div class="ksk-report-row"><span>Paczki (Odbiory / Nadania) · Usługi (Doład. / Rozm. / Zdrap.)</span><strong>${st.parcelsPicked || 0} / ${st.parcelsSent || 0} · ${st.topupsSold || 0} / ${st.exchangesDone || 0} / ${st.scratchPayoutsCount || 0}</strong></div>
            <div class="ksk-report-row"><span>Utarg ze sprzedaży</span><strong style="color:#86efac;">+${esc(dane.formatPln(st.revenueGr))}</strong></div>
            <div class="ksk-report-row"><span>Napiwki, wystrój i premie VIP / lojalności</span><strong style="color:#fde047;">+${esc(dane.formatPln(st.tipsGr))}</strong></div>
            <div class="ksk-report-row"><span>Prowizje (Paczki, Doładowania, Zdrapki)</span><strong style="color:#7dd3fc;">+${esc(dane.formatPln(st.parcelFeesGr))}</strong></div>
            ${ch ? `<div class="ksk-report-row"><span>Wyzwanie: ${esc(ch.title)}</span><strong style="color:${ch.completed ? '#4ade80' : '#94a3b8'};">${ch.completed ? `UKOŃCZONE (+${esc(dane.formatPln(ch.rewardGr))})` : 'NIEUKOŃCZONE'}</strong></div>` : ''}
            ${openCreditGr > 0 ? `<div class="ksk-report-row"><span>Zeszyt „Na krechę” (do oddania przez bywalców)</span><strong style="color:#fde047;">${esc(dane.formatPln(openCreditGr))}</strong></div>` : ''}
            <div class="ksk-report-row"><span>Zakupy w Hurtowni</span><strong style="color:#fca5a5;">-${esc(dane.formatPln(st.wholesaleSpentGr))}</strong></div>
            ${st.finesGr > 0 ? `<div class="ksk-report-row"><span>Mandaty (18+ / fałszywki)</span><strong style="color:#ef4444;">-${esc(dane.formatPln(st.finesGr))}</strong></div>` : ''}
            <div class="ksk-report-row"><span>Czynsz lokalu + Rachunek za prąd (świetlówki)</span><strong style="color:#fca5a5;">-${esc(dane.formatPln(rentGr))} / -${esc(dane.formatPln(elecGr))}</strong></div>
            ${taxGr > 0 ? `<div class="ksk-report-row"><span>Podatek obrotowy (10% powyżej 300 zł utargu)</span><strong style="color:#fca5a5;">-${esc(dane.formatPln(taxGr))}</strong></div>` : ''}
            ${interestGr > 0 ? `<div class="ksk-report-row"><span>Odsetki od debetu (5%)</span><strong style="color:#ef4444;">-${esc(dane.formatPln(interestGr))}</strong></div>` : ''}
            <div class="ksk-report-row is-total">
              <span>Bilans dnia (Saldo po rachunkach: <span style="color:${projectedBalanceGr < 0 ? '#f87171' : '#86efac'};">${esc(dane.formatPln(projectedBalanceGr))}</span>)</span>
              <span>${netGr >= 0 ? '+' : ''}${esc(dane.formatPln(netGr))}</span>
            </div>
          </div>
          <div class="ksk-row-opt" style="font-size:0.74rem;">
            <span>Renoma: <strong style="color:${repTier.color};">${Math.round(session.reputation)}/100 (${esc(repTier.label)})</strong></span>
            <span>Seria Combo: <strong style="color:#fde047;">×${session.streak || 0}</strong> (rekord ×${session.bestStreak || 0})</span>
          </div>
        </div>
        <div class="ksk-modal-foot">
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button type="button" class="ksk-btn ksk-btn-xs" data-mod-act="open-shop">Hurtownia</button>
            <button type="button" class="ksk-btn ksk-btn-xs" data-mod-act="open-upg">Ulepszenia</button>
            <button type="button" class="ksk-btn ksk-btn-xs" data-mod-act="open-decor">Wystrój</button>
            <button type="button" class="ksk-btn ksk-btn-xs" data-mod-act="open-ledger">Zeszyt</button>
          </div>
          <button type="button" class="ksk-btn ksk-btn-gold" data-mod-act="next-day">Otwórz Dzień ${session.day + 1}</button>
        </div>
      </div>
    `;
  }

  function groupChangeTray(changeTray, dane) {
    const counts = new Map();
    for (let i = 0; i < (changeTray || []).length; i++) {
      const v = changeTray[i];
      counts.set(v, (counts.get(v) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([valueGr, count]) => {
        const b = dane.BANKNOTE_MAP.get(valueGr);
        const c = dane.COIN_MAP.get(valueGr);
        return { valueGr, count, label: b ? b.label : (c ? c.label : dane.formatPln(valueGr)) };
      });
  }

  function buildPosDockHtml(session, state, dane, gfx, prodMod) {
    const active = state.activeClient;
    if (!active || active.state === 'leaving' || !active.orderRevealed) return '';
    if (state.terminalStatus === 'ready' || state.terminalStatus === 'processing') return '';

    const isCard = active.paymentMethod === 'card';
    const isScratch = active.visitType === 'scratch_win';
    const isExchange = active.visitType === 'exchange';
    const isParcelPickupCode = active.visitType === 'parcel' && !active.parcelVerified;
    const isParcelSendCode = active.visitType === 'parcel_send' && !active.sendRegistered;
    const isParcelCode = isParcelPickupCode || isParcelSendCode;
    const isTopupEntry = active.visitType === 'topup' && !active.topupVerified;
    const isTopupPaying = active.visitType === 'topup' && active.topupVerified && active.state === 'paying';
    const isPayingCash = (active.visitType === 'shopping' && !isCard && active.state === 'paying') || isScratch || isExchange || isTopupPaying;
    const scanSumGr = Math.max(0, Number(state.scannerTotalGr) || 0);
    const hasPendingRemove = Boolean(active.pendingRemoveItemUid);
    const hasClientScreen = dane.hasUpgrade(session, 'eq_pricelist');

    if (state.posCollapsed) {
      let miniLabel = `Skaner: ${dane.formatPln(scanSumGr)} (${state.trayItems.length} szt.)`;
      let btnLabel = 'Otwórz kasę [Tab]';
      let btnCls = 'ksk-btn-gold';

      if (isParcelPickupCode) { miniLabel = `Odbiór · Kod ${active.parcelCode}`; btnLabel = 'Wpisz kod'; }
      else if (isParcelSendCode) { miniLabel = `Nadanie · Kod ${active.sendCode}`; btnLabel = 'Wpisz kod'; btnCls = 'ksk-btn-blue'; }
      else if (isTopupEntry) { miniLabel = `Doładowanie: ${dane.formatPln(active.topupAmountGr)}`; btnLabel = 'Terminal'; btnCls = 'ksk-btn-blue'; }
      else if (isExchange) { miniLabel = `Rozmień: ${dane.formatPln(active.exchangeNoteGr)}`; btnLabel = 'Szuflada'; btnCls = 'ksk-btn-green'; }
      else if (isScratch) { miniLabel = `Zdrapka: ${dane.formatPln(active.scratchPrizeGr || 0)}`; btnLabel = 'Szuflada'; btnCls = 'ksk-btn-green'; }
      else if (isPayingCash) { miniLabel = `Reszta · Dał ${dane.formatPln(active.paidTotalGr)}`; btnLabel = 'Szuflada'; btnCls = 'ksk-btn-green'; }
      else if (hasPendingRemove) { miniLabel = 'KLIENT ZREZYGNOWAŁ!'; btnLabel = 'Usuń z kasy!'; btnCls = 'ksk-btn-red'; }

      const miniPills = (!isPayingCash && !isParcelCode && !isTopupEntry && state.trayItems.length > 0)
        ? state.trayItems.map((it) => {
            const p = prodMod.getProductById(it.prodId);
            const isTarget = active.pendingRemoveItemUid && active.pendingRemoveItemUid === it.trayUid;
            return `<span class="ksk-scan-pill ${isTarget ? 'is-cancel-target' : (it.matchGrade === 'yellow' ? 'is-yellow' : '')}">
              <span>${esc(p ? p.shortName : it.prodId)}</span>
              <button type="button" class="ksk-scan-rm" data-remove-tray-uid="${esc(it.trayUid)}">${isTarget ? 'USUŃ!' : '×'}</button>
            </span>`;
          }).join('')
        : '';

      return `
        <span class="ksk-pos-mini-sum">${gfx.renderIconSvg(isParcelCode ? 'box' : (isTopupEntry ? 'phone' : (isExchange ? 'exchange' : (isCard ? 'card' : 'cash'))), 14)}<span>${esc(miniLabel)}</span></span>
        ${miniPills}
        <button type="button" class="ksk-btn ksk-btn-xs ${btnCls}" data-pos-act="expand-pos">${esc(btnLabel)}</button>
      `;
    }

    const scannedPillsHtml = (!isPayingCash && !isParcelCode && !isTopupEntry && state.trayItems.length > 0)
      ? state.trayItems.map((it) => {
          const p = prodMod.getProductById(it.prodId);
          const isTarget = active.pendingRemoveItemUid && active.pendingRemoveItemUid === it.trayUid;
          const cls = isTarget ? 'is-cancel-target' : (it.matchGrade === 'yellow' ? 'is-yellow' : '');
          const effGr = p ? dane.getEffectiveProductPriceGr(session, p) : 0;
          const pricePart = hasClientScreen && p ? ` · ${dane.formatPlnShort(effGr)} zł` : '';
          return `<span class="ksk-scan-pill ${cls}"><span>${esc(p ? p.shortName : it.prodId)}${esc(pricePart)}</span><button type="button" class="ksk-scan-rm" data-remove-tray-uid="${esc(it.trayUid)}">${isTarget ? 'USUŃ!' : '×'}</button></span>`;
        }).join('')
      : `<span style="font-size:0.68rem;font-weight:800;color:#94a3b8;letter-spacing:0.05em;text-transform:uppercase;">
           ${isParcelSendCode ? 'TERMINAL PACZEK — NADANIE' : (isParcelPickupCode ? 'TERMINAL PACZEK — ODBIÓR' : (isTopupEntry ? 'TERMINAL DOŁADOWAŃ PREPAID' : (isExchange ? 'SZUFLADA — ROZMIENIANIE BANKNOTU' : (isPayingCash ? 'SZUFLADA KASOWA BANKU MECEPY' : 'KONSOLA PŁATNICZA 3×4'))))}
         </span>`;

    const barHeadHtml = `
      <div class="ksk-pos-bar-head" data-win-drag="pos">
        <div class="ksk-pos-bar-left"><span class="ksk-drag-grip">⋮⋮</span>${scannedPillsHtml}</div>
        <div class="ksk-win-controls">
          ${state.posCustomPos ? '<button type="button" class="ksk-win-ctrl" data-pos-act="reset-pos" title="Domyślne miejsce">↺</button>' : ''}
          <button type="button" class="ksk-win-ctrl" data-pos-act="collapse-pos" title="Zwiń do ikonki [Tab]">—</button>
        </div>
      </div>
    `;

    // --- TRYB A: KOD PACZKI (ODBIÓR LUB NADANIE) ---
    if (isParcelCode) {
      const codeStr = state.parcelCodeInput || '';
      const keys3x4 = [
        { k: '7' }, { k: '8' }, { k: '9' }, { k: '4' }, { k: '5' }, { k: '6' },
        { k: '1' }, { k: '2' }, { k: '3' }, { k: 'C', cls: 'is-util', lbl: 'C' }, { k: '0' }, { k: '⌫', cls: 'is-back', lbl: '⌫' }
      ];
      return `
        ${barHeadHtml}
        <div class="ksk-pay-grid">
          <div class="ksk-readout-panel ${isParcelSendCode ? 'is-card' : 'is-parcel'}">
            <div class="ksk-ro-header"><span>${gfx.renderIconSvg('box', 13)} ${isParcelSendCode ? 'NADANIE PACZKI' : 'ODBIÓR PACZKI'}</span><span class="ksk-ro-badge">KOD 4-CYFR.</span></div>
            <div class="ksk-ro-row is-active"><span>KOD</span><strong>${esc(codeStr.padEnd(4, '_'))}</strong></div>
            <div class="ksk-ro-row"><span>KROK 1</span><strong style="font-size:0.70rem;color:#cbd5e1;">Przepisz kod klienta</strong></div>
            <div class="ksk-ro-row"><span>KROK 2</span><strong style="font-size:0.70rem;color:#fef08a;">${isParcelSendCode ? 'Odłóż paczkę na regał [1]' : 'Odsłoni magazyn [1]'}</strong></div>
          </div>
          <div class="ksk-keypad-shell">
            <div class="ksk-numpad-3x4">${keys3x4.map((item) => `<button type="button" class="ksk-key3d ${item.cls || ''}" data-parcel-key="${esc(item.k)}">${esc(item.lbl || item.k)}</button>`).join('')}</div>
            <div class="ksk-keypad-actions">
              <button type="button" class="ksk-btn ksk-btn-red" data-parcel-key="C">Wyczyść</button>
              <button type="button" class="ksk-btn ${isParcelSendCode ? 'ksk-btn-blue' : 'ksk-btn-gold'} ksk-btn-enter" data-pos-act="verify-parcel" ${codeStr.length < 4 ? 'disabled' : ''}>${gfx.renderIconSvg('check', 14)} ${isParcelSendCode ? 'Zarejestruj' : 'Sprawdź kod'}</button>
            </div>
          </div>
        </div>
      `;
    }

    // --- TRYB B: DOŁADOWANIE TELEFONU PREPAID (WPISANIE KWOTY) ---
    if (isTopupEntry) {
      const curGr = dane.parsePlnInputToGr(state.posInputStr || '0');
      const keys3x4 = [
        { k: '7' }, { k: '8' }, { k: '9' }, { k: '4' }, { k: '5' }, { k: '6' },
        { k: '1' }, { k: '2' }, { k: '3' }, { k: ',', cls: 'is-util', lbl: ',' }, { k: '0' }, { k: '⌫', cls: 'is-back', lbl: '⌫' }
      ];
      return `
        ${barHeadHtml}
        <div class="ksk-pay-grid">
          <div class="ksk-readout-panel is-card">
            <div class="ksk-ro-header"><span>${gfx.renderIconSvg('phone', 13)} DOŁADOWANIE GSM</span><span class="ksk-ro-badge">${esc(active.topupOperator)}</span></div>
            <div class="ksk-ro-row"><span>PROŚBA KLIENTA</span><strong style="color:#fef08a;">${esc(dane.formatPln(active.topupAmountGr))}</strong></div>
            <div class="ksk-ro-row is-active"><span>WPISANA KWOTA</span><strong>${esc(dane.formatPln(curGr))}</strong></div>
            <div class="ksk-ro-row"><span>TWOJA PROWIZJA</span><strong style="color:#4ade80;">+${esc(dane.formatPln(active.topupFeeGr))}</strong></div>
          </div>
          <div class="ksk-keypad-shell">
            <div class="ksk-numpad-3x4">${keys3x4.map((item) => `<button type="button" class="ksk-key3d ${item.cls || ''}" data-np-key="${esc(item.k)}">${esc(item.lbl || item.k)}</button>`).join('')}</div>
            <div class="ksk-keypad-actions">
              <button type="button" class="ksk-btn ksk-btn-red" data-np-key="C">Wyczyść</button>
              <button type="button" class="ksk-btn ksk-btn-blue ksk-btn-enter" data-pos-act="confirm-charge">${gfx.renderIconSvg('check', 14)} Doładuj [Enter]</button>
            </div>
          </div>
        </div>
      `;
    }

    const hasAutoSync = dane.hasUpgrade(session, 'eq_scanner');
    const hasChangeHelper = dane.hasUpgrade(session, 'eq_change_helper');
    const hasAutoChange = dane.hasUpgrade(session, 'eq_auto_change');
    const hasUv = dane.hasUpgrade(session, 'eq_uv_lamp');
    const curInputGr = dane.parsePlnInputToGr(state.posInputStr || '0');
    const chargedGr = isPayingCash ? ((isScratch || isExchange) ? 0 : active.chargedGr) : curInputGr;
    const targetOutGr = isScratch
      ? (active.scratchPrizeGr || 0)
      : (isExchange ? (active.exchangeNoteGr || 0) : (isPayingCash ? Math.max(0, active.paidTotalGr - active.chargedGr) : 0));
    const givenGr = state.changeTray.reduce((s, v) => s + v, 0);
    const awaitingCreditChoice = Boolean(active.visitType === 'shopping' && active.state === 'paying' && active.wantsCreditShortageGr > 0 && active.creditDecision === null);

    let suspectBannerHtml = '';
    const firstPaperNote = (!isScratch && isPayingCash) ? (active.paymentNotes || []).find((n) => !n.isCoin) : null;
    if (isPayingCash && !isScratch && active.hasSuspectAlert && firstPaperNote) {
      suspectBannerHtml = `
        <div class="ksk-suspect-banner">
          <span style="display:inline-flex;align-items:center;gap:6px;">${gfx.renderIconSvg('alert', 15)}<span>${esc(active.suspectAlertReason || 'Sprawdź banknot pod lupą!')}</span></span>
          <button type="button" class="ksk-btn ksk-btn-xs ${hasUv ? 'ksk-btn-uv' : 'ksk-btn-gold'}" data-pos-act="inspect-note">${gfx.renderIconSvg(hasUv ? 'spark' : 'search', 12)} ${hasUv ? 'Lupa + UV' : 'Lupa'}</button>
        </div>
      `;
    }

    let creditBannerHtml = '';
    if (awaitingCreditChoice) {
      creditBannerHtml = `
        <div class="ksk-credit-banner">
          <span style="display:inline-flex;align-items:center;gap:6px;">${gfx.renderIconSvg('book', 14)}<span>Stały bywalec prosi o <strong>${esc(dane.formatPln(active.wantsCreditShortageGr))} na zeszyt („na krechę”)</strong> — odda przy następnej wizycie!</span></span>
          <div style="display:flex;gap:5px;">
            <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-green" data-pos-act="credit-grant">Zapisz na krechę (+2 Ren.)</button>
            <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-red" data-pos-act="credit-refuse">Odmów</button>
          </div>
        </div>
      `;
    }

    let readoutHtml = '';
    if (isScratch) {
      readoutHtml = `
        <div class="ksk-readout-panel is-parcel">
          <div class="ksk-ro-header"><span>${gfx.renderIconSvg('cash', 13)} WYPŁATA ZDRAPKI</span><span class="ksk-ro-badge">GOTÓWKA</span></div>
          <div class="ksk-ro-row is-change-target"><span>DO WYPŁATY</span><strong>${esc(dane.formatPln(targetOutGr))}</strong></div>
          <div class="ksk-ro-row is-change-given"><span>UŁOŻONO</span><strong style="color:${givenGr === targetOutGr ? '#4ade80' : '#38bdf8'};">${esc(dane.formatPln(givenGr))}</strong></div>
          <div class="ksk-ro-row"><span>PROWIZJA</span><strong style="color:#86efac;">+2,50 zł</strong></div>
        </div>
      `;
    } else if (isExchange) {
      readoutHtml = `
        <div class="ksk-readout-panel is-card">
          <div class="ksk-ro-header"><span>${gfx.renderIconSvg('exchange', 13)} ROZMIENIANIE</span><span class="ksk-ro-badge">DROBNE</span></div>
          <div class="ksk-ro-row"><span>BANKNOT KLIENTA</span><strong style="color:#fef08a;">${esc(dane.formatPln(active.exchangeNoteGr))}</strong></div>
          <div class="ksk-ro-row is-change-target"><span>WYDAJ W DROBNYCH</span><strong>${esc(dane.formatPln(targetOutGr))}</strong></div>
          <div class="ksk-ro-row is-change-given"><span>UŁOŻONO</span><strong style="color:${givenGr === targetOutGr ? '#4ade80' : '#38bdf8'};">${esc(dane.formatPln(givenGr))}</strong></div>
        </div>
      `;
    } else {
      const changeTargetText = !isPayingCash
        ? '—'
        : (awaitingCreditChoice
            ? 'Decyzja o krechę'
            : ((hasChangeHelper || hasAutoChange || targetOutGr === 0) ? dane.formatPln(targetOutGr) : 'Policz sam'));
      const changeGivenText = !isPayingCash ? '—' : dane.formatPln(givenGr);
      const exactChangeGlow = isPayingCash && !awaitingCreditChoice && (hasChangeHelper || hasAutoChange || targetOutGr === 0) && givenGr === targetOutGr ? 'color:#4ade80;' : '';

      readoutHtml = `
        <div class="ksk-readout-panel ${isCard ? 'is-card' : ''}">
          <div class="ksk-ro-header"><span>${gfx.renderIconSvg(isTopupPaying ? 'phone' : (isCard ? 'card' : 'cash'), 13)} ${isTopupPaying ? 'DOŁADOWANIE' : (isCard ? 'TERMINAL KART' : 'KASA POS-99')}</span><span class="ksk-ro-badge">${active.minorBribeActive ? '+60% 18+' : (isCard ? 'KARTA' : 'GOTÓWKA')}</span></div>
          <div class="ksk-ro-row"><span>${isTopupPaying ? 'KWOTA PREPAID' : 'SUMA ZE SKANERA'}</span><strong style="color:#fef08a;">${esc(dane.formatPln(isTopupPaying ? active.topupAmountGr : scanSumGr))}</strong></div>
          <div class="ksk-ro-row ${!isPayingCash ? 'is-active' : ''}"><span>${isCard ? 'NA TERMINALU' : 'NA KASIE'}</span><strong>${esc(dane.formatPln(chargedGr))}</strong></div>
          <div class="ksk-ro-row"><span>OD KLIENTA</span><strong style="color:#86efac;">${isPayingCash ? esc(dane.formatPln(active.paidTotalGr)) : (isCard ? 'KARTA' : '—')}</strong></div>
          <div class="ksk-ro-row ${isPayingCash ? 'is-change-target' : ''}"><span>DO WYDANIA</span><strong>${esc(changeTargetText)}</strong></div>
          <div class="ksk-ro-row ${isPayingCash ? 'is-change-given' : ''}"><span>UŁOŻONO RESZTY</span><strong style="${exactChangeGlow}">${esc(changeGivenText)}</strong></div>
        </div>
      `;
    }

    if (!isPayingCash && active.visitType === 'shopping') {
      const keys3x4 = [
        { k: '7' }, { k: '8' }, { k: '9' }, { k: '4' }, { k: '5' }, { k: '6' },
        { k: '1' }, { k: '2' }, { k: '3' }, { k: ',', cls: 'is-util', lbl: ',' }, { k: '0' }, { k: '⌫', cls: 'is-back', lbl: '⌫' }
      ];
      const enterTxt = hasPendingRemove ? 'Usuń towar!' : (isCard ? 'Na Terminal<br/>[Enter]' : 'Nabij Kasę<br/>[Enter]');
      return `
        ${barHeadHtml}
        <div class="ksk-pay-grid">
          ${readoutHtml}
          <div class="ksk-keypad-shell">
            <div class="ksk-numpad-3x4">${keys3x4.map((item) => `<button type="button" class="ksk-key3d ${item.cls || ''}" data-np-key="${esc(item.k)}" ${hasPendingRemove ? 'disabled' : ''}>${esc(item.lbl || item.k)}</button>`).join('')}</div>
            <div class="ksk-keypad-actions">
              <button type="button" class="ksk-btn ksk-btn-red" data-np-key="C" ${hasPendingRemove ? 'disabled' : ''}>Wyczyść</button>
              ${hasAutoSync ? `<button type="button" class="ksk-btn ksk-btn-blue" data-pos-act="sync-scanner" ${scanSumGr <= 0 || hasPendingRemove ? 'disabled' : ''}>${gfx.renderIconSvg('scan', 12)} Przepisz</button>` : ''}
              <button type="button" class="ksk-btn ksk-btn-enter ${hasPendingRemove ? 'ksk-btn-red' : (isCard ? 'ksk-btn-blue' : 'ksk-btn-gold')}" data-pos-act="confirm-charge" ${hasPendingRemove ? 'disabled' : ''}>${enterTxt}</button>
            </div>
          </div>
        </div>
      `;
    }

    if (isPayingCash) {
      const grouped = groupChangeTray(state.changeTray, dane);
      const chipsHtml = grouped.length === 0
        ? `<span style="font-size:0.66rem;color:#64748b;">${targetOutGr === 0 && !awaitingCreditChoice ? 'Odliczone — kliknij „Zatwierdź bez reszty”' : 'Klikaj nominały poniżej, by ułożyć resztę'}</span>`
        : grouped.map((g) => `<button type="button" class="ksk-change-chip" data-rm-denom="${g.valueGr}">${g.count}× ${esc(g.label)} ×</button>`).join('');

      const notesHtml = dane.BANKNOTES.map((b) => {
        const url = gfx.getBanknoteDataUrl({ valueGr: b.valueGr, isFake: false }, 150, 75);
        return `<button type="button" class="ksk-note-slot" data-add-denom="${b.valueGr}"><img src="${url}" alt="${esc(b.label)}" /><span>${esc(b.label)}</span></button>`;
      }).join('');

      const coinsHtml = dane.COINS.map((c) => `
        <button type="button" class="ksk-coin-slot" data-add-denom="${c.valueGr}">
          <span class="ksk-coin-disc" style="--c-out:${c.outer};--c-in:${c.inner};--c-rim:${c.rim};">${esc(c.short)}</span>
          <span>${esc(c.label)}</span>
        </button>
      `).join('');

      const quietInspectBtn = (!isScratch && firstPaperNote && !active.hasSuspectAlert)
        ? `<button type="button" class="ksk-btn ksk-btn-xs" data-pos-act="inspect-note">${gfx.renderIconSvg('search', 11)} Lupa</button>`
        : '';

      const giveBtnLabel = isScratch
        ? 'Wypłać nagrodę'
        : (isExchange ? 'Wydaj drobne' : (targetOutGr === 0 && !awaitingCreditChoice ? 'Zatwierdź (bez reszty)' : 'Wydaj resztę'));

      return `
        ${barHeadHtml}
        ${suspectBannerHtml}
        ${creditBannerHtml}
        <div class="ksk-pay-grid">
          ${readoutHtml}
          <div class="ksk-drawer-right">
            <div class="ksk-change-chips"><div class="ksk-change-chip-list">${chipsHtml}</div>${quietInspectBtn}</div>
            <div class="ksk-notes-row">${notesHtml}</div>
            <div class="ksk-coins-row">${coinsHtml}</div>
            <div class="ksk-drawer-foot">
              <div style="display:flex;gap:4px;flex-wrap:wrap;">
                <button type="button" class="ksk-btn ksk-btn-xs" data-pos-act="undo-denom" ${state.changeTray.length === 0 ? 'disabled' : ''}>Cofnij</button>
                <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-red" data-pos-act="clear-denom" ${state.changeTray.length === 0 ? 'disabled' : ''}>Wyczyść</button>
                ${hasAutoChange ? `<button type="button" class="ksk-btn ksk-btn-xs ksk-btn-blue" data-pos-act="auto-change" title="Automatycznie dobierz nominały reszty" ${awaitingCreditChoice ? 'disabled' : ''}>${gfx.renderIconSvg('spark', 11)} Dobierz resztę</button>` : ''}
              </div>
              <button type="button" class="ksk-btn ksk-btn-green" data-pos-act="give-change" ${awaitingCreditChoice ? 'disabled' : ''}>${gfx.renderIconSvg('check', 13)} ${giveBtnLabel}</button>
            </div>
          </div>
        </div>
      `;
    }

    return '';
  }
  // === KONIEC CZĘŚCI 1/2 — WKLEJ CZĘŚĆ 2/2 BEZPOŚREDNIO PONIŻEJ ===
   // =========================================================================
  // 4. GŁÓWNY KONTROLER ROZGRYWKI KIOSKU MECEPY v3.7 ADAPTIVE+ (DESKTOP + MOBILE)
  // =========================================================================
  const WINPOS_KEY = 'mecepy_kiosk_winpos_v1';

  function loadSavedWinPositions() {
    try {
      const raw = JSON.parse(localStorage.getItem(WINPOS_KEY) || '{}');
      return {
        pos: raw && raw.pos && typeof raw.pos.x === 'number' && typeof raw.pos.y === 'number' ? raw.pos : null,
        bubble: raw && raw.bubble && typeof raw.bubble.x === 'number' && typeof raw.bubble.y === 'number' ? raw.bubble : null
      };
    } catch (_e) {
      return { pos: null, bubble: null };
    }
  }

  function saveWinPositions(pos, bubble) {
    try {
      localStorage.setItem(WINPOS_KEY, JSON.stringify({ pos: pos || null, bubble: bubble || null }));
    } catch (_e) {}
  }

  function isLikelyTouchDevice() {
    return Boolean(
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      ('ontouchstart' in window && navigator.maxTouchPoints > 0)
    );
  }

  function createController(ctx, initialSavedData) {
    const dane = window.KioskDane;
    const kli = window.KioskKlienci;
    const prodMod = window.KioskProdukty;
    const gfx = window.KioskGrafika;

    const CENTER_CAM_X = dane.ZONES.center.camX; // 1860

    injectStyles();

    const shell = document.createElement('div');
    shell.className = 'ksk-shell';
    ctx.board.innerHTML = '';
    ctx.board.appendChild(shell);

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.style.display = 'none';
    shell.appendChild(fileInput);

    let destroyed = false;
    let screen = 'menu';
    let settings = dane.loadSettings();
    let session = dane.createSession('normal');
    let nextTrayUid = 1;
    const savedWinPos = loadSavedWinPositions();
    const director = createAdaptiveDirector(dane);

    if (prodMod && typeof prodMod.warmSpriteCache === 'function') {
      try { prodMod.warmSpriteCache(settings.graphicsQuality || 'ultra'); } catch (_e) {}
    }

    const audio = createKioskAudio(
      () => (ctx.sound ? ctx.sound.isEnabled() : true),
      () => (ctx.sound ? ctx.sound.getVolume() : 1)
    );
    audio.setVolume(settings.masterVolume);
    audio.setRadioVolume(settings.radioVolume !== undefined ? settings.radioVolume : 0.56);
    audio.setRadioEnabled(settings.radioEnabled);
    audio.setStation(settings.radioStation || 0);

    const unlockAudio = () => audio.unlock();
    ctx.on(shell, 'pointerdown', unlockAudio);
    ctx.on(document, 'keydown', unlockAudio);

    const state = {
      cameraX: CENTER_CAM_X,
      targetCamX: CENTER_CAM_X,
      underCameraX: CENTER_CAM_X,
      targetUnderCamX: CENTER_CAM_X,
      viewMode: 'main',
      underBlend: 0,
      edgePanDir: 0,
      lampPower: 0,
      prevLightsOn: false,
      queue: [],
      activeClient: null,
      spawnTimer: 4.5,
      busSpawnCooldown: 0,
      trayItems: [],
      scannerTotalGr: 0,
      scanFlashTimer: 0,
      wrongItemAlert: null,
      dragging: null,
      heldItem: null,
      touchAssist: isLikelyTouchDevice(),
      hoverProductId: null,
      hoverZone: null,
      radioOn: settings.radioEnabled,
      radioStation: settings.radioStation || 0,
      registerFocused: false,
      registerDisplay: '0,00',
      drawerOpen: false,
      posInputStr: '',
      parcelCodeInput: '',
      changeTray: [],
      terminalStatus: 'idle',
      terminalDisplay: '0,00',
      terminalProcessTimer: 0,
      posCollapsed: true,
      posCustomPos: savedWinPos.pos,
      bubbleMinimized: false,
      bubbleCustomPos: savedWinPos.bubble,
      modalType: null,
      modalData: null,
      modalMinimized: false,
      modalCustomPos: null,
      shopTab: 'all',
      upgTab: 'towar',
      decorTab: 'all',
      ledgerTab: 'regulars'
    };

    const keysDown = new Set();
    let pointerScreen = { x: 0, y: 0, inside: false, overUi: false };
    let winDrag = null;
    let midPanDrag = null;
    let touchGesture = null;
    let canvasApi = null;
    let loop = null;
    let resizeObs = null;
    let elapsedTime = 0;
    let uiSyncAcc = 0;
    let autosaveAcc = 0;
    let elecGrAcc = 0;

    let menuScrimEl = null;
    let hudTopEl = null;
    let clientBubbleEl = null;
    let posDockEl = null;
    let heldBarEl = null;
    let modalBgEl = null;
    let modalPillEl = null;

    ctx.on(window, 'blur', () => {
      keysDown.clear();
      midPanDrag = null;
      touchGesture = null;
      state.edgePanDir = 0;
    });

    // -----------------------------------------------------------------------
    // 4A. SYSTEM PRZESUWANIA, ZAPAMIĘTYWANIA I ZWIJANIA OKIENEK UI
    // -----------------------------------------------------------------------
    function clampWinPos(x, y, el) {
      const sw = shell.clientWidth || 960;
      const sh = shell.clientHeight || 620;
      const ew = (el && el.offsetWidth) || 240;
      const eh = (el && el.offsetHeight) || 140;
      return {
        x: Math.round(dane.clamp(x, 6, Math.max(6, sw - ew - 6))),
        y: Math.round(dane.clamp(y, 48, Math.max(48, sh - eh - 6)))
      };
    }

    function applyPosDockPlacement() {
      if (!posDockEl) return;
      if (!state.posCollapsed && state.posCustomPos) {
        posDockEl.classList.add('is-custom-pos');
        const clamped = clampWinPos(state.posCustomPos.x, state.posCustomPos.y, posDockEl);
        state.posCustomPos = clamped;
        posDockEl.style.left = `${clamped.x}px`;
        posDockEl.style.top = `${clamped.y}px`;
      } else {
        posDockEl.classList.remove('is-custom-pos');
        posDockEl.style.left = '';
        posDockEl.style.top = '';
      }
    }

    function applyModalPlacement() {
      if (!modalBgEl) return;
      const card = modalBgEl.querySelector('.ksk-modal-card');
      if (!card) return;
      if (state.modalCustomPos) {
        modalBgEl.classList.add('is-floating');
        const clamped = clampWinPos(state.modalCustomPos.x, state.modalCustomPos.y, card);
        state.modalCustomPos = clamped;
        card.style.left = `${clamped.x}px`;
        card.style.top = `${clamped.y}px`;
      } else {
        modalBgEl.classList.remove('is-floating');
        card.style.left = '';
        card.style.top = '';
      }
    }

    function startWindowDrag(e, kind) {
      if (e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest('button, input, select')) return;

      let el = null;
      if (kind === 'bubble') el = clientBubbleEl;
      else if (kind === 'pos') el = posDockEl;
      else if (kind === 'modal') el = modalBgEl ? modalBgEl.querySelector('.ksk-modal-card') : null;
      if (!el) return;

      const shellRect = shell.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const curX = elRect.left - shellRect.left;
      const curY = elRect.top - shellRect.top;

      if (kind === 'bubble') {
        state.bubbleCustomPos = { x: curX, y: curY };
        el.classList.add('is-custom-pos');
        el.classList.remove('is-docked-away');
      } else if (kind === 'pos') {
        state.posCustomPos = { x: curX, y: curY };
        el.classList.add('is-custom-pos');
      } else if (kind === 'modal') {
        state.modalCustomPos = { x: curX, y: curY };
        modalBgEl.classList.add('is-floating');
      }

      el.style.left = `${Math.round(curX)}px`;
      el.style.top = `${Math.round(curY)}px`;

      winDrag = { kind, el, offsetX: e.clientX - elRect.left, offsetY: e.clientY - elRect.top };
      e.preventDefault();
    }

    ctx.on(window, 'pointermove', (e) => {
      if (midPanDrag && canvasApi) {
        const dx = e.clientX - midPanDrag.lastX;
        midPanDrag.lastX = e.clientX;
        const scale = Math.max(0.55, canvasApi.height / gfx.WORLD_H);
        const worldShift = -dx / scale;
        if (state.viewMode === 'under') state.targetUnderCamX += worldShift;
        else state.targetCamX += worldShift;
        return;
      }

      if (!winDrag || !winDrag.el) return;
      const shellRect = shell.getBoundingClientRect();
      const rawX = e.clientX - shellRect.left - winDrag.offsetX;
      const rawY = e.clientY - shellRect.top - winDrag.offsetY;
      const pos = clampWinPos(rawX, rawY, winDrag.el);

      winDrag.el.style.left = `${pos.x}px`;
      winDrag.el.style.top = `${pos.y}px`;
      if (winDrag.kind === 'bubble') state.bubbleCustomPos = pos;
      else if (winDrag.kind === 'pos') state.posCustomPos = pos;
      else if (winDrag.kind === 'modal') state.modalCustomPos = pos;
    });

    ctx.on(window, 'pointerup', () => {
      if (midPanDrag) midPanDrag = null;
      if (winDrag) {
        const k = winDrag.kind;
        winDrag = null;
        if (k === 'pos' || k === 'bubble') {
          saveWinPositions(state.posCustomPos, state.bubbleCustomPos);
          if (k === 'pos') syncPosDock();
          else syncClientBubble();
        }
      }
    });

    function getModalPillLabel(type) {
      if (type === 'id') return 'Dowód 18+';
      if (type === 'magnifier') return 'Lupa Banknotu';
      if (type === 'shop') return 'Hurtownia';
      if (type === 'upgrades') return 'Ulepszenia';
      if (type === 'decor') return 'Wystrój';
      if (type === 'ledger') return 'Zeszyt Kioskarza';
      if (type === 'settings') return 'Ustawienia';
      return 'Okno';
    }

    function syncModalPill() {
      if (!modalPillEl) return;
      if (state.modalType && state.modalMinimized && state.modalType !== 'report') {
        modalPillEl.innerHTML = `${gfx.renderIconSvg('spark', 13)} <span>Rozwiń: ${esc(getModalPillLabel(state.modalType))}</span>`;
        modalPillEl.style.display = 'inline-flex';
      } else {
        modalPillEl.style.display = 'none';
      }
    }

    function minimizeModal() {
      if (!state.modalType || state.modalType === 'report' || session.phase === 'report') return;
      state.modalMinimized = true;
      if (modalBgEl) modalBgEl.style.display = 'none';
      syncModalPill();
      audio.playClick();
    }

    function restoreModal() {
      if (!state.modalType) return;
      state.modalMinimized = false;
      renderModal();
      audio.playClick();
    }

    // -----------------------------------------------------------------------
    // 4B. KAMERA, RADIO, ŚWIATŁO, WYZWANIE DNIA, HELD ITEM, AUTO-FOCUS I KASA
    // -----------------------------------------------------------------------
    function cycleRadioStation(dir = 1) {
      if (!settings.radioEnabled) {
        settings = dane.saveSettings({ radioEnabled: true });
        audio.setRadioEnabled(true);
        state.radioOn = true;
        const st = audio.getStation();
        ctx.toast(`Radio WŁ: ${st.name} (${st.desc})`, 'info');
      } else {
        const len = RADIO_STATIONS.length;
        const nextIdx = (((settings.radioStation || 0) + dir) % len + len) % len;
        settings = dane.saveSettings({ radioStation: nextIdx });
        state.radioStation = nextIdx;
        const st = audio.setStation(nextIdx);
        ctx.toast(`Radio (${nextIdx + 1}/${len}): ${st.name} — ${st.desc}`, 'info');
      }
      syncHudTop();
    }

    function toggleRadioMute() {
      const nextOn = !settings.radioEnabled;
      settings = dane.saveSettings({ radioEnabled: nextOn });
      state.radioOn = nextOn;
      audio.setRadioEnabled(nextOn);
      const st = audio.getStation();
      ctx.toast(nextOn ? `Radio WŁ: ${st.name}` : 'Radio WYŁ', 'info');
      syncHudTop();
    }

    function mapMainCamToUnderZone(camX) {
      if (camX < 1380) return 'under_left';
      if (camX > 2340) return 'under_right';
      return 'under_center';
    }

    function mapUnderCamToMainX(uCamX) {
      if (uCamX < 1390) return dane.ZONES.left.camX;
      if (uCamX > 2310) return dane.ZONES.right.camX;
      return CENTER_CAM_X;
    }

    function setViewMode(mode, underZoneOverride = null, silent = false) {
      const next = mode === 'under' ? 'under' : 'main';
      if (next === 'under') {
        const uz = underZoneOverride || mapMainCamToUnderZone(state.targetCamX);
        const zSpec = dane.ZONES[uz] || dane.ZONES.under_center;
        state.targetUnderCamX = zSpec.camX;
        if (state.viewMode !== 'under') state.underCameraX = zSpec.camX;
      } else if (state.viewMode === 'under' && !underZoneOverride) {
        state.targetCamX = mapUnderCamToMainX(state.targetUnderCamX);
      }
      const changed = state.viewMode !== next;
      state.viewMode = next;
      if (changed && !silent) audio.playUnderSwitch(next === 'under');
      syncHudTop();
      syncPosDock();
      syncHeldBar();
      positionClientBubble();
    }

    function goToZone(zoneId) {
      if (dane.isUnderZone(zoneId)) {
        const targetUnder = zoneId === 'under' ? mapMainCamToUnderZone(state.targetCamX) : zoneId;
        if (state.viewMode === 'under' && zoneId === 'under') setViewMode('main');
        else setViewMode('under', targetUnder);
        return;
      }
      if (state.viewMode === 'under') setViewMode('main', 'keep');
      const z = dane.ZONES && dane.ZONES[zoneId];
      state.targetCamX = z ? z.camX : CENTER_CAM_X;
      syncHudTop();
    }

    function focusCameraOnRequest(reqId) {
      const cli = state.activeClient;
      if (!cli || !Array.isArray(cli.requests)) return;
      const req = cli.requests.find((r) => r.id === reqId);
      if (!req || req.status === 'cancelled') return;

      let targetProd = null;
      if (req.prodId) {
        targetProd = prodMod.getProductById(req.prodId);
      } else {
        const allProds = prodMod.getAllProducts();
        const unlocked = allProds.filter((p) => dane.isProductUnlocked(session, p.id));
        const greenInStock = unlocked.find((p) => (session.stock[p.id] || 0) > 0 && dane.evaluateProductMatch(req, p).grade === 'green');
        targetProd = greenInStock || unlocked.find((p) => dane.evaluateProductMatch(req, p).grade === 'green') || null;
      }

      if (!targetProd || !targetProd.zone) return;
      audio.playClick();
      goToZone(targetProd.zone);
      const zSpec = dane.ZONES[targetProd.zone];
      if (zSpec) {
        ctx.toast(`Półka: ${zSpec.label} (${targetProd.shortName})`, 'info');
      }
    }

    function toggleInteriorLights() {
      const curLight = gfx.computeInteriorLighting(session, state, elapsedTime);
      const nextOn = !curLight.lightsOn;
      session.lightsOverride = nextOn;
      audio.playLightSwitch(nextOn);
      if (nextOn) audio.playFluorescentStart();
      ctx.toast(nextOn ? 'Światło w kiosku: WŁĄCZONE' : 'Światło w kiosku: WYŁĄCZONE', 'info');
      syncHudTop();
    }

    function applyReputation(delta) {
      const raw = Number(delta) || 0;
      if (raw === 0) return;
      let eff = raw;
      if (raw < 0) {
        const diff = dane.getDifficultySpec(session);
        eff = -Math.max(1, Math.round(Math.abs(raw) * (diff.repPenMult || 1.0)));
      }
      session.reputation = dane.clamp((Number(session.reputation) || 50) + eff, 0, 100);
      syncHudTop();
    }

    function checkDailyChallenge() {
      if (!dane || typeof dane.updateDailyChallengeProgress !== 'function') return;
      const res = dane.updateDailyChallengeProgress(session);
      if (res && res.justCompleted && res.challenge && !res.challenge.rewarded) {
        const ch = res.challenge;
        ch.rewarded = true;
        session.moneyGr += ch.rewardGr;
        session.dayStats.challengeRewardGr = (session.dayStats.challengeRewardGr || 0) + ch.rewardGr;
        applyReputation(ch.rewardRep || 2);
        audio.playWin();
        ctx.fx.confetti({ count: 24 });
        ctx.toast(`WYZWANIE DNIA UKOŃCZONE! „${ch.title}” — premia +${dane.formatPln(ch.rewardGr)} i +${ch.rewardRep} Renomy!`, 'ok');
        syncHudTop();
      }
    }

    function maybeTriggerReceiptJam() {
      const diff = dane.getDifficultySpec(session);
      const jamProb = diff.jamChance !== undefined ? diff.jamChance : 0.08;
      if (session.day >= 2 && !session.receiptJammed && Math.random() < jamProb) {
        session.receiptJammed = true;
        audio.playError();
        ctx.toast('Zaciął się papier w kasie! Kliknij kasę POS-99, by wyrwać zacięty paragon.', 'warn');
      }
    }

    function recordMistake(client, repDelta = 0, breakStreak = true) {
      if (client) client.mistakes = (client.mistakes || 0) + 1;
      if (breakStreak && (session.streak || 0) > 0) session.streak = 0;
      if (repDelta) applyReputation(repDelta);
      if (ctx.fx && typeof ctx.fx.shake === 'function') ctx.fx.shake(clientBubbleEl || shell);
      syncHudTop();
      syncClientBubble();
    }

    function triggerWrongAlert(text) {
      state.wrongItemAlert = { text: String(text || 'Tego klient nie chciał!'), timer: 3.4 };
      state.bubbleMinimized = false;
      syncClientBubble();
    }

    function recalcScannerTotal() {
      let sumGr = 0;
      for (let i = 0; i < state.trayItems.length; i++) {
        const it = state.trayItems[i];
        if (it.kind === 'product') {
          const p = prodMod.getProductById(it.prodId);
          if (p) sumGr += dane.getEffectiveProductPriceGr(session, p);
        }
      }
      if (state.activeClient && state.activeClient.minorBribeActive) {
        sumGr = Math.round(sumGr * 1.60);
      }
      state.scannerTotalGr = sumGr;
      return sumGr;
    }

    function notifyIfLastPieceTaken(prod, remainingStock) {
      if (prod && remainingStock === 0) {
        ctx.toast(`Ostatnia sztuka z półki: ${prod.shortName}! Uzupełnij w Hurtowni [O].`, 'info');
      }
    }

    function cancelHeldItem(silent = false) {
      if (!state.heldItem) return;
      if (state.heldItem.kind === 'product' && state.heldItem.prodId) {
        session.stock[state.heldItem.prodId] = (session.stock[state.heldItem.prodId] || 0) + 1;
      }
      state.heldItem = null;
      if (!silent) audio.playDrop();
      syncHeldBar();
      syncPosDock();
    }

    function returnTrayItemsToStock() {
      cancelHeldItem(true);
      for (let i = 0; i < state.trayItems.length; i++) {
        const it = state.trayItems[i];
        if (it.kind === 'product' && it.prodId) {
          session.stock[it.prodId] = (session.stock[it.prodId] || 0) + 1;
        }
      }
      state.trayItems = [];
      state.scannerTotalGr = 0;
    }

    function resetPosState() {
      state.posInputStr = '';
      state.parcelCodeInput = '';
      state.registerDisplay = '0,00';
      state.terminalDisplay = '0,00';
      state.terminalStatus = 'idle';
      state.terminalProcessTimer = 0;
      state.drawerOpen = false;
      state.changeTray = [];
      state.registerFocused = false;
      state.posCollapsed = true;
      state.scannerTotalGr = 0;
      state.wrongItemAlert = null;
      cancelHeldItem(true);
    }

    function setPosInputFromString(str) {
      state.posInputStr = str;
      const gr = dane.parsePlnInputToGr(str);
      const formatted = dane.formatPlnShort(gr);
      state.registerDisplay = formatted;
      if (state.activeClient && (state.activeClient.paymentMethod === 'card' || state.activeClient.visitType === 'topup') && state.terminalStatus !== 'processing') {
        state.terminalDisplay = formatted;
      }
      syncPosDock();
    }

    function appendPosKey(key) {
      const cli = state.activeClient;
      if (!cli || !cli.orderRevealed) return;
      const canTypeShop = cli.visitType === 'shopping' && cli.state !== 'paying' && state.terminalStatus !== 'ready' && state.terminalStatus !== 'processing';
      const canTypeTopup = cli.visitType === 'topup' && !cli.topupVerified;
      if (!canTypeShop && !canTypeTopup) return;
      if (canTypeShop && cli.pendingRemoveItemUid) { audio.playError(); ctx.toast('Najpierw usuń anulowany produkt z listy na kasie!', 'warn'); return; }

      audio.playKey();
      let cur = state.posInputStr || '';
      if (key === 'C') { setPosInputFromString(''); return; }
      if (key === '⌫') { setPosInputFromString(cur.slice(0, -1)); return; }
      if (key === ',' || key === '.') { if (cur.indexOf(',') >= 0) return; setPosInputFromString((cur || '0') + ','); return; }
      if (/^[0-9]$/.test(key)) {
        const commaIdx = cur.indexOf(',');
        if (commaIdx >= 0 && cur.length - commaIdx - 1 >= 2) return;
        if (cur.length >= 7) return;
        if (cur === '0' && key === '0') return;
        if (cur === '0' && key !== '0') cur = '';
        setPosInputFromString(cur + key);
      }
    }

    function appendParcelKey(key) {
      const cli = state.activeClient;
      if (!cli || !cli.orderRevealed) return;
      const isPickup = cli.visitType === 'parcel' && !cli.parcelVerified;
      const isSend = cli.visitType === 'parcel_send' && !cli.sendRegistered;
      if (!isPickup && !isSend) return;

      audio.playKey();
      let cur = state.parcelCodeInput || '';
      if (key === 'C') { state.parcelCodeInput = ''; syncPosDock(); return; }
      if (key === '⌫') { state.parcelCodeInput = cur.slice(0, -1); syncPosDock(); return; }
      if (/^[0-9]$/.test(key) && cur.length < 4) { state.parcelCodeInput = cur + key; syncPosDock(); }
    }

    function verifyParcelCodeOnTerminal() {
      const cli = state.activeClient;
      if (!cli || !cli.orderRevealed) return;
      const isPickup = cli.visitType === 'parcel' && !cli.parcelVerified;
      const isSend = cli.visitType === 'parcel_send' && !cli.sendRegistered;
      if (!isPickup && !isSend) return;

      const entered = String(state.parcelCodeInput || '').trim();
      if (entered.length < 4) { audio.playError(); ctx.toast('Wpisz pełny 4-cyfrowy kod paczki!', 'warn'); return; }

      if (isPickup) {
        if (entered === String(cli.parcelCode)) {
          cli.parcelVerified = true;
          state.parcelCodeInput = '';
          state.posCollapsed = true;
          dane.assignParcelDecoyCodes(session.parcels, cli.parcelId);
          audio.playParcelBeep(true);
          cli.currentSpeech = `Kod ${cli.parcelCode} potwierdzony! Odsłoniło etykiety w Magazynie Paczek [1] — podaj proszę moje pudełko!`;
          cli.talkTimer = 1.9;
          ctx.toast(`Kod ${cli.parcelCode} zatwierdzony! Przejdź najbardziej w lewo [1] do Magazynu Paczek.`, 'ok');
          if (state.viewMode === 'under') setViewMode('main', 'keep', true);
          state.targetCamX = dane.ZONES.parcels.camX;
          syncClientBubble(); syncPosDock(); syncHudTop();
        } else {
          state.parcelCodeInput = '';
          recordMistake(cli, -1, false);
          audio.playParcelBeep(false);
          cli.currentSpeech = `Nie, ${entered} to zły kod! Mój kod odbioru to ${cli.parcelCode}.`;
          cli.talkTimer = 1.8;
          ctx.toast(`Błędny kod odbioru! Klient podał ${cli.parcelCode}.`, 'warn');
          syncClientBubble(); syncPosDock();
        }
      } else if (isSend) {
        if (entered === String(cli.sendCode)) {
          cli.sendRegistered = true;
          cli.handState = 'idle';
          state.parcelCodeInput = '';
          state.posCollapsed = true;
          audio.playParcelBeep(true);
          cli.currentSpeech = `Kod nadania ${cli.sendCode} zatwierdzony! Chwyć moją niebieską paczkę z tacki i odłóż na wolny slot w Magazynie Paczek [1].`;
          cli.talkTimer = 1.9;
          ctx.toast(`Paczka ${cli.sendCode} (${cli.sendCity}) zarejestrowana! Chwyć ją z tacki i odłóż na wolny slot regału [1].`, 'ok');
          syncClientBubble(); syncPosDock(); syncHeldBar(); syncHudTop();
        } else {
          state.parcelCodeInput = '';
          recordMistake(cli, -1, false);
          audio.playParcelBeep(false);
          cli.currentSpeech = `Nie, kod nadania mojej paczki to ${cli.sendCode}, nie ${entered}!`;
          cli.talkTimer = 1.8;
          ctx.toast(`Błędny kod nadania! Klient podał ${cli.sendCode}.`, 'warn');
          syncClientBubble(); syncPosDock();
        }
      }
    }

    function completeParcelSend(slotIdx) {
      const cli = state.activeClient;
      if (!cli || cli.visitType !== 'parcel_send' || !cli.sendRegistered || cli.state === 'leaving') return false;

      const res = dane.placeOutgoingParcelInSlot(session, { code: cli.sendCode, city: cli.sendCity }, slotIdx);
      if (!res.ok) {
        audio.playError();
        ctx.toast(res.reason || 'Nie można odłożyć paczki w to miejsce!', 'warn');
        return false;
      }

      const feeGr = dane.hasUpgrade(session, 'eq_parcels_pro') ? 700 : 450;
      session.moneyGr += feeGr;
      session.dayStats.parcelFeesGr += feeGr;
      session.dayStats.parcelsSent = (session.dayStats.parcelsSent || 0) + 1;
      session.dayStats.served += 1;
      session.totalStats.served += 1;
      session.totalStats.parcelsSent = (session.totalStats.parcelsSent || 0) + 1;

      if ((cli.mistakes || 0) === 0) {
        session.streak = (session.streak || 0) + 1;
        session.bestStreak = Math.max(session.bestStreak || 0, session.streak);
        session.dayStats.perfectServed = (session.dayStats.perfectServed || 0) + 1;
      }
      applyReputation(2);
      checkDailyChallenge();
      audio.playCashBell();
      ctx.toast(`Nadano paczkę ${cli.sendCode} → ${cli.sendCity}! Prowizja +${dane.formatPln(feeGr)} (kurier odbierze jutro).`, 'ok');
      if (state.viewMode === 'under') setViewMode('main', 'keep', true);
      state.targetCamX = CENTER_CAM_X;
      makeClientLeave('happy', `Dzięki wielkie! Fajnie, że można u was szybko nadać paczkę do ${cli.sendCity}!`);
      syncHudTop(); updateConsoleScore();
      return true;
    }

    function syncScannerToPos() {
      const cli = state.activeClient;
      if (!cli || cli.visitType !== 'shopping' || !cli.orderRevealed) return;
      if (cli.pendingRemoveItemUid) { audio.playError(); ctx.toast('Najpierw wykasuj anulowany produkt z listy!', 'warn'); return; }
      if (!dane.hasUpgrade(session, 'eq_scanner')) { ctx.toast('Kup ulepszenie „Integracja Skaner → Kasa”, aby przepisywać sumę jednym klikiem!', 'info'); return; }
      const sumGr = recalcScannerTotal();
      if (sumGr <= 0) return;
      audio.playScan();
      state.scanFlashTimer = 1.0;
      setPosInputFromString(dane.formatPlnShort(sumGr));
    }

    function autoFillChangeTray() {
      const cli = state.activeClient;
      if (!cli || !dane.hasUpgrade(session, 'eq_auto_change')) return;
      if (cli.visitType === 'shopping' && cli.wantsCreditShortageGr > 0 && cli.creditDecision === null) {
        audio.playError();
        ctx.toast('Najpierw zdecyduj w sprawie Zeszytu „Na krechę”!', 'warn');
        return;
      }
      let targetGr = 0;
      if (cli.visitType === 'scratch_win') targetGr = cli.scratchPrizeGr || 0;
      else if (cli.visitType === 'exchange') {
        const half = Math.floor((cli.exchangeNoteGr || 5000) / 2);
        state.changeTray = dane.getAutoChangeDenoms(half).concat(dane.getAutoChangeDenoms((cli.exchangeNoteGr || 5000) - half));
        audio.playCoin(); syncPosDock();
        return;
      } else {
        targetGr = Math.max(0, (cli.paidTotalGr || 0) - (cli.chargedGr || 0));
      }
      state.changeTray = dane.getAutoChangeDenoms(targetGr);
      audio.playCoin();
      syncPosDock();
    }

    function enterChargingPhase(cli) {
      if (!cli) return;
      kli.prepareClientPayment(cli, session, state.trayItems);
      recalcScannerTotal();
      cli.state = 'charging';
      cli.currentSpeech = cli.paymentMethod === 'card'
        ? 'Wszystko na tacce! Przepisz kwotę ze skanera na terminal — płacę kartą.'
        : 'Wszystko się zgadza! Przepisz sumę ze skanera na kasę.';
      cli.talkTimer = 1.6;
      state.posCollapsed = false;
      if (state.viewMode === 'under') setViewMode('main', 'keep', true);
      state.targetCamX = CENTER_CAM_X;
      syncClientBubble(); syncPosDock(); syncHeldBar(); syncHudTop();
    }

    function handTerminalToClient() {
      const cli = state.activeClient;
      if (!cli || cli.paymentMethod !== 'card' || state.terminalStatus !== 'ready') return false;
      state.terminalStatus = 'processing';
      state.terminalProcessTimer = dane.hasUpgrade(session, 'eq_fast_terminal') ? 0.65 : 1.35;
      cli.handState = 'holding_card';
      cli.currentSpeech = 'Już przykładam kartę...';
      audio.playClick();
      syncClientBubble(); syncPosDock(); syncHeldBar();
      return true;
    }

    function deliverParcelToTray(parcelObj) {
      const cli = state.activeClient;
      if (!cli || cli.visitType !== 'parcel' || !cli.parcelVerified || cli.state === 'leaving') return false;

      if (parcelObj.parcelId === cli.parcelId) {
        const pObj = session.parcels.find((x) => x.id === parcelObj.parcelId);
        if (pObj) pObj.pickedUp = true;
        dane.clearParcelDecoyCodes(session.parcels);

        const feeGr = dane.hasUpgrade(session, 'eq_parcels_pro') ? 650 : 350;
        session.moneyGr += feeGr;
        session.dayStats.parcelFeesGr += feeGr;
        session.dayStats.parcelsPicked = (session.dayStats.parcelsPicked || 0) + 1;
        session.dayStats.served += 1;
        session.totalStats.served += 1;
        session.totalStats.parcelsGiven += 1;
        if ((cli.mistakes || 0) === 0) {
          session.streak = (session.streak || 0) + 1;
          session.bestStreak = Math.max(session.bestStreak || 0, session.streak);
          session.dayStats.perfectServed = (session.dayStats.perfectServed || 0) + 1;
        }
        applyReputation(2);
        checkDailyChallenge();
        audio.playCashBell();
        ctx.toast(`Wydano Paczkę ${parcelObj.code}! Prowizja +${dane.formatPln(feeGr)}`, 'ok');
        makeClientLeave('happy', 'Dzięki! Świetnie, że macie tu Magazyn Paczek!');
        syncHudTop(); updateConsoleScore();
        return true;
      }

      recordMistake(cli, -1, true);
      cli.currentSpeech = `Hej, to zła paczka (${parcelObj.displayCode})! Mój kod odbioru to ${cli.parcelCode}!`;
      cli.talkTimer = 1.8;
      triggerWrongAlert(`Zła paczka (${parcelObj.displayCode}) — szukaj ${cli.parcelCode}!`);
      audio.playError();
      ctx.toast(`Zła paczka! Klient podał kod ${cli.parcelCode}.`, 'warn');
      return false;
    }

    function deliverProductToTray(prodId, wasScanned) {
      const cli = state.activeClient;
      if (!cli || cli.visitType !== 'shopping' || (cli.state !== 'entering' && cli.state !== 'dialog' && cli.state !== 'ordering')) {
        session.stock[prodId] = (session.stock[prodId] || 0) + 1;
        audio.playDrop();
        return false;
      }
      if (!cli.orderRevealed) {
        session.stock[prodId] = (session.stock[prodId] || 0) + 1;
        audio.playError(); ctx.toast('Najpierw wysłuchaj klienta (kliknij dymek rozmowy)!', 'info');
        return false;
      }
      if (cli.pendingRemoveItemUid) {
        session.stock[prodId] = (session.stock[prodId] || 0) + 1;
        audio.playError(); ctx.toast('Najpierw wykasuj z kasy produkt, z którego klient zrezygnował!', 'warn');
        return false;
      }
      if (!wasScanned) {
        session.stock[prodId] = (session.stock[prodId] || 0) + 1;
        audio.playScanDenied();
        cli.currentSpeech = 'Hej, nie przejechał pan tym przez skaner! Najpierw zeskanuj towar!';
        cli.talkTimer = 1.6;
        ctx.toast('Najpierw zeskanuj towar przed położeniem na tackę!', 'warn');
        syncClientBubble();
        return false;
      }

      const prod = prodMod.getProductById(prodId);
      const match = kli.matchProductToRequests(cli, prod);
      if (match.grade === 'red' || !match.req) {
        session.stock[prodId] = (session.stock[prodId] || 0) + 1;
        recordMistake(cli, -1, true);
        cli.currentSpeech = match.reason || `Nie, ${prod ? prod.name.toLowerCase() : 'tego'} wcale nie chciałem!`;
        cli.talkTimer = 1.6;
        triggerWrongAlert(`KLIENT TEGO NIE CHCIAŁ: ${prod ? prod.name : 'zły produkt'}`);
        audio.playError();
        return false;
      }

      const trayUid = `tr_${nextTrayUid++}`;
      state.trayItems.push({ trayUid, kind: 'product', prodId, reqId: match.req.id, matchGrade: match.grade });
      match.req.fulfilled.push(trayUid);
      match.req.status = match.grade;
      state.wrongItemAlert = null;
      if (prod && prod.age18) cli.hasAge18Item = true;

      if (match.grade === 'yellow') {
        cli.yellowMatches = (cli.yellowMatches || 0) + 1;
        cli.currentSpeech = (match.eval && match.eval.reason) || 'Tak pół na pół, ale niech będzie.';
        cli.talkTimer = 1.5;
        ctx.toast(`Żółte dopasowanie (${prod ? prod.shortName : ''}) — możesz wymienić klikając × na kasie.`, 'info');
      }
      audio.playDrop();
      recalcScannerTotal();
      checkDailyChallenge();

      if (kli.areAllRequestsFulfilled(cli)) {
        const rethink = kli.tryTriggerRethink(cli, state.trayItems);
        if (rethink.triggered) {
          session.dayStats.rethinkCount = (session.dayStats.rethinkCount || 0) + 1;
          state.posCollapsed = false;
          state.bubbleMinimized = false;
          audio.playDialogTick();
          ctx.toast('Klient się rozmyślił! Kliknij USUŃ! przy anulowanej pozycji na kasie.', 'warn');
        } else {
          const addOn = kli.tryTriggerAddOn(cli, session);
          if (addOn.triggered) {
            session.dayStats.addOnCount = (session.dayStats.addOnCount || 0) + 1;
            state.posCollapsed = true;
            state.bubbleMinimized = false;
            audio.playDialogTick();
            ctx.toast('Klient przypomniał sobie o jeszcze jednej rzeczy!', 'info');
          } else {
            enterChargingPhase(cli);
            return true;
          }
        }
      }

      syncClientBubble(); syncPosDock(); syncHudTop();
      return true;
    }

    function removeTrayItemByUid(trayUid) {
      const cli = state.activeClient;
      if (!cli || cli.state === 'paying' || cli.state === 'leaving') return;
      if (state.terminalStatus === 'ready' || state.terminalStatus === 'processing') return;

      const idx = state.trayItems.findIndex((it) => it.trayUid === trayUid);
      if (idx < 0) return;
      const item = state.trayItems[idx];
      state.trayItems.splice(idx, 1);

      if (item.kind === 'product' && item.prodId) {
        session.stock[item.prodId] = (session.stock[item.prodId] || 0) + 1;
      }

      const prod = prodMod.getProductById(item.prodId);
      const wasCancelledTarget = Boolean(cli.pendingRemoveItemUid && cli.pendingRemoveItemUid === trayUid);

      if (wasCancelledTarget) {
        cli.pendingRemoveItemUid = null;
        audio.playClick();
        recalcScannerTotal();
        setPosInputFromString('');
        ctx.toast(`Usunięto z kasy i oddano na półkę: ${prod ? prod.name : 'towar'}`, 'ok');

        if (kli.areAllRequestsFulfilled(cli)) {
          const addOn = kli.tryTriggerAddOn(cli, session);
          if (addOn.triggered) {
            session.dayStats.addOnCount = (session.dayStats.addOnCount || 0) + 1;
            state.posCollapsed = true; state.bubbleMinimized = false;
            audio.playDialogTick(); ctx.toast('Klient dorzucił jeszcze jedną rzecz!', 'info');
            syncClientBubble(); syncPosDock();
          } else { enterChargingPhase(cli); }
        } else {
          state.posCollapsed = true;
          cli.currentSpeech = 'Dzięki za skasowanie! To poproszę jeszcze resztę z mojej listy.';
          cli.talkTimer = 1.5;
          syncClientBubble(); syncPosDock();
        }
        return;
      }

      const req = (cli.requests || []).find((r) => r.id === item.reqId);
      if (req && req.status !== 'cancelled') {
        const fi = req.fulfilled.indexOf(trayUid);
        if (fi >= 0) req.fulfilled.splice(fi, 1);
        req.status = req.fulfilled.length >= req.qty ? 'green' : 'pending';
        if (item.matchGrade === 'yellow' && (cli.yellowMatches || 0) > 0) cli.yellowMatches -= 1;
      }
      if (cli.state === 'charging') { cli.state = 'ordering'; state.posCollapsed = true; }
      recalcScannerTotal();
      setPosInputFromString('');
      audio.playDrop();
      ctx.toast(`Zdjęto z tacki: ${prod ? prod.name : 'towar'}`, 'info');
      syncClientBubble(); syncPosDock();
    }

    function removeOneDenomFromChange(valueGr) {
      const idx = state.changeTray.lastIndexOf(valueGr);
      if (idx >= 0) { state.changeTray.splice(idx, 1); audio.playClick(); syncPosDock(); }
    }

    function closeModal(force = false) {
      if (!force && session && session.phase === 'report') {
        if (state.modalType && state.modalType !== 'report') openModal('report');
        else { state.modalMinimized = false; renderModal(); }
        return;
      }

      state.modalType = null;
      state.modalData = null;
      state.modalMinimized = false;
      state.modalCustomPos = null;
      if (modalBgEl) {
        modalBgEl.style.display = 'none';
        modalBgEl.innerHTML = '';
        modalBgEl.classList.remove('is-floating');
        modalBgEl.removeAttribute('data-game-modal');
      }
      syncModalPill();
    }

    function openModal(type, data = null) {
      if (state.dragging && state.dragging.kind === 'product' && state.dragging.prodId) {
        session.stock[state.dragging.prodId] = (session.stock[state.dragging.prodId] || 0) + 1;
        state.dragging = null;
        state.edgePanDir = 0;
      }
      state.modalType = type;
      state.modalData = data;
      state.modalMinimized = false;
      renderModal();
    }

    function buildSettingsModalHtml() {
      const isReportPhase = session.phase === 'report';
      const volPct = Math.round(settings.masterVolume * 100);
      const radPct = Math.round((settings.radioVolume !== undefined ? settings.radioVolume : 0.56) * 100);
      const st = audio.getStation();
      const canFinishEarly = screen === 'play' && session.phase === 'open' && !state.activeClient;
      const qOpts = [{ id: 'low', label: 'Niska' }, { id: 'medium', label: 'Średnia' }, { id: 'ultra', label: 'Ultra HD' }];
      return `
        <div class="ksk-modal-card" style="max-width:560px;">
          <div class="ksk-modal-head" data-win-drag="modal">
            <h3>${gfx.renderIconSvg('gear', 16)} Ustawienia, Radio PRL i Tryb Telefonu</h3>
            ${buildModalHeaderControls(!isReportPhase, true, isReportPhase ? 'Wróć do Raportu Dnia' : 'Zamknij [Esc]')}
          </div>
          <div class="ksk-modal-body">
            <div class="ksk-row-opt">
              <span>Jakość grafiki, tekstur HD i shaderów</span>
              <div style="display:flex;gap:4px;">
                ${qOpts.map((q) => `<button type="button" class="ksk-btn ksk-btn-xs ${settings.graphicsQuality === q.id ? 'is-active' : ''}" data-set-qual="${q.id}">${q.label}</button>`).join('')}
              </div>
            </div>
            <div class="ksk-row-opt">
              <span>Tryb dotykowy „Kliknij → Zeskanuj → Połóż” (zalecany na telefon)</span>
              <button type="button" class="ksk-btn ksk-btn-xs ${state.touchAssist ? 'ksk-btn-green' : ''}" data-mod-act="toggle-touch">${state.touchAssist ? 'WŁ' : 'WYŁ'}</button>
            </div>
            <div class="ksk-row-opt">
              <span>Głośność ogólna (<strong data-vol-lbl>${volPct}%</strong>)</span>
              <input type="range" min="0" max="100" step="5" value="${volPct}" data-set-vol="1" style="width:155px;" />
            </div>
            <div class="ksk-row-opt">
              <span>Głośność Radia PRL (<strong data-rvol-lbl>${radPct}%</strong>)</span>
              <input type="range" min="0" max="100" step="5" value="${radPct}" data-set-rvol="1" style="width:155px;" />
            </div>
            <div class="ksk-row-opt">
              <div>
                <div style="font-weight:700;">Radio PRL (${(state.radioStation % RADIO_STATIONS.length) + 1}/${RADIO_STATIONS.length}): <strong style="color:#fde047;">${esc(st.name)}</strong></div>
                <div style="font-size:0.69rem;color:#94a3b8;">${esc(st.desc)}</div>
              </div>
              <div style="display:flex;gap:4px;">
                <button type="button" class="ksk-btn ksk-btn-xs ${settings.radioEnabled ? 'ksk-btn-green' : ''}" data-mod-act="toggle-radio">${settings.radioEnabled ? 'WŁ' : 'WYŁ'}</button>
                <button type="button" class="ksk-btn ksk-btn-xs" data-mod-act="prev-station">◀</button>
                <button type="button" class="ksk-btn ksk-btn-xs" data-mod-act="next-station">▶</button>
              </div>
            </div>
            <div class="ksk-row-opt">
              <span>Przesuwanie kamery krawędziami myszy (PC)</span>
              <button type="button" class="ksk-btn ksk-btn-xs ${settings.edgePanHover ? 'ksk-btn-green' : ''}" data-toggle-set="edgePanHover">${settings.edgePanHover ? 'WŁ' : 'WYŁ'}</button>
            </div>
            <div class="ksk-row-opt">
              <span>Cenówki rynkowe na półkach</span>
              <button type="button" class="ksk-btn ksk-btn-xs ${settings.showPriceTags ? 'ksk-btn-green' : ''}" data-toggle-set="showPriceTags">${settings.showPriceTags ? 'WŁ' : 'WYŁ'}</button>
            </div>
            ${(state.posCustomPos || state.bubbleCustomPos) ? `
              <div class="ksk-row-opt">
                <span>Zapamiętane pozycje okienek</span>
                <button type="button" class="ksk-btn ksk-btn-xs" data-mod-act="reset-win-pos">Przywróć domyślne</button>
              </div>
            ` : ''}
            ${canFinishEarly ? `
              <div class="ksk-row-opt">
                <span>Wcześniejsze zamknięcie zmiany (brak klienta)</span>
                <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-gold" data-mod-act="end-day-now">Zamknij dzień</button>
              </div>
            ` : ''}
            <div class="ksk-row-opt" style="flex-direction:column;align-items:flex-start;gap:4px;font-size:0.71rem;color:#cbd5e1;">
              <strong style="color:#fde047;">Sterowanie v3.7 (PC + Telefon):</strong>
              <span><b>Telefon:</b> przesuwaj półki jednym palcem (swipe) · dotknij towaru lub paczki, by wziąć do ręki · kliknij pozycję w dymku, by namierzyć półkę.</span>
              <span><b>PC:</b> <b>Rolka / A-D</b> · <b>1–6 / Q-W-E-R-T / X + S</b> · <b>Tab</b> (Kasa) · <b>K</b> (Zeszyt) · <b>B</b> (Hurtownia) · <b>O / P</b> (Braki / Promocje) · <b>U</b> (Ulepszenia) · <b>V</b> (Wystrój) · <b>L</b> (Lampy) · <b>N/M</b> (Radio)</span>
            </div>
          </div>
          <div class="ksk-modal-foot">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${screen === 'play' ? `<button type="button" class="ksk-btn ksk-btn-xs" data-mod-act="export-json">${gfx.renderIconSvg('save', 13)} Zapisz .json</button>` : ''}
              <button type="button" class="ksk-btn ksk-btn-xs" data-mod-act="import-json">${gfx.renderIconSvg('upload', 13)} Wczytaj .json</button>
              ${screen === 'play' ? '<button type="button" class="ksk-btn ksk-btn-xs ksk-btn-red" data-mod-act="to-menu">Menu główne</button>' : ''}
            </div>
            <button type="button" class="ksk-btn ksk-btn-gold" data-mod-act="close">${isReportPhase ? 'Wróć do Raportu' : 'Gotowe'}</button>
          </div>
        </div>
      `;
    }

    function renderModal() {
      if (!modalBgEl) return;
      if (!state.modalType) { closeModal(true); return; }
      if (state.modalMinimized && state.modalType !== 'report') {
        modalBgEl.style.display = 'none';
        syncModalPill();
        return;
      }

      let html = '';
      if (state.modalType === 'id' && state.activeClient) html = buildIdCardModalHtml(session, state.activeClient, kli, dane);
      else if (state.modalType === 'magnifier' && state.modalData) html = buildMagnifierModalHtml(state.modalData, session, gfx, dane);
      else if (state.modalType === 'shop') html = buildWholesaleModalHtml(session, state.shopTab, director.getStatus(), dane, prodMod, gfx);
      else if (state.modalType === 'ledger') html = buildLedgerModalHtml(session, state.ledgerTab, director.getStatus(), dane, kli, prodMod, gfx);
      else if (state.modalType === 'upgrades') html = buildUpgradesModalHtml(session, state.upgTab, dane, gfx);
      else if (state.modalType === 'decor') html = buildDecorationsModalHtml(session, state.decorTab, dane, gfx);
      else if (state.modalType === 'report') html = buildDayReportModalHtml(session, dane, kli);
      else if (state.modalType === 'settings') html = buildSettingsModalHtml();

      if (!html) { closeModal(true); return; }
      modalBgEl.innerHTML = html;
      modalBgEl.style.display = 'flex';
      modalBgEl.setAttribute('data-game-modal', 'open');
      syncModalPill();
      applyModalPlacement();

      const volSlider = modalBgEl.querySelector('[data-set-vol]');
      if (volSlider) {
        volSlider.addEventListener('input', (e) => {
          const pct = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
          settings = dane.saveSettings({ masterVolume: pct / 100 });
          audio.setVolume(settings.masterVolume);
          const lbl = modalBgEl.querySelector('[data-vol-lbl]');
          if (lbl) lbl.textContent = `${pct}%`;
        });
      }
      const rvolSlider = modalBgEl.querySelector('[data-set-rvol]');
      if (rvolSlider) {
        rvolSlider.addEventListener('input', (e) => {
          const pct = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
          settings = dane.saveSettings({ radioVolume: pct / 100 });
          audio.setRadioVolume(settings.radioVolume);
          const lbl = modalBgEl.querySelector('[data-rvol-lbl]');
          if (lbl) lbl.textContent = `${pct}%`;
        });
      }
    }

    // -----------------------------------------------------------------------
    // 4C. PRZEPŁYW KLIENTA, PRZEWIJANIE CISZY, PŁATNOŚCI I RAPORT DNIA
    // -----------------------------------------------------------------------
    function settleRegularCreditRepayment(cli) {
      if (!cli || !cli.regularId || !(cli.repayCreditGr > 0) || cli.creditRepaid) return;
      cli.creditRepaid = true;
      const tipExtraGr = 100;
      session.moneyGr += cli.repayCreditGr + tipExtraGr;
      session.dayStats.creditRepaidGr = (session.dayStats.creditRepaidGr || 0) + cli.repayCreditGr;
      session.dayStats.tipsGr += tipExtraGr;
      if (session.creditTabs) delete session.creditTabs[cli.regularId];
      audio.playCashBell();
      ctx.toast(`${cli.name} oddaje ${dane.formatPln(cli.repayCreditGr)} z zeszytu na krechę (+1,00 zł napiwku)!`, 'ok');
      syncHudTop();
    }

    function onOrderRevealed(cli) {
      if (!cli) return;
      settleRegularCreditRepayment(cli);
      if (cli.visitType === 'scratch_win' || cli.visitType === 'exchange') {
        state.drawerOpen = true;
        state.posCollapsed = false;
        if (cli.visitType === 'exchange' && cli.hasSuspectAlert) {
          audio.playSuspectAlert();
          ctx.toast('Zwróć uwagę na banknot do rozmienienia — sprawdź pod lupą!', 'warn');
        }
      } else if (cli.visitType === 'parcel' || cli.visitType === 'parcel_send' || cli.visitType === 'topup') {
        state.posCollapsed = false;
      }
    }

    function handleDialogAdvance(skipAll = false) {
      const cli = state.activeClient;
      if (!cli || cli.state === 'leaving') return;
      settleRegularCreditRepayment(cli);
      const res = skipAll ? kli.skipDialogToOrder(cli) : kli.advanceDialog(cli);
      audio.playDialogTick();
      if (res.revealedNow) onOrderRevealed(cli);
      syncClientBubble(); syncPosDock(); syncHeldBar();
    }

    function canSkipQuietNow() {
      return Boolean(
        screen === 'play' && session.phase === 'open' && !session.shutterJammed &&
        !state.activeClient && state.queue.length === 0 && state.spawnTimer > 2.4 &&
        session.dayTimeSec < session.dayDurationSec - 2
      );
    }

    function skipQuietWait() {
      if (!canSkipQuietNow()) return;
      const remainingDay = Math.max(0, session.dayDurationSec - session.dayTimeSec);
      const jumpSec = Math.min(Math.max(0, state.spawnTimer - 0.35), Math.max(0, remainingDay - 1));
      if (jumpSec <= 0.2) return;
      session.dayTimeSec = Math.min(session.dayDurationSec - 0.5, session.dayTimeSec + jumpSec);
      state.spawnTimer = 0.25;
      audio.playFastForward();
      ctx.toast(`Przewinięto spokojną ciszę (+${Math.round(jumpSec)} s — nadchodzi klient!).`, 'info');
      syncHudTop();
    }

    function spawnNextActiveClient() {
      if (state.activeClient || session.phase !== 'open' || session.shutterJammed) return;
      if (session.dayTimeSec >= session.dayDurationSec) { finishCurrentDay(); return; }

      let nextCli = state.queue.shift();
      if (!nextCli) nextCli = kli.generateClient(session);
      state.activeClient = nextCli;
      resetPosState();
      state.bubbleMinimized = false;
      state.trayItems = [];
      dane.clearParcelDecoyCodes(session.parcels || []);
      audio.playDoorBell();

      if (nextCli.isSpecialVip) {
        audio.playLoyaltyFanfare();
        ctx.toast(`Gość specjalny przy okienku: ${nextCli.fullName} (${nextCli.specialBadge})!`, 'info');
      } else if (nextCli.regularId && nextCli.visitCount >= 2) {
        const isMilestone = nextCli.visitCount === 3 || nextCli.visitCount === 5 || (nextCli.visitCount >= 10 && nextCli.visitCount % 5 === 0);
        if (isMilestone) audio.playLoyaltyFanfare();
        ctx.toast(
          isMilestone
            ? `Jubileuszowa wizyta bywalca: ${nextCli.fullName} (#${nextCli.visitCount} — czeka premia lojalnościowa!)`
            : `Stały bywalec wraca: ${nextCli.fullName} (wizyta #${nextCli.visitCount})`,
          isMilestone ? 'ok' : 'info'
        );
      }
      if (nextCli.orderRevealed) onOrderRevealed(nextCli);

      syncClientBubble(); syncPosDock(); syncHeldBar(); syncHudTop();
    }

    function makeClientLeave(mood, speech) {
      const cli = state.activeClient;
      if (!cli) return;
      cli.mood = mood || 'neutral';
      if (speech) cli.currentSpeech = speech;
      cli.state = 'leaving';
      cli.leaveProgress = 0;
      cli.handState = 'idle';
      dane.clearParcelDecoyCodes(session.parcels || []);
      resetPosState();
      syncClientBubble(); syncPosDock(); syncHeldBar();
    }

    function syncProgressWithConsole() {
      const rec = dane.loadRecords();
      rec.bestDay = Math.max(rec.bestDay, session.day);
      rec.bestMoneyGr = Math.max(rec.bestMoneyGr, Math.max(0, session.moneyGr));
      rec.bestStreak = Math.max(rec.bestStreak || 0, session.bestStreak || 0, session.streak || 0);
      rec.totalServed = Math.max(rec.totalServed || 0, session.totalStats.served || 0);
      rec.totalFakesCaught = Math.max(rec.totalFakesCaught || 0, session.totalStats.fakesCaught || 0);
      rec.totalMinorsStopped = Math.max(rec.totalMinorsStopped || 0, session.totalStats.minorsStopped || 0);
      dane.saveRecords(rec);
      dane.saveAutosave(session);
      if (window.GameEngine && window.GameEngine.Storage && typeof window.GameEngine.Storage.syncProgress === 'function') {
        try { window.GameEngine.Storage.syncProgress({ notify: true }); } catch (_e) {}
      }
    }

    function completeShoppingTransaction(overpaidChangeLossGr = 0) {
      const cli = state.activeClient;
      if (!cli) return;

      const repTier = dane.getReputationTier(session.reputation);
      const marginSpec = dane.getMarginSpec(session);
      const dayEvt = kli.getDayEventById(session.dayEvent || 'normal');
      const hasLed = dane.hasUpgrade(session, 'eq_led_sign');
      const hasClientScreen = dane.hasUpgrade(session, 'eq_pricelist');
      const hasHiFi = dane.hasUpgrade(session, 'eq_hifi_radio') && state.radioOn;
      const decorTipMult = dane.getDecorationTipMult(session);

      const passedFake = cli.paymentMethod === 'cash' && cli.hasFakeNote;
      const illegalMinor = cli.hasAge18Item && !cli.isAdult;
      const hasYellow = (cli.yellowMatches || 0) > 0;
      const isClean = (cli.mistakes || 0) === 0 && !passedFake && !illegalMinor;

      let earnedGr = cli.chargedGr - overpaidChangeLossGr;
      let tipGr = 0;

      if (isClean) {
        session.streak = (session.streak || 0) + 1;
        session.bestStreak = Math.max(session.bestStreak || 0, session.streak);
        session.dayStats.perfectServed = (session.dayStats.perfectServed || 0) + 1;

        const streakInfo = dane.getStreakBonusInfo(session.streak);
        const rawMult =
          (hasYellow ? 0.65 : 1.0) *
          repTier.tipMult *
          streakInfo.tipMult *
          (dayEvt.tipEventMult || 1.0) *
          (marginSpec.tipMult || 1.0) *
          (cli.patienceTipMult || 1.0) *
          (hasLed ? 1.20 : 1.0) *
          (hasClientScreen ? 1.15 : 1.0) *
          (hasHiFi ? 1.10 : 1.0) *
          decorTipMult;
        const cappedMult = Math.min(dane.TIP_MULT_CAP || 2.20, rawMult);
        tipGr = Math.round(cli.tipBaseGr * cappedMult);

        applyReputation(hasYellow ? 1 : 2);
        if (marginSpec.repBonusChance > 0 && Math.random() < marginSpec.repBonusChance) {
          applyReputation(1);
        }
        if (session.streak > 0 && session.streak % 3 === 0) {
          applyReputation(2);
          audio.playStreak();
          ctx.toast(`SERIA ×${session.streak}! Bonus +2 Renomy i +${streakInfo.tipBoostPct}% do napiwków!`, 'ok');
        }
      } else {
        session.streak = 0;
      }

      if (hasHiFi) {
        session.hifiBonusTick = (session.hifiBonusTick || 0) + 1;
        if (session.hifiBonusTick % 3 === 0) applyReputation(1);
      }

      if ((session.windowDirt || 0) < 0.15) {
        session.cleanWindowBonusTick = (session.cleanWindowBonusTick || 0) + 1;
        if (session.cleanWindowBonusTick % 2 === 0) applyReputation(1);
      }

      if (passedFake) {
        const fakeNote = (cli.paymentNotes || []).find((n) => n.isFake);
        const fakeLoss = fakeNote ? fakeNote.valueGr : 2000;
        earnedGr -= fakeLoss;
        session.dayStats.fakesMissed += 1;
        applyReputation(-4);
        audio.playError();
        if (ctx.fx) ctx.fx.shake(shell);
        ctx.toast(`UWAGA: Przyjąłeś FAŁSZYWY banknot (${dane.formatPln(fakeLoss)})!`, 'error');
      }

      if (illegalMinor) {
        session.dayStats.minorsServed += 1;
        applyReputation(-10);
        ctx.toast(cli.minorBribeActive ? 'Sprzedano 18+ nieletniemu za dopłatą (+60%)! (-10 Renomy)' : 'BŁĄD 18+: Sprzedano nieletniemu! (-10 Renomy)', 'error');
      }

      session.moneyGr = Math.round(session.moneyGr + earnedGr + tipGr);
      session.dayStats.served += 1;
      session.dayStats.revenueGr += Math.max(0, cli.chargedGr);
      session.dayStats.tipsGr += tipGr;
      session.totalStats.served += 1;
      session.totalStats.revenueGr += Math.max(0, cli.chargedGr);

      const isLoyaltyMilestone = Boolean(cli.regularId && isClean && (cli.visitCount === 3 || cli.visitCount === 5 || (cli.visitCount >= 10 && cli.visitCount % 5 === 0)));
      if (typeof cli.onServedHook === 'function') {
        try { cli.onServedHook(session, { applyRep: applyReputation, toast: ctx.toast }); } catch (_e) {}
      }

      state.trayItems = [];
      state.scannerTotalGr = 0;

      if ((cli.isSpecialVip && isClean) || isLoyaltyMilestone) {
        audio.playLoyaltyFanfare();
        if (ctx.fx && typeof ctx.fx.confetti === 'function') ctx.fx.confetti({ count: 20 });
      } else {
        audio.playCashBell();
      }

      const tipTxt = tipGr > 0 ? ` + ${dane.formatPln(tipGr)} napiwku` : '';
      ctx.toast(`Obsłużono: ${dane.formatPln(cli.chargedGr)}${tipTxt}`, 'ok');

      checkDailyChallenge();
      maybeTriggerReceiptJam();

      const byeLine = typeof kli.getFarewellLine === 'function' ? kli.getFarewellLine(cli, hasYellow ? 'yellow' : 'happy') : 'Dzięki, do widzenia!';
      makeClientLeave(hasYellow ? 'neutral' : 'happy', byeLine);
      syncHudTop(); updateConsoleScore();
      if (session.totalStats.served % 5 === 0) syncProgressWithConsole();
    }

    function confirmCharge() {
      const cli = state.activeClient;
      if (!cli || !cli.orderRevealed || cli.state === 'leaving' || cli.state === 'paying') return;

      if (session.receiptJammed) {
        audio.playError();
        ctx.toast('Kasa zablokowana — kliknij kasę POS-99, aby wyciągnąć zacięty paragon!', 'warn');
        return;
      }

      // --- OBSŁUGA DOŁADOWANIA PREPAID ---
      if (cli.visitType === 'topup' && !cli.topupVerified) {
        const enteredGr = dane.parsePlnInputToGr(state.posInputStr);
        if (enteredGr !== cli.topupAmountGr) {
          recordMistake(cli, -1, false);
          audio.playError();
          cli.currentSpeech = `Hej, prosiłem o doładowanie za dokładnie ${dane.formatPln(cli.topupAmountGr)}, nie ${dane.formatPln(enteredGr)}!`;
          cli.talkTimer = 1.7;
          ctx.toast(`Wpisz dokładnie ${dane.formatPln(cli.topupAmountGr)}!`, 'warn');
          syncClientBubble();
          return;
        }
        cli.topupVerified = true;
        cli.chargedGr = cli.topupAmountGr;
        cli.handState = 'idle';
        const dayEvt = kli.getDayEventById(session.dayEvent || 'normal');
        const pay = kli.buildCashPayment(cli.topupAmountGr, cli.tier, true, session.day || 1, {
          fakeBonus: dayEvt.fakeBonus || 0,
          difficulty: session.difficulty || 'normal'
        });
        cli.paymentNotes = pay.notes;
        cli.paidTotalGr = pay.paidGr;
        cli.isExactCashPayment = Boolean(pay.isExactPayment);
        cli.hasFakeNote = pay.hasFake;
        cli.hasSuspectAlert = Boolean(pay.hasSuspectAlert);
        cli.suspectAlertReason = pay.suspectReason || '';
        cli.expectedChangeGr = Math.max(0, cli.paidTotalGr - cli.chargedGr);
        cli.state = 'paying';
        state.drawerOpen = true;
        state.posCollapsed = false;
        state.changeTray = [];
        cli.currentSpeech = `Super, kod doładowania ${cli.topupOperator} doszedł! Proszę, daję ${dane.formatPln(cli.paidTotalGr)}.`;
        cli.talkTimer = 1.7;
        audio.playParcelBeep(true);
        if (cli.hasSuspectAlert) { audio.playSuspectAlert(); ctx.toast('Zwróć uwagę na banknot — sprawdź pod lupą!', 'warn'); }
        syncClientBubble(); syncPosDock(); syncHudTop();
        return;
      }

      if (cli.visitType !== 'shopping') return;
      if (cli.pendingRemoveItemUid) { audio.playError(); ctx.toast('Najpierw kliknij USUŃ przy anulowanym produkcie!', 'warn'); return; }
      if (!kli.areAllRequestsFulfilled(cli)) { audio.playError(); ctx.toast('Najpierw zeskanuj i połóż na tacce wszystkie zamówione rzeczy!', 'warn'); return; }

      const actualGr = kli.prepareClientPayment(cli, session, state.trayItems);
      const chargedGr = dane.parsePlnInputToGr(state.posInputStr);
      const ev = dane.evaluateChargedPrice(actualGr, chargedGr, cli.minorBribeActive, cli.totalWholesaleCostGr || 0);

      if (!ev.accepted) {
        recordMistake(cli, ev.repDelta || 0, Boolean(ev.breaksStreak));
        cli.currentSpeech = ev.remark; cli.talkTimer = 1.8; audio.playError(); ctx.toast(ev.remark, 'warn'); syncClientBubble(); return;
      }

      cli.chargedGr = chargedGr;
      if (ev.status === 'slight_over') {
        session.dayStats.overchargeCount += 1;
        recordMistake(cli, ev.repDelta, true);
        ctx.toast(`Zaokrąglono cenę w górę! Renoma ${ev.repDelta} pkt.`, 'warn');
      } else if (ev.repDelta) applyReputation(ev.repDelta);

      if (state.viewMode === 'under') setViewMode('main', 'keep', true);
      state.targetCamX = CENTER_CAM_X;

      if (cli.paymentMethod === 'card') {
        cli.state = 'charging';
        state.terminalStatus = 'ready';
        state.terminalDisplay = dane.formatPlnShort(chargedGr);
        cli.currentSpeech = `${ev.remark} Poproszę terminal — zbliżę kartę!`;
        cli.talkTimer = 1.6;
        audio.playKey();
        ctx.toast(state.touchAssist ? 'Dotknij przycisku „Podaj terminal” lub terminala po prawej!' : 'Chwyć terminal po prawej i przeciągnij do klienta!', 'info');
      } else {
        const askingCredit = cli.wantsCreditShortageGr > 0 && cli.creditDecision === null;
        if (askingCredit && chargedGr <= cli.wantsCreditShortageGr + 100) {
          cli.wantsCreditShortageGr = 0;
        }

        if (cli.wantsCreditShortageGr > 0 && cli.creditDecision === null) {
          const shortPayGr = Math.max(50, chargedGr - cli.wantsCreditShortageGr);
          if (cli.paidTotalGr !== shortPayGr) {
            const shortBuilt = kli.buildCashPayment(shortPayGr, cli.tier, false, session.day, {
              forceExactCash: true,
              difficulty: session.difficulty || 'normal'
            });
            cli.paymentNotes = shortBuilt.notes;
            cli.paidTotalGr = shortBuilt.paidGr;
            cli.isExactCashPayment = true;
            cli.hasFakeNote = false;
            cli.hasSuspectAlert = false;
            cli.suspectAlertReason = '';
          }
        } else if (cli.paidTotalGr < chargedGr) {
          const dayEvt = kli.getDayEventById(session.dayEvent || 'normal');
          const rebuilt = kli.buildCashPayment(chargedGr, cli.tier, true, session.day, {
            forceFakeNote: Boolean(cli.forceFakeNote),
            forceMinBanknoteGr: cli.forceMinBanknoteGr || 0,
            fakeBonus: dayEvt.fakeBonus || 0,
            difficulty: session.difficulty || 'normal'
          });
          cli.paymentNotes = rebuilt.notes; cli.paidTotalGr = rebuilt.paidGr;
          cli.isExactCashPayment = Boolean(rebuilt.isExactPayment);
          cli.hasFakeNote = rebuilt.hasFake;
          cli.hasSuspectAlert = Boolean(rebuilt.hasSuspectAlert); cli.suspectAlertReason = rebuilt.suspectReason || '';
        }

        cli.expectedChangeGr = Math.max(0, cli.paidTotalGr - cli.chargedGr);
        cli.state = 'paying'; state.drawerOpen = true; state.posCollapsed = false; state.changeTray = [];
        cli.currentSpeech = (cli.wantsCreditShortageGr > 0 && cli.creditDecision === null)
          ? `${ev.remark} Mam przy sobie ${dane.formatPln(cli.paidTotalGr)} — zapiszesz ${dane.formatPln(cli.wantsCreditShortageGr)} na krechę do zeszytu? Oddam przy następnej wizycie!`
          : `${ev.remark} Proszę, daję ${dane.formatPln(cli.paidTotalGr)}.`;
        cli.talkTimer = 1.6;
        audio.playCashBell();
        if (cli.hasSuspectAlert) { audio.playSuspectAlert(); ctx.toast('Zwróć uwagę na banknot — sprawdź pod lupą!', 'warn'); }
      }

      syncClientBubble(); syncPosDock(); syncHeldBar(); syncHudTop();
    }

    function confirmGiveChange() {
      const cli = state.activeClient;
      if (!cli || cli.state === 'leaving') return;
      if (cli.visitType === 'shopping' && cli.state === 'paying' && cli.wantsCreditShortageGr > 0 && cli.creditDecision === null) {
        audio.playError();
        ctx.toast('Najpierw zdecyduj, czy zapisujesz brakującą kwotę na krechę!', 'warn');
        return;
      }

      const givenGr = state.changeTray.reduce((s, v) => s + v, 0);

      // --- WYPŁATA ZDRAPKI ---
      if (cli.visitType === 'scratch_win') {
        const prize = cli.scratchPrizeGr || 0;
        if (givenGr < prize) {
          recordMistake(cli, -2, true);
          cli.currentSpeech = `Wygrałem ${dane.formatPln(prize)}, a tu jest tylko ${dane.formatPln(givenGr)}!`;
          cli.talkTimer = 1.6; audio.playError(); syncClientBubble(); return;
        }
        const overpay = givenGr - prize;
        const commissionGr = 250;
        session.moneyGr = Math.round(session.moneyGr + commissionGr - overpay);
        session.dayStats.parcelFeesGr += commissionGr;
        session.dayStats.scratchPayoutsGr += prize;
        session.dayStats.scratchPayoutsCount = (session.dayStats.scratchPayoutsCount || 0) + 1;
        session.dayStats.served += 1; session.totalStats.served += 1;
        if ((cli.mistakes || 0) === 0) {
          session.streak = (session.streak || 0) + 1;
          session.bestStreak = Math.max(session.bestStreak || 0, session.streak);
          session.dayStats.perfectServed = (session.dayStats.perfectServed || 0) + 1;
        }
        applyReputation(2);
        checkDailyChallenge();
        audio.playCashBell();
        ctx.toast(`Wypłacono zdrapkę ${dane.formatPln(prize)} (+2,50 zł prowizji)!`, 'ok');
        makeClientLeave('happy', 'Ale fart! Dzięki za szybką wypłatę!');
        syncHudTop(); updateConsoleScore();
        return;
      }

      // --- ROZMIENIANIE GRUBEGO BANKNOTU ---
      if (cli.visitType === 'exchange') {
        const target = cli.exchangeNoteGr || 5000;
        if (givenGr !== target) {
          recordMistake(cli, -2, true);
          cli.currentSpeech = givenGr < target
            ? `Brakuje jeszcze ${dane.formatPln(target - givenGr)} do równych ${dane.formatPln(target)}!`
            : `Dałeś aż ${dane.formatPln(givenGr)}, a ja dawałem ${dane.formatPln(target)}!`;
          cli.talkTimer = 1.7; audio.playError(); syncClientBubble(); return;
        }
        if (state.changeTray.length === 1 && state.changeTray[0] === target) {
          audio.playError();
          cli.currentSpeech = `Haha, nie rozmieniaj ${dane.formatPln(target)} na taki sam banknot — daj mniejsze!`;
          cli.talkTimer = 1.7; syncClientBubble(); return;
        }

        if (cli.hasFakeNote) {
          session.moneyGr = Math.round(session.moneyGr - target);
          session.dayStats.fakesMissed += 1;
          applyReputation(-4);
          audio.playError();
          if (ctx.fx) ctx.fx.shake(shell);
          ctx.toast(`UWAGA: Rozmieniłeś FAŁSZYWY banknot! Strata -${dane.formatPln(target)}.`, 'error');
        } else {
          const tipGr = 100;
          session.moneyGr += tipGr;
          session.dayStats.tipsGr += tipGr;
          applyReputation(2);
          if ((cli.mistakes || 0) === 0) {
            session.streak = (session.streak || 0) + 1;
            session.bestStreak = Math.max(session.bestStreak || 0, session.streak);
            session.dayStats.perfectServed = (session.dayStats.perfectServed || 0) + 1;
          }
          ctx.toast('Rozmieniono banknot! (+2 Renomy i +1,00 zł podziękowania)', 'ok');
        }
        session.dayStats.exchangesDone = (session.dayStats.exchangesDone || 0) + 1;
        session.dayStats.served += 1;
        session.totalStats.served += 1;
        checkDailyChallenge();
        audio.playCashBell();
        makeClientLeave('happy', 'Wielkie dzięki za pomoc z drobnymi! Dobrego dnia!');
        syncHudTop(); updateConsoleScore();
        return;
      }

      // --- DOŁADOWANIE TELEFONU PREPAID (WYDANIE RESZTY) ---
      if (cli.visitType === 'topup' && cli.state === 'paying') {
        const expected = Math.max(0, cli.paidTotalGr - cli.chargedGr);
        const ev = dane.evaluateChange(expected, givenGr, cli.strictChange, session.difficulty || 'normal');
        if (!ev.ok) {
          recordMistake(cli, ev.repDelta || -3, Boolean(ev.breaksStreak));
          cli.currentSpeech = ev.remark; cli.talkTimer = 1.8; audio.playError(); ctx.toast(ev.remark, 'warn'); syncClientBubble(); return;
        }
        let deltaGr = cli.topupFeeGr - (ev.lossGr || 0);
        if (cli.hasFakeNote) {
          const fakeNote = (cli.paymentNotes || []).find((n) => n.isFake);
          const fakeLoss = fakeNote ? fakeNote.valueGr : 2000;
          deltaGr -= fakeLoss;
          session.dayStats.fakesMissed += 1;
          applyReputation(-4);
          audio.playError();
          if (ctx.fx) ctx.fx.shake(shell);
          ctx.toast(`UWAGA: Przyjąłeś FAŁSZYWY banknot przy doładowaniu (-${dane.formatPln(fakeLoss)})!`, 'error');
        } else {
          applyReputation(2);
          if ((cli.mistakes || 0) === 0) {
            session.streak = (session.streak || 0) + 1;
            session.bestStreak = Math.max(session.bestStreak || 0, session.streak);
            session.dayStats.perfectServed = (session.dayStats.perfectServed || 0) + 1;
          }
          ctx.toast(`Doładowanie ${cli.topupOperator} (${dane.formatPln(cli.topupAmountGr)}) gotowe! Prowizja +${dane.formatPln(cli.topupFeeGr)}`, 'ok');
        }
        session.moneyGr = Math.round(session.moneyGr + deltaGr);
        session.dayStats.parcelFeesGr += cli.topupFeeGr;
        session.dayStats.topupsSold = (session.dayStats.topupsSold || 0) + 1;
        session.dayStats.served += 1;
        session.totalStats.served += 1;
        session.totalStats.topupsSold = (session.totalStats.topupsSold || 0) + 1;
        checkDailyChallenge();
        audio.playCashBell();
        makeClientLeave('happy', 'Super, już mam środki na koncie! Dzięki i do zobaczenia!');
        syncHudTop(); updateConsoleScore();
        return;
      }

      if (cli.state !== 'paying' || cli.paymentMethod !== 'cash') return;
      const expected = Math.max(0, cli.paidTotalGr - cli.chargedGr);
      const ev = dane.evaluateChange(expected, givenGr, cli.strictChange, session.difficulty || 'normal');
      if (!ev.ok) {
        recordMistake(cli, ev.repDelta || -3, Boolean(ev.breaksStreak));
        cli.currentSpeech = ev.remark; cli.talkTimer = 1.8; audio.playError(); ctx.toast(ev.remark, 'warn'); syncClientBubble(); return;
      }
      if (ev.repDelta) applyReputation(ev.repDelta);
      completeShoppingTransaction(ev.lossGr || 0);
    }

    function finishCurrentDay() {
      if (session.phase === 'report') { if (state.modalType !== 'report') openModal('report'); return; }
      session.phase = 'report';
      session.dayTimeSec = session.dayDurationSec;
      state.queue = []; state.dragging = null; state.activeClient = null;
      if (state.viewMode === 'under') setViewMode('main', 'keep', true);
      resetPosState();

      if (session.dayStats.minorsServed > 0) {
        let fines = 0;
        for (let i = 0; i < session.dayStats.minorsServed; i++) {
          if (Math.random() < dane.getProgressiveMinorFineChance(i + 1)) fines += 15000;
        }
        if (fines > 0) {
          session.dayStats.finesGr += fines;
          session.moneyGr = Math.round(session.moneyGr - fines);
          ctx.toast(`KONTROLA 18+: Mandat ${dane.formatPln(fines)} za sprzedaż nieletnim!`, 'error');
        }
      }

      // Nalicz Punkty Rangi (PR) w silniku konsoli za przepracowany dzień
      if (window.GameEngine && window.GameEngine.Storage && typeof window.GameEngine.Storage.addMatchPR === 'function' && (session.dayStats.served || 0) >= 2) {
        const dayPR = Math.min(90, Math.round((session.dayStats.served || 0) * 5 + (session.dayStats.perfectServed || 0) * 3 + (session.dailyChallenge && session.dailyChallenge.completed ? 15 : 0)));
        const daySessionKey = `${ctx.getSessionId() || 'kiosk'}_d${session.day}`;
        const scoreNow = Math.max(0, Math.round(session.moneyGr / 100)) + session.totalStats.served * 15;
        try {
          const prRes = window.GameEngine.Storage.addMatchPR(GAME_ID, dayPR, {
            timeSec: Math.round(session.dayDurationSec),
            score: scoreNow,
            sessionId: daySessionKey,
            notify: true
          });
          if (prRes && prRes.addedPR > 0) {
            ctx.toast(`Zamknięcie Dnia ${session.day}: +${prRes.addedPR} PR do rangi konsoli!`, 'ok');
          }
        } catch (_e) {}
      }

      syncProgressWithConsole();
      audio.playWin(); ctx.fx.confetti({ count: 40 });
      syncClientBubble(); syncPosDock(); syncHeldBar(); syncHudTop();
      openModal('report');
    }

    function updateConsoleScore() {
      const score = Math.max(0, Math.round(session.moneyGr / 100)) + session.totalStats.served * 15 + session.totalStats.fakesCaught * 25;
      ctx.setScore(score);
      ctx.setMoves(session.totalStats.served);
    }

    function getStockHealthStats() {
      const prods = prodMod.getAllProducts();
      let unlockedCount = 0;
      let lowCount = 0;
      for (let i = 0; i < prods.length; i++) {
        if (dane.isProductUnlocked(session, prods[i].id)) {
          unlockedCount++;
          if ((Number(session.stock[prods[i].id]) || 0) <= 1) lowCount++;
        }
      }
      return { unlockedCount, lowCount, lowRatio: unlockedCount > 0 ? (lowCount / unlockedCount) : 0 };
    }

    function countLowStockProducts() {
      return getStockHealthStats().lowCount;
    }

    function getLowStockRatio() {
      return getStockHealthStats().lowRatio;
    }

    // -----------------------------------------------------------------------
    // 4D. SYNCHRONIZACJA HUD, PASKA DOTYKOWEGO (HELD BAR), DYMKU I KASY
    // -----------------------------------------------------------------------
    function syncHeldBar() {
      if (!heldBarEl) return;
      if (screen !== 'play' || session.phase !== 'open' || (state.modalType && !state.modalMinimized)) {
        heldBarEl.style.display = 'none';
        return;
      }

      if (!state.heldItem && state.terminalStatus === 'ready' && state.touchAssist) {
        heldBarEl.innerHTML = `
          <div class="ksk-held-thumb" style="color:#38bdf8;">${gfx.renderIconSvg('card', 20)}</div>
          <div class="ksk-held-info">
            <strong>Terminal gotowy (${esc(state.terminalDisplay)} zł)</strong>
            <span style="color:#7dd3fc;">Klient czeka z kartą przy okienku</span>
          </div>
          <button type="button" class="ksk-btn ksk-btn-blue" data-held-act="pass-terminal">${gfx.renderIconSvg('check', 13)} Podaj terminal</button>
        `;
        heldBarEl.style.display = 'flex';
        return;
      }

      const h = state.heldItem;
      if (!h) { heldBarEl.style.display = 'none'; return; }

      if (h.kind === 'product') {
        const prod = prodMod.getProductById(h.prodId);
        const effPriceGr = prod ? dane.getEffectiveProductPriceGr(session, prod) : 0;
        const thumb = prod ? prodMod.getProductThumbnail(prod.id, 36, 36) : '';
        const statusTxt = h.scanned ? `Zeskanowano ✓ · ${dane.formatPln(effPriceGr)}` : 'Niezeskanowany — zeskanuj zanim położysz';
        heldBarEl.innerHTML = `
          <div class="ksk-held-thumb">${thumb ? `<img src="${thumb}" alt="" />` : ''}</div>
          <div class="ksk-held-info">
            <strong>${esc(prod ? prod.name : 'Towar')}</strong>
            <span style="color:${h.scanned ? '#4ade80' : '#fde047'};">${esc(statusTxt)}</span>
          </div>
          ${!h.scanned
            ? `<button type="button" class="ksk-btn ksk-btn-gold" data-held-act="scan">${gfx.renderIconSvg('scan', 13)} Zeskanuj</button>`
            : `<button type="button" class="ksk-btn ksk-btn-green" data-held-act="drop-tray">${gfx.renderIconSvg('check', 13)} Połóż na tackę</button>`
          }
          <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-red" data-held-act="cancel">Odłóż</button>
        `;
        heldBarEl.style.display = 'flex';
      } else if (h.kind === 'parcel') {
        heldBarEl.innerHTML = `
          <div class="ksk-held-thumb" style="color:#fde047;">${gfx.renderIconSvg('box', 20)}</div>
          <div class="ksk-held-info">
            <strong>Paczka #${esc(h.displayCode || h.code)}</strong>
            <span style="color:#7dd3fc;">Gotowa do wydania klientowi</span>
          </div>
          <button type="button" class="ksk-btn ksk-btn-green" data-held-act="drop-tray">${gfx.renderIconSvg('check', 13)} Wydaj klientowi</button>
          <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-red" data-held-act="cancel">Odłóż</button>
        `;
        heldBarEl.style.display = 'flex';
      } else if (h.kind === 'parcel_send') {
        heldBarEl.innerHTML = `
          <div class="ksk-held-thumb" style="color:#38bdf8;">${gfx.renderIconSvg('box', 20)}</div>
          <div class="ksk-held-info">
            <strong>Nadanie #${esc(h.code)} → ${esc(h.city || '')}</strong>
            <span style="color:#7dd3fc;">Odłóż na wolny slot w Magazynie Paczek [1]</span>
          </div>
          <button type="button" class="ksk-btn ksk-btn-blue" data-held-act="place-send-auto">${gfx.renderIconSvg('check', 13)} Odłóż na regał</button>
          <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-red" data-held-act="cancel">Anuluj</button>
        `;
        heldBarEl.style.display = 'flex';
      }
    }

    function syncHudTop() {
      if (!hudTopEl) return;
      const repTier = dane.getReputationTier(session.reputation);
      const dayEvt = kli.getDayEventById(session.dayEvent || 'normal');
      const lighting = gfx.computeInteriorLighting(session, state, elapsedTime);

      const moneyWrap = hudTopEl.querySelector('.ksk-money-box');
      const moneyEl = hudTopEl.querySelector('[data-hud="money"]');
      const repLblEl = hudTopEl.querySelector('[data-hud="rep-lbl"]');
      const repFillEl = hudTopEl.querySelector('[data-hud="rep-fill"]');
      const streakEl = hudTopEl.querySelector('[data-hud="streak"]');
      const chalEl = hudTopEl.querySelector('[data-hud="challenge"]');
      const evtEl = hudTopEl.querySelector('[data-hud="event"]');
      const dayEl = hudTopEl.querySelector('[data-hud="day"]');
      const qEl = hudTopEl.querySelector('[data-hud="queue"]');
      const skipBtn = hudTopEl.querySelector('[data-hud-act="skip-quiet"]');
      const reportBtn = hudTopEl.querySelector('[data-hud-act="report"]');
      const lightBtn = hudTopEl.querySelector('[data-hud-act="lights"]');
      const radioBtn = hudTopEl.querySelector('[data-hud-act="radio"]');
      const shopBtn = hudTopEl.querySelector('[data-hud-act="shop"]');
      const ledgerBtn = hudTopEl.querySelector('[data-hud-act="ledger"]');
      const underBtn = hudTopEl.querySelector('[data-cam-zone="under"]');

      if (moneyEl) moneyEl.textContent = dane.formatPln(session.moneyGr);
      if (moneyWrap) moneyWrap.classList.toggle('is-debt', session.moneyGr < 0);
      if (repLblEl) { repLblEl.textContent = `${Math.round(session.reputation)} · ${repTier.label}`; repLblEl.style.color = repTier.color; }
      if (repFillEl) { repFillEl.style.width = `${Math.round(session.reputation)}%`; repFillEl.style.background = repTier.color; }
      if (streakEl) { const s = session.streak || 0; streakEl.style.display = s > 0 ? 'inline-flex' : 'none'; streakEl.textContent = `Combo ×${s}`; }
      if (chalEl && session.dailyChallenge) {
        const ch = session.dailyChallenge;
        const progTxt = ch.metric === 'revenueGr'
          ? `${Math.floor((ch.progress || 0) / 100)}/${Math.floor(ch.target / 100)}zł`
          : `${ch.progress || 0}/${ch.target}`;
        chalEl.classList.toggle('is-done', Boolean(ch.completed));
        chalEl.innerHTML = `${gfx.renderIconSvg('trophy', 11)}<span>${ch.completed ? 'Cel ✓' : `Cel ${progTxt}`}</span>`;
        chalEl.title = `${ch.title} (Nagroda: +${dane.formatPln(ch.rewardGr)})`;
      }
      if (evtEl) {
        evtEl.style.display = dayEvt.id !== 'normal' ? 'inline-flex' : 'none';
        evtEl.style.color = dayEvt.color;
        evtEl.textContent = dayEvt.badge;
        evtEl.title = `${dayEvt.name}: ${dayEvt.desc} (Kliknij, aby otworzyć Zeszyt Rynku)`;
      }
      if (dayEl) dayEl.textContent = `D${session.day} · ${formatDayClock(session.dayTimeSec, session.dayDurationSec)}`;
      if (qEl) qEl.textContent = `Kol: ${state.queue.length + (state.activeClient ? 1 : 0)}`;

      if (skipBtn) {
        const showSkip = canSkipQuietNow();
        skipBtn.style.display = showSkip ? 'inline-flex' : 'none';
        if (showSkip) { const lbl = skipBtn.querySelector('span'); if (lbl) lbl.textContent = `Przewiń (~${Math.max(1, Math.ceil(state.spawnTimer))}s)`; }
      }
      if (reportBtn) {
        const isReport = session.phase === 'report';
        reportBtn.style.display = isReport ? 'inline-flex' : 'none';
        if (isReport) reportBtn.textContent = `Raport D${session.day} ▸`;
      }
      if (lightBtn) lightBtn.classList.toggle('is-active', lighting.lightsOn);
      if (radioBtn) radioBtn.classList.toggle('is-active', Boolean(state.radioOn));
      if (shopBtn) {
        const lowCount = countLowStockProducts();
        const shopLbl = shopBtn.querySelector('span');
        if (shopLbl) shopLbl.textContent = lowCount > 0 ? `Hurtownia (${lowCount})` : 'Hurtownia';
        shopBtn.style.borderColor = lowCount > 0 ? '#f87171' : '';
      }
      if (ledgerBtn) {
        const openCreditCount = Object.values(session.creditTabs || {}).filter((v) => (Number(v) || 0) > 0).length;
        const lbl = ledgerBtn.querySelector('span');
        if (lbl) lbl.textContent = openCreditCount > 0 ? `Zeszyt (${openCreditCount})` : 'Zeszyt';
        ledgerBtn.style.borderColor = openCreditCount > 0 ? '#fde047' : '';
      }
      if (underBtn) {
        const boxCount = (session.deliveries || []).length;
        const underLbl = underBtn.querySelector('span');
        if (underLbl) underLbl.textContent = boxCount > 0 ? `Dół (${boxCount})` : 'Dół';
      }

      let activeZone = 'center';
      if (state.viewMode === 'under') activeZone = 'under';
      else if (state.targetCamX < 680) activeZone = 'parcels';
      else if (state.targetCamX < 1440) activeZone = 'left';
      else if (state.targetCamX > 3680) activeZone = 'basics_rack';
      else if (state.targetCamX > 3040) activeZone = 'right_ext';
      else if (state.targetCamX > 2280) activeZone = 'right';
      hudTopEl.querySelectorAll('[data-cam-zone]').forEach((b) => b.classList.toggle('is-active', b.dataset.camZone === activeZone));
    }

    function positionClientBubble() {
      if (!clientBubbleEl || clientBubbleEl.style.display === 'none' || !canvasApi) return;

      if (state.bubbleCustomPos) {
        clientBubbleEl.classList.add('is-custom-pos');
        clientBubbleEl.classList.remove('is-docked-away');
        const clamped = clampWinPos(state.bubbleCustomPos.x, state.bubbleCustomPos.y, clientBubbleEl);
        state.bubbleCustomPos = clamped;
        clientBubbleEl.style.left = `${clamped.x}px`;
        clientBubbleEl.style.top = `${clamped.y}px`;
        return;
      }

      clientBubbleEl.classList.remove('is-custom-pos');
      if (state.bubbleMinimized) {
        clientBubbleEl.classList.remove('is-docked-away');
        clientBubbleEl.style.left = '8px';
        clientBubbleEl.style.top = shell.clientWidth <= 820 ? '82px' : '58px';
        return;
      }

      const away = state.viewMode === 'under' || state.underBlend > 0.22 || Math.abs(state.cameraX - CENTER_CAM_X) > 460;
      if (away) { clientBubbleEl.classList.add('is-docked-away'); return; }

      clientBubbleEl.classList.remove('is-docked-away');
      const rect = canvasApi.canvas.getBoundingClientRect();
      const sxRatio = rect.width / Math.max(1, canvasApi.width);
      const syRatio = rect.height / Math.max(1, canvasApi.height);
      const pt = gfx.worldToScreen(1194 + gfx.SHIFT_X, 176, canvasApi.width, canvasApi.height, state.cameraX);
      const bw = clientBubbleEl.offsetWidth || 260;
      const leftPx = Math.max(8, Math.min(rect.width - bw - 8, pt.x * sxRatio));
      const topPx = Math.max(shell.clientWidth <= 820 ? 82 : 58, Math.min(rect.height - 200, pt.y * syRatio));
      clientBubbleEl.style.left = `${Math.round(leftPx)}px`;
      clientBubbleEl.style.top = `${Math.round(topPx)}px`;
    }

    function updatePatienceBarOnly() {
      if (!clientBubbleEl || !state.activeClient || state.bubbleMinimized) return;
      const fill = clientBubbleEl.querySelector('[data-patience-fill]');
      if (!fill) return;
      const cli = state.activeClient;
      const ratio = 1 - dane.clamp((cli.waitTimeSec || 0) / Math.max(25, cli.patienceMaxSec || 60), 0, 1);
      fill.style.width = `${Math.round(ratio * 100)}%`;
      fill.style.background = ratio > 0.5 ? '#4ade80' : (ratio > 0.25 ? '#facc15' : '#ef4444');
    }

    function syncClientBubble() {
      if (!clientBubbleEl) return;
      const cli = state.activeClient;
      if (!cli || session.phase !== 'open') { clientBubbleEl.style.display = 'none'; return; }
      clientBubbleEl.style.display = 'flex';
      clientBubbleEl.classList.toggle('is-minimized', Boolean(state.bubbleMinimized));
      clientBubbleEl.classList.toggle('is-special', Boolean(cli.isSpecialVip));
      clientBubbleEl.classList.toggle('is-alert-red', Boolean(state.wrongItemAlert || cli.pendingRemoveItemUid));

      if (state.bubbleMinimized) {
        const badge = state.wrongItemAlert ? '!' : (cli.pendingRemoveItemUid ? 'USUŃ!' : 'Klient');
        clientBubbleEl.innerHTML = `
          ${gfx.renderIconSvg('chat', 13)}
          <span style="font-size:0.72rem;font-weight:800;color:#fef08a;">${esc(cli.name)} · ${esc(badge)}</span>
          <button type="button" class="ksk-win-ctrl" data-cli-act="expand-bubble">+</button>
        `;
        positionClientBubble();
        return;
      }

      const diffSpec = dane.getDifficultySpec(session);
      const showPatience = Boolean(diffSpec.patienceEnabled && cli.state !== 'leaving');
      const patRatio = 1 - dane.clamp((cli.waitTimeSec || 0) / Math.max(25, cli.patienceMaxSec || 60), 0, 1);
      const patColor = patRatio > 0.5 ? '#4ade80' : (patRatio > 0.25 ? '#facc15' : '#ef4444');

      const hasMoreDialog = Array.isArray(cli.dialogSteps) && cli.dialogIndex < cli.dialogSteps.length - 1 && cli.state !== 'leaving';
      const stepCounter = Array.isArray(cli.dialogSteps) && cli.dialogSteps.length > 1 ? `${Math.min(cli.dialogSteps.length, cli.dialogIndex + 1)}/${cli.dialogSteps.length}` : '';
      const payTag = cli.visitType === 'shopping' && cli.orderRevealed
        ? `<span class="ksk-tier-pill" style="color:${cli.paymentMethod === 'card' ? '#38bdf8' : '#4ade80'};">${cli.paymentMethod === 'card' ? 'KARTA' : 'GOTÓWKA'}</span>` : '';

      let roleTag = '';
      if (cli.isSpecialVip && cli.specialBadge) roleTag = `<span class="ksk-special-tag">${esc(cli.specialBadge)}</span>`;
      else if (cli.regularId && cli.specialBadge) roleTag = `<span class="ksk-regular-tag">${esc(cli.specialBadge)}${cli.visitCount >= 2 ? ` #${cli.visitCount}` : ''}</span>`;
      else if (cli.personalityLabel) roleTag = `<span class="ksk-tier-pill" style="color:${cli.personalityColor || '#cbd5e1'};">${esc(cli.personalityLabel)}</span>`;

      let reqSectionHtml = '';
      if (cli.orderRevealed && cli.state !== 'leaving') {
        if (cli.visitType === 'shopping') {
          const activeReqs = (cli.requests || []).filter((r) => r.status !== 'cancelled');
          const doneCount = activeReqs.filter((r) => r.fulfilled.length >= r.qty).length;
          const chips = (cli.requests || []).map((r) => {
            let cls = '', tagTxt = '';
            const isOpen = r.status === 'pending' && r.fulfilled.length < r.qty;
            if (r.status === 'cancelled') { cls = 'is-cancelled'; tagTxt = 'REZYGNACJA'; }
            else if (r.status === 'green') { cls = 'is-green'; tagTxt = 'OK'; }
            else if (r.status === 'yellow') { cls = 'is-yellow'; tagTxt = 'PÓŁ NA PÓŁ'; }
            else if (r.isAddOn) { cls = 'is-addon'; tagTxt = '+ DOKŁADKA'; }
            else if (r.age18) tagTxt = '18+';
            const navAttr = isOpen ? `data-focus-req="${esc(r.id)}" style="cursor:pointer;" title="Kliknij, aby nakierować kamerę na półkę z tym towarem"` : '';
            return `<div class="ksk-req-chip ${cls}" ${navAttr}><span style="display:inline-flex;align-items:center;gap:6px;"><span class="ksk-req-dot"></span><span>${esc(r.spokenLabel)}</span></span>${tagTxt ? `<span style="font-size:0.60rem;opacity:0.9;">${esc(tagTxt)}</span>` : (isOpen ? '<span style="font-size:0.58rem;opacity:0.58;">▸</span>' : '')}</div>`;
          }).join('');
          reqSectionHtml = `<div class="ksk-req-list"><div class="ksk-req-head"><span>Prośba klienta (klik = półka)</span><span style="color:${doneCount >= activeReqs.length ? '#4ade80' : '#fef08a'};">${doneCount}/${activeReqs.length} szt.</span></div>${chips}</div>`;
        } else if (cli.visitType === 'parcel') {
          reqSectionHtml = `<div class="ksk-req-list"><div class="ksk-req-chip ${cli.parcelVerified ? 'is-green' : 'is-addon'}"><span style="display:inline-flex;align-items:center;gap:6px;"><span class="ksk-req-dot"></span><span>Odbiór · Kod: <b>${esc(cli.parcelCode)}</b></span></span><span style="font-size:0.60rem;">${cli.parcelVerified ? 'MAGAZYN [1]' : 'WPISZ KOD'}</span></div></div>`;
        } else if (cli.visitType === 'parcel_send') {
          reqSectionHtml = `<div class="ksk-req-list"><div class="ksk-req-chip is-blue"><span style="display:inline-flex;align-items:center;gap:6px;"><span class="ksk-req-dot"></span><span>Nadanie → ${esc(cli.sendCity)} · <b>${esc(cli.sendCode)}</b></span></span><span style="font-size:0.60rem;">${cli.sendRegistered ? 'ODŁÓŻ [1]' : 'WPISZ KOD'}</span></div></div>`;
        } else if (cli.visitType === 'topup') {
          reqSectionHtml = `<div class="ksk-req-list"><div class="ksk-req-chip ${cli.topupVerified ? 'is-green' : 'is-blue'}"><span style="display:inline-flex;align-items:center;gap:6px;"><span class="ksk-req-dot"></span><span>Doładowanie ${esc(cli.topupOperator)}: <b>${esc(dane.formatPln(cli.topupAmountGr))}</b></span></span><span style="font-size:0.60rem;">${cli.topupVerified ? 'RESZTA' : 'TERMINAL'}</span></div></div>`;
        } else if (cli.visitType === 'exchange') {
          reqSectionHtml = `<div class="ksk-req-list"><div class="ksk-req-chip is-addon"><span style="display:inline-flex;align-items:center;gap:6px;"><span class="ksk-req-dot"></span><span>Rozmienić: <b>${esc(dane.formatPln(cli.exchangeNoteGr))}</b></span></span><span style="font-size:0.60rem;">DROBNE</span></div></div>`;
        } else if (cli.visitType === 'scratch_win') {
          reqSectionHtml = `<div class="ksk-req-list"><div class="ksk-req-chip is-green"><span>Wygrana zdrapka: <b>${esc(dane.formatPln(cli.scratchPrizeGr))}</b></span><span style="font-size:0.60rem;">WYPŁAĆ</span></div></div>`;
        }
      }

      const wrongAlertHtml = state.wrongItemAlert ? `<div class="ksk-wrong-alert">${esc(state.wrongItemAlert.text)}</div>` : '';
      const idBtnHtml = cli.orderRevealed && cli.hasAge18Item && cli.state !== 'leaving'
        ? `<button type="button" class="ksk-btn ksk-btn-xs ${cli.askedForId ? 'is-active' : 'ksk-btn-red'}" data-cli-act="ask-id">${gfx.renderIconSvg('idcard', 12)} Dowód 18+</button>` : '';
      const dismissBtnHtml = cli.orderRevealed && cli.state !== 'leaving' && state.terminalStatus !== 'processing'
        ? `<button type="button" class="ksk-btn ksk-btn-xs" data-cli-act="no-stock">${cli.visitType === 'shopping' ? 'Brak produktu' : 'Odmów usługi'}</button>` : '';

      clientBubbleEl.innerHTML = `
        <div class="ksk-cli-head" data-win-drag="bubble">
          <div class="ksk-cli-name"><span>${esc(cli.fullName)}</span>${roleTag}<span class="ksk-tier-pill" style="color:${cli.tierColor};">Poz.${cli.tier}</span>${payTag}</div>
          <div class="ksk-win-controls">
            ${state.bubbleCustomPos ? '<button type="button" class="ksk-win-ctrl" data-cli-act="reset-bubble">↺</button>' : ''}
            <button type="button" class="ksk-win-ctrl" data-cli-act="min-bubble">—</button>
          </div>
        </div>
        ${showPatience ? `<div class="ksk-patience-bar" title="Klient się spieszy — cierpliwość spada"><div class="ksk-patience-fill" data-patience-fill style="width:${Math.round(patRatio * 100)}%;background:${patColor};"></div></div>` : ''}
        <div class="ksk-speech-box ${hasMoreDialog ? 'is-clickable' : ''}" ${hasMoreDialog ? 'data-cli-act="next-dialog"' : ''}>
          <div>„${esc(cli.currentSpeech)}”</div>
          ${hasMoreDialog ? `<div class="ksk-dialog-foot"><span>Dalej (${esc(stepCounter)}) ▸</span><button type="button" class="ksk-btn ksk-btn-xs" data-cli-act="skip-dialog" style="padding:1px 6px;font-size:0.62rem;">Pomiń</button></div>` : ''}
        </div>
        ${wrongAlertHtml}${reqSectionHtml}
        ${(idBtnHtml || dismissBtnHtml) ? `<div class="ksk-cli-actions">${idBtnHtml}${dismissBtnHtml}</div>` : ''}
      `;
      positionClientBubble();
    }

    function syncPosDock() {
      if (!posDockEl) return;
      const cli = state.activeClient;
      const isParcelEntry = Boolean(cli && cli.orderRevealed && cli.state !== 'leaving' && (
        (cli.visitType === 'parcel' && !cli.parcelVerified) ||
        (cli.visitType === 'parcel_send' && !cli.sendRegistered)
      ));
      const isTopupActive = Boolean(cli && cli.visitType === 'topup' && cli.orderRevealed && cli.state !== 'leaving');
      const isExchangeActive = Boolean(cli && cli.visitType === 'exchange' && cli.orderRevealed && cli.state !== 'leaving');
      const hasAnyProgress = Boolean(
        isParcelEntry || isTopupActive || isExchangeActive ||
        (cli && (cli.visitType === 'scratch_win' || cli.state === 'charging' || cli.state === 'paying' || Boolean(cli.pendingRemoveItemUid) || (cli.visitType === 'shopping' && (state.trayItems.length > 0 || state.registerFocused))))
      );

      const shouldShow = Boolean(
        screen === 'play' && session.phase === 'open' && state.viewMode === 'main' &&
        !state.dragging && !state.heldItem && cli && cli.orderRevealed && cli.state !== 'leaving' &&
        state.terminalStatus !== 'ready' && state.terminalStatus !== 'processing' && hasAnyProgress
      );

      if (!shouldShow) { posDockEl.style.display = 'none'; return; }
      const html = buildPosDockHtml(session, state, dane, gfx, prodMod);
      if (!html) { posDockEl.style.display = 'none'; return; }
      posDockEl.innerHTML = html;
      posDockEl.classList.toggle('is-mini', Boolean(state.posCollapsed));
      posDockEl.style.display = 'flex';
      applyPosDockPlacement();
    }

    // -----------------------------------------------------------------------
    // 4E. INTERAKCJE SCENY (MYSZ DRAG-AND-DROP + TELEFON SWIPE & TAP-TO-HOLD)
    // -----------------------------------------------------------------------
    function getWorldPoint(e) {
      if (!canvasApi) return { x: CENTER_CAM_X, y: 330, sx: 0, sy: 0 };
      const r = canvasApi.canvas.getBoundingClientRect();
      const sx = (e.clientX - r.left) * (canvasApi.width / Math.max(1, r.width));
      const sy = (e.clientY - r.top) * (canvasApi.height / Math.max(1, r.height));
      const effectiveCamX = state.viewMode === 'under' ? state.underCameraX : state.cameraX;
      const wp = gfx.screenToWorld(sx, sy, canvasApi.width, canvasApi.height, effectiveCamX);
      return { x: wp.x, y: wp.y, sx, sy };
    }

    function checkPhysicalScannerSweep() {
      const drag = state.dragging;
      if (!drag || drag.kind !== 'product' || drag.scanned) return;
      if (state.viewMode !== 'main' || state.underBlend > 0.25) return;
      if (hitRect(drag.worldX, drag.worldY, gfx.getScannerHitRect(session))) {
        drag.scanned = true;
        state.scanFlashTimer = 1.0;
        session.dayStats.scannedItems = (session.dayStats.scannedItems || 0) + 1;
        audio.playScan();
        checkDailyChallenge();
      }
    }

    function updateHoverState(wx, wy) {
      state.hoverProductId = null; state.hoverZone = null;
      const products = prodMod.getAllProducts();
      if (state.viewMode === 'under') {
        if (hitRect(wx, wy, gfx.UNDER_LAYOUT.backUpLeft)) state.hoverZone = 'under_back_left';
        else if (hitRect(wx, wy, gfx.UNDER_LAYOUT.backUpCenter)) state.hoverZone = 'under_back_center';
        else if (hitRect(wx, wy, gfx.UNDER_LAYOUT.backUpRight)) state.hoverZone = 'under_back_right';
        for (let i = 0; i < products.length; i++) {
          const p = products[i];
          if (!dane.isUnderZone(p.zone) || !dane.isProductUnlocked(session, p.id)) continue;
          if (hitRect(wx, wy, gfx.resolveProductSlotRect(p, products))) { state.hoverProductId = p.id; break; }
        }
      } else {
        if (hitRect(wx, wy, gfx.LAYOUT.underToggleLeftBtn)) state.hoverZone = 'under_toggle_left';
        else if (hitRect(wx, wy, gfx.LAYOUT.underToggleBtn)) state.hoverZone = 'under_toggle';
        else if (hitRect(wx, wy, gfx.LAYOUT.underToggleRightBtn)) state.hoverZone = 'under_toggle_right';
        else if (hitRect(wx, wy, gfx.LAYOUT.lightSwitchRect)) state.hoverZone = 'light_switch';
        else if (hitRect(wx, wy, gfx.LAYOUT.registerRect)) state.hoverZone = 'register';
        else if (hitRect(wx, wy, gfx.LAYOUT.terminalRect)) state.hoverZone = 'terminal';
        else if (hitRect(wx, wy, gfx.LAYOUT.scannerRect)) state.hoverZone = 'scanner';
        else if (dane.hasUpgrade(session, 'eq_uv_lamp') && hitRect(wx, wy, gfx.UV_LAMP_RECT)) state.hoverZone = 'uv_lamp';
        else if (hitRect(wx, wy, gfx.LAYOUT.notebookRect)) state.hoverZone = 'notebook';
        else if (hitRect(wx, wy, gfx.LAYOUT.radioRect)) state.hoverZone = 'radio';
        else if (hitRect(wx, wy, gfx.LAYOUT.clothRect)) state.hoverZone = 'cloth';
        for (let i = 0; i < products.length; i++) {
          const p = products[i];
          if (dane.isUnderZone(p.zone) || !dane.isProductUnlocked(session, p.id)) continue;
          if (hitRect(wx, wy, gfx.resolveProductSlotRect(p, products))) { state.hoverProductId = p.id; break; }
        }
      }
      if (canvasApi && canvasApi.canvas) {
        canvasApi.canvas.style.cursor = (state.dragging || midPanDrag) ? 'grabbing' : ((state.hoverProductId || state.hoverZone) ? 'pointer' : 'default');
      }
    }

    function openClientNoteMagnifier() {
      const cli = state.activeClient;
      if (!cli || cli.state === 'leaving') return false;
      const canInspect = (cli.state === 'paying' && cli.paymentMethod === 'cash') || (cli.visitType === 'exchange' && cli.orderRevealed);
      if (!canInspect) return false;
      const notes = cli.paymentNotes || [];
      const targetNote = notes.find((n) => !n.isCoin && n.suspectAlert) || notes.find((n) => !n.isCoin);
      if (!targetNote) return false;
      if (dane.hasUpgrade(session, 'eq_uv_lamp')) audio.playUv();
      else audio.playBill();
      openModal('magnifier', targetNote);
      return true;
    }

    function handleWorldAction(pt, shiftKey, isTapHoldMode) {
      if (state.viewMode === 'under') {
        if (
          hitRect(pt.x, pt.y, gfx.UNDER_LAYOUT.backUpLeft) ||
          hitRect(pt.x, pt.y, gfx.UNDER_LAYOUT.backUpCenter) ||
          hitRect(pt.x, pt.y, gfx.UNDER_LAYOUT.backUpRight)
        ) { setViewMode('main'); return; }

        const dels = session.deliveries || [];
        const delCap = dane.getDeliveryCap(session);
        for (let i = 0; i < dels.length && i < delCap; i++) {
          if (hitRect(pt.x, pt.y, gfx.getUnderDeliveryBoxRect(i, delCap))) {
            const amt = (shiftKey || dane.hasUpgrade(session, 'eq_fast_restock')) ? dels[i].count : 1;
            const res = dane.unpackDeliveryBox(session, dels[i].id, amt);
            if (res.ok) {
              const prod = prodMod.getProductById(res.prodId);
              audio.playDrop();
              ctx.toast(`Wyłożono: +${res.added}× ${prod ? prod.name : res.prodId}`, 'ok');
              syncHudTop();
            }
            return;
          }
        }

        const products = prodMod.getAllProducts();
        for (let i = 0; i < products.length; i++) {
          const prod = products[i];
          if (!dane.isUnderZone(prod.zone) || !dane.isProductUnlocked(session, prod.id)) continue;
          if (hitRect(pt.x, pt.y, gfx.resolveProductSlotRect(prod, products))) {
            const stock = Math.max(0, Number(session.stock[prod.id]) || 0);
            if (stock <= 0) { audio.playError(); ctx.toast(`Brak towaru: ${prod.name}. Zamów w Hurtowni [O]!`, 'warn'); return; }
            session.stock[prod.id] = stock - 1;
            notifyIfLastPieceTaken(prod, stock - 1);
            if (isTapHoldMode) {
              if (state.heldItem) cancelHeldItem(true);
              state.heldItem = { kind: 'product', prodId: prod.id, scanned: false };
              audio.playPickup();
              setViewMode('main', 'keep');
              state.targetCamX = CENTER_CAM_X;
              syncHeldBar(); syncPosDock();
            } else {
              audio.playPickup();
              state.dragging = { kind: 'product', prodId: prod.id, scanned: false, worldX: pt.x, worldY: pt.y, prevX: pt.x, vx: 0 };
              syncPosDock();
            }
            return;
          }
        }
        return;
      }

      if (state.heldItem) {
        if (state.heldItem.kind === 'parcel_send') {
          const slotCap = dane.getParcelSlotCap(session);
          for (let s = 0; s < slotCap; s++) {
            if (hitRect(pt.x, pt.y, gfx.getParcelSlotRect(s))) {
              if (completeParcelSend(s)) { state.heldItem = null; syncHeldBar(); }
              return;
            }
          }
        }
        if (state.heldItem.kind === 'product' && !state.heldItem.scanned && hitRect(pt.x, pt.y, gfx.getScannerHitRect(session))) {
          state.heldItem.scanned = true;
          state.scanFlashTimer = 1.0;
          session.dayStats.scannedItems = (session.dayStats.scannedItems || 0) + 1;
          audio.playScan();
          checkDailyChallenge();
          syncHeldBar();
          return;
        }
        const dropArea = { x: gfx.LAYOUT.trayRect.x - 45, y: gfx.LAYOUT.windowRect.y + 110, w: gfx.LAYOUT.trayRect.w + 90, h: gfx.LAYOUT.trayRect.h + 190 };
        if (hitRect(pt.x, pt.y, dropArea) && state.heldItem.kind !== 'parcel_send') {
          const item = state.heldItem;
          state.heldItem = null;
          if (item.kind === 'product') deliverProductToTray(item.prodId, item.scanned);
          else if (item.kind === 'parcel') deliverParcelToTray(item);
          syncHeldBar(); syncPosDock();
          return;
        }
      }

      if (hitRect(pt.x, pt.y, gfx.LAYOUT.underToggleLeftBtn)) { setViewMode('under', 'under_left'); return; }
      if (hitRect(pt.x, pt.y, gfx.LAYOUT.underToggleBtn)) { setViewMode('under', 'under_center'); return; }
      if (hitRect(pt.x, pt.y, gfx.LAYOUT.underToggleRightBtn)) { setViewMode('under', 'under_right'); return; }
      if (hitRect(pt.x, pt.y, gfx.LAYOUT.lightSwitchRect)) { toggleInteriorLights(); return; }

      if (session.shutterJammed && (hitRect(pt.x, pt.y, gfx.LAYOUT.shutterHandle) || hitRect(pt.x, pt.y, gfx.LAYOUT.windowRect))) {
        session.shutterJammed = false; audio.playShutter(); ctx.toast('Roleta podniesiona!', 'ok'); syncHudTop(); return;
      }

      if (state.terminalStatus === 'ready' && isTapHoldMode && (hitRect(pt.x, pt.y, gfx.LAYOUT.terminalRect) || hitRect(pt.x, pt.y, gfx.LAYOUT.windowRect))) {
        handTerminalToClient(); return;
      }

      if (state.activeClient && state.activeClient.state !== 'leaving' && state.activeClient.dialogIndex < state.activeClient.dialogSteps.length - 1 && hitRect(pt.x, pt.y, gfx.LAYOUT.windowRect)) {
        handleDialogAdvance(false); return;
      }

      if (hitRect(pt.x, pt.y, gfx.LAYOUT.notebookRect)) { audio.playClick(); openModal('shop'); return; }
      if (hitRect(pt.x, pt.y, gfx.LAYOUT.radioRect)) { cycleRadioStation(1); return; }

      if (hitRect(pt.x, pt.y, gfx.LAYOUT.clothRect)) {
        if ((session.windowDirt || 0) <= 0.03) ctx.toast('Szyba jest już czysta!', 'info');
        else {
          session.windowDirt = Math.max(0, (session.windowDirt || 0) - 0.45);
          audio.playWipe();
          if (session.windowDirt <= 0.03) { applyReputation(2); ctx.toast('Szyba lśni! (+2 Renomy)', 'ok'); }
          else ctx.toast('Przetarto szybę — dotknij jeszcze raz!', 'info');
        }
        return;
      }

      const dels = session.deliveries || [];
      for (let i = 0; i < dels.length && i < 3; i++) {
        if (hitRect(pt.x, pt.y, gfx.getDeliveryBoxRect(i))) {
          const amt = (shiftKey || dane.hasUpgrade(session, 'eq_fast_restock')) ? dels[i].count : 1;
          const res = dane.unpackDeliveryBox(session, dels[i].id, amt);
          if (res.ok) {
            const prod = prodMod.getProductById(res.prodId);
            audio.playDrop(); ctx.toast(`Wyłożono: +${res.added}× ${prod ? prod.name : res.prodId}`, 'ok'); syncHudTop();
          }
          return;
        }
      }

      if (hitRect(pt.x, pt.y, gfx.LAYOUT.trayRect)) {
        const cli = state.activeClient;
        if (cli && cli.visitType === 'parcel_send' && cli.orderRevealed && cli.state !== 'leaving') {
          if (!cli.sendRegistered) {
            audio.playError();
            ctx.toast(`Najpierw wpisz kod nadania ${cli.sendCode} na terminalu!`, 'warn');
            state.posCollapsed = false; syncPosDock();
            return;
          }
          audio.playPickup();
          const sData = { kind: 'parcel_send', code: cli.sendCode, city: cli.sendCity, color: '#1d4ed8' };
          if (isTapHoldMode) {
            if (state.heldItem) cancelHeldItem(true);
            state.heldItem = sData;
            state.targetCamX = dane.ZONES.parcels.camX;
            syncHeldBar(); syncPosDock();
          } else {
            state.dragging = Object.assign({ worldX: pt.x, worldY: pt.y, prevX: pt.x, vx: 0 }, sData);
            syncPosDock();
          }
          return;
        }
        if (openClientNoteMagnifier()) return;
      }

      if (dane.hasUpgrade(session, 'eq_uv_lamp') && hitRect(pt.x, pt.y, gfx.UV_LAMP_RECT)) {
        if (!openClientNoteMagnifier()) { audio.playUv(); ctx.toast('Lampa UV gotowa!', 'info'); }
        return;
      }

      if (hitRect(pt.x, pt.y, gfx.LAYOUT.scannerRect)) {
        if (dane.hasUpgrade(session, 'eq_scanner')) syncScannerToPos();
        else { audio.playScan(); state.scanFlashTimer = 0.8; ctx.toast(`Skaner: ${dane.formatPln(recalcScannerTotal())}`, 'info'); }
        return;
      }

      if (hitRect(pt.x, pt.y, gfx.LAYOUT.registerRect)) {
        if (session.receiptJammed) {
          session.receiptJammed = false;
          audio.playBill();
          ctx.toast('Wyciągnięto zacięty paragon — kasa POS-99 znów działa!', 'ok');
          syncHudTop();
          return;
        }
        audio.playKey(); state.registerFocused = !state.registerFocused; state.posCollapsed = !state.registerFocused; syncPosDock(); return;
      }

      if (hitRect(pt.x, pt.y, gfx.LAYOUT.terminalRect)) {
        if (state.terminalStatus === 'ready') {
          if (isTapHoldMode) { handTerminalToClient(); return; }
          audio.playPickup();
          state.dragging = { kind: 'terminal', worldX: pt.x, worldY: pt.y, prevX: pt.x, vx: 0 };
          syncPosDock();
          return;
        }
        audio.playKey(); state.registerFocused = true; state.posCollapsed = false; syncPosDock(); return;
      }

      const slotCap = dane.getParcelSlotCap(session);
      for (let s = 0; s < slotCap; s++) {
        if (hitRect(pt.x, pt.y, gfx.getParcelSlotRect(s))) {
          const pc = dane.getParcelInSlot(session, s);
          if (!pc) return;
          if (pc.direction === 'send') {
            audio.playClick();
            ctx.toast(`Paczka nadana (${pc.code} → ${pc.city}) czeka na jutrzejszy odbiór przez kuriera.`, 'info');
            return;
          }
          const cli = state.activeClient;
          if (!cli || cli.visitType !== 'parcel' || !cli.orderRevealed) { audio.playError(); ctx.toast('Nikt teraz nie odbiera paczki!', 'info'); return; }
          if (!cli.parcelVerified) {
            audio.playError(); ctx.toast(`Najpierw wpisz kod ${cli.parcelCode} na terminalu!`, 'warn');
            state.targetCamX = CENTER_CAM_X; state.posCollapsed = false; syncPosDock(); return;
          }
          audio.playPickup();
          const pData = { kind: 'parcel', parcelId: pc.id, code: pc.code, displayCode: pc.decoyCode || pc.code, showLabel: true, color: pc.color };
          if (isTapHoldMode) {
            if (state.heldItem) cancelHeldItem(true);
            state.heldItem = pData;
            state.targetCamX = CENTER_CAM_X;
            syncHeldBar(); syncPosDock();
          } else {
            state.dragging = Object.assign({ worldX: pt.x, worldY: pt.y, prevX: pt.x, vx: 0 }, pData);
            syncPosDock();
          }
          return;
        }
      }

      const products = prodMod.getAllProducts();
      for (let i = 0; i < products.length; i++) {
        const prod = products[i];
        if (dane.isUnderZone(prod.zone) || !dane.isProductUnlocked(session, prod.id)) continue;
        if (hitRect(pt.x, pt.y, gfx.resolveProductSlotRect(prod, products))) {
          const stock = Math.max(0, Number(session.stock[prod.id]) || 0);
          if (stock <= 0) { audio.playError(); ctx.toast(`Brak towaru: ${prod.name}. Zamów w Hurtowni [O]!`, 'warn'); return; }
          session.stock[prod.id] = stock - 1;
          notifyIfLastPieceTaken(prod, stock - 1);
          if (isTapHoldMode) {
            if (state.heldItem) cancelHeldItem(true);
            state.heldItem = { kind: 'product', prodId: prod.id, scanned: false };
            audio.playPickup();
            state.targetCamX = CENTER_CAM_X;
            syncHeldBar(); syncPosDock();
          } else {
            audio.playPickup();
            state.dragging = { kind: 'product', prodId: prod.id, scanned: false, worldX: pt.x, worldY: pt.y, prevX: pt.x, vx: 0 };
            syncPosDock();
          }
          return;
        }
      }
    }

    function bindCanvasEvents(canvas) {
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      canvas.addEventListener('wheel', (e) => {
        if (screen !== 'play' || (state.modalType && !state.modalMinimized) || session.phase !== 'open') return;
        e.preventDefault();
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        const shift = dane.clamp(delta * 2.2, -320, 320);
        if (state.viewMode === 'under') state.targetUnderCamX += shift;
        else state.targetCamX += shift;
      }, { passive: false });

      ctx.on(shell, 'pointermove', (e) => {
        if (screen !== 'play' || !canvasApi || e.pointerType === 'touch') return;
        const overUi = Boolean(e.target && e.target.closest && e.target.closest('.ksk-hud-top, .ksk-pos-dock, .ksk-held-bar, .ksk-client-bubble, .ksk-modal-bg, .ksk-modal-pill, .ksk-menu-scrim'));
        const pt = getWorldPoint(e);
        pointerScreen = { x: pt.sx, y: pt.sy, inside: true, overUi };
      });
      ctx.on(shell, 'pointerleave', () => { pointerScreen.inside = false; pointerScreen.overUi = false; state.edgePanDir = 0; });

      canvas.addEventListener('pointerdown', (e) => {
        if (screen !== 'play' || (state.modalType && !state.modalMinimized) || session.phase !== 'open') return;

        if (e.pointerType === 'touch') {
          if (!state.touchAssist) { state.touchAssist = true; }
          e.preventDefault();
          const pt = getWorldPoint(e);
          touchGesture = { id: e.pointerId, startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY, moved: false, downWorld: pt };
          return;
        }

        if (e.button === 1) { e.preventDefault(); midPanDrag = { lastX: e.clientX }; return; }
        if (e.button === 2 && state.viewMode === 'main') {
          const ptR = getWorldPoint(e);
          if (hitRect(ptR.x, ptR.y, gfx.LAYOUT.radioRect)) toggleRadioMute();
          return;
        }
        if (e.button !== 0) return;

        const pt = getWorldPoint(e);
        pointerScreen = { x: pt.sx, y: pt.sy, inside: true, overUi: false };
        handleWorldAction(pt, e.shiftKey, Boolean(state.touchAssist));
      });

      canvas.addEventListener('pointermove', (e) => {
        if (screen !== 'play') return;

        if (e.pointerType === 'touch' && touchGesture && e.pointerId === touchGesture.id) {
          e.preventDefault();
          const dxTotal = e.clientX - touchGesture.startX;
          const dyTotal = e.clientY - touchGesture.startY;
          if (!touchGesture.moved && Math.hypot(dxTotal, dyTotal) > 9) touchGesture.moved = true;
          if (touchGesture.moved && canvasApi) {
            const dx = e.clientX - touchGesture.lastX;
            touchGesture.lastX = e.clientX;
            touchGesture.lastY = e.clientY;
            const scale = Math.max(0.55, canvasApi.height / gfx.WORLD_H);
            const worldShift = -dx / scale;
            if (state.viewMode === 'under') state.targetUnderCamX += worldShift;
            else state.targetCamX += worldShift;
          }
          return;
        }

        const pt = getWorldPoint(e);
        pointerScreen = { x: pt.sx, y: pt.sy, inside: true, overUi: false };

        if (state.dragging) {
          state.dragging.vx = (pt.x - (state.dragging.prevX || pt.x)) * 60;
          state.dragging.prevX = pt.x;
          state.dragging.worldX = pt.x;
          state.dragging.worldY = pt.y;
          if (state.viewMode === 'under' && pt.sy < 68) { setViewMode('main', 'keep'); state.targetCamX = CENTER_CAM_X; }
          checkPhysicalScannerSweep();
        } else {
          updateHoverState(pt.x, pt.y);
        }
      });

      const finishPointer = (e) => {
        if (e && e.pointerType === 'touch' && touchGesture && e.pointerId === touchGesture.id) {
          const g = touchGesture;
          touchGesture = null;
          if (!g.moved) handleWorldAction(g.downWorld, false, true);
          return;
        }

        if (!state.dragging) return;
        const drag = state.dragging;
        state.dragging = null;
        state.edgePanDir = 0;

        if (state.viewMode === 'under') {
          if (drag.kind === 'product' && drag.prodId) session.stock[drag.prodId] = (session.stock[drag.prodId] || 0) + 1;
          audio.playDrop(); syncPosDock(); return;
        }

        const pt = e ? getWorldPoint(e) : { x: drag.worldX, y: drag.worldY };
        const dropTrayArea = { x: gfx.LAYOUT.trayRect.x - 45, y: gfx.LAYOUT.windowRect.y + 115, w: gfx.LAYOUT.trayRect.w + 90, h: gfx.LAYOUT.trayRect.h + 185 };

        if (drag.kind === 'terminal') {
          if (hitRect(pt.x, pt.y, gfx.LAYOUT.windowRect)) handTerminalToClient();
          else { audio.playDrop(); syncPosDock(); }
          return;
        }
        if (drag.kind === 'parcel') {
          if (hitRect(pt.x, pt.y, dropTrayArea)) deliverParcelToTray(drag);
          else audio.playDrop();
          syncPosDock();
          return;
        }
        if (drag.kind === 'parcel_send') {
          const slotCap = dane.getParcelSlotCap(session);
          let placed = false;
          for (let s = 0; s < slotCap; s++) {
            if (hitRect(pt.x, pt.y, gfx.getParcelSlotRect(s))) {
              placed = completeParcelSend(s);
              break;
            }
          }
          if (!placed) audio.playDrop();
          syncPosDock();
          return;
        }
        if (drag.kind === 'product') {
          if (hitRect(pt.x, pt.y, dropTrayArea)) deliverProductToTray(drag.prodId, drag.scanned);
          else { session.stock[drag.prodId] = (session.stock[drag.prodId] || 0) + 1; audio.playDrop(); }
          syncPosDock();
        }
      };

      ctx.on(window, 'pointerup', finishPointer);
      ctx.on(window, 'pointercancel', () => { touchGesture = null; });
    }

    // -----------------------------------------------------------------------
    // 4F. BUDOWA POWŁOKI, MENU GŁÓWNEGO („ODPALASZ I GRASZ”) I EVENTÓW UI
    // -----------------------------------------------------------------------
    function buildShellDom() {
      shell.innerHTML = '';
      shell.appendChild(fileInput);

      const canvasWrap = document.createElement('div');
      canvasWrap.className = 'ksk-canvas-wrap';
      shell.appendChild(canvasWrap);

      const rect = shell.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect.width || 960));
      const h = Math.max(320, Math.round(rect.height || 620));
      canvasApi = ctx.canvas.create(canvasWrap, { width: w, height: h, radius: '0px', alpha: false });
      bindCanvasEvents(canvasApi.canvas);

      if (typeof ResizeObserver === 'function') {
        resizeObs = new ResizeObserver(() => {
          if (!canvasApi || !shell.isConnected) return;
          const r = shell.getBoundingClientRect();
          const nw = Math.max(300, Math.round(r.width));
          const nh = Math.max(280, Math.round(r.height));
          if (nw !== canvasApi.width || nh !== canvasApi.height) {
            canvasApi.resize(nw, nh);
            positionClientBubble(); applyPosDockPlacement(); applyModalPlacement();
          }
        });
        resizeObs.observe(shell);
      }

      hudTopEl = document.createElement('div');
      hudTopEl.className = 'ksk-hud-top';
      hudTopEl.style.display = 'none';
      hudTopEl.innerHTML = `
        <div class="ksk-island">
          <span class="ksk-money-box">${gfx.renderIconSvg('cash', 14)}<span data-hud="money">195,00 zł</span></span>
          <div class="ksk-rep-box">
            <div class="ksk-rep-top"><span>RENOMA</span><span data-hud="rep-lbl" style="color:#22c55e;">52 · Solidny</span></div>
            <div class="ksk-rep-track"><div class="ksk-rep-fill" data-hud="rep-fill" style="width:52%;background:#22c55e;"></div></div>
          </div>
          <span class="ksk-streak-pill" data-hud="streak" style="display:none;">Combo ×0</span>
          <span class="ksk-challenge-pill" data-hud="challenge" data-hud-act="challenge"></span>
        </div>

        <div class="ksk-island">
          <div class="ksk-cam-nav">
            <button type="button" class="ksk-btn ksk-btn-xs" data-cam-zone="parcels">Paczki</button>
            <button type="button" class="ksk-btn ksk-btn-xs" data-cam-zone="left">Prasa</button>
            <button type="button" class="ksk-btn ksk-btn-xs is-active" data-cam-zone="center">Okno</button>
            <button type="button" class="ksk-btn ksk-btn-xs" data-cam-zone="right">Lodówka</button>
            <button type="button" class="ksk-btn ksk-btn-xs" data-cam-zone="right_ext">Regał</button>
            <button type="button" class="ksk-btn ksk-btn-xs" data-cam-zone="basics_rack">Podst.</button>
            <button type="button" class="ksk-btn ksk-btn-xs" data-cam-zone="under">${gfx.renderIconSvg('arrowDown', 11)}<span>Dół</span></button>
          </div>
          <span class="ksk-day-pill">${gfx.renderIconSvg('clock', 12)}<span data-hud="day">D1 · 07:00</span></span>
          <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-gold ksk-skip-quiet-btn" data-hud-act="skip-quiet" style="display:none;">${gfx.renderIconSvg('fastfwd', 12)}<span>Przewiń</span></button>
          <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-gold ksk-skip-quiet-btn" data-hud-act="report" style="display:none;">Raport Dnia ▸</button>
          <span class="ksk-event-pill" data-hud="event" data-hud-act="event-info" style="display:none;">EVENT</span>
          <span style="font-size:0.66rem;color:#cbd5e1;font-weight:700;" data-hud="queue">Kol: 0</span>
        </div>

        <div class="ksk-island">
          <button type="button" class="ksk-btn ksk-btn-xs" data-hud-act="radio" title="Radio PRL [N/M]">${gfx.renderIconSvg('radio', 13)}</button>
          <button type="button" class="ksk-btn ksk-btn-xs" data-hud-act="lights" title="Lampy [L]">${gfx.renderIconSvg('bulb', 13)}</button>
          <button type="button" class="ksk-btn ksk-btn-xs" data-hud-act="ledger" title="Zeszyt Kioskarza — Bywalcy, Krecha i Rynek [K]">${gfx.renderIconSvg('book', 12)}<span>Zeszyt</span></button>
          <button type="button" class="ksk-btn ksk-btn-xs" data-hud-act="shop" title="Hurtownia i Hit Dnia [B]">${gfx.renderIconSvg('truck', 12)}<span>Hurtownia</span></button>
          <button type="button" class="ksk-btn ksk-btn-xs" data-hud-act="decor" title="Wystrój Kiosku [V]">${gfx.renderIconSvg('decor', 12)} Wystrój</button>
          <button type="button" class="ksk-btn ksk-btn-xs ksk-btn-gold" data-hud-act="upgrades" title="Ulepszenia i Licencje [U]">${gfx.renderIconSvg('upgrade', 12)} Ulepszenia</button>
          <button type="button" class="ksk-btn ksk-btn-xs" data-hud-act="settings" title="Ustawienia">${gfx.renderIconSvg('gear', 13)}</button>
        </div>
      `;
      shell.appendChild(hudTopEl);

      clientBubbleEl = document.createElement('div');
      clientBubbleEl.className = 'ksk-client-bubble';
      shell.appendChild(clientBubbleEl);

      posDockEl = document.createElement('div');
      posDockEl.className = 'ksk-pos-dock';
      shell.appendChild(posDockEl);

      heldBarEl = document.createElement('div');
      heldBarEl.className = 'ksk-held-bar';
      shell.appendChild(heldBarEl);

      menuScrimEl = document.createElement('div');
      menuScrimEl.className = 'ksk-menu-scrim';
      shell.appendChild(menuScrimEl);

      modalBgEl = document.createElement('div');
      modalBgEl.className = 'ksk-modal-bg';
      modalBgEl.style.display = 'none';
      shell.appendChild(modalBgEl);

      modalPillEl = document.createElement('button');
      modalPillEl.type = 'button';
      modalPillEl.className = 'ksk-modal-pill';
      modalPillEl.style.display = 'none';
      shell.appendChild(modalPillEl);

      bindUiEvents();
    }

    function renderMainMenu() {
      screen = 'menu';
      closeModal(true);
      state.viewMode = 'main'; state.underBlend = 0;
      hudTopEl.style.display = 'none'; clientBubbleEl.style.display = 'none';
      posDockEl.style.display = 'none'; heldBarEl.style.display = 'none';
      menuScrimEl.style.display = 'flex';
      audio.setPaused(false);

      const auto = dane.getAutosaveSummary();
      const rec = dane.loadRecords();

      menuScrimEl.innerHTML = `
        <div class="ksk-menu-left">
          <div>
            <span class="ksk-brand-tag">MECEPY GRY · SYMULATOR KIOSKU 2D</span>
            <h1 class="ksk-title">Kiosk Mecepy</h1>
            <p class="ksk-subtitle">79 towarów HD, 28 ulepszeń (w tym Ekspozytor przy Kasie i Stojak Podstawowy), 12 żywych ozdób, 16 stałych bywalców, 16 gości specjalnych VIP, 10 eventów dnia, Zeszyt Kioskarza oraz 8-stacyjne Radio PRL A/B.</p>
          </div>
          <nav class="ksk-menu-nav">
            ${auto ? `<button type="button" class="ksk-menu-btn is-primary" data-menu-act="continue"><strong>Kontynuuj zmianę</strong><span>Dzień ${auto.day} · Kasa: ${esc(dane.formatPln(auto.moneyGr))} · Renoma: ${Math.round(auto.reputation)}/100</span></button>` : ''}
            <button type="button" class="ksk-menu-btn ${!auto ? 'is-primary' : ''}" data-menu-act="new"><strong>Otwórz nowy kiosk</strong><span>Start z 195,00 zł · Żywe tempo ruchu i dynamiczny rynek</span></button>
            <button type="button" class="ksk-menu-btn" data-menu-act="import"><strong>Wczytaj zapis .json</strong><span>Importuj wcześniej wyeksportowany stan kiosku</span></button>
            <button type="button" class="ksk-menu-btn" data-menu-act="settings"><strong>Ustawienia, Radio i Tryb Telefonu</strong><span>8 stacji FM A/B, tryb dotykowy, grafika i shadery HD</span></button>
          </nav>
        </div>
        <aside class="ksk-menu-card">
          <div style="font-family:'Space Grotesk',sans-serif;font-size:0.80rem;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#fef08a;border-bottom:1px solid rgba(230,184,92,0.24);padding-bottom:6px;">
            Księga Rekordów Kiosku
          </div>
          <div class="ksk-menu-card-grid">
            <div class="ksk-stat-pill"><span>Najdalszy dzień</span><strong>Dzień ${rec.bestDay}</strong></div>
            <div class="ksk-stat-pill"><span>Rekord kasy</span><strong>${esc(dane.formatPln(rec.bestMoneyGr))}</strong></div>
            <div class="ksk-stat-pill"><span>Najdłuższa seria</span><strong>Combo ×${rec.bestStreak || 0}</strong></div>
            <div class="ksk-stat-pill"><span>Złapane fałszywki</span><strong>${rec.totalFakesCaught}</strong></div>
          </div>
          <div style="font-size:0.71rem;color:#cbd5e1;line-height:1.45;">
            <strong style="color:#4ade80;">Żywy osiedlowy rytm:</strong> tempo ruchu, cierpliwość klientów i koniunktura cenowa same dopasowują się do pory dnia, zapasów i Twoich wyników. Odpalasz i grasz!
          </div>
        </aside>
      `;
    }

    function startPlaySession(loadedSession) {
      const isNew = !loadedSession;
      session = loadedSession || dane.createSession('normal');
      const dayEvt = kli.getDayEventById(session.dayEvent || 'normal');
      if (isNew) {
        director.resetForNewSession(session, dayEvt);
      }

      screen = 'play';
      closeModal(true);
      menuScrimEl.style.display = 'none';
      hudTopEl.style.display = 'flex';

      state.cameraX = CENTER_CAM_X; state.targetCamX = CENTER_CAM_X;
      state.underCameraX = CENTER_CAM_X; state.targetUnderCamX = CENTER_CAM_X;
      state.viewMode = 'main'; state.underBlend = 0; state.bubbleMinimized = false;
      elecGrAcc = 0;

      const initLight = gfx.computeInteriorLighting(session, state, elapsedTime);
      state.lampPower = initLight.lightsOn ? 1 : 0; state.prevLightsOn = initLight.lightsOn;

      state.queue = []; state.activeClient = null; state.spawnTimer = 3.5; state.busSpawnCooldown = 14;
      state.trayItems = []; state.dragging = null; state.heldItem = null;
      dane.clearParcelDecoyCodes(session.parcels || []);
      resetPosState();

      syncHudTop(); syncClientBubble(); syncPosDock(); syncHeldBar(); updateConsoleScore();
      audio.unlock();

      if (session.phase === 'report') { openModal('report'); return; }
      if (dayEvt.id !== 'normal') ctx.toast(`Dzień ${session.day} — ${dayEvt.name}: ${dayEvt.desc}`, 'info');
      else ctx.toast(`Otwarto Kiosk Mecepy — Dzień ${session.day}!`, 'ok');
    }

    function bindUiEvents() {
      menuScrimEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-menu-act]');
        if (!btn) return;
        audio.playClick();
        const act = btn.dataset.menuAct;
        if (act === 'new') startPlaySession(null);
        else if (act === 'continue') { const r = dane.loadAutosave(); if (r.ok) startPlaySession(r.session); else ctx.toast(r.reason, 'warn'); }
        else if (act === 'import') fileInput.click();
        else if (act === 'settings') openModal('settings');
      });

      hudTopEl.addEventListener('click', (e) => {
        const camBtn = e.target.closest('[data-cam-zone]');
        if (camBtn) { audio.playClick(); goToZone(camBtn.dataset.camZone); return; }
        const actBtn = e.target.closest('[data-hud-act]');
        if (!actBtn) return;
        const act = actBtn.dataset.hudAct;
        if (act === 'skip-quiet') { skipQuietWait(); return; }
        if (act === 'lights') { toggleInteriorLights(); return; }
        if (act === 'radio') { cycleRadioStation(1); return; }
        if (act === 'challenge' && session.dailyChallenge) {
          const ch = session.dailyChallenge;
          audio.playClick();
          ctx.toast(`Wyzwanie Dnia: ${ch.title} (${ch.completed ? 'UKOŃCZONE ✓' : `Nagroda: +${dane.formatPln(ch.rewardGr)}`})`, ch.completed ? 'ok' : 'info');
          return;
        }
        audio.playClick();
        if (act === 'event-info') { state.ledgerTab = 'market'; openModal('ledger'); }
        else if (act === 'ledger') openModal('ledger');
        else if (act === 'report') openModal('report');
        else if (act === 'shop') openModal('shop');
        else if (act === 'decor') openModal('decor');
        else if (act === 'upgrades') openModal('upgrades');
        else if (act === 'settings') openModal('settings');
      });

      hudTopEl.addEventListener('contextmenu', (e) => {
        if (e.target.closest('[data-hud-act="radio"]')) { e.preventDefault(); toggleRadioMute(); }
      });

      heldBarEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-held-act]');
        if (!btn) return;
        const act = btn.dataset.heldAct;
        if (act === 'pass-terminal') { handTerminalToClient(); return; }
        if (act === 'cancel') { cancelHeldItem(false); return; }
        if (act === 'place-send-auto' && state.heldItem && state.heldItem.kind === 'parcel_send') {
          const free = dane.getFreeParcelSlotIndices(session);
          if (free.length > 0 && completeParcelSend(free[0])) {
            state.heldItem = null;
            syncHeldBar();
          } else {
            audio.playError();
            ctx.toast('Brak wolnego slotu w Magazynie Paczek!', 'warn');
          }
          return;
        }
        if (act === 'scan' && state.heldItem && state.heldItem.kind === 'product') {
          if (state.viewMode === 'under') setViewMode('main', 'keep', true);
          state.targetCamX = CENTER_CAM_X;
          state.heldItem.scanned = true;
          state.scanFlashTimer = 1.0;
          session.dayStats.scannedItems = (session.dayStats.scannedItems || 0) + 1;
          audio.playScan();
          checkDailyChallenge();
          syncHeldBar();
          return;
        }
        if (act === 'drop-tray' && state.heldItem) {
          if (state.viewMode === 'under') setViewMode('main', 'keep', true);
          state.targetCamX = CENTER_CAM_X;
          const item = state.heldItem;
          state.heldItem = null;
          if (item.kind === 'product') deliverProductToTray(item.prodId, item.scanned);
          else if (item.kind === 'parcel') deliverParcelToTray(item);
          syncHeldBar(); syncPosDock();
        }
      });

      clientBubbleEl.addEventListener('pointerdown', (e) => {
        const dragHandle = e.target.closest('[data-win-drag="bubble"]');
        if (dragHandle) startWindowDrag(e, 'bubble');
      });

      clientBubbleEl.addEventListener('click', (e) => {
        if (e.target.closest('[data-cli-act="expand-bubble"]')) { state.bubbleMinimized = false; audio.playClick(); syncClientBubble(); return; }
        if (e.target.closest('[data-cli-act="min-bubble"]')) { state.bubbleMinimized = true; audio.playClick(); syncClientBubble(); return; }
        if (e.target.closest('[data-cli-act="reset-bubble"]')) { state.bubbleCustomPos = null; saveWinPositions(state.posCustomPos, null); audio.playClick(); syncClientBubble(); return; }
        const focusChip = e.target.closest('[data-focus-req]');
        if (focusChip) { focusCameraOnRequest(focusChip.dataset.focusReq); return; }
        const skipBtn = e.target.closest('[data-cli-act="skip-dialog"]');
        if (skipBtn) { e.stopPropagation(); handleDialogAdvance(true); return; }
        const btn = e.target.closest('[data-cli-act]');
        if (!btn || !state.activeClient) return;
        const act = btn.dataset.cliAct;
        if (act === 'next-dialog') handleDialogAdvance(false);
        else if (act === 'ask-id') { state.activeClient.askedForId = true; state.activeClient.idCardShown = true; audio.playBill(); openModal('id'); }
        else if (act === 'no-stock') {
          const cli = state.activeClient;
          returnTrayItemsToStock();
          session.dayStats.dismissedNoStock = (session.dayStats.dismissedNoStock || 0) + 1;
          session.streak = 0; applyReputation(-2); audio.playError();
          ctx.toast(cli.visitType === 'shopping' ? 'Odesłano klienta — brak produktu (-2 Renomy).' : 'Odmówiono usługi (-2 Renomy).', 'warn');
          makeClientLeave('annoyed', typeof kli.getFarewellLine === 'function' ? kli.getFarewellLine(cli, 'no_stock') : 'Szkoda...');
        }
      });

      posDockEl.addEventListener('pointerdown', (e) => {
        const dragHandle = e.target.closest('[data-win-drag="pos"]');
        if (dragHandle) startWindowDrag(e, 'pos');
      });

      posDockEl.addEventListener('click', (e) => {
        const rmBtn = e.target.closest('[data-remove-tray-uid]');
        if (rmBtn) { removeTrayItemByUid(rmBtn.dataset.removeTrayUid); return; }
        const rmDenomBtn = e.target.closest('[data-rm-denom]');
        if (rmDenomBtn) { removeOneDenomFromChange(parseInt(rmDenomBtn.dataset.rmDenom, 10) || 0); return; }
        const pKeyBtn = e.target.closest('[data-parcel-key]');
        if (pKeyBtn) { appendParcelKey(pKeyBtn.dataset.parcelKey); return; }
        const npBtn = e.target.closest('[data-np-key]');
        if (npBtn) { appendPosKey(npBtn.dataset.npKey); return; }
        const denomBtn = e.target.closest('[data-add-denom]');
        if (denomBtn) {
          const val = parseInt(denomBtn.dataset.addDenom, 10) || 0;
          if (val > 0) { state.changeTray.push(val); if (val >= 1000) audio.playBill(); else audio.playCoin(); syncPosDock(); }
          return;
        }
        const posBtn = e.target.closest('[data-pos-act]');
        if (!posBtn) return;
        const act = posBtn.dataset.posAct;
        if (act === 'expand-pos') { state.posCollapsed = false; audio.playClick(); syncPosDock(); }
        else if (act === 'collapse-pos') { state.posCollapsed = true; audio.playClick(); syncPosDock(); }
        else if (act === 'reset-pos') { state.posCustomPos = null; saveWinPositions(null, state.bubbleCustomPos); audio.playClick(); syncPosDock(); }
        else if (act === 'verify-parcel') verifyParcelCodeOnTerminal();
        else if (act === 'confirm-charge') confirmCharge();
        else if (act === 'give-change') confirmGiveChange();
        else if (act === 'sync-scanner') syncScannerToPos();
        else if (act === 'auto-change') autoFillChangeTray();
        else if (act === 'undo-denom') { if (state.changeTray.length > 0) { state.changeTray.pop(); audio.playClick(); syncPosDock(); } }
        else if (act === 'clear-denom') { state.changeTray = []; audio.playClick(); syncPosDock(); }
        else if (act === 'inspect-note') openClientNoteMagnifier();
        else if (act === 'credit-grant' && state.activeClient) {
          const cli = state.activeClient;
          if (cli.regularId && cli.wantsCreditShortageGr > 0 && cli.creditDecision === null) {
            cli.creditDecision = 'granted';
            if (!session.creditTabs) session.creditTabs = {};
            session.creditTabs[cli.regularId] = (Number(session.creditTabs[cli.regularId]) || 0) + cli.wantsCreditShortageGr;
            session.dayStats.creditGivenGr = (session.dayStats.creditGivenGr || 0) + cli.wantsCreditShortageGr;
            cli.chargedGr = Math.max(0, cli.chargedGr - cli.wantsCreditShortageGr);
            cli.expectedChangeGr = Math.max(0, cli.paidTotalGr - cli.chargedGr);
            applyReputation(2);
            audio.playWin();
            cli.currentSpeech = `Złoty człowiek! Zapisane ${dane.formatPln(cli.wantsCreditShortageGr)} w zeszycie — oddam przy kolejnej wizycie!`;
            cli.talkTimer = 1.9;
            ctx.toast(`Zapisano ${dane.formatPln(cli.wantsCreditShortageGr)} na krechę dla ${cli.name} (+2 Renomy)!`, 'ok');
            syncClientBubble(); syncPosDock(); syncHudTop();
          }
        } else if (act === 'credit-refuse' && state.activeClient) {
          const cli = state.activeClient;
          if (cli.creditDecision === null) {
            cli.creditDecision = 'refused';
            const fullPay = kli.buildCashPayment(cli.chargedGr, cli.tier, false, session.day, {
              difficulty: session.difficulty || 'normal'
            });
            cli.paymentNotes = fullPay.notes;
            cli.paidTotalGr = fullPay.paidGr;
            cli.isExactCashPayment = Boolean(fullPay.isExactPayment);
            cli.expectedChangeGr = Math.max(0, cli.paidTotalGr - cli.chargedGr);
            state.changeTray = [];
            applyReputation(-1);
            audio.playClick();
            cli.currentSpeech = `No dobrze, rozumiem — interes to interes. Wygrzebałem z kieszeni ${dane.formatPln(cli.paidTotalGr)}.`;
            cli.talkTimer = 1.7;
            ctx.toast('Odmówiono zapisu na krechę (-1 Renomy). Klient dopłaca całość.', 'info');
            syncClientBubble(); syncPosDock(); syncHudTop();
          }
        }
      });

      posDockEl.addEventListener('contextmenu', (e) => {
        if (e.target.closest('[data-add-denom]') && state.changeTray.length > 0) { e.preventDefault(); state.changeTray.pop(); audio.playClick(); syncPosDock(); }
      });

      modalPillEl.addEventListener('click', () => restoreModal());
      modalBgEl.addEventListener('pointerdown', (e) => {
        const dragHandle = e.target.closest('[data-win-drag="modal"]');
        if (dragHandle) startWindowDrag(e, 'modal');
      });

      modalBgEl.addEventListener('click', (e) => {
        if (e.target === modalBgEl) { if (state.modalType !== 'report') closeModal(false); return; }

        const shopTab = e.target.closest('[data-shop-tab]');
        if (shopTab) { state.shopTab = shopTab.dataset.shopTab; audio.playClick(); renderModal(); return; }
        const upgTab = e.target.closest('[data-upg-tab]');
        if (upgTab) { state.upgTab = upgTab.dataset.upgTab; audio.playClick(); renderModal(); return; }
        const decorTab = e.target.closest('[data-decor-tab]');
        if (decorTab) { state.decorTab = decorTab.dataset.decorTab; audio.playClick(); renderModal(); return; }
        const ledgerTab = e.target.closest('[data-ledger-tab]');
        if (ledgerTab) { state.ledgerTab = ledgerTab.dataset.ledgerTab; audio.playClick(); renderModal(); return; }

        const hitBtn = e.target.closest('[data-set-hit]');
        if (hitBtn) {
          const pid = hitBtn.dataset.setHit;
          const nextId = session.hitOfDayProdId === pid ? null : pid;
          const r = dane.setHitOfDay(session, nextId);
          if (r.ok) {
            audio.playWin();
            ctx.toast(r.prod ? `HIT DNIA na szybie: ${r.prod.name}! Klienci będą o to pytać dużo częściej.` : 'Zdjęto karteczkę HIT DNIA z szyby.', 'ok');
            renderModal();
          }
          return;
        }

        const orderBtn = e.target.closest('[data-order-prod]');
        if (orderBtn) {
          const r = dane.orderWholesalePack(session, orderBtn.dataset.orderProd);
          if (r.ok) { audio.playCashBell(); ctx.toast(`Zamówiono: ${r.product.packSize}× ${r.product.name} (${dane.formatPln(r.costGr)})`, 'ok'); syncHudTop(); renderModal(); }
          else { audio.playError(); ctx.toast(r.reason, 'warn'); }
          return;
        }

        const buyUpgBtn = e.target.closest('[data-buy-upg]');
        if (buyUpgBtn) {
          const r = dane.buyUpgrade(session, buyUpgBtn.dataset.buyUpg);
          if (r.ok) { audio.playWin(); ctx.toast(`Kupiono: ${r.upgrade.name}!`, 'ok'); syncHudTop(); syncPosDock(); syncProgressWithConsole(); renderModal(); }
          else { audio.playError(); ctx.toast(r.reason, 'warn'); }
          return;
        }

        const buyDecBtn = e.target.closest('[data-buy-decor]');
        if (buyDecBtn) {
          const r = dane.buyDecoration(session, buyDecBtn.dataset.buyDecor);
          if (r.ok) { audio.playWin(); ctx.toast(`Postawiono ozdobę: ${r.decoration.name} (+2% napiwków)!`, 'ok'); syncHudTop(); syncProgressWithConsole(); renderModal(); }
          else { audio.playError(); ctx.toast(r.reason, 'warn'); }
          return;
        }

        const togDecBtn = e.target.closest('[data-toggle-decor]');
        if (togDecBtn) {
          const r = dane.toggleDecoration(session, togDecBtn.dataset.toggleDecor);
          if (r.ok) { audio.playClick(); ctx.toast(r.active ? 'Ozdoba wystawiona w kiosku!' : 'Ozdoba schowana na zaplecze.', 'info'); renderModal(); }
          return;
        }

        const qualBtn = e.target.closest('[data-set-qual]');
        if (qualBtn) { settings = dane.saveSettings({ graphicsQuality: qualBtn.dataset.setQual }); if (prodMod && typeof prodMod.clearSpriteCache === 'function') prodMod.clearSpriteCache(); audio.playClick(); renderModal(); return; }
        const togSet = e.target.closest('[data-toggle-set]');
        if (togSet) { const k = togSet.dataset.toggleSet; settings = dane.saveSettings({ [k]: !settings[k] }); audio.playClick(); renderModal(); return; }

        const actBtn = e.target.closest('[data-mod-act]');
        if (!actBtn) return;
        const act = actBtn.dataset.modAct;

        if (act === 'minimize') minimizeModal();
        else if (act === 'close') closeModal(false);
        else if (act === 'toggle-touch') { state.touchAssist = !state.touchAssist; audio.playClick(); syncHeldBar(); renderModal(); }
        else if (act === 'reset-win-pos') { state.posCustomPos = null; state.bubbleCustomPos = null; saveWinPositions(null, null); audio.playClick(); syncPosDock(); syncClientBubble(); renderModal(); }
        else if (act === 'end-day-now') { if (screen === 'play' && session.phase === 'open' && !state.activeClient) { closeModal(true); finishCurrentDay(); } }
        else if (act === 'id-refuse' && state.activeClient) {
          const cli = state.activeClient; closeModal(true); returnTrayItemsToStock();
          if (!cli.isAdult) {
            session.dayStats.minorsStopped += 1; session.totalStats.minorsStopped += 1; applyReputation(3); audio.playWin();
            if (typeof cli.onRefused18Hook === 'function') {
              try { cli.onRefused18Hook(session, { applyRep: applyReputation, toast: ctx.toast }); } catch (_e) {}
            } else {
              ctx.toast('Słuszna odmowa 18+! (+3 Renomy)', 'ok');
            }
            makeClientLeave('nervous', kli.getFarewellLine(cli, 'refused_18_minor')); syncHudTop(); syncProgressWithConsole();
          } else {
            recordMistake(cli, -6, true); audio.playError(); ctx.toast('Błąd! Ten klient jest pełnoletni (-6 Renomy).', 'error');
            makeClientLeave('angry', kli.getFarewellLine(cli, 'refused_18_adult'));
          }
        } else if (act === 'id-sell-risk' && state.activeClient) {
          const cli = state.activeClient; closeModal(true);
          if (!cli.isAdult) { cli.minorBribeActive = true; recalcScannerTotal(); cli.currentSpeech = 'Dzięki szefie! Dorzucam +60% za dyskrecję!'; cli.talkTimer = 1.8; audio.playKey(); syncClientBubble(); syncPosDock(); }
        } else if (act === 'id-accept') { closeModal(true); audio.playClick(); }
        else if (act === 'reject-fake' && state.activeClient) {
          const cli = state.activeClient; closeModal(true);
          if (cli.hasFakeNote) {
            const repBonus = dane.hasUpgrade(session, 'eq_uv_lamp') ? 5 : 4;
            session.dayStats.fakesCaught += 1; session.totalStats.fakesCaught += 1; applyReputation(repBonus); audio.playWin();
            if (typeof cli.onFakeCaughtHook === 'function') {
              try { cli.onFakeCaughtHook(session, { applyRep: applyReputation, toast: ctx.toast }); } catch (_e) {}
            }
            if (cli.visitType === 'exchange') {
              ctx.toast(`Zdemaskowano fałszywy banknot przy rozmienianiu! (+${repBonus} Renomy)`, 'ok');
              makeClientLeave('nervous', 'Oj, pomyliłem kieszenie! To ja już nie zawracam głowy...');
              syncHudTop(); syncProgressWithConsole();
            } else {
              const cleanPay = kli.buildCashPayment(cli.chargedGr, cli.tier, false, session.day, { difficulty: session.difficulty || 'normal' });
              cli.paymentNotes = cleanPay.notes; cli.paidTotalGr = cleanPay.paidGr; cli.isExactCashPayment = Boolean(cleanPay.isExactPayment);
              cli.hasFakeNote = false; cli.hasSuspectAlert = false; cli.suspectAlertReason = '';
              cli.expectedChangeGr = Math.max(0, cli.paidTotalGr - cli.chargedGr);
              cli.currentSpeech = `Przepraszam, daję prawdziwe ${dane.formatPln(cli.paidTotalGr)}.`; cli.talkTimer = 2.0;
              ctx.toast(`Złapałeś fałszywkę! (+${repBonus} Renomy)`, 'ok');
              syncClientBubble(); syncPosDock(); syncHudTop(); syncProgressWithConsole();
            }
          } else {
            recordMistake(cli, -5, true); cli.hasSuspectAlert = false; (cli.paymentNotes || []).forEach((n) => { n.suspectAlert = false; });
            cli.currentSpeech = 'Jak to fałszywy?! Jest tylko zużyty z obiegu!'; cli.talkTimer = 1.9; audio.playError();
            ctx.toast('Błąd! Ten banknot był oryginalny (-5 Renomy).', 'error');
            if (cli.visitType === 'exchange') makeClientLeave('angry', 'Taki z pana znawca, a to był normalny banknot!');
            else { syncClientBubble(); syncPosDock(); }
          }
        } else if (act === 'accept-note') {
          const cli = state.activeClient; closeModal(true); audio.playClick();
          if (cli && cli.hasSuspectAlert && !cli.hasFakeNote) { cli.hasSuspectAlert = false; (cli.paymentNotes || []).forEach((n) => { n.suspectAlert = false; }); ctx.toast('Słuszna ocena — oryginał!', 'ok'); syncPosDock(); }
        } else if (act === 'unpack-all') {
          let totalAdded = 0;
          while (session.deliveries.length > 0) { const res = dane.unpackDeliveryBox(session, session.deliveries[0].id, session.deliveries[0].count); if (res.ok) totalAdded += res.added; else break; }
          audio.playDrop(); ctx.toast(`Rozłożono wszystkie kartony (+${totalAdded} szt.)!`, 'ok'); syncHudTop(); renderModal();
        } else if (act === 'open-shop') openModal('shop');
        else if (act === 'open-shop-promo') { state.shopTab = 'promo'; audio.playClick(); openModal('shop'); }
        else if (act === 'open-upg') openModal('upgrades');
        else if (act === 'open-decor') openModal('decor');
        else if (act === 'open-ledger') openModal('ledger');
        else if (act === 'next-day') {
          const { totalBillsGr, dayEvent, courierPickedUpSent } = dane.startNextDay(session);
          const evtObj = kli.getDayEventById(dayEvent || 'normal');
          director.onDayStart(session, evtObj, getLowStockRatio());
          closeModal(true);
          elecGrAcc = 0;
          state.queue = []; state.activeClient = null; state.spawnTimer = 3.5;
          const nextLight = gfx.computeInteriorLighting(session, state, elapsedTime);
          state.lampPower = nextLight.lightsOn ? 1 : 0; state.prevLightsOn = nextLight.lightsOn;
          resetPosState(); syncHudTop(); syncClientBubble(); syncPosDock(); syncHeldBar(); audio.playDoorBell();
          const courierTxt = courierPickedUpSent > 0 ? ` Kurier zabrał ${courierPickedUpSent} nadanych paczek!` : '';
          ctx.toast(evtObj.id !== 'normal' ? `Dzień ${session.day} (${evtObj.name})! Rachunki: -${dane.formatPln(totalBillsGr)}.${courierTxt}` : `Dzień ${session.day} rozpoczęty! Rachunki: -${dane.formatPln(totalBillsGr)}.${courierTxt}`, 'ok');
        } else if (act === 'toggle-radio') { toggleRadioMute(); renderModal(); }
        else if (act === 'prev-station') { cycleRadioStation(-1); renderModal(); }
        else if (act === 'next-station') { cycleRadioStation(1); renderModal(); }
        else if (act === 'export-json') { const r = dane.exportSaveFile(session); ctx.toast(r.ok ? `Wyeksportowano: ${r.filename}` : r.reason, r.ok ? 'ok' : 'error'); }
        else if (act === 'import-json') { closeModal(true); fileInput.click(); }
        else if (act === 'to-menu') { syncProgressWithConsole(); renderMainMenu(); }
      });

      fileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const r = dane.deserializeSession(JSON.parse(String(reader.result || '{}')));
            if (!r.ok) { audio.playError(); ctx.toast(r.reason, 'error'); }
            else { startPlaySession(r.session); ctx.toast('Wczytano stan kiosku!', 'ok'); }
          } catch (_err) { audio.playError(); ctx.toast('Błędny format pliku .json.', 'error'); }
        };
        reader.readAsText(file, 'utf-8'); e.target.value = '';
      });
    }

    // -----------------------------------------------------------------------
    // 4G. KLAWIATURA v3.7 (ZSYNCHRONIZOWANA Z PAUZĄ I ESCAPE W app.js)
    // -----------------------------------------------------------------------
    ctx.on(document, 'keydown', (e) => {
      if (destroyed) return;
      if (window.GameEngine && window.GameEngine.Stage && window.GameEngine.Stage.isPaused()) return;
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const k = e.key, low = k.toLowerCase();

      if (k === 'Escape') {
        if (state.modalType) { if (state.modalType !== 'report') closeModal(false); return; }
        if (session.phase === 'report') { openModal('report'); return; }
        if (state.heldItem) { cancelHeldItem(false); return; }
        if (state.dragging) {
          if (state.dragging.kind === 'product' && state.dragging.prodId) session.stock[state.dragging.prodId] = (session.stock[state.dragging.prodId] || 0) + 1;
          state.dragging = null; state.edgePanDir = 0; syncPosDock(); return;
        }
        if (state.viewMode === 'under') { setViewMode('main'); return; }
        return;
      }

      if (screen !== 'play' || (state.modalType && !state.modalMinimized) || session.phase !== 'open') return;

      if (k === 'Tab') {
        if (state.activeClient && state.activeClient.orderRevealed && state.activeClient.state !== 'leaving') {
          e.preventDefault(); state.posCollapsed = !state.posCollapsed; audio.playClick(); syncPosDock();
        }
        return;
      }

      const cli = state.activeClient;
      const isParcelCodeMode = Boolean(cli && cli.orderRevealed && cli.state !== 'leaving' && (
        (cli.visitType === 'parcel' && !cli.parcelVerified) ||
        (cli.visitType === 'parcel_send' && !cli.sendRegistered)
      ));
      const isTopupTypingMode = Boolean(state.viewMode === 'main' && !state.posCollapsed && cli && cli.visitType === 'topup' && cli.orderRevealed && !cli.topupVerified && cli.state !== 'leaving');
      const isPosTypingMode = Boolean(
        isTopupTypingMode ||
        (state.viewMode === 'main' && !state.posCollapsed && cli && cli.visitType === 'shopping' &&
          cli.orderRevealed && cli.state !== 'paying' && cli.state !== 'leaving' &&
          state.terminalStatus !== 'ready' && state.terminalStatus !== 'processing' &&
          (state.trayItems.length > 0 || state.registerFocused))
      );
      const hasMoreDialog = Boolean(cli && cli.state !== 'leaving' && Array.isArray(cli.dialogSteps) && cli.dialogIndex < cli.dialogSteps.length - 1);

      if ((k >= '0' && k <= '9') || k === ',' || k === '.') {
        if (isParcelCodeMode && !state.posCollapsed) { e.preventDefault(); if (k >= '0' && k <= '9') appendParcelKey(k); return; }
        if (isPosTypingMode) { e.preventDefault(); appendPosKey(k === '.' ? ',' : k); return; }
        if (k === '1') goToZone('parcels');
        else if (k === '2') goToZone('left');
        else if (k === '3') goToZone('center');
        else if (k === '4') goToZone('right');
        else if (k === '5') goToZone('right_ext');
        else if (k === '6') goToZone('basics_rack');
        return;
      }

      if (k === 'Backspace') { if (isParcelCodeMode && !state.posCollapsed) { e.preventDefault(); appendParcelKey('⌫'); } else if (isPosTypingMode) { e.preventDefault(); appendPosKey('⌫'); } return; }
      if (k === 'Delete') { if (isParcelCodeMode && !state.posCollapsed) { e.preventDefault(); appendParcelKey('C'); } else if (isPosTypingMode) { e.preventDefault(); appendPosKey('C'); } return; }
      if (e.code === 'Space') {
        if (hasMoreDialog) { e.preventDefault(); handleDialogAdvance(false); return; }
        if (cli && cli.visitType === 'shopping' && cli.orderRevealed && dane.hasUpgrade(session, 'eq_scanner')) { e.preventDefault(); syncScannerToPos(); }
        return;
      }
      if (k === 'Enter') {
        e.preventDefault();
        if (!cli) return;
        if (hasMoreDialog && !cli.orderRevealed) { handleDialogAdvance(false); return; }
        if (isParcelCodeMode) { verifyParcelCodeOnTerminal(); return; }
        if (cli.visitType === 'scratch_win' || cli.visitType === 'exchange' || ((cli.paymentMethod === 'cash' || cli.visitType === 'topup') && cli.state === 'paying')) confirmGiveChange();
        else if (cli.visitType === 'shopping' || cli.visitType === 'topup') confirmCharge();
        return;
      }

      if (low === 'q') goToZone('left');
      else if (low === 'w' || k === 'ArrowUp') { if (state.viewMode === 'under') setViewMode('main'); else goToZone('center'); }
      else if (low === 'e') goToZone('right');
      else if (low === 'r') goToZone('right_ext');
      else if (low === 't') goToZone('basics_rack');
      else if (low === 'x') goToZone('counter_rack');
      else if (low === 's' || k === 'ArrowDown') { e.preventDefault(); if (state.viewMode === 'under') setViewMode('main'); else setViewMode('under', mapMainCamToUnderZone(state.targetCamX)); }
      else if (low === 'l') toggleInteriorLights();
      else if (low === 'f' && canSkipQuietNow()) skipQuietWait();
      else if (low === 'k') { audio.playClick(); openModal('ledger'); }
      else if (low === 'b') { audio.playClick(); openModal('shop'); }
      else if (low === 'o') { state.shopTab = 'low'; audio.playClick(); openModal('shop'); }
      else if (low === 'p') { state.shopTab = 'promo'; audio.playClick(); openModal('shop'); }
      else if (low === 'u') { audio.playClick(); openModal('upgrades'); }
      else if (low === 'v') { audio.playClick(); openModal('decor'); }
      else if (low === 'n') cycleRadioStation(1);
      else if (low === 'm') toggleRadioMute();
      else if (low === 'i' && cli && cli.orderRevealed && cli.hasAge18Item && cli.state !== 'leaving') { cli.askedForId = true; cli.idCardShown = true; audio.playBill(); openModal('id'); }
      else if (low === 'a' || low === 'd' || low === 'arrowleft' || low === 'arrowright') { e.preventDefault(); keysDown.add(low); }
    });

    ctx.on(document, 'keyup', (e) => { keysDown.delete(String(e.key || '').toLowerCase()); });

    // -----------------------------------------------------------------------
    // 4H. GŁÓWNA PĘTLA SYMULACJI v3.7 ADAPTIVE+ (DYREKTOR AI, PRĄD, CIERPLIWOŚĆ)
    // -----------------------------------------------------------------------
    function tickFrame(dt) {
      if (destroyed || !canvasApi) return;
      const sysPaused = window.GameEngine && window.GameEngine.Stage && window.GameEngine.Stage.isPaused();
      audio.setPaused(Boolean(sysPaused));
      if (sysPaused) return;

      elapsedTime += dt;
      if (state.scanFlashTimer > 0) state.scanFlashTimer = Math.max(0, state.scanFlashTimer - dt * 2.4);
      if (state.busSpawnCooldown > 0) state.busSpawnCooldown = Math.max(0, state.busSpawnCooldown - dt);

      if (state.wrongItemAlert) {
        state.wrongItemAlert.timer -= dt;
        if (state.wrongItemAlert.timer <= 0) { state.wrongItemAlert = null; syncClientBubble(); }
      }

      const lightInfo = gfx.computeInteriorLighting(session, state, elapsedTime);
      if (screen === 'play' && lightInfo.lightsOn && !state.prevLightsOn) audio.playFluorescentStart();
      state.prevLightsOn = lightInfo.lightsOn;
      const targetLamp = lightInfo.lightsOn ? 1 : 0;
      const lampSpeed = targetLamp > state.lampPower ? 1.45 : 5.2;
      if (state.lampPower < targetLamp) state.lampPower = Math.min(targetLamp, state.lampPower + dt * lampSpeed);
      else if (state.lampPower > targetLamp) state.lampPower = Math.max(targetLamp, state.lampPower - dt * lampSpeed);

      if (screen === 'menu') {
        state.cameraX = CENTER_CAM_X + Math.sin(elapsedTime * 0.14) * 1240;
        gfx.renderScene(canvasApi.ctx, canvasApi.width, canvasApi.height, session, state, settings, elapsedTime);
        return;
      }

      const targetUnder = state.viewMode === 'under' ? 1 : 0;
      const prevBlend = state.underBlend;
      state.underBlend += (targetUnder - state.underBlend) * Math.min(1, dt * 12);
      if (Math.abs(targetUnder - state.underBlend) < 0.004) state.underBlend = targetUnder;

      const camSpeed = 1080;
      let moveDelta = 0;
      if (keysDown.has('a') || keysDown.has('arrowleft')) moveDelta -= camSpeed * dt;
      if (keysDown.has('d') || keysDown.has('arrowright')) moveDelta += camSpeed * dt;

      state.edgePanDir = 0;
      const modalBlocking = Boolean(state.modalType && !state.modalMinimized);
      const canEdgePan = Boolean(
        !modalBlocking && !winDrag && !midPanDrag && !touchGesture && pointerScreen.inside &&
        (state.dragging ? settings.edgePanning : (settings.edgePanHover && !pointerScreen.overUi))
      );

      if (canEdgePan) {
        const dockOpen = posDockEl && posDockEl.style.display !== 'none' && !state.posCollapsed;
        const safeY = state.dragging || (pointerScreen.y > 54 && pointerScreen.y < canvasApi.height - (dockOpen ? 190 : 18));
        if (safeY) {
          const edgeBand = state.dragging ? 96 : 74;
          if (pointerScreen.x < edgeBand) {
            state.edgePanDir = -1;
            moveDelta -= (280 + dane.clamp((edgeBand - pointerScreen.x) / edgeBand, 0.15, 1) * 740) * dt;
          } else if (pointerScreen.x > canvasApi.width - edgeBand) {
            state.edgePanDir = 1;
            moveDelta += (280 + dane.clamp((pointerScreen.x - (canvasApi.width - edgeBand)) / edgeBand, 0.15, 1) * 740) * dt;
          }
        }
      }

      if (state.viewMode === 'under') {
        state.targetUnderCamX += moveDelta;
        const tfU = gfx.computeViewportTransform(canvasApi.width, canvasApi.height, state.targetUnderCamX);
        const minU = Math.max(tfU.minCamX, 380 + tfU.visWorldW * 0.5);
        const maxU = Math.min(tfU.maxCamX, 3340 - tfU.visWorldW * 0.5);
        state.targetUnderCamX = minU <= maxU ? dane.clamp(state.targetUnderCamX, minU, maxU) : CENTER_CAM_X;
        state.underCameraX += (state.targetUnderCamX - state.underCameraX) * Math.min(1, dt * 11);
      } else {
        state.targetCamX += moveDelta;
        const tf = gfx.computeViewportTransform(canvasApi.width, canvasApi.height, state.targetCamX);
        state.targetCamX = dane.clamp(state.targetCamX, tf.minCamX, tf.maxCamX);
        const prevCamX = state.cameraX;
        state.cameraX += (state.targetCamX - state.cameraX) * Math.min(1, dt * 11);
        if (Math.abs(state.cameraX - prevCamX) > 0.25 || Math.abs(state.underBlend - prevBlend) > 0.002) positionClientBubble();
      }

      if (state.dragging && pointerScreen.inside) {
        const effCamX = state.viewMode === 'under' ? state.underCameraX : state.cameraX;
        const wp = gfx.screenToWorld(pointerScreen.x, pointerScreen.y, canvasApi.width, canvasApi.height, effCamX);
        state.dragging.worldX = wp.x; state.dragging.worldY = wp.y;
        checkPhysicalScannerSweep();
      }

      const hardModalPause = modalBlocking && (
        state.modalType === 'settings' || state.modalType === 'shop' || state.modalType === 'upgrades' ||
        state.modalType === 'decor' || state.modalType === 'ledger' || state.modalType === 'report'
      );
      const softModalSlow = modalBlocking && (state.modalType === 'id' || state.modalType === 'magnifier');

      if (session.phase === 'open' && !hardModalPause) {
        const simDt = softModalSlow ? dt * 0.25 : dt;
        session.dayTimeSec = Math.min(session.dayDurationSec, session.dayTimeSec + simDt);

        const dayEvt = kli.getDayEventById(session.dayEvent || 'normal');

        // Inteligentny Dyrektor Rozgrywki v3.7: moduluje trudność i marżę wyłącznie między klientami
        const canShiftSafely = !state.activeClient && state.trayItems.length === 0 && !state.dragging && !state.heldItem;
        const dirShift = director.tick(simDt, session, dayEvt, canShiftSafely, getLowStockRatio());
        if (dirShift) {
          if (dirShift.marginChanged) recalcScannerTotal();
          if (dirShift.diffChanged || dirShift.marginChanged) {
            audio.playShiftPulse(dirShift.difficulty === 'hard' || dirShift.marginId === 'high');
          }
          if (dirShift.toastText) ctx.toast(dirShift.toastText, dirShift.toastKind || 'info');
          if (dirShift.diffChanged || dirShift.marginChanged) {
            syncHudTop();
            if ((state.modalType === 'shop' || state.modalType === 'ledger') && !state.modalMinimized) renderModal();
          }
        }

        // Naliczanie rachunku za prąd przy zapalonych świetlówkach
        if (lightInfo.lightsOn && state.lampPower > 0.25) {
          const diffSpec = dane.getDifficultySpec(session);
          elecGrAcc += simDt * 1.45 * (diffSpec.elecMult || 1.0);
          if (elecGrAcc >= 1) {
            const wholeGr = Math.floor(elecGrAcc);
            elecGrAcc -= wholeGr;
            session.dayStats.electricityGr = (session.dayStats.electricityGr || 0) + wholeGr;
          }
        }

        if (session.dayTimeSec < session.dayDurationSec && state.queue.length < 3) {
          const vehPos = (elapsedTime * 54) % 1500;
          const isBusPassing = Math.floor((elapsedTime * 54) / 1500) % 3 === 0;
          if (isBusPassing && vehPos > 395 && vehPos < 430 && state.busSpawnCooldown <= 0) {
            state.busSpawnCooldown = 28;
            if (Math.random() < 0.36 && state.spawnTimer > 5) state.spawnTimer = 2.4;
          }
          state.spawnTimer -= simDt;
          if (state.spawnTimer <= 0) {
            state.queue.push(kli.generateClient(session));
            state.spawnTimer = dane.rollNextSpawnDelay(session, dayEvt.spawnMult || 1.0);
          }
        }

        if (!state.activeClient) {
          if (session.dayTimeSec >= session.dayDurationSec) finishCurrentDay();
          else if (!session.shutterJammed && state.queue.length > 0) spawnNextActiveClient();
        } else {
          const cli = state.activeClient;
          kli.tickClientAnim(cli, simDt, session);

          // Żywa reakcja klienta w godzinie szczytu, gdy cierpliwość spadnie poniżej 30%
          if (!cli._impatientWarned && cli.state !== 'leaving' && dane.getDifficultySpec(session).patienceEnabled) {
            const patLeft = 1 - ((cli.waitTimeSec || 0) / Math.max(25, cli.patienceMaxSec || 60));
            if (patLeft <= 0.30) {
              cli._impatientWarned = true;
              cli.currentSpeech = 'Halo, trochę szybciej proszę! Zaraz mi autobus ucieknie!';
              cli.talkTimer = 1.8;
              audio.playDialogTick();
              syncClientBubble();
            }
          }

          if (state.terminalStatus === 'processing') {
            state.terminalProcessTimer -= dt;
            if (state.terminalProcessTimer <= 0) {
              if (cli.cardFailsOnce) {
                cli.cardFailsOnce = false; state.terminalStatus = 'declined'; cli.handState = 'idle'; audio.playCard(false);
                const cashPay = kli.buildCashPayment(cli.chargedGr, cli.tier, true, session.day, { difficulty: session.difficulty || 'normal' });
                cli.paymentNotes = cashPay.notes; cli.paidTotalGr = cashPay.paidGr; cli.isExactCashPayment = Boolean(cashPay.isExactPayment);
                cli.hasFakeNote = cashPay.hasFake; cli.hasSuspectAlert = Boolean(cashPay.hasSuspectAlert); cli.suspectAlertReason = cashPay.suspectReason || '';
                cli.expectedChangeGr = Math.max(0, cli.paidTotalGr - cli.chargedGr);
                cli.state = 'paying'; state.drawerOpen = true; state.posCollapsed = false; state.changeTray = [];
                cli.currentSpeech = `Ojej, odrzuciło kartę! Zapłacę gotówką — daję ${dane.formatPln(cli.paidTotalGr)}.`; cli.talkTimer = 2.0;
                ctx.toast('Terminal: odmowa! Klient płaci gotówką.', 'warn');
                if (cli.hasSuspectAlert) audio.playSuspectAlert();
                syncClientBubble(); syncPosDock(); syncHeldBar();
              } else {
                state.terminalStatus = 'approved'; cli.handState = 'idle'; audio.playCard(true);
                completeShoppingTransaction(0);
              }
            }
          }

          if (cli.state === 'leaving' && cli.leaveProgress >= 1) {
            state.activeClient = null;
            syncClientBubble(); syncPosDock(); syncHeldBar(); syncHudTop();
            if (session.dayTimeSec >= session.dayDurationSec) finishCurrentDay();
          }
        }

        autosaveAcc += dt;
        if (autosaveAcc >= 35) { autosaveAcc = 0; dane.saveAutosave(session); }
      }

      uiSyncAcc += dt;
      if (uiSyncAcc >= 0.25) {
        uiSyncAcc = 0;
        audio.syncGains();
        syncHudTop();
        updatePatienceBarOnly();
      }

      gfx.renderScene(canvasApi.ctx, canvasApi.width, canvasApi.height, session, state, settings, elapsedTime);
    }

    buildShellDom();

    if (initialSavedData && dane.getAutosaveSummary()) {
      const r = dane.loadAutosave();
      if (r.ok) startPlaySession(r.session);
      else renderMainMenu();
    } else {
      renderMainMenu();
    }

    loop = ctx.loop.create(tickFrame, { maxDt: 0.05 });
    loop.start();

    ctx.addCleanup(() => {
      destroyed = true;
      if (loop) { loop.stop(); loop = null; }
      if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }
      if (canvasApi) { canvasApi.destroy(); canvasApi = null; }
      if (screen === 'play' && session) dane.saveAutosave(session);
      audio.destroy();
    });

    return {
      hasOpenModal() {
        return Boolean((state.modalType && !state.modalMinimized) || session.phase === 'report' || state.dragging || state.heldItem || state.viewMode === 'under');
      },
      pause() { if (loop) loop.pause(); audio.setPaused(true); },
      resume() { if (loop) loop.resume(); audio.setPaused(false); },
      getSaveData() {
        if (screen !== 'play' || !session) return null;
        dane.saveAutosave(session);
        return {
          data: { autosave: true },
          summary: `Dzień ${session.day} · Kasa: ${dane.formatPln(session.moneyGr)} · Renoma: ${Math.round(session.reputation)}/100`
        };
      },
      unmount() {
        destroyed = true;
        if (loop) { loop.stop(); loop = null; }
        if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }
        if (canvasApi) { canvasApi.destroy(); canvasApi = null; }
        if (screen === 'play' && session) dane.saveAutosave(session);
        audio.destroy();
      }
    };
  }

  // =========================================================================
  // 5. REJESTRACJA W SILNIKU GIER (window.GameEngine)
  // =========================================================================
  GameEngine.register(GAME_ID, {
    _instance: null,

    mount(ctx, savedData) {
      ctx.setHudConfig({ showScore: true, showTime: false, showMoves: true, showBest: true });
      ctx.input.showTouchPad(false);
      ctx.setUndoAvailable(false);
      ctx.setHintAvailable(false);
      ctx.setSubbar(null);

      ctx.board.innerHTML = '<div class="mg-empty">Ładowanie Kiosku Mecepy...</div>';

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

    hasOpenModal() {
      return Boolean(this._instance && typeof this._instance.hasOpenModal === 'function' && this._instance.hasOpenModal());
    },
    pause() { if (this._instance && typeof this._instance.pause === 'function') this._instance.pause(); },
    resume() { if (this._instance && typeof this._instance.resume === 'function') this._instance.resume(); },
    getSaveData() {
      if (this._instance && typeof this._instance.getSaveData === 'function') return this._instance.getSaveData();
      return null;
    },
    unmount() {
      if (this._instance && typeof this._instance.unmount === 'function') this._instance.unmount();
      this._instance = null;
    }
  });
})();
