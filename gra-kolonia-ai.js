/* ==========================================================================
   MECEPY GRY — Średniowieczna Kolonia Króla: Zaawansowany Silnik AI i Walki
   Plik: gra-kolonia-ai.js (Etap 3/4 — Nowy dedykowany moduł AI)
   Wymaga: window.KoloniaSilnik (gra-kolonia-silnik.js)
   Zawiera:
     - Bezbłędne AI górników (pełny test osiągalności A*, rezerwacja kafelków,
       detektor zatoru skipUntil, uporządkowane autonomiczne drążenie kopalni)
     - Stabilizacja AI bez oscylacji (histereza leczenia 28%->68%, stateLockTimer,
       rezerwacja stanowisk na murach/mostach, spokojny odpoczynek na warcie)
     - Walka z pełną Linią Wzroku (LOS) i aktywnym szukaniem czystej pozycji
     - Budowniczowie Wrogów mostujący rzeki (klocek po klocku) + okazjonalne
       niszczenie wrogich mostów przez Twoich żołnierzy z bliska
     - Formacja oblężnicza: Awangarda (Budowniczowie) -> Maszyny z przodu ->
       Piechota osłaniana za maszynami -> Szybcy Wilczy Jeźdźcy
     - Priorytetowanie celów, obrona ostateczna cywilów, adaptacja AI + Wytchnienie
   Eksport globalny: window.KoloniaAI
   ========================================================================== */
