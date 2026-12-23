/* ==========================================================================
   # MODUŁ: gra-kolonia-zapis.js
   # ETAP: Etap 5 — Zapis, DLC i spięcie rdzenia (Waga 5 / Uzupełniająca)
   # ZAKRES: Kompletny system eksportu i importu stanu gry do przenośnego
             pliku .json (niezależnego od localStorage), walidacja struktury,
             migracja starszych wersji schematu, suma kontrolna FNV-1a,
             odtwarzanie pełnego stanu świata (seed, delta terenu, mgła RLE,
             zlecenia kopania, konstrukcje i ich HP), ekonomii, jednostek,
             kontraktów najemników, obrony (fala, limity przesunięć, rejestr
             „Napraw wszystko”, Tron Króla), pamięci Adaptacyjnego AI, stanów
             dokowania fizyki chwytu, stanu PRNG oraz kamery/UI. Zawiera też
             szybki autozapis w localStorage / Storage konsoli i podgląd
             metadanych przed wczytaniem.
   # ZALEŻNOŚCI: window.KoloniaSwiat, window.KoloniaEkonomia,
                 window.KoloniaObrona, window.KoloniaJednostki,
                 window.KoloniaAI, window.KoloniaFizykaChwyt;
                 opcjonalnie window.KoloniaMenu i window.GameEngine.
   # SEKCJE:
     - [01] Stałe formatu zapisu, sygnatura pliku, klucze autozapisu i limity
     - [02] Funkcje pomocnicze, suma kontrolna FNV-1a i sanitacja nazw plików
     - [03] Budowanie pełnego pakietu zapisu (createSavePayload)
     - [04] Walidacja, migracja schematu i podgląd metadanych zapisu
     - [05] Pełne odtwarzanie i uzgadnianie sesji gry (restoreFromPayload)
     - [06] Eksport do pliku .json (pobieranie) oraz import z pliku / tekstu
     - [07] Lokalny autozapis / szybki slot (localStorage / Storage konsoli)
     - [08] Raport diagnostyczny i skrót informacji o zapisie pod UI
     - [09] Publiczne API modułu window.KoloniaZapis
   ========================================================================== */
