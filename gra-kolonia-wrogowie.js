/* ==========================================================================
   # MODUŁ: gra-kolonia-wrogowie.js
   # ETAP: Etap 1 — Katalog danych (Waga 1 / Krytyczna)
   # ZAKRES: Kompletny rejestr ludzkich jednostek wroga nacierających ze
             wschodu (z prawej strony mapy na tron Króla po lewej), definicje
             wyspecjalizowanych taktyk (niszczyciele murów, drabiniarze,
             podkopywacze, pływacy fos, zwiad, łucznicy, tarany i dowódcy),
             wagi tras pod A*/FlowField, profile fal, wektory kontrujące pod
             Adaptacyjne AI, generator sylwetek SVG, fabryka instancji ze
             skalowaniem trudności oraz serializacja pod zapis .json.
   # ZALEŻNOŚCI: Brak twardych zależności (samodzielny rejestr data-driven;
                 konsumowany przez gra-kolonia-obrona.js i gra-kolonia-ai.js).
   # SEKCJE:
     - [01] Stałe, archetypy taktyczne, stany FSM, bariery AI i profile fal
     - [02] Schemat, walidacja i normalizacja wpisów katalogu wrogów
     - [03] Katalog piechoty szturmowej, zwiadowców i strzelców wroga
     - [04] Katalog jednostek specjalistycznych (niszczyciele, drabiniarze,
            podkopywacze, pływacy fos)
     - [05] Katalog machin oblężniczych i dowódców fal (Elita / Bossowie)
     - [06] Generator wektorowych sylwetek i ikon SVG (zero emoji)
     - [07] Fabryka instancji, skalowanie fali, obrażenia w budowle i statusy
     - [08] Interfejs pod Adaptacyjne AI (dobór składu kontrującego i wagi A*)
     - [09] Model widoku zwiadu fali oraz serializacja instancji pod Save/Load
     - [10] Rejestr globalny window.KoloniaWrogowie i publiczne API
   ========================================================================== */
