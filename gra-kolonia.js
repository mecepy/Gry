/* ==========================================================================
   MECEPY GRY — Średniowieczna Kolonia Króla: Główny Kontroler Modułu
   Plik: gra-kolonia.js (v10.2 — Etap 8/9 + 9/9: Kute GUI + Karta Kroniki w
   Menu Głównym, Autonomia Kolonii [Autopilot], Przyrosty /min na pasku,
   Pełne statystyki HD w 3-zakładkowym Inspektorze + Odznaka Weterana +
   Ulepsz sąsiednie mury, Fix Esc [Pauza/Opcje], Fix LPM w Build, Fix
   pointerup na window, Brak migania tagów + podpowiedzi kontr, Błysk ekranu
   dla Zdolności Króla, Skróty Tab / H / B / G / M / N / - / =)
   Rejestracja: GameEngine.register('kolonia', ...)
   Zależności ładowane automatycznie w ścisłej kolejności obok index.html:
     1. gra-kolonia-grafika.js (window.KoloniaGrafika)
     2. gra-kolonia-silnik.js  (window.KoloniaSilnik)
     3. gra-kolonia-ai.js      (window.KoloniaAI)
     4. gra-kolonia-dlc.js     (window.KoloniaDLC)
   Wykorzystuje GameEngine v2.0: Canvas, Camera, Lighting2D, Particles,
   Loop, Math2D, Storage, FX oraz GameSound + Web Audio API Music Engine.
   Zero emoji · 100% Canvas 2D + SVG
   ========================================================================== */
