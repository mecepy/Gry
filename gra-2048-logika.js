/* ==========================================================================
   MECEPY GRY — 2048 Edycja Fuzji: Silnik Logiki, Geometrii, AI i 10 Gadżetów
   Plik: gra-2048-logika.js (Etap 2/4)
   Obsługa 6 trybów: Akademia 2048, Klasyczny (3x3-6x6), Fibonacci,
   2048 Hex (6 osi), Sześcian 3x3x3 (3 warstwy), MECEPY FUZJA (10 gadżetów).
   Zero emoji · Eksport globalny: window.Fusion2048Logic
   ========================================================================== */
(function () {
  'use strict';

  function core() { return window.Fusion2048Core; }

  const DIR_LABELS = Object.freeze({
    left:      'Lewo',
    right:     'Prawo',
    up:        'Góra',
    down:      'Dół',
    upLeft:    'Góra-Lewo',
    upRight:   'Góra-Prawo',
    downLeft:  'Dół-Lewo',
    downRight: 'Dół-Prawo',
    layerUp:   'Warstwa w górę',
    layerDown: 'Warstwa w głąb'
  });

  const HEX_DIRS = Object.freeze(['upLeft', 'upRight', 'left', 'right', 'downLeft', 'downRight']);
  const RECT_DIRS = Object.freeze(['left', 'right', 'up', 'down']);
  const CUBE_DIRS = Object.freeze(['left', 'right', 'up', 'down', 'layerUp', 'layerDown']);

  // =========================================================================
  // 1. REGUŁY ŁĄCZENIA (POTĘGI 2, FIBONACCI, WILD, BARIERY)
  // =========================================================================
  function isBarrier(tile) {
    return Boolean(tile && (tile.special === 'rubble' || tile.special === 'ice'));
  }

  function nextFiboValue(val) {
    const list = core().FIBO_LIST;
    const idx = list.indexOf(val);
    if (idx >= 0 && idx + 1 < list.length) return list[idx + 1];
    return Math.round(val * 1.6180339);
  }

  function canMergeTiles(a, b, isFibonacci) {
    if (!a || !b) return false;
    if (isBarrier(a) || isBarrier(b)) return false;

    const aWild = a.special === 'wild';
    const bWild = b.special === 'wild';
    if (aWild && bWild) return false; // chroni przed przypadkowym zmarnowaniem dwóch Jokerów naraz
    if (aWild || bWild) return true;

    if (isFibonacci) {
      if (a.val === 1 && b.val === 1) return true;
      const list = core().FIBO_LIST;
      const ia = list.indexOf(a.val);
      const ib = list.indexOf(b.val);
      return ia >= 0 && ib >= 0 && Math.abs(ia - ib) === 1;
    }

    return a.val === b.val;
  }

  function mergedValue(a, b, isFibonacci) {
    if (a.special === 'wild') return isFibonacci ? nextFiboValue(b.val) : b.val * 2;
    if (b.special === 'wild') return isFibonacci ? nextFiboValue(a.val) : a.val * 2;
    if (isFibonacci) return a.val + b.val;
    return a.val * 2;
  }

  // =========================================================================
  // 2. GEOMETRIE: KWADRAT 2D, HEX (6 OSI) ORAZ SZEŚCIAN 3x3x3 (3 WARSTWY)
  // =========================================================================
  function buildRectGeometry(size) {
    const coords = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        coords.push({ index: r * size + c, r, c, z: 0 });
      }
    }

    const lines = { left: [], right: [], up: [], down: [] };
    for (let r = 0; r < size; r++) {
      const row = [];
      for (let c = 0; c < size; c++) row.push(r * size + c);
      lines.left.push(row);
      lines.right.push(row.slice().reverse());
    }
    for (let c = 0; c < size; c++) {
      const col = [];
      for (let r = 0; r < size; r++) col.push(r * size + c);
      lines.up.push(col);
      lines.down.push(col.slice().reverse());
    }

    const neighbors = Array.from({ length: size * size }, () => []);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const id = r * size + c;
        if (r > 0) neighbors[id].push((r - 1) * size + c);
        if (r + 1 < size) neighbors[id].push((r + 1) * size + c);
        if (c > 0) neighbors[id].push(r * size + (c - 1));
        if (c + 1 < size) neighbors[id].push(r * size + (c + 1));
      }
    }

    return { type: 'rect', size, total: size * size, dirs: RECT_DIRS, coords, lines, neighbors };
  }

  function buildHexGeometry(radius) {
    const coords = [];
    const byKey = new Map();
    for (let r = -radius; r <= radius; r++) {
      for (let q = -radius; q <= radius; q++) {
        const s = -q - r;
        if (Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) <= radius) {
          const index = coords.length;
          const entry = { index, q, r, s };
          coords.push(entry);
          byKey.set(`${q},${r}`, index);
        }
      }
    }

    const groupBy = (keyFn, sortFn) => {
      const map = new Map();
      for (let i = 0; i < coords.length; i++) {
        const k = keyFn(coords[i]);
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(coords[i]);
      }
      const out = [];
      map.forEach((arr) => {
        arr.sort(sortFn);
        out.push(arr.map((x) => x.index));
      });
      return out;
    };

    const lines = {
      left:      groupBy((p) => p.r,       (a, b) => a.q - b.q),
      right:     groupBy((p) => p.r,       (a, b) => b.q - a.q),
      upLeft:    groupBy((p) => p.q,       (a, b) => a.r - b.r),
      downRight: groupBy((p) => p.q,       (a, b) => b.r - a.r),
      upRight:   groupBy((p) => p.q + p.r, (a, b) => a.r - b.r),
      downLeft:  groupBy((p) => p.q + p.r, (a, b) => b.r - a.r)
    };

    const hexDeltas = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
    const neighbors = Array.from({ length: coords.length }, () => []);
    for (let i = 0; i < coords.length; i++) {
      const p = coords[i];
      for (let k = 0; k < hexDeltas.length; k++) {
        const nid = byKey.get(`${p.q + hexDeltas[k][0]},${p.r + hexDeltas[k][1]}`);
        if (nid !== undefined) neighbors[i].push(nid);
      }
    }

    return { type: 'hex', radius, total: coords.length, dirs: HEX_DIRS, coords, lines, neighbors };
  }

  function buildCubeGeometry() {
    const size = 3;
    const coords = [];
    for (let z = 0; z < 3; z++) {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          coords.push({ index: z * 9 + r * 3 + c, z, r, c });
        }
      }
    }

    const idx = (z, r, c) => z * 9 + r * 3 + c;
    const lines = { left: [], right: [], up: [], down: [], layerUp: [], layerDown: [] };

    for (let z = 0; z < 3; z++) {
      for (let r = 0; r < 3; r++) {
        const line = [idx(z, r, 0), idx(z, r, 1), idx(z, r, 2)];
        lines.left.push(line);
        lines.right.push(line.slice().reverse());
      }
      for (let c = 0; c < 3; c++) {
        const line = [idx(z, 0, c), idx(z, 1, c), idx(z, 2, c)];
        lines.up.push(line);
        lines.down.push(line.slice().reverse());
      }
    }
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const line = [idx(0, r, c), idx(1, r, c), idx(2, r, c)];
        lines.layerUp.push(line);
        lines.layerDown.push(line.slice().reverse());
      }
    }

    const neighbors = Array.from({ length: 27 }, () => []);
    for (let i = 0; i < 27; i++) {
      const { z, r, c } = coords[i];
      if (r > 0) neighbors[i].push(idx(z, r - 1, c));
      if (r < 2) neighbors[i].push(idx(z, r + 1, c));
      if (c > 0) neighbors[i].push(idx(z, r, c - 1));
      if (c < 2) neighbors[i].push(idx(z, r, c + 1));
      if (z > 0) neighbors[i].push(idx(z - 1, r, c));
      if (z < 2) neighbors[i].push(idx(z + 1, r, c));
    }

    return { type: 'cube', size, layers: 3, total: 27, dirs: CUBE_DIRS, coords, lines, neighbors };
  }

  function rebuildGeometry(st) {
    if (st.topology === 'hex') {
      st.geo = buildHexGeometry(st.hexRadius || 2);
    } else if (st.topology === 'cube') {
      st.geo = buildCubeGeometry();
    } else {
      st.geo = buildRectGeometry(st.size || 4);
    }
    return st;
  }

  // =========================================================================
  // 3. TWORZENIE STANU GRY, SPAWN I SCENARIUSZE AKADEMII 2048
  // =========================================================================
  function makeTile(st, val, special = null, counter = 0, isNew = false) {
    return {
      id: st.nextTileId++,
      val,
      special,
      counter,
      isNew: Boolean(isNew),
      merged: false
    };
  }

  function nextRand(st) {
    st.rngStep = (st.rngStep || 0) + 1;
    const rng = core().createRng((st.seed + st.rngStep * 9973) >>> 0);
    return rng();
  }

  function resolveModeSpec(mode, option) {
    if (mode === 'academy') {
      const target = option === 'corner' ? 256 : 512;
      return { topology: 'rect', size: 4, isFibonacci: false, targetTile: target };
    }
    if (mode === 'classic') {
      const size = option === 's3' ? 3 : (option === 's5' ? 5 : (option === 's6' ? 6 : 4));
      const target = size === 3 ? 512 : 2048;
      return { topology: 'rect', size, isFibonacci: false, targetTile: target };
    }
    if (mode === 'fibonacci') {
      const size = option === 'f5' ? 5 : 4;
      return { topology: 'rect', size, isFibonacci: true, targetTile: 2584 };
    }
    if (mode === 'hex') {
      const hexRadius = option === 'medium' ? 3 : 2;
      return { topology: 'hex', hexRadius, isFibonacci: false, targetTile: 2048 };
    }
    if (mode === 'cube') {
      const target = option === 'exp' ? 2048 : 1024;
      return { topology: 'cube', size: 3, isFibonacci: false, targetTile: target };
    }
    // MECEPY FUZJA
    return { topology: 'rect', size: 4, isFibonacci: false, targetTile: 2048 };
  }

  function spawnRandomTile(st, opts = {}) {
    const empties = [];
    for (let i = 0; i < st.cells.length; i++) {
      if (!st.cells[i]) empties.push(i);
    }
    if (!empties.length) return -1;

    // W Akademii unikamy złośliwego spawnu w lewym górnym rogu (0,0), aby nie psuć nauki ratunku
    let pickIdx;
    if (st.mode === 'academy') {
      const nonCorner = empties.filter((idx) => idx !== 0);
      const pool = nonCorner.length ? nonCorner : empties;
      // Preferuj dolne rzędy w lekcjach Wąż i Ratunek
      pool.sort((a, b) => b - a);
      const topSlice = pool.slice(0, Math.min(3, pool.length));
      pickIdx = topSlice[Math.floor(nextRand(st) * topSlice.length)];
    } else {
      pickIdx = empties[Math.floor(nextRand(st) * empties.length)];
    }

    let val = 2;
    let special = null;
    let counter = 0;

    if (st.isFibonacci) {
      val = nextRand(st) < 0.72 ? 1 : 2;
    } else if (st.mode === 'academy') {
      val = 2;
    } else if (st.mode === 'fusion') {
      const diff = core().FUSION_DIFF_MAP.get(st.fusionDiff) || core().FUSION_DIFFS[1];
      const rVal = nextRand(st);
      if (rVal < diff.highSpawnChance * 0.28 && st.moves >= 16) val = 8;
      else if (rVal < diff.highSpawnChance) val = 4;
      else val = 2;

      if (!opts.initial && st.moves >= 4) {
        const rSp = nextRand(st);
        const iceCount = st.cells.filter((t) => t && t.special === 'ice').length;
        const overCount = st.cells.filter((t) => t && t.special === 'overload').length;
        const wildCount = st.cells.filter((t) => t && t.special === 'wild').length;

        if (rSp < diff.wildChance && wildCount === 0) {
          val = -1;
          special = 'wild';
        } else if (rSp < diff.wildChance + diff.goldChance) {
          special = 'gold';
        } else if (rSp < diff.wildChance + diff.goldChance + diff.iceChance && iceCount < 2) {
          special = 'ice';
          counter = 3;
        } else if (
          diff.overloadChance > 0 &&
          rSp < diff.wildChance + diff.goldChance + diff.iceChance + diff.overloadChance &&
          overCount < 2 &&
          st.moves >= 8
        ) {
          special = 'overload';
          counter = st.fusionDiff === 'singularity' ? 6 : 7;
        }
      }
    } else {
      val = nextRand(st) < 0.9 ? 2 : 4;
    }

    st.cells[pickIdx] = makeTile(st, val, special, counter, true);
    return pickIdx;
  }

  function setupAcademyLessonBoard(st, option) {
    const fill = (matrix) => {
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const v = matrix[r][c];
          st.cells[r * 4 + c] = v > 0 ? makeTile(st, v, null, 0, false) : null;
        }
      }
    };

    if (option === 'snake') {
      // Podręcznikowy łańcuch węża gotowy do 8-ruchowej lawiny fuzji -> 512!
      fill([
        [256, 128, 64, 32],
        [  2,   4,  8, 16],
        [  2,   0,  0,  0],
        [  0,   0,  0,  0]
      ]);
      return;
    }

    if (option === 'rescue') {
      // Ratunek narożnika: 16 wpadło w (0,0), ale kolumny 1-2 są zablokowane, więc Dół otwiera (0,0) i ratuje 256 -> 512!
      fill([
        [ 16, 256, 128, 64],
        [ 16,  32,  64, 64],
        [  8,  16,  32,  8],
        [  4,   8,  16,  4]
      ]);
      return;
    }

    // Domyślnie: corner (Zasada Narożnika -> 256 w lewym górnym rogu)
    fill([
      [128, 64, 32, 16],
      [  8,  8, 16,  0],
      [  2,  0,  0,  0],
      [  0,  0,  0,  0]
    ]);
  }

  function createGameState({ mode = 'classic', option = 's4', seed = 10001, daily = false }) {
    const spec = resolveModeSpec(mode, option);
    const st = {
      mode,
      option,
      seed,
      daily: Boolean(daily),
      rngStep: 0,
      topology: spec.topology,
      size: spec.size || 4,
      hexRadius: spec.hexRadius || 0,
      isFibonacci: Boolean(spec.isFibonacci),
      targetTile: spec.targetTile,
      nextTileId: 1,
      cells: [],
      geo: null,
      score: 0,
      moves: 0,
      combo: 0,
      maxCombo: 0,
      won: false,
      keepPlaying: false,
      lost: false,
      milestonesClaimed: [],
      // Pola MECEPY FUZJA
      fusionDiff: mode === 'fusion' ? (core().FUSION_DIFF_MAP.has(option) ? option : 'standard') : null,
      wallet: mode === 'fusion' ? (option === 'stable' ? 140 : 80) : 0,
      inventory: {},
      armedGadget: null,
      swapFirstIdx: -1,
      buffs: {
        stasisMoves: 0
      },
      lastEvents: []
    };

    rebuildGeometry(st);
    st.cells = new Array(st.geo.total).fill(null);

    if (mode === 'academy') {
      setupAcademyLessonBoard(st, option);
    } else {
      const startCount = st.topology === 'cube' ? 3 : 2;
      for (let i = 0; i < startCount; i++) {
        spawnRandomTile(st, { initial: true });
      }
    }

    return st;
  }

  function serializeState(st) {
    const copy = Object.assign({}, st);
    delete copy.geo;
    copy.lastEvents = [];
    return JSON.parse(JSON.stringify(copy));
  }

  function deserializeState(raw) {
    if (!raw || !Array.isArray(raw.cells)) return null;
    const st = JSON.parse(JSON.stringify(raw));
    rebuildGeometry(st);
    return st;
  }

  function getMaxTile(st) {
    let m = 0;
    for (let i = 0; i < st.cells.length; i++) {
      const t = st.cells[i];
      if (t && t.val > m) m = t.val;
    }
    return m;
  }

  function getEmptyCount(st) {
    let cnt = 0;
    for (let i = 0; i < st.cells.length; i++) {
      if (!st.cells[i]) cnt++;
    }
    return cnt;
  }

  // =========================================================================
  // 4. SILNIK PRZESUWU LINII (WSPÓLNY DLA 2D, HEX ORAZ SZEŚCIANU 3x3x3)
  // =========================================================================
  function slideLine(cells, lineIndices, isFibonacci, nextIdFn) {
    const newSegmentMap = new Map();
    const events = [];
    const mergedIndices = [];
    let moved = false;
    let scoreGain = 0;
    let mergeCount = 0;
    let goldMerges = 0;
    let overloadDefused = 0;

    // Podziel linię na segmenty rozdzielone nieruchomymi barierami (Lód / Gruz)
    let start = 0;
    while (start < lineIndices.length) {
      const curIdx = lineIndices[start];
      const curTile = cells[curIdx];

      if (isBarrier(curTile)) {
        newSegmentMap.set(curIdx, Object.assign({}, curTile, { isNew: false, merged: false }));
        start++;
        continue;
      }

      let end = start;
      const freeTiles = [];
      while (end < lineIndices.length && !isBarrier(cells[lineIndices[end]])) {
        const idx = lineIndices[end];
        if (cells[idx]) {
          freeTiles.push({ fromIdx: idx, tile: cells[idx] });
        }
        end++;
      }

      let writePos = start;
      let p = 0;
      while (p < freeTiles.length) {
        const dstIdx = lineIndices[writePos];
        const a = freeTiles[p];
        const b = (p + 1 < freeTiles.length) ? freeTiles[p + 1] : null;

        if (b && canMergeTiles(a.tile, b.tile, isFibonacci)) {
          const newVal = mergedValue(a.tile, b.tile, isFibonacci);
          const mergedTile = {
            id: nextIdFn(),
            val: newVal,
            special: null,
            counter: 0,
            isNew: false,
            merged: true
          };
          newSegmentMap.set(dstIdx, mergedTile);
          mergedIndices.push(dstIdx);
          moved = true;
          mergeCount += 1;
          scoreGain += newVal;

          if (a.tile.special === 'gold' || b.tile.special === 'gold') goldMerges++;
          if (a.tile.special === 'overload' || b.tile.special === 'overload') overloadDefused++;

          events.push({ type: 'mergeSrc', tile: a.tile, fromIdx: a.fromIdx, toIdx: dstIdx });
          events.push({ type: 'mergeSrc', tile: b.tile, fromIdx: b.fromIdx, toIdx: dstIdx });
          events.push({ type: 'merged', tile: mergedTile, toIdx: dstIdx });

          p += 2;
        } else {
          const kept = Object.assign({}, a.tile, { isNew: false, merged: false });
          newSegmentMap.set(dstIdx, kept);
          if (a.fromIdx !== dstIdx) {
            moved = true;
            events.push({ type: 'move', tile: kept, fromIdx: a.fromIdx, toIdx: dstIdx });
          }
          p += 1;
        }
        writePos++;
      }

      while (writePos < end) {
        newSegmentMap.set(lineIndices[writePos], null);
        writePos++;
      }

      start = end;
    }

    return { newSegmentMap, events, mergedIndices, moved, scoreGain, mergeCount, goldMerges, overloadDefused };
  }

  function simulateMove(st, dir) {
    const lines = st.geo && st.geo.lines ? st.geo.lines[dir] : null;
    if (!lines) return { moved: false };

    let tempId = st.nextTileId;
    const nextCells = st.cells.slice();
    const allEvents = [];
    const mergedSet = new Set();
    let anyMoved = false;
    let scoreGain = 0;
    let mergeCount = 0;
    let goldMerges = 0;
    let overloadDefused = 0;

    for (let i = 0; i < lines.length; i++) {
      const res = slideLine(st.cells, lines[i], st.isFibonacci, () => tempId++);
      if (res.moved) anyMoved = true;
      scoreGain += res.scoreGain;
      mergeCount += res.mergeCount;
      goldMerges += res.goldMerges;
      overloadDefused += res.overloadDefused;
      for (let k = 0; k < res.events.length; k++) allEvents.push(res.events[k]);
      for (let k = 0; k < res.mergedIndices.length; k++) mergedSet.add(res.mergedIndices[k]);
      res.newSegmentMap.forEach((tile, idx) => { nextCells[idx] = tile; });
    }

    return {
      moved: anyMoved,
      nextCells,
      nextTileId: tempId,
      events: allEvents,
      mergedSet,
      scoreGain,
      mergeCount,
      goldMerges,
      overloadDefused
    };
  }

  function canAnyMove(st) {
    const dirs = st.geo ? st.geo.dirs : RECT_DIRS;
    for (let i = 0; i < dirs.length; i++) {
      if (simulateMove(st, dirs[i]).moved) return true;
    }
    return false;
  }

  function applyMove(st, dir) {
    if (st.lost) return { ok: false };
    const sim = simulateMove(st, dir);
    if (!sim.moved) return { ok: false };

    st.cells = sim.nextCells;
    st.nextTileId = sim.nextTileId;
    st.lastEvents = sim.events;
    st.moves += 1;

    // Aktualizacja Combo
    if (sim.mergeCount > 0) {
      st.combo += 1;
      if (st.combo > st.maxCombo) st.maxCombo = st.combo;
    } else {
      st.combo = 0;
    }

    let walletGain = 0;
    let rubbleCreated = 0;
    let iceThawed = 0;
    const notes = [];

    // Aktualizacja kafelków specjalnych (Lód i Przeciążenie) w MECEPY FUZJA
    if (st.mode === 'fusion') {
      const diff = core().FUSION_DIFF_MAP.get(st.fusionDiff) || core().FUSION_DIFFS[1];

      for (let i = 0; i < st.cells.length; i++) {
        const t = st.cells[i];
        if (!t) continue;

        if (t.special === 'ice') {
          const adjMerge = st.geo.neighbors[i].some((nid) => sim.mergedSet.has(nid));
          t.counter -= 1;
          if (adjMerge || t.counter <= 0) {
            t.special = null;
            t.counter = 0;
            iceThawed++;
          }
        } else if (t.special === 'overload') {
          t.counter -= 1;
          if (t.counter <= 0) {
            t.val = 0;
            t.special = 'rubble';
            t.counter = 0;
            rubbleCreated++;
          }
        }
      }

      // Naliczanie Kredytów Fuzji (za fuzje, multi-merge, combo, Złote i rozbrojone Przeciążenie)
      if (sim.mergeCount > 0) {
        const baseCred = sim.mergeCount * 8 + (sim.mergeCount >= 2 ? sim.mergeCount * 10 : 0);
        const comboBonus = Math.min(28, Math.max(0, st.combo - 1) * 5);
        const goldBonus = sim.goldMerges * 45;
        const defuseBonus = sim.overloadDefused * 35;
        walletGain += Math.round((baseCred + comboBonus + goldBonus + defuseBonus) * diff.rewardMult);
      }

      // Premia za kamienie milowe (128, 256, 512, 1024, 2048...)
      const maxNow = getMaxTile(st);
      const milestones = [128, 256, 512, 1024, 2048, 4096];
      for (let m = 0; m < milestones.length; m++) {
        const val = milestones[m];
        if (maxNow >= val && st.milestonesClaimed.indexOf(val) < 0) {
          st.milestonesClaimed.push(val);
          const bonus = Math.round((50 + m * 35) * diff.rewardMult);
          walletGain += bonus;
          notes.push(`Kamień milowy ${val}: +${bonus} kredytów!`);
        }
      }

      st.wallet += walletGain;

      if (sim.overloadDefused > 0) notes.push(`Rozbrojono Przeciążenie (+${sim.overloadDefused * 35} bazowo)!`);
      if (rubbleCreated > 0) notes.push('Przeciążenie osiągnęło 0 — powstał Blok Gruzu (użyj Młota)!');
      else if (iceThawed > 0 && !notes.length) notes.push('Rozmrożono kafelek Lodu!');
    }

    const comboMult = st.mode === 'fusion' ? (1 + Math.min(0.8, Math.max(0, st.combo - 1) * 0.1)) : 1;
    const finalScoreGain = Math.round(sim.scoreGain * comboMult);
    st.score += finalScoreGain;

    // Spawn nowego kafelka (lub zużycie Stazy)
    let spawnedIdx = -1;
    if (st.mode === 'fusion' && st.buffs.stasisMoves > 0) {
      st.buffs.stasisMoves -= 1;
    } else {
      spawnedIdx = spawnRandomTile(st, { initial: false });
    }

    // Sprawdzenie wygranej (pierwsze osiągnięcie celu, przed keepPlaying)
    const maxTile = getMaxTile(st);
    let newlyWon = false;
    if (!st.won && !st.keepPlaying && maxTile >= st.targetTile) {
      if (st.mode === 'academy' && st.option === 'corner') {
        // W lekcji Narożnik cel wymaga również obecności króla w lewym górnym rogu
        if (st.cells[0] && st.cells[0].val >= st.targetTile) {
          st.won = true;
          newlyWon = true;
        }
      } else {
        st.won = true;
        newlyWon = true;
      }
    }

    // Sprawdzenie przegranej (brak jakichkolwiek ruchów; w MECEPY FUZJA gracz może jeszcze użyć gadżetów, ale oznaczamy stan)
    const stuck = !canAnyMove(st);
    if (stuck && st.mode !== 'fusion') {
      st.lost = true;
    }

    return {
      ok: true,
      dir,
      scoreGain: finalScoreGain,
      walletGain,
      mergeCount: sim.mergeCount,
      spawnedIdx,
      newlyWon,
      stuck,
      lost: st.lost,
      rubbleCreated,
      sound: newlyWon ? 'win' : (rubbleCreated > 0 ? 'error' : (sim.mergeCount > 0 ? 'combo' : 'tile')),
      comboStep: Math.min(12, Math.max(2, sim.mergeCount + st.combo)),
      toast: notes.join(' ')
    };
  }

  // =========================================================================
  // 5. EKONOMIA MECEPY FUZJA: SKLEP I 10 JEDNORAZOWYCH GADŻETÓW
  // =========================================================================
  function buyGadget(st, gadgetId) {
    if (st.mode !== 'fusion' || st.lost) return { ok: false };
    const cfg = core().GADGET_MAP.get(gadgetId);
    if (!cfg) return { ok: false };
    const price = core().getGadgetPrice(gadgetId, st.fusionDiff);
    if (st.wallet < price) {
      return { ok: false, reason: `Za mało kredytów! Potrzebujesz ${price} pkt (masz ${st.wallet} pkt).` };
    }
    st.wallet -= price;
    st.inventory[gadgetId] = (st.inventory[gadgetId] || 0) + 1;
    return { ok: true, price, gadget: cfg, sound: 'combo', toast: `Kupiono: ${cfg.name} (jednorazowy).` };
  }

  function consumeInv(st, gadgetId) {
    const qty = st.inventory[gadgetId] || 0;
    if (qty <= 0) return false;
    if (qty === 1) delete st.inventory[gadgetId];
    else st.inventory[gadgetId] = qty - 1;
    st.armedGadget = null;
    st.swapFirstIdx = -1;
    return true;
  }

  function useGadget(st, gadgetId, targetIdx = -1) {
    if (st.mode !== 'fusion' || st.lost) return { ok: false };
    const cfg = core().GADGET_MAP.get(gadgetId);
    if (!cfg || !(st.inventory[gadgetId] > 0)) return { ok: false, reason: 'Brak tego gadżetu w ekwipunku.' };

    // Gadżety z celowaniem na planszy
    if ((cfg.target === 'cell' || cfg.target === 'twoCells') && targetIdx < 0) {
      if (st.armedGadget === gadgetId) {
        st.armedGadget = null;
        st.swapFirstIdx = -1;
        return { ok: true, armed: null, sound: 'click', toast: 'Anulowano celowanie gadżetem.' };
      }
      st.armedGadget = gadgetId;
      st.swapFirstIdx = -1;
      const msg = cfg.target === 'twoCells'
        ? `Uzbrojono ${cfg.name}: kliknij pierwszy kafelek do zamiany.`
        : `Uzbrojono ${cfg.name}: kliknij kafelek na planszy.`;
      return { ok: true, armed: gadgetId, sound: 'click', toast: msg };
    }

    st.lastEvents = [];

    switch (gadgetId) {
      case 'stasis':
        consumeInv(st, gadgetId);
        st.buffs.stasisMoves += 3;
        return { ok: true, sound: 'flag', toast: 'Staza aktywna: przez 3 kolejne ruchy nie pojawią się nowe kafelki!' };

      case 'wild': {
        const empties = [];
        for (let i = 0; i < st.cells.length; i++) if (!st.cells[i]) empties.push(i);
        if (!empties.length) return { ok: false, reason: 'Brak wolnego pola na planszy dla Jokera WILD.' };
        consumeInv(st, gadgetId);
        const pick = empties[Math.floor(nextRand(st) * empties.length)];
        st.cells[pick] = makeTile(st, -1, 'wild', 0, true);
        return { ok: true, sound: 'combo', comboStep: 7, toast: 'Zrzucono Dziką Kartę WILD — połącz ją z dowolną liczbą!' };
      }

      case 'thermal': {
        let affected = 0;
        for (let i = 0; i < st.cells.length; i++) {
          const t = st.cells[i];
          if (!t) continue;
          if (t.special === 'ice') { t.special = null; t.counter = 0; affected++; }
          else if (t.special === 'overload') { t.counter = 8; affected++; }
        }
        if (affected === 0) return { ok: false, reason: 'Na planszy nie ma teraz pól Lodu ani Przeciążenia.' };
        consumeInv(st, gadgetId);
        return { ok: true, sound: 'combo', comboStep: 5, toast: `Impuls Cieplny: ustabilizowano ${affected} kafelków specjalnych!` };
      }

      case 'vacuum': {
        let removed = 0;
        for (let i = 0; i < st.cells.length; i++) {
          const t = st.cells[i];
          if (t && t.special !== 'rubble' && t.special !== 'wild' && (t.val === 2 || t.val === 4)) {
            st.cells[i] = null;
            removed++;
          }
        }
        if (removed === 0) return { ok: false, reason: 'Brak kafelków 2 i 4 do posprzątania.' };
        consumeInv(st, gadgetId);
        if (getEmptyCount(st) === st.cells.length) spawnRandomTile(st, { initial: true });
        return { ok: true, sound: 'combo', comboStep: 6, toast: `Odkurzacz usunął ${removed} drobnych kafelków 2/4!` };
      }

      case 'sort': {
        const normals = [];
        const rubbles = [];
        let wildTile = null;
        for (let i = 0; i < st.cells.length; i++) {
          const t = st.cells[i];
          if (!t) continue;
          if (t.special === 'rubble') rubbles.push(t);
          else if (t.special === 'wild' && !wildTile) wildTile = t;
          else normals.push(t);
        }
        if (normals.length < 2) return { ok: false, reason: 'Za mało kafelków na planszy, aby uruchomić Sortownik Węża.' };
        consumeInv(st, gadgetId);

        normals.sort((a, b) => b.val - a.val);
        // Jeśli mamy WILD, kładziemy go tuż obok największego kafelka, by dało się go od razu złączyć!
        const ordered = [];
        if (normals.length > 0) ordered.push(normals[0]);
        if (wildTile) ordered.push(wildTile);
        for (let i = 1; i < normals.length; i++) ordered.push(normals[i]);

        // Kolejność węża dla planszy 4x4
        const snakeOrder = [0, 1, 2, 3, 7, 6, 5, 4, 8, 9, 10, 11, 15, 14, 13, 12];
        st.cells.fill(null);
        let ptr = 0;
        for (let i = 0; i < ordered.length && ptr < snakeOrder.length; i++) {
          const t = Object.assign({}, ordered[i], { isNew: false, merged: true });
          st.cells[snakeOrder[ptr++]] = t;
        }
        // Gruz ląduje na samym końcu planszy
        let rPtr = snakeOrder.length - 1;
        for (let i = 0; i < rubbles.length && rPtr >= ptr; i++) {
          st.cells[snakeOrder[rPtr--]] = Object.assign({}, rubbles[i], { isNew: false, merged: false });
        }
        return { ok: true, sound: 'combo', comboStep: 9, toast: 'Sortownik Węża ustawił idealny łańcuch od narożnika!' };
      }

      case 'rewind':
        consumeInv(st, gadgetId);
        return { ok: true, rewindSteps: 3, sound: 'flag', toast: 'Cofnięcie 3: cofnięto ostatnie ruchy z zachowaniem Combo!' };

      case 'hammer': {
        const t = st.cells[targetIdx];
        if (!t) return { ok: false, reason: 'Wskaż kafelek lub Blok Gruzu do rozbicia.' };
        consumeInv(st, gadgetId);
        const wasRubble = t.special === 'rubble';
        st.cells[targetIdx] = null;
        if (getEmptyCount(st) === st.cells.length) spawnRandomTile(st, { initial: true });
        return { ok: true, sound: 'combo', comboStep: 6, toast: wasRubble ? 'Młot rozbił Blok Gruzu!' : `Młot usunął kafelek ${t.val > 0 ? t.val : 'WILD'}.` };
      }

      case 'boost': {
        const t = st.cells[targetIdx];
        if (!t || t.special === 'rubble' || t.special === 'wild') {
          return { ok: false, reason: 'Podwojenie działa tylko na kafelkach z liczbą.' };
        }
        consumeInv(st, gadgetId);
        const oldVal = t.val;
        t.val = st.isFibonacci ? nextFiboValue(t.val) : t.val * 2;
        t.merged = true;
        if (t.special === 'overload') { t.special = null; t.counter = 0; }
        st.score += t.val;
        const newlyWon = !st.won && !st.keepPlaying && t.val >= st.targetTile;
        if (newlyWon) st.won = true;
        return { ok: true, newlyWon, sound: newlyWon ? 'win' : 'combo', comboStep: 8, toast: `Podwojenie x2: ${oldVal} -> ${t.val}!` };
      }

      case 'split': {
        const t = st.cells[targetIdx];
        if (!t || t.special === 'rubble' || t.special === 'wild' || t.val < 4) {
          return { ok: false, reason: 'Rozdzielacz wymaga kafelka o wartości co najmniej 4.' };
        }
        const adjEmpties = st.geo.neighbors[targetIdx].filter((nid) => !st.cells[nid]);
        const anyEmpties = [];
        for (let i = 0; i < st.cells.length; i++) if (!st.cells[i]) anyEmpties.push(i);
        const dst = adjEmpties.length ? adjEmpties[0] : (anyEmpties.length ? anyEmpties[0] : -1);
        if (dst < 0) return { ok: false, reason: 'Brak wolnego pola na planszy dla drugiej połowy.' };

        consumeInv(st, gadgetId);
        const half = Math.floor(t.val / 2);
        t.val = half;
        t.special = null;
        t.counter = 0;
        t.merged = true;
        st.cells[dst] = makeTile(st, half, null, 0, true);
        return { ok: true, sound: 'tile', toast: `Rozdzielacz podzielił kafelek na dwa kafelki ${half}!` };
      }

      case 'swap': {
        if (st.swapFirstIdx < 0) {
          if (!st.cells[targetIdx]) return { ok: false, reason: 'Najpierw wskaż pole z kafelkiem.' };
          st.swapFirstIdx = targetIdx;
          return { ok: true, pendingSwap: true, sound: 'click', toast: 'Wybrano pierwszy kafelek — teraz kliknij docelowe pole do zamiany.' };
        }
        if (st.swapFirstIdx === targetIdx) {
          st.swapFirstIdx = -1;
          return { ok: true, pendingSwap: true, sound: 'click', toast: 'Odznaczono pierwszy kafelek.' };
        }
        const firstIdx = st.swapFirstIdx;
        consumeInv(st, gadgetId);
        const tmp = st.cells[firstIdx];
        st.cells[firstIdx] = st.cells[targetIdx];
        st.cells[targetIdx] = tmp;
        if (st.cells[firstIdx]) st.cells[firstIdx].merged = true;
        if (st.cells[targetIdx]) st.cells[targetIdx].merged = true;
        return { ok: true, sound: 'combo', comboStep: 5, toast: 'Zamieniono miejscami dwa kafelki!' };
      }

      default:
        return { ok: false };
    }
  }

  // =========================================================================
  // 6. HEURYSTYCZNY DORADCA AI (WSZYSTKIE 3 GEOMETRIE + UZASADNIENIA)
  // =========================================================================
  function getSnakeWeightsRect(size) {
    const w = new Float64Array(size * size);
    let rank = size * size;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const col = (r % 2 === 0) ? c : (size - 1 - c);
        w[r * size + col] = Math.pow(2.35, rank--);
      }
    }
    return w;
  }

  function evaluateBoardState(cells, geo, isFibonacci) {
    let empty = 0;
    let maxVal = 0;
    let maxIdx = 0;
    let snakeScore = 0;
    let smoothPenalty = 0;
    let mergePairs = 0;
    let overloadRisk = 0;

    const snakeW = geo.type === 'rect' ? getSnakeWeightsRect(geo.size) : null;

    for (let i = 0; i < cells.length; i++) {
      const t = cells[i];
      if (!t) {
        empty++;
        continue;
      }
      if (t.special === 'rubble') {
        snakeScore -= 40;
        continue;
      }
      const v = t.special === 'wild' ? 64 : Math.max(1, t.val);
      const lv = Math.log2(v);
      if (v > maxVal) {
        maxVal = v;
        maxIdx = i;
      }

      if (snakeW) {
        snakeScore += lv * snakeW[i];
      } else if (geo.type === 'cube') {
        const p = geo.coords[i];
        const dist = p.z * 3 + p.r + p.c;
        snakeScore += lv * Math.pow(2.1, 10 - dist);
      } else {
        const p = geo.coords[i];
        const edgeDist = (p.r + geo.radius) * 3 + (p.q + geo.radius);
        snakeScore += lv * Math.pow(1.45, Math.max(0, 14 - edgeDist));
      }

      if (t.special === 'overload' && t.counter <= 3) {
        overloadRisk += (4 - t.counter) * 120;
      }

      const nb = geo.neighbors[i];
      for (let k = 0; k < nb.length; k++) {
        const j = nb[k];
        if (j <= i) continue;
        const nt = cells[j];
        if (!nt || isBarrier(nt)) continue;
        if (canMergeTiles(t, nt, isFibonacci)) mergePairs += 1;
        const nv = nt.special === 'wild' ? v : Math.max(1, nt.val);
        smoothPenalty += Math.abs(lv - Math.log2(nv));
      }
    }

    let normSnake = snakeScore;
    if (snakeW) normSnake = snakeScore / snakeW[0] * 18;
    else normSnake = snakeScore * 0.04;

    const cornerBonus = (maxIdx === 0) ? 140 : -55;
    return empty * 62 + normSnake + cornerBonus + mergePairs * 26 - smoothPenalty * 7 - overloadRisk;
  }

  function findBestMove(st) {
    if (st.lost) return null;
    const dirs = st.geo.dirs;
    const useTwoPly = st.cells.length <= 27;

    let best = null;

    for (let i = 0; i < dirs.length; i++) {
      const dir = dirs[i];
      const sim1 = simulateMove(st, dir);
      if (!sim1.moved) continue;

      let score = evaluateBoardState(sim1.nextCells, st.geo, st.isFibonacci);
      score += sim1.mergeCount * 22 + sim1.overloadDefused * 180 + sim1.goldMerges * 50;

      // Lekkie spojrzenie o 1 ruch naprzód (najlepsza możliwa odpowiedź po ruchu)
      if (useTwoPly) {
        const tmpState = {
          cells: sim1.nextCells,
          geo: st.geo,
          isFibonacci: st.isFibonacci,
          nextTileId: sim1.nextTileId
        };
        let bestReply = -1e9;
        let hasReply = false;
        for (let j = 0; j < dirs.length; j++) {
          const sim2 = simulateMove(tmpState, dirs[j]);
          if (!sim2.moved) continue;
          hasReply = true;
          const sc2 = evaluateBoardState(sim2.nextCells, st.geo, st.isFibonacci) + sim2.mergeCount * 16;
          if (sc2 > bestReply) bestReply = sc2;
        }
        score += hasReply ? bestReply * 0.45 : -5000;
      }

      if (!best || score > best.score) {
        best = { dir, score, sim: sim1 };
      }
    }

    if (!best) return null;

    const label = DIR_LABELS[best.dir] || best.dir;
    const cornerSafe = best.sim.nextCells[0] && best.sim.nextCells[0].val >= getMaxTile({ cells: best.sim.nextCells });
    let reason = `Rekomendowany ruch: ${label}.`;

    if (best.sim.overloadDefused > 0) {
      reason = `Przesuń w ${label}: rozbraja kafelki Przeciążenia przed zamianą w Gruz!`;
    } else if (best.sim.mergeCount >= 2) {
      reason = `Przesuń w ${label}: wykonuje wielokrotną fuzję (${best.sim.mergeCount} połączenia naraz) i otwiera wolne pola.`;
    } else if (best.sim.mergeCount === 1 && cornerSafe) {
      reason = `Przesuń w ${label}: łączy parę i utrzymuje największą liczbę bezpiecznie w narożniku.`;
    } else if (cornerSafe) {
      reason = `Przesuń w ${label}: porządkuje łańcuch bez wysuwania największego kafelka z rogu.`;
    } else {
      reason = `Przesuń w ${label}: daje najlepszą równowagę wolnych pól i kolejnych połączeń.`;
    }

    return {
      dir: best.dir,
      dirLabel: label,
      score: best.score,
      reason
    };
  }

  // =========================================================================
  // 7. AKADEMIA 2048: WSKAŹNIK ZDROWIA PLANSZY I MENTOR NA ŻYWO
  // =========================================================================
  function getBoardHealth(st) {
    const maxVal = getMaxTile(st);
    const empty = getEmptyCount(st);
    const cornerOk = Boolean(st.cells[0] && st.cells[0].val === maxVal && maxVal > 0);

    // Sprawdź monotoniczność pierwszego rzędu (0 -> 1 -> 2 -> 3)
    let row0Ordered = true;
    let prev = Infinity;
    for (let c = 0; c < st.size; c++) {
      const v = st.cells[c] ? st.cells[c].val : 0;
      if (v > prev) { row0Ordered = false; break; }
      prev = v;
    }

    return {
      maxVal,
      empty,
      cornerOk,
      row0Ordered,
      summary: `Król w rogu: ${cornerOk ? 'TAK' : 'NIE'} · Łańcuch 1. rzędu: ${row0Ordered ? 'SPÓJNY' : 'ROZBITY'} · Wolne pola: ${empty}`
    };
  }

  function getAcademyGuidance(st) {
    if (st.mode !== 'academy') return null;

    const health = getBoardHealth(st);
    const opt = st.option;
    const nextMap = { corner: 'snake', snake: 'rescue', rescue: null };
    const nextOpt = nextMap[opt] || null;
    const nextLabels = { snake: 'Lekcja 2: Łańcuch Węża', rescue: 'Lekcja 3: Ratunek narożnika' };

    if (st.won) {
      return {
        done: true,
        stageLabel: 'Lekcja zaliczona',
        title: opt === 'corner'
          ? 'Świetnie! Opanowałeś Zasadę Narożnika!'
          : (opt === 'snake' ? 'Brawo! Lawina Łańcucha Węża wykonana!' : 'Narożnik uratowany — Akademia ukończona!'),
        explanation: nextOpt
          ? `Osiągnąłeś cel ${st.targetTile} z zachowaniem dyscypliny planszy. Przejdź do kolejnego etapu: ${nextLabels[nextOpt]}.`
          : 'Ukończyłeś wszystkie 3 lekcje Akademii 2048! Możesz śmiało wejść w Klasyka, Fibonacciego, Hex, 3x3x3 lub MECEPY FUZJA.',
        recommendedDir: null,
        dirLabel: '',
        health,
        nextOpt,
        nextLabel: nextOpt ? nextLabels[nextOpt] : null
      };
    }

    // Dedykowany pierwszy krok lekcji Ratunek: uwolnienie (0,0) ruchem w Dół przy pełnych kolumnach 1-2
    if (opt === 'rescue' && !health.cornerOk) {
      const c0 = st.cells[0];
      const c4 = st.cells[4];
      const c1 = st.cells[1];
      if (c0 && c4 && c0.val === c4.val && c1 && c1.val === health.maxVal) {
        return {
          done: false,
          stageLabel: 'Lekcja 3/3 · Ratunek narożnika',
          title: 'Krok ratunkowy: przesuń w Dół (uwolnij róg!)',
          explanation: 'W lewym górnym rogu utknęła 16, ale kolumny 2 i 3 są pełne — ruch w Dół połączy 16+16 i opróżni narożnik bez poruszenia 256!',
          recommendedDir: 'down',
          dirLabel: 'Dół',
          health,
          nextOpt: null
        };
      }
      if (!st.cells[0] && c1 && c1.val === health.maxVal) {
        return {
          done: false,
          stageLabel: 'Lekcja 3/3 · Ratunek narożnika',
          title: 'Róg wolny — wsuń 256 w Lewo!',
          explanation: 'Lewy górny róg jest teraz pusty! Przesuń planszę w Lewo, aby król (256) wrócił na swoje miejsce i odblokował lawinę w 2. rzędzie.',
          recommendedDir: 'left',
          dirLabel: 'Lewo',
          health,
          nextOpt: null
        };
      }
    }

    // Standardowa rekomendacja z solvera AI + kontekst lekcji
    const ai = findBestMove(st);
    const stageTitles = {
      corner: 'Lekcja 1/3 · Zasada Narożnika (cel: 256)',
      snake:  'Lekcja 2/3 · Łańcuch Węża (cel: 512)',
      rescue: 'Lekcja 3/3 · Ratunek i Lawina (cel: 512)'
    };

    let title = ai ? `Zalecany ruch: ${ai.dirLabel}` : 'Sprawdź dostępny ruch';
    let explanation = ai ? ai.reason : 'Połącz pozostałe kafelki.';

    if (opt === 'corner' && ai) {
      title = `Trzymaj króla w rogu — ruch: ${ai.dirLabel}`;
      explanation = `${ai.reason} Pamiętaj: dopóki 128 siedzi w lewym górnym rogu, kierunek Dół traktuj jako zakazany.`;
    } else if (opt === 'snake' && ai) {
      title = `Zwiń Łańcuch Węża — ruch: ${ai.dirLabel}`;
      explanation = `${ai.reason} Obserwuj, jak kafelki w 2. rzędzie płyną w prawo, łączą się w 32 i wpadają prosto w górny łańcuch 256-128-64-32!`;
    }

    return {
      done: false,
      stageLabel: stageTitles[opt] || 'Akademia 2048',
      title,
      explanation,
      recommendedDir: ai ? ai.dir : null,
      dirLabel: ai ? ai.dirLabel : '',
      health,
      nextOpt: null
    };
  }

  window.Fusion2048Logic = Object.freeze({
    DIR_LABELS,
    HEX_DIRS,
    RECT_DIRS,
    CUBE_DIRS,
    isBarrier,
    canMergeTiles,
    rebuildGeometry,
    createGameState,
    serializeState,
    deserializeState,
    getMaxTile,
    getEmptyCount,
    simulateMove,
    canAnyMove,
    applyMove,
    buyGadget,
    useGadget,
    findBestMove,
    getBoardHealth,
    getAcademyGuidance
  });
})();
