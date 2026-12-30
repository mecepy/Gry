/* ==========================================================================
   MECEPY GRY — Kiosk Mecepy (Symulator Kiosku 2D): Katalog Produktów v3.2
   Plik: gra-kiosk-produkty.js (v3.2 MASTERPIECE — Segment 1/5)
   Silnik materiałów PBR-2D (DPR do 3.5×, zgrzewy folii, załamania światła,
   szkło, metal, hologramy, cienie kontaktowe) + Kształty 1–8:
   gum, bar, wafer, lollipop, ticket, lighter, cig, cig_slim
   Wymaga: window.KioskDane (gra-kiosk-dane.js v3.0+)
   Zero emoji · 100% Canvas 2D
   Eksport globalny: window.KioskProduktyyy444
   ========================================================================== */
(function () {
  'use strict';

  function D() { return window.KioskDane; }

  const customProducts = [];
  const customProductMap = new Map();
  const customDrawers = new Map();
  const customSlotRects = new Map();
  const spriteCache = new Map();
  const thumbCache = new Map();
  const SHAPE_DRAWERS = Object.create(null);

  // =========================================================================
  // 1. NARZĘDZIA KOLORU I MATERIAŁÓW PBR-2D (FOLIA, SZKŁO, METAL, 2.5D)
  // =========================================================================
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function parseHex(hex) {
    let h = String(hex || '#64748b').replace('#', '').trim();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    if (isNaN(n)) return { r: 100, g: 116, b: 139 };
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function shadeHex(hex, amt) {
    const { r, g, b } = parseHex(hex);
    const f = amt >= 0 ? (255 - r) * amt : r * amt;
    const fg = amt >= 0 ? (255 - g) * amt : g * amt;
    const fb = amt >= 0 ? (255 - b) * amt : b * amt;
    const nr = clamp(Math.round(r + f), 0, 255);
    const ng = clamp(Math.round(g + fg), 0, 255);
    const nb = clamp(Math.round(b + fb), 0, 255);
    return `rgb(${nr},${ng},${nb})`;
  }

  function hexToRgba(hex, alpha) {
    const { r, g, b } = parseHex(hex);
    return `rgba(${r},${g},${b},${clamp(alpha, 0, 1).toFixed(3)})`;
  }

  function rRect(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r || 0, w * 0.5, h * 0.5));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawContactShadow(ctx, cx, cy, rx, ry, alpha = 0.34) {
    ctx.save();
    const g = ctx.createRadialGradient(cx, cy, rx * 0.12, cx, cy, rx);
    g.addColorStop(0, `rgba(4, 7, 12, ${alpha.toFixed(2)})`);
    g.addColorStop(0.65, `rgba(4, 7, 12, ${(alpha * 0.42).toFixed(2)})`);
    g.addColorStop(1, 'rgba(4, 7, 12, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFoilCrimp(ctx, x, y, len, vertical, teeth, depth, colLight, colDark) {
    ctx.save();
    ctx.beginPath();
    const step = len / teeth;
    if (vertical) {
      ctx.moveTo(x, y);
      for (let i = 0; i < teeth; i++) {
        ctx.lineTo(x + depth, y + (i + 0.5) * step);
        ctx.lineTo(x, y + (i + 1) * step);
      }
      ctx.lineTo(x - depth * 0.45, y + len);
      ctx.lineTo(x - depth * 0.45, y);
    } else {
      ctx.moveTo(x, y);
      for (let i = 0; i < teeth; i++) {
        ctx.lineTo(x + (i + 0.5) * step, y + depth);
        ctx.lineTo(x + (i + 1) * step, y);
      }
      ctx.lineTo(x + len, y - depth * 0.45);
      ctx.lineTo(x, y - depth * 0.45);
    }
    ctx.closePath();
    const g = vertical
      ? ctx.createLinearGradient(x - depth, y, x + depth, y)
      : ctx.createLinearGradient(x, y - depth, x, y + depth);
    g.addColorStop(0, colDark);
    g.addColorStop(0.5, colLight);
    g.addColorStop(1, colDark);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Mikro-prążki zgrzewarki termicznej
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 0.65;
    for (let i = 0; i < teeth; i++) {
      ctx.beginPath();
      if (vertical) {
        const py = y + (i + 0.5) * step;
        ctx.moveTo(x - depth * 0.3, py);
        ctx.lineTo(x + depth * 0.7, py);
      } else {
        const px = x + (i + 0.5) * step;
        ctx.moveTo(px, y - depth * 0.3);
        ctx.lineTo(px, y + depth * 0.7);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGlossSweep(ctx, x, y, w, h, alpha = 0.24) {
    ctx.save();
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.32, `rgba(255,255,255,${(alpha * 0.35).toFixed(3)})`);
    g.addColorStop(0.46, `rgba(255,255,255,${alpha.toFixed(3)})`);
    g.addColorStop(0.54, `rgba(255,255,255,${(alpha * 0.18).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  function drawMiniBarcode(ctx, x, y, w, h, dark = '#0f172a') {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = dark;
    const bars = [1.2, 0.7, 1.8, 0.6, 0.9, 2.0, 0.7, 1.3, 0.6, 1.5, 0.8, 1.2];
    let cx = x + 2;
    let i = 0;
    while (cx < x + w - 2.5) {
      const bw = bars[i % bars.length];
      if (i % 2 === 0) ctx.fillRect(cx, y + 1.2, Math.min(bw, x + w - 2 - cx), h - 2.4);
      cx += bw + 0.7;
      i++;
    }
    ctx.restore();
  }

  function drawMetallicSheenVertical(ctx, x, y, w, h, baseHex, darkHex, highlight = 0.42) {
    const g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, shadeHex(darkHex, -0.25));
    g.addColorStop(0.16, baseHex);
    g.addColorStop(0.32, shadeHex(baseHex, highlight));
    g.addColorStop(0.46, baseHex);
    g.addColorStop(0.76, darkHex);
    g.addColorStop(0.90, shadeHex(baseHex, 0.15));
    g.addColorStop(1, shadeHex(darkHex, -0.35));
    return g;
  }

  function drawDroplets(ctx, pts) {
    ctx.save();
    for (let i = 0; i < pts.length; i++) {
      const [dx, dy, dr] = pts[i];
      ctx.fillStyle = 'rgba(6, 20, 36, 0.34)';
      ctx.beginPath(); ctx.ellipse(dx + 0.6, dy + 1.1, dr, dr * 1.15, 0, 0, Math.PI * 2); ctx.fill();
      const dg = ctx.createRadialGradient(dx - dr * 0.35, dy - dr * 0.35, dr * 0.1, dx, dy, dr);
      dg.addColorStop(0, 'rgba(255,255,255,0.92)');
      dg.addColorStop(0.48, 'rgba(224,242,254,0.42)');
      dg.addColorStop(1, 'rgba(14,116,144,0.18)');
      ctx.fillStyle = dg;
      ctx.beginPath(); ctx.ellipse(dx, dy, dr, dr * 1.12, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // =========================================================================
  // 2. KSZTAŁTY PRODUKTÓW 1–8 (PRZESTRZEŃ ROBOCZA 120×120, WYSOKI DETAL)
  // =========================================================================

  // --- 1. GUMA DO ŻUCIA (MIĘTOWA / OWOCOWA — PUDEŁKO 2.5D Z OKIENKIEM DRAŻETEK) ---
  SHAPE_DRAWERS.gum = function (ctx, p) {
    const isFruit = p.id === 'gum_fruit';
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;

    drawContactShadow(ctx, 61, 99, 44, 9, 0.36);

    // Głębia boczna pudełka (2.5D)
    ctx.fillStyle = shadeHex(c3, -0.25);
    rRect(ctx, 18, 28, 86, 68, 10); ctx.fill();

    // Główny korpus pudełka z perłowym gradientem
    const bodyG = ctx.createLinearGradient(15, 25, 98, 95);
    bodyG.addColorStop(0, shadeHex(c1, 0.36));
    bodyG.addColorStop(0.32, c1);
    bodyG.addColorStop(0.78, c3);
    bodyG.addColorStop(1, shadeHex(c3, -0.32));
    ctx.fillStyle = bodyG;
    rRect(ctx, 15, 25, 86, 68, 10); ctx.fill();

    ctx.save();
    rRect(ctx, 15, 25, 86, 68, 10); ctx.clip();

    // Górna klapka zamykająca z linią zgięcia
    const lidG = ctx.createLinearGradient(15, 25, 15, 44);
    lidG.addColorStop(0, shadeHex(c2, 0.25));
    lidG.addColorStop(1, shadeHex(c1, 0.12));
    ctx.fillStyle = lidG;
    ctx.fillRect(15, 25, 86, 17);
    ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(15, 42); ctx.lineTo(101, 42); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(15, 43.2); ctx.lineTo(101, 43.2); ctx.stroke();

    // Półprzezroczyste okienko pokazujące białe/różowe drażetki
    ctx.fillStyle = 'rgba(10, 22, 34, 0.36)';
    rRect(ctx, 22, 47, 72, 22, 11); ctx.fill();
    for (let i = 0; i < 4; i++) {
      const dx = 32 + i * 17.5, dy = 58;
      const dg = ctx.createRadialGradient(dx - 2.5, dy - 2.5, 1, dx, dy, 8.5);
      dg.addColorStop(0, '#ffffff');
      dg.addColorStop(0.65, isFruit ? '#fbcfe8' : '#e0f2fe');
      dg.addColorStop(1, isFruit ? '#db2777' : '#38bdf8');
      ctx.fillStyle = dg;
      rRect(ctx, dx - 7.5, dy - 5.5, 15, 11, 5.5); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.ellipse(dx - 2.2, dy - 2.2, 3.2, 1.4, -0.2, 0, Math.PI * 2); ctx.fill();
    }

    // Dekoracja smakowa: listki mięty lub owoce leśne
    if (!isFruit) {
      for (let s = -1; s <= 1; s += 2) {
        ctx.save(); ctx.translate(27 + (s > 0 ? 4 : 0), 79); ctx.rotate(s * 0.45);
        const lg = ctx.createLinearGradient(-7, -4, 7, 4);
        lg.addColorStop(0, '#4ade80'); lg.addColorStop(1, '#15803d');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.ellipse(0, 0, 8, 4.2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#bbf7d0'; ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.stroke();
        ctx.restore();
      }
    } else {
      const berries = [[24, 78, '#f43f5e'], [31, 81, '#fb7185'], [28, 74, '#e11d48']];
      berries.forEach(([bx, by, col]) => {
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(bx, by, 4.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(bx - 1.2, by - 1.2, 1.3, 0, Math.PI * 2); ctx.fill();
      });
    }

    // Typografia marki
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 11.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(isFruit ? 'BERRY POP' : 'ICE MINT', 63, 81);
    ctx.fillStyle = c2; ctx.font = '800 6.5px Inter, sans-serif';
    ctx.fillText('BEZ CUKRU · 14 SZT.', 63, 89.5);

    drawGlossSweep(ctx, 15, 25, 86, 68, 0.28);
    ctx.restore();

    ctx.strokeStyle = shadeHex(c3, -0.45); ctx.lineWidth = 1.4;
    rRect(ctx, 15, 25, 86, 68, 10); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.34)'; ctx.lineWidth = 0.9;
    rRect(ctx, 16.4, 26.4, 83.2, 65.2, 9); ctx.stroke();
  };

  // --- 2. BATON CZEKOLADOWY / ORZECHOWY (METALICZNA FOLIA Z ZĄBKOWANYMI ZGRZEWAMI) ---
  SHAPE_DRAWERS.bar = function (ctx, p) {
    const isNut = p.id === 'bar_nut';
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;

    drawContactShadow(ctx, 60, 86, 48, 10, 0.36);

    ctx.save();
    ctx.translate(60, 61);
    ctx.rotate(-0.18);

    // Ząbkowane końcówki folii po lewej i prawej
    drawFoilCrimp(ctx, -46, -21, 42, true, 9, -6.5, shadeHex(c1, 0.3), shadeHex(c3, -0.35));
    drawFoilCrimp(ctx, 46, -21, 42, true, 9, 6.5, shadeHex(c1, 0.3), shadeHex(c3, -0.35));

    // Cylindryczny gradient 3D korpusu batona
    const wrapG = ctx.createLinearGradient(0, -23, 0, 23);
    wrapG.addColorStop(0, shadeHex(c3, -0.2));
    wrapG.addColorStop(0.18, shadeHex(c1, 0.38));
    wrapG.addColorStop(0.36, shadeHex(c1, 0.55));
    wrapG.addColorStop(0.54, c1);
    wrapG.addColorStop(0.84, c3);
    wrapG.addColorStop(1, shadeHex(c3, -0.45));
    ctx.fillStyle = wrapG;
    rRect(ctx, -46, -22, 92, 44, 5); ctx.fill();

    ctx.save();
    rRect(ctx, -46, -22, 92, 44, 5); ctx.clip();

    // Złoty / kremowy pasek ukośny z połyskiem
    const banG = ctx.createLinearGradient(-34, -14, 34, 14);
    banG.addColorStop(0, shadeHex(c2, -0.15));
    banG.addColorStop(0.5, shadeHex(c2, 0.35));
    banG.addColorStop(1, shadeHex(c2, -0.18));
    ctx.fillStyle = banG;
    ctx.beginPath();
    ctx.moveTo(-36, -11); ctx.lineTo(18, -14); ctx.lineTo(14, 12); ctx.lineTo(-40, 14);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1; ctx.stroke();

    // Ilustracja z prawej strony: kostki czekolady lub prażone orzechy z karmelem
    if (isNut) {
      // Złota fala karmelu
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.ellipse(29, 3, 15, 10, -0.2, 0, Math.PI * 2); ctx.fill();
      // Dwa orzechy laskowe
      [[24, -3, 7.5], [34, 5, 6.8]].forEach(([nx, ny, nr]) => {
        const ng = ctx.createRadialGradient(nx - 2, ny - 2, 1, nx, ny, nr);
        ng.addColorStop(0, '#fcd34d'); ng.addColorStop(0.45, '#b45309'); ng.addColorStop(1, '#451a03');
        ctx.fillStyle = ng;
        ctx.beginPath(); ctx.ellipse(nx, ny, nr, nr * 0.84, 0.3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath(); ctx.ellipse(nx - 3, ny + 2, nr * 0.38, nr * 0.28, -0.5, 0, Math.PI * 2); ctx.fill();
      });
    } else {
      // Kostki błyszczącej czekolady
      ctx.save(); ctx.translate(30, 0); ctx.rotate(0.18);
      ctx.fillStyle = '#3b1507'; rRect(ctx, -12, -13, 24, 26, 2); ctx.fill();
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          const sx = -10 + c * 11, sy = -11 + r * 12;
          const cg = ctx.createLinearGradient(sx, sy, sx + 9, sy + 10);
          cg.addColorStop(0, '#9a4d2c'); cg.addColorStop(0.5, '#5c240d'); cg.addColorStop(1, '#2b0d03');
          ctx.fillStyle = cg; rRect(ctx, sx, sy, 9, 10, 1.5); ctx.fill();
        }
      }
      ctx.restore();
    }

    // Nazwa batona z lekkim cieniem
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.font = '900 12.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(isNut ? 'ORZECH+' : 'CHOCO MAX', -11, 4);
    ctx.fillStyle = c3;
    ctx.fillText(isNut ? 'ORZECH+' : 'CHOCO MAX', -12, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = '800 6px monospace';
    ctx.fillText('50g', -36, -14);

    // Fałdy świetlne folii
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(-46, -15, 92, 4.5);
    drawGlossSweep(ctx, -46, -22, 92, 44, 0.25);
    ctx.restore();

    ctx.strokeStyle = 'rgba(15,8,4,0.62)'; ctx.lineWidth = 1.3;
    rRect(ctx, -46, -22, 92, 44, 5); ctx.stroke();
    ctx.restore();
  };

  // --- 3. WAFELEK WANILIOWY (CHRUPIĄCA KRATKA + ZGRZEWANA FOLIA) ---
  SHAPE_DRAWERS.wafer = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 88, 48, 9, 0.34);

    ctx.save();
    ctx.translate(60, 62);
    ctx.rotate(-0.06);

    drawFoilCrimp(ctx, -47, -21, 42, true, 9, -6, '#fde68a', '#92400e');
    drawFoilCrimp(ctx, 47, -21, 42, true, 9, 6, '#fde68a', '#92400e');

    const bg = ctx.createLinearGradient(0, -22, 0, 22);
    bg.addColorStop(0, '#92400e');
    bg.addColorStop(0.18, '#fbbf24');
    bg.addColorStop(0.45, c1);
    bg.addColorStop(0.82, c2);
    bg.addColorStop(1, c3);
    ctx.fillStyle = bg;
    rRect(ctx, -47, -22, 94, 44, 4); ctx.fill();

    ctx.save();
    rRect(ctx, -47, -22, 94, 44, 4); ctx.clip();

    // Widoczny wafelek z kratką w prawej części grafiki opakowania
    ctx.fillStyle = '#d9913b';
    rRect(ctx, 14, -14, 28, 28, 2); ctx.fill();
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 1.1;
    for (let k = -24; k < 34; k += 5.5) {
      ctx.beginPath(); ctx.moveTo(14 + k, -14); ctx.lineTo(14 + k + 18, 14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(14 + k + 18, -14); ctx.lineTo(14 + k, 14); ctx.stroke();
    }
    // Warstwy kremu waniliowego na boku wafelka
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(14, 9, 28, 3);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(14, 12, 28, 2);

    // Wstęga z nazwą
    ctx.fillStyle = '#78350f';
    rRect(ctx, -42, -13, 52, 26, 4); ctx.fill();
    ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#fffbeb';
    ctx.font = '900 11.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('WAFEL', -16, 1);
    ctx.fillStyle = '#fde047'; ctx.font = '800 6.2px Inter, sans-serif';
    ctx.fillText('WANILIOWY', -16, 9.5);

    // Połysk folii
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fillRect(-47, -17, 94, 4);
    drawGlossSweep(ctx, -47, -22, 94, 44, 0.22);
    ctx.restore();

    ctx.strokeStyle = 'rgba(69,26,3,0.65)'; ctx.lineWidth = 1.2;
    rRect(ctx, -47, -22, 94, 44, 4); ctx.stroke();
    ctx.restore();
  };

  // --- 4. LIZAK COLA (SZKLANA KULA Z ZAWIJASEM + CELOFAN + ZŁOTY DRUCIK) ---
  SHAPE_DRAWERS.lollipop = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 111, 20, 4.5, 0.30);

    // Patyczek papierowy 3D
    const stickG = ctx.createLinearGradient(56.5, 0, 63.5, 0);
    stickG.addColorStop(0, '#cbd5e1'); stickG.addColorStop(0.4, '#ffffff'); stickG.addColorStop(1, '#94a3b8');
    ctx.fillStyle = stickG;
    rRect(ctx, 57, 68, 6, 44, 2.5); ctx.fill();
    ctx.strokeStyle = 'rgba(51,65,85,0.35)'; ctx.lineWidth = 0.8; ctx.stroke();

    // Półprzezroczysty ogonek celofanu pod kulką
    const celG = ctx.createLinearGradient(46, 68, 74, 86);
    celG.addColorStop(0, 'rgba(255,255,255,0.52)');
    celG.addColorStop(0.5, 'rgba(226,232,240,0.22)');
    celG.addColorStop(1, 'rgba(255,255,255,0.48)');
    ctx.fillStyle = celG;
    ctx.beginPath();
    ctx.moveTo(55, 69); ctx.lineTo(44, 84); ctx.lineTo(52, 81); ctx.lineTo(60, 86);
    ctx.lineTo(68, 81); ctx.lineTo(76, 84); ctx.lineTo(65, 69);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 0.9; ctx.stroke();

    // Głęboka karmelowo-wiśniowa kula lizaka
    const ballG = ctx.createRadialGradient(48, 32, 3, 60, 44, 30);
    ballG.addColorStop(0, '#fca5a5');
    ballG.addColorStop(0.26, c1);
    ballG.addColorStop(0.75, c3);
    ballG.addColorStop(1, '#2b0606');
    ctx.fillStyle = ballG;
    ctx.beginPath(); ctx.arc(60, 44, 27, 0, Math.PI * 2); ctx.fill();

    // Środkowy pierścień formowania + spirala smakowa
    ctx.save();
    ctx.beginPath(); ctx.arc(60, 44, 26.5, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = hexToRgba(c2, 0.72); ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(60, 44, 15, 0.3, Math.PI * 1.4);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.24)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(30, 48); ctx.quadraticCurveTo(60, 56, 90, 45); ctx.stroke();
    ctx.restore();

    // Szklany blik górny i ciepły blik odbity od dołu
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.beginPath(); ctx.ellipse(49, 31, 8.5, 4.2, -0.58, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(254,240,138,0.34)';
    ctx.beginPath(); ctx.ellipse(69, 57, 7, 2.8, -0.45, 0, Math.PI * 2); ctx.fill();

    // Zewnętrzna otoczka celofanowa z lekkim połyskiem
    ctx.strokeStyle = 'rgba(255,255,255,0.52)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(60, 44, 28.2, 0, Math.PI * 2); ctx.stroke();

    // Złoty drucik zaciskowy
    ctx.fillStyle = '#eab308';
    rRect(ctx, 54, 69, 12, 3.6, 1.5); ctx.fill();
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 0.8; ctx.stroke();
  };

  // --- 5. BILET KOMUNIKACJI ZTM (HOLOGRAM, PERFORACJA, KASOWNIK, KOD KRESKOWY) ---
  SHAPE_DRAWERS.ticket = function (ctx, p) {
    const is90 = p.id === 'ticket_90';
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;

    drawContactShadow(ctx, 60, 96, 48, 8, 0.30);

    ctx.save();
    ctx.translate(60, 60);
    ctx.rotate(-0.04);

    // Kształt biletu z półkolistymi wycięciami perforacji po bokach
    ctx.beginPath();
    ctx.moveTo(-48, -30); ctx.lineTo(48, -30);
    ctx.lineTo(48, -6); ctx.arc(48, 0, 5.5, -Math.PI * 0.5, Math.PI * 0.5, true);
    ctx.lineTo(48, 30); ctx.lineTo(-48, 30);
    ctx.lineTo(-48, 6); ctx.arc(-48, 0, 5.5, Math.PI * 0.5, -Math.PI * 0.5, true);
    ctx.closePath();

    const paperG = ctx.createLinearGradient(-48, -30, 48, 30);
    paperG.addColorStop(0, '#ffffff');
    paperG.addColorStop(0.5, c2);
    paperG.addColorStop(1, shadeHex(c2, -0.08));
    ctx.fillStyle = paperG;
    ctx.fill();

    ctx.save();
    ctx.clip();

    // Delikatna siatka giloszowa w tle
    ctx.strokeStyle = hexToRgba(c1, 0.14); ctx.lineWidth = 0.8;
    for (let gx = -48; gx <= 48; gx += 7) {
      ctx.beginPath(); ctx.moveTo(gx, -30); ctx.lineTo(gx + 16, 30); ctx.stroke();
    }

    // Górny pas strefowy
    const headG = ctx.createLinearGradient(-48, -30, 48, -14);
    headG.addColorStop(0, c3); headG.addColorStop(0.5, c1); headG.addColorStop(1, c3);
    ctx.fillStyle = headG;
    ctx.fillRect(-48, -30, 96, 15);

    // Srebrno-tęczowy pasek holograficzny po prawej
    const holoG = ctx.createLinearGradient(29, -30, 39, 30);
    holoG.addColorStop(0, '#cbd5e1'); holoG.addColorStop(0.25, '#93c5fd');
    holoG.addColorStop(0.5, '#fde047'); holoG.addColorStop(0.75, '#f472b6'); holoG.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = holoG;
    ctx.fillRect(30, -30, 8, 60);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let hy = -26; hy < 28; hy += 8) ctx.fillRect(30, hy, 8, 2);

    // Nagłówek i czas ważności
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 8.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('ZTM MECEPY · NORMALNY', -43, -19.5);

    ctx.fillStyle = c3;
    ctx.font = '900 22px "Space Grotesk", monospace'; ctx.textAlign = 'left';
    ctx.fillText(is90 ? '90' : '20', -42, 8);
    ctx.font = '800 9px "Space Grotesk", sans-serif';
    ctx.fillText('MINUT', -12, 0);
    ctx.fillStyle = '#475569'; ctx.font = '700 6.5px monospace';
    ctx.fillText(is90 ? 'CAŁA SIEĆ' : 'STREFA A', -12, 8.5);

    // Strzałki kasownika i kod kreskowy u dołu
    ctx.fillStyle = '#dc2626'; ctx.font = '800 6px Inter, sans-serif';
    ctx.fillText('▲ KASOWAĆ TU ▲', -42, 17);
    drawMiniBarcode(ctx, -42, 19.5, 66, 8);

    ctx.restore();

    ctx.strokeStyle = hexToRgba(c3, 0.72); ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.restore();
  };

  // --- 6. ZAPALNICZKA GAZOWA (PRZEZROCZYSTY ZBIORNIK Z GAZEM + STALOWY OSŁONNIK) ---
  SHAPE_DRAWERS.lighter = function (ctx, p) {
    const c1 = p.col1, c3 = p.col3;
    drawContactShadow(ctx, 60, 110, 26, 5.5, 0.36);

    // Zbiornik z półprzezroczystego tworzywa
    const tankG = ctx.createLinearGradient(39, 38, 81, 38);
    tankG.addColorStop(0, shadeHex(c3, -0.25));
    tankG.addColorStop(0.24, shadeHex(c1, 0.25));
    tankG.addColorStop(0.55, c1);
    tankG.addColorStop(0.86, c3);
    tankG.addColorStop(1, shadeHex(c3, -0.4));
    ctx.fillStyle = tankG;
    rRect(ctx, 39, 37, 42, 73, 7); ctx.fill();

    ctx.save();
    rRect(ctx, 39, 37, 42, 73, 7); ctx.clip();

    // Wewnętrzna przegroda i płynny gaz (poziom ~72% z meniskiem!)
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(58.5, 37, 3, 73);
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fillRect(46.5, 42, 2.2, 66); // biała rurka ssąca

    ctx.fillStyle = hexToRgba(c3, 0.36);
    ctx.fillRect(39, 57, 42, 53);
    // Menisk powierzchni cieczy
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.ellipse(60, 57, 20, 2.5, 0, 0, Math.PI * 2); ctx.fill();

    // Pionowy mocny blik na plastiku
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.fillRect(43, 39, 6, 68);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(72, 39, 3, 68);
    ctx.restore();

    ctx.strokeStyle = 'rgba(15,23,42,0.65)'; ctx.lineWidth = 1.25;
    rRect(ctx, 39, 37, 42, 73, 7); ctx.stroke();

    // Czarny kołnierz plastikowy i przycisk gazu
    ctx.fillStyle = '#1e293b';
    rRect(ctx, 39, 31, 42, 9, 2); ctx.fill();

    // Ergonomiczny spust kciuka po prawej
    const trigG = ctx.createLinearGradient(62, 21, 79, 32);
    trigG.addColorStop(0, '#f87171'); trigG.addColorStop(1, '#991b1b');
    ctx.fillStyle = trigG;
    rRect(ctx, 63, 22, 16, 10, 3); ctx.fill();
    ctx.strokeStyle = '#450a0a'; ctx.lineWidth = 0.9; ctx.stroke();

    // Metalowa osłona płomienia ze szczotkowanej stali (lewa strona)
    const metG = drawMetallicSheenVertical(ctx, 40, 12, 24, 21, '#cbd5e1', '#64748b', 0.55);
    ctx.fillStyle = metG;
    rRect(ctx, 40, 12, 24, 21, 4); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.1; ctx.stroke();

    // Otwór dyszy i ząbkowane kółko iskrownika
    ctx.fillStyle = '#0f172a';
    rRect(ctx, 46, 16, 9, 10, 3); ctx.fill();
    const whG = ctx.createRadialGradient(64, 19, 1, 65, 20, 7);
    whG.addColorStop(0, '#f8fafc'); whG.addColorStop(1, '#475569');
    ctx.fillStyle = whG;
    ctx.beginPath(); ctx.arc(65, 20, 6.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1; ctx.stroke();
  };

  // --- 7. PAPIEROSY 2.5D (CZERWONE / NIEBIESKIE / ZIELONE KLIK) ---
  SHAPE_DRAWERS.cig = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    const isGreen = p.id === 'cig_green';
    const x = 26, y = 14, w = 64, h = 94, dx = 7;

    drawContactShadow(ctx, 62, 109, 38, 6.5, 0.38);

    // Prawy bok paczki 2.5D
    ctx.fillStyle = shadeHex(c3, -0.25);
    ctx.beginPath();
    ctx.moveTo(x + w, y + 3); ctx.lineTo(x + w + dx, y + 6);
    ctx.lineTo(x + w + dx, y + h - 2); ctx.lineTo(x + w, y + h);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = shadeHex(c2, -0.18);
    ctx.beginPath();
    ctx.moveTo(x + w, y + 40); ctx.lineTo(x + w + dx, y + 42);
    ctx.lineTo(x + w + dx, y + h - 2); ctx.lineTo(x + w, y + h);
    ctx.closePath(); ctx.fill();

    // Przednia ściana paczki
    const frontG = ctx.createLinearGradient(x, y, x + w, y + h);
    frontG.addColorStop(0, '#ffffff');
    frontG.addColorStop(0.65, c2);
    frontG.addColorStop(1, shadeHex(c2, -0.12));
    ctx.fillStyle = frontG;
    rRect(ctx, x, y, w, h, 4.5); ctx.fill();

    ctx.save();
    rRect(ctx, x, y, w, h, 4.5); ctx.clip();

    // Górny kolorowy szewron (styl klasycznych marek)
    const topG = ctx.createLinearGradient(x, y, x + w, y + 44);
    topG.addColorStop(0, shadeHex(c1, 0.25));
    topG.addColorStop(0.55, c1);
    topG.addColorStop(1, c3);
    ctx.fillStyle = topG;
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + 36);
    ctx.lineTo(x + w * 0.5, y + 48); ctx.lineTo(x, y + 36);
    ctx.closePath(); ctx.fill();

    // Złote obramowanie klapki flip-top
    ctx.strokeStyle = '#eab308'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y + 36); ctx.lineTo(x + w * 0.5, y + 48); ctx.lineTo(x + w, y + 36);
    ctx.stroke();

    // Subtelna szczelina otwierania klapki
    ctx.strokeStyle = 'rgba(0,0,0,0.34)'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(x, y + 29); ctx.lineTo(x + w, y + 29); ctx.stroke();

    // Złoty herb / kapsułka KLIK
    if (isGreen) {
      const capG = ctx.createRadialGradient(x + w * 0.5 - 2, y + 18, 1, x + w * 0.5, y + 20, 9);
      capG.addColorStop(0, '#bbf7d0'); capG.addColorStop(0.55, '#22c55e'); capG.addColorStop(1, '#14532d');
      ctx.fillStyle = capG;
      ctx.beginPath(); ctx.arc(x + w * 0.5, y + 20, 8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.font = '900 5.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('KLIK', x + w * 0.5, y + 22);
    } else {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(x + w * 0.5, y + 11); ctx.lineTo(x + w * 0.5 + 8, y + 21);
      ctx.lineTo(x + w * 0.5, y + 25); ctx.lineTo(x + w * 0.5 - 8, y + 21);
      ctx.closePath(); ctx.fill();
    }

    // Nazwa serii
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 9.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(p.id === 'cig_red' ? 'CLASSIC RED' : (p.id === 'cig_blue' ? 'SILVER BLUE' : 'MINT CLICK'), x + w * 0.5, y + 61);

    // Realistyczna ramka ostrzegawcza 18+ u dołu
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 5, y + 69, w - 10, 20);
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.8;
    ctx.strokeRect(x + 5, y + 69, w - 10, 20);
    ctx.fillStyle = '#0f172a'; ctx.font = '800 6.8px Inter, sans-serif';
    ctx.fillText('PALENIE SZKODZI', x + w * 0.5, y + 77.5);
    ctx.fillStyle = '#dc2626'; ctx.font = '900 6.8px "Space Grotesk", sans-serif';
    ctx.fillText('TYLKO 18+', x + w * 0.5, y + 85.5);

    // Refleks na folii celofanowej
    drawGlossSweep(ctx, x, y, w, h, 0.30);
    ctx.restore();

    ctx.strokeStyle = 'rgba(15,23,42,0.58)'; ctx.lineWidth = 1.25;
    rRect(ctx, x, y, w, h, 4.5); ctx.stroke();
  };

  // --- 8. PAPIEROSY SLIM 100s (SMUKŁE, PERŁOWO-RÓŻOWE ZE ZŁOTYM RANTEM) ---
  SHAPE_DRAWERS.cig_slim = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    const x = 35, y = 10, w = 46, h = 100, dx = 5;

    drawContactShadow(ctx, 60, 111, 29, 5.5, 0.34);

    // Boczny rant 2.5D
    ctx.fillStyle = shadeHex(c3, -0.2);
    ctx.beginPath();
    ctx.moveTo(x + w, y + 3); ctx.lineTo(x + w + dx, y + 5.5);
    ctx.lineTo(x + w + dx, y + h - 2); ctx.lineTo(x + w, y + h);
    ctx.closePath(); ctx.fill();

    // Perłowy gradient
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, c2); g.addColorStop(1, shadeHex(c1, 0.65));
    ctx.fillStyle = g;
    rRect(ctx, x, y, w, h, 4); ctx.fill();

    ctx.save();
    rRect(ctx, x, y, w, h, 4); ctx.clip();

    // Ukośna wstęga różowo-złota
    const bandG = ctx.createLinearGradient(x, y, x + w, y + 54);
    bandG.addColorStop(0, c1); bandG.addColorStop(1, c3);
    ctx.fillStyle = bandG;
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + 34); ctx.lineTo(x, y + 50);
    ctx.closePath(); ctx.fill();

    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x, y + 50); ctx.lineTo(x + w, y + 34); ctx.stroke();

    ctx.fillStyle = '#ffffff'; ctx.font = '900 10px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('SLIMS', x + w * 0.5, y + 22);
    ctx.fillStyle = c3; ctx.font = '800 7px monospace';
    ctx.fillText('100s', x + w * 0.5, y + 59);

    ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 4, y + 73, w - 8, 21);
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 4, y + 73, w - 8, 21);
    ctx.fillStyle = '#0f172a'; ctx.font = '800 6px Inter, sans-serif';
    ctx.fillText('TYTOŃ', x + w * 0.5, y + 81.5);
    ctx.fillStyle = '#dc2626'; ctx.font = '900 6.5px "Space Grotesk", sans-serif';
    ctx.fillText('18+', x + w * 0.5, y + 90);

    drawGlossSweep(ctx, x, y, w, h, 0.34);
    ctx.restore();

    ctx.strokeStyle = hexToRgba(c3, 0.65); ctx.lineWidth = 1.2;
    rRect(ctx, x, y, w, h, 4); ctx.stroke();
  };
  // === KONIEC SEGMENTU 1/5 — WKLEJ SEGMENT 2/5 BEZPOŚREDNIO PONIŻEJ ===
   // --- 9. E-PET JEDNORAZOWY (ANODOWANE ALUMINIUM, USTNIK, DIODA LED, SMAKI) ---
  SHAPE_DRAWERS.vape = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    const isMango = p.id === 'vape_mango';
    const isMelon = p.id === 'vape_melon';
    const flavorTxt = isMango ? 'MANGO' : (isMelon ? 'ARBUZ' : 'ICE MINT');

    drawContactShadow(ctx, 60, 111, 24, 5, 0.36);

    // Ergonomiczny czarny ustnik silikonowy
    const tipG = ctx.createLinearGradient(46, 8, 74, 8);
    tipG.addColorStop(0, '#090d16'); tipG.addColorStop(0.35, '#334155'); tipG.addColorStop(1, '#090d16');
    ctx.fillStyle = tipG;
    ctx.beginPath();
    ctx.moveTo(49, 10); ctx.quadraticCurveTo(60, 7, 71, 10);
    ctx.lineTo(74, 28); ctx.lineTo(46, 28); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#020617';
    ctx.beginPath(); ctx.ellipse(60, 10.5, 6, 1.8, 0, 0, Math.PI * 2); ctx.fill();

    // Metaliczny pierścień łączący
    ctx.fillStyle = drawMetallicSheenVertical(ctx, 43, 25, 34, 5, '#cbd5e1', '#475569', 0.5);
    rRect(ctx, 43, 25, 34, 5, 1.5); ctx.fill();

    // Korpus z anodowanego aluminium o gradientowym przejściu barw
    const bodyG = ctx.createLinearGradient(39, 29, 81, 109);
    bodyG.addColorStop(0, shadeHex(c2, 0.15));
    bodyG.addColorStop(0.28, c1);
    bodyG.addColorStop(0.76, c3);
    bodyG.addColorStop(1, shadeHex(c3, -0.35));
    ctx.fillStyle = bodyG;
    rRect(ctx, 39, 29, 42, 80, 13); ctx.fill();

    ctx.save();
    rRect(ctx, 39, 29, 42, 80, 13); ctx.clip();

    // Cylindryczny blik świetlny na anodowanym metalu
    const sheenG = ctx.createLinearGradient(39, 29, 81, 29);
    sheenG.addColorStop(0, 'rgba(0,0,0,0.34)');
    sheenG.addColorStop(0.22, 'rgba(255,255,255,0.38)');
    sheenG.addColorStop(0.38, 'rgba(255,255,255,0.06)');
    sheenG.addColorStop(0.84, 'rgba(0,0,0,0.12)');
    sheenG.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = sheenG;
    ctx.fillRect(39, 29, 42, 80);

    // Czarna satynowa opaska brandingowa z oznaczeniem 800 PUFFS
    ctx.fillStyle = 'rgba(9, 13, 22, 0.86)';
    rRect(ctx, 44, 46, 32, 42, 5); ctx.fill();
    ctx.strokeStyle = hexToRgba(c2, 0.55); ctx.lineWidth = 0.9; ctx.stroke();

    ctx.fillStyle = c2;
    ctx.font = '900 7.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('AIR BAR', 60, 57);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 6.8px "Space Grotesk", sans-serif';
    ctx.fillText(flavorTxt, 60, 68);
    ctx.fillStyle = '#94a3b8'; ctx.font = '700 5.5px monospace';
    ctx.fillText('20mg · 2ml', 60, 77);
    ctx.fillStyle = '#f87171'; ctx.font = '900 6px "Space Grotesk", sans-serif';
    ctx.fillText('18+', 60, 84.5);

    // Świecąca dioda aktywacji u dołu
    const ledG = ctx.createRadialGradient(60, 99, 0.5, 60, 99, 7);
    ledG.addColorStop(0, '#ffffff'); ledG.addColorStop(0.4, '#38bdf8'); ledG.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = ledG;
    ctx.beginPath(); ctx.arc(60, 99, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath(); ctx.arc(60, 99, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(9, 13, 22, 0.62)'; ctx.lineWidth = 1.25;
    rRect(ctx, 39, 29, 42, 80, 13); ctx.stroke();
  };

  // --- 10. LIQUID 10ML (BUTELECZKA Z ZAKRAPLACZEM, ŻEBROWANĄ NAKRĘTKĄ I CIECZĄ) ---
  SHAPE_DRAWERS.liquid = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    const lbl = p.id === 'liq_berry' ? 'JAGODA' : (p.id === 'liq_tobacco' ? 'TYTOŃ' : 'COLA');

    drawContactShadow(ctx, 60, 110, 26, 5.5, 0.36);

    // Stożkowy zakraplacz + żebrowana nakrętka z blokadą dziecięcą
    ctx.fillStyle = '#475569';
    ctx.beginPath(); ctx.moveTo(56, 10); ctx.lineTo(64, 10); ctx.lineTo(67, 24); ctx.lineTo(53, 24); ctx.closePath(); ctx.fill();
    const capG = drawMetallicSheenVertical(ctx, 45, 22, 30, 16, '#334155', '#0f172a', 0.35);
    ctx.fillStyle = capG;
    rRect(ctx, 45, 22, 30, 16, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 0.8;
    for (let rx = 48; rx <= 72; rx += 3) {
      ctx.beginPath(); ctx.moveTo(rx, 24); ctx.lineTo(rx, 36); ctx.stroke();
    }
    // Pierścień gwarancyjny pod nakrętką
    ctx.fillStyle = c1; rRect(ctx, 46, 37.5, 28, 3.2, 1); ctx.fill();

    // Półprzezroczysty korpus PET z widocznym poziomem olejku
    const petG = ctx.createLinearGradient(35, 42, 85, 42);
    petG.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
    petG.addColorStop(0.22, 'rgba(241, 245, 249, 0.62)');
    petG.addColorStop(0.55, 'rgba(203, 213, 225, 0.38)');
    petG.addColorStop(1, 'rgba(15, 23, 42, 0.48)');
    ctx.fillStyle = petG;
    ctx.beginPath();
    ctx.moveTo(46, 40.5); ctx.lineTo(74, 40.5);
    ctx.quadraticCurveTo(84, 44, 84, 54); ctx.lineTo(84, 102);
    ctx.quadraticCurveTo(84, 109, 76, 109); ctx.lineTo(44, 109);
    ctx.quadraticCurveTo(36, 109, 36, 102); ctx.lineTo(36, 54);
    ctx.quadraticCurveTo(36, 44, 46, 40.5); ctx.closePath();
    ctx.fill();

    ctx.save(); ctx.clip();
    // Bursztynowo-barwiona ciecz w środku + menisk
    const liqG = ctx.createLinearGradient(36, 50, 84, 108);
    liqG.addColorStop(0, shadeHex(c1, 0.25)); liqG.addColorStop(0.7, c1); liqG.addColorStop(1, c3);
    ctx.fillStyle = liqG; ctx.globalAlpha = 0.85;
    ctx.fillRect(36, 52, 48, 58);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.ellipse(60, 52, 22, 2.5, 0, 0, Math.PI * 2); ctx.fill();

    // Etykieta owijająca buteleczkę
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(36, 58, 48, 41);
    ctx.fillStyle = c1; ctx.fillRect(36, 58, 48, 10);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 6.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('E-LIQUID 18+', 60, 65.5);
    ctx.fillStyle = c2; ctx.font = '900 9.5px "Space Grotesk", sans-serif';
    ctx.fillText(lbl, 60, 80);
    ctx.fillStyle = '#94a3b8'; ctx.font = '700 6.2px monospace';
    ctx.fillText('10ml · 12mg', 60, 91.5);

    // Szklany refleks pionowy
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fillRect(41, 44, 5.5, 62);
    ctx.restore();

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.62)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(46, 40.5); ctx.lineTo(74, 40.5);
    ctx.quadraticCurveTo(84, 44, 84, 54); ctx.lineTo(84, 102);
    ctx.quadraticCurveTo(84, 109, 76, 109); ctx.lineTo(44, 109);
    ctx.quadraticCurveTo(36, 109, 36, 102); ctx.lineTo(36, 54);
    ctx.quadraticCurveTo(36, 44, 46, 40.5); ctx.closePath();
    ctx.stroke();
  };

  // --- 11. MAŁPKA 100ML (SZKŁO Z GRUBYM DNEM, MENISK, BANDEROLA AKCYZOWA, 4 SMAKI) ---
  SHAPE_DRAWERS.malpka = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    const isPure = p.id === 'malpka_pure';
    const isLemon = p.id === 'malpka_lemon';
    const isCherry = p.id === 'malpka_cherry';
    const title = isPure ? 'CZYSTA' : (isLemon ? 'CYTRYNA' : (isCherry ? 'WIŚNIA' : 'ORZECH'));
    const pctTxt = isPure ? '40% VOL' : '30% VOL';

    drawContactShadow(ctx, 60, 111, 31, 6, 0.40);

    // Kształt płaskiej szklanej butelki 100ml („piersiówki”)
    const traceBottle = () => {
      ctx.beginPath();
      ctx.moveTo(51, 21); ctx.lineTo(69, 21);
      ctx.lineTo(70, 35);
      ctx.bezierCurveTo(86, 40, 88, 49, 88, 59);
      ctx.lineTo(86.5, 102);
      ctx.quadraticCurveTo(86, 110, 76, 110);
      ctx.lineTo(44, 110);
      ctx.quadraticCurveTo(34, 110, 33.5, 102);
      ctx.lineTo(32, 59);
      ctx.bezierCurveTo(32, 49, 34, 40, 50, 35);
      ctx.closePath();
    };

    // Szkło bazowe + płyn w środku
    traceBottle();
    const glassG = ctx.createLinearGradient(32, 30, 88, 30);
    glassG.addColorStop(0, 'rgba(148, 163, 184, 0.58)');
    glassG.addColorStop(0.20, 'rgba(255, 255, 255, 0.72)');
    glassG.addColorStop(0.55, 'rgba(226, 232, 240, 0.36)');
    glassG.addColorStop(0.88, 'rgba(255, 255, 255, 0.48)');
    glassG.addColorStop(1, 'rgba(71, 85, 105, 0.62)');
    ctx.fillStyle = glassG;
    ctx.fill();

    ctx.save();
    traceBottle();
    ctx.clip();

    // Zawartość alkoholowa (czysta kryształowa lub kolorowa nalewka)
    const liqG = ctx.createLinearGradient(32, 40, 88, 104);
    if (isPure) {
      liqG.addColorStop(0, 'rgba(224, 242, 254, 0.55)');
      liqG.addColorStop(0.5, 'rgba(186, 230, 253, 0.32)');
      liqG.addColorStop(1, 'rgba(148, 163, 184, 0.46)');
    } else {
      liqG.addColorStop(0, shadeHex(c1, 0.25));
      liqG.addColorStop(0.55, c1);
      liqG.addColorStop(1, c3);
    }
    ctx.fillStyle = liqG;
    ctx.fillRect(30, 39, 60, 66);

    // Menisk na szyjce
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.beginPath(); ctx.ellipse(60, 39.5, 12, 2.2, 0, 0, Math.PI * 2); ctx.fill();

    // Grube, refrakcyjne dno szklane
    const baseG = ctx.createLinearGradient(34, 101, 86, 110);
    baseG.addColorStop(0, 'rgba(255,255,255,0.65)');
    baseG.addColorStop(0.5, 'rgba(148,163,184,0.55)');
    baseG.addColorStop(1, 'rgba(30,41,59,0.72)');
    ctx.fillStyle = baseG;
    ctx.fillRect(32, 102, 56, 9);

    // Etykieta kremowo-złota z tłoczoną ramką
    const lblG = ctx.createLinearGradient(39, 52, 81, 96);
    lblG.addColorStop(0, '#fffdf5'); lblG.addColorStop(1, '#f1e7cf');
    ctx.fillStyle = lblG;
    rRect(ctx, 39, 52, 42, 44, 3.5); ctx.fill();
    ctx.strokeStyle = '#b45309'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = hexToRgba(c2, 0.85); ctx.lineWidth = 0.7;
    rRect(ctx, 41.2, 54.2, 37.6, 39.6, 2); ctx.stroke();

    // Koronka / emblemat smakowy u góry etykiety
    ctx.fillStyle = isPure ? '#0284c7' : c3;
    ctx.fillRect(42, 55, 36, 9);
    ctx.fillStyle = '#fef9c3'; ctx.font = '800 5.8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('MECEPY DIST.', 60, 61.5);

    ctx.fillStyle = '#0f172a'; ctx.font = '900 8.8px "Space Grotesk", sans-serif';
    ctx.fillText(title, 60, 74.5);
    ctx.fillStyle = '#b91c1c'; ctx.font = '800 6.8px monospace';
    ctx.fillText(pctTxt, 60, 84);
    ctx.fillStyle = '#64748b'; ctx.font = '700 6px monospace';
    ctx.fillText('100 ml · 18+', 60, 92);

    // Pionowe szklane bliki brzegowe
    ctx.fillStyle = 'rgba(255,255,255,0.48)';
    ctx.fillRect(35.5, 48, 3.8, 54);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(80, 48, 2.6, 54);
    ctx.restore();

    traceBottle();
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.68)'; ctx.lineWidth = 1.3; ctx.stroke();

    // Aluminiowa zakrętka z gwintem
    ctx.fillStyle = drawMetallicSheenVertical(ctx, 50, 9, 20, 13, isPure ? '#0284c7' : '#dc2626', isPure ? '#0c4a6e' : '#7f1d1d', 0.45);
    rRect(ctx, 50, 9, 20, 13, 2.5); ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.55)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(50, 18.5, 20, 1.4);

    // Polska czerwono-kremowa banderola akcyzowa przewieszona przez szyjkę!
    ctx.fillStyle = '#fef2f2';
    ctx.fillRect(57, 9, 6, 22);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(57, 9, 2.2, 22);
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(61.2, 13, 1.8, 12);
    ctx.strokeStyle = 'rgba(127,29,29,0.55)'; ctx.lineWidth = 0.6;
    ctx.strokeRect(57, 9, 6, 22);

    // Chłodne kropelki rosy na szkle (bo z lodówki)
    drawDroplets(ctx, [[39, 46, 1.8], [79, 45, 2.1], [83, 76, 1.7], [36, 86, 1.9]]);
  };

  // --- 12. PUSZKA ALUMINIOWA 330ML (COLA / ENERGETYK KLASYK / ZERO + KROPLE ROSY) ---
  SHAPE_DRAWERS.can = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    const isCola = p.id === 'drink_cola';
    const isZero = p.id === 'energy_zero';

    drawContactShadow(ctx, 60, 109, 31, 6, 0.40);

    // Zwężany stożek aluminiowy u dołu i góry
    ctx.fillStyle = drawMetallicSheenVertical(ctx, 35, 101, 50, 8, '#cbd5e1', '#475569', 0.45);
    ctx.beginPath(); ctx.moveTo(32, 101); ctx.lineTo(88, 101); ctx.lineTo(83, 109); ctx.lineTo(37, 109); ctx.closePath(); ctx.fill();

    // Główny cylinder puszki
    const cylG = drawMetallicSheenVertical(ctx, 32, 22, 56, 80, c1, c3, isZero ? 0.15 : 0.40);
    ctx.fillStyle = cylG;
    rRect(ctx, 32, 22, 56, 81, 4); ctx.fill();

    ctx.save();
    rRect(ctx, 32, 22, 56, 81, 4); ctx.clip();

    if (isCola) {
      // Dynamiczna biała wstęga fali coli
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(30, 56); ctx.bezierCurveTo(46, 44, 72, 66, 90, 50);
      ctx.lineTo(90, 62); ctx.bezierCurveTo(72, 78, 46, 56, 30, 68);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7f1d1d'; ctx.font = 'italic 900 13.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('COLA', 60, 64);
      ctx.fillStyle = '#fef2f2'; ctx.font = '700 6.5px monospace';
      ctx.fillText('CLASSIC · 330ml', 60, 92);
    } else {
      // Agresywny wzór energetyka (piorun / pazury + pasy ukośne)
      ctx.fillStyle = isZero ? '#e0f2fe' : '#090d16';
      ctx.fillRect(32, 22, 56, 81);
      ctx.fillStyle = hexToRgba(c2, 0.20);
      ctx.beginPath(); ctx.moveTo(32, 34); ctx.lineTo(88, 22); ctx.lineTo(88, 44); ctx.lineTo(32, 56); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(32, 72); ctx.lineTo(88, 60); ctx.lineTo(88, 82); ctx.lineTo(32, 94); ctx.closePath(); ctx.fill();

      // Metaliczny piorun w centrum
      const boltG = ctx.createLinearGradient(50, 34, 72, 78);
      boltG.addColorStop(0, '#ffffff'); boltG.addColorStop(0.45, c2); boltG.addColorStop(1, c3);
      ctx.fillStyle = boltG;
      ctx.beginPath();
      ctx.moveTo(64, 32); ctx.lineTo(48, 57); ctx.lineTo(58, 57); ctx.lineTo(53, 78);
      ctx.lineTo(72, 51); ctx.lineTo(62, 51); ctx.closePath(); ctx.fill();

      ctx.fillStyle = isZero ? '#0369a1' : '#ffffff';
      ctx.font = '900 9.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(isZero ? 'NRG ZERO' : 'TURBO NRG', 60, 89);
      ctx.fillStyle = c2; ctx.font = '800 6px monospace';
      ctx.fillText('18+ · KOFEINA', 60, 97.5);
    }

    // Cylindryczny połysk metaliczny
    const wrapGlow = ctx.createLinearGradient(32, 22, 88, 22);
    wrapGlow.addColorStop(0, 'rgba(0,0,0,0.34)');
    wrapGlow.addColorStop(0.24, 'rgba(255,255,255,0.32)');
    wrapGlow.addColorStop(0.36, 'rgba(255,255,255,0.04)');
    wrapGlow.addColorStop(0.86, 'rgba(0,0,0,0.12)');
    wrapGlow.addColorStop(1, 'rgba(0,0,0,0.40)');
    ctx.fillStyle = wrapGlow;
    ctx.fillRect(32, 22, 56, 81);
    ctx.restore();

    // Górny kołnierz i aluminiowe wieczko z zawleczką
    ctx.fillStyle = drawMetallicSheenVertical(ctx, 35, 14, 50, 9, '#e2e8f0', '#64748b', 0.55);
    ctx.beginPath(); ctx.moveTo(37, 14); ctx.lineTo(83, 14); ctx.lineTo(88, 22); ctx.lineTo(32, 22); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.5)'; ctx.lineWidth = 1.1; ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath(); ctx.ellipse(60, 14.5, 23, 3.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath(); ctx.ellipse(60, 14.5, 18.5, 2.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.beginPath(); ctx.ellipse(65, 14.4, 5, 1.4, 0, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = 'rgba(15,23,42,0.58)'; ctx.lineWidth = 1.2;
    rRect(ctx, 32, 22, 56, 81, 4); ctx.stroke();

    // Kropelki kondensacji z lodówki
    drawDroplets(ctx, [[39, 34, 2.0], [45, 74, 1.8], [76, 40, 2.2], [81, 66, 1.6], [70, 88, 1.9], [41, 52, 1.5]]);
  };

  // --- 13. BUTELKA PET 500ML (ŻEBROWANA WODA MINERALNA / SOK POMARAŃCZOWY) ---
  SHAPE_DRAWERS.bottle = function (ctx, p) {
    const isJuice = p.id === 'drink_juice';
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;

    drawContactShadow(ctx, 60, 111, 29, 5.5, 0.36);

    const tracePet = () => {
      ctx.beginPath();
      ctx.moveTo(51, 18); ctx.lineTo(69, 18); ctx.lineTo(71, 29);
      ctx.bezierCurveTo(85, 36, 86, 46, 86, 54);
      ctx.lineTo(86, 99);
      ctx.quadraticCurveTo(86, 109, 77, 109);
      ctx.lineTo(43, 109);
      ctx.quadraticCurveTo(34, 109, 34, 99);
      ctx.lineTo(34, 54);
      ctx.bezierCurveTo(34, 46, 35, 36, 49, 29);
      ctx.closePath();
    };

    // Przezroczysty korpus PET
    tracePet();
    const petG = ctx.createLinearGradient(34, 24, 86, 24);
    petG.addColorStop(0, 'rgba(148,163,184,0.45)');
    petG.addColorStop(0.24, 'rgba(255,255,255,0.68)');
    petG.addColorStop(0.60, 'rgba(224,242,254,0.34)');
    petG.addColorStop(1, 'rgba(51,65,85,0.48)');
    ctx.fillStyle = petG;
    ctx.fill();

    ctx.save();
    tracePet(); ctx.clip();

    // Płyn w środku (krystaliczna woda lub gęsty sok pomarańczowy)
    const fillG = ctx.createLinearGradient(34, 34, 86, 108);
    if (isJuice) {
      fillG.addColorStop(0, '#fb923c'); fillG.addColorStop(0.5, '#f97316'); fillG.addColorStop(1, '#c2410c');
    } else {
      fillG.addColorStop(0, 'rgba(186,230,253,0.58)'); fillG.addColorStop(0.5, 'rgba(56,189,248,0.36)'); fillG.addColorStop(1, 'rgba(2,132,199,0.52)');
    }
    ctx.fillStyle = fillG;
    ctx.fillRect(32, 34, 56, 76);

    // Menisk powierzchni płynu
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath(); ctx.ellipse(60, 34.5, 16, 2.6, 0, 0, Math.PI * 2); ctx.fill();

    // Poziome żebrowania usztywniające PET
    ctx.strokeStyle = isJuice ? 'rgba(154,52,18,0.28)' : 'rgba(255,255,255,0.46)';
    ctx.lineWidth = 1.4;
    [45, 51, 91, 97].forEach((ry) => {
      ctx.beginPath(); ctx.moveTo(35, ry); ctx.quadraticCurveTo(60, ry + 3, 85, ry); ctx.stroke();
    });

    // Etykieta środkowa
    const lblG = ctx.createLinearGradient(34, 56, 86, 86);
    lblG.addColorStop(0, isJuice ? '#fffbeb' : '#f0f9ff');
    lblG.addColorStop(0.5, '#ffffff');
    lblG.addColorStop(1, isJuice ? '#fed7aa' : '#bae6fd');
    ctx.fillStyle = lblG;
    ctx.fillRect(34, 56, 52, 30);
    ctx.fillStyle = c3; ctx.fillRect(34, 56, 52, 4); ctx.fillRect(34, 83, 52, 3);

    if (isJuice) {
      // Plasterek pomarańczy na etykiecie
      ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(46, 71, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(46, 71, 5.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fb923c'; ctx.beginPath(); ctx.arc(46, 71, 4.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9a3412'; ctx.font = '900 9.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('100%', 56, 70);
      ctx.font = '800 6.8px Inter, sans-serif'; ctx.fillText('SOK', 56, 78.5);
    } else {
      // Górski szczyt + napis AQUA
      ctx.fillStyle = '#0284c7';
      ctx.beginPath(); ctx.moveTo(41, 77); ctx.lineTo(52, 63); ctx.lineTo(60, 72); ctx.lineTo(69, 64); ctx.lineTo(79, 77); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(49, 67); ctx.lineTo(52, 63); ctx.lineTo(55, 67); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#0369a1'; ctx.font = '900 8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('ŹRÓDLANA', 60, 81.5);
    }

    // Długi szklany refleks pionowy
    ctx.fillStyle = 'rgba(255,255,255,0.44)';
    ctx.fillRect(39, 36, 5.5, 68);
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.fillRect(77, 36, 3, 68);
    ctx.restore();

    tracePet();
    ctx.strokeStyle = 'rgba(15,23,42,0.52)'; ctx.lineWidth = 1.25; ctx.stroke();

    // Żebrowana nakrętka PET
    ctx.fillStyle = drawMetallicSheenVertical(ctx, 49, 8, 22, 11, c1, c3, 0.35);
    rRect(ctx, 49, 8, 22, 11, 2.5); ctx.fill();
    ctx.strokeStyle = shadeHex(c3, -0.35); ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = c3; rRect(ctx, 49.5, 18.2, 21, 2.2, 1); ctx.fill();

    drawDroplets(ctx, [[41, 42, 1.9], [79, 49, 2.1], [43, 94, 1.7], [77, 92, 1.8]]);
  };

  // --- 14. KUBEK KAWY NA WYNOS (KARBOWANA OWIJKA TERMICZNA + WIECZKO + PIANKA) ---
  SHAPE_DRAWERS.coffee = function (ctx, p) {
    const isLatte = p.id === 'coffee_latte';
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;

    drawContactShadow(ctx, 60, 111, 28, 5.5, 0.38);

    // Stożkowy kubek papierowy
    const traceCup = () => {
      ctx.beginPath();
      ctx.moveTo(31, 33); ctx.lineTo(89, 33);
      ctx.lineTo(80, 108); ctx.quadraticCurveTo(60, 111, 40, 108);
      ctx.closePath();
    };
    traceCup();
    const cupG = ctx.createLinearGradient(31, 33, 89, 33);
    cupG.addColorStop(0, shadeHex(c2, -0.18));
    cupG.addColorStop(0.28, '#ffffff');
    cupG.addColorStop(0.65, c2);
    cupG.addColorStop(1, shadeHex(c2, -0.28));
    ctx.fillStyle = cupG;
    ctx.fill();

    ctx.save();
    traceCup(); ctx.clip();

    // Karbowana tekturowa owijka termiczna w kolorze kraft / espresso
    const slG = ctx.createLinearGradient(32, 54, 88, 54);
    slG.addColorStop(0, shadeHex(c3, -0.25));
    slG.addColorStop(0.32, isLatte ? '#d6a26d' : '#57463c');
    slG.addColorStop(0.72, isLatte ? '#a8723e' : '#322925');
    slG.addColorStop(1, '#1c1512');
    ctx.fillStyle = slG;
    ctx.fillRect(30, 52, 60, 35);

    // Pionowe żeberka karbowania
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1;
    for (let kx = 34; kx <= 86; kx += 4) {
      ctx.beginPath(); ctx.moveTo(kx, 52); ctx.lineTo(kx, 87); ctx.stroke();
    }

    // Okrągły emblemat kawiarni Mecepy Caffè
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath(); ctx.arc(60, 69.5, 13.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1.5; ctx.stroke();
    // Ziarno kawy w emblemacie
    ctx.fillStyle = '#451a03';
    ctx.beginPath(); ctx.ellipse(60, 66.5, 5.2, 7.2, 0.35, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fef3c7'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(58, 61); ctx.quadraticCurveTo(61, 66.5, 62, 72); ctx.stroke();
    ctx.fillStyle = '#78350f'; ctx.font = '900 5.4px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(isLatte ? 'LATTE' : 'BLACK', 60, 79.5);

    // Cień pod rantem wieczka
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(30, 33, 60, 5.5);
    ctx.restore();

    traceCup();
    ctx.strokeStyle = 'rgba(28, 21, 18, 0.62)'; ctx.lineWidth = 1.25; ctx.stroke();

    // Formowane plastikowe wieczko na wynos (dwustopniowe)
    const lidCol1 = isLatte ? '#f8fafc' : '#334155';
    const lidCol2 = isLatte ? '#cbd5e1' : '#0f172a';
    const lidG = ctx.createLinearGradient(25, 22, 95, 22);
    lidG.addColorStop(0, lidCol2); lidG.addColorStop(0.32, isLatte ? '#ffffff' : '#64748b');
    lidG.addColorStop(0.75, lidCol1); lidG.addColorStop(1, lidCol2);

    ctx.fillStyle = lidG;
    rRect(ctx, 25, 26, 70, 9, 3.5); ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.55)'; ctx.lineWidth = 1.15; ctx.stroke();

    // Górny stopień wieczka z ustnikiem do picia
    ctx.fillStyle = lidG;
    ctx.beginPath();
    ctx.moveTo(31, 26); ctx.lineTo(35, 18); ctx.lineTo(85, 18); ctx.lineTo(89, 26);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#090d16';
    rRect(ctx, 68, 19.5, 9, 3.2, 1.4); ctx.fill();
  };

  // --- 15. HERBATA Z CYTRYNĄ NA WYNOS (ZŁOTY KUBEK + SZNURECZEK I ZAWIESZKA + CYTRYNA) ---
  SHAPE_DRAWERS.tea = function (ctx, p) {
    drawContactShadow(ctx, 60, 111, 28, 5.5, 0.36);

    const traceCup = () => {
      ctx.beginPath();
      ctx.moveTo(31, 33); ctx.lineTo(89, 33);
      ctx.lineTo(80, 108); ctx.quadraticCurveTo(60, 111, 40, 108);
      ctx.closePath();
    };
    traceCup();
    const cupG = ctx.createLinearGradient(31, 33, 89, 33);
    cupG.addColorStop(0, '#92400e'); cupG.addColorStop(0.28, '#fef9c3');
    cupG.addColorStop(0.65, '#facc15'); cupG.addColorStop(1, '#854d0e');
    ctx.fillStyle = cupG; ctx.fill();

    ctx.save();
    traceCup(); ctx.clip();
    // Zielona botaniczna opaska
    const slG = ctx.createLinearGradient(32, 54, 88, 54);
    slG.addColorStop(0, '#14532d'); slG.addColorStop(0.32, '#22c55e'); slG.addColorStop(0.75, '#15803d'); slG.addColorStop(1, '#052e16');
    ctx.fillStyle = slG; ctx.fillRect(30, 53, 60, 34);

    // Plasterek soczystej cytryny
    ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(60, 70, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#eab308'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#fffbeb'; ctx.lineWidth = 1.2;
    for (let a = 0; a < 6; a++) {
      const ang = (a / 6) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(60 - Math.cos(ang) * 10, 70 - Math.sin(ang) * 10);
      ctx.lineTo(60 + Math.cos(ang) * 10, 70 + Math.sin(ang) * 10);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.20)'; ctx.fillRect(30, 33, 60, 5.5);
    ctx.restore();

    traceCup();
    ctx.strokeStyle = 'rgba(69,26,3,0.62)'; ctx.lineWidth = 1.25; ctx.stroke();

    // Białe wieczko
    const lidG = ctx.createLinearGradient(25, 22, 95, 22);
    lidG.addColorStop(0, '#cbd5e1'); lidG.addColorStop(0.32, '#ffffff'); lidG.addColorStop(1, '#94a3b8');
    ctx.fillStyle = lidG; rRect(ctx, 25, 26, 70, 9, 3.5); ctx.fill();
    ctx.strokeStyle = 'rgba(51,65,85,0.55)'; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(31, 26); ctx.lineTo(35, 18); ctx.lineTo(85, 18); ctx.lineTo(89, 26); ctx.closePath(); ctx.fill(); ctx.stroke();

    // Zwieszone nitka i papierowa metka torebki herbaty!
    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(81, 34); ctx.quadraticCurveTo(91, 46, 88, 60); ctx.stroke();
    ctx.save(); ctx.translate(88, 66); ctx.rotate(0.14);
    ctx.fillStyle = '#fef08a'; rRect(ctx, -6, -7, 12, 14, 1.5); ctx.fill();
    ctx.strokeStyle = '#a16207'; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.fillStyle = '#15803d'; ctx.font = '900 5.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('TEA', 0, 2);
    ctx.restore();
  };

  // --- 16. DZIENNIK PORANNY (ZŁOŻONA GAZETA Z ZAGNIECENIEM, ZDJĘCIEM I KOLUMNAMI) ---
  SHAPE_DRAWERS.newspaper = function (ctx, p) {
    drawContactShadow(ctx, 62, 108, 44, 6.5, 0.36);

    // Tylna warstwa stron (efekt grubości gazety)
    ctx.fillStyle = '#94a3b8';
    rRect(ctx, 22, 16, 80, 92, 2); ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    rRect(ctx, 19.5, 14, 80, 92, 2); ctx.fill();

    // Strona tytułowa na szarym papierze gazetowym
    const newsG = ctx.createLinearGradient(16, 12, 96, 104);
    newsG.addColorStop(0, '#f1efe8'); newsG.addColorStop(0.55, '#e2dfd5'); newsG.addColorStop(1, '#c9c4b8');
    ctx.fillStyle = newsG;
    rRect(ctx, 16, 12, 80, 92, 2.5); ctx.fill();

    ctx.save();
    rRect(ctx, 16, 12, 80, 92, 2.5); ctx.clip();

    // Czerwono-czarna winieta prasowa
    ctx.fillStyle = '#b91c1c'; ctx.fillRect(20, 16, 72, 15);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 9.5px "Space Grotesk", serif'; ctx.textAlign = 'center';
    ctx.fillText('DZIENNIK', 56, 27);
    ctx.fillStyle = '#0f172a'; ctx.fillRect(20, 33, 72, 1.4);

    // Wielki nagłówek
    ctx.fillStyle = '#0f172a'; ctx.font = '900 7.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('NOWY KIOSK HITEM!', 20, 42.5);

    // Czarno-białe zdjęcie prasowe z budynkiem i niebem
    const phG = ctx.createLinearGradient(20, 46, 20, 72);
    phG.addColorStop(0, '#94a3b8'); phG.addColorStop(1, '#334155');
    ctx.fillStyle = phG; ctx.fillRect(20, 46, 38, 26);
    ctx.fillStyle = '#1e293b'; ctx.fillRect(24, 54, 14, 18); ctx.fillRect(41, 50, 13, 22);
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(27, 57, 3, 3); ctx.fillRect(32, 57, 3, 3); ctx.fillRect(44, 54, 3, 3);

    // Kolumny szpalt tekstu
    ctx.fillStyle = '#334155';
    for (let y = 47; y <= 70; y += 3.8) ctx.fillRect(62, y, (y % 7 < 3 ? 28 : 22), 1.8);
    for (let y = 76; y <= 97; y += 3.8) {
      ctx.fillRect(20, y, 34, 1.7);
      ctx.fillRect(58, y, (y > 93 ? 20 : 33), 1.7);
    }

    // Pozioma linia złożenia gazety na pół (cień + światło)
    ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(16, 57, 80, 2.2);
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(16, 59.2, 80, 1.4);
    ctx.restore();

    ctx.strokeStyle = 'rgba(30,41,59,0.52)'; ctx.lineWidth = 1.15;
    rRect(ctx, 16, 12, 80, 92, 2.5); ctx.stroke();
  };

  // --- 17. MAGAZYN MOTO & RETRO / KRZYŻÓWKI PANORAMICZNE (BŁYSZCZĄCA OKŁADKA) ---
  SHAPE_DRAWERS.magazine = function (ctx, p) {
    const isCross = p.id === 'crossword';
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;

    drawContactShadow(ctx, 61, 108, 43, 6.5, 0.36);

    // Grzbiet i stos stron
    ctx.fillStyle = '#f8fafc'; rRect(ctx, 21, 14, 80, 92, 3); ctx.fill();
    ctx.fillStyle = shadeHex(c3, -0.3); ctx.fillRect(16, 12, 5, 92);

    const covG = ctx.createLinearGradient(18, 12, 98, 104);
    covG.addColorStop(0, shadeHex(c1, 0.18)); covG.addColorStop(0.6, c1); covG.addColorStop(1, c3);
    ctx.fillStyle = covG;
    rRect(ctx, 18, 12, 80, 92, 3); ctx.fill();

    ctx.save();
    rRect(ctx, 18, 12, 80, 92, 3); ctx.clip();

    if (isCross) {
      // Czerwono-złoty nagłówek KRZYŻÓWKI
      ctx.fillStyle = '#b91c1c'; ctx.fillRect(18, 12, 80, 22);
      ctx.fillStyle = '#fef08a'; ctx.font = '900 10px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('KRZYŻÓWKI', 58, 26.5);

      // Widoczna kratka krzyżówki panoramicznej 6×5
      const gx = 24, gy = 40, cell = 11;
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 6; c++) {
          const dark = (r + c * 2) % 5 === 0;
          ctx.fillStyle = dark ? '#1e293b' : '#ffffff';
          ctx.fillRect(gx + c * cell, gy + r * cell, cell, cell);
          ctx.strokeStyle = '#64748b'; ctx.lineWidth = 0.7;
          ctx.strokeRect(gx + c * cell, gy + r * cell, cell, cell);
          if (!dark && (r === 1 || c === 2)) {
            ctx.fillStyle = '#0f172a'; ctx.font = '800 6.5px monospace'; ctx.textAlign = 'center';
            ctx.fillText('MECEPY'[(r + c) % 6], gx + c * cell + cell * 0.5, gy + r * cell + 8);
          }
        }
      }
      // Żółta naklejka „100 STRON”
      ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(85, 39, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fef08a'; ctx.font = '900 6.2px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('100', 85, 39); ctx.fillText('STR.', 85, 45);
    } else {
      // Okładka magazynu MOTO & RETRO z sylwetką sportowego auta i winietą
      ctx.fillStyle = '#090d16'; ctx.fillRect(18, 12, 80, 24);
      ctx.fillStyle = c2; ctx.font = 'italic 900 13px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('MOTO ’89', 58, 29);

      // Tło zachodu za samochodem
      const skyG = ctx.createLinearGradient(22, 40, 22, 88);
      skyG.addColorStop(0, '#0284c7'); skyG.addColorStop(0.65, '#f97316'); skyG.addColorStop(1, '#1e293b');
      ctx.fillStyle = skyG; ctx.fillRect(22, 40, 72, 52);

      // Sylwetka klasycznego sportowego coupe (czerwone)
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(28, 76); ctx.lineTo(38, 63); ctx.lineTo(66, 61); ctx.lineTo(84, 70); ctx.lineTo(88, 78); ctx.lineTo(28, 78);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#bae6fd';
      ctx.beginPath(); ctx.moveTo(41, 64); ctx.lineTo(63, 63); ctx.lineTo(72, 70); ctx.lineTo(39, 70); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#090d16';
      ctx.beginPath(); ctx.arc(41, 78, 6.5, 0, Math.PI * 2); ctx.arc(75, 78, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath(); ctx.arc(41, 78, 3, 0, Math.PI * 2); ctx.arc(75, 78, 3, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#ffffff'; ctx.font = '800 6.2px Inter, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('TEST TURBO KLASYKÓW!', 24, 98.5);
    }

    drawMiniBarcode(ctx, 22, 93, 18, 8);
    drawGlossSweep(ctx, 18, 12, 80, 92, 0.30);
    ctx.restore();

    ctx.strokeStyle = 'rgba(15,23,42,0.62)'; ctx.lineWidth = 1.25;
    rRect(ctx, 18, 12, 80, 92, 3); ctx.stroke();
  };

  // --- 18. ZDRAPKA 18+ (ZŁOTA/SZMARAGDOWA KARTA Z METALICZNĄ FOLIĄ ŚCIERALNĄ) ---
  SHAPE_DRAWERS.scratch = function (ctx, p) {
    const is10 = p.id === 'scratch_10';
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;

    drawContactShadow(ctx, 60, 97, 47, 7, 0.36);

    ctx.save();
    ctx.translate(60, 60);
    ctx.rotate(-0.04);

    const cardG = ctx.createLinearGradient(-48, -34, 48, 34);
    cardG.addColorStop(0, shadeHex(c1, 0.25));
    cardG.addColorStop(0.5, c1);
    cardG.addColorStop(1, c3);
    ctx.fillStyle = cardG;
    rRect(ctx, -48, -34, 96, 68, 6); ctx.fill();

    ctx.save();
    rRect(ctx, -48, -34, 96, 68, 6); ctx.clip();

    // Promienie sunburst w tle
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 65, a, a + 0.14); ctx.closePath(); ctx.fill();
    }

    // Ozdobna złota ramka wewnętrzna
    ctx.strokeStyle = c2; ctx.lineWidth = 1.6;
    rRect(ctx, -44, -30, 88, 60, 4); ctx.stroke();

    // Nagłówek i kwota na rogu
    ctx.fillStyle = c2; ctx.font = '900 10px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(is10 ? 'ZŁOTY MECEPY' : 'SZCZĘŚLIWY LOS', -40, -18);
    ctx.fillStyle = '#090d16'; rRect(ctx, 22, -28, 19, 13, 3); ctx.fill();
    ctx.fillStyle = '#fde047'; ctx.font = '900 8.5px "Space Grotesk", monospace'; ctx.textAlign = 'center';
    ctx.fillText(is10 ? '10zł' : '5zł', 31.5, -18.5);

    // Srebrno-złota warstwa ścieralna z 3 okienkami symboli
    const foilG = ctx.createLinearGradient(-40, -10, 40, 22);
    foilG.addColorStop(0, '#94a3b8'); foilG.addColorStop(0.28, '#f1f5f9');
    foilG.addColorStop(0.54, '#cbd5e1'); foilG.addColorStop(0.80, '#f8fafc'); foilG.addColorStop(1, '#64748b');
    ctx.fillStyle = foilG;
    rRect(ctx, -40, -10, 80, 32, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.45)'; ctx.lineWidth = 1; ctx.stroke();

    // Trzy wytłoczone znaki zapytania / gwiazdki na zdrapce
    for (let i = 0; i < 3; i++) {
      const cx = -24 + i * 24;
      ctx.fillStyle = 'rgba(15,23,42,0.16)';
      ctx.beginPath(); ctx.arc(cx, 6, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#334155'; ctx.font = '900 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(is10 ? '★' : '?', cx, 10.5);
    }

    ctx.fillStyle = '#fef9c3'; ctx.font = '800 6px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ZDRAP 3 IDENTYCZNE · LOTERIA 18+', 0, 27.5);
    drawGlossSweep(ctx, -48, -34, 96, 68, 0.24);
    ctx.restore();

    ctx.strokeStyle = shadeHex(c3, -0.35); ctx.lineWidth = 1.3;
    rRect(ctx, -48, -34, 96, 68, 6); ctx.stroke();
    ctx.restore();
  };
  // === KONIEC SEGMENTU 2/5 — WKLEJ SEGMENT 3/5 BEZPOŚREDNIO PONIŻEJ ===
   // --- 19. BATERIE AA (BLISTER Z ZAWIESZKĄ, 4 ALKALICZNE PALUSZKI Z MIEDZIANĄ GŁÓWKĄ) ---
  SHAPE_DRAWERS.batteries = function (ctx, p) {
    drawContactShadow(ctx, 60, 111, 44, 6, 0.36);

    // Karta tekturowa blistra z wyciętym oczkiem euro-zawieszki
    const cardG = ctx.createLinearGradient(14, 10, 106, 108);
    cardG.addColorStop(0, '#1e293b');
    cardG.addColorStop(0.35, '#0f172a');
    cardG.addColorStop(1, '#090d16');
    ctx.fillStyle = cardG;
    rRect(ctx, 14, 10, 92, 98, 7); ctx.fill();

    ctx.save();
    rRect(ctx, 14, 10, 92, 98, 7); ctx.clip();

    // Złoto-żółty nagłówek marki u góry blistra
    const headG = ctx.createLinearGradient(14, 10, 106, 36);
    headG.addColorStop(0, '#eab308'); headG.addColorStop(0.55, '#fde047'); headG.addColorStop(1, '#ca8a04');
    ctx.fillStyle = headG;
    ctx.fillRect(14, 10, 92, 24);

    // Wycięcie na haczyk sklepowy
    ctx.fillStyle = 'rgba(4, 8, 14, 0.85)';
    rRect(ctx, 48, 14, 24, 6.5, 3.2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 0.8; ctx.stroke();

    ctx.fillStyle = '#090d16'; ctx.font = '900 8px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('ALKALINE PRO', 19, 30.5);
    ctx.fillStyle = '#991b1b'; ctx.font = '900 8.5px "Space Grotesk", monospace'; ctx.textAlign = 'right';
    ctx.fillText('4× AA', 101, 30.5);

    // 4 cylindryczne paluszki AA ze szczotkowanym metalem (miedź + grafit)
    for (let i = 0; i < 4; i++) {
      const bx = 21 + i * 20.5;
      // Cień za ogniwem
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      rRect(ctx, bx + 2, 41, 16, 61, 2.5); ctx.fill();

      // Wypustek bieguna dodatniego (+)
      ctx.fillStyle = drawMetallicSheenVertical(ctx, bx + 4.5, 38, 7, 3.5, '#e2e8f0', '#64748b', 0.55);
      rRect(ctx, bx + 4.5, 38, 7, 3.5, 1); ctx.fill();

      // Górna miedziana główka (1/3 ogniwa)
      ctx.fillStyle = drawMetallicSheenVertical(ctx, bx, 41, 16, 20, '#d97706', '#78350f', 0.55);
      ctx.fillRect(bx, 41, 16, 20);

      // Złoty pasek separacyjny
      ctx.fillStyle = '#fde047';
      ctx.fillRect(bx, 60.5, 16, 2);

      // Dolna czarno-grafitowa część ogniwa
      ctx.fillStyle = drawMetallicSheenVertical(ctx, bx, 62.5, 16, 36.5, '#334155', '#090d16', 0.42);
      ctx.fillRect(bx, 62.5, 16, 36.5);

      // Srebrna stopka ujemna (-)
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(bx + 1, 98.5, 14, 2.2);

      // Oznaczenia + i 1.5V
      ctx.fillStyle = '#fef3c7'; ctx.font = '900 7.5px monospace'; ctx.textAlign = 'center';
      ctx.fillText('+', bx + 8, 52.5);
      ctx.fillStyle = '#eab308'; ctx.font = '800 5.5px "Space Grotesk", sans-serif';
      ctx.fillText('AA', bx + 8, 77);
      ctx.fillStyle = '#cbd5e1'; ctx.font = '700 4.8px monospace';
      ctx.fillText('1.5V', bx + 8, 86);

      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.8;
      ctx.strokeRect(bx, 41, 16, 59.5);
    }

    // Formowana przezroczysta kopuła plastikowego blistra z refleksami
    const blG = ctx.createLinearGradient(18, 36, 102, 103);
    blG.addColorStop(0, 'rgba(255,255,255,0.30)');
    blG.addColorStop(0.28, 'rgba(255,255,255,0.06)');
    blG.addColorStop(0.65, 'rgba(186,230,253,0.08)');
    blG.addColorStop(1, 'rgba(255,255,255,0.24)');
    ctx.fillStyle = blG;
    rRect(ctx, 18, 36, 84, 67, 5); ctx.fill();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.56)'; ctx.lineWidth = 1.1; ctx.stroke();
    drawGlossSweep(ctx, 18, 36, 84, 67, 0.26);
    ctx.restore();

    ctx.strokeStyle = 'rgba(148,163,184,0.45)'; ctx.lineWidth = 1.2;
    rRect(ctx, 14, 10, 92, 98, 7); ctx.stroke();
  };

  // --- 20. DŁUGOPIS NIEBIESKI (PÓŁPRZEZROCZYSTA OBUDOWA, WKŁAD Z TUSZEM, STALOWY KLIPS) ---
  SHAPE_DRAWERS.pen = function (ctx, p) {
    const c1 = p.col1, c3 = p.col3;
    drawContactShadow(ctx, 61, 98, 38, 6, 0.28);

    ctx.save();
    ctx.translate(60, 60);
    ctx.rotate(-0.68);

    // Przycisk mechanizmu klikania z lewej strony
    ctx.fillStyle = drawMetallicSheenVertical(ctx, -56, -4.5, 11, 9, '#e2e8f0', '#64748b', 0.5);
    rRect(ctx, -56, -4.2, 11, 8.4, 3.5); ctx.fill();

    // Korpus półprzezroczysty z widocznym wkładem tuszu w środku
    const bodyG = ctx.createLinearGradient(0, -8, 0, 8);
    bodyG.addColorStop(0, shadeHex(c1, 0.45));
    bodyG.addColorStop(0.28, hexToRgba(c1, 0.72));
    bodyG.addColorStop(0.70, c1);
    bodyG.addColorStop(1, shadeHex(c3, -0.35));
    ctx.fillStyle = bodyG;
    rRect(ctx, -47, -7.5, 76, 15, 4); ctx.fill();

    ctx.save();
    rRect(ctx, -47, -7.5, 76, 15, 4); ctx.clip();
    // Wewnętrzna rurka wkładu z poziomem granatowego tuszu
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(-42, -2, 66, 4);
    ctx.fillStyle = '#172554';
    ctx.fillRect(-26, -1.6, 50, 3.2);
    // Gumowany uchwyt antypoślizgowy (grip) z prążkami
    const gripG = ctx.createLinearGradient(0, -8, 0, 8);
    gripG.addColorStop(0, '#334155'); gripG.addColorStop(0.45, '#1e293b'); gripG.addColorStop(1, '#090d16');
    ctx.fillStyle = gripG;
    ctx.fillRect(6, -7.5, 21, 15);
    ctx.strokeStyle = 'rgba(148,163,184,0.32)'; ctx.lineWidth = 1;
    for (let gx = 9; gx <= 24; gx += 3.5) {
      ctx.beginPath(); ctx.moveTo(gx, -7.5); ctx.lineTo(gx, 7.5); ctx.stroke();
    }
    // Długi biały refleks na akrylu
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(-45, -5.8, 72, 2.2);
    ctx.restore();

    ctx.strokeStyle = shadeHex(c3, -0.45); ctx.lineWidth = 1.1;
    rRect(ctx, -47, -7.5, 76, 15, 4); ctx.stroke();

    // Chromowany pierścień środkowy i stożkowa końcówka z kulką
    ctx.fillStyle = drawMetallicSheenVertical(ctx, 27, -7.8, 4.5, 15.6, '#f8fafc', '#64748b', 0.55);
    ctx.fillRect(27, -7.8, 4.5, 15.6);

    const tipG = ctx.createLinearGradient(31, -7.2, 31, 7.2);
    tipG.addColorStop(0, '#ffffff'); tipG.addColorStop(0.45, '#cbd5e1'); tipG.addColorStop(1, '#475569');
    ctx.fillStyle = tipG;
    ctx.beginPath();
    ctx.moveTo(31.5, -7.2); ctx.lineTo(50, -1.8); ctx.lineTo(50, 1.8); ctx.lineTo(31.5, 7.2);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(30,41,59,0.55)'; ctx.lineWidth = 0.9; ctx.stroke();
    // Mosiężna końcówka kulkowa
    ctx.fillStyle = '#eab308';
    ctx.beginPath(); ctx.arc(51.2, 0, 1.9, 0, Math.PI * 2); ctx.fill();

    // Stalowy klips na górnej krawędzi długopisu
    ctx.fillStyle = drawMetallicSheenVertical(ctx, -44, -12, 34, 4.5, '#f1f5f9', '#64748b', 0.5);
    rRect(ctx, -44, -11.5, 34, 3.6, 1.6); ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.55)'; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillRect(-44, -10, 4.5, 4);
    ctx.restore();
  };

  // --- 21. CHUSTECZKI HIGIENICZNE (MIĘKKA PACZKA Z FAŁDAMI + WYSTAJĄCA BIBUŁKA) ---
  SHAPE_DRAWERS.tissues = function (ctx, p) {
    const c1 = p.col1, c3 = p.col3;
    drawContactShadow(ctx, 60, 96, 46, 8, 0.34);

    // Zgrzewy boczne miękkiej folii
    ctx.fillStyle = shadeHex(c1, 0.15);
    rRect(ctx, 13, 35, 94, 54, 12); ctx.fill();

    // Puszysty, lekko wypukły korpus paczki 2.5D
    const packG = ctx.createLinearGradient(16, 30, 104, 92);
    packG.addColorStop(0, '#ffffff');
    packG.addColorStop(0.38, '#f0f9ff');
    packG.addColorStop(0.76, '#bae6fd');
    packG.addColorStop(1, '#7dd3fc');
    ctx.fillStyle = packG;
    rRect(ctx, 16, 30, 88, 60, 12); ctx.fill();

    ctx.save();
    rRect(ctx, 16, 30, 88, 60, 12); ctx.clip();

    // Niebieska fala brandingowa u góry i u dołu
    const waveG = ctx.createLinearGradient(16, 30, 104, 56);
    waveG.addColorStop(0, c3); waveG.addColorStop(0.55, c1); waveG.addColorStop(1, '#0284c7');
    ctx.fillStyle = waveG;
    ctx.beginPath();
    ctx.moveTo(16, 30); ctx.lineTo(104, 30); ctx.lineTo(104, 52);
    ctx.bezierCurveTo(78, 44, 46, 60, 16, 50);
    ctx.closePath(); ctx.fill();

    // Owalne nacięcie otwierania z lepką klapką + lekko wysunięta miękka chusteczka
    ctx.fillStyle = '#0369a1';
    ctx.beginPath(); ctx.ellipse(60, 62, 23, 8.5, 0, 0, Math.PI * 2); ctx.fill();
    const tisG = ctx.createLinearGradient(44, 42, 74, 65);
    tisG.addColorStop(0, '#ffffff'); tisG.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = tisG;
    ctx.beginPath();
    ctx.moveTo(45, 62); ctx.quadraticCurveTo(50, 44, 61, 46);
    ctx.quadraticCurveTo(72, 48, 74, 62);
    ctx.quadraticCurveTo(60, 65, 45, 62); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(148,163,184,0.6)'; ctx.lineWidth = 0.8; ctx.stroke();

    // Klapka z napisem OTWÓRZ
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    rRect(ctx, 41, 56, 38, 12, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(14,116,144,0.55)'; ctx.lineWidth = 0.9; ctx.stroke();

    ctx.fillStyle = '#ffffff'; ctx.font = '900 8.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('SOFT CARE', 60, 42.5);
    ctx.fillStyle = c3; ctx.font = '800 6.8px Inter, sans-serif';
    ctx.fillText('3-WARSTWOWE · 10 SZT.', 60, 82);

    // Miękkie załamania folii przy narożnikach
    drawGlossSweep(ctx, 16, 30, 88, 60, 0.25);
    ctx.restore();

    ctx.strokeStyle = 'rgba(2, 132, 199, 0.62)'; ctx.lineWidth = 1.25;
    rRect(ctx, 16, 30, 88, 60, 12); ctx.stroke();
  };

  // --- 22. CHIPSY PAPRYKOWE (PĘKATA FOLIA Z ZĄBKOWANYMI ZGRZEWAMI I FALISTYMI CHIPSAMI) ---
  SHAPE_DRAWERS.chips = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 108, 39, 6.5, 0.40);

    // Górny i dolny zgrzew metalizowanej folii
    drawFoilCrimp(ctx, 21, 16, 78, false, 14, -5.5, '#fdba74', '#7c2d12');
    drawFoilCrimp(ctx, 21, 102, 78, false, 14, 5.5, '#fdba74', '#7c2d12');

    // Napompowana powietrzem poduszka paczki chipsów
    const traceBag = () => {
      ctx.beginPath();
      ctx.moveTo(21, 16); ctx.lineTo(99, 16);
      ctx.bezierCurveTo(106, 44, 106, 74, 99, 102);
      ctx.lineTo(21, 102);
      ctx.bezierCurveTo(14, 74, 14, 44, 21, 16);
      ctx.closePath();
    };

    traceBag();
    const bagG = ctx.createLinearGradient(16, 16, 104, 16);
    bagG.addColorStop(0, shadeHex(c3, -0.25));
    bagG.addColorStop(0.24, shadeHex(c1, 0.25));
    bagG.addColorStop(0.50, c1);
    bagG.addColorStop(0.80, shadeHex(c1, -0.22));
    bagG.addColorStop(1, shadeHex(c3, -0.35));
    ctx.fillStyle = bagG;
    ctx.fill();

    ctx.save();
    traceBag(); ctx.clip();

    // Promienisty błysk paprykowy w środku
    const sunG = ctx.createRadialGradient(60, 56, 4, 60, 56, 44);
    sunG.addColorStop(0, '#fef08a'); sunG.addColorStop(0.5, 'rgba(251,146,60,0.45)'); sunG.addColorStop(1, 'rgba(124,45,18,0)');
    ctx.fillStyle = sunG; ctx.fillRect(14, 16, 92, 86);

    // Wstęga nazwy u góry
    ctx.fillStyle = '#991b1b';
    rRect(ctx, 25, 23, 70, 21, 5); ctx.fill();
    ctx.strokeStyle = c2; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#fef08a'; ctx.font = '900 12.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('CRUNCH!', 60, 38);

    // Realistyczne faliste chipsy ziemniaczane z posypką paprykową
    const chipsList = [[47, 68, -0.35, 16, 11], [69, 64, 0.3, 17, 11.5], [58, 76, 0.08, 18, 11]];
    chipsList.forEach(([cx, cy, rot, rx, ry]) => {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
      const chG = ctx.createRadialGradient(-3, -3, 2, 0, 0, rx);
      chG.addColorStop(0, '#fef08a'); chG.addColorStop(0.65, '#f59e0b'); chG.addColorStop(1, '#b45309');
      ctx.fillStyle = chG;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 0.9; ctx.stroke();
      // Czerwone drobiny papryki
      ctx.fillStyle = '#dc2626';
      for (let d = -8; d <= 8; d += 5) {
        ctx.beginPath(); ctx.arc(d, (d % 3) * 1.6, 1.1, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    });

    // Papryczka chili + etykieta smaku u dołu
    ctx.fillStyle = '#450a0a'; ctx.fillRect(14, 86, 92, 16);
    ctx.fillStyle = '#fef08a'; ctx.font = '800 7.2px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PAPRYKA OSTRA · 130g', 60, 96);

    // Pękaty pionowy połysk folii
    const fGlow = ctx.createLinearGradient(16, 16, 104, 16);
    fGlow.addColorStop(0, 'rgba(0,0,0,0.22)');
    fGlow.addColorStop(0.24, 'rgba(255,255,255,0.34)');
    fGlow.addColorStop(0.36, 'rgba(255,255,255,0.03)');
    fGlow.addColorStop(0.84, 'rgba(255,255,255,0.12)');
    fGlow.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = fGlow; ctx.fillRect(14, 16, 92, 86);
    ctx.restore();

    traceBag();
    ctx.strokeStyle = 'rgba(69, 26, 3, 0.65)'; ctx.lineWidth = 1.25; ctx.stroke();
  };

  // --- 23. ORZESZKI SOLONE (TOREBKA Z OKIENKIEM NA PRAŻONE FISTASZKI I KRYSZTAŁKI SOLI) ---
  SHAPE_DRAWERS.peanuts = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 107, 36, 6, 0.36);

    drawFoilCrimp(ctx, 25, 19, 70, false, 12, -5, '#fde68a', '#78350f');
    drawFoilCrimp(ctx, 25, 101, 70, false, 12, 5, '#fde68a', '#78350f');

    const bg = drawMetallicSheenVertical(ctx, 23, 19, 74, 82, c1, c3, 0.25);
    ctx.fillStyle = bg;
    rRect(ctx, 23, 19, 74, 82, 7); ctx.fill();

    ctx.save();
    rRect(ctx, 23, 19, 74, 82, 7); ctx.clip();

    // Górny granatowo-kremowy pasek
    ctx.fillStyle = '#1e3a8a'; ctx.fillRect(23, 19, 74, 24);
    ctx.fillStyle = '#fef3c7'; ctx.font = '900 9.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ORZESZKI', 60, 32);
    ctx.fillStyle = '#fde047'; ctx.font = '800 6.2px Inter, sans-serif';
    ctx.fillText('PRAŻONE & SOLONE', 60, 40.5);

    // Owalne okienko pokazujące stos prażonych orzeszków
    ctx.fillStyle = '#451a03';
    rRect(ctx, 30, 48, 60, 40, 12); ctx.fill();
    const nuts = [
      [43, 60, 0.3], [59, 58, -0.25], [75, 62, 0.45],
      [48, 74, -0.4], [64, 73, 0.2], [77, 77, -0.2]
    ];
    nuts.forEach(([nx, ny, rot]) => {
      ctx.save(); ctx.translate(nx, ny); ctx.rotate(rot);
      const ng = ctx.createRadialGradient(-2, -2, 1, 0, 0, 9);
      ng.addColorStop(0, '#fde68a'); ng.addColorStop(0.55, '#d97706'); ng.addColorStop(1, '#78350f');
      ctx.fillStyle = ng;
      ctx.beginPath(); ctx.ellipse(0, 0, 8.5, 5.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(69,26,3,0.5)'; ctx.lineWidth = 0.7; ctx.stroke();
      // Kryształki soli morskiej
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-3, -1.5, 1.5, 1.5); ctx.fillRect(2.5, 0.5, 1.4, 1.4);
      ctx.restore();
    });
    ctx.strokeStyle = c2; ctx.lineWidth = 1.4; rRect(ctx, 30, 48, 60, 40, 12); ctx.stroke();

    ctx.fillStyle = '#fffbeb'; ctx.font = '800 6.5px monospace'; ctx.textAlign = 'center';
    ctx.fillText('100g · CHRUPIĄCE', 60, 96);
    drawGlossSweep(ctx, 23, 19, 74, 82, 0.26);
    ctx.restore();

    ctx.strokeStyle = 'rgba(69,26,3,0.62)'; ctx.lineWidth = 1.2;
    rRect(ctx, 23, 19, 74, 82, 7); ctx.stroke();
  };

  // --- 24. PALUSZKI SŁONE (OTWARTY KARTONIK 2.5D Z WYSTAJĄCYMI WYPIECZONYMI PALUSZKAMI) ---
  SHAPE_DRAWERS.paluszki = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 108, 36, 6, 0.36);

    // Wnętrze kartonika u góry
    ctx.fillStyle = '#451a03';
    rRect(ctx, 27, 26, 66, 20, 3); ctx.fill();

    // Wystające, wypieczone paluszki pod lekkimi kątami z kryształkami soli!
    const sticks = [[-22, -0.07], [-13, -0.03], [-4, 0.02], [5, -0.02], [14, 0.04], [22, 0.08]];
    sticks.forEach(([ox, rot]) => {
      ctx.save();
      ctx.translate(60 + ox, 32);
      ctx.rotate(rot);
      const sg = ctx.createLinearGradient(-2.8, 0, 2.8, 0);
      sg.addColorStop(0, '#78350f'); sg.addColorStop(0.4, '#e09132'); sg.addColorStop(1, '#5c2608');
      ctx.fillStyle = sg;
      rRect(ctx, -2.8, -22, 5.6, 30, 2.4); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-1.2, -16, 1.8, 1.6); ctx.fillRect(0.4, -9, 1.6, 1.5); ctx.fillRect(-1.4, -3, 1.6, 1.4);
      ctx.restore();
    });

    // Boczny rant kartonika 2.5D
    ctx.fillStyle = shadeHex(c3, -0.22);
    ctx.beginPath(); ctx.moveTo(91, 31); ctx.lineTo(97, 34); ctx.lineTo(97, 104); ctx.lineTo(91, 107); ctx.closePath(); ctx.fill();

    // Główny front kartonika
    const boxG = ctx.createLinearGradient(25, 31, 91, 107);
    boxG.addColorStop(0, '#fef08a'); boxG.addColorStop(0.55, c1); boxG.addColorStop(1, c3);
    ctx.fillStyle = boxG;
    rRect(ctx, 25, 31, 66, 76, 4); ctx.fill();

    ctx.save();
    rRect(ctx, 25, 31, 66, 76, 4); ctx.clip();

    // Czerwono-biała skośna wstęga klasycznych polskich paluszków
    ctx.fillStyle = c2;
    ctx.beginPath(); ctx.moveTo(25, 52); ctx.lineTo(91, 44); ctx.lineTo(91, 74); ctx.lineTo(25, 82); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.stroke();

    ctx.save(); ctx.translate(58, 63); ctx.rotate(-0.11);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PALUSZKI', 0, 2);
    ctx.fillStyle = '#fef08a'; ctx.font = '800 6.5px Inter, sans-serif';
    ctx.fillText('Z SOLĄ MORSKĄ', 0, 10);
    ctx.restore();

    ctx.fillStyle = '#451a03'; ctx.font = '800 6.5px monospace'; ctx.textAlign = 'center';
    ctx.fillText('WYPIEKANE · 70g', 58, 97);
    drawGlossSweep(ctx, 25, 31, 66, 76, 0.22);
    ctx.restore();

    ctx.strokeStyle = 'rgba(69,26,3,0.62)'; ctx.lineWidth = 1.2;
    rRect(ctx, 25, 31, 66, 76, 4); ctx.stroke();
  };

  // --- 25. CZEKOLADA MLECZNA 100G (NADERWANA FIOLETOWA PAPIERKA + SREBERKO + KOSTKI 3D) ---
  SHAPE_DRAWERS.chocolate = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 96, 49, 7, 0.38);

    // Odsłonięty prawy blok prawdziwej czekolady (2×3 fazowane kostki 3D)
    ctx.fillStyle = '#2c1106';
    rRect(ctx, 68, 28, 39, 64, 3); ctx.fill();
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 2; c++) {
        const kx = 71 + c * 17.5, ky = 31 + r * 19.8, kw = 15.5, kh = 17.8;
        ctx.fillStyle = '#5c2812'; rRect(ctx, kx, ky, kw, kh, 1.8); ctx.fill();
        // Górna i lewa jasna faza kostki
        ctx.fillStyle = '#823f21';
        ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + kw, ky); ctx.lineTo(kx + kw - 2.6, ky + 2.6); ctx.lineTo(kx + 2.6, ky + 2.6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#6e3218';
        ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + 2.6, ky + 2.6); ctx.lineTo(kx + 2.6, ky + kh - 2.6); ctx.lineTo(kx, ky + kh); ctx.closePath(); ctx.fill();
        // Dolna ciemna faza
        ctx.fillStyle = '#331206';
        ctx.beginPath(); ctx.moveTo(kx, ky + kh); ctx.lineTo(kx + 2.6, ky + kh - 2.6); ctx.lineTo(kx + kw - 2.6, ky + kh - 2.6); ctx.lineTo(kx + kw, ky + kh); ctx.closePath(); ctx.fill();
      }
    }

    // Pognieciona aluminiowa folia sreberka wystająca spod owijki
    const foilG = ctx.createLinearGradient(64, 26, 78, 94);
    foilG.addColorStop(0, '#f8fafc'); foilG.addColorStop(0.45, '#94a3b8'); foilG.addColorStop(0.75, '#e2e8f0'); foilG.addColorStop(1, '#64748b');
    ctx.fillStyle = foilG;
    ctx.beginPath();
    ctx.moveTo(64, 25); ctx.lineTo(76, 26); ctx.lineTo(72, 42); ctx.lineTo(78, 56);
    ctx.lineTo(71, 74); ctx.lineTo(76, 94); ctx.lineTo(64, 95); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.45)'; ctx.lineWidth = 0.9; ctx.stroke();

    // Fioletowo-złota papierowa owijka tabliczki (lewe 2/3)
    const wrapG = ctx.createLinearGradient(13, 25, 70, 95);
    wrapG.addColorStop(0, shadeHex(c1, 0.25)); wrapG.addColorStop(0.55, c1); wrapG.addColorStop(1, c3);
    ctx.fillStyle = wrapG;
    rRect(ctx, 13, 25, 58, 70, 4); ctx.fill();

    ctx.save();
    rRect(ctx, 13, 25, 58, 70, 4); ctx.clip();
    // Złote paski eleganckiej tabliczki
    ctx.fillStyle = '#fde047'; ctx.fillRect(13, 30, 58, 2); ctx.fillRect(13, 88, 58, 2);
    // Biała fala mleka
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath(); ctx.moveTo(13, 72); ctx.quadraticCurveTo(42, 62, 71, 74); ctx.lineTo(71, 95); ctx.lineTo(13, 95); ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#ffffff'; ctx.font = 'italic 900 12px "Space Grotesk", serif'; ctx.textAlign = 'center';
    ctx.fillText('ALPEJSKA', 42, 53);
    ctx.fillStyle = c2; ctx.font = '800 7.2px Inter, sans-serif';
    ctx.fillText('MLECZNA', 42, 64.5);
    ctx.fillStyle = '#fde047'; ctx.font = '800 7.5px monospace';
    ctx.fillText('100g', 42, 81);
    drawGlossSweep(ctx, 13, 25, 58, 70, 0.24);
    ctx.restore();

    ctx.strokeStyle = 'rgba(30, 10, 48, 0.68)'; ctx.lineWidth = 1.25;
    rRect(ctx, 13, 25, 58, 70, 4); ctx.stroke();
  };

  // --- 26. CYGARETKI WANILIOWE 18+ (LAKIEROWANA KASETKA PREMIUM ZE ZŁOTYM TŁOCZENIEM) ---
  SHAPE_DRAWERS.cigarillo = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    const x = 24, y = 14, w = 68, h = 94, dx = 6;
    drawContactShadow(ctx, 61, 109, 39, 6, 0.40);

    // Złocony bok metalowej puszki/kasetki 2.5D
    ctx.fillStyle = '#a16207';
    ctx.beginPath(); ctx.moveTo(x + w, y + 3); ctx.lineTo(x + w + dx, y + 6); ctx.lineTo(x + w + dx, y + h - 2); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();

    // Ciemnomahoniowy lakierowany front
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, shadeHex(c1, 0.18)); g.addColorStop(0.5, c1); g.addColorStop(1, '#1e0b02');
    ctx.fillStyle = g;
    rRect(ctx, x, y, w, h, 5); ctx.fill();

    ctx.save();
    rRect(ctx, x, y, w, h, 5); ctx.clip();

    // Podwójna złota ramka secesyjna
    ctx.strokeStyle = c2; ctx.lineWidth = 1.8; rRect(ctx, x + 4.5, y + 4.5, w - 9, h - 9, 3); ctx.stroke();
    ctx.strokeStyle = 'rgba(253,224,71,0.5)'; ctx.lineWidth = 0.7; rRect(ctx, x + 7.5, y + 7.5, w - 15, h - 15, 2); ctx.stroke();

    // Złoty medalion królewski u góry
    const medG = ctx.createRadialGradient(x + w * 0.5 - 2, y + 21, 1, x + w * 0.5, y + 23, 12);
    medG.addColorStop(0, '#fef9c3'); medG.addColorStop(0.55, '#eab308'); medG.addColorStop(1, '#854d0e');
    ctx.fillStyle = medG;
    ctx.beginPath(); ctx.arc(x + w * 0.5, y + 23, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#451a03'; ctx.font = '900 8px "Space Grotesk", serif'; ctx.textAlign = 'center';
    ctx.fillText('MC', x + w * 0.5, y + 26);

    ctx.fillStyle = '#fef08a'; ctx.font = '900 9px "Space Grotesk", serif';
    ctx.fillText('HAVANA', x + w * 0.5, y + 46);
    ctx.fillStyle = '#fde68a'; ctx.font = '700 6.8px Inter, sans-serif';
    ctx.fillText('VANILLA GOLD', x + w * 0.5, y + 55.5);

    // Ramka ostrzegawcza 18+
    ctx.fillStyle = '#fffbeb'; ctx.fillRect(x + 9, y + 66, w - 18, 19);
    ctx.strokeStyle = '#090d16'; ctx.lineWidth = 1.4; ctx.strokeRect(x + 9, y + 66, w - 18, 19);
    ctx.fillStyle = '#090d16'; ctx.font = '800 6px Inter, sans-serif';
    ctx.fillText('CYGARETKI 10 SZT.', x + w * 0.5, y + 74);
    ctx.fillStyle = '#dc2626'; ctx.font = '900 6.5px "Space Grotesk", sans-serif';
    ctx.fillText('TYLKO 18+', x + w * 0.5, y + 82);

    drawGlossSweep(ctx, x, y, w, h, 0.30);
    ctx.restore();

    ctx.strokeStyle = '#451a03'; ctx.lineWidth = 1.25;
    rRect(ctx, x, y, w, h, 5); ctx.stroke();
  };

  // --- 27. REKLAMÓWKA KIOSKOWA (PÓŁPRZEZROCZYSTA FOLIA HDPE Z FAŁDAMI I LOGO) ---
  SHAPE_DRAWERS.bag = function (ctx, p) {
    const c2 = p.col2;
    drawContactShadow(ctx, 60, 108, 34, 6, 0.30);

    const traceBag = () => {
      ctx.beginPath();
      ctx.moveTo(28, 36);
      ctx.lineTo(35, 13); ctx.lineTo(47, 13); ctx.lineTo(48, 33);
      ctx.quadraticCurveTo(60, 38, 72, 33);
      ctx.lineTo(73, 13); ctx.lineTo(85, 13); ctx.lineTo(92, 36);
      ctx.bezierCurveTo(95, 62, 93, 86, 89, 105);
      ctx.quadraticCurveTo(60, 109, 31, 105);
      ctx.bezierCurveTo(27, 86, 25, 62, 28, 36);
      ctx.closePath();
    };

    traceBag();
    const bg = ctx.createLinearGradient(26, 20, 94, 105);
    bg.addColorStop(0, '#f8fafc'); bg.addColorStop(0.45, '#e2e8f0'); bg.addColorStop(0.82, '#cbd5e1'); bg.addColorStop(1, '#94a3b8');
    ctx.fillStyle = bg; ctx.fill();

    ctx.save();
    traceBag(); ctx.clip();

    // Pionowe zakładki i załamania półmatowej folii
    ctx.fillStyle = 'rgba(15,23,42,0.08)';
    ctx.beginPath(); ctx.moveTo(35, 36); ctx.lineTo(41, 107); ctx.lineTo(31, 107); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(85, 36); ctx.lineTo(79, 107); ctx.lineTo(89, 107); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.48)';
    ctx.beginPath(); ctx.moveTo(43, 35); ctx.lineTo(47, 106); ctx.lineTo(52, 106); ctx.lineTo(48, 35); ctx.closePath(); ctx.fill();

    // Zielony nadruk KIOSK MECEPY z uśmiechniętym listkiem
    ctx.fillStyle = c2;
    ctx.beginPath(); ctx.arc(60, 68, 18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('KIOSK', 60, 67);
    ctx.fillStyle = '#fef08a'; ctx.font = '800 6.2px Inter, sans-serif';
    ctx.fillText('MECEPY', 60, 75.5);

    ctx.fillStyle = '#15803d'; ctx.font = '700 5.8px Inter, sans-serif';
    ctx.fillText('DZIĘKUJEMY ZA ZAKUPY!', 60, 96);
    ctx.restore();

    traceBag();
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.58)'; ctx.lineWidth = 1.15; ctx.stroke();
  };

  // --- 28. ZAPAŁKI PRL (2.5D PUDEŁKO Z CHROPOWATĄ DRASKĄ I WYSUNIĘTĄ SZUFLADKĄ) ---
  SHAPE_DRAWERS.matches = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 62, 92, 46, 7.5, 0.36);

    ctx.save();
    ctx.translate(56, 61);
    ctx.rotate(-0.07);

    // Lekko wysunięta prawa szufladka z drewna z widocznymi łebkami zapałek!
    ctx.fillStyle = '#d6b385';
    rRect(ctx, 18, -18, 28, 36, 2); ctx.fill();
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#5c3415'; ctx.fillRect(20, -15, 22, 30);

    for (let m = 0; m < 4; m++) {
      const my = -10.5 + m * 7;
      ctx.fillStyle = '#f3d5a5'; ctx.fillRect(20, my - 1.5, 15, 3);
      const hdG = ctx.createRadialGradient(36, my - 0.6, 0.5, 36.5, my, 3.2);
      hdG.addColorStop(0, '#f87171'); hdG.addColorStop(0.55, '#b91c1c'); hdG.addColorStop(1, '#450a0a');
      ctx.fillStyle = hdG;
      ctx.beginPath(); ctx.ellipse(36.5, my, 3.4, 2.3, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Dolna boczna ściana z brązową chropowatą draską fosforową
    ctx.fillStyle = '#5c2810';
    ctx.fillRect(-38, 18, 66, 9);
    ctx.fillStyle = '#3b1608';
    for (let dx = -35; dx < 26; dx += 4) ctx.fillRect(dx, 20, 2, 5);
    ctx.strokeStyle = '#291005'; ctx.lineWidth = 0.9; ctx.strokeRect(-38, 18, 66, 9);

    // Górna kremowa etykieta retro PRL (styl Zapałki Czechowice)
    const topG = ctx.createLinearGradient(-38, -22, 28, 18);
    topG.addColorStop(0, '#fffbeb'); topG.addColorStop(0.6, c1); topG.addColorStop(1, '#eab308');
    ctx.fillStyle = topG;
    rRect(ctx, -38, -22, 66, 40, 2.5); ctx.fill();

    // Czerwony ornament i kółko z płomieniem
    ctx.strokeStyle = c2; ctx.lineWidth = 1.6;
    rRect(ctx, -34, -18, 58, 32, 1.5); ctx.stroke();
    ctx.fillStyle = c2;
    ctx.beginPath(); ctx.arc(-18, -2, 10.5, 0, Math.PI * 2); ctx.fill();
    // Żółty płomyczek
    ctx.fillStyle = '#fef08a';
    ctx.beginPath(); ctx.moveTo(-18, -9); ctx.quadraticCurveTo(-13, -1, -18, 4); ctx.quadraticCurveTo(-23, -1, -18, -9); ctx.fill();

    ctx.fillStyle = '#450a0a'; ctx.font = '900 9px "Space Grotesk", serif'; ctx.textAlign = 'left';
    ctx.fillText('ZAPAŁKI', -4, -3.5);
    ctx.fillStyle = c3; ctx.font = '800 6px monospace';
    ctx.fillText('KLASYK PRL', -4, 6);
    ctx.fillStyle = '#78350f'; ctx.font = '700 5.2px monospace';
    ctx.fillText('40 SZT.', -4, 12.5);

    ctx.strokeStyle = 'rgba(69,26,3,0.65)'; ctx.lineWidth = 1.2;
    rRect(ctx, -38, -22, 66, 40, 2.5); ctx.stroke();
    ctx.restore();
  };

  // --- 29. ZGRZEWKA WODY 6× (FOLIA TERMOKURCZLIWA, UCHWYT, 6 BUTELEK W 2 RZĘDACH) ---
  SHAPE_DRAWERS.water_pack = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 109, 49, 7, 0.40);

    // Tylny rząd 3 butelek (lekko wyżej i ciemniej — efekt 2.5D głębi!)
    for (let i = 0; i < 3; i++) {
      const bx = 22 + i * 26;
      ctx.fillStyle = shadeHex(c3, -0.2); rRect(ctx, bx + 6, 15, 10, 6, 1.5); ctx.fill();
      ctx.fillStyle = hexToRgba(c3, 0.68); rRect(ctx, bx, 21, 22, 68, 5); ctx.fill();
    }

    // Przedni rząd 3 wyrazistych butelek z nakrętkami i etykietami
    for (let i = 0; i < 3; i++) {
      const bx = 18 + i * 28.5;
      // Nakrętka
      ctx.fillStyle = drawMetallicSheenVertical(ctx, bx + 7.5, 19, 11, 6, '#38bdf8', '#0369a1', 0.45);
      rRect(ctx, bx + 7.5, 19, 11, 6, 1.8); ctx.fill();
      // Korpus butelki
      const btG = ctx.createLinearGradient(bx, 26, bx + 26, 26);
      btG.addColorStop(0, '#0369a1'); btG.addColorStop(0.28, '#bae6fd'); btG.addColorStop(0.62, c1); btG.addColorStop(1, c3);
      ctx.fillStyle = btG;
      rRect(ctx, bx, 25, 26, 79, 6); ctx.fill();
      ctx.strokeStyle = 'rgba(12, 74, 110, 0.65)'; ctx.lineWidth = 0.9; ctx.stroke();
      // Etykieta na każdej butelce
      ctx.fillStyle = c2; ctx.fillRect(bx + 1, 52, 24, 20);
      ctx.fillStyle = '#0284c7'; ctx.fillRect(bx + 1, 52, 24, 3.5);
      ctx.fillStyle = '#0c4a6e'; ctx.font = '800 6px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('H2O', bx + 13, 65.5);
      // Refleks pionowy
      ctx.fillStyle = 'rgba(255,255,255,0.42)'; ctx.fillRect(bx + 3.5, 28, 3.5, 72);
    }

    // Przezroczysta folia termokurczliwa opinająca całą zgrzewkę
    const shrinkG = ctx.createLinearGradient(14, 24, 106, 106);
    shrinkG.addColorStop(0, 'rgba(255,255,255,0.34)');
    shrinkG.addColorStop(0.35, 'rgba(186,230,253,0.10)');
    shrinkG.addColorStop(0.75, 'rgba(255,255,255,0.16)');
    shrinkG.addColorStop(1, 'rgba(14,116,144,0.22)');
    ctx.fillStyle = shrinkG;
    rRect(ctx, 14, 24, 92, 82, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(224,242,254,0.72)'; ctx.lineWidth = 1.4; ctx.stroke();

    // Niebieska taśma-rączka do noszenia zgrzewki u góry
    ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 4.2;
    ctx.beginPath(); ctx.moveTo(32, 24); ctx.quadraticCurveTo(60, 8, 88, 24); ctx.stroke();
    ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(34, 23); ctx.quadraticCurveTo(60, 9.5, 86, 23); ctx.stroke();

    // Centralna naklejka zbiorcza 6 × 1.5L
    ctx.fillStyle = 'rgba(12, 74, 110, 0.90)';
    rRect(ctx, 33, 78, 54, 18, 4); ctx.fill();
    ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 9.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('6 × 1.5L', 60, 90.5);

    drawGlossSweep(ctx, 14, 24, 92, 82, 0.25);
  };
  // === KONIEC SEGMENTU 3/5 — WKLEJ SEGMENT 4/5 BEZPOŚREDNIO PONIŻEJ ===
   // --- 30. KLEJ BŁYSKAWICZNY (BLISTER Z ALUMINIOWĄ TUBKĄ, ZGRZEWEM I DYSZĄ IGŁOWĄ) ---
  SHAPE_DRAWERS.glue = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 111, 39, 5.5, 0.36);

    // Karta blistra w żółto-czerwonym motywie ostrzegawczym
    const cardG = ctx.createLinearGradient(18, 9, 102, 109);
    cardG.addColorStop(0, '#fef08a'); cardG.addColorStop(0.55, c1); cardG.addColorStop(1, '#ca8a04');
    ctx.fillStyle = cardG;
    rRect(ctx, 18, 9, 84, 100, 6); ctx.fill();

    ctx.save();
    rRect(ctx, 18, 9, 84, 100, 6); ctx.clip();

    // Czerwona belka górna z wycięciem euro-zawieszki
    const headG = ctx.createLinearGradient(18, 9, 102, 34);
    headG.addColorStop(0, '#ef4444'); headG.addColorStop(1, '#991b1b');
    ctx.fillStyle = headG; ctx.fillRect(18, 9, 84, 26);

    ctx.fillStyle = 'rgba(9,13,22,0.85)';
    rRect(ctx, 49, 12.5, 22, 5.5, 2.7); ctx.fill();

    ctx.fillStyle = '#fef08a'; ctx.font = '900 9px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('SUPER KLEJ', 60, 29.5);

    // Ukośne paski przemysłowe na dole karty
    ctx.fillStyle = 'rgba(15,23,42,0.85)'; ctx.fillRect(18, 94, 84, 15);
    ctx.fillStyle = '#fef08a'; ctx.font = '800 6.2px monospace';
    ctx.fillText('3g · KLEI W 3 SEKUNDY!', 60, 103.5);

    // Cień pod tubką
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(62, 68, 15, 28, 0.14, 0, Math.PI * 2); ctx.fill();

    // Aluminiowa tubka kleju pod lekkim kątem (w środku kopuły blistra)
    ctx.save();
    ctx.translate(60, 65);
    ctx.rotate(0.14);

    // Czerwona zakrętka z precyzyjną dyszą igłową
    ctx.fillStyle = drawMetallicSheenVertical(ctx, -5, -31, 10, 13, '#ef4444', '#7f1d1d', 0.4);
    ctx.beginPath(); ctx.moveTo(-2, -31); ctx.lineTo(2, -31); ctx.lineTo(5, -18); ctx.lineTo(-5, -18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0f172a'; rRect(ctx, -5.5, -19, 11, 4, 1); ctx.fill();

    // Metaliczny korpus tubki (trapez z fałdami aluminium)
    const tubG = drawMetallicSheenVertical(ctx, -12, -15, 24, 40, '#e2e8f0', '#64748b', 0.55);
    ctx.fillStyle = tubG;
    ctx.beginPath();
    ctx.moveTo(-7, -15); ctx.lineTo(7, -15); ctx.lineTo(12, 23); ctx.lineTo(-12, 23);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.52)'; ctx.lineWidth = 0.9; ctx.stroke();

    // Nadruk na tubce
    ctx.fillStyle = c2; ctx.fillRect(-8.5, -5, 17, 13);
    ctx.fillStyle = '#fef08a'; ctx.font = '900 6px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('CYANO', 0, 3.5);

    // Karbowany, zawinięty spód aluminiowej tubki
    ctx.fillStyle = '#94a3b8'; rRect(ctx, -12.5, 22, 25, 4.5, 1); ctx.fill();
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 0.7;
    for (let cx = -10; cx <= 10; cx += 3.5) {
      ctx.beginPath(); ctx.moveTo(cx, 22); ctx.lineTo(cx, 26.5); ctx.stroke();
    }
    ctx.restore();

    // Przezroczysta profilowana kopuła blistra
    const domeG = ctx.createLinearGradient(34, 34, 86, 92);
    domeG.addColorStop(0, 'rgba(255,255,255,0.34)');
    domeG.addColorStop(0.42, 'rgba(255,255,255,0.06)');
    domeG.addColorStop(1, 'rgba(255,255,255,0.22)');
    ctx.fillStyle = domeG;
    rRect(ctx, 36, 36, 48, 56, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.1; ctx.stroke();
    drawGlossSweep(ctx, 36, 36, 48, 56, 0.28);
    ctx.restore();

    ctx.strokeStyle = 'rgba(69,26,3,0.62)'; ctx.lineWidth = 1.2;
    rRect(ctx, 18, 9, 84, 100, 6); ctx.stroke();
  };

  // --- 31. YERBA MATE W PUSZCE (BOTANICZNY DESIGN, LIŚCIE OSTROKRZEWU, ROSA) ---
  SHAPE_DRAWERS.yerba = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 109, 31, 6, 0.40);

    // Dolna fazowana stopka aluminiowa
    ctx.fillStyle = drawMetallicSheenVertical(ctx, 35, 101, 50, 8, '#cbd5e1', '#475569', 0.45);
    ctx.beginPath(); ctx.moveTo(32, 101); ctx.lineTo(88, 101); ctx.lineTo(83, 109); ctx.lineTo(37, 109); ctx.closePath(); ctx.fill();

    // Główny korpus puszki w głębokiej zieleni matowo-metalicznej
    ctx.fillStyle = drawMetallicSheenVertical(ctx, 32, 22, 56, 81, c1, c3, 0.32);
    rRect(ctx, 32, 22, 56, 81, 4); ctx.fill();

    ctx.save();
    rRect(ctx, 32, 22, 56, 81, 4); ctx.clip();

    // Subtelny etniczny pas wzoru południowoamerykańskiego u góry i u dołu
    ctx.fillStyle = '#052e16';
    ctx.fillRect(32, 22, 56, 9);
    ctx.fillRect(32, 93, 56, 10);
    ctx.strokeStyle = c2; ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let x = 32; x <= 88; x += 7) {
      ctx.moveTo(x, 29); ctx.lineTo(x + 3.5, 24); ctx.lineTo(x + 7, 29);
    }
    ctx.stroke();

    // Promieniste słońce za liśćmi ostrokrzewu
    const sunG = ctx.createRadialGradient(60, 51, 3, 60, 51, 24);
    sunG.addColorStop(0, 'rgba(254,240,138,0.85)');
    sunG.addColorStop(0.55, 'rgba(134,239,172,0.28)');
    sunG.addColorStop(1, 'rgba(21,128,61,0)');
    ctx.fillStyle = sunG;
    ctx.beginPath(); ctx.arc(60, 51, 24, 0, Math.PI * 2); ctx.fill();

    // Trzy realistyczne liście ostrokrzewu paragwajskiego (Ilex paraguariensis)
    const leaves = [[-10, 55, -0.58, 0.85], [10, 55, 0.58, 0.85], [0, 49, 0, 1.05]];
    leaves.forEach(([ox, ly, rot, sc]) => {
      ctx.save(); ctx.translate(60 + ox, ly); ctx.rotate(rot); ctx.scale(sc, sc);
      const lg = ctx.createLinearGradient(-8, -14, 8, 12);
      lg.addColorStop(0, '#bbf7d0'); lg.addColorStop(0.45, '#4ade80'); lg.addColorStop(1, '#14532d');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(0, -14); ctx.quadraticCurveTo(10, -3, 0, 12); ctx.quadraticCurveTo(-10, -3, 0, -14);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#052e16'; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.strokeStyle = '#fef9c3'; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(0, 10); ctx.stroke();
      ctx.restore();
    });

    // Ciemna tarcza typografii
    ctx.fillStyle = 'rgba(5, 46, 22, 0.90)';
    rRect(ctx, 36, 68, 48, 21, 4); ctx.fill();
    ctx.strokeStyle = c2; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = c2; ctx.font = '900 10.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('YERBA', 60, 79);
    ctx.fillStyle = '#bbf7d0'; ctx.font = '800 6px monospace';
    ctx.fillText('NATURAL MATE', 60, 86.5);

    ctx.fillStyle = '#fef08a'; ctx.font = '700 5.6px monospace';
    ctx.fillText('BEZ CUKRU · 330ml', 60, 99.5);

    // Cylindryczny połysk metaliczny
    const wrapG = ctx.createLinearGradient(32, 22, 88, 22);
    wrapG.addColorStop(0, 'rgba(0,0,0,0.34)');
    wrapG.addColorStop(0.24, 'rgba(255,255,255,0.30)');
    wrapG.addColorStop(0.38, 'rgba(255,255,255,0.03)');
    wrapG.addColorStop(0.86, 'rgba(0,0,0,0.12)');
    wrapG.addColorStop(1, 'rgba(0,0,0,0.38)');
    ctx.fillStyle = wrapG; ctx.fillRect(32, 22, 56, 81);
    ctx.restore();

    // Górny kołnierz i wieczko puszki
    ctx.fillStyle = drawMetallicSheenVertical(ctx, 35, 14, 50, 9, '#e2e8f0', '#64748b', 0.55);
    ctx.beginPath(); ctx.moveTo(37, 14); ctx.lineTo(83, 14); ctx.lineTo(88, 22); ctx.lineTo(32, 22); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.5)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.ellipse(60, 14.5, 23, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 0.9; ctx.stroke();

    ctx.strokeStyle = 'rgba(5,46,22,0.68)'; ctx.lineWidth = 1.2;
    rRect(ctx, 32, 22, 56, 81, 4); ctx.stroke();
    drawDroplets(ctx, [[39, 36, 2.0], [79, 44, 2.2], [44, 82, 1.8], [76, 85, 1.6]]);
  };

  // --- 32. PĄCZEK Z LUKREM (PUSZYSTE CIASTO Z OBWÓDKĄ, MOKRY LUKIER, POSYPKA 3D) ---
  SHAPE_DRAWERS.donut = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 96, 44, 12, 0.36);

    // Pergaminowa podkładka cukiernicza z falowanym brzegiem pod pączkiem
    ctx.save();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.ellipse(60, 82, 47, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();

    // Puszysty korpus ciasta drożdżowego (ciemniejsza złota skórka + jasna obwódka smażenia!)
    const doughG = ctx.createRadialGradient(54, 48, 8, 60, 62, 44);
    doughG.addColorStop(0, '#fcd34d');
    doughG.addColorStop(0.55, c1);
    doughG.addColorStop(0.84, '#b45309');
    doughG.addColorStop(1, c3);
    ctx.fillStyle = doughG;
    ctx.beginPath(); ctx.ellipse(60, 64, 42, 30, 0, 0, Math.PI * 2); ctx.fill();

    // Charakterystyczna jasna kremowa obwódka smażenia po bokach pączka
    ctx.save();
    ctx.beginPath(); ctx.ellipse(60, 64, 42, 30, 0, 0, Math.PI * 2); ctx.clip();
    const beltG = ctx.createLinearGradient(18, 60, 18, 76);
    beltG.addColorStop(0, 'rgba(254,243,199,0)');
    beltG.addColorStop(0.45, 'rgba(254,243,199,0.58)');
    beltG.addColorStop(1, 'rgba(254,243,199,0)');
    ctx.fillStyle = beltG;
    ctx.fillRect(18, 61, 84, 15);
    ctx.restore();

    ctx.strokeStyle = 'rgba(120, 53, 15, 0.58)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(60, 64, 42, 30, 0, 0, Math.PI * 2); ctx.stroke();

    // Gęsty, falujący i spływający różowy lukier z połyskiem
    const traceGlaze = () => {
      ctx.beginPath();
      ctx.moveTo(22, 56);
      ctx.bezierCurveTo(22, 34, 98, 34, 98, 56);
      ctx.bezierCurveTo(98, 66, 90, 69, 86, 63);
      ctx.bezierCurveTo(82, 74, 72, 76, 68, 69);
      ctx.bezierCurveTo(64, 78, 54, 79, 50, 70);
      ctx.bezierCurveTo(44, 76, 35, 73, 33, 64);
      ctx.bezierCurveTo(27, 68, 22, 63, 22, 56);
      ctx.closePath();
    };

    // Cień pod spływającym lukrem
    ctx.save(); ctx.translate(0, 2.2); traceGlaze(); ctx.fillStyle = 'rgba(120,53,15,0.28)'; ctx.fill(); ctx.restore();

    traceGlaze();
    const glazeG = ctx.createRadialGradient(48, 42, 5, 60, 55, 42);
    glazeG.addColorStop(0, '#fbcfe8');
    glazeG.addColorStop(0.45, c2);
    glazeG.addColorStop(1, '#be185d');
    ctx.fillStyle = glazeG;
    ctx.fill();
    ctx.strokeStyle = 'rgba(157, 23, 77, 0.42)'; ctx.lineWidth = 0.9; ctx.stroke();

    // Wewnętrzne wgłębienie / dziurka donuta z cieniem i ciastem
    ctx.fillStyle = '#78350f';
    ctx.beginPath(); ctx.ellipse(60, 54, 12.5, 7.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.ellipse(60, 56.5, 9.5, 4.5, 0, 0, Math.PI * 2); ctx.fill();

    // Mokre bliki świetlne na lukrze
    ctx.strokeStyle = 'rgba(255,255,255,0.68)'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(60, 54, 27, Math.PI * 1.12, Math.PI * 1.44); ctx.stroke();
    ctx.beginPath(); ctx.arc(60, 54, 27, Math.PI * 1.62, Math.PI * 1.74); ctx.stroke();

    // Kolorowa posypka cukrowa 3D z mikocieniami
    const sprinkles = [
      [38, 49, 0.4, '#fde047'], [48, 41, -0.5, '#38bdf8'], [64, 39, 0.25, '#ffffff'],
      [77, 45, -0.3, '#4ade80'], [84, 56, 0.7, '#fef08a'], [75, 64, -0.6, '#38bdf8'],
      [43, 62, 0.55, '#ffffff'], [57, 68, -0.2, '#fde047'], [31, 56, -0.8, '#4ade80'],
      [69, 49, 0.9, '#fef08a'], [52, 46, 0.1, '#f43f5e']
    ];
    sprinkles.forEach(([sx, sy, rot, col]) => {
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(rot);
      ctx.fillStyle = 'rgba(131,24,67,0.34)'; rRect(ctx, -3.5, -0.6, 7, 2.8, 1.3); ctx.fill();
      ctx.fillStyle = col; rRect(ctx, -3.8, -1.5, 7, 2.6, 1.2); ctx.fill();
      ctx.restore();
    });
  };

  // --- 33. HOT-DOG Z ROLKI (PRZYRUMIENIONA BUŁKA, PARÓWKA Z GRILLA, SOSY, KIESZONKA) ---
  SHAPE_DRAWERS.hotdog = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 96, 46, 10, 0.36);

    ctx.save();
    ctx.translate(60, 62);
    ctx.rotate(-0.26);

    // Tylna krawędź chrupiącej bułki
    const bunBackG = ctx.createLinearGradient(0, -24, 0, -4);
    bunBackG.addColorStop(0, '#fcd34d'); bunBackG.addColorStop(0.6, c1); bunBackG.addColorStop(1, '#b45309');
    ctx.fillStyle = bunBackG;
    rRect(ctx, -44, -22, 88, 22, 11); ctx.fill();
    ctx.strokeStyle = 'rgba(120,53,15,0.6)'; ctx.lineWidth = 1; ctx.stroke();

    // Jasny, miękki przekrój wnętrza bułki
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(-40, -10, 80, 14);

    // Soczysta błyszcząca parówka wystająca z obu stron bułki + paski grilla!
    const sauG = ctx.createLinearGradient(0, -16, 0, 5);
    sauG.addColorStop(0, '#f87171'); sauG.addColorStop(0.28, c2);
    sauG.addColorStop(0.72, '#991b1b'); sauG.addColorStop(1, '#450a0a');
    ctx.fillStyle = sauG;
    rRect(ctx, -50, -15, 100, 18, 9); ctx.fill();

    ctx.save();
    rRect(ctx, -50, -15, 100, 18, 9); ctx.clip();
    // Ciemne skośne ślady z grilla rolkowego
    ctx.strokeStyle = 'rgba(69,10,10,0.45)'; ctx.lineWidth = 2.6;
    for (let gx = -38; gx <= 38; gx += 15) {
      ctx.beginPath(); ctx.moveTo(gx, -15); ctx.lineTo(gx + 6, 3); ctx.stroke();
    }
    // Błyszczący refleks skórki parówki
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    rRect(ctx, -45, -12, 90, 3.2, 1.5); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(69,10,10,0.62)'; ctx.lineWidth = 1; rRect(ctx, -50, -15, 100, 18, 9); ctx.stroke();

    // Przednia połówka bułki z ziarenkami sezamu
    const bunFrontG = ctx.createLinearGradient(0, -2, 0, 21);
    bunFrontG.addColorStop(0, '#fde68a'); bunFrontG.addColorStop(0.35, c1); bunFrontG.addColorStop(1, c3);
    ctx.fillStyle = bunFrontG;
    rRect(ctx, -44, -2, 88, 21, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(120,53,15,0.62)'; ctx.lineWidth = 1.1; ctx.stroke();

    // Podwójna fala sosów: gęsty ketchup + złota musztarda (z lekkim blikiem!)
    const drawSauce = (offsetX, col, hiCol) => {
      ctx.strokeStyle = 'rgba(69,10,10,0.28)'; ctx.lineWidth = 4.2;
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) {
        const sx = -36 + offsetX + i * 11;
        const sy = i % 2 === 0 ? -11 : -2;
        if (i === 0) ctx.moveTo(sx, sy + 1);
        else ctx.quadraticCurveTo(sx - 5.5, (i % 2 === 0 ? -1 : -12) + 1, sx, sy + 1);
      }
      ctx.stroke();

      ctx.strokeStyle = col; ctx.lineWidth = 3.6;
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) {
        const sx = -36 + offsetX + i * 11;
        const sy = i % 2 === 0 ? -11 : -2;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.quadraticCurveTo(sx - 5.5, i % 2 === 0 ? -1 : -12, sx, sy);
      }
      ctx.stroke();

      ctx.strokeStyle = hiCol; ctx.lineWidth = 0.9;
      ctx.stroke();
    };
    drawSauce(-2, '#b91c1c', 'rgba(254,202,202,0.55)');
    drawSauce(3, '#eab308', 'rgba(254,249,195,0.75)');

    // Papierowa kieszonka kioskowa owijająca lewą połowę hot-doga
    const slG = ctx.createLinearGradient(-48, -6, 12, 26);
    slG.addColorStop(0, '#ffffff'); slG.addColorStop(0.65, '#f1f5f9'); slG.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = slG;
    ctx.beginPath();
    ctx.moveTo(-48, 2); ctx.lineTo(8, 2); ctx.lineTo(14, 24); ctx.lineTo(-42, 24);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#dc2626'; ctx.fillRect(-45, 7, 54, 3);
    ctx.fillStyle = '#0f172a'; ctx.font = '900 7.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('HOT-DOG', -17, 19.5);

    ctx.restore();
  };

  // --- 34. KABEL USB-C 1M (OPLOT NYLONOWY, ZWIJANY Z RZEPEM, ALUMINIOWE WTYCZKI) ---
  SHAPE_DRAWERS.cable = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 102, 42, 7.5, 0.36);

    // Dwie pętle grubego kabla w czarno-niebieskim oplocie nylonowym
    const drawLoop = (cx, cy, rx, ry, lw) => {
      ctx.strokeStyle = '#020617'; ctx.lineWidth = lw + 2;
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = c1; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      // Faktura skośnego oplotu (przerywana jasna nitka)
      ctx.save();
      ctx.setLineDash([2.5, 3.5]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)'; ctx.lineWidth = lw * 0.55;
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    };
    drawLoop(60, 72, 36, 22, 6.2);
    drawLoop(60, 68, 30, 17, 5.8);

    // Rzep organizacyjny spinający pętlę u dołu
    ctx.fillStyle = '#0369a1'; rRect(ctx, 48, 82, 24, 15, 3); ctx.fill();
    ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 6.8px "Space Grotesk", monospace'; ctx.textAlign = 'center';
    ctx.fillText('1.0m', 60, 92);

    // Dwie końcówki wychodzące ku górze z aluminiowymi wtyczkami USB-C
    [-1, 1].forEach((side) => {
      const wx = 60 + side * 20;
      // Odcinek przewodu + gumowa odgiętka
      ctx.strokeStyle = c1; ctx.lineWidth = 5.4;
      ctx.beginPath(); ctx.moveTo(wx, 52); ctx.lineTo(wx, 42); ctx.stroke();
      ctx.fillStyle = c3;
      rRect(ctx, wx - 4.5, 39, 9, 8, 2); ctx.fill();
      ctx.strokeStyle = 'rgba(15,23,42,0.7)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(wx - 4.5, 42); ctx.lineTo(wx + 4.5, 42); ctx.moveTo(wx - 4.5, 45); ctx.lineTo(wx + 4.5, 45); ctx.stroke();

      // Metalowa obudowa wtyczki z niebieskim pierścieniem
      ctx.fillStyle = drawMetallicSheenVertical(ctx, wx - 7, 21, 14, 19, '#334155', '#0f172a', 0.48);
      rRect(ctx, wx - 7, 21, 14, 19, 2.5); ctx.fill();
      ctx.fillStyle = c2; ctx.fillRect(wx - 7, 34, 14, 2.4);
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 1; rRect(ctx, wx - 7, 21, 14, 19, 2.5); ctx.stroke();

      // Stalowe złącze USB-C ze złotymi pinami
      ctx.fillStyle = drawMetallicSheenVertical(ctx, wx - 4.5, 11, 9, 11, '#e2e8f0', '#64748b', 0.6);
      rRect(ctx, wx - 4.5, 11, 9, 11, 2); ctx.fill();
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.fillStyle = '#090d16'; rRect(ctx, wx - 2.5, 12.5, 5, 2.2, 1); ctx.fill();
    });

    // Znak szybkiego ładowania PD 60W na środku pętli
    ctx.fillStyle = 'rgba(15,23,42,0.88)';
    rRect(ctx, 37, 57, 46, 17, 4); ctx.fill();
    ctx.strokeStyle = c2; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#e0f2fe'; ctx.font = '900 8px "Space Grotesk", monospace'; ctx.textAlign = 'center';
    ctx.fillText('USB-C PD', 60, 68.5);
  };

  // --- 35. MINI POWERBANK 5000 (SZCZOTKOWANE ALUMINIUM 2.5D, PORTY, 4 DIODY LED) ---
  SHAPE_DRAWERS.powerbank = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 62, 110, 38, 6, 0.42);

    // Prawa krawędź 2.5D z przyciskiem zasilania
    ctx.fillStyle = '#090d16';
    rRect(ctx, 32, 15, 64, 92, 11); ctx.fill();
    ctx.fillStyle = '#64748b'; rRect(ctx, 94.5, 34, 3, 14, 1.2); ctx.fill();

    // Główny korpus ze szczotkowanego ciemnego aluminium
    const bodyG = drawMetallicSheenVertical(ctx, 26, 14, 64, 92, c1, c3, 0.34);
    ctx.fillStyle = bodyG;
    rRect(ctx, 26, 14, 64, 92, 11); ctx.fill();

    ctx.save();
    rRect(ctx, 26, 14, 64, 92, 11); ctx.clip();

    // Mikro-szczotkowanie poziome aluminium
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let y = 16; y < 104; y += 2.2) ctx.fillRect(26, y, 64, 0.8);

    // Górny panel portów (ciemna wstawka z USB-A i USB-C)
    ctx.fillStyle = '#020617'; ctx.fillRect(26, 14, 64, 17);
    ctx.fillStyle = '#334155'; rRect(ctx, 35, 19, 18, 7, 1.5); ctx.fill();
    ctx.fillStyle = '#0284c7'; ctx.fillRect(37, 21.5, 14, 2.5); // niebieski język USB 3.0
    ctx.fillStyle = '#334155'; rRect(ctx, 62, 19.5, 13, 6, 3); ctx.fill();
    ctx.fillStyle = '#090d16'; rRect(ctx, 64, 21.2, 9, 2.6, 1.2); ctx.fill();

    // 4 świecące zielone diody LED poziomu naładowania (z poświatą)
    for (let i = 0; i < 4; i++) {
      const lx = 41 + i * 11.5, ly = 42;
      const g = ctx.createRadialGradient(lx, ly, 0.4, lx, ly, 5.5);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.38, c2); g.addColorStop(1, 'rgba(74,222,128,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, ly, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#dcfce7'; ctx.beginPath(); ctx.arc(lx, ly, 1.8, 0, Math.PI * 2); ctx.fill();
    }

    // Satynowy symbol błyskawicy i pojemność grawerowana laserowo
    const boltG = ctx.createLinearGradient(50, 52, 66, 82);
    boltG.addColorStop(0, '#bbf7d0'); boltG.addColorStop(1, '#16a34a');
    ctx.fillStyle = boltG;
    ctx.beginPath();
    ctx.moveTo(61, 52); ctx.lineTo(50, 68); ctx.lineTo(58, 68); ctx.lineTo(54, 82);
    ctx.lineTo(66, 64); ctx.lineTo(58.5, 64); ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#cbd5e1'; ctx.font = '800 8.5px "Space Grotesk", monospace'; ctx.textAlign = 'center';
    ctx.fillText('5000 mAh', 58, 95);
    ctx.fillStyle = '#64748b'; ctx.font = '700 5.6px monospace';
    ctx.fillText('FAST CHARGE 20W', 58, 102);

    drawGlossSweep(ctx, 26, 14, 64, 92, 0.18);
    ctx.restore();

    // Fazowany srebrny rant obudowy
    ctx.strokeStyle = 'rgba(203,213,225,0.45)'; ctx.lineWidth = 1.25;
    rRect(ctx, 26, 14, 64, 92, 11); ctx.stroke();
  };

  // --- 36. SŁUCHAWKI DOUSZNE (PUDEŁKO Z SZYBKĄ, ERGONOMICZNE DOKANAŁÓWKI + JACK) ---
  SHAPE_DRAWERS.earbuds = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 109, 44, 6, 0.38);

    // Eleganckie ciemne pudełko audio 2.5D
    ctx.fillStyle = '#090d16'; rRect(ctx, 19, 13, 86, 94, 7); ctx.fill();
    const boxG = ctx.createLinearGradient(15, 11, 101, 105);
    boxG.addColorStop(0, '#1e293b'); boxG.addColorStop(0.55, '#0f172a'); boxG.addColorStop(1, '#020617');
    ctx.fillStyle = boxG;
    rRect(ctx, 15, 11, 86, 94, 7); ctx.fill();

    ctx.save();
    rRect(ctx, 15, 11, 86, 94, 7); ctx.clip();

    // Niebieski pas akcentowy u góry
    ctx.fillStyle = c2; ctx.fillRect(15, 11, 86, 15);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('BASS PRO · AUDIO', 58, 21.5);

    // Wewnętrzne wyprofilowane okienko ekspozycyjne
    const winG = ctx.createLinearGradient(23, 30, 93, 84);
    winG.addColorStop(0, '#334155'); winG.addColorStop(1, '#0f172a');
    ctx.fillStyle = winG; rRect(ctx, 23, 30, 70, 54, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(148,163,184,0.35)'; ctx.lineWidth = 1; ctx.stroke();

    // Zwijany biały przewód ze złotym wtykiem mini-jack 3.5mm u dołu okienka
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(41, 66); ctx.bezierCurveTo(41, 80, 58, 80, 58, 72);
    ctx.moveTo(75, 66); ctx.bezierCurveTo(75, 80, 58, 80, 58, 72);
    ctx.stroke();

    // Dwie dokanałowe słuchawki (korpus perłowy + niebieska silikonowa gumka + metalowy pierścień)
    [-1, 1].forEach((side) => {
      const ex = 58 + side * 17, ey = 48;
      // Nóżka z pilotem
      ctx.fillStyle = '#e2e8f0'; rRect(ctx, ex - 2.6, ey + 2, 5.2, 18, 2.5); ctx.fill();
      // Główny korpus słuchawki
      const earG = ctx.createRadialGradient(ex - 2, ey - 2, 1, ex, ey, 9);
      earG.addColorStop(0, '#ffffff'); earG.addColorStop(0.65, c1); earG.addColorStop(1, '#94a3b8');
      ctx.fillStyle = earG;
      ctx.beginPath(); ctx.arc(ex, ey, 8.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = c3; ctx.lineWidth = 0.8; ctx.stroke();
      // Silikonowa nakładka dokanałowa skierowana do środka
      ctx.fillStyle = c2;
      ctx.beginPath(); ctx.ellipse(ex - side * 7.5, ey, 4.2, 6, 0, 0, Math.PI * 2); ctx.fill();
      // Srebrny detal
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(ex + side * 2, ey, 2.4, 0, Math.PI * 2); ctx.fill();
    });

    // Złoty wtyk 3.5mm po środku na dole
    ctx.fillStyle = '#eab308'; rRect(ctx, 56.5, 59, 3, 9, 1); ctx.fill();
    ctx.fillStyle = '#94a3b8'; rRect(ctx, 55.5, 67, 5, 6, 1.5); ctx.fill();

    // Szybka akrylowa z refleksami
    drawGlossSweep(ctx, 23, 30, 70, 54, 0.34);

    ctx.fillStyle = '#cbd5e1'; ctx.font = '800 6.5px monospace'; ctx.textAlign = 'center';
    ctx.fillText('HI-RES · MIKROFON · 3.5mm', 58, 96.5);
    ctx.restore();

    ctx.strokeStyle = hexToRgba(c2, 0.65); ctx.lineWidth = 1.2;
    rRect(ctx, 15, 11, 86, 94, 7); ctx.stroke();
  };

  // --- 37. STARTER SIM 5G (KARTA 3W1 ZE ZŁOTYM CHIPEM STYKOWYM I FALAMI 5G) ---
  SHAPE_DRAWERS.simcard = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 109, 43, 6, 0.36);

    const cardG = ctx.createLinearGradient(17, 11, 103, 107);
    cardG.addColorStop(0, shadeHex(c1, 0.25)); cardG.addColorStop(0.55, c1); cardG.addColorStop(1, c3);
    ctx.fillStyle = cardG;
    rRect(ctx, 17, 11, 86, 96, 7); ctx.fill();

    ctx.save();
    rRect(ctx, 17, 11, 86, 96, 7); ctx.clip();

    // Neonowe fale zasięgu 5G w tle
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.24)'; ctx.lineWidth = 2;
    for (let r = 18; r <= 56; r += 12) {
      ctx.beginPath(); ctx.arc(96, 18, r, Math.PI * 0.5, Math.PI * 1.1); ctx.stroke();
    }

    // Duży napis 5G + pakiet GB
    ctx.fillStyle = c2; ctx.font = '900 20px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('5G', 24, 34);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 8.5px "Space Grotesk", sans-serif';
    ctx.fillText('STARTER', 54, 26);
    ctx.fillStyle = '#bbf7d0'; ctx.font = '800 7.5px monospace';
    ctx.fillText('50 GB FREE', 54, 35.5);

    // Wyłamywana biała karta SIM (format 3-w-1: Standard / Micro / Nano)
    const simX = 30, simY = 44, simW = 60, simH = 48;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(simX, simY); ctx.lineTo(simX + simW - 10, simY);
    ctx.lineTo(simX + simW, simY + 10); ctx.lineTo(simX + simW, simY + simH);
    ctx.lineTo(simX, simY + simH); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.stroke();

    // Linie perforacji wyłamywania Micro / Nano SIM
    ctx.strokeStyle = 'rgba(100,116,139,0.5)'; ctx.setLineDash([2.5, 2]); ctx.lineWidth = 0.8;
    rRect(ctx, simX + 8, simY + 7, simW - 16, simH - 14, 2); ctx.stroke();
    ctx.setLineDash([]);

    // Realistyczny złoty chip stykowy SIM (6 pól kontaktowych!)
    const chX = 45, chY = 55, chW = 30, chH = 26;
    const chG = ctx.createLinearGradient(chX, chY, chX + chW, chY + chH);
    chG.addColorStop(0, '#fef08a'); chG.addColorStop(0.5, '#eab308'); chG.addColorStop(1, '#a16207');
    ctx.fillStyle = chG;
    rRect(ctx, chX, chY, chW, chH, 4); ctx.fill();
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1.1; ctx.stroke();
    // Ścieżki izolacyjne chipa
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(chX + 10, chY); ctx.lineTo(chX + 10, chY + chH);
    ctx.moveTo(chX + 20, chY); ctx.lineTo(chX + 20, chY + chH);
    ctx.moveTo(chX, chY + 9); ctx.lineTo(chX + 10, chY + 9);
    ctx.moveTo(chX + 20, chY + 9); ctx.lineTo(chX + chW, chY + 9);
    ctx.moveTo(chX, chY + 17); ctx.lineTo(chX + 10, chY + 17);
    ctx.moveTo(chX + 20, chY + 17); ctx.lineTo(chX + chW, chY + 17);
    ctx.stroke();

    ctx.fillStyle = '#e9d5ff'; ctx.font = '800 6.2px monospace'; ctx.textAlign = 'center';
    ctx.fillText('MECEPY MOBILE · 3w1 SIM', 60, 101);
    drawGlossSweep(ctx, 17, 11, 86, 96, 0.24);
    ctx.restore();

    ctx.strokeStyle = 'rgba(46, 16, 101, 0.72)'; ctx.lineWidth = 1.2;
    rRect(ctx, 17, 11, 86, 96, 7); ctx.stroke();
  };

  // --- 38. TALIA KART KLASYCZNA (PUDEŁKO 2.5D + WYSUNIĘTY AS KARO Z INDEKSAMI) ---
  SHAPE_DRAWERS.cards = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2;
    drawContactShadow(ctx, 60, 109, 42, 6.5, 0.38);

    // Lekko wysunięty As Karo pod kątem z prawej strony
    ctx.save();
    ctx.translate(76, 56);
    ctx.rotate(0.18);
    ctx.fillStyle = '#ffffff'; rRect(ctx, -23, -38, 46, 76, 4.5); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.1; ctx.stroke();
    // Indeks A i karo w prawym górnym narożniku karty
    ctx.fillStyle = '#dc2626';
    ctx.font = '900 10px "Space Grotesk", serif'; ctx.textAlign = 'center';
    ctx.fillText('A', 15, -26);
    ctx.beginPath(); ctx.moveTo(15, -23); ctx.lineTo(18.5, -18.5); ctx.lineTo(15, -14); ctx.lineTo(11.5, -18.5); ctx.closePath(); ctx.fill();
    // Centralny symbol karo
    ctx.beginPath(); ctx.moveTo(4, -10); ctx.lineTo(13, 2); ctx.lineTo(4, 14); ctx.lineTo(-5, 2); ctx.closePath(); ctx.fill();
    ctx.restore();

    // Pudełko talii kart 2.5D po lewej
    const bx = 18, by = 18, bw = 64, bh = 88;
    ctx.fillStyle = '#450a0a';
    ctx.beginPath(); ctx.moveTo(bx + bw, by + 3); ctx.lineTo(bx + bw + 6, by + 6); ctx.lineTo(bx + bw + 6, by + bh - 2); ctx.lineTo(bx + bw, by + bh); ctx.closePath(); ctx.fill();

    const boxG = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    boxG.addColorStop(0, '#ef4444'); boxG.addColorStop(0.55, c1); boxG.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = boxG;
    rRect(ctx, bx, by, bw, bh, 5); ctx.fill();

    ctx.save();
    rRect(ctx, bx, by, bw, bh, 5); ctx.clip();

    // Klapka z półkolistym wcięciem na kciuk u góry pudełka
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(bx, by + 15); ctx.lineTo(bx + bw, by + 15); ctx.stroke();
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath(); ctx.arc(bx + bw * 0.5, by + 15, 6.5, 0, Math.PI); ctx.fill();

    // Ozdobna złoto-biała ramka z klasycznym wzorem rewersu
    ctx.fillStyle = c2; rRect(ctx, bx + 6, by + 21, bw - 12, bh - 28, 3); ctx.fill();
    ctx.strokeStyle = '#eab308'; ctx.lineWidth = 1.4; rRect(ctx, bx + 8.5, by + 23.5, bw - 17, bh - 33, 2); ctx.stroke();

    // Cztery kolory karciane wokół centralnego medalionu
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.moveTo(bx + bw * 0.5, by + 40); ctx.lineTo(bx + bw * 0.5 + 11, by + 54); ctx.lineTo(bx + bw * 0.5, by + 68); ctx.lineTo(bx + bw * 0.5 - 11, by + 54); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fef08a'; ctx.font = '900 10px "Space Grotesk", serif'; ctx.textAlign = 'center';
    ctx.fillText('55', bx + bw * 0.5, by + 57.5);
    ctx.fillStyle = '#0f172a'; ctx.font = '800 6px "Space Grotesk", sans-serif';
    ctx.fillText('POKER CLASSIC', bx + bw * 0.5, by + 79);

    drawGlossSweep(ctx, bx, by, bw, bh, 0.24);
    ctx.restore();

    ctx.strokeStyle = '#450a0a'; ctx.lineWidth = 1.2;
    rRect(ctx, bx, by, bw, bh, 5); ctx.stroke();
  };

  // --- 39. KASETA MAGNETOFONOWA C-60 (KORPUS UNITRA/STILON, 5 ŚRUBEK, TAŚMA I SZPULE) ---
  SHAPE_DRAWERS.cassette = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 99, 50, 7, 0.42);

    // Zewnętrzna czarna obudowa z tworzywa ABS z delikatnym sfazowaniem
    const bodyG = ctx.createLinearGradient(8, 24, 112, 94);
    bodyG.addColorStop(0, '#334155'); bodyG.addColorStop(0.25, c2); bodyG.addColorStop(1, '#09090b');
    ctx.fillStyle = bodyG;
    rRect(ctx, 8, 24, 104, 70, 5.5); ctx.fill();

    // Wewnętrzne wgłębienie etykiety
    ctx.fillStyle = '#fffbeb';
    rRect(ctx, 14, 29, 92, 43, 3); ctx.fill();

    ctx.save();
    rRect(ctx, 14, 29, 92, 43, 3); ctx.clip();

    // Kultowy pomarańczowo-złoty pas retro Unitra Stilon
    const labG = ctx.createLinearGradient(14, 29, 106, 52);
    labG.addColorStop(0, '#fb923c'); labG.addColorStop(0.55, c1); labG.addColorStop(1, '#d97706');
    ctx.fillStyle = labG; ctx.fillRect(14, 29, 92, 20);
    ctx.fillStyle = '#090d16'; ctx.fillRect(14, 49, 92, 2.5);

    // Linie do ręcznego opisu kasety + oznaczenie strony A i C-60
    ctx.strokeStyle = 'rgba(120,53,15,0.42)'; ctx.lineWidth = 0.75;
    ctx.beginPath(); ctx.moveTo(28, 35.5); ctx.lineTo(84, 35.5); ctx.moveTo(28, 41); ctx.lineTo(84, 41); ctx.stroke();

    ctx.fillStyle = '#090d16'; ctx.font = '900 8px "Space Grotesk", monospace'; ctx.textAlign = 'left';
    ctx.fillText('A', 18, 39.5);
    ctx.textAlign = 'right'; ctx.fillText('C-60', 102, 39.5);
    ctx.fillStyle = '#451a03'; ctx.font = '800 6.2px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('STILON · FERRO HI-FI', 60, 46.5);
    ctx.restore();

    // Przyciemniane środkowe okienko taśmy magnetycznej ze szpulami
    ctx.fillStyle = '#0f172a';
    rRect(ctx, 27, 50, 66, 20, 9.5); ctx.fill();
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.stroke();

    // Nawinięta brązowa taśma magnetyczna na lewej i prawej szpuli (asymetrycznie!)
    ctx.fillStyle = '#451a03';
    ctx.beginPath(); ctx.arc(41, 60, 12.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(79, 60, 9.5, 0, Math.PI * 2); ctx.fill();

    // Okienko wskaźnika ilości taśmy pośrodku
    ctx.fillStyle = 'rgba(226,232,240,0.16)';
    rRect(ctx, 51, 53.5, 18, 13, 2); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 0.7;
    for (let tx = 53; tx <= 67; tx += 3.5) {
      ctx.beginPath(); ctx.moveTo(tx, 54); ctx.lineTo(tx, 57.5); ctx.stroke();
    }

    // Dwie białe zębate szpule napędu (6 ząbków każda)
    [41, 79].forEach((rx) => {
      ctx.fillStyle = '#f1f5f9';
      ctx.beginPath(); ctx.arc(rx, 60, 6.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#090d16';
      ctx.beginPath(); ctx.arc(rx, 60, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f1f5f9';
      for (let t = 0; t < 6; t++) {
        const a = (t / 6) * Math.PI * 2;
        ctx.fillRect(rx + Math.cos(a) * 3.1 - 0.8, 60 + Math.sin(a) * 3.1 - 0.8, 1.6, 1.6);
      }
    });

    // Dolny wypukły trapez prowadzenia taśmy z otworami na rolki
    const trapG = ctx.createLinearGradient(24, 78, 24, 94);
    trapG.addColorStop(0, '#334155'); trapG.addColorStop(1, '#18181b');
    ctx.fillStyle = trapG;
    ctx.beginPath();
    ctx.moveTo(23, 94); ctx.lineTo(29, 78); ctx.lineTo(91, 78); ctx.lineTo(97, 94);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.stroke();

    // Otwory prowadzące w trapezie
    ctx.fillStyle = '#020617';
    [[37, 88, 2.8], [83, 88, 2.8], [49, 85, 2.0], [71, 85, 2.0]].forEach(([hx, hy, hr]) => {
      ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.fill();
    });

    // 5 mikro-śrubek krzyżakowych w narożnikach i u dołu
    [[13, 29], [107, 29], [13, 89], [107, 89], [60, 86]].forEach(([sx, sy]) => {
      ctx.fillStyle = '#94a3b8'; ctx.beginPath(); ctx.arc(sx, sy, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(sx - 1.2, sy); ctx.lineTo(sx + 1.2, sy); ctx.stroke();
    });

    ctx.strokeStyle = 'rgba(148,163,184,0.34)'; ctx.lineWidth = 1.1;
    rRect(ctx, 8, 24, 104, 70, 5.5); ctx.stroke();
  };
  // === KONIEC SEGMENTU 4/5 — WKLEJ SEGMENT 5/5 BEZPOŚREDNIO PONIŻEJ ===
   // --- 40. KOSTKA LOGICZNA 3×3 (IZOMETRYCZNA 3D Z FAZOWANYMI KAFELKAMI I POŁYSKIEM ABS) ---
  SHAPE_DRAWERS.cube = function (ctx, p) {
    drawContactShadow(ctx, 60, 108, 38, 7, 0.40);

    const cx = 60, cy = 60, s = 40;
    const vx = s * 0.866, vy = s * 0.48;

    // Wektory bazowe izometrii dla 3 ścian
    const topO = { x: cx, y: cy - s };
    const topU = { x: vx / 3, y: vy / 3 };
    const topV = { x: -vx / 3, y: vy / 3 };

    const leftO = { x: cx - vx, y: cy - s + vy };
    const leftU = { x: vx / 3, y: vy / 3 };
    const leftV = { x: 0, y: s / 3 };

    const rightO = { x: cx, y: cy };
    const rightU = { x: vx / 3, y: -vy / 3 };
    const rightV = { x: 0, y: s / 3 };

    // Czarna baza z zaokrąglonymi narożnikami z plastiku ABS
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.moveTo(cx, cy - s - 2);
    ctx.lineTo(cx + vx + 2, cy - s + vy - 1);
    ctx.lineTo(cx + vx + 2, cy + vy + 1);
    ctx.lineTo(cx, cy + s + 2);
    ctx.lineTo(cx - vx - 2, cy + vy + 1);
    ctx.lineTo(cx - vx - 2, cy - s + vy - 1);
    ctx.closePath();
    ctx.fill();

    const topColors = ['#facc15', '#f8fafc', '#facc15', '#22c55e', '#facc15', '#38bdf8', '#facc15', '#f97316', '#facc15'];
    const leftColors = ['#2563eb', '#2563eb', '#ef4444', '#2563eb', '#2563eb', '#facc15', '#22c55e', '#2563eb', '#2563eb'];
    const rightColors = ['#dc2626', '#f97316', '#dc2626', '#dc2626', '#dc2626', '#f8fafc', '#dc2626', '#2563eb', '#dc2626'];

    const drawFaceGrid = (origin, u, v, colors, lightBias) => {
      const pad = 0.11;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const col = colors[r * 3 + c];
          const p0x = origin.x + u.x * (c + pad) + v.x * (r + pad);
          const p0y = origin.y + u.y * (c + pad) + v.y * (r + pad);
          const p1x = origin.x + u.x * (c + 1 - pad) + v.x * (r + pad);
          const p1y = origin.y + u.y * (c + 1 - pad) + v.y * (r + pad);
          const p2x = origin.x + u.x * (c + 1 - pad) + v.x * (r + 1 - pad);
          const p2y = origin.y + u.y * (c + 1 - pad) + v.y * (r + 1 - pad);
          const p3x = origin.x + u.x * (c + pad) + v.x * (r + 1 - pad);
          const p3y = origin.y + u.y * (c + pad) + v.y * (r + 1 - pad);

          const g = ctx.createLinearGradient(p0x, p0y, p2x, p2y);
          g.addColorStop(0, shadeHex(col, lightBias + 0.16));
          g.addColorStop(1, shadeHex(col, lightBias - 0.18));

          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(p0x, p0y); ctx.lineTo(p1x, p1y); ctx.lineTo(p2x, p2y); ctx.lineTo(p3x, p3y);
          ctx.closePath();
          ctx.fill();

          // Subtelny blik krawędzi naklejki
          ctx.strokeStyle = 'rgba(255,255,255,0.28)';
          ctx.lineWidth = 0.65;
          ctx.beginPath(); ctx.moveTo(p3x, p3y); ctx.lineTo(p0x, p0y); ctx.lineTo(p1x, p1y); ctx.stroke();
        }
      }
    };

    drawFaceGrid(topO, topU, topV, topColors, 0.10);
    drawFaceGrid(leftO, leftU, leftV, leftColors, -0.04);
    drawFaceGrid(rightO, rightU, rightV, rightColors, -0.18);

    // Krawędź świetlna na zbiegu 3 ścian
    ctx.strokeStyle = 'rgba(255,255,255,0.24)'; ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(cx, cy - s); ctx.lineTo(cx, cy);
    ctx.moveTo(cx - vx, cy - s + vy); ctx.lineTo(cx, cy);
    ctx.moveTo(cx + vx, cy - s + vy); ctx.lineTo(cx, cy);
    ctx.stroke();
  };

  // --- 41. KOMIKS OSIEDLOWY #1 (BŁYSZCZĄCY ZESZYT Z KADRĄ AKCJI I ZNACZKIEM CENY) ---
  SHAPE_DRAWERS.comic = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 61, 109, 43, 6.5, 0.38);

    // Stos kartek i grzbiet zeszytu
    ctx.fillStyle = '#f1f5f9'; rRect(ctx, 21, 13, 80, 94, 2.5); ctx.fill();
    ctx.fillStyle = shadeHex(c3, -0.25); ctx.fillRect(16, 11, 5, 94);

    // Okładka
    const bg = ctx.createLinearGradient(18, 11, 98, 105);
    bg.addColorStop(0, '#312e81'); bg.addColorStop(0.55, c3); bg.addColorStop(1, '#090d16');
    ctx.fillStyle = bg;
    rRect(ctx, 18, 11, 80, 94, 2.5); ctx.fill();

    ctx.save();
    rRect(ctx, 18, 11, 80, 94, 2.5); ctx.clip();

    // Kropkowany raster komiksowy (Ben-Day dots) w tle
    ctx.fillStyle = 'rgba(253, 224, 71, 0.12)';
    for (let y = 36; y < 98; y += 7) {
      for (let x = 22; x < 96; x += 7) {
        ctx.beginPath(); ctx.arc(x + (y % 14 === 0 ? 0 : 3.5), y, 1.3, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Górny pasek winiety komiksowej z klatką numeru #1
    ctx.fillStyle = c1; ctx.fillRect(18, 11, 80, 22);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(18, 11, 18, 22);
    ctx.strokeStyle = '#090d16'; ctx.lineWidth = 1.4;
    ctx.strokeRect(18, 11, 18, 22); ctx.beginPath(); ctx.moveTo(18, 33); ctx.lineTo(98, 33); ctx.stroke();

    ctx.fillStyle = '#090d16'; ctx.font = '900 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('#1', 27, 26);
    ctx.fillStyle = c2; ctx.font = 'italic 900 12.5px "Space Grotesk", sans-serif';
    ctx.fillText('OSIEDLE!', 67, 26.5);

    // Kadr miejski z sylwetką blokowiska u dołu
    ctx.fillStyle = '#020617';
    ctx.fillRect(20, 79, 18, 24); ctx.fillRect(40, 72, 22, 31); ctx.fillRect(65, 76, 16, 27); ctx.fillRect(83, 82, 14, 21);
    ctx.fillStyle = '#fde047';
    [[24, 84], [30, 84], [44, 77], [51, 77], [44, 84], [69, 82]].forEach(([wx, wy]) => ctx.fillRect(wx, wy, 3.5, 4));

    // Dynamiczna komiksowa gwiazda wybuchu „BAM!”
    ctx.fillStyle = '#090d16';
    const drawBurst = (ox, oy, rOut, rIn) => {
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const rad = i % 2 === 0 ? rOut : rIn;
        const px = 58 + ox + Math.cos(a) * rad, py = 59 + oy + Math.sin(a) * rad * 0.85;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
    };
    drawBurst(2, 2.5, 29, 16);
    ctx.fillStyle = c2; drawBurst(0, 0, 28, 15.5);
    ctx.fillStyle = '#f97316'; drawBurst(0, 0, 21, 11.5);

    ctx.fillStyle = '#ffffff'; ctx.font = 'italic 900 13.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('BAM!', 58, 64);

    // Kreski grzbietu (zszywki) + refleks lakieru
    ctx.fillStyle = '#cbd5e1'; ctx.fillRect(19, 36, 2.4, 7); ctx.fillRect(19, 76, 2.4, 7);
    drawMiniBarcode(ctx, 73, 92, 21, 9);
    drawGlossSweep(ctx, 18, 11, 80, 94, 0.28);
    ctx.restore();

    ctx.strokeStyle = 'rgba(9,13,22,0.68)'; ctx.lineWidth = 1.2;
    rRect(ctx, 18, 11, 80, 94, 2.5); ctx.stroke();
  };

  // --- 42. PARASOL SKŁADANY (W POKROWCU Z RZEPEM, STALOWY SZPIC, LAKIEROWANA RĄCZKA) ---
  SHAPE_DRAWERS.umbrella = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 62, 102, 42, 7.5, 0.34);

    ctx.save();
    ctx.translate(60, 60);
    ctx.rotate(-0.56);

    // Stalowy szpic końcówki parasola
    ctx.fillStyle = drawMetallicSheenVertical(ctx, -3, -55, 6, 17, '#f8fafc', '#475569', 0.6);
    ctx.beginPath(); ctx.moveTo(0, -56); ctx.lineTo(3.2, -38); ctx.lineTo(-3.2, -38); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0f172a'; rRect(ctx, -5, -40, 10, 4, 1.5); ctx.fill();

    // Złożona tkanina parasola w pokrowcu z fałdami materiału
    const traceBody = () => {
      ctx.beginPath();
      ctx.moveTo(-8, -36); ctx.lineTo(8, -36);
      ctx.lineTo(14.5, 25); ctx.quadraticCurveTo(0, 29, -14.5, 25);
      ctx.closePath();
    };
    traceBody();
    const fabG = ctx.createLinearGradient(-15, 0, 15, 0);
    fabG.addColorStop(0, shadeHex(c3, -0.25));
    fabG.addColorStop(0.26, shadeHex(c1, 0.25));
    fabG.addColorStop(0.45, c2);
    fabG.addColorStop(0.72, c1);
    fabG.addColorStop(1, c3);
    ctx.fillStyle = fabG;
    ctx.fill();

    ctx.save();
    traceBody(); ctx.clip();
    // Pionowe fałdy złożonych brytów materiału
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.32)'; ctx.lineWidth = 1.2;
    [-6, -1.5, 4.5].forEach((fx) => {
      ctx.beginPath(); ctx.moveTo(fx * 0.6, -36); ctx.lineTo(fx * 1.4, 28); ctx.stroke();
    });
    // Subtelny biały wzorek kropli deszczu na pokrowcu
    ctx.fillStyle = 'rgba(224,242,254,0.34)';
    [[-4, -18], [5, -12], [-6, 12], [6, 15]].forEach(([dx, dy]) => {
      ctx.beginPath(); ctx.ellipse(dx, dy, 1.4, 2.8, 0, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();

    traceBody();
    ctx.strokeStyle = 'rgba(9,13,22,0.58)'; ctx.lineWidth = 1.1; ctx.stroke();

    // Pasek zapinający z metalowym zatrzaskiem w połowie długości
    const strapG = ctx.createLinearGradient(-14, -6, 14, 2);
    strapG.addColorStop(0, '#ca8a04'); strapG.addColorStop(0.5, '#fef08a'); strapG.addColorStop(1, '#a16207');
    ctx.fillStyle = strapG;
    rRect(ctx, -13.5, -6, 27, 8, 2); ctx.fill();
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(5, -2, 2.3, 0, Math.PI * 2); ctx.fill();

    // Chromowany pierścień i lakierowana drewniana rączka J-hook
    ctx.fillStyle = drawMetallicSheenVertical(ctx, -5, 25, 10, 6, '#e2e8f0', '#475569', 0.5);
    ctx.fillRect(-5, 25, 10, 6);

    ctx.strokeStyle = '#451a03'; ctx.lineWidth = 8.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 31); ctx.lineTo(0, 42); ctx.arc(9, 42, 9, Math.PI, 0, true); ctx.stroke();
    ctx.strokeStyle = '#9a4d22'; ctx.lineWidth = 5.4;
    ctx.beginPath(); ctx.moveTo(0, 31); ctx.lineTo(0, 42); ctx.arc(9, 42, 9, Math.PI, 0, true); ctx.stroke();
    ctx.strokeStyle = 'rgba(254,240,138,0.42)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-1.2, 32); ctx.lineTo(-1.2, 41); ctx.stroke();

    // Pętelka na nadgarstek
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(18, 42); ctx.quadraticCurveTo(26, 48, 22, 55); ctx.quadraticCurveTo(16, 56, 15, 47); ctx.stroke();
    ctx.restore();
  };

  // --- 43. OKULARY PRZECIWSŁONECZNE RETRO (AVIATOR / WAYFARER ZE ZŁOTYMI OPRAWKAMI I ODBICIEM NIEBA) ---
  SHAPE_DRAWERS.sunglasses = function (ctx, p) {
    const c2 = p.col2;
    drawContactShadow(ctx, 60, 86, 48, 8, 0.34);

    // Złożone zauszniki widoczne lekko w głębi za szkłami
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(15, 48); ctx.lineTo(38, 37); ctx.lineTo(84, 37);
    ctx.moveTo(105, 48); ctx.lineTo(82, 41);
    ctx.stroke();

    // Złoty podwójny mostek typu Aviator / Retro
    const goldG = ctx.createLinearGradient(12, 42, 108, 74);
    goldG.addColorStop(0, '#fef08a'); goldG.addColorStop(0.45, c2); goldG.addColorStop(1, '#78350f');
    ctx.strokeStyle = goldG; ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(14, 46); ctx.lineTo(106, 46);
    ctx.moveTo(52, 53); ctx.quadraticCurveTo(60, 49, 68, 53);
    ctx.stroke();

    // Dwie silikonowe poduszeczki nosków
    ctx.fillStyle = 'rgba(241,245,249,0.75)';
    ctx.beginPath(); ctx.ellipse(54, 59, 2.2, 4.2, 0.25, 0, Math.PI * 2); ctx.ellipse(66, 59, 2.2, 4.2, -0.25, 0, Math.PI * 2); ctx.fill();

    // Dwie soczewki z gradalnym przyciemnieniem i odbiciem nieba/horyzontu!
    [-1, 1].forEach((side) => {
      const lx = 60 + side * 24;
      const traceLens = () => {
        ctx.beginPath();
        ctx.moveTo(lx - side * 15, 46);
        ctx.lineTo(lx + side * 20, 46);
        ctx.bezierCurveTo(lx + side * 22, 66, lx + side * 14, 79, lx + side * 2, 79);
        ctx.bezierCurveTo(lx - side * 14, 79, lx - side * 18, 62, lx - side * 15, 46);
        ctx.closePath();
      };

      traceLens();
      const lensG = ctx.createLinearGradient(lx, 46, lx, 79);
      lensG.addColorStop(0, '#020617');
      lensG.addColorStop(0.45, '#1e293b');
      lensG.addColorStop(0.75, '#475569');
      lensG.addColorStop(1, '#78350f');
      ctx.fillStyle = lensG;
      ctx.fill();

      ctx.save();
      traceLens(); ctx.clip();
      // Ukośny refleks słonecznego nieba na przyciemnianym szkle
      const refG = ctx.createLinearGradient(lx - 18, 46, lx + 16, 78);
      refG.addColorStop(0, 'rgba(125,211,252,0)');
      refG.addColorStop(0.32, 'rgba(186,230,253,0.48)');
      refG.addColorStop(0.46, 'rgba(255,255,255,0.62)');
      refG.addColorStop(0.56, 'rgba(254,215,170,0.22)');
      refG.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = refG;
      ctx.fillRect(lx - 24, 44, 48, 38);
      ctx.restore();

      // Złoto-szylkretowa oprawka soczewki
      traceLens();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 3.2; ctx.stroke();
      ctx.strokeStyle = goldG; ctx.lineWidth = 1.8; ctx.stroke();
    });

    // Złote nity przy zawiasach
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(14.5, 48, 3.5, 2.2); ctx.fillRect(102, 48, 3.5, 2.2);
  };

  // --- 44. KŁÓDKA MOSIĘŻNA (HARTOWANY PAŁĄK, SZCZOTKOWANY MOSIĄDZ 2.5D, NITY I ZAMEK) ---
  SHAPE_DRAWERS.padlock = function (ctx, p) {
    const c1 = p.col1, c3 = p.col3;
    drawContactShadow(ctx, 60, 109, 39, 6.5, 0.42);

    // Hartowany stalowy pałąk z cylindrycznym gradientem i połyskiem
    const traceShackle = () => {
      ctx.beginPath();
      ctx.moveTo(39, 55); ctx.lineTo(39, 38);
      ctx.arc(60, 38, 21, Math.PI, 0, false);
      ctx.lineTo(81, 55);
    };
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 12; traceShackle(); ctx.stroke();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 9.2; traceShackle(); ctx.stroke();
    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 3.2;
    ctx.save(); ctx.translate(-1.6, -1.2); traceShackle(); ctx.stroke(); ctx.restore();

    // Tulejki wejściowe pałąka na górze korpusu
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.ellipse(39, 53.5, 7.5, 2.6, 0, 0, Math.PI * 2); ctx.ellipse(81, 53.5, 7.5, 2.6, 0, 0, Math.PI * 2); ctx.fill();

    // Głębia 2.5D prawej ścianki mosiężnego korpusu
    ctx.fillStyle = shadeHex(c3, -0.28);
    rRect(ctx, 29, 52, 68, 55, 7); ctx.fill();

    // Front korpusu z litego szczotkowanego mosiądzu
    const brassG = drawMetallicSheenVertical(ctx, 25, 51, 68, 55, c1, c3, 0.45);
    ctx.fillStyle = brassG;
    rRect(ctx, 25, 51, 68, 55, 7); ctx.fill();

    ctx.save();
    rRect(ctx, 25, 51, 68, 55, 7); ctx.clip();

    // Górna jasna faza mosiądzu i poziome szczotkowanie
    ctx.fillStyle = 'rgba(255,255,255,0.34)'; ctx.fillRect(25, 51, 68, 4.5);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let y = 56; y < 104; y += 2.5) ctx.fillRect(25, y, 68, 0.9);

    // Wytłoczona ramka + napis HARDENED
    ctx.strokeStyle = 'rgba(113,63,18,0.45)'; ctx.lineWidth = 1.2;
    rRect(ctx, 30, 56, 58, 45, 4); ctx.stroke();
    ctx.fillStyle = '#713f12'; ctx.font = '900 6.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('SOLID BRASS', 59, 65.5);

    // Stalowy bębenek wkładki zamka z otworem na klucz
    const cylG = ctx.createRadialGradient(57, 81, 2, 59, 83, 12);
    cylG.addColorStop(0, '#f8fafc'); cylG.addColorStop(0.65, '#94a3b8'); cylG.addColorStop(1, '#334155');
    ctx.fillStyle = cylG;
    ctx.beginPath(); ctx.arc(59, 83, 11.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1.1; ctx.stroke();

    // Profilowana szczelina klucza
    ctx.fillStyle = '#090d16';
    ctx.beginPath(); ctx.arc(59, 79.5, 3.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(56.5, 81); ctx.lineTo(61.5, 81); ctx.lineTo(62.5, 91); ctx.lineTo(55.5, 91); ctx.closePath(); ctx.fill();

    // 4 mosiężne nity w narożnikach
    [[34, 60], [84, 60], [34, 97], [84, 97]].forEach(([nx, ny]) => {
      ctx.fillStyle = '#78350f'; ctx.beginPath(); ctx.arc(nx, ny, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(nx - 0.6, ny - 0.6, 0.9, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();

    ctx.strokeStyle = 'rgba(69,26,3,0.72)'; ctx.lineWidth = 1.25;
    rRect(ctx, 25, 51, 68, 55, 7); ctx.stroke();
  };

  // --- 45. CHOINKA ZAPACHOWA (FLOKOWANA SYLWETKA SOSNY, SZNURECZEK, OPASKA ZAPACHOWA) ---
  SHAPE_DRAWERS.tree_scent = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 111, 28, 5, 0.30);

    // Biała elastyczna gumka-sznureczek do zawieszenia na lusterku
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(60, 22); ctx.bezierCurveTo(51, 8, 69, 8, 60, 22);
    ctx.stroke();

    // Przezroczysta torebka foliowa w tle (górna część zdjęta, dolna w woreczku!)
    ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
    rRect(ctx, 22, 62, 76, 48, 4); ctx.fill();

    // Sylwetka 3-piętrowej choinki zapachowej z miękkim gradientem celulozy
    const traceTree = () => {
      ctx.beginPath();
      ctx.moveTo(60, 20);
      ctx.lineTo(79, 46); ctx.lineTo(69, 45);
      ctx.lineTo(88, 70); ctx.lineTo(74, 69);
      ctx.lineTo(94, 94);
      ctx.lineTo(66, 94); ctx.lineTo(66, 106); ctx.lineTo(54, 106); ctx.lineTo(54, 94);
      ctx.lineTo(26, 94);
      ctx.lineTo(46, 69); ctx.lineTo(32, 70);
      ctx.lineTo(51, 45); ctx.lineTo(41, 46);
      ctx.closePath();
    };

    traceTree();
    const trG = ctx.createLinearGradient(28, 22, 92, 104);
    trG.addColorStop(0, '#4ade80'); trG.addColorStop(0.45, c1); trG.addColorStop(1, c3);
    ctx.fillStyle = trG; ctx.fill();

    ctx.save();
    traceTree(); ctx.clip();
    // Subtelna faktura chłonnego kartonika zapachowego
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    for (let i = 0; i < 45; i++) {
      ctx.fillRect(28 + ((i * 19) % 64), 24 + ((i * 29) % 76), 1.6, 1.6);
    }
    // Biało-żółta wstęga zapachu SOSNA / FOREST
    ctx.fillStyle = '#052e16'; ctx.fillRect(24, 64, 72, 19);
    ctx.fillStyle = c2; ctx.fillRect(24, 66, 72, 15);
    ctx.fillStyle = '#052e16'; ctx.font = '900 8.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('LAS SOSNA', 60, 76.5);
    ctx.restore();

    traceTree();
    ctx.strokeStyle = c3; ctx.lineWidth = 1.6; ctx.stroke();

    // Oczko z metalowym pierścieniem na sznurek
    ctx.fillStyle = '#090d16'; ctx.beginPath(); ctx.arc(60, 26, 2.2, 0, Math.PI * 2); ctx.fill();

    // Połysk dolnej koszulki ochronnej (którą się zsuwa po kawałku)
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1;
    rRect(ctx, 22, 62, 76, 48, 4); ctx.stroke();
    drawGlossSweep(ctx, 22, 62, 76, 48, 0.22);
  };

  // --- 46. ZUPKA CHIŃSKA OSTRA (KUBEK INSTANT Z FOLIOWYM WIECZKIEM, MAKARONEM I CHILI) ---
  SHAPE_DRAWERS.ramen = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 109, 34, 6, 0.40);

    // Stożkowy kubek termiczny
    const traceCup = () => {
      ctx.beginPath();
      ctx.moveTo(21, 33); ctx.lineTo(99, 33);
      ctx.lineTo(86, 106); ctx.quadraticCurveTo(60, 110, 34, 106);
      ctx.closePath();
    };

    traceCup();
    const cupG = drawMetallicSheenVertical(ctx, 21, 33, 78, 75, c1, c3, 0.28);
    ctx.fillStyle = cupG; ctx.fill();

    ctx.save();
    traceCup(); ctx.clip();

    // Złote orientalne obramowanie u góry i u dołu kubka
    ctx.fillStyle = '#450a0a'; ctx.fillRect(20, 33, 80, 13);
    ctx.fillStyle = c2; ctx.fillRect(20, 45, 80, 2.2); ctx.fillRect(20, 94, 80, 2);

    ctx.fillStyle = '#fef08a'; ctx.font = '900 8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('NOODLE CUP · 3 MIN', 60, 42.5);

    // Ilustracja miseczki gorącego makaronu z pałeczkami i papryczką chili
    ctx.fillStyle = '#18181b';
    ctx.beginPath(); ctx.ellipse(60, 74, 24, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = c2; ctx.lineWidth = 1.4; ctx.stroke();

    // Faliste nitki makaronu ramen
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.1;
    for (let ny = 66; ny <= 79; ny += 4.2) {
      ctx.beginPath();
      ctx.moveTo(41, ny); ctx.quadraticCurveTo(50, ny - 4, 60, ny); ctx.quadraticCurveTo(70, ny + 4, 79, ny);
      ctx.stroke();
    }
    // Posiekany szczypiorek + ostra papryczka
    ctx.fillStyle = '#22c55e';
    [[48, 69], [56, 73], [67, 68], [62, 77]].forEach(([gx, gy]) => ctx.fillRect(gx, gy, 3.2, 2));
    // Pałeczki pod kątem
    ctx.strokeStyle = '#fef3c7'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(64, 57); ctx.lineTo(86, 51); ctx.moveTo(66, 61); ctx.lineTo(88, 56); ctx.stroke();

    // Płomienna odznaka HOT!
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.arc(38, 63, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#991b1b'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#b91c1c'; ctx.font = '900 7.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('HOT!', 38, 66);

    ctx.fillStyle = '#fef9c3'; ctx.font = '900 7.5px "Space Grotesk", sans-serif';
    ctx.fillText('KURCZAK OSTRY', 60, 103);

    // Pionowy blik na kubku
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(28, 34, 8, 72);
    ctx.restore();

    traceCup();
    ctx.strokeStyle = 'rgba(69,10,10,0.68)'; ctx.lineWidth = 1.25; ctx.stroke();

    // Wywinięty rant i metaliczne foliowe wieczko z języczkiem do zrywania!
    const rimG = ctx.createLinearGradient(17, 25, 103, 25);
    rimG.addColorStop(0, '#ca8a04'); rimG.addColorStop(0.35, '#fef9c3'); rimG.addColorStop(0.75, '#facc15'); rimG.addColorStop(1, '#854d0e');
    ctx.fillStyle = rimG;
    rRect(ctx, 17, 25, 86, 9, 4); ctx.fill();
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1.1; ctx.stroke();
    // Języczek wieczka z prawej
    ctx.fillStyle = '#fef08a';
    ctx.beginPath(); ctx.moveTo(96, 25); ctx.lineTo(108, 22); ctx.lineTo(105, 31); ctx.lineTo(96, 31); ctx.closePath(); ctx.fill();
    ctx.stroke();
  };

  // --- 47. KABANOSY WIEPRZOWE (ZGRZEWANE OPAKOWANIE Z OKIENKIEM I RZĘDEM WĘDZONYCH KIEŁBASEK) ---
  SHAPE_DRAWERS.kabanosy = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 110, 41, 6, 0.38);

    // Zgrzew foliowy górny z otworem do zawieszenia
    drawFoilCrimp(ctx, 22, 12, 76, false, 13, -4.5, '#f87171', '#450a0a');

    // Główne ciemno-bordowe opakowanie z fakturą kraft/premium
    const pkgG = ctx.createLinearGradient(20, 12, 100, 106);
    pkgG.addColorStop(0, shadeHex(c1, 0.18)); pkgG.addColorStop(0.55, c1); pkgG.addColorStop(1, c3);
    ctx.fillStyle = pkgG;
    rRect(ctx, 20, 12, 80, 95, 6); ctx.fill();

    ctx.save();
    rRect(ctx, 20, 12, 80, 95, 6); ctx.clip();

    // Zawieszka + nagłówek „100% WIEPRZOWE”
    ctx.fillStyle = '#090d16'; rRect(ctx, 50, 15.5, 20, 5, 2.5); ctx.fill();
    ctx.fillStyle = c2; ctx.font = '900 9.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('KABANOSY', 60, 30);
    ctx.fillStyle = '#fca5a5'; ctx.font = '800 5.8px Inter, sans-serif';
    ctx.fillText('WĘDZONE DREWNO BUKOWE', 60, 37.5);

    // Przezroczyste okienko pokazujące wędzone, pomarszczone kabanosy!
    ctx.fillStyle = '#1c120d';
    rRect(ctx, 27, 42, 66, 56, 5); ctx.fill();

    for (let i = 0; i < 5; i++) {
      const kx = 32 + i * 12;
      const kbG = ctx.createLinearGradient(kx, 45, kx + 9, 45);
      kbG.addColorStop(0, '#451208'); kbG.addColorStop(0.35, '#9a3412');
      kbG.addColorStop(0.62, '#7c2d12'); kbG.addColorStop(1, '#2b0904');
      ctx.fillStyle = kbG;
      rRect(ctx, kx, 44, 8.8, 52, 4.4); ctx.fill();
      // Naturalne przewężenia / fałdki suszonej osłonki + tłuszczowy połysk
      ctx.strokeStyle = 'rgba(254,215,170,0.22)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(kx + 2.4, 47); ctx.lineTo(kx + 2.4, 93); ctx.stroke();
      ctx.strokeStyle = 'rgba(24,8,4,0.45)'; ctx.lineWidth = 0.9;
      for (let fy = 52; fy < 92; fy += 9) {
        ctx.beginPath(); ctx.moveTo(kx + 1, fy); ctx.lineTo(kx + 7.5, fy + 1.8); ctx.stroke();
      }
    }

    // Złota naklejka jakości na rogu okienka
    ctx.fillStyle = '#eab308'; ctx.beginPath(); ctx.arc(84, 51, 9.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#090d16'; ctx.font = '900 6.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('185g', 84, 50.5); ctx.font = '800 4.6px Inter, sans-serif'; ctx.fillText('MIĘSA', 84, 56);

    ctx.strokeStyle = c2; ctx.lineWidth = 1.2; rRect(ctx, 27, 42, 66, 56, 5); ctx.stroke();
    drawGlossSweep(ctx, 27, 42, 66, 56, 0.30);
    ctx.restore();

    ctx.strokeStyle = 'rgba(69,10,10,0.72)'; ctx.lineWidth = 1.2;
    rRect(ctx, 20, 12, 80, 95, 6); ctx.stroke();
  };

  // --- 48. SŁOIK OGÓRKÓW KISZONYCH (SZKŁO, ZALEWA, OGÓRKI Z BRODAWKAMI, KOPER, TWIST-OFF) ---
  SHAPE_DRAWERS.jar = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 111, 36, 6, 0.40);

    // Kształt szklanego słoika z ramionami i grubym dnem
    const traceJar = () => {
      ctx.beginPath();
      ctx.moveTo(40, 26); ctx.lineTo(80, 26);
      ctx.quadraticCurveTo(94, 30, 94, 43);
      ctx.lineTo(94, 98);
      ctx.quadraticCurveTo(94, 109, 82, 109);
      ctx.lineTo(38, 109);
      ctx.quadraticCurveTo(26, 109, 26, 98);
      ctx.lineTo(26, 43);
      ctx.quadraticCurveTo(26, 30, 40, 26);
      ctx.closePath();
    };

    traceJar();
    const brineG = ctx.createLinearGradient(26, 30, 94, 108);
    brineG.addColorStop(0, '#dcfce7');
    brineG.addColorStop(0.28, '#86efac');
    brineG.addColorStop(0.75, '#22c55e');
    brineG.addColorStop(1, '#14532d');
    ctx.fillStyle = brineG;
    ctx.fill();

    ctx.save();
    traceJar(); ctx.clip();

    // Pusta przestrzeń z powietrzem pod wieczkiem + menisk zalewy
    ctx.fillStyle = 'rgba(240, 253, 244, 0.55)'; ctx.fillRect(26, 26, 68, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.beginPath(); ctx.ellipse(60, 35, 32, 2.5, 0, 0, Math.PI * 2); ctx.fill();

    // 4 soczyste kiszone ogórki ułożone ściśle w słoiku
    const pickles = [[38, 74, -0.10, 9.5, 31], [54, 72, 0.04, 10, 33], [70, 74, -0.05, 9.5, 31], [83, 76, 0.12, 8.5, 29]];
    pickles.forEach(([px, py, rot, rx, ry]) => {
      ctx.save(); ctx.translate(px, py); ctx.rotate(rot);
      const pkG = ctx.createLinearGradient(-rx, 0, rx, 0);
      pkG.addColorStop(0, '#14532d'); pkG.addColorStop(0.38, '#4d7c0f'); pkG.addColorStop(0.75, c1); pkG.addColorStop(1, '#052e16');
      ctx.fillStyle = pkG;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(5,46,22,0.55)'; ctx.lineWidth = 0.8; ctx.stroke();
      // Jasne brodawki ogórka gruntowego
      ctx.fillStyle = 'rgba(190,242,100,0.45)';
      for (let by = -20; by <= 20; by += 10) {
        ctx.beginPath(); ctx.arc(((by / 10) % 2) * 3 - 1, by, 1.3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    });

    // Gałązka kopru, ząbek czosnku i ziarna gorczycy na dnie
    ctx.strokeStyle = '#365314'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(46, 39); ctx.quadraticCurveTo(60, 44, 76, 38); ctx.stroke();
    ctx.fillStyle = '#fef9c3'; ctx.beginPath(); ctx.ellipse(42, 98, 5, 3.5, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ca8a04';
    [[54, 101], [63, 102], [72, 99], [49, 103]].forEach(([sx, sy]) => {
      ctx.beginPath(); ctx.arc(sx, sy, 1.3, 0, Math.PI * 2); ctx.fill();
    });

    // Mętna naturalna mgiełka fermentacji + grube szklane dno
    ctx.fillStyle = 'rgba(220,252,231,0.16)'; ctx.fillRect(26, 35, 68, 70);
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(26, 103, 68, 6);

    // Wiejska papierowa etykieta domowa w pasie słoika
    ctx.fillStyle = c2; rRect(ctx, 30, 56, 60, 29, 3); ctx.fill();
    ctx.strokeStyle = c3; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = '#b91c1c'; ctx.fillRect(32, 58, 56, 5.5);
    ctx.fillStyle = '#14532d'; ctx.font = '900 9.5px "Space Grotesk", serif'; ctx.textAlign = 'center';
    ctx.fillText('OGÓRKI', 60, 73);
    ctx.fillStyle = '#78350f'; ctx.font = '800 6.2px Inter, sans-serif';
    ctx.fillText('KISZONE DOMOWE', 60, 81.5);

    // Dwa szklane refleksy pionowe na obłościach słoika
    ctx.fillStyle = 'rgba(255,255,255,0.48)'; ctx.fillRect(31, 34, 5.5, 68);
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(84, 34, 3.2, 68);
    ctx.restore();

    traceJar();
    ctx.strokeStyle = 'rgba(20, 83, 45, 0.68)'; ctx.lineWidth = 1.25; ctx.stroke();

    // Złoto-kratkowana zakrętka Twist-Off z ryflowaniem
    const lidG = drawMetallicSheenVertical(ctx, 37, 13, 46, 14, '#eab308', '#854d0e', 0.50);
    ctx.fillStyle = lidG;
    rRect(ctx, 37, 13, 46, 14, 3.5); ctx.fill();
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1.15; ctx.stroke();
    ctx.strokeStyle = 'rgba(113,63,18,0.45)'; ctx.lineWidth = 0.9;
    for (let lx = 41; lx <= 79; lx += 4.5) {
      ctx.beginPath(); ctx.moveTo(lx, 15); ctx.lineTo(lx, 25); ctx.stroke();
    }
  };

  // --- 49. WORECZKI NIKOTYNOWE SNUS 18+ (METALIZOWANA OKRĄGŁA PUSZKA Z GRAWEREM I KROPKAMI MOCY) ---
  SHAPE_DRAWERS.snus = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 102, 42, 9, 0.42);

    // Dolna krawędź 2.5D cylindrycznej puszki (efekt grubości)
    ctx.fillStyle = shadeHex(c3, -0.35);
    ctx.beginPath(); ctx.arc(60, 63, 43, 0, Math.PI * 2); ctx.fill();

    // Zewnętrzny chromowo-lodowy pierścień wieczka
    const rimG = ctx.createLinearGradient(18, 18, 102, 102);
    rimG.addColorStop(0, '#ffffff');
    rimG.addColorStop(0.32, '#7dd3fc');
    rimG.addColorStop(0.68, c1);
    rimG.addColorStop(1, c3);
    ctx.fillStyle = rimG;
    ctx.beginPath(); ctx.arc(60, 58, 43, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(12,74,110,0.75)'; ctx.lineWidth = 1.25; ctx.stroke();

    // Wewnętrzna schowana klapka na zużyte woreczki (charakterystyczny pierścień puszki snusa)
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(60, 58, 35.5, 0, Math.PI * 2); ctx.stroke();

    // Centralny ciemnogranatowy krążek etykiety z kryształkami lodu
    const coreG = ctx.createRadialGradient(50, 46, 5, 60, 58, 34);
    coreG.addColorStop(0, '#1e3a8a'); coreG.addColorStop(0.6, '#0f172a'); coreG.addColorStop(1, '#020617');
    ctx.fillStyle = coreG;
    ctx.beginPath(); ctx.arc(60, 58, 32, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.3; ctx.stroke();

    // Kryształek śniegu / mięty u góry
    ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 1.3;
    for (let a = 0; a < 3; a++) {
      const ang = (a / 3) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(60 - Math.cos(ang) * 7, 40 - Math.sin(ang) * 7);
      ctx.lineTo(60 + Math.cos(ang) * 7, 40 + Math.sin(ang) * 7);
      ctx.stroke();
    }

    ctx.fillStyle = c2; ctx.font = '900 13px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ARCTIC', 60, 59);
    ctx.fillStyle = '#38bdf8'; ctx.font = '800 7.2px "Space Grotesk", sans-serif';
    ctx.fillText('FREEZE MINT', 60, 68.5);

    // 4 niebieskie kropki skali mocy nikotyny + oznaczenie 18+
    for (let d = 0; d < 4; d++) {
      ctx.fillStyle = d < 3 ? '#38bdf8' : '#f43f5e';
      ctx.beginPath(); ctx.arc(49.5 + d * 7, 75.5, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#f87171'; ctx.font = '900 6.2px monospace';
    ctx.fillText('18+ · 20 SZT.', 60, 85);

    // Szklisty blik na całej pokrywie puszki
    ctx.save();
    ctx.beginPath(); ctx.arc(60, 58, 42, 0, Math.PI * 2); ctx.clip();
    drawGlossSweep(ctx, 18, 16, 84, 84, 0.28);
    ctx.restore();
  };

  // =========================================================================
  // 3. DISPATCHER, CACHE OFFSCREEN (DPR DO 3.5×), PARA I CENÓWKI HD
  // =========================================================================
  function drawFallback120(ctx, p) {
    const c1 = (p && p.col1) || '#38bdf8';
    const c2 = (p && p.col2) || '#f8fafc';
    const c3 = (p && p.col3) || '#0f172a';
    drawContactShadow(ctx, 60, 102, 42, 7, 0.36);
    const g = ctx.createLinearGradient(18, 22, 102, 98);
    g.addColorStop(0, shadeHex(c1, 0.25)); g.addColorStop(0.6, c1); g.addColorStop(1, c3);
    ctx.fillStyle = g; rRect(ctx, 18, 22, 84, 76, 8); ctx.fill();
    ctx.strokeStyle = shadeHex(c3, -0.35); ctx.lineWidth = 1.3; ctx.stroke();
    drawGlossSweep(ctx, 18, 22, 84, 76, 0.24);
    ctx.fillStyle = c2; ctx.font = '900 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(((p && p.shortName) || 'TOWAR').slice(0, 9), 60, 64);
  }

  function getAllProducts() {
    const base = (D() && Array.isArray(D().PRODUCTS)) ? D().PRODUCTS : [];
    return customProducts.length === 0 ? base : base.concat(customProducts);
  }

  function getProductById(id) {
    if (customProductMap.has(id)) return customProductMap.get(id);
    return (D() && D().PRODUCT_MAP && D().PRODUCT_MAP.get(id)) || null;
  }

  function getCustomSlotRect(prod) {
    if (!prod || !prod.id) return null;
    return customSlotRects.get(prod.id) || null;
  }

  function registerProduct(prodDef, customDrawFn = null, slotRect = null) {
    if (!prodDef || !prodDef.id) return false;
    if (!customProductMap.has(prodDef.id)) customProducts.push(prodDef);
    customProductMap.set(prodDef.id, prodDef);
    if (typeof customDrawFn === 'function') customDrawers.set(prodDef.id, customDrawFn);
    if (slotRect) customSlotRects.set(prodDef.id, slotRect);
    clearSpriteCache();
    return true;
  }

  function getSpriteCanvas(prod, quality = 'ultra') {
    const dpr = quality === 'low' ? 1.35 : (quality === 'medium' ? 2.3 : 3.5);
    const key = `${prod.id}_${dpr}`;
    if (spriteCache.has(key)) return spriteCache.get(key);

    const c = document.createElement('canvas');
    c.width = Math.round(120 * dpr);
    c.height = Math.round(120 * dpr);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.scale(dpr, dpr);

    if (customDrawers.has(prod.id)) {
      customDrawers.get(prod.id)(g, prod);
    } else if (SHAPE_DRAWERS[prod.shape]) {
      SHAPE_DRAWERS[prod.shape](g, prod);
    } else {
      drawFallback120(g, prod);
    }

    if (spriteCache.size > 200) spriteCache.clear();
    spriteCache.set(key, c);
    return c;
  }

  function drawProductSprite(ctx, prod, x, y, w, h, opts = {}) {
    if (!prod || !ctx) return;
    const quality = opts.quality || 'ultra';
    const sprite = getSpriteCanvas(prod, quality);

    const side = Math.min(w, h);
    const dx = x + (w - side) * 0.5;
    const dy = y + (h - side) * 0.5;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    if (ctx.imageSmoothingQuality) ctx.imageSmoothingQuality = 'high';

    // Miękki cień pod przedmiotem podczas unoszenia lub na tacce
    if (opts.dragged) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 9;
    } else if (opts.onTray) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 3;
    }

    ctx.drawImage(sprite, dx, dy, side, side);
    ctx.restore();

    // Delikatna animowana para nad gorącymi produktami (kawa, herbata, hot-dog)
    if (quality !== 'low' && !opts.backLayer && (prod.shape === 'coffee' || prod.shape === 'tea' || prod.shape === 'hotdog')) {
      const t = Number(opts.time) || 0;
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const phase = t * 2.4 + i * 2.1;
        const alpha = 0.16 + 0.18 * (0.5 + 0.5 * Math.sin(phase));
        const sx = dx + side * (0.34 + i * 0.16);
        const sy = dy + side * 0.16;
        const wob = Math.sin(phase) * 3.2;
        ctx.strokeStyle = `rgba(248, 250, 252, ${alpha.toFixed(2)})`;
        ctx.lineWidth = i === 1 ? 1.8 : 1.3;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.bezierCurveTo(sx + wob, sy - 6, sx - wob, sy - 12, sx + wob * 0.5, sy - 18);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawPriceTag(ctx, prod, r, stock, showPriceTags, opts = {}) {
    const dane = D();
    if (!prod || !r) return;

    ctx.save();

    // Czytelny licznik sztuk z lekkim cieniem w prawym górnym narożniku slotu
    if (stock > 0) {
      const badgeW = stock >= 10 ? 22 : 17;
      const bx = r.x + r.w - badgeW - 2;
      const by = r.y + 2;
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      rRect(ctx, bx + 1, by + 1.5, badgeW, 13, 3.5); ctx.fill();
      ctx.fillStyle = stock <= 2 ? 'rgba(185, 28, 28, 0.94)' : 'rgba(10, 18, 24, 0.86)';
      rRect(ctx, bx, by, badgeW, 13, 3.5); ctx.fill();
      ctx.strokeStyle = stock <= 2 ? '#fca5a5' : 'rgba(230, 184, 92, 0.52)';
      ctx.lineWidth = 0.95; ctx.stroke();
      ctx.fillStyle = stock <= 2 ? '#fef2f2' : '#fef3c7';
      ctx.font = '800 8px "Space Grotesk", monospace'; ctx.textAlign = 'center';
      ctx.fillText(String(stock), bx + badgeW * 0.5, by + 9.4);
    }

    if (!showPriceTags && stock > 0) {
      ctx.restore();
      return;
    }

    const tagH = 14.5;
    const tagY = r.y + r.h - tagH + 1;
    const tagX = r.x + 2.5;
    const tagW = r.w - 5;

    // Cień pod papierową listwą cenówki
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    rRect(ctx, tagX + 0.8, tagY + 1.4, tagW, tagH, 3); ctx.fill();

    if (stock <= 0) {
      const outG = ctx.createLinearGradient(tagX, tagY, tagX, tagY + tagH);
      outG.addColorStop(0, '#b91c1c'); outG.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = outG;
      rRect(ctx, tagX, tagY, tagW, tagH, 3); ctx.fill();
      ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#fef2f2';
      ctx.font = '800 7.4px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(tagW >= 68 ? 'BRAK TOWARU' : 'BRAK', tagX + tagW * 0.5, tagY + 10.2);
    } else {
      const tagG = ctx.createLinearGradient(tagX, tagY, tagX, tagY + tagH);
      if (prod.age18) { tagG.addColorStop(0, '#fef9c3'); tagG.addColorStop(1, '#fde047'); }
      else { tagG.addColorStop(0, '#ffffff'); tagG.addColorStop(1, '#e2e8f0'); }
      ctx.fillStyle = tagG;
      rRect(ctx, tagX, tagY, tagW, tagH, 3); ctx.fill();
      ctx.strokeStyle = opts.hovered ? '#eab308' : '#475569';
      ctx.lineWidth = opts.hovered ? 1.45 : 0.9; ctx.stroke();

      if (prod.age18 && tagW >= 54) {
        ctx.fillStyle = '#dc2626';
        rRect(ctx, tagX + 1.5, tagY + 1.5, 19.5, tagH - 3, 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 7px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('18+', tagX + 11.2, tagY + 10.2);
      }

      ctx.fillStyle = '#0f172a';
      ctx.font = '800 8.5px "Space Grotesk", monospace';
      ctx.textAlign = prod.age18 && tagW >= 54 ? 'right' : 'center';
      const tx = prod.age18 && tagW >= 54 ? tagX + tagW - 4 : tagX + tagW * 0.5;
      ctx.fillText(dane.formatPlnShort(prod.priceGr), tx, tagY + 10.4);
    }

    ctx.restore();
  }

  function getProductThumbnail(prodId, w = 48, h = 48) {
    const key = `${prodId}_${w}x${h}`;
    if (thumbCache.has(key)) return thumbCache.get(key);
    const prod = getProductById(prodId);
    if (!prod) return '';

    const c = document.createElement('canvas');
    c.width = w * 3;
    c.height = h * 3;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.scale(3, 3);
    drawProductSprite(g, prod, 2, 2, w - 4, h - 4, { quality: 'ultra' });
    const url = c.toDataURL('image/png');
    thumbCache.set(key, url);
    return url;
  }

  function warmSpriteCache(quality = 'ultra') {
    const list = getAllProducts();
    for (let i = 0; i < Math.min(24, list.length); i++) {
      getSpriteCanvas(list[i], quality);
    }
  }

  function clearSpriteCache() {
    spriteCache.clear();
    thumbCache.clear();
  }

  window.KioskProdukty = Object.freeze({
    getAllProducts,
    getProductById,
    getCustomSlotRect,
    registerProduct,
    drawProductSprite,
    drawPriceTag,
    getProductThumbnail,
    warmSpriteCache,
    clearSpriteCache
  });
})();
