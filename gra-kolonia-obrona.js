/* ==========================================================================
   # MODUŁ: gra-kolonia-obrona.js
   # ETAP: Etap 3 — Obrona, AI i fizyka (Waga 3 / Wysoka)
   # ZAKRES: Silnik obrony, fortyfikacji, fal wroga i Tronu Króla działający
             w pełnym czasie rzeczywistym: HP i pancerz budowli, obrót,
             otwieranie bram i rozbiórka, rejestr zniszczeń oraz jednorazowy
             przycisk „Napraw wszystko” po wygranej fali, odliczanie do fal,
             losowy limit przesunięć fali za walutę per fala, zmienny reżyser
             trudności (fale oddechu, pancerne, szybki rajd, podkop, bossowie),
             blokada budowy i przebudowy w trakcie fali, interwencyjny zakup
             i przedłużanie czasowych kontraktów najemników (po fali wspierają
             prace), obsługa wież/balist/pułapek/min DLC, warunek porażki
             Tronu Króla oraz pełna serializacja stanu obrony pod zapis .json.
   # ZALEŻNOŚCI: Opcjonalnie window.KoloniaObronaKatalog, window.KoloniaSwiat,
                 window.KoloniaEkonomia, window.KoloniaJednostki,
                 window.KoloniaWrogowie.
   # SEKCJE:
     - [01] Stałe faz walki, progi opóźnień fal i parametry Tronu Króla
     - [02] Fabryka stanu obrony i losowanie limitu przesunięć per fala
     - [03] Opóźnianie fali za walutę oraz wcześniejsze wywołanie fali
     - [04] Reżyser fal i generowanie wielotorowych składów napastników
     - [05] Blokada w trakcie fali, interwencyjny najem i kontrakty najemników
     - [06] Obrażenia w budowle, Tron Króla, rejestr zniszczeń i „Napraw wszystko”
     - [07] Obrót, rozbiórka, ulepszanie i przełączanie bram
     - [08] Wieże, balisty, pułapki, miny DLC, pociski i pętla czasu obrony
     - [09] Podsumowanie HUD walki oraz serializacja Save/Load (.json)
     - [10] Publiczne API modułu window.KoloniaObrona
   ========================================================================== */
