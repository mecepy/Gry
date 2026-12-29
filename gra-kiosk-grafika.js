/* ==========================================================================
   MECEPY GRY — Kiosk Mecepy (Symulator Kiosku 2D): Moduł Grafiki HD
   Plik: gra-kiosk-grafika.js (v1.0 — Część 1/3: Geometria Panoramy 2400×660,
   Faktury Materiałów, Ikony SVG oraz Autorska Waluta BANKU MECEPY —
   6 Banknotów z Królami Rodu Mecepych + 4 Wady Fałszywek + 9 Monet)
   Wymaga: window.KioskDane, window.KioskKlienci
   Zero emoji · 100% Canvas 2D + SVG
   Eksport globalny: window.KioskGrafika
   ========================================================================== */
(function () {
  'use strict';

  const WORLD_W = 2400;
  const WORLD_H = 660;

  function D() { return window.KioskDane; }
  function C() { return window.KioskKlienci; }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function roundedRect(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r || 0, w * 0.5, h * 0.5));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function makeOffscreen(w, h, drawFn, dpr = 2) {
    const c = document.createElement('canvas');
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    drawFn(g, w, h);
    return c;
  }

  // =========================================================================
  // 1. GEOMETRIA PANORAMY KIOSKU (JEDNO ŹRÓDŁO PRAWDY DLA RENDERU I HIT-TESTU)
  // =========================================================================
  const LAYOUT = Object.freeze({
    WORLD_W,
    WORLD_H,
    ceilingH: 52,
    counterY: 448,
    windowRect:   { x: 924,  y: 168, w: 552, h: 278 },
    trayRect:     { x: 1072, y: 454, w: 256, h: 74  },
    registerRect: { x: 806,  y: 534, w: 244, h: 112 },
    terminalRect: { x: 1352, y: 536, w: 124, h: 108 },
    deliveriesRect:{ x: 1072, y: 540, w: 258, h: 106 },
    radioRect:    { x: 778,  y: 368, w: 128, h: 68  },
    clothRect:    { x: 1502, y: 318, w: 72,  h: 98  },
    scannerRect:  { x: 1506, y: 540, w: 112, h: 98  },
    parcelsRect:  { x: 110,  y: 486, w: 560, h: 154 },
    fridgeRect:   { x: 1682, y: 74,  w: 446, h: 468 },
    coffeeRect:   { x: 2152, y: 248, w: 212, h: 292 },
    notebookRect: { x: 646,  y: 456, w: 114, h: 66  },
    clockRect:    { x: 1390, y: 114, w: 186, h: 46  },
    shutterHandle:{ x: 1146, y: 270, w: 108, h: 36  }
  });

  /**
   * Zwraca prostokąt logiczny slotu półki dla dowolnego z 36 produktów.
   * Używane identycznie przy rysowaniu półek i przy chwytaniu towaru myszką.
   */
  function getProductSlotRect(prod) {
    if (!prod) return { x: 0, y: 0, w: 60, h: 50 };

    if (prod.zone === 'center') {
      if (prod.shelfRow === 0) {
        // Górna półka 18+ nad okienkiem (6 slotów: Papierosy + E-pety)
        return { x: 822 + prod.shelfCol * 126, y: 60, w: 114, h: 50 };
      }
      if (prod.shelfRow === 1) {
        // Druga półka 18+ (4 sloty: E-pet Mięta + 3 Liquidy) obok zegara LED
        return { x: 822 + prod.shelfCol * 126, y: 114, w: 114, h: 48 };
      }
      // row 2 — Podręczne podajniki na ladzie (4 po lewej od tacki, 3 po prawej)
      if (prod.shelfCol <= 3) {
        return { x: 778 + prod.shelfCol * 71, y: 456, w: 66, h: 64 };
      }
      return { x: 1344 + (prod.shelfCol - 4) * 84, y: 456, w: 76, h: 64 };
    }

    if (prod.zone === 'left') {
      if (prod.shelfRow === 0) {
        // Stojak na prasę (3 szerokie przegrody)
        return { x: 118 + prod.shelfCol * 194, y: 118, w: 174, h: 102 };
      }
      if (prod.shelfRow === 1) {
        // Gablota Zdrapek 18+ (2 szerokie stojaki)
        return { x: 146 + prod.shelfCol * 224, y: 256, w: 196, h: 74 };
      }
      // Półka z drobiazgami (Baterie, Długopis, Chusteczki)
      return { x: 118 + prod.shelfCol * 194, y: 358, w: 174, h: 74 };
    }

    // prod.zone === 'right'
    if (prod.shelfRow === 0) {
      // Lodówka — półka 1: 4 Małpki 18+
      return { x: 1708 + prod.shelfCol * 98, y: 122, w: 88, h: 100 };
    }
    if (prod.shelfRow === 1) {
      // Lodówka — półka 2: Energetyki + Cola + Woda
      return { x: 1708 + prod.shelfCol * 98, y: 254, w: 88, h: 108 };
    }
    // row 2: kolumna 0 w lodówce (Sok), kolumny 1-2 na stacji ekspresu (Kawy)
    if (prod.shelfCol === 0) {
      return { x: 1708, y: 394, w: 116, h: 112 };
    }
    return { x: 2168 + (prod.shelfCol - 1) * 94, y: 422, w: 84, h: 98 };
  }

  function getParcelSlotRect(index) {
    return { x: 126 + (index % 4) * 134, y: 506, w: 120, h: 118 };
  }

  function getDeliveryBoxRect(index) {
    const col = index % 3;
    const row = Math.floor(index / 3);
    return { x: 1082 + col * 82, y: 548 + row * 48, w: 76, h: 44 };
  }

  // =========================================================================
  // 2. WEKTOROWE IKONY SVG DO INTERFEJSU KIOSKU (ZERO EMOJI)
  // =========================================================================
  const SVG_PATHS = Object.freeze({
    cash:    '<rect x="2.5" y="6" width="19" height="12" rx="2" fill="#22c55e" fill-opacity="0.2" stroke="#4ade80" stroke-width="1.8"/><circle cx="12" cy="12" r="3" stroke="#86efac" stroke-width="1.6"/>',
    card:    '<rect x="2.5" y="5.5" width="19" height="13" rx="2" fill="#38bdf8" fill-opacity="0.18" stroke="#38bdf8" stroke-width="1.8"/><line x1="2.5" y1="10" x2="21.5" y2="10" stroke="#7dd3fc" stroke-width="1.8"/><rect x="5.5" y="13.5" width="4" height="2" fill="#fde047"/>',
    star:    '<polygon points="12,3 14.9,8.8 21.3,9.7 16.6,14.2 17.7,20.6 12,17.5 6.3,20.6 7.4,14.2 2.7,9.7 9.1,8.8" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
    idcard:  '<rect x="2.5" y="5" width="19" height="14" rx="2" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.8"/><circle cx="8" cy="11" r="2.1" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 16c.5-1.6 1.5-2.3 2.5-2.3s2 .7 2.5 2.3" stroke="currentColor" stroke-width="1.4"/><line x1="13" y1="9.5" x2="18.5" y2="9.5" stroke="currentColor" stroke-width="1.5"/><line x1="13" y1="13" x2="17.5" y2="13" stroke="currentColor" stroke-width="1.5"/>',
    ban18:   '<circle cx="12" cy="12" r="9" fill="#ef4444" fill-opacity="0.18" stroke="#f87171" stroke-width="1.9"/><line x1="5.8" y1="5.8" x2="18.2" y2="18.2" stroke="#f87171" stroke-width="1.9"/>',
    box:     '<path d="M12 3l8 4.2v9.6L12 21l-8-4.2V7.2L12 3Z" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><polyline points="4,7.2 12,11.5 20,7.2" stroke="currentColor" stroke-width="1.6"/><line x1="12" y1="11.5" x2="12" y2="21" stroke="currentColor" stroke-width="1.6"/>',
    truck:   '<rect x="2" y="6" width="13" height="10" rx="1.5" stroke="currentColor" stroke-width="1.7"/><path d="M15 9h4l3 3.5V16h-7V9Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="6.5" cy="17.5" r="2" stroke="currentColor" stroke-width="1.6"/><circle cx="18" cy="17.5" r="2" stroke="currentColor" stroke-width="1.6"/>',
    upgrade: '<path d="M12 19V5m0 0l-5 5m5-5l5 5" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/><line x1="5" y1="20" x2="19" y2="20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    radio:   '<rect x="3" y="8" width="18" height="12" rx="2" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.8"/><line x1="7" y1="8" x2="16" y2="3.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="8" cy="14" r="2.6" stroke="currentColor" stroke-width="1.5"/><line x1="13" y1="12" x2="18" y2="12" stroke="currentColor" stroke-width="1.5"/><line x1="13" y1="15.5" x2="18" y2="15.5" stroke="currentColor" stroke-width="1.5"/>',
    gear:    '<circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.8"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.6 1.6 0 0 0-1.4 1Z" stroke="currentColor" stroke-width="1.5"/>',
    clock:   '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8"/><polyline points="12,7 12,12 15.5,14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    search:  '<circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="1.9"/><line x1="16" y1="16" x2="20.5" y2="20.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    left:    '<polyline points="15,6 9,12 15,18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    right:   '<polyline points="9,6 15,12 9,18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    save:    '<path d="M5 4h11l3 3v13H5V4Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><rect x="8" y="4" width="7" height="5" stroke="currentColor" stroke-width="1.5"/><rect x="8" y="13" width="8" height="7" stroke="currentColor" stroke-width="1.5"/>',
    upload:  '<path d="M12 16V4m0 0l-4 4m4-4l4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" stroke="currentColor" stroke-width="1.8"/>',
    scan:    '<path d="M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><line x1="7" y1="12" x2="17" y2="12" stroke="#f87171" stroke-width="2"/>',
    spark:   '<path d="M12 3l2.2 6.2L20 12l-5.8 2.8L12 21l-2.2-6.2L4 12l5.8-2.8L12 3Z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.6"/>'
  });

  function renderIconSvg(name, size = 16) {
    const s = Math.max(12, Math.min(36, Number(size) || 16));
    const p = SVG_PATHS[name] || SVG_PATHS.cash;
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${p}</svg>`;
  }

  // =========================================================================
  // 3. PROCEDURALNE FAKTURY MATERIAŁÓW (BOAZERIA PRL, STAL MŁOTKOWANA, PŁYTA)
  // =========================================================================
  const patternCache = {};

  function getWoodPattern(ctx) {
    if (patternCache.wood) return patternCache.wood;
    const tile = makeOffscreen(140, 220, (g, w, h) => {
      const bg = g.createLinearGradient(0, 0, w, 0);
      bg.addColorStop(0, '#4f331c');
      bg.addColorStop(0.5, '#5e3d23');
      bg.addColorStop(1, '#482d18');
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);

      // Pionowe klepki lakierowanej boazerii PRL
      const plankW = 35;
      for (let x = 0; x < w; x += plankW) {
        const shade = ((x / plankW) % 2 === 0) ? 'rgba(255,220,170,0.045)' : 'rgba(0,0,0,0.06)';
        g.fillStyle = shade;
        g.fillRect(x, 0, plankW, h);

        // Słoje drewna
        g.strokeStyle = 'rgba(34, 18, 7, 0.24)';
        g.lineWidth = 1;
        for (let s = 0; s < 5; s++) {
          const sx = x + 5 + s * 6;
          g.beginPath();
          g.moveTo(sx, 0);
          g.bezierCurveTo(sx + 3, h * 0.33, sx - 3, h * 0.66, sx + 1, h);
          g.stroke();
        }
        // Sęk
        if (x === 35 || x === 105) {
          g.strokeStyle = 'rgba(28, 14, 5, 0.34)';
          g.beginPath();
          g.ellipse(x + 17, x === 35 ? 68 : 154, 4, 9, 0.1, 0, Math.PI * 2);
          g.stroke();
        }
        // Faza między deskami
        g.fillStyle = 'rgba(12, 6, 2, 0.55)';
        g.fillRect(x, 0, 1.5, h);
        g.fillStyle = 'rgba(255, 225, 185, 0.11)';
        g.fillRect(x + 1.5, 0, 1, h);
      }
    }, 2);
    patternCache.wood = ctx.createPattern(tile, 'repeat');
    return patternCache.wood;
  }

  function getGreenSteelPattern(ctx) {
    if (patternCache.greenSteel) return patternCache.greenSteel;
    const tile = makeOffscreen(96, 96, (g, w, h) => {
      g.fillStyle = '#1b4032';
      g.fillRect(0, 0, w, h);
      // Efekt farby młotkowanej z dawnych kiosków Ruch
      for (let i = 0; i < 110; i++) {
        const px = ((i * 53 + 17) % w);
        const py = ((i * 37 + 29) % h);
        const r = 1.5 + (i % 4) * 0.9;
        g.fillStyle = (i & 1) ? 'rgba(255, 255, 255, 0.04)' : 'rgba(5, 18, 12, 0.12)';
        g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fill();
      }
      // Drobna ryska lakieru
      g.strokeStyle = 'rgba(203, 213, 225, 0.08)';
      g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(14, 26); g.lineTo(38, 30); g.moveTo(64, 70); g.lineTo(82, 66); g.stroke();
    }, 2);
    patternCache.greenSteel = ctx.createPattern(tile, 'repeat');
    return patternCache.greenSteel;
  }

  function getPegboardPattern(ctx) {
    if (patternCache.pegboard) return patternCache.pegboard;
    const tile = makeOffscreen(36, 36, (g, w, h) => {
      g.fillStyle = '#6e4c2e';
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,0.03)';
      g.fillRect(0, 0, w, 1);
      g.fillStyle = '#29180a';
      g.beginPath(); g.arc(18, 18, 2.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,230,190,0.12)';
      g.beginPath(); g.arc(18.7, 18.8, 1.8, 0.2, Math.PI * 0.9); g.fill();
    }, 2);
    patternCache.pegboard = ctx.createPattern(tile, 'repeat');
    return patternCache.pegboard;
  }

  // =========================================================================
  // 4. WALUTA BANKU MECEPY — 6 BANKNOTÓW (KRÓLOWIE RODU MECEPYCH) + 9 MONET
  // =========================================================================
  function drawMecepyKingPortrait(ctx, style, cx, cy, scale = 1.0, gag = null) {
    if (!style) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Płaszcz królewski
    ctx.fillStyle = style.cape || '#4d371d';
    ctx.beginPath();
    ctx.moveTo(-22, 24); ctx.quadraticCurveTo(-20, 4, -8, 2);
    ctx.lineTo(8, 2); ctx.quadraticCurveTo(20, 4, 22, 24);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)'; ctx.lineWidth = 1.4; ctx.stroke();

    // Gronostajowy kołnierz
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.ellipse(0, 5, 13, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#18181b';
    ctx.fillRect(-7, 4, 2, 2); ctx.fillRect(0, 5, 2, 2); ctx.fillRect(6, 4, 2, 2);

    // Włosy tylne króla
    ctx.fillStyle = style.hair || '#3b2416';
    ctx.beginPath(); ctx.ellipse(0, -10, 14.5, 15.5, 0, 0, Math.PI * 2); ctx.fill();

    // Twarz
    ctx.fillStyle = style.skin || '#ecc8a0';
    ctx.strokeStyle = 'rgba(40, 20, 8, 0.65)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.ellipse(0, -10, 11.5, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Broda / Wąsy władcy
    ctx.fillStyle = style.hair || '#3b2416';
    if (style.beard === 'long' || style.beard === 'full') {
      const len = style.beard === 'long' ? 10 : 4;
      ctx.beginPath();
      ctx.moveTo(-10, -7); ctx.quadraticCurveTo(-9, 6 + len, 0, 8 + len);
      ctx.quadraticCurveTo(9, 6 + len, 10, -7); ctx.closePath(); ctx.fill();
    } else if (style.beard === 'short') {
      ctx.beginPath(); ctx.arc(0, -6, 10.5, 0.25, Math.PI - 0.25); ctx.fill();
    } else if (style.beard === 'goatee') {
      ctx.beginPath(); ctx.ellipse(0, 2, 4.5, 5, 0, 0, Math.PI * 2); ctx.fill();
    }

    if (style.beard === 'mustache_big' || style.beard === 'sarmatian' || style.beard === 'full' || style.beard === 'long') {
      ctx.beginPath();
      if (style.beard === 'sarmatian') {
        ctx.moveTo(0, -5); ctx.quadraticCurveTo(-8, -7, -14, -1); ctx.quadraticCurveTo(-6, -2, 0, -2);
        ctx.quadraticCurveTo(6, -2, 14, -1); ctx.quadraticCurveTo(8, -7, 0, -5);
      } else {
        ctx.ellipse(0, -4, 8, 2.6, 0, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    // Oczy i brwi
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-5.5, -13, 2.2, 2.2);
    ctx.fillRect(3.3, -13, 2.2, 2.2);
    ctx.strokeStyle = style.hair || '#27272a'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (style.expr === 'stern') {
      ctx.moveTo(-7.5, -16.5); ctx.lineTo(-2.5, -14.5);
      ctx.moveTo(7.5, -16.5); ctx.lineTo(2.5, -14.5);
    } else {
      ctx.moveTo(-7.5, -15.5); ctx.lineTo(-2.5, -15.5);
      ctx.moveTo(2.5, -15.5); ctx.lineTo(7.5, -15.5);
    }
    ctx.stroke();

    // Monokl Zygmunta Mecepy Bogatego
    if (style.monocle) {
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(4.5, -12, 4.2, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8.5, -10); ctx.lineTo(10, 4); ctx.stroke();
    }

    // Fałszywka: podrobiony portret króla!
    if (gag === 'sunglasses') {
      ctx.fillStyle = '#090d16';
      ctx.fillRect(-9.5, -15, 8.5, 5.5);
      ctx.fillRect(1.0, -15, 8.5, 5.5);
      ctx.fillRect(-1.5, -13.5, 3, 1.5);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(-8, -14, 2.5, 1.5); ctx.fillRect(2.5, -14, 2.5, 1.5);
    } else if (gag === 'clown_nose') {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(0, -8.5, 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(-1.2, -9.8, 1.3, 0, Math.PI * 2); ctx.fill();
    }

    // Korona Rodu Mecepych (chyba że to fałszywka bez korony!)
    if (gag !== 'no_crown') {
      const crownH = style.crown === 'imperial' || style.crown === 'gold_tall' ? 12 : 9;
      ctx.fillStyle = '#eab308';
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-10.5, -20);
      ctx.lineTo(-11.5, -20 - crownH);
      ctx.lineTo(-5.5, -20 - crownH * 0.45);
      ctx.lineTo(0, -20 - crownH - 2.5);
      ctx.lineTo(5.5, -20 - crownH * 0.45);
      ctx.lineTo(11.5, -20 - crownH);
      ctx.lineTo(10.5, -20);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      // Klejnot na środku korony
      ctx.fillStyle = style.crown === 'imperial' ? '#ef4444' : '#38bdf8';
      ctx.beginPath(); ctx.arc(0, -22.5, 1.8, 0, Math.PI * 2); ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Rysuje autorski banknot BANKU MECEPY (prawdziwy lub z wadą fałszywki).
   * Wymiary proporcjonalne: np. 136×68 (w szufladzie/tacce) lub 360×180 (pod lupą!).
   */
  function drawMecepyBanknote(ctx, noteObj, x, y, w, h) {
    const dane = D();
    const realSpec = dane.BANKNOTE_MAP.get(noteObj.valueGr) || dane.BANKNOTES[0];
    const colorSpec = (noteObj.isFake && noteObj.defect === 'wrong_color' && noteObj.wrongColorValueGr)
      ? (dane.BANKNOTE_MAP.get(noteObj.wrongColorValueGr) || realSpec)
      : realSpec;

    const bankTitle = (noteObj.isFake && noteObj.defect === 'typo' && noteObj.fakeBankText)
      ? noteObj.fakeBankText
      : 'BANK MECEPY';
    const hasStrip = !(noteObj.isFake && noteObj.defect === 'no_strip');
    const portraitGag = (noteObj.isFake && noteObj.defect === 'portrait') ? noteObj.fakePortraitGag : null;

    ctx.save();
    ctx.translate(x, y);
    const sx = w / 220;
    const sy = h / 110;
    ctx.scale(sx, sy);

    // 1. Papier banknotowy z delikatnym gradientem i cieniem
    const paperG = ctx.createLinearGradient(0, 0, 220, 110);
    paperG.addColorStop(0, colorSpec.bg);
    paperG.addColorStop(0.55, '#f5f0e4');
    paperG.addColorStop(1, colorSpec.bg);
    ctx.fillStyle = paperG;
    roundedRect(ctx, 0, 0, 220, 110, 5);
    ctx.fill();

    // 2. Ornamenty giloszowe w tle (fale bezpieczeństwa)
    ctx.save();
    roundedRect(ctx, 4, 4, 212, 102, 3);
    ctx.clip();
    ctx.strokeStyle = colorSpec.bgDark;
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 1.2;
    for (let gy = 10; gy < 106; gy += 8) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      for (let gx = 0; gx <= 220; gx += 22) {
        ctx.quadraticCurveTo(gx + 11, gy + ((gx % 44 === 0) ? 5 : -5), gx + 22, gy);
      }
      ctx.stroke();
    }
    // Prawy pas koloru nominału
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = colorSpec.bgDark;
    ctx.fillRect(166, 0, 54, 110);
    ctx.fillStyle = colorSpec.accent;
    ctx.fillRect(0, 0, 220, 19);
    ctx.restore();

    // 3. Znak wodny (korona Mecepych po lewej)
    ctx.save();
    ctx.globalAlpha = 0.15;
    ctx.fillStyle = colorSpec.accent;
    ctx.beginPath();
    ctx.moveTo(22, 74); ctx.lineTo(18, 54); ctx.lineTo(29, 62); ctx.lineTo(36, 48);
    ctx.lineTo(43, 62); ctx.lineTo(54, 54); ctx.lineTo(50, 74); ctx.closePath(); ctx.fill();
    ctx.restore();

    // 4. Pionowy pasek zabezpieczający (brak = fałszywka!)
    if (hasStrip) {
      const stripG = ctx.createLinearGradient(64, 0, 71, 110);
      stripG.addColorStop(0, colorSpec.strip);
      stripG.addColorStop(0.5, '#ffffff');
      stripG.addColorStop(1, colorSpec.strip);
      ctx.fillStyle = stripG;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(64, 19, 5, 87);
      ctx.globalAlpha = 1;
    }

    // 5. Ramka ozdobna
    ctx.strokeStyle = colorSpec.accent;
    ctx.lineWidth = 2.0;
    roundedRect(ctx, 2, 2, 216, 106, 4);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 0.8;
    roundedRect(ctx, 5, 5, 210, 100, 3);
    ctx.stroke();

    // 6. Napis emitenta u góry (tu czai się literówka w fałszywkach!)
    ctx.fillStyle = '#fef9c3';
    ctx.font = '800 10.5px "Space Grotesk", Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`WYDANO PRZEZ ${bankTitle}`, 10, 13.5);

    // 7. Medalion i portret króla z Rodu Mecepych
    ctx.fillStyle = 'rgba(255, 250, 238, 0.92)';
    ctx.strokeStyle = colorSpec.bgDark;
    ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.ellipse(116, 61, 31, 35, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.save();
    ctx.beginPath(); ctx.ellipse(116, 61, 29, 33, 0, 0, Math.PI * 2); ctx.clip();
    drawMecepyKingPortrait(ctx, realSpec.kingStyle, 116, 69, 1.04, portraitGag);
    ctx.restore();

    // Podpis króla pod medalionem
    ctx.fillStyle = colorSpec.accent;
    ctx.font = '700 6.5px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(realSpec.kingName.toUpperCase(), 116, 102.5);

    // 8. Wielki nominał w rogach (zawsze prawdziwa kwota z noteObj!)
    ctx.fillStyle = colorSpec.accent;
    ctx.font = '800 26px "Space Grotesk", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(realSpec.short, 11, 46);
    ctx.font = '700 9px "Space Grotesk", sans-serif';
    ctx.fillText('ZŁOTYCH', 11, 56);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(realSpec.short, 193, 46);
    ctx.font = '700 9px "Space Grotesk", sans-serif';
    ctx.fillText('PLN', 193, 58);

    // Numer seryjny u dołu po lewej
    ctx.fillStyle = hasStrip ? '#991b1b' : 'rgba(153, 27, 27, 0.35)';
    ctx.font = '700 8px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(noteObj.serial || `${realSpec.serialPrefix}482910`, 10, 99);

    ctx.restore();
  }

  function drawMecepyCoin(ctx, coinSpec, cx, cy, rOverride = null) {
    if (!coinSpec) return;
    const r = rOverride || coinSpec.r || 15;
    ctx.save();
    ctx.translate(cx, cy);

    // Cień monety
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath(); ctx.arc(1.5, 2.2, r, 0, Math.PI * 2); ctx.fill();

    // Zewnętrzny pierścień
    const og = ctx.createLinearGradient(-r, -r, r, r);
    og.addColorStop(0, '#ffffff');
    og.addColorStop(0.35, coinSpec.outer);
    og.addColorStop(1, coinSpec.rim);
    ctx.fillStyle = og;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = coinSpec.rim; ctx.lineWidth = 1.2; ctx.stroke();

    // Środek (dwukolorowy dla 2 i 5 zł)
    ctx.fillStyle = coinSpec.inner;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2); ctx.fill();

    // Napis nominału
    ctx.fillStyle = '#0f172a';
    ctx.font = `800 ${Math.max(8, Math.round(r * 0.68))}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(coinSpec.short, 0, 0.5);
    ctx.restore();
  }

  const noteThumbCache = new Map();
  function getBanknoteDataUrl(noteObj, w = 260, h = 130) {
    const key = `${noteObj.valueGr}_${noteObj.isFake ? 1 : 0}_${noteObj.defect || ''}_${noteObj.fakeBankText || ''}_${noteObj.wrongColorValueGr || ''}_${noteObj.fakePortraitGag || ''}_${noteObj.serial || ''}_${w}`;
    if (noteThumbCache.has(key)) return noteThumbCache.get(key);
    const c = makeOffscreen(w, h, (g) => {
      drawMecepyBanknote(g, noteObj, 0, 0, w, h);
    }, 2);
    const url = c.toDataURL('image/png');
    if (noteThumbCache.size > 48) noteThumbCache.clear();
    noteThumbCache.set(key, url);
    return url;
  }
  // === KONIEC CZĘŚCI 1/3 — WKLEJ CZĘŚĆ 2/3 BEZPOŚREDNIO PONIŻEJ ===
  // =========================================================================
  // 5. ŻYWA ULICA ZA OKIENKIEM (PARALAKSA, WIELKA PŁYTA, PORA DNIA, DESZCZ)
  // =========================================================================
  function lerpColor(hexA, hexB, t) {
    const p = clamp(t, 0, 1);
    const a = parseInt(hexA.slice(1), 16);
    const b = parseInt(hexB.slice(1), 16);
    const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * p);
    const g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * p);
    const bl = Math.round((a & 255) + ((b & 255) - (a & 255)) * p);
    return `rgb(${r},${g},${bl})`;
  }

  function getSkyPalette(dayRatio, weather) {
    // 0.00 = poranek (7:00), 0.45 = południe, 0.76 = złota godzina, 1.00 = wieczór (20:30)
    let top, mid, bot, duskFactor;
    if (dayRatio < 0.30) {
      const t = dayRatio / 0.30;
      top = lerpColor('#1e3a5f', '#2563eb', t);
      mid = lerpColor('#93708d', '#60a5fa', t);
      bot = lerpColor('#f7b28b', '#dbeafe', t);
      duskFactor = (1 - t) * 0.25;
    } else if (dayRatio < 0.65) {
      const t = (dayRatio - 0.30) / 0.35;
      top = lerpColor('#2563eb', '#1d4ed8', t);
      mid = lerpColor('#60a5fa', '#7dd3fc', t);
      bot = lerpColor('#dbeafe', '#fef3c7', t);
      duskFactor = 0;
    } else if (dayRatio < 0.85) {
      const t = (dayRatio - 0.65) / 0.20;
      top = lerpColor('#1d4ed8', '#1e1b4b', t);
      mid = lerpColor('#7dd3fc', '#b45309', t);
      bot = lerpColor('#fef3c7', '#fb923c', t);
      duskFactor = t * 0.65;
    } else {
      const t = (dayRatio - 0.85) / 0.15;
      top = lerpColor('#1e1b4b', '#070b1a', t);
      mid = lerpColor('#b45309', '#1e293b', t);
      bot = lerpColor('#fb923c', '#334155', t);
      duskFactor = 0.65 + t * 0.35;
    }

    if (weather === 'rain') {
      top = lerpColor(top, '#1e293b', 0.62);
      mid = lerpColor(mid, '#334155', 0.62);
      bot = lerpColor(bot, '#475569', 0.55);
      duskFactor = Math.max(duskFactor, 0.42);
    } else if (weather === 'cloudy') {
      top = lerpColor(top, '#3b4a5e', 0.35);
      mid = lerpColor(mid, '#64748b', 0.32);
    }
    return { top, mid, bot, duskFactor };
  }

  function drawStreetAndSky(ctx, session, state, time, cameraX) {
    const wr = LAYOUT.windowRect;
    const dayRatio = clamp((session.dayTimeSec || 0) / Math.max(1, session.dayDurationSec || 210), 0, 1);
    const sky = getSkyPalette(dayRatio, session.weather);
    const pxFar = (cameraX - 1200) * 0.045;
    const pxMid = (cameraX - 1200) * 0.085;

    ctx.save();
    ctx.beginPath();
    ctx.rect(wr.x, wr.y, wr.w, wr.h);
    ctx.clip();

    // 1. Niebo z płynną zmianą pory dnia
    const sg = ctx.createLinearGradient(0, wr.y, 0, wr.y + wr.h);
    sg.addColorStop(0, sky.top);
    sg.addColorStop(0.55, sky.mid);
    sg.addColorStop(1, sky.bot);
    ctx.fillStyle = sg;
    ctx.fillRect(wr.x, wr.y, wr.w, wr.h);

    // Gwiazdy po zmroku
    if (sky.duskFactor > 0.55 && session.weather !== 'rain') {
      const starA = (sky.duskFactor - 0.55) / 0.45;
      for (let i = 0; i < 24; i++) {
        const sx = wr.x + ((i * 73 + 19) % wr.w);
        const sy = wr.y + ((i * 41 + 11) % 95);
        const tw = 0.45 + 0.55 * Math.sin(time * 2.3 + i * 1.4);
        ctx.fillStyle = `rgba(255, 250, 235, ${(starA * tw * 0.85).toFixed(2)})`;
        ctx.fillRect(sx, sy, 1.8, 1.8);
      }
    }

    // Słońce / Księżyc
    if (session.weather !== 'rain') {
      const orbX = wr.x + 80 + dayRatio * (wr.w - 150) - pxFar * 0.5;
      const orbY = wr.y + 78 - Math.sin(dayRatio * Math.PI) * 46;
      const isNight = dayRatio > 0.86;
      const og = ctx.createRadialGradient(orbX, orbY, 4, orbX, orbY, isNight ? 32 : 52);
      og.addColorStop(0, isNight ? '#fef9c3' : '#fffbeb');
      og.addColorStop(0.35, isNight ? 'rgba(186,230,253,0.35)' : 'rgba(251,191,36,0.42)');
      og.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = og;
      ctx.beginPath(); ctx.arc(orbX, orbY, isNight ? 32 : 52, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = isNight ? '#fef9c3' : '#fef08a';
      ctx.beginPath(); ctx.arc(orbX, orbY, isNight ? 10 : 14, 0, Math.PI * 2); ctx.fill();
    }

    // Dryfujące chmury
    for (let c = 0; c < 4; c++) {
      const cw = 90 + (c % 2) * 45;
      const cx = wr.x + (((c * 175 + time * (6 + c * 2) - pxFar) % (wr.w + cw * 2)) + (wr.w + cw * 2)) % (wr.w + cw * 2) - cw;
      const cy = wr.y + 26 + (c % 3) * 22;
      ctx.fillStyle = session.weather === 'rain' ? 'rgba(30, 41, 59, 0.52)' : 'rgba(248, 250, 252, 0.28)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw * 0.5, 13, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cw * 0.22, cy + 4, cw * 0.34, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Blok z wielkiej płyty w tle (ikona polskiego osiedla!)
    const blkLeft = wr.x + 26 - pxFar;
    const blkTop = wr.y + 52;
    const blkW = 290;
    const blkH = 158;
    ctx.fillStyle = lerpColor('#8d99a6', '#283142', sky.duskFactor);
    ctx.fillRect(blkLeft, blkTop, blkW, blkH);
    // Boczna ściana szczytowa z cieniem
    ctx.fillStyle = lerpColor('#6f7b8a', '#1d2433', sky.duskFactor);
    ctx.fillRect(blkLeft + blkW, blkTop + 4, 28, blkH - 4);
    // Linie spoin wielkiej płyty
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.24)';
    ctx.lineWidth = 1;
    for (let gx = blkLeft + 36; gx < blkLeft + blkW; gx += 36) {
      ctx.beginPath(); ctx.moveTo(gx, blkTop); ctx.lineTo(gx, blkTop + blkH); ctx.stroke();
    }
    for (let gy = blkTop + 28; gy < blkTop + blkH; gy += 28) {
      ctx.beginPath(); ctx.moveTo(blkLeft, gy); ctx.lineTo(blkLeft + blkW, gy); ctx.stroke();
    }
    // Anteny na dachu bloku
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(blkLeft + 44, blkTop); ctx.lineTo(blkLeft + 44, blkTop - 16);
    ctx.moveTo(blkLeft + 36, blkTop - 11); ctx.lineTo(blkLeft + 52, blkTop - 11);
    ctx.moveTo(blkLeft + 188, blkTop); ctx.lineTo(blkLeft + 188, blkTop - 20);
    ctx.moveTo(blkLeft + 178, blkTop - 14); ctx.lineTo(blkLeft + 198, blkTop - 14);
    ctx.stroke();

    // Okna i balkony bloku (zapalają się ciepłym światłem o zmierzchu!)
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 7; col++) {
        const ox = blkLeft + 11 + col * 39;
        const oy = blkTop + 10 + row * 31;
        const seed = (row * 13 + col * 7) % 11;
        const lit = sky.duskFactor > 0.35 && ((seed + session.day) % 3 !== 0);
        ctx.fillStyle = lit ? (seed % 2 === 0 ? '#fde68a' : '#fef08a') : lerpColor('#334155', '#111827', sky.duskFactor);
        ctx.fillRect(ox, oy, 22, 14);
        ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 0.8;
        ctx.strokeRect(ox, oy, 22, 14);
        // Mała barierka balkonu na parzystych kolumnach
        if (col % 2 === 1) {
          ctx.fillStyle = lerpColor('#64748b', '#1e293b', sky.duskFactor);
          ctx.fillRect(ox - 2, oy + 12, 26, 8);
          ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.strokeRect(ox - 2, oy + 12, 26, 8);
        }
      }
    }

    // Drugi niższy pawilon / blok po prawej
    const p2x = wr.x + 372 - pxFar;
    const p2y = wr.y + 84;
    ctx.fillStyle = lerpColor('#a6957e', '#2d2936', sky.duskFactor);
    ctx.fillRect(p2x, p2y, 175, 126);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        const lit = sky.duskFactor > 0.4 && ((r + c + session.day) % 2 === 0);
        ctx.fillStyle = lit ? '#fed7aa' : '#1e293b';
        ctx.fillRect(p2x + 14 + c * 38, p2y + 14 + r * 30, 22, 15);
      }
    }

    // 3. Drzewa osiedlowe kołyszące się na wietrze
    const drawTree = (tx, ty, rad) => {
      const sway = Math.sin(time * 1.6 + tx * 0.05) * 2.5;
      ctx.fillStyle = lerpColor('#4a321d', '#1c1512', sky.duskFactor);
      ctx.fillRect(tx - 4, ty - 28, 8, 34);
      ctx.fillStyle = lerpColor('#2d5a34', '#102418', sky.duskFactor);
      ctx.beginPath();
      ctx.arc(tx + sway, ty - 42, rad, 0, Math.PI * 2);
      ctx.arc(tx - rad * 0.55 + sway * 0.7, ty - 34, rad * 0.74, 0, Math.PI * 2);
      ctx.arc(tx + rad * 0.58 + sway * 0.8, ty - 35, rad * 0.72, 0, Math.PI * 2);
      ctx.fill();
    };
    drawTree(wr.x + 42 - pxMid, wr.y + 216, 28);
    drawTree(wr.x + 356 - pxMid, wr.y + 214, 24);
    drawTree(wr.x + 536 - pxMid, wr.y + 218, 30);

    // 4. Ulica (asfalt) + chodnik z płyt chodnikowych PRL
    const roadY = wr.y + 204;
    ctx.fillStyle = lerpColor('#475569', '#1e2430', sky.duskFactor);
    ctx.fillRect(wr.x, roadY, wr.w, 34);
    // Przerywana linia na jezdni
    ctx.fillStyle = 'rgba(241, 245, 249, 0.45)';
    for (let rx = wr.x - 10; rx < wr.x + wr.w + 30; rx += 46) {
      ctx.fillRect(rx - (pxMid % 46), roadY + 15, 22, 3);
    }

    // Przejeżdżające auta / autobus miejski na jezdni!
    const vehicleCycle = (time * 54) % 1500;
    if (vehicleCycle < 760) {
      const vx = wr.x - 140 + vehicleCycle;
      const isBus = Math.floor((time * 54) / 1500) % 3 === 0;
      if (isBus) {
        // Klasyczny autobus miejski czerwono-kremowy
        ctx.fillStyle = '#b91c1c';
        roundedRect(ctx, vx, roadY - 26, 114, 34, 4); ctx.fill();
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(vx + 2, roadY - 24, 110, 15);
        ctx.fillStyle = sky.duskFactor > 0.35 ? '#fde68a' : '#1e293b';
        for (let wx = 8; wx < 98; wx += 22) ctx.fillRect(vx + wx, roadY - 22, 16, 11);
        ctx.fillStyle = '#090d16';
        ctx.beginPath(); ctx.arc(vx + 24, roadY + 8, 7, 0, Math.PI * 2); ctx.arc(vx + 88, roadY + 8, 7, 0, Math.PI * 2); ctx.fill();
        if (sky.duskFactor > 0.35) {
          ctx.fillStyle = 'rgba(254, 240, 138, 0.42)';
          ctx.beginPath(); ctx.moveTo(vx + 114, roadY - 2); ctx.lineTo(vx + 154, roadY - 10); ctx.lineTo(vx + 154, roadY + 8); ctx.closePath(); ctx.fill();
        }
      } else {
        // Samochód osobowy
        const carCols = ['#0284c7', '#d97706', '#e2e8f0', '#16a34a'];
        ctx.fillStyle = carCols[Math.floor((time * 54) / 1500) % carCols.length];
        roundedRect(ctx, vx, roadY - 12, 54, 18, 4); ctx.fill();
        ctx.beginPath(); ctx.moveTo(vx + 10, roadY - 12); ctx.lineTo(vx + 17, roadY - 22); ctx.lineTo(vx + 39, roadY - 22); ctx.lineTo(vx + 45, roadY - 12); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(vx + 17, roadY - 20, 20, 8);
        ctx.fillStyle = '#090d16';
        ctx.beginPath(); ctx.arc(vx + 12, roadY + 6, 5.5, 0, Math.PI * 2); ctx.arc(vx + 42, roadY + 6, 5.5, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Przystanek autobusowy po prawej stronie ulicy
    const stopX = wr.x + 412 - pxMid;
    ctx.fillStyle = '#334155';
    ctx.fillRect(stopX, roadY - 52, 4, 58);
    ctx.fillStyle = '#dc2626';
    roundedRect(ctx, stopX - 10, roadY - 58, 24, 20, 3); ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(stopX - 7, roadY - 54, 18, 12);
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 8px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BUS', stopX + 2, roadY - 45);

    // Chodnik (płyty betonowe)
    ctx.fillStyle = lerpColor('#94a3b8', '#334155', sky.duskFactor);
    ctx.fillRect(wr.x, roadY + 32, wr.w, wr.y + wr.h - (roadY + 32));
    ctx.fillStyle = lerpColor('#64748b', '#1e293b', sky.duskFactor);
    ctx.fillRect(wr.x, roadY + 30, wr.w, 4);

    // Latarnie uliczne (zapalają się o zmierzchu i w deszczu)
    const lampXs = [wr.x + 126 - pxMid, wr.x + 470 - pxMid];
    for (let i = 0; i < lampXs.length; i++) {
      const lx = lampXs[i];
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(lx, roadY + 30); ctx.lineTo(lx, wr.y + 38); ctx.lineTo(lx + 16, wr.y + 38); ctx.stroke();
      ctx.fillStyle = sky.duskFactor > 0.38 ? '#fef08a' : '#94a3b8';
      ctx.fillRect(lx + 10, wr.y + 38, 12, 4);
      if (sky.duskFactor > 0.38) {
        const lg = ctx.createRadialGradient(lx + 16, wr.y + 42, 3, lx + 16, wr.y + 52, 75);
        lg.addColorStop(0, `rgba(253, 224, 71, ${(0.36 * sky.duskFactor).toFixed(2)})`);
        lg.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(lx + 16, wr.y + 52, 75, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 5. Kolejka klientów za szybą (widoczni czekający na obsługę!)
    const kli = C();
    const queue = (state && Array.isArray(state.queue)) ? state.queue : [];
    for (let q = Math.min(2, queue.length - 1); q >= 0; q--) {
      const qCli = queue[q];
      const qx = wr.x + 132 - q * 54 + Math.sin(time * 1.1 + q) * 2;
      const qy = wr.y + wr.h - 24 - q * 6;
      if (kli && typeof kli.drawQueueSilhouette === 'function') {
        kli.drawQueueSilhouette(ctx, qCli, qx, qy, 0.56 - q * 0.08, time);
      }
    }

    // 6. AKTYWNY KLIENT W OKIENKU!
    const active = state && state.activeClient;
    if (active && kli && typeof kli.drawClient === 'function') {
      let offsetX = 0;
      if (active.state === 'entering') {
        const ease = 1 - Math.pow(1 - clamp(active.enterProgress || 0, 0, 1), 3);
        offsetX = (1 - ease) * -230;
      } else if (active.state === 'leaving') {
        const ease = Math.pow(clamp(active.leaveProgress || 0, 0, 1), 2);
        offsetX = ease * 260;
      }
      const cx = wr.x + wr.w * 0.5 + offsetX;
      const cy = wr.y + wr.h + 10;
      kli.drawClient(ctx, active, cx, cy, 1.08, time);
    }

    // 7. Szyld LED odbicie na szybie z góry (jeśli ulepszony!)
    if (D().hasUpgrade(session, 'eq_led_sign')) {
      const ledGlow = ctx.createLinearGradient(0, wr.y, 0, wr.y + 58);
      ledGlow.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
      ledGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = ledGlow;
      ctx.fillRect(wr.x, wr.y, wr.w, 58);
    }

    ctx.restore();
  }

  function drawWindowGlassAndFrame(ctx, session, state, time) {
    const wr = LAYOUT.windowRect;
    const openingH = 112;
    const glassH = wr.h - openingH;

    // 1. Górna szyba okienka (z refleksami, kroplami deszczu i brudem do wycierania!)
    ctx.save();
    ctx.beginPath();
    ctx.rect(wr.x, wr.y, wr.w, glassH);
    ctx.clip();

    // Delikatny zielonkawy odcień starego szkła + ukośne bliki
    ctx.fillStyle = 'rgba(186, 230, 253, 0.06)';
    ctx.fillRect(wr.x, wr.y, wr.w, glassH);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.beginPath();
    ctx.moveTo(wr.x + 36, wr.y); ctx.lineTo(wr.x + 114, wr.y);
    ctx.lineTo(wr.x + 42, wr.y + glassH); ctx.lineTo(wr.x - 16, wr.y + glassH);
    ctx.closePath(); ctx.fill();

    ctx.beginPath();
    ctx.moveTo(wr.x + 390, wr.y); ctx.lineTo(wr.x + 428, wr.y);
    ctx.lineTo(wr.x + 356, wr.y + glassH); ctx.lineTo(wr.x + 324, wr.y + glassH);
    ctx.closePath(); ctx.fill();

    // Smugi brudu na szybie (znikają po przetarciu szmatką!)
    const dirt = clamp(Number(session.windowDirt) || 0, 0, 1);
    if (dirt > 0.04) {
      for (let i = 0; i < 9; i++) {
        const dx = wr.x + 48 + ((i * 63) % (wr.w - 96));
        const dy = wr.y + 24 + ((i * 47) % (glassH - 42));
        const r = 18 + (i % 3) * 14;
        const dg = ctx.createRadialGradient(dx, dy, 2, dx, dy, r);
        dg.addColorStop(0, `rgba(92, 76, 54, ${(dirt * 0.42).toFixed(2)})`);
        dg.addColorStop(1, 'rgba(92, 76, 54, 0)');
        ctx.fillStyle = dg;
        ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Spływające krople deszczu na szybie
    if (session.weather === 'rain') {
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.42)';
      ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 28; i++) {
        const rx = wr.x + ((i * 47 + 13) % wr.w);
        const speed = 26 + (i % 4) * 12;
        const ry = wr.y + (((time * speed + i * 37) % (glassH + 20)) - 10);
        ctx.beginPath();
        ctx.moveTo(rx, ry - 9); ctx.lineTo(rx, ry);
        ctx.stroke();
        ctx.beginPath(); ctx.arc(rx, ry, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Naklejki kioskowe na górnej szybie
    // a) Naklejka 18+ po lewej
    ctx.save();
    ctx.translate(wr.x + 16, wr.y + 16);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.90)';
    roundedRect(ctx, 0, 0, 82, 38, 4); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 13px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('18+ STOP', 41, 17);
    ctx.font = '700 6.8px Inter, sans-serif';
    ctx.fillText('ALKOHOL I TYTOŃ', 41, 29);
    ctx.restore();

    // b) Naklejka Płatność Kartą + Bank Mecepy po prawej
    ctx.save();
    ctx.translate(wr.x + wr.w - 102, wr.y + 16);
    ctx.fillStyle = 'rgba(14, 116, 144, 0.88)';
    roundedRect(ctx, 0, 0, 86, 36, 4); ctx.fill();
    ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.font = '800 8.5px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PŁATNOŚĆ KARTĄ', 43, 15);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '700 7.2px Inter, sans-serif';
    ctx.fillText('BANK MECEPY PLN', 43, 27);
    ctx.restore();

    // Dolna krawędź grubego szkła (szlifowany rant nad otworem podawczym!)
    ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
    ctx.fillRect(wr.x, wr.y + glassH - 4, wr.w, 4);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
    ctx.fillRect(wr.x, wr.y + glassH - 5, wr.w, 1);

    ctx.restore();

    // 2. Zacięta metalowa roleta (jeśli zdarzy się rano — trzeba ją kliknąć/podnieść!)
    if (session.shutterJammed) {
      const shH = 114;
      ctx.save();
      const shG = ctx.createLinearGradient(0, wr.y, 0, wr.y + shH);
      shG.addColorStop(0, '#475569'); shG.addColorStop(1, '#1e293b');
      ctx.fillStyle = shG;
      ctx.fillRect(wr.x, wr.y, wr.w, shH);
      for (let sy = wr.y + 8; sy < wr.y + shH; sy += 12) {
        ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(wr.x, sy, wr.w, 2);
        ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.fillRect(wr.x, sy + 5, wr.w, 2);
      }
      // Uchwyt rolety z pulsującą podpowiedzią
      const hRect = LAYOUT.shutterHandle;
      const pulse = 0.65 + 0.35 * Math.sin(time * 6);
      ctx.fillStyle = `rgba(245, 158, 11, ${pulse.toFixed(2)})`;
      roundedRect(ctx, hRect.x, hRect.y, hRect.w, hRect.h, 5); ctx.fill();
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#090d16';
      ctx.font = '800 10px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PODNIEŚ ROLETĘ', hRect.x + hRect.w * 0.5, hRect.y + 22);
      ctx.restore();
    }

    // 3. Ikoniczna CIEMNOZIELONA STALOWA RAMA OKIENKA RUCH (z nitami i fazowaniem)
    const frameW = 14;
    ctx.save();
    ctx.fillStyle = getGreenSteelPattern(ctx);
    // Góra, lewo, prawo ramy okiennej
    ctx.fillRect(wr.x - frameW, wr.y - frameW, wr.w + frameW * 2, frameW);
    ctx.fillRect(wr.x - frameW, wr.y, frameW, wr.h);
    ctx.fillRect(wr.x + wr.w, wr.y, frameW, wr.h);

    // Metaliczny rant i cienie ramy
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(wr.x - frameW + 1, wr.y - frameW + 1, wr.w + frameW * 2 - 2, wr.h + frameW - 2);
    ctx.strokeStyle = '#07140e';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(wr.x, wr.y, wr.w, wr.h);

    // Stalowe nity w narożnikach i po bokach ramy
    const rivets = [
      [wr.x - 7, wr.y - 7], [wr.x + wr.w + 7, wr.y - 7],
      [wr.x - 7, wr.y + 90], [wr.x + wr.w + 7, wr.y + 90],
      [wr.x - 7, wr.y + 190], [wr.x + wr.w + 7, wr.y + 190],
      [wr.x - 7, wr.y + wr.h - 16], [wr.x + wr.w + 7, wr.y + wr.h - 16]
    ];
    for (let i = 0; i < rivets.length; i++) {
      ctx.fillStyle = '#091f16';
      ctx.beginPath(); ctx.arc(rivets[i][0] + 0.8, rivets[i][1] + 0.8, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4f7a67';
      ctx.beginPath(); ctx.arc(rivets[i][0], rivets[i][1], 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.arc(rivets[i][0] - 0.8, rivets[i][1] - 0.8, 1.0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // =========================================================================
  // 6. WNĘTRZE POST-PRL-OWSKIEGO KIOSKU (BOAZERIA, JARZENIÓWKA, LODÓWKA, RADIO)
  // =========================================================================
  function drawFluorescentCeiling(ctx, session, time) {
    // Sufit i metalowa listwa nośna
    const cg = ctx.createLinearGradient(0, 0, 0, LAYOUT.ceilingH);
    cg.addColorStop(0, '#141c24');
    cg.addColorStop(1, '#222e3a');
    ctx.fillStyle = cg;
    ctx.fillRect(0, 0, WORLD_W, LAYOUT.ceilingH);
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, LAYOUT.ceilingH - 3, WORLD_W, 3);

    // 3 długie lampy jarzeniowe (Lewo, Centrum, Prawo)
    const lamps = [380, 1200, 1960];
    const flicker = Math.sin(time * 31) > 0.985 ? 0.72 : 1.0;

    for (let i = 0; i < lamps.length; i++) {
      const lx = lamps[i];
      // Oprawa jarzeniówki
      ctx.fillStyle = '#475569';
      roundedRect(ctx, lx - 146, 12, 292, 16, 4); ctx.fill();
      ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1.5; ctx.stroke();

      // Świetlówka
      ctx.fillStyle = `rgba(240, 253, 255, ${(0.95 * flicker).toFixed(2)})`;
      roundedRect(ctx, lx - 134, 24, 268, 9, 4); ctx.fill();

      // Miękki stożek światła opadający na wnętrze kiosku
      const lg = ctx.createRadialGradient(lx, 30, 18, lx, 150, 320);
      lg.addColorStop(0, `rgba(224, 248, 255, ${(0.20 * flicker).toFixed(2)})`);
      lg.addColorStop(0.55, `rgba(254, 249, 195, ${(0.07 * flicker).toFixed(2)})`);
      lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(lx - 140, 30);
      ctx.lineTo(lx + 140, 30);
      ctx.lineTo(lx + 360, 448);
      ctx.lineTo(lx - 360, 448);
      ctx.closePath();
      ctx.fill();
    }

    // Szyld LED „KIOSK MECEPY” nad okienkiem (po wykupieniu ulepszenia!)
    if (D().hasUpgrade(session, 'eq_led_sign')) {
      const sx = 1042;
      ctx.save();
      ctx.fillStyle = '#090d16';
      roundedRect(ctx, sx, 10, 316, 30, 5); ctx.fill();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2; ctx.stroke();
      ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 12;
      ctx.fillStyle = '#e0f2fe';
      ctx.font = '800 15px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★  KIOSK MECEPY · 24H  ★', sx + 158, 30);
      ctx.restore();
    }
  }

  function drawLeftWing(ctx, session, state) {
    const dane = D();
    // Płyta perforowana (pegboard) w drewnianej ramie na lewej ścianie
    ctx.save();
    ctx.fillStyle = '#2d1a0b';
    roundedRect(ctx, 84, 72, 628, 372, 6); ctx.fill();
    ctx.fillStyle = getPegboardPattern(ctx);
    roundedRect(ctx, 94, 82, 608, 352, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2; ctx.stroke();

    // Emaliowana tabliczka PRL „PRASA · ZDRAPKI · DROBIAZGI”
    ctx.fillStyle = '#14532d';
    roundedRect(ctx, 212, 76, 372, 28, 4); ctx.fill();
    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#fef9c3';
    ctx.font = '800 12px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PRASA · ZDRAPKI 18+ · ART. CODZIENNE', 398, 94.5);

    // 3 metalowe półki na prasę, zdrapki i drobiazgi
    const shelfYs = [220, 330, 432];
    for (let i = 0; i < shelfYs.length; i++) {
      const sy = shelfYs[i];
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(102, sy + 6, 592, 8);
      const sg = ctx.createLinearGradient(0, sy - 2, 0, sy + 7);
      sg.addColorStop(0, '#94a3b8'); sg.addColorStop(1, '#334155');
      ctx.fillStyle = sg;
      ctx.fillRect(102, sy - 2, 592, 9);
      ctx.fillStyle = '#475569';
      ctx.fillRect(102, sy - 5, 592, 3);
    }

    // Podświetlana ramka na Zdrapki (wiersz 1)
    const scratchUnlocked = dane.hasUpgrade(session, 'lic_press_scratch');
    ctx.fillStyle = scratchUnlocked ? 'rgba(234, 179, 8, 0.10)' : 'rgba(15, 23, 42, 0.45)';
    roundedRect(ctx, 134, 246, 444, 82, 5); ctx.fill();
    ctx.strokeStyle = scratchUnlocked ? 'rgba(253, 224, 71, 0.55)' : 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1.5; ctx.stroke();
    if (!scratchUnlocked) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '700 11px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('LICENCJA „ZDRAPKI 18+ I PRASA” — ODBLOKUJ W ULEPSZENIACH', 356, 290);
    }

    // Regał pod ladą na lewo: „PACZKA W KIOSKU” (LAYOUT.parcelsRect)
    const pr = LAYOUT.parcelsRect;
    ctx.fillStyle = '#1b1410';
    roundedRect(ctx, pr.x, pr.y, pr.w, pr.h, 6); ctx.fill();
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2.5; ctx.stroke();

    // Żółto-czarna taśma z napisem PACZKA W KIOSKU
    ctx.fillStyle = '#eab308';
    ctx.fillRect(pr.x + 2, pr.y + 2, pr.w - 4, 18);
    ctx.fillStyle = '#090d16';
    ctx.font = '800 10.5px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PACZKA W KIOSKU — ODBIÓR ZA KODEM (PRZECIĄGNIJ NA TACKĘ)', pr.x + pr.w * 0.5, pr.y + 14.5);

    // Rysowanie kartonowych paczek do odbioru
    const parcels = (session.parcels || []).filter((p) => !p.pickedUp);
    if (parcels.length === 0) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.48)';
      ctx.font = '600 12px Inter, sans-serif';
      ctx.fillText(session.day < 2 ? 'Pierwsze paczki przyjadą od Dnia 2.' : 'Wszystkie dzisiejsze paczki wydane!', pr.x + pr.w * 0.5, pr.y + 92);
    } else {
      for (let i = 0; i < parcels.length; i++) {
        const pc = parcels[i];
        if (state && state.dragging && state.dragging.kind === 'parcel' && state.dragging.parcelId === pc.id) continue;
        const r = getParcelSlotRect(i);
        drawParcelCardboard(ctx, pc, r.x, r.y, r.w, r.h);
      }
    }
    ctx.restore();
  }

  function drawParcelCardboard(ctx, parcel, x, y, w, h) {
    ctx.save();
    // Cień
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    roundedRect(ctx, x + 4, y + 6, w, h, 4); ctx.fill();

    // Karton
    const cg = ctx.createLinearGradient(x, y, x, y + h);
    cg.addColorStop(0, '#c89b6d');
    cg.addColorStop(1, parcel.color || '#9c6f44');
    ctx.fillStyle = cg;
    roundedRect(ctx, x, y, w, h, 4); ctx.fill();
    ctx.strokeStyle = '#5c3a1e'; ctx.lineWidth = 1.6; ctx.stroke();

    // Taśma pakowa
    ctx.fillStyle = 'rgba(234, 179, 8, 0.65)';
    ctx.fillRect(x + w * 0.5 - 8, y, 16, h);

    // Biała etykieta kurierska z kodem odbioru!
    ctx.fillStyle = '#f8fafc';
    roundedRect(ctx, x + 10, y + 18, w - 20, h - 36, 3); ctx.fill();
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1; ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.font = '700 8px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KOD ODBIORU', x + w * 0.5, y + 32);

    ctx.fillStyle = '#0f172a';
    ctx.font = '800 22px "Space Grotesk", monospace';
    ctx.fillText(parcel.code || '0000', x + w * 0.5, y + 57);

    // Kod kreskowy na dole etykiety
    ctx.fillStyle = '#1e293b';
    for (let bx = x + 18; bx < x + w - 18; bx += 4) {
      ctx.fillRect(bx, y + h - 30, (bx % 8 === 0) ? 2.5 : 1.2, 8);
    }
    ctx.restore();
  }

  function drawCenterEquipment(ctx, session, state, time) {
    // 1. Górna szafka 18+ nad okienkiem (Tytoń + Vape)
    ctx.save();
    ctx.fillStyle = '#1f1611';
    roundedRect(ctx, 810, 56, 774, 108, 4); ctx.fill();
    ctx.strokeStyle = '#52341c'; ctx.lineWidth = 2; ctx.stroke();
    // Dwie listwy półek
    ctx.fillStyle = '#64748b';
    ctx.fillRect(814, 110, 766, 4);
    ctx.fillRect(814, 160, 514, 4);

    // 2. Zegar cyfrowy LED z aktualną DATĄ (kluczowy przy weryfikacji 18+!)
    const cl = LAYOUT.clockRect;
    ctx.fillStyle = '#090d16';
    roundedRect(ctx, cl.x, cl.y, cl.w, cl.h, 5); ctx.fill();
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 2; ctx.stroke();

    const dayProgress = clamp((session.dayTimeSec || 0) / Math.max(1, session.dayDurationSec || 210), 0, 1);
    const totalMins = Math.floor(7 * 60 + dayProgress * (13.5 * 60)); // 07:00 -> 20:30
    const hh = Math.floor(totalMins / 60);
    const mm = totalMins % 60;
    const colon = Math.floor(time * 2) % 2 === 0 ? ':' : ' ';

    ctx.fillStyle = '#ef4444';
    ctx.shadowColor = '#ef4444'; ctx.shadowBlur = 7;
    ctx.font = '800 17px "Space Grotesk", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${String(hh).padStart(2, '0')}${colon}${String(mm).padStart(2, '0')}`, cl.x + 11, cl.y + 23);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#fde047';
    ctx.font = '700 10.5px "Space Grotesk", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(D().formatDatePl(session.date), cl.x + cl.w - 10, cl.y + 22);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 7.5px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`18+ = URODZONY DO ${String(session.date.d).padStart(2, '0')}.${String(session.date.m).padStart(2, '0')}.${session.date.y - 18}`, cl.x + cl.w * 0.5, cl.y + 39);

    // 3. Stare Radio PRL („UNITRA MECEPY”) po lewej od okienka
    const rr = LAYOUT.radioRect;
    // Antena
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(rr.x + 16, rr.y); ctx.lineTo(rr.x + 6, rr.y - 34); ctx.stroke();
    ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(rr.x + 6, rr.y - 34, 2.5, 0, Math.PI * 2); ctx.fill();

    // Drewniana obudowa radia
    const rg = ctx.createLinearGradient(rr.x, rr.y, rr.x, rr.y + rr.h);
    rg.addColorStop(0, '#78350f'); rg.addColorStop(1, '#451a03');
    ctx.fillStyle = rg;
    roundedRect(ctx, rr.x, rr.y, rr.w, rr.h, 6); ctx.fill();
    ctx.strokeStyle = '#291509'; ctx.lineWidth = 2; ctx.stroke();

    // Siatka głośnika
    ctx.fillStyle = '#1e1b18';
    roundedRect(ctx, rr.x + 8, rr.y + 8, 62, 52, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(217, 155, 82, 0.35)'; ctx.lineWidth = 1;
    for (let gy = rr.y + 13; gy < rr.y + 58; gy += 6) {
      ctx.beginPath(); ctx.moveTo(rr.x + 10, gy); ctx.lineTo(rr.x + 68, gy); ctx.stroke();
    }

    // Podświetlana skala FM + pokrętła
    const radioOn = state && state.radioOn;
    ctx.fillStyle = radioOn ? '#fef3c7' : '#334155';
    roundedRect(ctx, rr.x + 76, rr.y + 10, 44, 18, 2); ctx.fill();
    if (radioOn) {
      const needleX = rr.x + 82 + ((state.radioStation || 0) * 11) % 32;
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(needleX, rr.y + 11, 2, 16);
      // Małe pulsujące kreski dźwięku nad radiem
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.6;
      for (let b = 0; b < 3; b++) {
        const bh = 3 + Math.abs(Math.sin(time * 9 + b * 1.4)) * 7;
        ctx.beginPath(); ctx.moveTo(rr.x + 84 + b * 7, rr.y - 4); ctx.lineTo(rr.x + 84 + b * 7, rr.y - 4 - bh); ctx.stroke();
      }
    }
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath(); ctx.arc(rr.x + 88, rr.y + 45, 7, 0, Math.PI * 2); ctx.arc(rr.x + 110, rr.y + 45, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.arc(rr.x + 88, rr.y + 45, 4, 0, Math.PI * 2); ctx.arc(rr.x + 110, rr.y + 45, 4, 0, Math.PI * 2); ctx.fill();

    // 4. Szmatka na haczyku po prawej od okienka (do wycierania szyby!)
    const cr = LAYOUT.clothRect;
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath(); ctx.arc(cr.x + cr.w * 0.5, cr.y + 4, 4, 0, Math.PI * 2); ctx.fill();
    const sway = Math.sin(time * 1.8) * 1.6;
    const dirtAlert = (session.windowDirt || 0) > 0.35;
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.moveTo(cr.x + cr.w * 0.5, cr.y + 5);
    ctx.quadraticCurveTo(cr.x + cr.w * 0.12, cr.y + 38, cr.x + 8 + sway, cr.y + cr.h - 6);
    ctx.quadraticCurveTo(cr.x + cr.w * 0.5 + sway, cr.y + cr.h + 4, cr.x + cr.w - 8 + sway, cr.y + cr.h - 10);
    ctx.quadraticCurveTo(cr.x + cr.w * 0.88, cr.y + 38, cr.x + cr.w * 0.5, cr.y + 5);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = dirtAlert ? '#fde047' : '#0369a1';
    ctx.lineWidth = dirtAlert ? 2.2 : 1.5; ctx.stroke();
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '700 8px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(dirtAlert ? 'PRZETRZYJ!' : 'SZMATKA', cr.x + cr.w * 0.5, cr.y + cr.h + 12);

    ctx.restore();
  }

  function drawRightWing(ctx, session, time) {
    const dane = D();
    const fr = LAYOUT.fridgeRect;

    // 1. ZAPAROWANA WITRYNA LODÓWKI (MAŁPKI 18+, ENERGETYKI, NAPOJE)
    ctx.save();
    // Cień za lodówką
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    roundedRect(ctx, fr.x + 8, fr.y + 8, fr.w, fr.h, 8); ctx.fill();

    // Obudowa lodówki (kremowo-stalowa)
    const fg = ctx.createLinearGradient(fr.x, fr.y, fr.x + fr.w, fr.y);
    fg.addColorStop(0, '#cbd5e1'); fg.addColorStop(0.5, '#e2e8f0'); fg.addColorStop(1, '#94a3b8');
    ctx.fillStyle = fg;
    roundedRect(ctx, fr.x, fr.y, fr.w, fr.h, 8); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 2.5; ctx.stroke();

    // Górny podświetlany baner lodówki
    const banG = ctx.createLinearGradient(fr.x + 12, fr.y + 10, fr.x + fr.w - 12, fr.y + 42);
    banG.addColorStop(0, '#0369a1'); banG.addColorStop(0.5, '#0284c7'); banG.addColorStop(1, '#0c4a6e');
    ctx.fillStyle = banG;
    roundedRect(ctx, fr.x + 12, fr.y + 10, fr.w - 24, 34, 4); ctx.fill();
    ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 13px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ZIMNE NAPOJE · MAŁPKI 18+', fr.x + fr.w * 0.5, fr.y + 32);

    // Chłodne błękitne wnętrze witryny
    const inX = fr.x + 14;
    const inY = fr.y + 52;
    const inW = fr.w - 28;
    const inH = fr.h - 68;
    const chillG = ctx.createLinearGradient(0, inY, 0, inY + inH);
    chillG.addColorStop(0, '#102e4a');
    chillG.addColorStop(0.5, '#0b2238');
    chillG.addColorStop(1, '#081829');
    ctx.fillStyle = chillG;
    roundedRect(ctx, inX, inY, inW, inH, 4); ctx.fill();

    // Zimna świetlówka boczna wewnątrz lodówki
    const coldGlow = ctx.createLinearGradient(inX, 0, inX + 70, 0);
    coldGlow.addColorStop(0, 'rgba(56, 189, 248, 0.30)');
    coldGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = coldGlow;
    ctx.fillRect(inX, inY, 70, inH);

    // Druciane półki lodówki
    const fridgeShelfYs = [224, 364, 508];
    for (let i = 0; i < fridgeShelfYs.length; i++) {
      const sy = fridgeShelfYs[i];
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(inX + 4, sy, inW - 8, 5);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(inX + 4, sy, inW - 8, 1.5);
    }

    // Mroźne skropliny przy krawędzi szyby lodówki
    ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
    ctx.fillRect(inX, inY, 16, inH);
    ctx.fillRect(inX + inW - 16, inY, 16, inH);

    // Chromowana klamka po lewej stronie drzwi lodówki
    ctx.fillStyle = '#475569';
    roundedRect(ctx, fr.x + 3, fr.y + 190, 9, 108, 4); ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(fr.x + 5, fr.y + 196, 3, 96);

    // 2. KĄCIK KAWOWY / EKSPRES (LAYOUT.coffeeRect)
    const cr = LAYOUT.coffeeRect;
    const hasCoffee = dane.hasUpgrade(session, 'eq_coffee');
    if (hasCoffee) {
      // Korpus ekspresu ze stali szczotkowanej
      const exG = ctx.createLinearGradient(cr.x, cr.y, cr.x + cr.w, cr.y);
      exG.addColorStop(0, '#334155'); exG.addColorStop(0.5, '#64748b'); exG.addColorStop(1, '#1e293b');
      ctx.fillStyle = exG;
      roundedRect(ctx, cr.x, cr.y, cr.w, cr.h, 8); ctx.fill();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.2; ctx.stroke();

      // Górna kratka podgrzewacza kubków + logo
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(cr.x + 12, cr.y + 12, cr.w - 24, 34);
      ctx.fillStyle = '#f59e0b';
      ctx.font = '800 12px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MECEPY CAFFÈ', cr.x + cr.w * 0.5, cr.y + 33);

      // Manometr ciśnienia + świecące przyciski
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath(); ctx.arc(cr.x + 42, cr.y + 74, 15, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#475569'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(cr.x + 42, cr.y + 74); ctx.lineTo(cr.x + 50, cr.y + 66); ctx.stroke();

      // Zielona i czerwona dioda zasilania
      ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(cr.x + 150, cr.y + 72, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(cr.x + 172, cr.y + 72, 4.5, 0, Math.PI * 2); ctx.fill();

      // Wnęka na kubki + dysze
      ctx.fillStyle = '#090d16';
      roundedRect(ctx, cr.x + 14, cr.y + 104, cr.w - 28, 168, 5); ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(cr.x + 50, cr.y + 104, 18, 22);
      ctx.fillRect(cr.x + 144, cr.y + 104, 18, 22);

      // Unosząca się lekka para z ekspresu
      for (let s = 0; s < 3; s++) {
        const p = (time * 0.7 + s * 0.33) % 1;
        const sx = cr.x + 58 + s * 46 + Math.sin(time * 2.4 + s) * 6;
        const sy = cr.y + 152 - p * 34;
        ctx.fillStyle = `rgba(241, 245, 249, ${((1 - p) * 0.24).toFixed(2)})`;
        ctx.beginPath(); ctx.arc(sx, sy, 6 + p * 8, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      // Zarezerwowane miejsce z plakatowym napisem
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      roundedRect(ctx, cr.x, cr.y + 40, cr.w, cr.h - 40, 6); ctx.fill();
      ctx.strokeStyle = 'rgba(230, 184, 92, 0.32)'; ctx.setLineDash([6, 5]); ctx.lineWidth = 1.6; ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '700 11px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MIEJSCE NA EKSPRES', cr.x + cr.w * 0.5, cr.y + 156);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 9.5px Inter, sans-serif';
      ctx.fillText('Kup w Ulepszeniach', cr.x + cr.w * 0.5, cr.y + 176);
    }

    ctx.restore();
  }

  function drawCounterAndUnderBay(ctx, session, state) {
    const cy = LAYOUT.counterY;

    ctx.save();
    // 1. Ciemna przestrzeń pod ladą (wnęka kasowa + kartony dostaw)
    const bayG = ctx.createLinearGradient(0, cy + 78, 0, WORLD_H);
    bayG.addColorStop(0, '#120e0c');
    bayG.addColorStop(1, '#1d1815');
    ctx.fillStyle = bayG;
    ctx.fillRect(0, cy + 78, WORLD_W, WORLD_H - (cy + 78));

    // 2. Blat lady (post-PRL laminat + aluminiowa listwa czołowa z wkrętami)
    const topG = ctx.createLinearGradient(0, cy, 0, cy + 82);
    topG.addColorStop(0, '#a38d74');
    topG.addColorStop(0.18, '#8c765d');
    topG.addColorStop(0.88, '#6e5a44');
    topG.addColorStop(1, '#4d3e2d');
    ctx.fillStyle = topG;
    ctx.fillRect(0, cy, WORLD_W, 82);

    // Aluminiowa listwa z przodu lady
    const aluG = ctx.createLinearGradient(0, cy + 76, 0, cy + 88);
    aluG.addColorStop(0, '#cbd5e1');
    aluG.addColorStop(0.5, '#64748b');
    aluG.addColorStop(1, '#1e293b');
    ctx.fillStyle = aluG;
    ctx.fillRect(0, cy + 76, WORLD_W, 11);

    // Drobne rysy eksploatacyjne na blacie
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(810, cy + 28); ctx.lineTo(890, cy + 32);
    ctx.moveTo(1380, cy + 18); ctx.lineTo(1465, cy + 24);
    ctx.stroke();

    // 3. Wpuszczona STALOWA TACKA PODAWCZA na środku (LAYOUT.trayRect)
    const tr = LAYOUT.trayRect;
    const trayG = ctx.createLinearGradient(tr.x, tr.y, tr.x, tr.y + tr.h);
    trayG.addColorStop(0, '#334155');
    trayG.addColorStop(0.22, '#64748b');
    trayG.addColorStop(0.75, '#94a3b8');
    trayG.addColorStop(1, '#475569');
    ctx.fillStyle = trayG;
    roundedRect(ctx, tr.x, tr.y, tr.w, tr.h, 10); ctx.fill();
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.4; ctx.stroke();

    // Wewnętrzne wgłębienie tacki
    const inTrayG = ctx.createRadialGradient(tr.x + tr.w * 0.5, tr.y + tr.h * 0.5, 16, tr.x + tr.w * 0.5, tr.y + tr.h * 0.5, tr.w * 0.55);
    inTrayG.addColorStop(0, '#cbd5e1');
    inTrayG.addColorStop(1, '#64748b');
    ctx.fillStyle = inTrayG;
    roundedRect(ctx, tr.x + 8, tr.y + 7, tr.w - 16, tr.h - 14, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)'; ctx.lineWidth = 1.2; ctx.stroke();

    // Podświetlenie tacki, gdy gracz przeciąga produkt lub paczkę!
    if (state && state.dragging && (state.dragging.kind === 'product' || state.dragging.kind === 'parcel')) {
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.6;
      roundedRect(ctx, tr.x - 2, tr.y - 2, tr.w + 4, tr.h + 4, 11); ctx.stroke();
    }

    // 4. Zeszyt Hurtowni na ladzie po lewej (LAYOUT.notebookRect)
    const nb = LAYOUT.notebookRect;
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    roundedRect(ctx, nb.x + 3, nb.y + 4, nb.w, nb.h, 4); ctx.fill();
    ctx.fillStyle = '#1d4ed8';
    roundedRect(ctx, nb.x, nb.y, nb.w, nb.h, 4); ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(nb.x + 8, nb.y + 6, nb.w - 16, nb.h - 12);
    ctx.strokeStyle = '#93c5fd'; ctx.lineWidth = 0.9;
    for (let ly = nb.y + 14; ly < nb.y + nb.h - 10; ly += 8) {
      ctx.beginPath(); ctx.moveTo(nb.x + 12, ly); ctx.lineTo(nb.x + nb.w - 12, ly); ctx.stroke();
    }
    ctx.fillStyle = '#1e3a8a';
    ctx.font = '800 9.5px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HURTOWNIA', nb.x + nb.w * 0.5, nb.y + 28);
    ctx.fillStyle = '#475569';
    ctx.font = '700 7.5px Inter, sans-serif';
    ctx.fillText('ZAMÓWIENIA', nb.x + nb.w * 0.5, nb.y + 40);

    // 5. Strefa kartonów dostaw z hurtowni pod tacką (LAYOUT.deliveriesRect)
    const dr = LAYOUT.deliveriesRect;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    roundedRect(ctx, dr.x, dr.y, dr.w, dr.h, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(217, 155, 82, 0.28)'; ctx.lineWidth = 1.4; ctx.stroke();

    const dels = session.deliveries || [];
    if (dels.length === 0) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.font = '700 10px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('KARTONY DOSTAW POD LADĄ', dr.x + dr.w * 0.5, dr.y + 48);
      ctx.font = '600 8.5px Inter, sans-serif';
      ctx.fillText('Zamów towar w Zeszycie Hurtowni', dr.x + dr.w * 0.5, dr.y + 64);
    } else {
      for (let i = 0; i < dels.length; i++) {
        const box = dels[i];
        const prod = D().PRODUCT_MAP.get(box.prodId);
        const br = getDeliveryBoxRect(i);
        ctx.fillStyle = '#b5835a';
        roundedRect(ctx, br.x, br.y, br.w, br.h, 4); ctx.fill();
        ctx.strokeStyle = '#5c3a1e'; ctx.lineWidth = 1.4; ctx.stroke();
        // Pasek koloru produktu
        ctx.fillStyle = prod ? prod.col1 : '#f59e0b';
        ctx.fillRect(br.x + 2, br.y + 2, br.w - 4, 8);
        ctx.fillStyle = '#090d16';
        ctx.font = '800 8.5px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(prod ? prod.shortName.slice(0, 10) : 'TOWAR', br.x + br.w * 0.5, br.y + 23);
        ctx.fillStyle = '#fef3c7';
        ctx.font = '800 10px "Space Grotesk", sans-serif';
        ctx.fillText(`${box.count} szt.`, br.x + br.w * 0.5, br.y + 37);
      }
    }

    ctx.restore();
  }

  function drawKioskArchitecture(ctx, session, state, time) {
    // 1. Tło boazerii PRL na całej panoramie (2400 px)
    ctx.fillStyle = getWoodPattern(ctx);
    ctx.fillRect(0, LAYOUT.ceilingH, WORLD_W, LAYOUT.counterY - LAYOUT.ceilingH);

    // Subtelne pionowe cienie w narożnikach skrzydeł (ambient occlusion pokoju)
    const pillars = [738, 1638];
    for (let i = 0; i < pillars.length; i++) {
      const px = pillars[i];
      const shL = ctx.createLinearGradient(px - 36, 0, px, 0);
      shL.addColorStop(0, 'rgba(0,0,0,0)'); shL.addColorStop(1, 'rgba(0,0,0,0.44)');
      ctx.fillStyle = shL;
      ctx.fillRect(px - 36, LAYOUT.ceilingH, 36, LAYOUT.counterY - LAYOUT.ceilingH);

      const shR = ctx.createLinearGradient(px + 20, 0, px + 56, 0);
      shR.addColorStop(0, 'rgba(0,0,0,0.44)'); shR.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = shR;
      ctx.fillRect(px + 20, LAYOUT.ceilingH, 36, LAYOUT.counterY - LAYOUT.ceilingH);

      // Zielony stalowy słupek konstrukcyjny między skrzydłami kiosku
      ctx.fillStyle = getGreenSteelPattern(ctx);
      ctx.fillRect(px, LAYOUT.ceilingH, 20, LAYOUT.counterY - LAYOUT.ceilingH);
      ctx.strokeStyle = '#07140e'; ctx.lineWidth = 1.6;
      ctx.strokeRect(px, LAYOUT.ceilingH, 20, LAYOUT.counterY - LAYOUT.ceilingH);
    }

    // 2. Sufit i jarzeniówki ze stożkami światła
    drawFluorescentCeiling(ctx, session, time);

    // 3. Żywa ulica i klient w okienku + szyba i stalowa rama Ruch
    drawStreetAndSky(ctx, session, state, time, (state && state.cameraX) || 1200);
    drawWindowGlassAndFrame(ctx, session, state, time);

    // 4. Wyposażenie 3 skrzydeł + lada i wnęka dolna
    drawLeftWing(ctx, session, state);
    drawCenterEquipment(ctx, session, state, time);
    drawRightWing(ctx, session, time);
    drawCounterAndUnderBay(ctx, session, state);
  }
  // === KONIEC CZĘŚCI 2/3 — WKLEJ CZĘŚĆ 3/3 BEZPOŚREDNIO PONIŻEJ ===
// =========================================================================
  // 7. MOSTEK DO OSOBNEGO MODUŁU PRODUKTÓW I CENÓWEK (window.KioskProdukty)
  // =========================================================================
  const UV_LAMP_RECT = Object.freeze({ x: 690, y: 548, w: 56, h: 86 });

  function P() { return window.KioskProdukty || null; }

  function getAllProductsList() {
    const prodMod = P();
    if (prodMod && typeof prodMod.getAllProducts === 'function') {
      return prodMod.getAllProducts();
    }
    return D().PRODUCTS;
  }

  function resolveProductSlotRect(prod) {
    const prodMod = P();
    if (prodMod && typeof prodMod.getCustomSlotRect === 'function') {
      const custom = prodMod.getCustomSlotRect(prod);
      if (custom) return custom;
    }
    return getProductSlotRect(prod);
  }

  function drawProduct(ctx, prod, x, y, w, h, opts = {}) {
    const prodMod = P();
    if (prodMod && typeof prodMod.drawProductSprite === 'function') {
      prodMod.drawProductSprite(ctx, prod, x, y, w, h, opts);
      return;
    }
    ctx.save();
    ctx.fillStyle = (prod && prod.col1) || '#64748b';
    roundedRect(ctx, x + 2, y + 2, w - 4, h - 4, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = (prod && prod.col2) || '#f8fafc';
    ctx.font = '800 9px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(prod ? prod.shortName : 'TOWAR', x + w * 0.5, y + h * 0.55);
    ctx.restore();
  }

  function drawProductPriceTag(ctx, prod, r, stock, showPriceTags, opts = {}) {
    const prodMod = P();
    if (prodMod && typeof prodMod.drawPriceTag === 'function') {
      prodMod.drawPriceTag(ctx, prod, r, stock, showPriceTags, opts);
      return;
    }
    if (!showPriceTags && stock > 0) return;
    const dane = D();
    const tagY = r.y + r.h - 2;
    ctx.save();
    ctx.fillStyle = stock <= 0 ? 'rgba(153, 27, 27, 0.92)' : (prod.age18 ? '#fef08a' : '#f8fafc');
    roundedRect(ctx, r.x + 6, tagY - 11, r.w - 12, 13, 2);
    ctx.fill();
    ctx.fillStyle = stock <= 0 ? '#fef2f2' : '#0f172a';
    ctx.font = '800 8px "Space Grotesk", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(stock <= 0 ? 'BRAK' : dane.formatPlnShort(prod.priceGr), r.x + r.w * 0.5, tagY - 2);
    ctx.restore();
  }

  // =========================================================================
  // 8. PÓŁKI Z TOWAREM (GŁĘBIA ZAPASU) + SZYBA LODÓWKI NAKŁADANA NA PRODUKTY
  // =========================================================================
  function drawShelvesAndProducts(ctx, session, state, settings, time) {
    const dane = D();
    const products = getAllProductsList();
    const showPriceTags = !settings || settings.showPriceTags !== false;
    const hoverId = state && state.hoverProductId;

    for (let i = 0; i < products.length; i++) {
      const prod = products[i];
      const r = resolveProductSlotRect(prod);
      const unlocked = dane.isProductUnlocked(session, prod.id);

      if (!unlocked) {
        if ((prod.zone === 'left' && prod.shelfRow === 1) || prod.cat === 'kawa') continue;
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.44)';
        roundedRect(ctx, r.x + 2, r.y + 4, r.w - 4, r.h - 6, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(148, 163, 184, 0.48)';
        ctx.font = '700 7.5px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('LICENCJA', r.x + r.w * 0.5, r.y + r.h * 0.54);
        ctx.restore();
        continue;
      }

      const stock = Math.max(0, Number(session.stock[prod.id]) || 0);
      const isHovered = hoverId === prod.id && stock > 0;

      if (isHovered) {
        ctx.save();
        ctx.fillStyle = 'rgba(253, 224, 71, 0.14)';
        roundedRect(ctx, r.x - 1, r.y - 1, r.w + 2, r.h + 2, 5);
        ctx.fill();
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.88)';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.restore();
      }

      if (stock > 0) {
        const padX = Math.min(10, r.w * 0.10);
        const itemW = r.w - padX * 2;
        const itemH = r.h - 14;
        const baseX = r.x + padX;
        const baseY = r.y + 3;

        if (stock >= 4) {
          ctx.save();
          ctx.globalAlpha = 0.52;
          drawProduct(ctx, prod, baseX + 5, baseY - 3, itemW * 0.92, itemH * 0.92, { inShelf: true, backLayer: true, time });
          ctx.restore();
        }
        if (stock >= 2) {
          ctx.save();
          ctx.globalAlpha = 0.78;
          drawProduct(ctx, prod, baseX - 3, baseY - 1.5, itemW * 0.96, itemH * 0.96, { inShelf: true, backLayer: true, time });
          ctx.restore();
        }

        const lift = isHovered ? -3.5 : 0;
        drawProduct(ctx, prod, baseX, baseY + lift, itemW, itemH, {
          inShelf: true,
          hovered: isHovered,
          time
        });
      }

      drawProductPriceTag(ctx, prod, r, stock, showPriceTags, { hovered: isHovered, time });
    }
  }

  function drawFridgeGlassOverlay(ctx, time) {
    const fr = LAYOUT.fridgeRect;
    const inX = fr.x + 14;
    const inY = fr.y + 52;
    const inW = fr.w - 28;
    const inH = fr.h - 68;

    ctx.save();
    roundedRect(ctx, inX, inY, inW, inH, 4);
    ctx.clip();

    ctx.fillStyle = 'rgba(224, 242, 254, 0.08)';
    ctx.beginPath();
    ctx.moveTo(inX + 24, inY); ctx.lineTo(inX + 86, inY);
    ctx.lineTo(inX - 18, inY + inH); ctx.lineTo(inX - 64, inY + inH);
    ctx.closePath(); ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.beginPath();
    ctx.moveTo(inX + 260, inY); ctx.lineTo(inX + 294, inY);
    ctx.lineTo(inX + 186, inY + inH); ctx.lineTo(inX + 158, inY + inH);
    ctx.closePath(); ctx.fill();

    const frostBot = ctx.createLinearGradient(0, inY + inH - 68, 0, inY + inH);
    frostBot.addColorStop(0, 'rgba(186, 230, 253, 0)');
    frostBot.addColorStop(1, 'rgba(186, 230, 253, 0.17)');
    ctx.fillStyle = frostBot;
    ctx.fillRect(inX, inY + inH - 68, inW, 68);

    ctx.fillStyle = 'rgba(224, 242, 254, 0.34)';
    for (let i = 0; i < 18; i++) {
      const dx = inX + 14 + ((i * 59) % (inW - 28));
      const dy = inY + 18 + (((i * 43 + time * 2.2) % (inH - 36)));
      ctx.beginPath(); ctx.arc(dx, dy, 1.3 + (i % 2) * 0.7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2.4;
    roundedRect(ctx, inX, inY, inW, inH, 4);
    ctx.stroke();
    ctx.restore();
  }

  // =========================================================================
  // 9. KASA POS-99, LAMPA UV, WBUDOWANY SKANER (v1.1) I TERMINAL ZE SPIRALĄ
  // =========================================================================
  function drawUvLampStation(ctx, session, state, time) {
    if (!D().hasUpgrade(session, 'eq_uv_lamp')) return;
    const u = UV_LAMP_RECT;
    const isHovered = state && state.hoverZone === 'uv_lamp';
    const pulse = 0.72 + 0.28 * Math.sin(time * 4.2);

    ctx.save();
    // Fioletowa poświata UV na blacie
    const glow = ctx.createRadialGradient(u.x + u.w * 0.5, u.y + 42, 4, u.x + u.w * 0.5, u.y + 48, 54);
    glow.addColorStop(0, `rgba(168, 85, 247, ${(0.36 * pulse).toFixed(2)})`);
    glow.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(u.x + u.w * 0.5, u.y + 48, 54, 0, Math.PI * 2); ctx.fill();

    // Korpus detektora UV Banku Mecepy
    ctx.fillStyle = '#1e1b2e';
    roundedRect(ctx, u.x, u.y, u.w, u.h, 6); ctx.fill();
    ctx.strokeStyle = isHovered ? '#e9d5ff' : '#a855f7';
    ctx.lineWidth = isHovered ? 2.2 : 1.5;
    ctx.stroke();

    // Górny daszek ze świetlówką UV
    ctx.fillStyle = '#0f0a1a';
    roundedRect(ctx, u.x + 5, u.y + 6, u.w - 10, 18, 3); ctx.fill();
    ctx.fillStyle = `rgba(216, 180, 254, ${(0.85 * pulse).toFixed(2)})`;
    ctx.shadowColor = '#a855f7'; ctx.shadowBlur = 8;
    roundedRect(ctx, u.x + 9, u.y + 12, u.w - 18, 6, 3); ctx.fill();
    ctx.shadowBlur = 0;

    // Wnęka testowa pod lampą
    ctx.fillStyle = 'rgba(88, 28, 135, 0.35)';
    roundedRect(ctx, u.x + 6, u.y + 28, u.w - 12, 34, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(216, 180, 254, 0.38)'; ctx.lineWidth = 1; ctx.stroke();

    ctx.fillStyle = '#e9d5ff';
    ctx.font = '800 8.5px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('UV', u.x + u.w * 0.5, u.y + 48);

    ctx.fillStyle = '#c084fc';
    ctx.font = '700 6.8px Inter, sans-serif';
    ctx.fillText('DETEKTOR', u.x + u.w * 0.5, u.y + 76);
    ctx.restore();
  }

  function drawCashRegister(ctx, session, state, time) {
    const r = LAYOUT.registerRect;
    const isFocused = state && state.registerFocused;
    const isHovered = state && state.hoverZone === 'register';
    const drawerOpen = Boolean(state && state.drawerOpen);
    const dispText = (state && state.registerDisplay) || '0,00';
    const hasClientScreen = D().hasUpgrade(session, 'eq_pricelist');
    const hasCalc = D().hasUpgrade(session, 'eq_change_helper');

    ctx.save();
    // 1. Wystająca rolka paragonu z ząbkowanym brzegiem
    const paperX = r.x + 22;
    const paperY = r.y - 24;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(paperX, r.y + 4);
    ctx.lineTo(paperX, paperY + 4);
    for (let px = 0; px <= 54; px += 6) {
      ctx.lineTo(paperX + px, paperY + (px % 12 === 0 ? 4 : 0));
    }
    ctx.lineTo(paperX + 54, r.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = 'rgba(51, 65, 85, 0.45)';
    ctx.fillRect(paperX + 7, paperY + 8, 28, 2);
    ctx.fillRect(paperX + 7, paperY + 13, 38, 2);
    ctx.fillRect(paperX + 7, paperY + 18, 22, 2);

    // 2. Wysuwająca się metalowa szuflada kasowa pod obudową
    if (drawerOpen) {
      ctx.fillStyle = '#1e293b';
      roundedRect(ctx, r.x + 6, r.y + r.h - 4, r.w - 12, 18, 3);
      ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(r.x + r.w * 0.5 - 24, r.y + r.h + 4, 48, 4);
    }

    // 3. Cień i obudowa kasy fiskalnej POS-99
    ctx.fillStyle = 'rgba(0, 0, 0, 0.50)';
    roundedRect(ctx, r.x + 5, r.y + 6, r.w, r.h, 8); ctx.fill();

    const bodyG = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
    bodyG.addColorStop(0, '#475569');
    bodyG.addColorStop(0.22, '#334155');
    bodyG.addColorStop(1, '#1e293b');
    ctx.fillStyle = bodyG;
    roundedRect(ctx, r.x, r.y, r.w, r.h, 8); ctx.fill();
    ctx.strokeStyle = (isFocused || isHovered) ? '#fde047' : '#0f172a';
    ctx.lineWidth = (isFocused || isHovered) ? 2.4 : 2.0;
    ctx.stroke();

    // Górny panel z zielonym wyświetlaczem LCD
    ctx.fillStyle = '#0f172a';
    roundedRect(ctx, r.x + 10, r.y + 8, r.w - 20, 34, 4); ctx.fill();

    const lcdG = ctx.createLinearGradient(r.x + 14, r.y + 11, r.x + 14, r.y + 39);
    lcdG.addColorStop(0, '#14532d');
    lcdG.addColorStop(1, '#052e16');
    ctx.fillStyle = lcdG;
    roundedRect(ctx, r.x + 14, r.y + 11, r.w - 52, 28, 3); ctx.fill();
    ctx.strokeStyle = hasCalc ? '#fde047' : '#22c55e'; ctx.lineWidth = 1; ctx.stroke();

    ctx.fillStyle = '#4ade80';
    ctx.shadowColor = '#22c55e'; ctx.shadowBlur = 6;
    ctx.font = '800 17px "Space Grotesk", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${dispText} PLN`, r.x + r.w - 44, r.y + 31);
    ctx.shadowBlur = 0;

    // Dioda zasilania
    const ledOn = !drawerOpen || (Math.floor(time * 4) % 2 === 0);
    ctx.fillStyle = drawerOpen ? (ledOn ? '#fde047' : '#854d0e') : '#22c55e';
    ctx.beginPath(); ctx.arc(r.x + r.w - 21, r.y + 25, 4, 0, Math.PI * 2); ctx.fill();

    // 4. Blok klawiszy fiskalnych
    const keyX = r.x + 12;
    const keyY = r.y + 48;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 5; col++) {
        const kx = keyX + col * 32;
        const ky = keyY + row * 17;
        let kCol = '#64748b';
        if (col === 4 && row === 2) kCol = '#16a34a';
        else if (col === 4 && row === 0) kCol = '#dc2626';
        else if (col === 3) kCol = '#475569';
        ctx.fillStyle = kCol;
        roundedRect(ctx, kx, ky, 27, 13, 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(kx + 1, ky + 1, 25, 3);
      }
    }

    // Boczny przycisk otwierania / wprowadzania
    ctx.fillStyle = '#eab308';
    roundedRect(ctx, r.x + r.w - 66, keyY, 54, 47, 4); ctx.fill();
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#090d16';
    ctx.font = '800 9.5px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KASA', r.x + r.w - 39, keyY + 20);
    ctx.font = '700 7.5px Inter, sans-serif';
    ctx.fillText('NUMPAD', r.x + r.w - 39, keyY + 34);

    // 5. Ekran dla Klienta + Paragon (eq_pricelist) na wysięgniku po lewej od kasy
    if (hasClientScreen) {
      const ex = r.x - 52;
      const ey = r.y + 10;
      ctx.fillStyle = '#334155';
      ctx.fillRect(ex + 20, ey + 56, 8, 22);
      ctx.fillStyle = '#0f172a';
      roundedRect(ctx, ex, ey, 48, 58, 4); ctx.fill();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#082f49';
      roundedRect(ctx, ex + 4, ey + 5, 40, 38, 2); ctx.fill();
      ctx.fillStyle = '#7dd3fc';
      ctx.font = '800 7px "Space Grotesk", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PARAGON', ex + 24, ey + 16);
      ctx.fillStyle = '#4ade80';
      ctx.font = '800 8px monospace';
      ctx.fillText('+15%', ex + 24, ey + 28);
      ctx.fillStyle = '#bae6fd';
      ctx.font = '700 6.2px Inter, sans-serif';
      ctx.fillText('NAPIWKI', ex + 24, ey + 38);
      ctx.fillStyle = '#fde047';
      ctx.font = '700 6.5px Inter, sans-serif';
      ctx.fillText('EKRAN', ex + 24, ey + 52);
    }

    ctx.restore();
  }

  /**
   * Wbudowany skaner kodów od 1. dnia (v1.1):
   *  - zawsze aktywny na blacie, wyświetla bieżącą sumę ze skanera (state.scannerTotalGr)
   *  - przy ulepszeniu eq_scanner (Integracja Skaner->Kasa) rysuje kabel Pro-Link i tryb AUTO-SYNC
   */
  function drawBarcodeScanner(ctx, session, state, time) {
    const sr = LAYOUT.scannerRect;
    const hasAutoSync = D().hasUpgrade(session, 'eq_scanner');
    const isHovered = state && state.hoverZone === 'scanner';
    const scanSumGr = Math.max(0, Number(state && state.scannerTotalGr) || 0);
    const flash = clamp(Number(state && state.scanFlashTimer) || 0, 0, 1);

    ctx.save();

    // Kabel danych Pro-Link po zakupie Integracji Skaner -> Kasa
    if (hasAutoSync) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(sr.x + 12, sr.y + 84);
      ctx.quadraticCurveTo(sr.x - 16, sr.y + 98, LAYOUT.terminalRect.x + LAYOUT.terminalRect.w - 4, sr.y + 84);
      ctx.stroke();
    }

    // Podstawka skanera z ekranikiem LCD sumy!
    ctx.fillStyle = '#1e293b';
    roundedRect(ctx, sr.x + 4, sr.y + 42, sr.w - 8, 52, 6); ctx.fill();
    ctx.strokeStyle = isHovered ? '#fde047' : (hasAutoSync ? '#38bdf8' : '#475569');
    ctx.lineWidth = isHovered ? 2.2 : 1.6;
    ctx.stroke();

    // Głowica lasera u góry
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(sr.x + 28, sr.y + 46);
    ctx.lineTo(sr.x + 40, sr.y + 12);
    ctx.lineTo(sr.x + 84, sr.y + 8);
    ctx.lineTo(sr.x + 90, sr.y + 28);
    ctx.lineTo(sr.x + 64, sr.y + 46);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.4; ctx.stroke();

    // Czerwone okienko lasera + wiązka (rozbłyskuje przy każdym zeskanowaniu!)
    const laserPulse = flash > 0 ? 1.0 : (0.48 + 0.32 * Math.sin(time * 7));
    ctx.fillStyle = flash > 0 ? '#fca5a5' : '#ef4444';
    ctx.fillRect(sr.x + 34, sr.y + 14, 9, 13);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const beamReach = flash > 0 ? 38 : 16;
    const lg = ctx.createLinearGradient(sr.x + 36, sr.y + 20, sr.x - beamReach, sr.y + 34);
    lg.addColorStop(0, `rgba(239, 68, 68, ${(0.72 * laserPulse).toFixed(2)})`);
    lg.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(sr.x + 36, sr.y + 14);
    ctx.lineTo(sr.x - beamReach, sr.y + 22);
    ctx.lineTo(sr.x - beamReach, sr.y + 44);
    ctx.lineTo(sr.x + 36, sr.y + 26);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Wyświetlacz LCD sumy ze skanera na podstawce
    ctx.fillStyle = '#081b26';
    roundedRect(ctx, sr.x + 10, sr.y + 48, sr.w - 20, 24, 3); ctx.fill();
    ctx.strokeStyle = flash > 0 ? '#fde047' : '#38bdf8';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.fillStyle = flash > 0 ? '#fef08a' : '#7dd3fc';
    ctx.font = '800 12px "Space Grotesk", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${D().formatPlnShort(scanSumGr)} zł`, sr.x + sr.w * 0.5, sr.y + 64);

    // Etykieta na dole podstawki
    ctx.fillStyle = hasAutoSync ? '#38bdf8' : '#cbd5e1';
    ctx.font = '800 7.4px "Space Grotesk", sans-serif';
    ctx.fillText(hasAutoSync ? 'PRZEPISZ [SPACJA]' : 'SKANER · SUMA', sr.x + sr.w * 0.5, sr.y + 86);

    ctx.restore();
  }

  function drawCoiledCable(ctx, x1, y1, x2, y2) {
    ctx.save();
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.max(10, Math.hypot(dx, dy));
    const steps = Math.min(48, Math.max(14, Math.floor(dist / 7)));
    const nx = -dy / dist;
    const ny = dx / dist;

    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const sag = Math.sin(t * Math.PI) * Math.min(48, dist * 0.22);
      const coil = Math.sin(t * steps * 1.45) * 4.2;
      const px = x1 + dx * t + nx * coil;
      const py = y1 + dy * t + sag + ny * coil;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1.0;
    ctx.stroke();
    ctx.restore();
  }

  function drawTerminalBody(ctx, session, state, x, y, w, h, time, isDragged = false) {
    const status = (state && state.terminalStatus) || 'idle';
    const amountTxt = (state && state.terminalDisplay) || '0,00';
    const has5G = D().hasUpgrade(session, 'eq_fast_terminal');

    ctx.save();
    ctx.fillStyle = isDragged ? 'rgba(0, 0, 0, 0.52)' : 'rgba(0, 0, 0, 0.38)';
    roundedRect(ctx, x + (isDragged ? 8 : 3), y + (isDragged ? 12 : 4), w, h, 10);
    ctx.fill();

    const tg = ctx.createLinearGradient(x, y, x + w, y + h);
    tg.addColorStop(0, '#334155');
    tg.addColorStop(0.5, '#1e293b');
    tg.addColorStop(1, '#0f172a');
    ctx.fillStyle = tg;
    roundedRect(ctx, x, y, w, h, 10);
    ctx.fill();

    const highlight = isDragged || (state && state.hoverZone === 'terminal') || status === 'ready';
    ctx.strokeStyle = status === 'approved' ? '#4ade80' : (status === 'declined' ? '#f87171' : (highlight ? '#38bdf8' : '#475569'));
    ctx.lineWidth = highlight ? 2.4 : 1.6;
    ctx.stroke();

    ctx.fillStyle = '#090d16';
    roundedRect(ctx, x + 8, y + 6, w - 16, 12, 4); ctx.fill();
    ctx.strokeStyle = status === 'ready' ? '#38bdf8' : '#64748b';
    ctx.lineWidth = 1.2;
    for (let r = 3; r <= 7; r += 2) {
      ctx.beginPath(); ctx.arc(x + w * 0.5, y + 12, r, -0.7, 0.7); ctx.stroke();
    }
    if (has5G) {
      ctx.fillStyle = '#4ade80';
      ctx.font = '800 6.8px "Space Grotesk", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('5G PRO', x + w - 11, y + 14.5);
    }

    let scrBg = '#0c4a6e';
    let scrTxt = '#e0f2fe';
    let subLine = 'KARTA · NUMPAD';
    if (status === 'ready') { scrBg = '#0369a1'; subLine = 'CHWYĆ I PODAJ ↑'; }
    else if (status === 'processing') { scrBg = '#1e3a8a'; subLine = 'AUTORYZACJA...'; }
    else if (status === 'approved') { scrBg = '#14532d'; scrTxt = '#86efac'; subLine = 'ZAAKCEPTOWANO'; }
    else if (status === 'declined') { scrBg = '#7f1d1d'; scrTxt = '#fecaca'; subLine = 'ODMOWA ŚRODKÓW'; }

    ctx.fillStyle = scrBg;
    roundedRect(ctx, x + 10, y + 22, w - 20, 34, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1; ctx.stroke();

    ctx.fillStyle = scrTxt;
    ctx.font = '800 14px "Space Grotesk", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${amountTxt} zł`, x + w * 0.5, y + 39);

    ctx.fillStyle = status === 'ready' ? '#fde047' : '#bae6fd';
    ctx.font = '700 6.8px Inter, sans-serif';
    ctx.fillText(subLine, x + w * 0.5, y + 51);

    const padX = x + 13;
    const padY = y + 61;
    const kw = (w - 26 - 8) / 3;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 3; c++) {
        const kx = padX + c * (kw + 4);
        const ky = padY + r * 10.5;
        let col = '#475569';
        if (r === 3 && c === 0) col = '#dc2626';
        else if (r === 3 && c === 1) col = '#eab308';
        else if (r === 3 && c === 2) col = '#16a34a';
        ctx.fillStyle = col;
        roundedRect(ctx, kx, ky, kw, 7.5, 1.5); ctx.fill();
      }
    }

    // Wyraźna pulsująca podpowiedź chwytania gdy terminal gotowy do podania do okienka!
    if (status === 'ready' && !isDragged) {
      const p = 0.5 + 0.5 * Math.sin(time * 6.5);
      const bob = Math.sin(time * 5.5) * 4;
      ctx.strokeStyle = `rgba(56, 189, 248, ${(0.55 + 0.45 * p).toFixed(2)})`;
      ctx.lineWidth = 2.8;
      roundedRect(ctx, x - 3, y - 3, w + 6, h + 6, 12);
      ctx.stroke();

      ctx.fillStyle = '#090d16';
      roundedRect(ctx, x - 14, y - 28 + bob, w + 28, 20, 5); ctx.fill();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = '800 9px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PRZECIĄGNIJ DO OKNA ↑', x + w * 0.5, y - 14.5 + bob);
    }

    ctx.restore();
  }

  function drawTerminalStation(ctx, session, state, time) {
    const tr = LAYOUT.terminalRect;
    const isDraggingTerm = Boolean(state && state.dragging && state.dragging.kind === 'terminal');

    ctx.save();
    ctx.fillStyle = '#090d16';
    roundedRect(ctx, tr.x - 4, tr.y + tr.h - 14, tr.w + 8, 20, 6);
    ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();

    if (isDraggingTerm) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      roundedRect(ctx, tr.x + 8, tr.y + 8, tr.w - 16, tr.h - 24, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2; ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }

    drawCoiledCable(ctx, tr.x + tr.w * 0.5, tr.y + tr.h, tr.x + tr.w - 8, tr.y + tr.h + 8);
    drawTerminalBody(ctx, session, state, tr.x, tr.y, tr.w, tr.h, time, false);
  }

  // =========================================================================
  // 10. ZAWARTOŚĆ TACKI PODAWCZEJ (TOWAR, BANKNOTY BANKU MECEPY, ZDRAPKA)
  // =========================================================================
  function drawTrayContents(ctx, session, state, time) {
    const dane = D();
    const tr = LAYOUT.trayRect;
    const items = (state && Array.isArray(state.trayItems)) ? state.trayItems : [];
    const active = state && state.activeClient;
    const hasUv = dane.hasUpgrade(session, 'eq_uv_lamp');

    if (items.length > 0) {
      const slotSpan = Math.min(48, (tr.w - 30) / Math.max(1, items.length));
      const startX = tr.x + 18;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const ix = startX + i * slotSpan;
        const iy = tr.y + 8 + (i % 2) * 5;
        if (it.kind === 'parcel') {
          drawParcelCardboard(ctx, { code: it.code, color: it.color }, ix, iy, 62, 54);
        } else {
          const prod = dane.PRODUCT_MAP.get(it.prodId) || getAllProductsList().find((p) => p.id === it.prodId);
          if (prod) {
            ctx.save();
            ctx.fillStyle = 'rgba(0,0,0,0.28)';
            ctx.beginPath(); ctx.ellipse(ix + 23, iy + 52, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
            drawProduct(ctx, prod, ix, iy, 46, 52, { onTray: true, time });
          }
        }
      }
    }

    if (active && active.visitType === 'scratch_win' && active.state !== 'leaving') {
      const sx = tr.x + tr.w * 0.5 - 52;
      const sy = tr.y + 12;
      ctx.save();
      ctx.fillStyle = '#ca8a04';
      roundedRect(ctx, sx, sy, 104, 48, 5); ctx.fill();
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = '#fef9c3';
      ctx.font = '800 8.5px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WYGRANA ZDRAPKA!', sx + 52, sy + 16);
      ctx.fillStyle = '#090d16';
      roundedRect(ctx, sx + 12, sy + 22, 80, 19, 3); ctx.fill();
      ctx.fillStyle = '#4ade80';
      ctx.font = '800 13px "Space Grotesk", monospace';
      ctx.fillText(dane.formatPln(active.scratchPrizeGr || 0), sx + 52, sy + 36);
      ctx.restore();
    }

    if (active && active.paymentMethod === 'cash' && active.state === 'paying' && Array.isArray(active.paymentNotes)) {
      const notes = active.paymentNotes;
      let noteIdx = 0;
      let coinIdx = 0;
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        if (n.isCoin) {
          const cSpec = dane.COIN_MAP.get(n.valueGr);
          drawMecepyCoin(ctx, cSpec, tr.x + tr.w - 34 - coinIdx * 24, tr.y + 44 - (coinIdx % 2) * 14, 13);
          coinIdx++;
        } else {
          const nx = tr.x + tr.w - 134 - noteIdx * 18;
          const ny = tr.y + 8 + noteIdx * 6;
          drawMecepyBanknote(ctx, n, nx, ny, 118, 58);
          noteIdx++;
        }
      }

      if (notes.some((n) => !n.isCoin)) {
        const pulse = 0.65 + 0.35 * Math.sin(time * 5.5);
        ctx.save();
        ctx.fillStyle = `rgba(9, 13, 22, ${(0.86 * pulse).toFixed(2)})`;
        roundedRect(ctx, tr.x + tr.w - 134, tr.y - 16, 128, 16, 4); ctx.fill();
        ctx.strokeStyle = hasUv ? '#c084fc' : '#fde047'; ctx.lineWidth = 1.1; ctx.stroke();
        ctx.fillStyle = hasUv ? '#e9d5ff' : '#fef08a';
        ctx.font = '700 7.8px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(hasUv ? 'KLIK BANKNOT = LUPA + UV' : 'KLIK BANKNOT = LUPA', tr.x + tr.w - 70, tr.y - 5.5);
        ctx.restore();
      }
    }
  }

  // =========================================================================
  // 11. PRZECIĄGANE OBIEKTY (DRAG & DROP) + ATMOSFERA + KONWERSJA WSPÓŁRZĘDNYCH
  // =========================================================================
  function drawDraggedItem(ctx, session, state, time) {
    const drag = state && state.dragging;
    if (!drag) return;
    const wx = drag.worldX;
    const wy = drag.worldY;

    if (drag.kind === 'terminal') {
      const tr = LAYOUT.terminalRect;
      drawCoiledCable(ctx, tr.x + tr.w * 0.5, tr.y + tr.h - 4, wx, wy + 52);

      const wr = LAYOUT.windowRect;
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 6]);
      roundedRect(ctx, wr.x + 80, wr.y + 120, wr.w - 160, wr.h - 130, 12);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#e0f2fe';
      ctx.font = '800 13px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PRZYŁÓŻ TERMINAL DO KLIENTA', wr.x + wr.w * 0.5, wr.y + 148);
      ctx.restore();

      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(-0.07);
      drawTerminalBody(ctx, session, state, -56, -48, 112, 96, time, true);
      ctx.restore();
      return;
    }

    if (drag.kind === 'parcel') {
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(0.05);
      drawParcelCardboard(ctx, { code: drag.code, color: drag.color }, -48, -44, 96, 88);
      ctx.restore();
      return;
    }

    if (drag.kind === 'product') {
      const prod = D().PRODUCT_MAP.get(drag.prodId) || getAllProductsList().find((p) => p.id === drag.prodId);
      if (!prod) return;
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(clamp((drag.vx || 0) * 0.0005, -0.18, 0.18));
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath(); ctx.ellipse(4, 34, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
      drawProduct(ctx, prod, -32, -36, 64, 72, { dragged: true, time });
      ctx.restore();
    }
  }

  function drawAtmosphereAndOverlays(ctx, viewW, viewH, session, state, settings, time) {
    const q = (settings && settings.graphicsQuality) || 'ultra';
    const dayRatio = clamp((session.dayTimeSec || 0) / Math.max(1, session.dayDurationSec || 210), 0, 1);

    if (q === 'ultra') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 24; i++) {
        const px = (((i * 113 + time * (7 + (i % 4) * 3)) % viewW) + viewW) % viewW;
        const py = (((i * 79 + Math.sin(time * 0.8 + i) * 26) % (viewH * 0.72)) + viewH * 0.72) % (viewH * 0.72);
        const a = 0.14 + 0.18 * Math.sin(time * 2.1 + i * 1.7);
        ctx.fillStyle = `rgba(254, 249, 195, ${a.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(px, py, 1.1 + (i % 2) * 0.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    if (dayRatio > 0.72 && q !== 'low') {
      const nAlpha = ((dayRatio - 0.72) / 0.28) * 0.16;
      ctx.save();
      ctx.fillStyle = `rgba(12, 18, 38, ${nAlpha.toFixed(2)})`;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
    }

    if (q !== 'low') {
      const vg = ctx.createRadialGradient(viewW * 0.5, viewH * 0.48, Math.min(viewW, viewH) * 0.34, viewW * 0.5, viewH * 0.5, Math.max(viewW, viewH) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(4, 7, 14, 0.36)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    if (state && state.dragging && state.edgePanDir) {
      const dir = state.edgePanDir;
      const gx = dir < 0 ? 0 : viewW - 56;
      const eg = ctx.createLinearGradient(dir < 0 ? 0 : viewW, 0, dir < 0 ? 56 : viewW - 56, 0);
      eg.addColorStop(0, 'rgba(253, 224, 71, 0.34)');
      eg.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = eg;
      ctx.fillRect(gx, 0, 56, viewH);
    }
  }

  // =========================================================================
  // 12. TRANSFORMACJA KAMERY PANORAMY I GŁÓWNA FUNKCJA renderScene()
  // =========================================================================
  function computeViewportTransform(viewW, viewH, cameraX) {
    const scale = Math.max(0.55, viewH / WORLD_H);
    const visWorldW = viewW / scale;
    const minCamX = visWorldW * 0.5;
    const maxCamX = Math.max(minCamX, WORLD_W - visWorldW * 0.5);
    const clampedCamX = clamp(cameraX, minCamX, maxCamX);
    const offsetX = viewW * 0.5 - clampedCamX * scale;
    return { scale, offsetX, clampedCamX, minCamX, maxCamX, visWorldW };
  }

  function screenToWorld(sx, sy, viewW, viewH, cameraX) {
    const tf = computeViewportTransform(viewW, viewH, cameraX);
    return {
      x: (sx - tf.offsetX) / tf.scale,
      y: sy / tf.scale
    };
  }

  function worldToScreen(wx, wy, viewW, viewH, cameraX) {
    const tf = computeViewportTransform(viewW, viewH, cameraX);
    return {
      x: wx * tf.scale + tf.offsetX,
      y: wy * tf.scale
    };
  }

  function renderScene(ctx, viewW, viewH, session, state, settings, time) {
    if (!ctx || !session) return;
    const camX = (state && state.cameraX !== undefined) ? state.cameraX : 1200;
    const tf = computeViewportTransform(viewW, viewH, camX);

    ctx.save();
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.translate(tf.offsetX, 0);
    ctx.scale(tf.scale, tf.scale);

    // 1. Architektura kiosku, ulica, klient, szyba, rama Ruch, lodówka, radio, lada
    drawKioskArchitecture(ctx, session, state, time);

    // 2. Półki z produktami (gra-kiosk-produkty.js) i cenówkami
    drawShelvesAndProducts(ctx, session, state, settings, time);

    // 3. Zaparowana szyba lodówki na wierzchu napojów i małpek
    drawFridgeGlassOverlay(ctx, time);

    // 4. Stanowisko kasowe: Lampa UV, Kasa POS-99, Wbudowany Skaner i Terminal
    drawUvLampStation(ctx, session, state, time);
    drawCashRegister(ctx, session, state, time);
    drawBarcodeScanner(ctx, session, state, time);
    drawTerminalStation(ctx, session, state, time);

    // 5. Produkty, zdrapki i banknoty Banku Mecepy na tacce podawczej
    drawTrayContents(ctx, session, state, time);

    // 6. Przeciągany aktualnie obiekt (towar / paczka / terminal ze spiralnym kablem)
    drawDraggedItem(ctx, session, state, time);

    ctx.restore();

    // 7. Warstwa atmosferyczna na ekranie (pyłki, zmierzch, winieta, Edge Panning)
    drawAtmosphereAndOverlays(ctx, viewW, viewH, session, state, settings, time);
  }

  // =========================================================================
  // 13. EKSPORT PUBLICZNY window.KioskGrafika
  // =========================================================================
  window.KioskGrafika = Object.freeze({
    WORLD_W,
    WORLD_H,
    LAYOUT,
    UV_LAMP_RECT,
    getProductSlotRect,
    resolveProductSlotRect,
    getParcelSlotRect,
    getDeliveryBoxRect,
    renderIconSvg,
    drawMecepyKingPortrait,
    drawMecepyBanknote,
    drawMecepyCoin,
    getBanknoteDataUrl,
    drawProduct,
    drawProductPriceTag,
    computeViewportTransform,
    screenToWorld,
    worldToScreen,
    renderScene
  });
})();
