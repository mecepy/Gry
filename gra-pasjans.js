/* ==========================================================================
   MECEPY GRY — Pasjans Kolekcja 6 w 1 + Akademia: Główny Kontroler Modułu
   Plik: gra-pasjans.js (Etap 3/4 aktualizacji Pasjansa)
   Rejestracja: GameEngine.register('pasjans', ...)
   Zależności ładowane automatycznie (płaska struktura):
     - gra-pasjans-silnik.js
     - gra-pasjans-klasyki.js
     - gra-pasjans-warianty.js
     - gra-pasjans-akademia.js
   Zero emoji · 100% SVG · Pełna zgodność z GameEngine, GameSound i motywy.js
   ========================================================================== */
(function () {
  'use strict';

  const MODULE_FILES = Object.freeze([
    'gra-pasjans-silnik.js',
    'gra-pasjans-klasyki.js',
    'gra-pasjans-warianty.js',
    'gra-pasjans-akademia.js'
  ]);

  let depsPromise = null;
  let pendingDirectStart = null; // pozwala Restartowi w pasku silnika od razu rozdać ten sam wariant lub lekcję

  function loadScriptFile(filename) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-sol-dep="${filename}"]`);
      if (existing && existing.dataset.loaded === '1') {
        resolve();
        return;
      }
      const script = document.createElement('script');
      const isLocal = window.location && window.location.protocol === 'file:';
      script.src = isLocal ? filename : `${filename}?v=2`;
      script.async = false;
      script.dataset.solDep = filename;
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
    if (
      window.SolitaireCore &&
      window.SolitaireAcademy &&
      window.SolitaireVariants &&
      window.SolitaireVariants.klondike &&
      window.SolitaireVariants.freecell &&
      window.SolitaireVariants.spider &&
      window.SolitaireVariants.tripeaks &&
      window.SolitaireVariants.pyramid &&
      window.SolitaireVariants.infinite
    ) {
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

  function cloneDeep(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  // =========================================================================
  // KONTROLER INSTANCJI PASJANSA (6 TRYBÓW + AKADEMIA NA ŻYWO)
  // =========================================================================
  function createController(ctx, initialSavedData) {
    const core = window.SolitaireCore;
    const variants = window.SolitaireVariants;
    const academy = window.SolitaireAcademy;

    const ctrl = {
      ctx,
      mode: 'launcher', // 'launcher' | 'playing' | 'academy'
      academyLessonId: null,
      academyCompletedNow: false,
      lastInspectText: '',
      gameState: null,
      variantApi: null,
      history: ctx.history.create(80),
      selected: null,
      recentHintKeys: [],
      busy: false,
      autoRunning: false,
      isDailyDeal: false,
      rootEl: null,
      tableHostEl: null,
      bannerHostEl: null,
      mentorHostEl: null,
      dragCleanup: null,
      fountainCleanup: null,
      resizeTimer: null,
      destroyed: false
    };

    const isTableActive = () => ctrl.mode === 'playing' || ctrl.mode === 'academy';

    // Przechwycenie kliknięcia przycisków Restart w pasku silnika (capture phase),
    // aby Restart w trakcie partii/lekcji od razu rozdał bieżący tryb lub lekcję.
    const onCaptureRestart = () => {
      if (ctrl.mode === 'academy' && ctrl.academyLessonId) {
        pendingDirectStart = {
          academy: true,
          lessonId: ctrl.academyLessonId,
          ts: Date.now()
        };
      } else if (ctrl.mode === 'playing' && ctrl.gameState) {
        pendingDirectStart = {
          academy: false,
          variant: ctrl.gameState.variant,
          option: ctrl.gameState.option,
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

    function playMoveSound(res) {
      const s = ctx.sound;
      if (!s || !res || !res.sound) return;
      switch (res.sound) {
        case 'cardDeal':    s.playCardDeal(0); break;
        case 'cardShuffle': s.playCardShuffle(8); break;
        case 'cardFlip':    s.playCardFlip(0); break;
        case 'cardPlace':   s.playCardPlace(0); break;
        case 'combo':       s.playCombo(res.comboStep || 2); break;
        case 'tile':        s.playTile(4); break;
        case 'flag':        s.playFlag(true); break;
        case 'win':         s.playWin(); break;
        default:            s.playClick(); break;
      }
    }

    function stopFountain() {
      if (ctrl.fountainCleanup) {
        try { ctrl.fountainCleanup(); } catch (e) {}
        ctrl.fountainCleanup = null;
      }
    }

    function detachDrag() {
      if (ctrl.dragCleanup) {
        try { ctrl.dragCleanup(); } catch (e) {}
        ctrl.dragCleanup = null;
      }
    }

    function updateEngineStageHeader() {
      const titleEl = document.querySelector('#stageGameTitle');
      const badgeEl = document.querySelector('#stageGameBadge');
      if (ctrl.mode === 'academy' && ctrl.academyLessonId) {
        const lMeta = academy.LESSON_MAP.get(ctrl.academyLessonId);
        if (titleEl) titleEl.textContent = lMeta ? `Akademia: ${lMeta.title}` : 'Akademia Pasjansa';
        if (badgeEl) badgeEl.textContent = lMeta ? `Lekcja ${lMeta.num}/6` : 'Samouczek';
      } else if (ctrl.mode === 'playing' && ctrl.gameState) {
        const vMeta = core.VARIANT_MAP.get(ctrl.gameState.variant);
        if (titleEl) titleEl.textContent = vMeta ? `Pasjans: ${vMeta.name}` : 'Pasjans';
        if (badgeEl) badgeEl.textContent = ctrl.isDailyDeal ? 'Rozdanie Dnia' : (vMeta ? vMeta.badge : 'Solo');
      } else {
        if (titleEl) titleEl.textContent = 'Pasjans — Kolekcja 6 w 1';
        if (badgeEl) badgeEl.textContent = 'Wybierz tryb';
      }
    }

    function syncHudMetrics() {
      if (isTableActive() && ctrl.gameState) {
        ctx.setScore(ctrl.gameState.score);
        ctx.setMoves(ctrl.gameState.moves);
        const lessonDone = ctrl.mode === 'academy' && academy.isLessonComplete(ctrl.academyLessonId, ctrl.gameState);
        ctx.setUndoAvailable(ctrl.history.canUndo() && !ctrl.busy && !ctrl.autoRunning && !lessonDone);
        ctx.setHintAvailable(!ctrl.busy && !ctrl.autoRunning && !lessonDone);
      } else {
        ctx.setUndoAvailable(false);
        ctx.setHintAvailable(false);
      }
    }

    function persistCurrentSession() {
      // Tryb Akademii nie nadpisuje zapisanej regularnej partii gracza
      if (ctrl.mode !== 'playing' || !ctrl.gameState || ctrl.gameState.won || !ctrl.variantApi) return;
      const summary = ctrl.variantApi.getSummary(ctrl.gameState);
      ctx.saveSession({
        variant: ctrl.gameState.variant,
        option: ctrl.gameState.option,
        daily: ctrl.isDailyDeal,
        state: ctrl.gameState
      }, summary);
    }

    // =======================================================================
    // BUDOWA PASKA NARZĘDZIOWEGO NAD STOŁEM (SUBBAR)
    // =======================================================================
    function renderSubbar() {
      const meta = core.loadMeta();
      const wrap = document.createElement('div');
      wrap.className = 'sol-subbar';

      const feltButtons = core.FELT_THEMES.map((f) => `
        <button type="button" class="sol-felt-dot ${meta.felt === f.id ? 'active' : ''}" data-sol-felt="${core.esc(f.id)}" style="background:${core.esc(f.swatch)};" title="Sukno: ${core.esc(f.label)}" aria-label="Sukno ${core.esc(f.label)}"></button>
      `).join('');

      if (ctrl.mode === 'launcher') {
        const doneCnt = core.getCompletedLessons().size;
        wrap.innerHTML = `
          <div class="sol-subbar-group">
            <span class="sol-seed-pill">6 wariantów · Akademia ${doneCnt}/6 · Seed</span>
          </div>
          <div class="sol-subbar-group">
            <div class="sol-felt-dots" title="Kolor sukna stołu">${feltButtons}</div>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-sol-cmd="guide">Instrukcja</button>
          </div>
        `;
      } else if (ctrl.mode === 'academy') {
        const lMeta = academy.LESSON_MAP.get(ctrl.academyLessonId);
        const guardOn = meta.academyGuard !== false;
        wrap.innerHTML = `
          <div class="sol-subbar-group">
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-sol-cmd="launcher">Zmień tryb</button>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-sol-cmd="guide">Instrukcja</button>
            <button type="button" class="mg-btn ${guardOn ? 'mg-btn-primary' : 'mg-btn-ghost'} mg-btn-xs" data-sol-cmd="toggleGuard" title="Chroni przed zablokowaniem stołu treningowego w ślepym zaułku">
              ${guardOn ? 'Ochrona lekcji: WŁ' : 'Ochrona lekcji: WYŁ'}
            </button>
          </div>
          <div class="sol-subbar-group">
            <span class="sol-seed-pill">${core.esc(lMeta ? `Akademia · Lekcja ${lMeta.num}/6` : 'Akademia')}</span>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-sol-cmd="replayLesson">Powtórz lekcję</button>
            <div class="sol-felt-dots" title="Kolor sukna stołu">${feltButtons}</div>
          </div>
        `;
      } else {
        const st = ctrl.gameState;
        const hintAuto = meta.hintMode === 'auto';
        const seedLabel = ctrl.isDailyDeal ? `Dnia #${st.seed}` : `Rozdanie #${st.seed}`;

        wrap.innerHTML = `
          <div class="sol-subbar-group">
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-sol-cmd="launcher">Zmień tryb</button>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-sol-cmd="guide">Instrukcja</button>
            <button type="button" class="mg-btn ${hintAuto ? 'mg-btn-primary' : 'mg-btn-ghost'} mg-btn-xs" data-sol-cmd="toggleHintMode" title="Przełącz działanie przycisku Pomocy (H)">
              ${hintAuto ? 'Pomoc: Auto-ruch' : 'Pomoc: Podświetl'}
            </button>
          </div>
          <div class="sol-subbar-group">
            <span class="sol-seed-pill" title="Numer aktualnego rozdania">${core.esc(seedLabel)}</span>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-sol-cmd="replaySeed" title="Zagraj dokładnie ten sam układ kart od początku">Powtórz rozdanie</button>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-sol-cmd="newDeal" title="Wylosuj nowy układ w tym trybie">Nowe rozdanie</button>
            <div class="sol-felt-dots" title="Kolor sukna stołu">${feltButtons}</div>
          </div>
        `;
      }

      wrap.addEventListener('click', (e) => {
        const feltBtn = e.target.closest('[data-sol-felt]');
        if (feltBtn) {
          meta.felt = feltBtn.dataset.solFelt;
          core.saveMeta();
          if (ctrl.rootEl) ctrl.rootEl.dataset.felt = meta.felt;
          if (ctx.sound) ctx.sound.playClick();
          renderSubbar();
          return;
        }

        const cmdBtn = e.target.closest('[data-sol-cmd]');
        if (!cmdBtn) return;
        const cmd = cmdBtn.dataset.solCmd;

        if (cmd === 'guide') {
          core.openGuideModal(isTableActive() ? 'controls' : 'modes');
        } else if (cmd === 'launcher') {
          persistCurrentSession();
          openLauncher();
        } else if (cmd === 'toggleGuard') {
          meta.academyGuard = meta.academyGuard === false;
          core.saveMeta();
          if (ctx.sound) ctx.sound.playToggle(meta.academyGuard);
          renderSubbar();
          ctx.toast(
            meta.academyGuard
              ? 'Ochrona lekcji włączona — zapobiega zablokowaniu stołu treningowego.'
              : 'Ochrona lekcji wyłączona — pełna swoboda eksperymentowania.',
            'info'
          );
        } else if (cmd === 'replayLesson' && ctrl.academyLessonId) {
          startAcademyLesson(ctrl.academyLessonId);
          ctx.toast('Zrestartowano bieżącą lekcję.', 'info');
        } else if (cmd === 'toggleHintMode') {
          meta.hintMode = meta.hintMode === 'auto' ? 'highlight' : 'auto';
          core.saveMeta();
          if (ctx.sound) ctx.sound.playToggle(meta.hintMode === 'auto');
          renderSubbar();
          ctx.toast(
            meta.hintMode === 'auto'
              ? 'Pomoc (H): karta będzie przeskakiwać automatycznie.'
              : 'Pomoc (H): tylko podświetlenie rekomendowanej karty.',
            'info'
          );
        } else if (cmd === 'replaySeed' && ctrl.gameState) {
          startVariant({
            variant: ctrl.gameState.variant,
            option: ctrl.gameState.option,
            seed: ctrl.gameState.seed,
            daily: ctrl.isDailyDeal
          });
          ctx.toast(`Powtórzono rozdanie #${ctrl.gameState.seed}.`, 'info');
        } else if (cmd === 'newDeal' && ctrl.gameState) {
          startVariant({
            variant: ctrl.gameState.variant,
            option: ctrl.gameState.option,
            seed: core.randomSeed(),
            daily: false
          });
        }
      });

      ctx.setSubbar(wrap);
    }

    // =======================================================================
    // BANERY STANU NA STOLE (AUTO-UKOŃCZENIE I MARTWY PUNKT)
    // =======================================================================
    function renderActionBanners() {
      if (!ctrl.bannerHostEl || !isTableActive() || !ctrl.gameState || !ctrl.variantApi) return;
      const st = ctrl.gameState;
      const api = ctrl.variantApi;

      // W Akademii nie pokazujemy banerów z normalnej gry (mentorem zarządza panel poniżej)
      if (ctrl.mode === 'academy') {
        if (!academy.isLessonComplete(ctrl.academyLessonId, st) && typeof api.hasAnyMoves === 'function' && !api.hasAnyMoves(st)) {
          ctrl.bannerHostEl.innerHTML = `
            <div class="sol-action-banner is-warn">
              <span style="font-size:0.8rem;font-weight:700;color:#fde68a;">Układ lekcji utknął — cofnij ruch lub zrestartuj lekcję.</span>
              <div class="mg-btn-row">
                <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-ac-dead="undo" ${ctrl.history.canUndo() ? '' : 'disabled'}>Cofnij ruch</button>
                <button type="button" class="mg-btn mg-btn-primary mg-btn-xs" data-ac-dead="replay">Powtórz lekcję</button>
              </div>
            </div>
          `;
          ctrl.bannerHostEl.querySelectorAll('[data-ac-dead]').forEach((b) => {
            b.addEventListener('click', () => {
              if (b.dataset.acDead === 'undo') undoMove();
              else startAcademyLesson(ctrl.academyLessonId);
            });
          });
        } else {
          ctrl.bannerHostEl.innerHTML = '';
        }
        return;
      }

      if (st.won) {
        ctrl.bannerHostEl.innerHTML = '';
        return;
      }

      // 1. Przycisk Auto-Ukończenia (Klondike / FreeCell)
      if (!ctrl.autoRunning && typeof api.canAutoComplete === 'function' && api.canAutoComplete(st)) {
        ctrl.bannerHostEl.innerHTML = `
          <div class="sol-action-banner is-ok">
            <span style="font-size:0.8rem;font-weight:700;color:#a7f3d0;">Wszystkie karty są odkryte — wygrana jest pewna!</span>
            <button type="button" class="mg-btn mg-btn-primary mg-btn-xs" id="btnSolAutoComplete">Dokończ automatycznie</button>
          </div>
        `;
        const btn = ctrl.bannerHostEl.querySelector('#btnSolAutoComplete');
        if (btn) btn.addEventListener('click', () => runAutoComplete());
        return;
      }

      // 2. Detektor ślepego zaułka (brak ruchów)
      if (!ctrl.autoRunning && typeof api.hasAnyMoves === 'function' && !api.hasAnyMoves(st)) {
        if (st.variant === 'infinite') {
          finishInfiniteRun();
          return;
        }

        ctrl.bannerHostEl.innerHTML = `
          <div class="sol-action-banner is-warn">
            <span style="font-size:0.8rem;font-weight:700;color:#fde68a;">Brak dalszych ruchów w tym układzie.</span>
            <div class="mg-btn-row">
              <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-dead-act="undo" ${ctrl.history.canUndo() ? '' : 'disabled'}>Cofnij ruch</button>
              <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-dead-act="replay">Powtórz rozdanie</button>
              <button type="button" class="mg-btn mg-btn-primary mg-btn-xs" data-dead-act="new">Nowe rozdanie</button>
            </div>
          </div>
        `;
        ctrl.bannerHostEl.querySelectorAll('[data-dead-act]').forEach((b) => {
          b.addEventListener('click', () => {
            const act = b.dataset.deadAct;
            if (act === 'undo') undoMove();
            else if (act === 'replay') {
              startVariant({ variant: st.variant, option: st.option, seed: st.seed, daily: ctrl.isDailyDeal });
            } else if (act === 'new') {
              startVariant({ variant: st.variant, option: st.option, seed: core.randomSeed(), daily: false });
            }
          });
        });
        return;
      }

      ctrl.bannerHostEl.innerHTML = '';
    }

    // =======================================================================
    // PANEL MENTORA AKADEMII PASJANSA + PODŚWIETLANIE ZALECANEGO RUCHU
    // =======================================================================
    function applyAcademyBoardPulse(hint) {
      if (!ctrl.tableHostEl || !hint) return;
      if (hint.fromUid) {
        const n = ctrl.tableHostEl.querySelector(`[data-uid="${hint.fromUid}"]`);
        if (n) n.classList.add('is-hint-pulse');
      }
      if (hint.extraUid) {
        const n2 = ctrl.tableHostEl.querySelector(`[data-uid="${hint.extraUid}"]`);
        if (n2) n2.classList.add('is-hint-pulse');
      }
    }

    function renderAcademyMentor() {
      if (!ctrl.mentorHostEl) return;
      if (ctrl.mode !== 'academy' || !ctrl.academyLessonId || !ctrl.gameState) {
        ctrl.mentorHostEl.innerHTML = '';
        return;
      }

      const guidance = academy.getMentorGuidance(ctrl.academyLessonId, ctrl.gameState, ctrl.variantApi);
      const completedSet = core.getCompletedLessons();

      ctrl.mentorHostEl.innerHTML = academy.renderMentorPanelHtml(guidance, ctrl.lastInspectText, {
        lessonId: ctrl.academyLessonId,
        completedSet
      });

      if (!guidance.done && guidance.hint) {
        applyAcademyBoardPulse(guidance.hint);
      }

      // Przełączanie lekcji z paska u góry mentora
      ctrl.mentorHostEl.querySelectorAll('[data-ac-lesson]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const targetId = btn.dataset.acLesson;
          if (targetId && targetId !== ctrl.academyLessonId) {
            if (ctx.sound) ctx.sound.playTabSwitch();
            startAcademyLesson(targetId);
          }
        });
      });

      const nextBtn = ctrl.mentorHostEl.querySelector('[data-ac-next]');
      if (nextBtn) {
        nextBtn.addEventListener('click', () => {
          if (ctx.sound) ctx.sound.playStart();
          startAcademyLesson(nextBtn.dataset.acNext);
        });
      }

      const finishBtn = ctrl.mentorHostEl.querySelector('[data-ac-finish]');
      if (finishBtn) {
        finishBtn.addEventListener('click', () => openLauncher());
      }

      const flashBtn = ctrl.mentorHostEl.querySelector('#btnSolAcFlash');
      if (flashBtn && guidance.hint) {
        flashBtn.addEventListener('click', () => {
          if (ctx.sound) ctx.sound.playHint();
          const nodes = [];
          if (guidance.hint.fromUid) {
            const n = ctrl.tableHostEl.querySelector(`[data-uid="${guidance.hint.fromUid}"]`);
            if (n) nodes.push(n);
          }
          if (guidance.hint.extraUid) {
            const n2 = ctrl.tableHostEl.querySelector(`[data-uid="${guidance.hint.extraUid}"]`);
            if (n2) nodes.push(n2);
          }
          if (guidance.hint.toZone) {
            const dst = ctrl.tableHostEl.querySelector(`[data-drop-zone="${guidance.hint.toZone}"][data-drop-col="${guidance.hint.toCol || 0}"]`);
            if (dst) nodes.push(dst);
          }
          core.flashHintNodes(nodes, 1100);
          if (guidance.hint.label) ctx.toast(guidance.hint.label, 'info');
        });
      }

      const stepBtn = ctrl.mentorHostEl.querySelector('#btnSolAcStep');
      if (stepBtn && guidance.hint) {
        stepBtn.addEventListener('click', () => {
          if (ctrl.busy) return;
          executeMoveWithOptionalFly({
            move: guidance.hint.move,
            type: guidance.hint.move.type,
            fromUid: guidance.hint.fromUid,
            extraUid: guidance.hint.extraUid,
            toZone: guidance.hint.toZone,
            toCol: guidance.hint.toCol
          }, false);
        });
      }
    }

    // =======================================================================
    // EKRAN WYBORU 6 WARIANTÓW + AKADEMIA
    // =======================================================================
    function openLauncher() {
      stopFountain();
      detachDrag();
      ctrl.autoRunning = false;
      ctrl.busy = false;
      ctrl.mode = 'launcher';
      ctrl.academyLessonId = null;
      ctrl.academyCompletedNow = false;
      ctrl.selected = null;

      updateEngineStageHeader();
      renderSubbar();
      syncHudMetrics();

      if (ctrl.bannerHostEl) ctrl.bannerHostEl.innerHTML = '';
      if (ctrl.mentorHostEl) ctrl.mentorHostEl.innerHTML = '';
      if (!ctrl.tableHostEl) return;

      const saved = ctx.loadSession() || (initialSavedData ? {
        data: initialSavedData,
        score: ctx.getScore(),
        moves: ctx.getMoves(),
        summary: ''
      } : null);

      core.renderLauncher(ctrl.tableHostEl, {
        savedSession: saved,
        onStart: (cfg) => startVariant(cfg),
        onStartAcademy: (lessonId) => startAcademyLesson(lessonId),
        onResume: () => resumeSavedSession(saved),
        onOpenGuide: (tab) => core.openGuideModal(tab || 'modes')
      });
    }

    // =======================================================================
    // START LEKCJI AKADEMII, NOWEJ PARTII LUB WZNOWIENIE ZAPISANEJ SESJI
    // =======================================================================
    function startAcademyLesson(lessonId) {
      const pack = academy.createLessonState(lessonId);
      const api = variants[pack.variantId];
      if (!api) {
        ctx.toast('Nie udało się uruchomić wybranej lekcji Akademii.', 'error');
        return;
      }

      stopFountain();
      ctrl.autoRunning = false;
      ctrl.busy = false;
      ctrl.mode = 'academy';
      ctrl.academyLessonId = pack.lesson.id;
      ctrl.academyCompletedNow = false;
      ctrl.lastInspectText = '';
      ctrl.variantApi = api;
      ctrl.isDailyDeal = false;
      ctrl.selected = null;
      ctrl.recentHintKeys = [];
      ctrl.history.clear();
      ctrl.gameState = pack.state;

      ctx.setTime(0);
      ctx.setScore(ctrl.gameState.score || 0);
      ctx.setMoves(0);

      updateEngineStageHeader();
      renderSubbar();
      attachBoardAndRender();

      if (ctx.sound) ctx.sound.playCardShuffle(6);
    }

    function startVariant({ variant, option, seed, daily = false }) {
      const api = variants[variant];
      if (!api) {
        ctx.toast(`Nieznany wariant pasjansa: ${variant}`, 'error');
        return;
      }

      stopFountain();
      ctrl.autoRunning = false;
      ctrl.busy = false;
      ctrl.mode = 'playing';
      ctrl.academyLessonId = null;
      ctrl.academyCompletedNow = false;
      ctrl.variantApi = api;
      ctrl.isDailyDeal = Boolean(daily);
      ctrl.selected = null;
      ctrl.recentHintKeys = [];
      ctrl.history.clear();

      ctrl.gameState = api.createInitialState(option, seed || core.randomSeed());
      ctx.setTime(0);
      ctx.setScore(ctrl.gameState.score);
      ctx.setMoves(0);

      updateEngineStageHeader();
      renderSubbar();
      attachBoardAndRender();
      persistCurrentSession();

      if (ctx.sound) ctx.sound.playCardShuffle(9);
    }

    function resumeSavedSession(saved) {
      if (!saved || !saved.data || !saved.data.state || !variants[saved.data.variant]) {
        ctx.toast('Nie udało się odczytać zapisanej partii.', 'warn');
        return;
      }
      stopFountain();
      ctrl.autoRunning = false;
      ctrl.busy = false;
      ctrl.mode = 'playing';
      ctrl.academyLessonId = null;
      ctrl.academyCompletedNow = false;
      ctrl.variantApi = variants[saved.data.variant];
      ctrl.isDailyDeal = Boolean(saved.data.daily);
      ctrl.selected = null;
      ctrl.recentHintKeys = [];
      ctrl.history.clear();
      ctrl.gameState = cloneDeep(saved.data.state);

      if (typeof saved.timeSec === 'number') ctx.setTime(saved.timeSec);
      ctx.setScore(ctrl.gameState.score || 0);
      ctx.setMoves(ctrl.gameState.moves || 0);

      updateEngineStageHeader();
      renderSubbar();
      attachBoardAndRender();

      if (ctx.sound) ctx.sound.playStart();
      ctx.toast(`Wznowiono: ${ctrl.variantApi.getSummary(ctrl.gameState)}`, 'ok');
    }

    // =======================================================================
    // RENDEROWANIE STOŁU + PODPIĘCIE DRAG & DROP + INSPEKTOR KART AKADEMII
    // =======================================================================
    function attachBoardAndRender() {
      if (ctrl.destroyed || !isTableActive() || !ctrl.tableHostEl || !ctrl.variantApi || !ctrl.gameState) return;
      detachDrag();

      const cols = ctrl.variantApi.colsCount || 7;
      const cardSize = core.computeCardSize(ctrl.rootEl, cols);
      const minimal = cardSize.w < 54;

      ctrl.variantApi.render(ctrl.gameState, ctrl.tableHostEl, {
        cardSize,
        minimal,
        selected: ctrl.selected,
        onStockClick: () => executeMove({ type: 'draw' }),
        onEmptySlotClick: (zone, col) => handleEmptySlotClick(zone, col),
        onCustomAction: (move) => executeMove(move)
      });

      ctrl.dragCleanup = core.createDragController(ctrl.tableHostEl, {
        canDrag: (info) => {
          if (ctrl.busy || ctrl.autoRunning) return null;
          if (ctrl.mode === 'academy' && academy.isLessonComplete(ctrl.academyLessonId, ctrl.gameState)) return null;
          return ctrl.variantApi.canDrag(ctrl.gameState, info);
        },
        canDrop: (dragSpec, target) => {
          return ctrl.variantApi.canDrop(ctrl.gameState, dragSpec, target);
        },
        onDrop: (dragSpec, target) => {
          ctrl.selected = null;
          executeMove({
            type: 'move',
            from: dragSpec.from,
            to: { zone: target.zone, col: target.col }
          });
        },
        onCardClick: (info) => handleCardClick(info)
      });

      // Live-inspektor kart po najechaniu kursorem w trybie Akademii
      if (ctrl.mode === 'academy') {
        const onHoverCard = (e) => {
          const el = e.target.closest('.sol-card');
          if (!el || !ctrl.gameState) return;
          const isBack = el.classList.contains('is-back');
          const suit = el.dataset.suit;
          const rank = el.dataset.rank;
          const text = academy.inspectCard(ctrl.gameState.variant, {
            suit,
            rank,
            faceUp: !isBack,
            color: (suit === 'hearts' || suit === 'diamonds') ? 'red' : 'black',
            gold: el.classList.contains('is-gold')
          }, el.dataset.zone || '');
          if (text && text !== ctrl.lastInspectText) {
            ctrl.lastInspectText = text;
            const box = ctrl.mentorHostEl ? ctrl.mentorHostEl.querySelector('#solMentorInspect') : null;
            if (box) box.textContent = text;
          }
        };
        ctrl.tableHostEl.addEventListener('pointerover', onHoverCard);
        const prevCleanup = ctrl.dragCleanup;
        ctrl.dragCleanup = () => {
          if (prevCleanup) prevCleanup();
          if (ctrl.tableHostEl) ctrl.tableHostEl.removeEventListener('pointerover', onHoverCard);
        };
      }

      syncHudMetrics();
      renderActionBanners();
      renderAcademyMentor();
    }

    function handleEmptySlotClick(zone, col) {
      if (ctrl.busy || ctrl.autoRunning || !ctrl.selected || !ctrl.variantApi) return;
      const drag = ctrl.variantApi.canDrag(ctrl.gameState, ctrl.selected.info);
      if (drag && ctrl.variantApi.canDrop(ctrl.gameState, drag, { zone, col })) {
        ctrl.selected = null;
        executeMove({
          type: 'move',
          from: drag.from,
          to: { zone, col }
        });
      } else {
        ctrl.selected = null;
        attachBoardAndRender();
      }
    }

    function handleCardClick(info) {
      if (ctrl.busy || ctrl.autoRunning || !ctrl.variantApi || !ctrl.gameState) return;
      if (ctrl.mode === 'academy' && academy.isLessonComplete(ctrl.academyLessonId, ctrl.gameState)) return;

      if (info.zone === 'stock') {
        executeMove({ type: 'draw' });
        return;
      }

      const quick = ctrl.variantApi.getQuickMove(ctrl.gameState, info, ctrl.selected);
      if (quick) {
        if (quick.type === 'select') {
          ctrl.selected = { uid: quick.uid, ref: quick.ref, info };
          if (ctx.sound) ctx.sound.playClick();
          attachBoardAndRender();
          return;
        }
        if (quick.type === 'deselect') {
          ctrl.selected = null;
          if (ctx.sound) ctx.sound.playClick();
          attachBoardAndRender();
          return;
        }
        ctrl.selected = null;
        executeMoveWithOptionalFly(quick, false);
        return;
      }

      if (ctrl.selected && ctrl.selected.info && info.zone === 'tableau') {
        const drag = ctrl.variantApi.canDrag(ctrl.gameState, ctrl.selected.info);
        if (drag && ctrl.variantApi.canDrop(ctrl.gameState, drag, { zone: 'tableau', col: info.col })) {
          ctrl.selected = null;
          executeMove({
            type: 'move',
            from: drag.from,
            to: { zone: 'tableau', col: info.col }
          });
          return;
        }
      }

      if (info.el && !info.el.classList.contains('is-back')) {
        ctx.fx.shake(info.el);
        if (ctx.sound) ctx.sound.playError();
      }
    }

    // =======================================================================
    // WYKONANIE RUCHU, OCHRONA AKADEMII, HISTORIA UNDO I ZAKOŃCZENIA
    // =======================================================================
    function executeMove(move) {
      if (ctrl.destroyed || !isTableActive() || !ctrl.variantApi || !ctrl.gameState) return false;
      const before = move.noUndo ? null : cloneDeep(ctrl.gameState);
      const res = ctrl.variantApi.applyMove(ctrl.gameState, move);

      if (!res || !res.ok) {
        if (res && res.reason) ctx.toast(res.reason, 'warn');
        if (ctx.sound) ctx.sound.playError();
        return false;
      }

      // Ochrona lekcji w Akademii: jeśli ruch wpędza lekcję w ślepy zaułek bez wygranej, cofnij go i podpowiedz
      if (ctrl.mode === 'academy' && before) {
        const meta = core.loadMeta();
        const doneNow = academy.isLessonComplete(ctrl.academyLessonId, ctrl.gameState);
        const stuck = !doneNow && typeof ctrl.variantApi.hasAnyMoves === 'function' && !ctrl.variantApi.hasAnyMoves(ctrl.gameState);
        if (meta.academyGuard !== false && stuck) {
          ctrl.gameState = before;
          if (ctx.sound) ctx.sound.playWarn();
          ctx.fx.shake(ctrl.rootEl);
          ctx.toast('Ochrona lekcji: ten ruch zablokowałby dalsze rozwiązanie. Spójrz na wskazówkę mentora poniżej.', 'warn');
          attachBoardAndRender();
          return false;
        }
      }

      if (before && !res.noUndo) {
        ctrl.history.push(before);
      }

      ctrl.selected = null;
      playMoveSound(res);
      if (res.toast && ctrl.mode !== 'academy') {
        ctx.toast(res.toast, res.waveCleared ? 'ok' : 'info');
      }

      if (res.waveCleared && ctrl.mode === 'playing') {
        ctx.fx.confetti({ count: 55 });
      }

      // Sprawdź ukończenie lekcji Akademii
      if (ctrl.mode === 'academy') {
        const doneNow = academy.isLessonComplete(ctrl.academyLessonId, ctrl.gameState);
        if (doneNow && !ctrl.academyCompletedNow) {
          ctrl.academyCompletedNow = true;
          core.markLessonComplete(ctrl.academyLessonId);
          ctx.fx.confetti({ count: 75 });
          if (ctx.sound) ctx.sound.playWin();
          const lMeta = academy.LESSON_MAP.get(ctrl.academyLessonId);
          ctx.toast(`Ukończono lekcję: ${lMeta ? lMeta.title : 'Akademia'}!`, 'ok');
          renderSubbar();
        }
        attachBoardAndRender();
        return true;
      }

      attachBoardAndRender();
      persistCurrentSession();

      if (ctrl.gameState.won) {
        finishClassicWin();
      }
      return true;
    }

    async function executeMoveWithOptionalFly(moveSpec, pulseFirst = false) {
      if (ctrl.busy || !ctrl.tableHostEl) return;
      const fromEl = moveSpec.fromUid
        ? ctrl.tableHostEl.querySelector(`[data-uid="${moveSpec.fromUid}"]`)
        : null;
      const extraEl = moveSpec.extraUid
        ? ctrl.tableHostEl.querySelector(`[data-uid="${moveSpec.extraUid}"]`)
        : null;
      const toEl = moveSpec.toZone
        ? ctrl.tableHostEl.querySelector(`[data-drop-zone="${moveSpec.toZone}"][data-drop-col="${moveSpec.toCol || 0}"]`)
        : null;

      let cardObj = null;
      if (fromEl && fromEl.dataset.suit && fromEl.dataset.rank) {
        cardObj = {
          uid: fromEl.dataset.uid,
          suit: fromEl.dataset.suit,
          rank: fromEl.dataset.rank,
          faceUp: true
        };
      }

      ctrl.busy = true;
      syncHudMetrics();

      try {
        if (pulseFirst && (fromEl || extraEl)) {
          const pulseList = [fromEl, extraEl].filter(Boolean);
          await core.flashHintNodes(pulseList, 440);
        }

        if (!ctrl.destroyed && fromEl && toEl && cardObj && moveSpec.type !== 'draw') {
          if (ctx.sound) ctx.sound.playCardFlip(0);
          fromEl.style.opacity = '0.15';
          await core.animateCardFly(fromEl, toEl, cardObj, { duration: 240 });
        }
      } finally {
        ctrl.busy = false;
      }

      if (!ctrl.destroyed) {
        executeMove(moveSpec.move || moveSpec);
      }
    }

    function undoMove() {
      if (ctrl.busy || ctrl.autoRunning || !isTableActive() || !ctrl.history.canUndo()) return;
      const prev = ctrl.history.undo();
      if (!prev) return;
      ctrl.gameState = prev;
      ctrl.selected = null;
      attachBoardAndRender();
      persistCurrentSession();
    }

    // =======================================================================
    // PRZYCISK POMOCY AI (H / ŻARÓWKA) — W GRZE ORAZ W AKADEMII
    // =======================================================================
    async function triggerHint() {
      if (ctrl.busy || ctrl.autoRunning || !isTableActive() || !ctrl.variantApi || !ctrl.gameState) return;
      if (ctrl.gameState.won) return;

      if (ctrl.mode === 'academy') {
        const guidance = academy.getMentorGuidance(ctrl.academyLessonId, ctrl.gameState, ctrl.variantApi);
        if (!guidance || guidance.done || !guidance.hint) return;
        await executeMoveWithOptionalFly({
          move: guidance.hint.move,
          type: guidance.hint.move.type,
          fromUid: guidance.hint.fromUid,
          extraUid: guidance.hint.extraUid,
          toZone: guidance.hint.toZone,
          toCol: guidance.hint.toCol
        }, false);
        return;
      }

      const hint = ctrl.variantApi.getHint(ctrl.gameState, ctrl.recentHintKeys);
      if (!hint) {
        if (ctx.sound) ctx.sound.playError();
        ctx.toast('Doradca AI nie znalazł już sensownego ruchu — spróbuj cofnąć ruch lub powtórzyć rozdanie.', 'warn');
        return;
      }

      if (hint.key) {
        ctrl.recentHintKeys.push(hint.key);
        if (ctrl.recentHintKeys.length > 8) ctrl.recentHintKeys.shift();
      }

      const meta = core.loadMeta();
      if (hint.label) ctx.toast(hint.label, 'info');

      if (meta.hintMode === 'highlight') {
        const nodes = [];
        if (hint.fromUid) {
          const n = ctrl.tableHostEl.querySelector(`[data-uid="${hint.fromUid}"]`);
          if (n) nodes.push(n);
        }
        if (hint.extraUid) {
          const n2 = ctrl.tableHostEl.querySelector(`[data-uid="${hint.extraUid}"]`);
          if (n2) nodes.push(n2);
        }
        if (hint.toZone) {
          const dest = ctrl.tableHostEl.querySelector(`[data-drop-zone="${hint.toZone}"][data-drop-col="${hint.toCol || 0}"]`);
          if (dest) nodes.push(dest);
        }
        core.flashHintNodes(nodes, 950);
        return;
      }

      await executeMoveWithOptionalFly({
        move: hint.move,
        type: hint.move.type,
        fromUid: hint.fromUid,
        extraUid: hint.extraUid,
        toZone: hint.toZone,
        toCol: hint.toCol
      }, true);
    }

    // =======================================================================
    // KASKADOWE AUTO-UKOŃCZENIE (KLONDIKE I FREECELL)
    // =======================================================================
    async function runAutoComplete() {
      if (ctrl.autoRunning || ctrl.busy || !ctrl.variantApi || !ctrl.gameState) return;
      if (typeof ctrl.variantApi.getAutoCompleteStep !== 'function') return;

      ctrl.autoRunning = true;
      if (ctrl.bannerHostEl) ctrl.bannerHostEl.innerHTML = '';
      syncHudMetrics();

      let safety = 60;
      while (!ctrl.destroyed && ctrl.mode === 'playing' && !ctrl.gameState.won && safety-- > 0) {
        const step = ctrl.variantApi.getAutoCompleteStep(ctrl.gameState);
        if (!step) break;

        const fromEl = ctrl.tableHostEl.querySelector(`[data-uid="${step.fromUid}"]`);
        const toEl = ctrl.tableHostEl.querySelector(`[data-drop-zone="${step.toZone}"][data-drop-col="${step.toCol}"]`);
        const cardObj = fromEl ? {
          uid: fromEl.dataset.uid,
          suit: fromEl.dataset.suit,
          rank: fromEl.dataset.rank,
          faceUp: true
        } : null;

        if (fromEl && toEl && cardObj) {
          fromEl.style.opacity = '0.15';
          await core.animateCardFly(fromEl, toEl, cardObj, { duration: 135 });
        }

        if (ctrl.destroyed) break;
        const res = ctrl.variantApi.applyMove(ctrl.gameState, step.move);
        if (!res || !res.ok) break;
        playMoveSound(res);
        attachBoardAndRender();
      }

      ctrl.autoRunning = false;
      syncHudMetrics();

      if (!ctrl.destroyed && ctrl.gameState && ctrl.gameState.won) {
        finishClassicWin();
      }
    }

    // =======================================================================
    // ZAKOŃCZENIE PARTII (WYGRANA KLASYCZNA + KONIEC SERII MECEPY INFINITE)
    // =======================================================================
    function finishClassicWin() {
      const st = ctrl.gameState;
      if (!st) return;
      const vMeta = core.VARIANT_MAP.get(st.variant);
      const timeSec = ctx.getTime();
      const timeBonus = Math.max(0, Math.round(600 - timeSec));
      st.score += timeBonus;
      ctx.setScore(st.score);

      core.recordVariantResult(st.variant, {
        won: true,
        score: st.score,
        timeSec,
        maxCombo: st.maxCombo || 0
      });

      ctx.clearSession();
      stopFountain();
      ctrl.fountainCleanup = core.startCardFountain(ctrl.rootEl);

      ctx.win({
        score: st.score,
        title: `Wygrana — ${vMeta ? vMeta.name : 'Pasjans'}!`,
        subtitle: `Rozdanie #${st.seed} ukończone (+${timeBonus} pkt premii za czas).`,
        extraStats: [
          { label: 'Wynik', value: String(st.score) },
          { label: 'Czas',  value: window.GameEngine.formatTime(timeSec) },
          { label: 'Ruchy', value: String(st.moves) }
        ]
      });
    }

    function finishInfiniteRun() {
      const st = ctrl.gameState;
      if (!st || st.won) return;
      st.won = true;
      const timeSec = ctx.getTime();

      core.recordVariantResult('infinite', {
        won: st.wave >= 2,
        score: st.score,
        timeSec,
        wave: st.wave,
        maxCombo: st.maxCombo
      });

      ctx.clearSession();

      const payload = {
        score: st.score,
        title: 'Koniec serii MECEPY INFINITE',
        subtitle: `Dotarłeś do Fali #${st.wave} (${st.formationName}) · Złote karty: ${st.goldCollected}.`,
        extraStats: [
          { label: 'Wynik',     value: String(st.score) },
          { label: 'Fala',      value: `#${st.wave}` },
          { label: 'Max Combo', value: `x${st.maxCombo}` }
        ]
      };

      if (st.wave >= 2) {
        stopFountain();
        ctrl.fountainCleanup = core.startCardFountain(ctrl.rootEl);
        ctx.win(payload);
      } else {
        ctx.lose(payload);
      }
    }

    // =======================================================================
    // INICJALIZACJA DOM I SKALOWANIE PRZY ZMIANIE ROZMIARU OKNA
    // =======================================================================
    function initDom() {
      core.injectStyles();
      const meta = core.loadMeta();

      const root = document.createElement('div');
      root.className = 'sol-root';
      root.dataset.felt = meta.felt || 'obsidian';

      const bannerHost = document.createElement('div');
      const tableHost = document.createElement('div');
      tableHost.style.width = '100%';
      tableHost.style.flex = '1';
      tableHost.style.display = 'flex';
      tableHost.style.flexDirection = 'column';
      const mentorHost = document.createElement('div');

      root.appendChild(bannerHost);
      root.appendChild(tableHost);
      root.appendChild(mentorHost);

      ctx.board.innerHTML = '';
      ctx.board.appendChild(root);

      ctrl.rootEl = root;
      ctrl.bannerHostEl = bannerHost;
      ctrl.tableHostEl = tableHost;
      ctrl.mentorHostEl = mentorHost;

      ctx.on(window, 'resize', () => {
        clearTimeout(ctrl.resizeTimer);
        ctrl.resizeTimer = setTimeout(() => {
          if (!ctrl.destroyed && isTableActive()) attachBoardAndRender();
        }, 120);
      });

      ctx.addCleanup(() => {
        ctrl.destroyed = true;
        clearTimeout(ctrl.resizeTimer);
        stopFountain();
        detachDrag();
        core.closeGuideModal();
      });

      if (pendingDirectStart && (Date.now() - pendingDirectStart.ts) < 2500) {
        const direct = pendingDirectStart;
        pendingDirectStart = null;
        if (direct.academy) startAcademyLesson(direct.lessonId);
        else startVariant(direct);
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
        if (ctrl.mode !== 'playing' || !ctrl.gameState || ctrl.gameState.won || !ctrl.variantApi) {
          return null;
        }
        return {
          data: {
            variant: ctrl.gameState.variant,
            option: ctrl.gameState.option,
            daily: ctrl.isDailyDeal,
            state: ctrl.gameState
          },
          summary: ctrl.variantApi.getSummary(ctrl.gameState)
        };
      },
      unmount() {
        ctrl.destroyed = true;
        stopFountain();
        detachDrag();
      }
    };
  }

  // =========================================================================
  // REJESTRACJA W UNIWERSALNYM SILNIKU GIER (window.GameEngine)
  // =========================================================================
  GameEngine.register('pasjans', {
    _instance: null,

    mount(ctx, savedData) {
      ctx.setHudConfig({ showScore: true, showTime: true, showMoves: true, showBest: true });
      ctx.input.showTouchPad(false);
      ctx.setUndoAvailable(false);
      ctx.setHintAvailable(false);

      ctx.board.innerHTML = '<div class="mg-empty">Ładowanie modułów kolekcji Pasjansa (6 wariantów + Akademia)...</div>';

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