(function () {
  'use strict';

  function S() { return window.KoloniaSilnik; }

  // =========================================================================
  // 1. ANALIZA RZEK I NIEPRZEPRAWIONYCH ODCINKÓW (DLA BUDOWNICZYCH WROGÓW)
  // =========================================================================
  function findUnbridgedWaterSpots(world) {
    const sil = S();
    const spots = [];
    // Skanujemy od strony Obozu Wroga w lewo w stronę Zamku Króla
    for (let x = world.spawnX - 3; x >= world.kingX + 10; x--) {
      const sy = world.surfaceY[x];
      if (world.getTile(x, sy) !== sil.TILES.WATER) continue;
      const stAt = sil.getStructureAt(world, x, sy);
      const stAbove = sil.getStructureAt(world, x, sy - 1);
      const hasBridgeAt = Boolean(stAt && sil.BLOCK_MAP.get(stAt.defId) && sil.BLOCK_MAP.get(stAt.defId).isBridge);
      const hasBridgeAbove = Boolean(stAbove && sil.BLOCK_MAP.get(stAbove.defId) && sil.BLOCK_MAP.get(stAbove.defId).isBridge);
      if (!hasBridgeAt && !hasBridgeAbove) {
        spots.push({ x, y: sy });
      }
    }
    return spots;
  }

  function findFrontmostPlayerWallX(world) {
    const sil = S();
    let maxX = world.kingX + 12;
    world.structures.forEach((st) => {
      const def = sil.BLOCK_MAP.get(st.defId);
      if (def && !def.isEnemyStruct && !def.autoOnly && st.solidForEnemy !== false) {
        if (st.defId === 'wall_stone' || st.defId === 'wall_wood' || st.defId === 'gate_wood' || st.defId === 'tower_archer') {
          if (st.x > maxX) maxX = st.x;
        }
      }
    });
    return maxX;
  }

  // =========================================================================
  // 2. AUTONOMICZNE KOPANIE I BEZBŁĘDNY WYBÓR OSIĄGALNYCH ZLECEŃ GÓRNIKA
  // =========================================================================
  function isSafeTileToAutoDig(world, x, y) {
    const sil = S();
    if (x < 14 || x > world.spawnX - 10) return false;
    if (y < world.surfaceY[x] || y >= world.height - 3) return false;
    const tid = world.getTile(x, y);
    if (!sil.isSolidTerrain(tid) || tid === sil.TILES.BEDROCK) return false;
    // Bezpieczny margines od zbiorników wodnych
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (world.getTile(x + dx, y + dy) === sil.TILES.WATER) return false;
      }
    }
    // Nie podkopuj budynków naziemnych (z wyjątkiem drabin i auto-pochodni)
    const stAbove = sil.getStructureAt(world, x, y - 1);
    if (stAbove && stAbove.defId !== 'mine_shaft' && !stAbove.autoPlaced) return false;
    return true;
  }

  function getAdjacentStandableCandidates(world, gx, gy, faction) {
    const sil = S();
    const raw = [
      { x: gx, y: gy - 1, pref: 0.0 },
      { x: gx - 1, y: gy, pref: 0.3 },
      { x: gx + 1, y: gy, pref: 0.3 },
      { x: gx - 1, y: gy - 1, pref: 0.8 },
      { x: gx + 1, y: gy - 1, pref: 0.8 },
      { x: gx, y: gy + 1, pref: 1.0 }
    ];
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const c = raw[i];
      if (sil.isStandable(world, c.x, c.y, faction)) out.push(c);
    }
    return out;
  }

  function planAutonomousMinerDig(session) {
    const sil = S();
    const world = session.world;
    const now = session.economy.progress.playTimeSec;

    // Oczyść nieaktualne zlecenia (już wykopane lub zablokowane)
    world.digOrders.forEach((ord, key) => {
      const tid = world.getTile(ord.x, ord.y);
      if (!sil.isSolidTerrain(tid) || tid === sil.TILES.BEDROCK) {
        world.digOrders.delete(key);
      }
    });

    // Jeśli gracz ma choć 1 ręczne zlecenie kopania, górnicy skupiają się wyłącznie na nim
    let manualCount = 0;
    let activeAutoCount = 0;
    world.digOrders.forEach((o) => {
      if (o.auto) {
        if ((o.skipUntil || 0) <= now) activeAutoCount++;
      } else {
        manualCount++;
      }
    });
    if (manualCount > 0 || activeAutoCount >= 4) return 0;

    // Policz istniejące szyby i znajdź główną kolumnę szybu
    let mainShaftX = null;
    let deepestShaftY = -1;
    world.structures.forEach((st) => {
      if (st.defId === 'mine_shaft') {
        if (st.y > deepestShaftY) {
          deepestShaftY = st.y;
          mainShaftX = st.x;
        }
      }
    });

    let added = 0;
    const addAuto = (x, y) => {
      const k = `${x},${y}`;
      if (!world.digOrders.has(k) && isSafeTileToAutoDig(world, x, y)) {
        world.digOrders.set(k, { x, y, progress: 0, auto: true, skipUntil: 0 });
        added++;
        return true;
      }
      return false;
    };

    // 1. Brak szybu -> załóż czysty, pionowy główny szyb w bezpiecznym miejscu osady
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
      for (let d = 0; d < 5; d++) addAuto(shaftX, sy + d);
      return added;
    }

    // 2. Jeśli główny szyb jest płytki (< 13 pól głębokości), pogłęb go w jednej czystej linii
    const shaftDepth = deepestShaftY - world.surfaceY[mainShaftX];
    if (shaftDepth < 13 && isSafeTileToAutoDig(world, mainShaftX, deepestShaftY + 1)) {
      addAuto(mainShaftX, deepestShaftY + 1);
      addAuto(mainShaftX, deepestShaftY + 2);
      if (added > 0) return added;
    }

    // 3. Szukaj najlepszego osiągalnego kafelka (żyły złota/żelaza albo uporządkowane chodniki co 4 pola głębokości)
    let bestTarget = null;
    let bestScore = -1e9;
    const minX = Math.max(14, mainShaftX - 16);
    const maxX = Math.min(world.spawnX - 12, mainShaftX + 22);

    for (let y = 12; y < world.height - 3; y++) {
      for (let x = minX; x <= maxX; x++) {
        const depth = y - world.surfaceY[x];
        if (depth < 4) continue;
        if (world.digOrders.has(`${x},${y}`)) continue;
        if (!isSafeTileToAutoDig(world, x, y)) continue;

        const stands = getAdjacentStandableCandidates(world, x, y, 'ally');
        if (stands.length === 0) continue;

        const tid = world.getTile(x, y);
        let score = 0;
        if (tid === sil.TILES.ORE_GOLD) score += 160;
        else if (tid === sil.TILES.ORE_IRON) score += 105;
        else if (tid === sil.TILES.STONE) score += 18;
        else score += 6;

        // Uporządkowane poziome chodniki na głębokościach 5, 9, 13, 17 (czyste galerie kopalniane!)
        if (depth % 4 === 1) score += 28;
        // Preferuj rozszerzanie poziome (obok pustego korytarza na tym samym poziomie)
        if (world.getTile(x - 1, y) === sil.TILES.AIR || world.getTile(x + 1, y) === sil.TILES.AIR) score += 14;
        // Pogłębianie samego głównego szybu, jeśli poniżej jest jeszcze ruda
        if (x === mainShaftX && y === deepestShaftY + 1 && depth < 18) score += 40;

        score -= Math.abs(x - mainShaftX) * 0.7;
        if (score > bestScore) {
          bestScore = score;
          bestTarget = { x, y };
        }
      }
    }

    if (bestTarget) {
      addAuto(bestTarget.x, bestTarget.y);
      // Jeśli drążymy poziomy chodnik i sąsiednie pole to ruda, dołóż je od razu
      const nextX = bestTarget.x >= mainShaftX ? bestTarget.x + 1 : bestTarget.x - 1;
      const nt = world.getTile(nextX, bestTarget.y);
      if (nt === sil.TILES.ORE_GOLD || nt === sil.TILES.ORE_IRON) {
        addAuto(nextX, bestTarget.y);
      }
    }
    return added;
  }

  /**
   * BEZBŁĘDNY WYBÓR ZLECENIA KOPANIA Z REALNYM TESTEM ŚCIEŻKI A*:
   * - Zawsze weryfikuje, czy istnieje pełna ścieżka (allowPartial: false),
   *   więc górnik NIGDY nie stoi na drabinie patrząc w nieosiągalny blok.
   * - Ręczne zlecenia gracza mają absolutny priorytet nad automatycznymi.
   * - Rozdziela zlecenia między górników (assignedUnitId), by nie tłoczyli się w jednym miejscu.
   */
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
      // Sortowanie: najpierw ręczne vs auto, potem od góry do dołu (by kopać szyb po kolei), potem najbliższe
      const priority = (ord.auto ? 200 : 0) + (takenByOther ? 35 : 0) + d + Math.max(0, ord.y - u.y) * 0.65;
      candidates.push({ key, ord, stands, priority });
    });

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.priority - b.priority);

    // Sprawdź pełną osiągalność A* dla maksymalnie 10 najlepszych kandydatów (szybkie i 100% pewne!)
    const limit = Math.min(10, candidates.length);
    for (let i = 0; i < limit; i++) {
      const cand = candidates[i];
      // Posortuj sąsiednie pola stania od najbliższego górnikowi
      cand.stands.sort((a, b) => (Math.hypot(a.x - u.x, a.y - u.y) + a.pref) - (Math.hypot(b.x - u.x, b.y - u.y) + b.pref));

      for (let s = 0; s < cand.stands.length; s++) {
        const st = cand.stands[s];
        if (Math.hypot(u.x - st.x, u.y - st.y) <= 1.25) {
          return { key: cand.key, ord: cand.ord, stand: st, path: [] };
        }
        const path = sil.findPlatformPath(world, u.x, u.y, st.x, st.y, {
          faction: 'ally',
          allowPartial: false,
          maxNodes: 650
        });
        if (path && path.length > 0) {
          return { key: cand.key, ord: cand.ord, stand: st, path };
        }
      }
    }

    return null;
  }

  // =========================================================================
  // 3. INTELIGENTNE WYZNACZANIE STANOWISK NA MURACH / MOSTACH I LINII WZROKU
  // =========================================================================
  function isValidHighSpot(session, unit, sx, sy) {
    const sil = S();
    const world = session.world;
    if (!sil.isStandable(world, sx, sy, 'ally')) return false;
    const below = sil.getStructureAt(world, sx, sy + 1);
    if (!below) return false;
    const bDef = sil.BLOCK_MAP.get(below.defId);
    if (!bDef || !bDef.standOnTop) return false;
    if (below.defId !== 'wall_stone' && below.defId !== 'wall_wood' && below.defId !== 'tower_archer' && below.defId !== 'gate_wood' && below.defId !== 'bridge_wood') {
      return false;
    }
    const occupied = session.units.some((o) => o !== unit && o.hp > 0 && Math.abs(o.x - sx) < 0.7 && Math.abs(o.y - sy) < 0.7);
    return !occupied;
  }

  function findBestHighSpotForRanged(session, unit, targetEnemy = null) {
    const sil = S();
    const world = session.world;

    // Histereza: jeśli obecne zarezerwowane stanowisko nadal jest ważne i (w walce) daje LOS, NIE zmieniaj go!
    if (unit.reservedSpot) {
      const rs = unit.reservedSpot;
      if (isValidHighSpot(session, unit, rs.x, rs.y)) {
        if (!targetEnemy || sil.hasLineOfSight(world, rs.x, rs.y, targetEnemy.x, targetEnemy.y)) {
          return rs;
        }
      }
    }

    let best = null;
    let bestScore = -1e9;

    world.structures.forEach((st) => {
      const def = sil.BLOCK_MAP.get(st.defId);
      if (!def || !def.standOnTop) return;
      if (st.defId !== 'wall_stone' && st.defId !== 'wall_wood' && st.defId !== 'tower_archer' && st.defId !== 'gate_wood' && st.defId !== 'bridge_wood') {
        return;
      }

      for (let dx = 0; dx < st.w; dx++) {
        const topX = st.x + dx;
        const topY = st.y - st.h;
        if (!isValidHighSpot(session, unit, topX, topY)) continue;

        let score = topX * 1.3 - topY * 2.4;
        if (st.defId === 'tower_archer') score += 14;
        if (st.defId === 'bridge_wood') score += 5;

        if (targetEnemy) {
          const d = Math.hypot(targetEnemy.x - topX, targetEnemy.y - topY);
          if (sil.hasLineOfSight(world, topX, topY, targetEnemy.x, targetEnemy.y)) {
            score += 45 - d * 0.4;
          } else {
            score -= 30;
          }
        }

        // Premia za bliskość (mniejsze bezsensowne bieganie)
        score -= Math.hypot(topX - unit.x, topY - unit.y) * 0.45;

        if (score > bestScore) {
          bestScore = score;
          best = { x: topX, y: topY };
        }
      }
    });

    if (best) unit.reservedSpot = best;
    return best;
  }

  // Gdy strzelec ma wroga w pobliżu, ale bez czystej Linii Wzroku -> szuka pobliskiego punktu, z którego go widać!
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
        if (sc > bestScore) {
          bestScore = sc;
          best = { x: cx, y: cy };
        }
      }
    }
    return best;
  }

  // =========================================================================
  // 4. LISTA ZADAŃ AI (TASK QUEUE) WIDOCZNA W INSPEKTORZE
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

    if (u.orderMode === 'move') {
      tasks.push({ label: 'Po dotarciu: obrona wyznaczonego punktu', status: 'queued' });
      return tasks;
    }
    if (u.orderMode === 'hold') {
      tasks.push({ label: 'Walka z miejsca (z poszanowaniem linii wzroku)', status: 'queued' });
      return tasks;
    }
    if (u.orderMode === 'retreat') {
      tasks.push({ label: 'Regeneracja zdrowia przy Warowni Króla', status: 'queued' });
      return tasks;
    }

    if (u.role === 'miner') {
      let manualDigs = 0;
      let autoDigs = 0;
      session.world.digOrders.forEach((o) => { if (o.auto) autoDigs++; else manualDigs++; });
      if (manualDigs > 0) tasks.push({ label: `Priorytet: zlecenia kopania gracza (${manualDigs})`, status: 'queued' });
      tasks.push({ label: 'Stawianie drabin i pochodni w ciemnych tunelach', status: 'queued' });
      tasks.push({ label: autoDigs > 0 ? `Autonomiczne wydobycie rud (${autoDigs})` : 'Planowanie czystych korytarzy do rud złota/żelaza', status: 'queued' });
      tasks.push({ label: 'Ostateczność: obrona wioski kilofem', status: 'standby' });
    } else if (u.role === 'worker') {
      let dmgCount = 0;
      session.world.structures.forEach((st) => {
        const b = sil.BLOCK_MAP.get(st.defId);
        if (st.hp < st.maxHp && b && !b.autoOnly && !b.isEnemyStruct) dmgCount++;
      });
      tasks.push({ label: dmgCount > 0 ? `Naprawa uszkodzonych fortyfikacji (${dmgCount})` : 'Gotowość do naprawy murów po fali', status: 'queued' });
      tasks.push({ label: 'Pomoc przy ręcznych wykopach i wyrąb drewna', status: 'queued' });
      tasks.push({ label: 'Ostateczność: obrona wioski młotem', status: 'standby' });
    } else if (u.role === 'farmer') {
      tasks.push({ label: 'Zbiory zboża na farmach (+2x produkcja)', status: 'queued' });
      tasks.push({ label: 'Zaopatrywanie spichlerza osady', status: 'queued' });
      tasks.push({ label: 'Ostateczność: obrona wioski sierpem', status: 'standby' });
    } else if (u.role === 'engineer') {
      tasks.push({ label: isWave ? 'Rzucanie granatów prochowych (+60% w pojazdy)' : 'Szybka naprawa murów i mostów (2.2x)', status: 'queued' });
      tasks.push({ label: 'Niszczenie wrogich mostów przy okazji z bliska', status: 'queued' });
      tasks.push({ label: 'Taktyczny odwrót po leczenie poniżej 28% HP', status: 'standby' });
    } else if (def.range > 3) {
      tasks.push({ label: 'Zajmowanie murów i mostów (+25% zasięgu)', status: 'queued' });
      tasks.push({ label: isWave ? 'Ostrzał widocznych celów (Linia Wzroku)' : 'Spokojna warta strzelecka', status: 'queued' });
      tasks.push({ label: 'Zmiana pozycji przy zasłoniętym widoku / odwrót <28% HP', status: 'standby' });
    } else {
      tasks.push({ label: isWave ? 'Przechwytywanie wrogów i maszyn oblężniczych' : 'Spokojna warta przy zewnętrznej bramie', status: 'queued' });
      if (u.role === 'paladin') tasks.push({ label: 'Aura leczenia dla pobliskich obrońców', status: 'queued' });
      if (u.role === 'pikeman') tasks.push({ label: 'Priorytet: Wilczy Jeźdźcy i Tarany (+80%)', status: 'queued' });
      tasks.push({ label: 'Odwrót pod Koszary <28% HP (powrót >68% HP)', status: 'standby' });
    }

    return tasks;
  }

  // =========================================================================
  // 5. POMOCNICY WALKI: OBRAŻENIA, POCISKI, WROGIE MOSTY I DESANT Z WIEŻY
  // =========================================================================
  function damageUnit(session, unit, rawDmg, callbacks, opts = {}) {
    const sil = S();
    if (!unit || unit.hp <= 0) return;
    const st = sil.getUnitEffectiveStats(unit);
    const effArmor = opts.armorPierce ? st.armor * 0.4 : st.armor;
    const finalDmg = Math.max(2, Math.round(rawDmg - effArmor * 0.6));
    unit.hp -= finalDmg;
    if (callbacks.onHit) callbacks.onHit(unit.x, unit.y, finalDmg, '#f87171');
    if (unit.hp <= 0 && session.defense.phase === 'active') session.defense.waveAlliesLost += 1;
  }

  function deploySiegeTowerTroops(session, towerEnemy, callbacks) {
    const sil = S();
    const count = towerEnemy.troopsInside || 0;
    towerEnemy.troopsInside = 0;
    for (let k = 0; k < count; k++) {
      const kind = k === 0 ? 'shieldbearer' : 'raider';
      const spawned = spawnEnemyFromKind(
        session, kind, towerEnemy.scaleHp, towerEnemy.scaleDmg,
        towerEnemy.x + (k - 1) * 0.8,
        Math.max(2, towerEnemy.y - 1),
        'free'
      );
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

    let dmg = rawDmg;
    if (isArrow && !armorPierce && enemy.arrowResist > 0) dmg = dmg * (1 - enemy.arrowResist);
    const effArmor = armorPierce ? Math.floor((enemy.armor || 0) * 0.25) : (enemy.armor || 0);
    const finalDmg = Math.max(3, Math.round(dmg - effArmor * 0.55));
    enemy.hp -= finalDmg;
    if (callbacks.onHit) callbacks.onHit(enemy.x, enemy.y, finalDmg, isArrow && enemy.arrowResist > 0.35 && !armorPierce ? '#94a3b8' : '#fde047');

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
        color: '#fb923c',
        kind: 'grenade',
        armorPierce: true,
        splashRadius: def.splashRadius || 2.3,
        ownerUnit: u,
        life: flightT + 0.35
      });
      if (callbacks.onShoot) callbacks.onShoot(false);
      return;
    }

    const spd = isCannon ? 18 : 23;
    session.defense.projectiles.push({
      x: u.x + 0.5,
      y: u.y + 0.1,
      vx: (dx / dist) * spd,
      vy: (dy / dist) * spd - (isCannon ? 2.2 : 1.25),
      dmg: Math.round(uStats.dmg * aura.atkMult * (elevated ? 1.2 : 1.0)),
      color: isCannon ? '#fb923c' : (def.armorPierce ? '#c084fc' : '#fde047'),
      kind: isCannon ? 'cannonball' : 'arrow',
      armorPierce: Boolean(def.armorPierce || isCannon),
      splashRadius: def.splashRadius || 0,
      ownerUnit: u,
      life: 2.5
    });
    if (callbacks.onShoot) callbacks.onShoot(isCannon);
  }

  // Okazjonalne niszczenie wrogiego mostu TYLKO gdy żołnierz jest bardzo blisko (<= 2.2 pola) i nie ma wroga obok!
  function findVeryCloseEnemyBridge(world, u) {
    let best = null;
    let bestD = 2.25;
    world.structures.forEach((st) => {
      if (st.defId !== 'enemy_bridge') return;
      const d = Math.hypot(st.x - u.x, (st.y - 1) - u.y);
      if (d <= bestD) { bestD = d; best = st; }
    });
    return best;
  }

  function findBlockingStructureInFrontOfEnemy(world, ex, ey) {
    const sil = S();
    const gx = Math.round(ex);
    const gy = Math.round(ey);
    const checks = [
      [Math.floor(ex - 0.6), gy],
      [Math.floor(ex - 0.6), gy - 1],
      [gx - 1, gy],
      [gx - 1, gy - 1]
    ];
    for (let i = 0; i < checks.length; i++) {
      const st = sil.getStructureAt(world, checks[i][0], checks[i][1]);
      if (!st) continue;
      const def = sil.BLOCK_MAP.get(st.defId);
      if (def && !def.isEnemyStruct && def.solidForEnemy && !(def.isGate && st.isOpen)) {
        return { st, def };
      }
    }
    return null;
  }

  // =========================================================================
  // 6. GŁÓWNE AI JEDNOSTEK GRACZA (Z HISTEREZĄ, LOS, GRAWITACJĄ I GÓRNIKAMI)
  // =========================================================================
  function selectBestMeleeTarget(session, u, uDef) {
    const enemies = session.defense.enemies;
    let locked = null;
    let lockedDist = Infinity;

    if (u.targetEnemyId) {
      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (e && e.hp > 0 && e.id === u.targetEnemyId) {
          locked = e;
          lockedDist = Math.hypot(e.x - u.x, e.y - u.y);
          break;
        }
      }
    }

    let best = locked;
    let bestScore = locked ? (-lockedDist + 3.2) : -1e9; // histereza przywiązania do obecnego celu!

    for (let j = 0; j < enemies.length; j++) {
      const e = enemies[j];
      if (!e || e.hp <= 0) continue;
      const d = Math.hypot(e.x - u.x, e.y - u.y);
      let sc = -d;
      if (uDef.antiHeavyMult && (e.isVehicle || e.isCavalry)) sc += 5.5;
      if (e.isBridgeBuilder && d < 12) sc += 4.5;
      if (e.kind === 'catapult' && d < 14) sc += 3.5;
      if (sc > bestScore) {
        bestScore = sc;
        best = e;
      }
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

      const losOk = sil.hasLineOfSight(world, u.x, u.y, e.x, e.y, {
        startYOffset: isArcLob ? -0.35 : 0.28
      });

      if (d <= effRange && losOk) {
        let sc = -d;
        if (e.isHealer) sc += 14;
        if (e.isBridgeBuilder) sc += 13;
        if (e.kind === 'sapper' || e.kind === 'pyromancer') sc += 9;
        if ((u.role === 'cannoneer' || u.role === 'engineer') && e.isVehicle) sc += 12;
        if ((u.role === 'crossbowman' || u.role === 'merc_crossbow') && (e.armor >= 6 || e.kind === 'heavy_crossbow')) sc += 8;
        if (sc > bestScore) {
          bestScore = sc;
          bestVisible = e;
        }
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

      if (u.contractSec > 0) {
        u.contractSec -= dt;
        if (u.contractSec <= 0) {
          if (session.selectedUnitId === u.id) session.selectedUnitId = null;
          session.units.splice(i, 1);
          if (callbacks.onToast) callbacks.onToast(`${u.name} zakończył swój kontrakt najemniczy.`);
          continue;
        }
      }

      // 1. FIZYKA GRAWITACJI (ZAWSZE PIERWSZA — ZERO LEWITOWANIA!)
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

      // Aura leczenia Paladyna
      if (uDef.auraHeal) {
        u.healPulseCd = Math.max(0, (u.healPulseCd || 0) - dt);
        if (u.healPulseCd <= 0) {
          u.healPulseCd = 3.0;
          let healedAny = false;
          for (let j = 0; j < session.units.length; j++) {
            const ally = session.units[j];
            if (ally && ally.hp > 0 && ally.hp < ally.maxHp && Math.hypot(ally.x - u.x, ally.y - u.y) <= 4.5) {
              ally.hp = Math.min(ally.maxHp, ally.hp + 20);
              healedAny = true;
            }
          }
          if (healedAny && callbacks.onPaladinHeal) callbacks.onPaladinHeal(u.x, u.y);
        }
      }

      // Regeneracja przy Warowni lub Koszarach
      const nearKeep = Math.abs(u.x - world.kingX) < 6;
      let nearBarracks = false;
      world.structures.forEach((st) => {
        if (st.defId === 'barracks' && Math.hypot(u.x - st.x, u.y - st.y) < 5.0) nearBarracks = true;
      });
      if ((nearKeep || nearBarracks) && u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + (nearBarracks ? 15 : 8) * dt);
      }

      const gx = sil.clamp(Math.round(u.x), 0, world.width - 1);
      const elevated = u.y < (world.surfaceY[gx] - 1.8);
      const isRanged = uDef.range > 3;
      const effRange = isRanged ? uStats.range * (elevated ? 1.25 : 1.0) : (uStats.range + 0.45);
      const isCombat = uDef.group === 'army' || uDef.group === 'merc';

      // Najbliższy wróg ogólny
      let nearestEnemy = null;
      let nearestDist = Infinity;
      for (let j = 0; j < def.enemies.length; j++) {
        const e = def.enemies[j];
        if (!e || e.hp <= 0) continue;
        const d = Math.hypot(e.x - u.x, e.y - u.y);
        if (d < nearestDist) { nearestDist = d; nearestEnemy = e; }
      }

      // --- A. ROZKAZY RĘCZNE GRACZA ---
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
            u.atkCooldown = u.role === 'merc_berserker' ? 0.58 : 0.82;
            damageEnemy(session, nearestEnemy, Math.round(uStats.dmg * aura.atkMult * heavyBonus), u, callbacks);
          }
          continue;
        }

        // Okazjonalne zniszczenie wrogiego mostu, jeśli gracz posłał jednostkę tuż obok niego!
        if (isCombat && (!nearestEnemy || nearestDist > 4.5)) {
          const nearBridge = findVeryCloseEnemyBridge(world, u);
          if (nearBridge) {
            u.facing = nearBridge.x >= u.x ? 1 : -1;
            u.stateLabel = 'Rozbija wrogi most';
            if (u.atkCooldown <= 0) {
              u.atkCooldown = 0.9;
              const mult = u.role === 'engineer' ? 1.8 : 1.0;
              nearBridge.hp -= Math.round(uStats.dmg * mult);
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

      // --- B. CYWILE PODCZAS FALI: OBRONA OSTATECZNA LUB SPOKOJNE SCHRONIENIE ---
      if (!isCombat && isWave) {
        if (u.assignedDigKey) {
          const o = world.digOrders.get(u.assignedDigKey);
          if (o && o.assignedUnitId === u.id) o.assignedUnitId = null;
          u.assignedDigKey = null;
        }

        const lastStand = Boolean(
          nearestEnemy && (
            aliveSoldiers === 0 ||
            nearestDist <= 3.6 ||
            nearestEnemy.x <= world.kingX + 14
          )
        );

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

      // --- C. AUTO AI WOJSKA (Z HISTEREZĄ LECZENIA 28% -> 68% I LINIĄ WZROKU!) ---
      if (isCombat) {
        // Histereza wycofania po leczenie (bez migania w tę i we w tę!)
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
          world.structures.forEach((st) => {
            if (st.defId === 'barracks') { healX = st.x + 1; healY = st.y; }
          });
          if (Math.hypot(u.x - healX, u.y - healY) > 1.8) {
            u.stateLabel = 'Odwrót po leczenie';
            if (u.repathTimer <= 0 || u.path.length === 0) {
              sil.setEntityTarget(u, world, healX, healY, 'ally', { repathInterval: 1.0 });
            }
            sil.moveEntityAlongPath(u, world, dt, uStats.speed * 1.15, 'ally');
          } else {
            u.stateLabel = 'Leczy rany';
            u.vx = 0;
          }
          continue;
        }

        // Inżynier Oblężniczy w czasie pokoju błyskawicznie naprawia mury, bramy i mosty (2.2x)!
        if (u.role === 'engineer' && !isWave) {
          let damaged = null;
          let dDist = Infinity;
          world.structures.forEach((st) => {
            const bDef = sil.BLOCK_MAP.get(st.defId);
            if (st.hp < st.maxHp && bDef && !bDef.autoOnly && !bDef.isEnemyStruct) {
              const d = Math.hypot(st.x - u.x, st.y - u.y);
              if (d < dDist) { dDist = d; damaged = st; }
            }
          });
          if (damaged) {
            const stand = sil.findAdjacentStandable(world, damaged.x, damaged.y, 'ally') || { x: damaged.x - 1, y: damaged.y };
            if (Math.hypot(u.x - stand.x, u.y - stand.y) <= 1.85) {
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

        if (isRanged) {
          const { bestVisible, nearestBlocked } = selectBestVisibleRangedTarget(session, u, effRange);

          if (bestVisible) {
            // Taktyczny odskok tylko jeśli wróg podszedł bardzo blisko na ziemi (nie na murze!)
            if (!elevated && nearestEnemy && nearestDist < 2.8 && nearestEnemy.x > u.x && u.stateLockTimer <= 0) {
              u.stateLabel = 'Utrzymuje dystans';
              u.stateLockTimer = 1.1;
              const stepBackX = sil.clamp(Math.round(u.x - 3), world.kingX + 3, world.width - 4);
              sil.setEntityTarget(u, world, stepBackX, world.surfaceY[stepBackX] - 1, 'ally', { repathInterval: 0.7 });
              sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
            } else {
              u.vx = 0;
              u.facing = bestVisible.x >= u.x ? 1 : -1;
              u.stateLabel = elevated ? 'Ostrzał z wysokości' : 'Ostrzał celu';
            }
            if (u.atkCooldown <= 0) {
              fireAllyProjectile(session, u, uStats, bestVisible, aura, elevated, callbacks);
            }
          } else if (nearestBlocked) {
            // Wróg jest w pobliżu, ale ŚCIANA / PODŁOGA ZASŁANIA WIDOK -> szukamy pozycji z czystym LOS!
            u.stateLabel = 'Szuka czystej linii strzału';
            if (u.repathTimer <= 0 || u.path.length === 0) {
              const vantage = findVantagePointWithLOS(world, u, nearestBlocked, effRange);
              if (vantage) {
                sil.setEntityTarget(u, world, vantage.x, vantage.y, 'ally', { repathInterval: 1.1 });
              } else {
                const highSpot = findBestHighSpotForRanged(session, u, nearestBlocked);
                if (highSpot && Math.hypot(u.x - highSpot.x, u.y - highSpot.y) > 0.8) {
                  sil.setEntityTarget(u, world, highSpot.x, highSpot.y, 'ally', { repathInterval: 1.1 });
                } else {
                  const approachX = sil.clamp(Math.round(nearestBlocked.x - 5), world.kingX + 3, world.width - 5);
                  sil.setEntityTarget(u, world, approachX, world.surfaceY[approachX] - 1, 'ally', { repathInterval: 0.9 });
                }
              }
            }
            sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
          } else {
            // Brak wroga w zasięgu -> zajmij stabilne stanowisko na murze / wieży / moście (z histerezą!)
            const highSpot = findBestHighSpotForRanged(session, u, nearestEnemy);
            if (highSpot && Math.hypot(u.x - highSpot.x, u.y - highSpot.y) > 0.75) {
              u.stateLabel = 'Wchodzi na mury';
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
                sil.setEntityTarget(u, world, highSpot.x, highSpot.y, 'ally', { repathInterval: 1.3 });
              }
              sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
            } else if (nearestEnemy) {
              u.stateLabel = 'Zajmuje pozycję strzelecką';
              if (u.repathTimer <= 0) {
                const targetX = sil.clamp(Math.round(nearestEnemy.x - 9), world.kingX + 4, world.width - 6);
                sil.setEntityTarget(u, world, targetX, world.surfaceY[targetX] - 1, 'ally', { repathInterval: 0.9 });
              }
              sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
            } else {
              // Okazjonalnie: jeśli stoi bardzo blisko wrogiego mostu, rozbija go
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
                u.stateLabel = elevated ? 'Warta na murach' : 'Warta strzelecka';
                u.vx = 0;
                u.facing = 1;
              }
            }
          }
        } else {
          // Walka wręcz (Rycerz, Pikinier, Paladyn, Berserker)
          const meleeTarget = selectBestMeleeTarget(session, u, uDef);
          if (meleeTarget) {
            const d = Math.hypot(meleeTarget.x - u.x, meleeTarget.y - u.y);
            if (d <= effRange) {
              u.vx = 0;
              u.facing = meleeTarget.x >= u.x ? 1 : -1;
              u.stateLabel = 'Walka wręcz';
              if (u.atkCooldown <= 0) {
                const heavyBonus = (uDef.antiHeavyMult && (meleeTarget.isVehicle || meleeTarget.isCavalry)) ? uDef.antiHeavyMult : 1.0;
                u.atkCooldown = u.role === 'merc_berserker' ? 0.58 : (u.role === 'pikeman' ? 0.88 : 0.80);
                damageEnemy(session, meleeTarget, Math.round(uStats.dmg * aura.atkMult * heavyBonus), u, callbacks);
              }
            } else {
              u.stateLabel = 'Szarżuje na wroga';
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
                sil.setEntityTarget(u, world, meleeTarget.x, meleeTarget.y, 'ally', { repathInterval: 0.65 });
              }
              sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
            }
          } else {
            // Okazjonalnie: jeśli żołnierz stoi bardzo blisko wrogiego mostu, niszczy go przy okazji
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

            // Spokojna warta przy najbardziej wysuniętej bramie / murze (bez krążenia w kółko!)
            const frontX = findFrontmostPlayerWallX(world);
            const guardX = sil.clamp(frontX - 2 - (u.id % 4), 14, world.spawnX - 10);
            const guardY = world.surfaceY[guardX] - 1;
            if (Math.hypot(u.x - guardX, u.y - guardY) > 1.5) {
              u.stateLabel = 'Zajmuje posterunek';
              if (u.repathTimer <= 0 || u.pathNavVersion !== world.navVersion) {
                sil.setEntityTarget(u, world, guardX, guardY, 'ally', { repathInterval: 1.4 });
              }
              sil.moveEntityAlongPath(u, world, dt, uStats.speed * 0.85, 'ally');
            } else {
              u.stateLabel = 'Warta przy bramie';
              u.vx = 0;
              u.facing = 1;
            }
          }
        }
        continue;
      }

      // --- D. AUTO AI CYWILÓW W CZASIE POKOJU (BEZBŁĘDNY GÓRNIK + NAPRAWA + FARMA) ---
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

        // Wybierz lub zweryfikuj osiągalne zlecenie z pełnym testem ścieżki A*
        if (!activeOrder || (u.path.length === 0 && Math.hypot(u.x - activeOrder.x, u.y - activeOrder.y) > 1.65)) {
          const picked = findReachableDigOrder(session, u);
          if (picked) {
            if (u.assignedDigKey && u.assignedDigKey !== picked.key) {
              const prev = world.digOrders.get(u.assignedDigKey);
              if (prev && prev.assignedUnitId === u.id) prev.assignedUnitId = null;
            }
            u.assignedDigKey = picked.key;
            picked.ord.assignedUnitId = u.id;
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
            // Na miejscu — kopie bez zacinania!
            u.vx = 0;
            u.path = [];
            u.digStuckTimer = 0;
            u.facing = activeOrder.x >= u.x ? 1 : -1;
            u.stateLabel = activeOrder.auto ? 'Kopie rudy (auto)' : 'Kopie wyznaczony tunel';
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

            // Bezpiecznik zatoru: jeśli górnik przez 2.6 s nie przesunął się -> pomiń ten blok na 8 s i weź następny!
            if (Math.hypot(u.x - (u.lastDigX || u.x), u.y - (u.lastDigY || u.y)) < 0.1) {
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

      // Robotnik naprawia uszkodzone mury i mosty
      if (u.role === 'worker') {
        let damaged = null;
        let dDist = Infinity;
        world.structures.forEach((st) => {
          const bDef = sil.BLOCK_MAP.get(st.defId);
          if (st.hp < st.maxHp && bDef && !bDef.autoOnly && !bDef.isEnemyStruct) {
            const d = Math.hypot(st.x - u.x, st.y - u.y);
            if (d < dDist) { dDist = d; damaged = st; }
          }
        });
        if (damaged) {
          const stand = sil.findAdjacentStandable(world, damaged.x, damaged.y, 'ally') || { x: damaged.x - 1, y: damaged.y };
          if (Math.hypot(u.x - stand.x, u.y - stand.y) <= 1.8) {
            u.vx = 0;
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

      // Rolnik pracuje spokojnie na farmie (zmienia kłos co ~5s, nie biega w kółko!)
      if (u.role === 'farmer') {
        let farm = null;
        world.structures.forEach((st) => { if (!farm && st.defId === 'farm_wheat') farm = st; });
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

      // Jeśli górnik skończył kopać i jest pod ziemią -> wychodzi czysto drabiną na górę
      if (Math.round(u.y) > world.surfaceY[gx]) {
        u.stateLabel = 'Wychodzi szybem na powierzchnię';
        if (u.repathTimer <= 0 || u.path.length === 0) {
          sil.setEntityTarget(u, world, world.kingX + 6, world.kingGroundY - 1, 'ally', { repathInterval: 1.2 });
        }
        sil.moveEntityAlongPath(u, world, dt, uStats.speed, 'ally');
        continue;
      }

      // Spokojny postój w osadzie (z przerwą 7–12 sekund zamiast ciągłego krążenia!)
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
  }

  // =========================================================================
  // 7. SYSTEM FAL (AWANGARDA BUDOWNICZYCH -> MASZYNY Z PRZODU -> PIECHOTA)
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
      mem.lastAdaptationNote = 'Po ciężkim starciu wróg wyśle lżejszy zwiad (fala wytchnienia) — idealny czas na rozbudowę i awanse!';
    } else if (unbridgedRivers && nextWaveNum >= 2) {
      mem.lastAdaptationNote = 'Wywiad: wróg szykuje Budowniczych z eskortą do zmostowania rzeki przed wjazdem maszyn oblężniczych!';
    } else if (mem.rangedThreat >= mem.wallThreat && mem.rangedThreat > 1.8) {
      mem.lastAdaptationNote = 'Wróg zauważył Twój silny ostrzał — następny atak wystawi Tarczowników, Ciężkich Kuszników i Katapulty!';
    } else if (mem.wallThreat > 1.8) {
      mem.lastAdaptationNote = 'Twoje mury zatrzymały szturm — wróg wysyła Tarany i Wieże Oblężnicze na samym czele fali!';
    } else if (mem.quickDefeatStreak >= 2) {
      mem.lastAdaptationNote = 'Rozbiłeś ostatnie fale zbyt łatwo — w kolejnym natarciu wróg rzuci większe i szybsze siły!';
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

    // 3 wyraźne rzuty formacji:
    // 1) vanguard: Budowniczowie Wrogów + 2-3 eskortujących piechurów (jeśli jest rzeka do zmostowania)
    // 2) spearhead: Maszyny oblężnicze (Taran, Wieża Oblężnicza, Katapulta) — JADĄ PIERWSZE W GŁÓWNEJ FALI!
    // 3) mainForce: Piechota maszerująca W OSŁONIE ZA MASZYNAMI (plus flankujący Wilczy Jeźdźcy)
    const vanguard = [];
    const spearhead = [];
    const mainForce = [];

    if (hasUnbridgedRiver && w >= 2 && !isBreather) {
      // Eskorta (2-3 piechurów przed/obok Budowniczego) + 1-2 Budowniczych Wroga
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
      // Maszyny oblężnicze NA CZELE głównej fali!
      if (w >= 3 && (antiWall || w % 2 === 1)) spearhead.push({ kind: 'ram', roleTag: 'spearhead' });
      if (w >= 5 && (antiWall || w % 3 === 2)) spearhead.push({ kind: 'siege_tower', roleTag: 'spearhead' });
      if (w >= 4 && (antiRanged || w % 2 === 0)) {
        spearhead.push({ kind: 'catapult', roleTag: 'spearhead' });
        if (w >= 8 && antiRanged) spearhead.push({ kind: 'catapult', roleTag: 'spearhead' });
      }
      if (includeBoss) spearhead.push({ kind: 'boss', roleTag: 'spearhead' });

      // Piechota eskortująca ZA maszynami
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
      if (w >= 5 && !mainForce.some((x) => x.kind === 'war_shaman')) {
        mainForce.push({ kind: 'war_shaman', roleTag: 'main' });
      }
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
    const sy = customY !== null ? customY : (world.surfaceY[sx] - 1);
    const id = session.nextEnemyId++;
    const def = sil.ENEMY_MAP.get(kind) || sil.ENEMY_CATALOG[0];
    const hp = Math.round(def.hp * scaleHp);

    return {
      id,
      kind: def.id,
      roleTag,
      x: sx,
      y: sy,
      vx: 0,
      vy: 0,
      falling: false,
      inWater: false,
      hp,
      maxHp: hp,
      dmg: Math.round(def.dmg * scaleDmg),
      armor: def.armor || 0,
      arrowResist: def.arrowResist || 0,
      armorPierce: Boolean(def.armorPierce),
      speed: def.speed,
      range: def.range,
      structMult: def.structMult,
      reward: def.reward,
      isVehicle: Boolean(def.isVehicle),
      isCavalry: Boolean(def.isCavalry),
      isHealer: Boolean(def.isHealer),
      isBridgeBuilder: Boolean(def.isBridgeBuilder),
      troopsInside: def.carriesTroops || 0,
      buildProgress: 0,
      atkCooldown: 0,
      healCooldown: 2.0,
      fireAnim: 0,
      scaleHp,
      scaleDmg,
      path: [],
      pathNavVersion: 0,
      repathTimer: 0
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

    def.spawnQueue = comp.queue.map((item) => ({
      kind: item.kind,
      roleTag: item.roleTag,
      scaleHp: comp.scaleHp,
      scaleDmg: comp.scaleDmg
    }));
    def.spawnTimer = 0;
    session.guide.steps.startedWave = true;

    // Natychmiast wypuść pierwszą grupkę (Awangardę lub szpicę maszyn!), by akcja ruszyła od pierwszej sekundy
    const instantCount = Math.min(3, def.spawnQueue.length);
    for (let i = 0; i < instantCount; i++) {
      const item = def.spawnQueue.shift();
      const e = spawnEnemyFromKind(session, item.kind, item.scaleHp, item.scaleDmg, null, null, item.roleTag);
      e.x -= i * 1.3;
      e.y = session.world.surfaceY[sil.clamp(Math.round(e.x), 0, session.world.width - 1)] - 1;
      def.enemies.push(e);
    }
    def.spawnTimer = 0.95;

    if (callbacks.onWaveStart) callbacks.onWaveStart(def.waveNumber, comp.profileName, comp.isBreather);
    return { ok: true, waveNumber: def.waveNumber, count: comp.queue.length, isBreather: comp.isBreather };
  }

  // =========================================================================
  // 8. GŁÓWNA PĘTLA WALKI, WIEŻ (Z LOS!), POCISKÓW I AI WROGÓW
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

    // Wylicz bieżącą intensywność bitwy (0..1) dla dynamicznej muzyki
    const hasHeavyThreat = def.enemies.some((e) => e && e.hp > 0 && (e.isVehicle || e.kind === 'boss' || e.kind === 'juggernaut'));
    const rawIntensity = sil.clamp((def.enemies.length / 14) + (hasHeavyThreat ? 0.35 : 0), 0.15, 1.0);
    def.combatIntensity = (def.combatIntensity || 0) + (rawIntensity - (def.combatIntensity || 0)) * Math.min(1, dt * 2.5);

    if (def.spawnQueue.length > 0) {
      def.spawnTimer -= dt;
      if (def.spawnTimer <= 0) {
        const next = def.spawnQueue.shift();
        def.enemies.push(spawnEnemyFromKind(session, next.kind, next.scaleHp, next.scaleDmg, null, null, next.roleTag));
        // Jeśli po awangardzie wchodzi główna fala, daj Budowniczym chwilę przewagi!
        const nextIsMainAfterVanguard = next.roleTag === 'vanguard' && def.spawnQueue.length > 0 && def.spawnQueue[0].roleTag !== 'vanguard';
        def.spawnTimer = nextIsMainAfterVanguard ? 3.2 : (next.kind === 'ram' || next.kind === 'siege_tower' || next.kind === 'catapult' ? 1.5 : 0.72);
      }
    }

    // 1. Wieże łucznicze gracza — Z POSZANOWANIEM LINII WZROKU (LOS)!
    const aura = sil.getAuraMultiplier(session);
    world.structures.forEach((st) => {
      const bDef = sil.BLOCK_MAP.get(st.defId);
      if (!bDef || !bDef.isTower) return;
      st.fireCooldown = Math.max(0, (st.fireCooldown || 0) - dt);
      if (st.fireCooldown > 0) return;

      const lvl = st.level || 1;
      const effRange = bDef.range + (lvl - 1) * 1.5;
      const ox = st.x + st.w * 0.5;
      const oy = st.y - st.h + 0.6;
      let target = null;
      let bestScore = -1e9;

      for (let i = 0; i < def.enemies.length; i++) {
        const e = def.enemies[i];
        if (!e || e.hp <= 0) continue;
        const d = Math.hypot(e.x - ox, e.y - oy);
        if (d < effRange && sil.hasLineOfSight(world, st.x + 0.5, st.y - st.h, e.x, e.y)) {
          const sc = -d + (e.isHealer ? 12 : 0) + (e.isBridgeBuilder ? 11 : 0) + (e.kind === 'sapper' ? 8 : 0);
          if (sc > bestScore) { bestScore = sc; target = e; }
        }
      }

      if (target) {
        const hasArcherNearby = session.units.some((u) => u.hp > 0 && (u.role === 'archer' || u.role === 'crossbowman') && Math.hypot(u.x - st.x, u.y - (st.y - 2)) < 3.5);
        st.fireCooldown = (hasArcherNearby ? bDef.fireInterval * 0.72 : bDef.fireInterval) / aura.workMult;
        const dx = target.x + 0.5 - ox;
        const dy = target.y + 0.2 - oy;
        const dist = Math.max(0.2, Math.hypot(dx, dy));
        const spd = 23;
        def.projectiles.push({
          x: ox, y: oy,
          vx: (dx / dist) * spd,
          vy: (dy / dist) * spd - 1.15,
          dmg: Math.round(bDef.damage * (1 + (lvl - 1) * 0.28) * aura.atkMult),
          color: '#fbbf24',
          kind: 'arrow',
          armorPierce: lvl >= 3,
          splashRadius: 0,
          ownerUnit: null,
          life: 2.3
        });
        if (callbacks.onShoot) callbacks.onShoot(false);
      }
    });

    // 2. Pociski gracza (strzały, bełty, granaty Inżyniera, kule armatnie Kanoniera)
    for (let i = def.projectiles.length - 1; i >= 0; i--) {
      const p = def.projectiles[i];
      p.life -= dt;
      const grav = p.kind === 'grenade' ? 9.5 : (p.kind === 'cannonball' ? 8.5 : 5.0);
      p.vy += grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const gx = Math.floor(p.x);
      const gy = Math.floor(p.y);
      const hitGround = sil.isSolidTerrain(world.getTile(gx, gy));
      const hitStruct = sil.getStructureAt(world, gx, gy);
      const hitBlockingWall = Boolean(
        p.kind === 'arrow' && hitStruct &&
        sil.BLOCK_MAP.get(hitStruct.defId) &&
        sil.BLOCK_MAP.get(hitStruct.defId).blocksSight &&
        !(sil.BLOCK_MAP.get(hitStruct.defId).isGate && hitStruct.isOpen) &&
        p.life < 2.25 // nie blokuj na własnym murze tuż przy wylocie
      );

      let hitEnemy = null;
      for (let j = 0; j < def.enemies.length; j++) {
        const e = def.enemies[j];
        if (!e || e.hp <= 0) continue;
        const hitR = e.isVehicle || e.kind === 'boss' ? 1.45 : 0.95;
        if (Math.hypot(e.x + 0.5 - p.x, e.y + 0.3 - p.y) < hitR) { hitEnemy = e; break; }
      }

      if (p.life <= 0 || hitGround || hitBlockingWall || hitEnemy) {
        if ((p.kind === 'cannonball' || p.kind === 'grenade') && (hitGround || hitEnemy || p.life <= 0)) {
          const rad = p.splashRadius || 2.4;
          const vehBonus = p.kind === 'grenade' ? 1.6 : 1.5;
          for (let j = 0; j < def.enemies.length; j++) {
            const e = def.enemies[j];
            if (!e || e.hp <= 0) continue;
            if (Math.hypot(e.x + 0.5 - p.x, e.y + 0.3 - p.y) <= rad) {
              const mult = (e.isVehicle || e.kind === 'boss') ? vehBonus : 1.0;
              damageEnemy(session, e, Math.round(p.dmg * mult), p.ownerUnit, callbacks, { isArrow: false, armorPierce: true });
            }
          }
          // Granaty Inżyniera dodatkowo uszkadzają wrogie mosty w polu rażenia!
          if (p.kind === 'grenade') {
            world.structures.forEach((st) => {
              if (st.defId === 'enemy_bridge' && Math.hypot(st.x + 0.5 - p.x, st.y - p.y) <= rad) {
                st.hp -= Math.round(p.dmg * 1.6);
                if (st.hp <= 0) {
                  sil.unregisterStructure(world, st.uid);
                  if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(st);
                }
              }
            });
          }
          if (callbacks.onCannonImpact) callbacks.onCannonImpact(p.x, p.y);
        } else if (hitEnemy) {
          damageEnemy(session, hitEnemy, p.dmg, p.ownerUnit, callbacks, { isArrow: true, armorPierce: p.armorPierce });
        }
        def.projectiles.splice(i, 1);
      }
    }

    // 3. Pociski wrogów (strzały, ciężkie bełty, płonące butelki, głazy katapult)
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
      const hitStruct = sil.getStructureAt(world, gx, gy);
      const hitPlayerStruct = Boolean(hitStruct && sil.BLOCK_MAP.get(hitStruct.defId) && !sil.BLOCK_MAP.get(hitStruct.defId).autoOnly && !sil.BLOCK_MAP.get(hitStruct.defId).isEnemyStruct);
      let impacted = p.life <= 0 || hitTerrain || hitPlayerStruct;

      if (!impacted && (p.kind === 'arrow' || p.kind === 'heavy_bolt' || p.kind === 'firebomb')) {
        for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
          const u = session.units[uIdx];
          if (u && u.hp > 0 && Math.hypot(u.x + 0.5 - p.x, u.y + 0.3 - p.y) < 0.85) {
            if (p.kind !== 'firebomb') {
              damageUnit(session, u, p.dmg, callbacks, { armorPierce: p.kind === 'heavy_bolt' });
            }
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
            const bDef = sil.BLOCK_MAP.get(st.defId);
            if (!bDef || bDef.autoOnly || bDef.isEnemyStruct) return;
            if (Math.hypot(st.x + st.w * 0.5 - p.x, st.y - p.y) <= rad) {
              const woodBonus = isFire && (st.defId === 'wall_wood' || st.defId === 'bridge_wood' || st.defId === 'stairs_wood' || st.defId === 'house_cottage') ? 1.8 : 1.0;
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

    // 4. Wyznacz liderów formacji (maszyny oblężnicze z przodu, Budowniczowie w awangardzie)
    let leadSiegeEngine = null;
    let activeBuilder = null;
    for (let i = 0; i < def.enemies.length; i++) {
      const en = def.enemies[i];
      if (!en || en.hp <= 0) continue;
      if ((en.kind === 'ram' || en.kind === 'siege_tower') && (!leadSiegeEngine || en.x < leadSiegeEngine.x)) {
        leadSiegeEngine = en;
      }
      if (en.isBridgeBuilder && (!activeBuilder || en.x < activeBuilder.x)) {
        activeBuilder = en;
      }
    }

    const frontWallX = findFrontmostPlayerWallX(world);
    const unbridgedSpots = findUnbridgedWaterSpots(world);
    const throneTargetX = world.kingX + 3;
    const throneTargetY = world.kingGroundY - 1;

    // 5. Pętla AI wszystkich 15 typów wrogów
    for (let i = def.enemies.length - 1; i >= 0; i--) {
      const e = def.enemies[i];
      if (!e || e.hp <= 0) {
        if (session.selectedEnemyId === (e && e.id)) session.selectedEnemyId = null;
        def.enemies.splice(i, 1);
        continue;
      }

      // FIZYKA GRAWITACJI WROGA (ZERO LEWITOWANIA!)
      if (sil.stepEntityGravity(e, world, dt, 'enemy')) {
        continue;
      }

      e.atkCooldown = Math.max(0, e.atkCooldown - dt);
      e.repathTimer = Math.max(0, e.repathTimer - dt);
      e.fireAnim = Math.max(0, (e.fireAnim || 0) - dt * 1.4);

      // Szaman Wojenny leczy pobliskich wrogów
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

      // Pułapki gracza pod stopami
      const stUnder = sil.getStructureAt(world, Math.round(e.x), Math.round(e.y));
      if (stUnder) {
        const bDef = sil.BLOCK_MAP.get(stUnder.defId);
        if (bDef && bDef.isSpikes) {
          const cavBonus = e.isCavalry ? 1.8 : 1.0;
          e.hp -= bDef.dps * cavBonus * dt;
          stUnder.hp -= 4 * dt;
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

      // --- A. BUDOWNICZY WROGA: ZATRZYMUJE SIĘ PRZED RZEKĄ I BUDUJE MOST KLOCEK PO KLOCKU ---
      if (e.isBridgeBuilder && unbridgedSpots.length > 0) {
        // Wybierz najbliższy nieprzeprawiony kafelek wody przed nim (od prawej strony rzeki!)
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
            e.fireAnim = 1.0; // animacja młota!
            e.buildProgress = (e.buildProgress || 0) + dt / 2.4;
            if (e.buildProgress >= 1.0) {
              e.buildProgress = 0;
              sil.placeEnemyBridgeAt(world, targetSpot.x, targetSpot.y);
              if (callbacks.onEnemyBridgeBuilt) callbacks.onEnemyBridgeBuilt(targetSpot.x, targetSpot.y);
            }
            continue;
          } else {
            e.buildProgress = 0;
            if (e.repathTimer <= 0 || e.pathNavVersion !== world.navVersion || e.path.length === 0) {
              sil.setEntityTarget(e, world, standX, standY, 'enemy', { repathInterval: 0.9 });
            }
            sil.moveEntityAlongPath(e, world, dt, e.speed, 'enemy');
            continue;
          }
        }
      } else if (e.isBridgeBuilder) {
        e.buildProgress = 0;
      }

      // --- B. KATAPULTA — OSTRZAŁ ŁUKIEM PONAD MURAMI ---
      if (e.kind === 'catapult') {
        let catTarget = null;
        let bestDist = e.range;
        world.structures.forEach((st) => {
          const bDef = sil.BLOCK_MAP.get(st.defId);
          if (!bDef || bDef.autoOnly || bDef.isEnemyStruct) return;
          const d = Math.hypot(st.x - e.x, st.y - e.y);
          if (d <= bestDist && st.x < e.x - 4) { bestDist = d; catTarget = { x: st.x + st.w * 0.5, y: st.y - st.h * 0.5 }; }
        });
        if (!catTarget && Math.abs(e.x - world.kingX) <= e.range) {
          catTarget = { x: world.kingX + 1, y: world.kingGroundY - 2 };
        }
        if (catTarget) {
          e.vx = 0;
          if (e.atkCooldown <= 0) {
            e.atkCooldown = 3.8;
            e.fireAnim = 1.0;
            const flightT = sil.clamp(Math.abs(e.x - catTarget.x) / 11.5, 0.85, 1.7);
            const ox = e.x + 0.3;
            const oy = e.y - 0.8;
            eProjs.push({
              x: ox, y: oy,
              vx: (catTarget.x - ox) / flightT,
              vy: (catTarget.y - oy - 0.5 * 11.5 * flightT * flightT) / flightT,
              dmg: e.dmg, kind: 'boulder', life: flightT + 0.5
            });
            if (callbacks.onShoot) callbacks.onShoot(true);
          }
          continue;
        }
      }

      // --- C. PODPALACZ — Z LINIĄ WZROKU (LEKKI ŁUK PONAD NISKIM PROGIEM) ---
      if (e.kind === 'pyromancer') {
        let fireTgt = null;
        let bestD = e.range;
        world.structures.forEach((st) => {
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
          if (e.atkCooldown <= 0) {
            e.atkCooldown = 2.3;
            const flightT = sil.clamp(bestD / 11.0, 0.5, 1.2);
            const ox = e.x + 0.2;
            const oy = e.y - 0.4;
            eProjs.push({
              x: ox, y: oy,
              vx: (fireTgt.x - ox) / flightT,
              vy: (fireTgt.y - oy - 0.5 * 9.5 * flightT * flightT) / flightT,
              dmg: e.dmg, kind: 'firebomb', life: flightT + 0.4
            });
            if (callbacks.onShoot) callbacks.onShoot(false);
          }
          continue;
        }
      }

      // --- D. ŁUCZNIK WROGA I CIĘŻKI KUSZNIK — STRZELAJĄ TYLKO Z CZYSTĄ LINIĄ WZROKU (LOS)! ---
      if (e.kind === 'archer_enemy' || e.kind === 'heavy_crossbow') {
        let bestU = null;
        let bestUD = e.range;
        for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
          const u = session.units[uIdx];
          if (!u || u.hp <= 0) continue;
          const d = Math.hypot(u.x - e.x, u.y - e.y);
          if (d < bestUD && sil.hasLineOfSight(world, e.x, e.y, u.x, u.y)) {
            bestUD = d; bestU = u;
          }
        }
        if (bestU) {
          e.vx = 0;
          if (e.atkCooldown <= 0) {
            e.atkCooldown = e.kind === 'heavy_crossbow' ? 1.75 : 1.45;
            const ox = e.x + 0.4;
            const oy = e.y + 0.1;
            const dx = bestU.x + 0.5 - ox;
            const dy = bestU.y + 0.1 - oy;
            const dist = Math.max(0.3, Math.hypot(dx, dy));
            const spd = e.kind === 'heavy_crossbow' ? 22 : 19;
            eProjs.push({
              x: ox, y: oy,
              vx: (dx / dist) * spd,
              vy: (dy / dist) * spd - 1.05,
              dmg: e.dmg,
              kind: e.kind === 'heavy_crossbow' ? 'heavy_bolt' : 'arrow',
              life: 2.0
            });
            if (callbacks.onShoot) callbacks.onShoot(false);
          }
          continue;
        }
      }

      // --- E. SZAMAN WOJENNY — TRZYMA DYSTANS ZA SOJUSZNIKAMI ---
      if (e.isHealer) {
        let frontAllyX = Infinity;
        for (let k = 0; k < def.enemies.length; k++) {
          const o = def.enemies[k];
          if (o && o !== e && o.hp > 0 && !o.isHealer && o.x < frontAllyX) frontAllyX = o.x;
        }
        if (frontAllyX < Infinity && e.x <= frontAllyX + 4.5 && e.x > world.kingX + 8) {
          e.vx = 0;
          continue;
        }
      }

      // --- F. DOTARCIE DO WAROWNI KRÓLA ---
      if (e.x <= world.kingX + 3.5) {
        e.vx = 0;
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

      // --- G. WALKA WRĘCZ Z ŻOŁNIERZEM LUB BRONIĄCYM SIĘ CYWILEM ---
      let meleeTarget = null;
      for (let uIdx = 0; uIdx < session.units.length; uIdx++) {
        const u = session.units[uIdx];
        if (!u || u.hp <= 0) continue;
        if (Math.hypot(u.x - e.x, u.y - e.y) <= 1.55) { meleeTarget = u; break; }
      }
      if (meleeTarget && !e.isVehicle) {
        e.vx = 0;
        if (e.atkCooldown <= 0) {
          e.atkCooldown = e.kind === 'juggernaut' ? 1.25 : 1.0;
          damageUnit(session, meleeTarget, e.dmg, callbacks);
        }
        continue;
      }

      // --- H. TWARDA DETEKCJA MURU / BRAMY / WIEŻY PRZED WROGIEM ---
      const wallHit = findBlockingStructureInFrontOfEnemy(world, e.x, e.y);
      const climberCanPass = e.kind === 'climber' && e.path && e.path.length > 0 && e.path[0].y < Math.round(e.y);

      if (wallHit && !climberCanPass) {
        e.vx = 0;
        e.path = [];
        def.waveWallStallSec += dt;

        if (e.kind === 'siege_tower' && e.troopsInside > 0) deploySiegeTowerTroops(session, e, callbacks);

        if (e.atkCooldown <= 0) {
          e.atkCooldown = e.isVehicle ? 1.35 : 0.92;
          const rawDmg = Math.max(5, Math.round(e.dmg * e.structMult - (wallHit.def.armor || 0)));
          wallHit.st.hp -= rawDmg;
          if (callbacks.onStructHit) callbacks.onStructHit(wallHit.st, rawDmg, e.isVehicle);
          if (wallHit.st.hp <= 0) {
            sil.unregisterStructure(world, wallHit.st.uid);
            if (callbacks.onStructDestroyed) callbacks.onStructDestroyed(wallHit.st);
          }
        }
        continue;
      }

      // --- I. FORMACJA MARSZU: PIECHOTA TRZYMA SIĘ ZA MASZYNAMI OBLĘŻNICZYMI (A ESKORTA PRZY BUDOWNICZYM)! ---
      let effSpeed = e.speed;

      // Główna piechota nie wyprzedza jadących z przodu Taranów / Wież Oblężniczych (póki daleko od muru)
      if (e.roleTag === 'main' && !e.isVehicle && e.kind !== 'climber' && leadSiegeEngine && e.x > frontWallX + 7) {
        if (e.x < leadSiegeEngine.x - 1.2 && leadSiegeEngine.x - e.x < 16) {
          effSpeed = Math.min(e.speed, leadSiegeEngine.speed * 0.35);
        } else if (e.x < leadSiegeEngine.x + 1.8 && e.x >= leadSiegeEngine.x - 1.2) {
          effSpeed = Math.min(e.speed, leadSiegeEngine.speed * 0.96);
        }
      }

      // Eskorta awangardy chroni Budowniczego przy rzece (nie zostawia go samego z tyłu!)
      if (e.roleTag === 'vanguard' && !e.isBridgeBuilder && activeBuilder && unbridgedSpots.length > 0) {
        if (e.x < activeBuilder.x - 2.8) {
          e.vx = 0;
          continue; // czeka 2-3 pola przed Budowniczym, żeby go osłaniać przed Twoim wojskiem!
        }
      }

      if (e.repathTimer <= 0 || e.pathNavVersion !== world.navVersion || e.path.length === 0) {
        sil.setEntityTarget(e, world, throneTargetX, throneTargetY, 'enemy', {
          repathInterval: 0.9,
          canClimbWalls: e.kind === 'climber'
        });
      }

      if (e.path.length > 0) sil.moveEntityAlongPath(e, world, dt, effSpeed, 'enemy');
      else e.vx = 0;
    }

    // 6. Zwycięstwo w fali + odblokowanie nowych jednostek + adaptacja AI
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
      if (callbacks.onWaveWon) callbacks.onWaveWon(clearedNum, bonusGold, def.aiMemory.lastAdaptationNote, newlyUnlocked);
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
