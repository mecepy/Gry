/* ==========================================================================
   # MODUŁ: gra-kolonia-ai.js
   # ETAP: Etap 3 — Obrona, AI i fizyka (Waga 3 / Wysoka)
   # ZAKRES: Silnik wyznaczania tras 2D (A* z wagami terenu i polem wektorowym
             FlowField ku Tronowi Króla po lewej), wielotorowe zachowania
             wyspecjalizowanych wrogów (niszczyciele murów, drabiniarze
             zostawiający drabiny, podkopywacze drążący pod fundamentami,
             pływacy i saperzy przeprawowi budujący kładki na fosach),
             zachowania własnych jednostek kolonii (postawy bojowe, obrona
             murów, zrzucanie drabin, walka w tunelach, leczenie medyków,
             praca cywilów i wsparcie najemników po fali) oraz Adaptacyjne AI
             uczące się stopniowo w ramach jednej rozgrywki i zerowane przy
             każdej nowej grze.
   # ZALEŻNOŚCI: Opcjonalnie window.KoloniaSwiat, window.KoloniaWrogowie,
                 window.KoloniaJednostki, window.KoloniaObronaKatalog,
                 window.KoloniaObrona, window.KoloniaEkonomia.
   # SEKCJE:
     - [01] Stałe AI, progi stopniowego uczenia i parametry nawigacji 2D
     - [02] Stan AI, pamięć adaptacyjna sesji i pełny reset dla nowej gry
     - [03] Silnik tras A* (wielotorowy) i pomocnicze FlowField ku Królowi
     - [04] Obiekty taktyczne wroga: drabiny na murach i kładki na fosach
     - [05] Pętla AI wrogów (marsz, wspinaczka, podkop, pływanie, oblężenie)
     - [06] Pętla AI własnych jednostek kolonii i najemników (walka + praca)
     - [07] Stopniowe uczenie się Adaptacyjnego AI po falach (pamięć sesji)
     - [08] Raporty diagnostyczne zwiadu oraz serializacja Save/Load (.json)
     - [09] Publiczne API modułu window.KoloniaAI
   ========================================================================== */