(function () {
  'use strict';

  const GAME_ID = 'kolonia';
  const STYLE_ID = 'kol-v10-2-tactical-styles';
  const CACHE_VER = '20';
  const MODULE_FILES = Object.freeze([
    { file: 'gra-kolonia-grafika.js', globalName: 'KoloniaGrafika' },
    { file: 'gra-kolonia-silnik.js',  globalName: 'KoloniaSilnik' },
    { file: 'gra-kolonia-ai.js',      globalName: 'KoloniaAI' },
    { file: 'gra-kolonia-dlc.js',     globalName: 'KoloniaDLC' }
  ]);

  let depsPromise = null;

  function loadScriptFile(filename, globalName) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-kol2-dep="${filename}"]`);
      if (existing && existing.dataset.loaded === '1' && window[globalName]) {
        resolve();
        return;
      }
      if (existing) existing.remove();

      const script = document.createElement('script');
      const isLocal = window.location && window.location.protocol === 'file:';
      script.src = isLocal ? filename : `${filename}?v=${CACHE_VER}`;
      script.async = false;
      script.dataset.kol2Dep = filename;
      script.onload = () => {
        if (!window[globalName]) {
          script.remove();
          reject(new Error(`Plik ${filename} wczytał się, ale nie utworzył ${globalName} (sprawdź konsolę F12).`));
          return;
        }
        script.dataset.loaded = '1';
        resolve();
      };
      script.onerror = () => {
        script.remove();
        reject(new Error(`Nie udało się wczytać pliku ${filename}. Upewnij się, że leży obok index.html.`));
      };
      document.body.appendChild(script);
    });
  }

  function ensureDependencies() {
    if (window.KoloniaGrafika && window.KoloniaSilnik && window.KoloniaAI) {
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

  function formatTimer(sec) {
    const s = Math.max(0, Math.ceil(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function clampPct(val, maxVal) {
    const r = (Number(val) || 0) / Math.max(1, Number(maxVal) || 1);
    return Math.max(0, Math.min(100, Math.round(r * 100)));
  }

  // =========================================================================
  // 1. ZAAWANSOWANY SILNIK MUZYCZNY — 50 UTWORÓW (25 SPOKÓJ + 25 ATAK)
  // =========================================================================
  function createMusicEngine(getSoundEnabledFn) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    let ac = null;
    let masterGain = null;
    let dryGain = null;
    let delayNode = null;
    let feedbackGain = null;
    let wetGain = null;
    let filterNode = null;
    let noiseBuffer = null;
    let timerId = null;

    let mode = 'peace';
    let enabled = true;
    let paused = false;
    let volume = 0.7;
    let intensity = 0;

    let trackIdx = 0;
    let stepIdx = 0;
    let barIdx = 0;
    let nextNoteTime = 0;
    let destroyed = false;
    const recentPeace = [];
    const recentCombat = [];

    const SCALES = Object.freeze({
      dorian:    [0, 2, 3, 5, 7, 9, 10],
      aeolian:   [0, 2, 3, 5, 7, 8, 10],
      mixo:      [0, 2, 4, 5, 7, 9, 10],
      lydian:    [0, 2, 4, 6, 7, 9, 11],
      phrygian:  [0, 1, 3, 5, 7, 8, 10],
      harmMinor: [0, 2, 3, 5, 7, 8, 11],
      hijaz:     [0, 1, 4, 5, 7, 8, 10],
      pentaMin:  [0, 3, 5, 7, 10, 12, 15],
      pentaMaj:  [0, 2, 4, 7, 9, 12, 14],
      locrian:   [0, 1, 3, 5, 6, 8, 10]
    });

    function scaleFreq(rootHz, scaleName, degree, octaveShift = 0) {
      const sc = SCALES[scaleName] || SCALES.dorian;
      const len = sc.length;
      const normDeg = ((degree % len) + len) % len;
      const extraOct = Math.floor(degree / len) + octaveShift;
      const semi = sc[normDeg] + extraOct * 12;
      return rootHz * Math.pow(2, semi / 12);
    }

    const PEACE_GROOVES = Object.freeze({
      pavane:   { mel: [0,-1,-1,2, 4,-1,3,-1, 2,-1,1,-1, 0,-1,-1,-1], arp: [0,2,4,2, 0,2,4,2, 0,2,4,2, 0,2,4,2], perc: [1,0,0,0, 0,0,2,0, 1,0,0,0, 0,0,2,0] },
      harp:     { mel: [0,-1,4,-1, 3,-1,2,-1, 4,-1,6,-1, 4,-1,-1,-1], arp: [0,1,2,4, 2,4,6,4, 0,2,4,6, 4,2,1,0], perc: [0,0,0,0, 2,0,0,0, 0,0,0,0, 2,0,0,0] },
      jig:      { mel: [0,1,2,-1, 4,2,1,0, 2,4,5,4, 2,1,0,-1],         arp: [0,-1,4,-1, 2,-1,4,-1, 0,-1,4,-1, 2,4,2,-1], perc: [1,0,2,0, 1,0,2,1, 1,0,2,0, 1,2,0,2] },
      pastoral: { mel: [0,-1,-1,1, 2,-1,4,-1, -1,3,2,-1, 1,-1,0,-1],   arp: [0,-1,2,-1, 4,-1,2,-1, 0,-1,2,-1, 4,-1,2,-1], perc: [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,2,0] },
      echo:     { mel: [0,-1,-1,-1, 4,-1,-1,3, 2,-1,-1,-1, 1,-1,0,-1], arp: [0,-1,-1,4, -1,-1,2,-1, 0,-1,-1,4, -1,-1,6,-1], perc: [0,0,0,0, 0,0,0,0, 0,0,0,0, 3,0,0,0] },
      ballad:   { mel: [0,-1,2,3, 4,-1,-1,2, 3,-1,1,-1, 0,-1,-1,-1],   arp: [0,4,2,4, 0,4,2,4, 0,4,2,4, 0,4,2,4], perc: [1,0,0,0, 2,0,0,0, 1,0,0,2, 0,0,2,0] },
      choral:   { mel: [0,-1,-1,-1, 2,-1,-1,-1, 4,-1,3,-1, 2,-1,-1,-1],arp: [0,-1,2,-1, 4,-1,7,-1, 4,-1,2,-1, 0,-1,-1,-1], perc: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0] },
      march_p:  { mel: [0,-1,0,2, 4,-1,2,-1, 3,2,1,-1, 0,-1,-1,-1],    arp: [0,2,4,0, 2,4,0,2, 4,2,0,4, 2,0,2,4], perc: [1,0,0,2, 1,0,2,0, 1,0,0,2, 1,2,0,2] }
    });

    const COMBAT_GROOVES = Object.freeze({
      march:    { bass: [0,0,-1,0, 2,0,-1,1, 0,0,-1,0, 4,2,1,0],  lead: [0,-1,1,-1, 3,-1,2,-1, 4,-1,3,1, 0,-1,-1,-1], drums: [2,0,0,1, 2,0,1,0, 2,0,0,1, 2,1,2,0] },
      gallop:   { bass: [0,0,0,-1, 0,0,0,-1, 2,2,2,-1, 1,1,0,-1], lead: [0,2,4,-1, 5,4,2,-1, 4,5,7,-1, 5,4,2,0],      drums: [2,1,1,0, 2,1,1,0, 2,1,1,0, 2,1,2,1] },
      siege:    { bass: [0,-1,-1,0, 1,-1,0,-1, 0,-1,-1,3, 2,-1,1,-1], lead: [0,-1,-1,3, 4,-1,-1,2, 1,-1,0,-1, 6,-1,-1,-1], drums: [2,0,0,0, 3,0,1,0, 2,0,0,2, 3,0,1,1] },
      assault:  { bass: [0,0,4,0, 0,0,5,4, 0,0,3,0, 2,1,0,6],     lead: [0,4,3,2, 4,5,4,2, 7,-1,5,4, 2,1,0,-1],       drums: [2,0,1,1, 2,1,1,0, 2,0,1,1, 2,1,3,1] },
      tribal:   { bass: [0,-1,0,1, -1,0,3,-1, 0,-1,0,1, 3,1,0,-1],lead: [0,1,3,-1, 4,3,1,0, 3,4,5,4, 3,1,0,-1],       drums: [2,1,0,2, 1,2,0,1, 2,1,0,2, 1,2,2,1] },
      ostinato: { bass: [0,2,4,2, 0,2,5,2, 0,2,4,2, 6,4,2,1],     lead: [4,-1,-1,5, 4,-1,2,-1, 0,-1,2,4, 5,-1,4,-1],  drums: [2,0,1,0, 2,0,1,2, 2,0,1,0, 2,1,3,0] },
      fanfare:  { bass: [0,-1,0,0, 4,-1,2,-1, 5,-1,4,2, 0,-1,-1,-1], lead: [0,0,4,-1, 7,-1,5,4, 5,-1,4,2, 4,-1,0,-1], drums: [2,0,1,2, 2,0,0,1, 2,0,1,2, 3,1,2,1] },
      requiem:  { bass: [0,-1,1,-1, 0,-1,4,-1, 3,-1,2,-1, 1,-1,0,-1], lead: [0,-1,4,-1, 5,-1,6,-1, 7,-1,5,4, 3,-1,0,-1], drums: [2,0,0,1, 3,0,0,1, 2,0,1,0, 3,1,2,1] }
    });

    const PEACE_SPECS = [
      ['Dwór Królewski',        293.66, 'dorian',   0.20, 'pavane',   'lute',    'strings', [0,6,4,0], [3,4,5,4], [0,2,6,0], 11],
      ['Poranek w Osadzie',     392.00, 'pentaMaj', 0.18, 'pastoral', 'flute',   'strings', [0,4,3,0], [2,3,4,0], [0,3,4,0], 23],
      ['Echa Głębokiej Kopalni',220.00, 'aeolian',  0.24, 'echo',     'bell',    'choir',   [0,5,3,0], [2,5,6,5], [0,3,5,0], 37],
      ['Warta o Zmierzchu',     329.63, 'dorian',   0.21, 'ballad',   'lute',    'strings', [0,6,5,0], [4,3,6,5], [0,5,6,0], 41],
      ['Złote Łany Zboża',      349.23, 'lydian',   0.19, 'harp',     'harp',    'strings', [0,4,2,0], [1,4,5,4], [0,2,4,0], 53],
      ['Kuźnia Zbrojmistrza',   261.63, 'dorian',   0.20, 'march_p',  'lute',    'organ',   [0,3,4,0], [6,3,4,3], [0,4,3,0], 67],
      ['Pieśń Cieśli z Tartaku',293.66, 'mixo',     0.16, 'jig',      'lute',    'strings', [0,6,3,4], [3,4,6,0], [0,3,6,0], 79],
      ['Mgła nad Doliną Rzeki', 246.94, 'aeolian',  0.25, 'choral',   'flute',   'choir',   [0,5,6,0], [3,2,5,6], [0,6,5,0], 83],
      ['Szlak Kupców ze Wschodu',293.66,'hijaz',    0.19, 'ballad',   'lute',    'strings', [0,1,6,0], [3,1,0,6], [0,1,3,0], 97],
      ['Cisza na Blankach',     220.00, 'dorian',   0.23, 'echo',     'harp',    'choir',   [0,5,6,0], [3,5,4,3], [0,6,4,0], 109],
      ['Dzwony Starego Opactwa',293.66, 'lydian',   0.24, 'choral',   'bell',    'organ',   [0,4,5,0], [2,4,6,4], [0,5,4,0], 127],
      ['Ognisko Górników',      246.94, 'pentaMin', 0.19, 'ballad',   'lute',    'strings', [0,2,3,0], [4,3,2,0], [0,3,4,0], 139],
      ['Wiosna pod Zamkiem',    392.00, 'lydian',   0.18, 'harp',     'flute',   'strings', [0,2,4,0], [3,4,5,4], [0,4,2,0], 149],
      ['Królewski Spichlerz',   349.23, 'mixo',     0.17, 'jig',      'lute',    'strings', [0,3,6,0], [4,6,3,4], [0,6,3,0], 163],
      ['Kamienne Mosty',        261.63, 'aeolian',  0.22, 'pavane',   'harp',    'strings', [0,5,6,0], [2,3,5,4], [0,6,3,0], 179],
      ['Wędrowny Lutnista',     329.63, 'pentaMaj', 0.16, 'jig',      'lute',    'strings', [0,4,2,0], [3,2,4,3], [0,2,4,0], 191],
      ['Głębokie Żyły Złota',   220.00, 'phrygian', 0.24, 'echo',     'bell',    'choir',   [0,1,6,0], [3,1,6,1], [0,1,5,0], 211],
      ['Wieczór w Karczmie',    293.66, 'mixo',     0.16, 'jig',      'flute',   'strings', [0,6,3,4], [6,3,4,0], [0,4,6,0], 223],
      ['Gwiazdy nad Warownią',  349.23, 'aeolian',  0.24, 'harp',     'bell',    'choir',   [0,6,5,0], [3,5,6,5], [0,5,6,0], 239],
      ['Srebrna Harfa Królowej',329.63, 'lydian',   0.20, 'harp',     'harp',    'choir',   [0,4,1,0], [5,4,2,4], [0,1,4,0], 251],
      ['Stare Kroniki Grodu',   261.63, 'harmMinor',0.22, 'pavane',   'lute',    'organ',   [0,3,4,0], [5,3,6,4], [0,4,5,0], 269],
      ['Wiatr z Północnych Gór',246.94, 'pentaMin', 0.23, 'pastoral', 'flute',   'choir',   [0,4,3,0], [2,4,5,3], [0,3,2,0], 281],
      ['Klasztorny Ogród',      349.23, 'dorian',   0.21, 'choral',   'harp',    'organ',   [0,3,6,0], [4,2,3,6], [0,6,4,0], 293],
      ['Jarmark Podgrodzia',    392.00, 'mixo',     0.15, 'march_p',  'flute',   'strings', [0,6,4,0], [3,6,4,3], [0,4,6,0], 307],
      ['Szept Podziemnych Źródeł',220.00,'locrian', 0.25, 'echo',     'bell',    'choir',   [0,1,5,0], [3,1,4,1], [0,5,1,0], 317]
    ];

    const COMBAT_SPECS = [
      ['Marsz Taranów',         293.66, 'phrygian',  0.145, 'march',    'brass',   'horn',    [0,1,6,0], [3,1,4,1], [0,1,3,0], 401],
      ['Szturm na Blanki',      329.63, 'aeolian',   0.130, 'assault',  'strings', 'horn',    [0,5,6,0], [3,5,4,6], [0,6,5,0], 419],
      ['Bębny Oblężenia',       261.63, 'phrygian',  0.155, 'siege',    'brass',   'horn',    [0,1,3,0], [5,3,1,0], [0,3,1,0], 431],
      ['Gniew Wodza',           293.66, 'harmMinor', 0.138, 'requiem',  'brass',   'choir',   [0,5,4,0], [3,6,4,5], [0,4,6,0], 443],
      ['Stal i Ogień',          246.94, 'aeolian',   0.135, 'ostinato', 'strings', 'horn',    [0,3,4,0], [5,4,3,6], [0,4,5,0], 457],
      ['Szarża Wilczych Jeźdźców',349.23,'dorian',   0.125, 'gallop',   'strings', 'horn',    [0,6,3,0], [4,3,6,4], [0,3,6,0], 467],
      ['Grad Strzał i Bełtów',  329.63, 'harmMinor', 0.130, 'ostinato', 'lute',    'horn',    [0,4,5,0], [3,4,6,4], [0,5,4,0], 479],
      ['Kruszenie Kamiennych Murów',220.00,'phrygian',0.160,'siege',    'brass',   'horn',    [0,1,4,0], [3,1,6,1], [0,4,1,0], 491],
      ['Obrona Zewnętrznej Bramy',293.66,'dorian',   0.140, 'fanfare',  'brass',   'horn',    [0,4,3,0], [6,4,5,4], [0,3,4,0], 503],
      ['Nocny Szturm',          261.63, 'harmMinor', 0.145, 'requiem',  'strings', 'choir',   [0,6,5,0], [3,2,4,6], [0,5,6,0], 521],
      ['Ogień Podpalaczy',      311.13, 'hijaz',     0.132, 'tribal',   'lute',    'horn',    [0,1,3,0], [4,3,1,0], [0,1,4,0], 541],
      ['Krew na Szańcu',        246.94, 'harmMinor', 0.148, 'march',    'brass',   'choir',   [0,5,6,0], [4,5,3,6], [0,6,4,0], 557],
      ['Huk Katapult',          220.00, 'aeolian',   0.165, 'siege',    'brass',   'horn',    [0,3,5,0], [6,5,3,4], [0,5,3,0], 569],
      ['Pieśń Paladynów',       349.23, 'dorian',    0.138, 'fanfare',  'brass',   'choir',   [0,3,4,0], [5,4,3,6], [0,4,5,0], 587],
      ['Żelazna Falanga',       293.66, 'aeolian',   0.150, 'march',    'strings', 'horn',    [0,2,5,0], [3,5,6,4], [0,5,2,0], 599],
      ['Grom Artylerii',        261.63, 'phrygian',  0.152, 'siege',    'brass',   'horn',    [0,4,1,0], [5,4,1,3], [0,1,5,0], 613],
      ['Cień Szamana Wojennego',246.94, 'locrian',   0.142, 'tribal',   'flute',   'choir',   [0,1,3,0], [4,3,1,5], [0,3,1,0], 631],
      ['Przełamanie Szyku',     329.63, 'dorian',    0.128, 'gallop',   'strings', 'horn',    [0,4,6,0], [3,4,5,6], [0,6,4,0], 643],
      ['Ostatni Bastion',       293.66, 'harmMinor', 0.136, 'assault',  'brass',   'choir',   [0,5,6,0], [3,4,6,5], [0,6,5,0], 659],
      ['Chwała Koronie',        392.00, 'mixo',      0.135, 'fanfare',  'brass',   'horn',    [0,6,3,0], [4,6,3,4], [0,3,4,0], 673],
      ['Przeprawa przez Rzekę', 261.63, 'pentaMin',  0.140, 'tribal',   'lute',    'horn',    [0,3,4,0], [2,4,3,0], [0,4,2,0], 691],
      ['Wieże na Horyzoncie',   220.00, 'harmMinor', 0.158, 'requiem',  'brass',   'choir',   [0,1,4,0], [5,4,6,4], [0,4,1,0], 709],
      ['Młot Giganta',          196.00, 'phrygian',  0.162, 'siege',    'brass',   'horn',    [0,1,5,0], [3,5,1,0], [0,5,1,0], 727],
      ['Szalony Rajd',          349.23, 'hijaz',     0.124, 'gallop',   'strings', 'horn',    [0,1,4,0], [5,4,1,3], [0,4,1,0], 743],
      ['Finałowa Bitwa Królów', 293.66, 'aeolian',   0.134, 'fanfare',  'brass',   'choir',   [0,5,6,4], [3,5,6,4], [0,6,4,0], 761]
    ];

    function compileTrack(spec, isCombat) {
      return {
        name: spec[0], root: spec[1], scale: spec[2], stepDur: spec[3],
        groove: isCombat ? (COMBAT_GROOVES[spec[4]] || COMBAT_GROOVES.march) : (PEACE_GROOVES[spec[4]] || PEACE_GROOVES.pavane),
        leadVoice: spec[5], padVoice: spec[6],
        progA: spec[7], progB: spec[8], progC: spec[9],
        seed: spec[10], isCombat
      };
    }

    const PEACE_TRACKS = PEACE_SPECS.map((s) => compileTrack(s, false));
    const COMBAT_TRACKS = COMBAT_SPECS.map((s) => compileTrack(s, true));

    function currentPool() { return mode === 'combat' ? COMBAT_TRACKS : PEACE_TRACKS; }
    function currentRecent() { return mode === 'combat' ? recentCombat : recentPeace; }
    function currentTrack() {
      const pool = currentPool();
      return pool[trackIdx % pool.length];
    }

    function pickNextTrack(avoidRecent = true) {
      const pool = currentPool();
      const rec = currentRecent();
      if (pool.length <= 1) { trackIdx = 0; return pool[0]; }

      let chosen = Math.floor(Math.random() * pool.length);
      if (avoidRecent) {
        const candidates = [];
        for (let i = 0; i < pool.length; i++) {
          if (rec.indexOf(i) === -1) candidates.push(i);
        }
        if (candidates.length > 0) chosen = candidates[Math.floor(Math.random() * candidates.length)];
        else chosen = (trackIdx + 1) % pool.length;
      }

      trackIdx = chosen;
      rec.push(chosen);
      if (rec.length > 8) rec.shift();
      barIdx = 0;
      stepIdx = 0;
      return pool[trackIdx];
    }

    function initAudio() {
      if (destroyed || !AudioCtx) return false;
      if (!ac) {
        try {
          ac = new AudioCtx();
          filterNode = ac.createBiquadFilter();
          filterNode.type = 'lowpass';
          filterNode.frequency.value = 2600;
          filterNode.Q.value = 0.65;

          dryGain = ac.createGain();
          dryGain.gain.value = 0.85;

          delayNode = ac.createDelay(0.6);
          delayNode.delayTime.value = 0.28;
          feedbackGain = ac.createGain();
          feedbackGain.gain.value = 0.27;
          const delayLp = ac.createBiquadFilter();
          delayLp.type = 'lowpass';
          delayLp.frequency.value = 1600;
          wetGain = ac.createGain();
          wetGain.gain.value = 0.26;

          masterGain = ac.createGain();
          masterGain.gain.value = 0.0001;

          filterNode.connect(dryGain);
          dryGain.connect(masterGain);

          filterNode.connect(delayNode);
          delayNode.connect(delayLp);
          delayLp.connect(feedbackGain);
          feedbackGain.connect(delayNode);
          delayLp.connect(wetGain);
          wetGain.connect(masterGain);

          masterGain.connect(ac.destination);

          const bufLen = Math.floor(ac.sampleRate * 0.24);
          noiseBuffer = ac.createBuffer(1, bufLen, ac.sampleRate);
          const ch = noiseBuffer.getChannelData(0);
          for (let i = 0; i < bufLen; i++) {
            ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ac.sampleRate * 0.048));
          }
        } catch (_e) {
          ac = null;
          return false;
        }
      }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      applyGain();
      return true;
    }

    function computeTargetGain() {
      const consoleSoundOn = typeof getSoundEnabledFn === 'function' ? Boolean(getSoundEnabledFn()) : true;
      if (!enabled || paused || !consoleSoundOn || volume <= 0.005) return 0.0001;
      const combatBoost = mode === 'combat' ? (0.21 + intensity * 0.06) : 0.20;
      return Math.max(0.0001, volume * combatBoost);
    }

    function applyGain() {
      if (!ac || !masterGain) return;
      const now = ac.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(computeTargetGain(), now, 0.09);
      if (filterNode) {
        const cutoff = mode === 'combat' ? (2900 + intensity * 1200) : 2350;
        filterNode.frequency.setTargetAtTime(cutoff, now, 0.25);
      }
      if (delayNode) {
        delayNode.delayTime.setTargetAtTime(mode === 'combat' ? 0.22 : 0.31, now, 0.3);
      }
    }

    function playVoice(voice, freq, time, dur, gainAmt) {
      if (!ac || !filterNode || !freq || freq < 28 || freq > 4500) return;

      if (voice === 'lute' || voice === 'harp') {
        const osc1 = ac.createOscillator();
        const osc2 = ac.createOscillator();
        const lp = ac.createBiquadFilter();
        const g = ac.createGain();
        osc1.type = voice === 'harp' ? 'triangle' : 'sawtooth';
        osc2.type = 'triangle';
        osc1.frequency.setValueAtTime(freq, time);
        osc2.frequency.setValueAtTime(freq * 2, time);

        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(voice === 'harp' ? 3200 : 2400, time);
        lp.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.4), time + dur);

        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(gainAmt, time + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

        const g2 = ac.createGain();
        g2.gain.value = voice === 'harp' ? 0.22 : 0.14;
        osc1.connect(lp);
        osc2.connect(g2); g2.connect(lp);
        lp.connect(g); g.connect(filterNode);

        osc1.start(time); osc2.start(time);
        osc1.stop(time + dur + 0.04); osc2.stop(time + dur + 0.04);
        return;
      }

      if (voice === 'flute') {
        const osc = ac.createOscillator();
        const vib = ac.createOscillator();
        const vibG = ac.createGain();
        const g = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, time);
        vib.frequency.value = 5.4;
        vibG.gain.value = freq * 0.009;
        vib.connect(vibG); vibG.connect(osc.frequency);

        const atk = Math.min(0.09, dur * 0.35);
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(gainAmt, time + atk);
        g.gain.setValueAtTime(gainAmt * 0.82, time + Math.max(atk + 0.02, dur * 0.72));
        g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

        osc.connect(g); g.connect(filterNode);
        osc.start(time); vib.start(time);
        osc.stop(time + dur + 0.04); vib.stop(time + dur + 0.04);
        return;
      }

      if (voice === 'bell') {
        const osc1 = ac.createOscillator();
        const osc2 = ac.createOscillator();
        const g = ac.createGain();
        osc1.type = 'sine';
        osc2.type = 'triangle';
        osc1.frequency.setValueAtTime(freq, time);
        osc2.frequency.setValueAtTime(freq * 2.756, time);
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(gainAmt, time + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, time + dur * 1.4);

        const g2 = ac.createGain();
        g2.gain.value = 0.25;
        osc1.connect(g); osc2.connect(g2); g2.connect(g);
        g.connect(filterNode);
        osc1.start(time); osc2.start(time);
        osc1.stop(time + dur * 1.45); osc2.stop(time + dur * 1.45);
        return;
      }

      if (voice === 'brass' || voice === 'horn') {
        const osc1 = ac.createOscillator();
        const osc2 = ac.createOscillator();
        const lp = ac.createBiquadFilter();
        const g = ac.createGain();
        osc1.type = 'sawtooth';
        osc2.type = 'sawtooth';
        osc1.frequency.setValueAtTime(freq, time);
        osc2.frequency.setValueAtTime(freq * 1.005, time);

        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(500, time);
        lp.frequency.linearRampToValueAtTime(voice === 'horn' ? 1850 : 2400, time + Math.min(0.11, dur * 0.4));
        lp.frequency.exponentialRampToValueAtTime(650, time + dur);

        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(gainAmt, time + Math.min(0.07, dur * 0.28));
        g.gain.setValueAtTime(gainAmt * 0.85, time + Math.max(0.08, dur * 0.72));
        g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

        osc1.connect(lp); osc2.connect(lp); lp.connect(g); g.connect(filterNode);
        osc1.start(time); osc2.start(time);
        osc1.stop(time + dur + 0.05); osc2.stop(time + dur + 0.05);
        return;
      }

      const osc1 = ac.createOscillator();
      const osc2 = ac.createOscillator();
      const g = ac.createGain();
      osc1.type = voice === 'organ' ? 'triangle' : (voice === 'choir' ? 'sine' : 'sawtooth');
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(voice === 'organ' ? freq * 2.0 : freq * 1.004, time);

      const atk = Math.min(0.28, dur * 0.32);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(gainAmt, time + atk);
      g.gain.setValueAtTime(gainAmt * 0.82, time + Math.max(atk + 0.05, dur * 0.72));
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = voice === 'choir' ? 1300 : 1800;

      const g2 = ac.createGain();
      g2.gain.value = 0.42;
      osc1.connect(lp); osc2.connect(g2); g2.connect(lp);
      lp.connect(g); g.connect(filterNode);

      osc1.start(time); osc2.start(time);
      osc1.stop(time + dur + 0.06); osc2.stop(time + dur + 0.06);
    }

    function playPerc(kind, time, volMult = 1.0) {
      if (!ac || !filterNode || !kind) return;
      if (kind === 1 || kind === 2) {
        const accent = kind === 2;
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(accent ? 136 : 96, time);
        osc.frequency.exponentialRampToValueAtTime(36, time + 0.19);
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime((accent ? 0.50 : 0.28) * volMult, time + 0.007);
        g.gain.exponentialRampToValueAtTime(0.0001, time + 0.23);
        osc.connect(g); g.connect(filterNode);
        osc.start(time); osc.stop(time + 0.25);
      }
      if (noiseBuffer && (kind === 2 || kind === 3)) {
        const src = ac.createBufferSource();
        src.buffer = noiseBuffer;
        const bp = ac.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = kind === 3 ? 1150 : 480;
        bp.Q.value = kind === 3 ? 1.8 : 1.0;
        const ng = ac.createGain();
        ng.gain.setValueAtTime((kind === 3 ? 0.24 : 0.14) * volMult, time);
        ng.gain.exponentialRampToValueAtTime(0.0001, time + (kind === 3 ? 0.18 : 0.10));
        src.connect(bp); bp.connect(ng); ng.connect(filterNode);
        src.start(time);
      }
    }

    function scheduleStep(time) {
      const tr = currentTrack();
      const sd = tr.stepDur;

      const section = Math.floor(barIdx / 4) % 6;
      const barInSec = barIdx % 4;

      let chordDeg = tr.progA[barInSec];
      if (section === 2 || section === 3) chordDeg = tr.progB[barInSec];
      else if (section === 4) chordDeg = tr.progC[(barInSec + 1) % 4];
      else if (section === 5) chordDeg = tr.progC[barInSec];

      const motifShift = (section === 2 || section === 3) ? 2 : (section === 4 ? -1 : (section === 5 ? 1 : 0));
      const hash = (tr.seed * 31 + barIdx * 17 + stepIdx * 13) % 11;

      if (!tr.isCombat) {
        const gr = tr.groove;
        if (stepIdx === 0) {
          const padVol = section === 4 ? 0.11 : (section === 5 ? 0.18 : 0.14);
          playVoice(tr.padVoice, scaleFreq(tr.root, tr.scale, chordDeg, -1), time, sd * 15.5, padVol);
          if (section >= 1) playVoice(tr.padVoice, scaleFreq(tr.root, tr.scale, chordDeg + 4, -1), time, sd * 15.0, padVol * 0.55);
        }
        if (section !== 0 && gr.arp) {
          const arpDeg = gr.arp[stepIdx];
          if (arpDeg >= 0 && (section !== 4 || stepIdx % 4 === 0)) {
            playVoice('harp', scaleFreq(tr.root, tr.scale, chordDeg + arpDeg, 0), time, sd * 2.4, section === 5 ? 0.11 : 0.085);
          }
        }
        const rawMel = gr.mel[stepIdx];
        if (rawMel >= 0) {
          let melDeg = chordDeg + rawMel + motifShift;
          if (section === 3 && hash === 0) melDeg += 1;
          if (section === 5 && stepIdx % 4 === 0) melDeg += 7;
          const durMult = (stepIdx % 4 === 0) ? 3.2 : 2.1;
          const oct = tr.leadVoice === 'flute' ? 1 : 0;
          playVoice(tr.leadVoice, scaleFreq(tr.root, tr.scale, melDeg, oct), time, sd * durMult, section === 4 ? 0.14 : 0.19);
        }
        if ((section === 2 || section === 3 || section === 5) && (stepIdx === 4 || stepIdx === 12)) {
          const ctrDeg = chordDeg + 4 + (barInSec % 2 === 0 ? 0 : 2);
          playVoice(tr.leadVoice === 'flute' ? 'bell' : 'flute', scaleFreq(tr.root, tr.scale, ctrDeg, 1), time, sd * 4.2, 0.09);
        }
        if (section >= 1 && section !== 4 && gr.perc) {
          const p = gr.perc[stepIdx];
          if (p > 0) playPerc(p, time, section === 5 ? 0.58 : 0.40);
        }
      } else {
        const gr = tr.groove;
        const bDeg = gr.bass[stepIdx];
        if (bDeg >= 0 && (section !== 4 || stepIdx % 4 === 0)) {
          playVoice('brass', scaleFreq(tr.root, tr.scale, chordDeg + bDeg, -2), time, sd * 1.9, section === 5 ? 0.24 : 0.19);
        }
        const dPow = gr.drums[stepIdx] || 0;
        if (dPow > 0) playPerc(dPow, time, section === 4 ? 0.65 : (section === 5 ? 1.15 : 0.95));
        else if (intensity > 0.52 && section !== 4 && (stepIdx === 6 || stepIdx === 14)) playPerc(1, time, 0.72);

        const lDeg = gr.lead[stepIdx];
        if (lDeg >= 0 && (section > 0 || stepIdx % 4 === 0)) {
          let deg = chordDeg + lDeg + motifShift;
          if (section === 3 && hash < 2) deg += 2;
          const oct = (section === 5 && (stepIdx === 0 || stepIdx === 8)) ? 1 : 0;
          playVoice(tr.leadVoice, scaleFreq(tr.root, tr.scale, deg, oct), time, sd * 2.4, section === 5 ? 0.20 : 0.16);
          if (section === 5 && stepIdx % 4 === 0) playVoice('strings', scaleFreq(tr.root, tr.scale, deg, -1), time, sd * 3.0, 0.11);
        }
        if (stepIdx === 0 && (section >= 2 || intensity > 0.45)) {
          const hornVol = 0.11 + intensity * 0.07 + (section === 5 ? 0.04 : 0);
          playVoice(tr.padVoice, scaleFreq(tr.root, tr.scale, chordDeg, -1), time, sd * 12.0, hornVol);
          if (section === 5 || intensity > 0.72) playVoice(tr.padVoice, scaleFreq(tr.root, tr.scale, chordDeg + 4, -1), time, sd * 11.0, hornVol * 0.65);
        }
      }
    }

    function schedulerTick() {
      if (destroyed || !ac || ac.state !== 'running') return;
      applyGain();
      if (computeTargetGain() <= 0.0002) {
        nextNoteTime = ac.currentTime + 0.1;
        return;
      }

      if (nextNoteTime < ac.currentTime - 0.25) nextNoteTime = ac.currentTime + 0.04;

      while (nextNoteTime < ac.currentTime + 0.18) {
        const tr = currentTrack();
        scheduleStep(nextNoteTime);
        nextNoteTime += tr.stepDur;
        stepIdx += 1;

        if (stepIdx >= 16) {
          stepIdx = 0;
          barIdx += 1;
          if (barIdx >= 24) pickNextTrack(true);
        }
      }
    }

    function ensureStarted() {
      if (destroyed) return;
      if (!initAudio()) return;
      if (!timerId) {
        nextNoteTime = ac.currentTime + 0.06;
        timerId = window.setInterval(schedulerTick, 65);
      }
    }

    pickNextTrack(false);

    return {
      unlock: ensureStarted,
      setMode(nextMode) {
        const clean = nextMode === 'combat' ? 'combat' : 'peace';
        if (mode !== clean) { mode = clean; pickNextTrack(true); applyGain(); }
      },
      setIntensity(val) { intensity = Math.max(0, Math.min(1, Number(val) || 0)); },
      nextTrack() { const tr = pickNextTrack(true); applyGain(); return tr ? tr.name : ''; },
      getCurrentTrackName() { const tr = currentTrack(); return tr ? tr.name : ''; },
      getTrackCount() { return PEACE_TRACKS.length + COMBAT_TRACKS.length; },
      setVolume(v) { volume = Math.max(0, Math.min(1, Number(v) || 0)); applyGain(); },
      setEnabled(on) { enabled = Boolean(on); applyGain(); },
      setPaused(on) { paused = Boolean(on); applyGain(); },
      destroy() {
        destroyed = true;
        if (timerId) { window.clearInterval(timerId); timerId = null; }
        if (ac) { try { ac.close(); } catch (_e) {} ac = null; }
      }
    };
  }

  // =========================================================================
  // 2. HERB KRÓLEWSKI SVG DO EKRANU TYTUŁOWEGO
  // =========================================================================
  function renderTitleCrestSvg() {
    return `
      <svg width="52" height="52" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="kolCrestGold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#fffbeb"/>
            <stop offset="45%" stop-color="#eab308"/>
            <stop offset="100%" stop-color="#92400e"/>
          </linearGradient>
        </defs>
        <path d="M32 5L54 14V31C54 45.2 44.3 54.6 32 59C19.7 54.6 10 45.2 10 31V14L32 5Z" fill="#0d121d" stroke="url(#kolCrestGold)" stroke-width="2.6"/>
        <path d="M32 10.5L49 17.5V30.8C49 41.8 41.4 49.3 32 53C22.6 49.3 15 41.8 15 30.8V17.5L32 10.5Z" fill="rgba(234,179,8,0.10)" stroke="rgba(254,240,138,0.34)" stroke-width="1"/>
        <path d="M20 39L18 24L26 30L32 20L38 30L46 24L44 39H20Z" fill="url(#kolCrestGold)"/>
        <rect x="20" y="41.5" width="24" height="3.2" rx="1" fill="#fde047"/>
      </svg>
    `;
  }

  // =========================================================================
  // 3. KUTE STYLE CSS v10.2 (POWRÓT BOGATEGO KLIMATU + KRONIKA + AUTOPILOT)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .kol-shell {
        --kol-gold: #e6b85c;
        --kol-gold-hi: #fde68a;
        --kol-gold-dim: rgba(230, 184, 92, 0.30);
        --kol-text: #efe9dc;
        --kol-muted: #98a2b3;
        --kol-panel: linear-gradient(180deg, rgba(13, 18, 29, 0.94) 0%, rgba(8, 11, 18, 0.96) 100%);
        --kol-border: rgba(230, 184, 92, 0.34);

        position: relative;
        width: 100%;
        height: min(82vh, 720px);
        min-height: 560px;
        border-radius: 7px;
        overflow: hidden;
        background: #060910;
        color: var(--kol-text);
        font-family: 'Inter', system-ui, -apple-system, sans-serif;
        user-select: none;
        box-sizing: border-box;
        border: 1.5px solid var(--kol-border);
        box-shadow: 0 22px 64px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(254, 240, 138, 0.14);
      }
      .kol-shell * { box-sizing: border-box; }
      :fullscreen .kol-shell, :-webkit-full-screen .kol-shell {
        height: 100vh !important; max-height: none !important; border-radius: 0; border: 0;
      }

      .kol-bg-host { position: absolute; inset: 0; z-index: 1; }
      .kol-bg-host canvas { width: 100% !important; height: 100% !important; border-radius: 0 !important; display: block; }
      .kol-menu-vignette {
        position: absolute; inset: 0; z-index: 2; pointer-events: none;
        background:
          linear-gradient(90deg, rgba(5, 8, 14, 0.95) 0%, rgba(7, 10, 17, 0.78) 36%, rgba(7, 10, 17, 0.24) 68%, rgba(5, 8, 14, 0.44) 100%),
          linear-gradient(180deg, rgba(5, 8, 14, 0.52) 0%, rgba(5, 8, 14, 0) 20%, rgba(5, 8, 14, 0) 78%, rgba(5, 8, 14, 0.84) 100%);
      }

      /* Błysk ekranu przy użyciu Zdolności Króla (Q / E / F) */
      .kol-power-flash {
        position: absolute; inset: 0; z-index: 24; pointer-events: none;
        opacity: 0; transition: opacity 0.45s ease-out;
        box-shadow: inset 0 0 120px 28px var(--kol-flash-col, rgba(253, 224, 71, 0.45));
      }
      .kol-power-flash.is-on { opacity: 1; transition: opacity 0.06s ease-in; }

      .kol-title-stage {
        position: absolute; inset: 0; z-index: 10;
        display: flex; align-items: stretch; justify-content: space-between;
        padding: 28px 34px 22px; gap: 24px;
      }
      .kol-title-left {
        width: 356px; max-width: 100%;
        display: flex; flex-direction: column; justify-content: space-between; z-index: 12;
      }
      .kol-brand-block { display: flex; flex-direction: column; gap: 10px; }
      .kol-brand-kicker {
        display: inline-flex; align-items: center; gap: 8px;
        font-size: 0.67rem; font-weight: 700; letter-spacing: 0.24em;
        text-transform: uppercase; color: var(--kol-gold);
      }
      .kol-brand-kicker::before { content: ''; width: 20px; height: 1px; background: var(--kol-gold); }
      .kol-brand-row { display: flex; align-items: center; gap: 14px; }
      .kol-logo-main {
        margin: 0; font-family: 'Space Grotesk', Georgia, serif;
        font-size: 1.9rem; font-weight: 700; line-height: 1.03;
        letter-spacing: 0.04em; text-transform: uppercase;
        background: linear-gradient(180deg, #fffbeb 0%, #f5cf74 52%, #b57a28 100%);
        -webkit-background-clip: text; -webkit-text-fill-color: transparent;
        filter: drop-shadow(0 2px 10px rgba(234, 179, 8, 0.22));
      }
      .kol-logo-pre {
        display: block; font-size: 0.74rem; font-weight: 700;
        letter-spacing: 0.30em; text-transform: uppercase; color: #cbd5e1; margin-bottom: 3px;
      }
      .kol-ornament-line {
        height: 1px; width: 240px;
        background: linear-gradient(90deg, var(--kol-gold) 0%, rgba(230, 184, 92, 0.25) 65%, transparent 100%);
        position: relative; margin-top: 2px;
      }
      .kol-ornament-line::before {
        content: ''; position: absolute; left: 0; top: -2.5px;
        width: 6px; height: 6px; background: var(--kol-gold-hi); transform: rotate(45deg);
      }

      .kol-vmenu { display: flex; flex-direction: column; gap: 5px; margin: 14px 0; }
      .kol-vitem {
        position: relative; display: flex; align-items: center; gap: 12px; width: 100%;
        padding: 11px 15px 11px 17px;
        background: linear-gradient(90deg, rgba(19, 25, 39, 0.72) 0%, rgba(19, 25, 39, 0.14) 80%, transparent 100%);
        border: 0; border-left: 2.5px solid rgba(230, 184, 92, 0.18); color: #dfd8cb;
        text-align: left; cursor: pointer; transition: all 0.16s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .kol-vitem::before {
        content: ''; width: 6px; height: 6px; border: 1.5px solid rgba(230, 184, 92, 0.55);
        transform: rotate(45deg); flex-shrink: 0; transition: all 0.16s ease;
      }
      .kol-vitem:hover, .kol-vitem.is-active {
        color: #fffbeb; border-left-color: var(--kol-gold-hi);
        background: linear-gradient(90deg, rgba(230, 184, 92, 0.28) 0%, rgba(230, 184, 92, 0.06) 72%, transparent 100%);
        padding-left: 23px;
      }
      .kol-vitem:hover::before, .kol-vitem.is-active::before {
        background: var(--kol-gold-hi); box-shadow: 0 0 8px rgba(253, 230, 138, 0.65);
      }
      .kol-vitem.is-primary {
        color: #fef3c7;
        background: linear-gradient(90deg, rgba(217, 119, 6, 0.34) 0%, rgba(217, 119, 6, 0.08) 78%, transparent 100%);
        border-left-color: var(--kol-gold-hi);
      }
      .kol-vitem-label { font-family: 'Space Grotesk', sans-serif; font-size: 0.98rem; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; display: block; }
      .kol-vitem-sub { display: block; font-size: 0.72rem; color: #9ea8b8; margin-top: 2px; }
      .kol-title-foot { display: flex; flex-direction: column; gap: 3px; font-size: 0.71rem; color: rgba(203, 213, 225, 0.62); }
      .kol-title-foot strong { color: var(--kol-gold); }

      /* --- KARTA KRONIKI KRÓLESTWA W MENU GŁÓWNYM --- */
      .kol-chronicle-card {
        align-self: flex-end;
        width: 300px; max-width: 100%;
        padding: 14px 16px;
        background: linear-gradient(180deg, rgba(13, 18, 29, 0.92) 0%, rgba(8, 11, 18, 0.95) 100%);
        border: 1.5px solid rgba(230, 184, 92, 0.38);
        border-radius: 6px;
        box-shadow: 0 18px 46px rgba(0, 0, 0, 0.70), inset 0 1px 0 rgba(254, 240, 138, 0.14);
        backdrop-filter: blur(10px);
        display: flex; flex-direction: column; gap: 10px;
      }
      .kol-chron-head {
        display: flex; align-items: center; justify-content: space-between;
        padding-bottom: 7px; border-bottom: 1px solid rgba(230, 184, 92, 0.22);
      }
      .kol-chron-title {
        display: inline-flex; align-items: center; gap: 6px;
        font-family: 'Space Grotesk', sans-serif; font-size: 0.78rem; font-weight: 700;
        letter-spacing: 0.12em; text-transform: uppercase; color: var(--kol-gold-hi);
      }
      .kol-chron-rank {
        padding: 7px 10px; border-radius: 4px;
        background: rgba(19, 25, 39, 0.85); border: 1px solid rgba(230, 184, 92, 0.26);
        display: flex; flex-direction: column; gap: 4px;
      }
      .kol-chron-rank-top { display: flex; align-items: center; justify-content: space-between; font-size: 0.78rem; font-weight: 700; }
      .kol-chron-bar { height: 5px; border-radius: 2px; background: #1e293b; overflow: hidden; }
      .kol-chron-bar > div { height: 100%; background: linear-gradient(90deg, #d97706, #fde047); }
      .kol-chron-grid {
        display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px;
      }
      .kol-chron-stat {
        padding: 7px 9px; border-radius: 4px;
        background: rgba(19, 25, 39, 0.72); border: 1px solid rgba(148, 163, 184, 0.16);
        display: flex; flex-direction: column; gap: 2px;
      }
      .kol-chron-stat span { font-size: 0.64rem; text-transform: uppercase; letter-spacing: 0.08em; color: #94a3b8; font-weight: 700; }
      .kol-chron-stat strong { font-family: 'Space Grotesk', sans-serif; font-size: 0.96rem; color: #fef3c7; font-variant-numeric: tabular-nums; }

      .kol-drawer {
        flex: 1; max-width: 590px; align-self: stretch;
        display: flex; flex-direction: column;
        background: linear-gradient(180deg, rgba(13, 18, 29, 0.96) 0%, rgba(8, 11, 18, 0.98) 100%);
        border: 1.5px solid rgba(230, 184, 92, 0.40); border-radius: 6px;
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.80), inset 0 1px 0 rgba(254, 240, 138, 0.14);
        backdrop-filter: blur(12px); overflow: hidden;
      }
      .kol-drawer-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 13px 18px; border-bottom: 1px solid rgba(230, 184, 92, 0.24);
        background: linear-gradient(90deg, rgba(230, 184, 92, 0.14), transparent);
      }
      .kol-drawer-title { margin: 0; font-family: 'Space Grotesk', sans-serif; font-size: 0.96rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--kol-gold-hi); }
      .kol-drawer-body { flex: 1; overflow-y: auto; padding: 14px 18px; display: flex; flex-direction: column; gap: 11px; }
      .kol-drawer-foot {
        padding: 11px 18px; border-top: 1px solid rgba(230, 184, 92, 0.22);
        background: rgba(6, 9, 15, 0.82); display: flex; align-items: center; justify-content: space-between; gap: 10px;
      }
      .kol-sec-label {
        font-size: 0.67rem; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase;
        color: var(--kol-gold); display: flex; align-items: center; gap: 8px;
      }
      .kol-sec-label::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, rgba(230, 184, 92, 0.34), transparent); }

      .kol-btn {
        display: inline-flex; align-items: center; justify-content: center; gap: 5px;
        padding: 7px 12px; border-radius: 4px;
        border: 1px solid rgba(214, 180, 114, 0.30);
        background: linear-gradient(180deg, rgba(28, 37, 56, 0.92) 0%, rgba(18, 24, 38, 0.94) 100%);
        color: #efe9dc; font-size: 0.77rem; font-weight: 700; cursor: pointer;
        transition: all 0.13s ease;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
      }
      .kol-btn:hover:not(:disabled) { border-color: var(--kol-gold-hi); background: rgba(38, 49, 74, 0.98); color: #fff; }
      .kol-btn:disabled { opacity: 0.36; cursor: not-allowed; }
      .kol-btn.is-muted { opacity: 0.48; }
      .kol-btn.is-active { border-color: var(--kol-gold-hi); background: rgba(230, 184, 92, 0.26); color: #fffbeb; }
      .kol-btn.is-auto-on { border-color: #34d399; background: rgba(16, 185, 129, 0.22); color: #a7f3d0; }
      .kol-btn-gold { background: linear-gradient(180deg, #eab308 0%, #b45309 100%); border-color: #fef08a; color: #090d16; text-transform: uppercase; letter-spacing: 0.05em; }
      .kol-btn-red { background: linear-gradient(180deg, #dc2626 0%, #881337 100%); border-color: rgba(254, 202, 202, 0.55); color: #fff1f2; text-transform: uppercase; letter-spacing: 0.04em; }
      .kol-btn-green { background: linear-gradient(180deg, #10b981 0%, #047857 100%); border-color: rgba(167, 243, 208, 0.6); color: #ecfdf5; }
      .kol-btn-sm { padding: 5px 9px; font-size: 0.73rem; }
      .kol-btn-xs { padding: 4px 7px; font-size: 0.70rem; }

      .kol-size-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
      .kol-preset-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .kol-diff-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
      .kol-opt-card {
        padding: 9px 10px; border-radius: 4px; border: 1px solid rgba(148, 163, 184, 0.22);
        background: rgba(19, 25, 39, 0.78); color: #e2e8f0; text-align: left; cursor: pointer;
        display: flex; flex-direction: column; gap: 3px;
      }
      .kol-opt-card.is-selected { background: rgba(230, 184, 92, 0.18); border-color: var(--kol-gold-hi); box-shadow: inset 0 0 0 1px rgba(253, 230, 138, 0.25); }
      .kol-opt-card strong { font-size: 0.78rem; color: #fffbeb; }
      .kol-opt-card span { font-size: 0.68rem; color: #94a3b8; line-height: 1.3; }

      .kol-qual-box { display: flex; flex-direction: column; gap: 7px; padding: 10px 11px; border-radius: 4px; background: rgba(19, 25, 39, 0.76); border: 1px solid rgba(230, 184, 92, 0.28); }
      .kol-qual-head { display: flex; align-items: center; justify-content: space-between; font-size: 0.8rem; font-weight: 700; }
      .kol-qual-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
      .kol-qual-btn { padding: 7px 6px; border-radius: 3px; border: 1px solid rgba(148, 163, 184, 0.24); background: rgba(11, 15, 24, 0.82); color: #cbd5e1; font-size: 0.74rem; font-weight: 700; cursor: pointer; }
      .kol-qual-btn.is-active { border-color: var(--kol-gold-hi); background: rgba(230, 184, 92, 0.26); color: #fffbeb; }
      .kol-qual-btn[data-set-quality="ultra"].is-active { border-color: #38bdf8; background: rgba(56, 189, 248, 0.24); color: #e0f2fe; }
      .kol-qual-desc { font-size: 0.71rem; color: #94a3b8; line-height: 1.35; }

      .kol-auto-sub { display: flex; flex-direction: column; gap: 6px; padding-left: 10px; border-left: 2px solid rgba(52, 211, 153, 0.45); }
      .kol-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 11px; border-radius: 4px; background: rgba(19, 25, 39, 0.68); border: 1px solid rgba(148, 163, 184, 0.16); font-size: 0.79rem; }
      .kol-input, .kol-select { padding: 6px 10px; border-radius: 3px; border: 1px solid rgba(230, 184, 92, 0.34); background: #070a12; color: #fef3c7; font-size: 0.78rem; }
      .kol-input { width: 155px; font-family: 'Space Grotesk', monospace; }
      .kol-select { max-width: 170px; cursor: pointer; }
      .kol-switch { position: relative; width: 38px; height: 20px; flex-shrink: 0; }
      .kol-switch input { opacity: 0; width: 0; height: 0; position: absolute; }
      .kol-switch-track { position: absolute; inset: 0; border-radius: 2px; background: #1e293b; border: 1px solid rgba(148, 163, 184, 0.35); cursor: pointer; }
      .kol-switch-track::after { content: ''; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 1px; background: #94a3b8; transition: transform 0.15s ease; }
      .kol-switch input:checked + .kol-switch-track { background: rgba(230, 184, 92, 0.28); border-color: var(--kol-gold-hi); }
      .kol-switch input:checked + .kol-switch-track::after { transform: translateX(18px); background: var(--kol-gold-hi); }
      .kol-range { -webkit-appearance: none; appearance: none; width: 140px; height: 5px; background: #1e293b; border: 1px solid rgba(230, 184, 92, 0.3); border-radius: 2px; }
      .kol-range::-webkit-slider-thumb { -webkit-appearance: none; width: 12px; height: 15px; background: #fde68a; border-radius: 2px; cursor: pointer; }

      .kol-dlc-list { display: flex; flex-direction: column; gap: 8px; }
      .kol-dlc-row { padding: 10px 12px; border-radius: 4px; border: 1px solid rgba(148, 163, 184, 0.18); background: rgba(19, 25, 39, 0.72); display: flex; gap: 11px; align-items: flex-start; }
      .kol-dlc-row.is-unlocked { border-color: rgba(52, 211, 153, 0.50); background: rgba(16, 185, 129, 0.09); }

      .kol-canvas-host { position: absolute; inset: 0; width: 100%; height: 100%; }
      .kol-canvas-host canvas { width: 100% !important; height: 100% !important; border-radius: 0 !important; display: block; cursor: crosshair; }
      .kol-play-vignette { position: absolute; inset: 0; z-index: 15; pointer-events: none; box-shadow: inset 0 42px 54px -26px rgba(4, 7, 13, 0.65), inset 0 -64px 72px -28px rgba(4, 7, 13, 0.78); }

      /* --- KUTE 3 WYSPY HUD U GÓRY (Z PRZYROSTAMI /min) --- */
      .kol-hud-islands {
        position: absolute; top: 10px; left: 12px; right: 12px; z-index: 25;
        display: flex; align-items: flex-start; justify-content: space-between; gap: 10px;
        pointer-events: none;
      }
      .kol-island {
        pointer-events: auto;
        background: var(--kol-panel);
        border: 1.5px solid var(--kol-border);
        border-radius: 6px;
        backdrop-filter: blur(10px);
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.58), inset 0 1px 0 rgba(254, 240, 138, 0.12);
      }
      .kol-res-strip { display: inline-flex; align-items: center; overflow: hidden; border-radius: 5px; }
      .kol-res-cell {
        position: relative; display: inline-flex; align-items: center; gap: 4px; padding: 5px 8px;
        font-size: 0.77rem; font-weight: 700; font-variant-numeric: tabular-nums;
        color: #f8fafc; border-right: 1px solid rgba(148, 163, 184, 0.14);
      }
      .kol-res-cell:last-child { border-right: 0; }
      .kol-res-cell.is-low { background: rgba(185, 28, 28, 0.36); color: #fecaca; }
      .kol-res-cell.is-prosper { background: rgba(16, 185, 129, 0.18); color: #a7f3d0; }
      .kol-res-stack { display: flex; flex-direction: column; line-height: 1.05; }
      .kol-res-rate { font-size: 0.59rem; font-weight: 600; color: #86efac; }
      .kol-res-rate.is-neg { color: #fca5a5; }
      .kol-res-rate.is-zero { color: #94a3b8; }

      .kol-wave-island { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 5px 10px; }
      .kol-wave-main { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: center; }
      .kol-wave-crest {
        display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 3px;
        background: rgba(230, 184, 92, 0.16); border: 1px solid rgba(230, 184, 92, 0.45);
        color: var(--kol-gold-hi); font-family: 'Space Grotesk', sans-serif; font-size: 0.76rem; font-weight: 700;
        font-variant-numeric: tabular-nums;
      }
      .kol-wave-crest.is-active { background: rgba(220, 38, 38, 0.88); border-color: #fca5a5; color: #fff; }
      .kol-wave-crest.is-breather { background: rgba(16, 185, 129, 0.82); border-color: #a7f3d0; color: #ecfdf5; }
      .kol-wave-crest.is-victory { background: #eab308; border-color: #fef08a; color: #090d16; }

      .kol-speed-seg { display: inline-flex; border-radius: 3px; overflow: hidden; border: 1px solid rgba(148, 163, 184, 0.28); }
      .kol-speed-btn { border: 0; background: rgba(15, 23, 42, 0.86); color: #cbd5e1; padding: 3px 7px; font-size: 0.69rem; font-weight: 700; cursor: pointer; }
      .kol-speed-btn.is-active { background: var(--kol-gold); color: #090d16; }

      .kol-threat-row { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; }
      .kol-threat-chip {
        font-size: 0.63rem; font-weight: 700; padding: 1px 6px; border-radius: 2px;
        background: rgba(15, 23, 42, 0.84); border: 1px solid currentColor; letter-spacing: 0.03em; cursor: help;
      }

      .kol-sys-island { display: inline-flex; align-items: center; gap: 4px; padding: 4px; }
      .kol-mob-cam-btn { display: none; }

      .kol-pause-overlay {
        position: absolute; inset: 0; z-index: 32;
        background: rgba(5, 8, 15, 0.56); backdrop-filter: blur(3px);
        display: none; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
      }
      .kol-pause-badge {
        padding: 10px 24px; border-radius: 5px;
        background: rgba(10, 14, 23, 0.96); border: 1.5px solid var(--kol-gold-hi);
        font-family: 'Space Grotesk', sans-serif; font-size: 1.15rem; font-weight: 700;
        letter-spacing: 0.14em; text-transform: uppercase; color: var(--kol-gold-hi);
      }

      .kol-epilogue-bar {
        position: absolute; bottom: 16px; left: 50%; transform: translateX(-50%);
        width: min(820px, calc(100% - 28px)); z-index: 35;
        padding: 12px 18px; border-radius: 5px;
        background: rgba(10, 14, 23, 0.97); border: 1.5px solid rgba(253, 224, 71, 0.65);
        display: none; align-items: center; justify-content: space-between; gap: 14px;
      }
      .kol-epilogue-kicker { font-family: 'Space Grotesk', sans-serif; font-size: 0.67rem; font-weight: 800; letter-spacing: 0.18em; text-transform: uppercase; color: #fde047; }
      .kol-epilogue-msg { font-size: 0.85rem; font-weight: 700; color: #f8fafc; }

      .kol-quest-box {
        position: absolute; top: 82px; left: 12px; z-index: 22; width: 246px;
        padding: 9px 11px; border-radius: 5px;
        background: linear-gradient(180deg, rgba(12, 17, 28, 0.90) 0%, rgba(8, 11, 18, 0.92) 100%);
        border: 1px solid rgba(230, 184, 92, 0.28); border-left: 2.5px solid var(--kol-gold);
        backdrop-filter: blur(6px);
      }
      .kol-quest-head { display: flex; align-items: center; justify-content: space-between; font-size: 0.68rem; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--kol-gold-hi); margin-bottom: 5px; }
      .kol-x-btn { background: transparent; border: 0; color: #94a3b8; font-size: 1rem; line-height: 1; cursor: pointer; padding: 0 3px; }
      .kol-x-btn:hover { color: #fff; }
      .kol-quest-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; font-size: 0.70rem; color: #e2e8f0; }
      .kol-quest-list li.is-done { color: #6ee7b7; text-decoration: line-through; opacity: 0.65; }

      .kol-cmd-banner {
        position: absolute; top: 82px; left: 50%; transform: translateX(-50%); z-index: 28;
        padding: 6px 14px; border-radius: 4px; background: rgba(217, 119, 6, 0.96);
        border: 1px solid #fef08a; color: #090d16; font-size: 0.77rem; font-weight: 800;
        pointer-events: none; display: none; white-space: nowrap;
      }

      /* --- 3-ZAKŁADKOWY KUTY INSPEKTOR HD (PEŁNE STATYSTYKI + WETERAN) --- */
      .kol-inspector {
        position: absolute; top: 82px; right: 12px; z-index: 27;
        width: 336px; max-width: calc(100% - 24px); max-height: calc(100% - 248px);
        overflow-y: auto; padding: 12px 13px; border-radius: 6px;
        background: var(--kol-panel); border: 1.5px solid rgba(230, 184, 92, 0.48);
        box-shadow: 0 18px 46px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(254, 240, 138, 0.14);
        backdrop-filter: blur(12px);
        display: none; flex-direction: column; gap: 8px;
      }
      .kol-inspector.is-enemy { border-color: rgba(248, 113, 113, 0.68); }
      .kol-insp-head { display: flex; align-items: center; gap: 10px; padding-bottom: 8px; border-bottom: 1px solid rgba(230, 184, 92, 0.18); }
      .kol-insp-portrait {
        width: 56px; height: 56px; flex-shrink: 0; border-radius: 5px;
        background: radial-gradient(circle, #243248 0%, #090c14 100%);
        border: 1.5px solid rgba(230, 184, 92, 0.42);
        display: flex; align-items: center; justify-content: center;
      }
      .kol-insp-portrait img { width: 50px; height: 50px; display: block; }
      .kol-insp-title-box { flex: 1; min-width: 0; }
      .kol-insp-badge { display: inline-block; font-size: 0.61rem; font-weight: 800; text-transform: uppercase; padding: 1px 6px; border-radius: 2px; background: rgba(230, 184, 92, 0.18); color: var(--kol-gold-hi); }
      .kol-inspector.is-enemy .kol-insp-badge { background: rgba(239, 68, 68, 0.24); color: #fca5a5; }
      .kol-tier-badge { display: inline-block; margin-left: 4px; font-size: 0.60rem; font-weight: 800; padding: 1px 5px; border-radius: 2px; background: rgba(232, 121, 249, 0.22); color: #f5d0fe; }
      .kol-vet-badge { display: inline-flex; align-items: center; gap: 3px; margin-left: 4px; font-size: 0.60rem; font-weight: 800; padding: 1px 5px; border-radius: 2px; background: rgba(234, 179, 8, 0.24); color: #fde047; border: 1px solid rgba(253, 224, 71, 0.45); }
      .kol-insp-name { margin: 2px 0 0; font-family: 'Space Grotesk', sans-serif; font-size: 0.96rem; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .kol-insp-sub { font-size: 0.71rem; color: #7dd3fc; font-weight: 600; }

      .kol-insp-tabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 3px; padding: 2px; border-radius: 4px; background: rgba(6, 9, 15, 0.88); border: 1px solid rgba(148, 163, 184, 0.20); }
      .kol-insp-tab { border: 0; background: transparent; color: #94a3b8; font-size: 0.70rem; font-weight: 700; padding: 5px 4px; border-radius: 3px; cursor: pointer; }
      .kol-insp-tab.is-active { background: rgba(230, 184, 92, 0.24); color: var(--kol-gold-hi); }

      .kol-stat-bars { display: flex; flex-direction: column; gap: 4.5px; }
      .kol-sbar-top { display: flex; justify-content: space-between; font-size: 0.68rem; color: #cbd5e1; font-variant-numeric: tabular-nums; }
      .kol-sbar-track { height: 5px; border-radius: 2px; overflow: hidden; background: rgba(30, 41, 59, 0.92); }
      .kol-sbar-fill { height: 100%; transition: width 0.2s ease; }

      .kol-task-list { list-style: none; margin: 0; padding: 6px 8px; border-radius: 4px; background: rgba(7, 10, 18, 0.80); border: 1px solid rgba(148, 163, 184, 0.16); display: flex; flex-direction: column; gap: 4px; }
      .kol-task-item { display: flex; align-items: center; gap: 6px; font-size: 0.70rem; color: #cbd5e1; }
      .kol-task-dot { width: 5px; height: 5px; border-radius: 50%; background: #64748b; flex-shrink: 0; }
      .kol-task-item.is-active { color: #fef08a; font-weight: 700; }
      .kol-task-item.is-active .kol-task-dot { background: #38bdf8; }

      .kol-skin-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px; }
      .kol-skin-btn { position: relative; padding: 3px 2px; border-radius: 3px; border: 1px solid rgba(148, 163, 184, 0.24); background: #0b101b; color: #cbd5e1; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 2px; }
      .kol-skin-btn.is-active { border-color: var(--kol-gold-hi); background: rgba(230, 184, 92, 0.22); }
      .kol-skin-btn.is-locked { opacity: 0.45; cursor: not-allowed; }
      .kol-skin-btn img { width: 38px; height: 38px; display: block; }
      .kol-skin-lbl { font-size: 0.56rem; font-weight: 700; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .kol-skin-lock { position: absolute; inset: 0; background: rgba(6, 9, 16, 0.74); display: flex; flex-direction: column; align-items: center; justify-content: center; color: #fbbf24; font-size: 0.54rem; font-weight: 800; text-align: center; }

      .kol-perk-box { font-size: 0.70rem; color: #a7f3d0; padding: 6px 8px; border-radius: 3px; background: rgba(16, 185, 129, 0.12); border-left: 2.5px solid #34d399; }
      .kol-insp-desc { font-size: 0.72rem; line-height: 1.4; color: #d6d0c4; padding: 7px 9px; border-radius: 3px; background: rgba(15, 23, 42, 0.76); }
      .kol-insp-tip { font-size: 0.70rem; line-height: 1.38; color: #fde68a; padding: 6px 8px; border-radius: 3px; background: rgba(217, 119, 6, 0.13); border-left: 2.5px solid var(--kol-gold); }
      .kol-insp-orders { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px; }
      .kol-insp-actions { display: flex; flex-direction: column; gap: 5px; padding-top: 5px; border-top: 1px solid rgba(230, 184, 92, 0.18); }

      /* --- PŁYWAJĄCA MINIMAPA 2D --- */
      .kol-minimap-box {
        position: absolute; right: 12px; bottom: 12px; z-index: 26;
        width: 216px; padding: 5px; border-radius: 6px;
        background: var(--kol-panel); border: 1.5px solid var(--kol-border);
        box-shadow: 0 12px 34px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(254, 240, 138, 0.12);
        backdrop-filter: blur(8px);
        display: flex; flex-direction: column; gap: 3px;
      }
      .kol-minimap-head { display: flex; align-items: center; justify-content: space-between; font-size: 0.61rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--kol-gold-hi); padding: 0 3px; }
      .kol-minimap-canvas { width: 100%; height: 64px; border-radius: 3px; display: block; cursor: pointer; border: 1px solid rgba(148, 163, 184, 0.24); }

      /* --- KONTEKSTOWY DOLNY PASEK (POKÓJ ↔ BITWA) --- */
      .kol-dock {
        position: absolute; left: 12px; bottom: 12px;
        width: calc(100% - 250px); max-width: 840px; z-index: 26;
        padding: 8px 10px; border-radius: 6px;
        background: var(--kol-panel); border: 1.5px solid var(--kol-border);
        box-shadow: 0 14px 38px rgba(0, 0, 0, 0.74), inset 0 1px 0 rgba(254, 240, 138, 0.12);
        backdrop-filter: blur(10px);
        display: flex; flex-direction: column; gap: 6px;
      }
      .kol-dock-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
      .kol-tool-bar, .kol-cat-bar { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
      .kol-queue-pill {
        font-size: 0.66rem; font-weight: 700; padding: 2px 7px; border-radius: 3px;
        background: rgba(251, 191, 36, 0.16); border: 1px solid rgba(251, 191, 36, 0.45); color: #fde68a;
      }
      .kol-tool-btn {
        display: inline-flex; align-items: center; gap: 5px; padding: 5px 9px; border-radius: 3px;
        border: 1px solid rgba(148, 163, 184, 0.24); background: rgba(19, 25, 39, 0.88); color: #cbd5e1;
        font-size: 0.75rem; font-weight: 700; cursor: pointer;
      }
      .kol-tool-btn kbd { font-size: 0.63rem; padding: 1px 4px; border-radius: 2px; background: rgba(0,0,0,0.48); color: #94a3b8; }
      .kol-tool-btn.is-active { background: rgba(230, 184, 92, 0.26); border-color: var(--kol-gold-hi); color: #fffbeb; }
      .kol-tool-btn.is-active kbd { color: var(--kol-gold-hi); }
      .kol-cat-chip { padding: 4px 8px; border-radius: 3px; border: 1px solid transparent; background: transparent; color: #94a3b8; font-size: 0.70rem; font-weight: 700; text-transform: uppercase; cursor: pointer; }
      .kol-cat-chip.is-active { color: var(--kol-gold-hi); background: rgba(230, 184, 92, 0.16); border-color: rgba(230, 184, 92, 0.38); }

      .kol-powers-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
      .kol-power-btn {
        position: relative; overflow: hidden; padding: 6px 9px; border-radius: 4px;
        border: 1px solid rgba(251, 191, 36, 0.45);
        background: linear-gradient(180deg, rgba(28, 34, 52, 0.94) 0%, rgba(16, 21, 34, 0.96) 100%);
        color: #fef3c7; display: flex; align-items: center; justify-content: space-between; gap: 6px;
        font-size: 0.74rem; font-weight: 700; cursor: pointer;
      }
      .kol-power-btn:hover:not(:disabled) { border-color: var(--kol-gold-hi); background: rgba(217, 119, 6, 0.26); }
      .kol-power-btn:disabled { opacity: 0.65; cursor: not-allowed; }
      .kol-power-cd {
        position: absolute; left: 0; top: 0; bottom: 0;
        background: rgba(239, 68, 68, 0.30); pointer-events: none; transition: width 0.2s linear;
      }

      .kol-cards-row { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; }
      .kol-slot {
        position: relative; flex: 0 0 auto; min-width: 140px; padding: 5px 8px; border-radius: 4px;
        border: 1px solid rgba(148, 163, 184, 0.24);
        background: linear-gradient(180deg, rgba(25, 32, 48, 0.94) 0%, rgba(15, 20, 32, 0.95) 100%);
        color: #f8fafc; display: flex; align-items: center; gap: 7px; text-align: left; cursor: pointer;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
      }
      .kol-slot:hover:not(:disabled) { border-color: var(--kol-gold); }
      .kol-slot.is-selected { border-color: var(--kol-gold-hi); background: rgba(230, 184, 92, 0.22); }
      .kol-slot.is-locked { opacity: 0.45; cursor: not-allowed; }
      .kol-slot.is-poor:not(.is-locked) { border-color: rgba(248, 113, 113, 0.38); }
      .kol-slot-thumb { position: relative; width: 34px; height: 34px; border-radius: 3px; background: #090c14; border: 1px solid rgba(230, 184, 92, 0.26); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .kol-slot-thumb img { width: 30px; height: 30px; display: block; }
      .kol-slot-lock { position: absolute; inset: 0; background: rgba(6, 9, 16, 0.72); display: flex; align-items: center; justify-content: center; color: #fbbf24; }
      .kol-slot-name { font-size: 0.74rem; font-weight: 700; white-space: nowrap; }
      .kol-slot-cost { display: inline-flex; align-items: center; gap: 5px; font-size: 0.67rem; color: #cbd5e1; }
      .kol-slot-cost span { display: inline-flex; align-items: center; gap: 2px; }

      .kol-hover-tip {
        position: absolute; left: 12px; bottom: 130px; z-index: 30;
        max-width: 460px; padding: 6px 11px; border-radius: 4px;
        background: rgba(8, 11, 18, 0.96); border: 1px solid var(--kol-gold-hi);
        color: #fef3c7; font-size: 0.72rem; line-height: 1.35;
        pointer-events: none; display: none; box-shadow: 0 10px 26px rgba(0,0,0,0.70);
      }

      .kol-modal-bg { position: absolute; inset: 0; z-index: 50; background: rgba(4, 6, 12, 0.80); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; padding: 18px; }
      .kol-modal-card { width: 100%; max-width: 500px; max-height: 92%; background: linear-gradient(180deg, #121826 0%, #090c14 100%); border: 1.5px solid rgba(230, 184, 92, 0.44); border-radius: 6px; overflow: hidden; display: flex; flex-direction: column; }

      @media (max-width: 900px) {
        .kol-title-stage { flex-direction: column; padding: 16px; overflow-y: auto; }
        .kol-title-left { width: 100%; }
        .kol-chronicle-card { width: 100%; align-self: stretch; }
        .kol-drawer { max-width: 100%; }
        .kol-minimap-box { display: none !important; }
        .kol-mob-cam-btn { display: inline-flex; }
        .kol-dock { width: calc(100% - 24px); max-width: none; }
        .kol-quest-box { display: none; }
        .kol-powers-row { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 4. ŻYWA DIORAMA 2D W TLE MENU GŁÓWNEGO
  // =========================================================================
  function createMenuBackdrop(hostEl, ctx, gfx) {
    const rect = hostEl.getBoundingClientRect();
    let w = Math.max(480, Math.round(rect.width || 920));
    let h = Math.max(420, Math.round(rect.height || 620));

    const canvasApi = ctx.canvas.create(hostEl, { width: w, height: h, radius: '0px', alpha: false });
    const emberSys = ctx.particles.create({ max: 200 });

    const stars = [];
    for (let i = 0; i < 85; i++) {
      stars.push({
        x: ((i * 197 + 43) % 1000) / 1000,
        y: ((i * 313 + 17) % 520) / 1000,
        r: 0.7 + (i % 3) * 0.55,
        phase: i * 0.73
      });
    }
    const clouds = [
      { x: 0.15, y: 0.16, w: 190, h: 28, spd: 5.5, a: 0.08 },
      { x: 0.58, y: 0.11, w: 260, h: 34, spd: 3.8, a: 0.07 },
      { x: 0.82, y: 0.23, w: 170, h: 24, spd: 7.2, a: 0.06 }
    ];

    let time = 0;
    let emberAcc = 0;
    let targetPx = 0;
    let targetPy = 0;
    let curPx = 0;
    let curPy = 0;

    const onMouseMove = (e) => {
      const r = hostEl.getBoundingClientRect();
      if (!r.width || !r.height) return;
      targetPx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      targetPy = ((e.clientY - r.top) / r.height - 0.5) * 2;
    };
    window.addEventListener('pointermove', onMouseMove, { passive: true });

    let resizeObs = null;
    const handleResize = () => {
      if (!hostEl.isConnected) return;
      const r = hostEl.getBoundingClientRect();
      const nw = Math.max(320, Math.round(r.width));
      const nh = Math.max(320, Math.round(r.height));
      if (nw !== w || nh !== h) { w = nw; h = nh; canvasApi.resize(w, h); }
    };
    if (typeof ResizeObserver === 'function') {
      resizeObs = new ResizeObserver(handleResize);
      resizeObs.observe(hostEl);
    }

    function drawPineSilhouette(g, x, baseY, scale) {
      g.beginPath();
      g.moveTo(x, baseY - 26 * scale);
      g.lineTo(x - 10 * scale, baseY - 6 * scale);
      g.lineTo(x - 5 * scale, baseY - 6 * scale);
      g.lineTo(x - 13 * scale, baseY);
      g.lineTo(x + 13 * scale, baseY);
      g.lineTo(x + 5 * scale, baseY - 6 * scale);
      g.lineTo(x + 10 * scale, baseY - 6 * scale);
      g.closePath();
      g.fill();
    }

    function renderFrame(dt) {
      const q = typeof gfx.getQuality === 'function' ? gfx.getQuality() : 'medium';
      time += dt;
      curPx = q === 'low' ? 0 : ctx.math.damp(curPx, targetPx, 4.5, dt);
      curPy = q === 'low' ? 0 : ctx.math.damp(curPy, targetPy, 4.5, dt);

      if (q !== 'low') {
        emberAcc += dt;
        const rate = q === 'ultra' ? 0.045 : 0.085;
        if (emberAcc >= rate) {
          emberAcc = 0;
          emberSys.spawn({
            x: w * (0.45 + Math.random() * 0.52),
            y: h * (0.70 + Math.random() * 0.18),
            vx: -18 - Math.random() * 28,
            vy: -22 - Math.random() * 34,
            ax: -4, ay: -5,
            life: 2.2 + Math.random() * 1.8,
            size: 1.4 + Math.random() * 2.1, endSize: 0.2,
            alpha: 0.9, endAlpha: 0,
            color: Math.random() < 0.65 ? '#fbbf24' : '#f97316',
            shape: 'circle', additive: true, trail: q === 'ultra'
          });
        }
        emberSys.update(dt);
      }

      const g = canvasApi.ctx;
      if (q === 'low') {
        g.fillStyle = '#0e1628';
        g.fillRect(0, 0, w, h);
      } else {
        const sky = g.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#070b15');
        sky.addColorStop(0.45, '#111c33');
        sky.addColorStop(0.76, '#272638');
        sky.addColorStop(1, '#19141b');
        g.fillStyle = sky;
        g.fillRect(0, 0, w, h);
      }

      const moonX = w * 0.80 - curPx * 6;
      const moonY = h * 0.20 - curPy * 3;

      if (q !== 'low') {
        const glowX = w * 0.74 - curPx * 8;
        const glowY = h * 0.72 - curPy * 4;
        const fireGlow = g.createRadialGradient(glowX, glowY, 10, glowX, glowY, w * 0.36);
        fireGlow.addColorStop(0, 'rgba(249, 115, 22, 0.24)');
        fireGlow.addColorStop(0.5, 'rgba(217, 119, 6, 0.08)');
        fireGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        g.fillStyle = fireGlow;
        g.fillRect(0, 0, w, h);

        const starCount = q === 'ultra' ? stars.length : 55;
        for (let i = 0; i < starCount; i++) {
          const st = stars[i];
          const a = 0.28 + 0.55 * (0.5 + 0.5 * Math.sin(time * 2.1 + st.phase));
          g.fillStyle = `rgba(241, 245, 249, ${a.toFixed(2)})`;
          g.beginPath(); g.arc(st.x * w - curPx * 4, st.y * h - curPy * 2, st.r, 0, Math.PI * 2); g.fill();
        }

        const moonHalo = g.createRadialGradient(moonX, moonY, 8, moonX, moonY, q === 'ultra' ? 115 : 92);
        moonHalo.addColorStop(0, 'rgba(254, 243, 199, 0.44)');
        moonHalo.addColorStop(0.35, 'rgba(186, 230, 253, 0.15)');
        moonHalo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        g.fillStyle = moonHalo;
        g.beginPath(); g.arc(moonX, moonY, q === 'ultra' ? 115 : 92, 0, Math.PI * 2); g.fill();

        g.fillStyle = '#fef3c7';
        g.beginPath(); g.arc(moonX, moonY, 21, 0, Math.PI * 2); g.fill();

        for (let i = 0; i < clouds.length; i++) {
          const c = clouds[i];
          const cx = ((c.x * w + time * c.spd) % (w + c.w * 2)) - c.w;
          const cy = c.y * h - curPy * 4;
          g.fillStyle = `rgba(203, 213, 225, ${c.a})`;
          g.beginPath();
          g.ellipse(cx, cy, c.w * 0.5, c.h * 0.5, 0, 0, Math.PI * 2);
          g.fill();
        }

        const pxMid = -curPx * 15;
        const midBaseY = h * 0.77 - curPy * 6;
        g.fillStyle = '#0b111e';
        g.beginPath();
        g.moveTo(-40, h);
        g.quadraticCurveTo(w * 0.35 + pxMid, midBaseY - 38, w * 0.68 + pxMid, midBaseY - 12);
        g.quadraticCurveTo(w * 0.88 + pxMid, midBaseY - 26, w + 40, midBaseY);
        g.lineTo(w + 40, h); g.closePath(); g.fill();

        for (let t = 0; t < 18; t++) {
          const tx = (t / 17) * (w + 60) - 30 + pxMid;
          const ty = midBaseY - 10 - Math.sin(t * 1.4) * 14;
          drawPineSilhouette(g, tx, ty + 14, 0.85 + (t % 3) * 0.28);
        }
      }

      const pxNear = -curPx * 22;
      const ridgeY = Math.round(h * 0.76 - curPy * 8);
      const castleLeft = Math.round(w * 0.44 + pxNear);
      const s = Math.max(24, Math.min(36, Math.round(w * 0.035)));

      const cliffGrad = g.createLinearGradient(0, ridgeY, 0, h);
      cliffGrad.addColorStop(0, '#1e293b');
      cliffGrad.addColorStop(0.18, '#131926');
      cliffGrad.addColorStop(1, '#070910');
      g.fillStyle = cliffGrad;
      g.beginPath();
      g.moveTo(-40, h); g.lineTo(-40, ridgeY + 42);
      g.quadraticCurveTo(castleLeft - 70, ridgeY + 34, castleLeft - 14, ridgeY);
      g.lineTo(w + 40, ridgeY); g.lineTo(w + 40, h); g.closePath(); g.fill();

      g.fillStyle = '#14532d';
      g.fillRect(castleLeft - 14, ridgeY, w - castleLeft + 54, 6);

      gfx.drawStructure(g, 'tower_arcane',   castleLeft + s * 0.0, ridgeY - s * 3, s * 2, s * 3, { level: 6, time, quality: q });
      gfx.drawStructure(g, 'decor_card_arch',castleLeft + s * 2.1, ridgeY - s * 2, s * 2, s * 2, { level: 1, time, quality: q });
      gfx.drawStructure(g, 'wall_stone',     castleLeft + s * 4.2, ridgeY - s * 2, s, s * 2, { level: 6, time, quality: q });
      gfx.drawStructure(g, 'tower_ballista', castleLeft + s * 5.2, ridgeY - s * 3, s * 2, s * 3, { level: 6, time, quality: q });
      gfx.drawStructure(g, 'barracks',       castleLeft + s * 7.3, ridgeY - s * 3, s * 3, s * 3, { level: 6, time, quality: q });
      gfx.drawStructure(g, 'sawmill',        castleLeft + s * 10.4, ridgeY - s * 2, s * 3, s * 2, { level: 5, time, quality: q });
      gfx.drawStructure(g, 'gate_wood',      castleLeft + s * 13.5, ridgeY - s * 2, s, s * 2, { level: 6, time, isOpen: false, quality: q });

      if (q !== 'low') emberSys.render(g);
    }

    const menuLoop = ctx.loop.create(renderFrame, { maxDt: 0.05 });
    menuLoop.start();

    return {
      destroy() {
        menuLoop.stop();
        window.removeEventListener('pointermove', onMouseMove);
        if (resizeObs) resizeObs.disconnect();
        emberSys.clear();
        canvasApi.destroy();
      }
    };
  }
  // === KONIEC CZĘŚCI 1/2 — WKLEJ CZĘŚĆ 2/2 BEZPOŚREDNIO PONIŻEJ ===
   // =========================================================================
  // 5. KONTROLER INSTANCJI KOLONII KRÓLA (v10.2 — KRONIKA + AUTOPILOT + GUI)
  // =========================================================================
  function createController(ctx, initialSavedData) {
    const gfx = window.KoloniaGrafika;
    const sil = window.KoloniaSilnik;
    const ai  = window.KoloniaAI || null;
    const dlc = window.KoloniaDLC || null;
    const ts  = gfx.TILE_SIZE;

    injectStyles();

    const shell = document.createElement('div');
    shell.className = 'kol-shell';
    ctx.board.innerHTML = '';
    ctx.board.appendChild(shell);

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.style.display = 'none';
    shell.appendChild(fileInput);

    let destroyed = false;
    let screen = 'menu';
    let activeDrawer = null;
    let settings = sil.loadSettings();
    let genConfig = Object.assign({}, sil.DEFAULT_WORLD_CONFIG, { seed: sil.randomSeedText() });
    let session = null;
    let modalOpen = false;
    let inspectorTab = 'actions'; // 'actions' | 'skins' | 'info'

    let rallyMode = false;
    let rallyPoint = null;
    let mobCamAtFront = false;
    let lastThreatsKey = '';

    let menuBackdrop = null;
    let menuStageEl = null;
    let powerFlashEl = null;
    let powerFlashTimer = null;
    let canvasApi = null;
    let camera = null;
    let particles = null;
    let lighting = null;
    let loop = null;
    let resizeObs = null;

    let hudIslandsEl = null;
    let dockEl = null;
    let hoverTipEl = null;
    let minimapBoxEl = null;
    let minimapCanvasEl = null;
    let guideEl = null;
    let inspectorEl = null;
    let cmdBannerEl = null;
    let pauseOverlayEl = null;
    let epilogueBarEl = null;
    let modalEl = null;
    let inspRenderKey = '';
    let lastTasksFingerprint = '';
    let lastBridgeToastAt = -99;

    let elapsedTime = 0;
    let hudAcc = 0;
    let prevWavePhase = 'prep';
    const keysDown = new Set();
    const pointer = {
      inside: false,
      worldX: 0,
      worldY: 0,
      panning: false,
      panStartX: 0,
      panStartY: 0,
      panX: 0,
      panY: 0,
      panMoved: false,
      digDragging: false,
      undigDragging: false,
      fillDragging: false,
      digStartX: 0,
      digStartY: 0,
      minimapDragging: false
    };

    const music = createMusicEngine(() => (ctx.sound ? ctx.sound.isEnabled() : true));
    music.setVolume(settings.masterVolume);
    music.setEnabled(settings.musicEnabled);

    function triggerPowerFlash(colorCss) {
      if (!powerFlashEl) return;
      powerFlashEl.style.setProperty('--kol-flash-col', colorCss || 'rgba(253, 224, 71, 0.45)');
      powerFlashEl.classList.remove('is-on');
      void powerFlashEl.offsetWidth;
      powerFlashEl.classList.add('is-on');
      if (powerFlashTimer) window.clearTimeout(powerFlashTimer);
      powerFlashTimer = window.setTimeout(() => {
        if (powerFlashEl) powerFlashEl.classList.remove('is-on');
      }, 140);
    }

    function getQualitySpec(q) {
      const list = (gfx && Array.isArray(gfx.QUALITY_LEVELS)) ? gfx.QUALITY_LEVELS : [
        { id: 'low', label: 'Słaba', desc: 'Maksymalna płynność.' },
        { id: 'medium', label: 'Średnia', desc: 'Zbalansowane HD.' },
        { id: 'ultra', label: 'Maksymalna Ultra', desc: 'Pełna szczegółowość.' }
      ];
      return list.find((item) => item.id === q) || list[1];
    }

    function pCnt(base) {
      const q = settings.graphicsQuality || 'medium';
      if (q === 'low') return Math.max(3, Math.round(base * 0.4));
      if (q === 'ultra') return Math.round(base * 1.45);
      return base;
    }

    function applyGraphicsQuality(newQ, silent = false) {
      const q = typeof sil.normalizeGraphicsQuality === 'function'
        ? sil.normalizeGraphicsQuality(newQ)
        : (newQ === 'low' || newQ === 'ultra' ? newQ : 'medium');

      if (typeof gfx.setQuality === 'function') gfx.setQuality(q);

      if (screen === 'play' && canvasApi) {
        const pMax = q === 'ultra' ? 920 : (q === 'low' ? 140 : 560);
        if (particles && typeof particles.clear === 'function') particles.clear();
        particles = ctx.particles.create({ max: pMax });

        if (lighting && typeof lighting.destroy === 'function') {
          try { lighting.destroy(); } catch (_e) {}
        }
        const lScale = q === 'ultra' ? 0.85 : 0.5;
        lighting = q === 'low'
          ? null
          : ctx.lighting.create({ width: canvasApi.width, height: canvasApi.height, scale: lScale });
      }

      if (!silent) ctx.toast(`Jakość grafiki: ${getQualitySpec(q).label}`, 'info');
    }

    applyGraphicsQuality(settings.graphicsQuality, true);

    function applyMasterAudio(newVol, newMusicOn) {
      if (newVol !== undefined) {
        music.setVolume(newVol);
        if (ctx.sound && typeof ctx.sound.setVolume === 'function') ctx.sound.setVolume(newVol);
        const pct = Math.round(newVol * 100);
        const railVol = document.querySelector('#prefSoundVol');
        const railLbl = document.querySelector('#prefSoundVolVal');
        if (railVol) railVol.value = String(pct);
        if (railLbl) railLbl.textContent = `${pct}%`;
      }
      if (newMusicOn !== undefined) {
        music.setEnabled(newMusicOn);
        const topMusicBtn = hudIslandsEl ? hudIslandsEl.querySelector('[data-top-act="toggle-music"]') : null;
        if (topMusicBtn) topMusicBtn.classList.toggle('is-muted', !newMusicOn);
      }
    }
    applyMasterAudio(settings.masterVolume, settings.musicEnabled);

    const unlockAudioOnce = () => { music.unlock(); };
    ctx.on(shell, 'pointerdown', unlockAudioOnce);
    ctx.on(document, 'keydown', unlockAudioOnce);

    function playSfx(method, arg) {
      const s = ctx.sound;
      if (s && typeof s[method] === 'function') {
        try { s[method](arg); } catch (_e) {}
      }
    }

    function costHtml(cost) {
      if (!cost) return '<span>Darmowe</span>';
      const order = ['gold', 'wood', 'stone', 'iron', 'food'];
      const names = { gold: 'Złoto', wood: 'Drewno', stone: 'Kamień', iron: 'Żelazo', food: 'Żywność' };
      return order
        .filter((k) => cost[k] > 0)
        .map((k) => `<span title="${names[k]}">${gfx.renderIconSvg(k, 13)}${cost[k]}</span>`)
        .join('');
    }

    function costInlineText(cost) {
      if (!cost) return 'Darmowe';
      const labels = { gold: 'Zł.', wood: 'Dr.', stone: 'Kam.', iron: 'Żel.', food: 'Żyw.' };
      const parts = [];
      for (const k of ['gold', 'wood', 'stone', 'iron', 'food']) {
        if (cost[k] > 0) parts.push(`${cost[k]} ${labels[k]}`);
      }
      return parts.join(' · ') || 'Darmowe';
    }

    function canAffordQuick(res, cost) {
      if (!cost) return true;
      for (const k in cost) {
        if ((res[k] || 0) < cost[k]) return false;
      }
      return true;
    }

    function isVictoryPhase(phase) {
      return phase === 'victory_march' || phase === 'victory_epilogue' || phase === 'victory_done';
    }

    function setHoverTip(text) {
      if (!hoverTipEl) return;
      if (!text) { hoverTipEl.style.display = 'none'; return; }
      hoverTipEl.textContent = text;
      hoverTipEl.style.display = 'block';
      const dockH = dockEl && dockEl.style.display !== 'none' ? dockEl.offsetHeight : 0;
      hoverTipEl.style.bottom = `${Math.max(18, dockH + 22)}px`;
    }

    function getSingleStructureRepairCost(st) {
      if (!st || st.underConstruction || st.hp >= st.maxHp) return null;
      const bDef = sil.BLOCK_MAP.get(st.defId);
      if (!bDef || bDef.autoOnly || bDef.isEnemyStruct) return null;
      const miss = (st.maxHp - st.hp) / Math.max(1, st.maxHp);
      const cost = {};
      if (bDef.cost) {
        if (bDef.cost.wood) cost.wood = Math.ceil(bDef.cost.wood * miss * 0.4);
        if (bDef.cost.stone) cost.stone = Math.ceil(bDef.cost.stone * miss * 0.4);
        if (bDef.cost.gold) cost.gold = Math.ceil(bDef.cost.gold * miss * 0.4);
      }
      if (!cost.wood && !cost.stone && !cost.gold) cost.gold = 2;
      return cost;
    }

    function repairSingleStructure(uid) {
      if (!session || session.defense.phase !== 'prep') return { ok: false, reason: 'Naprawa pojedynczej budowli dostępna w czasie pokoju.' };
      const st = session.world.structures.get(uid);
      const cost = getSingleStructureRepairCost(st);
      if (!cost) return { ok: false, reason: 'Ta budowla nie wymaga naprawy.' };
      if (!sil.canAfford(session.resources, cost)) return { ok: false, reason: 'Za mało surowców na naprawę.' };
      sil.spendResources(session.resources, cost);
      st.hp = st.maxHp;
      return { ok: true, structure: st };
    }

    function issueArmyRallyTo(gx, gy) {
      if (!session) return { ok: false, count: 0 };
      const world = session.world;
      const tx = sil.clamp(Math.round(gx), 3, world.width - 4);
      let ty = sil.clamp(Math.round(gy), 2, world.height - 3);
      if (!sil.isStandable(world, tx, ty, 'ally')) {
        const below = sil.findGroundBelow(world, tx, ty, 'ally', 8);
        ty = below !== null ? below : (world.surfaceY[tx] - 1);
      }

      const combatUnits = session.units.filter((u) => {
        if (!u || u.hp <= 0) return false;
        const d = sil.UNIT_MAP.get(u.role);
        return Boolean(d && (d.group === 'army' || d.group === 'merc'));
      });
      if (combatUnits.length === 0) return { ok: false, count: 0, reason: 'Brak jednostek bojowych do zbiórki.' };

      combatUnits.forEach((u, idx) => {
        const spread = (idx % 5) - 2;
        const cx = sil.clamp(tx + spread, 3, world.width - 4);
        const cy = sil.isStandable(world, cx, ty, 'ally') ? ty : (world.surfaceY[cx] - 1);
        sil.issueUnitOrder(session, u.id, 'move', { x: cx, y: cy });
      });

      rallyPoint = { x: tx, y: ty };
      rallyMode = false;
      if (particles) {
        particles.ring((tx + 0.5) * ts, (ty + 0.5) * ts, { startRadius: 8, endRadius: 56, color: '#fde047', life: 0.45 });
        particles.burst((tx + 0.5) * ts, (ty + 0.5) * ts, { count: pCnt(16), colors: ['#fde047', '#38bdf8', '#ffffff'], gravity: -20 });
      }
      return { ok: true, count: combatUnits.length };
    }

    function resetArmyToAuto() {
      if (!session) return 0;
      let cnt = 0;
      session.units.forEach((u) => {
        if (!u || u.hp <= 0) return;
        const d = sil.UNIT_MAP.get(u.role);
        if (d && (d.group === 'army' || d.group === 'merc')) {
          sil.issueUnitOrder(session, u.id, 'auto');
          cnt++;
        }
      });
      rallyPoint = null;
      rallyMode = false;
      return cnt;
    }

    function importJsonFile(file) {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '{}'));
          const res = sil.deserializeSession(parsed);
          if (!res.ok) {
            playSfx('playError');
            ctx.toast(res.reason || 'Nieprawidłowy plik zapisu.', 'error');
            return;
          }
          playSfx('playStart');
          ctx.toast('Wczytano kolonię z pliku .json!', 'ok');
          startGameplay(res.session);
        } catch (_err) {
          playSfx('playError');
          ctx.toast('Błąd odczytu pliku .json.', 'error');
        }
      };
      reader.readAsText(file, 'utf-8');
    }

    fileInput.addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) importJsonFile(f);
      e.target.value = '';
    });

    // =======================================================================
    // 6. EKRAN STARTOWY (Z KARTĄ KRONIKI), SZUFLADY OPCJI I AUTOPILOT
    // =======================================================================
    function teardownMenu() {
      if (menuBackdrop) { menuBackdrop.destroy(); menuBackdrop = null; }
      menuStageEl = null;
    }

    function teardownGameplay() {
      if (loop) { loop.stop(); loop = null; }
      if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }
      if (canvasApi) { canvasApi.destroy(); canvasApi = null; }
      camera = null; particles = null; lighting = null;
      hudIslandsEl = null; dockEl = null; hoverTipEl = null;
      minimapBoxEl = null; minimapCanvasEl = null;
      guideEl = null; inspectorEl = null; cmdBannerEl = null;
      pauseOverlayEl = null; epilogueBarEl = null; modalEl = null;
      powerFlashEl = null;
      modalOpen = false; rallyMode = false; rallyPoint = null;
      inspRenderKey = ''; lastTasksFingerprint = ''; lastThreatsKey = '';
      keysDown.clear();
    }

    function buildSettingsRowsHtml() {
      const mkSwitch = (key, checked) => `
        <label class="kol-switch">
          <input type="checkbox" data-set-chk="${key}" ${checked ? 'checked' : ''} />
          <span class="kol-switch-track"></span>
        </label>
      `;
      const volPct = Math.round(settings.masterVolume * 100);
      const qList = gfx.QUALITY_LEVELS || [];
      const curQ = settings.graphicsQuality || 'medium';
      const curSpec = getQualitySpec(curQ);
      const qualBtns = qList.map((item) => `
        <button type="button" class="kol-qual-btn ${curQ === item.id ? 'is-active' : ''}" data-set-quality="${item.id}">${esc(item.label)}</button>
      `).join('');

      return `
        <div class="kol-qual-box">
          <div class="kol-qual-head">
            <span>Jakość grafiki</span>
            <strong data-qual-lbl style="color:${curQ === 'ultra' ? '#7dd3fc' : 'var(--kol-gold-hi)'};">${esc(curSpec.label)}</strong>
          </div>
          <div class="kol-qual-grid">${qualBtns}</div>
          <div class="kol-qual-desc" data-qual-desc>${esc(curSpec.desc)}</div>
        </div>
        <div class="kol-sec-label">Autonomia Kolonii (Autopilot)</div>
        <div class="kol-row">
          <div><strong>Tryb Automatyczny</strong><div style="font-size:0.69rem;color:#94a3b8;">Kolonia sama zarządza rozwojem (z buforem skarbca).</div></div>
          ${mkSwitch('autoPlay', settings.autoPlay)}
        </div>
        <div class="kol-auto-sub" data-auto-sub="1" style="display:${settings.autoPlay ? 'flex' : 'none'};">
          <div class="kol-row"><span>Auto-ulepszanie budynków i domów</span>${mkSwitch('autoUpgradeStructs', settings.autoUpgradeStructs)}</div>
          <div class="kol-row"><span>Auto-rekrutacja cywilów i kontry na falę</span>${mkSwitch('autoRecruit', settings.autoRecruit)}</div>
          <div class="kol-row"><span>Auto-awansowanie Weteranów i wojska</span>${mkSwitch('autoUpgradeUnits', settings.autoUpgradeUnits)}</div>
          <div class="kol-row"><span>Auto-naprawa murów po fali</span>${mkSwitch('autoRepair', settings.autoRepair)}</div>
        </div>
        <div class="kol-sec-label">Audio, Kamera i Interfejs</div>
        <div class="kol-row">
          <span>Głośność <strong data-set-vol-lbl style="color:var(--kol-gold-hi);">${volPct}%</strong></span>
          <input type="range" class="kol-range" data-set-input="masterVolume" min="0" max="100" step="5" value="${volPct}" />
        </div>
        <div class="kol-row">
          <span>Muzyka (50 utworów: 25 pokój / 25 bitwa)</span>
          ${mkSwitch('musicEnabled', settings.musicEnabled)}
        </div>
        <div class="kol-row">
          <span>Prędkość kamery <strong data-set-cam-lbl style="color:var(--kol-gold-hi);">${settings.cameraSpeed.toFixed(1)}x</strong></span>
          <input type="range" class="kol-range" data-set-input="cameraSpeed" min="0.5" max="2.0" step="0.1" value="${settings.cameraSpeed}" />
        </div>
        <div class="kol-row">
          <span>Minimapa taktyczna (kliknij/przeciągnij, by skoczyć)</span>
          ${mkSwitch('showMinimap', settings.showMinimap)}
        </div>
        <div class="kol-row">
          <span>Oświetlenie 2D (wyłączane na Słabej)</span>
          ${mkSwitch('showLighting', settings.showLighting)}
        </div>
        <div class="kol-row">
          <span>Pływające liczby obrażeń, kopuł i wydobycia</span>
          ${mkSwitch('showDamageNumbers', settings.showDamageNumbers)}
        </div>
        <div class="kol-row">
          <span>Cele startowe w rogu ekranu</span>
          ${mkSwitch('showTutorialHints', settings.showTutorialHints)}
        </div>
      `;
    }

    function bindSettingsInputs(rootEl) {
      rootEl.querySelectorAll('[data-set-quality]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const q = btn.dataset.setQuality;
          settings = sil.saveSettings({ graphicsQuality: q });
          applyGraphicsQuality(q, false);
          playSfx('playClick');
          rootEl.querySelectorAll('[data-set-quality]').forEach((b) => b.classList.toggle('is-active', b.dataset.setQuality === q));
          const spec = getQualitySpec(q);
          const descEl = rootEl.querySelector('[data-qual-desc]');
          const lblEl = rootEl.querySelector('[data-qual-lbl]');
          if (descEl) descEl.textContent = spec.desc;
          if (lblEl) { lblEl.textContent = spec.label; lblEl.style.color = q === 'ultra' ? '#7dd3fc' : 'var(--kol-gold-hi)'; }
        });
      });
      const volSlider = rootEl.querySelector('[data-set-input="masterVolume"]');
      if (volSlider) {
        volSlider.addEventListener('input', (e) => {
          const pct = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
          const val = pct / 100;
          settings = sil.saveSettings({ masterVolume: val });
          applyMasterAudio(val, undefined);
          const lbl = rootEl.querySelector('[data-set-vol-lbl]');
          if (lbl) lbl.textContent = `${pct}%`;
          playSfx('playSliderTick', val);
        });
      }
      const camSlider = rootEl.querySelector('[data-set-input="cameraSpeed"]');
      if (camSlider) {
        camSlider.addEventListener('input', (e) => {
          settings = sil.saveSettings({ cameraSpeed: Number(e.target.value) });
          const lbl = rootEl.querySelector('[data-set-cam-lbl]');
          if (lbl) lbl.textContent = `${settings.cameraSpeed.toFixed(1)}x`;
        });
      }
      rootEl.querySelectorAll('[data-set-chk]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const key = chk.dataset.setChk;
          settings = sil.saveSettings({ [key]: chk.checked });
          if (key === 'musicEnabled') applyMasterAudio(undefined, chk.checked);
          if (key === 'autoPlay') {
            const sub = rootEl.querySelector('[data-auto-sub]');
            if (sub) sub.style.display = chk.checked ? 'flex' : 'none';
          }
          if (session && typeof sil.syncSessionSettings === 'function') sil.syncSessionSettings(session, settings);
          playSfx('playToggle', chk.checked);
          if (screen === 'play') {
            updateGuideVisibility();
            if (minimapBoxEl) minimapBoxEl.style.display = settings.showMinimap ? 'flex' : 'none';
            updateTopBarValues();
          }
        });
      });
    }

    function buildChronicleCardHtml() {
      const ch = (dlc && typeof dlc.getMenuChronicleSummary === 'function')
        ? dlc.getMenuChronicleSummary()
        : {
            rankName: 'Brąz I', rankIndex: 0, totalRanks: 28, rankColor: '#d98a4e',
            totalPr: 0, progressPct: 0, neededPR: 0, nextRankName: null,
            bestWave: 0, finalWave: sil.FINAL_WAVE, bestScore: 0, totalKills: 0,
            victoriesCount: 0, unlockedDlcCount: 0, totalDlcCount: 5
          };

      return `
        <aside class="kol-chronicle-card" aria-label="Kronika Królestwa">
          <div class="kol-chron-head">
            <span class="kol-chron-title">${gfx.renderIconSvg('trophy', 14)} Kronika Królestwa</span>
            <span style="font-size:0.65rem;color:#94a3b8;font-weight:700;">DLC ${ch.unlockedDlcCount}/${ch.totalDlcCount}</span>
          </div>
          <div class="kol-chron-rank">
            <div class="kol-chron-rank-top">
              <span style="color:${esc(ch.rankColor)};">${esc(ch.rankName)} <small style="color:#94a3b8;">#${ch.rankIndex + 1}/${ch.totalRanks}</small></span>
              <span style="color:#fde68a;font-variant-numeric:tabular-nums;">${ch.totalPr.toLocaleString('pl-PL')} PR</span>
            </div>
            <div class="kol-chron-bar"><div style="width:${ch.progressPct}%;"></div></div>
            <span style="font-size:0.63rem;color:#94a3b8;">${ch.nextRankName ? `Do ${esc(ch.nextRankName)}: ${ch.neededPR} PR` : 'Maksymalna ranga konsoli'}</span>
          </div>
          <div class="kol-chron-grid">
            <div class="kol-chron-stat"><span>Najlepsza fala</span><strong>${ch.bestWave}/${ch.finalWave}</strong></div>
            <div class="kol-chron-stat"><span>Rekord pkt</span><strong>${ch.bestScore.toLocaleString('pl-PL')}</strong></div>
            <div class="kol-chron-stat"><span>Pokonani</span><strong>${ch.totalKills.toLocaleString('pl-PL')}</strong></div>
            <div class="kol-chron-stat"><span>Triufmy</span><strong>${ch.victoriesCount}</strong></div>
          </div>
        </aside>
      `;
    }

    function buildDrawerHtml() {
      if (!activeDrawer) return '';
      if (activeDrawer === 'generator') {
        const sizeCards = sil.WORLD_SIZES.map((sz) => `<button type="button" class="kol-opt-card ${genConfig.mapSize === sz.id ? 'is-selected' : ''}" data-gen-size="${esc(sz.id)}"><strong>${esc(sz.label)}</strong><span>${sz.width}×${sz.height}</span></button>`).join('');
        const presetCards = sil.WORLD_PRESETS.map((p) => `<button type="button" class="kol-opt-card ${genConfig.presetId === p.id ? 'is-selected' : ''}" data-gen-preset="${esc(p.id)}"><strong>${esc(p.name)}</strong><span>${esc(p.desc)}</span></button>`).join('');
        const diffCards = Object.values(sil.DIFFICULTIES).map((d) => `<button type="button" class="kol-opt-card ${genConfig.difficulty === d.id ? 'is-selected' : ''}" data-gen-diff="${esc(d.id)}"><strong>${esc(d.label)}</strong><span>${esc(d.desc)}</span></button>`).join('');
        const tempoBtns = ['slow', 'normal', 'fast'].map((t) => `<button type="button" class="kol-btn kol-btn-sm ${genConfig.waveTempo === t ? 'kol-btn-gold' : ''}" data-gen-tempo="${t}">${t === 'slow' ? 'Spokojne' : (t === 'fast' ? 'Szybkie' : 'Normalne')}</button>`).join('');
        return `
          <section class="kol-drawer">
            <div class="kol-drawer-head"><h3 class="kol-drawer-title">Nowa kampania (${sil.FINAL_WAVE} fal)</h3><button type="button" class="kol-x-btn" data-menu-act="close-drawer">×</button></div>
            <div class="kol-drawer-body">
              <div class="kol-sec-label">Rozmiar i Seed</div>
              <div class="kol-size-grid">${sizeCards}</div>
              <div class="kol-row"><span>Seed świata</span><div style="display:flex;gap:6px;"><input type="text" class="kol-input" id="kolGenSeed" value="${esc(genConfig.seed)}" maxlength="28" /><button type="button" class="kol-btn kol-btn-sm" data-menu-act="rand-seed">Losuj</button></div></div>
              <div class="kol-sec-label">Teren</div><div class="kol-preset-grid">${presetCards}</div>
              <div class="kol-sec-label">Trudność</div><div class="kol-diff-grid">${diffCards}</div>
              <div class="kol-row"><span>Rzeki i fosy</span><label class="kol-switch"><input type="checkbox" id="kolGenWater" ${genConfig.waterEnabled ? 'checked' : ''} /><span class="kol-switch-track"></span></label></div>
              <div class="kol-row"><span>Mgła podziemi</span><label class="kol-switch"><input type="checkbox" id="kolGenFog" ${genConfig.undergroundFog ? 'checked' : ''} /><span class="kol-switch-track"></span></label></div>
              <div class="kol-row"><span>Tempo fal</span><div style="display:flex;gap:5px;">${tempoBtns}</div></div>
            </div>
            <div class="kol-drawer-foot"><button type="button" class="kol-btn" data-menu-act="close-drawer">Anuluj</button><button type="button" class="kol-btn kol-btn-gold" data-menu-act="start-new">${gfx.renderIconSvg('crown', 15)} Rozpocznij</button></div>
          </section>
        `;
      }
      if (activeDrawer === 'settings') {
        return `
          <section class="kol-drawer">
            <div class="kol-drawer-head"><h3 class="kol-drawer-title">Ustawienia i Autonomia</h3><button type="button" class="kol-x-btn" data-menu-act="close-drawer">×</button></div>
            <div class="kol-drawer-body">
              ${buildSettingsRowsHtml()}
              <div class="kol-sec-label">Skróty klawiszowe v10.2</div>
              <div class="kol-row" style="flex-direction:column;align-items:flex-start;gap:4px;font-size:0.74rem;color:#cbd5e1;">
                <span><strong>1–4:</strong> tryby (Buduj, Teren, Armia, Rozbierz) · <strong>R:</strong> obrót budowli</span>
                <span><strong>Q / E / F:</strong> 3 Zdolności Króla podczas fali · <strong>G / Shift+G:</strong> zbiórka armii / Auto AI</span>
                <span><strong>H:</strong> Zamek · <strong>B:</strong> Front · <strong>Tab:</strong> zagrożenie · <strong>M / N:</strong> muzyka · <strong>- / =:</strong> 1×–3× · <strong>Esc:</strong> anuluj/pauza</span>
              </div>
            </div>
            <div class="kol-drawer-foot"><span style="font-size:0.72rem;color:#94a3b8;">Zapisuje się automatycznie.</span><button type="button" class="kol-btn" data-menu-act="close-drawer">Gotowe</button></div>
          </section>
        `;
      }
      if (activeDrawer === 'dlc') {
        const ov = dlc ? dlc.getDlcOverview() : { rankLabel: 'Brąz I', antiExploitNote: '', items: [] };
        const rows = ov.items.map((it) => `<div class="kol-dlc-row ${it.unlocked ? 'is-unlocked' : ''}"><div>${it.svgHtml || ''}</div><div style="display:flex;flex-direction:column;gap:2px;"><strong style="font-size:0.81rem;">${esc(it.title)}</strong><span style="font-size:0.72rem;color:#cbd5e1;">${esc(it.desc)}</span><span style="font-size:0.70rem;color:${it.unlocked ? '#34d399' : '#fbbf24'};">${esc(it.progressText)}</span></div></div>`).join('');
        return `
          <section class="kol-drawer">
            <div class="kol-drawer-head"><h3 class="kol-drawer-title">Dodatki DLC i Ranga</h3><button type="button" class="kol-x-btn" data-menu-act="close-drawer">×</button></div>
            <div class="kol-drawer-body"><div class="kol-row" style="flex-direction:column;align-items:flex-start;"><strong>${esc(ov.rankLabel)}</strong><span style="font-size:0.72rem;color:#94a3b8;">${esc(ov.antiExploitNote)}</span></div><div class="kol-dlc-list">${rows}</div></div>
            <div class="kol-drawer-foot"><button type="button" class="kol-btn" data-menu-act="close-drawer">Zamknij</button></div>
          </section>
        `;
      }
      return '';
    }

    function updateMenuStageDom() {
      if (!menuStageEl) return;
      const auto = sil.getAutosaveSummary();
      const continueBtn = auto ? `<button type="button" class="kol-vitem is-primary" data-menu-act="continue"><div><span class="kol-vitem-label">Kontynuuj</span><span class="kol-vitem-sub">Fala ${auto.wave}/${sil.FINAL_WAVE} · Seed: ${esc(auto.seed)}</span></div></button>` : '';
      const qSpec = getQualitySpec(settings.graphicsQuality);
      const rightPanel = activeDrawer ? buildDrawerHtml() : buildChronicleCardHtml();

      menuStageEl.innerHTML = `
        <div class="kol-title-left">
          <div class="kol-brand-block">
            <span class="kol-brand-kicker">MECEPY GRY · STRATEGIA 2D v10.2</span>
            <div class="kol-brand-row">${renderTitleCrestSvg()}<div><span class="kol-logo-pre">Średniowieczna</span><h1 class="kol-logo-main">Kolonia Króla</h1></div></div>
            <div class="kol-ornament-line"></div>
          </div>
          <nav class="kol-vmenu">
            ${continueBtn}
            <button type="button" class="kol-vitem ${!auto && !activeDrawer ? 'is-primary' : ''} ${activeDrawer === 'generator' ? 'is-active' : ''}" data-open-drawer="generator"><div><span class="kol-vitem-label">Nowa kampania</span><span class="kol-vitem-sub">Zapadnie, skoki, Zdolności Króla, Fala 30</span></div></button>
            <button type="button" class="kol-vitem" data-menu-act="import"><div><span class="kol-vitem-label">Wczytaj zapis</span><span class="kol-vitem-sub">Importuj plik .json</span></div></button>
            <button type="button" class="kol-vitem ${activeDrawer === 'dlc' ? 'is-active' : ''}" data-open-drawer="dlc"><div><span class="kol-vitem-label">Dodatki i Ranga</span><span class="kol-vitem-sub">Postęp PR i 5 pakietów DLC</span></div></button>
            <button type="button" class="kol-vitem ${activeDrawer === 'settings' ? 'is-active' : ''}" data-open-drawer="settings"><div><span class="kol-vitem-label">Ustawienia i Autopilot</span><span class="kol-vitem-sub">Grafika (${esc(qSpec.label)}) · Auto: ${settings.autoPlay ? 'WŁ' : 'WYŁ'}</span></div></button>
          </nav>
          <div class="kol-title-foot"><span>Silnik <strong>GameEngine v2.0</strong> · 21 budowli · 19 klas · 47 wrogów</span><span>Wersja 10.2 Forged GUI · Kronika · Autopilot · 50 utworów</span></div>
        </div>
        ${rightPanel}
      `;
      const seedInput = menuStageEl.querySelector('#kolGenSeed');
      if (seedInput) seedInput.addEventListener('input', (e) => { genConfig.seed = e.target.value; });
      const waterChk = menuStageEl.querySelector('#kolGenWater');
      if (waterChk) waterChk.addEventListener('change', (e) => { genConfig.waterEnabled = e.target.checked; });
      const fogChk = menuStageEl.querySelector('#kolGenFog');
      if (fogChk) fogChk.addEventListener('change', (e) => { genConfig.undergroundFog = e.target.checked; });
      bindSettingsInputs(menuStageEl);
    }

    function openMainMenu(initialDrawer = null) {
      teardownGameplay(); teardownMenu();
      screen = 'menu'; activeDrawer = initialDrawer;
      music.setMode('peace'); music.setIntensity(0); music.setPaused(false);
      shell.innerHTML = ''; shell.appendChild(fileInput);
      const bgHost = document.createElement('div'); bgHost.className = 'kol-bg-host'; shell.appendChild(bgHost);
      const vig = document.createElement('div'); vig.className = 'kol-menu-vignette'; shell.appendChild(vig);
      menuStageEl = document.createElement('div'); menuStageEl.className = 'kol-title-stage'; shell.appendChild(menuStageEl);
      menuBackdrop = createMenuBackdrop(bgHost, ctx, gfx);
      updateMenuStageDom();
      menuStageEl.addEventListener('click', (e) => {
        const drwBtn = e.target.closest('[data-open-drawer]');
        if (drwBtn) { activeDrawer = activeDrawer === drwBtn.dataset.openDrawer ? null : drwBtn.dataset.openDrawer; playSfx('playTabSwitch'); updateMenuStageDom(); return; }
        const sizeBtn = e.target.closest('[data-gen-size]');
        if (sizeBtn) { genConfig.mapSize = sizeBtn.dataset.genSize; updateMenuStageDom(); return; }
        const presetBtn = e.target.closest('[data-gen-preset]');
        if (presetBtn) { genConfig.presetId = presetBtn.dataset.genPreset; updateMenuStageDom(); return; }
        const diffBtn = e.target.closest('[data-gen-diff]');
        if (diffBtn) { genConfig.difficulty = diffBtn.dataset.genDiff; updateMenuStageDom(); return; }
        const tempoBtn = e.target.closest('[data-gen-tempo]');
        if (tempoBtn) { genConfig.waveTempo = tempoBtn.dataset.genTempo; updateMenuStageDom(); return; }
        const actBtn = e.target.closest('[data-menu-act]');
        if (!actBtn) return;
        const act = actBtn.dataset.menuAct;
        if (act === 'close-drawer') { activeDrawer = null; updateMenuStageDom(); }
        else if (act === 'rand-seed') { genConfig.seed = sil.randomSeedText(); const inp = menuStageEl.querySelector('#kolGenSeed'); if (inp) inp.value = genConfig.seed; }
        else if (act === 'start-new') { const inp = menuStageEl.querySelector('#kolGenSeed'); if (inp) genConfig.seed = inp.value.trim() || sil.randomSeedText(); startGameplay(sil.createSession(genConfig)); }
        else if (act === 'continue') { const r = sil.loadAutosave(); if (r.ok && r.session) startGameplay(r.session); else ctx.toast(r.reason, 'warn'); }
        else if (act === 'import') fileInput.click();
      });
    }

    // =======================================================================
    // 7. NAKŁADKI TAKTYCZNE NA CANVASIE (ZASIĘGI WIEŻ, AURY I FLAGA ZBIÓRKI)
    // =======================================================================
    function drawTacticalOverlays() {
      if (!canvasApi || !session || !camera) return;
      const c = canvasApi.ctx;
      const world = session.world;
      const isPrep = session.defense.phase === 'prep';
      const isVic = isVictoryPhase(session.defense.phase);

      c.save();
      camera.apply(c);

      const drawRangeCircle = (cx, cy, radiusTiles, strokeCol, fillCol) => {
        if (!radiusTiles || radiusTiles <= 0) return;
        const rPx = radiusTiles * ts;
        c.save();
        c.fillStyle = fillCol;
        c.strokeStyle = strokeCol;
        c.lineWidth = 1.6;
        c.setLineDash([7, 5]);
        c.beginPath();
        c.arc(cx, cy, rPx, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.restore();
      };

      if (isPrep && !isVic && pointer.inside && session.tool === 'build' && session.selectedBlockDef && !rallyMode && !session.commandingMoveUnitId) {
        const bDef = session.selectedBlockDef;
        const gx = Math.floor(pointer.worldX);
        const gy = Math.floor(pointer.worldY);
        const cx = (gx + bDef.w * 0.5) * ts;
        const cy = (gy - bDef.h * 0.5 + 0.5) * ts;
        if (bDef.isTower && bDef.range) {
          const col = bDef.isArcane ? 'rgba(232,121,249,0.75)' : (bDef.isBallista ? 'rgba(56,189,248,0.75)' : 'rgba(251,191,36,0.70)');
          const fill = bDef.isArcane ? 'rgba(232,121,249,0.08)' : (bDef.isBallista ? 'rgba(56,189,248,0.08)' : 'rgba(251,191,36,0.07)');
          drawRangeCircle(cx, cy, bDef.range, col, fill);
        } else if (bDef.id === 'barracks') {
          drawRangeCircle(cx, cy, 5.0, 'rgba(52,211,153,0.7)', 'rgba(52,211,153,0.08)');
        } else if (bDef.lightRadius) {
          drawRangeCircle(cx, cy, bDef.lightRadius, 'rgba(253,224,71,0.5)', 'rgba(253,224,71,0.05)');
        }
      }

      if (session.selectedStructId) {
        const st = world.structures.get(session.selectedStructId);
        const bDef = st ? sil.BLOCK_MAP.get(st.defId) : null;
        if (st && bDef && !st.underConstruction) {
          const lvl = st.level || 1;
          const cx = (st.x + st.w * 0.5) * ts;
          const cy = (st.y - st.h * 0.5 + 0.5) * ts;
          if (bDef.isTower && bDef.range) {
            const effR = bDef.range + (lvl - 1) * (bDef.isBallista ? 1.8 : 1.5);
            const col = bDef.isArcane ? 'rgba(232,121,249,0.75)' : (bDef.isBallista ? 'rgba(56,189,248,0.75)' : 'rgba(251,191,36,0.70)');
            const fill = bDef.isArcane ? 'rgba(232,121,249,0.07)' : (bDef.isBallista ? 'rgba(56,189,248,0.07)' : 'rgba(251,191,36,0.06)');
            drawRangeCircle(cx, cy, effR, col, fill);
          } else if (st.defId === 'barracks') {
            drawRangeCircle(cx, cy, lvl >= 4 ? 8.0 : 5.0, 'rgba(52,211,153,0.72)', 'rgba(52,211,153,0.07)');
          }
        }
      }

      if (session.selectedUnitId) {
        const u = session.units.find((x) => x.id === session.selectedUnitId && x.hp > 0);
        if (u) {
          const uDef = sil.UNIT_MAP.get(u.role);
          const uStats = sil.getUnitEffectiveStats(u);
          const cx = (u.x + 0.5) * ts;
          const cy = (u.y + 0.3) * ts;
          if (uDef && uDef.range > 3) {
            const gx = sil.clamp(Math.round(u.x), 0, world.width - 1);
            const elevated = u.y < (world.surfaceY[gx] - 1.8);
            const effR = uStats.range * (elevated ? 1.25 : 1.0);
            drawRangeCircle(cx, cy, effR, 'rgba(56,189,248,0.68)', 'rgba(56,189,248,0.06)');
          } else if (uDef && uDef.auraHeal) {
            drawRangeCircle(cx, cy, 5.0, 'rgba(74,222,128,0.65)', 'rgba(74,222,128,0.06)');
          }
        }
      }

      if (rallyPoint && !isVic) {
        const rx = (rallyPoint.x + 0.5) * ts;
        const ry = (rallyPoint.y + 1) * ts;
        const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 5);
        c.strokeStyle = `rgba(253, 224, 71, ${(0.45 + pulse * 0.45).toFixed(2)})`;
        c.lineWidth = 1.8;
        c.beginPath();
        c.ellipse(rx, ry - 2, 16 + pulse * 6, 5 + pulse * 2, 0, 0, Math.PI * 2);
        c.stroke();

        c.strokeStyle = '#fef08a';
        c.lineWidth = 2.4;
        c.beginPath(); c.moveTo(rx, ry); c.lineTo(rx, ry - 30); c.stroke();
        c.fillStyle = '#eab308';
        c.beginPath();
        c.moveTo(rx, ry - 30);
        c.lineTo(rx + 18, ry - 24 + Math.sin(elapsedTime * 6) * 2);
        c.lineTo(rx, ry - 18);
        c.closePath();
        c.fill();
      }

      if (rallyMode && pointer.inside) {
        const gx = Math.floor(pointer.worldX);
        const gy = Math.floor(pointer.worldY);
        c.strokeStyle = '#fde047';
        c.fillStyle = 'rgba(250, 204, 21, 0.24)';
        c.lineWidth = 2;
        c.fillRect(gx * ts + 2, gy * ts + 2, ts - 4, ts - 4);
        c.strokeRect(gx * ts + 2, gy * ts + 2, ts - 4, ts - 4);
      }

      camera.reset(c);
      c.restore();
    }

    // =======================================================================
    // 8. 3-ZAKŁADKOWY INSPEKTOR HD, 3 WYSPY HUD I KONTEKSTOWY DOCK
    // =======================================================================
    function statBarHtml(label, valText, pct, color, liveKey = '') {
      return `<div class="kol-sbar"><div class="kol-sbar-top"><span>${esc(label)}</span><strong${liveKey ? ` data-insp-v="${liveKey}"` : ''}>${esc(valText)}</strong></div><div class="kol-sbar-track"><div class="kol-sbar-fill"${liveKey ? ` data-insp-f="${liveKey}"` : ''} style="width:${pct}%;background:${color};"></div></div></div>`;
    }

    function renderTasksListInner(tasks) {
      if (!Array.isArray(tasks) || tasks.length === 0) return '';
      return tasks.map((t) => `<li class="kol-task-item ${t.status === 'active' ? 'is-active' : 'is-standby'}"><span class="kol-task-dot"></span><span>${esc(t.label)}</span></li>`).join('');
    }

    function clearSelection() {
      if (!session) return;
      session.selectedUnitId = null; session.selectedEnemyId = null; session.selectedStructId = null;
      session.commandingMoveUnitId = null; rallyMode = false;
      syncInspector(true);
    }

    function syncCmdBanner() {
      if (!cmdBannerEl || !session) return;
      if (rallyMode) {
        cmdBannerEl.textContent = 'Zbiórka całej armii: kliknij cel na mapie (Shift+G = Auto AI, Esc/PPM anuluje)';
        cmdBannerEl.style.display = 'block';
      } else if (session.commandingMoveUnitId) {
        cmdBannerEl.textContent = 'Kliknij miejsce na mapie, dokąd ma pójść postać (Esc lub PPM anuluje)';
        cmdBannerEl.style.display = 'block';
      } else {
        cmdBannerEl.style.display = 'none';
      }
    }

    function syncInspector(forceFull = false) {
      if (!inspectorEl || !session) return;
      syncCmdBanner();

      const isWave = session.defense.phase === 'active';
      const u = session.selectedUnitId ? session.units.find((x) => x.id === session.selectedUnitId && x.hp > 0) : null;
      const e = (!u && session.selectedEnemyId) ? session.defense.enemies.find((x) => x.id === session.selectedEnemyId && x.hp > 0) : null;
      const st = (!u && !e && session.selectedStructId) ? session.world.structures.get(session.selectedStructId) : null;
      const stDef = st ? sil.BLOCK_MAP.get(st.defId) : null;

      if (!u && !e && !st) {
        session.selectedUnitId = null; session.selectedEnemyId = null; session.selectedStructId = null; session.commandingMoveUnitId = null;
        inspRenderKey = ''; lastTasksFingerprint = '';
        inspectorEl.style.display = 'none'; inspectorEl.classList.remove('is-enemy');
        return;
      }

      inspectorEl.style.display = 'flex';
      inspectorEl.classList.toggle('is-enemy', Boolean(e || (stDef && stDef.isEnemyStruct)));

      const tabsHtml = (u || (st && stDef && !stDef.isEnemyStruct)) ? `
        <div class="kol-insp-tabs">
          <button type="button" class="kol-insp-tab ${inspectorTab === 'actions' ? 'is-active' : ''}" data-insp-tab="actions">Akcje</button>
          <button type="button" class="kol-insp-tab ${inspectorTab === 'skins' ? 'is-active' : ''}" data-insp-tab="skins">${u ? 'Wygląd' : 'Ulepszenia'}</button>
          <button type="button" class="kol-insp-tab ${inspectorTab === 'info' ? 'is-active' : ''}" data-insp-tab="info">AI / Info</button>
        </div>
      ` : '';

      if (e) {
        const def = sil.ENEMY_MAP.get(e.kind) || sil.ENEMY_CATALOG[0];
        const tier = e.tier || 1;
        const tierName = (sil.ENEMY_TIERS[tier - 1] && sil.ENEMY_TIERS[tier - 1].name) || '';
        const key = `e_${e.id}_${e.kind}_T${tier}`;
        if (forceFull || key !== inspRenderKey) {
          inspRenderKey = key;
          inspectorEl.innerHTML = `
            <div class="kol-insp-head">
              <div class="kol-insp-portrait"><img src="${gfx.getEnemyPortrait(e.kind, tier)}" alt="" /></div>
              <div class="kol-insp-title-box">
                <span class="kol-insp-badge">${esc(def.categoryLabel)}</span>${tier >= 2 ? `<span class="kol-tier-badge">T${tier} ${esc(tierName)}</span>` : ''}
                <h4 class="kol-insp-name">${esc(def.name)}</h4>
                <div class="kol-insp-sub" style="color:#fca5a5;">Nagroda: +${e.reward} Zł. · Zasięg ${e.range} · Ruch ${e.speed}</div>
              </div>
              <button type="button" class="kol-x-btn" data-insp-act="close">×</button>
            </div>
            <div class="kol-stat-bars">
              ${statBarHtml('HP', `${Math.ceil(e.hp)}/${e.maxHp}`, clampPct(e.hp, e.maxHp), '#ef4444', 'hp')}
              ${(e.domeMaxHp || 0) > 0 ? statBarHtml('Kopuła', `${Math.ceil(e.domeHp || 0)}/${e.domeMaxHp}`, clampPct(e.domeHp || 0, e.domeMaxHp), '#38bdf8', 'dome') : ''}
              ${statBarHtml('Atak', `${e.dmg}${e.armorPierce ? ' [Przebicie]' : ''}`, clampPct(e.dmg, 110), '#f97316')}
              ${statBarHtml('Pancerz', `${e.armor} · Strzały -${Math.round((e.arrowResist || 0) * 100)}%`, clampPct(e.armor, 20), '#94a3b8')}
            </div>
            <div class="kol-insp-desc">${esc(def.desc)}</div>
            <div class="kol-insp-tip"><strong>Kontra:</strong> ${esc(def.counterTip)}</div>
            <button type="button" class="kol-btn kol-btn-xs" data-insp-act="focus-enemy">${gfx.renderIconSvg('eye', 13)} Śledź cel</button>
          `;
        } else {
          const hpV = inspectorEl.querySelector('[data-insp-v="hp"]'); const hpF = inspectorEl.querySelector('[data-insp-f="hp"]');
          if (hpV) hpV.textContent = `${Math.ceil(e.hp)}/${e.maxHp}`; if (hpF) hpF.style.width = `${clampPct(e.hp, e.maxHp)}%`;
          if ((e.domeMaxHp || 0) > 0) {
            const dV = inspectorEl.querySelector('[data-insp-v="dome"]'); const dF = inspectorEl.querySelector('[data-insp-f="dome"]');
            if (dV) dV.textContent = `${Math.ceil(e.domeHp || 0)}/${e.domeMaxHp}`; if (dF) dF.style.width = `${clampPct(e.domeHp || 0, e.domeMaxHp)}%`;
          }
        }
        return;
      }

      if (u) {
        const def = sil.UNIT_MAP.get(u.role) || sil.UNITS[0];
        const uStats = sil.getUnitEffectiveStats(u);
        const upgCost = sil.getUnitUpgradeCost(u);
        const curSkin = u.skinId || 'default';
        const isCmdMove = session.commandingMoveUnitId === u.id;
        const isVet = (u.kills || 0) >= (sil.VETERAN_KILL_THRESHOLD || 10);
        const tasks = (u.tasks && u.tasks.length > 0) ? u.tasks : sil.buildUnitTaskQueue(session, u);
        const tasksFp = tasks.map((t) => `${t.status}:${t.label}`).join('|');
        const key = `u_${u.id}_${u.role}_${u.level || 1}_${curSkin}_${u.orderMode}_${inspectorTab}_${isCmdMove ? 1 : 0}_${isWave ? 1 : 0}_${isVet ? 1 : 0}`;

        if (forceFull || key !== inspRenderKey) {
          inspRenderKey = key; lastTasksFingerprint = tasksFp;
          const tags = [];
          if (def.armorPierce) tags.push('Przebicie');
          if (def.splashRadius) tags.push('AOE');
          if (def.antiAirMult > 1) tags.push('P-Lot');
          if (def.domeBreakerMult > 1.5) tags.push('Kopuły');
          const atkTag = tags.length > 0 ? ` [${tags.join('/')}]` : '';

          let tabBody = '';
          if (inspectorTab === 'skins') {
            const roleOptions = sil.UNITS.filter((x) => x.group !== 'merc' && sil.isUnitUnlocked(session, x.id))
              .map((x) => `<option value="${x.id}" ${x.id === u.role ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
            const skinCards = sil.getAvailableSkins().map((sk) => {
              const unl = sil.isSkinUnlocked(session, sk.id);
              const dlcLock = sk.dlcKey && !sil.isDlcUnlocked(session, sk.dlcKey);
              return `<button type="button" class="kol-skin-btn ${curSkin === sk.id ? 'is-active' : ''} ${!unl ? 'is-locked' : ''}" data-pick-skin="${esc(sk.id)}" title="${esc(`${sk.name}: ${sk.desc}`)}" ${!unl ? 'disabled' : ''}><img src="${gfx.getUnitPortrait(u.role, u.level || 1, sk.id)}" alt="" /><span class="kol-skin-lbl">${esc(sk.name.split(' ')[0])}</span>${!unl ? `<span class="kol-skin-lock">${gfx.renderIconSvg('lock', 11)}${dlcLock ? 'DLC' : `F${sk.unlockWave}`}</span>` : ''}</button>`;
            }).join('');
            tabBody = `<div class="kol-skin-grid">${skinCards}</div>${u.contractSec <= 0 ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;"><span style="font-size:0.71rem;color:#94a3b8;">Profesja:</span><select class="kol-select" data-insp-role="1" ${isWave ? 'disabled' : ''}>${roleOptions}</select></div>` : ''}`;
          } else if (inspectorTab === 'info') {
            tabBody = `<ul class="kol-task-list" data-insp-tasks="1">${renderTasksListInner(tasks)}</ul><div class="kol-insp-desc">${esc(def.desc)}</div><div class="kol-insp-tip">${esc(def.tip)}</div>`;
          } else {
            tabBody = `
              <div class="kol-stat-bars">
                ${statBarHtml('HP', `${Math.ceil(u.hp)}/${u.maxHp}`, clampPct(u.hp, u.maxHp), '#22c55e', 'hp')}
                ${statBarHtml('Atak', `${uStats.dmg}${atkTag}`, clampPct(uStats.dmg, 130), '#f97316')}
                ${statBarHtml('Pancerz', `${uStats.armor}`, clampPct(uStats.armor, 26), '#94a3b8')}
                ${statBarHtml('Ruch / Zasięg', `${uStats.speed} · ${uStats.range}`, clampPct(uStats.range, 20), '#38bdf8')}
                ${statBarHtml('Kryt / Wydajność', `${Math.round(uStats.critChance * 100)}% · ${Math.round(uStats.workMult * 100)}%`, clampPct(uStats.workMult * 100, 260), '#fde047')}
              </div>
              <div class="kol-insp-orders">
                <button type="button" class="kol-btn kol-btn-xs ${isCmdMove ? 'kol-btn-gold' : ''}" data-insp-act="cmd-move">${gfx.renderIconSvg('flag', 12)} ${isCmdMove ? 'Kliknij...' : 'Idź tu'}</button>
                <button type="button" class="kol-btn kol-btn-xs ${u.orderMode === 'hold' ? 'is-active' : ''}" data-insp-act="cmd-hold">${gfx.renderIconSvg('anchor', 12)} Broń</button>
                <button type="button" class="kol-btn kol-btn-xs ${u.orderMode === 'retreat' ? 'is-active' : ''}" data-insp-act="cmd-retreat">${gfx.renderIconSvg('home', 12)} Do zamku</button>
                <button type="button" class="kol-btn kol-btn-xs ${u.orderMode === 'auto' ? 'is-active' : ''}" data-insp-act="cmd-auto">${gfx.renderIconSvg('auto', 12)} Auto AI</button>
              </div>
              <div class="kol-insp-actions">
                ${upgCost ? `<button type="button" class="kol-btn kol-btn-xs kol-btn-gold" data-insp-act="upgrade-unit" data-insp-upg-btn="1">${gfx.renderIconSvg('upgrade', 12)} Awans Poz. ${(u.level || 1) + 1} (${esc(costInlineText(upgCost))})</button>` : ''}
                <button type="button" class="kol-btn kol-btn-xs" data-insp-act="focus-unit">${gfx.renderIconSvg('eye', 12)} Wyśrodkuj</button>
              </div>
            `;
          }

          inspectorEl.innerHTML = `
            <div class="kol-insp-head">
              <div class="kol-insp-portrait"><img src="${gfx.getUnitPortrait(u.role, u.level || 1, curSkin)}" alt="" /></div>
              <div class="kol-insp-title-box">
                <span class="kol-insp-badge">${esc(def.name)} · P${u.level || 1}</span>${isVet ? `<span class="kol-vet-badge">${gfx.renderIconSvg('star', 10)} Weteran</span>` : ''}
                <h4 class="kol-insp-name">${esc(u.name)}</h4>
                <div class="kol-insp-sub" data-insp-state="1">${esc(u.isJumping ? 'Skacze' : (u.falling ? 'Spada' : (u.stateLabel || 'Gotowy')))} · Zabójstwa: <span data-insp-kills="1">${u.kills || 0}</span></div>
              </div>
              <button type="button" class="kol-x-btn" data-insp-act="close">×</button>
            </div>
            ${tabsHtml}
            ${tabBody}
          `;
        } else {
          const hpV = inspectorEl.querySelector('[data-insp-v="hp"]'); const hpF = inspectorEl.querySelector('[data-insp-f="hp"]');
          const stEl = inspectorEl.querySelector('[data-insp-state]'); const upgBtn = inspectorEl.querySelector('[data-insp-upg-btn]');
          const tasksUl = inspectorEl.querySelector('[data-insp-tasks]');
          const killsEl = inspectorEl.querySelector('[data-insp-kills]');
          if (hpV) hpV.textContent = `${Math.ceil(u.hp)}/${u.maxHp}`; if (hpF) hpF.style.width = `${clampPct(u.hp, u.maxHp)}%`;
          if (stEl) stEl.firstChild && (stEl.firstChild.textContent = `${u.isJumping ? 'Skacze' : (u.falling ? 'Spada' : (u.stateLabel || 'Gotowy'))} · Zabójstwa: `);
          if (killsEl) killsEl.textContent = String(u.kills || 0);
          if (upgBtn && upgCost) upgBtn.disabled = !canAffordQuick(session.resources, upgCost);
          if (tasksUl && tasksFp !== lastTasksFingerprint) { lastTasksFingerprint = tasksFp; tasksUl.innerHTML = renderTasksListInner(tasks); }
        }
        return;
      }

      if (st) {
        const bDef = stDef || { name: st.defId, roleLabel: 'Budowla', desc: '', tip: '', maxLevel: 1 };
        const isSite = Boolean(st.underConstruction);
        const lvl = st.level || 1;
        const upgCost = sil.getStructureUpgradeCost(st);
        const repCost = getSingleStructureRepairCost(st);
        const nextPerk = sil.getStructureNextPerk(st);
        const chainInfo = (!isSite && !isWave && typeof sil.getWallChainUpgradeInfo === 'function')
          ? sil.getWallChainUpgradeInfo(session, st.uid) : null;
        const key = `s_${st.uid}_${isSite ? 'site' : 'done'}_${lvl}_${st.isOpen ? 1 : 0}_${repCost ? 1 : 0}_${chainInfo ? `${chainInfo.affordable}/${chainInfo.totalInChain}` : '0'}_${inspectorTab}_${isWave ? 1 : 0}`;

        if (forceFull || key !== inspRenderKey) {
          inspRenderKey = key;
          let tabBody = '';
          if (isSite) {
            tabBody = `${statBarHtml('Budowa', `${Math.round((st.buildProgress || 0) * 100)}%`, Math.round((st.buildProgress || 0) * 100), '#fbbf24', 'bprog')}${!isWave ? `<button type="button" class="kol-btn kol-btn-xs kol-btn-red" data-insp-act="salvage-struct">Anuluj (100%)</button>` : ''}`;
          } else if (inspectorTab === 'skins') {
            tabBody = `${nextPerk ? `<div class="kol-perk-box"><strong>Poz. ${lvl + 1}:</strong> ${esc(nextPerk)}</div>` : '<div class="kol-insp-desc">Maksymalny poziom.</div>'}${upgCost && !isWave ? `<button type="button" class="kol-btn kol-btn-xs kol-btn-gold" data-insp-act="upgrade-struct" data-insp-upg-btn="1">${gfx.renderIconSvg('upgrade', 12)} Ulepsz (${esc(costInlineText(upgCost))})</button>` : ''}`;
          } else if (inspectorTab === 'info') {
            tabBody = `<div class="kol-insp-desc">${esc(bDef.desc)}</div>${bDef.tip ? `<div class="kol-insp-tip">${esc(bDef.tip)}</div>` : ''}`;
          } else {
            const extraBars = [];
            if (bDef.isTower) {
              const effDmg = Math.round(bDef.damage * (1 + (lvl - 1) * (bDef.isBallista ? 0.30 : 0.28)));
              const effR = (bDef.range + (lvl - 1) * (bDef.isBallista ? 1.8 : 1.5)).toFixed(1);
              extraBars.push(statBarHtml('Obrażenia / Zasięg', `${effDmg} · ${effR}p`, clampPct(effDmg, 180), '#f97316'));
            } else if (bDef.woodPerMin) {
              extraBars.push(statBarHtml('Produkcja drewna', `+${Math.round(bDef.woodPerMin * (1 + (lvl - 1) * 0.56))}/min`, clampPct(lvl, 7), '#d97706'));
            } else if (bDef.foodPerMin) {
              extraBars.push(statBarHtml('Baza żywności', `+${Math.round(bDef.foodPerMin * (1 + (lvl - 1) * 0.48))}/min`, clampPct(lvl, 7), '#4ade80'));
            } else if (bDef.beds) {
              extraBars.push(statBarHtml('Łóżka w chacie', `${bDef.beds + (lvl - 1) * 2}`, clampPct(bDef.beds + (lvl - 1) * 2, 16), '#38bdf8'));
            }
            const effArm = (bDef.armor || 0) + (lvl - 1) * 2;
            extraBars.push(statBarHtml('Pancerz', `${effArm}`, clampPct(effArm, 24), '#94a3b8'));

            tabBody = `
              <div class="kol-stat-bars">
                ${statBarHtml('HP', `${Math.ceil(st.hp)}/${st.maxHp}`, clampPct(st.hp, st.maxHp), '#22c55e', 'hp')}
                ${extraBars.join('')}
              </div>
              ${!bDef.isEnemyStruct && !isWave ? `
                <div class="kol-insp-orders">
                  ${upgCost ? `<button type="button" class="kol-btn kol-btn-xs kol-btn-gold" data-insp-act="upgrade-struct" data-insp-upg-btn="1">Ulepsz P${lvl + 1} (${esc(costInlineText(upgCost))})</button>` : ''}
                  ${repCost ? `<button type="button" class="kol-btn kol-btn-xs kol-btn-green" data-insp-act="repair-one">${gfx.renderIconSvg('wrench', 12)} Napraw (${esc(costInlineText(repCost))})</button>` : ''}
                  ${bDef.isGate ? `<button type="button" class="kol-btn kol-btn-xs" data-insp-act="toggle-gate">${st.isOpen ? 'Zamknij' : 'Otwórz'}</button>` : ''}
                  ${bDef.rotatable ? `<button type="button" class="kol-btn kol-btn-xs" data-insp-act="rotate-struct">Obróć</button>` : ''}
                  <button type="button" class="kol-btn kol-btn-xs kol-btn-red" data-insp-act="salvage-struct">Rozbierz</button>
                </div>
                ${chainInfo && chainInfo.affordable > 0 ? `<button type="button" class="kol-btn kol-btn-xs" data-insp-act="upgrade-chain">${gfx.renderIconSvg('layers', 12)} Ulepsz sąsiednie mury (${chainInfo.affordable}/${chainInfo.totalInChain} · ${esc(costInlineText(chainInfo.totalCost))})</button>` : ''}
              ` : ''}
            `;
          }
          inspectorEl.innerHTML = `
            <div class="kol-insp-head">
              <div class="kol-insp-portrait"><img src="${gfx.getStructureThumbnail(st.defId, st.w, st.h, st.dir, lvl)}" alt="" /></div>
              <div class="kol-insp-title-box"><span class="kol-insp-badge">${isSite ? 'PLAC BUDOWY' : `POZ. ${lvl}`}</span><h4 class="kol-insp-name">${esc(bDef.name)}</h4></div>
              <button type="button" class="kol-x-btn" data-insp-act="close">×</button>
            </div>
            ${tabsHtml}
            ${tabBody}
          `;
        } else {
          const hpV = inspectorEl.querySelector('[data-insp-v="hp"]'); const hpF = inspectorEl.querySelector('[data-insp-f="hp"]');
          if (hpV) hpV.textContent = `${Math.ceil(st.hp)}/${st.maxHp}`; if (hpF) hpF.style.width = `${clampPct(st.hp, st.maxHp)}%`;
          const pV = inspectorEl.querySelector('[data-insp-v="bprog"]'); const pF = inspectorEl.querySelector('[data-insp-f="bprog"]');
          const pct = Math.round((st.buildProgress || 0) * 100);
          if (pV) pV.textContent = `${pct}%`; if (pF) pF.style.width = `${pct}%`;
        }
      }
    }

    function updateTopBarValues() {
      if (!hudIslandsEl || !session) return;
      const res = session.resources; const rates = session.ratesPerMin; const def = session.defense;
      const ph = def.phase;
      const isWave = ph === 'active'; const isVic = isVictoryPhase(ph);
      const maxW = def.finalWave || sil.FINAL_WAVE;
      const prosp = typeof sil.getProsperityState === 'function' ? sil.getProsperityState(session) : { state: 'normal', label: '' };

      const setV = (k, val) => { const el = hudIslandsEl.querySelector(`[data-v="${k}"]`); if (el) el.textContent = String(val); };
      setV('gold', Math.floor(res.gold)); setV('wood', Math.floor(res.wood)); setV('stone', Math.floor(res.stone)); setV('iron', Math.floor(res.iron)); setV('food', Math.floor(res.food));

      const setRate = (k, base, rate) => {
        const el = hudIslandsEl.querySelector(`[data-wrap="${k}"]`);
        const rEl = hudIslandsEl.querySelector(`[data-r="${k}"]`);
        const r = Math.round(rate || 0);
        if (el) el.title = `${base} (${r >= 0 ? '+' : ''}${r}/min)${k === 'food' && prosp.label ? ` · ${prosp.label}` : ''}`;
        if (rEl) {
          rEl.textContent = `${r >= 0 ? '+' : ''}${r}/m`;
          rEl.classList.toggle('is-neg', r < 0);
          rEl.classList.toggle('is-zero', r === 0);
        }
      };
      setRate('gold', 'Złoto', rates.gold);
      setRate('wood', 'Drewno', rates.wood);
      setRate('stone', 'Kamień', rates.stone);
      setRate('iron', 'Żelazo', rates.iron);
      setRate('food', 'Żywność', rates.food);

      const foodWrap = hudIslandsEl.querySelector('[data-wrap="food"]');
      if (foodWrap) {
        foodWrap.classList.toggle('is-low', res.food < 20);
        foodWrap.classList.toggle('is-prosper', res.food >= 120);
      }

      const pop = session.units.filter((u) => u.hp > 0 && u.contractSec <= 0).length;
      setV('pop', `${pop}/${sil.getBedsCapacity(session)}`);
      setV('throne', `${Math.ceil(def.throne.hp)}`);

      const pill = hudIslandsEl.querySelector('[data-el="wave-pill"]');
      const delayBtn = hudIslandsEl.querySelector('[data-top-act="delay"]');
      const callBtn = hudIslandsEl.querySelector('[data-top-act="call-wave"]');
      const repairBtn = hudIslandsEl.querySelector('[data-top-act="repair-all"]');
      const threatsEl = hudIslandsEl.querySelector('[data-el="threats"]');

      if (pill) {
        pill.classList.toggle('is-active', isWave && !def.isBreatherWave);
        pill.classList.toggle('is-breather', isWave && Boolean(def.isBreatherWave));
        pill.classList.toggle('is-victory', isVic);
      }

      if (isVic) {
        setV('wave', `Finał ${maxW}/${maxW}`);
        if (delayBtn) delayBtn.style.display = 'none'; if (callBtn) callBtn.style.display = 'none'; if (repairBtn) repairBtn.style.display = 'none';
      } else if (isWave) {
        setV('wave', `Fala ${def.waveNumber}/${maxW} · ${def.enemies.length + def.spawnQueue.length}`);
        if (delayBtn) delayBtn.style.display = 'none'; if (callBtn) callBtn.style.display = 'none'; if (repairBtn) repairBtn.style.display = 'none';
      } else {
        setV('wave', `Fala ${def.waveNumber}/${maxW} · ${formatTimer(def.prepRemainingSec)}`);
        if (delayBtn) {
          const cost = 30 + def.waveNumber * 10;
          delayBtn.style.display = '';
          delayBtn.textContent = `+35s · ${cost}z`;
          delayBtn.title = `Opóźnia następną falę o 30–45s za ${cost} złota.`;
          delayBtn.disabled = def.delaysUsed >= def.maxDelaysPerWave || res.gold < cost;
        }
        if (callBtn) callBtn.style.display = '';
        const rep = sil.getRepairAllInfo(session);
        if (repairBtn) {
          repairBtn.style.display = rep.available ? '' : 'none';
          if (rep.available) repairBtn.title = `Napraw wszystkie uszkodzone budowle (${rep.count}) · ${costInlineText(rep.cost)}`;
        }
      }

      if (threatsEl) {
        if (!isWave && !isVic && ai && typeof ai.getNextWavePreview === 'function') {
          const prev = ai.getNextWavePreview(session);
          const tags = prev.tags || [];
          const nextKey = `${def.waveNumber}_${tags.map((t) => t.id).join(',')}`;
          if (nextKey !== lastThreatsKey) {
            lastThreatsKey = nextKey;
            threatsEl.innerHTML = tags.map((t) => `<span class="kol-threat-chip" style="color:${t.color};" data-tip="${esc(t.tip || t.label)}">${esc(t.label)}</span>`).join('');
          }
        } else if (lastThreatsKey !== '') {
          lastThreatsKey = '';
          threatsEl.innerHTML = '';
        }
      }

      hudIslandsEl.querySelectorAll('[data-speed]').forEach((b) => {
        b.classList.toggle('is-active', !session.tacticalPaused && Number(b.dataset.speed) === (session.gameSpeed || 1));
      });
      const pauseBtn = hudIslandsEl.querySelector('[data-top-act="pause"]');
      if (pauseBtn) pauseBtn.classList.toggle('is-active', Boolean(session.tacticalPaused));
      if (pauseOverlayEl) pauseOverlayEl.style.display = session.tacticalPaused ? 'flex' : 'none';

      const autoBtn = hudIslandsEl.querySelector('[data-top-act="toggle-auto"]');
      if (autoBtn) autoBtn.classList.toggle('is-auto-on', Boolean(settings.autoPlay));

      const rallyBtn = hudIslandsEl.querySelector('[data-top-act="rally"]');
      if (rallyBtn) rallyBtn.classList.toggle('is-active', rallyMode || Boolean(rallyPoint));

      if (dlc) {
        const m = dlc.computeKoloniaSessionMetrics(session);
        ctx.setScore(m.rawScore); ctx.setMoves(m.totalBlocksBuilt);
      }
    }

    function updateGuideVisibility() {
      if (!guideEl || !session) return;
      const g = session.guide;
      const allDone = g.steps.builtBlock && g.steps.dugTile && g.steps.startedWave && g.steps.wonWave;
      if (!settings.showTutorialHints || g.dismissed || allDone || isVictoryPhase(session.defense.phase)) { guideEl.style.display = 'none'; return; }
      guideEl.style.display = '';
      guideEl.innerHTML = `<div class="kol-quest-head"><span>Cele</span><button type="button" class="kol-x-btn" data-guide-close="1">×</button></div><ul class="kol-quest-list"><li class="${g.steps.builtBlock ? 'is-done' : ''}">Wyznacz plac budowy</li><li class="${g.steps.dugTile ? 'is-done' : ''}">Zaznacz tunel [2] (PPM odznacza)</li><li class="${g.steps.startedWave ? 'is-done' : ''}">Kliknij Szturm</li><li class="${g.steps.wonWave ? 'is-done' : ''}">Fala ${sil.FINAL_WAVE} i Kontratak</li></ul>`;
      const closeBtn = guideEl.querySelector('[data-guide-close]');
      if (closeBtn) closeBtn.addEventListener('click', () => { session.guide.dismissed = true; updateGuideVisibility(); });
    }

    function renderDock() {
      if (!dockEl || !session) return;
      if (isVictoryPhase(session.defense.phase)) { dockEl.style.display = 'none'; return; }
      dockEl.style.display = '';

      const isWave = session.defense.phase === 'active';
      const tool = session.tool;

      if (isWave) {
        const cds = session.defense.kingPowers || {};
        const powersHtml = sil.KING_POWERS.map((p) => {
          const cd = cds[p.id] || 0;
          const pct = cd > 0 ? Math.min(100, Math.round((cd / p.cooldown) * 100)) : 0;
          const ok = cd <= 0 && canAffordQuick(session.resources, p.cost);
          return `<button type="button" class="kol-power-btn" data-king-power="${p.id}" data-tip="${esc(`${p.name} [${p.key}]: ${p.desc}`)}" ${ok ? '' : 'disabled'}><span class="kol-power-cd" style="width:${pct}%;"></span><span style="position:relative;display:inline-flex;align-items:center;gap:5px;">${gfx.renderIconSvg(p.icon, 14)}<strong>[${p.key}]</strong> ${esc(p.name)}</span><span data-kp-lbl style="position:relative;font-size:0.67rem;color:#fde68a;">${cd > 0 ? `${Math.ceil(cd)}s` : costInlineText(p.cost)}</span></button>`;
        }).join('');
        const mercs = sil.UNITS.filter((u) => u.group === 'merc').map((u) => `<button type="button" class="kol-slot" data-recruit-unit="${u.id}" data-tip="${esc(`${u.name}: ${u.desc}`)}"><div class="kol-slot-thumb"><img src="${gfx.getUnitPortrait(u.id, 1, 'default')}" alt="" /></div><div class="kol-slot-info"><div class="kol-slot-name">${esc(u.name)}</div><div class="kol-slot-cost">${costHtml(u.cost)}</div></div></button>`).join('');
        dockEl.innerHTML = `<div class="kol-powers-row">${powersHtml}</div><div class="kol-cards-row">${mercs}</div>`;
        updateDockAffordability();
        return;
      }

      const queueUsed = sil.getActiveBuildSiteCount(session);
      const queueBadge = queueUsed > 0 ? `<span class="kol-queue-pill">Budowy: ${queueUsed}/${sil.MAX_BUILD_QUEUE}</span>` : '';

      const toolsHtml = `
        <div class="kol-tool-bar">
          <button type="button" class="kol-tool-btn ${tool === 'build' ? 'is-active' : ''}" data-set-tool="build">${gfx.renderIconSvg('build', 13)} Buduj <kbd>1</kbd></button>
          <button type="button" class="kol-tool-btn ${tool === 'dig' || tool === 'terrain' ? 'is-active' : ''}" data-set-tool="terrain">${gfx.renderIconSvg('shovel', 13)} Teren <kbd>2</kbd></button>
          <button type="button" class="kol-tool-btn ${tool === 'units' ? 'is-active' : ''}" data-set-tool="units">${gfx.renderIconSvg('people', 13)} Armia <kbd>3</kbd></button>
          <button type="button" class="kol-tool-btn ${tool === 'salvage' ? 'is-active' : ''}" data-set-tool="salvage">${gfx.renderIconSvg('trash', 13)} Rozbierz <kbd>4</kbd></button>
          ${queueBadge}
        </div>
      `;

      let rightTopHtml = '';
      let contentHtml = '';

      if (tool === 'build') {
        const cats = [{ id: 'obrona', label: 'Obrona' }, { id: 'przejscia', label: 'Mosty' }, { id: 'kolonia', label: 'Kolonia' }, { id: 'dlc', label: 'DLC' }];
        rightTopHtml = `<div class="kol-cat-bar">${cats.map((c) => `<button type="button" class="kol-cat-chip ${session.buildCat === c.id ? 'is-active' : ''}" data-set-cat="${c.id}">${c.label}</button>`).join('')}<button type="button" class="kol-btn kol-btn-xs" data-dock-act="rotate" title="Obrót (R)">${gfx.renderIconSvg('rotate', 12)} R</button></div>`;
        const list = sil.BLOCKS.filter((b) => b.cat === session.buildCat && !b.autoOnly);
        contentHtml = `<div class="kol-cards-row">${list.map((b) => {
          const dlcOk = sil.isDlcUnlocked(session, b.dlcKey);
          const waveOk = session.defense.waveNumber >= (b.unlockWave || 1);
          const unlocked = dlcOk && waveOk;
          const lockTxt = !dlcOk ? 'Wymaga DLC' : `Fala ${b.unlockWave}`;
          return `<button type="button" class="kol-slot ${session.selectedBlockId === b.id ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}" data-pick-block="${b.id}" data-tip="${esc(`${b.name} (${sil.computeBuildTimeSec(b)}s): ${b.desc}`)}" ${!unlocked ? 'disabled' : ''}><div class="kol-slot-thumb"><img src="${gfx.getStructureThumbnail(b.id, b.w, b.h, session.buildDir, 1)}" alt="" />${!unlocked ? `<span class="kol-slot-lock">${gfx.renderIconSvg('lock', 13)}</span>` : ''}</div><div class="kol-slot-info"><div class="kol-slot-name">${esc(b.name)}</div><div class="kol-slot-cost">${unlocked ? costHtml(b.cost) : `<span style="color:#fbbf24;">${lockTxt}</span>`}</div></div></button>`;
        }).join('')}</div>`;
      } else if (tool === 'dig' || tool === 'terrain') {
        const sub = session.terrainSubTool || 'dig';
        rightTopHtml = `<div class="kol-cat-bar"><button type="button" class="kol-cat-chip ${sub === 'dig' ? 'is-active' : ''}" data-set-subtool="dig">Kop (LPM · PPM odznacz)</button><button type="button" class="kol-cat-chip ${sub === 'fill' ? 'is-active' : ''}" data-set-subtool="fill">Zasyp (3 Kam./pole)</button></div>`;
        contentHtml = `<div class="kol-cards-row"><button type="button" class="kol-slot ${sub === 'dig' ? 'is-selected' : ''}" data-set-subtool="dig" data-tip="Zaznaczaj bloki LPM do wykopania (maks. ${sil.MAX_MANUAL_DIG_ORDERS}). Przeciągnij PPM, aby odznaczyć."><div class="kol-slot-thumb">${gfx.renderIconSvg('pickaxe', 18)}</div><div class="kol-slot-info"><div class="kol-slot-name">Wykop tunel</div><div class="kol-slot-cost">LPM / PPM</div></div></button><button type="button" class="kol-slot ${sub === 'fill' ? 'is-selected' : ''}" data-set-subtool="fill" data-tip="Zasypuje wykopane dziury i kratery po podkopywaczach (3 Kamienia za 1 pole)."><div class="kol-slot-thumb">${gfx.renderIconSvg('shovel', 18)}</div><div class="kol-slot-info"><div class="kol-slot-name">Zasyp dziurę</div><div class="kol-slot-cost">${costHtml(sil.FILL_TILE_COST)}</div></div></button></div>`;
      } else if (tool === 'units') {
        contentHtml = `<div class="kol-cards-row">${sil.UNITS.map((u) => {
          const unlocked = sil.isUnitUnlocked(session, u.id);
          const dlcLock = u.dlcKey && !sil.isDlcUnlocked(session, u.dlcKey);
          const lockTxt = dlcLock ? 'Wymaga DLC' : `Fala ${u.unlockWave}`;
          return `<button type="button" class="kol-slot ${!unlocked ? 'is-locked' : ''}" data-recruit-unit="${u.id}" data-tip="${esc(`${u.name}: ${u.desc}`)}" ${!unlocked ? 'disabled' : ''}><div class="kol-slot-thumb"><img src="${gfx.getUnitPortrait(u.id, 1, 'default')}" alt="" />${!unlocked ? `<span class="kol-slot-lock">${gfx.renderIconSvg('lock', 13)}</span>` : ''}</div><div class="kol-slot-info"><div class="kol-slot-name">${esc(u.name)}</div><div class="kol-slot-cost">${unlocked ? costHtml(u.cost) : `<span style="color:#fbbf24;">${lockTxt}</span>`}</div></div></button>`;
        }).join('')}</div>`;
      } else {
        contentHtml = `<div class="kol-cards-row"><div class="kol-slot" style="min-width:280px;cursor:default;"><div class="kol-slot-thumb">${gfx.renderIconSvg('trash', 18)}</div><div class="kol-slot-info"><div class="kol-slot-name">Rozbiórka konstrukcji</div><div class="kol-slot-cost">Plac 100% · Gotowe 65% (z ulepszeniami)</div></div></div></div>`;
      }

      dockEl.innerHTML = `<div class="kol-dock-top">${toolsHtml}${rightTopHtml}</div>${contentHtml}`;
      updateDockAffordability();
    }

    function updateDockAffordability() {
      if (!dockEl || !session) return;
      dockEl.querySelectorAll('[data-pick-block]').forEach((btn) => {
        const def = sil.BLOCK_MAP.get(btn.dataset.pickBlock);
        if (def && sil.isBlockUnlocked(session, def.id)) btn.classList.toggle('is-poor', !canAffordQuick(session.resources, def.cost));
      });
      dockEl.querySelectorAll('[data-recruit-unit]').forEach((btn) => {
        const def = sil.UNIT_MAP.get(btn.dataset.recruitUnit);
        if (def && sil.isUnitUnlocked(session, def.id)) btn.classList.toggle('is-poor', !canAffordQuick(session.resources, def.cost));
      });
      const cds = (session.defense && session.defense.kingPowers) || {};
      dockEl.querySelectorAll('[data-king-power]').forEach((btn) => {
        const p = sil.KING_POWER_MAP.get(btn.dataset.kingPower);
        if (!p) return;
        const cd = cds[p.id] || 0;
        const pct = cd > 0 ? Math.min(100, Math.round((cd / p.cooldown) * 100)) : 0;
        btn.disabled = !(cd <= 0 && canAffordQuick(session.resources, p.cost));
        const cdBar = btn.querySelector('.kol-power-cd');
        if (cdBar) cdBar.style.width = `${pct}%`;
        const lbl = btn.querySelector('[data-kp-lbl]');
        if (lbl) lbl.textContent = cd > 0 ? `${Math.ceil(cd)}s` : costInlineText(p.cost);
      });
    }

    function openInGameModal() {
      if (modalEl) return;
      modalOpen = true;
      modalEl = document.createElement('div');
      modalEl.className = 'kol-modal-bg';
      modalEl.innerHTML = `
        <div class="kol-modal-card">
          <div class="kol-drawer-head"><h3 class="kol-drawer-title">Opcje, Autonomia i Pauza</h3><button type="button" class="kol-x-btn" data-mod-act="close">×</button></div>
          <div class="kol-drawer-body">${buildSettingsRowsHtml()}<div class="kol-row"><span>Utwór: <strong data-mod-track-name="1" style="color:var(--kol-gold-hi);">${esc(music.getCurrentTrackName())}</strong></span><button type="button" class="kol-btn kol-btn-xs" data-mod-act="next-track">${gfx.renderIconSvg('skip', 12)} Następny</button></div></div>
          <div class="kol-drawer-foot" style="flex-wrap:wrap;"><div style="display:flex;gap:6px;"><button type="button" class="kol-btn kol-btn-sm" data-mod-act="export">${gfx.renderIconSvg('save', 13)} Zapisz</button><button type="button" class="kol-btn kol-btn-sm" data-mod-act="import">${gfx.renderIconSvg('upload', 13)} Wczytaj</button><button type="button" class="kol-btn kol-btn-sm kol-btn-red" data-mod-act="main-menu">Menu</button></div><button type="button" class="kol-btn kol-btn-sm kol-btn-gold" data-mod-act="close">Wznów</button></div>
        </div>
      `;
      shell.appendChild(modalEl);
      bindSettingsInputs(modalEl);
      modalEl.addEventListener('click', (e) => {
        if (e.target === modalEl) { closeInGameModal(); return; }
        const btn = e.target.closest('[data-mod-act]');
        if (!btn) return;
        const act = btn.dataset.modAct;
        if (act === 'close') closeInGameModal();
        else if (act === 'next-track') { const name = music.nextTrack(); const lbl = modalEl.querySelector('[data-mod-track-name]'); if (lbl) lbl.textContent = name; ctx.toast(`Muzyka: ${name}`, 'info'); }
        else if (act === 'export') { const r = sil.exportSaveFile(session); ctx.toast(r.ok ? `Zapisano: ${r.filename}` : r.reason, r.ok ? 'ok' : 'error'); }
        else if (act === 'import') { closeInGameModal(); fileInput.click(); }
        else if (act === 'main-menu') { sil.saveAutosave(session); closeInGameModal(); openMainMenu(null); }
      });
    }

    function closeInGameModal() { if (modalEl) { modalEl.remove(); modalEl = null; } modalOpen = false; }

    // =======================================================================
    // 9. URUCHOMIENIE ROZGRYWKI, PĘTLA 1×–3×, MINIMAPA I ZDARZENIA
    // =======================================================================
    function startGameplay(newSession) {
      teardownMenu();
      teardownGameplay();
      screen = 'play';
      session = newSession;
      if (typeof sil.syncSessionSettings === 'function') sil.syncSessionSettings(session, settings);
      inspectorTab = 'actions';
      rallyMode = false;
      rallyPoint = null;
      mobCamAtFront = false;
      lastThreatsKey = '';
      prevWavePhase = session.defense.phase;
      elapsedTime = 0;
      hudAcc = 0;
      inspRenderKey = '';
      lastTasksFingerprint = '';
      lastBridgeToastAt = -99;

      const activeQ = settings.graphicsQuality || 'medium';
      if (typeof gfx.setQuality === 'function') gfx.setQuality(activeQ);

      music.unlock();
      music.setMode(session.defense.phase === 'active' ? 'combat' : 'peace');
      music.setIntensity(0);
      music.setPaused(false);

      shell.innerHTML = '';
      shell.appendChild(fileInput);

      const canvasHost = document.createElement('div');
      canvasHost.className = 'kol-canvas-host';
      shell.appendChild(canvasHost);

      const playVig = document.createElement('div');
      playVig.className = 'kol-play-vignette';
      shell.appendChild(playVig);

      powerFlashEl = document.createElement('div');
      powerFlashEl.className = 'kol-power-flash';
      shell.appendChild(powerFlashEl);

      const rect = shell.getBoundingClientRect();
      const initW = Math.max(480, Math.round(rect.width || 920));
      const initH = Math.max(420, Math.round(rect.height || 620));

      canvasApi = ctx.canvas.create(canvasHost, { width: initW, height: initH, radius: '0px', alpha: false });

      const worldW = session.world.width * ts;
      const worldH = session.world.height * ts;
      camera = ctx.camera.create({
        width: initW,
        height: initH,
        x: Math.max(initW * 0.5, 20 * ts),
        y: (session.world.kingGroundY - 2) * ts,
        zoom: 1.0,
        minZoom: 0.55,
        maxZoom: 1.85,
        bounds: { minX: 0, minY: 0, maxX: worldW, maxY: worldH }
      });

      particles = ctx.particles.create({ max: activeQ === 'ultra' ? 920 : (activeQ === 'low' ? 140 : 560) });
      lighting = activeQ === 'low'
        ? null
        : ctx.lighting.create({ width: initW, height: initH, scale: activeQ === 'ultra' ? 0.85 : 0.5 });

      const handleResize = () => {
        if (!canvasApi || !shell.isConnected) return;
        const r = shell.getBoundingClientRect();
        const w = Math.max(320, Math.round(r.width));
        const h = Math.max(320, Math.round(r.height));
        if (w !== canvasApi.width || h !== canvasApi.height) {
          canvasApi.resize(w, h);
          if (camera) camera.setViewport(w, h);
          if (lighting && typeof lighting.resize === 'function') lighting.resize(w, h);
        }
      };
      if (typeof ResizeObserver === 'function') {
        resizeObs = new ResizeObserver(handleResize);
        resizeObs.observe(shell);
      }

      hudIslandsEl = document.createElement('div');
      hudIslandsEl.className = 'kol-hud-islands';
      hudIslandsEl.innerHTML = `
        <div class="kol-island kol-res-strip" aria-label="Zasoby">
          <span class="kol-res-cell" data-wrap="gold">${gfx.renderIconSvg('gold', 14)}<span class="kol-res-stack"><span data-v="gold">0</span><span class="kol-res-rate" data-r="gold">+0/m</span></span></span>
          <span class="kol-res-cell" data-wrap="wood">${gfx.renderIconSvg('wood', 14)}<span class="kol-res-stack"><span data-v="wood">0</span><span class="kol-res-rate" data-r="wood">+0/m</span></span></span>
          <span class="kol-res-cell" data-wrap="stone">${gfx.renderIconSvg('stone', 14)}<span class="kol-res-stack"><span data-v="stone">0</span><span class="kol-res-rate" data-r="stone">+0/m</span></span></span>
          <span class="kol-res-cell" data-wrap="iron">${gfx.renderIconSvg('iron', 14)}<span class="kol-res-stack"><span data-v="iron">0</span><span class="kol-res-rate" data-r="iron">+0/m</span></span></span>
          <span class="kol-res-cell" data-wrap="food">${gfx.renderIconSvg('food', 14)}<span class="kol-res-stack"><span data-v="food">0</span><span class="kol-res-rate" data-r="food">+0/m</span></span></span>
          <span class="kol-res-cell" title="Mieszkańcy / Łóżka">${gfx.renderIconSvg('people', 14)}<span data-v="pop">0/0</span></span>
          <span class="kol-res-cell" title="Tron Króla">${gfx.renderIconSvg('shield', 14)}<span data-v="throne">1500</span></span>
        </div>

        <div class="kol-island kol-wave-island">
          <div class="kol-wave-main">
            <span class="kol-wave-crest" data-el="wave-pill">${gfx.renderIconSvg('sword', 13)}<span data-v="wave">Fala 1/${sil.FINAL_WAVE}</span></span>
            <div class="kol-speed-seg" title="Prędkość gry (Spacja = Pauza, - / =)">
              <button type="button" class="kol-speed-btn" data-top-act="pause" title="Pauza (Spacja)">${gfx.renderIconSvg('pause', 11)}</button>
              <button type="button" class="kol-speed-btn is-active" data-speed="1">1×</button>
              <button type="button" class="kol-speed-btn" data-speed="2">2×</button>
              <button type="button" class="kol-speed-btn" data-speed="3">3×</button>
            </div>
            <button type="button" class="kol-btn kol-btn-xs" data-top-act="delay" title="Przesuń następną falę">+35s</button>
            <button type="button" class="kol-btn kol-btn-xs kol-btn-red" data-top-act="call-wave">Szturm</button>
            <button type="button" class="kol-btn kol-btn-xs kol-btn-green" data-top-act="repair-all" style="display:none;">${gfx.renderIconSvg('wrench', 12)}</button>
          </div>
          <div class="kol-threat-row" data-el="threats"></div>
        </div>

        <div class="kol-island kol-sys-island">
          <button type="button" class="kol-btn kol-btn-xs ${settings.autoPlay ? 'is-auto-on' : ''}" data-top-act="toggle-auto" title="Autonomia Kolonii (Autopilot)">${gfx.renderIconSvg('bot', 13)}</button>
          <button type="button" class="kol-btn kol-btn-xs" data-top-act="rally" title="Zbiórka całej armii [G] · Shift+G = Auto AI">${gfx.renderIconSvg('flag', 13)}</button>
          <button type="button" class="kol-btn kol-btn-xs kol-mob-cam-btn" data-top-act="mob-cam-toggle" title="Przeskocz Zamek ↔ Front">${gfx.renderIconSvg('eye', 13)}</button>
          <button type="button" class="kol-btn kol-btn-xs ${settings.musicEnabled ? '' : 'is-muted'}" data-top-act="toggle-music" title="Audio [M] · Następny [N]">${gfx.renderIconSvg('music', 14)}</button>
          <button type="button" class="kol-btn kol-btn-xs" data-top-act="open-modal" title="Opcje, Autonomia i zapis (Esc)">${gfx.renderIconSvg('gear', 14)}</button>
        </div>
      `;
      shell.appendChild(hudIslandsEl);

      hudIslandsEl.addEventListener('pointerover', (e) => {
        const chip = e.target.closest('[data-tip]');
        setHoverTip(chip ? chip.dataset.tip : '');
      });
      hudIslandsEl.addEventListener('pointerleave', () => setHoverTip(''));

      cmdBannerEl = document.createElement('div');
      cmdBannerEl.className = 'kol-cmd-banner';
      shell.appendChild(cmdBannerEl);

      guideEl = document.createElement('aside');
      guideEl.className = 'kol-quest-box';
      shell.appendChild(guideEl);

      inspectorEl = document.createElement('aside');
      inspectorEl.className = 'kol-inspector';
      shell.appendChild(inspectorEl);

      hoverTipEl = document.createElement('div');
      hoverTipEl.className = 'kol-hover-tip';
      shell.appendChild(hoverTipEl);

      dockEl = document.createElement('div');
      dockEl.className = 'kol-dock';
      shell.appendChild(dockEl);

      minimapBoxEl = document.createElement('aside');
      minimapBoxEl.className = 'kol-minimap-box';
      minimapBoxEl.style.display = settings.showMinimap ? 'flex' : 'none';
      minimapBoxEl.innerHTML = `
        <div class="kol-minimap-head">
          <span>${gfx.renderIconSvg('map', 11)} Minimapa</span>
          <span style="color:#94a3b8;font-size:0.58rem;">Klik = skok</span>
        </div>
        <canvas class="kol-minimap-canvas" width="204" height="64"></canvas>
      `;
      shell.appendChild(minimapBoxEl);
      minimapCanvasEl = minimapBoxEl.querySelector('canvas');

      pauseOverlayEl = document.createElement('div');
      pauseOverlayEl.className = 'kol-pause-overlay';
      pauseOverlayEl.innerHTML = `
        <div class="kol-pause-badge">Pauza taktyczna</div>
        <button type="button" class="kol-btn kol-btn-gold" data-pause-resume="1">${gfx.renderIconSvg('play', 14)} Wznów (Spacja)</button>
      `;
      shell.appendChild(pauseOverlayEl);

      epilogueBarEl = document.createElement('div');
      epilogueBarEl.className = 'kol-epilogue-bar';
      epilogueBarEl.innerHTML = `
        <div class="kol-epilogue-txt">
          <span class="kol-epilogue-kicker">${gfx.renderIconSvg('crown', 12)} ZWYCIĘSTWO KRÓLESTWA · EPILOG KAMPANII</span>
          <span class="kol-epilogue-msg" data-ep-msg="1">Wielki Kontratak...</span>
        </div>
        <button type="button" class="kol-btn kol-btn-sm kol-btn-gold" data-ep-act="skip">Zakończ i pokaż podsumowanie</button>
      `;
      shell.appendChild(epilogueBarEl);

      epilogueBarEl.addEventListener('click', (e) => {
        const skipBtn = e.target.closest('[data-ep-act="skip"]');
        if (skipBtn && session && ai && typeof ai.finishEpilogueNow === 'function') {
          playSfx('playClick');
          ai.finishEpilogueNow(session, simCallbacks);
        }
      });

      pauseOverlayEl.addEventListener('click', (e) => {
        if (e.target.closest('[data-pause-resume]') && session) {
          sil.toggleTacticalPause(session);
          playSfx('playClick');
          updateTopBarValues();
        }
      });

      bindTopBarEvents(hudIslandsEl);
      bindDockEvents(dockEl);
      bindInspectorEvents(inspectorEl);
      bindMinimapEvents(minimapCanvasEl);
      bindCanvasPointerEvents(canvasApi.canvas);

      updateTopBarValues();
      renderDock();
      updateGuideVisibility();
      updateEpilogueBar();
      syncInspector(true);
      if (minimapCanvasEl && settings.showMinimap) gfx.renderMinimap(minimapCanvasEl, session, camera, 0, { rallyPoint });

      loop = ctx.loop.create((dt) => {
        if (destroyed || screen !== 'play' || !session) return;
        const sysPaused = modalOpen || (window.GameEngine && window.GameEngine.Stage.isPaused());
        const simPaused = Boolean(session.tacticalPaused);
        music.setPaused(sysPaused || simPaused);

        if (!sysPaused) {
          elapsedTime += dt;
          tickCameraKeyboard(dt);

          if (!simPaused) {
            const steps = Math.max(1, Math.min(3, Number(session.gameSpeed) || 1));
            for (let s = 0; s < steps; s++) {
              sil.tickSimulation(session, dt, simCallbacks, { realDt: s === 0 ? dt : 0 });
              if (session.defense.phase === 'defeat' || session.defense.phase === 'victory_done' || session.tacticalPaused) break;
            }
          }

          music.setIntensity(session.defense.combatIntensity || 0);
          if (particles) particles.update(dt);

          if (camera) {
            const ph = session.defense.phase;
            if ((ph === 'victory_march' || ph === 'victory_epilogue') && session.defense.epilogue && !pointer.panning && !pointer.minimapDragging) {
              camera.setPosition(
                ctx.math.damp(camera.x, session.defense.epilogue.cameraX * ts, 2.6, dt),
                ctx.math.damp(camera.y, (session.world.spawnGroundY - 2) * ts, 2.6, dt)
              );
            }
            camera.update(dt);
          }

          if (session.defense.phase !== prevWavePhase) {
            prevWavePhase = session.defense.phase;
            pointer.digDragging = false;
            pointer.undigDragging = false;
            pointer.fillDragging = false;
            rallyMode = false;
            if (prevWavePhase === 'active') {
              session.tool = 'units';
              music.setMode('combat');
            } else if (prevWavePhase === 'victory_march') {
              clearSelection();
              rallyPoint = null;
              music.setMode('combat');
              music.setIntensity(0.85);
            } else {
              if (session.tool === 'dig') session.tool = 'terrain';
              music.setMode('peace');
              music.setIntensity(0);
            }
            renderDock();
            updateEpilogueBar();
            updateTopBarValues();
            syncInspector(true);
          }

          hudAcc += dt;
          if (hudAcc >= 0.20) {
            hudAcc = 0;
            updateTopBarValues();
            updateEpilogueBar();
            updateDockAffordability();
            updateGuideVisibility();
            syncInspector(false);
            if (minimapCanvasEl && settings.showMinimap) {
              gfx.renderMinimap(minimapCanvasEl, session, camera, elapsedTime, { rallyPoint });
            }
          }

          if (session.sessionStats.autosaveAccSec >= 45 && session.defense.phase === 'prep') {
            session.sessionStats.autosaveAccSec = 0;
            sil.saveAutosave(session);
          }
        }

        const renderQ = settings.graphicsQuality || 'medium';
        gfx.renderScene(canvasApi, session, {
          camera,
          particles,
          lighting: (settings.showLighting && renderQ !== 'low') ? lighting : null,
          pointer,
          rallyMode,
          time: elapsedTime,
          dt,
          quality: renderQ,
          canPlaceHere: (gx, gy) => sil.canPlaceStructure(session, session.selectedBlockId, gx, gy).ok
        });
        drawTacticalOverlays();
      }, { maxDt: 0.05 });

      loop.start();
    }

    function updateEpilogueBar() {
      if (!epilogueBarEl || !session) return;
      const ph = session.defense.phase;
      const show = ph === 'victory_march' || ph === 'victory_epilogue';
      epilogueBarEl.style.display = show ? 'flex' : 'none';
      if (dockEl) dockEl.style.display = isVictoryPhase(ph) ? 'none' : '';
      if (minimapBoxEl) minimapBoxEl.style.display = (!isVictoryPhase(ph) && settings.showMinimap) ? 'flex' : 'none';
      if (show && session.defense.epilogue) {
        const msgEl = epilogueBarEl.querySelector('[data-ep-msg]');
        if (msgEl) msgEl.textContent = session.defense.epilogue.statusText || '';
      }
    }

    const simCallbacks = {
      onToast(msg) { ctx.toast(msg, 'info'); },
      onShoot(isHeavy) { playSfx('playTile', isHeavy ? 2 : 5); },
      onAutonomyAction(_kind, info) {
        if (!particles || !info) return;
        const wx = (info.x + 0.5) * ts;
        const wy = (info.y + 0.1) * ts;
        particles.burst(wx, wy, { count: pCnt(8), speedMin: 25, speedMax: 95, colors: ['#34d399', '#fde047'], gravity: -20 });
        if (settings.showDamageNumbers && info.label) {
          particles.floatingText(wx, wy - 14, info.label, { color: '#6ee7b7', size: 11, life: 1.05 });
        }
        updateTopBarValues();
        renderDock();
      },
      onJumpStart(x, y) {
        if (particles && settings.graphicsQuality !== 'low') {
          particles.burst((x + 0.5) * ts, (y + 1) * ts, {
            count: pCnt(5), speedMin: 18, speedMax: 65,
            colors: ['#cbd5e1', '#a8a29e'], gravity: 140, lifeMin: 0.16, lifeMax: 0.34, sizeMin: 1.5, sizeMax: 2.8
          });
        }
      },
      onJumpLand(x, y) {
        if (particles && settings.graphicsQuality !== 'low') {
          particles.burst((x + 0.5) * ts, (y + 1) * ts, {
            count: pCnt(7), speedMin: 22, speedMax: 80,
            colors: ['#854d1e', '#cbd5e1', '#a8a29e'], gravity: 180, lifeMin: 0.18, lifeMax: 0.38, sizeMin: 1.8, sizeMax: 3.2
          });
        }
      },
      onBuildComplete(st, def) {
        const wx = (st.x + st.w * 0.5) * ts;
        const wy = (st.y - st.h * 0.5 + 0.5) * ts;
        playSfx('playTile', 5);
        if (particles) {
          particles.burst(wx, wy, { count: pCnt(22), speedMin: 40, speedMax: 170, colors: ['#fde047', '#34d399', '#f8fafc'], gravity: 170 });
          if (settings.showDamageNumbers) particles.floatingText(wx, wy - 12, 'GOTOWE!', { color: '#6ee7b7', size: 12, life: 0.9 });
        }
        if (session && session.defense.phase === 'prep') ctx.toast(`Ukończono: ${def ? def.name : 'budowlę'}!`, 'ok');
        updateTopBarValues(); renderDock(); updateGuideVisibility(); syncInspector(true);
      },
      onPitfallTrigger(st, enemy) {
        const wx = (st.x + 0.5) * ts;
        const wy = (st.y + 0.5) * ts;
        playSfx('playWarn');
        if (camera) camera.addTrauma(0.24);
        if (particles) {
          particles.burst(wx, wy, { count: pCnt(16), speedMin: 35, speedMax: 140, colors: ['#fb923c', '#92400e', '#fde047'], gravity: 240 });
          if (settings.showDamageNumbers && enemy) particles.floatingText(wx, wy - 14, 'ZAPADNIA!', { color: '#fb923c', size: 12, life: 0.85 });
        }
      },
      onKingPower(powerId, info) {
        const wx = (info.x || 10) * ts;
        const wy = (info.y || 10) * ts;
        playSfx('playFlag', true);
        if (powerId === 'arrow_volley') triggerPowerFlash('rgba(251, 146, 60, 0.45)');
        else if (powerId === 'war_horn') triggerPowerFlash('rgba(253, 224, 71, 0.44)');
        else triggerPowerFlash('rgba(52, 211, 153, 0.42)');
        if (camera) camera.addTrauma(powerId === 'arrow_volley' ? 0.35 : 0.22);
        if (particles) {
          particles.ring(wx, wy, {
            startRadius: 12,
            endRadius: powerId === 'war_horn' ? 210 : 120,
            color: powerId === 'arrow_volley' ? '#fb923c' : (powerId === 'war_horn' ? '#fde047' : '#34d399'),
            life: 0.55
          });
          particles.burst(wx, wy, {
            count: pCnt(28), speedMin: 50, speedMax: 220,
            colors: powerId === 'emergency_repair' ? ['#34d399', '#38bdf8', '#fde047'] : ['#fde047', '#fb923c', '#ffffff'],
            gravity: -20
          });
        }
      },
      onTileFilled(gx, gy, _tid, freeMode) {
        const wx = (gx + 0.5) * ts;
        const wy = (gy + 0.5) * ts;
        playSfx('playTile', 2);
        if (particles) {
          particles.burst(wx, wy, { count: pCnt(10), speedMin: 25, speedMax: 95, colors: ['#854d1e', '#64748b', '#4ade80'], gravity: 220 });
          if (!freeMode && settings.showDamageNumbers) particles.floatingText(wx, wy - 8, 'ZASYPANO', { color: '#6ee7b7', size: 10, life: 0.65 });
        }
      },
      onShieldBlock(x, y) {
        const wx = x * ts + ts * 0.5; const wy = y * ts + ts * 0.15;
        if (particles) {
          particles.burst(wx, wy, { count: pCnt(7), speedMin: 30, speedMax: 95, colors: ['#38bdf8', '#e0f2fe', '#fde047'], lifeMin: 0.16, lifeMax: 0.34, sizeMin: 1.8, sizeMax: 3.0 });
          if (settings.showDamageNumbers) particles.floatingText(wx, wy - 12, 'BLOK', { color: '#38bdf8', size: 11, life: 0.65 });
        }
      },
      onDomeHit(x, y, dmg) {
        const wx = x * ts + ts * 0.5; const wy = y * ts;
        if (particles) {
          particles.burst(wx, wy, { count: pCnt(8), speedMin: 35, speedMax: 120, colors: ['#38bdf8', '#7dd3fc', '#ffffff'], lifeMin: 0.18, lifeMax: 0.4, sizeMin: 2, sizeMax: 3.6 });
          if (settings.showDamageNumbers) particles.floatingText(wx, wy - 18, dmg > 0 ? `KOPUŁA -${dmg}` : 'KOPUŁA ODNOWIONA!', { color: '#7dd3fc', size: 11, life: 0.72 });
        }
      },
      onDomeBreak(x, y, radTiles) {
        const wx = x * ts + ts * 0.5; const wy = y * ts;
        playSfx('playWarn');
        if (camera) camera.addTrauma(0.28);
        if (particles) {
          particles.ring(wx, wy, { startRadius: 14, endRadius: Math.min(180, (radTiles || 4.5) * ts), color: '#38bdf8', life: 0.45 });
          particles.burst(wx, wy, { count: pCnt(28), speedMin: 60, speedMax: 220, colors: ['#7dd3fc', '#38bdf8', '#e879f9', '#ffffff'], gravity: 110 });
          if (settings.showDamageNumbers) particles.floatingText(wx, wy - 22, 'KOPUŁA ROZBITA!', { color: '#e879f9', size: 13, life: 1.0 });
        }
      },
      onArcaneImpact(x, y) {
        const wx = x * ts; const wy = y * ts;
        if (particles) {
          particles.ring(wx, wy, { startRadius: 5, endRadius: 48, color: '#e879f9', life: 0.30 });
          particles.burst(wx, wy, { count: pCnt(16), speedMin: 40, speedMax: 170, colors: ['#e879f9', '#38bdf8', '#ffffff'], gravity: 40 });
        }
      },
      onHit(x, y, dmg, color, isCrit) {
        const wx = x * ts + ts * 0.5; const wy = y * ts + ts * 0.3;
        if (particles) {
          particles.burst(wx, wy, { count: pCnt(isCrit ? 12 : 6), speedMin: 35, speedMax: isCrit ? 150 : 110, colors: isCrit ? ['#fb923c', '#fef08a', '#ffffff'] : [color, '#ffffff'], lifeMin: 0.2, lifeMax: 0.48, sizeMin: 2, sizeMax: isCrit ? 4.4 : 3.5 });
          if (settings.showDamageNumbers) particles.floatingText(wx, wy - (isCrit ? 14 : 10), isCrit ? `-${dmg}!` : `-${dmg}`, { color: isCrit ? '#fb923c' : color, size: isCrit ? 15 : 13, life: isCrit ? 0.85 : 0.7 });
        }
      },
      onDigComplete(x, y, tid, rewardTxt) {
        const wx = x * ts + ts * 0.5; const wy = y * ts + ts * 0.5;
        playSfx('playTile', 2);
        if (particles) {
          const T = sil.TILES;
          let col = '#94a3b8';
          if (tid === T.ORE_CRYSTAL) col = '#e879f9';
          else if (tid === T.ORE_GOLD) col = '#fde047';
          else if (tid === T.ORE_IRON) col = '#7dd3fc';
          else if (tid === T.ORE_COPPER) col = '#fb923c';
          else if (tid === T.ORE_COAL) col = '#cbd5e1';
          else if (tid === T.CLAY) col = '#d97757';
          else if (tid === T.GRANITE) col = '#a78bfa';
          else if (tid === T.MOSSY_STONE) col = '#4ade80';
          particles.burst(wx, wy, { count: pCnt(14), gravity: 240, colors: [col, '#64748b'], sizeMin: 2, sizeMax: 4.5 });
          if (rewardTxt && settings.showDamageNumbers) particles.floatingText(wx, wy - 8, rewardTxt, { color: col, size: 12, life: 0.95 });
        }
      },
      onEnemyBridgeBuilt(x, y) {
        const wx = x * ts + ts * 0.5; const wy = y * ts + 4;
        playSfx('playTile', 3);
        if (particles) particles.burst(wx, wy, { count: pCnt(12), speedMin: 30, speedMax: 100, colors: ['#b45309', '#7dd3fc', '#fbbf24'], gravity: 200 });
        if (elapsedTime - lastBridgeToastAt > 12) {
          lastBridgeToastAt = elapsedTime;
          ctx.toast('Budowniczowie Wroga mostują przeszkodę!', 'warn');
        }
      },
      onEnemyKilled(e, rewardGold) {
        const wx = e.x * ts + ts * 0.5; const wy = e.y * ts + ts * 0.5;
        const goldTxt = rewardGold !== undefined ? rewardGold : e.reward;
        if (particles) {
          particles.burst(wx, wy, { count: pCnt(16), colors: ['#ef4444', '#fbbf24'], gravity: 180 });
          if (settings.showDamageNumbers) particles.floatingText(wx, wy - 14, `+${goldTxt} Złota`, { color: '#fde047', size: 13 });
        }
      },
      onStructHit(st, _rawDmg, isVehicle) {
        const wx = (st.x + st.w * 0.5) * ts; const wy = (st.y - st.h * 0.5 + 0.5) * ts;
        if (particles) particles.burst(wx, wy, { count: pCnt(isVehicle ? 12 : 5), colors: ['#94a3b8', '#d97706'], gravity: 260 });
        if (isVehicle && camera) camera.addTrauma(0.28);
      },
      onStructDestroyed(st) {
        const wx = (st.x + st.w * 0.5) * ts; const wy = (st.y - st.h * 0.5 + 0.5) * ts;
        playSfx('playWarn');
        if (camera) camera.addTrauma(st.defId === 'enemy_bridge' ? 0.2 : 0.4);
        if (particles) particles.burst(wx, wy, { count: pCnt(24), colors: ['#cbd5e1', '#b45309', '#f97316'], gravity: 280 });
      },
      onExplosion(x, y) {
        const wx = x * ts + ts * 0.5; const wy = y * ts + ts * 0.5;
        playSfx('playLose'); if (camera) camera.addTrauma(0.75);
        if (particles) {
          particles.ring(wx, wy, { startRadius: 10, endRadius: 96, color: '#fb923c', life: 0.45 });
          particles.burst(wx, wy, { count: pCnt(36), speedMin: 70, speedMax: 290, colors: ['#fef08a', '#f97316', '#ef4444'], gravity: 140 });
        }
      },
      onCannonImpact(x, y) {
        const wx = x * ts; const wy = y * ts;
        playSfx('playWarn'); if (camera) camera.addTrauma(0.38);
        if (particles) {
          particles.ring(wx, wy, { startRadius: 6, endRadius: 62, color: '#fde047', life: 0.36 });
          particles.burst(wx, wy, { count: pCnt(22), speedMin: 50, speedMax: 210, colors: ['#fef08a', '#f97316', '#94a3b8'], gravity: 190 });
        }
      },
      onFireArrowImpact(x, y) {
        const wx = x * ts; const wy = y * ts;
        if (particles) {
          particles.ring(wx, wy, { startRadius: 4, endRadius: 42, color: '#fb923c', life: 0.28 });
          particles.burst(wx, wy, { count: pCnt(14), speedMin: 40, speedMax: 150, colors: ['#fef08a', '#f97316', '#ef4444'], gravity: 160 });
        }
      },
      onBoulderImpact(x, y, isFire) {
        const wx = x * ts; const wy = y * ts;
        playSfx('playWarn'); if (camera) camera.addTrauma(isFire ? 0.3 : 0.55);
        if (particles) {
          particles.ring(wx, wy, { startRadius: 8, endRadius: isFire ? 54 : 68, color: isFire ? '#fb923c' : '#f97316', life: 0.4 });
          particles.burst(wx, wy, { count: pCnt(isFire ? 20 : 26), speedMin: 60, speedMax: 230, colors: ['#fef08a', '#f97316', '#ef4444'], gravity: 210 });
        }
      },
      onPaladinHeal(x, y) {
        const wx = x * ts + ts * 0.5; const wy = y * ts + ts * 0.5;
        if (particles) {
          particles.ring(wx, wy, { startRadius: 10, endRadius: 104, color: '#fde047', life: 0.5 });
          particles.burst(wx, wy, { count: pCnt(12), speedMin: 20, speedMax: 75, colors: ['#fef08a', '#4ade80'], gravity: -40 });
        }
      },
      onCommanderWarCry(x, y, radTiles) {
        const wx = x * ts + ts * 0.5; const wy = y * ts + ts * 0.2;
        playSfx('playFlag', true);
        if (particles) {
          particles.ring(wx, wy, { startRadius: 14, endRadius: Math.min(200, (radTiles || 6.5) * ts), color: '#fbbf24', life: 0.55 });
          particles.burst(wx, wy, { count: pCnt(18), speedMin: 35, speedMax: 125, colors: ['#fde047', '#f97316', '#ffffff'], gravity: -35 });
        }
      },
      onShamanHeal(x, y) {
        const wx = x * ts + ts * 0.5; const wy = y * ts + ts * 0.5;
        if (particles) {
          particles.ring(wx, wy, { startRadius: 10, endRadius: 130, color: '#4ade80', life: 0.55 });
          particles.burst(wx, wy, { count: pCnt(14), speedMin: 25, speedMax: 85, colors: ['#4ade80', '#a7f3d0'], gravity: -35 });
        }
      },
      onThroneHit(dmg) {
        if (camera) camera.addTrauma(0.35);
        const wx = (session.world.kingX + 0.5) * ts; const wy = (session.world.kingGroundY - 2.0) * ts;
        if (particles && settings.showDamageNumbers) particles.floatingText(wx, wy, `Tron -${dmg}`, { color: '#f87171', size: 15 });
      },
      onWaveStart(num, profileName, isBreather) {
        music.setMode('combat'); playSfx('playWarn');
        ctx.toast(isBreather ? `Fala ${num}/${sil.FINAL_WAVE}: ${profileName}` : `Fala ${num}/${sil.FINAL_WAVE}: ${profileName}!`, isBreather ? 'info' : 'warn');
        updateTopBarValues(); renderDock();
      },
      onWaveWon(clearedNum, bonusGold, adaptationNote, newlyUnlocked, newlyUnlockedSkins, isPerfect) {
        music.setMode('peace'); music.setIntensity(0); playSfx('playWin');
        ctx.fx.confetti({ count: settings.graphicsQuality === 'low' ? 25 : 55 });
        let extraMsg = '';
        if (dlc) {
          const prRes = dlc.reportKoloniaProgress(session, session.sessionStats.xpDeltaPlaySec || 0, { waveJustCleared: true, isPerfectWave: Boolean(isPerfect) });
          session.sessionStats.xpDeltaPlaySec = 0;
          session.dlcKeys = dlc.resolveUnlockedDlcKeys();
          if (prRes.prGranted > 0) extraMsg = ` · +${prRes.prGranted} PR`;
        }
        sil.saveAutosave(session);
        const perfTag = isPerfect ? ' · PERFEKCYJNA OBRONA (+25%)' : '';
        ctx.toast(`Fala ${clearedNum}/${sil.FINAL_WAVE} odparta! +${bonusGold} Zł.${perfTag}${extraMsg}`, 'ok');
        if (Array.isArray(newlyUnlocked) && newlyUnlocked.length > 0) ctx.toast(`Nowości: ${newlyUnlocked.join(', ')}`, 'ok');
        if (Array.isArray(newlyUnlockedSkins) && newlyUnlockedSkins.length > 0) ctx.toast(`Nowa skórka: ${newlyUnlockedSkins.join(', ')}`, 'ok');
        if (adaptationNote) ctx.toast(`Wywiad: ${adaptationNote}`, 'info');
        updateTopBarValues(); renderDock(); syncInspector(true);
      },
      onVictoryMarchStart() {
        playSfx('playWin'); ctx.fx.confetti({ count: settings.graphicsQuality === 'low' ? 35 : 80 });
        ctx.toast(`FALA ${sil.FINAL_WAVE} POKONANA! Wielki Kontratak!`, 'ok');
        updateEpilogueBar(); updateTopBarValues();
      },
      onCampCaptured(cx, cy) {
        playSfx('playWin'); ctx.fx.confetti({ count: settings.graphicsQuality === 'low' ? 40 : 95 });
        if (camera) camera.addTrauma(0.55);
        if (particles) {
          particles.ring(cx * ts, cy * ts, { startRadius: 12, endRadius: 150, color: '#fde047', life: 0.6 });
          particles.burst(cx * ts, cy * ts, { count: pCnt(48), speedMin: 70, speedMax: 280, colors: ['#fde047', '#38bdf8', '#f97316', '#ffffff'], gravity: 140 });
        }
        ctx.toast('OBÓZ WROGA ZDOBYTY! Budowa nowej wioski!', 'ok');
        updateEpilogueBar();
      },
      onEpilogueUpgrade(st) {
        playSfx('playTile', 5);
        if (particles) particles.burst((st.x + st.w * 0.5) * ts, (st.y - st.h * 0.5 + 0.5) * ts, { count: pCnt(20), colors: ['#fde047', '#38bdf8', '#ffffff'], gravity: 110 });
      },
      onCampaignVictory(sess) {
        music.setMode('peace'); music.setIntensity(0); playSfx('playWin');
        ctx.fx.confetti({ count: settings.graphicsQuality === 'low' ? 60 : 160 });
        const metrics = dlc ? dlc.computeKoloniaSessionMetrics(sess) : { rawScore: Math.round(sess.resources.gold) + 5000 };
        const finalScore = metrics.rawScore + 2500;
        if (dlc) { dlc.reportKoloniaProgress(sess, sess.sessionStats.xpDeltaPlaySec || 0, { waveJustCleared: true, isPerfectWave: true, sessionEnded: true, campaignVictory: true }); sess.sessionStats.xpDeltaPlaySec = 0; }
        try { localStorage.removeItem('mecepy_kolonia_autosave_v2'); } catch (_e) {}
        ctx.clearSession(); updateEpilogueBar();
        const winPayload = { score: finalScore, title: `ZWYCIĘSTWO! Obóz Wroga przejęty po ${sil.FINAL_WAVE} falach!`, subtitle: `Nowa wioska gotowa · Pokonani: ${sess.economy.progress.totalKills}` };
        if (typeof ctx.win === 'function') ctx.win(winPayload); else ctx.lose(winPayload);
      },
      onDefeat() {
        music.setMode('peace'); music.setIntensity(0);
        const metrics = dlc ? dlc.computeKoloniaSessionMetrics(session) : { rawScore: Math.round(session.resources.gold) };
        if (dlc) { dlc.reportKoloniaProgress(session, sess.sessionStats.xpDeltaPlaySec || 0, { sessionEnded: true }); sess.sessionStats.xpDeltaPlaySec = 0; }
        try { localStorage.removeItem('mecepy_kolonia_autosave_v2'); } catch (_e) {}
        ctx.clearSession();
        ctx.lose({ score: metrics.rawScore, title: `Tron Króla upadł na fali ${session.defense.waveNumber}/${sil.FINAL_WAVE}`, subtitle: `Odparte fale: ${session.economy.progress.wavesCleared} · Pokonani: ${session.economy.progress.totalKills}` });
      }
    };

    function focusCameraPreset(modeKey) {
      if (!session || !camera) return;
      if (modeKey === 'king') {
        camera.setPosition(Math.max(camera.width * 0.5, (session.world.kingX + 10) * ts), (session.world.kingGroundY - 2) * ts);
      } else if (modeKey === 'front') {
        let fx = 30;
        if (session.defense.enemies.length > 0) fx = session.defense.enemies[0].x - 4;
        else session.world.structures.forEach((st) => {
          const b = sil.BLOCK_MAP.get(st.defId);
          if (b && !b.isEnemyStruct && st.x > fx) fx = st.x;
        });
        camera.setPosition(fx * ts, (session.world.kingGroundY - 2) * ts);
      } else if (modeKey === 'threat') {
        const burrower = (session.defense.enemies || []).find((e) => e && e.hp > 0 && e.isBurrower && e.burrowState !== 'surface');
        if (burrower) {
          camera.setPosition(burrower.x * ts, (session.world.surfaceY[sil.clamp(Math.round(burrower.x), 0, session.world.width - 1)] - 2) * ts);
          ctx.toast('Kamera na aktywnym podkopie!', 'warn');
        } else {
          focusCameraPreset('front');
        }
      }
    }

    function bindTopBarEvents(el) {
      el.addEventListener('click', (e) => {
        if (!session) return;
        const spdBtn = e.target.closest('[data-speed]');
        if (spdBtn) {
          sil.setGameSpeed(session, Number(spdBtn.dataset.speed));
          playSfx('playClick');
          updateTopBarValues();
          return;
        }
        const btn = e.target.closest('[data-top-act]');
        if (!btn) return;
        const act = btn.dataset.topAct;
        if (act === 'pause') { sil.toggleTacticalPause(session); playSfx('playClick'); updateTopBarValues(); }
        else if (act === 'toggle-auto') {
          const nextAuto = !settings.autoPlay;
          settings = sil.saveSettings({ autoPlay: nextAuto });
          if (typeof sil.syncSessionSettings === 'function') sil.syncSessionSettings(session, settings);
          playSfx('playToggle', nextAuto);
          ctx.toast(nextAuto ? 'Autopilot Kolonii WŁĄCZONY.' : 'Autopilot Kolonii WYŁĄCZONY.', 'info');
          updateTopBarValues();
        } else if (act === 'rally') {
          if (e.shiftKey || (rallyPoint && !rallyMode)) {
            const cnt = resetArmyToAuto();
            playSfx('playClick');
            ctx.toast(cnt > 0 ? `Przywrócono Auto AI dla ${cnt} żołnierzy.` : 'Zbiórka wyłączona.', 'info');
          } else {
            rallyMode = !rallyMode;
            session.commandingMoveUnitId = null;
            playSfx('playClick');
          }
          syncCmdBanner();
          updateTopBarValues();
        } else if (act === 'mob-cam-toggle') {
          mobCamAtFront = !mobCamAtFront;
          playSfx('playClick');
          focusCameraPreset(mobCamAtFront ? 'front' : 'king');
        } else if (act === 'call-wave') { const r = sil.startWaveNow(session, simCallbacks); if (!r.ok) ctx.toast(r.reason, 'warn'); else { updateTopBarValues(); renderDock(); } }
        else if (act === 'delay') { const r = sil.delayWave(session); if (r.ok) { playSfx('playClick'); ctx.toast(`+${r.addedSec}s (koszt ${r.cost} zł.)`, 'info'); updateTopBarValues(); } else ctx.toast(r.reason, 'warn'); }
        else if (act === 'repair-all') { const r = sil.repairAllStructures(session); if (r.ok) { playSfx('playTile', 4); ctx.toast(`Naprawiono ${r.repaired} budowli.`, 'ok'); updateTopBarValues(); syncInspector(true); } else ctx.toast(r.reason, 'warn'); }
        else if (act === 'toggle-music') { const nextOn = !settings.musicEnabled; settings = sil.saveSettings({ musicEnabled: nextOn }); applyMasterAudio(undefined, nextOn); playSfx('playToggle', nextOn); }
        else if (act === 'open-modal') { playSfx('playClick'); openInGameModal(); }
      });
    }

    function bindMinimapEvents(canvas) {
      if (!canvas) return;
      const jumpTo = (e) => {
        if (!session || !camera) return;
        const r = canvas.getBoundingClientRect();
        const nx = sil.clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1);
        const ny = sil.clamp((e.clientY - r.top) / Math.max(1, r.height), 0, 1);
        camera.setPosition(nx * session.world.width * ts, ny * session.world.height * ts);
      };
      canvas.addEventListener('pointerdown', (e) => { pointer.minimapDragging = true; jumpTo(e); });
      ctx.on(window, 'pointermove', (e) => { if (pointer.minimapDragging) jumpTo(e); }, { passive: true });
      ctx.on(window, 'pointerup', () => { pointer.minimapDragging = false; });
    }

    function bindDockEvents(el) {
      el.addEventListener('pointerover', (e) => {
        const slot = e.target.closest('[data-tip]');
        setHoverTip(slot ? slot.dataset.tip : '');
      });
      el.addEventListener('pointerleave', () => setHoverTip(''));

      el.addEventListener('click', (e) => {
        if (!session) return;
        const kpBtn = e.target.closest('[data-king-power]');
        if (kpBtn) {
          const r = sil.triggerKingPower(session, kpBtn.dataset.kingPower, simCallbacks);
          if (r.ok) { ctx.toast(r.msg, 'ok'); updateTopBarValues(); updateDockAffordability(); }
          else { playSfx('playError'); ctx.toast(r.reason, 'warn'); }
          return;
        }
        const toolBtn = e.target.closest('[data-set-tool]');
        if (toolBtn) {
          session.tool = toolBtn.dataset.setTool;
          session.commandingMoveUnitId = null; rallyMode = false;
          pointer.digDragging = false; pointer.undigDragging = false; pointer.fillDragging = false;
          playSfx('playClick'); renderDock(); syncInspector(true); return;
        }
        const subBtn = e.target.closest('[data-set-subtool]');
        if (subBtn) {
          session.terrainSubTool = subBtn.dataset.setSubtool;
          session.tool = 'terrain'; rallyMode = false;
          playSfx('playClick'); renderDock(); return;
        }
        const catBtn = e.target.closest('[data-set-cat]');
        if (catBtn) {
          session.buildCat = catBtn.dataset.setCat;
          const first = sil.BLOCKS.find((b) => b.cat === session.buildCat && !b.autoOnly && sil.isBlockUnlocked(session, b.id));
          if (first) { session.selectedBlockId = first.id; session.selectedBlockDef = first; }
          playSfx('playTabSwitch'); renderDock(); return;
        }
        const dockAct = e.target.closest('[data-dock-act]');
        if (dockAct && dockAct.dataset.dockAct === 'rotate') { session.buildDir = session.buildDir === 1 ? -1 : 1; playSfx('playClick'); renderDock(); return; }
        const blockBtn = e.target.closest('[data-pick-block]');
        if (blockBtn) {
          const def = sil.BLOCK_MAP.get(blockBtn.dataset.pickBlock);
          if (def && !def.autoOnly && sil.isBlockUnlocked(session, def.id)) {
            session.selectedBlockId = def.id; session.selectedBlockDef = def; session.tool = 'build'; rallyMode = false;
            playSfx('playClick'); renderDock(); syncInspector(true);
          }
          return;
        }
        const recBtn = e.target.closest('[data-recruit-unit]');
        if (recBtn) {
          const r = sil.recruitUnit(session, recBtn.dataset.recruitUnit, {
            onRecruit(u) { if (particles) particles.burst(u.x * ts + ts * 0.5, u.y * ts + ts * 0.5, { count: pCnt(14), colors: ['#38bdf8', '#fde047'] }); }
          });
          if (r.ok) { playSfx('playTile', 4); ctx.toast(`Zrekrutowano: ${r.unit.name}`, 'ok'); updateTopBarValues(); updateDockAffordability(); }
          else { playSfx('playError'); ctx.toast(r.reason, 'warn'); }
        }
      });
    }

    function bindInspectorEvents(el) {
      el.addEventListener('change', (e) => {
        const roleSel = e.target.closest('[data-insp-role]');
        if (roleSel && session && session.selectedUnitId) {
          const r = sil.changeUnitRole(session, session.selectedUnitId, roleSel.value);
          if (r.ok) { playSfx('playTile', 4); ctx.toast(`Profesja: ${r.roleName}`, 'ok'); updateTopBarValues(); syncInspector(true); }
          else { playSfx('playError'); ctx.toast(r.reason, 'warn'); syncInspector(true); }
        }
      });
      el.addEventListener('click', (e) => {
        if (!session) return;
        const tabBtn = e.target.closest('[data-insp-tab]');
        if (tabBtn) { inspectorTab = tabBtn.dataset.inspTab; playSfx('playTabSwitch'); syncInspector(true); return; }
        const skinBtn = e.target.closest('[data-pick-skin]');
        if (skinBtn && session.selectedUnitId) {
          const r = sil.setUnitSkin(session, session.selectedUnitId, skinBtn.dataset.pickSkin);
          if (r.ok) { playSfx('playTile', 5); ctx.toast(`Skórka: ${r.skinName}`, 'ok'); syncInspector(true); }
          else { playSfx('playError'); ctx.toast(r.reason, 'warn'); }
          return;
        }
        const btn = e.target.closest('[data-insp-act]');
        if (!btn) return;
        const act = btn.dataset.inspAct;
        if (act === 'close') clearSelection();
        else if (act === 'focus-unit' && camera) { const u = session.units.find((x) => x.id === session.selectedUnitId); if (u) camera.setPosition(u.x * ts, u.y * ts); }
        else if (act === 'focus-enemy' && camera) { const en = session.defense.enemies.find((x) => x.id === session.selectedEnemyId); if (en) camera.setPosition(en.x * ts, en.y * ts); }
        else if (act === 'cmd-move' && session.selectedUnitId) { rallyMode = false; session.commandingMoveUnitId = session.commandingMoveUnitId === session.selectedUnitId ? null : session.selectedUnitId; syncInspector(true); }
        else if (act === 'cmd-hold' && session.selectedUnitId) { session.commandingMoveUnitId = null; const r = sil.issueUnitOrder(session, session.selectedUnitId, 'hold'); if (r.ok) ctx.toast(r.msg, 'info'); syncInspector(true); }
        else if (act === 'cmd-retreat' && session.selectedUnitId) { session.commandingMoveUnitId = null; const r = sil.issueUnitOrder(session, session.selectedUnitId, 'retreat'); if (r.ok) ctx.toast(r.msg, 'info'); syncInspector(true); }
        else if (act === 'cmd-auto' && session.selectedUnitId) {
          session.commandingMoveUnitId = null;
          const r = sil.issueUnitOrder(session, session.selectedUnitId, 'auto');
          if (r.ok) ctx.toast(r.msg, 'info');
          const anyManual = session.units.some((x) => x && x.hp > 0 && x.orderMode !== 'auto');
          if (!anyManual) rallyPoint = null;
          updateTopBarValues();
          syncInspector(true);
        }
        else if (act === 'upgrade-unit' && session.selectedUnitId) { const r = sil.upgradeUnit(session, session.selectedUnitId); if (r.ok) { playSfx('playWin'); ctx.toast(`Awans: Poz. ${r.level}!`, 'ok'); updateTopBarValues(); syncInspector(true); } else { playSfx('playError'); ctx.toast(r.reason, 'warn'); } }
        else if (act === 'upgrade-struct' && session.selectedStructId) { const r = sil.upgradeStructure(session, session.selectedStructId); if (r.ok) { playSfx('playTile', 5); ctx.toast(r.perk || `Poz. ${r.level}!`, 'ok'); updateTopBarValues(); syncInspector(true); } else { playSfx('playError'); ctx.toast(r.reason, 'warn'); } }
        else if (act === 'upgrade-chain' && session.selectedStructId && typeof sil.upgradeWallChain === 'function') {
          const r = sil.upgradeWallChain(session, session.selectedStructId);
          if (r.ok) { playSfx('playTile', 5); ctx.toast(`Ulepszono ${r.count} odcinków muru do Poz. ${r.level}!`, 'ok'); updateTopBarValues(); syncInspector(true); }
          else { playSfx('playError'); ctx.toast(r.reason, 'warn'); }
        }
        else if (act === 'repair-one' && session.selectedStructId) {
          const r = repairSingleStructure(session.selectedStructId);
          if (r.ok) { playSfx('playTile', 4); ctx.toast('Naprawiono budowlę.', 'ok'); updateTopBarValues(); syncInspector(true); }
          else { playSfx('playError'); ctx.toast(r.reason, 'warn'); }
        }
        else if (act === 'toggle-gate') { sil.toggleGateAt(session, session.selectedStructId); playSfx('playClick'); syncInspector(true); }
        else if (act === 'rotate-struct') { const st = session.world.structures.get(session.selectedStructId); if (st) { sil.rotateStructureAt(session, st.x, st.y); playSfx('playClick'); syncInspector(true); } }
        else if (act === 'salvage-struct') {
          const st = session.world.structures.get(session.selectedStructId);
          if (st) { const r = sil.salvageStructureAt(session, st.x, st.y, simCallbacks); if (r.ok) { playSfx('playTile', 1); updateTopBarValues(); renderDock(); syncInspector(true); } else ctx.toast(r.reason, 'warn'); }
        }
      });
    }

    function hitTestEnemy(wx, wy) {
      if (!session || !session.defense) return null;
      const list = session.defense.enemies;
      for (let i = list.length - 1; i >= 0; i--) {
        const e = list[i];
        if (!e || e.hp <= 0) continue;
        if (e.kind === 'siege_tower' && Math.abs(wx - (e.x + 0.5)) < 1.5 && wy >= e.y - 3.2 && wy <= e.y + 1.2) return e;
        if (e.isFlying && Math.abs(wx - (e.x + 0.5)) < 1.7 && wy >= e.y - 2.1 && wy <= e.y + 1.1) return e;
        if (e.isVehicle && Math.abs(wx - (e.x + 0.5)) < 1.6 && wy >= e.y - 1.9 && wy <= e.y + 1.2) return e;
        if (e.isCavalry && Math.abs(wx - (e.x + 0.5)) < 1.4 && wy >= e.y - 1.6 && wy <= e.y + 1.2) return e;
        if ((e.kind.indexOf('boss') === 0 || e.kind === 'juggernaut' || e.kind === 'iron_colossus') && Math.hypot(e.x + 0.5 - wx, e.y - 0.3 - wy) < 1.75) return e;
        if (Math.hypot(e.x + 0.5 - wx, e.y + 0.1 - wy) < 1.3) return e;
      }
      return null;
    }

    function hitTestUnit(wx, wy) {
      if (!session) return null;
      for (let i = session.units.length - 1; i >= 0; i--) {
        const u = session.units[i];
        if (u && u.hp > 0 && Math.hypot(u.x + 0.5 - wx, u.y + 0.1 - wy) < 1.25) return u;
      }
      return null;
    }

    function inspectEntityAt(wx, wy, gx, gy) {
      const en = hitTestEnemy(wx, wy);
      if (en) { session.selectedEnemyId = en.id; session.selectedUnitId = null; session.selectedStructId = null; session.commandingMoveUnitId = null; inspectorTab = 'actions'; playSfx('playClick'); syncInspector(true); return true; }
      const u = hitTestUnit(wx, wy);
      if (u) { session.selectedUnitId = u.id; session.selectedEnemyId = null; session.selectedStructId = null; session.commandingMoveUnitId = null; inspectorTab = 'actions'; playSfx('playClick'); syncInspector(true); return true; }
      const st = sil.getStructureAt(session.world, gx, gy);
      if (st) { session.selectedStructId = st.uid; session.selectedUnitId = null; session.selectedEnemyId = null; session.commandingMoveUnitId = null; inspectorTab = 'actions'; playSfx('playClick'); syncInspector(true); return true; }
      return false;
    }

    function updatePointerTile(canvas, e) {
      if (!camera || !canvasApi) return;
      const rect = canvas.getBoundingClientRect();
      const sx = (e.clientX - rect.left) * (canvasApi.width / Math.max(1, rect.width));
      const sy = (e.clientY - rect.top) * (canvasApi.height / Math.max(1, rect.height));
      const wp = camera.screenToWorld(sx, sy);
      pointer.worldX = wp.x / ts; pointer.worldY = wp.y / ts;
    }

    function bindCanvasPointerEvents(canvas) {
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      canvas.addEventListener('pointerdown', (e) => {
        if (!session || modalOpen) return;
        updatePointerTile(canvas, e);
        pointer.inside = true;
        const gx = Math.floor(pointer.worldX); const gy = Math.floor(pointer.worldY);
        const isPrep = session.defense.phase === 'prep';
        const isVic = isVictoryPhase(session.defense.phase);
        const isTerrainTool = session.tool === 'dig' || session.tool === 'terrain';

        if (e.button === 2 && isTerrainTool && isPrep && !session.commandingMoveUnitId && !rallyMode) {
          pointer.undigDragging = true; pointer.digDragging = false; pointer.fillDragging = false;
          pointer.digStartX = gx; pointer.digStartY = gy;
          return;
        }
        if (e.button === 2 || e.button === 1) {
          pointer.panning = true; pointer.panStartX = e.clientX; pointer.panStartY = e.clientY;
          pointer.panX = e.clientX; pointer.panY = e.clientY; pointer.panMoved = false;
          return;
        }
        if (e.button !== 0 || isVic) return;

        if (rallyMode) {
          const r = issueArmyRallyTo(gx, gy);
          playSfx(r.ok ? 'playFlag' : 'playError', true);
          ctx.toast(r.ok ? `Zbiórka! Wysłano ${r.count} żołnierzy na wyznaczoną pozycję.` : r.reason, r.ok ? 'ok' : 'warn');
          syncCmdBanner();
          updateTopBarValues();
          return;
        }

        if (session.commandingMoveUnitId) {
          const r = sil.issueUnitOrder(session, session.commandingMoveUnitId, 'move', { x: gx, y: gy });
          session.commandingMoveUnitId = null;
          playSfx(r.ok ? 'playFlag' : 'playError', true);
          if (r.msg) ctx.toast(r.msg, 'ok');
          syncInspector(true);
          return;
        }

        if (!isPrep || session.tool === 'units') {
          if (!inspectEntityAt(pointer.worldX, pointer.worldY, gx, gy)) clearSelection();
          return;
        }

        const directEnemy = hitTestEnemy(pointer.worldX, pointer.worldY);
        if (directEnemy) { session.selectedEnemyId = directEnemy.id; session.selectedUnitId = null; session.selectedStructId = null; inspectorTab = 'actions'; playSfx('playClick'); syncInspector(true); return; }

        if (session.tool === 'build') {
          // Najpierw próbujemy postawić budowlę — tylko gdy klikniesz w istniejącą budowlę (lub nic nie można postawić), otwieramy Inspektor
          const canPlace = sil.canPlaceStructure(session, session.selectedBlockId, gx, gy).ok;
          const hitSt = sil.getStructureAt(session.world, gx, gy);
          if (hitSt && (!canPlace || hitSt.defId === 'enemy_bridge')) {
            inspectEntityAt(pointer.worldX, pointer.worldY, gx, gy);
            return;
          }
          const r = sil.placeStructure(session, session.selectedBlockId, gx, gy, session.buildDir, {
            onBuild(st) { if (particles) particles.burst((st.x + st.w * 0.5) * ts, (st.y - st.h * 0.5 + 0.5) * ts, { count: pCnt(10), colors: ['#d99b52', '#fde047'], gravity: 180 }); }
          });
          if (r.ok) { playSfx('playTile', 3); updateTopBarValues(); renderDock(); updateGuideVisibility(); }
          else {
            const hitU = hitTestUnit(pointer.worldX, pointer.worldY);
            if (hitU) inspectEntityAt(pointer.worldX, pointer.worldY, gx, gy);
            else { playSfx('playError'); ctx.toast(r.reason, 'warn'); }
          }
          return;
        }

        if (isTerrainTool) {
          pointer.digStartX = gx; pointer.digStartY = gy;
          pointer.digDragging = session.terrainSubTool !== 'fill';
          pointer.fillDragging = session.terrainSubTool === 'fill';
          pointer.undigDragging = false;
          return;
        }

        if (session.tool === 'salvage') {
          const r = sil.salvageStructureAt(session, gx, gy, simCallbacks);
          if (r.ok) { playSfx('playTile', 1); ctx.toast(r.wasSite ? 'Anulowano plac (100%).' : 'Rozebrano (+65%).', 'info'); updateTopBarValues(); renderDock(); syncInspector(true); }
          else { playSfx('playError'); if (r.reason) ctx.toast(r.reason, 'warn'); }
        }
      });

      canvas.addEventListener('pointermove', (e) => {
        if (!session) return;
        pointer.inside = true;
        if (pointer.panning && camera) {
          if (Math.hypot(e.clientX - pointer.panStartX, e.clientY - pointer.panStartY) > 5) pointer.panMoved = true;
          const dx = (e.clientX - pointer.panX) / camera.zoom;
          const dy = (e.clientY - pointer.panY) / camera.zoom;
          camera.setPosition(camera.x - dx * settings.cameraSpeed, camera.y - dy * settings.cameraSpeed);
          pointer.panX = e.clientX; pointer.panY = e.clientY;
        }
        updatePointerTile(canvas, e);
      });

      const finishPointer = (e, fromWindow = false) => {
        if (fromWindow) {
          pointer.panning = false;
          pointer.digDragging = false;
          pointer.undigDragging = false;
          pointer.fillDragging = false;
          return;
        }
        if (pointer.undigDragging && session) {
          pointer.undigDragging = false;
          const r = sil.removeDigRect(session, pointer.digStartX, pointer.digStartY, Math.floor(pointer.worldX), Math.floor(pointer.worldY));
          if (r.ok && r.removed > 0) { playSfx('playClick'); ctx.toast(`Odznaczono: ${r.removed} pól.`, 'info'); }
          return;
        }
        if (pointer.fillDragging && session) {
          pointer.fillDragging = false;
          const r = sil.fillTerrainRect(session, pointer.digStartX, pointer.digStartY, Math.floor(pointer.worldX), Math.floor(pointer.worldY), simCallbacks);
          if (r.ok && r.filled > 0) { playSfx('playTile', 3); ctx.toast(`Zasypano ${r.filled} pól.`, 'ok'); updateTopBarValues(); }
          else if (!r.ok && r.reason) { playSfx('playError'); ctx.toast(r.reason, 'warn'); }
          return;
        }
        if (pointer.panning && !pointer.panMoved && e && e.button === 2 && session && !isVictoryPhase(session.defense.phase)) {
          if (rallyMode) { rallyMode = false; syncCmdBanner(); updateTopBarValues(); }
          else if (session.commandingMoveUnitId) { session.commandingMoveUnitId = null; syncInspector(true); }
          else if (session.selectedUnitId) {
            const r = sil.issueUnitOrder(session, session.selectedUnitId, 'move', { x: Math.floor(pointer.worldX), y: Math.floor(pointer.worldY) });
            if (r.ok) { playSfx('playFlag', true); ctx.toast(r.msg, 'ok'); syncInspector(true); }
          } else inspectEntityAt(pointer.worldX, pointer.worldY, Math.floor(pointer.worldX), Math.floor(pointer.worldY));
        }
        pointer.panning = false;
        if (pointer.digDragging && session) {
          pointer.digDragging = false;
          const r = sil.addDigRect(session, pointer.digStartX, pointer.digStartY, Math.floor(pointer.worldX), Math.floor(pointer.worldY));
          if (r.ok && r.added > 0) { playSfx('playFlag', true); ctx.toast(`Wyznaczono ${r.added} pól do wykopania.`, 'ok'); updateGuideVisibility(); }
          else if (!r.ok && r.reason) { playSfx('playError'); ctx.toast(r.reason, 'warn'); }
        }
      };

      canvas.addEventListener('pointerup', (e) => finishPointer(e, false));
      ctx.on(window, 'pointerup', (e) => finishPointer(e, true));
      canvas.addEventListener('pointerleave', () => { pointer.inside = false; });
      canvas.addEventListener('wheel', (e) => { if (!camera || modalOpen) return; e.preventDefault(); camera.setZoom(camera.zoom + (e.deltaY > 0 ? -0.12 : 0.12)); }, { passive: false });
    }

    function tickCameraKeyboard(dt) {
      if (!camera) return;
      const spd = (560 * settings.cameraSpeed) / camera.zoom;
      let dx = 0; let dy = 0;
      if (keysDown.has('a') || keysDown.has('arrowleft')) dx -= 1;
      if (keysDown.has('d') || keysDown.has('arrowright')) dx += 1;
      if (keysDown.has('w') || keysDown.has('arrowup')) dy -= 1;
      if (keysDown.has('s') || keysDown.has('arrowdown')) dy += 1;
      if (dx !== 0 || dy !== 0) camera.setPosition(camera.x + dx * spd * dt, camera.y + dy * spd * dt);
    }

    ctx.on(document, 'keydown', (e) => {
      if (destroyed || screen !== 'play' || !session) return;
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const k = e.key.toLowerCase();
      if (k === 'escape') {
        if (modalOpen) { closeInGameModal(); return; }
        if (rallyMode) { rallyMode = false; syncCmdBanner(); updateTopBarValues(); return; }
        if (session.commandingMoveUnitId) { session.commandingMoveUnitId = null; syncInspector(true); return; }
        if (session.selectedUnitId || session.selectedEnemyId || session.selectedStructId) { clearSelection(); return; }
        openInGameModal();
        return;
      }
      if (modalOpen) return;

      if (k === ' ') {
        e.preventDefault();
        if (!isVictoryPhase(session.defense.phase)) {
          sil.toggleTacticalPause(session);
          playSfx('playClick');
          updateTopBarValues();
        }
        return;
      }

      if (k === 'tab') {
        e.preventDefault();
        focusCameraPreset('threat');
        return;
      }

      if (k === 'h') { focusCameraPreset('king'); return; }
      if (k === 'b') { focusCameraPreset('front'); return; }
      if (k === 'm') {
        const nextOn = !settings.musicEnabled;
        settings = sil.saveSettings({ musicEnabled: nextOn });
        applyMasterAudio(undefined, nextOn);
        playSfx('playToggle', nextOn);
        return;
      }
      if (k === 'n') {
        const name = music.nextTrack();
        ctx.toast(`Muzyka: ${name}`, 'info');
        return;
      }
      if (k === '-' || k === '_') {
        const cur = session.gameSpeed || 1;
        sil.setGameSpeed(session, Math.max(1, cur - 1));
        playSfx('playClick'); updateTopBarValues(); return;
      }
      if (k === '=' || k === '+') {
        const cur = session.gameSpeed || 1;
        sil.setGameSpeed(session, Math.min(3, cur + 1));
        playSfx('playClick'); updateTopBarValues(); return;
      }

      if (k === 'g' && !isVictoryPhase(session.defense.phase)) {
        if (e.shiftKey) {
          const cnt = resetArmyToAuto();
          playSfx('playClick');
          ctx.toast(cnt > 0 ? `Przywrócono Auto AI dla ${cnt} żołnierzy.` : 'Zbiórka wyłączona.', 'info');
        } else {
          rallyMode = !rallyMode;
          session.commandingMoveUnitId = null;
          playSfx('playClick');
        }
        syncCmdBanner();
        updateTopBarValues();
        return;
      }

      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      keysDown.add(k);

      if (session.defense.phase === 'active') {
        const powerByKey = { q: 'arrow_volley', e: 'war_horn', f: 'emergency_repair' };
        if (powerByKey[k]) {
          const r = sil.triggerKingPower(session, powerByKey[k], simCallbacks);
          if (r.ok) { ctx.toast(r.msg, 'ok'); updateTopBarValues(); updateDockAffordability(); }
          else { playSfx('playError'); ctx.toast(r.reason, 'warn'); }
        }
        return;
      }

      if (isVictoryPhase(session.defense.phase)) return;
      if (k === 'r') { session.buildDir = session.buildDir === 1 ? -1 : 1; playSfx('playClick'); renderDock(); }
      else if (k === '1') { session.tool = 'build'; rallyMode = false; renderDock(); }
      else if (k === '2') { session.tool = 'terrain'; rallyMode = false; renderDock(); }
      else if (k === '3') { session.tool = 'units'; rallyMode = false; renderDock(); }
      else if (k === '4') { session.tool = 'salvage'; rallyMode = false; renderDock(); }
    });

    ctx.on(document, 'keyup', (e) => { keysDown.delete(String(e.key || '').toLowerCase()); });

    ctx.addCleanup(() => {
      destroyed = true;
      if (powerFlashTimer) { window.clearTimeout(powerFlashTimer); powerFlashTimer = null; }
      if (session && session.defense.phase !== 'defeat') sil.saveAutosave(session);
      music.destroy(); teardownMenu(); teardownGameplay();
    });

    if (initialSavedData && sil.getAutosaveSummary()) {
      const resumed = sil.loadAutosave();
      if (resumed.ok && resumed.session) startGameplay(resumed.session);
      else openMainMenu(null);
    } else {
      openMainMenu(null);
    }

    return {
      pause() { if (loop) loop.pause(); music.setPaused(true); },
      resume() { if (loop) loop.resume(); music.setPaused(false); },
      getSaveData() {
        if (!session || session.defense.phase === 'defeat' || isVictoryPhase(session.defense.phase)) return null;
        sil.saveAutosave(session);
        return { data: { autosave: true }, summary: `Fala ${session.defense.waveNumber}/${sil.FINAL_WAVE} · Ludzie: ${session.units.length} · Złoto: ${Math.floor(session.resources.gold)}` };
      },
      unmount() {
        destroyed = true;
        if (powerFlashTimer) { window.clearTimeout(powerFlashTimer); powerFlashTimer = null; }
        if (session && session.defense.phase !== 'defeat') sil.saveAutosave(session);
        music.destroy(); teardownMenu(); teardownGameplay();
      }
    };
  }

  // =========================================================================
  // 10. REJESTRACJA W UNIWERSALNYM SILNIKU GIER (window.GameEngine)
  // =========================================================================
  GameEngine.register(GAME_ID, {
    _instance: null,

    mount(ctx, savedData) {
      ctx.setHudConfig({ showScore: true, showTime: true, showMoves: true, showBest: true });
      ctx.input.showTouchPad(false);
      ctx.setUndoAvailable(false);
      ctx.setHintAvailable(false);
      ctx.setSubbar(null);

      ctx.board.innerHTML = '<div class="mg-empty">Ładowanie modułów Średniowiecznej Kolonii Króla v10.2...</div>';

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
