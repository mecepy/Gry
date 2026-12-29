/* ==========================================================================
   MECEPY GRY — Główny Kontroler Konsoli (app.js)
   Biblioteka kartridży, dynamiczny loader gra-*.js (GitHub Pages + file://),
   wznawianie partii, ruletka, system 28 rang (rangi.js), 124 odznaki z tajnymi
   osiągnięciami (odznaki.js), backup JSON, diagnostyka GameEngine v2.0
   oraz Deep Theme Bridge z ../motywy.js.
   Zero emoji · Płaska struktura · Eksport globalny: window.MecepyGry
   ========================================================================== */
(function () {
  'use strict';

  const THEME_DISABLED_KEY = 'mecepy_themes_disabled';
  const MANUAL_SEASON_KEY = 'mecepy_manual_season';
  const SECRET_CLICKS_NEEDED = 5;
  const ASSET_VER = '7';

  const SEASON_ACCENTS = Object.freeze({
    winter:     { color: '#60a5fa', label: 'Motyw: Zima' },
    zima:       { color: '#60a5fa', label: 'Motyw: Zima' },
    christmas:  { color: '#f87171', label: 'Motyw: Święta' },
    swieta:     { color: '#f87171', label: 'Motyw: Święta' },
    halloween:  { color: '#fb923c', label: 'Motyw: Halloween' },
    easter:     { color: '#a3e635', label: 'Motyw: Wielkanoc' },
    wielkanoc:  { color: '#fde047', label: 'Motyw: Wielkanoc' },
    wiosna:     { color: '#34d399', label: 'Motyw: Wiosna' },
    spring:     { color: '#34d399', label: 'Motyw: Wiosna' },
    summer:     { color: '#fbbf24', label: 'Motyw: Lato' },
    lato:       { color: '#fbbf24', label: 'Motyw: Lato' },
    valentine:  { color: '#f472b6', label: 'Motyw: Walentynki' },
    walentynki: { color: '#f472b6', label: 'Motyw: Walentynki' },
    newyear:    { color: '#fde047', label: 'Motyw: Sylwester' },
    sylwester:  { color: '#fde047', label: 'Motyw: Sylwester' },
    cyber:      { color: '#c084fc', label: 'Motyw: Cyber' },
    neon:       { color: '#22d3ee', label: 'Motyw: Neon' },
    gold:       { color: '#fbbf24', label: 'Motyw: Złoty' }
  });

  const state = {
    view: 'library',
    games: [],
    gameMap: new Map(),
    themeSync: true,
    themeUnlocked: false,
    secretClickCount: 0,
    secretClickTimer: null,
    typedBuffer: '',
    reduceMotion: false,
    loadingPromises: new Map(),
    library: {
      search: '',
      cat: 'all',
      diff: 'all',
      sort: 'default',
      density: 'standard',
      onlyFavs: false
    },
    statsUI: {
      filter: 'all', // 'all' | 'unlocked' | 'locked' | 'secret'
      scope: 'all'   // 'all' | 'universal' | 'pasjans' | 'saper' | '2048' | 'kolonia' | 'kiosk'
    },
    rulesTargetId: null
  };

  let searchTimer = null;
  let rouletteTimer = null;
  let isApplyingTheme = false;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function engine() { return window.GameEngine || null; }
  function sfx() { return window.GameSound || null; }
  function art() { return window.GameArt || null; }
  function ranksApi() { return window.MecepyRanks || null; }
  function badgesApi() { return window.MecepyBadges || null; }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function norm(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/ł/g, 'l')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  function showToast(msg, type = 'info') {
    const host = $('#mgToastHost');
    if (!host) return;
    const el = document.createElement('div');
    el.className = `mg-toast ${type === 'ok' ? 'is-ok' : (type === 'warn' ? 'is-warn' : (type === 'error' ? 'is-error' : ''))}`;
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(() => { if (el.isConnected) el.remove(); }, 3400);
  }

  function showAchievementToast(badge) {
    const host = $('#mgToastHost');
    if (!host || !badge) return;
    const bApi = badgesApi();
    const iconHtml = bApi ? bApi.renderBadgeIcon(badge, 40) : '';
    const kicker = badge.secret ? 'Odkryto tajną odznakę' : 'Nowa odznaka odblokowana';

    const el = document.createElement('div');
    el.className = 'mg-toast mg-toast-rich';
    el.style.setProperty('--tr-col', badge.tierColor || '#fbbf24');
    el.innerHTML = `
      <div class="mg-toast-ico">${iconHtml}</div>
      <div class="mg-toast-body">
        <span class="mg-toast-kicker">${esc(kicker)} · +${badge.pr} PR</span>
        <strong class="mg-toast-title">${esc(badge.name)}</strong>
        <span class="mg-toast-sub">${esc(badge.desc)}</span>
      </div>
    `;
    host.appendChild(el);
    setTimeout(() => { if (el.isConnected) el.remove(); }, 4800);
  }

  function downloadTextFile(filename, content) {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /**
   * Sprawdza, czy aktywny kartridż gry ma otwarty własny wewnętrzny modal/okno
   * lub przechwytuje klawisz Escape (np. Dowód 18+, Lupa UV, Hurtownia w Kiosku).
   * Zapobiega podwójnej reakcji (zamknięcie modalu + jednoczesna pauza konsoli).
   */
  function hasActiveGameOverlay() {
    const eng = engine();
    if (!eng || !eng.Stage.isActive()) return false;

    const meta = eng.Stage.getActiveMeta();
    const mod = meta ? eng.getModule(meta.id) : null;
    if (mod && typeof mod.hasOpenModal === 'function') {
      try { if (mod.hasOpenModal()) return true; } catch (_e) {}
    }

    const board = $('#stageBoard');
    if (!board) return false;
    const gameOverlays = board.querySelectorAll('.ksk-modal-bg, [data-game-modal="open"], .kol-modal-bg');
    for (let i = 0; i < gameOverlays.length; i++) {
      const el = gameOverlays[i];
      if (el && el.style.display !== 'none' && el.offsetParent !== null) return true;
    }
    return false;
  }

  // =========================================================================
  // 1. INDEKSOWANIE REJESTRU Z gry-lista.js
  // =========================================================================
  function buildGamesIndex() {
    const cats = window.GRY_KATEGORIE || {};
    const diffs = window.GRY_TRUDNOSC || {};
    const rawList = Array.isArray(window.GRY_LISTA) ? window.GRY_LISTA : [];

    state.games = [];
    state.gameMap = new Map();

    rawList.forEach((raw, idx) => {
      if (!raw || !raw.id) return;
      const id = String(raw.id).trim().toLowerCase();
      if (state.gameMap.has(id)) return;

      const catKey = cats[raw.kategoria] ? raw.kategoria : 'logiczne';
      const catMeta = cats[catKey] || { id: catKey, label: catKey, short: catKey, color: '#38bdf8', defaultArt: 'arcade' };
      const diffNum = Math.max(1, Math.min(3, parseInt(raw.trudnosc, 10) || 2));
      const diffMeta = diffs[diffNum] || { level: diffNum, label: 'Średni', color: '#fbbf24' };

      const tags = Array.isArray(raw.tagi) ? raw.tagi.map((t) => String(t).trim()).filter(Boolean) : [];
      const game = {
        order: idx,
        id,
        nazwa: String(raw.nazwa || id),
        opis: String(raw.opis || 'Gra jednoosobowa w bibliotece MECEPY GRY.'),
        kategoria: catKey,
        kategoriaLabel: catMeta.label,
        kategoriaShort: catMeta.short || catMeta.label,
        trudnosc: diffNum,
        trudnoscMeta: diffMeta,
        czas: String(raw.czas || '3-10 min'),
        ilustracja: String(raw.ilustracja || catMeta.defaultArt || 'arcade'),
        kolor: String(raw.kolor || catMeta.color || '#f97316'),
        plik: String(raw.plik || `gra-${id}.js`),
        typ: raw.typ === 'link' ? 'link' : 'module',
        link: String(raw.link || ''),
        rekordTryb: ['high', 'low', 'time'].includes(raw.rekordTryb) ? raw.rekordTryb : 'high',
        aktywna: raw.aktywna !== false,
        tagi: tags,
        sterowanie: String(raw.sterowanie || 'Myszka, klawiatura lub ekran dotykowy.'),
        zasady: Array.isArray(raw.zasady) ? raw.zasady.slice() : [],
        searchBlob: norm([raw.nazwa, raw.opis, catMeta.label, diffMeta.label, tags.join(' '), id].join(' '))
      };

      state.games.push(game);
      state.gameMap.set(id, game);
    });
  }

  // =========================================================================
  // 2. MOTYWY ZE STRONY GŁÓWNEJ (../motywy.js) + UKRYTY SELEKTOR W USTAWIENIACH
  // =========================================================================
  function detectSiteTheme() {
    const root = document.documentElement;
    const season = String(root.getAttribute('data-season') || '').toLowerCase();
    if (window.MECEPY_THEMES && window.MECEPY_THEMES.THEMES && season && window.MECEPY_THEMES.THEMES[season]) {
      const cfg = window.MECEPY_THEMES.THEMES[season];
      return { color: cfg.color || '#f97316', label: `Motyw: ${cfg.menuPL || season}` };
    }
    const keys = Object.keys(SEASON_ACCENTS);
    for (let i = 0; i < keys.length; i++) {
      if (season.includes(keys[i])) return SEASON_ACCENTS[keys[i]];
    }
    return { color: null, label: 'Obsidian Arcade (bazowy)' };
  }

  function syncThemeWithSite(enabled, userTriggered) {
    if (isApplyingTheme) return;
    isApplyingTheme = true;
    try {
      const api = window.MECEPY_THEMES;
      if (!enabled) {
        let prevManual = null;
        try { prevManual = sessionStorage.getItem(MANUAL_SEASON_KEY); } catch (e) {}

        if (api && typeof api.previewSpecial === 'function') api.previewSpecial('__none__');

        try {
          localStorage.setItem(THEME_DISABLED_KEY, '1');
          if (prevManual && prevManual !== '__none__') sessionStorage.setItem(MANUAL_SEASON_KEY, prevManual);
          else sessionStorage.removeItem(MANUAL_SEASON_KEY);
        } catch (e) {}

        const sc = document.getElementById('seasonCanvas');
        if (sc) sc.remove();
        document.querySelectorAll('.season-injected').forEach((el) => el.remove());
        document.documentElement.removeAttribute('data-season');
        document.documentElement.removeAttribute('data-season-dyn');
        document.documentElement.removeAttribute('data-season-fx');
      } else {
        try { localStorage.removeItem(THEME_DISABLED_KEY); } catch (e) {}
        if (userTriggered && api) {
          let savedManual = null;
          try { savedManual = sessionStorage.getItem(MANUAL_SEASON_KEY); } catch (e) {}
          if (savedManual && savedManual !== '__none__' && api.THEMES && api.THEMES[savedManual] && typeof api.previewSpecial === 'function') {
            api.previewSpecial(savedManual);
          } else if (typeof api.resetAuto === 'function') {
            api.resetAuto();
          }
        }
      }
    } finally {
      isApplyingTheme = false;
    }
  }

  function applyThemeSync(userTriggered = false, skipSiteCall = false) {
    const root = document.documentElement;
    root.dataset.themeSync = state.themeSync ? 'on' : 'off';

    const btn = $('#btnThemeSync');
    const lbl = $('#themeSyncLabel');
    const sideName = $('#sidebarThemeName');

    if (btn) {
      btn.classList.toggle('is-on', state.themeSync);
      btn.setAttribute('aria-pressed', state.themeSync ? 'true' : 'false');
    }
    if (lbl) lbl.textContent = state.themeSync ? 'Motyw WŁ' : 'Motyw WYŁ';

    if (!skipSiteCall) syncThemeWithSite(state.themeSync, userTriggered);

    if (!state.themeSync) {
      root.style.removeProperty('--mg-accent');
      if (sideName) sideName.textContent = 'Obsidian Arcade (WYŁ)';
    } else {
      const detected = detectSiteTheme();
      if (detected && detected.color) root.style.setProperty('--mg-accent', detected.color);
      else root.style.removeProperty('--mg-accent');
      if (sideName) sideName.textContent = detected ? detected.label : 'Obsidian Arcade';
    }

    if (state.themeUnlocked) {
      renderSecretThemeList($('#popThemeSearch') ? $('#popThemeSearch').value : '');
    }
  }

  function syncHiddenThemeUI() {
    const on = state.themeUnlocked;
    if ($('#popThemeActions')) $('#popThemeActions').style.display = on ? 'inline-flex' : 'none';
    if ($('#popThemeSearch')) $('#popThemeSearch').style.display = on ? 'block' : 'none';
    if ($('#popThemeList')) $('#popThemeList').style.display = on ? 'flex' : 'none';
    if ($('#popThemeTitle')) $('#popThemeTitle').textContent = on ? 'Ukryty wybór motywów' : 'Motyw strony';
  }

  function unlockSecretThemePicker(openDrawer = false) {
    if (!state.themeUnlocked) {
      state.themeUnlocked = true;
      syncHiddenThemeUI();
      renderSecretThemeList('');
      if (sfx()) sfx().playSuccess();
      showToast('Odblokowano ukryty selektor motywów w Ustawieniach.', 'ok');
    }

    if (openDrawer) {
      const panel = $('#railSettingsPanel');
      const btn = $('#btnToggleSettings');
      if (panel && !panel.classList.contains('open')) {
        panel.classList.add('open');
        if (btn) btn.setAttribute('aria-expanded', 'true');
      }
      const search = $('#popThemeSearch');
      if (search) {
        search.value = '';
        renderSecretThemeList('');
        setTimeout(() => search.focus(), 40);
      }
    }
  }

  function renderSecretThemeList(query = '') {
    if (!state.themeUnlocked) return;
    const listEl = $('#popThemeList');
    if (!listEl) return;

    const api = window.MECEPY_THEMES;
    if (!api || !api.THEMES) {
      listEl.innerHTML = '<div class="mg-muted-sm" style="padding:4px;">Skrypt ../motywy.js nie jest dostępny w tym środowisku.</div>';
      return;
    }

    const q = norm(query);
    const activeSeason = String(document.documentElement.getAttribute('data-season') || '');
    const entries = Object.entries(api.THEMES);
    const out = [];

    for (let i = 0; i < entries.length; i++) {
      const [key, cfg] = entries[i];
      const name = cfg.menuPL || (cfg.pl ? cfg.pl.split(' • ')[0] : key);
      const hay = norm(`${name} ${key} ${cfg.dateLabel || ''} ${cfg.badge || ''}`);
      if (q && !hay.includes(q)) continue;
      const col = cfg.color || '#f97316';
      out.push(`
        <button type="button" class="mg-theme-item ${activeSeason === key ? 'active' : ''}" data-pick-theme="${esc(key)}" style="--th-col:${esc(col)};">
          <span style="display:inline-flex;align-items:center;gap:7px;min-width:0;">
            <span style="width:7px;height:7px;border-radius:50%;background:${esc(col)};flex-shrink:0;"></span>
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(name)}</span>
          </span>
          <span style="font-size:0.62rem;color:${esc(col)};flex-shrink:0;">${esc(cfg.dateLabel || cfg.badge || '')}</span>
        </button>
      `);
    }

    listEl.innerHTML = out.length
      ? out.slice(0, 80).join('')
      : '<div class="mg-muted-sm" style="padding:4px;">Brak pasującego motywu.</div>';
  }

  function selectSecretTheme(mode, key = null) {
    const api = window.MECEPY_THEMES;
    if (!api) {
      showToast('Brak połączenia z ../motywy.js.', 'warn');
      return;
    }

    state.themeSync = true;
    try { localStorage.removeItem(THEME_DISABLED_KEY); } catch (e) {}

    if (mode === 'auto') {
      if (typeof api.resetAuto === 'function') api.resetAuto();
      if (sfx()) sfx().playClick();
      showToast('Przywrócono automatyczny motyw na bieżący dzień.', 'ok');
    } else if (mode === 'random') {
      const keys = Object.keys(api.THEMES || {});
      if (!keys.length) return;
      const rnd = keys[Math.floor(Math.random() * keys.length)];
      if (typeof api.previewSpecial === 'function') api.previewSpecial(rnd);
      if (sfx()) sfx().playTabSwitch();
      const cfg = api.THEMES[rnd];
      showToast(`Wylosowano motyw: ${(cfg && cfg.menuPL) || rnd}`, 'ok');
    } else if (mode === 'pick' && key && api.THEMES && api.THEMES[key]) {
      if (typeof api.previewSpecial === 'function') api.previewSpecial(key);
      if (sfx()) sfx().playClick();
      const cfg = api.THEMES[key];
      showToast(`Aktywowano motyw: ${(cfg && cfg.menuPL) || key}`, 'ok');
    }

    applyThemeSync(false, true);
  }

  // =========================================================================
  // 3. AUDIO, ANIMACJE, NAWIGACJA, RANGA W DOKU I LICZNIKI
  // =========================================================================
  function syncSoundUI() {
    const sound = sfx();
    const on = sound ? sound.isEnabled() : false;
    const volPct = sound ? Math.round(sound.getVolume() * 100) : 65;

    const btn = $('#btnSoundToggle');
    if (btn) {
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    const ico = $('#soundIconMount');
    if (ico && art()) ico.innerHTML = art().renderIcon(on ? 'soundOn' : 'soundOff');
    if ($('#soundToggleLabel')) $('#soundToggleLabel').textContent = on ? 'Dźwięk WŁ' : 'Cisza';
    if ($('#prefSoundVol')) $('#prefSoundVol').value = String(volPct);
    if ($('#prefSoundVolVal')) $('#prefSoundVolVal').textContent = `${volPct}%`;
  }

  function applyReduceMotion() {
    document.documentElement.dataset.reduceMotion = state.reduceMotion ? 'on' : 'off';
    if ($('#prefReduceMotion')) $('#prefReduceMotion').checked = state.reduceMotion;
  }

  function renderRailRankCard() {
    const cardEl = $('#railRankCard');
    const eng = engine();
    const rApi = ranksApi();
    if (!cardEl || !eng || !rApi) return;

    const rankInfo = eng.Storage.getRankInfo();
    cardEl.style.setProperty('--mr-acc', rankInfo.current.primary);
    cardEl.innerHTML = rApi.renderRailCardHtml(rankInfo);
  }

  function updateGlobalCounters() {
    const eng = engine();
    const activeCount = state.games.filter((g) => g.aktywna).length;
    const favs = eng ? eng.Storage.getFavorites() : new Set();
    const stats = eng ? eng.Storage.getAllStats() : { totalPlayed: 0, totalWon: 0 };
    const sessions = eng ? eng.Storage.listSessions().filter((s) => state.gameMap.has(s.gameId)) : [];

    if ($('#navLibCount')) $('#navLibCount').textContent = String(state.games.length);
    if ($('#navWinsCount')) $('#navWinsCount').textContent = String(stats.totalWon);
    if ($('#hudFavCount')) $('#hudFavCount').textContent = String(favs.size);
    if ($('#diagQuickBadge') && eng) $('#diagQuickBadge').textContent = `SDK v${eng.VERSION}`;

    if ($('#hudLibraryStatus')) {
      $('#hudLibraryStatus').textContent = state.games.length
        ? `${activeCount} aktywnych · ${sessions.length} w toku`
        : 'Silnik gotowy · 0 gier';
    }

    const favBtn = $('#btnHudFavs');
    if (favBtn) {
      favBtn.classList.toggle('is-on', state.library.onlyFavs);
      favBtn.setAttribute('aria-pressed', state.library.onlyFavs ? 'true' : 'false');
    }

    $$('#libCatRibbon [data-cat-count]').forEach((el) => {
      const key = el.dataset.catCount;
      const cnt = key === 'all'
        ? state.games.length
        : state.games.filter((g) => g.kategoria === key).length;
      el.textContent = String(cnt);
    });

    const stageActive = eng && eng.Stage.isActive();
    const stageBtn = $('#navStageBtn');
    if (stageBtn) {
      stageBtn.style.display = stageActive ? 'flex' : 'none';
      const meta = stageActive ? eng.Stage.getActiveMeta() : null;
      if ($('#navStageLabel') && meta) $('#navStageLabel').textContent = meta.nazwa;
    }

    const bAct = $('#bnavActionBtn');
    const bLbl = $('#bnavActionLabel');
    if (bAct && bLbl) {
      if (state.view === 'stage' && stageActive) {
        bAct.dataset.bnavAction = 'pause';
        bLbl.textContent = 'Pauza';
      } else {
        bAct.dataset.bnavAction = 'random';
        bLbl.textContent = 'Losuj';
      }
    }

    renderRailRankCard();
  }

  function switchView(viewName, silent = false) {
    if (!['library', 'stats', 'stage'].includes(viewName)) return;
    const eng = engine();

    if (state.view === 'stage' && viewName !== 'stage' && eng && eng.Stage.isActive() && !eng.Stage.isPaused() && !eng.Stage.isEnded()) {
      eng.Stage.pause();
    }

    const changed = state.view !== viewName;
    state.view = viewName;
    document.body.classList.toggle('is-playing', viewName === 'stage');

    $$('.mg-view').forEach((sec) => sec.classList.toggle('active', sec.id === `view-${viewName}`));
    $$('.mg-rail-btn[data-view], .mg-mobile-nav button[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    if (changed && !silent && sfx()) sfx().playTabSwitch();

    if (viewName === 'library') {
      renderResumeStrip();
      renderLibraryGrid();
    } else if (viewName === 'stats') {
      if (eng) eng.Storage.syncProgress({ notify: true });
      renderStatsView();
    }

    updateGlobalCounters();
    window.scrollTo({ top: 0, behavior: state.reduceMotion ? 'auto' : 'smooth' });
  }

  // =========================================================================
  // 4. WIDOK BIBLIOTEKI KARTRIDŻY + KAFELEK „KOLEJNA GRA W PRZYGOTOWANIU”
  // =========================================================================
  function renderResumeStrip() {
    const strip = $('#mgResumeStrip');
    const listEl = $('#mgResumeList');
    const eng = engine();
    if (!strip || !listEl || !eng) return;

    const sessions = eng.Storage.listSessions()
      .map((s) => ({ session: s, game: state.gameMap.get(s.gameId) }))
      .filter((x) => x.game && x.game.aktywna);

    if (!sessions.length) {
      strip.style.display = 'none';
      listEl.innerHTML = '';
      return;
    }

    strip.style.display = 'flex';
    listEl.innerHTML = sessions.map(({ session, game }) => `
      <div class="mg-resume-item">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          <div style="width:44px;height:36px;flex-shrink:0;">${art() ? art().renderCover(game.ilustracja, game.kolor) : ''}</div>
          <div style="min-width:0;">
            <strong style="font-size:0.84rem;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(game.nazwa)}</strong>
            <span class="mg-muted-sm" style="margin:0;">${esc(session.summary || `Wynik: ${session.score} · Czas: ${eng.formatTime(session.timeSec)}`)}</span>
          </div>
        </div>
        <div style="display:inline-flex;gap:5px;flex-shrink:0;">
          <button type="button" class="mg-btn mg-btn-primary mg-btn-xs" data-resume-game="${esc(game.id)}">Wznów</button>
          <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-drop-session="${esc(game.id)}" title="Usuń zapisaną partię">Usuń</button>
        </div>
      </div>
    `).join('');
  }

  function renderActiveFilterPills() {
    const wrap = $('#libActivePills');
    if (!wrap) return;
    const f = state.library;
    const pills = [];
    const cats = window.GRY_KATEGORIE || {};
    const diffs = window.GRY_TRUDNOSC || {};

    if (f.search.trim()) pills.push(`<button type="button" class="mg-filter-pill" data-rm-flt="search">Szukaj: ${esc(f.search.trim())} ×</button>`);
    if (f.cat !== 'all') pills.push(`<button type="button" class="mg-filter-pill" data-rm-flt="cat">Gatunek: ${esc((cats[f.cat] && cats[f.cat].label) || f.cat)} ×</button>`);
    if (f.diff !== 'all') pills.push(`<button type="button" class="mg-filter-pill" data-rm-flt="diff">Trudność: ${esc((diffs[f.diff] && diffs[f.diff].label) || f.diff)} ×</button>`);
    if (f.onlyFavs) pills.push('<button type="button" class="mg-filter-pill" data-rm-flt="favs">Tylko ulubione ×</button>');

    if (!pills.length) {
      wrap.style.display = 'none';
      wrap.innerHTML = '';
      return;
    }

    pills.push('<button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-rm-flt="ALL">Wyczyść filtry</button>');
    wrap.innerHTML = pills.join('');
    wrap.style.display = 'flex';
  }

  function getFilteredGames() {
    const f = state.library;
    const eng = engine();
    const favs = eng ? eng.Storage.getFavorites() : new Set();
    const q = norm(f.search);

    const list = state.games.filter((g) => {
      if (f.cat !== 'all' && g.kategoria !== f.cat) return false;
      if (f.diff !== 'all' && String(g.trudnosc) !== String(f.diff)) return false;
      if (f.onlyFavs && !favs.has(g.id)) return false;
      if (q) {
        const terms = q.split(/\s+/).filter(Boolean);
        for (let i = 0; i < terms.length; i++) {
          if (!g.searchBlob.includes(terms[i])) return false;
        }
      }
      return true;
    });

    list.sort((a, b) => {
      switch (f.sort) {
        case 'alpha_asc':  return a.nazwa.localeCompare(b.nazwa, 'pl');
        case 'alpha_desc': return b.nazwa.localeCompare(a.nazwa, 'pl');
        case 'diff_asc':   return (a.trudnosc - b.trudnosc) || a.nazwa.localeCompare(b.nazwa, 'pl');
        case 'diff_desc':  return (b.trudnosc - a.trudnosc) || a.nazwa.localeCompare(b.nazwa, 'pl');
        case 'most_played': {
          const pa = eng ? eng.Storage.getGameStats(a.id).played : 0;
          const pb = eng ? eng.Storage.getGameStats(b.id).played : 0;
          return (pb - pa) || a.nazwa.localeCompare(b.nazwa, 'pl');
        }
        default: return a.order - b.order;
      }
    });

    return list;
  }

  function formatRecordLabel(game, gs) {
    if (!gs || !gs.played) return game.czas;
    if (game.rekordTryb === 'time' && gs.bestTime !== null) {
      return `Rekord: ${engine().formatTime(gs.bestTime)}`;
    }
    if (gs.bestScore !== null) {
      return `Rekord: ${gs.bestScore}`;
    }
    return `Partie: ${gs.played}`;
  }

  function renderCartridgeCard(game, idx) {
    const eng = engine();
    const favs = eng ? eng.Storage.getFavorites() : new Set();
    const isFav = favs.has(game.id);
    const gs = eng ? eng.Storage.getGameStats(game.id) : null;
    const hasSave = eng ? Boolean(eng.Storage.loadSession(game.id)) : false;
    const diffCol = game.trudnoscMeta.color || '#fbbf24';
    const staggerMs = state.reduceMotion ? 0 : Math.min(300, (idx % 12) * 24);
    const coverSvg = art() ? art().renderCover(game.ilustracja, game.kolor) : '';
    const heartSvg = art() ? art().renderIcon('heart') : '';

    return `
      <article class="mg-cartridge ${game.aktywna ? '' : 'is-soon'}" data-launch-game="${esc(game.id)}" style="--card-acc:${esc(game.kolor)};--card-d:${staggerMs}ms;">
        <div class="mg-cartridge-top">
          <div class="mg-badges-row">
            <span class="mg-pill" style="color:${esc(game.kolor)};border-color:${esc(game.kolor)}55;">${esc(game.kategoriaShort)}</span>
            <span class="mg-pill" style="color:${esc(diffCol)};">${esc(game.trudnoscMeta.label)}</span>
            ${hasSave ? '<span class="mg-pill mg-pill-save">W toku</span>' : ''}
            ${!game.aktywna ? '<span class="mg-pill">Wkrótce</span>' : ''}
          </div>
          <button type="button" class="mg-fav-btn ${isFav ? 'is-fav' : ''}" data-fav-game="${esc(game.id)}" title="${isFav ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'}" aria-label="Ulubione">${heartSvg}</button>
        </div>

        <div class="mg-cartridge-art">${coverSvg}</div>

        <div class="mg-cartridge-title">${esc(game.nazwa)}</div>
        <div class="mg-cartridge-desc">${esc(game.opis)}</div>

        <div class="mg-cartridge-foot">
          <span>${esc(formatRecordLabel(game, gs))}</span>
          <button type="button" class="mg-mini-chip" data-open-rules="${esc(game.id)}" title="Zobacz zasady gry">Zasady</button>
        </div>
      </article>
    `;
  }

  function renderSoonAutoSlot(shownCount) {
    const isEmpty = shownCount === 0;
    const dSpan = isEmpty ? 4 : (4 - (shownCount % 4));
    const tSpan = isEmpty ? 3 : (3 - (shownCount % 3));
    const mSpan = isEmpty ? 2 : (2 - (shownCount % 2));

    const title = 'Kolejna gra w przygotowaniu';
    const sub = state.games.length === 0
      ? 'Silnik MECEPY GRY, audio Web Audio API, obsługa kart, siatek 2D i motywów są gotowe. Pierwsze gry solo pojawią się tutaj po dodaniu plików gra-*.js do rejestru gry-lista.js.'
      : (isEmpty
          ? 'Brak gier spełniających obecne filtry, ale biblioteka jest stale rozbudowywana o kolejne tytuły solo.'
          : 'Biblioteka rośnie na bieżąco — kolejne klasyki karciane, logiczne, strategiczne i symulatory są już w planach.');

    const soonSvg = art() ? art().renderCover('soon', 'var(--mg-accent,#f97316)') : '';

    return `
      <button type="button" class="mg-soon-slot span-d-${dSpan} span-t-${tSpan} span-m-${mSpan}" id="btnSoonSlot">
        <div class="mg-soon-art">${soonSvg}</div>
        <div>
          <div class="mg-soon-title">${esc(title)}</div>
          <div class="mg-soon-sub">${esc(sub)}</div>
        </div>
      </button>
    `;
  }

  function renderLibraryGrid() {
    const grid = $('#libGrid');
    if (!grid) return;

    const isCompact = state.library.density === 'compact';
    grid.classList.toggle('is-compact', isCompact);
    grid.classList.toggle('mg-games-grid', isCompact);

    $$('#libDensitySeg button[data-density]').forEach((b) => {
      const on = b.dataset.density === state.library.density;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('#libCatRibbon .mg-tab[data-cat]').forEach((b) => {
      const on = b.dataset.cat === state.library.cat;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });

    const cats = window.GRY_KATEGORIE || {};
    if (state.library.cat !== 'all' && cats[state.library.cat]) {
      document.documentElement.style.setProperty('--mg-accent-2', cats[state.library.cat].color);
    } else {
      document.documentElement.style.removeProperty('--mg-accent-2');
    }

    renderActiveFilterPills();

    const filtered = getFilteredGames();
    if ($('#libSearchBadge')) $('#libSearchBadge').textContent = String(filtered.length);

    if ($('#libResultsInfo')) {
      if (state.games.length === 0) {
        $('#libResultsInfo').textContent = 'Platforma gotowa — czekamy na pierwsze kartridże w gry-lista.js';
      } else {
        $('#libResultsInfo').textContent = `Wyświetlono ${filtered.length} z ${state.games.length} gier w rejestrze`;
      }
    }

    const cardsHtml = filtered.map((g, idx) => renderCartridgeCard(g, idx)).join('');
    const soonHtml = renderSoonAutoSlot(filtered.length);
    grid.innerHTML = cardsHtml + soonHtml;
  }

  // =========================================================================
  // 5. DYNAMICZNY LOADER PLIKÓW gra-*.js I URUCHAMIANIE GIER
  // =========================================================================
  function loadGameScript(game) {
    const eng = engine();
    if (!eng) return Promise.reject(new Error('Brak załadowanego modułu engine.js.'));
    if (eng.hasModule(game.id)) return Promise.resolve(eng.getModule(game.id));
    if (state.loadingPromises.has(game.id)) return state.loadingPromises.get(game.id);

    const promise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const isLocal = window.location && window.location.protocol === 'file:';
      script.src = isLocal ? game.plik : `${game.plik}?v=${ASSET_VER}`;
      script.async = true;

      script.onload = () => {
        const mod = eng.getModule(game.id);
        if (mod) {
          resolve(mod);
        } else {
          reject(new Error(`Plik ${game.plik} został wczytany, ale nie zarejestrował gry przez GameEngine.register('${game.id}', ...).`));
        }
      };

      script.onerror = () => {
        script.remove();
        reject(new Error(`Nie udało się wczytać pliku ${game.plik}. Sprawdź, czy znajduje się w głównym katalogu repozytorium.`));
      };

      document.body.appendChild(script);
    }).finally(() => {
      state.loadingPromises.delete(game.id);
    });

    state.loadingPromises.set(game.id, promise);
    return promise;
  }

  async function launchGame(gameId, opts = {}) {
    const game = state.gameMap.get(String(gameId || '').toLowerCase());
    if (!game) {
      showToast('Nie znaleziono wskazanej gry w rejestrze.', 'warn');
      return;
    }

    if (!game.aktywna) {
      if (sfx()) sfx().playWarn();
      openRulesModal(game.id, false);
      showToast(`Gra „${game.nazwa}” jest obecnie w przygotowaniu.`, 'info');
      return;
    }

    if (game.typ === 'link' && game.link) {
      window.location.href = game.link;
      return;
    }

    const eng = engine();
    if (!eng) return;

    closeAllModals();
    switchView('stage', true);
    eng.Stage.showLoading(true, `Ładowanie kartridża: ${game.nazwa}...`);

    try {
      const mod = await loadGameScript(game);
      const hasSaved = Boolean(eng.Storage.loadSession(game.id));
      const shouldResume = opts.resume !== undefined ? Boolean(opts.resume) : hasSaved;

      eng.Stage.mountGame(game, mod, {
        resume: shouldResume,
        fromRoulette: Boolean(opts.fromRoulette)
      });
      updateGlobalCounters();

      if (shouldResume && hasSaved) {
        showToast(`Wznowiono zapisaną partię: ${game.nazwa}`, 'ok');
      }
      try {
        history.replaceState(null, '', `#gra=${encodeURIComponent(game.id)}`);
      } catch (e) {}
    } catch (err) {
      eng.Stage.showLoading(false);
      if (sfx()) sfx().playError();
      showToast(err.message, 'error');
      const board = $('#stageBoard');
      if (board) {
        board.innerHTML = `<div class="mg-empty">${esc(err.message)}</div>`;
      }
    }
  }

  function exitStageToLibrary() {
    const eng = engine();
    if (eng && eng.Stage.isActive()) {
      eng.Stage.unmountGame({ saveSession: true });
    }
    try {
      if (window.location.hash.startsWith('#gra=')) {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    } catch (e) {}
    switchView('library');
  }

  // =========================================================================
  // 6. RULETKA LOSOWANIA GRY
  // =========================================================================
  function runGameRoulette() {
    const pool = getFilteredGames().filter((g) => g.aktywna);
    const activeAll = pool.length ? pool : state.games.filter((g) => g.aktywna);

    if (!activeAll.length) {
      if (sfx()) sfx().playWarn();
      showToast('Dodaj pierwszą aktywną grę w gry-lista.js, aby uruchomić losowanie.', 'info');
      return;
    }

    const winner = activeAll[Math.floor(Math.random() * activeAll.length)];
    if (state.reduceMotion || activeAll.length === 1) {
      if (sfx()) sfx().playRouletteWin();
      launchGame(winner.id, { fromRoulette: true });
      return;
    }

    const modal = $('#rouletteModal');
    const artEl = $('#rouletteArt');
    const nameEl = $('#rouletteName');
    const metaEl = $('#rouletteMeta');
    if (!modal || !artEl || !nameEl) {
      launchGame(winner.id, { fromRoulette: true });
      return;
    }

    clearTimeout(rouletteTimer);
    modal.classList.add('open');

    const totalSteps = 10;
    let step = 0;

    const tick = () => {
      step++;
      const isFinal = step >= totalSteps;
      const picked = isFinal ? winner : activeAll[Math.floor(Math.random() * activeAll.length)];

      artEl.innerHTML = art() ? art().renderCover(picked.ilustracja, picked.kolor) : '';
      nameEl.textContent = picked.nazwa;
      if (metaEl) metaEl.textContent = `${picked.kategoriaLabel} · ${picked.trudnoscMeta.label} · ${picked.czas}`;

      if (!isFinal) {
        if (sfx()) sfx().playRouletteTick(step / totalSteps);
        rouletteTimer = setTimeout(tick, 55 + Math.pow(step, 1.55) * 9);
      } else {
        if (sfx()) sfx().playRouletteWin();
        rouletteTimer = setTimeout(() => {
          modal.classList.remove('open');
          launchGame(winner.id, { fromRoulette: true });
        }, 420);
      }
    };

    tick();
  }

  // =========================================================================
  // 7. WIDOK STATYSTYK: RANGA GLOBALNA, UNIWERSALNE REKORDY I 124 ODZNAKI
  // =========================================================================
  function renderStatsView() {
    const eng = engine();
    if (!eng) return;

    const all = eng.Storage.getAllStats();
    const badgeEval = eng.Storage.getBadgesState();
    const rankInfo = eng.Storage.getRankInfo(badgeEval);
    const rApi = ranksApi();
    const bApi = badgesApi();

    // 1. Panel Rangi Globalnej
    const heroEl = $('#statsRankHero');
    if (heroEl && rApi) {
      heroEl.innerHTML = rApi.renderStatsHeroHtml(rankInfo, badgeEval);
    }

    // 2. Główne kafelki KPI
    const distinctPlayed = Object.values(all.perGame).filter((g) => g && g.played > 0).length;
    const winRate = all.totalPlayed > 0 ? Math.round((all.totalWon / all.totalPlayed) * 100) : 0;

    if ($('#kpiTotalPlayed')) $('#kpiTotalPlayed').textContent = String(all.totalPlayed);
    if ($('#kpiDistinctGames')) $('#kpiDistinctGames').textContent = `${distinctPlayed} różnych gier`;
    if ($('#kpiTotalWon')) $('#kpiTotalWon').textContent = String(all.totalWon);
    if ($('#kpiWinRate')) $('#kpiWinRate').textContent = `Skuteczność: ${winRate}%`;
    if ($('#kpiTotalTime')) $('#kpiTotalTime').textContent = eng.formatDurationShort(all.totalTimeSec);
    if ($('#kpiStreakInfo')) {
      $('#kpiStreakInfo').textContent = `Seria: ${all.currentWinStreak || 0} · Rekord: ${all.bestWinStreak || 0}`;
    }
    if ($('#kpiBadgesCount')) {
      $('#kpiBadgesCount').textContent = `${badgeEval.unlockedCount} / ${badgeEval.totalCount}`;
    }
    if ($('#kpiBadgesSub')) {
      $('#kpiBadgesSub').textContent = `Tajne: ${badgeEval.secretUnlocked}/${badgeEval.secretTotal} · +${badgeEval.earnedPR} PR`;
    }

    // 3. Uniwersalne rekordy globalne
    const uniStrip = $('#statsUniversalStrip');
    if (uniStrip) {
      const sumBest = badgeEval.ctx ? badgeEval.ctx.sumBestScores : 0;
      const fastStr = all.fastestWinSec ? eng.formatTime(all.fastestWinSec) : '—';
      const items = [
        { label: 'Najdłuższa passa', value: String(all.bestWinStreak || 0), note: `Obecna: ${all.currentWinStreak || 0}` },
        { label: 'Dni z rzędu',      value: String(all.bestDayStreak || 0), note: `Aktywna: ${all.currentDayStreak || 0}` },
        { label: 'Czyste wygrane',   value: String(all.cleanWins || 0),     note: 'Bez Pomocy i Cofnij' },
        { label: 'Pobite rekordy',   value: String(all.recordsBroken || 0), note: 'Nowe życiówki' },
        { label: 'Najszybsza gra',   value: fastStr,                        note: 'Najkrótsza wygrana' },
        { label: 'Suma rekordów',    value: sumBest.toLocaleString('pl-PL'), note: 'Punkty ze wszystkich gier' }
      ];
      uniStrip.innerHTML = items.map((it) => `
        <div class="mg-uni-item">
          <span>${esc(it.label)}</span>
          <strong>${esc(it.value)}</strong>
          <small>${esc(it.note)}</small>
        </div>
      `).join('');
    }

    // 4. Sekcja odznak z filtrami (jawne + WYŁĄCZNIE odkryte tajne)
    if ($('#statsBadgesHint')) {
      $('#statsBadgesHint').textContent = `Jawne: ${badgeEval.publicUnlocked}/${badgeEval.publicTotal} · Odkryte tajne: ${badgeEval.secretUnlocked}/${badgeEval.secretTotal}`;
    }

    $$('#statsBadgeFilters [data-bflt]').forEach((b) => {
      const on = b.dataset.bflt === state.statsUI.filter;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if ($('#statsBadgeScope')) $('#statsBadgeScope').value = state.statsUI.scope;

    const badgesEl = $('#statsBadgesGrid');
    if (badgesEl) {
      if (bApi) {
        const list = bApi.filterVisible(badgeEval, state.statsUI);
        if (list.length) {
          badgesEl.innerHTML = list.map((b) => bApi.renderBadgeCardHtml(b)).join('');
        } else {
          const emptyMsg = state.statsUI.filter === 'secret'
            ? 'Nie odkryto jeszcze żadnego tajnego osiągnięcia w tym filtrze — graj dalej, aby je ujawniać.'
            : 'Brak odznak spełniających wybrane filtry.';
          badgesEl.innerHTML = `<div class="mg-empty" style="grid-column:1 / -1;">${esc(emptyMsg)}</div>`;
        }
      } else {
        badgesEl.innerHTML = badgeEval.all.map((b) => `
          <div class="mg-badge-card ${b.unlocked ? 'is-unlocked' : ''}">
            <div class="mg-badge-art">${art() ? art().renderBadge(b.id, b.unlocked) : ''}</div>
            <div>
              <div style="font-size:0.84rem;font-weight:800;">${esc(b.name)}</div>
              <div class="mg-muted-sm" style="margin-top:2px;">${esc(b.desc)}</div>
            </div>
          </div>
        `).join('');
      }
    }

    const teaserEl = $('#statsSecretTeaser');
    if (teaserEl) {
      if (badgeEval.secretHiddenRemaining > 0) {
        teaserEl.style.display = 'flex';
        teaserEl.innerHTML = `
          <span class="mb-secret-dot" aria-hidden="true"></span>
          <span>Poza powyższą listą czeka jeszcze <strong>${badgeEval.secretHiddenRemaining}</strong> ukrytych osiągnięć. Pozostają niewidoczne, aby nie zaśmiecać listy, i odblokowują się automatycznie podczas gry.</span>
        `;
      } else {
        teaserEl.style.display = 'none';
      }
    }

    // 5. Tabela rekordów według gier
    const recEl = $('#statsRecordsList');
    if (recEl) {
      const rows = state.games
        .map((g) => ({ game: g, gs: eng.Storage.getGameStats(g.id) }))
        .filter((x) => x.gs.played > 0)
        .sort((a, b) => (b.gs.lastPlayed || 0) - (a.gs.lastPlayed || 0));

      if (!rows.length) {
        recEl.innerHTML = '<div class="mg-empty">Nie rozegrano jeszcze żadnej partii. Twoje rekordy pojawią się tutaj automatycznie.</div>';
      } else {
        recEl.innerHTML = rows.map(({ game, gs }) => `
          <div class="mg-record-row">
            <div class="mg-record-left">
              <div class="mg-record-art">${art() ? art().renderCover(game.ilustracja, game.kolor) : ''}</div>
              <div>
                <strong style="font-size:0.9rem;display:block;">${esc(game.nazwa)}</strong>
                <span class="mg-muted-sm" style="margin:0;">${esc(game.kategoriaLabel)}</span>
              </div>
            </div>
            <div class="mg-record-stats">
              <span>Partie: <strong>${gs.played}</strong></span>
              <span>Wygrane: <strong style="color:var(--mg-ok);">${gs.won}</strong></span>
              <span>Rekord: <strong style="color:#fbbf24;">${gs.bestScore !== null ? gs.bestScore : '—'}</strong></span>
              <span>Najlepszy czas: <strong>${gs.bestTime !== null ? eng.formatTime(gs.bestTime) : '—'}</strong></span>
              <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" data-launch-game="${esc(game.id)}">Graj</button>
            </div>
          </div>
        `).join('');
      }
    }
  }

  // =========================================================================
  // 8. MODALE: DRABINKA 28 RANG, AWANS RANGI, ZASADY, DIAGNOSTYKA v2.0, BACKUP
  // =========================================================================
  function openRankLadderModal() {
    const eng = engine();
    const rApi = ranksApi();
    const modal = $('#rankLadderModal');
    const body = $('#rankLadderBody');
    if (!eng || !rApi || !modal || !body) return;

    const rankInfo = eng.Storage.getRankInfo();
    body.innerHTML = rApi.renderLadderModalHtml(rankInfo);
    modal.classList.add('open');
    if (sfx()) sfx().playClick();
  }

  function openRankUpModal(detail) {
    const rApi = ranksApi();
    const modal = $('#rankUpModal');
    if (!rApi || !modal || !detail || !detail.toRank) return;

    const r = detail.toRank;
    if ($('#rankUpEmblem')) $('#rankUpEmblem').innerHTML = rApi.renderRankIcon(r, { size: 112 });
    if ($('#rankUpTitle')) {
      $('#rankUpTitle').textContent = r.name;
      $('#rankUpTitle').style.color = r.primary;
    }
    if ($('#rankUpSub')) {
      const fromName = detail.fromRank ? detail.fromRank.name : '';
      $('#rankUpSub').textContent = fromName
        ? `Awans z ${fromName} na ${r.name} · Łącznie ${detail.pr.toLocaleString('pl-PL')} PR.`
        : `Osiągnięto rangę ${r.name} · ${detail.pr.toLocaleString('pl-PL')} PR.`;
    }

    const box = modal.querySelector('.mr-rankup-box');
    if (box) {
      box.style.setProperty('--mr-acc', r.primary);
      box.style.setProperty('--mr-glow', r.glow);
    }

    modal.classList.add('open');
    if (sfx()) sfx().playNewRecord();
  }

  function openRulesModal(gameId, allowPlayBtn = true) {
    const game = state.gameMap.get(String(gameId || '').toLowerCase());
    if (!game) return;
    state.rulesTargetId = game.id;

    if ($('#rulesTitle')) $('#rulesTitle').textContent = game.nazwa;
    if ($('#rulesBadges')) {
      $('#rulesBadges').innerHTML = `
        <span class="mg-pill" style="color:${esc(game.kolor)};">${esc(game.kategoriaLabel)}</span>
        <span class="mg-pill" style="color:${esc(game.trudnoscMeta.color)};">${esc(game.trudnoscMeta.label)}</span>
        <span class="mg-pill">${esc(game.czas)}</span>
      `;
    }

    const body = $('#rulesBody');
    if (body) {
      const rulesList = game.zasady.length
        ? `<ul>${game.zasady.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`
        : `<p>${esc(game.opis)}</p>`;

      body.innerHTML = `
        <p style="margin:0;color:var(--mg-text);">${esc(game.opis)}</p>
        <div>
          <strong style="font-size:0.74rem;text-transform:uppercase;letter-spacing:0.08em;color:var(--mg-accent);">Sterowanie</strong>
          <p style="margin:4px 0 0;">${esc(game.sterowanie)}</p>
        </div>
        <div>
          <strong style="font-size:0.74rem;text-transform:uppercase;letter-spacing:0.08em;color:var(--mg-accent);">Zasady</strong>
          ${rulesList}
        </div>
      `;
    }

    const playBtn = $('#btnRulesPlay');
    if (playBtn) {
      const showPlay = allowPlayBtn && game.aktywna && state.view !== 'stage';
      playBtn.style.display = showPlay ? 'inline-flex' : 'none';
    }

    const modal = $('#rulesModal');
    if (modal) modal.classList.add('open');
    if (sfx()) sfx().playClick();
  }

  function openDiagnosticsModal() {
    const eng = engine();
    const sound = sfx();
    const soundSt = sound ? sound.getStatus() : { supported: false, contextState: 'brak', enabled: false, volumePct: 0 };
    const themesOk = Boolean(window.MECEPY_THEMES && window.MECEPY_THEMES.THEMES);
    const rApi = ranksApi();
    const bApi = badgesApi();
    const webglOk = Boolean(eng && eng.Shader && eng.Shader.isSupported());
    const gamepadOk = Boolean(eng && eng.Input && eng.Input.hasGamepadSupport());

    let connectedPads = 0;
    if (gamepadOk && navigator && typeof navigator.getGamepads === 'function') {
      try {
        const list = navigator.getGamepads();
        for (let i = 0; i < list.length; i++) {
          if (list[i] && list[i].connected) connectedPads++;
        }
      } catch (e) {}
    }

    const modules = [
      { name: 'GameEngine (SDK)', ok: Boolean(eng), note: eng ? `v${eng.VERSION}` : 'Brak' },
      { name: 'ProcGen (v2.0)',   ok: Boolean(eng && eng.ProcGen && eng.RNG), note: eng && eng.ProcGen ? 'RNG/Noise/WFC' : 'Brak' },
      { name: 'Physics (v2.0)',   ok: Boolean(eng && eng.Physics), note: eng && eng.Physics ? '2D/CCD/Ray' : 'Brak' },
      { name: 'Shader (WebGL)',   ok: webglOk, note: webglOk ? 'WebGL Aktywny' : 'Fallback 2D' },
      { name: 'Lighting & Cam',   ok: Boolean(eng && eng.Lighting2D && eng.Camera && eng.Particles), note: eng && eng.Lighting2D ? '2D/Trauma/Pool' : 'Brak' },
      { name: 'AI & FSM (v2.0)',  ok: Boolean(eng && eng.AI && eng.FSM), note: eng && eng.AI ? 'A*/Flow/Steer' : 'Brak' },
      { name: 'Gamepad API',      ok: gamepadOk, note: gamepadOk ? (connectedPads > 0 ? `Pad: ${connectedPads}` : 'Gotowy') : 'Brak' },
      { name: 'GameArt (SVG)',    ok: Boolean(art()), note: art() ? 'Wektorowe SVG' : 'Brak' },
      { name: 'GameSound (Audio)', ok: soundSt.supported, note: `${soundSt.enabled ? 'WŁ' : 'WYŁ'} · ${soundSt.volumePct}%` },
      { name: 'rangi.js',         ok: Boolean(rApi), note: rApi ? `${rApi.RANKS.length} rang SVG` : 'Brak' },
      { name: 'odznaki.js',       ok: Boolean(bApi), note: bApi ? `${bApi.BADGE_DEFS.length} odznak` : 'Brak' },
      { name: 'gry-lista.js',     ok: Array.isArray(window.GRY_LISTA), note: `${state.games.length} wpisów` },
      { name: 'motywy.js',        ok: themesOk, note: themesOk ? `${Object.keys(window.MECEPY_THEMES.THEMES).length} motywów` : 'Tryb bazowy' },
      { name: 'Załadowane gry',   ok: true, note: eng ? `${eng.listRegistered().length} w pamięci` : '0' }
    ];

    const grid = $('#diagModulesGrid');
    if (grid) {
      grid.innerHTML = modules.map((m) => `
        <div class="mg-diag-card" style="border-color:${m.ok ? 'rgba(52,211,153,0.35)' : 'rgba(248,113,113,0.45)'};">
          <strong>${esc(m.name)}</strong>
          <span style="color:${m.ok ? 'var(--mg-ok)' : 'var(--mg-danger)'};">${esc(m.note)}</span>
        </div>
      `).join('');
    }

    const tech = $('#diagTechInfo');
    if (tech) {
      const protocol = window.location ? window.location.protocol : 'unknown';
      const dpr = (window.devicePixelRatio || 1).toFixed(2);
      const loaded = eng && eng.listRegistered().length ? eng.listRegistered().join(', ') : 'brak (ładowane dynamicznie przy starcie gry)';
      tech.textContent = `Protokół: ${protocol} | DPR: ${dpr} | WebGL: ${webglOk ? 'TAK' : 'NIE'} | AudioContext: ${soundSt.contextState} | Aktywny motyw: ${document.documentElement.getAttribute('data-season') || 'bazowy'} | Moduły w pamięci: ${loaded}`;
    }

    const modal = $('#diagModal');
    if (modal) modal.classList.add('open');
    if (sfx()) sfx().playClick();
  }

  function exportBackup() {
    const eng = engine();
    if (!eng) return;
    eng.Storage.recordMetaEvent('jsonExport');
    const data = eng.Storage.exportData();
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`mecepy-gry-backup-${stamp}.json`, JSON.stringify(data, null, 2));
    if (sfx()) sfx().playSuccess();
    showToast('Pobrano kopię zapasową postępów (.json).', 'ok');
  }

  function importBackupFile(file) {
    const eng = engine();
    if (!file || !eng) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        eng.Storage.importData(parsed);
        const prefs = eng.Storage.getPrefs();
        state.reduceMotion = Boolean(prefs.reduceMotion);
        state.library.density = prefs.density === 'compact' ? 'compact' : 'standard';
        applyReduceMotion();
        updateGlobalCounters();
        renderResumeStrip();
        renderLibraryGrid();
        if (state.view === 'stats') renderStatsView();
        if (sfx()) sfx().playSuccess();
        showToast('Przywrócono rekordy, rangę, ulubione i zapisane partie z kopii zapasowej.', 'ok');
      } catch (err) {
        if (sfx()) sfx().playError();
        showToast(`Błąd importu kopii: ${err.message}`, 'error');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  function closeAllModals() {
    clearTimeout(rouletteTimer);
    $$('.mg-modal-backdrop.open').forEach((m) => m.classList.remove('open'));
  }

  function toggleStageFullscreen() {
    const target = $('#stageViewport') || document.documentElement;
    try {
      if (!document.fullscreenElement) {
        if (target.requestFullscreen) target.requestFullscreen().catch(() => {});
      } else if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch (e) {}
  }

  function checkInitialHash() {
    const raw = String(window.location.hash || '').replace(/^#/, '').trim();
    if (raw.startsWith('gra=')) {
      const id = decodeURIComponent(raw.slice(4)).trim().toLowerCase();
      if (state.gameMap.has(id)) {
        launchGame(id);
      }
    }
  }

  // =========================================================================
  // 9. PODPIĘCIE ZDARZEŃ I SKRÓTÓW KLAWISZOWYCH
  // =========================================================================
  function bindEvents() {
    window.addEventListener('mg:toast', (e) => {
      if (e.detail && e.detail.msg) showToast(e.detail.msg, e.detail.type || 'info');
    });
    window.addEventListener('mg:storage-changed', () => {
      updateGlobalCounters();
      if (state.view === 'library') renderResumeStrip();
      else if (state.view === 'stats') renderStatsView();
    });
    window.addEventListener('mg:badges-unlocked', (e) => {
      const list = (e.detail && Array.isArray(e.detail.badges)) ? e.detail.badges : [];
      if (!list.length) return;
      if (sfx()) sfx().playSuccess();
      const toShow = list.slice(0, 2);
      toShow.forEach((b, idx) => {
        setTimeout(() => showAchievementToast(b), idx * 450);
      });
      if (list.length > 2) {
        setTimeout(() => showToast(`Odblokowano jeszcze ${list.length - 2} kolejnych odznak!`, 'ok'), 950);
      }
      renderRailRankCard();
    });
    window.addEventListener('mg:rank-up', (e) => {
      if (e.detail && e.detail.toRank) {
        setTimeout(() => openRankUpModal(e.detail), 420);
      }
      renderRailRankCard();
    });
    window.addEventListener('hashchange', checkInitialHash);

    document.addEventListener('click', (e) => {
      const navBtn = e.target.closest('.mg-rail-btn[data-view], .mg-mobile-nav button[data-view]');
      if (navBtn) { switchView(navBtn.dataset.view); return; }

      if (e.target.closest('#railRankCard')) {
        switchView('stats');
        return;
      }

      if (e.target.closest('#btnOpenRankLadder')) {
        openRankLadderModal();
        return;
      }

      const bflt = e.target.closest('#statsBadgeFilters [data-bflt]');
      if (bflt) {
        state.statsUI.filter = bflt.dataset.bflt;
        if (sfx()) sfx().playTabSwitch();
        renderStatsView();
        return;
      }

      const bAct = e.target.closest('#bnavActionBtn');
      if (bAct) {
        if (bAct.dataset.bnavAction === 'pause' && engine()) {
          engine().Stage.isPaused() ? engine().Stage.resume() : engine().Stage.pause();
        } else {
          runGameRoulette();
        }
        return;
      }

      const favBtn = e.target.closest('[data-fav-game]');
      if (favBtn && engine()) {
        e.stopPropagation();
        const added = engine().Storage.toggleFavorite(favBtn.dataset.favGame);
        if (sfx()) sfx().playFav(added);
        favBtn.classList.toggle('is-fav', added);
        updateGlobalCounters();
        if (state.library.onlyFavs) renderLibraryGrid();
        return;
      }

      const rulesBtn = e.target.closest('[data-open-rules]');
      if (rulesBtn) {
        e.stopPropagation();
        openRulesModal(rulesBtn.dataset.openRules, true);
        return;
      }

      const resumeBtn = e.target.closest('[data-resume-game]');
      if (resumeBtn) {
        launchGame(resumeBtn.dataset.resumeGame, { resume: true });
        return;
      }

      const dropBtn = e.target.closest('[data-drop-session]');
      if (dropBtn && engine()) {
        engine().Storage.clearSession(dropBtn.dataset.dropSession);
        if (sfx()) sfx().playClick();
        renderResumeStrip();
        renderLibraryGrid();
        showToast('Usunięto zapis przerwanej partii.');
        return;
      }

      const launchCard = e.target.closest('[data-launch-game]');
      if (launchCard) {
        launchGame(launchCard.dataset.launchGame);
        return;
      }

      if (e.target.closest('#btnSoonSlot')) {
        if (sfx()) sfx().playClick();
        showToast('Kolejne gry solo są w przygotowaniu — wystarczy dodać plik gra-*.js i wpis w gry-lista.js.');
        return;
      }

      const rmFlt = e.target.closest('[data-rm-flt]');
      if (rmFlt) {
        const key = rmFlt.dataset.rmFlt;
        if (sfx()) sfx().playClick();
        if (key === 'ALL') {
          state.library.search = '';
          state.library.cat = 'all';
          state.library.diff = 'all';
          state.library.onlyFavs = false;
          if ($('#libSearch')) $('#libSearch').value = '';
          if ($('#libDiffFilter')) $('#libDiffFilter').value = 'all';
        } else if (key === 'search') {
          state.library.search = '';
          if ($('#libSearch')) $('#libSearch').value = '';
        } else if (key === 'cat') {
          state.library.cat = 'all';
        } else if (key === 'diff') {
          state.library.diff = 'all';
          if ($('#libDiffFilter')) $('#libDiffFilter').value = 'all';
        } else if (key === 'favs') {
          state.library.onlyFavs = false;
        }
        updateGlobalCounters();
        renderLibraryGrid();
      }
    });

    if ($('#statsBadgeScope')) {
      $('#statsBadgeScope').addEventListener('change', (e) => {
        state.statsUI.scope = e.target.value;
        if (sfx()) sfx().playClick();
        renderStatsView();
      });
    }

    if ($('#btnSoundToggle')) {
      $('#btnSoundToggle').addEventListener('click', () => {
        const sound = sfx();
        if (!sound) return;
        const next = !sound.isEnabled();
        sound.setEnabled(next);
        syncSoundUI();
        showToast(next ? 'Dźwięki gier włączone.' : 'Dźwięki gier wyciszone.');
      });
    }

    if ($('#btnThemeSync')) {
      $('#btnThemeSync').addEventListener('click', () => {
        state.themeSync = !state.themeSync;
        if (sfx()) sfx().playToggle(state.themeSync);
        applyThemeSync(true);
        showToast(state.themeSync ? 'Włączono motyw ze strony głównej.' : 'Wyłączono motyw — aktywny styl Obsidian Arcade.');
      });
    }

    if ($('#btnHudFavs')) {
      $('#btnHudFavs').addEventListener('click', () => {
        state.library.onlyFavs = !state.library.onlyFavs;
        if (sfx()) sfx().playToggle(state.library.onlyFavs);
        if (state.view !== 'library') switchView('library', true);
        updateGlobalCounters();
        renderLibraryGrid();
      });
    }

    if ($('#btnToggleSettings')) {
      $('#btnToggleSettings').addEventListener('click', () => {
        const panel = $('#railSettingsPanel');
        const btn = $('#btnToggleSettings');
        if (!panel) return;
        const open = !panel.classList.contains('open');
        panel.classList.toggle('open', open);
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (sfx()) sfx().playClick();
      });
    }

    if ($('#sidebarThemeChip')) {
      $('#sidebarThemeChip').addEventListener('click', () => {
        if (state.themeUnlocked) return;
        state.secretClickCount += 1;
        clearTimeout(state.secretClickTimer);
        state.secretClickTimer = setTimeout(() => { state.secretClickCount = 0; }, 1600);
        if (state.secretClickCount >= SECRET_CLICKS_NEEDED) {
          state.secretClickCount = 0;
          unlockSecretThemePicker(false);
        }
      });
    }

    if ($('#popThemeSearch')) {
      $('#popThemeSearch').addEventListener('input', (e) => renderSecretThemeList(e.target.value));
    }
    if ($('#popThemeList')) {
      $('#popThemeList').addEventListener('click', (e) => {
        const b = e.target.closest('[data-pick-theme]');
        if (b) selectSecretTheme('pick', b.dataset.pickTheme);
      });
    }
    if ($('#btnPopThemeAuto')) $('#btnPopThemeAuto').addEventListener('click', () => selectSecretTheme('auto'));
    if ($('#btnPopThemeRandom')) $('#btnPopThemeRandom').addEventListener('click', () => selectSecretTheme('random'));

    if ($('#prefSoundVol')) {
      $('#prefSoundVol').addEventListener('input', (e) => {
        const pct = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
        if ($('#prefSoundVolVal')) $('#prefSoundVolVal').textContent = `${pct}%`;
        if (sfx()) {
          sfx().setVolume(pct / 100);
          sfx().playSliderTick(pct / 100);
        }
      });
    }

    if ($('#prefReduceMotion')) {
      $('#prefReduceMotion').addEventListener('change', (e) => {
        state.reduceMotion = e.target.checked;
        applyReduceMotion();
        if (engine()) engine().Storage.setPrefs({ reduceMotion: state.reduceMotion });
        if (sfx()) sfx().playToggle(state.reduceMotion);
      });
    }

    if ($('#btnExportBackup')) $('#btnExportBackup').addEventListener('click', exportBackup);
    if ($('#btnStatsExport')) $('#btnStatsExport').addEventListener('click', exportBackup);
    if ($('#btnImportBackup') && $('#backupFileInput')) {
      $('#btnImportBackup').addEventListener('click', () => $('#backupFileInput').click());
      $('#backupFileInput').addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) importBackupFile(f);
        e.target.value = '';
      });
    }
    if ($('#btnOpenDiagnostics')) $('#btnOpenDiagnostics').addEventListener('click', openDiagnosticsModal);
    if ($('#btnResetAllStats')) {
      $('#btnResetAllStats').addEventListener('click', () => {
        if (!engine()) return;
        const ok = window.confirm('Czy na pewno chcesz wyczyścić wszystkie rekordy, statystyki, rangę i zapisane partie?');
        if (!ok) return;
        engine().Storage.resetStatsAndSessions();
        if (sfx()) sfx().playWarn();
        updateGlobalCounters();
        renderResumeStrip();
        renderLibraryGrid();
        if (state.view === 'stats') renderStatsView();
        showToast('Wyczyszczono rekordy i zapisane partie.');
      });
    }

    if ($('#btnRandomGame')) $('#btnRandomGame').addEventListener('click', runGameRoulette);
    if ($('#libSearch')) {
      $('#libSearch').addEventListener('input', (e) => {
        state.library.search = e.target.value;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(renderLibraryGrid, 120);
      });
    }
    if ($('#libDiffFilter')) {
      $('#libDiffFilter').addEventListener('change', (e) => {
        state.library.diff = e.target.value;
        if (sfx()) sfx().playClick();
        renderLibraryGrid();
      });
    }
    if ($('#libSort')) {
      $('#libSort').addEventListener('change', (e) => {
        state.library.sort = e.target.value;
        if (sfx()) sfx().playClick();
        renderLibraryGrid();
      });
    }
    if ($('#libDensitySeg')) {
      $('#libDensitySeg').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-density]');
        if (!b) return;
        state.library.density = b.dataset.density;
        if (engine()) engine().Storage.setPrefs({ density: state.library.density });
        if (sfx()) sfx().playClick();
        renderLibraryGrid();
      });
    }
    if ($('#libCatRibbon')) {
      $('#libCatRibbon').addEventListener('click', (e) => {
        const b = e.target.closest('.mg-tab[data-cat]');
        if (!b) return;
        state.library.cat = b.dataset.cat;
        if (sfx()) sfx().playTabSwitch();
        renderLibraryGrid();
      });
    }

    if ($('#btnStageBack')) $('#btnStageBack').addEventListener('click', exitStageToLibrary);
    if ($('#btnOverlayExit')) $('#btnOverlayExit').addEventListener('click', exitStageToLibrary);
    if ($('#btnEndBack')) $('#btnEndBack').addEventListener('click', exitStageToLibrary);
    if ($('#btnStagePause')) {
      $('#btnStagePause').addEventListener('click', () => {
        if (!engine()) return;
        engine().Stage.isPaused() ? engine().Stage.resume() : engine().Stage.pause();
      });
    }
    if ($('#btnOverlayResume')) $('#btnOverlayResume').addEventListener('click', () => { if (engine()) engine().Stage.resume(); });
    if ($('#btnStageRestart')) $('#btnStageRestart').addEventListener('click', () => { if (engine()) engine().Stage.restart(); });
    if ($('#btnOverlayRestart')) $('#btnOverlayRestart').addEventListener('click', () => { if (engine()) engine().Stage.restart(); });
    if ($('#btnEndPlayAgain')) $('#btnEndPlayAgain').addEventListener('click', () => { if (engine()) engine().Stage.restart(); });
    if ($('#btnStageUndo')) $('#btnStageUndo').addEventListener('click', () => { if (engine()) engine().Stage.undo(); });
    if ($('#btnStageHint')) $('#btnStageHint').addEventListener('click', () => { if (engine()) engine().Stage.hint(); });
    if ($('#btnStageFullscreen')) $('#btnStageFullscreen').addEventListener('click', toggleStageFullscreen);
    if ($('#btnStageRules')) {
      $('#btnStageRules').addEventListener('click', () => {
        const meta = engine() ? engine().Stage.getActiveMeta() : null;
        if (meta) openRulesModal(meta.id, false);
      });
    }

    if ($('#btnCloseRulesModal')) $('#btnCloseRulesModal').addEventListener('click', closeAllModals);
    if ($('#btnCloseDiagModal')) $('#btnCloseDiagModal').addEventListener('click', closeAllModals);
    if ($('#btnCloseRankLadder')) $('#btnCloseRankLadder').addEventListener('click', closeAllModals);
    if ($('#btnCloseRankUp')) $('#btnCloseRankUp').addEventListener('click', closeAllModals);
    if ($('#btnRulesPlay')) {
      $('#btnRulesPlay').addEventListener('click', () => {
        if (state.rulesTargetId) launchGame(state.rulesTargetId);
      });
    }
    $$('.mg-modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => { if (e.target === bd) closeAllModals(); });
    });

    if ($('#diagAudioTests')) {
      $('#diagAudioTests').addEventListener('click', (e) => {
        const b = e.target.closest('[data-sfx-test]');
        if (b && sfx()) sfx().playTest(b.dataset.sfxTest);
      });
    }

    // Skróty klawiszowe i ukryte hasło "motyw"
    document.addEventListener('keydown', (e) => {
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);

      if (e.key === 'Escape') {
        if ($('.mg-modal-backdrop.open')) {
          closeAllModals();
          return;
        }
        // Pozwól grze zamknąć własne okno (np. Dowód 18+, Lupa, Hurtownia) bez pauzy konsoli
        if (state.view === 'stage' && hasActiveGameOverlay()) {
          return;
        }
        if (state.view === 'stage' && engine() && engine().Stage.isActive() && !engine().Stage.isEnded()) {
          engine().Stage.isPaused() ? engine().Stage.resume() : engine().Stage.pause();
          return;
        }
        const panel = $('#railSettingsPanel');
        if (panel && panel.classList.contains('open')) {
          panel.classList.remove('open');
          if ($('#btnToggleSettings')) $('#btnToggleSettings').setAttribute('aria-expanded', 'false');
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        closeAllModals();
        switchView('library', true);
        if ($('#libSearch')) { $('#libSearch').focus(); $('#libSearch').select(); }
        return;
      }

      if (state.view === 'stage' && engine() && engine().Stage.isActive()) {
        if (hasActiveGameOverlay()) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !isTyping) {
          e.preventDefault();
          engine().Stage.undo();
          return;
        }
        if (!isTyping && !e.ctrlKey && !e.metaKey && !e.altKey) {
          if (e.key.toLowerCase() === 'p') {
            e.preventDefault();
            engine().Stage.isPaused() ? engine().Stage.resume() : engine().Stage.pause();
            return;
          }
          if (e.key.toLowerCase() === 'h') {
            e.preventDefault();
            engine().Stage.hint();
            return;
          }
        }
      }

      if (isTyping || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key && e.key.length === 1 && /[a-z]/i.test(e.key)) {
        state.typedBuffer = (state.typedBuffer + e.key.toLowerCase()).slice(-10);
        if (state.typedBuffer.endsWith('motyw')) {
          state.typedBuffer = '';
          unlockSecretThemePicker(true);
          return;
        }
      }

      if (e.key === '/' && state.view === 'library') {
        e.preventDefault();
        if ($('#libSearch')) { $('#libSearch').focus(); $('#libSearch').select(); }
        return;
      }

      if (e.key.toLowerCase() === 'r' && state.view === 'library' && !$('.mg-modal-backdrop.open')) {
        e.preventDefault();
        runGameRoulette();
      }
    });
  }

  // =========================================================================
  // 10. INICJALIZACJA KONSOLI
  // =========================================================================
  function init() {
    document.body.classList.remove('mg-boot');

    if ($('#railLogoArt') && art()) {
      $('#railLogoArt').innerHTML = art().renderLogo();
    }

    state.themeSync = localStorage.getItem(THEME_DISABLED_KEY) !== '1';

    if (engine()) {
      const prefs = engine().Storage.getPrefs();
      state.reduceMotion = Boolean(prefs.reduceMotion);
      state.library.density = prefs.density === 'compact' ? 'compact' : 'standard';
    }

    buildGamesIndex();

    if (engine() && typeof engine().Storage.syncProgress === 'function') {
      engine().Storage.syncProgress({ notify: false });
    }

    applyReduceMotion();
    syncSoundUI();
    syncHiddenThemeUI();
    applyThemeSync(false);
    bindEvents();
    updateGlobalCounters();
    renderResumeStrip();
    renderLibraryGrid();

    window.addEventListener('load', () => {
      setTimeout(() => applyThemeSync(false, true), 70);
    }, { once: true });

    checkInitialHash();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  window.MecepyGry = Object.freeze({
    getState: () => state,
    switchView,
    launchGame,
    exitStage: exitStageToLibrary,
    openRulesModal,
    openRankLadderModal,
    openDiagnosticsModal,
    refreshLibrary: () => {
      buildGamesIndex();
      updateGlobalCounters();
      renderResumeStrip();
      renderLibraryGrid();
    }
  });
})();
