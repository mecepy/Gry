/* ==========================================================================
   MECEPY GRY — Kiosk Mecepy (Symulator Kiosku 2D): Moduł Grafiki v3.8 CINEMA
   Plik: gra-kiosk-grafika.js (v3.8 CINEMA SHADERS & TOOLTIP HD — Część 1/3)
   Nowości v3.8:
     - Pełna integracja Tooltip HD (79 produktów, 8 urządzeń, podgląd licencji)
     - Silnik shaderów filmowych dla wszystkich 10 Eventów Dnia + pory dnia/pogody
     - 3-warstwowa paralaksa ulicy (panorama miasta, odbicia na mokrym asfalcie,
       ptaki w dzień, rozpryski kropli na szybie, poświata okien bloków)
     - Podwójne wolumetryczne stożki świetlówek i wzmocnione tekstury PBR-2D
   Wymaga: window.KioskDane (v3.6+), window.KioskKlienci (v3.7),
           window.KioskProdukty (v3.7)
   Zero emoji · 100% Canvas 2D + SVG
   Eksport globalny: window.KioskGrafika
   ========================================================================== */
(function () {
  'use strict';

  const WORLD_W = 4380;
  const WORLD_H = 660;
  const SHIFT_X = 660;

  function D() { return window.KioskDane; }
  function C() { return window.KioskKlienci; }
  function P() { return window.KioskProdukty || null; }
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
    g.imageSmoothingEnabled = true;
    if (g.imageSmoothingQuality) g.imageSmoothingQuality = 'high';
    g.scale(dpr, dpr);
    drawFn(g, w, h);
    return c;
  }

  // =========================================================================
  // 1. GEOMETRIA PANORAMY 4380×660 + 3 DOŁÓW POD LADĄ (JEDNO ŹRÓDŁO PRAWDY)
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
    notebookRect:          { x: 1294,           y: 458, w: 86,  h: 48  },
    clockRect:             { x: 1386 + SHIFT_X, y: 112, w: 192, h: 48  },
    shutterHandle:         { x: 1146 + SHIFT_X, y: 270, w: 108, h: 36  },
    underToggleLeftBtn:    { x: 916,            y: 598, w: 256, h: 36  },
    underToggleBtn:        { x: 1106 + SHIFT_X, y: 616, w: 188, h: 32  },
    underToggleRightBtn:   { x: 2555,           y: 598, w: 256, h: 36  }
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
        const list = allProductsOverride || (P() ? P().getAllProducts() : dane.PRODUCTS);
        const dyn = dane.getDynamicRightShelfSlots(list);
        const hit = dyn.slotsMap.get(prod.id);
        if (hit) return hit;
      }
      const r = prod.shelfRow || 0;
      const c = prod.shelfCol || 0;
      return { x: 3122 + c * 170, y: 104 + r * 118, w: 148, h: 92 };
    }

    if (prod.zone === 'counter_rack') {
      if (dane && typeof dane.getDynamicCounterRackSlots === 'function') {
        const list = allProductsOverride || (P() ? P().getAllProducts() : dane.PRODUCTS);
        const dynC = dane.getDynamicCounterRackSlots(list);
        const hitC = dynC.slotsMap.get(prod.id);
        if (hitC) return hitC;
      }
      return { x: 726 + (prod.shelfCol || 0) * 72, y: 456, w: 68, h: 64 };
    }

    if (prod.zone === 'basics_rack') {
      if (dane && typeof dane.getDynamicBasicsShelfSlots === 'function') {
        const list = allProductsOverride || (P() ? P().getAllProducts() : dane.PRODUCTS);
        const dynB = dane.getDynamicBasicsShelfSlots(list);
        const hitB = dynB.slotsMap.get(prod.id);
        if (hitB) return hitB;
      }
      const r = prod.shelfRow || 0;
      const c = prod.shelfCol || 0;
      return { x: 3720 + c * 152, y: 104 + r * 118, w: 136, h: 92 };
    }

    if (dane && typeof dane.isUnderZone === 'function' && dane.isUnderZone(prod.zone)) {
      const list = allProductsOverride || (P() ? P().getAllProducts() : dane.PRODUCTS);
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
  // 2. WEKTOROWE IKONY SVG DO INTERFEJSU KIOSKU (ZERO EMOJI)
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
    alert:     '<path d="M12 3L2.5 19.5h19L12 3Z" fill="#f59e0b" fill-opacity="0.22" stroke="#fde047" stroke-width="1.8" stroke-linejoin="round"/><line x1="12" y1="9.2" x2="12" y2="14.2" stroke="#fef08a" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="17" r="1.1" fill="#fef08a"/>',
    phone:     '<rect x="6.5" y="2.5" width="11" height="19" rx="2.2" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.7"/><line x1="10" y1="5.2" x2="14" y2="5.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><circle cx="12" cy="18.4" r="1.1" fill="currentColor"/>',
    exchange:  '<polyline points="17,3 20.5,6.5 17,10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><line x1="4" y1="6.5" x2="20" y2="6.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><polyline points="7,14 3.5,17.5 7,21" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><line x1="20" y1="17.5" x2="4" y2="17.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    book:      '<path d="M5 4.5h12.5A2 2 0 0 1 19.5 6.5v13a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 19.5V6a1.5 1.5 0 0 1 1-1.5Z" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.7"/><line x1="8" y1="4.5" x2="8" y2="21" stroke="currentColor" stroke-width="1.5"/><line x1="11" y1="9.5" x2="16.5" y2="9.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><line x1="11" y1="13.5" x2="15.5" y2="13.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
    trophy:    '<path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.7"/><path d="M7 6H4.5a2 2 0 0 0 0 4H7M17 6h2.5a2 2 0 0 1 0 4H17" stroke="currentColor" stroke-width="1.6"/><line x1="12" y1="14" x2="12" y2="19" stroke="currentColor" stroke-width="1.8"/><line x1="8" y1="19.5" x2="16" y2="19.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>'
  });

  function renderIconSvg(name, size = 16) {
    const s = Math.max(12, Math.min(36, Number(size) || 16));
    const p = SVG_PATHS[name] || SVG_PATHS.cash;
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${p}</svg>`;
  }

  // =========================================================================
  // 3. 8 PROCEDURALNYCH MATERIAŁÓW PBR-2D (SKALOWANIE 1/3 DPR + SHADER GRAIN)
  // =========================================================================
  const tileCache = {};
  let cachedCtx = null;
  let patternCache = {};

  function getCachedPattern(ctx, key, w, h, drawFn, dpr = 3) {
    if (cachedCtx !== ctx) {
      cachedCtx = ctx;
      patternCache = {};
    }
    if (patternCache[key]) return patternCache[key];

    if (!tileCache[key]) {
      tileCache[key] = makeOffscreen(w, h, drawFn, dpr);
    }
    const pat = ctx.createPattern(tileCache[key], 'repeat');
    if (pat && typeof pat.setTransform === 'function' && typeof DOMMatrix === 'function') {
      pat.setTransform(new DOMMatrix().scale(1 / dpr, 1 / dpr));
    }
    patternCache[key] = pat;
    return pat;
  }

  function getWoodPattern(ctx) {
    return getCachedPattern(ctx, 'wood', 180, 260, (g, w, h) => {
      const plankW = 36;
      const tones = [
        ['#5d3b20', '#774d2c', '#482c16'],
        ['#52331b', '#6b4425', '#412713'],
        ['#644023', '#7f5430', '#4d3019'],
        ['#4f3019', '#663f22', '#3d2411'],
        ['#5b3a20', '#744c2b', '#472c16']
      ];
      for (let i = 0; i < 5; i++) {
        const x = i * plankW;
        const pal = tones[i];
        const pg = g.createLinearGradient(x, 0, x + plankW, 0);
        pg.addColorStop(0, pal[2]);
        pg.addColorStop(0.14, pal[1]);
        pg.addColorStop(0.52, pal[0]);
        pg.addColorStop(0.86, pal[1]);
        pg.addColorStop(1, pal[2]);
        g.fillStyle = pg;
        g.fillRect(x, 0, plankW, h);

        for (let s = 0; s < 10; s++) {
          const sx = x + 2.5 + s * 3.3;
          const phase = i * 1.9 + s * 0.72;
          const amp = 1.4 + (s % 3) * 0.85;
          g.strokeStyle = (s % 2 === 0) ? 'rgba(26, 12, 3, 0.28)' : 'rgba(255, 222, 168, 0.11)';
          g.lineWidth = (s % 3 === 0) ? 1.25 : 0.72;
          g.beginPath();
          g.moveTo(sx, 0);
          g.bezierCurveTo(
            sx + Math.sin(phase) * amp, h * 0.30,
            sx - Math.cos(phase) * amp, h * 0.68,
            sx + Math.sin(phase + 1) * 0.5, h
          );
          g.stroke();
        }

        for (let d = 0; d < 38; d++) {
          const dx = x + 2 + hash2(i * 31 + d, d * 7) * (plankW - 4);
          const dy = hash2(d * 13, i * 17 + d) * h;
          g.fillStyle = (d % 3 === 0) ? 'rgba(255, 232, 188, 0.08)' : 'rgba(18, 8, 2, 0.16)';
          g.fillRect(dx, dy, 0.85, 3.0 + (d % 4));
        }

        if (i === 1 || i === 3) {
          const kx = x + plankW * 0.52;
          const ky = i === 1 ? 82 : 186;
          const krG = g.createRadialGradient(kx, ky, 0.8, kx, ky, 12);
          krG.addColorStop(0, '#180b03');
          krG.addColorStop(0.38, '#3d200d');
          krG.addColorStop(0.75, 'rgba(92, 52, 24, 0.42)');
          krG.addColorStop(1, 'rgba(59, 31, 13, 0)');
          g.fillStyle = krG;
          g.beginPath(); g.ellipse(kx, ky, 5.8, 12.2, 0.08, 0, Math.PI * 2); g.fill();
          g.strokeStyle = 'rgba(255, 212, 152, 0.18)'; g.lineWidth = 0.7;
          g.beginPath(); g.ellipse(kx, ky, 7.2, 15, 0.08, 0, Math.PI * 2); g.stroke();
        }

        g.fillStyle = 'rgba(8, 3, 1, 0.78)'; g.fillRect(x, 0, 1.9, h);
        g.fillStyle = 'rgba(255, 228, 182, 0.24)'; g.fillRect(x + 1.9, 0, 1.3, h);
        g.fillStyle = 'rgba(0, 0, 0, 0.28)'; g.fillRect(x + plankW - 1.6, 0, 1.6, h);

        const nailY = (i % 2 === 0) ? 28 : 232;
        g.fillStyle = '#180d05'; g.beginPath(); g.arc(x + 5.7, nailY + 0.7, 1.35, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#d4a65a'; g.beginPath(); g.arc(x + 5.3, nailY, 1.1, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fef3c7'; g.beginPath(); g.arc(x + 4.9, nailY - 0.3, 0.45, 0, Math.PI * 2); g.fill();
      }
      const varn = g.createLinearGradient(0, 0, 0, h);
      varn.addColorStop(0, 'rgba(255,238,205,0.08)');
      varn.addColorStop(0.45, 'rgba(0,0,0,0)');
      varn.addColorStop(1, 'rgba(0,0,0,0.09)');
      g.fillStyle = varn; g.fillRect(0, 0, w, h);
    }, 3);
  }

  function getGreenSteelPattern(ctx) {
    return getCachedPattern(ctx, 'greenSteel', 112, 112, (g, w, h) => {
      const base = g.createLinearGradient(0, 0, w, h);
      base.addColorStop(0, '#194232');
      base.addColorStop(0.45, '#245744');
      base.addColorStop(1, '#122f24');
      g.fillStyle = base; g.fillRect(0, 0, w, h);

      for (let i = 0; i < 180; i++) {
        const px = hash2(i * 11, i * 23) * w;
        const py = hash2(i * 37, i * 5) * h;
        const r = 1.5 + hash2(i * 7, i * 19) * 3.6;
        const dg = g.createRadialGradient(px - r * 0.28, py - r * 0.28, 0.2, px, py, r);
        dg.addColorStop(0, 'rgba(6, 20, 14, 0.36)');
        dg.addColorStop(0.65, 'rgba(28, 72, 56, 0.16)');
        dg.addColorStop(1, 'rgba(134, 239, 172, 0.13)');
        g.fillStyle = dg;
        g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fill();
      }
      g.strokeStyle = 'rgba(203, 213, 225, 0.17)'; g.lineWidth = 0.75;
      g.beginPath();
      g.moveTo(12, 24); g.lineTo(39, 29);
      g.moveTo(70, 82); g.lineTo(94, 77);
      g.moveTo(52, 14); g.lineTo(66, 17);
      g.stroke();
    }, 3);
  }

  function getPegboardPattern(ctx) {
    return getCachedPattern(ctx, 'pegboard', 36, 36, (g, w, h) => {
      const bg = g.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#7d5837'); bg.addColorStop(1, '#614124');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 44; i++) {
        g.fillStyle = (i % 2 === 0) ? 'rgba(255, 228, 188, 0.07)' : 'rgba(25, 13, 4, 0.14)';
        g.fillRect(hash2(i, 12) * w, hash2(24, i) * h, 2.4, 0.85);
      }
      g.fillStyle = '#180d05'; g.beginPath(); g.arc(18, 18, 2.6, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(0, 0, 0, 0.45)'; g.lineWidth = 0.7;
      g.beginPath(); g.arc(17.6, 17.6, 2.6, Math.PI, Math.PI * 1.85); g.stroke();
      g.strokeStyle = 'rgba(255, 228, 185, 0.28)'; g.lineWidth = 0.9;
      g.beginPath(); g.arc(18.5, 18.5, 2.6, 0.15, Math.PI * 0.88); g.stroke();
    }, 3);
  }

  function getParcelBackPattern(ctx) {
    return getCachedPattern(ctx, 'parcelBack', 64, 64, (g, w, h) => {
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#242e38'); bg.addColorStop(0.46, '#19212a');
      bg.addColorStop(0.52, '#293440'); bg.addColorStop(1, '#161e26');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0, 0, 0, 0.44)'; g.fillRect(0, 30, w, 2.6);
      g.fillStyle = 'rgba(148, 163, 184, 0.18)'; g.fillRect(0, 32.6, w, 1.2);
      const rivets = [[10, 10], [42, 10], [10, 44], [42, 44]];
      for (let i = 0; i < rivets.length; i++) {
        const [rx, ry] = rivets[i];
        g.fillStyle = '#0f172a'; g.beginPath(); g.arc(rx + 0.6, ry + 0.6, 1.7, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#64748b'; g.beginPath(); g.arc(rx, ry, 1.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#cbd5e1'; g.beginPath(); g.arc(rx - 0.4, ry - 0.4, 0.5, 0, Math.PI * 2); g.fill();
      }
    }, 3);
  }

  function getLinoleumPattern(ctx) {
    return getCachedPattern(ctx, 'linoleum', 80, 80, (g, w, h) => {
      const half = w * 0.5;
      const fleckCols = ['rgba(254, 240, 138, 0.10)', 'rgba(226, 232, 240, 0.09)', 'rgba(15, 23, 42, 0.28)'];
      for (let ty = 0; ty < 2; ty++) {
        for (let tx = 0; tx < 2; tx++) {
          const x = tx * half, y = ty * half;
          const lightTile = (tx + ty) % 2 === 0;
          const tg = g.createLinearGradient(x, y, x + half, y + half);
          tg.addColorStop(0, lightTile ? '#2b353e' : '#202931');
          tg.addColorStop(1, lightTile ? '#232c34' : '#192128');
          g.fillStyle = tg;
          g.fillRect(x, y, half, half);
          for (let f = 0; f < 24; f++) {
            g.fillStyle = fleckCols[f % fleckCols.length];
            g.fillRect(x + 2 + hash2(tx * 53 + f, ty * 19 + f) * (half - 4), y + 2 + hash2(ty * 41 + f, tx * 29 + f) * (half - 4), 1.8, 1.3);
          }
          g.strokeStyle = 'rgba(0, 0, 0, 0.42)'; g.lineWidth = 1;
          g.strokeRect(x + 0.5, y + 0.5, half - 1, half - 1);
          g.strokeStyle = 'rgba(255, 255, 255, 0.05)'; g.lineWidth = 0.7;
          g.beginPath(); g.moveTo(x + 1, y + half - 1); g.lineTo(x + 1, y + 1); g.lineTo(x + half - 1, y + 1); g.stroke();
        }
      }
    }, 3);
  }

  function getCounterLaminatePattern(ctx) {
    return getCachedPattern(ctx, 'laminate', 128, 96, (g, w, h) => {
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#b39d83');
      bg.addColorStop(0.22, '#9c866b');
      bg.addColorStop(0.80, '#7a654e');
      bg.addColorStop(1, '#584634');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 210; i++) {
        g.fillStyle = (i % 3 === 0) ? 'rgba(255, 246, 228, 0.14)' : 'rgba(58, 38, 20, 0.16)';
        g.fillRect(hash2(i * 13, 3) * w, hash2(9, i * 29) * h, 1.2 + hash2(i, 41) * 3.2, 0.85 + hash2(17, i) * 1.4);
      }
      g.strokeStyle = 'rgba(255, 245, 230, 0.09)'; g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(14, 28); g.lineTo(44, 31);
      g.moveTo(76, 54); g.lineTo(108, 49);
      g.stroke();
    }, 3);
  }

  function getBrushedMetalPattern(ctx) {
    return getCachedPattern(ctx, 'brushedMetal', 120, 64, (g, w, h) => {
      const bg = g.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#8d9fb5'); bg.addColorStop(0.38, '#d8e1ec');
      bg.addColorStop(0.68, '#8193a8'); bg.addColorStop(1, '#c3cfde');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 1.0) {
        const a = 0.04 + hash2(Math.floor(y * 3), 55) * 0.09;
        g.fillStyle = (Math.floor(y) % 2 === 0) ? `rgba(255,255,255,${a.toFixed(3)})` : `rgba(15,23,42,${(a * 0.92).toFixed(3)})`;
        g.fillRect(0, y, w, 0.75);
      }
    }, 3);
  }

  function getCardboardPattern(ctx) {
    return getCachedPattern(ctx, 'cardboard', 96, 96, (g, w, h) => {
      const bg = g.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#c29666'); bg.addColorStop(1, '#ad7f4f');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 3.5) {
        g.fillStyle = 'rgba(68, 38, 12, 0.085)'; g.fillRect(0, y, w, 1.4);
        g.fillStyle = 'rgba(255, 236, 204, 0.07)'; g.fillRect(0, y + 1.4, w, 1.0);
      }
      for (let i = 0; i < 120; i++) {
        g.fillStyle = (i % 2 === 0) ? 'rgba(62, 34, 10, 0.16)' : 'rgba(255, 242, 214, 0.12)';
        g.fillRect(hash2(i * 19, 4) * w, hash2(11, i * 23) * h, 2.6, 0.85);
      }
    }, 3);
  }

  function getShaderGrainPattern(ctx) {
    return getCachedPattern(ctx, 'shaderGrain', 96, 96, (g, w, h) => {
      for (let i = 0; i < 420; i++) {
        const gx = hash2(i * 23, 17) * w;
        const gy = hash2(31, i * 41) * h;
        const bright = hash2(i * 7, i * 13) > 0.5;
        g.fillStyle = bright ? 'rgba(255, 248, 225, 0.048)' : 'rgba(8, 12, 20, 0.058)';
        g.fillRect(gx, gy, 1.15, 1.15);
      }
    }, 2);
  }

  // =========================================================================
  // 4. STALORYTNICZA WALUTA BANKU MECEPY (+ ZNAK WODNY, HOLOGRAM, ŚLADY OBIEGU)
  // =========================================================================
  function drawMecepyKingPortrait(ctx, style, cx, cy, scale = 1.0, gag = null) {
    if (!style) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    const capeG = ctx.createLinearGradient(-24, 0, 24, 28);
    capeG.addColorStop(0, style.cape || '#4d371d');
    capeG.addColorStop(0.35, '#19110a');
    capeG.addColorStop(0.68, style.cape || '#4d371d');
    capeG.addColorStop(1, '#120b06');
    ctx.fillStyle = capeG;
    ctx.beginPath();
    ctx.moveTo(-25, 27); ctx.quadraticCurveTo(-23, 5, -9, 2);
    ctx.lineTo(9, 2); ctx.quadraticCurveTo(23, 5, 25, 27);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)'; ctx.lineWidth = 1.35; ctx.stroke();

    ctx.fillStyle = '#f5f1e8';
    ctx.beginPath(); ctx.ellipse(0, 5.2, 15.2, 5.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1e293b';
    [-10, -5, 0, 5, 10].forEach((ex) => {
      ctx.beginPath(); ctx.ellipse(ex, 6.2, 0.7, 1.4, 0, 0, Math.PI * 2); ctx.fill();
    });

    ctx.strokeStyle = '#eab308'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(0, 4.5, 11.2, 0.34, Math.PI - 0.34); ctx.stroke();
    ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(0, 15.6, 3.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(0, 15.6, 1.9, 0, Math.PI * 2); ctx.fill();

    const hairBase = style.hair || '#3b2416';
    const hairG = ctx.createRadialGradient(-4, -12, 2, 0, -9, 17);
    hairG.addColorStop(0, hairBase); hairG.addColorStop(1, '#120a05');
    ctx.fillStyle = hairG;
    ctx.beginPath(); ctx.ellipse(0, -10, 15.6, 16.4, 0, 0, Math.PI * 2); ctx.fill();

    const skinG = ctx.createRadialGradient(-3.8, -13.5, 1.5, 0, -9, 15.5);
    skinG.addColorStop(0, '#fff4e3');
    skinG.addColorStop(0.45, style.skin || '#ecc8a0');
    skinG.addColorStop(0.82, '#c5976c');
    skinG.addColorStop(1, '#9c6e46');
    ctx.fillStyle = skinG;
    ctx.strokeStyle = 'rgba(42, 22, 8, 0.72)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.ellipse(0, -10, 11.8, 14.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.strokeStyle = 'rgba(92, 54, 28, 0.22)'; ctx.lineWidth = 0.55;
    for (let hy = -12; hy <= -5; hy += 2.2) {
      ctx.beginPath(); ctx.moveTo(6.5, hy); ctx.lineTo(10.5, hy + 1); ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(92, 54, 28, 0.68)'; ctx.lineWidth = 1.05;
    ctx.beginPath(); ctx.moveTo(0, -13.6); ctx.lineTo(0.9, -7.8); ctx.quadraticCurveTo(0, -6.2, -1.8, -7.3); ctx.stroke();

    ctx.fillStyle = hairBase;
    if (style.beard === 'long' || style.beard === 'full') {
      const len = style.beard === 'long' ? 11.5 : 4.8;
      ctx.beginPath();
      ctx.moveTo(-10.4, -7); ctx.quadraticCurveTo(-9.8, 6 + len, 0, 9.5 + len);
      ctx.quadraticCurveTo(9.8, 6 + len, 10.4, -7); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 0.65;
      [-4, 0, 4].forEach((bx) => {
        ctx.beginPath(); ctx.moveTo(bx, -2); ctx.lineTo(bx * 0.7, 5 + len * 0.7); ctx.stroke();
      });
    } else if (style.beard === 'short') {
      ctx.beginPath(); ctx.arc(0, -6, 10.9, 0.22, Math.PI - 0.22); ctx.fill();
    } else if (style.beard === 'goatee') {
      ctx.beginPath(); ctx.ellipse(0, 2.5, 4.7, 5.4, 0, 0, Math.PI * 2); ctx.fill();
    }

    if (style.beard === 'mustache_big' || style.beard === 'sarmatian' || style.beard === 'full' || style.beard === 'long') {
      ctx.fillStyle = hairBase;
      ctx.beginPath();
      if (style.beard === 'sarmatian') {
        ctx.moveTo(0, -5.2); ctx.quadraticCurveTo(-8.8, -7.8, -15.4, -0.5); ctx.quadraticCurveTo(-6.6, -1.8, 0, -2.0);
        ctx.quadraticCurveTo(6.6, -1.8, 15.4, -0.5); ctx.quadraticCurveTo(8.8, -7.8, 0, -5.2);
      } else {
        ctx.ellipse(0, -4.2, 8.8, 2.9, 0, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    for (let s = -1; s <= 1; s += 2) {
      const ex = s * 4.4, ey = -12.2;
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(ex, ey, 2.5, 1.55, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(ex, ey, 1.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex - 0.4, ey - 0.4, 0.42, 0, Math.PI * 2); ctx.fill();
    }

    ctx.strokeStyle = hairBase; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7.5, -15.5); ctx.quadraticCurveTo(-4.8, -16.4, -2.2, -15.4);
    ctx.moveTo(2.2, -15.4); ctx.quadraticCurveTo(4.8, -16.4, 7.5, -15.5);
    ctx.stroke();

    if (style.monocle) {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.28)'; ctx.strokeStyle = '#facc15'; ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.arc(4.5, -12.2, 4.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)'; ctx.lineWidth = 0.75;
      ctx.beginPath(); ctx.moveTo(8.8, -11); ctx.quadraticCurveTo(11, -2, 8.5, 5); ctx.stroke();
    }

    if (gag === 'sunglasses') {
      ctx.fillStyle = '#090d16';
      roundedRect(ctx, -10, -15.3, 9, 6, 1.5); ctx.fill();
      roundedRect(ctx, 1, -15.3, 9, 6, 1.5); ctx.fill();
      ctx.fillRect(-1.5, -13.6, 3, 1.6);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(-8, -14); ctx.lineTo(-4, -10.5); ctx.moveTo(3, -14); ctx.lineTo(7, -10.5); ctx.stroke();
    } else if (gag === 'clown_nose') {
      const cg = ctx.createRadialGradient(-1.2, -9.6, 0.5, 0, -8.4, 4.5);
      cg.addColorStop(0, '#fca5a5'); cg.addColorStop(0.55, '#ef4444'); cg.addColorStop(1, '#991b1b');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, -8.4, 4.4, 0, Math.PI * 2); ctx.fill();
    }

    if (gag !== 'no_crown') {
      const crownH = style.crown === 'imperial' || style.crown === 'gold_tall' ? 12.8 : 9.8;
      const crG = ctx.createLinearGradient(-12, -20 - crownH, 12, -19);
      crG.addColorStop(0, '#fef9c3'); crG.addColorStop(0.45, '#eab308'); crG.addColorStop(1, '#854d0e');
      ctx.fillStyle = crG; ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(-11, -19.8); ctx.lineTo(-12.2, -20 - crownH);
      ctx.lineTo(-5.6, -20 - crownH * 0.44); ctx.lineTo(0, -20 - crownH - 3.0);
      ctx.lineTo(5.6, -20 - crownH * 0.44); ctx.lineTo(12.2, -20 - crownH);
      ctx.lineTo(11, -19.8); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(0, -21.2, 1.85, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2563eb'; ctx.beginPath(); ctx.arc(-6.2, -21.2, 1.25, 0, Math.PI * 2); ctx.arc(6.2, -21.2, 1.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(0, -20 - crownH - 3.2, 1.35, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawGuillocheRosette(ctx, cx, cy, r, petals, strokeColor, alpha = 0.24) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = strokeColor; ctx.globalAlpha = alpha; ctx.lineWidth = 0.72;
    for (let ring = 0; ring < 2; ring++) {
      const rr = r * (ring === 0 ? 1.0 : 0.76);
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        const rad = rr * (0.76 + 0.24 * Math.cos(a * petals + ring * 1.1));
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath(); ctx.stroke();
    }
    ctx.restore();
  }

  function drawBanknoteWearOverlay(ctx, wearType) {
    if (!wearType) return;
    ctx.save();
    if (wearType === 'torn_corner') {
      ctx.fillStyle = '#0c1218';
      ctx.beginPath();
      ctx.moveTo(191, 110); ctx.lineTo(197, 102); ctx.lineTo(203, 104);
      ctx.lineTo(208, 94); ctx.lineTo(214, 97); ctx.lineTo(220, 85); ctx.lineTo(220, 110);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#f8f4ea'; ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(191, 110); ctx.lineTo(197, 102); ctx.lineTo(203, 104);
      ctx.lineTo(208, 94); ctx.lineTo(214, 97); ctx.lineTo(220, 85);
      ctx.stroke();
    } else if (wearType === 'heavy_crease') {
      const cg = ctx.createLinearGradient(83, 0, 91, 0);
      cg.addColorStop(0, 'rgba(0,0,0,0)'); cg.addColorStop(0.42, 'rgba(20, 14, 8, 0.36)');
      cg.addColorStop(0.56, 'rgba(255, 250, 240, 0.62)'); cg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cg; ctx.fillRect(83, 2, 8, 106);
      ctx.strokeStyle = 'rgba(255, 250, 240, 0.55)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(18, 108); ctx.lineTo(58, 66); ctx.stroke();
      ctx.strokeStyle = 'rgba(20, 14, 8, 0.24)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(19.5, 108); ctx.lineTo(59.5, 66); ctx.stroke();
    } else if (wearType === 'coffee_stain') {
      const sg = ctx.createRadialGradient(48, 76, 4, 48, 76, 22);
      sg.addColorStop(0, 'rgba(120, 62, 18, 0.14)'); sg.addColorStop(0.76, 'rgba(120, 62, 18, 0.24)');
      sg.addColorStop(0.92, 'rgba(92, 42, 10, 0.45)'); sg.addColorStop(1, 'rgba(92, 42, 10, 0)');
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
    paperG.addColorStop(0, colorSpec.bg);
    paperG.addColorStop(0.24, '#faf6ec');
    paperG.addColorStop(0.66, '#f4eee0');
    paperG.addColorStop(1, colorSpec.bg);
    ctx.fillStyle = paperG; roundedRect(ctx, 0, 0, 220, 110, 5); ctx.fill();

    ctx.save();
    roundedRect(ctx, 4, 4, 212, 102, 3); ctx.clip();

    ctx.strokeStyle = colorSpec.bgDark; ctx.globalAlpha = 0.12; ctx.lineWidth = 0.65;
    for (let gy = 26; gy < 102; gy += 6) {
      ctx.beginPath();
      for (let gx = 4; gx <= 166; gx += 12) {
        const wy = gy + Math.sin(gx * 0.08 + gy * 0.1) * 3.2;
        if (gx === 4) ctx.moveTo(gx, wy); else ctx.lineTo(gx, wy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    drawGuillocheRosette(ctx, 116, 61, 42, 14, colorSpec.bgDark, 0.24);
    drawGuillocheRosette(ctx, 36, 74, 19, 8, colorSpec.bgDark, 0.20);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.font = '900 18px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(realSpec.short, 36, 80);

    const rightBarG = ctx.createLinearGradient(166, 0, 220, 110);
    rightBarG.addColorStop(0, colorSpec.bgDark); rightBarG.addColorStop(1, colorSpec.accent);
    ctx.fillStyle = rightBarG; ctx.fillRect(166, 0, 54, 110);

    const holoG = ctx.createLinearGradient(178, 68, 208, 96);
    holoG.addColorStop(0, '#fef08a'); holoG.addColorStop(0.35, '#93c5fd');
    holoG.addColorStop(0.68, '#f472b6'); holoG.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = holoG; ctx.globalAlpha = hasStrip ? 0.82 : 0.20;
    ctx.beginPath(); ctx.arc(193, 82, 12.5, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(193, 82, 9.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#0f172a'; ctx.font = '900 7px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('MC', 193, 84.5);

    const headG = ctx.createLinearGradient(0, 0, 220, 0);
    headG.addColorStop(0, colorSpec.accent); headG.addColorStop(0.62, colorSpec.bgDark); headG.addColorStop(1, colorSpec.accent);
    ctx.fillStyle = headG; ctx.fillRect(0, 0, 220, 19.5);
    ctx.restore();

    if (hasStrip) {
      const stripG = ctx.createLinearGradient(63, 19, 71, 106);
      stripG.addColorStop(0, colorSpec.strip); stripG.addColorStop(0.45, '#ffffff');
      stripG.addColorStop(0.7, colorSpec.strip); stripG.addColorStop(1, '#fef08a');
      ctx.fillStyle = stripG; ctx.globalAlpha = 0.82;
      ctx.fillRect(63.5, 19.5, 5.5, 86.5); ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(15,23,42,0.45)';
      for (let sy = 25; sy < 100; sy += 13) ctx.fillRect(64.5, sy, 3.5, 3.2);
    }

    ctx.strokeStyle = colorSpec.accent; ctx.lineWidth = 2.0; roundedRect(ctx, 2, 2, 216, 106, 4); ctx.stroke();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.48)'; ctx.lineWidth = 0.7; roundedRect(ctx, 4.5, 4.5, 211, 101, 2.5); ctx.stroke();

    ctx.fillStyle = '#fef9c3'; ctx.font = '800 10.2px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`WYDANO PRZEZ ${bankTitle}`, 10, 13.5);

    ctx.fillStyle = 'rgba(255, 251, 240, 0.96)'; ctx.strokeStyle = colorSpec.bgDark; ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.ellipse(116, 61, 31.8, 35.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(116, 61, 29.2, 33.2, 0, 0, Math.PI * 2); ctx.clip();
    drawMecepyKingPortrait(ctx, realSpec.kingStyle, 116, 69, 1.05, portraitGag);
    ctx.restore();

    ctx.fillStyle = colorSpec.accent; ctx.font = '800 6.3px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(realSpec.kingName.toUpperCase(), 116, 102.8);

    ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.font = '800 26px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(realSpec.short, 12, 47);
    ctx.fillStyle = colorSpec.accent;
    ctx.fillText(realSpec.short, 11, 46);
    ctx.font = '800 8.8px "Space Grotesk", sans-serif'; ctx.fillText('ZŁOTYCH', 11, 56.5);

    ctx.fillStyle = '#ffffff'; ctx.font = '800 22px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(realSpec.short, 193, 45);
    ctx.font = '700 8.8px "Space Grotesk", sans-serif'; ctx.fillStyle = '#fef9c3'; ctx.fillText('PLN', 193, 57);

    ctx.fillStyle = hasStrip ? '#991b1b' : 'rgba(153, 27, 27, 0.30)';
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

    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath(); ctx.arc(1.8, 2.5, r + 0.5, 0, Math.PI * 2); ctx.fill();

    const og = ctx.createLinearGradient(-r, -r, r, r);
    og.addColorStop(0, '#ffffff');
    og.addColorStop(0.28, coinSpec.outer);
    og.addColorStop(0.75, coinSpec.rim);
    og.addColorStop(1, coinSpec.outer);
    ctx.fillStyle = og; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = coinSpec.rim; ctx.lineWidth = 1.3; ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)'; ctx.lineWidth = 0.7;
    ctx.setLineDash([1.6, 1.6]);
    ctx.beginPath(); ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);

    const ig = ctx.createRadialGradient(-r * 0.25, -r * 0.25, 1, 0, 0, r * 0.72);
    ig.addColorStop(0, '#ffffff'); ig.addColorStop(0.35, coinSpec.inner); ig.addColorStop(1, coinSpec.rim);
    ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(0, 0, r * 0.69, 0, Math.PI * 2); ctx.fill();

    const fSize = Math.max(8, Math.round(r * 0.68));
    ctx.font = `800 ${fSize}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fillText(coinSpec.short, -0.3, -0.1);
    ctx.fillStyle = '#0f172a'; ctx.fillText(coinSpec.short, 0.4, 0.7);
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
  // 5. SILNIK DYNAMICZNEGO OŚWIETLENIA I SHADERÓW FILMOWYCH (10 EVENTÓW DNIA)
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

  function getSkyPalette(dayRatio, weather, eventId = 'normal') {
    let top, mid, bot, duskFactor;
    if (dayRatio < 0.24) {
      const t = dayRatio / 0.24;
      top = lerpColor('#1b365d', '#2563eb', t); mid = lerpColor('#a36d8d', '#60a5fa', t); bot = lerpColor('#f9b487', '#e0f2fe', t);
      duskFactor = (1 - t) * 0.26;
    } else if (dayRatio < 0.64) {
      const t = (dayRatio - 0.24) / 0.40;
      top = lerpColor('#2563eb', '#1d4ed8', t); mid = lerpColor('#60a5fa', '#7dd3fc', t); bot = lerpColor('#e0f2fe', '#fef3c7', t);
      duskFactor = 0;
    } else if (dayRatio < 0.84) {
      const t = (dayRatio - 0.64) / 0.20;
      top = lerpColor('#1d4ed8', '#1e1b4b', t); mid = lerpColor('#7dd3fc', '#c2410c', t); bot = lerpColor('#fef3c7', '#fb923c', t);
      duskFactor = t * 0.66;
    } else {
      const t = (dayRatio - 0.84) / 0.16;
      top = lerpColor('#1e1b4b', '#050816', t); mid = lerpColor('#c2410c', '#172033', t); bot = lerpColor('#fb923c', '#334155', t);
      duskFactor = 0.66 + t * 0.34;
    }
    if (eventId === 'heatwave' && weather !== 'rain') {
      mid = lerpColor(mid, '#fb923c', 0.24);
      bot = lerpColor(bot, '#fef08a', 0.30);
    } else if (eventId === 'retro_festival' && duskFactor > 0.25) {
      mid = lerpColor(mid, '#9333ea', 0.26);
      bot = lerpColor(bot, '#ec4899', 0.22);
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
    const eventId = (session && session.dayEvent) || 'normal';
    const sky = getSkyPalette(dayRatio, weather, eventId);

    const weatherDim = weather === 'rain' ? 0.30 : (weather === 'cloudy' ? 0.14 : 0);
    const dawnDim = dayRatio < 0.16 ? (1 - dayRatio / 0.16) * 0.24 : 0;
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

    const dawnPeak = weather === 'clear'
      ? Math.max(0, 1 - Math.abs(dayRatio - 0.08) / 0.13)
      : (weather === 'cloudy' ? Math.max(0, 1 - Math.abs(dayRatio - 0.08) / 0.10) * 0.45 : 0);
    const goldenPeak = weather === 'clear'
      ? Math.max(0, 1 - Math.abs(dayRatio - 0.72) / 0.16)
      : (weather === 'cloudy' ? Math.max(0, 1 - Math.abs(dayRatio - 0.72) / 0.12) * 0.35 : 0);
    const middayPeak = weather === 'clear'
      ? Math.max(0, 1 - Math.abs(dayRatio - 0.42) / 0.24)
      : 0;
    const nightFactor = clamp((dayRatio - 0.78) / 0.22, 0, 1);

    // Rozszerzony profil shadera dla wszystkich 10 Eventów Dnia (v3.7/v3.8)
    let eventRgb = null;
    let secondaryRgb = null;
    let eventAlpha = 0;
    let eventVigRgb = '4, 7, 14';
    let bloomBoost = 1.0;

    if (eventId === 'match_day') {
      eventRgb = '249, 115, 22'; eventAlpha = 0.072; eventVigRgb = '28, 12, 6'; bloomBoost = 1.12;
    } else if (eventId === 'payday') {
      eventRgb = '250, 204, 21'; eventAlpha = 0.062; eventVigRgb = '22, 18, 6'; bloomBoost = 1.15;
    } else if (eventId === 'counterfeit_wave') {
      eventRgb = '185, 28, 28'; eventAlpha = 0.068; eventVigRgb = '28, 6, 12';
    } else if (eventId === 'inspection_day') {
      eventRgb = '56, 189, 248'; eventAlpha = 0.062; eventVigRgb = '6, 18, 28';
    } else if (eventId === 'school_rush') {
      eventRgb = '250, 220, 80'; eventAlpha = 0.052; eventVigRgb = '16, 18, 10';
    } else if (eventId === 'heatwave') {
      eventRgb = '251, 113, 80'; secondaryRgb = '253, 224, 71'; eventAlpha = 0.088; eventVigRgb = '32, 14, 8'; bloomBoost = 1.24;
    } else if (eventId === 'retro_festival') {
      eventRgb = '192, 132, 252'; secondaryRgb = '56, 189, 248'; eventAlpha = 0.082; eventVigRgb = '24, 8, 34'; bloomBoost = 1.32;
    } else if (eventId === 'night_shift_change') {
      eventRgb = '234, 179, 8'; secondaryRgb = '148, 163, 184'; eventAlpha = 0.065; eventVigRgb = '18, 14, 8'; bloomBoost = 1.14;
    } else if (eventId === 'lottery_fever') {
      eventRgb = '34, 211, 238'; secondaryRgb = '250, 204, 21'; eventAlpha = 0.066; eventVigRgb = '8, 20, 26'; bloomBoost = 1.22;
    }

    const heatBeamBonus = eventId === 'heatwave' && weather !== 'rain' ? 0.14 : 0;

    return {
      dayRatio, weather, eventId, duskFactor: sky.duskFactor, weatherDim,
      shouldAutoLights, lightsOn, lampPower, naturalDarkness, effectiveDarkness,
      sunBeamAlpha: clamp(Math.max(goldenPeak * 0.34, dawnPeak * 0.22, middayPeak * 0.14) + heatBeamBonus, 0, 0.40),
      dawnTint: clamp(dawnPeak * 0.18, 0, 0.20),
      goldenTint: clamp(goldenPeak * 0.19 + (eventId === 'heatwave' ? 0.06 : 0), 0, 0.24),
      coolTint: weather === 'rain' ? 0.16 : (weather === 'cloudy' ? 0.08 : 0),
      nightTint: clamp(nightFactor * 0.18, 0, 0.20),
      eventRgb,
      secondaryRgb,
      eventAlpha,
      eventVigRgb,
      bloomBoost
    };
  }

  // =========================================================================
  // 6. ŻYWA ULICA ZA OKIENKIEM (3-WARSTWOWA PARALAKSA, ODBICIA, RUCH) I SZYBA
  // =========================================================================
  function drawStreetAndSky(ctx, session, state, time, cameraX) {
    const wr = LAYOUT.windowRect;
    const centerAnchorX = 1200 + SHIFT_X;
    const dayRatio = clamp((session.dayTimeSec || 0) / Math.max(1, session.dayDurationSec || 420), 0, 1);
    const eventId = (session && session.dayEvent) || 'normal';
    const sky = getSkyPalette(dayRatio, session.weather, eventId);
    const pxSky = clamp((cameraX - centerAnchorX) * 0.016, -34, 34);
    const pxFar = clamp((cameraX - centerAnchorX) * 0.032, -60, 60);
    const pxMid = clamp((cameraX - centerAnchorX) * 0.068, -95, 95);

    ctx.save();
    ctx.beginPath(); ctx.rect(wr.x, wr.y, wr.w, wr.h); ctx.clip();

    const sg = ctx.createLinearGradient(0, wr.y, 0, wr.y + wr.h);
    sg.addColorStop(0, sky.top); sg.addColorStop(0.55, sky.mid); sg.addColorStop(1, sky.bot);
    ctx.fillStyle = sg; ctx.fillRect(wr.x, wr.y, wr.w, wr.h);

    // Miękka łuna horyzontu
    const horG = ctx.createLinearGradient(0, wr.y + 110, 0, wr.y + 215);
    horG.addColorStop(0, 'rgba(255, 240, 200, 0)');
    horG.addColorStop(1, sky.duskFactor > 0.45 ? 'rgba(251, 146, 60, 0.24)' : 'rgba(255, 251, 235, 0.20)');
    ctx.fillStyle = horG; ctx.fillRect(wr.x, wr.y + 110, wr.w, 105);

    if (sky.duskFactor > 0.50 && session.weather !== 'rain') {
      const starA = (sky.duskFactor - 0.50) / 0.50;
      for (let i = 0; i < 40; i++) {
        const sx = wr.x + ((i * 73 + 19) % wr.w);
        const sy = wr.y + ((i * 41 + 11) % 96);
        const tw = 0.42 + 0.58 * Math.sin(time * 2.3 + i * 1.4);
        ctx.fillStyle = `rgba(255, 250, 235, ${(starA * tw * 0.90).toFixed(2)})`;
        ctx.fillRect(sx, sy, (i % 4 === 0) ? 2.2 : 1.5, (i % 4 === 0) ? 2.2 : 1.5);
      }
    }

    if (session.weather !== 'rain') {
      const orbX = wr.x + 82 + dayRatio * (wr.w - 156) - pxFar * 0.45;
      const orbY = wr.y + 78 - Math.sin(dayRatio * Math.PI) * 46;
      const isNight = dayRatio > 0.86;
      const og = ctx.createRadialGradient(orbX, orbY, 4, orbX, orbY, isNight ? 48 : 88);
      og.addColorStop(0, isNight ? '#fef9c3' : '#fffbeb');
      og.addColorStop(0.30, isNight ? 'rgba(186,230,253,0.44)' : 'rgba(251,191,36,0.52)');
      og.addColorStop(0.65, isNight ? 'rgba(147,197,253,0.12)' : 'rgba(251,146,60,0.16)');
      og.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = og; ctx.beginPath(); ctx.arc(orbX, orbY, isNight ? 48 : 88, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = isNight ? '#fef9c3' : '#fef08a';
      ctx.beginPath(); ctx.arc(orbX, orbY, isNight ? 10 : 14.5, 0, Math.PI * 2); ctx.fill();
    }

    // Chmury z miękkim podświetleniem krawędzi
    for (let c = 0; c < 5; c++) {
      const cw = 84 + (c % 3) * 36;
      const cx = wr.x + (((c * 155 + time * (5.5 + c * 1.6) - pxFar) % (wr.w + cw * 2)) + (wr.w + cw * 2)) % (wr.w + cw * 2) - cw;
      const cy = wr.y + 22 + (c % 3) * 20;
      ctx.fillStyle = session.weather === 'rain' ? 'rgba(30, 41, 59, 0.64)' : (sky.duskFactor > 0.45 ? 'rgba(254, 215, 170, 0.28)' : 'rgba(248, 250, 252, 0.36)');
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw * 0.5, 13, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cw * 0.24, cy + 4, cw * 0.34, 11, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - cw * 0.22, cy + 3, cw * 0.28, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Przelatujące sylwetki ptaków w pogodny dzień
    if (session.weather === 'clear' && dayRatio > 0.12 && dayRatio < 0.78) {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.42)'; ctx.lineWidth = 1.2;
      for (let b = 0; b < 3; b++) {
        const bx = wr.x + (((time * (18 + b * 4) + b * 190) % (wr.w + 80)) - 40);
        const by = wr.y + 34 + b * 12 + Math.sin(time * 2.4 + b * 1.7) * 5;
        const flap = Math.sin(time * 9 + b * 2) * 3.2;
        ctx.beginPath();
        ctx.moveTo(bx - 5, by - flap); ctx.quadraticCurveTo(bx - 2, by - 2, bx, by);
        ctx.quadraticCurveTo(bx + 2, by - 2, bx + 5, by - flap);
        ctx.stroke();
      }
    }

    // Warstwa 3 (najdalsza): mglista panorama miasta i dźwig na horyzoncie
    ctx.fillStyle = lerpColor('rgba(100, 116, 139, 0.38)', 'rgba(15, 23, 42, 0.58)', sky.duskFactor);
    const skyBlocks = [[18, 128, 44], [76, 114, 52], [298, 108, 66], [386, 120, 48], [462, 112, 56]];
    for (let i = 0; i < skyBlocks.length; i++) {
      const [bx, by, bw] = skyBlocks[i];
      ctx.fillRect(wr.x + bx - pxSky, wr.y + by, bw, 86);
    }

    const blkLeft = wr.x + 26 - pxFar, blkTop = wr.y + 52, blkW = 290, blkH = 158;
    const blkG = ctx.createLinearGradient(blkLeft, blkTop, blkLeft + blkW, blkTop + blkH);
    blkG.addColorStop(0, lerpColor('#9ca8b6', '#2e384b', sky.duskFactor));
    blkG.addColorStop(1, lerpColor('#7b8796', '#1e2636', sky.duskFactor));
    ctx.fillStyle = blkG; ctx.fillRect(blkLeft, blkTop, blkW, blkH);
    ctx.fillStyle = lerpColor('#667282', '#171e2b', sky.duskFactor); ctx.fillRect(blkLeft + blkW, blkTop + 4, 28, blkH - 4);
    ctx.fillStyle = lerpColor('#525e6d', '#111827', sky.duskFactor); ctx.fillRect(blkLeft - 2, blkTop - 4, blkW + 32, 5);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)'; ctx.lineWidth = 0.8;
    for (let fy = blkTop + 31; fy < blkTop + blkH; fy += 31) {
      ctx.beginPath(); ctx.moveTo(blkLeft, fy); ctx.lineTo(blkLeft + blkW, fy); ctx.stroke();
    }
    ctx.strokeStyle = lerpColor('#334155', '#0f172a', sky.duskFactor); ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(blkLeft + 44, blkTop - 4); ctx.lineTo(blkLeft + 44, blkTop - 22);
    ctx.moveTo(blkLeft + 36, blkTop - 16); ctx.lineTo(blkLeft + 52, blkTop - 16);
    ctx.moveTo(blkLeft + 258, blkTop - 4); ctx.lineTo(blkLeft + 258, blkTop - 20);
    ctx.stroke();
    if (sky.duskFactor > 0.42 && Math.sin(time * 3.2) > 0) {
      ctx.fillStyle = '#ef4444'; ctx.shadowColor = '#ef4444'; ctx.shadowBlur = 7;
      ctx.beginPath(); ctx.arc(blkLeft + 258, blkTop - 21, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }

    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 7; col++) {
        const ox = blkLeft + 11 + col * 39, oy = blkTop + 10 + row * 31;
        const seed = (row * 13 + col * 7) % 11;
        const lit = sky.duskFactor > 0.34 && ((seed + session.day) % 3 !== 0);
        if (lit) {
          ctx.fillStyle = 'rgba(253, 224, 71, 0.16)';
          ctx.fillRect(ox - 2.5, oy - 2, 27, 18);
        }
        ctx.fillStyle = lit ? (seed % 2 === 0 ? '#fde68a' : '#fed7aa') : lerpColor('#334155', '#111827', sky.duskFactor);
        ctx.fillRect(ox, oy, 22, 14);
        ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 0.8; ctx.strokeRect(ox, oy, 22, 14);
        ctx.beginPath(); ctx.moveTo(ox + 11, oy); ctx.lineTo(ox + 11, oy + 14); ctx.stroke();
        if ((row + col) % 2 === 0) {
          ctx.fillStyle = lerpColor('#b4bcc6', '#334155', sky.duskFactor);
          ctx.fillRect(ox - 2, oy + 12, 26, 6);
          ctx.strokeStyle = 'rgba(15,23,42,0.35)'; ctx.lineWidth = 0.7; ctx.strokeRect(ox - 2, oy + 12, 26, 6);
        }
      }
    }

    const p2x = wr.x + 372 - pxFar, p2y = wr.y + 84;
    ctx.fillStyle = lerpColor('#ad9c84', '#2d2936', sky.duskFactor); ctx.fillRect(p2x, p2y, 178, 126);
    ctx.fillStyle = lerpColor('#786a56', '#1c1926', sky.duskFactor); ctx.fillRect(p2x - 2, p2y - 3, 182, 4);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        const lit = sky.duskFactor > 0.38 && ((r + c + session.day) % 2 === 0);
        if (lit) {
          ctx.fillStyle = 'rgba(254, 215, 170, 0.16)';
          ctx.fillRect(p2x + 12 + c * 38, p2y + 12 + r * 30, 26, 19);
        }
        ctx.fillStyle = lit ? '#fed7aa' : '#1e293b';
        ctx.fillRect(p2x + 14 + c * 38, p2y + 14 + r * 30, 22, 15);
        ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 0.7;
        ctx.strokeRect(p2x + 14 + c * 38, p2y + 14 + r * 30, 22, 15);
      }
    }

    const drawTree = (tx, ty, rad) => {
      const sway = Math.sin(time * 1.6 + tx * 0.05) * 2.5;
      ctx.fillStyle = lerpColor('#4a321d', '#1c1512', sky.duskFactor); ctx.fillRect(tx - 4.5, ty - 28, 9, 34);
      ctx.fillStyle = lerpColor('#1d3d22', '#0a1810', sky.duskFactor);
      ctx.beginPath(); ctx.arc(tx + sway, ty - 41, rad, 0, Math.PI * 2);
      ctx.arc(tx - rad * 0.56 + sway * 0.7, ty - 33, rad * 0.74, 0, Math.PI * 2);
      ctx.arc(tx + rad * 0.58 + sway * 0.8, ty - 34, rad * 0.72, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = lerpColor('#2d5f34', '#132a1c', sky.duskFactor);
      ctx.beginPath(); ctx.arc(tx - rad * 0.2 + sway, ty - 45, rad * 0.65, 0, Math.PI * 2); ctx.fill();
    };
    drawTree(wr.x + 42 - pxMid, wr.y + 216, 28);
    drawTree(wr.x + 356 - pxMid, wr.y + 214, 24);
    drawTree(wr.x + 536 - pxMid, wr.y + 218, 30);

    const roadY = wr.y + 204;
    const roadG = ctx.createLinearGradient(0, roadY, 0, roadY + 34);
    roadG.addColorStop(0, lerpColor('#4b5563', '#19202c', sky.duskFactor));
    roadG.addColorStop(1, lerpColor('#374151', '#111827', sky.duskFactor));
    ctx.fillStyle = roadG; ctx.fillRect(wr.x, roadY, wr.w, 34);

    // Mokry połysk asfaltu w deszczu
    if (session.weather === 'rain') {
      const wetG = ctx.createLinearGradient(0, roadY, 0, roadY + 34);
      wetG.addColorStop(0, 'rgba(148, 163, 184, 0.16)');
      wetG.addColorStop(0.5, 'rgba(56, 189, 248, 0.10)');
      wetG.addColorStop(1, 'rgba(15, 23, 42, 0.12)');
      ctx.fillStyle = wetG; ctx.fillRect(wr.x, roadY, wr.w, 34);
    }

    ctx.fillStyle = 'rgba(241, 245, 249, 0.52)';
    for (let rx = wr.x - 10; rx < wr.x + wr.w + 30; rx += 46) ctx.fillRect(rx - (pxMid % 46), roadY + 15, 22, 3);

    const vehicleCycle = (time * 54) % 1500;
    if (vehicleCycle < 760) {
      const vx = wr.x - 140 + vehicleCycle;
      const isBus = Math.floor((time * 54) / 1500) % 3 === 0;
      const headOn = sky.duskFactor > 0.34 || session.weather === 'rain';

      if (headOn) {
        const beamX = isBus ? vx + 112 : vx + 52;
        const beamY = isBus ? roadY + 1 : roadY + 2;
        const hlG = ctx.createLinearGradient(beamX, beamY, beamX + 82, beamY + 12);
        hlG.addColorStop(0, 'rgba(254, 249, 195, 0.58)');
        hlG.addColorStop(1, 'rgba(254, 249, 195, 0)');
        ctx.fillStyle = hlG;
        ctx.beginPath();
        ctx.moveTo(beamX, beamY - 4); ctx.lineTo(beamX + 82, beamY - 12);
        ctx.lineTo(beamX + 82, beamY + 16); ctx.lineTo(beamX, beamY + 6);
        ctx.closePath(); ctx.fill();
        if (session.weather === 'rain') {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
          ctx.beginPath(); ctx.ellipse(vx - 10, roadY + 14, 18, 4, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(254, 249, 195, 0.26)';
          ctx.beginPath(); ctx.ellipse(beamX + 26, roadY + 14, 24, 4.5, 0, 0, Math.PI * 2); ctx.fill();
        }
      }

      if (isBus) {
        ctx.fillStyle = 'rgba(0,0,0,0.34)'; ctx.fillRect(vx + 6, roadY + 7, 102, 5);
        ctx.fillStyle = '#b91c1c'; roundedRect(ctx, vx, roadY - 27, 114, 35, 4); ctx.fill();
        ctx.fillStyle = '#fef3c7'; ctx.fillRect(vx + 2, roadY - 25, 110, 15.5);
        ctx.fillStyle = headOn ? '#fde68a' : '#1e293b';
        for (let wx = 8; wx < 98; wx += 22) ctx.fillRect(vx + wx, roadY - 23, 16, 11.5);
        ctx.fillStyle = '#090d16';
        ctx.beginPath(); ctx.arc(vx + 24, roadY + 8, 7.2, 0, Math.PI * 2); ctx.arc(vx + 88, roadY + 8, 7.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath(); ctx.arc(vx + 24, roadY + 8, 3.2, 0, Math.PI * 2); ctx.arc(vx + 88, roadY + 8, 3.2, 0, Math.PI * 2); ctx.fill();
        if (headOn) {
          ctx.fillStyle = '#ef4444'; ctx.fillRect(vx, roadY - 4, 3, 5);
          ctx.fillStyle = '#fef9c3'; ctx.fillRect(vx + 111, roadY - 4, 3.5, 5);
        }
      } else {
        const carCols = ['#0284c7', '#d97706', '#e2e8f0', '#16a34a'];
        const cc = carCols[Math.floor((time * 54) / 1500) % carCols.length];
        ctx.fillStyle = 'rgba(0,0,0,0.34)'; ctx.fillRect(vx + 4, roadY + 5, 46, 4);
        ctx.fillStyle = cc; roundedRect(ctx, vx, roadY - 12, 54, 18, 4); ctx.fill();
        ctx.beginPath(); ctx.moveTo(vx + 10, roadY - 12); ctx.lineTo(vx + 17, roadY - 22); ctx.lineTo(vx + 39, roadY - 22); ctx.lineTo(vx + 45, roadY - 12); ctx.closePath(); ctx.fill();
        ctx.fillStyle = headOn ? '#93c5fd' : '#1e293b';
        ctx.beginPath(); ctx.moveTo(vx + 14, roadY - 12); ctx.lineTo(vx + 19, roadY - 19.5); ctx.lineTo(vx + 37, roadY - 19.5); ctx.lineTo(vx + 41, roadY - 12); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#090d16';
        ctx.beginPath(); ctx.arc(vx + 12, roadY + 6, 5.6, 0, Math.PI * 2); ctx.arc(vx + 42, roadY + 6, 5.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath(); ctx.arc(vx + 12, roadY + 6, 2.3, 0, Math.PI * 2); ctx.arc(vx + 42, roadY + 6, 2.3, 0, Math.PI * 2); ctx.fill();
        if (headOn) {
          ctx.fillStyle = '#ef4444'; ctx.fillRect(vx, roadY - 6, 2.6, 4);
          ctx.fillStyle = '#fef9c3'; ctx.fillRect(vx + 51.5, roadY - 6, 3, 4);
        }
      }
    }

    const stopX = wr.x + 412 - pxMid;
    ctx.fillStyle = '#334155'; ctx.fillRect(stopX, roadY - 54, 4, 60);
    ctx.fillStyle = '#dc2626'; roundedRect(ctx, stopX - 10, roadY - 60, 24, 21, 3); ctx.fill();
    ctx.fillStyle = '#facc15'; ctx.fillRect(stopX - 7, roadY - 56, 18, 13);
    ctx.fillStyle = '#0f172a'; ctx.font = '800 8px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('BUS', stopX + 2, roadY - 47);
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(stopX - 4, roadY - 34, 12, 14);
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 0.8; ctx.strokeRect(stopX - 4, roadY - 34, 12, 14);

    ctx.fillStyle = lerpColor('#64748b', '#1e293b', sky.duskFactor); ctx.fillRect(wr.x, roadY + 32, wr.w, 4);
    ctx.fillStyle = lerpColor('#94a3b8', '#334155', sky.duskFactor);
    ctx.fillRect(wr.x, roadY + 36, wr.w, wr.y + wr.h - (roadY + 36));
    ctx.strokeStyle = 'rgba(15,23,42,0.16)'; ctx.lineWidth = 0.9;
    for (let sx = wr.x - 10; sx < wr.x + wr.w + 30; sx += 36) {
      ctx.beginPath(); ctx.moveTo(sx - (pxMid % 36), roadY + 36); ctx.lineTo(sx - (pxMid % 36) - 8, wr.y + wr.h); ctx.stroke();
    }

    const lampXs = [wr.x + 126 - pxMid, wr.x + 470 - pxMid];
    for (let i = 0; i < lampXs.length; i++) {
      const lx = lampXs[i];
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(lx, roadY + 32); ctx.lineTo(lx, wr.y + 38); ctx.lineTo(lx + 16, wr.y + 38); ctx.stroke();
      ctx.fillStyle = '#475569'; roundedRect(ctx, lx + 10, wr.y + 35, 13, 5, 2); ctx.fill();
      if (sky.duskFactor > 0.36) {
        const lg = ctx.createRadialGradient(lx + 16, wr.y + 42, 3, lx + 16, wr.y + 56, 94);
        lg.addColorStop(0, `rgba(253, 224, 71, ${(0.52 * sky.duskFactor).toFixed(2)})`);
        lg.addColorStop(0.5, `rgba(251, 191, 36, ${(0.18 * sky.duskFactor).toFixed(2)})`);
        lg.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx + 16, wr.y + 56, 94, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef9c3'; ctx.fillRect(lx + 12, wr.y + 39, 9, 2.5);
        if (session.weather === 'rain') {
          ctx.fillStyle = `rgba(253, 224, 71, ${(0.22 * sky.duskFactor).toFixed(2)})`;
          ctx.beginPath(); ctx.ellipse(lx + 16, roadY + 20, 30, 5.5, 0, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    if (session.weather === 'rain') {
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.32)'; ctx.lineWidth = 1;
      for (let i = 0; i < 46; i++) {
        const rx = wr.x + ((i * 53 + time * 110) % wr.w);
        const ry = wr.y + ((i * 37 + time * 320) % wr.h);
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 4, ry + 13); ctx.stroke();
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
      const ledGlow = ctx.createLinearGradient(0, wr.y, 0, wr.y + 72);
      ledGlow.addColorStop(0, 'rgba(56, 189, 248, 0.34)'); ledGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = ledGlow; ctx.fillRect(wr.x, wr.y, wr.w, 72);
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

    ctx.fillStyle = hasHydro ? 'rgba(186, 230, 253, 0.09)' : 'rgba(186, 230, 253, 0.055)';
    ctx.fillRect(wr.x, wr.y, wr.w, glassH);

    // Miękkie zaparowanie narożników szyby w deszczu lub o świcie
    const dayRatio = clamp((session.dayTimeSec || 0) / Math.max(1, session.dayDurationSec || 420), 0, 1);
    const condAlpha = (session.weather === 'rain' ? 0.16 : (dayRatio < 0.14 ? 0.10 : 0)) * (hasHydro ? 0.35 : 1.0);
    if (condAlpha > 0.01) {
      [[wr.x, wr.y], [wr.x + wr.w, wr.y]].forEach(([cx, cy]) => {
        const fg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 88);
        fg.addColorStop(0, `rgba(224, 242, 254, ${condAlpha.toFixed(2)})`);
        fg.addColorStop(1, 'rgba(224, 242, 254, 0)');
        ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(cx, cy, 88, 0, Math.PI * 2); ctx.fill();
      });
    }

    ctx.fillStyle = hasHydro ? 'rgba(224, 242, 254, 0.17)' : 'rgba(255, 255, 255, 0.11)';
    ctx.beginPath();
    ctx.moveTo(wr.x + 36, wr.y); ctx.lineTo(wr.x + 118, wr.y);
    ctx.lineTo(wr.x + 42, wr.y + glassH); ctx.lineTo(wr.x - 16, wr.y + glassH); ctx.closePath(); ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
    ctx.beginPath();
    ctx.moveTo(wr.x + 148, wr.y); ctx.lineTo(wr.x + 174, wr.y);
    ctx.lineTo(wr.x + 98, wr.y + glassH); ctx.lineTo(wr.x + 72, wr.y + glassH); ctx.closePath(); ctx.fill();

    const dirt = clamp(Number(session.windowDirt) || 0, 0, 1);
    if (dirt > 0.04) {
      for (let i = 0; i < 11; i++) {
        const dx = wr.x + 44 + ((i * 63) % (wr.w - 88));
        const dy = wr.y + 20 + ((i * 47) % (glassH - 36));
        const r = 18 + (i % 3) * 14;
        const dg = ctx.createRadialGradient(dx, dy, 2, dx, dy, r);
        dg.addColorStop(0, `rgba(92, 76, 54, ${(dirt * 0.44).toFixed(2)})`);
        dg.addColorStop(1, 'rgba(92, 76, 54, 0)');
        ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
      }
    }

    if (session.weather === 'rain') {
      ctx.strokeStyle = hasHydro ? 'rgba(224, 242, 254, 0.30)' : 'rgba(224, 242, 254, 0.48)';
      ctx.lineWidth = 1.1;
      const dropCount = hasHydro ? 18 : 34;
      for (let i = 0; i < dropCount; i++) {
        const rx = wr.x + ((i * 47 + 13) % wr.w);
        const ry = wr.y + (((time * ((hasHydro ? 52 : 26) + (i % 4) * 12) + i * 37) % (glassH + 20)) - 10);
        ctx.beginPath(); ctx.moveTo(rx, ry - (hasHydro ? 6 : 12)); ctx.lineTo(rx, ry); ctx.stroke();
        ctx.fillStyle = 'rgba(224, 242, 254, 0.65)';
        ctx.beginPath(); ctx.arc(rx, ry, hasHydro ? 1.4 : 2.0, 0, Math.PI * 2); ctx.fill();
      }
      // Delikatne rozpryski kropel na dolnej krawędzi szyby
      for (let s = 0; s < 6; s++) {
        const phase = (time * 3.4 + s * 0.7) % 1;
        const sx = wr.x + 48 + ((s * 97) % (wr.w - 96));
        const rad = phase * 5.5;
        ctx.strokeStyle = `rgba(224, 242, 254, ${((1 - phase) * 0.45).toFixed(2)})`;
        ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.arc(sx, wr.y + glassH - 4, rad, Math.PI, Math.PI * 2); ctx.stroke();
      }
    }

    ctx.save();
    ctx.translate(wr.x + 14, wr.y + 12);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.94)'; roundedRect(ctx, 0, 0, 80, 34, 4); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '800 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('18+ STOP', 40, 15.5); ctx.font = '700 6.5px Inter, sans-serif'; ctx.fillText('ALKOHOL I TYTOŃ', 40, 26.5);
    ctx.restore();

    ctx.save();
    ctx.translate(wr.x + wr.w - 98, wr.y + 12);
    ctx.fillStyle = 'rgba(14, 116, 144, 0.92)'; roundedRect(ctx, 0, 0, 84, 34, 4); ctx.fill();
    ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = '#fef08a'; ctx.font = '800 8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PŁATNOŚĆ KARTĄ', 42, 14.5); ctx.fillStyle = '#e0f2fe'; ctx.font = '700 7px Inter, sans-serif';
    ctx.fillText(hasHydro ? 'HYDRO-SZKŁO PRO' : 'BANK MECEPY PLN', 42, 26);
    ctx.restore();

    if (session && session.hitOfDayProdId) {
      const hitProd = (P() && P().getProductById(session.hitOfDayProdId)) || (D() && D().PRODUCT_MAP.get(session.hitOfDayProdId));
      if (hitProd) {
        const hitPriceGr = typeof D().getEffectiveProductPriceGr === 'function'
          ? D().getEffectiveProductPriceGr(session, hitProd)
          : hitProd.priceGr;
        ctx.save();
        ctx.translate(wr.x + wr.w - 58, wr.y + glassH - 36);
        ctx.rotate(0.05);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
        roundedRect(ctx, -40, -24, 84, 46, 3); ctx.fill();
        const noteG = ctx.createLinearGradient(-42, -26, 42, 20);
        noteG.addColorStop(0, '#fef9c3'); noteG.addColorStop(0.6, '#fde047'); noteG.addColorStop(1, '#eab308');
        ctx.fillStyle = noteG;
        roundedRect(ctx, -42, -26, 84, 46, 3); ctx.fill();
        ctx.strokeStyle = '#a16207'; ctx.lineWidth = 1.1; ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
        ctx.fillRect(-14, -31, 28, 9);
        ctx.fillStyle = '#dc2626'; ctx.font = '900 7.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('★ HIT DNIA ★', 0, -14);
        ctx.fillStyle = '#0f172a'; ctx.font = '800 7.6px Inter, sans-serif';
        ctx.fillText(hitProd.shortName.slice(0, 12), 0, -1.5);
        ctx.fillStyle = '#15803d'; ctx.font = '900 9px "Space Grotesk", monospace';
        ctx.fillText(D().formatPln(hitPriceGr), 0, 12.5);
        ctx.restore();
      }
    }

    const edgeG = ctx.createLinearGradient(0, wr.y + glassH - 5, 0, wr.y + glassH);
    edgeG.addColorStop(0, 'rgba(224,242,254,0.78)'); edgeG.addColorStop(1, 'rgba(56,189,248,0.48)');
    ctx.fillStyle = edgeG; ctx.fillRect(wr.x, wr.y + glassH - 4.5, wr.w, 4.5);
    ctx.restore();

    if (session.shutterJammed) {
      const shH = 122;
      ctx.save();
      const shG = ctx.createLinearGradient(0, wr.y, 0, wr.y + shH);
      shG.addColorStop(0, '#475569'); shG.addColorStop(0.5, '#334155'); shG.addColorStop(1, '#1e293b');
      ctx.fillStyle = shG; ctx.fillRect(wr.x, wr.y, wr.w, shH);
      for (let sy = wr.y + 10; sy < wr.y + shH - 4; sy += 12) {
        ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.fillRect(wr.x, sy, wr.w, 2.2);
        ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(wr.x, sy + 2.2, wr.w, 1.2);
      }
      ctx.fillStyle = '#0f172a'; ctx.fillRect(wr.x, wr.y + shH - 6, wr.w, 6);

      const hRect = LAYOUT.shutterHandle;
      ctx.fillStyle = `rgba(245, 158, 11, ${(0.72 + 0.28 * Math.sin(time * 6)).toFixed(2)})`;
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
    ctx.strokeStyle = '#07140e'; ctx.lineWidth = 2.6; ctx.strokeRect(wr.x, wr.y, wr.w, wr.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1;
    ctx.strokeRect(wr.x - frameW + 1, wr.y - frameW + 1, wr.w + frameW * 2 - 2, wr.h + frameW - 2);
    const rivets = [[wr.x - 7, wr.y - 7], [wr.x + wr.w + 7, wr.y - 7], [wr.x - 7, wr.y + wr.h - 14], [wr.x + wr.w + 7, wr.y + wr.h - 14]];
    rivets.forEach(([rx, ry]) => {
      ctx.fillStyle = '#091a12'; ctx.beginPath(); ctx.arc(rx + 0.6, ry + 0.6, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#94a3b8'; ctx.beginPath(); ctx.arc(rx, ry, 2.1, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  }

  // =========================================================================
  // 7. SUFIT ZE ŚWIETLÓWKAMI, WŁĄCZNIK PRL, KOLUMNY HI-FI I 12 OZDOB WYSTROJU
  // =========================================================================
  function drawFluorescentCeiling(ctx, session, state, lighting, time) {
    const cg = ctx.createLinearGradient(0, 0, 0, LAYOUT.ceilingH);
    cg.addColorStop(0, '#0d131a');
    cg.addColorStop(0.68, '#1b2632');
    cg.addColorStop(0.94, '#293747');
    cg.addColorStop(1, '#111820');
    ctx.fillStyle = cg;
    ctx.fillRect(0, 0, WORLD_W, LAYOUT.ceilingH);

    // Miękki cień kontaktowy na styku sufitu ze ścianą
    const ceilAO = ctx.createLinearGradient(0, LAYOUT.ceilingH, 0, LAYOUT.ceilingH + 22);
    ceilAO.addColorStop(0, 'rgba(4, 7, 12, 0.42)');
    ceilAO.addColorStop(1, 'rgba(4, 7, 12, 0)');
    ctx.fillStyle = ceilAO;
    ctx.fillRect(0, LAYOUT.ceilingH, WORLD_W, 22);

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.lineWidth = 1.2;
    for (let cx = 220; cx < WORLD_W; cx += 340) {
      ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, LAYOUT.ceilingH - 3); ctx.stroke();
    }
    ctx.fillStyle = '#070b10';
    ctx.fillRect(0, LAYOUT.ceilingH - 3, WORLD_W, 3);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(0, LAYOUT.ceilingH - 4.2, WORLD_W, 1.2);

    const lampPow = lighting ? lighting.lampPower : 1;
    const lamps = [340, 1030, 1860, 2670, 3380, 4016];

    for (let i = 0; i < lamps.length; i++) {
      const lx = lamps[i];

      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      roundedRect(ctx, lx - 151, 13, 302, 18, 4); ctx.fill();

      const fixG = ctx.createLinearGradient(lx, 10, lx, 28);
      fixG.addColorStop(0, '#475569'); fixG.addColorStop(0.5, '#334155'); fixG.addColorStop(1, '#1e293b');
      ctx.fillStyle = fixG;
      roundedRect(ctx, lx - 148, 10, 296, 17, 3.5); ctx.fill();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.4; ctx.stroke();

      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(lx - 134, 21, 268, 4);
      ctx.fillStyle = '#1e293b';
      roundedRect(ctx, lx - 142, 20, 10, 15, 2); ctx.fill();
      roundedRect(ctx, lx + 132, 20, 10, 15, 2); ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.fillRect(lx - 138, 22, 2, 10); ctx.fillRect(lx + 136, 22, 2, 10);

      if (lampPow > 0.03) {
        const tubeAlpha = clamp(0.30 + lampPow * 0.70, 0, 1);

        ctx.save();
        ctx.fillStyle = `rgba(254, 240, 138, ${(0.55 * lampPow).toFixed(2)})`;
        ctx.fillRect(lx - 133, 24.5, 9, 8.5);
        ctx.fillRect(lx + 124, 24.5, 9, 8.5);

        ctx.fillStyle = `rgba(244, 253, 255, ${tubeAlpha.toFixed(2)})`;
        ctx.shadowColor = '#bae6fd';
        ctx.shadowBlur = 18 * lampPow;
        roundedRect(ctx, lx - 132, 24, 264, 9.2, 4.2); ctx.fill();
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.95 * lampPow).toFixed(2)})`;
        roundedRect(ctx, lx - 126, 26.2, 252, 4, 2); ctx.fill();
        ctx.restore();

        // Podwójny stożek wolumetryczny (miękki szeroki + wyraźny rdzeń)
        const coneBoost = 0.17 + (lighting ? lighting.naturalDarkness * 0.26 : 0.08);
        const lg = ctx.createRadialGradient(lx, 30, 18, lx, 176, 385);
        lg.addColorStop(0, `rgba(235, 250, 255, ${(coneBoost * lampPow).toFixed(3)})`);
        lg.addColorStop(0.48, `rgba(254, 249, 195, ${(coneBoost * 0.45 * lampPow).toFixed(3)})`);
        lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(lx - 144, 30); ctx.lineTo(lx + 144, 30);
        ctx.lineTo(lx + 410, 448); ctx.lineTo(lx - 410, 448);
        ctx.closePath(); ctx.fill();

        const innerG = ctx.createLinearGradient(0, 32, 0, 290);
        innerG.addColorStop(0, `rgba(240, 252, 255, ${(0.12 * lampPow).toFixed(3)})`);
        innerG.addColorStop(1, 'rgba(240, 252, 255, 0)');
        ctx.fillStyle = innerG;
        ctx.beginPath();
        ctx.moveTo(lx - 124, 32); ctx.lineTo(lx + 124, 32);
        ctx.lineTo(lx + 210, 290); ctx.lineTo(lx - 210, 290);
        ctx.closePath(); ctx.fill();
      } else {
        const offG = ctx.createLinearGradient(0, 24, 0, 33.2);
        offG.addColorStop(0, '#94a3b8'); offG.addColorStop(0.42, '#e2e8f0'); offG.addColorStop(1, '#475569');
        ctx.fillStyle = offG;
        roundedRect(ctx, lx - 132, 24, 264, 9.2, 4.2); ctx.fill();
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)'; ctx.lineWidth = 0.9; ctx.stroke();
      }
    }

    if (D().hasUpgrade(session, 'eq_led_sign')) {
      const sx = 1042 + SHIFT_X;
      const duskBoost = 1 + (lighting ? lighting.naturalDarkness * 0.75 : 0);
      const pulse = 0.92 + 0.08 * Math.sin(time * 4.5);

      ctx.save();
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx + 24, 0); ctx.lineTo(sx + 24, 9);
      ctx.moveTo(sx + 292, 0); ctx.lineTo(sx + 292, 9);
      ctx.stroke();

      ctx.fillStyle = 'rgba(0,0,0,0.55)'; roundedRect(ctx, sx + 3, 12, 316, 32, 6); ctx.fill();
      ctx.fillStyle = '#070b14'; roundedRect(ctx, sx, 8, 316, 32, 6); ctx.fill();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.2;
      ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 12 * duskBoost * pulse; ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
      for (let dx = sx + 8; dx < sx + 310; dx += 8) ctx.fillRect(dx, 12, 1.5, 24);

      ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 14 * duskBoost * pulse;
      ctx.fillStyle = '#e0f2fe';
      ctx.font = '800 15px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('★  KIOSK MECEPY · 24H  ★', sx + 158, 29.5);
      ctx.restore();
    }
  }

  function drawLightSwitchPRL(ctx, session, state, lighting, time) {
    const sw = LAYOUT.lightSwitchRect;
    const isHovered = state && state.hoverZone === 'light_switch';
    const isOn = Boolean(lighting && lighting.lightsOn);
    const isAuto = session.lightsOverride === null || session.lightsOverride === undefined;

    ctx.save();
    const pipeG = ctx.createLinearGradient(sw.x + sw.w * 0.5 - 3, 0, sw.x + sw.w * 0.5 + 3, 0);
    pipeG.addColorStop(0, '#0f172a'); pipeG.addColorStop(0.45, '#475569'); pipeG.addColorStop(1, '#090d16');
    ctx.fillStyle = pipeG;
    ctx.fillRect(sw.x + sw.w * 0.5 - 3.2, LAYOUT.ceilingH, 6.4, sw.y - LAYOUT.ceilingH + 4);
    ctx.fillStyle = '#94a3b8';
    [LAYOUT.ceilingH + 42, LAYOUT.ceilingH + 114, sw.y - 26].forEach((cy) => {
      roundedRect(ctx, sw.x + sw.w * 0.5 - 6, cy, 12, 4, 1.5); ctx.fill();
    });

    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    roundedRect(ctx, sw.x + 3.5, sw.y + 4.5, sw.w, sw.h - 14, 6); ctx.fill();

    const boxG = ctx.createLinearGradient(sw.x, sw.y, sw.x + sw.w, sw.y + sw.h - 14);
    boxG.addColorStop(0, '#f3efe4'); boxG.addColorStop(0.48, '#d7ceb8'); boxG.addColorStop(1, '#9c9078');
    ctx.fillStyle = boxG;
    roundedRect(ctx, sw.x, sw.y, sw.w, sw.h - 14, 6); ctx.fill();
    ctx.strokeStyle = isHovered ? '#fde047' : '#3f3629';
    ctx.lineWidth = isHovered ? 2.2 : 1.5; ctx.stroke();

    const kx = sw.x + 10.5, ky = sw.y + 11, kw = sw.w - 21, kh = 33;
    ctx.fillStyle = '#29221a';
    roundedRect(ctx, kx - 2, ky - 2, kw + 4, kh + 4, 3.5); ctx.fill();

    const keyG = ctx.createLinearGradient(kx, ky, kx, ky + kh);
    if (isOn) {
      keyG.addColorStop(0, '#fffdf5'); keyG.addColorStop(0.55, '#e2d9c4'); keyG.addColorStop(1, '#8c806a');
    } else {
      keyG.addColorStop(0, '#8c806a'); keyG.addColorStop(0.45, '#e2d9c4'); keyG.addColorStop(1, '#fffdf5');
    }
    ctx.fillStyle = keyG;
    roundedRect(ctx, kx, ky, kw, kh, 2.5); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.8; ctx.stroke();

    ctx.strokeStyle = 'rgba(63,54,41,0.30)'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(kx + 2, ky + kh * 0.5); ctx.lineTo(kx + kw - 2, ky + kh * 0.5); ctx.stroke();

    const neonGlow = isOn ? 0.96 : (0.50 + 0.32 * Math.sin(time * 4));
    ctx.fillStyle = isOn ? '#4ade80' : `rgba(249, 115, 22, ${neonGlow.toFixed(2)})`;
    ctx.shadowColor = isOn ? '#22c55e' : '#f97316';
    ctx.shadowBlur = 9;
    roundedRect(ctx, kx + kw * 0.5 - 5.5, ky + (isOn ? 5 : kh - 8.5), 11, 3.2, 1.3); ctx.fill();
    ctx.shadowBlur = 0;

    [[sw.x + 5, sw.y + 5], [sw.x + sw.w - 5, sw.y + sw.h - 19]].forEach(([sx, sy]) => {
      ctx.fillStyle = '#57534e'; ctx.beginPath(); ctx.arc(sx, sy, 1.4, 0, Math.PI * 2); ctx.fill();
    });

    ctx.fillStyle = 'rgba(9, 13, 22, 0.88)';
    roundedRect(ctx, sw.x - 5, sw.y + sw.h - 13, sw.w + 10, 13.5, 3); ctx.fill();
    ctx.strokeStyle = isHovered ? '#fde047' : 'rgba(148,163,184,0.35)'; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.fillStyle = isOn ? '#fef08a' : '#cbd5e1';
    ctx.font = '800 6.6px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(isAuto ? (isOn ? 'LAMPY: AUTO' : 'ŚWIATŁO') : (isOn ? 'LAMPY: WŁ' : 'LAMPY: WYŁ'), sw.x + sw.w * 0.5, sw.y + sw.h - 3.8);
    ctx.restore();
  }

  function drawHiFiSpeakers(ctx, session, state, time) {
    if (!D().hasUpgrade(session, 'eq_hifi_radio')) return;
    const playing = Boolean(state && state.radioOn);
    const beat = playing ? (0.5 + 0.5 * Math.sin(time * 7.4)) * (0.65 + 0.35 * Math.cos(time * 3.7)) : 0;
    const pulse = beat * 2.4;
    const positions = [{ x: 1384, y: 66 }, { x: 2280, y: 66 }];

    ctx.save();
    for (let i = 0; i < positions.length; i++) {
      const sp = positions[i];
      ctx.fillStyle = 'rgba(0,0,0,0.56)';
      roundedRect(ctx, sp.x + 4, sp.y + 5, 50, 90, 5); ctx.fill();

      const wg = ctx.createLinearGradient(sp.x, sp.y, sp.x + 50, sp.y + 90);
      wg.addColorStop(0, '#8c4c20'); wg.addColorStop(0.45, '#5e2f10'); wg.addColorStop(1, '#311505');
      ctx.fillStyle = wg;
      roundedRect(ctx, sp.x, sp.y, 50, 90, 5); ctx.fill();
      ctx.strokeStyle = '#1c0d04'; ctx.lineWidth = 1.6; ctx.stroke();

      ctx.fillStyle = '#0e131b';
      roundedRect(ctx, sp.x + 5, sp.y + 5.5, 40, 79, 3); ctx.fill();
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.35)'; ctx.lineWidth = 0.9; ctx.stroke();

      ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(sp.x + 25, sp.y + 21, 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.1; ctx.stroke();
      const twG = ctx.createRadialGradient(sp.x + 23.5, sp.y + 19.5, 1, sp.x + 25, sp.y + 21, 5.5);
      twG.addColorStop(0, '#cbd5e1'); twG.addColorStop(0.5, '#334155'); twG.addColorStop(1, '#090d16');
      ctx.fillStyle = twG; ctx.beginPath(); ctx.arc(sp.x + 25, sp.y + 21, 5.2, 0, Math.PI * 2); ctx.fill();

      const wy = sp.y + 52;
      ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(sp.x + 25, wy, 16.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.3; ctx.stroke();
      const coneG = ctx.createRadialGradient(sp.x + 23, wy - 2, 2, sp.x + 25, wy, 14.5);
      coneG.addColorStop(0, '#475569'); coneG.addColorStop(0.65, '#1e293b'); coneG.addColorStop(1, '#090d16');
      ctx.fillStyle = coneG; ctx.beginPath(); ctx.arc(sp.x + 25, wy, 13.8 + pulse * 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#090d16'; ctx.beginPath(); ctx.arc(sp.x + 25, wy, 5.8 + pulse * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.arc(sp.x + 25, wy, 5.6 + pulse * 0.55, Math.PI * 1.1, Math.PI * 1.65); ctx.stroke();

      ctx.fillStyle = '#020617'; roundedRect(ctx, sp.x + 11, sp.y + 73, 18, 5, 2.5); ctx.fill();
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.fillStyle = playing ? '#4ade80' : '#475569';
      if (playing) { ctx.shadowColor = '#22c55e'; ctx.shadowBlur = 6; }
      ctx.beginPath(); ctx.arc(sp.x + 36, sp.y + 75.5, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#fde047'; ctx.font = '900 4.6px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('UNITRA HI-FI', sp.x + 25, sp.y + 82.8);
    }
    ctx.restore();
  }

  // =========================================================================
  // 7B. 12 DOPRACOWANYCH, ŻYWYCH OZDOB WYSTROJU KIOSKU (PBR-2D + ANIMACJE)
  // =========================================================================
  function drawDecorationGraphic(ctx, decId, time, dateObj) {
    ctx.save();

    if (decId === 'dec_calendar_prl') {
      ctx.fillStyle = 'rgba(0,0,0,0.46)'; roundedRect(ctx, -20, -26, 44, 58, 3); ctx.fill();
      const backG = ctx.createLinearGradient(-22, -28, 22, 30);
      backG.addColorStop(0, '#b91c1c'); backG.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = backG; roundedRect(ctx, -22, -28, 44, 58, 3); ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.3; ctx.stroke();

      ctx.fillStyle = '#cbd5e1'; ctx.fillRect(-14, -27, 28, 4.5);
      ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(0, -24.8, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fef08a'; ctx.font = '800 5.8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('KALENDARZ', 0, -15.5);

      ctx.fillStyle = '#cbd5e1'; ctx.fillRect(-16, -9, 34, 34);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-17, -11); ctx.lineTo(17, -11); ctx.lineTo(17, 17); ctx.lineTo(10, 23); ctx.lineTo(-17, 23);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.moveTo(17, 17); ctx.lineTo(10, 17); ctx.lineTo(10, 23); ctx.closePath(); ctx.fill();

      const dayNum = (dateObj && dateObj.d) ? String(dateObj.d) : '30';
      const monNum = (dateObj && dateObj.m) ? String(dateObj.m).padStart(2, '0') : '12';
      ctx.fillStyle = '#dc2626'; ctx.font = '900 18.5px "Space Grotesk", monospace'; ctx.textAlign = 'center';
      ctx.fillText(dayNum, 0, 10);
      ctx.fillStyle = '#334155'; ctx.font = '800 6px monospace';
      ctx.fillText(`MIES. ${monNum}`, 0, 19.5);
    } else if (decId === 'dec_cactus') {
      ctx.fillStyle = 'rgba(0,0,0,0.34)'; ctx.beginPath(); ctx.ellipse(0, 28, 16, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3b1e0a'; ctx.beginPath(); ctx.ellipse(0, 4, 14, 3.2, 0, 0, Math.PI * 2); ctx.fill();

      const drawStem = (x, y, w, h, r) => {
        const sg = ctx.createLinearGradient(x, y, x + w, y);
        sg.addColorStop(0, '#14532d'); sg.addColorStop(0.35, '#22c55e'); sg.addColorStop(0.75, '#15803d'); sg.addColorStop(1, '#052e16');
        ctx.fillStyle = sg; roundedRect(ctx, x, y, w, h, r); ctx.fill();
        ctx.strokeStyle = '#052e16'; ctx.lineWidth = 1.1; ctx.stroke();
      };
      drawStem(-19, -15, 12, 8, 4); drawStem(-19, -23, 7.5, 14, 3.6);
      drawStem(7, -10, 12, 8, 4); drawStem(11.5, -19, 7.5, 15, 3.6);
      drawStem(-8.5, -27, 17, 32, 8.5);

      ctx.strokeStyle = 'rgba(187, 247, 208, 0.45)'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(-2.5, -24); ctx.lineTo(-2.5, 2); ctx.moveTo(3, -24); ctx.lineTo(3, 2); ctx.stroke();
      ctx.strokeStyle = '#fef9c3'; ctx.lineWidth = 0.8;
      [[-8.5, -18], [8.5, -14], [-8.5, -6], [8.5, -2], [-19, -19], [19, -15]].forEach(([sx, sy]) => {
        const dir = sx < 0 ? -1 : 1;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + dir * 2.5, sy - 1.5); ctx.stroke();
      });

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.fillStyle = i % 2 === 0 ? '#f43f5e' : '#fb7185';
        ctx.beginPath(); ctx.ellipse(Math.cos(a) * 3.8, -28.5 + Math.sin(a) * 2.6, 3.2, 2.0, a, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(0, -28.5, 2.1, 0, Math.PI * 2); ctx.fill();

      const potG = ctx.createLinearGradient(-16, 4, 16, 4);
      potG.addColorStop(0, '#7c2d12'); potG.addColorStop(0.32, '#ea580c'); potG.addColorStop(0.75, '#c2410c'); potG.addColorStop(1, '#431407');
      ctx.fillStyle = potG;
      ctx.beginPath(); ctx.moveTo(-15, 6); ctx.lineTo(15, 6); ctx.lineTo(11, 28); ctx.lineTo(-11, 28); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#431407'; ctx.lineWidth = 1.1; ctx.stroke();
      ctx.fillStyle = potG; roundedRect(ctx, -17.5, 1.5, 35, 6.5, 2); ctx.fill(); ctx.stroke();
    } else if (decId === 'dec_prl_pennant') {
      ctx.strokeStyle = '#eab308'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-14, -24); ctx.lineTo(0, -33); ctx.lineTo(14, -24); ctx.stroke();
      ctx.fillStyle = '#ca8a04'; roundedRect(ctx, -19, -26, 38, 3.6, 1.8); ctx.fill();
      ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(-19, -24.2, 2.4, 0, Math.PI * 2); ctx.arc(19, -24.2, 2.4, 0, Math.PI * 2); ctx.fill();

      const flG = ctx.createLinearGradient(-15, -22, 15, 26);
      flG.addColorStop(0, '#b91c1c'); flG.addColorStop(0.55, '#991b1b'); flG.addColorStop(1, '#450a0a');
      ctx.fillStyle = flG;
      ctx.beginPath(); ctx.moveTo(-15, -22.5); ctx.lineTo(15, -22.5); ctx.lineTo(0, 26); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.6; ctx.stroke();

      ctx.fillStyle = '#eab308'; ctx.beginPath(); ctx.arc(0, 27, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1;
      [-2, 0, 2].forEach((fx) => { ctx.beginPath(); ctx.moveTo(0, 28); ctx.lineTo(fx, 33.5); ctx.stroke(); });
      ctx.fillStyle = '#fef08a'; ctx.font = '900 8px "Space Grotesk", serif'; ctx.textAlign = 'center';
      ctx.fillText('MC', 0, -7);
      ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(0, 4.5, 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7f1d1d'; ctx.beginPath(); ctx.arc(0, 4.5, 2.1, 0, Math.PI * 2); ctx.fill();
    } else if (decId === 'dec_coffee_plant') {
      ctx.fillStyle = 'rgba(0,0,0,0.34)'; ctx.beginPath(); ctx.ellipse(0, 27, 16, 4, 0, 0, Math.PI * 2); ctx.fill();
      const sway = Math.sin(time * 1.55) * 1.3;

      ctx.strokeStyle = '#5c3a1e'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(0, 5); ctx.quadraticCurveTo(sway * 0.4, -10, sway * 0.7, -25); ctx.stroke();

      const leaves = [
        [-12, -5, -0.72, 1.0], [12, -5, 0.72, 1.0], [-16, -15, -0.45, 1.08],
        [16, -15, 0.45, 1.08], [-8, -23, -0.25, 0.92], [8, -23, 0.25, 0.92], [0, -28, 0, 0.85]
      ];
      leaves.forEach(([lx, ly, rot, sc], idx) => {
        ctx.save(); ctx.translate(lx + sway * 0.55, ly); ctx.rotate(rot); ctx.scale(sc, sc);
        const lg = ctx.createLinearGradient(-11, -5, 11, 5);
        lg.addColorStop(0, idx % 2 === 0 ? '#22c55e' : '#16a34a'); lg.addColorStop(0.6, '#15803d'); lg.addColorStop(1, '#052e16');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.ellipse(0, 0, 11.5, 5.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#052e16'; ctx.lineWidth = 0.7; ctx.stroke();
        ctx.strokeStyle = 'rgba(187,247,208,0.45)'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.24)';
        ctx.beginPath(); ctx.ellipse(-2.5, -1.8, 5.5, 1.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      });

      [[-4, -10], [5, -14], [1, -4]].forEach(([cx, cy]) => {
        ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(cx + sway * 0.3, cy, 2.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.beginPath(); ctx.arc(cx + sway * 0.3 - 0.8, cy - 0.8, 0.8, 0, Math.PI * 2); ctx.fill();
      });

      const cerG = ctx.createLinearGradient(-16, 4, 16, 4);
      cerG.addColorStop(0, '#94a3b8'); cerG.addColorStop(0.32, '#ffffff'); cerG.addColorStop(0.75, '#e2e8f0'); cerG.addColorStop(1, '#64748b');
      ctx.fillStyle = cerG;
      ctx.beginPath(); ctx.moveTo(-16, 4); ctx.lineTo(16, 4); ctx.lineTo(12, 26); ctx.lineTo(-12, 26); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.1; ctx.stroke();
      ctx.fillStyle = '#0284c7'; ctx.fillRect(-14.5, 9, 29, 3);
    } else if (decId === 'dec_poster_retro') {
      ctx.fillStyle = 'rgba(0,0,0,0.50)'; roundedRect(ctx, -26, -34, 56, 72, 3); ctx.fill();
      const pg = ctx.createLinearGradient(0, -36, 0, 36);
      pg.addColorStop(0, '#0f172a'); pg.addColorStop(0.42, '#4c1d95'); pg.addColorStop(0.62, '#a21caf'); pg.addColorStop(1, '#090d16');
      ctx.fillStyle = pg; roundedRect(ctx, -28, -36, 56, 72, 3); ctx.fill();

      ctx.save();
      roundedRect(ctx, -26.5, -34.5, 53, 69, 2); ctx.clip();
      ctx.fillStyle = '#e0f2fe';
      [[-20, -28], [18, -30], [-14, -18], [21, -17], [8, -26]].forEach(([sx, sy]) => ctx.fillRect(sx, sy, 1.3, 1.3));
      const sunG = ctx.createLinearGradient(0, -22, 0, 9);
      sunG.addColorStop(0, '#fef08a'); sunG.addColorStop(0.5, '#f97316'); sunG.addColorStop(1, '#ec4899');
      ctx.fillStyle = sunG; ctx.beginPath(); ctx.arc(0, -7, 16.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#581c87';
      for (let sy = -3; sy <= 7; sy += 3.6) ctx.fillRect(-18, sy, 36, 1.5);

      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.moveTo(-28, 9); ctx.lineTo(-16, -2); ctx.lineTo(-6, 6); ctx.lineTo(7, -4); ctx.lineTo(18, 5); ctx.lineTo(28, 1); ctx.lineTo(28, 10); ctx.lineTo(-28, 10);
      ctx.closePath(); ctx.fill();

      ctx.strokeStyle = 'rgba(56,189,248,0.82)'; ctx.lineWidth = 0.85;
      ctx.beginPath();
      for (let y = 10; y <= 34; y += 5.5) { ctx.moveTo(-27, y); ctx.lineTo(27, y); }
      for (let x = -22; x <= 22; x += 9) { ctx.moveTo(x * 0.35, 9); ctx.lineTo(x * 1.35, 36); }
      ctx.stroke();

      ctx.fillStyle = '#fef08a'; ctx.font = 'italic 900 7.6px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText("SYNTH '89", 0, -25.5);

      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath(); ctx.moveTo(-28, -36); ctx.lineTo(-6, -36); ctx.lineTo(-28, 8); ctx.closePath(); ctx.fill();
      ctx.restore();

      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.6; roundedRect(ctx, -28, -36, 56, 72, 3); ctx.stroke();
    } else if (decId === 'dec_ivy') {
      ctx.strokeStyle = '#14532d'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-26, -18); ctx.quadraticCurveTo(0, -4, 26, -18); ctx.stroke();
      const pts = [[-21, -12, -0.4], [-11, -5, 0.3], [0, -1, -0.2], [11, -5, 0.4], [21, -12, -0.3], [-12, 9, 0.5], [2, 13, -0.3], [14, 7, 0.2]];
      pts.forEach(([px, py, rot], i) => {
        const wob = Math.sin(time * 2.1 + i) * 1.2;
        ctx.save(); ctx.translate(px + wob, py); ctx.rotate(rot);
        ctx.fillStyle = i % 2 === 0 ? '#22c55e' : '#15803d';
        ctx.beginPath(); ctx.ellipse(0, 0, 7.5, 5.2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#052e16'; ctx.lineWidth = 0.7; ctx.stroke();
        ctx.restore();
      });
    } else if (decId === 'dec_plush_bear') {
      ctx.fillStyle = 'rgba(0,0,0,0.34)'; ctx.beginPath(); ctx.ellipse(0, 27, 17, 4, 0, 0, Math.PI * 2); ctx.fill();
      const furG = ctx.createRadialGradient(-4, -10, 2, 0, 4, 26);
      furG.addColorStop(0, '#c27834'); furG.addColorStop(0.55, '#92400e'); furG.addColorStop(1, '#451a03');

      ctx.fillStyle = furG; ctx.strokeStyle = '#3b1504'; ctx.lineWidth = 1.2;
      [-11, 11].forEach((ex) => {
        ctx.beginPath(); ctx.arc(ex, -18, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(ex, -18, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = furG;
      });
      ctx.beginPath(); ctx.ellipse(0, 13, 15.5, 14.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(-14, 10, 5.5, 8, 0.35, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(14, 10, 5.5, 8, -0.35, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -7, 13.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#fef3c7';
      ctx.beginPath(); ctx.ellipse(0, 14, 9.2, 8.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -3.2, 6.8, 5.0, 0, 0, Math.PI * 2); ctx.fill();

      [-4.6, 4.6].forEach((ox) => {
        ctx.fillStyle = '#090d16'; ctx.beginPath(); ctx.arc(ox, -9.2, 2.0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ox - 0.6, -9.9, 0.7, 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = '#1c0f08'; ctx.beginPath(); ctx.ellipse(0, -4.8, 2.8, 2.0, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#451a03'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, -2.8); ctx.lineTo(0, -0.8); ctx.arc(-2, -1, 2, 0, Math.PI * 0.8); ctx.moveTo(0, -0.8); ctx.arc(2, -1, 2, Math.PI * 0.2, Math.PI); ctx.stroke();

      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.moveTo(0, 4.5); ctx.lineTo(-7.5, 1); ctx.lineTo(-7.5, 8); ctx.closePath();
      ctx.moveTo(0, 4.5); ctx.lineTo(7.5, 1); ctx.lineTo(7.5, 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(0, 4.5, 2.1, 0, Math.PI * 2); ctx.fill();
    } else if (decId === 'dec_maneki') {
      const pawAng = -0.35 + Math.sin(time * 5.2) * 0.44;
      ctx.fillStyle = 'rgba(0,0,0,0.36)'; ctx.beginPath(); ctx.ellipse(0, 29, 20, 4.5, 0, 0, Math.PI * 2); ctx.fill();

      const cushG = ctx.createLinearGradient(-19, 21, 19, 28);
      cushG.addColorStop(0, '#ef4444'); cushG.addColorStop(0.55, '#b91c1c'); cushG.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = cushG; roundedRect(ctx, -19, 21, 38, 7.5, 3.5); ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.1; ctx.stroke();

      const goldG = ctx.createRadialGradient(-5, -10, 2, 0, 6, 28);
      goldG.addColorStop(0, '#fffbeb'); goldG.addColorStop(0.32, '#fde047'); goldG.addColorStop(0.72, '#ca8a04'); goldG.addColorStop(1, '#713f12');
      ctx.fillStyle = goldG; ctx.strokeStyle = '#451a03'; ctx.lineWidth = 1.15;

      ctx.beginPath(); ctx.ellipse(0, 8, 15, 15.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.save(); ctx.translate(-13, 1); ctx.rotate(pawAng);
      ctx.fillStyle = goldG; roundedRect(ctx, -4.8, -16.5, 9.2, 17.5, 4.5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fda4af'; ctx.beginPath(); ctx.arc(0, -12, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#fef08a'; ctx.strokeStyle = '#854d0e'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(7, 13, 6.2, 8.8, 0.12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#78350f'; ctx.font = '900 5.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('PLN', 7, 15);

      ctx.fillStyle = goldG; ctx.strokeStyle = '#451a03'; ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(-12, -13); ctx.lineTo(-15.5, -26); ctx.lineTo(-4, -19); ctx.closePath();
      ctx.moveTo(12, -13); ctx.lineTo(15.5, -26); ctx.lineTo(4, -19); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath(); ctx.moveTo(-11, -15); ctx.lineTo(-13.5, -22.5); ctx.lineTo(-6.5, -18.5); ctx.closePath();
      ctx.moveTo(11, -15); ctx.lineTo(13.5, -22.5); ctx.lineTo(6.5, -18.5); ctx.closePath(); ctx.fill();

      ctx.fillStyle = goldG; ctx.beginPath(); ctx.arc(0, -10, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(-4.6, -11, 2.6, Math.PI * 1.05, -0.05); ctx.stroke();
      ctx.beginPath(); ctx.arc(4.6, -11, 2.6, Math.PI * 1.05, -0.05); ctx.stroke();
      ctx.strokeStyle = 'rgba(69,26,3,0.65)'; ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(-14, -9); ctx.lineTo(-8, -8); ctx.moveTo(-14, -6); ctx.lineTo(-8, -6.5);
      ctx.moveTo(14, -9); ctx.lineTo(8, -8); ctx.moveTo(14, -6); ctx.lineTo(8, -6.5);
      ctx.stroke();

      ctx.fillStyle = '#dc2626'; roundedRect(ctx, -11, 0.5, 22, 3.6, 1.5); ctx.fill();
      ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(0, 4.2, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#713f12'; ctx.lineWidth = 0.8; ctx.stroke();
    } else if (decId === 'dec_fairy_lights') {
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-26, -6); ctx.quadraticCurveTo(0, 11, 26, -6); ctx.stroke();
      const cols = ['#fef08a', '#fb923c', '#38bdf8', '#f472b6', '#4ade80'];
      for (let i = 0; i < 5; i++) {
        const bx = -20 + i * 10;
        const by = -2 + Math.sin((i / 4) * Math.PI) * 9.5;
        const tw = 0.65 + 0.35 * Math.sin(time * 4 + i * 1.5);
        ctx.fillStyle = '#1e293b'; ctx.fillRect(bx - 1.5, by - 4.5, 3, 2.5);
        ctx.fillStyle = cols[i]; ctx.globalAlpha = tw;
        ctx.shadowColor = cols[i]; ctx.shadowBlur = 7;
        ctx.beginPath(); ctx.arc(bx, by + 1, 4.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(bx - 1.2, by - 0.2, 1.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    } else if (decId === 'dec_lava_lamp') {
      ctx.fillStyle = 'rgba(0,0,0,0.40)'; ctx.beginPath(); ctx.ellipse(0, 27, 15, 4, 0, 0, Math.PI * 2); ctx.fill();
      const metG = ctx.createLinearGradient(-13, 0, 13, 0);
      metG.addColorStop(0, '#475569'); metG.addColorStop(0.35, '#f1f5f9'); metG.addColorStop(0.75, '#94a3b8'); metG.addColorStop(1, '#334155');

      ctx.fillStyle = metG; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(-13, 26); ctx.lineTo(-8, 12); ctx.lineTo(8, 12); ctx.lineTo(13, 26); ctx.closePath(); ctx.fill(); ctx.stroke();

      const traceGlass = () => {
        ctx.beginPath(); ctx.moveTo(-7, -18); ctx.lineTo(7, -18); ctx.lineTo(12.5, 12); ctx.lineTo(-12.5, 12); ctx.closePath();
      };
      traceGlass();
      const lg = ctx.createLinearGradient(0, -18, 0, 12);
      lg.addColorStop(0, '#3b0764'); lg.addColorStop(0.55, '#9d174d'); lg.addColorStop(1, '#be185d');
      ctx.fillStyle = lg; ctx.fill();

      ctx.save();
      traceGlass(); ctx.clip();
      const b1y = -4 + Math.sin(time * 1.35) * 9.5;
      const b2y = 3 + Math.cos(time * 1.05 + 1.2) * 8.0;
      const b3y = -11 + Math.sin(time * 0.9 + 2.4) * 5.0;
      const waxG = ctx.createRadialGradient(-2, b1y - 1.5, 1, 0, b1y, 7);
      waxG.addColorStop(0, '#fef08a'); waxG.addColorStop(0.55, '#fb923c'); waxG.addColorStop(1, '#ea580c');
      ctx.fillStyle = waxG;
      ctx.beginPath(); ctx.ellipse(-2.2, b1y, 5.4, 4.8, 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath(); ctx.ellipse(3.6, b2y, 4.2, 3.8, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.ellipse(0.5, b3y, 3.0, 2.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.ellipse(0, 12, 11, 4.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath(); ctx.moveTo(-6, -16); ctx.lineTo(-3, -16); ctx.lineTo(-7, 10); ctx.lineTo(-10, 10); ctx.closePath(); ctx.fill();
      ctx.restore();

      traceGlass(); ctx.strokeStyle = 'rgba(244,114,182,0.55)'; ctx.lineWidth = 1; ctx.stroke();

      ctx.fillStyle = metG; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(-7, -18); ctx.lineTo(-5, -27); ctx.lineTo(5, -27); ctx.lineTo(7, -18); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (decId === 'dec_fishbowl') {
      ctx.fillStyle = 'rgba(0,0,0,0.36)'; ctx.beginPath(); ctx.ellipse(0, 25, 18, 4.5, 0, 0, Math.PI * 2); ctx.fill();

      const waterG = ctx.createRadialGradient(-6, -6, 3, 0, 2, 23);
      waterG.addColorStop(0, 'rgba(224, 242, 254, 0.56)');
      waterG.addColorStop(0.55, 'rgba(56, 189, 248, 0.36)');
      waterG.addColorStop(1, 'rgba(3, 105, 161, 0.48)');
      ctx.fillStyle = waterG;
      ctx.beginPath(); ctx.arc(0, 2, 22.5, 0, Math.PI * 2); ctx.fill();

      ctx.save();
      ctx.beginPath(); ctx.arc(0, 2, 21.8, 0, Math.PI * 2); ctx.clip();

      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(-24, -22, 48, 10);
      ctx.fillStyle = 'rgba(224,242,254,0.72)'; ctx.beginPath(); ctx.ellipse(0, -12, 18, 2.6, 0, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#ca8a04'; ctx.beginPath(); ctx.arc(0, 2, 22, 0.52, Math.PI - 0.52); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#92400e';
      [[-8, 18], [-1, 20], [7, 18.5], [12, 16]].forEach(([kx, ky]) => { ctx.beginPath(); ctx.ellipse(kx, ky, 2.6, 1.5, 0, 0, Math.PI * 2); ctx.fill(); });

      const wSway = Math.sin(time * 2.2) * 2.2;
      ctx.strokeStyle = '#16a34a'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-9, 18); ctx.quadraticCurveTo(-13 + wSway, 7, -8 + wSway, -4); ctx.stroke();
      ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(9, 18); ctx.quadraticCurveTo(12 - wSway, 9, 8 - wSway, 0); ctx.stroke();

      const fx = Math.sin(time * 1.45) * 9.5;
      const fy = Math.cos(time * 2.05) * 4.2 + 1;
      const dir = Math.cos(time * 1.45) >= 0 ? 1 : -1;
      const tailWag = Math.sin(time * 10) * 1.8;
      ctx.save(); ctx.translate(fx, fy); ctx.scale(dir, 1);
      const fishG = ctx.createLinearGradient(-6, -4, 6, 4);
      fishG.addColorStop(0, '#fde047'); fishG.addColorStop(0.55, '#f97316'); fishG.addColorStop(1, '#dc2626');
      ctx.fillStyle = '#fb923c';
      ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-11, -4.5 + tailWag); ctx.lineTo(-11, 4.5 + tailWag); ctx.closePath(); ctx.fill();
      ctx.fillStyle = fishG;
      ctx.beginPath(); ctx.ellipse(0, 0, 6.8, 4.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(3.6, -1, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#090d16'; ctx.beginPath(); ctx.arc(3.9, -1, 0.9, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      for (let b = 0; b < 3; b++) {
        const by = 14 - ((time * (14 + b * 3) + b * 9) % 24);
        const bx = -7 + b * 5 + Math.sin(time * 3 + b) * 1.5;
        ctx.fillStyle = 'rgba(255,255,255,0.78)';
        ctx.beginPath(); ctx.arc(bx, by, 1.1 + (b % 2) * 0.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 2, 22.5, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.68)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(-5, -3, 14.5, Math.PI * 1.08, Math.PI * 1.46); ctx.stroke();
    } else if (decId === 'dec_neon_open') {
      const flick = Math.sin(time * 24) > -0.965 ? 1 : 0.42;
      ctx.fillStyle = 'rgba(5, 8, 16, 0.92)'; roundedRect(ctx, -40, -15, 80, 30, 7); ctx.fill();

      ctx.strokeStyle = `rgba(56, 189, 248, ${(0.96 * flick).toFixed(2)})`;
      ctx.lineWidth = 2.6;
      ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 12 * flick;
      roundedRect(ctx, -37, -12, 74, 24, 5.5); ctx.stroke();
      ctx.strokeStyle = `rgba(224, 242, 254, ${(0.88 * flick).toFixed(2)})`;
      ctx.lineWidth = 0.9; ctx.stroke();

      ctx.shadowColor = '#ec4899'; ctx.shadowBlur = 14 * flick;
      ctx.fillStyle = `rgba(244, 114, 182, ${(0.98 * flick).toFixed(2)})`;
      ctx.font = '900 12.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('OTWARTE', 0, 4.5);
      ctx.shadowBlur = 0;
      ctx.fillStyle = `rgba(255, 241, 242, ${(0.72 * flick).toFixed(2)})`;
      ctx.font = '900 12px "Space Grotesk", sans-serif';
      ctx.fillText('OTWARTE', 0, 4.2);

      ctx.fillStyle = '#475569';
      [[-34, -10], [34, -10], [-34, 10], [34, 10]].forEach(([px, py]) => {
        ctx.beginPath(); ctx.arc(px, py, 1.5, 0, Math.PI * 2); ctx.fill();
      });
    }
    ctx.restore();
  }

  function drawDecorationsInKiosk(ctx, session, time) {
    const dane = D();
    if (!dane || !session || !Array.isArray(session.activeDecorations) || session.activeDecorations.length === 0) return;
    const has = (id) => dane.isDecorationActive(session, id);

    if (has('dec_calendar_prl')) {
      ctx.save(); ctx.translate(1479, 206);
      drawDecorationGraphic(ctx, 'dec_calendar_prl', time, session.date);
      ctx.restore();
    }
    if (has('dec_poster_retro')) {
      ctx.save(); ctx.translate(2218, 236); ctx.scale(1.42, 1.42);
      drawDecorationGraphic(ctx, 'dec_poster_retro', time, session.date);
      ctx.restore();
    }
    if (has('dec_prl_pennant')) {
      ctx.save(); ctx.translate(2308, 214); ctx.scale(1.15, 1.15);
      drawDecorationGraphic(ctx, 'dec_prl_pennant', time, session.date);
      ctx.restore();
    }
    if (has('dec_ivy')) {
      ctx.save();
      const wr = LAYOUT.windowRect;
      ctx.strokeStyle = '#052e16'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(wr.x - 10, wr.y - 6); ctx.quadraticCurveTo(wr.x + wr.w * 0.5, wr.y + 8, wr.x + wr.w + 10, wr.y - 6); ctx.stroke();
      for (let ix = wr.x + 6; ix < wr.x + wr.w - 6; ix += 24) {
        const drop = 10 + ((ix * 7) % 28);
        const wob = Math.sin(time * 1.9 + ix * 0.04) * 2.1;
        ctx.strokeStyle = '#14532d'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(ix, wr.y - 2); ctx.quadraticCurveTo(ix + wob, wr.y + drop * 0.6, ix + wob * 1.4, wr.y + drop); ctx.stroke();

        const drawIvyLeaf = (lx, ly, rx, ry, rot, bright) => {
          ctx.save(); ctx.translate(lx, ly); ctx.rotate(rot);
          ctx.fillStyle = bright ? '#22c55e' : '#15803d';
          ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#052e16'; ctx.lineWidth = 0.7; ctx.stroke();
          ctx.strokeStyle = 'rgba(187,247,208,0.45)'; ctx.lineWidth = 0.6;
          ctx.beginPath(); ctx.moveTo(-rx * 0.6, 0); ctx.lineTo(rx * 0.6, 0); ctx.stroke();
          ctx.restore();
        };
        drawIvyLeaf(ix - 5 + wob * 0.6, wr.y + drop * 0.48, 6.2, 4.1, -0.45, ix % 48 !== 0);
        drawIvyLeaf(ix + wob * 1.25, wr.y + drop, 7.6, 4.8, 0.32, ix % 48 === 0);
      }
      ctx.restore();
    }
    if (has('dec_fairy_lights')) {
      const spans = [
        { x1: 1474, x2: 2248, y: 162, sag: 14, count: 16 },
        { x1: 754,  x2: 1364, y: 74,  sag: 11, count: 12 }
      ];
      const cols = ['#fef08a', '#fb923c', '#38bdf8', '#f472b6', '#4ade80'];
      ctx.save();
      for (let s = 0; s < spans.length; s++) {
        const sp = spans[s];
        ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(sp.x1, sp.y); ctx.quadraticCurveTo((sp.x1 + sp.x2) * 0.5, sp.y + sp.sag * 2, sp.x2, sp.y); ctx.stroke();
        for (let i = 0; i < sp.count; i++) {
          const t = (i + 0.5) / sp.count;
          const bx = sp.x1 + (sp.x2 - sp.x1) * t;
          const by = sp.y + Math.sin(t * Math.PI) * sp.sag + 3.5;
          const tw = 0.62 + 0.38 * Math.sin(time * 3.8 + i * 1.4 + s);
          ctx.fillStyle = '#1e293b'; ctx.fillRect(bx - 1.3, by - 4.2, 2.6, 2.5);
          ctx.fillStyle = cols[i % cols.length];
          ctx.globalAlpha = tw;
          ctx.shadowColor = cols[i % cols.length]; ctx.shadowBlur = 8;
          ctx.beginPath(); ctx.arc(bx, by + 0.8, 3.8, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(bx - 1, by - 0.3, 1.1, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      ctx.restore();
    }
    if (has('dec_neon_open')) {
      ctx.save(); ctx.translate(1646, 298); ctx.scale(1.12, 1.12);
      drawDecorationGraphic(ctx, 'dec_neon_open', time, session.date);
      ctx.restore();
    }
    if (has('dec_plush_bear')) {
      ctx.save(); ctx.translate(1474, 344); ctx.scale(0.92, 0.92);
      drawDecorationGraphic(ctx, 'dec_plush_bear', time, session.date);
      ctx.restore();
    }
    if (has('dec_cactus')) {
      ctx.save(); ctx.translate(1538, 342); ctx.scale(0.95, 0.95);
      drawDecorationGraphic(ctx, 'dec_cactus', time, session.date);
      ctx.restore();
    }
    if (has('dec_fishbowl')) {
      ctx.save(); ctx.translate(1208, 480); ctx.scale(1.02, 1.02);
      drawDecorationGraphic(ctx, 'dec_fishbowl', time, session.date);
      ctx.restore();
    }
    if (has('dec_maneki')) {
      ctx.save(); ctx.translate(2092, 422); ctx.scale(0.92, 0.92);
      drawDecorationGraphic(ctx, 'dec_maneki', time, session.date);
      ctx.restore();
    }
    if (has('dec_lava_lamp')) {
      ctx.save(); ctx.translate(2264, 418); ctx.scale(1.12, 1.12);
      drawDecorationGraphic(ctx, 'dec_lava_lamp', time, session.date);
      ctx.restore();
    }
    if (has('dec_coffee_plant')) {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.42)'; roundedRect(ctx, 2878, 167, 84, 8, 2); ctx.fill();
      ctx.fillStyle = '#6b4222'; roundedRect(ctx, 2876, 164, 84, 8, 2); ctx.fill();
      ctx.strokeStyle = '#291509'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.translate(2918, 138); ctx.scale(1.05, 1.05);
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
    }, 3);
    const url = c.toDataURL('image/png');
    decorThumbCache.set(key, url);
    return url;
  }
  // === KONIEC CZĘŚCI 1/3 — WKLEJ CZĘŚĆ 2/3 BEZPOŚREDNIO PONIŻEJ ===
   // =========================================================================
  // 7C. ARCHITEKTURA 6 SKRZYDEŁ GÓRNYCH, LADY ORAZ 3 DOŁÓW POD LADĄ (v3.8)
  // =========================================================================
  function drawCabinetDoors(ctx, x, y, w, h, panels = 3, isMetal = false) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    roundedRect(ctx, x + 2, y + 3, w, h, 6); ctx.fill();

    const bg = ctx.createLinearGradient(x, y, x, y + h);
    if (isMetal) {
      bg.addColorStop(0, '#283544'); bg.addColorStop(0.5, '#17202a'); bg.addColorStop(1, '#0b1017');
    } else {
      bg.addColorStop(0, '#362519'); bg.addColorStop(0.5, '#221710'); bg.addColorStop(1, '#110b07');
    }
    ctx.fillStyle = bg; roundedRect(ctx, x, y, w, h, 6); ctx.fill();

    ctx.save();
    roundedRect(ctx, x + 1, y + 1, w - 2, h - 2, 5); ctx.clip();
    ctx.fillStyle = isMetal ? getBrushedMetalPattern(ctx) : getWoodPattern(ctx);
    ctx.globalAlpha = isMetal ? 0.09 : 0.24;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(x, y, w, 2);
    ctx.restore();

    ctx.strokeStyle = isMetal ? '#4a5e76' : '#7a502b'; ctx.lineWidth = 2;
    roundedRect(ctx, x, y, w, h, 6); ctx.stroke();

    const gap = 8;
    const doorW = (w - gap * (panels + 1)) / panels;
    for (let i = 0; i < panels; i++) {
      const dx = x + gap + i * (doorW + gap);
      const dy = y + 7;
      const dh = h - 14;

      const dG = ctx.createLinearGradient(dx, dy, dx + doorW, dy + dh);
      if (isMetal) {
        dG.addColorStop(0, 'rgba(42, 58, 78, 0.88)'); dG.addColorStop(1, 'rgba(15, 23, 42, 0.95)');
      } else {
        dG.addColorStop(0, 'rgba(62, 42, 26, 0.84)'); dG.addColorStop(1, 'rgba(22, 14, 8, 0.92)');
      }
      ctx.fillStyle = dG; roundedRect(ctx, dx, dy, doorW, dh, 4); ctx.fill();
      ctx.strokeStyle = isMetal ? 'rgba(148, 163, 184, 0.32)' : 'rgba(217, 155, 82, 0.26)';
      ctx.lineWidth = 1.1; ctx.stroke();

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.56)'; ctx.lineWidth = 1.2;
      roundedRect(ctx, dx + 6, dy + 6, doorW - 12, dh - 12, 2.5); ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)'; ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(dx + 7, dy + dh - 7); ctx.lineTo(dx + 7, dy + 7); ctx.lineTo(dx + doorW - 7, dy + 7);
      ctx.stroke();

      const ventW = Math.min(48, doorW - 36);
      for (let v = 0; v < 3; v++) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.64)';
        ctx.fillRect(dx + 14, dy + 11 + v * 4.5, ventW, 2.1);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
        ctx.fillRect(dx + 14, dy + 13.1 + v * 4.5, ventW, 0.7);
      }

      const isLeftHandle = (i % 2 === 1);
      const hingeX = isLeftHandle ? (dx + doorW - 2.6) : (dx - 0.6);
      ctx.fillStyle = isMetal ? '#64748b' : '#b45309';
      roundedRect(ctx, hingeX, dy + 12, 3.2, 13, 1); ctx.fill();
      roundedRect(ctx, hingeX, dy + dh - 25, 3.2, 13, 1); ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(hingeX + 0.9, dy + 14.5, 1.1, 1.1);
      ctx.fillRect(hingeX + 0.9, dy + 21.5, 1.1, 1.1);
      ctx.fillRect(hingeX + 0.9, dy + dh - 22.5, 1.1, 1.1);
      ctx.fillRect(hingeX + 0.9, dy + dh - 15.5, 1.1, 1.1);

      const hx = isLeftHandle ? (dx + 9) : (dx + doorW - 12.5);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      roundedRect(ctx, hx + 1.4, dy + dh * 0.5 - 11, 3.5, 24, 1.5); ctx.fill();
      ctx.fillStyle = '#94a3b8';
      roundedRect(ctx, hx, dy + dh * 0.5 - 12, 3.5, 24, 1.5); ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(hx + 0.7, dy + dh * 0.5 - 10, 1.1, 20);

      if (i === Math.floor(panels / 2)) {
        const lx = isLeftHandle ? (dx + 19.5) : (dx + doorW - 22.5);
        const ly = dy + dh * 0.5;
        ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.arc(lx + 0.7, ly + 0.8, 3.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.arc(lx, ly, 3.4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#334155'; ctx.lineWidth = 0.8; ctx.stroke();
        ctx.fillStyle = '#090d16'; ctx.fillRect(lx - 0.7, ly - 1.9, 1.4, 3.8);
      }
    }
    ctx.restore();
  }

  function drawParcelCardboard(ctx, parcel, x, y, w, h, opts = {}) {
    const isSend = Boolean(opts.isSend || (parcel && parcel.direction === 'send'));
    const blurred = Boolean(opts.blurred) && !isSend;
    const displayCode = opts.displayCode || (parcel && (parcel.decoyCode || parcel.code)) || '0000';
    const cityTxt = opts.city || (parcel && parcel.city) || '';
    const isHighlighted = Boolean(opts.highlighted);

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.54)';
    roundedRect(ctx, x + 3.5, y + 5, w, h, 4); ctx.fill();

    if (isSend) {
      const sendG = ctx.createLinearGradient(x, y, x + w, y + h);
      sendG.addColorStop(0, '#2563eb');
      sendG.addColorStop(0.55, '#1d4ed8');
      sendG.addColorStop(1, '#1e3a8a');
      ctx.fillStyle = sendG;
      roundedRect(ctx, x, y, w, h, 4); ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      for (let py = y + 4; py < y + h - 4; py += 5) ctx.fillRect(x + 2, py, w - 4, 1.4);
    } else {
      ctx.fillStyle = getCardboardPattern(ctx);
      roundedRect(ctx, x, y, w, h, 4); ctx.fill();
    }

    ctx.fillStyle = 'rgba(255, 245, 220, 0.20)';
    ctx.fillRect(x + 2, y + 1, w - 4, 5.5);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.30)';
    ctx.fillRect(x + 2, y + h - 6.5, w - 4, 5.5);

    ctx.strokeStyle = isHighlighted ? '#38bdf8' : (isSend ? '#93c5fd' : '#4a2e16');
    ctx.lineWidth = isHighlighted ? 2.8 : 1.5;
    roundedRect(ctx, x, y, w, h, 4); ctx.stroke();

    ctx.fillStyle = isSend ? 'rgba(56, 189, 248, 0.56)' : 'rgba(234, 179, 8, 0.52)';
    ctx.fillRect(x + w * 0.5 - 9, y + 1, 18, h - 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(x + w * 0.5 - 6, y + 1, 3.8, h - 2);

    ctx.fillStyle = isSend ? 'rgba(224, 242, 254, 0.62)' : 'rgba(69, 26, 3, 0.52)';
    ctx.font = '900 7px monospace'; ctx.textAlign = 'right';
    ctx.fillText('↑↑', x + w - 5, y + h - 4.5);
    ctx.textAlign = 'left';
    ctx.fillText('▣', x + 5, y + h - 4.5);

    const lx = x + 9, ly = y + 9, lw = w - 18, lh = h - 18;
    ctx.fillStyle = blurred ? '#cbd5e1' : '#f8fafc';
    roundedRect(ctx, lx, ly, lw, lh, 3); ctx.fill();
    ctx.strokeStyle = isHighlighted ? '#38bdf8' : (isSend ? '#0284c7' : '#94a3b8');
    ctx.lineWidth = 1.2; ctx.stroke();

    if (blurred) {
      ctx.fillStyle = 'rgba(51, 65, 85, 0.36)';
      roundedRect(ctx, lx + 10, ly + lh * 0.30, lw - 20, lh * 0.36, 3); ctx.fill();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.30)';
      ctx.font = '800 12px monospace'; ctx.textAlign = 'center';
      ctx.fillText('████', x + w * 0.5, ly + lh * 0.56);
    } else {
      ctx.fillStyle = isSend ? '#0369a1' : '#0f172a'; ctx.fillRect(lx + 2, ly + 2, lw - 4, 11);
      ctx.fillStyle = isSend ? '#e0f2fe' : (isHighlighted ? '#7dd3fc' : '#fde047');
      ctx.font = '800 6.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(isSend ? (cityTxt ? `NADANIE → ${cityTxt.toUpperCase().slice(0, 9)}` : 'PACZKA DO NADANIA') : 'PACZKA W KIOSKU', x + w * 0.5, ly + 9.8);

      ctx.fillStyle = isSend ? '#0284c7' : (isHighlighted ? '#0284c7' : '#0f172a');
      ctx.font = `800 ${h < 76 ? 17 : 22}px "Space Grotesk", monospace`;
      ctx.fillText(displayCode, x + w * 0.5, ly + lh * 0.62);

      ctx.fillStyle = '#334155';
      for (let bx = lx + 10; bx < lx + lw - 10; bx += 4) {
        ctx.fillRect(bx, ly + lh - 9, (bx % 8 === 0) ? 2.2 : 1.1, 6);
      }
    }
    ctx.restore();
  }

  function drawParcelsWall(ctx, session, state, time) {
    const dane = D();
    const pr = LAYOUT.parcelsWallRect;
    const active = state && state.activeClient;
    const isParcelPickup = Boolean(active && active.visitType === 'parcel' && active.orderRevealed && active.state !== 'leaving');
    const isParcelVerified = Boolean(isParcelPickup && active.parcelVerified);
    const isParcelSendReady = Boolean(
      (active && active.visitType === 'parcel_send' && active.sendRegistered && active.state !== 'leaving') ||
      (state && state.dragging && state.dragging.kind === 'parcel_send') ||
      (state && state.heldItem && state.heldItem.kind === 'parcel_send')
    );
    const hasProRack = dane.hasUpgrade(session, 'eq_parcels_pro');
    const slotCap = dane.getParcelSlotCap(session);

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
    roundedRect(ctx, pr.x + 6, pr.y + 7, pr.w, pr.h, 7); ctx.fill();

    ctx.fillStyle = getParcelBackPattern(ctx);
    roundedRect(ctx, pr.x, pr.y, pr.w, pr.h, 7); ctx.fill();

    ctx.fillStyle = '#334155';
    ctx.fillRect(pr.x + 2, pr.y + 40, 8, pr.h - 46);
    ctx.fillRect(pr.x + pr.w - 10, pr.y + 40, 8, pr.h - 46);
    ctx.fillStyle = '#090d16';
    for (let hy = pr.y + 52; hy < pr.y + pr.h - 14; hy += 18) {
      ctx.fillRect(pr.x + 4.5, hy, 3, 5);
      ctx.fillRect(pr.x + pr.w - 7.5, hy, 3, 5);
    }

    ctx.strokeStyle = isParcelSendReady ? '#38bdf8' : (isParcelVerified ? '#38bdf8' : (isParcelPickup ? '#fde047' : '#475569'));
    ctx.lineWidth = (isParcelVerified || isParcelSendReady) ? 2.8 : 2.2;
    roundedRect(ctx, pr.x, pr.y, pr.w, pr.h, 7); ctx.stroke();

    const headG = ctx.createLinearGradient(pr.x, pr.y + 6, pr.x, pr.y + 36);
    if (isParcelSendReady) { headG.addColorStop(0, '#0284c7'); headG.addColorStop(1, '#1e3a8a'); }
    else if (isParcelVerified) { headG.addColorStop(0, '#0284c7'); headG.addColorStop(1, '#0c4a6e'); }
    else if (isParcelPickup) { headG.addColorStop(0, '#eab308'); headG.addColorStop(1, '#a16207'); }
    else { headG.addColorStop(0, '#334155'); headG.addColorStop(1, '#0f172a'); }
    ctx.fillStyle = headG;
    roundedRect(ctx, pr.x + 6, pr.y + 6, pr.w - 12, 30, 4); ctx.fill();

    const ledCol = isParcelSendReady || isParcelVerified ? '#38bdf8' : (isParcelPickup ? '#fde047' : '#4ade80');
    ctx.save();
    ctx.fillStyle = ledCol; ctx.shadowColor = ledCol; ctx.shadowBlur = 7;
    ctx.beginPath(); ctx.arc(pr.x + 20, pr.y + 21, 3.2, 0, Math.PI * 2); ctx.arc(pr.x + pr.w - 20, pr.y + 21, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.fillStyle = isParcelPickup && !isParcelVerified ? '#090d16' : '#fef9c3';
    ctx.font = '800 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    const headerTxt = isParcelSendReady
      ? 'NADAWANIE PACZKI · ODŁÓŻ NA WOLNY SLOT!'
      : (isParcelVerified ? `ODBIÓR PACZKI · SZUKAJ KODU ${active.parcelCode}!` : `MAGAZYN PACZEK W KIOSKU (${slotCap} SLOTÓW)`);
    ctx.fillText(headerTxt, pr.x + pr.w * 0.5, pr.y + 25);

    const rowLetters = ['A', 'B', 'C'];
    const pulse = 0.55 + 0.45 * Math.sin(time * 6.2);

    for (let r = 0; r < 3; r++) {
      const sy = 118 + r * 110 + 93;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.50)'; ctx.fillRect(pr.x + 10, sy + 6, pr.w - 20, 7);
      ctx.fillStyle = getBrushedMetalPattern(ctx); ctx.fillRect(pr.x + 10, sy - 1, pr.w - 20, 8);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.30)'; ctx.fillRect(pr.x + 10, sy - 1, pr.w - 20, 1.5);

      for (let c = 0; c < 4; c++) {
        const idx = r * 4 + c;
        const sr = getParcelSlotRect(idx);
        const occupant = typeof dane.getParcelInSlot === 'function' ? dane.getParcelInSlot(session, idx) : null;

        if (idx >= slotCap) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.46)';
          roundedRect(ctx, sr.x + 2, sr.y + 2, sr.w - 4, sr.h - 4, 4); ctx.fill();
          ctx.strokeStyle = 'rgba(234, 179, 8, 0.28)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(234, 179, 8, 0.72)'; ctx.font = '800 8.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('REGAŁ PRO', sr.x + sr.w * 0.5, sr.y + sr.h * 0.54);
        } else if (!occupant) {
          if (isParcelSendReady) {
            ctx.fillStyle = `rgba(14, 165, 233, ${(0.16 + 0.14 * pulse).toFixed(2)})`;
            roundedRect(ctx, sr.x + 2, sr.y + 4, sr.w - 4, sr.h - 6, 5); ctx.fill();
            ctx.strokeStyle = '#38bdf8'; ctx.setLineDash([5, 4]); ctx.lineWidth = 2.0; ctx.stroke(); ctx.setLineDash([]);
            ctx.fillStyle = '#e0f2fe'; ctx.font = '800 8.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('ODŁÓŻ PACZKĘ', sr.x + sr.w * 0.5, sr.y + sr.h * 0.54);
          } else {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.30)';
            roundedRect(ctx, sr.x + 4, sr.y + 8, sr.w - 8, sr.h - 12, 4); ctx.fill();
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
            ctx.fillStyle = 'rgba(148, 163, 184, 0.50)'; ctx.font = '700 7.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('WOLNE (NADANIA)', sr.x + sr.w * 0.5, sr.y + sr.h * 0.54);
          }
        }

        ctx.fillStyle = (occupant && occupant.direction === 'send') ? '#38bdf8' : '#eab308';
        ctx.fillRect(sr.x + sr.w * 0.5 - 12, sy - 1, 24, 8);
        ctx.fillStyle = '#090d16'; ctx.font = '800 6.8px monospace'; ctx.textAlign = 'center';
        ctx.fillText(`${rowLetters[r]}${c + 1}`, sr.x + sr.w * 0.5, sy + 5.2);
      }
    }

    const parcels = (session.parcels || []).filter((p) => !p.pickedUp);
    let pickupCount = 0, sendCount = 0;
    for (let i = 0; i < parcels.length; i++) {
      const pc = parcels[i];
      if (pc.direction === 'send') sendCount++; else pickupCount++;
      if (state && state.dragging && state.dragging.kind === 'parcel' && state.dragging.parcelId === pc.id) continue;
      const slotIdx = typeof pc.slotIndex === 'number' ? pc.slotIndex : i;
      if (slotIdx < 0 || slotIdx >= slotCap) continue;
      const sr = getParcelSlotRect(slotIdx);
      const isSend = pc.direction === 'send';
      const showLabels = isSend || (isParcelVerified && Boolean(pc.decoyCode));
      const highlightMatch = !isSend && showLabels && hasProRack && active && pc.id === active.parcelId;
      drawParcelCardboard(ctx, pc, sr.x + 2, sr.y + 4, sr.w - 4, sr.h - 6, {
        isSend,
        blurred: !showLabels,
        displayCode: isSend ? pc.code : (pc.decoyCode || pc.code),
        city: pc.city || '',
        highlighted: highlightMatch && Math.sin(time * 6) > -0.3
      });
    }

    drawCabinetDoors(ctx, 42, 538, 594, 108, 3, true);
    ctx.fillStyle = 'rgba(9, 13, 22, 0.86)'; roundedRect(ctx, 126, 562, 426, 56, 5); ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.48)'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = '#e0f2fe'; ctx.font = '800 10.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PUNKT ODBIORU I NADAŃ MECEPY EXPRESS', 339, 584);
    ctx.fillStyle = '#94a3b8'; ctx.font = '600 9px Inter, sans-serif';
    ctx.fillText(`Odbiory: ${pickupCount} · Nadane (dla kuriera): ${sendCount} · Prowizja: ${hasProRack ? '6,50 / 7,00 zł' : '3,50 / 4,50 zł'}`, 339, 605);
    ctx.restore();
  }

  function drawLeftWing(ctx, session, state) {
    const dane = D();
    const ox = SHIFT_X;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.50)'; roundedRect(ctx, 88 + ox, 76, 628, 372, 6); ctx.fill();
    ctx.fillStyle = '#2d1a0b'; roundedRect(ctx, 84 + ox, 72, 628, 372, 6); ctx.fill();
    ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = getPegboardPattern(ctx); roundedRect(ctx, 94 + ox, 82, 608, 352, 4); ctx.fill();

    const innerShade = ctx.createLinearGradient(0, 82, 0, 114);
    innerShade.addColorStop(0, 'rgba(0, 0, 0, 0.48)'); innerShade.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = innerShade; ctx.fillRect(94 + ox, 82, 608, 32);

    const signG = ctx.createLinearGradient(0, 76, 0, 104);
    signG.addColorStop(0, '#1a753d'); signG.addColorStop(1, '#0e3a20');
    ctx.fillStyle = signG; roundedRect(ctx, 212 + ox, 76, 372, 28, 4); ctx.fill();
    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1.6; ctx.stroke();
    [[218 + ox, 82], [578 + ox, 82], [218 + ox, 98], [578 + ox, 98]].forEach(([rx, ry]) => {
      ctx.fillStyle = '#eab308'; ctx.beginPath(); ctx.arc(rx, ry, 2.0, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = '#fef9c3'; ctx.font = '800 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PRASA · ZDRAPKI 18+ · ART. CODZIENNE', 398 + ox, 94.5);

    [220, 330, 432].forEach((sy) => {
      ctx.fillStyle = 'rgba(0,0,0,0.48)'; ctx.fillRect(102 + ox, sy + 6, 592, 9);
      ctx.fillStyle = getBrushedMetalPattern(ctx); ctx.fillRect(102 + ox, sy - 2, 592, 9);
      ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.fillRect(102 + ox, sy - 2, 592, 1.4);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(102 + ox, sy + 5.6, 592, 1.4);
    });

    if (!dane.hasUpgrade(session, 'lic_press_scratch')) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.54)'; roundedRect(ctx, 134 + ox, 246, 444, 82, 5); ctx.fill();
      ctx.strokeStyle = 'rgba(230,184,92,0.34)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#cbd5e1'; ctx.font = '700 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('LICENCJA „ZDRAPKI 18+ I PRASA” — ODBLOKUJ W ULEPSZENIACH', 356 + ox, 290);
    }

    drawCabinetDoors(ctx, 720, 538, 648, 108, 3, false);
    ctx.fillStyle = 'rgba(12, 10, 8, 0.84)'; roundedRect(ctx, 844, 558, 400, 26, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(230, 184, 92, 0.34)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = 'rgba(230, 184, 92, 0.94)'; ctx.font = '800 9px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('LEWY DÓŁ POD LADĄ: KĄCIK GSM & SKARBY RETRO', 1044, 575);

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

    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)'; roundedRect(ctx, 807 + ox, 57, 782, 110, 4); ctx.fill();
    const cabG = ctx.createLinearGradient(0, 54, 0, 164);
    cabG.addColorStop(0, '#312218'); cabG.addColorStop(0.5, '#1d140e'); cabG.addColorStop(1, '#100a07');
    ctx.fillStyle = cabG; roundedRect(ctx, 804 + ox, 54, 782, 110, 4); ctx.fill();

    // Górna i dolna listwa podświetlenia LED nad półkami tytoniowymi
    const ledShelfG = ctx.createLinearGradient(0, 56, 0, 102);
    ledShelfG.addColorStop(0, 'rgba(254, 249, 195, 0.34)'); ledShelfG.addColorStop(1, 'rgba(254, 249, 195, 0)');
    ctx.fillStyle = ledShelfG; ctx.fillRect(808 + ox, 56, 774, 46);
    ctx.fillStyle = 'rgba(254, 249, 195, 0.80)'; ctx.fillRect(816 + ox, 55.5, 758, 2);

    const ledShelf2 = ctx.createLinearGradient(0, 112, 0, 146);
    ledShelf2.addColorStop(0, 'rgba(254, 249, 195, 0.16)'); ledShelf2.addColorStop(1, 'rgba(254, 249, 195, 0)');
    ctx.fillStyle = ledShelf2; ctx.fillRect(808 + ox, 112, 514, 34);

    ctx.strokeStyle = '#7a502b'; ctx.lineWidth = 2; roundedRect(ctx, 804 + ox, 54, 782, 110, 4); ctx.stroke();
    ctx.fillStyle = getBrushedMetalPattern(ctx);
    ctx.fillRect(808 + ox, 108, 774, 4.5);
    ctx.fillRect(808 + ox, 159, 514, 4.5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
    ctx.fillRect(808 + ox, 108, 774, 1.2);
    ctx.fillRect(808 + ox, 159, 514, 1.2);

    const cl = LAYOUT.clockRect;
    ctx.fillStyle = 'rgba(0,0,0,0.48)'; roundedRect(ctx, cl.x + 2, cl.y + 3, cl.w, cl.h, 5); ctx.fill();
    ctx.fillStyle = '#070b12'; roundedRect(ctx, cl.x, cl.y, cl.w, cl.h, 5); ctx.fill();
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 2; ctx.stroke();
    const dayProgress = clamp((session.dayTimeSec || 0) / Math.max(1, session.dayDurationSec || 420), 0, 1);
    const totalMins = Math.floor(7 * 60 + dayProgress * (13.5 * 60));
    const colon = Math.floor(time * 2) % 2 === 0 ? ':' : ' ';

    ctx.save();
    ctx.shadowColor = '#ef4444'; ctx.shadowBlur = 8;
    ctx.fillStyle = '#ef4444'; ctx.font = '800 17.5px "Space Grotesk", monospace'; ctx.textAlign = 'left';
    ctx.fillText(`${String(Math.floor(totalMins / 60)).padStart(2, '0')}${colon}${String(totalMins % 60).padStart(2, '0')}`, cl.x + 11, cl.y + 23);
    ctx.restore();

    ctx.fillStyle = '#fde047'; ctx.font = '700 10.5px "Space Grotesk", monospace'; ctx.textAlign = 'right';
    ctx.fillText(D().formatDatePl(session.date), cl.x + cl.w - 10, cl.y + 22);
    ctx.fillStyle = '#94a3b8'; ctx.font = '700 7.4px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`18+ = URODZONY DO ${String(session.date.d).padStart(2, '0')}.${String(session.date.m).padStart(2, '0')}.${session.date.y - 18}`, cl.x + cl.w * 0.5, cl.y + 40);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(cl.x + 3, cl.y + 2, cl.w - 6, 12);
    [[cl.x + 5, cl.y + 5], [cl.x + cl.w - 5, cl.y + 5], [cl.x + 5, cl.y + cl.h - 5], [cl.x + cl.w - 5, cl.y + cl.h - 5]].forEach(([sx, sy]) => {
      ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(sx, sy, 1.3, 0, Math.PI * 2); ctx.fill();
    });

    drawLightSwitchPRL(ctx, session, state, lighting, time);
    drawHiFiSpeakers(ctx, session, state, time);

    const rr = LAYOUT.radioRect;
    const isRadHover = state && state.hoverZone === 'radio';
    const radioOn = Boolean(state && state.radioOn);

    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(rr.x + 16, rr.y); ctx.lineTo(rr.x + 6, rr.y - 36); ctx.stroke();
    ctx.fillStyle = '#64748b';
    ctx.beginPath(); ctx.arc(rr.x + 12.5, rr.y - 12, 1.8, 0, Math.PI * 2); ctx.arc(rr.x + 9.2, rr.y - 24, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(rr.x + 6, rr.y - 36, 2.6, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = 'rgba(0,0,0,0.52)'; roundedRect(ctx, rr.x + 3, rr.y + 4, rr.w, rr.h, 6); ctx.fill();
    ctx.fillStyle = '#090d16'; ctx.fillRect(rr.x + 10, rr.y + rr.h - 1, 14, 3); ctx.fillRect(rr.x + rr.w - 24, rr.y + rr.h - 1, 14, 3);

    const rg = ctx.createLinearGradient(rr.x, rr.y, rr.x, rr.y + rr.h);
    rg.addColorStop(0, '#b36b2c'); rg.addColorStop(0.50, '#6e3a10'); rg.addColorStop(1, '#361a05');
    ctx.fillStyle = rg; roundedRect(ctx, rr.x, rr.y, rr.w, rr.h, 6); ctx.fill();
    ctx.fillStyle = 'rgba(255, 240, 200, 0.18)'; ctx.fillRect(rr.x + 4, rr.y + 1.5, rr.w - 8, 2.2);
    ctx.strokeStyle = isRadHover ? '#fde047' : '#241106'; ctx.lineWidth = isRadHover ? 2.2 : 1.8;
    roundedRect(ctx, rr.x, rr.y, rr.w, rr.h, 6); ctx.stroke();

    ctx.fillStyle = getBrushedMetalPattern(ctx);
    ctx.globalAlpha = 0.22; roundedRect(ctx, rr.x + 73, rr.y + 6, 50, 56, 3); ctx.fill(); ctx.globalAlpha = 1;

    ctx.fillStyle = '#181410'; roundedRect(ctx, rr.x + 8, rr.y + 8, 62, 52, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(234, 179, 8, 0.48)'; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.strokeStyle = 'rgba(130, 104, 76, 0.36)'; ctx.lineWidth = 0.9;
    for (let gy = rr.y + 12; gy < rr.y + 58; gy += 4.2) {
      ctx.beginPath(); ctx.moveTo(rr.x + 10, gy); ctx.lineTo(rr.x + 68, gy); ctx.stroke();
    }
    for (let gx = rr.x + 13; gx < rr.x + 68; gx += 6) {
      ctx.beginPath(); ctx.moveTo(gx, rr.y + 10); ctx.lineTo(gx, rr.y + 58); ctx.stroke();
    }
    ctx.fillStyle = '#eab308'; roundedRect(ctx, rr.x + 19, rr.y + 49, 40, 8, 1.5); ctx.fill();
    ctx.fillStyle = '#1c0f05'; ctx.font = '900 5.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('UNITRA', rr.x + 39, rr.y + 55);

    ctx.fillStyle = radioOn ? '#fef3c7' : '#2b3440';
    if (radioOn) { ctx.shadowColor = '#fde047'; ctx.shadowBlur = 9; }
    roundedRect(ctx, rr.x + 76, rr.y + 9, 44, 18, 2.5); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 0.8;
    for (let fx = rr.x + 80; fx <= rr.x + 116; fx += 6) {
      ctx.beginPath(); ctx.moveTo(fx, rr.y + 13); ctx.lineTo(fx, rr.y + 23); ctx.stroke();
    }
    if (radioOn) {
      const needleX = rr.x + 81 + ((state.radioStation || 0) * 5.0) % 36;
      ctx.fillStyle = '#dc2626'; ctx.fillRect(needleX, rr.y + 10, 2.2, 16);

      const eyeW = 6 + 6 * (0.5 + 0.5 * Math.sin(time * 8.2));
      ctx.fillStyle = '#052e16'; roundedRect(ctx, rr.x + 82, rr.y + 30, 32, 4.5, 2); ctx.fill();
      ctx.fillStyle = '#4ade80'; ctx.shadowColor = '#22c55e'; ctx.shadowBlur = 6;
      ctx.fillRect(rr.x + 84, rr.y + 31, eyeW, 2.5);
      ctx.fillRect(rr.x + 112 - eyeW, rr.y + 31, eyeW, 2.5);
      ctx.shadowBlur = 0;
    }

    [rr.x + 88, rr.x + 110].forEach((kx) => {
      ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(kx + 0.8, rr.y + 49, 7.6, 0, Math.PI * 2); ctx.fill();
      const kg = ctx.createRadialGradient(kx - 2, rr.y + 46, 1, kx, rr.y + 48, 7.5);
      kg.addColorStop(0, '#ffffff'); kg.addColorStop(0.55, '#cbd5e1'); kg.addColorStop(1, '#334155');
      ctx.fillStyle = kg; ctx.beginPath(); ctx.arc(kx, rr.y + 48, 7.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#0f172a'; ctx.fillRect(kx - 0.8, rr.y + 42, 1.6, 5);
    });

    const cr = LAYOUT.clothRect;
    const sway = Math.sin(time * 1.8) * 1.6;
    const dirtAlert = (session.windowDirt || 0) > 0.35;
    const isClothHover = state && state.hoverZone === 'cloth';

    const traceCloth = (oxS = 0, oyS = 0) => {
      ctx.beginPath();
      ctx.moveTo(cr.x + cr.w * 0.5 + oxS, cr.y + 7 + oyS);
      ctx.bezierCurveTo(cr.x + cr.w * 0.16 + oxS, cr.y + 28 + oyS, cr.x + 10 + sway + oxS, cr.y + 62 + oyS, cr.x + 7 + sway + oxS, cr.y + cr.h - 7 + oyS);
      ctx.quadraticCurveTo(cr.x + cr.w * 0.34 + sway + oxS, cr.y + cr.h + 2 + oyS, cr.x + cr.w * 0.52 + sway + oxS, cr.y + cr.h - 4 + oyS);
      ctx.quadraticCurveTo(cr.x + cr.w * 0.74 + sway + oxS, cr.y + cr.h + 4 + oyS, cr.x + cr.w - 7 + sway + oxS, cr.y + cr.h - 10 + oyS);
      ctx.bezierCurveTo(cr.x + cr.w - 11 + sway * 0.5 + oxS, cr.y + 56 + oyS, cr.x + cr.w * 0.84 + oxS, cr.y + 26 + oyS, cr.x + cr.w * 0.5 + oxS, cr.y + 7 + oyS);
      ctx.closePath();
    };

    traceCloth(4, 5);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)'; ctx.fill();

    traceCloth(0, 0);
    const clG = ctx.createLinearGradient(cr.x + 8, cr.y + 12, cr.x + cr.w - 8, cr.y + cr.h);
    clG.addColorStop(0, '#7dd3fc');
    clG.addColorStop(0.28, '#0ea5e9');
    clG.addColorStop(0.55, '#0284c7');
    clG.addColorStop(0.78, '#38bdf8');
    clG.addColorStop(1, '#0369a1');
    ctx.fillStyle = clG; ctx.fill();

    ctx.save();
    traceCloth(0, 0); ctx.clip();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.14)'; ctx.lineWidth = 0.7;
    for (let gy = cr.y + 14; gy < cr.y + cr.h; gy += 5) {
      ctx.beginPath(); ctx.moveTo(cr.x + 4, gy); ctx.lineTo(cr.x + cr.w - 4, gy); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(7, 36, 62, 0.44)'; ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cr.x + cr.w * 0.5, cr.y + 12);
    ctx.quadraticCurveTo(cr.x + cr.w * 0.34 + sway * 0.5, cr.y + 52, cr.x + cr.w * 0.30 + sway, cr.y + cr.h - 4);
    ctx.moveTo(cr.x + cr.w * 0.5, cr.y + 12);
    ctx.quadraticCurveTo(cr.x + cr.w * 0.64 + sway * 0.6, cr.y + 54, cr.x + cr.w * 0.66 + sway, cr.y + cr.h - 5);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(224, 242, 254, 0.42)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cr.x + cr.w * 0.46, cr.y + 15);
    ctx.quadraticCurveTo(cr.x + cr.w * 0.24 + sway * 0.4, cr.y + 52, cr.x + cr.w * 0.21 + sway, cr.y + cr.h - 7);
    ctx.stroke();
    ctx.restore();

    traceCloth(0, 0);
    ctx.strokeStyle = (dirtAlert || isClothHover) ? '#fde047' : '#0c4a6e';
    ctx.lineWidth = (dirtAlert || isClothHover) ? 2.2 : 1.5; ctx.stroke();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)'; ctx.setLineDash([2.5, 2.5]); ctx.lineWidth = 0.8; ctx.stroke(); ctx.setLineDash([]);

    ctx.fillStyle = '#334155'; roundedRect(ctx, cr.x + cr.w * 0.5 - 6.5, cr.y - 4, 13, 12, 3); ctx.fill();
    ctx.fillStyle = '#94a3b8'; ctx.fillRect(cr.x + cr.w * 0.5 - 4.5, cr.y - 2, 1.5, 1.5); ctx.fillRect(cr.x + cr.w * 0.5 + 3, cr.y - 2, 1.5, 1.5);
    ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(cr.x + cr.w * 0.5, cr.y + 4, 3.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 0.9; ctx.stroke();

    ctx.fillStyle = dirtAlert ? '#fef08a' : '#e0f2fe'; ctx.font = '800 8px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(dirtAlert ? 'PRZETRZYJ!' : 'SZMATKA', cr.x + cr.w * 0.5, cr.y + cr.h + 13);
    ctx.restore();
  }

  function drawRightWing(ctx, session, state, time) {
    const dane = D();
    const fr = LAYOUT.fridgeRect;
    ctx.save();

    ctx.fillStyle = 'rgba(0, 0, 0, 0.54)'; roundedRect(ctx, fr.x + 5, fr.y + 6, fr.w, fr.h, 8); ctx.fill();
    ctx.fillStyle = getBrushedMetalPattern(ctx); roundedRect(ctx, fr.x, fr.y, fr.w, fr.h, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)'; ctx.fillRect(fr.x + 6, fr.y + 1.5, fr.w - 12, 2.2);
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 2.5; roundedRect(ctx, fr.x, fr.y, fr.w, fr.h, 8); ctx.stroke();

    const hdrG = ctx.createLinearGradient(fr.x, fr.y + 10, fr.x, fr.y + 44);
    hdrG.addColorStop(0, '#0ea5e9'); hdrG.addColorStop(1, '#0369a1');
    ctx.fillStyle = hdrG; roundedRect(ctx, fr.x + 12, fr.y + 10, fr.w - 24, 34, 4); ctx.fill();
    ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '800 13px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ZIMNE NAPOJE · MAŁPKI 18+', fr.x + fr.w * 0.5 - 24, fr.y + 32);

    ctx.fillStyle = '#071422'; roundedRect(ctx, fr.x + fr.w - 64, fr.y + 16, 46, 22, 3); ctx.fill();
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1; ctx.stroke();
    ctx.save();
    ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 6;
    ctx.fillStyle = '#7dd3fc'; ctx.font = '800 10.5px "Space Grotesk", monospace'; ctx.textAlign = 'center';
    ctx.fillText('+4°C', fr.x + fr.w - 41, fr.y + 31);
    ctx.restore();

    const inX = fr.x + 14, inY = fr.y + 52, inW = fr.w - 28, inH = fr.h - 68;
    const inG = ctx.createLinearGradient(inX, inY, inX + inW, inY);
    inG.addColorStop(0, '#0d324f'); inG.addColorStop(0.5, '#071b2e'); inG.addColorStop(1, '#0d324f');
    ctx.fillStyle = inG; roundedRect(ctx, inX, inY, inW, inH, 4); ctx.fill();

    // Delikatny chłodny gradient LED z boków wnętrza lodówki
    const sideL = ctx.createLinearGradient(inX, 0, inX + 54, 0);
    sideL.addColorStop(0, 'rgba(125, 211, 252, 0.24)'); sideL.addColorStop(1, 'rgba(125, 211, 252, 0)');
    ctx.fillStyle = sideL; ctx.fillRect(inX + 4, inY + 4, 54, inH - 8);
    const sideR = ctx.createLinearGradient(inX + inW, 0, inX + inW - 54, 0);
    sideR.addColorStop(0, 'rgba(125, 211, 252, 0.24)'); sideR.addColorStop(1, 'rgba(125, 211, 252, 0)');
    ctx.fillStyle = sideR; ctx.fillRect(inX + inW - 58, inY + 4, 54, inH - 8);

    ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
    for (let vx = inX + 46; vx < inX + inW - 46; vx += 14) ctx.fillRect(vx, inY + 5, 8, 4);

    ctx.fillStyle = 'rgba(186, 230, 253, 0.88)';
    ctx.fillRect(inX + 2, inY + 6, 3.5, inH - 12);
    ctx.fillRect(inX + inW - 5.5, inY + 6, 3.5, inH - 12);

    [224, 364, 508].forEach((sy) => {
      ctx.fillStyle = 'rgba(0,0,0,0.50)'; ctx.fillRect(inX + 4, sy + 5, inW - 8, 6);
      ctx.fillStyle = '#cbd5e1'; ctx.fillRect(inX + 4, sy, inW - 8, 5.5);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(inX + 4, sy, inW - 8, 1.5);
    });

    // Dolna kratka agregatu lodówki
    ctx.fillStyle = '#0f172a';
    for (let vx = fr.x + 28; vx < fr.x + fr.w - 28; vx += 18) {
      roundedRect(ctx, vx, fr.y + fr.h - 10, 12, 4.5, 1.5); ctx.fill();
    }

    ctx.fillStyle = '#475569';
    roundedRect(ctx, fr.x + 2, fr.y + 184, 10, 10, 2); ctx.fill();
    roundedRect(ctx, fr.x + 2, fr.y + 298, 10, 10, 2); ctx.fill();
    const hndG = ctx.createLinearGradient(fr.x + 3, 0, fr.x + 10, 0);
    hndG.addColorStop(0, '#94a3b8'); hndG.addColorStop(0.45, '#ffffff'); hndG.addColorStop(1, '#64748b');
    ctx.fillStyle = hndG; roundedRect(ctx, fr.x + 3, fr.y + 188, 7, 118, 3.5); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#64748b';
    roundedRect(ctx, fr.x + fr.w - 4, fr.y + 84, 5, 18, 1.5); ctx.fill();
    roundedRect(ctx, fr.x + fr.w - 4, fr.y + fr.h - 46, 5, 18, 1.5); ctx.fill();

    const cr = LAYOUT.coffeeRect;
    if (dane.hasUpgrade(session, 'eq_coffee')) {
      [cr.x + 24, cr.x + cr.w - 44].forEach((cx, idx) => {
        ctx.fillStyle = '#e2e8f0'; roundedRect(ctx, cx, cr.y - 16, 20, 16, 3); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.fillRect(cx + 3, cr.y - 15, 5, 14);
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; roundedRect(ctx, cx, cr.y - 16, 20, 16, 3); ctx.stroke();
        ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(cx + 20, cr.y - 8, 4.2, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
        // Subtelny opar ciepła znad podgrzewacza filiżanek
        const wA = 0.08 + 0.08 * Math.sin(time * 2.2 + idx * 2.1);
        ctx.strokeStyle = `rgba(255, 248, 230, ${wA.toFixed(2)})`; ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx + 10, cr.y - 18);
        ctx.quadraticCurveTo(cx + 6 + Math.sin(time * 2.6 + idx) * 3, cr.y - 28, cx + 11, cr.y - 36);
        ctx.stroke();
      });

      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cr.x + 16, cr.y); ctx.lineTo(cr.x + 16, cr.y - 12); ctx.lineTo(cr.x + cr.w - 16, cr.y - 12); ctx.lineTo(cr.x + cr.w - 16, cr.y);
      ctx.stroke();

      const hopX = cr.x + cr.w * 0.5 - 38, hopY = cr.y - 38, hopW = 76, hopH = 40;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
      ctx.beginPath(); ctx.moveTo(hopX + 8, hopY + hopH); ctx.lineTo(hopX, hopY); ctx.lineTo(hopX + hopW, hopY); ctx.lineTo(hopX + hopW - 8, hopY + hopH); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.clip();
      for (let bi = 0; bi < 32; bi++) {
        const bx = hopX + 8 + ((bi * 17) % (hopW - 16));
        const by = hopY + 14 + ((bi * 13) % (hopH - 14));
        ctx.fillStyle = (bi % 3 === 0) ? '#5c2d16' : ((bi % 3 === 1) ? '#3b1808' : '#78350f');
        ctx.beginPath(); ctx.ellipse(bx, by, 4.2, 2.8, (bi % 5) * 0.4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.fillRect(hopX + 7, hopY + 2, 10, hopH - 4);
      ctx.restore();
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.58)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(hopX + 8, hopY + hopH); ctx.lineTo(hopX, hopY); ctx.lineTo(hopX + hopW, hopY); ctx.lineTo(hopX + hopW - 8, hopY + hopH); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = '#0f172a'; roundedRect(ctx, hopX - 3, hopY - 5, hopW + 6, 7, 2.5); ctx.fill();
      ctx.fillStyle = '#64748b'; roundedRect(ctx, hopX + hopW * 0.5 - 8, hopY - 8, 16, 3.5, 1.5); ctx.fill();

      ctx.fillStyle = 'rgba(0,0,0,0.48)'; roundedRect(ctx, cr.x + 4, cr.y + 5, cr.w, cr.h, 8); ctx.fill();
      const cofG = ctx.createLinearGradient(cr.x, cr.y, cr.x + cr.w, cr.y);
      cofG.addColorStop(0, '#526278'); cofG.addColorStop(0.45, '#334155'); cofG.addColorStop(1, '#1a2332');
      ctx.fillStyle = cofG; roundedRect(ctx, cr.x, cr.y, cr.w, cr.h, 8); ctx.fill();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.2; ctx.stroke();

      ctx.fillStyle = '#090d16'; roundedRect(ctx, cr.x + 10, cr.y + 10, cr.w - 20, 46, 4); ctx.fill();
      ctx.fillStyle = '#f59e0b'; ctx.font = '800 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('MECEPY CAFFÈ', cr.x + cr.w * 0.5 - 12, cr.y + 27);
      ['#22c55e', '#f59e0b', '#38bdf8', '#ef4444'].forEach((col, i) => {
        ctx.fillStyle = col; roundedRect(ctx, cr.x + 20 + i * 28, cr.y + 36, 18, 9, 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(cr.x + 21 + i * 28, cr.y + 37, 16, 2.2);
      });

      const mgX = cr.x + cr.w - 28, mgY = cr.y + 34;
      ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(mgX, mgY, 10.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mgX, mgY, 7.5, Math.PI * 1.15, Math.PI * 1.72); ctx.stroke();
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mgX, mgY, 7.5, Math.PI * 1.72, Math.PI * 2.02); ctx.stroke();
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(mgX, mgY, 10.5, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(mgX, mgY); ctx.lineTo(mgX + 4.8, mgY - 4.8); ctx.stroke();
      ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(mgX, mgY, 1.5, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#070b12'; roundedRect(ctx, cr.x + 14, cr.y + 92, cr.w - 28, 178, 5); ctx.fill();
      const bayGlow = ctx.createLinearGradient(0, cr.y + 92, 0, cr.y + 210);
      bayGlow.addColorStop(0, 'rgba(251, 191, 36, 0.32)'); bayGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = bayGlow; ctx.fillRect(cr.x + 16, cr.y + 94, cr.w - 32, 118);

      ctx.fillStyle = '#94a3b8';
      roundedRect(ctx, cr.x + 42, cr.y + 92, 34, 14, 2); ctx.fill();
      roundedRect(ctx, cr.x + cr.w - 76, cr.y + 92, 34, 14, 2); ctx.fill();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cr.x + cr.w - 24, cr.y + 98); ctx.lineTo(cr.x + cr.w - 18, cr.y + 158); ctx.stroke();
      ctx.fillStyle = '#0f172a'; roundedRect(ctx, cr.x + cr.w - 24, cr.y + 122, 7, 14, 2); ctx.fill();

      const stA = 0.16 + 0.14 * Math.sin(time * 3.1);
      ctx.strokeStyle = `rgba(248, 250, 252, ${stA.toFixed(2)})`; ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cr.x + cr.w - 18, cr.y + 162);
      ctx.quadraticCurveTo(cr.x + cr.w - 24 + Math.sin(time * 4) * 3, cr.y + 178, cr.x + cr.w - 16, cr.y + 194);
      ctx.stroke();

      ctx.fillStyle = getBrushedMetalPattern(ctx);
      ctx.fillRect(cr.x + 16, cr.y + 254, cr.w - 32, 14);
      ctx.fillStyle = '#0f172a';
      for (let gx = cr.x + 22; gx < cr.x + cr.w - 24; gx += 10) ctx.fillRect(gx, cr.y + 258, 5, 6);
    } else {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.48)'; roundedRect(ctx, cr.x, cr.y + 40, cr.w, cr.h - 40, 6); ctx.fill();
      ctx.strokeStyle = 'rgba(230, 184, 92, 0.36)'; ctx.setLineDash([6, 5]); ctx.lineWidth = 1.6; ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#cbd5e1'; ctx.font = '700 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('MIEJSCE NA EKSPRES', cr.x + cr.w * 0.5, cr.y + 156);
    }

    drawCabinetDoors(ctx, 2340, 548, 686, 98, 3, false);
    ctx.fillStyle = 'rgba(12, 10, 8, 0.84)'; roundedRect(ctx, 2483, 561, 400, 24, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(230, 184, 92, 0.34)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = 'rgba(230, 184, 92, 0.94)'; ctx.font = '800 9px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PRAWY DÓŁ POD LADĄ: KRAM OSIEDLOWY & SPIŻARNIA', 2683, 577);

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
    const allProds = P() ? P().getAllProducts() : dane.PRODUCTS;
    const dyn = dane.getDynamicRightShelfSlots(allProds);
    const pr = dyn.panelRect;

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.50)'; roundedRect(ctx, pr.x + 5, pr.y + 6, pr.w, pr.h, 6); ctx.fill();
    ctx.fillStyle = '#25170e'; roundedRect(ctx, pr.x, pr.y, pr.w, pr.h, 6); ctx.fill();
    ctx.save();
    roundedRect(ctx, pr.x + 3, pr.y + 3, pr.w - 6, pr.h - 6, 4); ctx.clip();
    ctx.fillStyle = getWoodPattern(ctx); ctx.globalAlpha = 0.48; ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
    ctx.globalAlpha = 1;
    // Górna ciepła listwa LED oświetlająca półki regału
    ctx.fillStyle = 'rgba(254, 240, 138, 0.65)'; ctx.fillRect(pr.x + 18, pr.y + 22, pr.w - 36, 2.2);
    const topGlow = ctx.createLinearGradient(0, pr.y + 22, 0, pr.y + 92);
    topGlow.addColorStop(0, 'rgba(254, 240, 138, 0.20)'); topGlow.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = topGlow; ctx.fillRect(pr.x + 6, pr.y + 22, pr.w - 12, 70);
    ctx.restore();
    ctx.strokeStyle = '#7a502b'; ctx.lineWidth = 2.4; roundedRect(ctx, pr.x, pr.y, pr.w, pr.h, 6); ctx.stroke();

    ctx.fillStyle = '#183d2e'; roundedRect(ctx, pr.x + 36, pr.y - 4, pr.w - 72, 26, 4); ctx.fill();
    ctx.strokeStyle = '#e6b85c'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#fef3c7'; ctx.font = '800 10.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('NOWY REGAŁ · PRZEKĄSKI · YERBA · PĄCZKI & HOT-DOGI', pr.x + pr.w * 0.5, pr.y + 13);

    for (let r = 0; r < dyn.totalRows; r++) {
      const sy = dyn.originY + r * (dyn.slotH + dyn.gapY) + dyn.slotH;
      if (sy > pr.y + pr.h - 4) break;
      ctx.fillStyle = 'rgba(0,0,0,0.50)'; ctx.fillRect(pr.x + 10, sy + 4, pr.w - 20, 8);
      ctx.fillStyle = getBrushedMetalPattern(ctx); ctx.fillRect(pr.x + 10, sy - 2, pr.w - 20, 8);
      ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.fillRect(pr.x + 10, sy - 2, pr.w - 20, 1.4);
      ctx.fillStyle = '#475569';
      ctx.fillRect(pr.x + 10, sy + 5, 6, 8);
      ctx.fillRect(pr.x + pr.w - 16, sy + 5, 6, 8);
    }

    drawCabinetDoors(ctx, 3104, 538, 536, 108, 2, false);
    ctx.fillStyle = 'rgba(12, 10, 8, 0.78)'; roundedRect(ctx, 3222, 584, 300, 24, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(230, 184, 92, 0.30)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = 'rgba(230, 184, 92, 0.86)'; ctx.font = '800 9px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ZAPLECZE ROZBUDOWY KIOSKU', 3372, 600);
    ctx.restore();
  }

  function drawBasicsRackWing(ctx) {
    const dane = D();
    if (!dane || typeof dane.getDynamicBasicsShelfSlots !== 'function') return;
    const allProds = P() ? P().getAllProducts() : dane.PRODUCTS;
    const dyn = dane.getDynamicBasicsShelfSlots(allProds);
    const pr = dyn.panelRect;

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.50)'; roundedRect(ctx, pr.x + 5, pr.y + 6, pr.w, pr.h, 6); ctx.fill();
    ctx.fillStyle = '#24170e'; roundedRect(ctx, pr.x, pr.y, pr.w, pr.h, 6); ctx.fill();

    ctx.save();
    roundedRect(ctx, pr.x + 3, pr.y + 3, pr.w - 6, pr.h - 6, 4); ctx.clip();
    ctx.fillStyle = getWoodPattern(ctx); ctx.globalAlpha = 0.44; ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
    ctx.globalAlpha = 1;
    // Świeża szmaragdowa listwa LED pod szyldem Stojaka Podstawowego
    ctx.fillStyle = 'rgba(134, 239, 172, 0.65)'; ctx.fillRect(pr.x + 20, pr.y + 22, pr.w - 40, 2.2);
    const topGlow = ctx.createLinearGradient(0, pr.y + 22, 0, pr.y + 92);
    topGlow.addColorStop(0, 'rgba(134, 239, 172, 0.18)'); topGlow.addColorStop(1, 'rgba(134, 239, 172, 0)');
    ctx.fillStyle = topGlow; ctx.fillRect(pr.x + 6, pr.y + 22, pr.w - 12, 70);
    ctx.restore();

    ctx.strokeStyle = '#7a502b'; ctx.lineWidth = 2.4; roundedRect(ctx, pr.x, pr.y, pr.w, pr.h, 6); ctx.stroke();

    ctx.fillStyle = '#14532d'; roundedRect(ctx, pr.x + 42, pr.y - 4, pr.w - 84, 26, 4); ctx.fill();
    ctx.strokeStyle = '#86efac'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#dcfce7'; ctx.font = '800 10.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('STOJAK PODSTAWOWY · ARTYKUŁY CODZIENNE & NOWE LICENCJE', pr.x + pr.w * 0.5, pr.y + 13);

    for (let r = 0; r < dyn.totalRows; r++) {
      const sy = dyn.originY + r * (dyn.slotH + dyn.gapY) + dyn.slotH;
      if (sy > pr.y + pr.h - 4) break;
      ctx.fillStyle = 'rgba(0,0,0,0.50)'; ctx.fillRect(pr.x + 10, sy + 4, pr.w - 20, 8);
      ctx.fillStyle = getBrushedMetalPattern(ctx); ctx.fillRect(pr.x + 10, sy - 2, pr.w - 20, 8);
      ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.fillRect(pr.x + 10, sy - 2, pr.w - 20, 1.4);
      ctx.fillStyle = '#475569';
      ctx.fillRect(pr.x + 10, sy + 5, 6, 8);
      ctx.fillRect(pr.x + pr.w - 16, sy + 5, 6, 8);
    }

    if (Array.isArray(dyn.emptySlots)) {
      for (let i = 0; i < dyn.emptySlots.length; i++) {
        const es = dyn.emptySlots[i];
        ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
        roundedRect(ctx, es.x + 3, es.y + 6, es.w - 6, es.h - 10, 5); ctx.fill();
        ctx.strokeStyle = 'rgba(134, 239, 172, 0.24)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.1; ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(148, 163, 184, 0.62)'; ctx.font = '800 7.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('WOLNE MIEJSCE', es.x + es.w * 0.5, es.y + es.h * 0.48);
        ctx.fillStyle = 'rgba(134, 239, 172, 0.48)'; ctx.font = '600 6.8px Inter, sans-serif';
        ctx.fillText('KOLEJNA LICENCJA', es.x + es.w * 0.5, es.y + es.h * 0.64);
      }
    }

    drawCabinetDoors(ctx, 3708, 538, 616, 108, 3, false);
    ctx.fillStyle = 'rgba(12, 10, 8, 0.80)'; roundedRect(ctx, 3836, 584, 360, 24, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(134, 239, 172, 0.36)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = 'rgba(187, 247, 208, 0.88)'; ctx.font = '800 9px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('MAGAZYN PODSTAWOWY · REZERWA NA NOWE LICENCJE', 4016, 600);
    ctx.restore();
  }

  function drawCounterRackFixture(ctx, session) {
    const dane = D();
    if (!dane || typeof dane.getDynamicCounterRackSlots !== 'function') return;
    const allProds = P() ? P().getAllProducts() : dane.PRODUCTS;
    const dyn = dane.getDynamicCounterRackSlots(allProds);
    const pr = dyn.panelRect;
    const unlocked = dane.hasUpgrade(session, 'lic_basic_desk');

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
    roundedRect(ctx, pr.x + 3, pr.y + 4, pr.w, pr.h, 6); ctx.fill();

    const trayG = ctx.createLinearGradient(pr.x, pr.y, pr.x, pr.y + pr.h);
    trayG.addColorStop(0, '#3e2717'); trayG.addColorStop(1, '#1d120a');
    ctx.fillStyle = trayG;
    roundedRect(ctx, pr.x, pr.y, pr.w, pr.h, 6); ctx.fill();
    ctx.strokeStyle = unlocked ? '#e6b85c' : 'rgba(230, 184, 92, 0.42)';
    ctx.lineWidth = unlocked ? 1.8 : 1.3; ctx.stroke();

    ctx.fillStyle = unlocked ? '#183d2e' : '#1e293b';
    roundedRect(ctx, pr.x + pr.w * 0.5 - 118, pr.y - 5, 236, 15, 3); ctx.fill();
    ctx.strokeStyle = unlocked ? '#fde047' : 'rgba(148, 163, 184, 0.42)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = unlocked ? '#fef08a' : '#cbd5e1';
    ctx.font = '800 7.6px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(unlocked ? 'EKSPOZYTOR PRZY KASIE · DROBIAZGI' : 'EKSPOZYTOR PRZY KASIE (LICENCJA 45 zł)', pr.x + pr.w * 0.5, pr.y + 5.4);

    for (let c = 1; c < dyn.colsPerRow; c++) {
      const dx = dyn.originX + c * (dyn.slotW + dyn.gapX) - dyn.gapX * 0.5;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.28)';
      ctx.fillRect(dx - 1, pr.y + 11, 2, pr.h - 15);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(dx - 0.5, pr.y + 11, 0.8, pr.h - 15);
    }

    // Przejrzysty frontowy rant z fazowanego akrylu
    const acrylicG = ctx.createLinearGradient(0, pr.y + pr.h - 8, 0, pr.y + pr.h - 2);
    acrylicG.addColorStop(0, 'rgba(224, 242, 254, 0.28)');
    acrylicG.addColorStop(1, 'rgba(224, 242, 254, 0.08)');
    ctx.fillStyle = acrylicG;
    ctx.fillRect(pr.x + 5, pr.y + pr.h - 7, pr.w - 10, 5);
    ctx.restore();
  }

  function drawCounterBaseAndBlat(ctx, lighting) {
    const cy = LAYOUT.counterY;
    ctx.save();
    const underBg = ctx.createLinearGradient(0, cy + 78, 0, WORLD_H);
    underBg.addColorStop(0, '#120e0b');
    underBg.addColorStop(0.35, '#191410');
    underBg.addColorStop(1, '#0d0a08');
    ctx.fillStyle = underBg; ctx.fillRect(0, cy + 78, WORLD_W, WORLD_H - (cy + 78));

    const overhangAO = ctx.createLinearGradient(0, cy + 84, 0, cy + 108);
    overhangAO.addColorStop(0, 'rgba(0, 0, 0, 0.72)'); overhangAO.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = overhangAO; ctx.fillRect(0, cy + 84, WORLD_W, 24);

    ctx.fillStyle = getCounterLaminatePattern(ctx); ctx.fillRect(0, cy, WORLD_W, 82);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)'; ctx.fillRect(0, cy, WORLD_W, 5.5);

    // Miękki połysk dzienny i lamp odbijający się w laminacie lady
    const lampPow = lighting ? lighting.lampPower : 0.5;
    const sheenG = ctx.createLinearGradient(0, cy + 6, 0, cy + 44);
    sheenG.addColorStop(0, `rgba(255, 248, 232, ${(0.14 + lampPow * 0.08).toFixed(3)})`);
    sheenG.addColorStop(1, 'rgba(255, 248, 232, 0)');
    ctx.fillStyle = sheenG; ctx.fillRect(0, cy + 6, WORLD_W, 38);

    // Odbicie światła z okienka bezpośrednio na centralnym odcinku lady
    const wr = LAYOUT.windowRect;
    const winRefA = clamp(0.18 - (lighting ? lighting.naturalDarkness * 0.16 : 0), 0.03, 0.22);
    const winRefG = ctx.createRadialGradient(wr.x + wr.w * 0.5, cy + 18, 20, wr.x + wr.w * 0.5, cy + 32, 310);
    winRefG.addColorStop(0, `rgba(224, 242, 254, ${winRefA.toFixed(3)})`);
    winRefG.addColorStop(1, 'rgba(224, 242, 254, 0)');
    ctx.fillStyle = winRefG; ctx.fillRect(wr.x - 40, cy, wr.w + 80, 76);

    // Metalowy rant frontowy z mosiądzowanym paskiem
    ctx.fillStyle = getBrushedMetalPattern(ctx); ctx.fillRect(0, cy + 76, WORLD_W, 11);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)'; ctx.fillRect(0, cy + 76, WORLD_W, 1.6);
    ctx.fillStyle = 'rgba(230, 184, 92, 0.28)'; ctx.fillRect(0, cy + 80.5, WORLD_W, 1.8);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)'; ctx.fillRect(0, cy + 85.5, WORLD_W, 1.6);
    ctx.restore();
  }

  function drawCounterFixtures(ctx, session, state) {
    ctx.save();

    const tr = LAYOUT.trayRect;
    ctx.fillStyle = 'rgba(0,0,0,0.48)'; roundedRect(ctx, tr.x + 2, tr.y + 3, tr.w, tr.h, 10); ctx.fill();
    ctx.fillStyle = '#475569'; roundedRect(ctx, tr.x, tr.y, tr.w, tr.h, 10); ctx.fill();
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = getBrushedMetalPattern(ctx); roundedRect(ctx, tr.x + 8, tr.y + 7, tr.w - 16, tr.h - 14, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.46)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.30)'; ctx.lineWidth = 1.0;
    roundedRect(ctx, tr.x + 12, tr.y + 11, tr.w - 24, tr.h - 22, 5); ctx.stroke();

    if (state && state.dragging) {
      const drag = state.dragging;
      if (drag.kind === 'parcel' || drag.kind === 'product') {
        ctx.strokeStyle = drag.kind === 'parcel' ? '#fde047' : (drag.scanned ? '#4ade80' : 'rgba(251, 146, 60, 0.65)');
        ctx.lineWidth = drag.scanned ? 3.2 : 2.0;
        roundedRect(ctx, tr.x - 2, tr.y - 2, tr.w + 4, tr.h + 4, 11); ctx.stroke();
      }
    }

    const nb = LAYOUT.notebookRect;
    const isNbHover = state && state.hoverZone === 'notebook';
    ctx.fillStyle = 'rgba(0,0,0,0.48)'; roundedRect(ctx, nb.x + 3, nb.y + 4, nb.w, nb.h, 4); ctx.fill();
    ctx.fillStyle = '#cbd5e1'; roundedRect(ctx, nb.x + 2, nb.y + 2, nb.w, nb.h, 4); ctx.fill();
    const nbG = ctx.createLinearGradient(nb.x, nb.y, nb.x, nb.y + nb.h);
    nbG.addColorStop(0, '#2563eb'); nbG.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = nbG; roundedRect(ctx, nb.x, nb.y, nb.w, nb.h, 4); ctx.fill();
    ctx.strokeStyle = isNbHover ? '#fde047' : '#0f172a'; ctx.lineWidth = isNbHover ? 2.2 : 1.3; ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(nb.x + 5, nb.y + 5); ctx.lineTo(nb.x + nb.w - 5, nb.y + 5);
    ctx.lineTo(nb.x + nb.w - 5, nb.y + nb.h - 11); ctx.lineTo(nb.x + nb.w - 12, nb.y + nb.h - 4);
    ctx.lineTo(nb.x + 5, nb.y + nb.h - 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath(); ctx.moveTo(nb.x + nb.w - 5, nb.y + nb.h - 11); ctx.lineTo(nb.x + nb.w - 12, nb.y + nb.h - 11); ctx.lineTo(nb.x + nb.w - 12, nb.y + nb.h - 4); ctx.closePath(); ctx.fill();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.30)'; ctx.lineWidth = 0.6;
    for (let gy = nb.y + 10; gy < nb.y + nb.h - 5; gy += 6) { ctx.beginPath(); ctx.moveTo(nb.x + 6, gy); ctx.lineTo(nb.x + nb.w - 6, gy); ctx.stroke(); }
    for (let gx = nb.x + 12; gx < nb.x + nb.w - 6; gx += 8) { ctx.beginPath(); ctx.moveTo(gx, nb.y + 6); ctx.lineTo(gx, nb.y + nb.h - 5); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.38)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(nb.x + 13, nb.y + 6); ctx.lineTo(nb.x + 13, nb.y + nb.h - 5); ctx.stroke();

    for (let sx = nb.x + 9; sx < nb.x + nb.w - 6; sx += 9) {
      ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(sx + 1.5, nb.y + 6.2, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#cbd5e1'; roundedRect(ctx, sx, nb.y - 2.5, 3, 8, 1.2); ctx.fill();
    }
    ctx.fillStyle = '#1e3a8a'; ctx.font = '900 7.8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('HURTOWNIA', nb.x + nb.w * 0.5, nb.y + 22);
    ctx.fillStyle = '#475569'; ctx.font = '700 6.8px Inter, sans-serif';
    ctx.fillText('ZAMÓW / HIT', nb.x + nb.w * 0.5, nb.y + 34);

    ctx.save();
    ctx.translate(nb.x + nb.w - 6, nb.y + 20); ctx.rotate(0.45);
    ctx.fillStyle = 'rgba(0,0,0,0.34)'; roundedRect(ctx, -1, -13, 4.2, 28, 1.5); ctx.fill();
    ctx.fillStyle = '#0284c7'; roundedRect(ctx, -2, -14, 3.8, 25, 1.4); ctx.fill();
    ctx.fillStyle = '#cbd5e1'; ctx.fillRect(1.2, -11, 1.2, 10);
    ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.moveTo(-2, 11); ctx.lineTo(1.8, 11); ctx.lineTo(0, 16); ctx.closePath(); ctx.fill();
    ctx.restore();

    const dr = LAYOUT.deliveriesRect;
    const drBg = ctx.createLinearGradient(dr.x, dr.y, dr.x, dr.y + dr.h);
    drBg.addColorStop(0, 'rgba(9, 14, 22, 0.84)'); drBg.addColorStop(1, 'rgba(18, 26, 38, 0.72)');
    ctx.fillStyle = drBg; roundedRect(ctx, dr.x, dr.y, dr.w, dr.h, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(217, 155, 82, 0.38)'; ctx.lineWidth = 1.4; ctx.stroke();

    const dels = session.deliveries || [];
    if (dels.length === 0) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.64)'; ctx.font = '700 9.5px Inter, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('POD LADĄ: TORBY · ZAPAŁKI · DOSTAWY', dr.x + dr.w * 0.5, dr.y + 34);
    } else {
      for (let i = 0; i < Math.min(3, dels.length); i++) {
        const box = dels[i];
        const prod = D().PRODUCT_MAP.get(box.prodId) || (P() && P().getProductById(box.prodId));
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
    ctx.fillStyle = 'rgba(0,0,0,0.56)'; roundedRect(ctx, br.x + 5, br.y + 6, br.w, br.h, 10); ctx.fill();
    const bayG = ctx.createLinearGradient(br.x, br.y, br.x, br.y + br.h);
    bayG.addColorStop(0, '#2a1c12'); bayG.addColorStop(1, '#140d07');
    ctx.fillStyle = bayG; roundedRect(ctx, br.x, br.y, br.w, br.h, 10); ctx.fill();

    ctx.save();
    roundedRect(ctx, br.x + 4, br.y + 4, br.w - 8, br.h - 8, 8); ctx.clip();
    ctx.fillStyle = getWoodPattern(ctx); ctx.globalAlpha = 0.24; ctx.fillRect(br.x, br.y, br.w, br.h);
    ctx.globalAlpha = 1;
    const coneG = ctx.createLinearGradient(0, br.y + 12, 0, br.y + 240);
    coneG.addColorStop(0, 'rgba(254, 240, 138, 0.20)'); coneG.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = coneG; ctx.fillRect(br.x + 30, br.y + 12, br.w - 60, 228);
    ctx.restore();

    ctx.strokeStyle = '#7a502b'; ctx.lineWidth = 3; roundedRect(ctx, br.x, br.y, br.w, br.h, 10); ctx.stroke();

    ctx.fillStyle = '#334155'; roundedRect(ctx, br.x + br.w * 0.21, br.y + 6, br.w * 0.58, 9, 3); ctx.fill();
    ctx.save();
    ctx.fillStyle = '#fef08a'; ctx.shadowColor = '#fde047'; ctx.shadowBlur = 12;
    roundedRect(ctx, br.x + br.w * 0.22, br.y + 8, br.w * 0.56, 5.5, 2.5); ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#183d2e'; roundedRect(ctx, br.x + 70, br.y + 22, br.w - 140, 26, 4); ctx.fill();
    ctx.strokeStyle = '#e6b85c'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#fef3c7'; ctx.font = '800 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(titleText, br.x + br.w * 0.5, br.y + 39);

    for (let r = 0; r < dynSpec.totalRows; r++) {
      const sy = dynSpec.originY + r * (dynSpec.slotH + dynSpec.gapY) + dynSpec.slotH + 4;
      ctx.fillStyle = 'rgba(0,0,0,0.48)'; ctx.fillRect(br.x + 24, sy + 8, br.w - 48, 7);
      ctx.fillStyle = '#475569';
      ctx.fillRect(br.x + 36, sy + 8, 8, 16);
      ctx.fillRect(br.x + br.w - 44, sy + 8, 8, 16);
      ctx.fillStyle = '#8b5e34'; ctx.fillRect(br.x + 24, sy - 2, br.w - 48, 11);
      ctx.fillStyle = 'rgba(255, 232, 198, 0.28)'; ctx.fillRect(br.x + 24, sy - 2, br.w - 48, 2);
    }

    if (subText && !isCenterBay) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.66)'; ctx.font = '600 10.5px Inter, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(subText, br.x + br.w * 0.5, br.y + br.h - 18);
    }

    if (isCenterBay) {
      const db = UNDER_LAYOUT.deliveriesBay;
      const cap = typeof dane.getDeliveryCap === 'function' ? dane.getDeliveryCap(session) : 6;
      ctx.fillStyle = 'rgba(9, 13, 18, 0.62)'; roundedRect(ctx, db.x, db.y, db.w, db.h, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(230, 184, 92, 0.36)'; ctx.lineWidth = 1.6; ctx.stroke();

      ctx.fillStyle = '#e6b85c'; ctx.font = '800 10px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(`KARTONY DOSTAW (${(session.deliveries || []).length}/${cap} · KLIK = ROZPAKUJ · SHIFT+KLIK = CAŁY KARTON)`, db.x + 16, db.y + 24);

      const dels = session.deliveries || [];
      if (dels.length === 0) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.58)'; ctx.font = '600 12.5px Inter, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('Brak nierozpakowanych kartonów. Zamów towar w Hurtowni!', db.x + db.w * 0.5, db.y + 148);
      } else {
        for (let i = 0; i < dels.length && i < cap; i++) {
          const box = dels[i];
          const prod = dane.PRODUCT_MAP.get(box.prodId) || (P() && P().getProductById(box.prodId));
          const r = getUnderDeliveryBoxRect(i, cap);
          ctx.fillStyle = 'rgba(0,0,0,0.44)'; roundedRect(ctx, r.x + 3, r.y + 4, r.w, r.h, 6); ctx.fill();
          ctx.fillStyle = getCardboardPattern(ctx); roundedRect(ctx, r.x, r.y, r.w, r.h, 6); ctx.fill();
          ctx.strokeStyle = '#5c3a1e'; ctx.lineWidth = 1.8; ctx.stroke();
          ctx.fillStyle = prod ? prod.col1 : '#f59e0b'; ctx.fillRect(r.x + 3, r.y + 3, 10, r.h - 6);
          ctx.fillStyle = '#f8fafc'; roundedRect(ctx, r.x + 18, r.y + 10, r.w - 24, r.h - 20, 4); ctx.fill();
          ctx.fillStyle = '#0f172a'; ctx.font = `800 ${cap > 6 ? 9.5 : 12}px "Space Grotesk", sans-serif`; ctx.textAlign = 'left';
          ctx.fillText(prod ? prod.shortName.slice(0, cap > 6 ? 12 : 19) : box.prodId, r.x + 24, r.y + 36);
          ctx.fillStyle = '#475569'; ctx.font = `700 ${cap > 6 ? 9 : 10}px Inter, sans-serif`;
          ctx.fillText(`${box.count} szt.`, r.x + 24, r.y + 54);
          ctx.fillStyle = '#1e293b';
          for (let bx = r.x + 24; bx < r.x + r.w - 14; bx += 4) {
            ctx.fillRect(bx, r.y + r.h - 22, (bx % 8 === 0) ? 2.1 : 1.0, 7);
          }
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
    const allProds = P() ? P().getAllProducts() : dane.PRODUCTS;
    ctx.save();
    ctx.fillStyle = getLinoleumPattern(ctx); ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = 'rgba(6, 9, 12, 0.48)'; ctx.fillRect(0, 0, WORLD_W, WORLD_H);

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

    const pillars = [668, 738 + SHIFT_X, 1638 + SHIFT_X, 2392 + SHIFT_X, 3658];
    const pilH = LAYOUT.counterY - LAYOUT.ceilingH;
    for (let i = 0; i < pillars.length; i++) {
      const px = pillars[i];
      ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.fillRect(px + 4, LAYOUT.ceilingH, 20, pilH);
      ctx.fillStyle = getGreenSteelPattern(ctx); ctx.fillRect(px, LAYOUT.ceilingH, 20, pilH);
      ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(px + 1.5, LAYOUT.ceilingH, 2.2, pilH);
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(px + 16.5, LAYOUT.ceilingH, 2.5, pilH);
      ctx.strokeStyle = '#07140e'; ctx.lineWidth = 1.6; ctx.strokeRect(px, LAYOUT.ceilingH, 20, pilH);
      for (let ry = LAYOUT.ceilingH + 26; ry < LAYOUT.counterY - 20; ry += 72) {
        ctx.fillStyle = '#091a12'; ctx.beginPath(); ctx.arc(px + 10.6, ry + 0.7, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#94a3b8'; ctx.beginPath(); ctx.arc(px + 10, ry, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    }

    drawFluorescentCeiling(ctx, session, state, lighting, time);
    drawStreetAndSky(ctx, session, state, time, (state && state.cameraX) || (1200 + SHIFT_X));
    drawWindowGlassAndFrame(ctx, session, state, time);

    drawCounterBaseAndBlat(ctx, lighting);
    drawParcelsWall(ctx, session, state, time);
    drawLeftWing(ctx, session, state);
    drawCenterEquipment(ctx, session, state, lighting, time);
    drawRightWing(ctx, session, state, time);
    drawRightExtWing(ctx);
    drawBasicsRackWing(ctx);
    drawCounterFixtures(ctx, session, state);
    drawCounterRackFixture(ctx, session);
    drawDecorationsInKiosk(ctx, session, time);
  }

  // =========================================================================
  // 8. MOSTEK PRODUKTÓW, PÓŁKI (CENY RYNKOWE), KASA, SKANER I TERMINAL
  // =========================================================================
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
    if (prodMod && typeof prodMod.drawProductSprite === 'function') {
      prodMod.drawProductSprite(ctx, prod, x, y, w, h, opts);
      return;
    }
    ctx.fillStyle = (prod && prod.col1) || '#64748b';
    roundedRect(ctx, x + 2, y + 2, w - 4, h - 4, 4); ctx.fill();
  }

  function drawProductPriceTag(ctx, prod, r, stock, showPriceTags, opts = {}) {
    const prodMod = P();
    if (prodMod && typeof prodMod.drawPriceTag === 'function') {
      prodMod.drawPriceTag(ctx, prod, r, stock, showPriceTags, Object.assign({ worldW: WORLD_W }, opts));
    }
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
        ctx.strokeStyle = 'rgba(230, 184, 92, 0.32)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.1; ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(254, 240, 138, 0.82)'; ctx.font = `800 ${r.w >= 130 ? 8.5 : 7.2}px "Space Grotesk", sans-serif`; ctx.textAlign = 'center';
        ctx.fillText(r.w >= 130 ? prod.shortName.toUpperCase() : 'LICENCJA', r.x + r.w * 0.5, r.y + r.h * (r.w >= 130 ? 0.44 : 0.54));
        if (r.w >= 130 && upgObj) {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.72)'; ctx.font = '600 7.5px Inter, sans-serif';
          ctx.fillText(upgObj.name.slice(0, 24), r.x + r.w * 0.5, r.y + r.h * 0.63);
        }
        ctx.restore();
        continue;
      }

      const stock = Math.max(0, Number(session.stock[prod.id]) || 0);
      const isSlotHovered = hoverId === prod.id;
      const isHovered = isSlotHovered && stock > 0;
      const isHitOfDay = Boolean(session && session.hitOfDayProdId && session.hitOfDayProdId === prod.id);

      if (isSlotHovered || isHitOfDay) {
        ctx.save();
        const pulse = 0.78 + 0.22 * Math.sin(time * 5.2);
        ctx.fillStyle = isSlotHovered
          ? (stock > 0 ? `rgba(254, 240, 138, ${(0.18 * pulse).toFixed(2)})` : 'rgba(248, 113, 113, 0.14)')
          : 'rgba(234, 179, 8, 0.09)';
        roundedRect(ctx, r.x - 1.5, r.y - 1.5, r.w + 3, r.h + 3, 6); ctx.fill();
        ctx.strokeStyle = isSlotHovered
          ? (stock > 0 ? 'rgba(254, 240, 138, 0.96)' : 'rgba(248, 113, 113, 0.85)')
          : 'rgba(250, 204, 21, 0.58)';
        ctx.lineWidth = isSlotHovered ? 2.1 : 1.3; ctx.stroke();
        ctx.restore();
      }

      if (stock > 0) {
        const padX = Math.min(12, r.w * 0.10), itemW = r.w - padX * 2, itemH = r.h - 15;
        const baseX = r.x + padX, baseY = r.y + 3;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
        ctx.beginPath();
        ctx.ellipse(r.x + r.w * 0.5, r.y + r.h - 13, Math.min(itemW * 0.44, 35), 4.6, 0, 0, Math.PI * 2);
        ctx.fill();

        const isWideTop = itemW > itemH * 1.65;
        if (!isWideTop) {
          if (stock >= 4) { ctx.save(); ctx.globalAlpha = 0.45; drawProduct(ctx, prod, baseX + 5, baseY - 3, itemW * 0.91, itemH * 0.91, { inShelf: true, backLayer: true, quality, time }); ctx.restore(); }
          if (stock >= 2) { ctx.save(); ctx.globalAlpha = 0.72; drawProduct(ctx, prod, baseX - 3, baseY - 1.5, itemW * 0.95, itemH * 0.95, { inShelf: true, backLayer: true, quality, time }); ctx.restore(); }
        }
        drawProduct(ctx, prod, baseX, baseY + (isHovered ? -4.5 : 0), itemW, itemH, { inShelf: true, hovered: isHovered, stock, quality, time });
      } else {
        // Subtelny zarys pustego miejsca na półce
        ctx.save();
        ctx.fillStyle = 'rgba(9, 13, 22, 0.24)';
        roundedRect(ctx, r.x + 5, r.y + 6, r.w - 10, r.h - 24, 4); ctx.fill();
        ctx.restore();
      }

      const mkt = typeof dane.getProductMarketInfo === 'function' ? dane.getProductMarketInfo(session, prod) : null;
      drawProductPriceTag(ctx, prod, r, stock, showPriceTags, {
        hovered: isHovered,
        isHitOfDay,
        effectivePriceGr: mkt ? mkt.effectivePriceGr : prod.priceGr,
        priceTrend: mkt ? mkt.retailTrend : 0,
        time,
        worldW: WORLD_W
      });
    }
  }

  function drawFridgeGlassOverlay(ctx, time, lighting) {
    const fr = LAYOUT.fridgeRect;
    const inX = fr.x + 14, inY = fr.y + 52, inW = fr.w - 28, inH = fr.h - 68;
    ctx.save();
    roundedRect(ctx, inX, inY, inW, inH, 4); ctx.clip();

    // Delikatny snujący się opar chłodu w dolnej części lodówki
    const mistG = ctx.createLinearGradient(0, inY + inH - 108, 0, inY + inH);
    mistG.addColorStop(0, 'rgba(186, 230, 253, 0)');
    mistG.addColorStop(1, 'rgba(186, 230, 253, 0.22)');
    ctx.fillStyle = mistG; ctx.fillRect(inX, inY + inH - 108, inW, 108);

    for (let m = 0; m < 3; m++) {
      const mx = inX + 60 + ((time * (10 + m * 3) + m * 145) % (inW - 80));
      const my = inY + inH - 28 - m * 14 + Math.sin(time * 1.4 + m) * 4;
      const wg = ctx.createRadialGradient(mx, my, 4, mx, my, 52);
      wg.addColorStop(0, 'rgba(224, 242, 254, 0.14)');
      wg.addColorStop(1, 'rgba(224, 242, 254, 0)');
      ctx.fillStyle = wg; ctx.beginPath(); ctx.ellipse(mx, my, 56, 16, 0, 0, Math.PI * 2); ctx.fill();
    }

    [[inX, inY], [inX + inW, inY]].forEach(([fx, fy]) => {
      const frG = ctx.createRadialGradient(fx, fy, 4, fx, fy, 58);
      frG.addColorStop(0, 'rgba(224, 242, 254, 0.24)'); frG.addColorStop(1, 'rgba(224, 242, 254, 0)');
      ctx.fillStyle = frG; ctx.beginPath(); ctx.arc(fx, fy, 58, 0, Math.PI * 2); ctx.fill();
    });

    ctx.fillStyle = 'rgba(224, 242, 254, 0.11)';
    ctx.beginPath(); ctx.moveTo(inX + 24, inY); ctx.lineTo(inX + 94, inY); ctx.lineTo(inX - 18, inY + inH); ctx.lineTo(inX - 72, inY + inH); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.beginPath(); ctx.moveTo(inX + 124, inY); ctx.lineTo(inX + 150, inY); ctx.lineTo(inX + 42, inY + inH); ctx.lineTo(inX + 16, inY + inH); ctx.closePath(); ctx.fill();

    ctx.fillStyle = 'rgba(224, 242, 254, 0.38)';
    for (let i = 0; i < 24; i++) {
      const dx = inX + 14 + ((i * 59) % (inW - 28));
      const dy = inY + 18 + ((i * 83) % (inH - 34));
      ctx.beginPath(); ctx.arc(dx, dy, 1.2 + (i % 3) * 0.55, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // Czarna gumowa uszczelka + metalowa ramka drzwi
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 4.2; roundedRect(ctx, inX - 1, inY - 1, inW + 2, inH + 2, 4.5); ctx.stroke();
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2.0; roundedRect(ctx, inX, inY, inW, inH, 4); ctx.stroke();
  }

  function drawUvLampStation(ctx, session, state, lighting, time) {
    if (!D().hasUpgrade(session, 'eq_uv_lamp')) return;
    const u = UV_LAMP_RECT;
    const pulse = 0.78 + 0.22 * Math.sin(time * 4.4);
    const isHover = state && state.hoverZone === 'uv_lamp';

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.52)'; roundedRect(ctx, u.x + 2, u.y + 3, u.w, u.h, 6); ctx.fill();
    const uvBodyG = ctx.createLinearGradient(u.x, u.y, u.x, u.y + u.h);
    uvBodyG.addColorStop(0, '#2f234d'); uvBodyG.addColorStop(1, '#120d21');
    ctx.fillStyle = uvBodyG; roundedRect(ctx, u.x, u.y, u.w, u.h, 6); ctx.fill();
    ctx.strokeStyle = isHover ? '#f3e8ff' : '#a855f7'; ctx.lineWidth = isHover ? 2.2 : 1.7; ctx.stroke();

    ctx.fillStyle = '#090612'; roundedRect(ctx, u.x + 6, u.y + 22, u.w - 12, 46, 4); ctx.fill();
    const glowG = ctx.createLinearGradient(0, u.y + 20, 0, u.y + 66);
    glowG.addColorStop(0, `rgba(168, 85, 247, ${(0.62 * pulse).toFixed(2)})`);
    glowG.addColorStop(1, 'rgba(88, 28, 135, 0.10)');
    ctx.fillStyle = glowG; roundedRect(ctx, u.x + 6, u.y + 22, u.w - 12, 46, 4); ctx.fill();

    ctx.strokeStyle = 'rgba(216, 180, 254, 0.26)'; ctx.lineWidth = 0.7;
    for (let gx = u.x + 14; gx < u.x + u.w - 8; gx += 10) { ctx.beginPath(); ctx.moveTo(gx, u.y + 24); ctx.lineTo(gx, u.y + 66); ctx.stroke(); }
    for (let gy = u.y + 32; gy < u.y + 66; gy += 11) { ctx.beginPath(); ctx.moveTo(u.x + 8, gy); ctx.lineTo(u.x + u.w - 8, gy); ctx.stroke(); }

    ctx.fillStyle = `rgba(243, 232, 255, ${(0.96 * pulse).toFixed(2)})`;
    ctx.shadowColor = '#a855f7'; ctx.shadowBlur = 13;
    roundedRect(ctx, u.x + 9, u.y + 11, u.w - 18, 6.5, 2.8); ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#c084fc'; ctx.beginPath(); ctx.arc(u.x + 10, u.y + 80, 2.1, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#e9d5ff'; ctx.font = '900 8.2px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('TEST UV', u.x + u.w * 0.5 + 3, u.y + 82.5);
    ctx.restore();
  }

  function drawCashRegister(ctx, session, state, lighting, time) {
    const r = LAYOUT.registerRect;
    const isFocused = state && state.registerFocused;
    const isHovered = state && state.hoverZone === 'register';
    const drawerOpen = Boolean(state && state.drawerOpen);
    const dispText = (state && state.registerDisplay) || '0,00';
    const hasPendingRemove = Boolean(state && state.activeClient && state.activeClient.pendingRemoveItemUid);
    const isReceiptJammed = Boolean(session && session.receiptJammed);
    const hasClientDisp = D().hasUpgrade(session, 'eq_pricelist');

    ctx.save();

    ctx.fillStyle = '#090d16'; roundedRect(ctx, r.x + 15, r.y - 2, 54, 6, 2); ctx.fill();
    ctx.fillStyle = '#94a3b8'; ctx.fillRect(r.x + 17, r.y - 2, 50, 1.4);

    if (isReceiptJammed) {
      ctx.save();
      ctx.translate(r.x + 42, r.y - 12);
      ctx.rotate(-0.18 + Math.sin(time * 8) * 0.04);
      ctx.fillStyle = '#fee2e2';
      ctx.beginPath();
      ctx.moveTo(-24, 16); ctx.lineTo(-27, -14); ctx.lineTo(-10, -24);
      ctx.lineTo(4, -14); ctx.lineTo(22, -26); ctx.lineTo(26, 16);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = '#b91c1c'; ctx.font = '900 6.5px monospace'; ctx.textAlign = 'center';
      ctx.fillText('ZACIĘCIE!', 0, -4);
      ctx.restore();
    } else {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(r.x + 18, r.y + 3); ctx.lineTo(r.x + 18, r.y - 27);
      for (let px = r.x + 18; px < r.x + 66; px += 6) {
        ctx.lineTo(px + 3, r.y - 23.5); ctx.lineTo(px + 6, r.y - 27);
      }
      ctx.lineTo(r.x + 66, r.y + 3); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.fillStyle = '#0f172a'; ctx.font = '800 5.5px monospace'; ctx.textAlign = 'center';
      ctx.fillText('KIOSK MECEPY', r.x + 42, r.y - 15.5);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(r.x + 23, r.y - 11.5, 38, 1.3);
      ctx.fillRect(r.x + 23, r.y - 8, 28, 1.3);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(r.x + 23, r.y - 4.2, 38, 1.5);
    }

    if (hasClientDisp) {
      ctx.fillStyle = '#1e293b'; ctx.fillRect(r.x + r.w - 46, r.y - 22, 7, 24);
      ctx.fillStyle = '#0f172a'; roundedRect(ctx, r.x + r.w - 86, r.y - 34, 78, 18, 3); ctx.fill();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#7dd3fc'; ctx.font = '800 8.5px "Space Grotesk", monospace'; ctx.textAlign = 'right';
      ctx.fillText(`${dispText} zł`, r.x + r.w - 13, r.y - 22);
    }

    if (drawerOpen) {
      ctx.fillStyle = '#0f172a'; roundedRect(ctx, r.x + 6, r.y + r.h - 4, r.w - 12, 22, 3); ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.6; ctx.stroke();
      for (let slot = 0; slot < 4; slot++) {
        const sx = r.x + 14 + slot * 55;
        ctx.fillStyle = '#1e293b'; ctx.fillRect(sx, r.y + r.h - 1, 48, 14);
        ctx.fillStyle = slot % 2 === 0 ? '#16a34a' : '#ca8a04'; ctx.fillRect(sx + 3, r.y + r.h + 2, 42, 7);
        ctx.fillStyle = '#cbd5e1'; ctx.fillRect(sx + 18, r.y + r.h + 1, 12, 2.2);
      }
    }

    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)'; roundedRect(ctx, r.x + 3, r.y + 4, r.w, r.h, 8); ctx.fill();
    const bodyG = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
    bodyG.addColorStop(0, '#5a6d85'); bodyG.addColorStop(0.28, '#334155'); bodyG.addColorStop(1, '#0d1422');
    ctx.fillStyle = bodyG; roundedRect(ctx, r.x, r.y, r.w, r.h, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(r.x + 6, r.y + 1.5, r.w - 12, 2);
    ctx.strokeStyle = (hasPendingRemove || isReceiptJammed) ? '#ef4444' : ((isFocused || isHovered) ? '#fde047' : '#090d16');
    ctx.lineWidth = (isFocused || isHovered || hasPendingRemove || isReceiptJammed) ? 2.5 : 2.0; ctx.stroke();

    ctx.fillStyle = isReceiptJammed ? '#ef4444' : '#4ade80';
    ctx.shadowColor = isReceiptJammed ? '#ef4444' : '#22c55e'; ctx.shadowBlur = 5;
    ctx.beginPath(); ctx.arc(r.x + 8, r.y + 10, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;

    const isRedLcd = hasPendingRemove || isReceiptJammed;
    ctx.fillStyle = isRedLcd ? '#7f1d1d' : '#052915';
    roundedRect(ctx, r.x + 14, r.y + 11, r.w - 52, 29, 3.5); ctx.fill();
    ctx.strokeStyle = isRedLcd ? '#f87171' : '#166534'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let ly = r.y + 14; ly < r.y + 38; ly += 4) ctx.fillRect(r.x + 15, ly, r.w - 54, 1);

    ctx.save();
    ctx.shadowColor = isRedLcd ? '#ef4444' : '#22c55e'; ctx.shadowBlur = 7;
    ctx.fillStyle = isRedLcd ? '#fecaca' : '#4ade80';
    ctx.font = '800 16px "Space Grotesk", monospace'; ctx.textAlign = 'right';
    ctx.fillText(isReceiptJammed ? 'ZACIĘTY PAP.' : (hasPendingRemove ? 'ANULUJ' : `${dispText} PLN`), r.x + r.w - 44, r.y + 31);
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(r.x + 15, r.y + 12, r.w - 54, 9);

    const lockX = r.x + r.w - 22, lockY = r.y + 25;
    ctx.fillStyle = '#eab308'; ctx.beginPath(); ctx.arc(lockX, lockY, 8.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#090d16'; ctx.fillRect(lockX - 1.3, lockY - 4.5, 2.6, 9);

    const keyLabels = [
      ['7', '8', '9', 'C'],
      ['4', '5', '6', '−'],
      ['1', '2', '3', '+'],
      ['0', ',', '⌫', 'OK']
    ];
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const kx = r.x + 15 + col * 36, ky = r.y + 47 + row * 12.5;
        ctx.fillStyle = '#090d16'; roundedRect(ctx, kx, ky + 1.5, 31, 9.5, 2); ctx.fill();
        ctx.fillStyle = (col === 3 && row === 0) ? '#b91c1c' : ((col === 3 && row === 3) ? '#15803d' : '#475569');
        roundedRect(ctx, kx, ky, 31, 9.2, 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(kx + 1, ky + 0.8, 29, 2);
        ctx.fillStyle = 'rgba(248,250,252,0.75)'; ctx.font = '800 5.6px monospace'; ctx.textAlign = 'center';
        ctx.fillText(keyLabels[row][col], kx + 15.5, ky + 6.8);
      }
    }

    const btnG = ctx.createLinearGradient(0, r.y + 47, 0, r.y + 96);
    if (isReceiptJammed) { btnG.addColorStop(0, '#ef4444'); btnG.addColorStop(1, '#991b1b'); }
    else { btnG.addColorStop(0, '#facc15'); btnG.addColorStop(1, '#b45309'); }
    ctx.fillStyle = btnG; roundedRect(ctx, r.x + r.w - 68, r.y + 47, 56, 49, 4.5); ctx.fill();
    ctx.strokeStyle = isReceiptJammed ? '#fecaca' : '#fef08a'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = isReceiptJammed ? '#ffffff' : '#090d16'; ctx.font = '900 9.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(isReceiptJammed ? 'ODETKAJ' : 'KASA', r.x + r.w - 40, r.y + 68);
    ctx.font = '800 7.4px Inter, sans-serif'; ctx.fillText(isReceiptJammed ? 'KLIKNIJ!' : 'PANEL 3×4', r.x + r.w - 40, r.y + 82);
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
      ctx.fillStyle = flash > 0.05 ? `rgba(74, 222, 128, ${(0.25 * flash).toFixed(2)})` : `rgba(239, 68, 68, ${(0.12 + 0.11 * pulse).toFixed(2)})`;
      roundedRect(ctx, hr.x, hr.y, hr.w, hr.h, 10); ctx.fill();
      ctx.strokeStyle = flash > 0.05 ? '#4ade80' : (hasWide ? '#38bdf8' : '#f87171');
      ctx.lineWidth = 2.6; ctx.stroke();

      const bl = 14;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(hr.x + 6, hr.y + bl + 6); ctx.lineTo(hr.x + 6, hr.y + 6); ctx.lineTo(hr.x + bl + 6, hr.y + 6);
      ctx.moveTo(hr.x + hr.w - bl - 6, hr.y + 6); ctx.lineTo(hr.x + hr.w - 6, hr.y + 6); ctx.lineTo(hr.x + hr.w - 6, hr.y + bl + 6);
      ctx.stroke();

      ctx.fillStyle = '#090d16'; roundedRect(ctx, hr.x + hr.w * 0.5 - 82, hr.y - 22, 164, 19, 4); ctx.fill();
      ctx.fillStyle = flash > 0.05 ? '#bbf7d0' : '#fef08a'; ctx.font = '800 8.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(flash > 0.05 ? 'ZESKANOWANO! ✓' : 'PRZEJEDŹ PRZEZ SKANER', hr.x + hr.w * 0.5, hr.y - 9);
    }

    const beamCol = flash > 0.05 ? '74, 222, 128' : '239, 68, 68';
    const beamAlpha = flash > 0.05 ? 0.58 : (draggingUnscanned ? 0.46 : 0.19);
    const beamG = ctx.createLinearGradient(sr.x + 36, sr.y + 18, sr.x - 18, sr.y + 44);
    beamG.addColorStop(0, `rgba(${beamCol}, ${beamAlpha.toFixed(2)})`);
    beamG.addColorStop(1, `rgba(${beamCol}, 0)`);
    ctx.fillStyle = beamG;
    ctx.beginPath();
    ctx.moveTo(sr.x + 38, sr.y + 13); ctx.lineTo(sr.x - 20, sr.y - 6);
    ctx.lineTo(sr.x - 20, sr.y + 46); ctx.lineTo(sr.x + 38, sr.y + 25);
    ctx.closePath(); ctx.fill();

    const laserY = sr.y + 19 + Math.sin(time * 9) * 3.5;
    ctx.strokeStyle = `rgba(${beamCol}, ${(beamAlpha * 1.4).toFixed(2)})`; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(sr.x + 36, sr.y + 19); ctx.lineTo(sr.x - 16, laserY); ctx.stroke();

    ctx.fillStyle = 'rgba(0,0,0,0.50)'; roundedRect(ctx, sr.x + 6, sr.y + 45, sr.w - 8, 56, 6); ctx.fill();
    const baseG = ctx.createLinearGradient(sr.x, sr.y + 42, sr.x, sr.y + 98);
    baseG.addColorStop(0, '#334155'); baseG.addColorStop(1, '#0f172a');
    ctx.fillStyle = baseG; roundedRect(ctx, sr.x + 4, sr.y + 42, sr.w - 8, 56, 6); ctx.fill();
    ctx.strokeStyle = hasAutoSync ? '#38bdf8' : '#475569'; ctx.lineWidth = 1.6; ctx.stroke();

    const headG = ctx.createLinearGradient(sr.x + 32, sr.y + 6, sr.x + 98, sr.y + 44);
    headG.addColorStop(0, '#475569'); headG.addColorStop(0.42, '#1e293b'); headG.addColorStop(1, '#090d16');
    ctx.fillStyle = headG;
    ctx.beginPath();
    ctx.moveTo(sr.x + 32, sr.y + 46); ctx.lineTo(sr.x + 40, sr.y + 11);
    ctx.quadraticCurveTo(sr.x + 42, sr.y + 5, sr.x + 50, sr.y + 5);
    ctx.lineTo(sr.x + 91, sr.y + 5); ctx.quadraticCurveTo(sr.x + 99, sr.y + 6, sr.x + 98, sr.y + 15);
    ctx.lineTo(sr.x + 95, sr.y + 29); ctx.lineTo(sr.x + 68, sr.y + 46);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.2; ctx.stroke();

    ctx.fillStyle = '#090d16'; roundedRect(ctx, sr.x + 54, sr.y + 7, 34, 7, 3); ctx.fill();
    ctx.fillStyle = flash > 0 ? '#4ade80' : (hasAutoSync ? '#38bdf8' : '#f59e0b');
    ctx.beginPath(); ctx.arc(sr.x + 84, sr.y + 10.5, 2.2, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#020617'; roundedRect(ctx, sr.x + 35, sr.y + 11, 12, 16, 2); ctx.fill();
    ctx.fillStyle = flash > 0 ? '#4ade80' : '#ef4444';
    ctx.shadowColor = flash > 0 ? '#4ade80' : '#ef4444'; ctx.shadowBlur = 10;
    ctx.fillRect(sr.x + 37, sr.y + 13, 7, 12);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#06151f'; roundedRect(ctx, sr.x + 10, sr.y + 48, sr.w - 20, 26, 3); ctx.fill();
    ctx.strokeStyle = '#0c4a6e'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(sr.x + 11, sr.y + 49, sr.w - 22, 8);
    ctx.fillStyle = flash > 0 ? '#bbf7d0' : '#7dd3fc'; ctx.font = '800 13px "Space Grotesk", monospace'; ctx.textAlign = 'center';
    ctx.fillText(`${D().formatPlnShort(scanSumGr)} zł`, sr.x + sr.w * 0.5, sr.y + 66);
    ctx.fillStyle = hasAutoSync ? '#38bdf8' : '#cbd5e1'; ctx.font = '800 7.4px "Space Grotesk", sans-serif';
    ctx.fillText(hasAutoSync ? 'PRZEPISZ [SPACJA]' : 'SKANER · PRZEJEDŹ', sr.x + sr.w * 0.5, sr.y + 90);
    ctx.restore();
  }

  function drawCoiledCable(ctx, x1, y1, x2, y2) {
    ctx.save();
    ctx.lineCap = 'round';
    const steps = 16;
    const trace = (ox = 0, oy = 0) => {
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const bx = x1 + (x2 - x1) * t + ox;
        const by = y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * 18 + oy;
        const coil = Math.sin(t * Math.PI * 10) * 5.2;
        if (i === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx + coil, by);
      }
    };
    ctx.strokeStyle = '#090d16'; ctx.lineWidth = 3.2; trace(0, 0); ctx.stroke();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)'; ctx.lineWidth = 1.0; trace(-0.6, -0.6); ctx.stroke();
    ctx.restore();
  }

  function drawTerminalBody(ctx, session, state, x, y, w, h, time, isDragged = false) {
    const status = (state && state.terminalStatus) || 'idle';
    const amountTxt = (state && state.terminalDisplay) || '0,00';
    const active = state && state.activeClient;
    const isParcelPickupCode = Boolean(active && active.visitType === 'parcel' && active.orderRevealed && !active.parcelVerified && active.state !== 'leaving');
    const isParcelSendCode = Boolean(active && active.visitType === 'parcel_send' && active.orderRevealed && !active.sendRegistered && active.state !== 'leaving');
    const isTopupEntry = Boolean(active && active.visitType === 'topup' && active.orderRevealed && !active.topupVerified && active.state !== 'leaving');
    const isSpecialEntry = isParcelPickupCode || isParcelSendCode || isTopupEntry;

    ctx.save();
    if (!isDragged) {
      ctx.fillStyle = 'rgba(0,0,0,0.48)'; roundedRect(ctx, x + 3, y + 4, w, h, 10); ctx.fill();
    }
    const termG = ctx.createLinearGradient(x, y, x + w, y + h);
    termG.addColorStop(0, '#3b4a5e'); termG.addColorStop(1, '#0f172a');
    ctx.fillStyle = termG; roundedRect(ctx, x, y, w, h, 10); ctx.fill();
    ctx.strokeStyle = isSpecialEntry ? '#fde047' : (status === 'ready' ? '#38bdf8' : '#475569');
    ctx.lineWidth = 2.2; ctx.stroke();

    const nfcCx = x + w * 0.5, nfcCy = y + 12;
    const nfcPulse = status === 'ready' ? (0.5 + 0.5 * Math.sin(time * 7)) : 0.35;
    ctx.strokeStyle = status === 'ready' ? `rgba(56, 189, 248, ${nfcPulse.toFixed(2)})` : 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1.4;
    for (let r = 3.5; r <= 9.5; r += 3) {
      ctx.beginPath(); ctx.arc(nfcCx, nfcCy, r, -0.65, 0.65); ctx.stroke();
    }

    ctx.fillStyle = isParcelSendCode ? '#1e3a8a' : (isTopupEntry ? '#14532d' : (isParcelPickupCode ? '#422006' : (status === 'ready' ? '#0369a1' : '#082f49')));
    roundedRect(ctx, x + 10, y + 22, w - 20, 34, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(x + 11, y + 23, w - 22, 10);

    let mainLine = `${amountTxt} zł`;
    let subLine = status === 'ready' ? 'CHWYĆ I PODAJ ↑' : 'KARTA · USŁUGI';
    if (isParcelPickupCode) { mainLine = ((state && state.parcelCodeInput) || '').padEnd(4, '_'); subLine = 'KOD ODBIORU'; }
    else if (isParcelSendCode) { mainLine = ((state && state.parcelCodeInput) || '').padEnd(4, '_'); subLine = 'KOD NADANIA'; }
    else if (isTopupEntry) { mainLine = `${amountTxt} zł`; subLine = 'DOŁADOWANIE'; }

    ctx.fillStyle = '#e0f2fe'; ctx.font = '800 14px "Space Grotesk", monospace'; ctx.textAlign = 'center';
    ctx.fillText(mainLine, x + w * 0.5, y + 39);
    ctx.fillStyle = '#fde047'; ctx.font = '700 6.8px Inter, sans-serif';
    ctx.fillText(subLine, x + w * 0.5, y + 51);

    const pinSym = [['', '', ''], ['', '', ''], ['', '', ''], ['×', '←', '✓']];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 3; c++) {
        const kx = x + 14 + c * 33, ky = y + 61 + r * 9.5;
        ctx.fillStyle = (r === 3 && c === 0) ? '#dc2626' : ((r === 3 && c === 2) ? '#16a34a' : ((r === 3 && c === 1) ? '#eab308' : '#475569'));
        roundedRect(ctx, kx, ky, 28, 7.2, 1.8); ctx.fill();
        if (pinSym[r][c]) {
          ctx.fillStyle = r === 3 && c === 1 ? '#090d16' : '#ffffff';
          ctx.font = '900 5.5px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(pinSym[r][c], kx + 14, ky + 5.6);
        }
      }
    }

    ctx.fillStyle = '#020617'; roundedRect(ctx, x + 24, y + h - 6.5, w - 48, 3.8, 1.5); ctx.fill();
    ctx.fillStyle = (status === 'ready' && Math.sin(time * 8) > 0) ? '#4ade80' : '#166534';
    ctx.fillRect(x + w * 0.5 - 8, y + h - 5.5, 16, 1.8);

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
    drawCoiledCable(ctx, tr.x + tr.w * 0.5, tr.y + tr.h, tr.x + tr.w - 6, tr.y + tr.h + 10);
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
      const slotSpan = Math.min(44, (tr.w - 110) / Math.max(1, items.length));
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const ix = tr.x + 14 + i * slotSpan, iy = tr.y + 8 + (i % 2) * 5;
        if (it.kind === 'parcel') {
          drawParcelCardboard(ctx, { code: it.code, color: it.color }, ix, iy, 62, 54, { blurred: false });
        } else {
          const prod = dane.PRODUCT_MAP.get(it.prodId) || getAllProductsList().find((p) => p.id === it.prodId);
          if (prod) {
            drawProduct(ctx, prod, ix, iy, 46, 52, { onTray: true, quality, time });
            const isCanceled = Boolean(active && active.pendingRemoveItemUid === it.trayUid);
            ctx.fillStyle = isCanceled ? '#ef4444' : (it.matchGrade === 'yellow' ? '#eab308' : '#22c55e');
            ctx.beginPath(); ctx.arc(ix + 40, iy + 7, 5.5, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#090d16'; ctx.lineWidth = 1; ctx.stroke();
          }
        }
      }
    }

    if (
      active && active.visitType === 'parcel_send' && active.orderRevealed && active.state !== 'leaving' &&
      !(state && state.dragging && state.dragging.kind === 'parcel_send') &&
      !(state && state.heldItem && state.heldItem.kind === 'parcel_send')
    ) {
      const px = tr.x + tr.w * 0.5 - 52, py = tr.y + 7;
      drawParcelCardboard(ctx, { code: active.sendCode, city: active.sendCity, direction: 'send' }, px, py, 104, 60, {
        isSend: true, blurred: false, displayCode: active.sendCode, city: active.sendCity, highlighted: Boolean(active.sendRegistered && Math.sin(time * 6) > -0.2)
      });
      if (active.sendRegistered) {
        ctx.fillStyle = 'rgba(12, 74, 110, 0.94)'; roundedRect(ctx, tr.x + tr.w * 0.5 - 78, tr.y - 20, 156, 18, 4); ctx.fill();
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.fillStyle = '#e0f2fe'; ctx.font = '800 7.6px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('CHWYĆ I ODŁÓŻ NA REGAŁ [1]', tr.x + tr.w * 0.5, tr.y - 8);
      }
    }

    if (active && active.visitType === 'scratch_win' && active.orderRevealed && active.state !== 'leaving') {
      const sx = tr.x + tr.w * 0.5 - 52, sy = tr.y + 12;
      ctx.fillStyle = '#ca8a04'; roundedRect(ctx, sx, sy, 104, 48, 5); ctx.fill();
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#fef9c3'; ctx.font = '800 8.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('WYGRANA ZDRAPKA!', sx + 52, sy + 16);
      ctx.fillStyle = '#090d16'; roundedRect(ctx, sx + 12, sy + 22, 80, 19, 3); ctx.fill();
      ctx.fillStyle = '#4ade80'; ctx.font = '800 13px "Space Grotesk", monospace';
      ctx.fillText(dane.formatPln(active.scratchPrizeGr || 0), sx + 52, sy + 36);
    }

    const showCashOnTray = Boolean(
      active && active.state !== 'leaving' && Array.isArray(active.paymentNotes) && active.paymentNotes.length > 0 &&
      ((active.paymentMethod === 'cash' && active.state === 'paying') || (active.visitType === 'exchange' && active.orderRevealed))
    );
    if (showCashOnTray) {
      const paperNotes = active.paymentNotes.filter((n) => !n.isCoin);
      const coins = active.paymentNotes.filter((n) => n.isCoin);

      for (let i = 0; i < Math.min(4, paperNotes.length); i++) {
        drawMecepyBanknote(ctx, paperNotes[i], tr.x + tr.w - 134 - i * 10, tr.y + 8 + i * 3, 118, 58);
      }

      const cols = 4;
      for (let i = 0; i < coins.length; i++) {
        const slot = i % 8;
        const stackLvl = Math.floor(i / 8);
        const col = slot % cols;
        const row = Math.floor(slot / cols);
        const cx = tr.x + tr.w - 22 - col * 20;
        const cy = tr.y + 24 + row * 24 - stackLvl * 3.5;
        drawMecepyCoin(ctx, dane.COIN_MAP.get(coins[i].valueGr), cx, cy, 11.5);
      }

      const suspectNote = paperNotes.find((n) => n.suspectAlert);
      if (suspectNote) {
        ctx.fillStyle = 'rgba(120, 32, 10, 0.94)'; roundedRect(ctx, tr.x + tr.w - 148, tr.y - 19, 146, 18, 4); ctx.fill();
        ctx.strokeStyle = hasUv ? '#d8b4fe' : '#fde047'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.fillStyle = '#fef08a'; ctx.font = '800 7.8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(hasUv ? '! SPRAWDŹ POD LUPĄ + UV' : '! SPRAWDŹ BANKNOT', tr.x + tr.w - 75, tr.y - 7);
      } else if (active.isExactCashPayment && active.state === 'paying') {
        ctx.fillStyle = 'rgba(20, 83, 45, 0.94)'; roundedRect(ctx, tr.x + tr.w - 134, tr.y - 19, 128, 18, 4); ctx.fill();
        ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 1.3; ctx.stroke();
        ctx.fillStyle = '#bbf7d0'; ctx.font = '800 7.6px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('✓ ODLICZONE CO DO GROSZA', tr.x + tr.w - 70, tr.y - 7);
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

    if (drag.kind === 'parcel' || drag.kind === 'parcel_send') {
      const isSend = drag.kind === 'parcel_send';
      ctx.save(); ctx.translate(wx, wy); ctx.rotate(isSend ? -0.04 : 0.04);
      drawParcelCardboard(ctx, { code: drag.code, color: drag.color, city: drag.city, direction: isSend ? 'send' : 'pickup' }, -62, -44, 124, 88, {
        isSend, blurred: !isSend && !drag.showLabel, displayCode: drag.displayCode || drag.code, city: drag.city || ''
      });
      ctx.restore();
      return;
    }

    if (drag.kind === 'product') {
      const prod = D().PRODUCT_MAP.get(drag.prodId) || getAllProductsList().find((p) => p.id === drag.prodId);
      if (!prod) return;
      ctx.save(); ctx.translate(wx, wy);
      if (drag.scanned) {
        const sg = ctx.createRadialGradient(0, 0, 8, 0, 0, 50);
        sg.addColorStop(0, 'rgba(74, 222, 128, 0.48)'); sg.addColorStop(1, 'rgba(74, 222, 128, 0)');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, 50, 0, Math.PI * 2); ctx.fill();
      }
      drawProduct(ctx, prod, -34, -38, 68, 76, { dragged: true, quality, time });
      const effPriceGr = typeof D().getEffectiveProductPriceGr === 'function' ? D().getEffectiveProductPriceGr(session, prod) : prod.priceGr;
      const pillTxt = drag.scanned ? `ZESKANOWANO ✓ · ${D().formatPlnShort(effPriceGr)} zł` : 'PRZEJEDŹ PRZEZ SKANER →';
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
  // === KONIEC CZĘŚCI 2/3 — WKLEJ CZĘŚĆ 3/3 BEZPOŚREDNIO PONIŻEJ ===
   // =========================================================================
  // 9. SILNIK ŚWIATŁA PRZESTRZENNEGO, WOLUMETRYKI I KINOWEGO POST-PROCESSINGU
  // =========================================================================
  function drawDynamicLightingWorldPass(ctx, session, state, lighting, settings, time) {
    if (!lighting) return;
    const dane = D();
    const q = (settings && settings.graphicsQuality) || 'ultra';
    const wr = LAYOUT.windowRect;
    const bloomB = lighting.bloomBoost || 1.0;

    ctx.save();

    // 1. Wielowarstwowe wolumetryczne smugi słońca (God-Rays) wpadające przez okienko
    if (lighting.sunBeamAlpha > 0.01 && q !== 'low') {
      const sunSkew = (lighting.dayRatio - 0.38) * 340;
      const isWarmDawn = lighting.dawnTint > lighting.goldenTint;
      const beamRgb = lighting.eventId === 'heatwave'
        ? '254, 200, 110'
        : (isWarmDawn ? '254, 205, 211' : '254, 222, 145');

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // Główna miękka bryła światła z okienka
      const mainBeamG = ctx.createLinearGradient(wr.x + 80, wr.y, wr.x + wr.w + sunSkew, LAYOUT.counterY + 155);
      mainBeamG.addColorStop(0, `rgba(${beamRgb}, ${(lighting.sunBeamAlpha * 0.92).toFixed(3)})`);
      mainBeamG.addColorStop(0.55, `rgba(${beamRgb}, ${(lighting.sunBeamAlpha * 0.36).toFixed(3)})`);
      mainBeamG.addColorStop(1, `rgba(${beamRgb}, 0)`);
      ctx.fillStyle = mainBeamG;
      ctx.beginPath();
      ctx.moveTo(wr.x + 22, wr.y + 4); ctx.lineTo(wr.x + wr.w - 16, wr.y + 4);
      ctx.lineTo(wr.x + wr.w + 195 + sunSkew, LAYOUT.counterY + 155);
      ctx.lineTo(wr.x - 45 + sunSkew * 0.65, LAYOUT.counterY + 155);
      ctx.closePath(); ctx.fill();

      // 3 wyraźniejsze promienie kierunkowe (God-Rays) na jakości medium/ultra
      const shafts = [
        { ox: 44,  w: 118, alpha: 0.42 },
        { ox: 205, w: 148, alpha: 0.50 },
        { ox: 392, w: 112, alpha: 0.38 }
      ];
      for (let i = 0; i < shafts.length; i++) {
        const sh = shafts[i];
        const drift = Math.sin(time * 0.45 + i * 1.9) * 14;
        const a = lighting.sunBeamAlpha * sh.alpha;
        const sg = ctx.createLinearGradient(wr.x + sh.ox, wr.y + 8, wr.x + sh.ox + sunSkew * 0.9, LAYOUT.counterY + 130);
        sg.addColorStop(0, `rgba(255, 250, 224, ${a.toFixed(3)})`);
        sg.addColorStop(0.7, `rgba(${beamRgb}, ${(a * 0.25).toFixed(3)})`);
        sg.addColorStop(1, `rgba(${beamRgb}, 0)`);
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.moveTo(wr.x + sh.ox, wr.y + 6);
        ctx.lineTo(wr.x + sh.ox + sh.w, wr.y + 6);
        ctx.lineTo(wr.x + sh.ox + sh.w + 125 + sunSkew + drift, LAYOUT.counterY + 138);
        ctx.lineTo(wr.x + sh.ox - 20 + sunSkew * 0.8 + drift, LAYOUT.counterY + 138);
        ctx.closePath(); ctx.fill();
      }

      // Ciepła plama światła słonecznego rzucana bezpośrednio na ladę
      const poolX = wr.x + wr.w * 0.5 + sunSkew * 0.48;
      const poolG = ctx.createRadialGradient(poolX, LAYOUT.counterY + 34, 24, poolX, LAYOUT.counterY + 40, 260);
      poolG.addColorStop(0, `rgba(255, 244, 200, ${(lighting.sunBeamAlpha * 0.48).toFixed(3)})`);
      poolG.addColorStop(1, 'rgba(255, 244, 200, 0)');
      ctx.fillStyle = poolG;
      ctx.beginPath(); ctx.ellipse(poolX, LAYOUT.counterY + 38, 260, 44, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 2. Nocna / wieczorna poświata latarni ulicznych wpadająca przez okienko na ladę
    if (lighting.duskFactor > 0.40 && q !== 'low') {
      const spA = (lighting.duskFactor - 0.40) * 0.22;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const stG = ctx.createLinearGradient(wr.x + wr.w * 0.5, wr.y + 120, wr.x + wr.w * 0.5, LAYOUT.counterY + 115);
      stG.addColorStop(0, `rgba(253, 214, 112, ${spA.toFixed(3)})`);
      stG.addColorStop(1, 'rgba(253, 214, 112, 0)');
      ctx.fillStyle = stG;
      ctx.beginPath();
      ctx.moveTo(wr.x + 12, wr.y + 148); ctx.lineTo(wr.x + wr.w - 12, wr.y + 148);
      ctx.lineTo(wr.x + wr.w + 88, LAYOUT.counterY + 115); ctx.lineTo(wr.x - 88, LAYOUT.counterY + 115);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    // 3. Globalne przyciemnienie wnętrza + kolorymetria temperatury (z wycięciem okienka)
    const hasInteriorGrade = lighting.effectiveDarkness > 0.015 || lighting.coolTint > 0.01 || lighting.dawnTint > 0.01 || lighting.goldenTint > 0.01 || lighting.nightTint > 0.01;
    if (hasInteriorGrade) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, WORLD_W, WORLD_H); ctx.rect(wr.x, wr.y, wr.w, wr.h);

      if (lighting.effectiveDarkness > 0.015) {
        ctx.fillStyle = lighting.duskFactor > 0.45
          ? `rgba(6, 10, 24, ${lighting.effectiveDarkness.toFixed(3)})`
          : `rgba(14, 20, 32, ${lighting.effectiveDarkness.toFixed(3)})`;
        ctx.fill('evenodd');
      }

      if (q !== 'low') {
        if (lighting.dawnTint > 0.01) {
          ctx.fillStyle = `rgba(251, 146, 120, ${(lighting.dawnTint * 0.44).toFixed(3)})`;
          ctx.fill('evenodd');
        }
        if (lighting.goldenTint > 0.01) {
          ctx.fillStyle = `rgba(245, 158, 11, ${(lighting.goldenTint * 0.52).toFixed(3)})`;
          ctx.fill('evenodd');
        }
        if (lighting.coolTint > 0.01) {
          ctx.fillStyle = `rgba(52, 108, 165, ${(lighting.coolTint * 0.58).toFixed(3)})`;
          ctx.fill('evenodd');
        }
        if (lighting.nightTint > 0.01) {
          ctx.fillStyle = `rgba(16, 26, 68, ${(lighting.nightTint * 0.58).toFixed(3)})`;
          ctx.fill('evenodd');
        }
      }
      ctx.restore();
    }

    // 4. Wielopunktowy PBR Bloom & Odbicia kolorowych źródeł światła (lighter)
    if (q !== 'low') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const darkVis = clamp(0.20 + lighting.naturalDarkness * 0.96, 0.20, 1.05) * bloomB;

      const addGlow = (gx, gy, r, rgb, alpha) => {
        const a = clamp(alpha, 0, 0.65);
        if (a <= 0.005) return;
        const g = ctx.createRadialGradient(gx, gy, r * 0.06, gx, gy, r);
        g.addColorStop(0, `rgba(${rgb}, ${a.toFixed(3)})`);
        g.addColorStop(0.45, `rgba(${rgb}, ${(a * 0.36).toFixed(3)})`);
        g.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(gx, gy, r, 0, Math.PI * 2); ctx.fill();
      };

      const addCounterBounce = (gx, rx, rgb, alpha) => {
        const a = clamp(alpha, 0, 0.42);
        if (a <= 0.005) return;
        const g = ctx.createRadialGradient(gx, LAYOUT.counterY + 26, rx * 0.1, gx, LAYOUT.counterY + 26, rx);
        g.addColorStop(0, `rgba(${rgb}, ${a.toFixed(3)})`);
        g.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(gx, LAYOUT.counterY + 26, rx, 26, 0, 0, Math.PI * 2); ctx.fill();
      };

      // 6 świetlówek sufitowych + miękkie odbicia w blacie lady
      if (lighting.lampPower > 0.04) {
        const lA = lighting.lampPower * (0.11 + lighting.naturalDarkness * 0.24) * bloomB;
        const bA = lighting.lampPower * (0.06 + lighting.naturalDarkness * 0.10);
        [340, 1030, 1860, 2670, 3380, 4016].forEach((lx) => {
          addGlow(lx, 240, 355, '254, 249, 225', lA);
          addCounterBounce(lx, 200, '254, 248, 220', bA);
        });
      }

      // Kasa fiskalna, Zegar LED, Skaner laserowy, Terminal
      const regRgb = session.receiptJammed ? '239, 68, 68' : '74, 222, 128';
      addGlow(LAYOUT.registerRect.x + 110, LAYOUT.registerRect.y + 26, 92, regRgb, 0.16 * darkVis);
      addGlow(LAYOUT.clockRect.x + 48, LAYOUT.clockRect.y + 24, 72, '239, 68, 68', 0.16 * darkVis);

      const scanFlash = clamp(Number(state && state.scanFlashTimer) || 0, 0, 1);
      addGlow(
        LAYOUT.scannerRect.x + 42, LAYOUT.scannerRect.y + 22,
        scanFlash > 0.05 ? 115 : 74,
        scanFlash > 0.05 ? '74, 222, 128' : '239, 68, 68',
        (scanFlash > 0.05 ? 0.34 : 0.11) * darkVis
      );

      if (state && state.terminalStatus === 'ready') {
        const tp = 0.75 + 0.25 * Math.sin(time * 6.5);
        addGlow(LAYOUT.terminalRect.x + 62, LAYOUT.terminalRect.y + 38, 96, '56, 189, 248', 0.24 * tp * darkVis);
      }

      // Radio PRL + kolumny Unitra Hi-Fi reagujące na rytm
      if (state && state.radioOn) {
        const beat = 0.72 + 0.28 * Math.sin(time * 7.4);
        addGlow(LAYOUT.radioRect.x + 98, LAYOUT.radioRect.y + 20, 74, '253, 224, 71', 0.16 * darkVis);
        addGlow(LAYOUT.radioRect.x + 98, LAYOUT.radioRect.y + 33, 38, '74, 222, 128', 0.14 * beat * darkVis);
        if (dane.hasUpgrade(session, 'eq_hifi_radio')) {
          addGlow(1409, 138, 56, '74, 222, 128', 0.13 * beat * darkVis);
          addGlow(2305, 138, 56, '74, 222, 128', 0.13 * beat * darkVis);
        }
      }

      // Lampa UV z pulsowaniem i fioletowym rozlaniem na blacie
      if (dane.hasUpgrade(session, 'eq_uv_lamp')) {
        const uvP = 0.84 + 0.16 * Math.sin(time * 4.4);
        addGlow(UV_LAMP_RECT.x + 28, UV_LAMP_RECT.y + 38, 92, '168, 85, 247', 0.26 * uvP * darkVis);
      }

      // Lodówka (chłodna cyjanowa łuna + odbicie na blacie) i Ekspres Caffè (ciepły bursztyn)
      const fr = LAYOUT.fridgeRect;
      addGlow(fr.x + fr.w * 0.5, fr.y + fr.h * 0.5, 340, '56, 189, 248', 0.16 * darkVis);
      addCounterBounce(fr.x + fr.w * 0.5, 240, '125, 211, 252', 0.10 * darkVis);
      if (dane.hasUpgrade(session, 'eq_coffee')) {
        const cr = LAYOUT.coffeeRect;
        addGlow(cr.x + cr.w * 0.5, cr.y + 150, 145, '251, 191, 36', 0.16 * darkVis);
      }

      // Szyld LED 24H nad oknem
      if (dane.hasUpgrade(session, 'eq_led_sign')) {
        addGlow(1200 + SHIFT_X, 26, 230, '56, 189, 248', 0.22 * darkVis);
      }

      // Świecące ozdoby (Lampa Lawa, Neon OTWARTE, Lampki Choinkowe, Akwarium)
      if (dane && dane.isDecorationActive(session, 'dec_lava_lamp')) {
        const lp = 0.82 + 0.18 * Math.sin(time * 1.9);
        addGlow(2264, 416, 108, '236, 72, 153', 0.36 * lp * darkVis);
        addGlow(2264, 424, 58, '251, 146, 60', 0.22 * lp * darkVis);
      }
      if (dane && dane.isDecorationActive(session, 'dec_neon_open')) {
        addGlow(1646, 298, 128, '236, 72, 153', 0.30 * darkVis);
        addGlow(1646, 298, 86, '56, 189, 248', 0.16 * darkVis);
      }
      if (dane && dane.isDecorationActive(session, 'dec_fairy_lights')) {
        addGlow(1860, 184, 360, '254, 240, 138', 0.22 * darkVis);
        addGlow(1059, 96, 220, '254, 240, 138', 0.16 * darkVis);
      }
      if (dane && dane.isDecorationActive(session, 'dec_fishbowl')) {
        addGlow(1208, 480, 62, '56, 189, 248', 0.12 * darkVis);
      }

      // Subtelny złoty reflektor nad aktualnym HITEM DNIA (jeśli leży na głównych półkach)
      if (session && session.hitOfDayProdId) {
        const hitProd = (P() && P().getProductById(session.hitOfDayProdId)) || (dane && dane.PRODUCT_MAP && dane.PRODUCT_MAP.get(session.hitOfDayProdId));
        if (hitProd && !(typeof dane.isUnderZone === 'function' && dane.isUnderZone(hitProd.zone))) {
          const hr = resolveProductSlotRect(hitProd, getAllProductsList());
          const hp = 0.75 + 0.25 * Math.sin(time * 3.4);
          addGlow(hr.x + hr.w * 0.5, hr.y + hr.h * 0.45, Math.max(hr.w, hr.h) * 0.95, '250, 204, 21', 0.18 * hp);
        }
      }

      ctx.restore();
    }
    ctx.restore();
  }

  function drawAtmosphericShaderPass(ctx, viewW, viewH, session, state, lighting, quality, blend, time) {
    if (!lighting || quality === 'low') return;
    ctx.save();

    // 1. Pory dnia: dwutonowe filmowe tonowanie (Split-Toning LUT)
    if (lighting.goldenTint > 0.015) {
      ctx.globalCompositeOperation = 'screen';
      const gGrad = ctx.createLinearGradient(0, 0, viewW, viewH);
      gGrad.addColorStop(0, `rgba(251, 146, 60, ${(lighting.goldenTint * 0.62).toFixed(3)})`);
      gGrad.addColorStop(0.52, `rgba(253, 224, 71, ${(lighting.goldenTint * 0.20).toFixed(3)})`);
      gGrad.addColorStop(1, 'rgba(120, 53, 15, 0)');
      ctx.fillStyle = gGrad; ctx.fillRect(0, 0, viewW, viewH);
    } else if (lighting.dawnTint > 0.015) {
      ctx.globalCompositeOperation = 'screen';
      const dGrad = ctx.createLinearGradient(0, 0, 0, viewH);
      dGrad.addColorStop(0, `rgba(251, 113, 133, ${(lighting.dawnTint * 0.46).toFixed(3)})`);
      dGrad.addColorStop(0.5, `rgba(254, 215, 170, ${(lighting.dawnTint * 0.26).toFixed(3)})`);
      dGrad.addColorStop(1, 'rgba(30, 58, 138, 0)');
      ctx.fillStyle = dGrad; ctx.fillRect(0, 0, viewW, viewH);
    }

    if (lighting.coolTint > 0.015) {
      ctx.globalCompositeOperation = 'multiply';
      const cGrad = ctx.createLinearGradient(0, 0, 0, viewH);
      const a = clamp(lighting.coolTint * 0.66, 0, 0.17);
      cGrad.addColorStop(0, `rgba(170, 204, 236, ${a.toFixed(3)})`);
      cGrad.addColorStop(1, `rgba(142, 176, 212, ${(a * 0.76).toFixed(3)})`);
      ctx.fillStyle = cGrad; ctx.fillRect(0, 0, viewW, viewH);

      // Chłodna deszczowa mgiełka w narożnikach ekranu
      if (lighting.weather === 'rain' && quality === 'ultra') {
        ctx.globalCompositeOperation = 'screen';
        const mistG = ctx.createRadialGradient(viewW * 0.5, viewH * 0.5, Math.min(viewW, viewH) * 0.36, viewW * 0.5, viewH * 0.5, Math.max(viewW, viewH) * 0.78);
        mistG.addColorStop(0, 'rgba(148, 197, 235, 0)');
        mistG.addColorStop(1, 'rgba(148, 197, 235, 0.08)');
        ctx.fillStyle = mistG; ctx.fillRect(0, 0, viewW, viewH);
      }
    }

    if (lighting.nightTint > 0.015) {
      ctx.globalCompositeOperation = 'screen';
      const nGrad = ctx.createRadialGradient(viewW * 0.5, viewH * 0.25, 40, viewW * 0.5, viewH * 0.5, Math.max(viewW, viewH) * 0.72);
      nGrad.addColorStop(0, 'rgba(30, 58, 138, 0)');
      nGrad.addColorStop(1, `rgba(30, 64, 175, ${(lighting.nightTint * 0.34).toFixed(3)})`);
      ctx.fillStyle = nGrad; ctx.fillRect(0, 0, viewW, viewH);
    }

    // 2. Specjalne shadery dla wszystkich 10 Eventów Dnia
    if (lighting.eventRgb && lighting.eventAlpha > 0) {
      const pulse = 0.86 + 0.14 * Math.sin(time * 1.45);
      ctx.globalCompositeOperation = 'screen';
      const eGrad = ctx.createLinearGradient(0, 0, lighting.secondaryRgb ? viewW : 0, viewH);
      eGrad.addColorStop(0, `rgba(${lighting.eventRgb}, ${(lighting.eventAlpha * pulse).toFixed(3)})`);
      eGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
      eGrad.addColorStop(1, `rgba(${lighting.secondaryRgb || lighting.eventRgb}, ${(lighting.eventAlpha * 0.65 * pulse).toFixed(3)})`);
      ctx.fillStyle = eGrad; ctx.fillRect(0, 0, viewW, viewH);

      // Falowanie gorącego powietrza podczas Fali Upałów (heatwave)
      if (lighting.eventId === 'heatwave' && quality === 'ultra' && blend < 0.5) {
        for (let h = 0; h < 3; h++) {
          const hy = ((viewH - ((time * (22 + h * 7) + h * 190) % (viewH + 80))) + viewH) % viewH;
          const hg = ctx.createLinearGradient(0, hy - 22, 0, hy + 22);
          hg.addColorStop(0, 'rgba(254, 215, 130, 0)');
          hg.addColorStop(0.5, 'rgba(254, 215, 130, 0.042)');
          hg.addColorStop(1, 'rgba(254, 215, 130, 0)');
          ctx.fillStyle = hg; ctx.fillRect(0, hy - 22, viewW, 44);
        }
      }

      // Subtelny klimat VHS/Synthwave podczas Festynu Retro PRL
      if (lighting.eventId === 'retro_festival' && quality === 'ultra') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = 'rgba(240, 171, 252, 0.025)';
        for (let sy = 0; sy < viewH; sy += 4) ctx.fillRect(0, sy, viewW, 1);
      }
    }

    // 3. Kinowa flara anamorficzna (Anamorphic Lens Streak) przy jasnym okienku lub LED 24H
    if (quality === 'ultra' && blend < 0.35 && state) {
      const camX = state.cameraX !== undefined ? state.cameraX : (1200 + SHIFT_X);
      const flareAlpha = Math.max(lighting.sunBeamAlpha * 0.42, (D().hasUpgrade(session, 'eq_led_sign') && lighting.duskFactor > 0.35 ? 0.16 : 0));
      if (flareAlpha > 0.04) {
        const anchorPt = worldToScreen(1200 + SHIFT_X, lighting.sunBeamAlpha > 0.12 ? 196 : 24, viewW, viewH, camX);
        if (anchorPt.x > -180 && anchorPt.x < viewW + 180) {
          ctx.globalCompositeOperation = 'lighter';
          const isCyan = lighting.sunBeamAlpha <= 0.12;
          const rgb = isCyan ? '125, 211, 252' : '254, 232, 165';
          const flW = Math.min(viewW * 0.72, 520);
          const flG = ctx.createRadialGradient(anchorPt.x, anchorPt.y, 4, anchorPt.x, anchorPt.y, flW * 0.5);
          flG.addColorStop(0, `rgba(${rgb}, ${(flareAlpha * 0.65).toFixed(3)})`);
          flG.addColorStop(0.35, `rgba(${rgb}, ${(flareAlpha * 0.22).toFixed(3)})`);
          flG.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = flG;
          ctx.beginPath(); ctx.ellipse(anchorPt.x, anchorPt.y, flW * 0.5, isCyan ? 6 : 9, 0, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // 4. Ciepła atmosfera wolframowa pod ladą (gdy gracz zejdzie na dół [S])
    if (blend > 0.25) {
      ctx.globalCompositeOperation = 'screen';
      const uGrad = ctx.createRadialGradient(viewW * 0.5, viewH * 0.16, 30, viewW * 0.5, viewH * 0.45, Math.max(viewW, viewH) * 0.68);
      uGrad.addColorStop(0, `rgba(254, 232, 165, ${(0.09 * blend).toFixed(3)})`);
      uGrad.addColorStop(1, 'rgba(254, 232, 165, 0)');
      ctx.fillStyle = uGrad; ctx.fillRect(0, 0, viewW, viewH);
    }

    // 5. Subtelne analogowe ziarno filmowe (Ultra)
    if (quality === 'ultra') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.34;
      const ox = Math.floor((time * 12) % 32);
      const oy = Math.floor((time * 7) % 32);
      ctx.save();
      ctx.translate(-ox, -oy);
      ctx.fillStyle = getShaderGrainPattern(ctx);
      ctx.fillRect(ox, oy, viewW + 32, viewH + 32);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawAtmosphereAndOverlays(ctx, viewW, viewH, session, state, settings, lighting, tfActive, blend, time) {
    const q = (settings && settings.graphicsQuality) || 'ultra';

    drawAtmosphericShaderPass(ctx, viewW, viewH, session, state, lighting, q, blend, time);

    // 3-warstwowy pływający pyłek w powietrzu + miękkie pierwszoplanowe kółka bokeh
    if (q === 'ultra') {
      const dustBoost = lighting ? (1 + lighting.sunBeamAlpha * 1.75) : 1;
      const dustRgb = (lighting && lighting.eventId === 'retro_festival')
        ? '244, 180, 255'
        : ((lighting && lighting.coolTint > 0.10) ? '224, 242, 254' : '254, 249, 195');

      ctx.save();
      // Warstwa drobnych i średnich drobinek kurzu
      for (let i = 0; i < 32; i++) {
        const speed = 5 + (i % 5) * 2.2;
        const px = ((i * 173 + time * speed) % viewW);
        const py = ((i * 97 + Math.sin(time * 0.85 + i) * 28) % viewH + viewH) % viewH;
        const a = clamp((0.07 + 0.11 * Math.sin(time * 1.7 + i * 2.1)) * dustBoost, 0.03, 0.34);
        const rad = 0.9 + (i % 3) * 0.55;
        ctx.fillStyle = `rgba(${dustRgb}, ${a.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2); ctx.fill();
      }
      // 6 miękkich pierwszoplanowych bokeh (delikatna głębia optyczna)
      for (let k = 0; k < 6; k++) {
        const bx = ((k * 271 + time * (11 + k * 2)) % (viewW + 40)) - 20;
        const by = ((k * 139 + Math.cos(time * 0.55 + k * 1.7) * 34) % viewH + viewH) % viewH;
        const br = 5.5 + (k % 3) * 3.0;
        const ba = clamp((0.045 + 0.045 * Math.sin(time * 1.2 + k * 2.3)) * dustBoost, 0.02, 0.14);
        const bg = ctx.createRadialGradient(bx, by, br * 0.15, bx, by, br);
        bg.addColorStop(0, `rgba(${dustRgb}, ${ba.toFixed(3)})`);
        bg.addColorStop(1, `rgba(${dustRgb}, 0)`);
        ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // Filmowa winieta reagująca na porę dnia i event
    if (q !== 'low') {
      const vigA = 0.28 + (lighting ? lighting.effectiveDarkness * 0.25 : 0) + (blend > 0.5 ? 0.08 : 0);
      const vigRgb = (lighting && lighting.eventVigRgb) || '4, 7, 14';
      const vg = ctx.createRadialGradient(viewW * 0.5, viewH * 0.48, Math.min(viewW, viewH) * 0.35, viewW * 0.5, viewH * 0.5, Math.max(viewW, viewH) * 0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(${vigRgb}, ${clamp(vigA, 0.22, 0.66).toFixed(2)})`);
      ctx.fillStyle = vg; ctx.fillRect(0, 0, viewW, viewH);
    }

    // Strzałki krawędziowe przesuwania panoramy
    if (tfActive && state && !(state.modalType && !state.modalMinimized)) {
      const canPanLeft = tfActive.clampedCamX > tfActive.minCamX + 10;
      const canPanRight = tfActive.clampedCamX < tfActive.maxCamX - 10;
      const activeDir = state.edgePanDir || 0;
      const drawSideCue = (dir) => {
        const isActive = activeDir === dir;
        const cy = viewH * 0.48, cx = dir < 0 ? 16 : viewW - 16;
        ctx.save();
        if (isActive) {
          ctx.fillStyle = 'rgba(230, 184, 92, 0.20)';
          ctx.beginPath(); ctx.arc(cx, cy, 18, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = isActive ? 'rgba(254, 240, 138, 0.96)' : 'rgba(230, 184, 92, 0.40)';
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

  // =========================================================================
  // 9B. WBUDOWANY SYSTEM TOOLTIP HD v3.8 (79 PRODUKTÓW + LICENCJE + URZĄDZENIA)
  // =========================================================================
  const CATEGORY_LABELS_PL = Object.freeze({
    drobne:      'Drobiazgi przy kasie',
    slodycze:    'Słodycze',
    bilety:      'Bilety komunikacji ZTM',
    tyton:       'Wyroby tytoniowe (18+)',
    vape:        'Strefa Vape (18+)',
    alkohol:     'Alkohol 100 ml (18+)',
    napoje:      'Napoje z lodówki',
    kawa:        'Kawa i Herbata na wynos',
    prasa:       'Prasa i krzyżówki',
    zdrapki:     'Zdrapki loteryjne (18+)',
    slone:       'Słone przekąski',
    jedzenie:    'Jedzenie i wypieki',
    pod_lada:    'Zaplecze pod ladą',
    elektronika: 'Akcesoria GSM',
    hobby:       'Retro i Hobby',
    domowe:      'Artykuły domowe i pogodowe'
  });

  const TAG_LABELS_PL = Object.freeze({
    slodkie: 'Słodkie', slone: 'Słone', zimne: 'Zimne', cieple: 'Ciepłe',
    ostre: 'Ostre', czekolada: 'Czekolada', owoc: 'Owocowe', mieta: 'Miętowe',
    mocne: 'Mocne', lekkie: 'Lekkie', tanie: 'Tanie', premium: 'Premium',
    higiena: 'Higiena', apteczka: 'Apteczka', biurowe: 'Biurowe', poczta: 'Poczta',
    retro: 'Retro', gsm: 'GSM', deszcz: 'Na deszcz', slonce: 'Na słońce',
    konkretne: 'Syte', zdrowe: 'Zdrowe', gazowane: 'Gazowane', wypiek: 'Wypiek',
    ogien: 'Do ognia', bilet: 'Przejazd', prasa: 'Do czytania', zdrapka: 'Loteria',
    naprawa: 'Naprawa', auto: 'Do auta', kawa: 'Kawa', herbata: 'Herbata',
    yerba: 'Yerba', energetyk: 'Energetyk', zero: 'Bez cukru', duze: 'Duże'
  });

  // Śledzenie pozycji myszy nad płótnem (znormalizowane [0..1] — odporne na DPR i skalowanie)
  const hoverPtr = { overCanvas: false, isTouch: false, nx: 0.5, ny: 0.5 };
  const tooltipAnim = { key: null, alpha: 0, lastTime: 0 };

  if (typeof document !== 'undefined') {
    document.addEventListener('pointermove', (e) => {
      hoverPtr.isTouch = e.pointerType === 'touch';
      if (hoverPtr.isTouch) { hoverPtr.overCanvas = false; return; }
      const t = e.target;
      const isGameCanvas = Boolean(t && t.tagName === 'CANVAS' && t.closest && t.closest('.ksk-canvas-wrap'));
      hoverPtr.overCanvas = isGameCanvas;
      if (isGameCanvas) {
        const rect = t.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          hoverPtr.nx = clamp((e.clientX - rect.left) / rect.width, 0, 1);
          hoverPtr.ny = clamp((e.clientY - rect.top) / rect.height, 0, 1);
        }
      }
    }, true);
    document.addEventListener('pointerleave', () => { hoverPtr.overCanvas = false; }, true);
    window.addEventListener('blur', () => { hoverPtr.overCanvas = false; });
  }

  function wrapTooltipLines(ctx, text, maxW, maxLines = 2) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    const lines = [];
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = `${cur} ${words[i]}`;
      if (ctx.measureText(test).width <= maxW) {
        cur = test;
      } else {
        lines.push(cur);
        cur = words[i];
        if (lines.length >= maxLines - 1) {
          const rest = [cur].concat(words.slice(i + 1)).join(' ');
          let trimmed = rest;
          while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxW) {
            trimmed = trimmed.slice(0, -1);
          }
          lines.push(trimmed === rest ? rest : `${trimmed}…`);
          return lines;
        }
      }
    }
    lines.push(cur);
    return lines;
  }

  function findLockedProductUnderPointer(session, viewW, viewH, inUnderView, activeCamX) {
    const dane = D();
    if (!dane || !session) return null;
    const wp = screenToWorld(hoverPtr.nx * viewW, hoverPtr.ny * viewH, viewW, viewH, activeCamX);
    const products = getAllProductsList();
    for (let i = 0; i < products.length; i++) {
      const prod = products[i];
      if (dane.isProductUnlocked(session, prod.id)) continue;
      if ((prod.zone === 'left' && prod.shelfRow === 1) || (prod.zone === 'right' && prod.cat === 'kawa')) continue;
      const prodIsUnder = typeof dane.isUnderZone === 'function' ? dane.isUnderZone(prod.zone) : (prod.zone === 'under');
      if (prodIsUnder !== inUnderView) continue;
      const r = resolveProductSlotRect(prod, products);
      if (wp.x >= r.x && wp.x <= r.x + r.w && wp.y >= r.y && wp.y <= r.y + r.h) {
        return prod;
      }
    }
    return null;
  }

  function getDynamicZoneTooltipSpec(zoneKey, session, state) {
    const dane = D();
    if (zoneKey === 'radio') {
      const isOn = Boolean(state && state.radioOn);
      return {
        title: `Radio PRL Unitra · ${isOn ? 'GRA' : 'WYCISZONE'}`,
        desc: 'LPM: następna stacja FM [N] · PPM: wycisz [M]',
        accent: isOn ? '#4ade80' : '#94a3b8',
        rect: LAYOUT.radioRect
      };
    }
    if (zoneKey === 'light_switch') {
      const ov = session && session.lightsOverride;
      const modeTxt = ov === true ? 'WŁĄCZONE' : (ov === false ? 'WYŁĄCZONE' : 'AUTOMATYCZNE');
      return {
        title: `Włącznik świetlówek (${modeTxt})`,
        desc: 'Kliknij lub [L], by przełączyć oświetlenie kiosku',
        accent: '#fde047',
        rect: LAYOUT.lightSwitchRect
      };
    }
    if (zoneKey === 'cloth') {
      const cleanPct = Math.round((1 - clamp(Number(session && session.windowDirt) || 0, 0, 1)) * 100);
      return {
        title: `Szmatka z mikrofibry · Szyba ${cleanPct}%`,
        desc: cleanPct < 96 ? 'Kliknij, aby przetrzeć szybę (+2 Renomy za błysk!)' : 'Szyba lśni czystością — klienci to doceniają!',
        accent: cleanPct < 65 ? '#fde047' : '#38bdf8',
        rect: LAYOUT.clothRect
      };
    }
    if (zoneKey === 'notebook') {
      const allP = getAllProductsList();
      let lowCnt = 0;
      for (let i = 0; i < allP.length; i++) {
        if (dane && dane.isProductUnlocked(session, allP[i].id) && (Number(session.stock[allP[i].id]) || 0) <= 2) lowCnt++;
      }
      return {
        title: 'Zeszyt Hurtowni & Hit Dnia',
        desc: lowCnt > 0 ? `Uwaga: ${lowCnt} towar(y) ma niski stan (≤2 szt.) · Kliknij [B]` : 'Zamów dostawy towarów lub ustaw HIT DNIA [B]',
        accent: lowCnt > 0 ? '#f87171' : '#38bdf8',
        rect: LAYOUT.notebookRect
      };
    }
    if (zoneKey === 'register') {
      const jammed = Boolean(session && session.receiptJammed);
      return {
        title: jammed ? 'Kasa POS-99 · ZACIĘTY PARAGON!' : 'Kasa Fiskalna POS-99',
        desc: jammed ? 'Kliknij kasę, aby wyrwać zacięty papier!' : 'Kliknij lub [Tab], aby otworzyć konsolę 3×4',
        accent: jammed ? '#ef4444' : '#4ade80',
        rect: LAYOUT.registerRect
      };
    }
    if (zoneKey === 'terminal') {
      const ready = state && state.terminalStatus === 'ready';
      return {
        title: ready ? 'Terminal Gotowy — Podaj Klientowi!' : 'Terminal Płatniczy NFC',
        desc: ready ? 'Chwyć terminal i przeciągnij na okienko klienta' : 'Obsługuje karty zbliżeniowe, kody paczek i doładowania',
        accent: '#38bdf8',
        rect: LAYOUT.terminalRect
      };
    }
    if (zoneKey === 'scanner') {
      const sumGr = Math.max(0, Number(state && state.scannerTotalGr) || 0);
      const hasAuto = dane && dane.hasUpgrade(session, 'eq_scanner');
      return {
        title: `Skaner Kodów · Suma: ${dane ? dane.formatPln(sumGr) : '0,00 zł'}`,
        desc: hasAuto ? 'Kliknij lub [Spacja], by przepisać sumę na kasę' : 'Przeciągnij towar przez wiązkę przed położeniem na tackę',
        accent: '#f87171',
        rect: LAYOUT.scannerRect
      };
    }
    if (zoneKey === 'uv_lamp') {
      return {
        title: 'Lampa UV Banku Mecepy',
        desc: 'Kliknij podczas płatności, by wykryć fałszywki (+5 Renomy)',
        accent: '#c084fc',
        rect: UV_LAMP_RECT
      };
    }
    if (zoneKey === 'under_toggle' || zoneKey === 'under_toggle_left' || zoneKey === 'under_toggle_right') {
      const boxes = (session && Array.isArray(session.deliveries)) ? session.deliveries.length : 0;
      const rectMap = {
        under_toggle: LAYOUT.underToggleBtn,
        under_toggle_left: LAYOUT.underToggleLeftBtn,
        under_toggle_right: LAYOUT.underToggleRightBtn
      };
      return {
        title: `Zejdź pod ladę [S]${boxes > 0 ? ` · Dostawy: ${boxes}` : ''}`,
        desc: boxes > 0 ? `Czeka ${boxes} karton(y) dostaw do rozłożenia na półki!` : 'Zaplecze pod ladą: GSM, Retro, Kram, Torby i Dostawy',
        accent: '#e6b85c',
        rect: rectMap[zoneKey]
      };
    }
    return null;
  }

  function drawZoneTooltip(ctx, viewW, viewH, session, state, zoneKey, activeCamX, alpha) {
    const spec = getDynamicZoneTooltipSpec(zoneKey, session, state);
    if (!spec || !spec.rect) return;
    const rect = spec.rect;

    const topPt = worldToScreen(rect.x + rect.w * 0.5, rect.y, viewW, viewH, activeCamX);
    const botPt = worldToScreen(rect.x + rect.w * 0.5, rect.y + rect.h, viewW, viewH, activeCamX);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '800 11.5px "Space Grotesk", sans-serif';
    const titleW = ctx.measureText(spec.title).width;
    ctx.font = '600 9.8px Inter, sans-serif';
    const descW = ctx.measureText(spec.desc).width;

    const cardW = clamp(Math.ceil(Math.max(titleW, descW) + 28), 168, Math.min(300, viewW - 20));
    const cardH = 46;
    const preferAbove = (topPt.y - cardH - 12) >= 54;
    const slideOff = (1 - alpha) * (preferAbove ? 5 : -5);
    const cardX = clamp(Math.round(topPt.x - cardW * 0.5), 10, Math.max(10, viewW - cardW - 10));
    const cardY = preferAbove
      ? Math.max(52, Math.round(topPt.y - cardH - 10 + slideOff))
      : Math.min(viewH - cardH - 10, Math.round(botPt.y + 10 + slideOff));

    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    roundedRect(ctx, cardX + 2, cardY + 4, cardW, cardH, 7); ctx.fill();

    const bgG = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
    bgG.addColorStop(0, 'rgba(15, 29, 25, 0.97)');
    bgG.addColorStop(1, 'rgba(7, 13, 17, 0.98)');
    ctx.fillStyle = bgG;
    roundedRect(ctx, cardX, cardY, cardW, cardH, 7); ctx.fill();

    ctx.strokeStyle = spec.accent || 'rgba(230, 184, 92, 0.72)'; ctx.lineWidth = 1.4;
    roundedRect(ctx, cardX, cardY, cardW, cardH, 7); ctx.stroke();

    ctx.fillStyle = spec.accent || '#e6b85c';
    roundedRect(ctx, cardX + 2, cardY + 7, 3.2, cardH - 14, 1.5); ctx.fill();

    ctx.fillStyle = '#fef3c7'; ctx.font = '800 11.4px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(spec.title, cardX + 12, cardY + 18.5);
    ctx.fillStyle = '#cbd5e1'; ctx.font = '600 9.6px Inter, sans-serif';
    ctx.fillText(spec.desc, cardX + 12, cardY + 35);
    ctx.restore();
  }

  function drawLockedLicenseTooltip(ctx, viewW, viewH, session, settings, prodId, inUnderView, activeCamX, alpha, time) {
    const dane = D();
    const products = getAllProductsList();
    const prod = (P() && P().getProductById(prodId)) || (dane && dane.PRODUCT_MAP && dane.PRODUCT_MAP.get(prodId));
    if (!prod || !dane) return;

    const upgObj = prod.unlockUpgrade && dane.UPGRADE_MAP ? dane.UPGRADE_MAP.get(prod.unlockUpgrade) : null;
    const slot = resolveProductSlotRect(prod, products);
    const topPt = worldToScreen(slot.x + slot.w * 0.5, slot.y, viewW, viewH, activeCamX);
    const botPt = worldToScreen(slot.x + slot.w * 0.5, slot.y + slot.h, viewW, viewH, activeCamX);

    const cardW = Math.min(284, Math.max(226, viewW - 24));
    const cardH = 92;
    const preferAbove = (topPt.y - cardH - 14) >= 56;
    const slideOff = (1 - alpha) * (preferAbove ? 6 : -6);
    const cardX = clamp(Math.round(topPt.x - cardW * 0.5), 10, Math.max(10, viewW - cardW - 10));
    const cardY = preferAbove
      ? Math.max(54, Math.round(topPt.y - cardH - 12 + slideOff))
      : Math.min(viewH - cardH - 10, Math.round(botPt.y + 12 + slideOff));
    const arrowX = clamp(topPt.x, cardX + 18, cardX + cardW - 18);

    const canAfford = Boolean(upgObj && (session.moneyGr || 0) >= upgObj.costGr && (session.moneyGr || 0) >= 0);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
    roundedRect(ctx, cardX + 3, cardY + 5, cardW, cardH, 8); ctx.fill();

    const bgG = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
    bgG.addColorStop(0, 'rgba(18, 26, 38, 0.97)');
    bgG.addColorStop(1, 'rgba(9, 13, 22, 0.98)');
    ctx.fillStyle = bgG;
    roundedRect(ctx, cardX, cardY, cardW, cardH, 8); ctx.fill();

    ctx.fillStyle = preferAbove ? 'rgba(9, 13, 22, 0.98)' : 'rgba(18, 26, 38, 0.97)';
    ctx.beginPath();
    if (preferAbove) {
      ctx.moveTo(arrowX - 7, cardY + cardH - 0.5); ctx.lineTo(arrowX + 7, cardY + cardH - 0.5); ctx.lineTo(arrowX, cardY + cardH + 7);
    } else {
      ctx.moveTo(arrowX - 7, cardY + 0.5); ctx.lineTo(arrowX + 7, cardY + 0.5); ctx.lineTo(arrowX, cardY - 7);
    }
    ctx.closePath(); ctx.fill();

    ctx.strokeStyle = canAfford ? '#fde047' : 'rgba(148, 163, 184, 0.58)'; ctx.lineWidth = 1.5;
    roundedRect(ctx, cardX, cardY, cardW, cardH, 8); ctx.stroke();

    // Przyciemniona miniaturka zablokowanego produktu + ikona kłódki
    const thX = cardX + 12, thY = cardY + 12, thS = 40;
    ctx.fillStyle = 'rgba(6, 10, 16, 0.92)';
    roundedRect(ctx, thX, thY, thS, thS, 5); ctx.fill();
    ctx.save(); ctx.globalAlpha = 0.42 * alpha;
    drawProduct(ctx, prod, thX + 2, thY + 2, thS - 4, thS - 4, { quality: (settings && settings.graphicsQuality) || 'ultra', time });
    ctx.restore();
    // Mini kłódka na środku miniaturki
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(thX + 20, thY + 18, 4.5, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#eab308'; roundedRect(ctx, thX + 14, thY + 18, 12, 10, 2); ctx.fill();
    ctx.fillStyle = '#090d16'; ctx.beginPath(); ctx.arc(thX + 20, thY + 23, 1.5, 0, Math.PI * 2); ctx.fill();

    const textX = thX + thS + 10;
    ctx.fillStyle = '#fef3c7'; ctx.font = '800 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(prod.name.slice(0, 24), textX, cardY + 23);
    ctx.fillStyle = '#94a3b8'; ctx.font = '700 9.4px Inter, sans-serif';
    ctx.fillText(`Detal: ${dane.formatPln(prod.priceGr)} · Wymaga licencji`, textX, cardY + 37);

    ctx.fillStyle = '#fde047'; ctx.font = '800 9.8px Inter, sans-serif';
    ctx.fillText(upgObj ? upgObj.name.slice(0, 32) : 'Odblokuj w Ulepszeniach', textX, cardY + 51);

    const divY = cardY + 61;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cardX + 12, divY); ctx.lineTo(cardX + cardW - 12, divY); ctx.stroke();

    ctx.font = '800 10.5px "Space Grotesk", monospace';
    ctx.fillStyle = canAfford ? '#4ade80' : '#fca5a5'; ctx.textAlign = 'left';
    ctx.fillText(upgObj ? `Koszt licencji: ${dane.formatPln(upgObj.costGr)}` : 'Licencja towarowa', cardX + 12, cardY + 79);

    ctx.font = '700 8.8px Inter, sans-serif';
    ctx.fillStyle = canAfford ? '#fef08a' : '#94a3b8'; ctx.textAlign = 'right';
    ctx.fillText(canAfford ? 'Stać Cię! Ulepszenia [U]' : 'Ulepszenia [U]', cardX + cardW - 12, cardY + 79);
    ctx.restore();
  }

  function drawProductTooltip(ctx, viewW, viewH, session, settings, prodId, inUnderView, activeCamX, alpha, time) {
    const dane = D();
    const products = getAllProductsList();
    const prod = (P() && P().getProductById(prodId)) || (dane && dane.PRODUCT_MAP && dane.PRODUCT_MAP.get(prodId));
    if (!prod || !dane || !dane.isProductUnlocked(session, prod.id)) return;

    const isUnderProd = typeof dane.isUnderZone === 'function' ? dane.isUnderZone(prod.zone) : (prod.zone === 'under');
    if (isUnderProd !== inUnderView) return;

    const slot = resolveProductSlotRect(prod, products);
    const topPt = worldToScreen(slot.x + slot.w * 0.5, slot.y, viewW, viewH, activeCamX);
    const botPt = worldToScreen(slot.x + slot.w * 0.5, slot.y + slot.h, viewW, viewH, activeCamX);

    const stock = Math.max(0, Number(session.stock[prod.id]) || 0);
    const isHit = Boolean(session.hitOfDayProdId && session.hitOfDayProdId === prod.id);
    const mkt = typeof dane.getProductMarketInfo === 'function' ? dane.getProductMarketInfo(session, prod) : null;
    const effPriceGr = mkt ? mkt.effectivePriceGr : prod.priceGr;
    const trend = mkt ? mkt.retailTrend : 0;
    const unitCostGr = typeof dane.getUnitWholesaleCostGr === 'function'
      ? dane.getUnitWholesaleCostGr(session, prod)
      : Math.round((prod.packCostGr || 0) / Math.max(1, prod.packSize || 1));
    const profitGr = effPriceGr - unitCostGr;

    const catLabel = CATEGORY_LABELS_PL[prod.cat] || 'Towar kioskowy';
    const descRaw = Array.isArray(prod.aliases) && prod.aliases.length > 0
      ? `Klienci proszą o: ${prod.aliases.join(' / ')}.`
      : `Produkt z działu: ${catLabel.toLowerCase()}.`;

    const niceTags = [];
    if (Array.isArray(prod.tags)) {
      for (let i = 0; i < prod.tags.length && niceTags.length < 4; i++) {
        const lbl = TAG_LABELS_PL[prod.tags[i]];
        if (lbl && niceTags.indexOf(lbl) < 0) niceTags.push(lbl);
      }
    }

    const cardW = Math.min(296, Math.max(232, viewW - 24));
    ctx.save();
    ctx.font = '600 10.2px Inter, sans-serif';
    const descLines = wrapTooltipLines(ctx, descRaw, cardW - 24, 2);

    const hasTagsRow = niceTags.length > 0;
    const cardH = 88 + descLines.length * 13.5 + (hasTagsRow ? 22 : 0);

    const preferAbove = (topPt.y - cardH - 14) >= 56;
    const slideOff = (1 - alpha) * (preferAbove ? 6 : -6);
    const cardX = clamp(Math.round(topPt.x - cardW * 0.5), 10, Math.max(10, viewW - cardW - 10));
    const cardY = preferAbove
      ? Math.max(54, Math.round(topPt.y - cardH - 12 + slideOff))
      : Math.min(viewH - cardH - 10, Math.round(botPt.y + 12 + slideOff));
    const arrowX = clamp(topPt.x, cardX + 18, cardX + cardW - 18);

    ctx.globalAlpha = alpha;

    // Cień głębi
    ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
    roundedRect(ctx, cardX + 3, cardY + 5, cardW, cardH, 8); ctx.fill();

    // Korpus karty w stylistyce Kiosku Mecepy z lekkim połyskiem u góry
    const bgG = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
    bgG.addColorStop(0, 'rgba(17, 34, 29, 0.97)');
    bgG.addColorStop(0.45, 'rgba(10, 19, 20, 0.98)');
    bgG.addColorStop(1, 'rgba(7, 12, 16, 0.99)');
    ctx.fillStyle = bgG;
    roundedRect(ctx, cardX, cardY, cardW, cardH, 8); ctx.fill();

    // Subtelny połysk górnej krawędzi szkła karty
    ctx.fillStyle = 'rgba(255, 251, 235, 0.06)';
    roundedRect(ctx, cardX + 1, cardY + 1, cardW - 2, 24, 7); ctx.fill();

    // Strzałka wskazująca produkt
    ctx.fillStyle = preferAbove ? 'rgba(7, 12, 16, 0.99)' : 'rgba(17, 34, 29, 0.97)';
    ctx.beginPath();
    if (preferAbove) {
      ctx.moveTo(arrowX - 7, cardY + cardH - 0.5);
      ctx.lineTo(arrowX + 7, cardY + cardH - 0.5);
      ctx.lineTo(arrowX, cardY + cardH + 7);
    } else {
      ctx.moveTo(arrowX - 7, cardY + 0.5);
      ctx.lineTo(arrowX + 7, cardY + 0.5);
      ctx.lineTo(arrowX, cardY - 7);
    }
    ctx.closePath(); ctx.fill();

    // Obramowanie + kolorowy pasek identyfikacyjny produktu
    const borderCol = isHit ? '#fde047' : (stock <= 0 ? '#f87171' : 'rgba(230, 184, 92, 0.82)');
    ctx.strokeStyle = borderCol; ctx.lineWidth = 1.6;
    roundedRect(ctx, cardX, cardY, cardW, cardH, 8); ctx.stroke();

    ctx.fillStyle = prod.col1 || '#e6b85c';
    roundedRect(ctx, cardX + 2, cardY + 8, 3.6, cardH - 16, 2); ctx.fill();

    // Miniaturka HD na przyciemnionym postumencie z poświatą koloru produktu
    const thX = cardX + 12, thY = cardY + 10, thS = 44;
    ctx.fillStyle = 'rgba(5, 10, 14, 0.94)';
    roundedRect(ctx, thX, thY, thS, thS, 5); ctx.fill();
    const thGlow = ctx.createRadialGradient(thX + thS * 0.5, thY + thS * 0.5, 2, thX + thS * 0.5, thY + thS * 0.5, thS * 0.65);
    thGlow.addColorStop(0, 'rgba(254, 240, 138, 0.14)');
    thGlow.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = thGlow;
    roundedRect(ctx, thX, thY, thS, thS, 5); ctx.fill();
    ctx.strokeStyle = 'rgba(230, 184, 92, 0.40)'; ctx.lineWidth = 1; ctx.stroke();
    drawProduct(ctx, prod, thX + 2, thY + 2, thS - 4, thS - 4, {
      quality: (settings && settings.graphicsQuality) || 'ultra',
      time
    });

    // Plakietki statusowe (18+ / HIT)
    let rightEdge = cardX + cardW - 10;
    if (prod.age18) {
      const bw = 28;
      ctx.fillStyle = '#dc2626';
      roundedRect(ctx, rightEdge - bw, cardY + 10, bw, 15, 3); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.font = '900 8.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('18+', rightEdge - bw * 0.5, cardY + 20.5);
      rightEdge -= (bw + 4);
    }
    if (isHit) {
      const bw = 34;
      ctx.fillStyle = '#eab308';
      roundedRect(ctx, rightEdge - bw, cardY + 10, bw, 15, 3); ctx.fill();
      ctx.fillStyle = '#090d16'; ctx.font = '900 8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('★ HIT', rightEdge - bw * 0.5, cardY + 20.5);
      rightEdge -= (bw + 4);
    }

    // Nazwa, kategoria, stan i pasek zapasu
    const textX = thX + thS + 9;
    const maxNameW = Math.max(82, rightEdge - textX - 2);
    ctx.font = '800 12.5px "Space Grotesk", sans-serif';
    let nameStr = prod.name || prod.shortName || 'Produkt';
    while (nameStr.length > 4 && ctx.measureText(nameStr).width > maxNameW) {
      nameStr = `${nameStr.slice(0, -2)}…`;
    }
    ctx.fillStyle = '#fef3c7'; ctx.textAlign = 'left';
    ctx.fillText(nameStr, textX, cardY + 22);

    ctx.font = '700 9.4px Inter, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(catLabel, textX, cardY + 35.5);

    const barX = textX, barY = cardY + 46, barW = 74, barH = 5;
    const stockRatio = clamp(stock / Math.max(6, prod.packSize || 8), 0, 1);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.90)';
    roundedRect(ctx, barX, barY, barW, barH, 2.5); ctx.fill();
    if (stock > 0) {
      ctx.fillStyle = stock <= 2 ? '#facc15' : '#4ade80';
      roundedRect(ctx, barX, barY, Math.max(6, barW * stockRatio), barH, 2.5); ctx.fill();
    }
    ctx.font = '800 8.8px "Space Grotesk", monospace';
    ctx.fillStyle = stock <= 0 ? '#f87171' : (stock <= 2 ? '#facc15' : '#86efac');
    ctx.fillText(stock <= 0 ? 'BRAK TOWARU' : `${stock} szt.`, barX + barW + 7, barY + 5.2);

    // Linia podziału
    const divY = cardY + 60;
    ctx.strokeStyle = 'rgba(230, 184, 92, 0.24)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cardX + 12, divY); ctx.lineTo(cardX + cardW - 12, divY); ctx.stroke();

    // Opis słowny (jak klienci pytają o ten towar)
    let curY = divY + 13.5;
    ctx.font = '600 10.2px Inter, sans-serif';
    ctx.fillStyle = '#e2e8f0'; ctx.textAlign = 'left';
    for (let i = 0; i < descLines.length; i++) {
      ctx.fillText(descLines[i], cardX + 12, curY);
      curY += 13.5;
    }

    // Pigułki cech produktu
    if (hasTagsRow) {
      let tx = cardX + 12;
      const ty = curY - 3;
      ctx.font = '700 8.4px Inter, sans-serif';
      for (let i = 0; i < niceTags.length; i++) {
        const tLabel = niceTags[i];
        const tw = ctx.measureText(tLabel).width + 11;
        if (tx + tw > cardX + cardW - 10) break;
        ctx.fillStyle = 'rgba(36, 92, 70, 0.58)';
        roundedRect(ctx, tx, ty, tw, 15, 3.5); ctx.fill();
        ctx.strokeStyle = 'rgba(134, 239, 172, 0.36)'; ctx.lineWidth = 0.8; ctx.stroke();
        ctx.fillStyle = '#dcfce7'; ctx.textAlign = 'center';
        ctx.fillText(tLabel, tx + tw * 0.5, ty + 10.4);
        tx += tw + 4;
      }
    }

    // Stopka: cena detaliczna, marża zysku na sztuce i podpowiedź akcji
    const footY = cardY + cardH - 8.5;
    const trendTxt = trend > 0 ? ' ▲' : (trend < 0 ? ' ▼' : '');
    ctx.font = '800 11.4px "Space Grotesk", monospace';
    ctx.fillStyle = trend > 0 ? '#fca5a5' : (trend < 0 ? '#4ade80' : '#fef08a');
    ctx.textAlign = 'left';
    const priceLabel = `${dane.formatPln(effPriceGr)}${trendTxt}`;
    ctx.fillText(priceLabel, cardX + 12, footY);

    if (profitGr > 0) {
      const pw = ctx.measureText(priceLabel).width;
      ctx.font = '700 8.8px "Space Grotesk", monospace';
      ctx.fillStyle = '#86efac';
      ctx.fillText(`(+${dane.formatPlnShort(profitGr)} zysku)`, cardX + 17 + pw, footY);
    }

    ctx.font = '700 8.5px Inter, sans-serif';
    ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'right';
    ctx.fillText(stock > 0 ? 'Skaner → Tacka' : 'Hurtownia [O]', cardX + cardW - 12, footY);

    ctx.restore();
  }

  function drawHoverTooltipsOverlay(ctx, viewW, viewH, session, state, settings, blend, time) {
    const dt = tooltipAnim.lastTime > 0 ? clamp(time - tooltipAnim.lastTime, 0, 0.1) : 0.016;
    tooltipAnim.lastTime = time;

    const transitioning = blend > 0.08 && blend < 0.92;
    const modalBlocking = Boolean(state && state.modalType && !state.modalMinimized);
    const canShow = Boolean(
      hoverPtr.overCanvas && !hoverPtr.isTouch && !transitioning &&
      session && session.phase === 'open' &&
      state && !state.dragging && !modalBlocking
    );

    const inUnderView = blend >= 0.5;
    const defaultCenterX = 1200 + SHIFT_X;
    const activeCamX = inUnderView
      ? ((state && state.underCameraX !== undefined) ? state.underCameraX : defaultCenterX)
      : ((state && state.cameraX !== undefined) ? state.cameraX : defaultCenterX);

    let desiredKey = null;
    if (canShow) {
      if (state.hoverProductId) {
        desiredKey = `p:${state.hoverProductId}`;
      } else if (!inUnderView && state.hoverZone && getDynamicZoneTooltipSpec(state.hoverZone, session, state)) {
        desiredKey = `z:${state.hoverZone}`;
      } else {
        const lockedProd = findLockedProductUnderPointer(session, viewW, viewH, inUnderView, activeCamX);
        if (lockedProd) desiredKey = `l:${lockedProd.id}`;
      }
    }

    if (!desiredKey) {
      tooltipAnim.alpha = Math.max(0, tooltipAnim.alpha - dt * 11);
      if (tooltipAnim.alpha <= 0.02) { tooltipAnim.key = null; return; }
    } else {
      if (tooltipAnim.key !== desiredKey) {
        tooltipAnim.key = desiredKey;
        tooltipAnim.alpha = 0.25;
      }
      tooltipAnim.alpha = Math.min(1, tooltipAnim.alpha + dt * 10);
    }

    if (!tooltipAnim.key) return;

    if (tooltipAnim.key.startsWith('p:')) {
      drawProductTooltip(ctx, viewW, viewH, session, settings, tooltipAnim.key.slice(2), inUnderView, activeCamX, tooltipAnim.alpha, time);
    } else if (tooltipAnim.key.startsWith('l:')) {
      drawLockedLicenseTooltip(ctx, viewW, viewH, session, settings, tooltipAnim.key.slice(2), inUnderView, activeCamX, tooltipAnim.alpha, time);
    } else if (tooltipAnim.key.startsWith('z:') && !inUnderView) {
      drawZoneTooltip(ctx, viewW, viewH, session, state, tooltipAnim.key.slice(2), activeCamX, tooltipAnim.alpha);
    }
  }

  // =========================================================================
  // 10. TRANSFORMACJA WIDOKU, WARSTWY SCENY I EKSPORT window.KioskGrafika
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
    drawAtmosphereAndOverlays(ctx, viewW, viewH, session, state, settings, lighting, tfActive, blend, time);
    drawHoverTooltipsOverlay(ctx, viewW, viewH, session, state, settings, blend, time);
  }

  window.KioskGrafika = Object.freeze({
    __version: '3.8',
    __hasHoverTooltipV37: true,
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
    drawParcelCardboard,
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
