/* ==========================================================================
   MECEPY GRY — Średniowieczna Kolonia Króla: Zaawansowany Silnik AI i Walki
   Plik: gra-kolonia-ai.js (v10.3 — Pełna przebudowa AI wszystkich postaci:
   [1/4] Nawigacja, cache nieosiągalności i ciągłe, wieloszybowe kopanie
         Górników bez efektu jo-jo i bez zapychania kolejki
   [2/4] Pełny Autopilot Królestwa (budowa, ulepszenia, rekrutacja pod falę,
         Zdolności Króla Q/E/F i rezerwa bojowa) + mądrzy Robotnicy i Rolnicy
   [3/4] Taktyczne AI Armii (weryfikacja schodów, omijanie kopuł, przechwytywanie
         podkopów przez Strażnika Tuneli, awaryjne wspięcie na własny mur)
   [4/4] Reżyser Fal, AI 47 Wrogów, Midpoint Check, Burn/Poison i Epilog Fali 30)
   Wymaga: window.KoloniaSilnik (gra-kolonia-silnik.js v10.2)
   Eksport globalny: window.KoloniaAI
   ========================================================================== */
(function () {
  'use strict';

  function S() { return window.KoloniaSilnik; }

  // =========================================================================
  // 1. ANALIZA TERENU, CACHE ŚCIEŻEK, PRZESZKÓD I ANTY-ŚCISK JEDNOSTEK
  // =========================================================================
  function getUnreachableCache(session) {
    const navVer = session && session.world ? session.world.navVersion : 0;
    if (!session._aiUnreach || session._aiUnreach.navVer !== navVer) {
      session._aiUnreach = { navVer, spots: new Set(), sites: new Set() };
    }
    return session._aiUnreach;
  }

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
      if (!hasBridgeAt && !hasBridgeAbove) spots.push({ x, y: sy, isWater: true, depth: 2 });
    }
    return spots;
  }

  function findBridgeableObstacles(world) {
    const sil = S();
    const water = findUnbridgedWaterSpots(world);
    const gaps = typeof sil.findUnbridgedSurfaceGaps === 'function'
      ? sil.findUnbridgedSurfaceGaps(world, 2)
      : [];

    const seen = new Set(water.map((w) => `${w.x},${w.y}`));
    const merged = water.slice();
    for (let i = 0; i < gaps.length; i++) {
      const g = gaps[i];
      if (g.x < world.kingX + 10 || g.x > world.spawnX - 3) continue;
      const key = `${g.x},${g.y}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(g);
      }
    }
    merged.sort((a, b) => b.x - a.x);
    return merged;
  }

  function findFrontmostPlayerWallX(world) {
    const sil = S();
    let maxX = world.kingX + 16;
    world.structures.forEach((st) => {
      if (st.underConstruction || st.isEpilogueSite) return;
      const def = sil.BLOCK_MAP.get(st.defId);
      if (def && !def.isEnemyStruct && !def.autoOnly) {
        if (
          st.defId === 'wall_stone' || st.defId === 'wall_wood' ||
          st.defId === 'gate_wood' || st.defId === 'tower_archer' ||
          st.defId === 'tower_ballista'
        ) {
          if (st.x > maxX) maxX = st.x;
        }
      }
    });
    return maxX;
  }

  function distToStructureRect(st, x, y) {
    const sil = S();
    const rx = sil.clamp(x, st.x, st.x + st.w - 1);
    const ry = sil.clamp(y, st.y - st.h + 1, st.y);
    return Math.hypot(x - rx, y - ry);
  }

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
        const dToSite = distToStructureRect(st, gx, gy);
        if (dToSite > 2.55) continue;
        const usedPen = (usedCols && usedCols.has(`${gx},${gy}`)) ? 1.8 : 0;
        const dToUnit = Math.hypot(gx - unit.x, gy - unit.y);
        candidates.push({ x: gx, y: gy, score: dToSite * 1.4 + dToUnit * 0.65 + usedPen });
      }
    }

    if (candidates.length === 0) {
      const fx = sil.clamp(st.x - 1, 3, world.width - 4);
      const fy = world.surfaceY[fx] - 1;
      return sil.isStandable(world, fx, fy, 'ally') ? { x: fx, y: fy } : null;
    }
    candidates.sort((a, b) => a.score - b.score);
    return candidates[0];
  }

  function findStandableEdgeForCrater(world, crater, unit) {
    const sil = S();
    const candidates = [];
    for (let dx = -3; dx <= 3; dx++) {
      if (dx === 0) continue;
      const cx = sil.clamp(crater.x + dx, 3, world.width - 4);
      for (let dy = -2; dy <= 2; dy++) {
        const cy = sil.clamp(crater.y + dy, 2, world.height - 3);
        if (!sil.isStandable(world, cx, cy, 'ally')) continue;
        if (world.getTile(cx, cy) === sil.TILES.WATER) continue;
        const dCrater = Math.hypot(cx - crater.x, cy - (crater.y - 1));
        if (dCrater > 3.2) continue;
        const dUnit = Math.hypot(cx - unit.x, cy - unit.y);
        candidates.push({ x: cx, y: cy, score: dCrater * 2.2 + dUnit * 0.45 });
      }
    }
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.score - b.score);
    return candidates[0];
  }

  function resolveEntitySpacing(list, world, dt, faction) {
    const sil = S();
    const n = list.length;
    if (n < 2) return;

    for (let i = 0; i < n; i++) {
      const a = list[i];
      if (!a || a.hp <= 0 || a.falling || a.jumpArc || a.isVehicle || a.isFlying) continue;
      if (a.burrowState && a.burrowState !== 'surface' && a.burrowState !== 'emerged') continue;
      const agy = Math.round(a.y);
      if (sil.hasClimbableAt(world, Math.round(a.x), agy)) continue;

      for (let j = i + 1; j < n; j++) {
        const b = list[j];
        if (!b || b.hp <= 0 || b.falling || b.jumpArc || b.isVehicle || b.isFlying) continue;
        if (b.burrowState && b.burrowState !== 'surface' && b.burrowState !== 'emerged') continue;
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

        if (a.orderMode !== 'hold' && sil.isStandable(world, aCol, agy, faction)) a.x = nextAx;
        if (b.orderMode !== 'hold' && sil.isStandable(world, bCol, Math.round(b.y), faction)) b.x = nextBx;
      }
    }
  }

  // =========================================================================
  // 2. PRZEBUDOWANY SILNIK KOPALNI GÓRNIKÓW (CIĄGŁA PRACA BEZ ZACINANIA)
  // =========================================================================
  function isSafeTileToAutoDig(world, x, y, allowNearSpawn = false) {
    const sil = S();
    const maxX = allowNearSpawn ? world.width - 3 : world.spawnX - 10;
    if (x < 13 || x > maxX) return false;
    if (y < world.surfaceY[x] || y >= world.height - 3) return false;
    const tid = world.getTile(x, y);
    if (!sil.isSolidTerrain(tid) || tid === sil.TILES.BEDROCK) return false;

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (world.getTile(x + dx, y + dy) === sil.TILES.WATER) return false;
      }
    }

    // Nie podkopuj fundamentów stojących budowli (poza drabinami i auto-pochodniami)
    const stAbove = sil.getStructureAt(world, x, y - 1);
    if (stAbove && stAbove.defId !== 'mine_shaft' && !stAbove.autoPlaced) return false;

    return true;
  }

  function getAdjacentStandableCandidates(world, gx, gy, faction, preferTop = false) {
    const sil = S();
    const raw = preferTop
      ? [
          { x: gx,     y: gy - 1, pref: 0.00 },
          { x: gx - 1, y: gy,     pref: 0.25 },
          { x: gx + 1, y: gy,     pref: 0.25 },
          { x: gx - 1, y: gy - 1, pref: 0.70 },
          { x: gx + 1, y: gy - 1, pref: 0.70 },
          { x: gx,     y: gy + 1, pref: 1.00 }
        ]
      : [
          { x: gx - 1, y: gy,     pref: 0.00 },
          { x: gx + 1, y: gy,     pref: 0.00 },
          { x: gx,     y: gy - 1, pref: 0.45 },
          { x: gx - 1, y: gy - 1, pref: 0.75 },
          { x: gx + 1, y: gy - 1, pref: 0.75 },
          { x: gx,     y: gy + 1, pref: 0.90 }
        ];
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      if (sil.isStandable(world, raw[i].x, raw[i].y, faction)) out.push(raw[i]);
    }
    return out;
  }

  function tileMiningScore(tid) {
    const T = S().TILES;
    if (tid === T.ORE_CRYSTAL) return 340;
    if (tid === T.ORE_GOLD)    return 250;
    if (tid === T.ORE_IRON)    return 165;
    if (tid === T.ORE_COPPER)  return 130;
    if (tid === T.ORE_COAL)    return 95;
    if (tid === T.GRANITE)     return 44;
    if (tid === T.CLAY || tid === T.MOSSY_STONE) return 36;
    if (tid === T.STONE)       return 30;
    if (tid === T.GRAVEL)      return 24;
    return 14;
  }

  function isValuableOre(tid) {
    const T = S().TILES;
    return (
      tid === T.ORE_CRYSTAL ||
      tid === T.ORE_GOLD ||
      tid === T.ORE_IRON ||
      tid === T.ORE_COPPER ||
      tid === T.ORE_COAL
    );
  }

  /**
   * Szuka najbliższej, REALNIE OSIĄGALNEJ kolumny pod nowy szyb kopalniany.
   * Pierwszeństwo ma zawsze bezpieczne wnętrze kolonii (przed murem frontowym),
   * ze sprawdzeniem ścieżki A* od żywego Górnika — nigdy nie wysyła go na ślepo
   * na drugi koniec mapy.
   */
  function findReachableSurfaceShaftColumn(session, existingShaftXs, refMiner) {
    const sil = S();
    const world = session.world;
    const frontWallX = findFrontmostPlayerWallX(world);

    const searchPass = (minX, maxX, minSpacing) => {
      const list = [];
      for (let cand = minX; cand <= maxX; cand++) {
        const sy = world.surfaceY[cand];
        if (world.getTile(cand, sy) === sil.TILES.WATER) continue;
        if (!isSafeTileToAutoDig(world, cand, sy)) continue;
        if (!sil.isStandable(world, cand, sy - 1, 'ally')) continue;

        const stAbove = sil.getStructureAt(world, cand, sy - 1);
        if (stAbove && !stAbove.autoPlaced) continue;

        let tooClose = false;
        for (let i = 0; i < existingShaftXs.length; i++) {
          if (Math.abs(cand - existingShaftXs[i]) < minSpacing) { tooClose = true; break; }
        }
        if (tooClose) continue;

        // Sprawdź czy w tej kolumnie można kopać min. 5 pól w dół bez wody
        let waterBlock = false;
        let orePotential = 0;
        for (let d = 0; d <= 16; d++) {
          const cy = sy + d;
          if (cy >= world.height - 3) break;
          const t = world.getTile(cand, cy);
          if (t === sil.TILES.WATER) { waterBlock = true; break; }
          if (isValuableOre(t)) orePotential += tileMiningScore(t) * 0.25;
        }
        if (waterBlock) continue;

        const distFromMiner = refMiner ? Math.abs(cand - refMiner.x) : Math.abs(cand - 22);
        const insideBonus = cand < frontWallX ? 300 : 0;
        list.push({ x: cand, y: sy, score: insideBonus + orePotential - distFromMiner * 9.5 });
      }

      if (list.length === 0) return null;
      list.sort((a, b) => b.score - a.score);

      const testCount = Math.min(8, list.length);
      for (let i = 0; i < testCount; i++) {
        const c = list[i];
        if (!refMiner) return c;
        if (Math.hypot(refMiner.x - c.x, refMiner.y - (c.y - 1)) <= 1.2) return c;
        const p = sil.findPlatformPath(world, refMiner.x, refMiner.y, c.x, c.y - 1, {
          faction: 'ally', allowPartial: false, maxNodes: 2000
        });
        if (p && p.length > 0) return c;
      }
      return null;
    };

    const safeMin = 14;
    const safeMax = sil.clamp(frontWallX - 2, 16, world.spawnX - 12);

    // 1. Wnętrze kolonii z odstępem 7 pól
    let pick = searchPass(safeMin, safeMax, 7);
    if (pick) return pick;
    // 2. Wnętrze kolonii z mniejszym odstępem 4 pól (ciasna zabudowa)
    pick = searchPass(safeMin, safeMax, 4);
    if (pick) return pick;
    // 3. Przedpole (tylko jeśli w środku nie ma już wolnych kolumn i ścieżka działa)
    const outerMax = Math.min(world.spawnX - 12, frontWallX + 36);
    if (outerMax > safeMax + 2) {
      pick = searchPass(safeMax + 1, outerMax, 10);
      if (pick) return pick;
    }
    return null;
  }

  /**
   * Planuje WYŁĄCZNIE bezpośrednio dostępne (graniczące z powietrzem i podłożem)
   * zlecenia kopania — zero zakopanych "duchów" blokujących kolejkę!
   */
  function planAutonomousMinerDig(session) {
    const sil = S();
    const world = session.world;
    const now = session.economy.progress.playTimeSec;

    // 1. Usuń zakończone, uszkodzone lub zawieszone stare zlecenia auto
    world.digOrders.forEach((ord, key) => {
      const tid = world.getTile(ord.x, ord.y);
      if (!sil.isSolidTerrain(tid) || tid === sil.TILES.BEDROCK) {
        world.digOrders.delete(key);
        return;
      }
      if (ord.auto) {
        if ((ord.failCount || 0) >= 2) {
          world.digOrders.delete(key);
          return;
        }
        const staleAge = now - (ord.createdAt || 0);
        if (ord.progress <= 0 && !ord.assignedUnitId && staleAge >= 14) {
          world.digOrders.delete(key);
          return;
        }
      }
    });

    const autoMiners = session.units.filter((u) => u && u.hp > 0 && u.role === 'miner' && u.orderMode === 'auto');
    if (autoMiners.length === 0) return 0;

    let activeAutoCount = 0;
    world.digOrders.forEach((o) => {
      if (o.auto && (o.skipUntil || 0) <= now) activeAutoCount++;
    });

    const desiredAutoOrders = Math.max(4, autoMiners.length * 3);
    if (activeAutoCount >= desiredAutoOrders) return 0;

    // 2. Zbierz istniejące szyby (kolumny z drabinami) oraz otwarte wejścia szybów
    const shaftMap = new Map(); // x -> { topY, deepestY }
    world.structures.forEach((st) => {
      if (st.defId === 'mine_shaft' && st.x < world.spawnX - 8) {
        const cur = shaftMap.get(st.x);
        if (!cur) shaftMap.set(st.x, { topY: st.y, deepestY: st.y });
        else {
          if (st.y < cur.topY) cur.topY = st.y;
          if (st.y > cur.deepestY) cur.deepestY = st.y;
        }
      }
    });

    let added = 0;
    const addFrontierAuto = (x, y, isShaft = false) => {
      const k = `${x},${y}`;
      if (world.digOrders.has(k)) return false;
      if (!isSafeTileToAutoDig(world, x, y)) return false;
      const stands = getAdjacentStandableCandidates(world, x, y, 'ally', isShaft);
      if (stands.length === 0) return false;
      world.digOrders.set(k, {
        x, y, progress: 0, auto: true, isShaftDig: isShaft,
        skipUntil: 0, failCount: 0, createdAt: now, unreachableSec: 0
      });
      added++;
      activeAutoCount++;
      return true;
    };

    const existingShaftXs = Array.from(shaftMap.keys());

    // 3. Brak jakiegokolwiek szybu -> wykop pierwszy osiągalny klocek wejścia w kolonii!
    if (existingShaftXs.length === 0) {
      const col = findReachableSurfaceShaftColumn(session, [], autoMiners[0]);
      if (col) {
        addFrontierAuto(col.x, col.y, true);
        return added;
      }
      return 0;
    }

    // 4. Pogłębiaj płytkie szyby (każdy szyb schodzi min. 6 kafelków w głąb przed rozgałęzieniem)
    const shaftList = existingShaftXs.map((sx) => {
      const info = shaftMap.get(sx);
      return { x: sx, deepestY: info.deepestY, surfY: world.surfaceY[sx] };
    });
    shaftList.sort((a, b) => (a.deepestY - a.surfY) - (b.deepestY - b.surfY));

    for (let i = 0; i < shaftList.length && activeAutoCount < desiredAutoOrders; i++) {
      const sh = shaftList[i];
      const depth = sh.deepestY - sh.surfY;
      if (depth < 6) {
        let digY = sh.deepestY + 1;
        while (digY < world.height - 3 && world.getTile(sh.x, digY) === sil.TILES.AIR) digY++;
        if (digY < world.height - 3 && addFrontierAuto(sh.x, digY, true)) {
          return added;
        }
      }
    }

    // 5. Pełny skan wszystkich wykopanych korytarzy i ścian:
    //    - cenne rudy (kryształ, złoto, żelazo, miedź, węgiel) zbieramy z KAŻDEGO wiersza!
    //    - zwykłe korytarze drążymy na PŁASKICH globalnych wierszach (y % 2 === 0), niezależnych od wzgórz!
    const minX = 13;
    const maxX = world.spawnX - 10;
    const scoredTargets = [];

    for (let y = 14; y < world.height - 3; y++) {
      for (let x = minX; x <= maxX; x++) {
        const sy = world.surfaceY[x];
        if (y < sy + 4) continue;
        if (world.digOrders.has(`${x},${y}`)) continue;
        if (!isSafeTileToAutoDig(world, x, y)) continue;

        const leftOpen  = world.getTile(x - 1, y) === sil.TILES.AIR;
        const rightOpen = world.getTile(x + 1, y) === sil.TILES.AIR;
        const upOpen    = world.getTile(x, y - 1) === sil.TILES.AIR;
        const downOpen  = world.getTile(x, y + 1) === sil.TILES.AIR;
        if (!leftOpen && !rightOpen && !upOpen && !downOpen) continue;

        const tid = world.getTile(x, y);
        const valuable = isValuableOre(tid);
        const isGlobalGalleryRow = (y % 2 === 0);

        // Zwykła skała tylko na równych poziomach galerii (w bok od powietrza)
        if (!valuable && (!isGlobalGalleryRow || (!leftOpen && !rightOpen))) continue;

        const stands = getAdjacentStandableCandidates(world, x, y, 'ally', false);
        if (stands.length === 0) continue;

        // Odległość do najbliższego szybu oraz górnika
        let minShaftDx = 999;
        let nearestShaftX = existingShaftXs[0];
        for (let s = 0; s < existingShaftXs.length; s++) {
          const d = Math.abs(x - existingShaftXs[s]);
          if (d < minShaftDx) { minShaftDx = d; nearestShaftX = existingShaftXs[s]; }
        }

        let minMinerDist = 999;
        for (let m = 0; m < autoMiners.length; m++) {
          const dm = Math.hypot(x - autoMiners[m].x, y - autoMiners[m].y);
          if (dm < minMinerDist) minMinerDist = dm;
        }

        const dir = x >= nearestShaftX ? 1 : -1;
        let score = tileMiningScore(tid);
        if (valuable) score += 135;
        // Lookahead na żyły ukryte 1–2 pola dalej w ścianie
        score += tileMiningScore(world.getTile(x + dir, y)) * 0.30;
        score += tileMiningScore(world.getTile(x + dir * 2, y)) * 0.15;
        score += (y - sy) * 1.4 - minShaftDx * 0.55 - minMinerDist * 1.25;

        scoredTargets.push({ x, y, score });
      }
    }

    if (scoredTargets.length > 0) {
      scoredTargets.sort((a, b) => b.score - a.score);
      // Dobieramy cele rozproszone, żeby wielu górników nie kopało tego samego miejsca
      const chosenXs = [];
      for (let i = 0; i < scoredTargets.length && activeAutoCount < desiredAutoOrders; i++) {
        const t = scoredTargets[i];
        const tooNearPicked = chosenXs.some((pt) => Math.hypot(pt.x - t.x, pt.y - t.y) < 2.2);
        if (tooNearPicked && scoredTargets.length > 6 && i < scoredTargets.length - 2) continue;
        if (addFrontierAuto(t.x, t.y, false)) {
          chosenXs.push(t);
        }
      }
    }

    // 6. Zawsze pogłębiaj najpłytszy szyb, jeśli ma miejsce poniżej i brakuje zleceń
    if (activeAutoCount < desiredAutoOrders) {
      for (let i = 0; i < shaftList.length && activeAutoCount < desiredAutoOrders; i++) {
        const sh = shaftList[i];
        let digY = sh.deepestY + 1;
        while (digY < world.height - 3 && world.getTile(sh.x, digY) === sil.TILES.AIR) digY++;
        if (digY < world.height - 3) {
          addFrontierAuto(sh.x, digY, true);
        }
      }
    }

    // 7. Jeśli istniejące szyby są już głębokie / wyczerpane i brak zleceń -> otwórz kolejny szyb!
    if (activeAutoCount === 0 && existingShaftXs.length < 6) {
      const col = findReachableSurfaceShaftColumn(session, existingShaftXs, autoMiners[0]);
      if (col) addFrontierAuto(col.x, col.y, true);
    }

    return added;
  }

  function findReachableDigOrder(session, u, epilogueOnly = false) {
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
      if (epilogueOnly && !ord.isEpilogueDig) return;
      if (!epilogueOnly && !allowAuto && ord.auto) return;
      if ((ord.skipUntil || 0) > now) return;

      const stands = getAdjacentStandableCandidates(world, ord.x, ord.y, 'ally', Boolean(ord.isShaftDig));
      if (stands.length === 0) return;

      const d = Math.hypot(ord.x - u.x, ord.y - u.y);
      const takenByOther = Boolean(
        ord.assignedUnitId &&
        ord.assignedUnitId !== u.id &&
        session.units.some((other) => other && other.hp > 0 && other.id === ord.assignedUnitId && other.assignedDigKey === key)
      );
      // Ręczne zlecenia gracza mają absolutny priorytet, a wolne zlecenia wygrywają z zajętymi
      const priority = (ord.auto ? 300 : 0) + (takenByOther ? 520 : 0) + d + Math.max(0, ord.y - u.y) * 0.25;
      candidates.push({ key, ord, stands, priority, takenByOther });
    });

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.priority - b.priority);

    const limit = Math.min(16, candidates.length);
    for (let i = 0; i < limit; i++) {
      const cand = candidates[i];
      cand.stands.sort((a, b) => (Math.hypot(a.x - u.x, a.y - u.y) + a.pref) - (Math.hypot(b.x - u.x, b.y - u.y) + b.pref));

      let foundPath = null;
      let foundStand = null;
      for (let s = 0; s < cand.stands.length; s++) {
        const st = cand.stands[s];
        if (Math.hypot(u.x - st.x, u.y - st.y) <= 0.45) {
          return { key: cand.key, ord: cand.ord, stand: st, path: [] };
        }
        const path = sil.findPlatformPath(world, u.x, u.y, st.x, st.y, {
          faction: 'ally', allowPartial: false, maxNodes: 2400
        });
        if (path && path.length > 0) {
          foundPath = path;
          foundStand = st;
          break;
        }
      }

      if (foundPath && foundStand) {
        return { key: cand.key, ord: cand.ord, stand: foundStand, path: foundPath };
      }

      // Jeśli to zlecenie auto jest nieosiągalne dla tego górnika -> odnotuj porażkę, by nie blokowało kolejki!
      if (cand.ord.auto && !cand.takenByOther) {
        cand.ord.failCount = (cand.ord.failCount || 0) + 1;
        cand.ord.skipUntil = now + 6.0;
        if (cand.ord.failCount >= 2) {
          world.digOrders.delete(cand.key);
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
      if (ord.progress > 0) { anyManualBeingWorked = true; return; }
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
    for (let i = 0; i < toFinish.length; i++) sil.finishDigOrder(session, toFinish[i], null, callbacks);
  }

  function findCraterToAutoFill(session, u) {
    const sil = S();
    const world = session.world;
    if (typeof sil.findUnbridgedSurfaceGaps !== 'function') return null;

    const gaps = sil.findUnbridgedSurfaceGaps(world, 1);
    if (gaps.length === 0) return null;

    let best = null;
    let bestD = Infinity;

    for (let i = 0; i < gaps.length; i++) {
      const g = gaps[i];
      if (g.x < 13 || g.x > world.spawnX - 6) continue;
      if (world.digOrders.has(`${g.x},${g.y}`) || world.digOrders.has(`${g.x},${g.y + 1}`)) continue;

      // Nie zakopuj szybów górniczych
      let nearMineShaft = false;
      for (let dx = -1; dx <= 1; dx++) {
        const s0 = sil.getStructureAt(world, g.x + dx, g.y);
        const s1 = sil.getStructureAt(world, g.x + dx, g.y + 1);
        if ((s0 && s0.defId === 'mine_shaft') || (s1 && s1.defId === 'mine_shaft')) {
          nearMineShaft = true;
          break;
        }
      }
      if (nearMineShaft) continue;

      // Nie zakopuj celowych dołów z pułapkami gracza
      let hasPlayerTrap = false;
      for (let dy = 0; dy <= g.depth; dy++) {
        const stIn = sil.getStructureAt(world, g.x, g.y + dy);
        if (stIn && (stIn.defId === 'spikes' || stIn.defId === 'trap_pitfall' || stIn.defId === 'trap_mine_saper')) {
          hasPlayerTrap = true;
          break;
        }
      }
      if (hasPlayerTrap) continue;

      const edge = findStandableEdgeForCrater(world, g, u);
      if (!edge) continue;

      const d = Math.hypot(g.x - u.x, g.y - u.y);
      if (d < bestD) { bestD = d; best = Object.assign({ stand: edge }, g); }
    }

    return best;
  }

  function tryAllyEscapePit(session, u, dt) {
    const sil = S();
    const world = session.world;
    if (u.falling || u.jumpArc || u.assignedDigKey) {
      u.pitEscapeTimer = 0;
      return false;
    }

    const gx = sil.clamp(Math.round(u.x), 2, world.width - 3);
    const gy = sil.clamp(Math.round(u.y), 2, world.height - 3);
    const sy = world.surfaceY[gx];

    if (gy <= sy) {
      u.pitEscapeTimer = 0;
      return false;
    }

    // Górnik w trakcie pokoju z aktywnymi zleceniami kopania dostaje znacznie więcej czasu (bez wyrywania z kopalni)
    const threshold = (u.role === 'miner' && session.defense.phase === 'prep') ? 5.5 : 2.2;

    if (u.path.length === 0 || Math.abs(u.vx || 0) < 0.06) {
      u.pitEscapeTimer = (u.pitEscapeTimer || 0) + dt;
      if (u.pitEscapeTimer >= threshold) {
        u.pitEscapeTimer = 0;

        // Najpierw sprawdź, czy potrafi normalnie wyjść istniejącym szybem
        const outPath = sil.findPlatformPath(world, u.x, u.y, world.kingX + 6, world.kingGroundY - 1, {
          faction: 'ally', allowPartial: false, maxNodes: 2400
        });
        if (outPath && outPath.length > 0) {
          u.path = outPath;
          u.pathNavVersion = world.navVersion;
          return true;
        }

        // Brak drogi wyjścia -> postaw awaryjną drabinę w górę
        let builtAny = false;
        for (let cy = gy; cy >= sy; cy--) {
          if (world.getTile(gx, cy) === sil.TILES.AIR) {
            if (sil.ensureAutoLadderAt(world, gx, cy)) builtAny = true;
          } else {
            break;
          }
        }
        if (builtAny) {
          sil.setEntityTarget(u, world, gx, sy - 1, 'ally', { force: true, repathInterval: 0.6, maxNodes: 2400 });
          return true;
        }

        for (let off = 0; off <= 5; off++) {
          const candX = sil.clamp(gx - off, world.kingX + 2, world.width - 4);
          const candY = world.surfaceY[candX] - 1;
          if (sil.isStandable(world, candX, candY, 'ally')) {
            u.x = candX;
            u.y = candY;
            u.fallStartY = candY;
            u.path = [];
            return true;
          }
        }
      }
    } else {
      u.pitEscapeTimer = 0;
    }
    return false;
  }
  // === KONIEC CZĘŚCI 1/4 — WKLEJ CZĘŚĆ 2/4 BEZPOŚREDNIO PONIŻEJ ===
   // =========================================================================
  // 3. PEŁNY AUTOPILOT KRÓLESTWA (POKÓJ: BUDOWA/ULEPSZENIA/REKRUTACJA + BITWA)
  // =========================================================================
  function canAffordWithReserve(resources, cost, reserve) {
    if (!cost) return true;
    for (const [k, v] of Object.entries(cost)) {
      const need = (v || 0) + ((reserve && reserve[k]) || 0);
      if ((resources[k] || 0) < need) return false;
    }
    return true;
  }

  function isColumnNearMineShaft(world, gx, wTiles) {
    const sil = S();
    for (let dx = -1; dx <= wTiles; dx++) {
      const cx = sil.clamp(gx + dx, 0, world.width - 1);
      const sy = world.surfaceY[cx];
      const s0 = sil.getStructureAt(world, cx, sy);
      const s1 = sil.getStructureAt(world, cx, sy + 1);
      if ((s0 && s0.defId === 'mine_shaft') || (s1 && s1.defId === 'mine_shaft')) return true;
      if (world.digOrders.has(`${cx},${sy}`) || world.digOrders.has(`${cx},${sy + 1}`)) return true;
    }
    return false;
  }

  /**
   * Szuka bezpiecznego, równego miejsca dla Autopilota w zadanej strefie:
   *  - 'economy': serce kolonii (od Zamku do muru frontowego)
   *  - 'defense': tuż za lub przy linii murów frontowych
   *  - 'front_out': bezpośrednio przed frontowym murem (np. Kolce)
   */
  function findAutoBuildSpot(session, defId, zone = 'economy') {
    const sil = S();
    const world = session.world;
    const def = sil.BLOCK_MAP.get(defId);
    if (!def || def.autoOnly) return null;

    const frontWallX = findFrontmostPlayerWallX(world);
    let minX = 14;
    let maxX = Math.max(18, frontWallX - def.w - 1);
    let preferRight = false;

    if (zone === 'defense') {
      minX = Math.max(15, frontWallX - 10);
      maxX = Math.min(world.spawnX - 9, frontWallX + 4);
      preferRight = true;
    } else if (zone === 'front_out') {
      minX = Math.min(world.spawnX - 8, frontWallX + 1);
      maxX = Math.min(world.spawnX - 7, frontWallX + 5);
      preferRight = false;
    }

    const candidates = [];
    for (let gx = minX; gx <= maxX; gx++) {
      const gy = world.surfaceY[gx] - 1;
      if (isColumnNearMineShaft(world, gx, def.w)) continue;
      // Upewnij się, że teren pod całą szerokością budowli jest w miarę równy i bez wody
      let flatOk = true;
      for (let dx = 0; dx < def.w; dx++) {
        const cx = gx + dx;
        if (!world.inBounds(cx, gy + 1)) { flatOk = false; break; }
        if (world.getTile(cx, gy + 1) === sil.TILES.WATER) { flatOk = false; break; }
        if (Math.abs(world.surfaceY[cx] - world.surfaceY[gx]) > 1) { flatOk = false; break; }
      }
      if (!flatOk) continue;

      if (sil.canPlaceStructure(session, defId, gx, gy).ok) {
        const score = preferRight ? gx : -gx;
        candidates.push({ x: gx, y: gy, score });
      }
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0];
  }

  function tryAutoPlaceStructure(session, defId, zone, reserve, callbacks) {
    const sil = S();
    const def = sil.BLOCK_MAP.get(defId);
    if (!def || !sil.isBlockUnlocked(session, defId)) return false;
    if (sil.getActiveBuildSiteCount(session) >= 2) return false;
    if (!canAffordWithReserve(session.resources, def.cost, reserve)) return false;

    const spot = findAutoBuildSpot(session, defId, zone);
    if (!spot) return false;

    const r = sil.placeStructure(session, defId, spot.x, spot.y, 1);
    if (r.ok) {
      if (callbacks.onAutonomyAction) {
        callbacks.onAutonomyAction('build_struct', {
          structure: r.structure,
          x: spot.x + def.w * 0.5,
          y: spot.y - def.h + 0.5,
          label: `AUTO BUDOWA: ${def.name}`
        });
      }
      return true;
    }
    return false;
  }

  function tickAutonomy(session, dt, settings, callbacks = {}) {
    const sil = S();
    if (!session || !settings || !settings.autoPlay || session.defense.phase !== 'prep') return;

    session.autonomyTimer = (session.autonomyTimer || 0) + dt;
    if (session.autonomyTimer < 2.6) return;
    session.autonomyTimer = 0;

    const res = session.resources;
    const wave = session.defense.waveNumber || 1;
    const reserve = {
      gold: Math.min(85, 45 + wave * 2),
      wood: 20,
      stone: 20,
      iron: 4,
      food: 30
    };

    // 1. Automatyczna naprawa uszkodzonych budowli po fali
    if (settings.autoRepair) {
      const repInfo = sil.getRepairAllInfo(session);
      if (repInfo.available && canAffordWithReserve(res, repInfo.cost, { gold: 20, wood: 8, stone: 8 })) {
        const r = sil.repairAllStructures(session);
        if (r.ok && callbacks.onAutonomyAction) {
          callbacks.onAutonomyAction('repair', {
            x: session.world.kingX + 6,
            y: session.world.kingGroundY - 2,
            label: `AUTO NAPRAWA (${r.repaired})`
          });
          return;
        }
      }
    }

    // Policzenie kluczowych budynków (ukończonych + w budowie)
    const counts = {
      sawmill: 0, farm_wheat: 0, house_cottage: 0, barracks: 0,
      tower_archer: 0, tower_ballista: 0, tower_arcane: 0, spikes: 0,
      decor_king_statue: 0, decor_card_arch: 0
    };
    session.world.structures.forEach((st) => {
      if (counts[st.defId] !== undefined) counts[st.defId]++;
    });

    const pop = session.units.filter((u) => u && u.hp > 0 && u.contractSec <= 0).length;
    const beds = sil.getBedsCapacity(session);
    const prev = getNextWavePreview(session);
    const tagIds = new Set((prev.tags || []).map((t) => t.id));

    // 2. Automatyczna budowa brakujących kluczowych budynków (gdy ustawione autoUpgradeStructs)
    if (settings.autoUpgradeStructs && sil.getActiveBuildSiteCount(session) < 2) {
      if (counts.sawmill === 0 && tryAutoPlaceStructure(session, 'sawmill', 'economy', { gold: 30 }, callbacks)) return;
      if (counts.barracks === 0 && wave >= 2 && tryAutoPlaceStructure(session, 'barracks', 'economy', reserve, callbacks)) return;
      if (counts.farm_wheat < 2 && (session.ratesPerMin.food < 16 || pop >= 9) && tryAutoPlaceStructure(session, 'farm_wheat', 'economy', reserve, callbacks)) return;
      if (counts.house_cottage < 3 && beds - pop <= 1 && tryAutoPlaceStructure(session, 'house_cottage', 'economy', reserve, callbacks)) return;
      if (counts.tower_archer < Math.min(3, 1 + Math.floor(wave / 5)) && tryAutoPlaceStructure(session, 'tower_archer', 'defense', reserve, callbacks)) return;
      if ((tagIds.has('air') || wave >= 8) && counts.tower_ballista < Math.min(2, 1 + Math.floor(wave / 12)) && tryAutoPlaceStructure(session, 'tower_ballista', 'defense', reserve, callbacks)) return;
      if ((tagIds.has('domes') || wave >= 9) && counts.tower_arcane < Math.min(2, 1 + Math.floor(wave / 13)) && tryAutoPlaceStructure(session, 'tower_arcane', 'defense', reserve, callbacks)) return;
      if (counts.spikes < 2 && wave >= 2 && tryAutoPlaceStructure(session, 'spikes', 'front_out', reserve, callbacks)) return;
      if (counts.decor_king_statue === 0 && wave >= 3 && tryAutoPlaceStructure(session, 'decor_king_statue', 'economy', { gold: 80, stone: 40 }, callbacks)) return;
      if (counts.decor_card_arch === 0 && wave >= 3 && tryAutoPlaceStructure(session, 'decor_card_arch', 'economy', { gold: 85, stone: 40 }, callbacks)) return;
    }

    // 3. Automatyczna rekrutacja brakujących cywilów i wojska (kontrującego kolejną falę!)
    if (settings.autoRecruit) {
      if (pop < beds && res.food >= 42) {
        const countRole = (r) => session.units.filter((u) => u && u.hp > 0 && u.role === r).length;
        let readyFarms = 0;
        session.world.structures.forEach((st) => { if (!st.underConstruction && st.defId === 'farm_wheat') readyFarms++; });

        const workers = countRole('worker');
        const farmers = countRole('farmer');
        const miners = countRole('miner');

        let pickRole = null;
        if (workers < Math.min(3, 2 + Math.floor(wave / 8))) pickRole = 'worker';
        else if (farmers < Math.max(1, readyFarms)) pickRole = 'farmer';
        else if (miners < Math.min(4, 2 + Math.floor(wave / 6))) pickRole = 'miner';
        else {
          const meleeCnt = session.units.filter((u) => u && u.hp > 0 && ['knight', 'paladin', 'pikeman', 'commander', 'dlc_royal_bannerman', 'tunnel_warden', 'crown_champion'].includes(u.role)).length;
          const rangedCnt = session.units.filter((u) => u && u.hp > 0 && ['archer', 'crossbowman', 'engineer', 'dlc_mine_sapper', 'cannoneer', 'sky_hunter', 'battle_mage'].includes(u.role)).length;

          const desired = [];
          if (tagIds.has('air') && sil.isUnitUnlocked(session, 'sky_hunter') && countRole('sky_hunter') < 3) desired.push('sky_hunter');
          if (tagIds.has('domes') && sil.isUnitUnlocked(session, 'battle_mage') && countRole('battle_mage') < 3) desired.push('battle_mage');
          if (tagIds.has('burrow') && sil.isUnitUnlocked(session, 'tunnel_warden') && countRole('tunnel_warden') < 2) desired.push('tunnel_warden');
          if (sil.isUnitUnlocked(session, 'commander') && countRole('commander') < 1) desired.push('commander');
          else if (sil.isUnitUnlocked(session, 'dlc_royal_bannerman') && countRole('dlc_royal_bannerman') < 1 && countRole('commander') < 1) desired.push('dlc_royal_bannerman');

          if (meleeCnt <= rangedCnt) {
            if (sil.isUnitUnlocked(session, 'crown_champion') && countRole('crown_champion') < 3) desired.push('crown_champion');
            if (sil.isUnitUnlocked(session, 'paladin')) desired.push('paladin');
            if (sil.isUnitUnlocked(session, 'pikeman') && countRole('pikeman') < 2) desired.push('pikeman');
            desired.push('knight');
          } else {
            if (sil.isUnitUnlocked(session, 'cannoneer') && countRole('cannoneer') < 2) desired.push('cannoneer');
            if (sil.isUnitUnlocked(session, 'dlc_mine_sapper') && countRole('dlc_mine_sapper') < 2) desired.push('dlc_mine_sapper');
            if (sil.isUnitUnlocked(session, 'engineer') && countRole('engineer') < 2) desired.push('engineer');
            if (sil.isUnitUnlocked(session, 'crossbowman')) desired.push('crossbowman');
            desired.push('archer');
          }

          for (let i = 0; i < desired.length; i++) {
            const rid = desired[i];
            const def = sil.UNIT_MAP.get(rid);
            if (def && sil.isUnitUnlocked(session, rid) && canAffordWithReserve(res, def.cost, reserve)) {
              pickRole = rid;
              break;
            }
          }
        }

        if (pickRole) {
          const def = sil.UNIT_MAP.get(pickRole);
          if (def && canAffordWithReserve(res, def.cost, reserve)) {
            const r = sil.recruitUnit(session, pickRole);
            if (r.ok && callbacks.onAutonomyAction) {
              callbacks.onAutonomyAction('recruit', { unit: r.unit, x: r.unit.x, y: r.unit.y, label: `AUTO: ${def.name}` });
              return;
            }
          }
        }
      }
    }

    // 4. Automatyczne ulepszanie istniejących budowli (ekonomia -> obrona)
    if (settings.autoUpgradeStructs) {
      const maxAutoStructLvl = Math.min(7, 2 + Math.floor(wave / 3));
      const candidates = [];

      session.world.structures.forEach((st) => {
        if (st.underConstruction) return;
        const bDef = sil.BLOCK_MAP.get(st.defId);
        if (!bDef || bDef.autoOnly || bDef.isEnemyStruct) return;
        const curLvl = st.level || 1;
        if (curLvl >= Math.min(bDef.maxLevel || 1, maxAutoStructLvl)) return;
        const cost = sil.getStructureUpgradeCost(st);
        if (!cost || !canAffordWithReserve(res, cost, reserve)) return;

        let prio = 20 - curLvl * 4;
        if (st.defId === 'house_cottage' && beds - pop <= 1) prio += 48;
        else if (st.defId === 'farm_wheat' && (session.ratesPerMin.food < 15 || res.food < 85)) prio += 44;
        else if (st.defId === 'sawmill' && session.ratesPerMin.wood < 50) prio += 40;
        else if (bDef.isTower) prio += 32;
        else if (st.defId === 'barracks') prio += 28;
        else if (st.defId === 'wall_stone' || st.defId === 'gate_wood') prio += 24;
        else if (st.defId === 'wall_wood' || st.defId === 'spikes' || st.defId === 'trap_pitfall') prio += 18;

        candidates.push({ st, bDef, prio });
      });

      if (candidates.length > 0) {
        candidates.sort((a, b) => b.prio - a.prio);
        const top = candidates[0];
        const r = sil.upgradeStructure(session, top.st.uid);
        if (r.ok && callbacks.onAutonomyAction) {
          callbacks.onAutonomyAction('upgrade_struct', {
            structure: r.structure,
            x: top.st.x + top.st.w * 0.5,
            y: top.st.y - top.st.h + 0.5,
            label: `AUTO: ${top.bDef.name} P${r.level}`
          });
          return;
        }
      }
    }

    // 5. Automatyczne awansowanie jednostek (Weterani, Górnicy i kluczowi obrońcy)
    if (settings.autoUpgradeUnits) {
      const maxAutoUnitLvl = Math.min(sil.MAX_UNIT_LEVEL, 2 + Math.floor(wave / 3));
      const unitCands = [];

      for (let i = 0; i < session.units.length; i++) {
        const u = session.units[i];
        if (!u || u.hp <= 0 || u.contractSec > 0) continue;
        const lvl = u.level || 1;
        if (lvl >= maxAutoUnitLvl) continue;
        const cost = sil.getUnitUpgradeCost(u);
        if (!cost || !canAffordWithReserve(res, cost, reserve)) continue;
        const uDef = sil.UNIT_MAP.get(u.role);
        const isArmy = uDef && uDef.group === 'army';
        const prio = (isArmy ? 30 : 12) + Math.min(22, (u.kills || 0) * 1.6) - lvl * 6 + (u.role === 'miner' ? 12 : 0);
        unitCands.push({ u, prio });
      }

      if (unitCands.length > 0) {
        unitCands.sort((a, b) => b.prio - a.prio);
        const pick = unitCands[0].u;
        const r = sil.upgradeUnit(session, pick.id);
        if (r.ok && callbacks.onAutonomyAction) {
          callbacks.onAutonomyAction('upgrade_unit', {
            unit: r.unit,
            x: r.unit.x,
            y: r.unit.y,
            label: `AUTO: ${r.unit.name} P${r.level}`
          });
        }
      }
    }
  }

  /**
   * Autopilot bojowy — podczas aktywnej fali inteligentnie używa 3 Zdolności Króla (Q/E/F)
   * i wzywa kryzysowego Najemnika, gdy linia obrony zaczyna pękać.
   */
  function tickCombatAutonomy(session, dt, callbacks = {}) {
    const sil = S();
    const s = session && session.settings;
    if (!session || !s || !s.autoPlay || session.defense.phase !== 'active') return;

    session.combatAutonomyTimer = (session.combatAutonomyTimer || 0) + dt;
    if (session.combatAutonomyTimer < 1.6) return;
    session.combatAutonomyTimer = 0;

    const def = session.defense;
    const cds = def.kingPowers || {};
    const res = session.resources;
    const enemies = def.enemies || [];

    // 1. Awaryjna Naprawa [F], gdy Tron lub kluczowe fortyfikacje są mocno uszkodzone
    if ((cds.emergency_repair || 0) <= 0 && canAffordWithReserve(res, { gold: 45, wood: 20 }, { gold: 25, wood: 0 })) {
      let criticalStructs = 0;
      session.world.structures.forEach((st) => {
        if (!st.underConstruction && st.maxHp > 0 && (st.hp / st.maxHp) < 0.48) {
          const b = sil.BLOCK_MAP.get(st.defId);
          if (b && !b.autoOnly && !b.isEnemyStruct) criticalStructs++;
        }
      });
      if (def.throne.hp < def.throne.maxHp * 0.84 || criticalStructs >= 2) {
        const r = triggerKingPower(session, 'emergency_repair', callbacks);
        if (r.ok && callbacks.onAutonomyAction) {
          callbacks.onAutonomyAction('king_power', { x: session.world.kingX + 2, y: session.world.kingGroundY - 3, label: 'AUTO: AWARYJNA NAPRAWA' });
          return;
        }
      }
    }

    // 2. Róg Zbiórki [E], gdy obrońcy są ranni podczas ostrej walki
    if ((cds.war_horn || 0) <= 0 && canAffordWithReserve(res, { gold: 30 }, { gold: 25 })) {
      let wounded = 0;
      let totalArmy = 0;
      for (let i = 0; i < session.units.length; i++) {
        const u = session.units[i];
        if (!u || u.hp <= 0) continue;
        const d = sil.UNIT_MAP.get(u.role);
        if (d && (d.group === 'army' || d.group === 'merc')) {
          totalArmy++;
          if (u.hp < u.maxHp * 0.68) wounded++;
        }
      }
      if (enemies.length >= 3 && (wounded >= 2 || (totalArmy > 0 && wounded / totalArmy >= 0.45))) {
        const r = triggerKingPower(session, 'war_horn', callbacks);
        if (r.ok && callbacks.onAutonomyAction) {
          callbacks.onAutonomyAction('king_power', { x: session.world.kingX + 2, y: session.world.kingGroundY - 3, label: 'AUTO: RÓG ZBIÓRKI' });
          return;
        }
      }
    }

    // 3. Deszcz Strzał [Q], gdy na polu jest gęste zgrupowanie, kopuła lub boss
    if ((cds.arrow_volley || 0) <= 0 && canAffordWithReserve(res, { gold: 35 }, { gold: 25 })) {
      const visibleEnemies = enemies.filter((e) => e && e.hp > 0 && e.burrowState !== 'underground');
      const hasBigThreat = visibleEnemies.some((e) => (e.domeHp || 0) > 0 || e.kind.indexOf('boss') === 0 || e.isVehicle);
      if (visibleEnemies.length >= 5 || (visibleEnemies.length >= 2 && hasBigThreat)) {
        const r = triggerKingPower(session, 'arrow_volley', callbacks);
        if (r.ok && callbacks.onAutonomyAction) {
          callbacks.onAutonomyAction('king_power', { x: session.world.kingX + 2, y: session.world.kingGroundY - 4, label: 'AUTO: DESZCZ STRZAŁ' });
          return;
        }
      }
    }

    // 4. Kryzysowe wezwanie Najemnika, gdy wróg podszedł blisko Zamku lub zabrakło armii
    if (s.autoRecruit && res.gold >= 135) {
      const aliveArmy = session.units.filter((u) => {
        if (!u || u.hp <= 0) return false;
        const d = sil.UNIT_MAP.get(u.role);
        return Boolean(d && (d.group === 'army' || d.group === 'merc'));
      }).length;
      const enemyNearKeep = enemies.some((e) => e && e.hp > 0 && e.x <= session.world.kingX + 15);
      const airThreat = enemies.some((e) => e && e.hp > 0 && e.isFlying);

      if ((enemyNearKeep && aliveArmy < 5) || aliveArmy <= 1) {
        const mercId = airThreat ? 'merc_crossbow' : 'merc_berserker';
        const r = sil.recruitUnit(session, mercId);
        if (r.ok && callbacks.onAutonomyAction) {
          callbacks.onAutonomyAction('recruit', { unit: r.unit, x: r.unit.x, y: r.unit.y, label: `AUTO NAJEMNIK: ${r.unit.name}` });
        }
      }
    }
  }

  // =========================================================================
  // 4. PRZYDZIAŁ PLACÓW BUDOWY, FARM I TARTAKÓW (ZERO ZACINANIA CYWILÓW)
  // =========================================================================
  function isBuilderRole(role) {
    return role === 'worker' || role === 'engineer' || role === 'dlc_mine_sapper';
  }

  function assignConstructionBuilders(session, allowAllPhases = false) {
    const world = session.world;
    const unreach = getUnreachableCache(session);
    const sites = [];
    world.structures.forEach((st) => {
      st.activeBuilders = 0;
      if (st.underConstruction && !unreach.sites.has(st.uid)) sites.push(st);
    });

    const builders = session.units.filter((u) => (
      u && u.hp > 0 && (allowAllPhases || u.orderMode === 'auto') &&
      (u.role === 'worker' || ((u.role === 'engineer' || u.role === 'dlc_mine_sapper') && (allowAllPhases || session.defense.phase === 'prep')))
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

    for (let i = 0; i < builders.length; i++) {
      const b = builders[i];
      if (b.assignedBuildUid && siteMap.has(b.assignedBuildUid)) {
        assignedCount.set(b.assignedBuildUid, (assignedCount.get(b.assignedBuildUid) || 0) + 1);
      } else {
        b.assignedBuildUid = null;
      }
    }

    // Jeśli plac nie ma żadnego budowniczego, przejmij nadmiarowego budowniczego (który jeszcze nie buduje przy innym)
    for (let s = 0; s < sites.length; s++) {
      const emptySite = sites[s];
      if ((assignedCount.get(emptySite.uid) || 0) > 0) continue;
      let donor = null;
      for (let i = 0; i < builders.length; i++) {
        const b = builders[i];
        if (b.assignedBuildUid && (assignedCount.get(b.assignedBuildUid) || 0) >= 2 && !b.isBuildingNow) {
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

    for (let i = 0; i < builders.length; i++) {
      const b = builders[i];
      if (b.assignedBuildUid) continue;
      let bestSite = null;
      let bestScore = Infinity;
      for (let s = 0; s < sites.length; s++) {
        const st = sites[s];
        const curCnt = assignedCount.get(st.uid) || 0;
        const sizeWeight = (st.w * st.h) >= 4 ? -3.5 : 0;
        const dist = distToStructureRect(st, b.x, b.y);
        const score = curCnt * 30 + sizeWeight + dist;
        if (score < bestScore) { bestScore = score; bestSite = st; }
      }
      if (bestSite) {
        b.assignedBuildUid = bestSite.uid;
        assignedCount.set(bestSite.uid, (assignedCount.get(bestSite.uid) || 0) + 1);
      }
    }

    return sites;
  }

  function pickBalancedWorkplace(session, u, defId) {
    const world = session.world;
    const list = [];
    world.structures.forEach((st) => {
      if (!st.underConstruction && st.defId === defId) list.push(st);
    });
    if (list.length === 0) return null;
    if (list.length === 1) return list[0];

    // Policz, ilu pracowników tej samej klasy już stoi/idzie do danego obiektu
    let best = list[0];
    let bestScore = Infinity;
    for (let i = 0; i < list.length; i++) {
      const st = list[i];
      let busyHere = 0;
      for (let k = 0; k < session.units.length; k++) {
        const other = session.units[k];
        if (!other || other === u || other.hp <= 0 || other.role !== u.role) continue;
        if (other.workplaceUid === st.uid) busyHere++;
      }
      const d = Math.hypot(st.x - u.x, st.y - u.y);
      const sc = busyHere * 25 + d;
      if (sc < bestScore) { bestScore = sc; best = st; }
    }
    u.workplaceUid = best.uid;
    return best;
  }

  // =========================================================================
  // 5. WERYFIKACJA SCHODÓW NA MURY, PUNKT OSTRZAŁU I FORMACJE ZBROJNE
  // =========================================================================
  function isValidHighSpot(session, unit, sx, sy) {
    const sil = S();
    const world = session.world;
    if (!sil.isStandable(world, sx, sy, 'ally')) return false;
    const below = sil.getActiveStructureAt(world, sx, sy + 1);
    if (!below) return false;
    const bDef = sil.BLOCK_MAP.get(below.defId);
    if (!bDef || !bDef.standOnTop || bDef.isPitfall) return false;
    if (
      below.defId !== 'wall_stone' && below.defId !== 'wall_wood' &&
      below.defId !== 'tower_archer' && below.defId !== 'tower_ballista' &&
      below.defId !== 'gate_wood' && below.defId !== 'bridge_wood' &&
      below.defId !== 'decor_card_arch'
    ) {
      return false;
    }
    return !session.units.some((o) => o !== unit && o.hp > 0 && Math.abs(o.x - sx) < 0.7 && Math.abs(o.y - sy) < 0.7);
  }

  /**
   * Fix v10.3: Zanim strzelec zarezerwuje stanowisko na murze/wieży,
   * weryfikujemy realną ścieżkę A* (z cache'em po navVersion).
   * Dzięki temu brak schodów nie blokuje łuczników u podstawy muru!
   */
  function findBestHighSpotForRanged(session, unit, targetEnemy = null) {
    const sil = S();
    const world = session.world;
    const unreach = getUnreachableCache(session);

    if (unit.reservedSpot) {
      const rs = unit.reservedSpot;
      const rKey = `${rs.x},${rs.y}`;
      if (!unreach.spots.has(rKey) && isValidHighSpot(session, unit, rs.x, rs.y)) {
        if (!targetEnemy || targetEnemy.isFlying || sil.hasLineOfSight(world, rs.x, rs.y, targetEnemy.x, targetEnemy.y)) {
          if (Math.hypot(unit.x - rs.x, unit.y - rs.y) <= 0.85) return rs;
          const okPath = sil.findPlatformPath(world, unit.x, unit.y, rs.x, rs.y, { faction: 'ally', allowPartial: false, maxNodes: 1400 });
          if (okPath && okPath.length > 0) return rs;
          unreach.spots.add(rKey);
        }
      }
      unit.reservedSpot = null;
    }

    const candidates = [];
    world.structures.forEach((st) => {
      if (st.underConstruction || st.isEpilogueSite) return;
      const def = sil.BLOCK_MAP.get(st.defId);
      if (!def || !def.standOnTop || def.isPitfall) return;
      if (
        st.defId !== 'wall_stone' && st.defId !== 'wall_wood' &&
        st.defId !== 'tower_archer' && st.defId !== 'tower_ballista' &&
        st.defId !== 'gate_wood' && st.defId !== 'bridge_wood' &&
        st.defId !== 'decor_card_arch'
      ) return;

      for (let dx = 0; dx < st.w; dx++) {
        const topX = st.x + dx;
        const topY = st.y - st.h;
        const sKey = `${topX},${topY}`;
        if (unreach.spots.has(sKey)) continue;
        if (!isValidHighSpot(session, unit, topX, topY)) continue;

        let score = topX * 1.3 - topY * 2.4;
        if (st.defId === 'tower_archer' || st.defId === 'tower_ballista') score += 14;
        if (st.defId === 'bridge_wood' || st.defId === 'decor_card_arch') score += 5;

        if (targetEnemy) {
          const d = Math.hypot(targetEnemy.x - topX, targetEnemy.y - topY);
          const los = targetEnemy.isFlying || sil.hasLineOfSight(world, topX, topY, targetEnemy.x, targetEnemy.y);
          score += los ? (45 - d * 0.4) : -30;
        }
        score -= Math.hypot(topX - unit.x, topY - unit.y) * 0.45;
        candidates.push({ x: topX, y: topY, key: sKey, score });
      }
    });

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.score - a.score);

    const checkLimit = Math.min(6, candidates.length);
    for (let i = 0; i < checkLimit; i++) {
      const c = candidates[i];
      if (Math.hypot(unit.x - c.x, unit.y - c.y) <= 0.85) {
        unit.reservedSpot = { x: c.x, y: c.y };
        return unit.reservedSpot;
      }
      const p = sil.findPlatformPath(world, unit.x, unit.y, c.x, c.y, {
        faction: 'ally', allowPartial: false, maxNodes: 1400
      });
      if (p && p.length > 0) {
        unit.reservedSpot = { x: c.x, y: c.y };
        return unit.reservedSpot;
      }
      unreach.spots.add(c.key);
    }

    return null;
  }

  function findVantagePointWithLOS(world, unit, target, effRange) {
    const sil = S();
    const ux = Math.round(unit.x);
    const uy = Math.round(unit.y);
    const list = [];

    for (let dx = -7; dx <= 7; dx++) {
      const cx = sil.clamp(ux + dx, world.kingX + 2, world.width - 4);
      for (let dy = -3; dy <= 3; dy++) {
        const cy = sil.clamp(uy + dy, 2, world.height - 3);
        if (!sil.isStandable(world, cx, cy, 'ally')) continue;
        const distToEnemy = Math.hypot(target.x - cx, target.y - cy);
        if (distToEnemy > effRange || distToEnemy < 2.5) continue;
        if (!target.isFlying && !sil.hasLineOfSight(world, cx, cy, target.x, target.y)) continue;

        const moveDist = Math.hypot(cx - ux, cy - uy);
        const sc = -moveDist * 2.2 - cy * 0.6 + (distToEnemy > 4 ? 6 : 0);
        list.push({ x: cx, y: cy, sc });
      }
    }

    if (list.length === 0) return null;
    list.sort((a, b) => b.sc - a.sc);
    const tries = Math.min(4, list.length);
    for (let i = 0; i < tries; i++) {
      const c = list[i];
      const p = sil.findPlatformPath(world, unit.x, unit.y, c.x, c.y, {
        faction: 'ally', allowPartial: false, maxNodes: 900
      });
      if (p && p.length > 0) return c;
    }
    return null;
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

    if (autoCombat.length === 0) return { anchorX: findFrontmostPlayerWallX(world) - 2, slowestMovingX: Infinity, slowestSpeed: Infinity, hasFormation: false };

    const front = [];
    const mid = [];
    const back = [];

    for (let i = 0; i < autoCombat.length; i++) {
      const u = autoCombat[i];
      if (u.role === 'crown_champion' || u.role === 'paladin' || u.role === 'knight' || u.role === 'tunnel_warden') front.push(u);
      else if (u.role === 'pikeman' || u.role === 'commander' || u.role === 'dlc_royal_bannerman' || u.role === 'merc_berserker') mid.push(u);
      else back.push(u);
    }

    if (front.length === 0 && mid.length > 0) {
      mid.sort((a, b) => {
        const w = (r) => (r === 'commander' || r === 'dlc_royal_bannerman' ? 0 : (r === 'merc_berserker' ? 1 : 2));
        return w(a.role) - w(b.role);
      });
      const promoteCount = Math.min(2, mid.length);
      for (let k = 0; k < promoteCount; k++) front.push(mid.shift());
    }
    if (front.length === 0 && back.length > 1) {
      const engIdx = back.findIndex((x) => x.role === 'engineer' || x.role === 'dlc_mine_sapper');
      if (engIdx >= 0) front.push(back.splice(engIdx, 1)[0]);
    }

    const frontWallX = findFrontmostPlayerWallX(world);
    let anchorX = sil.clamp(frontWallX - 2, 16, world.spawnX - 10);

    if (isWave && session.defense.enemies.length > 0) {
      let leadEnemyX = Infinity;
      for (let i = 0; i < session.defense.enemies.length; i++) {
        const e = session.defense.enemies[i];
        if (e && e.hp > 0 && !e.isFlying && e.x < leadEnemyX) leadEnemyX = e.x;
      }
      if (leadEnemyX < Infinity) {
        if (leadEnemyX <= frontWallX + 4) anchorX = sil.clamp(Math.round(leadEnemyX - 1), world.kingX + 5, world.spawnX - 8);
        else anchorX = sil.clamp(frontWallX - 1, 16, world.spawnX - 10);
      }
    }

    const usedX = new Set();
    const pickFreeSlot = (preferredX, stepDir = -1) => {
      for (let off = 0; off <= 16; off++) {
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

    front.sort((a, b) => a.id - b.id);
    for (let i = 0; i < front.length; i++) {
      front[i].formationRole = 'front';
      front[i].formationSlot = pickFreeSlot(anchorX - i, -1);
    }

    mid.sort((a, b) => (a.role === 'commander' || a.role === 'dlc_royal_bannerman' ? -1 : 1) - (b.role === 'commander' || b.role === 'dlc_royal_bannerman' ? -1 : 1));
    const midBaseX = anchorX - Math.max(1, front.length) - 1;
    for (let i = 0; i < mid.length; i++) {
      mid[i].formationRole = 'mid';
      mid[i].formationSlot = pickFreeSlot(midBaseX - i, -1);
    }

    back.sort((a, b) => a.id - b.id);
    const backBaseX = midBaseX - mid.length - 2;
    for (let i = 0; i < back.length; i++) {
      back[i].formationRole = 'back';
      back[i].formationSlot = pickFreeSlot(backBaseX - i, -1);
    }

    let slowestMovingX = Infinity;
    let slowestSpeed = Infinity;
    for (let i = 0; i < autoCombat.length; i++) {
      const u = autoCombat[i];
      const gx = sil.clamp(Math.round(u.x), 0, world.width - 1);
      if (u.y < world.surfaceY[gx] - 1.5) continue;
      const st = sil.getUnitEffectiveStats(u);
      if (u.formationSlot && u.x < u.formationSlot.x - 1.5) {
        if (st.speed < slowestSpeed) slowestSpeed = st.speed;
        if (u.x < slowestMovingX) slowestMovingX = u.x;
      }
    }

    return { anchorX, slowestMovingX, slowestSpeed, hasFormation: autoCombat.length >= 2 };
  }
  // === KONIEC CZĘŚCI 2/4 — WKLEJ CZĘŚĆ 3/4 BEZPOŚREDNIO PONIŻEJ ===
   // =========================================================================
  // 6. LISTA ZADAŃ AI (TASK QUEUE DO INSPEKTORA)
  // =========================================================================
  function buildUnitTaskQueue(session, u) {
    const sil = S();
    const def = sil.UNIT_MAP.get(u.role) || sil.UNITS[0];
    const isWave = session.defense.phase === 'active';
    const tasks = [];

    const activeLabel = u.isJumping
      ? 'Przeskakuje nad wyrwą'
      : (u.falling
          ? 'Spada na stabilne podłoże'
          : (u.inWater ? 'Płynie przez wodę' : (u.stateLabel || 'Gotowy')));
    tasks.push({ label: activeLabel, status: 'active' });

    if ((u.kills || 0) >= (sil.VETERAN_KILL_THRESHOLD || 10)) {
      tasks.push({ label: 'Weteran (+8% ataku, +1 pancerza)', status: 'queued' });
    }
    if ((u.buffTimer || 0) > 0 && !def.commandAura) {
      tasks.push({ label: 'Pod wpływem Aury / Rogu (+atak, +pancerz, +ruch)', status: 'queued' });
    }
    if (u.formationRole === 'front') tasks.push({ label: 'Formacja: 1. linia tarcz (blokuje strzały, łamie kopuły wręcz)', status: 'queued' });
    else if (u.formationRole === 'mid') tasks.push({ label: 'Formacja: 2. linia wsparcia (przegrupuje się po stratach)', status: 'queued' });
    else if (u.formationRole === 'back') tasks.push({ label: 'Formacja: tylna linia ogniowa (chroniona przez tarcze)', status: 'queued' });

    if (u.orderMode === 'move') { tasks.push({ label: 'Po dotarciu: obrona wyznaczonego punktu', status: 'queued' }); return tasks; }
    if (u.orderMode === 'hold') { tasks.push({ label: 'Walka z miejsca (Linia Wzroku)', status: 'queued' }); return tasks; }
    if (u.orderMode === 'retreat') { tasks.push({ label: 'Regeneracja przy Warowni Króla', status: 'queued' }); return tasks; }

    if (u.role === 'miner') {
      let manualDigs = 0;
      session.world.digOrders.forEach((o) => { if (!o.auto) manualDigs++; });
      if (manualDigs > 0) tasks.push({ label: `Priorytet: ręczne wykopy gracza (${manualDigs})`, status: 'queued' });
      tasks.push({ label: 'Ciągłe wydobycie (wiele szybów, pełny skan rud)', status: 'queued' });
      tasks.push({ label: 'Auto-drabiny w szybie i pochodnie w ciemności', status: 'queued' });
    } else if (u.role === 'worker') {
      const sites = sil.getActiveBuildSiteCount(session);
      if (sites > 0) tasks.push({ label: `Wznoszenie placów budowy (${sites} w kolejce)`, status: 'queued' });
      tasks.push({ label: 'Naprawa murów, zasypywanie wyrw i praca w Tartaku', status: 'queued' });
    } else if (u.role === 'farmer') {
      tasks.push({ label: 'Zbiory zboża na farmach (+2x żywność)', status: 'queued' });
    } else if (def.commandAura) {
      const lvl = u.level || 1;
      tasks.push({ label: `Aura Dowodzenia (${(6.5 + (lvl - 1) * 0.5).toFixed(1)} pól) + Okrzyk Bojowy`, status: 'queued' });
    } else if (u.role === 'sky_hunter') {
      tasks.push({ label: 'Priorytet: balony, lotniarze i sterowce (+140% obr.!)', status: 'queued' });
    } else if (u.role === 'battle_mage') {
      tasks.push({ label: 'Priorytet: rozbijanie kopuł ochronnych wroga (x3.4 obr.!)', status: 'queued' });
    } else if (u.role === 'tunnel_warden') {
      tasks.push({ label: 'Priorytet: przechwytywanie podkopywaczy i Wiertnic (+130% obr.!)', status: 'queued' });
    } else if (u.role === 'crown_champion') {
      tasks.push({ label: 'Elita Korony: przebicie pancerza + aura leczenia', status: 'queued' });
    } else if (u.role === 'engineer' || u.role === 'dlc_mine_sapper') {
      tasks.push({ label: isWave ? 'Ładunki wybuchowe (AOE + kopuły + maszyny)' : `Szybkie budowanie, naprawa i zasypywanie (${def.repairMult || 2.2}x)`, status: 'queued' });
    } else if (def.range > 3) {
      tasks.push({ label: 'Zajmowanie dostępnych murów (+25% zasięgu) · omijanie kopuł', status: 'queued' });
    } else {
      tasks.push({ label: isWave ? 'Walka wręcz i przełamywanie kopuł wroga' : 'Warta w szyku obronnym', status: 'queued' });
    }

    return tasks;
  }

  // =========================================================================
  // 7. KOPUŁY OCHRONNE, POMOCNICY WALKI, STATUSY (BURN/POISON) I ZDOLNOŚCI KRÓLA
  // =========================================================================
  function findCoveringDome(enemies, px, py) {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || e.hp <= 0 || (e.domeHp || 0) <= 0 || (e.domeRadius || 0) <= 0) continue;
      if (Math.hypot(e.x + 0.5 - px, e.y + 0.2 - py) <= e.domeRadius) return e;
    }
    return null;
  }

  function hitEnemyDome(domeOwner, rawDmg, mult, callbacks) {
    const dmg = Math.max(4, Math.round(rawDmg * mult));
    domeOwner.domeHp = Math.max(0, (domeOwner.domeHp || 0) - dmg);
    if (callbacks.onDomeHit) callbacks.onDomeHit(domeOwner.x, domeOwner.y, dmg);
    if (domeOwner.domeHp <= 0) {
      domeOwner.domeRegenTimer = domeOwner.domeRegenDelay || 9.0;
      if (callbacks.onDomeBreak) callbacks.onDomeBreak(domeOwner.x, domeOwner.y, domeOwner.domeRadius);
    }
  }

  function applyStatusToEnemy(e, type, dur, dps) {
    if (!e || e.hp <= 0) return;
    if (type === 'burn') {
      e.burnTimer = Math.max(e.burnTimer || 0, dur);
      e.burnDps = Math.max(e.burnDps || 0, dps);
    } else if (type === 'poison') {
      e.poisonTimer = Math.max(e.poisonTimer || 0, dur);
      e.poisonDps = Math.max(e.poisonDps || 0, dps);
    }
  }

  function applyStatusToUnit(u, type, dur, dps) {
    if (!u || u.hp <= 0) return;
    if (type === 'burn') {
      u.burnTimer = Math.max(u.burnTimer || 0, dur);
      u.burnDps = Math.max(u.burnDps || 0, dps);
    } else if (type === 'poison') {
      u.poisonTimer = Math.max(u.poisonTimer || 0, dur);
      u.poisonDps = Math.max(u.poisonDps || 0, dps);
    }
  }

  function damageUnit(session, unit, rawDmg, callbacks, opts = {}) {
    const sil = S();
    if (!unit || unit.hp <= 0) return;
    const st = sil.getUnitEffectiveStats(unit);
    const effArmor = opts.armorPierce ? st.armor * 0.4 : st.armor;
    let finalDmg = Math.max(2, Math.round(rawDmg - effArmor * 0.6));
    if (opts.shieldBlocked) finalDmg = Math.max(1, Math.round(finalDmg * (opts.armorPierce ? 0.6 : 0.35)));
    unit.hp -= finalDmg;
    if (opts.shieldBlocked && callbacks.onShieldBlock) callbacks.onShieldBlock(unit.x, unit.y);
    if (callbacks.onHit) callbacks.onHit(unit.x, unit.y, finalDmg, opts.shieldBlocked ? '#38bdf8' : (opts.color || '#f87171'), false);
    if (unit.hp <= 0 && session.defense.phase === 'active') session.defense.waveAlliesLost += 1;
  }

  function deployEnemyTroops(session, carrier, callbacks, label) {
    const sil = S();
    const count = carrier.troopsInside || 0;
    carrier.troopsInside = 0;
    const baseX = sil.clamp(Math.round(carrier.x), session.world.kingX + 4, session.world.width - 5);
    const groundY = session.world.surfaceY[baseX] - 1;
    const dropY = carrier.isFlying ? Math.min(groundY, Math.round(carrier.y) + 1) : Math.max(2, Math.round(carrier.y) - 1);

    for (let k = 0; k < count; k++) {
      const kind = k === 0 ? 'shieldbearer' : (carrier.scaleHp > 2.2 ? 'berserker_enemy' : 'raider');
      const spawned = spawnEnemyFromKind(session, kind, carrier.scaleHp, carrier.scaleDmg, baseX + (k - 1), dropY, 'free', Math.max(1, (carrier.tier || 1) - 1));
      if (carrier.isFlying) {
        spawned.falling = true;
        spawned.safeDrop = true;
      } else {
        sil.enforceEntitySurface(spawned, session.world, 'enemy');
      }
      session.defense.enemies.push(spawned);
    }
    if (callbacks.onToast && label) callbacks.onToast(label);
  }

  function damageEnemy(session, enemy, rawDmg, killerUnit, callbacks, opts = {}) {
    const sil = S();
    if (!enemy || enemy.hp <= 0) return;
    const isArrow = Boolean(opts.isArrow);
    const armorPierce = Boolean(opts.armorPierce);
    const isCrit = Boolean(opts.isCrit);

    let dmg = rawDmg * (isCrit ? 1.65 : 1.0);
    if (isArrow && !armorPierce && enemy.arrowResist > 0) dmg = dmg * (1 - enemy.arrowResist);
    const effArmor = armorPierce ? Math.floor((enemy.armor || 0) * 0.22) : (enemy.armor || 0);
    const finalDmg = Math.max(3, Math.round(dmg - effArmor * 0.55));
    enemy.hp -= finalDmg;

    const hitColor = opts.color || (isCrit
      ? '#fb923c'
      : (isArrow && enemy.arrowResist > 0.35 && !armorPierce ? '#94a3b8' : '#fde047'));
    if (callbacks.onHit) callbacks.onHit(enemy.x, enemy.y, finalDmg, hitColor, isCrit);

    if (enemy.hp <= 0) {
      const aura = sil.getAuraMultiplier(session);
      const rewardGold = Math.round(enemy.reward * (aura.goldKillMult || 1.0));
      session.resources.gold += rewardGold;
      session.economy.progress.totalKills += 1;
      session.economy.progress.totalCrownsEarned += rewardGold;
      if (isArrow) session.defense.waveRangedKills += 1;
      else session.defense.waveMeleeKills += 1;
      if (killerUnit) killerUnit.kills = (killerUnit.kills || 0) + 1;

      const eDef = sil.ENEMY_MAP.get(enemy.kind);
      if (eDef && eDef.explodeOnDeath) {
        session.world.structures.forEach((st) => {
          if (st.underConstruction) return;
          const bDef = sil.BLOCK_MAP.get(st.defId);
          if (bDef && !bDef.autoOnly && !bDef.isEnemyStruct && Math.hypot(st.x - enemy.x, st.y - enemy.y) <= 2.6) {
            st.hp -= Math.round(55 * (enemy.scaleDmg || 1));
            if (st.hp <= 0) {
              sil.unregisterStructure(session.world, st.uid, callbacks);
              if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(st);
            }
          }
        });
        if (callbacks.onExplosion) callbacks.onExplosion(enemy.x, enemy.y);
      }

      if (enemy.troopsInside > 0) {
        deployEnemyTroops(session, enemy, callbacks, `${eDef ? eDef.name : 'Pojazd'} wysadził oddział szturmowy!`);
      }
      if (callbacks.onEnemyKilled) callbacks.onEnemyKilled(enemy, rewardGold);
    }
  }

  function triggerKingPower(session, powerId, callbacks = {}) {
    const sil = S();
    if (!session || !session.defense) return { ok: false, reason: 'Brak aktywnej sesji.' };
    const pDef = sil.KING_POWER_MAP.get(powerId);
    if (!pDef) return { ok: false, reason: 'Nieznana zdolność Króla.' };

    const def = session.defense;
    if (def.phase !== 'active') return { ok: false, reason: 'Zdolności Króla można używać podczas trwającej fali!' };

    const cds = def.kingPowers || (def.kingPowers = { arrow_volley: 0, war_horn: 0, emergency_repair: 0 });
    if ((cds[powerId] || 0) > 0) {
      return { ok: false, reason: `${pDef.name} odnawia się jeszcze ${Math.ceil(cds[powerId])}s.` };
    }
    if (!sil.canAfford(session.resources, pDef.cost)) {
      return { ok: false, reason: `Za mało surowców na: ${pDef.name}.` };
    }

    const world = session.world;
    const aura = sil.getAuraMultiplier(session);

    if (powerId === 'arrow_volley') {
      const aliveEnemies = def.enemies.filter((e) => e && e.hp > 0 && e.burrowState !== 'underground');
      if (aliveEnemies.length === 0) return { ok: false, reason: 'Brak widocznych wrogów na powierzchni do ostrzału.' };

      sil.spendResources(session.resources, pDef.cost);
      cds[powerId] = pDef.cooldown;

      aliveEnemies.sort((a, b) => {
        const score = (en) => (en.x) - ((en.domeHp || 0) > 0 ? 18 : 0) - (en.kind.indexOf('boss') === 0 ? 14 : 0);
        return score(a) - score(b);
      });

      const volleyCount = 14;
      const baseDmg = Math.round((46 + def.waveNumber * 4.5) * aura.atkMult);
      const ox = world.kingX + 1.5;
      const oy = world.kingGroundY - 4.4;

      for (let i = 0; i < volleyCount; i++) {
        const tgt = aliveEnemies[i % Math.min(aliveEnemies.length, 6)];
        const jitterX = (session.rng ? session.rng.range(-2.1, 2.1) : ((i % 5) - 2) * 0.85);
        const tx = sil.clamp(tgt.x + 0.5 + jitterX, world.kingX + 6, world.width - 3);
        const ty = tgt.y + (tgt.isFlying ? -0.3 : 0.2);
        const flightT = sil.clamp(Math.abs(tx - ox) / 21.0 + (i % 4) * 0.07, 0.55, 1.45);
        const gAcc = 5.0;

        def.projectiles.push({
          x: ox + (i % 3) * 0.4,
          y: oy - (i % 2) * 0.5,
          vx: (tx - ox) / flightT,
          vy: (ty - oy - 0.5 * gAcc * flightT * flightT) / flightT,
          dmg: baseDmg,
          color: '#fb923c',
          kind: 'fire_arrow',
          armorPierce: true,
          appliesBurn: true,
          domeBreakerMult: 1.85,
          antiAirMult: 1.4,
          splashRadius: 2.0,
          ownerUnit: null,
          life: flightT + 0.45
        });
      }

      if (callbacks.onKingPower) callbacks.onKingPower('arrow_volley', { x: ox, y: oy, count: volleyCount });
      return { ok: true, msg: 'Deszcz Strzał z Warowni Króla! 14 płonących strzał w locie!' };
    }

    if (powerId === 'war_horn') {
      sil.spendResources(session.resources, pDef.cost);
      cds[powerId] = pDef.cooldown;

      let buffed = 0;
      for (let i = 0; i < session.units.length; i++) {
        const u = session.units[i];
        if (!u || u.hp <= 0) continue;
        u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.30));
        u.buffTimer = Math.max(u.buffTimer || 0, 10.0);
        u.buffAtkMult = Math.max(u.buffAtkMult || 1.0, 1.30);
        u.buffSpdMult = Math.max(u.buffSpdMult || 1.0, 1.20);
        u.buffArmorBonus = Math.max(u.buffArmorBonus || 0, 3);
        buffed++;
      }

      if (callbacks.onKingPower) callbacks.onKingPower('war_horn', { x: world.kingX + 2, y: world.kingGroundY - 2, count: buffed });
      return { ok: true, msg: `Róg Zbiórki! Wyleczono i wzmocniono ${buffed} obrońców na 10s!` };
    }

    if (powerId === 'emergency_repair') {
      sil.spendResources(session.resources, pDef.cost);
      cds[powerId] = pDef.cooldown;

      let repaired = 0;
      let rearmed = 0;
      world.structures.forEach((st) => {
        if (st.underConstruction) return;
        const bDef = sil.BLOCK_MAP.get(st.defId);
        if (!bDef || bDef.isEnemyStruct) return;
        if (st.hp < st.maxHp) {
          st.hp = Math.min(st.maxHp, st.hp + Math.round(st.maxHp * 0.35));
          repaired++;
        }
        if (bDef.isPitfall && ((st.pitfallCooldown || 0) > 0 || (st.pitfallOpenTimer || 0) > 0)) {
          st.pitfallCooldown = 0;
          st.pitfallOpenTimer = 0;
          rearmed++;
        }
      });

      const throneHeal = Math.min(160, def.throne.maxHp - def.throne.hp);
      def.throne.hp = Math.min(def.throne.maxHp, def.throne.hp + 160);
      if (rearmed > 0) world.navVersion += 1;

      if (callbacks.onKingPower) callbacks.onKingPower('emergency_repair', { x: world.kingX + 2, y: world.kingGroundY - 2, repaired, rearmed });
      return {
        ok: true,
        msg: `Awaryjna Naprawa! Odbudowano ${repaired} budowli${throneHeal > 0 ? `, Tron +${Math.round(throneHeal)} HP` : ''}${rearmed > 0 ? `, uzbrojono ${rearmed} zapadni` : ''}!`
      };
    }

    return { ok: false, reason: 'Nieobsługiwana zdolność.' };
  }

  function fireAllyProjectile(session, u, uStats, target, aura, elevated, callbacks) {
    const sil = S();
    const def = sil.UNIT_MAP.get(u.role) || sil.UNITS[0];
    const isCannon = u.role === 'cannoneer';
    const isGrenade = u.role === 'engineer' || u.role === 'dlc_mine_sapper';
    const isSaperDlc = u.role === 'dlc_mine_sapper';
    const isArcane = Boolean(def.isArcane);
    const isSkyHunter = u.role === 'sky_hunter';
    const isCrit = uStats.critChance > 0 && session.rng.chance(uStats.critChance);

    u.atkCooldown = isCannon ? 2.15 : (isGrenade ? (isSaperDlc ? 1.65 : 1.85) : (isArcane ? 1.45 : (isSkyHunter ? 0.92 : (u.role === 'merc_crossbow' ? 0.80 : (u.role === 'crossbowman' ? 1.15 : 1.00)))));

    const dx = target.x - u.x;
    const dy = (target.y - (target.isFlying ? 0.8 : 0.4)) - (u.y - 0.35);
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
        appliesBurn: isSaperDlc,
        domeBreakerMult: def.domeBreakerMult || 1.8,
        splashRadius: def.splashRadius || 2.3, ownerUnit: u, life: flightT + 0.35
      });
      if (callbacks.onShoot) callbacks.onShoot(false);
      return;
    }

    const spd = isArcane ? 21 : (isSkyHunter ? 27 : (isCannon ? 18 : 23));
    const gravComp = isArcane ? 0 : (isSkyHunter ? 0.65 : (isCannon ? 2.2 : 1.25));
    const kind = isArcane ? 'arcane_orb' : (isSkyHunter ? 'ballista_bolt' : (isCannon ? 'cannonball' : 'arrow'));

    session.defense.projectiles.push({
      x: u.x + 0.5, y: u.y + 0.1,
      vx: (dx / dist) * spd, vy: (dy / dist) * spd - gravComp,
      dmg: Math.round(uStats.dmg * aura.atkMult * (elevated ? 1.2 : 1.0)),
      color: isCrit ? '#fb923c' : (isArcane ? '#e879f9' : (isSkyHunter ? '#38bdf8' : (def.armorPierce ? '#c084fc' : '#fde047'))),
      kind,
      armorPierce: Boolean(def.armorPierce || isCannon || isArcane),
      antiAirMult: def.antiAirMult || 1.0,
      domeBreakerMult: def.domeBreakerMult || 1.0,
      isCrit,
      splashRadius: def.splashRadius || 0, ownerUnit: u, life: 2.6
    });
    if (callbacks.onShoot) callbacks.onShoot(isCannon || isArcane);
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

  function findNearestBlockingWallForStuckEnemy(world, ex, ey) {
    const sil = S();
    let best = null;
    let bestD = 3.6;
    world.structures.forEach((st) => {
      if (st.underConstruction) return;
      const def = sil.BLOCK_MAP.get(st.defId);
      if (!def || def.isEnemyStruct || def.autoOnly || !def.solidForEnemy || (def.isGate && st.isOpen)) return;
      if (st.x > ex + 0.6) return;
      const d = distToStructureRect(st, ex, ey);
      if (d < bestD) { bestD = d; best = { st, def }; }
    });
    return best;
  }

  // =========================================================================
  // 8. GŁÓWNA PĘTLA AI JEDNOSTEK GRACZA (v10.3 — ZERO ZACINANIA I JO-JO!)
  // =========================================================================
  function applyCommanderAuras(session, dt, isWave, callbacks) {
    const sil = S();
    const units = session.units;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u || u.hp <= 0) continue;
      u.buffTimer = Math.max(0, (u.buffTimer || 0) - dt);
      if (u.buffTimer <= 0) {
        u.buffAtkMult = 1.0; u.buffSpdMult = 1.0; u.buffArmorBonus = 0;
      }
    }

    for (let i = 0; i < units.length; i++) {
      const cmd = units[i];
      if (!cmd || cmd.hp <= 0) continue;
      const cDef = sil.UNIT_MAP.get(cmd.role);
      if (!cDef || !cDef.commandAura) continue;

      const lvl = cmd.level || 1;
      const isBanner = cmd.role === 'dlc_royal_bannerman';
      const rad = (isBanner ? 6.0 : 6.5) + (lvl - 1) * 0.5;
      const atkM = (isBanner ? 1.18 : 1.22) + (lvl - 1) * 0.03;
      const spdM = (isBanner ? 1.10 : 1.12) + (lvl - 1) * 0.02;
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
        const healAmt = (isBanner ? 12 : 14) + lvl * 3;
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
    const isWarden = u.role === 'tunnel_warden';

    let locked = null;
    let lockedDist = Infinity;
    if (u.targetEnemyId) {
      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (e && e.hp > 0 && !e.isFlying && e.id === u.targetEnemyId) {
          if (e.burrowState !== 'underground' || isWarden) {
            locked = e;
            lockedDist = Math.hypot(e.x - u.x, e.y - u.y);
          }
          break;
        }
      }
    }

    let best = locked;
    let bestScore = locked ? (-lockedDist + 3.2) : -1e9;
    for (let j = 0; j < enemies.length; j++) {
      const e = enemies[j];
      if (!e || e.hp <= 0 || e.isFlying) continue;
      if (e.burrowState === 'underground' && !isWarden) continue;

      const d = Math.hypot(e.x - u.x, e.y - u.y);
      let sc = -d;
      if (uDef.antiBurrowerMult && e.isBurrower) sc += 22.0;
      if ((e.domeHp || 0) > 0 && d < 16) sc += 10.5;
      if (uDef.antiHeavyMult && (e.isVehicle || e.isCavalry)) sc += 6.0;
      if (e.isBridgeBuilder && d < 12) sc += 4.5;
      if ((e.kind === 'catapult' || e.kind === 'trebuchet' || e.kind === 'war_cannon') && d < 18) sc += 5.5;
      if (sc > bestScore) { bestScore = sc; best = e; }
    }
    u.targetEnemyId = best ? best.id : null;
    return best;
  }

  function selectBestVisibleRangedTarget(session, u, effRange) {
    const sil = S();
    const world = session.world;
    const enemies = session.defense.enemies;
    const uDef = sil.UNIT_MAP.get(u.role) || sil.UNITS[0];
    const isArcLob = u.role === 'engineer' || u.role === 'dlc_mine_sapper' || u.role === 'battle_mage';
    const isDomeBreaker = Boolean(uDef.isArcane || (uDef.domeBreakerMult || 1) >= 1.5);

    let bestVisible = null;
    let bestScore = -1e9;
    let nearestBlocked = null;
    let nearestBlockedDist = Infinity;

    for (let j = 0; j < enemies.length; j++) {
      const e = enemies[j];
      if (!e || e.hp <= 0) continue;
      if (e.burrowState === 'underground') continue;
      const d = Math.hypot(e.x - u.x, e.y - u.y);
      if (d > effRange + 4) continue;

      const losOk = e.isFlying || uDef.isArcane || sil.hasLineOfSight(world, u.x, u.y, e.x, e.y, { startYOffset: isArcLob ? -0.35 : 0.28 });
      if (d <= effRange && losOk) {
        let sc = -d;
        const underDome = Boolean(findCoveringDome(enemies, e.x + 0.5, e.y + 0.2));

        // Mądra selekcja celów wobec kopuł: łamacze kopuł biją w kopuły, zwykli łucznicy omijają kopuły gdy mają wolny cel!
        if (isDomeBreaker && ((e.domeHp || 0) > 0 || underDome)) sc += 28;
        else if (!isDomeBreaker && underDome) sc -= 28;

        if (uDef.antiAirMult && e.isFlying) sc += 28;
        if (e.isSummoner || e.isHealer) sc += 15;
        if (e.enemyAura) sc += 14;
        if (e.isBridgeBuilder) sc += 13;
        if (e.kind === 'sapper' || e.kind === 'bomb_runner' || e.kind === 'pyromancer') sc += 9;
        if ((u.role === 'cannoneer' || u.role === 'engineer' || u.role === 'dlc_mine_sapper') && e.isVehicle) sc += 12;
        if ((u.role === 'crossbowman' || u.role === 'merc_crossbow') && (e.armor >= 6 || e.kind === 'heavy_crossbow')) sc += 8;

        if (sc > bestScore) { bestScore = sc; bestVisible = e; }
      } else if (d < nearestBlockedDist) {
        nearestBlockedDist = d;
        nearestBlocked = e;
      }
    }
    return { bestVisible, nearestBlocked };
  }

  function assignMinerNextDigOrder(session, u) {
    const world = session.world;
    const picked = findReachableDigOrder(session, u);
    if (!picked) {
      u.assignedDigKey = null;
      return null;
    }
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
    u.minerIdleGrace = 2.0;
    u.lastDigX = u.x;
    u.lastDigY = u.y;
    return picked.ord;
  }

  function tickUnits(session, dt, callbacks) {
    const sil = S();
    const world = session.world;
    const def = session.defense;
    const isWave = def.phase === 'active';
    const aura = sil.getAuraMultiplier(session);
    const now = session.economy.progress.playTimeSec;
    const unreach = getUnreachableCache(session);

    if (isWave) {
      tickCombatAutonomy(session, dt, callbacks);
    } else if (world.digOrders.size > 0) {
      tickManualDigFailsafe(session, dt, callbacks);
    }

    applyCommanderAuras(session, dt, isWave, callbacks);
    const activeSites = !isWave ? assignConstructionBuilders(session) : [];
    const formation = computeArmyFormation(session);
    const usedBuilderSpots = new Set();

    const allyGravCb = {
      onFallDamage(ent, dmg) {
        damageUnit(session, ent, dmg, callbacks, { armorPierce: true });
      }
    };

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

      if ((u.burnTimer || 0) > 0) {
        u.burnTimer = Math.max(0, u.burnTimer - dt);
        u.hp -= (u.burnDps || 6) * dt;
      }
      if ((u.poisonTimer || 0) > 0) {
        u.poisonTimer = Math.max(0, u.poisonTimer - dt);
        u.hp -= (u.poisonDps || 5) * dt;
      }
      if (u.hp <= 0) {
        if (session.defense.phase === 'active') session.defense.waveAlliesLost += 1;
        if (session.selectedUnitId === u.id) session.selectedUnitId = null;
        session.units.splice(i, 1);
        continue;
      }

      if (u.contractSec > 0) {
        u.contractSec -= dt;
        if (u.contractSec <= 0) {
          if (session.selectedUnitId === u.id) session.selectedUnitId = null;
          session.units.splice(i, 1);
          if (callbacks.onToast) callbacks.onToast(`${u.name} zakończył swój kontrakt najemniczy.`);
          continue;
        }
      }

      if (sil.stepEntityGravity(u, world, dt, 'ally', allyGravCb)) {
        u.stateLabel = 'Spada na podłoże';
        continue;
      }

      const uDef = sil.UNIT_MAP.get(u.role) || sil.UNITS[0];
      const uStats = sil.getUnitEffectiveStats(u);

      if (u.jumpArc) {
        u.stateLabel = 'Przeskakuje nad wyrwą';
        sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally', callbacks);
        continue;
      }

      u.atkCooldown = Math.max(0, u.atkCooldown - dt);
      u.repathTimer = Math.max(0, u.repathTimer - dt);
      u.stateLockTimer = Math.max(0, (u.stateLockTimer || 0) - dt);
      u.idleWaitTimer = Math.max(0, (u.idleWaitTimer || 0) - dt);

      if (tryAllyEscapePit(session, u, dt)) {
        u.stateLabel = 'Wychodzi z wykopu';
        sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally', callbacks);
        continue;
      }

      if (uDef.auraHeal) {
        u.healPulseCd = Math.max(0, (u.healPulseCd || 0) - dt);
        if (u.healPulseCd <= 0) {
          u.healPulseCd = 3.0;
          let healedAny = false;
          const palHeal = (u.role === 'crown_champion' ? 28 : 20) + ((u.level || 1) - 1) * 4;
          for (let j = 0; j < session.units.length; j++) {
            const ally = session.units[j];
            if (ally && ally.hp > 0 && ally.hp < ally.maxHp && Math.hypot(ally.x - u.x, ally.y - u.y) <= 5.0) {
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
        const bRad = bLvl >= 4 ? 8.0 : 5.0;
        if (Math.hypot(u.x - (st.x + 1), u.y - st.y) < bRad) {
          const bHeal = bLvl >= 7 ? 45 : (bLvl >= 6 ? 38 : (bLvl >= 5 ? 30 : (bLvl >= 3 ? 22 : 15)));
          if (bHeal > healRate) healRate = bHeal;
        }
      });
      if (healRate > 0 && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + healRate * dt);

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
        if (!isRanged && e.isFlying) continue;
        if (e.burrowState === 'underground' && u.role !== 'tunnel_warden') continue;
        const d = Math.hypot(e.x - u.x, e.y - u.y);
        if (d < nearestDist) { nearestDist = d; nearestEnemy = e; }
      }

      // --- A. ROZKAZY RĘCZNE (Z OCHRONĄ ANTY-STUCK) ---
      if (u.orderMode === 'move' || u.orderMode === 'retreat') {
        const tgt = u.orderTarget;
        if (tgt && Math.hypot(u.x - tgt.x, u.y - tgt.y) > 0.95) {
          u.stateLabel = u.orderMode === 'retreat' ? 'Wraca do Warowni' : 'Marsz na rozkaz';
          const prevX = u.x;
          if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion || u.path.length === 0) {
            const climbHelp = (u.moveStuckTimer || 0) >= 1.4;
            sil.setEntityTarget(u, world, tgt.x, tgt.y, 'ally', {
              repathInterval: 0.7, canClimbWalls: climbHelp, maxNodes: 1800
            });
          }
          sil.moveEntityAlongPath(u, world, dt, uStats.speed * 1.08, 'ally', callbacks);

          if (Math.abs(u.x - prevX) < 0.015) {
            u.moveStuckTimer = (u.moveStuckTimer || 0) + dt;
            if (u.moveStuckTimer >= 2.8) {
              u.moveStuckTimer = 0;
              u.orderMode = u.orderMode === 'retreat' ? 'auto' : 'hold';
              u.orderTarget = u.orderMode === 'hold' ? { x: Math.round(u.x), y: Math.round(u.y) } : null;
              u.path = [];
            }
          } else {
            u.moveStuckTimer = 0;
          }
          continue;
        } else {
          u.moveStuckTimer = 0;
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
        } else if (nearestEnemy && nearestDist <= effRange && nearestEnemy.burrowState !== 'underground') {
          u.facing = nearestEnemy.x >= u.x ? 1 : -1;
          if (u.atkCooldown <= 0) {
            let bonus = 1.0;
            if (uDef.antiHeavyMult && (nearestEnemy.isVehicle || nearestEnemy.isCavalry)) bonus *= uDef.antiHeavyMult;
            if (uDef.antiBurrowerMult && nearestEnemy.isBurrower) bonus *= uDef.antiBurrowerMult;
            const isCrit = uStats.critChance > 0 && session.rng.chance(uStats.critChance);
            u.atkCooldown = u.role === 'merc_berserker' ? 0.58 : 0.80;
            damageEnemy(session, nearestEnemy, Math.round(uStats.dmg * aura.atkMult * bonus), u, callbacks, { isCrit, armorPierce: Boolean(uDef.armorPierce) });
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
              nearBridge.hp -= Math.round(uStats.dmg * (u.role === 'engineer' || u.role === 'dlc_mine_sapper' ? 1.8 : 1.0));
              if (callbacks.onStructHit) callbacks.onStructHit(nearBridge, uStats.dmg, false);
              if (nearBridge.hp <= 0) {
                sil.unregisterStructure(world, nearBridge.uid, callbacks);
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
            sil.moveEntityAlongPath(u, world, dt, uStats.speed * 1.05, 'ally', callbacks);
          }
        } else {
          const safeX = world.kingX + 4 + (u.id % 5);
          const safeY = world.surfaceY[safeX] - 1;
          if (Math.hypot(u.x - safeX, u.y - safeY) > 1.5) {
            u.stateLabel = 'Schronienie przy zamku';
            if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
              sil.setEntityTarget(u, world, safeX, safeY, 'ally', { repathInterval: 1.2, maxNodes: 2400 });
            }
            sil.moveEntityAlongPath(u, world, dt, uStats.speed * 1.15, 'ally', callbacks);
          } else {
            u.stateLabel = 'Bezpieczny przy zamku';
            u.vx = 0;
          }
        }
        continue;
      }

      // --- C. WZNOSZENIE PLACÓW BUDOWY (Z WYKRYWANIEM NIEOSIĄGALNYCH PLACÓW) ---
      if (!isWave && activeSites.length > 0 && isBuilderRole(u.role) && u.assignedBuildUid) {
        const site = world.structures.get(u.assignedBuildUid);
        if (site && site.underConstruction && !unreach.sites.has(site.uid)) {
          const bDef = sil.BLOCK_MAP.get(site.defId);
          const reach = (bDef && bDef.isBridge) ? 2.65 : 2.35;
          const distToSite = distToStructureRect(site, u.x, u.y);

          if (distToSite <= reach) {
            u.vx = 0; u.path = []; u.buildStuckTimer = 0;
            u.facing = (site.x + site.w * 0.5) >= u.x ? 1 : -1;
            u.isBuildingNow = true;
            site.activeBuilders = (site.activeBuilders || 0) + 1;

            const roleMult = (u.role === 'engineer' || u.role === 'dlc_mine_sapper') ? (uDef.repairMult || 2.2) : 1.0;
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
            if (!stand) {
              unreach.sites.add(site.uid);
              u.assignedBuildUid = null;
              u.path = [];
            } else {
              usedBuilderSpots.add(`${stand.x},${stand.y}`);
              u.stateLabel = `Idzie budować: ${bDef ? bDef.name : 'obiekt'}`;
              const prevX = u.x;
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion || u.path.length === 0) {
                const ok = sil.setEntityTarget(u, world, stand.x, stand.y, 'ally', {
                  repathInterval: 0.9, allowPartial: false, canClimbWalls: (u.buildStuckTimer || 0) >= 1.2, maxNodes: 1800
                });
                if (!ok) {
                  unreach.sites.add(site.uid);
                  u.assignedBuildUid = null;
                  u.path = [];
                  continue;
                }
              }
              sil.moveEntityAlongPath(u, world, dt, uStats.speed * 1.08, 'ally', callbacks);

              if (Math.abs(u.x - prevX) < 0.015) {
                u.buildStuckTimer = (u.buildStuckTimer || 0) + dt;
                if (u.buildStuckTimer >= 3.2) {
                  unreach.sites.add(site.uid);
                  u.assignedBuildUid = null;
                  u.buildStuckTimer = 0;
                  u.path = [];
                }
              } else {
                u.buildStuckTimer = 0;
              }
            }
          }
          continue;
        } else {
          u.assignedBuildUid = null;
        }
      }

      // --- D. AUTO AI WOJSKA ---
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
            if (u.repathTimer <= 0 || u.path.length === 0) {
              sil.setEntityTarget(u, world, healX, healY, 'ally', { repathInterval: 1.0, canClimbWalls: true, maxNodes: 1600 });
            }
            sil.moveEntityAlongPath(u, world, dt, uStats.speed * 1.15, 'ally', callbacks);
          } else {
            u.stateLabel = 'Leczy rany'; u.vx = 0;
          }
          continue;
        }

        if ((u.role === 'engineer' || u.role === 'dlc_mine_sapper') && !isWave) {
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
            if (distToStructureRect(damaged, u.x, u.y) <= 2.2) {
              u.vx = 0; u.isBuildingNow = true;
              u.stateLabel = `Naprawa inżynieryjna (${uDef.repairMult || 2.2}x)`;
              damaged.hp = Math.min(damaged.maxHp, damaged.hp + 34 * (uDef.repairMult || 2.2) * uStats.workMult * aura.workMult * dt);
            } else if (stand) {
              u.stateLabel = 'Idzie naprawić fortyfikacje';
              if (u.repathTimer <= 0) sil.setEntityTarget(u, world, stand.x, stand.y, 'ally', { repathInterval: 1.0 });
              sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally', callbacks);
            }
            continue;
          }

          const crater = findCraterToAutoFill(session, u);
          if (crater && crater.stand) {
            if (Math.hypot(u.x - crater.x, u.y - (crater.y - 1)) <= 2.5) {
              u.vx = 0; u.isBuildingNow = true; u.facing = crater.x >= u.x ? 1 : -1;
              u.stateLabel = 'Zasypuje wyrwę po podkopie';
              u.fillWorkProg = (u.fillWorkProg || 0) + 1.45 * uStats.workMult * dt;
              if (u.fillWorkProg >= 1.0) {
                u.fillWorkProg = 0;
                const fillY = crater.depth <= 2 ? (crater.y + crater.depth - 1) : crater.y;
                sil.autoFillTileByWorker(session, crater.x, fillY, callbacks);
              }
            } else {
              u.stateLabel = 'Idzie zasypać wyrwę';
              if (u.repathTimer <= 0 || u.path.length === 0) sil.setEntityTarget(u, world, crater.stand.x, crater.stand.y, 'ally', { repathInterval: 1.0 });
              sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally', callbacks);
            }
            continue;
          }
        }

        const getFormationMoveSpeed = (targetX) => {
          if (
            formation.hasFormation && !elevated && targetX > u.x + 1.2 &&
            formation.slowestMovingX < Infinity && u.x > formation.slowestMovingX + 3.4 &&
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
              sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally', callbacks);
            } else {
              u.vx = 0;
              u.facing = bestVisible.x >= u.x ? 1 : -1;
              u.stateLabel = bestVisible.isFlying ? 'Ostrzał przeciwlotniczy' : (u.role === 'battle_mage' ? 'Zaklęcia arkanów' : (elevated ? 'Ostrzał z murów' : 'Ostrzał z tylnej linii'));
            }
            if (u.atkCooldown <= 0) fireAllyProjectile(session, u, uStats, bestVisible, aura, elevated, callbacks);
          } else if (nearestBlocked) {
            u.stateLabel = 'Szuka czystej linii strzału';
            if (u.repathTimer <= 0 || u.path.length === 0) {
              const vantage = findVantagePointWithLOS(world, u, nearestBlocked, effRange);
              if (vantage) sil.setEntityTarget(u, world, vantage.x, vantage.y, 'ally', { repathInterval: 1.1 });
              else {
                const highSpot = findBestHighSpotForRanged(session, u, nearestBlocked);
                if (highSpot && Math.hypot(u.x - highSpot.x, u.y - highSpot.y) > 0.8) {
                  sil.setEntityTarget(u, world, highSpot.x, highSpot.y, 'ally', { repathInterval: 1.1, allowPartial: false });
                } else if (u.formationSlot) {
                  sil.setEntityTarget(u, world, u.formationSlot.x, u.formationSlot.y, 'ally', { repathInterval: 0.9 });
                }
              }
            }
            sil.moveEntityAlongPath(u, world, dt, getFormationMoveSpeed(nearestBlocked.x), 'ally', callbacks);
          } else {
            const highSpot = findBestHighSpotForRanged(session, u, nearestEnemy);
            if (highSpot && Math.hypot(u.x - highSpot.x, u.y - highSpot.y) > 0.75) {
              u.stateLabel = 'Wchodzi na mury';
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion || u.path.length === 0) {
                const ok = sil.setEntityTarget(u, world, highSpot.x, highSpot.y, 'ally', { repathInterval: 1.3, allowPartial: false, maxNodes: 1400 });
                if (!ok) {
                  unreach.spots.add(`${highSpot.x},${highSpot.y}`);
                  u.reservedSpot = null;
                }
              }
              sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally', callbacks);
            } else if (!elevated && u.formationSlot && Math.hypot(u.x - u.formationSlot.x, u.y - u.formationSlot.y) > 0.9) {
              const spd = getFormationMoveSpeed(u.formationSlot.x);
              u.stateLabel = spd < uStats.speed * 0.8 ? 'Czeka na formację' : 'Zajmuje tylną linię szyku';
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
                sil.setEntityTarget(u, world, u.formationSlot.x, u.formationSlot.y, 'ally', { repathInterval: 1.2 });
              }
              sil.moveEntityAlongPath(u, world, dt, spd, 'ally', callbacks);
            } else {
              const nearBridge = findVeryCloseEnemyBridge(world, u);
              if (nearBridge) {
                u.vx = 0; u.facing = nearBridge.x >= u.x ? 1 : -1;
                u.stateLabel = 'Niszczy wrogi most';
                if (u.atkCooldown <= 0) {
                  u.atkCooldown = 1.05;
                  nearBridge.hp -= Math.round(uStats.dmg * (u.role === 'engineer' || u.role === 'dlc_mine_sapper' ? 1.8 : 1.0));
                  if (callbacks.onStructHit) callbacks.onStructHit(nearBridge, uStats.dmg, false);
                  if (nearBridge.hp <= 0) {
                    sil.unregisterStructure(world, nearBridge.uid, callbacks);
                    if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(nearBridge);
                  }
                }
              } else {
                u.stateLabel = elevated ? 'Warta na murach' : 'Tylna linia formacji';
                u.vx = 0; u.facing = 1;
              }
            }
          }
        } else {
          const meleeTarget = selectBestMeleeTarget(session, u, uDef);
          const engageDist = u.role === 'tunnel_warden' ? 24.0 : (u.formationRole === 'front' ? 12.5 : 9.5);

          if (
            meleeTarget && (
              Math.hypot(meleeTarget.x - u.x, meleeTarget.y - u.y) <= engageDist ||
              meleeTarget.x <= formation.anchorX + 7 ||
              (meleeTarget.domeHp || 0) > 0 ||
              (u.role === 'tunnel_warden' && meleeTarget.isBurrower)
            )
          ) {
            // Strażnik Tuneli polujący na podziemnego Kretowca czeka na powierzchni nad punktem jego wynurzenia!
            if (meleeTarget.burrowState === 'underground' && u.role === 'tunnel_warden') {
              const ambX = sil.clamp(Math.round(meleeTarget.burrowExitX || meleeTarget.x), world.kingX + 4, world.width - 5);
              const ambY = world.surfaceY[ambX] - 1;
              if (Math.hypot(u.x - ambX, u.y - ambY) > 1.1) {
                u.stateLabel = 'Przechwytuje podkop!';
                if (u.repathTimer <= 0 || u.path.length === 0) {
                  sil.setEntityTarget(u, world, ambX, ambY, 'ally', { repathInterval: 0.75 });
                }
                sil.moveEntityAlongPath(u, world, dt, uStats.speed * 1.12, 'ally', callbacks);
              } else {
                u.vx = 0;
                u.facing = meleeTarget.x >= u.x ? 1 : -1;
                u.stateLabel = 'Czeka na wynurzenie podkopu';
              }
              continue;
            }

            const d = Math.hypot(meleeTarget.x - u.x, meleeTarget.y - u.y);
            if (d <= effRange) {
              u.vx = 0;
              u.facing = meleeTarget.x >= u.x ? 1 : -1;
              u.stateLabel = uDef.commandAura ? 'Dowodzi w walce' : (u.role === 'crown_champion' ? 'Natarł Czempion!' : (u.formationRole === 'front' ? 'Ściana tarcz — walka' : 'Walka wręcz'));
              if (u.atkCooldown <= 0) {
                let bonus = 1.0;
                if (uDef.antiHeavyMult && (meleeTarget.isVehicle || meleeTarget.isCavalry)) bonus *= uDef.antiHeavyMult;
                if (uDef.antiBurrowerMult && meleeTarget.isBurrower) bonus *= uDef.antiBurrowerMult;
                const isCrit = uStats.critChance > 0 && session.rng.chance(uStats.critChance);
                u.atkCooldown = u.role === 'merc_berserker' ? 0.58 : (u.role === 'pikeman' ? 0.88 : 0.76);
                damageEnemy(session, meleeTarget, Math.round(uStats.dmg * aura.atkMult * bonus), u, callbacks, { isCrit, armorPierce: Boolean(uDef.armorPierce) });
              }
            } else {
              const spd = getFormationMoveSpeed(meleeTarget.x);
              u.stateLabel = spd < uStats.speed * 0.8 ? 'Czeka na formację' : (u.role === 'tunnel_warden' && meleeTarget.isBurrower ? 'Poluje na podkopywacza' : 'Szarżuje w szyku');
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
                sil.setEntityTarget(u, world, meleeTarget.x, meleeTarget.y, 'ally', { repathInterval: 0.65 });
              }
              sil.moveEntityAlongPath(u, world, dt, spd, 'ally', callbacks);
            }
          } else {
            const nearBridge = findVeryCloseEnemyBridge(world, u);
            if (nearBridge) {
              u.vx = 0; u.facing = nearBridge.x >= u.x ? 1 : -1;
              u.stateLabel = 'Rozbija wrogi most';
              if (u.atkCooldown <= 0) {
                u.atkCooldown = 0.9;
                nearBridge.hp -= Math.round(uStats.dmg);
                if (callbacks.onStructHit) callbacks.onStructHit(nearBridge, uStats.dmg, false);
                if (nearBridge.hp <= 0) {
                  sil.unregisterStructure(world, nearBridge.uid, callbacks);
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
              sil.moveEntityAlongPath(u, world, dt, spd * 0.92, 'ally', callbacks);
            } else {
              u.stateLabel = uDef.commandAura ? 'Dowodzi formacją' : (u.formationRole === 'front' ? 'Ściana tarcz (1. linia)' : 'Szyk bojowy (2. linia)');
              u.vx = 0; u.facing = 1;
            }
          }
        }
        continue;
      }

      // --- E. AUTO AI CYWILÓW (GÓRNICY CIĄGŁA PRACA + ROBOTNICY + ROLNICY) ---
      if (u.role === 'miner' || (u.role === 'worker' && world.digOrders.size > 0)) {
        if (u.role === 'miner' && world.digOrders.size === 0) {
          planAutonomousMinerDig(session);
        }

        let activeOrder = u.assignedDigKey ? world.digOrders.get(u.assignedDigKey) : null;
        if (activeOrder) {
          const tid = world.getTile(activeOrder.x, activeOrder.y);
          if (!sil.isSolidTerrain(tid) || tid === sil.TILES.BEDROCK || (activeOrder.skipUntil || 0) > now) {
            if (activeOrder.assignedUnitId === u.id) activeOrder.assignedUnitId = null;
            u.assignedDigKey = null;
            activeOrder = null;
          }
        }

        if (!activeOrder || (u.path.length === 0 && Math.hypot(u.x - activeOrder.x, u.y - activeOrder.y) > 1.85)) {
          activeOrder = assignMinerNextDigOrder(session, u);
          if (!activeOrder && u.role === 'miner') {
            // Brak natychmiastowych zleceń -> dopisz nowe na bieżąco i spróbuj jeszcze raz!
            if (planAutonomousMinerDig(session) > 0) {
              activeOrder = assignMinerNextDigOrder(session, u);
            }
          }
        }

        if (activeOrder) {
          const distToTile = Math.hypot(u.x - activeOrder.x, u.y - activeOrder.y);
          if (distToTile <= 1.85) {
            u.vx = 0; u.path = []; u.digStuckTimer = 0;
            u.minerIdleGrace = 2.5;
            u.facing = activeOrder.x >= u.x ? 1 : -1;
            u.stateLabel = activeOrder.auto ? 'Kopie tunele i rudy' : 'Kopie wyznaczony tunel';
            const digSpeed = (u.role === 'miner' ? 1.60 : 0.82) * uStats.workMult * aura.workMult;
            activeOrder.progress += digSpeed * dt;
            if (activeOrder.progress >= 1.0) {
              u.assignedDigKey = null;
              sil.finishDigOrder(session, activeOrder, u, callbacks);
              // NATYCHMIASTOWE ŁAŃCUCHOWANIE: planuj i przydziel kolejny blok bez wychodzenia na powierzchnię!
              if (u.role === 'miner') {
                planAutonomousMinerDig(session);
                assignMinerNextDigOrder(session, u);
              }
            }
          } else {
            u.stateLabel = activeOrder.auto ? 'Schodzi do kopalni' : 'Idzie kopać tunel';
            if (u.pathNavVersion !== world.navVersion && u.digStandTarget) {
              sil.setEntityTarget(u, world, u.digStandTarget.x, u.digStandTarget.y, 'ally', { allowPartial: false, repathInterval: 0.9, maxNodes: 2400 });
            }
            sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally', callbacks);

            if (Math.hypot(u.x - (u.lastDigX || u.x), u.y - (u.lastDigY || u.y)) < 0.08) {
              u.digStuckTimer = (u.digStuckTimer || 0) + dt;
              if (u.digStuckTimer >= 2.2) {
                activeOrder.skipUntil = now + 7.0;
                activeOrder.failCount = (activeOrder.failCount || 0) + 1;
                if (activeOrder.auto && activeOrder.failCount >= 2) {
                  world.digOrders.delete(`${activeOrder.x},${activeOrder.y}`);
                } else if (activeOrder.assignedUnitId === u.id) {
                  activeOrder.assignedUnitId = null;
                }
                u.assignedDigKey = null; u.path = []; u.digStuckTimer = 0;
                if (u.role === 'miner') {
                  planAutonomousMinerDig(session);
                  assignMinerNextDigOrder(session, u);
                }
              }
            } else {
              u.digStuckTimer = 0; u.lastDigX = u.x; u.lastDigY = u.y;
            }
          }
          continue;
        }

        // Górnik w podziemiach chwilowo bez celu dostaje krótką pauzę na odświeżenie kopalni (bez bezsensownego wchodzenia na górę!)
        if (u.role === 'miner' && Math.round(u.y) > world.surfaceY[gx]) {
          u.minerIdleGrace = Math.max(0, (u.minerIdleGrace || 0) - dt);
          if (u.minerIdleGrace > 0) {
            u.vx = 0;
            u.stateLabel = 'Szuka kolejnej żyły rudy';
            continue;
          }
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
          if (distToStructureRect(damaged, u.x, u.y) <= 2.2) {
            u.vx = 0; u.isBuildingNow = true; u.stateLabel = 'Naprawia mury';
            damaged.hp = Math.min(damaged.maxHp, damaged.hp + 34 * uStats.workMult * aura.workMult * dt);
          } else if (stand) {
            u.stateLabel = 'Idzie naprawiać';
            if (u.repathTimer <= 0) sil.setEntityTarget(u, world, stand.x, stand.y, 'ally', { repathInterval: 1.0 });
            sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally', callbacks);
          }
          continue;
        }

        const crater = findCraterToAutoFill(session, u);
        if (crater && crater.stand) {
          if (Math.hypot(u.x - crater.x, u.y - (crater.y - 1)) <= 2.5) {
            u.vx = 0; u.isBuildingNow = true; u.facing = crater.x >= u.x ? 1 : -1;
            u.stateLabel = 'Zasypuje wyrwę w gruncie';
            u.fillWorkProg = (u.fillWorkProg || 0) + 0.95 * uStats.workMult * aura.workMult * dt;
            if (u.fillWorkProg >= 1.0) {
              u.fillWorkProg = 0;
              const fillY = crater.depth <= 2 ? (crater.y + crater.depth - 1) : crater.y;
              sil.autoFillTileByWorker(session, crater.x, fillY, callbacks);
            }
          } else {
            u.stateLabel = 'Idzie zasypać wyrwę';
            if (u.repathTimer <= 0 || u.path.length === 0) sil.setEntityTarget(u, world, crater.stand.x, crater.stand.y, 'ally', { repathInterval: 1.0 });
            sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally', callbacks);
          }
          continue;
        }

        const sawmill = pickBalancedWorkplace(session, u, 'sawmill');
        if (sawmill) {
          const smX = sawmill.x + (u.id % sawmill.w);
          const smY = sawmill.y;
          if (Math.hypot(u.x - smX, u.y - smY) <= 1.2) {
            u.vx = 0; u.isBuildingNow = true; u.facing = 1;
            u.stateLabel = 'Tnie drewno w Tartaku';
          } else {
            u.stateLabel = 'Idzie do Tartaku';
            if (u.repathTimer <= 0 || u.path.length === 0) sil.setEntityTarget(u, world, smX, smY, 'ally', { repathInterval: 1.8 });
            sil.moveEntityAlongPath(u, world, dt, uStats.speed * 0.85, 'ally', callbacks);
          }
          continue;
        }
      }

      if (u.role === 'farmer') {
        const farm = pickBalancedWorkplace(session, u, 'farm_wheat');
        if (farm) {
          const slot = Math.floor((now * 0.2 + u.id) % farm.w);
          const fx = farm.x + slot;
          const fy = farm.y;
          if (Math.hypot(u.x - fx, u.y - fy) > 0.7) {
            u.stateLabel = 'Praca na farmie';
            if (u.repathTimer <= 0) sil.setEntityTarget(u, world, fx, fy, 'ally', { repathInterval: 2.0 });
            sil.moveEntityAlongPath(u, world, dt, uStats.speed * 0.65, 'ally', callbacks);
          } else {
            u.stateLabel = 'Zbiera plony'; u.vx = 0;
          }
          continue;
        }
      }

      if (Math.round(u.y) > world.surfaceY[gx]) {
        u.stateLabel = 'Wychodzi szybem na powierzchnię';
        if (u.repathTimer <= 0 || u.path.length === 0) {
          sil.setEntityTarget(u, world, world.kingX + 6, world.kingGroundY - 1, 'ally', { repathInterval: 1.2, maxNodes: 2400 });
        }
        sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally', callbacks);
        continue;
      }

      if (u.path.length > 0) {
        u.stateLabel = 'Spacer po osadzie';
        sil.moveEntityAlongPath(u, world, dt, uStats.speed * 0.55, 'ally', callbacks);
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

    resolveEntitySpacing(session.units, world, dt, 'ally');
  }
  // === KONIEC CZĘŚCI 3/4 — WKLEJ CZĘŚĆ 4/4 BEZPOŚREDNIO PONIŻEJ ===
   // =========================================================================
  // 9. AGRESYWNY REŻYSER FAL (ENDGAME DO 30. FALI + TIERY T1–T4 + PODGLĄD FALI)
  // =========================================================================
  function updateEnemyAdaptationAfterWave(session) {
    const sil = S();
    const def = session.defense;
    const mem = def.aiMemory;
    const frontWallX = findFrontmostPlayerWallX(session.world);

    const totalKills = Math.max(1, def.waveRangedKills + def.waveMeleeKills);
    const rangedRatio = def.waveRangedKills / totalKills;
    const meleeRatio = def.waveMeleeKills / totalKills;

    mem.rangedThreat = mem.rangedThreat * 0.65 + (rangedRatio > 0.52 ? 2.4 : 0.4);
    mem.meleeThreat = mem.meleeThreat * 0.65 + (meleeRatio > 0.55 ? 2.0 : 0.3);
    mem.wallThreat = mem.wallThreat * 0.65 + (def.waveWallStallSec > 9 ? 2.5 : 0.5);

    const throneDmgTaken = Math.max(0, def.waveStartThroneHp - def.throne.hp);
    const enemiesNeverReachedWall = (def.waveClosestEnemyX || session.world.spawnX) > frontWallX + 4;
    const easyWin = !def.isBreatherWave && throneDmgTaken === 0 && def.waveAlliesLost === 0 && (def.waveElapsedSec < 28 || enemiesNeverReachedWall);
    const hardFight = throneDmgTaken > 180 || def.waveAlliesLost >= 3 || def.throne.hp < def.throne.maxHp * 0.45;

    mem.needsBreather = Boolean(hardFight && def.waveNumber < sil.FINAL_WAVE - 1);

    if (enemiesNeverReachedWall && rangedRatio >= 0.50) {
      mem.longRangeSlaughterStreak = Math.min(5, (mem.longRangeSlaughterStreak || 0) + 1);
    } else if (hardFight) {
      mem.longRangeSlaughterStreak = 0;
    } else {
      mem.longRangeSlaughterStreak = Math.max(0, (mem.longRangeSlaughterStreak || 0) - 1);
    }

    if (easyWin) {
      mem.quickDefeatStreak = Math.min(4, (mem.quickDefeatStreak || 0) + 1);
      mem.intensityMult = sil.clamp((mem.intensityMult || 1.0) + 0.14, 0.85, 1.65);
      if (mem.quickDefeatStreak >= 2 || mem.longRangeSlaughterStreak >= 2) {
        mem.escalationLevel = Math.min(5, (mem.escalationLevel || 0) + 1);
      }
    } else if (hardFight) {
      mem.quickDefeatStreak = 0;
      mem.intensityMult = sil.clamp((mem.intensityMult || 1.0) - 0.16, 0.85, 1.65);
      mem.escalationLevel = Math.max(0, (mem.escalationLevel || 0) - 1);
    } else {
      mem.quickDefeatStreak = Math.max(0, (mem.quickDefeatStreak || 0) - 1);
    }

    const nextW = def.waveNumber + 1;
    const hasObstacles = findBridgeableObstacles(session.world).length > 0;

    if (nextW === sil.FINAL_WAVE) {
      mem.lastAdaptationNote = 'OSTATNIA FALA (30/30)! Nadciąga Imperator Oblężenia z całą flotą powietrzną, kopułami i wiertnicami — wygrana otworzy Wielki Kontratak!';
    } else if (mem.longRangeSlaughterStreak >= 2 && nextW >= 7) {
      mem.lastAdaptationNote = 'ALARM WYWIADU: Wróg widzi dominację Twoich strzelców! Kolejna fala rzuci KOPUŁY OCHRONNE, balony, podkopywaczy i ciężkie maszyny!';
    } else if (mem.needsBreather) {
      mem.lastAdaptationNote = 'Po ciężkim starciu wróg wyśle lżejszy zwiad — odbuduj mury, zasyp wyrwy i ulepsz wieże!';
    } else if (hasObstacles && nextW >= 2 && nextW <= 6) {
      mem.lastAdaptationNote = 'Wywiad: wróg szykuje Budowniczych z eskortą do zmostowania rzek i wykopanych rowów!';
    } else if (nextW === 7) {
      mem.lastAdaptationNote = 'Ostrzeżenie: na 7. fali pojawiają się Nosiciele Egidy z kopułą zatrzymującą strzały! Zbuduj Balistę lub użyj piechoty/granatów.';
    } else if (nextW === 8) {
      mem.lastAdaptationNote = 'Ostrzeżenie: nadciągają pierwsze Balony Bojowe! Odblokowałeś Łowcę Nieba i Obelisk Runiczny.';
    } else if (nextW === 9) {
      mem.lastAdaptationNote = 'Ostrzeżenie: Kretowcy Saperzy zaczną drążyć podkopy pod Twoimi murami! Odblokowałeś Maga Bitewnego.';
    } else if (mem.wallThreat > 1.8) {
      mem.lastAdaptationNote = 'Twoje mury zatrzymały szturm — wróg wysyła cięższe Tarany, Podkopywaczy i Bombowce!';
    } else {
      mem.lastAdaptationNote = `Eskalacja wroga: Poziom ${mem.escalationLevel || 0}/5. Na późnych falach pojawią się Weterani i Elita!`;
    }
  }

  function getNextWavePreview(session) {
    const sil = S();
    if (!session || !session.defense) {
      return { waveNumber: 1, isBoss: false, isBreather: false, isFinal: false, profileHint: 'Zwiad', tags: [] };
    }

    const w = session.defense.waveNumber;
    const mem = session.defense.aiMemory || {};
    const antiArcherPanic = (mem.longRangeSlaughterStreak || 0) >= 2 || (mem.rangedThreat || 0) > 1.7;
    const antiWall = (mem.wallThreat || 0) > 1.6 && w >= 2;
    const isFinal = w >= sil.FINAL_WAVE;
    const isBoss = w % 5 === 0 || isFinal;
    const isBreather = !isBoss && w >= 4 && (w === 4 || Boolean(mem.needsBreather));
    const hasObstacles = findBridgeableObstacles(session.world).length > 0;

    const tags = [];
    if (isFinal) tags.push({ id: 'boss', label: 'IMPERATOR', color: '#fde047', tip: 'Finałowy Boss: skup Obeliski, Magów, Czempionów i Balisty!' });
    else if (isBoss) tags.push({ id: 'boss', label: 'BOSS', color: '#f87171', tip: 'Potężny Boss: wspieraj obronę Zdolnościami Króla (Q/E/F) i Dowódcą.' });

    if (isBreather) {
      tags.push({ id: 'breather', label: 'Lżejszy zwiad', color: '#34d399', tip: 'Słabsza fala wytchnienia — dobry moment na naprawę i rozbudowę.' });
    } else {
      if (hasObstacles && w >= 2) tags.push({ id: 'bridges', label: 'Saperzy mostowi', color: '#fbbf24', tip: 'Kontra: zdejmuj Budowniczych z dystansu zanim położą most!' });
      if (w >= 7 && (antiArcherPanic || w % 2 === 1 || w >= 12)) tags.push({ id: 'domes', label: 'Kopuły', color: '#38bdf8', tip: 'Kontra: Obelisk Runiczny, Mag Bitewny, Kanonier lub wypad piechoty wręcz.' });
      if (w >= 8 && (w % 2 === 0 || antiArcherPanic || w >= 13)) tags.push({ id: 'air', label: 'Lotnictwo', color: '#a78bfa', tip: 'Kontra: Balista Przeciwlotnicza (+120%) i Łowca Nieba (+140%).' });
      if (w >= 9 && (w % 2 === 1 || antiWall || antiArcherPanic || w >= 15)) tags.push({ id: 'burrow', label: 'Podkopy', color: '#fb923c', tip: 'Kontra: Strażnik Tuneli (+130%) i obserwacja Radaru Sejsmicznego.' });
      if (w >= 3 && (antiWall || w % 2 === 1 || antiArcherPanic || w >= 12)) tags.push({ id: 'siege', label: 'Maszyny', color: '#f87171', tip: 'Kontra: Pikinierzy (+80%), Kanonierzy, Inżynierowie i Balista.' });
    }

    if (tags.length === 0) tags.push({ id: 'infantry', label: 'Piechota', color: '#cbd5e1', tip: 'Standardowe natarcie: ściana tarcz z przodu i łucznicy na murach.' });

    return {
      waveNumber: w,
      isBoss,
      isBreather,
      isFinal,
      profileHint: mem.lastAdaptationNote || 'Standardowe natarcie na Warownię.',
      tags: tags.slice(0, 4)
    };
  }

  function pickEnemyTierForWave(w, escLvl, rng) {
    if (w < 6 && escLvl < 2) return 1;
    const r = rng.next();
    if (w >= 22 || (w >= 18 && escLvl >= 3)) {
      if (r < 0.28) return 4;
      if (r < 0.65) return 3;
      return 2;
    }
    if (w >= 14 || (w >= 11 && escLvl >= 2)) {
      if (r < 0.14 + escLvl * 0.04) return 3;
      if (r < 0.55) return 2;
      return 1;
    }
    if (w >= 8 || escLvl >= 2) {
      if (r < 0.28 + escLvl * 0.06) return 2;
    }
    return 1;
  }

  function buildWaveComposition(session) {
    const sil = S();
    const w = session.defense.waveNumber;
    const diff = sil.DIFFICULTIES[session.world.config.difficulty] || sil.DIFFICULTIES.normal;
    const mem = session.defense.aiMemory;
    const escLvl = mem.escalationLevel || 0;
    const antiArcherPanic = (mem.longRangeSlaughterStreak || 0) >= 2 || mem.rangedThreat > 1.7;
    const antiWall = mem.wallThreat > 1.6 && w >= 2;
    const isFinalWave = w >= sil.FINAL_WAVE;
    const isBossWave = w % 5 === 0 || isFinalWave;
    const isBreather = !isBossWave && w >= 4 && (w === 4 || mem.needsBreather);
    mem.needsBreather = false;

    const baseCount = 4 + Math.floor(w * 1.95) + escLvl * 2;
    const mult = isFinalWave ? 1.45 : (isBreather ? 0.60 : (mem.intensityMult || 1.0));
    const totalInfantry = sil.clamp(Math.round(baseCount * mult), 4, 48);
    const hasBridgeableObstacles = findBridgeableObstacles(session.world).length > 0;

    let profileName = 'Zwiad rozbójników';
    if (isFinalWave) profileName = 'OSTATECZNE OBLĘŻENIE IMPERATORA (30/30)';
    else if (w === 20) profileName = 'Kopuły Arcymaga';
    else if (w === 15 || w === 25) profileName = 'Pochód Tytana Żelaza';
    else if (isBossWave) profileName = 'Wielkie Oblężenie Wodza';
    else if (isBreather) profileName = 'Lżejszy Zwiad (Wytchnienie)';
    else if (antiArcherPanic && w >= 7) profileName = 'Kontrofensywa Kopuł i Maszyn';
    else if (w >= 17 && w % 3 === 0) profileName = 'Nalot Floty Powietrznej';
    else if (w >= 11 && w % 4 === 1) profileName = 'Podziemny Szturm Kretowców';
    else if (hasBridgeableObstacles && w >= 2 && w <= 4) profileName = 'Przeprawa Saperów Mostowych';
    else if (antiWall && w >= 3) profileName = 'Szturm Wyburzeniowy';
    else if (w >= 14) profileName = 'Żelazna Armada Oblężnicza';
    else if (w >= 7) profileName = 'Natarcie Zmechanizowane';

    const vanguard = [];
    const spearhead = [];
    const mainForce = [];

    if (hasBridgeableObstacles && w >= 2 && !isBreather) {
      vanguard.push({ kind: w >= 12 ? 'tower_shield_elite' : 'shieldbearer', roleTag: 'vanguard' });
      vanguard.push({ kind: 'enemy_builder', roleTag: 'vanguard' });
      if (w >= 4) vanguard.push({ kind: 'enemy_builder', roleTag: 'vanguard' });
    }

    if (!isBreather) {
      if (w >= 7 && (antiArcherPanic || w % 2 === 1 || w >= 12)) {
        const domeCount = isFinalWave ? 3 : (antiArcherPanic ? Math.min(3, 1 + Math.floor(w / 9)) : 1);
        for (let d = 0; d < domeCount; d++) {
          const dKind = w >= 21 && d === 0 ? 'iron_bastion_wagon' : (w >= 14 ? 'dome_archon' : 'aegis_bearer');
          spearhead.push({ kind: dKind, roleTag: 'spearhead' });
        }
      }

      if (w >= 3 && (antiWall || w % 2 === 1 || antiArcherPanic)) {
        spearhead.push({ kind: w >= 11 ? 'iron_ram' : 'ram', roleTag: 'spearhead' });
        if (w >= 16 && (antiWall || escLvl >= 2)) spearhead.push({ kind: 'iron_ram', roleTag: 'spearhead' });
      }
      if (w >= 5 && (antiWall || w % 3 === 2 || w >= 15)) {
        spearhead.push({ kind: 'siege_tower', roleTag: 'spearhead' });
      }
      if (w >= 4 && (antiArcherPanic || w % 2 === 0 || w >= 12)) {
        const artKind = w >= 16 ? 'war_cannon' : (w >= 12 ? 'trebuchet' : 'catapult');
        spearhead.push({ kind: artKind, roleTag: 'spearhead' });
        if (w >= 14 && (antiArcherPanic || escLvl >= 2)) spearhead.push({ kind: w >= 18 ? 'trebuchet' : 'catapult', roleTag: 'spearhead' });
      }

      if (w >= 9 && (w % 2 === 1 || antiWall || antiArcherPanic || w >= 15)) {
        const burrowCnt = isFinalWave ? 4 : Math.min(3, 1 + Math.floor((w - 7) / 7) + (antiWall ? 1 : 0));
        for (let b = 0; b < burrowCnt; b++) {
          const bKind = w >= 19 && b === 0 ? 'drill_engine' : (w >= 15 ? 'tunnel_breaker' : 'mole_sapper');
          mainForce.push({ kind: bKind, roleTag: 'burrower' });
        }
      }

      if (w >= 8 && (w % 2 === 0 || antiArcherPanic || w >= 13)) {
        const airCnt = isFinalWave ? 5 : Math.min(4, 1 + Math.floor((w - 6) / 6) + (antiArcherPanic ? 1 : 0));
        for (let a = 0; a < airCnt; a++) {
          let aKind = 'war_balloon';
          if (w >= 23 && a === 0) aKind = 'sky_dreadnought';
          else if (w >= 18 && a % 3 === 1) aKind = 'sky_raider';
          else if (w >= 17 && a % 2 === 0) aKind = 'bomb_zeppelin';
          else if (w >= 13 && a % 2 === 1) aKind = 'drop_balloon';
          else if (w >= 10 && a % 2 === 1) aKind = 'sky_glider';
          mainForce.push({ kind: aKind, roleTag: 'air' });
        }
      }

      if (isFinalWave) {
        spearhead.push({ kind: 'boss_emperor', roleTag: 'spearhead', forceTier: 3 });
        spearhead.push({ kind: 'boss_titan', roleTag: 'spearhead', forceTier: 2 });
      } else if (w === 20) {
        spearhead.push({ kind: 'boss_archmage', roleTag: 'spearhead', forceTier: 2 });
      } else if (w === 15 || w === 25) {
        spearhead.push({ kind: 'boss_titan', roleTag: 'spearhead', forceTier: w === 25 ? 3 : 2 });
      } else if (isBossWave) {
        spearhead.push({ kind: 'boss', roleTag: 'spearhead', forceTier: w >= 10 ? 2 : 1 });
      }
    }

    const unlockedInfantry = sil.ENEMY_CATALOG.filter((e) => (
      e.minWave <= w && !e.isBoss && !e.isVehicle && !e.isFlying && !e.isBurrower && !e.isBridgeBuilder && !e.domeHp
    ));

    for (let i = 0; i < totalInfantry; i++) {
      let chosen = 'raider';
      if (isBreather) {
        const r = session.rng.next();
        if (w >= 4 && r < 0.25) chosen = 'wolf_rider';
        else if (r < 0.52) chosen = 'archer_enemy';
        else if (r < 0.74) chosen = 'climber';
      } else if (unlockedInfantry.length > 0) {
        let sumW = 0;
        const weights = unlockedInfantry.map((e) => {
          let wt = 1.0 + Math.max(0, e.minWave - 1) * (w >= 12 ? 0.28 : 0.14);
          if (antiArcherPanic && (e.arrowResist >= 0.4 || e.id === 'sniper_enemy' || e.id === 'assassin' || e.id === 'war_mage')) wt *= 2.4;
          if (antiWall && (e.structMult >= 2.0 || e.canClimb || e.id === 'pyromancer')) wt *= 2.0;
          if (w >= 14 && e.minWave <= 2) wt *= 0.35;
          sumW += wt;
          return wt;
        });
        let pick = session.rng.next() * sumW;
        for (let k = 0; k < unlockedInfantry.length; k++) {
          pick -= weights[k];
          if (pick <= 0) { chosen = unlockedInfantry[k].id; break; }
        }
      }
      mainForce.push({ kind: chosen, roleTag: (chosen === 'wolf_rider' || chosen === 'war_boar' || chosen === 'armored_lancer' || chosen === 'bomb_runner') ? 'flanker' : 'main' });
    }

    if (!isBreather && w >= 5 && !mainForce.some((x) => x.kind === 'war_shaman')) mainForce.push({ kind: 'war_shaman', roleTag: 'main' });
    if (!isBreather && w >= 12 && !mainForce.some((x) => x.kind === 'banner_orc')) mainForce.push({ kind: 'banner_orc', roleTag: 'main' });
    if (!isBreather && w >= 17 && !mainForce.some((x) => x.kind === 'necromancer')) mainForce.push({ kind: 'necromancer', roleTag: 'main' });

    const queue = [].concat(vanguard, spearhead, mainForce);
    const breatherScale = isBreather ? 0.88 : 1.0;
    const escBonus = 1 + escLvl * 0.08;
    const scaleHp = (1 + (w - 1) * 0.17 + Math.max(0, w - 12) * 0.05) * diff.enemyHpMult * breatherScale * escBonus;
    const scaleDmg = (1 + (w - 1) * 0.11 + Math.max(0, w - 15) * 0.03) * diff.enemyDmgMult * breatherScale;
    return { queue, profileName, isBreather, scaleHp, scaleDmg, escLvl };
  }

  function spawnEnemyFromKind(session, kind, scaleHp, scaleDmg, customX = null, customY = null, roleTag = 'main', forcedTier = null) {
    const sil = S();
    const world = session.world;
    const def = sil.ENEMY_MAP.get(kind) || sil.ENEMY_CATALOG[0];
    const w = session.defense.waveNumber;
    const escLvl = (session.defense.aiMemory && session.defense.aiMemory.escalationLevel) || 0;
    const tier = forcedTier !== null ? sil.clamp(forcedTier, 1, 4) : (def.isBoss ? 1 : pickEnemyTierForWave(w, escLvl, session.rng));
    const tSpec = sil.ENEMY_TIERS[tier - 1] || sil.ENEMY_TIERS[0];

    const sx = customX !== null ? sil.clamp(Math.round(customX), 12, world.width - 4) : (world.spawnX - 2);
    const baseGround = world.surfaceY[sx] - 1;
    const sy = customY !== null
      ? Math.round(customY)
      : (def.isFlying ? Math.max(2, Math.round(world.surfaceY[sx] - (def.flyAltitude || 6))) : baseGround);

    const id = session.nextEnemyId++;
    const hp = Math.round(def.hp * scaleHp * tSpec.hpMult);
    const domeMax = def.domeHp ? Math.round(def.domeHp * Math.min(2.6, 0.75 + scaleHp * 0.35) * tSpec.hpMult) : 0;
    const jitter = session.rng ? Number(session.rng.range(0.93, 1.07).toFixed(3)) : 1.0;

    return {
      id, kind: def.id, tier, roleTag, x: sx, y: sy, vx: 0, vy: 0, falling: false, fallStartY: sy, safeDrop: false,
      jumpArc: null, isJumping: false, inWater: false,
      hp, maxHp: hp,
      dmg: Math.round(def.dmg * scaleDmg * tSpec.dmgMult),
      armor: (def.armor || 0) + tSpec.armorBonus,
      arrowResist: Math.min(0.88, (def.arrowResist || 0) + (tier >= 3 ? 0.08 : 0)),
      armorPierce: Boolean(def.armorPierce),
      speed: Number((def.speed * jitter).toFixed(2)),
      range: def.range, structMult: def.structMult,
      reward: Math.round(def.reward * tSpec.rewardMult),
      isVehicle: Boolean(def.isVehicle), isCavalry: Boolean(def.isCavalry),
      isHealer: Boolean(def.isHealer), isBridgeBuilder: Boolean(def.isBridgeBuilder),
      isFlying: Boolean(def.isFlying), flyAltitude: def.flyAltitude || 6.0,
      bombInterval: def.bombInterval || 0, isAirRanged: Boolean(def.isAirRanged),
      dropPastWall: Boolean(def.dropPastWall),
      isBurrower: Boolean(def.isBurrower), burrowDepth: def.burrowDepth || 4,
      burrowDigSpeed: def.burrowDigSpeed || 1.5, burrowState: def.isBurrower ? 'surface' : null,
      burrowDigProg: 0, burrowExitX: 0,
      isMagicRanged: Boolean(def.isMagicRanged), isSummoner: Boolean(def.isSummoner),
      enemyAura: Boolean(def.enemyAura), canClimb: Boolean(def.canClimb || def.id === 'climber'),
      domeHp: domeMax, domeMaxHp: domeMax, domeRadius: def.domeRadius || 0,
      domeRegenDelay: def.domeRegenDelay || 9.0, domeRegenTimer: 0,
      troopsInside: def.carriesTroops || 0, buildProgress: 0,
      slowTimer: 0, slowMult: 1.0, auraBuffTimer: 0,
      burnTimer: 0, burnDps: 0, poisonTimer: 0, poisonDps: 0,
      stallTimer: 0, pitDigProg: 0, lastCheckX: sx,
      atkCooldown: 0, healCooldown: 2.0, summonCooldown: 5.5, fireAnim: 0,
      scaleHp, scaleDmg,
      path: [], pathNavVersion: 0, repathTimer: 0
    };
  }

  function startWaveNow(session, callbacks = {}) {
    const sil = S();
    const def = session.defense;
    if (def.phase !== 'prep') return { ok: false, reason: 'Fala jest już aktywna.' };

    // Automatyczne zamykanie otwartych bram przed atakiem
    let closedGates = 0;
    session.world.structures.forEach((st) => {
      if (!st.underConstruction && st.defId === 'gate_wood' && st.isOpen) {
        st.isOpen = false;
        closedGates++;
      }
    });
    if (closedGates > 0) {
      session.world.navVersion += 1;
      if (callbacks.onToast) callbacks.onToast(`Zamknięto automatycznie ${closedGates} otwartych bram przed oblężeniem.`);
    }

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
    def.waveClosestEnemyX = session.world.spawnX;

    def.spawnQueue = comp.queue.map((item) => ({
      kind: item.kind, roleTag: item.roleTag, forceTier: item.forceTier || null,
      scaleHp: comp.scaleHp, scaleDmg: comp.scaleDmg
    }));
    def.spawnTimer = 0;
    session.guide.steps.startedWave = true;

    const instantCount = Math.min(3, def.spawnQueue.length);
    for (let i = 0; i < instantCount; i++) {
      const item = def.spawnQueue.shift();
      const spawnCol = sil.clamp(session.world.spawnX - 2 - i, 12, session.world.width - 4);
      const eDef = sil.ENEMY_MAP.get(item.kind) || sil.ENEMY_CATALOG[0];
      const sy = session.world.surfaceY[spawnCol];
      const spawnRow = eDef.isFlying
        ? Math.max(2, Math.round(sy - (eDef.flyAltitude || 6)))
        : (session.world.getTile(spawnCol, sy) === sil.TILES.WATER ? sy : (sy - 1));
      const e = spawnEnemyFromKind(session, item.kind, item.scaleHp, item.scaleDmg, spawnCol, spawnRow, item.roleTag, item.forceTier);
      def.enemies.push(e);
    }
    def.spawnTimer = 0.9;

    if (callbacks.onWaveStart) callbacks.onWaveStart(def.waveNumber, comp.profileName, comp.isBreather);
    return { ok: true, waveNumber: def.waveNumber, count: comp.queue.length, isBreather: comp.isBreather };
  }

  // =========================================================================
  // 10. SPECJALNE AI: LOTNICTWO, PODKOPYWACZE (BEZPIECZNE WYJŚCIE), ZAPADNIA
  // =========================================================================
  function tickFlyingEnemy(session, e, dt, frontWallX, eProjs, callbacks) {
    const sil = S();
    const world = session.world;
    const def = session.defense;
    const auraSpd = (e.auraBuffTimer || 0) > 0 ? 1.25 : 1.0;
    const auraDmg = (e.auraBuffTimer || 0) > 0 ? 1.25 : 1.0;
    const effSpd = e.speed * (e.slowMult || 1.0) * auraSpd;

    const gx = sil.clamp(Math.round(e.x), 0, world.width - 1);
    const targetY = Math.max(2, world.surfaceY[gx] - (e.flyAltitude || 6));
    e.y += (targetY - e.y) * Math.min(1, dt * 3.0);

    if (e.dropPastWall && e.troopsInside > 0 && e.x <= Math.max(world.kingX + 10, frontWallX - 3)) {
      deployEnemyTroops(session, e, callbacks, 'Balon Desantowy zrzucił oddział za Twoimi murami!');
    }

    if (e.isAirRanged) {
      let target = null;
      let bestD = e.range;
      for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
        const u = session.units[uIdx];
        if (!u || u.hp <= 0) continue;
        const d = Math.hypot(u.x - e.x, u.y - e.y);
        if (d < bestD) { bestD = d; target = { x: u.x + 0.5, y: u.y + 0.2 }; }
      }
      if (!target) {
        world.structures.forEach((st) => {
          if (st.underConstruction) return;
          const bDef = sil.BLOCK_MAP.get(st.defId);
          if (!bDef || bDef.autoOnly || bDef.isEnemyStruct) return;
          const d = Math.hypot(st.x - e.x, st.y - e.y);
          if (d < bestD) { bestD = d; target = { x: st.x + st.w * 0.5, y: st.y - st.h * 0.5 }; }
        });
      }
      if (target) {
        e.vx = 0;
        if (e.atkCooldown <= 0) {
          e.atkCooldown = e.isMagicRanged ? 2.1 : 1.4;
          const dx = target.x - (e.x + 0.5);
          const dy = target.y - (e.y + 0.3);
          const dist = Math.max(0.3, Math.hypot(dx, dy));
          const spd = e.isMagicRanged ? 15 : 20;
          eProjs.push({
            x: e.x + 0.5, y: e.y + 0.4,
            vx: (dx / dist) * spd, vy: (dy / dist) * spd,
            dmg: Math.round(e.dmg * auraDmg),
            kind: e.isMagicRanged ? 'dark_orb' : 'arrow',
            life: 2.2
          });
          if (callbacks.onShoot) callbacks.onShoot(e.isMagicRanged);
        }
        if (e.x > world.kingX + 6) e.x -= effSpd * 0.28 * dt;
        return;
      }
    }

    if (e.bombInterval > 0 && e.atkCooldown <= 0) {
      let hasTargetBelow = Math.abs(e.x - world.kingX) < 4.5;
      if (!hasTargetBelow) {
        world.structures.forEach((st) => {
          if (!st.underConstruction && Math.abs((st.x + st.w * 0.5) - e.x) < 3.0) {
            const b = sil.BLOCK_MAP.get(st.defId);
            if (b && !b.autoOnly && !b.isEnemyStruct) hasTargetBelow = true;
          }
        });
      }
      if (!hasTargetBelow) {
        for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
          const u = session.units[uIdx];
          if (u && u.hp > 0 && Math.abs(u.x - e.x) < 2.6) { hasTargetBelow = true; break; }
        }
      }
      if (hasTargetBelow) {
        e.atkCooldown = e.bombInterval;
        eProjs.push({
          x: e.x + 0.5, y: e.y + 0.6,
          vx: -effSpd * 0.35, vy: 1.5,
          dmg: Math.round(e.dmg * auraDmg),
          kind: 'bomb', life: 3.0
        });
        if (callbacks.onShoot) callbacks.onShoot(true);
      }
    }

    if (e.x <= world.kingX + 2.5) {
      e.x = world.kingX + 2.5;
      e.vx = 0;
      if (e.bombInterval <= 0 && e.atkCooldown <= 0) {
        e.atkCooldown = 1.6;
        def.throne.hp = Math.max(0, def.throne.hp - Math.round(e.dmg * auraDmg));
        if (callbacks.onThroneHit) callbacks.onThroneHit(Math.round(e.dmg * auraDmg));
        if (def.throne.hp <= 0) { def.phase = 'defeat'; if (callbacks.onDefeat) callbacks.onDefeat(); }
      }
    } else {
      e.x -= effSpd * dt;
      e.vx = -effSpd;
    }
  }

  function pickSafeBurrowExitX(world, frontWallX, preferredX) {
    const sil = S();
    const minX = world.kingX + 6;
    const maxX = Math.max(minX + 1, frontWallX - 3);
    const startX = sil.clamp(preferredX, minX, maxX);

    for (let off = 0; off <= 12; off++) {
      const candidates = off === 0 ? [startX] : [startX - off, startX + off];
      for (let i = 0; i < candidates.length; i++) {
        const cx = candidates[i];
        if (cx < minX || cx > maxX) continue;
        const sy = world.surfaceY[cx];
        if (world.getTile(cx, sy) === sil.TILES.WATER) continue;
        const stAbove = sil.getStructureAt(world, cx, sy - 1);
        if (!stAbove || stAbove.defId === 'torch_post' || stAbove.defId === 'mine_shaft') return cx;
      }
    }
    return startX;
  }

  function tickBurrowerEnemy(session, e, dt, frontWallX, callbacks) {
    const sil = S();
    const world = session.world;
    const gx = sil.clamp(Math.round(e.x), 2, world.width - 3);
    const gy = sil.clamp(Math.round(e.y), 2, world.height - 4);
    const sy = world.surfaceY[gx];

    if (e.burrowState === 'surface') {
      if (e.x <= frontWallX + 7 && e.x > world.kingX + 12) {
        e.burrowState = 'digging_down';
        const rawPref = Math.min(frontWallX - 6, world.kingX + 12 + (e.id % 6));
        e.burrowExitX = pickSafeBurrowExitX(world, frontWallX, rawPref);
        e.burrowDigProg = 0;
        e.path = [];
        e.jumpArc = null;
        if (callbacks.onToast && !e._burrowNotified) {
          e._burrowNotified = true;
          callbacks.onToast('UWAGA: Podkopywacze drążą tunel pod Twoimi murami! Sprawdź Radar Sejsmiczny!');
        }
        return true;
      }
      return false;
    }

    if (e.burrowState === 'emerged') return false;

    const digStep = (nx, ny) => {
      if (!world.inBounds(nx, ny)) return false;
      const tid = world.getTile(nx, ny);
      if (tid === sil.TILES.BEDROCK || tid === sil.TILES.WATER) return false;
      if (sil.isSolidTerrain(tid)) {
        e.burrowDigProg += (e.burrowDigSpeed || 1.5) * dt;
        if (e.burrowDigProg >= 1.0) {
          e.burrowDigProg = 0;
          world.setTile(nx, ny, sil.TILES.AIR);
          sil.revealFogCircle(world, nx, ny, 3.2);
          if (callbacks.onDigComplete) callbacks.onDigComplete(nx, ny, tid, '');
          e.x = nx; e.y = ny;
        }
      } else {
        e.x += (nx - e.x) * Math.min(1, dt * 6);
        e.y += (ny - e.y) * Math.min(1, dt * 6);
        if (Math.hypot(nx - e.x, ny - e.y) < 0.18) { e.x = nx; e.y = ny; }
      }
      return true;
    };

    const targetDepthY = Math.min(world.height - 5, sy + (e.burrowDepth || 4));

    if (e.burrowState === 'digging_down') {
      if (gy < targetDepthY) {
        if (!digStep(gx, gy + 1)) e.burrowState = 'underground';
      } else {
        e.burrowState = 'underground';
      }
      return true;
    }

    if (e.burrowState === 'underground') {
      if (e.x > e.burrowExitX && gx > world.kingX + 5) {
        if (!digStep(gx - 1, gy)) e.burrowState = 'surfacing';
      } else {
        e.burrowState = 'surfacing';
      }
      return true;
    }

    if (e.burrowState === 'surfacing') {
      const surfRow = world.surfaceY[gx] - 1;
      const stAtSurf = sil.getActiveStructureAt(world, gx, surfRow);
      if (stAtSurf && stAtSurf.defId !== 'torch_post' && stAtSurf.defId !== 'mine_shaft' && gy <= surfRow + 2) {
        const altX = pickSafeBurrowExitX(world, frontWallX, gx - 2);
        if (altX !== gx && gx > world.kingX + 5) {
          e.burrowExitX = altX;
          e.burrowState = 'underground';
          return true;
        }
        stAtSurf.hp -= Math.round(e.dmg * 1.4 * dt);
        if (stAtSurf.hp <= 0) {
          sil.unregisterStructure(world, stAtSurf.uid, callbacks);
          if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(stAtSurf);
        } else {
          return true;
        }
      }

      if (gy > surfRow) {
        if (!digStep(gx, gy - 1)) e.burrowState = 'emerged';
      } else {
        e.y = surfRow;
        e.fallStartY = surfRow;
        e.burrowState = 'emerged';
        if (e.troopsInside > 0) {
          deployEnemyTroops(session, e, callbacks, 'Wiertnica Oblężnicza wynurzyła się i wysadziła załogę!');
        }
      }
      return true;
    }

    return false;
  }

  function checkPitfallTrapUnderEnemy(session, e, world, callbacks) {
    const sil = S();
    if (e.isFlying || e.falling || e.jumpArc) return false;
    const gx = sil.clamp(Math.round(e.x), 0, world.width - 1);
    const gy = sil.clamp(Math.round(e.y), 0, world.height - 2);
    const below = sil.getActiveStructureAt(world, gx, gy + 1);
    if (!below || below.defId !== 'trap_pitfall') return false;

    const bDef = sil.BLOCK_MAP.get('trap_pitfall');
    const lvl = below.level || 1;

    if ((below.pitfallOpenTimer || 0) > 0) {
      e.path = [];
      e.falling = true;
      e.fallStartY = e.y;
      return true;
    }

    if ((below.pitfallCooldown || 0) > 0) return false;

    const dmgTable = (bDef && bDef.dropDamages) || [46, 46, 60, 76, 94, 115];

    below.pitfallOpenTimer = 2.4;
    below.pitfallCooldown = sil.getPitfallResetTime(below);
    world.navVersion += 1;

    const trapDmg = Math.round((dmgTable[lvl] || 46) * (e.isVehicle ? 0.75 : 1.0));
    damageEnemy(session, e, trapDmg, null, callbacks, { armorPierce: lvl >= 4 });

    if (lvl >= 3 && e.hp > 0) {
      e.slowTimer = Math.max(e.slowTimer || 0, 3.5);
      e.slowMult = Math.min(e.slowMult || 1.0, lvl >= 5 ? 0.45 : (lvl === 4 ? 0.50 : 0.55));
    }

    if (e.hp > 0) {
      e.path = [];
      e.jumpArc = null;
      e.falling = true;
      e.fallStartY = e.y;
    }

    if (callbacks.onPitfallTrigger) callbacks.onPitfallTrigger(below, e);
    return true;
  }

  function tryEnemyEscapePit(session, e, dt, hasAliveBuilder, callbacks) {
    const sil = S();
    const world = session.world;
    if (e.isFlying || e.falling || e.jumpArc) return false;

    const gx = sil.clamp(Math.round(e.x), 2, world.width - 3);
    const gy = sil.clamp(Math.round(e.y), 2, world.height - 3);
    const leftX = sil.clamp(gx - 1, world.kingX + 3, world.width - 3);

    if (e.isVehicle && !hasAliveBuilder && e.stallTimer >= 3.6) {
      const belowLeft = world.getTile(leftX, gy + 1);
      const stBelowLeft = sil.getActiveStructureAt(world, leftX, gy + 1);
      if ((belowLeft === sil.TILES.AIR || belowLeft === sil.TILES.WATER) && !stBelowLeft) {
        sil.placeEnemyBridgeAt(world, leftX, gy + 1);
        e.stallTimer = 0.5;
        e.path = [];
        if (callbacks.onEnemyBridgeBuilt) callbacks.onEnemyBridgeBuilt(leftX, gy + 1);
        return true;
      }
    }

    const inPitOrBlockedByEarth = (
      gy >= world.surfaceY[gx] ||
      sil.isSolidTerrain(world.getTile(leftX, gy))
    );

    if (inPitOrBlockedByEarth && e.stallTimer >= 2.0) {
      const digTargets = [
        { x: leftX, y: gy - 1 },
        { x: leftX, y: gy },
        { x: gx, y: gy - 1 }
      ];

      let targetTile = null;
      for (let i = 0; i < digTargets.length; i++) {
        const c = digTargets[i];
        if (!world.inBounds(c.x, c.y)) continue;
        const tid = world.getTile(c.x, c.y);
        if (!sil.isSolidTerrain(tid) || tid === sil.TILES.BEDROCK || tid === sil.TILES.WATER) continue;
        const stAbove = sil.getActiveStructureAt(world, c.x, c.y - 1);
        const bDef = stAbove ? sil.BLOCK_MAP.get(stAbove.defId) : null;
        if (bDef && !bDef.autoOnly && !bDef.isEnemyStruct) continue;
        targetTile = { x: c.x, y: c.y, tid };
        break;
      }

      if (targetTile) {
        e.vx = 0;
        e.pitDigProg = (e.pitDigProg || 0) + dt * (e.isVehicle ? 1.45 : 1.15);
        if (e.pitDigProg >= 1.0) {
          e.pitDigProg = 0;
          world.setTile(targetTile.x, targetTile.y, sil.TILES.AIR);
          sil.revealFogCircle(world, targetTile.x, targetTile.y, 2.8);
          if (callbacks.onDigComplete) callbacks.onDigComplete(targetTile.x, targetTile.y, targetTile.tid, '');
          e.path = [];
          e.stallTimer = 0.6;
        }
        return true;
      }
    }

    if (e.stallTimer >= 8.5) {
      for (let off = 1; off <= 4; off++) {
        const escX = sil.clamp(gx - off, world.kingX + 4, world.width - 3);
        const escY = world.surfaceY[escX] - 1;
        if (sil.isStandable(world, escX, escY, 'enemy')) {
          e.x = escX;
          e.y = escY;
          e.fallStartY = escY;
          e.path = [];
          e.stallTimer = 0;
          e.pitDigProg = 0;
          return true;
        }
      }
    }

    return false;
  }

  // =========================================================================
  // 11. GŁÓWNA PĘTLA WALKI, WIEŻ (Z OMIJANIEM KOPUŁ) I 47 WROGÓW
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
    const hasHeavyThreat = def.enemies.some((e) => e && e.hp > 0 && (e.isVehicle || e.isFlying || (e.domeHp || 0) > 0 || e.kind.indexOf('boss') === 0));
    const rawIntensity = sil.clamp((def.enemies.length / 14) + (hasHeavyThreat ? 0.35 : 0), 0.15, 1.0);
    def.combatIntensity = (def.combatIntensity || 0) + (rawIntensity - (def.combatIntensity || 0)) * Math.min(1, dt * 2.5);

    if (def.spawnQueue.length > 0) {
      def.spawnTimer -= dt;
      if (def.spawnTimer <= 0) {
        const next = def.spawnQueue.shift();
        def.enemies.push(spawnEnemyFromKind(session, next.kind, next.scaleHp, next.scaleDmg, null, null, next.roleTag, next.forceTier));
        const nextIsMainAfterVanguard = next.roleTag === 'vanguard' && def.spawnQueue.length > 0 && def.spawnQueue[0].roleTag !== 'vanguard';
        def.spawnTimer = nextIsMainAfterVanguard ? 2.8 : (next.kind === 'ram' || next.kind === 'iron_ram' || next.kind === 'siege_tower' || next.kind === 'catapult' ? 1.4 : 0.65);
      }
    }

    // 1. Wieże gracza: Wieża Łucznicza, Balista Przeciwlotnicza, Obelisk Runiczny
    const aura = sil.getAuraMultiplier(session);
    world.structures.forEach((st) => {
      if (st.underConstruction) return;
      const bDef = sil.BLOCK_MAP.get(st.defId);
      if (!bDef || !bDef.isTower) return;
      st.fireCooldown = Math.max(0, (st.fireCooldown || 0) - dt);
      if (st.fireCooldown > 0) return;

      const lvl = st.level || 1;
      const effRange = bDef.range + (lvl - 1) * (bDef.isBallista ? 1.8 : 1.5);
      const ox = st.x + st.w * 0.5;
      const oy = st.y - st.h + 0.6;

      let maxTargets = 1;
      if (bDef.isBallista) maxTargets = lvl >= 5 ? 2 : 1;
      else if (bDef.isArcane) maxTargets = lvl >= 6 ? 3 : (lvl >= 4 ? 2 : 1);
      else maxTargets = lvl >= 6 ? 3 : (lvl >= 4 ? 2 : 1);

      const visibleTargets = [];
      for (let i = 0; i < def.enemies.length; i++) {
        const e = def.enemies[i];
        if (!e || e.hp <= 0 || e.burrowState === 'underground') continue;
        const d = Math.hypot(e.x - ox, e.y - oy);
        if (d >= effRange) continue;
        const losOk = bDef.isArcane || e.isFlying || sil.hasLineOfSight(world, st.x + 0.5, st.y - st.h, e.x, e.y);
        if (!losOk) continue;

        let sc = -d;
        const underDome = Boolean(findCoveringDome(def.enemies, e.x + 0.5, e.y + 0.2));
        if (bDef.isBallista) {
          if (e.isFlying) sc += 42;
          if (e.isVehicle) sc += 18;
          if (underDome && lvl < 6) sc -= 20;
        } else if (bDef.isArcane) {
          if ((e.domeHp || 0) > 0) sc += 48;
          if (e.armor >= 8) sc += 14;
        } else {
          if (underDome) sc -= 26;
          if (e.isHealer || e.isSummoner) sc += 12;
          if (e.isBridgeBuilder) sc += 11;
          if (e.kind === 'sapper' || e.kind === 'bomb_runner') sc += 9;
        }
        visibleTargets.push({ e, sc });
      }

      if (visibleTargets.length > 0) {
        visibleTargets.sort((a, b) => b.sc - a.sc);
        const hasArcherNearby = !bDef.isArcane && session.units.some((u) => u.hp > 0 && (u.role === 'archer' || u.role === 'crossbowman' || u.role === 'sky_hunter') && Math.hypot(u.x - st.x, u.y - (st.y - 2)) < 3.5);
        let cd = bDef.fireInterval;
        if (bDef.isBallista && lvl >= 4) cd *= 0.80;
        if (!bDef.isBallista && !bDef.isArcane && lvl >= 7) cd *= 0.82;
        st.fireCooldown = (hasArcherNearby ? cd * 0.75 : cd) / aura.workMult;

        const shotCount = Math.min(maxTargets, visibleTargets.length);
        for (let tIdx = 0; tIdx < shotCount; tIdx++) {
          const target = visibleTargets[tIdx].e;
          const sx = ox + (shotCount > 1 ? (tIdx - (shotCount - 1) * 0.5) * 0.4 : 0);
          const dx = target.x + 0.5 - sx;
          const dy = target.y + (target.isFlying ? -0.4 : 0.2) - oy;
          const dist = Math.max(0.2, Math.hypot(dx, dy));

          if (bDef.isArcane) {
            const spd = 21;
            def.projectiles.push({
              x: sx, y: oy, vx: (dx / dist) * spd, vy: (dy / dist) * spd,
              dmg: Math.round(bDef.damage * (1 + (lvl - 1) * 0.30) * aura.atkMult),
              color: '#e879f9', kind: 'arcane_orb',
              armorPierce: true,
              piercesDome: lvl >= 7,
              domeBreakerMult: lvl >= 7 ? 4.5 : (lvl >= 3 ? 3.5 : 3.0),
              splashRadius: lvl >= 5 ? 2.2 : 0,
              appliesSlow: lvl >= 5,
              ownerUnit: null, life: 2.5
            });
          } else if (bDef.isBallista) {
            const spd = 28;
            def.projectiles.push({
              x: sx, y: oy, vx: (dx / dist) * spd, vy: (dy / dist) * spd - 0.55,
              dmg: Math.round(bDef.damage * (1 + (lvl - 1) * 0.30) * aura.atkMult),
              color: '#38bdf8', kind: 'ballista_bolt',
              armorPierce: lvl >= 3,
              antiAirMult: bDef.antiAirMult || 2.2,
              antiVehicleMult: bDef.antiVehicleMult || 1.65,
              domeBreakerMult: lvl >= 6 ? 1.8 : 1.0,
              splashRadius: 0, ownerUnit: null, life: 2.5
            });
          } else {
            const isFireTower = lvl >= 5;
            const spd = isFireTower ? 24 : 23;
            def.projectiles.push({
              x: sx, y: oy, vx: (dx / dist) * spd, vy: (dy / dist) * spd - 1.15,
              dmg: Math.round(bDef.damage * (1 + (lvl - 1) * 0.28) * aura.atkMult),
              color: isFireTower ? '#fb923c' : '#fbbf24',
              kind: isFireTower ? 'fire_arrow' : 'arrow',
              armorPierce: lvl >= 3,
              appliesBurn: isFireTower,
              splashRadius: isFireTower ? 1.85 : 0,
              ownerUnit: null, life: 2.35
            });
          }
        }
        if (callbacks.onShoot) callbacks.onShoot(bDef.isBallista || bDef.isArcane || lvl >= 5);
      }
    });

    // 2. Pociski gracza (Midpoint Check + Kopuły + Obelisk P7 + Podpalenie)
    for (let i = def.projectiles.length - 1; i >= 0; i--) {
      const p = def.projectiles[i];
      p.life -= dt;
      const gAcc = p.kind === 'arcane_orb' ? 0 : (p.kind === 'ballista_bolt' ? 2.2 : (p.kind === 'grenade' ? 9.5 : (p.kind === 'cannonball' ? 8.5 : 5.0)));
      const prevX = p.x;
      const prevY = p.y;
      p.vy += gAcc * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const midX = (prevX + p.x) * 0.5;
      const midY = (prevY + p.y) * 0.5;

      const domeOwner = findCoveringDome(def.enemies, midX, midY) || findCoveringDome(def.enemies, p.x, p.y);
      if (domeOwner) {
        const isArrowLike = (p.kind === 'arrow' || p.kind === 'fire_arrow' || p.kind === 'ballista_bolt') && (p.domeBreakerMult || 1) <= 1.0;
        const mult = isArrowLike ? (p.armorPierce ? 0.55 : 0.38) : (p.domeBreakerMult || 1.6);
        hitEnemyDome(domeOwner, p.dmg, mult, callbacks);

        if (p.piercesDome && domeOwner.hp > 0) {
          damageEnemy(session, domeOwner, Math.round(p.dmg * 0.65), p.ownerUnit, callbacks, { armorPierce: true, color: '#e879f9' });
        }

        if (p.kind === 'arcane_orb' && callbacks.onArcaneImpact) callbacks.onArcaneImpact(p.x, p.y);
        else if ((p.kind === 'cannonball' || p.kind === 'grenade') && callbacks.onCannonImpact) callbacks.onCannonImpact(p.x, p.y);
        def.projectiles.splice(i, 1);
        continue;
      }

      const gx = Math.floor(p.x);
      const gy = Math.floor(p.y);
      const hitGround = p.kind !== 'arcane_orb' && sil.isSolidTerrain(world.getTile(gx, gy));
      const hitStruct = p.kind !== 'arcane_orb' ? sil.getActiveStructureAt(world, gx, gy) : null;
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
        if (!e || e.hp <= 0 || e.burrowState === 'underground') continue;
        const hitR = e.isVehicle || e.isFlying || e.kind.indexOf('boss') === 0 ? 1.55 : 0.98;
        const ey = e.y + (e.isFlying ? -0.2 : 0.3);
        const ex = e.x + 0.5;
        if (Math.hypot(ex - p.x, ey - p.y) < hitR || Math.hypot(ex - midX, ey - midY) < hitR) {
          hitEnemy = e;
          break;
        }
      }

      if (p.life <= 0 || hitGround || hitBlockingWall || hitEnemy) {
        const isSplash = p.kind === 'cannonball' || p.kind === 'grenade' || p.kind === 'fire_arrow' || (p.kind === 'arcane_orb' && (p.splashRadius || 0) > 0);
        if (isSplash && (hitGround || hitEnemy || hitBlockingWall || p.life <= 0)) {
          const rad = p.splashRadius || 2.1;
          const vehBonus = p.kind === 'grenade' ? 1.6 : (p.kind === 'cannonball' ? 1.5 : 1.15);
          for (let j = 0; j < def.enemies.length; j++) {
            const e = def.enemies[j];
            if (!e || e.hp <= 0 || e.burrowState === 'underground') continue;
            if (Math.hypot(e.x + 0.5 - p.x, e.y + 0.3 - p.y) <= rad) {
              const mult = (e.isVehicle || e.kind.indexOf('boss') === 0) ? vehBonus : (e.isFlying && p.antiAirMult ? p.antiAirMult : 1.0);
              const splashFalloff = (p.kind === 'fire_arrow' && e !== hitEnemy) ? 0.65 : 1.0;
              damageEnemy(session, e, Math.round(p.dmg * mult * splashFalloff), p.ownerUnit, callbacks, {
                isArrow: p.kind === 'fire_arrow', armorPierce: true, isCrit: Boolean(p.isCrit && e === hitEnemy)
              });
              if (p.appliesSlow) { e.slowTimer = 2.5; e.slowMult = Math.min(e.slowMult || 1, 0.65); }
              if (p.appliesBurn && e.hp > 0) applyStatusToEnemy(e, 'burn', 3.8, Math.max(8, Math.round(p.dmg * 0.20)));
            }
          }
          if (p.kind === 'grenade') {
            world.structures.forEach((st) => {
              if (!st.underConstruction && st.defId === 'enemy_bridge' && Math.hypot(st.x + 0.5 - p.x, st.y - p.y) <= rad) {
                st.hp -= Math.round(p.dmg * 1.6);
                if (st.hp <= 0) { sil.unregisterStructure(world, st.uid, callbacks); if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(st); }
              }
            });
          }
          if (p.kind === 'arcane_orb' && callbacks.onArcaneImpact) callbacks.onArcaneImpact(p.x, p.y);
          else if (p.kind === 'fire_arrow' && callbacks.onFireArrowImpact) callbacks.onFireArrowImpact(p.x, p.y);
          else if (callbacks.onCannonImpact) callbacks.onCannonImpact(p.x, p.y);
        } else if (hitEnemy) {
          let mult = 1.0;
          if (hitEnemy.isFlying && p.antiAirMult) mult *= p.antiAirMult;
          if (hitEnemy.isVehicle && p.antiVehicleMult) mult *= p.antiVehicleMult;
          damageEnemy(session, hitEnemy, Math.round(p.dmg * mult), p.ownerUnit, callbacks, {
            isArrow: p.kind === 'arrow' || p.kind === 'ballista_bolt',
            armorPierce: p.armorPierce,
            isCrit: Boolean(p.isCrit)
          });
          if (p.appliesBurn && hitEnemy.hp > 0) applyStatusToEnemy(hitEnemy, 'burn', 3.5, Math.max(8, Math.round(p.dmg * 0.20)));
          if (p.kind === 'arcane_orb' && callbacks.onArcaneImpact) callbacks.onArcaneImpact(p.x, p.y);
        }
        def.projectiles.splice(i, 1);
      }
    }

    // 3. Pociski wrogów (Midpoint Check + Burn od Podpalacza + Poison od Miotacza Zarazy)
    const eProjs = def.enemyProjectiles || (def.enemyProjectiles = []);
    for (let i = eProjs.length - 1; i >= 0; i--) {
      const p = eProjs[i];
      p.life -= dt;
      const gAcc = p.kind === 'dark_orb' ? 0 : (p.kind === 'bomb' ? 14.0 : (p.kind === 'boulder' ? 11.5 : (p.kind === 'firebomb' ? 9.5 : 5.2)));
      const prevX = p.x;
      const prevY = p.y;
      p.vy += gAcc * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const midX = (prevX + p.x) * 0.5;
      const midY = (prevY + p.y) * 0.5;

      const gx = Math.floor(p.x);
      const gy = Math.floor(p.y);
      const hitTerrain = sil.isSolidTerrain(world.getTile(gx, gy));
      const hitStruct = sil.getActiveStructureAt(world, gx, gy);
      const hitPlayerStruct = Boolean(hitStruct && sil.BLOCK_MAP.get(hitStruct.defId) && !sil.BLOCK_MAP.get(hitStruct.defId).autoOnly && !sil.BLOCK_MAP.get(hitStruct.defId).isEnemyStruct);
      let impacted = p.life <= 0 || hitTerrain || hitPlayerStruct;

      if (!impacted && (p.kind === 'arrow' || p.kind === 'heavy_bolt')) {
        for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
          const u = session.units[uIdx];
          if (!u || u.hp <= 0) continue;
          const uDef = sil.UNIT_MAP.get(u.role);
          const isShield = Boolean((uDef && uDef.isShieldUnit) || u.formationRole === 'front');
          if (!isShield) continue;
          const hitEnd = Math.abs(u.x + 0.5 - p.x) < 1.05 && Math.abs(u.y + 0.2 - p.y) < 1.25;
          const hitMid = Math.abs(u.x + 0.5 - midX) < 1.05 && Math.abs(u.y + 0.2 - midY) < 1.25;
          if (hitEnd || hitMid) {
            damageUnit(session, u, p.dmg, callbacks, { armorPierce: p.kind === 'heavy_bolt', shieldBlocked: true });
            impacted = true;
            break;
          }
        }
      }

      if (!impacted && (p.kind === 'arrow' || p.kind === 'heavy_bolt' || p.kind === 'firebomb' || p.kind === 'dark_orb')) {
        for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
          const u = session.units[uIdx];
          if (!u || u.hp <= 0) continue;
          if (Math.hypot(u.x + 0.5 - p.x, u.y + 0.3 - p.y) < 0.85 || Math.hypot(u.x + 0.5 - midX, u.y + 0.3 - midY) < 0.85) {
            if (p.kind === 'arrow' || p.kind === 'heavy_bolt') {
              damageUnit(session, u, p.dmg, callbacks, { armorPierce: p.kind === 'heavy_bolt' });
            }
            impacted = true;
            break;
          }
        }
      }

      if (impacted) {
        if (p.kind === 'boulder' || p.kind === 'firebomb' || p.kind === 'bomb' || p.kind === 'dark_orb') {
          const isFire = p.kind === 'firebomb' && !p.isPoison;
          const isPoison = Boolean(p.isPoison);
          const isDark = p.kind === 'dark_orb';
          const rad = p.kind === 'bomb' ? 2.5 : (isFire || isPoison || isDark ? 2.1 : 2.4);
          world.structures.forEach((st) => {
            if (st.underConstruction) return;
            const bDef = sil.BLOCK_MAP.get(st.defId);
            if (!bDef || bDef.autoOnly || bDef.isEnemyStruct) return;
            if (Math.hypot(st.x + st.w * 0.5 - p.x, st.y - p.y) <= rad) {
              const isFlammableWood = (st.defId === 'wall_wood' || (st.defId === 'bridge_wood' && (st.level || 1) < 3) || st.defId === 'stairs_wood' || st.defId === 'house_cottage' || st.defId === 'sawmill');
              const woodBonus = isFire && isFlammableWood ? 1.8 : 1.0;
              st.hp -= Math.round(p.dmg * (isFire ? 1.2 * woodBonus : (isPoison ? 0.65 : 1.35)));
              if (callbacks.onStructHit) callbacks.onStructHit(st, p.dmg, !isFire && !isPoison);
              if (st.hp <= 0) { sil.unregisterStructure(world, st.uid, callbacks); if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(st); }
            }
          });
          session.units.forEach((u) => {
            if (u && u.hp > 0 && Math.hypot(u.x + 0.5 - p.x, u.y + 0.5 - p.y) <= rad) {
              damageUnit(session, u, Math.round(p.dmg * (isFire || isPoison || isDark ? 0.85 : 0.6)), callbacks, { armorPierce: isDark });
              if (isFire && u.hp > 0) applyStatusToUnit(u, 'burn', 3.5, 7);
              if (isPoison && u.hp > 0) applyStatusToUnit(u, 'poison', 4.0, 6);
            }
          });
          if (Math.abs(p.x - world.kingX) < 3.6) {
            def.throne.hp = Math.max(0, def.throne.hp - Math.round(p.dmg * 0.65));
            if (callbacks.onThroneHit) callbacks.onThroneHit(Math.round(p.dmg * 0.65));
          }
          if (callbacks.onBoulderImpact) callbacks.onBoulderImpact(p.x, p.y, isFire || isDark || isPoison);
        } else if (hitPlayerStruct) {
          hitStruct.hp -= Math.round(p.dmg * 0.5);
          if (hitStruct.hp <= 0) { sil.unregisterStructure(world, hitStruct.uid, callbacks); if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(hitStruct); }
        }
        eProjs.splice(i, 1);
      }
    }

    // 4. Aury wrogów (Chorąży Hordy / Imperator) i liderzy formacji
    for (let i = 0; i < def.enemies.length; i++) {
      const en = def.enemies[i];
      if (!en || en.hp <= 0) continue;
      en.auraBuffTimer = Math.max(0, (en.auraBuffTimer || 0) - dt);
    }
    let leadSiegeEngine = null;
    let activeBuilder = null;
    for (let i = 0; i < def.enemies.length; i++) {
      const en = def.enemies[i];
      if (!en || en.hp <= 0) continue;
      if (en.x < def.waveClosestEnemyX) def.waveClosestEnemyX = en.x;
      if ((en.kind === 'ram' || en.kind === 'iron_ram' || en.kind === 'siege_tower' || en.kind === 'iron_bastion_wagon') && (!leadSiegeEngine || en.x < leadSiegeEngine.x)) leadSiegeEngine = en;
      if (en.isBridgeBuilder && (!activeBuilder || en.x < activeBuilder.x)) activeBuilder = en;
      if (en.enemyAura) {
        for (let k = 0; k < def.enemies.length; k++) {
          const o = def.enemies[k];
          if (o && o.hp > 0 && Math.hypot(o.x - en.x, o.y - en.y) <= 6.2) o.auraBuffTimer = 0.6;
        }
      }
    }

    const frontWallX = findFrontmostPlayerWallX(world);
    const bridgeObstacles = findBridgeableObstacles(world);
    const throneTargetX = world.kingX + 3;

    const enemyGravCb = {
      onFallDamage(ent, dmg) {
        damageEnemy(session, ent, dmg, null, callbacks, { armorPierce: true });
      }
    };

    // 5. Pętla AI wrogów
    for (let i = def.enemies.length - 1; i >= 0; i--) {
      const e = def.enemies[i];
      if (!e || e.hp <= 0) {
        if (session.selectedEnemyId === (e && e.id)) session.selectedEnemyId = null;
        def.enemies.splice(i, 1);
        continue;
      }

      if ((e.burnTimer || 0) > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.hp -= (e.burnDps || 9) * dt;
      }
      if ((e.poisonTimer || 0) > 0) {
        e.poisonTimer = Math.max(0, e.poisonTimer - dt);
        e.hp -= (e.poisonDps || 8) * dt;
      }
      if (e.hp <= 0) {
        e.hp = 1;
        damageEnemy(session, e, 10, null, callbacks, { armorPierce: true, color: (e.burnTimer || 0) > 0 ? '#fb923c' : '#4ade80' });
        if (session.selectedEnemyId === e.id) session.selectedEnemyId = null;
        def.enemies.splice(i, 1);
        continue;
      }

      e.atkCooldown = Math.max(0, e.atkCooldown - dt);
      e.repathTimer = Math.max(0, e.repathTimer - dt);
      e.fireAnim = Math.max(0, (e.fireAnim || 0) - dt * 1.4);
      if ((e.slowTimer || 0) > 0) {
        e.slowTimer = Math.max(0, e.slowTimer - dt);
        if (e.slowTimer <= 0) e.slowMult = 1.0;
      }

      if ((e.domeMaxHp || 0) > 0 && (e.domeHp || 0) <= 0) {
        e.domeRegenTimer = Math.max(0, (e.domeRegenTimer || 0) - dt);
        if (e.domeRegenTimer <= 0) {
          e.domeHp = Math.round(e.domeMaxHp * 0.75);
          if (callbacks.onDomeHit) callbacks.onDomeHit(e.x, e.y, 0);
        }
      }

      if (e.isSummoner && def.enemies.length < 62) {
        e.summonCooldown = Math.max(0, (e.summonCooldown || 6) - dt);
        if (e.summonCooldown <= 0) {
          e.summonCooldown = e.kind === 'boss_emperor' ? 8.5 : 10.5;
          const cnt = e.kind === 'boss_emperor' ? 2 : 1;
          for (let s = 0; s < cnt; s++) {
            const skind = e.kind === 'boss_emperor' ? 'shieldbearer' : 'raider';
            const sx = sil.clamp(Math.round(e.x) - 1 - s, world.kingX + 5, world.width - 4);
            const spawned = spawnEnemyFromKind(session, skind, e.scaleHp * 0.85, e.scaleDmg * 0.85, sx, world.surfaceY[sx] - 1, 'free', 1);
            def.enemies.push(spawned);
          }
          if (callbacks.onShamanHeal) callbacks.onShamanHeal(e.x, e.y);
        }
      }

      if (e.isFlying) {
        tickFlyingEnemy(session, e, dt, frontWallX, eProjs, callbacks);
        continue;
      }

      if (e.isBurrower && tickBurrowerEnemy(session, e, dt, frontWallX, callbacks)) {
        continue;
      }

      if (sil.stepEntityGravity(e, world, dt, 'enemy', enemyGravCb)) continue;
      if (e.hp <= 0) { def.enemies.splice(i, 1); continue; }

      const auraDmg = (e.auraBuffTimer || 0) > 0 ? 1.25 : 1.0;
      const auraSpd = (e.auraBuffTimer || 0) > 0 ? 1.25 : 1.0;

      if (e.jumpArc) {
        sil.moveEntityAlongPath(e, world, dt, e.speed * (e.slowMult || 1.0) * auraSpd, 'enemy', callbacks);
        continue;
      }

      if (checkPitfallTrapUnderEnemy(session, e, world, callbacks)) {
        if (e.hp <= 0) { def.enemies.splice(i, 1); }
        continue;
      }

      if (e.isHealer) {
        e.healCooldown = Math.max(0, (e.healCooldown || 0) - dt);
        if (e.healCooldown <= 0) {
          e.healCooldown = 4.2;
          let healedCount = 0;
          for (let k = 0; k < def.enemies.length; k++) {
            const o = def.enemies[k];
            if (o && o.hp > 0 && o.hp < o.maxHp && Math.hypot(o.x - e.x, o.y - e.y) <= 7.5) {
              o.hp = Math.min(o.maxHp, o.hp + 42);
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
          const spikeDps = bDef.dps * (1 + (sLvl - 1) * 0.38);
          e.hp -= spikeDps * (e.isCavalry ? 1.8 : 1.0) * dt;
          if (sLvl >= 4) {
            e.slowTimer = 3.0;
            e.slowMult = sLvl >= 6 ? 0.45 : (sLvl >= 5 ? 0.50 : 0.55);
            applyStatusToEnemy(e, 'poison', 3.5, 6 + sLvl * 2);
          }
          stUnder.hp -= (4 / (1 + (sLvl - 1) * 0.2)) * dt;
          if (stUnder.hp <= 0) sil.unregisterStructure(world, stUnder.uid, callbacks);
          if (e.hp <= 0) { damageEnemy(session, e, 1, null, callbacks); continue; }
        } else if (bDef && bDef.isMine) {
          sil.unregisterStructure(world, stUnder.uid, callbacks);
          for (let k = 0; k < def.enemies.length; k++) {
            const other = def.enemies[k];
            if (other && other.hp > 0 && Math.hypot(other.x - stUnder.x, other.y - stUnder.y) <= bDef.blastRadius) {
              if ((other.domeHp || 0) > 0) hitEnemyDome(other, bDef.blastDamage, 2.0, callbacks);
              damageEnemy(session, other, bDef.blastDamage, null, callbacks, { armorPierce: true });
            }
          }
          if (callbacks.onExplosion) callbacks.onExplosion(stUnder.x, stUnder.y);
          if (e.hp <= 0) continue;
        }
      }

      // Budowniczy Wroga mostuje tylko przeszkody przed murem (albo po jego przejściu)
      if (e.isBridgeBuilder && bridgeObstacles.length > 0) {
        const wallRightAhead = findBlockingStructureInFrontOfEnemy(world, e.x, e.y, 1.65);
        let targetSpot = null;
        let bestD = Infinity;
        for (let s = 0; s < bridgeObstacles.length; s++) {
          const sp = bridgeObstacles[s];
          if (sp.x > e.x + 2) continue;
          if (e.x > frontWallX + 0.5 && sp.x < frontWallX) continue;
          const d = Math.abs(e.x - (sp.x + 1));
          if (d < bestD) { bestD = d; targetSpot = sp; }
        }

        if (targetSpot && !wallRightAhead) {
          const standX = sil.clamp(targetSpot.x + 1, world.kingX + 4, world.width - 3);
          const standY = sil.isStandable(world, standX, targetSpot.y - 1, 'enemy')
            ? (targetSpot.y - 1)
            : (world.surfaceY[standX] - 1);
          if (Math.hypot(e.x - standX, e.y - standY) <= 1.85) {
            e.vx = 0; e.stallTimer = 0; e.fireAnim = 1.0;
            e.buildProgress = (e.buildProgress || 0) + dt / 2.2;
            if (e.buildProgress >= 1.0) {
              e.buildProgress = 0;
              sil.placeEnemyBridgeAt(world, targetSpot.x, targetSpot.y);
              if (callbacks.onEnemyBridgeBuilt) callbacks.onEnemyBridgeBuilt(targetSpot.x, targetSpot.y);
            }
            continue;
          } else {
            e.buildProgress = 0;
            if (e.path.length === 0 || e.pathNavVersion !== world.navVersion || (e.repathTimer <= 0 && e.path.length <= 3)) {
              sil.setEntityTarget(e, world, standX, standY, 'enemy', { repathInterval: 0.9, canJump: true });
            }
            sil.moveEntityAlongPath(e, world, dt, e.speed * (e.slowMult || 1.0) * auraSpd, 'enemy', callbacks);
            continue;
          }
        } else {
          e.buildProgress = 0;
        }
      } else if (e.isBridgeBuilder) {
        e.buildProgress = 0;
      }

      if (e.kind === 'catapult' || e.kind === 'trebuchet' || e.kind === 'war_cannon') {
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
          e.vx = 0; e.stallTimer = 0;
          if (e.atkCooldown <= 0) {
            e.atkCooldown = e.kind === 'trebuchet' ? 4.4 : (e.kind === 'war_cannon' ? 3.2 : 3.8);
            e.fireAnim = 1.0;
            const flightT = sil.clamp(Math.abs(e.x - catTarget.x) / (e.kind === 'war_cannon' ? 16.0 : 11.5), 0.7, 1.85);
            const ox = e.x + 0.3;
            const oy = e.y - 0.8;
            eProjs.push({
              x: ox, y: oy, vx: (catTarget.x - ox) / flightT,
              vy: (catTarget.y - oy - 0.5 * 11.5 * flightT * flightT) / flightT,
              dmg: Math.round(e.dmg * auraDmg), kind: 'boulder', life: flightT + 0.5
            });
            if (callbacks.onShoot) callbacks.onShoot(true);
          }
          continue;
        }
      }

      if (e.kind === 'pyromancer' || e.kind === 'plague_thrower') {
        let fireTgt = null;
        let bestD = e.range;
        if (e.kind === 'pyromancer') {
          world.structures.forEach((st) => {
            if (st.underConstruction) return;
            const bDef = sil.BLOCK_MAP.get(st.defId);
            if (!bDef || bDef.autoOnly || bDef.isEnemyStruct) return;
            const d = Math.hypot(st.x - e.x, st.y - e.y);
            if (d < bestD && st.x < e.x - 1.5 && sil.hasLineOfSight(world, e.x, e.y, st.x, st.y - 0.8, { startYOffset: -0.35 })) {
              bestD = d; fireTgt = { x: st.x + st.w * 0.5, y: st.y - 0.5 };
            }
          });
        }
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
          e.vx = 0; e.stallTimer = 0;
          if (e.atkCooldown <= 0) {
            e.atkCooldown = 2.25;
            const flightT = sil.clamp(bestD / 11.0, 0.5, 1.2);
            const ox = e.x + 0.2; const oy = e.y - 0.4;
            eProjs.push({
              x: ox, y: oy, vx: (fireTgt.x - ox) / flightT,
              vy: (fireTgt.y - oy - 0.5 * 9.5 * flightT * flightT) / flightT,
              dmg: Math.round(e.dmg * auraDmg),
              kind: 'firebomb',
              isPoison: e.kind === 'plague_thrower',
              life: flightT + 0.4
            });
            if (callbacks.onShoot) callbacks.onShoot(false);
          }
          continue;
        }
      }

      if (e.kind === 'archer_enemy' || e.kind === 'heavy_crossbow' || e.kind === 'sniper_enemy' || e.isMagicRanged) {
        let bestU = null;
        let bestUD = e.range;
        for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
          const u = session.units[uIdx];
          if (!u || u.hp <= 0) continue;
          const d = Math.hypot(u.x - e.x, u.y - e.y);
          if (d < bestUD && (e.isMagicRanged || sil.hasLineOfSight(world, e.x, e.y, u.x, u.y))) { bestUD = d; bestU = u; }
        }
        if (bestU) {
          e.vx = 0; e.stallTimer = 0;
          if (e.atkCooldown <= 0) {
            e.atkCooldown = e.isMagicRanged ? 2.1 : (e.kind === 'sniper_enemy' ? 2.0 : (e.kind === 'heavy_crossbow' ? 1.75 : 1.45));
            const ox = e.x + 0.4; const oy = e.y + 0.1;
            const dx = bestU.x + 0.5 - ox; const dy = bestU.y + 0.1 - oy;
            const dist = Math.max(0.3, Math.hypot(dx, dy));
            const spd = e.isMagicRanged ? 16 : (e.kind === 'sniper_enemy' ? 26 : (e.kind === 'heavy_crossbow' ? 22 : 19));
            eProjs.push({
              x: ox, y: oy, vx: (dx / dist) * spd, vy: (dy / dist) * spd - (e.isMagicRanged ? 0 : 1.05),
              dmg: Math.round(e.dmg * auraDmg),
              kind: e.isMagicRanged ? 'dark_orb' : (e.armorPierce ? 'heavy_bolt' : 'arrow'),
              life: 2.2
            });
            if (callbacks.onShoot) callbacks.onShoot(false);
          }
          if (!e.domeMaxHp) continue;
        }
      }

      if (e.isHealer) {
        let frontAllyX = Infinity;
        for (let k = 0; k < def.enemies.length; k++) {
          const o = def.enemies[k];
          if (o && o !== e && o.hp > 0 && !o.isHealer && !o.isFlying && o.x < frontAllyX) frontAllyX = o.x;
        }
        if (frontAllyX < Infinity && e.x <= frontAllyX + 4.5 && e.x > world.kingX + 8) {
          e.vx = 0; e.stallTimer = 0; continue;
        }
      }

      if (e.x <= world.kingX + 3.5) {
        e.vx = 0; e.stallTimer = 0;
        if (e.atkCooldown <= 0) {
          e.atkCooldown = e.isVehicle ? 1.5 : 1.0;
          const tdmg = Math.round(e.dmg * auraDmg);
          def.throne.hp = Math.max(0, def.throne.hp - tdmg);
          if (callbacks.onThroneHit) callbacks.onThroneHit(tdmg);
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
        if (Math.hypot(u.x - e.x, u.y - e.y) <= Math.max(1.55, e.range > 3 ? 1.55 : e.range)) { meleeTarget = u; break; }
      }
      if (meleeTarget && !e.isVehicle) {
        e.vx = 0; e.stallTimer = 0;
        if (e.atkCooldown <= 0) {
          e.atkCooldown = e.kind === 'juggernaut' || e.kind === 'iron_colossus' ? 1.25 : 0.98;
          damageUnit(session, meleeTarget, Math.round(e.dmg * auraDmg), callbacks, { armorPierce: e.armorPierce });
        }
        continue;
      }

      let wallHit = findBlockingStructureInFrontOfEnemy(world, e.x, e.y, e.isVehicle ? 2.1 : 1.65);
      if (!wallHit && (e.stallTimer || 0) >= 1.6) wallHit = findNearestBlockingWallForStuckEnemy(world, e.x, e.y);

      const climberCanPass = e.canClimb && e.path && e.path.length > 0 && e.path[0].y < Math.round(e.y) && (e.stallTimer || 0) < 2.2;

      if (wallHit && !climberCanPass) {
        e.vx = 0; e.path = []; e.stallTimer = 0;
        def.waveWallStallSec += dt;
        if (e.kind === 'siege_tower' && e.troopsInside > 0) deployEnemyTroops(session, e, callbacks, 'Wieża Oblężnicza wysadziła oddział szturmowy!');
        if (e.atkCooldown <= 0) {
          e.atkCooldown = e.isVehicle ? 1.35 : 0.92;
          const wLvl = wallHit.st.level || 1;
          const effWallArmor = (wallHit.def.armor || 0) + (wLvl - 1) * 2;
          const rawDmg = Math.max(5, Math.round(e.dmg * auraDmg * e.structMult - effWallArmor));
          wallHit.st.hp -= rawDmg;
          if (callbacks.onStructHit) callbacks.onStructHit(wallHit.st, rawDmg, e.isVehicle);

          if (wLvl >= 3 && (wallHit.st.defId === 'wall_wood' || wallHit.st.defId === 'wall_stone' || wallHit.st.defId === 'gate_wood')) {
            const tMap = wallHit.st.defId === 'wall_stone'
              ? [0,0,0, 10, 14, 18, 28, 40]
              : (wallHit.st.defId === 'gate_wood' ? [0,0,0, 8, 12, 15, 24, 35] : [0,0,0, 8, 11, 14, 22, 32]);
            let thorns = tMap[wLvl] || 10;
            if (e.isVehicle) thorns = Math.round(thorns * 0.5);
            damageEnemy(session, e, thorns, null, callbacks, { armorPierce: true });
          }

          if (wallHit.st.hp <= 0) {
            sil.unregisterStructure(world, wallHit.st.uid, callbacks);
            if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(wallHit.st);
          }
          if (e.hp <= 0) continue;
        }
        continue;
      }

      if (tryEnemyEscapePit(session, e, dt, Boolean(activeBuilder), callbacks)) {
        continue;
      }

      let effSpeed = e.speed * (e.slowMult || 1.0) * auraSpd;
      if (e.roleTag === 'main' && !e.isVehicle && !e.canClimb && leadSiegeEngine && e.x > frontWallX + 7) {
        if (e.x < leadSiegeEngine.x - 1.2 && leadSiegeEngine.x - e.x < 16) effSpeed = Math.min(effSpeed, leadSiegeEngine.speed * 0.35);
        else if (e.x < leadSiegeEngine.x + 1.8 && e.x >= leadSiegeEngine.x - 1.2) effSpeed = Math.min(effSpeed, leadSiegeEngine.speed * 0.96);
      }
      if (e.roleTag === 'vanguard' && !e.isBridgeBuilder && activeBuilder && bridgeObstacles.length > 0 && e.x > frontWallX + 1) {
        if (e.x < activeBuilder.x - 2.8) { e.vx = 0; e.stallTimer = 0; continue; }
      }

      if (e.path.length === 0 || e.pathNavVersion !== world.navVersion || (e.repathTimer <= 0 && e.path.length <= 4)) {
        const stepGoalX = Math.max(throneTargetX, Math.round(e.x - 26));
        const sy = world.surfaceY[stepGoalX];
        const isUnbridgedWater = world.getTile(stepGoalX, sy) === sil.TILES.WATER && !sil.getActiveStructureAt(world, stepGoalX, sy);
        const stepGoalY = isUnbridgedWater ? sy : (sy - 1);
        const ok = sil.setEntityTarget(e, world, stepGoalX, stepGoalY, 'enemy', {
          repathInterval: 0.95, canClimbWalls: e.canClimb, canJump: !e.isVehicle, maxNodes: 900
        });
        if (!ok) {
          sil.setEntityTarget(e, world, throneTargetX, world.kingGroundY - 1, 'enemy', {
            repathInterval: 1.0, canClimbWalls: e.canClimb, canJump: !e.isVehicle, maxNodes: 1100
          });
        }
      }

      if (e.path.length > 0) sil.moveEntityAlongPath(e, world, dt, effSpeed, 'enemy', callbacks);
      else e.vx = 0;

      if (Math.abs(e.x - (e.lastCheckX !== undefined ? e.lastCheckX : e.x)) < 0.08) {
        e.stallTimer = (e.stallTimer || 0) + dt;
        if (e.stallTimer >= 2.4 && !e.isVehicle) {
          const nextCol = sil.clamp(Math.round(e.x) - 1, throneTargetX, world.width - 3);
          const gy = Math.round(e.y);
          if (sil.isStandable(world, nextCol, gy, 'enemy')) { e.path = [{ x: nextCol, y: gy }]; e.stallTimer = 0.8; }
          else if (sil.isStandable(world, nextCol, gy - 1, 'enemy') && !sil.isCellBlockedFor(world, Math.round(e.x), gy - 1, 'enemy')) { e.path = [{ x: nextCol, y: gy - 1 }]; e.stallTimer = 0.8; }
          else {
            let jumped = false;
            for (let gap = 1; gap <= sil.MAX_JUMP_GAP; gap++) {
              const landX = sil.clamp(Math.round(e.x) - (gap + 1), throneTargetX, world.width - 3);
              if (sil.isStandable(world, landX, gy, 'enemy')) {
                e.path = [{ x: landX, y: gy }];
                e.stallTimer = 0.6;
                jumped = true;
                break;
              }
            }
            if (!jumped) {
              const dropY = sil.findGroundBelow(world, nextCol, gy + 1, 'enemy', 4);
              if (dropY !== null) { e.path = [{ x: nextCol, y: dropY }]; e.stallTimer = 0.8; }
            }
          }
        }
      } else {
        e.stallTimer = 0;
        e.pitDigProg = 0;
        e.lastCheckX = e.x;
      }
    }

    resolveEntitySpacing(def.enemies, world, dt, 'enemy');

    // 6. ZWYCIĘSTWO W FALI (+ PREMIA PERFEKCYJNEJ OBRONY +25% ZŁOTA)
    if (def.spawnQueue.length === 0 && def.enemies.length === 0) {
      updateEnemyAdaptationAfterWave(session);
      const clearedNum = def.waveNumber;
      const baseGold = (def.isBreatherWave ? 75 : 65) + clearedNum * 32;
      const isPerfect = !def.isBreatherWave && def.waveAlliesLost === 0 && def.throne.hp >= def.waveStartThroneHp;
      const bonusGold = isPerfect ? Math.round(baseGold * 1.25) : baseGold;

      session.resources.gold += bonusGold;
      session.economy.progress.wavesCleared += 1;
      session.economy.progress.totalCrownsEarned += bonusGold;
      session.guide.steps.wonWave = true;

      def.projectiles = [];
      def.enemyProjectiles = [];
      def.combatIntensity = 0;

      for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
        const u = session.units[uIdx];
        if (u) u.targetEnemyId = null;
      }

      if (clearedNum >= (def.finalWave || sil.FINAL_WAVE)) {
        beginVictoryMarch(session, callbacks);
        return;
      }

      def.phase = 'prep';
      def.waveNumber += 1;
      def.prepRemainingSec = def.basePrepSec;
      def.delaysUsed = 0;
      def.isBreatherWave = false;

      // Natychmiastowe zaplanowanie kopalni po fali, żeby Górnicy ruszyli bez czekania
      planAutonomousMinerDig(session);

      const newlyUnlockedUnits = sil.UNITS.filter((u) => u.unlockWave === def.waveNumber && sil.isDlcUnlocked(session, u.dlcKey)).map((u) => u.name);
      const newlyUnlockedBlocks = sil.BLOCKS.filter((b) => b.unlockWave === def.waveNumber && !b.autoOnly && sil.isDlcUnlocked(session, b.dlcKey)).map((b) => b.name);
      const newlyUnlocked = [].concat(newlyUnlockedUnits, newlyUnlockedBlocks);
      const newlyUnlockedSkins = sil.getAvailableSkins().filter((s) => s.unlockWave === def.waveNumber && (!s.dlcKey || sil.isDlcUnlocked(session, s.dlcKey))).map((s) => s.name);
      if (callbacks.onWaveWon) callbacks.onWaveWon(clearedNum, bonusGold, def.aiMemory.lastAdaptationNote, newlyUnlocked, newlyUnlockedSkins, isPerfect);
    }
  }

  // =========================================================================
  // 12. FINAŁ KAMPANII (PO 30. FALI): KONTRATAK + BUDOWA NOWEJ WIOSKI + KOPALNIA
  // =========================================================================
  function beginVictoryMarch(session, callbacks) {
    const sil = S();
    const world = session.world;
    const def = session.defense;

    def.phase = 'victory_march';
    def.campHp = 600;
    def.campMaxHp = 600;
    def.campCaptured = false;
    def.epilogue = {
      stage: 'march',
      timer: 0,
      upgradeTimer: 0,
      finishDelay: 0,
      sitesPlanned: false,
      mineStarted: false,
      cameraX: findFrontmostPlayerWallX(world),
      statusText: 'FALA 30 ODPARTA! Cała armia rusza do Wielkiego Kontrataku na Obóz Wroga!'
    };

    const workersNow = session.units.filter((u) => u && u.hp > 0 && isBuilderRole(u.role)).length;
    const minersNow = session.units.filter((u) => u && u.hp > 0 && u.role === 'miner').length;
    const spawnPt = sil.clamp(findFrontmostPlayerWallX(world) - 2, 16, world.width - 20);
    for (let k = workersNow; k < 2; k++) {
      session.units.push(sil.createUnit(session, 'worker', spawnPt - k, world.surfaceY[spawnPt - k] - 1));
    }
    if (minersNow < 1) {
      session.units.push(sil.createUnit(session, 'miner', spawnPt - 3, world.surfaceY[spawnPt - 3] - 1));
    }

    world.digOrders.clear();
    for (let i = 0; i < session.units.length; i++) {
      const u = session.units[i];
      if (!u || u.hp <= 0) continue;
      u.hp = u.maxHp;
      u.orderMode = 'auto';
      u.orderTarget = null;
      u.assignedDigKey = null;
      u.assignedBuildUid = null;
      u.retreatingForHeal = false;
      u.path = [];
      u.stateLabel = 'Wielki Kontratak!';
    }

    if (callbacks.onVictoryMarchStart) callbacks.onVictoryMarchStart(session);
  }

  function planEpilogueNewVillage(session) {
    const sil = S();
    const world = session.world;
    const base = world.spawnX;

    const blueprint = [
      { id: 'wall_stone',    off: -18, dir: 1 },
      { id: 'gate_wood',     off: -17, dir: 1 },
      { id: 'stairs_stone',  off: -16, dir: -1 },
      { id: 'tower_archer',  off: -14, dir: 1 },
      { id: 'house_cottage', off: -11, dir: 1 },
      { id: 'farm_wheat',    off: -8,  dir: 1 },
      { id: 'sawmill',       off: -5,  dir: 1 },
      { id: 'torch_post',    off: -2,  dir: 1 },
      { id: 'barracks',      off: -21, dir: 1 }
    ];
    if (sil.isDlcUnlocked(session, 'rank_tier_2')) {
      blueprint.push({ id: 'decor_king_statue', off: -12, dir: 1 });
    }
    if (sil.isDlcUnlocked(session, 'game_pasjans_master')) {
      blueprint.push({ id: 'decor_card_arch', off: -23, dir: 1 });
    }

    const placed = [];
    for (let i = 0; i < blueprint.length; i++) {
      const b = blueprint[i];
      const gx = sil.clamp(base + b.off, 20, world.width - 5);
      const gy = world.surfaceY[gx] - 1;
      if (world.getTile(gx, gy + 1) === sil.TILES.WATER) continue;
      const st = sil.placeEpilogueSite(session, b.id, gx, gy, b.dir);
      if (st) placed.push(st);
    }
    return placed;
  }

  function planEpilogueMine(session) {
    const sil = S();
    const world = session.world;
    const now = session.economy.progress.playTimeSec;
    const sx = sil.clamp(world.spawnX - 1, 20, world.width - 4);
    const sy = world.surfaceY[sx];
    for (let d = 0; d <= 5; d++) {
      const ty = sy + d;
      if (ty < world.height - 3 && isSafeTileToAutoDig(world, sx, ty, true)) {
        world.digOrders.set(`${sx},${ty}`, { x: sx, y: ty, progress: 0, auto: false, isEpilogueDig: true, skipUntil: 0, failCount: 0, createdAt: now, unreachableSec: 0 });
      }
    }
    const deepY = Math.min(world.height - 4, sy + 5);
    for (let dx = 1; dx <= 4; dx++) {
      const tx = sx - dx;
      if (isSafeTileToAutoDig(world, tx, deepY, true)) {
        world.digOrders.set(`${tx},${deepY}`, { x: tx, y: deepY, progress: 0, auto: false, isEpilogueDig: true, skipUntil: 0, failCount: 0, createdAt: now, unreachableSec: 0 });
      }
    }
  }

  function tickVictorySequence(session, dt, callbacks) {
    const sil = S();
    const world = session.world;
    const def = session.defense;
    const ep = def.epilogue;
    if (!ep) return;

    ep.timer += dt;
    const campX = world.spawnX;
    const campY = world.spawnGroundY - 1;

    if (def.phase === 'victory_march') {
      let leadX = world.kingX + 10;

      for (let i = 0; i < session.units.length; i++) {
        const u = session.units[i];
        if (!u || u.hp <= 0) continue;
        if (sil.stepEntityGravity(u, world, dt, 'ally')) continue;

        const uDef = sil.UNIT_MAP.get(u.role) || sil.UNITS[0];
        const uStats = sil.getUnitEffectiveStats(u);
        const isCombat = uDef.group === 'army' || uDef.group === 'merc';
        const isRanged = uDef.range > 3;
        u.atkCooldown = Math.max(0, u.atkCooldown - dt);
        u.repathTimer = Math.max(0, u.repathTimer - dt);

        if (isCombat && u.x > leadX) leadX = u.x;

        const stopDist = isCombat ? (isRanged ? Math.min(10, uStats.range * 0.7) : 2.6) : 9.0;
        const distToCamp = Math.abs(campX - u.x);

        if (distToCamp > stopDist) {
          const tx = sil.clamp(Math.round(campX - stopDist + 1), 14, world.width - 3);
          const ty = world.surfaceY[tx] - 1;
          if (u.repathTimer <= 0 || u.path.length === 0) {
            sil.setEntityTarget(u, world, tx, ty, 'ally', { repathInterval: 1.0, maxNodes: 2000 });
          }
          sil.moveEntityAlongPath(u, world, dt, uStats.speed * 1.35, 'ally', callbacks);
          u.stateLabel = isCombat ? 'Kontratak na Obóz Wroga!' : 'Idzie założyć Nową Osadę!';
        } else {
          u.vx = 0;
          u.facing = 1;
          if (isCombat && def.campHp > 0) {
            u.stateLabel = 'Zdobywa Obóz Wroga!';
            if (u.atkCooldown <= 0) {
              u.atkCooldown = 0.55;
              def.campHp = Math.max(0, def.campHp - Math.max(18, uStats.dmg));
              if (callbacks.onHit) callbacks.onHit(campX, campY - 0.5, Math.max(18, uStats.dmg), '#fde047', false);
            }
          } else {
            u.stateLabel = 'Czeka na zdobycie bazy';
          }
        }
      }

      if (ep.timer > 22 && def.campHp > 0) def.campHp = Math.max(0, def.campHp - 220 * dt);

      ep.cameraX = sil.clamp(leadX + 4, 20, world.spawnX - 6);

      if (def.campHp <= 0) {
        def.campCaptured = true;
        def.phase = 'victory_epilogue';
        ep.stage = 'build_village';
        ep.timer = 0;
        ep.statusText = 'OBÓZ WROGA PRZEJĘTY! Budowniczowie wznoszą nową wioskę, a Górnicy drążą kopalnię!';
        planEpilogueNewVillage(session);
        planEpilogueMine(session);
        ep.sitesPlanned = true;
        ep.mineStarted = true;
        if (callbacks.onCampCaptured) callbacks.onCampCaptured(campX, campY);
      }
      resolveEntitySpacing(session.units, world, dt, 'ally');
      return;
    }

    if (def.phase === 'victory_epilogue') {
      ep.cameraX = sil.clamp(world.spawnX - 9, 20, world.width - 8);
      const sites = assignConstructionBuilders(session, true);
      const usedSpots = new Set();

      for (let i = 0; i < session.units.length; i++) {
        const u = session.units[i];
        if (!u || u.hp <= 0) continue;
        if (sil.stepEntityGravity(u, world, dt, 'ally')) continue;

        const uStats = sil.getUnitEffectiveStats(u);
        u.repathTimer = Math.max(0, u.repathTimer - dt);
        u.isBuildingNow = false;

        if (isBuilderRole(u.role) && u.assignedBuildUid) {
          const site = world.structures.get(u.assignedBuildUid);
          if (site && site.underConstruction) {
            if (distToStructureRect(site, u.x, u.y) <= 2.5) {
              u.vx = 0; u.path = [];
              u.facing = (site.x + site.w * 0.5) >= u.x ? 1 : -1;
              u.isBuildingNow = true;
              site.activeBuilders = (site.activeBuilders || 0) + 1;
              const mult = (u.role === 'engineer' || u.role === 'dlc_mine_sapper') ? 2.8 : 1.8;
              site.buildProgress = Math.min(1, (site.buildProgress || 0) + (mult / Math.max(1.8, site.buildTimeTotal || 3)) * dt);
              u.stateLabel = `Buduje Nową Wioskę (${Math.round(site.buildProgress * 100)}%)`;
              if (site.buildProgress >= 1.0) {
                sil.completeConstructionSite(session, site, callbacks);
                u.assignedBuildUid = null;
              }
            } else {
              const stand = findStandableSpotNearStructure(world, site, u, usedSpots);
              if (stand) {
                usedSpots.add(`${stand.x},${stand.y}`);
                if (u.repathTimer <= 0 || u.path.length === 0) sil.setEntityTarget(u, world, stand.x, stand.y, 'ally', { repathInterval: 0.9 });
                sil.moveEntityAlongPath(u, world, dt, uStats.speed * 1.4, 'ally', callbacks);
                u.stateLabel = 'Idzie budować Nową Wioskę';
              }
            }
            continue;
          }
        }

        if (u.role === 'miner' && world.digOrders.size > 0) {
          let ord = u.assignedDigKey ? world.digOrders.get(u.assignedDigKey) : null;
          if (!ord || !sil.isSolidTerrain(world.getTile(ord.x, ord.y))) {
            const picked = findReachableDigOrder(session, u, true);
            if (picked) {
              u.assignedDigKey = picked.key;
              u.digStandTarget = picked.stand;
              u.path = picked.path;
              ord = picked.ord;
            } else {
              u.assignedDigKey = null; ord = null;
            }
          }
          if (ord) {
            if (Math.hypot(u.x - ord.x, u.y - ord.y) <= 1.85) {
              u.vx = 0; u.path = [];
              u.stateLabel = 'Zakłada nową kopalnię!';
              ord.progress += 2.2 * dt;
              if (ord.progress >= 1.0) {
                u.assignedDigKey = null;
                sil.finishDigOrder(session, ord, u, callbacks);
              }
            } else {
              if (u.repathTimer <= 0 && u.digStandTarget) sil.setEntityTarget(u, world, u.digStandTarget.x, u.digStandTarget.y, 'ally', { repathInterval: 0.9, maxNodes: 2400 });
              sil.moveEntityAlongPath(u, world, dt, uStats.speed * 1.35, 'ally', callbacks);
              u.stateLabel = 'Idzie kopać nową kopalnię';
            }
            continue;
          }
        }

        const goalX = sil.clamp(world.spawnX - 3 - (u.id % 14), world.spawnX - 19, world.spawnX - 2);
        const goalY = world.surfaceY[goalX] - 1;
        if (Math.hypot(u.x - goalX, u.y - goalY) > 1.6) {
          if (u.repathTimer <= 0 || u.path.length === 0) sil.setEntityTarget(u, world, goalX, goalY, 'ally', { repathInterval: 1.4 });
          sil.moveEntityAlongPath(u, world, dt, uStats.speed * 1.2, 'ally', callbacks);
        } else {
          u.vx = 0; u.facing = 1;
          u.stateLabel = 'Świętuje Zwycięstwo Króla!';
        }
      }

      if (ep.stage === 'build_village' && (sites.length === 0 || ep.timer >= 14)) {
        world.structures.forEach((st) => {
          if (st.isEpilogueSite && st.underConstruction) sil.completeConstructionSite(session, st, callbacks);
        });
        ep.stage = 'upgrade_village';
        ep.upgradeTimer = 0.2;
        ep.statusText = 'Nowa wioska stoi! Skarbiec Króla ulepsza zdobyte osiedle...';
      } else if (ep.stage === 'upgrade_village') {
        ep.upgradeTimer -= dt;
        if (ep.upgradeTimer <= 0) {
          ep.upgradeTimer = 0.42;
          let upgradedAny = false;
          const epStructs = [];
          world.structures.forEach((st) => {
            if (st.isEpilogueSite && !st.underConstruction) epStructs.push(st);
          });
          epStructs.sort((a, b) => (a.level || 1) - (b.level || 1));
          for (let k = 0; k < epStructs.length; k++) {
            const st = epStructs[k];
            if ((st.level || 1) >= 4) continue;
            const cost = sil.getStructureUpgradeCost(st);
            if (cost && sil.canAfford(session.resources, cost)) {
              sil.spendResources(session.resources, cost);
              st.level = (st.level || 1) + 1;
              st.maxHp = Math.round(st.maxHp * 1.35);
              st.hp = st.maxHp;
              upgradedAny = true;
              if (callbacks.onEpilogueUpgrade) callbacks.onEpilogueUpgrade(st);
              break;
            }
          }
          if (!upgradedAny || ep.timer >= 23) {
            ep.stage = 'celebrate';
            ep.finishDelay = 3.0;
            ep.statusText = 'NOWE KRÓLESTWO ZBUDOWANE! Królestwo triumfuje!';
          }
        }
      } else if (ep.stage === 'celebrate') {
        ep.finishDelay -= dt;
        if (ep.finishDelay <= 0) {
          def.phase = 'victory_done';
          if (callbacks.onCampaignVictory) callbacks.onCampaignVictory(session);
        }
      }

      resolveEntitySpacing(session.units, world, dt, 'ally');
    }
  }

  function finishEpilogueNow(session, callbacks) {
    const sil = S();
    const def = session.defense;
    if (def.phase !== 'victory_march' && def.phase !== 'victory_epilogue') return;
    def.campHp = 0;
    def.campCaptured = true;
    if (def.epilogue && !def.epilogue.sitesPlanned) {
      planEpilogueNewVillage(session);
      planEpilogueMine(session);
      def.epilogue.sitesPlanned = true;
    }
    session.world.structures.forEach((st) => {
      if (st.isEpilogueSite && st.underConstruction) sil.completeConstructionSite(session, st, {});
    });
    def.phase = 'victory_done';
    if (callbacks.onCampaignVictory) callbacks.onCampaignVictory(session);
  }

  window.KoloniaAI = Object.freeze({
    findUnbridgedWaterSpots,
    findBridgeableObstacles,
    planAutonomousMinerDig,
    tickAutonomy,
    tickCombatAutonomy,
    buildUnitTaskQueue,
    triggerKingPower,
    getNextWavePreview,
    startWaveNow,
    tickUnits,
    tickEnemiesAndCombat,
    tickVictorySequence,
    finishEpilogueNow
  });
})();
