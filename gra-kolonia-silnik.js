/* ==========================================================================
   MECEPY GRY — Średniowieczna Kolonia Króla: Silnik Logiki, Generatora i AI
   Plik: gra-kolonia-silnik.js (Krok 4/5)
   Wykorzystuje GameEngine v2.0: RNG, ProcGen (Simplex Noise), Math2D, Storage.
   Architektura:
     - 100% budowanie, obracanie, rozbieranie i kopanie na siatce (bez chwytu)
     - Generator świata z presetami, seedem, wodą, mgłą i poziomem trudności
     - Zaawansowane AI postaci z platformowym pathfindingiem A* (schody, szyby,
       bramy, zajmowanie murów/wież, kiting, taktyczny odwrót, naprawa murów)
     - Niezawodny system fal (Szturm teraz, opóźnianie, adaptacyjne AI wrogów)
     - Eksport/import zapisu .json + synchronizacja z GameEngine.Storage i DLC
   Eksport globalny: window.KoloniaSilnik
   ========================================================================== */
(function () {
  'use strict';

  const SAVE_SIG = 'MECEPY_KOLONIA_V2';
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
  // 1. PRESETY GENERATORA ŚWIATA, POZIOMY TRUDNOŚCI I USTAWIENIA GRY
  // =========================================================================
  const WORLD_PRESETS = Object.freeze([
    {
      id: 'classic_hills',
      name: 'Klasyczne Wzgórza',
      desc: 'Zrównoważony teren ze wzgórzami, bogate złoża pod ziemią i szerokie przedpole do fortyfikacji.',
      hillAmp: 3.5,
      waterChance: 0.35,
      oreMult: 1.0,
      baseGroundY: 16
    },
    {
      id: 'high_citadel',
      name: 'Górska Twierdza',
      desc: 'Wyżej położony zamek Króla z naturalnymi skarpami ułatwiającymi ostrzał łucznikom.',
      hillAmp: 5.5,
      waterChance: 0.15,
      oreMult: 1.1,
      baseGroundY: 15
    },
    {
      id: 'river_valley',
      name: 'Dolina z Fosami',
      desc: 'Płaska dolina poprzecinana naturalnymi rozlewiskami spowalniającymi marsz najeźdźców.',
      hillAmp: 2.0,
      waterChance: 0.72,
      oreMult: 0.95,
      baseGroundY: 17
    },
    {
      id: 'deep_mines',
      name: 'Bogate Podziemia',
      desc: 'Głębsze warstwy skalne pełne żył żelaza i złota dla szybkiego rozwoju ekonomii.',
      hillAmp: 2.8,
      waterChance: 0.25,
      oreMult: 1.55,
      baseGroundY: 14
    }
  ]);

  const DIFFICULTIES = Object.freeze({
    easy: {
      id: 'easy',
      label: 'Relaks (Łatwy)',
      desc: 'Więcej surowców na start, łagodniejsze fale i więcej czasu na rozbudowę.',
      startRes: { gold: 280, wood: 200, stone: 140, iron: 45, food: 160 },
      enemyHpMult: 0.82,
      enemyDmgMult: 0.80,
      prepSec: 65,
      scoreMult: 0.85
    },
    normal: {
      id: 'normal',
      label: 'Standardowy',
      desc: 'Zbalansowane tempo fal, uczciwa ekonomia i aktywna adaptacja wroga.',
      startRes: { gold: 200, wood: 150, stone: 95, iron: 25, food: 120 },
      enemyHpMult: 1.0,
      enemyDmgMult: 1.0,
      prepSec: 50,
      scoreMult: 1.0
    },
    hard: {
      id: 'hard',
      label: 'Oblężenie (Trudny)',
      desc: 'Silniejsi najeźdźcy, szybsze fale i wymagająca walka o przetrwanie.',
      startRes: { gold: 160, wood: 120, stone: 70, iron: 15, food: 100 },
      enemyHpMult: 1.28,
      enemyDmgMult: 1.25,
      prepSec: 40,
      scoreMult: 1.3
    }
  });

  const DEFAULT_WORLD_CONFIG = Object.freeze({
    seed: '',
    presetId: 'classic_hills',
    difficulty: 'normal',
    waterEnabled: true,
    undergroundFog: true,
    waveTempo: 'normal' // 'slow' | 'normal' | 'fast'
  });

  const DEFAULT_SETTINGS = Object.freeze({
    cameraSpeed: 1.0,
    showGrid: true,
    showLighting: true,
    showDamageNumbers: true,
    showTutorialHints: true
  });

  function loadSettings() {
    try {
      const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      return Object.assign({}, DEFAULT_SETTINGS, raw && typeof raw === 'object' ? raw : {});
    } catch (_e) {
      return Object.assign({}, DEFAULT_SETTINGS);
    }
  }

  function saveSettings(patch) {
    const merged = Object.assign(loadSettings(), patch || {});
    merged.cameraSpeed = clamp(Number(merged.cameraSpeed) || 1.0, 0.5, 2.0);
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged)); } catch (_e) {}
    return merged;
  }

  // =========================================================================
  // 2. KATALOG KONSTRUKCJI (CZYSTE KATEGORIE, JASNE POLSKIE NAZWY)
  // =========================================================================
  const BLOCKS = Object.freeze([
    {
      id: 'wall_wood', name: 'Palisada', cat: 'obrona', w: 1, h: 1, hp: 180, armor: 2,
      cost: { wood: 15 }, solidForEnemy: true, solidForAlly: true, standOnTop: true,
      desc: 'Szybka, tania bariera z zaostrzonych bali. Można stać na jej szczycie.'
    },
    {
      id: 'wall_stone', name: 'Mur kamienny', cat: 'obrona', w: 1, h: 1, hp: 420, armor: 7,
      cost: { stone: 20, gold: 10 }, solidForEnemy: true, solidForAlly: true, standOnTop: true,
      desc: 'Wytrzymały mur z blankami. Idealne stanowisko dla łuczników na górze.'
    },
    {
      id: 'gate_wood', name: 'Brama z kratą', cat: 'obrona', w: 1, h: 2, hp: 340, armor: 5,
      cost: { wood: 25, iron: 5 }, solidForEnemy: true, solidForAlly: false, standOnTop: true,
      isGate: true,
      desc: 'Przepuszcza Twoich ludzi i żołnierzy, a zatrzymuje wrogów.'
    },
    {
      id: 'tower_archer', name: 'Wieża łucznicza', cat: 'obrona', w: 1, h: 2, hp: 320, armor: 5,
      cost: { wood: 30, stone: 25, gold: 25 }, solidForEnemy: true, solidForAlly: false, standOnTop: true,
      isTower: true, range: 11.5, damage: 22, fireInterval: 1.25,
      desc: 'Automatycznie ostrzeliwuje wrogów. Z łucznikiem obok strzela jeszcze szybciej.'
    },
    {
      id: 'spikes', name: 'Kolce obronne', cat: 'obrona', w: 1, h: 1, hp: 130, armor: 1,
      cost: { wood: 12, iron: 6 }, solidForEnemy: false, solidForAlly: false, rotatable: true,
      isSpikes: true, dps: 16,
      desc: 'Ranią i spowalniają wrogów przechodzących po polu. Klawisz R obraca kierunek.'
    },
    {
      id: 'stairs_wood', name: 'Schody drewniane', cat: 'przejscia', w: 1, h: 1, hp: 110, armor: 1,
      cost: { wood: 10 }, solidForEnemy: false, solidForAlly: false, isStairs: true, rotatable: true,
      desc: 'Pozwalają ludziom i łucznikom wchodzić na mury oraz piętra. Obrót: klawisz R.'
    },
    {
      id: 'stairs_stone', name: 'Schody kamienne', cat: 'przejscia', w: 1, h: 1, hp: 260, armor: 5,
      cost: { stone: 14 }, solidForEnemy: false, solidForAlly: false, isStairs: true, rotatable: true,
      desc: 'Wzmocnione schody z żelazną barierką. Obrót kierunku: klawisz R.'
    },
    {
      id: 'mine_shaft', name: 'Szyb górniczy', cat: 'przejscia', w: 1, h: 1, hp: 140, armor: 2,
      cost: { wood: 8 }, solidForEnemy: false, solidForAlly: false, isLadder: true, lightRadius: 3.5,
      desc: 'Pionowa drabina z latarnią — górnicy wchodzą i schodzą nią w głąb kopalni.'
    },
    {
      id: 'torch_post', name: 'Pochodnia', cat: 'przejscia', w: 1, h: 1, hp: 70, armor: 0,
      cost: { wood: 6, gold: 4 }, solidForEnemy: false, solidForAlly: false, lightRadius: 5.2,
      desc: 'Rozświetla okolicę oraz podziemne korytarze i trwale rozprasza mgłę.'
    },
    {
      id: 'house_cottage', name: 'Chata osadników', cat: 'kolonia', w: 2, h: 1, hp: 240, armor: 2,
      cost: { wood: 35, stone: 10 }, solidForEnemy: false, solidForAlly: false, standOnTop: true,
      beds: 4, lightRadius: 3.0,
      desc: 'Zapewnia 4 miejsca dla mieszkańców i przyciąga nowych osadników.'
    },
    {
      id: 'farm_wheat', name: 'Farma zboża', cat: 'kolonia', w: 2, h: 1, hp: 150, armor: 0,
      cost: { wood: 25, gold: 10 }, solidForEnemy: false, solidForAlly: false,
      foodPerMin: 18,
      desc: 'Produkuje żywność dla kolonii. Z rolnikiem na polu plony są podwójne.'
    },
    {
      id: 'barracks', name: 'Koszary gwardii', cat: 'kolonia', w: 2, h: 2, hp: 460, armor: 6,
      cost: { wood: 40, stone: 45, gold: 35 }, solidForEnemy: false, solidForAlly: false, standOnTop: true,
      healsAllies: true,
      desc: 'Leczy pobliskich żołnierzy i zwiększa ich siłę ataku (+15%).'
    },
    {
      id: 'trap_mine_saper', name: 'Mina saperska', cat: 'dlc', w: 1, h: 1, hp: 90, armor: 0,
      cost: { gold: 35, iron: 10 }, solidForEnemy: false, solidForAlly: false,
      isMine: true, blastDamage: 145, blastRadius: 2.6, dlcKey: 'game_saper_master',
      desc: 'Dodatek z Sapera: wybucha przy kontakcie z wrogiem, zadając wielkie obrażenia obszarowe.'
    },
    {
      id: 'decor_king_statue', name: 'Posąg Króla', cat: 'dlc', w: 1, h: 2, hp: 320, armor: 5,
      cost: { stone: 25, gold: 40 }, solidForEnemy: false, solidForAlly: false,
      auraBoost: true, dlcKey: 'rank_tier_2',
      desc: 'Dodatek za rangę Srebro I+: podnosi szybkość pracy i walki wszystkich jednostek o 15%.'
    }
  ]);

  const BLOCK_MAP = new Map(BLOCKS.map((b) => [b.id, b]));

  // =========================================================================
  // 3. KATALOG JEDNOSTEK I NAJEMNIKÓW
  // =========================================================================
  const UNITS = Object.freeze([
    {
      id: 'worker', name: 'Robotnik', group: 'civil', hp: 95, dmg: 7, range: 1.2, speed: 3.1,
      cost: { gold: 25, food: 15 },
      desc: 'Kopie wyznaczone tunele, ścina drewno i automatycznie naprawia mury.'
    },
    {
      id: 'farmer', name: 'Rolnik', group: 'civil', hp: 85, dmg: 5, range: 1.1, speed: 3.0,
      cost: { gold: 25, food: 10 },
      desc: 'Pracuje na farmach zboża, podwajając produkcję żywności.'
    },
    {
      id: 'miner', name: 'Górnik', group: 'civil', hp: 115, dmg: 10, range: 1.2, speed: 3.0,
      cost: { gold: 35, food: 15 },
      desc: 'Kopie 2x szybciej od robotnika i wydobywa dodatkowe żelazo oraz złoto.'
    },
    {
      id: 'knight', name: 'Rycerz', group: 'army', hp: 210, dmg: 24, range: 1.4, speed: 3.3,
      cost: { gold: 50, iron: 8, food: 20 },
      desc: 'Ciężka piechota. Aktywnie przechwytuje wrogów i cofa się po leczenie przy niskim HP.'
    },
    {
      id: 'archer', name: 'Łucznik', group: 'army', hp: 120, dmg: 19, range: 9.0, speed: 3.5,
      cost: { gold: 45, wood: 15, food: 15 },
      desc: 'Wchodzi po schodach na mury i wieże (+25% zasięgu z wysokości) i utrzymuje dystans.'
    },
    {
      id: 'merc_berserker', name: 'Najemnik: Berserker', group: 'merc', hp: 310, dmg: 38, range: 1.5, speed: 4.0,
      cost: { gold: 75 }, contractSec: 60,
      desc: 'Natychmiastowe wsparcie w trakcie fali na 60s. Rozbija tarany i ciężką piechotę.'
    },
    {
      id: 'merc_crossbow', name: 'Najemnik: Kusznik', group: 'merc', hp: 170, dmg: 34, range: 11.0, speed: 3.8,
      cost: { gold: 80 }, contractSec: 60,
      desc: 'Natychmiastowe wsparcie na 60s. Przebija pancerz wrogów z dużego dystansu.'
    }
  ]);

  const UNIT_MAP = new Map(UNITS.map((u) => [u.id, u]));

  const UNIT_NAMES = Object.freeze([
    'Marek', 'Janek', 'Bolesław', 'Wacław', 'Dobromir', 'Zawisza', 'Mieszko', 'Kazimierz',
    'Wojciech', 'Stanisław', 'Leszek', 'Gniewko', 'Bogdan', 'Siemowit', 'Radek', 'Tomek'
  ]);

  // =========================================================================
  // 4. GENERATOR ŚWIATA 2D (GameEngine.ProcGen + RNG)
  // =========================================================================
  function createWorld(rawCfg) {
    const cfg = Object.assign({}, DEFAULT_WORLD_CONFIG, rawCfg || {});
    if (!cfg.seed || !String(cfg.seed).trim()) cfg.seed = randomSeedText();
    const preset = WORLD_PRESETS.find((p) => p.id === cfg.presetId) || WORLD_PRESETS[0];

    const width = 76;
    const height = 34;
    const rng = createRng(cfg.seed);
    const noise = createNoise(cfg.seed);

    const tiles = new Uint8Array(width * height);
    const fog = new Uint8Array(width * height);
    const surfaceY = new Int32Array(width);

    const kingX = 6;
    const spawnX = width - 6;

    // 1. Profil wysokości z wygładzonym płaskowyżem dla Warowni Króla i Obozu Wroga
    for (let x = 0; x < width; x++) {
      let y = preset.baseGroundY;
      if (x <= 15) {
        y = preset.baseGroundY;
      } else if (x >= width - 11) {
        y = preset.baseGroundY + (preset.id === 'high_citadel' ? 2 : 0);
      } else {
        const n = noise.fbm(x * 0.085, 1.4, { octaves: 3 });
        const slope = preset.id === 'high_citadel' ? ((x - 15) / (width - 26)) * 2.5 : 0;
        y = Math.round(preset.baseGroundY + (n - 0.5) * 2 * preset.hillAmp + slope);
      }
      surfaceY[x] = clamp(y, 11, 21);
    }

    // Wygładzenie zbyt stromych uskoków (maks. 1 kafelek różnicy między sąsiadami),
    // dzięki czemu jednostki mogą naturalnie chodzić po wzgórzach
    for (let pass = 0; pass < 3; pass++) {
      for (let x = 1; x < width - 1; x++) {
        if (x <= 14 || x >= width - 10) continue;
        if (surfaceY[x] > surfaceY[x - 1] + 1) surfaceY[x] = surfaceY[x - 1] + 1;
        if (surfaceY[x] < surfaceY[x - 1] - 1) surfaceY[x] = surfaceY[x - 1] - 1;
      }
    }

    // 2. Wypełnienie warstw: powietrze, trawa, ziemia, kamień, rudy żelaza/złota, skała macierzysta
    for (let x = 0; x < width; x++) {
      const sy = surfaceY[x];
      for (let y = 0; y < height; y++) {
        const idx = y * width + x;
        if (y < sy) {
          tiles[idx] = TILES.AIR;
        } else if (y === sy) {
          tiles[idx] = TILES.GRASS;
        } else if (y <= sy + 2) {
          tiles[idx] = TILES.DIRT;
        } else if (y >= height - 2) {
          tiles[idx] = TILES.BEDROCK;
        } else {
          const depth = y - sy;
          const vIron = noise.fbm(x * 0.22 + 11.2, y * 0.22 + 3.1, { octaves: 2 });
          const vGold = noise.fbm(x * 0.24 + 41.7, y * 0.24 + 19.3, { octaves: 2 });
          const ironThresh = clamp(0.70 - (preset.oreMult - 1) * 0.12, 0.56, 0.74);
          const goldThresh = clamp(0.76 - (preset.oreMult - 1) * 0.12, 0.62, 0.79);

          if (depth >= 6 && vGold > goldThresh) tiles[idx] = TILES.ORE_GOLD;
          else if (depth >= 3 && vIron > ironThresh) tiles[idx] = TILES.ORE_IRON;
          else tiles[idx] = TILES.STONE;
        }
      }
    }

    // 3. Opcjonalne naturalne zbiorniki wodne / fosy na przedpolu
    if (cfg.waterEnabled && preset.waterChance > 0) {
      const poolCount = preset.id === 'river_valley' ? 2 : 1;
      for (let p = 0; p < poolCount; p++) {
        if (!rng.chance(preset.waterChance + 0.25)) continue;
        const cx = p === 0 ? rng.int(34, 46) : rng.int(49, 58);
        const halfW = rng.int(2, 3);
        const waterY = surfaceY[cx];
        for (let wx = cx - halfW; wx <= cx + halfW; wx++) {
          if (wx < 22 || wx > width - 16) continue;
          surfaceY[wx] = waterY;
          for (let wy = 0; wy < waterY; wy++) tiles[wy * width + wx] = TILES.AIR;
          tiles[waterY * width + wx] = TILES.WATER;
          tiles[(waterY + 1) * width + wx] = TILES.DIRT;
        }
      }
    }

    // 4. Początkowy stan mgły podziemnej
    for (let x = 0; x < width; x++) {
      const sy = surfaceY[x];
      for (let y = 0; y < height; y++) {
        const idx = y * width + x;
        if (!cfg.undergroundFog || y <= sy + 1) {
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
      occMap: new Map(), // "x,y" -> uid
      digOrders: new Map(), // "x,y" -> { x, y, progress }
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

  function isSolidTerrain(tileId) {
    return tileId !== TILES.AIR && tileId !== TILES.WATER;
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

  // Odkrywanie mgły: WYŁĄCZNIE wokół wykopanych tuneli, pochodni, szybów i jednostek w legalnych miejscach
  function revealFogCircle(world, cx, cy, radius) {
    if (!world.config.undergroundFog) return;
    const r = Math.ceil(radius);
    const rSq = radius * radius;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > rSq) continue;
        const nx = Math.round(cx) + dx;
        const ny = Math.round(cy) + dy;
        if (world.inBounds(nx, ny)) {
          world.setFog(nx, ny, FOG.VISIBLE);
        }
      }
    }
  }

  function refreshFogForWorld(world, units) {
    if (!world.config.undergroundFog) return;
    // Zredukuj podziemne VISIBLE -> EXPLORED, by pochodnie i górnicy aktywnie rozjaśniali korytarze
    for (let x = 0; x < world.width; x++) {
      const sy = world.surfaceY[x];
      for (let y = sy + 2; y < world.height; y++) {
        const idx = y * world.width + x;
        if (world.fog[idx] === FOG.VISIBLE) world.fog[idx] = FOG.EXPLORED;
      }
    }
    // Pochodnie i szyby dają stałe światło
    world.structures.forEach((st) => {
      const def = BLOCK_MAP.get(st.defId);
      if (def && def.lightRadius) {
        revealFogCircle(world, st.x + st.w * 0.5, st.y - st.h * 0.5 + 0.5, def.lightRadius);
      }
    });
    // Jednostki odkrywają mgłę tylko wokół miejsca, w którym faktycznie stoją w powietrzu/tunelu
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u || u.hp <= 0) continue;
      const gx = Math.round(u.x);
      const gy = Math.round(u.y);
      if (!isSolidTerrain(world.getTile(gx, gy))) {
        revealFogCircle(world, gx, gy, u.role === 'miner' ? 3.8 : 2.6);
      }
    }
  }

  // =========================================================================
  // 5. ZAAWANSOWANY PATHFINDING A* DLA PLATFORMÓWKI 2D (SCHODY, SZYBY, BRAMY)
  // =========================================================================
  function isCellBlockedFor(world, gx, gy, faction) {
    if (!world.inBounds(gx, gy)) return true;
    if (isSolidTerrain(world.getTile(gx, gy))) return true;
    const st = getStructureAt(world, gx, gy);
    if (!st) return false;
    const def = BLOCK_MAP.get(st.defId);
    if (!def) return false;
    if (faction === 'ally') {
      if (def.isGate) return false;
      return Boolean(def.solidForAlly);
    }
    // Dla wrogów: otwarta brama przepuszcza, mur i zamknięta brama blokują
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
    if (hasClimbableAt(world, gx, gy)) return true;
    if (world.getTile(gx, gy) === TILES.WATER) return true; // pływanie / brodzenie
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

  // Min-heap pod szybki A*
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

  /**
   * Zaawansowany A* w przekroju bocznym 2D:
   * - chodzenie po równym terenie,
   * - wchodzenie/schodzenie po stopniach terenu (+1/-1) i schodach (stairs_wood/stone),
   * - pionowe poruszanie się szybami górniczymi (mine_shaft),
   * - bezpieczne zeskakiwanie o maks. 3 kafelki w dół,
   * - opcja `allowPartial`: zwraca ścieżkę możliwie najbliżej celu (kluczowe dla wrogów i górników!).
   */
  function findPlatformPath(world, sx, sy, gx, gy, opts = {}) {
    const faction = opts.faction || 'ally';
    const allowPartial = opts.allowPartial !== false;
    const canClimbWalls = Boolean(opts.canClimbWalls);
    const maxNodes = opts.maxNodes || 420;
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

      // 1. Ruch poziomy (lewo / prawo), wchodzenie o 1 w górę, schodzenie / zeskakiwanie
      for (let dir = -1; dir <= 1; dir += 2) {
        const nx = cur.x + dir;
        if (nx < 0 || nx >= W) continue;

        const waterPenalty = world.getTile(nx, cur.y) === TILES.WATER ? 1.8 : 0;

        // A. Ten sam poziom
        if (isStandable(world, nx, cur.y, faction)) {
          pushNeighbor(cur.id, curG, nx, cur.y, 1.0 + waterPenalty);
        } else if (!isCellBlockedFor(world, nx, cur.y, faction)) {
          // B. Zejście / bezpieczny zeskok (do 3 kafelków w dół)
          const dropY = findGroundBelow(world, nx, cur.y + 1, faction, 3);
          if (dropY !== null) {
            pushNeighbor(cur.id, curG, nx, dropY, 1.15 + (dropY - cur.y) * 0.45);
          }
        }

        // C. Wejście o 1 kafelek w górę (schody, łagodny stok terenu lub wejście z szybu)
        if (!isCellBlockedFor(world, cur.x, cur.y - 1, faction) && isStandable(world, nx, cur.y - 1, faction)) {
          const destClimb = hasClimbableAt(world, nx, cur.y - 1);
          const stepCost = (onClimb || destClimb) ? 1.1 : 1.45;
          pushNeighbor(cur.id, curG, nx, cur.y - 1, stepCost);
        }

        // D. Wspinaczka drabiniarza wroga na mur (do 3 kafelków w górę)
        if (canClimbWalls && isCellBlockedFor(world, nx, cur.y, faction)) {
          for (let up = 1; up <= 3; up++) {
            const uy = cur.y - up;
            if (uy < 1) break;
            if (!isCellBlockedFor(world, cur.x, uy, faction) && isStandable(world, nx, uy, faction)) {
              pushNeighbor(cur.id, curG, nx, uy, 2.2 + up * 0.7);
              break;
            }
          }
        }
      }

      // 2. Ruch pionowy w szybie górniczym (mine_shaft) lub zejście na szyb pod stopami
      if (onLadder) {
        if (!isCellBlockedFor(world, cur.x, cur.y - 1, faction)) {
          pushNeighbor(cur.id, curG, cur.x, cur.y - 1, 1.15);
        }
        if (!isCellBlockedFor(world, cur.x, cur.y + 1, faction)) {
          pushNeighbor(cur.id, curG, cur.x, cur.y + 1, 1.05);
        }
      } else {
        // Możliwość zejścia na szyb bezpośrednio pod stopami
        const belowSt = getStructureAt(world, cur.x, cur.y + 1);
        if (belowSt && BLOCK_MAP.get(belowSt.defId) && BLOCK_MAP.get(belowSt.defId).isLadder) {
          pushNeighbor(cur.id, curG, cur.x, cur.y + 1, 1.1);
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
    if (out.length > 1) out.shift(); // usuń pozycję startową
    return out;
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
      vy: 0,
      facing: 1,
      hp: def.hp,
      maxHp: def.hp,
      atkCooldown: 0,
      workCooldown: 0,
      contractSec: def.contractSec || 0,
      contractMax: def.contractSec || 0,
      path: [],
      pathNavVersion: 0,
      repathTimer: 0,
      stateLabel: 'Gotowy',
      kills: 0,
      grabbed: false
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
      version: 2,
      isTutorialSandbox: false,
      world,
      rng,
      dlcKeys,
      tool: 'build', // 'build' | 'dig' | 'inspect' | 'salvage'
      buildCat: 'obrona',
      selectedBlockId: 'wall_wood',
      selectedBlockDef: BLOCK_MAP.get('wall_wood'),
      buildDir: 1,
      selectedUnitId: null,
      selectedStructId: null,
      grab: null, // zawsze null — brak przesuwania rzeczy
      nextUnitId: 1,
      nextEnemyId: 1,

      resources: Object.assign({}, diff.startRes),
      ratesPerMin: { gold: 0, wood: 0, stone: 0, iron: 0, food: 0 },

      // Zgodność ze strukturą odczytywaną przez gra-kolonia-dlc.js i odznaki.js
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
        phase: 'prep', // 'prep' | 'active' | 'defeat'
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

      // Krótka checklista 4-krokowa (nieblokująca!)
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

    // Startowa wioska i garnizon przy Warowni Króla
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

    placeFree('house_cottage', 11);
    placeFree('farm_wheat', 14);
    placeFree('stairs_wood', 20, 1);
    placeFree('wall_wood', 21);
    placeFree('gate_wood', 22);
    placeFree('torch_post', 19);

    const addStartUnit = (role, x) => {
      const gy = world.surfaceY[x] - 1;
      session.units.push(createUnit(session, role, x, gy));
    };
    addStartUnit('worker', 12);
    addStartUnit('farmer', 15);
    addStartUnit('miner', 17);
    addStartUnit('knight', 20);
    addStartUnit('archer', 21);

    refreshFogForWorld(world, session.units);
    recomputeRates(session);
    return session;
  }

  function getBedsCapacity(session) {
    let beds = 5; // bazowe miejsca w Warowni Króla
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

    session.ratesPerMin.food = Math.round((activeFarms * 32 + passiveFarms * 14) * aura.workMult - pop * 3);
    session.ratesPerMin.wood = Math.round((6 + workers * 12) * aura.workMult);
    session.ratesPerMin.stone = Math.round((4 + mines * 6) * aura.workMult);
    session.ratesPerMin.iron = Math.round(mines * 3 * aura.workMult);
    session.ratesPerMin.gold = Math.round((12 + pop * 3) * aura.workMult);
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
    // Zakaz zabudowy Warowni Króla i Obozu Wroga
    if (gx < 10 || gx + def.w - 1 > world.spawnX - 4) {
      return { ok: false, reason: 'Za blisko Warowni Króla lub Obozu Wroga.' };
    }

    // Sprawdź wszystkie zajmowane pola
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

    // Wymagane podparcie pod podstawą (wyjątek: szyb górniczy może wisieć na szybie powyżej)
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
    const minX = clamp(Math.min(x1, x2), 10, world.spawnX - 5);
    const maxX = clamp(Math.max(x1, x2), 10, world.spawnX - 5);
    const minY = clamp(Math.min(y1, y2), 1, world.height - 3);
    const maxY = clamp(Math.max(y1, y2), 1, world.height - 3);

    let added = 0;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (world.getFog(x, y) === FOG.HIDDEN) continue;
        const tid = world.getTile(x, y);
        if (!isSolidTerrain(tid) || tid === TILES.BEDROCK) continue;
        // Nie podkopuj bezpośrednio pod stojącą budowlą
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
    const sx = session.world.kingX + 2;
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

    const totalCount = Math.min(28, 3 + Math.floor(w * 2.1));
    let profileName = 'Zwiad rozbójników';

    // Adaptacja wrogów do obrony gracza
    const preferClimbers = mem.wallBlockedTime > 12 || w >= 2;
    const preferSappers = mem.towerLosses > 3 || w >= 3;
    const includeRam = w >= 4 && (w % 2 === 0 || mem.wallBlockedTime > 20);
    const includeBoss = w % 5 === 0;

    if (includeBoss) profileName = 'Szturm Wodza Oblężenia';
    else if (includeRam) profileName = 'Natarcie z Taranem';
    else if (preferSappers) profileName = 'Szturm Saperów';
    else if (preferClimbers) profileName = 'Szturm Drabiniarzy';

    for (let i = 0; i < totalCount; i++) {
      let kind = 'raider';
      const roll = session.rng.next();
      if (preferSappers && roll < 0.25) kind = 'sapper';
      else if (preferClimbers && roll < 0.56) kind = 'climber';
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
    const sx = world.spawnX - 1;
    const sy = world.surfaceY[sx] - 1;
    const id = session.nextEnemyId++;

    const statsByKind = {
      raider:  { hp: 85,  dmg: 14, speed: 2.35, structMult: 1.0, reward: 12 },
      climber: { hp: 75,  dmg: 15, speed: 2.75, structMult: 0.9, reward: 14 },
      sapper:  { hp: 110, dmg: 18, speed: 2.15, structMult: 2.1, reward: 18 },
      ram:     { hp: 360, dmg: 42, speed: 1.35, structMult: 3.2, reward: 45 },
      boss:    { hp: 620, dmg: 38, speed: 1.85, structMult: 2.0, reward: 90 }
    };
    const base = statsByKind[kind] || statsByKind.raider;
    const hp = Math.round(base.hp * scaleHp);

    return {
      id,
      kind,
      x: sx,
      y: sy,
      vx: 0,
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

    // Natychmiast wypuść pierwszą grupkę (2-3 wrogów), żeby po kliknięciu „Szturm teraz” od razu było widać akcję!
    const instantCount = Math.min(3, def.spawnQueue.length);
    for (let i = 0; i < instantCount; i++) {
      const item = def.spawnQueue.shift();
      const e = spawnEnemyFromKind(session, item.kind, item.scaleHp, item.scaleDmg);
      e.x -= i * 0.9;
      def.enemies.push(e);
    }
    def.spawnTimer = 1.1;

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
  function moveEntityAlongPath(entity, world, dt, speed, faction) {
    if (!entity.path || entity.path.length === 0) {
      entity.vx = 0;
      return false;
    }
    const wp = entity.path[0];
    const dx = wp.x - entity.x;
    const dy = wp.y - entity.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 0.14) {
      entity.x = wp.x;
      entity.y = wp.y;
      entity.path.shift();
      return entity.path.length > 0;
    }

    const inWater = world.getTile(Math.round(entity.x), Math.round(entity.y)) === TILES.WATER;
    const effSpeed = speed * (inWater ? 0.52 : 1.0);
    const step = Math.min(dist, effSpeed * dt);
    const vx = (dx / dist) * effSpeed;
    entity.x += (dx / dist) * step;
    entity.y += (dy / dist) * step;
    entity.vx = vx;
    if (Math.abs(dx) > 0.04) entity.facing = dx > 0 ? 1 : -1;
    return true;
  }

  function setEntityTarget(entity, world, tx, ty, faction, opts = {}) {
    entity.repathTimer = opts.repathInterval || 0.7;
    const p = findPlatformPath(world, entity.x, entity.y, tx, ty, {
      faction,
      allowPartial: true,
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

      // Sprawdź, czy na tym polu nie stoi już inny łucznik
      const occupied = session.units.some((o) => o !== unit && o.hp > 0 && Math.abs(o.x - topX) < 0.6 && Math.abs(o.y - topY) < 0.6);
      if (occupied) return;

      // Preferuj wysokie stanowiska bliżej prawego frontu (wrogów)
      const score = topX * 1.4 - topY * 2.5 + (st.defId === 'tower_archer' ? 14 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = { x: topX, y: topY };
      }
    });

    return best;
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

      // Obsługa czasu kontraktu najemników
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
      u.workCooldown = Math.max(0, u.workCooldown - dt);
      u.repathTimer = Math.max(0, u.repathTimer - dt);

      // Pasywna regeneracja blisko Zamku lub Koszar
      const nearKeep = Math.abs(u.x - world.kingX) < 5;
      let nearBarracks = false;
      world.structures.forEach((st) => {
        if (st.defId === 'barracks' && Math.hypot(u.x - st.x, u.y - st.y) < 3.5) nearBarracks = true;
      });
      if ((nearKeep || nearBarracks) && u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + (nearBarracks ? 12 : 6) * dt);
      }

      // Szukaj najbliższego wroga
      let nearestEnemy = null;
      let nearestDist = Infinity;
      for (let j = 0; j < def.enemies.length; j++) {
        const e = def.enemies[j];
        if (!e || e.hp <= 0) continue;
        const d = Math.hypot(e.x - u.x, e.y - u.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearestEnemy = e;
        }
      }

      const isCombat = uDef.group === 'army' || uDef.group === 'merc';

      // --- A. CYWILE: podczas fali cofają się za mury w bezpieczne miejsce ---
      if (!isCombat && isWave) {
        u.stateLabel = 'Schronienie przy zamku';
        const safeX = world.kingX + 2 + (u.id % 4);
        const safeY = world.surfaceY[safeX] - 1;
        if (Math.hypot(u.x - safeX, u.y - safeY) > 1.2) {
          if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
            setEntityTarget(u, world, safeX, safeY, 'ally', { repathInterval: 1.0 });
          }
          moveEntityAlongPath(u, world, dt, uDef.speed * 1.15, 'ally');
        } else {
          u.vx = 0;
        }
        continue;
      }

      // --- B. JEDNOSTKI BOJOWE (Rycerz, Łucznik, Najemnicy) ---
      if (isCombat) {
        const isRanged = u.role === 'archer' || u.role === 'merc_crossbow';

        // Taktyczny odwrót po leczenie (dla stałego wojska z < 30% HP)
        if (u.contractSec <= 0 && u.hp < u.maxHp * 0.30 && !nearKeep && !nearBarracks) {
          u.stateLabel = 'Taktyczny odwrót';
          const healX = world.kingX + 2;
          const healY = world.surfaceY[healX] - 1;
          if (u.repathTimer <= 0) setEntityTarget(u, world, healX, healY, 'ally', { repathInterval: 0.9 });
          moveEntityAlongPath(u, world, dt, uDef.speed * 1.15, 'ally');
          continue;
        }

        if (isRanged) {
          // Łucznik z wysokości (mur / wieża) dostaje premię zasięgu
          const elevated = u.y < (world.surfaceY[clamp(Math.round(u.x), 0, world.width - 1)] - 1.5);
          const effRange = uDef.range * (elevated ? 1.25 : 1.0);

          if (nearestEnemy && nearestDist <= effRange) {
            // Jeśli wróg jest bardzo blisko na równi — zrób krok w tył (kiting)
            if (!elevated && nearestDist < 2.2 && nearestEnemy.x > u.x) {
              u.stateLabel = 'Utrzymuje dystans';
              const stepBackX = clamp(Math.round(u.x - 2), world.kingX + 1, world.width - 2);
              const stepBackY = world.surfaceY[stepBackX] - 1;
              if (u.repathTimer <= 0) setEntityTarget(u, world, stepBackX, stepBackY, 'ally', { repathInterval: 0.6 });
              moveEntityAlongPath(u, world, dt, uDef.speed, 'ally');
            } else {
              u.vx = 0;
              u.facing = nearestEnemy.x >= u.x ? 1 : -1;
              u.stateLabel = elevated ? 'Ostrzał z murów' : 'Ostrzał wroga';
            }

            if (u.atkCooldown <= 0) {
              u.atkCooldown = u.role === 'merc_crossbow' ? 0.85 : 1.05;
              const dx = nearestEnemy.x - u.x;
              const dy = (nearestEnemy.y - 0.4) - (u.y - 0.3);
              const dist = Math.max(0.2, Math.hypot(dx, dy));
              const spd = 16;
              def.projectiles.push({
                x: u.x + 0.5,
                y: u.y + 0.2,
                vx: (dx / dist) * spd,
                vy: (dy / dist) * spd - 1.1,
                dmg: Math.round(uDef.dmg * aura.atkMult * (elevated ? 1.2 : 1.0)),
                color: u.role === 'merc_crossbow' ? '#c084fc' : '#fde047',
                ownerUnit: u,
                life: 2.2
              });
              if (callbacks.onShoot) callbacks.onShoot();
            }
          } else {
            // Szukaj wolnego stanowiska na murze/wieży albo zbliż się do frontu
            const highSpot = findBestHighSpotForArcher(session, u);
            if (highSpot && Math.hypot(u.x - highSpot.x, u.y - highSpot.y) > 0.6) {
              u.stateLabel = 'Wchodzi na mury';
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
                setEntityTarget(u, world, highSpot.x, highSpot.y, 'ally', { repathInterval: 1.0 });
              }
              moveEntityAlongPath(u, world, dt, uDef.speed, 'ally');
            } else if (nearestEnemy) {
              u.stateLabel = 'Idzie na pozycję strzelecką';
              if (u.repathTimer <= 0) {
                const targetX = clamp(Math.round(nearestEnemy.x - 6), world.kingX + 2, world.width - 4);
                setEntityTarget(u, world, targetX, world.surfaceY[targetX] - 1, 'ally', { repathInterval: 0.7 });
              }
              moveEntityAlongPath(u, world, dt, uDef.speed, 'ally');
            } else {
              u.stateLabel = elevated ? 'Warta na murach' : 'Patroluje twierdzę';
              u.vx = 0;
            }
          }
        } else {
          // Walka wręcz (Rycerz / Berserker)
          if (nearestEnemy) {
            if (nearestDist <= uDef.range + 0.25) {
              u.vx = 0;
              u.facing = nearestEnemy.x >= u.x ? 1 : -1;
              u.stateLabel = 'Walka wręcz';
              if (u.atkCooldown <= 0) {
                u.atkCooldown = u.role === 'merc_berserker' ? 0.62 : 0.85;
                const dmg = Math.round(uDef.dmg * aura.atkMult);
                damageEnemy(session, nearestEnemy, dmg, u, callbacks);
              }
            } else {
              u.stateLabel = 'Szarżuje na wroga';
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
                setEntityTarget(u, world, nearestEnemy.x, nearestEnemy.y, 'ally', { repathInterval: 0.55 });
              }
              moveEntityAlongPath(u, world, dt, uDef.speed, 'ally');
            }
          } else {
            // Patrol w pobliżu najbardziej wysuniętej bramy lub muru
            let guardX = 20;
            world.structures.forEach((st) => {
              if (st.defId === 'gate_wood' || st.defId === 'wall_stone' || st.defId === 'wall_wood') {
                if (st.x > guardX) guardX = st.x - 1;
              }
            });
            guardX = clamp(guardX - (u.id % 3), 12, world.spawnX - 8);
            const guardY = world.surfaceY[guardX] - 1;
            if (Math.hypot(u.x - guardX, u.y - guardY) > 1.2) {
              u.stateLabel = 'Zajmuje posterunek';
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
                setEntityTarget(u, world, guardX, guardY, 'ally', { repathInterval: 1.2 });
              }
              moveEntityAlongPath(u, world, dt, uDef.speed * 0.85, 'ally');
            } else {
              u.stateLabel = 'Warta przy bramie';
              u.vx = 0;
              u.facing = 1;
            }
          }
        }
        continue;
      }

      // --- C. PRACA CYWILÓW W CZASIE POKOJU (Górnik, Robotnik, Rolnik) ---
      if ((u.role === 'miner' || u.role === 'worker') && world.digOrders.size > 0) {
        // Wybierz najbliższe zlecenie kopania, do którego da się dojść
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
          if (Math.hypot(u.x - bestStand.x, u.y - bestStand.y) <= 1.25) {
            u.vx = 0;
            u.facing = bestOrder.x >= u.x ? 1 : -1;
            u.stateLabel = 'Kopie tunel';
            const digSpeed = (u.role === 'miner' ? 1.25 : 0.65) * aura.workMult;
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

      // Robotnik naprawia uszkodzone mury automatycznie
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
          const stand = findAdjacentStandable(world, damaged.x, damaged.y, 'ally') || { x: damaged.x, y: damaged.y };
          if (Math.hypot(u.x - stand.x, u.y - stand.y) <= 1.5) {
            u.vx = 0;
            u.stateLabel = 'Naprawia mury';
            damaged.hp = Math.min(damaged.maxHp, damaged.hp + 28 * aura.workMult * dt);
          } else {
            u.stateLabel = 'Idzie naprawiać';
            if (u.repathTimer <= 0) setEntityTarget(u, world, stand.x, stand.y, 'ally', { repathInterval: 1.0 });
            moveEntityAlongPath(u, world, dt, uDef.speed, 'ally');
          }
          continue;
        }
      }

      // Rolnik pracuje przy farmach zboża
      if (u.role === 'farmer') {
        let farm = null;
        world.structures.forEach((st) => { if (!farm && st.defId === 'farm_wheat') farm = st; });
        if (farm) {
          const fx = farm.x + (Math.floor(session.economy.progress.playTimeSec * 0.4 + u.id) % farm.w);
          const fy = farm.y;
          if (Math.hypot(u.x - fx, u.y - fy) > 0.7) {
            u.stateLabel = 'Praca na farmie';
            if (u.repathTimer <= 0) setEntityTarget(u, world, fx, fy, 'ally', { repathInterval: 1.8 });
            moveEntityAlongPath(u, world, dt, uDef.speed * 0.65, 'ally');
          } else {
            u.stateLabel = 'Zbiera plony';
            u.vx = 0;
          }
          continue;
        }
      }

      // Swobodny spacer po osadzie
      u.stateLabel = 'Patrol osady';
      if (u.path.length === 0 && u.repathTimer <= 0) {
        const wanderX = clamp(11 + session.rng.int(0, 12), 10, world.spawnX - 10);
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

    // Odkryj mgłę wokół świeżo wykopanego kafelka
    revealFogCircle(world, order.x, order.y, 2.8);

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

    // 1. Timer fali w czasie pokoju
    if (def.phase === 'prep') {
      def.prepRemainingSec -= dt;
      if (def.prepRemainingSec <= 0) {
        startWaveNow(session, callbacks);
      }
      return;
    }

    if (def.phase !== 'active') return;

    // 2. Wypuszczanie kolejnych wrogów z kolejki
    if (def.spawnQueue.length > 0) {
      def.spawnTimer -= dt;
      if (def.spawnTimer <= 0) {
        const next = def.spawnQueue.shift();
        def.enemies.push(spawnEnemyFromKind(session, next.kind, next.scaleHp, next.scaleDmg));
        def.spawnTimer = next.kind === 'boss' || next.kind === 'ram' ? 1.8 : 0.95;
      }
    }

    // 3. Wieże łucznicze strzelają do wrogów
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
        const d = Math.hypot(e.x - st.x, e.y - (st.y - 1));
        if (d < bestD) { bestD = d; target = e; }
      }

      if (target) {
        // Jeśli obok/na wieży stoi łucznik, strzela szybciej
        const hasArcherNearby = session.units.some((u) => u.hp > 0 && u.role === 'archer' && Math.hypot(u.x - st.x, u.y - (st.y - 1)) < 2.5);
        st.fireCooldown = (hasArcherNearby ? bDef.fireInterval * 0.72 : bDef.fireInterval) / aura.workMult;
        const ox = st.x + 0.5;
        const oy = st.y - st.h + 0.6;
        const dx = target.x + 0.5 - ox;
        const dy = target.y + 0.2 - oy;
        const dist = Math.max(0.2, Math.hypot(dx, dy));
        const spd = 17;
        def.projectiles.push({
          x: ox, y: oy,
          vx: (dx / dist) * spd,
          vy: (dy / dist) * spd - 0.9,
          dmg: Math.round(bDef.damage * aura.atkMult),
          color: '#fbbf24',
          ownerUnit: null,
          life: 2.2
        });
        if (callbacks.onShoot) callbacks.onShoot();
      }
    });

    // 4. Pociski
    for (let i = def.projectiles.length - 1; i >= 0; i--) {
      const p = def.projectiles[i];
      p.life -= dt;
      p.vy += 4.2 * dt; // lekki opad grawitacyjny strzały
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
        if (Math.hypot(e.x + 0.5 - p.x, e.y + 0.4 - p.y) < (e.kind === 'ram' || e.kind === 'boss' ? 1.1 : 0.72)) {
          damageEnemy(session, e, p.dmg, p.ownerUnit, callbacks);
          if (!p.ownerUnit) def.aiMemory.towerLosses += 0.25;
          hit = true;
          break;
        }
      }
      if (hit) def.projectiles.splice(i, 1);
    }

    // 5. Inteligentny ruch i walka wrogów
    const throneTargetX = world.kingX + 2;
    const throneTargetY = world.kingGroundY - 1;

    for (let i = def.enemies.length - 1; i >= 0; i--) {
      const e = def.enemies[i];
      if (!e || e.hp <= 0) {
        def.enemies.splice(i, 1);
        continue;
      }

      e.atkCooldown = Math.max(0, e.atkCooldown - dt);
      e.repathTimer = Math.max(0, e.repathTimer - dt);

      // Sprawdź pułapki pod stopami (kolce / mina saperska)
      const stUnder = getStructureAt(world, Math.round(e.x), Math.round(e.y));
      if (stUnder) {
        const bDef = BLOCK_MAP.get(stUnder.defId);
        if (bDef && bDef.isSpikes) {
          e.hp -= bDef.dps * dt;
          stUnder.hp -= 4 * dt;
          if (stUnder.hp <= 0) unregisterStructure(world, stUnder.uid);
          if (e.hp <= 0) {
            damageEnemy(session, e, 1, null, callbacks);
            continue;
          }
        } else if (bDef && bDef.isMine) {
          // Detonacja miny saperskiej!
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

      // A. Czy wróg dotarł do Warowni Króla?
      if (e.x <= world.kingX + 2.4) {
        e.vx = 0;
        if (e.atkCooldown <= 0) {
          e.atkCooldown = e.kind === 'ram' ? 1.5 : 1.05;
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

      // B. Czy obok wroga stoi żołnierz gracza?
      let meleeTarget = null;
      for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
        const u = session.units[uIdx];
        if (!u || u.hp <= 0) continue;
        if (Math.hypot(u.x - e.x, u.y - e.y) <= 1.25) {
          meleeTarget = u;
          break;
        }
      }
      if (meleeTarget && e.kind !== 'ram') {
        e.vx = 0;
        if (e.atkCooldown <= 0) {
          e.atkCooldown = 1.0;
          meleeTarget.hp -= e.dmg;
          if (callbacks.onHit) callbacks.onHit(meleeTarget.x, meleeTarget.y, e.dmg, '#f87171');
        }
        continue;
      }

      // C. Czy bezpośrednio przed wrogiem (w lewo) stoi blokująca budowla?
      const frontX = Math.floor(e.x - 0.55);
      const frontY = Math.round(e.y);
      const blockingStruct = getStructureAt(world, frontX, frontY);
      const blockDef = blockingStruct ? BLOCK_MAP.get(blockingStruct.defId) : null;
      const isBlockedByStruct = Boolean(
        blockingStruct && blockDef && blockDef.solidForEnemy && !(blockDef.isGate && blockingStruct.isOpen)
      );

      // Drabiniarze wolą wspiąć się po murze, chyba że to bardzo wysoka przeszkoda
      const shouldAttackStruct = isBlockedByStruct && (e.kind !== 'climber' || !e.path || e.path.length === 0);

      if (shouldAttackStruct) {
        e.vx = 0;
        def.aiMemory.wallBlockedTime += dt;
        if (e.atkCooldown <= 0) {
          e.atkCooldown = e.kind === 'ram' ? 1.45 : 0.95;
          const rawDmg = Math.max(4, Math.round(e.dmg * e.structMult - (blockDef.armor || 0)));
          blockingStruct.hp -= rawDmg;
          if (callbacks.onStructHit) callbacks.onStructHit(blockingStruct, rawDmg, e.kind === 'ram');
          if (blockingStruct.hp <= 0) {
            unregisterStructure(world, blockingStruct.uid);
            if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(blockingStruct);
          }
        }
        continue;
      }

      // D. Marsz ścieżką A* w stronę Warowni Króla
      if (e.repathTimer <= 0 || e.pathNavVersion !== world.navVersion || e.path.length === 0) {
        setEntityTarget(e, world, throneTargetX, throneTargetY, 'enemy', {
          repathInterval: 0.9,
          canClimbWalls: e.kind === 'climber'
        });
      }

      if (e.path.length > 0) {
        moveEntityAlongPath(e, world, dt, e.speed, 'enemy');
      } else {
        // Bezpieczny marsz awaryjny w lewo, gdyby A* utknął za murem
        e.x = Math.max(world.kingX + 1.5, e.x - e.speed * 0.5 * dt);
        const gy = findGroundBelow(world, Math.round(e.x), Math.round(e.y) - 1, 'enemy', 4);
        if (gy !== null) e.y = gy;
      }
    }

    // 6. Sprawdzenie zwycięstwa w fali
    if (def.spawnQueue.length === 0 && def.enemies.length === 0) {
      const clearedNum = def.waveNumber;
      const bonusGold = 45 + clearedNum * 25;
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

    // Pasywna produkcja co 1s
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

      // Przyrost nowego darmowego osadnika, gdy są wolne łóżka i nadmiar żywności
      if (session.defense.phase === 'prep' && session.resources.food >= 35) {
        const regularPop = session.units.filter((u) => u.hp > 0 && u.contractSec <= 0).length;
        if (regularPop < getBedsCapacity(session)) {
          session.settlerTimer += 1;
          if (session.settlerTimer >= 35) {
            session.settlerTimer = 0;
            const sx = session.world.kingX + 2;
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
  // 10. ZAPIS I ODCZYT (.JSON + AUTOZAPIS W localStorage I GameEngine.Storage)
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
        phase: 'prep', // Zapis wczytujemy bezpiecznie przed następną falą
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
      return { ok: false, reason: 'Nieprawidłowy lub niekompatybilny plik zapisu Kolonii Króla.' };
    }
    const base = createSession(raw.config);
    const w = base.world;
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
