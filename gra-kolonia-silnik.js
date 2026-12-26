/* ==========================================================================
   MECEPY GRY — Średniowieczna Kolonia Króla: Silnik Logiki, Generatora i AI
   Plik: gra-kolonia-silnik.js (Plik 2/3)
   Wykorzystuje GameEngine v2.0: RNG, ProcGen (Simplex Noise), Math2D, Storage.
   Architektura:
     - 4 rozmiary map (Kompaktowa / Standardowa / Ogromna / Królewska)
     - Szczelne niecki wodne (zero wiszącej wody bez ścianek) + pływanie po tafli
     - Ruch krokowy A* (L-shaped) bez przenikania po skosie przez bloki i ziemię
     - Twarde kolizje z murami (1x2): wrogowie zatrzymują się i niszczą mury
     - Zapis/odczyt .json + ustawienia głośności całej gry i muzyki
   Eksport globalny: window.KoloniaSilnik
   ========================================================================== */
(function () {
  'use strict';

  const SAVE_SIG = 'MECEPY_KOLONIA_V3';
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
  // 1. ROZMIARY MAP, PRESETY GENERATORA, TRUDNOŚĆ I USTAWIENIA AUDIO/GRY
  // =========================================================================
  const WORLD_SIZES = Object.freeze([
    { id: 'compact',  label: 'Kompaktowa',  desc: 'Szybkie starcia (96×42)',      width: 96,  height: 42 },
    { id: 'standard', label: 'Standardowa', desc: 'Zrównoważona mapa (140×48)',   width: 140, height: 48 },
    { id: 'large',    label: 'Ogromna',     desc: 'Rozległe królestwo (196×54)',  width: 196, height: 54 },
    { id: 'royal',    label: 'Królewska',   desc: 'Wielkie oblężenia (256×60)',   width: 256, height: 60 }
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
      desc: 'Więcej surowców na start, łagodniejsze fale i więcej czasu na rozbudowę.',
      startRes: { gold: 300, wood: 220, stone: 150, iron: 50, food: 160 },
      enemyHpMult: 0.82,
      enemyDmgMult: 0.80,
      prepSec: 65,
      scoreMult: 0.85
    },
    normal: {
      id: 'normal',
      label: 'Standardowy',
      desc: 'Zbalansowane tempo fal, uczciwa ekonomia i aktywna adaptacja wroga.',
      startRes: { gold: 220, wood: 160, stone: 100, iron: 30, food: 125 },
      enemyHpMult: 1.0,
      enemyDmgMult: 1.0,
      prepSec: 50,
      scoreMult: 1.0
    },
    hard: {
      id: 'hard',
      label: 'Oblężenie (Trudny)',
      desc: 'Silniejsi najeźdźcy, szybsze fale i wymagająca walka o przetrwanie.',
      startRes: { gold: 170, wood: 130, stone: 80, iron: 20, food: 105 },
      enemyHpMult: 1.28,
      enemyDmgMult: 1.25,
      prepSec: 40,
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
  // 2. KATALOG KONSTRUKCJI (DOPASOWANY DO DROBNEJ SIATKI 24px)
  //    Mury 1×2 (48px) twardo blokują wrogów; Schody 2×2 (48×48px) pasują 1:1
  // =========================================================================
  const BLOCKS = Object.freeze([
    {
      id: 'wall_wood', name: 'Palisada', cat: 'obrona', w: 1, h: 2, hp: 220, armor: 2,
      cost: { wood: 18 }, solidForEnemy: true, solidForAlly: true, standOnTop: true,
      desc: 'Wysoka bariera z zaostrzonych bali (2 kafelki). Zatrzymuje wrogów; łucznicy mogą stać na szczycie.'
    },
    {
      id: 'wall_stone', name: 'Mur kamienny', cat: 'obrona', w: 1, h: 2, hp: 480, armor: 7,
      cost: { stone: 24, gold: 10 }, solidForEnemy: true, solidForAlly: true, standOnTop: true,
      desc: 'Ciężki mur z blankami. Wrogowie muszą go rozbić, aby przejść dalej.'
    },
    {
      id: 'gate_wood', name: 'Brama z kratą', cat: 'obrona', w: 1, h: 2, hp: 380, armor: 5,
      cost: { wood: 25, iron: 6 }, solidForEnemy: true, solidForAlly: false, standOnTop: true,
      isGate: true,
      desc: 'Przepuszcza Twoich ludzi i wojsko, a twardo zatrzymuje wrogów.'
    },
    {
      id: 'tower_archer', name: 'Wieża łucznicza', cat: 'obrona', w: 2, h: 3, hp: 420, armor: 6,
      cost: { wood: 35, stone: 30, gold: 25 }, solidForEnemy: true, solidForAlly: false, standOnTop: true,
      isTower: true, range: 16.0, damage: 24, fireInterval: 1.2,
      desc: 'Automatycznie ostrzeliwuje najeźdźców. Z łucznikiem obok strzela jeszcze szybciej.'
    },
    {
      id: 'spikes', name: 'Kolce obronne', cat: 'obrona', w: 1, h: 1, hp: 140, armor: 1,
      cost: { wood: 12, iron: 6 }, solidForEnemy: false, solidForAlly: false, rotatable: true,
      isSpikes: true, dps: 18,
      desc: 'Ranią i spowalniają wrogów przechodzących po polu. Klawisz R obraca kierunek.'
    },
    {
      id: 'stairs_wood', name: 'Schody drewniane', cat: 'przejscia', w: 2, h: 2, hp: 140, armor: 1,
      cost: { wood: 14 }, solidForEnemy: false, solidForAlly: false, isStairs: true, standOnTop: true, rotatable: true,
      desc: 'Dopasowane do wysokości murów — pozwalają łucznikom wchodzić na blanki. Obrót: klawisz R.'
    },
    {
      id: 'stairs_stone', name: 'Schody kamienne', cat: 'przejscia', w: 2, h: 2, hp: 320, armor: 5,
      cost: { stone: 18 }, solidForEnemy: false, solidForAlly: false, isStairs: true, standOnTop: true, rotatable: true,
      desc: 'Wytrzymałe schody z żelazną barierką na mury i wieże. Obrót: klawisz R.'
    },
    {
      id: 'mine_shaft', name: 'Szyb górniczy', cat: 'przejscia', w: 1, h: 1, hp: 140, armor: 2,
      cost: { wood: 6 }, solidForEnemy: false, solidForAlly: false, isLadder: true, lightRadius: 4.5,
      desc: 'Pionowa drabina z latarnią — górnicy schodzą nią w głąb podziemi.'
    },
    {
      id: 'torch_post', name: 'Pochodnia', cat: 'przejscia', w: 1, h: 1, hp: 70, armor: 0,
      cost: { wood: 6, gold: 4 }, solidForEnemy: false, solidForAlly: false, lightRadius: 6.8,
      desc: 'Rozświetla okolicę oraz korytarze kopalni i trwale rozprasza mgłę.'
    },
    {
      id: 'house_cottage', name: 'Chata osadników', cat: 'kolonia', w: 3, h: 2, hp: 280, armor: 2,
      cost: { wood: 35, stone: 12 }, solidForEnemy: false, solidForAlly: false, standOnTop: true,
      beds: 4, lightRadius: 4.0,
      desc: 'Zapewnia 4 łóżka dla mieszkańców i przyciąga nowych osadników.'
    },
    {
      id: 'farm_wheat', name: 'Farma zboża', cat: 'kolonia', w: 3, h: 1, hp: 160, armor: 0,
      cost: { wood: 25, gold: 10 }, solidForEnemy: false, solidForAlly: false,
      foodPerMin: 20,
      desc: 'Produkuje żywność dla kolonii. Z rolnikiem na polu plony są podwójne.'
    },
    {
      id: 'barracks', name: 'Koszary gwardii', cat: 'kolonia', w: 3, h: 3, hp: 520, armor: 6,
      cost: { wood: 45, stone: 50, gold: 35 }, solidForEnemy: false, solidForAlly: false, standOnTop: true,
      healsAllies: true,
      desc: 'Leczy pobliskich żołnierzy i podnosi siłę ataku armii (+15%).'
    },
    {
      id: 'trap_mine_saper', name: 'Mina saperska', cat: 'dlc', w: 1, h: 1, hp: 90, armor: 0,
      cost: { gold: 35, iron: 10 }, solidForEnemy: false, solidForAlly: false,
      isMine: true, blastDamage: 155, blastRadius: 3.4, dlcKey: 'game_saper_master',
      desc: 'Dodatek z Sapera: wybucha pod wrogami, zadając potężne obrażenia obszarowe.'
    },
    {
      id: 'decor_king_statue', name: 'Posąg Króla', cat: 'dlc', w: 1, h: 2, hp: 340, armor: 5,
      cost: { stone: 25, gold: 40 }, solidForEnemy: false, solidForAlly: false,
      auraBoost: true, dlcKey: 'rank_tier_2',
      desc: 'Dodatek za rangę Srebro I+: przyspiesza pracę i walkę wszystkich jednostek o 15%.'
    }
  ]);

  const BLOCK_MAP = new Map(BLOCKS.map((b) => [b.id, b]));

  // =========================================================================
  // 3. KATALOG JEDNOSTEK I NAJEMNIKÓW
  // =========================================================================
  const UNITS = Object.freeze([
    {
      id: 'worker', name: 'Robotnik', group: 'civil', hp: 100, dmg: 7, range: 1.5, speed: 4.3,
      cost: { gold: 25, food: 15 },
      desc: 'Kopie wyznaczone tunele, ścina drewno i automatycznie naprawia uszkodzone mury.'
    },
    {
      id: 'farmer', name: 'Rolnik', group: 'civil', hp: 90, dmg: 5, range: 1.4, speed: 4.1,
      cost: { gold: 25, food: 10 },
      desc: 'Pracuje na farmach zboża, podwajając produkcję żywności.'
    },
    {
      id: 'miner', name: 'Górnik', group: 'civil', hp: 120, dmg: 10, range: 1.5, speed: 4.1,
      cost: { gold: 35, food: 15 },
      desc: 'Kopie 2x szybciej od robotnika i wydobywa dodatkowe żelazo oraz złoto.'
    },
    {
      id: 'knight', name: 'Rycerz', group: 'army', hp: 220, dmg: 25, range: 1.7, speed: 4.6,
      cost: { gold: 50, iron: 8, food: 20 },
      desc: 'Ciężka piechota. Przechwytuje wrogów i cofa się po leczenie przy niskim HP.'
    },
    {
      id: 'archer', name: 'Łucznik', group: 'army', hp: 125, dmg: 20, range: 13.0, speed: 4.9,
      cost: { gold: 45, wood: 15, food: 15 },
      desc: 'Wchodzi po schodach na mury i wieże (+25% zasięgu z wysokości) i utrzymuje dystans.'
    },
    {
      id: 'merc_berserker', name: 'Najemnik: Berserker', group: 'merc', hp: 330, dmg: 40, range: 1.8, speed: 5.5,
      cost: { gold: 75 }, contractSec: 60,
      desc: 'Natychmiastowe wsparcie w trakcie fali na 60s. Rozbija tarany i ciężką piechotę.'
    },
    {
      id: 'merc_crossbow', name: 'Najemnik: Kusznik', group: 'merc', hp: 175, dmg: 35, range: 15.5, speed: 5.2,
      cost: { gold: 80 }, contractSec: 60,
      desc: 'Natychmiastowe wsparcie na 60s. Przebija pancerz wrogów z ogromnego dystansu.'
    }
  ]);

  const UNIT_MAP = new Map(UNITS.map((u) => [u.id, u]));

  const UNIT_NAMES = Object.freeze([
    'Marek', 'Janek', 'Bolesław', 'Wacław', 'Dobromir', 'Zawisza', 'Mieszko', 'Kazimierz',
    'Wojciech', 'Stanisław', 'Leszek', 'Gniewko', 'Bogdan', 'Siemowit', 'Radek', 'Tomek'
  ]);

  // =========================================================================
  // 4. GENERATOR ŚWIATA 2D (DUŻE MAPY + SZCZELNE NIECKI WODNE)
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

    // 1. Profil wysokości (płaski teren startowy 0..32 oraz przy obozie wroga)
    for (let x = 0; x < width; x++) {
      let y = baseY;
      if (x <= 32) {
        y = baseY;
      } else if (x >= width - 16) {
        y = baseY + (preset.id === 'high_citadel' ? 3 : 0);
      } else {
        const n = noise.fbm(x * 0.055, 1.4, { octaves: 3 });
        const slope = preset.id === 'high_citadel' ? ((x - 32) / Math.max(1, width - 48)) * 3.5 : 0;
        y = Math.round(baseY + (n - 0.5) * 2 * preset.hillAmp + slope);
      }
      surfaceY[x] = clamp(y, 13, height - 18);
    }

    // Wygładzenie zboczy: różnica wysokości między sąsiednimi kolumnami nigdy nie przekracza 1 kafelka
    for (let pass = 0; pass < 6; pass++) {
      for (let x = 1; x < width - 1; x++) {
        if (x <= 31 || x >= width - 15) continue;
        if (surfaceY[x] > surfaceY[x - 1] + 1) surfaceY[x] = surfaceY[x - 1] + 1;
        if (surfaceY[x] < surfaceY[x - 1] - 1) surfaceY[x] = surfaceY[x - 1] - 1;
      }
    }

    // 2. Wyznaczenie szczelnych niecek wodnych (PRZED wypełnieniem kafelków)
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

          // Ujednolicenie brzegów niecki — woda zawsze leży w zagłębieniu między dwoma brzegami tej samej wysokości
          const bankY = clamp(Math.max(surfaceY[leftX - 1], surfaceY[rightX + 1]), 14, height - 14);
          for (let bx = leftX - 2; bx <= rightX + 2; bx++) {
            surfaceY[bx] = bankY;
          }
          // Łagodne wyprowadzenie terenu na zewnątrz brzegów (max 1 kafelek na kolumnę)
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

    // 3. Wypełnienie warstw geologicznych
    for (let x = 0; x < width; x++) {
      const sy = surfaceY[x];
      for (let y = 0; y < height; y++) {
        const idx = y * width + x;
        if (y < sy) {
          tiles[idx] = TILES.AIR;
        } else if (y === sy) {
          tiles[idx] = TILES.GRASS;
        } else if (y <= sy + 3) {
          tiles[idx] = TILES.DIRT;
        } else if (y >= height - 2) {
          tiles[idx] = TILES.BEDROCK;
        } else {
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

    // 4. Wycięcie i zalanie szczelnych niecek wodnych (ze ściankami po bokach i dnem pod spodem)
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
        // Dno niecki zawsze pełne (ziemia/kamień)
        const floorY = Math.min(height - 3, b.bankY + depth);
        tiles[floorY * width + wx] = TILES.DIRT;
        surfaceY[wx] = b.bankY;
      }
      // Gwarantowane solidne ścianki brzegowe z lewej i z prawej niecki
      for (let d = 0; d <= 3; d++) {
        const wy = b.bankY + d;
        if (wy >= height - 2) continue;
        const leftIdx = wy * width + (b.leftX - 1);
        const rightIdx = wy * width + (b.rightX + 1);
        if (!isSolidTerrain(tiles[leftIdx])) tiles[leftIdx] = d === 0 ? TILES.GRASS : TILES.DIRT;
        if (!isSolidTerrain(tiles[rightIdx])) tiles[rightIdx] = d === 0 ? TILES.GRASS : TILES.DIRT;
      }
    }

    // 5. Post-walidacja: absolutne zero wiszącej wody bez podparcia/ścianek
    for (let y = 1; y < height - 2; y++) {
      for (let x = 1; x < width - 1; x++) {
        if (tiles[y * width + x] !== TILES.WATER) continue;
        if (tiles[y * width + (x - 1)] === TILES.AIR) tiles[y * width + (x - 1)] = tiles[(y - 1) * width + (x - 1)] === TILES.AIR ? TILES.GRASS : TILES.DIRT;
        if (tiles[y * width + (x + 1)] === TILES.AIR) tiles[y * width + (x + 1)] = tiles[(y - 1) * width + (x + 1)] === TILES.AIR ? TILES.GRASS : TILES.DIRT;
        if (tiles[(y + 1) * width + x] === TILES.AIR) tiles[(y + 1) * width + x] = TILES.DIRT;
      }
    }

    // 6. Mgła podziemna
    for (let x = 0; x < width; x++) {
      const sy = surfaceY[x];
      for (let y = 0; y < height; y++) {
        const idx = y * width + x;
        if (!cfg.undergroundFog || y <= sy + 2) {
          fog[idx] = FOG.VISIBLE;
        } else {
          fog[idx] = FOG.HIDDEN;
        }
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
        revealFogCircle(world, gx, gy, u.role === 'miner' ? 4.8 : 3.2);
      }
    }
  }

  // =========================================================================
  // 5. PATHFINDING A* + RUCH KROKOWY L-SHAPED (ZERO PRZENIKANIA PRZEZ TEREN!)
  // =========================================================================
  function isCellBlockedFor(world, gx, gy, faction) {
    if (!world.inBounds(gx, gy)) return true;
    const tid = world.getTile(gx, gy);
    if (isSolidTerrain(tid)) return true;
    // Woda pod powierzchnią jest ZABLOKOWANA — postacie pływają wyłącznie na górnej tafli!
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
    const maxNodes = opts.maxNodes || 750;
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
    const heur = (x, y) => Math.abs(x - goalX) + Math.abs(y - goalY) * 1.15;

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

      if (cur.id === goalId) {
        return rebuildPlatformPath(cameFrom, goalId, W);
      }

      const ch = heur(cur.x, cur.y);
      if (ch < bestH) {
        bestH = ch;
        bestId = cur.id;
      }

      const curG = gScore[cur.id];
      const onClimb = hasClimbableAt(world, cur.x, cur.y);
      const stCur = getStructureAt(world, cur.x, cur.y);
      const onLadder = Boolean(stCur && BLOCK_MAP.get(stCur.defId) && BLOCK_MAP.get(stCur.defId).isLadder);

      // 1. Ruch poziomy, wejście o 1 w górę, zejście/zeskok
      for (let dir = -1; dir <= 1; dir += 2) {
        const nx = cur.x + dir;
        if (nx < 0 || nx >= W) continue;

        const waterPenalty = world.getTile(nx, cur.y) === TILES.WATER ? 1.85 : 0;

        // A. Równy poziom (w tym wejście na taflę wody jeśli ten sam y)
        if (isStandable(world, nx, cur.y, faction)) {
          pushNeighbor(cur.id, curG, nx, cur.y, 1.0 + waterPenalty);
        } else if (!isCellBlockedFor(world, nx, cur.y, faction)) {
          // B. Zejście z progu / wejście do niecki wodnej / bezpieczny zeskok (do 3 kafelków)
          const dropY = findGroundBelow(world, nx, cur.y + 1, faction, 3);
          if (dropY !== null) {
            const dropWaterPen = world.getTile(nx, dropY) === TILES.WATER ? 1.5 : 0;
            pushNeighbor(cur.id, curG, nx, dropY, 1.12 + (dropY - cur.y) * 0.4 + dropWaterPen);
          }
        }

        // C. Wejście o 1 kafelek w górę (łagodne wzgórze, schody, wyjście z wody na brzeg)
        // Wymagamy wolnego pola nad głową (cur.x, cur.y - 1) — zero przenikania przez sufit!
        if (!isCellBlockedFor(world, cur.x, cur.y - 1, faction) && isStandable(world, nx, cur.y - 1, faction)) {
          const destClimb = hasClimbableAt(world, nx, cur.y - 1);
          const stepCost = (onClimb || destClimb) ? 1.08 : 1.38;
          pushNeighbor(cur.id, curG, nx, cur.y - 1, stepCost);
        }

        // D. Wspinaczka drabiniarza na mury (do 3 kafelków w górę po zewnętrznej krawędzi!)
        if (canClimbWalls && isCellBlockedFor(world, nx, cur.y, faction)) {
          let clearAbove = true;
          for (let up = 1; up <= 3; up++) {
            const uy = cur.y - up;
            if (uy < 1 || isCellBlockedFor(world, cur.x, uy, faction)) {
              clearAbove = false;
              break;
            }
            if (clearAbove && isStandable(world, nx, uy, faction)) {
              pushNeighbor(cur.id, curG, nx, uy, 2.3 + up * 0.65);
              break;
            }
          }
        }
      }

      // 2. Ruch pionowy na szybie górniczym i po schodach (2×2)
      if (onClimb) {
        if (!isCellBlockedFor(world, cur.x, cur.y - 1, faction) && (onLadder || hasClimbableAt(world, cur.x, cur.y - 1) || hasSolidSupportBelow(world, cur.x, cur.y - 1))) {
          pushNeighbor(cur.id, curG, cur.x, cur.y - 1, 1.12);
        }
        if (!isCellBlockedFor(world, cur.x, cur.y + 1, faction) && (onLadder || hasClimbableAt(world, cur.x, cur.y + 1) || isStandable(world, cur.x, cur.y + 1, faction))) {
          pushNeighbor(cur.id, curG, cur.x, cur.y + 1, 1.05);
        }
      } else {
        const belowSt = getStructureAt(world, cur.x, cur.y + 1);
        const belowDef = belowSt ? BLOCK_MAP.get(belowSt.defId) : null;
        if (belowDef && (belowDef.isLadder || belowDef.isStairs)) {
          pushNeighbor(cur.id, curG, cur.x, cur.y + 1, 1.08);
        }
      }
    }

    if (allowPartial && bestId !== startId) {
      return rebuildPlatformPath(cameFrom, bestId, W);
    }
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

  /**
   * BEZPRZENIKANIOWY RUCH KROKOWY (L-SHAPED):
   * - Gdy postać wchodzi w górę (wp.y < entity.y): najpierw idzie pionowo w górę ponad krawędź,
   *   dopiero potem poziomo na nowy kafelek (nigdy nie ścina narożnika ziemi/muru!).
   * - Gdy postać schodzi w dół (wp.y > entity.y): najpierw wychodzi poziomo na krawędź,
   *   dopiero potem schodzi/zeskakuje w dół (nigdy nie wchodzi pod ziemię!).
   * - Przed każdym krokiem sprawdza twardą kolizję z blokami i aktualizuje stan `inWater`.
   */
  function moveEntityAlongPath(entity, world, dt, speed, faction) {
    if (!entity.path || entity.path.length === 0) {
      entity.vx = 0;
      enforceEntitySurface(entity, world, faction);
      return false;
    }

    const wp = entity.path[0];
    const curGx = Math.round(entity.x);
    const curGy = Math.round(entity.y);

    // Jeśli cel stał się zablokowany (np. postawiono mur), zatrzymaj natychmiast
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
      // WCHODZENIE W GÓRĘ: najpierw pionowo na wysokość wp.y, potem poziomo na wp.x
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
      // SCHODZENIE W DÓŁ: najpierw poziomo nad przepaść/stopień wp.x, potem w dół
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
      // PIONOWE OPADANIE / SCHODZENIE W DÓŁ
      const stepY = Math.min(Math.abs(dy), maxStep * 1.45);
      const nextY = entity.y + stepY;
      if (!isCellBlockedFor(world, Math.round(entity.x), Math.ceil(nextY - 0.1), faction)) {
        entity.y = nextY;
        entity.vx = 0;
      } else {
        entity.path = [];
      }
    } else {
      // CZYSTY RUCH POZIOMY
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

  // Twarda ochrona: postać NIGDY nie utknie w ziemi ani pod taflą wody
  function enforceEntitySurface(entity, world, faction) {
    const gx = clamp(Math.round(entity.x), 0, world.width - 1);
    let gy = clamp(Math.round(entity.y), 0, world.height - 1);

    // Jeśli postać znalazła się w pełnym terenie lub pod powierzchnią wody -> wypchnij nad najbliższą powierzchnię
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
  // 6. FABRYKA SESJI GRY I EKONOMIA
  // =========================================================================
  function createUnit(session, role, gx, gy) {
    const def = UNIT_MAP.get(role) || UNITS[0];
    const id = session.nextUnitId++;
    const name = UNIT_NAMES[id % UNIT_NAMES.length];
    return {
      id,
      role: def.id,
      name,
      x: gx,
      y: gy,
      vx: 0,
      facing: 1,
      inWater: false,
      hp: def.hp,
      maxHp: def.hp,
      atkCooldown: 0,
      repathTimer: 0,
      contractSec: def.contractSec || 0,
      contractMax: def.contractSec || 0,
      path: [],
      pathNavVersion: 0,
      stateLabel: 'Gotowy',
      kills: 0
    };
  }

  function createSession(worldConfig) {
    const world = createWorld(worldConfig);
    const diff = DIFFICULTIES[world.config.difficulty] || DIFFICULTIES.normal;
    const rng = createRng(world.config.seed);

    const dlcKeys = (window.KoloniaDLC && typeof window.KoloniaDLC.resolveUnlockedDlcKeys === 'function')
      ? window.KoloniaDLC.resolveUnlockedDlcKeys()
      : [];

    const tempoMult = world.config.waveTempo === 'slow' ? 1.35 : (world.config.waveTempo === 'fast' ? 0.72 : 1.0);
    const prepSec = Math.round(diff.prepSec * tempoMult);

    const session = {
      version: 3,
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
      selectedStructId: null,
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
        throne: { hp: 1500, maxHp: 1500 },
        enemies: [],
        spawnQueue: [],
        spawnTimer: 0,
        projectiles: [],
        waveProfileName: 'Zwiad rozbójników',
        aiMemory: {
          towerLosses: 0,
          wallBlockedTime: 0,
          archerKills: 0
        }
      },

      units: [],
      passiveTimer: 0,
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
        x, y: gy, w: def.w, h: def.h,
        dir, isOpen: false,
        hp: def.hp, maxHp: def.hp,
        fireCooldown: 0
      };
      registerStructure(world, st);
    };

    // Startowa osada z murem 1×2, bramą 1×2 i pasującymi schodami 2×2
    placeFree('house_cottage', 14);
    placeFree('farm_wheat', 18);
    placeFree('torch_post', 22);
    placeFree('stairs_wood', 25, 1);
    placeFree('wall_wood', 27);
    placeFree('gate_wood', 28);
    placeFree('wall_wood', 29);

    const addStartUnit = (role, x, yOffset = 0) => {
      const gy = world.surfaceY[x] - 1 - yOffset;
      session.units.push(createUnit(session, role, x, gy));
    };
    addStartUnit('worker', 15);
    addStartUnit('farmer', 19);
    addStartUnit('miner', 22);
    addStartUnit('knight', 24);
    addStartUnit('archer', 27, 2); // stoi od razu na szczycie muru 1×2!

    refreshFogForWorld(world, session.units);
    recomputeRates(session);
    return session;
  }

  function getBedsCapacity(session) {
    let beds = 5;
    session.world.structures.forEach((st) => {
      const def = BLOCK_MAP.get(st.defId);
      if (def && def.beds) beds += def.beds;
    });
    return beds;
  }

  function getAuraMultiplier(session) {
    let mult = 1.0;
    let hasBarracks = false;
    let hasStatue = false;
    session.world.structures.forEach((st) => {
      if (st.defId === 'barracks') hasBarracks = true;
      if (st.defId === 'decor_king_statue') hasStatue = true;
    });
    if (hasStatue) mult += 0.15;
    return { workMult: mult, atkMult: mult + (hasBarracks ? 0.15 : 0) };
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
    let farms = 0;
    let farmers = 0;
    let workers = 0;
    let mines = 0;
    let pop = 0;

    session.world.structures.forEach((st) => {
      if (st.defId === 'farm_wheat') farms++;
      if (st.defId === 'mine_shaft') mines++;
    });

    for (let i = 0; i < session.units.length; i++) {
      const u = session.units[i];
      if (!u || u.hp <= 0) continue;
      if (u.contractSec <= 0) pop++;
      if (u.role === 'farmer') farmers++;
      if (u.role === 'worker') workers++;
    }

    const activeFarms = Math.min(farms, farmers);
    const passiveFarms = Math.max(0, farms - activeFarms);

    session.ratesPerMin.food = Math.round((activeFarms * 34 + passiveFarms * 15) * aura.workMult - pop * 3);
    session.ratesPerMin.wood = Math.round((8 + workers * 12) * aura.workMult);
    session.ratesPerMin.stone = Math.round((5 + mines * 5) * aura.workMult);
    session.ratesPerMin.iron = Math.round(mines * 3 * aura.workMult);
    session.ratesPerMin.gold = Math.round((14 + pop * 3) * aura.workMult);
  }

  // =========================================================================
  // 7. OPERACJE NA SIATCE (BUDOWANIE, OBRACANIE, ROZBIERANIE, KOPANIE)
  // =========================================================================
  function isDlcUnlocked(session, dlcKey) {
    if (!dlcKey) return true;
    return Array.isArray(session.dlcKeys) && session.dlcKeys.indexOf(dlcKey) >= 0;
  }

  function canPlaceStructure(session, defId, gx, gy) {
    const def = BLOCK_MAP.get(defId);
    if (!def) return { ok: false, reason: 'Nieznany obiekt.' };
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
        if (belowDef && (belowDef.standOnTop || belowDef.isLadder || belowDef.isStairs)) {
          hasSupport = true;
        }
      }
    }
    if (!hasSupport && def.isLadder) {
      const above = getStructureAt(world, gx, gy - 1);
      if (above && above.defId === 'mine_shaft') hasSupport = true;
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
      x: gx,
      y: gy,
      w: def.w,
      h: def.h,
      dir: dir === -1 ? -1 : 1,
      isOpen: false,
      hp: def.hp,
      maxHp: def.hp,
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
    if (def) refundResources(session.resources, def.cost, 0.65);
    if (session.selectedStructId === st.uid) session.selectedStructId = null;
    recomputeRates(session);
    return { ok: true, structure: st };
  }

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
        // Nie pozwól przekopać ścianki trzymającej zbiornik wody!
        if (world.getTile(x - 1, y) === TILES.WATER || world.getTile(x + 1, y) === TILES.WATER || world.getTile(x, y - 1) === TILES.WATER) {
          continue;
        }
        if (getStructureAt(world, x, y - 1)) continue;
        const key = `${x},${y}`;
        if (!world.digOrders.has(key)) {
          world.digOrders.set(key, { x, y, progress: 0 });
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

    const isMerc = def.group === 'merc';
    if (!isMerc && session.defense.phase === 'active') {
      return { ok: false, reason: 'Podczas fali możesz wzywać tylko Najemników.' };
    }

    if (!isMerc) {
      const regularPop = session.units.filter((u) => u.hp > 0 && u.contractSec <= 0).length;
      const beds = getBedsCapacity(session);
      if (regularPop >= beds) {
        return { ok: false, reason: `Brak wolnych łóżek (${regularPop}/${beds}). Zbuduj Chatę osadników.` };
      }
    }

    if (!canAfford(session.resources, def.cost)) {
      return { ok: false, reason: 'Za mało surowców na rekrutację.' };
    }

    spendResources(session.resources, def.cost);
    const sx = session.world.kingX + 4;
    const sy = session.world.surfaceY[sx] - 1;
    const u = createUnit(session, def.id, sx, sy);
    session.units.push(u);
    recomputeRates(session);

    if (fxCallbacks.onRecruit) fxCallbacks.onRecruit(u);
    return { ok: true, unit: u };
  }

  function getRepairAllInfo(session) {
    let count = 0;
    let wood = 0;
    let stone = 0;
    let gold = 0;
    session.world.structures.forEach((st) => {
      if (st.hp < st.maxHp) {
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
    if (!info.available) return { ok: false, reason: 'Brak uszkodzonych budowli do naprawy.' };
    if (!canAfford(session.resources, info.cost)) return { ok: false, reason: 'Za mało surowców na naprawę wszystkiego.' };
    spendResources(session.resources, info.cost);
    session.world.structures.forEach((st) => { st.hp = st.maxHp; });
    return { ok: true, repaired: info.count };
  }

  // =========================================================================
  // 8. SYSTEM FAL (PEWNY SPAWN, SZTURM TERAZ, ADAPTACYJNE AI WROGÓW)
  // =========================================================================
  function buildWaveComposition(session) {
    const w = session.defense.waveNumber;
    const diff = DIFFICULTIES[session.world.config.difficulty] || DIFFICULTIES.normal;
    const mem = session.defense.aiMemory;
    const queue = [];

    const totalCount = Math.min(32, 3 + Math.floor(w * 2.2));
    let profileName = 'Zwiad rozbójników';

    const preferClimbers = mem.wallBlockedTime > 12 || w >= 2;
    const preferSappers = mem.towerLosses > 3 || w >= 3;
    const includeRam = w >= 4 && (w % 2 === 0 || mem.wallBlockedTime > 18);
    const includeBoss = w % 5 === 0;

    if (includeBoss) profileName = 'Szturm Wodza Oblężenia';
    else if (includeRam) profileName = 'Natarcie z Taranem';
    else if (preferSappers) profileName = 'Szturm Saperów';
    else if (preferClimbers) profileName = 'Szturm Drabiniarzy';

    for (let i = 0; i < totalCount; i++) {
      let kind = 'raider';
      const roll = session.rng.next();
      if (preferSappers && roll < 0.25) kind = 'sapper';
      else if (preferClimbers && roll < 0.50) kind = 'climber';
      queue.push(kind);
    }
    if (includeRam) queue.push('ram');
    if (includeBoss) queue.push('boss');

    const scaleHp = (1 + (w - 1) * 0.20) * diff.enemyHpMult;
    const scaleDmg = (1 + (w - 1) * 0.14) * diff.enemyDmgMult;

    return { queue, profileName, scaleHp, scaleDmg };
  }

  function spawnEnemyFromKind(session, kind, scaleHp, scaleDmg) {
    const world = session.world;
    const sx = world.spawnX - 2;
    const sy = world.surfaceY[sx] - 1;
    const id = session.nextEnemyId++;

    const statsByKind = {
      raider:  { hp: 90,  dmg: 14, speed: 3.3, structMult: 1.1, reward: 12 },
      climber: { hp: 80,  dmg: 15, speed: 3.8, structMult: 0.9, reward: 14 },
      sapper:  { hp: 115, dmg: 18, speed: 3.0, structMult: 2.3, reward: 18 },
      ram:     { hp: 380, dmg: 44, speed: 2.0, structMult: 3.4, reward: 45 },
      boss:    { hp: 640, dmg: 38, speed: 2.6, structMult: 2.2, reward: 90 }
    };
    const base = statsByKind[kind] || statsByKind.raider;
    const hp = Math.round(base.hp * scaleHp);

    return {
      id,
      kind,
      x: sx,
      y: sy,
      vx: 0,
      inWater: false,
      hp,
      maxHp: hp,
      dmg: Math.round(base.dmg * scaleDmg),
      speed: base.speed,
      structMult: base.structMult,
      reward: base.reward,
      atkCooldown: 0,
      path: [],
      pathNavVersion: 0,
      repathTimer: 0
    };
  }

  function startWaveNow(session, callbacks = {}) {
    const def = session.defense;
    if (def.phase !== 'prep') {
      return { ok: false, reason: 'Fala jest już aktywna.' };
    }

    const comp = buildWaveComposition(session);
    def.phase = 'active';
    def.prepRemainingSec = 0;
    def.waveProfileName = comp.profileName;
    def.spawnQueue = comp.queue.map((kind) => ({
      kind,
      scaleHp: comp.scaleHp,
      scaleDmg: comp.scaleDmg
    }));
    def.spawnTimer = 0;
    session.guide.steps.startedWave = true;

    const instantCount = Math.min(3, def.spawnQueue.length);
    for (let i = 0; i < instantCount; i++) {
      const item = def.spawnQueue.shift();
      const e = spawnEnemyFromKind(session, item.kind, item.scaleHp, item.scaleDmg);
      e.x -= i * 1.1;
      e.y = session.world.surfaceY[clamp(Math.round(e.x), 0, session.world.width - 1)] - 1;
      def.enemies.push(e);
    }
    def.spawnTimer = 1.05;

    if (callbacks.onWaveStart) callbacks.onWaveStart(def.waveNumber, comp.profileName);
    return { ok: true, waveNumber: def.waveNumber, count: comp.queue.length };
  }

  function delayWave(session) {
    const def = session.defense;
    if (def.phase !== 'prep') return { ok: false, reason: 'Fala już trwa.' };
    if (def.delaysUsed >= def.maxDelaysPerWave) return { ok: false, reason: 'Wykorzystano limit opóźnień dla tej fali.' };
    const cost = { gold: 30 + def.waveNumber * 10 };
    if (!canAfford(session.resources, cost)) return { ok: false, reason: `Potrzeba ${cost.gold} złota.` };
    spendResources(session.resources, cost);
    def.delaysUsed += 1;
    def.prepRemainingSec += 30;
    return { ok: true, addedSec: 30, cost: cost.gold };
  }

  // =========================================================================
  // 9. PĘTLA SYMULACJI: INTELIGENTNE AI JEDNOSTEK, WROGÓW, WIEŻ I EKONOMII
  // =========================================================================
  function findAdjacentStandable(world, gx, gy, faction) {
    const candidates = [
      { x: gx - 1, y: gy }, { x: gx + 1, y: gy },
      { x: gx, y: gy - 1 }, { x: gx - 1, y: gy - 1 }, { x: gx + 1, y: gy - 1 },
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
      if (score > bestScore) {
        bestScore = score;
        best = { x: topX, y: topY };
      }
    });

    return best;
  }

  function findBlockingStructureInFrontOfEnemy(world, ex, ey) {
    const gx = Math.round(ex);
    const gy = Math.round(ey);
    // Sprawdzamy dokładnie 1 kafelek na lewo (na wysokości nóg i tułowia wroga)
    const checks = [
      [Math.floor(ex - 0.55), gy],
      [Math.floor(ex - 0.55), gy - 1],
      [gx - 1, gy],
      [gx - 1, gy - 1]
    ];
    for (let i = 0; i < checks.length; i++) {
      const st = getStructureAt(world, checks[i][0], checks[i][1]);
      if (!st) continue;
      const def = BLOCK_MAP.get(st.defId);
      if (def && def.solidForEnemy && !(def.isGate && st.isOpen)) {
        return { st, def };
      }
    }
    return null;
  }

  function tickUnits(session, dt, callbacks) {
    const world = session.world;
    const def = session.defense;
    const isWave = def.phase === 'active';
    const aura = getAuraMultiplier(session);

    for (let i = session.units.length - 1; i >= 0; i--) {
      const u = session.units[i];
      if (!u || u.hp <= 0) {
        session.units.splice(i, 1);
        continue;
      }

      if (u.contractSec > 0) {
        u.contractSec -= dt;
        if (u.contractSec <= 0) {
          session.units.splice(i, 1);
          if (callbacks.onToast) callbacks.onToast(`${u.name} zakończył swój kontrakt najemniczy.`);
          continue;
        }
      }

      const uDef = UNIT_MAP.get(u.role) || UNITS[0];
      u.atkCooldown = Math.max(0, u.atkCooldown - dt);
      u.repathTimer = Math.max(0, u.repathTimer - dt);

      const nearKeep = Math.abs(u.x - world.kingX) < 6;
      let nearBarracks = false;
      world.structures.forEach((st) => {
        if (st.defId === 'barracks' && Math.hypot(u.x - st.x, u.y - st.y) < 4.5) nearBarracks = true;
      });
      if ((nearKeep || nearBarracks) && u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + (nearBarracks ? 12 : 6) * dt);
      }

      let nearestEnemy = null;
      let nearestDist = Infinity;
      for (let j = 0; j < def.enemies.length; j++) {
        const e = def.enemies[j];
        if (!e || e.hp <= 0) continue;
        const d = Math.hypot(e.x - u.x, e.y - u.y);
        if (d < nearestDist) { nearestDist = d; nearestEnemy = e; }
      }

      const isCombat = uDef.group === 'army' || uDef.group === 'merc';

      if (!isCombat && isWave) {
        u.stateLabel = 'Schronienie przy zamku';
        const safeX = world.kingX + 4 + (u.id % 5);
        const safeY = world.surfaceY[safeX] - 1;
        if (Math.hypot(u.x - safeX, u.y - safeY) > 1.3) {
          if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
            setEntityTarget(u, world, safeX, safeY, 'ally', { repathInterval: 1.0 });
          }
          moveEntityAlongPath(u, world, dt, uDef.speed * 1.15, 'ally');
        } else {
          u.vx = 0;
          enforceEntitySurface(u, world, 'ally');
        }
        continue;
      }

      if (isCombat) {
        const isRanged = u.role === 'archer' || u.role === 'merc_crossbow';

        if (u.contractSec <= 0 && u.hp < u.maxHp * 0.30 && !nearKeep && !nearBarracks) {
          u.stateLabel = 'Taktyczny odwrót';
          const healX = world.kingX + 4;
          const healY = world.surfaceY[healX] - 1;
          if (u.repathTimer <= 0) setEntityTarget(u, world, healX, healY, 'ally', { repathInterval: 0.9 });
          moveEntityAlongPath(u, world, dt, uDef.speed * 1.15, 'ally');
          continue;
        }

        if (isRanged) {
          const elevated = u.y < (world.surfaceY[clamp(Math.round(u.x), 0, world.width - 1)] - 1.8);
          const effRange = uDef.range * (elevated ? 1.25 : 1.0);

          if (nearestEnemy && nearestDist <= effRange) {
            if (!elevated && nearestDist < 3.0 && nearestEnemy.x > u.x) {
              u.stateLabel = 'Utrzymuje dystans';
              const stepBackX = clamp(Math.round(u.x - 3), world.kingX + 3, world.width - 4);
              if (u.repathTimer <= 0) setEntityTarget(u, world, stepBackX, world.surfaceY[stepBackX] - 1, 'ally', { repathInterval: 0.65 });
              moveEntityAlongPath(u, world, dt, uDef.speed, 'ally');
            } else {
              u.vx = 0;
              u.facing = nearestEnemy.x >= u.x ? 1 : -1;
              u.stateLabel = elevated ? 'Ostrzał z murów' : 'Ostrzał wroga';
              enforceEntitySurface(u, world, 'ally');
            }

            if (u.atkCooldown <= 0) {
              u.atkCooldown = u.role === 'merc_crossbow' ? 0.82 : 1.02;
              const dx = nearestEnemy.x - u.x;
              const dy = (nearestEnemy.y - 0.5) - (u.y - 0.4);
              const dist = Math.max(0.2, Math.hypot(dx, dy));
              const spd = 22;
              def.projectiles.push({
                x: u.x + 0.5,
                y: u.y + 0.1,
                vx: (dx / dist) * spd,
                vy: (dy / dist) * spd - 1.4,
                dmg: Math.round(uDef.dmg * aura.atkMult * (elevated ? 1.2 : 1.0)),
                color: u.role === 'merc_crossbow' ? '#c084fc' : '#fde047',
                ownerUnit: u,
                life: 2.2
              });
              if (callbacks.onShoot) callbacks.onShoot();
            }
          } else {
            const highSpot = findBestHighSpotForArcher(session, u);
            if (highSpot && Math.hypot(u.x - highSpot.x, u.y - highSpot.y) > 0.7) {
              u.stateLabel = 'Wchodzi na mury';
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
                setEntityTarget(u, world, highSpot.x, highSpot.y, 'ally', { repathInterval: 1.1 });
              }
              moveEntityAlongPath(u, world, dt, uDef.speed, 'ally');
            } else if (nearestEnemy) {
              u.stateLabel = 'Zajmuje pozycję';
              if (u.repathTimer <= 0) {
                const targetX = clamp(Math.round(nearestEnemy.x - 8), world.kingX + 4, world.width - 6);
                setEntityTarget(u, world, targetX, world.surfaceY[targetX] - 1, 'ally', { repathInterval: 0.75 });
              }
              moveEntityAlongPath(u, world, dt, uDef.speed, 'ally');
            } else {
              u.stateLabel = elevated ? 'Warta na murach' : 'Patrol twierdzy';
              u.vx = 0;
              enforceEntitySurface(u, world, 'ally');
            }
          }
        } else {
          if (nearestEnemy) {
            if (nearestDist <= uDef.range + 0.35) {
              u.vx = 0;
              u.facing = nearestEnemy.x >= u.x ? 1 : -1;
              u.stateLabel = 'Walka wręcz';
              enforceEntitySurface(u, world, 'ally');
              if (u.atkCooldown <= 0) {
                u.atkCooldown = u.role === 'merc_berserker' ? 0.60 : 0.82;
                damageEnemy(session, nearestEnemy, Math.round(uDef.dmg * aura.atkMult), u, callbacks);
              }
            } else {
              u.stateLabel = 'Szarżuje na wroga';
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
                setEntityTarget(u, world, nearestEnemy.x, nearestEnemy.y, 'ally', { repathInterval: 0.6 });
              }
              moveEntityAlongPath(u, world, dt, uDef.speed, 'ally');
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
              moveEntityAlongPath(u, world, dt, uDef.speed * 0.85, 'ally');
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

      // Praca cywilów w czasie pokoju
      if ((u.role === 'miner' || u.role === 'worker') && world.digOrders.size > 0) {
        let bestOrder = null;
        let bestStand = null;
        let bestDist = Infinity;

        world.digOrders.forEach((ord) => {
          const stand = findAdjacentStandable(world, ord.x, ord.y, 'ally');
          if (!stand) return;
          const d = Math.hypot(stand.x - u.x, stand.y - u.y);
          if (d < bestDist) {
            bestDist = d;
            bestOrder = ord;
            bestStand = stand;
          }
        });

        if (bestOrder && bestStand) {
          if (Math.hypot(u.x - bestStand.x, u.y - bestStand.y) <= 1.45) {
            u.vx = 0;
            u.facing = bestOrder.x >= u.x ? 1 : -1;
            u.stateLabel = 'Kopie tunel';
            enforceEntitySurface(u, world, 'ally');
            const digSpeed = (u.role === 'miner' ? 1.35 : 0.7) * aura.workMult;
            bestOrder.progress += digSpeed * dt;
            if (bestOrder.progress >= 1.0) {
              finishDigOrder(session, bestOrder, u, callbacks);
            }
          } else {
            u.stateLabel = 'Idzie kopać';
            if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
              setEntityTarget(u, world, bestStand.x, bestStand.y, 'ally', { repathInterval: 0.9 });
            }
            moveEntityAlongPath(u, world, dt, uDef.speed, 'ally');
          }
          continue;
        }
      }

      if (u.role === 'worker') {
        let damaged = null;
        let dDist = Infinity;
        world.structures.forEach((st) => {
          if (st.hp < st.maxHp) {
            const d = Math.hypot(st.x - u.x, st.y - u.y);
            if (d < dDist) { dDist = d; damaged = st; }
          }
        });
        if (damaged) {
          const stand = findAdjacentStandable(world, damaged.x, damaged.y, 'ally') || { x: damaged.x - 1, y: damaged.y };
          if (Math.hypot(u.x - stand.x, u.y - stand.y) <= 1.7) {
            u.vx = 0;
            u.stateLabel = 'Naprawia mury';
            enforceEntitySurface(u, world, 'ally');
            damaged.hp = Math.min(damaged.maxHp, damaged.hp + 30 * aura.workMult * dt);
          } else {
            u.stateLabel = 'Idzie naprawiać';
            if (u.repathTimer <= 0) setEntityTarget(u, world, stand.x, stand.y, 'ally', { repathInterval: 1.0 });
            moveEntityAlongPath(u, world, dt, uDef.speed, 'ally');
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
            moveEntityAlongPath(u, world, dt, uDef.speed * 0.65, 'ally');
          } else {
            u.stateLabel = 'Zbiera plony';
            u.vx = 0;
            enforceEntitySurface(u, world, 'ally');
          }
          continue;
        }
      }

      u.stateLabel = 'Patrol osady';
      if (u.path.length === 0 && u.repathTimer <= 0) {
        const wanderX = clamp(14 + session.rng.int(0, 14), 13, world.spawnX - 12);
        setEntityTarget(u, world, wanderX, world.surfaceY[wanderX] - 1, 'ally', { repathInterval: 3.5 });
      }
      moveEntityAlongPath(u, world, dt, uDef.speed * 0.55, 'ally');
    }
  }

  function finishDigOrder(session, order, unit, callbacks) {
    const world = session.world;
    const tid = world.getTile(order.x, order.y);
    world.digOrders.delete(`${order.x},${order.y}`);
    world.setTile(order.x, order.y, TILES.AIR);

    revealFogCircle(world, order.x, order.y, 3.6);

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

  function damageEnemy(session, enemy, dmg, killerUnit, callbacks) {
    if (!enemy || enemy.hp <= 0) return;
    enemy.hp -= dmg;
    if (callbacks.onHit) callbacks.onHit(enemy.x, enemy.y, dmg, '#fde047');

    if (enemy.hp <= 0) {
      session.resources.gold += enemy.reward;
      session.economy.progress.totalKills += 1;
      session.economy.progress.totalCrownsEarned += enemy.reward;
      if (killerUnit) {
        killerUnit.kills = (killerUnit.kills || 0) + 1;
        if (killerUnit.role === 'archer' || killerUnit.role === 'merc_crossbow') {
          session.defense.aiMemory.archerKills += 1;
        }
      }
      if (callbacks.onEnemyKilled) callbacks.onEnemyKilled(enemy);
    }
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

    if (def.spawnQueue.length > 0) {
      def.spawnTimer -= dt;
      if (def.spawnTimer <= 0) {
        const next = def.spawnQueue.shift();
        def.enemies.push(spawnEnemyFromKind(session, next.kind, next.scaleHp, next.scaleDmg));
        def.spawnTimer = next.kind === 'boss' || next.kind === 'ram' ? 1.8 : 0.9;
      }
    }

    // Wieże łucznicze
    const aura = getAuraMultiplier(session);
    world.structures.forEach((st) => {
      const bDef = BLOCK_MAP.get(st.defId);
      if (!bDef || !bDef.isTower) return;
      st.fireCooldown = Math.max(0, (st.fireCooldown || 0) - dt);
      if (st.fireCooldown > 0) return;

      let target = null;
      let bestD = bDef.range;
      for (let i = 0; i < def.enemies.length; i++) {
        const e = def.enemies[i];
        if (!e || e.hp <= 0) continue;
        const d = Math.hypot(e.x - (st.x + st.w * 0.5), e.y - (st.y - 1.5));
        if (d < bestD) { bestD = d; target = e; }
      }

      if (target) {
        const hasArcherNearby = session.units.some((u) => u.hp > 0 && u.role === 'archer' && Math.hypot(u.x - st.x, u.y - (st.y - 2)) < 3.5);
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
          dmg: Math.round(bDef.damage * aura.atkMult),
          color: '#fbbf24',
          ownerUnit: null,
          life: 2.2
        });
        if (callbacks.onShoot) callbacks.onShoot();
      }
    });

    // Pociski
    for (let i = def.projectiles.length - 1; i >= 0; i--) {
      const p = def.projectiles[i];
      p.life -= dt;
      p.vy += 5.0 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.life <= 0 || isSolidTerrain(world.getTile(Math.floor(p.x), Math.floor(p.y)))) {
        def.projectiles.splice(i, 1);
        continue;
      }

      let hit = false;
      for (let j = 0; j < def.enemies.length; j++) {
        const e = def.enemies[j];
        if (!e || e.hp <= 0) continue;
        if (Math.hypot(e.x + 0.5 - p.x, e.y + 0.3 - p.y) < (e.kind === 'ram' || e.kind === 'boss' ? 1.35 : 0.9)) {
          damageEnemy(session, e, p.dmg, p.ownerUnit, callbacks);
          if (!p.ownerUnit) def.aiMemory.towerLosses += 0.25;
          hit = true;
          break;
        }
      }
      if (hit) def.projectiles.splice(i, 1);
    }

    // Wrogowie — twarde zatrzymywanie i niszczenie murów (ZERO przenikania!)
    const throneTargetX = world.kingX + 3;
    const throneTargetY = world.kingGroundY - 1;

    for (let i = def.enemies.length - 1; i >= 0; i--) {
      const e = def.enemies[i];
      if (!e || e.hp <= 0) {
        def.enemies.splice(i, 1);
        continue;
      }

      e.atkCooldown = Math.max(0, e.atkCooldown - dt);
      e.repathTimer = Math.max(0, e.repathTimer - dt);

      // Pułapki pod stopami
      const stUnder = getStructureAt(world, Math.round(e.x), Math.round(e.y));
      if (stUnder) {
        const bDef = BLOCK_MAP.get(stUnder.defId);
        if (bDef && bDef.isSpikes) {
          e.hp -= bDef.dps * dt;
          stUnder.hp -= 4 * dt;
          if (stUnder.hp <= 0) unregisterStructure(world, stUnder.uid);
          if (e.hp <= 0) { damageEnemy(session, e, 1, null, callbacks); continue; }
        } else if (bDef && bDef.isMine) {
          unregisterStructure(world, stUnder.uid);
          for (let k = 0; k < def.enemies.length; k++) {
            const other = def.enemies[k];
            if (other && other.hp > 0 && Math.hypot(other.x - stUnder.x, other.y - stUnder.y) <= bDef.blastRadius) {
              damageEnemy(session, other, bDef.blastDamage, null, callbacks);
            }
          }
          if (callbacks.onExplosion) callbacks.onExplosion(stUnder.x, stUnder.y);
          if (e.hp <= 0) continue;
        }
      }

      // A. Dotarcie do Warowni Króla
      if (e.x <= world.kingX + 3.4) {
        e.vx = 0;
        enforceEntitySurface(e, world, 'enemy');
        if (e.atkCooldown <= 0) {
          e.atkCooldown = e.kind === 'ram' ? 1.5 : 1.0;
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

      // B. Walka wręcz z żołnierzem gracza
      let meleeTarget = null;
      for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
        const u = session.units[uIdx];
        if (!u || u.hp <= 0) continue;
        if (Math.hypot(u.x - e.x, u.y - e.y) <= 1.45) {
          meleeTarget = u;
          break;
        }
      }
      if (meleeTarget && e.kind !== 'ram') {
        e.vx = 0;
        enforceEntitySurface(e, world, 'enemy');
        if (e.atkCooldown <= 0) {
          e.atkCooldown = 1.0;
          meleeTarget.hp -= e.dmg;
          if (callbacks.onHit) callbacks.onHit(meleeTarget.x, meleeTarget.y, e.dmg, '#f87171');
        }
        continue;
      }

      // C. Twarda detekcja muru/bramy/wieży przed wrogiem
      const wallHit = findBlockingStructureInFrontOfEnemy(world, e.x, e.y);
      const climberCanPass = e.kind === 'climber' && e.path && e.path.length > 0 && e.path[0].y < Math.round(e.y);

      if (wallHit && !climberCanPass) {
        e.vx = 0;
        e.path = [];
        def.aiMemory.wallBlockedTime += dt;
        enforceEntitySurface(e, world, 'enemy');
        if (e.atkCooldown <= 0) {
          e.atkCooldown = e.kind === 'ram' ? 1.4 : 0.92;
          const rawDmg = Math.max(5, Math.round(e.dmg * e.structMult - (wallHit.def.armor || 0)));
          wallHit.st.hp -= rawDmg;
          if (callbacks.onStructHit) callbacks.onStructHit(wallHit.st, rawDmg, e.kind === 'ram');
          if (wallHit.st.hp <= 0) {
            unregisterStructure(world, wallHit.st.uid);
            if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(wallHit.st);
          }
        }
        continue;
      }

      // D. Marsz ścieżką A* (bez ślepego przenikania przez mury i teren!)
      if (e.repathTimer <= 0 || e.pathNavVersion !== world.navVersion || e.path.length === 0) {
        setEntityTarget(e, world, throneTargetX, throneTargetY, 'enemy', {
          repathInterval: 0.9,
          canClimbWalls: e.kind === 'climber'
        });
      }

      if (e.path.length > 0) {
        moveEntityAlongPath(e, world, dt, e.speed, 'enemy');
      } else {
        e.vx = 0;
        enforceEntitySurface(e, world, 'enemy');
      }
    }

    if (def.spawnQueue.length === 0 && def.enemies.length === 0) {
      const clearedNum = def.waveNumber;
      const bonusGold = 50 + clearedNum * 25;
      session.resources.gold += bonusGold;
      session.economy.progress.wavesCleared += 1;
      session.economy.progress.totalCrownsEarned += bonusGold;
      session.guide.steps.wonWave = true;

      def.phase = 'prep';
      def.waveNumber += 1;
      def.prepRemainingSec = def.basePrepSec;
      def.delaysUsed = 0;

      if (callbacks.onWaveWon) callbacks.onWaveWon(clearedNum, bonusGold);
    }
  }

  function tickSimulation(session, dt, callbacks = {}) {
    if (!session || session.defense.phase === 'defeat') return;
    session.economy.progress.playTimeSec += dt;
    session.sessionStats.xpDeltaPlaySec += dt;
    session.sessionStats.autosaveAccSec += dt;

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
            session.units.push(createUnit(session, 'worker', sx, session.world.surfaceY[sx] - 1));
            if (callbacks.onToast) callbacks.onToast('Nowy osadnik dołączył do kolonii!');
          }
        }
      }

      refreshFogForWorld(session.world, session.units);
    }

    tickUnits(session, dt, callbacks);
    tickEnemiesAndCombat(session, dt, callbacks);
  }

  // =========================================================================
  // 10. ZAPIS I ODCZYT (.JSON + AUTOZAPIS)
  // =========================================================================
  function serializeSession(session) {
    const w = session.world;
    return {
      signature: SAVE_SIG,
      savedAt: new Date().toISOString(),
      config: w.config,
      world: {
        width: w.width,
        height: w.height,
        tiles: Array.from(w.tiles),
        fog: Array.from(w.fog),
        surfaceY: Array.from(w.surfaceY),
        kingX: w.kingX,
        kingGroundY: w.kingGroundY,
        spawnX: w.spawnX,
        spawnGroundY: w.spawnGroundY,
        nextStructId: w.nextStructId,
        structures: Array.from(w.structures.values()),
        digOrders: Array.from(w.digOrders.values())
      },
      resources: session.resources,
      progress: session.economy.progress,
      defense: {
        phase: 'prep',
        waveNumber: session.defense.waveNumber,
        prepRemainingSec: Math.max(20, Math.round(session.defense.prepRemainingSec || session.defense.basePrepSec)),
        basePrepSec: session.defense.basePrepSec,
        delaysUsed: session.defense.delaysUsed,
        throne: session.defense.throne,
        aiMemory: session.defense.aiMemory
      },
      units: session.units.filter((u) => u.hp > 0 && u.contractSec <= 0).map((u) => ({
        id: u.id, role: u.role, name: u.name, x: u.x, y: u.y, hp: u.hp, maxHp: u.maxHp, kills: u.kills || 0
      })),
      nextUnitId: session.nextUnitId,
      guide: session.guide
    };
  }

  function deserializeSession(raw) {
    if (!raw || raw.signature !== SAVE_SIG || !raw.world || !raw.config) {
      return { ok: false, reason: 'Zapis pochodzi ze starszej wersji siatki — utwórz nową kampanię.' };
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
    (raw.world.structures || []).forEach((st) => registerStructure(w, st));
    w.digOrders.clear();
    (raw.world.digOrders || []).forEach((o) => w.digOrders.set(`${o.x},${o.y}`, o));

    base.resources = Object.assign(base.resources, raw.resources || {});
    base.economy.progress = Object.assign(base.economy.progress, raw.progress || {});
    base.defense.phase = 'prep';
    base.defense.waveNumber = Math.max(1, Number(raw.defense.waveNumber) || 1);
    base.defense.prepRemainingSec = Math.max(15, Number(raw.defense.prepRemainingSec) || 40);
    base.defense.basePrepSec = Number(raw.defense.basePrepSec) || 50;
    base.defense.delaysUsed = Number(raw.defense.delaysUsed) || 0;
    base.defense.throne = Object.assign({ hp: 1500, maxHp: 1500 }, raw.defense.throne || {});
    base.defense.aiMemory = Object.assign({ towerLosses: 0, wallBlockedTime: 0, archerKills: 0 }, raw.defense.aiMemory || {});
    base.defense.enemies = [];
    base.defense.spawnQueue = [];
    base.defense.projectiles = [];

    base.units = (raw.units || []).map((u) => Object.assign(createUnit(base, u.role, u.x, u.y), u));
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
    randomSeedText,
    loadSettings,
    saveSettings,
    createSession,
    getStructureAt,
    getBedsCapacity,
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
