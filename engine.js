/* ==========================================================================
   MECEPY GRY — Uniwersalny Silnik Gier Solo (SDK: window.GameEngine)
   Moduły: Cards, Grid, Loop, Canvas, Input, History, Storage, Theme, FX, Stage
   Zero zależności zewnętrznych · Zero emoji · Pełne sprzątanie zasobów
   ========================================================================== */
(function () {
  'use strict';

  const STORAGE_KEY = 'mecepy_gry_data_v1';

  const registry = new Map(); // id -> game module definition
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function sfx() { return window.GameSound || null; }
  function art() { return window.GameArt || null; }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    const mm = String(mins).padStart(2, '0');
    const ss = String(rem).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function formatDurationShort(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    if (s < 60) return `${s}s`;
    const mins = Math.floor(s / 60);
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    const remM = mins % 60;
    return remM > 0 ? `${hrs}h ${remM}m` : `${hrs}h`;
  }

  function isReducedMotion() {
    if (document.documentElement.dataset.reduceMotion === 'on') return true;
    try {
      return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      return false;
    }
  }

  // =========================================================================
  // 1. REJESTR MODUŁÓW GIER (gra-*.js)
  // =========================================================================
  function register(id, definition) {
    const key = String(id || '').trim().toLowerCase();
    if (!key || !definition || typeof definition.mount !== 'function') {
      throw new Error('GameEngine.register wymaga poprawnego id oraz funkcji mount(ctx).');
    }
    registry.set(key, definition);
    window.dispatchEvent(new CustomEvent('mg:game-registered', { detail: { id: key } }));
    return definition;
  }

  function getModule(id) {
    return registry.get(String(id || '').trim().toLowerCase()) || null;
  }

  function hasModule(id) {
    return registry.has(String(id || '').trim().toLowerCase());
  }

  function listRegistered() {
    return Array.from(registry.keys());
  }

  // =========================================================================
  // 2. MODUŁ KARCIANY (GameEngine.Cards)
  // =========================================================================
  const SUITS = Object.freeze(['spades', 'hearts', 'diamonds', 'clubs']);
  const RANKS = Object.freeze(['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']);
  const RANK_VALUES = Object.freeze({
    A: 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7,
    '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13
  });

  function isRed(card) {
    const s = typeof card === 'string' ? card : (card && card.suit);
    return s === 'hearts' || s === 'diamonds';
  }

  function isBlack(card) {
    const s = typeof card === 'string' ? card : (card && card.suit);
    return s === 'spades' || s === 'clubs';
  }

  function isOppositeColor(a, b) {
    if (!a || !b) return false;
    return isRed(a) !== isRed(b);
  }

  function isSameSuit(a, b) {
    if (!a || !b) return false;
    return a.suit === b.suit;
  }

  function rankValue(rankOrCard) {
    const r = typeof rankOrCard === 'string' ? rankOrCard : (rankOrCard && rankOrCard.rank);
    return RANK_VALUES[String(r || '').toUpperCase()] || 0;
  }

  function createDeck(opts = {}) {
    const decks = Math.max(1, Math.min(8, parseInt(opts.decks, 10) || 1));
    const faceUp = Boolean(opts.faceUp);
    const suits = Array.isArray(opts.suits) && opts.suits.length ? opts.suits : SUITS;
    const deck = [];

    for (let d = 0; d < decks; d++) {
      for (let s = 0; s < suits.length; s++) {
        const suit = suits[s];
        for (let r = 0; r < RANKS.length; r++) {
          const rank = RANKS[r];
          deck.push({
            uid: `${d}_${suit}_${rank}`,
            suit,
            rank,
            value: RANK_VALUES[rank],
            color: isRed(suit) ? 'red' : 'black',
            faceUp
          });
        }
      }
    }
    return deck;
  }

  function shuffle(list, rng = Math.random) {
    const copy = Array.isArray(list) ? list.slice() : [];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  // Walidacja dokładania na kolumnę (Pasjans Klondike / FreeCell / Pająk)
  function canStackTableau(movingCard, targetCard, mode = 'alternate') {
    if (!movingCard) return false;
    if (!targetCard) {
      if (mode === 'klondike') return movingCard.value === 13; // tylko Król na puste pole
      return true;
    }
    if (!targetCard.faceUp) return false;
    if (movingCard.value !== targetCard.value - 1) return false;
    if (mode === 'sameSuit') return movingCard.suit === targetCard.suit;
    if (mode === 'anySuit') return true;
    return isOppositeColor(movingCard, targetCard);
  }

  // Walidacja dokładania na stos bazowy (od Asa do Króla w tym samym kolorze)
  function canStackFoundation(card, topCard) {
    if (!card) return false;
    if (!topCard) return card.value === 1;
    return card.suit === topCard.suit && card.value === topCard.value + 1;
  }

  function createCardEl(card, opts = {}) {
    const el = document.createElement('div');
    const faceUp = opts.faceUp !== undefined ? Boolean(opts.faceUp) : Boolean(card && card.faceUp);
    el.className = 'mg-card';
    if (!faceUp) {
      el.classList.add('is-back');
    } else if (card && isRed(card)) {
      el.classList.add('is-red');
    }
    if (opts.selected) el.classList.add('is-selected');
    if (opts.extraClass) el.classList.add(opts.extraClass);

    if (card) {
      el.dataset.cardId = card.uid || `${card.suit}_${card.rank}`;
      el.dataset.suit = card.suit;
      el.dataset.rank = card.rank;
    }

    if (art() && typeof art().renderPlayingCard === 'function') {
      el.innerHTML = art().renderPlayingCard(card, { faceUp, minimal: Boolean(opts.minimal) });
    }
    return el;
  }

  const Cards = Object.freeze({
    SUITS,
    RANKS,
    RANK_VALUES,
    isRed,
    isBlack,
    isOppositeColor,
    isSameSuit,
    rankValue,
    createDeck,
    shuffle,
    canStackTableau,
    canStackFoundation,
    createCardEl
  });

  // =========================================================================
  // 3. MODUŁ PLANSZ I SIATEK 2D (GameEngine.Grid)
  // =========================================================================
  function createGrid(rows, cols, fillFn = () => null) {
    const out = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        row.push(typeof fillFn === 'function' ? fillFn(r, c) : fillFn);
      }
      out.push(row);
    }
    return out;
  }

  function cloneGrid(grid) {
    return grid.map((row) => row.map((cell) => {
      if (cell && typeof cell === 'object') return Object.assign({}, cell);
      return cell;
    }));
  }

  function inBounds(grid, r, c) {
    return r >= 0 && r < grid.length && c >= 0 && c < (grid[0] ? grid[0].length : 0);
  }

  function forEachCell(grid, fn) {
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r];
      for (let c = 0; c < row.length; c++) {
        fn(row[c], r, c);
      }
    }
  }

  function countCells(grid, pred) {
    let n = 0;
    forEachCell(grid, (val, r, c) => { if (pred(val, r, c)) n++; });
    return n;
  }

  function getNeighbors(grid, r, c, includeDiag = false) {
    const dirs = includeDiag
      ? [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
      : [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const out = [];
    for (let i = 0; i < dirs.length; i++) {
      const nr = r + dirs[i][0];
      const nc = c + dirs[i][1];
      if (inBounds(grid, nr, nc)) {
        out.push({ r: nr, c: nc, value: grid[nr][nc] });
      }
    }
    return out;
  }

  function floodFill(grid, startR, startC, matchFn, includeDiag = false) {
    if (!inBounds(grid, startR, startC)) return [];
    const visited = new Set();
    const queue = [{ r: startR, c: startC }];
    const result = [];
    visited.add(`${startR},${startC}`);

    while (queue.length) {
      const cur = queue.shift();
      const val = grid[cur.r][cur.c];
      if (!matchFn(val, cur.r, cur.c)) continue;
      result.push(cur);

      const neigh = getNeighbors(grid, cur.r, cur.c, includeDiag);
      for (let i = 0; i < neigh.length; i++) {
        const key = `${neigh[i].r},${neigh[i].c}`;
        if (!visited.has(key)) {
          visited.add(key);
          queue.push({ r: neigh[i].r, c: neigh[i].c });
        }
      }
    }
    return result;
  }

  // Obsługa lewego kliku, prawego kliku oraz long-press na telefonie (np. flagi w Saperze)
  function bindCellPointer(el, opts = {}) {
    if (!el) return () => {};
    const onPrimary = typeof opts.onPrimary === 'function' ? opts.onPrimary : null;
    const onSecondary = typeof opts.onSecondary === 'function' ? opts.onSecondary : null;
    const longPressMs = Math.max(220, Number(opts.longPressMs) || 400);

    let pressTimer = null;
    let longFired = false;
    let startX = 0;
    let startY = 0;

    const clearPress = () => {
      if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    };

    const onContext = (e) => {
      e.preventDefault();
      if (onSecondary) onSecondary(e);
    };

    const onTouchStart = (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      longFired = false;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      clearPress();
      if (onSecondary) {
        pressTimer = setTimeout(() => {
          longFired = true;
          try { if (navigator.vibrate) navigator.vibrate(18); } catch (err) {}
          onSecondary(e);
        }, longPressMs);
      }
    };

    const onTouchMove = (e) => {
      if (!pressTimer || !e.touches || !e.touches.length) return;
      if (Math.hypot(e.touches[0].clientX - startX, e.touches[0].clientY - startY) > 12) {
        clearPress();
      }
    };

    const onTouchEnd = () => clearPress();

    const onClick = (e) => {
      if (longFired) {
        longFired = false;
        e.preventDefault();
        return;
      }
      if (onPrimary) onPrimary(e);
    };

    el.addEventListener('contextmenu', onContext);
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('click', onClick);

    return () => {
      clearPress();
      el.removeEventListener('contextmenu', onContext);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('click', onClick);
    };
  }

  const Grid = Object.freeze({
    create: createGrid,
    clone: cloneGrid,
    inBounds,
    forEach: forEachCell,
    count: countCells,
    neighbors4: (g, r, c) => getNeighbors(g, r, c, false),
    neighbors8: (g, r, c) => getNeighbors(g, r, c, true),
    floodFill,
    bindCellPointer
  });

  // =========================================================================
  // 4. PĘTLA CZASU (GameEngine.Loop) I CANVAS HiDPI (GameEngine.Canvas)
  // =========================================================================
  function createLoop(onTick, opts = {}) {
    let rafId = null;
    let running = false;
    let paused = false;
    let lastTs = 0;
    let accum = 0;
    const maxDt = Number(opts.maxDt) || 0.05;
    const fixedStep = Number(opts.fixedStep) || 0;

    function frame(ts) {
      if (!running) return;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(maxDt, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      if (!paused) {
        if (fixedStep > 0) {
          accum += dt;
          while (accum >= fixedStep) {
            onTick(fixedStep, ts);
            accum -= fixedStep;
          }
        } else {
          onTick(dt, ts);
        }
      }

      rafId = requestAnimationFrame(frame);
    }

    return {
      start() {
        if (running) return;
        running = true;
        paused = false;
        lastTs = 0;
        accum = 0;
        rafId = requestAnimationFrame(frame);
      },
      pause() { paused = true; },
      resume() { paused = false; lastTs = 0; },
      stop() {
        running = false;
        paused = false;
        if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      },
      isRunning: () => running,
      isPaused: () => paused
    };
  }

  function createCanvas(container, opts = {}) {
    const canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.maxWidth = '100%';
    canvas.style.borderRadius = opts.radius || '12px';
    if (container) container.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    const api = {
      canvas,
      ctx,
      width: Number(opts.width) || 480,
      height: Number(opts.height) || 480,
      dpr: 1,
      resize(w, h) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        api.width = Math.max(60, Math.round(w));
        api.height = Math.max(60, Math.round(h));
        api.dpr = dpr;
        canvas.width = Math.floor(api.width * dpr);
        canvas.height = Math.floor(api.height * dpr);
        canvas.style.width = `${api.width}px`;
        canvas.style.height = `${api.height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      },
      clear(fillColor = null) {
        ctx.clearRect(0, 0, api.width, api.height);
        if (fillColor) {
          ctx.fillStyle = fillColor;
          ctx.fillRect(0, 0, api.width, api.height);
        }
      },
      destroy() {
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      }
    };

    api.resize(api.width, api.height);
    return api;
  }

  function drawRoundedRect(ctx, x, y, w, h, r = 6) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  const Loop = Object.freeze({ create: createLoop, formatTime, formatDurationShort });
  const Canvas = Object.freeze({ create: createCanvas, drawRoundedRect });

  // =========================================================================
  // 5. STEROWANIE: KLAWIATURA + GESTY SWIPE + EKRANOWY D-PAD (GameEngine.Input)
  // =========================================================================
  const KEY_TO_ACTION = Object.freeze({
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'action', Enter: 'action',
    KeyE: 'secondary', KeyQ: 'secondary', ShiftLeft: 'secondary', ShiftRight: 'secondary'
  });

  function showTouchPad(visible, opts = {}) {
    const pad = $('#stageTouchControls');
    if (!pad) return;
    pad.style.display = visible ? 'flex' : 'none';
    const actBtn = pad.querySelector('.mg-touch-side [data-dpad="action"]');
    const secBtn = pad.querySelector('.mg-touch-side [data-dpad="secondary"]');
    if (actBtn && opts.actionLabel) actBtn.textContent = opts.actionLabel;
    if (secBtn && opts.secondaryLabel) secBtn.textContent = opts.secondaryLabel;
    if (secBtn && opts.hideSecondary !== undefined) secBtn.style.display = opts.hideSecondary ? 'none' : '';
  }

  function bindControls(targetEl, handlers = {}, opts = {}) {
    const emit = (dir, ev) => {
      if (Stage.isPaused() || Stage.isEnded()) return;
      if (typeof handlers[dir] === 'function') handlers[dir](ev);
      if (typeof handlers.any === 'function') handlers.any(dir, ev);
    };

    const onKeyDown = (e) => {
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      const action = KEY_TO_ACTION[e.code];
      if (!action) return;
      if (opts.preventScroll !== false) e.preventDefault();
      emit(action, e);
    };

    let sx = 0;
    let sy = 0;
    const swipeThreshold = Math.max(20, Number(opts.swipeThreshold) || 34);

    const onTouchStart = (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
    };

    const onTouchEnd = (e) => {
      if (!e.changedTouches || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - sx;
      const dy = e.changedTouches[0].clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < swipeThreshold) return;
      if (Math.abs(dx) > Math.abs(dy)) emit(dx > 0 ? 'right' : 'left', e);
      else emit(dy > 0 ? 'down' : 'up', e);
    };

    const pad = $('#stageTouchControls');
    const onPadClick = (e) => {
      const btn = e.target.closest('[data-dpad]');
      if (!btn) return;
      e.preventDefault();
      emit(btn.dataset.dpad, e);
    };

    document.addEventListener('keydown', onKeyDown);
    if (targetEl && opts.swipe !== false) {
      targetEl.addEventListener('touchstart', onTouchStart, { passive: true });
      targetEl.addEventListener('touchend', onTouchEnd, { passive: true });
    }
    if (pad) pad.addEventListener('click', onPadClick);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (targetEl && opts.swipe !== false) {
        targetEl.removeEventListener('touchstart', onTouchStart);
        targetEl.removeEventListener('touchend', onTouchEnd);
      }
      if (pad) pad.removeEventListener('click', onPadClick);
    };
  }

  const Input = Object.freeze({ showTouchPad, bindControls });

  // =========================================================================
  // 6. HISTORIA RUCHÓW / UNDO-REDO (GameEngine.History)
  // =========================================================================
  function createHistory(maxDepth = 50) {
    let past = [];
    let future = [];
    const limit = Math.max(5, parseInt(maxDepth, 10) || 50);

    function clone(val) {
      return JSON.parse(JSON.stringify(val));
    }

    return {
      push(snapshot) {
        past.push(clone(snapshot));
        if (past.length > limit) past.shift();
        future = [];
      },
      undo(currentSnapshot) {
        if (!past.length) return null;
        if (currentSnapshot !== undefined) future.push(clone(currentSnapshot));
        return past.pop();
      },
      redo(currentSnapshot) {
        if (!future.length) return null;
        if (currentSnapshot !== undefined) past.push(clone(currentSnapshot));
        return future.pop();
      },
      canUndo: () => past.length > 0,
      canRedo: () => future.length > 0,
      size: () => past.length,
      clear() { past = []; future = []; }
    };
  }

  const History = Object.freeze({ create: createHistory });

  // =========================================================================
  // 7. ZAPIS, REKORDY, SESJE I ODZNAKI (GameEngine.Storage)
  // =========================================================================
  const BADGES = Object.freeze([
    { id: 'first_play', name: 'Pierwszy ruch',       desc: 'Rozegraj swoją pierwszą partię w dowolnej grze.',     check: (s) => s.totalPlayed >= 1 },
    { id: 'first_win',  name: 'Pierwsze zwycięstwo', desc: 'Wygraj swoją pierwszą grę solo.',                     check: (s) => s.totalWon >= 1 },
    { id: 'wins_5',     name: 'Seria zwycięstw',     desc: 'Zdobądź łącznie 5 wygranych partii.',                 check: (s) => s.totalWon >= 5 },
    { id: 'explorer',   name: 'Odkrywca kartridży',  desc: 'Zagraj w co najmniej 3 różne gry z biblioteki.',      check: (s) => Object.keys(s.perGame).filter((k) => s.perGame[k].played > 0).length >= 3 },
    { id: 'time_30',    name: 'Pół godziny przy stole', desc: 'Spędź łącznie 30 minut w aktywnej rozgrywce.',     check: (s) => s.totalTimeSec >= 1800 },
    { id: 'master_25',  name: 'Mistrz konsoli',      desc: 'Wygraj łącznie 25 partii w dowolnych grach.',         check: (s) => s.totalWon >= 25 }
  ]);

  function defaultData() {
    return {
      version: 1,
      stats: { totalPlayed: 0, totalWon: 0, totalTimeSec: 0, perGame: {} },
      sessions: {},
      favorites: [],
      prefs: { reduceMotion: false, density: 'standard' }
    };
  }

  let store = null;

  function loadAll() {
    if (store) return store;
    const base = defaultData();
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (raw && typeof raw === 'object') {
        if (raw.stats && typeof raw.stats === 'object') {
          base.stats.totalPlayed = Number(raw.stats.totalPlayed) || 0;
          base.stats.totalWon = Number(raw.stats.totalWon) || 0;
          base.stats.totalTimeSec = Number(raw.stats.totalTimeSec) || 0;
          base.stats.perGame = (raw.stats.perGame && typeof raw.stats.perGame === 'object') ? raw.stats.perGame : {};
        }
        if (raw.sessions && typeof raw.sessions === 'object') base.sessions = raw.sessions;
        if (Array.isArray(raw.favorites)) base.favorites = raw.favorites.map(String);
        if (raw.prefs && typeof raw.prefs === 'object') {
          base.prefs = Object.assign(base.prefs, raw.prefs);
        }
      }
    } catch (e) {}
    store = base;
    return store;
  }

  function saveAll() {
    if (!store) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (e) {}
    window.dispatchEvent(new CustomEvent('mg:storage-changed'));
  }

  function ensureGameEntry(gameId) {
    const db = loadAll();
    if (!db.stats.perGame[gameId]) {
      db.stats.perGame[gameId] = {
        played: 0,
        won: 0,
        bestScore: null,
        bestTime: null,
        totalTime: 0,
        lastPlayed: 0
      };
    }
    return db.stats.perGame[gameId];
  }

  function recordStart(gameId) {
    const db = loadAll();
    const g = ensureGameEntry(gameId);
    g.played += 1;
    g.lastPlayed = Date.now();
    db.stats.totalPlayed += 1;
    saveAll();
    return g;
  }

  function recordFinish(gameId, { won = false, score = 0, timeSec = 0, scoreMode = 'high' } = {}) {
    const db = loadAll();
    const g = ensureGameEntry(gameId);
    const cleanTime = Math.max(0, Math.round(Number(timeSec) || 0));
    const cleanScore = Number.isFinite(Number(score)) ? Number(score) : 0;

    g.totalTime += cleanTime;
    g.lastPlayed = Date.now();
    db.stats.totalTimeSec += cleanTime;

    let isNewRecord = false;
    if (won) {
      g.won += 1;
      db.stats.totalWon += 1;
      if (cleanTime > 0 && (g.bestTime === null || cleanTime < g.bestTime)) {
        g.bestTime = cleanTime;
        if (scoreMode === 'time') isNewRecord = true;
      }
    }

    if (scoreMode === 'low') {
      if (won && cleanScore > 0 && (g.bestScore === null || cleanScore < g.bestScore)) {
        g.bestScore = cleanScore;
        isNewRecord = true;
      }
    } else if (scoreMode !== 'time') {
      if (cleanScore > 0 && (g.bestScore === null || cleanScore > g.bestScore)) {
        g.bestScore = cleanScore;
        isNewRecord = true;
      }
    }

    delete db.sessions[gameId];
    saveAll();
    return { isNewRecord, gameStats: g, allStats: db.stats };
  }

  function saveSession(gameId, payload) {
    if (!gameId || !payload) return;
    const db = loadAll();
    db.sessions[gameId] = {
      gameId,
      savedAt: Date.now(),
      score: Number(payload.score) || 0,
      moves: Number(payload.moves) || 0,
      timeSec: Math.max(0, Math.round(Number(payload.timeSec) || 0)),
      summary: String(payload.summary || ''),
      data: payload.data
    };
    saveAll();
  }

  function loadSession(gameId) {
    const db = loadAll();
    return db.sessions[gameId] || null;
  }

  function clearSession(gameId) {
    const db = loadAll();
    if (db.sessions[gameId]) {
      delete db.sessions[gameId];
      saveAll();
    }
  }

  function listSessions() {
    const db = loadAll();
    return Object.values(db.sessions).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  }

  function toggleFavorite(gameId) {
    const db = loadAll();
    const idx = db.favorites.indexOf(gameId);
    const added = idx < 0;
    if (added) db.favorites.push(gameId);
    else db.favorites.splice(idx, 1);
    saveAll();
    return added;
  }

  function evaluateBadges() {
    const stats = loadAll().stats;
    return BADGES.map((b) => ({
      id: b.id,
      name: b.name,
      desc: b.desc,
      unlocked: Boolean(b.check(stats))
    }));
  }

  function exportData() {
    const db = loadAll();
    return {
      app: 'MECEPY_GRY',
      version: 1,
      exportedAt: new Date().toISOString(),
      stats: db.stats,
      sessions: db.sessions,
      favorites: db.favorites,
      prefs: db.prefs
    };
  }

  function importData(obj) {
    if (!obj || obj.app !== 'MECEPY_GRY') {
      throw new Error('Nieprawidłowy format pliku kopii zapasowej MECEPY GRY.');
    }
    const next = defaultData();
    if (obj.stats && typeof obj.stats === 'object') {
      next.stats.totalPlayed = Number(obj.stats.totalPlayed) || 0;
      next.stats.totalWon = Number(obj.stats.totalWon) || 0;
      next.stats.totalTimeSec = Number(obj.stats.totalTimeSec) || 0;
      next.stats.perGame = (obj.stats.perGame && typeof obj.stats.perGame === 'object') ? obj.stats.perGame : {};
    }
    if (obj.sessions && typeof obj.sessions === 'object') next.sessions = obj.sessions;
    if (Array.isArray(obj.favorites)) next.favorites = obj.favorites.map(String);
    if (obj.prefs && typeof obj.prefs === 'object') next.prefs = Object.assign(next.prefs, obj.prefs);
    store = next;
    saveAll();
    return store;
  }

  function resetStatsAndSessions() {
    const db = loadAll();
    db.stats = { totalPlayed: 0, totalWon: 0, totalTimeSec: 0, perGame: {} };
    db.sessions = {};
    saveAll();
  }

  const Storage = Object.freeze({
    BADGES,
    loadAll,
    saveAll,
    getGameStats: (id) => loadAll().stats.perGame[id] || { played: 0, won: 0, bestScore: null, bestTime: null, totalTime: 0, lastPlayed: 0 },
    getAllStats: () => loadAll().stats,
    recordStart,
    recordFinish,
    saveSession,
    loadSession,
    clearSession,
    listSessions,
    getFavorites: () => new Set(loadAll().favorites),
    toggleFavorite,
    getPrefs: () => loadAll().prefs,
    setPrefs(patch) { Object.assign(loadAll().prefs, patch || {}); saveAll(); },
    evaluateBadges,
    exportData,
    importData,
    resetStatsAndSessions
  });

  // =========================================================================
  // 8. PALETA AKTYWNEGO MOTYWU (Theme) I EFEKTY KONFETTI (FX)
  // =========================================================================
  function getThemePalette() {
    const cs = getComputedStyle(document.documentElement);
    const read = (v, fb) => (cs.getPropertyValue(v) || '').trim() || fb;
    return {
      accent:    read('--mg-accent', '#f97316'),
      accent2:   read('--mg-accent-2', '#38bdf8'),
      bg:        read('--mg-bg', '#080a10'),
      surface:   read('--mg-surface-solid', '#111726'),
      text:      read('--mg-text', '#f3f5f9'),
      muted:     read('--mg-text-muted', '#6c778e'),
      ok:        read('--mg-ok', '#34d399'),
      warn:      read('--mg-warn', '#fbbf24'),
      danger:    read('--mg-danger', '#f87171')
    };
  }

  const Theme = Object.freeze({ getPalette: getThemePalette });

  let confettiRaf = null;

  function stopConfetti() {
    if (confettiRaf !== null) { cancelAnimationFrame(confettiRaf); confettiRaf = null; }
    const canvas = $('#stageFxCanvas');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  function launchConfetti(opts = {}) {
    stopConfetti();
    if (isReducedMotion()) return;
    const canvas = opts.canvas || $('#stageFxCanvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pal = getThemePalette();
    const colors = [pal.accent, pal.accent2, pal.ok, pal.warn, '#fb7185', '#a78bfa', '#ffffff'];
    const count = Math.min(120, Number(opts.count) || 78);
    const particles = [];

    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? 0.18 : 0.82;
      const spread = (Math.random() - 0.5) * 9;
      particles.push({
        x: rect.width * side + (Math.random() - 0.5) * 40,
        y: rect.height * 0.25 + (Math.random() - 0.5) * 40,
        vx: (side < 0.5 ? 2.5 : -2.5) + spread,
        vy: -5.5 - Math.random() * 5.5,
        w: 5 + Math.random() * 6,
        h: 3 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.24,
        color: colors[i % colors.length],
        life: 1
      });
    }

    function step() {
      ctx.clearRect(0, 0, rect.width, rect.height);
      let alive = 0;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.18;
        p.vx *= 0.99;
        p.rot += p.vrot;
        p.life -= 0.0085;
        if (p.life <= 0 || p.y > rect.height + 30) continue;
        alive++;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (alive > 0) {
        confettiRaf = requestAnimationFrame(step);
      } else {
        stopConfetti();
      }
    }

    confettiRaf = requestAnimationFrame(step);
  }

  function shakeElement(el) {
    if (!el || isReducedMotion() || typeof el.animate !== 'function') return;
    try {
      el.animate(
        [
          { transform: 'translateX(0px)' },
          { transform: 'translateX(-6px)' },
          { transform: 'translateX(6px)' },
          { transform: 'translateX(-4px)' },
          { transform: 'translateX(4px)' },
          { transform: 'translateX(0px)' }
        ],
        { duration: 280, easing: 'ease-out' }
      );
    } catch (e) {}
  }

  const FX = Object.freeze({ confetti: launchConfetti, stopConfetti, shake: shakeElement });

  // =========================================================================
  // 9. KONTROLER SCENY GRY (GameEngine.Stage)
  // =========================================================================
  const stageState = {
    meta: null,
    module: null,
    score: 0,
    moves: 0,
    timeSec: 0,
    paused: false,
    ended: false,
    timerId: null,
    cleanups: [],
    startedRecorded: false,
    onExitCallback: null
  };

  function runCleanups() {
    for (let i = stageState.cleanups.length - 1; i >= 0; i--) {
      try { stageState.cleanups[i](); } catch (e) {}
    }
    stageState.cleanups = [];
    if (stageState.timerId) {
      clearInterval(stageState.timerId);
      stageState.timerId = null;
    }
    stopConfetti();
    Input.showTouchPad(false);
  }

  function updateStageHud() {
    if ($('#stageScoreVal')) $('#stageScoreVal').textContent = String(stageState.score);
    if ($('#stageMovesVal')) $('#stageMovesVal').textContent = String(stageState.moves);
    if ($('#stageTimeVal')) $('#stageTimeVal').textContent = formatTime(stageState.timeSec);

    if (stageState.meta && $('#stageBestVal')) {
      const gs = Storage.getGameStats(stageState.meta.id);
      const mode = stageState.meta.rekordTryb || 'high';
      if (mode === 'time') {
        $('#stageBestVal').textContent = gs.bestTime !== null ? formatTime(gs.bestTime) : '—';
      } else {
        $('#stageBestVal').textContent = gs.bestScore !== null ? String(gs.bestScore) : '—';
      }
    }
  }

  function startStopwatch() {
    if (stageState.timerId) clearInterval(stageState.timerId);
    stageState.timerId = setInterval(() => {
      if (!stageState.meta || stageState.paused || stageState.ended || document.hidden) return;
      stageState.timeSec += 1;
      if ($('#stageTimeVal')) $('#stageTimeVal').textContent = formatTime(stageState.timeSec);
    }, 1000);
  }

  function setOverlay(id, open) {
    const el = $(id);
    if (el) el.classList.toggle('open', Boolean(open));
  }

  function showLoading(open, text = 'Ładowanie modułu gry...') {
    if ($('#stageLoadingText')) $('#stageLoadingText').textContent = text;
    setOverlay('#stageLoadingOverlay', open);
  }

  function buildGameContext(meta, mod) {
    const boardEl = $('#stageBoard');
    const subbarEl = $('#stageSubbar');
    const undoBtn = $('#btnStageUndo');
    const hintBtn = $('#btnStageHint');

    const ctx = {
      id: meta.id,
      meta,
      board: boardEl,
      viewport: $('#stageViewport'),
      sound: sfx(),
      art: art(),
      cards: Cards,
      grid: Grid,
      loop: Loop,
      canvas: Canvas,
      input: Input,
      history: History,
      fx: FX,
      theme: Theme,

      // Zarządzanie zasobami (wszystko sprzątane automatycznie przy wyjściu/restarcie)
      addCleanup(fn) {
        if (typeof fn === 'function') stageState.cleanups.push(fn);
      },
      setInterval(fn, ms) {
        const id = setInterval(() => {
          if (!stageState.paused && !stageState.ended) fn();
        }, ms);
        stageState.cleanups.push(() => clearInterval(id));
        return id;
      },
      setTimeout(fn, ms) {
        const id = setTimeout(fn, ms);
        stageState.cleanups.push(() => clearTimeout(id));
        return id;
      },
      on(target, ev, fn, opts) {
        if (!target) return;
        target.addEventListener(ev, fn, opts);
        stageState.cleanups.push(() => target.removeEventListener(ev, fn, opts));
      },

      // Metryki i pasek gry
      getScore: () => stageState.score,
      setScore(val) {
        stageState.score = Math.round(Number(val) || 0);
        updateStageHud();
      },
      addScore(delta) {
        stageState.score = Math.round(stageState.score + (Number(delta) || 0));
        updateStageHud();
      },
      getMoves: () => stageState.moves,
      setMoves(val) {
        stageState.moves = Math.max(0, Math.round(Number(val) || 0));
        updateStageHud();
      },
      incMoves(delta = 1) {
        stageState.moves = Math.max(0, stageState.moves + (Number(delta) || 1));
        updateStageHud();
      },
      getTime: () => stageState.timeSec,
      setTime(sec) {
        stageState.timeSec = Math.max(0, Math.round(Number(sec) || 0));
        updateStageHud();
      },
      setHudConfig({ showScore = true, showTime = true, showMoves = true, showBest = true } = {}) {
        if ($('#stageMetricScoreWrap')) $('#stageMetricScoreWrap').style.display = showScore ? '' : 'none';
        if ($('#stageMetricTimeWrap')) $('#stageMetricTimeWrap').style.display = showTime ? '' : 'none';
        if ($('#stageMetricMovesWrap')) $('#stageMetricMovesWrap').style.display = showMoves ? '' : 'none';
        if ($('#stageMetricBestWrap')) $('#stageMetricBestWrap').style.display = showBest ? '' : 'none';
      },
      setSubbar(content) {
        if (!subbarEl) return;
        if (!content) {
          subbarEl.style.display = 'none';
          subbarEl.innerHTML = '';
          return;
        }
        subbarEl.style.display = 'flex';
        if (typeof content === 'string') subbarEl.innerHTML = content;
        else { subbarEl.innerHTML = ''; subbarEl.appendChild(content); }
      },
      setUndoAvailable(avail) {
        if (undoBtn) undoBtn.disabled = !avail;
      },
      setHintAvailable(avail) {
        if (hintBtn) hintBtn.disabled = !avail;
      },

      // Zapis i wznawianie sesji
      saveSession(data, summary = '') {
        if (stageState.ended) return;
        Storage.saveSession(meta.id, {
          score: stageState.score,
          moves: stageState.moves,
          timeSec: stageState.timeSec,
          summary,
          data
        });
      },
      loadSession() {
        return Storage.loadSession(meta.id);
      },
      clearSession() {
        Storage.clearSession(meta.id);
      },

      // Powiadomienie i zakończenia
      toast(msg, type = 'info') {
        window.dispatchEvent(new CustomEvent('mg:toast', { detail: { msg, type } }));
      },
      win(opts = {}) {
        finishGame(true, opts);
      },
      lose(opts = {}) {
        finishGame(false, opts);
      }
    };

    return ctx;
  }

  function finishGame(won, opts = {}) {
    if (!stageState.meta || stageState.ended) return;
    stageState.ended = true;
    stageState.paused = false;

    if (opts.score !== undefined) stageState.score = Math.round(Number(opts.score) || 0);
    updateStageHud();

    const mode = stageState.meta.rekordTryb || 'high';
    const res = Storage.recordFinish(stageState.meta.id, {
      won,
      score: stageState.score,
      timeSec: stageState.timeSec,
      moves: stageState.moves,
      scoreMode: mode
    });

    if ($('#stageEndArt') && art()) {
      $('#stageEndArt').innerHTML = art().renderOverlayArt(won ? 'win' : 'lose');
    }
    if ($('#stageEndBadge')) {
      $('#stageEndBadge').style.display = res.isNewRecord ? 'inline-flex' : 'none';
    }
    if ($('#stageEndTitle')) {
      $('#stageEndTitle').textContent = opts.title || (won ? 'Wygrana!' : 'Koniec partii');
    }
    if ($('#stageEndSub')) {
      $('#stageEndSub').textContent = opts.subtitle || (won ? 'Świetna rozgrywka — wynik zapisany w statystykach.' : 'Spróbuj jeszcze raz i pobij swój rekord.');
    }

    const statsEl = $('#stageEndStats');
    if (statsEl) {
      const cells = opts.extraStats || [
        { label: 'Wynik', value: String(stageState.score) },
        { label: 'Czas',  value: formatTime(stageState.timeSec) },
        { label: 'Ruchy', value: String(stageState.moves) }
      ];
      statsEl.innerHTML = cells.map((c) => `
        <div class="mg-hud-stat">
          <span>${esc(c.label)}</span>
          <strong>${esc(c.value)}</strong>
        </div>
      `).join('');
    }

    setOverlay('#stagePauseOverlay', false);
    setOverlay('#stageEndOverlay', true);
    updateStageHud();

    if (won) {
      FX.confetti();
      if (sfx()) res.isNewRecord ? sfx().playNewRecord() : sfx().playWin();
    } else {
      if (sfx()) sfx().playLose();
    }
  }

  function mountGame(meta, mod, opts = {}) {
    unmountGame({ saveSession: true });

    stageState.meta = meta;
    stageState.module = mod;
    stageState.score = 0;
    stageState.moves = 0;
    stageState.timeSec = 0;
    stageState.paused = false;
    stageState.ended = false;
    stageState.startedRecorded = false;

    if ($('#stageGameTitle')) $('#stageGameTitle').textContent = meta.nazwa || meta.id;
    if ($('#stageGameBadge')) $('#stageGameBadge').textContent = meta.kategoriaLabel || meta.kategoria || 'Solo';
    if ($('#stagePauseArt') && art()) $('#stagePauseArt').innerHTML = art().renderOverlayArt('pause');
    if ($('#stageBoard')) $('#stageBoard').innerHTML = '';
    if ($('#stageSubbar')) { $('#stageSubbar').style.display = 'none'; $('#stageSubbar').innerHTML = ''; }
    if ($('#btnStageUndo')) $('#btnStageUndo').disabled = typeof mod.undo !== 'function';
    if ($('#btnStageHint')) $('#btnStageHint').disabled = typeof mod.hint !== 'function';

    setOverlay('#stagePauseOverlay', false);
    setOverlay('#stageEndOverlay', false);
    showLoading(false);

    const saved = opts.resume ? Storage.loadSession(meta.id) : null;
    if (saved) {
      stageState.score = Number(saved.score) || 0;
      stageState.moves = Number(saved.moves) || 0;
      stageState.timeSec = Number(saved.timeSec) || 0;
    } else {
      Storage.recordStart(meta.id);
      stageState.startedRecorded = true;
    }

    updateStageHud();
    startStopwatch();

    const ctx = buildGameContext(meta, mod);
    stageState.ctx = ctx;

    try {
      mod.mount(ctx, saved ? saved.data : null);
      if (sfx() && !opts.silent) sfx().playStart();
    } catch (err) {
      const board = $('#stageBoard');
      if (board) {
        board.innerHTML = `<div class="mg-empty">Błąd uruchamiania modułu gry (${esc(meta.id)}): ${esc(err.message)}</div>`;
      }
    }
  }

  function unmountGame({ saveSession: shouldSave = true } = {}) {
    if (stageState.meta && stageState.module && shouldSave && !stageState.ended) {
      if (typeof stageState.module.getSaveData === 'function') {
        try {
          const pack = stageState.module.getSaveData();
          if (pack && pack.data !== undefined) {
            Storage.saveSession(stageState.meta.id, {
              score: stageState.score,
              moves: stageState.moves,
              timeSec: stageState.timeSec,
              summary: pack.summary || '',
              data: pack.data
            });
          }
        } catch (e) {}
      }
    }
    if (stageState.module && typeof stageState.module.unmount === 'function') {
      try { stageState.module.unmount(); } catch (e) {}
    }

    runCleanups();
    setOverlay('#stagePauseOverlay', false);
    setOverlay('#stageEndOverlay', false);
    showLoading(false);

    if ($('#stageBoard')) $('#stageBoard').innerHTML = '';
    if ($('#stageSubbar')) { $('#stageSubbar').style.display = 'none'; $('#stageSubbar').innerHTML = ''; }

    stageState.meta = null;
    stageState.module = null;
    stageState.ctx = null;
    stageState.paused = false;
    stageState.ended = false;
  }

  function pauseGame() {
    if (!stageState.meta || stageState.ended || stageState.paused) return;
    stageState.paused = true;
    if (stageState.module && typeof stageState.module.pause === 'function') {
      try { stageState.module.pause(); } catch (e) {}
    }
    setOverlay('#stagePauseOverlay', true);
    if (sfx()) sfx().playPause(true);
  }

  function resumeGame() {
    if (!stageState.meta || stageState.ended || !stageState.paused) return;
    stageState.paused = false;
    setOverlay('#stagePauseOverlay', false);
    if (stageState.module && typeof stageState.module.resume === 'function') {
      try { stageState.module.resume(); } catch (e) {}
    }
    if (sfx()) sfx().playPause(false);
  }

  function restartGame() {
    if (!stageState.meta || !stageState.module) return;
    const meta = stageState.meta;
    const mod = stageState.module;
    Storage.clearSession(meta.id);
    mountGame(meta, mod, { resume: false });
  }

  function triggerUndo() {
    if (!stageState.module || stageState.paused || stageState.ended) return;
    if (typeof stageState.module.undo === 'function') {
      stageState.module.undo();
      if (sfx()) sfx().playUndo();
    }
  }

  function triggerHint() {
    if (!stageState.module || stageState.paused || stageState.ended) return;
    if (typeof stageState.module.hint === 'function') {
      stageState.module.hint();
      if (sfx()) sfx().playHint();
    }
  }

  // Zapis stanu gry przy zamknięciu karty przeglądarki
  window.addEventListener('beforeunload', () => {
    if (stageState.meta && stageState.module && !stageState.ended && typeof stageState.module.getSaveData === 'function') {
      try {
        const pack = stageState.module.getSaveData();
        if (pack && pack.data !== undefined) {
          Storage.saveSession(stageState.meta.id, {
            score: stageState.score,
            moves: stageState.moves,
            timeSec: stageState.timeSec,
            summary: pack.summary || '',
            data: pack.data
          });
        }
      } catch (e) {}
    }
  });

  const Stage = Object.freeze({
    mountGame,
    unmountGame,
    pause: pauseGame,
    resume: resumeGame,
    restart: restartGame,
    undo: triggerUndo,
    hint: triggerHint,
    showLoading,
    getActiveMeta: () => stageState.meta,
    isActive: () => Boolean(stageState.meta),
    isPaused: () => stageState.paused,
    isEnded: () => stageState.ended
  });

  // =========================================================================
  // EKSPORT GLOBALNY
  // =========================================================================
  window.GameEngine = Object.freeze({
    VERSION: '1.0',
    register,
    getModule,
    hasModule,
    listRegistered,
    Cards,
    Grid,
    Loop,
    Canvas,
    Input,
    History,
    Storage,
    Theme,
    FX,
    Stage,
    formatTime,
    formatDurationShort
  });
})();
