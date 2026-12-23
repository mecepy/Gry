/* ==========================================================================
   # MODUŁ: gra-kolonia-swiat.js
   # ETAP: Etap 2 — Świat i ekonomia (Waga 2 / Wysoka)
   # ZAKRES: Proceduralny generator świata 2D w przekroju bocznym (wzgórza,
             doliny, niecki pod fosy, drzewa, warstwy skalne, jaskinie, woda
             i złoża rud), stała strefa Tronu Króla po lewej stronie oraz
             strefa natarcia wrogów po prawej, podziemna mgła odkrycia
             (blindness) odsłaniana kopaniem, walidator konfiguracji świata
             z ostrzeżeniami o konsekwencjach wyłączeń (np. brak wody),
             zlecenia kopania prostokątem, weryfikacja stawiania konstrukcji
             oraz lekka serializacja delta-zmian pod zapis .json.
   # ZALEŻNOŚCI: Opcjonalnie window.GameEngine (ProcGen/RNG) oraz
                 window.KoloniaObronaKatalog (walidacja placementMode/wody).
                 Działa również autonomicznie z wbudowanym deterministycznym
                 PRNG i szumem 1D/2D fbm.
   # SEKCJE:
     - [01] Stałe świata, typy kafelków, stany mgły (blindness) i presety
     - [02] Konfiguracja generatora i walidator ostrzeżeń (np. brak wody)
     - [03] Deterministyczny PRNG (Mulberry32) i szum proceduralny fbm 1D/2D
     - [04] Generator terenu 2D: profil wysokości, Król po lewej, warstwy,
            jaskinie, zbiorniki wodne, drzewa i ukryte żyły rud
     - [05] Podziemna mgła odkrycia (blindness): odświeżanie i odsłanianie
     - [06] Kopanie, zlecenia prostokątne, wydobycie surowców i ścinka drzew
     - [07] Siatka budowli, walidacja stawiania, obrót i podpora fizyczna
     - [08] Analiza terenu dla Adaptacyjnego AI i kamery (wysokości, fosy)
     - [09] Serializacja delta-zmian świata i mgły pod Save/Load (.json)
     - [10] Publiczne API modułu window.KoloniaSwiat
   ========================================================================== */