(function () {
  'use strict';

  const NAMESPACE = 'KoloniaZapis';
  const FORMAT_SIGNATURE = 'MECEPY_KOLONIA_KROLA_SAVE';
  const SAVE_SCHEMA_VERSION = 1;
  const MIN_SUPPORTED_VERSION = 1;
  const AUTOSAVE_STORAGE_KEY = 'mecepy_kolonia_autosave_v1';
  const MAX_SAVE_BYTES = 6 * 1024 * 1024; // 6 MB limit bezpieczeństwa przy imporcie

  // -------------------------------------------------------------------------
  // [01] STAŁE FORMATU ZAPISU, SYGNATURA PLIKU, KLUCZE AUTOZAPISU I LIMITY
  // -------------------------------------------------------------------------
  const ERROR_CODES = Object.freeze({
    INVALID_JSON:       'INVALID_JSON',
    EMPTY_PAYLOAD:      'EMPTY_PAYLOAD',
    WRONG_SIGNATURE:    'WRONG_SIGNATURE',
    UNSUPPORTED_VER:    'UNSUPPORTED_VERSION',
    FILE_TOO_LARGE:     'FILE_TOO_LARGE',
    MISSING_SECTION:    'MISSING_SECTION',
    MISSING_MODULE:     'MISSING_MODULE',
    CHECKSUM_MISMATCH:  'CHECKSUM_MISMATCH',
    RESTORE_FAILED:     'RESTORE_FAILED',
    STORAGE_FAILED:     'STORAGE_FAILED'
  });

  const DEFAULT_CAMERA = Object.freeze({
    x: 240,
    y: 420,
    zoom: 1.0
  });

  const DEFAULT_UI_STATE = Object.freeze({
    mode: 'build', // 'build' | 'interact' | 'combat'
    buildFilter: 'defense',
    roleSubfilter: 'all_roles',
    selectedBlockId: 'wall_wood',
    selectedUnitUid: null,
    selectedStructureUid: null,
    tool: 'place' // 'place' | 'dig' | 'grab' | 'salvage'
  });

  // -------------------------------------------------------------------------
  // [02] FUNKCJE POMOCNICZE, SUMA KONTROLNA FNV-1A I SANITACJA NAZW PLIKÓW
  // -------------------------------------------------------------------------
  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function safeClone(obj) {
    try {
      return JSON.parse(JSON.stringify(obj));
    } catch (_err) {
      return null;
    }
  }

  /**
   * Deterministyczna suma kontrolna FNV-1a (32-bit hex) dla wykrywania
   * uszkodzonych lub obciętych plików zapisu .json.
   */
  function computeChecksum(dataObj) {
    let serialized = '';
    try {
      serialized = JSON.stringify(dataObj);
    } catch (_err) {
      return '00000000';
    }
    let hash = 0x811c9dc5;
    for (let i = 0; i < serialized.length; i++) {
      hash ^= serialized.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
  }

  function sanitizeFilenamePart(raw) {
    return String(raw || 'kolonia')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 28) || 'kolonia';
  }

  function buildSuggestedFilename(payload) {
    const meta = payload && payload.meta ? payload.meta : {};
    const seedPart = sanitizeFilenamePart(meta.seed || 'swiat');
    const waveNum = Math.max(1, Number(meta.waveNumber) || 1);
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const datePart = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
    return `kolonia-krola_fala-${waveNum}_${seedPart}_${datePart}.json`;
  }

  function captureRngState(session) {
    const out = {
      localPrng: null,
      engineRng: null
    };
    if (session && session.rng && typeof session.rng.getState === 'function') {
      try { out.localPrng = session.rng.getState(); } catch (_err) {}
    }
    if (window.GameEngine && window.GameEngine.RNG && typeof window.GameEngine.RNG.getState === 'function') {
      try { out.engineRng = window.GameEngine.RNG.getState(); } catch (_err) {}
    }
    return out;
  }

  function applyRngState(session, rngSnap) {
    if (!rngSnap || typeof rngSnap !== 'object') return;
    if (rngSnap.localPrng != null && session && session.rng && typeof session.rng.setState === 'function') {
      try { session.rng.setState(rngSnap.localPrng); } catch (_err) {}
    }
    if (rngSnap.engineRng != null && window.GameEngine && window.GameEngine.RNG && typeof window.GameEngine.RNG.setState === 'function') {
      try { window.GameEngine.RNG.setState(rngSnap.engineRng); } catch (_err) {}
    }
  }

  // -------------------------------------------------------------------------
  // [03] BUDOWANIE PEŁNEGO PAKIETU ZAPISU (createSavePayload)
  // -------------------------------------------------------------------------
  /**
   * Pakuje cały bieżący stan rozgrywki w jednolity, samowystarczalny obiekt
   * gotowy do zapisu w pliku .json, localStorage lub jako migawka tutorialu.
   */
  function createSavePayload(session, options = {}) {
    if (!session || typeof session !== 'object') {
      throw new Error(`[${NAMESPACE}] Brak obiektu sesji gry do serializacji.`);
    }

    const sw = window.KoloniaSwiat;
    const eco = window.KoloniaEkonomia;
    const obr = window.KoloniaObrona;
    const uMod = window.KoloniaJednostki;
    const aiMod = window.KoloniaAI;
    const physMod = window.KoloniaFizykaChwyt;
    const menuMod = window.KoloniaMenu;

    const worldData = (sw && session.world)
      ? sw.serializeWorld(session.world)
      : null;

    const economyData = (eco && session.economy)
      ? eco.serializeEconomy(session.economy)
      : null;

    const defenseData = (obr && session.defense)
      ? obr.serializeDefense(session.defense)
      : null;

    const unitsData = (uMod && Array.isArray(session.units))
      ? session.units
          .filter((u) => u && u.state !== 'dead')
          .map((u) => uMod.serializeInstance(u))
      : [];

    const aiData = (aiMod && session.ai)
      ? aiMod.serializeAiState(session.ai)
      : null;

    const physicsData = (physMod && session.physics)
      ? physMod.serializePhysicsState(session.physics)
      : { v: 1, enabled: true, looseBlocks: [] };

    const cameraData = {
      x: clampNum(session.camera && session.camera.x, -2000, 30000, DEFAULT_CAMERA.x),
      y: clampNum(session.camera && session.camera.y, -2000, 20000, DEFAULT_CAMERA.y),
      zoom: clampNum(session.camera && session.camera.zoom, 0.45, 2.2, DEFAULT_CAMERA.zoom)
    };

    const uiData = {
      mode: String((session.uiState && session.uiState.mode) || session.uiMode || DEFAULT_UI_STATE.mode),
      buildFilter: String((session.uiState && session.uiState.buildFilter) || DEFAULT_UI_STATE.buildFilter),
      roleSubfilter: String((session.uiState && session.uiState.roleSubfilter) || DEFAULT_UI_STATE.roleSubfilter),
      selectedBlockId: String((session.uiState && session.uiState.selectedBlockId) || DEFAULT_UI_STATE.selectedBlockId),
      selectedUnitUid: (session.uiState && session.uiState.selectedUnitUid) || null,
      selectedStructureUid: (session.uiState && session.uiState.selectedStructureUid) || null,
      tool: String((session.uiState && session.uiState.tool) || DEFAULT_UI_STATE.tool)
    };

    const settingsData = session.settings
      ? (menuMod && typeof menuMod.normalizeSettings === 'function'
          ? menuMod.normalizeSettings(session.settings)
          : safeClone(session.settings))
      : null;

    const rngData = captureRngState(session);

    const activeMercs = unitsData.filter((u) => u.contractRemainingSec !== null && u.contractRemainingSec > 0).length;

    const meta = {
      saveLabel: String(options.saveLabel || 'Zapis Kolonii Króla'),
      savedAt: new Date().toISOString(),
      isTutorialSandbox: Boolean(session.isTutorialSandbox),
      seed: (worldData && worldData.config && worldData.config.seed) || 'NIEZNANY',
      presetId: (worldData && worldData.config && worldData.config.presetId) || 'classic_hills',
      difficulty: (worldData && worldData.config && worldData.config.difficulty) || 'normal',
      waterEnabled: worldData && worldData.config ? worldData.config.waterEnabled !== false : true,
      waveNumber: (defenseData && defenseData.waveNumber) || 1,
      wavePhase: (defenseData && defenseData.phase) || 'prep',
      throneHp: (defenseData && defenseData.throne && defenseData.throne.hp) || 1500,
      throneMaxHp: (defenseData && defenseData.throne && defenseData.throne.maxHp) || 1500,
      population: unitsData.length,
      mercenaries: activeMercs,
      crowns: Math.floor((economyData && economyData.stock && economyData.stock.crowns) || 0),
      playTimeSec: Math.floor((economyData && economyData.progress && economyData.progress.playTimeSec) || 0),
      wavesCleared: (economyData && economyData.progress && economyData.progress.wavesCleared) || 0,
      aiLearningPct: Math.round(((aiData && aiData.memory && aiData.memory.learningStrength) || 0) * 100),
      structuresCount: (worldData && Array.isArray(worldData.structures)) ? worldData.structures.length : 0,
      looseBlocksCount: (physicsData && Array.isArray(physicsData.looseBlocks)) ? physicsData.looseBlocks.length : 0,
      destroyedPendingRepair: (defenseData && Array.isArray(defenseData.destroyedRegistry)) ? defenseData.destroyedRegistry.length : 0
    };

    const dataBlock = {
      world: worldData,
      economy: economyData,
      defense: defenseData,
      units: unitsData,
      ai: aiData,
      physics: physicsData,
      rng: rngData,
      camera: cameraData,
      ui: uiData,
      settings: settingsData,
      sessionStats: safeClone(session.sessionStats || {
        sessionStartedAt: Date.now(),
        totalScore: 0,
        xpAwardedSoFar: 0
      })
    };

    const checksum = computeChecksum(dataBlock);

    return {
      signature: FORMAT_SIGNATURE,
      schemaVersion: SAVE_SCHEMA_VERSION,
      checksum,
      meta,
      data: dataBlock
    };
  }

  // -------------------------------------------------------------------------
  // [04] WALIDACJA, MIGRACJA SCHEMATU I PODGLĄD METADANYCH ZAPISU
  // -------------------------------------------------------------------------
  function migratePayloadIfNeeded(raw) {
    if (!raw || typeof raw !== 'object') return raw;
    const copy = safeClone(raw);
    if (!copy) return raw;

    // Przygotowane miejsce pod przyszłe migracje schematu (v1 -> v2 itd.)
    const ver = Number(copy.schemaVersion) || 1;
    if (ver === 1) {
      if (copy.data && !copy.data.physics) {
        copy.data.physics = { v: 1, enabled: true, looseBlocks: [] };
      }
      if (copy.data && !copy.data.camera) {
        copy.data.camera = Object.assign({}, DEFAULT_CAMERA);
      }
      if (copy.data && !copy.data.ui) {
        copy.data.ui = Object.assign({}, DEFAULT_UI_STATE);
      }
      if (copy.data && !Array.isArray(copy.data.units)) {
        copy.data.units = [];
      }
    }

    return copy;
  }

  function validateSavePayload(rawInput, options = {}) {
    let parsed = rawInput;
    if (typeof rawInput === 'string') {
      if (rawInput.length > MAX_SAVE_BYTES) {
        return { ok: false, code: ERROR_CODES.FILE_TOO_LARGE, reason: 'Plik zapisu przekracza maksymalny dozwolony rozmiar (6 MB).' };
      }
      try {
        parsed = JSON.parse(rawInput);
      } catch (_err) {
        return { ok: false, code: ERROR_CODES.INVALID_JSON, reason: 'Plik nie zawiera poprawnego formatu JSON.' };
      }
    }

    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, code: ERROR_CODES.EMPTY_PAYLOAD, reason: 'Pusty lub nieprawidłowy obiekt zapisu.' };
    }

    if (parsed.signature !== FORMAT_SIGNATURE) {
      return {
        ok: false,
        code: ERROR_CODES.WRONG_SIGNATURE,
        reason: 'To nie jest plik zapisu gry Średniowieczna Kolonia Króla.'
      };
    }

    const ver = Number(parsed.schemaVersion);
    if (!Number.isFinite(ver) || ver < MIN_SUPPORTED_VERSION || ver > SAVE_SCHEMA_VERSION) {
      return {
        ok: false,
        code: ERROR_CODES.UNSUPPORTED_VER,
        reason: `Nieobsługiwana wersja zapisu (${parsed.schemaVersion}). Wymagana wersja ${MIN_SUPPORTED_VERSION}-${SAVE_SCHEMA_VERSION}.`
      };
    }

    if (!parsed.data || typeof parsed.data !== 'object') {
      return { ok: false, code: ERROR_CODES.MISSING_SECTION, reason: 'Brak głównej sekcji danych ("data") w zapisie.' };
    }

    const requiredSections = ['world', 'economy', 'defense'];
    for (let i = 0; i < requiredSections.length; i++) {
      const key = requiredSections[i];
      if (!parsed.data[key] || typeof parsed.data[key] !== 'object') {
        return {
          ok: false,
          code: ERROR_CODES.MISSING_SECTION,
          reason: `Plik zapisu jest niekompletny — brak sekcji "${key}".`
        };
      }
    }

    if (!parsed.data.world.config || typeof parsed.data.world.config !== 'object') {
      return {
        ok: false,
        code: ERROR_CODES.MISSING_SECTION,
        reason: 'Brak konfiguracji generatora świata w pliku zapisu.'
      };
    }

    const warnings = [];
    const expectedChecksum = computeChecksum(parsed.data);
    const checksumValid = Boolean(parsed.checksum && parsed.checksum === expectedChecksum);

    if (!checksumValid) {
      if (options.strictChecksum) {
        return {
          ok: false,
          code: ERROR_CODES.CHECKSUM_MISMATCH,
          reason: 'Suma kontrolna pliku zapisu nie zgadza się — plik mógł zostać uszkodzony lub ręcznie zmodyfikowany.'
        };
      }
      warnings.push('Suma kontrolna zapisu różni się od oryginału (plik był modyfikowany ręcznie lub zapisany inną wersją).');
    }

    if (!parsed.data.ai) {
      warnings.push('Brak sekcji pamięci Adaptacyjnego AI — pamięć wrogów zostanie zainicjalizowana od zera.');
    }

    return {
      ok: true,
      payload: migratePayloadIfNeeded(parsed),
      checksumValid,
      warnings
    };
  }

  function inspectSaveSummary(rawInput) {
    const check = validateSavePayload(rawInput);
    if (!check.ok) return { ok: false, code: check.code, reason: check.reason };

    const p = check.payload;
    const m = p.meta || {};
    const d = p.data || {};
    const wCfg = (d.world && d.world.config) || {};

    return {
      ok: true,
      checksumValid: check.checksumValid,
      warnings: check.warnings,
      summary: {
        saveLabel: m.saveLabel || 'Zapis Kolonii Króla',
        savedAt: m.savedAt || null,
        seed: m.seed || wCfg.seed || 'NIEZNANY',
        presetId: m.presetId || wCfg.presetId || 'classic_hills',
        difficulty: m.difficulty || wCfg.difficulty || 'normal',
        waterEnabled: wCfg.waterEnabled !== false,
        waveNumber: m.waveNumber || (d.defense && d.defense.waveNumber) || 1,
        wavePhase: m.wavePhase || (d.defense && d.defense.phase) || 'prep',
        population: m.population != null ? m.population : (Array.isArray(d.units) ? d.units.length : 0),
        mercenaries: m.mercenaries || 0,
        crowns: m.crowns != null ? m.crowns : Math.floor((d.economy && d.economy.stock && d.economy.stock.crowns) || 0),
        playTimeSec: m.playTimeSec || 0,
        wavesCleared: m.wavesCleared || 0,
        aiLearningPct: m.aiLearningPct || 0,
        structuresCount: m.structuresCount || 0,
        destroyedPendingRepair: m.destroyedPendingRepair || 0
      }
    };
  }

  // -------------------------------------------------------------------------
  // [05] PEŁNE ODTWARZANIE I UZGADNIANIE SESJI GRY (restoreFromPayload)
  // -------------------------------------------------------------------------
  /**
   * Odtwarza kompletny stan gry z obiektu lub tekstu JSON, przywraca pamięć
   * Adaptacyjnego AI, kontrakty najemników, luźne bloki w trakcie dokowania,
   * stan PRNG oraz uzgadnia wszystkie powiązania (łóżka, magazyny, mgłę, FlowField).
   */
  function restoreFromPayload(rawInput, options = {}) {
    const check = validateSavePayload(rawInput, options);
    if (!check.ok) {
      return { ok: false, code: check.code, reason: check.reason };
    }

    const sw = window.KoloniaSwiat;
    const ecoMod = window.KoloniaEkonomia;
    const obrMod = window.KoloniaObrona;
    const uMod = window.KoloniaJednostki;
    const aiMod = window.KoloniaAI;
    const physMod = window.KoloniaFizykaChwyt;
    const menuMod = window.KoloniaMenu;

    if (!sw || !ecoMod || !obrMod || !uMod) {
      return {
        ok: false,
        code: ERROR_CODES.MISSING_MODULE,
        reason: 'Nie wszystkie podstawowe moduły gry zostały załadowane — nie można odtworzyć zapisu.'
      };
    }

    const payload = check.payload;
    const d = payload.data;

    try {
      // 1. Świat: seed, delty terenu, mgła odkrycia RLE, zlecenia kopania, struktury i ich HP
      const world = sw.deserializeWorld(d.world);

      // 2. Ekonomia: surowce, waluta, kolejki budowy/szkolenia, odblokowania, klucze DLC
      const economy = ecoMod.deserializeEconomy(d.economy);

      // 3. Obrona: faza, numer fali, zegar, losowy limit przesunięć, Tron Króla, zniszczenia do „Napraw wszystko”, wrogowie
      const defense = obrMod.deserializeDefense(d.defense);

      // 4. Jednostki kolonii i najemnicy z aktywnymi kontraktami
      const waterEnabled = world.config ? world.config.waterEnabled !== false : true;
      const isWaveActive = defense.phase === obrMod.WAVE_PHASES.ACTIVE;
      const units = Array.isArray(d.units)
        ? d.units
            .map((uRaw) => uMod.deserializeInstance(uRaw, { waterEnabled, isWaveActive }))
            .filter(Boolean)
        : [];

      // 5. Pamięć Adaptacyjnego AI i aktywne drabiny/kładki wroga
      const ai = aiMod
        ? (d.ai ? aiMod.deserializeAiState(d.ai) : aiMod.createAiState())
        : null;

      // 6. Fizyka chwytu i luźne bloki w trakcie dokowania do siatki
      const physics = physMod
        ? (d.physics ? physMod.deserializePhysicsState(d.physics) : physMod.createPhysicsState())
        : null;

      // 7. Deterministyczny PRNG sesji
      const rng = sw.createPrng(world.config.seedInt);

      // 8. Kamera, tryb interfejsu i ustawienia
      const camera = {
        x: clampNum(d.camera && d.camera.x, -2000, 30000, DEFAULT_CAMERA.x),
        y: clampNum(d.camera && d.camera.y, -2000, 20000, DEFAULT_CAMERA.y),
        zoom: clampNum(d.camera && d.camera.zoom, 0.45, 2.2, DEFAULT_CAMERA.zoom)
      };

      const uiState = Object.assign({}, DEFAULT_UI_STATE, d.ui && typeof d.ui === 'object' ? d.ui : {});
      const settings = d.settings && menuMod && typeof menuMod.normalizeSettings === 'function'
        ? menuMod.normalizeSettings(d.settings)
        : (menuMod && typeof menuMod.loadSettings === 'function' ? menuMod.loadSettings() : null);

      const session = {
        isTutorialSandbox: Boolean(payload.meta && payload.meta.isTutorialSandbox),
        world,
        economy,
        defense,
        units,
        ai,
        physics,
        rng,
        camera,
        uiMode: uiState.mode,
        uiState,
        settings,
        sessionStats: safeClone(d.sessionStats) || {
          sessionStartedAt: Date.now(),
          totalScore: 0,
          xpAwardedSoFar: 0
        }
      };

      // Przywrócenie stanu PRNG
      applyRngState(session, d.rng);

      // Uzgodnienie powiązań pochodnych po wczytaniu (magazyny, łóżka, widoczność, FlowField)
      ecoMod.computeStorageCapacities(economy, world);
      ecoMod.reconcileHousingAndAssignments(economy, world, units);
      ecoMod.evaluateProgressionUnlocks(economy);

      if (typeof sw.refreshVisibility === 'function') {
        sw.refreshVisibility(world, units);
      }
      if (aiMod && ai && typeof aiMod.buildKingFlowField === 'function') {
        aiMod.buildKingFlowField(world, ai);
      }
      if (physics) {
        physics.lockedByWave = isWaveActive;
      }

      return {
        ok: true,
        session,
        meta: payload.meta,
        checksumValid: check.checksumValid,
        warnings: check.warnings
      };
    } catch (err) {
      return {
        ok: false,
        code: ERROR_CODES.RESTORE_FAILED,
        reason: `Błąd podczas odtwarzania stanu kolonii: ${err && err.message ? err.message : 'nieznany błąd'}.`
      };
    }
  }

  // -------------------------------------------------------------------------
  // [06] EKSPORT DO PLIKU .JSON (POBIERANIE) ORAZ IMPORT Z PLIKU / TEKSTU
  // -------------------------------------------------------------------------
  function serializeToJsonText(session, options = {}) {
    const payload = createSavePayload(session, options);
    const pretty = options.pretty !== false;
    const text = pretty ? JSON.stringify(payload, null, 2) : JSON.stringify(payload);
    return { payload, text, bytes: text.length };
  }

  /**
   * Generuje plik .json z pełnym stanem gry i uruchamia jego pobranie w przeglądarce.
   */
  function exportToFile(session, options = {}) {
    try {
      const { payload, text, bytes } = serializeToJsonText(session, options);
      const filename = options.filename ? String(options.filename) : buildSuggestedFilename(payload);

      const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename.endsWith('.json') ? filename : `${filename}.json`;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();

      window.setTimeout(() => {
        if (a.parentNode) a.parentNode.removeChild(a);
        URL.revokeObjectURL(url);
      }, 1500);

      return {
        ok: true,
        filename: a.download,
        bytes,
        checksum: payload.checksum,
        meta: payload.meta
      };
    } catch (err) {
      return {
        ok: false,
        code: ERROR_CODES.RESTORE_FAILED,
        reason: `Nie udało się wyeksportować zapisu do pliku: ${err && err.message ? err.message : 'błąd zapisu'}.`
      };
    }
  }

  function importFromFileObject(file, options = {}) {
    return new Promise((resolve) => {
      if (!file) {
        resolve({ ok: false, code: ERROR_CODES.EMPTY_PAYLOAD, reason: 'Nie wybrano pliku.' });
        return;
      }
      if (file.size > MAX_SAVE_BYTES) {
        resolve({ ok: false, code: ERROR_CODES.FILE_TOO_LARGE, reason: 'Wybrany plik jest zbyt duży (limit 6 MB).' });
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const res = restoreFromPayload(String(reader.result || ''), options);
        resolve(res);
      };
      reader.onerror = () => {
        resolve({ ok: false, code: ERROR_CODES.INVALID_JSON, reason: 'Nie udało się odczytać wybranego pliku z dysku.' });
      };
      reader.readAsText(file, 'utf-8');
    });
  }

  // -------------------------------------------------------------------------
  // [07] LOKALNY AUTOZAPIS / SZYBKI SLOT (localStorage / STORAGE KONSOLI)
  // -------------------------------------------------------------------------
  function saveQuickAuto(session, options = {}) {
    if (!session || session.isTutorialSandbox) {
      return { ok: false, reason: 'Poligon tutorialu nie nadpisuje autozapisu głównej kolonii.' };
    }
    try {
      const { payload, text, bytes } = serializeToJsonText(session, {
        pretty: false,
        saveLabel: options.saveLabel || 'Autozapis Kolonii Króla'
      });

      if (bytes > 2.5 * 1024 * 1024) {
        return { ok: false, code: ERROR_CODES.FILE_TOO_LARGE, reason: 'Stan przekracza limit szybkiego autozapisu — użyj eksportu do pliku .json.' };
      }

      if (window.GameEngine && window.GameEngine.Storage && typeof window.GameEngine.Storage.set === 'function') {
        window.GameEngine.Storage.set(AUTOSAVE_STORAGE_KEY, payload);
      } else {
        window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, text);
      }

      return { ok: true, bytes, meta: payload.meta };
    } catch (_err) {
      return { ok: false, code: ERROR_CODES.STORAGE_FAILED, reason: 'Nie udało się zapisać autozapisu w pamięci przeglądarki.' };
    }
  }

  function readQuickAutoRaw() {
    try {
      if (window.GameEngine && window.GameEngine.Storage && typeof window.GameEngine.Storage.get === 'function') {
        const fromEngine = window.GameEngine.Storage.get(AUTOSAVE_STORAGE_KEY, null);
        if (fromEngine) return fromEngine;
      }
      const raw = window.localStorage.getItem(AUTOSAVE_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_err) {
      return null;
    }
  }

  function hasQuickAuto() {
    const raw = readQuickAutoRaw();
    return Boolean(raw && raw.signature === FORMAT_SIGNATURE);
  }

  function getQuickAutoSummary() {
    const raw = readQuickAutoRaw();
    if (!raw) return null;
    const inspected = inspectSaveSummary(raw);
    return inspected.ok ? inspected.summary : null;
  }

  function loadQuickAuto(options = {}) {
    const raw = readQuickAutoRaw();
    if (!raw) {
      return { ok: false, code: ERROR_CODES.EMPTY_PAYLOAD, reason: 'Brak zapisanego autozapisu w przeglądarce.' };
    }
    return restoreFromPayload(raw, options);
  }

  function clearQuickAuto() {
    try {
      if (window.GameEngine && window.GameEngine.Storage && typeof window.GameEngine.Storage.remove === 'function') {
        window.GameEngine.Storage.remove(AUTOSAVE_STORAGE_KEY);
      }
      window.localStorage.removeItem(AUTOSAVE_STORAGE_KEY);
      return true;
    } catch (_err) {
      return false;
    }
  }

  // -------------------------------------------------------------------------
  // [08] RAPORT DIAGNOSTYCZNY I SKRÓT INFORMACJI O ZAPISIE POD UI
  // -------------------------------------------------------------------------
  function formatPlayTime(totalSec) {
    const sec = Math.max(0, Math.floor(Number(totalSec) || 0));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}h ${pad(m)}m ${pad(s)}s` : `${m}m ${pad(s)}s`;
  }

  function buildReadableSaveSummaryLine(summary) {
    if (!summary) return 'Brak danych zapisu.';
    const waterTxt = summary.waterEnabled ? 'Woda: TAK' : 'Woda: NIE';
    return `Fala ${summary.waveNumber} | Ludność: ${summary.population} | Korony: ${summary.crowns} | AI: ${summary.aiLearningPct}% | Czas: ${formatPlayTime(summary.playTimeSec)} | Seed: ${summary.seed} (${waterTxt})`;
  }

  // -------------------------------------------------------------------------
  // [09] PUBLICZNE API MODUŁU window.KoloniaZapis
  // -------------------------------------------------------------------------
  window[NAMESPACE] = Object.freeze({
    FORMAT_SIGNATURE,
    SAVE_SCHEMA_VERSION,
    MIN_SUPPORTED_VERSION,
    AUTOSAVE_STORAGE_KEY,
    ERROR_CODES,
    DEFAULT_CAMERA,
    DEFAULT_UI_STATE,
    computeChecksum,
    buildSuggestedFilename,
    createSavePayload,
    validateSavePayload,
    inspectSaveSummary,
    restoreFromPayload,
    serializeToJsonText,
    exportToFile,
    importFromFileObject,
    saveQuickAuto,
    hasQuickAuto,
    getQuickAutoSummary,
    loadQuickAuto,
    clearQuickAuto,
    formatPlayTime,
    buildReadableSaveSummaryLine
  });
})();
