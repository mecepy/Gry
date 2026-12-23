/* ==========================================================================
   # MODUŁ: gra-kolonia-fizyka-chwyt.js
   # ETAP: Etap 3 — Obrona, AI i fizyka (Waga 3 / Wysoka)
   # ZAKRES: Fizyka chwytania, przeciągania i rzucania obiektów oraz własnych
             jednostek kolonii w stylu People Playground (sprężyste ciągnięcie
             za kursorem, komiczna bezwładność i bujanie, odbicia od terenu,
             zderzenia w locie, wyrywanie konstrukcji z siatki z oporem
             tearOutForce, opóźnione dociąganie do najbliższego pasującego
             pola siatki po puszczeniu i chwili spoczynku, bezpieczny powrót
             przy braku miejsca, twarda blokada w trakcie aktywnej fali z
             natychmiastowym osadzeniem luźnych obiektów oraz pełna
             serializacja pod zapis .json).
   # ZALEŻNOŚCI: Opcjonalnie window.KoloniaSwiat, window.KoloniaObronaKatalog,
                 window.KoloniaJednostki, window.KoloniaObrona,
                 window.KoloniaAI.
   # SEKCJE:
     - [01] Stałe fizyki, sprężyny kursora, tarcia, odbić i dokowania
     - [02] Fabryka stanu fizyki chwytu, cząsteczek i dymków cytatów
     - [03] Wykrywanie celów pod kursorem (luźne bloki, jednostki, siatka)
     - [04] Chwytanie, wyrywanie z ziemi (tearOutForce) i rzucanie myszką
     - [05] Symulacja fizyki jednostek (ragdoll, lot, zderzenia, upadek)
     - [06] Symulacja luźnych bloków i opóźnione dokowanie do siatki
     - [07] Blokada w trakcie fali i natychmiastowe osadzanie obiektów
     - [08] Dane wizualne dla renderera (lina sprężyny, podgląd kratki, kurz)
     - [09] Serializacja i deserializacja stanu luźnych obiektów (.json)
     - [10] Publiczne API modułu window.KoloniaFizykaChwyt
   ========================================================================== */
