/* ==========================================================================
   MECEPY GRY — Kiosk Mecepy (Symulator Kiosku 2D): Katalog Produktów v3.7
   Plik: gra-kiosk-produkty.js (v3.7 MASTERPIECE+ — Część 1/3)
   Silnik materiałów PBR-2D (DPR do 3.5×, zgrzewy folii, załamania światła,
   szkło, metal, hologramy, fazowane krawędzie, faktura papieru, cienie
   kontaktowe) + Kształty 1–20 (pełna obsługa 79 towarów / 61 kształtów HD)
   Wymaga: window.KioskDane (gra-kiosk-dane.js v3.6+)
   Zero emoji · 100% Canvas 2D
   Eksport globalny: window.KioskProdukty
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
  // 1. NARZĘDZIA KOLORU I MATERIAŁÓW PBR-2D (FOLIA, SZKŁO, METAL, PAPIER, 2.5D)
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

  function drawInnerBevel(ctx, x, y, w, h, r, topAlpha = 0.34, botAlpha = 0.26) {
    ctx.save();
    rRect(ctx, x + 1.1, y + 1.1, w - 2.2, h - 2.2, Math.max(0, (r || 0) - 1));
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, `rgba(255,255,255,${topAlpha.toFixed(2)})`);
    g.addColorStop(0.45, 'rgba(255,255,255,0)');
    g.addColorStop(1, `rgba(0,0,0,${botAlpha.toFixed(2)})`);
    ctx.strokeStyle = g;
    ctx.lineWidth = 1.05;
    ctx.stroke();
    ctx.restore();
  }

  function drawPaperGrain(ctx, x, y, w, h, density = 32, alpha = 0.08) {
    ctx.save();
    for (let i = 0; i < density; i++) {
      const gx = x + ((i * 29 + 11) % Math.max(1, Math.floor(w - 2)));
      const gy = y + ((i * 43 + 7) % Math.max(1, Math.floor(h - 2)));
      ctx.fillStyle = (i % 2 === 0)
        ? `rgba(255,255,255,${(alpha * 0.9).toFixed(3)})`
        : `rgba(15,23,42,${alpha.toFixed(3)})`;
      ctx.fillRect(gx, gy, 1.4, 0.9);
    }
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
  // 2. KSZTAŁTY PRODUKTÓW 1–20 (PRZESTRZEŃ ROBOCZA 120×120, WYSOKI DETAL HD)
  // =========================================================================

  // --- 1. GUMA DO ŻUCIA (MIĘTOWA / OWOCOWA — PUDEŁKO 2.5D, CZYTELNA TYPOGRAFIA) ---
  SHAPE_DRAWERS.gum = function (ctx, p) {
    const isFruit = p.id === 'gum_fruit';
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;

    drawContactShadow(ctx, 61, 99, 44, 9, 0.36);

    ctx.fillStyle = shadeHex(c3, -0.25);
    rRect(ctx, 18, 28, 86, 68, 10); ctx.fill();

    const bodyG = ctx.createLinearGradient(15, 25, 98, 95);
    bodyG.addColorStop(0, shadeHex(c1, 0.36));
    bodyG.addColorStop(0.32, c1);
    bodyG.addColorStop(0.78, c3);
    bodyG.addColorStop(1, shadeHex(c3, -0.32));
    ctx.fillStyle = bodyG;
    rRect(ctx, 15, 25, 86, 68, 10); ctx.fill();

    ctx.save();
    rRect(ctx, 15, 25, 86, 68, 10); ctx.clip();

    const lidG = ctx.createLinearGradient(15, 25, 15, 44);
    lidG.addColorStop(0, shadeHex(c2, 0.25));
    lidG.addColorStop(1, shadeHex(c1, 0.12));
    ctx.fillStyle = lidG;
    ctx.fillRect(15, 25, 86, 17);
    ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(15, 42); ctx.lineTo(101, 42); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(15, 43.2); ctx.lineTo(101, 43.2); ctx.stroke();

    ctx.fillStyle = 'rgba(10, 22, 34, 0.42)';
    rRect(ctx, 21, 46, 74, 22, 11); ctx.fill();
    for (let i = 0; i < 4; i++) {
      const dx = 31.5 + i * 17.6, dy = 57;
      const dg = ctx.createRadialGradient(dx - 2.5, dy - 2.5, 1, dx, dy, 8.5);
      dg.addColorStop(0, '#ffffff');
      dg.addColorStop(0.65, isFruit ? '#fbcfe8' : '#e0f2fe');
      dg.addColorStop(1, isFruit ? '#db2777' : '#38bdf8');
      ctx.fillStyle = dg;
      rRect(ctx, dx - 7.5, dy - 5.5, 15, 11, 5.5); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.beginPath(); ctx.ellipse(dx - 2.2, dy - 2.2, 3.2, 1.4, -0.2, 0, Math.PI * 2); ctx.fill();
    }

    if (!isFruit) {
      for (let s = -1; s <= 1; s += 2) {
        ctx.save(); ctx.translate(27 + (s > 0 ? 4 : 0), 80); ctx.rotate(s * 0.45);
        const lg = ctx.createLinearGradient(-7, -4, 7, 4);
        lg.addColorStop(0, '#4ade80'); lg.addColorStop(1, '#15803d');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.ellipse(0, 0, 8.5, 4.4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#bbf7d0'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.stroke();
        ctx.restore();
      }
    } else {
      const berries = [[24, 79, '#f43f5e'], [31, 82, '#fb7185'], [28, 75, '#e11d48']];
      berries.forEach(([bx, by, col]) => {
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(bx, by, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.58)'; ctx.beginPath(); ctx.arc(bx - 1.2, by - 1.2, 1.4, 0, Math.PI * 2); ctx.fill();
      });
    }

    ctx.fillStyle = 'rgba(9, 13, 22, 0.42)';
    ctx.font = '900 14.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(isFruit ? 'BERRY' : 'MINT', 67, 84.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(isFruit ? 'BERRY' : 'MINT', 66, 83.5);

    drawGlossSweep(ctx, 15, 25, 86, 68, 0.28);
    ctx.restore();

    ctx.strokeStyle = shadeHex(c3, -0.45); ctx.lineWidth = 1.4;
    rRect(ctx, 15, 25, 86, 68, 10); ctx.stroke();
    drawInnerBevel(ctx, 15, 25, 86, 68, 10, 0.36, 0.24);
  };

  // --- 2. BATON CZEKOLADOWY / ORZECHOWY ---
  SHAPE_DRAWERS.bar = function (ctx, p) {
    const isNut = p.id === 'bar_nut';
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;

    drawContactShadow(ctx, 60, 86, 48, 10, 0.36);

    ctx.save();
    ctx.translate(60, 61);
    ctx.rotate(-0.18);

    drawFoilCrimp(ctx, -46, -21, 42, true, 9, -6.5, shadeHex(c1, 0.3), shadeHex(c3, -0.35));
    drawFoilCrimp(ctx, 46, -21, 42, true, 9, 6.5, shadeHex(c1, 0.3), shadeHex(c3, -0.35));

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

    const banG = ctx.createLinearGradient(-34, -14, 34, 14);
    banG.addColorStop(0, shadeHex(c2, -0.15));
    banG.addColorStop(0.5, shadeHex(c2, 0.35));
    banG.addColorStop(1, shadeHex(c2, -0.18));
    ctx.fillStyle = banG;
    ctx.beginPath();
    ctx.moveTo(-38, -12); ctx.lineTo(18, -15); ctx.lineTo(14, 13); ctx.lineTo(-42, 15);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.1; ctx.stroke();

    if (isNut) {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.ellipse(29, 3, 15, 10, -0.2, 0, Math.PI * 2); ctx.fill();
      [[24, -3, 7.5], [34, 5, 6.8]].forEach(([nx, ny, nr]) => {
        const ng = ctx.createRadialGradient(nx - 2, ny - 2, 1, nx, ny, nr);
        ng.addColorStop(0, '#fcd34d'); ng.addColorStop(0.45, '#b45309'); ng.addColorStop(1, '#451a03');
        ctx.fillStyle = ng;
        ctx.beginPath(); ctx.ellipse(nx, ny, nr, nr * 0.84, 0.3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath(); ctx.ellipse(nx - 3, ny + 2, nr * 0.38, nr * 0.28, -0.5, 0, Math.PI * 2); ctx.fill();
      });
    } else {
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

    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.font = '900 13.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(isNut ? 'ORZECH' : 'CHOCO', -11, 5.5);
    ctx.fillStyle = c3;
    ctx.fillText(isNut ? 'ORZECH' : 'CHOCO', -12, 4.5);

    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(-46, -15, 92, 4.5);
    drawGlossSweep(ctx, -46, -22, 92, 44, 0.25);
    ctx.restore();

    ctx.strokeStyle = 'rgba(15,8,4,0.62)'; ctx.lineWidth = 1.3;
    rRect(ctx, -46, -22, 92, 44, 5); ctx.stroke();
    ctx.restore();
  };

  // --- 3. WAFELEK WANILIOWY ---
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

    ctx.fillStyle = '#d9913b';
    rRect(ctx, 14, -14, 28, 28, 2); ctx.fill();
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1.25;
    for (let k = -24; k < 34; k += 5.5) {
      ctx.beginPath(); ctx.moveTo(14 + k, -14); ctx.lineTo(14 + k + 18, 14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(14 + k + 18, -14); ctx.lineTo(14 + k, 14); ctx.stroke();
    }
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(14, 9, 28, 3);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(14, 12, 28, 2);

    ctx.fillStyle = '#78350f';
    rRect(ctx, -43, -14, 53, 28, 4); ctx.fill();
    ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = '#fffbeb';
    ctx.font = '900 13px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('WAFEL', -16.5, 4.5);

    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fillRect(-47, -17, 94, 4);
    drawGlossSweep(ctx, -47, -22, 94, 44, 0.22);
    ctx.restore();

    ctx.strokeStyle = 'rgba(69,26,3,0.65)'; ctx.lineWidth = 1.2;
    rRect(ctx, -47, -22, 94, 44, 4); ctx.stroke();
    ctx.restore();
  };

  // --- 4. LIZAK COLA ---
  SHAPE_DRAWERS.lollipop = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 111, 20, 4.5, 0.30);

    const stickG = ctx.createLinearGradient(56.5, 0, 63.5, 0);
    stickG.addColorStop(0, '#cbd5e1'); stickG.addColorStop(0.4, '#ffffff'); stickG.addColorStop(1, '#94a3b8');
    ctx.fillStyle = stickG;
    rRect(ctx, 57, 68, 6, 44, 2.5); ctx.fill();
    ctx.strokeStyle = 'rgba(51,65,85,0.35)'; ctx.lineWidth = 0.8; ctx.stroke();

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

    const ballG = ctx.createRadialGradient(48, 32, 3, 60, 44, 30);
    ballG.addColorStop(0, '#fca5a5');
    ballG.addColorStop(0.26, c1);
    ballG.addColorStop(0.75, c3);
    ballG.addColorStop(1, '#2b0606');
    ctx.fillStyle = ballG;
    ctx.beginPath(); ctx.arc(60, 44, 27, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.beginPath(); ctx.arc(60, 44, 26.5, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = hexToRgba(c2, 0.72); ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(60, 44, 15, 0.3, Math.PI * 1.4);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.24)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(30, 48); ctx.quadraticCurveTo(60, 56, 90, 45); ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.beginPath(); ctx.ellipse(49, 31, 8.5, 4.2, -0.58, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(254,240,138,0.34)';
    ctx.beginPath(); ctx.ellipse(69, 57, 7, 2.8, -0.45, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.52)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(60, 44, 28.2, 0, Math.PI * 2); ctx.stroke();

    ctx.fillStyle = '#eab308';
    rRect(ctx, 54, 69, 12, 3.6, 1.5); ctx.fill();
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 0.8; ctx.stroke();
  };

  // --- 5. BILET KOMUNIKACJI ZTM ---
  SHAPE_DRAWERS.ticket = function (ctx, p) {
    const is90 = p.id === 'ticket_90';
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;

    drawContactShadow(ctx, 60, 96, 48, 8, 0.30);

    ctx.save();
    ctx.translate(60, 60);
    ctx.rotate(-0.04);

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

    ctx.strokeStyle = hexToRgba(c1, 0.14); ctx.lineWidth = 0.8;
    for (let gx = -48; gx <= 48; gx += 7) {
      ctx.beginPath(); ctx.moveTo(gx, -30); ctx.lineTo(gx + 16, 30); ctx.stroke();
    }

    const headG = ctx.createLinearGradient(-48, -30, 48, -14);
    headG.addColorStop(0, c3); headG.addColorStop(0.5, c1); headG.addColorStop(1, c3);
    ctx.fillStyle = headG;
    ctx.fillRect(-48, -30, 96, 16);

    const holoG = ctx.createLinearGradient(29, -30, 39, 30);
    holoG.addColorStop(0, '#cbd5e1'); holoG.addColorStop(0.25, '#93c5fd');
    holoG.addColorStop(0.5, '#fde047'); holoG.addColorStop(0.75, '#f472b6'); holoG.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = holoG;
    ctx.fillRect(30, -30, 8, 60);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let hy = -26; hy < 28; hy += 8) ctx.fillRect(30, hy, 8, 2);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 10px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('ZTM BILET', -42, -18.5);

    ctx.fillStyle = c3;
    ctx.font = '900 25px "Space Grotesk", monospace'; ctx.textAlign = 'left';
    ctx.fillText(is90 ? '90' : '20', -43, 10.5);
    ctx.font = '900 10.5px "Space Grotesk", sans-serif';
    ctx.fillText('MIN', -9, 3);
    ctx.fillStyle = '#334155'; ctx.font = '800 6.8px monospace';
    ctx.fillText(is90 ? 'SIEĆ' : 'STR.A', -9, 11.5);

    drawMiniBarcode(ctx, -42, 18.5, 66, 9);
    ctx.restore();

    ctx.strokeStyle = hexToRgba(c3, 0.72); ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.restore();
  };

  // --- 6. ZAPALNICZKA GAZOWA ---
  SHAPE_DRAWERS.lighter = function (ctx, p) {
    const c1 = p.col1, c3 = p.col3;
    drawContactShadow(ctx, 60, 110, 26, 5.5, 0.36);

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

    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(58.5, 37, 3, 73);
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fillRect(46.5, 42, 2.2, 66);

    ctx.fillStyle = hexToRgba(c3, 0.36);
    ctx.fillRect(39, 57, 42, 53);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.ellipse(60, 57, 20, 2.5, 0, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.fillRect(43, 39, 6, 68);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(72, 39, 3, 68);
    ctx.restore();

    ctx.strokeStyle = 'rgba(15,23,42,0.65)'; ctx.lineWidth = 1.25;
    rRect(ctx, 39, 37, 42, 73, 7); ctx.stroke();

    ctx.fillStyle = '#1e293b';
    rRect(ctx, 39, 31, 42, 9, 2); ctx.fill();

    const trigG = ctx.createLinearGradient(62, 21, 79, 32);
    trigG.addColorStop(0, '#f87171'); trigG.addColorStop(1, '#991b1b');
    ctx.fillStyle = trigG;
    rRect(ctx, 63, 22, 16, 10, 3); ctx.fill();
    ctx.strokeStyle = '#450a0a'; ctx.lineWidth = 0.9; ctx.stroke();

    const metG = drawMetallicSheenVertical(ctx, 40, 12, 24, 21, '#cbd5e1', '#64748b', 0.55);
    ctx.fillStyle = metG;
    rRect(ctx, 40, 12, 24, 21, 4); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.1; ctx.stroke();

    ctx.fillStyle = '#0f172a';
    rRect(ctx, 46, 15, 9, 10, 3); ctx.fill();
    ctx.fillStyle = '#eab308';
    ctx.fillRect(49.2, 21.5, 2.6, 3.5);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(43.2, 19, 1.3, 0, Math.PI * 2);
    ctx.arc(43.2, 24, 1.3, 0, Math.PI * 2);
    ctx.arc(58.2, 24, 1.3, 0, Math.PI * 2);
    ctx.fill();

    const wx = 65, wy = 20, wr = 6.2;
    ctx.fillStyle = '#334155';
    for (let t = 0; t < 10; t++) {
      const a = (t / 10) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(wx + Math.cos(a) * wr, wy + Math.sin(a) * wr, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
    const whG = ctx.createRadialGradient(wx - 1.2, wy - 1.2, 1, wx, wy, wr);
    whG.addColorStop(0, '#f8fafc'); whG.addColorStop(0.7, '#94a3b8'); whG.addColorStop(1, '#475569');
    ctx.fillStyle = whG;
    ctx.beginPath(); ctx.arc(wx, wy, wr - 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(wx, wy, 1.6, 0, Math.PI * 2); ctx.fill();
  };

  // --- 7. PAPIEROSY 2.5D ---
  SHAPE_DRAWERS.cig = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    const isGreen = p.id === 'cig_green';
    const x = 26, y = 14, w = 64, h = 94, dx = 7;

    drawContactShadow(ctx, 62, 109, 38, 6.5, 0.38);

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

    const frontG = ctx.createLinearGradient(x, y, x + w, y + h);
    frontG.addColorStop(0, '#ffffff');
    frontG.addColorStop(0.65, c2);
    frontG.addColorStop(1, shadeHex(c2, -0.12));
    ctx.fillStyle = frontG;
    rRect(ctx, x, y, w, h, 4.5); ctx.fill();

    ctx.save();
    rRect(ctx, x, y, w, h, 4.5); ctx.clip();

    const topG = ctx.createLinearGradient(x, y, x + w, y + 44);
    topG.addColorStop(0, shadeHex(c1, 0.25));
    topG.addColorStop(0.55, c1);
    topG.addColorStop(1, c3);
    ctx.fillStyle = topG;
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + 36);
    ctx.lineTo(x + w * 0.5, y + 48); ctx.lineTo(x, y + 36);
    ctx.closePath(); ctx.fill();

    ctx.strokeStyle = '#eab308'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y + 36); ctx.lineTo(x + w * 0.5, y + 48); ctx.lineTo(x + w, y + 36);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(0,0,0,0.34)'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(x, y + 29); ctx.lineTo(x + w, y + 29); ctx.stroke();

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

    ctx.fillStyle = '#0f172a';
    ctx.font = '900 9.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(p.id === 'cig_red' ? 'CLASSIC RED' : (p.id === 'cig_blue' ? 'SILVER BLUE' : 'MINT CLICK'), x + w * 0.5, y + 61);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 5, y + 69, w - 10, 20);
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.8;
    ctx.strokeRect(x + 5, y + 69, w - 10, 20);
    ctx.fillStyle = '#0f172a'; ctx.font = '800 6.8px Inter, sans-serif';
    ctx.fillText('PALENIE SZKODZI', x + w * 0.5, y + 77.5);
    ctx.fillStyle = '#dc2626'; ctx.font = '900 6.8px "Space Grotesk", sans-serif';
    ctx.fillText('TYLKO 18+', x + w * 0.5, y + 85.5);

    drawGlossSweep(ctx, x, y, w, h, 0.30);
    ctx.restore();

    ctx.strokeStyle = 'rgba(15,23,42,0.58)'; ctx.lineWidth = 1.25;
    rRect(ctx, x, y, w, h, 4.5); ctx.stroke();
  };

  // --- 8. PAPIEROSY SLIM 100s ---
  SHAPE_DRAWERS.cig_slim = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    const x = 35, y = 10, w = 46, h = 100, dx = 5;

    drawContactShadow(ctx, 60, 111, 29, 5.5, 0.34);

    ctx.fillStyle = shadeHex(c3, -0.2);
    ctx.beginPath();
    ctx.moveTo(x + w, y + 3); ctx.lineTo(x + w + dx, y + 5.5);
    ctx.lineTo(x + w + dx, y + h - 2); ctx.lineTo(x + w, y + h);
    ctx.closePath(); ctx.fill();

    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, c2); g.addColorStop(1, shadeHex(c1, 0.65));
    ctx.fillStyle = g;
    rRect(ctx, x, y, w, h, 4); ctx.fill();

    ctx.save();
    rRect(ctx, x, y, w, h, 4); ctx.clip();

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

  // --- 9. E-PET JEDNORAZOWY ---
  SHAPE_DRAWERS.vape = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    const isMango = p.id === 'vape_mango';
    const isMelon = p.id === 'vape_melon';
    const flavorTxt = isMango ? 'MANGO' : (isMelon ? 'ARBUZ' : 'ICE MINT');

    drawContactShadow(ctx, 60, 111, 24, 5, 0.36);

    const tipG = ctx.createLinearGradient(46, 8, 74, 8);
    tipG.addColorStop(0, '#090d16'); tipG.addColorStop(0.35, '#334155'); tipG.addColorStop(1, '#090d16');
    ctx.fillStyle = tipG;
    ctx.beginPath();
    ctx.moveTo(49, 10); ctx.quadraticCurveTo(60, 7, 71, 10);
    ctx.lineTo(74, 28); ctx.lineTo(46, 28); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#020617';
    ctx.beginPath(); ctx.ellipse(60, 10.5, 6, 1.8, 0, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = drawMetallicSheenVertical(ctx, 43, 25, 34, 5, '#cbd5e1', '#475569', 0.5);
    rRect(ctx, 43, 25, 34, 5, 1.5); ctx.fill();

    const bodyG = ctx.createLinearGradient(39, 29, 81, 109);
    bodyG.addColorStop(0, shadeHex(c2, 0.15));
    bodyG.addColorStop(0.28, c1);
    bodyG.addColorStop(0.76, c3);
    bodyG.addColorStop(1, shadeHex(c3, -0.35));
    ctx.fillStyle = bodyG;
    rRect(ctx, 39, 29, 42, 80, 13); ctx.fill();

    ctx.save();
    rRect(ctx, 39, 29, 42, 80, 13); ctx.clip();

    const sheenG = ctx.createLinearGradient(39, 29, 81, 29);
    sheenG.addColorStop(0, 'rgba(0,0,0,0.34)');
    sheenG.addColorStop(0.22, 'rgba(255,255,255,0.38)');
    sheenG.addColorStop(0.38, 'rgba(255,255,255,0.06)');
    sheenG.addColorStop(0.84, 'rgba(0,0,0,0.12)');
    sheenG.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = sheenG;
    ctx.fillRect(39, 29, 42, 80);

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

  // --- 10. LIQUID 10ML ---
  SHAPE_DRAWERS.liquid = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    const lbl = p.id === 'liq_berry' ? 'JAGODA' : (p.id === 'liq_tobacco' ? 'TYTOŃ' : 'COLA');

    drawContactShadow(ctx, 60, 110, 26, 5.5, 0.36);

    ctx.fillStyle = '#475569';
    ctx.beginPath(); ctx.moveTo(56, 10); ctx.lineTo(64, 10); ctx.lineTo(67, 24); ctx.lineTo(53, 24); ctx.closePath(); ctx.fill();
    const capG = drawMetallicSheenVertical(ctx, 45, 22, 30, 16, '#334155', '#0f172a', 0.35);
    ctx.fillStyle = capG;
    rRect(ctx, 45, 22, 30, 16, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 0.8;
    for (let rx = 48; rx <= 72; rx += 3) {
      ctx.beginPath(); ctx.moveTo(rx, 24); ctx.lineTo(rx, 36); ctx.stroke();
    }
    ctx.fillStyle = c1; rRect(ctx, 46, 37.5, 28, 3.2, 1); ctx.fill();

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
    const liqG = ctx.createLinearGradient(36, 50, 84, 108);
    liqG.addColorStop(0, shadeHex(c1, 0.25)); liqG.addColorStop(0.7, c1); liqG.addColorStop(1, c3);
    ctx.fillStyle = liqG; ctx.globalAlpha = 0.85;
    ctx.fillRect(36, 52, 48, 58);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.ellipse(60, 52, 22, 2.5, 0, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(36, 58, 48, 41);
    ctx.fillStyle = c1; ctx.fillRect(36, 58, 48, 10);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 6.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('E-LIQUID 18+', 60, 65.5);
    ctx.fillStyle = c2; ctx.font = '900 9.5px "Space Grotesk", sans-serif';
    ctx.fillText(lbl, 60, 80);
    ctx.fillStyle = '#94a3b8'; ctx.font = '700 6.2px monospace';
    ctx.fillText('10ml · 12mg', 60, 91.5);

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

  // --- 11. MAŁPKA 100ML ---
  SHAPE_DRAWERS.malpka = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    const isPure = p.id === 'malpka_pure';
    const isLemon = p.id === 'malpka_lemon';
    const isCherry = p.id === 'malpka_cherry';
    const title = isPure ? 'CZYSTA' : (isLemon ? 'CYTRYNA' : (isCherry ? 'WIŚNIA' : 'ORZECH'));
    const pctTxt = isPure ? '40% VOL' : '30% VOL';

    drawContactShadow(ctx, 60, 111, 31, 6, 0.40);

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

    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.beginPath(); ctx.ellipse(60, 39.5, 12, 2.2, 0, 0, Math.PI * 2); ctx.fill();

    const baseG = ctx.createLinearGradient(34, 101, 86, 110);
    baseG.addColorStop(0, 'rgba(255,255,255,0.65)');
    baseG.addColorStop(0.5, 'rgba(148,163,184,0.55)');
    baseG.addColorStop(1, 'rgba(30,41,59,0.72)');
    ctx.fillStyle = baseG;
    ctx.fillRect(32, 102, 56, 9);

    const lblG = ctx.createLinearGradient(39, 52, 81, 96);
    lblG.addColorStop(0, '#fffdf5'); lblG.addColorStop(1, '#f1e7cf');
    ctx.fillStyle = lblG;
    rRect(ctx, 39, 52, 42, 44, 3.5); ctx.fill();
    ctx.strokeStyle = '#b45309'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = hexToRgba(c2, 0.85); ctx.lineWidth = 0.7;
    rRect(ctx, 41.2, 54.2, 37.6, 39.6, 2); ctx.stroke();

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

    ctx.fillStyle = 'rgba(255,255,255,0.48)';
    ctx.fillRect(35.5, 48, 3.8, 54);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(80, 48, 2.6, 54);
    ctx.restore();

    traceBottle();
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.68)'; ctx.lineWidth = 1.3; ctx.stroke();

    ctx.fillStyle = drawMetallicSheenVertical(ctx, 50, 9, 20, 13, isPure ? '#0284c7' : '#dc2626', isPure ? '#0c4a6e' : '#7f1d1d', 0.45);
    rRect(ctx, 50, 9, 20, 13, 2.5); ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.55)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(50, 18.5, 20, 1.4);

    ctx.fillStyle = '#fef2f2';
    ctx.fillRect(57, 9, 6, 22);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(57, 9, 2.2, 22);
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(61.2, 13, 1.8, 12);
    ctx.strokeStyle = 'rgba(127,29,29,0.55)'; ctx.lineWidth = 0.6;
    ctx.strokeRect(57, 9, 6, 22);

    drawDroplets(ctx, [[39, 46, 1.8], [79, 45, 2.1], [83, 76, 1.7], [36, 86, 1.9]]);
  };

  // --- 12. PUSZKA ALUMINIOWA 330ML ---
  SHAPE_DRAWERS.can = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    const isCola = p.id === 'drink_cola';
    const isZero = p.id === 'energy_zero';

    drawContactShadow(ctx, 60, 109, 31, 6, 0.40);

    ctx.fillStyle = drawMetallicSheenVertical(ctx, 35, 101, 50, 8, '#cbd5e1', '#475569', 0.45);
    ctx.beginPath(); ctx.moveTo(32, 101); ctx.lineTo(88, 101); ctx.lineTo(83, 109); ctx.lineTo(37, 109); ctx.closePath(); ctx.fill();

    const cylG = drawMetallicSheenVertical(ctx, 32, 22, 56, 80, c1, c3, isZero ? 0.15 : 0.40);
    ctx.fillStyle = cylG;
    rRect(ctx, 32, 22, 56, 81, 4); ctx.fill();

    ctx.save();
    rRect(ctx, 32, 22, 56, 81, 4); ctx.clip();

    if (isCola) {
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
      ctx.fillStyle = isZero ? '#e0f2fe' : '#090d16';
      ctx.fillRect(32, 22, 56, 81);
      ctx.fillStyle = hexToRgba(c2, 0.20);
      ctx.beginPath(); ctx.moveTo(32, 34); ctx.lineTo(88, 22); ctx.lineTo(88, 44); ctx.lineTo(32, 56); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(32, 72); ctx.lineTo(88, 60); ctx.lineTo(88, 82); ctx.lineTo(32, 94); ctx.closePath(); ctx.fill();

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

    const wrapGlow = ctx.createLinearGradient(32, 22, 88, 22);
    wrapGlow.addColorStop(0, 'rgba(0,0,0,0.34)');
    wrapGlow.addColorStop(0.24, 'rgba(255,255,255,0.32)');
    wrapGlow.addColorStop(0.36, 'rgba(255,255,255,0.04)');
    wrapGlow.addColorStop(0.86, 'rgba(0,0,0,0.12)');
    wrapGlow.addColorStop(1, 'rgba(0,0,0,0.40)');
    ctx.fillStyle = wrapGlow;
    ctx.fillRect(32, 22, 56, 81);
    ctx.restore();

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

    drawDroplets(ctx, [[39, 34, 2.0], [45, 74, 1.8], [76, 40, 2.2], [81, 66, 1.6], [70, 88, 1.9], [41, 52, 1.5]]);
  };

  // --- 13. BUTELKA PET 500ML ---
  SHAPE_DRAWERS.bottle = function (ctx, p) {
    const isJuice = p.id === 'drink_juice';
    const c1 = p.col1, c3 = p.col3;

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

    const fillG = ctx.createLinearGradient(34, 34, 86, 108);
    if (isJuice) {
      fillG.addColorStop(0, '#fb923c'); fillG.addColorStop(0.5, '#f97316'); fillG.addColorStop(1, '#c2410c');
    } else {
      fillG.addColorStop(0, 'rgba(186,230,253,0.58)'); fillG.addColorStop(0.5, 'rgba(56,189,248,0.36)'); fillG.addColorStop(1, 'rgba(2,132,199,0.52)');
    }
    ctx.fillStyle = fillG;
    ctx.fillRect(32, 34, 56, 76);

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath(); ctx.ellipse(60, 34.5, 16, 2.6, 0, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = isJuice ? 'rgba(154,52,18,0.28)' : 'rgba(255,255,255,0.46)';
    ctx.lineWidth = 1.4;
    [45, 51, 91, 97].forEach((ry) => {
      ctx.beginPath(); ctx.moveTo(35, ry); ctx.quadraticCurveTo(60, ry + 3, 85, ry); ctx.stroke();
    });

    const lblG = ctx.createLinearGradient(34, 56, 86, 86);
    lblG.addColorStop(0, isJuice ? '#fffbeb' : '#f0f9ff');
    lblG.addColorStop(0.5, '#ffffff');
    lblG.addColorStop(1, isJuice ? '#fed7aa' : '#bae6fd');
    ctx.fillStyle = lblG;
    ctx.fillRect(34, 56, 52, 30);
    ctx.fillStyle = c3; ctx.fillRect(34, 56, 52, 4); ctx.fillRect(34, 83, 52, 3);

    if (isJuice) {
      ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(46, 71, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(46, 71, 5.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fb923c'; ctx.beginPath(); ctx.arc(46, 71, 4.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9a3412'; ctx.font = '900 9.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('100%', 56, 70);
      ctx.font = '800 6.8px Inter, sans-serif'; ctx.fillText('SOK', 56, 78.5);
    } else {
      ctx.fillStyle = '#0284c7';
      ctx.beginPath(); ctx.moveTo(41, 77); ctx.lineTo(52, 63); ctx.lineTo(60, 72); ctx.lineTo(69, 64); ctx.lineTo(79, 77); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(49, 67); ctx.lineTo(52, 63); ctx.lineTo(55, 67); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#0369a1'; ctx.font = '900 8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('ŹRÓDLANA', 60, 81.5);
    }

    ctx.fillStyle = 'rgba(255,255,255,0.44)';
    ctx.fillRect(39, 36, 5.5, 68);
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.fillRect(77, 36, 3, 68);
    ctx.restore();

    tracePet();
    ctx.strokeStyle = 'rgba(15,23,42,0.52)'; ctx.lineWidth = 1.25; ctx.stroke();

    ctx.fillStyle = drawMetallicSheenVertical(ctx, 49, 8, 22, 11, c1, c3, 0.35);
    rRect(ctx, 49, 8, 22, 11, 2.5); ctx.fill();
    ctx.strokeStyle = shadeHex(c3, -0.35); ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = c3; rRect(ctx, 49.5, 18.2, 21, 2.2, 1); ctx.fill();

    drawDroplets(ctx, [[41, 42, 1.9], [79, 49, 2.1], [43, 94, 1.7], [77, 92, 1.8]]);
  };

  // --- 14. KUBEK KAWY NA WYNOS ---
  SHAPE_DRAWERS.coffee = function (ctx, p) {
    const isLatte = p.id === 'coffee_latte';
    const c2 = p.col2, c3 = p.col3;

    drawContactShadow(ctx, 60, 111, 28, 5.5, 0.38);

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

    const slG = ctx.createLinearGradient(32, 54, 88, 54);
    slG.addColorStop(0, shadeHex(c3, -0.25));
    slG.addColorStop(0.32, isLatte ? '#d6a26d' : '#57463c');
    slG.addColorStop(0.72, isLatte ? '#a8723e' : '#322925');
    slG.addColorStop(1, '#1c1512');
    ctx.fillStyle = slG;
    ctx.fillRect(30, 52, 60, 35);

    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1;
    for (let kx = 34; kx <= 86; kx += 4) {
      ctx.beginPath(); ctx.moveTo(kx, 52); ctx.lineTo(kx, 87); ctx.stroke();
    }

    ctx.fillStyle = '#fffbeb';
    ctx.beginPath(); ctx.arc(60, 69.5, 13.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#451a03';
    ctx.beginPath(); ctx.ellipse(60, 66.5, 5.2, 7.2, 0.35, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fef3c7'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(58, 61); ctx.quadraticCurveTo(61, 66.5, 62, 72); ctx.stroke();
    ctx.fillStyle = '#78350f'; ctx.font = '900 5.4px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(isLatte ? 'LATTE' : 'BLACK', 60, 79.5);

    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(30, 33, 60, 5.5);
    ctx.restore();

    traceCup();
    ctx.strokeStyle = 'rgba(28, 21, 18, 0.62)'; ctx.lineWidth = 1.25; ctx.stroke();

    const lidCol1 = isLatte ? '#f8fafc' : '#334155';
    const lidCol2 = isLatte ? '#cbd5e1' : '#0f172a';
    const lidG = ctx.createLinearGradient(25, 22, 95, 22);
    lidG.addColorStop(0, lidCol2); lidG.addColorStop(0.32, isLatte ? '#ffffff' : '#64748b');
    lidG.addColorStop(0.75, lidCol1); lidG.addColorStop(1, lidCol2);

    ctx.fillStyle = lidG;
    rRect(ctx, 25, 26, 70, 9, 3.5); ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.55)'; ctx.lineWidth = 1.15; ctx.stroke();

    ctx.fillStyle = lidG;
    ctx.beginPath();
    ctx.moveTo(31, 26); ctx.lineTo(35, 18); ctx.lineTo(85, 18); ctx.lineTo(89, 26);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#090d16';
    rRect(ctx, 68, 19.5, 9, 3.2, 1.4); ctx.fill();
  };

  // --- 15. HERBATA Z CYTRYNĄ NA WYNOS ---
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
    const slG = ctx.createLinearGradient(32, 54, 88, 54);
    slG.addColorStop(0, '#14532d'); slG.addColorStop(0.32, '#22c55e'); slG.addColorStop(0.75, '#15803d'); slG.addColorStop(1, '#052e16');
    ctx.fillStyle = slG; ctx.fillRect(30, 53, 60, 34);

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

    const lidG = ctx.createLinearGradient(25, 22, 95, 22);
    lidG.addColorStop(0, '#cbd5e1'); lidG.addColorStop(0.32, '#ffffff'); lidG.addColorStop(1, '#94a3b8');
    ctx.fillStyle = lidG; rRect(ctx, 25, 26, 70, 9, 3.5); ctx.fill();
    ctx.strokeStyle = 'rgba(51,65,85,0.55)'; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(31, 26); ctx.lineTo(35, 18); ctx.lineTo(85, 18); ctx.lineTo(89, 26); ctx.closePath(); ctx.fill(); ctx.stroke();

    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(81, 34); ctx.quadraticCurveTo(91, 46, 88, 60); ctx.stroke();
    ctx.save(); ctx.translate(88, 66); ctx.rotate(0.14);
    ctx.fillStyle = '#fef08a'; rRect(ctx, -6, -7, 12, 14, 1.5); ctx.fill();
    ctx.strokeStyle = '#a16207'; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.fillStyle = '#15803d'; ctx.font = '900 5.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('TEA', 0, 2);
    ctx.restore();
  };

  // --- 16. DZIENNIK PORANNY ---
  SHAPE_DRAWERS.newspaper = function (ctx, p) {
    drawContactShadow(ctx, 62, 108, 44, 6.5, 0.36);

    ctx.fillStyle = '#94a3b8';
    rRect(ctx, 22, 16, 80, 92, 2); ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    rRect(ctx, 19.5, 14, 80, 92, 2); ctx.fill();

    const newsG = ctx.createLinearGradient(16, 12, 96, 104);
    newsG.addColorStop(0, '#f1efe8'); newsG.addColorStop(0.55, '#e2dfd5'); newsG.addColorStop(1, '#c9c4b8');
    ctx.fillStyle = newsG;
    rRect(ctx, 16, 12, 80, 92, 2.5); ctx.fill();

    ctx.save();
    rRect(ctx, 16, 12, 80, 92, 2.5); ctx.clip();
    drawPaperGrain(ctx, 16, 12, 80, 92, 28, 0.06);

    ctx.fillStyle = '#b91c1c'; ctx.fillRect(20, 16, 72, 15);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 9.5px "Space Grotesk", serif'; ctx.textAlign = 'center';
    ctx.fillText('DZIENNIK', 56, 27);
    ctx.fillStyle = '#0f172a'; ctx.fillRect(20, 33, 72, 1.4);

    ctx.fillStyle = '#0f172a'; ctx.font = '900 7.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('NOWY KIOSK HITEM!', 20, 42.5);

    const phG = ctx.createLinearGradient(20, 46, 20, 72);
    phG.addColorStop(0, '#94a3b8'); phG.addColorStop(1, '#334155');
    ctx.fillStyle = phG; ctx.fillRect(20, 46, 38, 26);
    ctx.fillStyle = '#1e293b'; ctx.fillRect(24, 54, 14, 18); ctx.fillRect(41, 50, 13, 22);
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(27, 57, 3, 3); ctx.fillRect(32, 57, 3, 3); ctx.fillRect(44, 54, 3, 3);

    ctx.fillStyle = '#334155';
    for (let y = 47; y <= 70; y += 3.8) ctx.fillRect(62, y, (y % 7 < 3 ? 28 : 22), 1.8);
    for (let y = 76; y <= 97; y += 3.8) {
      ctx.fillRect(20, y, 34, 1.7);
      ctx.fillRect(58, y, (y > 93 ? 20 : 33), 1.7);
    }

    ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(16, 57, 80, 2.2);
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(16, 59.2, 80, 1.4);
    ctx.restore();

    ctx.strokeStyle = 'rgba(30,41,59,0.52)'; ctx.lineWidth = 1.15;
    rRect(ctx, 16, 12, 80, 92, 2.5); ctx.stroke();
  };

  // --- 17. MAGAZYN MOTO & RETRO / KRZYŻÓWKI PANORAMICZNE ---
  SHAPE_DRAWERS.magazine = function (ctx, p) {
    const isCross = p.id === 'crossword';
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;

    drawContactShadow(ctx, 61, 108, 43, 6.5, 0.36);

    ctx.fillStyle = '#f8fafc'; rRect(ctx, 21, 14, 80, 92, 3); ctx.fill();
    ctx.fillStyle = shadeHex(c3, -0.3); ctx.fillRect(16, 12, 5, 92);

    const covG = ctx.createLinearGradient(18, 12, 98, 104);
    covG.addColorStop(0, shadeHex(c1, 0.18)); covG.addColorStop(0.6, c1); covG.addColorStop(1, c3);
    ctx.fillStyle = covG;
    rRect(ctx, 18, 12, 80, 92, 3); ctx.fill();

    ctx.save();
    rRect(ctx, 18, 12, 80, 92, 3); ctx.clip();

    if (isCross) {
      ctx.fillStyle = '#b91c1c'; ctx.fillRect(18, 12, 80, 22);
      ctx.fillStyle = '#fef08a'; ctx.font = '900 10px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('KRZYŻÓWKI', 58, 26.5);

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
      ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(85, 39, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fef08a'; ctx.font = '900 6.2px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('100', 85, 39); ctx.fillText('STR.', 85, 45);
    } else {
      ctx.fillStyle = '#090d16'; ctx.fillRect(18, 12, 80, 24);
      ctx.fillStyle = c2; ctx.font = 'italic 900 13px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('MOTO ’89', 58, 29);

      const skyG = ctx.createLinearGradient(22, 40, 22, 88);
      skyG.addColorStop(0, '#0284c7'); skyG.addColorStop(0.65, '#f97316'); skyG.addColorStop(1, '#1e293b');
      ctx.fillStyle = skyG; ctx.fillRect(22, 40, 72, 52);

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

  // --- 18. ZDRAPKA 18+ ---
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

    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 65, a, a + 0.14); ctx.closePath(); ctx.fill();
    }

    ctx.strokeStyle = c2; ctx.lineWidth = 1.6;
    rRect(ctx, -44, -30, 88, 60, 4); ctx.stroke();

    ctx.fillStyle = c2; ctx.font = '900 10px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(is10 ? 'ZŁOTY MECEPY' : 'SZCZĘŚLIWY LOS', -40, -18);
    ctx.fillStyle = '#090d16'; rRect(ctx, 22, -28, 19, 13, 3); ctx.fill();
    ctx.fillStyle = '#fde047'; ctx.font = '900 8.5px "Space Grotesk", monospace'; ctx.textAlign = 'center';
    ctx.fillText(is10 ? '10zł' : '5zł', 31.5, -18.5);

    const foilG = ctx.createLinearGradient(-40, -10, 40, 22);
    foilG.addColorStop(0, '#94a3b8'); foilG.addColorStop(0.28, '#f1f5f9');
    foilG.addColorStop(0.54, '#cbd5e1'); foilG.addColorStop(0.80, '#f8fafc'); foilG.addColorStop(1, '#64748b');
    ctx.fillStyle = foilG;
    rRect(ctx, -40, -10, 80, 32, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.45)'; ctx.lineWidth = 1; ctx.stroke();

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

  // --- 19. BATERIE AA ---
  SHAPE_DRAWERS.batteries = function (ctx, p) {
    drawContactShadow(ctx, 60, 111, 44, 6, 0.36);

    const cardG = ctx.createLinearGradient(14, 10, 106, 108);
    cardG.addColorStop(0, '#1e293b');
    cardG.addColorStop(0.35, '#0f172a');
    cardG.addColorStop(1, '#090d16');
    ctx.fillStyle = cardG;
    rRect(ctx, 14, 10, 92, 98, 7); ctx.fill();

    ctx.save();
    rRect(ctx, 14, 10, 92, 98, 7); ctx.clip();

    const headG = ctx.createLinearGradient(14, 10, 106, 36);
    headG.addColorStop(0, '#eab308'); headG.addColorStop(0.55, '#fde047'); headG.addColorStop(1, '#ca8a04');
    ctx.fillStyle = headG;
    ctx.fillRect(14, 10, 92, 24);

    ctx.fillStyle = 'rgba(4, 8, 14, 0.85)';
    rRect(ctx, 48, 14, 24, 6.5, 3.2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 0.8; ctx.stroke();

    ctx.fillStyle = '#090d16'; ctx.font = '900 8px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('ALKALINE PRO', 19, 30.5);
    ctx.fillStyle = '#991b1b'; ctx.font = '900 8.5px "Space Grotesk", monospace'; ctx.textAlign = 'right';
    ctx.fillText('4× AA', 101, 30.5);

    for (let i = 0; i < 4; i++) {
      const bx = 21 + i * 20.5;
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      rRect(ctx, bx + 2, 41, 16, 61, 2.5); ctx.fill();

      ctx.fillStyle = drawMetallicSheenVertical(ctx, bx + 4.5, 38, 7, 3.5, '#e2e8f0', '#64748b', 0.55);
      rRect(ctx, bx + 4.5, 38, 7, 3.5, 1); ctx.fill();

      ctx.fillStyle = drawMetallicSheenVertical(ctx, bx, 41, 16, 20, '#d97706', '#78350f', 0.55);
      ctx.fillRect(bx, 41, 16, 20);

      ctx.fillStyle = '#fde047';
      ctx.fillRect(bx, 60.5, 16, 2);

      ctx.fillStyle = drawMetallicSheenVertical(ctx, bx, 62.5, 16, 36.5, '#334155', '#090d16', 0.42);
      ctx.fillRect(bx, 62.5, 16, 36.5);

      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(bx + 1, 98.5, 14, 2.2);

      ctx.fillStyle = '#fef3c7'; ctx.font = '900 7.5px monospace'; ctx.textAlign = 'center';
      ctx.fillText('+', bx + 8, 52.5);
      ctx.fillStyle = '#eab308'; ctx.font = '800 5.5px "Space Grotesk", sans-serif';
      ctx.fillText('AA', bx + 8, 77);
      ctx.fillStyle = '#cbd5e1'; ctx.font = '700 4.8px monospace';
      ctx.fillText('1.5V', bx + 8, 86);

      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.8;
      ctx.strokeRect(bx, 41, 16, 59.5);
    }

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

  // --- 20. DŁUGOPIS NIEBIESKI ---
  SHAPE_DRAWERS.pen = function (ctx, p) {
    const c1 = p.col1, c3 = p.col3;
    drawContactShadow(ctx, 61, 98, 38, 6, 0.28);

    ctx.save();
    ctx.translate(60, 60);
    ctx.rotate(-0.68);

    ctx.fillStyle = drawMetallicSheenVertical(ctx, -56, -4.5, 11, 9, '#e2e8f0', '#64748b', 0.5);
    rRect(ctx, -56, -4.2, 11, 8.4, 3.5); ctx.fill();

    const bodyG = ctx.createLinearGradient(0, -8, 0, 8);
    bodyG.addColorStop(0, shadeHex(c1, 0.45));
    bodyG.addColorStop(0.28, hexToRgba(c1, 0.72));
    bodyG.addColorStop(0.70, c1);
    bodyG.addColorStop(1, shadeHex(c3, -0.35));
    ctx.fillStyle = bodyG;
    rRect(ctx, -47, -7.5, 76, 15, 4); ctx.fill();

    ctx.save();
    rRect(ctx, -47, -7.5, 76, 15, 4); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(-42, -2, 66, 4);
    ctx.fillStyle = '#172554';
    ctx.fillRect(-26, -1.6, 50, 3.2);
    const gripG = ctx.createLinearGradient(0, -8, 0, 8);
    gripG.addColorStop(0, '#334155'); gripG.addColorStop(0.45, '#1e293b'); gripG.addColorStop(1, '#090d16');
    ctx.fillStyle = gripG;
    ctx.fillRect(6, -7.5, 21, 15);
    ctx.strokeStyle = 'rgba(148,163,184,0.32)'; ctx.lineWidth = 1;
    for (let gx = 9; gx <= 24; gx += 3.5) {
      ctx.beginPath(); ctx.moveTo(gx, -7.5); ctx.lineTo(gx, 7.5); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(-45, -5.8, 72, 2.2);
    ctx.restore();

    ctx.strokeStyle = shadeHex(c3, -0.45); ctx.lineWidth = 1.1;
    rRect(ctx, -47, -7.5, 76, 15, 4); ctx.stroke();

    ctx.fillStyle = drawMetallicSheenVertical(ctx, 27, -7.8, 4.5, 15.6, '#f8fafc', '#64748b', 0.55);
    ctx.fillRect(27, -7.8, 4.5, 15.6);

    const tipG = ctx.createLinearGradient(31, -7.2, 31, 7.2);
    tipG.addColorStop(0, '#ffffff'); tipG.addColorStop(0.45, '#cbd5e1'); tipG.addColorStop(1, '#475569');
    ctx.fillStyle = tipG;
    ctx.beginPath();
    ctx.moveTo(31.5, -7.2); ctx.lineTo(50, -1.8); ctx.lineTo(50, 1.8); ctx.lineTo(31.5, 7.2);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(30,41,59,0.55)'; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.fillStyle = '#eab308';
    ctx.beginPath(); ctx.arc(51.2, 0, 1.9, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = drawMetallicSheenVertical(ctx, -44, -12, 34, 4.5, '#f1f5f9', '#64748b', 0.5);
    rRect(ctx, -44, -11.5, 34, 3.6, 1.6); ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.55)'; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillRect(-44, -10, 4.5, 4);
    ctx.restore();
  };
  // === KONIEC CZĘŚCI 1/3 — WKLEJ CZĘŚĆ 2/3 BEZPOŚREDNIO PONIŻEJ ===
   // --- 21. CHUSTECZKI HIGIENICZNE ---
  SHAPE_DRAWERS.tissues = function (ctx, p) {
    const c1 = p.col1, c3 = p.col3;
    drawContactShadow(ctx, 60, 96, 46, 8, 0.34);

    ctx.fillStyle = shadeHex(c1, 0.15);
    rRect(ctx, 13, 35, 94, 54, 12); ctx.fill();

    const packG = ctx.createLinearGradient(16, 30, 104, 92);
    packG.addColorStop(0, '#ffffff');
    packG.addColorStop(0.38, '#f0f9ff');
    packG.addColorStop(0.76, '#bae6fd');
    packG.addColorStop(1, '#7dd3fc');
    ctx.fillStyle = packG;
    rRect(ctx, 16, 30, 88, 60, 12); ctx.fill();

    ctx.save();
    rRect(ctx, 16, 30, 88, 60, 12); ctx.clip();

    const waveG = ctx.createLinearGradient(16, 30, 104, 56);
    waveG.addColorStop(0, c3); waveG.addColorStop(0.55, c1); waveG.addColorStop(1, '#0284c7');
    ctx.fillStyle = waveG;
    ctx.beginPath();
    ctx.moveTo(16, 30); ctx.lineTo(104, 30); ctx.lineTo(104, 52);
    ctx.bezierCurveTo(78, 44, 46, 60, 16, 50);
    ctx.closePath(); ctx.fill();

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

    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    rRect(ctx, 41, 56, 38, 12, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(14,116,144,0.55)'; ctx.lineWidth = 0.9; ctx.stroke();

    ctx.fillStyle = '#ffffff'; ctx.font = '900 8.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('SOFT CARE', 60, 42.5);
    ctx.fillStyle = c3; ctx.font = '800 6.8px Inter, sans-serif';
    ctx.fillText('3-WARSTWOWE · 10 SZT.', 60, 82);

    drawGlossSweep(ctx, 16, 30, 88, 60, 0.25);
    ctx.restore();

    ctx.strokeStyle = 'rgba(2, 132, 199, 0.62)'; ctx.lineWidth = 1.25;
    rRect(ctx, 16, 30, 88, 60, 12); ctx.stroke();
    drawInnerBevel(ctx, 16, 30, 88, 60, 12, 0.34, 0.18);
  };

  // --- 22. CHIPSY PAPRYKOWE ---
  SHAPE_DRAWERS.chips = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 108, 39, 6.5, 0.40);

    drawFoilCrimp(ctx, 21, 16, 78, false, 14, -5.5, '#fdba74', '#7c2d12');
    drawFoilCrimp(ctx, 21, 102, 78, false, 14, 5.5, '#fdba74', '#7c2d12');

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

    const sunG = ctx.createRadialGradient(60, 56, 4, 60, 56, 44);
    sunG.addColorStop(0, '#fef08a'); sunG.addColorStop(0.5, 'rgba(251,146,60,0.45)'); sunG.addColorStop(1, 'rgba(124,45,18,0)');
    ctx.fillStyle = sunG; ctx.fillRect(14, 16, 92, 86);

    ctx.fillStyle = '#991b1b';
    rRect(ctx, 25, 23, 70, 21, 5); ctx.fill();
    ctx.strokeStyle = c2; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#fef08a'; ctx.font = '900 12.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('CRUNCH!', 60, 38);

    const chipsList = [[47, 68, -0.35, 16, 11], [69, 64, 0.3, 17, 11.5], [58, 76, 0.08, 18, 11]];
    chipsList.forEach(([cx, cy, rot, rx, ry]) => {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
      const chG = ctx.createRadialGradient(-3, -3, 2, 0, 0, rx);
      chG.addColorStop(0, '#fef08a'); chG.addColorStop(0.65, '#f59e0b'); chG.addColorStop(1, '#b45309');
      ctx.fillStyle = chG;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.fillStyle = '#dc2626';
      for (let d = -8; d <= 8; d += 5) {
        ctx.beginPath(); ctx.arc(d, (d % 3) * 1.6, 1.1, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    });

    ctx.fillStyle = '#450a0a'; ctx.fillRect(14, 86, 92, 16);
    ctx.fillStyle = '#fef08a'; ctx.font = '800 7.2px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PAPRYKA OSTRA · 130g', 60, 96);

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

  // --- 23. ORZESZKI SOLONE ---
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

    ctx.fillStyle = '#1e3a8a'; ctx.fillRect(23, 19, 74, 24);
    ctx.fillStyle = '#fef3c7'; ctx.font = '900 9.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ORZESZKI', 60, 32);
    ctx.fillStyle = '#fde047'; ctx.font = '800 6.2px Inter, sans-serif';
    ctx.fillText('PRAŻONE & SOLONE', 60, 40.5);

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
    drawInnerBevel(ctx, 23, 19, 74, 82, 7, 0.28, 0.22);
  };

  // --- 24. PALUSZKI SŁONE ---
  SHAPE_DRAWERS.paluszki = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 108, 36, 6, 0.36);

    ctx.fillStyle = '#451a03';
    rRect(ctx, 27, 26, 66, 20, 3); ctx.fill();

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

    ctx.fillStyle = shadeHex(c3, -0.22);
    ctx.beginPath(); ctx.moveTo(91, 31); ctx.lineTo(97, 34); ctx.lineTo(97, 104); ctx.lineTo(91, 107); ctx.closePath(); ctx.fill();

    const boxG = ctx.createLinearGradient(25, 31, 91, 107);
    boxG.addColorStop(0, '#fef08a'); boxG.addColorStop(0.55, c1); boxG.addColorStop(1, c3);
    ctx.fillStyle = boxG;
    rRect(ctx, 25, 31, 66, 76, 4); ctx.fill();

    ctx.save();
    rRect(ctx, 25, 31, 66, 76, 4); ctx.clip();
    drawPaperGrain(ctx, 25, 31, 66, 76, 22, 0.06);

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
    drawInnerBevel(ctx, 25, 31, 66, 76, 4, 0.30, 0.20);
  };

  // --- 25. CZEKOLADA MLECZNA 100G (NADERWANA FIOLETOWA PAPIERKA + SREBERKO + KOSTKI 3D) ---
  SHAPE_DRAWERS.chocolate = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 96, 49, 7, 0.38);

    ctx.fillStyle = '#2c1106';
    rRect(ctx, 68, 28, 39, 64, 3); ctx.fill();
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 2; c++) {
        const kx = 71 + c * 17.5, ky = 31 + r * 19.8, kw = 15.5, kh = 17.8;
        ctx.fillStyle = '#5c2812'; rRect(ctx, kx, ky, kw, kh, 1.8); ctx.fill();
        ctx.fillStyle = '#823f21';
        ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + kw, ky); ctx.lineTo(kx + kw - 2.6, ky + 2.6); ctx.lineTo(kx + 2.6, ky + 2.6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#6e3218';
        ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + 2.6, ky + 2.6); ctx.lineTo(kx + 2.6, ky + kh - 2.6); ctx.lineTo(kx, ky + kh); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#331206';
        ctx.beginPath(); ctx.moveTo(kx, ky + kh); ctx.lineTo(kx + 2.6, ky + kh - 2.6); ctx.lineTo(kx + kw - 2.6, ky + kh - 2.6); ctx.lineTo(kx + kw, ky + kh); ctx.closePath(); ctx.fill();
      }
    }

    const foilG = ctx.createLinearGradient(64, 26, 78, 94);
    foilG.addColorStop(0, '#f8fafc'); foilG.addColorStop(0.45, '#94a3b8'); foilG.addColorStop(0.75, '#e2e8f0'); foilG.addColorStop(1, '#64748b');
    ctx.fillStyle = foilG;
    ctx.beginPath();
    ctx.moveTo(64, 25); ctx.lineTo(76, 26); ctx.lineTo(72, 42); ctx.lineTo(78, 56);
    ctx.lineTo(71, 74); ctx.lineTo(76, 94); ctx.lineTo(64, 95); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.45)'; ctx.lineWidth = 0.9; ctx.stroke();

    const wrapG = ctx.createLinearGradient(13, 25, 70, 95);
    wrapG.addColorStop(0, shadeHex(c1, 0.25)); wrapG.addColorStop(0.55, c1); wrapG.addColorStop(1, c3);
    ctx.fillStyle = wrapG;
    rRect(ctx, 13, 25, 58, 70, 4); ctx.fill();

    ctx.save();
    rRect(ctx, 13, 25, 58, 70, 4); ctx.clip();
    ctx.fillStyle = '#fde047'; ctx.fillRect(13, 30, 58, 2); ctx.fillRect(13, 88, 58, 2);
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
    drawInnerBevel(ctx, 13, 25, 58, 70, 4, 0.28, 0.24);
  };

  // --- 26. CYGARETKI WANILIOWE 18+ (LAKIEROWANA KASETKA PREMIUM ZE ZŁOTYM TŁOCZENIEM) ---
  SHAPE_DRAWERS.cigarillo = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2;
    const x = 24, y = 14, w = 68, h = 94, dx = 6;
    drawContactShadow(ctx, 61, 109, 39, 6, 0.40);

    ctx.fillStyle = '#a16207';
    ctx.beginPath(); ctx.moveTo(x + w, y + 3); ctx.lineTo(x + w + dx, y + 6); ctx.lineTo(x + w + dx, y + h - 2); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();

    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, shadeHex(c1, 0.18)); g.addColorStop(0.5, c1); g.addColorStop(1, '#1e0b02');
    ctx.fillStyle = g;
    rRect(ctx, x, y, w, h, 5); ctx.fill();

    ctx.save();
    rRect(ctx, x, y, w, h, 5); ctx.clip();

    ctx.strokeStyle = c2; ctx.lineWidth = 1.8; rRect(ctx, x + 4.5, y + 4.5, w - 9, h - 9, 3); ctx.stroke();
    ctx.strokeStyle = 'rgba(253,224,71,0.5)'; ctx.lineWidth = 0.7; rRect(ctx, x + 7.5, y + 7.5, w - 15, h - 15, 2); ctx.stroke();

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
    drawInnerBevel(ctx, x, y, w, h, 5, 0.30, 0.28);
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

    ctx.fillStyle = 'rgba(15,23,42,0.08)';
    ctx.beginPath(); ctx.moveTo(35, 36); ctx.lineTo(41, 107); ctx.lineTo(31, 107); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(85, 36); ctx.lineTo(79, 107); ctx.lineTo(89, 107); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.48)';
    ctx.beginPath(); ctx.moveTo(43, 35); ctx.lineTo(47, 106); ctx.lineTo(52, 106); ctx.lineTo(48, 35); ctx.closePath(); ctx.fill();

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

    ctx.fillStyle = '#5c2810';
    ctx.fillRect(-38, 18, 66, 9);
    ctx.fillStyle = '#3b1608';
    for (let dx = -35; dx < 26; dx += 4) ctx.fillRect(dx, 20, 2, 5);
    ctx.strokeStyle = '#291005'; ctx.lineWidth = 0.9; ctx.strokeRect(-38, 18, 66, 9);

    const topG = ctx.createLinearGradient(-38, -22, 28, 18);
    topG.addColorStop(0, '#fffbeb'); topG.addColorStop(0.6, c1); topG.addColorStop(1, '#eab308');
    ctx.fillStyle = topG;
    rRect(ctx, -38, -22, 66, 40, 2.5); ctx.fill();
    drawPaperGrain(ctx, -38, -22, 66, 40, 18, 0.06);

    ctx.strokeStyle = c2; ctx.lineWidth = 1.6;
    rRect(ctx, -34, -18, 58, 32, 1.5); ctx.stroke();
    ctx.fillStyle = c2;
    ctx.beginPath(); ctx.arc(-18, -2, 10.5, 0, Math.PI * 2); ctx.fill();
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

    for (let i = 0; i < 3; i++) {
      const bx = 22 + i * 26;
      ctx.fillStyle = shadeHex(c3, -0.2); rRect(ctx, bx + 6, 15, 10, 6, 1.5); ctx.fill();
      ctx.fillStyle = hexToRgba(c3, 0.68); rRect(ctx, bx, 21, 22, 68, 5); ctx.fill();
    }

    for (let i = 0; i < 3; i++) {
      const bx = 18 + i * 28.5;
      ctx.fillStyle = drawMetallicSheenVertical(ctx, bx + 7.5, 19, 11, 6, '#38bdf8', '#0369a1', 0.45);
      rRect(ctx, bx + 7.5, 19, 11, 6, 1.8); ctx.fill();
      const btG = ctx.createLinearGradient(bx, 26, bx + 26, 26);
      btG.addColorStop(0, '#0369a1'); btG.addColorStop(0.28, '#bae6fd'); btG.addColorStop(0.62, c1); btG.addColorStop(1, c3);
      ctx.fillStyle = btG;
      rRect(ctx, bx, 25, 26, 79, 6); ctx.fill();
      ctx.strokeStyle = 'rgba(12, 74, 110, 0.65)'; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.fillStyle = c2; ctx.fillRect(bx + 1, 52, 24, 20);
      ctx.fillStyle = '#0284c7'; ctx.fillRect(bx + 1, 52, 24, 3.5);
      ctx.fillStyle = '#0c4a6e'; ctx.font = '800 6px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('H2O', bx + 13, 65.5);
      ctx.fillStyle = 'rgba(255,255,255,0.42)'; ctx.fillRect(bx + 3.5, 28, 3.5, 72);
    }

    const shrinkG = ctx.createLinearGradient(14, 24, 106, 106);
    shrinkG.addColorStop(0, 'rgba(255,255,255,0.34)');
    shrinkG.addColorStop(0.35, 'rgba(186,230,253,0.10)');
    shrinkG.addColorStop(0.75, 'rgba(255,255,255,0.16)');
    shrinkG.addColorStop(1, 'rgba(14,116,144,0.22)');
    ctx.fillStyle = shrinkG;
    rRect(ctx, 14, 24, 92, 82, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(224,242,254,0.72)'; ctx.lineWidth = 1.4; ctx.stroke();

    ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 4.2;
    ctx.beginPath(); ctx.moveTo(32, 24); ctx.quadraticCurveTo(60, 8, 88, 24); ctx.stroke();
    ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(34, 23); ctx.quadraticCurveTo(60, 9.5, 86, 23); ctx.stroke();

    ctx.fillStyle = 'rgba(12, 74, 110, 0.90)';
    rRect(ctx, 33, 78, 54, 18, 4); ctx.fill();
    ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 9.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('6 × 1.5L', 60, 90.5);

    drawGlossSweep(ctx, 14, 24, 92, 82, 0.25);
  };

  // --- 30. KLEJ BŁYSKAWICZNY (BLISTER Z ALUMINIOWĄ TUBKĄ, ZGRZEWEM I DYSZĄ IGŁOWĄ) ---
  SHAPE_DRAWERS.glue = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2;
    drawContactShadow(ctx, 60, 111, 39, 5.5, 0.36);

    const cardG = ctx.createLinearGradient(18, 9, 102, 109);
    cardG.addColorStop(0, '#fef08a'); cardG.addColorStop(0.55, c1); cardG.addColorStop(1, '#ca8a04');
    ctx.fillStyle = cardG;
    rRect(ctx, 18, 9, 84, 100, 6); ctx.fill();

    ctx.save();
    rRect(ctx, 18, 9, 84, 100, 6); ctx.clip();

    const headG = ctx.createLinearGradient(18, 9, 102, 34);
    headG.addColorStop(0, '#ef4444'); headG.addColorStop(1, '#991b1b');
    ctx.fillStyle = headG; ctx.fillRect(18, 9, 84, 26);

    ctx.fillStyle = 'rgba(9,13,22,0.85)';
    rRect(ctx, 49, 12.5, 22, 5.5, 2.7); ctx.fill();

    ctx.fillStyle = '#fef08a'; ctx.font = '900 9px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('SUPER KLEJ', 60, 29.5);

    ctx.fillStyle = 'rgba(15,23,42,0.85)'; ctx.fillRect(18, 94, 84, 15);
    ctx.fillStyle = '#fef08a'; ctx.font = '800 6.2px monospace';
    ctx.fillText('3g · KLEI W 3 SEKUNDY!', 60, 103.5);

    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(62, 68, 15, 28, 0.14, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.translate(60, 65);
    ctx.rotate(0.14);

    ctx.fillStyle = drawMetallicSheenVertical(ctx, -5, -31, 10, 13, '#ef4444', '#7f1d1d', 0.4);
    ctx.beginPath(); ctx.moveTo(-2, -31); ctx.lineTo(2, -31); ctx.lineTo(5, -18); ctx.lineTo(-5, -18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0f172a'; rRect(ctx, -5.5, -19, 11, 4, 1); ctx.fill();

    const tubG = drawMetallicSheenVertical(ctx, -12, -15, 24, 40, '#e2e8f0', '#64748b', 0.55);
    ctx.fillStyle = tubG;
    ctx.beginPath();
    ctx.moveTo(-7, -15); ctx.lineTo(7, -15); ctx.lineTo(12, 23); ctx.lineTo(-12, 23);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.52)'; ctx.lineWidth = 0.9; ctx.stroke();

    ctx.fillStyle = c2; ctx.fillRect(-8.5, -5, 17, 13);
    ctx.fillStyle = '#fef08a'; ctx.font = '900 6px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('CYANO', 0, 3.5);

    ctx.fillStyle = '#94a3b8'; rRect(ctx, -12.5, 22, 25, 4.5, 1); ctx.fill();
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 0.7;
    for (let cx = -10; cx <= 10; cx += 3.5) {
      ctx.beginPath(); ctx.moveTo(cx, 22); ctx.lineTo(cx, 26.5); ctx.stroke();
    }
    ctx.restore();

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

    ctx.fillStyle = drawMetallicSheenVertical(ctx, 35, 101, 50, 8, '#cbd5e1', '#475569', 0.45);
    ctx.beginPath(); ctx.moveTo(32, 101); ctx.lineTo(88, 101); ctx.lineTo(83, 109); ctx.lineTo(37, 109); ctx.closePath(); ctx.fill();

    ctx.fillStyle = drawMetallicSheenVertical(ctx, 32, 22, 56, 81, c1, c3, 0.32);
    rRect(ctx, 32, 22, 56, 81, 4); ctx.fill();

    ctx.save();
    rRect(ctx, 32, 22, 56, 81, 4); ctx.clip();

    ctx.fillStyle = '#052e16';
    ctx.fillRect(32, 22, 56, 9);
    ctx.fillRect(32, 93, 56, 10);
    ctx.strokeStyle = c2; ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let x = 32; x <= 88; x += 7) {
      ctx.moveTo(x, 29); ctx.lineTo(x + 3.5, 24); ctx.lineTo(x + 7, 29);
    }
    ctx.stroke();

    const sunG = ctx.createRadialGradient(60, 51, 3, 60, 51, 24);
    sunG.addColorStop(0, 'rgba(254,240,138,0.85)');
    sunG.addColorStop(0.55, 'rgba(134,239,172,0.28)');
    sunG.addColorStop(1, 'rgba(21,128,61,0)');
    ctx.fillStyle = sunG;
    ctx.beginPath(); ctx.arc(60, 51, 24, 0, Math.PI * 2); ctx.fill();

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

    ctx.fillStyle = 'rgba(5, 46, 22, 0.90)';
    rRect(ctx, 36, 68, 48, 21, 4); ctx.fill();
    ctx.strokeStyle = c2; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = c2; ctx.font = '900 10.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('YERBA', 60, 79);
    ctx.fillStyle = '#bbf7d0'; ctx.font = '800 6px monospace';
    ctx.fillText('NATURAL MATE', 60, 86.5);

    ctx.fillStyle = '#fef08a'; ctx.font = '700 5.6px monospace';
    ctx.fillText('BEZ CUKRU · 330ml', 60, 99.5);

    const wrapG = ctx.createLinearGradient(32, 22, 88, 22);
    wrapG.addColorStop(0, 'rgba(0,0,0,0.34)');
    wrapG.addColorStop(0.24, 'rgba(255,255,255,0.30)');
    wrapG.addColorStop(0.38, 'rgba(255,255,255,0.03)');
    wrapG.addColorStop(0.86, 'rgba(0,0,0,0.12)');
    wrapG.addColorStop(1, 'rgba(0,0,0,0.38)');
    ctx.fillStyle = wrapG; ctx.fillRect(32, 22, 56, 81);
    ctx.restore();

    ctx.fillStyle = drawMetallicSheenVertical(ctx, 35, 14, 50, 9, '#e2e8f0', '#64748b', 0.55);
    ctx.beginPath(); ctx.moveTo(37, 14); ctx.lineTo(83, 14); ctx.lineTo(88, 22); ctx.lineTo(32, 22); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.5)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.ellipse(60, 14.5, 23, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 0.9; ctx.stroke();

    ctx.strokeStyle = 'rgba(5,46,22,0.68)'; ctx.lineWidth = 1.2;
    rRect(ctx, 32, 22, 56, 81, 4); ctx.stroke();
    drawDroplets(ctx, [[39, 36, 2.0], [79, 44, 2.2], [44, 82, 1.8], [76, 85, 1.6]]);
  };

  // --- 32. PĄCZEK Z LUKREM (FALOWANY PERGAMIN + PRAWDZIWA PRZEZROCZYSTA DZIURKA) ---
  SHAPE_DRAWERS.donut = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 98, 45, 11, 0.36);

    ctx.save();
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.0;
    ctx.beginPath();
    const scallops = 18;
    for (let i = 0; i <= scallops; i++) {
      const a = (i / scallops) * Math.PI * 2;
      const rMod = (i % 2 === 0) ? 1.0 : 0.92;
      const px = 60 + Math.cos(a) * 48 * rMod;
      const py = 83 + Math.sin(a) * 18 * rMod;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();

    const doughG = ctx.createRadialGradient(54, 48, 8, 60, 62, 44);
    doughG.addColorStop(0, '#fcd34d');
    doughG.addColorStop(0.55, c1);
    doughG.addColorStop(0.84, '#b45309');
    doughG.addColorStop(1, c3);
    ctx.fillStyle = doughG;
    ctx.beginPath();
    ctx.ellipse(60, 64, 42, 30, 0, 0, Math.PI * 2);
    ctx.ellipse(60, 56, 10.5, 5.2, 0, 0, Math.PI * 2);
    ctx.fill('evenodd');

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(60, 64, 42, 30, 0, 0, Math.PI * 2);
    ctx.ellipse(60, 56, 10.5, 5.2, 0, 0, Math.PI * 2);
    ctx.clip('evenodd');
    const beltG = ctx.createLinearGradient(18, 60, 18, 76);
    beltG.addColorStop(0, 'rgba(254,243,199,0)');
    beltG.addColorStop(0.45, 'rgba(254,243,199,0.58)');
    beltG.addColorStop(1, 'rgba(254,243,199,0)');
    ctx.fillStyle = beltG;
    ctx.fillRect(18, 61, 84, 15);
    ctx.restore();

    ctx.strokeStyle = 'rgba(120, 53, 15, 0.58)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(60, 64, 42, 30, 0, 0, Math.PI * 2); ctx.stroke();

    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(60, 55.2, 11.4, 5.8, 0, Math.PI, Math.PI * 2); ctx.stroke();

    const traceGlazeOuter = () => {
      ctx.moveTo(22, 56);
      ctx.bezierCurveTo(22, 34, 98, 34, 98, 56);
      ctx.bezierCurveTo(98, 66, 90, 69, 86, 63);
      ctx.bezierCurveTo(82, 74, 72, 76, 68, 69);
      ctx.bezierCurveTo(64, 78, 54, 79, 50, 70);
      ctx.bezierCurveTo(44, 76, 35, 73, 33, 64);
      ctx.bezierCurveTo(27, 68, 22, 63, 22, 56);
      ctx.closePath();
    };

    ctx.save();
    ctx.translate(0, 2.2);
    ctx.beginPath();
    traceGlazeOuter();
    ctx.ellipse(60, 55.5, 11.5, 6.0, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(120,53,15,0.28)';
    ctx.fill('evenodd');
    ctx.restore();

    const glazeG = ctx.createRadialGradient(48, 42, 5, 60, 55, 42);
    glazeG.addColorStop(0, '#fbcfe8');
    glazeG.addColorStop(0.45, c2);
    glazeG.addColorStop(1, '#be185d');
    ctx.fillStyle = glazeG;
    ctx.beginPath();
    traceGlazeOuter();
    ctx.ellipse(60, 55.5, 11.5, 6.0, 0, 0, Math.PI * 2);
    ctx.fill('evenodd');

    ctx.strokeStyle = 'rgba(157, 23, 77, 0.45)'; ctx.lineWidth = 0.9;
    ctx.beginPath(); traceGlazeOuter(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(60, 55.5, 11.5, 6.0, 0, 0, Math.PI * 2); ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.68)'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(60, 54, 27, Math.PI * 1.12, Math.PI * 1.44); ctx.stroke();
    ctx.beginPath(); ctx.arc(60, 54, 27, Math.PI * 1.62, Math.PI * 1.74); ctx.stroke();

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

  // --- 33. HOT-DOG Z ROLKI (PRZYRUMIENIONA BUŁKA Z ZIARENKAMI SEZAMU, GRILL, SOSY) ---
  SHAPE_DRAWERS.hotdog = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 96, 46, 10, 0.36);

    ctx.save();
    ctx.translate(60, 62);
    ctx.rotate(-0.26);

    const bunBackG = ctx.createLinearGradient(0, -24, 0, -4);
    bunBackG.addColorStop(0, '#fcd34d'); bunBackG.addColorStop(0.6, c1); bunBackG.addColorStop(1, '#b45309');
    ctx.fillStyle = bunBackG;
    rRect(ctx, -44, -22, 88, 22, 11); ctx.fill();
    ctx.strokeStyle = 'rgba(120,53,15,0.6)'; ctx.lineWidth = 1; ctx.stroke();

    const topSeeds = [[-28, -17, 0.3], [-12, -18, -0.2], [5, -17.5, 0.4], [21, -18, -0.35], [33, -16.5, 0.2]];
    topSeeds.forEach(([sx, sy, rot]) => {
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(rot);
      ctx.fillStyle = '#fef3c7'; ctx.beginPath(); ctx.ellipse(0, 0, 2.3, 1.1, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });

    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(-40, -10, 80, 14);

    const sauG = ctx.createLinearGradient(0, -16, 0, 5);
    sauG.addColorStop(0, '#f87171'); sauG.addColorStop(0.28, c2);
    sauG.addColorStop(0.72, '#991b1b'); sauG.addColorStop(1, '#450a0a');
    ctx.fillStyle = sauG;
    rRect(ctx, -50, -15, 100, 18, 9); ctx.fill();

    ctx.save();
    rRect(ctx, -50, -15, 100, 18, 9); ctx.clip();
    ctx.strokeStyle = 'rgba(69,10,10,0.45)'; ctx.lineWidth = 2.6;
    for (let gx = -38; gx <= 38; gx += 15) {
      ctx.beginPath(); ctx.moveTo(gx, -15); ctx.lineTo(gx + 6, 3); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    rRect(ctx, -45, -12, 90, 3.2, 1.5); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(69,10,10,0.62)'; ctx.lineWidth = 1; rRect(ctx, -50, -15, 100, 18, 9); ctx.stroke();

    const bunFrontG = ctx.createLinearGradient(0, -2, 0, 21);
    bunFrontG.addColorStop(0, '#fde68a'); bunFrontG.addColorStop(0.35, c1); bunFrontG.addColorStop(1, c3);
    ctx.fillStyle = bunFrontG;
    rRect(ctx, -44, -2, 88, 21, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(120,53,15,0.62)'; ctx.lineWidth = 1.1; ctx.stroke();

    const frontSeeds = [[16, 4.5, 0.25], [27, 8.5, -0.35], [35, 3.8, 0.5], [21, 13, 0.15], [33, 12.5, -0.25], [12, 11, -0.4]];
    frontSeeds.forEach(([sx, sy, rot]) => {
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(rot);
      ctx.fillStyle = 'rgba(120,53,15,0.38)'; ctx.beginPath(); ctx.ellipse(0.4, 0.6, 2.3, 1.15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fffbeb'; ctx.beginPath(); ctx.ellipse(0, 0, 2.2, 1.05, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });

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

  // --- 34. KABEL USB-C 1M ---
  SHAPE_DRAWERS.cable = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 102, 42, 7.5, 0.36);

    const drawLoop = (cx, cy, rx, ry, lw) => {
      ctx.strokeStyle = '#020617'; ctx.lineWidth = lw + 2;
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = c1; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.save();
      ctx.setLineDash([2.5, 3.5]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)'; ctx.lineWidth = lw * 0.55;
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    };
    drawLoop(60, 72, 36, 22, 6.2);
    drawLoop(60, 68, 30, 17, 5.8);

    ctx.fillStyle = '#0369a1'; rRect(ctx, 48, 82, 24, 15, 3); ctx.fill();
    ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 6.8px "Space Grotesk", monospace'; ctx.textAlign = 'center';
    ctx.fillText('1.0m', 60, 92);

    [-1, 1].forEach((side) => {
      const wx = 60 + side * 20;
      ctx.strokeStyle = c1; ctx.lineWidth = 5.4;
      ctx.beginPath(); ctx.moveTo(wx, 52); ctx.lineTo(wx, 42); ctx.stroke();
      ctx.fillStyle = c3;
      rRect(ctx, wx - 4.5, 39, 9, 8, 2); ctx.fill();
      ctx.strokeStyle = 'rgba(15,23,42,0.7)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(wx - 4.5, 42); ctx.lineTo(wx + 4.5, 42); ctx.moveTo(wx - 4.5, 45); ctx.lineTo(wx + 4.5, 45); ctx.stroke();

      ctx.fillStyle = drawMetallicSheenVertical(ctx, wx - 7, 21, 14, 19, '#334155', '#0f172a', 0.48);
      rRect(ctx, wx - 7, 21, 14, 19, 2.5); ctx.fill();
      ctx.fillStyle = c2; ctx.fillRect(wx - 7, 34, 14, 2.4);
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 1; rRect(ctx, wx - 7, 21, 14, 19, 2.5); ctx.stroke();

      ctx.fillStyle = drawMetallicSheenVertical(ctx, wx - 4.5, 11, 9, 11, '#e2e8f0', '#64748b', 0.6);
      rRect(ctx, wx - 4.5, 11, 9, 11, 2); ctx.fill();
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.fillStyle = '#090d16'; rRect(ctx, wx - 2.5, 12.5, 5, 2.2, 1); ctx.fill();
    });

    ctx.fillStyle = 'rgba(15,23,42,0.88)';
    rRect(ctx, 37, 57, 46, 17, 4); ctx.fill();
    ctx.strokeStyle = c2; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#e0f2fe'; ctx.font = '900 8px "Space Grotesk", monospace'; ctx.textAlign = 'center';
    ctx.fillText('USB-C PD', 60, 68.5);
  };

  // --- 35. MINI POWERBANK 5000 ---
  SHAPE_DRAWERS.powerbank = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 62, 110, 38, 6, 0.42);

    ctx.fillStyle = '#090d16';
    rRect(ctx, 32, 15, 64, 92, 11); ctx.fill();
    ctx.fillStyle = '#64748b'; rRect(ctx, 94.5, 34, 3, 14, 1.2); ctx.fill();

    const bodyG = drawMetallicSheenVertical(ctx, 26, 14, 64, 92, c1, c3, 0.34);
    ctx.fillStyle = bodyG;
    rRect(ctx, 26, 14, 64, 92, 11); ctx.fill();

    ctx.save();
    rRect(ctx, 26, 14, 64, 92, 11); ctx.clip();

    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let y = 16; y < 104; y += 2.2) ctx.fillRect(26, y, 64, 0.8);

    ctx.fillStyle = '#020617'; ctx.fillRect(26, 14, 64, 17);
    ctx.fillStyle = '#334155'; rRect(ctx, 35, 19, 18, 7, 1.5); ctx.fill();
    ctx.fillStyle = '#0284c7'; ctx.fillRect(37, 21.5, 14, 2.5);
    ctx.fillStyle = '#334155'; rRect(ctx, 62, 19.5, 13, 6, 3); ctx.fill();
    ctx.fillStyle = '#090d16'; rRect(ctx, 64, 21.2, 9, 2.6, 1.2); ctx.fill();

    for (let i = 0; i < 4; i++) {
      const lx = 41 + i * 11.5, ly = 42;
      const g = ctx.createRadialGradient(lx, ly, 0.4, lx, ly, 5.5);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.38, c2); g.addColorStop(1, 'rgba(74,222,128,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, ly, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#dcfce7'; ctx.beginPath(); ctx.arc(lx, ly, 1.8, 0, Math.PI * 2); ctx.fill();
    }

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

    ctx.strokeStyle = 'rgba(203,213,225,0.45)'; ctx.lineWidth = 1.25;
    rRect(ctx, 26, 14, 64, 92, 11); ctx.stroke();
    drawInnerBevel(ctx, 26, 14, 64, 92, 11, 0.24, 0.30);
  };

  // --- 36. SŁUCHAWKI DOUSZNE ---
  SHAPE_DRAWERS.earbuds = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 109, 44, 6, 0.38);

    ctx.fillStyle = '#090d16'; rRect(ctx, 19, 13, 86, 94, 7); ctx.fill();
    const boxG = ctx.createLinearGradient(15, 11, 101, 105);
    boxG.addColorStop(0, '#1e293b'); boxG.addColorStop(0.55, '#0f172a'); boxG.addColorStop(1, '#020617');
    ctx.fillStyle = boxG;
    rRect(ctx, 15, 11, 86, 94, 7); ctx.fill();

    ctx.save();
    rRect(ctx, 15, 11, 86, 94, 7); ctx.clip();

    ctx.fillStyle = c2; ctx.fillRect(15, 11, 86, 15);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('BASS PRO · AUDIO', 58, 21.5);

    const winG = ctx.createLinearGradient(23, 30, 93, 84);
    winG.addColorStop(0, '#334155'); winG.addColorStop(1, '#0f172a');
    ctx.fillStyle = winG; rRect(ctx, 23, 30, 70, 54, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(148,163,184,0.35)'; ctx.lineWidth = 1; ctx.stroke();

    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(41, 66); ctx.bezierCurveTo(41, 80, 58, 80, 58, 72);
    ctx.moveTo(75, 66); ctx.bezierCurveTo(75, 80, 58, 80, 58, 72);
    ctx.stroke();

    [-1, 1].forEach((side) => {
      const ex = 58 + side * 17, ey = 48;
      ctx.fillStyle = '#e2e8f0'; rRect(ctx, ex - 2.6, ey + 2, 5.2, 18, 2.5); ctx.fill();
      const earG = ctx.createRadialGradient(ex - 2, ey - 2, 1, ex, ey, 9);
      earG.addColorStop(0, '#ffffff'); earG.addColorStop(0.65, c1); earG.addColorStop(1, '#94a3b8');
      ctx.fillStyle = earG;
      ctx.beginPath(); ctx.arc(ex, ey, 8.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = c3; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.fillStyle = c2;
      ctx.beginPath(); ctx.ellipse(ex - side * 7.5, ey, 4.2, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(ex + side * 2, ey, 2.4, 0, Math.PI * 2); ctx.fill();
    });

    ctx.fillStyle = '#eab308'; rRect(ctx, 56.5, 59, 3, 9, 1); ctx.fill();
    ctx.fillStyle = '#94a3b8'; rRect(ctx, 55.5, 67, 5, 6, 1.5); ctx.fill();

    drawGlossSweep(ctx, 23, 30, 70, 54, 0.34);

    ctx.fillStyle = '#cbd5e1'; ctx.font = '800 6.5px monospace'; ctx.textAlign = 'center';
    ctx.fillText('HI-RES · MIKROFON · 3.5mm', 58, 96.5);
    ctx.restore();

    ctx.strokeStyle = hexToRgba(c2, 0.65); ctx.lineWidth = 1.2;
    rRect(ctx, 15, 11, 86, 94, 7); ctx.stroke();
    drawInnerBevel(ctx, 15, 11, 86, 94, 7, 0.24, 0.30);
  };

  // --- 37. STARTER SIM 5G ---
  SHAPE_DRAWERS.simcard = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 109, 43, 6, 0.36);

    const cardG = ctx.createLinearGradient(17, 11, 103, 107);
    cardG.addColorStop(0, shadeHex(c1, 0.25)); cardG.addColorStop(0.55, c1); cardG.addColorStop(1, c3);
    ctx.fillStyle = cardG;
    rRect(ctx, 17, 11, 86, 96, 7); ctx.fill();

    ctx.save();
    rRect(ctx, 17, 11, 86, 96, 7); ctx.clip();

    ctx.strokeStyle = 'rgba(253, 224, 71, 0.24)'; ctx.lineWidth = 2;
    for (let r = 18; r <= 56; r += 12) {
      ctx.beginPath(); ctx.arc(96, 18, r, Math.PI * 0.5, Math.PI * 1.1); ctx.stroke();
    }

    ctx.fillStyle = c2; ctx.font = '900 20px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('5G', 24, 34);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 8.5px "Space Grotesk", sans-serif';
    ctx.fillText('STARTER', 54, 26);
    ctx.fillStyle = '#bbf7d0'; ctx.font = '800 7.5px monospace';
    ctx.fillText('50 GB FREE', 54, 35.5);

    const simX = 30, simY = 44, simW = 60, simH = 48;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(simX, simY); ctx.lineTo(simX + simW - 10, simY);
    ctx.lineTo(simX + simW, simY + 10); ctx.lineTo(simX + simW, simY + simH);
    ctx.lineTo(simX, simY + simH); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.stroke();

    ctx.strokeStyle = 'rgba(100,116,139,0.5)'; ctx.setLineDash([2.5, 2]); ctx.lineWidth = 0.8;
    rRect(ctx, simX + 8, simY + 7, simW - 16, simH - 14, 2); ctx.stroke();
    ctx.setLineDash([]);

    const chX = 45, chY = 55, chW = 30, chH = 26;
    const chG = ctx.createLinearGradient(chX, chY, chX + chW, chY + chH);
    chG.addColorStop(0, '#fef08a'); chG.addColorStop(0.5, '#eab308'); chG.addColorStop(1, '#a16207');
    ctx.fillStyle = chG;
    rRect(ctx, chX, chY, chW, chH, 4); ctx.fill();
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1.1; ctx.stroke();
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
    drawInnerBevel(ctx, 17, 11, 86, 96, 7, 0.28, 0.24);
  };

  // --- 38. TALIA KART KLASYCZNA ---
  SHAPE_DRAWERS.cards = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2;
    drawContactShadow(ctx, 60, 109, 42, 6.5, 0.38);

    ctx.save();
    ctx.translate(76, 56);
    ctx.rotate(0.18);
    ctx.fillStyle = '#ffffff'; rRect(ctx, -23, -38, 46, 76, 4.5); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.font = '900 10px "Space Grotesk", serif'; ctx.textAlign = 'center';
    ctx.fillText('A', 15, -26);
    ctx.beginPath(); ctx.moveTo(15, -23); ctx.lineTo(18.5, -18.5); ctx.lineTo(15, -14); ctx.lineTo(11.5, -18.5); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(4, -10); ctx.lineTo(13, 2); ctx.lineTo(4, 14); ctx.lineTo(-5, 2); ctx.closePath(); ctx.fill();
    ctx.restore();

    const bx = 18, by = 18, bw = 64, bh = 88;
    ctx.fillStyle = '#450a0a';
    ctx.beginPath(); ctx.moveTo(bx + bw, by + 3); ctx.lineTo(bx + bw + 6, by + 6); ctx.lineTo(bx + bw + 6, by + bh - 2); ctx.lineTo(bx + bw, by + bh); ctx.closePath(); ctx.fill();

    const boxG = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    boxG.addColorStop(0, '#ef4444'); boxG.addColorStop(0.55, c1); boxG.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = boxG;
    rRect(ctx, bx, by, bw, bh, 5); ctx.fill();

    ctx.save();
    rRect(ctx, bx, by, bw, bh, 5); ctx.clip();

    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(bx, by + 15); ctx.lineTo(bx + bw, by + 15); ctx.stroke();
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath(); ctx.arc(bx + bw * 0.5, by + 15, 6.5, 0, Math.PI); ctx.fill();

    ctx.fillStyle = c2; rRect(ctx, bx + 6, by + 21, bw - 12, bh - 28, 3); ctx.fill();
    ctx.strokeStyle = '#eab308'; ctx.lineWidth = 1.4; rRect(ctx, bx + 8.5, by + 23.5, bw - 17, bh - 33, 2); ctx.stroke();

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

  // --- 39. KASETA MAGNETOFONOWA C-60 ---
  SHAPE_DRAWERS.cassette = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2;
    drawContactShadow(ctx, 60, 99, 50, 7, 0.42);

    const bodyG = ctx.createLinearGradient(8, 24, 112, 94);
    bodyG.addColorStop(0, '#334155'); bodyG.addColorStop(0.25, c2); bodyG.addColorStop(1, '#09090b');
    ctx.fillStyle = bodyG;
    rRect(ctx, 8, 24, 104, 70, 5.5); ctx.fill();

    ctx.fillStyle = '#fffbeb';
    rRect(ctx, 14, 29, 92, 43, 3); ctx.fill();

    ctx.save();
    rRect(ctx, 14, 29, 92, 43, 3); ctx.clip();

    const labG = ctx.createLinearGradient(14, 29, 106, 52);
    labG.addColorStop(0, '#fb923c'); labG.addColorStop(0.55, c1); labG.addColorStop(1, '#d97706');
    ctx.fillStyle = labG; ctx.fillRect(14, 29, 92, 20);
    ctx.fillStyle = '#090d16'; ctx.fillRect(14, 49, 92, 2.5);

    ctx.strokeStyle = 'rgba(120,53,15,0.42)'; ctx.lineWidth = 0.75;
    ctx.beginPath(); ctx.moveTo(28, 35.5); ctx.lineTo(84, 35.5); ctx.moveTo(28, 41); ctx.lineTo(84, 41); ctx.stroke();

    ctx.fillStyle = '#090d16'; ctx.font = '900 8px "Space Grotesk", monospace'; ctx.textAlign = 'left';
    ctx.fillText('A', 18, 39.5);
    ctx.textAlign = 'right'; ctx.fillText('C-60', 102, 39.5);
    ctx.fillStyle = '#451a03'; ctx.font = '800 6.2px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('STILON · FERRO HI-FI', 60, 46.5);
    ctx.restore();

    ctx.fillStyle = '#0f172a';
    rRect(ctx, 27, 50, 66, 20, 9.5); ctx.fill();
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.stroke();

    ctx.fillStyle = '#451a03';
    ctx.beginPath(); ctx.arc(41, 60, 12.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(79, 60, 9.5, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = 'rgba(226,232,240,0.16)';
    rRect(ctx, 51, 53.5, 18, 13, 2); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 0.7;
    for (let tx = 53; tx <= 67; tx += 3.5) {
      ctx.beginPath(); ctx.moveTo(tx, 54); ctx.lineTo(tx, 57.5); ctx.stroke();
    }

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

    const trapG = ctx.createLinearGradient(24, 78, 24, 94);
    trapG.addColorStop(0, '#334155'); trapG.addColorStop(1, '#18181b');
    ctx.fillStyle = trapG;
    ctx.beginPath();
    ctx.moveTo(23, 94); ctx.lineTo(29, 78); ctx.lineTo(91, 78); ctx.lineTo(97, 94);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.stroke();

    ctx.fillStyle = '#020617';
    [[37, 88, 2.8], [83, 88, 2.8], [49, 85, 2.0], [71, 85, 2.0]].forEach(([hx, hy, hr]) => {
      ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.fill();
    });

    [[13, 29], [107, 29], [13, 89], [107, 89], [60, 86]].forEach(([sx, sy]) => {
      ctx.fillStyle = '#94a3b8'; ctx.beginPath(); ctx.arc(sx, sy, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(sx - 1.2, sy); ctx.lineTo(sx + 1.2, sy); ctx.stroke();
    });

    ctx.strokeStyle = 'rgba(148,163,184,0.34)'; ctx.lineWidth = 1.1;
    rRect(ctx, 8, 24, 104, 70, 5.5); ctx.stroke();
  };

  // --- 40. KOSTKA LOGICZNA 3×3 ---
  SHAPE_DRAWERS.cube = function (ctx, p) {
    drawContactShadow(ctx, 60, 108, 38, 7, 0.40);

    const cx = 60, cy = 60, s = 40;
    const vx = s * 0.866, vy = s * 0.48;

    const topO = { x: cx, y: cy - s };
    const topU = { x: vx / 3, y: vy / 3 };
    const topV = { x: -vx / 3, y: vy / 3 };

    const leftO = { x: cx - vx, y: cy - s + vy };
    const leftU = { x: vx / 3, y: vy / 3 };
    const leftV = { x: 0, y: s / 3 };

    const rightO = { x: cx, y: cy };
    const rightU = { x: vx / 3, y: -vy / 3 };
    const rightV = { x: 0, y: s / 3 };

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

          ctx.strokeStyle = 'rgba(255,255,255,0.28)';
          ctx.lineWidth = 0.65;
          ctx.beginPath(); ctx.moveTo(p3x, p3y); ctx.lineTo(p0x, p0y); ctx.lineTo(p1x, p1y); ctx.stroke();
        }
      }
    };

    drawFaceGrid(topO, topU, topV, topColors, 0.10);
    drawFaceGrid(leftO, leftU, leftV, leftColors, -0.04);
    drawFaceGrid(rightO, rightU, rightV, rightColors, -0.18);

    ctx.strokeStyle = 'rgba(255,255,255,0.24)'; ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(cx, cy - s); ctx.lineTo(cx, cy);
    ctx.moveTo(cx - vx, cy - s + vy); ctx.lineTo(cx, cy);
    ctx.moveTo(cx + vx, cy - s + vy); ctx.lineTo(cx, cy);
    ctx.stroke();
  };

  // --- 41. KOMIKS OSIEDLOWY #1 ---
  SHAPE_DRAWERS.comic = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 61, 109, 43, 6.5, 0.38);

    ctx.fillStyle = '#f1f5f9'; rRect(ctx, 21, 13, 80, 94, 2.5); ctx.fill();
    ctx.fillStyle = shadeHex(c3, -0.25); ctx.fillRect(16, 11, 5, 94);

    const bg = ctx.createLinearGradient(18, 11, 98, 105);
    bg.addColorStop(0, '#312e81'); bg.addColorStop(0.55, c3); bg.addColorStop(1, '#090d16');
    ctx.fillStyle = bg;
    rRect(ctx, 18, 11, 80, 94, 2.5); ctx.fill();

    ctx.save();
    rRect(ctx, 18, 11, 80, 94, 2.5); ctx.clip();
    drawPaperGrain(ctx, 18, 11, 80, 94, 24, 0.05);

    ctx.fillStyle = 'rgba(253, 224, 71, 0.12)';
    for (let y = 36; y < 98; y += 7) {
      for (let x = 22; x < 96; x += 7) {
        ctx.beginPath(); ctx.arc(x + (y % 14 === 0 ? 0 : 3.5), y, 1.3, 0, Math.PI * 2); ctx.fill();
      }
    }

    ctx.fillStyle = c1; ctx.fillRect(18, 11, 80, 22);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(18, 11, 18, 22);
    ctx.strokeStyle = '#090d16'; ctx.lineWidth = 1.4;
    ctx.strokeRect(18, 11, 18, 22); ctx.beginPath(); ctx.moveTo(18, 33); ctx.lineTo(98, 33); ctx.stroke();

    ctx.fillStyle = '#090d16'; ctx.font = '900 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('#1', 27, 26);
    ctx.fillStyle = c2; ctx.font = 'italic 900 12.5px "Space Grotesk", sans-serif';
    ctx.fillText('OSIEDLE!', 67, 26.5);

    ctx.fillStyle = '#020617';
    ctx.fillRect(20, 79, 18, 24); ctx.fillRect(40, 72, 22, 31); ctx.fillRect(65, 76, 16, 27); ctx.fillRect(83, 82, 14, 21);
    ctx.fillStyle = '#fde047';
    [[24, 84], [30, 84], [44, 77], [51, 77], [44, 84], [69, 82]].forEach(([wx, wy]) => ctx.fillRect(wx, wy, 3.5, 4));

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

    ctx.fillStyle = '#cbd5e1'; ctx.fillRect(19, 36, 2.4, 7); ctx.fillRect(19, 76, 2.4, 7);
    drawMiniBarcode(ctx, 73, 92, 21, 9);
    drawGlossSweep(ctx, 18, 11, 80, 94, 0.28);
    ctx.restore();

    ctx.strokeStyle = 'rgba(9,13,22,0.68)'; ctx.lineWidth = 1.2;
    rRect(ctx, 18, 11, 80, 94, 2.5); ctx.stroke();
  };

  // --- 42. PARASOL SKŁADANY ---
  SHAPE_DRAWERS.umbrella = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 62, 102, 42, 7.5, 0.34);

    ctx.save();
    ctx.translate(60, 60);
    ctx.rotate(-0.56);

    ctx.fillStyle = drawMetallicSheenVertical(ctx, -3, -55, 6, 17, '#f8fafc', '#475569', 0.6);
    ctx.beginPath(); ctx.moveTo(0, -56); ctx.lineTo(3.2, -38); ctx.lineTo(-3.2, -38); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0f172a'; rRect(ctx, -5, -40, 10, 4, 1.5); ctx.fill();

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
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.32)'; ctx.lineWidth = 1.2;
    [-6, -1.5, 4.5].forEach((fx) => {
      ctx.beginPath(); ctx.moveTo(fx * 0.6, -36); ctx.lineTo(fx * 1.4, 28); ctx.stroke();
    });
    ctx.fillStyle = 'rgba(224,242,254,0.34)';
    [[-4, -18], [5, -12], [-6, 12], [6, 15]].forEach(([dx, dy]) => {
      ctx.beginPath(); ctx.ellipse(dx, dy, 1.4, 2.8, 0, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();

    traceBody();
    ctx.strokeStyle = 'rgba(9,13,22,0.58)'; ctx.lineWidth = 1.1; ctx.stroke();

    const strapG = ctx.createLinearGradient(-14, -6, 14, 2);
    strapG.addColorStop(0, '#ca8a04'); strapG.addColorStop(0.5, '#fef08a'); strapG.addColorStop(1, '#a16207');
    ctx.fillStyle = strapG;
    rRect(ctx, -13.5, -6, 27, 8, 2); ctx.fill();
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(5, -2, 2.3, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = drawMetallicSheenVertical(ctx, -5, 25, 10, 6, '#e2e8f0', '#475569', 0.5);
    ctx.fillRect(-5, 25, 10, 6);

    ctx.strokeStyle = '#451a03'; ctx.lineWidth = 8.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 31); ctx.lineTo(0, 42); ctx.arc(9, 42, 9, Math.PI, 0, true); ctx.stroke();
    ctx.strokeStyle = '#9a4d22'; ctx.lineWidth = 5.4;
    ctx.beginPath(); ctx.moveTo(0, 31); ctx.lineTo(0, 42); ctx.arc(9, 42, 9, Math.PI, 0, true); ctx.stroke();
    ctx.strokeStyle = 'rgba(254,240,138,0.42)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-1.2, 32); ctx.lineTo(-1.2, 41); ctx.stroke();

    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(18, 42); ctx.quadraticCurveTo(26, 48, 22, 55); ctx.quadraticCurveTo(16, 56, 15, 47); ctx.stroke();
    ctx.restore();
  };

  // --- 43. OKULARY PRZECIWSŁONECZNE RETRO ---
  SHAPE_DRAWERS.sunglasses = function (ctx, p) {
    const c2 = p.col2;
    drawContactShadow(ctx, 60, 86, 48, 8, 0.34);

    ctx.strokeStyle = '#334155'; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(15, 48); ctx.lineTo(38, 37); ctx.lineTo(84, 37);
    ctx.moveTo(105, 48); ctx.lineTo(82, 41);
    ctx.stroke();

    const goldG = ctx.createLinearGradient(12, 42, 108, 74);
    goldG.addColorStop(0, '#fef08a'); goldG.addColorStop(0.45, c2); goldG.addColorStop(1, '#78350f');
    ctx.strokeStyle = goldG; ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(14, 46); ctx.lineTo(106, 46);
    ctx.moveTo(52, 53); ctx.quadraticCurveTo(60, 49, 68, 53);
    ctx.stroke();

    ctx.fillStyle = 'rgba(241,245,249,0.75)';
    ctx.beginPath(); ctx.ellipse(54, 59, 2.2, 4.2, 0.25, 0, Math.PI * 2); ctx.ellipse(66, 59, 2.2, 4.2, -0.25, 0, Math.PI * 2); ctx.fill();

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
      const refG = ctx.createLinearGradient(lx - 18, 46, lx + 16, 78);
      refG.addColorStop(0, 'rgba(125,211,252,0)');
      refG.addColorStop(0.32, 'rgba(186,230,253,0.48)');
      refG.addColorStop(0.46, 'rgba(255,255,255,0.62)');
      refG.addColorStop(0.56, 'rgba(254,215,170,0.22)');
      refG.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = refG;
      ctx.fillRect(lx - 24, 44, 48, 38);
      ctx.restore();

      traceLens();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 3.2; ctx.stroke();
      ctx.strokeStyle = goldG; ctx.lineWidth = 1.8; ctx.stroke();
    });

    ctx.fillStyle = '#fef08a';
    ctx.fillRect(14.5, 48, 3.5, 2.2); ctx.fillRect(102, 48, 3.5, 2.2);
  };

  // --- 44. KŁÓDKA MOSIĘŻNA ---
  SHAPE_DRAWERS.padlock = function (ctx, p) {
    const c1 = p.col1, c3 = p.col3;
    drawContactShadow(ctx, 60, 109, 39, 6.5, 0.42);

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

    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.ellipse(39, 53.5, 7.5, 2.6, 0, 0, Math.PI * 2); ctx.ellipse(81, 53.5, 7.5, 2.6, 0, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = shadeHex(c3, -0.28);
    rRect(ctx, 29, 52, 68, 55, 7); ctx.fill();

    const brassG = drawMetallicSheenVertical(ctx, 25, 51, 68, 55, c1, c3, 0.45);
    ctx.fillStyle = brassG;
    rRect(ctx, 25, 51, 68, 55, 7); ctx.fill();

    ctx.save();
    rRect(ctx, 25, 51, 68, 55, 7); ctx.clip();

    ctx.fillStyle = 'rgba(255,255,255,0.34)'; ctx.fillRect(25, 51, 68, 4.5);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let y = 56; y < 104; y += 2.5) ctx.fillRect(25, y, 68, 0.9);

    ctx.strokeStyle = 'rgba(113,63,18,0.45)'; ctx.lineWidth = 1.2;
    rRect(ctx, 30, 56, 58, 45, 4); ctx.stroke();
    ctx.fillStyle = '#713f12'; ctx.font = '900 6.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('SOLID BRASS', 59, 65.5);

    const cylG = ctx.createRadialGradient(57, 81, 2, 59, 83, 12);
    cylG.addColorStop(0, '#f8fafc'); cylG.addColorStop(0.65, '#94a3b8'); cylG.addColorStop(1, '#334155');
    ctx.fillStyle = cylG;
    ctx.beginPath(); ctx.arc(59, 83, 11.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1.1; ctx.stroke();

    ctx.fillStyle = '#090d16';
    ctx.beginPath(); ctx.arc(59, 79.5, 3.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(56.5, 81); ctx.lineTo(61.5, 81); ctx.lineTo(62.5, 91); ctx.lineTo(55.5, 91); ctx.closePath(); ctx.fill();

    [[34, 60], [84, 60], [34, 97], [84, 97]].forEach(([nx, ny]) => {
      ctx.fillStyle = '#78350f'; ctx.beginPath(); ctx.arc(nx, ny, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(nx - 0.6, ny - 0.6, 0.9, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();

    ctx.strokeStyle = 'rgba(69,26,3,0.72)'; ctx.lineWidth = 1.25;
    rRect(ctx, 25, 51, 68, 55, 7); ctx.stroke();
    drawInnerBevel(ctx, 25, 51, 68, 55, 7, 0.30, 0.28);
  };

  // --- 45. CHOINKA ZAPACHOWA ---
  SHAPE_DRAWERS.tree_scent = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 111, 28, 5, 0.30);

    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(60, 22); ctx.bezierCurveTo(51, 8, 69, 8, 60, 22);
    ctx.stroke();

    ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
    rRect(ctx, 22, 62, 76, 48, 4); ctx.fill();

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
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    for (let i = 0; i < 45; i++) {
      ctx.fillRect(28 + ((i * 19) % 64), 24 + ((i * 29) % 76), 1.6, 1.6);
    }
    ctx.fillStyle = '#052e16'; ctx.fillRect(24, 64, 72, 19);
    ctx.fillStyle = c2; ctx.fillRect(24, 66, 72, 15);
    ctx.fillStyle = '#052e16'; ctx.font = '900 8.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('LAS SOSNA', 60, 76.5);
    ctx.restore();

    traceTree();
    ctx.strokeStyle = c3; ctx.lineWidth = 1.6; ctx.stroke();

    ctx.fillStyle = '#090d16'; ctx.beginPath(); ctx.arc(60, 26, 2.2, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1;
    rRect(ctx, 22, 62, 76, 48, 4); ctx.stroke();
    drawGlossSweep(ctx, 22, 62, 76, 48, 0.22);
  };
  // === KONIEC CZĘŚCI 2/3 — WKLEJ CZĘŚĆ 3/3 BEZPOŚREDNIO PONIŻEJ ===
   // --- 46. ZUPKA CHIŃSKA OSTRA ---
  SHAPE_DRAWERS.ramen = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 109, 34, 6, 0.40);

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

    ctx.fillStyle = '#450a0a'; ctx.fillRect(20, 33, 80, 13);
    ctx.fillStyle = c2; ctx.fillRect(20, 45, 80, 2.2); ctx.fillRect(20, 94, 80, 2);

    ctx.fillStyle = '#fef08a'; ctx.font = '900 8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('NOODLE CUP · 3 MIN', 60, 42.5);

    ctx.fillStyle = '#18181b';
    ctx.beginPath(); ctx.ellipse(60, 74, 24, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = c2; ctx.lineWidth = 1.4; ctx.stroke();

    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.1;
    for (let ny = 66; ny <= 79; ny += 4.2) {
      ctx.beginPath();
      ctx.moveTo(41, ny); ctx.quadraticCurveTo(50, ny - 4, 60, ny); ctx.quadraticCurveTo(70, ny + 4, 79, ny);
      ctx.stroke();
    }
    ctx.fillStyle = '#22c55e';
    [[48, 69], [56, 73], [67, 68], [62, 77]].forEach(([gx, gy]) => ctx.fillRect(gx, gy, 3.2, 2));
    ctx.strokeStyle = '#fef3c7'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(64, 57); ctx.lineTo(86, 51); ctx.moveTo(66, 61); ctx.lineTo(88, 56); ctx.stroke();

    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.arc(38, 63, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#991b1b'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#b91c1c'; ctx.font = '900 7.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('HOT!', 38, 66);

    ctx.fillStyle = '#fef9c3'; ctx.font = '900 7.5px "Space Grotesk", sans-serif';
    ctx.fillText('KURCZAK OSTRY', 60, 103);

    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(28, 34, 8, 72);
    ctx.restore();

    traceCup();
    ctx.strokeStyle = 'rgba(69,10,10,0.68)'; ctx.lineWidth = 1.25; ctx.stroke();

    const rimG = ctx.createLinearGradient(17, 25, 103, 25);
    rimG.addColorStop(0, '#ca8a04'); rimG.addColorStop(0.35, '#fef9c3'); rimG.addColorStop(0.75, '#facc15'); rimG.addColorStop(1, '#854d0e');
    ctx.fillStyle = rimG;
    rRect(ctx, 17, 25, 86, 9, 4); ctx.fill();
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath(); ctx.moveTo(96, 25); ctx.lineTo(108, 22); ctx.lineTo(105, 31); ctx.lineTo(96, 31); ctx.closePath(); ctx.fill();
    ctx.stroke();
  };

  // --- 47. KABANOSY WIEPRZOWE ---
  SHAPE_DRAWERS.kabanosy = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 110, 41, 6, 0.38);

    drawFoilCrimp(ctx, 22, 12, 76, false, 13, -4.5, '#f87171', '#450a0a');

    const pkgG = ctx.createLinearGradient(20, 12, 100, 106);
    pkgG.addColorStop(0, shadeHex(c1, 0.18)); pkgG.addColorStop(0.55, c1); pkgG.addColorStop(1, c3);
    ctx.fillStyle = pkgG;
    rRect(ctx, 20, 12, 80, 95, 6); ctx.fill();

    ctx.save();
    rRect(ctx, 20, 12, 80, 95, 6); ctx.clip();

    ctx.fillStyle = '#090d16'; rRect(ctx, 50, 15.5, 20, 5, 2.5); ctx.fill();
    ctx.fillStyle = c2; ctx.font = '900 9.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('KABANOSY', 60, 30);
    ctx.fillStyle = '#fca5a5'; ctx.font = '800 5.8px Inter, sans-serif';
    ctx.fillText('WĘDZONE DREWNO BUKOWE', 60, 37.5);

    ctx.fillStyle = '#1c120d';
    rRect(ctx, 27, 42, 66, 56, 5); ctx.fill();

    for (let i = 0; i < 5; i++) {
      const kx = 32 + i * 12;
      const kbG = ctx.createLinearGradient(kx, 45, kx + 9, 45);
      kbG.addColorStop(0, '#451208'); kbG.addColorStop(0.35, '#9a3412');
      kbG.addColorStop(0.62, '#7c2d12'); kbG.addColorStop(1, '#2b0904');
      ctx.fillStyle = kbG;
      rRect(ctx, kx, 44, 8.8, 52, 4.4); ctx.fill();
      ctx.strokeStyle = 'rgba(254,215,170,0.22)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(kx + 2.4, 47); ctx.lineTo(kx + 2.4, 93); ctx.stroke();
      ctx.strokeStyle = 'rgba(24,8,4,0.45)'; ctx.lineWidth = 0.9;
      for (let fy = 52; fy < 92; fy += 9) {
        ctx.beginPath(); ctx.moveTo(kx + 1, fy); ctx.lineTo(kx + 7.5, fy + 1.8); ctx.stroke();
      }
    }

    ctx.fillStyle = '#eab308'; ctx.beginPath(); ctx.arc(84, 51, 9.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#090d16'; ctx.font = '900 6.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('185g', 84, 50.5); ctx.font = '800 4.6px Inter, sans-serif'; ctx.fillText('MIĘSA', 84, 56);

    ctx.strokeStyle = c2; ctx.lineWidth = 1.2; rRect(ctx, 27, 42, 66, 56, 5); ctx.stroke();
    drawGlossSweep(ctx, 27, 42, 66, 56, 0.30);
    ctx.restore();

    ctx.strokeStyle = 'rgba(69,10,10,0.72)'; ctx.lineWidth = 1.2;
    rRect(ctx, 20, 12, 80, 95, 6); ctx.stroke();
    drawInnerBevel(ctx, 20, 12, 80, 95, 6, 0.26, 0.26);
  };

  // --- 48. SŁOIK OGÓRKÓW KISZONYCH ---
  SHAPE_DRAWERS.jar = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 111, 36, 6, 0.40);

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

    ctx.fillStyle = 'rgba(240, 253, 244, 0.55)'; ctx.fillRect(26, 26, 68, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.beginPath(); ctx.ellipse(60, 35, 32, 2.5, 0, 0, Math.PI * 2); ctx.fill();

    const pickles = [[38, 74, -0.10, 9.5, 31], [54, 72, 0.04, 10, 33], [70, 74, -0.05, 9.5, 31], [83, 76, 0.12, 8.5, 29]];
    pickles.forEach(([px, py, rot, rx, ry]) => {
      ctx.save(); ctx.translate(px, py); ctx.rotate(rot);
      const pkG = ctx.createLinearGradient(-rx, 0, rx, 0);
      pkG.addColorStop(0, '#14532d'); pkG.addColorStop(0.38, '#4d7c0f'); pkG.addColorStop(0.75, c1); pkG.addColorStop(1, '#052e16');
      ctx.fillStyle = pkG;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(5,46,22,0.55)'; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.fillStyle = 'rgba(190,242,100,0.45)';
      for (let by = -20; by <= 20; by += 10) {
        ctx.beginPath(); ctx.arc(((by / 10) % 2) * 3 - 1, by, 1.3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    });

    ctx.strokeStyle = '#365314'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(46, 39); ctx.quadraticCurveTo(60, 44, 76, 38); ctx.stroke();
    ctx.fillStyle = '#fef9c3'; ctx.beginPath(); ctx.ellipse(42, 98, 5, 3.5, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ca8a04';
    [[54, 101], [63, 102], [72, 99], [49, 103]].forEach(([sx, sy]) => {
      ctx.beginPath(); ctx.arc(sx, sy, 1.3, 0, Math.PI * 2); ctx.fill();
    });

    ctx.fillStyle = 'rgba(220,252,231,0.16)'; ctx.fillRect(26, 35, 68, 70);
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(26, 103, 68, 6);

    ctx.fillStyle = c2; rRect(ctx, 30, 56, 60, 29, 3); ctx.fill();
    ctx.strokeStyle = c3; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = '#b91c1c'; ctx.fillRect(32, 58, 56, 5.5);
    ctx.fillStyle = '#14532d'; ctx.font = '900 9.5px "Space Grotesk", serif'; ctx.textAlign = 'center';
    ctx.fillText('OGÓRKI', 60, 73);
    ctx.fillStyle = '#78350f'; ctx.font = '800 6.2px Inter, sans-serif';
    ctx.fillText('KISZONE DOMOWE', 60, 81.5);

    ctx.fillStyle = 'rgba(255,255,255,0.48)'; ctx.fillRect(31, 34, 5.5, 68);
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(84, 34, 3.2, 68);
    ctx.restore();

    traceJar();
    ctx.strokeStyle = 'rgba(20, 83, 45, 0.68)'; ctx.lineWidth = 1.25; ctx.stroke();

    const lidG = drawMetallicSheenVertical(ctx, 37, 13, 46, 14, '#eab308', '#854d0e', 0.50);
    ctx.fillStyle = lidG;
    rRect(ctx, 37, 13, 46, 14, 3.5); ctx.fill();
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1.15; ctx.stroke();
    ctx.strokeStyle = 'rgba(113,63,18,0.45)'; ctx.lineWidth = 0.9;
    for (let lx = 41; lx <= 79; lx += 4.5) {
      ctx.beginPath(); ctx.moveTo(lx, 15); ctx.lineTo(lx, 25); ctx.stroke();
    }
  };

  // --- 49. WORECZKI NIKOTYNOWE SNUS 18+ ---
  SHAPE_DRAWERS.snus = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 102, 42, 9, 0.42);

    ctx.fillStyle = shadeHex(c3, -0.35);
    ctx.beginPath(); ctx.arc(60, 63, 43, 0, Math.PI * 2); ctx.fill();

    const rimG = ctx.createLinearGradient(18, 18, 102, 102);
    rimG.addColorStop(0, '#ffffff');
    rimG.addColorStop(0.32, '#7dd3fc');
    rimG.addColorStop(0.68, c1);
    rimG.addColorStop(1, c3);
    ctx.fillStyle = rimG;
    ctx.beginPath(); ctx.arc(60, 58, 43, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(12,74,110,0.75)'; ctx.lineWidth = 1.25; ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(60, 58, 35.5, 0, Math.PI * 2); ctx.stroke();

    const coreG = ctx.createRadialGradient(50, 46, 5, 60, 58, 34);
    coreG.addColorStop(0, '#1e3a8a'); coreG.addColorStop(0.6, '#0f172a'); coreG.addColorStop(1, '#020617');
    ctx.fillStyle = coreG;
    ctx.beginPath(); ctx.arc(60, 58, 32, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.3; ctx.stroke();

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

    for (let d = 0; d < 4; d++) {
      ctx.fillStyle = d < 3 ? '#38bdf8' : '#f43f5e';
      ctx.beginPath(); ctx.arc(49.5 + d * 7, 75.5, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#f87171'; ctx.font = '900 6.2px monospace';
    ctx.fillText('18+ · 20 SZT.', 60, 85);

    ctx.save();
    ctx.beginPath(); ctx.arc(60, 58, 42, 0, Math.PI * 2); ctx.clip();
    drawGlossSweep(ctx, 18, 16, 84, 84, 0.28);
    ctx.restore();
  };

  // =========================================================================
  // 2B. 12 NOWYCH KSZTAŁTÓW HD (50–61: EKSPOZYTOR PRZY KASIE + STOJAK PODST.)
  // =========================================================================

  // --- 50. PLASTRY Z OPATRUNKIEM (PUDEŁKO APTECZNE 2.5D + WYSUNIĘTY PLASTER) ---
  SHAPE_DRAWERS.plasters = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 62, 102, 46, 7.5, 0.36);

    ctx.save();
    ctx.translate(82, 54);
    ctx.rotate(0.18);
    const plG = ctx.createLinearGradient(-16, -24, 16, 24);
    plG.addColorStop(0, '#f3d1a7'); plG.addColorStop(0.55, '#dfa874'); plG.addColorStop(1, '#b67d4a');
    ctx.fillStyle = plG;
    rRect(ctx, -14, -27, 28, 54, 13); ctx.fill();
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.55)'; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.fillStyle = '#fffbeb';
    rRect(ctx, -9, -11, 18, 22, 2.5); ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)'; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillStyle = 'rgba(120, 53, 15, 0.45)';
    [[-6, -20], [0, -20], [6, -20], [-6, -15], [6, -15], [-6, 15], [6, 15], [-6, 20], [0, 20], [6, 20]].forEach(([dx, dy]) => {
      ctx.beginPath(); ctx.arc(dx, dy, 1.0, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();

    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath(); ctx.moveTo(82, 26); ctx.lineTo(88, 29); ctx.lineTo(88, 95); ctx.lineTo(82, 98); ctx.closePath(); ctx.fill();

    const boxG = ctx.createLinearGradient(14, 24, 82, 98);
    boxG.addColorStop(0, '#ffffff'); boxG.addColorStop(0.75, c2); boxG.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = boxG;
    rRect(ctx, 14, 24, 68, 74, 5); ctx.fill();

    ctx.save();
    rRect(ctx, 14, 24, 68, 74, 5); ctx.clip();
    drawPaperGrain(ctx, 14, 24, 68, 74, 20, 0.05);

    const topG = ctx.createLinearGradient(14, 24, 82, 46);
    topG.addColorStop(0, c1); topG.addColorStop(1, c3);
    ctx.fillStyle = topG; ctx.fillRect(14, 24, 68, 22);

    ctx.fillStyle = '#ffffff'; ctx.font = '900 9.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PLASTRY', 48, 38.5);

    ctx.fillStyle = '#dcfce7'; ctx.beginPath(); ctx.arc(48, 63, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#16a34a'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#16a34a';
    rRect(ctx, 44.5, 53.5, 7, 19, 1.5); ctx.fill();
    rRect(ctx, 38.5, 59.5, 19, 7, 1.5); ctx.fill();

    ctx.fillStyle = '#334155'; ctx.font = '800 6.8px monospace';
    ctx.fillText('WODOODPORNE', 48, 85);
    ctx.fillStyle = c3; ctx.font = '900 7px "Space Grotesk", sans-serif';
    ctx.fillText('10 SZT.', 48, 93.5);
    drawGlossSweep(ctx, 14, 24, 68, 74, 0.24);
    ctx.restore();

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.52)'; ctx.lineWidth = 1.25;
    rRect(ctx, 14, 24, 68, 74, 5); ctx.stroke();
    drawInnerBevel(ctx, 14, 24, 68, 74, 5, 0.34, 0.18);
  };

  // --- 51. CUKIERKI MIĘTOWE (ROLKA ZE SREBERKIEM I PASTYLKAMI 3D) ---
  SHAPE_DRAWERS.mints = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 88, 48, 9.5, 0.36);

    ctx.save();
    ctx.translate(60, 60);
    ctx.rotate(-0.24);

    for (let i = 1; i >= 0; i--) {
      const px = 38 + i * 7;
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath(); ctx.ellipse(px + 2.5, 0, 6.5, 15.5, 0, 0, Math.PI * 2); ctx.fill();
      const mG = ctx.createRadialGradient(px - 2, -5, 1, px, 0, 16);
      mG.addColorStop(0, '#ffffff'); mG.addColorStop(0.65, '#ecfdf5'); mG.addColorStop(1, '#94a3b8');
      ctx.fillStyle = mG;
      ctx.beginPath(); ctx.ellipse(px, 0, 6.5, 15.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)'; ctx.lineWidth = 0.9; ctx.stroke();
    }

    const foilG = ctx.createLinearGradient(25, -16, 39, 16);
    foilG.addColorStop(0, '#94a3b8'); foilG.addColorStop(0.45, '#f8fafc'); foilG.addColorStop(1, '#64748b');
    ctx.fillStyle = foilG;
    ctx.fillRect(26, -16, 11, 32);

    drawFoilCrimp(ctx, -47, -15.5, 31, true, 7, -5.5, '#6ee7b7', c3);

    const cylG = ctx.createLinearGradient(0, -17, 0, 17);
    cylG.addColorStop(0, shadeHex(c3, -0.25));
    cylG.addColorStop(0.24, shadeHex(c1, 0.35));
    cylG.addColorStop(0.42, '#a7f3d0');
    cylG.addColorStop(0.62, c1);
    cylG.addColorStop(0.88, c3);
    cylG.addColorStop(1, '#022c22');
    ctx.fillStyle = cylG;
    rRect(ctx, -47, -16.5, 76, 33, 4); ctx.fill();

    ctx.save();
    rRect(ctx, -47, -16.5, 76, 33, 4); ctx.clip();
    ctx.fillStyle = '#064e3b'; ctx.fillRect(-47, -16.5, 76, 5.5); ctx.fillRect(-47, 11, 76, 5.5);
    ctx.fillStyle = c2; ctx.fillRect(-47, -11, 76, 1.5); ctx.fillRect(-47, 9.5, 76, 1.5);

    ctx.fillStyle = '#4ade80';
    ctx.beginPath(); ctx.ellipse(-34, 0, 7, 4, -0.45, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(-39, 2); ctx.lineTo(-29, -2); ctx.stroke();

    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.font = '900 10.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('MIĘTÓWKI', 1, 4.8);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('MIĘTÓWKI', 0, 3.8);

    ctx.fillStyle = 'rgba(255,255,255,0.30)';
    ctx.fillRect(-47, -11, 76, 3.5);
    ctx.restore();

    ctx.strokeStyle = 'rgba(6, 78, 59, 0.72)'; ctx.lineWidth = 1.15;
    rRect(ctx, -47, -16.5, 76, 33, 4); ctx.stroke();
    ctx.restore();
  };

  // --- 52. POMADKA OCHRONNA (SZTYFT 3D Z ODSŁONIĘTYM BALSAMEM I SKUWKA OBOK) ---
  SHAPE_DRAWERS.lipbalm = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 108, 36, 6, 0.36);

    const capG = drawMetallicSheenVertical(ctx, 69, 48, 25, 58, c1, c3, 0.40);
    ctx.fillStyle = capG;
    rRect(ctx, 69, 48, 25, 58, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.62)'; ctx.lineWidth = 1.15; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(74, 52, 3.5, 50);

    const sx = 28;
    const waxG = ctx.createLinearGradient(sx + 6, 14, sx + 28, 38);
    waxG.addColorStop(0, '#fffbeb'); waxG.addColorStop(0.55, c2); waxG.addColorStop(1, '#e7c686');
    ctx.fillStyle = waxG;
    ctx.beginPath();
    ctx.moveTo(sx + 7, 25);
    ctx.quadraticCurveTo(sx + 16, 10, sx + 26, 16);
    ctx.lineTo(sx + 26, 40); ctx.lineTo(sx + 7, 40);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(180, 130, 60, 0.55)'; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath(); ctx.ellipse(sx + 16.5, 19.5, 7, 3.5, -0.35, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = drawMetallicSheenVertical(ctx, sx + 4, 36, 25, 10, '#f8fafc', '#94a3b8', 0.45);
    ctx.fillRect(sx + 4, 36, 25, 10);

    const tubeG = drawMetallicSheenVertical(ctx, sx + 1, 44, 31, 52, '#f8fafc', '#cbd5e1', 0.45);
    ctx.fillStyle = tubeG;
    rRect(ctx, sx + 1, 44, 31, 52, 3); ctx.fill();

    ctx.save();
    rRect(ctx, sx + 1, 44, 31, 52, 3); ctx.clip();
    ctx.fillStyle = c1; ctx.fillRect(sx + 1, 52, 31, 30);
    ctx.fillStyle = '#fde047'; ctx.fillRect(sx + 1, 52, 31, 2.5); ctx.fillRect(sx + 1, 79.5, 31, 2.5);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 7.2px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('CARE', sx + 16.5, 65.5);
    ctx.fillStyle = '#bae6fd'; ctx.font = '800 5.5px monospace';
    ctx.fillText('BALM SPF', sx + 16.5, 74.5);
    ctx.restore();

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)'; ctx.lineWidth = 1.15;
    rRect(ctx, sx + 1, 44, 31, 52, 3); ctx.stroke();

    const dialG = drawMetallicSheenVertical(ctx, sx + 1, 95, 31, 12, c1, c3, 0.35);
    ctx.fillStyle = dialG;
    rRect(ctx, sx + 1, 95, 31, 12, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 0.85;
    for (let rx = sx + 5; rx <= sx + 28; rx += 4.5) {
      ctx.beginPath(); ctx.moveTo(rx, 97); ctx.lineTo(rx, 105); ctx.stroke();
    }
  };

  // --- 53. CHUSTECZKI NAWILŻANE (PODUSZKOWA PACZKA Z KLAPKĄ I ALOESEM) ---
  SHAPE_DRAWERS.wetwipes = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 96, 48, 8.5, 0.36);

    drawFoilCrimp(ctx, 14, 32, 54, true, 10, -5.5, '#67e8f9', c3);
    drawFoilCrimp(ctx, 106, 32, 54, true, 10, 5.5, '#67e8f9', c3);

    const bg = ctx.createLinearGradient(14, 28, 106, 90);
    bg.addColorStop(0, '#a5f3fc'); bg.addColorStop(0.32, c1); bg.addColorStop(0.76, c3); bg.addColorStop(1, '#083344');
    ctx.fillStyle = bg;
    rRect(ctx, 14, 28, 92, 62, 10); ctx.fill();

    ctx.save();
    rRect(ctx, 14, 28, 92, 62, 10); ctx.clip();

    ctx.fillStyle = c2;
    ctx.beginPath();
    ctx.moveTo(14, 58); ctx.bezierCurveTo(42, 48, 76, 68, 106, 54);
    ctx.lineTo(106, 90); ctx.lineTo(14, 90); ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#ffffff';
    rRect(ctx, 35, 34, 50, 22, 11); ctx.fill();
    ctx.strokeStyle = c3; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath(); ctx.arc(80, 45, 7, -Math.PI * 0.5, Math.PI * 0.5); ctx.fill();
    ctx.fillStyle = '#0369a1'; ctx.font = '900 7.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('FRESH', 57, 44.5);
    ctx.fillStyle = '#16a34a'; ctx.font = '800 5.5px Inter, sans-serif';
    ctx.fillText('OPEN ▸', 57, 51.8);

    ctx.fillStyle = '#0284c7';
    ctx.beginPath(); ctx.moveTo(27, 63); ctx.quadraticCurveTo(33, 72, 27, 77); ctx.quadraticCurveTo(21, 72, 27, 63); ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath(); ctx.ellipse(92, 72, 7.5, 3.8, -0.5, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#0f172a'; ctx.font = '900 8.2px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('NAWILŻANE', 60, 72);
    ctx.fillStyle = '#0369a1'; ctx.font = '800 6.2px monospace';
    ctx.fillText('ALOES · 15 SZT.', 60, 82);

    drawGlossSweep(ctx, 14, 28, 92, 62, 0.28);
    ctx.restore();

    ctx.strokeStyle = 'rgba(8, 51, 68, 0.65)'; ctx.lineWidth = 1.25;
    rRect(ctx, 14, 28, 92, 62, 10); ctx.stroke();
    drawInnerBevel(ctx, 14, 28, 92, 62, 10, 0.32, 0.22);
  };

  // --- 54. KOPERTA ZE ZNACZKIEM (KOPERTA C6, ZNACZEK Z PERFORACJĄ I STEMPEL) ---
  SHAPE_DRAWERS.envelope = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 96, 48, 8, 0.32);

    ctx.save();
    ctx.translate(60, 60);
    ctx.rotate(-0.07);

    const envG = ctx.createLinearGradient(-48, -32, 48, 32);
    envG.addColorStop(0, '#ffffff'); envG.addColorStop(0.65, c1); envG.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = envG;
    rRect(ctx, -48, -31, 96, 62, 3); ctx.fill();

    ctx.save();
    rRect(ctx, -48, -31, 96, 62, 3); ctx.clip();
    drawPaperGrain(ctx, -48, -31, 96, 62, 26, 0.05);

    for (let sx = -50; sx < 52; sx += 12) {
      ctx.fillStyle = (Math.floor((sx + 50) / 12) % 2 === 0) ? c2 : '#2563eb';
      ctx.beginPath(); ctx.moveTo(sx, 26); ctx.lineTo(sx + 7, 26); ctx.lineTo(sx + 4, 31); ctx.lineTo(sx - 3, 31); ctx.closePath(); ctx.fill();
    }

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-48, -31); ctx.lineTo(0, 2); ctx.lineTo(48, -31); ctx.stroke();

    ctx.fillStyle = '#ffffff'; ctx.fillRect(22, -25, 20, 23);
    ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([2, 1.8]); ctx.lineWidth = 1.1;
    ctx.strokeRect(22, -25, 20, 23); ctx.setLineDash([]);
    ctx.fillStyle = c2; ctx.fillRect(24.5, -22.5, 15, 18);
    ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(32, -14.5, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('MC', 32, -6.5);

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.48)'; ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.arc(17, -14, 9.5, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(17, -14, 6.5, 0, Math.PI * 2); ctx.stroke();
    for (let fy = -18; fy <= -10; fy += 4) {
      ctx.beginPath(); ctx.moveTo(-2, fy); ctx.quadraticCurveTo(4, fy - 2.5, 9, fy); ctx.stroke();
    }

    ctx.fillStyle = '#1d4ed8'; rRect(ctx, -42, -24, 34, 9.5, 1.5); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 5.6px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PRIORYTET', -25, -17.3);

    ctx.fillStyle = '#64748b';
    ctx.fillRect(-38, 4, 52, 2);
    ctx.fillRect(-38, 10.5, 44, 2);
    ctx.fillRect(-38, 17, 58, 2);

    drawGlossSweep(ctx, -48, -31, 96, 62, 0.16);
    ctx.restore();

    ctx.strokeStyle = hexToRgba(c3, 0.65); ctx.lineWidth = 1.25;
    rRect(ctx, -48, -31, 96, 62, 3); ctx.stroke();
    ctx.restore();
  };

  // --- 55. ŻELKI OWOCOWE MINI (TOREBKA Z OKIENKIEM I KOLOROWYMI MISIAMI) ---
  SHAPE_DRAWERS.gummies = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 107, 36, 6, 0.36);

    drawFoilCrimp(ctx, 22, 16, 76, false, 13, -5, '#fef08a', c3);
    drawFoilCrimp(ctx, 22, 102, 76, false, 13, 5, '#fef08a', c3);

    const bagG = ctx.createLinearGradient(20, 16, 100, 102);
    bagG.addColorStop(0, '#fde047'); bagG.addColorStop(0.45, c1); bagG.addColorStop(1, c3);
    ctx.fillStyle = bagG;
    rRect(ctx, 20, 16, 80, 86, 6); ctx.fill();

    ctx.save();
    rRect(ctx, 20, 16, 80, 86, 6); ctx.clip();

    ctx.fillStyle = '#090d16'; rRect(ctx, 51, 19.5, 18, 4.5, 2.2); ctx.fill();
    ctx.fillStyle = '#dc2626';
    rRect(ctx, 25, 27, 70, 18, 5); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#fef08a'; ctx.font = '900 10.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ŻELKI MINI', 60, 39.5);

    ctx.fillStyle = 'rgba(255, 251, 235, 0.90)';
    rRect(ctx, 27, 49, 66, 39, 8); ctx.fill();

    const bears = [
      [40, 62, '#ef4444', -0.25],
      [60, 60, '#22c55e', 0.15],
      [79, 63, '#f97316', 0.30],
      [49, 76, '#eab308', -0.15],
      [70, 77, '#ec4899', 0.20]
    ];
    bears.forEach(([bx, by, col, rot]) => {
      ctx.save(); ctx.translate(bx, by); ctx.rotate(rot);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(-4, -6.5, 2.4, 0, Math.PI * 2); ctx.arc(4, -6.5, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -3.5, 4.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 3.8, 5.4, 6.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.58)';
      ctx.beginPath(); ctx.ellipse(-1.8, -4.5, 1.4, 1.0, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-2.0, 2.2, 1.6, 2.6, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });

    ctx.strokeStyle = c2; ctx.lineWidth = 1.4; rRect(ctx, 27, 49, 66, 39, 8); ctx.stroke();
    ctx.fillStyle = '#451a03'; ctx.font = '800 6.2px monospace'; ctx.textAlign = 'center';
    ctx.fillText('OWOCOWE · 50g', 60, 96.5);

    drawGlossSweep(ctx, 20, 16, 80, 86, 0.26);
    ctx.restore();

    ctx.strokeStyle = 'rgba(120, 53, 15, 0.65)'; ctx.lineWidth = 1.2;
    rRect(ctx, 20, 16, 80, 86, 6); ctx.stroke();
    drawInnerBevel(ctx, 20, 16, 80, 86, 6, 0.30, 0.22);
  };

  // --- 56. SOCZEK W KARTONIKU 200ML (TETRA PAK 2.5D + ZGIĘTA SŁOMKA + ROSA) ---
  SHAPE_DRAWERS.juicebox = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 110, 34, 6, 0.38);

    ctx.save();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(91, 92); ctx.lineTo(91, 20); ctx.lineTo(75, 11); ctx.stroke();
    ctx.strokeStyle = c1; ctx.lineWidth = 2.0; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(91, 92); ctx.lineTo(91, 20); ctx.lineTo(75, 11); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    const sideG = ctx.createLinearGradient(79, 25, 92, 106);
    sideG.addColorStop(0, shadeHex(c3, 0.05)); sideG.addColorStop(1, shadeHex(c3, -0.35));
    ctx.fillStyle = sideG;
    ctx.beginPath(); ctx.moveTo(79, 24); ctx.lineTo(90, 29); ctx.lineTo(90, 104); ctx.lineTo(79, 107); ctx.closePath(); ctx.fill();

    ctx.fillStyle = shadeHex(c1, 0.38);
    ctx.beginPath(); ctx.moveTo(28, 24); ctx.lineTo(40, 19); ctx.lineTo(90, 24); ctx.lineTo(79, 28); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(41, 23, 2.2, 0, Math.PI * 2); ctx.fill();

    const frontG = ctx.createLinearGradient(28, 24, 79, 107);
    frontG.addColorStop(0, shadeHex(c1, 0.25)); frontG.addColorStop(0.55, c1); frontG.addColorStop(1, c3);
    ctx.fillStyle = frontG;
    rRect(ctx, 28, 24, 52, 83, 3); ctx.fill();

    ctx.save();
    rRect(ctx, 28, 24, 52, 83, 3); ctx.clip();

    ctx.fillStyle = '#ffffff'; ctx.fillRect(28, 24, 52, 19);
    ctx.fillStyle = c3; ctx.font = '900 9px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('SOCZEK', 54, 37);

    const apG = ctx.createRadialGradient(49, 61, 2, 54, 66, 17);
    apG.addColorStop(0, '#fef08a'); apG.addColorStop(0.45, '#84cc16'); apG.addColorStop(1, '#15803d');
    ctx.fillStyle = apG;
    ctx.beginPath(); ctx.arc(54, 67, 15.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#14532d'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#78350f'; ctx.fillRect(53, 47, 2.4, 6.5);
    ctx.fillStyle = '#4ade80'; ctx.beginPath(); ctx.ellipse(59, 50, 5.5, 2.8, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(48, 60, 4.2, 2.4, -0.5, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#052e16'; ctx.fillRect(28, 88, 52, 19);
    ctx.fillStyle = c2; ctx.font = '900 8px "Space Grotesk", monospace'; ctx.textAlign = 'center';
    ctx.fillText('100% OWOC', 54, 97.5);
    ctx.fillStyle = '#bbf7d0'; ctx.font = '700 6.2px monospace';
    ctx.fillText('200 ml', 54, 104.5);

    drawGlossSweep(ctx, 28, 24, 52, 83, 0.24);
    ctx.restore();

    ctx.strokeStyle = 'rgba(5, 46, 22, 0.65)'; ctx.lineWidth = 1.2;
    rRect(ctx, 28, 24, 52, 83, 3); ctx.stroke();
    drawInnerBevel(ctx, 28, 24, 52, 83, 3, 0.30, 0.20);
    drawDroplets(ctx, [[34, 48, 1.8], [73, 55, 1.9], [36, 80, 1.6]]);
  };

  // --- 57. HERBATNIKI MAŚLANE (KLASYCZNA PACZKA Z ZĄBKOWANYMI HERBATNIKAMI) ---
  SHAPE_DRAWERS.biscuits = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 92, 49, 8.5, 0.36);

    drawFoilCrimp(ctx, 13, 31, 56, true, 10, -5.5, '#93c5fd', c3);
    drawFoilCrimp(ctx, 107, 31, 56, true, 10, 5.5, '#93c5fd', c3);

    const wrapG = ctx.createLinearGradient(13, 30, 107, 88);
    wrapG.addColorStop(0, shadeHex(c1, 0.28)); wrapG.addColorStop(0.5, c1); wrapG.addColorStop(1, c3);
    ctx.fillStyle = wrapG;
    rRect(ctx, 13, 30, 94, 58, 5); ctx.fill();

    ctx.save();
    rRect(ctx, 13, 30, 94, 58, 5); ctx.clip();

    ctx.fillStyle = '#eab308'; ctx.fillRect(13, 30, 94, 5); ctx.fillRect(13, 83, 94, 5);

    const drawCookie = (cx, cy, rot) => {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
      const ckG = ctx.createLinearGradient(-15, -11, 15, 11);
      ckG.addColorStop(0, '#fde68a'); ckG.addColorStop(0.55, '#d99a44'); ckG.addColorStop(1, '#9a5b1a');
      ctx.fillStyle = ckG;
      rRect(ctx, -15, -11, 30, 22, 3.5); ctx.fill();
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1.1; ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 251, 235, 0.55)'; ctx.lineWidth = 0.8;
      rRect(ctx, -12, -8, 24, 16, 2); ctx.stroke();
      ctx.fillStyle = '#78350f';
      for (let gx = -8; gx <= 8; gx += 8) {
        for (let gy = -4; gy <= 4; gy += 8) {
          ctx.beginPath(); ctx.arc(gx, gy, 1.1, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    };
    drawCookie(86, 54, 0.16);
    drawCookie(80, 64, -0.10);

    ctx.fillStyle = c2; rRect(ctx, 18, 39, 49, 40, 4); ctx.fill();
    ctx.strokeStyle = '#eab308'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = c3; ctx.font = '900 7.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('HERBATNIKI', 42.5, 53);
    ctx.fillStyle = '#b45309'; ctx.font = '800 6.8px Inter, sans-serif';
    ctx.fillText('MAŚLANE', 42.5, 63);
    ctx.fillStyle = '#475569'; ctx.font = '700 5.8px monospace';
    ctx.fillText('PETIT · 50g', 42.5, 73);

    drawGlossSweep(ctx, 13, 30, 94, 58, 0.24);
    ctx.restore();

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.62)'; ctx.lineWidth = 1.2;
    rRect(ctx, 13, 30, 94, 58, 5); ctx.stroke();
    drawInnerBevel(ctx, 13, 30, 94, 58, 5, 0.30, 0.22);
  };

  // --- 58. CHRUPKI KUKURYDZIANE (PĘKATA ŻÓŁTA PACZKA + CHRUPKI) ---
  SHAPE_DRAWERS.cornpuffs = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 108, 39, 6.5, 0.36);

    drawFoilCrimp(ctx, 22, 16, 76, false, 14, -5.5, '#fef08a', c3);
    drawFoilCrimp(ctx, 22, 102, 76, false, 14, 5.5, '#fef08a', c3);

    const traceBag = () => {
      ctx.beginPath();
      ctx.moveTo(22, 16); ctx.lineTo(98, 16);
      ctx.bezierCurveTo(105, 44, 105, 74, 98, 102);
      ctx.lineTo(22, 102);
      ctx.bezierCurveTo(15, 74, 15, 44, 22, 16);
      ctx.closePath();
    };

    traceBag();
    const bagG = ctx.createLinearGradient(16, 16, 104, 16);
    bagG.addColorStop(0, c3); bagG.addColorStop(0.26, '#fef08a'); bagG.addColorStop(0.55, c1); bagG.addColorStop(1, '#854d0e');
    ctx.fillStyle = bagG; ctx.fill();

    ctx.save();
    traceBag(); ctx.clip();

    ctx.fillStyle = '#15803d'; rRect(ctx, 23, 22, 74, 22, 5); ctx.fill();
    ctx.strokeStyle = c2; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = '#fef08a'; ctx.font = '900 11.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('CHRUPKI', 60, 35.5);
    ctx.fillStyle = '#bbf7d0'; ctx.font = '800 5.5px Inter, sans-serif';
    ctx.fillText('KUKURYDZIANE', 60, 42);

    const puffs = [[42, 65, -0.4], [61, 61, 0.25], [76, 68, -0.55], [53, 76, 0.45]];
    puffs.forEach(([px, py, rot]) => {
      ctx.save(); ctx.translate(px, py); ctx.rotate(rot);
      const pfG = ctx.createLinearGradient(0, -6, 0, 6);
      pfG.addColorStop(0, '#fffbeb'); pfG.addColorStop(0.55, '#facc15'); pfG.addColorStop(1, '#ca8a04');
      ctx.fillStyle = pfG;
      rRect(ctx, -15, -5.5, 30, 11, 5.5); ctx.fill();
      ctx.strokeStyle = 'rgba(133, 77, 14, 0.55)'; ctx.lineWidth = 0.85; ctx.stroke();
      ctx.fillStyle = 'rgba(161, 98, 7, 0.35)';
      ctx.fillRect(-8, -1.5, 2, 1.5); ctx.fillRect(0, 1, 2, 1.5); ctx.fillRect(7, -2, 2, 1.5);
      ctx.restore();
    });

    ctx.fillStyle = '#713f12'; ctx.fillRect(15, 87, 90, 15);
    ctx.fillStyle = '#fef9c3'; ctx.font = '800 6.5px monospace'; ctx.textAlign = 'center';
    ctx.fillText('LEKKIE · 60g', 60, 96.5);

    drawGlossSweep(ctx, 16, 16, 88, 86, 0.26);
    ctx.restore();

    traceBag();
    ctx.strokeStyle = 'rgba(113, 63, 18, 0.65)'; ctx.lineWidth = 1.2; ctx.stroke();
  };

  // --- 59. DRAŻE CZEKOLADOWE (KULTOWA FIOLETOWA PACZKA Z KULKAMI CZEKOLADOWYMI) ---
  SHAPE_DRAWERS.dragees = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 106, 37, 6, 0.38);

    drawFoilCrimp(ctx, 23, 18, 74, false, 12, -5, '#d8b4fe', c3);
    drawFoilCrimp(ctx, 23, 100, 74, false, 12, 5, '#d8b4fe', c3);

    const bg = drawMetallicSheenVertical(ctx, 22, 18, 76, 82, c1, c3, 0.28);
    ctx.fillStyle = bg;
    rRect(ctx, 22, 18, 76, 82, 6); ctx.fill();

    ctx.save();
    rRect(ctx, 22, 18, 76, 82, 6); ctx.clip();

    ctx.fillStyle = '#eab308';
    ctx.beginPath(); ctx.moveTo(22, 24); ctx.lineTo(98, 20); ctx.lineTo(98, 43); ctx.lineTo(22, 47); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3b0764'; ctx.font = '900 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('DRAŻE', 60, 37);
    ctx.fillStyle = '#78350f'; ctx.font = '800 5.6px Inter, sans-serif';
    ctx.fillText('CZEKOLADOWE', 60, 44);

    const balls = [[42, 63, 9], [60, 60, 9.5], [77, 64, 9], [50, 76, 9.5], [69, 77, 9]];
    balls.forEach(([bx, by, br]) => {
      const dg = ctx.createRadialGradient(bx - 3, by - 3, 1, bx, by, br);
      dg.addColorStop(0, '#c08457'); dg.addColorStop(0.32, '#6b2f14'); dg.addColorStop(0.80, '#3b1506'); dg.addColorStop(1, '#1c0802');
      ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.beginPath(); ctx.ellipse(bx - 3, by - 3.2, 2.6, 1.5, -0.5, 0, Math.PI * 2); ctx.fill();
    });

    ctx.fillStyle = c2; ctx.font = '800 6.5px monospace'; ctx.textAlign = 'center';
    ctx.fillText('KAKAO & KOKOS · 70g', 60, 94.5);
    drawGlossSweep(ctx, 22, 18, 76, 82, 0.25);
    ctx.restore();

    ctx.strokeStyle = 'rgba(59, 7, 100, 0.72)'; ctx.lineWidth = 1.2;
    rRect(ctx, 22, 18, 76, 82, 6); ctx.stroke();
    drawInnerBevel(ctx, 22, 18, 76, 82, 6, 0.28, 0.24);
  };

  // --- 60. BUŁKA KAJZERKA (ZŁOCISTA BUŁKA Z 5 NACIĘCIAMI NA PERGAMINIE) ---
  SHAPE_DRAWERS.kaiser_roll = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 60, 96, 46, 11, 0.36);

    ctx.save();
    ctx.translate(60, 74);
    ctx.rotate(-0.08);
    ctx.fillStyle = '#f8fafc';
    rRect(ctx, -45, -18, 90, 44, 4); ctx.fill();
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1; ctx.stroke();
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.25)'; ctx.lineWidth = 0.8;
    for (let lx = -38; lx <= 38; lx += 12) { ctx.beginPath(); ctx.moveTo(lx, -18); ctx.lineTo(lx, 26); ctx.stroke(); }
    ctx.restore();

    const rollG = ctx.createRadialGradient(48, 44, 6, 60, 58, 44);
    rollG.addColorStop(0, '#fde68a');
    rollG.addColorStop(0.45, c1);
    rollG.addColorStop(0.82, '#b45309');
    rollG.addColorStop(1, c3);
    ctx.fillStyle = rollG;
    ctx.beginPath(); ctx.ellipse(60, 58, 42, 34, 0, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.beginPath(); ctx.ellipse(60, 58, 41, 33, 0, 0, Math.PI * 2); ctx.clip();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - 0.4;
      const ex = 60 + Math.cos(a) * 38;
      const ey = 58 + Math.sin(a) * 30;
      const cx = 60 + Math.cos(a + 0.45) * 18;
      const cy = 58 + Math.sin(a + 0.45) * 14;
      ctx.strokeStyle = 'rgba(120, 53, 15, 0.65)'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(60, 55); ctx.quadraticCurveTo(cx, cy, ex, ey); ctx.stroke();
      ctx.strokeStyle = c2; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(60, 54); ctx.quadraticCurveTo(cx - 1, cy - 1, ex - 2, ey - 1.5); ctx.stroke();
    }

    const flG = ctx.createRadialGradient(54, 46, 2, 56, 48, 22);
    flG.addColorStop(0, 'rgba(255, 251, 235, 0.44)');
    flG.addColorStop(1, 'rgba(255, 251, 235, 0)');
    ctx.fillStyle = flG; ctx.beginPath(); ctx.arc(56, 48, 22, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(120, 53, 15, 0.62)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.ellipse(60, 58, 42, 34, 0, 0, Math.PI * 2); ctx.stroke();
  };

  // --- 61. ZESZYT W KRATKĘ A5 (OKŁADKA 2.5D, BLOK KARTEK, ETYKIETA SZKOLNA) ---
  SHAPE_DRAWERS.notebook_a5 = function (ctx, p) {
    const c1 = p.col1, c2 = p.col2, c3 = p.col3;
    drawContactShadow(ctx, 61, 108, 42, 6.5, 0.36);

    ctx.fillStyle = '#e2e8f0';
    rRect(ctx, 24, 15, 76, 91, 3); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 0.8; ctx.stroke();

    const covG = ctx.createLinearGradient(18, 12, 94, 102);
    covG.addColorStop(0, shadeHex(c1, 0.25)); covG.addColorStop(0.55, c1); covG.addColorStop(1, c3);
    ctx.fillStyle = covG;
    rRect(ctx, 18, 12, 76, 91, 3.5); ctx.fill();

    ctx.save();
    rRect(ctx, 18, 12, 76, 91, 3.5); ctx.clip();
    drawPaperGrain(ctx, 18, 12, 76, 91, 24, 0.05);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)'; ctx.lineWidth = 0.7;
    for (let gx = 28; gx < 94; gx += 9) { ctx.beginPath(); ctx.moveTo(gx, 12); ctx.lineTo(gx, 103); ctx.stroke(); }
    for (let gy = 20; gy < 103; gy += 9) { ctx.beginPath(); ctx.moveTo(18, gy); ctx.lineTo(94, gy); ctx.stroke(); }

    ctx.fillStyle = shadeHex(c3, -0.30); ctx.fillRect(18, 12, 8, 91);
    ctx.fillStyle = '#cbd5e1'; ctx.fillRect(20.5, 32, 2.2, 8); ctx.fillRect(20.5, 74, 2.2, 8);

    ctx.fillStyle = c2; rRect(ctx, 32, 26, 54, 34, 3); ctx.fill();
    ctx.strokeStyle = c3; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = c3; ctx.font = '900 8.5px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ZESZYT A5', 59, 38);
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(37, 45); ctx.lineTo(81, 45);
    ctx.moveTo(37, 52); ctx.lineTo(81, 52);
    ctx.stroke();

    ctx.fillStyle = 'rgba(15, 23, 42, 0.65)'; ctx.fillRect(26, 82, 68, 14);
    ctx.fillStyle = '#fef08a'; ctx.font = '800 6.5px monospace'; ctx.textAlign = 'center';
    ctx.fillText('32 KARTKI · KRATKA', 60, 91.5);

    drawMiniBarcode(ctx, 64, 65, 22, 10);
    drawGlossSweep(ctx, 18, 12, 76, 91, 0.22);
    ctx.restore();

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.62)'; ctx.lineWidth = 1.2;
    rRect(ctx, 18, 12, 76, 91, 3.5); ctx.stroke();
    drawInnerBevel(ctx, 18, 12, 76, 91, 3.5, 0.28, 0.22);
  };

  // =========================================================================
  // 3. DISPATCHER, CACHE OFFSCREEN (DPR 3.5×), PÓŁKA 18+ I CENÓWKI RYNKOWE v3.7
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

    if (spriteCache.size > 260) spriteCache.clear();
    spriteCache.set(key, c);
    return c;
  }

  function drawProductSprite(ctx, prod, x, y, w, h, opts = {}) {
    if (!prod || !ctx) return;
    const quality = opts.quality || 'ultra';
    const sprite = getSpriteCanvas(prod, quality);

    const isWideShelf = Boolean(opts.inShelf && !opts.backLayer && w > h * 1.65);
    const side = isWideShelf ? Math.min(w * 0.54, h * 1.16) : Math.min(w, h);
    const dx = x + (w - side) * 0.5;
    const dy = y + (h - side) * 0.5;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    if (ctx.imageSmoothingQuality) ctx.imageSmoothingQuality = 'high';

    if (opts.dragged) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 9;
    } else if (opts.onTray) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 3;
    }

    if (isWideShelf && (opts.stock || 0) >= 2) {
      const spread = Math.min(side * 0.42, (w - side) * 0.46);
      ctx.save();
      ctx.globalAlpha = 0.84;
      ctx.drawImage(sprite, dx - spread, dy + 1, side * 0.94, side * 0.94);
      ctx.drawImage(sprite, dx + spread, dy + 1, side * 0.94, side * 0.94);
      ctx.restore();
      ctx.drawImage(sprite, dx, dy - 1, side, side);
    } else {
      ctx.drawImage(sprite, dx, dy, side, side);
    }
    ctx.restore();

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

    if (opts.isHitOfDay) {
      ctx.fillStyle = '#eab308';
      rRect(ctx, r.x + 2, r.y + 2, 24, 12.5, 3); ctx.fill();
      ctx.strokeStyle = '#fef9c3'; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.fillStyle = '#090d16';
      ctx.font = '900 7px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('HIT', r.x + 14, r.y + 10.6);
    }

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

    const displayPriceGr = (opts && typeof opts.effectivePriceGr === 'number' && opts.effectivePriceGr > 0)
      ? opts.effectivePriceGr
      : prod.priceGr;
    const trend = (opts && Number(opts.priceTrend)) || 0;

    const tagH = 14.5;
    const tagY = r.y + r.h - tagH + 1;
    const tagX = r.x + 2.5;
    const tagW = r.w - 5;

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
      if (opts.isHitOfDay) { tagG.addColorStop(0, '#fef08a'); tagG.addColorStop(1, '#f59e0b'); }
      else if (prod.age18) { tagG.addColorStop(0, '#fef9c3'); tagG.addColorStop(1, '#fde047'); }
      else if (trend < 0) { tagG.addColorStop(0, '#dcfce7'); tagG.addColorStop(1, '#bbf7d0'); }
      else if (trend > 0) { tagG.addColorStop(0, '#fee2e2'); tagG.addColorStop(1, '#fecaca'); }
      else { tagG.addColorStop(0, '#ffffff'); tagG.addColorStop(1, '#e2e8f0'); }

      ctx.fillStyle = tagG;
      rRect(ctx, tagX, tagY, tagW, tagH, 3); ctx.fill();
      ctx.strokeStyle = (opts.hovered || opts.isHitOfDay) ? '#eab308' : (trend < 0 ? '#16a34a' : (trend > 0 ? '#dc2626' : '#475569'));
      ctx.lineWidth = (opts.hovered || opts.isHitOfDay) ? 1.45 : 0.9; ctx.stroke();

      if (prod.age18 && tagW >= 54) {
        ctx.fillStyle = '#dc2626';
        rRect(ctx, tagX + 1.5, tagY + 1.5, 19.5, tagH - 3, 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 7px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('18+', tagX + 11.2, tagY + 10.2);
      }

      const trendMark = trend > 0 ? '▲' : (trend < 0 ? '▼' : '');
      const priceTxt = (trendMark && tagW >= 62)
        ? `${trendMark}${dane.formatPlnShort(displayPriceGr)}`
        : dane.formatPlnShort(displayPriceGr);

      ctx.fillStyle = trend > 0 ? '#991b1b' : (trend < 0 ? '#14532d' : '#0f172a');
      ctx.font = '800 8.5px "Space Grotesk", monospace';
      ctx.textAlign = prod.age18 && tagW >= 54 ? 'right' : 'center';
      const tx = prod.age18 && tagW >= 54 ? tagX + tagW - 3.5 : tagX + tagW * 0.5;
      ctx.fillText(priceTxt, tx, tagY + 10.4);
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
    for (let i = 0; i < Math.min(36, list.length); i++) {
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
