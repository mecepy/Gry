/* ==========================================================================
   MECEPY GRY — Średniowieczna Kolonia Króla: Zaawansowany Silnik AI i Walki
   Plik: gra-kolonia-ai.js (Etap 3/4 — Place Budowy + Formacje Zbrojne +
   Rozdzielanie Jednostek + Fix Zacinania na Murach + Głębokie Kopalnie)
   Wymaga: window.KoloniaSilnik (gra-kolonia-silnik.js)
   Eksport globalny: window.KoloniaAI
   ========================================================================== */
(function () {
  'use strict';

  function S() { return window.KoloniaSilnik; }

  // =========================================================================
  // 1. ANALIZA RZEK, FRONTU I PRZESTRZENI STANIA
  // =========================================================================
  function findUnbridgedWaterSpots(world) {
    const sil = S();
    const spots = [];
    for (let x = world.spawnX - 3; x >= world.kingX + 10; x--) {
      const sy = world.surfaceY[x];
      if (world.getTile(x, sy) !== sil.TILES.WATER) continue;
      const stAt = sil.getActiveStructureAt(world, x, sy);
      const stAbove = sil.getActiveStructureAt(world, x, sy - 1);
      const hasBridgeAt = Boolean(stAt && sil.BLOCK_MAP.get(stAt.defId) && sil.BLOCK_MAP.get(stAt.defId).isBridge);
      const hasBridgeAbove = Boolean(stAbove && sil.BLOCK_MAP.get(stAbove.defId) && sil.BLOCK_MAP.get(stAbove.defId).isBridge);
      if (!hasBridgeAt && !hasBridgeAbove) spots.push({ x, y: sy });
    }
    return spots;
  }

  function findFrontmostPlayerWallX(world) {
    const sil = S();
    let maxX = world.kingX + 12;
    world.structures.forEach((st) => {
      if (st.underConstruction) return;
      const def = sil.BLOCK_MAP.get(st.defId);
      if (def && !def.isEnemyStruct && !def.autoOnly) {
        if (st.defId === 'wall_stone' || st.defId === 'wall_wood' || st.defId === 'gate_wood' || st.defId === 'tower_archer') {
          if (st.x > maxX) maxX = st.x;
        }
      }
    });
    return maxX;
  }

  // Znajduje najbliższe wolne pole w pobliżu obiektu (dla placu budowy i napraw)
  function findStandableSpotNearStructure(world, st, unit, usedCols = null) {
    const sil = S();
    const candidates = [];
    const left = Math.max(2, st.x - 2);
    const right = Math.min(world.width - 3, st.x + st.w + 1);
    const top = Math.max(2, st.y - st.h - 1);
    const bot = Math.min(world.height - 3, st.y + 2);

    for (let gx = left; gx <= right; gx++) {
      for (let gy = top; gy <= bot; gy++) {
        if (!sil.isStandable(world, gx, gy, 'ally')) continue;
        // Dystans od prostokąta budowli
        const rx = sil.clamp(gx, st.x, st.x + st.w - 1);
        const ry = sil.clamp(gy, st.y - st.h + 1, st.y);
        const dToSite = Math.hypot(gx - rx, gy - ry);
        if (dToSite > 2.4) continue;
        const usedPen = (usedCols && usedCols.has(`${gx},${gy}`)) ? 1.8 : 0;
        const dToUnit = Math.hypot(gx - unit.x, gy - unit.y);
        candidates.push({ x: gx, y: gy, score: dToSite * 1.4 + dToUnit * 0.65 + usedPen });
      }
    }

    if (candidates.length === 0) {
      const fx = sil.clamp(st.x - 1, 3, world.width - 4);
      return { x: fx, y: world.surfaceY[fx] - 1 };
    }
    candidates.sort((a, b) => a.score - b.score);
    return candidates[0];
  }

  function distToStructureRect(st, x, y) {
    const sil = S();
    const rx = sil.clamp(x, st.x, st.x + st.w - 1);
    const ry = sil.clamp(y, st.y - st.h + 1, st.y);
    return Math.hypot(x - rx, y - ry);
  }

  // Delikatne rozsuwanie postaci stojących na tym samym bloku (bez zrzucania z krawędzi!)
  function resolveEntitySpacing(list, world, dt, faction) {
    const sil = S();
    const n = list.length;
    if (n < 2) return;

    for (let i = 0; i < n; i++) {
      const a = list[i];
      if (!a || a.hp <= 0 || a.falling || a.isVehicle) continue;
      const agy = Math.round(a.y);
      if (sil.hasClimbableAt(world, Math.round(a.x), agy)) continue;

      for (let j = i + 1; j < n; j++) {
        const b = list[j];
        if (!b || b.hp <= 0 || b.falling || b.isVehicle) continue;
        if (Math.abs(a.y - b.y) > 0.45) continue;

        const dx = b.x - a.x;
        const adx = Math.abs(dx);
        if (adx >= 0.64) continue;

        const pushDir = adx < 0.02 ? (a.id < b.id ? 1 : -1) : Math.sign(dx);
        const step = Math.min(0.32, (0.66 - adx) * 3.8 * dt);

        const nextAx = a.x - pushDir * step * 0.5;
        const nextBx = b.x + pushDir * step * 0.5;

        const aCol = sil.clamp(Math.round(nextAx), 2, world.width - 3);
        const bCol = sil.clamp(Math.round(nextBx), 2, world.width - 3);

        if (a.orderMode !== 'hold' && sil.isStandable(world, aCol, agy, faction)) {
          a.x = nextAx;
        }
        if (b.orderMode !== 'hold' && sil.isStandable(world, bCol, Math.round(b.y), faction)) {
          b.x = nextBx;
        }
      }
    }
  }

  // =========================================================================
  // 2. AUTONOMICZNE KOPANIE WARSTWOWE (GŁĘBOKIE ŚWIATY + 15 BLOKÓW NATURALNYCH)
  // =========================================================================
  function isSafeTileToAutoDig(world, x, y) {
    const sil = S();
    if (x < 14 || x > world.spawnX - 10) return false;
    if (y < world.surfaceY[x] || y >= world.height - 3) return false;
    const tid = world.getTile(x, y);
    if (!sil.isSolidTerrain(tid) || tid === sil.TILES.BEDROCK) return false;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (world.getTile(x + dx, y + dy) === sil.TILES.WATER) return false;
      }
    }
    const stAbove = sil.getStructureAt(world, x, y - 1);
    if (stAbove && stAbove.defId !== 'mine_shaft' && !stAbove.autoPlaced) return false;
    return true;
  }

  function getAdjacentStandableCandidates(world, gx, gy, faction) {
    const sil = S();
    const raw = [
      { x: gx, y: gy - 1, pref: 0.0 },
      { x: gx - 1, y: gy, pref: 0.2 },
      { x: gx + 1, y: gy, pref: 0.2 },
      { x: gx - 1, y: gy - 1, pref: 0.75 },
      { x: gx + 1, y: gy - 1, pref: 0.75 },
      { x: gx, y: gy + 1, pref: 1.0 }
    ];
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      if (sil.isStandable(world, raw[i].x, raw[i].y, faction)) out.push(raw[i]);
    }
    return out;
  }

  function tileMiningScore(tid) {
    const sil = S();
    const T = sil.TILES;
    if (tid === T.ORE_CRYSTAL) return 280;
    if (tid === T.ORE_GOLD) return 210;
    if (tid === T.ORE_IRON) return 140;
    if (tid === T.ORE_COPPER) return 115;
    if (tid === T.ORE_COAL) return 85;
    if (tid === T.GRANITE) return 44;
    if (tid === T.CLAY || tid === T.MOSSY_STONE) return 36;
    if (tid === T.STONE) return 30;
    if (tid === T.GRAVEL) return 24;
    return 14;
  }

  function planAutonomousMinerDig(session) {
    const sil = S();
    const world = session.world;
    const now = session.economy.progress.playTimeSec;

    world.digOrders.forEach((ord, key) => {
      const tid = world.getTile(ord.x, ord.y);
      if (!sil.isSolidTerrain(tid) || tid === sil.TILES.BEDROCK) world.digOrders.delete(key);
    });

    let manualCount = 0;
    let activeAutoCount = 0;
    world.digOrders.forEach((o) => {
      if (o.auto) {
        if ((o.skipUntil || 0) <= now) activeAutoCount++;
      } else {
        manualCount++;
      }
    });
    if (manualCount > 0 || activeAutoCount >= 5) return 0;

    let mainShaftX = null;
    let deepestShaftY = -1;
    world.structures.forEach((st) => {
      if (st.defId === 'mine_shaft' && st.y > deepestShaftY) {
        deepestShaftY = st.y;
        mainShaftX = st.x;
      }
    });

    let added = 0;
    const addAuto = (x, y) => {
      const k = `${x},${y}`;
      if (!world.digOrders.has(k) && isSafeTileToAutoDig(world, x, y)) {
        world.digOrders.set(k, { x, y, progress: 0, auto: true, skipUntil: 0, createdAt: now, unreachableSec: 0 });
        added++;
        return true;
      }
      return false;
    };

    if (mainShaftX === null) {
      let shaftX = 21;
      for (let cand = 20; cand <= 26; cand++) {
        const sy = world.surfaceY[cand];
        if (!sil.getStructureAt(world, cand, sy - 1) && isSafeTileToAutoDig(world, cand, sy)) {
          shaftX = cand;
          break;
        }
      }
      const sy = world.surfaceY[shaftX];
      for (let d = 0; d <= 6; d++) addAuto(shaftX, sy + d);
      return added;
    }

    const baseSurfY = world.surfaceY[mainShaftX];
    const shaftDepth = deepestShaftY - baseSurfY;

    if (shaftDepth < 6) {
      for (let d = 1; d <= 6 - shaftDepth; d++) addAuto(mainShaftX, deepestShaftY + d);
      if (added > 0) return added;
    }

    // Jeśli najgłębsza warstwa ma już >= 10 kratek szerokości, zejdź szybem o 2 kratki głębiej po bogatsze złoża!
    let deepestLayerWidth = 0;
    const deepestLayerY = baseSurfY + Math.floor(shaftDepth / 2) * 2;
    if (deepestLayerY >= baseSurfY + 6 && deepestLayerY <= deepestShaftY) {
      for (let x = 14; x <= world.spawnX - 10; x++) {
        if (world.getTile(x, deepestLayerY) === sil.TILES.AIR) deepestLayerWidth++;
      }
    }
    if (deepestLayerWidth >= 10 && deepestShaftY + 2 < world.height - 3) {
      addAuto(mainShaftX, deepestShaftY + 1);
      addAuto(mainShaftX, deepestShaftY + 2);
      if (added > 0) return added;
    }

    let bestTarget = null;
    let bestScore = -1e9;
    const minX = 14;
    const maxX = world.spawnX - 10;

    for (let y = baseSurfY + 6; y < world.height - 3; y += 2) {
      if (y > deepestShaftY) break;
      for (let x = minX; x <= maxX; x++) {
        if (y < world.surfaceY[x] + 5) continue;
        if (world.digOrders.has(`${x},${y}`)) continue;
        if (!isSafeTileToAutoDig(world, x, y)) continue;

        const leftOpen = world.getTile(x - 1, y) === sil.TILES.AIR;
        const rightOpen = world.getTile(x + 1, y) === sil.TILES.AIR;
        if (!leftOpen && !rightOpen) continue;

        const stands = getAdjacentStandableCandidates(world, x, y, 'ally');
        if (stands.length === 0) continue;

        const tid = world.getTile(x, y);
        let score = tileMiningScore(tid);

        const dir = x >= mainShaftX ? 1 : -1;
        const next1 = world.getTile(x + dir, y);
        const next2 = world.getTile(x + dir * 2, y);
        score += tileMiningScore(next1) * 0.25 + tileMiningScore(next2) * 0.12;

        score += (y - baseSurfY) * 1.6 - Math.abs(x - mainShaftX) * 0.42;

        if (score > bestScore) {
          bestScore = score;
          bestTarget = { x, y, dir };
        }
      }
    }

    if (bestTarget) {
      addAuto(bestTarget.x, bestTarget.y);
      addAuto(bestTarget.x + bestTarget.dir, bestTarget.y);
      return added;
    }

    if (deepestShaftY + 2 < world.height - 3) {
      addAuto(mainShaftX, deepestShaftY + 1);
      addAuto(mainShaftX, deepestShaftY + 2);
    }
    return added;
  }

  function findReachableDigOrder(session, u) {
    const sil = S();
    const world = session.world;
    const now = session.economy.progress.playTimeSec;
    const allowAuto = u.role === 'miner';

    const candidates = [];
    world.digOrders.forEach((ord, key) => {
      const tid = world.getTile(ord.x, ord.y);
      if (!sil.isSolidTerrain(tid) || tid === sil.TILES.BEDROCK) {
        world.digOrders.delete(key);
        return;
      }
      if (!allowAuto && ord.auto) return;
      if ((ord.skipUntil || 0) > now) return;

      const stands = getAdjacentStandableCandidates(world, ord.x, ord.y, 'ally');
      if (stands.length === 0) return;

      const d = Math.hypot(ord.x - u.x, ord.y - u.y);
      const takenByOther = Boolean(ord.assignedUnitId && ord.assignedUnitId !== u.id);
      const priority = (ord.auto ? 240 : 0) + (takenByOther ? 35 : 0) + d + Math.max(0, ord.y - u.y) * 0.45;
      candidates.push({ key, ord, stands, priority });
    });

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.priority - b.priority);

    const limit = Math.min(10, candidates.length);
    for (let i = 0; i < limit; i++) {
      const cand = candidates[i];
      cand.stands.sort((a, b) => (Math.hypot(a.x - u.x, a.y - u.y) + a.pref) - (Math.hypot(b.x - u.x, b.y - u.y) + b.pref));

      for (let s = 0; s < cand.stands.length; s++) {
        const st = cand.stands[s];
        if (Math.hypot(u.x - st.x, u.y - st.y) <= 0.35) {
          return { key: cand.key, ord: cand.ord, stand: st, path: [] };
        }
        const path = sil.findPlatformPath(world, u.x, u.y, st.x, st.y, {
          faction: 'ally',
          allowPartial: false,
          maxNodes: 800
        });
        if (path && path.length > 0) {
          return { key: cand.key, ord: cand.ord, stand: st, path };
        }
      }
    }

    return null;
  }

  function tickManualDigFailsafe(session, dt, callbacks) {
    const sil = S();
    const world = session.world;

    let anyManualBeingWorked = false;
    world.digOrders.forEach((ord) => {
      if (ord.auto) return;
      if (ord.progress > 0) {
        anyManualBeingWorked = true;
        return;
      }
      if (ord.assignedUnitId) {
        const assignedAlive = session.units.some((u) => u && u.hp > 0 && u.id === ord.assignedUnitId && u.assignedDigKey === `${ord.x},${ord.y}`);
        if (assignedAlive) anyManualBeingWorked = true;
        else ord.assignedUnitId = null;
      }
    });

    if (anyManualBeingWorked) return;

    const toFinish = [];
    world.digOrders.forEach((ord) => {
      if (ord.auto) return;
      ord.unreachableSec = (ord.unreachableSec || 0) + dt;
      if (ord.unreachableSec >= 22) toFinish.push(ord);
    });

    for (let i = 0; i < toFinish.length; i++) {
      sil.finishDigOrder(session, toFinish[i], null, callbacks);
    }
  }

  // =========================================================================
  // 3. SYSTEM PRZYDZIAŁU PLACE BUDOWY (DZIELENIE PRACY + WSPÓLNA BUDOWA DUŻYCH)
  // =========================================================================
  function assignConstructionBuilders(session) {
    const world = session.world;
    const sites = [];
    world.structures.forEach((st) => {
      st.activeBuilders = 0;
      if (st.underConstruction) sites.push(st);
    });

    const builders = session.units.filter((u) => (
      u && u.hp > 0 && u.orderMode === 'auto' &&
      (u.role === 'worker' || (u.role === 'engineer' && session.defense.phase === 'prep'))
    ));

    if (sites.length === 0) {
      for (let i = 0; i < builders.length; i++) {
        builders[i].assignedBuildUid = null;
        builders[i].isBuildingNow = false;
      }
      return sites;
    }

    const siteMap = new Map(sites.map((s) => [s.uid, s]));
    const assignedCount = new Map(sites.map((s) => [s.uid, 0]));

    // Zachowaj obecne przydziały, jeśli plac nadal istnieje (stabilność bez biegania w tę i we w tę)
    for (let i = 0; i < builders.length; i++) {
      const b = builders[i];
      if (b.assignedBuildUid && siteMap.has(b.assignedBuildUid)) {
        assignedCount.set(b.assignedBuildUid, (assignedCount.get(b.assignedBuildUid) || 0) + 1);
      } else {
        b.assignedBuildUid = null;
      }
    }

    // Jeśli jakiś plac ma 0 przypisanych robotników, a inny ma >= 2, przepnij nadmiarowego robotnika!
    for (let s = 0; s < sites.length; s++) {
      const emptySite = sites[s];
      if ((assignedCount.get(emptySite.uid) || 0) > 0) continue;
      let donor = null;
      for (let i = 0; i < builders.length; i++) {
        const b = builders[i];
        if (b.assignedBuildUid && (assignedCount.get(b.assignedBuildUid) || 0) >= 2) {
          donor = b;
          break;
        }
      }
      if (donor) {
        assignedCount.set(donor.assignedBuildUid, assignedCount.get(donor.assignedBuildUid) - 1);
        donor.assignedBuildUid = emptySite.uid;
        assignedCount.set(emptySite.uid, 1);
      }
    }

    // Przydziel wolnych budowniczych: najpierw nieobsadzone place, potem wspólna budowa największych/najbliższych!
    for (let i = 0; i < builders.length; i++) {
      const b = builders[i];
      if (b.assignedBuildUid) continue;

      let bestSite = null;
      let bestScore = Infinity;
      for (let s = 0; s < sites.length; s++) {
        const st = sites[s];
        const curCnt = assignedCount.get(st.uid) || 0;
        const sizeWeight = (st.w * st.h) >= 4 ? -3.5 : 0; // Zachęta do wspólnego budowania dużych budowli
        const dist = distToStructureRect(st, b.x, b.y);
        // Główny priorytet: każdy plac dostaje najpierw 1 budowniczego (curCnt * 30), potem łączą siły na dużych!
        const score = curCnt * 30 + sizeWeight + dist;
        if (score < bestScore) {
          bestScore = score;
          bestSite = st;
        }
      }
      if (bestSite) {
        b.assignedBuildUid = bestSite.uid;
        assignedCount.set(bestSite.uid, (assignedCount.get(bestSite.uid) || 0) + 1);
      }
    }

    return sites;
  }

  // =========================================================================
  // 4. AUTOMATYCZNE FORMACJE ZBROJNE (TARCZE Z PRZODU, STRZELCY Z TYŁU,
  //    AUTOMATYCZNE PRZEGRUPOWANIE PO STRATACH I CZEKANIE NA WOLNIEJSZYCH!)
  // =========================================================================
  function isValidHighSpot(session, unit, sx, sy) {
    const sil = S();
    const world = session.world;
    if (!sil.isStandable(world, sx, sy, 'ally')) return false;
    const below = sil.getActiveStructureAt(world, sx, sy + 1);
    if (!below) return false;
    const bDef = sil.BLOCK_MAP.get(below.defId);
    if (!bDef || !bDef.standOnTop) return false;
    if (below.defId !== 'wall_stone' && below.defId !== 'wall_wood' && below.defId !== 'tower_archer' && below.defId !== 'gate_wood' && below.defId !== 'bridge_wood') {
      return false;
    }
    return !session.units.some((o) => o !== unit && o.hp > 0 && Math.abs(o.x - sx) < 0.7 && Math.abs(o.y - sy) < 0.7);
  }

  function findBestHighSpotForRanged(session, unit, targetEnemy = null) {
    const sil = S();
    const world = session.world;

    if (unit.reservedSpot) {
      const rs = unit.reservedSpot;
      if (isValidHighSpot(session, unit, rs.x, rs.y)) {
        if (!targetEnemy || sil.hasLineOfSight(world, rs.x, rs.y, targetEnemy.x, targetEnemy.y)) return rs;
      }
    }

    let best = null;
    let bestScore = -1e9;
    world.structures.forEach((st) => {
      if (st.underConstruction) return;
      const def = sil.BLOCK_MAP.get(st.defId);
      if (!def || !def.standOnTop) return;
      if (st.defId !== 'wall_stone' && st.defId !== 'wall_wood' && st.defId !== 'tower_archer' && st.defId !== 'gate_wood' && st.defId !== 'bridge_wood') return;

      for (let dx = 0; dx < st.w; dx++) {
        const topX = st.x + dx;
        const topY = st.y - st.h;
        if (!isValidHighSpot(session, unit, topX, topY)) continue;

        let score = topX * 1.3 - topY * 2.4;
        if (st.defId === 'tower_archer') score += 14;
        if (st.defId === 'bridge_wood') score += 5;

        if (targetEnemy) {
          const d = Math.hypot(targetEnemy.x - topX, targetEnemy.y - topY);
          score += sil.hasLineOfSight(world, topX, topY, targetEnemy.x, targetEnemy.y) ? (45 - d * 0.4) : -30;
        }
        score -= Math.hypot(topX - unit.x, topY - unit.y) * 0.45;
        if (score > bestScore) { bestScore = score; best = { x: topX, y: topY }; }
      }
    });

    if (best) unit.reservedSpot = best;
    return best;
  }

  function findVantagePointWithLOS(world, unit, target, effRange) {
    const sil = S();
    const ux = Math.round(unit.x);
    const uy = Math.round(unit.y);
    let best = null;
    let bestScore = -1e9;

    for (let dx = -7; dx <= 7; dx++) {
      const cx = sil.clamp(ux + dx, world.kingX + 2, world.width - 4);
      for (let dy = -3; dy <= 3; dy++) {
        const cy = sil.clamp(uy + dy, 2, world.height - 3);
        if (!sil.isStandable(world, cx, cy, 'ally')) continue;
        const distToEnemy = Math.hypot(target.x - cx, target.y - cy);
        if (distToEnemy > effRange || distToEnemy < 2.5) continue;
        if (!sil.hasLineOfSight(world, cx, cy, target.x, target.y)) continue;

        const moveDist = Math.hypot(cx - ux, cy - uy);
        const sc = -moveDist * 2.2 - cy * 0.6 + (distToEnemy > 4 ? 6 : 0);
        if (sc > bestScore) { bestScore = sc; best = { x: cx, y: cy }; }
      }
    }
    return best;
  }

  function computeArmyFormation(session) {
    const sil = S();
    const world = session.world;
    const isWave = session.defense.phase === 'active';

    const autoCombat = [];
    for (let i = 0; i < session.units.length; i++) {
      const u = session.units[i];
      if (!u || u.hp <= 0) continue;
      u.formationRole = null;
      u.formationSlot = null;
      const d = sil.UNIT_MAP.get(u.role);
      if (d && (d.group === 'army' || d.group === 'merc') && u.orderMode === 'auto' && !u.retreatingForHeal) {
        autoCombat.push(u);
      }
    }

    if (autoCombat.length === 0) return { anchorX: findFrontmostPlayerWallX(world) - 2, minAdvancingX: 0 };

    // 1. Podział na szeregi (z automatyczną promocją po utracie tarczowników!)
    const front = [];
    const mid = [];
    const back = [];

    for (let i = 0; i < autoCombat.length; i++) {
      const u = autoCombat[i];
      if (u.role === 'paladin' || u.role === 'knight') front.push(u);
      else if (u.role === 'pikeman' || u.role === 'commander' || u.role === 'merc_berserker') mid.push(u);
      else back.push(u);
    }

    // Automatyczne przegrupowanie po stratach: jeśli padli wszyscy tarczownicy, 2. linia wchodzi na czoło!
    if (front.length === 0 && mid.length > 0) {
      // Priorytet na czoło: Dowódca / Berserker / Pikinier
      mid.sort((a, b) => {
        const w = (r) => (r === 'commander' ? 0 : (r === 'merc_berserker' ? 1 : 2));
        return w(a.role) - w(b.role);
      });
      const promoteCount = Math.min(2, mid.length);
      for (let k = 0; k < promoteCount; k++) front.push(mid.shift());
    }

    // Jeśli nadal brak frontu (np. sami strzelcy + inżynier), inżynier staje z przodu
    if (front.length === 0 && back.length > 1) {
      const engIdx = back.findIndex((x) => x.role === 'engineer');
      if (engIdx >= 0) front.push(back.splice(engIdx, 1)[0]);
    }

    // Wyznacz pozycję kotwicy formacji
    const frontWallX = findFrontmostPlayerWallX(world);
    let anchorX = sil.clamp(frontWallX - 2, 16, world.spawnX - 10);

    if (isWave && session.defense.enemies.length > 0) {
      let leadEnemyX = Infinity;
      for (let i = 0; i < session.defense.enemies.length; i++) {
        const e = session.defense.enemies[i];
        if (e && e.hp > 0 && e.x < leadEnemyX) leadEnemyX = e.x;
      }
      if (leadEnemyX < Infinity) {
        // Jeśli wróg podchodzi bliżej niż linia muru albo daleko ostrzeliwuje (katapulta), formacja dopasowuje front!
        if (leadEnemyX <= frontWallX + 4) {
          anchorX = sil.clamp(Math.round(leadEnemyX - 1), world.kingX + 5, world.spawnX - 8);
        } else {
          anchorX = sil.clamp(frontWallX - 1, 16, world.spawnX - 10);
        }
      }
    }

    const usedX = new Set();
    const pickFreeSlot = (preferredX, stepDir = -1) => {
      for (let off = 0; off <= 14; off++) {
        const candX = sil.clamp(preferredX + stepDir * off, world.kingX + 4, world.spawnX - 8);
        if (usedX.has(candX)) continue;
        const gy = world.surfaceY[candX] - 1;
        if (sil.isStandable(world, candX, gy, 'ally')) {
          usedX.add(candX);
          return { x: candX, y: gy };
        }
      }
      const fx = sil.clamp(preferredX, world.kingX + 4, world.spawnX - 8);
      return { x: fx, y: world.surfaceY[fx] - 1 };
    };

    // Przydziel unikalne, niepokrywające się kolumny: FRONT -> MID -> BACK
    front.sort((a, b) => a.id - b.id);
    for (let i = 0; i < front.length; i++) {
      const u = front[i];
      u.formationRole = 'front';
      u.formationSlot = pickFreeSlot(anchorX - i, -1);
    }

    mid.sort((a, b) => (a.role === 'commander' ? -1 : 1) - (b.role === 'commander' ? -1 : 1));
    const midBaseX = anchorX - Math.max(1, front.length) - 1;
    for (let i = 0; i < mid.length; i++) {
      const u = mid[i];
      u.formationRole = 'mid';
      u.formationSlot = pickFreeSlot(midBaseX - i, -1);
    }

    back.sort((a, b) => a.id - b.id);
    const backBaseX = midBaseX - mid.length - 2;
    for (let i = 0; i < back.length; i++) {
      const u = back[i];
      u.formationRole = 'back';
      u.formationSlot = pickFreeSlot(backBaseX - i, -1);
    }

    // Wylicz pozycję najwolniejszej maszerującej jednostki naziemnej w formacji (do synchronizacji marszu!)
    let slowestMovingX = Infinity;
    let slowestSpeed = Infinity;
    for (let i = 0; i < autoCombat.length; i++) {
      const u = autoCombat[i];
      const gx = sil.clamp(Math.round(u.x), 0, world.width - 1);
      const onWall = u.y < world.surfaceY[gx] - 1.5;
      if (onWall) continue;
      const st = sil.getUnitEffectiveStats(u);
      if (u.formationSlot && u.x < u.formationSlot.x - 1.5) {
        if (st.speed < slowestSpeed) slowestSpeed = st.speed;
        if (u.x < slowestMovingX) slowestMovingX = u.x;
      }
    }

    return { anchorX, slowestMovingX, slowestSpeed, hasFormation: autoCombat.length >= 2 };
  }

  // =========================================================================
  // 5. LISTA ZADAŃ AI (TASK QUEUE)
  // =========================================================================
  function buildUnitTaskQueue(session, u) {
    const sil = S();
    const def = sil.UNIT_MAP.get(u.role) || sil.UNITS[0];
    const isWave = session.defense.phase === 'active';
    const tasks = [];

    const activeLabel = u.falling
      ? 'Spada na stabilne podłoże'
      : (u.inWater ? 'Płynie przez wodę' : (u.stateLabel || 'Gotowy'));
    tasks.push({ label: activeLabel, status: 'active' });

    if ((u.buffTimer || 0) > 0 && u.role !== 'commander') {
      tasks.push({ label: 'Pod wpływem Aury Dowódcy (+atak, +pancerz, +ruch)', status: 'queued' });
    }
    if (u.formationRole === 'front') {
      tasks.push({ label: 'Formacja: 1. linia tarcz (blokuje wrogie strzały)', status: 'queued' });
    } else if (u.formationRole === 'mid') {
      tasks.push({ label: 'Formacja: 2. linia wsparcia (przegrupuje się po stratach)', status: 'queued' });
    } else if (u.formationRole === 'back') {
      tasks.push({ label: 'Formacja: tylna linia ogniowa (chroniona przez tarcze)', status: 'queued' });
    }

    if (u.orderMode === 'move') {
      tasks.push({ label: 'Po dotarciu: obrona wyznaczonego punktu', status: 'queued' });
      return tasks;
    }
    if (u.orderMode === 'hold') {
      tasks.push({ label: 'Walka z miejsca (Linia Wzroku)', status: 'queued' });
      return tasks;
    }
    if (u.orderMode === 'retreat') {
      tasks.push({ label: 'Regeneracja przy Warowni Króla', status: 'queued' });
      return tasks;
    }

    if (u.role === 'miner') {
      let manualDigs = 0;
      session.world.digOrders.forEach((o) => { if (!o.auto) manualDigs++; });
      if (manualDigs > 0) tasks.push({ label: `Priorytet: ręczne wykopy gracza (${manualDigs})`, status: 'queued' });
      tasks.push({ label: 'Głębokie tunele warstwowe (kryształy, złoto, miedź, węgiel)', status: 'queued' });
      tasks.push({ label: 'Auto-drabiny w szybie i pochodnie w ciemności', status: 'queued' });
      tasks.push({ label: 'Ostateczność: obrona wioski kilofem', status: 'standby' });
    } else if (u.role === 'worker') {
      const sites = sil.getActiveBuildSiteCount(session);
      if (sites > 0) tasks.push({ label: `Wznoszenie placów budowy (${sites} w kolejce)`, status: 'queued' });
      let dmgCount = 0;
      session.world.structures.forEach((st) => {
        const b = sil.BLOCK_MAP.get(st.defId);
        if (!st.underConstruction && st.hp < st.maxHp && b && !b.autoOnly && !b.isEnemyStruct) dmgCount++;
      });
      tasks.push({ label: dmgCount > 0 ? `Naprawa uszkodzonych murów (${dmgCount})` : 'Gotowość do budowy i napraw', status: 'queued' });
      tasks.push({ label: 'Pomoc przy ręcznych wykopach i tartakach', status: 'queued' });
      tasks.push({ label: 'Ostateczność: obrona wioski młotem', status: 'standby' });
    } else if (u.role === 'farmer') {
      tasks.push({ label: 'Zbiory zboża na farmach (+2x żywność)', status: 'queued' });
      tasks.push({ label: 'Ostateczność: obrona wioski sierpem', status: 'standby' });
    } else if (u.role === 'commander') {
      const lvl = u.level || 1;
      const rad = (6.5 + (lvl - 1) * 0.5).toFixed(1);
      tasks.push({ label: `Aura Dowodzenia (${rad} pól): +${22 + (lvl - 1) * 3}% ataku i +${2 + Math.floor((lvl - 1) / 2)} pancerza`, status: 'queued' });
      tasks.push({ label: isWave ? 'Okrzyk Bojowy (leczenie morale co 7.5s)' : 'Przewodzi formacji zbrojnej', status: 'queued' });
      tasks.push({ label: 'Odwrót po leczenie <28% HP', status: 'standby' });
    } else if (u.role === 'engineer') {
      tasks.push({ label: isWave ? 'Granaty prochowe (+60% w maszyny)' : 'Szybkie budowanie i naprawa (2.2x)', status: 'queued' });
      tasks.push({ label: 'Taktyczny odwrót <28% HP', status: 'standby' });
    } else if (def.range > 3) {
      tasks.push({ label: 'Zajmowanie murów i mostów (+25% zasięgu)', status: 'queued' });
      tasks.push({ label: isWave ? 'Ostrzał widocznych celów (LOS)' : 'Warta strzelecka w szyku', status: 'queued' });
      tasks.push({ label: 'Odwrót po leczenie <28% HP', status: 'standby' });
    } else {
      tasks.push({ label: isWave ? 'Przechwytywanie wrogów i osłona strzelców' : 'Warta w szyku obronnym', status: 'queued' });
      if (u.role === 'paladin') tasks.push({ label: 'Aura leczenia dla sojuszników', status: 'queued' });
      if (u.role === 'pikeman') tasks.push({ label: 'Bonus +80% w kawalerię i pojazdy', status: 'queued' });
      tasks.push({ label: 'Odwrót <28% HP (powrót >68% HP)', status: 'standby' });
    }

    return tasks;
  }

  // =========================================================================
  // 6. POMOCNICY WALKI (BLOK TARCZĄ, KRYTYKI, AURA DOWÓDCY, THORNS MURÓW)
  // =========================================================================
  function damageUnit(session, unit, rawDmg, callbacks, opts = {}) {
    const sil = S();
    if (!unit || unit.hp <= 0) return;
    const st = sil.getUnitEffectiveStats(unit);
    const effArmor = opts.armorPierce ? st.armor * 0.4 : st.armor;
    let finalDmg = Math.max(2, Math.round(rawDmg - effArmor * 0.6));
    if (opts.shieldBlocked) {
      finalDmg = Math.max(1, Math.round(finalDmg * (opts.armorPierce ? 0.6 : 0.35)));
    }
    unit.hp -= finalDmg;
    if (opts.shieldBlocked && callbacks.onShieldBlock) {
      callbacks.onShieldBlock(unit.x, unit.y);
    }
    if (callbacks.onHit) callbacks.onHit(unit.x, unit.y, finalDmg, opts.shieldBlocked ? '#38bdf8' : '#f87171', false);
    if (unit.hp <= 0 && session.defense.phase === 'active') session.defense.waveAlliesLost += 1;
  }

  function deploySiegeTowerTroops(session, towerEnemy, callbacks) {
    const sil = S();
    const count = towerEnemy.troopsInside || 0;
    towerEnemy.troopsInside = 0;
    const baseX = Math.round(towerEnemy.x);
    for (let k = 0; k < count; k++) {
      const kind = k === 0 ? 'shieldbearer' : 'raider';
      const spawned = spawnEnemyFromKind(session, kind, towerEnemy.scaleHp, towerEnemy.scaleDmg, baseX + (k - 1), Math.max(2, Math.round(towerEnemy.y) - 1), 'free');
      sil.enforceEntitySurface(spawned, session.world, 'enemy');
      session.defense.enemies.push(spawned);
    }
    if (callbacks.onToast) callbacks.onToast('Wieża Oblężnicza wysadziła oddział szturmowy!');
  }

  function damageEnemy(session, enemy, rawDmg, killerUnit, callbacks, opts = {}) {
    const sil = S();
    if (!enemy || enemy.hp <= 0) return;
    const isArrow = Boolean(opts.isArrow);
    const armorPierce = Boolean(opts.armorPierce);
    const isCrit = Boolean(opts.isCrit);

    let dmg = rawDmg * (isCrit ? 1.65 : 1.0);
    if (isArrow && !armorPierce && enemy.arrowResist > 0) dmg = dmg * (1 - enemy.arrowResist);
    const effArmor = armorPierce ? Math.floor((enemy.armor || 0) * 0.25) : (enemy.armor || 0);
    const finalDmg = Math.max(3, Math.round(dmg - effArmor * 0.55));
    enemy.hp -= finalDmg;

    const hitColor = isCrit
      ? '#fb923c'
      : (isArrow && enemy.arrowResist > 0.35 && !armorPierce ? '#94a3b8' : '#fde047');
    if (callbacks.onHit) callbacks.onHit(enemy.x, enemy.y, finalDmg, hitColor, isCrit);

    if (enemy.hp <= 0) {
      session.resources.gold += enemy.reward;
      session.economy.progress.totalKills += 1;
      session.economy.progress.totalCrownsEarned += enemy.reward;
      if (isArrow) session.defense.waveRangedKills += 1;
      else session.defense.waveMeleeKills += 1;
      if (killerUnit) killerUnit.kills = (killerUnit.kills || 0) + 1;

      const eDef = sil.ENEMY_MAP.get(enemy.kind);
      if (eDef && eDef.explodeOnDeath) {
        session.world.structures.forEach((st) => {
          if (st.underConstruction) return;
          const bDef = sil.BLOCK_MAP.get(st.defId);
          if (bDef && !bDef.autoOnly && !bDef.isEnemyStruct && Math.hypot(st.x - enemy.x, st.y - enemy.y) <= 2.4) {
            st.hp -= 55;
            if (st.hp <= 0) {
              sil.unregisterStructure(session.world, st.uid);
              if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(st);
            }
          }
        });
        if (callbacks.onExplosion) callbacks.onExplosion(enemy.x, enemy.y);
      }

      if (enemy.troopsInside > 0) deploySiegeTowerTroops(session, enemy, callbacks);
      if (callbacks.onEnemyKilled) callbacks.onEnemyKilled(enemy);
    }
  }

  function fireAllyProjectile(session, u, uStats, target, aura, elevated, callbacks) {
    const sil = S();
    const def = sil.UNIT_MAP.get(u.role) || sil.UNITS[0];
    const isCannon = u.role === 'cannoneer';
    const isGrenade = u.role === 'engineer';
    const isCrit = uStats.critChance > 0 && session.rng.chance(uStats.critChance);

    u.atkCooldown = isCannon ? 2.15 : (isGrenade ? 1.85 : (u.role === 'merc_crossbow' ? 0.80 : (u.role === 'crossbowman' ? 1.15 : 1.00)));

    const dx = target.x - u.x;
    const dy = (target.y - 0.5) - (u.y - 0.4);
    const dist = Math.max(0.2, Math.hypot(dx, dy));

    if (isGrenade) {
      const flightT = sil.clamp(dist / 12.0, 0.45, 1.05);
      const ox = u.x + 0.5;
      const oy = u.y;
      session.defense.projectiles.push({
        x: ox, y: oy,
        vx: (target.x + 0.5 - ox) / flightT,
        vy: (target.y + 0.2 - oy - 0.5 * 9.5 * flightT * flightT) / flightT,
        dmg: Math.round(uStats.dmg * aura.atkMult * (elevated ? 1.15 : 1.0)),
        color: '#fb923c', kind: 'grenade', armorPierce: true, isCrit,
        splashRadius: def.splashRadius || 2.3, ownerUnit: u, life: flightT + 0.35
      });
      if (callbacks.onShoot) callbacks.onShoot(false);
      return;
    }

    const spd = isCannon ? 18 : 23;
    session.defense.projectiles.push({
      x: u.x + 0.5, y: u.y + 0.1,
      vx: (dx / dist) * spd, vy: (dy / dist) * spd - (isCannon ? 2.2 : 1.25),
      dmg: Math.round(uStats.dmg * aura.atkMult * (elevated ? 1.2 : 1.0)),
      color: isCrit ? '#fb923c' : (isCannon ? '#fb923c' : (def.armorPierce ? '#c084fc' : '#fde047')),
      kind: isCannon ? 'cannonball' : 'arrow',
      armorPierce: Boolean(def.armorPierce || isCannon),
      isCrit,
      splashRadius: def.splashRadius || 0, ownerUnit: u, life: 2.5
    });
    if (callbacks.onShoot) callbacks.onShoot(isCannon);
  }

  function findVeryCloseEnemyBridge(world, u) {
    let best = null;
    let bestD = 2.25;
    world.structures.forEach((st) => {
      if (st.defId !== 'enemy_bridge' || st.underConstruction) return;
      const d = Math.hypot(st.x - u.x, (st.y - 1) - u.y);
      if (d <= bestD) { bestD = d; best = st; }
    });
    return best;
  }

  // NAPRAWA ZACINANIA SIĘ WROGÓW NA MURACH: szerokie wykrywanie każdej blokującej budowli przed wrogiem!
  function findBlockingStructureInFrontOfEnemy(world, ex, ey, lookAhead = 1.65) {
    const sil = S();
    const gy = Math.round(ey);
    const startCol = Math.floor(ex);
    const endCol = Math.floor(ex - lookAhead);
    const rows = [gy, gy - 1, gy + 1];

    for (let cx = startCol; cx >= endCol; cx--) {
      for (let r = 0; r < rows.length; r++) {
        const st = sil.getActiveStructureAt(world, cx, rows[r]);
        if (!st) continue;
        const def = sil.BLOCK_MAP.get(st.defId);
        if (def && !def.isEnemyStruct && !def.autoOnly && def.solidForEnemy && !(def.isGate && st.isOpen)) {
          return { st, def };
        }
      }
    }
    return null;
  }

  // Bezpiecznik zatoru wroga: znajduje najbliższą blokującą budowlę gracza w zasięgu 3.5 pola
  function findNearestBlockingWallForStuckEnemy(world, ex, ey) {
    const sil = S();
    let best = null;
    let bestD = 3.6;
    world.structures.forEach((st) => {
      if (st.underConstruction) return;
      const def = sil.BLOCK_MAP.get(st.defId);
      if (!def || def.isEnemyStruct || def.autoOnly || !def.solidForEnemy || (def.isGate && st.isOpen)) return;
      if (st.x > ex + 0.6) return; // tylko budowle na drodze w stronę Zamku
      const d = distToStructureRect(st, ex, ey);
      if (d < bestD) {
        bestD = d;
        best = { st, def };
      }
    });
    return best;
  }

  // =========================================================================
  // 7. GŁÓWNE AI JEDNOSTEK GRACZA (BUDOWANIE + FORMACJE + AURA + KOPANIE)
  // =========================================================================
  function applyCommanderAuras(session, dt, isWave, callbacks) {
    const units = session.units;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u || u.hp <= 0) continue;
      u.buffTimer = Math.max(0, (u.buffTimer || 0) - dt);
      if (u.buffTimer <= 0) {
        u.buffAtkMult = 1.0;
        u.buffSpdMult = 1.0;
        u.buffArmorBonus = 0;
      }
    }

    for (let i = 0; i < units.length; i++) {
      const cmd = units[i];
      if (!cmd || cmd.hp <= 0 || cmd.role !== 'commander') continue;
      const lvl = cmd.level || 1;
      const rad = 6.5 + (lvl - 1) * 0.5;
      const atkM = 1.22 + (lvl - 1) * 0.03;
      const spdM = 1.12 + (lvl - 1) * 0.02;
      const armB = 2 + Math.floor((lvl - 1) / 2);

      let alliesInRange = 0;
      for (let j = 0; j < units.length; j++) {
        const ally = units[j];
        if (!ally || ally.hp <= 0) continue;
        if (Math.hypot(ally.x - cmd.x, ally.y - cmd.y) <= rad) {
          ally.buffTimer = Math.max(ally.buffTimer || 0, 0.5);
          ally.buffAtkMult = Math.max(ally.buffAtkMult || 1.0, atkM);
          ally.buffSpdMult = Math.max(ally.buffSpdMult || 1.0, spdM);
          ally.buffArmorBonus = Math.max(ally.buffArmorBonus || 0, armB);
          if (ally !== cmd) alliesInRange++;
        }
      }

      cmd.warCryCd = Math.max(0, (cmd.warCryCd || 0) - dt);
      if (isWave && cmd.warCryCd <= 0 && (alliesInRange > 0 || cmd.hp < cmd.maxHp)) {
        cmd.warCryCd = 7.5;
        const healAmt = 14 + lvl * 3;
        for (let j = 0; j < units.length; j++) {
          const ally = units[j];
          if (!ally || ally.hp <= 0) continue;
          if (Math.hypot(ally.x - cmd.x, ally.y - cmd.y) <= rad) {
            ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
            ally.buffTimer = Math.max(ally.buffTimer || 0, 3.0);
          }
        }
        if (callbacks.onCommanderWarCry) callbacks.onCommanderWarCry(cmd.x, cmd.y, rad);
      }
    }
  }

  function selectBestMeleeTarget(session, u, uDef) {
    const enemies = session.defense.enemies;
    let locked = null;
    let lockedDist = Infinity;
    if (u.targetEnemyId) {
      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (e && e.hp > 0 && e.id === u.targetEnemyId) { locked = e; lockedDist = Math.hypot(e.x - u.x, e.y - u.y); break; }
      }
    }

    let best = locked;
    let bestScore = locked ? (-lockedDist + 3.2) : -1e9;
    for (let j = 0; j < enemies.length; j++) {
      const e = enemies[j];
      if (!e || e.hp <= 0) continue;
      const d = Math.hypot(e.x - u.x, e.y - u.y);
      let sc = -d;
      if (uDef.antiHeavyMult && (e.isVehicle || e.isCavalry)) sc += 5.5;
      if (e.isBridgeBuilder && d < 12) sc += 4.5;
      if (e.kind === 'catapult' && d < 14) sc += 3.5;
      if (sc > bestScore) { bestScore = sc; best = e; }
    }
    u.targetEnemyId = best ? best.id : null;
    return best;
  }

  function selectBestVisibleRangedTarget(session, u, effRange) {
    const sil = S();
    const world = session.world;
    const enemies = session.defense.enemies;
    const isArcLob = u.role === 'engineer';
    let bestVisible = null;
    let bestScore = -1e9;
    let nearestBlocked = null;
    let nearestBlockedDist = Infinity;

    for (let j = 0; j < enemies.length; j++) {
      const e = enemies[j];
      if (!e || e.hp <= 0) continue;
      const d = Math.hypot(e.x - u.x, e.y - u.y);
      if (d > effRange + 4) continue;

      const losOk = sil.hasLineOfSight(world, u.x, u.y, e.x, e.y, { startYOffset: isArcLob ? -0.35 : 0.28 });
      if (d <= effRange && losOk) {
        let sc = -d;
        if (e.isHealer) sc += 14;
        if (e.isBridgeBuilder) sc += 13;
        if (e.kind === 'sapper' || e.kind === 'pyromancer') sc += 9;
        if ((u.role === 'cannoneer' || u.role === 'engineer') && e.isVehicle) sc += 12;
        if ((u.role === 'crossbowman' || u.role === 'merc_crossbow') && (e.armor >= 6 || e.kind === 'heavy_crossbow')) sc += 8;
        if (sc > bestScore) { bestScore = sc; bestVisible = e; }
      } else if (d < nearestBlockedDist) {
        nearestBlockedDist = d;
        nearestBlocked = e;
      }
    }
    return { bestVisible, nearestBlocked };
  }

  function tickUnits(session, dt, callbacks) {
    const sil = S();
    const world = session.world;
    const def = session.defense;
    const isWave = def.phase === 'active';
    const aura = sil.getAuraMultiplier(session);
    const now = session.economy.progress.playTimeSec;

    if (!isWave && world.digOrders.size > 0) tickManualDigFailsafe(session, dt, callbacks);

    // 1. Aury Dowódców, przydział budowniczych do placów budowy i aktualizacja formacji zbrojnej
    applyCommanderAuras(session, dt, isWave, callbacks);
    const activeSites = !isWave ? assignConstructionBuilders(session) : [];
    const formation = computeArmyFormation(session);
    const usedBuilderSpots = new Set();

    let aliveSoldiers = 0;
    for (let i = 0; i < session.units.length; i++) {
      const x = session.units[i];
      if (!x || x.hp <= 0) continue;
      const xd = sil.UNIT_MAP.get(x.role);
      if (xd && (xd.group === 'army' || xd.group === 'merc')) aliveSoldiers++;
    }

    for (let i = session.units.length - 1; i >= 0; i--) {
      const u = session.units[i];
      if (!u || u.hp <= 0) {
        if (u && u.assignedDigKey) {
          const o = world.digOrders.get(u.assignedDigKey);
          if (o && o.assignedUnitId === u.id) o.assignedUnitId = null;
        }
        if (session.selectedUnitId === (u && u.id)) session.selectedUnitId = null;
        session.units.splice(i, 1);
        continue;
      }

      u.isBuildingNow = false;

      if (u.contractSec > 0) {
        u.contractSec -= dt;
        if (u.contractSec <= 0) {
          if (session.selectedUnitId === u.id) session.selectedUnitId = null;
          session.units.splice(i, 1);
          if (callbacks.onToast) callbacks.onToast(`${u.name} zakończył swój kontrakt najemniczy.`);
          continue;
        }
      }

      if (sil.stepEntityGravity(u, world, dt, 'ally')) {
        u.stateLabel = 'Spada na podłoże';
        continue;
      }

      const uDef = sil.UNIT_MAP.get(u.role) || sil.UNITS[0];
      const uStats = sil.getUnitEffectiveStats(u);
      u.atkCooldown = Math.max(0, u.atkCooldown - dt);
      u.repathTimer = Math.max(0, u.repathTimer - dt);
      u.stateLockTimer = Math.max(0, (u.stateLockTimer || 0) - dt);
      u.idleWaitTimer = Math.max(0, (u.idleWaitTimer || 0) - dt);

      if (uDef.auraHeal) {
        u.healPulseCd = Math.max(0, (u.healPulseCd || 0) - dt);
        if (u.healPulseCd <= 0) {
          u.healPulseCd = 3.0;
          let healedAny = false;
          const palHeal = 20 + ((u.level || 1) - 1) * 4;
          for (let j = 0; j < session.units.length; j++) {
            const ally = session.units[j];
            if (ally && ally.hp > 0 && ally.hp < ally.maxHp && Math.hypot(ally.x - u.x, ally.y - u.y) <= 4.8) {
              ally.hp = Math.min(ally.maxHp, ally.hp + palHeal);
              healedAny = true;
            }
          }
          if (healedAny && callbacks.onPaladinHeal) callbacks.onPaladinHeal(u.x, u.y);
        }
      }

      let healRate = Math.abs(u.x - world.kingX) < 6 ? 8 : 0;
      world.structures.forEach((st) => {
        if (st.underConstruction || st.defId !== 'barracks') return;
        const bLvl = st.level || 1;
        const bRad = bLvl >= 4 ? 7.5 : 5.0;
        if (Math.hypot(u.x - (st.x + 1), u.y - st.y) < bRad) {
          const bHeal = bLvl >= 5 ? 30 : (bLvl >= 3 ? 22 : 15);
          if (bHeal > healRate) healRate = bHeal;
        }
      });
      if (healRate > 0 && u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + healRate * dt);
      }

      const gx = sil.clamp(Math.round(u.x), 0, world.width - 1);
      const elevated = u.y < (world.surfaceY[gx] - 1.8);
      const isRanged = uDef.range > 3;
      const effRange = isRanged ? uStats.range * (elevated ? 1.25 : 1.0) : (uStats.range + 0.45);
      const isCombat = uDef.group === 'army' || uDef.group === 'merc';

      let nearestEnemy = null;
      let nearestDist = Infinity;
      for (let j = 0; j < def.enemies.length; j++) {
        const e = def.enemies[j];
        if (!e || e.hp <= 0) continue;
        const d = Math.hypot(e.x - u.x, e.y - u.y);
        if (d < nearestDist) { nearestDist = d; nearestEnemy = e; }
      }

      // --- A. ROZKAZY RĘCZNE ---
      if (u.orderMode === 'move' || u.orderMode === 'retreat') {
        const tgt = u.orderTarget;
        if (tgt && Math.hypot(u.x - tgt.x, u.y - tgt.y) > 0.9) {
          u.stateLabel = u.orderMode === 'retreat' ? 'Wraca do Warowni' : 'Marsz na rozkaz';
          if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion || u.path.length === 0) {
            sil.setEntityTarget(u, world, tgt.x, tgt.y, 'ally', { repathInterval: 0.7 });
          }
          sil.moveEntityAlongPath(u, world, dt, uStats.speed * 1.08, 'ally');
          continue;
        } else {
          if (u.orderMode === 'retreat') { u.orderMode = 'auto'; u.orderTarget = null; }
          else { u.orderMode = 'hold'; }
          u.vx = 0;
        }
      }

      if (u.orderMode === 'hold') {
        u.vx = 0;
        sil.enforceEntitySurface(u, world, 'ally');
        u.stateLabel = 'Broni pozycji (rozkaz)';

        if (isRanged) {
          const { bestVisible } = selectBestVisibleRangedTarget(session, u, effRange);
          if (bestVisible) {
            u.facing = bestVisible.x >= u.x ? 1 : -1;
            if (u.atkCooldown <= 0) fireAllyProjectile(session, u, uStats, bestVisible, aura, elevated, callbacks);
            continue;
          }
        } else if (nearestEnemy && nearestDist <= effRange) {
          u.facing = nearestEnemy.x >= u.x ? 1 : -1;
          if (u.atkCooldown <= 0) {
            const heavyBonus = (uDef.antiHeavyMult && (nearestEnemy.isVehicle || nearestEnemy.isCavalry)) ? uDef.antiHeavyMult : 1.0;
            const isCrit = uStats.critChance > 0 && session.rng.chance(uStats.critChance);
            u.atkCooldown = u.role === 'merc_berserker' ? 0.58 : 0.82;
            damageEnemy(session, nearestEnemy, Math.round(uStats.dmg * aura.atkMult * heavyBonus), u, callbacks, { isCrit });
          }
          continue;
        }

        if (isCombat && (!nearestEnemy || nearestDist > 4.5)) {
          const nearBridge = findVeryCloseEnemyBridge(world, u);
          if (nearBridge) {
            u.facing = nearBridge.x >= u.x ? 1 : -1;
            u.stateLabel = 'Rozbija wrogi most';
            if (u.atkCooldown <= 0) {
              u.atkCooldown = 0.9;
              nearBridge.hp -= Math.round(uStats.dmg * (u.role === 'engineer' ? 1.8 : 1.0));
              if (callbacks.onStructHit) callbacks.onStructHit(nearBridge, uStats.dmg, false);
              if (nearBridge.hp <= 0) {
                sil.unregisterStructure(world, nearBridge.uid);
                if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(nearBridge);
              }
            }
          }
        }
        continue;
      }

      // --- B. CYWILE PODCZAS FALI ---
      if (!isCombat && isWave) {
        if (u.assignedDigKey) {
          const o = world.digOrders.get(u.assignedDigKey);
          if (o && o.assignedUnitId === u.id) o.assignedUnitId = null;
          u.assignedDigKey = null;
        }
        u.assignedBuildUid = null;

        const lastStand = Boolean(nearestEnemy && (aliveSoldiers === 0 || nearestDist <= 3.6 || nearestEnemy.x <= world.kingX + 14));
        if (lastStand && nearestEnemy) {
          if (nearestDist <= uStats.range + 0.45) {
            u.vx = 0;
            u.facing = nearestEnemy.x >= u.x ? 1 : -1;
            u.stateLabel = `Obrona wioski (${uDef.weaponName})`;
            if (u.atkCooldown <= 0) {
              u.atkCooldown = 0.95;
              damageEnemy(session, nearestEnemy, Math.round(uStats.dmg * aura.atkMult), u, callbacks);
            }
          } else {
            u.stateLabel = `Rusza do obrony (${uDef.weaponName})`;
            if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
              sil.setEntityTarget(u, world, nearestEnemy.x, nearestEnemy.y, 'ally', { repathInterval: 0.7 });
            }
            sil.moveEntityAlongPath(u, world, dt, uStats.speed * 1.05, 'ally');
          }
        } else {
          const safeX = world.kingX + 4 + (u.id % 5);
          const safeY = world.surfaceY[safeX] - 1;
          if (Math.hypot(u.x - safeX, u.y - safeY) > 1.5) {
            u.stateLabel = 'Schronienie przy zamku';
            if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
              sil.setEntityTarget(u, world, safeX, safeY, 'ally', { repathInterval: 1.2 });
            }
            sil.moveEntityAlongPath(u, world, dt, uStats.speed * 1.15, 'ally');
          } else {
            u.stateLabel = 'Bezpieczny przy zamku';
            u.vx = 0;
          }
        }
        continue;
      }

      // --- C. WZNOSZENIE PLACÓW BUDOWY (ROBOTNICY I INŻYNIEROWIE W CZASIE POKOJU!) ---
      if (!isWave && activeSites.length > 0 && (u.role === 'worker' || u.role === 'engineer') && u.assignedBuildUid) {
        const site = world.structures.get(u.assignedBuildUid);
        if (site && site.underConstruction) {
          const bDef = sil.BLOCK_MAP.get(site.defId);
          const reach = (bDef && bDef.isBridge) ? 2.55 : 2.25;
          const distToSite = distToStructureRect(site, u.x, u.y);

          if (distToSite <= reach) {
            u.vx = 0;
            u.path = [];
            u.facing = (site.x + site.w * 0.5) >= u.x ? 1 : -1;
            u.isBuildingNow = true;
            site.activeBuilders = (site.activeBuilders || 0) + 1;

            const roleMult = u.role === 'engineer' ? (uDef.repairMult || 2.2) : 1.0;
            const coopEff = site.activeBuilders === 1 ? 1.0 : 0.85;
            const totalTime = Math.max(1.5, Number(site.buildTimeTotal) || 4.0);
            const progDelta = ((roleMult * uStats.workMult * aura.workMult * coopEff) / totalTime) * dt;

            site.buildProgress = Math.min(1, (site.buildProgress || 0) + progDelta);
            site.hp = Math.max(site.hp, Math.round(site.maxHp * (0.25 + 0.75 * site.buildProgress)));
            u.stateLabel = `Buduje: ${bDef ? bDef.name : 'budowlę'} (${Math.round(site.buildProgress * 100)}%)`;

            if (site.buildProgress >= 1.0) {
              sil.completeConstructionSite(session, site, callbacks);
              u.assignedBuildUid = null;
              u.isBuildingNow = false;
            }
          } else {
            const stand = findStandableSpotNearStructure(world, site, u, usedBuilderSpots);
            usedBuilderSpots.add(`${stand.x},${stand.y}`);
            u.stateLabel = `Idzie budować: ${bDef ? bDef.name : 'obiekt'}`;
            if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion || u.path.length === 0) {
              sil.setEntityTarget(u, world, stand.x, stand.y, 'ally', { repathInterval: 0.9 });
            }
            sil.moveEntityAlongPath(u, world, dt, uStats.speed * 1.06, 'ally');
          }
          continue;
        } else {
          u.assignedBuildUid = null;
        }
      }

      // --- D. AUTO AI WOJSKA (Z FORMACJĄ ZBROJNĄ I CZEKANIEM NA WOLNIEJSZYCH!) ---
      if (isCombat) {
        if (u.contractSec <= 0) {
          if (!u.retreatingForHeal && u.hp < u.maxHp * 0.28 && (!nearestEnemy || nearestEnemy.x > world.kingX + 10)) {
            u.retreatingForHeal = true;
          } else if (u.retreatingForHeal && (u.hp >= u.maxHp * 0.68 || (nearestEnemy && nearestEnemy.x <= world.kingX + 8))) {
            u.retreatingForHeal = false;
          }
        }

        if (u.retreatingForHeal) {
          let healX = world.kingX + 4;
          let healY = world.surfaceY[healX] - 1;
          world.structures.forEach((st) => { if (!st.underConstruction && st.defId === 'barracks') { healX = st.x + 1; healY = st.y; } });
          if (Math.hypot(u.x - healX, u.y - healY) > 1.8) {
            u.stateLabel = 'Odwrót po leczenie';
            if (u.repathTimer <= 0 || u.path.length === 0) sil.setEntityTarget(u, world, healX, healY, 'ally', { repathInterval: 1.0 });
            sil.moveEntityAlongPath(u, world, dt, uStats.speed * 1.15, 'ally');
          } else {
            u.stateLabel = 'Leczy rany';
            u.vx = 0;
          }
          continue;
        }

        if (u.role === 'engineer' && !isWave) {
          let damaged = null;
          let dDist = Infinity;
          world.structures.forEach((st) => {
            if (st.underConstruction) return;
            const bDef = sil.BLOCK_MAP.get(st.defId);
            if (st.hp < st.maxHp && bDef && !bDef.autoOnly && !bDef.isEnemyStruct) {
              const d = Math.hypot(st.x - u.x, st.y - u.y);
              if (d < dDist) { dDist = d; damaged = st; }
            }
          });
          if (damaged) {
            const stand = findStandableSpotNearStructure(world, damaged, u);
            if (distToStructureRect(damaged, u.x, u.y) <= 2.1) {
              u.vx = 0;
              u.stateLabel = 'Naprawa inżynieryjna (2.2x)';
              damaged.hp = Math.min(damaged.maxHp, damaged.hp + 34 * (uDef.repairMult || 2.2) * uStats.workMult * aura.workMult * dt);
            } else {
              u.stateLabel = 'Idzie naprawić fortyfikacje';
              if (u.repathTimer <= 0) sil.setEntityTarget(u, world, stand.x, stand.y, 'ally', { repathInterval: 1.0 });
              sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
            }
            continue;
          }
        }

        // Prędkość marszu w formacji (czekanie na wolniejszych kolegów, jeśli nie ma bezpośredniego starcia!)
        const getFormationMoveSpeed = (targetX) => {
          if (
            formation.hasFormation &&
            !elevated &&
            targetX > u.x + 1.2 &&
            formation.slowestMovingX < Infinity &&
            u.x > formation.slowestMovingX + 3.4 &&
            (!nearestEnemy || nearestDist > 6.0)
          ) {
            return Math.min(uStats.speed, formation.slowestSpeed * 0.65);
          }
          return uStats.speed;
        };

        if (isRanged) {
          const { bestVisible, nearestBlocked } = selectBestVisibleRangedTarget(session, u, effRange);
          if (bestVisible) {
            if (!elevated && nearestEnemy && nearestDist < 2.8 && nearestEnemy.x > u.x && u.stateLockTimer <= 0) {
              u.stateLabel = 'Cofa się za tarczowników';
              u.stateLockTimer = 1.1;
              const stepBackX = sil.clamp(Math.round(u.x - 3.5), world.kingX + 3, world.width - 4);
              sil.setEntityTarget(u, world, stepBackX, world.surfaceY[stepBackX] - 1, 'ally', { repathInterval: 0.7 });
              sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
            } else {
              u.vx = 0;
              u.facing = bestVisible.x >= u.x ? 1 : -1;
              u.stateLabel = elevated ? 'Ostrzał z murów' : 'Ostrzał z tylnej linii';
            }
            if (u.atkCooldown <= 0) fireAllyProjectile(session, u, uStats, bestVisible, aura, elevated, callbacks);
          } else if (nearestBlocked) {
            u.stateLabel = 'Szuka czystej linii strzału';
            if (u.repathTimer <= 0 || u.path.length === 0) {
              const vantage = findVantagePointWithLOS(world, u, nearestBlocked, effRange);
              if (vantage) {
                sil.setEntityTarget(u, world, vantage.x, vantage.y, 'ally', { repathInterval: 1.1 });
              } else {
                const highSpot = findBestHighSpotForRanged(session, u, nearestBlocked);
                if (highSpot && Math.hypot(u.x - highSpot.x, u.y - highSpot.y) > 0.8) {
                  sil.setEntityTarget(u, world, highSpot.x, highSpot.y, 'ally', { repathInterval: 1.1 });
                } else if (u.formationSlot) {
                  sil.setEntityTarget(u, world, u.formationSlot.x, u.formationSlot.y, 'ally', { repathInterval: 0.9 });
                }
              }
            }
            sil.moveEntityAlongPath(u, world, dt, getFormationMoveSpeed(nearestBlocked.x), 'ally');
          } else {
            const highSpot = findBestHighSpotForRanged(session, u, nearestEnemy);
            if (highSpot && Math.hypot(u.x - highSpot.x, u.y - highSpot.y) > 0.75) {
              u.stateLabel = 'Wchodzi na mury';
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
                sil.setEntityTarget(u, world, highSpot.x, highSpot.y, 'ally', { repathInterval: 1.3 });
              }
              sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
            } else if (!elevated && u.formationSlot && Math.hypot(u.x - u.formationSlot.x, u.y - u.formationSlot.y) > 0.9) {
              const spd = getFormationMoveSpeed(u.formationSlot.x);
              u.stateLabel = spd < uStats.speed * 0.8 ? 'Czeka na formację' : 'Zajmuje tylną linię szyku';
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
                sil.setEntityTarget(u, world, u.formationSlot.x, u.formationSlot.y, 'ally', { repathInterval: 1.2 });
              }
              sil.moveEntityAlongPath(u, world, dt, spd, 'ally');
            } else {
              const nearBridge = findVeryCloseEnemyBridge(world, u);
              if (nearBridge) {
                u.vx = 0;
                u.facing = nearBridge.x >= u.x ? 1 : -1;
                u.stateLabel = 'Niszczy wrogi most';
                if (u.atkCooldown <= 0) {
                  u.atkCooldown = 1.05;
                  nearBridge.hp -= Math.round(uStats.dmg * (u.role === 'engineer' ? 1.8 : 1.0));
                  if (callbacks.onStructHit) callbacks.onStructHit(nearBridge, uStats.dmg, false);
                  if (nearBridge.hp <= 0) {
                    sil.unregisterStructure(world, nearBridge.uid);
                    if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(nearBridge);
                  }
                }
              } else {
                u.stateLabel = elevated ? 'Warta na murach' : 'Tylna linia formacji';
                u.vx = 0;
                u.facing = 1;
              }
            }
          }
        } else {
          // Piechota (Tarczownicy 1. linia, Pikinierzy i Dowódca 2. linia)
          const meleeTarget = selectBestMeleeTarget(session, u, uDef);
          const engageDist = u.formationRole === 'front' ? 10.5 : 8.5;

          if (meleeTarget && (Math.hypot(meleeTarget.x - u.x, meleeTarget.y - u.y) <= engageDist || meleeTarget.x <= formation.anchorX + 6)) {
            const d = Math.hypot(meleeTarget.x - u.x, meleeTarget.y - u.y);
            if (d <= effRange) {
              u.vx = 0;
              u.facing = meleeTarget.x >= u.x ? 1 : -1;
              u.stateLabel = u.role === 'commander' ? 'Dowodzi w walce wręcz' : (u.formationRole === 'front' ? 'Ściana tarcz — walka' : 'Walka wręcz');
              if (u.atkCooldown <= 0) {
                const heavyBonus = (uDef.antiHeavyMult && (meleeTarget.isVehicle || meleeTarget.isCavalry)) ? uDef.antiHeavyMult : 1.0;
                const isCrit = uStats.critChance > 0 && session.rng.chance(uStats.critChance);
                u.atkCooldown = u.role === 'merc_berserker' ? 0.58 : (u.role === 'pikeman' ? 0.88 : 0.78);
                damageEnemy(session, meleeTarget, Math.round(uStats.dmg * aura.atkMult * heavyBonus), u, callbacks, { isCrit });
              }
            } else {
              const spd = getFormationMoveSpeed(meleeTarget.x);
              u.stateLabel = spd < uStats.speed * 0.8 ? 'Czeka na formację' : (u.role === 'commander' ? 'Prowadzi natarcie' : 'Szarżuje w szyku');
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
                sil.setEntityTarget(u, world, meleeTarget.x, meleeTarget.y, 'ally', { repathInterval: 0.65 });
              }
              sil.moveEntityAlongPath(u, world, dt, spd, 'ally');
            }
          } else {
            const nearBridge = findVeryCloseEnemyBridge(world, u);
            if (nearBridge) {
              u.vx = 0;
              u.facing = nearBridge.x >= u.x ? 1 : -1;
              u.stateLabel = 'Rozbija wrogi most';
              if (u.atkCooldown <= 0) {
                u.atkCooldown = 0.9;
                nearBridge.hp -= Math.round(uStats.dmg);
                if (callbacks.onStructHit) callbacks.onStructHit(nearBridge, uStats.dmg, false);
                if (nearBridge.hp <= 0) {
                  sil.unregisterStructure(world, nearBridge.uid);
                  if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(nearBridge);
                }
              }
              continue;
            }

            const slot = u.formationSlot || { x: sil.clamp(findFrontmostPlayerWallX(world) - 2, 14, world.spawnX - 10), y: world.surfaceY[20] - 1 };
            if (Math.hypot(u.x - slot.x, u.y - slot.y) > 0.85) {
              const spd = getFormationMoveSpeed(slot.x);
              u.stateLabel = spd < uStats.speed * 0.8 ? 'Czeka na wolniejszych' : (u.formationRole === 'front' ? 'Ustawia ścianę tarcz' : 'Zajmuje miejsce w szyku');
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
                sil.setEntityTarget(u, world, slot.x, slot.y, 'ally', { repathInterval: 1.2 });
              }
              sil.moveEntityAlongPath(u, world, dt, spd * 0.92, 'ally');
            } else {
              u.stateLabel = u.role === 'commander' ? 'Dowodzi formacją' : (u.formationRole === 'front' ? 'Ściana tarcz (1. linia)' : 'Szyk bojowy (2. linia)');
              u.vx = 0;
              u.facing = 1;
            }
          }
        }
        continue;
      }

      // --- E. AUTO AI CYWILÓW (GÓRNIK, ROBOTNIK, ROLNIK) ---
      if ((u.role === 'miner' || u.role === 'worker') && world.digOrders.size > 0) {
        let activeOrder = u.assignedDigKey ? world.digOrders.get(u.assignedDigKey) : null;
        if (activeOrder) {
          const tid = world.getTile(activeOrder.x, activeOrder.y);
          if (!sil.isSolidTerrain(tid) || tid === sil.TILES.BEDROCK || (activeOrder.skipUntil || 0) > now) {
            if (activeOrder.assignedUnitId === u.id) activeOrder.assignedUnitId = null;
            u.assignedDigKey = null;
            activeOrder = null;
          }
        }

        if (!activeOrder || (u.path.length === 0 && Math.hypot(u.x - activeOrder.x, u.y - activeOrder.y) > 1.65)) {
          const picked = findReachableDigOrder(session, u);
          if (picked) {
            if (u.assignedDigKey && u.assignedDigKey !== picked.key) {
              const prev = world.digOrders.get(u.assignedDigKey);
              if (prev && prev.assignedUnitId === u.id) prev.assignedUnitId = null;
            }
            u.assignedDigKey = picked.key;
            picked.ord.assignedUnitId = u.id;
            picked.ord.unreachableSec = 0;
            u.digStandTarget = picked.stand;
            u.path = picked.path;
            u.pathNavVersion = world.navVersion;
            u.digStuckTimer = 0;
            u.lastDigX = u.x;
            u.lastDigY = u.y;
            activeOrder = picked.ord;
          } else {
            u.assignedDigKey = null;
            activeOrder = null;
          }
        }

        if (activeOrder) {
          const distToTile = Math.hypot(u.x - activeOrder.x, u.y - activeOrder.y);
          if (distToTile <= 1.65) {
            u.vx = 0;
            u.path = [];
            u.digStuckTimer = 0;
            u.facing = activeOrder.x >= u.x ? 1 : -1;
            u.stateLabel = activeOrder.auto ? 'Kopie tunele i rudy' : 'Kopie wyznaczony tunel';
            const digSpeed = (u.role === 'miner' ? 1.55 : 0.80) * uStats.workMult * aura.workMult;
            activeOrder.progress += digSpeed * dt;
            if (activeOrder.progress >= 1.0) {
              u.assignedDigKey = null;
              sil.finishDigOrder(session, activeOrder, u, callbacks);
            }
          } else {
            u.stateLabel = activeOrder.auto ? 'Schodzi do kopalni' : 'Idzie kopać tunel';
            if (u.pathNavVersion !== world.navVersion && u.digStandTarget) {
              sil.setEntityTarget(u, world, u.digStandTarget.x, u.digStandTarget.y, 'ally', { allowPartial: false, repathInterval: 0.9 });
            }
            sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');

            if (Math.hypot(u.x - (u.lastDigX || u.x), u.y - (u.lastDigY || u.y)) < 0.08) {
              u.digStuckTimer = (u.digStuckTimer || 0) + dt;
              if (u.digStuckTimer >= 2.6) {
                activeOrder.skipUntil = now + 8.0;
                if (activeOrder.assignedUnitId === u.id) activeOrder.assignedUnitId = null;
                u.assignedDigKey = null;
                u.path = [];
                u.digStuckTimer = 0;
              }
            } else {
              u.digStuckTimer = 0;
              u.lastDigX = u.x;
              u.lastDigY = u.y;
            }
          }
          continue;
        }
      }

      if (u.role === 'worker') {
        let damaged = null;
        let dDist = Infinity;
        world.structures.forEach((st) => {
          if (st.underConstruction) return;
          const bDef = sil.BLOCK_MAP.get(st.defId);
          if (st.hp < st.maxHp && bDef && !bDef.autoOnly && !bDef.isEnemyStruct) {
            const d = Math.hypot(st.x - u.x, st.y - u.y);
            if (d < dDist) { dDist = d; damaged = st; }
          }
        });
        if (damaged) {
          const stand = findStandableSpotNearStructure(world, damaged, u);
          if (distToStructureRect(damaged, u.x, u.y) <= 2.1) {
            u.vx = 0;
            u.isBuildingNow = true;
            u.stateLabel = 'Naprawia mury';
            damaged.hp = Math.min(damaged.maxHp, damaged.hp + 34 * uStats.workMult * aura.workMult * dt);
          } else {
            u.stateLabel = 'Idzie naprawiać';
            if (u.repathTimer <= 0) sil.setEntityTarget(u, world, stand.x, stand.y, 'ally', { repathInterval: 1.0 });
            sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
          }
          continue;
        }
      }

      if (u.role === 'farmer') {
        let farm = null;
        world.structures.forEach((st) => { if (!farm && !st.underConstruction && st.defId === 'farm_wheat') farm = st; });
        if (farm) {
          const slot = Math.floor((now * 0.2 + u.id) % farm.w);
          const fx = farm.x + slot;
          const fy = farm.y;
          if (Math.hypot(u.x - fx, u.y - fy) > 0.7) {
            u.stateLabel = 'Praca na farmie';
            if (u.repathTimer <= 0) sil.setEntityTarget(u, world, fx, fy, 'ally', { repathInterval: 2.0 });
            sil.moveEntityAlongPath(u, world, dt, uStats.speed * 0.65, 'ally');
          } else {
            u.stateLabel = 'Zbiera plony';
            u.vx = 0;
          }
          continue;
        }
      }

      if (Math.round(u.y) > world.surfaceY[gx]) {
        u.stateLabel = 'Wychodzi szybem na powierzchnię';
        if (u.repathTimer <= 0 || u.path.length === 0) {
          sil.setEntityTarget(u, world, world.kingX + 6, world.kingGroundY - 1, 'ally', { repathInterval: 1.2 });
        }
        sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
        continue;
      }

      if (u.path.length > 0) {
        u.stateLabel = 'Spacer po osadzie';
        sil.moveEntityAlongPath(u, world, dt, uStats.speed * 0.55, 'ally');
      } else {
        u.stateLabel = 'Odpoczywa w osadzie';
        u.vx = 0;
        if (u.idleWaitTimer <= 0) {
          u.idleWaitTimer = 7 + session.rng.range(0, 5);
          const wanderX = sil.clamp(14 + session.rng.int(0, 12), 13, world.spawnX - 12);
          sil.setEntityTarget(u, world, wanderX, world.surfaceY[wanderX] - 1, 'ally', { repathInterval: 3.5 });
        }
      }
    }

    // Rozsuń sojuszników, żeby nie stali dokładnie na sobie
    resolveEntitySpacing(session.units, world, dt, 'ally');
  }

  // =========================================================================
  // 8. SYSTEM FAL I ADAPTACYJNE AI WROGÓW
  // =========================================================================
  function updateEnemyAdaptationAfterWave(session) {
    const sil = S();
    const def = session.defense;
    const mem = def.aiMemory;

    const totalKills = Math.max(1, def.waveRangedKills + def.waveMeleeKills);
    const rangedRatio = def.waveRangedKills / totalKills;
    const meleeRatio = def.waveMeleeKills / totalKills;

    mem.rangedThreat = mem.rangedThreat * 0.65 + (rangedRatio > 0.55 ? 2.2 : 0.4);
    mem.meleeThreat = mem.meleeThreat * 0.65 + (meleeRatio > 0.55 ? 2.0 : 0.3);
    mem.wallThreat = mem.wallThreat * 0.65 + (def.waveWallStallSec > 10 ? 2.4 : 0.5);

    const throneDmgTaken = Math.max(0, def.waveStartThroneHp - def.throne.hp);
    const easyWin = !def.isBreatherWave && def.waveElapsedSec < 26 && throneDmgTaken === 0 && def.waveAlliesLost === 0;
    const hardFight = throneDmgTaken > 180 || def.waveAlliesLost >= 2 || def.throne.hp < def.throne.maxHp * 0.5;

    mem.needsBreather = Boolean(hardFight || def.waveNumber % 5 === 0);

    if (easyWin) {
      mem.quickDefeatStreak = Math.min(3, mem.quickDefeatStreak + 1);
      mem.intensityMult = sil.clamp(mem.intensityMult + 0.12, 0.85, 1.42);
    } else if (hardFight) {
      mem.quickDefeatStreak = 0;
      mem.intensityMult = sil.clamp(mem.intensityMult - 0.16, 0.85, 1.42);
    } else {
      mem.quickDefeatStreak = Math.max(0, mem.quickDefeatStreak - 1);
    }

    const nextWaveNum = def.waveNumber + 1;
    const nextIsBreather = nextWaveNum >= 4 && (nextWaveNum % 5 === 1 || mem.needsBreather || nextWaveNum === 4);
    const unbridgedRivers = findUnbridgedWaterSpots(session.world).length > 0;

    if (nextIsBreather) {
      mem.lastAdaptationNote = 'Po ciężkim starciu wróg wyśle lżejszy zwiad (fala wytchnienia) — idealny czas na rozbudowę!';
    } else if (unbridgedRivers && nextWaveNum >= 2) {
      mem.lastAdaptationNote = 'Wywiad: wróg szykuje Budowniczych z eskortą do zmostowania rzeki przed wjazdem maszyn oblężniczych!';
    } else if (mem.rangedThreat >= mem.wallThreat && mem.rangedThreat > 1.8) {
      mem.lastAdaptationNote = 'Wróg zauważył Twój silny ostrzał — następny atak wystawi Tarczowników, Ciężkich Kuszników i Katapulty!';
    } else if (mem.wallThreat > 1.8) {
      mem.lastAdaptationNote = 'Twoje mury zatrzymały szturm — wróg wysyła Tarany i Wieże Oblężnicze na samym czele fali!';
    } else if (mem.quickDefeatStreak >= 2) {
      mem.lastAdaptationNote = 'Rozbiłeś ostatnie fale zbyt łatwo — w kolejnym natarciu wróg rzuci większe siły!';
    } else {
      mem.lastAdaptationNote = 'Wróg formuje zróżnicowane oddziały osłaniane przez ciężkie maszyny oblężnicze.';
    }
  }

  function buildWaveComposition(session) {
    const sil = S();
    const w = session.defense.waveNumber;
    const diff = sil.DIFFICULTIES[session.world.config.difficulty] || sil.DIFFICULTIES.normal;
    const mem = session.defense.aiMemory;

    const isBreather = w >= 4 && w % 5 !== 0 && (w === 4 || w % 5 === 1 || mem.needsBreather);
    mem.needsBreather = false;

    const baseCount = 3 + Math.floor(w * 2.05);
    const mult = isBreather ? 0.58 : (mem.intensityMult || 1.0);
    const totalInfantry = sil.clamp(Math.round(baseCount * mult), 3, 34);

    const antiRanged = mem.rangedThreat > 1.6 && w >= 2;
    const antiWall = mem.wallThreat > 1.6 && w >= 2;
    const includeBoss = !isBreather && w % 5 === 0;
    const hasUnbridgedRiver = findUnbridgedWaterSpots(session.world).length > 0;

    let profileName = 'Zwiad rozbójników';
    if (isBreather) profileName = 'Lżejszy Zwiad (Wytchnienie)';
    else if (includeBoss) profileName = 'Wielkie Oblężenie Wodza';
    else if (hasUnbridgedRiver && w >= 2 && w <= 4) profileName = 'Przeprawa Saperów Mostowych';
    else if (antiRanged && w >= 4) profileName = 'Kontratak Artyleryjski';
    else if (antiWall && w >= 3) profileName = 'Szturm Wyburzeniowy';
    else if (w === 3) profileName = 'Rajd Wilczych Jeźdźców';
    else if (antiRanged) profileName = 'Falanga Tarczowników';
    else if (w >= 6) profileName = 'Żelazna Armia Oblężnicza';
    else if (w >= 3) profileName = 'Natarcie Oblężnicze';

    const vanguard = [];
    const spearhead = [];
    const mainForce = [];

    if (hasUnbridgedRiver && w >= 2 && !isBreather) {
      vanguard.push({ kind: w >= 2 ? 'shieldbearer' : 'raider', roleTag: 'vanguard' });
      vanguard.push({ kind: 'raider', roleTag: 'vanguard' });
      vanguard.push({ kind: 'enemy_builder', roleTag: 'vanguard' });
      if (w >= 4) {
        vanguard.push({ kind: 'shieldbearer', roleTag: 'vanguard' });
        vanguard.push({ kind: 'enemy_builder', roleTag: 'vanguard' });
      }
    }

    if (isBreather) {
      for (let i = 0; i < totalInfantry; i++) {
        const r = session.rng.next();
        if (w >= 4 && r < 0.25) mainForce.push({ kind: 'wolf_rider', roleTag: 'flanker' });
        else if (r < 0.52) mainForce.push({ kind: 'archer_enemy', roleTag: 'main' });
        else if (r < 0.74) mainForce.push({ kind: 'climber', roleTag: 'main' });
        else mainForce.push({ kind: 'raider', roleTag: 'main' });
      }
    } else {
      if (w >= 3 && (antiWall || w % 2 === 1)) spearhead.push({ kind: 'ram', roleTag: 'spearhead' });
      if (w >= 5 && (antiWall || w % 3 === 2)) spearhead.push({ kind: 'siege_tower', roleTag: 'spearhead' });
      if (w >= 4 && (antiRanged || w % 2 === 0)) {
        spearhead.push({ kind: 'catapult', roleTag: 'spearhead' });
        if (w >= 8 && antiRanged) spearhead.push({ kind: 'catapult', roleTag: 'spearhead' });
      }
      if (includeBoss) spearhead.push({ kind: 'boss', roleTag: 'spearhead' });

      for (let i = 0; i < totalInfantry; i++) {
        const r = session.rng.next();
        let kind = 'raider';
        if (antiRanged) {
          if (r < 0.26) kind = 'shieldbearer';
          else if (w >= 4 && r < 0.42) kind = 'heavy_crossbow';
          else if (w >= 6 && r < 0.54) kind = 'juggernaut';
          else if (w >= 5 && r < 0.66) kind = 'war_shaman';
          else if (w >= 3 && r < 0.78) kind = 'wolf_rider';
          else if (r < 0.90) kind = 'archer_enemy';
          else if (w >= 4) kind = 'pyromancer';
        } else if (antiWall) {
          if (w >= 4 && r < 0.22) kind = 'pyromancer';
          else if (w >= 3 && r < 0.42) kind = 'sapper';
          else if (r < 0.62) kind = 'climber';
          else if (w >= 4 && r < 0.74) kind = 'heavy_crossbow';
          else if (w >= 6 && r < 0.86) kind = 'juggernaut';
          else kind = 'shieldbearer';
        } else {
          if (w >= 6 && r < 0.13) kind = 'juggernaut';
          else if (w >= 5 && r < 0.23) kind = 'war_shaman';
          else if (w >= 4 && r < 0.35) kind = 'heavy_crossbow';
          else if (w >= 4 && r < 0.46) kind = 'pyromancer';
          else if (w >= 3 && r < 0.58) kind = 'wolf_rider';
          else if (w >= 3 && r < 0.68) kind = 'sapper';
          else if (w >= 2 && r < 0.79) kind = 'shieldbearer';
          else if (w >= 2 && r < 0.89) kind = 'archer_enemy';
          else if (w >= 2 && r < 0.96) kind = 'climber';
        }
        mainForce.push({ kind, roleTag: kind === 'wolf_rider' ? 'flanker' : 'main' });
      }
      if (w >= 5 && !mainForce.some((x) => x.kind === 'war_shaman')) mainForce.push({ kind: 'war_shaman', roleTag: 'main' });
    }

    const queue = [].concat(vanguard, spearhead, mainForce);
    const breatherScale = isBreather ? 0.88 : 1.0;
    const scaleHp = (1 + (w - 1) * 0.18) * diff.enemyHpMult * breatherScale;
    const scaleDmg = (1 + (w - 1) * 0.12) * diff.enemyDmgMult * breatherScale;
    return { queue, profileName, isBreather, scaleHp, scaleDmg };
  }

  function spawnEnemyFromKind(session, kind, scaleHp, scaleDmg, customX = null, customY = null, roleTag = 'main') {
    const sil = S();
    const world = session.world;
    const sx = customX !== null ? sil.clamp(Math.round(customX), 12, world.width - 4) : (world.spawnX - 2);
    const sy = customY !== null ? Math.round(customY) : (world.surfaceY[sx] - 1);
    const id = session.nextEnemyId++;
    const def = sil.ENEMY_MAP.get(kind) || sil.ENEMY_CATALOG[0];
    const hp = Math.round(def.hp * scaleHp);
    const jitter = session.rng ? Number(session.rng.range(0.93, 1.07).toFixed(3)) : 1.0;

    return {
      id, kind: def.id, roleTag, x: sx, y: sy, vx: 0, vy: 0, falling: false, inWater: false,
      hp, maxHp: hp, dmg: Math.round(def.dmg * scaleDmg), armor: def.armor || 0,
      arrowResist: def.arrowResist || 0, armorPierce: Boolean(def.armorPierce),
      speed: Number((def.speed * jitter).toFixed(2)),
      range: def.range, structMult: def.structMult, reward: def.reward,
      isVehicle: Boolean(def.isVehicle), isCavalry: Boolean(def.isCavalry),
      isHealer: Boolean(def.isHealer), isBridgeBuilder: Boolean(def.isBridgeBuilder),
      troopsInside: def.carriesTroops || 0, buildProgress: 0,
      slowTimer: 0, slowMult: 1.0,
      stallTimer: 0, lastCheckX: sx,
      atkCooldown: 0, healCooldown: 2.0, fireAnim: 0, scaleHp, scaleDmg,
      path: [], pathNavVersion: 0, repathTimer: 0
    };
  }

  function startWaveNow(session, callbacks = {}) {
    const sil = S();
    const def = session.defense;
    if (def.phase !== 'prep') return { ok: false, reason: 'Fala jest już aktywna.' };

    const comp = buildWaveComposition(session);
    def.phase = 'active';
    def.prepRemainingSec = 0;
    def.waveProfileName = comp.profileName;
    def.isBreatherWave = comp.isBreather;
    def.waveElapsedSec = 0;
    def.waveStartThroneHp = def.throne.hp;
    def.waveAlliesLost = 0;
    def.waveRangedKills = 0;
    def.waveMeleeKills = 0;
    def.waveWallStallSec = 0;

    def.spawnQueue = comp.queue.map((item) => ({ kind: item.kind, roleTag: item.roleTag, scaleHp: comp.scaleHp, scaleDmg: comp.scaleDmg }));
    def.spawnTimer = 0;
    session.guide.steps.startedWave = true;

    const instantCount = Math.min(3, def.spawnQueue.length);
    for (let i = 0; i < instantCount; i++) {
      const item = def.spawnQueue.shift();
      const spawnCol = sil.clamp(session.world.spawnX - 2 - i, 12, session.world.width - 4);
      const sy = session.world.surfaceY[spawnCol];
      const spawnRow = session.world.getTile(spawnCol, sy) === sil.TILES.WATER ? sy : (sy - 1);
      const e = spawnEnemyFromKind(session, item.kind, item.scaleHp, item.scaleDmg, spawnCol, spawnRow, item.roleTag);
      def.enemies.push(e);
    }
    def.spawnTimer = 0.95;

    if (callbacks.onWaveStart) callbacks.onWaveStart(def.waveNumber, comp.profileName, comp.isBreather);
    return { ok: true, waveNumber: def.waveNumber, count: comp.queue.length, isBreather: comp.isBreather };
  }

  // =========================================================================
  // 9. PĘTLA WALKI, WIEŻ, PRZECHWYTYWANIA STRZAŁ TARCZĄ I AI WROGÓW
  // =========================================================================
  function tickEnemiesAndCombat(session, dt, callbacks) {
    const sil = S();
    const world = session.world;
    const def = session.defense;

    if (def.phase === 'prep') {
      def.combatIntensity = 0;
      def.prepRemainingSec -= dt;
      if (def.prepRemainingSec <= 0) startWaveNow(session, callbacks);
      return;
    }
    if (def.phase !== 'active') return;

    def.waveElapsedSec += dt;
    const hasHeavyThreat = def.enemies.some((e) => e && e.hp > 0 && (e.isVehicle || e.kind === 'boss' || e.kind === 'juggernaut'));
    const rawIntensity = sil.clamp((def.enemies.length / 14) + (hasHeavyThreat ? 0.35 : 0), 0.15, 1.0);
    def.combatIntensity = (def.combatIntensity || 0) + (rawIntensity - (def.combatIntensity || 0)) * Math.min(1, dt * 2.5);

    if (def.spawnQueue.length > 0) {
      def.spawnTimer -= dt;
      if (def.spawnTimer <= 0) {
        const next = def.spawnQueue.shift();
        def.enemies.push(spawnEnemyFromKind(session, next.kind, next.scaleHp, next.scaleDmg, null, null, next.roleTag));
        const nextIsMainAfterVanguard = next.roleTag === 'vanguard' && def.spawnQueue.length > 0 && def.spawnQueue[0].roleTag !== 'vanguard';
        def.spawnTimer = nextIsMainAfterVanguard ? 3.2 : (next.kind === 'ram' || next.kind === 'siege_tower' || next.kind === 'catapult' ? 1.5 : 0.72);
      }
    }

    // 1. Wieże łucznicze (tylko ukończone!)
    const aura = sil.getAuraMultiplier(session);
    world.structures.forEach((st) => {
      if (st.underConstruction) return;
      const bDef = sil.BLOCK_MAP.get(st.defId);
      if (!bDef || !bDef.isTower) return;
      st.fireCooldown = Math.max(0, (st.fireCooldown || 0) - dt);
      if (st.fireCooldown > 0) return;

      const lvl = st.level || 1;
      const effRange = bDef.range + (lvl - 1) * 1.5;
      const ox = st.x + st.w * 0.5;
      const oy = st.y - st.h + 0.6;
      const maxTargets = lvl >= 4 ? 2 : 1;

      const visibleTargets = [];
      for (let i = 0; i < def.enemies.length; i++) {
        const e = def.enemies[i];
        if (!e || e.hp <= 0) continue;
        const d = Math.hypot(e.x - ox, e.y - oy);
        if (d < effRange && sil.hasLineOfSight(world, st.x + 0.5, st.y - st.h, e.x, e.y)) {
          const sc = -d + (e.isHealer ? 12 : 0) + (e.isBridgeBuilder ? 11 : 0) + (e.kind === 'sapper' ? 8 : 0);
          visibleTargets.push({ e, sc });
        }
      }

      if (visibleTargets.length > 0) {
        visibleTargets.sort((a, b) => b.sc - a.sc);
        const hasArcherNearby = session.units.some((u) => u.hp > 0 && (u.role === 'archer' || u.role === 'crossbowman') && Math.hypot(u.x - st.x, u.y - (st.y - 2)) < 3.5);
        st.fireCooldown = (hasArcherNearby ? bDef.fireInterval * 0.72 : bDef.fireInterval) / aura.workMult;

        const shotCount = Math.min(maxTargets, visibleTargets.length);
        const isFireTower = lvl >= 5;
        for (let tIdx = 0; tIdx < shotCount; tIdx++) {
          const target = visibleTargets[tIdx].e;
          const sx = ox + (shotCount > 1 ? (tIdx === 0 ? -0.3 : 0.3) : 0);
          const dx = target.x + 0.5 - sx;
          const dy = target.y + 0.2 - oy;
          const dist = Math.max(0.2, Math.hypot(dx, dy));
          const spd = isFireTower ? 24 : 23;
          def.projectiles.push({
            x: sx, y: oy, vx: (dx / dist) * spd, vy: (dy / dist) * spd - 1.15,
            dmg: Math.round(bDef.damage * (1 + (lvl - 1) * 0.28) * aura.atkMult),
            color: isFireTower ? '#fb923c' : '#fbbf24',
            kind: isFireTower ? 'fire_arrow' : 'arrow',
            armorPierce: lvl >= 3,
            splashRadius: isFireTower ? 1.85 : 0,
            ownerUnit: null,
            life: 2.35
          });
        }
        if (callbacks.onShoot) callbacks.onShoot(isFireTower);
      }
    });

    // 2. Pociski gracza
    for (let i = def.projectiles.length - 1; i >= 0; i--) {
      const p = def.projectiles[i];
      p.life -= dt;
      p.vy += (p.kind === 'grenade' ? 9.5 : (p.kind === 'cannonball' ? 8.5 : 5.0)) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const gx = Math.floor(p.x);
      const gy = Math.floor(p.y);
      const hitGround = sil.isSolidTerrain(world.getTile(gx, gy));
      const hitStruct = sil.getActiveStructureAt(world, gx, gy);
      const hitBlockingWall = Boolean(
        (p.kind === 'arrow' || p.kind === 'fire_arrow') && hitStruct &&
        sil.BLOCK_MAP.get(hitStruct.defId) &&
        sil.BLOCK_MAP.get(hitStruct.defId).blocksSight &&
        !(sil.BLOCK_MAP.get(hitStruct.defId).isGate && hitStruct.isOpen) &&
        p.life < 2.25
      );

      let hitEnemy = null;
      for (let j = 0; j < def.enemies.length; j++) {
        const e = def.enemies[j];
        if (!e || e.hp <= 0) continue;
        const hitR = e.isVehicle || e.kind === 'boss' ? 1.45 : 0.95;
        if (Math.hypot(e.x + 0.5 - p.x, e.y + 0.3 - p.y) < hitR) { hitEnemy = e; break; }
      }

      if (p.life <= 0 || hitGround || hitBlockingWall || hitEnemy) {
        if ((p.kind === 'cannonball' || p.kind === 'grenade' || p.kind === 'fire_arrow') && (hitGround || hitEnemy || hitBlockingWall || p.life <= 0)) {
          const rad = p.splashRadius || 2.0;
          const vehBonus = p.kind === 'grenade' ? 1.6 : (p.kind === 'cannonball' ? 1.5 : 1.15);
          for (let j = 0; j < def.enemies.length; j++) {
            const e = def.enemies[j];
            if (!e || e.hp <= 0) continue;
            if (Math.hypot(e.x + 0.5 - p.x, e.y + 0.3 - p.y) <= rad) {
              const mult = (e.isVehicle || e.kind === 'boss') ? vehBonus : 1.0;
              const splashFalloff = (p.kind === 'fire_arrow' && e !== hitEnemy) ? 0.65 : 1.0;
              damageEnemy(session, e, Math.round(p.dmg * mult * splashFalloff), p.ownerUnit, callbacks, {
                isArrow: p.kind === 'fire_arrow',
                armorPierce: true,
                isCrit: Boolean(p.isCrit && e === hitEnemy)
              });
            }
          }
          if (p.kind === 'grenade') {
            world.structures.forEach((st) => {
              if (!st.underConstruction && st.defId === 'enemy_bridge' && Math.hypot(st.x + 0.5 - p.x, st.y - p.y) <= rad) {
                st.hp -= Math.round(p.dmg * 1.6);
                if (st.hp <= 0) {
                  sil.unregisterStructure(world, st.uid);
                  if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(st);
                }
              }
            });
          }
          if (p.kind === 'fire_arrow') {
            if (callbacks.onFireArrowImpact) callbacks.onFireArrowImpact(p.x, p.y);
            else if (callbacks.onBoulderImpact) callbacks.onBoulderImpact(p.x, p.y, true);
          } else if (callbacks.onCannonImpact) {
            callbacks.onCannonImpact(p.x, p.y);
          }
        } else if (hitEnemy) {
          damageEnemy(session, hitEnemy, p.dmg, p.ownerUnit, callbacks, {
            isArrow: true,
            armorPierce: p.armorPierce,
            isCrit: Boolean(p.isCrit)
          });
        }
        def.projectiles.splice(i, 1);
      }
    }

    // 3. Pociski wrogów (Z PRZECHWYTYWANIEM STRZAŁ PRZEZ TARCZOWNIKÓW W 1. LINII FORMACJI!)
    const eProjs = def.enemyProjectiles || (def.enemyProjectiles = []);
    for (let i = eProjs.length - 1; i >= 0; i--) {
      const p = eProjs[i];
      p.life -= dt;
      p.vy += (p.kind === 'boulder' ? 11.5 : (p.kind === 'firebomb' ? 9.5 : 5.2)) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const gx = Math.floor(p.x);
      const gy = Math.floor(p.y);
      const hitTerrain = sil.isSolidTerrain(world.getTile(gx, gy));
      const hitStruct = sil.getActiveStructureAt(world, gx, gy);
      const hitPlayerStruct = Boolean(hitStruct && sil.BLOCK_MAP.get(hitStruct.defId) && !sil.BLOCK_MAP.get(hitStruct.defId).autoOnly && !sil.BLOCK_MAP.get(hitStruct.defId).isEnemyStruct);
      let impacted = p.life <= 0 || hitTerrain || hitPlayerStruct;

      // Pierwszeństwo: Tarczownicy (Rycerze/Paladyni/Dowódca w 1. linii) przechwytują strzały lecące na tylną linię!
      if (!impacted && (p.kind === 'arrow' || p.kind === 'heavy_bolt')) {
        for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
          const u = session.units[uIdx];
          if (!u || u.hp <= 0) continue;
          const uDef = sil.UNIT_MAP.get(u.role);
          const isShield = Boolean((uDef && uDef.isShieldUnit) || u.formationRole === 'front');
          if (!isShield) continue;
          if (Math.abs(u.x + 0.5 - p.x) < 1.05 && Math.abs(u.y + 0.2 - p.y) < 1.25) {
            damageUnit(session, u, p.dmg, callbacks, {
              armorPierce: p.kind === 'heavy_bolt',
              shieldBlocked: true
            });
            impacted = true;
            break;
          }
        }
      }

      if (!impacted && (p.kind === 'arrow' || p.kind === 'heavy_bolt' || p.kind === 'firebomb')) {
        for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
          const u = session.units[uIdx];
          if (u && u.hp > 0 && Math.hypot(u.x + 0.5 - p.x, u.y + 0.3 - p.y) < 0.85) {
            if (p.kind !== 'firebomb') damageUnit(session, u, p.dmg, callbacks, { armorPierce: p.kind === 'heavy_bolt' });
            impacted = true;
            break;
          }
        }
      }

      if (impacted) {
        if (p.kind === 'boulder' || p.kind === 'firebomb') {
          const isFire = p.kind === 'firebomb';
          const rad = isFire ? 2.0 : 2.4;
          world.structures.forEach((st) => {
            if (st.underConstruction) return;
            const bDef = sil.BLOCK_MAP.get(st.defId);
            if (!bDef || bDef.autoOnly || bDef.isEnemyStruct) return;
            if (Math.hypot(st.x + st.w * 0.5 - p.x, st.y - p.y) <= rad) {
              const isFlammableWood = (
                st.defId === 'wall_wood' ||
                (st.defId === 'bridge_wood' && (st.level || 1) < 3) ||
                st.defId === 'stairs_wood' ||
                st.defId === 'house_cottage' ||
                st.defId === 'sawmill'
              );
              const woodBonus = isFire && isFlammableWood ? 1.8 : 1.0;
              st.hp -= Math.round(p.dmg * (isFire ? 1.2 * woodBonus : 1.45));
              if (callbacks.onStructHit) callbacks.onStructHit(st, p.dmg, !isFire);
              if (st.hp <= 0) {
                sil.unregisterStructure(world, st.uid);
                if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(st);
              }
            }
          });
          session.units.forEach((u) => {
            if (u && u.hp > 0 && Math.hypot(u.x + 0.5 - p.x, u.y + 0.5 - p.y) <= rad) {
              damageUnit(session, u, Math.round(p.dmg * (isFire ? 0.85 : 0.55)), callbacks);
            }
          });
          if (Math.abs(p.x - world.kingX) < 3.6) {
            def.throne.hp = Math.max(0, def.throne.hp - Math.round(p.dmg * 0.6));
            if (callbacks.onThroneHit) callbacks.onThroneHit(Math.round(p.dmg * 0.6));
          }
          if (callbacks.onBoulderImpact) callbacks.onBoulderImpact(p.x, p.y, isFire);
        } else if (hitPlayerStruct) {
          hitStruct.hp -= Math.round(p.dmg * 0.5);
          if (hitStruct.hp <= 0) {
            sil.unregisterStructure(world, hitStruct.uid);
            if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(hitStruct);
          }
        }
        eProjs.splice(i, 1);
      }
    }

    // 4. Liderzy formacji wrogów i rzeki
    let leadSiegeEngine = null;
    let activeBuilder = null;
    for (let i = 0; i < def.enemies.length; i++) {
      const en = def.enemies[i];
      if (!en || en.hp <= 0) continue;
      if ((en.kind === 'ram' || en.kind === 'siege_tower') && (!leadSiegeEngine || en.x < leadSiegeEngine.x)) leadSiegeEngine = en;
      if (en.isBridgeBuilder && (!activeBuilder || en.x < activeBuilder.x)) activeBuilder = en;
    }

    const frontWallX = findFrontmostPlayerWallX(world);
    const unbridgedSpots = findUnbridgedWaterSpots(world);
    const throneTargetX = world.kingX + 3;

    // 5. Pętla AI wrogów (Z NAPRAWIONYM WYKRYWANIEM MURÓW I DETEKTOREM ZATORU!)
    for (let i = def.enemies.length - 1; i >= 0; i--) {
      const e = def.enemies[i];
      if (!e || e.hp <= 0) {
        if (session.selectedEnemyId === (e && e.id)) session.selectedEnemyId = null;
        def.enemies.splice(i, 1);
        continue;
      }

      if (sil.stepEntityGravity(e, world, dt, 'enemy')) continue;

      e.atkCooldown = Math.max(0, e.atkCooldown - dt);
      e.repathTimer = Math.max(0, e.repathTimer - dt);
      e.fireAnim = Math.max(0, (e.fireAnim || 0) - dt * 1.4);
      if ((e.slowTimer || 0) > 0) {
        e.slowTimer = Math.max(0, e.slowTimer - dt);
        if (e.slowTimer <= 0) e.slowMult = 1.0;
      }

      if (e.isHealer) {
        e.healCooldown = Math.max(0, (e.healCooldown || 0) - dt);
        if (e.healCooldown <= 0) {
          e.healCooldown = 4.2;
          let healedCount = 0;
          for (let k = 0; k < def.enemies.length; k++) {
            const o = def.enemies[k];
            if (o && o.hp > 0 && o.hp < o.maxHp && Math.hypot(o.x - e.x, o.y - e.y) <= 7.5) {
              o.hp = Math.min(o.maxHp, o.hp + 38);
              healedCount++;
            }
          }
          if (healedCount > 0 && callbacks.onShamanHeal) callbacks.onShamanHeal(e.x, e.y);
        }
      }

      const stUnder = sil.getActiveStructureAt(world, Math.round(e.x), Math.round(e.y));
      if (stUnder) {
        const bDef = sil.BLOCK_MAP.get(stUnder.defId);
        if (bDef && bDef.isSpikes) {
          const sLvl = stUnder.level || 1;
          const spikeDps = bDef.dps * (1 + (sLvl - 1) * 0.35);
          e.hp -= spikeDps * (e.isCavalry ? 1.8 : 1.0) * dt;
          if (sLvl >= 4) {
            e.slowTimer = 3.0;
            e.slowMult = sLvl >= 5 ? 0.50 : 0.55;
          }
          stUnder.hp -= (4 / (1 + (sLvl - 1) * 0.2)) * dt;
          if (stUnder.hp <= 0) sil.unregisterStructure(world, stUnder.uid);
          if (e.hp <= 0) { damageEnemy(session, e, 1, null, callbacks); continue; }
        } else if (bDef && bDef.isMine) {
          sil.unregisterStructure(world, stUnder.uid);
          for (let k = 0; k < def.enemies.length; k++) {
            const other = def.enemies[k];
            if (other && other.hp > 0 && Math.hypot(other.x - stUnder.x, other.y - stUnder.y) <= bDef.blastRadius) {
              damageEnemy(session, other, bDef.blastDamage, null, callbacks, { armorPierce: true });
            }
          }
          if (callbacks.onExplosion) callbacks.onExplosion(stUnder.x, stUnder.y);
          if (e.hp <= 0) continue;
        }
      }

      // Budowniczy Wroga mostuje rzekę
      if (e.isBridgeBuilder && unbridgedSpots.length > 0) {
        let targetSpot = null;
        let bestD = Infinity;
        for (let s = 0; s < unbridgedSpots.length; s++) {
          const sp = unbridgedSpots[s];
          if (sp.x <= e.x + 2) {
            const d = Math.abs(e.x - (sp.x + 1));
            if (d < bestD) { bestD = d; targetSpot = sp; }
          }
        }
        if (targetSpot) {
          const standX = targetSpot.x + 1;
          const standY = targetSpot.y - 1;
          if (Math.hypot(e.x - standX, e.y - standY) <= 1.65) {
            e.vx = 0;
            e.stallTimer = 0;
            e.fireAnim = 1.0;
            e.buildProgress = (e.buildProgress || 0) + dt / 2.4;
            if (e.buildProgress >= 1.0) {
              e.buildProgress = 0;
              sil.placeEnemyBridgeAt(world, targetSpot.x, targetSpot.y);
              if (callbacks.onEnemyBridgeBuilt) callbacks.onEnemyBridgeBuilt(targetSpot.x, targetSpot.y);
            }
            continue;
          } else {
            e.buildProgress = 0;
            if (e.path.length === 0 || e.pathNavVersion !== world.navVersion || (e.repathTimer <= 0 && e.path.length <= 3)) {
              sil.setEntityTarget(e, world, standX, standY, 'enemy', { repathInterval: 0.9 });
            }
            sil.moveEntityAlongPath(e, world, dt, e.speed * (e.slowMult || 1.0), 'enemy');
            continue;
          }
        }
      } else if (e.isBridgeBuilder) {
        e.buildProgress = 0;
      }

      if (e.kind === 'catapult') {
        let catTarget = null;
        let bestDist = e.range;
        world.structures.forEach((st) => {
          if (st.underConstruction) return;
          const bDef = sil.BLOCK_MAP.get(st.defId);
          if (!bDef || bDef.autoOnly || bDef.isEnemyStruct) return;
          const d = Math.hypot(st.x - e.x, st.y - e.y);
          if (d <= bestDist && st.x < e.x - 4) { bestDist = d; catTarget = { x: st.x + st.w * 0.5, y: st.y - st.h * 0.5 }; }
        });
        if (!catTarget && Math.abs(e.x - world.kingX) <= e.range) catTarget = { x: world.kingX + 1, y: world.kingGroundY - 2 };
        if (catTarget) {
          e.vx = 0;
          e.stallTimer = 0;
          if (e.atkCooldown <= 0) {
            e.atkCooldown = 3.8;
            e.fireAnim = 1.0;
            const flightT = sil.clamp(Math.abs(e.x - catTarget.x) / 11.5, 0.85, 1.7);
            const ox = e.x + 0.3;
            const oy = e.y - 0.8;
            eProjs.push({
              x: ox, y: oy, vx: (catTarget.x - ox) / flightT,
              vy: (catTarget.y - oy - 0.5 * 11.5 * flightT * flightT) / flightT,
              dmg: e.dmg, kind: 'boulder', life: flightT + 0.5
            });
            if (callbacks.onShoot) callbacks.onShoot(true);
          }
          continue;
        }
      }

      if (e.kind === 'pyromancer') {
        let fireTgt = null;
        let bestD = e.range;
        world.structures.forEach((st) => {
          if (st.underConstruction) return;
          const bDef = sil.BLOCK_MAP.get(st.defId);
          if (!bDef || bDef.autoOnly || bDef.isEnemyStruct) return;
          const d = Math.hypot(st.x - e.x, st.y - e.y);
          if (d < bestD && st.x < e.x - 1.5 && sil.hasLineOfSight(world, e.x, e.y, st.x, st.y - 0.8, { startYOffset: -0.35 })) {
            bestD = d; fireTgt = { x: st.x + st.w * 0.5, y: st.y - 0.5 };
          }
        });
        if (!fireTgt) {
          for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
            const u = session.units[uIdx];
            if (!u || u.hp <= 0) continue;
            const d = Math.hypot(u.x - e.x, u.y - e.y);
            if (d < bestD && sil.hasLineOfSight(world, e.x, e.y, u.x, u.y, { startYOffset: -0.35 })) {
              bestD = d; fireTgt = { x: u.x + 0.5, y: u.y };
            }
          }
        }
        if (fireTgt) {
          e.vx = 0;
          e.stallTimer = 0;
          if (e.atkCooldown <= 0) {
            e.atkCooldown = 2.3;
            const flightT = sil.clamp(bestD / 11.0, 0.5, 1.2);
            const ox = e.x + 0.2;
            const oy = e.y - 0.4;
            eProjs.push({
              x: ox, y: oy, vx: (fireTgt.x - ox) / flightT,
              vy: (fireTgt.y - oy - 0.5 * 9.5 * flightT * flightT) / flightT,
              dmg: e.dmg, kind: 'firebomb', life: flightT + 0.4
            });
            if (callbacks.onShoot) callbacks.onShoot(false);
          }
          continue;
        }
      }

      if (e.kind === 'archer_enemy' || e.kind === 'heavy_crossbow') {
        let bestU = null;
        let bestUD = e.range;
        for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
          const u = session.units[uIdx];
          if (!u || u.hp <= 0) continue;
          const d = Math.hypot(u.x - e.x, u.y - e.y);
          if (d < bestUD && sil.hasLineOfSight(world, e.x, e.y, u.x, u.y)) { bestUD = d; bestU = u; }
        }
        if (bestU) {
          e.vx = 0;
          e.stallTimer = 0;
          if (e.atkCooldown <= 0) {
            e.atkCooldown = e.kind === 'heavy_crossbow' ? 1.75 : 1.45;
            const ox = e.x + 0.4;
            const oy = e.y + 0.1;
            const dx = bestU.x + 0.5 - ox;
            const dy = bestU.y + 0.1 - oy;
            const dist = Math.max(0.3, Math.hypot(dx, dy));
            const spd = e.kind === 'heavy_crossbow' ? 22 : 19;
            eProjs.push({
              x: ox, y: oy, vx: (dx / dist) * spd, vy: (dy / dist) * spd - 1.05,
              dmg: e.dmg, kind: e.kind === 'heavy_crossbow' ? 'heavy_bolt' : 'arrow', life: 2.0
            });
            if (callbacks.onShoot) callbacks.onShoot(false);
          }
          continue;
        }
      }

      if (e.isHealer) {
        let frontAllyX = Infinity;
        for (let k = 0; k < def.enemies.length; k++) {
          const o = def.enemies[k];
          if (o && o !== e && o.hp > 0 && !o.isHealer && o.x < frontAllyX) frontAllyX = o.x;
        }
        if (frontAllyX < Infinity && e.x <= frontAllyX + 4.5 && e.x > world.kingX + 8) {
          e.vx = 0;
          e.stallTimer = 0;
          continue;
        }
      }

      if (e.x <= world.kingX + 3.5) {
        e.vx = 0;
        e.stallTimer = 0;
        if (e.atkCooldown <= 0) {
          e.atkCooldown = e.isVehicle ? 1.5 : 1.0;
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

      let meleeTarget = null;
      for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
        const u = session.units[uIdx];
        if (!u || u.hp <= 0) continue;
        if (Math.hypot(u.x - e.x, u.y - e.y) <= 1.55) { meleeTarget = u; break; }
      }
      if (meleeTarget && !e.isVehicle) {
        e.vx = 0;
        e.stallTimer = 0;
        if (e.atkCooldown <= 0) {
          e.atkCooldown = e.kind === 'juggernaut' ? 1.25 : 1.0;
          damageUnit(session, meleeTarget, e.dmg, callbacks);
        }
        continue;
      }

      // Szerokie wykrywanie blokującego muru/bramy + awaryjne przełamanie przy zatorze (stallTimer >= 1.6s)
      let wallHit = findBlockingStructureInFrontOfEnemy(world, e.x, e.y, e.isVehicle ? 2.1 : 1.65);
      if (!wallHit && (e.stallTimer || 0) >= 1.6) {
        wallHit = findNearestBlockingWallForStuckEnemy(world, e.x, e.y);
      }

      const climberCanPass = e.kind === 'climber' && e.path && e.path.length > 0 && e.path[0].y < Math.round(e.y) && (e.stallTimer || 0) < 2.2;

      if (wallHit && !climberCanPass) {
        e.vx = 0;
        e.path = [];
        e.stallTimer = 0;
        def.waveWallStallSec += dt;
        if (e.kind === 'siege_tower' && e.troopsInside > 0) deploySiegeTowerTroops(session, e, callbacks);
        if (e.atkCooldown <= 0) {
          e.atkCooldown = e.isVehicle ? 1.35 : 0.92;
          const wLvl = wallHit.st.level || 1;
          const effWallArmor = (wallHit.def.armor || 0) + (wLvl - 1) * 2;
          const rawDmg = Math.max(5, Math.round(e.dmg * e.structMult - effWallArmor));
          wallHit.st.hp -= rawDmg;
          if (callbacks.onStructHit) callbacks.onStructHit(wallHit.st, rawDmg, e.isVehicle);

          if (wLvl >= 3 && (wallHit.st.defId === 'wall_wood' || wallHit.st.defId === 'wall_stone' || wallHit.st.defId === 'gate_wood')) {
            let thorns = 8;
            if (wallHit.st.defId === 'wall_stone') thorns = wLvl >= 5 ? 18 : 10;
            else if (wallHit.st.defId === 'gate_wood') thorns = wLvl >= 5 ? 15 : 8;
            else thorns = wLvl >= 5 ? 14 : 8;
            if (e.isVehicle) thorns = Math.round(thorns * 0.5);
            damageEnemy(session, e, thorns, null, callbacks, { armorPierce: true });
          }

          if (wallHit.st.hp <= 0) {
            sil.unregisterStructure(world, wallHit.st.uid);
            if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(wallHit.st);
          }
          if (e.hp <= 0) continue;
        }
        continue;
      }

      let effSpeed = e.speed * (e.slowMult || 1.0);
      if (e.roleTag === 'main' && !e.isVehicle && e.kind !== 'climber' && leadSiegeEngine && e.x > frontWallX + 7) {
        if (e.x < leadSiegeEngine.x - 1.2 && leadSiegeEngine.x - e.x < 16) effSpeed = Math.min(effSpeed, leadSiegeEngine.speed * 0.35);
        else if (e.x < leadSiegeEngine.x + 1.8 && e.x >= leadSiegeEngine.x - 1.2) effSpeed = Math.min(effSpeed, leadSiegeEngine.speed * 0.96);
      }
      if (e.roleTag === 'vanguard' && !e.isBridgeBuilder && activeBuilder && unbridgedSpots.length > 0) {
        if (e.x < activeBuilder.x - 2.8) { e.vx = 0; e.stallTimer = 0; continue; }
      }

      if (e.path.length === 0 || e.pathNavVersion !== world.navVersion || (e.repathTimer <= 0 && e.path.length <= 4)) {
        const stepGoalX = Math.max(throneTargetX, Math.round(e.x - 26));
        const sy = world.surfaceY[stepGoalX];
        const isUnbridgedWater = world.getTile(stepGoalX, sy) === sil.TILES.WATER && !sil.getActiveStructureAt(world, stepGoalX, sy);
        const stepGoalY = isUnbridgedWater ? sy : (sy - 1);
        const ok = sil.setEntityTarget(e, world, stepGoalX, stepGoalY, 'enemy', {
          repathInterval: 0.95,
          canClimbWalls: e.kind === 'climber',
          maxNodes: 850
        });
        if (!ok) {
          sil.setEntityTarget(e, world, throneTargetX, world.kingGroundY - 1, 'enemy', {
            repathInterval: 1.0,
            canClimbWalls: e.kind === 'climber',
            maxNodes: 1050
          });
        }
      }

      if (e.path.length > 0) {
        sil.moveEntityAlongPath(e, world, dt, effSpeed, 'enemy');
      } else {
        e.vx = 0;
      }

      // Śledzenie postępu marszu (wykrywa każdy nietypowy zator i natychmiast go odblokowuje!)
      if (Math.abs(e.x - (e.lastCheckX !== undefined ? e.lastCheckX : e.x)) < 0.08) {
        e.stallTimer = (e.stallTimer || 0) + dt;
        if (e.stallTimer >= 2.8) {
          // Awaryjny krok w lewo na przejezdny teren, jeśli żaden mur nie stoi w pobliżu
          const nextCol = sil.clamp(Math.round(e.x) - 1, throneTargetX, world.width - 3);
          const gy = Math.round(e.y);
          if (sil.isStandable(world, nextCol, gy, 'enemy')) {
            e.path = [{ x: nextCol, y: gy }];
            e.stallTimer = 0.8;
          } else if (sil.isStandable(world, nextCol, gy - 1, 'enemy') && !sil.isCellBlockedFor(world, Math.round(e.x), gy - 1, 'enemy')) {
            e.path = [{ x: nextCol, y: gy - 1 }];
            e.stallTimer = 0.8;
          } else {
            const dropY = sil.findGroundBelow(world, nextCol, gy + 1, 'enemy', 4);
            if (dropY !== null) {
              e.path = [{ x: nextCol, y: dropY }];
              e.stallTimer = 0.8;
            }
          }
        }
      } else {
        e.stallTimer = 0;
        e.lastCheckX = e.x;
      }
    }

    // Rozsuń wrogów, żeby nie zbijali się w jeden punkt
    resolveEntitySpacing(def.enemies, world, dt, 'enemy');

    // 6. Zwycięstwo w fali + odblokowanie nowych klas ORAZ skórek postaci
    if (def.spawnQueue.length === 0 && def.enemies.length === 0) {
      updateEnemyAdaptationAfterWave(session);
      const clearedNum = def.waveNumber;
      const bonusGold = (def.isBreatherWave ? 75 : 55) + clearedNum * 28;
      session.resources.gold += bonusGold;
      session.economy.progress.wavesCleared += 1;
      session.economy.progress.totalCrownsEarned += bonusGold;
      session.guide.steps.wonWave = true;

      def.phase = 'prep';
      def.waveNumber += 1;
      def.prepRemainingSec = def.basePrepSec;
      def.delaysUsed = 0;
      def.isBreatherWave = false;
      def.combatIntensity = 0;
      def.enemyProjectiles = [];

      const newlyUnlocked = sil.UNITS.filter((u) => u.unlockWave === def.waveNumber).map((u) => u.name);
      const newlyUnlockedSkins = sil.getAvailableSkins().filter((s) => s.unlockWave === def.waveNumber).map((s) => s.name);
      if (callbacks.onWaveWon) callbacks.onWaveWon(clearedNum, bonusGold, def.aiMemory.lastAdaptationNote, newlyUnlocked, newlyUnlockedSkins);
    }
  }

  window.KoloniaAI = Object.freeze({
    findUnbridgedWaterSpots,
    planAutonomousMinerDig,
    buildUnitTaskQueue,
    startWaveNow,
    tickUnits,
    tickEnemiesAndCombat
  });
})();