(function () {
  'use strict';

  const NAMESPACE = 'KoloniaFizykaChwyt';
  const SCHEMA_VERSION = 1;

  // -------------------------------------------------------------------------
  // [01] STAŁE FIZYKI, SPRĘŻYNY KURSORA, TARCIA, ODBIĆ I DOKOWANIA
  // -------------------------------------------------------------------------
  const PHYSICS_CONFIG = Object.freeze({
    GRAVITY_TILES_S2:        24.0,  // Przyspieszenie grawitacyjne w kafelkach/s^2
    SPRING_STIFFNESS:        58.0,  // Sztywność sprężyny ciągnącej obiekt do kursora
    SPRING_DAMPING:          10.5,  // Tłumienie oscylacji sprężyny
    MAX_THROW_SPEED:         26.0,  // Maksymalna prędkość wyrzutu (kafelki/s)
    GROUND_FRICTION:         0.84,  // Tarcie przy ślizgu po ziemi
    AIR_DRAG:                0.985, // Opór powietrza
    ANGULAR_DAMPING:         0.91,  // Tłumienie bujania (efekt ragdoll)
    TEAR_BASE_DIST_TILES:    0.58,  // Bazowy dystans szarpnięcia do wyrwania bloku z siatki
    SETTLE_SPEED_THRESHOLD:  1.15,  // Poniżej tej prędkości rusza licznik opóźnionego dokowania
    SNAP_LERP_DURATION_SEC:  0.26,  // Czas płynnego "dociągnięcia" klocka w kratkę siatki
    SNAP_SEARCH_RADIUS:      6,     // Promień (w kafelkach) szukania najbliższej wolnej kratki
    COLLISION_IMPACT_SPEED:  5.5,   // Próg prędkości generujący kurz i lekkie potracenie
    UNIT_BUMP_RADIUS:        0.95,  // Promień komicznego zderzania z innymi jednostkami
    MAX_PARTICLES:           90,
    MAX_BUBBLES:             16
  });

  const GRAB_MODES = Object.freeze({
    NONE:            'none',
    UNIT:            'unit',
    LOOSE_BLOCK:     'loose_block',
    TEARING_BLOCK:   'tearing_block' // Faza ciągnięcia bloku jeszcze osadzonego na siatce
  });

  const LOOSE_STATES = Object.freeze({
    HELD:      'held',      // Trzymany kursorem
    FREE:      'free',      // Puszczony — spada, odbija się, toczy
    COUNTDOWN: 'countdown', // Spoczywa nietknięty — odlicza czas do dociągnięcia
    SNAPPING:  'snapping'   // Aktywnie dociąga się i prostuje do kratki siatki
  });

  // -------------------------------------------------------------------------
  // [02] FABRYKA STANU FIZYKI CHWYTU, CZĄSTECZEK I DYMKÓW CYTATÓW
  // -------------------------------------------------------------------------
  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function createPhysicsState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      enabled: true,
      lockedByWave: false,

      // Stan bieżącego kursora w współrzędnych świata (kafelkach)
      pointer: {
        isDown: false,
        worldX: 0,
        worldY: 0,
        prevWorldX: 0,
        prevWorldY: 0,
        velX: 0,
        velY: 0,
        downWorldX: 0,
        downWorldY: 0,
        downAtSec: 0
      },

      // Aktualnie chwytany lub wyrywany byt
      grab: {
        mode: GRAB_MODES.NONE,
        targetUid: null,
        offsetX: 0,
        offsetY: 0,
        tearProgress: 0, // 0..1 — pasek/naprężenie wyrywania bloku z ziemi
        tearGridX: 0,
        tearGridY: 0
      },

      // Wyrwane konstrukcje w trakcie lotu, odbijania lub opóźnionego dokowania
      looseBlocks: new Map(), // uid -> looseEntry

      // Efekty wizualne (kurz po upadku, iskry, komiczne dymki cytatów jednostek)
      particles: [],
      speechBubbles: [],
      elapsedSec: 0
    };
  }

  function spawnDustParticles(physState, x, y, count = 6, color = '#cbd5e1', speedScale = 1.0) {
    if (!physState) return;
    const n = Math.min(18, Math.max(1, Math.round(count)));
    for (let i = 0; i < n; i++) {
      if (physState.particles.length >= PHYSICS_CONFIG.MAX_PARTICLES) {
        physState.particles.shift();
      }
      const angle = Math.PI + (Math.random() - 0.5) * Math.PI * 1.1;
      const spd = (1.5 + Math.random() * 3.8) * speedScale;
      physState.particles.push({
        x: x + (Math.random() - 0.5) * 0.45,
        y: y + (Math.random() - 0.5) * 0.25,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 1.2,
        size: 2.5 + Math.random() * 3.5,
        color,
        ttl: 0.35 + Math.random() * 0.45,
        maxTtl: 0.8
      });
    }
  }

  function pushSpeechBubble(physState, uid, x, y, text, color = '#fef08a', ttl = 1.9) {
    if (!physState || !text) return;
    // Zastąp istniejący dymek tej samej jednostki, żeby nie nakładały się na siebie
    const existing = physState.speechBubbles.find((b) => b.uid === uid);
    if (existing) {
      existing.x = x;
      existing.y = y;
      existing.text = text;
      existing.ttl = ttl;
      existing.maxTtl = ttl;
      return;
    }
    if (physState.speechBubbles.length >= PHYSICS_CONFIG.MAX_BUBBLES) {
      physState.speechBubbles.shift();
    }
    physState.speechBubbles.push({
      uid,
      x,
      y,
      text: String(text),
      color,
      ttl,
      maxTtl: ttl
    });
  }

  // -------------------------------------------------------------------------
  // [03] WYKRYWANIE CELÓW POD KURSOREM (LUŹNE BLOKI, JEDNOSTKI, SIATKA)
  // -------------------------------------------------------------------------
  function pickTargetAt(physState, world, units, worldX, worldY, options = {}) {
    const uMod = window.KoloniaJednostki;
    const cat = window.KoloniaObronaKatalog;
    const sw = window.KoloniaSwiat;
    const allowUnits = options.allowUnits !== false;
    const allowBlocks = options.allowBlocks !== false;

    // 1. Priorytet: już wyrwany, luźny blok (można go złapać ponownie w locie lub przed dokowaniem)
    if (allowBlocks && physState && physState.looseBlocks.size > 0) {
      let bestLoose = null;
      let bestDist = Infinity;
      physState.looseBlocks.forEach((lb) => {
        const halfW = (lb.widthTiles || 1) * 0.55;
        const halfH = (lb.heightTiles || 1) * 0.55;
        const cx = lb.x + (lb.widthTiles - 1) * 0.5;
        const cy = lb.y - (lb.heightTiles - 1) * 0.5;
        if (Math.abs(worldX - cx) <= halfW && Math.abs(worldY - cy) <= halfH) {
          const d = Math.hypot(worldX - cx, worldY - cy);
          if (d < bestDist) {
            bestDist = d;
            bestLoose = lb;
          }
        }
      });
      if (bestLoose) {
        return { kind: 'loose_block', uid: bestLoose.uid, target: bestLoose };
      }
    }

    // 2. Własne jednostki kolonii i najemnicy (z wykluczeniem martwych)
    if (allowUnits && Array.isArray(units)) {
      let bestUnit = null;
      let bestDist = 0.95;
      for (let i = units.length - 1; i >= 0; i--) {
        const u = units[i];
        if (!u || u.state === 'dead') continue;
        const def = uMod ? uMod.getUnit(u.defId) : null;
        if (def && def.dragPhysics && !def.dragPhysics.grabbable) continue;
        const dist = Math.hypot(worldX - u.x, worldY - (u.y - 0.3));
        if (dist <= bestDist) {
          bestDist = dist;
          bestUnit = u;
        }
      }
      if (bestUnit) {
        return { kind: 'unit', uid: bestUnit.uid, target: bestUnit };
      }
    }

    // 3. Konstrukcja osadzona na siatce (do wyrwania jak w People Playground)
    if (allowBlocks && world && sw) {
      const gx = Math.round(worldX);
      const gy = Math.round(worldY);
      const st = sw.getStructureAt(world, gx, gy);
      if (st && !st.isUnderConstruction) {
        const def = cat ? cat.getBlock(st.defId) : null;
        if (def && def.dragPhysics && def.dragPhysics.grabbable) {
          return { kind: 'grid_block', uid: st.uid, target: st, def };
        }
      }
    }

    return null;
  }

  // -------------------------------------------------------------------------
  // [04] CHWYTANIE, WYRYWANIE Z ZIEMI (TEAROUTFORCE) I RZUCANIE MYSZKĄ
  // -------------------------------------------------------------------------
  function beginPointerGrab(physState, world, units, worldX, worldY, options = {}) {
    if (!physState || !physState.enabled) {
      return { ok: false, reason: 'Fizyka chwytu jest wyłączona.' };
    }
    if (options.isWaveActive || physState.lockedByWave) {
      return { ok: false, reason: 'Przeciąganie i wyrywanie obiektów jest zablokowane podczas aktywnej fali.' };
    }

    physState.pointer.isDown = true;
    physState.pointer.worldX = worldX;
    physState.pointer.worldY = worldY;
    physState.pointer.prevWorldX = worldX;
    physState.pointer.prevWorldY = worldY;
    physState.pointer.downWorldX = worldX;
    physState.pointer.downWorldY = worldY;
    physState.pointer.velX = 0;
    physState.pointer.velY = 0;
    physState.pointer.downAtSec = physState.elapsedSec;

    const hit = pickTargetAt(physState, world, units, worldX, worldY, options);
    if (!hit) {
      physState.grab.mode = GRAB_MODES.NONE;
      physState.grab.targetUid = null;
      return { ok: false, hit: null };
    }

    const uMod = window.KoloniaJednostki;

    if (hit.kind === 'loose_block') {
      const lb = hit.target;
      lb.state = LOOSE_STATES.HELD;
      lb.snapTimerSec = 0;
      lb.snapAnim = null;
      physState.grab = {
        mode: GRAB_MODES.LOOSE_BLOCK,
        targetUid: lb.uid,
        offsetX: clampNum(lb.x - worldX, -1.2, 1.2, 0),
        offsetY: clampNum(lb.y - worldY, -1.2, 1.2, 0),
        tearProgress: 1,
        tearGridX: lb.originGridX,
        tearGridY: lb.originGridY
      };
      return { ok: true, kind: 'loose_block', uid: lb.uid };
    }

    if (hit.kind === 'unit') {
      const u = hit.target;
      const def = uMod ? uMod.getUnit(u.defId) : null;
      u.state = uMod ? uMod.UNIT_STATES.GRABBED : 'grabbed';
      u.dragState.isGrabbed = true;
      u.dragState.snapTimerSec = 0;
      u.dragState.peakHeightY = u.y;
      u.vx = 0;
      u.vy = 0;

      if (def && def.dragPhysics && def.dragPhysics.grabQuote) {
        u.dragState.lastQuote = def.dragPhysics.grabQuote;
        pushSpeechBubble(physState, u.uid, u.x, u.y - 1.6, def.dragPhysics.grabQuote, def.visual.accent, 2.0);
      }
      if (def && def.hooks && def.hooks.onGrab) {
        def.hooks.onGrab(u, worldX, worldY);
      }

      physState.grab = {
        mode: GRAB_MODES.UNIT,
        targetUid: u.uid,
        offsetX: clampNum(u.x - worldX, -0.6, 0.6, 0),
        offsetY: clampNum(u.y - worldY, -0.6, 0.6, 0),
        tearProgress: 1,
        tearGridX: Math.round(u.x),
        tearGridY: Math.round(u.y)
      };
      return { ok: true, kind: 'unit', uid: u.uid };
    }

    if (hit.kind === 'grid_block') {
      const st = hit.target;
      // Najpierw faza naprężenia (TEARING_BLOCK) — dzięki temu krótkie kliknięcie
      // nie wyrywa przypadkowo muru, tylko wyraźne pociągnięcie myszką!
      physState.grab = {
        mode: GRAB_MODES.TEARING_BLOCK,
        targetUid: st.uid,
        offsetX: st.gridX - worldX,
        offsetY: st.gridY - worldY,
        tearProgress: 0,
        tearGridX: st.gridX,
        tearGridY: st.gridY
      };
      return { ok: true, kind: 'tearing_block', uid: st.uid };
    }

    return { ok: false, hit: null };
  }

  function updatePointerGrab(physState, world, aiState, defense, worldX, worldY, dtSec) {
    if (!physState || !physState.pointer.isDown) return { tornOut: false };
    const dt = Math.max(0.004, Number(dtSec) || 0.016);

    physState.pointer.prevWorldX = physState.pointer.worldX;
    physState.pointer.prevWorldY = physState.pointer.worldY;
    physState.pointer.worldX = worldX;
    physState.pointer.worldY = worldY;

    const instVx = (worldX - physState.pointer.prevWorldX) / dt;
    const instVy = (worldY - physState.pointer.prevWorldY) / dt;
    // Wygładzenie prędkości kursora dla naturalnego rzutu
    physState.pointer.velX = physState.pointer.velX * 0.55 + clampNum(instVx, -PHYSICS_CONFIG.MAX_THROW_SPEED, PHYSICS_CONFIG.MAX_THROW_SPEED, 0) * 0.45;
    physState.pointer.velY = physState.pointer.velY * 0.55 + clampNum(instVy, -PHYSICS_CONFIG.MAX_THROW_SPEED, PHYSICS_CONFIG.MAX_THROW_SPEED, 0) * 0.45;

    // Obsługa wyrywania konstrukcji z siatki (tearOutForce)
    if (physState.grab.mode === GRAB_MODES.TEARING_BLOCK) {
      const st = world && world.structures ? world.structures.get(physState.grab.targetUid) : null;
      const cat = window.KoloniaObronaKatalog;
      const sw = window.KoloniaSwiat;
      const def = st && cat ? cat.getBlock(st.defId) : null;
      if (!st || !def || !sw) {
        physState.grab.mode = GRAB_MODES.NONE;
        physState.grab.targetUid = null;
        return { tornOut: false };
      }

      const dragDist = Math.hypot(worldX - physState.pointer.downWorldX, worldY - physState.pointer.downWorldY);
      const requiredDist = PHYSICS_CONFIG.TEAR_BASE_DIST_TILES * (def.dragPhysics.tearOutForce || 1.0);
      physState.grab.tearProgress = clampNum(dragDist / Math.max(0.2, requiredDist), 0, 1, 0);

      if (dragDist >= requiredDist) {
        // Wyrwanie obiektu z siatki świata i zamiana na swobodny byt fizyczny!
        sw.unregisterStructureFromGrid(world, st.uid);
        if (aiState) aiState.flowDirty = true;

        const loose = {
          uid: st.uid,
          instance: st,
          defId: st.defId,
          widthTiles: def.widthTiles || 1,
          heightTiles: def.heightTiles || 1,
          originGridX: st.gridX,
          originGridY: st.gridY,
          x: st.gridX,
          y: st.gridY,
          vx: physState.pointer.velX * 0.3,
          vy: physState.pointer.velY * 0.3 - 1.8,
          angle: (Math.random() - 0.5) * 0.18,
          angularVel: (Math.random() - 0.5) * 2.4,
          mass: def.dragPhysics.mass || 1.0,
          damping: def.dragPhysics.damping || 0.9,
          bounce: def.dragPhysics.bounce || 0.18,
          snapDelaySec: def.dragPhysics.snapDelaySec || 0.55,
          snapTimerSec: 0,
          previewSnapCell: null,
          snapAnim: null,
          state: LOOSE_STATES.HELD
        };

        physState.looseBlocks.set(loose.uid, loose);
        physState.grab.mode = GRAB_MODES.LOOSE_BLOCK;
        physState.grab.offsetX = 0;
        physState.grab.offsetY = 0;
        physState.grab.tearProgress = 1;

        spawnDustParticles(physState, st.gridX, st.gridY, 10, def.visual.primary || '#94a3b8', 1.25);
        const obr = window.KoloniaObrona;
        if (obr && defense) {
          obr.pushFloatingText(defense, st.gridX, st.gridY - 1.4, `Wyrwano: ${def.shortName}`, '#fbbf24', 1.2);
        }
        return { tornOut: true, uid: loose.uid };
      }
    }

    return { tornOut: false };
  }

  function releasePointerGrab(physState, units) {
    if (!physState) return { wasClick: false, releasedKind: null };

    const dragDist = Math.hypot(
      physState.pointer.worldX - physState.pointer.downWorldX,
      physState.pointer.worldY - physState.pointer.downWorldY
    );
    const heldTime = physState.elapsedSec - physState.pointer.downAtSec;
    const wasClick = dragDist < 0.32 && heldTime < 0.28;

    const prevMode = physState.grab.mode;
    const prevUid = physState.grab.targetUid;
    const throwVx = clampNum(physState.pointer.velX, -PHYSICS_CONFIG.MAX_THROW_SPEED, PHYSICS_CONFIG.MAX_THROW_SPEED, 0);
    const throwVy = clampNum(physState.pointer.velY, -PHYSICS_CONFIG.MAX_THROW_SPEED, PHYSICS_CONFIG.MAX_THROW_SPEED, 0);

    const uMod = window.KoloniaJednostki;

    if (prevMode === GRAB_MODES.UNIT && Array.isArray(units)) {
      const u = units.find((item) => item && item.uid === prevUid);
      if (u && u.state !== 'dead') {
        u.dragState.isGrabbed = false;
        u.dragState.releasedAtSec = physState.elapsedSec;
        u.dragState.snapTimerSec = 0;
        u.dragState.peakHeightY = u.y;
        u.vx = wasClick ? 0 : throwVx * 0.85;
        u.vy = wasClick ? 0 : throwVy * 0.85;
        u.dragState.angularVel = clampNum(u.vx * 0.18, -6.5, 6.5, 0);
        u.state = wasClick
          ? (uMod ? uMod.UNIT_STATES.IDLE : 'idle')
          : (uMod ? uMod.UNIT_STATES.AIRBORNE : 'airborne');
      }
    } else if (prevMode === GRAB_MODES.LOOSE_BLOCK) {
      const lb = physState.looseBlocks.get(prevUid);
      if (lb) {
        lb.state = LOOSE_STATES.FREE;
        lb.vx = throwVx * (0.85 / Math.sqrt(Math.max(0.5, lb.mass)));
        lb.vy = throwVy * (0.85 / Math.sqrt(Math.max(0.5, lb.mass)));
        lb.angularVel = clampNum(lb.vx * 0.16, -5.5, 5.5, 0);
        lb.snapTimerSec = 0;
      }
    }

    physState.pointer.isDown = false;
    physState.grab = {
      mode: GRAB_MODES.NONE,
      targetUid: null,
      offsetX: 0,
      offsetY: 0,
      tearProgress: 0,
      tearGridX: 0,
      tearGridY: 0
    };

    return { wasClick, releasedKind: prevMode, uid: prevUid };
  }

  // -------------------------------------------------------------------------
  // [05] SYMULACJA FIZYKI JEDNOSTEK (RAGDOLL, LOT, ZDERZENIA, UPADEK)
  // -------------------------------------------------------------------------
  function stepSpringToCursor(body, targetX, targetY, mass, dt, swingFactor = 0.85) {
    const invMass = 1 / Math.max(0.45, mass);
    const dx = targetX - body.x;
    const dy = targetY - body.y;

    const ax = (dx * PHYSICS_CONFIG.SPRING_STIFFNESS - body.vx * PHYSICS_CONFIG.SPRING_DAMPING) * invMass;
    const ay = (dy * PHYSICS_CONFIG.SPRING_STIFFNESS - body.vy * PHYSICS_CONFIG.SPRING_DAMPING) * invMass;

    body.vx = clampNum(body.vx + ax * dt, -PHYSICS_CONFIG.MAX_THROW_SPEED, PHYSICS_CONFIG.MAX_THROW_SPEED, 0);
    body.vy = clampNum(body.vy + ay * dt, -PHYSICS_CONFIG.MAX_THROW_SPEED, PHYSICS_CONFIG.MAX_THROW_SPEED, 0);
    body.x += body.vx * dt;
    body.y += body.vy * dt;

    // Efekt komicznego bujania podczas machania kursorem w lewo/prawo
    const targetAngle = clampNum(-body.vx * 0.065 * swingFactor, -0.95, 0.95, 0);
    body.angularVel += (targetAngle - body.angle) * 26 * dt;
    body.angularVel *= Math.pow(PHYSICS_CONFIG.ANGULAR_DAMPING, dt * 60);
    body.angle = clampNum(body.angle + body.angularVel * dt, -1.25, 1.25, 0);
  }

  function resolveTileCollisionsForBody(world, body, bounce = 0.22, halfH = 0.45) {
    if (!world) return { hitGround: false, impactSpeed: 0 };

    const minX = 1.5;
    const maxX = world.width - 2.5;
    const minY = 1.5;
    const maxY = world.height - 3.0;
    let hitGround = false;
    let impactSpeed = 0;

    if (body.x < minX) {
      body.x = minX;
      body.vx = Math.abs(body.vx) * bounce;
    } else if (body.x > maxX) {
      body.x = maxX;
      body.vx = -Math.abs(body.vx) * bounce;
    }

    if (body.y < minY) {
      body.y = minY;
      body.vy = Math.abs(body.vy) * bounce;
    } else if (body.y > maxY) {
      body.y = maxY;
      impactSpeed = Math.max(impactSpeed, Math.abs(body.vy));
      body.vy = -Math.abs(body.vy) * bounce;
      hitGround = true;
    }

    const gx = Math.round(body.x);
    const gy = Math.round(body.y);

    // Kolizja pozioma ze ścianami / blokami
    if (body.vx > 0 && world.isSolid(Math.round(body.x + 0.45), gy)) {
      body.x = Math.round(body.x + 0.45) - 0.55;
      impactSpeed = Math.max(impactSpeed, Math.abs(body.vx));
      body.vx = -Math.abs(body.vx) * bounce;
    } else if (body.vx < 0 && world.isSolid(Math.round(body.x - 0.45), gy)) {
      body.x = Math.round(body.x - 0.45) + 0.55;
      impactSpeed = Math.max(impactSpeed, Math.abs(body.vx));
      body.vx = Math.abs(body.vx) * bounce;
    }

    // Kolizja z podłożem (Y rośnie w dół)
    const belowY = Math.floor(body.y + halfH + 0.15);
    if (body.vy >= 0 && world.isSolid(gx, belowY)) {
      body.y = belowY - halfH - 0.52;
      impactSpeed = Math.max(impactSpeed, Math.abs(body.vy));
      if (Math.abs(body.vy) > 3.2) {
        body.vy = -Math.abs(body.vy) * bounce;
      } else {
        body.vy = 0;
      }
      body.vx *= PHYSICS_CONFIG.GROUND_FRICTION;
      hitGround = true;
    } else if (body.vy < 0 && world.isSolid(gx, Math.floor(body.y - 0.6))) {
      body.y = Math.floor(body.y - 0.6) + 1.05;
      body.vy = Math.abs(body.vy) * bounce * 0.6;
    }

    return { hitGround, impactSpeed };
  }

  function tickGrabbedAndAirborneUnits(physState, world, defense, units, dt) {
    if (!Array.isArray(units) || !units.length) return;
    const uMod = window.KoloniaJednostki;
    if (!uMod) return;

    const ST = uMod.UNIT_STATES;

    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u || u.state === ST.DEAD) continue;

      const def = uMod.getUnit(u.defId);
      const dp = def ? def.dragPhysics : { mass: 1, damping: 0.91, bounce: 0.24, ragdollSwing: 0.85, snapDelaySec: 0.45, maxSafeDropHeight: 5.5, dropDamageFactor: 4.5 };

      // 1. Jednostka trzymana kursorem
      if (u.state === ST.GRABBED) {
        const proxy = {
          x: u.x,
          y: u.y,
          vx: u.vx,
          vy: u.vy,
          angle: u.dragState.angle,
          angularVel: u.dragState.angularVel
        };
        stepSpringToCursor(
          proxy,
          physState.pointer.worldX + physState.grab.offsetX,
          physState.pointer.worldY + physState.grab.offsetY,
          dp.mass,
          dt,
          dp.ragdollSwing
        );
        u.x = clampNum(proxy.x, 1.5, world ? world.width - 2.5 : 150, u.x);
        u.y = clampNum(proxy.y, 1.5, world ? world.height - 3.0 : 58, u.y);
        u.vx = proxy.vx;
        u.vy = proxy.vy;
        u.dragState.angle = proxy.angle;
        u.dragState.angularVel = proxy.angularVel;
        if (u.y < u.dragState.peakHeightY) u.dragState.peakHeightY = u.y;
        continue;
      }

      // 2. Jednostka w locie / po rzuceniu
      if (u.state === ST.AIRBORNE) {
        u.vy += PHYSICS_CONFIG.GRAVITY_TILES_S2 * dt;
        u.vx *= Math.pow(PHYSICS_CONFIG.AIR_DRAG, dt * 60);
        u.x += u.vx * dt;
        u.y += u.vy * dt;
        if (u.y < u.dragState.peakHeightY) u.dragState.peakHeightY = u.y;

        u.dragState.angle += u.dragState.angularVel * dt;
        u.dragState.angularVel *= Math.pow(PHYSICS_CONFIG.ANGULAR_DAMPING, dt * 60);

        const col = resolveTileCollisionsForBody(world, u, dp.bounce, 0.45);

        // Komiczne potrącenie pobliskich mieszkańców w locie
        const spd = Math.hypot(u.vx, u.vy);
        if (spd > PHYSICS_CONFIG.COLLISION_IMPACT_SPEED) {
          for (let j = 0; j < units.length; j++) {
            if (i === j) continue;
            const other = units[j];
            if (!other || other.state === ST.DEAD || other.state === ST.GRABBED) continue;
            const dist = Math.hypot(other.x - u.x, other.y - u.y);
            if (dist < PHYSICS_CONFIG.UNIT_BUMP_RADIUS) {
              other.vx = clampNum(u.vx * 0.45, -10, 10, 0);
              other.vy = -3.2;
              other.state = ST.AIRBORNE;
              other.dragState.peakHeightY = other.y;
              other.dragState.angularVel = (Math.random() - 0.5) * 5;
              pushSpeechBubble(physState, other.uid, other.x, other.y - 1.5, 'Hej, patrz gdzie lecisz!', '#fde68a', 1.5);
            }
          }
        }

        if (col.hitGround) {
          // Obrażenia od bardzo wysokiego upadku (nigdy nie zabijają od jednego lekkiego rzutu)
          const dropHeight = Math.max(0, u.y - u.dragState.peakHeightY);
          if (dropHeight > dp.maxSafeDropHeight && dp.dropDamageFactor > 0) {
            const fallDmg = Math.round((dropHeight - dp.maxSafeDropHeight) * dp.dropDamageFactor);
            if (fallDmg >= 3) {
              u.hp = Math.max(1, u.hp - Math.min(fallDmg, Math.round(u.maxHp * 0.35)));
              const obr = window.KoloniaObrona;
              if (obr && defense) {
                obr.pushFloatingText(defense, u.x, u.y - 1.5, `-${fallDmg} HP (upadek)`, '#fb923c', 1.3);
              }
            }
          }
          if (col.impactSpeed >= PHYSICS_CONFIG.COLLISION_IMPACT_SPEED) {
            spawnDustParticles(physState, u.x, u.y + 0.35, 7, '#cbd5e1', 0.9);
          }

          if (Math.hypot(u.vx, u.vy) < PHYSICS_CONFIG.SETTLE_SPEED_THRESHOLD) {
            u.state = ST.SETTLING;
            u.dragState.snapTimerSec = 0;
          }
        }
        continue;
      }

      // 3. Wyrównywanie i wstawanie jednostki do siatki po puszczeniu (opóźnione dokowanie)
      if (u.state === ST.SETTLING) {
        u.vx *= 0.8;
        u.vy = 0;
        u.dragState.angle += (0 - u.dragState.angle) * Math.min(1, dt * 10);
        u.dragState.snapTimerSec += dt;

        const targetGx = Math.max(2, Math.min(world ? world.width - 3 : 150, Math.round(u.x)));
        u.x += (targetGx - u.x) * Math.min(1, dt * 8);

        if (u.dragState.snapTimerSec >= dp.snapDelaySec) {
          u.x = targetGx;
          u.gridX = targetGx;
          u.gridY = Math.round(u.y);
          u.dragState.angle = 0;
          u.dragState.angularVel = 0;
          u.state = ST.IDLE;
          if (def && def.hooks && def.hooks.onSnap) {
            def.hooks.onSnap(u, u.gridX, u.gridY);
          }
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // [06] SYMULACJA LUŹNYCH BLOKÓW I OPÓŹNIONE DOKOWANIE DO SIATKI
  // -------------------------------------------------------------------------
  /**
   * Szuka najbliższej poprawnej kratki na siatce wokół aktualnej pozycji bloku,
   * preferując pola w dół (opadające na grunt/mur), a w ostateczności zwraca
   * pierwotne współrzędne (originGridX, originGridY), aby konstrukcja nie zniknęła.
   */
  function findNearestSnapCell(world, def, rawX, rawY, fallbackX, fallbackY) {
    const sw = window.KoloniaSwiat;
    if (!world || !def || !sw) {
      return { gridX: Math.round(rawX), gridY: Math.round(rawY), isFallback: false };
    }

    const cx = Math.round(rawX);
    const cy = Math.round(rawY);
    const maxR = PHYSICS_CONFIG.SNAP_SEARCH_RADIUS;

    let best = null;
    let bestScore = Infinity;

    for (let dy = -maxR; dy <= maxR; dy++) {
      for (let dx = -maxR; dx <= maxR; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR + 0.5) continue;

        const check = sw.canPlaceStructure(world, def, tx, ty, { isWaveActive: false });
        if (!check.ok) continue;

        // Lekka preferencja osadzania na gruncie poniżej obecnej pozycji
        const verticalPenalty = dy < 0 ? Math.abs(dy) * 0.45 : dy * 0.15;
        const score = dist + verticalPenalty;
        if (score < bestScore) {
          bestScore = score;
          best = { gridX: tx, gridY: ty, isFallback: false };
        }
      }
    }

    if (best) return best;

    // Awaryjny powrót na pierwotną kratkę, jeśli rzucono klocek w niemożliwe miejsce (np. za spawn wrogów)
    return {
      gridX: fallbackX,
      gridY: fallbackY,
      isFallback: true
    };
  }

  function commitSnapToGrid(physState, world, aiState, defense, lb, cell) {
    const cat = window.KoloniaObronaKatalog;
    const sw = window.KoloniaSwiat;
    const obr = window.KoloniaObrona;
    const def = cat ? cat.getBlock(lb.defId) : null;
    if (!def || !sw || !world) return false;

    const inst = lb.instance;
    inst.gridX = cell.gridX;
    inst.gridY = cell.gridY;
    inst.dragState.isGrabbed = false;
    inst.dragState.x = cell.gridX;
    inst.dragState.y = cell.gridY;
    inst.dragState.vx = 0;
    inst.dragState.vy = 0;
    inst.dragState.angle = 0;
    inst.dragState.snapTimerSec = 0;

    sw.registerStructureOnGrid(world, inst, def);
    physState.looseBlocks.delete(lb.uid);
    if (aiState) aiState.flowDirty = true;

    spawnDustParticles(physState, cell.gridX, cell.gridY, 8, def.visual.accent || '#fbbf24', 0.85);
    if (obr && defense) {
      const msg = cell.isFallback
        ? `Powrót na miejsce: ${def.shortName}`
        : `Osadzono: ${def.shortName}`;
      obr.pushFloatingText(defense, cell.gridX, cell.gridY - 1.3, msg, cell.isFallback ? '#94a3b8' : '#34d399', 1.25);
    }
    return true;
  }

  function tickLooseBlocks(physState, world, aiState, defense, dt) {
    if (!physState || physState.looseBlocks.size === 0) return;
    const cat = window.KoloniaObronaKatalog;

    const toCommit = [];

    physState.looseBlocks.forEach((lb) => {
      const def = cat ? cat.getBlock(lb.defId) : null;
      if (!def) {
        physState.looseBlocks.delete(lb.uid);
        return;
      }

      // 1. Klocek aktualnie trzymany kursorem
      if (lb.state === LOOSE_STATES.HELD) {
        stepSpringToCursor(
          lb,
          physState.pointer.worldX + physState.grab.offsetX,
          physState.pointer.worldY + physState.grab.offsetY,
          lb.mass,
          dt,
          0.75
        );
        lb.previewSnapCell = findNearestSnapCell(world, def, lb.x, lb.y, lb.originGridX, lb.originGridY);
        return;
      }

      // 2. Klocek w trakcie płynnej animacji dociągania do wybranej kratki siatki
      if (lb.state === LOOSE_STATES.SNAPPING && lb.snapAnim) {
        lb.snapAnim.elapsedSec += dt;
        const t = clampNum(lb.snapAnim.elapsedSec / PHYSICS_CONFIG.SNAP_LERP_DURATION_SEC, 0, 1, 1);
        // Krzywa easeOutBack dająca satysfakcjonujący "klik" wskoczenia w siatkę
        const c1 = 1.70158;
        const c3 = c1 + 1;
        const ease = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);

        lb.x = lb.snapAnim.startX + (lb.snapAnim.target.gridX - lb.snapAnim.startX) * ease;
        lb.y = lb.snapAnim.startY + (lb.snapAnim.target.gridY - lb.snapAnim.startY) * ease;
        lb.angle = lb.snapAnim.startAngle * (1 - t);

        if (t >= 1) {
          toCommit.push({ lb, cell: lb.snapAnim.target });
        }
        return;
      }

      // 3. Klocek swobodnie spadający lub spoczywający przed dociągnięciem
      lb.vy += PHYSICS_CONFIG.GRAVITY_TILES_S2 * dt;
      lb.vx *= Math.pow(PHYSICS_CONFIG.AIR_DRAG, dt * 60);
      lb.x += lb.vx * dt;
      lb.y += lb.vy * dt;

      lb.angle += lb.angularVel * dt;
      lb.angularVel *= Math.pow(PHYSICS_CONFIG.ANGULAR_DAMPING, dt * 60);

      const col = resolveTileCollisionsForBody(world, lb, lb.bounce, 0.48);
      if (col.impactSpeed >= PHYSICS_CONFIG.COLLISION_IMPACT_SPEED) {
        spawnDustParticles(physState, lb.x, lb.y + 0.4, 7, def.visual.primary || '#94a3b8', 0.95);
        lb.angularVel *= 0.55;
      }

      const speed = Math.hypot(lb.vx, lb.vy);
      if (col.hitGround && speed <= PHYSICS_CONFIG.SETTLE_SPEED_THRESHOLD) {
        lb.state = LOOSE_STATES.COUNTDOWN;
        lb.vx *= 0.78;
        lb.angle += (0 - lb.angle) * Math.min(1, dt * 6);
        lb.snapTimerSec += dt;
        lb.previewSnapCell = findNearestSnapCell(world, def, lb.x, lb.y, lb.originGridX, lb.originGridY);

        if (lb.snapTimerSec >= lb.snapDelaySec) {
          lb.state = LOOSE_STATES.SNAPPING;
          lb.vx = 0;
          lb.vy = 0;
          lb.angularVel = 0;
          lb.snapAnim = {
            startX: lb.x,
            startY: lb.y,
            startAngle: lb.angle,
            target: lb.previewSnapCell,
            elapsedSec: 0
          };
        }
      } else {
        lb.state = LOOSE_STATES.FREE;
        lb.snapTimerSec = Math.max(0, lb.snapTimerSec - dt * 0.5);
        lb.previewSnapCell = findNearestSnapCell(world, def, lb.x, lb.y, lb.originGridX, lb.originGridY);
      }
    });

    for (let i = 0; i < toCommit.length; i++) {
      commitSnapToGrid(physState, world, aiState, defense, toCommit[i].lb, toCommit[i].cell);
    }
  }

  // -------------------------------------------------------------------------
  // [07] BLOKADA W TRAKCIE FALI I NATYCHMIASTOWE OSADZANIE OBIEKTÓW
  // -------------------------------------------------------------------------
  /**
   * Wywoływane automatycznie, gdy rozpoczyna się aktywna fala:
   * - natychmiast puszcza wszystko z kursora,
   * - wszystkie wyrwane bloki natychmiast dokuje do najbliższej poprawnej kratki,
   * - wszystkie jednostki w locie bezpiecznie stawia na powierzchni.
   */
  function forceSettleAllForWave(physState, world, aiState, defense, units) {
    if (!physState) return;
    physState.lockedByWave = true;

    if (physState.pointer.isDown) {
      releasePointerGrab(physState, units);
    }

    const cat = window.KoloniaObronaKatalog;
    const pending = Array.from(physState.looseBlocks.values());
    pending.forEach((lb) => {
      const def = cat ? cat.getBlock(lb.defId) : null;
      if (!def) {
        physState.looseBlocks.delete(lb.uid);
        return;
      }
      const cell = findNearestSnapCell(world, def, lb.x, lb.y, lb.originGridX, lb.originGridY);
      commitSnapToGrid(physState, world, aiState, defense, lb, cell);
    });

    const uMod = window.KoloniaJednostki;
    if (Array.isArray(units) && uMod) {
      const ST = uMod.UNIT_STATES;
      units.forEach((u) => {
        if (!u || u.state === ST.DEAD) return;
        if (u.state === ST.GRABBED || u.state === ST.AIRBORNE || u.state === ST.SETTLING) {
          const gx = Math.max(2, Math.min(world ? world.width - 3 : 150, Math.round(u.x)));
          const sy = world ? (world.surfaceY[gx] || 26) : 26;
          u.x = gx;
          u.y = Math.min(u.y, sy - 1);
          u.vx = 0;
          u.vy = 0;
          u.dragState.isGrabbed = false;
          u.dragState.angle = 0;
          u.dragState.angularVel = 0;
          u.state = ST.IDLE;
        }
      });
    }
  }

  function tickPhysics(physState, world, aiState, defense, units, dtSec) {
    const dt = Math.min(0.05, Math.max(0, Number(dtSec) || 0));
    if (!physState || dt <= 0) return;

    physState.elapsedSec += dt;

    const isWaveActive = Boolean(defense && defense.phase === 'active');
    if (isWaveActive) {
      if (!physState.lockedByWave || physState.looseBlocks.size > 0 || physState.pointer.isDown) {
        forceSettleAllForWave(physState, world, aiState, defense, units);
      }
    } else {
      physState.lockedByWave = false;
      tickGrabbedAndAirborneUnits(physState, world, defense, units, dt);
      tickLooseBlocks(physState, world, aiState, defense, dt);
    }

    // Aktualizacja cząsteczek kurzu i dymków cytatów (działają płynnie nawet przy zmianie fazy)
    for (let i = physState.particles.length - 1; i >= 0; i--) {
      const p = physState.particles[i];
      p.ttl -= dt;
      if (p.ttl <= 0) {
        physState.particles.splice(i, 1);
        continue;
      }
      p.vy += PHYSICS_CONFIG.GRAVITY_TILES_S2 * 0.45 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = physState.speechBubbles.length - 1; i >= 0; i--) {
      const b = physState.speechBubbles[i];
      b.ttl -= dt;
      b.y -= 0.35 * dt;
      if (b.ttl <= 0) physState.speechBubbles.splice(i, 1);
    }
  }

  // -------------------------------------------------------------------------
  // [08] DANE WIZUALNE DLA RENDERERA (LINA SPRĘŻYNY, PODGLĄD KRATKI, KURZ)
  // -------------------------------------------------------------------------
  function getRenderOverlayData(physState, units) {
    if (!physState) {
      return { tether: null, tearRing: null, snapPreviews: [], looseBlocks: [], particles: [], speechBubbles: [] };
    }

    let tether = null;
    let tearRing = null;

    if (physState.pointer.isDown && physState.grab.mode === GRAB_MODES.UNIT && Array.isArray(units)) {
      const u = units.find((item) => item && item.uid === physState.grab.targetUid);
      if (u) {
        tether = {
          fromX: u.x,
          fromY: u.y - 0.3,
          toX: physState.pointer.worldX,
          toY: physState.pointer.worldY,
          color: '#38bdf8'
        };
      }
    } else if (physState.pointer.isDown && physState.grab.mode === GRAB_MODES.LOOSE_BLOCK) {
      const lb = physState.looseBlocks.get(physState.grab.targetUid);
      if (lb) {
        tether = {
          fromX: lb.x,
          fromY: lb.y,
          toX: physState.pointer.worldX,
          toY: physState.pointer.worldY,
          color: '#fbbf24'
        };
      }
    } else if (physState.pointer.isDown && physState.grab.mode === GRAB_MODES.TEARING_BLOCK) {
      tearRing = {
        gridX: physState.grab.tearGridX,
        gridY: physState.grab.tearGridY,
        progress: physState.grab.tearProgress
      };
    }

    const snapPreviews = [];
    const looseList = [];
    physState.looseBlocks.forEach((lb) => {
      looseList.push({
        uid: lb.uid,
        defId: lb.defId,
        x: lb.x,
        y: lb.y,
        angle: lb.angle,
        widthTiles: lb.widthTiles,
        heightTiles: lb.heightTiles,
        state: lb.state,
        snapProgress: lb.snapDelaySec > 0 ? clampNum(lb.snapTimerSec / lb.snapDelaySec, 0, 1, 0) : 0
      });
      if (lb.previewSnapCell) {
        snapPreviews.push({
          uid: lb.uid,
          gridX: lb.previewSnapCell.gridX,
          gridY: lb.previewSnapCell.gridY,
          widthTiles: lb.widthTiles,
          heightTiles: lb.heightTiles,
          isFallback: lb.previewSnapCell.isFallback,
          progress: lb.snapDelaySec > 0 ? clampNum(lb.snapTimerSec / lb.snapDelaySec, 0, 1, 0) : 0
        });
      }
    });

    return {
      lockedByWave: physState.lockedByWave,
      tether,
      tearRing,
      snapPreviews,
      looseBlocks: looseList,
      particles: physState.particles,
      speechBubbles: physState.speechBubbles
    };
  }

  // -------------------------------------------------------------------------
  // [09] SERIALIZACJA I DESERIALIZACJA STANU LUŹNYCH OBIEKTÓW (.JSON)
  // -------------------------------------------------------------------------
  function serializePhysicsState(physState) {
    if (!physState) return { v: SCHEMA_VERSION, looseBlocks: [] };
    const cat = window.KoloniaObronaKatalog;
    const looseArr = [];

    physState.looseBlocks.forEach((lb) => {
      looseArr.push({
        uid: lb.uid,
        defId: lb.defId,
        originGridX: lb.originGridX,
        originGridY: lb.originGridY,
        x: lb.x,
        y: lb.y,
        vx: lb.vx,
        vy: lb.vy,
        angle: lb.angle,
        snapTimerSec: lb.snapTimerSec,
        instance: cat ? cat.serializeBlockInstance(lb.instance) : lb.instance
      });
    });

    return {
      v: SCHEMA_VERSION,
      enabled: physState.enabled,
      looseBlocks: looseArr
    };
  }

  function deserializePhysicsState(raw) {
    const state = createPhysicsState();
    if (!raw || typeof raw !== 'object') return state;
    if (typeof raw.enabled === 'boolean') state.enabled = raw.enabled;

    const cat = window.KoloniaObronaKatalog;
    if (cat && Array.isArray(raw.looseBlocks)) {
      raw.looseBlocks.forEach((item) => {
        if (!item || !item.instance) return;
        const inst = cat.deserializeBlockInstance(item.instance);
        const def = inst ? cat.getBlock(inst.defId) : null;
        if (!inst || !def) return;
        state.looseBlocks.set(inst.uid, {
          uid: inst.uid,
          instance: inst,
          defId: def.id,
          widthTiles: def.widthTiles || 1,
          heightTiles: def.heightTiles || 1,
          originGridX: Number.isFinite(item.originGridX) ? item.originGridX : inst.gridX,
          originGridY: Number.isFinite(item.originGridY) ? item.originGridY : inst.gridY,
          x: Number.isFinite(item.x) ? item.x : inst.gridX,
          y: Number.isFinite(item.y) ? item.y : inst.gridY,
          vx: Number.isFinite(item.vx) ? item.vx : 0,
          vy: Number.isFinite(item.vy) ? item.vy : 0,
          angle: Number.isFinite(item.angle) ? item.angle : 0,
          angularVel: 0,
          mass: def.dragPhysics.mass || 1.0,
          damping: def.dragPhysics.damping || 0.9,
          bounce: def.dragPhysics.bounce || 0.18,
          snapDelaySec: def.dragPhysics.snapDelaySec || 0.55,
          snapTimerSec: Number.isFinite(item.snapTimerSec) ? item.snapTimerSec : 0,
          previewSnapCell: null,
          snapAnim: null,
          state: LOOSE_STATES.FREE
        });
      });
    }

    return state;
  }

  // -------------------------------------------------------------------------
  // [10] PUBLICZNE API MODUŁU window.KoloniaFizykaChwyt
  // -------------------------------------------------------------------------
  window[NAMESPACE] = Object.freeze({
    SCHEMA_VERSION,
    PHYSICS_CONFIG,
    GRAB_MODES,
    LOOSE_STATES,
    createPhysicsState,
    spawnDustParticles,
    pushSpeechBubble,
    pickTargetAt,
    beginPointerGrab,
    updatePointerGrab,
    releasePointerGrab,
    findNearestSnapCell,
    forceSettleAllForWave,
    tickPhysics,
    getRenderOverlayData,
    serializePhysicsState,
    deserializePhysicsState
  });
})();
