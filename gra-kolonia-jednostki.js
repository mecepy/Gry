/* ==========================================================================
   # MODUŁ: gra-kolonia-jednostki.js
   # ETAP: Etap 1 — Katalog danych (Waga 1 / Krytyczna)
   # ZAKRES: Kompletny rejestr, fabryka instancji, ścieżki awansów, potrzeby
             w stylu Colony Survival (żywność, woda, łóżka, morale, przyrost),
             kontrakty czasowe najemników (walka + pomoc w pracach po fali),
             fizyka chwytania (People Playground), warianty DLC, model widoku
             pod Menu Interakcji oraz serializacja instancji pod zapis .json.
   # ZALEŻNOŚCI: Brak twardych zależności (samodzielny rejestr data-driven;
                 opcjonalnie przyjmuje obiekt RNG przy losowaniu imion).
   # SEKCJE:
     - [01] Stałe, kategorie, role, postawy i słownik imion kolonii
     - [02] Schemat, walidacja i normalizacja wpisów katalogu
     - [03] Katalog ról cywilnych i rzemieślniczych
     - [04] Katalog jednostek wojskowych i ścieżek awansu
     - [05] Katalog najemników (kontrakty czasowe + wsparcie po fali)
     - [06] Katalog wariantów i skórek DLC (opcjonalne dodatki za konsolę)
     - [07] Generator wektorowych ikon i sylwetek SVG (zero emoji)
     - [08] Fabryka instancji, efektywne statystyki, awanse i cykl czasu
     - [09] Model widoku pod Menu Interakcji i serializacja pod Save/Load
     - [10] Rejestr globalny window.KoloniaJednostki i publiczne API
   ========================================================================== */
