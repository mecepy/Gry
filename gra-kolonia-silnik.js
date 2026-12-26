/* ==========================================================================
   MECEPY GRY — Średniowieczna Kolonia Króla: Silnik Świata, Fizyki i Zapisu
   Plik: gra-kolonia-silnik.js (Etap 2/4 — Głęboki Świat 15 Bloków + Place
   Budowy + Fix Zapisu Tuneli + SpeedJitter + Dowódca + Poz. 5/7)
   Współpracuje z:
     - gra-kolonia-grafika.js (window.KoloniaGrafika)
     - gra-kolonia-ai.js      (window.KoloniaAI)
     - gra-kolonia-dlc.js     (window.KoloniaDLC)
   Wykorzystuje GameEngine v2.0: RNG, ProcGen (Simplex Noise), Math2D, Storage.
   Eksport globalny: window.KoloniaSilnik
   ========================================================================== */
(function () {
  'use strict';

  const SAVE_SIG = 'MECEPY_KOLONIA_V6';
  const SETTINGS_KEY = 'mecepy_kolonia_settings_v2';
  const AUTOSAVE_KEY = 'mecepy_kolonia_autosave_v2';
  const MAX_MANUAL_DIG_ORDERS = 16;
  const MAX_BUILD_QUEUE = 6;
  const MAX_UNIT_LEVEL = 7;

  const TILES = Object.freeze({
    AIR:         0,
    GRASS:       1,
    DIRT:        2,
    STONE:       3,
    ORE_IRON:    4,
    ORE_GOLD:    5,
    WATER:       6,
    BEDROCK:     7,
    CLAY:        8,
    ORE_COAL:    9,
    GRANITE:     10,
    ORE_COPPER:  11,
    ORE_CRYSTAL: 12,
    MOSSY_STONE: 13,
    GRAVEL:      14
  });

  const FOG = Object.freeze({
    HIDDEN: 0, EXPLORED: 1, VISIBLE: 2
  });

  function eng() { return window.GameEngine || null; }
  function aiMod() { return window.KoloniaAI || null; }
  function gfxMod() { return window.KoloniaGrafika || null; }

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
  // 1. ROZMIARY MAP (GŁĘBSZE PODZIEMIA!), PRESETY, TRUDNOŚĆ I USTAWIENIA
  // =========================================================================
  const WORLD_SIZES = Object.freeze([
    { id: 'compact',  label: 'Kompaktowa',  desc: 'Szybkie starcia (96×60)',     width: 96,  height: 60 },
    { id: 'standard', label: 'Standardowa', desc: 'Zrównoważona mapa (140×68)',  width: 140, height: 68 },
    { id: 'large',    label: 'Ogromna',     desc: 'Rozległe królestwo (196×76)', width: 196, height: 76 },
    { id: 'royal',    label: 'Królewska',   desc: 'Wielkie oblężenia (256×84)',  width: 256, height: 84 }
  ]);

  const WORLD_PRESETS = Object.freeze([
    {
      id: 'classic_hills',
      name: 'Klasyczne Wzgórza',
      desc: 'Łagodne wzgórza, głębokie warstwy rud i jaskiń pod ziemią oraz szerokie przedpole.',
      hillAmp: 4.0,
      waterChance: 0.48,
      oreMult: 1.0,
      baseGroundRatio: 0.32
    },
    {
      id: 'high_citadel',
      name: 'Górska Twierdza',
      desc: 'Wyżej położony zamek Króla z naturalnym spadkiem terenu i głębokimi pokładami granitu.',
      hillAmp: 6.0,
      waterChance: 0.28,
      oreMult: 1.12,
      baseGroundRatio: 0.30
    },
    {
      id: 'river_valley',
      name: 'Dolina z Fosami',
      desc: 'Płaska dolina z naturalnymi rzekami, złożami gliny, żwiru i mostującymi Budowniczymi wroga.',
      hillAmp: 2.2,
      waterChance: 0.95,
      oreMult: 0.96,
      baseGroundRatio: 0.34
    },
    {
      id: 'deep_mines',
      name: 'Bogate Podziemia',
      desc: 'Ogromne głębie pełne kryształów, złota, miedzi, węgla i rozległych podziemnych jaskiń.',
      hillAmp: 3.0,
      waterChance: 0.35,
      oreMult: 1.55,
      baseGroundRatio: 0.27
    }
  ]);

  const DIFFICULTIES = Object.freeze({
    easy: {
      id: 'easy',
      label: 'Relaks (Łatwy)',
      desc: 'Więcej surowców na start, łagodniejsze fale i pełne 2:00 między atakami.',
      startRes: { gold: 320, wood: 140, stone: 155, iron: 50, food: 165 },
      enemyHpMult: 0.82,
      enemyDmgMult: 0.80,
      prepSec: 120,
      scoreMult: 0.85
    },
    normal: {
      id: 'normal',
      label: 'Standardowy',
      desc: 'Zbalansowane tempo fal (1:45 przerwy), uczciwa ekonomia i adaptacja wroga.',
      startRes: { gold: 235, wood: 100, stone: 105, iron: 30, food: 130 },
      enemyHpMult: 1.0,
      enemyDmgMult: 1.0,
      prepSec: 105,
      scoreMult: 1.0
    },
    hard: {
      id: 'hard',
      label: 'Oblężenie (Trudny)',
      desc: 'Silniejsi najeźdźcy, 1:30 na przygotowanie i wymagające oblężenia.',
      startRes: { gold: 185, wood: 80, stone: 85, iron: 22, food: 110 },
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
  // 2. KATALOG 17 KONSTRUKCJI (CZAS BUDOWY WG ROZMIARU I MATERIAŁÓW)
  // =========================================================================
  const BLOCKS = Object.freeze([
    {
      id: 'wall_wood', name: 'Palisada', cat: 'obrona', roleLabel: 'Fortyfikacja', w: 1, h: 2, hp: 220, armor: 2, maxLevel: 5,
      cost: { wood: 18 }, solidForEnemy: true, solidForAlly: true, standOnTop: true, blocksSight: true, needsIronAtHighLvl: true,
      upgradePerks: {
        2: 'Żelazne rygle (+HP, +pancerz)',
        3: 'Przednie kolce (odbija 8 obr. wręcz)',
        4: 'Kamienna podmurówka + autoregeneracja (+6 HP/s)',
        5: 'Królewska palisada (odbija 14 obr. + regen +12 HP/s)'
      },
      desc: 'Szybka bariera z zaostrzonych bali. Na wyższych poziomach zyskuje stalowe groty, kolce odbijające ciosy i kamienną podmurówkę.',
      tip: 'Ulepsz do Poz. 3+, aby raniła atakujących ją wrogów wręcz.'
    },
    {
      id: 'wall_stone', name: 'Mur kamienny', cat: 'obrona', roleLabel: 'Ciężka fortyfikacja', w: 1, h: 2, hp: 520, armor: 8, maxLevel: 5,
      cost: { stone: 24, gold: 10 }, solidForEnemy: true, solidForAlly: true, standOnTop: true, blocksSight: true, needsIronAtHighLvl: true,
      upgradePerks: {
        2: 'Wzmocniona listwa stalowa (+HP, +pancerz)',
        3: 'Kolce zewnętrzne (odbija 10 obr. atakującym)',
        4: 'Herb obronny + autoregeneracja (+7 HP/s)',
        5: 'Marmurowa Twierdza (odbija 18 obr. + regen +14 HP/s)'
      },
      desc: 'Masywny mur z ciosanego kamienia. Na Poz. 3+ odbija obrażenia kolcami, a na Poz. 4–5 sam się naprawia!',
      tip: 'Kamienny mur buduje się dłużej od palisady — kilku Robotników przyspiesza budowę.'
    },
    {
      id: 'gate_wood', name: 'Brama z kratą', cat: 'obrona', roleLabel: 'Przejście obronne', w: 1, h: 2, hp: 420, armor: 6, maxLevel: 5,
      cost: { wood: 25, iron: 6 }, solidForEnemy: true, solidForAlly: false, standOnTop: true, blocksSight: true, isGate: true, needsIronAtHighLvl: true,
      upgradePerks: {
        2: 'Stalowe okucia (+HP, +pancerz)',
        3: 'Zwornik pancerny (odbija 8 obr. wręcz)',
        4: 'Żelazna krata + autoregeneracja (+7 HP/s)',
        5: 'Złota Brama Króla (odbija 15 obr. + regen +14 HP/s)'
      },
      desc: 'Wzmocniona brama przepuszczająca Twoich ludzi i wojsko, a twardo zatrzymująca wrogów.',
      tip: 'Pozwala Rycerzom, Pikinierom i Dowódcy wybiegać w formacji przed mur i wracać po leczenie.'
    },
    {
      id: 'tower_archer', name: 'Wieża łucznicza', cat: 'obrona', roleLabel: 'Obrona dystansowa', w: 2, h: 3, hp: 460, armor: 6, maxLevel: 5,
      cost: { wood: 35, stone: 30, gold: 25 }, solidForEnemy: true, solidForAlly: false, standOnTop: true, blocksSight: true, needsIronAtHighLvl: true,
      isTower: true, range: 17.5, damage: 27, fireInterval: 1.15,
      upgradePerks: {
        2: 'Wzmocniona baszta (+28% obr., +1.5 zasięgu)',
        3: 'Ciężkie groty (przebicie pancerza wrogów)',
        4: 'Podwójne strzelnice (strzela w 2 cele naraz!)',
        5: 'Ognista Baszta (ogniste strzały obszarowe + światło!)'
      },
      desc: 'Wysoka baszta ostrzeliwująca widocznych najeźdźców. Na Poz. 4 strzela w dwa cele naraz, a na Poz. 5 miota ogniste strzały obszarowe!',
      tip: 'Duża budowla — z kilkoma Robotnikami albo Inżynierem powstanie znacznie szybciej.'
    },
    {
      id: 'spikes', name: 'Kolce obronne', cat: 'obrona', roleLabel: 'Pułapka frontowa', w: 1, h: 1, hp: 160, armor: 1, maxLevel: 5,
      cost: { wood: 12, iron: 6 }, solidForEnemy: false, solidForAlly: false, rotatable: true, isSpikes: true, dps: 22, needsIronAtHighLvl: true,
      upgradePerks: {
        2: 'Hartowane ostrza (+35% DPS)',
        3: 'Gęsty rząd stalowych pali (+75% DPS)',
        4: 'Zatrute groty (spowalniają wrogów o 45% na 3s!)',
        5: 'Ogniste zasieki (ogromny DPS + spowolnienie 50%)'
      },
      desc: 'Ostre, kute zasieki. Na Poz. 4–5 zatruwają i spowalniają wrogów, zatrzymując ich pod ostrzałem wież!',
      tip: 'Najlepiej działają bezpośrednio przed bramą i murem.'
    },
    {
      id: 'bridge_wood', name: 'Most drewniany', cat: 'przejscia', roleLabel: 'Kładka / Most', w: 1, h: 1, hp: 170, armor: 2, maxLevel: 4,
      cost: { wood: 10 }, solidForEnemy: false, solidForAlly: false, standOnTop: true, isBridge: true,
      upgradePerks: {
        2: 'Stalowe barierki (+40% HP)',
        3: 'Kamienne sklepienie (odporny na ogień + pancerz)',
        4: 'Królewski most z lampionem (oświetla teren + maks. HP)'
      },
      desc: 'Kładka stawiana w powietrzu między murami lub nad rzeką. Na Poz. 3 zamienia się w ognioodporny most kamienny, a na Poz. 4 zyskuje lampion.',
      tip: 'Postacie chodzą po wierzchu mostu, a na lądzie mogą swobodnie przechodzić pod spodem!'
    },
    {
      id: 'stairs_wood', name: 'Schody drewniane', cat: 'przejscia', roleLabel: 'Komunikacja', w: 2, h: 2, hp: 150, armor: 1, maxLevel: 4,
      cost: { wood: 14 }, solidForEnemy: false, solidForAlly: false, isStairs: true, standOnTop: true, rotatable: true,
      upgradePerks: {
        2: 'Stalowa poręcz (+40% HP)',
        3: 'Wzmocnione stopnie (+80% HP, +pancerz)',
        4: 'Złocona galeria (+120% HP, wysoka odporność)'
      },
      desc: 'Dopasowane do wysokości murów — umożliwiają strzelcom wejście na blanki i mosty. Obrót kierunku: klawisz R.',
      tip: 'Stawiaj zawsze od wewnętrznej (lewej) strony muru.'
    },
    {
      id: 'stairs_stone', name: 'Schody kamienne', cat: 'przejscia', roleLabel: 'Komunikacja ciężka', w: 2, h: 2, hp: 350, armor: 5, maxLevel: 4,
      cost: { stone: 18 }, solidForEnemy: false, solidForAlly: false, isStairs: true, standOnTop: true, rotatable: true,
      upgradePerks: {
        2: 'Barierka z kutej stali (+HP, +pancerz)',
        3: 'Złocone krawędzie (+HP, +pancerz)',
        4: 'Królewskie schody twierdzy (maks. wytrzymałość)'
      },
      desc: 'Trwałe schody z żelazną barierką odporne na ogień Podpalaczy i odłamki katapult.',
      tip: 'Idealne do wielopoziomowych platform dla Kuszników, Inżynierów i Kanonierów.'
    },
    {
      id: 'torch_post', name: 'Pochodnia', cat: 'przejscia', roleLabel: 'Oświetlenie', w: 1, h: 1, hp: 70, armor: 0, maxLevel: 1,
      cost: { wood: 6, gold: 4 }, solidForEnemy: false, solidForAlly: false, lightRadius: 7.2,
      desc: 'Żelazny koksownik rozświetlający ciemne tunele i mury. W ciemnych podziemiach górnicy stawiają je też automatycznie.',
      tip: 'Trwale rozprasza podziemną mgłę w szerokim promieniu — pomaga wypatrzeć żyły złota i kryształów.'
    },
    {
      id: 'mine_shaft', name: 'Szyb z drabiną', cat: 'przejscia', roleLabel: 'Automatyczny szyb górniczy',
      w: 1, h: 1, hp: 180, armor: 2, maxLevel: 1, autoOnly: true,
      cost: {}, solidForEnemy: false, solidForAlly: false, isLadder: true, lightRadius: 4.5,
      desc: 'Drabina kopalniana stawiana i przedłużana automatycznie przez górników wyłącznie tam, gdzie jest potrzebna do wyjścia.',
      tip: 'Górnicy automatycznie pilnują jednej czystej linii szybu bez stawiania zbędnych drabin obok siebie.'
    },
    {
      id: 'enemy_bridge', name: 'Most oblężniczy wroga', cat: 'przejscia', roleLabel: 'Konstrukcja wroga',
      w: 1, h: 1, hp: 180, armor: 1, maxLevel: 1, autoOnly: true, isEnemyStruct: true,
      cost: {}, solidForEnemy: false, solidForAlly: false, standOnTop: true, isBridge: true,
      desc: 'Tymczasowa przeprawa z ciemnych bali postawiona przez Budowniczych Wroga nad rzeką. Pozwala maszynom oblężniczym szybko przekroczyć wodę.',
      tip: 'Twoi żołnierze nie polują na ten most, ale jeśli podejdą bardzo blisko (lub wyślesz ich rozkazem „Idź tu”), rozbiją go przy okazji.'
    },
    {
      id: 'sawmill', name: 'Tartak', cat: 'kolonia', roleLabel: 'Produkcja drewna', w: 3, h: 2, hp: 260, armor: 2, maxLevel: 5,
      cost: { gold: 85 }, solidForEnemy: false, solidForAlly: false, standOnTop: true, blocksSight: true, woodPerMin: 28, needsIronAtHighLvl: true,
      upgradePerks: {
        2: 'Większy skład bali (+42 drewna/min)',
        3: 'Podwójne piły tarczowe + podmurówka (+56 drewna/min)',
        4: 'Napęd parowy z kominem (+70 drewna/min)',
        5: 'Królewska Manufaktura Drzewna (+84 drewna/min!)'
      },
      desc: 'Zmechanizowana piła i skład bali napędzający gospodarkę drzewną (+28 drewna/min bazowo, do +84/min na Poz. 5!). Kosztuje wyłącznie złoto.',
      tip: 'Bez Tartaku drewno przyrasta bardzo wolno — postaw go i ulepszaj jako priorytet.'
    },
    {
      id: 'house_cottage', name: 'Chata osadników', cat: 'kolonia', roleLabel: 'Mieszkalnictwo', w: 3, h: 2, hp: 280, armor: 2, maxLevel: 5,
      cost: { wood: 35, stone: 12 }, solidForEnemy: false, solidForAlly: false, standOnTop: true, blocksSight: true, beds: 4, lightRadius: 4.0,
      upgradePerks: {
        2: 'Większe poddasze (6 łóżek)',
        3: 'Kamienna podmurówka + kominek (8 łóżek)',
        4: 'Dwór mieszczański (10 łóżek)',
        5: 'Szlachecka Rezydencja (12 łóżek + bonus złota!)'
      },
      desc: 'Ciepła chata zapewniająca 4 łóżka (+2 na każdy kolejny poziom, aż do 12 łóżek na Poz. 5).',
      tip: 'Ulepszaj chaty, aby powiększać populację i limit armii bez zagracania przedpola.'
    },
    {
      id: 'farm_wheat', name: 'Farma zboża', cat: 'kolonia', roleLabel: 'Produkcja żywności', w: 3, h: 1, hp: 160, armor: 0, maxLevel: 5,
      cost: { wood: 25, gold: 10 }, solidForEnemy: false, solidForAlly: false, foodPerMin: 22,
      upgradePerks: {
        2: 'Żyzne bruzdy (+45% plonów)',
        3: 'Strach na wróble + gęste łany (+90% plonów)',
        4: 'Złote ziarno (+135% plonów)',
        5: 'Wiatrak zbożowy (+180% plonów!)'
      },
      desc: 'Żyzne poletko zboża karmiące kolonię. Z rolnikiem na polu plony rosną ponad dwukrotnie, a na Poz. 5 pojawia się wiatrak!',
      tip: 'Zapas żywności powyżej 35 przyciąga darmowych osadników do wolnych chat.'
    },
    {
      id: 'barracks', name: 'Koszary gwardii', cat: 'kolonia', roleLabel: 'Wsparcie wojskowe', w: 3, h: 3, hp: 560, armor: 6, maxLevel: 5,
      cost: { wood: 45, stone: 50, gold: 35 }, solidForEnemy: false, solidForAlly: false, standOnTop: true, blocksSight: true, healsAllies: true, needsIronAtHighLvl: true,
      upgradePerks: {
        2: 'Garnizon z proporcami (+21% ataku armii)',
        3: 'Lazaret polowy (+27% ataku + 1.5x szybsze leczenie)',
        4: 'Boczne wieżyczki (+33% ataku + szerszy zasięg leczenia)',
        5: 'Cytadela Gwardii (+39% ataku + 2x leczenie!)'
      },
      desc: 'Garnizon leczący rannych żołnierzy w pobliżu i podnoszący siłę ataku całej armii (+15% do +39% na Poz. 5!).',
      tip: 'Ranni obrońcy automatycznie wycofują się pod Koszary i wracają na front po wyleczeniu.'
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

  // Czas budowy (w sekundach dla 1 Robotnika Poz. 1) zależny od rozmiaru i materiałów!
  function computeBuildTimeSec(def) {
    if (!def || def.autoOnly) return 0;
    const area = Math.max(1, (def.w || 1) * (def.h || 1));
    const c = def.cost || {};
    const matSec = (c.wood || 0) * 0.08 + (c.stone || 0) * 0.16 + (c.iron || 0) * 0.25 + (c.gold || 0) * 0.05;
    return Number(clamp(1.8 + area * 1.45 + matSec, 2.5, 28.0).toFixed(1));
  }

  // =========================================================================
  // 3. KATALOG 13 JEDNOSTEK GRACZA (Z DOWÓDCĄ, FORMACJAMI I POZ. 1–7)
  // =========================================================================
  const UNITS = Object.freeze([
    {
      id: 'worker', name: 'Robotnik', group: 'civil', roleLabel: 'Cywil · Budowniczy', unlockWave: 1,
      weaponName: 'młot', hp: 105, dmg: 9, armor: 1, range: 1.5, speed: 4.5,
      cost: { gold: 25, food: 15 },
      desc: 'Wznosi place budowy (dzieli się pracą lub łączy siły z innymi przy dużych konstrukcjach!), naprawia mury, wspiera Tartak i pomaga kopać.',
      tip: 'Bez Robotników place budowy stoją w miejscu — rekrutuj ich kilku, by szybko stawiać twierdzę!'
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
      desc: 'Sam stawia drabiny i pochodnie w ciemnych tunelach, drąży głębokie warstwy w poszukiwaniu miedzi, węgla, żelaza, złota i kryształów.',
      tip: 'Twoje ręczne zaznaczenia kopania (do 16 pól naraz, odznaczanie PPM) mają dla niego najwyższy priorytet.'
    },
    {
      id: 'knight', name: 'Rycerz', group: 'army', roleLabel: 'Armia · Tarczownik frontowy', unlockWave: 1,
      weaponName: 'miecz', hp: 245, dmg: 26, armor: 6, range: 1.8, speed: 4.7, isShieldUnit: true,
      cost: { gold: 50, iron: 8, food: 20 },
      desc: 'Staje w pierwszej linii formacji z uniesioną tarczą, realnie przechwytując i blokując wrogie strzały chroniąc łuczników za sobą!',
      tip: 'W formacji trzyma przód, a gdy ktoś padnie — formacja automatycznie się domyka.'
    },
    {
      id: 'archer', name: 'Łucznik', group: 'army', roleLabel: 'Armia · Strzelec tylnej linii', unlockWave: 1,
      weaponName: 'łuk', hp: 130, dmg: 21, armor: 1, range: 13.5, speed: 4.9,
      cost: { gold: 45, wood: 15, food: 15 },
      desc: 'Zajmuje mury albo tylną linię formacji za plecami tarczowników. Wymaga czystej linii wzroku do celu.',
      tip: 'Z tyłu formacji jest chroniony przez tarcze Rycerzy i Paladynów.'
    },
    {
      id: 'pikeman', name: 'Pikinier', group: 'army', roleLabel: 'Armia · 2. linia / Anty-kawaleria (Od Fali 2)', unlockWave: 2,
      weaponName: 'pika', hp: 215, dmg: 24, armor: 4, range: 2.8, speed: 4.6, antiHeavyMult: 1.8,
      cost: { gold: 55, wood: 18, iron: 8, food: 20 },
      desc: 'Walczy tuż za tarczownikami — długa pika (2.8 pola) sięga ponad pierwszą linią i zadaje +80% obrażeń kawalerii oraz pojazdom!',
      tip: 'W razie utraty tarczowników automatycznie wysuwa się na czoło formacji.'
    },
    {
      id: 'crossbowman', name: 'Kusznik Gwardii', group: 'army', roleLabel: 'Armia · Przebicie (Od Fali 3)', unlockWave: 3,
      weaponName: 'kusza', hp: 150, dmg: 31, armor: 3, range: 15.0, speed: 4.6, armorPierce: true,
      cost: { gold: 65, wood: 20, iron: 12, food: 20 },
      desc: 'Ciężkozbrojny strzelec tylnej linii z przebiciem pancerza. Jego bełty ignorują pawęże Tarczowników i pancerz Ciężkich Młotów.',
      tip: 'Wchodzi na mury i mosty albo trzyma tylny szereg formacji.'
    },
    {
      id: 'engineer', name: 'Inżynier Oblężniczy', group: 'army', roleLabel: 'Armia · Granaty / Budowa (Od Fali 4)', unlockWave: 4,
      weaponName: 'granat prochowy', hp: 165, dmg: 32, armor: 3, range: 10.5, speed: 4.5, splashRadius: 2.3, repairMult: 2.2,
      cost: { gold: 75, iron: 14, wood: 15, food: 20 },
      desc: 'Podczas walki ciska wybuchowe granaty prochowe (+60% w maszyny), a w czasie pokoju buduje i naprawia konstrukcje 2.2x szybciej od robotnika!',
      tip: 'Nieoceniony przy wznoszeniu dużych Wież i Koszar oraz szybkiej odbudowie murów.'
    },
    {
      id: 'commander', name: 'Dowódca', group: 'army', roleLabel: 'Armia · Oficer / Aura (Od Fali 4)', unlockWave: 4,
      weaponName: 'miecz oficerski', hp: 310, dmg: 30, armor: 8, range: 2.0, speed: 4.9, commandAura: true, isShieldUnit: true,
      cost: { gold: 95, iron: 16, food: 25 },
      desc: 'Oficer w ciężkiej zbroi ze sztandarem. Maszeruje w centrum formacji, daje aurę (+22% obr., +12% ruchu, +2 panc.) i rzuca Okrzyk Bojowy!',
      tip: 'Koordynuje formację zbrojną i potrafi zastąpić poległych tarczowników na froncie.'
    },
    {
      id: 'paladin', name: 'Paladyn Królewski', group: 'army', roleLabel: 'Armia · Elitarny Tarczownik (Od Fali 5)', unlockWave: 5,
      weaponName: 'święty miecz', hp: 380, dmg: 34, armor: 10, range: 1.9, speed: 4.8, auraHeal: true, isShieldUnit: true,
      cost: { gold: 105, iron: 20, food: 30 },
      desc: 'Elitarny czempion pierwszej linii. Blokuje wrogie strzały tarczą, wytrzymuje najcięższe ciosy i pasywnie leczy sojuszników obok!',
      tip: 'Razem z Rycerzami i Dowódcą tworzy szczelną ścianę tarcz.'
    },
    {
      id: 'cannoneer', name: 'Kanonier', group: 'army', roleLabel: 'Armia · Artyleria (Od Fali 6)', unlockWave: 6,
      weaponName: 'kolubryna', hp: 160, dmg: 44, armor: 2, range: 16.5, speed: 4.2, splashRadius: 2.6,
      cost: { gold: 115, iron: 24, wood: 15, food: 25 },
      desc: 'Strzela wybuchowymi kulami armatnimi o obrażeniach obszarowych oraz +50% obrażeń pojazdom oblężniczym i Bossom!',
      tip: 'W formacji trzyma najbezpieczniejszą tylną linię.'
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
      desc: 'Elitarny strzelec najemny z przebiciem pancerza na 60s. Zdejmuje Szamanów, Budowniczych i Wodza z daleka.',
      tip: 'Dostępny awaryjnie w trakcie każdego oblężenia.'
    }
  ]);

  const UNIT_MAP = new Map(UNITS.map((u) => [u.id, u]));

  const UNIT_NAMES = Object.freeze([
    'Marek', 'Janek', 'Bolesław', 'Wacław', 'Dobromir', 'Zawisza', 'Mieszko', 'Kazimierz',
    'Wojciech', 'Stanisław', 'Leszek', 'Gniewko', 'Bogdan', 'Siemowit', 'Radek', 'Tomek'
  ]);

  // =========================================================================
  // 4. KATALOG 15 TYPÓW WROGÓW I POJAZDÓW
  // =========================================================================
  const ENEMY_CATALOG = Object.freeze([
    {
      id: 'raider', name: 'Rozbójnik', categoryLabel: 'Lekka piechota',
      hp: 90, dmg: 14, armor: 1, arrowResist: 0, speed: 3.4, range: 1.4, structMult: 1.1, reward: 12,
      isVehicle: false, minWave: 1,
      desc: 'Szybki najeźdźca uzbrojony w miecz. W głównej fali posuwa się w osłonie maszyn oblężniczych.',
      roleTip: 'Szturm frontalny i osłona Budowniczych oraz Taranów.',
      counterTip: 'Łatwy cel dla Łuczników, Wież i Kolców przed murem.'
    },
    {
      id: 'enemy_builder', name: 'Budowniczy Wroga', categoryLabel: 'Saper mostowy',
      hp: 135, dmg: 10, armor: 3, arrowResist: 0.15, speed: 3.4, range: 1.4, structMult: 0.9, reward: 28,
      isVehicle: false, isBridgeBuilder: true, minWave: 2,
      desc: 'Idzie w awangardzie przed maszynami oblężniczymi. Zatrzymuje się na brzegu rzeki i klocek po klocku buduje trwały most dla całej armii wroga!',
      roleTip: 'Mostuje naturalne rzeki, aby Tarany, Katapulty i piechota przeszły suchą stopą.',
      counterTip: 'Zdejmij go z dystansu albo wypadem Rycerzy zanim ukończy przeprawę nad rzeką!'
    },
    {
      id: 'shieldbearer', name: 'Tarczownik', categoryLabel: 'Ciężka piechota',
      hp: 175, dmg: 13, armor: 7, arrowResist: 0.58, speed: 2.5, range: 1.4, structMult: 1.0, reward: 20,
      isVehicle: false, minWave: 2,
      desc: 'Zbrojny w wielką stalową pawęż, która odbija aż 58% obrażeń od zwykłych strzał.',
      roleTip: 'Osłania Budowniczych i natarcie przed ostrzałem z wież.',
      counterTip: 'Kusznik Gwardii (przebicie), Inżynier, Kanonier albo Rycerze wręcz.'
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
      desc: 'Szuka czystej linii wzroku i prowadzi ogień do Twoich obrońców stojących na murach oraz przed bramą.',
      roleTip: 'Osłabia garnizon i osłania pojazdy przed piechotą.',
      counterTip: 'Tarczownicy (Rycerze/Paladyni) z przodu formacji przechwytują jego strzały!'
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
      desc: 'Błyskawiczny jeździec na wielkim wilku. Jako jedyny wyrywa do przodu na szybki rajd przed główną falą.',
      roleTip: 'Błyskawiczne rajdy i wyłapywanie wysuniętych żołnierzy.',
      counterTip: 'Pikinier (bonus +80% przeciw kawalerii!) oraz Kolce przed bramą.'
    },
    {
      id: 'ram', name: 'Taran Oblężniczy', categoryLabel: 'Pojazd oblężniczy',
      hp: 430, dmg: 46, armor: 9, arrowResist: 0.50, speed: 2.1, range: 1.7, structMult: 3.6, reward: 55,
      isVehicle: true, minWave: 3,
      desc: 'Jedzie na czele głównego natarcia jako taran i osłona dla piechoty! Zadaszenie odbija połowę strzał, a uderzenia kruszą kamienne mury.',
      roleTip: 'Prowadzi natarcie, przyjmuje ogień i rozbija bramy oraz mury.',
      counterTip: 'Pikinierzy, Inżynierowie, Kanonierzy albo Berserker rozkazem „Idź tu”.'
    },
    {
      id: 'heavy_crossbow', name: 'Ciężki Kusznik Wroga', categoryLabel: 'Strzelec przeciwpancerny',
      hp: 115, dmg: 22, armor: 3, arrowResist: 0.1, speed: 2.8, range: 13.0, structMult: 0.7, reward: 26,
      isVehicle: false, armorPierce: true, minWave: 4,
      desc: 'Elitarny kusznik maszerujący za Taranami. Jego ciężkie bełty przebijają aż 60% pancerza Twoich Rycerzy i Paladynów!',
      roleTip: 'Eliminuje ciężko opancerzonych obrońców przy bramie.',
      counterTip: 'Kusznicy na murach, Kanonierzy oraz granaty Inżyniera.'
    },
    {
      id: 'pyromancer', name: 'Podpalacz', categoryLabel: 'Miotacz ognia',
      hp: 96, dmg: 19, armor: 1, arrowResist: 0, speed: 3.1, range: 9.5, structMult: 2.0, reward: 26,
      isVehicle: false, minWave: 4,
      desc: 'Rzuca płonące butelki z oliwą o obrażeniach obszarowych — błyskawicznie pali drewniane palisady, tartaki, mosty i stłoczoną piechotę!',
      roleTip: 'Niszczy drewniane umocnienia i rani grupy obrońców ogniem.',
      counterTip: 'Zastąp palisady kamiennymi murami i zdejmuj Podpalaczy Kusznikami z dystansu.'
    },
    {
      id: 'catapult', name: 'Katapulta (Onager)', categoryLabel: 'Pojazd artyleryjski',
      hp: 265, dmg: 46, armor: 4, arrowResist: 0.25, speed: 1.7, range: 18.0, structMult: 2.2, reward: 65,
      isVehicle: true, minWave: 4,
      desc: 'Machina oblężnicza miotająca wysokim łukiem ponad murami płonące głazy o obrażeniach obszarowych w Twoje wieże i mury.',
      roleTip: 'Zatrzymuje się daleko na przedpolu i prowadzi ciągły ostrzał artyleryjski.',
      counterTip: 'Nie umie walczyć wręcz — wyślij przez bramę Rycerzy, Pikinierów lub Berserkera!'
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
      hp: 580, dmg: 26, armor: 10, arrowResist: 0.62, speed: 1.65, range: 1.8, structMult: 1.8, reward: 85,
      isVehicle: true, minWave: 5, carriesTroops: 3,
      desc: 'Gigantyczna, okuta żelazem wieża na kołach jadąca w szpicy fali. Gdy dojedzie pod mur lub padnie, wysadza 3 szturmowców!',
      roleTip: 'Osłania natarcie i przewozi szturmowców pod sam mur przez grad strzał.',
      counterTip: 'Kanonierzy (+50% w pojazdy), Inżynierowie, Pikinierzy i Kusznicy.'
    },
    {
      id: 'juggernaut', name: 'Ciężki Młot', categoryLabel: 'Opancerzony kolos',
      hp: 340, dmg: 32, armor: 11, arrowResist: 0.52, speed: 2.0, range: 1.7, structMult: 2.1, reward: 48,
      isVehicle: false, minWave: 6,
      desc: 'Wielki wojownik w czarnej zbroi płytowej z dwuręcznym młotem. Ogromny pancerz tłumi zwykłe strzały i ciosy.',
      roleTip: 'Kruszy bramy, mury i pierwszą linię Twoich żołnierzy.',
      counterTip: 'Kusznicy Gwardii (przebicie pancerza), Inżynierowie, Kanonierzy i Paladyni.'
    },
    {
      id: 'boss', name: 'Wódz Oblężenia', categoryLabel: 'BOSS',
      hp: 780, dmg: 42, armor: 8, arrowResist: 0.28, speed: 2.5, range: 1.9, structMult: 2.3, reward: 130,
      isVehicle: false, minWave: 5,
      desc: 'Potężny wódz najeźdźców w rogatym hełmie. Dzierży ogromny topór kruszący tarcze i kamienne mury.',
      roleTip: 'Pojawia się co 5 fal i prowadzi główne uderzenie na Tron Króla.',
      counterTip: 'Dowódca + Paladyni + Kanonierzy + ulepszone Wieże Poz. 4-5!'
    }
  ]);

  const ENEMY_MAP = new Map(ENEMY_CATALOG.map((e) => [e.id, e]));

  // =========================================================================
  // 5. ULEPSZONY GENERATOR GŁĘBOKIEGO ŚWIATA 2D (15 BLOKÓW + JASKINIE)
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
    const baseY = clamp(Math.round(height * preset.baseGroundRatio), 14, 24);

    for (let x = 0; x < width; x++) {
      let y = baseY;
      if (x <= 32) y = baseY;
      else if (x >= width - 16) y = baseY + (preset.id === 'high_citadel' ? 3 : 0);
      else {
        const n = noise.fbm(x * 0.055, 1.4, { octaves: 3 });
        const slope = preset.id === 'high_citadel' ? ((x - 32) / Math.max(1, width - 48)) * 3.5 : 0;
        y = Math.round(baseY + (n - 0.5) * 2 * preset.hillAmp + slope);
      }
      surfaceY[x] = clamp(y, 12, Math.min(28, height - 32));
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

          const bankY = clamp(Math.max(surfaceY[leftX - 1], surfaceY[rightX + 1]), 12, height - 30);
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

    // Warstwowe generowanie 15 naturalnych bloków (gleba, glina, żwir, węgiel, miedź, żelazo, złoto, granit, kryształy)
    const oreBonus = (preset.oreMult - 1) * 0.11;
    for (let x = 0; x < width; x++) {
      const sy = surfaceY[x];
      const dirtDepth = 3 + Math.round(noise.fbm(x * 0.11, 2.3, { octaves: 2 }) * 2.2);
      const graniteStart = 22 + Math.round(noise.fbm(x * 0.08 + 5.1, 7.2, { octaves: 2 }) * 6);

      for (let y = 0; y < height; y++) {
        const idx = y * width + x;
        if (y < sy) {
          tiles[idx] = TILES.AIR;
        } else if (y === sy) {
          tiles[idx] = TILES.GRASS;
        } else if (y >= height - 2) {
          tiles[idx] = TILES.BEDROCK;
        } else {
          const depth = y - sy;
          if (depth <= dirtDepth) {
            const nClay = noise.fbm(x * 0.16 + 3.2, y * 0.16 + 9.4, { octaves: 2 });
            const nGrav = noise.fbm(x * 0.18 + 21.1, y * 0.18 + 1.9, { octaves: 2 });
            if (depth >= 2 && nClay > 0.67) tiles[idx] = TILES.CLAY;
            else if (depth >= 2 && nGrav > 0.70) tiles[idx] = TILES.GRAVEL;
            else tiles[idx] = TILES.DIRT;
          } else {
            const vCoal    = noise.fbm(x * 0.18 + 6.4,  y * 0.18 + 14.2, { octaves: 2 });
            const vCopper  = noise.fbm(x * 0.19 + 29.8, y * 0.19 + 8.7,  { octaves: 2 });
            const vIron    = noise.fbm(x * 0.19 + 11.2, y * 0.19 + 3.1,  { octaves: 2 });
            const vGold    = noise.fbm(x * 0.21 + 41.7, y * 0.21 + 19.3, { octaves: 2 });
            const vCrystal = noise.fbm(x * 0.23 + 63.1, y * 0.23 + 31.5, { octaves: 2 });
            const vMoss    = noise.fbm(x * 0.15 + 52.3, y * 0.15 + 12.6, { octaves: 2 });
            const vGrav    = noise.fbm(x * 0.17 + 88.2, y * 0.17 + 4.4,  { octaves: 2 });
            const vGranite = noise.fbm(x * 0.10 + 17.5, y * 0.10 + 44.1, { octaves: 2 });

            const isDeepGranite = depth >= graniteStart || (depth >= 16 && vGranite > 0.66);

            if (depth >= 26 && vCrystal > clamp(0.76 - oreBonus, 0.64, 0.80)) {
              tiles[idx] = TILES.ORE_CRYSTAL;
            } else if (depth >= 12 && vGold > clamp(0.74 - oreBonus, 0.60, 0.78)) {
              tiles[idx] = TILES.ORE_GOLD;
            } else if (depth >= 6 && vIron > clamp(0.68 - oreBonus, 0.55, 0.73)) {
              tiles[idx] = TILES.ORE_IRON;
            } else if (depth >= 5 && depth <= 26 && vCopper > clamp(0.69 - oreBonus, 0.56, 0.74)) {
              tiles[idx] = TILES.ORE_COPPER;
            } else if (depth >= 4 && depth <= 22 && vCoal > clamp(0.66 - oreBonus, 0.54, 0.72)) {
              tiles[idx] = TILES.ORE_COAL;
            } else if (depth <= 10 && vGrav > 0.74) {
              tiles[idx] = TILES.GRAVEL;
            } else if (!isDeepGranite && depth <= 14 && vMoss > 0.72) {
              tiles[idx] = TILES.MOSSY_STONE;
            } else {
              tiles[idx] = isDeepGranite ? TILES.GRANITE : TILES.STONE;
            }
          }
        }
      }
    }

    // Naturalne podziemne jaskinie z zamszonym kamieniem na ścianach (głębokość >= 11, bezpiecznie od powierzchni i wody)
    const caveThresh = preset.id === 'deep_mines' ? 0.73 : 0.77;
    for (let x = 15; x < width - 12; x++) {
      const sy = surfaceY[x];
      for (let y = sy + 11; y < height - 5; y++) {
        const cv = noise.fbm(x * 0.12 + 73.1, y * 0.12 + 19.7, { octaves: 2 });
        if (cv > caveThresh) {
          tiles[y * width + x] = TILES.AIR;
        }
      }
    }
    // Obramuj wygenerowane jaskinie zamszonym kamieniem dla klimatu
    for (let x = 15; x < width - 12; x++) {
      const sy = surfaceY[x];
      for (let y = sy + 10; y < height - 4; y++) {
        const idx = y * width + x;
        if (tiles[idx] !== TILES.STONE) continue;
        if (
          tiles[(y - 1) * width + x] === TILES.AIR ||
          tiles[(y + 1) * width + x] === TILES.AIR ||
          tiles[y * width + (x - 1)] === TILES.AIR ||
          tiles[y * width + (x + 1)] === TILES.AIR
        ) {
          if (rng.chance(0.45)) tiles[idx] = TILES.MOSSY_STONE;
        }
      }
    }

    // Rzeki i fosy z brzegami z gliny/żwiru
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
        tiles[floorY * width + wx] = distFromEdge === 0 ? TILES.CLAY : TILES.GRAVEL;
        surfaceY[wx] = b.bankY;
      }
      for (let d = 0; d <= 3; d++) {
        const wy = b.bankY + d;
        if (wy >= height - 2) continue;
        const leftIdx = wy * width + (b.leftX - 1);
        const rightIdx = wy * width + (b.rightX + 1);
        if (!isSolidTerrain(tiles[leftIdx])) tiles[leftIdx] = d === 0 ? TILES.GRASS : TILES.CLAY;
        if (!isSolidTerrain(tiles[rightIdx])) tiles[rightIdx] = d === 0 ? TILES.GRASS : TILES.CLAY;
      }
    }

    for (let y = 1; y < height - 2; y++) {
      for (let x = 1; x < width - 1; x++) {
        if (tiles[y * width + x] !== TILES.WATER) continue;
        if (tiles[y * width + (x - 1)] === TILES.AIR) tiles[y * width + (x - 1)] = tiles[(y - 1) * width + (x - 1)] === TILES.AIR ? TILES.GRASS : TILES.CLAY;
        if (tiles[y * width + (x + 1)] === TILES.AIR) tiles[y * width + (x + 1)] = tiles[(y - 1) * width + (x + 1)] === TILES.AIR ? TILES.GRASS : TILES.CLAY;
        if (tiles[(y + 1) * width + x] === TILES.AIR) tiles[(y + 1) * width + x] = TILES.GRAVEL;
      }
    }

    for (let x = 0; x < width; x++) {
      const sy = surfaceY[x];
      for (let y = 0; y < height; y++) {
        const idx = y * width + x;
        fog[idx] = (!cfg.undergroundFog || y <= sy + 2) ? FOG.VISIBLE : FOG.HIDDEN;
      }
    }

    // FIX ZAPISU TUNELI: metody ZAWSZE czytają world.tiles / world.fog / world.width / world.height!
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

      inBounds(x, y) {
        return x >= 0 && x < world.width && y >= 0 && y < world.height;
      },
      getTile(x, y) {
        return (x >= 0 && x < world.width && y >= 0 && y < world.height)
          ? world.tiles[y * world.width + x]
          : TILES.BEDROCK;
      },
      setTile(x, y, val) {
        if (x < 0 || x >= world.width || y < 0 || y >= world.height) return;
        world.tiles[y * world.width + x] = val;
        world.navVersion += 1;
      },
      getFog(x, y) {
        return (x >= 0 && x < world.width && y >= 0 && y < world.height)
          ? world.fog[y * world.width + x]
          : FOG.HIDDEN;
      },
      setFog(x, y, val) {
        if (x < 0 || x >= world.width || y < 0 || y >= world.height) return;
        const i = y * world.width + x;
        if (val > world.fog[i]) world.fog[i] = val;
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

  function getActiveBuildSiteCount(session) {
    let count = 0;
    session.world.structures.forEach((st) => {
      if (st.underConstruction) count++;
    });
    return count;
  }

  function completeConstructionSite(session, st, callbacks = {}) {
    if (!st || !st.underConstruction) return false;
    const def = BLOCK_MAP.get(st.defId);
    st.underConstruction = false;
    st.buildProgress = 1;
    st.activeBuilders = 0;
    st.hp = st.maxHp;
    session.world.navVersion += 1;
    session.economy.progress.totalBlocksBuilt += 1;
    session.guide.steps.builtBlock = true;
    recomputeRates(session);
    refreshFogForWorld(session.world, session.units);
    if (callbacks.onBuildComplete) callbacks.onBuildComplete(st, def);
    return true;
  }

  function placeEnemyBridgeAt(world, gx, gy) {
    if (!world.inBounds(gx, gy)) return null;
    if (getStructureAt(world, gx, gy)) return getStructureAt(world, gx, gy);
    const def = BLOCK_MAP.get('enemy_bridge');
    if (!def) return null;
    const st = {
      uid: `st_${world.nextStructId++}`,
      defId: 'enemy_bridge',
      level: 1,
      x: gx, y: gy, w: 1, h: 1,
      dir: 1, isOpen: false,
      underConstruction: false,
      buildProgress: 1,
      buildTimeTotal: 0,
      activeBuilders: 0,
      hp: def.hp, maxHp: def.hp,
      fireCooldown: 0
    };
    registerStructure(world, st);
    return st;
  }

  // =========================================================================
  // 6. OPTYMALNE DRABINY GÓRNICZE + AUTO-POCHODNIE W CIEMNYCH TUNELACH
  // =========================================================================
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
      underConstruction: false,
      buildProgress: 1,
      buildTimeTotal: 0,
      activeBuilders: 0,
      hp: def.hp, maxHp: def.hp,
      fireCooldown: 0
    };
    registerStructure(world, st);
    return st;
  }

  function hasAnyShaftWithin(world, gx, gy, radX, radY) {
    for (let dy = -radY; dy <= radY; dy++) {
      for (let dx = -radX; dx <= radX; dx++) {
        if (dx === 0 && dy === 0) continue;
        const st = getStructureAt(world, gx + dx, gy + dy);
        if (st && st.defId === 'mine_shaft') return true;
      }
    }
    return false;
  }

  function canReachShaftOrSurface(world, gx, gy) {
    const queue = [{ x: gx, y: gy }];
    const visited = new Set([`${gx},${gy}`]);
    let steps = 0;

    while (queue.length > 0 && steps < 55) {
      const cur = queue.shift();
      steps++;

      if (cur.y < world.surfaceY[cur.x]) return true;
      const stHere = getStructureAt(world, cur.x, cur.y);
      if (stHere && stHere.defId === 'mine_shaft') return true;

      for (let dir = -1; dir <= 1; dir += 2) {
        const nx = cur.x + dir;
        if (!world.inBounds(nx, cur.y)) continue;

        const ys = [cur.y, cur.y - 1, cur.y + 1];
        for (let k = 0; k < ys.length; k++) {
          const ny = ys[k];
          if (!world.inBounds(nx, ny)) continue;
          const key = `${nx},${ny}`;
          if (visited.has(key)) continue;
          if (ny === cur.y - 1 && isSolidTerrain(world.getTile(cur.x, cur.y - 1))) continue;
          if (isStandable(world, nx, ny, 'ally')) {
            visited.add(key);
            queue.push({ x: nx, y: ny });
          }
        }
      }
    }
    return false;
  }

  function maintainAutoMineShaft(world, gx, gy) {
    if (gy < world.surfaceY[gx]) return;

    const aboveSt = getStructureAt(world, gx, gy - 1);
    const belowSt = getStructureAt(world, gx, gy + 1);
    const isUnderShaft = Boolean(aboveSt && aboveSt.defId === 'mine_shaft');
    const isAboveShaft = Boolean(belowSt && belowSt.defId === 'mine_shaft');

    if (isUnderShaft || isAboveShaft) {
      ensureAutoLadderAt(world, gx, gy);
      let ny = gy + 1;
      while (ny < world.height - 2 && world.getTile(gx, ny) === TILES.AIR && !getStructureAt(world, gx, ny)) {
        if (hasAnyShaftWithin(world, gx, ny, 1, 0)) break;
        ensureAutoLadderAt(world, gx, ny);
        ny++;
      }
      return;
    }

    if (gy === world.surfaceY[gx]) {
      const hasVerticalIntent = world.digOrders.has(`${gx},${gy + 1}`) || world.getTile(gx, gy + 1) === TILES.AIR;
      if (!hasAnyShaftWithin(world, gx, gy, 6, 2) && (hasVerticalIntent || !canReachShaftOrSurface(world, gx, gy))) {
        ensureAutoLadderAt(world, gx, gy);
      }
      return;
    }

    if (hasAnyShaftWithin(world, gx, gy, 4, 1)) return;
    if (canReachShaftOrSurface(world, gx, gy)) return;

    let cy = gy;
    while (cy >= world.surfaceY[gx] && world.getTile(gx, cy) === TILES.AIR) {
      if (hasAnyShaftWithin(world, gx, cy, 1, 0)) break;
      ensureAutoLadderAt(world, gx, cy);
      cy--;
    }
  }

  function maybePlaceAutoTorch(world, gx, gy) {
    if (!world.inBounds(gx, gy)) return null;
    if (gy < world.surfaceY[gx] + 2) return null;
    if (world.getTile(gx, gy) !== TILES.AIR) return null;
    if (!isSolidTerrain(world.getTile(gx, gy + 1))) return null;
    if (getStructureAt(world, gx, gy)) return null;

    let nearTorch = false;
    world.structures.forEach((st) => {
      if (st.defId === 'torch_post' && !st.underConstruction && Math.hypot(st.x - gx, st.y - gy) <= 6.5) nearTorch = true;
    });
    if (nearTorch) return null;

    const def = BLOCK_MAP.get('torch_post');
    if (!def) return null;
    const st = {
      uid: `st_${world.nextStructId++}`,
      defId: 'torch_post',
      level: 1,
      x: gx, y: gy, w: 1, h: 1,
      dir: 1, isOpen: false,
      autoPlaced: true,
      underConstruction: false,
      buildProgress: 1,
      buildTimeTotal: 0,
      activeBuilders: 0,
      hp: def.hp, maxHp: def.hp,
      fireCooldown: 0
    };
    registerStructure(world, st);
    revealFogCircle(world, gx, gy, def.lightRadius || 7.2);
    return st;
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
      if (st.underConstruction) return;
      const def = BLOCK_MAP.get(st.defId);
      let lr = (def && def.lightRadius) || 0;
      if (st.defId === 'bridge_wood' && (st.level || 1) >= 4) lr = Math.max(lr, 4.5);
      if (st.defId === 'tower_archer' && (st.level || 1) >= 5) lr = Math.max(lr, 6.5);
      if (lr > 0) {
        revealFogCircle(world, st.x + st.w * 0.5, st.y - st.h * 0.5 + 0.5, lr);
      }
    });
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u || u.hp <= 0) continue;
      const gx = Math.round(u.x);
      const gy = Math.round(u.y);
      if (!isSolidTerrain(world.getTile(gx, gy))) {
        revealFogCircle(world, gx, gy, u.role === 'miner' ? 5.2 : 3.2);
      }
    }
  }

  // =========================================================================
  // 7. FIZYKA GRAWITACJI (IGNORUJE PLACE BUDOWY!), LOS I A*
  // =========================================================================
  function getActiveStructureAt(world, gx, gy) {
    const st = getStructureAt(world, gx, gy);
    return (st && !st.underConstruction) ? st : null;
  }

  function isCellBlockedFor(world, gx, gy, faction) {
    if (!world.inBounds(gx, gy)) return true;
    const tid = world.getTile(gx, gy);
    if (isSolidTerrain(tid)) return true;

    const st = getActiveStructureAt(world, gx, gy);
    const def = st ? BLOCK_MAP.get(st.defId) : null;

    if (tid === TILES.WATER) {
      if (def && def.isBridge) return true;
      if (!isWaterSurface(world, gx, gy)) return true;
    }

    if (!st || !def) return false;
    if (faction === 'ally') {
      if (def.isGate) return false;
      return Boolean(def.solidForAlly);
    }
    if (def.isGate && st.isOpen) return false;
    return Boolean(def.solidForEnemy);
  }

  function hasClimbableAt(world, gx, gy) {
    const st = getActiveStructureAt(world, gx, gy);
    if (!st) return false;
    const def = BLOCK_MAP.get(st.defId);
    return Boolean(def && (def.isStairs || def.isLadder));
  }

  function hasSolidSupportBelow(world, gx, gy) {
    if (!world.inBounds(gx, gy + 1)) return true;
    if (isSolidTerrain(world.getTile(gx, gy + 1))) return true;

    const st = getActiveStructureAt(world, gx, gy + 1);
    if (st) {
      const def = BLOCK_MAP.get(st.defId);
      if (!def) return false;
      if (def.isLadder || def.isStairs) return true;
      if (def.standOnTop) {
        const roofRow = st.y - st.h + 1;
        if (gy + 1 === roofRow) return true;
      }
    }
    return false;
  }

  function isStandable(world, gx, gy, faction) {
    if (isCellBlockedFor(world, gx, gy, faction)) return false;
    if (isWaterSurface(world, gx, gy)) return true;
    if (hasClimbableAt(world, gx, gy)) return true;
    return hasSolidSupportBelow(world, gx, gy);
  }

  function findGroundBelow(world, gx, startY, faction, maxDrop = 6) {
    for (let dy = 0; dy <= maxDrop; dy++) {
      const ny = startY + dy;
      if (isCellBlockedFor(world, gx, ny, faction)) return null;
      if (isStandable(world, gx, ny, faction)) return ny;
    }
    return null;
  }

  function hasLineOfSight(world, x1, y1, x2, y2, opts = {}) {
    const sx = x1 + 0.5;
    const sy = y1 + (opts.startYOffset !== undefined ? opts.startYOffset : 0.28);
    const ex = x2 + 0.5;
    const ey = y2 + (opts.endYOffset !== undefined ? opts.endYOffset : 0.35);

    const dx = ex - sx;
    const dy = ey - sy;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.8) return true;

    const startCellX = Math.floor(sx);
    const startCellY = Math.floor(sy);
    const endCellX = Math.floor(ex);
    const endCellY = Math.floor(ey);

    const steps = Math.max(4, Math.ceil(dist * 4));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const rx = sx + dx * t;
      const ry = sy + dy * t;
      const cx = Math.floor(rx);
      const cy = Math.floor(ry);

      if ((cx === startCellX && cy === startCellY) || (cx === endCellX && cy === endCellY)) continue;
      if (!world.inBounds(cx, cy)) return false;
      if (isSolidTerrain(world.getTile(cx, cy))) return false;

      const st = getActiveStructureAt(world, cx, cy);
      if (st) {
        const def = BLOCK_MAP.get(st.defId);
        if (def && def.blocksSight) {
          if (def.isGate && st.isOpen) continue;
          const shooterOnThisRoof = (
            startCellX >= st.x &&
            startCellX < st.x + st.w &&
            startCellY === st.y - st.h
          );
          if (shooterOnThisRoof) continue;
          return false;
        }
      }
    }
    return true;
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
    const maxNodes = opts.maxNodes || 1050;
    const W = world.width;
    const H = world.height;

    const startX = clamp(Math.round(sx), 0, W - 1);
    let startY = clamp(Math.round(sy), 0, H - 1);
    const goalX = clamp(Math.round(gx), 0, W - 1);
    const goalY = clamp(Math.round(gy), 0, H - 1);

    if (!isStandable(world, startX, startY, faction)) {
      const snapped = findGroundBelow(world, startX, startY, faction, 8);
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
      const stCur = getActiveStructureAt(world, cur.x, cur.y);
      const onLadder = Boolean(stCur && BLOCK_MAP.get(stCur.defId) && BLOCK_MAP.get(stCur.defId).isLadder);

      for (let dir = -1; dir <= 1; dir += 2) {
        const nx = cur.x + dir;
        if (nx < 0 || nx >= W) continue;

        const waterPenalty = world.getTile(nx, cur.y) === TILES.WATER ? 2.1 : 0;

        if (isStandable(world, nx, cur.y, faction)) {
          pushNeighbor(cur.id, curG, nx, cur.y, 1.0 + waterPenalty);
        } else if (!isCellBlockedFor(world, nx, cur.y, faction)) {
          const dropY = findGroundBelow(world, nx, cur.y + 1, faction, 4);
          if (dropY !== null) {
            const dropWaterPen = world.getTile(nx, dropY) === TILES.WATER ? 1.8 : 0;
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
        if (!isCellBlockedFor(world, cur.x, cur.y - 1, faction) && (onLadder || hasClimbableAt(world, cur.x, cur.y - 1) || hasSolidSupportBelow(world, cur.x, cur.y - 1))) {
          pushNeighbor(cur.id, curG, cur.x, cur.y - 1, 1.04);
        }
        if (!isCellBlockedFor(world, cur.x, cur.y + 1, faction) && (onLadder || hasClimbableAt(world, cur.x, cur.y + 1) || isStandable(world, cur.x, cur.y + 1, faction))) {
          pushNeighbor(cur.id, curG, cur.x, cur.y + 1, 1.02);
        }
      } else {
        const belowSt = getActiveStructureAt(world, cur.x, cur.y + 1);
        const belowDef = belowSt ? BLOCK_MAP.get(belowSt.defId) : null;
        if (belowDef && (belowDef.isLadder || belowDef.isStairs)) {
          pushNeighbor(cur.id, curG, cur.x, cur.y + 1, 1.04);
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

    const tid = world.getTile(gx, gy);
    const stHere = getActiveStructureAt(world, gx, gy);
    const bridgeOnWater = Boolean(tid === TILES.WATER && stHere && BLOCK_MAP.get(stHere.defId) && BLOCK_MAP.get(stHere.defId).isBridge);

    if (isSolidTerrain(tid) || bridgeOnWater || (tid === TILES.WATER && !isWaterSurface(world, gx, gy))) {
      for (let up = 1; up <= 8; up++) {
        if (!isCellBlockedFor(world, gx, gy - up, faction)) {
          entity.y = gy - up;
          gy = gy - up;
          entity.vy = 0;
          entity.falling = false;
          break;
        }
      }
    }

    entity.inWater = world.getTile(gx, gy) === TILES.WATER && !bridgeOnWater;
  }

  function isFollowingValidPathStep(entity, world, faction) {
    if (entity.falling || !entity.path || entity.path.length === 0) return false;
    const wp = entity.path[0];
    if (!world.inBounds(wp.x, wp.y)) return false;
    if (!isStandable(world, wp.x, wp.y, faction)) return false;

    const dx = Math.abs(wp.x - entity.x);
    const dy = wp.y - entity.y;
    if (dx > 1.75 || dy < -3.6 || dy > 4.2) return false;

    const gx = clamp(Math.round(entity.x), 0, world.width - 1);
    const gy = clamp(Math.round(entity.y), 0, world.height - 1);

    if (dy < -0.04) return !isCellBlockedFor(world, gx, Math.floor(entity.y), faction);
    if (dy > 0.04) return true;
    if (isStandable(world, gx, gy, faction)) return true;

    const leftX = clamp(Math.floor(entity.x), 0, world.width - 1);
    const rightX = clamp(Math.ceil(entity.x), 0, world.width - 1);
    for (let drop = 1; drop <= 3; drop++) {
      if (
        isStandable(world, gx, gy + drop, faction) ||
        isStandable(world, leftX, gy + drop, faction) ||
        isStandable(world, rightX, gy + drop, faction)
      ) {
        return true;
      }
    }
    return false;
  }

  function stepEntityGravity(entity, world, dt, faction) {
    enforceEntitySurface(entity, world, faction);

    if (isFollowingValidPathStep(entity, world, faction)) {
      entity.vy = 0;
      entity.falling = false;
      return false;
    }

    const gx = clamp(Math.round(entity.x), 0, world.width - 1);
    const gy = clamp(Math.round(entity.y), 0, world.height - 2);
    const supported = isStandable(world, gx, gy, faction);

    if (supported && !entity.falling) {
      if (Math.abs(entity.y - gy) < 0.22) entity.y = gy;
      entity.vy = 0;
      entity.falling = false;
      return false;
    }

    entity.falling = true;
    entity.vx = 0;
    entity.path = [];
    entity.vy = Math.min(26, (entity.vy || 0) + 42 * dt);

    const prevY = entity.y;
    const nextY = Math.min(world.height - 3, prevY + entity.vy * dt);
    const startRow = Math.max(0, Math.floor(prevY));
    const endRow = Math.min(world.height - 3, Math.ceil(nextY));

    for (let ry = startRow; ry <= endRow; ry++) {
      if (isCellBlockedFor(world, gx, ry, faction)) {
        entity.y = Math.max(0, ry - 1);
        entity.vy = 0;
        entity.falling = false;
        enforceEntitySurface(entity, world, faction);
        return false;
      }
      if (ry >= prevY - 0.05 && isStandable(world, gx, ry, faction) && nextY >= ry) {
        entity.y = ry;
        entity.vy = 0;
        entity.falling = false;
        enforceEntitySurface(entity, world, faction);
        return false;
      }
    }

    entity.y = nextY;
    return true;
  }

  function moveEntityAlongPath(entity, world, dt, speed, faction) {
    if (entity.falling) return false;
    if (!entity.path || entity.path.length === 0) {
      entity.vx = 0;
      enforceEntitySurface(entity, world, faction);
      return false;
    }

    const wp = entity.path[0];
    const curGx = clamp(Math.round(entity.x), 0, world.width - 1);
    const curGy = clamp(Math.round(entity.y), 0, world.height - 1);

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

    if (Math.abs(dx) <= 0.06 && Math.abs(dy) <= 0.06) {
      entity.x = wp.x;
      entity.y = wp.y;
      entity.path.shift();
      enforceEntitySurface(entity, world, faction);
      return entity.path.length > 0;
    }

    if (dy < -0.04) {
      const stepY = Math.min(Math.abs(dy), maxStep * 1.35);
      const nextY = entity.y - stepY;
      if (!isCellBlockedFor(world, curGx, Math.floor(nextY + 0.08), faction)) {
        entity.y = Math.abs(wp.y - nextY) <= 0.05 ? wp.y : nextY;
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
        entity.x = Math.abs(wp.x - nextX) <= 0.05 ? wp.x : nextX;
        entity.vx = Math.sign(dx) * effSpeed;
        entity.facing = dx > 0 ? 1 : -1;
      } else {
        entity.path = [];
        entity.vx = 0;
      }
    } else if (dy > 0.04) {
      entity.x = wp.x;
      const stepY = Math.min(Math.abs(dy), maxStep * 1.5);
      const nextY = entity.y + stepY;
      if (!isCellBlockedFor(world, wp.x, Math.ceil(nextY - 0.08), faction)) {
        entity.y = Math.abs(wp.y - nextY) <= 0.05 ? wp.y : nextY;
        entity.vx = 0;
      } else {
        entity.path = [];
      }
    } else {
      entity.y = wp.y;
      const stepX = Math.min(Math.abs(dx), maxStep);
      const nextX = entity.x + Math.sign(dx) * stepX;
      const checkCol = dx > 0 ? Math.ceil(nextX - 0.1) : Math.floor(nextX + 0.1);
      if (!isCellBlockedFor(world, checkCol, wp.y, faction)) {
        entity.x = Math.abs(wp.x - nextX) <= 0.05 ? wp.x : nextX;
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
    if (
      !opts.force &&
      entity.pathNavVersion === world.navVersion &&
      isFollowingValidPathStep(entity, world, faction) &&
      Math.abs(entity.y - Math.round(entity.y)) > 0.06
    ) {
      entity.repathTimer = 0.22;
      return true;
    }

    entity.repathTimer = opts.repathInterval || 0.7;
    const p = findPlatformPath(world, entity.x, entity.y, tx, ty, {
      faction,
      allowPartial: opts.allowPartial !== false,
      canClimbWalls: Boolean(opts.canClimbWalls),
      maxNodes: opts.maxNodes || 1050
    });
    if (p && p.length > 0) {
      entity.path = p;
      entity.pathNavVersion = world.navVersion;
      return true;
    }
    entity.path = [];
    return false;
  }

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

  // =========================================================================
  // 8. JEDNOSTKI (SPEED JITTER!), SKÓRKI, SESJA, EKONOMIA I ULEPSZENIA POZ. 5/7
  // =========================================================================
  function isUnitUnlocked(session, unitId) {
    const def = UNIT_MAP.get(unitId);
    if (!def) return false;
    return session.defense.waveNumber >= (def.unlockWave || 1);
  }

  function getAvailableSkins() {
    const g = gfxMod();
    return (g && Array.isArray(g.UNIT_SKINS)) ? g.UNIT_SKINS : [{ id: 'default', name: 'Klasyczna', unlockWave: 1, desc: 'Domyślny wygląd.' }];
  }

  function isSkinUnlocked(session, skinId) {
    if (!skinId || skinId === 'default') return true;
    const list = getAvailableSkins();
    const sk = list.find((s) => s.id === skinId);
    if (!sk) return false;
    return session.defense.waveNumber >= (sk.unlockWave || 1);
  }

  function setUnitSkin(session, unitId, skinId) {
    const u = session.units.find((x) => x.id === unitId && x.hp > 0);
    if (!u) return { ok: false, reason: 'Nie znaleziono postaci.' };
    const list = getAvailableSkins();
    const sk = list.find((s) => s.id === skinId);
    if (!sk) return { ok: false, reason: 'Nieznana skórka.' };
    if (!isSkinUnlocked(session, skinId)) {
      return { ok: false, reason: `Skórka „${sk.name}” odblokuje się na Fali ${sk.unlockWave}.` };
    }
    u.skinId = sk.id;
    return { ok: true, unit: u, skinName: sk.name };
  }

  function getUnitEffectiveStats(u) {
    const base = UNIT_MAP.get(u.role) || UNITS[0];
    const lvl = clamp(Number(u.level) || 1, 1, MAX_UNIT_LEVEL);
    const buffActive = (u.buffTimer || 0) > 0;
    const atkBuff = buffActive ? (u.buffAtkMult || 1.0) : 1.0;
    const spdBuff = buffActive ? (u.buffSpdMult || 1.0) : 1.0;
    const armBuff = buffActive ? (u.buffArmorBonus || 0) : 0;
    const jitter = Number(u.speedJitter) || 1.0;

    return {
      maxHp: Math.round(base.hp * (1 + (lvl - 1) * 0.22)),
      dmg: Math.round(base.dmg * (1 + (lvl - 1) * 0.21) * atkBuff),
      armor: (base.armor || 0) + Math.floor((lvl - 1) * 1.15) + armBuff,
      speed: Number((base.speed * (1 + (lvl - 1) * 0.04) * spdBuff * jitter).toFixed(2)),
      range: Number((base.range + (base.range > 3 ? (lvl - 1) * 0.55 : 0)).toFixed(1)),
      workMult: 1 + (lvl - 1) * 0.18,
      critChance: lvl >= 4 ? Math.min(0.40, 0.10 + (lvl - 4) * 0.10) : 0
    };
  }

  function createUnit(session, role, gx, gy) {
    const def = UNIT_MAP.get(role) || UNITS[0];
    const id = session.nextUnitId++;
    const name = UNIT_NAMES[id % UNIT_NAMES.length];
    const jitter = session.rng ? Number(session.rng.range(0.92, 1.08).toFixed(3)) : Number((0.92 + ((id * 37) % 16) * 0.01).toFixed(3));
    return {
      id,
      role: def.id,
      name,
      level: 1,
      skinId: 'default',
      speedJitter: jitter,
      formationRole: null,
      isBuildingNow: false,
      assignedBuildUid: null,
      x: gx,
      y: gy,
      vx: 0,
      vy: 0,
      falling: false,
      facing: 1,
      inWater: false,
      hp: def.hp,
      maxHp: def.hp,
      atkCooldown: 0,
      healPulseCd: 0,
      warCryCd: 0,
      buffTimer: 0,
      buffAtkMult: 1.0,
      buffSpdMult: 1.0,
      buffArmorBonus: 0,
      repathTimer: 0,
      stateLockTimer: 0,
      idleWaitTimer: 0,
      retreatingForHeal: false,
      assignedDigKey: null,
      digStuckTimer: 0,
      lastDigX: gx,
      lastDigY: gy,
      reservedSpot: null,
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
    const ai = aiMod();
    if (ai && typeof ai.buildUnitTaskQueue === 'function') return ai.buildUnitTaskQueue(session, u);
    return [{ label: u.stateLabel || 'Gotowy', status: 'active' }];
  }

  function issueUnitOrder(session, unitId, mode, target = null) {
    const u = session.units.find((x) => x.id === unitId && x.hp > 0);
    if (!u) return { ok: false, reason: 'Jednostka nie istnieje.' };

    u.assignedDigKey = null;
    u.assignedBuildUid = null;
    u.isBuildingNow = false;
    u.retreatingForHeal = false;

    if (mode === 'auto') {
      u.orderMode = 'auto';
      u.orderTarget = null;
      u.path = [];
      u.stateLockTimer = 0;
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
      setEntityTarget(u, session.world, tx, ty, 'ally', { repathInterval: 0.6, force: true });
      u.stateLabel = 'Marsz na rozkaz';
      u.tasks = buildUnitTaskQueue(session, u);
      return { ok: true, msg: `${u.name}: rusza na wyznaczoną pozycję.` };
    }
    return { ok: false, reason: 'Nieznany rozkaz.' };
  }

  function getUnitUpgradeCost(u) {
    if (!u || u.contractSec > 0 || (u.level || 1) >= MAX_UNIT_LEVEL) return null;
    const lvl = u.level || 1;
    const isArmy = (UNIT_MAP.get(u.role) || {}).group === 'army';
    const cost = { gold: 30 + lvl * 28, food: 15 + lvl * 11 };
    if (isArmy) cost.iron = 6 + lvl * 5;
    return cost;
  }

  function upgradeUnit(session, unitId) {
    const u = session.units.find((x) => x.id === unitId && x.hp > 0);
    if (!u) return { ok: false, reason: 'Nie znaleziono postaci.' };
    if (u.contractSec > 0) return { ok: false, reason: 'Najemników nie można ulepszać.' };
    if ((u.level || 1) >= MAX_UNIT_LEVEL) return { ok: false, reason: `Osiągnięto maksymalny poziom (${MAX_UNIT_LEVEL}).` };
    const cost = getUnitUpgradeCost(u);
    if (!canAfford(session.resources, cost)) return { ok: false, reason: 'Za mało surowców na awans.' };

    spendResources(session.resources, cost);
    u.level = (u.level || 1) + 1;
    const st = getUnitEffectiveStats(u);
    const hpGain = st.maxHp - u.maxHp;
    u.maxHp = st.maxHp;
    u.hp = Math.min(u.maxHp, u.hp + hpGain + Math.round(u.maxHp * 0.28));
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

    const fee = { gold: 15 + (def.unlockWave > 1 ? def.unlockWave * 6 : 0) };
    if (def.group === 'army') fee.iron = 4 + (def.unlockWave >= 4 ? 6 : 0);
    if (!canAfford(session.resources, fee)) return { ok: false, reason: 'Za mało surowców na przekwalifikowanie.' };

    spendResources(session.resources, fee);
    u.role = def.id;
    const st = getUnitEffectiveStats(u);
    const ratio = u.hp / Math.max(1, u.maxHp);
    u.maxHp = st.maxHp;
    u.hp = Math.max(10, Math.round(u.maxHp * ratio));
    u.orderMode = 'auto';
    u.orderTarget = null;
    u.assignedDigKey = null;
    u.assignedBuildUid = null;
    u.isBuildingNow = false;
    u.reservedSpot = null;
    u.formationRole = null;
    u.path = [];
    u.tasks = buildUnitTaskQueue(session, u);
    recomputeRates(session);
    return { ok: true, unit: u, roleName: def.name };
  }

  function getStructureUpgradeCost(st) {
    if (!st || st.underConstruction) return null;
    const def = BLOCK_MAP.get(st.defId);
    const curLvl = st.level || 1;
    if (!def || def.autoOnly || curLvl >= (def.maxLevel || 1)) return null;
    const mults = [0, 0.9, 1.4, 2.0, 2.8];
    const mult = mults[curLvl] || (curLvl * 0.75);
    const cost = {};
    for (const [k, v] of Object.entries(def.cost || {})) {
      cost[k] = Math.max(4, Math.round(v * mult));
    }
    cost.gold = (cost.gold || 0) + curLvl * 18;
    if (def.needsIronAtHighLvl && curLvl >= 2) {
      cost.iron = (cost.iron || 0) + (curLvl - 1) * 5;
    }
    return cost;
  }

  function getStructureNextPerk(st) {
    if (!st || st.underConstruction) return '';
    const def = BLOCK_MAP.get(st.defId);
    const nextLvl = (st.level || 1) + 1;
    if (!def || !def.upgradePerks) return '';
    return def.upgradePerks[nextLvl] || '';
  }

  function upgradeStructure(session, uid) {
    if (session.defense.phase === 'active') return { ok: false, reason: 'Nie można ulepszać budowli podczas fali.' };
    const st = session.world.structures.get(uid);
    if (!st) return { ok: false, reason: 'Budowla nie istnieje.' };
    if (st.underConstruction) return { ok: false, reason: 'Najpierw Robotnicy muszą ukończyć budowę.' };
    const cost = getStructureUpgradeCost(st);
    if (!cost) return { ok: false, reason: 'Budowla osiągnęła maksymalny poziom.' };
    if (!canAfford(session.resources, cost)) return { ok: false, reason: 'Za mało surowców na ulepszenie.' };

    spendResources(session.resources, cost);
    st.level = (st.level || 1) + 1;
    const def = BLOCK_MAP.get(st.defId);
    const newMax = Math.round(def.hp * (1 + (st.level - 1) * 0.42));
    const gain = newMax - st.maxHp;
    st.maxHp = newMax;
    st.hp = Math.min(st.maxHp, st.hp + gain + Math.round(newMax * 0.25));
    recomputeRates(session);
    refreshFogForWorld(session.world, session.units);
    return { ok: true, level: st.level, structure: st, perk: (def.upgradePerks && def.upgradePerks[st.level]) || '' };
  }

  function createSession(worldConfig) {
    const world = createWorld(worldConfig);
    const diff = DIFFICULTIES[world.config.difficulty] || DIFFICULTIES.normal;
    const rng = createRng(world.config.seed);

    const dlcKeys = (window.KoloniaDLC && typeof window.KoloniaDLC.resolveUnlockedDlcKeys === 'function')
      ? window.KoloniaDLC.resolveUnlockedDlcKeys()
      : [];

    const tempoMult = world.config.waveTempo === 'slow' ? 1.30 : (world.config.waveTempo === 'fast' ? 0.88 : 1.0);
    const prepSec = Math.max(90, Math.round(diff.prepSec * tempoMult));

    const session = {
      version: 8,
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
        combatIntensity: 0,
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
        underConstruction: false,
        buildProgress: 1,
        buildTimeTotal: computeBuildTimeSec(def),
        activeBuilders: 0,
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
    addStartUnit('worker', 17); // 2 robotników na start do płynnego budowania!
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
      if (st.underConstruction) return;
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
      if (st.underConstruction) return;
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
    let sawmillPower = 0;
    let nobleHouseBonusGold = 0;
    let farmers = 0;
    let workersPower = 0;
    let shaftLevels = 0;
    let pop = 0;

    session.world.structures.forEach((st) => {
      if (st.underConstruction) return;
      const lvl = st.level || 1;
      if (st.defId === 'farm_wheat') farmPower += 1 + (lvl - 1) * 0.45;
      if (st.defId === 'sawmill') sawmillPower += 1 + (lvl - 1) * 0.50;
      if (st.defId === 'house_cottage' && lvl >= 5) nobleHouseBonusGold += 10;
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

    const baseWood = 2 + workersPower * 2;
    const sawmillWood = sawmillPower > 0 ? (sawmillPower * 28 + Math.min(sawmillPower, workersPower) * 10) : 0;

    session.ratesPerMin.food = Math.round((activeFarms * 36 + passiveFarms * 16) * aura.workMult - pop * 3);
    session.ratesPerMin.wood = Math.round((baseWood + sawmillWood) * aura.workMult);
    session.ratesPerMin.stone = Math.round((5 + Math.min(18, shaftLevels * 4)) * aura.workMult);
    session.ratesPerMin.iron = Math.round(Math.min(10, shaftLevels * 1.8) * aura.workMult);
    session.ratesPerMin.gold = Math.round((14 + pop * 3 + nobleHouseBonusGold) * aura.workMult);
  }

  // =========================================================================
  // 9. BUDOWANIE NA SIATCE (PLACE BUDOWY + LIMIT KOLEJKI), KOPANIE I ODZNACZANIE
  // =========================================================================
  function isDlcUnlocked(session, dlcKey) {
    if (!dlcKey) return true;
    return Array.isArray(session.dlcKeys) && session.dlcKeys.indexOf(dlcKey) >= 0;
  }

  function isBridgeAnchorCell(world, x, y) {
    if (!world.inBounds(x, y)) return false;
    if (isSolidTerrain(world.getTile(x, y))) return true;
    const st = getStructureAt(world, x, y);
    if (!st) return false;
    const def = BLOCK_MAP.get(st.defId);
    if (!def) return false;
    if (def.isBridge) return true; // Pozwala planować serię przęseł mostu naraz
    return Boolean(!st.underConstruction && (def.standOnTop || def.isStairs));
  }

  function isBridgeAnchoredWithinSpan(world, gx, gy, maxSpan = 10) {
    for (let dir = -1; dir <= 1; dir += 2) {
      for (let step = 1; step <= maxSpan; step++) {
        const cx = gx + dir * step;
        if (!world.inBounds(cx, gy)) break;
        if (isSolidTerrain(world.getTile(cx, gy))) return true;
        const st = getStructureAt(world, cx, gy);
        if (!st) break;
        const def = BLOCK_MAP.get(st.defId);
        if (!def) break;
        if (def.isBridge) continue;
        if (!st.underConstruction && (def.standOnTop || def.isStairs)) return true;
        break;
      }
    }
    return false;
  }

  function canPlaceStructure(session, defId, gx, gy) {
    const def = BLOCK_MAP.get(defId);
    if (!def || def.autoOnly) return { ok: false, reason: 'Ten obiekt stawiają automatycznie jednostki.' };
    if (session.defense.phase === 'active') return { ok: false, reason: 'Budowanie jest zablokowane podczas fali.' };
    if (!isDlcUnlocked(session, def.dlcKey)) return { ok: false, reason: 'Ten dodatek DLC jest jeszcze zablokowany.' };

    const activeSites = getActiveBuildSiteCount(session);
    if (activeSites >= MAX_BUILD_QUEUE) {
      return { ok: false, reason: `Limit kolejki budowania (${activeSites}/${MAX_BUILD_QUEUE}). Poczekaj aż Robotnicy ukończą obecne budowy.` };
    }

    const world = session.world;
    if (gx < 13 || gx + def.w - 1 > world.spawnX - 6) {
      return { ok: false, reason: 'Za blisko Warowni Króla lub Obozu Wroga.' };
    }

    if (def.isBridge) {
      if (!world.inBounds(gx, gy)) return { ok: false, reason: 'Poza mapą.' };
      if (world.getFog(gx, gy) === FOG.HIDDEN) return { ok: false, reason: 'Najpierw wykop ten obszar.' };
      const t = world.getTile(gx, gy);
      const validTile = (t === TILES.AIR) || isWaterSurface(world, gx, gy);
      if (!validTile) return { ok: false, reason: 'Most stawiasz w powietrzu albo na powierzchni wody.' };
      if (getStructureAt(world, gx, gy)) return { ok: false, reason: 'Tu już stoi inna budowla lub plac budowy.' };

      const touchesSide = isBridgeAnchorCell(world, gx - 1, gy) || isBridgeAnchorCell(world, gx + 1, gy);
      if (!touchesSide) return { ok: false, reason: 'Most musi przylegać z lewej lub prawej strony do muru, terenu albo innego mostu.' };
      if (!isBridgeAnchoredWithinSpan(world, gx, gy, 10)) return { ok: false, reason: 'Za długi wiszący odcinek mostu (maks. 10 pól bez podpory).' };
      if (!canAfford(session.resources, def.cost)) return { ok: false, reason: 'Za mało drewna.' };
      return { ok: true };
    }

    for (let dx = 0; dx < def.w; dx++) {
      for (let dy = 0; dy < def.h; dy++) {
        const tx = gx + dx;
        const ty = gy - dy;
        if (!world.inBounds(tx, ty)) return { ok: false, reason: 'Poza mapą.' };
        if (world.getFog(tx, ty) === FOG.HIDDEN) return { ok: false, reason: 'Najpierw wykop ten obszar.' };
        const t = world.getTile(tx, ty);
        if (t !== TILES.AIR) return { ok: false, reason: 'Pole jest zajęte przez teren lub wodę.' };
        if (getStructureAt(world, tx, ty)) return { ok: false, reason: 'Tu już stoi inna budowla lub plac budowy.' };
      }
    }

    let hasSupport = false;
    for (let dx = 0; dx < def.w; dx++) {
      const bx = gx + dx;
      const by = gy + 1;
      if (isSolidTerrain(world.getTile(bx, by))) {
        hasSupport = true;
      } else {
        const below = getActiveStructureAt(world, bx, by);
        const belowDef = below ? BLOCK_MAP.get(below.defId) : null;
        if (below && belowDef) {
          const roofRow = below.y - below.h + 1;
          if ((belowDef.standOnTop && by === roofRow) || belowDef.isStairs) hasSupport = true;
        }
      }
    }

    if (!hasSupport) return { ok: false, reason: 'Budowla musi stać na stabilnym, ukończonym podłożu.' };
    if (!canAfford(session.resources, def.cost)) return { ok: false, reason: 'Za mało surowców.' };
    return { ok: true };
  }

  function placeStructure(session, defId, gx, gy, dir = 1, fxCallbacks = {}) {
    const check = canPlaceStructure(session, defId, gx, gy);
    if (!check.ok) return check;
    const def = BLOCK_MAP.get(defId);
    spendResources(session.resources, def.cost);

    const buildTime = computeBuildTimeSec(def);
    const st = {
      uid: `st_${session.world.nextStructId++}`,
      defId: def.id,
      level: 1,
      x: gx, y: gy, w: def.w, h: def.h,
      dir: dir === -1 ? -1 : 1,
      isOpen: false,
      underConstruction: true,
      buildProgress: 0,
      buildTimeTotal: buildTime,
      activeBuilders: 0,
      hp: Math.max(25, Math.round(def.hp * 0.25)),
      maxHp: def.hp,
      fireCooldown: 0
    };
    registerStructure(session.world, st);
    if (fxCallbacks.onBuild) fxCallbacks.onBuild(st);
    const usedQueue = getActiveBuildSiteCount(session);
    return { ok: true, structure: st, buildTime, queueUsed: usedQueue, queueMax: MAX_BUILD_QUEUE };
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
    if (!st || st.underConstruction) return { ok: false };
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
    if (def && def.isEnemyStruct) return { ok: false, reason: 'Wrogie mosty mogą rozbić Twoi żołnierze z bliska.' };

    const wasSite = Boolean(st.underConstruction);
    unregisterStructure(session.world, st.uid);
    if (def && !def.autoOnly && !st.autoPlaced) {
      refundResources(session.resources, def.cost, wasSite ? 1.0 : 0.65);
    }

    // Zwolnij robotników przypisanych do anulowanego placu
    for (let i = 0; i < session.units.length; i++) {
      const u = session.units[i];
      if (u && u.assignedBuildUid === st.uid) {
        u.assignedBuildUid = null;
        u.isBuildingNow = false;
        u.path = [];
      }
    }

    if (session.selectedStructId === st.uid) session.selectedStructId = null;
    recomputeRates(session);
    return { ok: true, structure: st, wasSite };
  }

  function addDigRect(session, x1, y1, x2, y2) {
    if (session.defense.phase === 'active') return { ok: false, reason: 'Kopanie wstrzymane podczas fali.' };
    const world = session.world;
    const now = session.economy.progress.playTimeSec;

    let currentManual = 0;
    world.digOrders.forEach((o) => { if (!o.auto) currentManual++; });
    if (currentManual >= MAX_MANUAL_DIG_ORDERS) {
      return { ok: false, added: 0, reason: `Limit ręcznych wykopów (${MAX_MANUAL_DIG_ORDERS}/${MAX_MANUAL_DIG_ORDERS}). Odznacz zbędne PPM lub poczekaj aż górnicy wykopią obecne.` };
    }

    const minX = clamp(Math.min(x1, x2), 13, world.spawnX - 6);
    const maxX = clamp(Math.max(x1, x2), 13, world.spawnX - 6);
    const minY = clamp(Math.min(y1, y2), 1, world.height - 3);
    const maxY = clamp(Math.max(y1, y2), 1, world.height - 3);

    let added = 0;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (currentManual >= MAX_MANUAL_DIG_ORDERS) break;
        if (world.getFog(x, y) === FOG.HIDDEN) continue;
        const tid = world.getTile(x, y);
        if (!isSolidTerrain(tid) || tid === TILES.BEDROCK) continue;
        if (world.getTile(x - 1, y) === TILES.WATER || world.getTile(x + 1, y) === TILES.WATER || world.getTile(x, y - 1) === TILES.WATER) continue;

        const stAbove = getStructureAt(world, x, y - 1);
        if (stAbove && stAbove.defId !== 'mine_shaft' && !stAbove.autoPlaced) continue;

        const key = `${x},${y}`;
        const existing = world.digOrders.get(key);
        if (!existing) {
          world.digOrders.set(key, { x, y, progress: 0, auto: false, skipUntil: 0, createdAt: now, unreachableSec: 0 });
          added++;
          currentManual++;
        } else if (existing.auto) {
          existing.auto = false;
          existing.skipUntil = 0;
          existing.createdAt = now;
          existing.unreachableSec = 0;
          added++;
          currentManual++;
        }
      }
      if (currentManual >= MAX_MANUAL_DIG_ORDERS) break;
    }
    if (added > 0) session.guide.steps.dugTile = true;
    return { ok: true, added, remaining: Math.max(0, MAX_MANUAL_DIG_ORDERS - currentManual) };
  }

  function removeDigRect(session, x1, y1, x2, y2) {
    const world = session.world;
    const minX = clamp(Math.min(x1, x2), 0, world.width - 1);
    const maxX = clamp(Math.max(x1, x2), 0, world.width - 1);
    const minY = clamp(Math.min(y1, y2), 0, world.height - 1);
    const maxY = clamp(Math.max(y1, y2), 0, world.height - 1);

    let removed = 0;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const key = `${x},${y}`;
        if (!world.digOrders.has(key)) continue;
        world.digOrders.delete(key);
        removed++;

        for (let i = 0; i < session.units.length; i++) {
          const u = session.units[i];
          if (u && u.assignedDigKey === key) {
            u.assignedDigKey = null;
            u.path = [];
            u.digStuckTimer = 0;
          }
        }
      }
    }
    return { ok: true, removed };
  }

  function finishDigOrder(session, order, unit, callbacks = {}) {
    const world = session.world;
    const tid = world.getTile(order.x, order.y);
    world.digOrders.delete(`${order.x},${order.y}`);
    world.setTile(order.x, order.y, TILES.AIR);

    const aboveSt = getStructureAt(world, order.x, order.y - 1);
    if (aboveSt && aboveSt.defId === 'torch_post' && aboveSt.autoPlaced) {
      unregisterStructure(world, aboveSt.uid);
    }

    maintainAutoMineShaft(world, order.x, order.y);

    if (unit && unit.role === 'miner') {
      maybePlaceAutoTorch(world, order.x, order.y);
    }

    revealFogCircle(world, order.x, order.y, 4.2);

    const minerBonus = unit && unit.role === 'miner' ? 1.5 : 1.0;
    let rewardTxt = '';
    if (tid === TILES.ORE_CRYSTAL) {
      const gAmt = Math.round(52 * minerBonus);
      const iAmt = Math.round(10 * minerBonus);
      session.resources.gold += gAmt;
      session.resources.iron += iAmt;
      session.economy.progress.totalCrownsEarned += gAmt;
      rewardTxt = `+${gAmt} Zł. +${iAmt} Żel.`;
    } else if (tid === TILES.ORE_GOLD) {
      const amt = Math.round(30 * minerBonus);
      session.resources.gold += amt;
      session.economy.progress.totalCrownsEarned += amt;
      rewardTxt = `+${amt} Złota`;
    } else if (tid === TILES.ORE_IRON) {
      const amt = Math.round(13 * minerBonus);
      session.resources.iron += amt;
      rewardTxt = `+${amt} Żelaza`;
    } else if (tid === TILES.ORE_COPPER) {
      const gAmt = Math.round(14 * minerBonus);
      const iAmt = Math.round(6 * minerBonus);
      session.resources.gold += gAmt;
      session.resources.iron += iAmt;
      session.economy.progress.totalCrownsEarned += gAmt;
      rewardTxt = `+${gAmt} Zł. +${iAmt} Żel.`;
    } else if (tid === TILES.ORE_COAL) {
      const sAmt = Math.round(8 * minerBonus);
      const gAmt = Math.round(8 * minerBonus);
      session.resources.stone += sAmt;
      session.resources.gold += gAmt;
      session.economy.progress.totalCrownsEarned += gAmt;
      rewardTxt = `+${sAmt} Kam. +${gAmt} Zł.`;
    } else if (tid === TILES.GRANITE) {
      const amt = Math.round(16 * minerBonus);
      session.resources.stone += amt;
      rewardTxt = `+${amt} Kamienia`;
    } else if (tid === TILES.MOSSY_STONE) {
      const amt = Math.round(11 * minerBonus);
      session.resources.stone += amt;
      rewardTxt = `+${amt} Kamienia`;
    } else if (tid === TILES.CLAY) {
      const sAmt = Math.round(8 * minerBonus);
      const gAmt = Math.round(5 * minerBonus);
      session.resources.stone += sAmt;
      session.resources.gold += gAmt;
      session.economy.progress.totalCrownsEarned += gAmt;
      rewardTxt = `+${sAmt} Kam. +${gAmt} Zł.`;
    } else if (tid === TILES.GRAVEL) {
      const sAmt = Math.round(6 * minerBonus);
      session.resources.stone += sAmt;
      if (session.rng && session.rng.chance(0.35)) {
        session.resources.iron += 2;
        rewardTxt = `+${sAmt} Kam. +2 Żel.`;
      } else {
        rewardTxt = `+${sAmt} Kamienia`;
      }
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
      if (st.underConstruction) return;
      const def = BLOCK_MAP.get(st.defId);
      if (st.hp < st.maxHp && def && !def.autoOnly && !def.isEnemyStruct) {
        count++;
        const missingRatio = (st.maxHp - st.hp) / Math.max(1, st.maxHp);
        if (def.cost) {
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
    session.world.structures.forEach((st) => {
      if (st.underConstruction) return;
      const def = BLOCK_MAP.get(st.defId);
      if (def && !def.isEnemyStruct) st.hp = st.maxHp;
    });
    return { ok: true, repaired: info.count };
  }

  function startWaveNow(session, callbacks = {}) {
    const ai = aiMod();
    if (ai && typeof ai.startWaveNow === 'function') {
      return ai.startWaveNow(session, callbacks);
    }
    return { ok: false, reason: 'Moduł gra-kolonia-ai.js nie został jeszcze załadowany.' };
  }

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
  // 10. GŁÓWNA PĘTLA SYMULACJI (EKONOMIA + AUTOREGENERACJA MURÓW POZ. 4–5)
  // =========================================================================
  function tickSimulation(session, dt, callbacks = {}) {
    if (!session || session.defense.phase === 'defeat') return;
    session.economy.progress.playTimeSec += dt;
    session.sessionStats.xpDeltaPlaySec += dt;
    session.sessionStats.autosaveAccSec += dt;

    const ai = aiMod();

    if (session.defense.phase === 'prep' && ai && typeof ai.planAutonomousMinerDig === 'function') {
      session.autoMineTimer = (session.autoMineTimer || 0) + dt;
      if (session.autoMineTimer >= 2.5) {
        session.autoMineTimer = 0;
        const hasAutoMiner = session.units.some((u) => u && u.hp > 0 && u.role === 'miner' && u.orderMode === 'auto');
        if (hasAutoMiner) ai.planAutonomousMinerDig(session);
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

      session.world.structures.forEach((st) => {
        if (st.underConstruction) return;
        const lvl = st.level || 1;
        if (lvl >= 4 && st.hp < st.maxHp && (st.defId === 'wall_wood' || st.defId === 'wall_stone' || st.defId === 'gate_wood')) {
          const regen = st.defId === 'wall_wood' ? (lvl >= 5 ? 12 : 6) : (lvl >= 5 ? 14 : 7);
          st.hp = Math.min(st.maxHp, st.hp + regen);
        }
      });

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

      for (let i = 0; i < session.units.length; i++) {
        const u = session.units[i];
        if (u && u.hp > 0) u.tasks = buildUnitTaskQueue(session, u);
      }

      refreshFogForWorld(session.world, session.units);
    }

    if (ai) {
      if (typeof ai.tickUnits === 'function') ai.tickUnits(session, dt, callbacks);
      if (typeof ai.tickEnemiesAndCombat === 'function') ai.tickEnemiesAndCombat(session, dt, callbacks);
    }
  }

  // =========================================================================
  // 11. ZAPIS I ODCZYT (.JSON + AUTOZAPIS — TUNEL 1:1 + PLACE BUDOWY + SKÓRKI)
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
        skinId: u.skinId || 'default',
        speedJitter: Number(u.speedJitter) || 1.0,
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

    (raw.world.structures || []).forEach((st) => {
      const def = BLOCK_MAP.get(st.defId);
      const isUnder = Boolean(st.underConstruction);
      const cleanSt = Object.assign({
        level: 1,
        underConstruction: isUnder,
        buildProgress: isUnder ? clamp(Number(st.buildProgress) || 0, 0, 0.99) : 1,
        buildTimeTotal: Number(st.buildTimeTotal) || computeBuildTimeSec(def),
        activeBuilders: 0
      }, st);
      cleanSt.activeBuilders = 0;
      registerStructure(w, cleanSt);
    });

    w.digOrders.clear();
    (raw.world.digOrders || []).forEach((o) => w.digOrders.set(`${o.x},${o.y}`, Object.assign({ auto: false, skipUntil: 0, createdAt: 0, unreachableSec: 0 }, o)));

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
      if (!nu.skinId) nu.skinId = 'default';
      if (!nu.speedJitter) nu.speedJitter = Number((0.92 + ((nu.id * 37) % 16) * 0.01).toFixed(3));
      nu.assignedBuildUid = null;
      nu.isBuildingNow = false;
      nu.tasks = buildUnitTaskQueue(base, nu);
      return nu;
    });
    base.nextUnitId = Math.max(base.nextUnitId, Number(raw.nextUnitId) || (base.units.length + 2));
    if (raw.guide) base.guide = Object.assign(base.guide, raw.guide);

    w.navVersion += 1;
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
    MAX_MANUAL_DIG_ORDERS,
    MAX_BUILD_QUEUE,
    MAX_UNIT_LEVEL,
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
    clamp,
    randomSeedText,
    loadSettings,
    saveSettings,
    computeBuildTimeSec,
    createSession,
    createUnit,
    isSolidTerrain,
    isWaterSurface,
    getStructureAt,
    getActiveStructureAt,
    registerStructure,
    unregisterStructure,
    getActiveBuildSiteCount,
    completeConstructionSite,
    placeEnemyBridgeAt,
    ensureAutoLadderAt,
    maintainAutoMineShaft,
    maybePlaceAutoTorch,
    revealFogCircle,
    isCellBlockedFor,
    hasClimbableAt,
    hasSolidSupportBelow,
    isStandable,
    findGroundBelow,
    hasLineOfSight,
    findPlatformPath,
    isFollowingValidPathStep,
    stepEntityGravity,
    moveEntityAlongPath,
    enforceEntitySurface,
    setEntityTarget,
    findAdjacentStandable,
    getBedsCapacity,
    getAuraMultiplier,
    canAfford,
    spendResources,
    recomputeRates,
    isUnitUnlocked,
    getAvailableSkins,
    isSkinUnlocked,
    setUnitSkin,
    buildUnitTaskQueue,
    getUnitEffectiveStats,
    getUnitUpgradeCost,
    upgradeUnit,
    changeUnitRole,
    issueUnitOrder,
    getStructureUpgradeCost,
    getStructureNextPerk,
    upgradeStructure,
    isDlcUnlocked,
    canPlaceStructure,
    placeStructure,
    rotateStructureAt,
    toggleGateAt,
    salvageStructureAt,
    addDigRect,
    removeDigRect,
    finishDigOrder,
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
