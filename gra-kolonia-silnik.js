/* ==========================================================================
   MECEPY GRY — Średniowieczna Kolonia Króla: Silnik Logiki, AI i Oblężenia
   Plik: gra-kolonia-silnik.js (Plik 2/3 — Auto-Szyby + TaskQueue + 11/13 Klas)
   Wykorzystuje GameEngine v2.0: RNG, ProcGen (Simplex Noise), Math2D, Storage.
   Zawiera:
     - 4 rozmiary map + szczelne niecki wodne + pływanie po górnej tafli
     - Automatyczne szyby z drabiną (stawiane i przedłużane w dół przez górników;
       usunięte z ręcznego budowania i wywalone zbugowane samowykopywanie)
     - Autonomiczne kopanie rud złota i żelaza przez górników (z priorytetem
       dla ręcznych zleceń gracza)
     - Obrona ostateczna dla cywilów (kilof / sierp / młot)
     - Jawna Lista Zadań AI (taskQueue) dla każdej postaci
     - Min. 1:30 między falami + losowe opóźnienie (+30-45s) + Fale Wytchnienia
     - 11 jednostek gracza (4 stopniowo odblokowywane: Pikinier, Kusznik,
       Paladyn z aurą leczenia, Kanonier z kulami obszarowymi)
     - 13 wrogów i pojazdów (nowi: Wilczy Jeździec, Podpalacz, Szaman Wojenny,
       Ciężki Młot) + Adaptacyjne AI wrogów z bezpiecznikiem balansu
   Eksport globalny: window.KoloniaSilnik
   ========================================================================== */
