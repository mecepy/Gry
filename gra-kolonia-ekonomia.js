/* ==========================================================================
   # MODUŁ: gra-kolonia-ekonomia.js
   # ETAP: Etap 2 — Świat i ekonomia (Waga 2 / Wysoka)
   # ZAKRES: Silnik ekonomii i kolonii w stylu Colony Survival działający w
             czasie rzeczywistym: surowce (drewno, kamień, rudy, żywność),
             waluta (Korony), magazyny z pojemnością, cykl pracy rolników,
             piekarzy, górników, drwali i skarbników, zapotrzebowanie na
             łóżka i żywność, przyrost naturalny ludności, kolejki zadań
             (budowa, kopanie, szkolenie), progresywne odblokowywanie
             budowli/jednostek oraz serializacja pod zapis .json.
   # ZALEŻNOŚCI: Opcjonalnie window.KoloniaJednostki oraz
                 window.KoloniaObronaKatalog (odczyt katalogów, bez twardego
                 duplikowania definicji).
   # SEKCJE:
     - [01] Stałe ekonomii, progi progresji i stany kolejek
     - [02] Fabryka stanu ekonomii, magazynów i statystyk sesji
     - [03] Gospodarka łóżkami, przydział stanowisk i przyrost populacji
     - [04] Produkcja w czasie rzeczywistym (farmy, młyny, mennice, kopalnie)
     - [05] Kolejka budowy, kopania i szkolenia jednostek (z blokadą w fali)
     - [06] Progresywne odblokowywanie (czas, fale, łączne Korony, DLC)
     - [07] Podsumowanie HUD / raport kolonii oraz serializacja Save/Load
     - [08] Publiczne API modułu window.KoloniaEkonomia
   ========================================================================== */