(function () {
  'use strict';

  const NAMESPACE = 'KoloniaObrona';
  const SCHEMA_VERSION = 1;

  // -------------------------------------------------------------------------
  // [01] STAŁE FAZ WALKI, PROGI OPÓŹNIEŃ FAL I PARAMETRY TRONU KRÓLA
  // -------------------------------------------------------------------------
  const WAVE_PHASES = Object.freeze({
    PREP:    'prep',    // Odliczanie przed falą (budowa, kopanie, opóźnianie, naprawa)
    ACTIVE:  'active',  // Aktywny atak (blokada budowy i kopania, tylko najemnicy i bramy)
    VICTORY: 'victory', // Chwilowy stan przejściowy po wygraniu fali
    DEFEAT:  'defeat'   // Tron Króla po lewej stronie został zniszczony
  });

  const DELAY_STEP_SEC = 35;
  const BASE_DELAY_COST_CROWNS = 45;
  const FIRST_WAVE_PREP_SEC = 135;
  const NEXT_WAVE_PREP_SEC = 95;
  const EARLY_CALL_CROWN_PER_SEC = 0.65;

  // -------------------------------------------------------------------------
  // [02] FABRYKA STANU OBRONY I LOSOWANIE LIMITU PRZESUNIĘĆ PER FALA
  // -------------------------------------------------------------------------
  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  /**
   * Losuje osobny limit możliwych opóźnień (przesunięć w czasie za walutę)
   * dla każdej kolejnej fali: od 0 (brak możliwości odwlekania) do 4.
   */
  function rollWaveDelayLimit(waveNumber, rngFn) {
    const r = typeof rngFn === 'function' ? rngFn() : Math.random();
    const w = Math.max(1, Number(waveNumber) || 1);

    if (w === 1) {
      if (r < 0.12) return 1;
      if (r < 0.55) return 2;
      if (r < 0.88) return 3;
      return 4;
    }

    if (r < 0.15) return 0; // Fala nie pozwala na dalsze odwlekanie
    if (r < 0.48) return 1;
    if (r < 0.80) return 2;
    if (r < 0.94) return 3;
    return 4;
  }

  function createDefenseState(options = {}) {
    const tempoMult = clampNum(options.waveTempoMult, 0.6, 1.8, 1.0);
    const rngFn = typeof options.rng === 'function' ? options.rng : null;
    const initialDelayLimit = rollWaveDelayLimit(1, rngFn);
    const firstPrep = Math.round(FIRST_WAVE_PREP_SEC / tempoMult);

    return {
      schemaVersion: SCHEMA_VERSION,
      phase: WAVE_PHASES.PREP,
      waveNumber: 1,
      waveProfileId: 'balanced',
      waveProfileName: 'Natarcie Wielotorowe',
      prepRemainingSec: firstPrep,
      prepTotalSec: firstPrep,
      waveElapsedSec: 0,
      victoryBannerSec: 0,

      // Losowy limit przesunięć fali za walutę per fala
      delays: {
        limitForWave: initialDelayLimit,
        usedForWave: 0,
        remainingForWave: initialDelayLimit,
        stepSec: DELAY_STEP_SEC
      },

      // Tron Króla na stałe po lewej stronie mapy
      throne: {
        hp: 1500,
        maxHp: 1500,
        armor: 20,
        lastHitAtSec: -999,
        underAttackTimerSec: 0
      },

      // Aktywne byty pola bitwy
      enemies: [],          // Instancje z KoloniaWrogowie
      projectiles: [],      // { id, x, y, targetUid, damage, armorPierce, splashRadius, sourceType, team, color, ttl }
      floatingTexts: [],    // { id, x, y, vy, text, color, ttl, maxTtl }
      pendingSpawns: [],    // { defId, wave, difficulty, delaySec, spawnX, y }
      upcomingRosterPreview: [], // Zwiad nadchodzącej fali pod HUD

      // Rejestr zniszczeń pod jednorazowe „Napraw wszystko” po wygranej fali
      destroyedRegistry: [], // { uid, defId, gridX, gridY, orientation, level, destroyedWave }
      repairAllAvailable: false,
      lastWaveSummary: null,

      // Najemnicy i interwencje
      activeMercenaryCount: 0,
      hiredDuringCurrentWave: 0,

      // Telemetria bieżącej fali dla Adaptacyjnego AI (gra-kolonia-ai.js)
      waveTelemetry: createEmptyTelemetry(1)
    };
  }

  function createEmptyTelemetry(waveNumber) {
    return {
      waveNumber: Math.max(1, Number(waveNumber) || 1),
      spawnedCount: 0,
      killedCount: 0,
      leakedToKing: 0,
      blocksDestroyed: 0,
      laddersDeployed: 0,
      tunnelsDug: 0,
      moatsCrossed: 0,
      arrowsDamage: 0,
      meleeDamage: 0,
      trapDamage: 0,
      outcome: 'pending' // 'pending' | 'won' | 'lost'
    };
  }

  // -------------------------------------------------------------------------
  // [03] OPÓŹNIANIE FALI ZA WALUTĘ ORAZ WCZEŚNIEJSZE WYWOŁANIE FALI
  // -------------------------------------------------------------------------
  function computeWaveDelayCost(defense, economy) {
    const used = defense && defense.delays ? defense.delays.usedForWave : 0;
    const wave = defense ? defense.waveNumber : 1;
    const discount = economy && economy.lastTickReport
      ? clampNum(economy.lastTickReport.waveDelayDiscount, 0, 0.4, 0)
      : 0;

    const rawCost = (BASE_DELAY_COST_CROWNS + wave * 12) * Math.pow(1.45, used);
    return Math.max(10, Math.round(rawCost * (1 - discount)));
  }

  function delayNextWave(defense, economy) {
    if (!defense || defense.phase !== WAVE_PHASES.PREP) {
      return { ok: false, reason: 'Fala nie znajduje się w fazie odliczania.' };
    }
    const d = defense.delays;
    if (d.remainingForWave <= 0) {
      return {
        ok: false,
        reason: `Wyczerpano wylosowany limit przesunięć dla fali ${defense.waveNumber} (${d.limitForWave}). Fala musi uderzyć.`
      };
    }

    const cost = computeWaveDelayCost(defense, economy);
    const eco = window.KoloniaEkonomia;
    if (!eco || !eco.spendCost(economy, { crowns: cost })) {
      return { ok: false, reason: `Brakuje ${cost} Koron na opóźnienie fali.`, cost };
    }

    d.usedForWave += 1;
    d.remainingForWave = Math.max(0, d.limitForWave - d.usedForWave);
    defense.prepRemainingSec += d.stepSec;
    defense.prepTotalSec += d.stepSec;

    pushFloatingText(defense, 16, 18, `+${d.stepSec}s opóźnienia fali`, '#facc15', 2.2);
    return {
      ok: true,
      cost,
      addedSec: d.stepSec,
      remainingDelays: d.remainingForWave,
      prepRemainingSec: defense.prepRemainingSec
    };
  }

  function callWaveEarly(defense, world, economy, aiKnowledge, options = {}) {
    if (!defense || defense.phase !== WAVE_PHASES.PREP) {
      return { ok: false, reason: 'Można przyspieszyć tylko falę w fazie odliczania.' };
    }
    const skippedSec = Math.max(0, Math.floor(defense.prepRemainingSec));
    const earlyBonus = Math.min(90, Math.round(skippedSec * EARLY_CALL_CROWN_PER_SEC));
    const eco = window.KoloniaEkonomia;
    if (eco && economy && earlyBonus > 0) {
      eco.addResources(economy, { crowns: earlyBonus });
      pushFloatingText(defense, 14, 20, `+${earlyBonus} Koron za wczesny szturm`, '#34d399', 2.4);
    }
    defense.prepRemainingSec = 0;
    const res = startWave(defense, world, aiKnowledge, options);
    return Object.assign({ earlyBonus }, res);
  }

  // -------------------------------------------------------------------------
  // [04] REŻYSER FAL I GENEROWANIE WIELOTOROWYCH SKŁADÓW NAPASTNIKÓW
  // -------------------------------------------------------------------------
  function pickWaveProfile(waveNumber, rngFn) {
    const eMod = window.KoloniaWrogowie;
    const r = typeof rngFn === 'function' ? rngFn() : Math.random();
    const w = Math.max(1, Number(waveNumber) || 1);

    if (!eMod || !eMod.WAVE_PROFILES) {
      return { id: 'balanced', name: 'Natarcie Wielotorowe', budgetMult: 1.0, lootMult: 1.0 };
    }
    const P = eMod.WAVE_PROFILES;

    if (w >= 5 && w % 5 === 0) return P.BOSS_ASSAULT;
    if (w >= 2 && r < 0.18) return P.BREATHER;
    if (w >= 4 && r < 0.36) return P.SUBTERRANEAN;
    if (w >= 3 && r < 0.56) return P.ARMORED_SIEGE;
    if (w >= 2 && r < 0.74) return P.FAST_RAID;
    return P.BALANCED;
  }

  function buildWaveRoster(waveNumber, world, aiKnowledge, options = {}) {
    const eMod = window.KoloniaWrogowie;
    const sw = window.KoloniaSwiat;
    if (!eMod) return [];

    const rngFn = typeof options.rng === 'function' ? options.rng : null;
    const profile = options.profile || pickWaveProfile(waveNumber, rngFn);
    const diff = (world && world.config && world.config.difficulty) || 'normal';
    const waterEnabled = world ? world.config.waterEnabled !== false : true;

    const diffBudgetMult = diff === 'easy'
      ? 0.78
      : (diff === 'hard' ? 1.24 : (diff === 'nightmare' ? 1.52 : 1.0));
    const budget = Math.round(
      (85 + waveNumber * 48 + Math.pow(waveNumber, 1.35) * 14) * profile.budgetMult * diffBudgetMult
    );

    const scored = eMod.scoreCandidatesForWave(waveNumber, aiKnowledge, {
      profileId: profile.id,
      waterEnabled,
      includeBoss: profile.id === 'boss_assault' || (waveNumber >= 6 && waveNumber % 3 === 0)
    });

    if (!scored.length) return [];

    const roster = [];
    let remaining = budget;
    let safety = 0;

    const addGroup = (defId, qty) => {
      const existing = roster.find((g) => g.defId === defId);
      if (existing) existing.count += qty;
      else roster.push({ defId, count: qty });
    };

    // Wielotorowość od 2. fali: gwarantowana obecność specjalistów atakujących różnymi drogami
    const ensureArchetype = (archetype) => {
      const match = scored.find((s) => s.def.archetype === archetype && s.def.spawnCost <= remaining);
      if (match) {
        addGroup(match.def.id, 1);
        remaining -= match.def.spawnCost;
      }
    };

    if (waveNumber >= 2) {
      ensureArchetype('demolisher');
      ensureArchetype('climber');
    }
    if (waveNumber >= 3) {
      ensureArchetype('tunneler');
    }
    if (waveNumber >= 2 && waterEnabled && sw && world && typeof sw.analyzeDefenseProfile === 'function') {
      const defProf = sw.analyzeDefenseProfile(world);
      if (defProf.waterMoatTiles > 0) {
        ensureArchetype('swimmer');
      }
    }

    while (remaining >= 10 && safety < 240) {
      safety += 1;
      const affordable = scored.filter((s) => s.def.spawnCost <= remaining);
      if (!affordable.length) break;

      const totalWeight = affordable.reduce((acc, s) => acc + s.weight, 0);
      let roll = (rngFn ? rngFn() : Math.random()) * totalWeight;
      let chosen = affordable[affordable.length - 1];
      for (let i = 0; i < affordable.length; i++) {
        roll -= affordable[i].weight;
        if (roll <= 0) {
          chosen = affordable[i];
          break;
        }
      }

      const maxGroup = Math.min(
        chosen.def.squadSize.max,
        Math.max(1, Math.floor(remaining / chosen.def.spawnCost))
      );
      const count = (chosen.def.archetype === 'boss' || chosen.def.archetype === 'siege')
        ? 1
        : Math.max(
            1,
            Math.min(
              maxGroup,
              chosen.def.squadSize.min + Math.floor((rngFn ? rngFn() : Math.random()) * maxGroup)
            )
          );

      addGroup(chosen.def.id, count);
      remaining -= count * chosen.def.spawnCost;
    }

    return roster;
  }

  function startWave(defense, world, aiKnowledge, options = {}) {
    const eMod = window.KoloniaWrogowie;
    if (!defense || !eMod) return { ok: false, reason: 'Brak modułu katalogu wrogów.' };
    if (defense.phase === WAVE_PHASES.DEFEAT) return { ok: false, reason: 'Gra została już zakończona porażką.' };

    const rngFn = typeof options.rng === 'function' ? options.rng : null;
    const profile = pickWaveProfile(defense.waveNumber, rngFn);
    const roster = buildWaveRoster(defense.waveNumber, world, aiKnowledge, { profile, rng: rngFn });
    const diff = (world && world.config && world.config.difficulty) || 'normal';
    const spawnX = world ? world.enemySpawnZone.spawnX : 140;

    defense.phase = WAVE_PHASES.ACTIVE;
    defense.waveProfileId = profile.id;
    defense.waveProfileName = profile.name;
    defense.waveElapsedSec = 0;
    defense.hiredDuringCurrentWave = 0;
    defense.repairAllAvailable = false;
    defense.pendingSpawns = [];
    defense.upcomingRosterPreview = eMod.buildScoutPreviewList(roster);
    defense.waveTelemetry = createEmptyTelemetry(defense.waveNumber);

    let cursorSec = 0;
    roster.forEach((group) => {
      for (let i = 0; i < group.count; i++) {
        const laneJitter = (rngFn ? rngFn() : Math.random()) * 2 - 1;
        const clampedX = world ? Math.min(world.width - 2, Math.max(1, Math.round(spawnX))) : 140;
        const groundY = world ? (world.surfaceY[clampedX] || 26) : 26;
        defense.pendingSpawns.push({
          defId: group.defId,
          wave: defense.waveNumber,
          difficulty: diff,
          delaySec: cursorSec,
          spawnX: spawnX + (i % 3) * 1.25,
          y: groundY - 1 + laneJitter * 0.15
        });
        cursorSec += 1.1 + (rngFn ? rngFn() : Math.random()) * 1.25;
        defense.waveTelemetry.spawnedCount += 1;
      }
    });

    pushFloatingText(defense, spawnX - 4, 18, `FALA ${defense.waveNumber}: ${profile.name}`, '#ef4444', 3.4);
    return { ok: true, profile, roster, totalEnemies: defense.waveTelemetry.spawnedCount };
  }

  // -------------------------------------------------------------------------
  // [05] BLOKADA W TRAKCIE FALI, INTERWENCYJNY NAJEM I KONTRAKTY NAJEMNIKÓW
  // -------------------------------------------------------------------------
  function isActionAllowedDuringWave(actionType) {
    if (actionType === 'hire_mercenary') return true;
    if (actionType === 'extend_mercenary') return true;
    if (actionType === 'toggle_gate') return true;
    if (actionType === 'change_posture') return true;
    if (actionType === 'open_settings') return true;
    if (actionType === 'open_tutorial') return true;
    if (actionType === 'save_game') return true;
    return false;
  }

  function hireInterventionMercenary(defense, economy, world, units, mercenaryId) {
    const uMod = window.KoloniaJednostki;
    const eco = window.KoloniaEkonomia;
    if (!uMod || !eco) return { ok: false, reason: 'Brak modułów jednostek lub ekonomii.' };
    if (defense.phase === WAVE_PHASES.DEFEAT) return { ok: false, reason: 'Kolonia upadła.' };

    const def = uMod.getUnit(mercenaryId);
    if (!def || def.category !== 'mercenary' || !def.contract) {
      return { ok: false, reason: 'Wybrana jednostka nie jest najemnikiem z kontraktem.' };
    }
    if (defense.phase === WAVE_PHASES.ACTIVE && !def.contract.allowDuringWave) {
      return { ok: false, reason: 'Ten najemnik nie może zostać wynajęty podczas trwającej fali.' };
    }

    if (!eco.spendCost(economy, def.recruitCost)) {
      return { ok: false, reason: `Brakuje ${def.recruitCost.crowns} Koron na kontrakt najemnika.` };
    }

    const frontX = world ? Math.min(world.enemySpawnZone.startX - 8, world.kingZone.endX + 16) : 32;
    const clampedX = world ? Math.min(world.width - 2, Math.max(1, Math.round(frontX))) : 32;
    const groundY = world ? (world.surfaceY[clampedX] || 26) : 26;

    const inst = uMod.createUnitInstance(def.id, {
      x: frontX,
      y: groundY - 1,
      contractRemainingSec: def.contract.durationSec
    });

    if (Array.isArray(units)) {
      units.push(inst);
    }
    defense.hiredDuringCurrentWave += 1;
    pushFloatingText(defense, frontX, groundY - 4, `KONTRAKT: ${def.name}`, def.contract.bannerColor || '#f43f5e', 2.8);

    return { ok: true, unit: inst, contractSec: def.contract.durationSec };
  }

  function extendMercenaryContract(defense, economy, unitInst) {
    const uMod = window.KoloniaJednostki;
    const eco = window.KoloniaEkonomia;
    if (!uMod || !eco || !unitInst) return { ok: false, reason: 'Nieprawidłowa jednostka.' };

    const def = uMod.getUnit(unitInst.defId);
    if (!def || !def.contract) return { ok: false, reason: 'Ta jednostka nie jest najemnikiem na kontrakcie.' };

    const extendCrowns = Math.max(25, Math.round(def.recruitCost.crowns * def.contract.extendCostMult));
    if (!eco.spendCost(economy, { crowns: extendCrowns })) {
      return { ok: false, reason: `Brakuje ${extendCrowns} Koron na przedłużenie kontraktu.`, cost: extendCrowns };
    }

    unitInst.contractRemainingSec = (unitInst.contractRemainingSec || 0) + def.contract.durationSec;
    unitInst.contractTotalSec = Math.max(unitInst.contractTotalSec || 0, unitInst.contractRemainingSec);
    pushFloatingText(defense, unitInst.x, unitInst.y - 3, `+${def.contract.gameHoursLabel} kontraktu`, '#fb7185', 2.0);
    return { ok: true, cost: extendCrowns, remainingSec: unitInst.contractRemainingSec };
  }

  // -------------------------------------------------------------------------
  // [06] OBRAŻENIA W BUDOWLE, TRON KRÓLA, REJESTR ZNISZCZEŃ I „NAPRAW WSZYSTKO”
  // -------------------------------------------------------------------------
  function recordDestroyedBlock(defense, inst, waveNumber) {
    if (!defense || !inst) return;
    const exists = defense.destroyedRegistry.some((r) => r.uid === inst.uid);
    if (!exists) {
      defense.destroyedRegistry.push({
        uid: inst.uid,
        defId: inst.defId,
        gridX: inst.gridX,
        gridY: inst.gridY,
        orientation: inst.orientation,
        level: inst.level,
        destroyedWave: waveNumber || defense.waveNumber
      });
    }
    defense.waveTelemetry.blocksDestroyed += 1;
  }

  function applyDamageToStructure(defense, world, inst, rawDamage, waveNumber) {
    if (!inst) return { destroyed: false, damage: 0 };
    const cat = window.KoloniaObronaKatalog;
    const sw = window.KoloniaSwiat;
    const def = cat ? cat.getBlock(inst.defId) : null;
    const armor = def ? def.stats.armor : 2;
    const dmg = Math.max(1, Math.round(rawDamage * (1 - armor / (armor + 75))));

    inst.hp = Math.max(0, inst.hp - dmg);
    if (inst.hp <= 0) {
      recordDestroyedBlock(defense, inst, waveNumber);
      if (sw && world) {
        sw.unregisterStructureFromGrid(world, inst.uid);
      }
      return { destroyed: true, damage: dmg };
    }
    return { destroyed: false, damage: dmg };
  }

  function applyDamageToThrone(defense, rawDamage, callbacks = {}) {
    if (!defense || defense.phase === WAVE_PHASES.DEFEAT) return { defeated: false, damage: 0 };
    const armor = defense.throne.armor || 20;
    const dmg = Math.max(1, Math.round(rawDamage * (1 - armor / (armor + 80))));

    defense.throne.hp = Math.max(0, defense.throne.hp - dmg);
    defense.throne.lastHitAtSec = defense.waveElapsedSec;
    defense.throne.underAttackTimerSec = 3.5;
    defense.waveTelemetry.leakedToKing += 1;

    pushFloatingText(defense, 7, 21, `TRON -${dmg}`, '#ef4444', 1.6);

    if (defense.throne.hp <= 0) {
      defense.phase = WAVE_PHASES.DEFEAT;
      defense.waveTelemetry.outcome = 'lost';
      if (typeof callbacks.onDefeat === 'function') {
        callbacks.onDefeat(defense.waveTelemetry);
      }
      return { defeated: true, damage: dmg };
    }
    return { defeated: false, damage: dmg };
  }

  function getRepairAllQuote(defense, world, economy) {
    const cat = window.KoloniaObronaKatalog;
    if (!cat || !world) {
      return {
        totalItems: 0,
        damagedCount: 0,
        destroyedCount: 0,
        cost: { crowns: 0, wood: 0, stone: 0, ore: 0, food: 0 }
      };
    }

    const damaged = [];
    world.structures.forEach((st) => {
      if (!st.isUnderConstruction && st.hp < st.maxHp) {
        damaged.push(st);
      }
    });

    const discount = economy && economy.lastTickReport
      ? clampNum(economy.lastTickReport.waveDelayDiscount, 0, 0.4, 0)
      : 0;

    return cat.computeRepairAllSummary(damaged, defense.destroyedRegistry, 1 - discount);
  }

  /**
   * Jednorazowa naprawa wszystkich uszkodzonych i odbudowa wszystkich zniszczonych
   * w trakcie fali elementów kolonii jednym kliknięciem po wygranej fali.
   */
  function repairAllAfterWave(defense, world, economy) {
    if (!defense || !world || !economy) {
      return { ok: false, reason: 'Brak stanu gry.' };
    }
    if (defense.phase === WAVE_PHASES.ACTIVE) {
      return { ok: false, reason: 'Przycisk „Napraw wszystko” odblokowuje się dopiero po zakończeniu fali.' };
    }

    const quote = getRepairAllQuote(defense, world, economy);
    if (quote.totalItems <= 0) {
      defense.repairAllAvailable = false;
      return { ok: false, reason: 'Wszystkie konstrukcje są już w pełni sprawne.' };
    }

    const eco = window.KoloniaEkonomia;
    if (!eco || !eco.spendCost(economy, quote.cost)) {
      return { ok: false, reason: 'Za mało surowców lub Koron na pełną naprawę.', quote };
    }

    let repairedDamaged = 0;
    world.structures.forEach((st) => {
      if (!st.isUnderConstruction && st.hp < st.maxHp) {
        st.hp = st.maxHp;
        repairedDamaged += 1;
      }
    });

    const cat = window.KoloniaObronaKatalog;
    const sw = window.KoloniaSwiat;
    let rebuiltDestroyed = 0;

    if (cat && sw) {
      defense.destroyedRegistry.forEach((rec) => {
        const def = cat.getBlock(rec.defId);
        if (!def) return;
        // Pomijamy, jeśli gracz już postawił coś nowego dokładnie w tym polu
        if (sw.getStructureAt(world, rec.gridX, rec.gridY)) return;
        const rebuilt = cat.createBlockInstance(rec.defId, {
          uid: rec.uid,
          gridX: rec.gridX,
          gridY: rec.gridY,
          orientation: rec.orientation,
          level: rec.level,
          isUnderConstruction: false
        });
        rebuilt.hp = rebuilt.maxHp;
        if (sw.registerStructureOnGrid(world, rebuilt, def)) {
          rebuiltDestroyed += 1;
        }
      });
    }

    defense.destroyedRegistry = [];
    defense.repairAllAvailable = false;
    pushFloatingText(defense, 16, 19, `Naprawiono: ${repairedDamaged + rebuiltDestroyed} elem.`, '#34d399', 2.4);

    return {
      ok: true,
      repairedDamaged,
      rebuiltDestroyed,
      cost: quote.cost
    };
  }

  // -------------------------------------------------------------------------
  // [07] OBRÓT, ROZBIÓRKA, ULEPSZANIE I PRZEŁĄCZANIE BRAM
  // -------------------------------------------------------------------------
  function rotateStructure(defense, world, uid) {
    if (defense && defense.phase === WAVE_PHASES.ACTIVE) {
      return { ok: false, reason: 'Obrót konstrukcji jest zablokowany podczas fali.' };
    }
    const cat = window.KoloniaObronaKatalog;
    const inst = world && world.structures ? world.structures.get(uid) : null;
    if (!inst || !cat) return { ok: false, reason: 'Nie znaleziono obiektu.' };
    return cat.rotateBlockInstance(inst);
  }

  function toggleGate(world, uid) {
    const cat = window.KoloniaObronaKatalog;
    const inst = world && world.structures ? world.structures.get(uid) : null;
    if (!inst || !cat) return { ok: false, reason: 'Nie znaleziono bramy.' };
    const def = cat.getBlock(inst.defId);
    if (!def || def.material !== 'gate') return { ok: false, reason: 'Wybrany obiekt nie jest bramą.' };
    inst.isOpen = !inst.isOpen;
    return { ok: true, isOpen: inst.isOpen };
  }

  function salvageStructure(defense, world, economy, uid) {
    if (defense && defense.phase === WAVE_PHASES.ACTIVE) {
      return { ok: false, reason: 'Rozbiórka budowli jest zablokowana podczas fali.' };
    }
    const cat = window.KoloniaObronaKatalog;
    const sw = window.KoloniaSwiat;
    const eco = window.KoloniaEkonomia;
    const inst = world && world.structures ? world.structures.get(uid) : null;
    if (!inst || !cat || !sw) return { ok: false, reason: 'Nie znaleziono obiektu.' };

    const refund = cat.computeSalvageRefund(inst);
    sw.unregisterStructureFromGrid(world, uid);
    if (eco && economy) {
      eco.addResources(economy, refund);
    }
    return { ok: true, refund };
  }

  function upgradeStructure(defense, world, economy, uid) {
    if (defense && defense.phase === WAVE_PHASES.ACTIVE) {
      return { ok: false, reason: 'Ulepszanie konstrukcji jest zablokowane podczas fali.' };
    }
    const cat = window.KoloniaObronaKatalog;
    const eco = window.KoloniaEkonomia;
    const inst = world && world.structures ? world.structures.get(uid) : null;
    if (!inst || !cat || !eco) return { ok: false, reason: 'Nie znaleziono obiektu.' };

    const def = cat.getBlock(inst.defId);
    const cost = cat.computeUpgradeCost(inst);
    if (!def || !cost) return { ok: false, reason: 'Konstrukcja osiągnęła maksymalny poziom.' };
    if (!eco.spendCost(economy, cost)) {
      return { ok: false, reason: 'Brakuje surowców lub Koron na ulepszenie.', cost };
    }

    inst.level += 1;
    inst.maxHp = cat.computeLevelMaxHp(def, inst.level);
    inst.hp = inst.maxHp;
    return { ok: true, level: inst.level, cost };
  }

  // -------------------------------------------------------------------------
  // [08] WIEŻE, BALISTY, PUŁAPKI, MINY DLC, POCISKI I PĘTLA CZASU OBRONY
  // -------------------------------------------------------------------------
  let projSeq = 1;
  let textSeq = 1;

  function pushFloatingText(defense, x, y, text, color = '#f8fafc', ttl = 1.4) {
    if (!defense) return;
    defense.floatingTexts.push({
      id: `ft_${textSeq++}`,
      x,
      y,
      vy: -16,
      text,
      color,
      ttl,
      maxTtl: ttl
    });
  }

  function handleEnemyKilled(defense, economy, reward, callbacks = {}) {
    defense.waveTelemetry.killedCount += 1;
    const eco = window.KoloniaEkonomia;
    if (eco && economy && reward) {
      economy.progress.totalKills += 1;
      eco.addResources(economy, {
        crowns: reward.crowns || 0,
        wood: reward.salvageWood || 0,
        stone: reward.salvageStone || 0,
        ore: reward.salvageOre || 0
      });
    }
    if (typeof callbacks.onEnemyKilled === 'function') {
      callbacks.onEnemyKilled(reward);
    }
  }

  function tickDefenseSystems(defense, world, economy, units, dtSec, callbacks = {}) {
    const dt = Math.max(0, Number(dtSec) || 0);
    if (!defense || dt <= 0 || defense.phase === WAVE_PHASES.DEFEAT) return;

    const eMod = window.KoloniaWrogowie;
    const cat = window.KoloniaObronaKatalog;
    const eco = window.KoloniaEkonomia;
    const sw = window.KoloniaSwiat;
    const tempoMult = world && world.config ? clampNum(world.config.waveTempoMult, 0.6, 1.8, 1.0) : 1.0;

    if (defense.throne.underAttackTimerSec > 0) {
      defense.throne.underAttackTimerSec = Math.max(0, defense.throne.underAttackTimerSec - dt);
    }

    // 1. Przebieg faz: PREP -> ACTIVE -> wygrana -> nowa fala z nowym limitem przesunięć
    if (defense.phase === WAVE_PHASES.PREP) {
      defense.prepRemainingSec -= dt;
      if (defense.victoryBannerSec > 0) {
        defense.victoryBannerSec = Math.max(0, defense.victoryBannerSec - dt);
      }
      if (defense.prepRemainingSec <= 0) {
        startWave(defense, world, callbacks.aiKnowledge || {}, { rng: callbacks.rng });
      }
    } else if (defense.phase === WAVE_PHASES.ACTIVE) {
      defense.waveElapsedSec += dt;

      // Spawnowanie wrogów z kolejki po prawej stronie mapy
      if (eMod && defense.pendingSpawns.length > 0) {
        for (let i = defense.pendingSpawns.length - 1; i >= 0; i--) {
          const sp = defense.pendingSpawns[i];
          sp.delaySec -= dt;
          if (sp.delaySec <= 0) {
            defense.pendingSpawns.splice(i, 1);
            const inst = eMod.createEnemyInstance(sp.defId, {
              wave: sp.wave,
              difficulty: sp.difficulty,
              x: sp.spawnX,
              y: sp.y
            });
            defense.enemies.push(inst);
          }
        }
      }

      // Sprawdzenie wygranej fali
      const aliveEnemies = defense.enemies.filter((e) => e.state !== 'dead');
      if (defense.pendingSpawns.length === 0 && aliveEnemies.length === 0) {
        defense.phase = WAVE_PHASES.VICTORY;
        defense.waveTelemetry.outcome = 'won';
        const finishedTelemetry = Object.assign({}, defense.waveTelemetry);
        defense.enemies = [];

        const bonusCrowns = 60 + defense.waveNumber * 28;
        if (eco && economy) {
          economy.progress.wavesCleared += 1;
          eco.addResources(economy, { crowns: bonusCrowns, food: 25 + defense.waveNumber * 6 });
        }

        const quote = getRepairAllQuote(defense, world, economy);
        defense.repairAllAvailable = quote.totalItems > 0;
        defense.lastWaveSummary = {
          waveNumber: defense.waveNumber,
          profileName: defense.waveProfileName,
          killed: finishedTelemetry.killedCount,
          blocksDestroyed: finishedTelemetry.blocksDestroyed,
          bonusCrowns,
          repairQuote: quote
        };

        if (typeof callbacks.onWaveEnded === 'function') {
          callbacks.onWaveEnded(finishedTelemetry, true);
        }

        // Następna fala otrzymuje nowy losowy limit opóźnień
        defense.waveNumber += 1;
        const nextLimit = rollWaveDelayLimit(defense.waveNumber, callbacks.rng);
        defense.delays = {
          limitForWave: nextLimit,
          usedForWave: 0,
          remainingForWave: nextLimit,
          stepSec: DELAY_STEP_SEC
        };
        defense.prepTotalSec = Math.round(NEXT_WAVE_PREP_SEC / tempoMult);
        defense.prepRemainingSec = defense.prepTotalSec;
        defense.victoryBannerSec = 5.5;
        defense.phase = WAVE_PHASES.PREP;
      }
    }

    // 2. Wieże łucznicze, balisty, fosy, smoła i miny DLC
    if (cat && world && world.structures && defense.enemies.length > 0) {
      const aliveEnemies = defense.enemies.filter((e) => e.state !== 'dead');
      world.structures.forEach((st) => {
        if (st.isUnderConstruction) return;
        const def = cat.getBlock(st.defId);
        if (!def || !def.combat) return;
        st.cooldownSec = Math.max(0, (st.cooldownSec || 0) - dt);

        if (def.combat.autoFire && st.cooldownSec <= 0) {
          const target = aliveEnemies.find((e) => Math.abs(e.x - st.gridX) <= def.combat.range);
          if (target) {
            st.cooldownSec = def.combat.attackCooldownSec;
            defense.projectiles.push({
              id: `p_${projSeq++}`,
              x: st.gridX,
              y: st.gridY - 1,
              targetUid: target.uid,
              damage: def.combat.damage * (1 + (st.level - 1) * 0.2),
              armorPierce: def.combat.armorPierce,
              splashRadius: def.combat.splashRadius,
              sourceType: def.id === 'tower_ballista' ? 'heavy_bolt' : 'arrow',
              team: 'player',
              color: def.visual.accent,
              ttl: 1.25
            });
          }
        } else if (def.combat.isTrap && st.cooldownSec <= 0) {
          const hit = aliveEnemies.find((e) => Math.abs(e.x - st.gridX) <= 1.2 && Math.abs(e.y - st.gridY) <= 1.5);
          if (hit && eMod) {
            st.cooldownSec = def.combat.attackCooldownSec || 1.2;
            const res = eMod.applyDamageToEnemy(hit, def.combat.damage, {
              sourceType: 'trap',
              armorPierce: def.combat.armorPierce
            });
            defense.waveTelemetry.trapDamage += res.damageDealt || 0;
            if (def.combat.slowSec > 0) {
              eMod.applyStatusEffect(hit, { slowMult: def.combat.slowMult, slowSec: def.combat.slowSec });
            }
            if (def.combat.burnSec > 0) {
              eMod.applyStatusEffect(hit, { burnDps: def.combat.burnDps, burnSec: def.combat.burnSec });
            }
            if (def.combat.splashRadius > 0) {
              aliveEnemies.forEach((other) => {
                if (other.uid === hit.uid || other.state === 'dead') return;
                const dist = Math.hypot(other.x - st.gridX, other.y - st.gridY);
                if (dist <= def.combat.splashRadius) {
                  const sRes = eMod.applyDamageToEnemy(other, def.combat.damage * 0.72, {
                    sourceType: 'trap',
                    armorPierce: def.combat.armorPierce
                  });
                  defense.waveTelemetry.trapDamage += sRes.damageDealt || 0;
                  if (sRes.killed) handleEnemyKilled(defense, economy, sRes.reward, callbacks);
                }
              });
            }
            if (res.killed) handleEnemyKilled(defense, economy, res.reward, callbacks);
            if (def.combat.singleUse && sw) {
              recordDestroyedBlock(defense, st, defense.waveNumber);
              sw.unregisterStructureFromGrid(world, st.uid);
            }
          }
        }
      });
    }

    // 3. Aktualizacja pocisków i trafień obszarowych
    for (let i = defense.projectiles.length - 1; i >= 0; i--) {
      const p = defense.projectiles[i];
      p.ttl -= dt;
      const target = defense.enemies.find((e) => e.uid === p.targetUid && e.state !== 'dead');
      if (!target || p.ttl <= 0) {
        defense.projectiles.splice(i, 1);
        continue;
      }
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const step = 26 * dt;

      if (dist <= step + 0.6) {
        if (eMod) {
          const res = eMod.applyDamageToEnemy(target, p.damage, {
            sourceType: p.sourceType,
            armorPierce: p.armorPierce
          });
          defense.waveTelemetry.arrowsDamage += res.damageDealt || 0;
          if (res.killed) handleEnemyKilled(defense, economy, res.reward, callbacks);

          if (p.splashRadius > 0) {
            defense.enemies.forEach((other) => {
              if (other.uid === target.uid || other.state === 'dead') return;
              if (Math.hypot(other.x - target.x, other.y - target.y) <= p.splashRadius) {
                const sRes = eMod.applyDamageToEnemy(other, p.damage * 0.55, {
                  sourceType: p.sourceType,
                  armorPierce: p.armorPierce
                });
                defense.waveTelemetry.arrowsDamage += sRes.damageDealt || 0;
                if (sRes.killed) handleEnemyKilled(defense, economy, sRes.reward, callbacks);
              }
            });
          }
        }
        defense.projectiles.splice(i, 1);
      } else {
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
      }
    }

    // 4. Unoszące się komunikaty pola bitwy
    for (let i = defense.floatingTexts.length - 1; i >= 0; i--) {
      const ft = defense.floatingTexts[i];
      ft.ttl -= dt;
      ft.y += ft.vy * dt * 0.05;
      if (ft.ttl <= 0) defense.floatingTexts.splice(i, 1);
    }

    // 5. Zliczanie aktywnych najemników na kontraktach
    if (Array.isArray(units)) {
      const uMod = window.KoloniaJednostki;
      let mercs = 0;
      units.forEach((u) => {
        if (!u || u.state === 'dead') return;
        const def = uMod ? uMod.getUnit(u.defId) : null;
        if (def && def.contract && u.contractRemainingSec !== null && u.contractRemainingSec > 0) {
          mercs += 1;
        }
      });
      defense.activeMercenaryCount = mercs;
    }
  }

  // -------------------------------------------------------------------------
  // [09] PODSUMOWANIE HUD WALKI ORAZ SERIALIZACJA SAVE/LOAD (.JSON)
  // -------------------------------------------------------------------------
  function getDefenseHudSnapshot(defense, world, economy) {
    const quote = getRepairAllQuote(defense, world, economy);
    return {
      phase: defense.phase,
      isWaveActive: defense.phase === WAVE_PHASES.ACTIVE,
      isDefeated: defense.phase === WAVE_PHASES.DEFEAT,
      waveNumber: defense.waveNumber,
      waveProfileName: defense.waveProfileName,
      prepRemainingSec: Math.max(0, Math.ceil(defense.prepRemainingSec)),
      prepTotalSec: Math.max(1, defense.prepTotalSec),
      delays: Object.assign({}, defense.delays),
      delayCost: computeWaveDelayCost(defense, economy),
      throne: Object.assign({}, defense.throne),
      enemiesAlive: defense.enemies.filter((e) => e.state !== 'dead').length + defense.pendingSpawns.length,
      upcomingRosterPreview: defense.upcomingRosterPreview.slice(),
      activeMercenaryCount: defense.activeMercenaryCount,
      repairAll: {
        available: defense.phase !== WAVE_PHASES.ACTIVE && quote.totalItems > 0,
        totalItems: quote.totalItems,
        damagedCount: quote.damagedCount,
        destroyedCount: quote.destroyedCount,
        cost: quote.cost
      },
      lastWaveSummary: defense.lastWaveSummary,
      telemetry: Object.assign({}, defense.waveTelemetry)
    };
  }

  function serializeDefense(defense) {
    const eMod = window.KoloniaWrogowie;
    return {
      v: SCHEMA_VERSION,
      phase: defense.phase,
      waveNumber: defense.waveNumber,
      waveProfileId: defense.waveProfileId,
      waveProfileName: defense.waveProfileName,
      prepRemainingSec: defense.prepRemainingSec,
      prepTotalSec: defense.prepTotalSec,
      waveElapsedSec: defense.waveElapsedSec,
      delays: Object.assign({}, defense.delays),
      throne: Object.assign({}, defense.throne),
      destroyedRegistry: defense.destroyedRegistry.map((r) => Object.assign({}, r)),
      repairAllAvailable: defense.repairAllAvailable,
      hiredDuringCurrentWave: defense.hiredDuringCurrentWave,
      pendingSpawns: defense.pendingSpawns.map((s) => Object.assign({}, s)),
      enemies: eMod ? defense.enemies.map((e) => eMod.serializeEnemyInstance(e)) : []
    };
  }

  function deserializeDefense(raw) {
    const defState = createDefenseState();
    if (!raw || typeof raw !== 'object') return defState;

    defState.phase = Object.values(WAVE_PHASES).indexOf(raw.phase) >= 0 ? raw.phase : WAVE_PHASES.PREP;
    defState.waveNumber = Math.max(1, Number(raw.waveNumber) || 1);
    defState.waveProfileId = raw.waveProfileId || 'balanced';
    defState.waveProfileName = raw.waveProfileName || 'Natarcie Wielotorowe';
    defState.prepRemainingSec = Math.max(0, Number(raw.prepRemainingSec) || NEXT_WAVE_PREP_SEC);
    defState.prepTotalSec = Math.max(defState.prepRemainingSec || 1, Number(raw.prepTotalSec) || NEXT_WAVE_PREP_SEC);
    defState.waveElapsedSec = Math.max(0, Number(raw.waveElapsedSec) || 0);

    if (raw.delays && typeof raw.delays === 'object') {
      Object.assign(defState.delays, raw.delays);
    }
    if (raw.throne && typeof raw.throne === 'object') {
      Object.assign(defState.throne, raw.throne);
    }
    if (Array.isArray(raw.destroyedRegistry)) {
      defState.destroyedRegistry = raw.destroyedRegistry.map((r) => Object.assign({}, r));
    }
    if (Array.isArray(raw.pendingSpawns)) {
      defState.pendingSpawns = raw.pendingSpawns.map((s) => Object.assign({}, s));
    }
    defState.repairAllAvailable = Boolean(raw.repairAllAvailable || defState.destroyedRegistry.length > 0);
    defState.hiredDuringCurrentWave = Number(raw.hiredDuringCurrentWave) || 0;

    const eMod = window.KoloniaWrogowie;
    if (eMod && Array.isArray(raw.enemies)) {
      defState.enemies = raw.enemies.map((e) => eMod.deserializeEnemyInstance(e)).filter(Boolean);
    }
    return defState;
  }

  // -------------------------------------------------------------------------
  // [10] PUBLICZNE API MODUŁU window.KoloniaObrona
  // -------------------------------------------------------------------------
  window[NAMESPACE] = Object.freeze({
    SCHEMA_VERSION,
    WAVE_PHASES,
    DELAY_STEP_SEC,
    BASE_DELAY_COST_CROWNS,
    rollWaveDelayLimit,
    createDefenseState,
    computeWaveDelayCost,
    delayNextWave,
    callWaveEarly,
    pickWaveProfile,
    buildWaveRoster,
    startWave,
    isActionAllowedDuringWave,
    hireInterventionMercenary,
    extendMercenaryContract,
    recordDestroyedBlock,
    applyDamageToStructure,
    applyDamageToThrone,
    getRepairAllQuote,
    repairAllAfterWave,
    rotateStructure,
    toggleGate,
    salvageStructure,
    upgradeStructure,
    pushFloatingText,
    handleEnemyKilled,
    tickDefenseSystems,
    getDefenseHudSnapshot,
    serializeDefense,
    deserializeDefense
  });
})();