(function () {
  'use strict';

  const NAMESPACE = 'KoloniaAI';
  const SCHEMA_VERSION = 1;

  // -------------------------------------------------------------------------
  // [01] STAŁE AI, PROGI STOPNIOWEGO UCZENIA I PARAMETRY NAWIGACJI 2D
  // -------------------------------------------------------------------------
  const PATH_CONFIG = Object.freeze({
    MAX_ASTAR_ITERATIONS: 420,
    REPATH_INTERVAL_SEC: 1.35,
    HEATMAP_DECAY_PER_WAVE: 0.72,
    MAX_TUNNEL_DEPTH: 10,
    LADDER_HP_BASE: 75,
    BRIDGE_HP_BASE: 95
  });

  // Parametry celowo spowolnionego uczenia — wrogowie wyciągają wnioski
  // dopiero po kilku nieudanych falach, a nie natychmiast po pierwszej przeszkodzie.
  const LEARNING_CONFIG = Object.freeze({
    WARMUP_WAVES: 2,          // Pierwsze 2 fale budują dopiero wstępne obserwacje
    EMA_ALPHA: 0.26,          // Stopniowe wygładzanie wag barier
    STRENGTH_GAIN_ON_LOSS: 0.16, // Przyrost siły adaptacji, gdy fala wroga została odparta
    STRENGTH_DECAY_ON_BREACH: 0.06, // Lekkie rozluźnienie, gdy wróg przełamał obronę
    MAX_LEARNING_STRENGTH: 1.0,
    LOG_MAX_ENTRIES: 14
  });

  const BARRIER_KEYS = Object.freeze([
    'high_wall',
    'thick_wall',
    'heavy_gate',
    'water_moat',
    'dry_moat',
    'ranged_towers',
    'dense_infantry',
    'underground_guard',
    'traps_and_mines'
  ]);

  const BARRIER_LABELS_PL = Object.freeze({
    high_wall:         'Wysokie mury (wróg zwiększa liczbę drabiniarzy i podkopywaczy)',
    thick_wall:        'Grube mury (wróg kieruje więcej niszczycieli i taranów)',
    heavy_gate:        'Wzmocnione bramy (wróg przygotowuje saperów prochowych i drabiny)',
    water_moat:        'Fosy wodne (wróg szkoli pływaków i saperów przeprawowych)',
    dry_moat:          'Fosy suche z kolcami (wróg wysyła zwiad i saperów rozbrajających)',
    ranged_towers:     'Silny ostrzał z wież (wróg wysuwa tarczowników i wozy osłonowe)',
    dense_infantry:    'Gęsta piechota na froncie (wróg wspiera natarcie łucznikami i kawalerią)',
    underground_guard: 'Straż w tunelach (wróg wysyła ciężkie krety oblężnicze)',
    traps_and_mines:   'Pola pułapek i min (wróg wzmacnia saperów i omija strefy zgonów)'
  });

  // -------------------------------------------------------------------------
  // [02] STAN AI, PAMIĘĆ ADAPTACYJNA SESJI I PEŁNY RESET DLA NOWEJ GRY
  // -------------------------------------------------------------------------
  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function createEmptyBarrierScores() {
    const scores = {};
    BARRIER_KEYS.forEach((k) => {
      scores[k] = 0;
    });
    return scores;
  }

  function createAiState(options = {}) {
    return {
      schemaVersion: SCHEMA_VERSION,
      sessionId: options.sessionId || `ai_${Date.now().toString(36)}`,

      // Pamięć adaptacyjna — obowiązuje WYŁĄCZNIE w ramach bieżącej rozgrywki
      memory: {
        wavesObserved: 0,
        enemyDefeatStreak: 0,
        learningStrength: 0.0, // 0..1 (rośnie powoli po kolejnych odpartych falach)
        barriers: createEmptyBarrierScores(),
        dangerHeatmap: {},     // klucz kolumny X -> natężenie zgonów wroga (0..100)
        breachColumns: {},     // klucz kolumny X -> udane przełamania wroga
        learningLog: []        // Czytelne komunikaty wywiadu kolonii
      },

      // Taktyczne konstrukcje wroga rozstawiane w trakcie fali
      ladders: new Map(),      // klucz "x,baseY" -> { key, x, baseY, topY, hp, maxHp, ownerUid, reinforced }
      bridges: new Map(),      // klucz "x,y" -> { key, x, y, hp, maxHp }

      // Bufory wewnętrzne nawigacji i liczników
      flowField: null,
      flowDirty: true,
      repathTimerSec: 0,
      visibilityTimerSec: 0,
      unitProjectiles: [],     // Pociski wystrzelone przez jednostki (łucznicy, kusznicy, wrodzy strzelcy)
      deathTelemetryBuffer: [] // Zebrane telemetrie zabitych wrogów z bieżącej fali
    };
  }

  /**
   * Zeruje całą pamięć adaptacyjną AI — wywoływane obowiązkowo przy rozpoczęciu
   * każdej nowej gry, aby wrogowie uczyli się obrony kolonii od zera.
   */
  function resetAiMemory(aiState) {
    if (!aiState) return createAiState();
    aiState.sessionId = `ai_${Date.now().toString(36)}`;
    aiState.memory = {
      wavesObserved: 0,
      enemyDefeatStreak: 0,
      learningStrength: 0.0,
      barriers: createEmptyBarrierScores(),
      dangerHeatmap: {},
      breachColumns: {},
      learningLog: []
    };
    aiState.ladders.clear();
    aiState.bridges.clear();
    aiState.flowField = null;
    aiState.flowDirty = true;
    aiState.unitProjectiles = [];
    aiState.deathTelemetryBuffer = [];
    return aiState;
  }

  function clearWaveTacticalObjects(aiState) {
    if (!aiState) return;
    aiState.ladders.clear();
    aiState.bridges.clear();
    aiState.unitProjectiles = [];
    aiState.flowDirty = true;
  }

  // -------------------------------------------------------------------------
  // [03] SILNIK TRAS A* (WIELOTOROWY) I POMOCNICZE FLOWFIELD KU KRÓLOWI
  // -------------------------------------------------------------------------
  function isWalkableStandingCell(world, aiState, x, y) {
    if (!world || !world.inBounds(x, y)) return false;
    if (world.isSolid(x, y)) return false;
    // Stoi na twardym gruncie, na kładce nad fosą albo wspina się po drabinie
    if (world.isSolid(x, y + 1)) return true;
    if (aiState && aiState.bridges.has(`${x},${y + 1}`)) return true;
    if (hasLadderAt(aiState, x, y) || hasLadderAt(aiState, x, y + 1)) return true;
    const sw = window.KoloniaSwiat;
    if (sw && world.getTile(x, y) === sw.TILES.WATER) return true;
    return false;
  }

  function evaluateTileStepCost(world, aiState, enemyDef, nx, ny) {
    const sw = window.KoloniaSwiat;
    const cat = window.KoloniaObronaKatalog;
    const pw = enemyDef ? enemyDef.pathWeights : null;
    const baseGround = pw ? pw.ground : 1.0;

    if (!world.inBounds(nx, ny)) return Infinity;
    const tileId = world.getTile(nx, ny);
    const colHeat = (aiState && aiState.memory.dangerHeatmap[nx]) || 0;
    const dangerPenalty = pw ? (colHeat * 0.08 * pw.dangerAvoid) : 0;

    // 1. Przeszkoda z postawionej konstrukcji (mur / brama / pułapka / fosa)
    const st = sw ? sw.getStructureAt(world, nx, ny) : null;
    if (st && !st.isUnderConstruction) {
      const bDef = cat ? cat.getBlock(st.defId) : null;
      if (bDef) {
        if (bDef.material === 'gate' && !st.isOpen) {
          return (pw ? pw.gateBreak : 9.0) + dangerPenalty;
        }
        if (bDef.blocksMovement) {
          return (pw ? pw.wallBreak : 14.0) + dangerPenalty;
        }
        if (bDef.isWaterTile) {
          if (aiState && aiState.bridges.has(`${nx},${ny}`)) return baseGround * 1.1;
          return (pw ? pw.waterMoat : 18.0) + dangerPenalty;
        }
        if (bDef.combat && bDef.combat.isTrap) {
          return (pw ? pw.spikeTrap : 12.0) + dangerPenalty;
        }
      }
    }

    // 2. Naturalna woda
    if (sw && tileId === sw.TILES.WATER) {
      if (aiState && aiState.bridges.has(`${nx},${ny}`)) return baseGround * 1.1;
      return (pw ? pw.waterMoat : 18.0) + dangerPenalty;
    }

    // 3. Kafelek ziemny lub skalny (istotne dla podkopywaczy)
    if (sw && world.isSolid(nx, ny)) {
      if (!enemyDef || !enemyDef.capabilities || !enemyDef.capabilities.tunnel) {
        return Infinity;
      }
      if (tileId === sw.TILES.BEDROCK || tileId === sw.TILES.KING_FLOOR) {
        return Infinity;
      }
      if (tileId === sw.TILES.DIRT || tileId === sw.TILES.GRASS) {
        return (pw ? pw.digDirt : 1.4);
      }
      return (pw ? pw.digRock : 3.2);
    }

    // 4. Powietrze — wymaga podłoża, drabiny lub zdolności wspinaczki
    if (hasLadderAt(aiState, nx, ny)) {
      return (pw ? pw.ladderClimb : 2.5) + dangerPenalty * 0.5;
    }

    if (world.isSolid(nx, ny + 1) || (aiState && aiState.bridges.has(`${nx},${ny + 1}`))) {
      return baseGround + dangerPenalty;
    }

    // Drabiniarze mogą wyznaczać trasę pionowo przy pionowej ścianie muru
    if (enemyDef && enemyDef.capabilities && enemyDef.capabilities.ladder) {
      const adjacentWallLeft = world.isSolid(nx - 1, ny);
      if (adjacentWallLeft) {
        return (pw ? pw.ladderClimb : 1.15) * 1.35 + dangerPenalty;
      }
    }

    // Swobodny spadek o 1-2 kafelki (zejście z muru lub skarpy)
    if (world.isSolid(nx, ny + 2) || world.isSolid(nx, ny + 3)) {
      return (pw ? pw.slopeDown : 1.0) * 1.4;
    }

    return Infinity;
  }

  /**
   * Wyznacza wielotorową ścieżkę A* dla konkretnej jednostki wroga od jej
   * bieżącej pozycji w stronę Tronu Króla po lewej stronie mapy.
   */
  function computeEnemyPath(world, aiState, enemyInst, enemyDef) {
    if (!world || !enemyInst) return [];
    const startX = Math.max(1, Math.min(world.width - 2, Math.round(enemyInst.x)));
    const startY = Math.max(1, Math.min(world.height - 2, Math.round(enemyInst.y)));
    const goalX = world.kingZone ? world.kingZone.throneX : 7;
    const goalY = world.kingZone ? world.kingZone.throneY : 25;

    const startKey = `${startX},${startY}`;
    const open = [{ x: startX, y: startY, g: 0, f: Math.abs(goalX - startX) + Math.abs(goalY - startY) }];
    const gScore = new Map([[startKey, 0]]);
    const cameFrom = new Map();
    const closed = new Set();

    const dirs = [
      { dx: -1, dy: 0 },  // Główny marsz w lewo (ku Królowi)
      { dx: -1, dy: -1 }, // Wejście pod górę na zbocze
      { dx: -1, dy: 1 },  // Zejście w dół skarpy / do podkopu
      { dx: 0,  dy: -1 }, // Wspinaczka po drabinie / wykop w górę
      { dx: 0,  dy: 1 },  // Zejście do podkopu / zejście z muru
      { dx: 1,  dy: 0 }   // Obejście przeszkody
    ];

    let bestNode = open[0];
    let bestHeuristic = bestNode.f;
    let iter = 0;

    while (open.length > 0 && iter < PATH_CONFIG.MAX_ASTAR_ITERATIONS) {
      iter += 1;
      // Pobranie węzła o najniższym koszcie f
      let minIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[minIdx].f) minIdx = i;
      }
      const cur = open.splice(minIdx, 1)[0];
      const curKey = `${cur.x},${cur.y}`;
      if (closed.has(curKey)) continue;
      closed.add(curKey);

      const hCur = Math.abs(goalX - cur.x) + Math.abs(goalY - cur.y) * 0.6;
      if (hCur < bestHeuristic) {
        bestHeuristic = hCur;
        bestNode = cur;
      }

      if (cur.x <= goalX + 1 && Math.abs(cur.y - goalY) <= 2) {
        bestNode = cur;
        break;
      }

      for (let d = 0; d < dirs.length; d++) {
        const nx = cur.x + dirs[d].dx;
        const ny = cur.y + dirs[d].dy;
        if (!world.inBounds(nx, ny)) continue;
        // Podkopywacze trzymają limit głębokości, by nie błądzić przy bedrocku
        const surfY = world.surfaceY[nx] || 26;
        if (ny > surfY + PATH_CONFIG.MAX_TUNNEL_DEPTH) continue;

        const nKey = `${nx},${ny}`;
        if (closed.has(nKey)) continue;

        const stepCost = evaluateTileStepCost(world, aiState, enemyDef, nx, ny);
        if (!Number.isFinite(stepCost)) continue;

        const tentG = cur.g + stepCost;
        const prevG = gScore.has(nKey) ? gScore.get(nKey) : Infinity;
        if (tentG < prevG) {
          gScore.set(nKey, tentG);
          cameFrom.set(nKey, cur);
          const h = Math.abs(goalX - nx) + Math.abs(goalY - ny) * 0.55;
          open.push({ x: nx, y: ny, g: tentG, f: tentG + h });
        }
      }
    }

    // Odtworzenie ścieżki od najlepszego osiągniętego punktu
    const path = [];
    let trace = bestNode;
    let guard = 0;
    while (trace && guard < 240) {
      guard += 1;
      path.push({ x: trace.x, y: trace.y });
      trace = cameFrom.get(`${trace.x},${trace.y}`);
    }
    path.reverse();
    if (path.length > 1) path.shift(); // Pomijamy punkt startowy
    return path;
  }

  /**
   * Proste pole kierunkowe (FlowField) po kolumnach X dla szybkiej orientacji
   * w stronę Tronu Króla oraz punktów wyłomu.
   */
  function buildKingFlowField(world, aiState) {
    if (!world) return null;
    const W = world.width;
    const field = new Int8Array(W);
    const throneX = world.kingZone ? world.kingZone.throneX : 7;

    for (let x = 0; x < W; x++) {
      if (x > throneX) field[x] = -1;
      else if (x < throneX) field[x] = 1;
      else field[x] = 0;
    }
    if (aiState) {
      aiState.flowField = field;
      aiState.flowDirty = false;
    }
    return field;
  }

  // -------------------------------------------------------------------------
  // [04] OBIEKTY TAKTYCZNE WROGA: DRABINY NA MURACH I KŁADKI NA FOSACH
  // -------------------------------------------------------------------------
  function hasLadderAt(aiState, x, y) {
    if (!aiState || !aiState.ladders) return false;
    const rx = Math.round(x);
    const ry = Math.round(y);
    let found = false;
    aiState.ladders.forEach((lad) => {
      if (lad.x === rx && ry <= lad.baseY && ry >= lad.topY) {
        found = true;
      }
    });
    return found;
  }

  function measureWallHeightLeft(world, x, baseY, maxCheck = 14) {
    let h = 0;
    while (h < maxCheck && world.isSolid(x - 1, baseY - h)) {
      h += 1;
    }
    return h;
  }

  function deployEnemyLadder(aiState, world, defense, enemyInst, enemyDef) {
    const cap = enemyDef && enemyDef.capabilities && enemyDef.capabilities.ladder;
    if (!cap || enemyInst.ladderChargesLeft <= 0) return { ok: false };

    const gx = Math.round(enemyInst.x);
    const baseY = Math.round(enemyInst.y);
    const wallH = measureWallHeightLeft(world, gx, baseY, cap.maxWallHeight + 2);
    if (wallH <= 0 || wallH > cap.maxWallHeight) return { ok: false, reason: 'wall_too_high_or_none' };

    const key = `${gx},${baseY}`;
    if (!aiState.ladders.has(key)) {
      aiState.ladders.set(key, {
        key,
        x: gx,
        baseY,
        topY: Math.max(1, baseY - wallH),
        hp: PATH_CONFIG.LADDER_HP_BASE * (enemyDef.tier || 1),
        maxHp: PATH_CONFIG.LADDER_HP_BASE * (enemyDef.tier || 1),
        leaveForAllies: cap.leaveForAllies,
        reinforced: enemyDef.tier >= 2
      });
      if (defense && defense.waveTelemetry) {
        defense.waveTelemetry.laddersDeployed += 1;
      }
      const obr = window.KoloniaObrona;
      if (obr && defense) {
        obr.pushFloatingText(defense, gx, baseY - wallH - 1, 'DRABINA!', '#eab308', 1.8);
      }
    }

    enemyInst.ladderChargesLeft = Math.max(0, enemyInst.ladderChargesLeft - 1);
    aiState.flowDirty = true;
    return { ok: true, topY: Math.max(1, baseY - wallH) };
  }

  function damageEnemyLadder(aiState, ladderKey, dmg) {
    if (!aiState || !aiState.ladders.has(ladderKey)) return false;
    const lad = aiState.ladders.get(ladderKey);
    lad.hp -= Math.max(1, Number(dmg) || 0);
    if (lad.hp <= 0) {
      aiState.ladders.delete(ladderKey);
      aiState.flowDirty = true;
      return true;
    }
    return false;
  }

  function deployMoatBridge(aiState, defense, x, y) {
    const gx = Math.round(x);
    const gy = Math.round(y);
    const key = `${gx},${gy}`;
    if (!aiState.bridges.has(key)) {
      aiState.bridges.set(key, {
        key,
        x: gx,
        y: gy,
        hp: PATH_CONFIG.BRIDGE_HP_BASE,
        maxHp: PATH_CONFIG.BRIDGE_HP_BASE
      });
      const obr = window.KoloniaObrona;
      if (obr && defense) {
        obr.pushFloatingText(defense, gx, gy - 2, 'KŁADKA NA FOSIE!', '#38bdf8', 1.8);
      }
      aiState.flowDirty = true;
      return true;
    }
    return false;
  }

  // -------------------------------------------------------------------------
  // [05] PĘTLA AI WROGÓW (MARSZ, WSPINACZKA, PODKOP, PŁYWANIE, OBLĘŻENIE)
  // -------------------------------------------------------------------------
  function findNearestTargetUnit(units, x, y, maxRange) {
    if (!Array.isArray(units)) return null;
    let best = null;
    let bestDist = maxRange;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u || u.state === 'dead' || u.state === 'grabbed') continue;
      const dist = Math.hypot(u.x - x, u.y - y);
      if (dist <= bestDist) {
        bestDist = dist;
        best = u;
      }
    }
    return best;
  }

  function recordEnemyDeathTelemetry(aiState, enemyInst) {
    if (!aiState || !enemyInst || !enemyInst.telemetry) return;
    aiState.deathTelemetryBuffer.push(Object.assign({ defId: enemyInst.defId, archetype: enemyInst.archetype }, enemyInst.telemetry));

    const col = Math.round(enemyInst.x);
    const prev = aiState.memory.dangerHeatmap[col] || 0;
    aiState.memory.dangerHeatmap[col] = Math.min(100, prev + 12);
  }

  function tickEnemiesAI(aiState, world, defense, economy, units, dtSec, callbacks = {}) {
    const dt = Math.max(0, Number(dtSec) || 0);
    if (!aiState || !world || !defense || dt <= 0) return;
    if (defense.phase !== 'active') return;

    const eMod = window.KoloniaWrogowie;
    const sw = window.KoloniaSwiat;
    const obr = window.KoloniaObrona;
    const cat = window.KoloniaObronaKatalog;
    if (!eMod || !sw || !obr) return;

    if (aiState.flowDirty || !aiState.flowField) {
      buildKingFlowField(world, aiState);
    }
    aiState.repathTimerSec += dt;
    const allowGlobalRepath = aiState.repathTimerSec >= PATH_CONFIG.REPATH_INTERVAL_SEC;
    if (allowGlobalRepath) aiState.repathTimerSec = 0;

    const throneX = world.kingZone ? world.kingZone.throneX : 7;
    const throneY = world.kingZone ? world.kingZone.throneY : 25;

    for (let i = defense.enemies.length - 1; i >= 0; i--) {
      const enemy = defense.enemies[i];
      if (!enemy || enemy.state === eMod.ENEMY_STATES.DEAD) continue;

      const def = eMod.getEnemy(enemy.defId);
      if (!def) continue;

      // 1. Statusy (spowolnienie, podpalenie, ogłuszenie)
      const statusRes = eMod.tickEnemyStatuses(enemy, dt);
      if (statusRes.killed) {
        recordEnemyDeathTelemetry(aiState, enemy);
        obr.handleEnemyKilled(defense, economy, statusRes.reward, callbacks);
        continue;
      }
      if (statusRes.stunned) {
        enemy.state = eMod.ENEMY_STATES.STUNNED;
        continue;
      }

      const gx = Math.round(enemy.x);
      const gy = Math.round(enemy.y);

      // 2. Zasięg na Tron Króla po lewej stronie
      if (enemy.x <= throneX + Math.max(1.5, def.stats.range * 0.6) && Math.abs(enemy.y - throneY) <= 3.5) {
        enemy.state = eMod.ENEMY_STATES.ASSAULTING_KING;
        if (enemy.atkCooldownSec <= 0) {
          enemy.atkCooldownSec = 1 / Math.max(0.2, def.stats.atkSpeed);
          obr.applyDamageToThrone(defense, enemy.atkBlock, callbacks);
          aiState.memory.breachColumns[gx] = (aiState.memory.breachColumns[gx] || 0) + 1;
        }
        continue;
      }

      // 3. Walka z obrońcami kolonii (dla strzelców lub przy kontakcie wręcz)
      const targetUnit = findNearestTargetUnit(units, enemy.x, enemy.y, def.stats.range);
      if (targetUnit && (!def.capabilities.prefersBuildings || Math.hypot(targetUnit.x - enemy.x, targetUnit.y - enemy.y) <= 1.6)) {
        enemy.state = eMod.ENEMY_STATES.FIGHTING_UNIT;
        if (enemy.atkCooldownSec <= 0) {
          enemy.atkCooldownSec = 1 / Math.max(0.2, def.stats.atkSpeed);
          if (def.stats.projectileType && def.stats.range > 2.5) {
            aiState.unitProjectiles.push({
              x: enemy.x,
              y: enemy.y - 0.5,
              targetUid: targetUnit.uid,
              team: 'enemy',
              damage: enemy.atkUnit,
              color: def.visual.primary,
              ttl: 1.4
            });
          } else {
            applyEnemyMeleeHitToUnit(targetUnit, enemy.atkUnit);
          }
        }
        continue;
      }

      // 4. Sprawdzanie przeszkód na wprost po lewej stronie (x - 1)
      const frontX = gx - 1;
      const frontStruct = sw.getStructureAt(world, frontX, gy);
      const frontTile = world.getTile(frontX, gy);
      const curTile = world.getTile(gx, gy);

      // 4a. Obsługa fos wodnych i pływaków / saperów przeprawowych
      if (curTile === sw.TILES.WATER || frontTile === sw.TILES.WATER) {
        enemy.telemetry.timeInWaterMoatSec += dt;
        const swimCap = def.capabilities.swim;
        if (swimCap) {
          enemy.state = eMod.ENEMY_STATES.SWIMMING;
          if (swimCap.canBridgeMoat && curTile === sw.TILES.WATER) {
            deployMoatBridge(aiState, defense, gx, gy);
          }
          if (swimCap.canDisarmMoatSpikes && frontStruct) {
            const bDef = cat ? cat.getBlock(frontStruct.defId) : null;
            if (bDef && bDef.combat && bDef.combat.isTrap) {
              obr.applyDamageToStructure(defense, world, frontStruct, enemy.atkBlock * 2.5 * dt, defense.waveNumber);
            }
          }
          const swimMove = def.stats.moveSpeed * swimCap.swimSpeed * statusRes.moveMult * dt;
          enemy.x = Math.max(throneX, enemy.x - swimMove);
          defense.waveTelemetry.moatsCrossed += dt * 0.25;
          continue;
        }
      }

      // 4b. Obsługa drabiniarzy i wspinaczki po rozstawionych drabinach
      if (hasLadderAt(aiState, gx, gy) && def.capabilities.canUseLadders) {
        enemy.state = eMod.ENEMY_STATES.CLIMBING;
        const climbSpd = (def.capabilities.ladder ? def.capabilities.ladder.climbSpeed : 0.9) * statusRes.moveMult;
        enemy.y -= climbSpd * dt * 1.8;
        // Po wyjściu ponad mur zrób krok w lewo na blanki
        if (!world.isSolid(gx - 1, Math.round(enemy.y))) {
          enemy.x -= def.stats.moveSpeed * dt * 1.4;
        }
        continue;
      }

      // 4c. Blokada przez mur/bramę z przodu
      if (frontStruct && !frontStruct.isUnderConstruction) {
        const bDef = cat ? cat.getBlock(frontStruct.defId) : null;
        if (bDef && bDef.blocksMovement && !frontStruct.isOpen) {
          if (bDef.material === 'gate') enemy.telemetry.timeBlockedByGateSec += dt;
          else enemy.telemetry.timeBlockedByWallSec += dt;

          // Drabiniarz próbuje rozstawić drabinę zamiast bić mur
          if (def.capabilities.ladder && enemy.ladderChargesLeft > 0) {
            const wallH = measureWallHeightLeft(world, gx, gy, def.capabilities.ladder.maxWallHeight + 1);
            if (wallH > 0 && wallH <= def.capabilities.ladder.maxWallHeight) {
              enemy.state = eMod.ENEMY_STATES.PLACING_LADDER;
              enemy.ladderDeployProgress += dt;
              if (enemy.ladderDeployProgress >= def.capabilities.ladder.deployTimeSec) {
                enemy.ladderDeployProgress = 0;
                deployEnemyLadder(aiState, world, defense, enemy, def);
              }
              continue;
            }
          }

          // Podkopywacz wkopuje się w dół przed murem, zamiast walić w zbrojoną ścianę
          if (def.capabilities.tunnel && gy < (world.surfaceY[gx] || 26) + def.capabilities.tunnel.preferredDepth) {
            enemy.state = eMod.ENEMY_STATES.DIGGING;
            const digDmg = 45 * def.capabilities.tunnel.digSpeedDirt * dt;
            const digRes = sw.damageTile(world, gx, gy + 1, digDmg, 2);
            enemy.telemetry.timeInTunnelSec += dt;
            if (digRes.broken) {
              enemy.y += 1;
              defense.waveTelemetry.tunnelsDug += 1;
            }
            continue;
          }

          // Niszczyciele, tarany i zablokowana piechota biją konstrukcję
          enemy.state = eMod.ENEMY_STATES.SIEGING_BLOCK;
          if (enemy.atkCooldownSec <= 0) {
            enemy.atkCooldownSec = 1 / Math.max(0.2, def.stats.atkSpeed);
            const blockDmg = eMod.computeBlockDamage(enemy, bDef.material, bDef.material);
            const hitRes = obr.applyDamageToStructure(defense, world, frontStruct, blockDmg, defense.waveNumber);
            if (hitRes.destroyed) {
              enemy.telemetry.blocksDestroyed += 1;
              aiState.flowDirty = true;
            }
            // Saper prochowy eksploduje po pierwszym uderzeniu w mur/bramę
            if (def.id === 'powder_sapper') {
              obr.pushFloatingText(defense, frontX, gy - 1, 'DETONACJA!', '#f97316', 1.8);
              enemy.hp = 0;
              enemy.state = eMod.ENEMY_STATES.DEAD;
              recordEnemyDeathTelemetry(aiState, enemy);
            }
          }
          continue;
        }
      }

      // 4d. Aktywny podkop poziomy / wyjście na powierzchnię podkopywaczy
      if (def.capabilities.tunnel && gy > (world.surfaceY[gx] || 26) + 1) {
        enemy.state = eMod.ENEMY_STATES.DIGGING;
        enemy.telemetry.timeInTunnelSec += dt;
        const surfAhead = world.surfaceY[Math.max(0, gx - 2)] || 26;
        const hasWallAbove = Boolean(sw.getStructureAt(world, gx, surfAhead - 1));

        // Jeśli minęliśmy mur i jesteśmy bliżej Króla — kop w górę na dziedziniec
        if (!hasWallAbove && gx < world.enemySpawnZone.startX - 18) {
          const digUp = sw.damageTile(world, gx, gy - 1, 52 * def.capabilities.tunnel.digSpeedDirt * dt, 2);
          if (digUp.broken || !world.isSolid(gx, gy - 1)) {
            enemy.y -= 0.9 * dt * def.stats.moveSpeed;
          }
          continue;
        }

        // Kopanie w lewo pod fundamentami
        if (world.isSolid(frontX, gy)) {
          const isRock = frontTile === sw.TILES.STONE || frontTile === sw.TILES.DEEP_SLATE;
          const spd = isRock ? def.capabilities.tunnel.digSpeedRock : def.capabilities.tunnel.digSpeedDirt;
          const digLeft = sw.damageTile(world, frontX, gy, 55 * spd * dt, 2);
          if (digLeft.broken) {
            defense.waveTelemetry.tunnelsDug += 1;
          }
          continue;
        }
      }

      // 5. Marsz po wyznaczonej ścieżce A* lub domyślny kierunek z FlowField
      if ((!enemy.currentPath || enemy.currentPath.length === 0) && allowGlobalRepath) {
        enemy.currentPath = computeEnemyPath(world, aiState, enemy, def);
        enemy.pathIndex = 0;
      }

      enemy.state = eMod.ENEMY_STATES.MARCHING;
      const moveStep = def.stats.moveSpeed * 2.1 * statusRes.moveMult * dt;

      if (enemy.currentPath && enemy.pathIndex < enemy.currentPath.length) {
        const wp = enemy.currentPath[enemy.pathIndex];
        const dx = wp.x - enemy.x;
        const dy = wp.y - enemy.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= moveStep + 0.12) {
          enemy.x = wp.x;
          enemy.y = wp.y;
          enemy.pathIndex += 1;
        } else {
          enemy.x += (dx / dist) * moveStep;
          enemy.y += (dy / dist) * moveStep;
        }
      } else {
        // Fallback po rzeźbie powierzchni w stronę Króla (z prawej w lewo)
        const dirX = (aiState.flowField && aiState.flowField[gx]) || -1;
        const nextX = Math.max(throneX, enemy.x + dirX * moveStep);
        const surfY = world.surfaceY[Math.max(0, Math.min(world.width - 1, Math.round(nextX)))] || gy;
        if (!world.isSolid(Math.round(nextX), surfY - 1)) {
          enemy.x = nextX;
          enemy.y += ((surfY - 1) - enemy.y) * Math.min(1, dt * 8);
        }
      }

      // Grawitacja, jeśli pod nogami nie ma podłoża, drabiny ani wody
      if (
        enemy.state === eMod.ENEMY_STATES.MARCHING
        && !world.isSolid(Math.round(enemy.x), Math.round(enemy.y) + 1)
        && !hasLadderAt(aiState, enemy.x, enemy.y)
        && world.getTile(Math.round(enemy.x), Math.round(enemy.y)) !== sw.TILES.WATER
        && !aiState.bridges.has(`${Math.round(enemy.x)},${Math.round(enemy.y) + 1}`)
      ) {
        enemy.y = Math.min(world.height - 3, enemy.y + 7.5 * dt);
      }

      if (def.hooks && def.hooks.onTick) {
        def.hooks.onTick(enemy, dt, world);
      }
    }
  }

  function applyEnemyMeleeHitToUnit(unit, rawDmg) {
    const uMod = window.KoloniaJednostki;
    const eff = uMod ? uMod.computeEffectiveStats(unit) : { armor: 4 };
    const armor = eff ? eff.armor : 4;
    const dmg = Math.max(1, Math.round(rawDmg * (1 - armor / (armor + 65))));
    unit.hp = Math.max(0, unit.hp - dmg);
    if (unit.hp <= 0) {
      unit.state = 'dead';
    }
    return dmg;
  }

  // -------------------------------------------------------------------------
  // [06] PĘTLA AI WŁASNYCH JEDNOSTEK KOLONII I NAJEMNIKÓW (WALKA + PRACA)
  // -------------------------------------------------------------------------
  function findPriorityEnemyForUnit(enemies, unit, def, maxRange) {
    if (!Array.isArray(enemies) || !enemies.length) return null;
    const prios = (def && def.behavior && def.behavior.targetPriorities) || ['nearest'];
    let best = null;
    let bestScore = -Infinity;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || e.state === 'dead') continue;
      const dist = Math.hypot(e.x - unit.x, e.y - unit.y);
      if (dist > maxRange) continue;

      let score = 100 - dist * 5;
      const pIdx = prios.indexOf(e.archetype);
      if (pIdx >= 0) {
        score += (prios.length - pIdx) * 28;
      }
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  function tickUnitsAI(aiState, world, defense, economy, units, dtSec, callbacks = {}) {
    const dt = Math.max(0, Number(dtSec) || 0);
    if (!aiState || !world || !Array.isArray(units) || dt <= 0) return;

    const uMod = window.KoloniaJednostki;
    const eMod = window.KoloniaWrogowie;
    const obr = window.KoloniaObrona;
    const sw = window.KoloniaSwiat;
    if (!uMod) return;

    const isWaveActive = Boolean(defense && defense.phase === 'active');
    const waterEnabled = world.config ? world.config.waterEnabled !== false : true;
    const aliveEnemies = (defense && Array.isArray(defense.enemies))
      ? defense.enemies.filter((e) => e && e.state !== 'dead')
      : [];

    // Wyliczenie aur pobliskich jednostek (kowal, piekarz, chorąży DLC)
    const auraSources = [];
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u || u.state === 'dead') continue;
      const d = uMod.getUnit(u.defId);
      if (d && d.stats.auraRadius > 0) {
        auraSources.push({ x: u.x, y: u.y, radius: d.stats.auraRadius, bonus: d.stats.auraBonus, role: d.role, heal: d.stats.healPerSec });
      }
    }

    for (let i = units.length - 1; i >= 0; i--) {
      const u = units[i];
      if (!u || u.state === uMod.UNIT_STATES.DEAD) continue;

      // Jednostki trzymane lub rzucane przez fizykę People Playground są chwilowo pod jej kontrolą
      if (
        u.state === uMod.UNIT_STATES.GRABBED
        || u.state === uMod.UNIT_STATES.AIRBORNE
        || u.state === uMod.UNIT_STATES.SETTLING
      ) {
        continue;
      }

      const def = uMod.getUnit(u.defId);
      if (!def) continue;

      // 1. Potrzeby (żywność, łóżko, morale) oraz czas kontraktu najemnika
      const needRes = uMod.tickUnitNeedsAndContract(u, dt, {
        stock: economy ? economy.stock : null,
        waterEnabled,
        isWaveActive
      });
      if (needRes.expired) {
        if (obr && defense) {
          obr.pushFloatingText(defense, u.x, u.y - 2, `Koniec kontraktu: ${u.displayName}`, '#fb7185', 2.4);
        }
        units.splice(i, 1);
        continue;
      }

      // 2. Zbieranie aur i leczenie od Medyków
      let auraArmor = 0;
      let auraWork = 0;
      let auraAtk = 0;
      for (let a = 0; a < auraSources.length; a++) {
        const src = auraSources[a];
        if (Math.hypot(src.x - u.x, src.y - u.y) <= src.radius) {
          if (src.role === 'blacksmith') auraArmor = Math.max(auraArmor, src.bonus);
          else if (src.role === 'baker') auraWork = Math.max(auraWork, src.bonus);
          else if (src.role === 'defender') auraAtk = Math.max(auraAtk, src.bonus);
          if (src.heal > 0 && u.hp < u.maxHp) {
            u.hp = Math.min(u.maxHp, u.hp + src.heal * dt);
          }
        }
      }

      const surfYAtUnit = world.surfaceY[Math.max(0, Math.min(world.width - 1, Math.round(u.x)))] || 26;
      const elevationBonus = Math.max(0, (surfYAtUnit - 1) - u.y);
      const eff = uMod.computeEffectiveStats(u, {
        waterEnabled,
        isWaveActive,
        elevationBonus,
        auraArmorBonus: auraArmor,
        auraWorkBonus: auraWork,
        auraAtkBonus: auraAtk
      });

      u._atkCd = Math.max(0, (u._atkCd || 0) - dt);

      // 3. Zachowanie podczas AKTYWNEJ FALI
      if (isWaveActive) {
        const isCombatant = def.category === 'military'
          || def.category === 'mercenary'
          || def.category === 'dlc_variant'
          || u.role === 'defender'
          || u.role === 'engineer';

        // Cywile uciekają w stronę bezpiecznej strefy Tronu Króla po lewej
        if (!isCombatant) {
          const safeX = (world.kingZone ? world.kingZone.throneX : 7) + 3;
          if (Math.abs(u.x - safeX) > 2.5) {
            u.state = uMod.UNIT_STATES.RETREATING;
            u.facing = u.x > safeX ? -1 : 1;
            u.x += Math.sign(safeX - u.x) * eff.moveSpeed * 2.2 * dt;
            const sy = world.surfaceY[Math.max(0, Math.min(world.width - 1, Math.round(u.x)))] || u.y;
            u.y += ((sy - 1) - u.y) * Math.min(1, dt * 8);
          } else {
            u.state = uMod.UNIT_STATES.IDLE;
          }
          continue;
        }

        // Obrońcy na murach mogą strącać drabiny wroga w bezpośrednim zasięgu
        if (aiState.ladders.size > 0 && eff.range <= 2.5) {
          let knocked = false;
          aiState.ladders.forEach((lad, lKey) => {
            if (knocked) return;
            if (Math.abs(lad.x - u.x) <= 2.0 && Math.abs(lad.topY - u.y) <= 2.0) {
              if (u._atkCd <= 0) {
                u._atkCd = 1 / Math.max(0.25, eff.atkSpeed);
                if (damageEnemyLadder(aiState, lKey, eff.atk * 1.4) && obr && defense) {
                  obr.pushFloatingText(defense, lad.x, lad.topY - 1, 'Drabina strącona!', '#60a5fa', 1.6);
                }
              }
              knocked = true;
            }
          });
          if (knocked) continue;
        }

        // Atak na wroga w zasięgu
        const target = findPriorityEnemyForUnit(aliveEnemies, u, def, eff.range);
        if (target && eMod) {
          u.state = uMod.UNIT_STATES.FIGHTING;
          u.facing = target.x >= u.x ? 1 : -1;
          if (u._atkCd <= 0) {
            u._atkCd = 1 / Math.max(0.25, eff.atkSpeed);
            if (def.stats.projectileType && eff.range > 2.5) {
              aiState.unitProjectiles.push({
                x: u.x,
                y: u.y - 0.6,
                targetUid: target.uid,
                shooterUid: u.uid,
                team: 'player',
                damage: eff.atk,
                sourceType: def.stats.projectileType === 'heavy_bolt' || def.stats.projectileType === 'piercing_bolt' ? 'heavy_bolt' : 'arrow',
                armorPierce: def.stats.projectileType === 'piercing_bolt' ? 0.55 : (def.stats.projectileType === 'heavy_bolt' ? 0.35 : 0.05),
                splashRadius: def.stats.splashRadius || 0,
                color: def.visual.accent,
                ttl: 1.4
              });
            } else {
              const res = eMod.applyDamageToEnemy(target, eff.atk, { sourceType: 'melee', armorPierce: 0.15 });
              u.lifetime.damageDealt += res.damageDealt || 0;
              if (defense && defense.waveTelemetry) defense.waveTelemetry.meleeDamage += res.damageDealt || 0;
              if (res.killed) {
                u.lifetime.kills += 1;
                uMod.grantUnitXp(u, res.reward ? res.reward.xp : 12, { waterEnabled, isWaveActive });
                recordEnemyDeathTelemetry(aiState, target);
                if (obr) obr.handleEnemyKilled(defense, economy, res.reward, callbacks);
              }
            }
          }
          continue;
        }

        // Pozycjonowanie bojowe wg postawy (HOLD_WALL / SALLY_OUT / ESCORT_KING / GUARD_TUNNEL)
        let desiredX = (world.kingZone ? world.kingZone.endX : 13) + 12;
        if (u.posture === uMod.POSTURES.ESCORT_KING) {
          desiredX = (world.kingZone ? world.kingZone.throneX : 7) + 4;
        } else if (u.posture === uMod.POSTURES.SALLY_OUT && aliveEnemies.length > 0) {
          desiredX = aliveEnemies[0].x - 1.2;
        } else if (u.posture === uMod.POSTURES.GUARD_TUNNEL) {
          const tunneler = aliveEnemies.find((e) => e.archetype === 'tunneler');
          if (tunneler) desiredX = tunneler.x - 1;
        }

        if (Math.abs(desiredX - u.x) > 1.2) {
          u.state = uMod.UNIT_STATES.MOVING;
          u.facing = desiredX >= u.x ? 1 : -1;
          u.x += Math.sign(desiredX - u.x) * eff.moveSpeed * 2.1 * dt;
          const sy = world.surfaceY[Math.max(0, Math.min(world.width - 1, Math.round(u.x)))] || u.y;
          if (!world.isSolid(Math.round(u.x), Math.round(u.y))) {
            u.y += ((sy - 1) - u.y) * Math.min(1, dt * 6);
          }
        } else {
          u.state = uMod.UNIT_STATES.IDLE;
        }
        continue;
      }

      // 4. Zachowanie POZA FALĄ — praca cywilna, budowa, kopanie i wsparcie najemników
      let workTargetX = null;
      let workTargetY = null;

      if (u.workplaceId && world.structures && world.structures.has(u.workplaceId)) {
        const wp = world.structures.get(u.workplaceId);
        workTargetX = wp.gridX;
        workTargetY = wp.gridY;
      } else if ((u.role === 'builder' || u.role === 'engineer') && economy && economy.queues.build.length > 0) {
        const bTask = economy.queues.build[0];
        workTargetX = bTask.gridX;
        workTargetY = bTask.gridY;
      } else if (u.role === 'miner' && world.digOrders && world.digOrders.size > 0) {
        const dig = world.digOrders.values().next().value;
        if (dig) {
          workTargetX = dig.x;
          workTargetY = dig.y;
        }
      } else if (def.contract && def.contract.postWaveRoles.length > 0) {
        // Najemnik po fali pomaga przy aktywnych budowach lub kopaniu zgodnie ze swoją specjalizacją
        if (def.contract.postWaveRoles.indexOf('builder') >= 0 && economy && economy.queues.build.length > 0) {
          workTargetX = economy.queues.build[0].gridX;
          workTargetY = economy.queues.build[0].gridY;
        } else if (def.contract.postWaveRoles.indexOf('miner') >= 0 && world.digOrders && world.digOrders.size > 0) {
          const dig = world.digOrders.values().next().value;
          if (dig) {
            workTargetX = dig.x;
            workTargetY = dig.y;
          }
        }
      }

      if (workTargetX !== null) {
        const dx = workTargetX - u.x;
        const dy = workTargetY - u.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 1.4) {
          u.state = uMod.UNIT_STATES.MOVING;
          u.facing = dx >= 0 ? 1 : -1;
          const step = eff.moveSpeed * 2.0 * dt;
          u.x += (dx / dist) * step;
          u.y += (dy / dist) * step;
        } else {
          u.state = uMod.UNIT_STATES.WORKING;
          uMod.grantUnitXp(u, dt * 1.4, { waterEnabled, isWaveActive });
        }
      } else {
        u.state = uMod.UNIT_STATES.IDLE;
        const sy = world.surfaceY[Math.max(0, Math.min(world.width - 1, Math.round(u.x)))] || u.y;
        if (u.y < sy - 1) u.y = Math.min(sy - 1, u.y + 6 * dt);
      }
    }

    // Aktualizacja pocisków wystrzelonych przez jednostki (obie strony)
    tickUnitProjectiles(aiState, defense, economy, units, dt, callbacks);

    // Okresowe odświeżanie mgły podziemnej wokół górników i pochodni
    aiState.visibilityTimerSec += dt;
    if (aiState.visibilityTimerSec >= 0.45 && sw && typeof sw.refreshVisibility === 'function') {
      aiState.visibilityTimerSec = 0;
      sw.refreshVisibility(world, units);
    }
  }

  function tickUnitProjectiles(aiState, defense, economy, units, dt, callbacks) {
    const eMod = window.KoloniaWrogowie;
    const uMod = window.KoloniaJednostki;
    const obr = window.KoloniaObrona;

    for (let i = aiState.unitProjectiles.length - 1; i >= 0; i--) {
      const p = aiState.unitProjectiles[i];
      p.ttl -= dt;
      if (p.ttl <= 0) {
        aiState.unitProjectiles.splice(i, 1);
        continue;
      }

      const target = p.team === 'player'
        ? (defense && defense.enemies.find((e) => e.uid === p.targetUid && e.state !== 'dead'))
        : (Array.isArray(units) && units.find((u) => u.uid === p.targetUid && u.state !== 'dead'));

      if (!target) {
        aiState.unitProjectiles.splice(i, 1);
        continue;
      }

      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const step = 24 * dt;

      if (dist <= step + 0.5) {
        if (p.team === 'player' && eMod) {
          const res = eMod.applyDamageToEnemy(target, p.damage, {
            sourceType: p.sourceType || 'arrow',
            armorPierce: p.armorPierce || 0
          });
          if (defense && defense.waveTelemetry) defense.waveTelemetry.arrowsDamage += res.damageDealt || 0;
          if (res.killed) {
            const shooter = Array.isArray(units) ? units.find((u) => u.uid === p.shooterUid) : null;
            if (shooter && uMod) {
              shooter.lifetime.kills += 1;
              uMod.grantUnitXp(shooter, res.reward ? res.reward.xp : 14);
            }
            recordEnemyDeathTelemetry(aiState, target);
            if (obr) obr.handleEnemyKilled(defense, economy, res.reward, callbacks);
          }
        } else if (p.team === 'enemy') {
          applyEnemyMeleeHitToUnit(target, p.damage);
        }
        aiState.unitProjectiles.splice(i, 1);
      } else {
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
      }
    }
  }

  // -------------------------------------------------------------------------
  // [07] STOPNIOWE UCZENIE SIĘ ADAPTACYJNEGO AI PO FALACH (PAMIĘĆ SESJI)
  // -------------------------------------------------------------------------
  /**
   * Analizuje przyczyny porażki lub spowolnienia wrogów po zakończonej fali
   * i POWOLI aktualizuje pamięć sesyjną AI.
   * Dzięki progowi rozgrzewki (WARMUP_WAVES) i wygładzaniu EMA wrogowie
   * nie kontrują obrony od razu — uczą się stopniowo w ramach bieżącej gry.
   */
  function recordWaveOutcomeAndLearn(aiState, world, waveTelemetry = {}, playerWonWave = true) {
    if (!aiState) return null;
    const sw = window.KoloniaSwiat;
    const mem = aiState.memory;

    mem.wavesObserved += 1;
    if (playerWonWave) {
      mem.enemyDefeatStreak += 1;
    } else {
      mem.enemyDefeatStreak = 0;
    }

    // 1. Stopniowe zwiększanie siły adaptacji (dopiero po rozgrzewce i kilku nieudanych falach)
    if (mem.wavesObserved > LEARNING_CONFIG.WARMUP_WAVES) {
      if (playerWonWave) {
        const gain = LEARNING_CONFIG.STRENGTH_GAIN_ON_LOSS * (mem.enemyDefeatStreak >= 2 ? 1.15 : 0.7);
        mem.learningStrength = clampNum(
          mem.learningStrength + gain,
          0,
          LEARNING_CONFIG.MAX_LEARNING_STRENGTH,
          0
        );
      } else {
        mem.learningStrength = clampNum(
          mem.learningStrength - LEARNING_CONFIG.STRENGTH_DECAY_ON_BREACH,
          0,
          LEARNING_CONFIG.MAX_LEARNING_STRENGTH,
          0
        );
      }
    } else {
      // W pierwszych 2 falach wróg zbiera dopiero dane wywiadowcze
      mem.learningStrength = Math.min(0.12, mem.wavesObserved * 0.05);
    }

    // 2. Zbieranie sygnałów o przeszkodach ze struktury kolonii i telemetrii zgonów
    const defProf = (sw && world && typeof sw.analyzeDefenseProfile === 'function')
      ? sw.analyzeDefenseProfile(world)
      : { maxWallHeight: 0, totalWalls: 0, heavyGates: 0, waterMoatTiles: 0, dryMoatTiles: 0, rangedTowers: 0, trapsCount: 0 };

    const deaths = aiState.deathTelemetryBuffer;
    const deathCount = Math.max(1, deaths.length);
    let sumWallBlock = 0;
    let sumGateBlock = 0;
    let sumWaterTime = 0;
    let sumTunnelTime = 0;
    let arrowKills = 0;
    let meleeKills = 0;
    let trapKills = 0;
    let tunnelDeaths = 0;

    deaths.forEach((d) => {
      sumWallBlock += d.timeBlockedByWallSec || 0;
      sumGateBlock += d.timeBlockedByGateSec || 0;
      sumWaterTime += d.timeInWaterMoatSec || 0;
      sumTunnelTime += d.timeInTunnelSec || 0;
      if (d.causeOfDeath === 'arrow' || d.causeOfDeath === 'heavy_bolt') arrowKills += 1;
      else if (d.causeOfDeath === 'trap') trapKills += 1;
      else meleeKills += 1;
      if (d.archetype === 'tunneler') tunnelDeaths += 1;
    });

    const observations = {
      high_wall:         clampNum((defProf.maxWallHeight >= 4 ? 0.5 : 0) + (sumWallBlock / (deathCount * 8)), 0, 1, 0),
      thick_wall:        clampNum((defProf.totalWalls / 28) * 0.55 + (sumWallBlock / (deathCount * 10)), 0, 1, 0),
      heavy_gate:        clampNum((defProf.heavyGates > 0 ? 0.45 : 0) + (sumGateBlock / (deathCount * 6)), 0, 1, 0),
      water_moat:        clampNum((defProf.waterMoatTiles > 0 ? 0.45 : 0) + (sumWaterTime / (deathCount * 4)), 0, 1, 0),
      dry_moat:          clampNum(defProf.dryMoatTiles / 6, 0, 1, 0),
      ranged_towers:     clampNum((arrowKills / deathCount) * 0.8 + Math.min(0.4, defProf.rangedTowers * 0.14), 0, 1, 0),
      dense_infantry:    clampNum((meleeKills / deathCount) * 0.85, 0, 1, 0),
      underground_guard: clampNum((tunnelDeaths >= 2 ? 0.55 : 0) + (sumTunnelTime > 6 ? 0.35 : 0), 0, 1, 0),
      traps_and_mines:   clampNum((trapKills / deathCount) * 0.9 + Math.min(0.35, defProf.trapsCount * 0.08), 0, 1, 0)
    };

    // 3. Stopniowe wygładzanie wykładnicze EMA
    const alpha = LEARNING_CONFIG.EMA_ALPHA;
    let strongestBarrier = null;
    let strongestVal = 0;

    BARRIER_KEYS.forEach((key) => {
      const prev = mem.barriers[key] || 0;
      const next = prev * (1 - alpha) + observations[key] * alpha;
      mem.barriers[key] = Math.round(next * 1000) / 1000;
      if (mem.barriers[key] > strongestVal) {
        strongestVal = mem.barriers[key];
        strongestBarrier = key;
      }
    });

    // 4. Delikatne zanikanie starej mapy zagrożeń
    Object.keys(mem.dangerHeatmap).forEach((col) => {
      const decayed = mem.dangerHeatmap[col] * PATH_CONFIG.HEATMAP_DECAY_PER_WAVE;
      if (decayed < 2) delete mem.dangerHeatmap[col];
      else mem.dangerHeatmap[col] = Math.round(decayed * 10) / 10;
    });

    // 5. Zapis czytelnego wpisu zwiadu, gdy adaptacja osiągnie zauważalny poziom
    if (strongestBarrier && strongestVal >= 0.32 && mem.learningStrength >= 0.2) {
      mem.learningLog.unshift({
        wave: waveTelemetry.waveNumber || mem.wavesObserved,
        barrier: strongestBarrier,
        strengthPct: Math.round(mem.learningStrength * 100),
        note: BARRIER_LABELS_PL[strongestBarrier] || strongestBarrier
      });
      if (mem.learningLog.length > LEARNING_CONFIG.LOG_MAX_ENTRIES) {
        mem.learningLog.length = LEARNING_CONFIG.LOG_MAX_ENTRIES;
      }
    }

    aiState.deathTelemetryBuffer = [];
    clearWaveTacticalObjects(aiState);

    return getAiKnowledgeSnapshot(aiState);
  }

  // -------------------------------------------------------------------------
  // [08] RAPORTY DIAGNOSTYCZNE ZWIADU ORAZ SERIALIZACJA SAVE/LOAD (.JSON)
  // -------------------------------------------------------------------------
  function getAiKnowledgeSnapshot(aiState) {
    if (!aiState || !aiState.memory) {
      return {
        wavesObserved: 0,
        learningStrength: 0,
        learningPct: 0,
        barriers: createEmptyBarrierScores(),
        topAdaptations: [],
        learningLog: []
      };
    }
    const mem = aiState.memory;
    const topAdaptations = BARRIER_KEYS
      .map((k) => ({ key: k, score: mem.barriers[k] || 0, label: BARRIER_LABELS_PL[k] }))
      .filter((item) => item.score >= 0.22)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    return {
      wavesObserved: mem.wavesObserved,
      enemyDefeatStreak: mem.enemyDefeatStreak,
      learningStrength: mem.learningStrength,
      learningPct: Math.round(mem.learningStrength * 100),
      barriers: Object.assign({}, mem.barriers),
      topAdaptations,
      learningLog: mem.learningLog.slice()
    };
  }

  function serializeAiState(aiState) {
    if (!aiState) return null;
    const laddersArr = [];
    aiState.ladders.forEach((lad) => laddersArr.push(Object.assign({}, lad)));
    const bridgesArr = [];
    aiState.bridges.forEach((br) => bridgesArr.push(Object.assign({}, br)));

    return {
      v: SCHEMA_VERSION,
      sessionId: aiState.sessionId,
      memory: {
        wavesObserved: aiState.memory.wavesObserved,
        enemyDefeatStreak: aiState.memory.enemyDefeatStreak,
        learningStrength: aiState.memory.learningStrength,
        barriers: Object.assign({}, aiState.memory.barriers),
        dangerHeatmap: Object.assign({}, aiState.memory.dangerHeatmap),
        breachColumns: Object.assign({}, aiState.memory.breachColumns),
        learningLog: aiState.memory.learningLog.slice()
      },
      ladders: laddersArr,
      bridges: bridgesArr
    };
  }

  function deserializeAiState(raw) {
    const state = createAiState();
    if (!raw || typeof raw !== 'object') return state;

    if (raw.sessionId) state.sessionId = String(raw.sessionId);
    if (raw.memory && typeof raw.memory === 'object') {
      state.memory.wavesObserved = Math.max(0, Number(raw.memory.wavesObserved) || 0);
      state.memory.enemyDefeatStreak = Math.max(0, Number(raw.memory.enemyDefeatStreak) || 0);
      state.memory.learningStrength = clampNum(raw.memory.learningStrength, 0, 1, 0);
      if (raw.memory.barriers && typeof raw.memory.barriers === 'object') {
        BARRIER_KEYS.forEach((k) => {
          state.memory.barriers[k] = clampNum(raw.memory.barriers[k], 0, 1, 0);
        });
      }
      if (raw.memory.dangerHeatmap && typeof raw.memory.dangerHeatmap === 'object') {
        state.memory.dangerHeatmap = Object.assign({}, raw.memory.dangerHeatmap);
      }
      if (raw.memory.breachColumns && typeof raw.memory.breachColumns === 'object') {
        state.memory.breachColumns = Object.assign({}, raw.memory.breachColumns);
      }
      if (Array.isArray(raw.memory.learningLog)) {
        state.memory.learningLog = raw.memory.learningLog.slice(0, LEARNING_CONFIG.LOG_MAX_ENTRIES);
      }
    }

    if (Array.isArray(raw.ladders)) {
      raw.ladders.forEach((lad) => {
        if (lad && lad.key) state.ladders.set(lad.key, Object.assign({}, lad));
      });
    }
    if (Array.isArray(raw.bridges)) {
      raw.bridges.forEach((br) => {
        if (br && br.key) state.bridges.set(br.key, Object.assign({}, br));
      });
    }

    state.flowDirty = true;
    return state;
  }

  // -------------------------------------------------------------------------
  // [09] PUBLICZNE API MODUŁU window.KoloniaAI
  // -------------------------------------------------------------------------
  window[NAMESPACE] = Object.freeze({
    SCHEMA_VERSION,
    PATH_CONFIG,
    LEARNING_CONFIG,
    BARRIER_KEYS,
    BARRIER_LABELS_PL,
    createAiState,
    resetAiMemory,
    clearWaveTacticalObjects,
    computeEnemyPath,
    buildKingFlowField,
    hasLadderAt,
    deployEnemyLadder,
    damageEnemyLadder,
    deployMoatBridge,
    recordEnemyDeathTelemetry,
    tickEnemiesAI,
    tickUnitsAI,
    recordWaveOutcomeAndLearn,
    getAiKnowledgeSnapshot,
    serializeAiState,
    deserializeAiState
  });
})();
