/* ==========================================================================
   MECEPY GRY — 2048 Edycja Fuzji: Główny Kontroler Modułu
   Plik: gra-2048.js (Etap 3/4)
   Rejestracja: GameEngine.register('2048', ...)
   Zależności ładowane automatycznie (płaska struktura):
     - gra-2048-silnik.js
     - gra-2048-logika.js
   Zero emoji · 100% SVG · Pełna zgodność z GameEngine, GameSound i motywy.js
   ========================================================================== */
(function () {
  'use strict';

  const MODULE_FILES = Object.freeze([
    'gra-2048-silnik.js',
    'gra-2048-logika.js'
  ]);

  // Bezpieczne kolory wektorowe pod SVG Hex dla wszystkich 4 palet (poziomy 0..13)
  const HEX_PALETTE_COLORS = Object.freeze({
    neon: {
      bg: ['#0d1526', '#17233a', '#1b2d4d', '#0f3b57', '#0e4f63', '#0d5c52', '#166534', '#3b2d7a', '#6b21a8', '#9d174d', '#c2410c', '#ea580c', '#db2777', '#0891b2'],
      fg: ['#334155', '#cbd5e1', '#e2e8f0', '#bae6fd', '#a5f3fc', '#a7f3d0', '#dcfce7', '#ede9fe', '#f5d0fe', '#fce7f3', '#ffedd5', '#ffffff', '#ffffff', '#ffffff'],
      bd: ['rgba(255,255,255,0.08)', '#475569', '#38bdf8', '#38bdf8', '#22d3ee', '#34d399', '#4ade80', '#a78bfa', '#c084fc', '#f472b6', '#fb923c', '#fde047', '#f5d0fe', '#ffffff']
    },
    amber: {
      bg: ['#15120f', '#29231d', '#3b3126', '#7c4a21', '#9a4a18', '#b8421b', '#c83328', '#b5861b', '#c99214', '#d99b0e', '#eab308', '#f59e0b', '#dc2626', '#facc15'],
      fg: ['#57534e', '#e7dfd5', '#f5ebe0', '#fff7ed', '#fff7ed', '#ffffff', '#ffffff', '#ffffff', '#ffffff', '#ffffff', '#1c1917', '#1c1917', '#ffffff', '#1c1917'],
      bd: ['rgba(255,255,255,0.08)', '#57534e', '#78716c', '#fb923c', '#fb923c', '#f87171', '#fca5a5', '#fde047', '#fde047', '#fef08a', '#fef08a', '#ffffff', '#fde047', '#ffffff']
    },
    thermal: {
      bg: ['#0d0c22', '#151433', '#1e1b54', '#311d75', '#581c87', '#86198f', '#be185d', '#dc2626', '#ea580c', '#f59e0b', '#facc15', '#f97316', '#f43f5e', '#38bdf8'],
      fg: ['#312e81', '#c7d2fe', '#e0e7ff', '#ede9fe', '#f3e8ff', '#fae8ff', '#fce7f3', '#fee2e2', '#ffedd5', '#1c1917', '#1c1917', '#1c1917', '#ffffff', '#0f172a'],
      bd: ['rgba(255,255,255,0.08)', '#6366f1', '#818cf8', '#a78bfa', '#c084fc', '#e879f9', '#f472b6', '#f87171', '#fb923c', '#fde047', '#fef9c3', '#ffffff', '#ffffff', '#ffffff']
    },
    mono: {
      bg: ['#0c1018', '#141923', '#1d2432', '#273042', '#334155', '#475569', '#5a697f', '#6e7f98', '#94a3b8', '#cbd5e1', '#e2e8f0', '#f8fafc', '#e2e8f0', '#ffffff'],
      fg: ['#334155', '#94a3b8', '#cbd5e1', '#e2e8f0', '#f1f5f9', '#ffffff', '#ffffff', '#ffffff', '#0f172a', '#0f172a', '#0f172a', '#0f172a', '#0f172a', '#0f172a'],
      bd: ['rgba(255,255,255,0.07)', '#334155', '#475569', '#64748b', '#94a3b8', '#cbd5e1', '#e2e8f0', '#f1f5f9', '#e2e8f0', '#ffffff', '#ffffff', '#f97316', '#f97316', '#f97316']
    }
  });

  let depsPromise = null;
  let pendingDirectStart = null;

  function loadScriptFile(filename) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-f2-dep="${filename}"]`);
      if (existing && existing.dataset.loaded === '1') {
        resolve();
        return;
      }
      const script = document.createElement('script');
      const isLocal = window.location && window.location.protocol === 'file:';
      script.src = isLocal ? filename : `${filename}?v=1`;
      script.async = false;
      script.dataset.f2Dep = filename;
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
    if (window.Fusion2048Core && window.Fusion2048Logic) {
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

  function tileFontPx(cellPx, text) {
    const len = String(text).length;
    if (len <= 2) return Math.max(13, Math.round(cellPx * 0.44));
    if (len === 3) return Math.max(12, Math.round(cellPx * 0.36));
    if (len === 4) return Math.max(11, Math.round(cellPx * 0.30));
    return Math.max(10, Math.round(cellPx * 0.24));
  }

  // =========================================================================
  // KONTROLER INSTANCJI 2048
  // =========================================================================
  function createController(ctx, initialSavedData) {
    const core = window.Fusion2048Core;
    const logic = window.Fusion2048Logic;

    const ctrl = {
      ctx,
      screen: 'launcher', // 'launcher' | 'playing'
      st: null,
      history: ctx.history.create(50),
      shopOpen: true,
      winBannerVisible: false,
      fusionStuck: false,
      hintDir: null,
      hintReason: '',
      hintTimer: null,
      animTimer: null,
      resizeTimer: null,
      rootEl: null,
      contentEl: null,
      destroyed: false
    };

    // Przechwycenie przycisków Restart w pasku silnika — szybki start w bieżącym trybie
    const onCaptureRestart = () => {
      if (ctrl.screen === 'playing' && ctrl.st) {
        pendingDirectStart = {
          mode: ctrl.st.mode,
          option: ctrl.st.option,
          seed: core.randomSeed(),
          daily: false,
          ts: Date.now()
        };
      }
    };
    ['#btnStageRestart', '#btnOverlayRestart', '#btnEndPlayAgain'].forEach((sel) => {
      const btn = document.querySelector(sel);
      if (btn) ctx.on(btn, 'click', onCaptureRestart, true);
    });

    function clearTimers() {
      if (ctrl.hintTimer) { clearTimeout(ctrl.hintTimer); ctrl.hintTimer = null; }
      if (ctrl.animTimer) { clearTimeout(ctrl.animTimer); ctrl.animTimer = null; }
    }

    function clearHint() {
      if (ctrl.hintTimer) { clearTimeout(ctrl.hintTimer); ctrl.hintTimer = null; }
      ctrl.hintDir = null;
      ctrl.hintReason = '';
    }

    function playResultSound(res) {
      const s = ctx.sound;
      if (!s || !res) return;
      switch (res.sound) {
        case 'combo': s.playCombo(res.comboStep || 3); break;
        case 'tile':  s.playTile(2); break;
        case 'flag':  s.playFlag(true); break;
        case 'win':   s.playWin(); break;
        case 'lose':  s.playLose(); break;
        case 'error': s.playError(); break;
        default:      s.playClick(); break;
      }
    }

    function getSessionSummary(st) {
      const mMeta = core.MODE_MAP.get(st.mode);
      const name = mMeta ? mMeta.name : '2048';
      const maxT = logic.getMaxTile(st);
      if (st.mode === 'fusion') {
        return `${name} · Max: ${maxT} · Portfel: ${st.wallet} pkt · Wynik: ${st.score}`;
      }
      return `${name} · Max: ${maxT} · Wynik: ${st.score}`;
    }

    function persistSession() {
      if (ctrl.screen !== 'playing' || !ctrl.st || ctrl.st.lost || ctrl.st.mode === 'academy') return;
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
        if (titleEl) titleEl.textContent = mMeta ? `2048: ${mMeta.name}` : '2048';
        if (badgeEl) badgeEl.textContent = ctrl.st.daily ? 'Plansza Dnia' : (mMeta ? mMeta.badge : 'Liczby');
      } else {
        if (titleEl) titleEl.textContent = '2048 — Edycja Fuzji';
        if (badgeEl) badgeEl.textContent = 'Wybierz tryb';
      }
    }

    function syncEngineHud() {
      if (ctrl.screen === 'playing' && ctrl.st) {
        ctx.setScore(ctrl.st.score);
        ctx.setMoves(ctrl.st.moves);
        const allowUndo = ctrl.st.mode !== 'fusion' && !ctrl.st.lost && ctrl.history.canUndo();
        ctx.setUndoAvailable(allowUndo);
        ctx.setHintAvailable(!ctrl.st.lost && !ctrl.fusionStuck);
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
      wrap.className = 'f2-subbar';

      const palDots = core.PALETTES.map((p) => `
        <button type="button" class="f2-pal-dot ${meta.palette === p.id ? 'active' : ''}" data-f2-pal="${core.esc(p.id)}" style="background:${core.esc(p.swatch)};" title="Paleta: ${core.esc(p.label)}" aria-label="Paleta ${core.esc(p.label)}"></button>
      `).join('');

      if (ctrl.screen === 'launcher') {
        wrap.innerHTML = `
          <div class="f2-subbar-group">
            <span class="f2-pill-tag">6 trybów · Akademia · Hex · 3x3x3 · 10 Gadżetów</span>
          </div>
          <div class="f2-subbar-group">
            <div class="f2-pal-dots" title="Paleta kolorów kafelków">${palDots}</div>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-f2-cmd="guide">Instrukcja</button>
          </div>
        `;
      } else {
        const st = ctrl.st;
        const hintAuto = meta.hintMode === 'auto';
        const seedTxt = st.mode === 'academy'
          ? `Akademia · ${st.option === 'corner' ? 'Narożnik' : (st.option === 'snake' ? 'Wąż' : 'Ratunek')}`
          : (st.daily ? `Dnia #${st.seed}` : `Seed #${st.seed}`);

        const academyToggle = st.mode === 'academy'
          ? `<button type="button" class="mg-btn ${meta.academyGuard ? 'mg-btn-primary' : 'mg-btn-ghost'} mg-btn-xs" data-f2-cmd="toggleGuard" title="Ostrzega przed wysunięciem największego kafelka z rogu w trakcie lekcji">
               ${meta.academyGuard ? 'Ochrona rogu: WŁ' : 'Ochrona rogu: WYŁ'}
             </button>`
          : '';

        wrap.innerHTML = `
          <div class="f2-subbar-group">
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-f2-cmd="launcher">Zmień tryb</button>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-f2-cmd="guide">Instrukcja</button>
            <button type="button" class="mg-btn ${hintAuto ? 'mg-btn-primary' : 'mg-btn-ghost'} mg-btn-xs" data-f2-cmd="toggleHintMode" title="Przełącz działanie przycisku Pomocy (H)">
              ${hintAuto ? 'Pomoc: Auto-ruch' : 'Pomoc: Podświetl'}
            </button>
            ${academyToggle}
          </div>
          <div class="f2-subbar-group">
            <span class="f2-pill-tag">${core.esc(seedTxt)}</span>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-f2-cmd="replaySeed">Powtórz</button>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-f2-cmd="newBoard">Nowa gra</button>
            <div class="f2-pal-dots" title="Paleta kolorów kafelków">${palDots}</div>
          </div>
        `;
      }

      wrap.addEventListener('click', (e) => {
        const palBtn = e.target.closest('[data-f2-pal]');
        if (palBtn) {
          meta.palette = palBtn.dataset.f2Pal;
          core.saveMeta();
          if (ctrl.rootEl) ctrl.rootEl.dataset.palette = meta.palette;
          if (ctx.sound) ctx.sound.playClick();
          renderSubbar();
          if (ctrl.screen === 'playing' && ctrl.st && ctrl.st.topology === 'hex') {
            renderPlayingView(false);
          }
          return;
        }

        const btn = e.target.closest('[data-f2-cmd]');
        if (!btn) return;
        const cmd = btn.dataset.f2Cmd;

        if (cmd === 'guide') {
          core.openGuideModal(ctrl.screen === 'playing' && ctrl.st && ctrl.st.mode === 'fusion' ? 'controls' : 'modes');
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
              ? 'Pomoc (H): doradca AI sam przesunie planszę w optymalnym kierunku.'
              : 'Pomoc (H): doradca AI tylko wskaże kierunek i wyjaśni powód.',
            'info'
          );
        } else if (cmd === 'toggleGuard') {
          meta.academyGuard = !meta.academyGuard;
          core.saveMeta();
          if (ctx.sound) ctx.sound.playToggle(meta.academyGuard);
          renderSubbar();
        } else if (cmd === 'replaySeed' && ctrl.st) {
          startMode({ mode: ctrl.st.mode, option: ctrl.st.option, seed: ctrl.st.seed, daily: ctrl.st.daily });
          ctx.toast('Zrestartowano dokładnie to samo rozdanie.', 'info');
        } else if (cmd === 'newBoard' && ctrl.st) {
          startMode({ mode: ctrl.st.mode, option: ctrl.st.option, seed: core.randomSeed(), daily: false });
        }
      });

      ctx.setSubbar(wrap);
    }

    // =======================================================================
    // EKRAN WYBORU TRYBÓW ORAZ START / WZNOWIENIE PARTII
    // =======================================================================
    function openLauncher() {
      clearTimers();
      clearHint();
      ctrl.screen = 'launcher';
      ctrl.winBannerVisible = false;
      ctrl.fusionStuck = false;
      updateStageHeader();
      renderSubbar();
      syncEngineHud();

      if (!ctrl.contentEl) return;
      const saved = ctx.loadSession() || (initialSavedData ? {
        data: initialSavedData,
        score: ctx.getScore(),
        moves: ctx.getMoves(),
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
      clearTimers();
      clearHint();
      ctrl.screen = 'playing';
      ctrl.winBannerVisible = false;
      ctrl.fusionStuck = false;
      ctrl.history.clear();
      ctrl.st = logic.createGameState({
        mode: cfg.mode,
        option: cfg.option,
        seed: cfg.seed || core.randomSeed(),
        daily: Boolean(cfg.daily)
      });

      ctx.setTime(0);
      ctx.setScore(ctrl.st.score);
      ctx.setMoves(0);

      updateStageHeader();
      renderSubbar();
      renderPlayingView(false);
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

      clearTimers();
      clearHint();
      ctrl.screen = 'playing';
      ctrl.winBannerVisible = false;
      ctrl.fusionStuck = restored.mode === 'fusion' && !logic.canAnyMove(restored);
      ctrl.history.clear();
      ctrl.st = restored;

      if (typeof saved.timeSec === 'number') ctx.setTime(saved.timeSec);
      ctx.setScore(ctrl.st.score || 0);
      ctx.setMoves(ctrl.st.moves || 0);

      updateStageHeader();
      renderSubbar();
      renderPlayingView(false);

      if (ctx.sound) ctx.sound.playStart();
      ctx.toast(`Wznowiono: ${getSessionSummary(ctrl.st)}`, 'ok');
    }

    // =======================================================================
    // OBLICZANIE ROZMIARÓW I RENDEROWANIE PLANSZ (2D / HEX / SZEŚCIAN 3x3x3)
    // =======================================================================
    function computeRectMetrics(size) {
      const rect = ctrl.rootEl ? ctrl.rootEl.getBoundingClientRect() : { width: 640 };
      const avail = Math.max(250, Math.min(460, (rect.width || 640) - 34));
      const gap = size >= 6 ? 6 : (size === 5 ? 7 : 9);
      const pad = size >= 6 ? 8 : 10;
      const cell = Math.max(38, Math.floor((avail - pad * 2 - gap * (size - 1)) / size));
      return { cell, gap, pad };
    }

    function buildTileInnerHtml(tile, cellPx, isFibonacci) {
      if (!tile) return '';
      if (tile.special === 'rubble') {
        return `<div class="f2-tile-inner">${core.renderIcon('rubble', Math.max(18, Math.round(cellPx * 0.46)))}</div>`;
      }

      const label = tile.special === 'wild' ? 'WILD' : String(tile.val);
      const fs = tileFontPx(cellPx, label);
      let badge = '';
      if (tile.special === 'gold') {
        badge = '<span class="f2-tile-badge f2-badge-gold">x2</span>';
      } else if (tile.special === 'ice') {
        badge = `<span class="f2-tile-badge f2-badge-ice">${core.renderIcon('ice', 10)}${tile.counter}</span>`;
      } else if (tile.special === 'overload') {
        badge = `<span class="f2-tile-badge f2-badge-over">${tile.counter}</span>`;
      }

      return `${badge}<div class="f2-tile-inner" style="font-size:${fs}px;">${core.esc(label)}</div>`;
    }

    function buildSingleTileElHtml(tile, idx, size, metrics, opts = {}) {
      const r = Math.floor(idx / size);
      const c = idx % size;
      const x = c * (metrics.cell + metrics.gap);
      const y = r * (metrics.cell + metrics.gap);
      const tier = tile.special === 'wild' || tile.special === 'rubble'
        ? 0
        : core.getTileTier(tile.val, opts.isFibonacci);

      const cls = ['f2-tile'];
      if (tile.special === 'gold') cls.push('is-gold');
      else if (tile.special === 'ice') cls.push('is-ice');
      else if (tile.special === 'overload') cls.push('is-overload');
      else if (tile.special === 'rubble') cls.push('is-rubble');
      else if (tile.special === 'wild') cls.push('is-wild');

      if (opts.allowFlags) {
        if (tile.isNew) cls.push('is-new');
        if (tile.merged) cls.push('is-merged');
      }
      if (opts.clickable) cls.push('is-clickable');
      if (opts.selected) cls.push('is-selected');

      const slideAttr = opts.slideToIdx !== undefined ? ` data-slide-to="${opts.slideToIdx}"` : '';
      return `
        <div class="${cls.join(' ')}" data-cell-idx="${idx}" data-tier="${tier}"${slideAttr} style="transform:translate3d(${x}px,${y}px,0);">
          ${buildTileInnerHtml(tile, metrics.cell, opts.isFibonacci)}
        </div>
      `;
    }

    function buildSettledTileLayerHtml(st, metrics) {
      const clickable = Boolean(st.mode === 'fusion' && st.armedGadget);
      const parts = [];
      for (let i = 0; i < st.cells.length; i++) {
        const t = st.cells[i];
        if (!t) continue;
        parts.push(buildSingleTileElHtml(t, i, st.size, metrics, {
          isFibonacci: st.isFibonacci,
          allowFlags: true,
          clickable,
          selected: st.swapFirstIdx === i
        }));
      }
      return parts.join('');
    }

    function buildSlidingTileLayerHtml(st, metrics) {
      const movedDsts = new Set();
      const mergedDsts = new Set();
      const parts = [];

      for (let i = 0; i < st.lastEvents.length; i++) {
        const ev = st.lastEvents[i];
        if (ev.type === 'move') {
          movedDsts.add(ev.toIdx);
          parts.push(buildSingleTileElHtml(ev.tile, ev.fromIdx, st.size, metrics, {
            isFibonacci: st.isFibonacci,
            allowFlags: false,
            slideToIdx: ev.toIdx
          }));
        } else if (ev.type === 'mergeSrc') {
          mergedDsts.add(ev.toIdx);
          parts.push(buildSingleTileElHtml(ev.tile, ev.fromIdx, st.size, metrics, {
            isFibonacci: st.isFibonacci,
            allowFlags: false,
            slideToIdx: ev.toIdx
          }));
        }
      }

      // Kafelki, które się nie poruszyły i nie są nowo zespawnowane ani wynikowe z fuzji
      for (let i = 0; i < st.cells.length; i++) {
        const t = st.cells[i];
        if (!t || t.isNew || movedDsts.has(i) || mergedDsts.has(i)) continue;
        parts.push(buildSingleTileElHtml(t, i, st.size, metrics, {
          isFibonacci: st.isFibonacci,
          allowFlags: false
        }));
      }
      return parts.join('');
    }

    function buildRectBoardHtml(st, metrics, animateSlide) {
      const bgSlots = new Array(st.size * st.size)
        .fill(0)
        .map((_, idx) => `<div class="f2-bg-slot" data-bg-idx="${idx}"></div>`)
        .join('');

      const layerHtml = animateSlide
        ? buildSlidingTileLayerHtml(st, metrics)
        : buildSettledTileLayerHtml(st, metrics);

      return `
        <div class="f2-board-shell" id="f2BoardShell" style="--f2-size:${st.size};--f2-cell:${metrics.cell}px;--f2-gap:${metrics.gap}px;--f2-pad:${metrics.pad}px;">
          <div class="f2-cell-bg-grid">${bgSlots}</div>
          <div class="f2-tile-layer" id="f2TileLayer">${layerHtml}</div>
        </div>
      `;
    }

    function buildHexBoardHtml(st) {
      const meta = core.loadMeta();
      const pal = HEX_PALETTE_COLORS[meta.palette] || HEX_PALETTE_COLORS.neon;
      const radius = st.geo.radius;
      const rect = ctrl.rootEl ? ctrl.rootEl.getBoundingClientRect() : { width: 520 };
      const avail = Math.max(260, Math.min(460, (rect.width || 520) - 24));
      const R = Math.max(20, Math.min(radius === 2 ? 36 : 27, Math.floor(avail / ((radius * 2 + 1) * Math.sqrt(3) + 1.2))));
      const svgW = Math.ceil((radius * 2 + 1.5) * Math.sqrt(3) * R + 24);
      const svgH = Math.ceil((radius * 2) * 1.5 * R + 2.4 * R + 24);
      const cx0 = svgW / 2;
      const cy0 = svgH / 2;
      const rDraw = R - 2;

      const polyPts = (cx, cy) => {
        const pts = [];
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI / 180) * (60 * k - 90);
          pts.push(`${(cx + rDraw * Math.cos(ang)).toFixed(1)},${(cy + rDraw * Math.sin(ang)).toFixed(1)}`);
        }
        return pts.join(' ');
      };

      const hexNodes = st.geo.coords.map((p) => {
        const cx = cx0 + R * Math.sqrt(3) * (p.q + p.r / 2);
        const cy = cy0 + R * 1.5 * p.r;
        const tile = st.cells[p.index];
        const tier = tile ? core.getTileTier(tile.val, false) : 0;
        const fill = pal.bg[tier] || pal.bg[0];
        const stroke = pal.bd[tier] || pal.bd[0];
        const fg = pal.fg[tier] || pal.fg[0];
        const text = tile ? String(tile.val) : '';
        const fs = text ? tileFontPx(R * 1.65, text) : 12;

        return `
          <g>
            <polygon class="f2-hex-cell" points="${polyPts(cx, cy)}" fill="${fill}" stroke="${stroke}"/>
            ${text ? `<text class="f2-hex-txt" x="${cx.toFixed(1)}" y="${(cy + fs * 0.35).toFixed(1)}" text-anchor="middle" font-size="${fs}" fill="${fg}">${core.esc(text)}</text>` : ''}
          </g>
        `;
      }).join('');

      const mkDirBtn = (dir, label, keyHint) => `
        <button type="button" class="f2-dir-btn ${ctrl.hintDir === dir ? 'is-hint-dir' : ''}" data-move-dir="${dir}">
          <span>${label}</span>
          <small style="opacity:0.62;">(${keyHint})</small>
        </button>
      `;

      return `
        <div class="f2-hex-wrap">
          <svg class="f2-hex-svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" role="grid" aria-label="Plansza 2048 Hex">
            ${hexNodes}
          </svg>
          <div class="f2-dir-pad">
            ${mkDirBtn('upLeft', 'Góra-Lewo', 'Q')}
            ${mkDirBtn('upRight', 'Góra-Prawo', 'E')}
            ${mkDirBtn('left', 'Lewo', 'A')}
            ${mkDirBtn('right', 'Prawo', 'D')}
            ${mkDirBtn('downLeft', 'Dół-Lewo', 'Z')}
            ${mkDirBtn('downRight', 'Dół-Prawo', 'C')}
          </div>
        </div>
      `;
    }

    function buildCubeBoardHtml(st) {
      const layerSpecs = [
        { z: 0, title: 'Warstwa 1 · Góra',   color: '#fbbf24' },
        { z: 1, title: 'Warstwa 2 · Środek', color: '#38bdf8' },
        { z: 2, title: 'Warstwa 3 · Dół',    color: '#a78bfa' }
      ];

      const layersHtml = layerSpecs.map((spec) => {
        const cells = [];
        for (let i = spec.z * 9; i < spec.z * 9 + 9; i++) {
          const t = st.cells[i];
          const tier = t ? core.getTileTier(t.val, false) : 0;
          const txt = t ? String(t.val) : '';
          const fs = txt ? tileFontPx(58, txt) : 14;
          cells.push(`<div class="f2-layer-cell ${t ? 'has-val' : ''}" data-tier="${tier}" style="font-size:${fs}px;">${core.esc(txt)}</div>`);
        }
        return `
          <div class="f2-layer-card" style="border-color:color-mix(in srgb, ${spec.color} 46%, rgba(255,255,255,0.12));">
            <div class="f2-layer-head" style="color:${spec.color};">
              <span>${spec.title}</span>
              <span style="opacity:0.65;">Z=${spec.z + 1}</span>
            </div>
            <div class="f2-layer-grid">${cells.join('')}</div>
          </div>
        `;
      }).join('');

      const mkBtn = (dir, ico, txt, key) => `
        <button type="button" class="f2-dir-btn ${ctrl.hintDir === dir ? 'is-hint-dir' : ''}" data-move-dir="${dir}">
          ${core.renderIcon(ico, 14)}<span>${txt}</span><small style="opacity:0.62;">(${key})</small>
        </button>
      `;

      return `
        <div class="f2-cube-layers">${layersHtml}</div>
        <div class="f2-dir-pad">
          ${mkBtn('layerUp', 'layerUp', 'W górę warstw', 'Q')}
          ${mkBtn('layerDown', 'layerDn', 'W głąb warstw', 'E')}
          ${mkBtn('left', 'left', 'Lewo', 'A')}
          ${mkBtn('up', 'up', 'Góra', 'W')}
          ${mkBtn('down', 'down', 'Dół', 'S')}
          ${mkBtn('right', 'right', 'Prawo', 'D')}
        </div>
      `;
    }

    // =======================================================================
    // PANEL MENTORA (AKADEMIA 2048) I SKLEP 10 GADŻETÓW (MECEPY FUZJA)
    // =======================================================================
    function buildAcademyMentorHtml(st) {
      const g = logic.getAcademyGuidance(st);
      if (!g) return '';

      const doneSet = core.getCompletedLessons();
      const lessonBtns = [
        { id: 'corner', label: '1. Narożnik' },
        { id: 'snake',  label: '2. Wąż' },
        { id: 'rescue', label: '3. Ratunek' }
      ].map((l) => `
        <button type="button" class="f2-m-opt ${st.option === l.id ? 'active' : ''}" style="flex:0 0 auto;--m-acc:#34d399;" data-ac-switch="${l.id}">
          ${l.label}${doneSet.has(l.id) ? ' · OK' : ''}
        </button>
      `).join('');

      const rightBtns = g.done
        ? (g.nextOpt
            ? `<button type="button" class="mg-btn mg-btn-primary mg-btn-xs" data-ac-switch="${g.nextOpt}">${core.esc(g.nextLabel)}</button>`
            : `<button type="button" class="mg-btn mg-btn-primary mg-btn-xs" id="btnAcExit">Wróć do wyboru 6 trybów</button>`)
        : `
            <div class="mg-btn-row">
              <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" id="btnAcShowDir">Pokaż kierunek</button>
              <button type="button" class="mg-btn mg-btn-primary mg-btn-xs" id="btnAcAutoStep">Wykonaj za mnie</button>
            </div>
          `;

      return `
        <section class="f2-mentor-panel" aria-live="polite">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">${lessonBtns}</div>
          <div class="f2-mentor-head">
            <div class="f2-mentor-title">
              ${core.renderIcon('cap', 18)}
              <span>${core.esc(g.title)}</span>
            </div>
            <span class="f2-pill-tag">${core.esc(g.stageLabel)}</span>
          </div>
          <div class="f2-mentor-body">${core.esc(g.explanation)}</div>
          <div class="f2-health-bar">
            <span><strong>Zdrowie planszy:</strong> ${core.esc(g.health.summary)}</span>
            <span>Cel lekcji: <strong>${st.targetTile}</strong></span>
          </div>
          <div class="f2-mentor-actions">
            <span style="font-size:0.72rem;color:#94a3b8;">Użyj strzałek, WASD albo gestu swipe na planszy.</span>
            ${rightBtns}
          </div>
        </section>
      `;
    }

    function buildFusionDockHtml(st) {
      const buffs = [];
      if (st.buffs.stasisMoves > 0) {
        buffs.push(`<span class="f2-buff-chip">Staza Spawnu: ${st.buffs.stasisMoves} ruchów</span>`);
      }
      if (st.combo >= 2) {
        buffs.push(`<span class="f2-buff-chip" style="border-color:#fbbf24;color:#fde68a;">Combo x${st.combo}</span>`);
      }

      const invEntries = Object.entries(st.inventory).filter(([, qty]) => qty > 0);
      const invHtml = invEntries.length
        ? invEntries.map(([gid, qty]) => {
            const g = core.GADGET_MAP.get(gid);
            if (!g) return '';
            const armed = st.armedGadget === gid;
            return `
              <button type="button" class="f2-inv-btn ${armed ? 'is-armed' : ''}" data-use-gadget="${core.esc(gid)}" title="${core.esc(g.desc)}">
                ${core.renderIcon(gid, 15)}
                <span>${core.esc(g.name)}</span>
                <span class="f2-inv-qty">${qty}</span>
              </button>
            `;
          }).join('')
        : '<span style="font-size:0.74rem;color:#64748b;">Ekwipunek pusty — rób serie fuzji i kupuj jednorazowe gadżety w Sklepie poniżej.</span>';

      const affordable = core.GADGET_CATALOG.filter((g) => st.wallet >= core.getGadgetPrice(g.id, st.fusionDiff)).length;

      const shopCards = ctrl.shopOpen
        ? `<div class="f2-shop-grid">${core.GADGET_CATALOG.map((g) => {
            const price = core.getGadgetPrice(g.id, st.fusionDiff);
            const canBuy = st.wallet >= price && !st.lost;
            const owned = st.inventory[g.id] || 0;
            return `
              <div class="f2-shop-card">
                <div class="f2-shop-top">
                  <span class="f2-shop-name">${core.renderIcon(g.id, 14)}<span>${core.esc(g.name)}</span></span>
                  ${owned > 0 ? `<span style="font-size:0.65rem;color:#34d399;">${owned}</span>` : ''}
                </div>
                <div class="f2-shop-desc">${core.esc(g.desc)}</div>
                <button type="button" class="f2-shop-buy" data-buy-gadget="${core.esc(g.id)}" ${canBuy ? '' : 'disabled'}>
                  Kup · ${price} pkt
                </button>
              </div>
            `;
          }).join('')}</div>`
        : '';

      const armedBanner = st.armedGadget && core.GADGET_MAP.has(st.armedGadget)
        ? `<div style="padding:7px 10px;border-radius:9px;background:rgba(249,115,22,0.18);border:1px solid rgba(249,115,22,0.55);font-size:0.76rem;color:#fed7aa;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
             <span>Uzbrojono: <strong>${core.esc(core.GADGET_MAP.get(st.armedGadget).name)}</strong> — ${st.armedGadget === 'swap' ? (st.swapFirstIdx >= 0 ? 'kliknij docelowe pole do zamiany.' : 'kliknij pierwszy kafelek.') : 'kliknij wybrany kafelek na planszy.'}</span>
             <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" id="btnF2CancelArm">Anuluj</button>
           </div>`
        : '';

      return `
        <section class="f2-fusion-dock" aria-label="Ekwipunek i Sklep Gadżetów">
          <div class="f2-fusion-head">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <span class="f2-wallet-pill">${core.renderIcon('coin', 15)}<span>Kredyty: ${st.wallet} pkt</span></span>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">${buffs.join('')}</div>
            </div>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" id="btnF2ToggleShop">
              ${ctrl.shopOpen ? 'Zwiń Sklep Gadżetów' : `Sklep Gadżetów (stać Cię na ${affordable}/10)`}
            </button>
          </div>
          ${armedBanner}
          <div class="f2-inv-row">${invHtml}</div>
          ${shopCards}
        </section>
      `;
    }

    // =======================================================================
    // GŁÓWNY RENDER WIDOKU ROZGRYWKI + PŁYNNA ANIMACJA LOTU KAFELKÓW 2D
    // =======================================================================
    function renderPlayingView(animateSlide = false) {
      if (ctrl.destroyed || ctrl.screen !== 'playing' || !ctrl.st || !ctrl.contentEl) return;
      if (ctrl.animTimer) { clearTimeout(ctrl.animTimer); ctrl.animTimer = null; }

      const st = ctrl.st;
      const maxTile = logic.getMaxTile(st);
      const emptyCnt = logic.getEmptyCount(st);
      const shouldSlide = Boolean(
        animateSlide &&
        st.topology === 'rect' &&
        !core.isReducedMotion() &&
        st.lastEvents &&
        st.lastEvents.length > 0
      );

      const diffCfg = st.mode === 'fusion' ? core.FUSION_DIFF_MAP.get(st.fusionDiff) : null;
      const extraHud = st.mode === 'fusion'
        ? `
            <div class="f2-hud-item"><span>Poziom</span><strong style="color:var(--mg-accent,#f97316);">${core.esc(diffCfg ? diffCfg.label : 'Standard')}</strong></div>
            <div class="f2-hud-item"><span>Kredyty</span><strong style="color:#fbbf24;">${st.wallet} pkt</strong></div>
          `
        : `<div class="f2-hud-item"><span>Cel</span><strong>${st.keepPlaying ? 'Bez limitu' : st.targetTile}</strong></div>`;

      const winBanner = ctrl.winBannerVisible && st.mode !== 'academy'
        ? `
            <div class="f2-resume-banner">
              <div>
                <strong>Osiągnięto cel ${st.targetTile}!</strong>
                <span>Twój rekord został już zapisany. Możesz grać dalej bez limitu (4096, 8192...) albo zakończyć partię.</span>
              </div>
              <div class="mg-btn-row">
                <button type="button" class="mg-btn mg-btn-primary mg-btn-xs" id="btnF2KeepPlaying">Graj dalej</button>
                <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" id="btnF2FinishWin">Zakończ i podsumuj</button>
              </div>
            </div>
          `
        : '';

      const stuckBanner = ctrl.fusionStuck && st.mode === 'fusion' && !st.lost
        ? `
            <div class="f2-resume-banner" style="background:linear-gradient(125deg,rgba(251,191,36,0.18),rgba(15,23,42,0.9));border-color:rgba(251,191,36,0.55);">
              <div>
                <strong>Plansza zablokowana!</strong>
                <span style="color:#fde68a;">Użyj lub kup gadżet ratunkowy (np. Młot, Odkurzacz, Zamiana, Cofnięcie 3) albo zakończ partię.</span>
              </div>
              <button type="button" class="mg-btn mg-btn-warn mg-btn-xs" id="btnF2AcceptEnd">Zakończ partię</button>
            </div>
          `
        : '';

      const hintBanner = ctrl.hintDir
        ? `
            <div class="f2-hint-banner">
              <span>Doradca AI: <strong>${core.esc(logic.DIR_LABELS[ctrl.hintDir] || ctrl.hintDir)}</strong> — ${core.esc(ctrl.hintReason)}</span>
              <button type="button" class="mg-btn mg-btn-primary mg-btn-xs" id="btnF2ExecHint">Wykonaj</button>
            </div>
          `
        : '';

      let boardHtml = '';
      let rectMetrics = null;
      if (st.topology === 'hex') {
        boardHtml = buildHexBoardHtml(st);
      } else if (st.topology === 'cube') {
        boardHtml = buildCubeBoardHtml(st);
      } else {
        rectMetrics = computeRectMetrics(st.size);
        boardHtml = buildRectBoardHtml(st, rectMetrics, shouldSlide);
      }

      ctrl.contentEl.innerHTML = `
        <div class="f2-hud-bar">
          <div class="f2-hud-metrics">
            <div class="f2-hud-item"><span>Max kafelek</span><strong style="color:#38bdf8;">${maxTile}</strong></div>
            <div class="f2-hud-item"><span>Wolne</span><strong>${emptyCnt}/${st.cells.length}</strong></div>
            <div class="f2-hud-item"><span>Combo</span><strong style="color:#fbbf24;">x${Math.max(1, st.combo)}</strong></div>
            ${extraHud}
          </div>
          <div style="font-size:0.72rem;color:#94a3b8;">
            ${st.topology === 'hex' ? 'Klawisze Q/E/A/D/Z/C lub 6-kierunkowy swipe' : (st.topology === 'cube' ? 'WASD/Strzałki + Q/E (warstwy)' : 'Strzałki, WASD lub swipe')}
          </div>
        </div>

        ${winBanner}
        ${stuckBanner}
        ${hintBanner}

        <div class="f2-stage-area" id="f2StageArea">${boardHtml}</div>

        ${st.mode === 'academy' ? buildAcademyMentorHtml(st) : ''}
        ${st.mode === 'fusion' ? buildFusionDockHtml(st) : ''}
      `;

      bindPlayingEvents();
      syncEngineHud();

      // Animacja przesuwu kafelków (klatka 1 -> transform do celu -> klatka 2 ze stanem docelowym + pop/spawn)
      if (shouldSlide && rectMetrics) {
        const layer = ctrl.contentEl.querySelector('#f2TileLayer');
        if (layer) {
          requestAnimationFrame(() => {
            if (ctrl.destroyed || !layer.isConnected) return;
            const movers = layer.querySelectorAll('[data-slide-to]');
            for (let i = 0; i < movers.length; i++) {
              const el = movers[i];
              const dst = Number(el.dataset.slideTo);
              const r = Math.floor(dst / st.size);
              const c = dst % st.size;
              const x = c * (rectMetrics.cell + rectMetrics.gap);
              const y = r * (rectMetrics.cell + rectMetrics.gap);
              el.style.transform = `translate3d(${x}px,${y}px,0)`;
            }
          });

          ctrl.animTimer = setTimeout(() => {
            ctrl.animTimer = null;
            if (ctrl.destroyed || ctrl.screen !== 'playing' || !ctrl.st || !layer.isConnected) return;
            layer.innerHTML = buildSettledTileLayerHtml(ctrl.st, rectMetrics);
            st.lastEvents = [];
            for (let i = 0; i < st.cells.length; i++) {
              if (st.cells[i]) {
                st.cells[i].isNew = false;
                st.cells[i].merged = false;
              }
            }
          }, 135);
        }
      } else {
        st.lastEvents = [];
        for (let i = 0; i < st.cells.length; i++) {
          if (st.cells[i]) {
            st.cells[i].isNew = false;
            st.cells[i].merged = false;
          }
        }
      }
    }

    function bindPlayingEvents() {
      const host = ctrl.contentEl;
      if (!host || !ctrl.st) return;

      // Przyciski kierunkowe (Hex / Sześcian)
      host.querySelectorAll('[data-move-dir]').forEach((b) => {
        b.addEventListener('click', () => handleMove(b.dataset.moveDir));
      });

      // Baner wygranej (Kontynuacja bez limitu lub zakończenie)
      const keepBtn = host.querySelector('#btnF2KeepPlaying');
      if (keepBtn) {
        keepBtn.addEventListener('click', () => {
          ctrl.st.keepPlaying = true;
          ctrl.winBannerVisible = false;
          if (ctx.sound) ctx.sound.playClick();
          renderPlayingView(false);
          persistSession();
        });
      }
      const finWinBtn = host.querySelector('#btnF2FinishWin');
      if (finWinBtn) {
        finWinBtn.addEventListener('click', () => finishMatch(true));
      }
      const accEndBtn = host.querySelector('#btnF2AcceptEnd');
      if (accEndBtn) {
        accEndBtn.addEventListener('click', () => finishMatch(ctrl.st.won));
      }

      // Wykonanie podpowiedzi z banera
      const execHintBtn = host.querySelector('#btnF2ExecHint');
      if (execHintBtn && ctrl.hintDir) {
        execHintBtn.addEventListener('click', () => {
          const d = ctrl.hintDir;
          clearHint();
          handleMove(d);
        });
      }

      // Akademia 2048
      host.querySelectorAll('[data-ac-switch]').forEach((b) => {
        b.addEventListener('click', () => {
          startMode({ mode: 'academy', option: b.dataset.acSwitch, seed: core.randomSeed(), daily: false });
        });
      });
      const acExit = host.querySelector('#btnAcExit');
      if (acExit) acExit.addEventListener('click', () => openLauncher());

      const acShow = host.querySelector('#btnAcShowDir');
      if (acShow) {
        acShow.addEventListener('click', () => {
          const g = logic.getAcademyGuidance(ctrl.st);
          if (g && g.recommendedDir) {
            showHintBanner(g.recommendedDir, g.explanation);
            if (ctx.sound) ctx.sound.playHint();
          }
        });
      }
      const acAuto = host.querySelector('#btnAcAutoStep');
      if (acAuto) {
        acAuto.addEventListener('click', () => {
          const g = logic.getAcademyGuidance(ctrl.st);
          if (g && g.recommendedDir) handleMove(g.recommendedDir, { bypassGuard: true });
        });
      }

      // Sklep i Ekwipunek MECEPY FUZJA
      const shopBtn = host.querySelector('#btnF2ToggleShop');
      if (shopBtn) {
        shopBtn.addEventListener('click', () => {
          ctrl.shopOpen = !ctrl.shopOpen;
          if (ctx.sound) ctx.sound.playClick();
          renderPlayingView(false);
        });
      }
      const cancelArm = host.querySelector('#btnF2CancelArm');
      if (cancelArm) {
        cancelArm.addEventListener('click', () => {
          ctrl.st.armedGadget = null;
          ctrl.st.swapFirstIdx = -1;
          if (ctx.sound) ctx.sound.playClick();
          renderPlayingView(false);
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
          renderPlayingView(false);
          persistSession();
        });
      });
      host.querySelectorAll('[data-use-gadget]').forEach((b) => {
        b.addEventListener('click', () => triggerGadgetUse(b.dataset.useGadget, -1));
      });

      // Klikanie kafelków przy uzbrojonym gadżecie w MECEPY FUZJA + obsługa gestu Swipe
      const stageArea = host.querySelector('#f2StageArea');
      if (stageArea) {
        stageArea.addEventListener('click', (e) => {
          if (!ctrl.st || ctrl.st.mode !== 'fusion' || !ctrl.st.armedGadget) return;
          const tileEl = e.target.closest('[data-cell-idx]');
          const bgEl = e.target.closest('[data-bg-idx]');
          const idx = tileEl ? Number(tileEl.dataset.cellIdx) : (bgEl ? Number(bgEl.dataset.bgIdx) : -1);
          if (idx >= 0) triggerGadgetUse(ctrl.st.armedGadget, idx);
        });

        let sx = 0;
        let sy = 0;
        let tracking = false;

        stageArea.addEventListener('touchstart', (e) => {
          if (!e.touches || e.touches.length !== 1) return;
          if (e.target.closest('button')) return;
          sx = e.touches[0].clientX;
          sy = e.touches[0].clientY;
          tracking = true;
        }, { passive: true });

        stageArea.addEventListener('touchend', (e) => {
          if (!tracking || !e.changedTouches || !e.changedTouches.length) return;
          tracking = false;
          const dx = e.changedTouches[0].clientX - sx;
          const dy = e.changedTouches[0].clientY - sy;
          if (Math.hypot(dx, dy) < 28) return;

          if (ctrl.st && ctrl.st.topology === 'hex') {
            const ang = Math.atan2(dy, dx) * (180 / Math.PI);
            let dir = 'right';
            if (ang >= -30 && ang < 30) dir = 'right';
            else if (ang >= 30 && ang < 90) dir = 'downRight';
            else if (ang >= 90 && ang < 150) dir = 'downLeft';
            else if (ang >= 150 || ang < -150) dir = 'left';
            else if (ang >= -150 && ang < -90) dir = 'upLeft';
            else dir = 'upRight';
            handleMove(dir);
          } else {
            const dir = Math.abs(dx) > Math.abs(dy)
              ? (dx > 0 ? 'right' : 'left')
              : (dy > 0 ? 'down' : 'up');
            handleMove(dir);
          }
        }, { passive: true });
      }
    }

    // =======================================================================
    // WYKONANIE RUCHU, GADŻETÓW, UNDO, POMOCY AI I ZAKOŃCZENIA
    // =======================================================================
    function handleMove(dir, opts = {}) {
      if (ctrl.destroyed || ctrl.screen !== 'playing' || !ctrl.st || ctrl.st.lost) return;
      const st = ctrl.st;

      // Jeśli uzbrojony gadżet, ruch anuluje celowanie
      if (st.armedGadget) {
        st.armedGadget = null;
        st.swapFirstIdx = -1;
      }

      // Ochrona narożnika w Akademii (dla lekcji Narożnik i Wąż)
      if (st.mode === 'academy' && !opts.bypassGuard) {
        const meta = core.loadMeta();
        if (meta.academyGuard && (st.option === 'corner' || st.option === 'snake') && !st.won) {
          const sim = logic.simulateMove(st, dir);
          if (sim.moved) {
            const prevMax = logic.getMaxTile(st);
            const wasInCorner = st.cells[0] && st.cells[0].val === prevMax;
            const nextInCorner = sim.nextCells[0] && sim.nextCells[0].val >= prevMax;
            if (wasInCorner && !nextInCorner) {
              if (ctx.sound) ctx.sound.playWarn();
              ctx.fx.shake(ctrl.rootEl);
              ctx.toast('Ochrona rogu: ten ruch wysunąłby największy kafelek z lewego górnego rogu! Spróbuj kierunku z podpowiedzi mentora.', 'warn');
              return;
            }
          }
        }
      }

      const snap = logic.serializeState(st);
      const res = logic.applyMove(st, dir);
      if (!res.ok) {
        if (ctx.sound) ctx.sound.playError();
        return;
      }

      ctrl.history.push(snap);
      clearHint();
      ctrl.fusionStuck = Boolean(res.stuck && st.mode === 'fusion');

      playResultSound(res);
      if (res.rubbleCreated > 0) ctx.fx.shake(ctrl.rootEl);
      if (res.toast) ctx.toast(res.toast, res.rubbleCreated > 0 ? 'warn' : 'info');

      if (res.newlyWon) {
        ctx.fx.confetti({ count: 75 });
        core.recordModeResult(st.mode, { won: true, score: st.score, bestTile: logic.getMaxTile(st) });
        if (st.mode === 'academy') {
          core.markLessonComplete(st.option);
          ctx.toast(`Lekcja ukończona! Osiągnięto ${st.targetTile}.`, 'ok');
        } else {
          ctrl.winBannerVisible = true;
          ctx.toast(`Gratulacje! Zbudowano kafelek ${st.targetTile} — możesz grać dalej bez limitu!`, 'ok');
        }
      }

      renderPlayingView(true);
      persistSession();

      if (res.lost) {
        finishMatch(st.won);
      }
    }

    function triggerGadgetUse(gadgetId, targetIdx) {
      const st = ctrl.st;
      if (!st || st.mode !== 'fusion' || st.lost) return;

      // Specjalna obsługa gadżetu Cofnięcie 3 (sprawdź historię przed zużyciem!)
      if (gadgetId === 'rewind') {
        if (!ctrl.history.canUndo()) {
          if (ctx.sound) ctx.sound.playError();
          ctx.toast('Brak ruchów do cofnięcia — nie zużyto gadżetu.', 'warn');
          return;
        }
        const keepWallet = st.wallet;
        const keepCombo = st.combo;
        const keepMaxCombo = st.maxCombo;
        const keepInv = Object.assign({}, st.inventory);
        const res = logic.useGadget(st, 'rewind', -1);
        if (!res.ok) return;

        // Zaktualizowana kopia ekwipunku po zużyciu 1 sztuki Rewind
        const invAfter = Object.assign({}, st.inventory);
        let restoredSnap = null;
        for (let k = 0; k < (res.rewindSteps || 3) && ctrl.history.canUndo(); k++) {
          restoredSnap = ctrl.history.undo();
        }
        if (restoredSnap) {
          const restored = logic.deserializeState(restoredSnap);
          if (restored) {
            restored.wallet = keepWallet;
            restored.combo = keepCombo;
            restored.maxCombo = keepMaxCombo;
            restored.inventory = invAfter;
            restored.armedGadget = null;
            restored.swapFirstIdx = -1;
            ctrl.st = restored;
          }
        }
        ctrl.fusionStuck = !logic.canAnyMove(ctrl.st);
        playResultSound(res);
        ctx.toast(res.toast, 'ok');
        renderPlayingView(false);
        persistSession();
        return;
      }

      const res = logic.useGadget(st, gadgetId, targetIdx);
      if (!res.ok) {
        if (ctx.sound) ctx.sound.playError();
        if (res.reason) ctx.toast(res.reason, 'warn');
        return;
      }

      playResultSound(res);
      if (res.toast) ctx.toast(res.toast, res.armed || res.pendingSwap ? 'info' : 'ok');

      if (res.newlyWon) {
        ctx.fx.confetti({ count: 75 });
        core.recordModeResult('fusion', { won: true, score: st.score, bestTile: logic.getMaxTile(st) });
        ctrl.winBannerVisible = true;
      }

      ctrl.fusionStuck = !logic.canAnyMove(st);
      renderPlayingView(false);
      persistSession();
    }

    function undoMove() {
      if (ctrl.screen !== 'playing' || !ctrl.st || ctrl.st.mode === 'fusion') return;
      if (ctrl.st.lost || !ctrl.history.canUndo()) return;
      const snap = ctrl.history.undo();
      if (!snap) return;
      const restored = logic.deserializeState(snap);
      if (!restored) return;
      clearTimers();
      clearHint();
      ctrl.st = restored;
      renderPlayingView(false);
      persistSession();
    }

    function showHintBanner(dir, reason) {
      clearHint();
      ctrl.hintDir = dir;
      ctrl.hintReason = reason || '';
      renderPlayingView(false);
      ctrl.hintTimer = setTimeout(() => {
        ctrl.hintDir = null;
        ctrl.hintReason = '';
        if (!ctrl.destroyed && ctrl.screen === 'playing') renderPlayingView(false);
      }, 3600);
    }

    function triggerHint() {
      if (ctrl.screen !== 'playing' || !ctrl.st || ctrl.st.lost || ctrl.fusionStuck) return;
      const ai = ctrl.st.mode === 'academy'
        ? (() => {
            const g = logic.getAcademyGuidance(ctrl.st);
            return g && g.recommendedDir ? { dir: g.recommendedDir, dirLabel: g.dirLabel, reason: g.explanation } : null;
          })()
        : logic.findBestMove(ctrl.st);

      if (!ai) {
        if (ctx.sound) ctx.sound.playError();
        ctx.toast('Brak możliwych ruchów na tej planszy.', 'warn');
        return;
      }

      const meta = core.loadMeta();
      if (meta.hintMode === 'highlight') {
        showHintBanner(ai.dir, ai.reason);
        if (ctx.sound) ctx.sound.playHint();
        return;
      }

      ctx.toast(ai.reason, 'info');
      handleMove(ai.dir, { bypassGuard: true });
    }

    function finishMatch(asWin) {
      const st = ctrl.st;
      if (!st) return;
      st.lost = true;
      ctrl.winBannerVisible = false;
      ctrl.fusionStuck = false;

      const maxTile = logic.getMaxTile(st);
      const timeSec = ctx.getTime();
      const mMeta = core.MODE_MAP.get(st.mode);

      core.recordModeResult(st.mode, {
        won: Boolean(asWin || st.won),
        score: st.score,
        bestTile: maxTile
      });

      ctx.clearSession();

      const payload = {
        score: st.score,
        title: (asWin || st.won) ? `Świetny wynik — ${mMeta ? mMeta.name : '2048'}!` : 'Brak dalszych ruchów',
        subtitle: `Najwyższy kafelek: ${maxTile} · Max Combo: x${Math.max(1, st.maxCombo)} · Seed #${st.seed}.`,
        extraStats: [
          { label: 'Wynik', value: String(st.score) },
          { label: 'Max kafelek', value: String(maxTile) },
          { label: 'Czas', value: window.GameEngine.formatTime(timeSec) }
        ]
      };

      if (asWin || st.won) ctx.win(payload);
      else ctx.lose(payload);
    }

    // =======================================================================
    // KLAWIATURA (2D: STRZAŁKI/WASD · HEX: Q/E/A/D/Z/C · CUBE: +Q/E WARSTWY)
    // =======================================================================
    ctx.on(document, 'keydown', (e) => {
      if (ctrl.destroyed || ctrl.screen !== 'playing' || !ctrl.st || ctrl.st.lost) return;
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const k = e.key.toLowerCase();
      let dir = null;

      if (ctrl.st.topology === 'hex') {
        if (k === 'q') dir = 'upLeft';
        else if (k === 'e') dir = 'upRight';
        else if (k === 'a' || e.key === 'ArrowLeft') dir = 'left';
        else if (k === 'd' || e.key === 'ArrowRight') dir = 'right';
        else if (k === 'z') dir = 'downLeft';
        else if (k === 'c') dir = 'downRight';
      } else {
        if (e.key === 'ArrowLeft' || k === 'a') dir = 'left';
        else if (e.key === 'ArrowRight' || k === 'd') dir = 'right';
        else if (e.key === 'ArrowUp' || k === 'w') dir = 'up';
        else if (e.key === 'ArrowDown' || k === 's') dir = 'down';
        else if (ctrl.st.topology === 'cube' && k === 'q') dir = 'layerUp';
        else if (ctrl.st.topology === 'cube' && k === 'e') dir = 'layerDown';
      }

      if (dir) {
        e.preventDefault();
        handleMove(dir);
      }
    });

    // =======================================================================
    // INICJALIZACJA DOM
    // =======================================================================
    function initDom() {
      core.injectStyles();
      const meta = core.loadMeta();

      const root = document.createElement('div');
      root.className = 'f2-root';
      root.dataset.palette = meta.palette || 'neon';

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
          if (!ctrl.destroyed && ctrl.screen === 'playing') renderPlayingView(false);
        }, 130);
      });

      ctx.addCleanup(() => {
        ctrl.destroyed = true;
        clearTimers();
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
        if (ctrl.screen !== 'playing' || !ctrl.st || ctrl.st.lost || ctrl.st.mode === 'academy') return null;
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
        clearTimers();
      }
    };
  }

  // =========================================================================
  // REJESTRACJA W UNIWERSALNYM SILNIKU GIER (window.GameEngine)
  // =========================================================================
  GameEngine.register('2048', {
    _instance: null,

    mount(ctx, savedData) {
      ctx.setHudConfig({ showScore: true, showTime: true, showMoves: true, showBest: true });
      ctx.input.showTouchPad(false);
      ctx.setUndoAvailable(false);
      ctx.setHintAvailable(false);

      ctx.board.innerHTML = '<div class="mg-empty">Ładowanie modułów 2048 — Edycja Fuzji (6 trybów)...</div>';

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
