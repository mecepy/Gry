/* ==========================================================================
   MECEPY GRY — Kiosk Mecepy (Symulator Kiosku 2D): Moduł Grafiki ULTRA HD v3.0
   Plik: gra-kiosk-grafika.js (v3.0 — Część 1/2: Geometria Panoramy 3700×660,
   Obsługa 10 Kartonów Dostaw [Zaplecze XL], 8 Materiałów ULTRA HD [DPR 3×],
   Stalorytnicze Banknoty ze Śladami Obiegu, Dynamiczne Oświetlenie Wnętrza
   z Wpływem Ozdób Świetlnych oraz Żywa Ulica i Szyba Okienka)
   Wymaga: window.KioskDane (v3.0), window.KioskKlienci (v2.2),
           window.KioskProdukty (v3.0)
   Zero emoji · 100% Canvas 2D + SVG
   Eksport globalny: window.KioskGrafika
   ========================================================================== */
(function () {
  'use strict';

  const WORLD_W = 3700;
  const WORLD_H = 660;
  const SHIFT_X = 660;

  function D() { return window.KioskDane; }
  function C() { return window.KioskKlienci; }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function hash2(x, y) {
    let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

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

  function makeOffscreen(w, h, drawFn, dpr = 3) {
    const c = document.createElement('canvas');
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    drawFn(g, w, h);
    return c;
  }

  // =========================================================================
  // 1. GEOMETRIA PANORAMY 3700×660 + 3 DOŁÓW POD LADĄ (JEDNO ŹRÓDŁO PRAWDY)
  // =========================================================================
  const UV_LAMP_RECT = Object.freeze({ x: 742 + SHIFT_X, y: 544, w: 56, h: 92 });
  const PARCELS_WALL_RECT = Object.freeze({ x: 34, y: 74, w: 610, h: 372 });

  const LAYOUT = Object.freeze({
    WORLD_W,
    WORLD_H,
    SHIFT_X,
    ceilingH: 52,
    counterY: 448,
    parcelsWallRect:       PARCELS_WALL_RECT,
    parcelsRect:           PARCELS_WALL_RECT,
    windowRect:            { x: 924  + SHIFT_X, y: 168, w: 552, h: 278 },
    trayRect:              { x: 1072 + SHIFT_X, y: 454, w: 256, h: 74  },
    registerRect:          { x: 806  + SHIFT_X, y: 534, w: 244, h: 112 },
    deliveriesRect:        { x: 1068 + SHIFT_X, y: 542, w: 266, h: 104 },
    terminalRect:          { x: 1348 + SHIFT_X, y: 536, w: 124, h: 108 },
    scannerRect:           { x: 1486 + SHIFT_X, y: 530, w: 138, h: 114 },
    lightSwitchRect:       { x: 796  + SHIFT_X, y: 248, w: 46,  h: 70  },
    radioRect:             { x: 778  + SHIFT_X, y: 368, w: 128, h: 68  },
    clothRect:             { x: 1502 + SHIFT_X, y: 318, w: 72,  h: 98  },
    fridgeRect:            { x: 1682 + SHIFT_X, y: 74,  w: 446, h: 468 },
    coffeeRect:            { x: 2152 + SHIFT_X, y: 248, w: 212, h: 292 },
    notebookRect:          { x: 646  + SHIFT_X, y: 404, w: 78,  h: 42  },
    clockRect:             { x: 1386 + SHIFT_X, y: 112, w: 192, h: 48  },
    shutterHandle:         { x: 1146 + SHIFT_X, y: 270, w: 108, h: 36  },
    underToggleLeftBtn:    { x: 916,            y: 598, w: 256, h: 36  },
    underToggleBtn:        { x: 1106 + SHIFT_X, y: 616, w: 188, h: 32  },
    underToggleRightBtn:   { x: 2682,           y: 598, w: 256, h: 36  }
  });

  const UNDER_LAYOUT = Object.freeze({
    leftBay:       { x: 420,  y: 72, w: 980, h: 564 },
    centerBay:     { x: 1450, y: 72, w: 820, h: 564 },
    rightBay:      { x: 2320, y: 72, w: 980, h: 564 },
    bayRect:       { x: 1450, y: 72, w: 820, h: 564 },
    shelfY:        288,
    deliveriesBay: { x: 1484, y: 332, w: 752, h: 274 },
    backUpLeft:    { x: 780,  y: 16, w: 260, h: 40  },
    backUpCenter:  { x: 1730, y: 16, w: 260, h: 40  },
    backUpRight:   { x: 2680, y: 16, w: 260, h: 40  },
    backUpBtn:     { x: 1730, y: 16, w: 260, h: 40  }
  });

  function getScannerHitRect(session) {
    const sr = LAYOUT.scannerRect;
    const bonus = (D() && typeof D().getScannerHitboxBonus === 'function')
      ? D().getScannerHitboxBonus(session)
      : 0;
    return {
      x: sr.x - 28 - bonus * 0.55,
      y: sr.y - 62 - bonus * 0.45,
      w: sr.w + 48 + bonus,
      h: sr.h + 74 + bonus * 0.55
    };
  }

  function getProductSlotRect(prod, allProductsOverride = null) {
    if (!prod) return { x: 0, y: 0, w: 60, h: 50 };
    const dane = D();

    if (prod.zone === 'center') {
      if (prod.shelfRow === 0) return { x: 816 + SHIFT_X + prod.shelfCol * 126, y: 58, w: 114, h: 50 };
      if (prod.shelfRow === 1) return { x: 816 + SHIFT_X + prod.shelfCol * 126, y: 112, w: 114, h: 48 };
      if (prod.shelfCol <= 4) return { x: 764 + SHIFT_X + prod.shelfCol * 60, y: 456, w: 56, h: 64 };
      return { x: 1340 + SHIFT_X + (prod.shelfCol - 5) * 74, y: 456, w: 68, h: 64 };
    }

    if (prod.zone === 'left') {
      if (prod.shelfRow === 0) return { x: 118 + SHIFT_X + prod.shelfCol * 194, y: 118, w: 174, h: 102 };
      if (prod.shelfRow === 1) return { x: 146 + SHIFT_X + prod.shelfCol * 224, y: 256, w: 196, h: 74 };
      return { x: 118 + SHIFT_X + prod.shelfCol * 194, y: 358, w: 174, h: 74 };
    }

    if (prod.zone === 'right') {
      if (prod.shelfRow === 0) return { x: 1708 + SHIFT_X + prod.shelfCol * 98, y: 122, w: 88, h: 100 };
      if (prod.shelfRow === 1) return { x: 1708 + SHIFT_X + prod.shelfCol * 98, y: 254, w: 88, h: 108 };
      if (prod.shelfCol === 0) return { x: 1708 + SHIFT_X, y: 394, w: 116, h: 112 };
      return { x: 2168 + SHIFT_X + (prod.shelfCol - 1) * 94, y: 422, w: 84, h: 98 };
    }

    if (prod.zone === 'right_ext') {
      if (dane && typeof dane.getDynamicRightShelfSlots === 'function') {
        const list = allProductsOverride || (window.KioskProdukty ? window.KioskProdukty.getAllProducts() : dane.PRODUCTS);
        const dyn = dane.getDynamicRightShelfSlots(list);
        const hit = dyn.slotsMap.get(prod.id);
        if (hit) return hit;
      }
      const r = prod.shelfRow || 0;
      const c = prod.shelfCol || 0;
      return { x: 3122 + c * 170, y: 104 + r * 118, w: 148, h: 92 };
    }

    if (dane && typeof dane.isUnderZone === 'function' && dane.isUnderZone(prod.zone)) {
      const list = allProductsOverride || (window.KioskProdukty ? window.KioskProdukty.getAllProducts() : dane.PRODUCTS);
      const dynU = dane.getDynamicUnderShelfSlots(prod.zone, list);
      const hitU = dynU.slotsMap.get(prod.id);
      if (hitU) return hitU;
    }

    const uCol = prod.shelfCol || 0;
    return { x: 1484 + uCol * 192, y: 124, w: 176, h: 156 };
  }

  function getParcelSlotRect(index) {
    const col = index % 4;
    const row = Math.floor(index / 4);
    return { x: 52 + col * 146, y: 118 + row * 110, w: 136, h: 92 };
  }

  function getDeliveryBoxRect(index) {
    const col = index % 3;
    const row = Math.floor(index / 3);
    return { x: 1076 + SHIFT_X + col * 84, y: 550 + row * 46, w: 78, h: 42 };
  }

  function getUnderDeliveryBoxRect(index, cap = 6) {
    if (cap > 6) {
      const col = index % 5;
      const row = Math.floor(index / 5);
      return { x: 1498 + col * 146, y: 374 + row * 108, w: 138, h: 94 };
    }
    const col = index % 3;
    const row = Math.floor(index / 3);
    return { x: 1502 + col * 242, y: 374 + row * 108, w: 230, h: 94 };
  }

  // =========================================================================
  // 2. WEKTOROWE IKONY SVG ULTRA HD DO INTERFEJSU KIOSKU (ZERO EMOJI)
  // =========================================================================
  const SVG_PATHS = Object.freeze({
    cash:      '<rect x="2" y="5.5" width="20" height="13" rx="2.2" fill="#16a34a" fill-opacity="0.22" stroke="#4ade80" stroke-width="1.7"/><rect x="4.5" y="8" width="15" height="8" rx="1" stroke="#86efac" stroke-opacity="0.45" stroke-width="1"/><circle cx="12" cy="12" r="2.7" fill="#4ade80" fill-opacity="0.28" stroke="#bbf7d0" stroke-width="1.5"/><circle cx="6" cy="12" r="0.9" fill="#86efac"/><circle cx="18" cy="12" r="0.9" fill="#86efac"/>',
    card:      '<rect x="2" y="5" width="20" height="14" rx="2.4" fill="#0284c7" fill-opacity="0.22" stroke="#38bdf8" stroke-width="1.7"/><rect x="2.5" y="8.5" width="19" height="3" fill="#7dd3fc" fill-opacity="0.45"/><rect x="5" y="13.5" width="4.5" height="2.8" rx="0.7" fill="#fde047"/><line x1="12" y1="15" x2="18.5" y2="15" stroke="#bae6fd" stroke-width="1.4" stroke-linecap="round"/>',
    star:      '<polygon points="12,2.6 15,8.7 21.6,9.6 16.8,14.2 18,20.8 12,17.6 6,20.8 7.2,14.2 2.4,9.6 9,8.7" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
    idcard:    '<rect x="2" y="4.5" width="20" height="15" rx="2.2" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.7"/><rect x="4.5" y="7.5" width="6" height="8.5" rx="1" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.2"/><circle cx="7.5" cy="10.4" r="1.5" fill="currentColor"/><path d="M5.5 14.8c.4-1.2 1.2-1.7 2-1.7s1.6.5 2 1.7" stroke="currentColor" stroke-width="1.2"/><line x1="13" y1="9" x2="19" y2="9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><line x1="13" y1="12.5" x2="18.2" y2="12.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><line x1="13" y1="15.5" x2="16.5" y2="15.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>',
    ban18:     '<circle cx="12" cy="12" r="9.2" fill="#ef4444" fill-opacity="0.22" stroke="#f87171" stroke-width="1.8"/><line x1="5.6" y1="5.6" x2="18.4" y2="18.4" stroke="#fca5a5" stroke-width="1.9" stroke-linecap="round"/>',
    box:       '<path d="M12 2.6l8.4 4.4v10L12 21.4 3.6 17V7L12 2.6Z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><polyline points="3.8,7.1 12,11.6 20.2,7.1" stroke="currentColor" stroke-width="1.6"/><line x1="12" y1="11.6" x2="12" y2="21.2" stroke="currentColor" stroke-width="1.6"/><line x1="7.8" y1="4.9" x2="16.2" y2="9.3" stroke="#fde047" stroke-width="1.4" stroke-opacity="0.8"/>',
    truck:     '<rect x="2" y="5.5" width="13" height="10.5" rx="1.6" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.7"/><path d="M15 8.5h4.2l2.8 3.6V16h-7V8.5Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="6.5" cy="17.5" r="2.1" fill="#0f172a" stroke="currentColor" stroke-width="1.6"/><circle cx="18" cy="17.5" r="2.1" fill="#0f172a" stroke="currentColor" stroke-width="1.6"/>',
    upgrade:   '<path d="M12 18.5V4.8m0 0l-5.2 5.2M12 4.8l5.2 5.2" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/><line x1="4.5" y1="20.2" x2="19.5" y2="20.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    decor:     '<path d="M7 14h10l-1.4 6.5H8.4L7 14Z" fill="#d97706" fill-opacity="0.32" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 14V7.5M12 11C9 11 7 8.8 7 5.5c2.8 0 5 2 5 5.5ZM12 9.5c3 0 5-2 5-5.2-2.8 0-5 2-5 5.2Z" fill="#4ade80" fill-opacity="0.28" stroke="#4ade80" stroke-width="1.6" stroke-linejoin="round"/>',
    hand:      '<path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0-2.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.2a5.5 5.5 0 0 1-4.6-2.5L5.2 14a1.5 1.5 0 0 1 2.4-1.8L9 13.8V11Z" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
    radio:     '<rect x="2.5" y="7.5" width="19" height="12.5" rx="2.2" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.7"/><line x1="6.5" y1="7.5" x2="17" y2="3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="8" cy="14" r="2.9" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.5"/><rect x="13" y="10.5" width="5.5" height="2.6" rx="0.6" fill="#fde047" fill-opacity="0.7"/><line x1="13" y1="15.8" x2="18.5" y2="15.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
    gear:      '<circle cx="12" cy="12" r="3.2" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.6 1.6 0 0 0-1.4 1Z" stroke="currentColor" stroke-width="1.5"/>',
    clock:     '<circle cx="12" cy="12" r="8.8" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.8"/><polyline points="12,6.8 12,12 15.8,14.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    search:    '<circle cx="10.8" cy="10.8" r="6.6" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.9"/><line x1="15.8" y1="15.8" x2="20.6" y2="20.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    left:      '<polyline points="15,5.5 8.5,12 15,18.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    right:     '<polyline points="9,5.5 15.5,12 9,18.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    arrowDown: '<polyline points="5.5,9 12,15.5 18.5,9" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    arrowUp:   '<polyline points="5.5,15 12,8.5 18.5,15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    trash:     '<polyline points="4,7 20,7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M6 7l1 13h10l1-13M9 7V4h6v3" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
    chat:      '<path d="M3.5 5h17v11H9l-5.5 4V5Z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
    check:     '<polyline points="4.8,13 9.8,18 19.2,6.8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
    save:      '<path d="M4.5 4h11.5l3.5 3.5V20h-15V4Z" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><rect x="8" y="4" width="7" height="5.2" stroke="currentColor" stroke-width="1.4"/><rect x="7.5" y="13" width="9" height="7" stroke="currentColor" stroke-width="1.4"/>',
    upload:    '<path d="M12 16V4m0 0l-4.2 4.2M12 4l4.2 4.2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 16v3a1.2 1.2 0 0 0 1.2 1.2h13.6A1.2 1.2 0 0 0 20 19v-3" stroke="currentColor" stroke-width="1.8"/>',
    scan:      '<path d="M3.5 8V4.5H7M20.5 8V4.5H17M3.5 16v3.5H7M20.5 16v3.5H17" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><line x1="6" y1="12" x2="18" y2="12" stroke="#f87171" stroke-width="2.2" stroke-linecap="round"/>',
    spark:     '<path d="M12 2.5l2.4 6.6L21 11.5l-6.6 2.4L12 20.5l-2.4-6.6L3 11.5l6.6-2.4L12 2.5Z" fill="currentColor" fill-opacity="0.30" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
    bulb:      '<path d="M9 18h6M10 21h4M12 3a6.5 6.5 0 0 0-4 11.6V16a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-1.4A6.5 6.5 0 0 0 12 3Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
    fastfwd:   '<polygon points="4,6 12,12 4,18" fill="currentColor" fill-opacity="0.35" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><polygon points="12,6 20,12 12,18" fill="currentColor" fill-opacity="0.35" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
    alert:     '<path d="M12 3L2.5 19.5h19L12 3Z" fill="#f59e0b" fill-opacity="0.22" stroke="#fde047" stroke-width="1.8" stroke-linejoin="round"/><line x1="12" y1="9.2" x2="12" y2="14.2" stroke="#fef08a" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="17" r="1.1" fill="#fef08a"/>'
  });

  function renderIconSvg(name, size = 16) {
    const s = Math.max(12, Math.min(36, Number(size) || 16));
    const p = SVG_PATHS[name] || SVG_PATHS.cash;
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${p}</svg>`;
  }

  // =========================================================================
  // 3. 8 PROCEDURALNYCH MATERIAŁÓW ULTRA HD (OFFSCREEN CACHE DPR 3×)
  // =========================================================================
  const patternCache = {};

  function getWoodPattern(ctx) {
    if (patternCache.wood) return patternCache.wood;
    const tile = makeOffscreen(180, 260, (g, w, h) => {
      const plankW = 36;
      const tones = [
        ['#56361d', '#6b4527', '#4a2d17'],
        ['#4f3119', '#633e22', '#442914'],
        ['#5c3b20', '#734b2b', '#4f321a'],
        ['#4d2f18', '#5e3b20', '#402612'],
        ['#57381f', '#6d4728', '#4a2e18']
      ];
      for (let i = 0; i < 5; i++) {
        const x = i * plankW;
        const pal = tones[i];
        const pg = g.createLinearGradient(x, 0, x + plankW, 0);
        pg.addColorStop(0, pal[2]); pg.addColorStop(0.16, pal[1]);
        pg.addColorStop(0.55, pal[0]); pg.addColorStop(0.88, pal[1]); pg.addColorStop(1, pal[2]);
        g.fillStyle = pg;
        g.fillRect(x, 0, plankW, h);

        for (let s = 0; s < 8; s++) {
          const sx = x + 3 + s * 4.1;
          const phase = i * 1.9 + s * 0.7;
          const amp = 1.6 + (s % 3) * 0.9;
          g.strokeStyle = (s % 2 === 0) ? 'rgba(28, 13, 4, 0.27)' : 'rgba(255, 212, 152, 0.08)';
          g.lineWidth = (s % 3 === 0) ? 1.25 : 0.75;
          g.beginPath();
          g.moveTo(sx, 0);
          g.bezierCurveTo(sx + Math.sin(phase) * amp, h * 0.32, sx - Math.cos(phase) * amp, h * 0.68, sx + Math.sin(phase + 1) * 0.6, h);
          g.stroke();
        }
        for (let d = 0; d < 28; d++) {
          const dx = x + 2 + hash2(i * 31 + d, d * 7) * (plankW - 4);
          const dy = hash2(d * 13, i * 17 + d) * h;
          g.fillStyle = (d % 3 === 0) ? 'rgba(255, 224, 178, 0.06)' : 'rgba(18, 8, 2, 0.14)';
          g.fillRect(dx, dy, 0.9, 3.2 + (d % 4));
        }
        if (i === 1 || i === 3) {
          const kx = x + plankW * 0.52;
          const ky = i === 1 ? 82 : 186;
          const krG = g.createRadialGradient(kx, ky, 1, kx, ky, 11);
          krG.addColorStop(0, '#1e0e04'); krG.addColorStop(0.45, '#3b1f0d'); krG.addColorStop(1, 'rgba(59, 31, 13, 0)');
          g.fillStyle = krG;
          g.beginPath(); g.ellipse(kx, ky, 5.5, 11.5, 0.08, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = 'rgba(9, 4, 1, 0.72)'; g.fillRect(x, 0, 1.8, h);
        g.fillStyle = 'rgba(255, 226, 178, 0.18)'; g.fillRect(x + 1.8, 0, 1.3, h);
        g.fillStyle = 'rgba(0, 0, 0, 0.24)'; g.fillRect(x + plankW - 1.5, 0, 1.5, h);

        const nailY = (i % 2 === 0) ? 28 : 232;
        g.fillStyle = '#1f1208'; g.beginPath(); g.arc(x + 5.5, nailY + 0.6, 1.2, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#c89b52'; g.beginPath(); g.arc(x + 5.2, nailY, 1.0, 0, Math.PI * 2); g.fill();
      }
    }, 3);
    patternCache.wood = ctx.createPattern(tile, 'repeat');
    return patternCache.wood;
  }

  function getGreenSteelPattern(ctx) {
    if (patternCache.greenSteel) return patternCache.greenSteel;
    const tile = makeOffscreen(112, 112, (g, w, h) => {
      const base = g.createLinearGradient(0, 0, w, h);
      base.addColorStop(0, '#183c2e'); base.addColorStop(0.5, '#1f4a39'); base.addColorStop(1, '#143226');
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 140; i++) {
        const px = hash2(i * 11, i * 23) * w;
        const py = hash2(i * 37, i * 5) * h;
        const r = 1.6 + hash2(i * 7, i * 19) * 3.4;
        const dg = g.createRadialGradient(px - r * 0.25, py - r * 0.25, 0.2, px, py, r);
        dg.addColorStop(0, 'rgba(7, 22, 16, 0.34)');
        dg.addColorStop(0.68, 'rgba(26, 68, 52, 0.14)');
        dg.addColorStop(1, 'rgba(134, 239, 172, 0.08)');
        g.fillStyle = dg;
        g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fill();
      }
      g.strokeStyle = 'rgba(203, 213, 225, 0.12)'; g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(12, 24); g.lineTo(39, 29); g.moveTo(70, 82); g.lineTo(94, 77);
      g.stroke();
    }, 3);
    patternCache.greenSteel = ctx.createPattern(tile, 'repeat');
    return patternCache.greenSteel;
  }

  function getPegboardPattern(ctx) {
    if (patternCache.pegboard) return patternCache.pegboard;
    const tile = makeOffscreen(36, 36, (g, w, h) => {
      const bg = g.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#785434'); bg.addColorStop(1, '#634326');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 36; i++) {
        g.fillStyle = (i % 2 === 0) ? 'rgba(255, 228, 188, 0.06)' : 'rgba(25, 13, 4, 0.12)';
        g.fillRect(hash2(i, 12) * w, hash2(24, i) * h, 2.2, 0.8);
      }
      g.fillStyle = '#1d1006'; g.beginPath(); g.arc(18, 18, 2.4, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255, 228, 185, 0.24)'; g.lineWidth = 0.85;
      g.beginPath(); g.arc(18.5, 18.5, 2.5, 0.15, Math.PI * 0.88); g.stroke();
    }, 3);
    patternCache.pegboard = ctx.createPattern(tile, 'repeat');
    return patternCache.pegboard;
  }

  function getParcelBackPattern(ctx) {
    if (patternCache.parcelBack) return patternCache.parcelBack;
    const tile = makeOffscreen(64, 64, (g, w, h) => {
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#222b34'); bg.addColorStop(0.48, '#1a222a');
      bg.addColorStop(0.52, '#26303a'); bg.addColorStop(1, '#182028');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0, 0, 0, 0.38)'; g.fillRect(0, 30, w, 2.5);
      g.fillStyle = 'rgba(148, 163, 184, 0.14)'; g.fillRect(0, 32.5, w, 1.2);
      const rivets = [[10, 10], [42, 10], [10, 44], [42, 44]];
      for (let i = 0; i < rivets.length; i++) {
        const [rx, ry] = rivets[i];
        g.fillStyle = '#475569'; g.beginPath(); g.arc(rx, ry, 1.5, 0, Math.PI * 2); g.fill();
      }
    }, 3);
    patternCache.parcelBack = ctx.createPattern(tile, 'repeat');
    return patternCache.parcelBack;
  }

  function getLinoleumPattern(ctx) {
    if (patternCache.linoleum) return patternCache.linoleum;
    const tile = makeOffscreen(80, 80, (g, w, h) => {
      const half = w * 0.5;
      const fleckCols = ['rgba(254, 240, 138, 0.09)', 'rgba(226, 232, 240, 0.08)', 'rgba(15, 23, 42, 0.24)'];
      for (let ty = 0; ty < 2; ty++) {
        for (let tx = 0; tx < 2; tx++) {
          const x = tx * half, y = ty * half;
          const lightTile = (tx + ty) % 2 === 0;
          g.fillStyle = lightTile ? '#283139' : '#1e262d';
          g.fillRect(x, y, half, half);
          for (let f = 0; f < 18; f++) {
            g.fillStyle = fleckCols[f % fleckCols.length];
            g.fillRect(x + 2 + hash2(tx * 53 + f, ty * 19 + f) * (half - 4), y + 2 + hash2(ty * 41 + f, tx * 29 + f) * (half - 4), 1.6, 1.2);
          }
          g.strokeStyle = 'rgba(0, 0, 0, 0.36)'; g.lineWidth = 1;
          g.strokeRect(x + 0.5, y + 0.5, half - 1, half - 1);
        }
      }
    }, 3);
    patternCache.linoleum = ctx.createPattern(tile, 'repeat');
    return patternCache.linoleum;
  }

  function getCounterLaminatePattern(ctx) {
    if (patternCache.laminate) return patternCache.laminate;
    const tile = makeOffscreen(128, 96, (g, w, h) => {
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#a69076'); bg.addColorStop(0.25, '#917b62');
      bg.addColorStop(0.85, '#735f48'); bg.addColorStop(1, '#584734');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) {
        g.fillStyle = (i % 3 === 0) ? 'rgba(255, 245, 225, 0.11)' : 'rgba(62, 42, 24, 0.14)';
        g.fillRect(hash2(i * 13, 3) * w, hash2(9, i * 29) * h, 1.2 + hash2(i, 41) * 3.0, 0.8 + hash2(17, i) * 1.3);
      }
    }, 3);
    patternCache.laminate = ctx.createPattern(tile, 'repeat');
    return patternCache.laminate;
  }

  function getBrushedMetalPattern(ctx) {
    if (patternCache.brushedMetal) return patternCache.brushedMetal;
    const tile = makeOffscreen(120, 64, (g, w, h) => {
      const bg = g.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#94a3b8'); bg.addColorStop(0.45, '#cbd5e1');
      bg.addColorStop(0.75, '#8596ab'); bg.addColorStop(1, '#b8c4d4');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 1.2) {
        const a = 0.04 + hash2(Math.floor(y * 3), 55) * 0.08;
        g.fillStyle = (Math.floor(y) % 2 === 0) ? `rgba(255,255,255,${a.toFixed(3)})` : `rgba(15,23,42,${(a * 0.9).toFixed(3)})`;
        g.fillRect(0, y, w, 0.8);
      }
    }, 3);
    patternCache.brushedMetal = ctx.createPattern(tile, 'repeat');
    return patternCache.brushedMetal;
  }

  function getCardboardPattern(ctx) {
    if (patternCache.cardboard) return patternCache.cardboard;
    const tile = makeOffscreen(96, 96, (g, w, h) => {
      g.fillStyle = '#b98c5d'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 4) {
        g.fillStyle = 'rgba(72, 42, 16, 0.07)'; g.fillRect(0, y, w, 1.5);
        g.fillStyle = 'rgba(255, 232, 198, 0.06)'; g.fillRect(0, y + 1.5, w, 1.0);
      }
      for (let i = 0; i < 90; i++) {
        g.fillStyle = (i % 2 === 0) ? 'rgba(66, 36, 12, 0.14)' : 'rgba(255, 240, 210, 0.10)';
        g.fillRect(hash2(i * 19, 4) * w, hash2(11, i * 23) * h, 2.4, 0.8);
      }
    }, 3);
    patternCache.cardboard = ctx.createPattern(tile, 'repeat');
    return patternCache.cardboard;
  }

  // =========================================================================
  // 4. STALORYTNICZA WALUTA BANKU MECEPY (+ ŚLADY OBIEGU ORYGINAŁÓW)
  // =========================================================================
  function drawMecepyKingPortrait(ctx, style, cx, cy, scale = 1.0, gag = null) {
    if (!style) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    const capeG = ctx.createLinearGradient(-22, 0, 22, 26);
    capeG.addColorStop(0, style.cape || '#4d371d'); capeG.addColorStop(0.5, '#1e140c'); capeG.addColorStop(1, style.cape || '#4d371d');
    ctx.fillStyle = capeG;
    ctx.beginPath();
    ctx.moveTo(-24, 26); ctx.quadraticCurveTo(-22, 5, -9, 2);
    ctx.lineTo(9, 2); ctx.quadraticCurveTo(22, 5, 24, 26);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.72)'; ctx.lineWidth = 1.4; ctx.stroke();

    ctx.fillStyle = '#f1ede4';
    ctx.beginPath(); ctx.ellipse(0, 5.5, 14.5, 5.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#eab308'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 4.5, 10.5, 0.35, Math.PI - 0.35); ctx.stroke();
    ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(0, 15.2, 2.2, 0, Math.PI * 2); ctx.fill();

    const hairBase = style.hair || '#3b2416';
    ctx.fillStyle = hairBase;
    ctx.beginPath(); ctx.ellipse(0, -10, 15.2, 16.0, 0, 0, Math.PI * 2); ctx.fill();

    const skinG = ctx.createRadialGradient(-3.5, -13, 2, 0, -9, 15);
    skinG.addColorStop(0, '#fff2df'); skinG.addColorStop(0.45, style.skin || '#ecc8a0'); skinG.addColorStop(1, '#b88b62');
    ctx.fillStyle = skinG;
    ctx.strokeStyle = 'rgba(42, 22, 8, 0.72)'; ctx.lineWidth = 1.15;
    ctx.beginPath(); ctx.ellipse(0, -10, 11.6, 14.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.strokeStyle = 'rgba(92, 54, 28, 0.62)'; ctx.lineWidth = 1.05;
    ctx.beginPath(); ctx.moveTo(0, -13.5); ctx.lineTo(0.8, -7.8); ctx.quadraticCurveTo(0, -6.4, -1.6, -7.4); ctx.stroke();

    ctx.fillStyle = hairBase;
    if (style.beard === 'long' || style.beard === 'full') {
      const len = style.beard === 'long' ? 11 : 4.5;
      ctx.beginPath();
      ctx.moveTo(-10.2, -7); ctx.quadraticCurveTo(-9.5, 6 + len, 0, 9 + len);
      ctx.quadraticCurveTo(9.5, 6 + len, 10.2, -7); ctx.closePath(); ctx.fill();
    } else if (style.beard === 'short') {
      ctx.beginPath(); ctx.arc(0, -6, 10.7, 0.22, Math.PI - 0.22); ctx.fill();
    } else if (style.beard === 'goatee') {
      ctx.beginPath(); ctx.ellipse(0, 2.5, 4.6, 5.2, 0, 0, Math.PI * 2); ctx.fill();
    }

    if (style.beard === 'mustache_big' || style.beard === 'sarmatian' || style.beard === 'full' || style.beard === 'long') {
      ctx.fillStyle = hairBase;
      ctx.beginPath();
      if (style.beard === 'sarmatian') {
        ctx.moveTo(0, -5.2); ctx.quadraticCurveTo(-8.5, -7.6, -15, -0.8); ctx.quadraticCurveTo(-6.5, -1.8, 0, -2.0);
        ctx.quadraticCurveTo(6.5, -1.8, 15, -0.8); ctx.quadraticCurveTo(8.5, -7.6, 0, -5.2);
      } else {
        ctx.ellipse(0, -4.2, 8.6, 2.8, 0, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    for (let s = -1; s <= 1; s += 2) {
      const ex = s * 4.4, ey = -12.2;
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(ex, ey, 2.4, 1.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(ex, ey, 1.25, 0, Math.PI * 2); ctx.fill();
    }

    ctx.strokeStyle = hairBase; ctx.lineWidth = 1.45; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7.4, -15.5); ctx.lineTo(-2.3, -15.5);
    ctx.moveTo(2.3, -15.5); ctx.lineTo(7.4, -15.5);
    ctx.stroke();

    if (style.monocle) {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.25)'; ctx.strokeStyle = '#facc15'; ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.arc(4.5, -12.2, 4.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    if (gag === 'sunglasses') {
      ctx.fillStyle = '#090d16';
      roundedRect(ctx, -9.8, -15.2, 8.8, 5.8, 1.5); ctx.fill();
      roundedRect(ctx, 1.0, -15.2, 8.8, 5.8, 1.5); ctx.fill();
      ctx.fillRect(-1.5, -13.6, 3.0, 1.6);
    } else if (gag === 'clown_nose') {
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(0, -8.4, 4.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-1.3, -9.9, 1.25, 0, Math.PI * 2); ctx.fill();
    }

    if (gag !== 'no_crown') {
      const crownH = style.crown === 'imperial' || style.crown === 'gold_tall' ? 12.5 : 9.5;
      const crG = ctx.createLinearGradient(-11, -20 - crownH, 11, -19);
      crG.addColorStop(0, '#fef08a'); crG.addColorStop(0.45, '#eab308'); crG.addColorStop(1, '#a16207');
      ctx.fillStyle = crG; ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(-10.8, -19.8); ctx.lineTo(-12.0, -20 - crownH);
      ctx.lineTo(-5.6, -20 - crownH * 0.44); ctx.lineTo(0, -20 - crownH - 2.8);
      ctx.lineTo(5.6, -20 - crownH * 0.44); ctx.lineTo(12.0, -20 - crownH);
      ctx.lineTo(10.8, -19.8); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(0, -21.0, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawGuillocheRosette(ctx, cx, cy, r, petals, strokeColor, alpha = 0.24) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = strokeColor; ctx.globalAlpha = alpha; ctx.lineWidth = 0.75;
    ctx.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const rad = r * (0.74 + 0.26 * Math.cos(a * petals));
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath(); ctx.stroke();
    ctx.restore();
  }

  function drawBanknoteWearOverlay(ctx, wearType) {
    if (!wearType) return;
    ctx.save();
    if (wearType === 'torn_corner') {
      ctx.fillStyle = '#0c1218';
      ctx.beginPath();
      ctx.moveTo(192, 110); ctx.lineTo(198, 102); ctx.lineTo(204, 104);
      ctx.lineTo(209, 95); ctx.lineTo(214, 97); ctx.lineTo(220, 86); ctx.lineTo(220, 110);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#f8f4ea'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(192, 110); ctx.lineTo(198, 102); ctx.lineTo(204, 104);
      ctx.lineTo(209, 95); ctx.lineTo(214, 97); ctx.lineTo(220, 86);
      ctx.stroke();
    } else if (wearType === 'heavy_crease') {
      const cg = ctx.createLinearGradient(83, 0, 91, 0);
      cg.addColorStop(0, 'rgba(0,0,0,0)'); cg.addColorStop(0.42, 'rgba(20, 14, 8, 0.34)');
      cg.addColorStop(0.55, 'rgba(255, 250, 240, 0.56)'); cg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cg; ctx.fillRect(83, 2, 8, 106);
      ctx.strokeStyle = 'rgba(255, 250, 240, 0.50)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(18, 108); ctx.lineTo(58, 66); ctx.stroke();
    } else if (wearType === 'coffee_stain') {
      const sg = ctx.createRadialGradient(48, 76, 4, 48, 76, 22);
      sg.addColorStop(0, 'rgba(120, 62, 18, 0.14)'); sg.addColorStop(0.76, 'rgba(120, 62, 18, 0.22)');
      sg.addColorStop(0.92, 'rgba(92, 42, 10, 0.42)'); sg.addColorStop(1, 'rgba(92, 42, 10, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(48, 76, 22, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(154, 34, 9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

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
    ctx.scale(w / 220, h / 110);

    const paperG = ctx.createLinearGradient(0, 0, 220, 110);
    paperG.addColorStop(0, colorSpec.bg); paperG.addColorStop(0.28, '#f8f4ea');
    paperG.addColorStop(0.68, '#f4efe2'); paperG.addColorStop(1, colorSpec.bg);
    ctx.fillStyle = paperG; roundedRect(ctx, 0, 0, 220, 110, 5); ctx.fill();

    ctx.save();
    roundedRect(ctx, 4, 4, 212, 102, 3); ctx.clip();
    drawGuillocheRosette(ctx, 116, 61, 41, 14, colorSpec.bgDark, 0.22);
    drawGuillocheRosette(ctx, 36, 72, 18, 8, colorSpec.bgDark, 0.18);

    const rightBarG = ctx.createLinearGradient(166, 0, 220, 110);
    rightBarG.addColorStop(0, colorSpec.bgDark); rightBarG.addColorStop(1, colorSpec.accent);
    ctx.fillStyle = rightBarG; ctx.fillRect(166, 0, 54, 110);

    const headG = ctx.createLinearGradient(0, 0, 220, 0);
    headG.addColorStop(0, colorSpec.accent); headG.addColorStop(0.65, colorSpec.bgDark); headG.addColorStop(1, colorSpec.accent);
    ctx.fillStyle = headG; ctx.fillRect(0, 0, 220, 19.5);
    ctx.restore();

    if (hasStrip) {
      const stripG = ctx.createLinearGradient(63, 19, 71, 106);
      stripG.addColorStop(0, colorSpec.strip); stripG.addColorStop(0.5, '#ffffff'); stripG.addColorStop(1, colorSpec.strip);
      ctx.fillStyle = stripG; ctx.globalAlpha = 0.80;
      ctx.fillRect(63.5, 19.5, 5.5, 86.5); ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = colorSpec.accent; ctx.lineWidth = 2.0; roundedRect(ctx, 2, 2, 216, 106, 4); ctx.stroke();
    ctx.fillStyle = '#fef9c3'; ctx.font = '800 10.2px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`WYDANO PRZEZ ${bankTitle}`, 10, 13.5);

    ctx.fillStyle = 'rgba(255, 250, 238, 0.95)'; ctx.strokeStyle = colorSpec.bgDark; ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.ellipse(116, 61, 31.5, 35.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(116, 61, 29, 33, 0, 0, Math.PI * 2); ctx.clip();
    drawMecepyKingPortrait(ctx, realSpec.kingStyle, 116, 69, 1.04, portraitGag);
    ctx.restore();

    ctx.fillStyle = colorSpec.accent; ctx.font = '800 6.4px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(realSpec.kingName.toUpperCase(), 116, 102.8);

    ctx.fillStyle = colorSpec.accent; ctx.font = '800 26px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(realSpec.short, 11, 46);
    ctx.font = '800 8.8px "Space Grotesk", sans-serif'; ctx.fillText('ZŁOTYCH', 11, 56.5);

    ctx.fillStyle = '#ffffff'; ctx.font = '800 22px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(realSpec.short, 193, 46);
    ctx.font = '700 8.8px "Space Grotesk", sans-serif'; ctx.fillStyle = '#fef9c3'; ctx.fillText('PLN', 193, 58);

    ctx.fillStyle = hasStrip ? '#991b1b' : 'rgba(153, 27, 27, 0.32)';
    ctx.font = '800 8px monospace'; ctx.textAlign = 'left';
    ctx.fillText(noteObj.serial || `${realSpec.serialPrefix}482910`, 10, 99);

    if (!noteObj.isFake && noteObj.wearType) drawBanknoteWearOverlay(ctx, noteObj.wearType);
    ctx.restore();
  }

  function drawMecepyCoin(ctx, coinSpec, cx, cy, rOverride = null) {
    if (!coinSpec) return;
    const r = rOverride || coinSpec.r || 15;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)'; ctx.beginPath(); ctx.arc(1.6, 2.4, r + 0.4, 0, Math.PI * 2); ctx.fill();
    const og = ctx.createLinearGradient(-r, -r, r, r);
    og.addColorStop(0, '#ffffff'); og.addColorStop(0.3, coinSpec.outer); og.addColorStop(1, coinSpec.rim);
    ctx.fillStyle = og; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = coinSpec.rim; ctx.lineWidth = 1.25; ctx.stroke();
    ctx.fillStyle = coinSpec.inner; ctx.beginPath(); ctx.arc(0, 0, r * 0.69, 0, Math.PI * 2); ctx.fill();
    const fSize = Math.max(8, Math.round(r * 0.68));
    ctx.font = `800 ${fSize}px "Space Grotesk", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0f172a'; ctx.fillText(coinSpec.short, 0.3, 0.6);
    ctx.restore();
  }

  const noteThumbCache = new Map();
  function getBanknoteDataUrl(noteObj, w = 260, h = 130) {
    const key = `${noteObj.valueGr}_${noteObj.isFake ? 1 : 0}_${noteObj.defect || ''}_${noteObj.wearType || ''}_${noteObj.fakeBankText || ''}_${noteObj.wrongColorValueGr || ''}_${noteObj.fakePortraitGag || ''}_${noteObj.serial || ''}_${w}`;
    if (noteThumbCache.has(key)) return noteThumbCache.get(key);
    const c = makeOffscreen(w, h, (g) => { drawMecepyBanknote(g, noteObj, 0, 0, w, h); }, 3);
    const url = c.toDataURL('image/png');
    if (noteThumbCache.size > 48) noteThumbCache.clear();
    noteThumbCache.set(key, url);
    return url;
  }

  // =========================================================================
  // 5. SILNIK DYNAMICZNEGO OŚWIETLENIA WNĘTRZA (PORA DNIA + POGODA + LAMPY)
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
    let top, mid, bot, duskFactor;
    if (dayRatio < 0.24) {
      const t = dayRatio / 0.24;
      top = lerpColor('#1e3a5f', '#2563eb', t); mid = lerpColor('#93708d', '#60a5fa', t); bot = lerpColor('#f7b28b', '#dbeafe', t);
      duskFactor = (1 - t) * 0.26;
    } else if (dayRatio < 0.64) {
      const t = (dayRatio - 0.24) / 0.40;
      top = lerpColor('#2563eb', '#1d4ed8', t); mid = lerpColor('#60a5fa', '#7dd3fc', t); bot = lerpColor('#dbeafe', '#fef3c7', t);
      duskFactor = 0;
    } else if (dayRatio < 0.84) {
      const t = (dayRatio - 0.64) / 0.20;
      top = lerpColor('#1d4ed8', '#1e1b4b', t); mid = lerpColor('#7dd3fc', '#b45309', t); bot = lerpColor('#fef3c7', '#fb923c', t);
      duskFactor = t * 0.66;
    } else {
      const t = (dayRatio - 0.84) / 0.16;
      top = lerpColor('#1e1b4b', '#070b1a', t); mid = lerpColor('#b45309', '#1e293b', t); bot = lerpColor('#fb923c', '#334155', t);
      duskFactor = 0.66 + t * 0.34;
    }
    if (weather === 'rain') {
      top = lerpColor(top, '#1e293b', 0.62); mid = lerpColor(mid, '#334155', 0.62); bot = lerpColor(bot, '#475569', 0.55);
      duskFactor = Math.max(duskFactor, 0.44);
    } else if (weather === 'cloudy') {
      top = lerpColor(top, '#3b4a5e', 0.35); mid = lerpColor(mid, '#64748b', 0.32);
    }
    return { top, mid, bot, duskFactor };
  }

  function computeInteriorLighting(session, state, time = 0) {
    const dayRatio = clamp((session && session.dayTimeSec ? session.dayTimeSec : 0) / Math.max(1, (session && session.dayDurationSec) || 420), 0, 1);
    const weather = (session && session.weather) || 'clear';
    const sky = getSkyPalette(dayRatio, weather);

    const weatherDim = weather === 'rain' ? 0.30 : (weather === 'cloudy' ? 0.14 : 0);
    const dawnDim = dayRatio < 0.14 ? (1 - dayRatio / 0.14) * 0.24 : 0;
    const eveningDim = dayRatio > 0.62 ? clamp((dayRatio - 0.62) / 0.38, 0, 1) * 0.66 : 0;

    const shouldAutoLights = dayRatio >= 0.74 || weather === 'rain' || dayRatio < 0.05;
    const override = session ? session.lightsOverride : null;
    const lightsOn = override === true ? true : (override === false ? false : shouldAutoLights);

    const baseLampPower = (state && typeof state.lampPower === 'number') ? clamp(state.lampPower, 0, 1) : (lightsOn ? 1 : 0);
    let lampPower = baseLampPower;
    if (baseLampPower > 0.05 && baseLampPower < 0.90) {
      const stutter = Math.sin(time * 58) * Math.cos(time * 23);
      lampPower = clamp(baseLampPower * (stutter > -0.25 ? 1.0 : 0.28), 0, 1);
    } else if (baseLampPower >= 0.95 && Math.sin(time * 31) > 0.992) {
      lampPower = 0.80;
    }

    const naturalDarkness = clamp(Math.max(dawnDim, eveningDim) + weatherDim * 0.55, 0, 0.76);
    const effectiveDarkness = clamp(naturalDarkness - lampPower * 0.48, 0, 0.74);
    const goldenPeak = weather === 'clear'
      ? Math.max(0, 1 - Math.abs(dayRatio - 0.72) / 0.14)
      : (weather === 'cloudy' ? Math.max(0, 1 - Math.abs(dayRatio - 0.72) / 0.12) * 0.35 : 0);

    return {
      dayRatio, duskFactor: sky.duskFactor, weatherDim, shouldAutoLights, lightsOn, lampPower,
      naturalDarkness, effectiveDarkness,
      sunBeamAlpha: clamp(goldenPeak * 0.28, 0, 0.30),
      dawnTint: clamp(dawnDim * 0.55, 0, 0.18),
      coolTint: weather === 'rain' ? 0.15 : (weather === 'cloudy' ? 0.07 : 0)
    };
  }

  // =========================================================================
  // 6. ŻYWA ULICA ZA OKIENKIEM I SZYBA OKIENKA RUCH
  // =========================================================================
  function drawStreetAndSky(ctx, session, state, time, cameraX) {
    const wr = LAYOUT.windowRect;
    const centerAnchorX = 1200 + SHIFT_X;
    const dayRatio = clamp((session.dayTimeSec || 0) / Math.max(1, session.dayDurationSec || 420), 0, 1);
    const sky = getSkyPalette(dayRatio, session.weather);
    const pxFar = clamp((cameraX - centerAnchorX) * 0.032, -60, 60);
    const pxMid = clamp((cameraX - centerAnchorX) * 0.068, -95, 95);

    ctx.save();
    ctx.beginPath(); ctx.rect(wr.x, wr.y, wr.w, wr.h); ctx.clip();

    const sg = ctx.createLinearGradient(0, wr.y, 0, wr.y + wr.h);
    sg.addColorStop(0, sky.top); sg.addColorStop(0.55, sky.mid); sg.addColorStop(1, sky.bot);
    ctx.fillStyle = sg; ctx.fillRect(wr.x, wr.y, wr.w, wr.h);

    if (sky.duskFactor > 0.52 && session.weather !== 'rain') {
      const starA = (sky.duskFactor - 0.52) / 0.48;
      for (let i = 0; i < 32; i++) {
        const sx = wr.x + ((i * 73 + 19) % wr.w);
        const sy = wr.y + ((i * 41 + 11) % 96);
        const tw = 0.42 + 0.58 * Math.sin(time * 2.3 + i * 1.4);
        ctx.fillStyle = `rgba(255, 250, 235, ${(starA * tw * 0.88).toFixed(2)})`;
        ctx.fillRect(sx, sy, (i % 4 === 0) ? 2.1 : 1.5, (i % 4 === 0) ? 2.1 : 1.5);
      }
    }

    if (session.weather !== 'rain') {
      const orbX = wr.x + 82 + dayRatio * (wr.w - 156) - pxFar * 0.45;
      const orbY = wr.y + 78 - Math.sin(dayRatio * Math.PI) * 46;
      const isNight = dayRatio > 0.86;
      const og = ctx.createRadialGradient(orbX, orbY, 4, orbX, orbY, isNight ? 36 : 64);
      og.addColorStop(0, isNight ? '#fef9c3' : '#fffbeb');
      og.addColorStop(0.35, isNight ? 'rgba(186,230,253,0.36)' : 'rgba(251,191,36,0.44)');
      og.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = og; ctx.beginPath(); ctx.arc(orbX, orbY, isNight ? 36 : 64, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = isNight ? '#fef9c3' : '#fef08a';
      ctx.beginPath(); ctx.arc(orbX, orbY, isNight ? 10 : 14.5, 0, Math.PI * 2); ctx.fill();
    }

    for (let c = 0; c < 5; c++) {
      const cw = 84 + (c % 3) * 34;
      const cx = wr.x + (((c * 155 + time * (5.5 + c * 1.6) - pxFar) % (wr.w + cw * 2)) + (wr.w + cw * 2)) % (wr.w + cw * 2) - cw;
      const cy = wr.y + 22 + (c % 3) * 20;
      ctx.fillStyle = session.weather === 'rain' ? 'rgba(30, 41, 59, 0.56)' : 'rgba(248, 250, 252, 0.30)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw * 0.5, 13, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cw * 0.24, cy + 4, cw * 0.34, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wielka płyta osiedla PRL
    const blkLeft = wr.x + 26 - pxFar, blkTop = wr.y + 52, blkW = 290, blkH = 158;
    const blkG = ctx.createLinearGradient(blkLeft, blkTop, blkLeft + blkW, blkTop + blkH);
    blkG.addColorStop(0, lerpColor('#98a4b2', '#2c3648', sky.duskFactor));
    blkG.addColorStop(1, lerpColor('#7c8897', '#202837', sky.duskFactor));
    ctx.fillStyle = blkG; ctx.fillRect(blkLeft, blkTop, blkW, blkH);
    ctx.fillStyle = lerpColor('#687483', '#19202d', sky.duskFactor); ctx.fillRect(blkLeft + blkW, blkTop + 4, 28, blkH - 4);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 7; col++) {
        const ox = blkLeft + 11 + col * 39, oy = blkTop + 10 + row * 31;
        const seed = (row * 13 + col * 7) % 11;
        const lit = sky.duskFactor > 0.34 && ((seed + session.day) % 3 !== 0);
        ctx.fillStyle = lit ? (seed % 2 === 0 ? '#fde68a' : '#fef08a') : lerpColor('#334155', '#111827', sky.duskFactor);
        ctx.fillRect(ox, oy, 22, 14);
        ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 0.8; ctx.strokeRect(ox, oy, 22, 14);
      }
    }

    const p2x = wr.x + 372 - pxFar, p2y = wr.y + 84;
    ctx.fillStyle = lerpColor('#a8977f', '#2d2936', sky.duskFactor); ctx.fillRect(p2x, p2y, 178, 126);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        const lit = sky.duskFactor > 0.38 && ((r + c + session.day) % 2 === 0);
        ctx.fillStyle = lit ? '#fed7aa' : '#1e293b';
        ctx.fillRect(p2x + 14 + c * 38, p2y + 14 + r * 30, 22, 15);
      }
    }

    const drawTree = (tx, ty, rad) => {
      const sway = Math.sin(time * 1.6 + tx * 0.05) * 2.5;
      ctx.fillStyle = lerpColor('#4a321d', '#1c1512', sky.duskFactor); ctx.fillRect(tx - 4, ty - 28, 8, 34);
      ctx.fillStyle = lerpColor('#234729', '#0c1c13', sky.duskFactor);
      ctx.beginPath(); ctx.arc(tx + sway, ty - 41, rad, 0, Math.PI * 2);
      ctx.arc(tx - rad * 0.56 + sway * 0.7, ty - 33, rad * 0.74, 0, Math.PI * 2);
      ctx.arc(tx + rad * 0.58 + sway * 0.8, ty - 34, rad * 0.72, 0, Math.PI * 2); ctx.fill();
    };
    drawTree(wr.x + 42 - pxMid, wr.y + 216, 28);
    drawTree(wr.x + 356 - pxMid, wr.y + 214, 24);
    drawTree(wr.x + 536 - pxMid, wr.y + 218, 30);

    const roadY = wr.y + 204;
    ctx.fillStyle = lerpColor('#475569', '#19202c', sky.duskFactor); ctx.fillRect(wr.x, roadY, wr.w, 34);
    ctx.fillStyle = 'rgba(241, 245, 249, 0.48)';
    for (let rx = wr.x - 10; rx < wr.x + wr.w + 30; rx += 46) ctx.fillRect(rx - (pxMid % 46), roadY + 15, 22, 3);

    const vehicleCycle = (time * 54) % 1500;
    if (vehicleCycle < 760) {
      const vx = wr.x - 140 + vehicleCycle;
      const isBus = Math.floor((time * 54) / 1500) % 3 === 0;
      if (isBus) {
        ctx.fillStyle = '#b91c1c'; roundedRect(ctx, vx, roadY - 26, 114, 34, 4); ctx.fill();
        ctx.fillStyle = '#fef3c7'; ctx.fillRect(vx + 2, roadY - 24, 110, 15);
        ctx.fillStyle = sky.duskFactor > 0.35 ? '#fde68a' : '#1e293b';
        for (let wx = 8; wx < 98; wx += 22) ctx.fillRect(vx + wx, roadY - 22, 16, 11);
        ctx.fillStyle = '#090d16';
        ctx.beginPath(); ctx.arc(vx + 24, roadY + 8, 7, 0, Math.PI * 2); ctx.arc(vx + 88, roadY + 8, 7, 0, Math.PI * 2); ctx.fill();
      } else {
        const carCols = ['#0284c7', '#d97706', '#e2e8f0', '#16a34a'];
        ctx.fillStyle = carCols[Math.floor((time * 54) / 1500) % carCols.length];
        roundedRect(ctx, vx, roadY - 12, 54, 18, 4); ctx.fill();
        ctx.beginPath(); ctx.moveTo(vx + 10, roadY - 12); ctx.lineTo(vx + 17, roadY - 22); ctx.lineTo(vx + 39, roadY - 22); ctx.lineTo(vx + 45, roadY - 12); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#090d16';
        ctx.beginPath(); ctx.arc(vx + 12, roadY + 6, 5.5, 0, Math.PI * 2); ctx.arc(vx + 42, roadY + 6, 5.5, 0, Math.PI * 2); ctx.fill();
      }
    }

    const stopX = wr.x + 412 - pxMid;
    ctx.fillStyle = '#334155'; ctx.fillRect(stopX, roadY - 54, 4, 60);
    ctx.fillStyle = '#dc2626'; roundedRect(ctx, stopX - 10, roadY - 60, 24, 21, 3); ctx.fill();
    ctx.fillStyle = '#facc15'; ctx.fillRect(stopX - 7, roadY - 56, 18, 13);
    ctx.fillStyle = '#0f172a'; ctx.font = '800 8px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('BUS', stopX + 2, roadY - 47);

    ctx.fillStyle = lerpColor('#94a3b8', '#334155', sky.duskFactor);
    ctx.fillRect(wr.x, roadY + 32, wr.w, wr.y + wr.h - (roadY + 32));

    const lampXs = [wr.x + 126 - pxMid, wr.x + 470 - pxMid];
    for (let i = 0; i < lampXs.length; i++) {
      const lx = lampXs[i];
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(lx, roadY + 30); ctx.lineTo(lx, wr.y + 38); ctx.lineTo(lx + 16, wr.y + 38); ctx.stroke();
      if (sky.duskFactor > 0.38) {
        const lg = ctx.createRadialGradient(lx + 16, wr.y + 42, 3, lx + 16, wr.y + 54, 82);
        lg.addColorStop(0, `rgba(253, 224, 71, ${(0.38 * sky.duskFactor).toFixed(2)})`);
        lg.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx + 16, wr.y + 54, 82, 0, Math.PI * 2); ctx.fill();
      }
    }

    const kli = C();
    const queue = (state && Array.isArray(state.queue)) ? state.queue : [];
    for (let q = Math.min(2, queue.length - 1); q >= 0; q--) {
      const qCli = queue[q];
      const qx = wr.x + 132 - q * 54 + Math.sin(time * 1.1 + q) * 2;
      const qy = wr.y + wr.h - 24 - q * 6;
      if (kli && typeof kli.drawQueueSilhouette === 'function') kli.drawQueueSilhouette(ctx, qCli, qx, qy, 0.56 - q * 0.08, time);
    }

    const active = state && state.activeClient;
    if (active && kli && typeof kli.drawClient === 'function') {
      let offsetX = 0;
      if (active.state === 'entering') {
        const ease = 1 - Math.pow(1 - clamp(active.enterProgress || 0, 0, 1), 3);
        offsetX = (1 - ease) * -230;
      } else if (active.state === 'leaving') {
        const ease = Math.pow(clamp(active.leaveProgress || 0, 0, 1), 2);
        offsetX = ease * 280;
      }
      kli.drawClient(ctx, active, wr.x + wr.w * 0.34 + offsetX, wr.y + wr.h + 10, 1.08, time);
    }

    if (D().hasUpgrade(session, 'eq_led_sign')) {
      const ledGlow = ctx.createLinearGradient(0, wr.y, 0, wr.y + 62);
      ledGlow.addColorStop(0, 'rgba(56, 189, 248, 0.28)'); ledGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = ledGlow; ctx.fillRect(wr.x, wr.y, wr.w, 62);
    }
    ctx.restore();
  }

  function drawWindowGlassAndFrame(ctx, session, state, time) {
    const wr = LAYOUT.windowRect;
    const openingH = 112;
    const glassH = wr.h - openingH;
    const hasHydro = D().hasUpgrade(session, 'eq_hydro_glass');

    ctx.save();
    ctx.beginPath(); ctx.rect(wr.x, wr.y, wr.w, glassH); ctx.clip();
    ctx.fillStyle = hasHydro ? 'rgba(186, 230, 253, 0.085)' : 'rgba(186, 230, 253, 0.05)';
    ctx.fillRect(wr.x, wr.y, wr.w, glassH);

    ctx.fillStyle = hasHydro ? 'rgba(224, 242, 254, 0.14)' : 'rgba(255, 255, 255, 0.09)';
    ctx.beginPath();
    ctx.moveTo(wr.x + 36, wr.y); ctx.lineTo(wr.x + 118, wr.y);
    ctx.lineTo(wr.x + 42, wr.y + glassH); ctx.lineTo(wr.x - 16, wr.y + glassH); ctx.closePath(); ctx.fill();

    const dirt = clamp(Number(session.windowDirt) || 0, 0, 1);
    if (dirt > 0.04) {
      for (let i = 0; i < 9; i++) {
        const dx = wr.x + 48 + ((i * 63) % (wr.w - 96));
        const dy = wr.y + 24 + ((i * 47) % (glassH - 42));
        const r = 18 + (i % 3) * 14;
        const dg = ctx.createRadialGradient(dx, dy, 2, dx, dy, r);
        dg.addColorStop(0, `rgba(92, 76, 54, ${(dirt * 0.42).toFixed(2)})`);
        dg.addColorStop(1, 'rgba(92, 76, 54, 0)');
        ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
      }
    }

    if (session.weather === 'rain') {
      ctx.strokeStyle = hasHydro ? 'rgba(224, 242, 254, 0.30)' : 'rgba(224, 242, 254, 0.46)';
      ctx.fillStyle = 'rgba(224, 242, 254, 0.60)'; ctx.lineWidth = 1.1;
      const dropCount = hasHydro ? 18 : 32;
      for (let i = 0; i < dropCount; i++) {
        const rx = wr.x + ((i * 47 + 13) % wr.w);
        const ry = wr.y + (((time * ((hasHydro ? 50 : 26) + (i % 4) * 12) + i * 37) % (glassH + 20)) - 10);
        ctx.beginPath(); ctx.moveTo(rx, ry - (hasHydro ? 6 : 11)); ctx.lineTo(rx, ry); ctx.stroke();
        ctx.beginPath(); ctx.arc(rx, ry, hasHydro ? 1.4 : 1.9, 0, Math.PI * 2); ctx.fill();
      }
    }

    ctx.save();
    ctx.translate(wr.x + 14, wr.y + 12);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.92)'; roundedRect(ctx, 0, 0, 78, 34, 4); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '800 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('18+ STOP', 39, 15.5); ctx.font = '700 6.5px Inter, sans-serif'; ctx.fillText('ALKOHOL I TYTOŃ', 39, 26.5);
    ctx.restore();

    ctx.save();
    ctx.translate(wr.x + wr.w - 96, wr.y + 12);
    ctx.fillStyle = 'rgba(14, 116, 144, 0.90)'; roundedRect(ctx, 0, 0, 82, 34, 4); ctx.fill();
    ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = '#fef08a'; ctx.font = '800 8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PŁATNOŚĆ KARTĄ', 41, 14.5); ctx.fillStyle = '#e0f2fe'; ctx.font = '700 7px Inter, sans-serif';
    ctx.fillText(hasHydro ? 'HYDRO-SZKŁO PRO' : 'BANK MECEPY PLN', 41, 26);
    ctx.restore();

    ctx.fillStyle = 'rgba(224, 242, 254, 0.62)'; ctx.fillRect(wr.x, wr.y + glassH - 4, wr.w, 4);
    ctx.restore();

    if (session.shutterJammed) {
      const shH = 114;
      ctx.save();
      const shG = ctx.createLinearGradient(0, wr.y, 0, wr.y + shH);
      shG.addColorStop(0, '#475569'); shG.addColorStop(1, '#1e293b');
      ctx.fillStyle = shG; ctx.fillRect(wr.x, wr.y, wr.w, shH);
      const hRect = LAYOUT.shutterHandle;
      ctx.fillStyle = `rgba(245, 158, 11, ${(0.65 + 0.35 * Math.sin(time * 6)).toFixed(2)})`;
      roundedRect(ctx, hRect.x, hRect.y, hRect.w, hRect.h, 5); ctx.fill();
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#090d16'; ctx.font = '800 10px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('PODNIEŚ ROLETĘ', hRect.x + hRect.w * 0.5, hRect.y + 22);
      ctx.restore();
    }

    const frameW = 14;
    ctx.save();
    ctx.fillStyle = getGreenSteelPattern(ctx);
    ctx.fillRect(wr.x - frameW, wr.y - frameW, wr.w + frameW * 2, frameW);
    ctx.fillRect(wr.x - frameW, wr.y, frameW, wr.h);
    ctx.fillRect(wr.x + wr.w, wr.y, frameW, wr.h);
    ctx.strokeStyle = '#07140e'; ctx.lineWidth = 2.4; ctx.strokeRect(wr.x, wr.y, wr.w, wr.h);
    ctx.restore();
  }
  // === KONIEC CZĘŚCI 1/2 — WKLEJ CZĘŚĆ 2/2 BEZPOŚREDNIO PONIŻEJ ===
   // =========================================================================
  // 7. WNĘTRZE KIOSKU ULTRA HD: LAMPY, WŁĄCZNIK PRL, KOLUMNY HI-FI,
  //    5 SKRZYDEŁ GÓRNYCH, 3 DOŁY POD LADĄ ORAZ 12 ŻYWYCH OZDOB WYSTROJU
  // =========================================================================
  function drawFluorescentCeiling(ctx, session, state, lighting, time) {
    const cg = ctx.createLinearGradient(0, 0, 0, LAYOUT.ceilingH);
    cg.addColorStop(0, '#10171f'); cg.addColorStop(0.75, '#1e2a36'); cg.addColorStop(1, '#283544');
    ctx.fillStyle = cg; ctx.fillRect(0, 0, WORLD_W, LAYOUT.ceilingH);
    ctx.fillStyle = '#070b10'; ctx.fillRect(0, LAYOUT.ceilingH - 3, WORLD_W, 3);

    const lampPow = lighting ? lighting.lampPower : 1;
    const lamps = [340, 1030, 1860, 2670, 3380];

    for (let i = 0; i < lamps.length; i++) {
      const lx = lamps[i];
      ctx.fillStyle = '#334155'; roundedRect(ctx, lx - 148, 11, 296, 17, 4); ctx.fill();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#1e293b'; ctx.fillRect(lx - 140, 22, 8, 12); ctx.fillRect(lx + 132, 22, 8, 12);

      if (lampPow > 0.03) {
        const tubeAlpha = clamp(0.28 + lampPow * 0.72, 0, 1);
        ctx.save();
        ctx.fillStyle = `rgba(244, 253, 255, ${tubeAlpha.toFixed(2)})`;
        ctx.shadowColor = '#e0f2fe'; ctx.shadowBlur = 14 * lampPow;
        roundedRect(ctx, lx - 134, 24, 268, 9, 4); ctx.fill();
        ctx.restore();

        const coneBoost = 0.17 + (lighting ? lighting.naturalDarkness * 0.24 : 0.08);
        const lg = ctx.createRadialGradient(lx, 30, 18, lx, 165, 360);
        lg.addColorStop(0, `rgba(235, 250, 255, ${(coneBoost * lampPow).toFixed(3)})`);
        lg.addColorStop(0.55, `rgba(254, 249, 195, ${(coneBoost * 0.42 * lampPow).toFixed(3)})`);
        lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(lx - 144, 30); ctx.lineTo(lx + 144, 30);
        ctx.lineTo(lx + 390, 448); ctx.lineTo(lx - 390, 448); ctx.closePath(); ctx.fill();
      } else {
        const offG = ctx.createLinearGradient(0, 24, 0, 33);
        offG.addColorStop(0, '#94a3b8'); offG.addColorStop(0.45, '#cbd5e1'); offG.addColorStop(1, '#475569');
        ctx.fillStyle = offG; roundedRect(ctx, lx - 134, 24, 268, 9, 4); ctx.fill();
      }
    }

    if (D().hasUpgrade(session, 'eq_led_sign')) {
      const sx = 1042 + SHIFT_X;
      const duskBoost = 1 + (lighting ? lighting.naturalDarkness * 0.7 : 0);
      ctx.save();
      ctx.fillStyle = '#090d16'; roundedRect(ctx, sx, 9, 316, 31, 5); ctx.fill();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2; ctx.stroke();
      ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 12 * duskBoost;
      ctx.fillStyle = '#e0f2fe'; ctx.font = '800 15px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('★  KIOSK MECEPY · 24H  ★', sx + 158, 30);
      ctx.restore();
    }
  }

  function drawLightSwitchPRL(ctx, session, state, lighting, time) {
    const sw = LAYOUT.lightSwitchRect;
    const isHovered = state && state.hoverZone === 'light_switch';
    const isOn = Boolean(lighting && lighting.lightsOn);
    const isAuto = session.lightsOverride === null || session.lightsOverride === undefined;

    ctx.save();
    ctx.fillStyle = '#1e293b'; ctx.fillRect(sw.x + sw.w * 0.5 - 3, LAYOUT.ceilingH, 6, sw.y - LAYOUT.ceilingH + 4);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)'; roundedRect(ctx, sw.x + 3, sw.y + 4, sw.w, sw.h - 14, 6); ctx.fill();

    const boxG = ctx.createLinearGradient(sw.x, sw.y, sw.x + sw.w, sw.y + sw.h - 14);
    boxG.addColorStop(0, '#e7e2d4'); boxG.addColorStop(0.55, '#cfc6b0'); boxG.addColorStop(1, '#9e937c');
    ctx.fillStyle = boxG; roundedRect(ctx, sw.x, sw.y, sw.w, sw.h - 14, 6); ctx.fill();
    ctx.strokeStyle = isHovered ? '#fde047' : '#3f3629'; ctx.lineWidth = isHovered ? 2.2 : 1.5; ctx.stroke();

    const kx = sw.x + 11, ky = sw.y + 12, kw = sw.w - 22, kh = 32;
    ctx.fillStyle = '#334155'; roundedRect(ctx, kx - 1.5, ky - 1.5, kw + 3, kh + 3, 3); ctx.fill();
    const keyG = ctx.createLinearGradient(kx, ky, kx, ky + kh);
    if (isOn) { keyG.addColorStop(0, '#fffbeb'); keyG.addColorStop(1, '#948974'); }
    else { keyG.addColorStop(0, '#948974'); keyG.addColorStop(1, '#fffbeb'); }
    ctx.fillStyle = keyG; roundedRect(ctx, kx, ky, kw, kh, 2.5); ctx.fill();

    const neonGlow = isOn ? 0.95 : (0.45 + 0.30 * Math.sin(time * 4));
    ctx.fillStyle = isOn ? '#4ade80' : `rgba(249, 115, 22, ${neonGlow.toFixed(2)})`;
    ctx.shadowColor = isOn ? '#22c55e' : '#f97316'; ctx.shadowBlur = 7;
    roundedRect(ctx, kx + kw * 0.5 - 5, ky + (isOn ? 5 : kh - 8), 10, 3, 1.2); ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = 'rgba(9, 13, 22, 0.86)'; roundedRect(ctx, sw.x - 4, sw.y + sw.h - 13, sw.w + 8, 13, 3); ctx.fill();
    ctx.fillStyle = isOn ? '#fef08a' : '#cbd5e1'; ctx.font = '800 6.8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(isAuto ? (isOn ? 'LAMPY: AUTO' : 'ŚWIATŁO') : (isOn ? 'LAMPY: WŁ' : 'LAMPY: WYŁ'), sw.x + sw.w * 0.5, sw.y + sw.h - 4);
    ctx.restore();
  }

  function drawHiFiSpeakers(ctx, session, state, time) {
    if (!D().hasUpgrade(session, 'eq_hifi_radio')) return;
    const playing = Boolean(state && state.radioOn);
    const pulse = playing ? Math.abs(Math.sin(time * 6.8)) * 2.2 : 0;
    const positions = [{ x: 1384, y: 66 }, { x: 2280, y: 66 }];

    ctx.save();
    for (let i = 0; i < positions.length; i++) {
      const sp = positions[i];
      ctx.fillStyle = 'rgba(0,0,0,0.48)'; roundedRect(ctx, sp.x + 3, sp.y + 4, 48, 86, 5); ctx.fill();
      const wg = ctx.createLinearGradient(sp.x, sp.y, sp.x + 48, sp.y + 86);
      wg.addColorStop(0, '#783f18'); wg.addColorStop(1, '#3d1d08');
      ctx.fillStyle = wg; roundedRect(ctx, sp.x, sp.y, 48, 86, 5); ctx.fill();
      ctx.strokeStyle = '#1c0f06'; ctx.lineWidth = 1.8; ctx.stroke();

      ctx.fillStyle = '#11161f'; roundedRect(ctx, sp.x + 5, sp.y + 6, 38, 74, 3); ctx.fill();
      // Górny głośnik wysokotonowy
      ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(sp.x + 24, sp.y + 23, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#090d16'; ctx.beginPath(); ctx.arc(sp.x + 24, sp.y + 23, 4.5, 0, Math.PI * 2); ctx.fill();
      // Dolny woofer pulsujący w rytm Radia PRL
      ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(sp.x + 24, sp.y + 56, 15.5 + pulse * 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#090d16'; ctx.beginPath(); ctx.arc(sp.x + 24, sp.y + 56, 7.5 + pulse * 0.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = playing ? '#fde047' : '#94a3b8';
      ctx.fillRect(sp.x + 16, sp.y + 74, 16, 2.5);
    }
    ctx.restore();
  }

  // =========================================================================
  // 7B. 12 ŻYWYCH OZDOB WYSTROJU KIOSKU (+ GENERATOR MINIATUR DO MENU)
  // =========================================================================
  function drawDecorationGraphic(ctx, decId, time, dateObj) {
    ctx.save();
    if (decId === 'dec_calendar_prl') {
      // Zrywany kalendarz ścienny PRL (centrum: 0,0; rozmiar 44×56)
      ctx.fillStyle = 'rgba(0,0,0,0.42)'; roundedRect(ctx, -20, -26, 44, 56, 3); ctx.fill();
      ctx.fillStyle = '#991b1b'; roundedRect(ctx, -22, -28, 44, 56, 3); ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#f8fafc'; roundedRect(ctx, -17, -11, 34, 34, 2); ctx.fill();
      ctx.fillStyle = '#fef08a'; ctx.font = '800 6.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('KALENDARZ', 0, -17);
      const dayNum = (dateObj && dateObj.d) ? String(dateObj.d) : '30';
      const monNum = (dateObj && dateObj.m) ? String(dateObj.m).padStart(2, '0') : '12';
      ctx.fillStyle = '#dc2626'; ctx.font = '900 18px "Space Grotesk", monospace';
      ctx.fillText(dayNum, 0, 10);
      ctx.fillStyle = '#334155'; ctx.font = '800 6.5px monospace';
      ctx.fillText(`MIES. ${monNum}`, 0, 20);
    } else if (decId === 'dec_cactus') {
      // Kaktus kolumnowy w terakotowej doniczce (baza y = +28)
      ctx.fillStyle = '#c2410c';
      ctx.beginPath(); ctx.moveTo(-15, 6); ctx.lineTo(15, 6); ctx.lineTo(11, 28); ctx.lineTo(-11, 28); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#431407'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#ea580c'; roundedRect(ctx, -17, 2, 34, 6, 2); ctx.fill(); ctx.stroke();
      // Łodyga + dwa ramiona
      ctx.fillStyle = '#15803d'; ctx.strokeStyle = '#052e16'; ctx.lineWidth = 1.5;
      roundedRect(ctx, -8, -26, 16, 30, 8); ctx.fill(); ctx.stroke();
      roundedRect(ctx, -19, -15, 11, 8, 4); ctx.fill(); ctx.stroke();
      roundedRect(ctx, -19, -22, 7, 13, 3.5); ctx.fill(); ctx.stroke();
      roundedRect(ctx, 8, -10, 11, 8, 4); ctx.fill(); ctx.stroke();
      roundedRect(ctx, 12, -18, 7, 13, 3.5); ctx.fill(); ctx.stroke();
      // Jasne żeberka + różowy kwiatek na czubku
      ctx.strokeStyle = 'rgba(134,239,172,0.5)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-2, -23); ctx.lineTo(-2, 1); ctx.moveTo(3, -23); ctx.lineTo(3, 1); ctx.stroke();
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath(); ctx.arc(0, -28, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(0, -28, 1.8, 0, Math.PI * 2); ctx.fill();
    } else if (decId === 'dec_prl_pennant') {
      // Proporczyk osiedlowy ze złotymi frędzlami
      ctx.strokeStyle = '#eab308'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-18, -26); ctx.lineTo(18, -26); ctx.stroke();
      ctx.fillStyle = '#991b1b'; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-15, -24); ctx.lineTo(15, -24); ctx.lineTo(0, 26); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fde047'; ctx.font = '900 7.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('MC', 0, -8);
      ctx.beginPath(); ctx.arc(0, 4, 4, 0, Math.PI * 2); ctx.fill();
    } else if (decId === 'dec_coffee_plant') {
      // Krzaczek kawy w ceramicznej białej doniczce
      ctx.fillStyle = '#e2e8f0'; ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-16, 4); ctx.lineTo(16, 4); ctx.lineTo(12, 26); ctx.lineTo(-12, 26); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#78350f'; ctx.fillRect(-13, 4, 26, 4);
      const sway = Math.sin(time * 1.6) * 1.2;
      const leaves = [[-12,-6,-0.7],[12,-6,0.7],[-16,-16,-0.4],[16,-16,0.4],[-7,-24,-0.25],[7,-24,0.25],[0,-28,0]];
      for (let i = 0; i < leaves.length; i++) {
        ctx.save(); ctx.translate(leaves[i][0] + sway * 0.5, leaves[i][1]); ctx.rotate(leaves[i][2]);
        ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#166534';
        ctx.beginPath(); ctx.ellipse(0, 0, 11, 5.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(187,247,208,0.30)';
        ctx.beginPath(); ctx.ellipse(-2, -1.5, 6, 1.8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // Czerwone wiśnie kawowca
      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.arc(-4, -10, 2.4, 0, Math.PI * 2); ctx.arc(5, -14, 2.4, 0, Math.PI * 2); ctx.fill();
    } else if (decId === 'dec_poster_retro') {
      // Plakat Synth '89 (56×74 w skali 1)
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundedRect(ctx, -26, -34, 56, 72, 3); ctx.fill();
      const pg = ctx.createLinearGradient(0, -36, 0, 36);
      pg.addColorStop(0, '#1e1b4b'); pg.addColorStop(0.55, '#86198f'); pg.addColorStop(1, '#090d16');
      ctx.fillStyle = pg; roundedRect(ctx, -28, -36, 56, 72, 3); ctx.fill();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.6; ctx.stroke();
      // Słońce synthwave z paskami
      const sunG = ctx.createLinearGradient(0, -24, 0, 8);
      sunG.addColorStop(0, '#fef08a'); sunG.addColorStop(0.5, '#f97316'); sunG.addColorStop(1, '#ec4899');
      ctx.fillStyle = sunG; ctx.beginPath(); ctx.arc(0, -8, 16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#581c87';
      for (let sy = -4; sy <= 6; sy += 4) ctx.fillRect(-17, sy, 34, 1.6);
      // Neonowa siatka perspektywy
      ctx.strokeStyle = 'rgba(56,189,248,0.72)'; ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let y = 10; y <= 32; y += 6) { ctx.moveTo(-26, y); ctx.lineTo(26, y); }
      for (let x = -20; x <= 20; x += 10) { ctx.moveTo(x * 0.4, 8); ctx.lineTo(x * 1.25, 34); }
      ctx.stroke();
      ctx.fillStyle = '#fef08a'; ctx.font = '900 7.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText("SYNTH '89", 0, -26);
    } else if (decId === 'dec_ivy') {
      // Miniatura / fragment pnącza bluszczu
      ctx.strokeStyle = '#14532d'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-26, -18); ctx.quadraticCurveTo(0, -6, 26, -18); ctx.stroke();
      const pts = [[-20,-12],[-10,-6],[0,-2],[10,-6],[20,-12],[-12,8],[2,12],[14,6]];
      for (let i = 0; i < pts.length; i++) {
        const wob = Math.sin(time * 2.1 + i) * 1.2;
        ctx.fillStyle = i % 2 === 0 ? '#16a34a' : '#15803d';
        ctx.beginPath(); ctx.ellipse(pts[i][0] + wob, pts[i][1], 7, 5, (i % 3 - 1) * 0.4, 0, Math.PI * 2); ctx.fill();
      }
    } else if (decId === 'dec_plush_bear') {
      // Pluszowy Miś Maskotka
      ctx.fillStyle = '#92400e'; ctx.strokeStyle = '#451a03'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(-11, -18, 6.5, 0, Math.PI * 2); ctx.arc(11, -18, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 12, 16, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -7, 13.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.beginPath(); ctx.ellipse(0, 13, 9, 9, 0, 0, Math.PI * 2); ctx.ellipse(0, -3, 6.5, 4.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#090d16';
      ctx.beginPath(); ctx.arc(-4.5, -9, 1.8, 0, Math.PI * 2); ctx.arc(4.5, -9, 1.8, 0, Math.PI * 2); ctx.arc(0, -4.5, 2.2, 0, Math.PI * 2); ctx.fill();
      // Czerwona muszka
      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(-7, 1); ctx.lineTo(-7, 7); ctx.closePath();
      ctx.moveTo(0, 4); ctx.lineTo(7, 1); ctx.lineTo(7, 7); ctx.closePath(); ctx.fill();
    } else if (decId === 'dec_maneki') {
      // Machający Złoty Kotek Szczęścia (Maneki-Neko)
      const pawAng = -0.35 + Math.sin(time * 5.2) * 0.42;
      ctx.fillStyle = '#dc2626'; roundedRect(ctx, -18, 22, 36, 6, 3); ctx.fill();
      // Ciało
      const cg = ctx.createLinearGradient(-15, -20, 15, 22);
      cg.addColorStop(0, '#fef08a'); cg.addColorStop(0.5, '#eab308'); cg.addColorStop(1, '#a16207');
      ctx.fillStyle = cg; ctx.strokeStyle = '#451a03'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(0, 8, 15, 16, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Głowa i uszka
      ctx.beginPath(); ctx.moveTo(-12, -14); ctx.lineTo(-15, -26); ctx.lineTo(-4, -19); ctx.closePath();
      ctx.moveTo(12, -14); ctx.lineTo(15, -26); ctx.lineTo(4, -19); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -10, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Machająca lewa łapka!
      ctx.save(); ctx.translate(-13, 1); ctx.rotate(pawAng);
      ctx.fillStyle = '#fef08a'; roundedRect(ctx, -5, -16, 9, 17, 4.5); ctx.fill(); ctx.stroke();
      ctx.restore();
      // Obroża z dzwoneczkiem + oczka
      ctx.fillStyle = '#dc2626'; ctx.fillRect(-10, 1, 20, 3.5);
      ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(0, 4, 3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(-4.5, -11, 2.5, Math.PI, 0); ctx.stroke();
      ctx.beginPath(); ctx.arc(4.5, -11, 2.5, Math.PI, 0); ctx.stroke();
    } else if (decId === 'dec_fairy_lights') {
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-26, -6); ctx.quadraticCurveTo(0, 10, 26, -6); ctx.stroke();
      const cols = ['#fef08a', '#fb923c', '#38bdf8', '#f472b6', '#4ade80'];
      for (let i = 0; i < 5; i++) {
        const bx = -20 + i * 10;
        const by = -2 + Math.sin((i / 4) * Math.PI) * 9;
        const tw = 0.65 + 0.35 * Math.sin(time * 4 + i * 1.5);
        ctx.fillStyle = cols[i]; ctx.globalAlpha = tw;
        ctx.beginPath(); ctx.arc(bx, by, 4.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (decId === 'dec_lava_lamp') {
      // Lampa Lawa Retro
      ctx.fillStyle = '#94a3b8'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(-12, 26); ctx.lineTo(-8, 12); ctx.lineTo(8, 12); ctx.lineTo(12, 26); ctx.closePath(); ctx.fill(); ctx.stroke();
      const lg = ctx.createLinearGradient(0, -18, 0, 12);
      lg.addColorStop(0, '#581c87'); lg.addColorStop(1, '#be185d');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.moveTo(-7, -18); ctx.lineTo(7, -18); ctx.lineTo(12, 12); ctx.lineTo(-12, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
      // Unoszące się bąble lawy
      const b1y = -4 + Math.sin(time * 1.4) * 9;
      const b2y = 2 + Math.cos(time * 1.1 + 1.2) * 7;
      ctx.fillStyle = '#fb923c';
      ctx.beginPath(); ctx.arc(-2, b1y, 5.2, 0, Math.PI * 2); ctx.arc(3.5, b2y, 4.0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.moveTo(-7, -18); ctx.lineTo(-5, -26); ctx.lineTo(5, -26); ctx.lineTo(7, -18); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (decId === 'dec_fishbowl') {
      // Szklane Mini Akwarium ze złotą rybką
      ctx.fillStyle = 'rgba(56, 189, 248, 0.34)'; ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(0, 2, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Piasek i roślinka
      ctx.fillStyle = '#d97706';
      ctx.beginPath(); ctx.arc(0, 2, 20, 0.45, Math.PI - 0.45); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-8, 18); ctx.quadraticCurveTo(-12, 8, -7, -2); ctx.stroke();
      // Złota rybka pływająca w kółko
      const fx = Math.sin(time * 1.5) * 9;
      const fy = Math.cos(time * 2.1) * 4;
      const dir = Math.cos(time * 1.5) >= 0 ? 1 : -1;
      ctx.save(); ctx.translate(fx, fy); ctx.scale(dir, 1);
      ctx.fillStyle = '#f97316';
      ctx.beginPath(); ctx.ellipse(0, 0, 6.5, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-10, -4); ctx.lineTo(-10, 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#090d16'; ctx.beginPath(); ctx.arc(3.5, -1, 1.1, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // Bąbelki + refleks szkła
      const bubY = 10 - ((time * 16) % 24);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.arc(-6, bubY, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(-6, -4, 14, Math.PI * 1.08, Math.PI * 1.45); ctx.stroke();
    } else if (decId === 'dec_neon_open') {
      // Neon „OTWARTE”
      const flick = Math.sin(time * 22) > -0.96 ? 1 : 0.45;
      ctx.fillStyle = '#090d16'; roundedRect(ctx, -38, -14, 76, 28, 6); ctx.fill();
      ctx.strokeStyle = `rgba(56, 189, 248, ${(0.95 * flick).toFixed(2)})`; ctx.lineWidth = 2;
      ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 10; ctx.stroke();
      ctx.fillStyle = `rgba(244, 114, 182, ${(0.98 * flick).toFixed(2)})`;
      ctx.shadowColor = '#ec4899'; ctx.shadowBlur = 10;
      ctx.font = '900 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('OTWARTE', 0, 4.5);
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  function drawDecorationsInKiosk(ctx, session, time) {
    const dane = D();
    if (!dane || !session || !Array.isArray(session.activeDecorations) || session.activeDecorations.length === 0) return;
    const has = (id) => dane.isDecorationActive(session, id);

    // 1. Zrywany Kalendarz PRL nad włącznikiem światła
    if (has('dec_calendar_prl')) {
      ctx.save(); ctx.translate(1479, 206);
      drawDecorationGraphic(ctx, 'dec_calendar_prl', time, session.date);
      ctx.restore();
    }
    // 2. Plakat Synth '89 na boazerii po prawej od okienka
    if (has('dec_poster_retro')) {
      ctx.save(); ctx.translate(2216, 238); ctx.scale(1.42, 1.42);
      drawDecorationGraphic(ctx, 'dec_poster_retro', time, session.date);
      ctx.restore();
    }
    // 3. Proporczyk Osiedlowy na prawym słupku
    if (has('dec_prl_pennant')) {
      ctx.save(); ctx.translate(2308, 214); ctx.scale(1.15, 1.15);
      drawDecorationGraphic(ctx, 'dec_prl_pennant', time, session.date);
      ctx.restore();
    }
    // 4. Bluszcz pnący wzdłuż górnej ramy okienka
    if (has('dec_ivy')) {
      ctx.save();
      const wr = LAYOUT.windowRect;
      ctx.strokeStyle = '#14532d'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(wr.x - 10, wr.y - 6); ctx.quadraticCurveTo(wr.x + wr.w * 0.5, wr.y + 8, wr.x + wr.w + 10, wr.y - 6); ctx.stroke();
      for (let ix = wr.x + 6; ix < wr.x + wr.w - 6; ix += 26) {
        const drop = 8 + ((ix * 7) % 24);
        const wob = Math.sin(time * 2.0 + ix * 0.04) * 2.0;
        ctx.strokeStyle = '#15803d'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(ix, wr.y - 2); ctx.quadraticCurveTo(ix + wob, wr.y + drop * 0.6, ix + wob * 1.4, wr.y + drop); ctx.stroke();
        ctx.fillStyle = (ix % 52 === 0) ? '#22c55e' : '#16a34a';
        ctx.beginPath(); ctx.ellipse(ix + wob * 1.2, wr.y + drop, 7.5, 4.8, 0.3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(ix - 5 + wob * 0.6, wr.y + drop * 0.45, 6, 4, -0.4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    // 5. Girlanda lampek LED nad okienkiem i w lewym skrzydle
    if (has('dec_fairy_lights')) {
      const spans = [
        { x1: 1474, x2: 2248, y: 162, sag: 14, count: 16 },
        { x1: 754,  x2: 1364, y: 74,  sag: 11, count: 12 }
      ];
      const cols = ['#fef08a', '#fb923c', '#38bdf8', '#f472b6', '#4ade80'];
      ctx.save();
      for (let s = 0; s < spans.length; s++) {
        const sp = spans[s];
        ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(sp.x1, sp.y); ctx.quadraticCurveTo((sp.x1 + sp.x2) * 0.5, sp.y + sp.sag * 2, sp.x2, sp.y); ctx.stroke();
        for (let i = 0; i < sp.count; i++) {
          const t = (i + 0.5) / sp.count;
          const bx = sp.x1 + (sp.x2 - sp.x1) * t;
          const by = sp.y + Math.sin(t * Math.PI) * sp.sag + 3;
          const tw = 0.62 + 0.38 * Math.sin(time * 3.8 + i * 1.4 + s);
          ctx.fillStyle = cols[i % cols.length];
          ctx.globalAlpha = tw;
          ctx.shadowColor = cols[i % cols.length]; ctx.shadowBlur = 7;
          ctx.beginPath(); ctx.arc(bx, by, 3.6, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      ctx.restore();
    }
    // 6. Neon „OTWARTE” w szybie okienka
    if (has('dec_neon_open')) {
      ctx.save(); ctx.translate(1646, 298); ctx.scale(1.12, 1.12);
      drawDecorationGraphic(ctx, 'dec_neon_open', time, session.date);
      ctx.restore();
    }
    // 7. Pluszowy Miś na Radiu PRL (lewa strona)
    if (has('dec_plush_bear')) {
      ctx.save(); ctx.translate(1474, 344); ctx.scale(0.92, 0.92);
      drawDecorationGraphic(ctx, 'dec_plush_bear', time, session.date);
      ctx.restore();
    }
    // 8. Kaktus Kolumnowy na Radiu PRL (prawa strona)
    if (has('dec_cactus')) {
      ctx.save(); ctx.translate(1536, 342); ctx.scale(0.95, 0.95);
      drawDecorationGraphic(ctx, 'dec_cactus', time, session.date);
      ctx.restore();
    }
    // 9. Mini Akwarium na blacie po lewej od zeszytu
    if (has('dec_fishbowl')) {
      ctx.save(); ctx.translate(1258, 424); ctx.scale(1.06, 1.06);
      drawDecorationGraphic(ctx, 'dec_fishbowl', time, session.date);
      ctx.restore();
    }
    // 10. Machający Kotek Szczęścia w prawym rogu parapetu okienka
    if (has('dec_maneki')) {
      ctx.save(); ctx.translate(2092, 422); ctx.scale(0.92, 0.92);
      drawDecorationGraphic(ctx, 'dec_maneki', time, session.date);
      ctx.restore();
    }
    // 11. Lampa Lawa Retro po prawej na blacie przy słupku
    if (has('dec_lava_lamp')) {
      ctx.save(); ctx.translate(2264, 418); ctx.scale(1.12, 1.12);
      drawDecorationGraphic(ctx, 'dec_lava_lamp', time, session.date);
      ctx.restore();
    }
    // 12. Krzaczek Kawy na małej półce nad ekspresem
    if (has('dec_coffee_plant')) {
      ctx.save();
      ctx.fillStyle = '#5c3a1e'; roundedRect(ctx, 2876, 214, 84, 8, 2); ctx.fill();
      ctx.strokeStyle = '#291509'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.translate(2918, 188); ctx.scale(1.05, 1.05);
      drawDecorationGraphic(ctx, 'dec_coffee_plant', time, session.date);
      ctx.restore();
    }
  }

  const decorThumbCache = new Map();
  function getDecorationThumbnail(decId, w = 52, h = 52) {
    const key = `${decId}_${w}`;
    if (decorThumbCache.has(key)) return decorThumbCache.get(key);
    const c = makeOffscreen(w, h, (g) => {
      g.save();
      g.translate(w * 0.5, h * 0.52);
      const sc = Math.min(w, h) / 76;
      g.scale(sc, sc);
      drawDecorationGraphic(g, decId, 0.7, { d: 30, m: 12, y: 2026 });
      g.restore();
    }, 2);
    const url = c.toDataURL('image/png');
    decorThumbCache.set(key, url);
    return url;
  }

  function drawParcelCardboard(ctx, parcel, x, y, w, h, opts = {}) {
    const blurred = Boolean(opts.blurred);
    const displayCode = opts.displayCode || parcel.decoyCode || parcel.code || '0000';
    const isHighlighted = Boolean(opts.highlighted);

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.48)'; roundedRect(ctx, x + 3, y + 5, w, h, 4); ctx.fill();
    ctx.fillStyle = getCardboardPattern(ctx); roundedRect(ctx, x, y, w, h, 4); ctx.fill();
    ctx.strokeStyle = isHighlighted ? '#38bdf8' : '#4a2e16'; ctx.lineWidth = isHighlighted ? 2.6 : 1.5; ctx.stroke();
    ctx.fillStyle = 'rgba(234, 179, 8, 0.56)'; ctx.fillRect(x + w * 0.5 - 8, y + 1, 16, h - 2);

    const lx = x + 10, ly = y + 10, lw = w - 20, lh = h - 20;
    ctx.fillStyle = blurred ? '#cbd5e1' : '#f8fafc';
    roundedRect(ctx, lx, ly, lw, lh, 3); ctx.fill();
    ctx.strokeStyle = isHighlighted ? '#38bdf8' : '#94a3b8'; ctx.lineWidth = 1.2; ctx.stroke();

    if (blurred) {
      ctx.fillStyle = 'rgba(51, 65, 85, 0.36)'; roundedRect(ctx, lx + 12, ly + lh * 0.34, lw - 24, lh * 0.34, 3); ctx.fill();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)'; ctx.font = '800 12px monospace'; ctx.textAlign = 'center';
      ctx.fillText('████', x + w * 0.5, ly + lh * 0.59);
    } else {
      ctx.fillStyle = '#0f172a'; ctx.fillRect(lx + 2, ly + 2, lw - 4, 11);
      ctx.fillStyle = isHighlighted ? '#7dd3fc' : '#fde047'; ctx.font = '800 6.8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('PACZKA W KIOSKU', x + w * 0.5, ly + 10);
      ctx.fillStyle = isHighlighted ? '#0284c7' : '#0f172a'; ctx.font = `800 ${h < 76 ? 18 : 24}px "Space Grotesk", monospace`;
      ctx.fillText(displayCode, x + w * 0.5, ly + lh * 0.62);
    }
    ctx.restore();
  }

  function drawParcelsWall(ctx, session, state, time) {
    const dane = D();
    const pr = LAYOUT.parcelsWallRect;
    const active = state && state.activeClient;
    const isParcelActive = Boolean(active && active.visitType === 'parcel' && active.orderRevealed && active.state !== 'leaving');
    const isParcelVerified = Boolean(isParcelActive && active.parcelVerified);
    const hasProRack = dane.hasUpgrade(session, 'eq_parcels_pro');
    const slotCap = dane.getParcelSlotCap(session);

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)'; roundedRect(ctx, pr.x + 6, pr.y + 6, pr.w, pr.h, 7); ctx.fill();
    ctx.fillStyle = getParcelBackPattern(ctx); roundedRect(ctx, pr.x, pr.y, pr.w, pr.h, 7); ctx.fill();
    ctx.strokeStyle = isParcelVerified ? '#38bdf8' : (isParcelActive ? '#fde047' : '#475569'); ctx.lineWidth = 2.4; ctx.stroke();

    ctx.fillStyle = isParcelVerified ? '#0369a1' : (isParcelActive ? '#ca8a04' : '#1e293b');
    roundedRect(ctx, pr.x + 6, pr.y + 6, pr.w - 12, 30, 4); ctx.fill();
    ctx.fillStyle = isParcelActive && !isParcelVerified ? '#090d16' : '#fef9c3';
    ctx.font = '800 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(
      isParcelVerified ? `ODBIÓR PACZKI · SZUKAJ KODU ${active.parcelCode}!` : `MAGAZYN PACZEK W KIOSKU (${slotCap} SLOTÓW)`,
      pr.x + pr.w * 0.5, pr.y + 25
    );

    const rowLetters = ['A', 'B', 'C'];
    for (let r = 0; r < 3; r++) {
      const sy = 118 + r * 110 + 93;
      ctx.fillStyle = getBrushedMetalPattern(ctx); ctx.fillRect(pr.x + 10, sy - 1, pr.w - 20, 7);
      for (let c = 0; c < 4; c++) {
        const idx = r * 4 + c;
        const sr = getParcelSlotRect(idx);
        const lockedSlot = idx >= slotCap;
        if (lockedSlot) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.42)'; roundedRect(ctx, sr.x + 2, sr.y + 2, sr.w - 4, sr.h - 4, 4); ctx.fill();
          ctx.fillStyle = 'rgba(234, 179, 8, 0.62)'; ctx.font = '800 8.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('REGAŁ PRO', sr.x + sr.w * 0.5, sr.y + sr.h * 0.52);
        }
        ctx.fillStyle = '#eab308'; ctx.fillRect(sr.x + sr.w * 0.5 - 12, sy - 1, 24, 7);
        ctx.fillStyle = '#090d16'; ctx.font = '800 6.5px monospace'; ctx.textAlign = 'center';
        ctx.fillText(`${rowLetters[r]}${c + 1}`, sr.x + sr.w * 0.5, sy + 4.8);
      }
    }

    const parcels = (session.parcels || []).filter((p) => !p.pickedUp);
    for (let i = 0; i < parcels.length && i < 12; i++) {
      const pc = parcels[i];
      if (state && state.dragging && state.dragging.kind === 'parcel' && state.dragging.parcelId === pc.id) continue;
      const sr = getParcelSlotRect(i);
      const showLabels = isParcelVerified && Boolean(pc.decoyCode);
      const highlightMatch = showLabels && hasProRack && active && pc.id === active.parcelId;
      drawParcelCardboard(ctx, pc, sr.x + 2, sr.y + 4, sr.w - 4, sr.h - 6, {
        blurred: !showLabels, displayCode: pc.decoyCode || pc.code, highlighted: highlightMatch && Math.sin(time * 6) > -0.3
      });
    }

    ctx.fillStyle = '#141920'; roundedRect(ctx, 42, 538, 594, 108, 6); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)'; ctx.font = '800 10.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PUNKT ODBIORU PACZEK MECEPY EXPRESS', 339, 584);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.65)'; ctx.font = '600 9px Inter, sans-serif';
    ctx.fillText(`Na regale: ${parcels.length} paczek · Prowizja: ${hasProRack ? '6,50 zł' : '3,50 zł'}`, 339, 608);
    ctx.restore();
  }

  function drawLeftWing(ctx, session, state) {
    const dane = D();
    const ox = SHIFT_X;
    ctx.save();
    ctx.fillStyle = '#2d1a0b'; roundedRect(ctx, 84 + ox, 72, 628, 372, 6); ctx.fill();
    ctx.fillStyle = getPegboardPattern(ctx); roundedRect(ctx, 94 + ox, 82, 608, 352, 4); ctx.fill();
    ctx.fillStyle = '#14532d'; roundedRect(ctx, 212 + ox, 76, 372, 28, 4); ctx.fill();
    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#fef9c3'; ctx.font = '800 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PRASA · ZDRAPKI 18+ · ART. CODZIENNE', 398 + ox, 94.5);

    [220, 330, 432].forEach((sy) => {
      ctx.fillStyle = 'rgba(0,0,0,0.40)'; ctx.fillRect(102 + ox, sy + 6, 592, 8);
      ctx.fillStyle = getBrushedMetalPattern(ctx); ctx.fillRect(102 + ox, sy - 2, 592, 9);
    });

    if (!dane.hasUpgrade(session, 'lic_press_scratch')) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.48)'; roundedRect(ctx, 134 + ox, 246, 444, 82, 5); ctx.fill();
      ctx.fillStyle = '#cbd5e1'; ctx.font = '700 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('LICENCJA „ZDRAPKI 18+ I PRASA” — ODBLOKUJ W ULEPSZENIACH', 356 + ox, 290);
    }

    ctx.fillStyle = '#1b1410'; roundedRect(ctx, 720, 538, 648, 108, 6); ctx.fill();
    ctx.strokeStyle = '#5c3a1e'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(230, 184, 92, 0.78)'; ctx.font = '700 9px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('LEWY DÓŁ POD LADĄ: KĄCIK GSM & SKARBY RETRO', 1044, 582);

    const ubL = LAYOUT.underToggleLeftBtn;
    const hL = state && state.hoverZone === 'under_toggle_left';
    ctx.fillStyle = hL ? '#245c46' : '#183d2e'; roundedRect(ctx, ubL.x, ubL.y, ubL.w, ubL.h, 5); ctx.fill();
    ctx.strokeStyle = hL ? '#fef08a' : '#e6b85c'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#fef3c7'; ctx.font = '800 9.5px "Space Grotesk", sans-serif';
    ctx.fillText('↓  ZAJRZYJ POD LADĘ: LEWO  [S]', ubL.x + ubL.w * 0.5, ubL.y + 22);
    ctx.restore();
  }

  function drawCenterEquipment(ctx, session, state, lighting, time) {
    const ox = SHIFT_X;
    ctx.save();
    ctx.fillStyle = '#1f1611'; roundedRect(ctx, 804 + ox, 54, 782, 110, 4); ctx.fill();
    ctx.strokeStyle = '#52341c'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = getBrushedMetalPattern(ctx); ctx.fillRect(808 + ox, 108, 774, 4); ctx.fillRect(808 + ox, 159, 514, 4);

    const cl = LAYOUT.clockRect;
    ctx.fillStyle = '#090d16'; roundedRect(ctx, cl.x, cl.y, cl.w, cl.h, 5); ctx.fill();
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 2; ctx.stroke();
    const dayProgress = clamp((session.dayTimeSec || 0) / Math.max(1, session.dayDurationSec || 420), 0, 1);
    const totalMins = Math.floor(7 * 60 + dayProgress * (13.5 * 60));
    const colon = Math.floor(time * 2) % 2 === 0 ? ':' : ' ';
    ctx.fillStyle = '#ef4444'; ctx.font = '800 17px "Space Grotesk", monospace'; ctx.textAlign = 'left';
    ctx.fillText(`${String(Math.floor(totalMins / 60)).padStart(2, '0')}${colon}${String(totalMins % 60).padStart(2, '0')}`, cl.x + 11, cl.y + 23);
    ctx.fillStyle = '#fde047'; ctx.font = '700 10.5px "Space Grotesk", monospace'; ctx.textAlign = 'right';
    ctx.fillText(D().formatDatePl(session.date), cl.x + cl.w - 10, cl.y + 22);
    ctx.fillStyle = '#94a3b8'; ctx.font = '700 7.5px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`18+ = URODZONY DO ${String(session.date.d).padStart(2, '0')}.${String(session.date.m).padStart(2, '0')}.${session.date.y - 18}`, cl.x + cl.w * 0.5, cl.y + 40);

    drawLightSwitchPRL(ctx, session, state, lighting, time);
    drawHiFiSpeakers(ctx, session, state, time);

    const rr = LAYOUT.radioRect;
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.moveTo(rr.x + 16, rr.y); ctx.lineTo(rr.x + 6, rr.y - 35); ctx.stroke();
    const rg = ctx.createLinearGradient(rr.x, rr.y, rr.x, rr.y + rr.h);
    rg.addColorStop(0, '#854d1b'); rg.addColorStop(1, '#3d1d06');
    ctx.fillStyle = rg; roundedRect(ctx, rr.x, rr.y, rr.w, rr.h, 6); ctx.fill();
    ctx.strokeStyle = '#291509'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#181512'; roundedRect(ctx, rr.x + 8, rr.y + 8, 62, 52, 3); ctx.fill();
    const radioOn = state && state.radioOn;
    ctx.fillStyle = radioOn ? '#fef3c7' : '#334155'; roundedRect(ctx, rr.x + 76, rr.y + 10, 44, 18, 2); ctx.fill();
    if (radioOn) {
      const needleX = rr.x + 82 + ((state.radioStation || 0) * 6.5) % 34;
      ctx.fillStyle = '#dc2626'; ctx.fillRect(needleX, rr.y + 11, 2, 16);
    }
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath(); ctx.arc(rr.x + 88, rr.y + 45, 7, 0, Math.PI * 2); ctx.arc(rr.x + 110, rr.y + 45, 7, 0, Math.PI * 2); ctx.fill();

    const cr = LAYOUT.clothRect;
    ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.arc(cr.x + cr.w * 0.5, cr.y + 4, 4, 0, Math.PI * 2); ctx.fill();
    const sway = Math.sin(time * 1.8) * 1.6;
    const dirtAlert = (session.windowDirt || 0) > 0.35;
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.moveTo(cr.x + cr.w * 0.5, cr.y + 5);
    ctx.quadraticCurveTo(cr.x + cr.w * 0.12, cr.y + 38, cr.x + 8 + sway, cr.y + cr.h - 6);
    ctx.quadraticCurveTo(cr.x + cr.w * 0.5 + sway, cr.y + cr.h + 4, cr.x + cr.w - 8 + sway, cr.y + cr.h - 10);
    ctx.quadraticCurveTo(cr.x + cr.w * 0.88, cr.y + 38, cr.x + cr.w * 0.5, cr.y + 5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = dirtAlert ? '#fde047' : '#0c4a6e'; ctx.lineWidth = dirtAlert ? 2.2 : 1.5; ctx.stroke();
    ctx.fillStyle = '#e0f2fe'; ctx.font = '700 8px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(dirtAlert ? 'PRZETRZYJ!' : 'SZMATKA', cr.x + cr.w * 0.5, cr.y + cr.h + 12);
    ctx.restore();
  }

  function drawRightWing(ctx, session, state, time) {
    const dane = D();
    const fr = LAYOUT.fridgeRect;
    ctx.save();
    ctx.fillStyle = getBrushedMetalPattern(ctx); roundedRect(ctx, fr.x, fr.y, fr.w, fr.h, 8); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#0284c7'; roundedRect(ctx, fr.x + 12, fr.y + 10, fr.w - 24, 34, 4); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '800 13px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ZIMNE NAPOJE · MAŁPKI 18+', fr.x + fr.w * 0.5, fr.y + 32);

    const inX = fr.x + 14, inY = fr.y + 52, inW = fr.w - 28, inH = fr.h - 68;
    ctx.fillStyle = '#0b2238'; roundedRect(ctx, inX, inY, inW, inH, 4); ctx.fill();
    [224, 364, 508].forEach((sy) => { ctx.fillStyle = '#94a3b8'; ctx.fillRect(inX + 4, sy, inW - 8, 5); });

    const cr = LAYOUT.coffeeRect;
    if (dane.hasUpgrade(session, 'eq_coffee')) {
      ctx.fillStyle = '#334155'; roundedRect(ctx, cr.x, cr.y, cr.w, cr.h, 8); ctx.fill();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.fillStyle = '#0f172a'; ctx.fillRect(cr.x + 12, cr.y + 12, cr.w - 24, 34);
      ctx.fillStyle = '#f59e0b'; ctx.font = '800 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('MECEPY CAFFÈ', cr.x + cr.w * 0.5, cr.y + 33);
      ctx.fillStyle = '#090d16'; roundedRect(ctx, cr.x + 14, cr.y + 104, cr.w - 28, 168, 5); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)'; roundedRect(ctx, cr.x, cr.y + 40, cr.w, cr.h - 40, 6); ctx.fill();
      ctx.strokeStyle = 'rgba(230, 184, 92, 0.32)'; ctx.setLineDash([6, 5]); ctx.lineWidth = 1.6; ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#cbd5e1'; ctx.font = '700 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('MIEJSCE NA EKSPRES', cr.x + cr.w * 0.5, cr.y + 156);
    }

    ctx.fillStyle = '#1b1410'; roundedRect(ctx, 2340, 548, 686, 98, 6); ctx.fill();
    ctx.strokeStyle = '#5c3a1e'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(230, 184, 92, 0.78)'; ctx.font = '700 9px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PRAWY DÓŁ POD LADĄ: KRAM OSIEDLOWY & SPIŻARNIA', 2683, 582);

    const ubR = LAYOUT.underToggleRightBtn;
    const hR = state && state.hoverZone === 'under_toggle_right';
    ctx.fillStyle = hR ? '#245c46' : '#183d2e'; roundedRect(ctx, ubR.x, ubR.y, ubR.w, ubR.h, 5); ctx.fill();
    ctx.strokeStyle = hR ? '#fef08a' : '#e6b85c'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#fef3c7'; ctx.font = '800 9.5px "Space Grotesk", sans-serif';
    ctx.fillText('↓  ZAJRZYJ POD LADĘ: PRAWO  [S]', ubR.x + ubR.w * 0.5, ubR.y + 22);
    ctx.restore();
  }

  function drawRightExtWing(ctx) {
    const dane = D();
    const allProds = window.KioskProdukty ? window.KioskProdukty.getAllProducts() : dane.PRODUCTS;
    const dyn = dane.getDynamicRightShelfSlots(allProds);
    const pr = dyn.panelRect;

    ctx.save();
    ctx.fillStyle = '#24160d'; roundedRect(ctx, pr.x, pr.y, pr.w, pr.h, 6); ctx.fill();
    ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = '#183d2e'; roundedRect(ctx, pr.x + 36, pr.y - 4, pr.w - 72, 26, 4); ctx.fill();
    ctx.strokeStyle = '#e6b85c'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#fef3c7'; ctx.font = '800 10.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('NOWY REGAŁ · PRZEKĄSKI · YERBA · PĄCZKI & HOT-DOGI', pr.x + pr.w * 0.5, pr.y + 13);

    for (let r = 0; r < dyn.totalRows; r++) {
      const sy = dyn.originY + r * (dyn.slotH + dyn.gapY) + dyn.slotH;
      if (sy > pr.y + pr.h - 4) break;
      ctx.fillStyle = 'rgba(0,0,0,0.44)'; ctx.fillRect(pr.x + 10, sy + 4, pr.w - 20, 7);
      ctx.fillStyle = getBrushedMetalPattern(ctx); ctx.fillRect(pr.x + 10, sy - 2, pr.w - 20, 8);
    }

    ctx.fillStyle = '#1b1410'; roundedRect(ctx, 3104, 538, 536, 108, 5); ctx.fill();
    ctx.strokeStyle = '#5c3a1e'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(230, 184, 92, 0.58)'; ctx.font = '700 9px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ZAPLECZE ROZBUDOWY KIOSKU', 3372, 604);
    ctx.restore();
  }

  function drawCounterAndUnderBay(ctx, session, state) {
    const cy = LAYOUT.counterY;
    ctx.save();
    ctx.fillStyle = '#14100d'; ctx.fillRect(0, cy + 78, WORLD_W, WORLD_H - (cy + 78));
    ctx.fillStyle = getCounterLaminatePattern(ctx); ctx.fillRect(0, cy, WORLD_W, 82);
    ctx.fillStyle = getBrushedMetalPattern(ctx); ctx.fillRect(0, cy + 76, WORLD_W, 11);

    const tr = LAYOUT.trayRect;
    ctx.fillStyle = '#475569'; roundedRect(ctx, tr.x, tr.y, tr.w, tr.h, 10); ctx.fill();
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = getBrushedMetalPattern(ctx); roundedRect(ctx, tr.x + 8, tr.y + 7, tr.w - 16, tr.h - 14, 7); ctx.fill();

    if (state && state.dragging) {
      const drag = state.dragging;
      if (drag.kind === 'parcel' || drag.kind === 'product') {
        ctx.strokeStyle = drag.kind === 'parcel' ? '#fde047' : (drag.scanned ? '#4ade80' : 'rgba(251, 146, 60, 0.65)');
        ctx.lineWidth = drag.scanned ? 3.2 : 2.0;
        roundedRect(ctx, tr.x - 2, tr.y - 2, tr.w + 4, tr.h + 4, 11); ctx.stroke();
      }
    }

    const nb = LAYOUT.notebookRect;
    ctx.fillStyle = '#1d4ed8'; roundedRect(ctx, nb.x, nb.y, nb.w, nb.h, 4); ctx.fill();
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(nb.x + 5, nb.y + 4, nb.w - 10, nb.h - 8);
    ctx.fillStyle = '#1e3a8a'; ctx.font = '800 8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('HURTOWNIA', nb.x + nb.w * 0.5, nb.y + 19);
    ctx.fillStyle = '#475569'; ctx.font = '700 6.8px Inter, sans-serif'; ctx.fillText('ZAMÓW', nb.x + nb.w * 0.5, nb.y + 31);

    const dr = LAYOUT.deliveriesRect;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.62)'; roundedRect(ctx, dr.x, dr.y, dr.w, dr.h, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(217, 155, 82, 0.30)'; ctx.lineWidth = 1.4; ctx.stroke();

    const dels = session.deliveries || [];
    if (dels.length === 0) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.56)'; ctx.font = '700 9.5px Inter, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('POD LADĄ: TORBY · ZAPAŁKI · DOSTAWY', dr.x + dr.w * 0.5, dr.y + 34);
    } else {
      for (let i = 0; i < Math.min(3, dels.length); i++) {
        const box = dels[i];
        const prod = D().PRODUCT_MAP.get(box.prodId) || (window.KioskProdukty && window.KioskProdukty.getProductById(box.prodId));
        const br = getDeliveryBoxRect(i);
        ctx.fillStyle = getCardboardPattern(ctx); roundedRect(ctx, br.x, br.y, br.w, br.h, 4); ctx.fill();
        ctx.strokeStyle = '#5c3a1e'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.fillStyle = prod ? prod.col1 : '#f59e0b'; ctx.fillRect(br.x + 2, br.y + 2, br.w - 4, 8);
        ctx.fillStyle = '#090d16'; ctx.font = '800 8px Inter, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(prod ? prod.shortName.slice(0, 10) : 'TOWAR', br.x + br.w * 0.5, br.y + 22);
        ctx.fillStyle = '#fef3c7'; ctx.font = '800 9.5px "Space Grotesk", sans-serif';
        ctx.fillText(`${box.count} szt.`, br.x + br.w * 0.5, br.y + 35);
      }
      if (dels.length > 3) {
        ctx.fillStyle = '#fde047'; ctx.font = '800 8px Inter, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(`+ jeszcze ${dels.length - 3} karton(y) pod ladą`, dr.x + dr.w * 0.5, dr.y + 66);
      }
    }

    const ub = LAYOUT.underToggleBtn;
    const uHover = state && state.hoverZone === 'under_toggle';
    ctx.fillStyle = uHover ? '#245c46' : '#183d2e'; roundedRect(ctx, ub.x, ub.y, ub.w, ub.h, 5); ctx.fill();
    ctx.strokeStyle = uHover ? '#fef08a' : '#e6b85c'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#fef3c7'; ctx.font = '800 9.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('↓  ZAJRZYJ POD LADĘ  [S]', ub.x + ub.w * 0.5, ub.y + 20);
    ctx.restore();
  }

  function drawSingleUnderBay(ctx, session, state, dynSpec, titleText, subText, backBtnRect, backHoverKey, isCenterBay) {
    const dane = D();
    const br = dynSpec.bayRect;
    ctx.save();
    ctx.fillStyle = '#1f140c'; roundedRect(ctx, br.x, br.y, br.w, br.h, 10); ctx.fill();
    ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#fef08a'; roundedRect(ctx, br.x + br.w * 0.22, br.y + 8, br.w * 0.56, 6, 3); ctx.fill();

    ctx.fillStyle = '#183d2e'; roundedRect(ctx, br.x + 70, br.y + 22, br.w - 140, 26, 4); ctx.fill();
    ctx.strokeStyle = '#e6b85c'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#fef3c7'; ctx.font = '800 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(titleText, br.x + br.w * 0.5, br.y + 39);

    for (let r = 0; r < dynSpec.totalRows; r++) {
      const sy = dynSpec.originY + r * (dynSpec.slotH + dynSpec.gapY) + dynSpec.slotH + 4;
      ctx.fillStyle = '#8b5e34'; ctx.fillRect(br.x + 24, sy - 2, br.w - 48, 11);
    }

    if (subText && !isCenterBay) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.56)'; ctx.font = '600 10.5px Inter, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(subText, br.x + br.w * 0.5, br.y + br.h - 18);
    }

    if (isCenterBay) {
      const db = UNDER_LAYOUT.deliveriesBay;
      const cap = typeof dane.getDeliveryCap === 'function' ? dane.getDeliveryCap(session) : 6;
      ctx.fillStyle = 'rgba(9, 13, 18, 0.56)'; roundedRect(ctx, db.x, db.y, db.w, db.h, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(230, 184, 92, 0.30)'; ctx.lineWidth = 1.6; ctx.stroke();

      ctx.fillStyle = '#e6b85c'; ctx.font = '800 10px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(`KARTONY DOSTAW (${(session.deliveries || []).length}/${cap} · KLIK = ROZPAKUJ · SHIFT+KLIK = CAŁY KARTON)`, db.x + 16, db.y + 24);

      const dels = session.deliveries || [];
      if (dels.length === 0) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.52)'; ctx.font = '600 12.5px Inter, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('Brak nierozpakowanych kartonów. Zamów towar w Hurtowni!', db.x + db.w * 0.5, db.y + 148);
      } else {
        for (let i = 0; i < dels.length && i < cap; i++) {
          const box = dels[i];
          const prod = dane.PRODUCT_MAP.get(box.prodId) || (window.KioskProdukty && window.KioskProdukty.getProductById(box.prodId));
          const r = getUnderDeliveryBoxRect(i, cap);
          ctx.fillStyle = getCardboardPattern(ctx); roundedRect(ctx, r.x, r.y, r.w, r.h, 6); ctx.fill();
          ctx.strokeStyle = '#5c3a1e'; ctx.lineWidth = 1.8; ctx.stroke();
          ctx.fillStyle = prod ? prod.col1 : '#f59e0b'; ctx.fillRect(r.x + 3, r.y + 3, 10, r.h - 6);
          ctx.fillStyle = '#f8fafc'; roundedRect(ctx, r.x + 18, r.y + 10, r.w - 24, r.h - 20, 4); ctx.fill();
          ctx.fillStyle = '#0f172a'; ctx.font = `800 ${cap > 6 ? 9.5 : 12}px "Space Grotesk", sans-serif`; ctx.textAlign = 'left';
          ctx.fillText(prod ? prod.shortName.slice(0, cap > 6 ? 12 : 19) : box.prodId, r.x + 24, r.y + 38);
          ctx.fillStyle = '#475569'; ctx.font = `700 ${cap > 6 ? 9 : 10}px Inter, sans-serif`;
          ctx.fillText(`${box.count} szt.`, r.x + 24, r.y + 58);
        }
      }
    }

    const bHover = state && state.hoverZone === backHoverKey;
    ctx.fillStyle = bHover ? '#eab308' : '#183d2e'; roundedRect(ctx, backBtnRect.x, backBtnRect.y, backBtnRect.w, backBtnRect.h, 6); ctx.fill();
    ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = bHover ? '#090d16' : '#fef3c7'; ctx.font = '800 11.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('↑  WRÓĆ NA GÓRĘ  [W / S]', backBtnRect.x + backBtnRect.w * 0.5, backBtnRect.y + 25);
    ctx.restore();
  }

  function drawUnderCounterArchitecture(ctx, session, state) {
    const dane = D();
    const allProds = window.KioskProdukty ? window.KioskProdukty.getAllProducts() : dane.PRODUCTS;
    ctx.save();
    ctx.fillStyle = getLinoleumPattern(ctx); ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = 'rgba(6, 9, 12, 0.52)'; ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    drawSingleUnderBay(ctx, session, state, dane.getDynamicUnderShelfSlots('under_left', allProds),
      'LEWY DÓŁ POD LADĄ — KĄCIK GSM & SKARBY RETRO',
      'Przesuń palcem lub użyj A / D, by przejść do Środkowego lub Prawego Dołu',
      UNDER_LAYOUT.backUpLeft, 'under_back_left', false);
    drawSingleUnderBay(ctx, session, state, dane.getDynamicUnderShelfSlots('under_center', allProds),
      'ŚRODKOWY DÓŁ POD LADĄ — TORBY · ZAPAŁKI · ZGRZEWKI · DOSTAWY', '',
      UNDER_LAYOUT.backUpCenter, 'under_back_center', true);
    drawSingleUnderBay(ctx, session, state, dane.getDynamicUnderShelfSlots('under_right', allProds),
      'PRAWY DÓŁ POD LADĄ — KRAM OSIEDLOWY & SPIŻARNIA NOCNA',
      'Przesuń palcem lub użyj A / D, by przejść do Środkowego lub Lewego Dołu',
      UNDER_LAYOUT.backUpRight, 'under_back_right', false);
    ctx.restore();
  }

  function drawKioskArchitecture(ctx, session, state, lighting, time) {
    ctx.fillStyle = getWoodPattern(ctx); ctx.fillRect(0, LAYOUT.ceilingH, WORLD_W, LAYOUT.counterY - LAYOUT.ceilingH);
    const pillars = [668, 738 + SHIFT_X, 1638 + SHIFT_X, 2392 + SHIFT_X];
    for (let i = 0; i < pillars.length; i++) {
      ctx.fillStyle = getGreenSteelPattern(ctx); ctx.fillRect(pillars[i], LAYOUT.ceilingH, 20, LAYOUT.counterY - LAYOUT.ceilingH);
      ctx.strokeStyle = '#07140e'; ctx.lineWidth = 1.6; ctx.strokeRect(pillars[i], LAYOUT.ceilingH, 20, LAYOUT.counterY - LAYOUT.ceilingH);
    }

    drawFluorescentCeiling(ctx, session, state, lighting, time);
    drawStreetAndSky(ctx, session, state, time, (state && state.cameraX) || (1200 + SHIFT_X));
    drawWindowGlassAndFrame(ctx, session, state, time);
    drawParcelsWall(ctx, session, state, time);
    drawLeftWing(ctx, session, state);
    drawCenterEquipment(ctx, session, state, lighting, time);
    drawRightWing(ctx, session, state, time);
    drawRightExtWing(ctx);
    drawCounterAndUnderBay(ctx, session, state);
    drawDecorationsInKiosk(ctx, session, time);
  }

  // =========================================================================
  // 8. MOSTEK PRODUKTÓW, PÓŁKI I STANOWISKO KASOWE
  // =========================================================================
  function P() { return window.KioskProdukty || null; }
  function getAllProductsList() {
    const prodMod = P();
    return (prodMod && typeof prodMod.getAllProducts === 'function') ? prodMod.getAllProducts() : D().PRODUCTS;
  }
  function resolveProductSlotRect(prod, allProdsOverride = null) {
    const prodMod = P();
    if (prodMod && typeof prodMod.getCustomSlotRect === 'function') {
      const custom = prodMod.getCustomSlotRect(prod);
      if (custom) return custom;
    }
    return getProductSlotRect(prod, allProdsOverride);
  }
  function drawProduct(ctx, prod, x, y, w, h, opts = {}) {
    const prodMod = P();
    if (prodMod && typeof prodMod.drawProductSprite === 'function') { prodMod.drawProductSprite(ctx, prod, x, y, w, h, opts); return; }
    ctx.fillStyle = (prod && prod.col1) || '#64748b'; roundedRect(ctx, x + 2, y + 2, w - 4, h - 4, 4); ctx.fill();
  }
  function drawProductPriceTag(ctx, prod, r, stock, showPriceTags, opts = {}) {
    const prodMod = P();
    if (prodMod && typeof prodMod.drawPriceTag === 'function') prodMod.drawPriceTag(ctx, prod, r, stock, showPriceTags, Object.assign({ worldW: WORLD_W }, opts));
  }

  function drawShelvesAndProducts(ctx, session, state, settings, time, zoneMode = 'main') {
    const dane = D();
    const products = getAllProductsList();
    const showPriceTags = !settings || settings.showPriceTags !== false;
    const quality = (settings && settings.graphicsQuality) || 'ultra';
    const hoverId = state && state.hoverProductId;

    for (let i = 0; i < products.length; i++) {
      const prod = products[i];
      const prodIsUnder = typeof dane.isUnderZone === 'function' ? dane.isUnderZone(prod.zone) : (prod.zone === 'under');
      if (zoneMode === 'under' && !prodIsUnder) continue;
      if (zoneMode !== 'under' && prodIsUnder) continue;

      const r = resolveProductSlotRect(prod, products);
      const unlocked = dane.isProductUnlocked(session, prod.id);
      if (!unlocked) {
        if ((prod.zone === 'left' && prod.shelfRow === 1) || (prod.zone === 'right' && prod.cat === 'kawa')) continue;
        const upgObj = prod.unlockUpgrade && dane.UPGRADE_MAP ? dane.UPGRADE_MAP.get(prod.unlockUpgrade) : null;
        ctx.save();
        ctx.fillStyle = 'rgba(11, 17, 30, 0.54)'; roundedRect(ctx, r.x + 2, r.y + 4, r.w - 4, r.h - 6, 5); ctx.fill();
        ctx.strokeStyle = 'rgba(230, 184, 92, 0.30)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.1; ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(254, 240, 138, 0.78)'; ctx.font = `800 ${r.w >= 130 ? 8.5 : 7.2}px "Space Grotesk", sans-serif`; ctx.textAlign = 'center';
        ctx.fillText(r.w >= 130 ? prod.shortName.toUpperCase() : 'LICENCJA', r.x + r.w * 0.5, r.y + r.h * (r.w >= 130 ? 0.44 : 0.54));
        if (r.w >= 130 && upgObj) {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.68)'; ctx.font = '600 7.5px Inter, sans-serif';
          ctx.fillText(upgObj.name.slice(0, 24), r.x + r.w * 0.5, r.y + r.h * 0.63);
        }
        ctx.restore();
        continue;
      }

      const stock = Math.max(0, Number(session.stock[prod.id]) || 0);
      const isHovered = hoverId === prod.id && stock > 0;
      if (isHovered) {
        ctx.save();
        ctx.fillStyle = 'rgba(254, 240, 138, 0.16)'; roundedRect(ctx, r.x - 1.5, r.y - 1.5, r.w + 3, r.h + 3, 6); ctx.fill();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.94)'; ctx.lineWidth = 2.0; ctx.stroke();
        ctx.restore();
      }

      if (stock > 0) {
        const padX = Math.min(12, r.w * 0.10), itemW = r.w - padX * 2, itemH = r.h - 15;
        const baseX = r.x + padX, baseY = r.y + 3;
        if (stock >= 4) { ctx.save(); ctx.globalAlpha = 0.45; drawProduct(ctx, prod, baseX + 5, baseY - 3, itemW * 0.91, itemH * 0.91, { inShelf: true, backLayer: true, quality, time }); ctx.restore(); }
        if (stock >= 2) { ctx.save(); ctx.globalAlpha = 0.72; drawProduct(ctx, prod, baseX - 3, baseY - 1.5, itemW * 0.95, itemH * 0.95, { inShelf: true, backLayer: true, quality, time }); ctx.restore(); }
        drawProduct(ctx, prod, baseX, baseY + (isHovered ? -4.5 : 0), itemW, itemH, { inShelf: true, hovered: isHovered, quality, time });
      }
      drawProductPriceTag(ctx, prod, r, stock, showPriceTags, { hovered: isHovered, time, worldW: WORLD_W });
    }
  }

  function drawFridgeGlassOverlay(ctx, time, lighting) {
    const fr = LAYOUT.fridgeRect;
    const inX = fr.x + 14, inY = fr.y + 52, inW = fr.w - 28, inH = fr.h - 68;
    ctx.save();
    roundedRect(ctx, inX, inY, inW, inH, 4); ctx.clip();
    ctx.fillStyle = 'rgba(224, 242, 254, 0.08)';
    ctx.beginPath(); ctx.moveTo(inX + 24, inY); ctx.lineTo(inX + 88, inY); ctx.lineTo(inX - 18, inY + inH); ctx.lineTo(inX - 66, inY + inH); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2.4; roundedRect(ctx, inX, inY, inW, inH, 4); ctx.stroke();
  }

  function drawUvLampStation(ctx, session, state, lighting, time) {
    if (!D().hasUpgrade(session, 'eq_uv_lamp')) return;
    const u = UV_LAMP_RECT;
    const pulse = 0.78 + 0.22 * Math.sin(time * 4.4);
    ctx.save();
    ctx.fillStyle = '#1d1730'; roundedRect(ctx, u.x, u.y, u.w, u.h, 6); ctx.fill();
    ctx.strokeStyle = (state && state.hoverZone === 'uv_lamp') ? '#f3e8ff' : '#a855f7'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = `rgba(243, 232, 255, ${(0.95 * pulse).toFixed(2)})`;
    ctx.shadowColor = '#a855f7'; ctx.shadowBlur = 10;
    roundedRect(ctx, u.x + 9, u.y + 13, u.w - 18, 6, 2.5); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#f3e8ff'; ctx.font = '800 9.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('UV', u.x + u.w * 0.5, u.y + 52);
    ctx.restore();
  }

  function drawCashRegister(ctx, session, state, lighting, time) {
    const r = LAYOUT.registerRect;
    const isFocused = state && state.registerFocused;
    const isHovered = state && state.hoverZone === 'register';
    const drawerOpen = Boolean(state && state.drawerOpen);
    const dispText = (state && state.registerDisplay) || '0,00';
    const hasPendingRemove = Boolean(state && state.activeClient && state.activeClient.pendingRemoveItemUid);

    ctx.save();
    if (drawerOpen) {
      ctx.fillStyle = '#1e293b'; roundedRect(ctx, r.x + 6, r.y + r.h - 4, r.w - 12, 20, 3); ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    const bodyG = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
    bodyG.addColorStop(0, '#52647c'); bodyG.addColorStop(1, '#0d1422');
    ctx.fillStyle = bodyG; roundedRect(ctx, r.x, r.y, r.w, r.h, 8); ctx.fill();
    ctx.strokeStyle = hasPendingRemove ? '#f87171' : ((isFocused || isHovered) ? '#fde047' : '#090d16');
    ctx.lineWidth = (isFocused || isHovered || hasPendingRemove) ? 2.4 : 2.0; ctx.stroke();

    ctx.fillStyle = hasPendingRemove ? '#7f1d1d' : '#062c16'; roundedRect(ctx, r.x + 14, r.y + 11, r.w - 52, 28, 3); ctx.fill();
    ctx.fillStyle = hasPendingRemove ? '#fecaca' : '#4ade80'; ctx.font = '800 17px "Space Grotesk", monospace'; ctx.textAlign = 'right';
    ctx.fillText(hasPendingRemove ? 'ANULUJ' : `${dispText} PLN`, r.x + r.w - 44, r.y + 31);

    ctx.fillStyle = '#eab308'; roundedRect(ctx, r.x + r.w - 66, r.y + 48, 54, 47, 4.5); ctx.fill();
    ctx.fillStyle = '#090d16'; ctx.font = '800 9.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('KASA', r.x + r.w - 39, r.y + 68);
    ctx.font = '700 7.5px Inter, sans-serif'; ctx.fillText('PANEL 3×4', r.x + r.w - 39, r.y + 82);
    ctx.restore();
  }

  function drawBarcodeScanner(ctx, session, state, lighting, time) {
    const sr = LAYOUT.scannerRect;
    const hasAutoSync = D().hasUpgrade(session, 'eq_scanner');
    const hasWide = D().hasUpgrade(session, 'eq_wide_scanner');
    const scanSumGr = Math.max(0, Number(state && state.scannerTotalGr) || 0);
    const flash = clamp(Number(state && state.scanFlashTimer) || 0, 0, 1);
    const draggingUnscanned = Boolean(state && state.dragging && state.dragging.kind === 'product' && !state.dragging.scanned);

    ctx.save();
    if (draggingUnscanned || flash > 0.05) {
      const hr = getScannerHitRect(session);
      const pulse = 0.55 + 0.45 * Math.sin(time * 9);
      ctx.fillStyle = flash > 0.05 ? `rgba(74, 222, 128, ${(0.25 * flash).toFixed(2)})` : `rgba(239, 68, 68, ${(0.13 + 0.11 * pulse).toFixed(2)})`;
      roundedRect(ctx, hr.x, hr.y, hr.w, hr.h, 10); ctx.fill();
      ctx.strokeStyle = flash > 0.05 ? '#4ade80' : (hasWide ? '#38bdf8' : '#f87171');
      ctx.lineWidth = 2.6; ctx.stroke();
      ctx.fillStyle = '#090d16'; roundedRect(ctx, hr.x + hr.w * 0.5 - 82, hr.y - 22, 164, 19, 4); ctx.fill();
      ctx.fillStyle = flash > 0.05 ? '#bbf7d0' : '#fef08a'; ctx.font = '800 8.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(flash > 0.05 ? 'ZESKANOWANO! ✓' : 'PRZEJEDŹ PRZEZ SKANER', hr.x + hr.w * 0.5, hr.y - 9);
    }

    ctx.fillStyle = '#1e293b'; roundedRect(ctx, sr.x + 4, sr.y + 42, sr.w - 8, 56, 6); ctx.fill();
    ctx.strokeStyle = hasAutoSync ? '#38bdf8' : '#475569'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.moveTo(sr.x + 30, sr.y + 46); ctx.lineTo(sr.x + 42, sr.y + 9); ctx.lineTo(sr.x + 92, sr.y + 5); ctx.lineTo(sr.x + 98, sr.y + 28); ctx.lineTo(sr.x + 70, sr.y + 46); ctx.closePath(); ctx.fill();
    ctx.fillStyle = flash > 0 ? '#4ade80' : '#ef4444'; ctx.fillRect(sr.x + 37, sr.y + 13, 8, 12);

    ctx.fillStyle = '#071822'; roundedRect(ctx, sr.x + 10, sr.y + 48, sr.w - 20, 26, 3); ctx.fill();
    ctx.fillStyle = flash > 0 ? '#bbf7d0' : '#7dd3fc'; ctx.font = '800 13px "Space Grotesk", monospace'; ctx.textAlign = 'center';
    ctx.fillText(`${D().formatPlnShort(scanSumGr)} zł`, sr.x + sr.w * 0.5, sr.y + 66);
    ctx.fillStyle = hasAutoSync ? '#38bdf8' : '#cbd5e1'; ctx.font = '800 7.4px "Space Grotesk", sans-serif';
    ctx.fillText(hasAutoSync ? 'PRZEPISZ [SPACJA]' : 'SKANER · PRZEJEDŹ', sr.x + sr.w * 0.5, sr.y + 90);
    ctx.restore();
  }

  function drawCoiledCable(ctx, x1, y1, x2, y2) {
    ctx.save();
    ctx.strokeStyle = '#070a10'; ctx.lineWidth = 3.2; ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.quadraticCurveTo((x1 + x2) * 0.5, Math.max(y1, y2) + 28, x2, y2); ctx.stroke();
    ctx.restore();
  }

  function drawTerminalBody(ctx, session, state, x, y, w, h, time, isDragged = false) {
    const status = (state && state.terminalStatus) || 'idle';
    const amountTxt = (state && state.terminalDisplay) || '0,00';
    const active = state && state.activeClient;
    const isParcelEntry = Boolean(active && active.visitType === 'parcel' && active.orderRevealed && !active.parcelVerified && active.state !== 'leaving');

    ctx.save();
    ctx.fillStyle = '#1e293b'; roundedRect(ctx, x, y, w, h, 10); ctx.fill();
    ctx.strokeStyle = isParcelEntry ? '#fde047' : (status === 'ready' ? '#38bdf8' : '#475569'); ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = isParcelEntry ? '#422006' : (status === 'ready' ? '#0369a1' : '#0c4a6e');
    roundedRect(ctx, x + 10, y + 22, w - 20, 34, 4); ctx.fill();
    ctx.fillStyle = '#e0f2fe'; ctx.font = '800 14px "Space Grotesk", monospace'; ctx.textAlign = 'center';
    ctx.fillText(isParcelEntry ? ((state && state.parcelCodeInput) || '').padEnd(4, '_') : `${amountTxt} zł`, x + w * 0.5, y + 39);
    ctx.fillStyle = '#fde047'; ctx.font = '700 6.8px Inter, sans-serif';
    ctx.fillText(status === 'ready' ? 'CHWYĆ I PODAJ ↑' : (isParcelEntry ? 'KOD PACZKI' : 'KARTA · PACZKI'), x + w * 0.5, y + 51);

    if (status === 'ready' && !isDragged) {
      const bob = Math.sin(time * 5.5) * 4;
      ctx.fillStyle = '#090d16'; roundedRect(ctx, x - 14, y - 28 + bob, w + 28, 20, 5); ctx.fill();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#fef08a'; ctx.font = '800 8.5px "Space Grotesk", sans-serif';
      ctx.fillText('PRZECIĄGNIJ DO OKNA ↑', x + w * 0.5, y - 14.5 + bob);
    }
    ctx.restore();
  }

  function drawTerminalStation(ctx, session, state, time) {
    const tr = LAYOUT.terminalRect;
    if (state && state.dragging && state.dragging.kind === 'terminal') return;
    drawCoiledCable(ctx, tr.x + tr.w * 0.5, tr.y + tr.h, tr.x + tr.w - 8, tr.y + tr.h + 8);
    drawTerminalBody(ctx, session, state, tr.x, tr.y, tr.w, tr.h, time, false);
  }

  function drawTrayContents(ctx, session, state, settings, time) {
    const dane = D();
    const tr = LAYOUT.trayRect;
    const items = (state && Array.isArray(state.trayItems)) ? state.trayItems : [];
    const active = state && state.activeClient;
    const hasUv = dane.hasUpgrade(session, 'eq_uv_lamp');
    const quality = (settings && settings.graphicsQuality) || 'ultra';

    if (items.length > 0) {
      const slotSpan = Math.min(50, (tr.w - 30) / Math.max(1, items.length));
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const ix = tr.x + 16 + i * slotSpan, iy = tr.y + 8 + (i % 2) * 5;
        if (it.kind === 'parcel') {
          drawParcelCardboard(ctx, { code: it.code, color: it.color }, ix, iy, 62, 54, { blurred: false });
        } else {
          const prod = dane.PRODUCT_MAP.get(it.prodId) || getAllProductsList().find((p) => p.id === it.prodId);
          if (prod) {
            drawProduct(ctx, prod, ix, iy, 46, 52, { onTray: true, quality, time });
            const isCanceled = Boolean(active && active.pendingRemoveItemUid === it.trayUid);
            ctx.fillStyle = isCanceled ? '#ef4444' : (it.matchGrade === 'yellow' ? '#eab308' : '#22c55e');
            ctx.beginPath(); ctx.arc(ix + 40, iy + 7, 5.5, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
    }

    if (active && active.visitType === 'scratch_win' && active.orderRevealed && active.state !== 'leaving') {
      const sx = tr.x + tr.w * 0.5 - 52, sy = tr.y + 12;
      ctx.fillStyle = '#ca8a04'; roundedRect(ctx, sx, sy, 104, 48, 5); ctx.fill();
      ctx.fillStyle = '#fef9c3'; ctx.font = '800 8.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('WYGRANA ZDRAPKA!', sx + 52, sy + 16);
      ctx.fillStyle = '#090d16'; roundedRect(ctx, sx + 12, sy + 22, 80, 19, 3); ctx.fill();
      ctx.fillStyle = '#4ade80'; ctx.font = '800 13px "Space Grotesk", monospace';
      ctx.fillText(dane.formatPln(active.scratchPrizeGr || 0), sx + 52, sy + 36);
    }

    if (active && active.paymentMethod === 'cash' && active.state === 'paying' && Array.isArray(active.paymentNotes)) {
      let noteIdx = 0, coinIdx = 0;
      for (let i = 0; i < active.paymentNotes.length; i++) {
        const n = active.paymentNotes[i];
        if (n.isCoin) { drawMecepyCoin(ctx, dane.COIN_MAP.get(n.valueGr), tr.x + tr.w - 34 - coinIdx * 24, tr.y + 44 - (coinIdx % 2) * 14, 13); coinIdx++; }
        else { drawMecepyBanknote(ctx, n, tr.x + tr.w - 134 - noteIdx * 18, tr.y + 8 + noteIdx * 6, 118, 58); noteIdx++; }
      }
      const suspectNote = active.paymentNotes.find((n) => !n.isCoin && n.suspectAlert);
      if (suspectNote) {
        ctx.fillStyle = 'rgba(120, 32, 10, 0.92)'; roundedRect(ctx, tr.x + tr.w - 148, tr.y - 19, 146, 18, 4); ctx.fill();
        ctx.strokeStyle = hasUv ? '#d8b4fe' : '#fde047'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.fillStyle = '#fef08a'; ctx.font = '800 7.8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(hasUv ? '! SPRAWDŹ POD LUPĄ + UV' : '! SPRAWDŹ BANKNOT', tr.x + tr.w - 75, tr.y - 7);
      }
    }
  }

  function drawDraggedItem(ctx, session, state, settings, time) {
    const drag = state && state.dragging;
    if (!drag) return;
    const wx = drag.worldX, wy = drag.worldY;
    const quality = (settings && settings.graphicsQuality) || 'ultra';

    if (drag.kind === 'terminal') {
      const tr = LAYOUT.terminalRect;
      drawCoiledCable(ctx, tr.x + tr.w * 0.5, tr.y + tr.h - 4, wx, wy + 52);
      const wr = LAYOUT.windowRect;
      ctx.save();
      ctx.strokeStyle = '#38bdf8'; ctx.fillStyle = 'rgba(56, 189, 248, 0.14)'; ctx.lineWidth = 2.6; ctx.setLineDash([8, 6]);
      roundedRect(ctx, wr.x + 60, wr.y + 120, wr.w - 120, wr.h - 130, 12); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();
      ctx.save(); ctx.translate(wx, wy); ctx.rotate(-0.07);
      drawTerminalBody(ctx, session, state, -56, -48, 112, 96, time, true);
      ctx.restore();
      return;
    }

    if (drag.kind === 'parcel') {
      ctx.save(); ctx.translate(wx, wy); ctx.rotate(0.04);
      drawParcelCardboard(ctx, { code: drag.code, color: drag.color }, -62, -44, 124, 88, { blurred: !drag.showLabel, displayCode: drag.displayCode || drag.code });
      ctx.restore();
      return;
    }

    if (drag.kind === 'product') {
      const prod = D().PRODUCT_MAP.get(drag.prodId) || getAllProductsList().find((p) => p.id === drag.prodId);
      if (!prod) return;
      ctx.save(); ctx.translate(wx, wy);
      if (drag.scanned) {
        const sg = ctx.createRadialGradient(0, 0, 8, 0, 0, 50);
        sg.addColorStop(0, 'rgba(74, 222, 128, 0.46)'); sg.addColorStop(1, 'rgba(74, 222, 128, 0)');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, 50, 0, Math.PI * 2); ctx.fill();
      }
      drawProduct(ctx, prod, -34, -38, 68, 76, { dragged: true, quality, time });
      const pillTxt = drag.scanned ? `ZESKANOWANO ✓ · ${D().formatPlnShort(prod.priceGr)} zł` : 'PRZEJEDŹ PRZEZ SKANER →';
      ctx.font = '800 8.5px "Space Grotesk", sans-serif';
      const pw = Math.max(122, ctx.measureText(pillTxt).width + 16);
      ctx.fillStyle = drag.scanned ? 'rgba(20, 83, 45, 0.94)' : 'rgba(15, 23, 42, 0.94)';
      roundedRect(ctx, -pw * 0.5, 40, pw, 18, 4); ctx.fill();
      ctx.strokeStyle = drag.scanned ? '#4ade80' : '#f87171'; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.fillStyle = drag.scanned ? '#bbf7d0' : '#fef08a'; ctx.textAlign = 'center';
      ctx.fillText(pillTxt, 0, 52);
      ctx.restore();
    }
  }

  function drawDynamicLightingWorldPass(ctx, session, state, lighting, settings, time) {
    if (!lighting) return;
    const dane = D();
    const q = (settings && settings.graphicsQuality) || 'ultra';
    const wr = LAYOUT.windowRect;

    ctx.save();
    if (lighting.sunBeamAlpha > 0.01 && q !== 'low') {
      ctx.save(); ctx.globalCompositeOperation = 'screen';
      const beamG = ctx.createLinearGradient(wr.x + 80, wr.y, wr.x + wr.w + 180, LAYOUT.counterY + 120);
      beamG.addColorStop(0, `rgba(254, 215, 130, ${(lighting.sunBeamAlpha * 0.95).toFixed(3)})`);
      beamG.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = beamG;
      ctx.beginPath();
      ctx.moveTo(wr.x + 24, wr.y + 4); ctx.lineTo(wr.x + wr.w - 18, wr.y + 4);
      ctx.lineTo(wr.x + wr.w + 220, LAYOUT.counterY + 140); ctx.lineTo(wr.x - 36, LAYOUT.counterY + 140);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    if (lighting.effectiveDarkness > 0.015 || lighting.coolTint > 0.01 || lighting.dawnTint > 0.01) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, WORLD_W, WORLD_H); ctx.rect(wr.x, wr.y, wr.w, wr.h);
      if (lighting.effectiveDarkness > 0.015) {
        ctx.fillStyle = lighting.duskFactor > 0.45
          ? `rgba(7, 11, 24, ${lighting.effectiveDarkness.toFixed(3)})`
          : `rgba(14, 20, 32, ${lighting.effectiveDarkness.toFixed(3)})`;
        ctx.fill('evenodd');
      }
      ctx.restore();
    }

    if (q !== 'low') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const darkVis = clamp(0.18 + lighting.naturalDarkness * 0.95, 0.18, 1.0);

      if (lighting.lampPower > 0.04) {
        const lA = lighting.lampPower * (0.10 + lighting.naturalDarkness * 0.22);
        [340, 1030, 1860, 2670, 3380].forEach((lx) => {
          const lg = ctx.createRadialGradient(lx, 120, 24, lx, 270, 340);
          lg.addColorStop(0, `rgba(254, 249, 225, ${lA.toFixed(3)})`); lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, 250, 340, 0, Math.PI * 2); ctx.fill();
        });
      }

      // Poświaty ozdób świetlnych (Neon, Lampa Lawa, Girlanda LED)
      if (dane && dane.isDecorationActive(session, 'dec_lava_lamp')) {
        const lg = ctx.createRadialGradient(2264, 416, 4, 2264, 416, 86);
        lg.addColorStop(0, `rgba(236, 72, 153, ${(0.34 * darkVis).toFixed(3)})`);
        lg.addColorStop(0.5, `rgba(251, 146, 60, ${(0.18 * darkVis).toFixed(3)})`);
        lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(2264, 416, 86, 0, Math.PI * 2); ctx.fill();
      }
      if (dane && dane.isDecorationActive(session, 'dec_neon_open')) {
        const ng = ctx.createRadialGradient(1646, 298, 8, 1646, 298, 110);
        ng.addColorStop(0, `rgba(236, 72, 153, ${(0.28 * darkVis).toFixed(3)})`);
        ng.addColorStop(0.5, `rgba(56, 189, 248, ${(0.16 * darkVis).toFixed(3)})`);
        ng.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = ng; ctx.beginPath(); ctx.arc(1646, 298, 110, 0, Math.PI * 2); ctx.fill();
      }
      if (dane && dane.isDecorationActive(session, 'dec_fairy_lights')) {
        const fg = ctx.createRadialGradient(1860, 174, 20, 1860, 184, 340);
        fg.addColorStop(0, `rgba(254, 240, 138, ${(0.20 * darkVis).toFixed(3)})`);
        fg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(1860, 184, 340, 0, Math.PI * 2); ctx.fill();
      }

      const fr = LAYOUT.fridgeRect;
      const frG = ctx.createRadialGradient(fr.x + fr.w * 0.5, fr.y + fr.h * 0.5, 30, fr.x + fr.w * 0.5, fr.y + fr.h * 0.5, 320);
      frG.addColorStop(0, `rgba(56, 189, 248, ${(0.14 * darkVis).toFixed(3)})`); frG.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = frG; ctx.beginPath(); ctx.arc(fr.x + fr.w * 0.5, fr.y + fr.h * 0.5, 320, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawAtmosphereAndOverlays(ctx, viewW, viewH, session, state, settings, lighting, tfActive, time) {
    const q = (settings && settings.graphicsQuality) || 'ultra';
    if (q !== 'low') {
      const vigA = 0.32 + (lighting ? lighting.effectiveDarkness * 0.22 : 0);
      const vg = ctx.createRadialGradient(viewW * 0.5, viewH * 0.48, Math.min(viewW, viewH) * 0.34, viewW * 0.5, viewH * 0.5, Math.max(viewW, viewH) * 0.74);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(4, 7, 14, ${clamp(vigA, 0.25, 0.62).toFixed(2)})`);
      ctx.fillStyle = vg; ctx.fillRect(0, 0, viewW, viewH);
    }

    if (tfActive && state && !(state.modalType && !state.modalMinimized)) {
      const canPanLeft = tfActive.clampedCamX > tfActive.minCamX + 10;
      const canPanRight = tfActive.clampedCamX < tfActive.maxCamX - 10;
      const activeDir = state.edgePanDir || 0;
      const drawSideCue = (dir) => {
        const isActive = activeDir === dir;
        const cy = viewH * 0.48, cx = dir < 0 ? 15 : viewW - 15;
        ctx.save();
        ctx.strokeStyle = isActive ? 'rgba(254, 240, 138, 0.92)' : 'rgba(230, 184, 92, 0.36)';
        ctx.lineWidth = isActive ? 2.8 : 2.0; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - dir * 5, cy - 11); ctx.lineTo(cx + dir * 5, cy); ctx.lineTo(cx - dir * 5, cy + 11);
        ctx.stroke();
        ctx.restore();
      };
      if (canPanLeft) drawSideCue(-1);
      if (canPanRight) drawSideCue(1);
    }
  }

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
    return { x: (sx - tf.offsetX) / tf.scale, y: sy / tf.scale };
  }

  function worldToScreen(wx, wy, viewW, viewH, cameraX) {
    const tf = computeViewportTransform(viewW, viewH, cameraX);
    return { x: wx * tf.scale + tf.offsetX, y: wy * tf.scale };
  }

  function renderMainPanoramaLayer(ctx, session, state, settings, lighting, time) {
    drawKioskArchitecture(ctx, session, state, lighting, time);
    drawShelvesAndProducts(ctx, session, state, settings, time, 'main');
    drawFridgeGlassOverlay(ctx, time, lighting);
    drawUvLampStation(ctx, session, state, lighting, time);
    drawCashRegister(ctx, session, state, lighting, time);
    drawBarcodeScanner(ctx, session, state, lighting, time);
    drawTerminalStation(ctx, session, state, time);
    drawTrayContents(ctx, session, state, settings, time);
    drawDynamicLightingWorldPass(ctx, session, state, lighting, settings, time);
  }

  function renderUnderCounterLayer(ctx, session, state, settings, time) {
    drawUnderCounterArchitecture(ctx, session, state);
    drawShelvesAndProducts(ctx, session, state, settings, time, 'under');
  }

  function renderScene(ctx, viewW, viewH, session, state, settings, time) {
    if (!ctx || !session) return;
    const defaultCenterX = 1200 + SHIFT_X;
    const camX = (state && state.cameraX !== undefined) ? state.cameraX : defaultCenterX;
    const underCamX = (state && state.underCameraX !== undefined) ? state.underCameraX : camX;
    const blend = clamp(Number(state && state.underBlend) || 0, 0, 1);
    const tfMain = computeViewportTransform(viewW, viewH, camX);
    const tfUnder = computeViewportTransform(viewW, viewH, underCamX);
    const lighting = computeInteriorLighting(session, state, time);

    ctx.save();
    ctx.fillStyle = '#090d16'; ctx.fillRect(0, 0, viewW, viewH);

    if (blend < 0.995) {
      ctx.save();
      ctx.translate(tfMain.offsetX, -blend * viewH);
      ctx.scale(tfMain.scale, tfMain.scale);
      renderMainPanoramaLayer(ctx, session, state, settings, lighting, time);
      if (blend < 0.5) drawDraggedItem(ctx, session, state, settings, time);
      ctx.restore();
    }
    if (blend > 0.005) {
      ctx.save();
      ctx.translate(tfUnder.offsetX, (1 - blend) * viewH);
      ctx.scale(tfUnder.scale, tfUnder.scale);
      renderUnderCounterLayer(ctx, session, state, settings, time);
      if (blend >= 0.5) drawDraggedItem(ctx, session, state, settings, time);
      ctx.restore();
    }
    ctx.restore();

    const tfActive = blend >= 0.5 ? tfUnder : tfMain;
    drawAtmosphereAndOverlays(ctx, viewW, viewH, session, state, settings, lighting, tfActive, time);
  }

  window.KioskGrafika = Object.freeze({
    WORLD_W,
    WORLD_H,
    SHIFT_X,
    LAYOUT,
    UNDER_LAYOUT,
    UV_LAMP_RECT,
    PARCELS_WALL_RECT,
    getScannerHitRect,
    getProductSlotRect,
    resolveProductSlotRect,
    getParcelSlotRect,
    getDeliveryBoxRect,
    getUnderDeliveryBoxRect,
    renderIconSvg,
    drawMecepyKingPortrait,
    drawMecepyBanknote,
    drawMecepyCoin,
    getBanknoteDataUrl,
    getDecorationThumbnail,
    drawDecorationsInKiosk,
    computeInteriorLighting,
    drawProduct,
    drawProductPriceTag,
    computeViewportTransform,
    screenToWorld,
    worldToScreen,
    renderScene
  });
})();