(function () {
  'use strict';

  const SAVE_SIG = 'MECEPY_KOLONIA_V5';
  const SETTINGS_KEY = 'mecepy_kolonia_settings_v2';
  const AUTOSAVE_KEY = 'mecepy_kolonia_autosave_v2';

  const TILES = Object.freeze({
    AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, ORE_IRON: 4, ORE_GOLD: 5, WATER: 6, BEDROCK: 7
  });

  const FOG = Object.freeze({
    HIDDEN: 0, EXPLORED: 1, VISIBLE: 2
  });

  function eng() { return window.GameEngine || null; }
  function clamp(v, lo, hi) {
    const m = eng() && eng().Math2D;
    return m ? m.clamp(v, lo, hi) : (v < lo ? lo : (v > hi ? hi : v));
  }

  function createRng(seed) {
    const rApi = eng() && eng().RNG;
    if (rApi && typeof rApi.create === 'function') return rApi.create(seed);
    let s = (typeof seed === 'number' ? seed : 1234567) >>> 0;
    const next = () => {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    return {
      seed: s,
      next,
      range: (a, b) => a + next() * (b - a),
      int: (a, b) => Math.floor(a + next() * (b - a + 1)),
      chance: (p) => next() < p,
      pick: (arr) => arr[Math.floor(next() * arr.length)]
    };
  }

  function createNoise(seed) {
    const pApi = eng() && eng().ProcGen;
    if (pApi && typeof pApi.createNoise === 'function') return pApi.createNoise(seed);
    return {
      fbm: (x, y) => 0.5 + 0.4 * Math.sin(x * 1.7 + y * 0.9),
      simplex2D: (x, y) => Math.sin(x * 2.1) * Math.cos(y * 1.9)
    };
  }

  function randomSeedText() {
    const words = ['KORONA', 'BASTION', 'ZAMEK', 'SZCZYT', 'DOLINA', 'TARCZA', 'GROD', 'ZLOTY'];
    const w = words[Math.floor(Math.random() * words.length)];
    const n = Math.floor(1000 + Math.random() * 9000);
    return `${w}-${n}`;
  }

  // =========================================================================
  // 1. ROZMIARY MAP, PRESETY, TRUDNOŚĆ (MIN. 1:30 PRZERWY) I USTAWIENIA
  // =========================================================================
  const WORLD_SIZES = Object.freeze([
    { id: 'compact',  label: 'Kompaktowa',  desc: 'Szybkie starcia (96×42)',     width: 96,  height: 42 },
    { id: 'standard', label: 'Standardowa', desc: 'Zrównoważona mapa (140×48)',  width: 140, height: 48 },
    { id: 'large',    label: 'Ogromna',     desc: 'Rozległe królestwo (196×54)', width: 196, height: 54 },
    { id: 'royal',    label: 'Królewska',   desc: 'Wielkie oblężenia (256×60)',  width: 256, height: 60 }
  ]);

  const WORLD_PRESETS = Object.freeze([
    {
      id: 'classic_hills',
      name: 'Klasyczne Wzgórza',
      desc: 'Łagodne wzgórza, bogate złoża pod ziemią i szerokie przedpole pod fortyfikacje.',
      hillAmp: 4.0,
      waterChance: 0.45,
      oreMult: 1.0,
      baseGroundRatio: 0.46
    },
    {
      id: 'high_citadel',
      name: 'Górska Twierdza',
      desc: 'Wyżej położony zamek Króla z naturalnym spadkiem terenu w stronę obozu wroga.',
      hillAmp: 6.0,
      waterChance: 0.25,
      oreMult: 1.12,
      baseGroundRatio: 0.42
    },
    {
      id: 'river_valley',
      name: 'Dolina z Fosami',
      desc: 'Płaska dolina z kilkoma naturalnymi zbiornikami wodnymi spowalniającymi szturm.',
      hillAmp: 2.2,
      waterChance: 0.90,
      oreMult: 0.95,
      baseGroundRatio: 0.48
    },
    {
      id: 'deep_mines',
      name: 'Bogate Podziemia',
      desc: 'Głębsze warstwy skalne pełne żył żelaza i złota dla szybkiej rozbudowy.',
      hillAmp: 3.0,
      waterChance: 0.35,
      oreMult: 1.55,
      baseGroundRatio: 0.40
    }
  ]);

  const DIFFICULTIES = Object.freeze({
    easy: {
      id: 'easy',
      label: 'Relaks (Łatwy)',
      desc: 'Więcej surowców na start, łagodniejsze fale i pełne 2:00 między atakami.',
      startRes: { gold: 320, wood: 230, stone: 155, iron: 50, food: 165 },
      enemyHpMult: 0.82,
      enemyDmgMult: 0.80,
      prepSec: 120,
      scoreMult: 0.85
    },
    normal: {
      id: 'normal',
      label: 'Standardowy',
      desc: 'Zbalansowane tempo fal (1:45 przerwy), uczciwa ekonomia i adaptacja wroga.',
      startRes: { gold: 230, wood: 165, stone: 105, iron: 30, food: 130 },
      enemyHpMult: 1.0,
      enemyDmgMult: 1.0,
      prepSec: 105,
      scoreMult: 1.0
    },
    hard: {
      id: 'hard',
      label: 'Oblężenie (Trudny)',
      desc: 'Silniejsi najeźdźcy, 1:30 na przygotowanie i wymagające oblężenia.',
      startRes: { gold: 180, wood: 135, stone: 85, iron: 22, food: 110 },
      enemyHpMult: 1.24,
      enemyDmgMult: 1.20,
      prepSec: 90,
      scoreMult: 1.3
    }
  });

  const DEFAULT_WORLD_CONFIG = Object.freeze({
    seed: '',
    mapSize: 'standard',
    presetId: 'classic_hills',
    difficulty: 'normal',
    waterEnabled: true,
    undergroundFog: true,
    waveTempo: 'normal'
  });

  const DEFAULT_SETTINGS = Object.freeze({
    cameraSpeed: 1.0,
    masterVolume: 0.70,
    musicEnabled: true,
    showLighting: true,
    showDamageNumbers: true,
    showTutorialHints: true
  });

  function loadSettings() {
    try {
      const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      const merged = Object.assign({}, DEFAULT_SETTINGS, raw && typeof raw === 'object' ? raw : {});
      merged.cameraSpeed = clamp(Number(merged.cameraSpeed) || 1.0, 0.5, 2.0);
      merged.masterVolume = clamp(merged.masterVolume !== undefined ? Number(merged.masterVolume) : 0.7, 0, 1);
      merged.musicEnabled = merged.musicEnabled !== false;
      return merged;
    } catch (_e) {
      return Object.assign({}, DEFAULT_SETTINGS);
    }
  }

  function saveSettings(patch) {
    const merged = Object.assign(loadSettings(), patch || {});
    merged.cameraSpeed = clamp(Number(merged.cameraSpeed) || 1.0, 0.5, 2.0);
    merged.masterVolume = clamp(merged.masterVolume !== undefined ? Number(merged.masterVolume) : 0.7, 0, 1);
    merged.musicEnabled = Boolean(merged.musicEnabled);
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged)); } catch (_e) {}
    return merged;
  }

  // =========================================================================
  // 2. KATALOG KONSTRUKCJI (SZYB `mine_shaft` MA `autoOnly: true` — STAWIAJĄ GO GÓRNICY!)
  // =========================================================================
  const BLOCKS = Object.freeze([
    {
      id: 'wall_wood', name: 'Palisada', cat: 'obrona', roleLabel: 'Fortyfikacja', w: 1, h: 2, hp: 220, armor: 2, maxLevel: 3,
      cost: { wood: 18 }, solidForEnemy: true, solidForAlly: true, standOnTop: true,
      desc: 'Szybka bariera z zaostrzonych bali. Zatrzymuje szturm piechoty, a na szczycie mogą stać strzelcy.',
      tip: 'Podatna na Podpalaczy — ulepszaj ją lub zastąp murem kamiennym przed 4. falą.'
    },
    {
      id: 'wall_stone', name: 'Mur kamienny', cat: 'obrona', roleLabel: 'Ciężka fortyfikacja', w: 1, h: 2, hp: 520, armor: 8, maxLevel: 3,
      cost: { stone: 24, gold: 10 }, solidForEnemy: true, solidForAlly: true, standOnTop: true,
      desc: 'Masywny mur z ciosanego kamienia i blankami. Główny filar obrony odporny na ogień Podpalaczy.',
      tip: 'Ustaw schody za murem, aby Łucznicy, Kusznicy i Kanonierzy sami weszli na blanki.'
    },
    {
      id: 'gate_wood', name: 'Brama z kratą', cat: 'obrona', roleLabel: 'Przejście obronne', w: 1, h: 2, hp: 420, armor: 6, maxLevel: 3,
      cost: { wood: 25, iron: 6 }, solidForEnemy: true, solidForAlly: false, standOnTop: true, isGate: true,
      desc: 'Wzmocniona brama, która automatycznie przepuszcza Twoich ludzi i wojsko, a twardo zatrzymuje wrogów.',
      tip: 'Pozwala Rycerzom i Pikinierom wybiegać na szarżę przeciw Katapultom i wycofywać się po leczenie.'
    },
    {
      id: 'tower_archer', name: 'Wieża łucznicza', cat: 'obrona', roleLabel: 'Obrona dystansowa', w: 2, h: 3, hp: 460, armor: 6, maxLevel: 3,
      cost: { wood: 35, stone: 30, gold: 25 }, solidForEnemy: true, solidForAlly: false, standOnTop: true,
      isTower: true, range: 17.5, damage: 27, fireInterval: 1.15,
      desc: 'Wysoka baszta automatycznie ostrzeliwująca najeźdźców. Ze strzelcem w pobliżu strzela o 28% szybciej.',
      tip: 'Na 3. poziomie pociski wieży przebijają pancerz Tarczowników i Ciężkich Młotów.'
    },
    {
      id: 'spikes', name: 'Kolce obronne', cat: 'obrona', roleLabel: 'Pułapka frontowa', w: 1, h: 1, hp: 160, armor: 1, maxLevel: 3,
      cost: { wood: 12, iron: 6 }, solidForEnemy: false, solidForAlly: false, rotatable: true, isSpikes: true, dps: 22,
      desc: 'Ostre, kute zasieki ustawione pod kątem. Błyskawicznie ranią szybkich Wilczych Jeźdźców i piechotę.',
      tip: 'Najlepiej działają bezpośrednio przed bramą i murem.'
    },
    {
      id: 'stairs_wood', name: 'Schody drewniane', cat: 'przejscia', roleLabel: 'Komunikacja', w: 2, h: 2, hp: 150, armor: 1, maxLevel: 2,
      cost: { wood: 14 }, solidForEnemy: false, solidForAlly: false, isStairs: true, standOnTop: true, rotatable: true,
      desc: 'Dopasowane do wysokości murów — umożliwiają strzelcom wejście na blanki. Obrót kierunku: klawisz R.',
      tip: 'Stawiaj zawsze od wewnętrznej (lewej) strony muru.'
    },
    {
      id: 'stairs_stone', name: 'Schody kamienne', cat: 'przejscia', roleLabel: 'Komunikacja ciężka', w: 2, h: 2, hp: 350, armor: 5, maxLevel: 2,
      cost: { stone: 18 }, solidForEnemy: false, solidForAlly: false, isStairs: true, standOnTop: true, rotatable: true,
      desc: 'Trwałe schody z żelazną barierką odporne na ogień Podpalaczy i odłamki katapult.',
      tip: 'Idealne do wielopoziomowych platform dla Kuszników i Kanonierów.'
    },
    {
      id: 'mine_shaft', name: 'Szyb z drabiną', cat: 'przejscia', roleLabel: 'Automatyczny szyb górniczy',
      w: 1, h: 1, hp: 180, armor: 2, maxLevel: 1, autoOnly: true,
      cost: {}, solidForEnemy: false, solidForAlly: false, isLadder: true, lightRadius: 4.5,
      desc: 'Drabina kopalniana stawiana i przedłużana automatycznie przez górników podczas drążenia tuneli w dół.',
      tip: 'Nie musisz go budować ręcznie — zaznacz kopanie niżej pod drabiną, a górnicy sami ją przedłużą.'
    },
    {
      id: 'torch_post', name: 'Pochodnia', cat: 'przejscia', roleLabel: 'Oświetlenie', w: 1, h: 1, hp: 70, armor: 0, maxLevel: 1,
      cost: { wood: 6, gold: 4 }, solidForEnemy: false, solidForAlly: false, lightRadius: 7.2,
      desc: 'Żelazny koksownik rozświetlający ciemne tunele i mury podczas nocnych oblężeń.',
      tip: 'Trwale rozprasza podziemną mgłę w szerokim promieniu — pomaga szybko wypatrzeć żyły złota.'
    },
    {
      id: 'house_cottage', name: 'Chata osadników', cat: 'kolonia', roleLabel: 'Mieszkalnictwo', w: 3, h: 2, hp: 280, armor: 2, maxLevel: 3,
      cost: { wood: 35, stone: 12 }, solidForEnemy: false, solidForAlly: false, standOnTop: true, beds: 4, lightRadius: 4.0,
      desc: 'Ciepła chata z muru pruskiego zapewniająca 4 łóżka (+2 na każdy wyższy poziom) i przyciągająca nowych osadników.',
      tip: 'Ulepszaj chaty, aby powiększać populację i limit armii bez zagracania przedpola.'
    },
    {
      id: 'farm_wheat', name: 'Farma zboża', cat: 'kolonia', roleLabel: 'Produkcja żywności', w: 3, h: 1, hp: 160, armor: 0, maxLevel: 3,
      cost: { wood: 25, gold: 10 }, solidForEnemy: false, solidForAlly: false, foodPerMin: 22,
      desc: 'Żyzne poletko zboża karmiące kolonię. Z rolnikiem na polu plony rosną ponad dwukrotnie.',
      tip: 'Zapas żywności powyżej 35 przyciąga darmowych osadników do wolnych chat.'
    },
    {
      id: 'barracks', name: 'Koszary gwardii', cat: 'kolonia', roleLabel: 'Wsparcie wojskowe', w: 3, h: 3, hp: 560, armor: 6, maxLevel: 3,
      cost: { wood: 45, stone: 50, gold: 35 }, solidForEnemy: false, solidForAlly: false, standOnTop: true, healsAllies: true,
      desc: 'Garnizon leczący rannych żołnierzy w pobliżu i podnoszący siłę ataku całej armii (+15% bazowo).',
      tip: 'Ranni obrońcy automatycznie wycofują się pod Koszary, leczą i wracają na front.'
    },
    {
      id: 'trap_mine_saper', name: 'Mina saperska', cat: 'dlc', roleLabel: 'Pułapka wybuchowa (DLC)', w: 1, h: 1, hp: 90, armor: 0, maxLevel: 1,
      cost: { gold: 35, iron: 10 }, solidForEnemy: false, solidForAlly: false,
      isMine: true, blastDamage: 175, blastRadius: 3.8, dlcKey: 'game_saper_master',
      desc: 'Dodatek z Sapera: zakopany ładunek wybuchowy detonujący pod ciężkimi oddziałami i pojazdami.',
      tip: 'Eksplozja przebija pancerz Tarczowników, Ciężkich Młotów i Taranów.'
    },
    {
      id: 'decor_king_statue', name: 'Posąg Króla', cat: 'dlc', roleLabel: 'Pomnik chwały (DLC)', w: 1, h: 2, hp: 360, armor: 5, maxLevel: 1,
      cost: { stone: 25, gold: 40 }, solidForEnemy: false, solidForAlly: false,
      auraBoost: true, dlcKey: 'rank_tier_2',
      desc: 'Dodatek za rangę Srebro I+: złoty monument podnoszący szybkość pracy i walki wszystkich jednostek o 15%.',
      tip: 'Postaw go bezpiecznie w sercu osady, poza zasięgiem wrogich katapult.'
    }
  ]);

  const BLOCK_MAP = new Map(BLOCKS.map((b) => [b.id, b]));

  // =========================================================================
  // 3. KATALOG 11 JEDNOSTEK GRACZA (W TYM 4 STOPNIOWO ODBLOKOWYWANE!)
  // =========================================================================
  const UNITS = Object.freeze([
    {
      id: 'worker', name: 'Robotnik', group: 'civil', roleLabel: 'Cywil · Budowniczy', unlockWave: 1,
      weaponName: 'młot', hp: 105, dmg: 9, armor: 1, range: 1.5, speed: 4.5,
      cost: { gold: 25, food: 15 },
      desc: 'Ścina drewno, naprawia uszkodzone mury i pomaga kopać tunele. W ostateczności broni wioski młotem ciesielskim.',
      tip: 'Podczas fali chowa się przy Zamku, ale jeśli padnie wojsko lub wróg się przedrze — stanie do walki.'
    },
    {
      id: 'farmer', name: 'Rolnik', group: 'civil', roleLabel: 'Cywil · Gospodarka', unlockWave: 1,
      weaponName: 'sierp', hp: 95, dmg: 8, armor: 0, range: 1.5, speed: 4.2,
      cost: { gold: 25, food: 10 },
      desc: 'Pracuje na polach zboża, podwajając produkcję żywności. W razie zagrożenia walczy w obronie osady sierpem.',
      tip: 'Każda farma z rolnikiem wykarmi kilkunastu mieszkańców i żołnierzy.'
    },
    {
      id: 'miner', name: 'Górnik', group: 'civil', roleLabel: 'Cywil · Wydobycie', unlockWave: 1,
      weaponName: 'kilof', hp: 135, dmg: 12, armor: 2, range: 1.5, speed: 4.2,
      cost: { gold: 35, food: 15 },
      desc: 'Sam stawia i przedłuża drabiny w szybach, autonomicznie szuka rud złota i żelaza oraz kopie 2x szybciej. W ostateczności bije kilofem.',
      tip: 'Twoje ręczne zaznaczenia kopania mają dla niego zawsze najwyższy priorytet.'
    },
    {
      id: 'knight', name: 'Rycerz', group: 'army', roleLabel: 'Armia · Ciężka piechota', unlockWave: 1,
      weaponName: 'miecz', hp: 245, dmg: 26, armor: 6, range: 1.8, speed: 4.7,
      cost: { gold: 50, iron: 8, food: 20 },
      desc: 'Zakuty w stal obrońca królestwa. Przechwytuje wrogów przed bramą i sam cofa się pod Koszary przy niskim HP.',
      tip: 'Wyślij go rozkazem „Idź tu” na Katapulty lub Szamanów na tyłach wroga.'
    },
    {
      id: 'archer', name: 'Łucznik', group: 'army', roleLabel: 'Armia · Strzelec', unlockWave: 1,
      weaponName: 'łuk', hp: 130, dmg: 21, armor: 1, range: 13.5, speed: 4.9,
      cost: { gold: 45, wood: 15, food: 15 },
      desc: 'Zwinny strzelec, który sam wchodzi po schodach na mury (+25% zasięgu i +20% obrażeń z wysokości) i odskakuje przed wrogiem.',
      tip: 'Świetny na Rozbójników, Drabiniarzy, Saperów i Szamanów.'
    },
    {
      id: 'pikeman', name: 'Pikinier', group: 'army', roleLabel: 'Armia · Anty-kawaleria (Od Fali 2)', unlockWave: 2,
      weaponName: 'pika', hp: 215, dmg: 24, armor: 4, range: 2.8, speed: 4.6, antiHeavyMult: 1.8,
      cost: { gold: 55, wood: 18, iron: 8, food: 20 },
      desc: 'Długa pika sięga aż na 2.8 pola i zadaje +80% obrażeń Wilczym Jeźdźcom oraz wszystkim pojazdom oblężniczym!',
      tip: 'Postaw go tuż za bramą lub w pierwszej linii — rozbija Tarany i Wilczych Jeźdźców zanim uderzą.'
    },
    {
      id: 'crossbowman', name: 'Kusznik Gwardii', group: 'army', roleLabel: 'Armia · Przebicie (Od Fali 3)', unlockWave: 3,
      weaponName: 'kusza', hp: 150, dmg: 31, armor: 3, range: 15.0, speed: 4.6, armorPierce: true,
      cost: { gold: 65, wood: 20, iron: 12, food: 20 },
      desc: 'Stały strzelec ciężkozbrojny z przebiciem pancerza. Jego bełty ignorują pawęże Tarczowników i pancerz Ciężkich Młotów.',
      tip: 'Wchodzi na mury jak Łucznik — idealny trzon obrony od 3. fali wzwyż.'
    },
    {
      id: 'paladin', name: 'Paladyn Królewski', group: 'army', roleLabel: 'Armia · Elita / Leczenie (Od Fali 5)', unlockWave: 5,
      weaponName: 'święty miecz', hp: 380, dmg: 34, armor: 10, range: 1.9, speed: 4.8, auraHeal: true,
      cost: { gold: 105, iron: 20, food: 30 },
      desc: 'Elitarny czempion w białej zbroi. Wytrzymuje najcięższe ciosy i pasywnie leczy sojuszników walczących obok niego!',
      tip: 'Jeden Paladyn w towarzystwie Pikinierów i Rycerzy potrafi utrzymać bramę nawet przeciw Bossowi.'
    },
    {
      id: 'cannoneer', name: 'Kanonier', group: 'army', roleLabel: 'Armia · Artyleria (Od Fali 6)', unlockWave: 6,
      weaponName: 'kolubryna', hp: 160, dmg: 44, armor: 2, range: 16.5, speed: 4.2, splashRadius: 2.5,
      cost: { gold: 115, iron: 24, wood: 15, food: 25 },
      desc: 'Strzela wybuchowymi kulami armatnimi zadającymi obrażenia obszarowe oraz +50% obrażeń pojazdom oblężniczym i Bossom!',
      tip: 'Ustaw go wysoko na murze — jednym strzałem potrafi rozbić całą grupę Tarczowników i Wieżę Oblężniczą.'
    },
    {
      id: 'merc_berserker', name: 'Najemnik: Berserker', group: 'merc', roleLabel: 'Najemnik · Szturm (60s)', unlockWave: 1,
      weaponName: 'topór', hp: 360, dmg: 44, armor: 4, range: 1.9, speed: 5.6,
      cost: { gold: 75 }, contractSec: 60,
      desc: 'Natychmiastowe wsparcie (nawet podczas fali) na 60s. Rozbija Tarany, Katapulty i ciężką piechotę.',
      tip: 'Nie zajmuje łóżek w chatach — idealna rezerwa kryzysowa.'
    },
    {
      id: 'merc_crossbow', name: 'Najemnik: Kusznik', group: 'merc', roleLabel: 'Najemnik · Przebicie (60s)', unlockWave: 1,
      weaponName: 'ciężka kusza', hp: 185, dmg: 38, armor: 2, range: 16.0, speed: 5.2, armorPierce: true,
      cost: { gold: 80 }, contractSec: 60,
      desc: 'Elitarny strzelec najemny z przebiciem pancerza na 60s. Zdejmuje Szamanów, Tarczowników i Wodza z daleka.',
      tip: 'Dostępny awaryjnie w trakcie każdego oblężenia.'
    }
  ]);

  const UNIT_MAP = new Map(UNITS.map((u) => [u.id, u]));

  const UNIT_NAMES = Object.freeze([
    'Marek', 'Janek', 'Bolesław', 'Wacław', 'Dobromir', 'Zawisza', 'Mieszko', 'Kazimierz',
    'Wojciech', 'Stanisław', 'Leszek', 'Gniewko', 'Bogdan', 'Siemowit', 'Radek', 'Tomek'
  ]);

  // =========================================================================
  // 4. KATALOG 13 TYPÓW WROGÓW I POJAZDÓW (STOPNIOWO WPROWADZANE NA FALACH)
  // =========================================================================
  const ENEMY_CATALOG = Object.freeze([
    {
      id: 'raider', name: 'Rozbójnik', categoryLabel: 'Lekka piechota',
      hp: 90, dmg: 14, armor: 1, arrowResist: 0, speed: 3.4, range: 1.4, structMult: 1.1, reward: 12,
      isVehicle: false, minWave: 1,
      desc: 'Szybki najeźdźca uzbrojony w miecz. Atakuje pierwszą napotkaną przeszkodę lub żołnierza.',
      roleTip: 'Szturm frontalny w większych grupach.',
      counterTip: 'Łatwy cel dla Łuczników, Wież i Kolców przed murem.'
    },
    {
      id: 'shieldbearer', name: 'Tarczownik', categoryLabel: 'Ciężka piechota',
      hp: 175, dmg: 13, armor: 7, arrowResist: 0.58, speed: 2.5, range: 1.4, structMult: 1.0, reward: 20,
      isVehicle: false, minWave: 2,
      desc: 'Zbrojny w wielką stalową pawęż, która odbija aż 58% obrażeń od zwykłych strzał.',
      roleTip: 'Osłania natarcie w pierwszym szeregu przed ostrzałem z wież.',
      counterTip: 'Kusznik Gwardii (przebicie), Kanonier, Rycerze albo Miny Saperskie.'
    },
    {
      id: 'climber', name: 'Drabiniarz', categoryLabel: 'Szturmowiec murów',
      hp: 82, dmg: 16, armor: 1, arrowResist: 0, speed: 3.9, range: 1.4, structMult: 0.9, reward: 16,
      isVehicle: false, minWave: 2,
      desc: 'Zwinny najemnik z hakiem i drabiną na plecach. Potrafi wspinać się po murach do 3 kafelków wysokości!',
      roleTip: 'Omija Twoje mury górą, aby zaatakować strzelców i osadę.',
      counterTip: 'Pikinierzy lub Rycerze za murem oraz gęsty ogień wież.'
    },
    {
      id: 'archer_enemy', name: 'Łucznik Wroga', categoryLabel: 'Strzelec dystansowy',
      hp: 78, dmg: 13, armor: 0, arrowResist: 0, speed: 3.2, range: 11.5, structMult: 0.6, reward: 18,
      isVehicle: false, minWave: 2,
      desc: 'Zatrzymuje się przed murami i ostrzeliwuje Twoich obrońców stojących na blankach oraz w polu.',
      roleTip: 'Osłabia garnizon i eliminuje nieosłoniętych strzelców.',
      counterTip: 'Twoi strzelcy na murach mają większy zasięg — albo wypuść Rycerzy przez bramę.'
    },
    {
      id: 'sapper', name: 'Saper Wroga', categoryLabel: 'Wyburzacz murów',
      hp: 115, dmg: 20, armor: 2, arrowResist: 0.1, speed: 3.1, range: 1.5, structMult: 2.6, reward: 22,
      isVehicle: false, minWave: 3, explodeOnDeath: true,
      desc: 'Niesie beczkę prochu prosto pod Twoje mury. Zadaje ogromne obrażenia budowlom i wybucha przy śmierci!',
      roleTip: 'Błyskawicznie wybija wyłomy w palisadach i bramach.',
      counterTip: 'Zestrzel go z daleka zanim dobiegnie pod sam mur!'
    },
    {
      id: 'wolf_rider', name: 'Wilczy Jeździec', categoryLabel: 'Szybka kawaleria',
      hp: 125, dmg: 18, armor: 2, arrowResist: 0.15, speed: 5.5, range: 1.6, structMult: 1.0, reward: 24,
      isVehicle: false, isCavalry: true, minWave: 3,
      desc: 'Błyskawiczny jeździec na wielkim wilku. Pędzi znacznie szybciej od piechoty, próbując zaskoczyć obrońców przed bramą.',
      roleTip: 'Błyskawiczne rajdy i wyłapywanie wysuniętych żołnierzy.',
      counterTip: 'Pikinier (bonus +80% przeciw kawalerii!) oraz Kolce przed bramą.'
    },
    {
      id: 'ram', name: 'Taran Oblężniczy', categoryLabel: 'Pojazd oblężniczy',
      hp: 420, dmg: 46, armor: 9, arrowResist: 0.50, speed: 1.9, range: 1.7, structMult: 3.6, reward: 55,
      isVehicle: true, minWave: 3,
      desc: 'Zadaszony wóz na kołach z okutym taranem. Zadaszenie odbija połowę strzał, a uderzenia kruszą kamienne mury.',
      roleTip: 'Ignoruje piechotę i jedzie prosto rozbić mury, bramy oraz Tron Króla.',
      counterTip: 'Pikinierzy, Kanonierzy, Rycerze lub Berserker rozkazem „Idź tu”.'
    },
    {
      id: 'pyromancer', name: 'Podpalacz', categoryLabel: 'Miotacz ognia',
      hp: 96, dmg: 19, armor: 1, arrowResist: 0, speed: 3.1, range: 9.5, structMult: 2.0, reward: 26,
      isVehicle: false, minWave: 4,
      desc: 'Rzuca płonące butelki z oliwą o obrażeniach obszarowych — błyskawicznie pali drewniane palisady i stłoczoną piechotę!',
      roleTip: 'Niszczy drewniane umocnienia i rani grupy obrońców ogniem.',
      counterTip: 'Zastąp palisady kamiennymi murami i zdejmuj Podpalaczy Kusznikami z dystansu.'
    },
    {
      id: 'catapult', name: 'Katapulta (Onager)', categoryLabel: 'Pojazd artyleryjski',
      hp: 265, dmg: 46, armor: 4, arrowResist: 0.25, speed: 1.5, range: 18.0, structMult: 2.2, reward: 65,
      isVehicle: true, minWave: 4,
      desc: 'Machina oblężnicza miotająca z daleka płonące głazy o obrażeniach obszarowych w Twoje wieże i mury.',
      roleTip: 'Zatrzymuje się daleko na przedpolu i prowadzi ciągły ostrzał artyleryjski.',
      counterTip: 'Nie umie walczyć wręcz — wyślij przez bramę Rycerzy lub Berserkera!'
    },
    {
      id: 'war_shaman', name: 'Szaman Wojenny', categoryLabel: 'Uzdrowiciel wroga',
      hp: 135, dmg: 11, armor: 2, arrowResist: 0.15, speed: 2.9, range: 7.5, structMult: 0.5, reward: 34,
      isVehicle: false, isHealer: true, minWave: 5,
      desc: 'Trzyma się za plecami najeźdźców i co kilka sekund rzuca falę leczącą pobliskich wrogów (+38 HP wszystkim w zasięgu)!',
      roleTip: 'Utrzymuje przy życiu Tarczowników, Ciężkie Młoty i Bossów.',
      counterTip: 'Cel priorytetowy! Zdejmij go Kusznikami, Kanonierem albo wypadem Rycerzy.'
    },
    {
      id: 'siege_tower', name: 'Wieża Oblężnicza', categoryLabel: 'Ciężki pojazd szturmowy',
      hp: 580, dmg: 26, armor: 10, arrowResist: 0.62, speed: 1.45, range: 1.8, structMult: 1.8, reward: 85,
      isVehicle: true, minWave: 5, carriesTroops: 3,
      desc: 'Gigantyczna, okuta żelazem wieża na kołach. Gdy dojedzie pod mur lub padnie, wysadza oddział 3 szturmowców!',
      roleTip: 'Przewozi bezpiecznie szturmowców pod sam mur przez grad strzał.',
      counterTip: 'Kanonierzy (+50% w pojazdy), Pikinierzy i Kusznicy z dala od muru.'
    },
    {
      id: 'juggernaut', name: 'Ciężki Młot', categoryLabel: 'Opancerzony kolos',
      hp: 340, dmg: 32, armor: 11, arrowResist: 0.52, speed: 2.0, range: 1.7, structMult: 2.1, reward: 48,
      isVehicle: false, minWave: 6,
      desc: 'Wielki wojownik w czarnej zbroi płytowej z dwuręcznym młotem. Ogromny pancerz tłumi zwykłe strzały i ciosy.',
      roleTip: 'Kruszy bramy, mury i pierwszą linię Twoich żołnierzy.',
      counterTip: 'Kusznicy Gwardii (przebicie pancerza), Kanonierzy i Paladyni.'
    },
    {
      id: 'boss', name: 'Wódz Oblężenia', categoryLabel: 'BOSS',
      hp: 780, dmg: 42, armor: 8, arrowResist: 0.28, speed: 2.5, range: 1.9, structMult: 2.3, reward: 130,
      isVehicle: false, minWave: 5,
      desc: 'Potężny wódz najeźdźców w rogatym hełmie. Dzierży ogromny topór kruszący tarcze i kamienne mury.',
      roleTip: 'Pojawia się co 5 fal i prowadzi główne uderzenie na Tron Króla.',
      counterTip: 'Paladyni + Kanonierzy + Najemnicy i ulepszone wieże łucznicze.'
    }
  ]);

  const ENEMY_MAP = new Map(ENEMY_CATALOG.map((e) => [e.id, e]));

  // =========================================================================
  // 5. GENERATOR ŚWIATA 2D (DUŻE MAPY + SZCZELNE NIECKI WODNE)
  // =========================================================================
  function isSolidTerrain(tileId) {
    return tileId !== TILES.AIR && tileId !== TILES.WATER;
  }

  function isWaterSurface(world, x, y) {
    return world.getTile(x, y) === TILES.WATER && world.getTile(x, y - 1) !== TILES.WATER;
  }

  function createWorld(rawCfg) {
    const cfg = Object.assign({}, DEFAULT_WORLD_CONFIG, rawCfg || {});
    if (!cfg.seed || !String(cfg.seed).trim()) cfg.seed = randomSeedText();

    const sizeSpec = WORLD_SIZES.find((s) => s.id === cfg.mapSize) || WORLD_SIZES[1];
    const preset = WORLD_PRESETS.find((p) => p.id === cfg.presetId) || WORLD_PRESETS[0];

    const width = sizeSpec.width;
    const height = sizeSpec.height;
    const rng = createRng(cfg.seed);
    const noise = createNoise(cfg.seed);

    const tiles = new Uint8Array(width * height);
    const fog = new Uint8Array(width * height);
    const surfaceY = new Int32Array(width);

    const kingX = 8;
    const spawnX = width - 8;
    const baseY = Math.round(height * preset.baseGroundRatio);

    for (let x = 0; x < width; x++) {
      let y = baseY;
      if (x <= 32) y = baseY;
      else if (x >= width - 16) y = baseY + (preset.id === 'high_citadel' ? 3 : 0);
      else {
        const n = noise.fbm(x * 0.055, 1.4, { octaves: 3 });
        const slope = preset.id === 'high_citadel' ? ((x - 32) / Math.max(1, width - 48)) * 3.5 : 0;
        y = Math.round(baseY + (n - 0.5) * 2 * preset.hillAmp + slope);
      }
      surfaceY[x] = clamp(y, 13, height - 18);
    }

    for (let pass = 0; pass < 6; pass++) {
      for (let x = 1; x < width - 1; x++) {
        if (x <= 31 || x >= width - 15) continue;
        if (surfaceY[x] > surfaceY[x - 1] + 1) surfaceY[x] = surfaceY[x - 1] + 1;
        if (surfaceY[x] < surfaceY[x - 1] - 1) surfaceY[x] = surfaceY[x - 1] - 1;
      }
    }

    const basins = [];
    if (cfg.waterEnabled && preset.waterChance > 0) {
      const maxPools = preset.id === 'river_valley'
        ? Math.max(2, Math.floor(width / 55))
        : Math.max(1, Math.floor(width / 85));

      const playableSpan = (width - 28) - 42;
      if (playableSpan > 16) {
        const sectorW = Math.floor(playableSpan / maxPools);
        for (let p = 0; p < maxPools; p++) {
          if (!rng.chance(preset.waterChance + 0.2)) continue;
          const poolW = rng.int(4, 7);
          const secStart = 42 + p * sectorW;
          const secEnd = Math.min(width - 28 - poolW, secStart + sectorW - poolW - 6);
          if (secEnd <= secStart) continue;
          const leftX = rng.int(secStart, secEnd);
          const rightX = leftX + poolW - 1;

          const bankY = clamp(Math.max(surfaceY[leftX - 1], surfaceY[rightX + 1]), 14, height - 14);
          for (let bx = leftX - 2; bx <= rightX + 2; bx++) surfaceY[bx] = bankY;
          for (let k = leftX - 3; k >= 33; k--) {
            if (surfaceY[k] > surfaceY[k + 1] + 1) surfaceY[k] = surfaceY[k + 1] + 1;
            else if (surfaceY[k] < surfaceY[k + 1] - 1) surfaceY[k] = surfaceY[k + 1] - 1;
            else break;
          }
          for (let k = rightX + 3; k <= width - 16; k++) {
            if (surfaceY[k] > surfaceY[k - 1] + 1) surfaceY[k] = surfaceY[k - 1] + 1;
            else if (surfaceY[k] < surfaceY[k - 1] - 1) surfaceY[k] = surfaceY[k - 1] - 1;
            else break;
          }
          basins.push({ leftX, rightX, bankY });
        }
      }
    }

    for (let x = 0; x < width; x++) {
      const sy = surfaceY[x];
      for (let y = 0; y < height; y++) {
        const idx = y * width + x;
        if (y < sy) tiles[idx] = TILES.AIR;
        else if (y === sy) tiles[idx] = TILES.GRASS;
        else if (y <= sy + 3) tiles[idx] = TILES.DIRT;
        else if (y >= height - 2) tiles[idx] = TILES.BEDROCK;
        else {
          const depth = y - sy;
          const vIron = noise.fbm(x * 0.19 + 11.2, y * 0.19 + 3.1, { octaves: 2 });
          const vGold = noise.fbm(x * 0.21 + 41.7, y * 0.21 + 19.3, { octaves: 2 });
          const ironThresh = clamp(0.69 - (preset.oreMult - 1) * 0.12, 0.55, 0.74);
          const goldThresh = clamp(0.75 - (preset.oreMult - 1) * 0.12, 0.61, 0.79);
          if (depth >= 8 && vGold > goldThresh) tiles[idx] = TILES.ORE_GOLD;
          else if (depth >= 4 && vIron > ironThresh) tiles[idx] = TILES.ORE_IRON;
          else tiles[idx] = TILES.STONE;
        }
      }
    }

    for (let i = 0; i < basins.length; i++) {
      const b = basins[i];
      const span = b.rightX - b.leftX + 1;
      for (let wx = b.leftX; wx <= b.rightX; wx++) {
        const distFromEdge = Math.min(wx - b.leftX, b.rightX - wx);
        const depth = (span >= 5 && distFromEdge >= 1) ? 3 : 2;
        for (let wy = 0; wy < b.bankY; wy++) tiles[wy * width + wx] = TILES.AIR;
        for (let d = 0; d < depth; d++) {
          const wy = b.bankY + d;
          if (wy < height - 3) tiles[wy * width + wx] = TILES.WATER;
        }
        const floorY = Math.min(height - 3, b.bankY + depth);
        tiles[floorY * width + wx] = TILES.DIRT;
        surfaceY[wx] = b.bankY;
      }
      for (let d = 0; d <= 3; d++) {
        const wy = b.bankY + d;
        if (wy >= height - 2) continue;
        const leftIdx = wy * width + (b.leftX - 1);
        const rightIdx = wy * width + (b.rightX + 1);
        if (!isSolidTerrain(tiles[leftIdx])) tiles[leftIdx] = d === 0 ? TILES.GRASS : TILES.DIRT;
        if (!isSolidTerrain(tiles[rightIdx])) tiles[rightIdx] = d === 0 ? TILES.GRASS : TILES.DIRT;
      }
    }

    for (let y = 1; y < height - 2; y++) {
      for (let x = 1; x < width - 1; x++) {
        if (tiles[y * width + x] !== TILES.WATER) continue;
        if (tiles[y * width + (x - 1)] === TILES.AIR) tiles[y * width + (x - 1)] = tiles[(y - 1) * width + (x - 1)] === TILES.AIR ? TILES.GRASS : TILES.DIRT;
        if (tiles[y * width + (x + 1)] === TILES.AIR) tiles[y * width + (x + 1)] = tiles[(y - 1) * width + (x + 1)] === TILES.AIR ? TILES.GRASS : TILES.DIRT;
        if (tiles[(y + 1) * width + x] === TILES.AIR) tiles[(y + 1) * width + x] = TILES.DIRT;
      }
    }

    for (let x = 0; x < width; x++) {
      const sy = surfaceY[x];
      for (let y = 0; y < height; y++) {
        const idx = y * width + x;
        fog[idx] = (!cfg.undergroundFog || y <= sy + 2) ? FOG.VISIBLE : FOG.HIDDEN;
      }
    }

    const world = {
      config: cfg,
      width,
      height,
      tiles,
      fog,
      surfaceY,
      kingX,
      kingGroundY: surfaceY[kingX],
      spawnX,
      spawnGroundY: surfaceY[spawnX],
      structures: new Map(),
      occMap: new Map(),
      digOrders: new Map(),
      nextStructId: 1,
      navVersion: 1,

      inBounds(x, y) { return x >= 0 && x < width && y >= 0 && y < height; },
      getTile(x, y) { return (x >= 0 && x < width && y >= 0 && y < height) ? tiles[y * width + x] : TILES.BEDROCK; },
      setTile(x, y, val) {
        if (x < 0 || x >= width || y < 0 || y >= height) return;
        tiles[y * width + x] = val;
        world.navVersion += 1;
      },
      getFog(x, y) { return (x >= 0 && x < width && y >= 0 && y < height) ? fog[y * width + x] : FOG.HIDDEN; },
      setFog(x, y, val) {
        if (x < 0 || x >= width || y < 0 || y >= height) return;
        if (val > fog[y * width + x]) fog[y * width + x] = val;
      }
    };

    return world;
  }

  function getStructureAt(world, gx, gy) {
    const uid = world.occMap.get(`${gx},${gy}`);
    return uid ? (world.structures.get(uid) || null) : null;
  }

  function registerStructure(world, st) {
    world.structures.set(st.uid, st);
    for (let dx = 0; dx < st.w; dx++) {
      for (let dy = 0; dy < st.h; dy++) {
        world.occMap.set(`${st.x + dx},${st.y - dy}`, st.uid);
      }
    }
    world.navVersion += 1;
  }

  function unregisterStructure(world, uid) {
    const st = world.structures.get(uid);
    if (!st) return null;
    for (let dx = 0; dx < st.w; dx++) {
      for (let dy = 0; dy < st.h; dy++) {
        world.occMap.delete(`${st.x + dx},${st.y - dy}`);
      }
    }
    world.structures.delete(uid);
    world.navVersion += 1;
    return st;
  }

  // Automatyczne wstawienie pojedynczego segmentu drabiny szybu w wykopanym polu
  function ensureAutoLadderAt(world, gx, gy) {
    if (!world.inBounds(gx, gy)) return null;
    if (world.getTile(gx, gy) !== TILES.AIR) return null;
    const existing = getStructureAt(world, gx, gy);
    if (existing) return existing;
    const def = BLOCK_MAP.get('mine_shaft');
    if (!def) return null;
    const st = {
      uid: `st_${world.nextStructId++}`,
      defId: 'mine_shaft',
      level: 1,
      x: gx, y: gy, w: 1, h: 1,
      dir: 1, isOpen: false,
      hp: def.hp, maxHp: def.hp,
      fireCooldown: 0
    };
    registerStructure(world, st);
    return st;
  }

  function hasNearbyShaftOnRow(world, gx, gy, radius = 4) {
    for (let dx = -radius; dx <= radius; dx++) {
      const st = getStructureAt(world, gx + dx, gy);
      if (st && st.defId === 'mine_shaft') return true;
    }
    return false;
  }

  /**
   * INTELIGENTNY AUTO-SZYB Z DRABINĄ:
   * 1. Jeśli bezpośrednio nad wykopanym polem (gx, gy-1) jest już drabina -> przedłuża drabinę w dół!
   * 2. Jeśli to pierwsze przebicie z powierzchni w dół (gy === surfaceY[gx]) -> stawia drabinę!
   * 3. Jeśli wykopano głębiej niż 1 kafelek poniżej powierzchni i w pobliżu (±4 pola) nie ma
   *    drabiny na tym poziomie -> automatycznie ciągnie ciągłą drabinę w górę aż do wyjścia,
   *    żeby górnik ZAWSZE miał drogę powrotu!
   */
  function maintainAutoMineShaft(world, gx, gy) {
    if (gy < world.surfaceY[gx]) return;

    const aboveSt = getStructureAt(world, gx, gy - 1);
    const belowSt = getStructureAt(world, gx, gy + 1);
    const isUnderLadder = Boolean(aboveSt && aboveSt.defId === 'mine_shaft');
    const isAboveLadder = Boolean(belowSt && belowSt.defId === 'mine_shaft');
    const isSurfaceEntry = gy === world.surfaceY[gx];
    const hasDigBelow = world.digOrders.has(`${gx},${gy + 1}`) || world.getTile(gx, gy + 1) === TILES.AIR;

    if (isUnderLadder || isAboveLadder) {
      ensureAutoLadderAt(world, gx, gy);
      // Jeśli pod spodem były już wykopane puste pola w tej kolumnie, połącz drabinę w dół
      let ny = gy + 1;
      while (ny < world.height - 2 && world.getTile(gx, ny) === TILES.AIR) {
        ensureAutoLadderAt(world, gx, ny);
        ny++;
      }
      return;
    }

    if (isSurfaceEntry && (hasDigBelow || !hasNearbyShaftOnRow(world, gx, gy, 3))) {
      ensureAutoLadderAt(world, gx, gy);
      let ny = gy + 1;
      while (ny < world.height - 2 && world.getTile(gx, ny) === TILES.AIR) {
        ensureAutoLadderAt(world, gx, ny);
        ny++;
      }
      return;
    }

    // Jeśli wykopano głęboko w dół bez pobliskiego szybu, a nad polem jest powietrze -> postaw drabinę w górę do wyjścia
    if (gy > world.surfaceY[gx] && !hasNearbyShaftOnRow(world, gx, gy, 4) && world.getTile(gx, gy - 1) === TILES.AIR) {
      let cy = gy;
      while (cy >= world.surfaceY[gx] && world.getTile(gx, cy) === TILES.AIR) {
        ensureAutoLadderAt(world, gx, cy);
        cy--;
      }
    }
  }

  function revealFogCircle(world, cx, cy, radius) {
    if (!world.config.undergroundFog) return;
    const r = Math.ceil(radius);
    const rSq = radius * radius;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > rSq) continue;
        const nx = Math.round(cx) + dx;
        const ny = Math.round(cy) + dy;
        if (world.inBounds(nx, ny)) world.setFog(nx, ny, FOG.VISIBLE);
      }
    }
  }

  function refreshFogForWorld(world, units) {
    if (!world.config.undergroundFog) return;
    for (let x = 0; x < world.width; x++) {
      const sy = world.surfaceY[x];
      for (let y = sy + 3; y < world.height; y++) {
        const idx = y * world.width + x;
        if (world.fog[idx] === FOG.VISIBLE) world.fog[idx] = FOG.EXPLORED;
      }
    }
    world.structures.forEach((st) => {
      const def = BLOCK_MAP.get(st.defId);
      if (def && def.lightRadius) {
        revealFogCircle(world, st.x + st.w * 0.5, st.y - st.h * 0.5 + 0.5, def.lightRadius);
      }
    });
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u || u.hp <= 0) continue;
      const gx = Math.round(u.x);
      const gy = Math.round(u.y);
      if (!isSolidTerrain(world.getTile(gx, gy))) {
        revealFogCircle(world, gx, gy, u.role === 'miner' ? 5.0 : 3.2);
      }
    }
  }

  // =========================================================================
  // 6. PATHFINDING A* + BEZPRZENIKANIOWY RUCH L-SHAPED (Z DRABINAMI SZYBU)
  // =========================================================================
  function isCellBlockedFor(world, gx, gy, faction) {
    if (!world.inBounds(gx, gy)) return true;
    const tid = world.getTile(gx, gy);
    if (isSolidTerrain(tid)) return true;
    if (tid === TILES.WATER && !isWaterSurface(world, gx, gy)) return true;

    const st = getStructureAt(world, gx, gy);
    if (!st) return false;
    const def = BLOCK_MAP.get(st.defId);
    if (!def) return false;

    if (faction === 'ally') {
      if (def.isGate) return false;
      return Boolean(def.solidForAlly);
    }
    if (def.isGate && st.isOpen) return false;
    return Boolean(def.solidForEnemy);
  }

  function hasClimbableAt(world, gx, gy) {
    const st = getStructureAt(world, gx, gy);
    if (!st) return false;
    const def = BLOCK_MAP.get(st.defId);
    return Boolean(def && (def.isStairs || def.isLadder));
  }

  function hasSolidSupportBelow(world, gx, gy) {
    if (!world.inBounds(gx, gy + 1)) return true;
    if (isSolidTerrain(world.getTile(gx, gy + 1))) return true;
    const st = getStructureAt(world, gx, gy + 1);
    if (st) {
      const def = BLOCK_MAP.get(st.defId);
      if (def && (def.standOnTop || def.isStairs || def.isLadder)) return true;
    }
    return false;
  }

  function isStandable(world, gx, gy, faction) {
    if (isCellBlockedFor(world, gx, gy, faction)) return false;
    if (isWaterSurface(world, gx, gy)) return true;
    if (hasClimbableAt(world, gx, gy)) return true;
    return hasSolidSupportBelow(world, gx, gy);
  }

  function findGroundBelow(world, gx, startY, faction, maxDrop = 5) {
    for (let dy = 0; dy <= maxDrop; dy++) {
      const ny = startY + dy;
      if (isCellBlockedFor(world, gx, ny, faction)) return null;
      if (isStandable(world, gx, ny, faction)) return ny;
    }
    return null;
  }

  function createMinHeap() {
    const arr = [];
    return {
      push(item) {
        arr.push(item);
        let i = arr.length - 1;
        while (i > 0) {
          const p = (i - 1) >> 1;
          if (arr[i].f >= arr[p].f) break;
          const tmp = arr[i]; arr[i] = arr[p]; arr[p] = tmp;
          i = p;
        }
      },
      pop() {
        const top = arr[0];
        const last = arr.pop();
        if (arr.length > 0) {
          arr[0] = last;
          let i = 0;
          const n = arr.length;
          while (true) {
            let l = (i << 1) + 1;
            let r = l + 1;
            let best = i;
            if (l < n && arr[l].f < arr[best].f) best = l;
            if (r < n && arr[r].f < arr[best].f) best = r;
            if (best === i) break;
            const tmp = arr[i]; arr[i] = arr[best]; arr[best] = tmp;
            i = best;
          }
        }
        return top;
      },
      get size() { return arr.length; }
    };
  }

  function findPlatformPath(world, sx, sy, gx, gy, opts = {}) {
    const faction = opts.faction || 'ally';
    const allowPartial = opts.allowPartial !== false;
    const canClimbWalls = Boolean(opts.canClimbWalls);
    const maxNodes = opts.maxNodes || 900;
    const W = world.width;
    const H = world.height;

    const startX = clamp(Math.round(sx), 0, W - 1);
    let startY = clamp(Math.round(sy), 0, H - 1);
    const goalX = clamp(Math.round(gx), 0, W - 1);
    const goalY = clamp(Math.round(gy), 0, H - 1);

    if (!isStandable(world, startX, startY, faction)) {
      const snapped = findGroundBelow(world, startX, startY, faction, 6);
      if (snapped !== null) startY = snapped;
    }

    if (startX === goalX && startY === goalY) return [{ x: goalX, y: goalY }];

    const total = W * H;
    const gScore = new Float32Array(total);
    gScore.fill(1e9);
    const cameFrom = new Int32Array(total);
    cameFrom.fill(-1);
    const closed = new Uint8Array(total);

    const idx = (x, y) => y * W + x;
    const heur = (x, y) => Math.abs(x - goalX) + Math.abs(y - goalY) * 1.12;

    const startId = idx(startX, startY);
    const goalId = idx(goalX, goalY);
    gScore[startId] = 0;

    const open = createMinHeap();
    open.push({ id: startId, x: startX, y: startY, f: heur(startX, startY) });

    let bestId = startId;
    let bestH = heur(startX, startY);
    let expanded = 0;

    const pushNeighbor = (curId, curG, nx, ny, moveCost) => {
      if (nx < 0 || nx >= W || ny < 0 || ny >= H) return;
      const nid = idx(nx, ny);
      if (closed[nid]) return;
      const ng = curG + moveCost;
      if (ng < gScore[nid]) {
        gScore[nid] = ng;
        cameFrom[nid] = curId;
        open.push({ id: nid, x: nx, y: ny, f: ng + heur(nx, ny) * 1.001 });
      }
    };

    while (open.size > 0 && expanded < maxNodes) {
      const cur = open.pop();
      if (closed[cur.id]) continue;
      closed[cur.id] = 1;
      expanded++;

      if (cur.id === goalId) return rebuildPlatformPath(cameFrom, goalId, W);

      const ch = heur(cur.x, cur.y);
      if (ch < bestH) { bestH = ch; bestId = cur.id; }

      const curG = gScore[cur.id];
      const onClimb = hasClimbableAt(world, cur.x, cur.y);
      const stCur = getStructureAt(world, cur.x, cur.y);
      const onLadder = Boolean(stCur && BLOCK_MAP.get(stCur.defId) && BLOCK_MAP.get(stCur.defId).isLadder);

      for (let dir = -1; dir <= 1; dir += 2) {
        const nx = cur.x + dir;
        if (nx < 0 || nx >= W) continue;

        const waterPenalty = world.getTile(nx, cur.y) === TILES.WATER ? 1.85 : 0;

        if (isStandable(world, nx, cur.y, faction)) {
          pushNeighbor(cur.id, curG, nx, cur.y, 1.0 + waterPenalty);
        } else if (!isCellBlockedFor(world, nx, cur.y, faction)) {
          const dropY = findGroundBelow(world, nx, cur.y + 1, faction, 3);
          if (dropY !== null) {
            const dropWaterPen = world.getTile(nx, dropY) === TILES.WATER ? 1.5 : 0;
            pushNeighbor(cur.id, curG, nx, dropY, 1.12 + (dropY - cur.y) * 0.4 + dropWaterPen);
          }
        }

        if (!isCellBlockedFor(world, cur.x, cur.y - 1, faction) && isStandable(world, nx, cur.y - 1, faction)) {
          const destClimb = hasClimbableAt(world, nx, cur.y - 1);
          pushNeighbor(cur.id, curG, nx, cur.y - 1, (onClimb || destClimb) ? 1.08 : 1.38);
        }

        if (canClimbWalls && isCellBlockedFor(world, nx, cur.y, faction)) {
          let clearAbove = true;
          for (let up = 1; up <= 3; up++) {
            const uy = cur.y - up;
            if (uy < 1 || isCellBlockedFor(world, cur.x, uy, faction)) { clearAbove = false; break; }
            if (clearAbove && isStandable(world, nx, uy, faction)) {
              pushNeighbor(cur.id, curG, nx, uy, 2.3 + up * 0.65);
              break;
            }
          }
        }
      }

      if (onClimb) {
        // Z drabiny zawsze można wspiąć się w górę (w tym wyjść na pole tuż nad szybem!)
        if (!isCellBlockedFor(world, cur.x, cur.y - 1, faction) && (onLadder || hasClimbableAt(world, cur.x, cur.y - 1) || hasSolidSupportBelow(world, cur.x, cur.y - 1))) {
          pushNeighbor(cur.id, curG, cur.x, cur.y - 1, 1.05);
        }
        if (!isCellBlockedFor(world, cur.x, cur.y + 1, faction) && (onLadder || hasClimbableAt(world, cur.x, cur.y + 1) || isStandable(world, cur.x, cur.y + 1, faction))) {
          pushNeighbor(cur.id, curG, cur.x, cur.y + 1, 1.02);
        }
      } else {
        const belowSt = getStructureAt(world, cur.x, cur.y + 1);
        const belowDef = belowSt ? BLOCK_MAP.get(belowSt.defId) : null;
        if (belowDef && (belowDef.isLadder || belowDef.isStairs)) {
          pushNeighbor(cur.id, curG, cur.x, cur.y + 1, 1.05);
        }
      }
    }

    if (allowPartial && bestId !== startId) return rebuildPlatformPath(cameFrom, bestId, W);
    return null;
  }

  function rebuildPlatformPath(cameFrom, endId, W) {
    const out = [];
    let cur = endId;
    while (cur !== -1) {
      out.push({ x: cur % W, y: Math.floor(cur / W) });
      cur = cameFrom[cur];
    }
    out.reverse();
    if (out.length > 1) out.shift();
    return out;
  }

  function enforceEntitySurface(entity, world, faction) {
    const gx = clamp(Math.round(entity.x), 0, world.width - 1);
    let gy = clamp(Math.round(entity.y), 0, world.height - 1);

    if (isSolidTerrain(world.getTile(gx, gy)) || (world.getTile(gx, gy) === TILES.WATER && !isWaterSurface(world, gx, gy))) {
      for (let up = 1; up <= 8; up++) {
        if (!isCellBlockedFor(world, gx, gy - up, faction)) {
          entity.y = gy - up;
          gy = gy - up;
          break;
        }
      }
    }

    entity.inWater = world.getTile(gx, gy) === TILES.WATER;
  }

  function moveEntityAlongPath(entity, world, dt, speed, faction) {
    if (!entity.path || entity.path.length === 0) {
      entity.vx = 0;
      enforceEntitySurface(entity, world, faction);
      return false;
    }

    const wp = entity.path[0];
    const curGx = Math.round(entity.x);
    const curGy = Math.round(entity.y);

    if (isCellBlockedFor(world, wp.x, wp.y, faction)) {
      entity.path = [];
      entity.vx = 0;
      enforceEntitySurface(entity, world, faction);
      return false;
    }

    const dx = wp.x - entity.x;
    const dy = wp.y - entity.y;
    const inWater = world.getTile(curGx, curGy) === TILES.WATER;
    entity.inWater = inWater;

    const effSpeed = speed * (inWater ? 0.56 : 1.0);
    const maxStep = effSpeed * dt;

    if (Math.abs(dx) < 0.06 && Math.abs(dy) < 0.06) {
      entity.x = wp.x;
      entity.y = wp.y;
      entity.path.shift();
      enforceEntitySurface(entity, world, faction);
      return entity.path.length > 0;
    }

    if (dy < -0.04) {
      const stepY = Math.min(Math.abs(dy), maxStep * 1.15);
      const nextY = entity.y - stepY;
      if (!isCellBlockedFor(world, curGx, Math.floor(nextY + 0.1), faction)) {
        entity.y = nextY;
        entity.vx = 0;
      } else {
        entity.path = [];
      }
      if (Math.abs(dx) > 0.03) entity.facing = dx > 0 ? 1 : -1;
    } else if (dy > 0.04 && Math.abs(dx) > 0.05) {
      const stepX = Math.min(Math.abs(dx), maxStep);
      const nextX = entity.x + Math.sign(dx) * stepX;
      const checkCol = dx > 0 ? Math.ceil(nextX - 0.1) : Math.floor(nextX + 0.1);
      if (!isCellBlockedFor(world, checkCol, curGy, faction)) {
        entity.x = nextX;
        entity.vx = Math.sign(dx) * effSpeed;
        entity.facing = dx > 0 ? 1 : -1;
      } else {
        entity.path = [];
        entity.vx = 0;
      }
    } else if (dy > 0.04) {
      const stepY = Math.min(Math.abs(dy), maxStep * 1.45);
      const nextY = entity.y + stepY;
      if (!isCellBlockedFor(world, Math.round(entity.x), Math.ceil(nextY - 0.1), faction)) {
        entity.y = nextY;
        entity.vx = 0;
      } else {
        entity.path = [];
      }
    } else {
      const stepX = Math.min(Math.abs(dx), maxStep);
      const nextX = entity.x + Math.sign(dx) * stepX;
      const checkCol = dx > 0 ? Math.ceil(nextX - 0.1) : Math.floor(nextX + 0.1);
      if (!isCellBlockedFor(world, checkCol, curGy, faction)) {
        entity.x = nextX;
        entity.vx = Math.sign(dx) * effSpeed;
        entity.facing = dx > 0 ? 1 : -1;
      } else {
        entity.path = [];
        entity.vx = 0;
      }
    }

    enforceEntitySurface(entity, world, faction);
    return entity.path.length > 0;
  }

  function setEntityTarget(entity, world, tx, ty, faction, opts = {}) {
    entity.repathTimer = opts.repathInterval || 0.7;
    const p = findPlatformPath(world, entity.x, entity.y, tx, ty, {
      faction,
      allowPartial: opts.allowPartial !== false,
      canClimbWalls: Boolean(opts.canClimbWalls)
    });
    if (p && p.length > 0) {
      entity.path = p;
      entity.pathNavVersion = world.navVersion;
      return true;
    }
    entity.path = [];
    return false;
  }

  // =========================================================================
  // 7. AUTONOMICZNE KOPANIE PRZEZ GÓRNIKÓW (PRZY BRAKU RĘCZNYCH ZLECEŃ GRACZA)
  // =========================================================================
  function isSafeTileToAutoDig(world, x, y) {
    if (x < 14 || x > world.spawnX - 10) return false;
    if (y < world.surfaceY[x] || y >= world.height - 3) return false;
    const tid = world.getTile(x, y);
    if (!isSolidTerrain(tid) || tid === TILES.BEDROCK) return false;
    // Nigdy nie kop blisko wody ani pod budynkami naziemnymi
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (world.getTile(x + dx, y + dy) === TILES.WATER) return false;
      }
    }
    const stAbove = getStructureAt(world, x, y - 1);
    if (stAbove && stAbove.defId !== 'mine_shaft') return false;
    return true;
  }

  function planAutonomousMinerDig(session) {
    const world = session.world;
    // Jeśli gracz ma choć 1 ręczne zlecenie kopania, górnicy wykonują WYŁĄCZNIE zlecenia gracza
    let manualCount = 0;
    let autoCount = 0;
    world.digOrders.forEach((o) => { if (o.auto) autoCount++; else manualCount++; });
    if (manualCount > 0 || autoCount >= 4) return 0;

    // 1. Sprawdź czy istnieje już szyb kopalniany
    const shafts = [];
    world.structures.forEach((st) => {
      if (st.defId === 'mine_shaft') shafts.push(st);
    });

    let added = 0;
    const addAuto = (x, y) => {
      const k = `${x},${y}`;
      if (!world.digOrders.has(k) && isSafeTileToAutoDig(world, x, y)) {
        world.digOrders.set(k, { x, y, progress: 0, auto: true });
        added++;
        return true;
      }
      return false;
    };

    if (shafts.length === 0) {
      // Załóż pierwszą kopalnię w bezpiecznym miejscu osady (np. x = 21..24 bez budowli)
      let shaftX = 21;
      for (let cand = 21; cand <= 26; cand++) {
        const sy = world.surfaceY[cand];
        if (!getStructureAt(world, cand, sy - 1) && isSafeTileToAutoDig(world, cand, sy)) {
          shaftX = cand;
          break;
        }
      }
      const sy = world.surfaceY[shaftX];
      for (let d = 0; d < 4; d++) addAuto(shaftX, sy + d);
      return added;
    }

    // 2. Mamy już szyb — szukaj dostępnych żył złota/żelaza sąsiadujących z wykopanymi tunelami!
    let bestTarget = null;
    let bestScore = -1e9;
    const minX = 14;
    const maxX = Math.min(world.spawnX - 12, 46);

    for (let y = 12; y < world.height - 3; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (y < world.surfaceY[x] + 3) continue; // nie rozkopuj powierzchni w bok
        if (world.digOrders.has(`${x},${y}`)) continue;
        if (!isSafeTileToAutoDig(world, x, y)) continue;
        // Musi mieć obok pole, na którym górnik może stanąć (w istniejącym tunelu/szybie)
        const stand = findAdjacentStandable(world, x, y, 'ally');
        if (!stand) continue;

        const tid = world.getTile(x, y);
        const depth = y - world.surfaceY[x];
        let score = 0;
        if (tid === TILES.ORE_GOLD) score += 140;
        else if (tid === TILES.ORE_IRON) score += 95;
        else if (tid === TILES.STONE) score += 20;
        else score += 5;

        // Premia za rozszerzanie poziomych korytarzy na głębokości rud (depth 5, 9, 13...)
        if (depth >= 5 && (depth % 4 === 1)) score += 22;
        // Premia za pogłębianie głównego szybu w dół, jeśli ma mniej niż 13 kafelków
        const aboveSt = getStructureAt(world, x, y - 1);
        if (aboveSt && aboveSt.defId === 'mine_shaft' && depth < 13) score += 45;

        score -= Math.abs(x - 22) * 0.6;
        if (score > bestScore) {
          bestScore = score;
          bestTarget = { x, y };
        }
      }
    }

    if (bestTarget) {
      addAuto(bestTarget.x, bestTarget.y);
      // Jeśli wybraliśmy pogłębianie szybu, dołóż od razu 2-3 kafelki w dół
      const aboveSt = getStructureAt(world, bestTarget.x, bestTarget.y - 1);
      if (aboveSt && aboveSt.defId === 'mine_shaft') {
        addAuto(bestTarget.x, bestTarget.y + 1);
      }
    }
    return added;
  }

  // =========================================================================
  // 8. FABRYKA SESJI, LISTA ZADAŃ AI (TASK QUEUE), ROZKAZY I ULEPSZENIA
  // =========================================================================
  function isUnitUnlocked(session, unitId) {
    const def = UNIT_MAP.get(unitId);
    if (!def) return false;
    return session.defense.waveNumber >= (def.unlockWave || 1);
  }

  function getUnitEffectiveStats(u) {
    const base = UNIT_MAP.get(u.role) || UNITS[0];
    const lvl = Math.max(1, Number(u.level) || 1);
    return {
      maxHp: Math.round(base.hp * (1 + (lvl - 1) * 0.22)),
      dmg: Math.round(base.dmg * (1 + (lvl - 1) * 0.20)),
      armor: (base.armor || 0) + (lvl - 1),
      speed: Number((base.speed * (1 + (lvl - 1) * 0.04)).toFixed(2)),
      range: Number((base.range + (base.range > 3 ? (lvl - 1) * 0.6 : 0)).toFixed(1)),
      workMult: 1 + (lvl - 1) * 0.16
    };
  }

  function createUnit(session, role, gx, gy) {
    const def = UNIT_MAP.get(role) || UNITS[0];
    const id = session.nextUnitId++;
    const name = UNIT_NAMES[id % UNIT_NAMES.length];
    return {
      id,
      role: def.id,
      name,
      level: 1,
      x: gx,
      y: gy,
      vx: 0,
      facing: 1,
      inWater: false,
      hp: def.hp,
      maxHp: def.hp,
      atkCooldown: 0,
      healPulseCd: 0,
      repathTimer: 0,
      contractSec: def.contractSec || 0,
      contractMax: def.contractSec || 0,
      orderMode: 'auto',
      orderTarget: null,
      path: [],
      pathNavVersion: 0,
      stateLabel: 'Gotowy',
      tasks: [],
      kills: 0
    };
  }

  function buildUnitTaskQueue(session, u) {
    const def = UNIT_MAP.get(u.role) || UNITS[0];
    const isWave = session.defense.phase === 'active';
    const tasks = [];

    // 1. Aktywne zadanie w tym momencie
    tasks.push({ label: u.inWater ? 'Płynie przez wodę' : (u.stateLabel || 'Gotowy'), status: 'active' });

    if (u.orderMode === 'move') {
      tasks.push({ label: 'Po dotarciu: obrona wskazanej pozycji', status: 'queued' });
      return tasks;
    }
    if (u.orderMode === 'hold') {
      tasks.push({ label: 'Zwalczanie wrogów w zasięgu z miejsca', status: 'queued' });
      return tasks;
    }
    if (u.orderMode === 'retreat') {
      tasks.push({ label: 'Leczenie przy Warowni Króla', status: 'queued' });
      return tasks;
    }

    if (u.role === 'miner') {
      let manualDigs = 0;
      let autoDigs = 0;
      session.world.digOrders.forEach((o) => { if (o.auto) autoDigs++; else manualDigs++; });
      if (manualDigs > 0) tasks.push({ label: `Priorytet: wykop zlecenia gracza (${manualDigs})`, status: 'queued' });
      tasks.push({ label: 'Stawianie i przedłużanie drabin w szybie', status: 'queued' });
      tasks.push({ label: autoDigs > 0 ? `Autonomiczne wydobycie rud (${autoDigs})` : 'Samodzielne szukanie żył złota i żelaza', status: 'queued' });
      tasks.push({ label: 'Ostateczność: obrona wioski kilofem', status: 'standby' });
    } else if (u.role === 'worker') {
      let damagedCount = 0;
      session.world.structures.forEach((st) => { if (st.hp < st.maxHp) damagedCount++; });
      tasks.push({ label: damagedCount > 0 ? `Naprawa uszkodzonych murów (${damagedCount})` : 'Gotowość do naprawy murów po fali', status: 'queued' });
      tasks.push({ label: 'Pomoc w wykopach i wyrąb drewna', status: 'queued' });
      tasks.push({ label: 'Ostateczność: obrona wioski młotem', status: 'standby' });
    } else if (u.role === 'farmer') {
      tasks.push({ label: 'Zbiory zboża na farmach (+2x żywność)', status: 'queued' });
      tasks.push({ label: 'Zaopatrywanie spichlerza kolonii', status: 'queued' });
      tasks.push({ label: 'Ostateczność: obrona wioski sierpem', status: 'standby' });
    } else if (def.range > 3) {
      tasks.push({ label: 'Zajmowanie blank murów (+25% zasięgu)', status: 'queued' });
      tasks.push({ label: isWave ? 'Ostrzał priorytetowych celów wroga' : 'Warta strzelecka przed kolejną falą', status: 'queued' });
      tasks.push({ label: 'Odskok przed wrogiem i odwrót poniżej 28% HP', status: 'standby' });
    } else {
      tasks.push({ label: isWave ? 'Przechwytywanie wrogów i pojazdów' : 'Warta przy zewnętrznej bramie', status: 'queued' });
      if (u.role === 'paladin') tasks.push({ label: 'Aura leczenia dla pobliskich sojuszników', status: 'queued' });
      if (u.role === 'pikeman') tasks.push({ label: 'Bonus +80% w Wilczych Jeźdźców i Tarany', status: 'queued' });
      tasks.push({ label: 'Taktyczny odwrót pod Koszary poniżej 28% HP', status: 'standby' });
    }

    return tasks;
  }

  function issueUnitOrder(session, unitId, mode, target = null) {
    const u = session.units.find((x) => x.id === unitId && x.hp > 0);
    if (!u) return { ok: false, reason: 'Jednostka nie istnieje.' };

    if (mode === 'auto') {
      u.orderMode = 'auto';
      u.orderTarget = null;
      u.path = [];
      u.stateLabel = 'Tryb Auto AI';
      u.tasks = buildUnitTaskQueue(session, u);
      return { ok: true, msg: `${u.name}: przywrócono Auto AI.` };
    }
    if (mode === 'hold') {
      u.orderMode = 'hold';
      u.orderTarget = { x: Math.round(u.x), y: Math.round(u.y) };
      u.path = [];
      u.stateLabel = 'Broni pozycji';
      u.tasks = buildUnitTaskQueue(session, u);
      return { ok: true, msg: `${u.name}: broni obecnej pozycji.` };
    }
    if (mode === 'retreat') {
      const rx = session.world.kingX + 4;
      const ry = session.world.surfaceY[rx] - 1;
      u.orderMode = 'retreat';
      u.orderTarget = { x: rx, y: ry };
      u.repathTimer = 0;
      u.stateLabel = 'Wraca do Warowni';
      u.tasks = buildUnitTaskQueue(session, u);
      return { ok: true, msg: `${u.name}: wycofuje się do Zamku Króla.` };
    }
    if (mode === 'move' && target) {
      const tx = clamp(Math.round(target.x), 3, session.world.width - 4);
      let ty = clamp(Math.round(target.y), 2, session.world.height - 3);
      if (!isStandable(session.world, tx, ty, 'ally')) {
        const below = findGroundBelow(session.world, tx, ty, 'ally', 8);
        if (below !== null) ty = below;
        else ty = session.world.surfaceY[tx] - 1;
      }
      u.orderMode = 'move';
      u.orderTarget = { x: tx, y: ty };
      u.repathTimer = 0;
      setEntityTarget(u, session.world, tx, ty, 'ally', { repathInterval: 0.6 });
      u.stateLabel = 'Marsz na rozkaz';
      u.tasks = buildUnitTaskQueue(session, u);
      return { ok: true, msg: `${u.name}: rusza na wyznaczoną pozycję.` };
    }
    return { ok: false, reason: 'Nieznany rozkaz.' };
  }

  function getUnitUpgradeCost(u) {
    if (!u || u.contractSec > 0 || (u.level || 1) >= 5) return null;
    const lvl = u.level || 1;
    const isArmy = (UNIT_MAP.get(u.role) || {}).group === 'army';
    const cost = { gold: 30 + lvl * 25, food: 15 + lvl * 10 };
    if (isArmy) cost.iron = 6 + lvl * 5;
    return cost;
  }

  function upgradeUnit(session, unitId) {
    const u = session.units.find((x) => x.id === unitId && x.hp > 0);
    if (!u) return { ok: false, reason: 'Nie znaleziono postaci.' };
    if (u.contractSec > 0) return { ok: false, reason: 'Najemników nie można ulepszać.' };
    if ((u.level || 1) >= 5) return { ok: false, reason: 'Osiągnięto maksymalny poziom (5).' };
    const cost = getUnitUpgradeCost(u);
    if (!canAfford(session.resources, cost)) return { ok: false, reason: 'Za mało surowców na awans.' };

    spendResources(session.resources, cost);
    u.level = (u.level || 1) + 1;
    const st = getUnitEffectiveStats(u);
    const hpGain = st.maxHp - u.maxHp;
    u.maxHp = st.maxHp;
    u.hp = Math.min(u.maxHp, u.hp + hpGain + Math.round(u.maxHp * 0.25));
    recomputeRates(session);
    return { ok: true, level: u.level, unit: u };
  }

  function changeUnitRole(session, unitId, newRole) {
    if (session.defense.phase === 'active') return { ok: false, reason: 'Zmiana profesji możliwa tylko w czasie pokoju.' };
    const u = session.units.find((x) => x.id === unitId && x.hp > 0);
    const def = UNIT_MAP.get(newRole);
    if (!u || !def || def.group === 'merc' || u.contractSec > 0) return { ok: false, reason: 'Nie można zmienić profesji.' };
    if (!isUnitUnlocked(session, newRole)) return { ok: false, reason: `Ta klasa odblokuje się na Fali ${def.unlockWave}.` };
    if (u.role === newRole) return { ok: false, reason: 'Jednostka już pełni tę rolę.' };

    const fee = { gold: 15 + (def.unlockWave > 1 ? def.unlockWave * 5 : 0) };
    if (def.group === 'army') fee.iron = 4 + (def.unlockWave >= 5 ? 6 : 0);
    if (!canAfford(session.resources, fee)) return { ok: false, reason: 'Za mało surowców na przekwalifikowanie.' };

    spendResources(session.resources, fee);
    u.role = def.id;
    const st = getUnitEffectiveStats(u);
    const ratio = u.hp / Math.max(1, u.maxHp);
    u.maxHp = st.maxHp;
    u.hp = Math.max(10, Math.round(u.maxHp * ratio));
    u.orderMode = 'auto';
    u.orderTarget = null;
    u.path = [];
    u.tasks = buildUnitTaskQueue(session, u);
    recomputeRates(session);
    return { ok: true, unit: u, roleName: def.name };
  }

  function getStructureUpgradeCost(st) {
    if (!st) return null;
    const def = BLOCK_MAP.get(st.defId);
    if (!def || def.autoOnly || (st.level || 1) >= (def.maxLevel || 1)) return null;
    const mult = (st.level || 1) === 1 ? 0.9 : 1.45;
    const cost = {};
    for (const [k, v] of Object.entries(def.cost || {})) {
      cost[k] = Math.max(4, Math.round(v * mult));
    }
    cost.gold = (cost.gold || 0) + 15 * (st.level || 1);
    return cost;
  }

  function upgradeStructure(session, uid) {
    if (session.defense.phase === 'active') return { ok: false, reason: 'Nie można ulepszać budowli podczas fali.' };
    const st = session.world.structures.get(uid);
    if (!st) return { ok: false, reason: 'Budowla nie istnieje.' };
    const cost = getStructureUpgradeCost(st);
    if (!cost) return { ok: false, reason: 'Budowla osiągnęła maksymalny poziom.' };
    if (!canAfford(session.resources, cost)) return { ok: false, reason: 'Za mało surowców na ulepszenie.' };

    spendResources(session.resources, cost);
    st.level = (st.level || 1) + 1;
    const def = BLOCK_MAP.get(st.defId);
    const newMax = Math.round(def.hp * (1 + (st.level - 1) * 0.40));
    const gain = newMax - st.maxHp;
    st.maxHp = newMax;
    st.hp = Math.min(st.maxHp, st.hp + gain + Math.round(newMax * 0.25));
    recomputeRates(session);
    return { ok: true, level: st.level, structure: st };
  }

  function createSession(worldConfig) {
    const world = createWorld(worldConfig);
    const diff = DIFFICULTIES[world.config.difficulty] || DIFFICULTIES.normal;
    const rng = createRng(world.config.seed);

    const dlcKeys = (window.KoloniaDLC && typeof window.KoloniaDLC.resolveUnlockedDlcKeys === 'function')
      ? window.KoloniaDLC.resolveUnlockedDlcKeys()
      : [];

    // Minimum 90 sekund (1:30) przerwy między falami!
    const tempoMult = world.config.waveTempo === 'slow' ? 1.30 : (world.config.waveTempo === 'fast' ? 0.88 : 1.0);
    const prepSec = Math.max(90, Math.round(diff.prepSec * tempoMult));

    const session = {
      version: 5,
      isTutorialSandbox: false,
      world,
      rng,
      dlcKeys,
      tool: 'build',
      buildCat: 'obrona',
      selectedBlockId: 'wall_wood',
      selectedBlockDef: BLOCK_MAP.get('wall_wood'),
      buildDir: 1,
      selectedUnitId: null,
      selectedEnemyId: null,
      selectedStructId: null,
      commandingMoveUnitId: null,
      nextUnitId: 1,
      nextEnemyId: 1,

      resources: Object.assign({}, diff.startRes),
      ratesPerMin: { gold: 0, wood: 0, stone: 0, iron: 0, food: 0 },

      economy: {
        progress: {
          wavesCleared: 0,
          totalKills: 0,
          totalBlocksBuilt: 0,
          totalCrownsEarned: 0,
          playTimeSec: 0,
          dlcKeys
        }
      },

      defense: {
        phase: 'prep',
        waveNumber: 1,
        prepRemainingSec: prepSec,
        basePrepSec: prepSec,
        delaysUsed: 0,
        maxDelaysPerWave: 2,
        isBreatherWave: false,
        throne: { hp: 1500, maxHp: 1500 },
        enemies: [],
        spawnQueue: [],
        spawnTimer: 0,
        projectiles: [],
        enemyProjectiles: [],
        waveProfileName: 'Zwiad rozbójników',
        waveElapsedSec: 0,
        waveStartThroneHp: 1500,
        waveAlliesLost: 0,
        waveRangedKills: 0,
        waveMeleeKills: 0,
        waveWallStallSec: 0,
        aiMemory: {
          rangedThreat: 0,
          wallThreat: 0,
          meleeThreat: 0,
          quickDefeatStreak: 0,
          needsBreather: false,
          intensityMult: 1.0,
          lastAdaptationNote: 'Wróg dopiero rozpoznaje Twoje umocnienia.'
        }
      },

      units: [],
      passiveTimer: 0,
      autoMineTimer: 0,
      settlerTimer: 0,
      sessionStats: {
        xpDeltaPlaySec: 0,
        autosaveAccSec: 0,
        _recordedKills: 0,
        _recordedBlocks: 0
      },

      guide: {
        dismissed: false,
        steps: {
          builtBlock: false,
          dugTile: false,
          startedWave: false,
          wonWave: false
        }
      }
    };

    const placeFree = (defId, x, dir = 1) => {
      const def = BLOCK_MAP.get(defId);
      if (!def) return;
      const gy = world.surfaceY[x] - 1;
      const st = {
        uid: `st_${world.nextStructId++}`,
        defId: def.id,
        level: 1,
        x, y: gy, w: def.w, h: def.h,
        dir, isOpen: false,
        hp: def.hp, maxHp: def.hp,
        fireCooldown: 0
      };
      registerStructure(world, st);
    };

    placeFree('house_cottage', 14);
    placeFree('farm_wheat', 18);
    placeFree('torch_post', 23);
    placeFree('stairs_wood', 25, 1);
    placeFree('wall_wood', 27);
    placeFree('gate_wood', 28);
    placeFree('wall_wood', 29);

    const addStartUnit = (role, x, yOffset = 0) => {
      const gy = world.surfaceY[x] - 1 - yOffset;
      const u = createUnit(session, role, x, gy);
      u.tasks = buildUnitTaskQueue(session, u);
      session.units.push(u);
    };
    addStartUnit('worker', 15);
    addStartUnit('farmer', 19);
    addStartUnit('miner', 22);
    addStartUnit('knight', 24);
    addStartUnit('archer', 27, 2);

    refreshFogForWorld(world, session.units);
    recomputeRates(session);
    return session;
  }

  function getBedsCapacity(session) {
    let beds = 5;
    session.world.structures.forEach((st) => {
      const def = BLOCK_MAP.get(st.defId);
      if (def && def.beds) beds += def.beds + ((st.level || 1) - 1) * 2;
    });
    return beds;
  }

  function getAuraMultiplier(session) {
    let mult = 1.0;
    let barracksBonus = 0;
    let hasStatue = false;
    session.world.structures.forEach((st) => {
      if (st.defId === 'barracks') barracksBonus = Math.max(barracksBonus, 0.15 + ((st.level || 1) - 1) * 0.06);
      if (st.defId === 'decor_king_statue') hasStatue = true;
    });
    if (hasStatue) mult += 0.15;
    return { workMult: mult, atkMult: mult + barracksBonus };
  }

  function canAfford(resources, cost) {
    if (!cost) return true;
    for (const [k, v] of Object.entries(cost)) {
      if ((resources[k] || 0) < v) return false;
    }
    return true;
  }

  function spendResources(resources, cost) {
    if (!cost) return;
    for (const [k, v] of Object.entries(cost)) {
      resources[k] = Math.max(0, (resources[k] || 0) - v);
    }
  }

  function refundResources(resources, cost, ratio = 0.65) {
    if (!cost) return;
    for (const [k, v] of Object.entries(cost)) {
      resources[k] = (resources[k] || 0) + Math.round(v * ratio);
    }
  }

  function recomputeRates(session) {
    const aura = getAuraMultiplier(session);
    let farmPower = 0;
    let farmers = 0;
    let workersPower = 0;
    let shaftLevels = 0;
    let pop = 0;

    session.world.structures.forEach((st) => {
      if (st.defId === 'farm_wheat') farmPower += 1 + ((st.level || 1) - 1) * 0.45;
      if (st.defId === 'mine_shaft') shaftLevels += 0.35;
    });

    for (let i = 0; i < session.units.length; i++) {
      const u = session.units[i];
      if (!u || u.hp <= 0) continue;
      const st = getUnitEffectiveStats(u);
      if (u.contractSec <= 0) pop++;
      if (u.role === 'farmer') farmers += st.workMult;
      if (u.role === 'worker') workersPower += st.workMult;
    }

    const activeFarms = Math.min(farmPower, farmers);
    const passiveFarms = Math.max(0, farmPower - activeFarms);

    session.ratesPerMin.food = Math.round((activeFarms * 36 + passiveFarms * 16) * aura.workMult - pop * 3);
    session.ratesPerMin.wood = Math.round((8 + workersPower * 12) * aura.workMult);
    session.ratesPerMin.stone = Math.round((5 + Math.min(18, shaftLevels * 4)) * aura.workMult);
    session.ratesPerMin.iron = Math.round(Math.min(10, shaftLevels * 1.8) * aura.workMult);
    session.ratesPerMin.gold = Math.round((14 + pop * 3) * aura.workMult);
  }

  // =========================================================================
  // 9. OPERACJE NA SIATCE (BUDOWANIE, OBRACANIE, ROZBIERANIE, KOPANIE)
  // =========================================================================
  function isDlcUnlocked(session, dlcKey) {
    if (!dlcKey) return true;
    return Array.isArray(session.dlcKeys) && session.dlcKeys.indexOf(dlcKey) >= 0;
  }

  function canPlaceStructure(session, defId, gx, gy) {
    const def = BLOCK_MAP.get(defId);
    if (!def || def.autoOnly) return { ok: false, reason: 'Ten obiekt stawiają automatycznie górnicy.' };
    if (session.defense.phase === 'active') return { ok: false, reason: 'Budowanie jest zablokowane podczas fali.' };
    if (!isDlcUnlocked(session, def.dlcKey)) return { ok: false, reason: 'Ten dodatek DLC jest jeszcze zablokowany.' };

    const world = session.world;
    if (gx < 13 || gx + def.w - 1 > world.spawnX - 6) {
      return { ok: false, reason: 'Za blisko Warowni Króla lub Obozu Wroga.' };
    }

    for (let dx = 0; dx < def.w; dx++) {
      for (let dy = 0; dy < def.h; dy++) {
        const tx = gx + dx;
        const ty = gy - dy;
        if (!world.inBounds(tx, ty)) return { ok: false, reason: 'Poza mapą.' };
        if (world.getFog(tx, ty) === FOG.HIDDEN) return { ok: false, reason: 'Najpierw wykop ten obszar.' };
        const t = world.getTile(tx, ty);
        if (t !== TILES.AIR) return { ok: false, reason: 'Pole jest zajęte przez teren lub wodę.' };
        if (getStructureAt(world, tx, ty)) return { ok: false, reason: 'Tu już stoi inna budowla.' };
      }
    }

    let hasSupport = false;
    for (let dx = 0; dx < def.w; dx++) {
      const bx = gx + dx;
      const by = gy + 1;
      if (isSolidTerrain(world.getTile(bx, by))) {
        hasSupport = true;
      } else {
        const below = getStructureAt(world, bx, by);
        const belowDef = below ? BLOCK_MAP.get(below.defId) : null;
        if (belowDef && (belowDef.standOnTop || belowDef.isLadder || belowDef.isStairs)) hasSupport = true;
      }
    }

    if (!hasSupport) return { ok: false, reason: 'Budowla musi stać na stabilnym podłożu.' };
    if (!canAfford(session.resources, def.cost)) return { ok: false, reason: 'Za mało surowców.' };
    return { ok: true };
  }

  function placeStructure(session, defId, gx, gy, dir = 1, fxCallbacks = {}) {
    const check = canPlaceStructure(session, defId, gx, gy);
    if (!check.ok) return check;
    const def = BLOCK_MAP.get(defId);
    spendResources(session.resources, def.cost);

    const st = {
      uid: `st_${session.world.nextStructId++}`,
      defId: def.id,
      level: 1,
      x: gx, y: gy, w: def.w, h: def.h,
      dir: dir === -1 ? -1 : 1,
      isOpen: false,
      hp: def.hp, maxHp: def.hp,
      fireCooldown: 0
    };
    registerStructure(session.world, st);
    session.economy.progress.totalBlocksBuilt += 1;
    session.guide.steps.builtBlock = true;
    recomputeRates(session);
    refreshFogForWorld(session.world, session.units);
    if (fxCallbacks.onBuild) fxCallbacks.onBuild(st);
    return { ok: true, structure: st };
  }

  function rotateStructureAt(session, gx, gy) {
    if (session.defense.phase === 'active') return { ok: false, reason: 'Nie można przebudowywać w trakcie fali.' };
    const st = getStructureAt(session.world, gx, gy);
    if (!st) return { ok: false };
    const def = BLOCK_MAP.get(st.defId);
    if (!def || !def.rotatable) return { ok: false, reason: 'Tej konstrukcji nie trzeba obracać.' };
    st.dir = st.dir === -1 ? 1 : -1;
    session.world.navVersion += 1;
    return { ok: true, structure: st };
  }

  function toggleGateAt(session, uid) {
    const st = session.world.structures.get(uid);
    if (!st) return { ok: false };
    const def = BLOCK_MAP.get(st.defId);
    if (!def || !def.isGate) return { ok: false };
    st.isOpen = !st.isOpen;
    session.world.navVersion += 1;
    return { ok: true, isOpen: st.isOpen };
  }

  function salvageStructureAt(session, gx, gy) {
    if (session.defense.phase === 'active') return { ok: false, reason: 'Nie można rozbierać w trakcie fali.' };
    const st = getStructureAt(session.world, gx, gy);
    if (!st) return { ok: false, reason: 'Brak budowli na tym polu.' };
    const def = BLOCK_MAP.get(st.defId);
    unregisterStructure(session.world, st.uid);
    if (def && !def.autoOnly) refundResources(session.resources, def.cost, 0.65);
    if (session.selectedStructId === st.uid) session.selectedStructId = null;
    recomputeRates(session);
    return { ok: true, structure: st };
  }

  // Zezwala kopać bezpośrednio pod automatyczną drabiną `mine_shaft`, aby przedłużać szyb w dół!
  function addDigRect(session, x1, y1, x2, y2) {
    if (session.defense.phase === 'active') return { ok: false, reason: 'Kopanie wstrzymane podczas fali.' };
    const world = session.world;
    const minX = clamp(Math.min(x1, x2), 13, world.spawnX - 6);
    const maxX = clamp(Math.max(x1, x2), 13, world.spawnX - 6);
    const minY = clamp(Math.min(y1, y2), 1, world.height - 3);
    const maxY = clamp(Math.max(y1, y2), 1, world.height - 3);

    let added = 0;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (world.getFog(x, y) === FOG.HIDDEN) continue;
        const tid = world.getTile(x, y);
        if (!isSolidTerrain(tid) || tid === TILES.BEDROCK) continue;
        if (world.getTile(x - 1, y) === TILES.WATER || world.getTile(x + 1, y) === TILES.WATER || world.getTile(x, y - 1) === TILES.WATER) continue;
        const stAbove = getStructureAt(world, x, y - 1);
        if (stAbove && stAbove.defId !== 'mine_shaft') continue;

        const key = `${x},${y}`;
        const existing = world.digOrders.get(key);
        if (!existing) {
          world.digOrders.set(key, { x, y, progress: 0, auto: false });
          added++;
        } else if (existing.auto) {
          // Przejmij automatyczne zlecenie na priorytetowe ręczne!
          existing.auto = false;
          added++;
        }
      }
    }
    if (added > 0) session.guide.steps.dugTile = true;
    return { ok: true, added };
  }

  function recruitUnit(session, unitId, fxCallbacks = {}) {
    const def = UNIT_MAP.get(unitId);
    if (!def) return { ok: false, reason: 'Nieznana jednostka.' };
    if (!isUnitUnlocked(session, unitId)) return { ok: false, reason: `Odblokuje się na Fali ${def.unlockWave}.` };

    const isMerc = def.group === 'merc';
    if (!isMerc && session.defense.phase === 'active') {
      return { ok: false, reason: 'Podczas fali możesz wzywać tylko Najemników.' };
    }
    if (!isMerc) {
      const regularPop = session.units.filter((u) => u.hp > 0 && u.contractSec <= 0).length;
      const beds = getBedsCapacity(session);
      if (regularPop >= beds) {
        return { ok: false, reason: `Brak wolnych łóżek (${regularPop}/${beds}). Zbuduj lub ulepsz Chatę.` };
      }
    }
    if (!canAfford(session.resources, def.cost)) return { ok: false, reason: 'Za mało surowców na rekrutację.' };

    spendResources(session.resources, def.cost);
    const sx = session.world.kingX + 4;
    const sy = session.world.surfaceY[sx] - 1;
    const u = createUnit(session, def.id, sx, sy);
    u.tasks = buildUnitTaskQueue(session, u);
    session.units.push(u);
    recomputeRates(session);
    if (fxCallbacks.onRecruit) fxCallbacks.onRecruit(u);
    return { ok: true, unit: u };
  }

  function getRepairAllInfo(session) {
    let count = 0; let wood = 0; let stone = 0; let gold = 0;
    session.world.structures.forEach((st) => {
      if (st.hp < st.maxHp && st.defId !== 'mine_shaft') {
        count++;
        const missingRatio = (st.maxHp - st.hp) / Math.max(1, st.maxHp);
        const def = BLOCK_MAP.get(st.defId);
        if (def && def.cost) {
          wood += Math.ceil((def.cost.wood || 0) * missingRatio * 0.4);
          stone += Math.ceil((def.cost.stone || 0) * missingRatio * 0.4);
          gold += Math.ceil((def.cost.gold || 0) * missingRatio * 0.4);
        }
      }
    });
    const cost = {};
    if (wood > 0) cost.wood = wood;
    if (stone > 0) cost.stone = stone;
    if (gold > 0) cost.gold = gold;
    return { count, cost, available: count > 0 && session.defense.phase === 'prep' };
  }

  function repairAllStructures(session) {
    const info = getRepairAllInfo(session);
    if (!info.available) return { ok: false, reason: 'Brak uszkodzonych budowli.' };
    if (!canAfford(session.resources, info.cost)) return { ok: false, reason: 'Za mało surowców na naprawę.' };
    spendResources(session.resources, info.cost);
    session.world.structures.forEach((st) => { st.hp = st.maxHp; });
    return { ok: true, repaired: info.count };
  }

  // =========================================================================
  // 10. ADAPTACYJNE AI WROGÓW (13 KLAS + FALE WYTCHNIENIA + BALANS)
  // =========================================================================
  function updateEnemyAdaptationAfterWave(session) {
    const def = session.defense;
    const mem = def.aiMemory;

    const totalKills = Math.max(1, def.waveRangedKills + def.waveMeleeKills);
    const rangedRatio = def.waveRangedKills / totalKills;
    const meleeRatio = def.waveMeleeKills / totalKills;

    mem.rangedThreat = mem.rangedThreat * 0.65 + (rangedRatio > 0.55 ? 2.2 : 0.4);
    mem.meleeThreat = mem.meleeThreat * 0.65 + (meleeRatio > 0.55 ? 2.0 : 0.3);
    mem.wallThreat = mem.wallThreat * 0.65 + (def.waveWallStallSec > 10 ? 2.4 : 0.5);

    const throneDmgTaken = Math.max(0, def.waveStartThroneHp - def.throne.hp);
    const easyWin = !def.isBreatherWave && def.waveElapsedSec < 26 && throneDmgTaken === 0 && def.waveAlliesLost === 0;
    const hardFight = throneDmgTaken > 180 || def.waveAlliesLost >= 2 || def.throne.hp < def.throne.maxHp * 0.5;

    mem.needsBreather = Boolean(hardFight || def.waveNumber % 5 === 0);

    if (easyWin) {
      mem.quickDefeatStreak = Math.min(3, mem.quickDefeatStreak + 1);
      mem.intensityMult = clamp(mem.intensityMult + 0.12, 0.85, 1.42);
    } else if (hardFight) {
      mem.quickDefeatStreak = 0;
      mem.intensityMult = clamp(mem.intensityMult - 0.16, 0.85, 1.42);
    } else {
      mem.quickDefeatStreak = Math.max(0, mem.quickDefeatStreak - 1);
    }

    const nextWaveNum = def.waveNumber + 1;
    const nextIsBreather = nextWaveNum >= 4 && (nextWaveNum % 5 === 1 || mem.needsBreather || nextWaveNum === 4);

    if (nextIsBreather) {
      mem.lastAdaptationNote = 'Po ciężkim starciu wróg wyśle lżejszy zwiad (fala wytchnienia) — dobry moment na odbudowę i awanse!';
    } else if (mem.rangedThreat >= mem.wallThreat && mem.rangedThreat > 1.8) {
      mem.lastAdaptationNote = 'Wróg zauważył Twój silny ostrzał — następny atak wystawi Tarczowników, Szamanów i Katapulty!';
    } else if (mem.wallThreat > 1.8) {
      mem.lastAdaptationNote = 'Twoje mury zatrzymały szturm — wróg szykuje Podpalaczy, Saperów, Tarany i Wieże Oblężnicze!';
    } else if (mem.quickDefeatStreak >= 2) {
      mem.lastAdaptationNote = 'Rozbiłeś ostatnie fale zbyt łatwo — w kolejnym natarciu wróg rzuci większe i szybsze siły!';
    } else {
      mem.lastAdaptationNote = 'Wróg formuje zróżnicowane oddziały, testując słabe punkty Twojej obrony.';
    }
  }

  function buildWaveComposition(session) {
    const w = session.defense.waveNumber;
    const diff = DIFFICULTIES[session.world.config.difficulty] || DIFFICULTIES.normal;
    const mem = session.defense.aiMemory;
    const queue = [];

    // Fala wytchnienia (lżejszy atak do odetchnięcia): np. po Bossie (6, 11, 16...), na fali 4 lub po ciężkich stratach gracza
    const isBreather = w >= 4 && w % 5 !== 0 && (w === 4 || w % 5 === 1 || mem.needsBreather);
    mem.needsBreather = false;

    const baseCount = 3 + Math.floor(w * 2.05);
    const mult = isBreather ? 0.58 : (mem.intensityMult || 1.0);
    const totalCount = clamp(Math.round(baseCount * mult), 3, 36);

    const antiRanged = mem.rangedThreat > 1.6 && w >= 2;
    const antiWall = mem.wallThreat > 1.6 && w >= 2;
    const includeBoss = !isBreather && w % 5 === 0;

    let profileName = 'Zwiad rozbójników';
    if (isBreather) profileName = 'Lżejszy Zwiad (Wytchnienie)';
    else if (includeBoss) profileName = 'Wielkie Oblężenie Wodza';
    else if (antiRanged && w >= 4) profileName = 'Kontratak Artyleryjski';
    else if (antiWall && w >= 3) profileName = 'Szturm Wyburzeniowy';
    else if (w === 3) profileName = 'Rajd Wilczych Jeźdźców';
    else if (antiRanged) profileName = 'Falanga Tarczowników';
    else if (w >= 6) profileName = 'Żelazna Armia Oblężnicza';
    else if (w >= 3) profileName = 'Natarcie Oblężnicze';

    if (isBreather) {
      // Lżejszy skład na oddech — bez ciężkich maszyn i bez Bossa
      for (let i = 0; i < totalCount; i++) {
        const r = session.rng.next();
        if (w >= 4 && r < 0.25) queue.push('wolf_rider');
        else if (r < 0.50) queue.push('archer_enemy');
        else if (r < 0.72) queue.push('climber');
        else queue.push('raider');
      }
    } else {
      for (let i = 0; i < totalCount; i++) {
        const r = session.rng.next();
        let kind = 'raider';

        if (antiRanged) {
          if (r < 0.30) kind = 'shieldbearer';
          else if (w >= 6 && r < 0.44) kind = 'juggernaut';
          else if (w >= 5 && r < 0.56) kind = 'war_shaman';
          else if (w >= 3 && r < 0.70) kind = 'wolf_rider';
          else if (r < 0.85) kind = 'archer_enemy';
          else if (w >= 4) kind = 'pyromancer';
        } else if (antiWall) {
          if (w >= 4 && r < 0.24) kind = 'pyromancer';
          else if (w >= 3 && r < 0.46) kind = 'sapper';
          else if (r < 0.68) kind = 'climber';
          else if (w >= 6 && r < 0.80) kind = 'juggernaut';
          else if (r < 0.90) kind = 'shieldbearer';
        } else {
          if (w >= 6 && r < 0.14) kind = 'juggernaut';
          else if (w >= 5 && r < 0.25) kind = 'war_shaman';
          else if (w >= 4 && r < 0.38) kind = 'pyromancer';
          else if (w >= 3 && r < 0.52) kind = 'wolf_rider';
          else if (w >= 3 && r < 0.64) kind = 'sapper';
          else if (w >= 2 && r < 0.76) kind = 'shieldbearer';
          else if (w >= 2 && r < 0.86) kind = 'archer_enemy';
          else if (w >= 2 && r < 0.94) kind = 'climber';
        }
        queue.push(kind);
      }

      // Gwarantowane ciekawe pojazdy i wsparcie na wyższych falach
      if (w >= 5 && !queue.includes('war_shaman')) queue.push('war_shaman');
      if (w >= 3 && (antiWall || w % 2 === 1)) queue.push('ram');
      if (w >= 4 && (antiRanged || w % 2 === 0)) {
        queue.push('catapult');
        if (w >= 8 && antiRanged) queue.push('catapult');
      }
      if (w >= 5 && (antiWall || w % 3 === 2)) queue.push('siege_tower');
      if (includeBoss) queue.push('boss');
    }

    const breatherScale = isBreather ? 0.88 : 1.0;
    const scaleHp = (1 + (w - 1) * 0.18) * diff.enemyHpMult * breatherScale;
    const scaleDmg = (1 + (w - 1) * 0.12) * diff.enemyDmgMult * breatherScale;

    return { queue, profileName, isBreather, scaleHp, scaleDmg };
  }

  function spawnEnemyFromKind(session, kind, scaleHp, scaleDmg, customX = null, customY = null) {
    const world = session.world;
    const sx = customX !== null ? clamp(Math.round(customX), 12, world.width - 4) : (world.spawnX - 2);
    const sy = customY !== null ? customY : (world.surfaceY[sx] - 1);
    const id = session.nextEnemyId++;
    const def = ENEMY_MAP.get(kind) || ENEMY_CATALOG[0];
    const hp = Math.round(def.hp * scaleHp);

    return {
      id,
      kind: def.id,
      x: sx,
      y: sy,
      vx: 0,
      inWater: false,
      hp,
      maxHp: hp,
      dmg: Math.round(def.dmg * scaleDmg),
      armor: def.armor || 0,
      arrowResist: def.arrowResist || 0,
      speed: def.speed,
      range: def.range,
      structMult: def.structMult,
      reward: def.reward,
      isVehicle: Boolean(def.isVehicle),
      isCavalry: Boolean(def.isCavalry),
      isHealer: Boolean(def.isHealer),
      troopsInside: def.carriesTroops || 0,
      atkCooldown: 0,
      healCooldown: 2.0,
      fireAnim: 0,
      scaleHp,
      scaleDmg,
      path: [],
      pathNavVersion: 0,
      repathTimer: 0
    };
  }

  function startWaveNow(session, callbacks = {}) {
    const def = session.defense;
    if (def.phase !== 'prep') return { ok: false, reason: 'Fala jest już aktywna.' };

    const comp = buildWaveComposition(session);
    def.phase = 'active';
    def.prepRemainingSec = 0;
    def.waveProfileName = comp.profileName;
    def.isBreatherWave = comp.isBreather;
    def.waveElapsedSec = 0;
    def.waveStartThroneHp = def.throne.hp;
    def.waveAlliesLost = 0;
    def.waveRangedKills = 0;
    def.waveMeleeKills = 0;
    def.waveWallStallSec = 0;

    def.spawnQueue = comp.queue.map((kind) => ({
      kind, scaleHp: comp.scaleHp, scaleDmg: comp.scaleDmg
    }));
    def.spawnTimer = 0;
    session.guide.steps.startedWave = true;

    const instantCount = Math.min(3, def.spawnQueue.length);
    for (let i = 0; i < instantCount; i++) {
      const item = def.spawnQueue.shift();
      const e = spawnEnemyFromKind(session, item.kind, item.scaleHp, item.scaleDmg);
      e.x -= i * 1.2;
      e.y = session.world.surfaceY[clamp(Math.round(e.x), 0, session.world.width - 1)] - 1;
      def.enemies.push(e);
    }
    def.spawnTimer = 1.05;

    if (callbacks.onWaveStart) callbacks.onWaveStart(def.waveNumber, comp.profileName, comp.isBreather);
    return { ok: true, waveNumber: def.waveNumber, count: comp.queue.length, isBreather: comp.isBreather };
  }

  // Losowe opóźnienie fali o +30s do +45s
  function delayWave(session) {
    const def = session.defense;
    if (def.phase !== 'prep') return { ok: false, reason: 'Fala już trwa.' };
    if (def.delaysUsed >= def.maxDelaysPerWave) return { ok: false, reason: 'Wykorzystano limit opóźnień dla tej fali.' };
    const cost = { gold: 30 + def.waveNumber * 10 };
    if (!canAfford(session.resources, cost)) return { ok: false, reason: `Potrzeba ${cost.gold} złota.` };
    spendResources(session.resources, cost);
    def.delaysUsed += 1;
    const bonusSec = 30 + session.rng.int(0, 15);
    def.prepRemainingSec += bonusSec;
    return { ok: true, addedSec: bonusSec, cost: cost.gold };
  }

  // =========================================================================
  // 11. PĘTLA SYMULACJI: AI Z LISTĄ ZADAŃ, OBRONA CYWILÓW, PALADYN, SZAMAN
  // =========================================================================
  function findAdjacentStandable(world, gx, gy, faction) {
    const candidates = [
      { x: gx, y: gy - 1 },
      { x: gx - 1, y: gy }, { x: gx + 1, y: gy },
      { x: gx - 1, y: gy - 1 }, { x: gx + 1, y: gy - 1 },
      { x: gx, y: gy + 1 }
    ];
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (isStandable(world, c.x, c.y, faction)) return c;
    }
    return null;
  }

  function findBestHighSpotForArcher(session, unit) {
    const world = session.world;
    let best = null;
    let bestScore = -1e9;
    world.structures.forEach((st) => {
      const def = BLOCK_MAP.get(st.defId);
      if (!def || !def.standOnTop) return;
      if (st.defId !== 'wall_stone' && st.defId !== 'wall_wood' && st.defId !== 'tower_archer' && st.defId !== 'gate_wood') return;
      const topX = st.x;
      const topY = st.y - st.h;
      if (!isStandable(world, topX, topY, 'ally')) return;
      const occupied = session.units.some((o) => o !== unit && o.hp > 0 && Math.abs(o.x - topX) < 0.7 && Math.abs(o.y - topY) < 0.7);
      if (occupied) return;
      const score = topX * 1.4 - topY * 2.5 + (st.defId === 'tower_archer' ? 14 : 0);
      if (score > bestScore) { bestScore = score; best = { x: topX, y: topY }; }
    });
    return best;
  }

  function findBlockingStructureInFrontOfEnemy(world, ex, ey) {
    const gx = Math.round(ex);
    const gy = Math.round(ey);
    const checks = [
      [Math.floor(ex - 0.6), gy],
      [Math.floor(ex - 0.6), gy - 1],
      [gx - 1, gy],
      [gx - 1, gy - 1]
    ];
    for (let i = 0; i < checks.length; i++) {
      const st = getStructureAt(world, checks[i][0], checks[i][1]);
      if (!st) continue;
      const def = BLOCK_MAP.get(st.defId);
      if (def && def.solidForEnemy && !(def.isGate && st.isOpen)) return { st, def };
    }
    return null;
  }

  function damageUnit(session, unit, rawDmg, callbacks) {
    if (!unit || unit.hp <= 0) return;
    const st = getUnitEffectiveStats(unit);
    const finalDmg = Math.max(2, Math.round(rawDmg - st.armor * 0.6));
    unit.hp -= finalDmg;
    if (callbacks.onHit) callbacks.onHit(unit.x, unit.y, finalDmg, '#f87171');
    if (unit.hp <= 0 && session.defense.phase === 'active') session.defense.waveAlliesLost += 1;
  }

  function damageEnemy(session, enemy, rawDmg, killerUnit, callbacks, opts = {}) {
    if (!enemy || enemy.hp <= 0) return;
    const isArrow = Boolean(opts.isArrow);
    const armorPierce = Boolean(opts.armorPierce);

    let dmg = rawDmg;
    if (isArrow && !armorPierce && enemy.arrowResist > 0) dmg = dmg * (1 - enemy.arrowResist);
    const effArmor = armorPierce ? Math.floor((enemy.armor || 0) * 0.25) : (enemy.armor || 0);
    const finalDmg = Math.max(3, Math.round(dmg - effArmor * 0.55));
    enemy.hp -= finalDmg;
    if (callbacks.onHit) callbacks.onHit(enemy.x, enemy.y, finalDmg, isArrow && enemy.arrowResist > 0.35 && !armorPierce ? '#94a3b8' : '#fde047');

    if (enemy.hp <= 0) {
      session.resources.gold += enemy.reward;
      session.economy.progress.totalKills += 1;
      session.economy.progress.totalCrownsEarned += enemy.reward;
      if (isArrow) session.defense.waveRangedKills += 1;
      else session.defense.waveMeleeKills += 1;

      if (killerUnit) killerUnit.kills = (killerUnit.kills || 0) + 1;

      const eDef = ENEMY_MAP.get(enemy.kind);
      if (eDef && eDef.explodeOnDeath) {
        session.world.structures.forEach((st) => {
          if (Math.hypot(st.x - enemy.x, st.y - enemy.y) <= 2.4 && st.defId !== 'mine_shaft') {
            st.hp -= 55;
            if (st.hp <= 0) {
              unregisterStructure(session.world, st.uid);
              if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(st);
            }
          }
        });
        if (callbacks.onExplosion) callbacks.onExplosion(enemy.x, enemy.y);
      }

      if (enemy.troopsInside > 0) deploySiegeTowerTroops(session, enemy, callbacks);
      if (callbacks.onEnemyKilled) callbacks.onEnemyKilled(enemy);
    }
  }

  function deploySiegeTowerTroops(session, towerEnemy, callbacks) {
    const count = towerEnemy.troopsInside || 0;
    towerEnemy.troopsInside = 0;
    for (let k = 0; k < count; k++) {
      const kind = k === 0 ? 'shieldbearer' : 'raider';
      const spawned = spawnEnemyFromKind(
        session, kind, towerEnemy.scaleHp, towerEnemy.scaleDmg,
        towerEnemy.x + (k - 1) * 0.8,
        Math.max(2, towerEnemy.y - 1)
      );
      enforceEntitySurface(spawned, session.world, 'enemy');
      session.defense.enemies.push(spawned);
    }
    if (callbacks.onToast) callbacks.onToast('Wieża Oblężnicza wysadziła oddział szturmowy!');
  }

  function fireAllyProjectile(session, u, uStats, target, aura, elevated, callbacks) {
    const def = UNIT_MAP.get(u.role) || UNITS[0];
    const isCannon = u.role === 'cannoneer';
    u.atkCooldown = isCannon ? 2.15 : (u.role === 'merc_crossbow' ? 0.80 : (u.role === 'crossbowman' ? 1.15 : 1.00));

    const dx = target.x - u.x;
    const dy = (target.y - 0.5) - (u.y - 0.4);
    const dist = Math.max(0.2, Math.hypot(dx, dy));
    const spd = isCannon ? 18 : 23;
    session.defense.projectiles.push({
      x: u.x + 0.5,
      y: u.y + 0.1,
      vx: (dx / dist) * spd,
      vy: (dy / dist) * spd - (isCannon ? 2.2 : 1.3),
      dmg: Math.round(uStats.dmg * aura.atkMult * (elevated ? 1.2 : 1.0)),
      color: isCannon ? '#fb923c' : (def.armorPierce ? '#c084fc' : '#fde047'),
      kind: isCannon ? 'cannonball' : 'arrow',
      armorPierce: Boolean(def.armorPierce || isCannon),
      splashRadius: def.splashRadius || 0,
      ownerUnit: u,
      life: 2.5
    });
    if (callbacks.onShoot) callbacks.onShoot(isCannon);
  }

  function tickUnits(session, dt, callbacks) {
    const world = session.world;
    const def = session.defense;
    const isWave = def.phase === 'active';
    const aura = getAuraMultiplier(session);

    // Policz żywych żołnierzy (do decyzji o obronie ostatecznej cywilów!)
    let aliveSoldiers = 0;
    for (let i = 0; i < session.units.length; i++) {
      const x = session.units[i];
      if (!x || x.hp <= 0) continue;
      const xd = UNIT_MAP.get(x.role);
      if (xd && (xd.group === 'army' || xd.group === 'merc')) aliveSoldiers++;
    }

    for (let i = session.units.length - 1; i >= 0; i--) {
      const u = session.units[i];
      if (!u || u.hp <= 0) {
        if (session.selectedUnitId === (u && u.id)) session.selectedUnitId = null;
        session.units.splice(i, 1);
        continue;
      }

      if (u.contractSec > 0) {
        u.contractSec -= dt;
        if (u.contractSec <= 0) {
          if (session.selectedUnitId === u.id) session.selectedUnitId = null;
          session.units.splice(i, 1);
          if (callbacks.onToast) callbacks.onToast(`${u.name} zakończył swój kontrakt najemniczy.`);
          continue;
        }
      }

      const uDef = UNIT_MAP.get(u.role) || UNITS[0];
      const uStats = getUnitEffectiveStats(u);
      u.atkCooldown = Math.max(0, u.atkCooldown - dt);
      u.repathTimer = Math.max(0, u.repathTimer - dt);

      // Aura leczenia Paladyna dla pobliskich sojuszników
      if (uDef.auraHeal) {
        u.healPulseCd = Math.max(0, (u.healPulseCd || 0) - dt);
        if (u.healPulseCd <= 0) {
          u.healPulseCd = 3.0;
          let healedAny = false;
          for (let j = 0; j < session.units.length; j++) {
            const ally = session.units[j];
            if (ally && ally.hp > 0 && ally.hp < ally.maxHp && Math.hypot(ally.x - u.x, ally.y - u.y) <= 4.5) {
              ally.hp = Math.min(ally.maxHp, ally.hp + 20);
              healedAny = true;
            }
          }
          if (healedAny && callbacks.onPaladinHeal) callbacks.onPaladinHeal(u.x, u.y);
        }
      }

      // Regeneracja przy Warowni lub Koszarach
      const nearKeep = Math.abs(u.x - world.kingX) < 6;
      let nearBarracks = false;
      world.structures.forEach((st) => {
        if (st.defId === 'barracks' && Math.hypot(u.x - st.x, u.y - st.y) < 5.0) nearBarracks = true;
      });
      if ((nearKeep || nearBarracks) && u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + (nearBarracks ? 14 : 7) * dt);
      }

      // Najbliższy wróg (dla strzelców priorytet na Szamanów i Saperów w zasięgu!)
      const isRanged = uDef.range > 3;
      let nearestEnemy = null;
      let nearestDist = Infinity;
      let bestRangedEnemy = null;
      let bestRangedScore = -1e9;
      const gx = clamp(Math.round(u.x), 0, world.width - 1);
      const elevated = u.y < (world.surfaceY[gx] - 1.8);
      const effRange = isRanged ? uStats.range * (elevated ? 1.25 : 1.0) : (uStats.range + 0.4);

      for (let j = 0; j < def.enemies.length; j++) {
        const e = def.enemies[j];
        if (!e || e.hp <= 0) continue;
        const d = Math.hypot(e.x - u.x, e.y - u.y);
        if (d < nearestDist) { nearestDist = d; nearestEnemy = e; }
        if (isRanged && d <= effRange) {
          let sc = -d;
          if (e.isHealer) sc += 14;
          if (e.kind === 'sapper' || e.kind === 'pyromancer') sc += 8;
          if (u.role === 'cannoneer' && e.isVehicle) sc += 12;
          if (sc > bestRangedScore) { bestRangedScore = sc; bestRangedEnemy = e; }
        }
      }

      const isCombat = uDef.group === 'army' || uDef.group === 'merc';

      // --- 1. ROZKAZY RĘCZNE GRACZA ---
      if (u.orderMode === 'move' || u.orderMode === 'retreat') {
        const tgt = u.orderTarget;
        if (tgt && Math.hypot(u.x - tgt.x, u.y - tgt.y) > 0.9) {
          u.stateLabel = u.orderMode === 'retreat' ? 'Wraca do Warowni' : 'Marsz na rozkaz';
          if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion || u.path.length === 0) {
            setEntityTarget(u, world, tgt.x, tgt.y, 'ally', { repathInterval: 0.7 });
          }
          moveEntityAlongPath(u, world, dt, uStats.speed * 1.08, 'ally');
          continue;
        } else {
          if (u.orderMode === 'retreat') { u.orderMode = 'auto'; u.orderTarget = null; }
          else { u.orderMode = 'hold'; }
          u.vx = 0;
        }
      }

      if (u.orderMode === 'hold') {
        u.vx = 0;
        enforceEntitySurface(u, world, 'ally');
        u.stateLabel = 'Broni pozycji (rozkaz)';
        const shootTgt = isRanged ? bestRangedEnemy : nearestEnemy;
        if (shootTgt) {
          const d = Math.hypot(shootTgt.x - u.x, shootTgt.y - u.y);
          if (d <= effRange) {
            u.facing = shootTgt.x >= u.x ? 1 : -1;
            if (u.atkCooldown <= 0) {
              if (isRanged) {
                fireAllyProjectile(session, u, uStats, shootTgt, aura, elevated, callbacks);
              } else {
                const heavyBonus = (uDef.antiHeavyMult && (shootTgt.isVehicle || shootTgt.isCavalry)) ? uDef.antiHeavyMult : 1.0;
                u.atkCooldown = u.role === 'merc_berserker' ? 0.58 : 0.82;
                damageEnemy(session, shootTgt, Math.round(uStats.dmg * aura.atkMult * heavyBonus), u, callbacks);
              }
            }
          }
        }
        continue;
      }

      // --- 2. CYWILE PODCZAS FALI: OBRONA OSTATECZNA (KILOF / SIERP / MŁOT) LUB SCHRONIENIE ---
      if (!isCombat && isWave) {
        const lastStand = Boolean(
          nearestEnemy && (
            aliveSoldiers === 0 ||
            nearestDist <= 3.8 ||
            nearestEnemy.x <= world.kingX + 14
          )
        );

        if (lastStand && nearestEnemy) {
          if (nearestDist <= uStats.range + 0.45) {
            u.vx = 0;
            u.facing = nearestEnemy.x >= u.x ? 1 : -1;
            u.stateLabel = `Obrona wioski (${uDef.weaponName})`;
            enforceEntitySurface(u, world, 'ally');
            if (u.atkCooldown <= 0) {
              u.atkCooldown = 0.95;
              damageEnemy(session, nearestEnemy, Math.round(uStats.dmg * aura.atkMult), u, callbacks);
            }
          } else {
            u.stateLabel = `Rusza do obrony (${uDef.weaponName})`;
            if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
              setEntityTarget(u, world, nearestEnemy.x, nearestEnemy.y, 'ally', { repathInterval: 0.65 });
            }
            moveEntityAlongPath(u, world, dt, uStats.speed * 1.05, 'ally');
          }
        } else {
          u.stateLabel = 'Schronienie przy zamku';
          const safeX = world.kingX + 4 + (u.id % 5);
          const safeY = world.surfaceY[safeX] - 1;
          if (Math.hypot(u.x - safeX, u.y - safeY) > 1.3) {
            if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
              setEntityTarget(u, world, safeX, safeY, 'ally', { repathInterval: 1.0 });
            }
            moveEntityAlongPath(u, world, dt, uStats.speed * 1.15, 'ally');
          } else {
            u.vx = 0;
            enforceEntitySurface(u, world, 'ally');
          }
        }
        continue;
      }

      // --- 3. AUTO AI WOJSKA ---
      if (isCombat) {
        if (u.contractSec <= 0 && u.hp < u.maxHp * 0.28 && !nearKeep && !nearBarracks) {
          u.stateLabel = 'Taktyczny odwrót (leczenie)';
          const healX = world.kingX + 4;
          const healY = world.surfaceY[healX] - 1;
          if (u.repathTimer <= 0) setEntityTarget(u, world, healX, healY, 'ally', { repathInterval: 0.9 });
          moveEntityAlongPath(u, world, dt, uStats.speed * 1.15, 'ally');
          continue;
        }

        if (isRanged) {
          if (bestRangedEnemy) {
            if (!elevated && nearestDist < 3.0 && nearestEnemy && nearestEnemy.x > u.x) {
              u.stateLabel = 'Utrzymuje dystans';
              const stepBackX = clamp(Math.round(u.x - 3), world.kingX + 3, world.width - 4);
              if (u.repathTimer <= 0) setEntityTarget(u, world, stepBackX, world.surfaceY[stepBackX] - 1, 'ally', { repathInterval: 0.65 });
              moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
            } else {
              u.vx = 0;
              u.facing = bestRangedEnemy.x >= u.x ? 1 : -1;
              u.stateLabel = elevated ? 'Ostrzał z murów' : 'Ostrzał wroga';
              enforceEntitySurface(u, world, 'ally');
            }
            if (u.atkCooldown <= 0) {
              fireAllyProjectile(session, u, uStats, bestRangedEnemy, aura, elevated, callbacks);
            }
          } else {
            const highSpot = findBestHighSpotForArcher(session, u);
            if (highSpot && Math.hypot(u.x - highSpot.x, u.y - highSpot.y) > 0.7) {
              u.stateLabel = 'Wchodzi na mury';
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
                setEntityTarget(u, world, highSpot.x, highSpot.y, 'ally', { repathInterval: 1.1 });
              }
              moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
            } else if (nearestEnemy) {
              u.stateLabel = 'Zajmuje pozycję strzelecką';
              if (u.repathTimer <= 0) {
                const targetX = clamp(Math.round(nearestEnemy.x - 9), world.kingX + 4, world.width - 6);
                setEntityTarget(u, world, targetX, world.surfaceY[targetX] - 1, 'ally', { repathInterval: 0.75 });
              }
              moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
            } else {
              u.stateLabel = elevated ? 'Warta na murach' : 'Patrol twierdzy';
              u.vx = 0;
              enforceEntitySurface(u, world, 'ally');
            }
          }
        } else {
          if (nearestEnemy) {
            if (nearestDist <= uStats.range + 0.45) {
              u.vx = 0;
              u.facing = nearestEnemy.x >= u.x ? 1 : -1;
              u.stateLabel = 'Walka wręcz';
              enforceEntitySurface(u, world, 'ally');
              if (u.atkCooldown <= 0) {
                const heavyBonus = (uDef.antiHeavyMult && (nearestEnemy.isVehicle || nearestEnemy.isCavalry)) ? uDef.antiHeavyMult : 1.0;
                u.atkCooldown = u.role === 'merc_berserker' ? 0.58 : (u.role === 'pikeman' ? 0.88 : 0.80);
                damageEnemy(session, nearestEnemy, Math.round(uStats.dmg * aura.atkMult * heavyBonus), u, callbacks);
              }
            } else {
              u.stateLabel = 'Szarżuje na wroga';
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
                setEntityTarget(u, world, nearestEnemy.x, nearestEnemy.y, 'ally', { repathInterval: 0.6 });
              }
              moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
            }
          } else {
            let guardX = 25;
            world.structures.forEach((st) => {
              if (st.defId === 'gate_wood' || st.defId === 'wall_stone' || st.defId === 'wall_wood') {
                if (st.x > guardX) guardX = st.x - 2;
              }
            });
            guardX = clamp(guardX - (u.id % 4), 14, world.spawnX - 10);
            const guardY = world.surfaceY[guardX] - 1;
            if (Math.hypot(u.x - guardX, u.y - guardY) > 1.3) {
              u.stateLabel = 'Zajmuje posterunek';
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
                setEntityTarget(u, world, guardX, guardY, 'ally', { repathInterval: 1.2 });
              }
              moveEntityAlongPath(u, world, dt, uStats.speed * 0.85, 'ally');
            } else {
              u.stateLabel = 'Warta przy bramie';
              u.vx = 0;
              u.facing = 1;
              enforceEntitySurface(u, world, 'ally');
            }
          }
        }
        continue;
      }

      // --- 4. AUTO AI CYWILÓW W CZASIE POKOJU (KOPANIE Z PRIORYTETEM RĘCZNYM, NAPRAWA, FARMA) ---
      if ((u.role === 'miner' || u.role === 'worker') && world.digOrders.size > 0) {
        let bestOrder = null;
        let bestStand = null;
        let bestScore = Infinity;

        world.digOrders.forEach((ord) => {
          // Robotnik pomaga głównie przy ręcznych zleceniach gracza; Górnik kopie wszystko (najpierw ręczne!)
          if (u.role === 'worker' && ord.auto) return;
          const stand = findAdjacentStandable(world, ord.x, ord.y, 'ally');
          if (!stand) return;
          const dist = Math.hypot(stand.x - u.x, stand.y - u.y);
          const priorityPenalty = ord.auto ? 60 : 0;
          const sc = dist + priorityPenalty;
          if (sc < bestScore) { bestScore = sc; bestOrder = ord; bestStand = stand; }
        });

        if (bestOrder && bestStand) {
          if (Math.hypot(u.x - bestStand.x, u.y - bestStand.y) <= 1.55) {
            u.vx = 0;
            u.facing = bestOrder.x >= u.x ? 1 : -1;
            u.stateLabel = bestOrder.auto ? 'Kopie rudy (auto)' : 'Kopie wyznaczony tunel';
            enforceEntitySurface(u, world, 'ally');
            const digSpeed = (u.role === 'miner' ? 1.50 : 0.78) * uStats.workMult * aura.workMult;
            bestOrder.progress += digSpeed * dt;
            if (bestOrder.progress >= 1.0) finishDigOrder(session, bestOrder, u, callbacks);
          } else {
            u.stateLabel = bestOrder.auto ? 'Schodzi do kopalni' : 'Idzie kopać tunel';
            if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
              setEntityTarget(u, world, bestStand.x, bestStand.y, 'ally', { repathInterval: 0.85 });
            }
            moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
          }
          continue;
        }
      }

      if (u.role === 'worker') {
        let damaged = null;
        let dDist = Infinity;
        world.structures.forEach((st) => {
          if (st.hp < st.maxHp && st.defId !== 'mine_shaft') {
            const d = Math.hypot(st.x - u.x, st.y - u.y);
            if (d < dDist) { dDist = d; damaged = st; }
          }
        });
        if (damaged) {
          const stand = findAdjacentStandable(world, damaged.x, damaged.y, 'ally') || { x: damaged.x - 1, y: damaged.y };
          if (Math.hypot(u.x - stand.x, u.y - stand.y) <= 1.75) {
            u.vx = 0;
            u.stateLabel = 'Naprawia mury';
            enforceEntitySurface(u, world, 'ally');
            damaged.hp = Math.min(damaged.maxHp, damaged.hp + 32 * uStats.workMult * aura.workMult * dt);
          } else {
            u.stateLabel = 'Idzie naprawiać';
            if (u.repathTimer <= 0) setEntityTarget(u, world, stand.x, stand.y, 'ally', { repathInterval: 1.0 });
            moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
          }
          continue;
        }
      }

      if (u.role === 'farmer') {
        let farm = null;
        world.structures.forEach((st) => { if (!farm && st.defId === 'farm_wheat') farm = st; });
        if (farm) {
          const fx = farm.x + (Math.floor(session.economy.progress.playTimeSec * 0.4 + u.id) % farm.w);
          const fy = farm.y;
          if (Math.hypot(u.x - fx, u.y - fy) > 0.8) {
            u.stateLabel = 'Praca na farmie';
            if (u.repathTimer <= 0) setEntityTarget(u, world, fx, fy, 'ally', { repathInterval: 1.8 });
            moveEntityAlongPath(u, world, dt, uStats.speed * 0.65, 'ally');
          } else {
            u.stateLabel = 'Zbiera plony';
            u.vx = 0;
            enforceEntitySurface(u, world, 'ally');
          }
          continue;
        }
      }

      // Jeśli górnik skończył pracę pod ziemią i nic nie ma -> wraca drabiną na górę
      if (Math.round(u.y) > world.surfaceY[gx]) {
        u.stateLabel = 'Wychodzi szybem na powierzchnię';
        if (u.repathTimer <= 0 || u.path.length === 0) {
          setEntityTarget(u, world, world.kingX + 6, world.kingGroundY - 1, 'ally', { repathInterval: 1.0 });
        }
        moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
        continue;
      }

      u.stateLabel = 'Patrol osady';
      if (u.path.length === 0 && u.repathTimer <= 0) {
        const wanderX = clamp(14 + session.rng.int(0, 14), 13, world.spawnX - 12);
        setEntityTarget(u, world, wanderX, world.surfaceY[wanderX] - 1, 'ally', { repathInterval: 3.5 });
      }
      moveEntityAlongPath(u, world, dt, uStats.speed * 0.55, 'ally');
    }
  }

  function finishDigOrder(session, order, unit, callbacks) {
    const world = session.world;
    const tid = world.getTile(order.x, order.y);
    world.digOrders.delete(`${order.x},${order.y}`);
    world.setTile(order.x, order.y, TILES.AIR);

    // Automatyczne stawianie / przedłużanie drabiny w szybie!
    maintainAutoMineShaft(world, order.x, order.y);
    revealFogCircle(world, order.x, order.y, 3.8);

    const minerBonus = unit && unit.role === 'miner' ? 1.5 : 1.0;
    let rewardTxt = '';
    if (tid === TILES.ORE_GOLD) {
      const amt = Math.round(28 * minerBonus);
      session.resources.gold += amt;
      session.economy.progress.totalCrownsEarned += amt;
      rewardTxt = `+${amt} Złota`;
    } else if (tid === TILES.ORE_IRON) {
      const amt = Math.round(12 * minerBonus);
      session.resources.iron += amt;
      rewardTxt = `+${amt} Żelaza`;
    } else if (tid === TILES.STONE) {
      const amt = Math.round(10 * minerBonus);
      session.resources.stone += amt;
      rewardTxt = `+${amt} Kamienia`;
    } else {
      const amt = Math.round(4 * minerBonus);
      session.resources.stone += amt;
    }

    if (callbacks.onDigComplete) callbacks.onDigComplete(order.x, order.y, tid, rewardTxt);
  }

  function tickEnemiesAndCombat(session, dt, callbacks) {
    const world = session.world;
    const def = session.defense;

    if (def.phase === 'prep') {
      def.prepRemainingSec -= dt;
      if (def.prepRemainingSec <= 0) startWaveNow(session, callbacks);
      return;
    }
    if (def.phase !== 'active') return;

    def.waveElapsedSec += dt;

    if (def.spawnQueue.length > 0) {
      def.spawnTimer -= dt;
      if (def.spawnTimer <= 0) {
        const next = def.spawnQueue.shift();
        def.enemies.push(spawnEnemyFromKind(session, next.kind, next.scaleHp, next.scaleDmg));
        def.spawnTimer = (next.kind === 'boss' || next.kind === 'ram' || next.kind === 'catapult' || next.kind === 'siege_tower') ? 1.9 : 0.85;
      }
    }

    // 1. Wieże łucznicze gracza
    const aura = getAuraMultiplier(session);
    world.structures.forEach((st) => {
      const bDef = BLOCK_MAP.get(st.defId);
      if (!bDef || !bDef.isTower) return;
      st.fireCooldown = Math.max(0, (st.fireCooldown || 0) - dt);
      if (st.fireCooldown > 0) return;

      const lvl = st.level || 1;
      const effRange = bDef.range + (lvl - 1) * 1.5;
      let target = null;
      let bestScore = -1e9;
      for (let i = 0; i < def.enemies.length; i++) {
        const e = def.enemies[i];
        if (!e || e.hp <= 0) continue;
        const d = Math.hypot(e.x - (st.x + st.w * 0.5), e.y - (st.y - 1.5));
        if (d < effRange) {
          const sc = -d + (e.isHealer ? 12 : 0) + (e.kind === 'sapper' ? 7 : 0);
          if (sc > bestScore) { bestScore = sc; target = e; }
        }
      }

      if (target) {
        const hasArcherNearby = session.units.some((u) => u.hp > 0 && (u.role === 'archer' || u.role === 'crossbowman') && Math.hypot(u.x - st.x, u.y - (st.y - 2)) < 3.5);
        st.fireCooldown = (hasArcherNearby ? bDef.fireInterval * 0.72 : bDef.fireInterval) / aura.workMult;
        const ox = st.x + st.w * 0.5;
        const oy = st.y - st.h + 0.8;
        const dx = target.x + 0.5 - ox;
        const dy = target.y + 0.2 - oy;
        const dist = Math.max(0.2, Math.hypot(dx, dy));
        const spd = 23;
        def.projectiles.push({
          x: ox, y: oy,
          vx: (dx / dist) * spd,
          vy: (dy / dist) * spd - 1.2,
          dmg: Math.round(bDef.damage * (1 + (lvl - 1) * 0.28) * aura.atkMult),
          color: '#fbbf24',
          kind: 'arrow',
          armorPierce: lvl >= 3,
          splashRadius: 0,
          ownerUnit: null,
          life: 2.3
        });
        if (callbacks.onShoot) callbacks.onShoot(false);
      }
    });

    // 2. Pociski gracza (strzały, bełty, wybuchowe kule armatnie Kanoniera!)
    for (let i = def.projectiles.length - 1; i >= 0; i--) {
      const p = def.projectiles[i];
      p.life -= dt;
      p.vy += (p.kind === 'cannonball' ? 8.5 : 5.0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const hitGround = isSolidTerrain(world.getTile(Math.floor(p.x), Math.floor(p.y)));
      let hitEnemy = null;
      for (let j = 0; j < def.enemies.length; j++) {
        const e = def.enemies[j];
        if (!e || e.hp <= 0) continue;
        const hitR = e.isVehicle || e.kind === 'boss' ? 1.45 : 0.95;
        if (Math.hypot(e.x + 0.5 - p.x, e.y + 0.3 - p.y) < hitR) {
          hitEnemy = e;
          break;
        }
      }

      if (p.life <= 0 || hitGround || hitEnemy) {
        if (p.kind === 'cannonball' && (hitGround || hitEnemy)) {
          const rad = p.splashRadius || 2.5;
          for (let j = 0; j < def.enemies.length; j++) {
            const e = def.enemies[j];
            if (!e || e.hp <= 0) continue;
            if (Math.hypot(e.x + 0.5 - p.x, e.y + 0.3 - p.y) <= rad) {
              const vehMult = e.isVehicle || e.kind === 'boss' ? 1.5 : 1.0;
              damageEnemy(session, e, Math.round(p.dmg * vehMult), p.ownerUnit, callbacks, { isArrow: false, armorPierce: true });
            }
          }
          if (callbacks.onCannonImpact) callbacks.onCannonImpact(p.x, p.y);
        } else if (hitEnemy) {
          damageEnemy(session, hitEnemy, p.dmg, p.ownerUnit, callbacks, { isArrow: true, armorPierce: p.armorPierce });
        }
        def.projectiles.splice(i, 1);
      }
    }

    // 3. Pociski wrogów (strzały, płonące butelki Podpalaczy, głazy Katapult!)
    const eProjs = def.enemyProjectiles || (def.enemyProjectiles = []);
    for (let i = eProjs.length - 1; i >= 0; i--) {
      const p = eProjs[i];
      p.life -= dt;
      p.vy += (p.kind === 'boulder' ? 11.5 : (p.kind === 'firebomb' ? 9.5 : 5.2)) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const gx = Math.floor(p.x);
      const gy = Math.floor(p.y);
      const hitTerrain = isSolidTerrain(world.getTile(gx, gy));
      const hitStruct = getStructureAt(world, gx, gy);
      let impacted = p.life <= 0 || hitTerrain || Boolean(hitStruct && hitStruct.defId !== 'mine_shaft');

      if (!impacted && (p.kind === 'arrow' || p.kind === 'firebomb')) {
        for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
          const u = session.units[uIdx];
          if (u && u.hp > 0 && Math.hypot(u.x + 0.5 - p.x, u.y + 0.3 - p.y) < 0.85) {
            if (p.kind === 'arrow') damageUnit(session, u, p.dmg, callbacks);
            impacted = true;
            break;
          }
        }
      }

      if (impacted) {
        if (p.kind === 'boulder' || p.kind === 'firebomb') {
          const isFire = p.kind === 'firebomb';
          const rad = isFire ? 2.0 : 2.4;
          world.structures.forEach((st) => {
            if (st.defId === 'mine_shaft') return;
            if (Math.hypot(st.x + st.w * 0.5 - p.x, st.y - p.y) <= rad) {
              const woodBonus = isFire && (st.defId === 'wall_wood' || st.defId === 'stairs_wood' || st.defId === 'house_cottage') ? 1.8 : 1.0;
              st.hp -= Math.round(p.dmg * (isFire ? 1.2 * woodBonus : 1.45));
              if (callbacks.onStructHit) callbacks.onStructHit(st, p.dmg, !isFire);
              if (st.hp <= 0) {
                unregisterStructure(world, st.uid);
                if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(st);
              }
            }
          });
          session.units.forEach((u) => {
            if (u && u.hp > 0 && Math.hypot(u.x + 0.5 - p.x, u.y + 0.5 - p.y) <= rad) {
              damageUnit(session, u, Math.round(p.dmg * (isFire ? 0.85 : 0.55)), callbacks);
            }
          });
          if (Math.abs(p.x - world.kingX) < 3.6) {
            def.throne.hp = Math.max(0, def.throne.hp - Math.round(p.dmg * 0.6));
            if (callbacks.onThroneHit) callbacks.onThroneHit(Math.round(p.dmg * 0.6));
          }
          if (callbacks.onBoulderImpact) callbacks.onBoulderImpact(p.x, p.y, isFire);
        } else if (hitStruct && hitStruct.defId !== 'mine_shaft') {
          hitStruct.hp -= Math.round(p.dmg * 0.5);
          if (hitStruct.hp <= 0) {
            unregisterStructure(world, hitStruct.uid);
            if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(hitStruct);
          }
        }
        eProjs.splice(i, 1);
      }
    }

    // 4. Ruch i specjalne zachowania 13 typów wrogów
    const throneTargetX = world.kingX + 3;
    const throneTargetY = world.kingGroundY - 1;

    for (let i = def.enemies.length - 1; i >= 0; i--) {
      const e = def.enemies[i];
      if (!e || e.hp <= 0) {
        if (session.selectedEnemyId === (e && e.id)) session.selectedEnemyId = null;
        def.enemies.splice(i, 1);
        continue;
      }

      e.atkCooldown = Math.max(0, e.atkCooldown - dt);
      e.repathTimer = Math.max(0, e.repathTimer - dt);
      e.fireAnim = Math.max(0, (e.fireAnim || 0) - dt * 1.4);

      // Szaman Wojenny okresowo leczy pobliskich wrogów!
      if (e.isHealer) {
        e.healCooldown = Math.max(0, (e.healCooldown || 0) - dt);
        if (e.healCooldown <= 0) {
          e.healCooldown = 4.2;
          let healedCount = 0;
          for (let k = 0; k < def.enemies.length; k++) {
            const o = def.enemies[k];
            if (o && o.hp > 0 && o.hp < o.maxHp && Math.hypot(o.x - e.x, o.y - e.y) <= 7.5) {
              o.hp = Math.min(o.maxHp, o.hp + 38);
              healedCount++;
            }
          }
          if (healedCount > 0 && callbacks.onShamanHeal) callbacks.onShamanHeal(e.x, e.y);
        }
      }

      // Pułapki pod stopami
      const stUnder = getStructureAt(world, Math.round(e.x), Math.round(e.y));
      if (stUnder) {
        const bDef = BLOCK_MAP.get(stUnder.defId);
        if (bDef && bDef.isSpikes) {
          const cavBonus = e.isCavalry ? 1.8 : 1.0;
          e.hp -= bDef.dps * cavBonus * dt;
          stUnder.hp -= 4 * dt;
          if (stUnder.hp <= 0) unregisterStructure(world, stUnder.uid);
          if (e.hp <= 0) { damageEnemy(session, e, 1, null, callbacks); continue; }
        } else if (bDef && bDef.isMine) {
          unregisterStructure(world, stUnder.uid);
          for (let k = 0; k < def.enemies.length; k++) {
            const other = def.enemies[k];
            if (other && other.hp > 0 && Math.hypot(other.x - stUnder.x, other.y - stUnder.y) <= bDef.blastRadius) {
              damageEnemy(session, other, bDef.blastDamage, null, callbacks, { armorPierce: true });
            }
          }
          if (callbacks.onExplosion) callbacks.onExplosion(stUnder.x, stUnder.y);
          if (e.hp <= 0) continue;
        }
      }

      // A. Katapulta — daleki ostrzał płonącymi głazami
      if (e.kind === 'catapult') {
        let catTarget = null;
        let bestDist = e.range;
        world.structures.forEach((st) => {
          if (st.defId === 'mine_shaft') return;
          const d = Math.hypot(st.x - e.x, st.y - e.y);
          if (d <= bestDist && st.x < e.x - 4) { bestDist = d; catTarget = { x: st.x + st.w * 0.5, y: st.y - st.h * 0.5 }; }
        });
        if (!catTarget && Math.abs(e.x - world.kingX) <= e.range) {
          catTarget = { x: world.kingX + 1, y: world.kingGroundY - 2 };
        }
        if (catTarget) {
          e.vx = 0;
          enforceEntitySurface(e, world, 'enemy');
          if (e.atkCooldown <= 0) {
            e.atkCooldown = 3.8;
            e.fireAnim = 1.0;
            const flightT = clamp(Math.abs(e.x - catTarget.x) / 11.5, 0.85, 1.7);
            const ox = e.x + 0.3;
            const oy = e.y - 0.8;
            eProjs.push({
              x: ox, y: oy,
              vx: (catTarget.x - ox) / flightT,
              vy: (catTarget.y - oy - 0.5 * 11.5 * flightT * flightT) / flightT,
              dmg: e.dmg, kind: 'boulder', life: flightT + 0.5
            });
            if (callbacks.onShoot) callbacks.onShoot(true);
          }
          continue;
        }
      }

      // B. Podpalacz — rzut płonącą butelką w mury lub obrońców
      if (e.kind === 'pyromancer') {
        let fireTgt = null;
        let bestD = e.range;
        world.structures.forEach((st) => {
          if (st.defId === 'mine_shaft') return;
          const d = Math.hypot(st.x - e.x, st.y - e.y);
          if (d < bestD && st.x < e.x - 2) { bestD = d; fireTgt = { x: st.x + st.w * 0.5, y: st.y - 0.5 }; }
        });
        if (!fireTgt) {
          for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
            const u = session.units[uIdx];
            if (u && u.hp > 0 && Math.hypot(u.x - e.x, u.y - e.y) < bestD) {
              bestD = Math.hypot(u.x - e.x, u.y - e.y);
              fireTgt = { x: u.x + 0.5, y: u.y };
            }
          }
        }
        if (fireTgt) {
          e.vx = 0;
          enforceEntitySurface(e, world, 'enemy');
          if (e.atkCooldown <= 0) {
            e.atkCooldown = 2.3;
            const flightT = clamp(bestD / 11.0, 0.5, 1.2);
            const ox = e.x + 0.2;
            const oy = e.y - 0.4;
            eProjs.push({
              x: ox, y: oy,
              vx: (fireTgt.x - ox) / flightT,
              vy: (fireTgt.y - oy - 0.5 * 9.5 * flightT * flightT) / flightT,
              dmg: e.dmg, kind: 'firebomb', life: flightT + 0.4
            });
            if (callbacks.onShoot) callbacks.onShoot(false);
          }
          continue;
        }
      }

      // C. Łucznik Wroga — ostrzał obrońców
      if (e.kind === 'archer_enemy') {
        let bestU = null;
        let bestUD = e.range;
        for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
          const u = session.units[uIdx];
          if (!u || u.hp <= 0) continue;
          const d = Math.hypot(u.x - e.x, u.y - e.y);
          if (d < bestUD) { bestUD = d; bestU = u; }
        }
        if (bestU) {
          e.vx = 0;
          enforceEntitySurface(e, world, 'enemy');
          if (e.atkCooldown <= 0) {
            e.atkCooldown = 1.45;
            const ox = e.x + 0.4;
            const oy = e.y + 0.1;
            const dx = bestU.x + 0.5 - ox;
            const dy = bestU.y + 0.1 - oy;
            const dist = Math.max(0.3, Math.hypot(dx, dy));
            const spd = 19;
            eProjs.push({ x: ox, y: oy, vx: (dx / dist) * spd, vy: (dy / dist) * spd - 1.1, dmg: e.dmg, kind: 'arrow', life: 2.0 });
            if (callbacks.onShoot) callbacks.onShoot(false);
          }
          continue;
        }
      }

      // D. Szaman Wojenny — trzyma dystans za sojusznikami wroga, jeśli któryś walczy z przodu
      if (e.isHealer) {
        let frontAllyX = Infinity;
        for (let k = 0; k < def.enemies.length; k++) {
          const o = def.enemies[k];
          if (o && o !== e && o.hp > 0 && !o.isHealer && o.x < frontAllyX) frontAllyX = o.x;
        }
        if (frontAllyX < Infinity && e.x <= frontAllyX + 4.5 && e.x > world.kingX + 8) {
          e.vx = 0;
          enforceEntitySurface(e, world, 'enemy');
          continue;
        }
      }

      // E. Dotarcie do Warowni Króla
      if (e.x <= world.kingX + 3.5) {
        e.vx = 0;
        enforceEntitySurface(e, world, 'enemy');
        if (e.atkCooldown <= 0) {
          e.atkCooldown = e.isVehicle ? 1.5 : 1.0;
          def.throne.hp = Math.max(0, def.throne.hp - e.dmg);
          if (callbacks.onThroneHit) callbacks.onThroneHit(e.dmg);
          if (def.throne.hp <= 0) {
            def.phase = 'defeat';
            if (callbacks.onDefeat) callbacks.onDefeat();
            return;
          }
        }
        continue;
      }

      // F. Walka wręcz z żołnierzem lub broniącym się cywilem
      let meleeTarget = null;
      for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
        const u = session.units[uIdx];
        if (!u || u.hp <= 0) continue;
        if (Math.hypot(u.x - e.x, u.y - e.y) <= 1.5) { meleeTarget = u; break; }
      }
      if (meleeTarget && !e.isVehicle) {
        e.vx = 0;
        enforceEntitySurface(e, world, 'enemy');
        if (e.atkCooldown <= 0) {
          e.atkCooldown = e.kind === 'juggernaut' ? 1.25 : 1.0;
          damageUnit(session, meleeTarget, e.dmg, callbacks);
        }
        continue;
      }

      // G. Twarda detekcja muru/bramy/wieży przed wrogiem
      const wallHit = findBlockingStructureInFrontOfEnemy(world, e.x, e.y);
      const climberCanPass = e.kind === 'climber' && e.path && e.path.length > 0 && e.path[0].y < Math.round(e.y);

      if (wallHit && !climberCanPass) {
        e.vx = 0;
        e.path = [];
        def.waveWallStallSec += dt;
        enforceEntitySurface(e, world, 'enemy');

        if (e.kind === 'siege_tower' && e.troopsInside > 0) deploySiegeTowerTroops(session, e, callbacks);

        if (e.atkCooldown <= 0) {
          e.atkCooldown = e.isVehicle ? 1.35 : 0.92;
          const rawDmg = Math.max(5, Math.round(e.dmg * e.structMult - (wallHit.def.armor || 0)));
          wallHit.st.hp -= rawDmg;
          if (callbacks.onStructHit) callbacks.onStructHit(wallHit.st, rawDmg, e.isVehicle);
          if (wallHit.st.hp <= 0) {
            unregisterStructure(world, wallHit.st.uid);
            if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(wallHit.st);
          }
        }
        continue;
      }

      // H. Marsz ścieżką A*
      if (e.repathTimer <= 0 || e.pathNavVersion !== world.navVersion || e.path.length === 0) {
        setEntityTarget(e, world, throneTargetX, throneTargetY, 'enemy', {
          repathInterval: 0.9,
          canClimbWalls: e.kind === 'climber'
        });
      }

      if (e.path.length > 0) moveEntityAlongPath(e, world, dt, e.speed, 'enemy');
      else { e.vx = 0; enforceEntitySurface(e, world, 'enemy'); }
    }

    // 5. Zwycięstwo w fali + odblokowanie nowych jednostek + adaptacja AI
    if (def.spawnQueue.length === 0 && def.enemies.length === 0) {
      updateEnemyAdaptationAfterWave(session);
      const clearedNum = def.waveNumber;
      const bonusGold = (def.isBreatherWave ? 75 : 55) + clearedNum * 28;
      session.resources.gold += bonusGold;
      session.economy.progress.wavesCleared += 1;
      session.economy.progress.totalCrownsEarned += bonusGold;
      session.guide.steps.wonWave = true;

      def.phase = 'prep';
      def.waveNumber += 1;
      def.prepRemainingSec = def.basePrepSec;
      def.delaysUsed = 0;
      def.isBreatherWave = false;
      def.enemyProjectiles = [];

      // Sprawdź czy na nowej fali odblokowała się nowa klasa żołnierza!
      const newlyUnlocked = UNITS.filter((u) => u.unlockWave === def.waveNumber).map((u) => u.name);
      if (callbacks.onWaveWon) callbacks.onWaveWon(clearedNum, bonusGold, def.aiMemory.lastAdaptationNote, newlyUnlocked);
    }
  }

  function tickSimulation(session, dt, callbacks = {}) {
    if (!session || session.defense.phase === 'defeat') return;
    session.economy.progress.playTimeSec += dt;
    session.sessionStats.xpDeltaPlaySec += dt;
    session.sessionStats.autosaveAccSec += dt;

    // Co 2.5s w czasie pokoju: jeśli są górnicy i brak ręcznych zleceń, górnicy sami planują kopanie rud
    if (session.defense.phase === 'prep') {
      session.autoMineTimer = (session.autoMineTimer || 0) + dt;
      if (session.autoMineTimer >= 2.5) {
        session.autoMineTimer = 0;
        const hasAutoMiner = session.units.some((u) => u && u.hp > 0 && u.role === 'miner' && u.orderMode === 'auto');
        if (hasAutoMiner) planAutonomousMinerDig(session);
      }
    }

    session.passiveTimer += dt;
    if (session.passiveTimer >= 1.0) {
      session.passiveTimer -= 1.0;
      recomputeRates(session);
      const r = session.ratesPerMin;
      session.resources.gold = Math.max(0, session.resources.gold + r.gold / 60);
      session.resources.wood = Math.max(0, session.resources.wood + r.wood / 60);
      session.resources.stone = Math.max(0, session.resources.stone + r.stone / 60);
      session.resources.iron = Math.max(0, session.resources.iron + r.iron / 60);
      session.resources.food = Math.max(0, session.resources.food + r.food / 60);
      if (r.gold > 0) session.economy.progress.totalCrownsEarned += r.gold / 60;

      if (session.defense.phase === 'prep' && session.resources.food >= 35) {
        const regularPop = session.units.filter((u) => u.hp > 0 && u.contractSec <= 0).length;
        if (regularPop < getBedsCapacity(session)) {
          session.settlerTimer += 1;
          if (session.settlerTimer >= 35) {
            session.settlerTimer = 0;
            const sx = session.world.kingX + 4;
            const nu = createUnit(session, 'worker', sx, session.world.surfaceY[sx] - 1);
            nu.tasks = buildUnitTaskQueue(session, nu);
            session.units.push(nu);
            if (callbacks.onToast) callbacks.onToast('Nowy osadnik dołączył do kolonii!');
          }
        }
      }

      // Odśwież listy zadań dla wszystkich żywych jednostek
      for (let i = 0; i < session.units.length; i++) {
        const u = session.units[i];
        if (u && u.hp > 0) u.tasks = buildUnitTaskQueue(session, u);
      }

      refreshFogForWorld(session.world, session.units);
    }

    tickUnits(session, dt, callbacks);
    tickEnemiesAndCombat(session, dt, callbacks);
  }

  // =========================================================================
  // 12. ZAPIS I ODCZYT (.JSON + AUTOZAPIS)
  // =========================================================================
  function serializeSession(session) {
    const w = session.world;
    return {
      signature: SAVE_SIG,
      savedAt: new Date().toISOString(),
      config: w.config,
      world: {
        width: w.width, height: w.height,
        tiles: Array.from(w.tiles),
        fog: Array.from(w.fog),
        surfaceY: Array.from(w.surfaceY),
        kingX: w.kingX, kingGroundY: w.kingGroundY,
        spawnX: w.spawnX, spawnGroundY: w.spawnGroundY,
        nextStructId: w.nextStructId,
        structures: Array.from(w.structures.values()),
        digOrders: Array.from(w.digOrders.values())
      },
      resources: session.resources,
      progress: session.economy.progress,
      defense: {
        phase: 'prep',
        waveNumber: session.defense.waveNumber,
        prepRemainingSec: Math.max(30, Math.round(session.defense.prepRemainingSec || session.defense.basePrepSec)),
        basePrepSec: Math.max(90, Number(session.defense.basePrepSec) || 105),
        delaysUsed: session.defense.delaysUsed,
        throne: session.defense.throne,
        aiMemory: session.defense.aiMemory
      },
      units: session.units.filter((u) => u.hp > 0 && u.contractSec <= 0).map((u) => ({
        id: u.id, role: u.role, name: u.name, level: u.level || 1,
        x: u.x, y: u.y, hp: u.hp, maxHp: u.maxHp, kills: u.kills || 0
      })),
      nextUnitId: session.nextUnitId,
      guide: session.guide
    };
  }

  function deserializeSession(raw) {
    if (!raw || raw.signature !== SAVE_SIG || !raw.world || !raw.config) {
      return { ok: false, reason: 'Zapis pochodzi ze starszej wersji — utwórz nową kampanię.' };
    }
    const base = createSession(raw.config);
    const w = base.world;
    w.width = raw.world.width;
    w.height = raw.world.height;
    w.tiles = new Uint8Array(raw.world.tiles);
    w.fog = new Uint8Array(raw.world.fog);
    w.surfaceY = new Int32Array(raw.world.surfaceY);
    w.kingX = raw.world.kingX;
    w.kingGroundY = raw.world.kingGroundY;
    w.spawnX = raw.world.spawnX;
    w.spawnGroundY = raw.world.spawnGroundY;
    w.nextStructId = raw.world.nextStructId || 10;
    w.structures.clear();
    w.occMap.clear();
    (raw.world.structures || []).forEach((st) => registerStructure(w, Object.assign({ level: 1 }, st)));
    w.digOrders.clear();
    (raw.world.digOrders || []).forEach((o) => w.digOrders.set(`${o.x},${o.y}`, Object.assign({ auto: false }, o)));

    base.resources = Object.assign(base.resources, raw.resources || {});
    base.economy.progress = Object.assign(base.economy.progress, raw.progress || {});
    base.defense.phase = 'prep';
    base.defense.waveNumber = Math.max(1, Number(raw.defense.waveNumber) || 1);
    base.defense.basePrepSec = Math.max(90, Number(raw.defense.basePrepSec) || 105);
    base.defense.prepRemainingSec = Math.max(30, Number(raw.defense.prepRemainingSec) || base.defense.basePrepSec);
    base.defense.delaysUsed = Number(raw.defense.delaysUsed) || 0;
    base.defense.throne = Object.assign({ hp: 1500, maxHp: 1500 }, raw.defense.throne || {});
    base.defense.aiMemory = Object.assign(base.defense.aiMemory, raw.defense.aiMemory || {});
    base.defense.enemies = [];
    base.defense.spawnQueue = [];
    base.defense.projectiles = [];
    base.defense.enemyProjectiles = [];

    base.units = (raw.units || []).map((u) => {
      const nu = Object.assign(createUnit(base, u.role, u.x, u.y), u);
      nu.tasks = buildUnitTaskQueue(base, nu);
      return nu;
    });
    base.nextUnitId = Math.max(base.nextUnitId, Number(raw.nextUnitId) || (base.units.length + 2));
    if (raw.guide) base.guide = Object.assign(base.guide, raw.guide);

    recomputeRates(base);
    refreshFogForWorld(w, base.units);
    return { ok: true, session: base };
  }

  function saveAutosave(session) {
    if (!session || session.defense.phase === 'defeat') return false;
    try {
      const payload = serializeSession(session);
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
      const stApi = eng() && eng().Storage;
      if (stApi && typeof stApi.saveSession === 'function') {
        const score = window.KoloniaDLC
          ? window.KoloniaDLC.computeKoloniaSessionMetrics(session).rawScore
          : Math.round(session.resources.gold);
        stApi.saveSession('kolonia', {
          score,
          moves: session.economy.progress.totalBlocksBuilt,
          timeSec: Math.round(session.economy.progress.playTimeSec),
          summary: `Fala ${session.defense.waveNumber} · Ludzie: ${session.units.length} · Złoto: ${Math.floor(session.resources.gold)}`,
          data: { key: AUTOSAVE_KEY, savedAt: payload.savedAt }
        });
      }
      return true;
    } catch (_e) {
      return false;
    }
  }

  function getAutosaveSummary() {
    try {
      const raw = JSON.parse(localStorage.getItem(AUTOSAVE_KEY) || 'null');
      if (!raw || raw.signature !== SAVE_SIG) return null;
      return {
        seed: raw.config.seed,
        mapSize: raw.config.mapSize || 'standard',
        presetId: raw.config.presetId,
        difficulty: raw.config.difficulty,
        wave: raw.defense.waveNumber,
        people: (raw.units || []).length,
        gold: Math.floor((raw.resources && raw.resources.gold) || 0),
        savedAt: raw.savedAt
      };
    } catch (_e) {
      return null;
    }
  }

  function loadAutosave() {
    try {
      const raw = JSON.parse(localStorage.getItem(AUTOSAVE_KEY) || 'null');
      if (!raw) return { ok: false, reason: 'Brak zapisanej kolonii.' };
      return deserializeSession(raw);
    } catch (_e) {
      return { ok: false, reason: 'Nie udało się wczytać autozapisu.' };
    }
  }

  function exportSaveFile(session) {
    try {
      const payload = serializeSession(session);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kolonia-krola-fala-${session.defense.waveNumber}-${session.world.config.seed}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      const stApi = eng() && eng().Storage;
      if (stApi && typeof stApi.recordMetaEvent === 'function') stApi.recordMetaEvent('jsonExport');
      return { ok: true, filename: a.download };
    } catch (_e) {
      return { ok: false, reason: 'Błąd eksportu pliku .json.' };
    }
  }

  window.KoloniaSilnik = Object.freeze({
    TILES,
    FOG,
    WORLD_SIZES,
    WORLD_PRESETS,
    DIFFICULTIES,
    DEFAULT_WORLD_CONFIG,
    DEFAULT_SETTINGS,
    BLOCKS,
    BLOCK_MAP,
    UNITS,
    UNIT_MAP,
    ENEMY_CATALOG,
    ENEMY_MAP,
    randomSeedText,
    loadSettings,
    saveSettings,
    createSession,
    getStructureAt,
    getBedsCapacity,
    isUnitUnlocked,
    buildUnitTaskQueue,
    getUnitEffectiveStats,
    getUnitUpgradeCost,
    upgradeUnit,
    changeUnitRole,
    issueUnitOrder,
    getStructureUpgradeCost,
    upgradeStructure,
    isDlcUnlocked,
    canPlaceStructure,
    placeStructure,
    rotateStructureAt,
    toggleGateAt,
    salvageStructureAt,
    addDigRect,
    recruitUnit,
    getRepairAllInfo,
    repairAllStructures,
    startWaveNow,
    delayWave,
    tickSimulation,
    serializeSession,
    deserializeSession,
    saveAutosave,
    getAutosaveSummary,
    loadAutosave,
    exportSaveFile
  });
})();
