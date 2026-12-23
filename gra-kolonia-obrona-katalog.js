/* ==========================================================================
   # MODUŁ: gra-kolonia-obrona-katalog.js
   # ETAP: Etap 1 — Katalog danych (Waga 1 / Krytyczna)
   # ZAKRES: Kompletna biblioteka (rejestr data-driven) wszystkich bloków,
             fortyfikacji, murów, bram, wież, fos, pułapek, budynków
             finansowych, stanowisk zawodowych (pod role mieszkańców),
             kwater/łóżek oraz elementów ozdobnych i DLC (np. mina za Saper).
             Zawiera filtry pod Menu Budowania, parametry HP, obrotu,
             rozbiórki, kalkulator kosztów „Napraw wszystko”, fizykę
             wyrywania i opóźnionego dokowania (People Playground),
             generator ikon SVG oraz serializację instancji pod zapis .json.
   # ZALEŻNOŚCI: Brak twardych zależności (samodzielny rejestr data-driven;
                 konsumowany przez gra-kolonia-swiat.js, gra-kolonia-ekonomia.js,
                 gra-kolonia-obrona.js, gra-kolonia-fizyka-chwyt.js i UI).
   # SEKCJE:
     - [01] Stałe, główne filtry Menu Budowania, podfiltry ról i materiały
     - [02] Schemat, walidacja i normalizacja wpisów katalogu
     - [03] Katalog: Obrona (mury, blanki, bramy, wieże, fosy, pułapki)
     - [04] Katalog: Finanse i ekonomia (mennice, targowiska, skarbce)
     - [05] Katalog: Role, zawody i kwatery (Colony Survival: farmy, łóżka)
     - [06] Katalog: Ozdobne, oświetlenie (Lighting2D) i dodatki DLC
     - [07] Generator wektorowych ikon i bloków SVG (zero emoji)
     - [08] Fabryka instancji, ulepszenia, obrót, rozbiórka i „Napraw wszystko”
     - [09] Model widoku pod filtry Menu Budowania oraz serializacja Save/Load
     - [10] Rejestr globalny window.KoloniaObronaKatalog i publiczne API
   ========================================================================== */