(function () {
  'use strict';

  const NAMESPACE = 'KoloniaWrogowie';
  const SCHEMA_VERSION = 1;

  // -------------------------------------------------------------------------
  // [01] STAŁE, ARCHETYPY TAKTYCZNE, STANY FSM, BARIERY AI I PROFILE FAL
  // -------------------------------------------------------------------------
  const ARCHETYPES = Object.freeze({
    INFANTRY:   'infantry',    // Klasyczna piechota szturmowa / tarczownicy
    FAST:       'fast',        // Szybki zwiad, lekka kawaleria testująca dziury
    RANGED:     'ranged',      // Wrodzy łucznicy i kusznicy zdejmujący obrońców z murów
    DEMOLISHER: 'demolisher',  // Niszczyciele murów, bram, wież i budynków
    CLIMBER:    'climber',     // Drabiniarze forsujący wysokie mury górą
    TUNNELER:   'tunneler',    // Górnicy / podkopywacze drążący pod fundamentami
    SWIMMER:    'swimmer',     // Pływacy i saperzy przeprawiający się przez fosy
    SIEGE:      'siege',       // Ciężkie tarany i wozy osłonowe
    BOSS:       'boss'         // Dowódcy fal i czempioni oblężniczy
  });

  const ARCHETYPE_META = Object.freeze({
    infantry:   Object.freeze({ id: 'infantry',   label: 'Piechota',       accent: '#ef4444', priority: 1 }),
    fast:       Object.freeze({ id: 'fast',       label: 'Zwiad / Szybcy', accent: '#f59e0b', priority: 2 }),
    ranged:     Object.freeze({ id: 'ranged',     label: 'Strzelcy',       accent: '#fb7185', priority: 3 }),
    demolisher: Object.freeze({ id: 'demolisher', label: 'Niszczyciele',   accent: '#ea580c', priority: 4 }),
    climber:    Object.freeze({ id: 'climber',    label: 'Drabiniarze',    accent: '#eab308', priority: 5 }),
    tunneler:   Object.freeze({ id: 'tunneler',   label: 'Podkopywacze',   accent: '#a8a29e', priority: 6 }),
    swimmer:    Object.freeze({ id: 'swimmer',    label: 'Pływacy fos',    accent: '#0ea5e9', priority: 7 }),
    siege:      Object.freeze({ id: 'siege',      label: 'Oblężenie',      accent: '#dc2626', priority: 8 }),
    boss:       Object.freeze({ id: 'boss',       label: 'Dowódca fali',   accent: '#991b1b', priority: 9 })
  });

  const ENEMY_STATES = Object.freeze({
    MARCHING:         'marching',
    CLIMBING:         'climbing',
    PLACING_LADDER:   'placing_ladder',
    DIGGING:          'digging',
    SWIMMING:         'swimming',
    SIEGING_BLOCK:    'sieging_block',
    FIGHTING_UNIT:    'fighting_unit',
    ASSAULTING_KING:  'assaulting_king',
    STUNNED:          'stunned',
    PANICKED:         'panicked',
    DEAD:             'dead'
  });

  // Klucze barier rozpoznawanych przez Adaptacyjne AI (gra-kolonia-ai.js)
  const DEFENSE_BARRIERS = Object.freeze({
    HIGH_WALL:         'high_wall',
    THICK_WALL:        'thick_wall',
    HEAVY_GATE:        'heavy_gate',
    WATER_MOAT:        'water_moat',
    DRY_MOAT:          'dry_moat',
    RANGED_TOWERS:     'ranged_towers',
    DENSE_INFANTRY:    'dense_infantry',
    UNDERGROUND_GUARD: 'underground_guard',
    TRAPS_AND_MINES:   'traps_and_mines'
  });

  // Profile fal dla zmiennego reżysera trudności (również fale "oddechu")
  const WAVE_PROFILES = Object.freeze({
    BREATHER: Object.freeze({
      id: 'breather',
      name: 'Fala Zwiadu (Oddech)',
      description: 'Lżejsze, szybsze oddziały rabusiów i harcowników. Dobre źródło Koron na rozbudowę.',
      budgetMult: 0.72,
      lootMult: 1.35,
      preferredArchetypes: [ARCHETYPES.FAST, ARCHETYPES.INFANTRY, ARCHETYPES.RANGED],
      minWave: 2
    }),
    BALANCED: Object.freeze({
      id: 'balanced',
      name: 'Natarcie Wielotorowe',
      description: 'Zróżnicowane oddziały uderzające jednocześnie powierzchnią, po drabinach i pod ziemią.',
      budgetMult: 1.0,
      lootMult: 1.0,
      preferredArchetypes: [ARCHETYPES.INFANTRY, ARCHETYPES.DEMOLISHER, ARCHETYPES.CLIMBER, ARCHETYPES.RANGED],
      minWave: 1
    }),
    ARMORED_SIEGE: Object.freeze({
      id: 'armored_siege',
      name: 'Szturm Pancerny',
      description: 'Ciężcy tarczownicy, niszczyciele murów i tarany. Premiuje fosy, kuszników i artylerię.',
      budgetMult: 1.18,
      lootMult: 1.25,
      preferredArchetypes: [ARCHETYPES.DEMOLISHER, ARCHETYPES.SIEGE, ARCHETYPES.INFANTRY],
      minWave: 3
    }),
    FAST_RAID: Object.freeze({
      id: 'fast_raid',
      name: 'Błyskawiczny Rajd',
      description: 'Szybkie oddziały i drabiniarze szukający luk oraz nieukończonych odcinków muru.',
      budgetMult: 0.95,
      lootMult: 1.15,
      preferredArchetypes: [ARCHETYPES.FAST, ARCHETYPES.CLIMBER, ARCHETYPES.SWIMMER],
      minWave: 2
    }),
    SUBTERRANEAN: Object.freeze({
      id: 'subterranean',
      name: 'Saperzy i Podkop',
      description: 'Zmasowany atak podkopywaczy i niszczycieli fundamentów wsparty osłoną strzelców.',
      budgetMult: 1.12,
      lootMult: 1.2,
      preferredArchetypes: [ARCHETYPES.TUNNELER, ARCHETYPES.DEMOLISHER, ARCHETYPES.RANGED],
      minWave: 4
    }),
    BOSS_ASSAULT: Object.freeze({
      id: 'boss_assault',
      name: 'Wyprawa Dowódcy',
      description: 'Elitarny dowódca oblężniczy prowadzi połączone siły ze wszystkich kierunków taktycznych.',
      budgetMult: 1.32,
      lootMult: 1.65,
      preferredArchetypes: [ARCHETYPES.BOSS, ARCHETYPES.SIEGE, ARCHETYPES.CLIMBER, ARCHETYPES.TUNNELER],
      minWave: 5
    })
  });

  // -------------------------------------------------------------------------
  // [02] SCHEMAT, WALIDACJA I NORMALIZACJA WPISÓW KATALOGU WROGÓW
  // -------------------------------------------------------------------------
  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function normalizeBlockMultipliers(raw) {
    const m = raw && typeof raw === 'object' ? raw : {};
    return Object.freeze({
      wood:       clampNum(m.wood, 0.1, 6.0, 1.0),
      stone:      clampNum(m.stone, 0.1, 6.0, 0.65),
      reinforced: clampNum(m.reinforced, 0.05, 6.0, 0.4),
      gate:       clampNum(m.gate, 0.1, 6.0, 1.1),
      tower:      clampNum(m.tower, 0.1, 6.0, 0.9),
      economic:   clampNum(m.economic, 0.1, 6.0, 1.25),
      trap:       clampNum(m.trap, 0.1, 6.0, 1.0),
      dirt:       clampNum(m.dirt, 0.0, 6.0, 0.4),
      rock:       clampNum(m.rock, 0.0, 6.0, 0.15)
    });
  }

  function normalizePathWeights(raw, archetype) {
    const p = raw && typeof raw === 'object' ? raw : {};
    return Object.freeze({
      ground:      clampNum(p.ground, 0.1, 50, 1.0),
      slopeUp:     clampNum(p.slopeUp, 0.1, 50, 1.35),
      slopeDown:   clampNum(p.slopeDown, 0.1, 50, 0.95),
      wallBreak:   clampNum(p.wallBreak, 0.5, 200, archetype === ARCHETYPES.DEMOLISHER ? 2.4 : 14.0),
      gateBreak:   clampNum(p.gateBreak, 0.5, 200, archetype === ARCHETYPES.DEMOLISHER ? 1.8 : 9.0),
      ladderClimb: clampNum(p.ladderClimb, 0.2, 200, archetype === ARCHETYPES.CLIMBER ? 1.15 : 3.2),
      digDirt:     clampNum(p.digDirt, 0.5, 200, archetype === ARCHETYPES.TUNNELER ? 1.4 : 90.0),
      digRock:     clampNum(p.digRock, 0.5, 300, archetype === ARCHETYPES.TUNNELER ? 3.2 : 180.0),
      waterMoat:   clampNum(p.waterMoat, 0.2, 200, archetype === ARCHETYPES.SWIMMER ? 1.1 : 18.0),
      spikeTrap:   clampNum(p.spikeTrap, 0.2, 200, 12.0),
      dangerAvoid: clampNum(p.dangerAvoid, 0.0, 5.0, 0.6) // Waga unikania stref ostrzału z mapy ciepła AI
    });
  }

  function normalizeCounters(raw) {
    const c = raw && typeof raw === 'object' ? raw : {};
    const out = {};
    Object.values(DEFENSE_BARRIERS).forEach((key) => {
      out[key] = clampNum(c[key], 0, 1.0, 0);
    });
    return Object.freeze(out);
  }

  function normalizeEnemyEntry(raw, fallbackArchetype) {
    if (!raw || typeof raw !== 'object' || !raw.id || typeof raw.id !== 'string') {
      throw new Error(`[${NAMESPACE}] Nieprawidłowy wpis wroga: wymagane pole tekstowe "id".`);
    }
    const id = raw.id.trim();
    if (!id) {
      throw new Error(`[${NAMESPACE}] Pole "id" wroga nie może być puste.`);
    }

    const archetype = Object.values(ARCHETYPES).indexOf(raw.archetype) >= 0
      ? raw.archetype
      : (fallbackArchetype || ARCHETYPES.INFANTRY);

    const baseStats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
    const baseReward = raw.reward && typeof raw.reward === 'object' ? raw.reward : {};
    const baseVis = raw.visual && typeof raw.visual === 'object' ? raw.visual : {};
    const baseCap = raw.capabilities && typeof raw.capabilities === 'object' ? raw.capabilities : {};

    return Object.freeze({
      id,
      name: String(raw.name || id),
      title: String(raw.title || (ARCHETYPE_META[archetype] ? ARCHETYPE_META[archetype].label : 'Napastnik')),
      description: String(raw.description || 'Oddział nacierający na królewską kolonię.'),
      archetype,
      tier: clampNum(raw.tier, 1, 4, 1),
      minWave: Math.max(1, Math.round(Number(raw.minWave) || 1)),
      spawnCost: clampNum(raw.spawnCost, 4, 500, 12),
      spawnWeight: clampNum(raw.spawnWeight, 0.05, 10, 1.0),
      squadSize: Object.freeze({
        min: Math.max(1, Math.round(Number(raw.squadMin) || 1)),
        max: Math.max(1, Math.round(Number(raw.squadMax) || 3))
      }),
      requiresWater: Boolean(raw.requiresWater),
      stats: Object.freeze({
        hp:            clampNum(raw.hp != null ? raw.hp : baseStats.hp, 20, 15000, 100),
        armor:         clampNum(raw.armor != null ? raw.armor : baseStats.armor, 0, 150, 4),
        shieldBlock:   clampNum(raw.shieldBlock != null ? raw.shieldBlock : baseStats.shieldBlock, 0, 0.85, 0),
        atkUnit:       clampNum(raw.atkUnit != null ? raw.atkUnit : baseStats.atkUnit, 1, 500, 14),
        atkBlock:      clampNum(raw.atkBlock != null ? raw.atkBlock : baseStats.atkBlock, 1, 800, 16),
        atkSpeed:      clampNum(raw.atkSpeed != null ? raw.atkSpeed : baseStats.atkSpeed, 0.2, 4.0, 1.0),
        range:         clampNum(raw.range != null ? raw.range : baseStats.range, 0.8, 16.0, 1.3),
        projectileType: raw.projectileType || baseStats.projectileType || null,
        moveSpeed:     clampNum(raw.moveSpeed != null ? raw.moveSpeed : baseStats.moveSpeed, 0.25, 3.2, 1.0),
        mass:          clampNum(raw.mass != null ? raw.mass : baseStats.mass, 0.5, 10.0, 1.0),
        knockbackRes:  clampNum(raw.knockbackRes != null ? raw.knockbackRes : baseStats.knockbackRes, 0, 0.98, 0.1),
        auraRadius:    clampNum(raw.auraRadius != null ? raw.auraRadius : baseStats.auraRadius, 0, 10, 0),
        auraAtkBonus:  clampNum(raw.auraAtkBonus != null ? raw.auraAtkBonus : baseStats.auraAtkBonus, 0, 0.6, 0)
      }),
      blockMultipliers: normalizeBlockMultipliers(raw.blockMultipliers),
      pathWeights: normalizePathWeights(raw.pathWeights, archetype),
      counters: normalizeCounters(raw.counters),
      capabilities: Object.freeze({
        canBreakBlocks: baseCap.canBreakBlocks !== false,
        prefersBuildings: Boolean(baseCap.prefersBuildings || archetype === ARCHETYPES.DEMOLISHER || archetype === ARCHETYPES.SIEGE),
        canUseLadders: baseCap.canUseLadders !== false && archetype !== ARCHETYPES.SIEGE,
        ladder: baseCap.ladder ? Object.freeze({
          maxWallHeight: clampNum(baseCap.ladder.maxWallHeight, 2, 14, 6),
          deployTimeSec: clampNum(baseCap.ladder.deployTimeSec, 0.5, 10, 2.6),
          climbSpeed: clampNum(baseCap.ladder.climbSpeed, 0.3, 2.5, 1.1),
          leaveForAllies: baseCap.ladder.leaveForAllies !== false,
          charges: Math.max(1, Math.round(Number(baseCap.ladder.charges) || 1))
        }) : null,
        tunnel: baseCap.tunnel ? Object.freeze({
          digSpeedDirt: clampNum(baseCap.tunnel.digSpeedDirt, 0.2, 5.0, 1.25),
          digSpeedRock: clampNum(baseCap.tunnel.digSpeedRock, 0.1, 4.0, 0.65),
          preferredDepth: clampNum(baseCap.tunnel.preferredDepth, 2, 12, 4),
          tunnelHeight: clampNum(baseCap.tunnel.tunnelHeight, 1, 3, 2),
          canCollapseTrap: Boolean(baseCap.tunnel.canCollapseTrap)
        }) : null,
        swim: baseCap.swim ? Object.freeze({
          swimSpeed: clampNum(baseCap.swim.swimSpeed, 0.3, 2.8, 1.15),
          moatSlowRes: clampNum(baseCap.swim.moatSlowRes, 0, 1.0, 0.85),
          canDisarmMoatSpikes: Boolean(baseCap.swim.canDisarmMoatSpikes),
          canBridgeMoat: Boolean(baseCap.swim.canBridgeMoat)
        }) : null,
        trapResist: clampNum(baseCap.trapResist, 0, 0.9, 0.0),
        targetPriorities: Object.freeze(
          Array.isArray(baseCap.targetPriorities) && baseCap.targetPriorities.length
            ? baseCap.targetPriorities.slice()
            : ['king', 'blocking_wall', 'defender', 'economic']
        )
      }),
      reward: Object.freeze({
        crowns: Math.max(1, Math.round(Number(raw.rewardCrowns != null ? raw.rewardCrowns : baseReward.crowns) || 8)),
        score:  Math.max(5, Math.round(Number(raw.rewardScore != null ? raw.rewardScore : baseReward.score) || 20)),
        xp:     Math.max(2, Math.round(Number(raw.rewardXp != null ? raw.rewardXp : baseReward.xp) || 12)),
        salvageWood:  Math.max(0, Math.round(Number(baseReward.salvageWood) || 0)),
        salvageStone: Math.max(0, Math.round(Number(baseReward.salvageStone) || 0)),
        salvageOre:   Math.max(0, Math.round(Number(baseReward.salvageOre) || 0))
      }),
      visual: Object.freeze({
        svgKey: String(baseVis.svgKey || archetype),
        primary: String(baseVis.primary || (ARCHETYPE_META[archetype] ? ARCHETYPE_META[archetype].accent : '#ef4444')),
        secondary: String(baseVis.secondary || '#1f2937'),
        trim: String(baseVis.trim || '#fca5a5'),
        weaponStyle: String(baseVis.weaponStyle || 'sword'),
        width: clampNum(baseVis.width, 18, 72, archetype === ARCHETYPES.SIEGE ? 46 : 22),
        height: clampNum(baseVis.height, 22, 68, archetype === ARCHETYPES.BOSS ? 42 : 34),
        badge: String(baseVis.badge || (ARCHETYPE_META[archetype] ? ARCHETYPE_META[archetype].label.toUpperCase() : 'WRÓG'))
      }),
      hooks: Object.freeze({
        onTick: typeof raw.onTick === 'function' ? raw.onTick : null,
        onHitBlock: typeof raw.onHitBlock === 'function' ? raw.onHitBlock : null,
        onDeath: typeof raw.onDeath === 'function' ? raw.onDeath : null
      })
    });
  }

  // -------------------------------------------------------------------------
  // [03] KATALOG PIECHOTY SZTURMOWEJ, ZWIADOWCÓW I STRZELCÓW WROGA
  // -------------------------------------------------------------------------
  const INITIAL_CORE_ENEMIES = [
    {
      id: 'raider_footman',
      name: 'Rabuś Piechoty',
      title: 'Podstawowy Szturmowiec',
      description: 'Lekko uzbrojony napastnik nacierający z prawej flanki. Testuje pierwszą linię murów i atakuje odsłoniętych robotników.',
      archetype: ARCHETYPES.INFANTRY,
      tier: 1,
      minWave: 1,
      spawnCost: 10,
      spawnWeight: 2.2,
      squadMin: 2,
      squadMax: 5,
      hp: 95,
      armor: 4,
      atkUnit: 13,
      atkBlock: 12,
      atkSpeed: 1.05,
      range: 1.3,
      moveSpeed: 1.02,
      blockMultipliers: { wood: 1.1, stone: 0.55, reinforced: 0.3, gate: 1.0, economic: 1.35 },
      counters: { dry_moat: 0.25, dense_infantry: 0.3 },
      reward: { crowns: 8, score: 20, xp: 10 },
      visual: { primary: '#ef4444', secondary: '#27272a', trim: '#fecaca', weaponStyle: 'sword', badge: 'PIECHOTA' }
    },
    {
      id: 'shieldbearer_vanguard',
      name: 'Tarczownik Oblężniczy',
      title: 'Żywa Osłona przed Ostrzałem',
      description: 'Kroczy z wielką pawężą z przodu kolumny, pochłaniając strzały łuczników z wież i torując drogę drabiniarzom.',
      archetype: ARCHETYPES.INFANTRY,
      tier: 2,
      minWave: 2,
      spawnCost: 22,
      spawnWeight: 1.4,
      squadMin: 2,
      squadMax: 4,
      hp: 215,
      armor: 20,
      shieldBlock: 0.58,
      atkUnit: 17,
      atkBlock: 16,
      atkSpeed: 0.92,
      range: 1.4,
      moveSpeed: 0.84,
      mass: 1.45,
      knockbackRes: 0.55,
      blockMultipliers: { wood: 1.0, stone: 0.7, reinforced: 0.45, gate: 1.15 },
      counters: { ranged_towers: 0.92, dense_infantry: 0.65, traps_and_mines: 0.35 },
      pathWeights: { dangerAvoid: 0.15 },
      reward: { crowns: 16, score: 42, xp: 18, salvageOre: 1 },
      visual: { primary: '#dc2626', secondary: '#1e293b', trim: '#94a3b8', weaponStyle: 'tower_shield', badge: 'TARCZA' }
    },
    {
      id: 'scout_runner',
      name: 'Zwiadowca Biegacz',
      title: 'Szybki Harcownik',
      description: 'Błyskawicznie przeskakuje nierówności terenu, szuka wyłomów, niedomkniętych bram i niechronionych farm.',
      archetype: ARCHETYPES.FAST,
      tier: 1,
      minWave: 1,
      spawnCost: 12,
      spawnWeight: 1.5,
      squadMin: 2,
      squadMax: 5,
      hp: 68,
      armor: 2,
      atkUnit: 14,
      atkBlock: 9,
      atkSpeed: 1.35,
      range: 1.2,
      moveSpeed: 1.58,
      blockMultipliers: { wood: 0.9, stone: 0.35, economic: 1.65 },
      counters: { dry_moat: 0.45, traps_and_mines: 0.25 },
      pathWeights: { slopeUp: 0.9, wallBreak: 24.0, ladderClimb: 1.4, dangerAvoid: 1.2 },
      capabilities: { trapResist: 0.2, targetPriorities: ['king', 'economic', 'defender', 'blocking_wall'] },
      reward: { crowns: 11, score: 26, xp: 12 },
      visual: { primary: '#f59e0b', secondary: '#292524', trim: '#fde68a', weaponStyle: 'dagger', badge: 'ZWIAD' }
    },
    {
      id: 'raider_cavalry',
      name: 'Lekki Jeździec Szturmowy',
      title: 'Przełamanie Płaskiego Terenu',
      description: 'Szarżuje z dużą masą i odrzutem. Groźny na otwartych podejściach bez fosy i kolców.',
      archetype: ARCHETYPES.FAST,
      tier: 2,
      minWave: 3,
      spawnCost: 34,
      spawnWeight: 0.9,
      squadMin: 1,
      squadMax: 3,
      hp: 210,
      armor: 14,
      atkUnit: 32,
      atkBlock: 24,
      atkSpeed: 1.0,
      range: 1.8,
      moveSpeed: 1.85,
      mass: 2.2,
      knockbackRes: 0.6,
      blockMultipliers: { wood: 1.4, stone: 0.65, gate: 1.45, economic: 1.5 },
      counters: { dense_infantry: 0.72, ranged_towers: 0.45 },
      pathWeights: { slopeUp: 2.2, ladderClimb: 200.0, waterMoat: 32.0, spikeTrap: 38.0 },
      capabilities: { canUseLadders: false },
      reward: { crowns: 24, score: 62, xp: 24, salvageWood: 2 },
      visual: { primary: '#d97706', secondary: '#451a03', trim: '#fcd34d', weaponStyle: 'lance', width: 34, height: 36, badge: 'KAWALERIA' }
    },
    {
      id: 'enemy_archer',
      name: 'Łucznik Najeźdźców',
      title: 'Ogień Zaporowy na Mury',
      description: 'Zatrzymuje się przed linią fortyfikacji i ostrzeliwuje obrońców na blankach oraz w wieżach.',
      archetype: ARCHETYPES.RANGED,
      tier: 1,
      minWave: 2,
      spawnCost: 18,
      spawnWeight: 1.35,
      squadMin: 2,
      squadMax: 4,
      hp: 82,
      armor: 3,
      atkUnit: 18,
      atkBlock: 8,
      atkSpeed: 1.05,
      range: 8.2,
      projectileType: 'enemy_arrow',
      moveSpeed: 1.0,
      blockMultipliers: { wood: 0.6, stone: 0.2, reinforced: 0.1 },
      counters: { high_wall: 0.45, ranged_towers: 0.78, dense_infantry: 0.55 },
      pathWeights: { wallBreak: 30.0, dangerAvoid: 1.4 },
      capabilities: { targetPriorities: ['defender', 'king', 'economic', 'blocking_wall'] },
      reward: { crowns: 14, score: 34, xp: 15, salvageWood: 1 },
      visual: { primary: '#fb7185', secondary: '#3f1d2e', trim: '#fda4af', weaponStyle: 'bow', badge: 'ŁUCZNIK' }
    },
    {
      id: 'enemy_arbalest',
      name: 'Najemny Arbaletnik',
      title: 'Ciężki Strzelec Przeciwpancerny',
      description: 'Zdejmuje opancerzonych halabardzistów i kuszników z wież dzięki ciężkim bełtom przebijającym pancerz.',
      archetype: ARCHETYPES.RANGED,
      tier: 2,
      minWave: 4,
      spawnCost: 30,
      spawnWeight: 0.85,
      squadMin: 1,
      squadMax: 3,
      hp: 135,
      armor: 12,
      atkUnit: 36,
      atkBlock: 14,
      atkSpeed: 0.76,
      range: 9.6,
      projectileType: 'enemy_heavy_bolt',
      moveSpeed: 0.9,
      counters: { ranged_towers: 0.95, high_wall: 0.55, dense_infantry: 0.65 },
      pathWeights: { wallBreak: 32.0, dangerAvoid: 1.6 },
      capabilities: { targetPriorities: ['defender', 'king', 'blocking_wall'] },
      reward: { crowns: 22, score: 58, xp: 24, salvageOre: 1 },
      visual: { primary: '#e11d48', secondary: '#1f2937', trim: '#fda4af', weaponStyle: 'crossbow', badge: 'ARBALET' }
    }
  ];

  // -------------------------------------------------------------------------
  // [04] KATALOG JEDNOSTEK SPECJALISTYCZNYCH
  //      (NISZCZYCIELE, DRABINIARZE, PODKOPYWACZE, PŁYWACY FOS)
  // -------------------------------------------------------------------------
  const INITIAL_SPECIALIST_ENEMIES = [
    {
      id: 'wall_breaker',
      name: 'Niszczyciel Murów',
      title: 'Rębacz Fortyfikacji',
      description: 'Uzbrojony w ciężki młot wyburzeniowy i kilof. Ignoruje obejścia — celowo rozbija mury, bramy i podpory wież.',
      archetype: ARCHETYPES.DEMOLISHER,
      tier: 1,
      minWave: 2,
      spawnCost: 24,
      spawnWeight: 1.3,
      squadMin: 1,
      squadMax: 3,
      hp: 190,
      armor: 12,
      atkUnit: 18,
      atkBlock: 48,
      atkSpeed: 0.78,
      range: 1.5,
      moveSpeed: 0.86,
      mass: 1.4,
      knockbackRes: 0.45,
      blockMultipliers: { wood: 2.1, stone: 1.55, reinforced: 1.15, gate: 2.2, tower: 1.75, economic: 1.6 },
      counters: { thick_wall: 0.9, heavy_gate: 0.92, high_wall: 0.5 },
      pathWeights: { wallBreak: 1.9, gateBreak: 1.5, ladderClimb: 14.0, digDirt: 35.0 },
      capabilities: {
        prefersBuildings: true,
        targetPriorities: ['blocking_wall', 'gate', 'tower', 'king', 'defender']
      },
      reward: { crowns: 19, score: 48, xp: 20, salvageStone: 2 },
      visual: { primary: '#ea580c', secondary: '#431407', trim: '#fdba74', weaponStyle: 'maul', badge: 'NISZCZYCIEL' }
    },
    {
      id: 'powder_sapper',
      name: 'Saper Wyburzeniowy',
      title: 'Ładunki pod Bramy i Mury',
      description: 'Pędzi z beczką prochu prosto pod najmocniejszy mur lub bramę. Wybucha przy kontakcie lub po zniszczeniu.',
      archetype: ARCHETYPES.DEMOLISHER,
      tier: 2,
      minWave: 4,
      spawnCost: 34,
      spawnWeight: 0.8,
      squadMin: 1,
      squadMax: 2,
      hp: 125,
      armor: 6,
      atkUnit: 42,
      atkBlock: 140,
      atkSpeed: 0.65,
      range: 1.5,
      moveSpeed: 1.24,
      blockMultipliers: { wood: 2.5, stone: 2.1, reinforced: 1.65, gate: 2.6, tower: 2.0 },
      counters: { thick_wall: 0.96, heavy_gate: 0.98, traps_and_mines: 0.45 },
      pathWeights: { wallBreak: 1.3, gateBreak: 1.2, dangerAvoid: 0.3 },
      capabilities: {
        prefersBuildings: true,
        targetPriorities: ['gate', 'blocking_wall', 'tower', 'king']
      },
      reward: { crowns: 26, score: 68, xp: 26, salvageOre: 2 },
      visual: { primary: '#f97316', secondary: '#27272a', trim: '#fef08a', weaponStyle: 'powder_keg', badge: 'PROCH' }
    },
    {
      id: 'ladder_carrier',
      name: 'Drabiniarz Szturmowy',
      title: 'Przejście Górą przez Mury',
      description: 'Podnosi drabinę pod wysoki mur i rozstawia ją dla całej fali, pozwalając piechocie ominąć zamkniętą bramę.',
      archetype: ARCHETYPES.CLIMBER,
      tier: 1,
      minWave: 2,
      spawnCost: 20,
      spawnWeight: 1.25,
      squadMin: 1,
      squadMax: 3,
      hp: 120,
      armor: 6,
      atkUnit: 14,
      atkBlock: 11,
      atkSpeed: 1.0,
      range: 1.3,
      moveSpeed: 1.12,
      blockMultipliers: { wood: 0.85, stone: 0.4, gate: 0.7 },
      counters: { high_wall: 0.96, heavy_gate: 0.78, thick_wall: 0.68 },
      pathWeights: { ladderClimb: 0.95, wallBreak: 26.0, gateBreak: 20.0, dangerAvoid: 0.8 },
      capabilities: {
        ladder: {
          maxWallHeight: 7,
          deployTimeSec: 2.4,
          climbSpeed: 1.15,
          leaveForAllies: true,
          charges: 1
        },
        targetPriorities: ['king', 'defender', 'blocking_wall']
      },
      reward: { crowns: 16, score: 42, xp: 18, salvageWood: 2 },
      visual: { primary: '#eab308', secondary: '#422006', trim: '#fef08a', weaponStyle: 'ladder', badge: 'DRABINA' }
    },
    {
      id: 'iron_grappler',
      name: 'Szturmowiec z Hakiem',
      title: 'Elitarny Drabiniarz Murów',
      description: 'Potrafi forsować nawet bardzo wysokie cytadele (do 12 klocków) i rozstawia wzmocnione drabiny hakowe trudne do zrzucenia.',
      archetype: ARCHETYPES.CLIMBER,
      tier: 2,
      minWave: 5,
      spawnCost: 34,
      spawnWeight: 0.75,
      squadMin: 1,
      squadMax: 2,
      hp: 185,
      armor: 16,
      atkUnit: 28,
      atkBlock: 16,
      atkSpeed: 1.15,
      range: 1.5,
      moveSpeed: 1.22,
      counters: { high_wall: 1.0, heavy_gate: 0.85, ranged_towers: 0.62 },
      pathWeights: { ladderClimb: 0.85, wallBreak: 30.0, dangerAvoid: 1.1 },
      capabilities: {
        trapResist: 0.25,
        ladder: {
          maxWallHeight: 12,
          deployTimeSec: 1.8,
          climbSpeed: 1.38,
          leaveForAllies: true,
          charges: 2
        }
      },
      reward: { crowns: 26, score: 66, xp: 26, salvageOre: 1 },
      visual: { primary: '#ca8a04', secondary: '#1c1917', trim: '#fde047', weaponStyle: 'grapple', badge: 'HAK' }
    },
    {
      id: 'tunnel_digger',
      name: 'Górnik Podkopywacz',
      title: 'Podkop pod Fundamentami',
      description: 'Omija górny ostrzał z wież, wkopując się w ziemię przed murem i wychodząc po stronie kolonii lub niszcząc fundamenty.',
      archetype: ARCHETYPES.TUNNELER,
      tier: 1,
      minWave: 3,
      spawnCost: 26,
      spawnWeight: 1.05,
      squadMin: 1,
      squadMax: 3,
      hp: 145,
      armor: 10,
      atkUnit: 19,
      atkBlock: 32,
      atkSpeed: 1.0,
      range: 1.3,
      moveSpeed: 0.92,
      blockMultipliers: { dirt: 3.4, rock: 1.75, wood: 1.3, stone: 1.25, reinforced: 0.85 },
      counters: { high_wall: 0.88, thick_wall: 0.84, ranged_towers: 0.86, heavy_gate: 0.82, traps_and_mines: 0.72 },
      pathWeights: { digDirt: 1.15, digRock: 2.9, wallBreak: 11.0, ladderClimb: 18.0, waterMoat: 24.0 },
      capabilities: {
        tunnel: {
          digSpeedDirt: 1.35,
          digSpeedRock: 0.65,
          preferredDepth: 4,
          tunnelHeight: 2,
          canCollapseTrap: false
        },
        targetPriorities: ['king', 'economic', 'defender', 'blocking_wall']
      },
      reward: { crowns: 21, score: 54, xp: 22, salvageStone: 2, salvageOre: 1 },
      visual: { primary: '#a8a29e', secondary: '#292524', trim: '#e7e5e4', weaponStyle: 'pickaxe', badge: 'PODKOP' }
    },
    {
      id: 'deep_mole_sapper',
      name: 'Ciężki Kret Oblężniczy',
      title: 'Głęboki Podkop Skalny',
      description: 'Kruszy głębokie warstwy skalne i fundamenty kamienne, potrafiąc wyjść bezpośrednio pod skarbcem lub kwaterami.',
      archetype: ARCHETYPES.TUNNELER,
      tier: 2,
      minWave: 6,
      spawnCost: 42,
      spawnWeight: 0.65,
      squadMin: 1,
      squadMax: 2,
      hp: 255,
      armor: 22,
      atkUnit: 30,
      atkBlock: 56,
      atkSpeed: 0.9,
      range: 1.5,
      moveSpeed: 0.88,
      mass: 1.5,
      knockbackRes: 0.5,
      blockMultipliers: { dirt: 4.0, rock: 2.9, stone: 1.9, reinforced: 1.35, wood: 1.5 },
      counters: { high_wall: 0.92, thick_wall: 0.94, underground_guard: 0.65, ranged_towers: 0.9 },
      pathWeights: { digDirt: 1.0, digRock: 1.8, wallBreak: 9.0, waterMoat: 28.0 },
      capabilities: {
        trapResist: 0.35,
        tunnel: {
          digSpeedDirt: 1.85,
          digSpeedRock: 1.25,
          preferredDepth: 6,
          tunnelHeight: 2,
          canCollapseTrap: true
        }
      },
      reward: { crowns: 32, score: 82, xp: 30, salvageOre: 2 },
      visual: { primary: '#78716c', secondary: '#1c1917', trim: '#fbbf24', weaponStyle: 'heavy_drill', badge: 'GŁĘBIA' }
    },
    {
      id: 'moat_swimmer',
      name: 'Pływak Fos',
      title: 'Przeprawa Wodna',
      description: 'Przepływa przez najgłębsze fosy bez utraty tchu, forsuje przeszkody wodne i atakuje dolne odcinki murów.',
      archetype: ARCHETYPES.SWIMMER,
      tier: 1,
      minWave: 2,
      spawnCost: 20,
      spawnWeight: 1.15,
      squadMin: 2,
      squadMax: 4,
      requiresWater: true,
      hp: 130,
      armor: 5,
      atkUnit: 17,
      atkBlock: 16,
      atkSpeed: 1.1,
      range: 1.3,
      moveSpeed: 1.04,
      counters: { water_moat: 0.98, dry_moat: 0.45 },
      pathWeights: { waterMoat: 0.9, wallBreak: 14.0, ladderClimb: 2.2 },
      capabilities: {
        swim: {
          swimSpeed: 1.32,
          moatSlowRes: 0.9,
          canDisarmMoatSpikes: false,
          canBridgeMoat: false
        }
      },
      reward: { crowns: 16, score: 40, xp: 17 },
      visual: { primary: '#0ea5e9', secondary: '#0c4a6e', trim: '#bae6fd', weaponStyle: 'harpoon', badge: 'PŁYWAK' }
    },
    {
      id: 'moat_pontoon_sapper',
      name: 'Saper Przeprawowy',
      title: 'Pływak i Rozbrajacz Kolców',
      description: 'Przepływa fosy z tratwą osłonową, rozbraja podwodne kolce i buduje kładkę, po której przechodzą ciężkie jednostki.',
      archetype: ARCHETYPES.SWIMMER,
      tier: 2,
      minWave: 4,
      spawnCost: 34,
      spawnWeight: 0.75,
      squadMin: 1,
      squadMax: 2,
      requiresWater: true,
      hp: 195,
      armor: 14,
      shieldBlock: 0.25,
      atkUnit: 22,
      atkBlock: 28,
      atkSpeed: 0.95,
      range: 1.4,
      moveSpeed: 0.96,
      blockMultipliers: { trap: 2.4, wood: 1.35, gate: 1.3 },
      counters: { water_moat: 1.0, traps_and_mines: 0.85, dry_moat: 0.7 },
      pathWeights: { waterMoat: 0.85, spikeTrap: 1.6 },
      capabilities: {
        trapResist: 0.55,
        swim: {
          swimSpeed: 1.18,
          moatSlowRes: 0.95,
          canDisarmMoatSpikes: true,
          canBridgeMoat: true
        }
      },
      reward: { crowns: 25, score: 64, xp: 25, salvageWood: 3 },
      visual: { primary: '#0284c7', secondary: '#1e293b', trim: '#7dd3fc', weaponStyle: 'pontoon', badge: 'PRZEPRAWA' }
    }
  ];

  // -------------------------------------------------------------------------
  // [05] KATALOG MACHIN OBLĘŻNICZYCH I DOWÓDCÓW FAL (ELITA / BOSSOWIE)
  // -------------------------------------------------------------------------
  const INITIAL_SIEGE_AND_BOSSES = [
    {
      id: 'battering_ram',
      name: 'Taran Zadaszony',
      title: 'Ciężka Machina Wyburzeniowa',
      description: 'Powolna, opancerzona machina odporna na zwykłe strzały. Rozbija kamienne bramy i grube mury kilkoma uderzeniami.',
      archetype: ARCHETYPES.SIEGE,
      tier: 3,
      minWave: 4,
      spawnCost: 75,
      spawnWeight: 0.55,
      squadMin: 1,
      squadMax: 1,
      hp: 720,
      armor: 38,
      shieldBlock: 0.65,
      atkUnit: 30,
      atkBlock: 135,
      atkSpeed: 0.45,
      range: 1.8,
      moveSpeed: 0.54,
      mass: 6.5,
      knockbackRes: 0.95,
      blockMultipliers: { wood: 2.8, stone: 2.2, reinforced: 1.75, gate: 3.1, tower: 2.0 },
      counters: { heavy_gate: 1.0, thick_wall: 0.98, ranged_towers: 0.82 },
      pathWeights: { wallBreak: 1.1, gateBreak: 0.9, ladderClimb: 300.0, digDirt: 300.0, waterMoat: 85.0 },
      capabilities: {
        canUseLadders: false,
        prefersBuildings: true,
        trapResist: 0.5,
        targetPriorities: ['gate', 'blocking_wall', 'tower', 'king']
      },
      reward: { crowns: 62, score: 170, xp: 55, salvageWood: 8, salvageOre: 3 },
      visual: { primary: '#b91c1c', secondary: '#451a03', trim: '#cbd5e1', weaponStyle: 'ram', width: 52, height: 38, badge: 'TARAN' }
    },
    {
      id: 'siege_mantlet_cart',
      name: 'Wóz Osłonowy (Pawężnica)',
      title: 'Mobilna Zasłona Szturmu',
      description: 'Pchana naprzód tarcza na kołach osłaniająca nacierających za nią łuczników, drabiniarzy i niszczycieli przed wieżami.',
      archetype: ARCHETYPES.SIEGE,
      tier: 2,
      minWave: 3,
      spawnCost: 52,
      spawnWeight: 0.65,
      squadMin: 1,
      squadMax: 2,
      hp: 480,
      armor: 30,
      shieldBlock: 0.78,
      atkUnit: 14,
      atkBlock: 28,
      atkSpeed: 0.6,
      range: 1.5,
      moveSpeed: 0.68,
      mass: 4.5,
      knockbackRes: 0.85,
      auraRadius: 4.2,
      auraAtkBonus: 0.12,
      counters: { ranged_towers: 0.98, traps_and_mines: 0.65 },
      pathWeights: { ladderClimb: 300.0, waterMoat: 70.0 },
      capabilities: { canUseLadders: false, trapResist: 0.45 },
      reward: { crowns: 44, score: 120, xp: 38, salvageWood: 6, salvageStone: 2 },
      visual: { primary: '#991b1b', secondary: '#3f2e21', trim: '#e2e8f0', weaponStyle: 'mantlet', width: 44, height: 36, badge: 'OSŁONA' }
    },
    {
      id: 'warlord_champion',
      name: 'Watażka Oblężniczy',
      title: 'Dowódca Fali (Boss)',
      description: 'Potężny ludzki dowódca w płytowej zbroi. Wzmacnia siłę ataku wszystkich pobliskich najeźdźców i sam kruszy bramy.',
      archetype: ARCHETYPES.BOSS,
      tier: 3,
      minWave: 5,
      spawnCost: 120,
      spawnWeight: 0.4,
      squadMin: 1,
      squadMax: 1,
      hp: 1150,
      armor: 42,
      shieldBlock: 0.3,
      atkUnit: 64,
      atkBlock: 95,
      atkSpeed: 0.85,
      range: 2.2,
      moveSpeed: 0.86,
      mass: 3.5,
      knockbackRes: 0.88,
      auraRadius: 6.5,
      auraAtkBonus: 0.25,
      blockMultipliers: { wood: 2.2, stone: 1.8, reinforced: 1.4, gate: 2.4, tower: 1.8 },
      counters: {
        high_wall: 0.6,
        thick_wall: 0.9,
        heavy_gate: 0.92,
        dense_infantry: 0.95,
        ranged_towers: 0.72
      },
      pathWeights: { wallBreak: 2.2, gateBreak: 1.6, dangerAvoid: 0.1 },
      capabilities: {
        trapResist: 0.55,
        targetPriorities: ['king', 'defender', 'gate', 'blocking_wall']
      },
      reward: { crowns: 125, score: 340, xp: 95, salvageOre: 6, salvageStone: 4 },
      visual: { primary: '#991b1b', secondary: '#111827', trim: '#fbbf24', weaponStyle: 'warhammer', width: 32, height: 44, badge: 'DOWÓDCA' }
    },
    {
      id: 'grand_sapper_commander',
      name: 'Mistrz Saperów Wroga',
      title: 'Dowódca Podkopów i Drabin (Boss)',
      description: 'Taktyczny dowódca łączący podkopywanie fundamentów, rozstawianie haków i rozbrajanie pułapek przed główną kolumną.',
      archetype: ARCHETYPES.BOSS,
      tier: 4,
      minWave: 8,
      spawnCost: 155,
      spawnWeight: 0.35,
      squadMin: 1,
      squadMax: 1,
      hp: 1450,
      armor: 36,
      atkUnit: 58,
      atkBlock: 115,
      atkSpeed: 0.92,
      range: 2.0,
      moveSpeed: 0.94,
      mass: 3.0,
      knockbackRes: 0.82,
      auraRadius: 7.0,
      auraAtkBonus: 0.22,
      blockMultipliers: { dirt: 4.2, rock: 3.0, stone: 2.1, reinforced: 1.6, gate: 2.3, trap: 3.0 },
      counters: {
        high_wall: 0.9,
        thick_wall: 0.92,
        heavy_gate: 0.88,
        underground_guard: 0.9,
        traps_and_mines: 0.95,
        ranged_towers: 0.78
      },
      pathWeights: { digDirt: 1.1, digRock: 1.9, ladderClimb: 1.2, wallBreak: 2.0 },
      capabilities: {
        trapResist: 0.7,
        ladder: { maxWallHeight: 12, deployTimeSec: 1.6, climbSpeed: 1.3, leaveForAllies: true, charges: 3 },
        tunnel: { digSpeedDirt: 2.0, digSpeedRock: 1.35, preferredDepth: 5, tunnelHeight: 2, canCollapseTrap: true }
      },
      reward: { crowns: 165, score: 440, xp: 120, salvageOre: 8, salvageWood: 6 },
      visual: { primary: '#7f1d1d', secondary: '#18181b', trim: '#f97316', weaponStyle: 'siege_axe', width: 32, height: 44, badge: 'MISTRZ OBLĘŻ.' }
    }
  ];

  // -------------------------------------------------------------------------
  // [06] GENERATOR WEKTOROWYCH SYLWETEK I IKON SVG (ZERO EMOJI)
  // -------------------------------------------------------------------------
  function escXml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function buildEnemyWeaponSvg(style, primary, trim) {
    switch (style) {
      case 'tower_shield':
        return `<rect x="4" y="10" width="6.5" height="17" rx="1.5" fill="#475569" stroke="${trim}" stroke-width="1.5"/><line x1="7.2" y1="12" x2="7.2" y2="25" stroke="${primary}" stroke-width="1.5"/>`;
      case 'maul':
      case 'warhammer':
        return `<line x1="7" y1="9" x2="7" y2="28" stroke="#92400e" stroke-width="2.2"/><rect x="3" y="6" width="8.5" height="5.5" rx="1" fill="#e2e8f0" stroke="${primary}" stroke-width="1"/>`;
      case 'powder_keg':
        return `<rect x="4" y="15" width="7.5" height="9" rx="2" fill="#7c2d12" stroke="${trim}" stroke-width="1.2"/><circle cx="7.8" cy="12.5" r="2" fill="#fbbf24"/>`;
      case 'ladder':
      case 'grapple':
        return `<line x1="5" y1="4" x2="5" y2="29" stroke="#d97706" stroke-width="1.8"/><line x1="9.5" y1="4" x2="9.5" y2="29" stroke="#d97706" stroke-width="1.8"/><path d="M5 8h4.5M5 13h4.5M5 18h4.5M5 23h4.5" stroke="#fde68a" stroke-width="1.3"/>`;
      case 'pickaxe':
      case 'heavy_drill':
        return `<line x1="8" y1="10" x2="8" y2="28" stroke="#92400e" stroke-width="2"/><path d="M3 12 Q8 7 13 12" fill="none" stroke="#e2e8f0" stroke-width="2.2" stroke-linecap="round"/>`;
      case 'harpoon':
      case 'pontoon':
        return `<line x1="6.5" y1="5" x2="6.5" y2="29" stroke="#bae6fd" stroke-width="2"/><polygon points="6.5,2 3.5,8.5 9.5,8.5" fill="${primary}"/>`;
      case 'bow':
        return `<path d="M9 9 C3 13 3 21 9 25" fill="none" stroke="${trim}" stroke-width="2"/><line x1="9" y1="9" x2="9" y2="25" stroke="#cbd5e1" stroke-width="1"/>`;
      case 'crossbow':
        return `<line x1="2" y1="18" x2="12" y2="18" stroke="#cbd5e1" stroke-width="2.2"/><path d="M5 12 C2 15 2 21 5 24" fill="none" stroke="${trim}" stroke-width="2"/>`;
      case 'lance':
        return `<line x1="2" y1="15" x2="26" y2="19" stroke="#e2e8f0" stroke-width="2.2"/><polygon points="1,15 6,12.5 6,17.5" fill="${primary}"/>`;
      default:
        return `<line x1="7" y1="8" x2="7" y2="25" stroke="#e2e8f0" stroke-width="2.2"/><line x1="4" y1="21" x2="10" y2="21" stroke="${primary}" stroke-width="2"/>`;
    }
  }

  function renderEnemySvg(enemyId, options = {}) {
    const def = getEnemy(enemyId);
    if (!def) return '';
    const size = clampNum(options.size, 18, 96, 36);
    const primary = escXml(def.visual.primary);
    const secondary = escXml(def.visual.secondary);
    const trim = escXml(def.visual.trim);

    // Specjalny rysunek dla machin oblężniczych (taran / pawężnica) — zwrócone w lewo (kierunek ataku)
    if (def.archetype === ARCHETYPES.SIEGE) {
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 32" aria-hidden="true">`
        + `<polygon points="6,11 18,5 30,11 30,24 6,24" fill="${secondary}" stroke="${primary}" stroke-width="1.8"/>`
        + `<rect x="2" y="15" width="18" height="4.5" rx="1.2" fill="#cbd5e1" stroke="${primary}" stroke-width="1"/>`
        + `<circle cx="11" cy="26" r="3.6" fill="#1e293b" stroke="${trim}" stroke-width="1.6"/>`
        + `<circle cx="25" cy="26" r="3.6" fill="#1e293b" stroke="${trim}" stroke-width="1.6"/>`
        + `</svg>`;
    }

    const isBoss = def.archetype === ARCHETYPES.BOSS;
    const crownOrHorns = isBoss
      ? `<path d="M12 8 L10 3 L14.5 6.5 L16 3 L17.5 6.5 L22 3 L20 8 Z" fill="${trim}"/>`
      : `<path d="M11.5 10 Q16 5.5 20.5 10 Z" fill="${primary}"/>`;

    const weapon = buildEnemyWeaponSvg(def.visual.weaponStyle, primary, trim);

    return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">`
      + `<rect x="11" y="15.5" width="11" height="10.5" rx="3" fill="${secondary}" stroke="${primary}" stroke-width="1.6"/>`
      + `<path d="M22 17 L25 25 L21 25 Z" fill="${primary}" opacity="0.85"/>`
      + `<line x1="14" y1="26" x2="14" y2="30" stroke="#94a3b8" stroke-width="2.2" stroke-linecap="round"/>`
      + `<line x1="19" y1="26" x2="19" y2="30" stroke="#94a3b8" stroke-width="2.2" stroke-linecap="round"/>`
      + `<circle cx="16.5" cy="11" r="4.4" fill="#fca5a5"/>`
      + crownOrHorns
      + weapon
      + `</svg>`;
  }

  // -------------------------------------------------------------------------
  // [07] FABRYKA INSTANCJI, SKALOWANIE FALI, OBRAŻENIA W BUDOWLE I STATUSY
  // -------------------------------------------------------------------------
  let enemySeq = 1;

  function computeWaveScaling(waveNumber, difficulty = 'normal') {
    const w = Math.max(1, Number(waveNumber) || 1);
    const diffMap = {
      easy:      { hp: 0.82, atk: 0.82, armor: 0.85, reward: 1.1 },
      normal:    { hp: 1.0,  atk: 1.0,  armor: 1.0,  reward: 1.0 },
      hard:      { hp: 1.24, atk: 1.2,  armor: 1.2,  reward: 1.15 },
      nightmare: { hp: 1.52, atk: 1.42, armor: 1.38, reward: 1.35 }
    };
    const d = diffMap[difficulty] || diffMap.normal;
    const growthHp = 1 + (w - 1) * 0.14 + Math.pow(Math.max(0, w - 4), 1.25) * 0.03;
    const growthAtk = 1 + (w - 1) * 0.09 + Math.max(0, w - 5) * 0.02;
    const growthArmor = 1 + (w - 1) * 0.06;

    return {
      hpMult: Math.round(growthHp * d.hp * 100) / 100,
      atkMult: Math.round(growthAtk * d.atk * 100) / 100,
      armorMult: Math.round(growthArmor * d.armor * 100) / 100,
      rewardMult: Math.round((1 + (w - 1) * 0.08) * d.reward * 100) / 100
    };
  }

  function createEnemyInstance(enemyId, opts = {}) {
    const def = getEnemy(enemyId);
    if (!def) {
      throw new Error(`[${NAMESPACE}] Próba utworzenia nieistniejącego wroga: "${enemyId}".`);
    }

    const waveNum = Math.max(1, Number(opts.wave) || 1);
    const difficulty = opts.difficulty || 'normal';
    const scale = computeWaveScaling(waveNum, difficulty);
    const maxHp = Math.round(def.stats.hp * scale.hpMult);

    return {
      uid: opts.uid || `e_${Date.now().toString(36)}_${enemySeq++}`,
      defId: def.id,
      archetype: def.archetype,
      waveSpawned: waveNum,
      difficulty,
      state: ENEMY_STATES.MARCHING,
      facing: -1, // Zawsze nacierają z prawej w lewo (ku Królowi)
      x: Number.isFinite(opts.x) ? opts.x : 0,
      y: Number.isFinite(opts.y) ? opts.y : 0,
      vx: 0,
      vy: 0,
      hp: Number.isFinite(opts.hp) ? Math.min(maxHp, Math.max(1, opts.hp)) : maxHp,
      maxHp,
      armor: Math.round(def.stats.armor * scale.armorMult * 10) / 10,
      atkUnit: Math.round(def.stats.atkUnit * scale.atkMult * 10) / 10,
      atkBlock: Math.round(def.stats.atkBlock * scale.atkMult * 10) / 10,
      atkCooldownSec: 0,
      ladderChargesLeft: def.capabilities.ladder ? def.capabilities.ladder.charges : 0,
      ladderDeployProgress: 0,
      digProgress: 0,
      currentPath: [],
      pathIndex: 0,
      targetUid: null,
      targetBlockKey: null,
      // Rejestr przyczyn spowolnienia / obrażeń przekazywany do pamięci Adaptacyjnego AI przy śmierci
      telemetry: {
        spawnX: Number.isFinite(opts.x) ? opts.x : 0,
        minXReached: Number.isFinite(opts.x) ? opts.x : 0,
        damageFromArrows: 0,
        damageFromMelee: 0,
        damageFromTraps: 0,
        timeBlockedByWallSec: 0,
        timeBlockedByGateSec: 0,
        timeInWaterMoatSec: 0,
        timeInTunnelSec: 0,
        blocksDestroyed: 0,
        causeOfDeath: null
      },
      statuses: {
        slowMult: 1.0,
        slowSec: 0,
        burnDps: 0,
        burnSec: 0,
        stunSec: 0
      },
      reward: {
        crowns: Math.max(1, Math.round(def.reward.crowns * scale.rewardMult)),
        score:  Math.max(5, Math.round(def.reward.score * scale.rewardMult)),
        xp:     def.reward.xp,
        salvageWood:  def.reward.salvageWood,
        salvageStone: def.reward.salvageStone,
        salvageOre:   def.reward.salvageOre
      }
    };
  }

  function computeBlockDamage(inst, material = 'wood', blockCategory = 'wall') {
    const def = getEnemy(inst.defId);
    if (!def) return 0;
    const matMult = def.blockMultipliers[material] != null ? def.blockMultipliers[material] : 1.0;
    const catMult = def.blockMultipliers[blockCategory] != null ? def.blockMultipliers[blockCategory] : 1.0;
    const combined = Math.max(matMult, (matMult + catMult) * 0.5);
    return Math.max(1, Math.round(inst.atkBlock * combined));
  }

  function applyDamageToEnemy(inst, rawDamage, meta = {}) {
    if (!inst || inst.state === ENEMY_STATES.DEAD) {
      return { damageDealt: 0, killed: false };
    }
    const def = getEnemy(inst.defId);
    const sourceType = meta.sourceType || 'melee'; // 'arrow' | 'heavy_bolt' | 'melee' | 'trap' | 'fire'
    const armorPierce = clampNum(meta.armorPierce, 0, 1.0, 0);

    let dmg = Math.max(0, Number(rawDamage) || 0);

    // Blok tarczą przeciwko zwykłym strzałom z dystansu
    if (def && sourceType === 'arrow' && def.stats.shieldBlock > 0) {
      dmg *= (1 - def.stats.shieldBlock);
    } else if (def && sourceType === 'heavy_bolt' && def.stats.shieldBlock > 0) {
      dmg *= (1 - def.stats.shieldBlock * 0.35);
    }

    // Odporność na pułapki
    if (def && sourceType === 'trap' && def.capabilities.trapResist > 0) {
      dmg *= (1 - def.capabilities.trapResist);
    }

    // Redukcja przez pancerz
    const effArmor = inst.armor * (1 - armorPierce);
    const reduction = effArmor / (effArmor + 65);
    dmg = Math.max(1, Math.round(dmg * (1 - reduction)));

    inst.hp = Math.max(0, inst.hp - dmg);

    if (sourceType === 'arrow' || sourceType === 'heavy_bolt') {
      inst.telemetry.damageFromArrows += dmg;
    } else if (sourceType === 'trap') {
      inst.telemetry.damageFromTraps += dmg;
    } else {
      inst.telemetry.damageFromMelee += dmg;
    }

    if (inst.hp <= 0) {
      inst.state = ENEMY_STATES.DEAD;
      inst.telemetry.causeOfDeath = sourceType;
      if (def && def.hooks.onDeath) {
        def.hooks.onDeath(inst, meta);
      }
      return { damageDealt: dmg, killed: true, reward: inst.reward, telemetry: inst.telemetry };
    }

    return { damageDealt: dmg, killed: false };
  }

  function applyStatusEffect(inst, status = {}) {
    if (!inst || inst.state === ENEMY_STATES.DEAD) return;
    if (status.slowMult && status.slowSec) {
      inst.statuses.slowMult = Math.min(inst.statuses.slowMult, clampNum(status.slowMult, 0.2, 1.0, 0.6));
      inst.statuses.slowSec = Math.max(inst.statuses.slowSec, clampNum(status.slowSec, 0.1, 30, 2));
    }
    if (status.burnDps && status.burnSec) {
      inst.statuses.burnDps = Math.max(inst.statuses.burnDps, clampNum(status.burnDps, 1, 150, 8));
      inst.statuses.burnSec = Math.max(inst.statuses.burnSec, clampNum(status.burnSec, 0.2, 20, 3));
    }
    if (status.stunSec) {
      const def = getEnemy(inst.defId);
      const res = def ? def.stats.knockbackRes : 0;
      const dur = clampNum(status.stunSec, 0.1, 8, 1) * (1 - res * 0.7);
      inst.statuses.stunSec = Math.max(inst.statuses.stunSec, dur);
    }
  }

  function tickEnemyStatuses(inst, dtSec) {
    if (!inst || inst.state === ENEMY_STATES.DEAD) return { killed: false, moveMult: 0 };
    const dt = Math.max(0, Number(dtSec) || 0);
    inst.atkCooldownSec = Math.max(0, inst.atkCooldownSec - dt);

    if (inst.x < inst.telemetry.minXReached) {
      inst.telemetry.minXReached = inst.x;
    }

    if (inst.statuses.stunSec > 0) {
      inst.statuses.stunSec = Math.max(0, inst.statuses.stunSec - dt);
      return { killed: false, moveMult: 0, stunned: true };
    }

    if (inst.statuses.slowSec > 0) {
      inst.statuses.slowSec = Math.max(0, inst.statuses.slowSec - dt);
      if (inst.statuses.slowSec <= 0) inst.statuses.slowMult = 1.0;
    }

    if (inst.statuses.burnSec > 0) {
      inst.statuses.burnSec = Math.max(0, inst.statuses.burnSec - dt);
      const res = applyDamageToEnemy(inst, inst.statuses.burnDps * dt, { sourceType: 'fire', armorPierce: 0.5 });
      if (res.killed) return { killed: true, moveMult: 0, reward: res.reward, telemetry: res.telemetry };
      if (inst.statuses.burnSec <= 0) inst.statuses.burnDps = 0;
    }

    return { killed: false, moveMult: inst.statuses.slowMult, stunned: false };
  }

  // -------------------------------------------------------------------------
  // [08] INTERFEJS POD ADAPTACYJNE AI (DOBÓR SKŁADU KONTRUJĄCEGO I WAGI A*)
  // -------------------------------------------------------------------------
  function getEligibleEnemies(waveNumber, options = {}) {
    const w = Math.max(1, Number(waveNumber) || 1);
    const waterEnabled = options.waterEnabled !== false;
    const includeBoss = Boolean(options.includeBoss);

    return Array.from(registry.values()).filter((e) => {
      if (e.minWave > w) return false;
      if (!waterEnabled && e.requiresWater) return false;
      if (!includeBoss && e.archetype === ARCHETYPES.BOSS) return false;
      return true;
    });
  }

  /**
   * Wylicza wagę wyboru każdego typu wroga dla danej fali, łącząc:
   *  - bazową wagę katalogową,
   *  - profil fali (oddech / pancerna / rajd / podkop / wielotorowa),
   *  - wyuczone doświadczenie Adaptacyjnego AI (barrierScores z bieżącej gry).
   * Uwaga: poziom wpływu AI rośnie powoli (learningStrength 0..1), aby wrogowie
   * nie uczyli się natychmiast z fali na falę.
   */
  function scoreCandidatesForWave(waveNumber, aiKnowledge = {}, options = {}) {
    const profile = WAVE_PROFILES[(options.profileId || 'BALANCED').toUpperCase()]
      || Object.values(WAVE_PROFILES).find((p) => p.id === options.profileId)
      || WAVE_PROFILES.BALANCED;

    const candidates = getEligibleEnemies(waveNumber, options);
    const barrierScores = aiKnowledge && typeof aiKnowledge.barriers === 'object' ? aiKnowledge.barriers : {};
    const learningStrength = clampNum(aiKnowledge && aiKnowledge.learningStrength, 0, 1.0, 0);

    return candidates.map((def) => {
      let weight = def.spawnWeight;

      if (profile.preferredArchetypes.indexOf(def.archetype) >= 0) {
        weight *= 1.55;
      }

      // Wkład adaptacyjnej pamięci AI — stopniowe premiowanie jednostek kontrujących wykryte przeszkody
      let counterFit = 0;
      Object.keys(barrierScores).forEach((bKey) => {
        const pressure = clampNum(barrierScores[bKey], 0, 1.0, 0);
        const fit = def.counters[bKey] || 0;
        counterFit += pressure * fit;
      });

      if (learningStrength > 0 && counterFit > 0) {
        weight *= (1 + counterFit * learningStrength * 2.1);
      }

      return {
        def,
        weight: Math.max(0.05, Math.round(weight * 1000) / 1000),
        counterFit: Math.round(counterFit * 100) / 100
      };
    });
  }

  function getPathCostForTile(enemyId, tileKind) {
    const def = getEnemy(enemyId);
    if (!def) return 10;
    const pw = def.pathWeights;
    return pw[tileKind] != null ? pw[tileKind] : pw.ground;
  }

  // -------------------------------------------------------------------------
  // [09] MODEL WIDOKU ZWIADU FALI ORAZ SERIALIZACJA INSTANCJI POD SAVE/LOAD
  // -------------------------------------------------------------------------
  function buildScoutPreviewList(waveRoster) {
    if (!Array.isArray(waveRoster)) return [];
    const counts = new Map();
    waveRoster.forEach((item) => {
      const id = typeof item === 'string' ? item : item.defId;
      const qty = typeof item === 'string' ? 1 : (Number(item.count) || 1);
      counts.set(id, (counts.get(id) || 0) + qty);
    });

    const out = [];
    counts.forEach((count, defId) => {
      const def = getEnemy(defId);
      if (!def) return;
      out.push({
        defId: def.id,
        name: def.name,
        archetype: def.archetype,
        archetypeLabel: ARCHETYPE_META[def.archetype] ? ARCHETYPE_META[def.archetype].label : def.archetype,
        badge: def.visual.badge,
        accent: def.visual.primary,
        count,
        svgHtml: renderEnemySvg(def.id, { size: 30 }),
        tacticHint: def.description
      });
    });

    return out.sort((a, b) => b.count - a.count);
  }

  function serializeEnemyInstance(inst) {
    return {
      v: SCHEMA_VERSION,
      uid: inst.uid,
      defId: inst.defId,
      waveSpawned: inst.waveSpawned,
      difficulty: inst.difficulty,
      state: inst.state,
      x: inst.x,
      y: inst.y,
      hp: inst.hp,
      atkCooldownSec: inst.atkCooldownSec,
      ladderChargesLeft: inst.ladderChargesLeft,
      ladderDeployProgress: inst.ladderDeployProgress,
      digProgress: inst.digProgress,
      targetUid: inst.targetUid,
      targetBlockKey: inst.targetBlockKey,
      telemetry: Object.assign({}, inst.telemetry),
      statuses: Object.assign({}, inst.statuses)
    };
  }

  function deserializeEnemyInstance(raw) {
    if (!raw || typeof raw !== 'object' || !getEnemy(raw.defId)) return null;
    const inst = createEnemyInstance(raw.defId, {
      uid: raw.uid,
      wave: raw.waveSpawned,
      difficulty: raw.difficulty,
      x: raw.x,
      y: raw.y,
      hp: raw.hp
    });
    if (raw.state && Object.values(ENEMY_STATES).indexOf(raw.state) >= 0) {
      inst.state = raw.state;
    }
    inst.atkCooldownSec = Math.max(0, Number(raw.atkCooldownSec) || 0);
    inst.ladderChargesLeft = Math.max(0, Math.round(Number(raw.ladderChargesLeft) || 0));
    inst.ladderDeployProgress = Math.max(0, Number(raw.ladderDeployProgress) || 0);
    inst.digProgress = Math.max(0, Number(raw.digProgress) || 0);
    inst.targetUid = raw.targetUid || null;
    inst.targetBlockKey = raw.targetBlockKey || null;
    if (raw.telemetry && typeof raw.telemetry === 'object') {
      inst.telemetry = Object.assign(inst.telemetry, raw.telemetry);
    }
    if (raw.statuses && typeof raw.statuses === 'object') {
      inst.statuses = Object.assign(inst.statuses, raw.statuses);
    }
    return inst;
  }

  // -------------------------------------------------------------------------
  // [10] REJESTR GLOBALNY window.KoloniaWrogowie I PUBLICZNE API
  // -------------------------------------------------------------------------
  const registry = new Map();

  function registerEnemy(raw, fallbackArchetype) {
    const entry = normalizeEnemyEntry(raw, fallbackArchetype);
    registry.set(entry.id, entry);
    return entry;
  }

  function registerMany(list, fallbackArchetype) {
    if (!Array.isArray(list)) return [];
    return list.map((item) => registerEnemy(item, fallbackArchetype));
  }

  registerMany(INITIAL_CORE_ENEMIES);
  registerMany(INITIAL_SPECIALIST_ENEMIES);
  registerMany(INITIAL_SIEGE_AND_BOSSES);

  function getEnemy(id) {
    return registry.get(id) || null;
  }

  function listEnemies(filter = {}) {
    const all = Array.from(registry.values());
    if (!filter || typeof filter !== 'object') return all;
    return all.filter((e) => {
      if (filter.archetype && e.archetype !== filter.archetype) return false;
      if (filter.maxWave && e.minWave > filter.maxWave) return false;
      if (filter.waterEnabled === false && e.requiresWater) return false;
      if (filter.tier && e.tier !== filter.tier) return false;
      return true;
    });
  }

  window[NAMESPACE] = Object.freeze({
    SCHEMA_VERSION,
    ARCHETYPES,
    ARCHETYPE_META,
    ENEMY_STATES,
    DEFENSE_BARRIERS,
    WAVE_PROFILES,
    registerEnemy,
    registerMany,
    getEnemy,
    listEnemies,
    getEligibleEnemies,
    scoreCandidatesForWave,
    getPathCostForTile,
    renderEnemySvg,
    computeWaveScaling,
    createEnemyInstance,
    computeBlockDamage,
    applyDamageToEnemy,
    applyStatusEffect,
    tickEnemyStatuses,
    buildScoutPreviewList,
    serializeEnemyInstance,
    deserializeEnemyInstance
  });
})();
