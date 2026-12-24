/* ==========================================================================
   MECEPY GRY — Średniowieczna Kolonia Króla: Moduł Grafiki i Renderera 2D
   Plik: gra-kolonia-grafika.js (Krok 3/5)
   Wykorzystuje GameEngine v2.0: Canvas (createOffscreen, drawRoundedRect,
   drawBar), Camera, Lighting2D, Particles, Math2D.
   Zero emoji · 100% Canvas 2D + wektorowe SVG UI
   Eksport globalny: window.KoloniaGrafika
   ========================================================================== */
(function () {
  'use strict';

  const TILE_SIZE = 36;

  // Wspólne ID kafelków terenu (używane także przez gra-kolonia-silnik.js)
  const TILES = Object.freeze({
    AIR:      0,
    GRASS:    1,
    DIRT:     2,
    STONE:    3,
    ORE_IRON: 4,
    ORE_GOLD: 5,
    WATER:    6,
    BEDROCK:  7
  });

  const FOG = Object.freeze({
    HIDDEN:   0,
    EXPLORED: 1,
    VISIBLE:  2
  });

  function eng() { return window.GameEngine || null; }
  function clamp(v, lo, hi) {
    const m = eng() && eng().Math2D;
    if (m) return m.clamp(v, lo, hi);
    return v < lo ? lo : (v > hi ? hi : v);
  }
  function lerp(a, b, t) {
    const m = eng() && eng().Math2D;
    if (m) return m.lerp(a, b, t);
    return a + (b - a) * t;
  }

  function roundedRect(ctx, x, y, w, h, r) {
    const cApi = eng() && eng().Canvas;
    if (cApi && typeof cApi.drawRoundedRect === 'function') {
      cApi.drawRoundedRect(ctx, x, y, w, h, r);
      return;
    }
    const rad = Math.max(0, Math.min(r || 0, w * 0.5, h * 0.5));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawHpBar(ctx, x, y, w, h, ratio, fillColor) {
    const cApi = eng() && eng().Canvas;
    if (cApi && typeof cApi.drawBar === 'function') {
      cApi.drawBar(ctx, x, y, w, h, ratio, {
        bg: 'rgba(9, 13, 22, 0.85)',
        fill: fillColor,
        border: 'rgba(255,255,255,0.2)',
        radius: 2
      });
      return;
    }
    ctx.fillStyle = 'rgba(9, 13, 22, 0.85)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fillColor;
    ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * clamp(ratio, 0, 1)), Math.max(1, h - 2));
  }

  // =========================================================================
  // 1. WEKTOROWE IKONY SVG DO PASKA ZASOBÓW I NARZĘDZI (ZERO EMOJI)
  // =========================================================================
  const SVG_PATHS = Object.freeze({
    gold:     '<circle cx="12" cy="12" r="8.5" fill="#fbbf24" fill-opacity="0.22" stroke="#fbbf24" stroke-width="2"/><path d="M12 7.5v9M9.5 10.2c0-1.2 1.1-2 2.5-2s2.5.8 2.5 2-1.1 1.7-2.5 2-2.5.8-2.5 2 1.1 2 2.5 2 2.5-.8 2.5-2" stroke="#fde68a" stroke-width="1.6" stroke-linecap="round"/>',
    wood:     '<rect x="4" y="7.5" width="16" height="9" rx="4" fill="#b45309" fill-opacity="0.28" stroke="#d97706" stroke-width="1.9"/><ellipse cx="17.5" cy="12" rx="2.3" ry="4.2" fill="#92400e" stroke="#fbbf24" stroke-width="1.3"/><line x1="7" y1="10.5" x2="13" y2="10.5" stroke="#fde68a" stroke-width="1.2" stroke-linecap="round"/>',
    stone:    '<polygon points="6,19 3.5,12 8.5,5.5 16.5,6.5 20.5,13 17,19" fill="#94a3b8" fill-opacity="0.25" stroke="#cbd5e1" stroke-width="1.9" stroke-linejoin="round"/><polyline points="8.5,5.5 11.5,12 17,19" fill="none" stroke="#94a3b8" stroke-width="1.3"/>',
    iron:     '<polygon points="12,3.5 19.5,9.5 16.5,19.5 7.5,19.5 4.5,9.5" fill="#38bdf8" fill-opacity="0.22" stroke="#7dd3fc" stroke-width="1.9" stroke-linejoin="round"/><line x1="12" y1="3.5" x2="12" y2="19.5" stroke="#bae6fd" stroke-width="1.2"/>',
    food:     '<path d="M12 20V5" stroke="#fbbf24" stroke-width="1.8" stroke-linecap="round"/><path d="M12 7c-3-1.5-5 .2-5 2.5s2.5 2.5 5 1M12 11.5c-3-1.5-5 .2-5 2.5s2.5 2.5 5 1M12 7c3-1.5 5 .2 5 2.5s-2.5 2.5-5 1M12 11.5c3-1.5 5 .2 5 2.5s-2.5 2.5-5 1" fill="#f59e0b" fill-opacity="0.35" stroke="#fde047" stroke-width="1.4"/>',
    people:   '<circle cx="9" cy="8" r="3.4" stroke="#38bdf8" stroke-width="1.9"/><path d="M3.5 19c.4-3.4 2.6-5.2 5.5-5.2s5.1 1.8 5.5 5.2" stroke="#38bdf8" stroke-width="1.9" stroke-linecap="round"/><circle cx="16.8" cy="9.2" r="2.5" stroke="#94a3b8" stroke-width="1.7"/><path d="M15.8 14.2c2.2.3 3.9 1.8 4.4 4.8" stroke="#94a3b8" stroke-width="1.7" stroke-linecap="round"/>',
    crown:    '<path d="M3 18L5 8l4.5 4L12 6l2.5 6L19 8l2 10H3Z" fill="#fbbf24" fill-opacity="0.28" stroke="#fbbf24" stroke-width="1.9" stroke-linejoin="round"/>',
    sword:    '<path d="M18.5 3.5L10 12l-2-2 8.5-8.5 2 2Z" fill="#f87171" fill-opacity="0.3" stroke="#fca5a5" stroke-width="1.7"/><path d="M6.5 11.5l6 6M4.5 19.5l4-4" stroke="#f87171" stroke-width="2" stroke-linecap="round"/>',
    build:    '<path d="M14.5 5.5l4 4L9 19H5v-4l9.5-9.5Z" fill="#fbbf24" fill-opacity="0.2" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
    pickaxe:  '<path d="M5 19L15 9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M10.5 4.5c3.5 0 7 2 8.5 5.5l-2.8 1.4c-1-2-3.2-3.4-5.7-3.6V4.5Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
    hand:     '<path d="M8.5 12V6.5a1.3 1.3 0 0 1 2.6 0V11m0-5.5a1.3 1.3 0 0 1 2.6 0V11m0-4.2a1.3 1.3 0 0 1 2.6 0V12m0-2.5a1.3 1.3 0 0 1 2.6 0v4.8c0 3.2-2.2 5.7-5.5 5.7h-1.4c-2.6 0-4.6-1.5-5.6-4l-1.3-3.2a1.3 1.3 0 0 1 2.3-1.2l1.7 2V12Z" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
    rotate:   '<polyline points="20 4 20 10 14 10" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M18.8 14.5A7.5 7.5 0 1 1 17 7.3L20 10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    trash:    '<polyline points="4 6 20 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M7 6l1 13h8l1-13M10 6V4h4v2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    wrench:   '<path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.9L4 17l3 3 4.8-4.8a4.5 4.5 0 0 0 5.9-5.9l-2.4 2.4-3-3 2.4-2.4Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    save:     '<path d="M5 4h11l3 3v13H5V4Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><rect x="8" y="4" width="7" height="5" stroke="currentColor" stroke-width="1.5"/><rect x="8" y="13" width="8" height="7" stroke="currentColor" stroke-width="1.5"/>',
    upload:   '<path d="M12 16V4m0 0l-4 4m4-4l4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    book:     '<path d="M4 19a2.5 2.5 0 0 1 2.5-2.5H20V4H6.5A2.5 2.5 0 0 0 4 6.5V19Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M4 19a2.5 2.5 0 0 0 2.5 2.5H20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    shield:   '<path d="M12 3l7.5 3v5.5c0 4.6-3.1 8-7.5 9.5-4.4-1.5-7.5-4.9-7.5-9.5V6L12 3Z" fill="#38bdf8" fill-opacity="0.2" stroke="#38bdf8" stroke-width="1.9" stroke-linejoin="round"/>'
  });

  function renderIconSvg(name, size = 16) {
    const s = Math.max(12, Math.min(36, Number(size) || 16));
    const p = SVG_PATHS[name] || SVG_PATHS.crown;
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${p}</svg>`;
  }

  // =========================================================================
  // 2. CACHE PROCEDURALNYCH TEKSTUR KAFELKÓW (GameEngine.Canvas.createOffscreen)
  // =========================================================================
  const tileCache = new Map();

  function makeOffscreen(w, h, drawFn) {
    const cApi = eng() && eng().Canvas;
    if (cApi && typeof cApi.createOffscreen === 'function') {
      return cApi.createOffscreen(w, h, drawFn, { dpr: 2 });
    }
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    drawFn(g, w, h);
    return {
      canvas: c,
      draw(target, x, y, dw, dh) { target.drawImage(c, x, y, dw || w, dh || h); }
    };
  }

  function buildTileSprite(tileId, variant) {
    return makeOffscreen(TILE_SIZE, TILE_SIZE, (g, w, h) => {
      const seed = (tileId * 73 + variant * 31) % 97;

      if (tileId === TILES.GRASS) {
        // Warstwa ziemi pod trawą
        g.fillStyle = '#5c3c24';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#4a2f1b';
        g.fillRect(4 + (seed % 7), 16, 6, 4);
        g.fillRect(20, 24, 8, 5);
        g.fillStyle = '#714a2d';
        g.fillRect(14, 18, 5, 4);

        // Soczysta darń trawy z nierównym dolnym brzegiem
        const grd = g.createLinearGradient(0, 0, 0, 12);
        grd.addColorStop(0, '#4ade80');
        grd.addColorStop(0.55, '#22c55e');
        grd.addColorStop(1, '#15803d');
        g.fillStyle = grd;
        g.fillRect(0, 0, w, 9);
        g.fillStyle = '#15803d';
        for (let x = 0; x < w; x += 6) {
          const drop = 2 + ((x * 5 + seed) % 5);
          g.fillRect(x, 8, 5, drop);
        }
        // Drobne źdźbła światła na górze
        g.fillStyle = '#86efac';
        g.fillRect(3 + (seed % 6), 1, 3, 2);
        g.fillRect(19 + (seed % 5), 2, 4, 2);
      } else if (tileId === TILES.DIRT) {
        g.fillStyle = '#5c3c24';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#492d19';
        g.fillRect((seed % 14) + 2, 5, 8, 5);
        g.fillRect(18, 22, 10, 6);
        g.fillStyle = '#734b2e';
        g.fillRect(8, 17, 6, 4);
        g.fillRect(24, 9, 5, 4);
        // Drobny kamyczek
        g.fillStyle = '#78716c';
        g.fillRect(5 + (seed % 18), 26, 4, 3);
      } else if (tileId === TILES.STONE || tileId === TILES.ORE_IRON || tileId === TILES.ORE_GOLD) {
        g.fillStyle = '#475569';
        g.fillRect(0, 0, w, h);
        // Fasetowanie skalne
        g.fillStyle = '#334155';
        g.fillRect(0, h - 6, w, 6);
        g.fillRect(w - 5, 0, 5, h);
        g.fillStyle = '#64748b';
        g.fillRect(2, 2, 14, 4);
        g.fillRect(18, 14, 12, 4);
        // Pęknięcia
        g.strokeStyle = '#1e293b';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(4, 12);
        g.lineTo(14, 15);
        g.lineTo(19, 11);
        g.moveTo(22, 24);
        g.lineTo(31, 27);
        g.stroke();

        if (tileId === TILES.ORE_IRON) {
          // Żyły rudy żelaza (stalowo-błękitne kryształy)
          const pts = [[6, 7, 8, 6], [20, 9, 7, 6], [11, 21, 9, 7], [24, 23, 6, 6]];
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            g.fillStyle = '#0284c7';
            g.fillRect(p[0], p[1], p[2], p[3]);
            g.fillStyle = '#7dd3fc';
            g.fillRect(p[0] + 1, p[1] + 1, p[2] - 3, 2);
          }
        } else if (tileId === TILES.ORE_GOLD) {
          // Lśniące bryłki złota
          const pts = [[5, 8, 8, 6], [21, 6, 8, 7], [13, 19, 9, 7], [24, 24, 7, 6]];
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            g.fillStyle = '#d97706';
            g.fillRect(p[0], p[1], p[2], p[3]);
            g.fillStyle = '#fde047';
            g.fillRect(p[0] + 1, p[1] + 1, p[2] - 3, 3);
            g.fillStyle = '#ffffff';
            g.fillRect(p[0] + 2, p[1] + 1, 2, 2);
          }
        }
      } else if (tileId === TILES.BEDROCK) {
        g.fillStyle = '#0f172a';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#1e293b';
        g.fillRect(3, 4, 11, 8);
        g.fillRect(19, 18, 12, 9);
        g.fillStyle = '#020617';
        g.fillRect(0, 14, w, 3);
      }
    });
  }

  function getTileSprite(tileId, x, y) {
    const variant = ((x * 17 + y * 31) & 3);
    const key = `${tileId}_${variant}`;
    let sp = tileCache.get(key);
    if (!sp) {
      sp = buildTileSprite(tileId, variant);
      tileCache.set(key, sp);
    }
    return sp;
  }

  // =========================================================================
  // 3. SZCZEGÓŁOWE RYSOWANIE WSZYSTKICH KONSTRUKCJI (SCHODY, MURY, WIEŻE, DOMY)
  //    Używane zarówno na mapie, w podglądzie stawiania, jak i w miniaturkach UI!
  // =========================================================================
  function drawStructure(ctx, defId, x, y, w, h, opts = {}) {
    const dir = opts.dir === -1 ? -1 : 1;
    const isOpen = Boolean(opts.isOpen);
    const time = Number(opts.time) || 0;
    const isGhost = Boolean(opts.isGhost);

    ctx.save();
    if (isGhost) ctx.globalAlpha = opts.ghostAlpha !== undefined ? opts.ghostAlpha : 0.72;

    switch (defId) {
      // --- SCHODY DREWNIANE (4 wyraźne stopnie + belka skośna + poręcz) ---
      case 'stairs_wood': {
        ctx.save();
        if (dir === -1) {
          ctx.translate(x + w, y);
          ctx.scale(-1, 1);
          x = 0; y = 0;
        }
        // Skośna belka nośna (policzek schodów)
        ctx.fillStyle = '#6b3e1b';
        ctx.beginPath();
        ctx.moveTo(x + 2, y + h);
        ctx.lineTo(x + w - 1, y + 6);
        ctx.lineTo(x + w - 1, y + h);
        ctx.closePath();
        ctx.fill();

        // 4 stopnie schodowe wchodzące z lewej w górę na prawo
        const steps = 4;
        const sw = w / steps;
        const sh = h / steps;
        for (let i = 0; i < steps; i++) {
          const sx = x + i * sw;
          const sy = y + h - (i + 1) * sh;
          // Podstopnica
          ctx.fillStyle = '#7c4a21';
          ctx.fillRect(sx, sy + 3, sw + 1, h - (sy - y) - 3);
          // Jasny stopień (trep)
          ctx.fillStyle = '#c08442';
          ctx.fillRect(sx - 1, sy, sw + 2, 4.5);
          ctx.strokeStyle = '#43250e';
          ctx.lineWidth = 1;
          ctx.strokeRect(sx - 0.5, sy + 0.5, sw + 1, 4);
        }

        // Słupki i poręcz drewniana
        ctx.strokeStyle = '#d99b52';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x + 3, y + h - 9);
        ctx.lineTo(x + w - 3, y - 5);
        ctx.stroke();

        ctx.strokeStyle = '#854d1e';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x + 5, y + h - 8);
        ctx.lineTo(x + 5, y + h - 2);
        ctx.moveTo(x + w * 0.5, y + h * 0.5 - 7);
        ctx.lineTo(x + w * 0.5, y + h * 0.5);
        ctx.moveTo(x + w - 4, y - 4);
        ctx.lineTo(x + w - 4, y + 5);
        ctx.stroke();
        ctx.restore();
        break;
      }

      // --- SCHODY KAMIENNE (masywne ciosane stopnie + żelazna barierka) ---
      case 'stairs_stone': {
        ctx.save();
        if (dir === -1) {
          ctx.translate(x + w, y);
          ctx.scale(-1, 1);
          x = 0; y = 0;
        }
        const steps = 4;
        const sw = w / steps;
        const sh = h / steps;
        for (let i = 0; i < steps; i++) {
          const sx = x + i * sw;
          const sy = y + h - (i + 1) * sh;
          ctx.fillStyle = '#475569';
          ctx.fillRect(sx, sy + 3, sw + 1, h - (sy - y) - 3);
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(sx - 1, sy, sw + 2, 5);
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(sx, sy + 0.5, sw, 1.5);
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 1;
          ctx.strokeRect(sx, sy + 0.5, sw + 0.5, 4.5);
        }
        // Żelazna poręcz
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 4, y + h - 10);
        ctx.lineTo(x + w - 3, y - 5);
        ctx.stroke();
        ctx.restore();
        break;
      }

      // --- PALISADA DREWNIANA (zaostrzone bale + poprzeczki + liny) ---
      case 'wall_wood': {
        const logs = 4;
        const lw = (w - 4) / logs;
        for (let i = 0; i < logs; i++) {
          const lx = x + 2 + i * lw;
          const topOff = (i % 2 === 0) ? 0 : 2;
          // Ostrze pala
          ctx.fillStyle = '#9a5b25';
          ctx.beginPath();
          ctx.moveTo(lx + 0.5, y + 7 + topOff);
          ctx.lineTo(lx + lw * 0.5, y + topOff);
          ctx.lineTo(lx + lw - 0.5, y + 7 + topOff);
          ctx.lineTo(lx + lw - 0.5, y + h);
          ctx.lineTo(lx + 0.5, y + h);
          ctx.closePath();
          ctx.fill();
          // Jasna krawędź drewna
          ctx.fillStyle = '#c27c3d';
          ctx.fillRect(lx + 1.5, y + 6 + topOff, 2.2, h - 6 - topOff);
          ctx.strokeStyle = '#45220a';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        // Poprzeczki i wiązania
        ctx.fillStyle = '#5c3114';
        ctx.fillRect(x + 1, y + h * 0.34, w - 2, 4.5);
        ctx.fillRect(x + 1, y + h * 0.72, w - 2, 4.5);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(x + 4, y + h * 0.34 + 1, 2.5, 2.5);
        ctx.fillRect(x + w - 7, y + h * 0.34 + 1, 2.5, 2.5);
        break;
      }

      // --- MUR KAMIENNY (bloki ciosane + blanki obronne na szczycie) ---
      case 'wall_stone': {
        // Blanki na górze
        ctx.fillStyle = '#64748b';
        ctx.fillRect(x + 1, y - 4, w * 0.32, 6);
        ctx.fillRect(x + w * 0.68 - 1, y - 4, w * 0.32, 6);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(x + 1, y - 4, w * 0.32, 2);
        ctx.fillRect(x + w * 0.68 - 1, y - 4, w * 0.32, 2);

        // Korpus muru
        ctx.fillStyle = '#475569';
        ctx.fillRect(x + 1, y + 1, w - 2, h - 1);

        // Wzór cegieł kamiennych
        const rows = 4;
        const rh = (h - 2) / rows;
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.2;
        for (let r = 0; r < rows; r++) {
          const ry = y + 1 + r * rh;
          ctx.fillStyle = r % 2 === 0 ? '#64748b' : '#526277';
          ctx.fillRect(x + 2, ry + 1, w - 4, rh - 2);
          ctx.fillStyle = 'rgba(226, 232, 240, 0.22)';
          ctx.fillRect(x + 2, ry + 1, w - 4, 1.8);
          ctx.beginPath();
          ctx.moveTo(x + 1, ry);
          ctx.lineTo(x + w - 1, ry);
          const midX = r % 2 === 0 ? x + w * 0.52 : x + w * 0.32;
          ctx.moveTo(midX, ry);
          ctx.lineTo(midX, ry + rh);
          if (r % 2 === 1) {
            ctx.moveTo(x + w * 0.74, ry);
            ctx.lineTo(x + w * 0.74, ry + rh);
          }
          ctx.stroke();
        }
        ctx.strokeStyle = '#0f172a';
        ctx.strokeRect(x + 1, y + 1, w - 2, h - 1);
        break;
      }

      // --- BRAMA Z KRATĄ (łuk kamienny + podnoszona żelazna krata) ---
      case 'gate_wood': {
        // Rama kamienno-drewniana
        ctx.fillStyle = '#475569';
        ctx.fillRect(x + 1, y, w - 2, h);
        ctx.fillStyle = '#334155';
        ctx.fillRect(x + 2, y + 2, 5, h - 2);
        ctx.fillRect(x + w - 7, y + 2, 5, h - 2);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(x + 1, y, w - 2, 4);

        // Prześwit łukowy
        ctx.fillStyle = '#090d16';
        roundedRect(ctx, x + 7, y + 6, w - 14, h - 6, 8);
        ctx.fill();

        // Krata (otwarta = podniesiona wysoko, zamknięta = zasuwa całe wejście)
        const grateH = isOpen ? Math.max(6, h * 0.24) : (h - 7);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(x + 7, y + 6, w - 14, grateH);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.6;
        for (let gx = x + 10; gx < x + w - 8; gx += 5) {
          ctx.beginPath();
          ctx.moveTo(gx, y + 6);
          ctx.lineTo(gx, y + 6 + grateH);
          ctx.stroke();
        }
        for (let gy = y + 11; gy < y + 6 + grateH; gy += 7) {
          ctx.beginPath();
          ctx.moveTo(x + 7, gy);
          ctx.lineTo(x + w - 7, gy);
          ctx.stroke();
        }
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.3;
        ctx.strokeRect(x + 1, y + 0.5, w - 2, h - 0.5);
        break;
      }

      // --- WIEŻA ŁUCZNICZA (2 kafelki wysoka, spadzisty dach, blanki, sztandar) ---
      case 'tower_archer': {
        const roofH = Math.round(h * 0.28);
        const bodyY = y + roofH;
        const bodyH = h - roofH;

        // Trzon kamienny wieży
        ctx.fillStyle = '#475569';
        ctx.fillRect(x + 3, bodyY, w - 6, bodyH);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(x + 4, bodyY + 2, 5, bodyH - 3);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x + 3, bodyY, w - 6, bodyH);

        // Drewniany podest strzelecki i blanki
        ctx.fillStyle = '#78350f';
        ctx.fillRect(x, bodyY - 2, w, 6);
        ctx.fillStyle = '#92400e';
        ctx.fillRect(x + 1, bodyY - 6, 7, 5);
        ctx.fillRect(x + w - 8, bodyY - 6, 7, 5);

        // Strzelnica (okienko) + łuk
        ctx.fillStyle = '#090d16';
        ctx.fillRect(x + w * 0.5 - 3, bodyY + 11, 6, 14);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(x + w * 0.5 - 1.5, bodyY + 13, 3, 4);

        // Spadzisty dach z czerwonej dachówki
        ctx.fillStyle = '#991b1b';
        ctx.beginPath();
        ctx.moveTo(x - 3, bodyY - 2);
        ctx.lineTo(x + w * 0.5, y - 4);
        ctx.lineTo(x + w + 3, bodyY - 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fca5a5';
        ctx.lineWidth = 1.1;
        ctx.stroke();

        // Mała chorągiewka na czubku
        const wave = Math.sin(time * 5 + x * 0.1) * 2;
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5, y - 4);
        ctx.lineTo(x + w * 0.5, y - 14);
        ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5, y - 14);
        ctx.lineTo(x + w * 0.5 + 10, y - 11 + wave * 0.4);
        ctx.lineTo(x + w * 0.5, y - 8);
        ctx.closePath();
        ctx.fill();
        break;
      }

      // --- CHATA OSADNIKÓW (mur pruski, czerwony dach, ciepłe okno, komin) ---
      case 'house_cottage': {
        const roofH = Math.round(h * 0.42);
        const wallY = y + roofH;
        const wallH = h - roofH;

        // Komin z kamienia
        ctx.fillStyle = '#475569';
        ctx.fillRect(x + w * 0.72, y + 2, 8, roofH);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(x + w * 0.72 - 1, y + 1, 10, 3);

        // Ściany (jasny tynk + belki muru pruskiego)
        ctx.fillStyle = '#e2d5be';
        ctx.fillRect(x + 4, wallY, w - 8, wallH);
        ctx.fillStyle = '#6b3e1b';
        ctx.fillRect(x + 4, wallY, w - 8, 3.5);
        ctx.fillRect(x + 4, wallY + wallH - 3.5, w - 8, 3.5);
        ctx.fillRect(x + 4, wallY, 4, wallH);
        ctx.fillRect(x + w - 8, wallY, 4, wallH);
        ctx.fillRect(x + w * 0.5 - 1.5, wallY, 3, wallH);

        // Drzwi drewniane
        ctx.fillStyle = '#78350f';
        roundedRect(ctx, x + 11, wallY + wallH - 18, 12, 18, 4);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(x + 20, wallY + wallH - 9, 2, 2);

        // Ciepłe świecące okno
        ctx.fillStyle = '#fde047';
        ctx.fillRect(x + w - 24, wallY + 7, 11, 10);
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x + w - 24, wallY + 7, 11, 10);
        ctx.beginPath();
        ctx.moveTo(x + w - 18.5, wallY + 7);
        ctx.lineTo(x + w - 18.5, wallY + 17);
        ctx.moveTo(x + w - 24, wallY + 12);
        ctx.lineTo(x + w - 13, wallY + 12);
        ctx.stroke();

        // Spadzisty dach
        ctx.fillStyle = '#b45309';
        ctx.beginPath();
        ctx.moveTo(x - 2, wallY + 2);
        ctx.lineTo(x + w * 0.5, y + 2);
        ctx.lineTo(x + w + 2, wallY + 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fed7aa';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        break;
      }

      // --- FARMA ZBOŻA (drewniany płotek, żyzna ziemia, falujące kłosy) ---
      case 'farm_wheat': {
        // Żyzna gleba
        ctx.fillStyle = '#45240e';
        ctx.fillRect(x + 1, y + h - 8, w - 2, 8);
        ctx.fillStyle = '#5c3114';
        ctx.fillRect(x + 2, y + h - 7, w - 4, 3);

        // Płotek w tle
        ctx.fillStyle = '#7c4a21';
        ctx.fillRect(x + 3, y + h - 16, 3, 10);
        ctx.fillRect(x + w * 0.5 - 1.5, y + h - 16, 3, 10);
        ctx.fillRect(x + w - 6, y + h - 16, 3, 10);
        ctx.fillRect(x + 2, y + h - 14, w - 4, 2.5);

        // Falujące kłosy zboża
        const stalks = Math.max(6, Math.floor(w / 6));
        for (let i = 0; i < stalks; i++) {
          const sx = x + 4 + (i * (w - 8)) / (stalks - 1);
          const sway = Math.sin(time * 2.6 + i * 0.7) * 2.2;
          ctx.strokeStyle = '#ca8a04';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(sx, y + h - 6);
          ctx.quadraticCurveTo(sx + sway * 0.5, y + h * 0.45, sx + sway, y + 7);
          ctx.stroke();

          ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#fbbf24';
          ctx.beginPath();
          ctx.ellipse(sx + sway, y + 8, 2.4, 5, 0.15 * sway, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      // --- SZYB GÓRNICZY (stempel kopalniany + kołowrót + latarnia) ---
      case 'mine_shaft': {
        // Belki podporowe
        ctx.fillStyle = '#6b3e1b';
        ctx.fillRect(x + 3, y + 3, 5, h - 3);
        ctx.fillRect(x + w - 8, y + 3, 5, h - 3);
        ctx.fillStyle = '#9a5b25';
        ctx.fillRect(x + 1, y + 2, w - 2, 6);

        // Kołowrót i lina
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x + w * 0.5, y + 13, 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5, y + 18);
        ctx.lineTo(x + w * 0.5, y + h - 2);
        ctx.stroke();

        // Latarnia górnicza
        ctx.fillStyle = '#fde047';
        ctx.fillRect(x + w - 13, y + 11, 5, 6);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + w - 13, y + 11, 5, 6);
        break;
      }

      // --- KOSZARY GWARDII (kamienna warownia z tarczą i sztandarem) ---
      case 'barracks': {
        const roofH = Math.round(h * 0.25);
        const bodyY = y + roofH;
        const bodyH = h - roofH;

        ctx.fillStyle = '#334155';
        ctx.fillRect(x + 2, bodyY, w - 4, bodyH);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 2, bodyY, w - 4, bodyH);

        // Blanki na dachu
        ctx.fillStyle = '#475569';
        for (let bx = x + 2; bx < x + w - 6; bx += 14) {
          ctx.fillRect(bx, bodyY - 7, 9, 7);
        }

        // Brama koszar
        ctx.fillStyle = '#0f172a';
        roundedRect(ctx, x + w * 0.5 - 10, bodyY + bodyH - 22, 20, 22, 7);
        ctx.fill();

        // Emblem tarczy z mieczem nad wejściem
        ctx.fillStyle = '#1d4ed8';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5, bodyY + 6);
        ctx.lineTo(x + w * 0.5 + 8, bodyY + 10);
        ctx.lineTo(x + w * 0.5 + 6, bodyY + 20);
        ctx.lineTo(x + w * 0.5, bodyY + 24);
        ctx.lineTo(x + w * 0.5 - 6, bodyY + 20);
        ctx.lineTo(x + w * 0.5 - 8, bodyY + 10);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.3;
        ctx.stroke();

        // Czerwony sztandar koszar
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x + w - 10, bodyY - 7);
        ctx.lineTo(x + w - 10, y - 4);
        ctx.stroke();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(x + w - 10, y - 3);
        ctx.lineTo(x + w + 4, y + 1);
        ctx.lineTo(x + w - 10, y + 6);
        ctx.closePath();
        ctx.fill();
        break;
      }

      // --- POCHODNIA / KOKSOWNIK (żelazny stojak + animowany płomień) ---
      case 'torch_post': {
        // Żelazny słup i kosz na żar
        ctx.fillStyle = '#334155';
        ctx.fillRect(x + w * 0.5 - 2.5, y + 13, 5, h - 13);
        ctx.fillStyle = '#475569';
        ctx.fillRect(x + w * 0.5 - 7, y + h - 4, 14, 4);
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5 - 7, y + 11);
        ctx.lineTo(x + w * 0.5 + 7, y + 11);
        ctx.lineTo(x + w * 0.5 + 4, y + 17);
        ctx.lineTo(x + w * 0.5 - 4, y + 17);
        ctx.closePath();
        ctx.fill();

        // Płomień
        const flick = Math.sin(time * 11 + x) * 1.8;
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5 - 5.5, y + 12);
        ctx.quadraticCurveTo(x + w * 0.5 + flick, y - 1, x + w * 0.5 + 5.5, y + 12);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5 - 3, y + 12);
        ctx.quadraticCurveTo(x + w * 0.5 - flick * 0.5, y + 3, x + w * 0.5 + 3, y + 12);
        ctx.closePath();
        ctx.fill();
        break;
      }

      // --- KOLCE OBRONNE (zaostrzone żelazne pale pod kątem) ---
      case 'spikes': {
        ctx.save();
        if (dir === -1) {
          ctx.translate(x + w, y);
          ctx.scale(-1, 1);
          x = 0; y = 0;
        }
        // Drewniana podstawa
        ctx.fillStyle = '#5c3114';
        ctx.fillRect(x + 2, y + h - 7, w - 4, 7);

        // 3 ukośne kolce z metalowymi grotami
        const pos = [x + 6, x + w * 0.44, x + w * 0.74];
        for (let i = 0; i < pos.length; i++) {
          const px = pos[i];
          ctx.strokeStyle = '#92400e';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(px, y + h - 5);
          ctx.lineTo(px + 9, y + 9);
          ctx.stroke();

          ctx.fillStyle = '#e2e8f0';
          ctx.beginPath();
          ctx.moveTo(px + 6.5, y + 12.5);
          ctx.lineTo(px + 12.5, y + 5.5);
          ctx.lineTo(px + 10.5, y + 14);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        break;
      }

      // --- MINA SAPERSKA (DLC z Sapera) ---
      case 'trap_mine_saper': {
        // Płyta bazowa na ziemi
        ctx.fillStyle = '#334155';
        roundedRect(ctx, x + 5, y + h - 10, w - 10, 10, 4);
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Kopuła miny i pulsujący zapalnik
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(x + w * 0.5, y + h - 10, 8, Math.PI, 0);
        ctx.fill();
        ctx.stroke();

        const pulse = 0.55 + 0.45 * Math.sin(time * 7);
        ctx.fillStyle = `rgba(239, 68, 68, ${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(x + w * 0.5, y + h - 14, 3.2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      // --- POSĄG KRÓLA (DLC z rangi Srebro I+) ---
      case 'decor_king_statue': {
        // Kamienny cokół
        ctx.fillStyle = '#64748b';
        ctx.fillRect(x + 4, y + h - 11, w - 8, 11);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(x + 2, y + h - 13, w - 4, 3);

        // Złota sylwetka króla
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(x + w * 0.5 - 5, y + 11, 10, h - 24);
        ctx.beginPath();
        ctx.arc(x + w * 0.5, y + 8, 4.5, 0, Math.PI * 2);
        ctx.fill();
        // Korona
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5 - 4.5, y + 5);
        ctx.lineTo(x + w * 0.5 - 3, y + 0.5);
        ctx.lineTo(x + w * 0.5, y + 3.5);
        ctx.lineTo(x + w * 0.5 + 3, y + 0.5);
        ctx.lineTo(x + w * 0.5 + 4.5, y + 5);
        ctx.closePath();
        ctx.fill();
        break;
      }

      default: {
        ctx.fillStyle = '#475569';
        roundedRect(ctx, x + 2, y + 2, w - 4, h - 4, 4);
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.stroke();
        break;
      }
    }

    ctx.restore();
  }

  // =========================================================================
  // 4. GENERATOR IDENTYCZNYCH MINIATUREK DO PASKA BUDOWANIA (OFFSCREEN CACHE)
  // =========================================================================
  const thumbCache = new Map();

  function getStructureThumbnail(defId, wTiles = 1, hTiles = 1, dir = 1) {
    const key = `${defId}_${wTiles}x${hTiles}_${dir}`;
    if (thumbCache.has(key)) return thumbCache.get(key);

    const size = 44;
    const off = makeOffscreen(size, size, (g) => {
      const aspect = wTiles / hTiles;
      let dw = 32;
      let dh = 32;
      if (aspect > 1) dh = Math.round(32 / aspect);
      else if (aspect < 1) dw = Math.round(32 * aspect);

      const dx = Math.round((size - dw) * 0.5);
      const dy = Math.round(size - dh - 4);
      drawStructure(g, defId, dx, dy, dw, dh, { dir, time: 0.4 });
    });

    const url = off.canvas.toDataURL('image/png');
    thumbCache.set(key, url);
    return url;
  }

  // =========================================================================
  // 5. ZAMEK Z TRONEM KRÓLA (LEWA STRONA) I OBÓZ WROGA (PRAWA STRONA)
  // =========================================================================
  function drawThroneKeep(ctx, world, defense, time) {
    const ts = TILE_SIZE;
    const baseX = world.kingX * ts;
    const groundY = (world.kingGroundY) * ts;
    const keepW = ts * 3.8;
    const keepH = ts * 3.6;
    const left = baseX - ts * 1.4;
    const top = groundY - keepH;

    // Kamienny korpus warowni
    const grad = ctx.createLinearGradient(left, top, left, groundY);
    grad.addColorStop(0, '#334155');
    grad.addColorStop(1, '#1e293b');
    ctx.fillStyle = grad;
    ctx.fillRect(left, top, keepW, keepH);

    // Dwie boczne baszty z blankami
    ctx.fillStyle = '#475569';
    ctx.fillRect(left - 8, top - 16, 28, keepH + 16);
    ctx.fillRect(left + keepW - 20, top - 16, 28, keepH + 16);
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(left - 8 + i * 10, top - 23, 7, 7);
      ctx.fillRect(left + keepW - 20 + i * 10, top - 23, 7, 7);
    }

    // Złote obramowanie i dach królewski
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.strokeRect(left, top, keepW, keepH);

    // Otwarta sala tronowa w środku
    ctx.fillStyle = '#0c1220';
    roundedRect(ctx, left + 26, groundY - 68, keepW - 52, 68, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Czerwony tron i postać Króla
    const cx = left + keepW * 0.5;
    ctx.fillStyle = '#991b1b';
    roundedRect(ctx, cx - 15, groundY - 46, 30, 44, 5);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Król (szata, głowa, złota korona)
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(cx - 8, groundY - 26, 16, 24);
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(cx, groundY - 33, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(cx - 7, groundY - 38);
    ctx.lineTo(cx - 5, groundY - 47);
    ctx.lineTo(cx, groundY - 41);
    ctx.lineTo(cx + 5, groundY - 47);
    ctx.lineTo(cx + 7, groundY - 38);
    ctx.closePath();
    ctx.fill();

    // Powiewający sztandar Króla na szczycie
    const wave = Math.sin(time * 4.5) * 3;
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx, top);
    ctx.lineTo(cx, top - 34);
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(cx, top - 33);
    ctx.lineTo(cx + 28, top - 26 + wave * 0.5);
    ctx.lineTo(cx, top - 19);
    ctx.closePath();
    ctx.fill();

    // Pasek HP Tronu
    if (defense && defense.throne) {
      const ratio = defense.throne.hp / Math.max(1, defense.throne.maxHp);
      drawHpBar(ctx, cx - 48, top - 46, 96, 9, ratio, ratio > 0.45 ? '#fbbf24' : '#ef4444');
    }
  }

  function drawEnemyCamp(ctx, world, defense, time) {
    const ts = TILE_SIZE;
    const x = world.spawnX * ts;
    const y = world.spawnGroundY * ts;

    // Ciemny namiot oblężniczy
    ctx.fillStyle = '#450a0a';
    ctx.beginPath();
    ctx.moveTo(x - 16, y);
    ctx.lineTo(x + 16, y - 44);
    ctx.lineTo(x + 48, y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Maszt z wojennym sztandarem
    const wave = Math.sin(time * 5.2) * 3;
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x - 18, y);
    ctx.lineTo(x - 18, y - 56);
    ctx.stroke();

    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(x - 18, y - 55);
    ctx.lineTo(x - 46, y - 47 + wave * 0.5);
    ctx.lineTo(x - 18, y - 39);
    ctx.closePath();
    ctx.fill();
  }

  // =========================================================================
  // 6. RYSOWANIE POSTACI (OSADNICY, ŻOŁNIERZE, NAJEMNICY I WROGOWIE)
  // =========================================================================
  function drawUnit(ctx, u, time, isSelected) {
    const ts = TILE_SIZE;
    const cx = u.x * ts + ts * 0.5;
    const baseY = (u.y + 1) * ts;
    const isMoving = Math.abs(u.vx || 0) > 0.15;
    const bob = isMoving ? Math.abs(Math.sin(time * 10 + u.id)) * 2.5 : Math.sin(time * 2.5 + u.id) * 0.6;
    const face = u.facing === -1 ? -1 : 1;

    ctx.save();
    ctx.translate(cx, baseY - bob);
    if (u.grabbed) ctx.rotate(Math.sin(time * 14) * 0.15);

    // Zaznaczenie wybranej jednostki
    if (isSelected) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -14, 15, 19, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Cień pod stopami
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, bob, 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Paleta wg klasy
    let tunic = '#3b82f6';
    let trim = '#93c5fd';
    let hat = '#78350f';
    if (u.role === 'worker') { tunic = '#0284c7'; trim = '#bae6fd'; hat = '#92400e'; }
    else if (u.role === 'farmer') { tunic = '#16a34a'; trim = '#bbf7d0'; hat = '#eab308'; }
    else if (u.role === 'miner') { tunic = '#475569'; trim = '#fde047'; hat = '#64748b'; }
    else if (u.role === 'knight') { tunic = '#1d4ed8'; trim = '#fbbf24'; hat = '#cbd5e1'; }
    else if (u.role === 'archer') { tunic = '#15803d'; trim = '#fde68a'; hat = '#166534'; }
    else if (u.role === 'merc_berserker') { tunic = '#b91c1c'; trim = '#fde047'; hat = '#1e293b'; }
    else if (u.role === 'merc_crossbow') { tunic = '#7c3aed'; trim = '#fbbf24'; hat = '#334155'; }

    // Nogi (prosty krok)
    const step = isMoving ? Math.sin(time * 12 + u.id) * 3 : 0;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-2.5, -8); ctx.lineTo(-3 - step, 0);
    ctx.moveTo(2.5, -8);  ctx.lineTo(3 + step, 0);
    ctx.stroke();

    // Tułów
    ctx.fillStyle = tunic;
    roundedRect(ctx, -6.5, -20, 13, 13, 3);
    ctx.fill();
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Głowa
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -25, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Oczy
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(face > 0 ? 1.5 : -3.5, -26, 1.8, 1.8);

    // Nakrycie głowy / hełm
    ctx.fillStyle = hat;
    if (u.role === 'farmer') {
      // Słomkowy kapelusz
      ctx.fillRect(-9, -29.5, 18, 2.5);
      ctx.fillRect(-5, -33, 10, 4);
    } else if (u.role === 'knight' || u.role === 'merc_berserker' || u.role === 'miner') {
      // Hełm z daszkiem / lampką
      ctx.beginPath();
      ctx.arc(0, -26, 6.2, Math.PI, 0);
      ctx.fill();
      if (u.role === 'miner') {
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(face > 0 ? 3 : -6, -30, 3, 3);
      }
    } else {
      ctx.beginPath();
      ctx.arc(0, -26.5, 5.8, Math.PI, 0);
      ctx.fill();
    }

    // Narzędzie lub broń w dłoni
    ctx.save();
    ctx.scale(face, 1);
    if (u.role === 'knight' || u.role === 'merc_berserker') {
      // Miecz / topór i tarcza
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(6, -13);
      ctx.lineTo(14, -22);
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(5, -16, 4, 6);
    } else if (u.role === 'archer' || u.role === 'merc_crossbow') {
      // Łuk
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(7, -14, 7, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
    } else if (u.role === 'miner' || u.role === 'worker') {
      // Kilof / młotek
      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(6, -11);
      ctx.lineTo(13, -19);
      ctx.stroke();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(10, -21);
      ctx.lineTo(16, -16);
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore();

    // Pasek HP i pasek kontraktu najemnika
    if (u.hp < u.maxHp) {
      drawHpBar(ctx, cx - 12, baseY - 39, 24, 4, u.hp / Math.max(1, u.maxHp), '#22c55e');
    }
    if (u.contractSec > 0 && u.contractMax > 0) {
      drawHpBar(ctx, cx - 12, baseY - 45, 24, 3.5, u.contractSec / u.contractMax, '#f43f5e');
    }
  }

  function drawEnemy(ctx, e, time) {
    const ts = TILE_SIZE;
    const cx = e.x * ts + ts * 0.5;
    const baseY = (e.y + 1) * ts;
    const bob = Math.abs(Math.sin(time * 9 + e.id)) * 2.2;

    ctx.save();
    ctx.translate(cx, baseY - bob);

    if (e.kind === 'ram') {
      // Taran oblężniczy na kołach
      ctx.fillStyle = '#451a03';
      roundedRect(ctx, -20, -26, 40, 20, 4);
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Żelazny łeb tarana skierowany w lewo (na zamek)
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-28, -16, 12, 7);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-29, -17, 4, 9);

      // Koła
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(-11, -4, 5.5, 0, Math.PI * 2);
      ctx.arc(11, -4, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      drawHpBar(ctx, cx - 22, baseY - 36, 44, 5, e.hp / Math.max(1, e.maxHp), '#ef4444');
      return;
    }

    const isBoss = e.kind === 'boss';
    const sc = isBoss ? 1.38 : 1.0;
    ctx.scale(sc, sc);

    // Cień
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, bob / sc, 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Nogi
    const step = Math.sin(time * 11 + e.id) * 3;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-2.5, -8); ctx.lineTo(-3 - step, 0);
    ctx.moveTo(2.5, -8);  ctx.lineTo(3 + step, 0);
    ctx.stroke();

    // Zbroja wroga
    const bodyCol = isBoss ? '#450a0a' : (e.kind === 'sapper' ? '#3f3f46' : '#7f1d1d');
    const rimCol = isBoss ? '#fbbf24' : '#f87171';
    ctx.fillStyle = bodyCol;
    roundedRect(ctx, -7, -20, 14, 13, 3);
    ctx.fill();
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Głowa i groźne oczy
    ctx.fillStyle = '#fca5a5';
    ctx.beginPath();
    ctx.arc(0, -25, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-3.6, -26, 2.2, 2);

    // Hełm z rogami (dla bossa i wojowników)
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(0, -26.5, 6, Math.PI, 0);
    ctx.fill();
    if (isBoss) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-5, -29); ctx.lineTo(-9, -35);
      ctx.moveTo(5, -29);  ctx.lineTo(9, -35);
      ctx.stroke();
    }

    // Broń w lewo (w stronę zamku)
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = isBoss ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(-6, -13);
    ctx.lineTo(-15, -21);
    ctx.stroke();

    // Drabina na plecach drabiniarza
    if (e.kind === 'climber') {
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(6, -28); ctx.lineTo(6, -6);
      ctx.moveTo(11, -28); ctx.lineTo(11, -6);
      ctx.stroke();
    }

    ctx.restore();
    drawHpBar(ctx, cx - (isBoss ? 20 : 12), baseY - (isBoss ? 52 : 39), isBoss ? 40 : 24, isBoss ? 5 : 4, e.hp / Math.max(1, e.maxHp), '#ef4444');
  }

  // =========================================================================
  // 7. GŁÓWNY RENDER SCENY Z WYKORZYSTANIEM Camera, Lighting2D I Particles
  // =========================================================================
  function renderScene(canvasApi, session, helpers = {}) {
    const ctx = canvasApi.ctx;
    const viewW = canvasApi.width;
    const viewH = canvasApi.height;
    const camera = helpers.camera;
    const particles = helpers.particles;
    const lighting = helpers.lighting;
    const pointer = helpers.pointer || null;
    const time = Number(helpers.time) || 0;
    const dt = Number(helpers.dt) || 0.016;

    const world = session.world;
    const defense = session.defense;
    const isWave = defense.phase === 'active';
    const ts = TILE_SIZE;

    // 1. Niebo + paralaksa gór i lasów (w przestrzeni ekranu)
    const sky = ctx.createLinearGradient(0, 0, 0, viewH);
    if (isWave) {
      sky.addColorStop(0, '#0f0714');
      sky.addColorStop(0.5, '#3b1020');
      sky.addColorStop(1, '#1e1320');
    } else {
      sky.addColorStop(0, '#0b152a');
      sky.addColorStop(0.55, '#1d3b66');
      sky.addColorStop(1, '#3b5d82');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewW, viewH);

    // Słońce lub krwawy księżyc
    const orbX = viewW * 0.78 - (camera ? camera.x * 0.03 : 0);
    const orbY = viewH * 0.19;
    const orbGrad = ctx.createRadialGradient(orbX, orbY, 4, orbX, orbY, 54);
    orbGrad.addColorStop(0, isWave ? '#fca5a5' : '#fef3c7');
    orbGrad.addColorStop(0.35, isWave ? 'rgba(239,68,68,0.45)' : 'rgba(251,191,36,0.35)');
    orbGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = orbGrad;
    ctx.beginPath();
    ctx.arc(orbX, orbY, 54, 0, Math.PI * 2);
    ctx.fill();

    // Paralaksa dalekich gór
    const pxFar = -(camera ? camera.x * 0.14 : 0);
    ctx.fillStyle = isWave ? '#230e1c' : '#162844';
    ctx.beginPath();
    ctx.moveTo(0, viewH);
    for (let sx = -120; sx <= viewW + 160; sx += 110) {
      const idx = Math.floor((sx - pxFar) / 110);
      const peak = 115 + Math.abs(Math.sin(idx * 1.9)) * 75;
      ctx.lineTo(sx, viewH - peak);
    }
    ctx.lineTo(viewW, viewH);
    ctx.closePath();
    ctx.fill();

    // 2. Przestrzeń świata (GameEngine.Camera)
    if (camera) camera.apply(ctx);

    const vb = camera
      ? camera.getViewBounds(ts * 2)
      : { minX: 0, minY: 0, maxX: viewW, maxY: viewH };

    const minX = clamp(Math.floor(vb.minX / ts), 0, world.width - 1);
    const maxX = clamp(Math.ceil(vb.maxX / ts), 0, world.width - 1);
    const minY = clamp(Math.floor(vb.minY / ts), 0, world.height - 1);
    const maxY = clamp(Math.ceil(vb.maxY / ts), 0, world.height - 1);

    // Tło wykopanych jaskiń i kafelki terenu
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x * ts;
        const py = y * ts;
        const fog = world.getFog(x, y);

        if (fog === FOG.HIDDEN) {
          ctx.fillStyle = '#070a12';
          ctx.fillRect(px, py, ts + 0.6, ts + 0.6);
          continue;
        }

        const tid = world.getTile(x, y);
        if (tid === TILES.AIR) {
          if (y >= world.surfaceY[x]) {
            // Wykopany tunel pod ziemią (ciemna ściana w tle)
            ctx.fillStyle = '#1b161a';
            ctx.fillRect(px, py, ts + 0.6, ts + 0.6);
            ctx.fillStyle = 'rgba(0,0,0,0.22)';
            ctx.fillRect(px, py, ts, 3);
          }
        } else if (tid === TILES.WATER) {
          ctx.fillStyle = '#0284c7';
          ctx.fillRect(px, py, ts + 0.6, ts + 0.6);
          const waveY = py + 4 + Math.sin(time * 3.5 + x * 0.9) * 1.8;
          ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
          ctx.fillRect(px, waveY, ts, 3);
        } else {
          const sp = getTileSprite(tid, x, y);
          sp.draw(ctx, px, py, ts + 0.5, ts + 0.5);
        }

        if (fog === FOG.EXPLORED) {
          ctx.fillStyle = 'rgba(6, 9, 17, 0.42)';
          ctx.fillRect(px, py, ts + 0.6, ts + 0.6);
        }
      }
    }

    // Zlecenia kopania (animowana złota ramka + kilof)
    if (world.digOrders && world.digOrders.size > 0) {
      ctx.strokeStyle = '#fbbf24';
      ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
      ctx.lineWidth = 1.8;
      world.digOrders.forEach((ord) => {
        if (ord.x < minX || ord.x > maxX || ord.y < minY || ord.y > maxY) return;
        const px = ord.x * ts;
        const py = ord.y * ts;
        ctx.fillRect(px + 2, py + 2, ts - 4, ts - 4);
        ctx.strokeRect(px + 2, py + 2, ts - 4, ts - 4);
        if (ord.progress > 0) {
          drawHpBar(ctx, px + 4, py + ts - 8, ts - 8, 4, ord.progress, '#fbbf24');
        }
      });
    }

    // Zamek Króla (lewa) i Obóz Wroga (prawa)
    drawThroneKeep(ctx, world, defense, time);
    drawEnemyCamp(ctx, world, defense, time);

    // 3. Zbudowane konstrukcje (z własną grafiką)
    const activeLights = [];
    activeLights.push({
      x: (world.kingX + 0.5) * ts,
      y: (world.kingGroundY - 1.4) * ts,
      radius: ts * 5.2,
      color: '#fbbf24',
      intensity: 1.05,
      flickerAmp: 0.06
    });

    world.structures.forEach((st) => {
      const bw = st.w * ts;
      const bh = st.h * ts;
      const bx = st.x * ts;
      const by = (st.y - st.h + 1) * ts;
      if (bx + bw < vb.minX || bx > vb.maxX) return;

      drawStructure(ctx, st.defId, bx, by, bw, bh, {
        dir: st.dir,
        isOpen: st.isOpen,
        time
      });

      if (session.selectedStructId === st.uid) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.2;
        ctx.strokeRect(bx - 1, by - 1, bw + 2, bh + 2);
      }

      if (st.hp < st.maxHp) {
        const r = st.hp / Math.max(1, st.maxHp);
        drawHpBar(ctx, bx + 2, by - 8, bw - 4, 5, r, r > 0.5 ? '#22c55e' : (r > 0.25 ? '#eab308' : '#ef4444'));
      }

      if (st.defId === 'torch_post' || st.defId === 'mine_shaft' || st.defId === 'house_cottage') {
        activeLights.push({
          x: bx + bw * 0.5,
          y: by + bh * 0.4,
          radius: (st.defId === 'torch_post' ? 4.8 : 3.6) * ts,
          color: st.defId === 'mine_shaft' ? '#fde047' : '#fb923c',
          intensity: 0.95,
          flickerAmp: st.defId === 'torch_post' ? 0.1 : 0.04,
          additive: st.defId === 'torch_post' ? 0.35 : 0.1
        });
      }
    });

    // 4. Luźny blok w trakcie chwytu / dokowania
    if (session.grab && session.grab.kind === 'block' && session.grab.block) {
      const gb = session.grab.block;
      const bw = gb.w * ts;
      const bh = gb.h * ts;

      // Podgląd dokładnego pola, do którego klocek zaraz wskoczy
      if (session.grab.snapTarget) {
        const sn = session.grab.snapTarget;
        const sx = sn.x * ts;
        const sy = (sn.y - gb.h + 1) * ts;
        ctx.save();
        ctx.strokeStyle = '#34d399';
        ctx.fillStyle = 'rgba(52, 211, 153, 0.2)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([6, 4]);
        ctx.fillRect(sx, sy, bw, bh);
        ctx.strokeRect(sx, sy, bw, bh);
        ctx.restore();
      }

      // Sam chwycony obiekt
      ctx.save();
      ctx.translate(gb.px * ts + bw * 0.5, gb.py * ts + bh * 0.5);
      ctx.rotate(gb.angle || 0);
      drawStructure(ctx, gb.defId, -bw * 0.5, -bh * 0.5, bw, bh, { dir: gb.dir, time });
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.strokeRect(-bw * 0.5, -bh * 0.5, bw, bh);
      ctx.restore();
    }

    // 5. Jednostki gracza i wrogowie
    for (let i = 0; i < session.units.length; i++) {
      const u = session.units[i];
      if (!u || u.hp <= 0) continue;
      drawUnit(ctx, u, time, session.selectedUnitId === u.id);
    }
    for (let i = 0; i < defense.enemies.length; i++) {
      const e = defense.enemies[i];
      if (!e || e.hp <= 0) continue;
      drawEnemy(ctx, e, time);
    }

    // 6. Strzały i pociski
    for (let i = 0; i < defense.projectiles.length; i++) {
      const p = defense.projectiles[i];
      const px = p.x * ts;
      const py = p.y * ts;
      const ang = Math.atan2(p.vy, p.vx);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.strokeStyle = p.color || '#fef08a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(6, 0);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(4, -1.2, 3, 2.4);
      ctx.restore();
    }

    // 7. Podgląd stawianego budynku pod kursorem (PRAWDZIWY KSZTAŁT!) lub zaznaczenie kopania
    if (pointer && pointer.inside && !isWave) {
      if (session.tool === 'build' && session.selectedBlockDef) {
        const def = session.selectedBlockDef;
        const gx = Math.floor(pointer.worldX);
        const gy = Math.floor(pointer.worldY);
        const canPlace = helpers.canPlaceHere ? helpers.canPlaceHere(gx, gy) : false;
        const bw = def.w * ts;
        const bh = def.h * ts;
        const bx = gx * ts;
        const by = (gy - def.h + 1) * ts;

        drawStructure(ctx, def.id, bx, by, bw, bh, {
          dir: session.buildDir,
          time,
          isGhost: true,
          ghostAlpha: canPlace ? 0.78 : 0.45
        });

        ctx.strokeStyle = canPlace ? '#34d399' : '#f87171';
        ctx.fillStyle = canPlace ? 'rgba(52, 211, 153, 0.14)' : 'rgba(239, 68, 68, 0.24)';
        ctx.lineWidth = 2;
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeRect(bx, by, bw, bh);
      } else if (session.tool === 'dig' && pointer.digDragging) {
        const x1 = Math.min(pointer.digStartX, Math.floor(pointer.worldX));
        const x2 = Math.max(pointer.digStartX, Math.floor(pointer.worldX));
        const y1 = Math.min(pointer.digStartY, Math.floor(pointer.worldY));
        const y2 = Math.max(pointer.digStartY, Math.floor(pointer.worldY));
        ctx.fillStyle = 'rgba(251, 191, 36, 0.24)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.fillRect(x1 * ts, y1 * ts, (x2 - x1 + 1) * ts, (y2 - y1 + 1) * ts);
        ctx.strokeRect(x1 * ts, y1 * ts, (x2 - x1 + 1) * ts, (y2 - y1 + 1) * ts);
      }
    }

    // 8. Linia sprężyny podczas chwytu
    if (session.grab && session.grab.active && pointer) {
      ctx.save();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(session.grab.anchorX * ts, session.grab.anchorY * ts);
      ctx.lineTo(pointer.worldX * ts, pointer.worldY * ts);
      ctx.stroke();
      ctx.restore();
    }

    // 9. System cząsteczek z GameEngine.Particles (drzazgi, iskry, tekst obrażeń)
    if (particles && typeof particles.render === 'function') {
      particles.render(ctx);
    }

    if (camera) camera.reset(ctx);

    // 10. Dynamiczne oświetlenie z GameEngine.Lighting2D (w przestrzeni ekranu)
    if (lighting && typeof lighting.render === 'function') {
      lighting.clear();
      lighting.setAmbient(isWave ? '#1c0f24' : '#0f1c34', isWave ? 0.44 : 0.13);
      for (let i = 0; i < activeLights.length; i++) {
        lighting.addLight(activeLights[i]);
      }
      lighting.render(ctx, { dt, camera });
    }
  }

  window.KoloniaGrafika = Object.freeze({
    TILE_SIZE,
    TILES,
    FOG,
    renderIconSvg,
    drawStructure,
    getStructureThumbnail,
    renderScene
  });
})();