(function () {
  'use strict';

  const NAMESPACE = 'KoloniaObronaKatalog';
  const SCHEMA_VERSION = 1;

  // -------------------------------------------------------------------------
  // [01] STAŁE, GŁÓWNE FILTRY MENU BUDOWANIA, PODFILTRY RÓL I MATERIAŁY
  // -------------------------------------------------------------------------
  const BUILD_FILTERS = Object.freeze({
    ALL:     'all',
    DEFENSE: 'defense', // Obrona (mury, bramy, wieże, fosy, kolce, pułapki)
    FINANCE: 'finance', // Finanse i ekonomia (mennice, targowiska, skarbce)
    ROLES:   'roles',   // Role i zawody (farmy, piekarnie, kopalnie, kwatery, koszary)
    DECOR:   'decor'    // Ozdobne (sztandary, pochodnie, posągi, DLC)
  });

  const FILTER_META = Object.freeze({
    all:     Object.freeze({ id: 'all',     label: 'Wszystko',        accent: '#cbd5e1', order: 0 }),
    defense: Object.freeze({ id: 'defense', label: 'Obrona',          accent: '#60a5fa', order: 1 }),
    finance: Object.freeze({ id: 'finance', label: 'Finanse',         accent: '#eab308', order: 2 }),
    roles:   Object.freeze({ id: 'roles',   label: 'Role i zawody',   accent: '#34d399', order: 3 }),
    decor:   Object.freeze({ id: 'decor',   label: 'Ozdobne',         accent: '#c084fc', order: 4 })
  });

  // Podfiltry w zakładce "Role i zawody" (dopasowane do ról z gra-kolonia-jednostki.js)
  const ROLE_SUBFILTERS = Object.freeze({
    ALL_ROLES:  Object.freeze({ id: 'all_roles',  label: 'Wszystkie role' }),
    HOUSING:    Object.freeze({ id: 'housing',    label: 'Łóżka i kwatery' }),
    FARMER:     Object.freeze({ id: 'farmer',     label: 'Rolnik' }),
    BAKER:      Object.freeze({ id: 'baker',      label: 'Piekarz i młyn' }),
    LUMBERJACK: Object.freeze({ id: 'lumberjack', label: 'Drwal' }),
    MINER:      Object.freeze({ id: 'miner',      label: 'Górnik' }),
    BUILDER:    Object.freeze({ id: 'builder',    label: 'Budowniczy' }),
    BLACKSMITH: Object.freeze({ id: 'blacksmith', label: 'Kowal' }),
    DEFENDER:   Object.freeze({ id: 'defender',   label: 'Obrońca i koszary' }),
    ENGINEER:   Object.freeze({ id: 'engineer',   label: 'Inżynier machin' }),
    MEDIC:      Object.freeze({ id: 'medic',      label: 'Medyk' })
  });

  const MATERIALS = Object.freeze({
    WOOD:       'wood',
    STONE:      'stone',
    REINFORCED: 'reinforced',
    GATE:       'gate',
    TOWER:      'tower',
    ECONOMIC:   'economic',
    TRAP:       'trap',
    WATER:      'water',
    DECOR:      'decor'
  });

  const PLACEMENT_MODES = Object.freeze({
    SURFACE:      'surface',      // Wymaga gruntu / podłoża pod spodem
    ANY_AIR:      'any_air',      // Można stawiać w powietrzu obok innego bloku (np. mury, blanki)
    UNDERGROUND:  'underground',  // Przeznaczone pod ziemię (np. szyby, podpory)
    EXCAVATED:    'excavated',    // Stawiane w wykopanym rowie (np. fosy)
    ON_WALL:      'on_wall'       // Montowane na szczycie muru/wieży (blanki, katapulty)
  });

  const ORIENTATIONS = Object.freeze({
    RIGHT: 0,   // Domyślny front zwrócony w prawo (ku nadciągającym wrogom)
    LEFT:  180, // Obrócony w lewo (np. schody, stanowiska na tyłach)
    UP:    270, // Skierowany w górę
    DOWN:  90   // Skierowany w dół (np. otwory wylewowe)
  });

  // -------------------------------------------------------------------------
  // [02] SCHEMAT, WALIDACJA I NORMALIZACJA WPISÓW KATALOGU
  // -------------------------------------------------------------------------
  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function normalizeCost(raw) {
    const c = raw && typeof raw === 'object' ? raw : {};
    return Object.freeze({
      crowns: Math.max(0, Math.round(Number(c.crowns) || 0)),
      wood:   Math.max(0, Math.round(Number(c.wood) || 0)),
      stone:  Math.max(0, Math.round(Number(c.stone) || 0)),
      ore:    Math.max(0, Math.round(Number(c.ore) || 0)),
      food:   Math.max(0, Math.round(Number(c.food) || 0))
    });
  }

  function normalizeBlockEntry(raw, fallbackFilter) {
    if (!raw || typeof raw !== 'object' || !raw.id || typeof raw.id !== 'string') {
      throw new Error(`[${NAMESPACE}] Nieprawidłowy wpis katalogu: wymagane pole tekstowe "id".`);
    }
    const id = raw.id.trim();
    if (!id) {
      throw new Error(`[${NAMESPACE}] Pole "id" obiektu nie może być puste.`);
    }

    const filter = FILTER_META[raw.filter] ? raw.filter : (fallbackFilter || BUILD_FILTERS.DEFENSE);
    const material = Object.values(MATERIALS).indexOf(raw.material) >= 0 ? raw.material : MATERIALS.WOOD;
    const baseReq = raw.unlockRequirement && typeof raw.unlockRequirement === 'object' ? raw.unlockRequirement : {};
    const baseDrag = raw.dragPhysics && typeof raw.dragPhysics === 'object' ? raw.dragPhysics : {};
    const baseVis = raw.visual && typeof raw.visual === 'object' ? raw.visual : {};
    const baseEco = raw.economy && typeof raw.economy === 'object' ? raw.economy : {};
    const baseCmb = raw.combat && typeof raw.combat === 'object' ? raw.combat : {};
    const baseLight = raw.lighting && typeof raw.lighting === 'object' ? raw.lighting : null;

    const widthTiles = clampNum(raw.widthTiles, 1, 6, 1);
    const heightTiles = clampNum(raw.heightTiles, 1, 6, 1);
    const maxHp = clampNum(raw.hp, 15, 10000, 140);

    return Object.freeze({
      id,
      name: String(raw.name || id),
      shortName: String(raw.shortName || raw.name || id),
      description: String(raw.description || 'Konstrukcja królewskiej kolonii.'),
      filter,
      roleSubfilter: raw.roleSubfilter || null,
      assignedRole: raw.assignedRole || null,
      material,
      placementMode: Object.values(PLACEMENT_MODES).indexOf(raw.placementMode) >= 0
        ? raw.placementMode
        : PLACEMENT_MODES.SURFACE,
      widthTiles,
      heightTiles,
      blocksMovement: raw.blocksMovement !== false,
      blocksProjectiles: Boolean(raw.blocksProjectiles),
      allowsFriendlyPass: Boolean(raw.allowsFriendlyPass),
      isClimbable: Boolean(raw.isClimbable),
      isWaterTile: Boolean(raw.isWaterTile),
      requiresWater: Boolean(raw.requiresWater),
      waterDisabledWarning: raw.requiresWater
        ? String(raw.waterDisabledWarning || 'Wymaga włączonej wody w generatorze świata.')
        : null,
      rotatable: Boolean(raw.rotatable),
      allowedOrientations: Object.freeze(
        Array.isArray(raw.allowedOrientations) && raw.allowedOrientations.length
          ? raw.allowedOrientations.slice()
          : (raw.rotatable ? [ORIENTATIONS.RIGHT, ORIENTATIONS.LEFT] : [ORIENTATIONS.RIGHT])
      ),
      buildTimeSec: clampNum(raw.buildTimeSec, 0.5, 120, 4.5),
      cost: normalizeCost(raw.cost),
      salvageRatio: clampNum(raw.salvageRatio, 0, 1.0, 0.65),
      repairCostMult: clampNum(raw.repairCostMult, 0.1, 1.2, 0.55),
      stats: Object.freeze({
        maxHp,
        armor: clampNum(raw.armor, 0, 120, 4),
        maxLevel: clampNum(raw.maxLevel, 1, 5, 3),
        hpPerLevel: clampNum(raw.hpPerLevel, 0, 1.0, 0.35),
        upgradeCostMult: clampNum(raw.upgradeCostMult, 0.5, 3.0, 1.25),
        elevationBonus: clampNum(raw.elevationBonus, 0, 4, 0)
      }),
      economy: Object.freeze({
        crownsPerMin: clampNum(baseEco.crownsPerMin, 0, 500, 0),
        foodPerMin: clampNum(baseEco.foodPerMin, 0, 200, 0),
        woodPerMin: clampNum(baseEco.woodPerMin, 0, 200, 0),
        stonePerMin: clampNum(baseEco.stonePerMin, 0, 200, 0),
        orePerMin: clampNum(baseEco.orePerMin, 0, 100, 0),
        bedCapacity: Math.max(0, Math.round(Number(baseEco.bedCapacity) || 0)),
        workerSlots: Math.max(0, Math.round(Number(baseEco.workerSlots) || 0)),
        storageBonus: Math.max(0, Math.round(Number(baseEco.storageBonus) || 0)),
        moraleAura: clampNum(baseEco.moraleAura, 0, 0.3, 0),
        waveDelayDiscount: clampNum(baseEco.waveDelayDiscount, 0, 0.4, 0),
        needsWorker: baseEco.needsWorker !== undefined ? Boolean(baseEco.needsWorker) : (Number(baseEco.workerSlots) > 0),
        growthCycleSec: clampNum(baseEco.growthCycleSec, 0, 300, 0)
      }),
      combat: Object.freeze({
        isTrap: Boolean(baseCmb.isTrap || material === MATERIALS.TRAP),
        autoFire: Boolean(baseCmb.autoFire),
        damage: clampNum(baseCmb.damage, 0, 1000, 0),
        attackCooldownSec: clampNum(baseCmb.attackCooldownSec, 0.1, 20, 1.5),
        range: clampNum(baseCmb.range, 0, 18, 0),
        splashRadius: clampNum(baseCmb.splashRadius, 0, 6, 0),
        armorPierce: clampNum(baseCmb.armorPierce, 0, 1.0, 0),
        slowMult: clampNum(baseCmb.slowMult, 0.2, 1.0, 1.0),
        slowSec: clampNum(baseCmb.slowSec, 0, 15, 0),
        burnDps: clampNum(baseCmb.burnDps, 0, 100, 0),
        burnSec: clampNum(baseCmb.burnSec, 0, 15, 0),
        singleUse: Boolean(baseCmb.singleUse),
        projectileType: baseCmb.projectileType || null,
        garrisonSlots: Math.max(0, Math.round(Number(baseCmb.garrisonSlots) || 0))
      }),
      unlockRequirement: Object.freeze({
        wave: Math.max(0, Math.round(Number(baseReq.wave) || 0)),
        totalCrowns: Math.max(0, Math.round(Number(baseReq.totalCrowns) || 0)),
        playTimeSec: Math.max(0, Math.round(Number(baseReq.playTimeSec) || 0)),
        dlcKey: baseReq.dlcKey ? String(baseReq.dlcKey) : null
      }),
      dragPhysics: Object.freeze({
        grabbable: baseDrag.grabbable !== false,
        tearOutForce: clampNum(baseDrag.tearOutForce, 0.2, 5.0, 1.0),
        mass: clampNum(baseDrag.mass, 0.4, 8.0, widthTiles * heightTiles * 0.9),
        damping: clampNum(baseDrag.damping, 0.7, 0.99, 0.9),
        bounce: clampNum(baseDrag.bounce, 0, 0.6, 0.18),
        snapDelaySec: clampNum(baseDrag.snapDelaySec, 0.2, 2.5, 0.55),
        snapToNearestGrid: baseDrag.snapToNearestGrid !== false
      }),
      lighting: baseLight ? Object.freeze({
        radius: clampNum(baseLight.radius, 1, 14, 4.5),
        color: String(baseLight.color || '#fbbf24'),
        intensity: clampNum(baseLight.intensity, 0.1, 1.5, 0.85),
        flicker: Boolean(baseLight.flicker)
      }) : null,
      visual: Object.freeze({
        svgKey: String(baseVis.svgKey || id),
        primary: String(baseVis.primary || '#94a3b8'),
        secondary: String(baseVis.secondary || '#334155'),
        accent: String(baseVis.accent || '#fbbf24'),
        badge: String(baseVis.badge || (FILTER_META[filter] ? FILTER_META[filter].label.toUpperCase() : 'BLOK'))
      })
    });
  }

  // -------------------------------------------------------------------------
  // [03] KATALOG: OBRONA (MURY, BLANKI, BRAMY, WIEŻE, FOSY, PUŁAPKI)
  // -------------------------------------------------------------------------
  const INITIAL_DEFENSE_BLOCKS = [
    {
      id: 'wall_wood',
      name: 'Palisada Drewniana',
      shortName: 'Palisada',
      description: 'Podstawowy mur startowy. Szybki w budowie, dobry na pierwsze fale, lecz podatny na niszczycieli murów.',
      filter: BUILD_FILTERS.DEFENSE,
      material: MATERIALS.WOOD,
      placementMode: PLACEMENT_MODES.ANY_AIR,
      blocksMovement: true,
      blocksProjectiles: true,
      buildTimeSec: 2.5,
      cost: { wood: 8 },
      hp: 150,
      armor: 4,
      visual: { svgKey: 'wall_wood', primary: '#92400e', secondary: '#451a03', accent: '#d97706', badge: 'MUR T1' }
    },
    {
      id: 'wall_stone',
      name: 'Mur Kamienny',
      shortName: 'Mur Kam.',
      description: 'Solidna ściana z ciosanego kamienia. Skutecznie hamuje piechotę i zmusza wrogów do użycia drabin lub podkopów.',
      filter: BUILD_FILTERS.DEFENSE,
      material: MATERIALS.STONE,
      placementMode: PLACEMENT_MODES.ANY_AIR,
      blocksMovement: true,
      blocksProjectiles: true,
      buildTimeSec: 4.5,
      cost: { stone: 10, wood: 2 },
      hp: 340,
      armor: 14,
      unlockRequirement: { wave: 1, totalCrowns: 60 },
      dragPhysics: { mass: 1.6, tearOutForce: 1.4 },
      visual: { svgKey: 'wall_stone', primary: '#64748b', secondary: '#334155', accent: '#cbd5e1', badge: 'MUR T2' }
    },
    {
      id: 'wall_reinforced',
      name: 'Mur Zbrojony Rudą',
      shortName: 'Mur Zbroj.',
      description: 'Najwytrzymalszy blok fortyfikacyjny wzmocniony żelaznymi klamrami. Świetny na fundamenty przeciw podkopywaczom.',
      filter: BUILD_FILTERS.DEFENSE,
      material: MATERIALS.REINFORCED,
      placementMode: PLACEMENT_MODES.ANY_AIR,
      blocksMovement: true,
      blocksProjectiles: true,
      buildTimeSec: 7.5,
      cost: { stone: 14, ore: 6, crowns: 20 },
      hp: 680,
      armor: 28,
      unlockRequirement: { wave: 4, totalCrowns: 520 },
      dragPhysics: { mass: 2.4, tearOutForce: 2.0 },
      visual: { svgKey: 'wall_reinforced', primary: '#475569', secondary: '#0f172a', accent: '#38bdf8', badge: 'MUR T3' }
    },
    {
      id: 'wall_battlement',
      name: 'Blanki Strzelnicze',
      shortName: 'Blanki',
      description: 'Zwieńczenie muru. Zapewnia osłonę obrońcom na szczycie i zwiększa zasięg łuczników oraz kuszników.',
      filter: BUILD_FILTERS.DEFENSE,
      material: MATERIALS.STONE,
      placementMode: PLACEMENT_MODES.ON_WALL,
      blocksMovement: false,
      allowsFriendlyPass: true,
      rotatable: true,
      buildTimeSec: 3.0,
      cost: { stone: 6, wood: 4 },
      hp: 190,
      armor: 12,
      elevationBonus: 1.5,
      unlockRequirement: { wave: 1, totalCrowns: 80 },
      visual: { svgKey: 'battlement', primary: '#94a3b8', secondary: '#475569', accent: '#e2e8f0', badge: 'BLANKI' }
    },
    {
      id: 'gate_wood',
      name: 'Brama Drewniana',
      shortName: 'Brama T1',
      description: 'Przepuszcza własnych mieszkańców i obrońców na wypady, ale blokuje wrogów. Można ją obracać i ręcznie otwierać.',
      filter: BUILD_FILTERS.DEFENSE,
      material: MATERIALS.GATE,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 1,
      heightTiles: 2,
      blocksMovement: true,
      allowsFriendlyPass: true,
      rotatable: true,
      buildTimeSec: 4.0,
      cost: { wood: 16, crowns: 10 },
      hp: 260,
      armor: 8,
      visual: { svgKey: 'gate_wood', primary: '#b45309', secondary: '#451a03', accent: '#fbbf24', badge: 'BRAMA' }
    },
    {
      id: 'gate_heavy',
      name: 'Ciężka Brama Żelazna',
      shortName: 'Brama T2',
      description: 'Kratownica wzmacniana rudą. Wytrzymuje napór taranów i daje czas obrońcom na zatkanie frontu.',
      filter: BUILD_FILTERS.DEFENSE,
      material: MATERIALS.GATE,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 1,
      heightTiles: 2,
      blocksMovement: true,
      allowsFriendlyPass: true,
      rotatable: true,
      buildTimeSec: 7.0,
      cost: { stone: 14, ore: 10, crowns: 45 },
      hp: 620,
      armor: 26,
      unlockRequirement: { wave: 3, totalCrowns: 360 },
      dragPhysics: { mass: 2.2, tearOutForce: 1.8 },
      visual: { svgKey: 'gate_heavy', primary: '#334155', secondary: '#0f172a', accent: '#94a3b8', badge: 'BRAMA T2' }
    },
    {
      id: 'stairs_scaffold',
      name: 'Schody i Pomost',
      shortName: 'Schody',
      description: 'Umożliwiają własnym robotnikom i łucznikom szybkie wchodzenie na wysokie mury i blanki. Obracalne lewo/prawo.',
      filter: BUILD_FILTERS.DEFENSE,
      material: MATERIALS.WOOD,
      placementMode: PLACEMENT_MODES.ANY_AIR,
      blocksMovement: false,
      allowsFriendlyPass: true,
      isClimbable: true,
      rotatable: true,
      buildTimeSec: 2.0,
      cost: { wood: 6 },
      hp: 95,
      armor: 2,
      visual: { svgKey: 'stairs', primary: '#a16207', secondary: '#422006', accent: '#fde68a', badge: 'DOSTĘP' }
    },
    {
      id: 'tower_archer',
      name: 'Wieża Łucznicza',
      shortName: 'Wieża Łuk.',
      description: 'Podwyższone stanowisko strzelnicze (2 miejsca załogi). Zapewnia daleki ostrzał i premię wysokości.',
      filter: BUILD_FILTERS.DEFENSE,
      material: MATERIALS.TOWER,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 2,
      heightTiles: 3,
      blocksMovement: false,
      allowsFriendlyPass: true,
      rotatable: true,
      buildTimeSec: 8.5,
      cost: { wood: 24, stone: 16, crowns: 45 },
      hp: 420,
      armor: 14,
      elevationBonus: 2.5,
      combat: {
        autoFire: true,
        damage: 16,
        attackCooldownSec: 1.35,
        range: 9.0,
        projectileType: 'arrow',
        garrisonSlots: 2
      },
      unlockRequirement: { wave: 1, totalCrowns: 120 },
      visual: { svgKey: 'tower_archer', primary: '#64748b', secondary: '#1e293b', accent: '#2dd4bf', badge: 'WIEŻA T1' }
    },
    {
      id: 'tower_ballista',
      name: 'Wieża Balistyczna',
      shortName: 'Balista',
      description: 'Ciężka artyleria przebijająca pancerze taranów, pawężnic i dowódców fal.',
      filter: BUILD_FILTERS.DEFENSE,
      material: MATERIALS.TOWER,
      placementMode: PLACEMENT_MODES.ON_WALL,
      widthTiles: 2,
      heightTiles: 2,
      blocksMovement: false,
      allowsFriendlyPass: true,
      rotatable: true,
      buildTimeSec: 12.0,
      cost: { wood: 32, stone: 24, ore: 14, crowns: 115 },
      hp: 480,
      armor: 18,
      elevationBonus: 2.0,
      combat: {
        autoFire: true,
        damage: 72,
        attackCooldownSec: 2.6,
        range: 12.0,
        armorPierce: 0.65,
        projectileType: 'ballista_bolt',
        garrisonSlots: 1
      },
      unlockRequirement: { wave: 4, totalCrowns: 650 },
      visual: { svgKey: 'tower_ballista', primary: '#475569', secondary: '#0f172a', accent: '#c084fc', badge: 'ARTYLERIA' }
    },
    {
      id: 'moat_dry',
      name: 'Fosa Sucha z Kolcami',
      shortName: 'Fosa Sucha',
      description: 'Wykopany rów z zaostrzonymi palami. Spowalnia piechotę i rani każdego, kto wpadnie bez kładki.',
      filter: BUILD_FILTERS.DEFENSE,
      material: MATERIALS.TRAP,
      placementMode: PLACEMENT_MODES.EXCAVATED,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 3.5,
      cost: { wood: 10, stone: 4 },
      hp: 160,
      armor: 6,
      combat: {
        isTrap: true,
        damage: 14,
        attackCooldownSec: 1.0,
        slowMult: 0.55,
        slowSec: 1.8
      },
      visual: { svgKey: 'moat_dry', primary: '#78716c', secondary: '#292524', accent: '#fb923c', badge: 'FOSA' }
    },
    {
      id: 'moat_water',
      name: 'Fosa Wodna',
      shortName: 'Fosa Wodna',
      description: 'Głęboka fosa napełniona wodą. Mocno spowalnia tarany i ciężką piechotę, zmuszając wroga do użycia pływaków.',
      filter: BUILD_FILTERS.DEFENSE,
      material: MATERIALS.WATER,
      placementMode: PLACEMENT_MODES.EXCAVATED,
      blocksMovement: false,
      allowsFriendlyPass: true,
      isWaterTile: true,
      requiresWater: true,
      waterDisabledWarning: 'Wyłączyłeś wodę w generatorze świata — nie można napełniać fos wodnych.',
      buildTimeSec: 4.0,
      cost: { stone: 8, crowns: 12 },
      hp: 240,
      armor: 10,
      combat: {
        isTrap: true,
        damage: 4,
        attackCooldownSec: 1.2,
        slowMult: 0.38,
        slowSec: 2.4
      },
      unlockRequirement: { wave: 1, totalCrowns: 90 },
      dragPhysics: { grabbable: false },
      visual: { svgKey: 'moat_water', primary: '#0284c7', secondary: '#0c4a6e', accent: '#7dd3fc', badge: 'WODA' }
    },
    {
      id: 'trap_tar_pit',
      name: 'Kocioł ze Smołą',
      shortName: 'Smoła',
      description: 'Rozlewa płonącą smołę przed murem, spowalniając szturmowców i podpalając drewniane drabiny oraz tarany.',
      filter: BUILD_FILTERS.DEFENSE,
      material: MATERIALS.TRAP,
      placementMode: PLACEMENT_MODES.SURFACE,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 5.0,
      cost: { stone: 8, ore: 4, crowns: 35 },
      hp: 150,
      armor: 8,
      combat: {
        isTrap: true,
        damage: 12,
        attackCooldownSec: 1.4,
        slowMult: 0.45,
        slowSec: 3.0,
        burnDps: 11,
        burnSec: 4.5
      },
      unlockRequirement: { wave: 3, totalCrowns: 340 },
      visual: { svgKey: 'tar_pit', primary: '#18181b', secondary: '#09090b', accent: '#f97316', badge: 'OGIEŃ' }
    },
    {
      id: 'trap_mine_saper',
      name: 'Mina Lądowa (DLC: Saper)',
      shortName: 'Mina DLC',
      description: 'Opcjonalna pułapka odblokowywana za wysoki wynik w Saperze. Jednorazowa eksplozja obszarowa rozbijająca grupy najeźdźców.',
      filter: BUILD_FILTERS.DEFENSE,
      material: MATERIALS.TRAP,
      placementMode: PLACEMENT_MODES.SURFACE,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 2.5,
      cost: { crowns: 40, ore: 4 },
      hp: 60,
      armor: 2,
      combat: {
        isTrap: true,
        damage: 165,
        splashRadius: 2.6,
        armorPierce: 0.5,
        singleUse: true
      },
      unlockRequirement: { wave: 1, dlcKey: 'game_saper_master' },
      dragPhysics: { mass: 0.7, tearOutForce: 0.6 },
      visual: { svgKey: 'mine_saper', primary: '#dc2626', secondary: '#18181b', accent: '#fbbf24', badge: 'DLC SAPER' }
    }
  ];

  // -------------------------------------------------------------------------
  // [04] KATALOG: FINANSE I EKONOMIA (MENNICE, TARGOWISKA, SKARBCE)
  // -------------------------------------------------------------------------
  const INITIAL_FINANCE_BLOCKS = [
    {
      id: 'market_stall',
      name: 'Kram Targowy',
      shortName: 'Targ',
      description: 'Pierwszy generator Koron. Generuje stały dochód w czasie rzeczywistym, szybszy z przypisanym Skarbnikiem.',
      filter: BUILD_FILTERS.FINANCE,
      roleSubfilter: 'all_roles',
      assignedRole: 'treasurer',
      material: MATERIALS.ECONOMIC,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 2,
      heightTiles: 2,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 5.5,
      cost: { wood: 18, crowns: 20 },
      hp: 140,
      armor: 4,
      economy: {
        crownsPerMin: 24,
        workerSlots: 1,
        needsWorker: false
      },
      visual: { svgKey: 'market', primary: '#ca8a04', secondary: '#422006', accent: '#fde047', badge: 'KORONY T1' }
    },
    {
      id: 'mint_basic',
      name: 'Mennica Kolonii',
      shortName: 'Mennica',
      description: 'Bije srebrne i złote Korony z wydobytych rud. Główne źródło finansowania ulepszeń oraz najemników.',
      filter: BUILD_FILTERS.FINANCE,
      roleSubfilter: 'all_roles',
      assignedRole: 'treasurer',
      material: MATERIALS.ECONOMIC,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 2,
      heightTiles: 2,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 9.0,
      cost: { stone: 22, wood: 14, ore: 6, crowns: 65 },
      hp: 260,
      armor: 12,
      economy: {
        crownsPerMin: 58,
        workerSlots: 1,
        needsWorker: true
      },
      unlockRequirement: { wave: 1, totalCrowns: 140 },
      lighting: { radius: 4.0, color: '#facc15', intensity: 0.7, flicker: true },
      visual: { svgKey: 'mint', primary: '#eab308', secondary: '#334155', accent: '#fef08a', badge: 'KORONY T2' }
    },
    {
      id: 'mint_royal',
      name: 'Królewska Mennica Skarbowa',
      shortName: 'Mennica T3',
      description: 'Zaawansowany generator waluty. Obniża koszt opóźniania fal i zasila skarbiec nawet podczas ciężkich oblężeń.',
      filter: BUILD_FILTERS.FINANCE,
      roleSubfilter: 'all_roles',
      assignedRole: 'treasurer',
      material: MATERIALS.ECONOMIC,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 3,
      heightTiles: 2,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 14.0,
      cost: { stone: 42, ore: 18, crowns: 190 },
      hp: 420,
      armor: 20,
      economy: {
        crownsPerMin: 135,
        workerSlots: 2,
        needsWorker: true,
        waveDelayDiscount: 0.12
      },
      unlockRequirement: { wave: 4, totalCrowns: 750 },
      lighting: { radius: 5.5, color: '#fbbf24', intensity: 0.9, flicker: true },
      visual: { svgKey: 'mint_royal', primary: '#f59e0b', secondary: '#1e293b', accent: '#fef9c3', badge: 'KORONY T3' }
    },
    {
      id: 'treasury_vault',
      name: 'Skarbiec Królewski',
      shortName: 'Skarbiec',
      description: 'Zwiększa pojemność magazynów surowców, daje pasywne odsetki i wzmacnia morale całej kolonii.',
      filter: BUILD_FILTERS.FINANCE,
      material: MATERIALS.REINFORCED,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 2,
      heightTiles: 2,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 11.0,
      cost: { stone: 36, ore: 14, crowns: 140 },
      hp: 580,
      armor: 26,
      economy: {
        crownsPerMin: 35,
        storageBonus: 250,
        moraleAura: 0.08
      },
      unlockRequirement: { wave: 3, totalCrowns: 480 },
      visual: { svgKey: 'vault', primary: '#64748b', secondary: '#0f172a', accent: '#facc15', badge: 'SKARBIEC' }
    }
  ];

  // -------------------------------------------------------------------------
  // [05] KATALOG: ROLE, ZAWODY I KWATERY (COLONY SURVIVAL: FARMY, ŁÓŻKA)
  // -------------------------------------------------------------------------
  const INITIAL_ROLE_BLOCKS = [
    {
      id: 'cottage_beds',
      name: 'Chata Mieszkalna (2 łóżka)',
      shortName: 'Chata (2)',
      description: 'Zapewnia 2 łóżka dla osadników. Wolne łóżka i nadwyżka jedzenia umożliwiają przyrost naturalny populacji.',
      filter: BUILD_FILTERS.ROLES,
      roleSubfilter: 'housing',
      material: MATERIALS.WOOD,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 2,
      heightTiles: 2,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 5.0,
      cost: { wood: 16, stone: 4 },
      hp: 160,
      armor: 4,
      economy: { bedCapacity: 2, moraleAura: 0.03 },
      lighting: { radius: 3.5, color: '#fdba74', intensity: 0.6, flicker: true },
      visual: { svgKey: 'cottage', primary: '#b45309', secondary: '#451a03', accent: '#fde68a', badge: '2 ŁÓŻKA' }
    },
    {
      id: 'barracks',
      name: 'Koszary i Kwatery (4 łóżka)',
      shortName: 'Koszary (4)',
      description: '4 łóżka dla żołnierzy oraz stanowisko szkolenia piechoty i awansów rangi wojskowej.',
      filter: BUILD_FILTERS.ROLES,
      roleSubfilter: 'defender',
      assignedRole: 'defender',
      material: MATERIALS.STONE,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 3,
      heightTiles: 2,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 9.5,
      cost: { wood: 24, stone: 24, crowns: 45 },
      hp: 360,
      armor: 14,
      economy: { bedCapacity: 4, moraleAura: 0.05 },
      unlockRequirement: { wave: 1, totalCrowns: 100 },
      visual: { svgKey: 'barracks', primary: '#475569', secondary: '#1e293b', accent: '#60a5fa', badge: '4 ŁÓŻKA' }
    },
    {
      id: 'farm_wheat',
      name: 'Pole Zboża (Rolnik)',
      shortName: 'Farma',
      description: 'Stanowisko pracy Rolnika. Zboże rośnie w czasie rzeczywistym; woda przyspiesza wzrost plonów.',
      filter: BUILD_FILTERS.ROLES,
      roleSubfilter: 'farmer',
      assignedRole: 'farmer',
      material: MATERIALS.ECONOMIC,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 3,
      heightTiles: 1,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 3.5,
      cost: { wood: 10, crowns: 8 },
      hp: 90,
      armor: 1,
      economy: {
        foodPerMin: 18,
        workerSlots: 1,
        needsWorker: true,
        growthCycleSec: 28
      },
      visual: { svgKey: 'farm_wheat', primary: '#65a30d', secondary: '#365314', accent: '#fde047', badge: 'ROLNIK' }
    },
    {
      id: 'bakery_oven',
      name: 'Piekarnia (Piekarz)',
      shortName: 'Piekarnia',
      description: 'Stanowisko Piekarza. Wypieka chleb zwiększający zapasy żywności i tempo przyrostu ludności kolonii.',
      filter: BUILD_FILTERS.ROLES,
      roleSubfilter: 'baker',
      assignedRole: 'baker',
      material: MATERIALS.STONE,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 2,
      heightTiles: 2,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 7.0,
      cost: { stone: 18, wood: 12, crowns: 35 },
      hp: 210,
      armor: 8,
      economy: {
        foodPerMin: 36,
        workerSlots: 1,
        needsWorker: true,
        moraleAura: 0.06
      },
      unlockRequirement: { wave: 1, totalCrowns: 95 },
      lighting: { radius: 4.0, color: '#fb923c', intensity: 0.75, flicker: true },
      visual: { svgKey: 'bakery', primary: '#a16207', secondary: '#451a03', accent: '#a3e635', badge: 'PIEKARZ' }
    },
    {
      id: 'watermill',
      name: 'Młyn Wodny',
      shortName: 'Młyn Wod.',
      description: 'Wysokowydajny młyn napędzany wodą. Znacznie wzmacnia produkcję żywności bez zużycia rudy.',
      filter: BUILD_FILTERS.ROLES,
      roleSubfilter: 'baker',
      assignedRole: 'baker',
      material: MATERIALS.WOOD,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 2,
      heightTiles: 2,
      blocksMovement: false,
      allowsFriendlyPass: true,
      requiresWater: true,
      waterDisabledWarning: 'Wyłączyłeś wodę w generatorze świata — młyn wodny nie może działać.',
      buildTimeSec: 8.5,
      cost: { wood: 26, stone: 14, crowns: 55 },
      hp: 240,
      armor: 8,
      economy: {
        foodPerMin: 52,
        workerSlots: 1,
        needsWorker: true
      },
      unlockRequirement: { wave: 2, totalCrowns: 220 },
      visual: { svgKey: 'watermill', primary: '#0ea5e9', secondary: '#451a03', accent: '#bae6fd', badge: 'MŁYN' }
    },
    {
      id: 'sawmill',
      name: 'Tartak (Drwal)',
      shortName: 'Tartak',
      description: 'Stanowisko Drwala. Zapewnia stały dopływ drewna pod palisady, chaty, bramy i strzały.',
      filter: BUILD_FILTERS.ROLES,
      roleSubfilter: 'lumberjack',
      assignedRole: 'lumberjack',
      material: MATERIALS.WOOD,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 2,
      heightTiles: 2,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 5.5,
      cost: { wood: 14, stone: 6, crowns: 15 },
      hp: 170,
      armor: 5,
      economy: {
        woodPerMin: 28,
        workerSlots: 1,
        needsWorker: true
      },
      visual: { svgKey: 'sawmill', primary: '#15803d', secondary: '#422006', accent: '#4ade80', badge: 'DRWAL' }
    },
    {
      id: 'mine_shaft',
      name: 'Szyb Kopalniany (Górnik)',
      shortName: 'Kopalnia',
      description: 'Stanowisko Górnika pod ziemią. Wydobywa kamień oraz odkryte żyły rud i poszerza promień rozpraszania mgły.',
      filter: BUILD_FILTERS.ROLES,
      roleSubfilter: 'miner',
      assignedRole: 'miner',
      material: MATERIALS.WOOD,
      placementMode: PLACEMENT_MODES.UNDERGROUND,
      widthTiles: 2,
      heightTiles: 2,
      blocksMovement: false,
      allowsFriendlyPass: true,
      isClimbable: true,
      buildTimeSec: 6.5,
      cost: { wood: 18, crowns: 20 },
      hp: 220,
      armor: 10,
      economy: {
        stonePerMin: 24,
        orePerMin: 10,
        workerSlots: 1,
        needsWorker: true
      },
      lighting: { radius: 4.5, color: '#fde68a', intensity: 0.75, flicker: true },
      visual: { svgKey: 'mine_shaft', primary: '#64748b', secondary: '#1e293b', accent: '#94a3b8', badge: 'GÓRNIK' }
    },
    {
      id: 'workbench_builder',
      name: 'Warsztat Cieśli (Budowniczy)',
      shortName: 'Warsztat',
      description: 'Baza dla Budowniczych. Przyspiesza realizację zleceń budowy oraz obniża koszt operacji „Napraw wszystko”.',
      filter: BUILD_FILTERS.ROLES,
      roleSubfilter: 'builder',
      assignedRole: 'builder',
      material: MATERIALS.WOOD,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 2,
      heightTiles: 2,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 5.5,
      cost: { wood: 16, stone: 8, crowns: 20 },
      hp: 180,
      armor: 6,
      economy: {
        workerSlots: 1,
        needsWorker: true,
        storageBonus: 80
      },
      visual: { svgKey: 'workbench', primary: '#d97706', secondary: '#451a03', accent: '#fbbf24', badge: 'BUDOWA' }
    },
    {
      id: 'smithy',
      name: 'Kuźnia Zbrojmistrza (Kowal)',
      shortName: 'Kuźnia',
      description: 'Stanowisko Kowala. Odblokowuje awanse ciężkiej piechoty, kuszników oraz wzmacnia pancerz obrońców.',
      filter: BUILD_FILTERS.ROLES,
      roleSubfilter: 'blacksmith',
      assignedRole: 'blacksmith',
      material: MATERIALS.STONE,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 2,
      heightTiles: 2,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 8.5,
      cost: { stone: 24, wood: 14, ore: 8, crowns: 60 },
      hp: 300,
      armor: 14,
      economy: {
        orePerMin: 6,
        workerSlots: 1,
        needsWorker: true
      },
      unlockRequirement: { wave: 2, totalCrowns: 220 },
      lighting: { radius: 4.5, color: '#f97316', intensity: 0.85, flicker: true },
      visual: { svgKey: 'smithy', primary: '#ea580c', secondary: '#1c1917', accent: '#fdba74', badge: 'KOWAL' }
    },
    {
      id: 'siege_workshop',
      name: 'Warsztat Machin (Inżynier)',
      shortName: 'Machiny',
      description: 'Stanowisko Inżyniera Machin. Odblokowuje wieże balistyczne i automatyczną naprawę ciężkich fortyfikacji.',
      filter: BUILD_FILTERS.ROLES,
      roleSubfilter: 'engineer',
      assignedRole: 'engineer',
      material: MATERIALS.STONE,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 3,
      heightTiles: 2,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 11.0,
      cost: { wood: 30, stone: 26, ore: 12, crowns: 110 },
      hp: 340,
      armor: 16,
      economy: {
        workerSlots: 1,
        needsWorker: true
      },
      unlockRequirement: { wave: 4, totalCrowns: 700 },
      visual: { svgKey: 'siege_workshop', primary: '#7e22ce', secondary: '#1e1b4b', accent: '#c084fc', badge: 'INŻYNIER' }
    },
    {
      id: 'infirmary',
      name: 'Lazaret Polowy (Medyk)',
      shortName: 'Lazaret',
      description: 'Stanowisko Medyka (1 łóżko szpitalne). Leczy rannych żołnierzy wycofanych z murów po starciu.',
      filter: BUILD_FILTERS.ROLES,
      roleSubfilter: 'medic',
      assignedRole: 'medic',
      material: MATERIALS.WOOD,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 2,
      heightTiles: 2,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 7.5,
      cost: { wood: 20, stone: 12, crowns: 50 },
      hp: 210,
      armor: 6,
      economy: {
        bedCapacity: 1,
        workerSlots: 1,
        needsWorker: true,
        moraleAura: 0.06
      },
      unlockRequirement: { wave: 2, totalCrowns: 260 },
      visual: { svgKey: 'infirmary', primary: '#0284c7', secondary: '#0c4a6e', accent: '#38bdf8', badge: 'MEDYK' }
    }
  ];

  // -------------------------------------------------------------------------
  // [06] KATALOG: OZDOBNE, OŚWIETLENIE (Lighting2D) I DODATKI DLC
  // -------------------------------------------------------------------------
  const INITIAL_DECOR_BLOCKS = [
    {
      id: 'decor_torch',
      name: 'Pochodnia Murów',
      shortName: 'Pochodnia',
      description: 'Oświetla mury i szyby kopalniane ciepłym blaskiem (Lighting2D). Lekko podnosi morale w pobliżu.',
      filter: BUILD_FILTERS.DECOR,
      material: MATERIALS.DECOR,
      placementMode: PLACEMENT_MODES.ANY_AIR,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 1.2,
      cost: { wood: 3, crowns: 2 },
      hp: 45,
      armor: 1,
      economy: { moraleAura: 0.02 },
      lighting: { radius: 5.2, color: '#fb923c', intensity: 0.9, flicker: true },
      visual: { svgKey: 'torch', primary: '#f97316', secondary: '#451a03', accent: '#fef08a', badge: 'ŚWIATŁO' }
    },
    {
      id: 'decor_royal_banner',
      name: 'Sztandar Królewski',
      shortName: 'Sztandar',
      description: 'Ozdobny sztandar z herbem kolonii. Pięknie wygląda na blankach i przy tronie Króla.',
      filter: BUILD_FILTERS.DECOR,
      material: MATERIALS.DECOR,
      placementMode: PLACEMENT_MODES.ANY_AIR,
      blocksMovement: false,
      allowsFriendlyPass: true,
      rotatable: true,
      buildTimeSec: 1.5,
      cost: { wood: 4, crowns: 6 },
      hp: 55,
      armor: 1,
      economy: { moraleAura: 0.03 },
      visual: { svgKey: 'banner', primary: '#2563eb', secondary: '#1e3a8a', accent: '#fbbf24', badge: 'OZDOBA' }
    },
    {
      id: 'decor_king_statue',
      name: 'Posąg Króla (DLC: Ranga)',
      shortName: 'Posąg DLC',
      description: 'Opcjonalny kamienny pomnik za wyższą rangę na stronie. Nie zmienia balansu walki, zdobi dziedziniec.',
      filter: BUILD_FILTERS.DECOR,
      material: MATERIALS.DECOR,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 2,
      heightTiles: 3,
      blocksMovement: false,
      allowsFriendlyPass: true,
      rotatable: true,
      buildTimeSec: 6.0,
      cost: { stone: 24, crowns: 40 },
      hp: 320,
      armor: 15,
      economy: { moraleAura: 0.04 },
      unlockRequirement: { dlcKey: 'rank_tier_2' },
      visual: { svgKey: 'statue', primary: '#cbd5e1', secondary: '#475569', accent: '#fbbf24', badge: 'DLC RANGA' }
    },
    {
      id: 'decor_card_arch',
      name: 'Łuk Dworski (DLC: Pasjans)',
      shortName: 'Łuk DLC',
      description: 'Opcjonalny ozdobny łuk odblokowany za osiągnięcia w Pasjansie. Wprowadza szlachecki akcent na murach.',
      filter: BUILD_FILTERS.DECOR,
      material: MATERIALS.DECOR,
      placementMode: PLACEMENT_MODES.SURFACE,
      widthTiles: 2,
      heightTiles: 2,
      blocksMovement: false,
      allowsFriendlyPass: true,
      buildTimeSec: 4.0,
      cost: { stone: 12, crowns: 20 },
      hp: 180,
      armor: 8,
      unlockRequirement: { dlcKey: 'game_pasjans_master' },
      visual: { svgKey: 'arch', primary: '#7c3aed', secondary: '#2e1065', accent: '#e9d5ff', badge: 'DLC PASJANS' }
    }
  ];

  // -------------------------------------------------------------------------
  // [07] GENERATOR WEKTOROWYCH IKON I BLOKÓW SVG (ZERO EMOJI)
  // -------------------------------------------------------------------------
  function escXml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function renderBlockSvg(blockId, options = {}) {
    const def = getBlock(blockId);
    if (!def) return '';
    const size = clampNum(options.size, 18, 96, 36);
    const p = escXml(def.visual.primary);
    const s = escXml(def.visual.secondary);
    const a = escXml(def.visual.accent);
    const key = def.visual.svgKey;

    let body = `<rect x="4" y="4" width="24" height="24" rx="2.5" fill="${p}" stroke="${a}" stroke-width="1.6"/>`;

    if (key === 'wall_wood' || key === 'wall_stone' || key === 'wall_reinforced') {
      body = `<rect x="3" y="4" width="26" height="24" rx="2" fill="${p}" stroke="${s}" stroke-width="1.6"/>`
        + `<path d="M3 12h26M3 20h26M12 4v8M21 12v8M12 20v8" stroke="${s}" stroke-width="1.4"/>`
        + (key === 'wall_reinforced' ? `<circle cx="8" cy="8" r="1.4" fill="${a}"/><circle cx="24" cy="24" r="1.4" fill="${a}"/>` : '');
    } else if (key === 'gate_wood' || key === 'gate_heavy') {
      body = `<path d="M5 28 V11 A11 11 0 0 1 27 11 V28 Z" fill="${s}" stroke="${p}" stroke-width="2"/>`
        + `<path d="M11 8v20M16 6v22M21 8v20M6 16h20" stroke="${a}" stroke-width="1.5"/>`;
    } else if (key === 'tower_archer' || key === 'tower_ballista') {
      body = `<rect x="8" y="10" width="16" height="18" fill="${p}" stroke="${s}" stroke-width="1.5"/>`
        + `<path d="M6 10h20V6h-4v2h-4V6h-4v2h-4V6H6Z" fill="${a}"/>`
        + `<rect x="14" y="16" width="4" height="6" rx="1" fill="${s}"/>`;
    } else if (key === 'moat_water' || key === 'moat_dry') {
      body = `<rect x="3" y="14" width="26" height="14" rx="2" fill="${s}" stroke="${p}" stroke-width="1.5"/>`
        + (key === 'moat_water'
            ? `<path d="M5 19 Q10 15 16 19 T27 19" fill="none" stroke="${a}" stroke-width="2"/>`
            : `<polygon points="7,26 10,16 13,26" fill="${a}"/><polygon points="15,26 18,16 21,26" fill="${a}"/><polygon points="22,26 25,16 28,26" fill="${a}"/>`);
    } else if (key === 'mine_saper') {
      body = `<circle cx="16" cy="17" r="8" fill="${s}" stroke="${p}" stroke-width="2"/>`
        + `<path d="M16 5v4M16 25v4M4 17h4M24 17h4M8 9l3 3M24 9l-3 3" stroke="${a}" stroke-width="1.8"/>`
        + `<circle cx="16" cy="17" r="2.5" fill="${p}"/>`;
    } else if (key === 'mint' || key === 'mint_royal' || key === 'market' || key === 'vault') {
      body = `<rect x="4" y="11" width="24" height="17" rx="2" fill="${s}" stroke="${p}" stroke-width="1.6"/>`
        + `<polygon points="3,12 16,4 29,12" fill="${p}"/>`
        + `<circle cx="16" cy="20" r="4.5" fill="${a}" stroke="${s}" stroke-width="1.2"/>`;
    } else if (key === 'farm_wheat') {
      body = `<rect x="3" y="21" width="26" height="7" rx="1.5" fill="${s}"/>`
        + `<path d="M8 21V9M14 21V7M20 21V9M25 21V11" stroke="${a}" stroke-width="2" stroke-linecap="round"/>`;
    } else if (key === 'torch') {
      body = `<line x1="16" y1="14" x2="16" y2="28" stroke="${s}" stroke-width="3" stroke-linecap="round"/>`
        + `<path d="M16 5 C21 10 20 15 16 16 C12 15 11 10 16 5 Z" fill="${p}"/>`
        + `<circle cx="16" cy="12" r="2.2" fill="${a}"/>`;
    } else if (key === 'banner') {
      body = `<line x1="9" y1="4" x2="9" y2="29" stroke="${a}" stroke-width="2.2"/>`
        + `<polygon points="9,6 25,11 9,19" fill="${p}" stroke="${a}" stroke-width="1.2"/>`;
    }

    return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">${body}</svg>`;
  }

  // -------------------------------------------------------------------------
  // [08] FABRYKA INSTANCJI, ULEPSZENIA, OBRÓT, ROZBIÓRKA I „NAPRAW WSZYSTKO”
  // -------------------------------------------------------------------------
  let blockSeq = 1;

  function computeLevelMaxHp(def, level) {
    const lvl = Math.max(1, Math.min(def.stats.maxLevel, Number(level) || 1));
    return Math.round(def.stats.maxHp * (1 + (lvl - 1) * def.stats.hpPerLevel));
  }

  function createBlockInstance(blockId, opts = {}) {
    const def = getBlock(blockId);
    if (!def) {
      throw new Error(`[${NAMESPACE}] Próba utworzenia nieistniejącego obiektu: "${blockId}".`);
    }
    const level = clampNum(opts.level, 1, def.stats.maxLevel, 1);
    const maxHp = computeLevelMaxHp(def, level);
    const orientation = def.allowedOrientations.indexOf(opts.orientation) >= 0
      ? opts.orientation
      : def.allowedOrientations[0];

    return {
      uid: opts.uid || `b_${Date.now().toString(36)}_${blockSeq++}`,
      defId: def.id,
      gridX: Math.round(Number(opts.gridX) || 0),
      gridY: Math.round(Number(opts.gridY) || 0),
      orientation,
      level,
      hp: Number.isFinite(opts.hp) ? Math.min(maxHp, Math.max(0, opts.hp)) : maxHp,
      maxHp,
      isUnderConstruction: Boolean(opts.isUnderConstruction),
      buildProgress: opts.isUnderConstruction ? clampNum(opts.buildProgress, 0, 1, 0) : 1,
      isOpen: Boolean(opts.isOpen), // Dla bram
      assignedWorkerUids: Array.isArray(opts.assignedWorkerUids) ? opts.assignedWorkerUids.slice() : [],
      cooldownSec: 0,
      dragState: {
        isGrabbed: false,
        x: Math.round(Number(opts.gridX) || 0),
        y: Math.round(Number(opts.gridY) || 0),
        vx: 0,
        vy: 0,
        angle: 0,
        snapTimerSec: 0
      }
    };
  }

  function rotateBlockInstance(inst) {
    const def = getBlock(inst.defId);
    if (!def || !def.rotatable || def.allowedOrientations.length < 2) {
      return { ok: false, reason: 'Ten obiekt nie obsługuje obrotu.' };
    }
    const idx = def.allowedOrientations.indexOf(inst.orientation);
    inst.orientation = def.allowedOrientations[(idx + 1) % def.allowedOrientations.length];
    return { ok: true, orientation: inst.orientation };
  }

  function computeSalvageRefund(inst) {
    const def = getBlock(inst.defId);
    if (!def) return normalizeCost({});
    const hpRatio = inst.maxHp > 0 ? clampNum(inst.hp / inst.maxHp, 0.1, 1.0, 1.0) : 0.5;
    const mult = def.salvageRatio * hpRatio;
    return {
      crowns: Math.floor(def.cost.crowns * mult),
      wood:   Math.floor(def.cost.wood * mult),
      stone:  Math.floor(def.cost.stone * mult),
      ore:    Math.floor(def.cost.ore * mult),
      food:   Math.floor(def.cost.food * mult)
    };
  }

  function computeUpgradeCost(inst) {
    const def = getBlock(inst.defId);
    if (!def || inst.level >= def.stats.maxLevel) return null;
    const mult = Math.pow(def.stats.upgradeCostMult, inst.level);
    return {
      crowns: Math.round((def.cost.crowns + 15) * mult),
      wood:   Math.round(def.cost.wood * mult),
      stone:  Math.round(def.cost.stone * mult),
      ore:    Math.round(def.cost.ore * mult),
      food:   0
    };
  }

  /**
   * Kalkulator dla przycisku „Napraw wszystko” po wygranej fali.
   * Przyjmuje listę uszkodzonych instancji oraz rejestr zniszczonych obiektów
   * (zapamiętanych w trakcie fali przez gra-kolonia-obrona.js).
   */
  function computeRepairAllSummary(damagedList = [], destroyedRecords = [], discountMult = 1.0) {
    const total = { crowns: 0, wood: 0, stone: 0, ore: 0, food: 0 };
    let damagedCount = 0;
    let destroyedCount = 0;
    const mult = clampNum(discountMult, 0.4, 1.5, 1.0);

    damagedList.forEach((inst) => {
      const def = getBlock(inst.defId);
      if (!def || inst.hp >= inst.maxHp) return;
      const missingRatio = clampNum(1 - (inst.hp / Math.max(1, inst.maxHp)), 0.05, 1.0, 0.5);
      const factor = missingRatio * def.repairCostMult * mult;
      total.crowns += Math.ceil(def.cost.crowns * factor);
      total.wood   += Math.ceil(def.cost.wood * factor);
      total.stone  += Math.ceil(def.cost.stone * factor);
      total.ore    += Math.ceil(def.cost.ore * factor);
      damagedCount += 1;
    });

    destroyedRecords.forEach((rec) => {
      const def = getBlock(rec.defId);
      if (!def) return;
      const factor = Math.min(1.0, (def.repairCostMult + 0.35) * mult);
      total.crowns += Math.ceil(def.cost.crowns * factor);
      total.wood   += Math.ceil(def.cost.wood * factor);
      total.stone  += Math.ceil(def.cost.stone * factor);
      total.ore    += Math.ceil(def.cost.ore * factor);
      destroyedCount += 1;
    });

    return {
      damagedCount,
      destroyedCount,
      totalItems: damagedCount + destroyedCount,
      cost: total
    };
  }

  // -------------------------------------------------------------------------
  // [09] MODEL WIDOKU POD FILTRY MENU BUDOWANIA ORAZ SERIALIZACJA SAVE/LOAD
  // -------------------------------------------------------------------------
  function isBlockUnlocked(blockId, progress = {}) {
    const def = getBlock(blockId);
    if (!def) return false;
    const req = def.unlockRequirement;
    const wave = Number(progress.wave || 0);
    const totalCrowns = Number(progress.totalCrowns || 0);
    const playTimeSec = Number(progress.playTimeSec || 0);
    const dlcKeys = Array.isArray(progress.dlcKeys) ? progress.dlcKeys : [];

    if (wave < req.wave) return false;
    if (totalCrowns < req.totalCrowns) return false;
    if (playTimeSec < req.playTimeSec) return false;
    if (req.dlcKey && dlcKeys.indexOf(req.dlcKey) === -1) return false;
    return true;
  }

  function buildCatalogViewModel(options = {}) {
    const activeFilter = options.filter || BUILD_FILTERS.ALL;
    const roleSubfilter = options.roleSubfilter || 'all_roles';
    const progress = options.progress || {};
    const worldConfig = options.worldConfig || { waterEnabled: true };
    const isWaveActive = Boolean(options.isWaveActive);

    const items = listBlocks({
      filter: activeFilter === BUILD_FILTERS.ALL ? null : activeFilter,
      roleSubfilter: activeFilter === BUILD_FILTERS.ROLES && roleSubfilter !== 'all_roles' ? roleSubfilter : null
    }).map((def) => {
      const unlocked = isBlockUnlocked(def.id, progress);
      const blockedByWater = def.requiresWater && worldConfig.waterEnabled === false;
      return {
        id: def.id,
        name: def.name,
        shortName: def.shortName,
        description: def.description,
        filter: def.filter,
        roleSubfilter: def.roleSubfilter,
        badge: def.visual.badge,
        accent: def.visual.accent,
        cost: def.cost,
        hp: def.stats.maxHp,
        buildTimeSec: def.buildTimeSec,
        rotatable: def.rotatable,
        svgHtml: renderBlockSvg(def.id, { size: 34 }),
        unlocked,
        blockedByWater,
        warningText: blockedByWater ? def.waterDisabledWarning : null,
        canPlaceNow: unlocked && !blockedByWater && !isWaveActive,
        lockReason: isWaveActive
          ? 'Budowanie zablokowane podczas fali.'
          : (blockedByWater ? def.waterDisabledWarning : (!unlocked ? 'Wymaga dalszego postępu kolonii.' : null))
      };
    });

    return {
      filters: Object.values(FILTER_META).sort((a, b) => a.order - b.order),
      roleSubfilters: Object.values(ROLE_SUBFILTERS),
      activeFilter,
      roleSubfilter,
      isWaveActive,
      items
    };
  }

  function serializeBlockInstance(inst) {
    return {
      v: SCHEMA_VERSION,
      uid: inst.uid,
      defId: inst.defId,
      gridX: inst.gridX,
      gridY: inst.gridY,
      orientation: inst.orientation,
      level: inst.level,
      hp: inst.hp,
      isUnderConstruction: inst.isUnderConstruction,
      buildProgress: inst.buildProgress,
      isOpen: inst.isOpen,
      assignedWorkerUids: inst.assignedWorkerUids.slice()
    };
  }

  function deserializeBlockInstance(raw) {
    if (!raw || typeof raw !== 'object' || !getBlock(raw.defId)) return null;
    return createBlockInstance(raw.defId, {
      uid: raw.uid,
      gridX: raw.gridX,
      gridY: raw.gridY,
      orientation: raw.orientation,
      level: raw.level,
      hp: raw.hp,
      isUnderConstruction: raw.isUnderConstruction,
      buildProgress: raw.buildProgress,
      isOpen: raw.isOpen,
      assignedWorkerUids: raw.assignedWorkerUids
    });
  }

  // -------------------------------------------------------------------------
  // [10] REJESTR GLOBALNY window.KoloniaObronaKatalog I PUBLICZNE API
  // -------------------------------------------------------------------------
  const registry = new Map();

  function registerBlock(raw, fallbackFilter) {
    const entry = normalizeBlockEntry(raw, fallbackFilter);
    registry.set(entry.id, entry);
    return entry;
  }

  function registerMany(list, fallbackFilter) {
    if (!Array.isArray(list)) return [];
    return list.map((item) => registerBlock(item, fallbackFilter));
  }

  registerMany(INITIAL_DEFENSE_BLOCKS, BUILD_FILTERS.DEFENSE);
  registerMany(INITIAL_FINANCE_BLOCKS, BUILD_FILTERS.FINANCE);
  registerMany(INITIAL_ROLE_BLOCKS, BUILD_FILTERS.ROLES);
  registerMany(INITIAL_DECOR_BLOCKS, BUILD_FILTERS.DECOR);

  function getBlock(id) {
    return registry.get(id) || null;
  }

  function listBlocks(filter = {}) {
    const all = Array.from(registry.values());
    if (!filter || typeof filter !== 'object') return all;
    return all.filter((b) => {
      if (filter.filter && b.filter !== filter.filter) return false;
      if (filter.roleSubfilter && b.roleSubfilter !== filter.roleSubfilter) return false;
      if (filter.material && b.material !== filter.material) return false;
      if (filter.requiresWater === false && b.requiresWater) return false;
      return true;
    });
  }

  window[NAMESPACE] = Object.freeze({
    SCHEMA_VERSION,
    BUILD_FILTERS,
    FILTER_META,
    ROLE_SUBFILTERS,
    MATERIALS,
    PLACEMENT_MODES,
    ORIENTATIONS,
    registerBlock,
    registerMany,
    getBlock,
    listBlocks,
    isBlockUnlocked,
    renderBlockSvg,
    computeLevelMaxHp,
    createBlockInstance,
    rotateBlockInstance,
    computeSalvageRefund,
    computeUpgradeCost,
    computeRepairAllSummary,
    buildCatalogViewModel,
    serializeBlockInstance,
    deserializeBlockInstance
  });
})();
