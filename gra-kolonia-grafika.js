/* ==========================================================================
   MECEPY GRY — Średniowieczna Kolonia Króla: Moduł Grafiki i Renderera 2D
   Plik: gra-kolonia-grafika.js (17 Budowli/Mostów/Tartak, 12/15 Klas)
   Wykorzystuje GameEngine v2.0: Canvas (createOffscreen, drawRoundedRect,
   drawBar), Camera, Lighting2D, Particles, Math2D.
   Zero emoji · 100% Canvas 2D + wektorowe SVG UI
   Eksport globalny: window.KoloniaGrafika
   ========================================================================== */
(function () {
  'use strict';

  const TILE_SIZE = 24;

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
        bg: 'rgba(9, 13, 22, 0.88)',
        fill: fillColor,
        border: 'rgba(255,255,255,0.22)',
        radius: 2
      });
      return;
    }
    ctx.fillStyle = 'rgba(9, 13, 22, 0.88)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fillColor;
    ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * clamp(ratio, 0, 1)), Math.max(1, h - 2));
  }

  // =========================================================================
  // 1. WEKTOROWE IKONY SVG DO PASKA ZASOBÓW, NARZĘDZI I ROZKAZÓW (ZERO EMOJI)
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
    rotate:   '<polyline points="20 4 20 10 14 10" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M18.8 14.5A7.5 7.5 0 1 1 17 7.3L20 10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    trash:    '<polyline points="4 6 20 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M7 6l1 13h8l1-13M10 6V4h4v2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    wrench:   '<path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.9L4 17l3 3 4.8-4.8a4.5 4.5 0 0 0 5.9-5.9l-2.4 2.4-3-3 2.4-2.4Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    save:     '<path d="M5 4h11l3 3v13H5V4Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><rect x="8" y="4" width="7" height="5" stroke="currentColor" stroke-width="1.5"/><rect x="8" y="13" width="8" height="7" stroke="currentColor" stroke-width="1.5"/>',
    upload:   '<path d="M12 16V4m0 0l-4 4m4-4l4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    book:     '<path d="M4 19a2.5 2.5 0 0 1 2.5-2.5H20V4H6.5A2.5 2.5 0 0 0 4 6.5V19Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M4 19a2.5 2.5 0 0 0 2.5 2.5H20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    shield:   '<path d="M12 3l7.5 3v5.5c0 4.6-3.1 8-7.5 9.5-4.4-1.5-7.5-4.9-7.5-9.5V6L12 3Z" fill="#38bdf8" fill-opacity="0.2" stroke="#38bdf8" stroke-width="1.9" stroke-linejoin="round"/>',
    music:    '<path d="M9 18V5l12-2v13" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="18" r="3" stroke="currentColor" stroke-width="1.9"/><circle cx="18" cy="16" r="3" stroke="currentColor" stroke-width="1.9"/>',
    skip:     '<polygon points="5,5 15,12 5,19" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><line x1="19" y1="5" x2="19" y2="19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    flag:     '<path d="M5 21V4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M5 5h12l-2.6 4.2L17 13.5H5" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    anchor:   '<circle cx="12" cy="6" r="2.2" stroke="currentColor" stroke-width="1.8"/><path d="M12 8.2V20M7 11h10M5.5 15.5a6.5 6.5 0 0 0 13 0" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    home:     '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-9Z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.5 21v-6h5v6" stroke="currentColor" stroke-width="1.8"/>',
    upgrade:  '<path d="M12 19V5m0 0l-5 5m5-5l5 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><line x1="6" y1="20" x2="18" y2="20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    auto:     '<circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.8"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    eye:      '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>',
    list:     '<line x1="8" y1="6" x2="20" y2="6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><line x1="8" y1="12" x2="20" y2="12" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><line x1="8" y1="18" x2="20" y2="18" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="4.5" cy="6" r="1.2" fill="currentColor"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor"/><circle cx="4.5" cy="18" r="1.2" fill="currentColor"/>',
    lock:     '<rect x="5" y="11" width="14" height="10" rx="2" stroke="currentColor" stroke-width="1.9"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11" stroke="currentColor" stroke-width="1.9"/>'
  });

  function renderIconSvg(name, size = 16) {
    const s = Math.max(12, Math.min(36, Number(size) || 16));
    const p = SVG_PATHS[name] || SVG_PATHS.crown;
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${p}</svg>`;
  }

  // =========================================================================
  // 2. CACHE PROCEDURALNYCH TEKSTUR KAFELKÓW (24×24px, GameEngine.Canvas)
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
        g.fillStyle = '#5c3c24';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#4a2f1b';
        g.fillRect(3 + (seed % 5), 11, 5, 3);
        g.fillRect(13, 16, 6, 4);
        g.fillStyle = '#714a2d';
        g.fillRect(9, 12, 4, 3);

        const grd = g.createLinearGradient(0, 0, 0, 8);
        grd.addColorStop(0, '#4ade80');
        grd.addColorStop(0.55, '#22c55e');
        grd.addColorStop(1, '#15803d');
        g.fillStyle = grd;
        g.fillRect(0, 0, w, 6.5);
        g.fillStyle = '#15803d';
        for (let x = 0; x < w; x += 4) {
          const drop = 1.5 + ((x * 5 + seed) % 3);
          g.fillRect(x, 6, 3.5, drop);
        }
        g.fillStyle = '#86efac';
        g.fillRect(2 + (seed % 5), 1, 3, 1.5);
        g.fillRect(13 + (seed % 4), 1.5, 3, 1.5);
      } else if (tileId === TILES.DIRT) {
        g.fillStyle = '#5c3c24';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#492d19';
        g.fillRect((seed % 9) + 1, 3, 6, 4);
        g.fillRect(12, 15, 7, 4);
        g.fillStyle = '#734b2e';
        g.fillRect(5, 11, 5, 3);
        g.fillRect(16, 6, 4, 3);
        g.fillStyle = '#78716c';
        g.fillRect(3 + (seed % 11), 17, 3, 2);
      } else if (tileId === TILES.STONE || tileId === TILES.ORE_IRON || tileId === TILES.ORE_GOLD) {
        g.fillStyle = '#475569';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#334155';
        g.fillRect(0, h - 4, w, 4);
        g.fillRect(w - 3.5, 0, 3.5, h);
        g.fillStyle = '#64748b';
        g.fillRect(1.5, 1.5, 10, 3);
        g.fillRect(11, 10, 9, 3);
        g.strokeStyle = '#1e293b';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(3, 8); g.lineTo(10, 10); g.lineTo(14, 7);
        g.moveTo(14, 17); g.lineTo(21, 19);
        g.stroke();

        if (tileId === TILES.ORE_IRON) {
          const pts = [[4, 5, 6, 4], [13, 6, 5, 4], [7, 14, 6, 5], [16, 15, 4, 4]];
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            g.fillStyle = '#0284c7';
            g.fillRect(p[0], p[1], p[2], p[3]);
            g.fillStyle = '#7dd3fc';
            g.fillRect(p[0] + 1, p[1] + 1, p[2] - 2, 1.5);
          }
        } else if (tileId === TILES.ORE_GOLD) {
          const pts = [[3, 5, 6, 4], [14, 4, 6, 5], [8, 13, 6, 5], [16, 16, 5, 4]];
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            g.fillStyle = '#d97706';
            g.fillRect(p[0], p[1], p[2], p[3]);
            g.fillStyle = '#fde047';
            g.fillRect(p[0] + 1, p[1] + 1, p[2] - 2, 2);
            g.fillStyle = '#ffffff';
            g.fillRect(p[0] + 1.5, p[1] + 1, 1.5, 1.5);
          }
        }
      } else if (tileId === TILES.BEDROCK) {
        g.fillStyle = '#0f172a';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#1e293b';
        g.fillRect(2, 3, 8, 5);
        g.fillRect(12, 12, 8, 6);
        g.fillStyle = '#020617';
        g.fillRect(0, 9, w, 2);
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
  // 3. SZCZEGÓŁOWE RYSOWANIE 17 KONSTRUKCJI (W TYM TARTAK I MOSTY)
  // =========================================================================
  function drawStructure(ctx, defId, x, y, w, h, opts = {}) {
    const dir = opts.dir === -1 ? -1 : 1;
    const isOpen = Boolean(opts.isOpen);
    const time = Number(opts.time) || 0;
    const isGhost = Boolean(opts.isGhost);
    const level = Math.max(1, Number(opts.level) || 1);

    ctx.save();
    if (isGhost) ctx.globalAlpha = opts.ghostAlpha !== undefined ? opts.ghostAlpha : 0.72;

    switch (defId) {
      // --- MOST DREWNIANY GRACZA ---
      case 'bridge_wood': {
        ctx.strokeStyle = level >= 2 ? '#cbd5e1' : '#d99b52';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x + 1, y - 4);
        ctx.lineTo(x + w - 1, y - 4);
        ctx.stroke();

        ctx.fillStyle = '#7c4a21';
        ctx.fillRect(x + 2, y - 5, 2.2, 6);
        ctx.fillRect(x + w - 4.2, y - 5, 2.2, 6);

        ctx.fillStyle = '#a16227';
        ctx.fillRect(x, y, w, 6.5);
        ctx.fillStyle = level >= 2 ? '#e2e8f0' : '#d99b52';
        ctx.fillRect(x, y, w, 2);

        ctx.strokeStyle = '#45220a';
        ctx.lineWidth = 1;
        for (let px = x + 6; px < x + w; px += 6) {
          ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px, y + 6.5); ctx.stroke();
        }
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 6);

        ctx.fillStyle = level >= 2 ? '#475569' : '#5c3114';
        ctx.fillRect(x, y + 6.5, w, 3);
        ctx.strokeStyle = '#5c3114';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 2, y + 9); ctx.lineTo(x + 8, y + 14);
        ctx.moveTo(x + w - 2, y + 9); ctx.lineTo(x + w - 8, y + 14);
        ctx.stroke();
        break;
      }

      // --- MOST OBLĘŻNICZY WROGA ---
      case 'enemy_bridge': {
        ctx.fillStyle = '#3f1d0b';
        ctx.fillRect(x, y, w, 7.5);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(x, y, w, 2.4);

        ctx.fillStyle = '#b91c1c';
        ctx.fillRect(x + 3, y, 2.6, 7.5);
        ctx.fillRect(x + w - 5.6, y, 2.6, 7.5);

        ctx.fillStyle = '#291509';
        ctx.fillRect(x + 2, y + 7.5, 3, h - 7.5);
        ctx.fillRect(x + w - 5, y + 7.5, 3, h - 7.5);

        ctx.strokeStyle = '#1c0f08';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 7);
        break;
      }

      case 'stairs_wood': {
        ctx.save();
        if (dir === -1) { ctx.translate(x + w, y); ctx.scale(-1, 1); x = 0; y = 0; }
        ctx.fillStyle = '#6b3e1b';
        ctx.beginPath();
        ctx.moveTo(x + 1, y + h); ctx.lineTo(x + w - 1, y + 4); ctx.lineTo(x + w - 1, y + h);
        ctx.closePath(); ctx.fill();

        const steps = 4;
        const sw = w / steps;
        const sh = h / steps;
        for (let i = 0; i < steps; i++) {
          const sx = x + i * sw;
          const sy = y + h - (i + 1) * sh;
          ctx.fillStyle = '#7c4a21';
          ctx.fillRect(sx, sy + 2.5, sw + 0.8, h - (sy - y) - 2.5);
          ctx.fillStyle = '#c08442';
          ctx.fillRect(sx - 0.5, sy, sw + 1.5, 3.6);
          ctx.strokeStyle = '#43250e';
          ctx.lineWidth = 0.8;
          ctx.strokeRect(sx, sy + 0.4, sw + 0.5, 3.2);
        }
        ctx.strokeStyle = '#d99b52';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 2, y + h - 7); ctx.lineTo(x + w - 2, y - 4);
        ctx.stroke();
        ctx.strokeStyle = '#854d1e';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x + 4, y + h - 6); ctx.lineTo(x + 4, y + h - 1);
        ctx.moveTo(x + w - 3, y - 3); ctx.lineTo(x + w - 3, y + 4);
        ctx.stroke();
        ctx.restore();
        break;
      }

      case 'stairs_stone': {
        ctx.save();
        if (dir === -1) { ctx.translate(x + w, y); ctx.scale(-1, 1); x = 0; y = 0; }
        const steps = 4;
        const sw = w / steps;
        const sh = h / steps;
        for (let i = 0; i < steps; i++) {
          const sx = x + i * sw;
          const sy = y + h - (i + 1) * sh;
          ctx.fillStyle = '#475569';
          ctx.fillRect(sx, sy + 2.5, sw + 0.8, h - (sy - y) - 2.5);
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(sx - 0.5, sy, sw + 1.5, 4);
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(sx, sy + 0.4, sw, 1.3);
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 0.8;
          ctx.strokeRect(sx, sy + 0.4, sw + 0.5, 3.6);
        }
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x + 3, y + h - 7); ctx.lineTo(x + w - 2, y - 4);
        ctx.stroke();
        ctx.restore();
        break;
      }

      case 'wall_wood': {
        const logs = 4;
        const lw = (w - 2) / logs;
        for (let i = 0; i < logs; i++) {
          const lx = x + 1 + i * lw;
          const topOff = (i % 2 === 0) ? 0 : 2.5;
          ctx.fillStyle = '#9a5b25';
          ctx.beginPath();
          ctx.moveTo(lx + 0.4, y + 7 + topOff);
          ctx.lineTo(lx + lw * 0.5, y + topOff);
          ctx.lineTo(lx + lw - 0.4, y + 7 + topOff);
          ctx.lineTo(lx + lw - 0.4, y + h);
          ctx.lineTo(lx + 0.4, y + h);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#c27c3d';
          ctx.fillRect(lx + 1, y + 6 + topOff, 1.8, h - 6 - topOff);
          ctx.strokeStyle = '#45220a';
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
        ctx.fillStyle = level >= 2 ? '#475569' : '#5c3114';
        ctx.fillRect(x + 0.5, y + h * 0.30, w - 1, 4);
        ctx.fillRect(x + 0.5, y + h * 0.72, w - 1, 4);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(x + 3, y + h * 0.30 + 1, 2, 2);
        ctx.fillRect(x + w - 5, y + h * 0.30 + 1, 2, 2);
        break;
      }

      case 'wall_stone': {
        ctx.fillStyle = level >= 2 ? '#94a3b8' : '#64748b';
        ctx.fillRect(x + 1, y - 4, w * 0.34, 5);
        ctx.fillRect(x + w * 0.66 - 1, y - 4, w * 0.34, 5);
        ctx.fillStyle = level >= 3 ? '#fde68a' : '#cbd5e1';
        ctx.fillRect(x + 1, y - 4, w * 0.34, 1.8);
        ctx.fillRect(x + w * 0.66 - 1, y - 4, w * 0.34, 1.8);

        ctx.fillStyle = '#475569';
        ctx.fillRect(x + 0.5, y + 0.5, w - 1, h - 0.5);

        const rows = Math.max(4, Math.round(h / 9));
        const rh = (h - 1) / rows;
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1;
        for (let r = 0; r < rows; r++) {
          const ry = y + 0.5 + r * rh;
          ctx.fillStyle = r % 2 === 0 ? '#64748b' : '#526277';
          ctx.fillRect(x + 1.5, ry + 0.8, w - 3, rh - 1.4);
          ctx.fillStyle = 'rgba(226, 232, 240, 0.22)';
          ctx.fillRect(x + 1.5, ry + 0.8, w - 3, 1.4);
          ctx.beginPath();
          ctx.moveTo(x + 0.5, ry); ctx.lineTo(x + w - 0.5, ry);
          const midX = r % 2 === 0 ? x + w * 0.52 : x + w * 0.32;
          ctx.moveTo(midX, ry); ctx.lineTo(midX, ry + rh);
          ctx.stroke();
        }
        ctx.strokeStyle = level >= 3 ? '#fbbf24' : '#0f172a';
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 0.5);
        break;
      }

      case 'gate_wood': {
        ctx.fillStyle = '#475569';
        ctx.fillRect(x + 0.5, y, w - 1, h);
        ctx.fillStyle = '#334155';
        ctx.fillRect(x + 1, y + 2, 4, h - 2);
        ctx.fillRect(x + w - 5, y + 2, 4, h - 2);
        ctx.fillStyle = level >= 2 ? '#fde68a' : '#94a3b8';
        ctx.fillRect(x + 0.5, y, w - 1, 3.5);

        ctx.fillStyle = '#090d16';
        roundedRect(ctx, x + 5, y + 5, w - 10, h - 5, 6);
        ctx.fill();

        const grateH = isOpen ? Math.max(5, h * 0.22) : (h - 6);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(x + 5, y + 5, w - 10, grateH);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.3;
        for (let gx = x + 7.5; gx < x + w - 6; gx += 4) {
          ctx.beginPath(); ctx.moveTo(gx, y + 5); ctx.lineTo(gx, y + 5 + grateH); ctx.stroke();
        }
        for (let gy = y + 10; gy < y + 5 + grateH; gy += 7) {
          ctx.beginPath(); ctx.moveTo(x + 5, gy); ctx.lineTo(x + w - 5, gy); ctx.stroke();
        }
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 0.5);
        break;
      }

      case 'tower_archer': {
        const roofH = Math.round(h * 0.27);
        const bodyY = y + roofH;
        const bodyH = h - roofH;

        ctx.fillStyle = '#475569';
        ctx.fillRect(x + 4, bodyY, w - 8, bodyH);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(x + 5, bodyY + 2, 6, bodyH - 3);
        ctx.strokeStyle = level >= 3 ? '#fbbf24' : '#1e293b';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x + 4, bodyY, w - 8, bodyH);

        ctx.fillStyle = '#78350f';
        ctx.fillRect(x + 1, bodyY - 2, w - 2, 6);
        ctx.fillStyle = '#92400e';
        ctx.fillRect(x + 2, bodyY - 6, 8, 5);
        ctx.fillRect(x + w - 10, bodyY - 6, 8, 5);

        ctx.fillStyle = '#090d16';
        ctx.fillRect(x + w * 0.5 - 3, bodyY + 10, 6, 13);
        ctx.fillRect(x + w * 0.5 - 2.5, bodyY + 30, 5, 11);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(x + w * 0.5 - 1.5, bodyY + 12, 3, 4);

        ctx.fillStyle = level >= 2 ? '#b91c1c' : '#991b1b';
        ctx.beginPath();
        ctx.moveTo(x - 2, bodyY - 2); ctx.lineTo(x + w * 0.5, y - 3); ctx.lineTo(x + w + 2, bodyY - 2);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = level >= 2 ? '#fde68a' : '#fca5a5';
        ctx.lineWidth = 1.1; ctx.stroke();

        const wave = Math.sin(time * 5 + x * 0.1) * 2;
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5, y - 3); ctx.lineTo(x + w * 0.5, y - 14);
        ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5, y - 14);
        ctx.lineTo(x + w * 0.5 + 11, y - 11 + wave * 0.4);
        ctx.lineTo(x + w * 0.5, y - 8);
        ctx.closePath(); ctx.fill();
        break;
      }

      // --- TARTAK (PRODUKCJA DREWNA ZA ZŁOTO) ---
      case 'sawmill': {
        const roofH = Math.round(h * 0.34);
        const bodyY = y + roofH;
        const bodyH = h - roofH;

        ctx.fillStyle = '#5c3114';
        ctx.fillRect(x + 4, bodyY, 4.5, bodyH);
        ctx.fillRect(x + w - 8.5, bodyY, 4.5, bodyH);
        ctx.fillRect(x + 3, y + h - 4, w - 6, 4);

        const logs = [[x + 12, y + h - 7], [x + 19, y + h - 7], [x + 26, y + h - 7], [x + 15.5, y + h - 13], [x + 22.5, y + h - 13]];
        for (let i = 0; i < logs.length; i++) {
          ctx.fillStyle = '#92400e';
          ctx.beginPath(); ctx.arc(logs[i][0], logs[i][1], 3.4, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fde68a';
          ctx.beginPath(); ctx.arc(logs[i][0], logs[i][1], 1.7, 0, Math.PI * 2); ctx.fill();
        }

        const sx = x + w - 21;
        const sy = y + h - 13;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(time * (level >= 2 ? 7.5 : 5.2));
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath(); ctx.arc(0, 0, 7.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.4;
        for (let a = 0; a < 8; a++) {
          const ang = (a * Math.PI) / 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * 5, Math.sin(ang) * 5);
          ctx.lineTo(Math.cos(ang) * 8.8, Math.sin(ang) * 8.8);
          ctx.stroke();
        }
        ctx.fillStyle = '#1e293b';
        ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        ctx.fillStyle = '#78350f';
        ctx.fillRect(x + w - 31, y + h - 12, 20, 8);

        ctx.fillStyle = level >= 2 ? '#78350f' : '#92400e';
        ctx.beginPath();
        ctx.moveTo(x - 1, bodyY + 2);
        ctx.lineTo(x + w * 0.5, y + 1);
        ctx.lineTo(x + w + 1, bodyY + 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = level >= 3 ? '#fde68a' : '#d97706';
        ctx.lineWidth = 1.3;
        ctx.stroke();
        break;
      }

      case 'house_cottage': {
        const roofH = Math.round(h * 0.44);
        const wallY = y + roofH;
        const wallH = h - roofH;

        ctx.fillStyle = '#475569';
        ctx.fillRect(x + w * 0.72, y + 2, 8, roofH);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(x + w * 0.72 - 1, y + 1, 10, 3);

        ctx.fillStyle = '#e2d5be';
        ctx.fillRect(x + 4, wallY, w - 8, wallH);
        ctx.fillStyle = '#6b3e1b';
        ctx.fillRect(x + 4, wallY, w - 8, 3);
        ctx.fillRect(x + 4, wallY + wallH - 3, w - 8, 3);
        ctx.fillRect(x + 4, wallY, 4, wallH);
        ctx.fillRect(x + w - 8, wallY, 4, wallH);
        ctx.fillRect(x + w * 0.5 - 1.5, wallY, 3, wallH);

        ctx.fillStyle = '#78350f';
        roundedRect(ctx, x + 11, wallY + wallH - 18, 12, 18, 4);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(x + 20, wallY + wallH - 9, 2, 2);

        ctx.fillStyle = '#fde047';
        ctx.fillRect(x + w - 24, wallY + 6, 11, 10);
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x + w - 24, wallY + 6, 11, 10);
        ctx.beginPath();
        ctx.moveTo(x + w - 18.5, wallY + 6); ctx.lineTo(x + w - 18.5, wallY + 16);
        ctx.moveTo(x + w - 24, wallY + 11); ctx.lineTo(x + w - 13, wallY + 11);
        ctx.stroke();

        ctx.fillStyle = '#b45309';
        ctx.beginPath();
        ctx.moveTo(x - 2, wallY + 2); ctx.lineTo(x + w * 0.5, y + 1); ctx.lineTo(x + w + 2, wallY + 2);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#fed7aa';
        ctx.lineWidth = 1.2; ctx.stroke();
        break;
      }

      case 'farm_wheat': {
        ctx.fillStyle = '#45240e';
        ctx.fillRect(x + 1, y + h - 6, w - 2, 6);
        ctx.fillStyle = '#5c3114';
        ctx.fillRect(x + 2, y + h - 5, w - 4, 2.5);

        ctx.fillStyle = '#7c4a21';
        ctx.fillRect(x + 3, y + h - 13, 2.5, 8);
        ctx.fillRect(x + w * 0.5 - 1.2, y + h - 13, 2.5, 8);
        ctx.fillRect(x + w - 5.5, y + h - 13, 2.5, 8);
        ctx.fillRect(x + 2, y + h - 11, w - 4, 2);

        const stalks = Math.max(8, Math.floor(w / 6));
        for (let i = 0; i < stalks; i++) {
          const sx = x + 4 + (i * (w - 8)) / (stalks - 1);
          const sway = Math.sin(time * 2.6 + i * 0.7) * 2;
          ctx.strokeStyle = '#ca8a04';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sx, y + h - 5);
          ctx.quadraticCurveTo(sx + sway * 0.5, y + h * 0.45, sx + sway, y + 4);
          ctx.stroke();

          ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#fbbf24';
          ctx.beginPath();
          ctx.ellipse(sx + sway, y + 5, 2, 4.2, 0.15 * sway, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'mine_shaft': {
        ctx.fillStyle = '#5c3114';
        ctx.fillRect(x + 2.5, y, 3.2, h);
        ctx.fillRect(x + w - 5.7, y, 3.2, h);

        ctx.fillStyle = '#c08442';
        for (let ry = y + 3; ry < y + h - 1; ry += 5.5) {
          ctx.fillRect(x + 5, ry, w - 10, 2.2);
        }
        if (Math.round(y / TILE_SIZE) % 4 === 0) {
          ctx.fillStyle = '#fde047';
          ctx.fillRect(x + w - 8.5, y + 5, 3.5, 4.5);
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 0.8;
          ctx.strokeRect(x + w - 8.5, y + 5, 3.5, 4.5);
        }
        break;
      }

      case 'barracks': {
        const roofH = Math.round(h * 0.24);
        const bodyY = y + roofH;
        const bodyH = h - roofH;

        ctx.fillStyle = '#334155';
        ctx.fillRect(x + 2, bodyY, w - 4, bodyH);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 2, bodyY, w - 4, bodyH);

        ctx.fillStyle = '#475569';
        for (let bx = x + 2; bx < x + w - 6; bx += 13) ctx.fillRect(bx, bodyY - 7, 8, 7);

        ctx.fillStyle = '#0f172a';
        roundedRect(ctx, x + w * 0.5 - 11, bodyY + bodyH - 24, 22, 24, 8);
        ctx.fill();

        ctx.fillStyle = '#1d4ed8';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5, bodyY + 6);
        ctx.lineTo(x + w * 0.5 + 9, bodyY + 10);
        ctx.lineTo(x + w * 0.5 + 7, bodyY + 21);
        ctx.lineTo(x + w * 0.5, bodyY + 25);
        ctx.lineTo(x + w * 0.5 - 7, bodyY + 21);
        ctx.lineTo(x + w * 0.5 - 9, bodyY + 10);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.3; ctx.stroke();

        ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(x + w - 10, bodyY - 7); ctx.lineTo(x + w - 10, y - 4); ctx.stroke();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(x + w - 10, y - 3); ctx.lineTo(x + w + 5, y + 1); ctx.lineTo(x + w - 10, y + 6);
        ctx.closePath(); ctx.fill();
        break;
      }

      case 'torch_post': {
        ctx.fillStyle = '#334155';
        ctx.fillRect(x + w * 0.5 - 2, y + 9, 4, h - 9);
        ctx.fillStyle = '#475569';
        ctx.fillRect(x + w * 0.5 - 5.5, y + h - 3.5, 11, 3.5);
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5 - 5.5, y + 7.5); ctx.lineTo(x + w * 0.5 + 5.5, y + 7.5);
        ctx.lineTo(x + w * 0.5 + 3.5, y + 12.5); ctx.lineTo(x + w * 0.5 - 3.5, y + 12.5);
        ctx.closePath(); ctx.fill();

        const flick = Math.sin(time * 11 + x) * 1.4;
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5 - 4.5, y + 8.5);
        ctx.quadraticCurveTo(x + w * 0.5 + flick, y - 2, x + w * 0.5 + 4.5, y + 8.5);
        ctx.closePath(); ctx.fill();

        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5 - 2.4, y + 8.5);
        ctx.quadraticCurveTo(x + w * 0.5 - flick * 0.5, y + 1.5, x + w * 0.5 + 2.4, y + 8.5);
        ctx.closePath(); ctx.fill();
        break;
      }

      case 'spikes': {
        ctx.save();
        if (dir === -1) { ctx.translate(x + w, y); ctx.scale(-1, 1); x = 0; y = 0; }
        ctx.fillStyle = '#5c3114';
        ctx.fillRect(x + 1, y + h - 5, w - 2, 5);
        const pos = [x + 4, x + w * 0.42, x + w * 0.72];
        for (let i = 0; i < pos.length; i++) {
          const px = pos[i];
          ctx.strokeStyle = '#92400e';
          ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.moveTo(px, y + h - 4); ctx.lineTo(px + 6.5, y + 6.5); ctx.stroke();
          ctx.fillStyle = '#e2e8f0';
          ctx.beginPath();
          ctx.moveTo(px + 4.5, y + 9); ctx.lineTo(px + 9, y + 4); ctx.lineTo(px + 7.8, y + 10);
          ctx.closePath(); ctx.fill();
        }
        ctx.restore();
        break;
      }

      case 'trap_mine_saper': {
        ctx.fillStyle = '#334155';
        roundedRect(ctx, x + 3, y + h - 7.5, w - 6, 7.5, 3);
        ctx.fill();
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = '#1e293b';
        ctx.beginPath(); ctx.arc(x + w * 0.5, y + h - 7.5, 6, Math.PI, 0); ctx.fill(); ctx.stroke();
        const pulse = 0.55 + 0.45 * Math.sin(time * 7);
        ctx.fillStyle = `rgba(239, 68, 68, ${pulse.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(x + w * 0.5, y + h - 10.5, 2.5, 0, Math.PI * 2); ctx.fill();
        break;
      }

      case 'decor_king_statue': {
        ctx.fillStyle = '#64748b';
        ctx.fillRect(x + 3, y + h - 13, w - 6, 13);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(x + 1.5, y + h - 15, w - 3, 3);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(x + w * 0.5 - 4.5, y + 12, 9, h - 27);
        ctx.beginPath(); ctx.arc(x + w * 0.5, y + 8.5, 4.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5 - 4, y + 5.5); ctx.lineTo(x + w * 0.5 - 2.5, y + 1);
        ctx.lineTo(x + w * 0.5, y + 4); ctx.lineTo(x + w * 0.5 + 2.5, y + 1);
        ctx.lineTo(x + w * 0.5 + 4, y + 5.5); ctx.closePath(); ctx.fill();
        break;
      }

      default: {
        ctx.fillStyle = '#475569';
        roundedRect(ctx, x + 2, y + 2, w - 4, h - 4, 4);
        ctx.fill();
        ctx.strokeStyle = '#94a3b8'; ctx.stroke();
        break;
      }
    }

    ctx.restore();
  }

  // =========================================================================
  // 4. RYSOWANIE 12 KLAS GRACZA ORAZ 15 KLAS WROGÓW / POJAZDÓW OBLĘŻNICZYCH
  // =========================================================================
  function drawWaterRipples(ctx, cx, surfY, time, phase) {
    const r1 = 10 + Math.sin(time * 4.5 + phase) * 2.5;
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - r1, surfY);
    ctx.quadraticCurveTo(cx, surfY - 2, cx + r1, surfY);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
    ctx.beginPath();
    ctx.moveTo(cx - r1 * 0.7, surfY + 3.5);
    ctx.lineTo(cx + r1 * 0.7, surfY + 3.5);
    ctx.stroke();
  }

  function drawUnitSpriteCore(ctx, role, face, isMoving, isSwimming, time, seedId, level = 1) {
    let tunic = '#3b82f6';
    let trim = '#93c5fd';
    let hat = '#78350f';
    if (role === 'worker') { tunic = '#0284c7'; trim = '#bae6fd'; hat = '#92400e'; }
    else if (role === 'farmer') { tunic = '#16a34a'; trim = '#bbf7d0'; hat = '#eab308'; }
    else if (role === 'miner') { tunic = '#475569'; trim = '#fde047'; hat = '#64748b'; }
    else if (role === 'knight') { tunic = '#1d4ed8'; trim = '#fbbf24'; hat = '#cbd5e1'; }
    else if (role === 'archer') { tunic = '#15803d'; trim = '#fde68a'; hat = '#166534'; }
    else if (role === 'pikeman') { tunic = '#0369a1'; trim = '#e2e8f0'; hat = '#94a3b8'; }
    else if (role === 'crossbowman') { tunic = '#065f46'; trim = '#fde047'; hat = '#475569'; }
    else if (role === 'engineer') { tunic = '#0f766e'; trim = '#fb923c'; hat = '#334155'; }
    else if (role === 'paladin') { tunic = '#e2e8f0'; trim = '#fbbf24'; hat = '#fef08a'; }
    else if (role === 'cannoneer') { tunic = '#7f1d1d'; trim = '#fbbf24'; hat = '#1e293b'; }
    else if (role === 'merc_berserker') { tunic = '#b91c1c'; trim = '#fde047'; hat = '#1e293b'; }
    else if (role === 'merc_crossbow') { tunic = '#7c3aed'; trim = '#fbbf24'; hat = '#334155'; }

    if (!isSwimming) {
      const step = isMoving ? Math.sin(time * 12 + seedId) * 3 : 0;
      ctx.strokeStyle = role === 'paladin' ? '#94a3b8' : '#1e293b';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-2.4, -8); ctx.lineTo(-2.8 - step, 0);
      ctx.moveTo(2.4, -8);  ctx.lineTo(2.8 + step, 0);
      ctx.stroke();
    }

    if (role === 'paladin' && !isSwimming) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, -16, 13.5, 0, Math.PI * 2); ctx.stroke();
    }

    ctx.fillStyle = tunic;
    roundedRect(ctx, -6, -19.5, 12, 12.5, 3);
    ctx.fill();
    ctx.strokeStyle = level >= 3 ? '#fef08a' : trim;
    ctx.lineWidth = level >= 3 || role === 'paladin' ? 1.6 : 1.2;
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.beginPath(); ctx.arc(0, -24.5, 5.2, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(face > 0 ? 1.5 : -3.4, -25.5, 1.7, 1.7);

    ctx.fillStyle = hat;
    if (role === 'farmer') {
      ctx.fillRect(-8.5, -28.8, 17, 2.4);
      ctx.fillRect(-4.5, -32.2, 9, 3.8);
    } else if (role === 'pikeman') {
      ctx.beginPath(); ctx.arc(0, -25.5, 5.5, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#cbd5e1'; ctx.fillRect(-8, -26.5, 16, 2);
    } else if (role === 'engineer') {
      ctx.beginPath(); ctx.arc(0, -25.5, 5.8, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#fb923c'; ctx.fillRect(-4.5, -28.5, 9, 2.5);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(-3.5, -28.2, 2.8, 1.8);
      ctx.fillRect(0.8, -28.2, 2.8, 1.8);
    } else if (role === 'paladin') {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.arc(0, -25.5, 6.0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath(); ctx.moveTo(0, -31.5); ctx.lineTo(-4 * face, -35.5); ctx.lineTo(3 * face, -32); ctx.closePath(); ctx.fill();
    } else if (role === 'cannoneer') {
      ctx.fillRect(-7.5, -28.8, 15, 2.5);
      ctx.fillRect(-5, -33.5, 10, 5);
      ctx.fillStyle = '#fbbf24'; ctx.fillRect(-2, -30.5, 4, 2);
    } else if (role === 'knight' || role === 'merc_berserker' || role === 'miner' || role === 'crossbowman') {
      ctx.beginPath(); ctx.arc(0, -25.5, 5.8, Math.PI, 0); ctx.fill();
      if (role === 'miner') {
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(face > 0 ? 2.5 : -5.5, -29.2, 3, 2.8);
      }
    } else {
      ctx.beginPath(); ctx.arc(0, -26, 5.5, Math.PI, 0); ctx.fill();
    }

    ctx.save();
    ctx.scale(face, 1);
    if (isSwimming) {
      const strokeAng = Math.sin(time * 9 + seedId) * 4;
      ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(4, -17); ctx.lineTo(10 + strokeAng, -16); ctx.stroke();
    } else if (role === 'knight' || role === 'merc_berserker') {
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = role === 'merc_berserker' ? 2.8 : 2.2;
      ctx.beginPath(); ctx.moveTo(5.5, -13); ctx.lineTo(13.5, -22); ctx.stroke();
      ctx.fillStyle = '#fbbf24'; ctx.fillRect(4.5, -16, 3.8, 5.8);
    } else if (role === 'paladin') {
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(5.5, -13); ctx.lineTo(14.5, -23); ctx.stroke();
      ctx.fillStyle = '#f8fafc'; roundedRect(ctx, 3, -18, 6, 11, 2); ctx.fill();
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.4; ctx.stroke();
    } else if (role === 'pikeman') {
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(-2, -10); ctx.lineTo(18, -22); ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.moveTo(15, -20); ctx.lineTo(22, -24.5); ctx.lineTo(17.5, -18.5); ctx.closePath(); ctx.fill();
    } else if (role === 'engineer') {
      ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(9.5, -14.5, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fb923c'; ctx.beginPath(); ctx.arc(10.5, -18.5, 2.0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-5, -12); ctx.lineTo(-9, -19); ctx.stroke();
    } else if (role === 'archer') {
      ctx.strokeStyle = '#d97706'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(6.5, -14, 6.5, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke();
    } else if (role === 'crossbowman' || role === 'merc_crossbow') {
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(3, -14); ctx.lineTo(13, -14); ctx.stroke();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(10, -19); ctx.lineTo(12.5, -14); ctx.lineTo(10, -9); ctx.stroke();
    } else if (role === 'cannoneer') {
      ctx.fillStyle = '#334155'; ctx.fillRect(3, -16.5, 13, 5);
      ctx.fillStyle = '#94a3b8'; ctx.fillRect(14, -17.2, 2.5, 6.4);
      ctx.fillStyle = '#fb923c'; ctx.beginPath(); ctx.arc(4, -17.5, 2, 0, Math.PI * 2); ctx.fill();
    } else if (role === 'farmer') {
      ctx.strokeStyle = '#a16207'; ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.moveTo(5, -10); ctx.lineTo(12.5, -19.5); ctx.stroke();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.arc(11.5, -18.5, 4.2, -Math.PI * 0.85, Math.PI * 0.15); ctx.stroke();
    } else if (role === 'miner') {
      ctx.strokeStyle = '#a16207'; ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.moveTo(5.5, -11); ctx.lineTo(12, -18.5); ctx.stroke();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(9.5, -20.5); ctx.lineTo(15.5, -15.5); ctx.stroke();
    } else if (role === 'worker') {
      ctx.strokeStyle = '#a16207'; ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.moveTo(5.5, -11); ctx.lineTo(12, -18); ctx.stroke();
      ctx.fillStyle = '#94a3b8'; ctx.fillRect(10, -20, 5, 3.6);
    }
    ctx.restore();
  }

  function drawUnit(ctx, u, time, isSelected) {
    const ts = TILE_SIZE;
    const cx = u.x * ts + ts * 0.5;
    const isSwimming = Boolean(u.inWater);
    const waterSurfY = u.y * ts + 4;
    const baseY = isSwimming ? (waterSurfY + 17) : ((u.y + 1) * ts);
    const isMoving = Math.abs(u.vx || 0) > 0.15;
    const bob = isSwimming
      ? Math.sin(time * 4.8 + u.id) * 1.8
      : (u.falling ? 0 : (isMoving ? Math.abs(Math.sin(time * 11 + u.id)) * 2.2 : Math.sin(time * 2.5 + u.id) * 0.5));
    const face = u.facing === -1 ? -1 : 1;

    ctx.save();
    ctx.translate(cx, baseY - bob);

    if (isSelected) {
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, -14, 14, 18, 0, 0, Math.PI * 2); ctx.stroke();
    }

    if (!isSwimming && !u.falling) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath(); ctx.ellipse(0, bob, 7.5, 2.8, 0, 0, Math.PI * 2); ctx.fill();
    }

    if (isSwimming) {
      ctx.save();
      ctx.beginPath(); ctx.rect(-24, -46, 48, 30 + bob); ctx.clip();
    }

    drawUnitSpriteCore(ctx, u.role, face, isMoving && !u.falling, isSwimming, time, u.id, u.level || 1);

    if (isSwimming) ctx.restore();
    ctx.restore();

    if (isSwimming) drawWaterRipples(ctx, cx, waterSurfY + 1, time, u.id);

    const barBaseY = isSwimming ? waterSurfY : baseY - 14;
    if ((u.level || 1) > 1) {
      ctx.fillStyle = '#fde047';
      const cnt = Math.min(4, (u.level || 1) - 1);
      for (let k = 0; k < cnt; k++) ctx.fillRect(cx - (cnt * 4.5) * 0.5 + k * 4.5, barBaseY - 21, 3, 3);
    }
    if (u.hp < u.maxHp) {
      drawHpBar(ctx, cx - 11, barBaseY - 26, 22, 4, u.hp / Math.max(1, u.maxHp), '#22c55e');
    }
    if (u.contractSec > 0 && u.contractMax > 0) {
      drawHpBar(ctx, cx - 11, barBaseY - 31.5, 22, 3.5, u.contractSec / u.contractMax, '#f43f5e');
    }
  }

  function drawEnemySpriteCore(ctx, kind, isSwimming, time, seedId, fireAnim = 0) {
    if (kind === 'ram') {
      ctx.fillStyle = '#5c2b10';
      ctx.beginPath(); ctx.moveTo(-22, -23); ctx.lineTo(0, -34); ctx.lineTo(22, -23); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5; ctx.stroke();

      ctx.fillStyle = '#451a03';
      roundedRect(ctx, -20, -23, 40, 17, 3); ctx.fill();
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1.5; ctx.stroke();

      const thrust = Math.sin(time * 7 + seedId) * 2.5;
      ctx.fillStyle = '#78350f'; ctx.fillRect(-30 - thrust, -15, 16, 6);
      ctx.fillStyle = '#cbd5e1'; ctx.fillRect(-32 - thrust, -16.5, 6, 9);

      ctx.fillStyle = '#1e293b'; ctx.strokeStyle = '#b45309'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(-11, -4, 5.5, 0, Math.PI * 2); ctx.arc(11, -4, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      return;
    }

    if (kind === 'catapult') {
      ctx.fillStyle = '#5c3114'; ctx.fillRect(-20, -13, 40, 8);
      ctx.strokeStyle = '#b45309'; ctx.lineWidth = 1.3; ctx.strokeRect(-20, -13, 40, 8);
      ctx.fillStyle = '#78350f'; ctx.fillRect(-10, -26, 6, 15); ctx.fillRect(-12, -27, 10, 4);

      const armAng = fireAnim > 0 ? (-1.25 + (1 - fireAnim) * 0.8) : 0.42;
      ctx.save();
      ctx.translate(-4, -12); ctx.rotate(armAng);
      ctx.strokeStyle = '#a16207'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(22, -16); ctx.stroke();
      ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(23, -17, 5, 0, Math.PI * 2); ctx.fill();
      if (fireAnim <= 0.1) {
        ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(23, -19, 3.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(23, -19.5, 2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      ctx.fillStyle = '#1e293b'; ctx.strokeStyle = '#d97706'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(-12, -4.5, 5.8, 0, Math.PI * 2); ctx.arc(12, -4.5, 5.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      return;
    }

    if (kind === 'siege_tower') {
      ctx.fillStyle = '#451a03'; ctx.fillRect(-16, -54, 32, 48);
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 1.8; ctx.strokeRect(-16, -54, 32, 48);
      ctx.fillStyle = '#475569'; ctx.fillRect(-17, -54, 5, 48);
      ctx.fillStyle = '#94a3b8';
      for (let py = -48; py <= -12; py += 12) ctx.fillRect(-16, py, 3, 2);

      ctx.fillStyle = '#090d16';
      ctx.fillRect(-7, -45, 14, 7); ctx.fillRect(-7, -30, 14, 7);
      ctx.fillStyle = '#78350f'; ctx.fillRect(-20, -48, 4, 18);

      ctx.fillRect(-16, -59, 8, 5); ctx.fillRect(-4, -59, 8, 5); ctx.fillRect(8, -59, 8, 5);
      ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(10, -59); ctx.lineTo(10, -72); ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.moveTo(10, -71); ctx.lineTo(-4, -67); ctx.lineTo(10, -63); ctx.closePath(); ctx.fill();

      ctx.fillStyle = '#0f172a'; ctx.strokeStyle = '#b45309'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(-10, -4.5, 5.5, 0, Math.PI * 2); ctx.arc(10, -4.5, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      return;
    }

    if (kind === 'wolf_rider') {
      const gallop = Math.sin(time * 16 + seedId) * 3.5;
      ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-10, -8); ctx.lineTo(-13 + gallop, 0);
      ctx.moveTo(-5, -8);  ctx.lineTo(-4 - gallop, 0);
      ctx.moveTo(7, -8);   ctx.lineTo(9 - gallop, 0);
      ctx.moveTo(11, -8);  ctx.lineTo(13 + gallop, 0);
      ctx.stroke();

      ctx.fillStyle = '#334155'; roundedRect(ctx, -14, -16, 26, 9, 4); ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.beginPath(); ctx.moveTo(-13, -15); ctx.lineTo(-21, -12); ctx.lineTo(-15, -9); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ef4444'; ctx.fillRect(-18, -14, 2, 1.8);
      ctx.strokeStyle = '#475569'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(12, -13); ctx.lineTo(18, -17); ctx.stroke();

      ctx.fillStyle = '#7f1d1d'; roundedRect(ctx, -4, -26, 10, 11, 2); ctx.fill();
      ctx.fillStyle = '#fca5a5'; ctx.beginPath(); ctx.arc(1, -30, 4.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(1, -31, 4.8, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(4, -21); ctx.lineTo(-22, -24); ctx.stroke();
      return;
    }

    const isBoss = kind === 'boss';
    const isJugg = kind === 'juggernaut';
    const sc = isBoss ? 1.38 : (isJugg ? 1.24 : 1.0);
    ctx.save();
    ctx.scale(sc, sc);

    if (!isSwimming) {
      const step = Math.sin(time * 11 + seedId) * 3;
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = isJugg ? 3.5 : 2.8;
      ctx.beginPath();
      ctx.moveTo(-2.4, -8); ctx.lineTo(-2.8 - step, 0);
      ctx.moveTo(2.4, -8);  ctx.lineTo(2.8 + step, 0);
      ctx.stroke();
    }

    let bodyCol = '#7f1d1d';
    let rimCol = '#f87171';
    if (isBoss) { bodyCol = '#450a0a'; rimCol = '#fbbf24'; }
    else if (isJugg) { bodyCol = '#0f172a'; rimCol = '#ef4444'; }
    else if (kind === 'shieldbearer') { bodyCol = '#334155'; rimCol = '#cbd5e1'; }
    else if (kind === 'archer_enemy') { bodyCol = '#3b0764'; rimCol = '#c084fc'; }
    else if (kind === 'heavy_crossbow') { bodyCol = '#1e1b4b'; rimCol = '#f43f5e'; }
    else if (kind === 'enemy_builder') { bodyCol = '#713f12'; rimCol = '#fbbf24'; }
    else if (kind === 'sapper') { bodyCol = '#3f3f46'; rimCol = '#fb923c'; }
    else if (kind === 'pyromancer') { bodyCol = '#9a3412'; rimCol = '#fde047'; }
    else if (kind === 'war_shaman') { bodyCol = '#14532d'; rimCol = '#4ade80'; }

    if (kind === 'enemy_builder') {
      ctx.fillStyle = '#92400e';
      ctx.fillRect(5, -24, 5.5, 16);
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1;
      ctx.strokeRect(5, -24, 5.5, 16);
    }

    ctx.fillStyle = bodyCol;
    roundedRect(ctx, isJugg ? -8 : -6.5, -19.5, isJugg ? 16 : 13, 12.5, 3);
    ctx.fill();
    ctx.strokeStyle = rimCol; ctx.lineWidth = isJugg ? 1.7 : 1.3; ctx.stroke();

    ctx.fillStyle = isJugg ? '#1e293b' : '#fca5a5';
    ctx.beginPath(); ctx.arc(0, -24.5, 5.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kind === 'war_shaman' ? '#4ade80' : '#dc2626';
    ctx.fillRect(-3.5, -25.5, 2.2, 1.8);

    ctx.fillStyle = kind === 'archer_enemy' ? '#581c87' : (kind === 'pyromancer' ? '#7c2d12' : (kind === 'enemy_builder' ? '#92400e' : '#1f2937'));
    ctx.beginPath(); ctx.arc(0, -25.8, 5.8, Math.PI, 0); ctx.fill();

    if (isBoss || kind === 'war_shaman') {
      ctx.strokeStyle = isBoss ? '#fbbf24' : '#a7f3d0'; ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(-5, -28.5); ctx.lineTo(-8.5, -34.5);
      ctx.moveTo(5, -28.5);  ctx.lineTo(8.5, -34.5);
      ctx.stroke();
    }

    if (!isSwimming) {
      if (kind === 'shieldbearer') {
        ctx.fillStyle = '#475569'; roundedRect(ctx, -12, -22, 6.5, 19, 2); ctx.fill();
        ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.fillStyle = '#ef4444'; ctx.fillRect(-10.5, -15, 3.5, 5);
        ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.7;
        ctx.beginPath(); ctx.moveTo(-4, -14); ctx.lineTo(-17, -23); ctx.stroke();
      } else if (kind === 'archer_enemy') {
        ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(-6.5, -15, 6.8, Math.PI * 0.58, Math.PI * 1.42); ctx.stroke();
      } else if (kind === 'heavy_crossbow') {
        ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(-3, -14); ctx.lineTo(-14, -14); ctx.stroke();
        ctx.strokeStyle = '#f43f5e'; ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.moveTo(-10, -20); ctx.lineTo(-13.5, -14); ctx.lineTo(-10, -8); ctx.stroke();
      } else if (kind === 'enemy_builder') {
        const swing = fireAnim > 0 ? Math.sin(time * 18) * 5 : 0;
        ctx.strokeStyle = '#a16207'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-5, -11); ctx.lineTo(-13, -19 + swing); ctx.stroke();
        ctx.fillStyle = '#cbd5e1'; ctx.fillRect(-16, -21 + swing, 6, 4);
      } else if (kind === 'sapper') {
        ctx.fillStyle = '#7c2d12'; ctx.fillRect(-12, -16, 7, 8);
        ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 1.2; ctx.strokeRect(-12, -16, 7, 8);
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(-8.5, -18, 2.2, 0, Math.PI * 2); ctx.fill();
      } else if (kind === 'pyromancer') {
        ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(-10, -17, 3.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(-10, -21, 2.5, 0, Math.PI * 2); ctx.fill();
      } else if (kind === 'war_shaman') {
        ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(-9, -2); ctx.lineTo(-9, -28); ctx.stroke();
        const pulse = 3.2 + Math.sin(time * 8) * 1.0;
        ctx.fillStyle = '#4ade80'; ctx.beginPath(); ctx.arc(-9, -30, pulse, 0, Math.PI * 2); ctx.fill();
      } else if (isJugg) {
        ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(-4, -11); ctx.lineTo(-15, -24); ctx.stroke();
        ctx.fillStyle = '#334155'; ctx.fillRect(-20, -28, 9, 6);
        ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1.2; ctx.strokeRect(-20, -28, 9, 6);
      } else {
        ctx.strokeStyle = isBoss ? '#fde047' : '#e2e8f0'; ctx.lineWidth = isBoss ? 3 : 2;
        ctx.beginPath(); ctx.moveTo(-5.5, -13); ctx.lineTo(-14.5, -21); ctx.stroke();
      }
    }

    if (kind === 'climber') {
      ctx.strokeStyle = '#d97706'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(5.5, -27); ctx.lineTo(5.5, -6); ctx.moveTo(10, -27); ctx.lineTo(10, -6); ctx.stroke();
    }

    ctx.restore();
  }

  function drawEnemy(ctx, e, time, isSelected) {
    const ts = TILE_SIZE;
    const cx = e.x * ts + ts * 0.5;
    const isVehicle = e.kind === 'ram' || e.kind === 'catapult' || e.kind === 'siege_tower';
    const isMounted = e.kind === 'wolf_rider';
    const isSwimming = Boolean(e.inWater && !isVehicle);
    const waterSurfY = e.y * ts + 4;
    const baseY = isSwimming ? (waterSurfY + 17) : ((e.y + 1) * ts);
    const bob = e.falling
      ? 0
      : (isVehicle
          ? (Math.abs(e.vx || 0) > 0.1 ? Math.abs(Math.sin(time * 7 + e.id)) * 1.2 : 0)
          : (isSwimming ? Math.sin(time * 4.5 + e.id) * 1.8 : Math.abs(Math.sin(time * (isMounted ? 14 : 9.5) + e.id)) * 2));

    ctx.save();
    ctx.translate(cx, baseY - bob);

    if (isSelected) {
      ctx.strokeStyle = '#f87171'; ctx.lineWidth = 2.2;
      const rx = isVehicle ? 26 : (isMounted ? 22 : (e.kind === 'boss' || e.kind === 'juggernaut' ? 19 : 14));
      const ry = e.kind === 'siege_tower' ? 36 : (isVehicle ? 22 : (e.kind === 'boss' || e.kind === 'juggernaut' ? 25 : 18));
      const cyOff = e.kind === 'siege_tower' ? -30 : -15;
      ctx.beginPath(); ctx.ellipse(0, cyOff, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    }

    if (!isSwimming && !e.falling) {
      ctx.fillStyle = 'rgba(0,0,0,0.36)';
      ctx.beginPath(); ctx.ellipse(0, bob, isVehicle ? 19 : (isMounted ? 15 : 7.5), 3, 0, 0, Math.PI * 2); ctx.fill();
    }

    if (isSwimming) {
      ctx.save();
      ctx.beginPath(); ctx.rect(-24, -46, 48, 30 + bob); ctx.clip();
    }

    drawEnemySpriteCore(ctx, e.kind, isSwimming, time, e.id, e.fireAnim || 0);

    if (isSwimming) ctx.restore();
    ctx.restore();

    if (isSwimming) drawWaterRipples(ctx, cx, waterSurfY + 1, time, e.id);

    let barW = 22;
    let barY = isSwimming ? (waterSurfY - 24) : (baseY - 38);
    if (e.kind === 'siege_tower') { barW = 46; barY = baseY - 78; }
    else if (e.kind === 'ram' || e.kind === 'catapult') { barW = 42; barY = baseY - 40; }
    else if (e.kind === 'boss') { barW = 40; barY = baseY - 54; }
    else if (e.kind === 'juggernaut') { barW = 34; barY = baseY - 48; }
    else if (e.kind === 'wolf_rider') { barW = 32; barY = baseY - 42; }
    drawHpBar(ctx, cx - barW * 0.5, barY, barW, barW > 30 ? 5 : 4, e.hp / Math.max(1, e.maxHp), '#ef4444');

    if (e.kind === 'enemy_builder' && e.buildProgress > 0) {
      drawHpBar(ctx, cx - 13, barY - 6, 26, 3.5, e.buildProgress, '#fbbf24');
    }
  }

  // =========================================================================
  // 5. GENERATORY MINIATUREK I PORTRETÓW DO HUD I INSPEKTORA
  // =========================================================================
  const thumbCache = new Map();

  function getStructureThumbnail(defId, wTiles = 1, hTiles = 1, dir = 1) {
    const key = `st_${defId}_${wTiles}x${hTiles}_${dir}`;
    if (thumbCache.has(key)) return thumbCache.get(key);
    const size = 44;
    const off = makeOffscreen(size, size, (g) => {
      if (defId === 'bridge_wood' || defId === 'enemy_bridge') {
        drawStructure(g, defId, 5, 19, 34, 20, { dir, time: 0.4 });
        return;
      }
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

  function getUnitPortrait(role, level = 1) {
    const key = `u_${role}_${level >= 3 ? 3 : 1}`;
    if (thumbCache.has(key)) return thumbCache.get(key);
    const size = 52;
    const off = makeOffscreen(size, size, (g) => {
      g.save();
      g.translate(size * 0.46, size - 7);
      g.scale(1.14, 1.14);
      drawUnitSpriteCore(g, role, 1, false, false, 0.2, 1, level);
      g.restore();
    });
    const url = off.canvas.toDataURL('image/png');
    thumbCache.set(key, url);
    return url;
  }

  function getEnemyPortrait(kind) {
    const key = `e_${kind}`;
    if (thumbCache.has(key)) return thumbCache.get(key);
    const size = 56;
    const off = makeOffscreen(size, size, (g) => {
      g.save();
      if (kind === 'siege_tower') {
        g.translate(size * 0.5, size - 4); g.scale(0.72, 0.72);
      } else if (kind === 'ram' || kind === 'catapult') {
        g.translate(size * 0.52, size - 8); g.scale(0.86, 0.86);
      } else if (kind === 'wolf_rider') {
        g.translate(size * 0.52, size - 7); g.scale(1.02, 1.02);
      } else if (kind === 'boss' || kind === 'juggernaut') {
        g.translate(size * 0.52, size - 6); g.scale(0.95, 0.95);
      } else {
        g.translate(size * 0.54, size - 7); g.scale(1.16, 1.16);
      }
      drawEnemySpriteCore(g, kind, false, 0.2, 1, 0);
      g.restore();
    });
    const url = off.canvas.toDataURL('image/png');
    thumbCache.set(key, url);
    return url;
  }

  // =========================================================================
  // 6. ZAMEK KRÓLA I OBÓZ WROGA
  // =========================================================================
  function drawThroneKeep(ctx, world, defense, time) {
    const ts = TILE_SIZE;
    const baseX = world.kingX * ts;
    const groundY = world.kingGroundY * ts;
    const keepW = ts * 5.2;
    const keepH = ts * 5.0;
    const left = baseX - ts * 2.0;
    const top = groundY - keepH;

    const grad = ctx.createLinearGradient(left, top, left, groundY);
    grad.addColorStop(0, '#334155');
    grad.addColorStop(1, '#1e293b');
    ctx.fillStyle = grad;
    ctx.fillRect(left, top, keepW, keepH);

    ctx.fillStyle = '#475569';
    ctx.fillRect(left - 10, top - 16, 26, keepH + 16);
    ctx.fillRect(left + keepW - 16, top - 16, 26, keepH + 16);
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(left - 10 + i * 9, top - 23, 6.5, 7);
      ctx.fillRect(left + keepW - 16 + i * 9, top - 23, 6.5, 7);
    }

    ctx.strokeStyle = '#e6b85c'; ctx.lineWidth = 2;
    ctx.strokeRect(left, top, keepW, keepH);

    ctx.fillStyle = '#0c1220';
    roundedRect(ctx, left + 22, groundY - 64, keepW - 44, 64, 15); ctx.fill();
    ctx.strokeStyle = 'rgba(230, 184, 92, 0.55)'; ctx.lineWidth = 1.5; ctx.stroke();

    const cx = left + keepW * 0.5;
    ctx.fillStyle = '#991b1b';
    roundedRect(ctx, cx - 14, groundY - 44, 28, 42, 5); ctx.fill();
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.4; ctx.stroke();

    ctx.fillStyle = '#dc2626'; ctx.fillRect(cx - 7.5, groundY - 25, 15, 23);
    ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(cx, groundY - 32, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(cx - 6.5, groundY - 37); ctx.lineTo(cx - 4.5, groundY - 45);
    ctx.lineTo(cx, groundY - 40); ctx.lineTo(cx + 4.5, groundY - 45);
    ctx.lineTo(cx + 6.5, groundY - 37); ctx.closePath(); ctx.fill();

    const wave = Math.sin(time * 4.5) * 3;
    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx, top - 32); ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.moveTo(cx, top - 31); ctx.lineTo(cx + 26, top - 24 + wave * 0.5); ctx.lineTo(cx, top - 17); ctx.closePath(); ctx.fill();

    if (defense && defense.throne) {
      const ratio = defense.throne.hp / Math.max(1, defense.throne.maxHp);
      drawHpBar(ctx, cx - 46, top - 44, 92, 8, ratio, ratio > 0.45 ? '#fbbf24' : '#ef4444');
    }
  }

  function drawEnemyCamp(ctx, world, defense, time) {
    const ts = TILE_SIZE;
    const x = world.spawnX * ts;
    const y = world.spawnGroundY * ts;

    ctx.fillStyle = '#450a0a';
    ctx.beginPath(); ctx.moveTo(x - 16, y); ctx.lineTo(x + 14, y - 42); ctx.lineTo(x + 44, y); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1.6; ctx.stroke();

    const wave = Math.sin(time * 5.2) * 3;
    ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - 16, y); ctx.lineTo(x - 16, y - 52); ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.moveTo(x - 16, y - 51); ctx.lineTo(x - 42, y - 44 + wave * 0.5); ctx.lineTo(x - 16, y - 37); ctx.closePath(); ctx.fill();
  }

  // =========================================================================
  // 7. GŁÓWNY RENDER SCENY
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

    const sky = ctx.createLinearGradient(0, 0, 0, viewH);
    if (isWave) {
      sky.addColorStop(0, '#0f0714'); sky.addColorStop(0.5, '#3b1020'); sky.addColorStop(1, '#1e1320');
    } else {
      sky.addColorStop(0, '#0b152a'); sky.addColorStop(0.55, '#1d3b66'); sky.addColorStop(1, '#3b5d82');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewW, viewH);

    const orbX = viewW * 0.78 - (camera ? camera.x * 0.025 : 0);
    const orbY = viewH * 0.18;
    const orbGrad = ctx.createRadialGradient(orbX, orbY, 4, orbX, orbY, 54);
    orbGrad.addColorStop(0, isWave ? '#fca5a5' : '#fef3c7');
    orbGrad.addColorStop(0.35, isWave ? 'rgba(239,68,68,0.45)' : 'rgba(251,191,36,0.35)');
    orbGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = orbGrad;
    ctx.beginPath(); ctx.arc(orbX, orbY, 54, 0, Math.PI * 2); ctx.fill();

    const pxFar = -(camera ? camera.x * 0.12 : 0);
    ctx.fillStyle = isWave ? '#230e1c' : '#162844';
    ctx.beginPath();
    ctx.moveTo(0, viewH);
    for (let sx = -120; sx <= viewW + 160; sx += 110) {
      const idx = Math.floor((sx - pxFar) / 110);
      const peak = 115 + Math.abs(Math.sin(idx * 1.9)) * 75;
      ctx.lineTo(sx, viewH - peak);
    }
    ctx.lineTo(viewW, viewH); ctx.closePath(); ctx.fill();

    if (camera) camera.apply(ctx);

    const vb = camera
      ? camera.getViewBounds(ts * 4)
      : { minX: 0, minY: 0, maxX: viewW, maxY: viewH };

    const minX = clamp(Math.floor(vb.minX / ts), 0, world.width - 1);
    const maxX = clamp(Math.ceil(vb.maxX / ts), 0, world.width - 1);
    const minY = clamp(Math.floor(vb.minY / ts), 0, world.height - 1);
    const maxY = clamp(Math.ceil(vb.maxY / ts), 0, world.height - 1);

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
            ctx.fillStyle = '#1b161a';
            ctx.fillRect(px, py, ts + 0.6, ts + 0.6);
            ctx.fillStyle = 'rgba(0,0,0,0.22)';
            ctx.fillRect(px, py, ts, 2.5);
          }
        } else if (tid === TILES.WATER) {
          const isTopWater = world.getTile(x, y - 1) !== TILES.WATER;
          ctx.fillStyle = isTopWater ? '#0284c7' : '#0369a1';
          ctx.fillRect(px, py + (isTopWater ? 3 : 0), ts + 0.6, ts + 0.6 - (isTopWater ? 3 : 0));
          if (isTopWater) {
            const waveY = py + 3.5 + Math.sin(time * 3.4 + x * 0.85) * 1.4;
            ctx.fillStyle = 'rgba(186, 230, 253, 0.78)';
            ctx.fillRect(px, waveY, ts + 0.4, 2.6);
          }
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

    if (world.digOrders && world.digOrders.size > 0) {
      ctx.lineWidth = 1.5;
      world.digOrders.forEach((ord) => {
        if (ord.x < minX || ord.x > maxX || ord.y < minY || ord.y > maxY) return;
        const px = ord.x * ts;
        const py = ord.y * ts;
        ctx.strokeStyle = ord.auto ? 'rgba(56, 189, 248, 0.55)' : '#fbbf24';
        ctx.fillStyle = ord.auto ? 'rgba(56, 189, 248, 0.14)' : 'rgba(251, 191, 36, 0.22)';
        ctx.fillRect(px + 1.5, py + 1.5, ts - 3, ts - 3);
        ctx.strokeRect(px + 1.5, py + 1.5, ts - 3, ts - 3);
        if (ord.progress > 0) drawHpBar(ctx, px + 3, py + ts - 6, ts - 6, 3.5, ord.progress, ord.auto ? '#38bdf8' : '#fbbf24');
      });
    }

    drawThroneKeep(ctx, world, defense, time);
    drawEnemyCamp(ctx, world, defense, time);

    const activeLights = [];
    activeLights.push({
      x: (world.kingX + 0.5) * ts,
      y: (world.kingGroundY - 2.0) * ts,
      radius: ts * 7.2,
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
        level: st.level || 1,
        time
      });

      if (session.selectedStructId === st.uid) {
        ctx.strokeStyle = st.defId === 'enemy_bridge' ? '#f87171' : '#38bdf8';
        ctx.lineWidth = 2.2;
        ctx.strokeRect(bx - 1, by - 1, bw + 2, bh + 2);
      }

      if (st.hp < st.maxHp) {
        const r = st.hp / Math.max(1, st.maxHp);
        drawHpBar(ctx, bx + 2, by - 7, bw - 4, 4.5, r, st.defId === 'enemy_bridge' ? '#f87171' : (r > 0.5 ? '#22c55e' : (r > 0.25 ? '#eab308' : '#ef4444')));
      }

      if (st.defId === 'torch_post' || (st.defId === 'mine_shaft' && st.y % 4 === 0) || st.defId === 'house_cottage') {
        activeLights.push({
          x: bx + bw * 0.5,
          y: by + bh * 0.4,
          radius: (st.defId === 'torch_post' ? 7.0 : 4.2) * ts,
          color: st.defId === 'mine_shaft' ? '#fde047' : '#fb923c',
          intensity: st.defId === 'mine_shaft' ? 0.62 : 0.96,
          flickerAmp: st.defId === 'torch_post' ? 0.1 : 0.04,
          additive: st.defId === 'torch_post' ? 0.35 : 0.08
        });
      }
    });

    if (session.selectedUnitId) {
      const selU = session.units.find((x) => x.id === session.selectedUnitId && x.hp > 0);
      if (selU && selU.orderTarget) {
        const tx = selU.orderTarget.x * ts + ts * 0.5;
        const ty = (selU.orderTarget.y + 1) * ts;
        ctx.save();
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)'; ctx.lineWidth = 1.6; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(selU.x * ts + ts * 0.5, selU.y * ts + ts * 0.5); ctx.lineTo(tx, ty - 8); ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx, ty - 22); ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath(); ctx.moveTo(tx, ty - 22); ctx.lineTo(tx + 12, ty - 17); ctx.lineTo(tx, ty - 12); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }

    for (let i = 0; i < session.units.length; i++) {
      const u = session.units[i];
      if (!u || u.hp <= 0) continue;
      drawUnit(ctx, u, time, session.selectedUnitId === u.id);
    }
    for (let i = 0; i < defense.enemies.length; i++) {
      const e = defense.enemies[i];
      if (!e || e.hp <= 0) continue;
      drawEnemy(ctx, e, time, session.selectedEnemyId === e.id);
    }

    for (let i = 0; i < defense.projectiles.length; i++) {
      const p = defense.projectiles[i];
      const px = p.x * ts;
      const py = p.y * ts;
      if (p.kind === 'cannonball' || p.kind === 'grenade') {
        const r = p.kind === 'cannonball' ? 4.4 : 3.4;
        ctx.save();
        ctx.fillStyle = p.kind === 'grenade' ? 'rgba(251, 146, 60, 0.5)' : 'rgba(249, 115, 22, 0.45)';
        ctx.beginPath(); ctx.arc(px, py, r + 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1e293b';
        ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath(); ctx.arc(px - 1, py - 1, 1.7, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        const ang = Math.atan2(p.vy, p.vx);
        ctx.save();
        ctx.translate(px, py); ctx.rotate(ang);
        ctx.strokeStyle = p.color || '#fef08a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(5.5, 0); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.fillRect(3.5, -1, 2.5, 2);
        ctx.restore();
      }
    }

    const eProjs = defense.enemyProjectiles || [];
    for (let i = 0; i < eProjs.length; i++) {
      const p = eProjs[i];
      const px = p.x * ts;
      const py = p.y * ts;
      if (p.kind === 'boulder') {
        ctx.save();
        ctx.fillStyle = 'rgba(249, 115, 22, 0.42)'; ctx.beginPath(); ctx.arc(px, py, 9.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(px - 1.5, py - 1.5, 2.4, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (p.kind === 'firebomb') {
        ctx.save();
        ctx.fillStyle = 'rgba(251, 146, 60, 0.5)'; ctx.beginPath(); ctx.arc(px, py, 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ea580c'; ctx.beginPath(); ctx.arc(px, py, 3.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(px, py - 1.2, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        const ang = Math.atan2(p.vy, p.vx);
        ctx.save();
        ctx.translate(px, py); ctx.rotate(ang);
        ctx.strokeStyle = p.kind === 'heavy_bolt' ? '#fb7185' : '#f87171';
        ctx.lineWidth = p.kind === 'heavy_bolt' ? 2.6 : 2;
        ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(5.5, 0); ctx.stroke();
        ctx.restore();
      }
    }

    if (pointer && pointer.inside && session.commandingMoveUnitId) {
      const gx = Math.floor(pointer.worldX);
      const gy = Math.floor(pointer.worldY);
      ctx.save();
      ctx.strokeStyle = '#fde047'; ctx.fillStyle = 'rgba(251, 191, 36, 0.22)'; ctx.lineWidth = 2;
      ctx.fillRect(gx * ts + 2, gy * ts + 2, ts - 4, ts - 4);
      ctx.strokeRect(gx * ts + 2, gy * ts + 2, ts - 4, ts - 4);
      ctx.restore();
    }

    if (pointer && pointer.inside && !isWave && !session.commandingMoveUnitId) {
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
          ghostAlpha: canPlace ? 0.80 : 0.45
        });

        ctx.strokeStyle = canPlace ? '#34d399' : '#f87171';
        ctx.fillStyle = canPlace ? 'rgba(52, 211, 153, 0.14)' : 'rgba(239, 68, 68, 0.24)';
        ctx.lineWidth = 1.8;
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeRect(bx, by, bw, bh);
      } else if (session.tool === 'dig' && pointer.digDragging) {
        const x1 = Math.min(pointer.digStartX, Math.floor(pointer.worldX));
        const x2 = Math.max(pointer.digStartX, Math.floor(pointer.worldX));
        const y1 = Math.min(pointer.digStartY, Math.floor(pointer.worldY));
        const y2 = Math.max(pointer.digStartY, Math.floor(pointer.worldY));
        ctx.fillStyle = 'rgba(251, 191, 36, 0.24)';
        ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.8;
        ctx.fillRect(x1 * ts, y1 * ts, (x2 - x1 + 1) * ts, (y2 - y1 + 1) * ts);
        ctx.strokeRect(x1 * ts, y1 * ts, (x2 - x1 + 1) * ts, (y2 - y1 + 1) * ts);
      }
    }

    if (particles && typeof particles.render === 'function') particles.render(ctx);
    if (camera) camera.reset(ctx);

    if (lighting && typeof lighting.render === 'function') {
      lighting.clear();
      lighting.setAmbient(isWave ? '#1c0f24' : '#0f1c34', isWave ? 0.44 : 0.13);
      for (let i = 0; i < activeLights.length; i++) lighting.addLight(activeLights[i]);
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
    getUnitPortrait,
    getEnemyPortrait,
    renderScene
  });
})();