(function () {
  'use strict';

  const NAMESPACE = 'KoloniaJednostki';
  const SCHEMA_VERSION = 1;

  // -------------------------------------------------------------------------
  // [01] STAŁE, KATEGORIE, ROLE, POSTAWY I SŁOWNIK IMION KOLONII
  // -------------------------------------------------------------------------
  const CATEGORIES = Object.freeze({
    CIVIL: 'civil',
    MILITARY: 'military',
    MERCENARY: 'mercenary',
    DLC_VARIANT: 'dlc_variant'
  });

  const ROLES = Object.freeze({
    BUILDER: 'builder',
    FARMER: 'farmer',
    BAKER: 'baker',
    MINER: 'miner',
    LUMBERJACK: 'lumberjack',
    BLACKSMITH: 'blacksmith',
    TREASURER: 'treasurer',
    MEDIC: 'medic',
    DEFENDER: 'defender',
    ENGINEER: 'engineer'
  });

  const ROLE_META = Object.freeze({
    builder:    Object.freeze({ id: 'builder',    label: 'Budowniczy',  filterGroup: 'role_builder',    accent: '#fbbf24', priority: 1 }),
    farmer:     Object.freeze({ id: 'farmer',     label: 'Rolnik',      filterGroup: 'role_farmer',     accent: '#34d399', priority: 2 }),
    baker:      Object.freeze({ id: 'baker',      label: 'Piekarz',     filterGroup: 'role_baker',      accent: '#a3e635', priority: 3 }),
    miner:      Object.freeze({ id: 'miner',      label: 'Górnik',      filterGroup: 'role_miner',      accent: '#94a3b8', priority: 4 }),
    lumberjack: Object.freeze({ id: 'lumberjack', label: 'Drwal',       filterGroup: 'role_lumberjack', accent: '#4ade80', priority: 5 }),
    blacksmith: Object.freeze({ id: 'blacksmith', label: 'Kowal',       filterGroup: 'role_blacksmith', accent: '#fb923c', priority: 6 }),
    treasurer:  Object.freeze({ id: 'treasurer',  label: 'Skarbnik',    filterGroup: 'role_treasurer',  accent: '#eab308', priority: 7 }),
    medic:      Object.freeze({ id: 'medic',      label: 'Medyk',       filterGroup: 'role_medic',      accent: '#38bdf8', priority: 8 }),
    defender:   Object.freeze({ id: 'defender',   label: 'Obrońca',     filterGroup: 'role_defender',   accent: '#60a5fa', priority: 9 }),
    engineer:   Object.freeze({ id: 'engineer',   label: 'Inżynier',    filterGroup: 'role_engineer',   accent: '#c084fc', priority: 10 })
  });

  const POSTURES = Object.freeze({
    HOLD_WALL: 'hold_wall',
    SALLY_OUT: 'sally_out',
    ESCORT_KING: 'escort_king',
    GUARD_TUNNEL: 'guard_tunnel',
    WORK_FOCUS: 'work_focus'
  });

  const POSTURE_LABELS = Object.freeze({
    hold_wall: 'Trzymaj mur',
    sally_out: 'Wypad przed bramę',
    escort_king: 'Eskorta Króla',
    guard_tunnel: 'Straż podziemi',
    work_focus: 'Priorytet pracy'
  });

  const UNIT_STATES = Object.freeze({
    IDLE: 'idle',
    MOVING: 'moving',
    WORKING: 'working',
    FIGHTING: 'fighting',
    RETREATING: 'retreating',
    EATING: 'eating',
    SLEEPING: 'sleeping',
    GRABBED: 'grabbed',
    AIRBORNE: 'airborne',
    SETTLING: 'settling',
    DEAD: 'dead'
  });

  const COLONIST_NAMES = Object.freeze([
    'Bogdan', 'Dobromir', 'Gniewomir', 'Jaromir', 'Kazimierz', 'Leszek',
    'Mieszko', 'Niemir', 'Olgierd', 'Przemysław', 'Radomir', 'Sambor',
    'Świętopełk', 'Tadeusz', 'Wacław', 'Zbigniew', 'Ziemowit', 'Bolesław',
    'Aldona', 'Bogna', 'Dobrawa', 'Jagna', 'Kalina', 'Ludmiła',
    'Małgorzata', 'Nawojka', 'Radosława', 'Sława', 'Wanda', 'Zofia'
  ]);

  const MERCENARY_CALLSIGNS = Object.freeze([
    'Żelazny', 'Czarny Wilk', 'Młot z Południa', 'Szary Kruk', 'Gryf',
    'Krwawy Miecz', 'Stalowy Cieśla', 'Grom', 'Sokolnik', 'Bury Saper'
  ]);

  const DLC_SKINS = Object.freeze({
    default: Object.freeze({
      id: 'default',
      name: 'Barwy Kolonii',
      dlcKey: null,
      cloakColor: null,
      trimColor: '#e2e8f0',
      helmStyle: 'standard'
    }),
    royal_gold: Object.freeze({
      id: 'royal_gold',
      name: 'Złota Gwardia Korony',
      dlcKey: 'rank_tier_2',
      cloakColor: '#b91c1c',
      trimColor: '#fbbf24',
      helmStyle: 'crested'
    }),
    iron_order: Object.freeze({
      id: 'iron_order',
      name: 'Zakon Żelaznego Muru',
      dlcKey: 'rank_tier_4',
      cloakColor: '#1e293b',
      trimColor: '#38bdf8',
      helmStyle: 'visored'
    }),
    sapper_guild: Object.freeze({
      id: 'sapper_guild',
      name: 'Cech Saperów (Saper)',
      dlcKey: 'game_saper_master',
      cloakColor: '#9a3412',
      trimColor: '#f97316',
      helmStyle: 'goggled'
    }),
    card_noble: Object.freeze({
      id: 'card_noble',
      name: 'Heraldyka Dworska (Pasjans)',
      dlcKey: 'game_pasjans_master',
      cloakColor: '#4c1d95',
      trimColor: '#e9d5ff',
      helmStyle: 'plumed'
    })
  });

  // -------------------------------------------------------------------------
  // [02] SCHEMAT, WALIDACJA I NORMALIZACJA WPISÓW KATALOGU
  // -------------------------------------------------------------------------
  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function normalizeCost(rawCost) {
    const c = rawCost && typeof rawCost === 'object' ? rawCost : {};
    return Object.freeze({
      crowns: Math.max(0, Math.round(Number(c.crowns) || 0)),
      wood:   Math.max(0, Math.round(Number(c.wood) || 0)),
      stone:  Math.max(0, Math.round(Number(c.stone) || 0)),
      ore:    Math.max(0, Math.round(Number(c.ore) || 0)),
      food:   Math.max(0, Math.round(Number(c.food) || 0))
    });
  }

  function normalizeEntry(raw, fallbackCategory) {
    if (!raw || typeof raw !== 'object' || !raw.id || typeof raw.id !== 'string') {
      throw new Error(`[${NAMESPACE}] Nieprawidłowy wpis jednostki: wymagane pole tekstowe "id".`);
    }

    const id = raw.id.trim();
    if (!id) {
      throw new Error(`[${NAMESPACE}] Pole "id" jednostki nie może być puste.`);
    }

    const category = Object.values(CATEGORIES).indexOf(raw.category) >= 0
      ? raw.category
      : (fallbackCategory || CATEGORIES.CIVIL);

    const role = Object.values(ROLES).indexOf(raw.role) >= 0
      ? raw.role
      : ROLES.BUILDER;

    const isMerc = category === CATEGORIES.MERCENARY;
    const baseNeeds = raw.needs && typeof raw.needs === 'object' ? raw.needs : {};
    const baseStats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
    const baseScale = raw.levelScaling && typeof raw.levelScaling === 'object' ? raw.levelScaling : {};
    const baseDrag = raw.dragPhysics && typeof raw.dragPhysics === 'object' ? raw.dragPhysics : {};
    const baseVis = raw.visual && typeof raw.visual === 'object' ? raw.visual : {};
    const baseReq = raw.unlockRequirement && typeof raw.unlockRequirement === 'object' ? raw.unlockRequirement : {};

    const hp = clampNum(raw.hp != null ? raw.hp : baseStats.hp, 15, 5000, 90);
    const armor = clampNum(raw.armor != null ? raw.armor : baseStats.armor, 0, 200, 2);
    const atk = clampNum(raw.atk != null ? raw.atk : baseStats.atk, 0, 800, 6);
    const atkSpeed = clampNum(raw.atkSpeed != null ? raw.atkSpeed : baseStats.atkSpeed, 0.2, 6.0, 1.0);
    const range = clampNum(raw.range != null ? raw.range : baseStats.range, 0.5, 22, 1.2);
    const moveSpeed = clampNum(raw.moveSpeed != null ? raw.moveSpeed : baseStats.moveSpeed, 0.25, 3.5, 1.0);
    const workSpeed = clampNum(raw.workSpeed != null ? raw.workSpeed : baseStats.workSpeed, 0.1, 5.0, 1.0);

    const contract = (isMerc || raw.contract) ? Object.freeze({
      durationSec: clampNum(raw.contract && raw.contract.durationSec, 30, 1800, 180),
      gameHoursLabel: String((raw.contract && raw.contract.gameHoursLabel) || '6 godz.'),
      allowDuringWave: !(raw.contract && raw.contract.allowDuringWave === false),
      instantSpawn: !(raw.contract && raw.contract.instantSpawn === false),
      postWaveRoles: Object.freeze(
        Array.isArray(raw.contract && raw.contract.postWaveRoles)
          ? raw.contract.postWaveRoles.filter((r) => Object.values(ROLES).indexOf(r) >= 0)
          : [ROLES.BUILDER]
      ),
      postWaveWorkMult: clampNum(raw.contract && raw.contract.postWaveWorkMult, 0.4, 3.0, 1.3),
      extendCostMult: clampNum(raw.contract && raw.contract.extendCostMult, 0.4, 2.0, 0.8),
      bannerColor: String((raw.contract && raw.contract.bannerColor) || '#f43f5e'),
      specialtyDesc: String((raw.contract && raw.contract.specialtyDesc) || 'Po fali wspiera naprawy i budowę.')
    }) : null;

    return Object.freeze({
      id,
      name: String(raw.name || id),
      title: String(raw.title || (ROLE_META[role] ? ROLE_META[role].label : 'Mieszkaniec')),
      description: String(raw.description || 'Członek królewskiej kolonii.'),
      category,
      role,
      filterGroup: String(raw.filterGroup || (ROLE_META[role] ? ROLE_META[role].filterGroup : 'role_builder')),
      tier: clampNum(raw.tier, 1, 4, 1),
      maxLevel: clampNum(raw.maxLevel, 1, 10, isMerc ? 3 : 5),
      xpBase: clampNum(raw.xpBase, 20, 1000, 60),
      xpGrowth: clampNum(raw.xpGrowth, 1.15, 2.2, 1.45),
      levelUpCostBase: normalizeCost(raw.levelUpCostBase || { crowns: 35, food: 5 }),
      nextTierId: raw.nextTierId ? String(raw.nextTierId) : null,
      upgradeCost: normalizeCost(raw.upgradeCost),
      recruitCost: normalizeCost(raw.recruitCost),
      trainTimeSec: clampNum(raw.trainTimeSec, 1, 180, isMerc ? 2 : 12),
      unlockRequirement: Object.freeze({
        wave: Math.max(0, Math.round(Number(baseReq.wave) || 0)),
        totalCrowns: Math.max(0, Math.round(Number(baseReq.totalCrowns) || 0)),
        playTimeSec: Math.max(0, Math.round(Number(baseReq.playTimeSec) || 0)),
        minPopulation: Math.max(0, Math.round(Number(baseReq.minPopulation) || 0)),
        requiredBuilding: baseReq.requiredBuilding ? String(baseReq.requiredBuilding) : null,
        dlcKey: baseReq.dlcKey ? String(baseReq.dlcKey) : null
      }),
      needs: Object.freeze({
        foodPerMin: clampNum(raw.foodPerMin != null ? raw.foodPerMin : baseNeeds.foodPerMin, 0, 10, isMerc ? 0.5 : 1.0),
        waterNeed: clampNum(raw.waterNeed != null ? raw.waterNeed : baseNeeds.waterNeed, 0, 5, isMerc ? 0.2 : 0.6),
        bedSlots: Math.max(0, Math.round(Number(raw.bedSlots != null ? raw.bedSlots : (baseNeeds.bedSlots != null ? baseNeeds.bedSlots : (isMerc ? 0 : 1))))),
        moraleBase: clampNum(baseNeeds.moraleBase, 0.2, 1.0, 0.85),
        moraleFloor: clampNum(raw.moraleFloor != null ? raw.moraleFloor : baseNeeds.moraleFloor, 0.1, 0.8, 0.25),
        starvationPenalty: clampNum(baseNeeds.starvationPenalty, 0.1, 0.75, 0.45),
        noBedPenalty: clampNum(baseNeeds.noBedPenalty, 0.05, 0.5, 0.22),
        canReproduce: !isMerc && baseNeeds.canReproduce !== false,
        reproductionWeight: clampNum(baseNeeds.reproductionWeight, 0, 3, isMerc ? 0 : 1.0)
      }),
      stats: Object.freeze({
        hp,
        armor,
        atk,
        atkSpeed,
        range,
        projectileType: raw.projectileType || baseStats.projectileType || null,
        splashRadius: clampNum(raw.splashRadius != null ? raw.splashRadius : baseStats.splashRadius, 0, 5, 0),
        moveSpeed,
        climbSpeed: clampNum(raw.climbSpeed != null ? raw.climbSpeed : baseStats.climbSpeed, 0.2, 3.0, 0.85),
        workSpeed,
        carryCap: clampNum(raw.carryCap != null ? raw.carryCap : baseStats.carryCap, 1, 60, 6),
        healPerSec: clampNum(raw.healPerSec != null ? raw.healPerSec : baseStats.healPerSec, 0, 50, 0),
        auraRadius: clampNum(raw.auraRadius != null ? raw.auraRadius : baseStats.auraRadius, 0, 12, 0),
        auraBonus: clampNum(raw.auraBonus != null ? raw.auraBonus : baseStats.auraBonus, 0, 0.8, 0),
        mineDetectRadius: clampNum(raw.mineDetectRadius != null ? raw.mineDetectRadius : baseStats.mineDetectRadius, 0, 10, 0),
        tunnelBonus: clampNum(raw.tunnelBonus != null ? raw.tunnelBonus : baseStats.tunnelBonus, 1, 4, 1)
      }),
      levelScaling: Object.freeze({
        hpPerLevel: clampNum(baseScale.hpPerLevel, 0, 0.5, 0.12),
        armorPerLevel: clampNum(baseScale.armorPerLevel, 0, 10, 1.5),
        atkPerLevel: clampNum(baseScale.atkPerLevel, 0, 0.5, 0.14),
        workPerLevel: clampNum(baseScale.workPerLevel, 0, 0.5, 0.12)
      }),
      behavior: Object.freeze({
        preferredStations: Object.freeze(Array.isArray(raw.preferredStations) ? raw.preferredStations.slice() : []),
        combatPostures: Object.freeze(
          Array.isArray(raw.combatPostures) && raw.combatPostures.length
            ? raw.combatPostures.slice()
            : (category === CATEGORIES.CIVIL ? [POSTURES.WORK_FOCUS, POSTURES.ESCORT_KING] : [POSTURES.HOLD_WALL, POSTURES.SALLY_OUT, POSTURES.ESCORT_KING, POSTURES.GUARD_TUNNEL])
        ),
        defaultPosture: raw.defaultPosture || (category === CATEGORIES.CIVIL ? POSTURES.WORK_FOCUS : POSTURES.HOLD_WALL),
        targetPriorities: Object.freeze(Array.isArray(raw.targetPriorities) ? raw.targetPriorities.slice() : ['nearest']),
        fleeHpRatio: clampNum(raw.fleeHpRatio, 0, 0.6, category === CATEGORIES.CIVIL ? 0.35 : 0.08),
        autoRepairAfterWave: Boolean(raw.autoRepairAfterWave || role === ROLES.BUILDER || role === ROLES.ENGINEER),
        canPlaceDlcMines: Boolean(raw.canPlaceDlcMines)
      }),
      contract,
      dragPhysics: Object.freeze({
        grabbable: baseDrag.grabbable !== false,
        mass: clampNum(baseDrag.mass, 0.4, 4.0, isMerc ? 1.2 : 1.0),
        damping: clampNum(baseDrag.damping, 0.7, 0.99, 0.91),
        bounce: clampNum(baseDrag.bounce, 0, 0.8, 0.24),
        ragdollSwing: clampNum(baseDrag.ragdollSwing, 0, 1.5, 0.85),
        snapDelaySec: clampNum(baseDrag.snapDelaySec, 0.15, 2.5, 0.45),
        maxSafeDropHeight: clampNum(baseDrag.maxSafeDropHeight, 2, 16, 5.5),
        dropDamageFactor: clampNum(baseDrag.dropDamageFactor, 0, 20, 4.5),
        panicOnGrab: baseDrag.panicOnGrab !== undefined ? Boolean(baseDrag.panicOnGrab) : !isMerc,
        grabQuote: String(baseDrag.grabQuote || (isMerc ? 'Płacisz, to nieś!' : 'Ostrożnie, Panie!'))
      }),
      visual: Object.freeze({
        svgKey: String(baseVis.svgKey || 'worker'),
        accent: String(baseVis.accent || (ROLE_META[role] ? ROLE_META[role].accent : '#38bdf8')),
        secondary: String(baseVis.secondary || '#1e293b'),
        badge: String(baseVis.badge || (ROLE_META[role] ? ROLE_META[role].label.toUpperCase() : 'KOLONIA')),
        width: clampNum(baseVis.width, 16, 48, 22),
        height: clampNum(baseVis.height, 24, 60, 34),
        weaponStyle: String(baseVis.weaponStyle || 'tool'),
        allowedSkins: Object.freeze(Array.isArray(baseVis.allowedSkins) ? baseVis.allowedSkins.slice() : ['default', 'royal_gold', 'iron_order'])
      }),
      hooks: Object.freeze({
        onTick: typeof raw.onTick === 'function' ? raw.onTick : null,
        onWaveStart: typeof raw.onWaveStart === 'function' ? raw.onWaveStart : null,
        onWaveEnd: typeof raw.onWaveEnd === 'function' ? raw.onWaveEnd : null,
        onPromote: typeof raw.onPromote === 'function' ? raw.onPromote : null,
        onGrab: typeof raw.onGrab === 'function' ? raw.onGrab : null,
        onSnap: typeof raw.onSnap === 'function' ? raw.onSnap : null
      })
    });
  }

  // -------------------------------------------------------------------------
  // [03] KATALOG RÓL CYWILNYCH I RZEMIEŚLNICZYCH
  // -------------------------------------------------------------------------
  const INITIAL_CIVIL_UNITS = [
    {
      id: 'peasant_worker',
      name: 'Robotnik Kolonii',
      title: 'Cieśla i Murarz',
      description: 'Podstawowy budowniczy. Wznosi mury, kwatery, farmy oraz naprawia zniszczenia po odpartych falach.',
      category: CATEGORIES.CIVIL,
      role: ROLES.BUILDER,
      tier: 1,
      nextTierId: 'master_builder',
      upgradeCost: { crowns: 65, wood: 20, stone: 15 },
      recruitCost: { crowns: 25, wood: 8 },
      trainTimeSec: 9,
      foodPerMin: 1.0,
      waterNeed: 0.6,
      bedSlots: 1,
      hp: 80,
      armor: 2,
      atk: 7,
      moveSpeed: 1.02,
      workSpeed: 1.0,
      carryCap: 8,
      preferredStations: ['workbench_builder', 'warehouse', 'wall_wood', 'wall_stone'],
      autoRepairAfterWave: true,
      dragPhysics: { grabQuote: 'Młotek mi wypadł!' },
      visual: { svgKey: 'worker', accent: '#fbbf24', secondary: '#78350f', badge: 'BUDOWA', weaponStyle: 'hammer' }
    },
    {
      id: 'master_builder',
      name: 'Mistrz Budowlany',
      title: 'Architekt Fortyfikacji',
      description: 'Stawia klocki niemal dwa razy szybciej, przenosi cięższe partie kamienia i wzmacnia świeże mury.',
      category: CATEGORIES.CIVIL,
      role: ROLES.BUILDER,
      tier: 2,
      nextTierId: null,
      recruitCost: { crowns: 95, wood: 25, stone: 25 },
      trainTimeSec: 18,
      unlockRequirement: { wave: 2, totalCrowns: 200 },
      foodPerMin: 1.3,
      waterNeed: 0.7,
      bedSlots: 1,
      hp: 120,
      armor: 9,
      atk: 13,
      moveSpeed: 1.08,
      workSpeed: 1.8,
      carryCap: 15,
      preferredStations: ['workbench_builder', 'wall_stone', 'wall_reinforced', 'gate_heavy'],
      autoRepairAfterWave: true,
      dragPhysics: { mass: 1.15, grabQuote: 'Uwaga na plany muru!' },
      visual: { svgKey: 'master_builder', accent: '#f59e0b', secondary: '#451a03', badge: 'CECH', weaponStyle: 'mallet' }
    },
    {
      id: 'farmer',
      name: 'Rolnik',
      title: 'Uprawiacz Pól',
      description: 'Obsiewa grządki i pola zboża w czasie rzeczywistym. Bez wody plony rosną wolniej.',
      category: CATEGORIES.CIVIL,
      role: ROLES.FARMER,
      tier: 1,
      nextTierId: 'baker',
      upgradeCost: { crowns: 55, wood: 16 },
      recruitCost: { crowns: 20, wood: 6 },
      trainTimeSec: 8,
      foodPerMin: 0.9,
      waterNeed: 0.85,
      bedSlots: 1,
      hp: 70,
      armor: 1,
      atk: 5,
      moveSpeed: 0.98,
      workSpeed: 1.1,
      carryCap: 10,
      preferredStations: ['farm_wheat', 'farm_veg', 'granary'],
      dragPhysics: { grabQuote: 'Nie po grządkach!' },
      visual: { svgKey: 'farmer', accent: '#34d399', secondary: '#14532d', badge: 'FARMA', weaponStyle: 'scythe' }
    },
    {
      id: 'baker',
      name: 'Piekarz i Młynarz',
      title: 'Mistrz Prowiantu',
      description: 'Przetwarza ziarno w chleb o wysokiej kaloryczności. Zwiększa morale kolonii i tempo przyrostu mieszkańców.',
      category: CATEGORIES.CIVIL,
      role: ROLES.BAKER,
      tier: 2,
      nextTierId: null,
      recruitCost: { crowns: 75, wood: 16, stone: 12 },
      trainTimeSec: 15,
      unlockRequirement: { wave: 1, totalCrowns: 130, requiredBuilding: 'bakery_oven' },
      foodPerMin: 1.1,
      waterNeed: 0.75,
      bedSlots: 1,
      hp: 90,
      armor: 3,
      atk: 7,
      moveSpeed: 1.0,
      workSpeed: 1.65,
      carryCap: 16,
      auraRadius: 4.0,
      auraBonus: 0.12,
      preferredStations: ['bakery_oven', 'windmill', 'watermill', 'granary'],
      dragPhysics: { grabQuote: 'Chleb się przypali!' },
      visual: { svgKey: 'baker', accent: '#a3e635', secondary: '#365314', badge: 'PIEKARZ', weaponStyle: 'paddle' }
    },
    {
      id: 'lumberjack',
      name: 'Drwal',
      title: 'Rębacz Lasów',
      description: 'Ścina drzewa na powierzchni, sadzi nowe sadzonki i dostarcza drewno do tartaków.',
      category: CATEGORIES.CIVIL,
      role: ROLES.LUMBERJACK,
      tier: 1,
      nextTierId: null,
      recruitCost: { crowns: 24, wood: 6 },
      trainTimeSec: 9,
      foodPerMin: 1.1,
      waterNeed: 0.6,
      bedSlots: 1,
      hp: 95,
      armor: 4,
      atk: 12,
      moveSpeed: 1.02,
      workSpeed: 1.25,
      carryCap: 12,
      preferredStations: ['sawmill', 'forest_zone'],
      dragPhysics: { mass: 1.1, grabQuote: 'Uważaj na topór!' },
      visual: { svgKey: 'lumberjack', accent: '#4ade80', secondary: '#14532d', badge: 'LAS', weaponStyle: 'axe' }
    },
    {
      id: 'miner',
      name: 'Górnik Tunelowy',
      title: 'Kopacz Szybów',
      description: 'Wkopuje się pod ziemię, rozprasza podziemną mgłę odkrycia (blindness) i wydobywa kamień oraz żyły rud.',
      category: CATEGORIES.CIVIL,
      role: ROLES.MINER,
      tier: 1,
      nextTierId: 'deep_miner',
      upgradeCost: { crowns: 80, wood: 18, stone: 15 },
      recruitCost: { crowns: 32, wood: 12 },
      trainTimeSec: 12,
      foodPerMin: 1.25,
      waterNeed: 0.7,
      bedSlots: 1,
      hp: 100,
      armor: 6,
      atk: 11,
      moveSpeed: 0.94,
      workSpeed: 1.2,
      carryCap: 11,
      tunnelBonus: 1.5,
      preferredStations: ['mine_shaft', 'ore_vein', 'stone_quarry'],
      dragPhysics: { grabQuote: 'Kilof w dół!' },
      visual: { svgKey: 'miner', accent: '#94a3b8', secondary: '#334155', badge: 'KOPALNIA', weaponStyle: 'pickaxe' }
    },
    {
      id: 'deep_miner',
      name: 'Górnik Głębinowy',
      title: 'Poszukiwacz Złota',
      description: 'Szybciej kruszy twarde skały głębinowe, ma szerszy promień odsłaniania mgły podziemnej i ostrzega przed podkopami wroga.',
      category: CATEGORIES.CIVIL,
      role: ROLES.MINER,
      tier: 2,
      nextTierId: null,
      recruitCost: { crowns: 115, wood: 22, stone: 24, ore: 6 },
      trainTimeSec: 20,
      unlockRequirement: { wave: 3, totalCrowns: 340 },
      foodPerMin: 1.5,
      waterNeed: 0.8,
      bedSlots: 1,
      hp: 145,
      armor: 14,
      atk: 18,
      moveSpeed: 0.98,
      workSpeed: 1.9,
      carryCap: 20,
      mineDetectRadius: 4.5,
      tunnelBonus: 2.3,
      preferredStations: ['mine_shaft', 'deep_mine', 'ore_vein'],
      dragPhysics: { mass: 1.2, grabQuote: 'Zostaw lampę, bo zgaśnie!' },
      visual: { svgKey: 'deep_miner', accent: '#cbd5e1', secondary: '#1e293b', badge: 'GŁĘBIA', weaponStyle: 'heavy_pick' }
    },
    {
      id: 'blacksmith',
      name: 'Kowal Zbrojmistrz',
      title: 'Płatnerz Kolonii',
      description: 'Przetapia rudę w kuźni, dostarcza wyposażenie pod awanse wojskowe i daje premię do pancerza okolicznym obrońcom.',
      category: CATEGORIES.CIVIL,
      role: ROLES.BLACKSMITH,
      tier: 2,
      nextTierId: null,
      recruitCost: { crowns: 95, wood: 20, stone: 26, ore: 5 },
      trainTimeSec: 18,
      unlockRequirement: { wave: 2, totalCrowns: 260, requiredBuilding: 'smithy' },
      foodPerMin: 1.35,
      waterNeed: 0.8,
      bedSlots: 1,
      hp: 135,
      armor: 12,
      atk: 16,
      moveSpeed: 0.92,
      workSpeed: 1.5,
      carryCap: 10,
      auraRadius: 5.0,
      auraBonus: 0.15,
      preferredStations: ['smithy', 'armory'],
      dragPhysics: { mass: 1.3, grabQuote: 'Gorące żelazo!' },
      visual: { svgKey: 'blacksmith', accent: '#fb923c', secondary: '#431407', badge: 'KUŹNIA', weaponStyle: 'forge_hammer' }
    },
    {
      id: 'treasurer',
      name: 'Mincerz i Skarbnik',
      title: 'Zarządca Mennicy',
      description: 'Obsługuje mennice oraz targowiska, podnosząc przychód Koron i obniżając koszt przesunięcia fali.',
      category: CATEGORIES.CIVIL,
      role: ROLES.TREASURER,
      tier: 2,
      nextTierId: null,
      recruitCost: { crowns: 110, wood: 15, stone: 20, ore: 4 },
      trainTimeSec: 16,
      unlockRequirement: { wave: 2, totalCrowns: 280, requiredBuilding: 'mint_basic' },
      foodPerMin: 1.2,
      waterNeed: 0.6,
      bedSlots: 1,
      hp: 85,
      armor: 4,
      atk: 6,
      moveSpeed: 1.0,
      workSpeed: 1.55,
      carryCap: 12,
      auraRadius: 4.5,
      auraBonus: 0.18,
      preferredStations: ['mint_basic', 'mint_royal', 'market_stall', 'treasury_vault'],
      dragPhysics: { grabQuote: 'Moja sakiewka!' },
      visual: { svgKey: 'treasurer', accent: '#eab308', secondary: '#422006', badge: 'FINANSE', weaponStyle: 'ledger' }
    },
    {
      id: 'medic',
      name: 'Zielarz Polowy',
      title: 'Medyk Kolonii',
      description: 'Opatruje rannych żołnierzy na murach oraz za bramą, przyspieszając regenerację HP między falami i w trakcie walki.',
      category: CATEGORIES.CIVIL,
      role: ROLES.MEDIC,
      tier: 2,
      nextTierId: null,
      recruitCost: { crowns: 90, wood: 18, food: 12 },
      trainTimeSec: 17,
      unlockRequirement: { wave: 3, totalCrowns: 360 },
      foodPerMin: 1.15,
      waterNeed: 0.9,
      bedSlots: 1,
      hp: 95,
      armor: 5,
      atk: 5,
      range: 3.5,
      moveSpeed: 1.08,
      workSpeed: 1.4,
      healPerSec: 9.5,
      auraRadius: 4.5,
      preferredStations: ['infirmary', 'barracks', 'king_throne'],
      combatPostures: [POSTURES.HOLD_WALL, POSTURES.ESCORT_KING, POSTURES.WORK_FOCUS],
      defaultPosture: POSTURES.HOLD_WALL,
      dragPhysics: { grabQuote: 'Stłuczesz fiolki!' },
      visual: { svgKey: 'medic', accent: '#38bdf8', secondary: '#0c4a6e', badge: 'MEDYK', weaponStyle: 'satchel' }
    }
  ];

  // -------------------------------------------------------------------------
  // [04] KATALOG JEDNOSTEK WOJSKOWYCH I ŚCIEŻEK AWANSU
  // -------------------------------------------------------------------------
  const INITIAL_MILITARY_UNITS = [
    {
      id: 'pikeman',
      name: 'Pikinier',
      title: 'Piechota Pierwszej Linii',
      description: 'Tani i wytrzymały obrońca bram. Zatrzymuje niszczycieli murów i zrzuca drabiniarzy ze szczytu.',
      category: CATEGORIES.MILITARY,
      role: ROLES.DEFENDER,
      tier: 1,
      nextTierId: 'halberdier',
      upgradeCost: { crowns: 85, wood: 16, ore: 6 },
      recruitCost: { crowns: 42, wood: 12, ore: 2 },
      trainTimeSec: 13,
      foodPerMin: 1.3,
      waterNeed: 0.65,
      bedSlots: 1,
      hp: 165,
      armor: 14,
      atk: 20,
      atkSpeed: 1.05,
      range: 1.7,
      moveSpeed: 0.98,
      workSpeed: 0.35,
      preferredStations: ['barracks', 'gate_wood', 'wall_stone'],
      targetPriorities: ['climber', 'demolisher', 'nearest'],
      dragPhysics: { mass: 1.15, grabQuote: 'Pika w górę!' },
      visual: { svgKey: 'pikeman', accent: '#60a5fa', secondary: '#1e3a8a', badge: 'STRAŻ', weaponStyle: 'pike' }
    },
    {
      id: 'halberdier',
      name: 'Halabardzista Króla',
      title: 'Ciężka Piechota',
      description: 'Przebija pancerze oblężników i zadaje obrażenia obszarowe na krótkim dystansie przy wyłomie w murze.',
      category: CATEGORIES.MILITARY,
      role: ROLES.DEFENDER,
      tier: 2,
      nextTierId: 'royal_vanguard',
      upgradeCost: { crowns: 170, wood: 20, stone: 18, ore: 14 },
      recruitCost: { crowns: 120, wood: 18, ore: 10 },
      trainTimeSec: 22,
      unlockRequirement: { wave: 3, totalCrowns: 460, requiredBuilding: 'barracks' },
      foodPerMin: 1.65,
      waterNeed: 0.75,
      bedSlots: 1,
      hp: 265,
      armor: 26,
      atk: 38,
      atkSpeed: 0.95,
      range: 1.9,
      splashRadius: 0.85,
      moveSpeed: 0.96,
      workSpeed: 0.4,
      preferredStations: ['barracks', 'gate_heavy', 'wall_reinforced'],
      targetPriorities: ['demolisher', 'armored', 'nearest'],
      dragPhysics: { mass: 1.35, grabQuote: 'Ciężka zbroja, Panie!' },
      visual: { svgKey: 'halberdier', accent: '#3b82f6', secondary: '#172554', badge: 'ELITA', weaponStyle: 'halberd' }
    },
    {
      id: 'royal_vanguard',
      name: 'Gwardia Tronowa',
      title: 'Osobista Straż Króla',
      description: 'Najwyższa ranga piechoty. Nie cofa się przed niczym, podnosi morale pobliskich obrońców i rozbija tarany.',
      category: CATEGORIES.MILITARY,
      role: ROLES.DEFENDER,
      tier: 3,
      nextTierId: null,
      recruitCost: { crowns: 260, stone: 30, ore: 24 },
      trainTimeSec: 32,
      unlockRequirement: { wave: 6, totalCrowns: 1250, requiredBuilding: 'armory' },
      foodPerMin: 2.1,
      waterNeed: 0.85,
      bedSlots: 1,
      hp: 420,
      armor: 44,
      atk: 62,
      atkSpeed: 1.05,
      range: 2.1,
      splashRadius: 1.15,
      moveSpeed: 1.04,
      workSpeed: 0.45,
      auraRadius: 4.5,
      auraBonus: 0.16,
      fleeHpRatio: 0.0,
      preferredStations: ['king_throne', 'gate_heavy', 'armory'],
      targetPriorities: ['demolisher', 'boss', 'nearest'],
      dragPhysics: { mass: 1.6, panicOnGrab: false, grabQuote: 'Dla Korony!' },
      visual: { svgKey: 'vanguard', accent: '#eab308', secondary: '#713f12', badge: 'KORONA', weaponStyle: 'greatsword' }
    },
    {
      id: 'archer',
      name: 'Łucznik Murów',
      title: 'Strzelec z Blanków',
      description: 'Zyskuje bonus zasięgu z wysokości murów i wież. Świetnie eliminuje pływaków w fosie oraz drabiniarzy.',
      category: CATEGORIES.MILITARY,
      role: ROLES.DEFENDER,
      tier: 1,
      nextTierId: 'crossbowman',
      upgradeCost: { crowns: 95, wood: 24, ore: 5 },
      recruitCost: { crowns: 48, wood: 20 },
      trainTimeSec: 14,
      foodPerMin: 1.2,
      waterNeed: 0.6,
      bedSlots: 1,
      hp: 110,
      armor: 7,
      atk: 24,
      atkSpeed: 1.18,
      range: 8.0,
      projectileType: 'arrow',
      moveSpeed: 1.06,
      workSpeed: 0.3,
      preferredStations: ['tower_archer', 'wall_battlement', 'barracks'],
      targetPriorities: ['swimmer', 'climber', 'nearest'],
      dragPhysics: { mass: 0.95, grabQuote: 'Kołczan się wysypie!' },
      visual: { svgKey: 'archer', accent: '#2dd4bf', secondary: '#134e4a', badge: 'ŁUCZNIK', weaponStyle: 'bow' }
    },
    {
      id: 'crossbowman',
      name: 'Kusznik Oblężniczy',
      title: 'Przebijacz Tarcz',
      description: 'Ciężkie bełty ignorują część pancerza niszczycieli murów i taranów na dużym dystansie.',
      category: CATEGORIES.MILITARY,
      role: ROLES.DEFENDER,
      tier: 2,
      nextTierId: 'royal_marksman',
      upgradeCost: { crowns: 185, wood: 30, ore: 16 },
      recruitCost: { crowns: 135, wood: 28, ore: 12 },
      trainTimeSec: 23,
      unlockRequirement: { wave: 4, totalCrowns: 680, requiredBuilding: 'tower_archer' },
      foodPerMin: 1.5,
      waterNeed: 0.7,
      bedSlots: 1,
      hp: 165,
      armor: 18,
      atk: 48,
      atkSpeed: 0.82,
      range: 9.8,
      projectileType: 'heavy_bolt',
      moveSpeed: 0.94,
      workSpeed: 0.35,
      preferredStations: ['tower_archer', 'tower_crossbow', 'wall_battlement'],
      targetPriorities: ['armored', 'demolisher', 'nearest'],
      dragPhysics: { mass: 1.1, grabQuote: 'Bełt naciągnięty, uważaj!' },
      visual: { svgKey: 'crossbowman', accent: '#14b8a6', secondary: '#0f3d38', badge: 'KUSZNIK', weaponStyle: 'crossbow' }
    },
    {
      id: 'royal_marksman',
      name: 'Strzelec Królewski',
      title: 'Elitarny Snajper Wież',
      description: 'Największy zasięg w kolonii. Poluje na wrogich inżynierów, podkopywaczy przy wejściu do tuneli oraz dowódców fal.',
      category: CATEGORIES.MILITARY,
      role: ROLES.DEFENDER,
      tier: 3,
      nextTierId: null,
      recruitCost: { crowns: 235, wood: 36, ore: 18 },
      trainTimeSec: 30,
      unlockRequirement: { wave: 7, totalCrowns: 1500, requiredBuilding: 'tower_crossbow' },
      foodPerMin: 1.85,
      waterNeed: 0.75,
      bedSlots: 1,
      hp: 210,
      armor: 22,
      atk: 78,
      atkSpeed: 0.9,
      range: 12.2,
      projectileType: 'piercing_bolt',
      moveSpeed: 1.02,
      workSpeed: 0.35,
      preferredStations: ['tower_crossbow', 'tower_ballista'],
      targetPriorities: ['tunneler', 'climber', 'boss', 'nearest'],
      dragPhysics: { mass: 1.05, panicOnGrab: false, grabQuote: 'Mierzę w cel!' },
      visual: { svgKey: 'marksman', accent: '#06b6d4', secondary: '#164e63', badge: 'SNAJPER', weaponStyle: 'long_crossbow' }
    },
    {
      id: 'tunnel_warden',
      name: 'Strażnik Podziemi',
      title: 'Kontr-Podkopywacz',
      description: 'Specjalista od walki w wąskich szybach. Z łatwością wykrywa i zatrzymuje wrogich podkopywaczy pod fundamentami murów.',
      category: CATEGORIES.MILITARY,
      role: ROLES.DEFENDER,
      tier: 2,
      nextTierId: null,
      recruitCost: { crowns: 105, wood: 14, stone: 14, ore: 10 },
      trainTimeSec: 19,
      unlockRequirement: { wave: 3, totalCrowns: 420 },
      foodPerMin: 1.45,
      waterNeed: 0.75,
      bedSlots: 1,
      hp: 230,
      armor: 24,
      atk: 34,
      atkSpeed: 1.15,
      range: 1.6,
      moveSpeed: 1.02,
      workSpeed: 1.15,
      mineDetectRadius: 6.0,
      tunnelBonus: 2.0,
      defaultPosture: POSTURES.GUARD_TUNNEL,
      preferredStations: ['mine_shaft', 'underground_post'],
      targetPriorities: ['tunneler', 'nearest'],
      dragPhysics: { mass: 1.25, grabQuote: 'Słyszę kilofy pod murem!' },
      visual: { svgKey: 'tunnel_warden', accent: '#818cf8', secondary: '#1e1b4b', badge: 'TUNEL', weaponStyle: 'short_spear' }
    },
    {
      id: 'siege_engineer',
      name: 'Inżynier Machin',
      title: 'Obsługa Katapult i Balist',
      description: 'Obsługuje ciężkie machiny obronne na murach, a poza falą automatycznie wspiera naprawy i ulepszenia fortyfikacji.',
      category: CATEGORIES.MILITARY,
      role: ROLES.ENGINEER,
      tier: 2,
      nextTierId: null,
      recruitCost: { crowns: 155, wood: 30, stone: 20, ore: 12 },
      trainTimeSec: 25,
      unlockRequirement: { wave: 5, totalCrowns: 880, requiredBuilding: 'siege_workshop' },
      foodPerMin: 1.55,
      waterNeed: 0.7,
      bedSlots: 1,
      hp: 175,
      armor: 16,
      atk: 32,
      atkSpeed: 0.85,
      range: 6.0,
      projectileType: 'fire_flask',
      splashRadius: 1.4,
      moveSpeed: 0.95,
      workSpeed: 1.6,
      autoRepairAfterWave: true,
      preferredStations: ['tower_ballista', 'catapult_mount', 'siege_workshop'],
      targetPriorities: ['demolisher', 'cluster', 'nearest'],
      dragPhysics: { mass: 1.15, grabQuote: 'Ostrożnie ze smołą!' },
      visual: { svgKey: 'engineer', accent: '#c084fc', secondary: '#3b0764', badge: 'MACHINY', weaponStyle: 'wrench' }
    }
  ];

  // -------------------------------------------------------------------------
  // [05] KATALOG NAJEMNIKÓW (KONTRAKTY CZASOWE + WSPARCIE PO FALI)
  // -------------------------------------------------------------------------
  const INITIAL_MERCENARIES = [
    {
      id: 'merc_iron_vanguard',
      name: 'Najemnik: Żelazna Kompania',
      title: 'Interwencyjny Tarczownik',
      description: 'Dostępny do natychmiastowego wynajęcia nawet podczas fali. Zatyka wyłomy, a po bitwie pomaga budować i naprawiać mury.',
      category: CATEGORIES.MERCENARY,
      role: ROLES.DEFENDER,
      tier: 2,
      recruitCost: { crowns: 125 },
      trainTimeSec: 1,
      foodPerMin: 0.5,
      waterNeed: 0.2,
      bedSlots: 0,
      hp: 320,
      armor: 28,
      atk: 46,
      atkSpeed: 1.05,
      range: 1.9,
      splashRadius: 0.9,
      moveSpeed: 1.18,
      workSpeed: 1.35,
      targetPriorities: ['demolisher', 'nearest'],
      contract: {
        durationSec: 180,
        gameHoursLabel: '6 godz.',
        allowDuringWave: true,
        instantSpawn: true,
        postWaveRoles: [ROLES.BUILDER, ROLES.DEFENDER],
        postWaveWorkMult: 1.35,
        extendCostMult: 0.8,
        bannerColor: '#f43f5e',
        specialtyDesc: 'Po walce pomaga robotnikom w stawianiu i naprawie fortyfikacji.'
      },
      dragPhysics: { mass: 1.35, panicOnGrab: false, grabQuote: 'Rzuć mnie prosto w wyłom!' },
      visual: { svgKey: 'merc_blade', accent: '#f43f5e', secondary: '#4c0519', badge: 'NAJEMNIK', weaponStyle: 'heavy_blade' }
    },
    {
      id: 'merc_crossbow_squad',
      name: 'Najemnik: Strzelcy z Południa',
      title: 'Najemny Kusznik',
      description: 'Szybkie wsparcie ogniowe w krytycznym momencie fali. Po bitwie pilnuje murów i wspiera zwiad na przedpolu.',
      category: CATEGORIES.MERCENARY,
      role: ROLES.DEFENDER,
      tier: 2,
      recruitCost: { crowns: 145 },
      trainTimeSec: 1,
      foodPerMin: 0.45,
      waterNeed: 0.2,
      bedSlots: 0,
      hp: 195,
      armor: 14,
      atk: 56,
      atkSpeed: 1.08,
      range: 10.4,
      projectileType: 'heavy_bolt',
      moveSpeed: 1.22,
      workSpeed: 1.0,
      targetPriorities: ['climber', 'swimmer', 'demolisher'],
      contract: {
        durationSec: 165,
        gameHoursLabel: '5.5 godz.',
        allowDuringWave: true,
        instantSpawn: true,
        postWaveRoles: [ROLES.DEFENDER, ROLES.LUMBERJACK],
        postWaveWorkMult: 1.15,
        extendCostMult: 0.82,
        bannerColor: '#e11d48',
        specialtyDesc: 'Po walce wzmacnia straż na wieżach i ścina drewno na przedpolu.'
      },
      dragPhysics: { mass: 1.05, panicOnGrab: false, grabQuote: 'Postaw mnie wysoko!' },
      visual: { svgKey: 'merc_marksman', accent: '#fb7185', secondary: '#881337', badge: 'NAJEMNIK', weaponStyle: 'crossbow' }
    },
    {
      id: 'merc_sapper_guild',
      name: 'Najemnik: Saperzy Kompanii',
      title: 'Ciężki Saper i Górnik',
      description: 'W trakcie fali niszczy podkopywaczy i rzuca ładunki ogniowe; po fali błyskawicznie kopie szyby i naprawia zniszczenia.',
      category: CATEGORIES.MERCENARY,
      role: ROLES.ENGINEER,
      tier: 2,
      recruitCost: { crowns: 165 },
      trainTimeSec: 1,
      foodPerMin: 0.55,
      waterNeed: 0.25,
      bedSlots: 0,
      hp: 250,
      armor: 20,
      atk: 42,
      atkSpeed: 0.92,
      range: 4.6,
      projectileType: 'fire_flask',
      splashRadius: 1.6,
      moveSpeed: 1.12,
      workSpeed: 1.75,
      mineDetectRadius: 5.5,
      tunnelBonus: 2.2,
      autoRepairAfterWave: true,
      targetPriorities: ['tunneler', 'demolisher', 'cluster'],
      contract: {
        durationSec: 210,
        gameHoursLabel: '7 godz.',
        allowDuringWave: true,
        instantSpawn: true,
        postWaveRoles: [ROLES.MINER, ROLES.BUILDER],
        postWaveWorkMult: 1.75,
        extendCostMult: 0.78,
        bannerColor: '#fb923c',
        specialtyDesc: 'Po walce błyskawicznie kopie podziemne tunele i reperuje mury.'
      },
      dragPhysics: { mass: 1.25, panicOnGrab: false, grabQuote: 'Nie upuść lontu!' },
      visual: { svgKey: 'merc_sapper', accent: '#f97316', secondary: '#431407', badge: 'NAJEMNIK', weaponStyle: 'bomb_pick' }
    },
    {
      id: 'merc_axes_of_north',
      name: 'Najemnik: Północni Rębacze',
      title: 'Szturmowiec i Drwal',
      description: 'Brutalna siła w walce wręcz przed bramą. Kiedy nie ma fali, wycina lasy i pomaga w zbiorach w rekordowym tempie.',
      category: CATEGORIES.MERCENARY,
      role: ROLES.LUMBERJACK,
      tier: 2,
      recruitCost: { crowns: 135 },
      trainTimeSec: 1,
      foodPerMin: 0.6,
      waterNeed: 0.25,
      bedSlots: 0,
      hp: 285,
      armor: 16,
      atk: 54,
      atkSpeed: 1.12,
      range: 1.7,
      moveSpeed: 1.2,
      workSpeed: 1.65,
      carryCap: 18,
      targetPriorities: ['climber', 'swimmer', 'nearest'],
      contract: {
        durationSec: 195,
        gameHoursLabel: '6.5 godz.',
        allowDuringWave: true,
        instantSpawn: true,
        postWaveRoles: [ROLES.LUMBERJACK, ROLES.FARMER, ROLES.BUILDER],
        postWaveWorkMult: 1.6,
        extendCostMult: 0.8,
        bannerColor: '#f59e0b',
        specialtyDesc: 'Po walce masowo pozyskuje drewno i pomaga w pracach polowych.'
      },
      dragPhysics: { mass: 1.3, panicOnGrab: false, grabQuote: 'Pokaż wroga albo drzewo!' },
      visual: { svgKey: 'merc_axe', accent: '#f59e0b', secondary: '#451a03', badge: 'NAJEMNIK', weaponStyle: 'battle_axe' }
    }
  ];

  // -------------------------------------------------------------------------
  // [06] KATALOG WARIANTÓW I SKÓREK DLC (OPCJONALNE DODATKI ZA KONSOLĘ)
  // -------------------------------------------------------------------------
  const INITIAL_DLC_VARIANTS = [
    {
      id: 'dlc_mine_sapper',
      name: 'Weteran Saperów',
      title: 'Specjalista od Min (DLC: Saper)',
      description: 'Opcjonalna jednostka odblokowywana za wysoki wynik w Saperze. Szybciej uzbraja miny lądowe na przedpolu i wykrywa podkopy.',
      category: CATEGORIES.DLC_VARIANT,
      role: ROLES.ENGINEER,
      tier: 2,
      recruitCost: { crowns: 130, wood: 16, ore: 10 },
      trainTimeSec: 20,
      unlockRequirement: { wave: 2, dlcKey: 'game_saper_master' },
      foodPerMin: 1.35,
      waterNeed: 0.65,
      bedSlots: 1,
      hp: 185,
      armor: 18,
      atk: 30,
      atkSpeed: 1.0,
      range: 4.2,
      projectileType: 'shrapnel_charge',
      splashRadius: 1.5,
      moveSpeed: 1.05,
      workSpeed: 1.55,
      mineDetectRadius: 7.0,
      canPlaceDlcMines: true,
      autoRepairAfterWave: true,
      preferredStations: ['trap_mine_saper', 'mine_shaft', 'siege_workshop'],
      targetPriorities: ['tunneler', 'demolisher', 'nearest'],
      dragPhysics: { mass: 1.15, panicOnGrab: false, grabQuote: 'Tu była flaga, nie mina!' },
      visual: {
        svgKey: 'dlc_sapper',
        accent: '#f97316',
        secondary: '#1e293b',
        badge: 'DLC SAPER',
        weaponStyle: 'mine_kit',
        allowedSkins: ['sapper_guild', 'default', 'iron_order']
      }
    },
    {
      id: 'dlc_royal_bannerman',
      name: 'Chorąży Dworu',
      title: 'Strażnik Sztandaru (DLC: Ranga)',
      description: 'Opcjonalny chorąży za wysoki poziom konta na stronie. Niesie sztandar królewski podnoszący morale, tempo prac i zapał w walce.',
      category: CATEGORIES.DLC_VARIANT,
      role: ROLES.DEFENDER,
      tier: 2,
      recruitCost: { crowns: 140, wood: 20, ore: 8 },
      trainTimeSec: 20,
      unlockRequirement: { wave: 2, dlcKey: 'rank_tier_3' },
      foodPerMin: 1.4,
      waterNeed: 0.7,
      bedSlots: 1,
      hp: 215,
      armor: 20,
      atk: 26,
      atkSpeed: 1.0,
      range: 1.8,
      moveSpeed: 1.04,
      workSpeed: 1.1,
      auraRadius: 6.5,
      auraBonus: 0.18,
      preferredStations: ['king_throne', 'barracks', 'wall_battlement'],
      targetPriorities: ['nearest'],
      dragPhysics: { mass: 1.15, panicOnGrab: false, grabQuote: 'Sztandar nie może upaść!' },
      visual: {
        svgKey: 'dlc_bannerman',
        accent: '#a78bfa',
        secondary: '#2e1065',
        badge: 'DLC RANGA',
        weaponStyle: 'banner',
        allowedSkins: ['royal_gold', 'card_noble', 'default']
      }
    }
  ];

  // -------------------------------------------------------------------------
  // [07] GENERATOR WEKTOROWYCH IKON I SYLWETEK SVG (ZERO EMOJI)
  // -------------------------------------------------------------------------
  function escXml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function buildWeaponSvg(weaponStyle, accent) {
    switch (weaponStyle) {
      case 'pike':
      case 'halberd':
      case 'short_spear':
        return `<line x1="25" y1="6" x2="25" y2="30" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round"/><polygon points="25,2 28.5,9 21.5,9" fill="${accent}"/>`;
      case 'greatsword':
      case 'heavy_blade':
        return `<line x1="25" y1="7" x2="25" y2="27" stroke="#e2e8f0" stroke-width="2.4" stroke-linecap="round"/><line x1="21" y1="22" x2="29" y2="22" stroke="${accent}" stroke-width="2.2" stroke-linecap="round"/>`;
      case 'bow':
        return `<path d="M23 9 C29 13 29 21 23 25" fill="none" stroke="${accent}" stroke-width="2" stroke-linecap="round"/><line x1="23" y1="9" x2="23" y2="25" stroke="#cbd5e1" stroke-width="1"/>`;
      case 'crossbow':
      case 'long_crossbow':
        return `<line x1="20" y1="18" x2="30" y2="18" stroke="#cbd5e1" stroke-width="2.2"/><path d="M27 12 C30 15 30 21 27 24" fill="none" stroke="${accent}" stroke-width="2"/>`;
      case 'pickaxe':
      case 'heavy_pick':
      case 'bomb_pick':
        return `<line x1="24" y1="11" x2="24" y2="28" stroke="#b45309" stroke-width="2"/><path d="M19 13 Q24 8 29 13" fill="none" stroke="#e2e8f0" stroke-width="2.2" stroke-linecap="round"/>`;
      case 'axe':
      case 'battle_axe':
        return `<line x1="25" y1="9" x2="25" y2="28" stroke="#b45309" stroke-width="2"/><path d="M25 10 L30 12 L29 18 L25 16 Z" fill="#e2e8f0"/>`;
      case 'hammer':
      case 'mallet':
      case 'forge_hammer':
        return `<line x1="25" y1="12" x2="25" y2="27" stroke="#b45309" stroke-width="2"/><rect x="21" y="9" width="8" height="4.5" rx="1" fill="#cbd5e1"/>`;
      case 'banner':
        return `<line x1="26" y1="4" x2="26" y2="30" stroke="#fde68a" stroke-width="2"/><polygon points="26,5 31,9 26,15" fill="${accent}"/>`;
      case 'mine_kit':
        return `<circle cx="25" cy="19" r="3.6" fill="#0f172a" stroke="${accent}" stroke-width="1.6"/><circle cx="25" cy="19" r="1.2" fill="${accent}"/>`;
      case 'satchel':
        return `<rect x="21" y="16" width="7" height="6" rx="1.5" fill="#f8fafc"/><path d="M24.5 17v4M22.5 19h4" stroke="#ef4444" stroke-width="1.5"/>`;
      case 'ledger':
        return `<rect x="21" y="15" width="7" height="9" rx="1" fill="${accent}" stroke="#fef08a" stroke-width="1"/>`;
      default:
        return `<line x1="25" y1="12" x2="25" y2="27" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round"/>`;
    }
  }

  function renderUnitSvg(unitId, options = {}) {
    const def = getUnit(unitId);
    if (!def) return '';
    const size = clampNum(options.size, 18, 96, 36);
    const skin = DLC_SKINS[options.skinId] || DLC_SKINS.default;
    const accent = escXml(skin.cloakColor || def.visual.accent);
    const trim = escXml(skin.trimColor || '#e2e8f0');
    const body = escXml(def.visual.secondary);
    const isMerc = def.category === CATEGORIES.MERCENARY;
    const weapon = buildWeaponSvg(def.visual.weaponStyle, accent);

    const helm = skin.helmStyle === 'crested'
      ? `<path d="M11 9 Q16 2 21 9 Z" fill="${trim}"/><circle cx="16" cy="11" r="4.4" fill="#e2e8f0" stroke="${trim}" stroke-width="1.2"/>`
      : (skin.helmStyle === 'goggled'
          ? `<circle cx="16" cy="11" r="4.5" fill="#475569"/><rect x="12.5" y="9.5" width="7" height="2.6" rx="1.2" fill="${accent}"/>`
          : `<circle cx="16" cy="11" r="4.4" fill="#fde68a"/><path d="M11.5 10 Q16 5.5 20.5 10 Z" fill="${isMerc ? '#f43f5e' : trim}"/>`);

    const mercMarker = isMerc
      ? `<polygon points="6,5 10,8 6,11" fill="${escXml(def.contract.bannerColor)}"/>`
      : '';

    return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">`
      + `<rect x="10.5" y="15.5" width="11" height="10.5" rx="3" fill="${body}" stroke="${accent}" stroke-width="1.6"/>`
      + `<path d="M10.5 17 L8 25 L11.5 25 Z" fill="${accent}" opacity="0.85"/>`
      + `<line x1="13.5" y1="26" x2="13.5" y2="30" stroke="#94a3b8" stroke-width="2.2" stroke-linecap="round"/>`
      + `<line x1="18.5" y1="26" x2="18.5" y2="30" stroke="#94a3b8" stroke-width="2.2" stroke-linecap="round"/>`
      + helm
      + weapon
      + mercMarker
      + `</svg>`;
  }

  // -------------------------------------------------------------------------
  // [08] FABRYKA INSTANCJI, EFEKTYWNE STATYSTYKI, AWANSE I CYKL CZASU
  // -------------------------------------------------------------------------
  let instanceCounter = 1;

  function pickName(def, rngFn) {
    const r = typeof rngFn === 'function' ? rngFn() : Math.random();
    const pool = def.category === CATEGORIES.MERCENARY ? MERCENARY_CALLSIGNS : COLONIST_NAMES;
    const idx = Math.floor(Math.max(0, Math.min(0.999999, r)) * pool.length);
    return pool[idx];
  }

  function calcXpToNext(def, level) {
    return Math.round(def.xpBase * Math.pow(def.xpGrowth, Math.max(0, level - 1)));
  }

  function calcLevelUpCost(def, level) {
    const mult = Math.pow(1.45, Math.max(0, level - 1));
    return {
      crowns: Math.round(def.levelUpCostBase.crowns * mult),
      wood:   Math.round(def.levelUpCostBase.wood * mult),
      stone:  Math.round(def.levelUpCostBase.stone * mult),
      ore:    Math.round(def.levelUpCostBase.ore * mult),
      food:   Math.round(def.levelUpCostBase.food * mult)
    };
  }

  function createUnitInstance(unitId, opts = {}) {
    const def = getUnit(unitId);
    if (!def) {
      throw new Error(`[${NAMESPACE}] Próba utworzenia nieistniejącej jednostki: "${unitId}".`);
    }

    const uid = opts.uid || `u_${Date.now().toString(36)}_${instanceCounter++}`;
    const level = clampNum(opts.level, 1, def.maxLevel, 1);
    const skinId = (opts.skinId && DLC_SKINS[opts.skinId]) ? opts.skinId : 'default';
    const x = Number.isFinite(opts.x) ? opts.x : 120;
    const y = Number.isFinite(opts.y) ? opts.y : 0;

    const inst = {
      uid,
      defId: def.id,
      displayName: opts.displayName ? String(opts.displayName) : pickName(def, opts.rng),
      role: opts.role && Object.values(ROLES).indexOf(opts.role) >= 0 ? opts.role : def.role,
      posture: opts.posture && POSTURE_LABELS[opts.posture] ? opts.posture : def.behavior.defaultPosture,
      level,
      xp: Math.max(0, Number(opts.xp) || 0),
      xpNext: calcXpToNext(def, level),
      hp: 0,
      maxHp: 0,
      morale: clampNum(opts.morale, def.needs.moraleFloor, 1.0, def.needs.moraleBase),
      hunger: clampNum(opts.hunger, 0, 1.0, 0.0), // 0 = najedzony, 1 = głoduje
      thirst: clampNum(opts.thirst, 0, 1.0, 0.0),
      bedId: opts.bedId || null,
      workplaceId: opts.workplaceId || null,
      workplaceLabel: opts.workplaceLabel || 'Wolny przydział',
      assignedTaskId: opts.assignedTaskId || null,
      skinId,
      state: UNIT_STATES.IDLE,
      facing: 1, // 1 = w prawo (ku wrogom), -1 = w lewo (ku Królowi)
      x,
      y,
      vx: 0,
      vy: 0,
      gridX: Math.round(x),
      gridY: Math.round(y),
      contractRemainingSec: def.contract ? clampNum(opts.contractRemainingSec, 0, 7200, def.contract.durationSec) : null,
      contractTotalSec: def.contract ? def.contract.durationSec : null,
      dragState: {
        isGrabbed: false,
        angle: 0,
        angularVel: 0,
        releasedAtSec: 0,
        snapTimerSec: 0,
        peakHeightY: y,
        lastQuote: ''
      },
      lifetime: {
        kills: 0,
        blocksBuilt: 0,
        resourcesGathered: 0,
        damageDealt: 0,
        ageSec: 0
      }
    };

    const eff = computeEffectiveStats(inst, { waterEnabled: true });
    inst.maxHp = eff.maxHp;
    inst.hp = Number.isFinite(opts.hp) ? Math.min(eff.maxHp, Math.max(1, opts.hp)) : eff.maxHp;

    return inst;
  }

  function computeEffectiveStats(inst, env = {}) {
    const def = getUnit(inst.defId);
    if (!def) return null;

    const lvlDelta = Math.max(0, (inst.level || 1) - 1);
    const maxHp = Math.round(def.stats.hp * (1 + lvlDelta * def.levelScaling.hpPerLevel));
    let armor = def.stats.armor + lvlDelta * def.levelScaling.armorPerLevel;
    let atk = def.stats.atk * (1 + lvlDelta * def.levelScaling.atkPerLevel);
    let workSpeed = def.stats.workSpeed * (1 + lvlDelta * def.levelScaling.workPerLevel);
    let moveSpeed = def.stats.moveSpeed;
    let range = def.stats.range;

    // Kary z potrzeb (Colony Survival): głód, brak łóżka, brak wody w generatorze świata
    let efficiency = 0.65 + clampNum(inst.morale, 0.1, 1.0, 0.85) * 0.45;
    if (inst.hunger >= 0.75) {
      efficiency *= (1 - def.needs.starvationPenalty);
    } else if (inst.hunger >= 0.45) {
      efficiency *= (1 - def.needs.starvationPenalty * 0.4);
    }

    if (def.needs.bedSlots > 0 && !inst.bedId) {
      efficiency *= (1 - def.needs.noBedPenalty);
    }

    if (env.waterEnabled === false && def.needs.waterNeed > 0.5) {
      // Konsekwencja wyłączenia wody w generatorze świata
      workSpeed *= 0.84;
      efficiency *= 0.94;
    }

    // Premia najemnika w pracach cywilnych po zakończeniu fali
    if (def.contract && !env.isWaveActive && def.contract.postWaveRoles.indexOf(inst.role) >= 0) {
      workSpeed *= def.contract.postWaveWorkMult;
    }

    // Premie z postawy bojowej i wysokości muru
    if (inst.posture === POSTURES.HOLD_WALL) {
      armor *= 1.15;
      if (env.elevationBonus > 0 && range >= 4) {
        range += Math.min(3.5, env.elevationBonus * 0.45);
      }
    } else if (inst.posture === POSTURES.SALLY_OUT) {
      atk *= 1.14;
      moveSpeed *= 1.12;
      armor *= 0.92;
    } else if (inst.posture === POSTURES.ESCORT_KING) {
      armor *= 1.2;
      atk *= 1.08;
    }

    // Zewnętrzne aury (kowal, chorąży, piekarz)
    if (Number.isFinite(env.auraArmorBonus) && env.auraArmorBonus > 0) {
      armor *= (1 + env.auraArmorBonus);
    }
    if (Number.isFinite(env.auraWorkBonus) && env.auraWorkBonus > 0) {
      workSpeed *= (1 + env.auraWorkBonus);
    }
    if (Number.isFinite(env.auraAtkBonus) && env.auraAtkBonus > 0) {
      atk *= (1 + env.auraAtkBonus);
    }

    return {
      maxHp,
      armor: Math.round(armor * 10) / 10,
      atk: Math.round(atk * efficiency * 10) / 10,
      atkSpeed: Math.round(def.stats.atkSpeed * (0.85 + efficiency * 0.15) * 100) / 100,
      range: Math.round(range * 10) / 10,
      moveSpeed: Math.round(moveSpeed * (0.8 + efficiency * 0.2) * 100) / 100,
      workSpeed: Math.round(workSpeed * efficiency * 100) / 100,
      carryCap: Math.round(def.stats.carryCap * (1 + lvlDelta * 0.15)),
      efficiencyPct: Math.round(efficiency * 100)
    };
  }

  function hasResources(stock, cost) {
    if (!stock || !cost) return false;
    return (Number(stock.crowns) || 0) >= cost.crowns
      && (Number(stock.wood) || 0) >= cost.wood
      && (Number(stock.stone) || 0) >= cost.stone
      && (Number(stock.ore) || 0) >= cost.ore
      && (Number(stock.food) || 0) >= cost.food;
  }

  function spendResources(stock, cost) {
    if (!hasResources(stock, cost)) return false;
    stock.crowns = Math.max(0, (stock.crowns || 0) - cost.crowns);
    stock.wood   = Math.max(0, (stock.wood || 0) - cost.wood);
    stock.stone  = Math.max(0, (stock.stone || 0) - cost.stone);
    stock.ore    = Math.max(0, (stock.ore || 0) - cost.ore);
    stock.food   = Math.max(0, (stock.food || 0) - cost.food);
    return true;
  }

  function grantUnitXp(inst, amount, env = {}) {
    const def = getUnit(inst.defId);
    if (!def || inst.state === UNIT_STATES.DEAD) return { leveledUp: false, levelsGained: 0 };
    const gain = Math.max(0, Number(amount) || 0);
    inst.xp += gain;

    let levelsGained = 0;
    while (inst.level < def.maxLevel && inst.xp >= inst.xpNext) {
      inst.xp -= inst.xpNext;
      inst.level += 1;
      inst.xpNext = calcXpToNext(def, inst.level);
      levelsGained += 1;
      const eff = computeEffectiveStats(inst, env);
      const hpDiff = Math.max(0, eff.maxHp - inst.maxHp);
      inst.maxHp = eff.maxHp;
      inst.hp = Math.min(inst.maxHp, inst.hp + hpDiff + Math.round(inst.maxHp * 0.15));
    }

    if (inst.level >= def.maxLevel) {
      inst.xp = Math.min(inst.xp, inst.xpNext);
    }

    return { leveledUp: levelsGained > 0, levelsGained };
  }

  function upgradeUnitLevel(inst, stock, env = {}) {
    const def = getUnit(inst.defId);
    if (!def) return { ok: false, reason: 'Nieznana definicja jednostki.' };
    if (env.isWaveActive) return { ok: false, reason: 'Podczas aktywnej fali szkolenie i awanse są zablokowane.' };
    if (inst.level >= def.maxLevel) return { ok: false, reason: 'Jednostka osiągnęła maksymalny poziom tej rangi.' };

    const cost = calcLevelUpCost(def, inst.level);
    if (!spendResources(stock, cost)) {
      return { ok: false, reason: 'Za mało surowców lub Koron na ulepszenie poziomu.', cost };
    }

    inst.level += 1;
    inst.xp = 0;
    inst.xpNext = calcXpToNext(def, inst.level);
    const eff = computeEffectiveStats(inst, env);
    inst.maxHp = eff.maxHp;
    inst.hp = eff.maxHp;
    inst.morale = Math.min(1.0, inst.morale + 0.08);

    return { ok: true, newLevel: inst.level, cost };
  }

  function promoteUnitTier(inst, stock, progress = {}, env = {}) {
    const curDef = getUnit(inst.defId);
    if (!curDef || !curDef.nextTierId) {
      return { ok: false, reason: 'Ta jednostka nie ma kolejnej rangi awansu.' };
    }
    if (env.isWaveActive) {
      return { ok: false, reason: 'Podczas aktywnej fali nie można przeprowadzać awansu rangi.' };
    }

    const nextDef = getUnit(curDef.nextTierId);
    if (!nextDef) {
      return { ok: false, reason: 'Docelowa ranga awansu nie istnieje w katalogu.' };
    }
    if (!isUnlocked(nextDef.id, progress)) {
      return { ok: false, reason: 'Kolejna ranga nie została jeszcze odblokowana przez postęp kolonii.' };
    }
    if (!spendResources(stock, curDef.upgradeCost)) {
      return { ok: false, reason: 'Brakuje surowców lub Koron na awans jednostki.', cost: curDef.upgradeCost };
    }

    const prevId = inst.defId;
    inst.defId = nextDef.id;
    inst.role = nextDef.role;
    inst.level = 1;
    inst.xp = 0;
    inst.xpNext = calcXpToNext(nextDef, 1);
    inst.posture = nextDef.behavior.defaultPosture;

    const eff = computeEffectiveStats(inst, env);
    inst.maxHp = eff.maxHp;
    inst.hp = eff.maxHp;
    inst.morale = Math.min(1.0, inst.morale + 0.14);

    if (nextDef.hooks.onPromote) {
      nextDef.hooks.onPromote(inst, prevId);
    }

    return { ok: true, fromId: prevId, toId: nextDef.id, cost: curDef.upgradeCost };
  }

  function assignUnitRole(inst, newRole, env = {}) {
    const def = getUnit(inst.defId);
    if (!def) return { ok: false, reason: 'Nieznana jednostka.' };
    if (env.isWaveActive) return { ok: false, reason: 'Zmiana przydziału ról jest zablokowana podczas fali.' };
    if (!ROLE_META[newRole]) return { ok: false, reason: 'Nieprawidłowa rola.' };

    // Najemnicy mogą pracować wyłącznie w rolach ze swojego kontraktu
    if (def.contract && def.contract.postWaveRoles.indexOf(newRole) === -1 && newRole !== def.role) {
      return { ok: false, reason: 'Ten najemnik nie wykonuje wybranej pracy poza kontraktem.' };
    }

    inst.role = newRole;
    inst.workplaceId = null;
    inst.workplaceLabel = `Oczekuje (${ROLE_META[newRole].label})`;
    return { ok: true, role: newRole };
  }

  function tickUnitNeedsAndContract(inst, dtSec, env = {}) {
    const def = getUnit(inst.defId);
    if (!def || inst.state === UNIT_STATES.DEAD) return { expired: false, ateFood: 0 };

    const dt = Math.max(0, Number(dtSec) || 0);
    inst.lifetime.ageSec += dt;

    // 1. Odliczanie kontraktu najemnika w czasie rzeczywistym
    if (def.contract && inst.contractRemainingSec !== null) {
      inst.contractRemainingSec = Math.max(0, inst.contractRemainingSec - dt);
      if (inst.contractRemainingSec <= 0) {
        return { expired: true, ateFood: 0, reason: 'contract_ended' };
      }
    }

    // 2. Konsumpcja żywności i wpływ na głód/morale (Colony Survival)
    const foodRateSec = def.needs.foodPerMin / 60;
    const neededFood = foodRateSec * dt;
    let ateFood = 0;

    if (neededFood > 0 && env.foodSupply && typeof env.consumeFood === 'function') {
      ateFood = env.consumeFood(neededFood);
    } else if (neededFood > 0 && env.stock && Number(env.stock.food) >= neededFood) {
      env.stock.food -= neededFood;
      ateFood = neededFood;
    }

    if (neededFood > 0) {
      const ratio = ateFood / neededFood;
      if (ratio >= 0.99) {
        inst.hunger = Math.max(0, inst.hunger - dt * 0.045);
      } else {
        inst.hunger = Math.min(1.0, inst.hunger + dt * 0.022 * (1 - ratio));
      }
    }

    // 3. Morale zależne od łóżka, jedzenia i braku wody
    let moraleTarget = def.needs.moraleBase;
    if (def.needs.bedSlots > 0 && !inst.bedId) moraleTarget -= 0.24;
    if (inst.hunger > 0.5) moraleTarget -= inst.hunger * 0.35;
    if (env.waterEnabled === false && def.needs.waterNeed > 0.5) moraleTarget -= 0.1;
    if (Number.isFinite(env.moraleBonus)) moraleTarget += env.moraleBonus;

    moraleTarget = clampNum(moraleTarget, def.needs.moraleFloor, 1.0, def.needs.moraleBase);
    inst.morale += (moraleTarget - inst.morale) * Math.min(1, dt * 0.15);

    // 4. Powolna regeneracja poza falą, gdy jednostka jest najedzona i ma łóżko
    if (!env.isWaveActive && inst.hunger < 0.35 && inst.hp < inst.maxHp) {
      const regen = (inst.bedId ? 1.8 : 0.6) * dt;
      inst.hp = Math.min(inst.maxHp, inst.hp + regen);
    }

    if (def.hooks.onTick) {
      def.hooks.onTick(inst, dt, env);
    }

    return { expired: false, ateFood };
  }

  // -------------------------------------------------------------------------
  // [09] MODEL WIDOKU POD MENU INTERAKCJI I SERIALIZACJA POD SAVE/LOAD
  // -------------------------------------------------------------------------
  function buildInspectorViewModel(inst, context = {}) {
    const def = getUnit(inst.defId);
    if (!def) return null;

    const eff = computeEffectiveStats(inst, context);
    const nextTier = def.nextTierId ? getUnit(def.nextTierId) : null;
    const levelCost = inst.level < def.maxLevel ? calcLevelUpCost(def, inst.level) : null;
    const isWave = Boolean(context.isWaveActive);
    const stock = context.stock || {};
    const progress = context.progress || {};

    return {
      uid: inst.uid,
      defId: def.id,
      name: inst.displayName,
      className: def.name,
      title: def.title,
      description: def.description,
      category: def.category,
      badge: def.visual.badge,
      accent: def.visual.accent,
      svgHtml: renderUnitSvg(def.id, { size: 52, skinId: inst.skinId }),
      role: inst.role,
      roleLabel: ROLE_META[inst.role] ? ROLE_META[inst.role].label : inst.role,
      workplaceId: inst.workplaceId,
      workplaceLabel: inst.workplaceLabel,
      posture: inst.posture,
      postureLabel: POSTURE_LABELS[inst.posture] || inst.posture,
      availablePostures: def.behavior.combatPostures.map((p) => ({ id: p, label: POSTURE_LABELS[p] || p })),
      level: inst.level,
      maxLevel: def.maxLevel,
      xp: Math.round(inst.xp),
      xpNext: inst.xpNext,
      hp: Math.round(inst.hp),
      maxHp: eff.maxHp,
      moralePct: Math.round(inst.morale * 100),
      hungerPct: Math.round(inst.hunger * 100),
      hasBed: def.needs.bedSlots === 0 || Boolean(inst.bedId),
      needsBed: def.needs.bedSlots > 0,
      stats: eff,
      contract: def.contract ? {
        remainingSec: Math.ceil(inst.contractRemainingSec || 0),
        totalSec: inst.contractTotalSec || def.contract.durationSec,
        specialtyDesc: def.contract.specialtyDesc,
        postWaveRoles: def.contract.postWaveRoles.map((r) => ROLE_META[r] ? ROLE_META[r].label : r)
      } : null,
      actions: {
        canLevelUp: !isWave && Boolean(levelCost) && hasResources(stock, levelCost),
        levelUpCost: levelCost,
        canPromote: !isWave && Boolean(nextTier) && isUnlocked(nextTier.id, progress) && hasResources(stock, def.upgradeCost),
        nextTierName: nextTier ? nextTier.name : null,
        promoteCost: nextTier ? def.upgradeCost : null,
        canSwitchRole: !isWave,
        canGrabPhysically: !isWave && def.dragPhysics.grabbable,
        lockedByWave: isWave
      },
      lifetime: Object.assign({}, inst.lifetime)
    };
  }

  function serializeInstance(inst) {
    return {
      v: SCHEMA_VERSION,
      uid: inst.uid,
      defId: inst.defId,
      displayName: inst.displayName,
      role: inst.role,
      posture: inst.posture,
      level: inst.level,
      xp: inst.xp,
      hp: inst.hp,
      morale: inst.morale,
      hunger: inst.hunger,
      thirst: inst.thirst,
      bedId: inst.bedId,
      workplaceId: inst.workplaceId,
      workplaceLabel: inst.workplaceLabel,
      assignedTaskId: inst.assignedTaskId,
      skinId: inst.skinId,
      state: inst.state === UNIT_STATES.GRABBED ? UNIT_STATES.IDLE : inst.state,
      facing: inst.facing,
      x: inst.x,
      y: inst.y,
      gridX: inst.gridX,
      gridY: inst.gridY,
      contractRemainingSec: inst.contractRemainingSec,
      lifetime: Object.assign({}, inst.lifetime)
    };
  }

  function deserializeInstance(raw, env = {}) {
    if (!raw || typeof raw !== 'object' || !getUnit(raw.defId)) return null;
    const inst = createUnitInstance(raw.defId, {
      uid: raw.uid,
      displayName: raw.displayName,
      role: raw.role,
      posture: raw.posture,
      level: raw.level,
      xp: raw.xp,
      hp: raw.hp,
      morale: raw.morale,
      hunger: raw.hunger,
      thirst: raw.thirst,
      bedId: raw.bedId,
      workplaceId: raw.workplaceId,
      workplaceLabel: raw.workplaceLabel,
      assignedTaskId: raw.assignedTaskId,
      skinId: raw.skinId,
      x: raw.x,
      y: raw.y,
      contractRemainingSec: raw.contractRemainingSec
    });
    if (raw.state && Object.values(UNIT_STATES).indexOf(raw.state) >= 0) {
      inst.state = raw.state;
    }
    inst.facing = raw.facing === -1 ? -1 : 1;
    if (Number.isFinite(raw.gridX)) inst.gridX = raw.gridX;
    if (Number.isFinite(raw.gridY)) inst.gridY = raw.gridY;
    if (raw.lifetime && typeof raw.lifetime === 'object') {
      inst.lifetime = Object.assign(inst.lifetime, raw.lifetime);
    }
    const eff = computeEffectiveStats(inst, env);
    inst.maxHp = eff.maxHp;
    inst.hp = Math.min(inst.maxHp, Math.max(1, Number(raw.hp) || inst.maxHp));
    return inst;
  }

  // -------------------------------------------------------------------------
  // [10] REJESTR GLOBALNY window.KoloniaJednostki I PUBLICZNE API
  // -------------------------------------------------------------------------
  const registry = new Map();

  function registerUnit(raw, fallbackCategory) {
    const entry = normalizeEntry(raw, fallbackCategory);
    registry.set(entry.id, entry);
    return entry;
  }

  function registerMany(list, fallbackCategory) {
    if (!Array.isArray(list)) return [];
    return list.map((item) => registerUnit(item, fallbackCategory));
  }

  registerMany(INITIAL_CIVIL_UNITS, CATEGORIES.CIVIL);
  registerMany(INITIAL_MILITARY_UNITS, CATEGORIES.MILITARY);
  registerMany(INITIAL_MERCENARIES, CATEGORIES.MERCENARY);
  registerMany(INITIAL_DLC_VARIANTS, CATEGORIES.DLC_VARIANT);

  function getUnit(id) {
    return registry.get(id) || null;
  }

  function listUnits(filter = {}) {
    const all = Array.from(registry.values());
    if (!filter || typeof filter !== 'object') return all;
    return all.filter((u) => {
      if (filter.category && u.category !== filter.category) return false;
      if (filter.role && u.role !== filter.role) return false;
      if (filter.filterGroup && u.filterGroup !== filter.filterGroup) return false;
      if (filter.maxTier && u.tier > filter.maxTier) return false;
      if (filter.onlyMercenaries && u.category !== CATEGORIES.MERCENARY) return false;
      if (filter.excludeDlc && u.category === CATEGORIES.DLC_VARIANT) return false;
      return true;
    });
  }

  function getPromotionChain(unitId) {
    const chain = [];
    const visited = new Set();
    let cur = getUnit(unitId);
    while (cur && !visited.has(cur.id)) {
      visited.add(cur.id);
      chain.push(cur);
      cur = cur.nextTierId ? getUnit(cur.nextTierId) : null;
    }
    return chain;
  }

  function isUnlocked(unitId, progress = {}) {
    const entry = getUnit(unitId);
    if (!entry) return false;
    const req = entry.unlockRequirement;
    const wave = Number(progress.wave || 0);
    const totalCrowns = Number(progress.totalCrowns || 0);
    const playTimeSec = Number(progress.playTimeSec || 0);
    const population = Number(progress.population || 0);
    const buildings = Array.isArray(progress.builtTypes) ? progress.builtTypes : [];
    const dlcUnlocked = Array.isArray(progress.dlcKeys) ? progress.dlcKeys : [];

    if (wave < req.wave) return false;
    if (totalCrowns < req.totalCrowns) return false;
    if (playTimeSec < req.playTimeSec) return false;
    if (population < req.minPopulation) return false;
    if (req.requiredBuilding && buildings.indexOf(req.requiredBuilding) === -1) return false;
    if (req.dlcKey && dlcUnlocked.indexOf(req.dlcKey) === -1) return false;
    return true;
  }

  function canHireDuringWave(unitId) {
    const entry = getUnit(unitId);
    return Boolean(entry && entry.category === CATEGORIES.MERCENARY && entry.contract && entry.contract.allowDuringWave);
  }

  function getAvailableSkins(unitId, dlcKeys = []) {
    const def = getUnit(unitId);
    if (!def) return [DLC_SKINS.default];
    const unlocked = Array.isArray(dlcKeys) ? dlcKeys : [];
    return def.visual.allowedSkins
      .map((sid) => DLC_SKINS[sid])
      .filter((sk) => sk && (!sk.dlcKey || unlocked.indexOf(sk.dlcKey) >= 0));
  }

  window[NAMESPACE] = Object.freeze({
    SCHEMA_VERSION,
    CATEGORIES,
    ROLES,
    ROLE_META,
    POSTURES,
    POSTURE_LABELS,
    UNIT_STATES,
    DLC_SKINS,
    registerUnit,
    registerMany,
    getUnit,
    listUnits,
    getPromotionChain,
    isUnlocked,
    canHireDuringWave,
    getAvailableSkins,
    renderUnitSvg,
    createUnitInstance,
    computeEffectiveStats,
    calcLevelUpCost,
    grantUnitXp,
    upgradeUnitLevel,
    promoteUnitTier,
    assignUnitRole,
    tickUnitNeedsAndContract,
    buildInspectorViewModel,
    serializeInstance,
    deserializeInstance
  });
})();
