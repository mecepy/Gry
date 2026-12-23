/* ==========================================================================
   MECEPY GRY — Saper Edycja Taktyczna: Silnik Logiki, Solver i 12 Gadżetów
   Plik: gra-saper-logika.js (Etap 2/4)
   Obsługa 6 trybów: Tutorial (Akademia), Klasyczny (+Własny), No-Guess,
   Saper Hex, Kostka 3D (topologia sześcianu), MECEPY SEKTOR (4 trudności).
   Zero emoji · Eksport globalny: window.MinesLogic
   ========================================================================== */
(function () {
  'use strict';

  function core() { return window.MinesCore; }

  // =========================================================================
  // 1. NAWIGACJA I TOPOLOGIA KOSTKI 3D, HEX ORAZ SIATKI 2D
  // =========================================================================
  const CUBE_NAV = Object.freeze({
    front:  { up: 'top',    down: 'bottom', left: 'left',  right: 'right' },
    right:  { up: 'top',    down: 'bottom', left: 'front', right: 'back'  },
    back:   { up: 'top',    down: 'bottom', left: 'right', right: 'left'  },
    left:   { up: 'top',    down: 'bottom', left: 'back',  right: 'front' },
    top:    { up: 'back',   down: 'front',  left: 'left',  right: 'right' },
    bottom: { up: 'front',  down: 'back',   left: 'left',  right: 'right' }
  });

  // Wektory bazowe 6 ścianek sześcianu [-1, 1]^3: normalna n, oś prawo u, oś dół v
  const CUBE_BASIS = Object.freeze({
    front:  { n: [0, 0, 1],  u: [1, 0, 0],  v: [0, -1, 0] },
    right:  { n: [1, 0, 0],  u: [0, 0, -1], v: [0, -1, 0] },
    back:   { n: [0, 0, -1], u: [-1, 0, 0], v: [0, -1, 0] },
    left:   { n: [-1, 0, 0], u: [0, 0, 1],  v: [0, -1, 0] },
    top:    { n: [0, 1, 0],  u: [1, 0, 0],  v: [0, 0, 1]  },
    bottom: { n: [0, -1, 0], u: [1, 0, 0],  v: [0, 0, -1] }
  });

  function buildRectNeighbors(rows, cols) {
    const out = Array.from({ length: rows * cols }, () => []);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const id = r * cols + c;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
              out[id].push(nr * cols + nc);
            }
          }
        }
      }
    }
    return out;
  }

  // Siatka sześciokątna odd-r (wiersze nieparzyste przesunięte o pół pola w prawo)
  function buildHexNeighbors(rows, cols) {
    const out = Array.from({ length: rows * cols }, () => []);
    const evenDirs = [[-1, -1], [-1, 0], [0, -1], [0, 1], [1, -1], [1, 0]];
    const oddDirs  = [[-1, 0],  [-1, 1], [0, -1], [0, 1], [1, 0],  [1, 1]];

    for (let r = 0; r < rows; r++) {
      const dirs = (r % 2 === 0) ? evenDirs : oddDirs;
      for (let c = 0; c < cols; c++) {
        const id = r * cols + c;
        for (let i = 0; i < dirs.length; i++) {
          const nr = r + dirs[i][0];
          const nc = c + dirs[i][1];
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
            out[id].push(nr * cols + nc);
          }
        }
      }
    }
    return out;
  }

  // Dokładna topologia 3D sześcianu:
  // Pola wewnątrz ścianki: 8 sąsiadów; na krawędzi: 8 (5 + 3 za krawędzią); w narożniku: 7 (3 + 2 + 2)
  function buildCubeNeighbors(size) {
    const faces = core().CUBE_FACES;
    const total = faces.length * size * size;
    const pts = new Array(total);
    const step = 2 / size;
    const limitSq = 2.05 * step * step;

    for (let fi = 0; fi < faces.length; fi++) {
      const basis = CUBE_BASIS[faces[fi].id];
      for (let r = 0; r < size; r++) {
        const t = ((2 * r + 1) / size) - 1;
        for (let c = 0; c < size; c++) {
          const s = ((2 * c + 1) / size) - 1;
          const id = fi * size * size + r * size + c;
          pts[id] = [
            basis.n[0] + s * basis.u[0] + t * basis.v[0],
            basis.n[1] + s * basis.u[1] + t * basis.v[1],
            basis.n[2] + s * basis.u[2] + t * basis.v[2]
          ];
        }
      }
    }

    const out = Array.from({ length: total }, () => []);
    for (let i = 0; i < total; i++) {
      const a = pts[i];
      for (let j = i + 1; j < total; j++) {
        const b = pts[j];
        const dx = a[0] - b[0];
        const dy = a[1] - b[1];
        const dz = a[2] - b[2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 <= limitSq) {
          out[i].push(j);
          out[j].push(i);
        }
      }
    }
    return out;
  }

  function rebuildTopology(st) {
    let neighMap;
    if (st.topology === 'hex') {
      neighMap = buildHexNeighbors(st.rows, st.cols);
    } else if (st.topology === 'cube') {
      neighMap = buildCubeNeighbors(st.cubeSize);
    } else {
      neighMap = buildRectNeighbors(st.rows, st.cols);
    }
    st.neighbors = neighMap;
    return st;
  }

  // =========================================================================
  // 2. PRESETY TRYBÓW I KONSTRUKCJA STANU GRY
  // =========================================================================
  function createEmptyCell(id, r, c, face = null) {
    return {
      id,
      r,
      c,
      face,
      mine: false,
      mineWeight: 0,
      value: 0,
      open: false,
      flag: false,
      question: false,
      exploded: false,
      disarmed: false,
      energy: false,
      energyClaimed: false,
      revealedMine: false,
      flared: false,
      sonarValue: null
    };
  }

  function resolveModeSpec(mode, option, custom, sectorNum = 1) {
    if (mode === 'tutorial') {
      if (option === 'patterns') return { topology: 'rect', rows: 7, cols: 8, mines: 7, preset: 'patterns' };
      if (option === 'exam')     return { topology: 'rect', rows: 8, cols: 8, mines: 10, preset: 'exam' };
      return { topology: 'rect', rows: 7, cols: 7, mines: 6, preset: 'basics' };
    }

    if (mode === 'classic') {
      if (option === 'easy')   return { topology: 'rect', rows: 9,  cols: 9,  mines: 10 };
      if (option === 'expert') return { topology: 'rect', rows: 16, cols: 30, mines: 99 };
      if (option === 'custom' && custom) {
        const cols = Math.max(6, Math.min(30, parseInt(custom.cols, 10) || 14));
        const rows = Math.max(6, Math.min(20, parseInt(custom.rows, 10) || 12));
        const maxM = Math.max(5, Math.floor(cols * rows * 0.45));
        const mines = Math.max(5, Math.min(maxM, parseInt(custom.mines, 10) || 26));
        return { topology: 'rect', rows, cols, mines };
      }
      return { topology: 'rect', rows: 16, cols: 16, mines: 40 };
    }

    if (mode === 'noguess') {
      if (option === 'g9')  return { topology: 'rect', rows: 9,  cols: 9,  mines: 12 };
      if (option === 'g24') return { topology: 'rect', rows: 16, cols: 24, mines: 72 };
      return { topology: 'rect', rows: 16, cols: 16, mines: 38 };
    }

    if (mode === 'hex') {
      if (option === 'small') return { topology: 'hex', rows: 8,  cols: 9,  mines: 12 };
      if (option === 'large') return { topology: 'hex', rows: 13, cols: 17, mines: 44 };
      return { topology: 'hex', rows: 11, cols: 13, mines: 26 };
    }

    if (mode === 'cube') {
      const sz = option === 'c3' ? 3 : (option === 'c5' ? 5 : 4);
      const mines = sz === 3 ? 9 : (sz === 5 ? 30 : 18);
      return { topology: 'cube', rows: sz, cols: sz, cubeSize: sz, mines };
    }

    // MECEPY SEKTOR
    const diff = core().SECTOR_DIFF_MAP.get(option) || core().SECTOR_DIFFS[1];
    const grow = Math.max(0, sectorNum - 1);
    const cols = Math.min(16, diff.size + Math.floor((grow + 1) / 2));
    const rows = Math.min(13, diff.size + Math.floor(grow / 2));
    const effDensity = Math.min(0.28, diff.density + grow * 0.011);
    const mines = Math.max(8, Math.min(Math.floor(rows * cols * 0.32), Math.round(rows * cols * effDensity)));
    const hasReinforced = sectorNum >= diff.reinforcedFrom && diff.reinforcedChance > 0;
    return {
      topology: 'rect',
      rows,
      cols,
      mines,
      diff,
      hasReinforced
    };
  }

  function buildCellsForSpec(spec) {
    const cells = [];
    if (spec.topology === 'cube') {
      const faces = core().CUBE_FACES;
      let id = 0;
      for (let fi = 0; fi < faces.length; fi++) {
        const fid = faces[fi].id;
        for (let r = 0; r < spec.cubeSize; r++) {
          for (let c = 0; c < spec.cubeSize; c++) {
            cells.push(createEmptyCell(id++, r, c, fid));
          }
        }
      }
    } else {
      let id = 0;
      for (let r = 0; r < spec.rows; r++) {
        for (let c = 0; c < spec.cols; c++) {
          cells.push(createEmptyCell(id++, r, c, null));
        }
      }
    }
    return cells;
  }

  function createGameState({ mode = 'classic', option = 'medium', seed = 10001, daily = false, custom = null, sectorCarry = null }) {
    const sectorNum = sectorCarry ? sectorCarry.sector : 1;
    const spec = resolveModeSpec(mode, option, custom, sectorNum);
    const cells = buildCellsForSpec(spec);

    const st = {
      mode,
      option,
      seed,
      daily: Boolean(daily),
      custom: custom ? Object.assign({}, custom) : null,
      topology: spec.topology,
      rows: spec.rows,
      cols: spec.cols,
      cubeSize: spec.cubeSize || 0,
      activeFace: spec.topology === 'cube' ? 'front' : null,
      minesCount: spec.mines,
      hasReinforced: Boolean(spec.hasReinforced),
      initialized: false,
      won: false,
      lost: false,
      score: sectorCarry ? sectorCarry.score : 0,
      moves: sectorCarry ? sectorCarry.moves : 0,
      streak: sectorCarry ? sectorCarry.streak : 0,
      threeBV: 0,
      cells,
      neighbors: null,
      // Pola specyficzne dla MECEPY SEKTOR
      sector: sectorNum,
      sectorDiff: mode === 'sector' ? (spec.diff ? spec.diff.id : 'tactic') : null,
      wallet: sectorCarry ? sectorCarry.wallet : (mode === 'sector' ? (option === 'scout' ? 120 : 60) : 0),
      inventory: sectorCarry ? Object.assign({}, sectorCarry.inventory) : {},
      armedGadget: null,
      buffs: sectorCarry ? Object.assign({}, sectorCarry.buffs) : {
        shields: (mode === 'sector' && option === 'scout') ? 1 : 0,
        overclockMoves: 0,
        safeJumps: 0,
        freezeSec: 0
      },
      // Pola specyficzne dla Tutoriala
      tutorialPreset: spec.preset || null,
      tutorialStartId: -1,
      inspectedId: -1
    };

    rebuildTopology(st);

    // W Tutorialu (Podstawy i Wzorce) układ min jest ściśle zaprojektowany od startu
    if (mode === 'tutorial' && (option === 'basics' || option === 'patterns')) {
      setupCuratedTutorialBoard(st, option);
    }

    return st;
  }

  function serializeState(st) {
    const copy = Object.assign({}, st);
    delete copy.neighbors; // rekonstruowane lekko przy odczycie
    return JSON.parse(JSON.stringify(copy));
  }

  function deserializeState(raw) {
    if (!raw || !Array.isArray(raw.cells)) return null;
    const st = JSON.parse(JSON.stringify(raw));
    rebuildTopology(st);
    return st;
  }

  // =========================================================================
  // 3. ROZMIESZCZANIE MIN, REKALKULACJA, 3BV I GENERATOR NO-GUESS
  // =========================================================================
  function recalculateValues(st) {
    let totalMines = 0;
    for (let i = 0; i < st.cells.length; i++) {
      const cell = st.cells[i];
      if (cell.mine) {
        if (!cell.mineWeight) cell.mineWeight = 1;
        totalMines += 1;
        cell.value = -1;
      } else {
        cell.mineWeight = 0;
        let sum = 0;
        const neigh = st.neighbors[i];
        for (let k = 0; k < neigh.length; k++) {
          const nb = st.cells[neigh[k]];
          if (nb.mine) sum += (nb.mineWeight || 1);
        }
        cell.value = sum;
      }
    }
    st.minesCount = totalMines;
  }

  // Turniejowe 3BV (Bechtel's Board Benchmark Value) — minimalna liczba kliknięć bez flag
  function calculate3BV(st) {
    const n = st.cells.length;
    const visited = new Uint8Array(n);
    let bv = 0;

    // 1. Każda spójna wyspa zer (wraz z otoczką liczb) = 1 kliknięcie
    for (let i = 0; i < n; i++) {
      const c = st.cells[i];
      if (c.mine || c.value !== 0 || visited[i]) continue;
      bv += 1;
      const q = [i];
      visited[i] = 1;
      while (q.length) {
        const cur = q.shift();
        const neigh = st.neighbors[cur];
        for (let k = 0; k < neigh.length; k++) {
          const nid = neigh[k];
          if (visited[nid] || st.cells[nid].mine) continue;
          visited[nid] = 1;
          if (st.cells[nid].value === 0) q.push(nid);
        }
      }
    }

    // 2. Każda pozostała liczba nieprzylegająca do żadnego zera = 1 kliknięcie
    for (let i = 0; i < n; i++) {
      if (!st.cells[i].mine && !visited[i]) bv += 1;
    }
    return Math.max(1, bv);
  }

  function setupCuratedTutorialBoard(st, preset) {
    const coords = preset === 'patterns'
      ? [
          // Górna ściana: 1-1 przy krawędziach + 1-2-1 w środku
          [0, 1], [0, 3], [0, 6],
          // Dolna ściana: 1-1 przy krawędziach + 1-2-2-1 w środku
          [6, 0], [6, 3], [6, 4], [6, 7]
        ]
      : [
          // Podstawy 7x7: czytelne rogi, pojedyncze dedukcje i Chording
          [0, 0], [0, 5], [1, 6], [5, 1], [6, 1], [5, 5]
        ];

    for (let i = 0; i < coords.length; i++) {
      const [r, c] = coords[i];
      const id = r * st.cols + c;
      if (st.cells[id]) {
        st.cells[id].mine = true;
        st.cells[id].mineWeight = 1;
      }
    }

    recalculateValues(st);
    st.initialized = true;
    st.threeBV = calculate3BV(st);
    st.tutorialStartId = 3 * st.cols + 3;
  }

  function buildCandidateMineMask(total, minesCount, excludedSet, rng) {
    const pool = [];
    for (let i = 0; i < total; i++) {
      if (!excludedSet.has(i)) pool.push(i);
    }
    // Fisher-Yates
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    const mask = new Uint8Array(total);
    const limit = Math.min(minesCount, pool.length);
    for (let i = 0; i < limit; i++) mask[pool[i]] = 1;
    return mask;
  }

  // Szybki symulator czystej dedukcji (reguły bazowe + porównania par i podzbiorów)
  function simulateLogicalSolve(neighbors, mask, startId) {
    const n = mask.length;
    const vals = new Int8Array(n);
    let safeTotal = 0;

    for (let i = 0; i < n; i++) {
      if (mask[i]) { vals[i] = -1; continue; }
      safeTotal++;
      let s = 0;
      const nb = neighbors[i];
      for (let k = 0; k < nb.length; k++) s += mask[nb[k]];
      vals[i] = s;
    }

    const open = new Uint8Array(n);
    const flag = new Uint8Array(n);
    let openedCount = 0;

    const openBfs = (id) => {
      if (open[id] || flag[id] || mask[id]) return;
      const q = [id];
      open[id] = 1;
      openedCount++;
      while (q.length) {
        const cur = q.shift();
        if (vals[cur] !== 0) continue;
        const nb = neighbors[cur];
        for (let k = 0; k < nb.length; k++) {
          const nid = nb[k];
          if (!open[nid] && !mask[nid]) {
            open[nid] = 1;
            openedCount++;
            if (vals[nid] === 0) q.push(nid);
          }
        }
      }
    };

    openBfs(startId);

    let guard = 0;
    while (openedCount < safeTotal && guard++ < 120) {
      let progress = false;
      const frontier = [];

      // Etap 1: reguły pojedynczego pola
      for (let i = 0; i < n; i++) {
        if (!open[i] || vals[i] <= 0) continue;
        const nb = neighbors[i];
        let flags = 0;
        const unk = [];
        for (let k = 0; k < nb.length; k++) {
          const nid = nb[k];
          if (flag[nid]) flags++;
          else if (!open[nid]) unk.push(nid);
        }
        if (!unk.length) continue;
        const rem = vals[i] - flags;
        if (rem === 0) {
          for (let k = 0; k < unk.length; k++) openBfs(unk[k]);
          progress = true;
        } else if (rem === unk.length) {
          for (let k = 0; k < unk.length; k++) flag[unk[k]] = 1;
          progress = true;
        } else {
          frontier.push({ id: i, rem, unk });
        }
      }

      if (progress) continue;

      // Etap 2: reguły porównania par sąsiadujących liczb (1-1, 1-2-1, 1-2-2-1)
      for (let a = 0; a < frontier.length && !progress; a++) {
        const fa = frontier[a];
        for (let b = a + 1; b < frontier.length && !progress; b++) {
          const fb = frontier[b];

          // Szybki test współdzielenia przynajmniej jednego pola
          let shared = 0;
          for (let x = 0; x < fa.unk.length; x++) {
            if (fb.unk.indexOf(fa.unk[x]) >= 0) { shared++; break; }
          }
          if (!shared) continue;

          const onlyA = [];
          const onlyB = [];
          for (let x = 0; x < fa.unk.length; x++) {
            if (fb.unk.indexOf(fa.unk[x]) < 0) onlyA.push(fa.unk[x]);
          }
          for (let y = 0; y < fb.unk.length; y++) {
            if (fa.unk.indexOf(fb.unk[y]) < 0) onlyB.push(fb.unk[y]);
          }

          if (!onlyA.length && !onlyB.length) continue;

          const diffBA = fb.rem - fa.rem;
          if (diffBA === onlyB.length) {
            for (let k = 0; k < onlyB.length; k++) flag[onlyB[k]] = 1;
            for (let k = 0; k < onlyA.length; k++) openBfs(onlyA[k]);
            progress = true;
          } else if (-diffBA === onlyA.length) {
            for (let k = 0; k < onlyA.length; k++) flag[onlyA[k]] = 1;
            for (let k = 0; k < onlyB.length; k++) openBfs(onlyB[k]);
            progress = true;
          }
        }
      }

      if (!progress) break;
    }

    return { solved: openedCount >= safeTotal, ratio: openedCount / Math.max(1, safeTotal) };
  }

  function placeMines(st, startId) {
    if (st.initialized) return;
    const total = st.cells.length;
    const rng = core().createRng((st.seed + st.sector * 3571 + startId * 17) >>> 0);

    // Wykluczamy pierwsze pole i jego sąsiadów, aby otwarcie zawsze dawało bezpieczną strefę (0)
    const excluded = new Set([startId]);
    const startNeigh = st.neighbors[startId] || [];
    if (total - (1 + startNeigh.length) >= st.minesCount) {
      for (let i = 0; i < startNeigh.length; i++) excluded.add(startNeigh[i]);
    }

    const needNoGuess = st.mode === 'noguess' || (st.mode === 'tutorial' && st.option === 'exam');
    let bestMask = null;

    if (needNoGuess) {
      const maxAttempts = total > 280 ? 55 : 75;
      let bestRatio = -1;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const cand = buildCandidateMineMask(total, st.minesCount, excluded, rng);
        const sim = simulateLogicalSolve(st.neighbors, cand, startId);
        if (sim.solved) {
          bestMask = cand;
          break;
        }
        if (sim.ratio > bestRatio) {
          bestRatio = sim.ratio;
          bestMask = cand;
        }
      }
    } else {
      bestMask = buildCandidateMineMask(total, st.minesCount, excluded, rng);
    }

    const diffCfg = st.mode === 'sector'
      ? (core().SECTOR_DIFF_MAP.get(st.sectorDiff) || core().SECTOR_DIFFS[1])
      : null;

    let actualReinforced = false;
    for (let i = 0; i < total; i++) {
      const c = st.cells[i];
      if (bestMask[i]) {
        c.mine = true;
        const makeHeavy = Boolean(
          st.hasReinforced &&
          diffCfg &&
          rng() < diffCfg.reinforcedChance
        );
        c.mineWeight = makeHeavy ? 2 : 1;
        if (makeHeavy) actualReinforced = true;
      } else {
        c.mine = false;
        c.mineWeight = 0;
      }
    }
    st.hasReinforced = actualReinforced;

    // W MECEPY SEKTOR dodajemy 2-3 Ogniwa Energii na bezpiecznych polach poza strefą startową
    if (st.mode === 'sector') {
      const safePool = [];
      for (let i = 0; i < total; i++) {
        if (!st.cells[i].mine && !excluded.has(i)) safePool.push(i);
      }
      const energyCount = Math.min(3, Math.max(2, Math.floor(st.sector / 2) + 2));
      for (let e = 0; e < energyCount && safePool.length > 0; e++) {
        const pickIdx = Math.floor(rng() * safePool.length);
        const cid = safePool.splice(pickIdx, 1)[0];
        st.cells[cid].energy = true;
      }
    }

    recalculateValues(st);
    st.initialized = true;
    st.threeBV = calculate3BV(st);
  }

  // =========================================================================
  // 4. AKCJE PODSTAWOWE: ODKRYWANIE, FLAGOWANIE, CHORDING I WYGRANA
  // =========================================================================
  function getRemainingMines(st) {
    let flagged = 0;
    for (let i = 0; i < st.cells.length; i++) {
      if (st.cells[i].flag) flagged++;
    }
    return st.minesCount - flagged;
  }

  function getProgressStats(st) {
    let totalSafe = 0;
    let openedSafe = 0;
    for (let i = 0; i < st.cells.length; i++) {
      if (!st.cells[i].mine) {
        totalSafe++;
        if (st.cells[i].open) openedSafe++;
      }
    }
    return {
      totalSafe,
      openedSafe,
      remainingSafe: totalSafe - openedSafe,
      pct: totalSafe > 0 ? Math.round((openedSafe / totalSafe) * 100) : 0
    };
  }

  function getCubeFaceSummary(st) {
    if (st.topology !== 'cube') return [];
    const faces = core().CUBE_FACES;
    const perFace = st.cubeSize * st.cubeSize;
    return faces.map((f, fi) => {
      let hiddenSafe = 0;
      let flags = 0;
      let hidden = 0;
      const start = fi * perFace;
      for (let i = start; i < start + perFace; i++) {
        const c = st.cells[i];
        if (!c.open) {
          hidden++;
          if (!c.mine) hiddenSafe++;
        }
        if (c.flag) flags++;
      }
      return {
        id: f.id,
        name: f.name,
        short: f.short,
        color: f.color,
        hidden,
        hiddenSafe,
        flags,
        cleared: st.initialized && hiddenSafe === 0
      };
    });
  }

  function checkWin(st) {
    if (!st.initialized || st.lost) return false;
    for (let i = 0; i < st.cells.length; i++) {
      if (!st.cells[i].mine && !st.cells[i].open) return false;
    }
    // Automatycznie oflaguj wszystkie pozostałe miny po oczyszczeniu planszy
    for (let i = 0; i < st.cells.length; i++) {
      if (st.cells[i].mine) {
        st.cells[i].flag = true;
        st.cells[i].question = false;
      }
    }
    return true;
  }

  function awardCleanTerrainPoints(st, openedCount, energyCount, isChord) {
    if (openedCount <= 0) return { scoreGain: 0, walletGain: 0 };

    if (st.mode !== 'sector') {
      const base = openedCount * 10 + (openedCount >= 6 ? 25 : 0) + (isChord ? 15 : 0);
      st.score += base;
      return { scoreGain: base, walletGain: 0 };
    }

    const diff = core().SECTOR_DIFF_MAP.get(st.sectorDiff) || core().SECTOR_DIFFS[1];
    const overclockMult = st.buffs.overclockMoves > 0 ? 2 : 1;
    if (st.buffs.overclockMoves > 0) st.buffs.overclockMoves -= 1;

    const cascadeBonus = openedCount >= 5 ? Math.round(openedCount * 3.5) : 0;
    const chordBonus = isChord ? 18 : 0;
    const energyBonus = energyCount * 55;
    const streakMult = 1 + Math.min(0.6, st.streak * 0.03);

    const walletGain = Math.round((openedCount * 9 + cascadeBonus + chordBonus + energyBonus) * diff.rewardMult * overclockMult);
    const scoreGain = Math.round(walletGain * streakMult * (1 + (st.sector - 1) * 0.15));

    st.wallet += walletGain;
    st.score += scoreGain;
    st.streak += 1;
    return { scoreGain, walletGain };
  }

  function openFloodFrom(st, startId) {
    const opened = [];
    let energyHits = 0;
    const q = [startId];
    const start = st.cells[startId];

    if (start.open || start.mine) return { opened, energyHits };
    start.open = true;
    start.flag = false;
    start.question = false;
    start.flared = false;
    start.sonarValue = null;
    opened.push(startId);
    if (start.energy && !start.energyClaimed) {
      start.energyClaimed = true;
      energyHits++;
    }

    while (q.length) {
      const curId = q.shift();
      const cur = st.cells[curId];
      if (cur.value !== 0) continue;
      const neigh = st.neighbors[curId];
      for (let k = 0; k < neigh.length; k++) {
        const nid = neigh[k];
        const nb = st.cells[nid];
        if (nb.open || nb.mine || nb.flag) continue;
        nb.open = true;
        nb.question = false;
        nb.flared = false;
        nb.sonarValue = null;
        opened.push(nid);
        if (nb.energy && !nb.energyClaimed) {
          nb.energyClaimed = true;
          energyHits++;
        }
        if (nb.value === 0) q.push(nid);
      }
    }
    return { opened, energyHits };
  }

  function relocateMineForSafeJump(st, cellId) {
    const src = st.cells[cellId];
    const candidates = [];
    for (let i = 0; i < st.cells.length; i++) {
      const c = st.cells[i];
      if (i !== cellId && !c.open && !c.mine) candidates.push(i);
    }
    if (!candidates.length) {
      src.mine = false;
      src.mineWeight = 0;
      src.disarmed = true;
      recalculateValues(st);
      return true;
    }
    // Wybierz pole możliwie z dala od otwartych liczb
    candidates.sort((a, b) => {
      const oa = st.neighbors[a].filter((nid) => st.cells[nid].open).length;
      const ob = st.neighbors[b].filter((nid) => st.cells[nid].open).length;
      return oa - ob;
    });
    const dst = st.cells[candidates[0]];
    dst.mine = true;
    dst.mineWeight = src.mineWeight || 1;
    src.mine = false;
    src.mineWeight = 0;
    recalculateValues(st);
    return true;
  }

  function revealCell(st, cellId, opts = {}) {
    if (st.won || st.lost) return { ok: false };
    const cell = st.cells[cellId];
    if (!cell || cell.flag) return { ok: false };

    // Kliknięcie na już odkrytą liczbę -> próba Chordingu
    if (cell.open) {
      if (cell.value > 0 && !opts.noChord) {
        return chordCell(st, cellId);
      }
      return { ok: false };
    }

    if (!st.initialized) {
      placeMines(st, cellId);
    }

    // Buff: Bezpieczny Skok (Blanket)
    if (cell.mine && st.buffs.safeJumps > 0) {
      st.buffs.safeJumps -= 1;
      relocateMineForSafeJump(st, cellId);
      const flood = openFloodFrom(st, cellId);
      st.moves += 1;
      const pts = awardCleanTerrainPoints(st, flood.opened.length, flood.energyHits, false);
      const cleared = checkWin(st);
      return buildRevealResult(st, flood, pts, cleared, {
        toast: 'Bezpieczny Skok aktywowany — mina została przeniesiona!'
      });
    }

    // Trafienie w minę
    if (cell.mine) {
      // Buff: Tarcza Reaktywna
      if (st.buffs.shields > 0) {
        st.buffs.shields -= 1;
        cell.mine = false;
        cell.mineWeight = 0;
        cell.disarmed = true;
        cell.open = true;
        cell.flag = false;
        cell.question = false;
        st.streak = 0;
        st.moves += 1;
        recalculateValues(st);
        const cleared = checkWin(st);
        return buildRevealResult(st, { opened: [cellId], energyHits: 0 }, { scoreGain: 0, walletGain: 0 }, cleared, {
          shieldUsed: true,
          sound: 'flag',
          toast: 'Tarcza Reaktywna pochłonęła wybuch i rozbroiła minę!'
        });
      }

      // Eksplozja
      cell.open = true;
      cell.exploded = true;
      st.lost = true;
      st.moves += 1;
      for (let i = 0; i < st.cells.length; i++) {
        if (st.cells[i].mine && !st.cells[i].flag) st.cells[i].open = true;
      }
      return { ok: true, lost: true, sound: 'lose', explodedId: cellId };
    }

    // Standardowe bezpieczne odkrycie
    const flood = openFloodFrom(st, cellId);
    st.moves += 1;
    const pts = awardCleanTerrainPoints(st, flood.opened.length, flood.energyHits, false);
    const cleared = checkWin(st);
    return buildRevealResult(st, flood, pts, cleared, {});
  }

  function buildRevealResult(st, flood, pts, cleared, extra) {
    let sectorCleared = false;
    let toast = extra.toast || '';

    if (flood.energyHits > 0 && !toast) {
      toast = `Zebrano Ogniwo Energii (+${flood.energyHits * 55} pkt do portfela)!`;
    }

    if (cleared) {
      if (st.mode === 'sector') {
        sectorCleared = true;
        const diff = core().SECTOR_DIFF_MAP.get(st.sectorDiff) || core().SECTOR_DIFFS[1];
        const bonusWallet = Math.round((135 + st.sector * 35) * diff.rewardMult);
        const bonusScore = Math.round((300 + st.sector * 120) * diff.rewardMult);
        st.wallet += bonusWallet;
        st.score += bonusScore;
        toast = `Sektor #${st.sector} oczyszczony! Premia: +${bonusWallet} pkt na gadżety.`;
      } else {
        st.won = true;
        st.score += Math.max(100, st.threeBV * 15);
      }
    }

    return Object.assign({
      ok: true,
      opened: flood.opened,
      energyHits: flood.energyHits,
      scoreGain: pts.scoreGain,
      walletGain: pts.walletGain,
      won: st.won,
      sectorCleared,
      sound: extra.sound || (cleared ? 'win' : (flood.opened.length >= 4 ? 'combo' : 'tile')),
      comboStep: Math.min(10, Math.max(2, Math.floor(flood.opened.length / 2))),
      toast
    }, extra);
  }

  function flagCell(st, cellId, allowQuestion = true) {
    if (st.won || st.lost) return { ok: false };
    const cell = st.cells[cellId];
    if (!cell || cell.open) return { ok: false };

    if (!cell.flag && !cell.question) {
      cell.flag = true;
      return { ok: true, placed: true, state: 'flag', sound: 'flag' };
    }
    if (cell.flag) {
      cell.flag = false;
      if (allowQuestion) {
        cell.question = true;
        return { ok: true, placed: false, state: 'question', sound: 'click' };
      }
      return { ok: true, placed: false, state: 'none', sound: 'flag' };
    }
    cell.question = false;
    return { ok: true, placed: false, state: 'none', sound: 'click' };
  }

  function chordCell(st, cellId) {
    if (st.won || st.lost || !st.initialized) return { ok: false };
    const cell = st.cells[cellId];
    if (!cell || !cell.open || cell.value <= 0) return { ok: false };

    const neigh = st.neighbors[cellId];
    let flagSum = 0;
    const toOpen = [];
    for (let k = 0; k < neigh.length; k++) {
      const nb = st.cells[neigh[k]];
      if (nb.flag) flagSum += (st.hasReinforced && nb.mine ? nb.mineWeight : 1);
      else if (!nb.open) toOpen.push(nb.id);
    }

    if (flagSum !== cell.value || !toOpen.length) {
      return { ok: false, reason: 'incomplete' };
    }

    const totalOpened = [];
    let totalEnergy = 0;
    let shieldUsed = false;

    for (let i = 0; i < toOpen.length; i++) {
      const nid = toOpen[i];
      if (st.cells[nid].open || st.cells[nid].flag) continue;
      const res = revealCell(st, nid, { noChord: true });
      if (!res.ok) continue;
      if (res.lost) return res;
      if (res.shieldUsed) shieldUsed = true;
      if (res.opened) totalOpened.push(...res.opened);
      if (res.energyHits) totalEnergy += res.energyHits;
      if (res.won || res.sectorCleared) return res;
    }

    if (!totalOpened.length) return { ok: false };
    // Mały bonus za udany Chording
    const bonus = awardCleanTerrainPoints(st, 0, 0, true);
    return {
      ok: true,
      chorded: true,
      opened: totalOpened,
      energyHits: totalEnergy,
      shieldUsed,
      scoreGain: bonus.scoreGain,
      walletGain: bonus.walletGain,
      sound: 'combo',
      comboStep: Math.min(10, 3 + Math.floor(totalOpened.length / 2))
    };
  }

  // =========================================================================
  // 5. SOLVER LOGICZNY I AI DORADCA POMOCY (WSZYSTKIE 6 TRYBÓW)
  // =========================================================================
  function analyzeFrontier(st) {
    const frontier = [];
    for (let i = 0; i < st.cells.length; i++) {
      const cell = st.cells[i];
      if (!cell.open || cell.value <= 0) continue;
      const nb = st.neighbors[i];
      let flags = 0;
      const unk = [];
      for (let k = 0; k < nb.length; k++) {
        const nc = st.cells[nb[k]];
        if (nc.flag) flags += (st.hasReinforced && nc.mine ? nc.mineWeight : 1);
        else if (!nc.open) unk.push(nc.id);
      }
      if (unk.length > 0) {
        frontier.push({ id: i, cell, rem: cell.value - flags, unk, flags });
      }
    }
    return frontier;
  }

  function findHint(st) {
    if (st.won || st.lost) return null;

    // Przed pierwszym kliknięciem
    if (!st.initialized) {
      const midId = st.topology === 'cube'
        ? Math.floor(st.cubeSize / 2) * st.cubeSize + Math.floor(st.cubeSize / 2)
        : Math.floor(st.rows / 2) * st.cols + Math.floor(st.cols / 2);
      return {
        action: 'reveal',
        targetId: midId,
        face: st.cells[midId].face,
        clueIds: [],
        reason: 'Pierwszy ruch jest zawsze bezpieczny — zacznij w centrum planszy, aby otworzyć dużą strefę.'
      };
    }

    // Jeśli gracz postawił błędną flagę, wskaż ją najpierw
    for (let i = 0; i < st.cells.length; i++) {
      const c = st.cells[i];
      if (c.flag && !c.mine) {
        return {
          action: 'flag',
          targetId: i,
          face: c.face,
          clueIds: [],
          reason: 'Ta flaga stoi na bezpiecznym polu — zdejmij ją, ponieważ blokuje dalszą dedukcję.'
        };
      }
    }

    const frontier = analyzeFrontier(st);

    // 1. Reguła pojedynczego pola: Chording / pewne bezpieczne pole (rem === 0)
    for (let i = 0; i < frontier.length; i++) {
      const f = frontier[i];
      if (f.rem === 0) {
        return {
          action: f.unk.length > 1 ? 'chord' : 'reveal',
          targetId: f.unk.length > 1 ? f.id : f.unk[0],
          revealId: f.unk[0],
          face: st.cells[f.id].face,
          clueIds: [f.id],
          reason: `Pole z liczbą ${f.cell.value} ma już komplet ${f.cell.value} flag wokół — pozostałe sąsiednie pola są w 100% bezpieczne.`
        };
      }
    }

    // 2. Reguła pojedynczego pola: pewna flaga (rem === unk.length, gdy brak wzmocnionych min)
    if (!st.hasReinforced) {
      for (let i = 0; i < frontier.length; i++) {
        const f = frontier[i];
        if (f.rem === f.unk.length) {
          const tid = f.unk[0];
          return {
            action: 'flag',
            targetId: tid,
            face: st.cells[tid].face,
            clueIds: [f.id],
            reason: `Liczba ${f.cell.value} potrzebuje jeszcze ${f.rem} min i ma dokładnie tyle zakrytych sąsiadów — to pole musi być miną.`
          };
        }
      }

      // 3. Reguła par i podzbiorów (1-1, 1-2-1, 1-2-2-1)
      for (let a = 0; a < frontier.length; a++) {
        const fa = frontier[a];
        for (let b = a + 1; b < frontier.length; b++) {
          const fb = frontier[b];
          let shared = false;
          for (let x = 0; x < fa.unk.length; x++) {
            if (fb.unk.indexOf(fa.unk[x]) >= 0) { shared = true; break; }
          }
          if (!shared) continue;

          const onlyA = fa.unk.filter((id) => fb.unk.indexOf(id) < 0);
          const onlyB = fb.unk.filter((id) => fa.unk.indexOf(id) < 0);
          if (!onlyA.length && !onlyB.length) continue;

          const diffBA = fb.rem - fa.rem;
          if (diffBA === onlyB.length && (onlyA.length > 0 || onlyB.length > 0)) {
            if (onlyA.length > 0) {
              const tid = onlyA[0];
              return {
                action: 'reveal',
                targetId: tid,
                face: st.cells[tid].face,
                clueIds: [fa.id, fb.id],
                reason: `Porównanie sąsiednich liczb (${fa.cell.value} i ${fb.cell.value}): wszystkie brakujące miny mieszczą się w ich części wspólnej, więc to pole jest bezpieczne.`
              };
            }
            const tid = onlyB[0];
            return {
              action: 'flag',
              targetId: tid,
              face: st.cells[tid].face,
              clueIds: [fa.id, fb.id],
              reason: `Wzorzec par (${fa.cell.value} i ${fb.cell.value}): różnica min wymusza obecność miny dokładnie na tym polu.`
            };
          }

          if (-diffBA === onlyA.length && (onlyA.length > 0 || onlyB.length > 0)) {
            if (onlyB.length > 0) {
              const tid = onlyB[0];
              return {
                action: 'reveal',
                targetId: tid,
                face: st.cells[tid].face,
                clueIds: [fa.id, fb.id],
                reason: `Porównanie sąsiednich liczb (${fa.cell.value} i ${fb.cell.value}): brakujące miny leżą po stronie drugiej liczby, więc to pole jest w 100% bezpieczne.`
              };
            }
            const tid = onlyA[0];
            return {
              action: 'flag',
              targetId: tid,
              face: st.cells[tid].face,
              clueIds: [fa.id, fb.id],
              reason: `Wzorzec par (${fa.cell.value} i ${fb.cell.value}): układ sąsiednich pól narzuca minę na tym polu.`
            };
          }
        }
      }
    }

    // 4. Fallback (np. klasyk 50/50 lub tryb ze wzmocnionymi minami): wskaż pewne bezpieczne pole na granicy
    const safeFrontier = [];
    for (let i = 0; i < frontier.length; i++) {
      for (let k = 0; k < frontier[i].unk.length; k++) {
        const cid = frontier[i].unk[k];
        if (!st.cells[cid].mine) safeFrontier.push(cid);
      }
    }
    if (safeFrontier.length > 0) {
      const tid = safeFrontier[0];
      return {
        action: 'reveal',
        targetId: tid,
        face: st.cells[tid].face,
        clueIds: [],
        reason: 'Skaner taktyczny AI wyznaczył bezpieczne pole do przełamania trudnego układu.'
      };
    }

    // Ostateczność: dowolne nieodkryte bezpieczne pole
    for (let i = 0; i < st.cells.length; i++) {
      if (!st.cells[i].open && !st.cells[i].mine) {
        return {
          action: 'reveal',
          targetId: i,
          face: st.cells[i].face,
          clueIds: [],
          reason: 'Skaner AI wskazuje kolejne bezpieczne pole do odkrycia.'
        };
      }
    }
    return null;
  }

  // =========================================================================
  // 6. AKADEMIA SAPERA (TUTORIAL NA ŻYWO + INSPEKTOR CYFR)
  // =========================================================================
  function getTutorialStep(st) {
    if (st.mode !== 'tutorial') return null;

    if (st.won) {
      const nextHint = st.option === 'basics'
        ? 'Świetna robota! Znasz już podstawy, flagowanie i Chording — teraz sprawdź lekcję „Wzorce”.'
        : (st.option === 'patterns'
            ? 'Zaliczyłeś wzorce 1-1, 1-2-1 i 1-2-2-1! Czas na „Egzamin” lub klasycznego Sapera.'
            : 'Egzamin zdany bezbłędnie! Możesz śmiało wejść w Klasyka, Kostkę 3D albo MECEPY SEKTOR.');
      return {
        stageLabel: 'Lekcja ukończona',
        title: 'Gratulacje — plansza odminowana!',
        explanation: nextHint,
        action: 'done',
        targetId: -1,
        clueIds: [],
        progressPct: 100
      };
    }

    const prog = getProgressStats(st);

    // Krok 1: Pierwsze otwarcie w środku planszy
    if (!st.initialized || prog.openedSafe === 0) {
      const startId = st.tutorialStartId >= 0 ? st.tutorialStartId : (Math.floor(st.rows / 2) * st.cols + Math.floor(st.cols / 2));
      return {
        stageLabel: st.option === 'patterns' ? 'Lekcja Wzorców · Krok 1' : (st.option === 'exam' ? 'Egzamin · Start' : 'Lekcja Podstaw · Krok 1'),
        title: 'Wykonaj bezpieczne otwarcie',
        explanation: 'Kliknij podświetlone na zielono środkowe pole. Pierwszy ruch w Saperze jest zawsze bezpieczny i odsłania pustą strefę (0) wraz z otaczającymi ją cyframi.',
        action: 'reveal',
        targetId: startId,
        clueIds: [],
        progressPct: 0
      };
    }

    // Dalsze kroki wyznaczane na żywo przez solver logiczny
    const hint = findHint(st);
    if (!hint) return null;

    let title = 'Kolejny ruch logiczny';
    let stageLabel = `Postęp lekcji: ${prog.pct}%`;
    let explanation = hint.reason;

    if (hint.action === 'flag') {
      const isWrongFlag = st.cells[hint.targetId].flag;
      title = isWrongFlag ? 'Zdejmij błędną flagę' : 'Oznacz pewną minę flagą (PPM / tryb Flaga)';
      if (!isWrongFlag && hint.clueIds.length === 1) {
        const clue = st.cells[hint.clueIds[0]];
        explanation = `Spójrz na podświetloną na złoto cyfrę ${clue.value}. Dotyka ona dokładnie tylu zakrytych pól, ile brakuje jej min — dlatego czerwone pole na 100% kryje minę. Postaw na nim flagę (prawy klik lub przełącznik Flaga).`;
      } else if (!isWrongFlag && hint.clueIds.length === 2) {
        const c1 = st.cells[hint.clueIds[0]];
        const c2 = st.cells[hint.clueIds[1]];
        explanation = `Wzorzec sąsiednich liczb (${c1.value} i ${c2.value} podświetlone na złoto): porównując ich wspólne zakryte pola, jedynym możliwym miejscem na nadmiarową minę jest czerwone pole. Oflaguj je.`;
      }
    } else if (hint.action === 'chord') {
      const clue = st.cells[hint.targetId];
      title = 'Użyj Chordingu (kliknij bezpośrednio w cyfrę)';
      explanation = `Podświetlona cyfra ${clue.value} ma już wokół siebie komplet ${clue.value} flag. Kliknij lewym przyciskiem prosto w tę cyfrę, aby jednym ruchem bezpiecznie otworzyć wszystkie pozostałe sąsiednie pola.`;
    } else if (hint.action === 'reveal') {
      if (hint.clueIds.length === 1) {
        const clue = st.cells[hint.clueIds[0]];
        title = 'Odkryj bezpieczne pole';
        explanation = `Cyfra ${clue.value} (złota) ma już oznaczone wszystkie swoje miny. Zielone pole obok niej jest w 100% bezpieczne — kliknij je, aby je odkryć.`;
      } else if (hint.clueIds.length === 2) {
        const c1 = st.cells[hint.clueIds[0]];
        const c2 = st.cells[hint.clueIds[1]];
        title = 'Rozwiąż wzorzec logiczny (bezpieczne pole)';
        explanation = `Porównaj dwie złote liczby (${c1.value} i ${c2.value}): wszystkie brakujące miny dla ${c1.value} muszą leżeć w polach widocznych również dla ${c2.value}, więc zielone pole na zewnątrz jest na 100% czyste!`;
      }
    }

    return {
      stageLabel,
      title,
      explanation,
      action: hint.action,
      targetId: hint.targetId,
      clueIds: hint.clueIds || [],
      progressPct: prog.pct
    };
  }

  function inspectCell(st, cellId) {
    const c = st.cells[cellId];
    if (!c) return '';
    if (!c.open) {
      if (c.flag) return 'Pole oznaczone flagą jako mina. Kliknij prawym (lub w trybie Flaga), aby zdjąć flagę.';
      return 'Zakryte pole — może być bezpieczne lub kryć minę. Sprawdź sąsiednie cyfry, zanim klikniesz.';
    }
    if (c.value === 0) {
      return 'Puste pole (0) oznacza brak jakichkolwiek min na wszystkich sąsiednich polach — dlatego automatycznie odsłania sąsiadów.';
    }
    const nb = st.neighbors[cellId];
    let flags = 0;
    let hidden = 0;
    for (let k = 0; k < nb.length; k++) {
      if (st.cells[nb[k]].flag) flags++;
      else if (!st.cells[nb[k]].open) hidden++;
    }
    const rem = c.value - flags;
    if (rem === 0 && hidden > 0) {
      return `Cyfra ${c.value}: wszystkie ${c.value} miny wokół są już oflagowane. Kliknij w tę cyfrę (Chording), aby bezpiecznie otworzyć pozostałe ${hidden} zakryte pola.`;
    }
    if (rem > 0 && rem === hidden) {
      return `Cyfra ${c.value}: brakuje jeszcze ${rem} min i zostało dokładnie ${hidden} zakrytych sąsiadów — każdy z nich to pewna mina.`;
    }
    if (rem === 0 && hidden === 0) {
      return `Cyfra ${c.value}: sektor wokół tego pola jest całkowicie rozwiązany.`;
    }
    return `Cyfra ${c.value}: informuje o ${c.value} minach na sąsiednich polach. Stoi już ${flags} flag, więc w ${hidden} zakrytych polach obok ukrywa się jeszcze ${rem} min.`;
  }

  // =========================================================================
  // 7. EKONOMIA MECEPY SEKTOR: SKLEP, 12 GADŻETÓW I KOLEJNE SEKTORY
  // =========================================================================
  function buyGadget(st, gadgetId) {
    if (st.mode !== 'sector' || st.lost) return { ok: false };
    const cfg = core().GADGET_MAP.get(gadgetId);
    if (!cfg) return { ok: false };
    const price = core().getGadgetPrice(gadgetId, st.sectorDiff);
    if (st.wallet < price) {
      return { ok: false, reason: `Za mało punktów! Potrzebujesz ${price} pkt (masz ${st.wallet} pkt).` };
    }
    st.wallet -= price;
    st.inventory[gadgetId] = (st.inventory[gadgetId] || 0) + 1;
    return { ok: true, price, gadget: cfg, sound: 'combo', toast: `Kupiono: ${cfg.name} (jednorazowy).` };
  }

  function consumeGadgetFromInv(st, gadgetId) {
    const qty = st.inventory[gadgetId] || 0;
    if (qty <= 0) return false;
    if (qty === 1) delete st.inventory[gadgetId];
    else st.inventory[gadgetId] = qty - 1;
    st.armedGadget = null;
    return true;
  }

  function useGadget(st, gadgetId, targetId = -1) {
    if (st.mode !== 'sector' || st.lost) return { ok: false };
    const cfg = core().GADGET_MAP.get(gadgetId);
    if (!cfg || !(st.inventory[gadgetId] > 0)) return { ok: false, reason: 'Brak tego gadżetu w ekwipunku.' };

    // Gadżety wymagające wskazania pola -> jeśli brak targetId, uzbrój gadżet
    if (cfg.target === 'cell' && targetId < 0) {
      st.armedGadget = st.armedGadget === gadgetId ? null : gadgetId;
      return { ok: true, armed: st.armedGadget, sound: 'click', toast: st.armedGadget ? `Wskaż pole na planszy dla: ${cfg.name}.` : 'Anulowano celowanie gadżetem.' };
    }

    // Jeśli plansza jeszcze nie zainicjalizowana, zainicjalizuj bezpiecznie przed użyciem gadżetu
    if (!st.initialized) {
      const initAt = targetId >= 0 ? targetId : Math.floor(st.cells.length / 2);
      placeMines(st, initAt);
    }

    switch (gadgetId) {
      case 'shield':
        consumeGadgetFromInv(st, gadgetId);
        st.buffs.shields += 1;
        return { ok: true, sound: 'flag', toast: `Tarcza Reaktywna aktywna (ładunki: ${st.buffs.shields}).` };

      case 'anchor':
        consumeGadgetFromInv(st, gadgetId);
        st.buffs.freezeSec += 25;
        return { ok: true, sound: 'flag', toast: 'Kotwica Czasu: stoper zamrożony na 25 sekund.' };

      case 'overclock':
        consumeGadgetFromInv(st, gadgetId);
        st.buffs.overclockMoves += 12;
        return { ok: true, sound: 'combo', comboStep: 6, toast: 'Overclock x2: podwójne punkty przez 12 ruchów!' };

      case 'blanket':
        consumeGadgetFromInv(st, gadgetId);
        st.buffs.safeJumps += 1;
        return { ok: true, sound: 'flag', toast: 'Bezpieczny Skok uzbrojony — następne kliknięcie nie trafi w minę.' };

      case 'impulse': {
        const hiddenMines = st.cells.filter((c) => c.mine && !c.flag && !c.open && !c.revealedMine);
        if (!hiddenMines.length) return { ok: false, reason: 'Wszystkie miny są już oznaczone lub wykryte.' };
        consumeGadgetFromInv(st, gadgetId);
        const rng = core().createRng((st.seed + st.moves * 41 + st.wallet) >>> 0);
        let marked = 0;
        for (let k = 0; k < 3 && hiddenMines.length > 0; k++) {
          const idx = Math.floor(rng() * hiddenMines.length);
          const m = hiddenMines.splice(idx, 1)[0];
          m.revealedMine = true;
          marked++;
        }
        return { ok: true, sound: 'combo', comboStep: 5, toast: `Wykrywacz Min podświetlił ${marked} ukryte miny!` };
      }

      case 'magnet': {
        const frontier = analyzeFrontier(st);
        let placed = 0;
        for (let i = 0; i < frontier.length; i++) {
          const f = frontier[i];
          if (!st.hasReinforced && f.rem === f.unk.length) {
            for (let k = 0; k < f.unk.length; k++) {
              const c = st.cells[f.unk[k]];
              if (!c.flag && !c.open) {
                c.flag = true;
                c.question = false;
                placed++;
              }
            }
          } else if (st.hasReinforced) {
            // W trybie ze wzmocnionymi minami oflaguj pewne miny na granicy
            for (let k = 0; k < f.unk.length; k++) {
              const c = st.cells[f.unk[k]];
              if (c.mine && !c.flag && placed < 4) {
                c.flag = true;
                c.question = false;
                placed++;
              }
            }
          }
        }
        if (placed === 0) return { ok: false, reason: 'Magnes Flag nie znalazł teraz żadnych pewnych pól do oflagowania.' };
        consumeGadgetFromInv(st, gadgetId);
        return { ok: true, sound: 'flag', toast: `Magnes Flag oznaczył automatycznie ${placed} pewnych min!` };
      }

      case 'flare': {
        consumeGadgetFromInv(st, gadgetId);
        let lit = 0;
        for (let i = 0; i < st.cells.length; i++) {
          const c = st.cells[i];
          c.question = false;
          c.flared = false;
          if (!c.open && !c.flag) {
            const hasNum = st.neighbors[i].some((nid) => st.cells[nid].open && st.cells[nid].value > 0);
            if (hasNum) {
              c.flared = true;
              lit++;
            }
          }
        }
        return { ok: true, sound: 'tile', toast: `Flara Terenu oczyściła znaki ? i podświetliła ${lit} pól granicznych.` };
      }

      case 'radar': {
        const target = st.cells[targetId];
        if (!target) return { ok: false };
        consumeGadgetFromInv(st, gadgetId);
        const area = [targetId, ...st.neighbors[targetId]];
        let openedCnt = 0;
        let flaggedCnt = 0;
        let energyCnt = 0;

        for (let i = 0; i < area.length; i++) {
          const c = st.cells[area[i]];
          if (c.mine) {
            if (!c.flag) { c.flag = true; c.question = false; flaggedCnt++; }
          } else if (!c.open) {
            const f = openFloodFrom(st, c.id);
            openedCnt += f.opened.length;
            energyCnt += f.energyHits;
          }
        }
        const pts = awardCleanTerrainPoints(st, openedCnt, energyCnt, false);
        const cleared = checkWin(st);
        return buildRevealResult(st, { opened: new Array(openedCnt), energyHits: energyCnt }, pts, cleared, {
          sound: 'combo',
          comboStep: 7,
          toast: `Skaner 3x3: odkryto ${openedCnt} pól i oflagowano ${flaggedCnt} min.`
        });
      }

      case 'drone': {
        const target = st.cells[targetId];
        if (!target) return { ok: false };
        consumeGadgetFromInv(st, gadgetId);
        let openedCnt = 0;
        let energyCnt = 0;
        const row = target.r;
        for (let col = 0; col < st.cols; col++) {
          const cid = row * st.cols + col;
          const c = st.cells[cid];
          if (c && !c.mine && !c.open && !c.flag) {
            const f = openFloodFrom(st, cid);
            openedCnt += f.opened.length;
            energyCnt += f.energyHits;
          }
        }
        const pts = awardCleanTerrainPoints(st, openedCnt, energyCnt, false);
        const cleared = checkWin(st);
        return buildRevealResult(st, { opened: new Array(openedCnt), energyHits: energyCnt }, pts, cleared, {
          sound: 'combo',
          comboStep: 8,
          toast: `Saper-Dron oczyścił wiersz ${row + 1} (odkryto ${openedCnt} bezpiecznych pól).`
        });
      }

      case 'pliers': {
        const target = st.cells[targetId];
        if (!target || target.open) return { ok: false, reason: 'Wskaż zakryte lub oflagowane pole.' };
        consumeGadgetFromInv(st, gadgetId);
        if (target.mine) {
          target.mine = false;
          target.mineWeight = 0;
          target.flag = false;
          target.question = false;
          target.disarmed = true;
          target.open = true;
          recalculateValues(st);
          st.wallet += 90;
          st.score += 140;
          const cleared = checkWin(st);
          return buildRevealResult(st, { opened: [targetId], energyHits: 0 }, { scoreGain: 140, walletGain: 90 }, cleared, {
            sound: 'combo',
            comboStep: 6,
            toast: 'Kleszcze: mina rozbrojona! Premia za precyzję +90 pkt.'
          });
        }
        const f = openFloodFrom(st, targetId);
        const cleared = checkWin(st);
        return buildRevealResult(st, f, { scoreGain: 0, walletGain: 0 }, cleared, {
          sound: 'tile',
          toast: 'Kleszcze: to pole było czyste — zostało bezpiecznie odkryte.'
        });
      }

      case 'sonar': {
        const target = st.cells[targetId];
        if (!target) return { ok: false };
        consumeGadgetFromInv(st, gadgetId);
        let weightSum = 0;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const nr = target.r + dr;
            const nc = target.c + dc;
            if (nr >= 0 && nr < st.rows && nc >= 0 && nc < st.cols) {
              const nb = st.cells[nr * st.cols + nc];
              if (nb && nb.mine) weightSum += (nb.mineWeight || 1);
            }
          }
        }
        target.sonarValue = weightSum;
        return { ok: true, sound: 'tile', toast: `Sonar 5x5: w tej strefie wykryto łączną siłę min = ${weightSum}.` };
      }

      case 'emp': {
        const target = st.cells[targetId];
        if (!target) return { ok: false };
        consumeGadgetFromInv(st, gadgetId);
        const area = [targetId, ...st.neighbors[targetId]];
        let neutralized = 0;
        for (let i = 0; i < area.length; i++) {
          const c = st.cells[area[i]];
          if (c.mine) {
            c.mine = false;
            c.mineWeight = 0;
            c.flag = false;
            c.question = false;
            c.disarmed = true;
            c.open = true;
            neutralized++;
          }
        }
        recalculateValues(st);
        let openedCnt = neutralized;
        let energyCnt = 0;
        if (!target.open) {
          const f = openFloodFrom(st, targetId);
          openedCnt += f.opened.length;
          energyCnt += f.energyHits;
        }
        const cleared = checkWin(st);
        return buildRevealResult(st, { opened: new Array(openedCnt), energyHits: energyCnt }, { scoreGain: neutralized * 60, walletGain: 0 }, cleared, {
          sound: 'combo',
          comboStep: 9,
          toast: `Ładunek EMP zneutralizował ${neutralized} min i przeliczył sąsiedztwo!`
        });
      }

      default:
        return { ok: false };
    }
  }

  function advanceSector(st) {
    return createGameState({
      mode: 'sector',
      option: st.sectorDiff || st.option,
      seed: st.seed,
      daily: st.daily,
      sectorCarry: {
        sector: st.sector + 1,
        score: st.score,
        moves: st.moves,
        streak: st.streak,
        wallet: st.wallet,
        inventory: st.inventory,
        buffs: st.buffs
      }
    });
  }

  window.MinesLogic = Object.freeze({
    CUBE_NAV,
    rebuildTopology,
    createGameState,
    serializeState,
    deserializeState,
    recalculateValues,
    calculate3BV,
    getRemainingMines,
    getProgressStats,
    getCubeFaceSummary,
    revealCell,
    flagCell,
    chordCell,
    findHint,
    getTutorialStep,
    inspectCell,
    buyGadget,
    useGadget,
    advanceSector
  });
})();
