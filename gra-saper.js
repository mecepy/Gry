/* ==========================================================================
   MECEPY GRY — Saper Edycja Taktyczna: Główny Kontroler Modułu
   Plik: gra-saper.js
   Rejestracja: GameEngine.register('saper', ...)
   Zależności ładowane automatycznie (płaska struktura):
     - gra-saper-silnik.js
     - gra-saper-logika.js
   Zero emoji · 100% SVG · Pełna zgodność z GameEngine, GameSound i motywy.js
   ========================================================================== */
(function () {
  'use strict';

  const MODULE_FILES = Object.freeze([
    'gra-saper-silnik.js',
    'gra-saper-logika.js'
  ]);

  const NUMBER_HEX_COLORS = Object.freeze([
    '', '#38bdf8', '#34d399', '#fb7185', '#a78bfa',
    '#f59e0b', '#2dd4bf', '#f472b6', '#e2e8f0', '#fde047'
  ]);

  let depsPromise = null;
  let pendingDirectStart = null;

  function loadScriptFile(filename) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-ms-dep="${filename}"]`);
      if (existing && existing.dataset.loaded === '1') {
        resolve();
        return;
      }
      const script = document.createElement('script');
      const isLocal = window.location && window.location.protocol === 'file:';
      script.src = isLocal ? filename : `${filename}?v=5`;
      script.async = false;
      script.dataset.msDep = filename;
      script.onload = () => {
        script.dataset.loaded = '1';
        resolve();
      };
      script.onerror = () => {
        script.remove();
        reject(new Error(`Nie udało się wczytać pliku ${filename}. Upewnij się, że leży w głównym katalogu repozytorium.`));
      };
      document.body.appendChild(script);
    });
  }

  function ensureDependencies() {
    if (window.MinesCore && window.MinesLogic) {
      return Promise.resolve();
    }
    if (depsPromise) return depsPromise;

    depsPromise = MODULE_FILES.reduce((chain, file) => {
      return chain.then(() => loadScriptFile(file));
    }, Promise.resolve()).catch((err) => {
      depsPromise = null;
      throw err;
    });

    return depsPromise;
  }

  // =========================================================================
  // KONTROLER INSTANCJI SAPERA
  // =========================================================================
  function createController(ctx, initialSavedData) {
    const core = window.MinesCore;
    const logic = window.MinesLogic;

    const ctrl = {
      ctx,
      screen: 'launcher', // 'launcher' | 'playing'
      st: null,
      history: ctx.history.create(45),
      tool: 'reveal', // 'reveal' | 'flag'
      sectorAwaitingNext: false,
      shopOpen: true,
      hintHighlight: null, // { targetId, action, clueIds }
      hintTimer: null,
      hoveredCellId: -1,
      hoverCenterEl: null,
      hexHoverEls: [],
      freezeLastSec: 0,
      rootEl: null,
      contentEl: null,
      resizeTimer: null,
      suppressClickUntil: 0,
      destroyed: false
    };

    // Przechwycenie przycisków Restart w pasku silnika — szybkie rozdanie w bieżącym trybie
    const onCaptureRestart = () => {
      if (ctrl.screen === 'playing' && ctrl.st) {
        pendingDirectStart = {
          mode: ctrl.st.mode,
          option: ctrl.st.option,
          seed: core.randomSeed(),
          daily: false,
          custom: ctrl.st.custom ? Object.assign({}, ctrl.st.custom) : null,
          ts: Date.now()
        };
      }
    };
    ['#btnStageRestart', '#btnOverlayRestart', '#btnEndPlayAgain'].forEach((sel) => {
      const btn = document.querySelector(sel);
      if (btn) ctx.on(btn, 'click', onCaptureRestart, true);
    });

    // Interwał zamrażania stopera (gadżet Kotwica Czasu w MECEPY SEKTOR)
    ctx.setInterval(() => {
      if (ctrl.destroyed || ctrl.screen !== 'playing' || !ctrl.st) return;
      if (ctrl.st.mode !== 'sector' || ctrl.st.lost || ctrl.sectorAwaitingNext) return;
      if (ctrl.st.buffs.freezeSec > 0) {
        ctrl.st.buffs.freezeSec = Math.max(0, ctrl.st.buffs.freezeSec - 1);
        ctx.setTime(ctrl.freezeLastSec);
        const badge = ctrl.rootEl ? ctrl.rootEl.querySelector('#msFreezeChip') : null;
        if (badge) {
          if (ctrl.st.buffs.freezeSec > 0) badge.textContent = `Czas zamrożony: ${ctrl.st.buffs.freezeSec}s`;
          else renderPlayingView();
        }
      } else {
        ctrl.freezeLastSec = ctx.getTime();
      }
    }, 1000);

    function playResultSound(res) {
      const s = ctx.sound;
      if (!s || !res) return;
      switch (res.sound) {
        case 'combo': s.playCombo(res.comboStep || 3); break;
        case 'tile':  s.playTile(3); break;
        case 'flag':  s.playFlag(res.placed !== false); break;
        case 'win':   s.playWin(); break;
        case 'lose':  s.playLose(); break;
        case 'error': s.playError(); break;
        default:      s.playClick(); break;
      }
    }

    function clearHintHighlight() {
      if (ctrl.hintTimer) {
        clearTimeout(ctrl.hintTimer);
        ctrl.hintTimer = null;
      }
      ctrl.hintHighlight = null;
    }

    // =======================================================================
    // PODŚWIETLENIE SĄSIEDZTWA 3x3 NA PC (WYŁĄCZNIE KURSOR MYSZY)
    // =======================================================================
    function clearHoverPreview(resetId = true) {
      if (resetId) ctrl.hoveredCellId = -1;
      if (ctrl.hoverCenterEl) {
        ctrl.hoverCenterEl.classList.remove('is-hover-center');
        ctrl.hoverCenterEl = null;
      }
      if (ctrl.hexHoverEls.length) {
        for (let i = 0; i < ctrl.hexHoverEls.length; i++) {
          ctrl.hexHoverEls[i].classList.remove('is-hex-nb-hover');
        }
        ctrl.hexHoverEls = [];
      }
      if (ctrl.contentEl) {
        const frame = ctrl.contentEl.querySelector('.ms-hover-frame');
        if (frame) frame.classList.remove('is-visible', 'is-gadget');
      }
    }

    function updateHoverPreview(cellId, instant = false) {
      if (ctrl.destroyed || ctrl.screen !== 'playing' || !ctrl.st || !ctrl.contentEl) return;
      const st = ctrl.st;
      if (st.won || st.lost || ctrl.sectorAwaitingNext) {
        clearHoverPreview(true);
        return;
      }

      const boardHost = ctrl.contentEl.querySelector('#msBoardHost');
      if (!boardHost) return;

      // Saper Hex: podświetlenie 6 sąsiednich sześciokątów
      if (st.topology === 'hex') {
        clearHoverPreview(false);
        const nb = st.neighbors && st.neighbors[cellId];
        if (!nb) {
          ctrl.hoveredCellId = -1;
          return;
        }
        ctrl.hoveredCellId = cellId;
        for (let i = 0; i < nb.length; i++) {
          const poly = boardHost.querySelector(`[data-cell-id="${nb[i]}"] .ms-hex-poly`);
          if (poly) {
            poly.classList.add('is-hex-nb-hover');
            ctrl.hexHoverEls.push(poly);
          }
        }
        return;
      }

      // Siatki kwadratowe (Klasyczny, No-Guess, Tutorial, MECEPY SEKTOR, Kostka 3D)
      const gridEl = boardHost.querySelector('.ms-grid');
      const frameEl = gridEl ? gridEl.querySelector('.ms-hover-frame') : null;
      const centerEl = gridEl ? gridEl.querySelector(`[data-cell-id="${cellId}"]`) : null;
      if (!gridEl || !frameEl || !centerEl) {
        clearHoverPreview(true);
        return;
      }

      if (ctrl.hoverCenterEl && ctrl.hoverCenterEl !== centerEl) {
        ctrl.hoverCenterEl.classList.remove('is-hover-center');
      }
      centerEl.classList.add('is-hover-center');
      ctrl.hoverCenterEl = centerEl;
      ctrl.hoveredCellId = cellId;

      const gRows = Number(gridEl.dataset.gridRows) || st.rows;
      const gCols = Number(gridEl.dataset.gridCols) || st.cols;
      const r = Number(centerEl.dataset.r);
      const c = Number(centerEl.dataset.c);

      let minR = Math.max(0, r - 1);
      let maxR = Math.min(gRows - 1, r + 1);
      let minC = Math.max(0, c - 1);
      let maxC = Math.min(gCols - 1, c + 1);
      let isGadget = false;

      // Podgląd dokładnego zasięgu uzbrojonego gadżetu w MECEPY SEKTOR
      if (st.mode === 'sector' && st.armedGadget) {
        isGadget = true;
        if (st.armedGadget === 'sonar') {
          minR = Math.max(0, r - 2);
          maxR = Math.min(gRows - 1, r + 2);
          minC = Math.max(0, c - 2);
          maxC = Math.min(gCols - 1, c + 2);
        } else if (st.armedGadget === 'drone') {
          minR = r;
          maxR = r;
          minC = 0;
          maxC = gCols - 1;
        } else if (st.armedGadget === 'pliers') {
          minR = r;
          maxR = r;
          minC = c;
          maxC = c;
        }
      }

      const firstEl = gridEl.querySelector(`[data-r="${minR}"][data-c="${minC}"]`);
      const lastEl = gridEl.querySelector(`[data-r="${maxR}"][data-c="${maxC}"]`);
      if (!firstEl || !lastEl) return;

      const pad = 2;
      const left = firstEl.offsetLeft - pad;
      const top = firstEl.offsetTop - pad;
      const width = (lastEl.offsetLeft + lastEl.offsetWidth) - firstEl.offsetLeft + pad * 2;
      const height = (lastEl.offsetTop + lastEl.offsetHeight) - firstEl.offsetTop + pad * 2;

      const wasVisible = frameEl.classList.contains('is-visible');
      if (instant) {
        frameEl.classList.add('is-instant');
        frameEl.style.left = `${left}px`;
        frameEl.style.top = `${top}px`;
        frameEl.style.width = `${width}px`;
        frameEl.style.height = `${height}px`;
        frameEl.classList.toggle('is-gadget', isGadget);
        frameEl.classList.add('is-visible');
        void frameEl.offsetWidth;
        frameEl.classList.remove('is-instant');
      } else if (!wasVisible) {
        frameEl.classList.add('is-instant');
        frameEl.style.left = `${left}px`;
        frameEl.style.top = `${top}px`;
        frameEl.style.width = `${width}px`;
        frameEl.style.height = `${height}px`;
        frameEl.classList.toggle('is-gadget', isGadget);
        void frameEl.offsetWidth;
        frameEl.classList.remove('is-instant');
        frameEl.classList.add('is-visible');
      } else {
        frameEl.style.left = `${left}px`;
        frameEl.style.top = `${top}px`;
        frameEl.style.width = `${width}px`;
        frameEl.style.height = `${height}px`;
        frameEl.classList.toggle('is-gadget', isGadget);
      }
    }

    function getSessionSummary(st) {
      const mMeta = core.MODE_MAP.get(st.mode);
      const name = mMeta ? mMeta.name : 'Saper';
      if (st.mode === 'sector') {
        return `${name} · Sektor #${st.sector} · Portfel: ${st.wallet} pkt · Wynik: ${st.score}`;
      }
      const prog = logic.getProgressStats(st);
      return `${name} · Postęp: ${prog.pct}% · Miny: ${logic.getRemainingMines(st)}`;
    }

    function persistSession() {
      if (ctrl.screen !== 'playing' || !ctrl.st || ctrl.st.won || ctrl.st.lost) return;
      ctx.saveSession({
        mode: ctrl.st.mode,
        state: logic.serializeState(ctrl.st)
      }, getSessionSummary(ctrl.st));
    }

    function updateStageHeader() {
      const titleEl = document.querySelector('#stageGameTitle');
      const badgeEl = document.querySelector('#stageGameBadge');
      if (ctrl.screen === 'playing' && ctrl.st) {
        const mMeta = core.MODE_MAP.get(ctrl.st.mode);
        if (titleEl) {
          titleEl.textContent = ctrl.st.mode === 'sector'
            ? `Saper: MECEPY SEKTOR #${ctrl.st.sector}`
            : (mMeta ? `Saper: ${mMeta.name}` : 'Saper');
        }
        if (badgeEl) {
          badgeEl.textContent = ctrl.st.daily ? 'Plansza Dnia' : (mMeta ? mMeta.badge : 'Logika');
        }
      } else {
        if (titleEl) titleEl.textContent = 'Saper — Edycja Taktyczna';
        if (badgeEl) badgeEl.textContent = 'Wybierz tryb';
      }
    }

    function syncEngineHud() {
      if (ctrl.screen === 'playing' && ctrl.st) {
        ctx.setScore(ctrl.st.score);
        ctx.setMoves(ctrl.st.moves);
        const allowUndo = ctrl.st.mode !== 'sector' && !ctrl.st.won && !ctrl.st.lost && ctrl.history.canUndo();
        ctx.setUndoAvailable(allowUndo);
        ctx.setHintAvailable(!ctrl.st.won && !ctrl.st.lost && !ctrl.sectorAwaitingNext);
      } else {
        ctx.setUndoAvailable(false);
        ctx.setHintAvailable(false);
      }
    }

    // =======================================================================
    // PASEK NARZĘDZIOWY NAD PLANSZĄ (SUBBAR)
    // =======================================================================
    function renderSubbar() {
      const meta = core.loadMeta();
      const wrap = document.createElement('div');
      wrap.className = 'ms-subbar';

      if (ctrl.screen === 'launcher') {
        wrap.innerHTML = `
          <div class="ms-subbar-group">
            <span class="ms-pill-tag">6 trybów · Akademia · Kostka 3D · 12 Gadżetów</span>
          </div>
          <div class="ms-subbar-group">
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-ms-cmd="guide">Instrukcja i wzorce</button>
          </div>
        `;
      } else {
        const st = ctrl.st;
        const hintAuto = meta.hintMode === 'auto';
        const seedTxt = st.mode === 'tutorial'
          ? `Akademia · ${st.option === 'basics' ? 'Podstawy' : (st.option === 'patterns' ? 'Wzorce' : 'Egzamin')}`
          : (st.daily ? `Dnia #${st.seed}` : `Seed #${st.seed}`);

        const extraToggle = st.mode === 'tutorial'
          ? `<button type="button" class="mg-btn ${meta.tutorialGuard ? 'mg-btn-primary' : 'mg-btn-ghost'} mg-btn-xs" data-ms-cmd="toggleGuard" title="Chroni przed przypadkowym kliknięciem w minę podczas nauki">
               ${meta.tutorialGuard ? 'Ochrona lekcji: WŁ' : 'Ochrona lekcji: WYŁ'}
             </button>`
          : `<button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-ms-cmd="toggleQMark" title="Czy prawy klik ma wstawiać znak zapytania ? po fladze">
               ${meta.questionMarks ? 'Znaki ?: WŁ' : 'Znaki ?: WYŁ'}
             </button>`;

        wrap.innerHTML = `
          <div class="ms-subbar-group">
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-ms-cmd="launcher">Zmień tryb</button>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-ms-cmd="guide">Instrukcja</button>
            <button type="button" class="mg-btn ${hintAuto ? 'mg-btn-primary' : 'mg-btn-ghost'} mg-btn-xs" data-ms-cmd="toggleHintMode" title="Przełącz działanie przycisku Pomocy (H)">
              ${hintAuto ? 'Pomoc: Auto-ruch' : 'Pomoc: Podświetl'}
            </button>
            ${extraToggle}
          </div>
          <div class="ms-subbar-group">
            <span class="ms-pill-tag">${core.esc(seedTxt)}</span>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-ms-cmd="replaySeed">Powtórz</button>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-ms-cmd="newBoard">Nowa plansza</button>
          </div>
        `;
      }

      wrap.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-ms-cmd]');
        if (!btn) return;
        const cmd = btn.dataset.msCmd;

        if (cmd === 'guide') {
          core.openGuideModal(ctrl.screen === 'playing' && ctrl.st && ctrl.st.mode === 'sector' ? 'controls' : 'modes');
        } else if (cmd === 'launcher') {
          persistSession();
          openLauncher();
        } else if (cmd === 'toggleHintMode') {
          meta.hintMode = meta.hintMode === 'auto' ? 'highlight' : 'auto';
          core.saveMeta();
          if (ctx.sound) ctx.sound.playToggle(meta.hintMode === 'auto');
          renderSubbar();
          ctx.toast(
            meta.hintMode === 'auto'
              ? 'Pomoc (H): solver automatycznie wykona najlepszy pewny ruch.'
              : 'Pomoc (H): solver tylko podświetli pole i wskaże powód.',
            'info'
          );
        } else if (cmd === 'toggleQMark') {
          meta.questionMarks = !meta.questionMarks;
          core.saveMeta();
          if (ctx.sound) ctx.sound.playToggle(meta.questionMarks);
          renderSubbar();
        } else if (cmd === 'toggleGuard') {
          meta.tutorialGuard = !meta.tutorialGuard;
          core.saveMeta();
          if (ctx.sound) ctx.sound.playToggle(meta.tutorialGuard);
          renderSubbar();
        } else if (cmd === 'replaySeed' && ctrl.st) {
          startMode({
            mode: ctrl.st.mode,
            option: ctrl.st.option,
            seed: ctrl.st.seed,
            daily: ctrl.st.daily,
            custom: ctrl.st.custom
          });
          ctx.toast('Zrestartowano dokładnie tę samą planszę.', 'info');
        } else if (cmd === 'newBoard' && ctrl.st) {
          startMode({
            mode: ctrl.st.mode,
            option: ctrl.st.option,
            seed: core.randomSeed(),
            daily: false,
            custom: ctrl.st.custom
          });
        }
      });

      ctx.setSubbar(wrap);
    }

    // =======================================================================
    // EKRAN WYBORU TRYBÓW ORAZ START / WZNOWIENIE PARTII
    // =======================================================================
    function openLauncher() {
      clearHintHighlight();
      clearHoverPreview(true);
      ctrl.screen = 'launcher';
      ctrl.sectorAwaitingNext = false;
      updateStageHeader();
      renderSubbar();
      syncEngineHud();

      if (!ctrl.contentEl) return;
      const saved = ctx.loadSession() || (initialSavedData ? {
        data: initialSavedData,
        score: ctx.getScore(),
        timeSec: ctx.getTime(),
        summary: ''
      } : null);

      core.renderLauncher(ctrl.contentEl, {
        savedSession: saved,
        onStart: (cfg) => startMode(cfg),
        onResume: () => resumeSaved(saved),
        onOpenGuide: (tab) => core.openGuideModal(tab || 'modes')
      });
    }

    function startMode(cfg) {
      clearHintHighlight();
      clearHoverPreview(true);
      ctrl.screen = 'playing';
      ctrl.sectorAwaitingNext = false;
      ctrl.tool = 'reveal';
      ctrl.history.clear();
      ctrl.st = logic.createGameState({
        mode: cfg.mode,
        option: cfg.option,
        seed: cfg.seed || core.randomSeed(),
        daily: Boolean(cfg.daily),
        custom: cfg.custom || null
      });

      ctx.setTime(0);
      ctrl.freezeLastSec = 0;
      ctx.setScore(ctrl.st.score);
      ctx.setMoves(0);

      updateStageHeader();
      renderSubbar();
      renderPlayingView();
      persistSession();

      if (ctx.sound) ctx.sound.playStart();
    }

    function resumeSaved(saved) {
      if (!saved || !saved.data || !saved.data.state) {
        ctx.toast('Nie udało się odczytać zapisanej partii.', 'warn');
        return;
      }
      const restored = logic.deserializeState(saved.data.state);
      if (!restored) {
        ctx.toast('Zapisana partia jest niekompatybilna.', 'warn');
        return;
      }

      clearHintHighlight();
      clearHoverPreview(true);
      ctrl.screen = 'playing';
      ctrl.sectorAwaitingNext = false;
      ctrl.tool = 'reveal';
      ctrl.history.clear();
      ctrl.st = restored;

      if (typeof saved.timeSec === 'number') {
        ctx.setTime(saved.timeSec);
        ctrl.freezeLastSec = saved.timeSec;
      }
      ctx.setScore(ctrl.st.score || 0);
      ctx.setMoves(ctrl.st.moves || 0);

      updateStageHeader();
      renderSubbar();
      renderPlayingView();

      if (ctx.sound) ctx.sound.playStart();
      ctx.toast(`Wznowiono: ${getSessionSummary(ctrl.st)}`, 'ok');
    }

    // =======================================================================
    // OBLICZANIE ROZMIARU PÓL I RENDEROWANIE PLANSZ (RECT / HEX / CUBE)
    // =======================================================================
    function computeCellPx(cols, isCube = false) {
      const rect = ctrl.rootEl ? ctrl.rootEl.getBoundingClientRect() : { width: 720 };
      const avail = Math.max(260, (rect.width || 720) - (isCube ? 128 : 42));
      const gap = cols >= 24 ? 2 : 3;
      const raw = Math.floor((avail - gap * (cols - 1) - 20) / cols);
      const maxPx = isCube ? 54 : (cols <= 9 ? 44 : (cols <= 16 ? 35 : 29));
      const minPx = cols >= 24 ? 24 : 26;
      return {
        px: Math.max(minPx, Math.min(maxPx, raw)),
        gap
      };
    }

    function getHighlightClass(cellId, tutorialStep) {
      const classes = [];
      if (ctrl.hintHighlight) {
        if (ctrl.hintHighlight.targetId === cellId) {
          classes.push(ctrl.hintHighlight.action === 'flag' ? 'is-hint-flag' : 'is-hint');
        } else if (ctrl.hintHighlight.clueIds && ctrl.hintHighlight.clueIds.indexOf(cellId) >= 0) {
          classes.push('is-clue-hl');
        }
      } else if (tutorialStep && tutorialStep.action !== 'done') {
        if (tutorialStep.targetId === cellId) {
          classes.push(tutorialStep.action === 'flag' ? 'is-hint-flag' : 'is-hint');
        } else if (tutorialStep.clueIds && tutorialStep.clueIds.indexOf(cellId) >= 0) {
          classes.push('is-clue-hl');
        }
      }
      return classes.join(' ');
    }

    function renderCellContentHtml(cell, iconSize) {
      if (cell.open) {
        if (cell.mine) {
          return core.renderIcon(cell.mineWeight >= 2 ? 'mine2' : 'mine', iconSize);
        }
        if (cell.disarmed && cell.value === 0) {
          return core.renderIcon('shield', Math.max(13, iconSize - 2));
        }
        if (cell.value > 0) {
          const nCls = `ms-n${Math.min(9, cell.value)}`;
          return `<span class="${nCls}">${cell.value}</span>`;
        }
        return '';
      }
      if (cell.flag) return core.renderIcon('flag', iconSize);
      if (cell.question) return core.renderIcon('question', iconSize);
      if (cell.revealedMine) return core.renderIcon('mine', Math.max(13, iconSize - 3));
      return '';
    }

    function buildRectGridHtml(st, cellsSlice, cols, borderColor, tutorialStep) {
      const rows = Math.max(1, Math.round(cellsSlice.length / Math.max(1, cols)));
      const sz = computeCellPx(cols, st.topology === 'cube');
      const iconSize = Math.max(14, Math.round(sz.px * 0.58));
      const rad = sz.px <= 26 ? 5 : 7;

      const items = cellsSlice.map((c) => {
        const cls = ['ms-cell'];
        if (c.open) {
          cls.push('is-open');
          if (c.value > 0 && !c.mine) cls.push('is-chordable');
        }
        if (c.flag) cls.push('is-flag');
        if (c.question) cls.push('is-question');
        if (c.open && c.mine) cls.push('is-mine');
        if (c.exploded) cls.push('is-exploded');
        if (c.disarmed) cls.push('is-disarmed');
        if (c.energy && !c.open) cls.push('is-energy', 'is-energy-dot');
        if (c.revealedMine && !c.open && !c.flag) cls.push('is-revealed-mine');
        if (c.flared && !c.open && !c.flag) cls.push('is-flare');
        if (c.sonarValue !== null && !c.open) cls.push('is-sonar-tag');

        const hl = getHighlightClass(c.id, tutorialStep);
        if (hl) cls.push(hl);

        const sonarAttr = c.sonarValue !== null ? ` data-sonar="5x5:${c.sonarValue}"` : '';
        return `<button type="button" class="${cls.join(' ')}" data-cell-id="${c.id}" data-r="${c.r}" data-c="${c.c}"${sonarAttr}>${renderCellContentHtml(c, iconSize)}</button>`;
      }).join('');

      const bStyle = borderColor ? `--ms-board-border:${core.esc(borderColor)};` : '';
      return `
        <div class="ms-grid" data-grid-rows="${rows}" data-grid-cols="${cols}" style="--ms-cell:${sz.px}px;--ms-gap:${sz.gap}px;--ms-rad:${rad}px;grid-template-columns:repeat(${cols},var(--ms-cell));${bStyle}">
          ${items}
          <div class="ms-hover-frame" aria-hidden="true"></div>
        </div>
      `;
    }

    function buildHexBoardHtml(st, tutorialStep) {
      const rect = ctrl.rootEl ? ctrl.rootEl.getBoundingClientRect() : { width: 720 };
      const availW = Math.max(280, (rect.width || 720) - 36);
      const R = Math.max(15, Math.min(25, Math.floor(availW / ((st.cols + 0.6) * Math.sqrt(3)))));
      const hexW = Math.sqrt(3) * R;
      const hexH = 2 * R;
      const pad = 10;

      const svgW = Math.ceil(pad * 2 + (st.cols + 0.5) * hexW);
      const svgH = Math.ceil(pad * 2 + (st.rows - 1) * (hexH * 0.75) + hexH);
      const rDraw = R - 1.4;
      const fontSize = Math.round(R * 0.82);

      const polyPoints = (cx, cy) => {
        const pts = [];
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI / 180) * (60 * k - 90);
          pts.push(`${(cx + rDraw * Math.cos(ang)).toFixed(1)},${(cy + rDraw * Math.sin(ang)).toFixed(1)}`);
        }
        return pts.join(' ');
      };

      const hexNodes = st.cells.map((c) => {
        const cx = pad + (c.c + (c.r % 2 === 1 ? 0.5 : 0)) * hexW + hexW / 2;
        const cy = pad + c.r * (hexH * 0.75) + R;
        const pCls = ['ms-hex-poly'];
        if (c.open) pCls.push('is-open');
        if (c.flag) pCls.push('is-flag');
        if (c.question) pCls.push('is-question');
        if (c.open && c.mine) pCls.push('is-mine');
        if (c.exploded) pCls.push('is-exploded');

        const hl = getHighlightClass(c.id, tutorialStep);
        if (hl) pCls.push(hl);

        let inner = '';
        const icoSz = Math.round(R * 1.05);
        const icoX = (cx - icoSz / 2).toFixed(1);
        const icoY = (cy - icoSz / 2).toFixed(1);

        if (c.open) {
          if (c.mine) {
            inner = `<svg x="${icoX}" y="${icoY}" width="${icoSz}" height="${icoSz}" viewBox="0 0 24 24" style="color:#fb7185;pointer-events:none;">${core.renderIcon('mine', 24).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>`;
          } else if (c.value > 0) {
            const col = NUMBER_HEX_COLORS[Math.min(9, c.value)] || '#f8fafc';
            inner = `<text class="ms-hex-text" x="${cx.toFixed(1)}" y="${(cy + fontSize * 0.36).toFixed(1)}" text-anchor="middle" font-size="${fontSize}" fill="${col}">${c.value}</text>`;
          }
        } else if (c.flag) {
          inner = `<svg x="${icoX}" y="${icoY}" width="${icoSz}" height="${icoSz}" viewBox="0 0 24 24" style="color:#f43f5e;pointer-events:none;">${core.renderIcon('flag', 24).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>`;
        } else if (c.question) {
          inner = `<svg x="${icoX}" y="${icoY}" width="${icoSz}" height="${icoSz}" viewBox="0 0 24 24" style="color:#fbbf24;pointer-events:none;">${core.renderIcon('question', 24).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>`;
        }

        return `
          <g data-cell-id="${c.id}">
            <polygon class="${pCls.join(' ')}" points="${polyPoints(cx, cy)}"/>
            ${inner}
          </g>
        `;
      }).join('');

      return `
        <svg class="ms-hex-svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" role="grid" aria-label="Plansza sześciokątna Sapera">
          ${hexNodes}
        </svg>
      `;
    }

    function buildCubeStageHtml(st, tutorialStep) {
      const faces = core.CUBE_FACES;
      const activeFace = core.CUBE_FACE_MAP.get(st.activeFace) || faces[0];
      const fi = faces.findIndex((f) => f.id === activeFace.id);
      const perFace = st.cubeSize * st.cubeSize;
      const faceCells = st.cells.slice(fi * perFace, (fi + 1) * perFace);
      const nav = logic.CUBE_NAV[activeFace.id];
      const summary = logic.getCubeFaceSummary(st);

      const faceButtons = summary.map((f) => `
        <button type="button" class="ms-face-btn ${f.id === activeFace.id ? 'active' : ''} ${f.cleared ? 'is-cleared' : ''}" data-cube-face="${core.esc(f.id)}" style="--fc:${core.esc(f.color)};">
          <span class="ms-face-dot"></span>
          <span>${core.esc(f.short)}</span>
          <small style="opacity:0.75;">${f.cleared ? 'OK' : `${f.hidden}`}</small>
        </button>
      `).join('');

      const fUp = core.CUBE_FACE_MAP.get(nav.up);
      const fDown = core.CUBE_FACE_MAP.get(nav.down);
      const fLeft = core.CUBE_FACE_MAP.get(nav.left);
      const fRight = core.CUBE_FACE_MAP.get(nav.right);

      return `
        <div class="ms-cube-bar">
          <div class="ms-cube-faces">${faceButtons}</div>
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="text-align:right;font-size:0.72rem;line-height:1.25;">
              <strong style="display:block;color:${core.esc(activeFace.color)};">${core.esc(activeFace.name)}</strong>
              <span style="color:#94a3b8;">WASD / Strzałki obracają</span>
            </div>
            ${core.renderMiniCube(activeFace.id)}
          </div>
        </div>

        <div class="ms-cube-stage">
          <button type="button" class="ms-rot-btn ms-rot-top" data-cube-face="${core.esc(fUp.id)}" style="--fc:${core.esc(fUp.color)};" title="Obróć w górę (W)">
            ${core.renderIcon('arrowUp', 14)} <span>${core.esc(fUp.short)}</span>
          </button>

          <button type="button" class="ms-rot-btn ms-rot-left" data-cube-face="${core.esc(fLeft.id)}" style="--fc:${core.esc(fLeft.color)};" title="Obróć w lewo (A)">
            ${core.renderIcon('arrowLeft', 14)}
          </button>

          <div class="ms-cube-center">
            ${buildRectGridHtml(st, faceCells, st.cubeSize, activeFace.color, tutorialStep)}
          </div>

          <button type="button" class="ms-rot-btn ms-rot-right" data-cube-face="${core.esc(fRight.id)}" style="--fc:${core.esc(fRight.color)};" title="Obróć w prawo (D)">
            ${core.renderIcon('arrowRight', 14)}
          </button>

          <button type="button" class="ms-rot-btn ms-rot-bottom" data-cube-face="${core.esc(fDown.id)}" style="--fc:${core.esc(fDown.color)};" title="Obróć w dół (S)">
            ${core.renderIcon('arrowDown', 14)} <span>${core.esc(fDown.short)}</span>
          </button>
        </div>
      `;
    }

    // =======================================================================
    // PANEL MENTORA (TUTORIAL) I PANEL SKLEPU (MECEPY SEKTOR)
    // =======================================================================
    function buildTutorialMentorHtml(st, step) {
      if (!step) return '';
      const nextLesson = st.option === 'basics'
        ? { opt: 'patterns', label: 'Następna lekcja: Wzorce 1-2-1' }
        : (st.option === 'patterns' ? { opt: 'exam', label: 'Przejdź do: Egzamin' } : null);

      const inspectText = st.inspectedId >= 0
        ? logic.inspectCell(st, st.inspectedId)
        : 'Najedź na dowolną odkrytą cyfrę na planszy (lub kliknij), aby zobaczyć jej dokładne znaczenie.';

      const actionsRight = step.action === 'done'
        ? (nextLesson
            ? `<button type="button" class="mg-btn mg-btn-primary mg-btn-xs" data-tut-next="${core.esc(nextLesson.opt)}">${core.esc(nextLesson.label)}</button>`
            : `<button type="button" class="mg-btn mg-btn-primary mg-btn-xs" data-tut-exit="1">Wybierz tryb gry</button>`)
        : `
            <div class="mg-btn-row">
              <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" id="btnTutFlash">Pokaż na planszy</button>
              <button type="button" class="mg-btn mg-btn-primary mg-btn-xs" id="btnTutAutoStep">Wykonaj za mnie</button>
            </div>
          `;

      return `
        <section class="ms-mentor-panel" aria-live="polite">
          <div class="ms-mentor-head">
            <div class="ms-mentor-title">
              ${core.renderIcon('cap', 18)}
              <span>${core.esc(step.title)}</span>
            </div>
            <span class="ms-pill-tag">${core.esc(step.stageLabel)}</span>
          </div>
          <div class="ms-mentor-body">${core.esc(step.explanation)}</div>
          <div class="ms-mentor-inspect" id="msMentorInspect">${core.esc(inspectText)}</div>
          <div class="ms-mentor-actions">
            <span style="font-size:0.72rem;color:#94a3b8;">Zielone pole = odkryj · Czerwone pole = postaw flagę · Złota cyfra = podpowiedź dowodowa</span>
            ${actionsRight}
          </div>
        </section>
      `;
    }

    function buildSectorDockHtml(st) {
      const buffs = [];
      if (st.buffs.shields > 0) buffs.push(`<span class="ms-buff-chip">Tarcza Reaktywna: ${st.buffs.shields}</span>`);
      if (st.buffs.overclockMoves > 0) buffs.push(`<span class="ms-buff-chip" style="border-color:#fbbf24;color:#fde68a;">Overclock x2: ${st.buffs.overclockMoves} ruchów</span>`);
      if (st.buffs.safeJumps > 0) buffs.push(`<span class="ms-buff-chip" style="border-color:#34d399;color:#a7f3d0;">Bezpieczny Skok: ${st.buffs.safeJumps}</span>`);
      if (st.buffs.freezeSec > 0) buffs.push(`<span class="ms-buff-chip" id="msFreezeChip">Czas zamrożony: ${st.buffs.freezeSec}s</span>`);
      if (st.hasReinforced) buffs.push(`<span class="ms-buff-chip" style="border-color:#f43f5e;color:#fda4af;">Uwaga: Wzmocnione Miny (x2)</span>`);

      const invEntries = Object.entries(st.inventory).filter(([, qty]) => qty > 0);
      const invHtml = invEntries.length
        ? invEntries.map(([gid, qty]) => {
            const g = core.GADGET_MAP.get(gid);
            if (!g) return '';
            const armed = st.armedGadget === gid;
            return `
              <button type="button" class="ms-inv-btn ${armed ? 'is-armed' : ''}" data-use-gadget="${core.esc(gid)}" title="${core.esc(g.desc)}">
                ${core.renderIcon(gid, 15)}
                <span>${core.esc(g.name)}</span>
                <span class="ms-inv-qty">${qty}</span>
              </button>
            `;
          }).join('')
        : '<span style="font-size:0.74rem;color:#64748b;">Ekwipunek pusty — odkrywaj czyste tereny i kupuj jednorazowe gadżety w Sklepie poniżej.</span>';

      const affordableCount = core.GADGET_CATALOG.filter((g) => st.wallet >= core.getGadgetPrice(g.id, st.sectorDiff)).length;

      const shopCards = ctrl.shopOpen
        ? `<div class="ms-shop-grid">${core.GADGET_CATALOG.map((g) => {
            const price = core.getGadgetPrice(g.id, st.sectorDiff);
            const canBuy = st.wallet >= price && !st.lost;
            const owned = st.inventory[g.id] || 0;
            return `
              <div class="ms-shop-card">
                <div class="ms-shop-top">
                  <span class="ms-shop-name">${core.renderIcon(g.id, 15)}<span>${core.esc(g.name)}</span></span>
                  ${owned > 0 ? `<span style="font-size:0.65rem;color:#34d399;">Masz: ${owned}</span>` : ''}
                </div>
                <div class="ms-shop-desc">${core.esc(g.desc)}</div>
                <button type="button" class="ms-shop-buy" data-buy-gadget="${core.esc(g.id)}" ${canBuy ? '' : 'disabled'}>
                  Kup · ${price} pkt
                </button>
              </div>
            `;
          }).join('')}</div>`
        : '';

      const armedBanner = st.armedGadget && core.GADGET_MAP.has(st.armedGadget)
        ? `<div style="padding:7px 10px;border-radius:9px;background:rgba(249,115,22,0.18);border:1px solid rgba(249,115,22,0.55);font-size:0.76rem;color:#fed7aa;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
             <span>Uzbrojono: <strong>${core.esc(core.GADGET_MAP.get(st.armedGadget).name)}</strong> — kliknij wybrane pole na planszy, aby użyć.</span>
             <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" id="btnCancelArm">Anuluj</button>
           </div>`
        : '';

      return `
        <section class="ms-sector-dock" aria-label="Ekwipunek i Sklep Gadżetów">
          <div class="ms-sector-head">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <span class="ms-wallet-pill">${core.renderIcon('energy', 15)}<span>Portfel: ${st.wallet} pkt</span></span>
              <div class="ms-active-buffs">${buffs.join('')}</div>
            </div>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" id="btnToggleShop">
              ${ctrl.shopOpen ? 'Zwiń Sklep Gadżetów' : `Sklep Gadżetów (stać Cię na ${affordableCount}/12)`}
            </button>
          </div>

          ${armedBanner}
          <div class="ms-inv-row">${invHtml}</div>
          ${shopCards}
        </section>
      `;
    }

    // =======================================================================
    // GŁÓWNY RENDER WIDOKU ROZGRYWKI
    // =======================================================================
    function renderPlayingView() {
      if (ctrl.destroyed || ctrl.screen !== 'playing' || !ctrl.st || !ctrl.contentEl) return;
      ctrl.hoverCenterEl = null;
      ctrl.hexHoverEls = [];

      const st = ctrl.st;
      const remMines = logic.getRemainingMines(st);
      const prog = logic.getProgressStats(st);
      const tutStep = st.mode === 'tutorial' ? logic.getTutorialStep(st) : null;
      const diffCfg = st.mode === 'sector' ? core.SECTOR_DIFF_MAP.get(st.sectorDiff) : null;

      const hudExtra = st.mode === 'sector'
        ? `
          <div class="ms-hud-item"><span>Sektor</span><strong style="color:var(--mg-accent,#f97316);">#${st.sector} · ${core.esc(diffCfg ? diffCfg.label : '')}</strong></div>
          <div class="ms-hud-item"><span>Portfel</span><strong style="color:#fbbf24;">${st.wallet} pkt</strong></div>
        `
        : (st.initialized
            ? `<div class="ms-hud-item"><span>3BV</span><strong>${st.threeBV}</strong></div>`
            : '');

      const nextSectorBanner = ctrl.sectorAwaitingNext
        ? `
          <div class="ms-resume-banner">
            <div>
              <strong>Sektor #${st.sector} oczyszczony!</strong>
              <span>Możesz teraz dokupić gadżety za zdobyte punkty w Sklepie poniżej, a potem wejść do kolejnego sektora.</span>
            </div>
            <button type="button" class="mg-btn mg-btn-primary mg-btn-sm" id="btnNextSector">Wejdź do Sektora #${st.sector + 1}</button>
          </div>
        `
        : '';

      let boardHtml = '';
      if (st.topology === 'cube') {
        boardHtml = buildCubeStageHtml(st, tutStep);
      } else if (st.topology === 'hex') {
        boardHtml = `<div class="ms-board-scroll">${buildHexBoardHtml(st, tutStep)}</div>`;
      } else {
        boardHtml = `<div class="ms-board-scroll">${buildRectGridHtml(st, st.cells, st.cols, null, tutStep)}</div>`;
      }

      ctrl.contentEl.innerHTML = `
        <div class="ms-hud-bar">
          <div class="ms-hud-metrics">
            <div class="ms-hud-item"><span>Miny</span><strong style="color:${remMines < 0 ? '#f87171' : '#f8fafc'};">${remMines}</strong></div>
            <div class="ms-hud-item"><span>Odkryto</span><strong style="color:#34d399;">${prog.pct}%</strong></div>
            ${hudExtra}
          </div>

          <div class="ms-tool-switch" role="group" aria-label="Tryb kliknięcia">
            <button type="button" class="ms-tool-btn ${ctrl.tool === 'reveal' ? 'active' : ''}" data-set-tool="reveal" title="Skrót: F">
              ${core.renderIcon('shovel', 14)}<span>Odkryj</span>
            </button>
            <button type="button" class="ms-tool-btn ${ctrl.tool === 'flag' ? 'active' : ''}" data-set-tool="flag" title="Skrót: F">
              ${core.renderIcon('flag', 14)}<span>Flaga</span>
            </button>
          </div>
        </div>

        ${nextSectorBanner}

        <div id="msBoardHost">${boardHtml}</div>

        ${st.mode === 'tutorial' ? buildTutorialMentorHtml(st, tutStep) : ''}
        ${st.mode === 'sector' ? buildSectorDockHtml(st) : ''}
      `;

      bindPlayingDomEvents(tutStep);
      syncEngineHud();

      if (ctrl.hoveredCellId >= 0 && !st.won && !st.lost && !ctrl.sectorAwaitingNext) {
        updateHoverPreview(ctrl.hoveredCellId, true);
      }
    }

    function bindPlayingDomEvents(tutStep) {
      const host = ctrl.contentEl;
      if (!host || !ctrl.st) return;

      // Przełącznik narzędzia Odkryj / Flaga
      host.querySelectorAll('[data-set-tool]').forEach((b) => {
        b.addEventListener('click', () => {
          ctrl.tool = b.dataset.setTool;
          if (ctx.sound) ctx.sound.playClick();
          renderPlayingView();
        });
      });

      // Obracanie / przeskok ścianki w Kostce 3D
      host.querySelectorAll('[data-cube-face]').forEach((b) => {
        b.addEventListener('click', () => {
          if (ctrl.st && ctrl.st.topology === 'cube') {
            clearHoverPreview(true);
            ctrl.st.activeFace = b.dataset.cubeFace;
            if (ctx.sound) ctx.sound.playTabSwitch();
            renderPlayingView();
          }
        });
      });

      // Przejście do kolejnego sektora w MECEPY SEKTOR
      const nextSecBtn = host.querySelector('#btnNextSector');
      if (nextSecBtn) {
        nextSecBtn.addEventListener('click', () => {
          clearHoverPreview(true);
          ctrl.sectorAwaitingNext = false;
          ctrl.st = logic.advanceSector(ctrl.st);
          ctrl.history.clear();
          updateStageHeader();
          renderSubbar();
          renderPlayingView();
          persistSession();
          if (ctx.sound) ctx.sound.playStart();
          ctx.toast(`Rozpoczęto Sektor #${ctrl.st.sector} (${ctrl.st.cols}x${ctrl.st.rows}, ${ctrl.st.minesCount} min)!`, 'info');
        });
      }

      // Przyciski Mentora w Tutorialu
      const flashBtn = host.querySelector('#btnTutFlash');
      if (flashBtn && tutStep && tutStep.targetId >= 0) {
        flashBtn.addEventListener('click', () => {
          flashHintOnBoard({ targetId: tutStep.targetId, action: tutStep.action, clueIds: tutStep.clueIds }, 1400);
          if (ctx.sound) ctx.sound.playHint();
        });
      }
      const autoTutBtn = host.querySelector('#btnTutAutoStep');
      if (autoTutBtn && tutStep && tutStep.targetId >= 0) {
        autoTutBtn.addEventListener('click', () => executeLogicalAction(tutStep));
      }
      host.querySelectorAll('[data-tut-next]').forEach((b) => {
        b.addEventListener('click', () => {
          startMode({ mode: 'tutorial', option: b.dataset.tutNext, seed: core.randomSeed(), daily: false });
        });
      });
      const tutExitBtn = host.querySelector('[data-tut-exit]');
      if (tutExitBtn) tutExitBtn.addEventListener('click', () => openLauncher());

      // Sklep i Ekwipunek w MECEPY SEKTOR
      const shopToggle = host.querySelector('#btnToggleShop');
      if (shopToggle) {
        shopToggle.addEventListener('click', () => {
          ctrl.shopOpen = !ctrl.shopOpen;
          if (ctx.sound) ctx.sound.playClick();
          renderPlayingView();
        });
      }
      const cancelArm = host.querySelector('#btnCancelArm');
      if (cancelArm) {
        cancelArm.addEventListener('click', () => {
          ctrl.st.armedGadget = null;
          if (ctx.sound) ctx.sound.playClick();
          renderPlayingView();
        });
      }
      host.querySelectorAll('[data-buy-gadget]').forEach((b) => {
        b.addEventListener('click', () => {
          const res = logic.buyGadget(ctrl.st, b.dataset.buyGadget);
          if (!res.ok) {
            if (ctx.sound) ctx.sound.playError();
            if (res.reason) ctx.toast(res.reason, 'warn');
            return;
          }
          playResultSound(res);
          if (res.toast) ctx.toast(res.toast, 'ok');
          renderPlayingView();
          persistSession();
        });
      });
      host.querySelectorAll('[data-use-gadget]').forEach((b) => {
        b.addEventListener('click', () => {
          if (ctrl.sectorAwaitingNext) {
            ctx.toast('Wejdź najpierw do kolejnego sektora, aby użyć gadżetu na nowej planszy.', 'info');
            return;
          }
          const res = logic.useGadget(ctrl.st, b.dataset.useGadget, -1);
          if (!res.ok) {
            if (ctx.sound) ctx.sound.playError();
            if (res.reason) ctx.toast(res.reason, 'warn');
            return;
          }
          handleActionOutcome(res);
        });
      });

      // Delegacja kliknięć, prawego kliku, long-press (telefon), hover 3x3 (PC) i inspekcji (Tutorial)
      const boardHost = host.querySelector('#msBoardHost');
      if (boardHost) {
        let lpTimer = null;
        let lpStartX = 0;
        let lpStartY = 0;

        const clearLp = () => {
          if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; }
        };

        boardHost.addEventListener('contextmenu', (e) => {
          const el = e.target.closest('[data-cell-id]');
          if (!el) return;
          e.preventDefault();
          handleSecondaryOnCell(Number(el.dataset.cellId));
        });

        boardHost.addEventListener('touchstart', (e) => {
          clearHoverPreview(true);
          if (!e.touches || e.touches.length !== 1) return;
          const el = e.target.closest('[data-cell-id]');
          if (!el) return;
          lpStartX = e.touches[0].clientX;
          lpStartY = e.touches[0].clientY;
          const cid = Number(el.dataset.cellId);
          clearLp();
          lpTimer = setTimeout(() => {
            ctrl.suppressClickUntil = performance.now() + 450;
            try { if (navigator.vibrate) navigator.vibrate(16); } catch (err) {}
            handleSecondaryOnCell(cid);
          }, 380);
        }, { passive: true });

        boardHost.addEventListener('touchmove', (e) => {
          if (!lpTimer || !e.touches || !e.touches.length) return;
          if (Math.hypot(e.touches[0].clientX - lpStartX, e.touches[0].clientY - lpStartY) > 12) clearLp();
        }, { passive: true });

        boardHost.addEventListener('touchend', clearLp, { passive: true });
        boardHost.addEventListener('touchcancel', clearLp, { passive: true });

        boardHost.addEventListener('click', (e) => {
          if (performance.now() < ctrl.suppressClickUntil) return;
          const el = e.target.closest('[data-cell-id]');
          if (!el) return;
          handlePrimaryOnCell(Number(el.dataset.cellId));
        });

        boardHost.addEventListener('pointerover', (e) => {
          const el = e.target.closest('[data-cell-id]');
          if (!el) {
            if (e.pointerType === 'mouse' && !e.target.closest('.ms-grid, .ms-hex-svg')) {
              clearHoverPreview(true);
            }
            return;
          }
          const cid = Number(el.dataset.cellId);

          if (ctrl.st && ctrl.st.mode === 'tutorial' && ctrl.st.inspectedId !== cid) {
            ctrl.st.inspectedId = cid;
            const box = host.querySelector('#msMentorInspect');
            if (box) box.textContent = logic.inspectCell(ctrl.st, cid);
          }

          if (e.pointerType === 'mouse') {
            updateHoverPreview(cid, false);
          }
        });

        boardHost.addEventListener('pointerleave', () => {
          clearHoverPreview(true);
        });
      }
    }

    // =======================================================================
    // OBSŁUGA RUCHÓW GRACZA, OCHRONY TUTORIALA I ZAKOŃCZEŃ
    // =======================================================================
    function pushUndoSnapshot() {
      if (!ctrl.st || ctrl.st.mode === 'sector') return;
      ctrl.history.push(logic.serializeState(ctrl.st));
    }

    function handlePrimaryOnCell(cellId) {
      if (!ctrl.st || ctrl.st.won || ctrl.st.lost || ctrl.sectorAwaitingNext) return;
      clearHintHighlight();

      const st = ctrl.st;
      const meta = core.loadMeta();

      // 1. Użycie uzbrojonego gadżetu obszarowego w MECEPY SEKTOR
      if (st.mode === 'sector' && st.armedGadget) {
        const res = logic.useGadget(st, st.armedGadget, cellId);
        if (!res.ok) {
          if (ctx.sound) ctx.sound.playError();
          if (res.reason) ctx.toast(res.reason, 'warn');
          return;
        }
        handleActionOutcome(res);
        return;
      }

      // 2. Aktywny przełącznik Flaga (np. na telefonie)
      if (ctrl.tool === 'flag' && !st.cells[cellId].open) {
        handleSecondaryOnCell(cellId);
        return;
      }

      // 3. Ochrona lekcji w Tutorialu (nie pozwól przypadkowo wysadzić planszy)
      if (st.mode === 'tutorial') {
        st.inspectedId = cellId;
        const cell = st.cells[cellId];
        if (meta.tutorialGuard && st.initialized && !cell.open && cell.mine) {
          if (ctx.sound) ctx.sound.playError();
          ctx.fx.shake(ctrl.rootEl);
          ctx.toast('Ochrona lekcji: to pole kryje minę! Postaw na nim flagę (PPM lub tryb Flaga) zamiast je odkrywać.', 'warn');
          renderPlayingView();
          return;
        }
      }

      pushUndoSnapshot();
      const res = logic.revealCell(st, cellId);
      if (!res.ok) {
        if (st.mode !== 'sector') ctrl.history.undo();
        if (st.mode === 'tutorial') renderPlayingView();
        return;
      }
      handleActionOutcome(res);
    }

    function handleSecondaryOnCell(cellId) {
      if (!ctrl.st || ctrl.st.won || ctrl.st.lost || ctrl.sectorAwaitingNext) return;
      clearHintHighlight();

      const st = ctrl.st;
      const meta = core.loadMeta();

      // W Tutorialu z ochroną ostrzegaj przy flagowaniu bezpiecznego pola
      if (st.mode === 'tutorial' && meta.tutorialGuard && st.initialized) {
        const c = st.cells[cellId];
        if (!c.open && !c.flag && !c.mine) {
          if (ctx.sound) ctx.sound.playWarn();
          ctx.toast('Ochrona lekcji: to pole jest bezpieczne — spójrz na wskazówkę mentora poniżej.', 'warn');
          return;
        }
      }

      pushUndoSnapshot();
      const res = logic.flagCell(st, cellId, meta.questionMarks);
      if (!res.ok) {
        if (st.mode !== 'sector') ctrl.history.undo();
        return;
      }
      handleActionOutcome(res);
    }

    function handleActionOutcome(res) {
      playResultSound(res);

      if (res.shieldUsed) ctx.fx.shake(ctrl.rootEl);
      if (res.toast) ctx.toast(res.toast, res.sectorCleared ? 'ok' : (res.shieldUsed ? 'warn' : 'info'));

      if (res.sectorCleared) {
        ctrl.sectorAwaitingNext = true;
        clearHoverPreview(true);
        ctx.fx.confetti({ count: 60 });
      }
      if (res.lost || res.won) {
        clearHoverPreview(true);
      }

      renderPlayingView();
      persistSession();

      if (res.lost) {
        handleLoss();
      } else if (res.won) {
        handleWin();
      }
    }

    function handleWin() {
      const st = ctrl.st;
      const timeSec = Math.max(1, ctx.getTime());
      const bvps = st.threeBV > 0 ? Math.round((st.threeBV / timeSec) * 100) / 100 : 0;
      const mMeta = core.MODE_MAP.get(st.mode);

      core.recordModeResult(st.mode, {
        won: true,
        score: st.score,
        timeSec,
        bvps
      });

      ctx.clearSession();

      if (st.mode === 'tutorial' && st.option !== 'exam') {
        ctx.fx.confetti({ count: 70 });
        ctx.toast('Lekcja ukończona! Kliknij przycisk poniżej planszy, aby przejść do kolejnego etapu.', 'ok');
        return;
      }

      ctx.win({
        score: st.score,
        title: `Plansza oczyszczona — ${mMeta ? mMeta.name : 'Saper'}!`,
        subtitle: `3BV: ${st.threeBV} (${bvps} 3BV/s) · Rozdanie #${st.seed}.`,
        extraStats: [
          { label: 'Czas',   value: window.GameEngine.formatTime(timeSec) },
          { label: '3BV/s',  value: String(bvps) },
          { label: 'Wynik',  value: String(st.score) }
        ]
      });
    }

    function handleLoss() {
      const st = ctrl.st;
      const timeSec = ctx.getTime();
      ctx.fx.shake(ctrl.rootEl);
      ctx.clearSession();

      if (st.mode === 'sector') {
        core.recordModeResult('sector', {
          won: st.sector >= 2,
          score: st.score,
          timeSec,
          sector: st.sector
        });
        const diff = core.SECTOR_DIFF_MAP.get(st.sectorDiff);
        const payload = {
          score: st.score,
          title: 'Koniec ekspedycji MECEPY SEKTOR',
          subtitle: `Dotarłeś do Sektora #${st.sector} (${diff ? diff.label : ''}) · Pozostały portfel: ${st.wallet} pkt.`,
          extraStats: [
            { label: 'Wynik',  value: String(st.score) },
            { label: 'Sektor', value: `#${st.sector}` },
            { label: 'Czas',   value: window.GameEngine.formatTime(timeSec) }
          ]
        };
        if (st.sector >= 2) ctx.win(payload);
        else ctx.lose(payload);
        return;
      }

      core.recordModeResult(st.mode, { won: false, score: st.score, timeSec });
      ctx.lose({
        score: st.score,
        title: 'Detonacja miny!',
        subtitle: 'Sprawdź odkryty układ min i spróbuj ponownie (możesz też powtórzyć dokładnie to samo rozdanie).',
        extraStats: [
          { label: 'Postęp', value: `${logic.getProgressStats(st).pct}%` },
          { label: 'Czas',   value: window.GameEngine.formatTime(timeSec) },
          { label: 'Ruchy',  value: String(st.moves) }
        ]
      });
    }

    // =======================================================================
    // UNDO ORAZ POMOC AI (H / ŻARÓWKA)
    // =======================================================================
    function undoMove() {
      if (ctrl.screen !== 'playing' || !ctrl.st || ctrl.st.mode === 'sector') return;
      if (ctrl.st.won || ctrl.st.lost || !ctrl.history.canUndo()) return;
      const snap = ctrl.history.undo();
      if (!snap) return;
      const restored = logic.deserializeState(snap);
      if (!restored) return;
      clearHintHighlight();
      ctrl.st = restored;
      renderPlayingView();
      persistSession();
    }

    function flashHintOnBoard(hint, durationMs = 1500) {
      clearHintHighlight();
      if (ctrl.st && ctrl.st.topology === 'cube' && hint.face && hint.face !== ctrl.st.activeFace) {
        clearHoverPreview(true);
        ctrl.st.activeFace = hint.face;
      }
      ctrl.hintHighlight = {
        targetId: hint.targetId,
        action: hint.action,
        clueIds: hint.clueIds || []
      };
      renderPlayingView();
      ctrl.hintTimer = setTimeout(() => {
        ctrl.hintHighlight = null;
        if (!ctrl.destroyed && ctrl.screen === 'playing') renderPlayingView();
      }, durationMs);
    }

    function executeLogicalAction(step) {
      if (!ctrl.st || ctrl.st.won || ctrl.st.lost || ctrl.sectorAwaitingNext) return;
      const st = ctrl.st;
      if (st.topology === 'cube' && step.face && step.face !== st.activeFace) {
        clearHoverPreview(true);
        st.activeFace = step.face;
      }
      pushUndoSnapshot();
      let res;
      if (step.action === 'flag') {
        res = logic.flagCell(st, step.targetId, false);
      } else if (step.action === 'chord') {
        res = logic.chordCell(st, step.targetId);
      } else {
        res = logic.revealCell(st, step.targetId);
      }
      if (!res || !res.ok) {
        if (st.mode !== 'sector') ctrl.history.undo();
        return;
      }
      clearHintHighlight();
      handleActionOutcome(res);
    }

    function triggerHint() {
      if (ctrl.screen !== 'playing' || !ctrl.st || ctrl.st.won || ctrl.st.lost || ctrl.sectorAwaitingNext) return;
      const hint = logic.findHint(ctrl.st);
      if (!hint) {
        if (ctx.sound) ctx.sound.playError();
        ctx.toast('Brak dostępnych podpowiedzi na tej planszy.', 'warn');
        return;
      }

      if (hint.reason) ctx.toast(hint.reason, 'info');

      const meta = core.loadMeta();
      if (meta.hintMode === 'highlight') {
        flashHintOnBoard(hint, 1700);
        return;
      }

      flashHintOnBoard(hint, 380);
      ctx.setTimeout(() => {
        if (!ctrl.destroyed && ctrl.screen === 'playing' && ctrl.st && !ctrl.st.won && !ctrl.st.lost) {
          executeLogicalAction(hint);
        }
      }, 390);
    }

    // =======================================================================
    // KLAWIATURA (WASD / STRZAŁKI DLA KOSTKI 3D + KLAWISZ F DLA FLAGI)
    // =======================================================================
    ctx.on(document, 'keydown', (e) => {
      if (ctrl.destroyed || ctrl.screen !== 'playing' || !ctrl.st) return;
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const k = e.key.toLowerCase();
      if (k === 'f') {
        e.preventDefault();
        ctrl.tool = ctrl.tool === 'reveal' ? 'flag' : 'reveal';
        if (ctx.sound) ctx.sound.playClick();
        renderPlayingView();
        return;
      }

      if (ctrl.st.topology === 'cube') {
        const nav = logic.CUBE_NAV[ctrl.st.activeFace];
        if (!nav) return;
        let nextFace = null;
        if (e.key === 'ArrowUp' || k === 'w') nextFace = nav.up;
        else if (e.key === 'ArrowDown' || k === 's') nextFace = nav.down;
        else if (e.key === 'ArrowLeft' || k === 'a') nextFace = nav.left;
        else if (e.key === 'ArrowRight' || k === 'd') nextFace = nav.right;

        if (nextFace) {
          e.preventDefault();
          clearHoverPreview(true);
          ctrl.st.activeFace = nextFace;
          if (ctx.sound) ctx.sound.playTabSwitch();
          renderPlayingView();
        }
      }
    });

    // =======================================================================
    // INICJALIZACJA DOM
    // =======================================================================
    function initDom() {
      core.injectStyles();

      const root = document.createElement('div');
      root.className = 'ms-root';

      const content = document.createElement('div');
      content.style.width = '100%';
      content.style.display = 'flex';
      content.style.flexDirection = 'column';
      content.style.gap = '12px';

      root.appendChild(content);
      ctx.board.innerHTML = '';
      ctx.board.appendChild(root);

      ctrl.rootEl = root;
      ctrl.contentEl = content;

      ctx.on(window, 'resize', () => {
        clearTimeout(ctrl.resizeTimer);
        ctrl.resizeTimer = setTimeout(() => {
          if (!ctrl.destroyed && ctrl.screen === 'playing') renderPlayingView();
        }, 130);
      });

      ctx.addCleanup(() => {
        ctrl.destroyed = true;
        clearHintHighlight();
        clearHoverPreview(true);
        clearTimeout(ctrl.resizeTimer);
        core.closeGuideModal();
      });

      if (pendingDirectStart && (Date.now() - pendingDirectStart.ts) < 2500) {
        const direct = pendingDirectStart;
        pendingDirectStart = null;
        startMode(direct);
      } else {
        pendingDirectStart = null;
        openLauncher();
      }
    }

    initDom();

    return {
      undo: undoMove,
      hint: triggerHint,
      getSaveData() {
        if (ctrl.screen !== 'playing' || !ctrl.st || ctrl.st.won || ctrl.st.lost) return null;
        return {
          data: {
            mode: ctrl.st.mode,
            state: logic.serializeState(ctrl.st)
          },
          summary: getSessionSummary(ctrl.st)
        };
      },
      unmount() {
        ctrl.destroyed = true;
        clearHintHighlight();
        clearHoverPreview(true);
      }
    };
  }

  // =========================================================================
  // REJESTRACJA W UNIWERSALNYM SILNIKU GIER (window.GameEngine)
  // =========================================================================
  GameEngine.register('saper', {
    _instance: null,

    mount(ctx, savedData) {
      ctx.setHudConfig({ showScore: true, showTime: true, showMoves: true, showBest: true });
      ctx.input.showTouchPad(false);
      ctx.setUndoAvailable(false);
      ctx.setHintAvailable(false);

      ctx.board.innerHTML = '<div class="mg-empty">Ładowanie modułów Sapera — Edycja Taktyczna (6 trybów)...</div>';

      let cancelled = false;
      ctx.addCleanup(() => { cancelled = true; });

      ensureDependencies()
        .then(() => {
          if (cancelled) return;
          this._instance = createController(ctx, savedData);
        })
        .catch((err) => {
          if (cancelled) return;
          if (ctx.sound) ctx.sound.playError();
          ctx.board.innerHTML = `<div class="mg-empty">${err.message}</div>`;
          ctx.toast(err.message, 'error');
        });
    },

    undo() {
      if (this._instance && typeof this._instance.undo === 'function') {
        this._instance.undo();
      }
    },

    hint() {
      if (this._instance && typeof this._instance.hint === 'function') {
        this._instance.hint();
      }
    },

    getSaveData() {
      if (this._instance && typeof this._instance.getSaveData === 'function') {
        return this._instance.getSaveData();
      }
      return null;
    },

    unmount() {
      if (this._instance && typeof this._instance.unmount === 'function') {
        this._instance.unmount();
      }
      this._instance = null;
    }
  });
})();