(function () {
  'use strict';

  const NAMESPACE = 'KoloniaSwiat';
  const SCHEMA_VERSION = 1;

  // -------------------------------------------------------------------------
  // [01] STAŁE ŚWIATA, TYPY KAFELKÓW, STANY MGŁY (BLINDNESS) I PRESETY
  // -------------------------------------------------------------------------
  const TILE_SIZE = 32; // px na kafelek w skali bazowej kamery

  const TILES = Object.freeze({
    AIR:          0,
    GRASS:        1,
    DIRT:         2,
    STONE:        3,
    DEEP_SLATE:   4,
    BEDROCK:      5,
    WATER:        6,
    ORE_IRON:     7,
    ORE_SILVER:   8,
    ORE_GOLD:     9,
    ORE_CRYSTAL:  10,
    TREE_TRUNK:   11,
    TREE_CROWN:   12,
    KING_FLOOR:   13 // Wzmocniona posadzka strefy Tronu Króla po lewej
  });

  const TILE_META = Object.freeze({
    0:  Object.freeze({ id: 0,  key: 'air',         name: 'Powietrze',       solid: false, diggable: false, hp: 0,    yields: null,               color: 'transparent' }),
    1:  Object.freeze({ id: 1,  key: 'grass',       name: 'Darń i trawa',    solid: true,  diggable: true,  hp: 35,   yields: { stone: 0 },       color: '#3f8f3d', topColor: '#65a30d' }),
    2:  Object.freeze({ id: 2,  key: 'dirt',        name: 'Ziemia',          solid: true,  diggable: true,  hp: 40,   yields: { stone: 0 },       color: '#7c5333' }),
    3:  Object.freeze({ id: 3,  key: 'stone',       name: 'Kamień',          solid: true,  diggable: true,  hp: 95,   yields: { stone: 3 },       color: '#64748b' }),
    4:  Object.freeze({ id: 4,  key: 'deep_slate',  name: 'Łupek głębinowy', solid: true,  diggable: true,  hp: 165,  yields: { stone: 5 },       color: '#334155' }),
    5:  Object.freeze({ id: 5,  key: 'bedrock',     name: 'Skała macierzysta', solid: true, diggable: false, hp: 9999, yields: null,              color: '#0f172a' }),
    6:  Object.freeze({ id: 6,  key: 'water',       name: 'Woda',            solid: false, diggable: false, hp: 0,    yields: null,               color: '#0284c7' }),
    7:  Object.freeze({ id: 7,  key: 'ore_iron',    name: 'Żyła żelaza',     solid: true,  diggable: true,  hp: 120,  yields: { stone: 2, ore: 3 }, color: '#94a3b8', oreTint: '#cbd5e1' }),
    8:  Object.freeze({ id: 8,  key: 'ore_silver',  name: 'Żyła srebra',     solid: true,  diggable: true,  hp: 155,  yields: { stone: 2, ore: 5, crowns: 6 }, color: '#94a3b8', oreTint: '#e2e8f0' }),
    9:  Object.freeze({ id: 9,  key: 'ore_gold',    name: 'Żyła złota',      solid: true,  diggable: true,  hp: 190,  yields: { stone: 2, ore: 4, crowns: 18 }, color: '#64748b', oreTint: '#facc15' }),
    10: Object.freeze({ id: 10, key: 'ore_crystal', name: 'Rzadki minerał',  solid: true,  diggable: true,  hp: 240,  yields: { ore: 8, crowns: 28 }, color: '#334155', oreTint: '#38bdf8' }),
    11: Object.freeze({ id: 11, key: 'tree_trunk',  name: 'Pień drzewa',     solid: false, diggable: true,  hp: 45,   yields: { wood: 6 },        color: '#78350f' }),
    12: Object.freeze({ id: 12, key: 'tree_crown',  name: 'Korona drzewa',   solid: false, diggable: true,  hp: 15,   yields: { wood: 2 },        color: '#15803d' }),
    13: Object.freeze({ id: 13, key: 'king_floor',  name: 'Posadzka Tronu',  solid: true,  diggable: false, hp: 9999, yields: null,               color: '#475569', topColor: '#fbbf24' })
  });

  // Stany mgły odkrycia (blindness) pod ziemią
  const FOG = Object.freeze({
    HIDDEN:   0, // Całkowity blindness — rudy i jaskinie są ukryte
    EXPLORED: 1, // Odkryty wcześniej teren (czytelny, lekko przyciemniony)
    VISIBLE:  2  // Aktywnie widoczny (powierzchnia, światło, górnicy)
  });

  const TERRAIN_PRESETS = Object.freeze({
    CLASSIC_HILLS: Object.freeze({
      id: 'classic_hills',
      name: 'Klasyczne Wzgórza (Zalecany)',
      description: 'Zbalansowane pagórki, naturalne niecki pod fosy, bogate warstwy rud i gęste lasy.',
      hillAmp: 5.5,
      hillFreq: 0.045,
      valleyDepth: 2.5,
      oreDensity: 1.0,
      treeDensity: 1.0,
      caveDensity: 1.0
    }),
    HIGHLAND_CITADEL: Object.freeze({
      id: 'highland_citadel',
      name: 'Wyżyna Górska',
      description: 'Strome wzniesienia idealne pod wysokie mury i wieże łucznicze, głębsze złoża skalne.',
      hillAmp: 8.5,
      hillFreq: 0.055,
      valleyDepth: 3.5,
      oreDensity: 1.25,
      treeDensity: 0.8,
      caveDensity: 1.2
    }),
    RIVER_VALLEY: Object.freeze({
      id: 'river_valley',
      name: 'Dolina Rzeczna',
      description: 'Łagodniejsze wzgórza z licznymi nieckami wodnymi pod fosy i młyny wodne.',
      hillAmp: 4.0,
      hillFreq: 0.038,
      valleyDepth: 4.2,
      oreDensity: 0.95,
      treeDensity: 1.15,
      caveDensity: 0.85
    }),
    DEEP_CAVERN_FRONT: Object.freeze({
      id: 'deep_cavern_front',
      name: 'Kraina Kopalń',
      description: 'Rozległe podziemne jaskinie i gęste żyły rud, ale trudniejsze do upilnowania przed podkopywaczami.',
      hillAmp: 5.0,
      hillFreq: 0.048,
      valleyDepth: 2.0,
      oreDensity: 1.45,
      treeDensity: 0.9,
      caveDensity: 1.55
    })
  });

  const DEFAULT_WORLD_CONFIG = Object.freeze({
    seed: '', // Pusty = losowany przy starcie nowej gry
    presetId: 'classic_hills',
    difficulty: 'normal', // easy | normal | hard | nightmare
    widthTiles: 160,      // Szerokość mapy (Król po lewej x: 4..12, spawn wrogów po prawej x: width-6)
    heightTiles: 64,      // Wysokość (0 = góra nieba, ~24 = poziom gruntu, 63 = bedrock)
    surfaceBaseY: 26,
    waterEnabled: true,
    forestsEnabled: true,
    cavesEnabled: true,
    specialOresEnabled: true,
    undergroundBlindness: true,
    oreDensityMult: 1.0,
    waveTempoMult: 1.0
  });

  // -------------------------------------------------------------------------
  // [02] KONFIGURACJA GENERATORA I WALIDATOR OSTRZEŻEŃ (NP. BRAK WODY)
  // -------------------------------------------------------------------------
  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function hashSeedString(str) {
    const s = String(str || '');
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) || 133742;
  }

  function normalizeWorldConfig(raw = {}) {
    const cfg = raw && typeof raw === 'object' ? raw : {};
    const preset = Object.values(TERRAIN_PRESETS).find((p) => p.id === cfg.presetId) || TERRAIN_PRESETS.CLASSIC_HILLS;
    const rawSeed = cfg.seed != null && String(cfg.seed).trim() !== ''
      ? String(cfg.seed).trim()
      : `KOL-${Math.floor(100000 + Math.random() * 899999)}`;

    return {
      seed: rawSeed,
      seedInt: hashSeedString(rawSeed),
      presetId: preset.id,
      difficulty: ['easy', 'normal', 'hard', 'nightmare'].indexOf(cfg.difficulty) >= 0 ? cfg.difficulty : 'normal',
      widthTiles: Math.round(clampNum(cfg.widthTiles, 110, 260, DEFAULT_WORLD_CONFIG.widthTiles)),
      heightTiles: Math.round(clampNum(cfg.heightTiles, 48, 96, DEFAULT_WORLD_CONFIG.heightTiles)),
      surfaceBaseY: Math.round(clampNum(cfg.surfaceBaseY, 18, 36, DEFAULT_WORLD_CONFIG.surfaceBaseY)),
      waterEnabled: cfg.waterEnabled !== false,
      forestsEnabled: cfg.forestsEnabled !== false,
      cavesEnabled: cfg.cavesEnabled !== false,
      specialOresEnabled: cfg.specialOresEnabled !== false,
      undergroundBlindness: cfg.undergroundBlindness !== false,
      oreDensityMult: clampNum(cfg.oreDensityMult, 0.4, 2.0, 1.0),
      waveTempoMult: clampNum(cfg.waveTempoMult, 0.6, 1.8, 1.0)
    };
  }

  /**
   * Zwraca listę konkretnych ostrzeżeń dla menu generatora świata,
   * gdy gracz wyłączy kluczowe elementy domyślnego balansu.
   */
  function validateWorldConfigWarnings(rawConfig = {}) {
    const cfg = normalizeWorldConfig(rawConfig);
    const warnings = [];

    if (!cfg.waterEnabled) {
      warnings.push({
        code: 'NO_WATER',
        severity: 'high',
        title: 'Wyłączono wodę w świecie',
        consequences: [
          'Nie zbudujesz fos wodnych (zostaną tylko fosy suche z kolcami).',
          'Młyny wodne będą zablokowane w Menu Budowania.',
          'Farmy zboża będą rosły wolniej (kara suszy dla rolników).',
          'Wrodzy pływacy i saperzy przeprawowi nie pojawią się w falach.'
        ]
      });
    }

    if (!cfg.forestsEnabled) {
      warnings.push({
        code: 'NO_FORESTS',
        severity: 'medium',
        title: 'Wyłączono lasy startowe',
        consequences: [
          'Brak darmowych drzew do wycinki na powierzchni na starcie gry.',
          'Konieczne szybkie postawienie tartaku lub oszczędzanie startowego drewna.'
        ]
      });
    }

    if (!cfg.cavesEnabled) {
      warnings.push({
        code: 'NO_CAVES',
        severity: 'low',
        title: 'Wyłączono naturalne jaskinie',
        consequences: [
          'Podziemia będą całkowicie lite — górnicy będą musieli przekopać każdy metr skały.',
          'Łatwiejsza obrona przed podkopywaczami, ale wolniejszy dostęp do głębokich złóż.'
        ]
      });
    }

    if (!cfg.specialOresEnabled) {
      warnings.push({
        code: 'NO_SPECIAL_ORES',
        severity: 'medium',
        title: 'Wyłączono rzadkie złoża (złoto i minerały)',
        consequences: [
          'Pod ziemią pojawią się wyłącznie żyły żelaza i srebra.',
          'Wolniejsze zdobywanie Koron z kopalń — większa rola mennic i targowisk.'
        ]
      });
    }

    if (!cfg.undergroundBlindness) {
      warnings.push({
        code: 'NO_BLINDNESS',
        severity: 'info',
        title: 'Wyłączono mgłę odkrycia (blindness)',
        consequences: [
          'Wszystkie złoża rud pod ziemią będą widoczne od pierwszej sekundy.',
          'Tryb ułatwiony — wyłącza element eksploracji podziemi.'
        ]
      });
    }

    return warnings;
  }

  // -------------------------------------------------------------------------
  // [03] DETERMINISTYCZNY PRNG (MULBERRY32) I SZUM PROCEDURALNY FBM 1D/2D
  // -------------------------------------------------------------------------
  function createPrng(seedInt) {
    let state = (seedInt >>> 0) || 1;
    return {
      next() {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
      range(min, max) {
        return min + this.next() * (max - min);
      },
      int(min, max) {
        return Math.floor(this.range(min, max + 1));
      },
      getState() {
        return state;
      },
      setState(s) {
        state = (s >>> 0) || 1;
      }
    };
  }

  function hash2D(ix, iy, seed) {
    let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function valueNoise1D(x, seed) {
    const x0 = Math.floor(x);
    const tx = fade(x - x0);
    return lerp(hash2D(x0, 0, seed), hash2D(x0 + 1, 0, seed), tx);
  }

  function valueNoise2D(x, y, seed) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = fade(x - x0);
    const ty = fade(y - y0);
    const v00 = hash2D(x0, y0, seed);
    const v10 = hash2D(x0 + 1, y0, seed);
    const v01 = hash2D(x0, y0 + 1, seed);
    const v11 = hash2D(x0 + 1, y0 + 1, seed);
    return lerp(lerp(v00, v10, tx), lerp(v01, v11, tx), ty);
  }

  function fbm1D(x, seed, octaves = 4) {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += valueNoise1D(x * freq, seed + i * 97) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.02;
    }
    return sum / (norm || 1);
  }

  function fbm2D(x, y, seed, octaves = 3) {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += valueNoise2D(x * freq, y * freq, seed + i * 131) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.05;
    }
    return sum / (norm || 1);
  }

  // -------------------------------------------------------------------------
  // [04] GENERATOR TERENU 2D: PROFIL WYSOKOŚCI, KRÓL PO LEWEJ, WARSTWY,
  //      JASKINIE, ZBIORNIKI WODNE, DRZEWA I UKRYTE ŻYŁY RUD
  // -------------------------------------------------------------------------
  function createWorld(rawConfig = {}) {
    const config = normalizeWorldConfig(rawConfig);
    const preset = Object.values(TERRAIN_PRESETS).find((p) => p.id === config.presetId) || TERRAIN_PRESETS.CLASSIC_HILLS;
    const rng = createPrng(config.seedInt);
    const W = config.widthTiles;
    const H = config.heightTiles;
    const size = W * H;

    const tiles = new Uint8Array(size);
    const tileHp = new Uint16Array(size);
    const fog = new Uint8Array(size); // 0=HIDDEN, 1=EXPLORED, 2=VISIBLE
    const surfaceY = new Int16Array(W);

    // Strefa Tronu Króla na stałe po lewej stronie mapy (x: 4..13)
    const kingZone = {
      startX: 3,
      endX: 13,
      throneX: 7,
      throneY: config.surfaceBaseY - 1,
      groundY: config.surfaceBaseY
    };

    // Strefa natarcia wrogów po prawej stronie mapy
    const enemySpawnZone = {
      startX: W - 10,
      endX: W - 2,
      spawnX: W - 5,
      groundY: config.surfaceBaseY
    };

    const idx = (x, y) => y * W + x;
    const inBounds = (x, y) => x >= 0 && x < W && y >= 0 && y < H;

    function setTileInternal(x, y, tileId) {
      if (!inBounds(x, y)) return;
      const i = idx(x, y);
      tiles[i] = tileId;
      tileHp[i] = TILE_META[tileId] ? TILE_META[tileId].hp : 0;
    }

    // 1. Profil wysokości powierzchni (płaski taras pod Tronem Króla, wzgórza i doliny na prawo)
    for (let x = 0; x < W; x++) {
      let ySurf = config.surfaceBaseY;
      if (x <= kingZone.endX) {
        ySurf = kingZone.groundY;
      } else {
        // Płynne przejście od tarasu Króla w losowe wzgórza
        const blendLeft = Math.min(1, (x - kingZone.endX) / 10);
        const blendRight = Math.min(1, Math.max(0, (W - 6 - x) / 8));
        const n = fbm1D(x * preset.hillFreq, config.seedInt, 4); // 0..1
        const ridge = (n - 0.5) * 2 * preset.hillAmp;
        // Naturalne niecki pod fosy co pewien odcinek
        const dipNoise = fbm1D(x * 0.09 + 40, config.seedInt + 777, 2);
        const dip = dipNoise < 0.28 ? (0.28 - dipNoise) * 3.5 * preset.valleyDepth : 0;
        ySurf = Math.round(config.surfaceBaseY + (ridge + dip) * blendLeft * Math.max(0.35, blendRight));
        ySurf = Math.max(10, Math.min(H - 18, ySurf));
      }
      surfaceY[x] = ySurf;
    }
    enemySpawnZone.groundY = surfaceY[enemySpawnZone.spawnX];

    // 2. Wypełnienie warstw geologicznych (trawa -> ziemia -> kamień -> łupek -> bedrock)
    for (let x = 0; x < W; x++) {
      const sy = surfaceY[x];
      const dirtDepth = 3 + Math.floor(fbm1D(x * 0.12, config.seedInt + 19, 2) * 4);
      const slateStart = Math.min(H - 6, sy + 16 + Math.floor(fbm1D(x * 0.08, config.seedInt + 53, 2) * 5));

      for (let y = 0; y < H; y++) {
        if (y < sy) {
          setTileInternal(x, y, TILES.AIR);
        } else if (y === sy) {
          setTileInternal(x, y, x <= kingZone.endX ? TILES.KING_FLOOR : TILES.GRASS);
        } else if (y >= H - 2) {
          setTileInternal(x, y, TILES.BEDROCK);
        } else if (y < sy + dirtDepth) {
          setTileInternal(x, y, TILES.DIRT);
        } else if (y < slateStart) {
          setTileInternal(x, y, TILES.STONE);
        } else {
          setTileInternal(x, y, TILES.DEEP_SLATE);
        }
      }
    }

    // 3. Naturalne zbiorniki wodne w nieckach (tylko gdy waterEnabled === true)
    if (config.waterEnabled) {
      const waterLevel = config.surfaceBaseY + 2;
      for (let x = kingZone.endX + 10; x < enemySpawnZone.startX - 4; x++) {
        const sy = surfaceY[x];
        if (sy > waterLevel) {
          for (let y = waterLevel; y < sy; y++) {
            setTileInternal(x, y, TILES.WATER);
          }
        }
      }
    }

    // 4. Jaskinie podziemne (gdy cavesEnabled === true) — z ominięciem strefy pod samym Tronem
    if (config.cavesEnabled) {
      const threshold = 0.68 - (preset.caveDensity - 1.0) * 0.08;
      for (let x = kingZone.endX + 2; x < W - 4; x++) {
        const minY = surfaceY[x] + 6;
        for (let y = minY; y < H - 4; y++) {
          const c = fbm2D(x * 0.085, y * 0.11, config.seedInt + 303, 3);
          if (c > threshold) {
            setTileInternal(x, y, TILES.AIR);
          }
        }
      }
    }

    // 5. Ukryte żyły rud pod ziemią (żelazo, srebro, złoto, rzadki minerał)
    const oreScale = preset.oreDensity * config.oreDensityMult;
    for (let x = 2; x < W - 2; x++) {
      const sy = surfaceY[x];
      for (let y = sy + 3; y < H - 3; y++) {
        const cur = tiles[idx(x, y)];
        if (cur !== TILES.STONE && cur !== TILES.DEEP_SLATE) continue;
        const depth = y - sy;

        const nIron = fbm2D(x * 0.16, y * 0.16, config.seedInt + 501, 2);
        if (nIron > (0.76 - 0.05 * oreScale)) {
          setTileInternal(x, y, TILES.ORE_IRON);
          continue;
        }
        if (depth >= 8) {
          const nSilver = fbm2D(x * 0.18, y * 0.18, config.seedInt + 613, 2);
          if (nSilver > (0.81 - 0.04 * oreScale)) {
            setTileInternal(x, y, TILES.ORE_SILVER);
            continue;
          }
        }
        if (config.specialOresEnabled && depth >= 14) {
          const nGold = fbm2D(x * 0.2, y * 0.2, config.seedInt + 727, 2);
          if (nGold > (0.84 - 0.035 * oreScale)) {
            setTileInternal(x, y, TILES.ORE_GOLD);
            continue;
          }
        }
        if (config.specialOresEnabled && cur === TILES.DEEP_SLATE && depth >= 20) {
          const nCry = fbm2D(x * 0.22, y * 0.22, config.seedInt + 859, 2);
          if (nCry > (0.87 - 0.03 * oreScale)) {
            setTileInternal(x, y, TILES.ORE_CRYSTAL);
          }
        }
      }
    }

    // 6. Drzewa na powierzchni (gdy forestsEnabled === true)
    if (config.forestsEnabled) {
      let cooldown = 0;
      for (let x = kingZone.endX + 4; x < enemySpawnZone.startX - 3; x++) {
        if (cooldown > 0) {
          cooldown--;
          continue;
        }
        const sy = surfaceY[x];
        if (tiles[idx(x, sy)] !== TILES.GRASS || tiles[idx(x, sy - 1)] !== TILES.AIR) continue;
        const chance = 0.22 * preset.treeDensity;
        if (rng.next() < chance) {
          const trunkH = rng.int(3, 5);
          for (let h = 1; h <= trunkH; h++) {
            setTileInternal(x, sy - h, TILES.TREE_TRUNK);
          }
          const topY = sy - trunkH;
          for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -2; dy <= 0; dy++) {
              if (Math.abs(dx) === 1 && dy === -2) continue;
              const tx = x + dx;
              const ty = topY + dy;
              if (inBounds(tx, ty) && tiles[idx(tx, ty)] === TILES.AIR) {
                setTileInternal(tx, ty, TILES.TREE_CROWN);
              }
            }
          }
          cooldown = rng.int(3, 6);
        }
      }
    }

    // 7. Inicjalizacja mgły odkrycia (blindness): powierzchnia i płytka warstwa widoczne, podziemia zakryte
    for (let x = 0; x < W; x++) {
      const sy = surfaceY[x];
      for (let y = 0; y < H; y++) {
        if (!config.undergroundBlindness || y <= sy + 1) {
          fog[idx(x, y)] = FOG.VISIBLE;
        } else {
          fog[idx(x, y)] = FOG.HIDDEN;
        }
      }
    }

    // Rejestr zmian terenu (delta) dla lekkiego zapisu .json
    const modifiedTiles = new Map();
    // Rejestr zleceń kopania (klucz "x,y" -> obiekt zlecenia)
    const digOrders = new Map();
    // Rejestr postawionych obiektów z gra-kolonia-obrona-katalog.js
    const structures = new Map(); // uid -> instancja
    const occupancy = new Map();  // "x,y" -> uid

    const world = {
      schemaVersion: SCHEMA_VERSION,
      config,
      preset,
      width: W,
      height: H,
      tileSize: TILE_SIZE,
      kingZone,
      enemySpawnZone,
      tiles,
      tileHp,
      fog,
      surfaceY,
      modifiedTiles,
      digOrders,
      structures,
      occupancy,
      inBounds,
      idx
    };

    // Podpięcie metod instancji
    world.getTile = (x, y) => (inBounds(x, y) ? tiles[idx(x, y)] : TILES.BEDROCK);
    world.getTileHp = (x, y) => (inBounds(x, y) ? tileHp[idx(x, y)] : 0);
    world.getFog = (x, y) => (inBounds(x, y) ? fog[idx(x, y)] : FOG.HIDDEN);
    world.isSolid = (x, y) => {
      if (!inBounds(x, y)) return true;
      const t = tiles[idx(x, y)];
      if (TILE_META[t] && TILE_META[t].solid) return true;
      const uid = occupancy.get(`${x},${y}`);
      if (uid) {
        const st = structures.get(uid);
        const cat = window.KoloniaObronaKatalog;
        const def = st && cat ? cat.getBlock(st.defId) : null;
        if (def && def.blocksMovement && !st.isOpen && !st.isUnderConstruction) return true;
      }
      return false;
    };

    world.setTile = (x, y, tileId, recordDelta = true) => {
      if (!inBounds(x, y)) return false;
      const i = idx(x, y);
      tiles[i] = tileId;
      tileHp[i] = TILE_META[tileId] ? TILE_META[tileId].hp : 0;
      if (recordDelta) {
        modifiedTiles.set(`${x},${y}`, tileId);
      }
      if (tileId === TILES.AIR || tileId === TILES.WATER) {
        revealAround(world, x, y, 3, FOG.VISIBLE);
      }
      return true;
    };

    return world;
  }

  // -------------------------------------------------------------------------
  // [05] PODZIEMNA MGŁA ODKRYCIA (BLINDNESS): ODŚWIEŻANIE I ODSŁANIANIE
  // -------------------------------------------------------------------------
  function revealAround(world, cx, cy, radius = 3, mode = FOG.VISIBLE) {
    if (!world || !world.config.undergroundBlindness) return 0;
    const r = Math.max(1, Math.round(radius));
    const r2 = r * r;
    let newlyDiscovered = 0;

    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (!world.inBounds(x, y)) continue;
        const i = world.idx(x, y);
        if (world.fog[i] === FOG.HIDDEN) {
          newlyDiscovered += 1;
        }
        if (mode > world.fog[i]) {
          world.fog[i] = mode;
        }
      }
    }
    return newlyDiscovered;
  }

  /**
   * Odświeża aktywne pole widzenia (VISIBLE vs EXPLORED):
   * - wcześniej odkryte kafelki pod ziemią spadają z VISIBLE do EXPLORED,
   * - aktywni górnicy, pochodnie i szyby kopalniane podświetlają okolicę na VISIBLE.
   */
  function refreshVisibility(world, units = []) {
    if (!world || !world.config.undergroundBlindness) return;
    const W = world.width;
    const H = world.height;

    for (let x = 0; x < W; x++) {
      const sy = world.surfaceY[x];
      for (let y = sy + 2; y < H; y++) {
        const i = world.idx(x, y);
        if (world.fog[i] === FOG.VISIBLE) {
          world.fog[i] = FOG.EXPLORED;
        }
      }
    }

    // Źródła światła z postawionych konstrukcji (pochodnie, szyby kopalniane, kuźnie)
    const cat = window.KoloniaObronaKatalog;
    world.structures.forEach((st) => {
      if (st.isUnderConstruction) return;
      const def = cat ? cat.getBlock(st.defId) : null;
      if (def && def.lighting && def.lighting.radius > 0) {
        revealAround(world, st.gridX, st.gridY, Math.ceil(def.lighting.radius), FOG.VISIBLE);
      }
    });

    // Aktywne jednostki pod ziemią (szczególnie górnicy i strażnicy podziemi)
    if (Array.isArray(units)) {
      units.forEach((u) => {
        if (!u || u.state === 'dead') return;
        const gx = Math.round(u.x);
        const gy = Math.round(u.y);
        const radius = u.role === 'miner' ? 5 : 3;
        revealAround(world, gx, gy, radius, FOG.VISIBLE);
      });
    }
  }

  // -------------------------------------------------------------------------
  // [06] KOPANIE, ZLECENIA PROSTOKĄTNE, WYDOBYCIE SUROWCÓW I ŚCINKA DRZEW
  // -------------------------------------------------------------------------
  function addDigOrderRect(world, x1, y1, x2, y2, isWaveActive = false) {
    if (isWaveActive) {
      return { ok: false, added: 0, reason: 'Zlecanie kopania jest zablokowane podczas fali.' };
    }
    const minX = Math.max(0, Math.min(Math.round(x1), Math.round(x2)));
    const maxX = Math.min(world.width - 1, Math.max(Math.round(x1), Math.round(x2)));
    const minY = Math.max(0, Math.min(Math.round(y1), Math.round(y2)));
    const maxY = Math.min(world.height - 1, Math.max(Math.round(y1), Math.round(y2)));

    let added = 0;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const t = world.getTile(x, y);
        const meta = TILE_META[t];
        if (!meta || !meta.diggable) continue;
        const key = `${x},${y}`;
        if (!world.digOrders.has(key)) {
          world.digOrders.set(key, { x, y, tileId: t, assignedUnitUid: null });
          added += 1;
        }
      }
    }
    return { ok: true, added };
  }

  function cancelDigOrderRect(world, x1, y1, x2, y2) {
    const minX = Math.min(Math.round(x1), Math.round(x2));
    const maxX = Math.max(Math.round(x1), Math.round(x2));
    const minY = Math.min(Math.round(y1), Math.round(y2));
    const maxY = Math.max(Math.round(y1), Math.round(y2));
    let removed = 0;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (world.digOrders.delete(`${x},${y}`)) removed += 1;
      }
    }
    return removed;
  }

  function damageTile(world, x, y, dmgAmount, revealRadius = 3) {
    if (!world.inBounds(x, y)) return { broken: false, yields: null, discovered: 0 };
    const i = world.idx(x, y);
    const t = world.tiles[i];
    const meta = TILE_META[t];
    if (!meta || !meta.diggable) return { broken: false, yields: null, discovered: 0 };

    const nextHp = Math.max(0, world.tileHp[i] - Math.max(1, Math.round(dmgAmount)));
    world.tileHp[i] = nextHp;

    if (nextHp <= 0) {
      world.digOrders.delete(`${x},${y}`);
      world.setTile(x, y, TILES.AIR, true);
      const discovered = revealAround(world, x, y, revealRadius, FOG.VISIBLE);
      return {
        broken: true,
        brokenTileId: t,
        yields: meta.yields ? Object.assign({}, meta.yields) : null,
        discovered
      };
    }

    return { broken: false, hpLeft: nextHp, yields: null, discovered: 0 };
  }

  // -------------------------------------------------------------------------
  // [07] SIATKA BUDOWLI, WALIDACJA STAWIANIA, OBRÓT I PODPORA FIZYCZNA
  // -------------------------------------------------------------------------
  function canPlaceStructure(world, blockDef, gridX, gridY, options = {}) {
    if (!world || !blockDef) return { ok: false, reason: 'Brak definicji obiektu.' };
    if (options.isWaveActive) {
      return { ok: false, reason: 'Budowanie jest zablokowane podczas aktywnej fali.' };
    }
    if (blockDef.requiresWater && !world.config.waterEnabled) {
      return { ok: false, reason: blockDef.waterDisabledWarning || 'Woda jest wyłączona w tym świecie.' };
    }

    const gx = Math.round(gridX);
    const gy = Math.round(gridY);
    const w = blockDef.widthTiles || 1;
    const h = blockDef.heightTiles || 1;

    // Nie wolno zabudowywać bezpośrednio punktu spawnu wrogów ani samego tronu Króla
    if (gx + w - 1 >= world.enemySpawnZone.startX) {
      return { ok: false, reason: 'Zbyt blisko strefy natarcia wrogów po prawej.' };
    }
    if (gx <= world.kingZone.throneX + 1 && gx + w - 1 >= world.kingZone.throneX - 1
      && gy <= world.kingZone.throneY && gy + h - 1 >= world.kingZone.throneY - 1) {
      return { ok: false, reason: 'Nie można zabudować samego Tronu Króla.' };
    }

    let hasSolidBelow = false;
    let hasAdjacentSupport = false;

    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const tx = gx + dx;
        const ty = gy - dy; // Y rośnie w dół, więc konstrukcja rośnie w górę od gy
        if (!world.inBounds(tx, ty)) return { ok: false, reason: 'Poza granicami mapy.' };
        if (world.occupancy.has(`${tx},${ty}`)) return { ok: false, reason: 'Miejsce jest już zajęte.' };

        const tileId = world.getTile(tx, ty);
        const mode = blockDef.placementMode;

        if (mode === 'excavated') {
          if (tileId !== TILES.AIR && tileId !== TILES.WATER) {
            return { ok: false, reason: 'Fosa wymaga wcześniej wykopanego rowu.' };
          }
        } else if (tileId !== TILES.AIR && tileId !== TILES.TREE_CROWN) {
          return { ok: false, reason: 'Teren musi być najpierw oczyszczony lub wykopany.' };
        }

        if (dy === 0 && world.isSolid(tx, ty + 1)) {
          hasSolidBelow = true;
        }
        if (world.isSolid(tx - 1, ty) || world.isSolid(tx + 1, ty) || world.isSolid(tx, ty + 1)) {
          hasAdjacentSupport = true;
        }
      }
    }

    if (blockDef.placementMode === 'surface' && !hasSolidBelow) {
      return { ok: false, reason: 'Ten budynek wymaga stałego podłoża pod spodem.' };
    }
    if (blockDef.placementMode === 'any_air' && !hasAdjacentSupport) {
      return { ok: false, reason: 'Klocek musi przylegać do gruntu lub sąsiedniej konstrukcji.' };
    }
    if (blockDef.placementMode === 'on_wall' && !hasSolidBelow) {
      return { ok: false, reason: 'Wymaga muru lub wieży pod spodem.' };
    }
    if (blockDef.placementMode === 'underground' && gy <= world.surfaceY[Math.max(0, Math.min(world.width - 1, gx))] + 1) {
      return { ok: false, reason: 'Ta konstrukcja jest przeznaczona pod ziemię.' };
    }

    return { ok: true };
  }

  function registerStructureOnGrid(world, inst, blockDef) {
    const w = blockDef.widthTiles || 1;
    const h = blockDef.heightTiles || 1;
    world.structures.set(inst.uid, inst);
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const tx = inst.gridX + dx;
        const ty = inst.gridY - dy;
        world.occupancy.set(`${tx},${ty}`, inst.uid);
        if (blockDef.isWaterTile) {
          world.setTile(tx, ty, TILES.WATER, true);
        }
      }
    }
    if (blockDef.lighting && blockDef.lighting.radius > 0) {
      revealAround(world, inst.gridX, inst.gridY, Math.ceil(blockDef.lighting.radius), FOG.VISIBLE);
    }
    return true;
  }

  function unregisterStructureFromGrid(world, uid) {
    const inst = world.structures.get(uid);
    if (!inst) return null;
    const cat = window.KoloniaObronaKatalog;
    const def = cat ? cat.getBlock(inst.defId) : null;
    const w = def ? def.widthTiles : 1;
    const h = def ? def.heightTiles : 1;

    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const key = `${inst.gridX + dx},${inst.gridY - dy}`;
        if (world.occupancy.get(key) === uid) {
          world.occupancy.delete(key);
        }
      }
    }
    world.structures.delete(uid);
    return inst;
  }

  function getStructureAt(world, gridX, gridY) {
    const uid = world.occupancy.get(`${Math.round(gridX)},${Math.round(gridY)}`);
    return uid ? (world.structures.get(uid) || null) : null;
  }

  // -------------------------------------------------------------------------
  // [08] ANALIZA TERENU DLA ADAPTACYJNEGO AI I KAMERY (WYSOKOŚCI, FOSY)
  // -------------------------------------------------------------------------
  function analyzeDefenseProfile(world) {
    const cat = window.KoloniaObronaKatalog;
    let maxWallHeight = 0;
    let totalWalls = 0;
    let heavyGates = 0;
    let waterMoatTiles = 0;
    let dryMoatTiles = 0;
    let rangedTowers = 0;
    let trapsCount = 0;

    const wallHeightsByX = new Map();

    world.structures.forEach((st) => {
      if (st.isUnderConstruction) return;
      const def = cat ? cat.getBlock(st.defId) : null;
      if (!def) return;

      if (def.material === 'wood' || def.material === 'stone' || def.material === 'reinforced') {
        if (def.blocksMovement) {
          totalWalls += 1;
          const h = (wallHeightsByX.get(st.gridX) || 0) + 1;
          wallHeightsByX.set(st.gridX, h);
          if (h > maxWallHeight) maxWallHeight = h;
        }
      } else if (def.material === 'gate') {
        heavyGates += 1;
      } else if (def.isWaterTile) {
        waterMoatTiles += 1;
      } else if (def.id === 'moat_dry') {
        dryMoatTiles += 1;
      } else if (def.material === 'tower') {
        rangedTowers += 1;
      }
      if (def.combat && def.combat.isTrap) {
        trapsCount += 1;
      }
    });

    return {
      maxWallHeight,
      totalWalls,
      heavyGates,
      waterMoatTiles,
      dryMoatTiles,
      rangedTowers,
      trapsCount
    };
  }

  // -------------------------------------------------------------------------
  // [09] SERIALIZACJA DELTA-ZMIAN ŚWIATA I MGŁY POD SAVE/LOAD (.JSON)
  // -------------------------------------------------------------------------
  function encodeFogRle(fogArray) {
    const out = [];
    if (!fogArray || !fogArray.length) return out;
    let cur = fogArray[0];
    let run = 1;
    for (let i = 1; i < fogArray.length; i++) {
      if (fogArray[i] === cur && run < 65535) {
        run += 1;
      } else {
        out.push([cur, run]);
        cur = fogArray[i];
        run = 1;
      }
    }
    out.push([cur, run]);
    return out;
  }

  function decodeFogRle(rle, targetArray) {
    if (!Array.isArray(rle) || !targetArray) return;
    let pos = 0;
    for (let i = 0; i < rle.length; i++) {
      const pair = rle[i];
      if (!Array.isArray(pair) || pair.length < 2) continue;
      const val = pair[0];
      const count = pair[1];
      for (let c = 0; c < count && pos < targetArray.length; c++) {
        targetArray[pos++] = val;
      }
    }
  }

  function serializeWorld(world) {
    const cat = window.KoloniaObronaKatalog;
    const deltas = [];
    world.modifiedTiles.forEach((tileId, key) => {
      const parts = key.split(',');
      deltas.push([Number(parts[0]), Number(parts[1]), tileId]);
    });

    const orders = [];
    world.digOrders.forEach((ord) => {
      orders.push([ord.x, ord.y]);
    });

    const structs = [];
    world.structures.forEach((st) => {
      structs.push(cat ? cat.serializeBlockInstance(st) : st);
    });

    return {
      v: SCHEMA_VERSION,
      config: Object.assign({}, world.config),
      deltas,
      digOrders: orders,
      fogRle: encodeFogRle(world.fog),
      structures: structs
    };
  }

  function deserializeWorld(raw) {
    if (!raw || typeof raw !== 'object' || !raw.config) {
      throw new Error(`[${NAMESPACE}] Nieprawidłowe dane zapisu świata.`);
    }
    const world = createWorld(raw.config);

    if (Array.isArray(raw.deltas)) {
      raw.deltas.forEach((d) => {
        if (Array.isArray(d) && d.length >= 3) {
          world.setTile(d[0], d[1], d[2], true);
        }
      });
    }

    if (Array.isArray(raw.fogRle)) {
      decodeFogRle(raw.fogRle, world.fog);
    }

    if (Array.isArray(raw.digOrders)) {
      raw.digOrders.forEach((o) => {
        if (Array.isArray(o) && o.length >= 2) {
          const t = world.getTile(o[0], o[1]);
          if (TILE_META[t] && TILE_META[t].diggable) {
            world.digOrders.set(`${o[0]},${o[1]}`, { x: o[0], y: o[1], tileId: t, assignedUnitUid: null });
          }
        }
      });
    }

    const cat = window.KoloniaObronaKatalog;
    if (cat && Array.isArray(raw.structures)) {
      raw.structures.forEach((sRaw) => {
        const inst = cat.deserializeBlockInstance(sRaw);
        const def = inst ? cat.getBlock(inst.defId) : null;
        if (inst && def) {
          registerStructureOnGrid(world, inst, def);
        }
      });
    }

    return world;
  }

  // -------------------------------------------------------------------------
  // [10] PUBLICZNE API MODUŁU window.KoloniaSwiat
  // -------------------------------------------------------------------------
  window[NAMESPACE] = Object.freeze({
    SCHEMA_VERSION,
    TILE_SIZE,
    TILES,
    TILE_META,
    FOG,
    TERRAIN_PRESETS,
    DEFAULT_WORLD_CONFIG,
    normalizeWorldConfig,
    validateWorldConfigWarnings,
    createPrng,
    createWorld,
    revealAround,
    refreshVisibility,
    addDigOrderRect,
    cancelDigOrderRect,
    damageTile,
    canPlaceStructure,
    registerStructureOnGrid,
    unregisterStructureFromGrid,
    getStructureAt,
    analyzeDefenseProfile,
    serializeWorld,
    deserializeWorld
  });
})();