(function () {
  'use strict';

  const NAMESPACE = 'KoloniaEkonomia';
  const SCHEMA_VERSION = 1;

  // -------------------------------------------------------------------------
  // [01] STAŁE EKONOMII, PROGI PROGRESJI I STANY KOLEJEK
  // -------------------------------------------------------------------------
  const BASE_STORAGE = Object.freeze({
    wood:   180,
    stone:  140,
    ore:    80,
    food:   220,
    crowns: 650
  });

  const STARTING_STOCK = Object.freeze({
    wood:   75,
    stone:  45,
    ore:    15,
    food:   95,
    crowns: 180
  });

  const PROGRESSION_TIERS = Object.freeze([
    Object.freeze({ tier: 1, name: 'Osada Królewska',    wave: 0, totalCrowns: 0,    playTimeSec: 0,    population: 0 }),
    Object.freeze({ tier: 2, name: 'Warownia Prowincji', wave: 1, totalCrowns: 160,  playTimeSec: 45,   population: 6 }),
    Object.freeze({ tier: 3, name: 'Twierdza Graniczna',  wave: 3, totalCrowns: 520,  playTimeSec: 150,  population: 12 }),
    Object.freeze({ tier: 4, name: 'Bastion Korony',      wave: 5, totalCrowns: 1150, playTimeSec: 320,  population: 20 }),
    Object.freeze({ tier: 5, name: 'Cytadela Imperium',   wave: 7, totalCrowns: 2200, playTimeSec: 600,  population: 30 })
  ]);

  const TASK_TYPES = Object.freeze({
    BUILD:   'build',
    UPGRADE: 'upgrade',
    DIG:     'dig',
    TRAIN:   'train'
  });

  // -------------------------------------------------------------------------
  // [02] FABRYKA STANU EKONOMII, MAGAZYNÓW I STATYSTYK SESJI
  // -------------------------------------------------------------------------
  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function createEconomyState(options = {}) {
    const diff = options.difficulty || 'normal';
    const diffMult = diff === 'easy' ? 1.2 : (diff === 'hard' ? 0.9 : (diff === 'nightmare' ? 0.8 : 1.0));

    return {
      schemaVersion: SCHEMA_VERSION,
      stock: {
        wood:   Math.round((options.wood   != null ? options.wood   : STARTING_STOCK.wood) * diffMult),
        stone:  Math.round((options.stone  != null ? options.stone  : STARTING_STOCK.stone) * diffMult),
        ore:    Math.round((options.ore    != null ? options.ore    : STARTING_STOCK.ore) * diffMult),
        food:   Math.round((options.food   != null ? options.food   : STARTING_STOCK.food) * diffMult),
        crowns: Math.round((options.crowns != null ? options.crowns : STARTING_STOCK.crowns) * diffMult)
      },
      storageCap: Object.assign({}, BASE_STORAGE),
      ratesPerMin: {
        wood: 0,
        stone: 0,
        ore: 0,
        food: 0,
        foodDemand: 0,
        crowns: 0
      },
      beds: {
        total: 0,
        occupied: 0,
        free: 0
      },
      population: {
        total: 0,
        civil: 0,
        military: 0,
        mercenaries: 0,
        growthProgress: 0, // 0..100 do narodzin nowego osadnika
        growthRatePerMin: 0,
        growthBlockedReason: null
      },
      progress: {
        playTimeSec: 0,
        wavesCleared: 0,
        totalCrownsEarned: STARTING_STOCK.crowns,
        totalKills: 0,
        totalBlocksBuilt: 0,
        currentTier: 1,
        unlockedIds: new Set(),
        dlcKeys: Array.isArray(options.dlcKeys) ? options.dlcKeys.slice() : []
      },
      queues: {
        build: [],    // { id, type, targetUid, blockId, gridX, gridY, orientation, remainingSec, totalSec, assignedUid }
        train: [],    // { id, unitId, role, remainingSec, totalSec, isMercenary }
        digActive: [] // { key, x, y, progressSec, totalSec, assignedUid }
      },
      lastTickReport: {
        foodShortage: false,
        moraleAvg: 0.85,
        bornThisMinute: 0,
        waveDelayDiscount: 0
      }
    };
  }

  function computeStorageCapacities(economy, world) {
    const cat = window.KoloniaObronaKatalog;
    const cap = Object.assign({}, BASE_STORAGE);

    if (world && world.structures) {
      world.structures.forEach((st) => {
        if (st.isUnderConstruction) return;
        const def = cat ? cat.getBlock(st.defId) : null;
        if (!def || !def.economy || !def.economy.storageBonus) return;
        const bonus = def.economy.storageBonus;
        cap.wood   += bonus;
        cap.stone  += bonus;
        cap.ore    += Math.round(bonus * 0.65);
        cap.food   += Math.round(bonus * 1.2);
        cap.crowns += Math.round(bonus * 4);
      });
    }

    economy.storageCap = cap;
    return cap;
  }

  function addResources(economy, delta = {}) {
    if (!economy || !delta) return;
    const cap = economy.storageCap || BASE_STORAGE;
    const keys = ['wood', 'stone', 'ore', 'food', 'crowns'];
    keys.forEach((k) => {
      const amt = Number(delta[k]) || 0;
      if (amt === 0) return;
      if (amt > 0) {
        if (k === 'crowns') {
          economy.progress.totalCrownsEarned += amt;
        }
        economy.stock[k] = Math.min(cap[k], (economy.stock[k] || 0) + amt);
      } else {
        economy.stock[k] = Math.max(0, (economy.stock[k] || 0) + amt);
      }
    });
  }

  function hasCost(economy, cost = {}) {
    if (!economy || !cost) return false;
    return (economy.stock.crowns || 0) >= (cost.crowns || 0)
      && (economy.stock.wood   || 0) >= (cost.wood   || 0)
      && (economy.stock.stone  || 0) >= (cost.stone  || 0)
      && (economy.stock.ore    || 0) >= (cost.ore    || 0)
      && (economy.stock.food   || 0) >= (cost.food   || 0);
  }

  function spendCost(economy, cost = {}) {
    if (!hasCost(economy, cost)) return false;
    economy.stock.crowns = Math.max(0, economy.stock.crowns - (cost.crowns || 0));
    economy.stock.wood   = Math.max(0, economy.stock.wood   - (cost.wood   || 0));
    economy.stock.stone  = Math.max(0, economy.stock.stone  - (cost.stone  || 0));
    economy.stock.ore    = Math.max(0, economy.stock.ore    - (cost.ore    || 0));
    economy.stock.food   = Math.max(0, economy.stock.food   - (cost.food   || 0));
    return true;
  }

  // -------------------------------------------------------------------------
  // [03] GOSPODARKA ŁÓŻKAMI, PRZYDZIAŁ STANOWISK I PRZYROST POPULACJI
  // -------------------------------------------------------------------------
  function reconcileHousingAndAssignments(economy, world, units = []) {
    const cat = window.KoloniaObronaKatalog;
    const uMod = window.KoloniaJednostki;

    let totalBeds = 0;
    const workplaces = [];

    if (world && world.structures) {
      world.structures.forEach((st) => {
        if (st.isUnderConstruction) return;
        const def = cat ? cat.getBlock(st.defId) : null;
        if (!def || !def.economy) return;

        if (def.economy.bedCapacity > 0) {
          totalBeds += def.economy.bedCapacity;
        }
        if (def.economy.workerSlots > 0) {
          workplaces.push({
            uid: st.uid,
            defId: st.defId,
            name: def.name,
            role: def.assignedRole || null,
            slots: def.economy.workerSlots,
            assigned: 0
          });
        }
      });
    }

    const aliveUnits = Array.isArray(units) ? units.filter((u) => u && u.state !== 'dead') : [];
    let civilCount = 0;
    let militaryCount = 0;
    let mercCount = 0;
    let bedSlotsNeeded = 0;
    let moraleSum = 0;
    let foodDemandMin = 0;

    // Reset łóżek przed ponownym przydziałem
    aliveUnits.forEach((u) => {
      u.bedId = null;
      const def = uMod ? uMod.getUnit(u.defId) : null;
      const isMerc = def && def.category === 'mercenary';
      const isMil = def && def.category === 'military';

      if (isMerc) mercCount += 1;
      else if (isMil) militaryCount += 1;
      else civilCount += 1;

      const needBeds = def ? def.needs.bedSlots : 1;
      bedSlotsNeeded += needBeds;
      foodDemandMin += def ? def.needs.foodPerMin : 1.0;
      moraleSum += clampNum(u.morale, 0.1, 1.0, 0.85);
    });

    // Przydzielanie łóżek od najstarszych/najbardziej zmęczonych mieszkańców
    let bedsUsed = 0;
    for (let i = 0; i < aliveUnits.length; i++) {
      const u = aliveUnits[i];
      const def = uMod ? uMod.getUnit(u.defId) : null;
      const needBeds = def ? def.needs.bedSlots : 1;
      if (needBeds <= 0) continue;
      if (bedsUsed + needBeds <= totalBeds) {
        u.bedId = `bed_${bedsUsed + 1}`;
        bedsUsed += needBeds;
      } else {
        u.bedId = null;
      }
    }

    // Lekkie przypisanie etykiet stanowisk pracy pod Menu Interakcji
    workplaces.forEach((wp) => {
      const match = aliveUnits.find((u) => wp.role && u.role === wp.role && !u.workplaceId);
      if (match) {
        match.workplaceId = wp.uid;
        match.workplaceLabel = wp.name;
        wp.assigned += 1;
      }
    });

    economy.beds = {
      total: totalBeds,
      occupied: bedsUsed,
      free: Math.max(0, totalBeds - bedsUsed),
      needed: bedSlotsNeeded
    };

    economy.population.total = aliveUnits.length;
    economy.population.civil = civilCount;
    economy.population.military = militaryCount;
    economy.population.mercenaries = mercCount;
    economy.ratesPerMin.foodDemand = Math.round(foodDemandMin * 10) / 10;
    economy.lastTickReport.moraleAvg = aliveUnits.length > 0
      ? Math.round((moraleSum / aliveUnits.length) * 100) / 100
      : 0.85;

    return economy.beds;
  }

  // -------------------------------------------------------------------------
  // [04] PRODUKCJA W CZASIE RZECZYWISTYM (FARMY, MŁYNY, MENNICE, KOPALNIE)
  // -------------------------------------------------------------------------
  function tickEconomyProduction(economy, world, units, dtSec, options = {}) {
    const dt = Math.max(0, Number(dtSec) || 0);
    if (!economy || dt <= 0) return { bornUnits: [] };

    const cat = window.KoloniaObronaKatalog;
    const uMod = window.KoloniaJednostki;
    const waterEnabled = world ? world.config.waterEnabled !== false : true;
    const isWaveActive = Boolean(options.isWaveActive);

    computeStorageCapacities(economy, world);
    reconcileHousingAndAssignments(economy, world, units);

    let woodMin = 0;
    let stoneMin = 0;
    let oreMin = 0;
    let foodMin = 0;
    let crownsMin = 0;
    let delayDiscount = 0;
    let activeWorkersByRole = {};

    const aliveUnits = Array.isArray(units) ? units.filter((u) => u && u.state !== 'dead') : [];
    aliveUnits.forEach((u) => {
      const role = u.role || 'builder';
      const def = uMod ? uMod.getUnit(u.defId) : null;
      const eff = uMod ? uMod.computeEffectiveStats(u, { waterEnabled, isWaveActive }) : { workSpeed: 1 };
      const mult = (eff ? eff.workSpeed : 1) * (def && def.needs.bedSlots > 0 && !u.bedId ? 0.85 : 1);
      activeWorkersByRole[role] = (activeWorkersByRole[role] || 0) + mult;
    });

    if (world && world.structures) {
      world.structures.forEach((st) => {
        if (st.isUnderConstruction) return;
        const def = cat ? cat.getBlock(st.defId) : null;
        if (!def || !def.economy) return;

        // Blokada budynków wymagających wody, jeśli woda jest wyłączona w generatorze
        if (def.requiresWater && !waterEnabled) return;

        const lvlMult = 1 + (Math.max(1, st.level || 1) - 1) * 0.22;
        const role = def.assignedRole;
        let workerFactor = 1.0;

        if (def.economy.needsWorker && role) {
          const pool = activeWorkersByRole[role] || 0;
          if (pool <= 0.05) {
            workerFactor = 0.2; // Awaryjna niska wydajność bez przypisanego pracownika
          } else {
            workerFactor = Math.min(2.2, 0.55 + pool * 0.45);
          }
        }

        // Susza lekko spowalnia farmy zboża bez wody
        const droughtMult = (!waterEnabled && def.id === 'farm_wheat') ? 0.78 : 1.0;
        const totalMult = lvlMult * workerFactor * droughtMult;

        woodMin   += (def.economy.woodPerMin   || 0) * totalMult;
        stoneMin  += (def.economy.stonePerMin  || 0) * totalMult;
        oreMin    += (def.economy.orePerMin    || 0) * totalMult;
        foodMin   += (def.economy.foodPerMin   || 0) * totalMult;
        crownsMin += (def.economy.crownsPerMin || 0) * totalMult;
        delayDiscount = Math.max(delayDiscount, def.economy.waveDelayDiscount || 0);
      });
    }

    // Drobny bazowy podatek królewski
    crownsMin += 6;

    economy.ratesPerMin = {
      wood: Math.round(woodMin * 10) / 10,
      stone: Math.round(stoneMin * 10) / 10,
      ore: Math.round(oreMin * 10) / 10,
      food: Math.round(foodMin * 10) / 10,
      foodDemand: economy.ratesPerMin.foodDemand || 0,
      crowns: Math.round(crownsMin * 10) / 10
    };
    economy.lastTickReport.waveDelayDiscount = delayDiscount;

    // Naliczanie surowców i waluty w czasie rzeczywistym
    const secFactor = dt / 60;
    addResources(economy, {
      wood: woodMin * secFactor,
      stone: stoneMin * secFactor,
      ore: oreMin * secFactor,
      food: foodMin * secFactor,
      crowns: crownsMin * secFactor
    });

    // Konsumpcja żywności przez mieszkańców (Colony Survival)
    const demandSec = (economy.ratesPerMin.foodDemand || 0) * secFactor;
    if (demandSec > 0) {
      if (economy.stock.food >= demandSec) {
        economy.stock.food -= demandSec;
        economy.lastTickReport.foodShortage = false;
      } else {
        economy.stock.food = 0;
        economy.lastTickReport.foodShortage = true;
      }
    }

    // Przyrost naturalny populacji (nadwyżka żywności + wolne łóżka + brak aktywnej fali)
    const bornUnits = [];
    const foodSurplus = economy.stock.food > Math.max(40, aliveUnits.length * 14);
    const hasFreeBed = economy.beds.free > 0;
    const capPop = Number(options.maxPopulation) || 45;

    if (isWaveActive) {
      economy.population.growthRatePerMin = 0;
      economy.population.growthBlockedReason = 'Wstrzymany podczas fali';
    } else if (!hasFreeBed) {
      economy.population.growthRatePerMin = 0;
      economy.population.growthBlockedReason = 'Brak wolnych łóżek';
    } else if (!foodSurplus || economy.lastTickReport.foodShortage) {
      economy.population.growthRatePerMin = 0;
      economy.population.growthBlockedReason = 'Za mało zapasów żywności';
    } else if (aliveUnits.length >= capPop) {
      economy.population.growthRatePerMin = 0;
      economy.population.growthBlockedReason = 'Limit populacji';
    } else {
      const ratePerMin = 1.4 + Math.min(2.6, economy.beds.free * 0.45);
      economy.population.growthRatePerMin = Math.round(ratePerMin * 10) / 10;
      economy.population.growthBlockedReason = null;
      economy.population.growthProgress += (ratePerMin / 60) * dt * 10; // ~6-10s na przyrost przy nadwyżce

      while (economy.population.growthProgress >= 100 && aliveUnits.length + bornUnits.length < capPop) {
        economy.population.growthProgress -= 100;
        const spawnRoleId = (economy.population.civil < 3) ? 'peasant_worker' : 'farmer';
        if (uMod) {
          const newUnit = uMod.createUnitInstance(spawnRoleId, {
            x: world ? world.kingZone.throneX + 2 : 10,
            y: world ? world.kingZone.throneY : 25
          });
          bornUnits.push(newUnit);
        }
      }
    }

    economy.progress.playTimeSec += dt;
    evaluateProgressionUnlocks(economy);

    return { bornUnits };
  }

  // -------------------------------------------------------------------------
  // [05] KOLEJKA BUDOWY, KOPANIA I SZKOLENIA JEDNOSTEK (Z BLOKADĄ W FALI)
  // -------------------------------------------------------------------------
  let queueSeq = 1;

  function enqueueConstruction(economy, world, blockId, gridX, gridY, orientation = 0, isWaveActive = false) {
    const cat = window.KoloniaObronaKatalog;
    const sw = window.KoloniaSwiat;
    const def = cat ? cat.getBlock(blockId) : null;
    if (!def) return { ok: false, reason: 'Nieznany obiekt w katalogu.' };

    if (sw) {
      const check = sw.canPlaceStructure(world, def, gridX, gridY, { isWaveActive });
      if (!check.ok) return check;
    }

    if (!isBlockUnlockedInEconomy(economy, blockId)) {
      return { ok: false, reason: 'Obiekt nie został jeszcze odblokowany.' };
    }

    if (!spendCost(economy, def.cost)) {
      return { ok: false, reason: 'Brakuje surowców lub Koron na budowę.' };
    }

    const inst = cat.createBlockInstance(blockId, {
      gridX,
      gridY,
      orientation,
      isUnderConstruction: true,
      buildProgress: 0
    });

    if (sw) {
      sw.registerStructureOnGrid(world, inst, def);
    }

    const task = {
      id: `q_build_${Date.now().toString(36)}_${queueSeq++}`,
      type: TASK_TYPES.BUILD,
      targetUid: inst.uid,
      blockId: def.id,
      gridX: inst.gridX,
      gridY: inst.gridY,
      totalSec: def.buildTimeSec,
      remainingSec: def.buildTimeSec
    };

    economy.queues.build.push(task);
    return { ok: true, task, instance: inst };
  }

  function enqueueTraining(economy, unitId, isWaveActive = false) {
    const uMod = window.KoloniaJednostki;
    const def = uMod ? uMod.getUnit(unitId) : null;
    if (!def) return { ok: false, reason: 'Nieznana jednostka.' };

    const isMerc = def.category === 'mercenary';
    if (isWaveActive && !uMod.canHireDuringWave(unitId)) {
      return { ok: false, reason: 'Podczas aktywnej fali można wynajmować tylko najemników.' };
    }

    if (!isMerc && !isUnitUnlockedInEconomy(economy, unitId)) {
      return { ok: false, reason: 'Jednostka nie została jeszcze odblokowana.' };
    }

    if (!spendCost(economy, def.recruitCost)) {
      return { ok: false, reason: 'Za mało Koron lub surowców na rekrutację.' };
    }

    const task = {
      id: `q_train_${Date.now().toString(36)}_${queueSeq++}`,
      type: TASK_TYPES.TRAIN,
      unitId: def.id,
      role: def.role,
      isMercenary: isMerc,
      totalSec: isMerc ? 0.5 : def.trainTimeSec,
      remainingSec: isMerc ? 0.5 : def.trainTimeSec
    };

    economy.queues.train.push(task);
    return { ok: true, task };
  }

  function tickQueues(economy, world, units, dtSec, options = {}) {
    const dt = Math.max(0, Number(dtSec) || 0);
    if (!economy || dt <= 0) return { completedBuilds: [], trainedUnits: [], dugTiles: [] };

    const cat = window.KoloniaObronaKatalog;
    const uMod = window.KoloniaJednostki;
    const sw = window.KoloniaSwiat;
    const isWaveActive = Boolean(options.isWaveActive);

    const aliveUnits = Array.isArray(units) ? units.filter((u) => u && u.state !== 'dead') : [];
    const builders = aliveUnits.filter((u) => u.role === 'builder' || u.role === 'engineer');
    const miners = aliveUnits.filter((u) => u.role === 'miner' || (uMod && uMod.getUnit(u.defId) && uMod.getUnit(u.defId).contract && uMod.getUnit(u.defId).contract.postWaveRoles.indexOf('miner') >= 0));

    // 1. Budowa w toku (zatrzymuje się podczas aktywnej fali)
    const completedBuilds = [];
    if (!isWaveActive && economy.queues.build.length > 0) {
      const builderPower = Math.max(0.45, builders.length * 1.15);
      for (let i = economy.queues.build.length - 1; i >= 0; i--) {
        const task = economy.queues.build[i];
        task.remainingSec -= dt * builderPower;
        const st = world && world.structures ? world.structures.get(task.targetUid) : null;
        if (st) {
          st.buildProgress = clampNum(1 - task.remainingSec / Math.max(0.1, task.totalSec), 0, 1, 0);
        }
        if (task.remainingSec <= 0) {
          economy.queues.build.splice(i, 1);
          if (st) {
            st.isUnderConstruction = false;
            st.buildProgress = 1;
            economy.progress.totalBlocksBuilt += 1;
            completedBuilds.push(st);
          }
        }
      }
    }

    // 2. Szkolenie i najemnicy (najemnicy przechodzą natychmiast nawet w trakcie fali)
    const trainedUnits = [];
    for (let i = economy.queues.train.length - 1; i >= 0; i--) {
      const task = economy.queues.train[i];
      if (isWaveActive && !task.isMercenary) continue;
      task.remainingSec -= dt;
      if (task.remainingSec <= 0) {
        economy.queues.train.splice(i, 1);
        if (uMod) {
          const inst = uMod.createUnitInstance(task.unitId, {
            x: world ? world.kingZone.throneX + 3 : 12,
            y: world ? world.kingZone.throneY : 25
          });
          trainedUnits.push(inst);
        }
      }
    }

    // 3. Kopanie zleconych prostokątów pod ziemią (blokowane podczas fali)
    const dugTiles = [];
    if (!isWaveActive && world && world.digOrders && world.digOrders.size > 0 && sw) {
      const minerPower = Math.max(0.35, miners.length * 1.35);
      const firstEntry = world.digOrders.values().next().value;
      if (firstEntry) {
        const res = sw.damageTile(world, firstEntry.x, firstEntry.y, 38 * minerPower * dt, 3);
        if (res.broken) {
          if (res.yields) addResources(economy, res.yields);
          dugTiles.push({ x: firstEntry.x, y: firstEntry.y, yields: res.yields });
        }
      }
    }

    return { completedBuilds, trainedUnits, dugTiles };
  }

  // -------------------------------------------------------------------------
  // [06] PROGRESYWNE ODBLOKOWYWANIE (CZAS, FALE, ŁĄCZNE KORONY, DLC)
  // -------------------------------------------------------------------------
  function computeCurrentTier(progress) {
    let tier = 1;
    for (let i = 0; i < PROGRESSION_TIERS.length; i++) {
      const t = PROGRESSION_TIERS[i];
      if (
        progress.wavesCleared >= t.wave
        && progress.totalCrownsEarned >= t.totalCrowns
        && progress.playTimeSec >= t.playTimeSec
      ) {
        tier = t.tier;
      }
    }
    return tier;
  }

  function evaluateProgressionUnlocks(economy) {
    const p = economy.progress;
    p.currentTier = computeCurrentTier(p);

    const cat = window.KoloniaObronaKatalog;
    const uMod = window.KoloniaJednostki;
    const ctx = {
      wave: p.wavesCleared,
      totalCrowns: p.totalCrownsEarned,
      playTimeSec: p.playTimeSec,
      population: economy.population.total,
      dlcKeys: p.dlcKeys
    };

    if (cat) {
      cat.listBlocks().forEach((b) => {
        if (cat.isBlockUnlocked(b.id, ctx)) {
          p.unlockedIds.add(`block:${b.id}`);
        }
      });
    }
    if (uMod) {
      uMod.listUnits().forEach((u) => {
        if (uMod.isUnlocked(u.id, ctx)) {
          p.unlockedIds.add(`unit:${u.id}`);
        }
      });
    }
  }

  function isBlockUnlockedInEconomy(economy, blockId) {
    evaluateProgressionUnlocks(economy);
    return economy.progress.unlockedIds.has(`block:${blockId}`);
  }

  function isUnitUnlockedInEconomy(economy, unitId) {
    evaluateProgressionUnlocks(economy);
    return economy.progress.unlockedIds.has(`unit:${unitId}`);
  }

  // -------------------------------------------------------------------------
  // [07] PODSUMOWANIE HUD / RAPORT KOLONII ORAZ SERIALIZACJA SAVE/LOAD
  // -------------------------------------------------------------------------
  function getEconomySnapshot(economy) {
    const tierInfo = PROGRESSION_TIERS.find((t) => t.tier === economy.progress.currentTier) || PROGRESSION_TIERS[0];
    return {
      stock: Object.assign({}, economy.stock),
      storageCap: Object.assign({}, economy.storageCap),
      ratesPerMin: Object.assign({}, economy.ratesPerMin),
      beds: Object.assign({}, economy.beds),
      population: Object.assign({}, economy.population),
      tier: tierInfo,
      queues: {
        buildCount: economy.queues.build.length,
        trainCount: economy.queues.train.length,
        digCount: economy.worldDigCount || 0
      },
      report: Object.assign({}, economy.lastTickReport)
    };
  }

  function serializeEconomy(economy) {
    return {
      v: SCHEMA_VERSION,
      stock: Object.assign({}, economy.stock),
      storageCap: Object.assign({}, economy.storageCap),
      population: Object.assign({}, economy.population),
      progress: {
        playTimeSec: economy.progress.playTimeSec,
        wavesCleared: economy.progress.wavesCleared,
        totalCrownsEarned: economy.progress.totalCrownsEarned,
        totalKills: economy.progress.totalKills,
        totalBlocksBuilt: economy.progress.totalBlocksBuilt,
        currentTier: economy.progress.currentTier,
        dlcKeys: economy.progress.dlcKeys.slice()
      },
      queues: {
        build: economy.queues.build.map((t) => Object.assign({}, t)),
        train: economy.queues.train.map((t) => Object.assign({}, t))
      }
    };
  }

  function deserializeEconomy(raw) {
    const eco = createEconomyState();
    if (!raw || typeof raw !== 'object') return eco;

    if (raw.stock) Object.assign(eco.stock, raw.stock);
    if (raw.storageCap) Object.assign(eco.storageCap, raw.storageCap);
    if (raw.population) Object.assign(eco.population, raw.population);
    if (raw.progress) {
      Object.assign(eco.progress, raw.progress);
      eco.progress.dlcKeys = Array.isArray(raw.progress.dlcKeys) ? raw.progress.dlcKeys.slice() : [];
      eco.progress.unlockedIds = new Set();
    }
    if (raw.queues) {
      eco.queues.build = Array.isArray(raw.queues.build) ? raw.queues.build.slice() : [];
      eco.queues.train = Array.isArray(raw.queues.train) ? raw.queues.train.slice() : [];
    }
    evaluateProgressionUnlocks(eco);
    return eco;
  }

  // -------------------------------------------------------------------------
  // [08] PUBLICZNE API MODUŁU window.KoloniaEkonomia
  // -------------------------------------------------------------------------
  window[NAMESPACE] = Object.freeze({
    SCHEMA_VERSION,
    BASE_STORAGE,
    STARTING_STOCK,
    PROGRESSION_TIERS,
    TASK_TYPES,
    createEconomyState,
    computeStorageCapacities,
    addResources,
    hasCost,
    spendCost,
    reconcileHousingAndAssignments,
    tickEconomyProduction,
    enqueueConstruction,
    enqueueTraining,
    tickQueues,
    computeCurrentTier,
    evaluateProgressionUnlocks,
    isBlockUnlockedInEconomy,
    isUnitUnlockedInEconomy,
    getEconomySnapshot,
    serializeEconomy,
    deserializeEconomy
  });
})();
