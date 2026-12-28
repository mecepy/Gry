/* ==========================================================================
   MECEPY GRY — Średniowieczna Kolonia Króla: Silnik Świata, Fizyki i Zapisu
   Plik: gra-kolonia-silnik.js (v10.2 — Etap 1/9 + 2/9: Autopilot Kolonii,
   Pełne DLC [Łuk Dworski, Weteran Saperów, Chorąży Dworu], Fix fallStartY,
   Zawalanie niepodpartych mostów, Zakaz Zapadni na wodzie, Dobrobyt/Głód,
   Bonus Weterana >=10 zabójstw, Masowe ulepszanie sąsiednich murów, Skoki,
   47 Wrogów T1-T4, 19 Klas Gracza, 21 Budowli Poz. 1-7, Finał Fali 30)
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
  const FINAL_WAVE = 30;
  const MAX_MANUAL_DIG_ORDERS = 16;
  const MAX_BUILD_QUEUE = 6;
  const MAX_UNIT_LEVEL = 10;
  const MAX_JUMP_GAP = 2;
  const VETERAN_KILL_THRESHOLD = 10;
  const GAME_SPEEDS = Object.freeze([1, 2, 3]);
  const FILL_TILE_COST = Object.freeze({ stone: 3 });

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

  const ENEMY_TIERS = Object.freeze([
    { tier: 1, name: '',         hpMult: 1.00, dmgMult: 1.00, armorBonus: 0, rewardMult: 1.00 },
    { tier: 2, name: 'Weteran',  hpMult: 1.38, dmgMult: 1.18, armorBonus: 2, rewardMult: 1.25 },
    { tier: 3, name: 'Elita',    hpMult: 1.90, dmgMult: 1.38, armorBonus: 4, rewardMult: 1.60 },
    { tier: 4, name: 'Czempion', hpMult: 2.60, dmgMult: 1.65, armorBonus: 7, rewardMult: 2.10 }
  ]);

  // 3 Zdolności Króla (aktywne podczas fal — skróty Q / E / F)
  const KING_POWERS = Object.freeze([
    {
      id: 'arrow_volley',
      key: 'Q',
      name: 'Deszcz Strzał',
      icon: 'bolt',
      cooldown: 26,
      cost: { gold: 35 },
      desc: 'Salwa 14 płonących strzał z Zamku Króla w najgęstsze zgrupowanie wrogów (podpala cele i kruszy kopuły).'
    },
    {
      id: 'war_horn',
      key: 'E',
      name: 'Róg Zbiórki',
      icon: 'crown',
      cooldown: 34,
      cost: { gold: 30 },
      desc: 'Leczy wszystkich obrońców (+30% HP) i wzmacnia ich atak (+30%), pancerz (+3) oraz ruch (+20%) na 10s.'
    },
    {
      id: 'emergency_repair',
      key: 'F',
      name: 'Awaryjna Naprawa',
      icon: 'wrench',
      cooldown: 40,
      cost: { gold: 45, wood: 20 },
      desc: 'Natychmiast naprawia uszkodzone mury (+35% HP), Tron (+160 HP) i od razu uzbraja Kładki-Zapadnie.'
    }
  ]);

  const KING_POWER_MAP = new Map(KING_POWERS.map((p) => [p.id, p]));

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
  // 1. ROZMIARY MAP, PRESETY, TRUDNOŚĆ I USTAWIENIA (Z AUTONOMIĄ KOLONII)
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
      hillAmp: 4.0, waterChance: 0.48, oreMult: 1.0, baseGroundRatio: 0.32
    },
    {
      id: 'high_citadel',
      name: 'Górska Twierdza',
      desc: 'Wyżej położony zamek Króla z naturalnym spadkiem terenu i głębokimi pokładami granitu.',
      hillAmp: 6.0, waterChance: 0.28, oreMult: 1.12, baseGroundRatio: 0.30
    },
    {
      id: 'river_valley',
      name: 'Dolina z Fosami',
      desc: 'Płaska dolina z naturalnymi rzekami, złożami gliny, żwiru i mostującymi Budowniczymi wroga.',
      hillAmp: 2.2, waterChance: 0.95, oreMult: 0.96, baseGroundRatio: 0.34
    },
    {
      id: 'deep_mines',
      name: 'Bogate Podziemia',
      desc: 'Ogromne głębie pełne kryształów, złota, miedzi, węgla i rozległych podziemnych jaskiń.',
      hillAmp: 3.0, waterChance: 0.35, oreMult: 1.55, baseGroundRatio: 0.27
    }
  ]);

  const DIFFICULTIES = Object.freeze({
    easy: {
      id: 'easy', label: 'Relaks (Łatwy)',
      desc: 'Więcej surowców na start, łagodniejsze fale i pełne 2:00 między atakami.',
      startRes: { gold: 320, wood: 140, stone: 155, iron: 50, food: 165 },
      enemyHpMult: 0.82, enemyDmgMult: 0.80, prepSec: 120, scoreMult: 0.85
    },
    normal: {
      id: 'normal', label: 'Standardowy',
      desc: 'Zbalansowane tempo fal (1:45 przerwy), uczciwa ekonomia i adaptacja wroga.',
      startRes: { gold: 235, wood: 100, stone: 105, iron: 30, food: 130 },
      enemyHpMult: 1.0, enemyDmgMult: 1.0, prepSec: 105, scoreMult: 1.0
    },
    hard: {
      id: 'hard', label: 'Oblężenie (Trudny)',
      desc: 'Silniejsi najeźdźcy, 1:30 na przygotowanie i bezlitosny endgame do 30. fali.',
      startRes: { gold: 185, wood: 80, stone: 85, iron: 22, food: 110 },
      enemyHpMult: 1.25, enemyDmgMult: 1.22, prepSec: 90, scoreMult: 1.35
    }
  });

  const DEFAULT_WORLD_CONFIG = Object.freeze({
    seed: '', mapSize: 'standard', presetId: 'classic_hills',
    difficulty: 'normal', waterEnabled: true, undergroundFog: true, waveTempo: 'normal'
  });

  const DEFAULT_SETTINGS = Object.freeze({
    cameraSpeed: 1.0,
    masterVolume: 0.70,
    musicEnabled: true,
    graphicsQuality: 'medium',
    showLighting: true,
    showDamageNumbers: true,
    showTutorialHints: true,
    showMinimap: true,
    // Tryb Autonomii Kolonii (Autopilot — włączany w Ustawieniach lub z paska HUD)
    autoPlay: false,
    autoUpgradeStructs: true,
    autoRecruit: true,
    autoUpgradeUnits: true,
    autoRepair: true
  });

  function normalizeGraphicsQuality(q) {
    return (q === 'low' || q === 'medium' || q === 'ultra') ? q : 'medium';
  }

  function loadSettings() {
    try {
      const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      const merged = Object.assign({}, DEFAULT_SETTINGS, raw && typeof raw === 'object' ? raw : {});
      merged.cameraSpeed = clamp(Number(merged.cameraSpeed) || 1.0, 0.5, 2.0);
      merged.masterVolume = clamp(merged.masterVolume !== undefined ? Number(merged.masterVolume) : 0.7, 0, 1);
      merged.musicEnabled = merged.musicEnabled !== false;
      merged.showMinimap = merged.showMinimap !== false;
      merged.graphicsQuality = normalizeGraphicsQuality(merged.graphicsQuality);
      merged.autoPlay = Boolean(merged.autoPlay);
      merged.autoUpgradeStructs = merged.autoUpgradeStructs !== false;
      merged.autoRecruit = merged.autoRecruit !== false;
      merged.autoUpgradeUnits = merged.autoUpgradeUnits !== false;
      merged.autoRepair = merged.autoRepair !== false;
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
    merged.showMinimap = Boolean(merged.showMinimap);
    merged.graphicsQuality = normalizeGraphicsQuality(merged.graphicsQuality);
    merged.autoPlay = Boolean(merged.autoPlay);
    merged.autoUpgradeStructs = Boolean(merged.autoUpgradeStructs);
    merged.autoRecruit = Boolean(merged.autoRecruit);
    merged.autoUpgradeUnits = Boolean(merged.autoUpgradeUnits);
    merged.autoRepair = Boolean(merged.autoRepair);
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged)); } catch (_e) {}
    return merged;
  }

  // =========================================================================
  // 2. KATALOG 21 KONSTRUKCJI (KŁADKA-ZAPADNIA, PEŁNE DLC + POZ. 1–7)
  // =========================================================================
  const BLOCKS = Object.freeze([
    {
      id: 'wall_wood', name: 'Palisada', cat: 'obrona', roleLabel: 'Fortyfikacja', w: 1, h: 2, hp: 220, armor: 2, maxLevel: 7, unlockWave: 1,
      cost: { wood: 18 }, solidForEnemy: true, solidForAlly: true, standOnTop: true, blocksSight: true, needsIronAtHighLvl: true,
      upgradePerks: {
        2: 'Żelazne rygle (+HP, +pancerz)',
        3: 'Przednie kolce (odbija 8 obr. wręcz)',
        4: 'Kamienna podmurówka + autoregeneracja (+6 HP/s)',
        5: 'Królewska palisada (odbija 14 obr. + regen +12 HP/s)',
        6: 'Żelazne bale pancerne (odbija 22 obr. + regen +18 HP/s)',
        7: 'Twierdza Bastionowa (odbija 32 obr. + regen +26 HP/s)'
      },
      desc: 'Szybka bariera z zaostrzonych bali. Na wyższych poziomach zyskuje kolce odbijające ciosy, podmurówkę i autoregenerację.',
      tip: 'Ulepsz do Poz. 3+, aby raniła atakujących ją wrogów wręcz.'
    },
    {
      id: 'wall_stone', name: 'Mur kamienny', cat: 'obrona', roleLabel: 'Ciężka fortyfikacja', w: 1, h: 2, hp: 520, armor: 8, maxLevel: 7, unlockWave: 1,
      cost: { stone: 24, gold: 10 }, solidForEnemy: true, solidForAlly: true, standOnTop: true, blocksSight: true, needsIronAtHighLvl: true,
      upgradePerks: {
        2: 'Wzmocniona listwa stalowa (+HP, +pancerz)',
        3: 'Kolce zewnętrzne (odbija 10 obr. atakującym)',
        4: 'Herb obronny + autoregeneracja (+7 HP/s)',
        5: 'Marmurowa Twierdza (odbija 18 obr. + regen +14 HP/s)',
        6: 'Runiczny Bastion (odbija 28 obr. + regen +22 HP/s)',
        7: 'Niezdobyta Cytadela (odbija 40 obr. + regen +34 HP/s)'
      },
      desc: 'Masywny mur z ciosanego kamienia. Na Poz. 3+ odbija obrażenia kolcami, a na Poz. 4–7 sam się błyskawicznie naprawia!',
      tip: 'W Inspektorze muru możesz jednym kliknięciem ulepszyć sąsiednie odcinki muru.'
    },
    {
      id: 'gate_wood', name: 'Brama z kratą', cat: 'obrona', roleLabel: 'Przejście obronne', w: 1, h: 2, hp: 420, armor: 6, maxLevel: 7, unlockWave: 1,
      cost: { wood: 25, iron: 6 }, solidForEnemy: true, solidForAlly: false, standOnTop: true, blocksSight: true, isGate: true, needsIronAtHighLvl: true,
      upgradePerks: {
        2: 'Stalowe okucia (+HP, +pancerz)',
        3: 'Zwornik pancerny (odbija 8 obr. wręcz)',
        4: 'Żelazna krata + autoregeneracja (+7 HP/s)',
        5: 'Złota Brama Króla (odbija 15 obr. + regen +14 HP/s)',
        6: 'Brama Runiczna (odbija 24 obr. + regen +22 HP/s)',
        7: 'Brama Wieczności (odbija 35 obr. + regen +32 HP/s)'
      },
      desc: 'Wzmocniona brama przepuszczająca Twoich ludzi i wojsko, a twardo zatrzymująca wrogów (zamyka się automatycznie na start fali).',
      tip: 'Pozwala piechocie i Czempionom wybiegać w formacji przed mur na kopułowców i artylerię.'
    },
    {
      id: 'tower_archer', name: 'Wieża łucznicza', cat: 'obrona', roleLabel: 'Obrona dystansowa', w: 2, h: 3, hp: 460, armor: 6, maxLevel: 7, unlockWave: 1,
      cost: { wood: 35, stone: 30, gold: 25 }, solidForEnemy: true, solidForAlly: false, standOnTop: true, blocksSight: true, needsIronAtHighLvl: true,
      isTower: true, range: 17.5, damage: 27, fireInterval: 1.15,
      upgradePerks: {
        2: 'Wzmocniona baszta (+28% obr., +1.5 zasięgu)',
        3: 'Ciężkie groty (przebicie pancerza wrogów)',
        4: 'Podwójne strzelnice (strzela w 2 cele naraz!)',
        5: 'Ognista Baszta (ogniste strzały AOE + Podpalenie + światło!)',
        6: 'Baszta Królewska (3 cele naraz + ogień AOE + Podpalenie!)',
        7: 'Cytadela Strzelców (szybszy ogień + potężne salwy 3x AOE!)'
      },
      desc: 'Wysoka baszta ostrzeliwująca widocznych najeźdźców (naziemnych i latających). Na Poz. 5–7 podpala cele obszarowym ogniem!',
      tip: 'Pamiętaj, że kopuły wroga zatrzymują zwykłe strzały — wspieraj wieże Obeliskiem Runicznym.'
    },
    {
      id: 'tower_ballista', name: 'Balista Przeciwlotnicza', cat: 'obrona', roleLabel: 'Obrona P-Lot / P-Panc (Od Fali 7)', w: 2, h: 3, hp: 500, armor: 7, maxLevel: 7, unlockWave: 7,
      cost: { wood: 45, stone: 35, iron: 18, gold: 55 }, solidForEnemy: true, solidForAlly: false, standOnTop: true, blocksSight: true, needsIronAtHighLvl: true,
      isTower: true, isBallista: true, range: 22.0, damage: 58, fireInterval: 1.75, antiAirMult: 2.2, antiVehicleMult: 1.65,
      upgradePerks: {
        2: 'Wzmocniona cięciwa (+30% obr., +1.8 zasięgu)',
        3: 'Ciężkie harpuna-bełty (pełne przebicie pancerza)',
        4: 'Szybki naciąg (-20% czasu przeładowania)',
        5: 'Podwójne łoże (strzela w 2 balony lub pojazdy naraz!)',
        6: 'Gromowe bełty (przebijają kopuły z bonusem x1.8!)',
        7: 'Mistrzowska Balista Korony (maks. zasięg i ogień zaporowy!)'
      },
      desc: 'Ciężka wieża z wielką balistą namierzającą przede wszystkim balony, sterowce i maszyny oblężnicze (+120% obrażeń w lotnictwo!).',
      tip: 'Niezbędna od 8. fali, gdy na niebie pojawią się pierwsze Balony Bojowe i Sterowce.'
    },
    {
      id: 'tower_arcane', name: 'Obelisk Runiczny', cat: 'obrona', roleLabel: 'Niszczyciel Kopuł (Od Fali 8)', w: 2, h: 3, hp: 480, armor: 6, maxLevel: 7, unlockWave: 8,
      cost: { stone: 40, iron: 16, gold: 80 }, solidForEnemy: true, solidForAlly: false, standOnTop: false, blocksSight: false, needsIronAtHighLvl: true,
      isTower: true, isArcane: true, range: 19.5, damage: 46, fireInterval: 1.55, lightRadius: 7.5,
      upgradePerks: {
        2: 'Wzmocniony kryształ (+30% obr., +1.5 zasięgu)',
        3: 'Rezonans barier (x3.5 obrażeń w kopuły ochronne!)',
        4: 'Błyskawica łańcuchowa (razi 2 cele naraz!)',
        5: 'Fala czystej magii (obszarowy wybuch AOE + spowolnienie)',
        6: 'Kryształ Arkanów (razi 3 cele naraz + kruszy bariery!)',
        7: 'Serce Korony (x4.5 w kopuły + przebija barierę i rani cel w środku!)'
      },
      desc: 'Kryształowy obelisk miotający kule czystej magii, które ignorują pancerz i błyskawicznie rozbijają anty-strzeleckie kopuły wrogów!',
      tip: 'Na Poz. 7 kule nie tylko niszczą barierę (x4.5), ale też przebijają ją, raniąc bezpośrednio jej nosiciela.'
    },
    {
      id: 'spikes', name: 'Kolce obronne', cat: 'obrona', roleLabel: 'Pułapka frontowa', w: 1, h: 1, hp: 160, armor: 1, maxLevel: 7, unlockWave: 1,
      cost: { wood: 12, iron: 6 }, solidForEnemy: false, solidForAlly: false, rotatable: true, isSpikes: true, dps: 22, needsIronAtHighLvl: true,
      upgradePerks: {
        2: 'Hartowane ostrza (+35% DPS)',
        3: 'Gęsty rząd stalowych pali (+75% DPS)',
        4: 'Zatrute groty (Zatrucie DoT + spowolnienie 45% na 3s!)',
        5: 'Ogniste zasieki (Zatrucie + spowolnienie 50%)',
        6: 'Runiczne ciernie (przebijają pancerz + spowolnienie 55%)',
        7: 'Bariera Zagłady (maksymalny DPS, trucizna i paraliż szarży)'
      },
      desc: 'Ostre, kute zasieki. Na Poz. 4–7 zatruwają wrogów obrażeniami w czasie i spowalniają ich pod ostrzałem wież!',
      tip: 'Świetnie łączą się z Kładką-Zapadnią: wykop dół, postaw Kolce na dnie i przykryj zapadnią!'
    },
    {
      id: 'trap_pitfall', name: 'Kładka-Zapadnia', cat: 'obrona', roleLabel: 'Pułapka mostowa (Od Fali 2)', w: 1, h: 1, hp: 175, armor: 2, maxLevel: 5, unlockWave: 2,
      cost: { wood: 16, iron: 6 }, solidForEnemy: false, solidForAlly: false, standOnTop: true, isBridge: true, isPitfall: true,
      resetTime: 8.5, resetTimes: [8.5, 8.5, 7.0, 5.8, 4.6, 3.6],
      dropDamage: 46, dropDamages: [46, 46, 60, 76, 94, 115], needsIronAtHighLvl: true,
      upgradePerks: {
        2: 'Szybsze uzbrojenie (7.0s) + 60 obr. przy upadku',
        3: 'Stalowe zapadki (5.8s + spowolnienie 45% po upadku)',
        4: 'Ciężki mechanizm (4.6s + przebicie pancerza + spowolnienie 50%)',
        5: 'Królewska Zapadnia (3.6s + 115 obr. + paraliż 55%)'
      },
      desc: 'Kładka stawiana nad wykopanym rowem — bezpiecznie przepuszcza Twoich ludzi, ale otwiera się pod wrogami, wrzucając ich w dół!',
      tip: 'Wymaga pustego wykopu pod sobą (nie stawia się na wodzie ani na płaskiej trawie).'
    },
    {
      id: 'bridge_wood', name: 'Most drewniany', cat: 'przejscia', roleLabel: 'Kładka / Most', w: 1, h: 1, hp: 170, armor: 2, maxLevel: 5, unlockWave: 1,
      cost: { wood: 10 }, solidForEnemy: false, solidForAlly: false, standOnTop: true, isBridge: true,
      upgradePerks: {
        2: 'Stalowe barierki (+40% HP)',
        3: 'Kamienne sklepienie (odporny na ogień + pancerz)',
        4: 'Królewski most z lampionem (oświetla teren + HP)',
        5: 'Pancerny wiadukt (maksymalna wytrzymałość na bomby z powietrza)'
      },
      desc: 'Kładka stawiana w powietrzu między murami, nad wykopaną dziurą lub rzeką. Wymaga podparcia — po utracie podpór niepodparte przęsła zawalają się.',
      tip: 'Postacie chodzą po wierzchu mostu, a na lądzie mogą swobodnie przechodzić pod spodem!'
    },
    {
      id: 'stairs_wood', name: 'Schody drewniane', cat: 'przejscia', roleLabel: 'Komunikacja', w: 2, h: 2, hp: 150, armor: 1, maxLevel: 5, unlockWave: 1,
      cost: { wood: 14 }, solidForEnemy: false, solidForAlly: false, isStairs: true, standOnTop: true, rotatable: true,
      upgradePerks: {
        2: 'Stalowa poręcz (+40% HP)',
        3: 'Wzmocnione stopnie (+80% HP, +pancerz)',
        4: 'Złocona galeria (+120% HP)',
        5: 'Pancerne zejście (+165% HP, odporność na odłamki)'
      },
      desc: 'Dopasowane do wysokości murów — umożliwiają strzelcom wejście na blanki i mosty. Obrót kierunku: klawisz R.',
      tip: 'Stawiaj zawsze od wewnętrznej (lewej) strony muru.'
    },
    {
      id: 'stairs_stone', name: 'Schody kamienne', cat: 'przejscia', roleLabel: 'Komunikacja ciężka', w: 2, h: 2, hp: 350, armor: 5, maxLevel: 5, unlockWave: 1,
      cost: { stone: 18 }, solidForEnemy: false, solidForAlly: false, isStairs: true, standOnTop: true, rotatable: true,
      upgradePerks: {
        2: 'Barierka z kutej stali (+HP, +pancerz)',
        3: 'Złocone krawędzie (+HP, +pancerz)',
        4: 'Królewskie schody twierdzy (+HP)',
        5: 'Cytadelowe schody pancerne (maks. wytrzymałość)'
      },
      desc: 'Trwałe schody z żelazną barierką odporne na ogień Podpalaczy i bomby z balonów.',
      tip: 'Idealne do wielopoziomowych platform dla Łowców Nieba, Magów i Kanonierów.'
    },
    {
      id: 'torch_post', name: 'Pochodnia', cat: 'przejscia', roleLabel: 'Oświetlenie', w: 1, h: 1, hp: 70, armor: 0, maxLevel: 1, unlockWave: 1,
      cost: { wood: 6, gold: 4 }, solidForEnemy: false, solidForAlly: false, lightRadius: 7.2,
      desc: 'Żelazny koksownik rozświetlający ciemne tunele i mury. W ciemnych podziemiach górnicy stawiają je też automatycznie.',
      tip: 'Trwale rozprasza podziemną mgłę — pozwala szybko wypatrzeć tunele podkopywaczy i złoża kryształów.'
    },
    {
      id: 'mine_shaft', name: 'Szyb z drabiną', cat: 'przejscia', roleLabel: 'Automatyczny szyb górniczy',
      w: 1, h: 1, hp: 180, armor: 2, maxLevel: 1, autoOnly: true, unlockWave: 1,
      cost: {}, solidForEnemy: false, solidForAlly: false, isLadder: true, lightRadius: 4.5,
      desc: 'Drabina kopalniana stawiana i przedłużana automatycznie przez górników wyłącznie tam, gdzie jest potrzebna do wyjścia.',
      tip: 'Górnicy potrafią otwierać kolejne szyby, gdy stary dotrze do dna lub wody.'
    },
    {
      id: 'enemy_bridge', name: 'Most oblężniczy wroga', cat: 'przejscia', roleLabel: 'Konstrukcja wroga',
      w: 1, h: 1, hp: 180, armor: 1, maxLevel: 1, autoOnly: true, isEnemyStruct: true, unlockWave: 1,
      cost: {}, solidForEnemy: false, solidForAlly: false, standOnTop: true, isBridge: true,
      desc: 'Tymczasowa przeprawa z ciemnych bali postawiona przez Budowniczych Wroga nad rzeką lub wykopanym rowem.',
      tip: 'Twoi żołnierze rozbiją go przy okazji, gdy podejdą bardzo blisko lub wyślesz ich rozkazem „Idź tu”.'
    },
    {
      id: 'sawmill', name: 'Tartak', cat: 'kolonia', roleLabel: 'Produkcja drewna', w: 3, h: 2, hp: 260, armor: 2, maxLevel: 7, unlockWave: 1,
      cost: { gold: 85 }, solidForEnemy: false, solidForAlly: false, standOnTop: true, blocksSight: true, woodPerMin: 28, needsIronAtHighLvl: true,
      upgradePerks: {
        2: 'Większy skład bali (+42 drewna/min)',
        3: 'Podwójne piły tarczowe (+56 drewna/min)',
        4: 'Napęd parowy z kominem (+70 drewna/min)',
        5: 'Królewska Manufaktura (+84 drewna/min)',
        6: 'Huta Drzewna (+105 drewna/min)',
        7: 'Wielki Kombinat Korony (+128 drewna/min!)'
      },
      desc: 'Zmechanizowana piła i skład bali napędzający gospodarkę drzewną (do +128 drewna/min na Poz. 7!). Wolni Robotnicy podchodzą tu pracować.',
      tip: 'Bez Tartaku drewno przyrasta bardzo wolno — postaw go i ulepszaj jako priorytet.'
    },
    {
      id: 'house_cottage', name: 'Chata osadników', cat: 'kolonia', roleLabel: 'Mieszkalnictwo', w: 3, h: 2, hp: 280, armor: 2, maxLevel: 7, unlockWave: 1,
      cost: { wood: 35, stone: 12 }, solidForEnemy: false, solidForAlly: false, standOnTop: true, blocksSight: true, beds: 4, lightRadius: 4.0,
      upgradePerks: {
        2: 'Większe poddasze (6 łóżek)',
        3: 'Kamienna podmurówka + kominek (8 łóżek)',
        4: 'Dwór mieszczański (10 łóżek)',
        5: 'Szlachecka Rezydencja (12 łóżek +10 zł/min)',
        6: 'Kamienica Gildii (14 łóżek +18 zł/min)',
        7: 'Pałac Królewski (16 łóżek +28 zł/min!)'
      },
      desc: 'Ciepła chata zapewniająca 4 łóżka (+2 na każdy poziom, aż do 16 łóżek i podatków na Poz. 7).',
      tip: 'Ulepszaj chaty, aby powiększać armię pod późne fale 15–30.'
    },
    {
      id: 'farm_wheat', name: 'Farma zboża', cat: 'kolonia', roleLabel: 'Produkcja żywności', w: 3, h: 1, hp: 160, armor: 0, maxLevel: 7, unlockWave: 1,
      cost: { wood: 25, gold: 10 }, solidForEnemy: false, solidForAlly: false, foodPerMin: 22,
      upgradePerks: {
        2: 'Żyzne bruzdy (+45% plonów)',
        3: 'Strach na wróble (+90% plonów)',
        4: 'Złote ziarno (+135% plonów)',
        5: 'Wiatrak zbożowy (+180% plonów)',
        6: 'Królewskie spichlerze (+235% plonów)',
        7: 'Złote Łany Imperium (+300% plonów!)'
      },
      desc: 'Żyzne poletko zboża karmiące kolonię. Zapas powyżej 120 żywności aktywuje Dobrobyt (+10% tempa pracy całej osady)!',
      tip: 'Uważaj, aby żywność nie spadła do 0 (Głód spowalnia pracę o 15%).'
    },
    {
      id: 'barracks', name: 'Koszary gwardii', cat: 'kolonia', roleLabel: 'Wsparcie wojskowe', w: 3, h: 3, hp: 560, armor: 6, maxLevel: 7, unlockWave: 1,
      cost: { wood: 45, stone: 50, gold: 35 }, solidForEnemy: false, solidForAlly: false, standOnTop: true, blocksSight: true, healsAllies: true, needsIronAtHighLvl: true,
      upgradePerks: {
        2: 'Garnizon z proporcami (+21% ataku armii)',
        3: 'Lazaret polowy (+27% ataku + 1.5x leczenie)',
        4: 'Boczne wieżyczki (+33% ataku + szeroki lazaret)',
        5: 'Cytadela Gwardii (+39% ataku + 2x leczenie)',
        6: 'Akademia Wojenna (+46% ataku + 2.5x leczenie)',
        7: 'Wielka Kwatera Króla (+55% ataku + 3x leczenie!)'
      },
      desc: 'Garnizon leczący rannych żołnierzy w pobliżu i podnoszący siłę ataku całej armii (do +55% na Poz. 7!).',
      tip: 'Ranni obrońcy automatycznie wycofują się pod Koszary i wracają na front po wyleczeniu.'
    },
    {
      id: 'trap_mine_saper', name: 'Mina saperska', cat: 'dlc', roleLabel: 'Pułapka wybuchowa (DLC)', w: 1, h: 1, hp: 90, armor: 0, maxLevel: 1, unlockWave: 1,
      cost: { gold: 35, iron: 10 }, solidForEnemy: false, solidForAlly: false,
      isMine: true, blastDamage: 210, blastRadius: 4.0, dlcKey: 'game_saper_master',
      desc: 'Dodatek z Sapera: zakopany ładunek wybuchowy detonujący pod ciężkimi oddziałami, wiertnicami i kopułowcami.',
      tip: 'Eksplozja przebija pancerz i mocno uszkadza kopuły ochronne.'
    },
    {
      id: 'decor_king_statue', name: 'Posąg Króla', cat: 'dlc', roleLabel: 'Pomnik chwały (DLC)', w: 1, h: 2, hp: 360, armor: 5, maxLevel: 1, unlockWave: 1,
      cost: { stone: 25, gold: 40 }, solidForEnemy: false, solidForAlly: false,
      auraBoost: true, dlcKey: 'rank_tier_2',
      desc: 'Dodatek za rangę Srebro I+: złoty monument podnoszący szybkość pracy i walki wszystkich jednostek o 15%.',
      tip: 'Postaw go bezpiecznie w sercu osady, poza zasięgiem wrogich trebuszy i balonów.'
    },
    {
      id: 'decor_card_arch', name: 'Łuk Dworski', cat: 'dlc', roleLabel: 'Brama Triumfalna (DLC)', w: 2, h: 2, hp: 380, armor: 4, maxLevel: 1, unlockWave: 1,
      cost: { stone: 28, gold: 45 }, solidForEnemy: false, solidForAlly: false, standOnTop: true,
      goldKillAura: 0.12, lightRadius: 5.5, dlcKey: 'game_pasjans_master',
      desc: 'Dodatek z Pasjansa: królewski łuk triumfalny z herbami dworu, zwiększający nagrodę złota za każdego pokonanego wroga o +12%!',
      tip: 'Można przechodzić pod łukiem i stawiać strzelców na jego koronie.'
    }
  ]);

  const BLOCK_MAP = new Map(BLOCKS.map((b) => [b.id, b]));

  function computeBuildTimeSec(def) {
    if (!def || def.autoOnly) return 0;
    const area = Math.max(1, (def.w || 1) * (def.h || 1));
    const c = def.cost || {};
    const matSec = (c.wood || 0) * 0.075 + (c.stone || 0) * 0.14 + (c.iron || 0) * 0.22 + (c.gold || 0) * 0.045;
    return Number(clamp(1.8 + area * 1.4 + matSec, 2.5, 28.0).toFixed(1));
  }

  // =========================================================================
  // 3. KATALOG 19 JEDNOSTEK GRACZA (17 BAZOWYCH + 2 JEDNOSTKI DLC, POZ. 1–10)
  // =========================================================================
  const UNITS = Object.freeze([
    {
      id: 'worker', name: 'Robotnik', group: 'civil', roleLabel: 'Cywil · Budowniczy', unlockWave: 1,
      weaponName: 'młot', hp: 105, dmg: 9, armor: 1, range: 1.5, speed: 4.5,
      cost: { gold: 25, food: 15 },
      desc: 'Wznosi place budowy, naprawia mury, automatycznie zasypuje wyrwy po podkopywaczach, pracuje w Tartaku i pomaga kopać.',
      tip: 'Między falami sam łata groźne dziury na trasie marszu i tnie drewno przy Tartaku.'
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
      desc: 'Pracuje nieprzerwanie między falami — otwiera nowe szyby, stawia drabiny i pochodnie, wydobywając złoto, żelazo, miedź, węgiel i kryształy.',
      tip: 'Twoje ręczne zaznaczenia kopania (do 16 pól naraz, odznaczanie PPM) mają dla niego najwyższy priorytet.'
    },
    {
      id: 'knight', name: 'Rycerz', group: 'army', roleLabel: 'Armia · Tarczownik frontowy', unlockWave: 1,
      weaponName: 'miecz', hp: 245, dmg: 26, armor: 6, range: 1.8, speed: 4.7, isShieldUnit: true,
      cost: { gold: 50, iron: 8, food: 20 },
      desc: 'Staje w pierwszej linii formacji z uniesioną tarczą, przechwytując i blokując wrogie strzały oraz osłaniając strzelców za sobą!',
      tip: 'Wchodzi bezpośrednio w kopuły anty-strzeleckie wroga i rozbija ich nosicieli wręcz.'
    },
    {
      id: 'archer', name: 'Łucznik', group: 'army', roleLabel: 'Armia · Strzelec tylnej linii', unlockWave: 1,
      weaponName: 'łuk', hp: 130, dmg: 21, armor: 1, range: 13.5, speed: 4.9,
      cost: { gold: 45, wood: 15, food: 15 },
      desc: 'Zajmuje mury albo tylną linię formacji za plecami tarczowników. Może strzelać też do latających celów.',
      tip: 'W późnych falach jego strzały zatrzymują wrogie kopuły — łącz go z Magiem Bitewnym.'
    },
    {
      id: 'pikeman', name: 'Pikinier', group: 'army', roleLabel: 'Armia · 2. linia / Anty-kawaleria (Od Fali 2)', unlockWave: 2,
      weaponName: 'pika', hp: 215, dmg: 24, armor: 4, range: 2.8, speed: 4.6, antiHeavyMult: 1.8,
      cost: { gold: 55, wood: 18, iron: 8, food: 20 },
      desc: 'Walczy tuż za tarczownikami — długa pika (2.8 pola) zadaje +80% obrażeń kawalerii, wiertnicom oraz wszystkim pojazdom oblężniczym!',
      tip: 'W razie utraty tarczowników automatycznie wysuwa się na czoło formacji.'
    },
    {
      id: 'crossbowman', name: 'Kusznik Gwardii', group: 'army', roleLabel: 'Armia · Przebicie (Od Fali 3)', unlockWave: 3,
      weaponName: 'kusza', hp: 150, dmg: 31, armor: 3, range: 15.0, speed: 4.6, armorPierce: true,
      cost: { gold: 65, wood: 20, iron: 12, food: 20 },
      desc: 'Ciężkozbrojny strzelec tylnej linii z przebiciem pancerza. Jego bełty ignorują pawęże Tarczowników i pancerz kolosów.',
      tip: 'Wchodzi na mury i mosty albo trzyma tylny szereg formacji.'
    },
    {
      id: 'engineer', name: 'Inżynier Oblężniczy', group: 'army', roleLabel: 'Armia · Granaty / Budowa (Od Fali 4)', unlockWave: 4,
      weaponName: 'granat prochowy', hp: 165, dmg: 32, armor: 3, range: 10.5, speed: 4.5, splashRadius: 2.3, repairMult: 2.2, domeBreakerMult: 1.8,
      cost: { gold: 75, iron: 14, wood: 15, food: 20 },
      desc: 'Ciska wybuchowe granaty (+60% w maszyny i +80% w kopuły!), a w czasie pokoju buduje, naprawia i zasypuje wyrwy 2.2x szybciej!',
      tip: 'Granaty eksplodują na kopułach wroga, szybko rozbijając ich barierę.'
    },
    {
      id: 'commander', name: 'Dowódca', group: 'army', roleLabel: 'Armia · Oficer / Aura (Od Fali 4)', unlockWave: 4,
      weaponName: 'miecz oficerski', hp: 310, dmg: 30, armor: 8, range: 2.0, speed: 4.9, commandAura: true, isShieldUnit: true,
      cost: { gold: 95, iron: 16, food: 25 },
      desc: 'Oficer w ciężkiej zbroi ze sztandarem. Wzmacnia pobliskich sojuszników (+22% obr., +12% ruchu, +2 panc.) i rzuca Okrzyk Bojowy!',
      tip: 'Koordynuje formację zbrojną i prowadzi Wielki Kontratak po 30. fali.'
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
      weaponName: 'kolubryna', hp: 160, dmg: 44, armor: 2, range: 16.5, speed: 4.2, splashRadius: 2.6, domeBreakerMult: 2.1,
      cost: { gold: 115, iron: 24, wood: 15, food: 25 },
      desc: 'Strzela wybuchowymi kulami armatnimi (AOE, +50% w maszyny i +110% w kopuły ochronne wroga!).',
      tip: 'Ustaw go wysoko na murze lub moście — rozbija Tarany, Kopuły i zgrupowania piechoty.'
    },
    {
      id: 'sky_hunter', name: 'Łowca Nieba', group: 'army', roleLabel: 'Armia · Przeciwlotniczy (Od Fali 8)', unlockWave: 8,
      weaponName: 'długi łuk p-lot', hp: 175, dmg: 36, armor: 3, range: 19.0, speed: 5.0, armorPierce: true, antiAirMult: 2.4,
      cost: { gold: 100, wood: 28, iron: 16, food: 25 },
      desc: 'Wyspecjalizowany strzelec dalekiego zasięgu polujący na balony, szybowce i sterowce (+140% obrażeń w jednostki latające!).',
      tip: 'Priorytetowo zestrzeliwuje Balony Desantowe i Sterowce Bombowe zanim zrzucą ładunek.'
    },
    {
      id: 'battle_mage', name: 'Mag Bitewny', group: 'army', roleLabel: 'Armia · Łamacz Kopuł (Od Fali 9)', unlockWave: 9,
      weaponName: 'kostur arkanów', hp: 170, dmg: 42, armor: 3, range: 16.0, speed: 4.6, isArcane: true, armorPierce: true, splashRadius: 2.2, domeBreakerMult: 3.4,
      cost: { gold: 130, iron: 18, food: 25 },
      desc: 'Mistrz magii miotający wybuchowe kule arkanów! Jego zaklęcia przebijają pancerz i zadają x3.4 obrażeń wrogim kopułom ochronnym!',
      tip: 'Kluczowa kontra na Nosicieli Egidy, Archontów Kopuły i Arcymaga.'
    },
    {
      id: 'tunnel_warden', name: 'Strażnik Tuneli', group: 'army', roleLabel: 'Armia · Anty-Podkop (Od Fali 11)', unlockWave: 11,
      weaponName: 'młot górniczy', hp: 360, dmg: 40, armor: 10, range: 2.1, speed: 4.9, antiBurrowerMult: 2.3, antiHeavyMult: 1.5, isShieldUnit: true,
      cost: { gold: 120, iron: 24, food: 25 },
      desc: 'Ciężki obrońca polujący na Kretowców, Rozbijaczy Tuneli i Wiertnice (+130% obrażeń w podkopywaczy i +50% w pojazdy)!',
      tip: 'Automatycznie schodzi do wykopanych tuneli lub przechwytuje podkopywaczy na tyłach osady.'
    },
    {
      id: 'crown_champion', name: 'Czempion Korony', group: 'army', roleLabel: 'Armia · Legenda Endgame (Od Fali 16)', unlockWave: 16,
      weaponName: 'ostrze króla', hp: 560, dmg: 56, armor: 14, range: 2.3, speed: 5.2, isShieldUnit: true, auraHeal: true, armorPierce: true,
      cost: { gold: 210, iron: 36, food: 40 },
      desc: 'Najpotężniejszy wojownik Królestwa! Przebija pancerz, blokuje strzały, leczy sojuszników i stawia czoła Tytanom oraz Imperatorowi na falach 20–30!',
      tip: 'Warto ulepszać go do Poz. 8–10 na finałowe bitwy 25–30.'
    },
    {
      id: 'dlc_mine_sapper', name: 'Weteran Saperów', group: 'army', roleLabel: 'Armia · DLC Saper (Bomba / Budowa)', unlockWave: 1, dlcKey: 'game_saper_master',
      weaponName: 'ładunek prochowy', hp: 205, dmg: 38, armor: 4, range: 11.5, speed: 4.7, splashRadius: 2.6, repairMult: 2.5, domeBreakerMult: 2.2,
      cost: { gold: 80, iron: 14, food: 20 },
      desc: 'Dodatek z Sapera: ciska ciężkie ładunki prochowe (+120% w kopuły, +60% w maszyny, podpala cele) i buduje/naprawia 2.5x szybciej!',
      tip: 'Dostępny od 1. fali dla graczy, którzy zdobyli osiągnięcie w Saperze.'
    },
    {
      id: 'dlc_royal_bannerman', name: 'Chorąży Dworu', group: 'army', roleLabel: 'Armia · DLC Złoto I (Sztandar)', unlockWave: 1, dlcKey: 'rank_tier_3',
      weaponName: 'sztandar króla', hp: 295, dmg: 25, armor: 7, range: 2.1, speed: 4.9, commandAura: true, isShieldUnit: true,
      cost: { gold: 85, iron: 12, food: 22 },
      desc: 'Dodatek za rangę Złoto I+: królewski chorąży z tarczą i sztandarem, dający aurę wsparcia oraz okrzyk bojowy od 1. fali!',
      tip: 'Świetnie wzmacnia wczesną piechotę i łuczników zanim odblokujesz Dowódcę.'
    },
    {
      id: 'merc_berserker', name: 'Najemnik: Berserker', group: 'merc', roleLabel: 'Najemnik · Szturm (60s)', unlockWave: 1,
      weaponName: 'topór', hp: 380, dmg: 48, armor: 5, range: 1.9, speed: 5.6,
      cost: { gold: 75 }, contractSec: 60,
      desc: 'Natychmiastowe wsparcie (nawet podczas fali) na 60s. Rozbija Tarany, Wiertnice, Nosicieli Kopuł i Katapulty.',
      tip: 'Nie zajmuje łóżek w chatach — idealna rezerwa kryzysowa.'
    },
    {
      id: 'merc_crossbow', name: 'Najemnik: Kusznik', group: 'merc', roleLabel: 'Najemnik · Przebicie (60s)', unlockWave: 1,
      weaponName: 'ciężka kusza', hp: 195, dmg: 42, armor: 3, range: 16.5, speed: 5.2, armorPierce: true, antiAirMult: 1.5,
      cost: { gold: 80 }, contractSec: 60,
      desc: 'Elitarny strzelec najemny z przebiciem pancerza i bonusem +50% w lotnictwo na 60s.',
      tip: 'Dostępny awaryjnie w trakcie każdego oblężenia.'
    }
  ]);

  const UNIT_MAP = new Map(UNITS.map((u) => [u.id, u]));

  const UNIT_NAMES = Object.freeze([
    'Marek', 'Janek', 'Bolesław', 'Wacław', 'Dobromir', 'Zawisza', 'Mieszko', 'Kazimierz',
    'Wojciech', 'Stanisław', 'Leszek', 'Gniewko', 'Bogdan', 'Siemowit', 'Radek', 'Tomek'
  ]);

  // =========================================================================
  // 4. KATALOG 47 TYPÓW WROGÓW (KOPUŁY, PODKOPYWACZE, LOTNICTWO, BOSSOWIE)
  // =========================================================================
  const ENEMY_CATALOG = Object.freeze([
    {
      id: 'raider', name: 'Rozbójnik', categoryLabel: 'Lekka piechota',
      hp: 90, dmg: 14, armor: 1, arrowResist: 0, speed: 3.4, range: 1.4, structMult: 1.1, reward: 12, minWave: 1,
      desc: 'Szybki najeźdźca uzbrojony w miecz. W głównej fali posuwa się w osłonie maszyn oblężniczych.',
      roleTip: 'Szturm frontalny i osłona Budowniczych oraz Taranów.',
      counterTip: 'Łatwy cel dla Łuczników, Wież i Kolców przed murem.'
    },
    {
      id: 'enemy_builder', name: 'Budowniczy Wroga', categoryLabel: 'Saper mostowy',
      hp: 135, dmg: 10, armor: 3, arrowResist: 0.15, speed: 3.4, range: 1.4, structMult: 0.9, reward: 28, isBridgeBuilder: true, minWave: 2,
      desc: 'Zatrzymuje się przed rzeką lub wykopanym rowem i klocek po klocku buduje trwały most dla całej armii wroga!',
      roleTip: 'Mostuje rzeki oraz suche wykopane dziury dla ciężkich maszyn.',
      counterTip: 'Zdejmij go z dystansu zanim ukończy przeprawę!'
    },
    {
      id: 'shieldbearer', name: 'Tarczownik', categoryLabel: 'Ciężka piechota',
      hp: 175, dmg: 13, armor: 7, arrowResist: 0.58, speed: 2.5, range: 1.4, structMult: 1.0, reward: 20, minWave: 2,
      desc: 'Zbrojny w wielką stalową pawęż, która odbija aż 58% obrażeń od zwykłych strzał.',
      roleTip: 'Osłania Budowniczych i natarcie przed ostrzałem z wież.',
      counterTip: 'Kusznik Gwardii (przebicie), Mag Bitewny, Inżynier lub Rycerze.'
    },
    {
      id: 'climber', name: 'Drabiniarz', categoryLabel: 'Szturmowiec murów',
      hp: 82, dmg: 16, armor: 1, arrowResist: 0, speed: 3.9, range: 1.4, structMult: 0.9, reward: 16, minWave: 2,
      desc: 'Zwinny najemnik z hakiem i drabiną na plecach. Potrafi wspinać się po murach do 3 kafelków wysokości!',
      roleTip: 'Omija Twoje mury górą, aby zaatakować strzelców.',
      counterTip: 'Pikinierzy lub Rycerze za murem oraz gęsty ogień wież.'
    },
    {
      id: 'archer_enemy', name: 'Łucznik Wroga', categoryLabel: 'Strzelec dystansowy',
      hp: 78, dmg: 13, armor: 0, arrowResist: 0, speed: 3.2, range: 11.5, structMult: 0.6, reward: 18, minWave: 2,
      desc: 'Szuka czystej linii wzroku i prowadzi ogień do Twoich obrońców stojących na murach oraz przed bramą.',
      roleTip: 'Osłabia garnizon i osłania pojazdy.',
      counterTip: 'Tarczownicy (Rycerze/Paladyni) z przodu formacji przechwytują jego strzały!'
    },
    {
      id: 'sapper', name: 'Saper Wroga', categoryLabel: 'Wyburzacz murów',
      hp: 115, dmg: 20, armor: 2, arrowResist: 0.1, speed: 3.1, range: 1.5, structMult: 2.6, reward: 22, minWave: 3, explodeOnDeath: true,
      desc: 'Niesie beczkę prochu prosto pod Twoje mury. Zadaje ogromne obrażenia budowlom i wybucha przy śmierci!',
      roleTip: 'Wybija wyłomy w palisadach i bramach.',
      counterTip: 'Zestrzel go z daleka zanim dobiegnie pod sam mur!'
    },
    {
      id: 'wolf_rider', name: 'Wilczy Jeździec', categoryLabel: 'Szybka kawaleria',
      hp: 125, dmg: 18, armor: 2, arrowResist: 0.15, speed: 5.5, range: 1.6, structMult: 1.0, reward: 24, isCavalry: true, minWave: 3,
      desc: 'Błyskawiczny jeździec na wielkim wilku, wyrywający naprzód przed główną falą.',
      roleTip: 'Błyskawiczne rajdy i wyłapywanie wysuniętych żołnierzy.',
      counterTip: 'Pikinier (+80% przeciw kawalerii!) oraz Kolce przed bramą.'
    },
    {
      id: 'ram', name: 'Taran Oblężniczy', categoryLabel: 'Pojazd oblężniczy',
      hp: 430, dmg: 46, armor: 9, arrowResist: 0.50, speed: 2.1, range: 1.7, structMult: 3.6, reward: 55, isVehicle: true, minWave: 3,
      desc: 'Jedzie na czele natarcia jako taran i osłona! Zadaszenie odbija połowę strzał, a uderzenia kruszą mury.',
      roleTip: 'Prowadzi natarcie i rozbija bramy oraz mury.',
      counterTip: 'Pikinierzy, Inżynierowie, Kanonierzy albo Balista.'
    },
    {
      id: 'heavy_crossbow', name: 'Ciężki Kusznik Wroga', categoryLabel: 'Strzelec przeciwpancerny',
      hp: 115, dmg: 22, armor: 3, arrowResist: 0.1, speed: 2.8, range: 13.0, structMult: 0.7, reward: 26, armorPierce: true, minWave: 4,
      desc: 'Elitarny kusznik maszerujący za Taranami. Jego ciężkie bełty przebijają aż 60% pancerza!',
      roleTip: 'Eliminuje ciężko opancerzonych obrońców przy bramie.',
      counterTip: 'Kusznicy na murach, Kanonierzy oraz granaty Inżyniera.'
    },
    {
      id: 'pyromancer', name: 'Podpalacz', categoryLabel: 'Miotacz ognia',
      hp: 96, dmg: 19, armor: 1, arrowResist: 0, speed: 3.1, range: 9.5, structMult: 2.0, reward: 26, minWave: 4,
      desc: 'Rzuca płonące butelki z oliwą (AOE + Podpalenie) — błyskawicznie pali drewniane palisady, tartaki i stłoczoną piechotę!',
      roleTip: 'Niszczy drewniane umocnienia i podpala grupy obrońców.',
      counterTip: 'Zastąp palisady kamiennymi murami i zdejmuj Podpalaczy z dystansu.'
    },
    {
      id: 'catapult', name: 'Katapulta (Onager)', categoryLabel: 'Pojazd artyleryjski',
      hp: 265, dmg: 46, armor: 4, arrowResist: 0.25, speed: 1.7, range: 18.0, structMult: 2.2, reward: 65, isVehicle: true, minWave: 4,
      desc: 'Machina oblężnicza miotająca wysokim łukiem ponad murami płonące głazy w Twoje wieże i mury.',
      roleTip: 'Ciągły ostrzał artyleryjski z daleka.',
      counterTip: 'Wyślij przez bramę Rycerzy, Pikinierów albo użyj Balisty.'
    },
    {
      id: 'war_shaman', name: 'Szaman Wojenny', categoryLabel: 'Uzdrowiciel wroga',
      hp: 135, dmg: 11, armor: 2, arrowResist: 0.15, speed: 2.9, range: 7.5, structMult: 0.5, reward: 34, isHealer: true, minWave: 5,
      desc: 'Trzyma się za plecami najeźdźców i regularnie rzuca falę leczącą pobliskich wrogów (+42 HP wszystkim)!',
      roleTip: 'Utrzymuje przy życiu kolosów, maszyny i Bossów.',
      counterTip: 'Cel priorytetowy dla Kuszników, Magów i Kanonierów.'
    },
    {
      id: 'siege_tower', name: 'Wieża Oblężnicza', categoryLabel: 'Ciężki pojazd szturmowy',
      hp: 580, dmg: 26, armor: 10, arrowResist: 0.62, speed: 1.65, range: 1.8, structMult: 1.8, reward: 85, isVehicle: true, minWave: 5, carriesTroops: 3,
      desc: 'Gigantyczna, okuta żelazem wieża na kołach. Gdy dojedzie pod mur lub padnie, wysadza 3 szturmowców!',
      roleTip: 'Przewozi szturmowców pod sam mur przez grad strzał.',
      counterTip: 'Balista, Kanonierzy, Inżynierowie i Pikinierzy.'
    },
    {
      id: 'juggernaut', name: 'Ciężki Młot', categoryLabel: 'Opancerzony kolos',
      hp: 340, dmg: 32, armor: 11, arrowResist: 0.52, speed: 2.0, range: 1.7, structMult: 2.1, reward: 48, minWave: 6,
      desc: 'Wielki wojownik w czarnej zbroi płytowej z dwuręcznym młotem. Ogromny pancerz tłumi zwykłe strzały.',
      roleTip: 'Kruszy bramy, mury i pierwszą linię Twoich żołnierzy.',
      counterTip: 'Kusznicy Gwardii, Magowie Bitewni, Kanonierzy i Paladyni.'
    },
    {
      id: 'boss', name: 'Wódz Oblężenia', categoryLabel: 'BOSS (Fala 5 / 10)',
      hp: 820, dmg: 44, armor: 8, arrowResist: 0.28, speed: 2.5, range: 1.9, structMult: 2.3, reward: 145, isBoss: true, minWave: 5,
      desc: 'Potężny wódz najeźdźców w rogatym hełmie. Dzierży wielki topór kruszący tarcze i kamienne mury.',
      roleTip: 'Prowadzi wczesne oblężenia na Tron Króla.',
      counterTip: 'Dowódca + Paladyni + Kanonierzy i ulepszone wieże.'
    },
    {
      id: 'aegis_bearer', name: 'Nosiciel Egidy', categoryLabel: 'Kopuła anty-strzelecka',
      hp: 210, dmg: 12, armor: 5, arrowResist: 0.35, speed: 2.4, range: 1.5, structMult: 0.8, reward: 52,
      domeHp: 280, domeRadius: 4.5, domeRegenDelay: 9.0, minWave: 7,
      desc: 'Generuje błękitną KOPUŁĘ OCHRONNĄ (promień 4.5 pola), która pochłania strzały i bełty lecące w niego oraz wszystkich sojuszników w środku!',
      roleTip: 'Neutralizuje spam łuczników i wież łuczniczych gracza.',
      counterTip: 'Obelisk Runiczny (x3.5 obr. w kopułę!), Mag Bitewny, Kanonier albo wypad piechoty wręcz!'
    },
    {
      id: 'dome_archon', name: 'Archont Kopuły', categoryLabel: 'Wielka Kopuła (Endgame)',
      hp: 360, dmg: 22, armor: 8, arrowResist: 0.45, speed: 2.1, range: 10.5, structMult: 1.0, reward: 88,
      domeHp: 620, domeRadius: 6.2, domeRegenDelay: 7.5, isMagicRanged: true, minWave: 14,
      desc: 'Potężny mag bitewny wroga otaczający pół armii ogromną kopułą (6.2 pola), która blokuje strzały i regeneruje się po rozbiciu!',
      roleTip: 'Osłania ciężkie natarcie przed ogniem z murów i ciska mroczne kule.',
      counterTip: 'Skup ogień Obelisków Runicznych, Magów Bitewnych albo wyślij Czempiona Korony do środka kopuły!'
    },
    {
      id: 'iron_bastion_wagon', name: 'Wóz Bastionu (Kopuła)', categoryLabel: 'Opancerzony Generator Kopuły',
      hp: 760, dmg: 30, armor: 13, arrowResist: 0.65, speed: 1.55, range: 1.8, structMult: 2.2, reward: 125,
      isVehicle: true, domeHp: 850, domeRadius: 6.8, domeRegenDelay: 8.0, minWave: 21,
      desc: 'Pancerny wóz oblężniczy z kryształowym generatorem! Tworzy gigantyczną kopułę anty-strzelecką o ogromnej wytrzymałości.',
      roleTip: 'Mobilna forteca przeprowadzająca armię pod same mury.',
      counterTip: 'Obelisk Runiczny + Mag Bitewny + Balista Poz. 6 + Pikinierzy wręcz.'
    },
    {
      id: 'mole_sapper', name: 'Kretowiec Saper', categoryLabel: 'Podkopywacz tuneli',
      hp: 155, dmg: 22, armor: 4, arrowResist: 0.2, speed: 3.1, range: 1.5, structMult: 1.8, reward: 44,
      isBurrower: true, burrowDepth: 4, burrowDigSpeed: 1.5, minWave: 9,
      desc: 'Wkopuje się pod ziemię przed Twoimi murami, drąży tunel głęboko pod fortyfikacjami i wychodzi prosto za plecami strzelców lub w sercu osady!',
      roleTip: 'Omija mury i kolce pod ziemią, niszcząc gospodarkę i strzelców z tyłu.',
      counterTip: 'Strażnik Tuneli (+130% obr. w podkopywaczy!) oraz Rycerze pilnujący tyłów.'
    },
    {
      id: 'tunnel_breaker', name: 'Rozbijacz Tuneli', categoryLabel: 'Ciężki Podkopywacz',
      hp: 295, dmg: 34, armor: 8, arrowResist: 0.35, speed: 2.7, range: 1.6, structMult: 2.4, reward: 68,
      isBurrower: true, burrowDepth: 5, burrowDigSpeed: 2.2, explodeOnDeath: true, minWave: 15,
      desc: 'Opancerzony górnik szturmowy błyskawicznie drążący głębokie tunele pod murami. Wybucha przy śmierci!',
      roleTip: 'Otwiera głębokie podkopy prosto pod Zamek i Koszary.',
      counterTip: 'Strażnik Tuneli + Mag Bitewny oraz dobrze oświetlone podziemia.'
    },
    {
      id: 'drill_engine', name: 'Wiertnica Oblężnicza', categoryLabel: 'Maszyna Podziemna',
      hp: 680, dmg: 52, armor: 12, arrowResist: 0.55, speed: 1.9, range: 1.8, structMult: 3.8, reward: 120,
      isVehicle: true, isBurrower: true, burrowDepth: 5, burrowDigSpeed: 3.2, carriesTroops: 3, minWave: 19,
      desc: 'Żelazny kret mechaniczny! Przewierca się pod murem i po wynurzeniu na tyłach wysadza 3 szturmowców!',
      roleTip: 'Przełamuje każdą linię murów dołem i desantuje załogę w wiosce.',
      counterTip: 'Strażnik Tuneli + Pikinierzy + Czempion Korony przy Zamku.'
    },
    {
      id: 'war_balloon', name: 'Balon Bojowy', categoryLabel: 'Jednostka latająca',
      hp: 210, dmg: 30, armor: 2, arrowResist: 0.15, speed: 2.4, range: 3.0, structMult: 2.0, reward: 46,
      isFlying: true, flyAltitude: 6.2, bombInterval: 2.9, minWave: 8,
      desc: 'Leci wysoko ponad murami, fosami i piechotą wręcz, zrzucając wybuchowe bomby prosto na Twoje budynki i strzelców!',
      roleTip: 'Omija linię murów górą i bombarduje osadę.',
      counterTip: 'Balista Przeciwlotnicza (+120% w lotnictwo!) oraz Łowca Nieba (+140%!).'
    },
    {
      id: 'sky_glider', name: 'Lotniarz Szturmowy', categoryLabel: 'Szybkie lotnictwo',
      hp: 135, dmg: 22, armor: 1, arrowResist: 0.1, speed: 4.5, range: 8.5, structMult: 1.0, reward: 36,
      isFlying: true, flyAltitude: 5.0, isAirRanged: true, minWave: 10,
      desc: 'Błyskawiczny szybownik ostrzeliwujący strzelców na murach i wieżach z powietrza!',
      roleTip: 'Szybkie rajdy powietrzne na niechronione dachy i wieże.',
      counterTip: 'Łowca Nieba, Balista Przeciwlotnicza oraz ulepszone Wieże Łucznicze.'
    },
    {
      id: 'drop_balloon', name: 'Balon Desantowy', categoryLabel: 'Transport powietrzny',
      hp: 310, dmg: 18, armor: 4, arrowResist: 0.25, speed: 2.2, range: 2.5, structMult: 1.2, reward: 64,
      isFlying: true, flyAltitude: 6.8, carriesTroops: 3, dropPastWall: true, minWave: 13,
      desc: 'Przelatuje nad Twoimi murami i zrzuca na tyły kolonii 3 elitarnych szturmowców!',
      roleTip: 'Przerzuca piechotę wroga za linię Twoich fortyfikacji.',
      counterTip: 'Zestrzel go Balistą lub Łowcami Nieba zanim doleci nad Twoje mury!'
    },
    {
      id: 'bomb_zeppelin', name: 'Sterowiec Bombowy', categoryLabel: 'Ciężki bombowiec',
      hp: 560, dmg: 54, armor: 7, arrowResist: 0.38, speed: 1.75, range: 3.5, structMult: 2.8, reward: 105,
      isFlying: true, isVehicle: true, flyAltitude: 7.4, bombInterval: 2.4, minWave: 17,
      desc: 'Wielki, opancerzony sterowiec zrzucający potężne salwy bomb burzących kamienne mury i wieże!',
      roleTip: 'Ciężkie bombardowanie z powietrza trudne do strącenia zwykłym łukiem.',
      counterTip: 'Ulepszona Balista Poz. 4–7 oraz oddział Łowców Nieba.'
    },
    {
      id: 'sky_raider', name: 'Podniebny Mag', categoryLabel: 'Lotnictwo magiczne',
      hp: 250, dmg: 32, armor: 3, arrowResist: 0.25, speed: 3.5, range: 11.0, structMult: 1.5, reward: 62,
      isFlying: true, flyAltitude: 6.0, isAirRanged: true, isMagicRanged: true, minWave: 18,
      desc: 'Latający czarownik miotający z powietrza mroczne kule w wieże, Balisty i strzelców!',
      roleTip: 'Niszczy Twoją obronę przeciwlotniczą z dużego dystansu.',
      counterTip: 'Łowca Nieba (większy zasięg) oraz Obelisk Runiczny.'
    },
    {
      id: 'sky_dreadnought', name: 'Podniebny Pancernik', categoryLabel: 'Latająca Forteca (Endgame)',
      hp: 1150, dmg: 68, armor: 12, arrowResist: 0.55, speed: 1.4, range: 6.5, structMult: 3.0, reward: 185,
      isFlying: true, isVehicle: true, flyAltitude: 7.8, bombInterval: 2.0, carriesTroops: 4, domeHp: 450, domeRadius: 4.2, domeRegenDelay: 11.0, minWave: 23,
      desc: 'Monstrualny okręt powietrzny z własną kopułą ochronną, bombami i załogą 4 desantowców!',
      roleTip: 'Ostateczne zagrożenie z powietrza na falach 23–30.',
      counterTip: 'Obelisk Runiczny (zdejmie kopułę) + Balisty Poz. 5–7 + Łowcy Nieba!'
    },
    {
      id: 'war_boar', name: 'Dzik Bojowy', categoryLabel: 'Taranująca kawaleria',
      hp: 240, dmg: 26, armor: 5, arrowResist: 0.25, speed: 4.8, range: 1.6, structMult: 2.1, reward: 36, isCavalry: true, minWave: 8,
      desc: 'Ciężko opancerzony jeździec na wielkim dziku, który taranuje palisady i pierwszą linię piechoty.',
      roleTip: 'Szybkie przełamanie przedpola i rozbicie formacji.',
      counterTip: 'Pikinierzy (+80% w kawalerię) i zatrute Kolce Poz. 4+.'
    },
    {
      id: 'bomb_runner', name: 'Biegacz z Prochem', categoryLabel: 'Szybki samobójca',
      hp: 85, dmg: 28, armor: 0, arrowResist: 0, speed: 5.4, range: 1.4, structMult: 3.2, reward: 26, explodeOnDeath: true, minWave: 9,
      desc: 'Błyskawicznie sprintuje z zapalonym ładunkiem prosto pod bramy, wieże i gęste zgrupowania obrońców!',
      roleTip: 'Wymusza szybkie zdjęcie zanim wybuchnie w Twojej formacji.',
      counterTip: 'Wieże Łucznicze Poz. 4+, zatrute Kolce i Łucznicy.'
    },
    {
      id: 'assassin', name: 'Skrytobójca', categoryLabel: 'Łowca strzelców',
      hp: 145, dmg: 38, armor: 2, arrowResist: 0.40, speed: 5.2, range: 1.5, structMult: 0.8, reward: 42, armorPierce: true, canClimb: true, minWave: 10,
      desc: 'Wspina się po murach jak Drabiniarz, unika 40% strzał i zadaje zabójcze ciosy przebijające pancerz!',
      roleTip: 'Wdziera się na mury, by wyeliminować Kuszników, Magów i Łowców Nieba.',
      counterTip: 'Czujni Rycerze/Paladyni, Obelisk Runiczny i Kanonierzy.'
    },
    {
      id: 'iron_ram', name: 'Żelazny Taran', categoryLabel: 'Opancerzony Taran',
      hp: 780, dmg: 66, armor: 14, arrowResist: 0.72, speed: 1.85, range: 1.8, structMult: 4.2, reward: 95, isVehicle: true, minWave: 11,
      desc: 'Całkowicie okuty żelazem taran, który odbija aż 72% strzał i miażdży nawet ulepszone kamienne mury!',
      roleTip: 'Bezwzględny niszczyciel murów odporny na zwykły ostrzał.',
      counterTip: 'Balista, Kanonierzy, Pikinierzy i Magowie Bitewni.'
    },
    {
      id: 'armored_lancer', name: 'Pancerny Kopijnik', categoryLabel: 'Ciężka kawaleria',
      hp: 290, dmg: 36, armor: 9, arrowResist: 0.40, speed: 5.0, range: 2.2, structMult: 1.3, reward: 50, isCavalry: true, armorPierce: true, minWave: 11,
      desc: 'Elitarny jeździec w zbroi płytowej z długą kopią przebijającą pancerz piechoty.',
      roleTip: 'Przełamuje ciężką pierwszą linię szarżą z daleka.',
      counterTip: 'Pikinierzy (kontra na kawalerię!), Kolce Poz. 4+ i Kusznicy.'
    },
    {
      id: 'plague_thrower', name: 'Miotacz Zarazy', categoryLabel: 'Alchemik obszarowy',
      hp: 175, dmg: 26, armor: 2, arrowResist: 0.1, speed: 2.9, range: 10.5, structMult: 1.2, reward: 44, minWave: 11,
      desc: 'Rzuca kolby z trucizną raniące i zatruwające (DoT) wszystkich stłoczonych obrońców przy bramie i na murach.',
      roleTip: 'Kara za brak leczenia i zbyt ciasne zgrupowanie piechoty.',
      counterTip: 'Paladyni + Dowódca (leczenie) oraz szybki ostrzał Kuszników.'
    },
    {
      id: 'berserker_enemy', name: 'Szałowy Berserker', categoryLabel: 'Szturmowiec furii',
      hp: 260, dmg: 44, armor: 4, arrowResist: 0.15, speed: 4.5, range: 1.6, structMult: 1.7, reward: 46, minWave: 11,
      desc: 'Pędzi z dwoma toporami z ogromną prędkością, tnąc bramy i pierwszą linię obrony.',
      roleTip: 'Błyskawiczny napór fizyczny wspierany przez kopuły.',
      counterTip: 'Zatrute Kolce Poz. 4+, ściana tarcz i Kanonierzy.'
    },
    {
      id: 'trebuchet', name: 'Trebusz Oblężniczy', categoryLabel: 'Super-Artyleria',
      hp: 460, dmg: 78, armor: 6, arrowResist: 0.35, speed: 1.35, range: 24.0, structMult: 3.0, reward: 110, isVehicle: true, minWave: 12,
      desc: 'Kolosalna machina z przeciwwagą miotająca głazy na 24 pola — spoza zasięgu zwykłych Łuczników i Wież!',
      roleTip: 'Zmusza gracza do wypadu poza mury lub budowy Balist.',
      counterTip: 'Wypad Rycerzy/Czempiona rozkazem „Idź tu” albo Balista Poz. 3+!'
    },
    {
      id: 'tower_shield_elite', name: 'Gwardzista Pawężnik', categoryLabel: 'Ściana Anty-Strzelecka',
      hp: 380, dmg: 22, armor: 12, arrowResist: 0.82, speed: 2.1, range: 1.5, structMult: 1.1, reward: 52, minWave: 12,
      desc: 'Niesie gigantyczną stalową pawęż odbijającą aż 82% zwykłych strzał!',
      roleTip: 'Praktycznie niewrażliwy na podstawowych Łuczników.',
      counterTip: 'Mag Bitewny, Kusznik Gwardii (przebicie), Kanonier i walka wręcz.'
    },
    {
      id: 'banner_orc', name: 'Chorąży Hordy', categoryLabel: 'Oficer Wroga (Aura)',
      hp: 290, dmg: 24, armor: 7, arrowResist: 0.25, speed: 2.8, range: 1.6, structMult: 1.2, reward: 58, enemyAura: true, minWave: 12,
      desc: 'Niesie krwawy sztandar wzmacniający wszystkich wrogów w promieniu 6 pól (+25% prędkości i +25% obrażeń)!',
      roleTip: 'Przyspiesza ciężkie maszyny i piechotę wroga.',
      counterTip: 'Cel priorytetowy dla Magów, Kuszników i Balist!'
    },
    {
      id: 'sniper_enemy', name: 'Strzelec Wyborowy', categoryLabel: 'Snajper dalekiego zasięgu',
      hp: 165, dmg: 38, armor: 3, arrowResist: 0.15, speed: 2.7, range: 18.0, structMult: 0.8, reward: 48, armorPierce: true, minWave: 13,
      desc: 'Prowadzi celny ogień z 18 pól, przebijając pancerz Twoich strzelców na murach i Dowódcy!',
      roleTip: 'Kontruje wysuniętych Łuczników i Kuszników.',
      counterTip: 'Balista, Łowca Nieba (19 pól zasięgu) lub szarża piechoty.'
    },
    {
      id: 'spear_breaker', name: 'Łamacz Tarcz', categoryLabel: 'Anty-Piechota',
      hp: 290, dmg: 36, armor: 7, arrowResist: 0.25, speed: 3.1, range: 2.0, structMult: 1.5, reward: 48, armorPierce: true, minWave: 13,
      desc: 'Specjalista od rozbijania formacji tarczowników — jego broń ignoruje 60% pancerza Rycerzy i Paladynów!',
      roleTip: 'Przełamuje ciężką linię frontu przed bramą.',
      counterTip: 'Zdejmij go z dystansu zanim dotrze do Twoich tarczowników.'
    },
    {
      id: 'war_mage', name: 'Mroczny Mag', categoryLabel: 'Czarownik Oblężniczy',
      hp: 230, dmg: 40, armor: 4, arrowResist: 0.30, speed: 2.8, range: 13.5, structMult: 1.9, reward: 64, isMagicRanged: true, minWave: 14,
      desc: 'Ciska potężne wybuchowe kule ciemnej energii przebijające tarcze i raniące grupy obrońców oraz mury!',
      roleTip: 'Niszczy zwartą formację obrońców magicznym AOE.',
      counterTip: 'Zdejmij go szybko Magiem Bitewnym, Kusznikiem lub Balistą.'
    },
    {
      id: 'war_cannon', name: 'Armata Oblężnicza', categoryLabel: 'Ciężka Artyleria Prochowa',
      hp: 520, dmg: 85, armor: 8, arrowResist: 0.42, speed: 1.5, range: 21.0, structMult: 3.5, reward: 120, isVehicle: true, minWave: 16,
      desc: 'Masywna kolubryna wroga strzelająca płaskim, szybkim torem w mury i wieże z potężnym wybuchem!',
      roleTip: 'Kruszy nawet Mury Poz. 5–7 z bezpiecznej odległości.',
      counterTip: 'Szarża Czempiona/Rycerzy + ogień Balisty.'
    },
    {
      id: 'executioner', name: 'Kat Oblężniczy', categoryLabel: 'Elitarny Zabójca',
      hp: 460, dmg: 64, armor: 10, arrowResist: 0.35, speed: 2.6, range: 1.9, structMult: 2.4, reward: 78, armorPierce: true, minWave: 16,
      desc: 'Olbrzym z katowskim toporem zadający śmiertelne, przeciwpancerne ciosy w walce wręcz.',
      roleTip: 'Szybko eliminuje pojedynczych obrońców i rozbija bramy.',
      counterTip: 'Zatrute kolce, spowolnienie Obelisku i skoncentrowany ogień.'
    },
    {
      id: 'necromancer', name: 'Nekromanta', categoryLabel: 'Przywoływacz',
      hp: 280, dmg: 26, armor: 4, arrowResist: 0.25, speed: 2.5, range: 12.0, structMult: 1.0, reward: 82, isSummoner: true, isMagicRanged: true, minWave: 17,
      desc: 'Co kilka sekund przywołuje z ziemi nowych wojowników na linii frontu, zalewając Twoją obronę!',
      roleTip: 'Nieskończenie wzmacnia falę dopóki żyje.',
      counterTip: 'Absolutny priorytet! Zlikwiduj go Balistą, Magiem lub snajperami.'
    },
    {
      id: 'iron_colossus', name: 'Żelazny Kolos', categoryLabel: 'Pancerny Gigant',
      hp: 920, dmg: 58, armor: 16, arrowResist: 0.75, speed: 1.7, range: 2.0, structMult: 3.0, reward: 125, minWave: 18,
      desc: 'Góra żywej stali! Odbija 75% strzał i ma 16 pancerza — niemal niewrażliwy na słabsze jednostki.',
      roleTip: 'Przechodzi przez ogień zaporowy jak czołg.',
      counterTip: 'Mag Bitewny, Obelisk Runiczny, Kusznicy, Kanonierzy i Czempion Korony.'
    },
    {
      id: 'boss_titan', name: 'Tytan Żelaza', categoryLabel: 'BOSS (Fala 15 / 25)',
      hp: 2400, dmg: 76, armor: 15, arrowResist: 0.60, speed: 1.95, range: 2.2, structMult: 3.5, reward: 280, isBoss: true, minWave: 15,
      desc: 'Kolosalny olbrzym w pancerzu z czarnego żelaza. Jednym ciosem kruszy kamienne mury i tarcze!',
      roleTip: 'Główny taran oblężenia na falach 15 i 25.',
      counterTip: 'Czempion Korony + Paladyni + Magowie Bitewni + Balisty i Obeliski.'
    },
    {
      id: 'boss_archmage', name: 'Arcymag Kopuły', categoryLabel: 'BOSS (Fala 20)',
      hp: 2200, dmg: 68, armor: 11, arrowResist: 0.50, speed: 2.2, range: 13.5, structMult: 2.6, reward: 320,
      isBoss: true, domeHp: 1400, domeRadius: 7.2, domeRegenDelay: 7.0, isMagicRanged: true, isSummoner: true, minWave: 20,
      desc: 'Władca barier! Otacza całą armię potężną kopułą (1400 HP), miota kule ciemnej magii i przywołuje posiłki!',
      roleTip: 'Najtrudniejsza próba przeciwko obronie opartej na łucznikach.',
      counterTip: 'Obeliski Runiczne + Magowie Bitewni + szybkie przełamanie kopuły wręcz!'
    },
    {
      id: 'boss_emperor', name: 'Imperator Oblężenia', categoryLabel: 'FINAŁOWY BOSS (Fala 30)',
      hp: 4600, dmg: 96, armor: 16, arrowResist: 0.55, speed: 2.15, range: 2.5, structMult: 4.0, reward: 600,
      isBoss: true, domeHp: 1800, domeRadius: 6.5, domeRegenDelay: 8.5, enemyAura: true, isSummoner: true, minWave: 30,
      desc: 'Władca Najeźdźców! Łączy potężną kopułę anty-strzelecką, aurę dowodzenia, przywoływanie gwardii i ciosy kruszące twierdzę. Jego upadek otwiera drogę do Wielkiego Kontrataku!',
      roleTip: 'Ostateczna bitwa 30. fali o los całego Królestwa.',
      counterTip: 'Pełna armia Poz. 7–10: Czempioni, Dowódca, Magowie, Łowcy Nieba, Obeliski i Balisty!'
    }
  ]);

  const ENEMY_MAP = new Map(ENEMY_CATALOG.map((e) => [e.id, e]));
  // === KONIEC CZĘŚCI 1/2 — WKLEJ CZĘŚĆ 2/2 BEZPOŚREDNIO PONIŻEJ ===
   // =========================================================================
  // 5. GENERATOR GŁĘBOKIEGO ŚWIATA 2D (15 BLOKÓW NATURALNYCH + JASKINIE)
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
      else if (x >= width - 22) y = baseY + (preset.id === 'high_citadel' ? 3 : 0);
      else {
        const n = noise.fbm(x * 0.055, 1.4, { octaves: 3 });
        const slope = preset.id === 'high_citadel' ? ((x - 32) / Math.max(1, width - 54)) * 3.5 : 0;
        y = Math.round(baseY + (n - 0.5) * 2 * preset.hillAmp + slope);
      }
      surfaceY[x] = clamp(y, 12, Math.min(28, height - 32));
    }

    for (let pass = 0; pass < 6; pass++) {
      for (let x = 1; x < width - 1; x++) {
        if (x <= 31 || x >= width - 21) continue;
        if (surfaceY[x] > surfaceY[x - 1] + 1) surfaceY[x] = surfaceY[x - 1] + 1;
        if (surfaceY[x] < surfaceY[x - 1] - 1) surfaceY[x] = surfaceY[x - 1] - 1;
      }
    }

    const basins = [];
    if (cfg.waterEnabled && preset.waterChance > 0) {
      const maxPools = preset.id === 'river_valley'
        ? Math.max(2, Math.floor(width / 55))
        : Math.max(1, Math.floor(width / 85));

      const playableSpan = (width - 32) - 42;
      if (playableSpan > 16) {
        const sectorW = Math.floor(playableSpan / maxPools);
        for (let p = 0; p < maxPools; p++) {
          if (!rng.chance(preset.waterChance + 0.2)) continue;
          const poolW = rng.int(4, 7);
          const secStart = 42 + p * sectorW;
          const secEnd = Math.min(width - 32 - poolW, secStart + sectorW - poolW - 6);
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
          for (let k = rightX + 3; k <= width - 22; k++) {
            if (surfaceY[k] > surfaceY[k - 1] + 1) surfaceY[k] = surfaceY[k - 1] + 1;
            else if (surfaceY[k] < surfaceY[k - 1] - 1) surfaceY[k] = surfaceY[k - 1] - 1;
            else break;
          }
          basins.push({ leftX, rightX, bankY });
        }
      }
    }

    const oreBonus = (preset.oreMult - 1) * 0.11;
    for (let x = 0; x < width; x++) {
      const sy = surfaceY[x];
      const dirtDepth = 3 + Math.round(noise.fbm(x * 0.11, 2.3, { octaves: 2 }) * 2.2);
      const graniteStart = 22 + Math.round(noise.fbm(x * 0.08 + 5.1, 7.2, { octaves: 2 }) * 6);

      for (let y = 0; y < height; y++) {
        const idx = y * width + x;
        if (y < sy) tiles[idx] = TILES.AIR;
        else if (y === sy) tiles[idx] = TILES.GRASS;
        else if (y >= height - 2) tiles[idx] = TILES.BEDROCK;
        else {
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

            if (depth >= 26 && vCrystal > clamp(0.76 - oreBonus, 0.64, 0.80)) tiles[idx] = TILES.ORE_CRYSTAL;
            else if (depth >= 12 && vGold > clamp(0.74 - oreBonus, 0.60, 0.78)) tiles[idx] = TILES.ORE_GOLD;
            else if (depth >= 6 && vIron > clamp(0.68 - oreBonus, 0.55, 0.73)) tiles[idx] = TILES.ORE_IRON;
            else if (depth >= 5 && depth <= 26 && vCopper > clamp(0.69 - oreBonus, 0.56, 0.74)) tiles[idx] = TILES.ORE_COPPER;
            else if (depth >= 4 && depth <= 22 && vCoal > clamp(0.66 - oreBonus, 0.54, 0.72)) tiles[idx] = TILES.ORE_COAL;
            else if (depth <= 10 && vGrav > 0.74) tiles[idx] = TILES.GRAVEL;
            else if (!isDeepGranite && depth <= 14 && vMoss > 0.72) tiles[idx] = TILES.MOSSY_STONE;
            else tiles[idx] = isDeepGranite ? TILES.GRANITE : TILES.STONE;
          }
        }
      }
    }

    const caveThresh = preset.id === 'deep_mines' ? 0.73 : 0.77;
    for (let x = 15; x < width - 12; x++) {
      const sy = surfaceY[x];
      for (let y = sy + 11; y < height - 5; y++) {
        const cv = noise.fbm(x * 0.12 + 73.1, y * 0.12 + 19.7, { octaves: 2 });
        if (cv > caveThresh) tiles[y * width + x] = TILES.AIR;
      }
    }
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

      inBounds(x, y) { return x >= 0 && x < world.width && y >= 0 && y < world.height; },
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

  function collapseUnsupportedBridges(world, callbacks = {}) {
    const collapsed = [];
    let changed = true;
    let guard = 0;

    while (changed && guard < 12) {
      changed = false;
      guard++;
      const toRemove = [];
      world.structures.forEach((st) => {
        const def = BLOCK_MAP.get(st.defId);
        if (!def || !def.isBridge) return;
        if (isSolidTerrain(world.getTile(st.x, st.y + 1))) return;
        if (!isBridgeAnchoredWithinSpan(world, st.x, st.y, 10)) {
          toRemove.push(st);
        }
      });

      for (let i = 0; i < toRemove.length; i++) {
        const st = toRemove[i];
        unregisterStructure(world, st.uid, { skipCollapse: true });
        collapsed.push(st);
        if (callbacks && typeof callbacks.onStructDestroyed === 'function') {
          callbacks.onStructDestroyed(st);
        }
        changed = true;
      }
    }
    return collapsed;
  }

  function unregisterStructure(world, uid, opts = {}) {
    const st = world.structures.get(uid);
    if (!st) return null;
    for (let dx = 0; dx < st.w; dx++) {
      for (let dy = 0; dy < st.h; dy++) {
        world.occMap.delete(`${st.x + dx},${st.y - dy}`);
      }
    }
    world.structures.delete(uid);
    world.navVersion += 1;

    if (!opts.skipCollapse) {
      collapseUnsupportedBridges(world, opts);
    }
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

  function placeEpilogueSite(session, defId, gx, gy, dir = 1) {
    const def = BLOCK_MAP.get(defId);
    const world = session.world;
    if (!def || def.autoOnly) return null;

    for (let dx = 0; dx < def.w; dx++) {
      for (let dy = 0; dy < def.h; dy++) {
        const tx = gx + dx;
        const ty = gy - dy;
        if (!world.inBounds(tx, ty)) return null;
        if (world.getTile(tx, ty) !== TILES.AIR) return null;
        if (getStructureAt(world, tx, ty)) return null;
      }
    }

    const st = {
      uid: `st_${world.nextStructId++}`,
      defId: def.id, level: 1, x: gx, y: gy, w: def.w, h: def.h,
      dir: dir === -1 ? -1 : 1, isOpen: false, isEpilogueSite: true,
      pitfallOpenTimer: 0, pitfallCooldown: 0,
      underConstruction: true, buildProgress: 0,
      buildTimeTotal: Math.max(2.0, computeBuildTimeSec(def) * 0.48),
      activeBuilders: 0, hp: Math.max(25, Math.round(def.hp * 0.25)), maxHp: def.hp, fireCooldown: 0
    };
    registerStructure(world, st);
    return st;
  }

  function placeEnemyBridgeAt(world, gx, gy) {
    if (!world.inBounds(gx, gy)) return null;
    if (getStructureAt(world, gx, gy)) return getStructureAt(world, gx, gy);
    const def = BLOCK_MAP.get('enemy_bridge');
    if (!def) return null;
    const st = {
      uid: `st_${world.nextStructId++}`,
      defId: 'enemy_bridge', level: 1, x: gx, y: gy, w: 1, h: 1,
      dir: 1, isOpen: false, underConstruction: false, buildProgress: 1,
      buildTimeTotal: 0, activeBuilders: 0, hp: def.hp, maxHp: def.hp, fireCooldown: 0
    };
    registerStructure(world, st);
    return st;
  }

  // =========================================================================
  // 6. OPTYMALNE DRABINY GÓRNICZE + AUTO-POCHODNIE + WYKRYWANIE SUCHYCH DZIUR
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
      defId: 'mine_shaft', level: 1, x: gx, y: gy, w: 1, h: 1,
      dir: 1, isOpen: false, underConstruction: false, buildProgress: 1,
      buildTimeTotal: 0, activeBuilders: 0, hp: def.hp, maxHp: def.hp, fireCooldown: 0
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
      defId: 'torch_post', level: 1, x: gx, y: gy, w: 1, h: 1,
      dir: 1, isOpen: false, autoPlaced: true, underConstruction: false,
      buildProgress: 1, buildTimeTotal: 0, activeBuilders: 0, hp: def.hp, maxHp: def.hp, fireCooldown: 0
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
      if (lr > 0) revealFogCircle(world, st.x + st.w * 0.5, st.y - st.h * 0.5 + 0.5, lr);
    });
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u || u.hp <= 0) continue;
      const gx = Math.round(u.x);
      const gy = Math.round(u.y);
      if (!isSolidTerrain(world.getTile(gx, gy))) {
        revealFogCircle(world, gx, gy, u.role === 'miner' || u.role === 'tunnel_warden' ? 5.5 : 3.2);
      }
    }
  }

  function findUnbridgedSurfaceGaps(world, minDepth = 1) {
    const gaps = [];
    for (let x = world.spawnX - 3; x >= world.kingX + 6; x--) {
      const sy = world.surfaceY[x];
      if (world.getTile(x, sy) !== TILES.AIR) continue;

      const stAt = getActiveStructureAt(world, x, sy);
      const stAbove = getActiveStructureAt(world, x, sy - 1);
      const defAt = stAt ? BLOCK_MAP.get(stAt.defId) : null;
      const defAbove = stAbove ? BLOCK_MAP.get(stAbove.defId) : null;

      if (defAt && (defAt.isBridge || defAt.isLadder || defAt.standOnTop)) continue;
      if (defAbove && (defAbove.isBridge || defAbove.standOnTop)) continue;

      let depth = 0;
      while (sy + depth < world.height - 2 && world.getTile(x, sy + depth) === TILES.AIR && depth < 12) {
        depth++;
      }
      if (depth >= minDepth) {
        gaps.push({ x, y: sy, depth, isWater: false });
      }
    }
    return gaps;
  }

  // =========================================================================
  // 7. FIZYKA GRAWITACJI, OBRAŻEŃ OD UPADKU, SKOKU NAD DZIURAMI, LOS I A*
  // =========================================================================
  function getActiveStructureAt(world, gx, gy) {
    const st = getStructureAt(world, gx, gy);
    return (st && !st.underConstruction) ? st : null;
  }

  function getPitfallResetTime(st) {
    const def = BLOCK_MAP.get('trap_pitfall');
    const lvl = (st && st.level) || 1;
    if (def && Array.isArray(def.resetTimes) && def.resetTimes[lvl]) return def.resetTimes[lvl];
    return (def && def.resetTime) || 8.5;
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

  function hasSolidSupportBelow(world, gx, gy, faction = 'ally') {
    if (!world.inBounds(gx, gy + 1)) return true;
    if (isSolidTerrain(world.getTile(gx, gy + 1))) return true;

    const st = getActiveStructureAt(world, gx, gy + 1);
    if (st) {
      const def = BLOCK_MAP.get(st.defId);
      if (!def) return false;
      if (def.isPitfall && faction === 'enemy' && (st.pitfallOpenTimer || 0) > 0) return false;
      if (def.isLadder || def.isStairs) return true;
      if (def.standOnTop) {
        const roofRow = st.y - st.h + 1;
        if (gy + 1 === roofRow) return true;
      }
    }
    return false;
  }

  function isStandable(world, gx, gy, faction = 'ally') {
    if (isCellBlockedFor(world, gx, gy, faction)) return false;
    if (isWaterSurface(world, gx, gy)) return true;
    if (hasClimbableAt(world, gx, gy)) return true;
    return hasSolidSupportBelow(world, gx, gy, faction);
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
          const shooterOnThisRoof = (startCellX >= st.x && startCellX < st.x + st.w && startCellY === st.y - st.h);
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
            const l = (i << 1) + 1;
            const r = l + 1;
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
    const canJump = opts.canJump !== false;
    const maxJumpGap = canJump ? clamp(opts.maxJumpGap != null ? opts.maxJumpGap : MAX_JUMP_GAP, 0, 3) : 0;
    const maxNodes = opts.maxNodes || 1250;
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
      const headClear = !isCellBlockedFor(world, cur.x, cur.y - 1, faction);

      for (let dir = -1; dir <= 1; dir += 2) {
        const nx = cur.x + dir;
        if (nx < 0 || nx >= W) continue;

        const waterPenalty = world.getTile(nx, cur.y) === TILES.WATER ? 2.1 : 0;
        const stepStandable = isStandable(world, nx, cur.y, faction);

        if (stepStandable) {
          pushNeighbor(cur.id, curG, nx, cur.y, 1.0 + waterPenalty);
        } else if (!isCellBlockedFor(world, nx, cur.y, faction)) {
          const dropY = findGroundBelow(world, nx, cur.y + 1, faction, 5);
          if (dropY !== null) {
            const dropDepth = dropY - cur.y;
            const dropWaterPen = world.getTile(nx, dropY) === TILES.WATER ? 1.8 : 0;
            const pitAvoidPen = dropDepth >= 3 ? 2.2 : 0;
            pushNeighbor(cur.id, curG, nx, dropY, 1.15 + dropDepth * 0.45 + dropWaterPen + pitAvoidPen);
          }
        }

        if (headClear && isStandable(world, nx, cur.y - 1, faction)) {
          const destClimb = hasClimbableAt(world, nx, cur.y - 1);
          pushNeighbor(cur.id, curG, nx, cur.y - 1, (onClimb || destClimb) ? 1.08 : 1.38);
        }

        if (maxJumpGap > 0 && headClear && (!stepStandable || world.getTile(nx, cur.y) === TILES.WATER)) {
          for (let gap = 1; gap <= maxJumpGap; gap++) {
            const midX = cur.x + dir * gap;
            if (midX < 0 || midX >= W) break;
            if (isCellBlockedFor(world, midX, cur.y, faction) || isCellBlockedFor(world, midX, cur.y - 1, faction)) {
              break;
            }
            const landX = cur.x + dir * (gap + 1);
            if (landX < 0 || landX >= W) break;

            if (!isCellBlockedFor(world, landX, cur.y - 1, faction) && isStandable(world, landX, cur.y, faction)) {
              const landWater = world.getTile(landX, cur.y) === TILES.WATER ? 1.4 : 0;
              pushNeighbor(cur.id, curG, landX, cur.y, 1.35 + gap * 0.65 + landWater);
            } else if (gap === 1 && !isCellBlockedFor(world, landX, cur.y - 2, faction) && isStandable(world, landX, cur.y - 1, faction)) {
              pushNeighbor(cur.id, curG, landX, cur.y - 1, 2.15);
            } else if (!isCellBlockedFor(world, landX, cur.y, faction) && isStandable(world, landX, cur.y + 1, faction)) {
              pushNeighbor(cur.id, curG, landX, cur.y + 1, 1.55 + gap * 0.65);
            }
          }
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
        if (!isCellBlockedFor(world, cur.x, cur.y - 1, faction) && (onLadder || hasClimbableAt(world, cur.x, cur.y - 1) || hasSolidSupportBelow(world, cur.x, cur.y - 1, faction))) {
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
    if (
      entity.isFlying ||
      entity.jumpArc ||
      entity.burrowState === 'underground' ||
      entity.burrowState === 'digging_down' ||
      entity.burrowState === 'surfacing'
    ) {
      entity.inWater = false;
      return;
    }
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
          entity.fallStartY = entity.y;
          break;
        }
      }
    }

    entity.inWater = world.getTile(gx, gy) === TILES.WATER && !bridgeOnWater;
  }

  function isFollowingValidPathStep(entity, world, faction) {
    if (entity.jumpArc) return true;
    if (entity.falling || !entity.path || entity.path.length === 0) return false;
    const wp = entity.path[0];
    if (!world.inBounds(wp.x, wp.y)) return false;
    if (!isStandable(world, wp.x, wp.y, faction)) return false;

    const dx = Math.abs(wp.x - entity.x);
    const dy = wp.y - entity.y;
    if (dx > MAX_JUMP_GAP + 1.45 || dy < -3.6 || dy > 5.2) return false;

    const gx = clamp(Math.round(entity.x), 0, world.width - 1);
    const gy = clamp(Math.round(entity.y), 0, world.height - 1);

    if (dx > 1.35) return true;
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

  function stepEntityGravity(entity, world, dt, faction, callbacks = {}) {
    if (
      entity.isFlying ||
      entity.jumpArc ||
      entity.burrowState === 'underground' ||
      entity.burrowState === 'digging_down' ||
      entity.burrowState === 'surfacing'
    ) {
      entity.vy = 0;
      entity.falling = false;
      return false;
    }

    enforceEntitySurface(entity, world, faction);

    if (isFollowingValidPathStep(entity, world, faction)) {
      entity.vy = 0;
      entity.falling = false;
      entity.fallStartY = entity.y;
      return false;
    }

    const gx = clamp(Math.round(entity.x), 0, world.width - 1);
    const gy = clamp(Math.round(entity.y), 0, world.height - 2);
    const supported = isStandable(world, gx, gy, faction);

    if (supported && !entity.falling) {
      if (Math.abs(entity.y - gy) < 0.22) entity.y = gy;
      entity.vy = 0;
      entity.falling = false;
      entity.fallStartY = entity.y;
      return false;
    }

    if (!entity.falling) {
      entity.fallStartY = entity.y;
    }
    entity.falling = true;
    entity.vx = 0;
    entity.path = [];
    entity.vy = Math.min(26, (entity.vy || 0) + 42 * dt);

    const prevY = entity.y;
    const nextY = Math.min(world.height - 3, prevY + entity.vy * dt);
    const startRow = Math.max(0, Math.floor(prevY));
    const endRow = Math.min(world.height - 3, Math.ceil(nextY));

    const handleLanding = (landRow) => {
      entity.y = landRow;
      entity.vy = 0;
      entity.falling = false;
      enforceEntitySurface(entity, world, faction);

      const fallDist = entity.y - (entity.fallStartY != null ? entity.fallStartY : entity.y);
      entity.fallStartY = entity.y;

      if (entity.safeDrop) {
        entity.safeDrop = false;
        return;
      }

      if (fallDist >= 3.2 && !entity.inWater && entity.hp > 0) {
        const fallDmg = Math.round((fallDist - 2.4) * (faction === 'enemy' ? 26 : 9));
        if (fallDmg > 0) {
          if (typeof callbacks.onFallDamage === 'function') {
            callbacks.onFallDamage(entity, fallDmg, faction);
          } else {
            entity.hp = faction === 'ally' ? Math.max(1, entity.hp - fallDmg) : Math.max(0, entity.hp - fallDmg);
          }
        }
      }
    };

    for (let ry = startRow; ry <= endRow; ry++) {
      if (isCellBlockedFor(world, gx, ry, faction)) {
        handleLanding(Math.max(0, ry - 1));
        return false;
      }
      if (ry >= prevY - 0.05 && isStandable(world, gx, ry, faction) && nextY >= ry) {
        handleLanding(ry);
        return false;
      }
    }

    entity.y = nextY;
    return true;
  }

  function moveEntityAlongPath(entity, world, dt, speed, faction, callbacks = {}) {
    if (entity.falling) return false;

    if (entity.jumpArc) {
      const arc = entity.jumpArc;
      arc.t += dt / arc.dur;
      const p = clamp(arc.t, 0, 1);
      entity.x = arc.sx + (arc.ex - arc.sx) * p;
      entity.y = arc.sy + (arc.ey - arc.sy) * p - Math.sin(p * Math.PI) * arc.peak;
      entity.vx = (arc.ex - arc.sx) / arc.dur;
      entity.facing = arc.ex >= arc.sx ? 1 : -1;
      entity.isJumping = true;

      if (p >= 1) {
        entity.x = arc.ex;
        entity.y = arc.ey;
        entity.fallStartY = entity.y; // Fix v10.2: reset wysokości po skoku
        entity.jumpArc = null;
        entity.isJumping = false;
        if (entity.path && entity.path.length > 0 && entity.path[0].x === arc.ex && entity.path[0].y === arc.ey) {
          entity.path.shift();
        }
        enforceEntitySurface(entity, world, faction);
        if (callbacks && typeof callbacks.onJumpLand === 'function') callbacks.onJumpLand(entity.x, entity.y);
      }
      return Boolean(entity.path && entity.path.length > 0);
    }

    entity.isJumping = false;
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

    if (Math.abs(dx) > 1.35 && !entity.isVehicle) {
      const span = Math.hypot(dx, dy);
      const dur = clamp(span / Math.max(3.2, speed * 1.18), 0.24, 0.54);
      const peak = 0.68 + Math.min(3.5, Math.abs(dx)) * 0.16 + (dy < 0 ? 0.24 : 0);
      entity.jumpArc = {
        sx: entity.x,
        sy: entity.y,
        ex: wp.x,
        ey: wp.y,
        t: 0,
        dur,
        peak
      };
      entity.isJumping = true;
      entity.facing = dx >= 0 ? 1 : -1;
      if (callbacks && typeof callbacks.onJumpStart === 'function') callbacks.onJumpStart(entity.x, entity.y);
      return true;
    }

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
    if (entity.jumpArc) {
      entity.repathTimer = 0.25;
      return true;
    }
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
      canJump: opts.canJump !== undefined ? Boolean(opts.canJump) : !entity.isVehicle,
      maxJumpGap: opts.maxJumpGap != null ? opts.maxJumpGap : MAX_JUMP_GAP,
      maxNodes: opts.maxNodes || 1250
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
  // 8. JEDNOSTKI (POZ. 1–10 + WETERAN + DLC), BUDOWLE (POZ. 1–7), EKONOMIA
  // =========================================================================
  function isUnitUnlocked(session, unitId) {
    const def = UNIT_MAP.get(unitId);
    if (!def) return false;
    if (!isDlcUnlocked(session, def.dlcKey)) return false;
    return session.defense.waveNumber >= (def.unlockWave || 1);
  }

  function isBlockUnlocked(session, defId) {
    const def = BLOCK_MAP.get(defId);
    if (!def) return false;
    if (!isDlcUnlocked(session, def.dlcKey)) return false;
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
    if (sk.dlcKey && !isDlcUnlocked(session, sk.dlcKey)) return false;
    return session.defense.waveNumber >= (sk.unlockWave || 1);
  }

  function setUnitSkin(session, unitId, skinId) {
    const u = session.units.find((x) => x.id === unitId && x.hp > 0);
    if (!u) return { ok: false, reason: 'Nie znaleziono postaci.' };
    const list = getAvailableSkins();
    const sk = list.find((s) => s.id === skinId);
    if (!sk) return { ok: false, reason: 'Nieznana skórka.' };
    if (!isSkinUnlocked(session, skinId)) {
      if (sk.dlcKey && !isDlcUnlocked(session, sk.dlcKey)) {
        return { ok: false, reason: `Skórka „${sk.name}” wymaga odblokowania dodatku DLC.` };
      }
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
    const isVeteran = (u.kills || 0) >= VETERAN_KILL_THRESHOLD;
    const vetDmgMult = isVeteran ? 1.08 : 1.0;
    const vetArmorBonus = isVeteran ? 1 : 0;
    const jitter = Number(u.speedJitter) || 1.0;

    return {
      maxHp: Math.round(base.hp * (1 + (lvl - 1) * 0.24)),
      dmg: Math.round(base.dmg * (1 + (lvl - 1) * 0.22) * atkBuff * vetDmgMult),
      armor: (base.armor || 0) + Math.floor((lvl - 1) * 1.25) + armBuff + vetArmorBonus,
      speed: Number((base.speed * (1 + (lvl - 1) * 0.035) * spdBuff * jitter).toFixed(2)),
      range: Number((base.range + (base.range > 3 ? (lvl - 1) * 0.50 : 0)).toFixed(1)),
      workMult: 1 + (lvl - 1) * 0.18,
      critChance: lvl >= 4 ? Math.min(0.50, 0.10 + (lvl - 4) * 0.07) : 0,
      isVeteran
    };
  }

  function createUnit(session, role, gx, gy) {
    const def = UNIT_MAP.get(role) || UNITS[0];
    const id = session.nextUnitId++;
    const name = UNIT_NAMES[id % UNIT_NAMES.length];
    const jitter = session.rng ? Number(session.rng.range(0.92, 1.08).toFixed(3)) : Number((0.92 + ((id * 37) % 16) * 0.01).toFixed(3));
    return {
      id, role: def.id, name, level: 1, skinId: 'default', speedJitter: jitter,
      formationRole: null, isBuildingNow: false, assignedBuildUid: null,
      x: gx, y: gy, vx: 0, vy: 0, falling: false, fallStartY: gy, facing: 1, inWater: false,
      jumpArc: null, isJumping: false,
      hp: def.hp, maxHp: def.hp,
      atkCooldown: 0, healPulseCd: 0, warCryCd: 0,
      buffTimer: 0, buffAtkMult: 1.0, buffSpdMult: 1.0, buffArmorBonus: 0,
      burnTimer: 0, burnDps: 0, poisonTimer: 0, poisonDps: 0,
      repathTimer: 0, stateLockTimer: 0, idleWaitTimer: 0,
      retreatingForHeal: false, assignedDigKey: null, digStuckTimer: 0,
      lastDigX: gx, lastDigY: gy, reservedSpot: null,
      pitEscapeTimer: 0,
      contractSec: def.contractSec || 0, contractMax: def.contractSec || 0,
      orderMode: 'auto', orderTarget: null, path: [], pathNavVersion: 0,
      stateLabel: 'Gotowy', tasks: [], kills: 0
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
      u.orderMode = 'auto'; u.orderTarget = null; u.path = []; u.stateLockTimer = 0;
      u.stateLabel = 'Tryb Auto AI'; u.tasks = buildUnitTaskQueue(session, u);
      return { ok: true, msg: `${u.name}: przywrócono Auto AI.` };
    }
    if (mode === 'hold') {
      u.orderMode = 'hold'; u.orderTarget = { x: Math.round(u.x), y: Math.round(u.y) }; u.path = [];
      u.stateLabel = 'Broni pozycji'; u.tasks = buildUnitTaskQueue(session, u);
      return { ok: true, msg: `${u.name}: broni obecnej pozycji.` };
    }
    if (mode === 'retreat') {
      const rx = session.world.kingX + 4;
      const ry = session.world.surfaceY[rx] - 1;
      u.orderMode = 'retreat'; u.orderTarget = { x: rx, y: ry }; u.repathTimer = 0;
      u.stateLabel = 'Wraca do Warowni'; u.tasks = buildUnitTaskQueue(session, u);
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
      u.orderMode = 'move'; u.orderTarget = { x: tx, y: ty }; u.repathTimer = 0;
      setEntityTarget(u, session.world, tx, ty, 'ally', { repathInterval: 0.6, force: true });
      u.stateLabel = 'Marsz na rozkaz'; u.tasks = buildUnitTaskQueue(session, u);
      return { ok: true, msg: `${u.name}: rusza na wyznaczoną pozycję.` };
    }
    return { ok: false, reason: 'Nieznany rozkaz.' };
  }

  function getUnitUpgradeCost(u) {
    if (!u || u.contractSec > 0 || (u.level || 1) >= MAX_UNIT_LEVEL) return null;
    const lvl = u.level || 1;
    const isArmy = (UNIT_MAP.get(u.role) || {}).group === 'army';
    const cost = { gold: 30 + lvl * 32 + (lvl >= 6 ? (lvl - 5) * 28 : 0), food: 15 + lvl * 12 };
    if (isArmy) cost.iron = 6 + lvl * 6;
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
    if (!isUnitUnlocked(session, newRole)) {
      if (def.dlcKey && !isDlcUnlocked(session, def.dlcKey)) return { ok: false, reason: 'Ta klasa wymaga odblokowania dodatku DLC.' };
      return { ok: false, reason: `Ta klasa odblokuje się na Fali ${def.unlockWave}.` };
    }
    if (u.role === newRole) return { ok: false, reason: 'Jednostka już pełni tę rolę.' };

    const fee = { gold: 15 + (def.unlockWave > 1 ? def.unlockWave * 7 : 0) };
    if (def.group === 'army') fee.iron = 4 + (def.unlockWave >= 4 ? Math.min(20, def.unlockWave) : 0);
    if (!canAfford(session.resources, fee)) return { ok: false, reason: 'Za mało surowców na przekwalifikowanie.' };

    spendResources(session.resources, fee);
    u.role = def.id;
    const st = getUnitEffectiveStats(u);
    const ratio = u.hp / Math.max(1, u.maxHp);
    u.maxHp = st.maxHp;
    u.hp = Math.max(10, Math.round(u.maxHp * ratio));
    u.orderMode = 'auto'; u.orderTarget = null; u.assignedDigKey = null;
    u.assignedBuildUid = null; u.isBuildingNow = false; u.reservedSpot = null;
    u.formationRole = null; u.path = [];
    u.tasks = buildUnitTaskQueue(session, u);
    recomputeRates(session);
    return { ok: true, unit: u, roleName: def.name };
  }

  function getStructureUpgradeCostForLevel(defId, curLvl) {
    const def = BLOCK_MAP.get(defId);
    if (!def || def.autoOnly || curLvl >= (def.maxLevel || 1)) return null;
    const mults = [0, 0.9, 1.4, 2.0, 2.7, 3.6, 4.8];
    const mult = mults[curLvl] || (curLvl * 0.85);
    const cost = {};
    for (const [k, v] of Object.entries(def.cost || {})) {
      cost[k] = Math.max(4, Math.round(v * mult));
    }
    cost.gold = (cost.gold || 0) + curLvl * 20;
    if (def.needsIronAtHighLvl && curLvl >= 2) {
      cost.iron = (cost.iron || 0) + (curLvl - 1) * 6;
    }
    return cost;
  }

  function getStructureUpgradeCost(st) {
    if (!st || st.underConstruction) return null;
    return getStructureUpgradeCostForLevel(st.defId, st.level || 1);
  }

  function getStructureTotalInvestedCost(st) {
    const def = st ? BLOCK_MAP.get(st.defId) : null;
    if (!def || def.autoOnly || st.autoPlaced) return {};
    const total = {};
    const addCost = (c) => {
      if (!c) return;
      for (const [k, v] of Object.entries(c)) {
        if (v > 0) total[k] = (total[k] || 0) + v;
      }
    };
    addCost(def.cost);
    const curLvl = st.level || 1;
    for (let l = 1; l < curLvl; l++) {
      addCost(getStructureUpgradeCostForLevel(st.defId, l));
    }
    return total;
  }

  function getSalvageRefund(st) {
    if (!st) return {};
    const invested = getStructureTotalInvestedCost(st);
    const ratio = st.underConstruction ? 1.0 : 0.65;
    const out = {};
    for (const [k, v] of Object.entries(invested)) {
      const amt = Math.round(v * ratio);
      if (amt > 0) out[k] = amt;
    }
    return out;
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
    const newMax = Math.round(def.hp * (1 + (st.level - 1) * 0.44));
    const gain = newMax - st.maxHp;
    st.maxHp = newMax;
    st.hp = Math.min(st.maxHp, st.hp + gain + Math.round(newMax * 0.25));
    recomputeRates(session);
    refreshFogForWorld(session.world, session.units);
    return { ok: true, level: st.level, structure: st, perk: (def.upgradePerks && def.upgradePerks[st.level]) || '' };
  }

  function findConnectedWallChain(world, startSt) {
    if (!startSt || startSt.underConstruction) return [];
    const wallIds = new Set(['wall_wood', 'wall_stone', 'gate_wood']);
    if (!wallIds.has(startSt.defId)) return [];

    const targetDef = startSt.defId;
    const targetLvl = startSt.level || 1;
    const queue = [startSt];
    const visited = new Set([startSt.uid]);
    const chain = [];

    while (queue.length > 0 && chain.length < 24) {
      const cur = queue.shift();
      chain.push(cur);
      for (let dx = -1; dx <= 1; dx += 2) {
        for (let dy = -1; dy <= 1; dy++) {
          const nb = getActiveStructureAt(world, cur.x + dx, cur.y + dy);
          if (!nb || visited.has(nb.uid)) continue;
          if (nb.defId === targetDef && (nb.level || 1) === targetLvl) {
            visited.add(nb.uid);
            queue.push(nb);
          }
        }
      }
    }
    return chain;
  }

  function getWallChainUpgradeInfo(session, uid) {
    if (!session || session.defense.phase !== 'prep') return null;
    const st = session.world.structures.get(uid);
    if (!st || st.underConstruction) return null;
    const oneCost = getStructureUpgradeCost(st);
    if (!oneCost) return null;
    const chain = findConnectedWallChain(session.world, st);
    if (chain.length <= 1) return null;

    let affordable = 0;
    const totalCost = {};
    const simRes = Object.assign({}, session.resources);
    for (let i = 0; i < chain.length; i++) {
      if (canAfford(simRes, oneCost)) {
        spendResources(simRes, oneCost);
        affordable++;
        for (const [k, v] of Object.entries(oneCost)) totalCost[k] = (totalCost[k] || 0) + v;
      } else {
        break;
      }
    }
    return { totalInChain: chain.length, affordable, targetLevel: (st.level || 1) + 1, totalCost };
  }

  function upgradeWallChain(session, uid) {
    if (!session || session.defense.phase !== 'prep') return { ok: false, reason: 'Ulepszanie murów dostępne w czasie pokoju.' };
    const st = session.world.structures.get(uid);
    if (!st) return { ok: false, reason: 'Budowla nie istnieje.' };
    const chain = findConnectedWallChain(session.world, st);
    if (chain.length === 0) return { ok: false, reason: 'To nie jest odcinek muru ani bramy.' };

    const upgraded = [];
    for (let i = 0; i < chain.length; i++) {
      const r = upgradeStructure(session, chain[i].uid);
      if (r.ok) upgraded.push(r.structure);
      else break;
    }
    if (upgraded.length === 0) return { ok: false, reason: 'Za mało surowców na ulepszenie murów.' };
    return { ok: true, count: upgraded.length, level: upgraded[0].level, structures: upgraded };
  }

  function setGameSpeed(session, spd) {
    if (!session) return 1;
    const valid = GAME_SPEEDS.includes(Number(spd)) ? Number(spd) : 1;
    session.gameSpeed = valid;
    session.tacticalPaused = false;
    return valid;
  }

  function toggleTacticalPause(session) {
    if (!session) return false;
    session.tacticalPaused = !session.tacticalPaused;
    return session.tacticalPaused;
  }

  function syncSessionSettings(session, newSettings) {
    if (!session) return;
    session.settings = Object.assign({}, loadSettings(), newSettings || {});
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
      version: 10,
      isTutorialSandbox: false,
      gameSpeed: 1,
      tacticalPaused: false,
      settings: loadSettings(),
      world,
      rng,
      dlcKeys,
      tool: 'build',
      terrainSubTool: 'dig',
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
        finalWave: FINAL_WAVE,
        prepRemainingSec: prepSec,
        basePrepSec: prepSec,
        delaysUsed: 0,
        maxDelaysPerWave: 2,
        isBreatherWave: false,
        combatIntensity: 0,
        throne: { hp: 1500, maxHp: 1500 },
        campHp: 600,
        campMaxHp: 600,
        campCaptured: false,
        epilogue: null,
        kingPowers: {
          arrow_volley: 0,
          war_horn: 0,
          emergency_repair: 0
        },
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
        waveClosestEnemyX: world.spawnX,
        aiMemory: {
          rangedThreat: 0,
          wallThreat: 0,
          meleeThreat: 0,
          quickDefeatStreak: 0,
          longRangeSlaughterStreak: 0,
          escalationLevel: 0,
          needsBreather: false,
          intensityMult: 1.0,
          lastAdaptationNote: 'Wróg dopiero rozpoznaje Twoje umocnienia.'
        }
      },

      units: [],
      passiveTimer: 0,
      autoMineTimer: 0,
      autonomyTimer: 0,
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
        defId: def.id, level: 1, x, y: gy, w: def.w, h: def.h,
        dir, isOpen: false, pitfallOpenTimer: 0, pitfallCooldown: 0,
        underConstruction: false, buildProgress: 1,
        buildTimeTotal: computeBuildTimeSec(def), activeBuilders: 0,
        hp: def.hp, maxHp: def.hp, fireCooldown: 0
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
    addStartUnit('worker', 17);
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

  function getProsperityState(session) {
    const food = (session && session.resources) ? (session.resources.food || 0) : 50;
    if (food >= 120) {
      return { state: 'prosperity', workMult: 1.10, settlerSec: 24, label: 'Dobrobyt (+10% pracy)' };
    }
    if (food <= 0.5) {
      return { state: 'starvation', workMult: 0.85, settlerSec: 999, label: 'Głód (-15% pracy!)' };
    }
    return { state: 'normal', workMult: 1.0, settlerSec: 35, label: 'Stabilnie' };
  }

  function getAuraMultiplier(session) {
    let mult = 1.0;
    let barracksBonus = 0;
    let hasStatue = false;
    let goldKillBonus = 0;

    session.world.structures.forEach((st) => {
      if (st.underConstruction) return;
      if (st.defId === 'barracks') {
        const lvl = st.level || 1;
        const b = 0.15 + Math.min(4, lvl - 1) * 0.06 + (lvl >= 6 ? (lvl - 5) * 0.08 : 0);
        barracksBonus = Math.max(barracksBonus, b);
      }
      if (st.defId === 'decor_king_statue') hasStatue = true;
      if (st.defId === 'decor_card_arch') goldKillBonus = Math.max(goldKillBonus, 0.12);
    });
    if (hasStatue) mult += 0.15;

    const prosp = getProsperityState(session);
    return {
      workMult: Number((mult * prosp.workMult).toFixed(3)),
      atkMult: mult + barracksBonus,
      goldKillMult: 1 + goldKillBonus,
      prosperity: prosp
    };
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
      if (st.defId === 'farm_wheat') farmPower += 1 + (lvl - 1) * 0.48;
      if (st.defId === 'sawmill') sawmillPower += 1 + (lvl - 1) * 0.56;
      if (st.defId === 'house_cottage' && lvl >= 5) nobleHouseBonusGold += (lvl === 5 ? 10 : (lvl === 6 ? 18 : 28));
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
    session.ratesPerMin.stone = Math.round((5 + Math.min(24, shaftLevels * 4)) * aura.workMult);
    session.ratesPerMin.iron = Math.round(Math.min(14, shaftLevels * 2.0) * aura.workMult);
    session.ratesPerMin.gold = Math.round((14 + pop * 3 + nobleHouseBonusGold) * aura.workMult);
  }

  // =========================================================================
  // 9. BUDOWANIE NA SIATCE, KOPANIE, ZASYPYWANIE DZIUR I ZDOLNOŚCI KRÓLA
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
    if (def.isBridge) return true;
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
    if (session.defense.phase !== 'prep') return { ok: false, reason: 'Budowanie jest możliwe wyłącznie w czasie przygotowań.' };
    if (!isDlcUnlocked(session, def.dlcKey)) return { ok: false, reason: 'Ten dodatek DLC jest jeszcze zablokowany.' };
    if (session.defense.waveNumber < (def.unlockWave || 1)) return { ok: false, reason: `Ta budowla odblokuje się na Fali ${def.unlockWave}.` };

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

      if (def.isPitfall) {
        if (t !== TILES.AIR) return { ok: false, reason: 'Kładkę-Zapadnię stawia się wyłącznie nad wykopanym suchym rowem (nie na wodzie).' };
        if (!world.inBounds(gx, gy + 1) || world.getTile(gx, gy + 1) !== TILES.AIR) {
          return { ok: false, reason: 'Pod Kładką-Zapadnią musi być wykopany dół (co najmniej 1 puste pole).' };
        }
      } else {
        const validTile = (t === TILES.AIR) || isWaterSurface(world, gx, gy);
        if (!validTile) return { ok: false, reason: `${def.name} stawiasz w powietrzu, nad wykopaną dziurą albo na powierzchni wody.` };
      }

      if (getStructureAt(world, gx, gy)) return { ok: false, reason: 'Tu już stoi inna budowla lub plac budowy.' };

      const touchesSide = isBridgeAnchorCell(world, gx - 1, gy) || isBridgeAnchorCell(world, gx + 1, gy);
      if (!touchesSide) return { ok: false, reason: `${def.name} musi przylegać z lewej lub prawej strony do muru, terenu albo mostu.` };
      if (!isBridgeAnchoredWithinSpan(world, gx, gy, 10)) return { ok: false, reason: 'Za długi wiszący odcinek mostu (maks. 10 pól bez podpory).' };
      if (!canAfford(session.resources, def.cost)) return { ok: false, reason: 'Za mało surowców.' };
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
        if (below && belowDef && !belowDef.isPitfall) {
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
      defId: def.id, level: 1, x: gx, y: gy, w: def.w, h: def.h,
      dir: dir === -1 ? -1 : 1, isOpen: false,
      pitfallOpenTimer: 0, pitfallCooldown: 0,
      underConstruction: true, buildProgress: 0, buildTimeTotal: buildTime, activeBuilders: 0,
      hp: Math.max(25, Math.round(def.hp * 0.25)), maxHp: def.hp, fireCooldown: 0
    };
    registerStructure(session.world, st);
    if (fxCallbacks.onBuild) fxCallbacks.onBuild(st);
    const usedQueue = getActiveBuildSiteCount(session);
    return { ok: true, structure: st, buildTime, queueUsed: usedQueue, queueMax: MAX_BUILD_QUEUE };
  }

  function rotateStructureAt(session, gx, gy) {
    if (session.defense.phase !== 'prep') return { ok: false, reason: 'Nie można przebudowywać w trakcie fali.' };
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

  function salvageStructureAt(session, gx, gy, callbacks = {}) {
    if (session.defense.phase !== 'prep') return { ok: false, reason: 'Nie można rozbierać w trakcie fali.' };
    const st = getStructureAt(session.world, gx, gy);
    if (!st) return { ok: false, reason: 'Brak budowli na tym polu.' };
    const def = BLOCK_MAP.get(st.defId);
    if (def && def.isEnemyStruct) return { ok: false, reason: 'Wrogie mosty mogą rozbić Twoi żołnierze z bliska.' };

    const wasSite = Boolean(st.underConstruction);
    const refund = getSalvageRefund(st);

    unregisterStructure(session.world, st.uid, callbacks);
    for (const [k, v] of Object.entries(refund)) {
      session.resources[k] = (session.resources[k] || 0) + v;
    }

    for (let i = 0; i < session.units.length; i++) {
      const u = session.units[i];
      if (u && u.assignedBuildUid === st.uid) {
        u.assignedBuildUid = null; u.isBuildingNow = false; u.path = [];
      }
    }

    if (session.selectedStructId === st.uid) session.selectedStructId = null;
    recomputeRates(session);
    return { ok: true, structure: st, wasSite, refund };
  }

  function addDigRect(session, x1, y1, x2, y2) {
    if (session.defense.phase !== 'prep') return { ok: false, reason: 'Kopanie wstrzymane podczas fali.' };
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
          world.digOrders.set(key, { x, y, progress: 0, auto: false, skipUntil: 0, failCount: 0, createdAt: now, unreachableSec: 0 });
          added++;
          currentManual++;
        } else if (existing.auto) {
          existing.auto = false; existing.skipUntil = 0; existing.failCount = 0; existing.createdAt = now; existing.unreachableSec = 0;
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
            u.assignedDigKey = null; u.path = []; u.digStuckTimer = 0;
          }
        }
      }
    }
    return { ok: true, removed };
  }

  function canFillTile(session, gx, gy, freeMode = false) {
    const world = session.world;
    if (!world.inBounds(gx, gy)) return { ok: false, reason: 'Poza mapą.' };
    if (!freeMode && session.defense.phase !== 'prep') return { ok: false, reason: 'Zasypywanie terenu dostępne tylko w czasie przygotowań.' };
    if (gx < 13 || gx > world.spawnX - 4) return { ok: false, reason: 'Poza dozwoloną strefą robót.' };
    if (gy < world.surfaceY[gx] || gy >= world.height - 2) return { ok: false, reason: 'Możesz zasypywać wyłącznie wykopane dziury i tunele (od linii gruntu w dół).' };
    if (world.getTile(gx, gy) !== TILES.AIR) return { ok: false, reason: 'To pole nie jest puste.' };
    const st = getStructureAt(world, gx, gy);
    if (st && st.defId !== 'mine_shaft' && !st.autoPlaced) return { ok: false, reason: 'Na tym polu stoi już budowla.' };
    if (!freeMode && !canAfford(session.resources, FILL_TILE_COST)) return { ok: false, reason: 'Potrzeba 3 Kamienia na zasypanie 1 pola.' };
    return { ok: true };
  }

  function fillTerrainAt(session, gx, gy, callbacks = {}, freeMode = false) {
    const check = canFillTile(session, gx, gy, freeMode);
    if (!check.ok) return check;

    const world = session.world;
    if (!freeMode) spendResources(session.resources, FILL_TILE_COST);

    const st = getStructureAt(world, gx, gy);
    if (st && (st.defId === 'mine_shaft' || st.autoPlaced)) {
      unregisterStructure(world, st.uid, { skipCollapse: true });
    }

    world.digOrders.delete(`${gx},${gy}`);
    const sy = world.surfaceY[gx];
    const fillTile = gy === sy ? TILES.GRASS : (gy <= sy + 3 ? TILES.DIRT : TILES.STONE);
    world.setTile(gx, gy, fillTile);

    for (let i = 0; i < session.units.length; i++) {
      const u = session.units[i];
      if (u && u.hp > 0 && Math.round(u.x) === gx && Math.round(u.y) === gy) {
        enforceEntitySurface(u, world, 'ally');
      }
    }

    if (callbacks.onTileFilled) callbacks.onTileFilled(gx, gy, fillTile, freeMode);
    return { ok: true, tile: fillTile };
  }

  function fillTerrainRect(session, x1, y1, x2, y2, callbacks = {}) {
    if (session.defense.phase !== 'prep') return { ok: false, filled: 0, reason: 'Zasypywanie dostępne tylko w czasie pokoju.' };
    const world = session.world;
    const minX = clamp(Math.min(x1, x2), 13, world.spawnX - 4);
    const maxX = clamp(Math.max(x1, x2), 13, world.spawnX - 4);
    const minY = clamp(Math.min(y1, y2), 1, world.height - 3);
    const maxY = clamp(Math.max(y1, y2), 1, world.height - 3);

    let filled = 0;
    let outOfStone = false;
    for (let y = maxY; y >= minY; y--) {
      for (let x = minX; x <= maxX; x++) {
        if (!canAfford(session.resources, FILL_TILE_COST)) { outOfStone = true; break; }
        const res = fillTerrainAt(session, x, y, callbacks, false);
        if (res.ok) filled++;
      }
      if (outOfStone) break;
    }

    if (filled === 0 && outOfStone) {
      return { ok: false, filled: 0, reason: 'Za mało kamienia na zasypanie dziury (3 Kamienia / pole).' };
    }
    return { ok: true, filled, outOfStone };
  }

  function autoFillTileByWorker(session, gx, gy, callbacks = {}) {
    return fillTerrainAt(session, gx, gy, callbacks, true);
  }

  function finishDigOrder(session, order, unit, callbacks = {}) {
    const world = session.world;
    const tid = world.getTile(order.x, order.y);
    world.digOrders.delete(`${order.x},${order.y}`);
    world.setTile(order.x, order.y, TILES.AIR);

    const aboveSt = getStructureAt(world, order.x, order.y - 1);
    if (aboveSt && aboveSt.defId === 'torch_post' && aboveSt.autoPlaced) {
      unregisterStructure(world, aboveSt.uid, { skipCollapse: true });
    }

    collapseUnsupportedBridges(world, callbacks);
    maintainAutoMineShaft(world, order.x, order.y);
    if (unit && unit.role === 'miner') maybePlaceAutoTorch(world, order.x, order.y);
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
    if (!isUnitUnlocked(session, unitId)) {
      if (def.dlcKey && !isDlcUnlocked(session, def.dlcKey)) return { ok: false, reason: 'Wymaga odblokowania dodatku DLC.' };
      return { ok: false, reason: `Odblokuje się na Fali ${def.unlockWave}.` };
    }

    const isMerc = def.group === 'merc';
    if (!isMerc && session.defense.phase !== 'prep') {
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

  function triggerKingPower(session, powerId, callbacks = {}) {
    const ai = aiMod();
    if (ai && typeof ai.triggerKingPower === 'function') return ai.triggerKingPower(session, powerId, callbacks);
    return { ok: false, reason: 'Moduł gra-kolonia-ai.js nie został jeszcze załadowany.' };
  }

  function getNextWavePreview(session) {
    const ai = aiMod();
    if (ai && typeof ai.getNextWavePreview === 'function') return ai.getNextWavePreview(session);
    return { waveNumber: session ? session.defense.waveNumber : 1, tags: [], summary: '' };
  }

  function startWaveNow(session, callbacks = {}) {
    const ai = aiMod();
    if (ai && typeof ai.startWaveNow === 'function') return ai.startWaveNow(session, callbacks);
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
  // 10. GŁÓWNA PĘTLA SYMULACJI (NORMALNA GRA + AUTONOMIA + ZAPADNIE + EPILOG)
  // =========================================================================
  function tickSimulation(session, dt, callbacks = {}, opts = {}) {
    if (!session || session.tacticalPaused || session.defense.phase === 'defeat' || session.defense.phase === 'victory_done') return;

    const phase = session.defense.phase;
    const ai = aiMod();
    const realDt = opts.realDt !== undefined ? opts.realDt : dt;

    session.world.structures.forEach((st) => {
      if (st.underConstruction || st.defId !== 'trap_pitfall') return;
      if ((st.pitfallOpenTimer || 0) > 0) {
        st.pitfallOpenTimer = Math.max(0, st.pitfallOpenTimer - dt);
        if (st.pitfallOpenTimer <= 0) session.world.navVersion += 1;
      }
      if ((st.pitfallCooldown || 0) > 0) {
        st.pitfallCooldown = Math.max(0, st.pitfallCooldown - dt);
      }
    });

    const kp = session.defense.kingPowers;
    if (kp) {
      for (const id in kp) {
        if (kp[id] > 0) kp[id] = Math.max(0, kp[id] - dt);
      }
    }

    if (phase === 'victory_march' || phase === 'victory_epilogue') {
      session.passiveTimer += dt;
      if (session.passiveTimer >= 1.0) {
        session.passiveTimer -= 1.0;
        refreshFogForWorld(session.world, session.units);
      }
      if (ai && typeof ai.tickVictorySequence === 'function') {
        ai.tickVictorySequence(session, dt, callbacks);
      }
      return;
    }

    session.economy.progress.playTimeSec += dt;
    // Oddzielny realny czas sesji dla PR i autozapisu (nie przyspiesza się na 2x/3x)
    if (realDt > 0) {
      session.sessionStats.xpDeltaPlaySec += realDt;
      session.sessionStats.autosaveAccSec += realDt;
    }

    // Ciągłe planowanie kopalni między falami (częściej: co 1.5s)
    if (phase === 'prep' && ai && typeof ai.planAutonomousMinerDig === 'function') {
      session.autoMineTimer = (session.autoMineTimer || 0) + dt;
      if (session.autoMineTimer >= 1.5) {
        session.autoMineTimer = 0;
        const hasAutoMiner = session.units.some((u) => u && u.hp > 0 && u.role === 'miner' && u.orderMode === 'auto');
        if (hasAutoMiner) ai.planAutonomousMinerDig(session);
      }
    }

    // Opcjonalny Tryb Autonomii Kolonii (Autopilot z Ustawień)
    if (phase === 'prep' && ai && typeof ai.tickAutonomy === 'function') {
      const s = session.settings || loadSettings();
      if (s.autoPlay) {
        ai.tickAutonomy(session, dt, s, callbacks);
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
          const table = st.defId === 'wall_wood' ? [0,0,0,0, 6, 12, 18, 26] : [0,0,0,0, 7, 14, 22, 34];
          st.hp = Math.min(st.maxHp, st.hp + (table[lvl] || 14));
        }
      });

      const prosp = getProsperityState(session);
      if (phase === 'prep' && session.resources.food >= 35) {
        const regularPop = session.units.filter((u) => u.hp > 0 && u.contractSec <= 0).length;
        if (regularPop < getBedsCapacity(session)) {
          session.settlerTimer += 1;
          if (session.settlerTimer >= prosp.settlerSec) {
            session.settlerTimer = 0;
            const sx = session.world.kingX + 4;
            const nu = createUnit(session, 'worker', sx, session.world.surfaceY[sx] - 1);
            nu.tasks = buildUnitTaskQueue(session, nu);
            session.units.push(nu);
            if (callbacks.onToast) {
              callbacks.onToast(prosp.state === 'prosperity' ? 'Dobrobyt przyciągnął nowego osadnika!' : 'Nowy osadnik dołączył do kolonii!');
            }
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
  // 11. ZAPIS I ODCZYT (.JSON + AUTOZAPIS)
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
        aiMemory: session.defense.aiMemory,
        kingPowers: session.defense.kingPowers || { arrow_volley: 0, war_horn: 0, emergency_repair: 0 }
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
        pitfallOpenTimer: 0,
        pitfallCooldown: 0,
        underConstruction: isUnder,
        buildProgress: isUnder ? clamp(Number(st.buildProgress) || 0, 0, 0.99) : 1,
        buildTimeTotal: Number(st.buildTimeTotal) || computeBuildTimeSec(def),
        activeBuilders: 0
      }, st);
      cleanSt.activeBuilders = 0;
      cleanSt.pitfallOpenTimer = 0;
      registerStructure(w, cleanSt);
    });

    w.digOrders.clear();
    (raw.world.digOrders || []).forEach((o) => w.digOrders.set(`${o.x},${o.y}`, Object.assign({ auto: false, skipUntil: 0, failCount: 0, createdAt: 0, unreachableSec: 0 }, o)));

    base.resources = Object.assign(base.resources, raw.resources || {});
    base.economy.progress = Object.assign(base.economy.progress, raw.progress || {});
    base.defense.phase = 'prep';
    base.defense.waveNumber = clamp(Number(raw.defense.waveNumber) || 1, 1, FINAL_WAVE);
    base.defense.basePrepSec = Math.max(90, Number(raw.defense.basePrepSec) || 105);
    base.defense.prepRemainingSec = Math.max(30, Number(raw.defense.prepRemainingSec) || base.defense.basePrepSec);
    base.defense.delaysUsed = Number(raw.defense.delaysUsed) || 0;
    base.defense.throne = Object.assign({ hp: 1500, maxHp: 1500 }, raw.defense.throne || {});
    base.defense.aiMemory = Object.assign(base.defense.aiMemory, raw.defense.aiMemory || {});
    base.defense.kingPowers = Object.assign({ arrow_volley: 0, war_horn: 0, emergency_repair: 0 }, raw.defense.kingPowers || {});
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
      nu.jumpArc = null;
      nu.isJumping = false;
      nu.burnTimer = 0;
      nu.poisonTimer = 0;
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
    if (!session || session.defense.phase === 'defeat' || session.defense.phase === 'victory_march' || session.defense.phase === 'victory_epilogue' || session.defense.phase === 'victory_done') return false;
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
          summary: `Fala ${session.defense.waveNumber}/${FINAL_WAVE} · Ludzie: ${session.units.length} · Złoto: ${Math.floor(session.resources.gold)}`,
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
    FINAL_WAVE,
    TILES,
    FOG,
    ENEMY_TIERS,
    KING_POWERS,
    KING_POWER_MAP,
    GAME_SPEEDS,
    MAX_JUMP_GAP,
    VETERAN_KILL_THRESHOLD,
    FILL_TILE_COST,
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
    normalizeGraphicsQuality,
    loadSettings,
    saveSettings,
    syncSessionSettings,
    computeBuildTimeSec,
    createSession,
    createUnit,
    setGameSpeed,
    toggleTacticalPause,
    isSolidTerrain,
    isWaterSurface,
    getStructureAt,
    getActiveStructureAt,
    getPitfallResetTime,
    registerStructure,
    unregisterStructure,
    collapseUnsupportedBridges,
    getActiveBuildSiteCount,
    completeConstructionSite,
    placeEpilogueSite,
    placeEnemyBridgeAt,
    ensureAutoLadderAt,
    maintainAutoMineShaft,
    maybePlaceAutoTorch,
    revealFogCircle,
    findUnbridgedSurfaceGaps,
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
    getProsperityState,
    getAuraMultiplier,
    canAfford,
    spendResources,
    recomputeRates,
    isUnitUnlocked,
    isBlockUnlocked,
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
    getStructureTotalInvestedCost,
    getSalvageRefund,
    getStructureNextPerk,
    upgradeStructure,
    getWallChainUpgradeInfo,
    upgradeWallChain,
    isDlcUnlocked,
    canPlaceStructure,
    placeStructure,
    rotateStructureAt,
    toggleGateAt,
    salvageStructureAt,
    addDigRect,
    removeDigRect,
    canFillTile,
    fillTerrainAt,
    fillTerrainRect,
    autoFillTileByWorker,
    finishDigOrder,
    recruitUnit,
    getRepairAllInfo,
    repairAllStructures,
    triggerKingPower,
    getNextWavePreview,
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
