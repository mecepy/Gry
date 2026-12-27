/* ==========================================================================
   MECEPY GRY — Średniowieczna Kolonia Króla: Główny Kontroler Modułu
   Plik: gra-kolonia.js (Etap 3/3 v9.5 — 3 Poziomy Grafiki: Słaba / Średnia /
   Maksymalna Ultra + 47 Wrogów T1-T4, 17 Klas, 19 Budowli, Finał Fali 30)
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
  const STYLE_ID = 'kol-v6-forged-styles';
  const CACHE_VER = '17';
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
      <svg width="46" height="46" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="kolCrestGold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#fef08a"/>
            <stop offset="48%" stop-color="#eab308"/>
            <stop offset="100%" stop-color="#92400e"/>
          </linearGradient>
        </defs>
        <path d="M32 5L54 14V31C54 45.2 44.3 54.6 32 59C19.7 54.6 10 45.2 10 31V14L32 5Z" fill="#0d121d" stroke="url(#kolCrestGold)" stroke-width="2.4"/>
        <path d="M32 10.5L49 17.5V30.8C49 41.8 41.4 49.3 32 53C22.6 49.3 15 41.8 15 30.8V17.5L32 10.5Z" fill="rgba(234,179,8,0.08)" stroke="rgba(254,240,138,0.28)" stroke-width="1"/>
        <path d="M20 39L18 24L26 30L32 20L38 30L46 24L44 39H20Z" fill="url(#kolCrestGold)"/>
        <rect x="20" y="41.5" width="24" height="3.2" rx="1" fill="#fde047"/>
      </svg>
    `;
  }

  // =========================================================================
  // 3. STYLE CSS — CIEMNE KUTE ŻELAZO, MOSIĄDZ, SELEKTOR GRAFIKI I EPILOG
  // =========================================================================
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .kol-shell {
        --kol-gold: #e6b85c;
        --kol-gold-hi: #fde68a;
        --kol-text: #efe9dc;
        --kol-muted: #98a2b3;

        position: relative;
        width: 100%;
        height: min(79vh, 700px);
        min-height: 550px;
        border-radius: 6px;
        overflow: hidden;
        background: #060910;
        color: var(--kol-text);
        font-family: 'Inter', system-ui, -apple-system, sans-serif;
        user-select: none;
        box-sizing: border-box;
        border: 1px solid rgba(230, 184, 92, 0.28);
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.72), inset 0 0 0 1px rgba(255, 255, 255, 0.04);
      }
      .kol-shell * { box-sizing: border-box; }
      :fullscreen .kol-shell, :-webkit-full-screen .kol-shell {
        height: 100vh !important;
        max-height: none !important;
        border-radius: 0;
        border: 0;
      }

      .kol-bg-host { position: absolute; inset: 0; z-index: 1; }
      .kol-bg-host canvas { width: 100% !important; height: 100% !important; border-radius: 0 !important; display: block; }
      .kol-menu-vignette {
        position: absolute; inset: 0; z-index: 2; pointer-events: none;
        background:
          linear-gradient(90deg, rgba(6, 8, 14, 0.94) 0%, rgba(7, 10, 17, 0.78) 33%, rgba(7, 10, 17, 0.22) 64%, rgba(6, 8, 14, 0.38) 100%),
          linear-gradient(180deg, rgba(6, 8, 14, 0.52) 0%, rgba(6, 8, 14, 0) 18%, rgba(6, 8, 14, 0) 80%, rgba(6, 8, 14, 0.78) 100%);
      }

      .kol-title-stage {
        position: absolute; inset: 0; z-index: 10;
        display: flex; align-items: stretch; justify-content: space-between;
        padding: 28px 34px 22px; gap: 24px;
      }
      .kol-title-left {
        width: 340px; max-width: 100%;
        display: flex; flex-direction: column; justify-content: space-between; z-index: 12;
      }
      .kol-brand-block { display: flex; flex-direction: column; gap: 10px; }
      .kol-brand-kicker {
        display: inline-flex; align-items: center; gap: 8px;
        font-size: 0.67rem; font-weight: 700; letter-spacing: 0.24em;
        text-transform: uppercase; color: var(--kol-gold); opacity: 0.9;
      }
      .kol-brand-kicker::before { content: ''; width: 18px; height: 1px; background: var(--kol-gold); }
      .kol-brand-row { display: flex; align-items: center; gap: 13px; }
      .kol-logo-main {
        margin: 0; font-family: 'Space Grotesk', Georgia, serif;
        font-size: 1.78rem; font-weight: 700; line-height: 1.04;
        letter-spacing: 0.04em; text-transform: uppercase;
        background: linear-gradient(180deg, #fffbeb 0%, #f5cf74 52%, #b57a28 100%);
        -webkit-background-clip: text; -webkit-text-fill-color: transparent;
        filter: drop-shadow(0 4px 16px rgba(0, 0, 0, 0.85));
      }
      .kol-logo-pre {
        display: block; font-size: 0.74rem; font-weight: 700;
        letter-spacing: 0.28em; text-transform: uppercase; color: #cbd5e1; margin-bottom: 3px;
      }
      .kol-ornament-line {
        height: 1px; width: 220px;
        background: linear-gradient(90deg, var(--kol-gold) 0%, rgba(230, 184, 92, 0.25) 65%, transparent 100%);
        position: relative; margin-top: 2px;
      }
      .kol-ornament-line::before {
        content: ''; position: absolute; left: 0; top: -2.5px;
        width: 6px; height: 6px; background: var(--kol-gold-hi); transform: rotate(45deg);
      }

      .kol-vmenu { display: flex; flex-direction: column; gap: 4px; margin: 14px 0; }
      .kol-vitem {
        position: relative; display: flex; align-items: center; gap: 12px; width: 100%;
        padding: 11px 14px 11px 16px;
        background: linear-gradient(90deg, rgba(20, 26, 40, 0.55) 0%, rgba(20, 26, 40, 0) 100%);
        border: 0; border-left: 2px solid transparent; color: #d6d0c4;
        text-align: left; cursor: pointer; transition: all 0.16s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .kol-vitem::before {
        content: ''; width: 6px; height: 6px;
        border: 1.5px solid rgba(230, 184, 92, 0.45);
        transform: rotate(45deg); flex-shrink: 0; transition: all 0.16s ease;
      }
      .kol-vitem:hover, .kol-vitem.is-active {
        color: #fffbeb; border-left-color: var(--kol-gold-hi);
        background: linear-gradient(90deg, rgba(230, 184, 92, 0.22) 0%, rgba(230, 184, 92, 0.04) 68%, transparent 100%);
        padding-left: 22px;
      }
      .kol-vitem:hover::before, .kol-vitem.is-active::before {
        background: var(--kol-gold-hi); border-color: var(--kol-gold-hi);
        box-shadow: 0 0 10px rgba(253, 230, 138, 0.8);
      }
      .kol-vitem.is-primary {
        color: #fef3c7;
        background: linear-gradient(90deg, rgba(217, 119, 6, 0.26) 0%, rgba(217, 119, 6, 0.04) 75%, transparent 100%);
        border-left-color: var(--kol-gold);
      }
      .kol-vitem-label {
        font-family: 'Space Grotesk', 'Inter', sans-serif;
        font-size: 0.96rem; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; display: block;
      }
      .kol-vitem-sub { display: block; font-size: 0.71rem; color: #98a2b3; margin-top: 2px; }
      .kol-vitem.is-primary .kol-vitem-sub { color: #fde68a; opacity: 0.85; }
      .kol-title-foot { display: flex; flex-direction: column; gap: 4px; font-size: 0.71rem; color: rgba(203, 213, 225, 0.58); }
      .kol-title-foot strong { color: var(--kol-gold); font-weight: 600; }

      .kol-drawer {
        flex: 1; max-width: 575px; align-self: stretch;
        display: flex; flex-direction: column;
        background: linear-gradient(180deg, rgba(11, 15, 24, 0.94) 0%, rgba(8, 11, 18, 0.97) 100%);
        border: 1px solid rgba(230, 184, 92, 0.34); border-radius: 4px;
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(254, 240, 138, 0.14);
        backdrop-filter: blur(10px); overflow: hidden;
        animation: kolDrawerIn 0.2s cubic-bezier(0.22, 1, 0.36, 1);
      }
      @keyframes kolDrawerIn { from { opacity: 0; transform: translateX(18px); } to { opacity: 1; transform: translateX(0); } }
      .kol-drawer-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 14px 18px; border-bottom: 1px solid rgba(230, 184, 92, 0.22);
        background: linear-gradient(90deg, rgba(230, 184, 92, 0.10), transparent);
      }
      .kol-drawer-title {
        margin: 0; font-family: 'Space Grotesk', sans-serif;
        font-size: 0.96rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--kol-gold-hi);
      }
      .kol-drawer-body { flex: 1; overflow-y: auto; padding: 15px 18px; display: flex; flex-direction: column; gap: 13px; }
      .kol-drawer-foot {
        padding: 12px 18px; border-top: 1px solid rgba(230, 184, 92, 0.2);
        background: rgba(6, 9, 15, 0.75);
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
      }
      .kol-sec-label {
        font-size: 0.68rem; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase;
        color: var(--kol-gold); display: flex; align-items: center; gap: 8px;
      }
      .kol-sec-label::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, rgba(230, 184, 92, 0.32), transparent); }

      .kol-btn {
        display: inline-flex; align-items: center; justify-content: center; gap: 6px;
        padding: 8px 14px; border-radius: 3px;
        border: 1px solid rgba(214, 180, 114, 0.32);
        background: linear-gradient(180deg, #1b2232 0%, #111622 100%);
        color: #efe9dc; font-size: 0.79rem; font-weight: 700; letter-spacing: 0.03em;
        cursor: pointer; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08); transition: all 0.13s ease;
      }
      .kol-btn:hover:not(:disabled) {
        border-color: var(--kol-gold-hi);
        background: linear-gradient(180deg, #273146 0%, #171e2e 100%); color: #ffffff;
      }
      .kol-btn:disabled { opacity: 0.4; cursor: not-allowed; }
      .kol-btn.is-muted { opacity: 0.52; border-color: rgba(148, 163, 184, 0.2); }
      .kol-btn.is-active {
        border-color: var(--kol-gold-hi);
        background: linear-gradient(180deg, rgba(230, 184, 92, 0.30), rgba(180, 83, 9, 0.22));
        color: #fffbeb;
      }
      .kol-btn-gold {
        background: linear-gradient(180deg, #eab308 0%, #b45309 100%);
        border-color: #fef08a; color: #0b0e14; text-transform: uppercase; letter-spacing: 0.06em;
        box-shadow: 0 4px 18px rgba(217, 119, 6, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.45);
      }
      .kol-btn-gold:hover:not(:disabled) { background: linear-gradient(180deg, #facc15 0%, #d97706 100%); color: #06080d; }
      .kol-btn-red {
        background: linear-gradient(180deg, #dc2626 0%, #881337 100%);
        border-color: rgba(254, 202, 202, 0.6); color: #fff1f2; text-transform: uppercase; letter-spacing: 0.05em;
      }
      .kol-btn-red:hover:not(:disabled) { background: linear-gradient(180deg, #ef4444 0%, #9f1239 100%); border-color: #fecaca; }
      .kol-btn-green {
        background: linear-gradient(180deg, #10b981 0%, #047857 100%);
        border-color: rgba(167, 243, 208, 0.65); color: #ecfdf5;
      }
      .kol-btn-sm { padding: 5px 10px; font-size: 0.74rem; }
      .kol-btn-xs { padding: 4px 8px; font-size: 0.71rem; }

      .kol-size-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
      .kol-preset-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .kol-diff-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
      .kol-opt-card {
        position: relative; padding: 9px 10px; border-radius: 3px;
        border: 1px solid rgba(148, 163, 184, 0.2); background: rgba(19, 25, 39, 0.72);
        color: #e2e8f0; text-align: left; cursor: pointer;
        display: flex; flex-direction: column; gap: 3px; transition: all 0.13s ease;
      }
      .kol-opt-card:hover { border-color: rgba(230, 184, 92, 0.65); }
      .kol-opt-card.is-selected {
        background: linear-gradient(180deg, rgba(230, 184, 92, 0.18), rgba(230, 184, 92, 0.06));
        border-color: var(--kol-gold-hi); box-shadow: inset 0 0 0 1px rgba(253, 230, 138, 0.22);
      }
      .kol-opt-card strong { font-size: 0.79rem; color: #fffbeb; }
      .kol-opt-card span { font-size: 0.69rem; color: #94a3b8; line-height: 1.3; }

      /* Selektor jakości grafiki (Słaba / Średnia / Maksymalna Ultra) */
      .kol-qual-box {
        display: flex; flex-direction: column; gap: 7px;
        padding: 10px 11px; border-radius: 3px;
        background: rgba(19, 25, 39, 0.72); border: 1px solid rgba(230, 184, 92, 0.26);
      }
      .kol-qual-head {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        font-size: 0.8rem; color: #f8fafc; font-weight: 700;
      }
      .kol-qual-grid {
        display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px;
      }
      .kol-qual-btn {
        padding: 7px 6px; border-radius: 3px;
        border: 1px solid rgba(148, 163, 184, 0.24);
        background: rgba(11, 15, 24, 0.82); color: #cbd5e1;
        font-size: 0.74rem; font-weight: 700; text-align: center;
        cursor: pointer; transition: all 0.14s ease;
      }
      .kol-qual-btn:hover { border-color: var(--kol-gold); color: #ffffff; }
      .kol-qual-btn.is-active {
        border-color: var(--kol-gold-hi);
        background: linear-gradient(180deg, rgba(230, 184, 92, 0.30), rgba(180, 83, 9, 0.22));
        color: #fffbeb;
        box-shadow: inset 0 0 0 1px rgba(253, 230, 138, 0.25);
      }
      .kol-qual-btn[data-set-quality="ultra"].is-active {
        border-color: #38bdf8;
        background: linear-gradient(180deg, rgba(56, 189, 248, 0.28), rgba(109, 40, 217, 0.28));
        color: #e0f2fe;
        box-shadow: 0 0 14px rgba(56, 189, 248, 0.28), inset 0 0 0 1px rgba(186, 230, 253, 0.32);
      }
      .kol-qual-desc {
        font-size: 0.71rem; color: #94a3b8; line-height: 1.35;
      }

      .kol-row {
        display: flex; align-items: center; justify-content: space-between; gap: 12px;
        padding: 9px 11px; border-radius: 3px;
        background: rgba(19, 25, 39, 0.62); border: 1px solid rgba(148, 163, 184, 0.14);
        font-size: 0.8rem; color: #e2e8f0;
      }
      .kol-input, .kol-select {
        padding: 6px 10px; border-radius: 3px;
        border: 1px solid rgba(230, 184, 92, 0.34); background: #070a12; color: #fef3c7;
        font-family: 'Space Grotesk', monospace; font-size: 0.8rem;
      }
      .kol-input { letter-spacing: 0.06em; width: 155px; }
      .kol-select { font-family: inherit; cursor: pointer; padding: 5px 8px; font-size: 0.74rem; max-width: 170px; }

      .kol-switch { position: relative; width: 38px; height: 20px; flex-shrink: 0; }
      .kol-switch input { opacity: 0; width: 0; height: 0; position: absolute; }
      .kol-switch-track {
        position: absolute; inset: 0; border-radius: 2px; background: #1e293b;
        border: 1px solid rgba(148, 163, 184, 0.35); cursor: pointer; transition: all 0.15s ease;
      }
      .kol-switch-track::after {
        content: ''; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px;
        border-radius: 1px; background: #94a3b8; transition: transform 0.15s ease, background 0.15s ease;
      }
      .kol-switch input:checked + .kol-switch-track { background: rgba(230, 184, 92, 0.25); border-color: var(--kol-gold-hi); }
      .kol-switch input:checked + .kol-switch-track::after { transform: translateX(18px); background: var(--kol-gold-hi); }

      .kol-range {
        -webkit-appearance: none; appearance: none; width: 146px; height: 5px;
        background: #1e293b; border: 1px solid rgba(230, 184, 92, 0.3); border-radius: 2px; outline: none;
      }
      .kol-range::-webkit-slider-thumb {
        -webkit-appearance: none; appearance: none; width: 13px; height: 16px;
        background: linear-gradient(180deg, #fde68a, #d97706); border: 1px solid #fffbeb; border-radius: 2px; cursor: pointer;
      }

      .kol-dlc-list { display: flex; flex-direction: column; gap: 8px; }
      .kol-dlc-row {
        padding: 10px 12px; border-radius: 3px;
        border: 1px solid rgba(148, 163, 184, 0.18); background: rgba(19, 25, 39, 0.68);
        display: flex; gap: 11px; align-items: flex-start;
      }
      .kol-dlc-row.is-unlocked { border-color: rgba(52, 211, 153, 0.48); background: rgba(16, 185, 129, 0.08); }

      .kol-canvas-host { position: absolute; inset: 0; width: 100%; height: 100%; }
      .kol-canvas-host canvas { width: 100% !important; height: 100% !important; border-radius: 0 !important; display: block; cursor: crosshair; }
      .kol-play-vignette {
        position: absolute; inset: 0; z-index: 15; pointer-events: none;
        box-shadow: inset 0 28px 42px -18px rgba(4, 7, 13, 0.72), inset 0 -46px 54px -18px rgba(4, 7, 13, 0.8);
      }

      .kol-topbar {
        position: absolute; top: 0; left: 0; right: 0; z-index: 25;
        display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
        padding: 7px 12px;
        background: linear-gradient(180deg, rgba(8, 11, 18, 0.94) 0%, rgba(12, 16, 26, 0.84) 100%);
        border-bottom: 1px solid rgba(230, 184, 92, 0.30);
        box-shadow: 0 6px 24px rgba(0, 0, 0, 0.52); backdrop-filter: blur(8px);
      }
      .kol-res-strip {
        display: inline-flex; align-items: center;
        background: rgba(7, 10, 16, 0.72); border: 1px solid rgba(230, 184, 92, 0.22);
        border-radius: 3px; overflow: hidden;
      }
      .kol-res-cell {
        display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px;
        font-size: 0.79rem; font-weight: 700; font-variant-numeric: tabular-nums;
        color: #f8fafc; border-right: 1px solid rgba(148, 163, 184, 0.14);
      }
      .kol-res-cell:last-child { border-right: 0; }
      .kol-res-cell .kol-rate { font-size: 0.66rem; font-weight: 600; color: #34d399; }
      .kol-res-cell.is-low { background: rgba(185, 28, 28, 0.38); color: #fecaca; }

      .kol-wave-bar, .kol-top-right { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .kol-wave-crest {
        display: inline-flex; align-items: center; gap: 7px; padding: 4px 11px;
        border-radius: 3px; background: rgba(230, 184, 92, 0.12);
        border: 1px solid rgba(230, 184, 92, 0.42); color: var(--kol-gold-hi);
        font-family: 'Space Grotesk', sans-serif; font-size: 0.78rem; font-weight: 700;
        letter-spacing: 0.04em; text-transform: uppercase; font-variant-numeric: tabular-nums;
      }
      .kol-wave-crest.is-active {
        background: linear-gradient(180deg, rgba(220, 38, 38, 0.82), rgba(136, 19, 55, 0.85));
        border-color: #fca5a5; color: #ffffff; animation: kolPulse 1.5s infinite ease-in-out;
      }
      .kol-wave-crest.is-breather {
        background: linear-gradient(180deg, rgba(16, 185, 129, 0.72), rgba(4, 120, 87, 0.8));
        border-color: #a7f3d0; color: #ecfdf5; animation: none;
      }
      .kol-wave-crest.is-victory {
        background: linear-gradient(180deg, rgba(234, 179, 8, 0.90), rgba(180, 83, 9, 0.92));
        border-color: #fef08a; color: #0b0e14; animation: none;
      }
      @keyframes kolPulse {
        0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.45); }
        50% { box-shadow: 0 0 0 6px rgba(239, 68, 68, 0); }
      }

      .kol-queue-pill {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 3px 8px; border-radius: 3px;
        background: rgba(217, 119, 6, 0.18); border: 1px solid rgba(251, 191, 36, 0.45);
        color: #fde68a; font-size: 0.72rem; font-weight: 700; font-variant-numeric: tabular-nums;
      }

      .kol-epilogue-bar {
        position: absolute; bottom: 18px; left: 50%; transform: translateX(-50%);
        width: min(820px, calc(100% - 28px)); z-index: 35;
        padding: 12px 18px; border-radius: 4px;
        background: linear-gradient(180deg, rgba(13, 18, 32, 0.96) 0%, rgba(8, 11, 18, 0.98) 100%);
        border: 1.5px solid rgba(253, 224, 71, 0.65);
        box-shadow: 0 18px 48px rgba(0, 0, 0, 0.84), inset 0 1px 0 rgba(254, 240, 138, 0.25);
        display: none; align-items: center; justify-content: space-between; gap: 14px;
      }
      .kol-epilogue-txt { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
      .kol-epilogue-kicker {
        font-family: 'Space Grotesk', sans-serif; font-size: 0.68rem; font-weight: 800;
        letter-spacing: 0.18em; text-transform: uppercase; color: #fde047;
      }
      .kol-epilogue-msg { font-size: 0.86rem; font-weight: 700; color: #f8fafc; line-height: 1.3; }

      .kol-quest-box {
        position: absolute; top: 54px; left: 12px; z-index: 22; width: 258px;
        padding: 9px 12px;
        background: linear-gradient(90deg, rgba(8, 11, 18, 0.88) 0%, rgba(8, 11, 18, 0.62) 100%);
        border-left: 2px solid var(--kol-gold); backdrop-filter: blur(4px);
      }
      .kol-quest-head {
        display: flex; align-items: center; justify-content: space-between;
        font-family: 'Space Grotesk', sans-serif; font-size: 0.71rem; font-weight: 700;
        letter-spacing: 0.12em; text-transform: uppercase; color: var(--kol-gold-hi); margin-bottom: 6px;
      }
      .kol-x-btn { background: transparent; border: 0; color: #94a3b8; font-size: 1rem; line-height: 1; cursor: pointer; padding: 0 3px; }
      .kol-x-btn:hover { color: #ffffff; }
      .kol-quest-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; font-size: 0.72rem; color: #e2e8f0; }
      .kol-quest-list li { display: flex; align-items: center; gap: 6px; }
      .kol-quest-list li::before { content: ''; width: 5px; height: 5px; border: 1px solid var(--kol-gold); transform: rotate(45deg); flex-shrink: 0; }
      .kol-quest-list li.is-done { color: #6ee7b7; text-decoration: line-through; opacity: 0.7; }
      .kol-quest-list li.is-done::before { background: #34d399; border-color: #34d399; }

      .kol-cmd-banner {
        position: absolute; top: 54px; left: 50%; transform: translateX(-50%); z-index: 28;
        padding: 6px 14px; border-radius: 3px;
        background: rgba(217, 119, 6, 0.94); border: 1px solid #fef08a; color: #090d16;
        font-size: 0.78rem; font-weight: 800; letter-spacing: 0.03em;
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.6); pointer-events: none;
        display: none;
      }

      .kol-inspector {
        position: absolute; top: 54px; right: 12px; z-index: 27;
        width: 344px; max-width: calc(100% - 24px); max-height: calc(100% - 205px);
        overflow-y: auto;
        padding: 12px 13px; border-radius: 4px;
        background: linear-gradient(180deg, rgba(12, 16, 26, 0.96) 0%, rgba(8, 11, 18, 0.98) 100%);
        border: 1px solid rgba(230, 184, 92, 0.48);
        box-shadow: 0 16px 42px rgba(0, 0, 0, 0.75), inset 0 1px 0 rgba(254, 240, 138, 0.16);
        backdrop-filter: blur(10px);
        display: none; flex-direction: column; gap: 9px;
      }
      .kol-inspector.is-enemy {
        border-color: rgba(248, 113, 113, 0.65);
        box-shadow: 0 16px 42px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(254, 202, 202, 0.16);
      }
      .kol-insp-head {
        display: flex; align-items: center; gap: 10px;
        padding-bottom: 8px; border-bottom: 1px solid rgba(230, 184, 92, 0.18);
      }
      .kol-inspector.is-enemy .kol-insp-head { border-bottom-color: rgba(248, 113, 113, 0.25); }
      .kol-insp-portrait {
        width: 56px; height: 56px; flex-shrink: 0; border-radius: 3px;
        background: radial-gradient(circle, #1e293b 0%, #090c14 100%);
        border: 1px solid rgba(230, 184, 92, 0.36);
        display: flex; align-items: center; justify-content: center;
      }
      .kol-inspector.is-enemy .kol-insp-portrait {
        background: radial-gradient(circle, #3b1020 0%, #0c070c 100%);
        border-color: rgba(248, 113, 113, 0.55);
      }
      .kol-insp-portrait img { width: 50px; height: 50px; display: block; }
      .kol-insp-title-box { flex: 1; min-width: 0; }
      .kol-insp-badge {
        display: inline-block; font-size: 0.64rem; font-weight: 800; letter-spacing: 0.08em;
        text-transform: uppercase; padding: 1px 6px; border-radius: 2px; margin-bottom: 3px;
        background: rgba(230, 184, 92, 0.16); color: var(--kol-gold-hi);
      }
      .kol-inspector.is-enemy .kol-insp-badge { background: rgba(239, 68, 68, 0.22); color: #fca5a5; }
      .kol-tier-badge {
        display: inline-block; margin-left: 5px; font-size: 0.62rem; font-weight: 800;
        padding: 1px 5px; border-radius: 2px; text-transform: uppercase;
        background: rgba(232, 121, 249, 0.22); color: #f5d0fe; border: 1px solid rgba(232, 121, 249, 0.45);
      }
      .kol-insp-name {
        margin: 0; font-family: 'Space Grotesk', sans-serif; font-size: 0.96rem; font-weight: 700;
        color: #f8fafc; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .kol-insp-sub { font-size: 0.72rem; color: #7dd3fc; margin-top: 2px; font-weight: 600; }

      .kol-stat-bars { display: flex; flex-direction: column; gap: 5px; }
      .kol-sbar { display: flex; flex-direction: column; gap: 2px; }
      .kol-sbar-top {
        display: flex; justify-content: space-between; align-items: center;
        font-size: 0.70rem; color: #cbd5e1; font-variant-numeric: tabular-nums;
      }
      .kol-sbar-top strong { color: #f8fafc; }
      .kol-sbar-track {
        height: 6px; width: 100%; border-radius: 2px; overflow: hidden;
        background: rgba(30, 41, 59, 0.9); border: 1px solid rgba(148, 163, 184, 0.18);
      }
      .kol-sbar-fill { height: 100%; border-radius: 1px; transition: width 0.2s ease; }

      .kol-task-list {
        list-style: none; margin: 0; padding: 6px 8px;
        border-radius: 3px; background: rgba(7, 10, 18, 0.78);
        border: 1px solid rgba(148, 163, 184, 0.16);
        display: flex; flex-direction: column; gap: 4px;
      }
      .kol-task-item { display: flex; align-items: center; gap: 7px; font-size: 0.71rem; line-height: 1.3; color: #cbd5e1; }
      .kol-task-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; background: #64748b; }
      .kol-task-item.is-active { color: #fef08a; font-weight: 700; }
      .kol-task-item.is-active .kol-task-dot { background: #38bdf8; box-shadow: 0 0 8px rgba(56, 189, 248, 0.9); }
      .kol-task-item.is-standby { color: #94a3b8; opacity: 0.85; }
      .kol-task-item.is-standby .kol-task-dot { background: #475569; border: 1px solid #94a3b8; }

      .kol-skin-grid {
        display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 5px;
      }
      .kol-skin-btn {
        position: relative; padding: 4px 2px 3px; border-radius: 3px;
        border: 1px solid rgba(148, 163, 184, 0.22);
        background: radial-gradient(circle, #182136 0%, #090c14 100%);
        color: #cbd5e1; cursor: pointer;
        display: flex; flex-direction: column; align-items: center; gap: 2px;
        transition: all 0.13s ease;
      }
      .kol-skin-btn:hover:not(:disabled) { border-color: var(--kol-gold); transform: translateY(-1px); }
      .kol-skin-btn.is-active {
        border-color: var(--kol-gold-hi);
        background: linear-gradient(180deg, rgba(230, 184, 92, 0.26), rgba(180, 83, 9, 0.16));
        box-shadow: inset 0 0 0 1px rgba(253, 230, 138, 0.35);
      }
      .kol-skin-btn.is-locked { opacity: 0.48; cursor: not-allowed; }
      .kol-skin-btn img { width: 40px; height: 40px; display: block; }
      .kol-skin-lbl {
        font-size: 0.58rem; font-weight: 700; line-height: 1.1; text-align: center;
        max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      }
      .kol-skin-lock {
        position: absolute; inset: 0; background: rgba(6, 9, 16, 0.68);
        display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px;
        color: #fbbf24; font-size: 0.58rem; font-weight: 800; border-radius: 2px;
      }

      .kol-perk-box {
        font-size: 0.70rem; line-height: 1.35; color: #a7f3d0;
        padding: 5px 8px; border-radius: 3px;
        background: rgba(16, 185, 129, 0.12); border-left: 2px solid #34d399;
      }

      .kol-insp-desc {
        font-size: 0.73rem; line-height: 1.42; color: #d6d0c4;
        padding: 7px 9px; border-radius: 3px;
        background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(148, 163, 184, 0.14);
      }
      .kol-insp-tip {
        font-size: 0.71rem; line-height: 1.4; color: #fde68a;
        padding: 6px 9px; border-radius: 3px;
        background: rgba(217, 119, 6, 0.12); border-left: 2px solid var(--kol-gold);
      }
      .kol-inspector.is-enemy .kol-insp-tip {
        color: #a7f3d0; background: rgba(16, 185, 129, 0.10); border-left-color: #34d399;
      }
      .kol-insp-orders { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px; }
      .kol-insp-actions { display: flex; flex-direction: column; gap: 6px; padding-top: 4px; border-top: 1px solid rgba(230, 184, 92, 0.16); }

      .kol-cam-pad { position: absolute; right: 12px; bottom: 130px; z-index: 23; display: flex; gap: 4px; }

      .kol-dock {
        position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%);
        width: min(980px, calc(100% - 20px)); z-index: 26;
        padding: 8px 11px; border-radius: 4px;
        background: linear-gradient(180deg, rgba(13, 18, 30, 0.94) 0%, rgba(8, 11, 18, 0.97) 100%);
        border: 1px solid rgba(230, 184, 92, 0.34);
        box-shadow: 0 14px 40px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(254, 240, 138, 0.14);
        backdrop-filter: blur(8px); display: flex; flex-direction: column; gap: 7px;
      }
      .kol-dock-top {
        display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
        padding-bottom: 6px; border-bottom: 1px solid rgba(230, 184, 92, 0.16);
      }
      .kol-tool-bar, .kol-cat-bar { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
      .kol-tool-btn {
        display: inline-flex; align-items: center; gap: 5px; padding: 5px 10px;
        border-radius: 3px; border: 1px solid rgba(148, 163, 184, 0.22);
        background: rgba(20, 26, 40, 0.85); color: #cbd5e1;
        font-size: 0.76rem; font-weight: 700; cursor: pointer; transition: all 0.12s ease;
      }
      .kol-tool-btn kbd {
        font-family: 'Space Grotesk', monospace; font-size: 0.65rem; padding: 1px 4px; border-radius: 2px;
        background: rgba(0, 0, 0, 0.45); border: 1px solid rgba(255, 255, 255, 0.15); color: #94a3b8;
      }
      .kol-tool-btn:hover:not(:disabled) { border-color: var(--kol-gold); color: #ffffff; }
      .kol-tool-btn.is-active {
        background: linear-gradient(180deg, rgba(230, 184, 92, 0.28), rgba(180, 83, 9, 0.2));
        border-color: var(--kol-gold-hi); color: #fffbeb;
      }
      .kol-tool-btn.is-active kbd { color: var(--kol-gold-hi); border-color: rgba(253, 230, 138, 0.45); }
      .kol-tool-btn:disabled { opacity: 0.38; cursor: not-allowed; }

      .kol-cat-chip {
        padding: 4px 9px; border-radius: 2px; border: 1px solid transparent; background: transparent;
        color: #94a3b8; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; cursor: pointer;
      }
      .kol-cat-chip:hover { color: #f8fafc; }
      .kol-cat-chip.is-active { color: var(--kol-gold-hi); border-bottom-color: var(--kol-gold-hi); background: rgba(230, 184, 92, 0.1); }

      .kol-cards-row { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; }
      .kol-slot {
        position: relative; flex: 0 0 auto; min-width: 142px; padding: 6px 8px;
        border-radius: 3px; border: 1px solid rgba(148, 163, 184, 0.2);
        background: linear-gradient(180deg, rgba(26, 33, 50, 0.85) 0%, rgba(14, 18, 29, 0.94) 100%);
        color: #f8fafc; display: flex; align-items: center; gap: 8px;
        text-align: left; cursor: pointer; transition: all 0.12s ease;
      }
      .kol-slot:hover:not(:disabled) { border-color: var(--kol-gold); background: linear-gradient(180deg, rgba(36, 45, 66, 0.92) 0%, rgba(19, 25, 39, 0.96) 100%); }
      .kol-slot.is-selected {
        border-color: var(--kol-gold-hi);
        background: linear-gradient(180deg, rgba(230, 184, 92, 0.22) 0%, rgba(180, 83, 9, 0.14) 100%);
        box-shadow: inset 0 0 0 1px rgba(253, 230, 138, 0.28);
      }
      .kol-slot.is-locked { opacity: 0.45; cursor: not-allowed; }
      .kol-slot.is-poor:not(.is-locked) { border-color: rgba(248, 113, 113, 0.34); }
      .kol-slot-thumb {
        position: relative; width: 38px; height: 38px; border-radius: 2px;
        background: radial-gradient(circle, #182136 0%, #090c14 100%);
        border: 1px solid rgba(230, 184, 92, 0.22);
        display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      }
      .kol-slot-thumb img { width: 34px; height: 34px; display: block; }
      .kol-slot-lock {
        position: absolute; inset: 0; background: rgba(6, 9, 16, 0.68);
        display: flex; align-items: center; justify-content: center; color: #fbbf24;
      }
      .kol-slot-info { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
      .kol-slot-name { font-size: 0.76rem; font-weight: 700; white-space: nowrap; color: #f8fafc; }
      .kol-slot-cost { display: inline-flex; align-items: center; gap: 6px; font-size: 0.69rem; color: #cbd5e1; }
      .kol-slot-cost span { display: inline-flex; align-items: center; gap: 2px; }

      .kol-dock-status {
        font-size: 0.72rem; color: #98a2b3;
        display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      }
      .kol-dock-status strong { color: var(--kol-gold-hi); }

      .kol-modal-bg {
        position: absolute; inset: 0; z-index: 50;
        background: rgba(4, 6, 12, 0.80); backdrop-filter: blur(6px);
        display: flex; align-items: center; justify-content: center; padding: 18px;
      }
      .kol-modal-card {
        width: 100%; max-width: 480px;
        background: linear-gradient(180deg, #101522 0%, #090c14 100%);
        border: 1px solid rgba(230, 184, 92, 0.42); border-radius: 4px;
        box-shadow: 0 26px 64px rgba(0, 0, 0, 0.84), inset 0 1px 0 rgba(254, 240, 138, 0.16);
        overflow: hidden; display: flex; flex-direction: column;
      }

      @media (max-width: 860px) {
        .kol-title-stage { flex-direction: column; padding: 18px; overflow-y: auto; }
        .kol-title-left { width: 100%; }
        .kol-drawer { max-width: 100%; }
        .kol-size-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .kol-preset-grid, .kol-diff-grid { grid-template-columns: 1fr; }
        .kol-quest-box { display: none; }
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 4. ŻYWA DIORAMA 2D W TLE MENU GŁÓWNEGO (REAGUJE NA SŁABA / ŚREDNIA / ULTRA)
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

        if (q === 'ultra') {
          g.save();
          g.globalCompositeOperation = 'lighter';
          for (let r = 0; r < 4; r++) {
            const ang = 2.05 + r * 0.16 + Math.sin(time * 0.3 + r) * 0.02;
            const len = Math.max(w, h) * 0.9;
            const rg = g.createRadialGradient(moonX, moonY, 8, moonX, moonY, len);
            rg.addColorStop(0, 'rgba(254, 243, 199, 0.12)');
            rg.addColorStop(0.55, 'rgba(186, 230, 253, 0.03)');
            rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
            g.fillStyle = rg;
            g.beginPath();
            g.moveTo(moonX, moonY);
            g.lineTo(moonX + Math.cos(ang - 0.045) * len, moonY + Math.sin(ang - 0.045) * len);
            g.lineTo(moonX + Math.cos(ang + 0.045) * len, moonY + Math.sin(ang + 0.045) * len);
            g.closePath(); g.fill();
          }
          g.restore();
        }

        const moonHalo = g.createRadialGradient(moonX, moonY, 8, moonX, moonY, q === 'ultra' ? 115 : 92);
        moonHalo.addColorStop(0, 'rgba(254, 243, 199, 0.44)');
        moonHalo.addColorStop(0.35, 'rgba(186, 230, 253, 0.15)');
        moonHalo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        g.fillStyle = moonHalo;
        g.beginPath(); g.arc(moonX, moonY, q === 'ultra' ? 115 : 92, 0, Math.PI * 2); g.fill();

        g.fillStyle = '#fef3c7';
        g.beginPath(); g.arc(moonX, moonY, 21, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(203, 213, 225, 0.25)';
        g.beginPath(); g.arc(moonX - 5, moonY - 3, 5, 0, Math.PI * 2); g.arc(moonX + 6, moonY + 5, 3.5, 0, Math.PI * 2); g.fill();

        for (let i = 0; i < clouds.length; i++) {
          const c = clouds[i];
          const cx = ((c.x * w + time * c.spd) % (w + c.w * 2)) - c.w;
          const cy = c.y * h - curPy * 4;
          g.fillStyle = `rgba(203, 213, 225, ${c.a})`;
          g.beginPath();
          g.ellipse(cx, cy, c.w * 0.5, c.h * 0.5, 0, 0, Math.PI * 2);
          g.ellipse(cx + c.w * 0.26, cy + 4, c.w * 0.34, c.h * 0.42, 0, 0, Math.PI * 2);
          g.fill();
        }

        const pxFar = -curPx * 9;
        g.fillStyle = '#0e1628';
        g.beginPath();
        g.moveTo(-40, h);
        const ptsFar = [[0, 0.64], [0.16, 0.50], [0.30, 0.58], [0.48, 0.43], [0.64, 0.54], [0.80, 0.45], [1.05, 0.57]];
        for (let i = 0; i < ptsFar.length; i++) g.lineTo(ptsFar[i][0] * w + pxFar, ptsFar[i][1] * h - curPy * 4);
        g.lineTo(w + 40, h); g.closePath(); g.fill();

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
      const castleLeft = Math.round(w * 0.45 + pxNear);
      const s = Math.max(24, Math.min(36, Math.round(w * 0.036)));

      const cliffGrad = g.createLinearGradient(0, ridgeY, 0, h);
      cliffGrad.addColorStop(0, '#1e293b');
      cliffGrad.addColorStop(0.18, '#131926');
      cliffGrad.addColorStop(1, '#070910');
      g.fillStyle = cliffGrad;
      g.beginPath();
      g.moveTo(-40, h);
      g.lineTo(-40, ridgeY + 42);
      g.quadraticCurveTo(castleLeft - 70, ridgeY + 34, castleLeft - 14, ridgeY);
      g.lineTo(w + 40, ridgeY); g.lineTo(w + 40, h); g.closePath(); g.fill();

      g.fillStyle = '#14532d';
      g.fillRect(castleLeft - 14, ridgeY, w - castleLeft + 54, 6);

      gfx.drawStructure(g, 'tower_arcane',   castleLeft + s * 0.0, ridgeY - s * 3, s * 2, s * 3, { level: 6, time, quality: q });
      gfx.drawStructure(g, 'wall_stone',     castleLeft + s * 2.0, ridgeY - s * 2, s, s * 2, { level: 6, time, quality: q });
      gfx.drawStructure(g, 'tower_ballista', castleLeft + s * 3.0, ridgeY - s * 3, s * 2, s * 3, { level: 6, time, quality: q });
      gfx.drawStructure(g, 'bridge_wood',    castleLeft + s * 5.0, ridgeY - s * 2, s, s, { level: 4, time, quality: q });
      gfx.drawStructure(g, 'barracks',       castleLeft + s * 6.0, ridgeY - s * 3, s * 3, s * 3, { level: 6, time, quality: q });
      gfx.drawStructure(g, 'sawmill',        castleLeft + s * 9.1, ridgeY - s * 2, s * 3, s * 2, { level: 5, time, quality: q });
      gfx.drawStructure(g, 'gate_wood',      castleLeft + s * 12.1, ridgeY - s * 2, s, s * 2, { level: 6, time, isOpen: false, quality: q });
      gfx.drawStructure(g, 'torch_post',     castleLeft + s * 2.0, ridgeY - s * 3, s, s, { time, quality: q });
      gfx.drawStructure(g, 'torch_post',     castleLeft + s * 11.2, ridgeY - s, s, s, { time, quality: q });

      const patrolX = castleLeft + s * 6.5 + (q === 'low' ? 0 : Math.sin(time * 0.55) * (s * 2.2));
      g.fillStyle = '#090d16';
      g.fillRect(patrolX - 4, ridgeY - 14, 8, 14);
      g.beginPath(); g.arc(patrolX, ridgeY - 18, 4, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#cbd5e1'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(patrolX + 5, ridgeY - 2); g.lineTo(patrolX + 5, ridgeY - 27); g.stroke();

      if (q !== 'low') {
        const flick = 0.9 + Math.sin(time * 10) * 0.1;
        const torches = [
          [castleLeft + s * 1.0, ridgeY - s * 2.8, s * 3.6, 'rgba(232, 121, 249, 0.32)'],
          [castleLeft + s * 2.5, ridgeY - s * 2.7, s * 3.8, 'rgba(253, 224, 71, 0.36)'],
          [castleLeft + s * 11.7, ridgeY - s * 0.7, s * 3.4, 'rgba(253, 224, 71, 0.36)']
        ];
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < torches.length; i++) {
          const [tx, ty, rad, col] = torches[i];
          const r = rad * flick * (q === 'ultra' ? 1.18 : 1.0);
          const lg = g.createRadialGradient(tx, ty, 2, tx, ty, r);
          lg.addColorStop(0, col);
          lg.addColorStop(0.45, 'rgba(249, 115, 22, 0.14)');
          lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          g.fillStyle = lg;
          g.beginPath(); g.arc(tx, ty, r, 0, Math.PI * 2); g.fill();
        }
        g.restore();

        emberSys.render(g);
      }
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
  // 5. KONTROLER INSTANCJI KOLONII KRÓLA (v9.5 — 3 POZIOMY GRAFIKI + EPILOG)
  // =========================================================================
  function createController(ctx, initialSavedData) {
    const gfx = window.KoloniaGrafika;
    const sil = window.KoloniaSilnik;
    const dlc = window.KoloniaDLC || null;
    const ts = gfx.TILE_SIZE;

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

    let menuBackdrop = null;
    let menuStageEl = null;
    let canvasApi = null;
    let camera = null;
    let particles = null;
    let lighting = null;
    let loop = null;
    let resizeObs = null;

    let topBarEl = null;
    let dockEl = null;
    let guideEl = null;
    let inspectorEl = null;
    let cmdBannerEl = null;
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
      digStartX: 0,
      digStartY: 0
    };

    const music = createMusicEngine(() => (ctx.sound ? ctx.sound.isEnabled() : true));
    music.setVolume(settings.masterVolume);
    music.setEnabled(settings.musicEnabled);

    function getQualitySpec(q) {
      const list = (gfx && Array.isArray(gfx.QUALITY_LEVELS)) ? gfx.QUALITY_LEVELS : [
        { id: 'low', label: 'Słaba', desc: 'Płaskie tekstury (DPR 1), brak oświetlenia 2D i cieni — maksymalna płynność.' },
        { id: 'medium', label: 'Średnia', desc: 'Zbalansowana grafika HD (DPR 3), oświetlenie 2D i klasyczna paralaksa.' },
        { id: 'ultra', label: 'Maksymalna Ultra', desc: 'Teksturowanie 4K-DPR4, god rays, 3 warstwy gór, AO jaskiń, kaustyka wody, cienie, bloom i atmosfera.' }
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

      if (!silent) {
        const spec = getQualitySpec(q);
        ctx.toast(`Jakość grafiki zmieniona na: ${spec.label}`, 'info');
      }
    }

    applyGraphicsQuality(settings.graphicsQuality, true);

    function applyMasterAudio(newVol, newMusicOn) {
      if (newVol !== undefined) {
        music.setVolume(newVol);
        if (ctx.sound && typeof ctx.sound.setVolume === 'function') {
          ctx.sound.setVolume(newVol);
        }
        const railVol = document.querySelector('#prefSoundVol');
        const railLbl = document.querySelector('#prefSoundVolVal');
        const pct = Math.round(newVol * 100);
        if (railVol) railVol.value = String(pct);
        if (railLbl) railLbl.textContent = `${pct}%`;
      }
      if (newMusicOn !== undefined) {
        music.setEnabled(newMusicOn);
        const topMusicBtn = topBarEl ? topBarEl.querySelector('[data-top-act="toggle-music"]') : null;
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
      const parts = [];
      for (let i = 0; i < order.length; i++) {
        const k = order[i];
        if (cost[k] > 0) parts.push(`<span title="${names[k]}">${gfx.renderIconSvg(k, 13)}${cost[k]}</span>`);
      }
      return parts.join('');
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
    // 6. EKRAN STARTOWY STEAM (ŻYWE TŁO + GENERATOR + OPCJE GRAFIKI/AUDIO)
    // =======================================================================
    function teardownMenu() {
      if (menuBackdrop) { menuBackdrop.destroy(); menuBackdrop = null; }
      menuStageEl = null;
    }

    function teardownGameplay() {
      if (loop) { loop.stop(); loop = null; }
      if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }
      if (canvasApi) { canvasApi.destroy(); canvasApi = null; }
      camera = null;
      particles = null;
      lighting = null;
      topBarEl = null;
      dockEl = null;
      guideEl = null;
      inspectorEl = null;
      cmdBannerEl = null;
      epilogueBarEl = null;
      modalEl = null;
      modalOpen = false;
      inspRenderKey = '';
      lastTasksFingerprint = '';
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
      const qList = (gfx && Array.isArray(gfx.QUALITY_LEVELS)) ? gfx.QUALITY_LEVELS : [
        { id: 'low', label: 'Słaba', desc: 'Maksymalna płynność.' },
        { id: 'medium', label: 'Średnia', desc: 'Zbalansowane HD.' },
        { id: 'ultra', label: 'Maksymalna Ultra', desc: 'Pełna szczegółowość.' }
      ];
      const curQ = settings.graphicsQuality || 'medium';
      const curSpec = getQualitySpec(curQ);
      const qualBtns = qList.map((item) => `
        <button type="button" class="kol-qual-btn ${curQ === item.id ? 'is-active' : ''}" data-set-quality="${item.id}">
          ${esc(item.label)}
        </button>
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
        <div class="kol-row">
          <span>Głośność całej gry (muzyka i efekty) <strong data-set-vol-lbl style="color:var(--kol-gold-hi);margin-left:4px;">${volPct}%</strong></span>
          <input type="range" class="kol-range" data-set-input="masterVolume" min="0" max="100" step="5" value="${volPct}" />
        </div>
        <div class="kol-row">
          <span>Dynamiczna muzyka (50 utworów: 25 pokój / 25 bitwa)</span>
          ${mkSwitch('musicEnabled', settings.musicEnabled)}
        </div>
        <div class="kol-row">
          <span>Prędkość przesuwania kamery <strong data-set-cam-lbl style="color:var(--kol-gold-hi);margin-left:4px;">${settings.cameraSpeed.toFixed(1)}x</strong></span>
          <input type="range" class="kol-range" data-set-input="cameraSpeed" min="0.5" max="2.0" step="0.1" value="${settings.cameraSpeed}" />
        </div>
        <div class="kol-row">
          <span>Dynamiczne oświetlenie 2D (wyłączane automatycznie na Słabej)</span>
          ${mkSwitch('showLighting', settings.showLighting)}
        </div>
        <div class="kol-row">
          <span>Pływające liczby obrażeń, kopuł, bloków tarczą i wydobycia</span>
          ${mkSwitch('showDamageNumbers', settings.showDamageNumbers)}
        </div>
        <div class="kol-row">
          <span>Pokaż cele startowe (4 kroki w rogu ekranu)</span>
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
          rootEl.querySelectorAll('[data-set-quality]').forEach((b) => {
            b.classList.toggle('is-active', b.dataset.setQuality === q);
          });
          const spec = getQualitySpec(q);
          const descEl = rootEl.querySelector('[data-qual-desc]');
          const lblEl = rootEl.querySelector('[data-qual-lbl]');
          if (descEl) descEl.textContent = spec.desc;
          if (lblEl) {
            lblEl.textContent = spec.label;
            lblEl.style.color = q === 'ultra' ? '#7dd3fc' : 'var(--kol-gold-hi)';
          }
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
          playSfx('playToggle', chk.checked);
          if (screen === 'play') updateGuideVisibility();
        });
      });
    }

    function buildDrawerHtml() {
      if (!activeDrawer) return '';

      if (activeDrawer === 'generator') {
        const sizeCards = sil.WORLD_SIZES.map((sz) => `
          <button type="button" class="kol-opt-card ${genConfig.mapSize === sz.id ? 'is-selected' : ''}" data-gen-size="${esc(sz.id)}">
            <strong>${esc(sz.label)}</strong>
            <span>${sz.width}×${sz.height}</span>
          </button>
        `).join('');

        const presetCards = sil.WORLD_PRESETS.map((p) => `
          <button type="button" class="kol-opt-card ${genConfig.presetId === p.id ? 'is-selected' : ''}" data-gen-preset="${esc(p.id)}">
            <strong>${esc(p.name)}</strong>
            <span>${esc(p.desc)}</span>
          </button>
        `).join('');

        const diffCards = Object.values(sil.DIFFICULTIES).map((d) => `
          <button type="button" class="kol-opt-card ${genConfig.difficulty === d.id ? 'is-selected' : ''}" data-gen-diff="${esc(d.id)}">
            <strong>${esc(d.label)}</strong>
            <span>${esc(d.desc)}</span>
          </button>
        `).join('');

        const tempoBtns = [
          { id: 'slow', label: 'Spokojne' },
          { id: 'normal', label: 'Normalne' },
          { id: 'fast', label: 'Szybkie' }
        ].map((t) => `
          <button type="button" class="kol-btn kol-btn-sm ${genConfig.waveTempo === t.id ? 'kol-btn-gold' : ''}" data-gen-tempo="${t.id}">${t.label}</button>
        `).join('');

        return `
          <section class="kol-drawer" aria-label="Generator świata">
            <div class="kol-drawer-head">
              <h3 class="kol-drawer-title">Nowa kampania (${sil.FINAL_WAVE} fal) — Generator</h3>
              <button type="button" class="kol-x-btn" data-menu-act="close-drawer" title="Zamknij">×</button>
            </div>
            <div class="kol-drawer-body">
              <div class="kol-sec-label">Rozmiar i głębokość królestwa + Seed</div>
              <div class="kol-size-grid">${sizeCards}</div>
              <div class="kol-row">
                <span>Seed świata</span>
                <div style="display:flex;gap:6px;align-items:center;">
                  <input type="text" class="kol-input" id="kolGenSeed" value="${esc(genConfig.seed)}" maxlength="28" autocomplete="off" />
                  <button type="button" class="kol-btn kol-btn-sm" data-menu-act="rand-seed">Losuj</button>
                </div>
              </div>

              <div class="kol-sec-label">Ukształtowanie terenu i bogactwa podziemi</div>
              <div class="kol-preset-grid">${presetCards}</div>

              <div class="kol-sec-label">Poziom trudności</div>
              <div class="kol-diff-grid">${diffCards}</div>

              <div class="kol-sec-label">Zasady rozgrywki</div>
              <div class="kol-row">
                <span>Naturalne rzeki i fosy (Budowniczowie wroga będą je mostować)</span>
                <label class="kol-switch">
                  <input type="checkbox" id="kolGenWater" ${genConfig.waterEnabled ? 'checked' : ''} />
                  <span class="kol-switch-track"></span>
                </label>
              </div>
              <div class="kol-row">
                <span>Podziemna mgła odkrycia (górnicy stawiają własne pochodnie)</span>
                <label class="kol-switch">
                  <input type="checkbox" id="kolGenFog" ${genConfig.undergroundFog ? 'checked' : ''} />
                  <span class="kol-switch-track"></span>
                </label>
              </div>
              <div class="kol-row">
                <span>Tempo nadciągania fal (min. 1:30 przerwy)</span>
                <div style="display:flex;gap:5px;">${tempoBtns}</div>
              </div>
            </div>
            <div class="kol-drawer-foot">
              <button type="button" class="kol-btn" data-menu-act="close-drawer">Anuluj</button>
              <button type="button" class="kol-btn kol-btn-gold" data-menu-act="start-new">${gfx.renderIconSvg('crown', 15)} Rozpocznij kampanię</button>
            </div>
          </section>
        `;
      }

      if (activeDrawer === 'settings') {
        return `
          <section class="kol-drawer" aria-label="Ustawienia gry">
            <div class="kol-drawer-head">
              <h3 class="kol-drawer-title">Ustawienia grafiki, gry i audio</h3>
              <button type="button" class="kol-x-btn" data-menu-act="close-drawer" title="Zamknij">×</button>
            </div>
            <div class="kol-drawer-body">
              <div class="kol-sec-label">Grafika, dźwięk i kamera</div>
              ${buildSettingsRowsHtml()}
              <div class="kol-sec-label">Sterowanie i zasady v9.5</div>
              <div class="kol-row" style="flex-direction:column;align-items:flex-start;gap:5px;font-size:0.76rem;color:#cbd5e1;">
                <span><strong>Cel kampanii:</strong> Odeprzyj ${sil.FINAL_WAVE} fal (z Imperatorem Oblężenia!), a Twoja armia przejmie Obóz Wroga i wybuduje nową osadę!</span>
                <span><strong>Kopuły, Lotnictwo, Podkopy:</strong> Obelisk Runiczny + Mag Bitewny rozbijają kopuły; Balista + Łowca Nieba strącają balony; Strażnik Tuneli pilnuje podkopów.</span>
                <span><strong>Budowanie [1]:</strong> stawia plac budowy (maks. ${sil.MAX_BUILD_QUEUE} naraz) — Robotnicy i Inżynierowie muszą podejść!</span>
                <span><strong>Kop [2]:</strong> LPM zaznacza bloki · <strong>PPM przeciągnięcie odznacza</strong>.</span>
                <span><strong>WASD / PPM:</strong> kamera · <strong>Kółko:</strong> zoom · <strong>1–5:</strong> narzędzia · <strong>R:</strong> obrót · <strong>Esc:</strong> anuluj.</span>
              </div>
            </div>
            <div class="kol-drawer-foot">
              <span style="font-size:0.72rem;color:#94a3b8;">Zmiany działają natychmiast i zapisują się automatycznie.</span>
              <button type="button" class="kol-btn" data-menu-act="close-drawer">Gotowe</button>
            </div>
          </section>
        `;
      }

      if (activeDrawer === 'dlc') {
        const ov = dlc ? dlc.getDlcOverview() : { rankLabel: 'Brąz I', antiExploitNote: '', items: [] };
        const rows = ov.items.map((it) => `
          <div class="kol-dlc-row ${it.unlocked ? 'is-unlocked' : ''}">
            <div style="flex-shrink:0;padding-top:2px;">${it.svgHtml || ''}</div>
            <div style="display:flex;flex-direction:column;gap:3px;">
              <strong style="font-size:0.82rem;color:${it.unlocked ? '#a7f3d0' : '#f8fafc'};">${esc(it.title)}</strong>
              <span style="font-size:0.73rem;color:#cbd5e1;line-height:1.38;">${esc(it.desc)}</span>
              <span style="font-size:0.71rem;color:${it.unlocked ? '#34d399' : '#fbbf24'};font-weight:600;">${esc(it.progressText)}</span>
            </div>
          </div>
        `).join('');

        return `
          <section class="kol-drawer" aria-label="Dodatki DLC i Ranga">
            <div class="kol-drawer-head">
              <h3 class="kol-drawer-title">Dodatki DLC i Ranga konsoli</h3>
              <button type="button" class="kol-x-btn" data-menu-act="close-drawer" title="Zamknij">×</button>
            </div>
            <div class="kol-drawer-body">
              <div class="kol-row" style="flex-direction:column;align-items:flex-start;gap:4px;">
                <strong style="color:var(--kol-gold-hi);font-size:0.85rem;">${esc(ov.rankLabel)}</strong>
                <span style="font-size:0.73rem;color:#94a3b8;">${esc(ov.antiExploitNote)}</span>
              </div>
              <div class="kol-sec-label">Odblokowania między grami konsoli</div>
              <div class="kol-dlc-list">${rows}</div>
            </div>
            <div class="kol-drawer-foot">
              <span style="font-size:0.72rem;color:#94a3b8;">Wszystkie dodatki są darmowe za postęp w MECEPY GRY.</span>
              <button type="button" class="kol-btn" data-menu-act="close-drawer">Zamknij</button>
            </div>
          </section>
        `;
      }

      return '';
    }

    function updateMenuStageDom() {
      if (!menuStageEl) return;
      const auto = sil.getAutosaveSummary();
      const continueBtn = auto
        ? `
          <button type="button" class="kol-vitem is-primary" data-menu-act="continue">
            <div>
              <span class="kol-vitem-label">Kontynuuj kampanię</span>
              <span class="kol-vitem-sub">Fala ${auto.wave}/${sil.FINAL_WAVE} · Ludzie: ${auto.people} · Seed: ${esc(auto.seed)}</span>
            </div>
          </button>
        `
        : '';

      const qSpec = getQualitySpec(settings.graphicsQuality);
      menuStageEl.innerHTML = `
        <div class="kol-title-left">
          <div class="kol-brand-block">
            <span class="kol-brand-kicker">MECEPY GRY · STRATEGIA 2D HD</span>
            <div class="kol-brand-row">
              ${renderTitleCrestSvg()}
              <div>
                <span class="kol-logo-pre">Średniowieczna</span>
                <h1 class="kol-logo-main">Kolonia Króla</h1>
              </div>
            </div>
            <div class="kol-ornament-line"></div>
          </div>

          <nav class="kol-vmenu" aria-label="Menu główne">
            ${continueBtn}
            <button type="button" class="kol-vitem ${!auto && !activeDrawer ? 'is-primary' : ''} ${activeDrawer === 'generator' ? 'is-active' : ''}" data-open-drawer="generator">
              <div>
                <span class="kol-vitem-label">Nowa kampania (${sil.FINAL_WAVE} fal)</span>
                <span class="kol-vitem-sub">Kopuły, podkopy, lotnictwo i Wielki Kontratak</span>
              </div>
            </button>
            <button type="button" class="kol-vitem" data-menu-act="import">
              <div>
                <span class="kol-vitem-label">Wczytaj zapis</span>
                <span class="kol-vitem-sub">Importuj kolonię z pliku .json</span>
              </div>
            </button>
            <button type="button" class="kol-vitem ${activeDrawer === 'dlc' ? 'is-active' : ''}" data-open-drawer="dlc">
              <div>
                <span class="kol-vitem-label">Dodatki i Ranga</span>
                <span class="kol-vitem-sub">Mina z Sapera, Posąg Króla i postęp PR</span>
              </div>
            </button>
            <button type="button" class="kol-vitem ${activeDrawer === 'settings' ? 'is-active' : ''}" data-open-drawer="settings">
              <div>
                <span class="kol-vitem-label">Ustawienia</span>
                <span class="kol-vitem-sub">Grafika (${esc(qSpec.label)}), audio i kamera</span>
              </div>
            </button>
          </nav>

          <div class="kol-title-foot">
            <span>Silnik <strong>GameEngine v2.0</strong> · 17 klas · 47 typów wrogów (T1–T4)</span>
            <span>Wersja 9.5 · Grafika: Słaba / Średnia / Ultra · Finał Fali ${sil.FINAL_WAVE}</span>
          </div>
        </div>

        ${buildDrawerHtml()}
      `;

      const seedInput = menuStageEl.querySelector('#kolGenSeed');
      if (seedInput) seedInput.addEventListener('input', (e) => { genConfig.seed = e.target.value; });
      const waterChk = menuStageEl.querySelector('#kolGenWater');
      if (waterChk) {
        waterChk.addEventListener('change', (e) => {
          genConfig.waterEnabled = e.target.checked;
          playSfx('playToggle', genConfig.waterEnabled);
        });
      }
      const fogChk = menuStageEl.querySelector('#kolGenFog');
      if (fogChk) {
        fogChk.addEventListener('change', (e) => {
          genConfig.undergroundFog = e.target.checked;
          playSfx('playToggle', genConfig.undergroundFog);
        });
      }
      bindSettingsInputs(menuStageEl);
    }

    function openMainMenu(initialDrawer = null) {
      teardownGameplay();
      teardownMenu();
      screen = 'menu';
      activeDrawer = initialDrawer;
      music.setMode('peace');
      music.setIntensity(0);
      music.setPaused(false);

      shell.innerHTML = '';
      shell.appendChild(fileInput);

      const bgHost = document.createElement('div');
      bgHost.className = 'kol-bg-host';
      shell.appendChild(bgHost);

      const vignette = document.createElement('div');
      vignette.className = 'kol-menu-vignette';
      shell.appendChild(vignette);

      menuStageEl = document.createElement('div');
      menuStageEl.className = 'kol-title-stage';
      shell.appendChild(menuStageEl);

      menuBackdrop = createMenuBackdrop(bgHost, ctx, gfx);
      updateMenuStageDom();

      menuStageEl.addEventListener('click', (e) => {
        const drwBtn = e.target.closest('[data-open-drawer]');
        if (drwBtn) {
          const target = drwBtn.dataset.openDrawer;
          activeDrawer = activeDrawer === target ? null : target;
          playSfx('playTabSwitch');
          updateMenuStageDom();
          return;
        }
        const sizeBtn = e.target.closest('[data-gen-size]');
        if (sizeBtn) { genConfig.mapSize = sizeBtn.dataset.genSize; playSfx('playClick'); updateMenuStageDom(); return; }
        const presetBtn = e.target.closest('[data-gen-preset]');
        if (presetBtn) { genConfig.presetId = presetBtn.dataset.genPreset; playSfx('playClick'); updateMenuStageDom(); return; }
        const diffBtn = e.target.closest('[data-gen-diff]');
        if (diffBtn) { genConfig.difficulty = diffBtn.dataset.genDiff; playSfx('playClick'); updateMenuStageDom(); return; }
        const tempoBtn = e.target.closest('[data-gen-tempo]');
        if (tempoBtn) { genConfig.waveTempo = tempoBtn.dataset.genTempo; playSfx('playClick'); updateMenuStageDom(); return; }

        const actBtn = e.target.closest('[data-menu-act]');
        if (!actBtn) return;
        const act = actBtn.dataset.menuAct;
        if (act === 'close-drawer') {
          activeDrawer = null; playSfx('playClick'); updateMenuStageDom();
        } else if (act === 'rand-seed') {
          genConfig.seed = sil.randomSeedText();
          const inp = menuStageEl.querySelector('#kolGenSeed');
          if (inp) inp.value = genConfig.seed;
          playSfx('playClick');
        } else if (act === 'start-new') {
          const inp = menuStageEl.querySelector('#kolGenSeed');
          if (inp) genConfig.seed = inp.value.trim() || sil.randomSeedText();
          const fresh = sil.createSession(genConfig);
          playSfx('playStart');
          startGameplay(fresh);
        } else if (act === 'continue') {
          const res = sil.loadAutosave();
          if (res.ok && res.session) { playSfx('playStart'); startGameplay(res.session); }
          else { playSfx('playError'); ctx.toast(res.reason || 'Nie udało się wznowić zapisu.', 'warn'); }
        } else if (act === 'import') {
          fileInput.click();
        }
      });
    }

    // =======================================================================
    // 7. ROZGRYWKA NA SILNIKU GameEngine v2.0 + KUTY HUD RTS + EPILOG
    // =======================================================================
    function startGameplay(newSession) {
      teardownMenu();
      teardownGameplay();
      screen = 'play';
      session = newSession;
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

      topBarEl = document.createElement('div');
      topBarEl.className = 'kol-topbar';
      topBarEl.innerHTML = `
        <div class="kol-res-strip" aria-label="Zasoby kolonii">
          <span class="kol-res-cell" title="Złoto">${gfx.renderIconSvg('gold', 15)}<span data-v="gold">0</span><span class="kol-rate" data-r="gold"></span></span>
          <span class="kol-res-cell" title="Drewno (zbuduj Tartak, aby zwiększyć produkcję)">${gfx.renderIconSvg('wood', 15)}<span data-v="wood">0</span><span class="kol-rate" data-r="wood"></span></span>
          <span class="kol-res-cell" title="Kamień">${gfx.renderIconSvg('stone', 15)}<span data-v="stone">0</span><span class="kol-rate" data-r="stone"></span></span>
          <span class="kol-res-cell" title="Żelazo">${gfx.renderIconSvg('iron', 15)}<span data-v="iron">0</span><span class="kol-rate" data-r="iron"></span></span>
          <span class="kol-res-cell" data-wrap="food" title="Żywność">${gfx.renderIconSvg('food', 15)}<span data-v="food">0</span><span class="kol-rate" data-r="food"></span></span>
          <span class="kol-res-cell" title="Mieszkańcy / Wolne łóżka">${gfx.renderIconSvg('people', 15)}<span data-v="pop">0/0</span></span>
          <span class="kol-res-cell" title="Wytrzymałość Tronu Króla">${gfx.renderIconSvg('shield', 15)}<span data-v="throne">1500</span></span>
        </div>

        <div class="kol-wave-bar">
          <span class="kol-wave-crest" data-el="wave-pill">${gfx.renderIconSvg('sword', 14)}<span data-v="wave">Fala 1/${sil.FINAL_WAVE}</span></span>
          <span class="kol-queue-pill" data-el="build-queue" style="display:none;" title="Otwarte place budowy (limit kolejki)">${gfx.renderIconSvg('hammer', 13)}<span data-v="bqueue">0/6</span></span>
          <button type="button" class="kol-btn kol-btn-sm" data-top-act="delay" title="Przesuń następną falę o losowe +30 do +45 sekund">+30-45s</button>
          <button type="button" class="kol-btn kol-btn-sm kol-btn-red" data-top-act="call-wave">Szturm</button>
          <button type="button" class="kol-btn kol-btn-sm kol-btn-green" data-top-act="repair-all" style="display:none;">${gfx.renderIconSvg('wrench', 13)}<span data-v="repair-txt">Napraw</span></button>
        </div>

        <div class="kol-top-right">
          <button type="button" class="kol-btn kol-btn-sm ${settings.musicEnabled ? '' : 'is-muted'}" data-top-act="toggle-music" title="Włącz / wycisz muzykę">${gfx.renderIconSvg('music', 14)}</button>
          <button type="button" class="kol-btn kol-btn-sm" data-top-act="next-track" title="Następny utwór muzyczny (pula 50 utworów)">${gfx.renderIconSvg('skip', 13)}</button>
          <button type="button" class="kol-btn kol-btn-sm" data-top-act="export" title="Zapisz kolonię do pliku .json">${gfx.renderIconSvg('save', 14)} Zapisz</button>
          <button type="button" class="kol-btn kol-btn-sm" data-top-act="open-modal">Opcje</button>
        </div>
      `;
      shell.appendChild(topBarEl);

      cmdBannerEl = document.createElement('div');
      cmdBannerEl.className = 'kol-cmd-banner';
      cmdBannerEl.textContent = 'Kliknij miejsce na mapie, dokąd ma pójść postać (Esc lub PPM anuluje)';
      shell.appendChild(cmdBannerEl);

      guideEl = document.createElement('aside');
      guideEl.className = 'kol-quest-box';
      shell.appendChild(guideEl);

      inspectorEl = document.createElement('aside');
      inspectorEl.className = 'kol-inspector';
      shell.appendChild(inspectorEl);

      const camPad = document.createElement('div');
      camPad.className = 'kol-cam-pad';
      camPad.innerHTML = `
        <button type="button" class="kol-btn kol-btn-sm" data-cam-act="king" title="Widok na Zamek Króla">Zamek</button>
        <button type="button" class="kol-btn kol-btn-sm" data-cam-act="front" title="Widok na linię frontu">Front</button>
        <button type="button" class="kol-btn kol-btn-sm" data-cam-act="zoom-in" title="Przybliż">+</button>
        <button type="button" class="kol-btn kol-btn-sm" data-cam-act="zoom-out" title="Oddal">-</button>
      `;
      shell.appendChild(camPad);

      dockEl = document.createElement('div');
      dockEl.className = 'kol-dock';
      shell.appendChild(dockEl);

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
        if (skipBtn && session && window.KoloniaAI && typeof window.KoloniaAI.finishEpilogueNow === 'function') {
          playSfx('playClick');
          window.KoloniaAI.finishEpilogueNow(session, simCallbacks);
        }
      });

      bindTopBarEvents(topBarEl);
      bindCamPadEvents(camPad);
      bindDockEvents(dockEl);
      bindInspectorEvents(inspectorEl);
      bindCanvasPointerEvents(canvasApi.canvas);

      updateTopBarValues();
      renderDock();
      updateGuideVisibility();
      syncInspector(true);

      loop = ctx.loop.create((dt) => {
        if (destroyed || screen !== 'play' || !session) return;
        const paused = modalOpen || (window.GameEngine && window.GameEngine.Stage.isPaused());
        music.setPaused(paused);

        if (!paused) {
          elapsedTime += dt;
          tickCameraKeyboard(dt);
          sil.tickSimulation(session, dt, simCallbacks);
          music.setIntensity(session.defense.combatIntensity || 0);
          if (particles) particles.update(dt);
          if (camera) {
            const ph = session.defense.phase;
            if ((ph === 'victory_march' || ph === 'victory_epilogue') && session.defense.epilogue && !pointer.panning) {
              const targetCamX = session.defense.epilogue.cameraX * ts;
              const targetCamY = (session.world.spawnGroundY - 2) * ts;
              camera.setPosition(
                ctx.math.damp(camera.x, targetCamX, 2.6, dt),
                ctx.math.damp(camera.y, targetCamY, 2.6, dt)
              );
            }
            camera.update(dt);
          }

          if (session.defense.phase !== prevWavePhase) {
            prevWavePhase = session.defense.phase;
            if (prevWavePhase === 'active') {
              session.tool = 'units';
              pointer.digDragging = false;
              pointer.undigDragging = false;
              music.setMode('combat');
            } else if (prevWavePhase === 'victory_march') {
              pointer.digDragging = false;
              pointer.undigDragging = false;
              clearSelection();
              music.setMode('combat');
              music.setIntensity(0.85);
            } else if (prevWavePhase === 'victory_epilogue') {
              music.setMode('peace');
              music.setIntensity(0);
            } else {
              music.setMode('peace');
              music.setIntensity(0);
            }
            renderDock();
            updateEpilogueBar();
            updateTopBarValues();
            syncInspector(true);
          }

          hudAcc += dt;
          if (hudAcc >= 0.25) {
            hudAcc = 0;
            updateTopBarValues();
            updateEpilogueBar();
            updateDockAffordability();
            updateGuideVisibility();
            syncInspector(false);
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
          time: elapsedTime,
          dt,
          quality: renderQ,
          canPlaceHere: (gx, gy) => sil.canPlaceStructure(session, session.selectedBlockId, gx, gy).ok
        });
      }, { maxDt: 0.05 });

      loop.start();
    }

    function updateEpilogueBar() {
      if (!epilogueBarEl || !session) return;
      const ph = session.defense.phase;
      const show = ph === 'victory_march' || ph === 'victory_epilogue';
      epilogueBarEl.style.display = show ? 'flex' : 'none';
      if (dockEl) dockEl.style.display = isVictoryPhase(ph) ? 'none' : '';
      if (show && session.defense.epilogue) {
        const msgEl = epilogueBarEl.querySelector('[data-ep-msg]');
        if (msgEl) msgEl.textContent = session.defense.epilogue.statusText || '';
      }
    }

    const simCallbacks = {
      onToast(msg) { ctx.toast(msg, 'info'); },
      onShoot(isHeavy) { playSfx('playTile', isHeavy ? 2 : 5); },
      onBuildComplete(st, def) {
        const wx = (st.x + st.w * 0.5) * ts;
        const wy = (st.y - st.h * 0.5 + 0.5) * ts;
        playSfx('playTile', 5);
        if (particles) {
          particles.burst(wx, wy, { count: pCnt(22), speedMin: 40, speedMax: 170, colors: ['#fde047', '#34d399', '#f8fafc'], gravity: 170 });
          if (settings.showDamageNumbers) particles.floatingText(wx, wy - 12, 'GOTOWE!', { color: '#6ee7b7', size: 12, life: 0.9 });
        }
        if (session && session.defense.phase === 'prep') {
          ctx.toast(`Ukończono budowę: ${def ? def.name : 'budowla'}!`, 'ok');
        }
        updateTopBarValues();
        updateDockAffordability();
        updateGuideVisibility();
        syncInspector(true);
      },
      onShieldBlock(x, y) {
        const wx = x * ts + ts * 0.5;
        const wy = y * ts + ts * 0.15;
        if (particles) {
          particles.burst(wx, wy, { count: pCnt(7), speedMin: 30, speedMax: 95, colors: ['#38bdf8', '#e0f2fe', '#fde047'], lifeMin: 0.16, lifeMax: 0.34, sizeMin: 1.8, sizeMax: 3.0 });
          if (settings.showDamageNumbers) particles.floatingText(wx, wy - 12, 'BLOK', { color: '#38bdf8', size: 11, life: 0.65 });
        }
      },
      onDomeHit(x, y, dmg) {
        const wx = x * ts + ts * 0.5;
        const wy = y * ts;
        if (particles) {
          particles.burst(wx, wy, { count: pCnt(8), speedMin: 35, speedMax: 120, colors: ['#38bdf8', '#7dd3fc', '#ffffff'], lifeMin: 0.18, lifeMax: 0.4, sizeMin: 2, sizeMax: 3.6 });
          if (settings.showDamageNumbers) {
            particles.floatingText(wx, wy - 18, dmg > 0 ? `KOPUŁA -${dmg}` : 'KOPUŁA ODNOWIONA!', { color: '#7dd3fc', size: 11, life: 0.72 });
          }
        }
      },
      onDomeBreak(x, y, radTiles) {
        const wx = x * ts + ts * 0.5;
        const wy = y * ts;
        playSfx('playWarn');
        if (camera) camera.addTrauma(0.28);
        if (particles) {
          particles.ring(wx, wy, { startRadius: 14, endRadius: Math.min(180, (radTiles || 4.5) * ts), color: '#38bdf8', life: 0.45 });
          particles.burst(wx, wy, { count: pCnt(28), speedMin: 60, speedMax: 220, colors: ['#7dd3fc', '#38bdf8', '#e879f9', '#ffffff'], gravity: 110 });
          if (settings.showDamageNumbers) particles.floatingText(wx, wy - 22, 'KOPUŁA ROZBITA!', { color: '#e879f9', size: 13, life: 1.0 });
        }
      },
      onArcaneImpact(x, y) {
        const wx = x * ts;
        const wy = y * ts;
        if (particles) {
          particles.ring(wx, wy, { startRadius: 5, endRadius: 48, color: '#e879f9', life: 0.30 });
          particles.burst(wx, wy, { count: pCnt(16), speedMin: 40, speedMax: 170, colors: ['#e879f9', '#38bdf8', '#ffffff'], gravity: 40 });
        }
      },
      onHit(x, y, dmg, color, isCrit) {
        const wx = x * ts + ts * 0.5;
        const wy = y * ts + ts * 0.3;
        if (particles) {
          particles.burst(wx, wy, {
            count: pCnt(isCrit ? 12 : 6), speedMin: 35, speedMax: isCrit ? 150 : 110,
            colors: isCrit ? ['#fb923c', '#fef08a', '#ffffff'] : [color, '#ffffff'],
            lifeMin: 0.2, lifeMax: 0.48, sizeMin: 2, sizeMax: isCrit ? 4.4 : 3.5
          });
          if (settings.showDamageNumbers) {
            particles.floatingText(wx, wy - (isCrit ? 14 : 10), isCrit ? `-${dmg}!` : `-${dmg}`, {
              color: isCrit ? '#fb923c' : color, size: isCrit ? 15 : 13, life: isCrit ? 0.85 : 0.7
            });
          }
        }
      },
      onDigComplete(x, y, tid, rewardTxt) {
        const wx = x * ts + ts * 0.5;
        const wy = y * ts + ts * 0.5;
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
        const wx = x * ts + ts * 0.5;
        const wy = y * ts + 4;
        playSfx('playTile', 3);
        if (particles) particles.burst(wx, wy, { count: pCnt(12), speedMin: 30, speedMax: 100, colors: ['#b45309', '#7dd3fc', '#fbbf24'], gravity: 200 });
        if (elapsedTime - lastBridgeToastAt > 12) {
          lastBridgeToastAt = elapsedTime;
          ctx.toast('Budowniczowie Wroga stawiają most przez rzekę!', 'warn');
        }
      },
      onEnemyKilled(e) {
        const wx = e.x * ts + ts * 0.5;
        const wy = e.y * ts + ts * 0.5;
        if (particles) {
          particles.burst(wx, wy, { count: pCnt(16), colors: ['#ef4444', '#fbbf24'], gravity: 180 });
          if (settings.showDamageNumbers) particles.floatingText(wx, wy - 14, `+${e.reward} Złota`, { color: '#fde047', size: 13 });
        }
      },
      onStructHit(st, rawDmg, isVehicle) {
        const wx = (st.x + st.w * 0.5) * ts;
        const wy = (st.y - st.h * 0.5 + 0.5) * ts;
        if (particles) particles.burst(wx, wy, { count: pCnt(isVehicle ? 12 : 5), colors: ['#94a3b8', '#d97706'], gravity: 260 });
        if (isVehicle && camera) camera.addTrauma(0.28);
      },
      onStructDestroyed(st) {
        const wx = (st.x + st.w * 0.5) * ts;
        const wy = (st.y - st.h * 0.5 + 0.5) * ts;
        playSfx('playWarn');
        if (camera) camera.addTrauma(st.defId === 'enemy_bridge' ? 0.2 : 0.4);
        if (particles) particles.burst(wx, wy, { count: pCnt(24), colors: ['#cbd5e1', '#b45309', '#f97316'], gravity: 280 });
      },
      onExplosion(x, y) {
        const wx = x * ts + ts * 0.5;
        const wy = y * ts + ts * 0.5;
        playSfx('playLose');
        if (camera) camera.addTrauma(0.75);
        if (particles) {
          particles.ring(wx, wy, { startRadius: 10, endRadius: 96, color: '#fb923c', life: 0.45 });
          particles.burst(wx, wy, { count: pCnt(36), speedMin: 70, speedMax: 290, colors: ['#fef08a', '#f97316', '#ef4444'], gravity: 140 });
        }
      },
      onCannonImpact(x, y) {
        const wx = x * ts;
        const wy = y * ts;
        playSfx('playWarn');
        if (camera) camera.addTrauma(0.38);
        if (particles) {
          particles.ring(wx, wy, { startRadius: 6, endRadius: 62, color: '#fde047', life: 0.36 });
          particles.burst(wx, wy, { count: pCnt(22), speedMin: 50, speedMax: 210, colors: ['#fef08a', '#f97316', '#94a3b8'], gravity: 190 });
        }
      },
      onFireArrowImpact(x, y) {
        const wx = x * ts;
        const wy = y * ts;
        if (particles) {
          particles.ring(wx, wy, { startRadius: 4, endRadius: 42, color: '#fb923c', life: 0.28 });
          particles.burst(wx, wy, { count: pCnt(14), speedMin: 40, speedMax: 150, colors: ['#fef08a', '#f97316', '#ef4444'], gravity: 160 });
        }
      },
      onBoulderImpact(x, y, isFire) {
        const wx = x * ts;
        const wy = y * ts;
        playSfx('playWarn');
        if (camera) camera.addTrauma(isFire ? 0.3 : 0.55);
        if (particles) {
          particles.ring(wx, wy, { startRadius: 8, endRadius: isFire ? 54 : 68, color: isFire ? '#fb923c' : '#f97316', life: 0.4 });
          particles.burst(wx, wy, { count: pCnt(isFire ? 20 : 26), speedMin: 60, speedMax: 230, colors: ['#fef08a', '#f97316', '#ef4444'], gravity: 210 });
        }
      },
      onPaladinHeal(x, y) {
        const wx = x * ts + ts * 0.5;
        const wy = y * ts + ts * 0.5;
        if (particles) {
          particles.ring(wx, wy, { startRadius: 10, endRadius: 104, color: '#fde047', life: 0.5 });
          particles.burst(wx, wy, { count: pCnt(12), speedMin: 20, speedMax: 75, colors: ['#fef08a', '#4ade80'], gravity: -40 });
        }
      },
      onCommanderWarCry(x, y, radTiles) {
        const wx = x * ts + ts * 0.5;
        const wy = y * ts + ts * 0.2;
        playSfx('playFlag', true);
        if (particles) {
          particles.ring(wx, wy, { startRadius: 14, endRadius: Math.min(200, (radTiles || 6.5) * ts), color: '#fbbf24', life: 0.55 });
          particles.burst(wx, wy, { count: pCnt(18), speedMin: 35, speedMax: 125, colors: ['#fde047', '#f97316', '#ffffff'], gravity: -35 });
          if (settings.showDamageNumbers) particles.floatingText(wx, wy - 20, 'OKRZYK BOJOWY!', { color: '#fde047', size: 12, life: 1.0 });
        }
      },
      onShamanHeal(x, y) {
        const wx = x * ts + ts * 0.5;
        const wy = y * ts + ts * 0.5;
        if (particles) {
          particles.ring(wx, wy, { startRadius: 10, endRadius: 130, color: '#4ade80', life: 0.55 });
          particles.burst(wx, wy, { count: pCnt(14), speedMin: 25, speedMax: 85, colors: ['#4ade80', '#a7f3d0'], gravity: -35 });
        }
      },
      onThroneHit(dmg) {
        if (camera) camera.addTrauma(0.35);
        const wx = (session.world.kingX + 0.5) * ts;
        const wy = (session.world.kingGroundY - 2.0) * ts;
        if (particles && settings.showDamageNumbers) particles.floatingText(wx, wy, `Tron -${dmg}`, { color: '#f87171', size: 15 });
      },
      onWaveStart(num, profileName, isBreather) {
        music.setMode('combat');
        playSfx('playWarn');
        ctx.toast(
          isBreather
            ? `Fala ${num}/${sil.FINAL_WAVE}: ${profileName} — lżejszy zwiad na złapanie oddechu!`
            : `Fala ${num}/${sil.FINAL_WAVE}: ${profileName}!`,
          isBreather ? 'info' : 'warn'
        );
        updateTopBarValues();
        renderDock();
      },
      onWaveWon(clearedNum, bonusGold, adaptationNote, newlyUnlocked, newlyUnlockedSkins) {
        music.setMode('peace');
        music.setIntensity(0);
        playSfx('playWin');
        ctx.fx.confetti({ count: settings.graphicsQuality === 'low' ? 25 : 55 });

        let extraMsg = '';
        if (dlc) {
          const deltaSec = session.sessionStats.xpDeltaPlaySec || 0;
          const prRes = dlc.reportKoloniaProgress(session, deltaSec, { waveJustCleared: true });
          session.sessionStats.xpDeltaPlaySec = 0;
          session.dlcKeys = dlc.resolveUnlockedDlcKeys();
          if (prRes.prGranted > 0) extraMsg = ` · +${prRes.prGranted} PR`;
        }

        sil.saveAutosave(session);
        ctx.toast(`Fala ${clearedNum}/${sil.FINAL_WAVE} odparta! +${bonusGold} Złota${extraMsg}`, 'ok');

        if (Array.isArray(newlyUnlocked) && newlyUnlocked.length > 0) {
          ctx.setTimeout(() => {
            if (!destroyed && screen === 'play') {
              playSfx('playNewRecord');
              ctx.toast(`Odblokowano nowości: ${newlyUnlocked.join(', ')}! Sprawdź Buduj [1] i Ludzie [3].`, 'ok');
            }
          }, 1200);
        }
        if (Array.isArray(newlyUnlockedSkins) && newlyUnlockedSkins.length > 0) {
          ctx.setTimeout(() => {
            if (!destroyed && screen === 'play') {
              ctx.toast(`Nowa skórka postaci odblokowana: ${newlyUnlockedSkins.join(', ')}!`, 'ok');
            }
          }, 2300);
        }
        if (adaptationNote) {
          ctx.setTimeout(() => {
            if (!destroyed && screen === 'play') ctx.toast(`Wywiad: ${adaptationNote}`, 'info');
          }, 3500);
        }

        updateTopBarValues();
        renderDock();
        syncInspector(true);
      },
      onVictoryMarchStart() {
        playSfx('playWin');
        ctx.fx.confetti({ count: settings.graphicsQuality === 'low' ? 35 : 80 });
        ctx.toast(`FALA ${sil.FINAL_WAVE} POKONANA! Cała armia rusza przejąć Obóz Wroga!`, 'ok');
        updateEpilogueBar();
        updateTopBarValues();
      },
      onCampCaptured(cx, cy) {
        playSfx('playWin');
        ctx.fx.confetti({ count: settings.graphicsQuality === 'low' ? 40 : 95 });
        if (camera) camera.addTrauma(0.55);
        if (particles) {
          particles.ring(cx * ts, cy * ts, { startRadius: 12, endRadius: 150, color: '#fde047', life: 0.6 });
          particles.burst(cx * ts, cy * ts, { count: pCnt(48), speedMin: 70, speedMax: 280, colors: ['#fde047', '#38bdf8', '#f97316', '#ffffff'], gravity: 140 });
        }
        ctx.toast('OBÓZ WROGA ZDOBYTY! Rozpoczyna się budowa nowej wioski i kopalni!', 'ok');
        updateEpilogueBar();
      },
      onEpilogueUpgrade(st) {
        playSfx('playTile', 5);
        if (particles) {
          particles.burst((st.x + st.w * 0.5) * ts, (st.y - st.h * 0.5 + 0.5) * ts, {
            count: pCnt(20), speedMin: 40, speedMax: 160, colors: ['#fde047', '#38bdf8', '#ffffff'], gravity: 110
          });
        }
      },
      onCampaignVictory(sess) {
        music.setMode('peace');
        music.setIntensity(0);
        playSfx('playWin');
        ctx.fx.confetti({ count: settings.graphicsQuality === 'low' ? 60 : 160 });

        const metrics = dlc ? dlc.computeKoloniaSessionMetrics(sess) : { rawScore: Math.round(sess.resources.gold) + 5000, wavesCleared: sil.FINAL_WAVE, totalKills: 0 };
        const finalScore = metrics.rawScore + 2500;
        if (dlc) {
          dlc.reportKoloniaProgress(sess, sess.sessionStats.xpDeltaPlaySec || 0, { waveJustCleared: true, sessionEnded: true });
          sess.sessionStats.xpDeltaPlaySec = 0;
        }
        try { localStorage.removeItem('mecepy_kolonia_autosave_v2'); } catch (_e) {}
        ctx.clearSession();
        updateEpilogueBar();

        const winPayload = {
          score: finalScore,
          title: `ZWYCIĘSTWO! Obóz Wroga przejęty po ${sil.FINAL_WAVE} falach!`,
          subtitle: `Nowa wioska Królestwa wybudowana i ulepszona · Pokonani najeźdźcy: ${sess.economy.progress.totalKills} · Seed: ${sess.world.config.seed}`,
          extraStats: [
            { label: 'Wynik końcowy', value: String(finalScore) },
            { label: 'Odparte fale', value: `${sil.FINAL_WAVE}/${sil.FINAL_WAVE}` },
            { label: 'Pokonani wrogowie', value: String(sess.economy.progress.totalKills) },
            { label: 'Wzniesione budowle', value: String(sess.economy.progress.totalBlocksBuilt) }
          ]
        };
        if (typeof ctx.win === 'function') ctx.win(winPayload);
        else ctx.lose(winPayload);
      },
      onDefeat() {
        music.setMode('peace');
        music.setIntensity(0);
        const metrics = dlc ? dlc.computeKoloniaSessionMetrics(session) : { rawScore: Math.round(session.resources.gold), wavesCleared: 0, totalKills: 0 };
        if (dlc) {
          dlc.reportKoloniaProgress(session, session.sessionStats.xpDeltaPlaySec || 0, { sessionEnded: true });
          session.sessionStats.xpDeltaPlaySec = 0;
        }
        try { localStorage.removeItem('mecepy_kolonia_autosave_v2'); } catch (_e) {}
        ctx.clearSession();

        ctx.lose({
          score: metrics.rawScore,
          title: `Tron Króla upadł na fali ${session.defense.waveNumber}/${sil.FINAL_WAVE}`,
          subtitle: `Odparte fale: ${session.economy.progress.wavesCleared} · Pokonani wrogowie: ${session.economy.progress.totalKills} · Seed: ${session.world.config.seed}`,
          extraStats: [
            { label: 'Wynik', value: String(metrics.rawScore) },
            { label: 'Odparte fale', value: String(session.economy.progress.wavesCleared) },
            { label: 'Pokonani', value: String(session.economy.progress.totalKills) }
          ]
        });
      }
    };

    // =======================================================================
    // 8. GRAFICZNY INSPEKTOR (47 WROGÓW T1-T4 + KOPUŁY, 17 KLAS, 19 BUDOWLI)
    // =======================================================================
    function statBarHtml(label, valText, pct, color, liveKey = '') {
      const vAttr = liveKey ? ` data-insp-v="${liveKey}"` : '';
      const fAttr = liveKey ? ` data-insp-f="${liveKey}"` : '';
      return `
        <div class="kol-sbar">
          <div class="kol-sbar-top"><span>${esc(label)}</span><strong${vAttr}>${esc(valText)}</strong></div>
          <div class="kol-sbar-track"><div class="kol-sbar-fill"${fAttr} style="width:${pct}%;background:${color};"></div></div>
        </div>
      `;
    }

    function renderTasksListInner(tasks) {
      if (!Array.isArray(tasks) || tasks.length === 0) return '';
      return tasks.map((t) => {
        const cls = t.status === 'active' ? 'is-active' : (t.status === 'standby' ? 'is-standby' : '');
        return `<li class="kol-task-item ${cls}"><span class="kol-task-dot"></span><span>${esc(t.label)}</span></li>`;
      }).join('');
    }

    function clearSelection() {
      if (!session) return;
      session.selectedUnitId = null;
      session.selectedEnemyId = null;
      session.selectedStructId = null;
      session.commandingMoveUnitId = null;
      syncInspector(true);
    }

    function syncInspector(forceFull = false) {
      if (!inspectorEl || !session) return;

      if (cmdBannerEl) {
        cmdBannerEl.style.display = session.commandingMoveUnitId ? 'block' : 'none';
      }

      const isWave = session.defense.phase === 'active';
      const u = session.selectedUnitId ? session.units.find((x) => x.id === session.selectedUnitId && x.hp > 0) : null;
      const e = (!u && session.selectedEnemyId) ? session.defense.enemies.find((x) => x.id === session.selectedEnemyId && x.hp > 0) : null;
      const st = (!u && !e && session.selectedStructId) ? session.world.structures.get(session.selectedStructId) : null;
      const stDef = st ? sil.BLOCK_MAP.get(st.defId) : null;

      if (!u && !e && !st) {
        session.selectedUnitId = null;
        session.selectedEnemyId = null;
        session.selectedStructId = null;
        session.commandingMoveUnitId = null;
        inspRenderKey = '';
        lastTasksFingerprint = '';
        inspectorEl.style.display = 'none';
        inspectorEl.classList.remove('is-enemy');
        return;
      }

      inspectorEl.style.display = 'flex';
      inspectorEl.classList.toggle('is-enemy', Boolean(e || (stDef && stDef.isEnemyStruct)));

      // --- A. INSPEKCJA WROGA ---
      if (e) {
        const def = sil.ENEMY_MAP.get(e.kind) || sil.ENEMY_CATALOG[0];
        const tier = e.tier || 1;
        const tierName = (sil.ENEMY_TIERS[tier - 1] && sil.ENEMY_TIERS[tier - 1].name) || '';
        const key = `e_${e.id}_${e.kind}_T${tier}_${e.troopsInside || 0}_${(e.domeMaxHp || 0) > 0 ? 1 : 0}`;
        if (forceFull || key !== inspRenderKey) {
          inspRenderKey = key;
          const portrait = gfx.getEnemyPortrait(e.kind, tier);
          const resistPct = Math.round((e.arrowResist || 0) * 100);
          const tags = [];
          if (e.isFlying) tags.push('Jednostka latająca (omija mury)');
          if (e.isBurrower) tags.push('Podkopywacz (drąży tunele pod murami)');
          if ((e.domeMaxHp || 0) > 0) tags.push(`Kopuła ochronna (promień ${e.domeRadius.toFixed(1)} pól)`);
          if (e.isSummoner) tags.push('Przywoływacz posiłków');
          if (e.enemyAura) tags.push('Aura Hordy (+25% ruchu i obr.)');
          if (e.isHealer) tags.push('Uzdrowiciel wrogów (+42 HP)');

          inspectorEl.innerHTML = `
            <div class="kol-insp-head">
              <div class="kol-insp-portrait"><img src="${portrait}" alt="" /></div>
              <div class="kol-insp-title-box">
                <span class="kol-insp-badge">${esc(def.categoryLabel)}</span>
                ${tier >= 2 ? `<span class="kol-tier-badge">T${tier} ${esc(tierName)}</span>` : ''}
                <h4 class="kol-insp-name">${esc(def.name)}</h4>
                <div class="kol-insp-sub" style="color:#fca5a5;">Nagroda za pokonanie: +${e.reward} Złota</div>
              </div>
              <button type="button" class="kol-x-btn" data-insp-act="close" title="Zamknij">×</button>
            </div>

            <div class="kol-stat-bars">
              ${statBarHtml('Wytrzymałość (HP)', `${Math.ceil(e.hp)} / ${e.maxHp}`, clampPct(e.hp, e.maxHp), '#ef4444', 'hp')}
              ${(e.domeMaxHp || 0) > 0 ? statBarHtml('Kopuła anty-strzelecka', `${Math.ceil(e.domeHp || 0)} / ${e.domeMaxHp}`, clampPct(e.domeHp || 0, e.domeMaxHp), '#38bdf8', 'dome') : ''}
              ${e.isBridgeBuilder ? statBarHtml('Budowa mostu', `${Math.round((e.buildProgress || 0) * 100)}%`, Math.round((e.buildProgress || 0) * 100), '#fbbf24', 'bprog') : ''}
              ${statBarHtml('Siła ataku', `${e.dmg}${e.armorPierce ? ' (Przebicie)' : ` (x${e.structMult.toFixed(1)} w mury)`}`, clampPct(e.dmg, 110), '#f97316')}
              ${statBarHtml('Pancerz', `${e.armor}`, clampPct(e.armor, 20), '#94a3b8')}
              ${statBarHtml('Prędkość', `${e.speed.toFixed(1)}`, clampPct(e.speed, 6.0), '#38bdf8')}
              ${statBarHtml('Zasięg ataku', e.range > 3 ? `${e.range.toFixed(1)} pól` : 'Walka wręcz', clampPct(e.range, 24), '#c084fc')}
              ${resistPct > 0 ? statBarHtml('Odporność na zwykłe strzały', `${resistPct}%`, resistPct, '#fbbf24') : ''}
            </div>

            ${tags.length > 0 ? `<div class="kol-insp-sub" style="color:#fde68a;">${esc(tags.join(' · '))}</div>` : ''}
            ${e.troopsInside > 0 ? `<div class="kol-insp-sub" style="color:#fda4af;">Załoga w środku: ${e.troopsInside} szturmowców gotowych do desantu!</div>` : ''}
            <div class="kol-insp-desc">
              ${esc(def.desc)}
              <div style="margin-top:4px;color:#fca5a5;"><strong>Zadanie wroga:</strong> ${esc(def.roleTip)}</div>
            </div>
            <div class="kol-insp-tip"><strong>Jak pokonać:</strong> ${esc(def.counterTip)}</div>
            <div style="display:flex;justify-content:flex-end;">
              <button type="button" class="kol-btn kol-btn-xs" data-insp-act="focus-enemy">${gfx.renderIconSvg('eye', 13)} Śledź cel</button>
            </div>
          `;
        } else {
          const hpV = inspectorEl.querySelector('[data-insp-v="hp"]');
          const hpF = inspectorEl.querySelector('[data-insp-f="hp"]');
          if (hpV) hpV.textContent = `${Math.ceil(e.hp)} / ${e.maxHp}`;
          if (hpF) hpF.style.width = `${clampPct(e.hp, e.maxHp)}%`;
          if ((e.domeMaxHp || 0) > 0) {
            const dV = inspectorEl.querySelector('[data-insp-v="dome"]');
            const dF = inspectorEl.querySelector('[data-insp-f="dome"]');
            if (dV) dV.textContent = `${Math.ceil(e.domeHp || 0)} / ${e.domeMaxHp}`;
            if (dF) dF.style.width = `${clampPct(e.domeHp || 0, e.domeMaxHp)}%`;
          }
          if (e.isBridgeBuilder) {
            const bpPct = Math.round((e.buildProgress || 0) * 100);
            const bpV = inspectorEl.querySelector('[data-insp-v="bprog"]');
            const bpF = inspectorEl.querySelector('[data-insp-f="bprog"]');
            if (bpV) bpV.textContent = `${bpPct}%`;
            if (bpF) bpF.style.width = `${bpPct}%`;
          }
        }
        return;
      }

      // --- B. INSPEKCJA POSTACI GRACZA ---
      if (u) {
        const def = sil.UNIT_MAP.get(u.role) || sil.UNITS[0];
        const uStats = sil.getUnitEffectiveStats(u);
        const upgCost = sil.getUnitUpgradeCost(u);
        const maxULvl = sil.MAX_UNIT_LEVEL || 10;
        const isCmdMove = session.commandingMoveUnitId === u.id;
        const curSkin = u.skinId || 'default';
        const tasks = (u.tasks && u.tasks.length > 0) ? u.tasks : sil.buildUnitTaskQueue(session, u);
        const tasksFp = tasks.map((t) => `${t.status}:${t.label}`).join('|');
        const key = `u_${u.id}_${u.role}_${u.level || 1}_${curSkin}_${u.orderMode}_${isCmdMove ? 1 : 0}_${isWave ? 1 : 0}_${session.defense.waveNumber}`;

        if (forceFull || key !== inspRenderKey) {
          inspRenderKey = key;
          lastTasksFingerprint = tasksFp;
          const portrait = gfx.getUnitPortrait(u.role, u.level || 1, curSkin);
          const roleOptions = sil.UNITS.filter((x) => x.group !== 'merc').map((x) => {
            const unl = sil.isUnitUnlocked(session, x.id);
            const lbl = unl ? x.name : `${x.name} (Od Fali ${x.unlockWave})`;
            return `<option value="${x.id}" ${x.id === u.role ? 'selected' : ''} ${!unl ? 'disabled' : ''}>${esc(lbl)}</option>`;
          }).join('');

          const skinCardsHtml = sil.getAvailableSkins().map((sk) => {
            const unl = sil.isSkinUnlocked(session, sk.id);
            const isAct = curSkin === sk.id;
            const skThumb = gfx.getUnitPortrait(u.role, u.level || 1, sk.id);
            const tip = unl ? `${sk.name}: ${sk.desc}` : `${sk.name} — odblokuje się na Fali ${sk.unlockWave}`;
            return `
              <button type="button" class="kol-skin-btn ${isAct ? 'is-active' : ''} ${!unl ? 'is-locked' : ''}" data-pick-skin="${esc(sk.id)}" title="${esc(tip)}" ${!unl ? 'disabled' : ''}>
                <img src="${skThumb}" alt="" />
                <span class="kol-skin-lbl">${esc(sk.name.split(' ')[0])}</span>
                ${!unl ? `<span class="kol-skin-lock">${gfx.renderIconSvg('lock', 12)}F${sk.unlockWave}</span>` : ''}
              </button>
            `;
          }).join('');

          const critPct = Math.round((uStats.critChance || 0) * 100);
          inspectorEl.innerHTML = `
            <div class="kol-insp-head">
              <div class="kol-insp-portrait"><img src="${portrait}" alt="" /></div>
              <div class="kol-insp-title-box">
                <span class="kol-insp-badge">${esc(def.roleLabel)} · POZ. ${u.level || 1}/${maxULvl}</span>
                <h4 class="kol-insp-name">${esc(u.name)} (${esc(def.name)})</h4>
                <div class="kol-insp-sub" data-insp-state="1">${esc(u.falling ? 'Spada na podłoże' : (u.inWater ? 'Płynie przez wodę' : (u.stateLabel || 'Gotowy')))}</div>
              </div>
              <button type="button" class="kol-x-btn" data-insp-act="close" title="Zamknij">×</button>
            </div>

            <div class="kol-stat-bars">
              ${statBarHtml('Zdrowie (HP)', `${Math.ceil(u.hp)} / ${u.maxHp}`, clampPct(u.hp, u.maxHp), '#22c55e', 'hp')}
              ${statBarHtml('Siła ataku', `${uStats.dmg}${def.isArcane ? ' (Arkany x3.4 Kopuły)' : (def.antiAirMult ? ' (P-Lot x2.4)' : (def.armorPierce ? ' (Przebicie)' : (def.splashRadius ? ' (Obszar)' : '')))}`, clampPct(uStats.dmg, 130), '#f97316')}
              ${statBarHtml('Pancerz', `${uStats.armor}`, clampPct(uStats.armor, 26), '#94a3b8')}
              ${statBarHtml('Prędkość', `${uStats.speed}`, clampPct(uStats.speed, 7.2), '#38bdf8')}
              ${statBarHtml('Zasięg', uStats.range > 3 ? `${uStats.range} pól` : `${uStats.range} (Wręcz)`, clampPct(uStats.range, 24), '#c084fc')}
              ${critPct > 0 ? statBarHtml('Szansa na cios krytyczny', `${critPct}% (x1.65)`, critPct, '#fb923c') : ''}
            </div>

            <div style="display:flex;justify-content:space-between;font-size:0.72rem;color:#cbd5e1;">
              <span>Pokonani wrogowie: <strong data-insp-kills="1" style="color:var(--kol-gold-hi);">${u.kills || 0}</strong></span>
              ${u.contractSec > 0 ? `<span data-insp-contract="1" style="color:#fda4af;">Kontrakt: ${Math.ceil(u.contractSec)}s</span>` : `<span>Wydajność: <strong>${Math.round(uStats.workMult * 100)}%</strong></span>`}
            </div>

            <div class="kol-sec-label">${gfx.renderIconSvg('palette', 12)} Przebieralnia (10 skórek)</div>
            <div class="kol-skin-grid">${skinCardsHtml}</div>

            <div class="kol-sec-label">${gfx.renderIconSvg('list', 12)} Lista Zadań AI</div>
            <ul class="kol-task-list" data-insp-tasks="1">${renderTasksListInner(tasks)}</ul>

            <div class="kol-insp-desc">${esc(def.desc)}</div>

            <div class="kol-sec-label">Rozkazy dla postaci</div>
            <div class="kol-insp-orders">
              <button type="button" class="kol-btn kol-btn-xs ${isCmdMove ? 'kol-btn-gold' : ''}" data-insp-act="cmd-move">${gfx.renderIconSvg('flag', 13)} ${isCmdMove ? 'Kliknij mapę...' : 'Idź tu'}</button>
              <button type="button" class="kol-btn kol-btn-xs ${u.orderMode === 'hold' ? 'is-active' : ''}" data-insp-act="cmd-hold">${gfx.renderIconSvg('anchor', 13)} Broń pozycji</button>
              <button type="button" class="kol-btn kol-btn-xs ${u.orderMode === 'retreat' ? 'is-active' : ''}" data-insp-act="cmd-retreat">${gfx.renderIconSvg('home', 13)} Do zamku</button>
              <button type="button" class="kol-btn kol-btn-xs ${u.orderMode === 'auto' ? 'is-active' : ''}" data-insp-act="cmd-auto">${gfx.renderIconSvg('auto', 13)} Auto AI</button>
            </div>

            <div class="kol-insp-actions">
              ${upgCost ? `
                <button type="button" class="kol-btn kol-btn-xs kol-btn-gold" data-insp-act="upgrade-unit" data-insp-upg-btn="1">
                  ${gfx.renderIconSvg('upgrade', 13)} Awansuj na Poz. ${(u.level || 1) + 1} (${esc(costInlineText(upgCost))})
                </button>
              ` : (u.contractSec <= 0 ? `<div style="font-size:0.71rem;color:#6ee7b7;text-align:center;">Maksymalny poziom wyszkolenia (Poz. ${maxULvl})</div>` : '')}

              ${u.contractSec <= 0 ? `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                  <span style="font-size:0.72rem;color:#94a3b8;">Profesja:</span>
                  <select class="kol-select" data-insp-role="1" ${isWave ? 'disabled title="Zmiana profesji dostępna w czasie pokoju"' : ''}>
                    ${roleOptions}
                  </select>
                </div>
              ` : ''}

              <button type="button" class="kol-btn kol-btn-xs" data-insp-act="focus-unit">${gfx.renderIconSvg('eye', 13)} Wyśrodkuj kamerę</button>
            </div>
          `;
        } else {
          const hpV = inspectorEl.querySelector('[data-insp-v="hp"]');
          const hpF = inspectorEl.querySelector('[data-insp-f="hp"]');
          const stEl = inspectorEl.querySelector('[data-insp-state]');
          const kEl = inspectorEl.querySelector('[data-insp-kills]');
          const cEl = inspectorEl.querySelector('[data-insp-contract]');
          const upgBtn = inspectorEl.querySelector('[data-insp-upg-btn]');
          const tasksUl = inspectorEl.querySelector('[data-insp-tasks]');
          if (hpV) hpV.textContent = `${Math.ceil(u.hp)} / ${u.maxHp}`;
          if (hpF) hpF.style.width = `${clampPct(u.hp, u.maxHp)}%`;
          if (stEl) stEl.textContent = u.falling ? 'Spada na podłoże' : (u.inWater ? 'Płynie przez wodę' : (u.stateLabel || 'Gotowy'));
          if (kEl) kEl.textContent = String(u.kills || 0);
          if (cEl && u.contractSec > 0) cEl.textContent = `Kontrakt: ${Math.ceil(u.contractSec)}s`;
          if (upgBtn && upgCost) upgBtn.disabled = !canAffordQuick(session.resources, upgCost);
          if (tasksUl && tasksFp !== lastTasksFingerprint) {
            lastTasksFingerprint = tasksFp;
            tasksUl.innerHTML = renderTasksListInner(tasks);
          }
        }
        return;
      }

      // --- C. INSPEKCJA PLACU BUDOWY LUB UKOŃCZONEJ BUDOWLI ---
      if (st) {
        const bDef = stDef || { name: st.defId, roleLabel: 'Budowla', desc: '', tip: '', maxLevel: 1, armor: 0 };
        const isSite = Boolean(st.underConstruction);
        const lvl = st.level || 1;
        const key = `s_${st.uid}_${isSite ? 'site' : 'done'}_${lvl}_${st.isOpen ? 1 : 0}_${isWave ? 1 : 0}`;

        if (isSite) {
          const progPct = Math.round((st.buildProgress || 0) * 100);
          const bCnt = st.activeBuilders || 0;
          const siteStatusTxt = bCnt > 0
            ? `Pracuje budowniczych: ${bCnt} (wspólna budowa przyspiesza!)`
            : 'Wstrzymane — czeka na podejście Robotnika lub Inżyniera';

          if (forceFull || key !== inspRenderKey) {
            inspRenderKey = key;
            const thumb = gfx.getStructureThumbnail(st.defId, st.w, st.h, st.dir, 1);
            inspectorEl.innerHTML = `
              <div class="kol-insp-head">
                <div class="kol-insp-portrait"><img src="${thumb}" alt="" /></div>
                <div class="kol-insp-title-box">
                  <span class="kol-insp-badge">PLAC BUDOWY · ${st.w}×${st.h}</span>
                  <h4 class="kol-insp-name">${esc(bDef.name)}</h4>
                  <div class="kol-insp-sub" data-insp-site-sub="1" style="color:${bCnt > 0 ? '#fde68a' : '#f87171'};">${esc(siteStatusTxt)}</div>
                </div>
                <button type="button" class="kol-x-btn" data-insp-act="close" title="Zamknij">×</button>
              </div>

              <div class="kol-stat-bars">
                ${statBarHtml('Postęp budowy', `${progPct}%`, progPct, '#fbbf24', 'bprog')}
                ${statBarHtml('Czas bazowy (1 Robotnik)', `${(st.buildTimeTotal || 4).toFixed(1)} s`, clampPct(st.buildTimeTotal || 4, 28), '#38bdf8')}
              </div>

              <div class="kol-insp-desc">${esc(bDef.desc)}</div>
              <div class="kol-insp-tip"><strong>Zasada budowy:</strong> Budowa rusza dopiero, gdy Robotnik lub Inżynier podejdzie bezpośrednio obok. Więcej budowniczych przyspiesza duże konstrukcje!</div>

              ${!isWave ? `
                <div class="kol-insp-actions">
                  <button type="button" class="kol-btn kol-btn-xs kol-btn-red" data-insp-act="salvage-struct">
                    ${gfx.renderIconSvg('trash', 13)} Anuluj plac budowy (zwrot 100% surowców)
                  </button>
                </div>
              ` : ''}
            `;
          } else {
            const pV = inspectorEl.querySelector('[data-insp-v="bprog"]');
            const pF = inspectorEl.querySelector('[data-insp-f="bprog"]');
            const subEl = inspectorEl.querySelector('[data-insp-site-sub]');
            if (pV) pV.textContent = `${progPct}%`;
            if (pF) pF.style.width = `${progPct}%`;
            if (subEl) {
              subEl.textContent = siteStatusTxt;
              subEl.style.color = bCnt > 0 ? '#fde68a' : '#f87171';
            }
          }
          return;
        }

        const upgCost = sil.getStructureUpgradeCost(st);
        const nextPerk = sil.getStructureNextPerk(st);
        if (forceFull || key !== inspRenderKey) {
          inspRenderKey = key;
          const thumb = gfx.getStructureThumbnail(st.defId, st.w, st.h, st.dir, lvl);
          const towerDmg = bDef.isTower ? Math.round(bDef.damage * (1 + (lvl - 1) * (bDef.isBallista || bDef.isArcane ? 0.30 : 0.28))) : 0;
          const towerRng = bDef.isTower ? (bDef.range + (lvl - 1) * (bDef.isBallista ? 1.8 : 1.5)).toFixed(1) : 0;
          const woodProd = bDef.woodPerMin ? Math.round(bDef.woodPerMin * (1 + (lvl - 1) * 0.56)) : 0;
          const foodProd = bDef.foodPerMin ? Math.round(bDef.foodPerMin * (1 + (lvl - 1) * 0.48)) : 0;
          const spikeDps = bDef.isSpikes ? Math.round(bDef.dps * (1 + (lvl - 1) * 0.38)) : 0;
          const effArmor = (bDef.armor || 0) + (bDef.solidForEnemy ? (lvl - 1) * 2 : 0);

          let towerTag = '';
          if (bDef.isBallista) towerTag = ` (P-Lot x2.2${lvl >= 5 ? ', x2 cele' : ''})`;
          else if (bDef.isArcane) towerTag = ` (Kopuły x${lvl >= 3 ? '3.5' : '3'}${lvl >= 6 ? ', x3 cele' : (lvl >= 4 ? ', x2 cele' : '')})`;
          else if (bDef.isTower) towerTag = lvl >= 6 ? ' (x3 Ogniste AOE)' : (lvl >= 5 ? ' (x2 Ogniste AOE)' : (lvl >= 4 ? ' (x2 cele)' : ''));

          inspectorEl.innerHTML = `
            <div class="kol-insp-head">
              <div class="kol-insp-portrait"><img src="${thumb}" alt="" /></div>
              <div class="kol-insp-title-box">
                <span class="kol-insp-badge">${esc(bDef.roleLabel || 'Konstrukcja')}${bDef.maxLevel > 1 ? ` · POZ. ${lvl}/${bDef.maxLevel}` : ''}</span>
                <h4 class="kol-insp-name">${esc(bDef.name)}</h4>
                <div class="kol-insp-sub" style="color:${bDef.isEnemyStruct ? '#fca5a5' : '#cbd5e1'};">Rozmiar: ${st.w}×${st.h} pola</div>
              </div>
              <button type="button" class="kol-x-btn" data-insp-act="close" title="Zamknij">×</button>
            </div>

            <div class="kol-stat-bars">
              ${statBarHtml('Wytrzymałość (HP)', `${Math.ceil(st.hp)} / ${st.maxHp}`, clampPct(st.hp, st.maxHp), bDef.isEnemyStruct ? '#ef4444' : '#22c55e', 'hp')}
              ${statBarHtml('Pancerz', `${effArmor}`, clampPct(effArmor, 24), '#94a3b8')}
              ${bDef.woodPerMin ? statBarHtml('Produkcja drewna', `+${woodProd}/min`, clampPct(woodProd, 130), '#d97706') : ''}
              ${bDef.foodPerMin ? statBarHtml('Bazowe plony', `+${foodProd}/min`, clampPct(foodProd, 95), '#eab308') : ''}
              ${bDef.isSpikes ? statBarHtml('Obrażenia kolców', `${spikeDps}/s${lvl >= 4 ? ' + spowolnienie' : ''}`, clampPct(spikeDps, 85), '#4ade80') : ''}
              ${bDef.isTower ? statBarHtml('Obrażenia wieży', `${towerDmg}${towerTag}`, clampPct(towerDmg, 160), bDef.isArcane ? '#e879f9' : (bDef.isBallista ? '#38bdf8' : '#f97316')) : ''}
              ${bDef.isTower ? statBarHtml('Zasięg ostrzału', `${towerRng} pól`, clampPct(Number(towerRng), 34), '#c084fc') : ''}
              ${bDef.beds ? statBarHtml('Miejsca (Łóżka)', `${bDef.beds + (lvl - 1) * 2}`, clampPct(bDef.beds + (lvl - 1) * 2, 16), '#38bdf8') : ''}
            </div>

            <div class="kol-insp-desc">${esc(bDef.desc)}</div>
            ${nextPerk && !isWave ? `<div class="kol-perk-box"><strong>Poz. ${lvl + 1} odblokuje:</strong> ${esc(nextPerk)}</div>` : ''}
            ${bDef.tip ? `<div class="kol-insp-tip"><strong>${bDef.isEnemyStruct ? 'Jak usunąć:' : 'Wskazówka:'}</strong> ${esc(bDef.tip)}</div>` : ''}

            ${!bDef.isEnemyStruct ? `
              <div class="kol-insp-actions">
                ${upgCost && !isWave ? `
                  <button type="button" class="kol-btn kol-btn-xs kol-btn-gold" data-insp-act="upgrade-struct" data-insp-upg-btn="1">
                    ${gfx.renderIconSvg('upgrade', 13)} Ulepsz na Poz. ${lvl + 1} (${esc(costInlineText(upgCost))})
                  </button>
                ` : (bDef.maxLevel > 1 && lvl >= bDef.maxLevel ? `<div style="font-size:0.71rem;color:#6ee7b7;text-align:center;">Maksymalny poziom budowli (Poz. ${bDef.maxLevel})</div>` : '')}
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  ${bDef.isGate ? `<button type="button" class="kol-btn kol-btn-xs" data-insp-act="toggle-gate">${st.isOpen ? 'Zamknij bramę' : 'Otwórz bramę'}</button>` : ''}
                  ${bDef.rotatable && !isWave ? `<button type="button" class="kol-btn kol-btn-xs" data-insp-act="rotate-struct">${gfx.renderIconSvg('rotate', 13)} Obróć</button>` : ''}
                  ${!isWave ? `<button type="button" class="kol-btn kol-btn-xs kol-btn-red" data-insp-act="salvage-struct">${gfx.renderIconSvg('trash', 13)} ${bDef.autoOnly || st.autoPlaced ? 'Usuń' : 'Rozbierz (+65%)'}</button>` : ''}
                </div>
              </div>
            ` : ''}
          `;
        } else {
          const hpV = inspectorEl.querySelector('[data-insp-v="hp"]');
          const hpF = inspectorEl.querySelector('[data-insp-f="hp"]');
          const upgBtn = inspectorEl.querySelector('[data-insp-upg-btn]');
          if (hpV) hpV.textContent = `${Math.ceil(st.hp)} / ${st.maxHp}`;
          if (hpF) hpF.style.width = `${clampPct(st.hp, st.maxHp)}%`;
          if (upgBtn && upgCost) upgBtn.disabled = !canAffordQuick(session.resources, upgCost);
        }
      }
    }

    // =======================================================================
    // 9. AKTUALIZACJA HUD, KOLEJKI BUDOWY, DOKU RTS I MODALU OPCJI
    // =======================================================================
    function updateTopBarValues() {
      if (!topBarEl || !session) return;
      const res = session.resources;
      const rates = session.ratesPerMin;
      const def = session.defense;
      const ph = def.phase;
      const isWave = ph === 'active';
      const isVic = isVictoryPhase(ph);
      const maxW = def.finalWave || sil.FINAL_WAVE;

      const setV = (k, val) => { const el = topBarEl.querySelector(`[data-v="${k}"]`); if (el) el.textContent = String(val); };
      const setR = (k, val) => {
        const el = topBarEl.querySelector(`[data-r="${k}"]`);
        if (!el) return;
        const n = Math.round(val || 0);
        el.textContent = n === 0 ? '' : (n > 0 ? `+${n}` : `${n}`);
        el.style.color = n < 0 ? '#f87171' : '#34d399';
      };

      setV('gold', Math.floor(res.gold));
      setV('wood', Math.floor(res.wood));
      setV('stone', Math.floor(res.stone));
      setV('iron', Math.floor(res.iron));
      setV('food', Math.floor(res.food));
      setR('gold', rates.gold); setR('wood', rates.wood); setR('stone', rates.stone); setR('iron', rates.iron); setR('food', rates.food);

      const foodWrap = topBarEl.querySelector('[data-wrap="food"]');
      if (foodWrap) foodWrap.classList.toggle('is-low', res.food < 20);

      const pop = session.units.filter((u) => u.hp > 0 && u.contractSec <= 0).length;
      const beds = sil.getBedsCapacity(session);
      setV('pop', `${pop}/${beds}`);
      setV('throne', `${Math.ceil(def.throne.hp)}`);

      const pill = topBarEl.querySelector('[data-el="wave-pill"]');
      const bqPill = topBarEl.querySelector('[data-el="build-queue"]');
      const delayBtn = topBarEl.querySelector('[data-top-act="delay"]');
      const callBtn = topBarEl.querySelector('[data-top-act="call-wave"]');
      const repairBtn = topBarEl.querySelector('[data-top-act="repair-all"]');

      const activeSites = sil.getActiveBuildSiteCount(session);
      if (bqPill) {
        bqPill.style.display = (!isVic && activeSites > 0) ? '' : 'none';
        if (activeSites > 0) setV('bqueue', `${activeSites}/${sil.MAX_BUILD_QUEUE}`);
      }

      if (pill) {
        pill.classList.toggle('is-active', isWave && !def.isBreatherWave);
        pill.classList.toggle('is-breather', isWave && Boolean(def.isBreatherWave));
        pill.classList.toggle('is-victory', isVic);
      }

      if (isVic) {
        setV('wave', `ZWYCIĘSTWO · ${maxW}/${maxW}`);
        if (delayBtn) delayBtn.style.display = 'none';
        if (callBtn) callBtn.style.display = 'none';
      } else if (isWave) {
        const left = def.enemies.length + def.spawnQueue.length;
        setV('wave', `${def.isBreatherWave ? 'Zwiad' : 'Fala'} ${def.waveNumber}/${maxW} · Wrogowie: ${left}`);
        if (delayBtn) delayBtn.style.display = 'none';
        if (callBtn) callBtn.style.display = 'none';
      } else {
        setV('wave', `Fala ${def.waveNumber}/${maxW} · ${formatTimer(def.prepRemainingSec)}`);
        if (delayBtn) {
          delayBtn.style.display = '';
          const cost = 30 + def.waveNumber * 10;
          delayBtn.textContent = `+30-45s (${cost})`;
          delayBtn.disabled = def.delaysUsed >= def.maxDelaysPerWave || res.gold < cost;
        }
        if (callBtn) callBtn.style.display = '';
      }

      const rep = sil.getRepairAllInfo(session);
      if (repairBtn) {
        repairBtn.style.display = (!isVic && rep.available) ? '' : 'none';
        if (rep.available) setV('repair-txt', `Napraw (${rep.count})`);
      }

      if (dlc) {
        const m = dlc.computeKoloniaSessionMetrics(session);
        ctx.setScore(m.rawScore);
        ctx.setMoves(m.totalBlocksBuilt);
      }
    }

    function updateGuideVisibility() {
      if (!guideEl || !session) return;
      const g = session.guide;
      const allDone = g.steps.builtBlock && g.steps.dugTile && g.steps.startedWave && g.steps.wonWave;
      if (!settings.showTutorialHints || g.dismissed || allDone || isVictoryPhase(session.defense.phase)) {
        guideEl.style.display = 'none';
        return;
      }
      guideEl.style.display = '';
      guideEl.innerHTML = `
        <div class="kol-quest-head">
          <span>Cele startowe</span>
          <button type="button" class="kol-x-btn" data-guide-close="1" title="Ukryj">×</button>
        </div>
        <ul class="kol-quest-list">
          <li class="${g.steps.builtBlock ? 'is-done' : ''}">Wyznacz plac budowy (np. Tartak) — Robotnicy go wzniosą</li>
          <li class="${g.steps.dugTile ? 'is-done' : ''}">Zaznacz tunel Kop [2] (LPM zaznacz · PPM odznacz)</li>
          <li class="${g.steps.startedWave ? 'is-done' : ''}">Rozpocznij walkę przyciskiem „Szturm”</li>
          <li class="${g.steps.wonWave ? 'is-done' : ''}">Przetrwaj fale aż do Fali ${sil.FINAL_WAVE} i zdobądź Obóz Wroga!</li>
        </ul>
      `;
      const closeBtn = guideEl.querySelector('[data-guide-close]');
      if (closeBtn) {
        closeBtn.addEventListener('click', () => { session.guide.dismissed = true; updateGuideVisibility(); });
      }
    }

    function renderDock() {
      if (!dockEl || !session) return;
      if (isVictoryPhase(session.defense.phase)) {
        dockEl.style.display = 'none';
        return;
      }
      dockEl.style.display = '';

      const isWave = session.defense.phase === 'active';
      const tool = session.tool;

      const toolsHtml = `
        <div class="kol-tool-bar">
          <button type="button" class="kol-tool-btn ${tool === 'build' ? 'is-active' : ''}" data-set-tool="build" ${isWave ? 'disabled' : ''}>${gfx.renderIconSvg('build', 13)} Buduj <kbd>1</kbd></button>
          <button type="button" class="kol-tool-btn ${tool === 'dig' ? 'is-active' : ''}" data-set-tool="dig" ${isWave ? 'disabled' : ''}>${gfx.renderIconSvg('pickaxe', 13)} Kop <kbd>2</kbd></button>
          <button type="button" class="kol-tool-btn ${tool === 'units' ? 'is-active' : ''}" data-set-tool="units">${gfx.renderIconSvg('people', 13)} ${isWave ? 'Najemnicy' : 'Ludzie'} <kbd>3</kbd></button>
          <button type="button" class="kol-tool-btn ${tool === 'inspect' ? 'is-active' : ''}" data-set-tool="inspect">${gfx.renderIconSvg('book', 13)} Inspekcja <kbd>4</kbd></button>
          <button type="button" class="kol-tool-btn ${tool === 'salvage' ? 'is-active' : ''}" data-set-tool="salvage" ${isWave ? 'disabled' : ''}>${gfx.renderIconSvg('trash', 13)} Rozbierz <kbd>5</kbd></button>
        </div>
      `;

      let rightTopHtml = '';
      let contentHtml = '';
      let defaultHint = '';

      if (tool === 'build' && !isWave) {
        const cats = [
          { id: 'obrona',    label: 'Obrona' },
          { id: 'przejscia', label: 'Mosty i Schody' },
          { id: 'kolonia',   label: 'Kolonia' },
          { id: 'dlc',       label: 'DLC' }
        ];
        rightTopHtml = `
          <div class="kol-cat-bar">
            ${cats.map((c) => `<button type="button" class="kol-cat-chip ${session.buildCat === c.id ? 'is-active' : ''}" data-set-cat="${c.id}">${c.label}</button>`).join('')}
            <button type="button" class="kol-btn kol-btn-sm" data-dock-act="rotate" title="Obróć schody i kolce (R)">${gfx.renderIconSvg('rotate', 13)} ${session.buildDir === 1 ? 'Prawo' : 'Lewo'} (R)</button>
          </div>
        `;

        const list = sil.BLOCKS.filter((b) => b.cat === session.buildCat && !b.autoOnly);
        contentHtml = `<div class="kol-cards-row">${list.map((b) => {
          const dlcOk = sil.isDlcUnlocked(session, b.dlcKey);
          const waveOk = session.defense.waveNumber >= (b.unlockWave || 1);
          const unlocked = dlcOk && waveOk;
          const thumb = gfx.getStructureThumbnail(b.id, b.w, b.h, session.buildDir, 1);
          const sel = session.selectedBlockId === b.id;
          const bSec = sil.computeBuildTimeSec(b);
          const lockLabel = !dlcOk ? 'DLC zablokowane' : `Od Fali ${b.unlockWave}`;
          return `
            <button type="button" class="kol-slot ${sel ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}" data-pick-block="${b.id}" data-tip="${esc(`${b.name} (${bSec}s budowy): ${b.desc}`)}" ${!unlocked ? 'disabled' : ''}>
              <div class="kol-slot-thumb">
                <img src="${thumb}" alt="" />
                ${!unlocked ? `<span class="kol-slot-lock">${gfx.renderIconSvg('lock', 15)}</span>` : ''}
              </div>
              <div class="kol-slot-info">
                <div class="kol-slot-name">${esc(b.name)}</div>
                <div class="kol-slot-cost">${unlocked ? costHtml(b.cost) : `<span style="color:#fbbf24;">${lockLabel}</span>`}</div>
              </div>
            </button>
          `;
        }).join('')}</div>`;

        const activeDef = sil.BLOCK_MAP.get(session.selectedBlockId);
        const bSec = activeDef ? sil.computeBuildTimeSec(activeDef) : 0;
        const usedQ = sil.getActiveBuildSiteCount(session);
        defaultHint = activeDef && !activeDef.autoOnly
          ? `<strong>${esc(activeDef.name)} (${bSec}s):</strong> ${esc(activeDef.desc)} (Kolejka: ${usedQ}/${sil.MAX_BUILD_QUEUE})`
          : `Wybierz obiekt (kolejka budowania: ${usedQ}/${sil.MAX_BUILD_QUEUE}). Robotnicy muszą podejść, aby rozpocząć budowę!`;
      } else if (tool === 'units') {
        const list = sil.UNITS.filter((u) => (isWave ? u.group === 'merc' : true));
        contentHtml = `<div class="kol-cards-row">${list.map((u) => {
          const isMerc = u.group === 'merc';
          const unlocked = sil.isUnitUnlocked(session, u.id);
          const port = gfx.getUnitPortrait(u.id, 1, 'default');
          return `
            <button type="button" class="kol-slot ${!unlocked ? 'is-locked' : ''}" data-recruit-unit="${u.id}" data-tip="${esc(`${u.name}: ${u.desc}`)}" style="${isMerc ? 'border-color:rgba(244,63,94,0.45);' : ''}" ${!unlocked ? 'disabled' : ''}>
              <div class="kol-slot-thumb">
                <img src="${port}" alt="" />
                ${!unlocked ? `<span class="kol-slot-lock">${gfx.renderIconSvg('lock', 16)}</span>` : ''}
              </div>
              <div class="kol-slot-info">
                <div class="kol-slot-name">${esc(u.name)}</div>
                <div class="kol-slot-cost">${unlocked ? costHtml(u.cost) : `<span style="color:#fbbf24;">Od Fali ${u.unlockWave}</span>`}</div>
              </div>
            </button>
          `;
        }).join('')}</div>`;
        const intel = session.defense.aiMemory && session.defense.aiMemory.lastAdaptationNote;
        defaultHint = isWave
          ? 'Kliknij wroga (kopułę, balon, podkopywacza), aby zobaczyć kontrę! Najemnicy wchodzą natychmiast.'
          : (intel ? `<strong>Wywiad AI:</strong> ${esc(intel)}` : 'Odblokowuj Łowcę Nieba (F8), Maga Bitewnego (F9), Strażnika Tuneli (F11) i Czempiona Korony (F16)!');
      } else if (tool === 'dig') {
        const maxDig = sil.MAX_MANUAL_DIG_ORDERS || 16;
        defaultHint = `<strong>LPM przeciągnij:</strong> zaznacz do wykopania (maks. ${maxDig} pól) · <strong>PPM przeciągnij:</strong> odznacz zaznaczone bloki!`;
      } else if (tool === 'inspect') {
        const intel = session.defense.aiMemory && session.defense.aiMemory.lastAdaptationNote;
        defaultHint = `Kliknij postać (10 skórek + awans Poz. 1–10), plac budowy lub budowlę (Poz. 1–7). ${intel ? `<strong>Wywiad:</strong> ${esc(intel)}` : ''}`;
      } else if (tool === 'salvage') {
        defaultHint = 'Kliknij plac budowy (zwrot 100% surowców) albo gotową budowlę (zwrot 65% surowców).';
      }

      dockEl.innerHTML = `
        <div class="kol-dock-top">${toolsHtml}${rightTopHtml}</div>
        ${contentHtml}
        <div class="kol-dock-status">
          <span data-dock-tip="1">${defaultHint}</span>
          <span>${tool === 'dig' ? 'WASD / ŚPM: kamera · PPM: odznacz kopanie' : 'WASD / PPM: kamera · Kółko: zoom · R: obrót'}</span>
        </div>
      `;
      updateDockAffordability();
    }

    function updateDockAffordability() {
      if (!dockEl || !session) return;
      dockEl.querySelectorAll('[data-pick-block]').forEach((btn) => {
        const def = sil.BLOCK_MAP.get(btn.dataset.pickBlock);
        if (def && sil.isBlockUnlocked(session, def.id)) {
          btn.classList.toggle('is-poor', !canAffordQuick(session.resources, def.cost));
        }
      });
      dockEl.querySelectorAll('[data-recruit-unit]').forEach((btn) => {
        const def = sil.UNIT_MAP.get(btn.dataset.recruitUnit);
        if (def && sil.isUnitUnlocked(session, def.id)) {
          btn.classList.toggle('is-poor', !canAffordQuick(session.resources, def.cost));
        }
      });
    }

    function openInGameModal() {
      if (modalEl) return;
      modalOpen = true;
      modalEl = document.createElement('div');
      modalEl.className = 'kol-modal-bg';
      modalEl.innerHTML = `
        <div class="kol-modal-card">
          <div class="kol-drawer-head">
            <h3 class="kol-drawer-title">Opcje kampanii, grafiki i audio</h3>
            <button type="button" class="kol-x-btn" data-mod-act="close" title="Wznów">×</button>
          </div>
          <div class="kol-drawer-body">
            ${buildSettingsRowsHtml()}
            <div class="kol-row" style="font-size:0.75rem;color:#94a3b8;">
              <span>Aktualny utwór: <strong data-mod-track-name="1" style="color:var(--kol-gold-hi);">${esc(music.getCurrentTrackName())}</strong></span>
              <button type="button" class="kol-btn kol-btn-xs" data-mod-act="next-track">${gfx.renderIconSvg('skip', 12)} Zmień utwór</button>
            </div>
          </div>
          <div class="kol-drawer-foot" style="flex-wrap:wrap;">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="kol-btn kol-btn-sm" data-mod-act="export">${gfx.renderIconSvg('save', 14)} Zapisz .json</button>
              <button type="button" class="kol-btn kol-btn-sm" data-mod-act="import">${gfx.renderIconSvg('upload', 14)} Wczytaj</button>
              <button type="button" class="kol-btn kol-btn-sm kol-btn-red" data-mod-act="main-menu">Menu główne</button>
            </div>
            <button type="button" class="kol-btn kol-btn-sm kol-btn-gold" data-mod-act="close">Wznów</button>
          </div>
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
        else if (act === 'next-track') {
          const name = music.nextTrack();
          playSfx('playClick');
          const lbl = modalEl.querySelector('[data-mod-track-name]');
          if (lbl) lbl.textContent = name;
          ctx.toast(`Muzyka: ${name}`, 'info');
        } else if (act === 'export') {
          const r = sil.exportSaveFile(session);
          ctx.toast(r.ok ? `Zapisano: ${r.filename}` : r.reason, r.ok ? 'ok' : 'error');
        } else if (act === 'import') {
          closeInGameModal(); fileInput.click();
        } else if (act === 'main-menu') {
          sil.saveAutosave(session); closeInGameModal(); openMainMenu(null);
        }
      });
    }

    function closeInGameModal() {
      if (modalEl) { modalEl.remove(); modalEl = null; }
      modalOpen = false;
    }

    // =======================================================================
    // 10. ZDARZENIA HUD, INSPEKTORA, KAMERY, MYSZY I KLAWIATURY
    // =======================================================================
    function bindTopBarEvents(el) {
      el.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-top-act]');
        if (!btn || !session) return;
        const act = btn.dataset.topAct;

        if (act === 'call-wave') {
          const r = sil.startWaveNow(session, simCallbacks);
          if (!r.ok) { playSfx('playError'); ctx.toast(r.reason, 'warn'); }
          else { updateTopBarValues(); renderDock(); }
        } else if (act === 'delay') {
          const r = sil.delayWave(session);
          if (r.ok) { playSfx('playClick'); ctx.toast(`Przesunięto falę o +${r.addedSec}s.`, 'info'); updateTopBarValues(); }
          else { playSfx('playError'); ctx.toast(r.reason, 'warn'); }
        } else if (act === 'repair-all') {
          const r = sil.repairAllStructures(session);
          if (r.ok) { playSfx('playTile', 4); ctx.toast(`Naprawiono ${r.repaired} uszkodzonych budowli.`, 'ok'); updateTopBarValues(); }
          else { playSfx('playError'); ctx.toast(r.reason, 'warn'); }
        } else if (act === 'toggle-music') {
          const nextOn = !settings.musicEnabled;
          settings = sil.saveSettings({ musicEnabled: nextOn });
          applyMasterAudio(undefined, nextOn);
          playSfx('playToggle', nextOn);
          ctx.toast(nextOn ? `Muzyka: ${music.getCurrentTrackName()}` : 'Muzyka wyciszona.', 'info');
        } else if (act === 'next-track') {
          const name = music.nextTrack();
          playSfx('playClick');
          ctx.toast(`Następny utwór: ${name}`, 'info');
        } else if (act === 'export') {
          const r = sil.exportSaveFile(session);
          playSfx(r.ok ? 'playClick' : 'playError');
          ctx.toast(r.ok ? `Zapisano: ${r.filename}` : r.reason, r.ok ? 'ok' : 'error');
        } else if (act === 'open-modal') {
          playSfx('playClick'); openInGameModal();
        }
      });
    }

    function bindCamPadEvents(el) {
      el.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-cam-act]');
        if (!btn || !camera || !session) return;
        const act = btn.dataset.camAct;
        playSfx('playClick');
        if (act === 'king') {
          camera.setPosition(Math.max(camera.width * 0.5, 18 * ts), (session.world.kingGroundY - 2) * ts);
        } else if (act === 'front') {
          let fx = 30;
          if (session.defense.enemies.length > 0) fx = session.defense.enemies[0].x - 4;
          else session.world.structures.forEach((st) => {
            const b = sil.BLOCK_MAP.get(st.defId);
            if (b && !b.isEnemyStruct && st.x > fx) fx = st.x;
          });
          camera.setPosition(fx * ts, (session.world.kingGroundY - 2) * ts);
        } else if (act === 'zoom-in') {
          camera.setZoom(camera.zoom + 0.18);
        } else if (act === 'zoom-out') {
          camera.setZoom(camera.zoom - 0.18);
        }
      });
    }

    function bindDockEvents(el) {
      el.addEventListener('pointerover', (e) => {
        const slot = e.target.closest('[data-tip]');
        if (!slot) return;
        const tipBox = el.querySelector('[data-dock-tip]');
        if (tipBox) tipBox.textContent = slot.dataset.tip;
      });

      el.addEventListener('click', (e) => {
        if (!session) return;
        const toolBtn = e.target.closest('[data-set-tool]');
        if (toolBtn) {
          session.tool = toolBtn.dataset.setTool;
          session.commandingMoveUnitId = null;
          pointer.digDragging = false;
          pointer.undigDragging = false;
          playSfx('playClick');
          renderDock();
          syncInspector(true);
          return;
        }
        const catBtn = e.target.closest('[data-set-cat]');
        if (catBtn) {
          session.buildCat = catBtn.dataset.setCat;
          const first = sil.BLOCKS.find((b) => b.cat === session.buildCat && !b.autoOnly && sil.isBlockUnlocked(session, b.id));
          if (first) { session.selectedBlockId = first.id; session.selectedBlockDef = first; }
          playSfx('playTabSwitch');
          renderDock();
          return;
        }
        const dockAct = e.target.closest('[data-dock-act]');
        if (dockAct && dockAct.dataset.dockAct === 'rotate') {
          session.buildDir = session.buildDir === 1 ? -1 : 1;
          playSfx('playClick');
          renderDock();
          return;
        }
        const blockBtn = e.target.closest('[data-pick-block]');
        if (blockBtn) {
          const def = sil.BLOCK_MAP.get(blockBtn.dataset.pickBlock);
          if (def && !def.autoOnly && sil.isBlockUnlocked(session, def.id)) {
            session.selectedBlockId = def.id;
            session.selectedBlockDef = def;
            session.tool = 'build';
            session.commandingMoveUnitId = null;
            playSfx('playClick');
            renderDock();
            syncInspector(true);
          }
          return;
        }
        const recBtn = e.target.closest('[data-recruit-unit]');
        if (recBtn) {
          const r = sil.recruitUnit(session, recBtn.dataset.recruitUnit, {
            onRecruit(u) {
              if (particles) particles.burst(u.x * ts + ts * 0.5, u.y * ts + ts * 0.5, { count: pCnt(14), colors: ['#38bdf8', '#fde047'] });
            }
          });
          if (r.ok) {
            playSfx('playTile', 4);
            ctx.toast(`Zrekrutowano: ${r.unit.name} (${sil.UNIT_MAP.get(r.unit.role).name})`, 'ok');
            updateTopBarValues();
            updateDockAffordability();
          } else {
            playSfx('playError');
            ctx.toast(r.reason, 'warn');
          }
        }
      });
    }

    function bindInspectorEvents(el) {
      el.addEventListener('change', (e) => {
        if (!session) return;
        const roleSel = e.target.closest('[data-insp-role]');
        if (roleSel && session.selectedUnitId) {
          const r = sil.changeUnitRole(session, session.selectedUnitId, roleSel.value);
          if (r.ok) {
            playSfx('playTile', 4);
            ctx.toast(`Zmieniono profesję ${r.unit.name} na: ${r.roleName}`, 'ok');
            updateTopBarValues();
            syncInspector(true);
          } else {
            playSfx('playError');
            ctx.toast(r.reason, 'warn');
            syncInspector(true);
          }
        }
      });

      el.addEventListener('click', (e) => {
        if (!session) return;

        const skinBtn = e.target.closest('[data-pick-skin]');
        if (skinBtn && session.selectedUnitId) {
          const r = sil.setUnitSkin(session, session.selectedUnitId, skinBtn.dataset.pickSkin);
          if (r.ok) {
            playSfx('playTile', 5);
            if (particles) {
              particles.burst(r.unit.x * ts + ts * 0.5, r.unit.y * ts + ts * 0.3, {
                count: pCnt(14), colors: ['#fde047', '#38bdf8', '#f8fafc'], gravity: -20
              });
            }
            ctx.toast(`${r.unit.name} założył skórkę: ${r.skinName}`, 'ok');
            syncInspector(true);
          } else {
            playSfx('playError');
            ctx.toast(r.reason, 'warn');
          }
          return;
        }

        const btn = e.target.closest('[data-insp-act]');
        if (!btn) return;
        const act = btn.dataset.inspAct;

        if (act === 'close') {
          clearSelection(); playSfx('playClick');
        } else if (act === 'focus-unit' && camera) {
          const u = session.units.find((x) => x.id === session.selectedUnitId);
          if (u) camera.setPosition(u.x * ts, u.y * ts);
        } else if (act === 'focus-enemy' && camera) {
          const en = session.defense.enemies.find((x) => x.id === session.selectedEnemyId);
          if (en) camera.setPosition(en.x * ts, en.y * ts);
        } else if (act === 'cmd-move' && session.selectedUnitId) {
          session.commandingMoveUnitId = session.commandingMoveUnitId === session.selectedUnitId ? null : session.selectedUnitId;
          playSfx('playClick');
          syncInspector(true);
        } else if (act === 'cmd-hold' && session.selectedUnitId) {
          session.commandingMoveUnitId = null;
          const r = sil.issueUnitOrder(session, session.selectedUnitId, 'hold');
          playSfx(r.ok ? 'playClick' : 'playError');
          if (r.ok) ctx.toast(r.msg, 'info');
          syncInspector(true);
        } else if (act === 'cmd-retreat' && session.selectedUnitId) {
          session.commandingMoveUnitId = null;
          const r = sil.issueUnitOrder(session, session.selectedUnitId, 'retreat');
          playSfx(r.ok ? 'playClick' : 'playError');
          if (r.ok) ctx.toast(r.msg, 'info');
          syncInspector(true);
        } else if (act === 'cmd-auto' && session.selectedUnitId) {
          session.commandingMoveUnitId = null;
          const r = sil.issueUnitOrder(session, session.selectedUnitId, 'auto');
          playSfx(r.ok ? 'playClick' : 'playError');
          if (r.ok) ctx.toast(r.msg, 'info');
          syncInspector(true);
        } else if (act === 'upgrade-unit' && session.selectedUnitId) {
          const r = sil.upgradeUnit(session, session.selectedUnitId);
          if (r.ok) {
            playSfx('playWin');
            if (particles) particles.burst(r.unit.x * ts + ts * 0.5, r.unit.y * ts, { count: pCnt(20), colors: ['#fef08a', '#38bdf8'] });
            ctx.toast(`${r.unit.name} awansuje na Poziom ${r.level}!`, 'ok');
            updateTopBarValues();
            syncInspector(true);
          } else {
            playSfx('playError');
            ctx.toast(r.reason, 'warn');
          }
        } else if (act === 'upgrade-struct' && session.selectedStructId) {
          const r = sil.upgradeStructure(session, session.selectedStructId);
          if (r.ok) {
            playSfx('playTile', 5);
            if (particles && r.structure) {
              particles.burst((r.structure.x + r.structure.w * 0.5) * ts, (r.structure.y - r.structure.h * 0.5 + 0.5) * ts, {
                count: pCnt(20), colors: ['#fde047', '#f8fafc'], gravity: 120
              });
            }
            ctx.toast(r.perk ? `Poz. ${r.level}: ${r.perk}` : `Ulepszono budowlę na Poziom ${r.level}!`, 'ok');
            updateTopBarValues();
            syncInspector(true);
          } else {
            playSfx('playError');
            ctx.toast(r.reason, 'warn');
          }
        } else if (act === 'toggle-gate') {
          const r = sil.toggleGateAt(session, session.selectedStructId);
          if (r.ok) { playSfx('playClick'); syncInspector(true); }
        } else if (act === 'rotate-struct') {
          const st = session.world.structures.get(session.selectedStructId);
          if (st) {
            const r = sil.rotateStructureAt(session, st.x, st.y);
            if (r.ok) { playSfx('playClick'); syncInspector(true); }
          }
        } else if (act === 'salvage-struct') {
          const st = session.world.structures.get(session.selectedStructId);
          if (st) {
            const r = sil.salvageStructureAt(session, st.x, st.y);
            if (r.ok) {
              playSfx('playTile', 1);
              ctx.toast(r.wasSite ? 'Anulowano plac budowy (zwrot 100% surowców).' : 'Rozebrano budowlę (+65% surowców).', 'info');
              updateTopBarValues();
              renderDock();
              syncInspector(true);
            } else {
              playSfx('playError');
              if (r.reason) ctx.toast(r.reason, 'warn');
            }
          }
        }
      });
    }

    function hitTestEnemy(wx, wy) {
      if (!session || !session.defense) return null;
      const list = session.defense.enemies;
      for (let i = list.length - 1; i >= 0; i--) {
        const e = list[i];
        if (!e || e.hp <= 0) continue;
        if (e.kind === 'siege_tower') {
          if (Math.abs(wx - (e.x + 0.5)) < 1.5 && wy >= e.y - 3.2 && wy <= e.y + 1.2) return e;
        } else if (e.isFlying) {
          if (Math.abs(wx - (e.x + 0.5)) < 1.7 && wy >= e.y - 2.1 && wy <= e.y + 1.1) return e;
        } else if (e.isVehicle) {
          if (Math.abs(wx - (e.x + 0.5)) < 1.6 && wy >= e.y - 1.9 && wy <= e.y + 1.2) return e;
        } else if (e.isCavalry) {
          if (Math.abs(wx - (e.x + 0.5)) < 1.4 && wy >= e.y - 1.6 && wy <= e.y + 1.2) return e;
        } else if (e.kind.indexOf('boss') === 0 || e.kind === 'juggernaut' || e.kind === 'iron_colossus') {
          if (Math.hypot(e.x + 0.5 - wx, e.y - 0.3 - wy) < 1.75) return e;
        } else {
          if (Math.hypot(e.x + 0.5 - wx, e.y + 0.1 - wy) < 1.3) return e;
        }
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
      if (en) {
        session.selectedEnemyId = en.id;
        session.selectedUnitId = null;
        session.selectedStructId = null;
        session.commandingMoveUnitId = null;
        playSfx('playClick');
        syncInspector(true);
        return true;
      }
      const u = hitTestUnit(wx, wy);
      if (u) {
        session.selectedUnitId = u.id;
        session.selectedEnemyId = null;
        session.selectedStructId = null;
        session.commandingMoveUnitId = null;
        playSfx('playClick');
        syncInspector(true);
        return true;
      }
      const st = sil.getStructureAt(session.world, gx, gy);
      if (st) {
        session.selectedStructId = st.uid;
        session.selectedUnitId = null;
        session.selectedEnemyId = null;
        session.commandingMoveUnitId = null;
        playSfx('playClick');
        syncInspector(true);
        return true;
      }
      return false;
    }

    function updatePointerTile(canvas, e) {
      if (!camera || !canvasApi) return;
      const rect = canvas.getBoundingClientRect();
      const sx = (e.clientX - rect.left) * (canvasApi.width / Math.max(1, rect.width));
      const sy = (e.clientY - rect.top) * (canvasApi.height / Math.max(1, rect.height));
      const wp = camera.screenToWorld(sx, sy);
      pointer.worldX = wp.x / ts;
      pointer.worldY = wp.y / ts;
    }

    function bindCanvasPointerEvents(canvas) {
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      canvas.addEventListener('pointerdown', (e) => {
        if (!session || modalOpen) return;
        updatePointerTile(canvas, e);
        pointer.inside = true;

        const gx = Math.floor(pointer.worldX);
        const gy = Math.floor(pointer.worldY);
        const isPrep = session.defense.phase === 'prep';
        const isVic = isVictoryPhase(session.defense.phase);

        if (e.button === 2 && session.tool === 'dig' && isPrep && !session.commandingMoveUnitId) {
          pointer.undigDragging = true;
          pointer.digDragging = false;
          pointer.digStartX = gx;
          pointer.digStartY = gy;
          return;
        }

        if (e.button === 2 || e.button === 1) {
          pointer.panning = true;
          pointer.panStartX = e.clientX;
          pointer.panStartY = e.clientY;
          pointer.panX = e.clientX;
          pointer.panY = e.clientY;
          pointer.panMoved = false;
          return;
        }
        if (e.button !== 0 || isVic) return;

        if (session.commandingMoveUnitId) {
          const r = sil.issueUnitOrder(session, session.commandingMoveUnitId, 'move', { x: gx, y: gy });
          session.commandingMoveUnitId = null;
          playSfx(r.ok ? 'playFlag' : 'playError', true);
          if (r.msg) ctx.toast(r.msg, 'ok');
          syncInspector(true);
          return;
        }

        if (!isPrep || session.tool === 'inspect' || session.tool === 'units') {
          if (!inspectEntityAt(pointer.worldX, pointer.worldY, gx, gy)) clearSelection();
          return;
        }

        const directEnemy = hitTestEnemy(pointer.worldX, pointer.worldY);
        if (directEnemy) {
          session.selectedEnemyId = directEnemy.id;
          session.selectedUnitId = null;
          session.selectedStructId = null;
          playSfx('playClick');
          syncInspector(true);
          return;
        }

        if (session.tool === 'build') {
          const r = sil.placeStructure(session, session.selectedBlockId, gx, gy, session.buildDir, {
            onBuild(st) {
              if (particles) {
                particles.burst((st.x + st.w * 0.5) * ts, (st.y - st.h * 0.5 + 0.5) * ts, {
                  count: pCnt(10), colors: ['#d99b52', '#fde047'], gravity: 180
                });
              }
            }
          });
          if (r.ok) {
            playSfx('playTile', 3);
            const hasBuilder = session.units.some((u) => u && u.hp > 0 && (u.role === 'worker' || u.role === 'engineer'));
            if (!hasBuilder) ctx.toast('Wyznaczono plac budowy, ale nie masz Robotników ani Inżynierów!', 'warn');
            updateTopBarValues();
            renderDock();
            updateGuideVisibility();
          } else {
            playSfx('playError');
            ctx.toast(r.reason, 'warn');
          }
          return;
        }

        if (session.tool === 'dig') {
          pointer.digDragging = true;
          pointer.undigDragging = false;
          pointer.digStartX = gx;
          pointer.digStartY = gy;
          return;
        }

        if (session.tool === 'salvage') {
          const r = sil.salvageStructureAt(session, gx, gy);
          if (r.ok) {
            playSfx('playTile', 1);
            ctx.toast(r.wasSite ? 'Anulowano plac budowy (zwrot 100%).' : 'Rozebrano budowlę (+65%).', 'info');
            updateTopBarValues();
            renderDock();
            syncInspector(true);
          } else {
            playSfx('playError');
            if (r.reason) ctx.toast(r.reason, 'warn');
          }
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
          pointer.panX = e.clientX;
          pointer.panY = e.clientY;
        }
        updatePointerTile(canvas, e);
      });

      const finishPointer = (e) => {
        if (pointer.undigDragging && session) {
          pointer.undigDragging = false;
          const r = sil.removeDigRect(session, pointer.digStartX, pointer.digStartY, Math.floor(pointer.worldX), Math.floor(pointer.worldY));
          if (r.ok && r.removed > 0) {
            playSfx('playClick');
            ctx.toast(`Odznaczono z kopania: ${r.removed} pól.`, 'info');
          }
          return;
        }

        if (pointer.panning && !pointer.panMoved && e && e.button === 2 && session && !isVictoryPhase(session.defense.phase)) {
          if (session.commandingMoveUnitId) {
            session.commandingMoveUnitId = null;
            syncInspector(true);
          } else if (session.selectedUnitId) {
            const gx = Math.floor(pointer.worldX);
            const gy = Math.floor(pointer.worldY);
            const r = sil.issueUnitOrder(session, session.selectedUnitId, 'move', { x: gx, y: gy });
            if (r.ok) { playSfx('playFlag', true); ctx.toast(r.msg, 'ok'); syncInspector(true); }
          } else {
            inspectEntityAt(pointer.worldX, pointer.worldY, Math.floor(pointer.worldX), Math.floor(pointer.worldY));
          }
        }

        pointer.panning = false;
        if (pointer.digDragging && session) {
          pointer.digDragging = false;
          const r = sil.addDigRect(session, pointer.digStartX, pointer.digStartY, Math.floor(pointer.worldX), Math.floor(pointer.worldY));
          if (r.ok && r.added > 0) {
            playSfx('playFlag', true);
            const maxDig = sil.MAX_MANUAL_DIG_ORDERS || 16;
            const used = maxDig - (r.remaining || 0);
            ctx.toast(`Wyznaczono do wykopania: ${r.added} pól (${used}/${maxDig}). Górnicy ruszają!`, 'ok');
            updateGuideVisibility();
          } else if (!r.ok && r.reason) {
            playSfx('playError');
            ctx.toast(r.reason, 'warn');
          }
        }
      };

      canvas.addEventListener('pointerup', finishPointer);
      canvas.addEventListener('pointerleave', () => {
        pointer.inside = false;
        pointer.panning = false;
        pointer.digDragging = false;
        pointer.undigDragging = false;
      });

      canvas.addEventListener('wheel', (e) => {
        if (!camera || modalOpen) return;
        e.preventDefault();
        camera.setZoom(camera.zoom + (e.deltaY > 0 ? -0.12 : 0.12));
      }, { passive: false });
    }

    function tickCameraKeyboard(dt) {
      if (!camera) return;
      const spd = (560 * settings.cameraSpeed) / camera.zoom;
      let dx = 0;
      let dy = 0;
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
        if (session.commandingMoveUnitId) { session.commandingMoveUnitId = null; syncInspector(true); return; }
        if (session.selectedUnitId || session.selectedEnemyId || session.selectedStructId) { clearSelection(); return; }
      }
      if (modalOpen) return;

      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      keysDown.add(k);

      if (isVictoryPhase(session.defense.phase)) return;
      const isPrep = session.defense.phase === 'prep';
      if (k === 'r' && isPrep) {
        session.buildDir = session.buildDir === 1 ? -1 : 1;
        playSfx('playClick');
        renderDock();
      } else if (k === '1' && isPrep) { session.tool = 'build'; renderDock(); }
      else if (k === '2' && isPrep)   { session.tool = 'dig'; renderDock(); }
      else if (k === '3')             { session.tool = 'units'; renderDock(); }
      else if (k === '4')             { session.tool = 'inspect'; renderDock(); }
      else if (k === '5' && isPrep)   { session.tool = 'salvage'; renderDock(); }
    });

    ctx.on(document, 'keyup', (e) => {
      keysDown.delete(String(e.key || '').toLowerCase());
    });

    ctx.addCleanup(() => {
      destroyed = true;
      if (session && session.defense.phase !== 'defeat') sil.saveAutosave(session);
      music.destroy();
      teardownMenu();
      teardownGameplay();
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
        return {
          data: { autosave: true },
          summary: `Fala ${session.defense.waveNumber}/${sil.FINAL_WAVE} · Ludzie: ${session.units.length} · Złoto: ${Math.floor(session.resources.gold)}`
        };
      },
      unmount() {
        destroyed = true;
        if (session && session.defense.phase !== 'defeat') sil.saveAutosave(session);
        music.destroy();
        teardownMenu();
        teardownGameplay();
      }
    };
  }

  // =========================================================================
  // 11. REJESTRACJA W UNIWERSALNYM SILNIKU GIER (window.GameEngine)
  // =========================================================================
  GameEngine.register(GAME_ID, {
    _instance: null,

    mount(ctx, savedData) {
      ctx.setHudConfig({ showScore: true, showTime: true, showMoves: true, showBest: true });
      ctx.input.showTouchPad(false);
      ctx.setUndoAvailable(false);
      ctx.setHintAvailable(false);
      ctx.setSubbar(null);

      ctx.board.innerHTML = '<div class="mg-empty">Ładowanie modułów Średniowiecznej Kolonii Króla...</div>';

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
