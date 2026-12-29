/* ==========================================================================
   MECEPY GRY — Kiosk Mecepy (Symulator Kiosku 2D): Produkty, Tekstury HD i Cenówki
   Plik: gra-kiosk-produkty.js (v2.0 HD — Etap B2/6)
   Zakres v2.0 HD:
     - 30 szczegółowych kształtów opakowań obsługujących wszystkie 48 produktów
       z gra-kiosk-dane.js v2.0 (w tym 12 nowych: wafelek, lizak, chipsy,
       orzeszki, paluszki, czekolada 100g, cygaretki, herbata, reklamówka,
       zapałki PRL, zgrzewka wody 6×, super klej)
     - Offscreen Sprite Cache wysokiej rozdzielczości (DPR 2.0 / 2.5 / 3.5×)
       + żywe warstwy animacji pary dla kawy i herbaty
     - Cenówki półkowe z 18+, licznikiem sztuk i tooltipem dopasowanym do
       rozszerzonej panoramy (right_ext + under)
     - API rozbudowy: registerCustomProduct(), registerCustomRenderer(),
       clearSpriteCache(), warmSpriteCache()
   Wymaga: window.KioskDane (gra-kiosk-dane.js v2.0)
   Zero emoji · 100% Canvas 2D
   Eksport globalny: window.KioskProdukty
   ========================================================================== */
(function () {
  'use strict';

  function D() { return window.KioskDane; }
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

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '#ffffff').replace('#', '');
    if (clean.length !== 6) return `rgba(255,255,255,${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  function drawGlossStreak(ctx, x, y, w, h, alpha = 0.28) {
    const g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, `rgba(255,255,255,0)`);
    g.addColorStop(0.45, `rgba(255,255,255,${alpha})`);
    g.addColorStop(1, `rgba(255,255,255,0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  }

  function drawMicroBarcode(ctx, x, y, w, h, darkColor = '#0f172a') {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = darkColor;
    let cx = x + 1;
    let i = 0;
    while (cx < x + w - 1.5) {
      const bw = (i % 3 === 0) ? 1.4 : 0.7;
      ctx.fillRect(cx, y + 1, bw, Math.max(1, h - 2));
      cx += bw + ((i % 2 === 0) ? 1.1 : 0.8);
      i++;
    }
  }

  function drawTaxStamp(ctx, x, y, w, h) {
    // Klasyczna zielono-niebieska banderola akcyzowa na wyrobach 18+
    const g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, '#047857');
    g.addColorStop(0.5, '#38bdf8');
    g.addColorStop(1, '#047857');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(x, y + h * 0.42, w, Math.max(0.7, h * 0.16));
  }

  // =========================================================================
  // 1. REJESTR DODATKOWYCH PRODUKTÓW, WŁASNYCH RENDERERÓW I CACHE HD
  // =========================================================================
  const customProducts = [];
  const customProductMap = new Map();
  const customRenderers = new Map();
  const spriteCache = new Map();
  const thumbCache = new Map();
  const MAX_SPRITE_CACHE = 220;

  let cachedQuality = 'ultra';
  let qualityCheckedAt = 0;

  function resolveQuality(opts) {
    if (opts && (opts.quality === 'low' || opts.quality === 'medium' || opts.quality === 'ultra')) {
      return opts.quality;
    }
    const now = Date.now();
    if (now - qualityCheckedAt > 1200) {
      qualityCheckedAt = now;
      try {
        const s = D() && typeof D().loadSettings === 'function' ? D().loadSettings() : null;
        if (s && s.graphicsQuality) cachedQuality = s.graphicsQuality;
      } catch (_e) {}
    }
    return cachedQuality;
  }

  function getSpriteDpr(quality) {
    if (quality === 'low') return 2.0;
    if (quality === 'medium') return 2.5;
    return 3.5;
  }

  function clearSpriteCache() {
    spriteCache.clear();
    thumbCache.clear();
  }

  function getAllProducts() {
    const base = (D() && Array.isArray(D().PRODUCTS)) ? D().PRODUCTS : [];
    return customProducts.length > 0 ? base.concat(customProducts) : base;
  }

  function getProductById(prodId) {
    if (customProductMap.has(prodId)) return customProductMap.get(prodId);
    return D() && D().PRODUCT_MAP ? D().PRODUCT_MAP.get(prodId) || null : null;
  }

  function registerCustomProduct(spec) {
    if (!spec || !spec.id) return false;
    const prod = Object.assign({
      name: spec.id,
      shortName: spec.name ? String(spec.name).slice(0, 11) : spec.id,
      cat: 'drobne',
      zone: 'right_ext',
      shelfRow: undefined,
      shelfCol: undefined,
      priceGr: 499,
      packSize: 8,
      packCostGr: 2400,
      age18: false,
      unlockUpgrade: null,
      shape: 'bar',
      col1: '#3b82f6',
      col2: '#f8fafc',
      col3: '#1e3a8a',
      tags: ['drobne'],
      sweetness: 0,
      strength: 0,
      aliases: [],
      customSlotRect: null
    }, spec);

    if (customProductMap.has(prod.id)) {
      const idx = customProducts.findIndex((p) => p.id === prod.id);
      if (idx >= 0) customProducts[idx] = prod;
    } else {
      customProducts.push(prod);
    }
    customProductMap.set(prod.id, prod);
    thumbCache.delete(prod.id);
    clearSpriteCache();
    return true;
  }

  function registerCustomRenderer(shapeName, drawFn) {
    if (!shapeName || typeof drawFn !== 'function') return false;
    customRenderers.set(String(shapeName), drawFn);
    clearSpriteCache();
    return true;
  }

  function getCustomSlotRect(prod) {
    return (prod && prod.customSlotRect) ? prod.customSlotRect : null;
  }

  // =========================================================================
  // 2. SZCZEGÓŁOWE TEKSTURY HD — 30 KSZTAŁTÓW (ASPECT-LOCKED + CIENIOWANIE 3D)
  // =========================================================================
  function drawGum(ctx, prod, w, h) {
    const bw = Math.min(w * 0.88, h * 1.48);
    const bh = Math.min(h * 0.62, bw * 0.56);
    const x = (w - bw) * 0.5;
    const y = h - bh - 3;

    // Cień kontaktowy
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    roundedRect(ctx, x + 1, y + bh - 2, bw, 4, 2); ctx.fill();

    // Główny korpus paczki listków/drażetek
    const g = ctx.createLinearGradient(x, y, x, y + bh);
    g.addColorStop(0, prod.col2);
    g.addColorStop(0.24, prod.col1);
    g.addColorStop(0.84, prod.col1);
    g.addColorStop(1, prod.col3);
    ctx.fillStyle = g;
    roundedRect(ctx, x, y, bw, bh, Math.min(6, bh * 0.22)); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.25; ctx.stroke();

    // Białe pole brandingowe + ornament smaku
    const bandY = y + bh * 0.28;
    const bandH = bh * 0.44;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    roundedRect(ctx, x + 3, bandY, bw - 10, bandH, 2.5); ctx.fill();

    ctx.fillStyle = prod.col3;
    ctx.font = `800 ${clamp(Math.round(bandH * 0.68), 6, 11)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(prod.id === 'gum_mint' ? 'MIĘTA' : 'OWOC', x + (bw - 7) * 0.5, bandY + bandH * 0.52);

    // Drobne listki / jagódki smaku w rogu
    if (prod.id === 'gum_mint') {
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath(); ctx.ellipse(x + 6, y + 6, 3.2, 1.8, -0.5, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#db2777';
      ctx.beginPath(); ctx.arc(x + 5.5, y + 6, 2.0, 0, Math.PI * 2); ctx.arc(x + 8.5, y + 5, 1.7, 0, Math.PI * 2); ctx.fill();
    }

    // Złoty pasek zrywania folii
    ctx.fillStyle = '#fde047';
    ctx.fillRect(x + bw - 8, y + 1, 2.6, bh - 2);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x + bw - 7.5, y + 1, 0.9, bh - 2);
    drawGlossStreak(ctx, x + 3, y + 1.5, bw - 12, bh * 0.30, 0.38);
  }

  function drawBar(ctx, prod, w, h) {
    const bw = Math.min(w * 0.88, h * 1.95);
    const bh = Math.min(h * 0.52, bw * 0.44);
    const x = (w - bw) * 0.5;
    const y = h - bh - 4;
    const crimp = Math.max(3, bw * 0.07);

    // Ząbkowane końcówki folii
    ctx.fillStyle = prod.col3;
    ctx.beginPath();
    ctx.moveTo(x - crimp, y + 1); ctx.lineTo(x + 2, y + 1); ctx.lineTo(x + 2, y + bh - 1); ctx.lineTo(x - crimp, y + bh - 1);
    for (let cy = y + bh - 1; cy > y + 1; cy -= 3.5) {
      ctx.lineTo(x - crimp + ((Math.floor(cy) % 2 === 0) ? 1.5 : 0), cy - 1.7);
    }
    ctx.closePath(); ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x + bw - 2, y + 1); ctx.lineTo(x + bw + crimp, y + 1); ctx.lineTo(x + bw + crimp, y + bh - 1); ctx.lineTo(x + bw - 2, y + bh - 1);
    ctx.closePath(); ctx.fill();

    // Główna błyszcząca folia batona
    const g = ctx.createLinearGradient(x, y, x, y + bh);
    g.addColorStop(0, prod.col1);
    g.addColorStop(0.55, prod.col3);
    g.addColorStop(1, '#140a04');
    ctx.fillStyle = g;
    roundedRect(ctx, x, y, bw, bh, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.62)'; ctx.lineWidth = 1.2; ctx.stroke();

    // Ukośna błyszcząca wstęga
    ctx.fillStyle = prod.col2;
    ctx.beginPath();
    ctx.moveTo(x + bw * 0.14, y + bh - 1.5);
    ctx.lineTo(x + bw * 0.30, y + 1.5);
    ctx.lineTo(x + bw * 0.86, y + 1.5);
    ctx.lineTo(x + bw * 0.72, y + bh - 1.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = prod.col3;
    ctx.font = `800 ${clamp(Math.round(bh * 0.36), 6.5, 11)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(prod.id === 'bar_nut' ? 'ORZECH' : 'CZEKO', x + bw * 0.51, y + bh * 0.53);

    // Mini kostki czekolady / połówki orzecha
    ctx.fillStyle = prod.id === 'bar_nut' ? '#d97706' : '#451a03';
    ctx.beginPath(); ctx.arc(x + bw * 0.14, y + bh * 0.32, Math.max(2, bh * 0.13), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(x + 2, y + 1.6, bw - 4, Math.max(2, bh * 0.14));
  }

  function drawWafer(ctx, prod, w, h) {
    const bw = Math.min(w * 0.88, h * 1.9);
    const bh = Math.min(h * 0.54, bw * 0.48);
    const x = (w - bw) * 0.5;
    const y = h - bh - 4;

    // Wystający brzeg chrupiącego wafelka z kratką po prawej stronie!
    const wafW = bw * 0.28;
    ctx.fillStyle = '#e7b870';
    roundedRect(ctx, x + bw - wafW, y + 2, wafW + 2, bh - 4, 2); ctx.fill();
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 0.8;
    for (let gx = x + bw - wafW + 2; gx < x + bw + 1; gx += 4) {
      ctx.beginPath(); ctx.moveTo(gx, y + 3); ctx.lineTo(gx, y + bh - 3); ctx.stroke();
    }
    ctx.fillStyle = '#fffbeb'; // Jasny krem waniliowy w środku
    ctx.fillRect(x + bw - wafW, y + bh * 0.40, wafW + 2, bh * 0.18);

    // Przednia część opakowania
    const wrapW = bw * 0.78;
    const g = ctx.createLinearGradient(x, y, x, y + bh);
    g.addColorStop(0, '#fffbeb');
    g.addColorStop(0.42, prod.col1);
    g.addColorStop(1, prod.col2);
    ctx.fillStyle = g;
    roundedRect(ctx, x, y, wrapW, bh, 3); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.2; ctx.stroke();

    // Brązowy pas „WAFELEK”
    ctx.fillStyle = prod.col3;
    ctx.fillRect(x + 2, y + bh * 0.22, wrapW - 5, bh * 0.42);
    ctx.fillStyle = '#fef3c7';
    ctx.font = `800 ${clamp(Math.round(bh * 0.30), 6, 10)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WAFELEK', x + wrapW * 0.48, y + bh * 0.44);

    // Złote paski i połysk
    ctx.fillStyle = '#eab308';
    ctx.fillRect(x + 2, y + bh * 0.70, wrapW - 5, 2.2);
    drawGlossStreak(ctx, x + 2, y + 1.5, wrapW - 4, bh * 0.22, 0.36);
  }

  function drawLollipop(ctx, prod, w, h) {
    const cx = w * 0.5;
    const r = Math.min(w * 0.30, h * 0.28);
    const cy = Math.max(r + 4, h * 0.33);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.22);

    // Biały patyczek
    const stickH = Math.max(12, h - cy - r * 0.15);
    const sg = ctx.createLinearGradient(-2.5, 0, 2.5, 0);
    sg.addColorStop(0, '#cbd5e1'); sg.addColorStop(0.5, '#ffffff'); sg.addColorStop(1, '#94a3b8');
    ctx.fillStyle = sg;
    roundedRect(ctx, -2.5, r * 0.65, 5, stickH, 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.9; ctx.stroke();

    // Półprzezroczysta folia wiązana pod lizakiem
    ctx.fillStyle = 'rgba(224,242,254,0.38)';
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, r * 0.85);
    ctx.lineTo(-r * 0.75, r * 1.38);
    ctx.lineTo(r * 0.75, r * 1.38);
    ctx.lineTo(r * 0.4, r * 0.85);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 0.9; ctx.stroke();

    // Główka lizaka (wiśniowo-colowa kula)
    const cg = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    cg.addColorStop(0, '#fca5a5');
    cg.addColorStop(0.45, prod.col1);
    cg.addColorStop(1, prod.col3);
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.2; ctx.stroke();

    // Spirala karmelowa w środku
    ctx.strokeStyle = prod.col2;
    ctx.lineWidth = Math.max(1.4, r * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 3.8; a += 0.25) {
      const rr = (a / (Math.PI * 4.2)) * r * 0.78;
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (a === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Ostry szklany refleks
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.beginPath(); ctx.ellipse(-r * 0.36, -r * 0.34, r * 0.26, r * 0.14, -0.65, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawTicket(ctx, prod, w, h) {
    const bw = Math.min(w * 0.88, h * 1.45);
    const bh = Math.min(h * 0.72, bw * 0.72);
    const x = (w - bw) * 0.5;
    const y = h - bh - 4;

    ctx.save();
    // Ząbkowane wycięcie jak w prawdziwym bilecie papierowym
    ctx.beginPath();
    ctx.moveTo(x + 3, y); ctx.lineTo(x + bw - 3, y);
    ctx.arcTo(x + bw, y, x + bw, y + 3, 3);
    ctx.lineTo(x + bw, y + bh * 0.42);
    ctx.arc(x + bw, y + bh * 0.5, 3, -Math.PI * 0.5, Math.PI * 0.5, true);
    ctx.lineTo(x + bw, y + bh - 3);
    ctx.arcTo(x + bw, y + bh, x + bw - 3, y + bh, 3);
    ctx.lineTo(x + 3, y + bh);
    ctx.arcTo(x, y + bh, x, y + bh - 3, 3);
    ctx.lineTo(x, y + bh * 0.58);
    ctx.arc(x, y + bh * 0.5, 3, Math.PI * 0.5, -Math.PI * 0.5, true);
    ctx.lineTo(x, y + 3);
    ctx.arcTo(x, y, x + 3, y, 3);
    ctx.closePath();

    ctx.fillStyle = prod.col2;
    ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.3; ctx.stroke();

    // Górny pasek ZTM
    ctx.fillStyle = prod.col1;
    ctx.fillRect(x + 2, y + 1.5, bw - 4, bh * 0.28);
    ctx.fillStyle = '#090d16';
    ctx.font = `800 ${clamp(Math.round(bh * 0.18), 5.8, 9)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ZTM BILET', x + bw * 0.5, y + bh * 0.16);

    // Czas ważności
    ctx.fillStyle = prod.col3;
    ctx.font = `800 ${clamp(Math.round(bh * 0.30), 7.5, 14)}px "Space Grotesk", monospace`;
    ctx.fillText(prod.id === 'ticket_90' ? '90 MIN' : '20 MIN', x + bw * 0.5, y + bh * 0.55);

    // Pasek magnetyczny
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x + 5, y + bh - Math.max(4, bh * 0.16), bw - 10, Math.max(2.5, bh * 0.09));
    ctx.restore();
  }

  function drawLighter(ctx, prod, w, h) {
    const bh = h * 0.88;
    const bw = Math.min(w * 0.48, bh * 0.44);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;
    const hoodH = bh * 0.27;

    // Półprzezroczysty korpus z gazem
    const g = ctx.createLinearGradient(x, y + hoodH, x + bw, y + hoodH);
    g.addColorStop(0, prod.col3);
    g.addColorStop(0.35, prod.col1);
    g.addColorStop(0.7, '#f87171');
    g.addColorStop(1, prod.col3);
    ctx.fillStyle = g;
    roundedRect(ctx, x, y + hoodH, bw, bh - hoodH, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.58)'; ctx.lineWidth = 1.2; ctx.stroke();

    // Poziom skroplonego gazu + rurka zanurzeniowa
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x + 1.5, y + hoodH + 4, bw - 3, (bh - hoodH) * 0.28);
    ctx.fillStyle = 'rgba(255,255,255,0.48)';
    ctx.fillRect(x + bw * 0.46, y + hoodH + 1, 1.4, bh - hoodH - 4);

    // Stalowa osłona płomienia z otworami wentylacyjnymi
    const hg = ctx.createLinearGradient(x, y, x + bw * 0.62, y);
    hg.addColorStop(0, '#64748b'); hg.addColorStop(0.5, '#f1f5f9'); hg.addColorStop(1, '#475569');
    ctx.fillStyle = hg;
    roundedRect(ctx, x + 0.5, y, bw * 0.60, hoodH + 1, 2); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + 3, y + 4, bw * 0.32, 2.2);

    // Kółko krzesiwa i czerwony przycisk gazu
    ctx.fillStyle = '#475569';
    ctx.beginPath(); ctx.arc(x + bw * 0.72, y + hoodH * 0.44, Math.max(3, bw * 0.22), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath(); ctx.arc(x + bw * 0.72, y + hoodH * 0.44, Math.max(1.2, bw * 0.08), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#dc2626';
    roundedRect(ctx, x + bw * 0.60, y + hoodH * 0.64, bw * 0.40, hoodH * 0.42, 1.5); ctx.fill();
  }

  function drawCigPack(ctx, prod, w, h, isSlim = false) {
    const bh = h * 0.92;
    const bw = Math.min(w * (isSlim ? 0.56 : 0.68), bh * (isSlim ? 0.62 : 0.80));
    const x = (w - bw) * 0.5;
    const y = h - bh - 1.5;

    // Baza pudełka (lekko perłowa biel)
    const bg = ctx.createLinearGradient(x, y, x + bw, y + bh);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = bg;
    roundedRect(ctx, x, y, bw, bh, 2.5); ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.75)'; ctx.lineWidth = 1.25; ctx.stroke();

    // Górna klapka koloru marki
    ctx.fillStyle = prod.col1;
    ctx.beginPath();
    ctx.moveTo(x + 1, y + 1);
    ctx.lineTo(x + bw - 1, y + 1);
    ctx.lineTo(x + bw - 1, y + bh * 0.44);
    ctx.lineTo(x + bw * 0.5, y + bh * 0.30);
    ctx.lineTo(x + 1, y + bh * 0.44);
    ctx.closePath();
    ctx.fill();

    // Cień szczeliny klapki flip-top
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(x + 1, y + bh * 0.28); ctx.lineTo(x + bw - 1, y + bh * 0.28); ctx.stroke();

    // Złota obwódka + banderola akcyzowa
    ctx.fillStyle = '#fde047';
    ctx.fillRect(x + 2, y + bh * 0.45, bw - 4, 1.8);
    drawTaxStamp(ctx, x + bw * 0.28, y + 0.5, bw * 0.44, Math.max(2.5, bh * 0.08));

    if (prod.id === 'cig_green') {
      ctx.fillStyle = '#22c55e';
      ctx.beginPath(); ctx.arc(x + bw * 0.5, y + bh * 0.20, Math.max(2.6, bh * 0.11), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.stroke();
    } else if (isSlim) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${clamp(Math.round(bh * 0.17), 5.5, 8.5)}px "Space Grotesk", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SLIM', x + bw * 0.5, y + bh * 0.22);
    }

    // Ramka ostrzeżenia zdrowotnego u dołu
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + 2.2, y + bh * 0.55, bw - 4.4, bh * 0.37);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x + 4, y + bh * 0.61, bw - 8, Math.max(1.4, bh * 0.05));
    ctx.fillRect(x + 4, y + bh * 0.72, bw - 10, Math.max(1.4, bh * 0.05));
    ctx.fillRect(x + 4, y + bh * 0.82, bw - 11, Math.max(1.4, bh * 0.05));

    // Folia celofanowa (połysk pionowy)
    drawGlossStreak(ctx, x + 2, y + 1, bw * 0.22, bh - 2, 0.34);
  }

  function drawVape(ctx, prod, w, h) {
    const bh = h * 0.92;
    const bw = Math.min(w * 0.44, bh * 0.42);
    const x = (w - bw) * 0.5;
    const y = h - bh - 1.5;

    // Ergonomiczny ustnik
    ctx.fillStyle = '#1e293b';
    roundedRect(ctx, x + bw * 0.20, y, bw * 0.60, bh * 0.18, 2.5); ctx.fill();

    // Metaliczny gradient obudowy
    const g = ctx.createLinearGradient(x, y, x + bw, y + bh);
    g.addColorStop(0, prod.col2);
    g.addColorStop(0.38, prod.col1);
    g.addColorStop(1, prod.col3);
    ctx.fillStyle = g;
    roundedRect(ctx, x, y + bh * 0.14, bw, bh * 0.86, Math.min(6, bw * 0.32)); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.62)'; ctx.lineWidth = 1.2; ctx.stroke();

    // Mała ikonka smaku na obudowie
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(x + bw * 0.5, y + bh * 0.54, Math.max(2.2, bw * 0.18), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = prod.col3;
    ctx.beginPath(); ctx.arc(x + bw * 0.5, y + bh * 0.54, Math.max(1.2, bw * 0.09), 0, Math.PI * 2); ctx.fill();

    // Świecąca dioda LED u podstawy
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(x + bw * 0.5, y + bh - Math.max(4, bh * 0.1), Math.max(1.6, bw * 0.12), 0, Math.PI * 2); ctx.fill();
    drawGlossStreak(ctx, x + bw * 0.12, y + bh * 0.16, bw * 0.28, bh * 0.72, 0.42);
  }

  function drawLiquid(ctx, prod, w, h) {
    const bh = h * 0.90;
    const bw = Math.min(w * 0.52, bh * 0.56);
    const x = (w - bw) * 0.5;
    const y = h - bh - 1.5;

    // Nakrętka z zakraplaczem
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(x + bw * 0.26, y + bh * 0.28);
    ctx.lineTo(x + bw * 0.40, y);
    ctx.lineTo(x + bw * 0.60, y);
    ctx.lineTo(x + bw * 0.74, y + bh * 0.28);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = prod.col1;
    ctx.fillRect(x + bw * 0.18, y + bh * 0.24, bw * 0.64, Math.max(3, bh * 0.09));

    // Buteleczka Chubby 10ml
    ctx.fillStyle = prod.col3;
    roundedRect(ctx, x, y + bh * 0.30, bw, bh * 0.70, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.58)'; ctx.lineWidth = 1.1; ctx.stroke();

    // Etykieta owijana
    ctx.fillStyle = prod.col2;
    ctx.fillRect(x + 1.5, y + bh * 0.39, bw - 3, bh * 0.50);
    ctx.fillStyle = prod.col1;
    ctx.fillRect(x + 1.5, y + bh * 0.39, bw - 3, bh * 0.17);

    // Kropelka aromatu
    ctx.fillStyle = prod.col1;
    ctx.beginPath();
    ctx.moveTo(x + bw * 0.5, y + bh * 0.60);
    ctx.quadraticCurveTo(x + bw * 0.72, y + bh * 0.78, x + bw * 0.5, y + bh * 0.84);
    ctx.quadraticCurveTo(x + bw * 0.28, y + bh * 0.78, x + bw * 0.5, y + bh * 0.60);
    ctx.fill();
    drawGlossStreak(ctx, x + 2, y + bh * 0.32, bw * 0.24, bh * 0.62, 0.32);
  }

  function drawMalpka(ctx, prod, w, h) {
    const bh = h * 0.92;
    const bw = Math.min(w * 0.62, bh * 0.48);
    const x = (w - bw) * 0.5;
    const y = h - bh - 1.5;
    const neckW = bw * 0.38;
    const neckX = x + (bw - neckW) * 0.5;

    // Metalowa zakrętka w kolorze smaku + gwint
    ctx.fillStyle = prod.col2;
    roundedRect(ctx, neckX - 1, y, neckW + 2, bh * 0.14, 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(neckX, y + bh * 0.09); ctx.lineTo(neckX + neckW, y + bh * 0.09); ctx.stroke();

    // Płaska szklana „setka” 100ml
    ctx.beginPath();
    ctx.moveTo(neckX, y + bh * 0.14);
    ctx.lineTo(neckX, y + bh * 0.25);
    ctx.quadraticCurveTo(x, y + bh * 0.30, x, y + bh * 0.41);
    ctx.lineTo(x, y + bh - 3);
    ctx.quadraticCurveTo(x, y + bh, x + 4, y + bh);
    ctx.lineTo(x + bw - 4, y + bh);
    ctx.quadraticCurveTo(x + bw, y + bh, x + bw, y + bh - 3);
    ctx.lineTo(x + bw, y + bh * 0.41);
    ctx.quadraticCurveTo(x + bw, y + bh * 0.30, neckX + neckW, y + bh * 0.25);
    ctx.lineTo(neckX + neckW, y + bh * 0.14);
    ctx.closePath();

    const liqG = ctx.createLinearGradient(x, y + bh * 0.22, x + bw, y + bh);
    liqG.addColorStop(0, prod.col1);
    liqG.addColorStop(0.62, prod.col2);
    liqG.addColorStop(1, prod.col3);
    ctx.fillStyle = liqG;
    ctx.fill();
    ctx.strokeStyle = 'rgba(224,242,254,0.78)'; ctx.lineWidth = 1.3; ctx.stroke();

    // Papierowa banderola akcyzowa na szyjce
    drawTaxStamp(ctx, neckX - 1, y + bh * 0.12, neckW + 2, bh * 0.09);

    // Kremowa etykieta vintage z podwójną ramką
    const ey = y + bh * 0.45;
    const eh = bh * 0.40;
    ctx.fillStyle = '#fffbeb';
    roundedRect(ctx, x + 2.5, ey, bw - 5, eh, 2); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.05; ctx.stroke();

    ctx.fillStyle = prod.col3;
    ctx.fillRect(x + 3.5, ey + 1.2, bw - 7, eh * 0.25);
    ctx.fillStyle = '#0f172a';
    ctx.font = `800 ${clamp(Math.round(bw * 0.20), 5.8, 9)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(prod.shortName.slice(0, 7).toUpperCase(), x + bw * 0.5, ey + eh * 0.52);

    ctx.fillStyle = prod.col3;
    ctx.font = `700 ${clamp(Math.round(bw * 0.18), 5.5, 8)}px monospace`;
    ctx.fillText('100ml', x + bw * 0.5, ey + eh * 0.82);

    // Błyski szkła po obu bokach
    drawGlossStreak(ctx, x + 2.5, y + bh * 0.35, 4, bh * 0.60, 0.50);
    drawGlossStreak(ctx, x + bw - 5.5, y + bh * 0.38, 2.5, bh * 0.55, 0.28);
  }

  function drawCan(ctx, prod, w, h) {
    const bh = h * 0.88;
    const bw = Math.min(w * 0.62, bh * 0.54);
    const x = (w - bw) * 0.5;
    const y = h - bh - 1.5;

    // Aluminiowe wieczko z zawleczką
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(x + 3, y); ctx.lineTo(x + bw - 3, y);
    ctx.lineTo(x + bw, y + bh * 0.09); ctx.lineTo(x, y + bh * 0.09);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.stroke();

    // Metaliczny korpus
    const g = ctx.createLinearGradient(x, y, x + bw, y);
    g.addColorStop(0, prod.col3);
    g.addColorStop(0.24, prod.col1);
    g.addColorStop(0.50, prod.col1);
    g.addColorStop(0.76, prod.col2);
    g.addColorStop(1, prod.col3);
    ctx.fillStyle = g;
    ctx.fillRect(x, y + bh * 0.09, bw, bh * 0.85);
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.15;
    ctx.strokeRect(x, y + bh * 0.09, bw, bh * 0.85);

    // Dolna fazowana stopka
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(x + 1, y + bh * 0.94, bw - 2, bh * 0.06);

    // Grafika puszki
    if (prod.id.indexOf('energy') === 0) {
      ctx.fillStyle = prod.col2;
      const cx = x + bw * 0.5;
      const cy = y + bh * 0.52;
      const s = bh * 0.22;
      ctx.beginPath();
      ctx.moveTo(cx + s * 0.25, cy - s); ctx.lineTo(cx - s * 0.55, cy + s * 0.1);
      ctx.lineTo(cx, cy + s * 0.1); ctx.lineTo(cx - s * 0.25, cy + s);
      ctx.lineTo(cx + s * 0.55, cy - s * 0.1); ctx.lineTo(cx, cy - s * 0.1);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.8; ctx.stroke();
    } else {
      ctx.strokeStyle = prod.col2; ctx.lineWidth = Math.max(2.4, bw * 0.09);
      ctx.beginPath();
      ctx.moveTo(x + 1.5, y + bh * 0.65);
      ctx.quadraticCurveTo(x + bw * 0.5, y + bh * 0.34, x + bw - 1.5, y + bh * 0.48);
      ctx.stroke();
    }

    // Kropelki schłodzonej rosy
    ctx.fillStyle = 'rgba(224,242,254,0.72)';
    const drops = [[0.22, 0.28, 1.5], [0.76, 0.52, 1.7], [0.28, 0.72, 1.3], [0.68, 0.24, 1.1]];
    for (let i = 0; i < drops.length; i++) {
      ctx.beginPath(); ctx.arc(x + bw * drops[i][0], y + bh * drops[i][1], drops[i][2], 0, Math.PI * 2); ctx.fill();
    }
    drawGlossStreak(ctx, x + bw * 0.14, y + bh * 0.10, bw * 0.18, bh * 0.82, 0.34);
  }

  function drawBottle(ctx, prod, w, h) {
    const bh = h * 0.94;
    const bw = Math.min(w * 0.58, bh * 0.44);
    const x = (w - bw) * 0.5;
    const y = h - bh - 1;
    const capW = bw * 0.40;
    const capX = x + (bw - capW) * 0.5;

    // Zakrętka z ząbkami
    ctx.fillStyle = prod.col3;
    roundedRect(ctx, capX, y, capW, bh * 0.10, 2); ctx.fill();

    // Profil butelki PET
    ctx.beginPath();
    ctx.moveTo(capX + 1, y + bh * 0.10);
    ctx.quadraticCurveTo(x, y + bh * 0.22, x, y + bh * 0.34);
    ctx.lineTo(x + bw * 0.06, y + bh * 0.58);
    ctx.lineTo(x, y + bh * 0.68);
    ctx.lineTo(x, y + bh - 3);
    ctx.quadraticCurveTo(x, y + bh, x + 4, y + bh);
    ctx.lineTo(x + bw - 4, y + bh);
    ctx.quadraticCurveTo(x + bw, y + bh, x + bw, y + bh - 3);
    ctx.lineTo(x + bw, y + bh * 0.68);
    ctx.lineTo(x + bw - bw * 0.06, y + bh * 0.58);
    ctx.lineTo(x + bw, y + bh * 0.34);
    ctx.quadraticCurveTo(x + bw, y + bh * 0.22, capX + capW - 1, y + bh * 0.10);
    ctx.closePath();

    const bg = ctx.createLinearGradient(x, y + bh * 0.12, x + bw, y + bh);
    bg.addColorStop(0, prod.col2);
    bg.addColorStop(0.45, prod.col1);
    bg.addColorStop(1, prod.col3);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.62)'; ctx.lineWidth = 1.25; ctx.stroke();

    // Poziom płynu w szyjce
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(x + bw * 0.5, y + bh * 0.22, bw * 0.22, 2, 0, 0, Math.PI * 2); ctx.stroke();

    // Etykieta owinięta w talii
    ctx.fillStyle = prod.col2;
    ctx.fillRect(x + 1.5, y + bh * 0.44, bw - 3, bh * 0.24);
    ctx.fillStyle = prod.col3;
    ctx.font = `800 ${clamp(Math.round(bw * 0.19), 5.5, 8.5)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(prod.id === 'drink_juice' ? 'SOK 100%' : 'WODA', x + bw * 0.5, y + bh * 0.56);

    drawGlossStreak(ctx, x + bw * 0.12, y + bh * 0.28, bw * 0.16, bh * 0.66, 0.46);
  }

  function drawHotCup(ctx, prod, w, h, isTea = false) {
    const bh = h * 0.80;
    const topW = Math.min(w * 0.72, bh * 0.78);
    const botW = topW * 0.70;
    const cx = w * 0.5;
    const y = h - bh - 2;

    // Papierowy kubek
    ctx.fillStyle = prod.col2;
    ctx.beginPath();
    ctx.moveTo(cx - topW * 0.5, y + bh * 0.14);
    ctx.lineTo(cx + topW * 0.5, y + bh * 0.14);
    ctx.lineTo(cx + botW * 0.5, y + bh);
    ctx.lineTo(cx - botW * 0.5, y + bh);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.25; ctx.stroke();

    // Opaska termiczna
    ctx.fillStyle = prod.col1;
    ctx.beginPath();
    ctx.moveTo(cx - topW * 0.46, y + bh * 0.36);
    ctx.lineTo(cx + topW * 0.46, y + bh * 0.36);
    ctx.lineTo(cx + topW * 0.39, y + bh * 0.74);
    ctx.lineTo(cx - topW * 0.39, y + bh * 0.74);
    ctx.closePath(); ctx.fill();

    if (isTea) {
      // Plasterek cytryny na opasce + nitka torebki herbaty zwisająca spod pokrywki!
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.arc(cx, y + bh * 0.55, Math.max(4, topW * 0.16), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ca8a04'; ctx.lineWidth = 1.1; ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(cx + topW * 0.30, y + bh * 0.15); ctx.lineTo(cx + topW * 0.36, y + bh * 0.42); ctx.stroke();
      ctx.fillStyle = '#16a34a';
      ctx.fillRect(cx + topW * 0.28, y + bh * 0.42, 7, 8);
    } else {
      // Ziarenko kawy
      ctx.fillStyle = prod.col2;
      ctx.beginPath(); ctx.ellipse(cx, y + bh * 0.55, Math.max(3.5, topW * 0.13), Math.max(2.5, topW * 0.09), -0.45, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = prod.col1; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(cx - 2.5, y + bh * 0.53); ctx.quadraticCurveTo(cx, y + bh * 0.55, cx + 2.5, y + bh * 0.57); ctx.stroke();
    }

    // Pokrywka z dzióbkiem
    ctx.fillStyle = prod.id === 'coffee_black' ? '#18181b' : '#f8fafc';
    roundedRect(ctx, cx - topW * 0.54, y + bh * 0.05, topW * 1.08, bh * 0.10, 2); ctx.fill();
    roundedRect(ctx, cx - topW * 0.44, y, topW * 0.88, bh * 0.08, 2); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1; ctx.stroke();
  }

  function drawSteamOverlay(ctx, x, y, w, h, time) {
    const bh = h * 0.80;
    const cx = x + w * 0.5;
    const topY = y + h - bh - 4;
    ctx.save();
    ctx.strokeStyle = 'rgba(241,245,249,0.48)';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    for (let s = -1; s <= 1; s += 2) {
      const wave = Math.sin(time * 3.1 + s * 1.2) * 3.2;
      ctx.beginPath();
      ctx.moveTo(cx + s * 6, topY);
      ctx.quadraticCurveTo(cx + s * 6 + wave, topY - 7, cx + s * 6 - wave, topY - 14);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawNewspaper(ctx, prod, w, h) {
    const bh = h * 0.90;
    const bw = Math.min(w * 0.86, bh * 1.32);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;

    // Grubość złożonego stosu gazet
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(x + 2, y + 2, bw, bh);
    ctx.fillStyle = '#e5e7eb';
    roundedRect(ctx, x, y, bw, bh, 2); ctx.fill();
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.35; ctx.stroke();

    // Czerwony tytuł dziennika
    ctx.fillStyle = prod.col3;
    ctx.fillRect(x + 3.5, y + 3.5, bw - 7, bh * 0.19);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${clamp(Math.round(bh * 0.115), 6, 11)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DZIENNIK MECEPY', x + bw * 0.5, y + bh * 0.135);

    // Mini zdjęcie + szpalty
    const picY = y + bh * 0.28;
    const picH = bh * 0.36;
    ctx.fillStyle = '#64748b';
    ctx.fillRect(x + 5, picY, bw * 0.42, picH);
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath(); ctx.arc(x + 5 + bw * 0.21, picY + picH * 0.42, Math.max(3, picH * 0.24), 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#334155';
    for (let ly = picY + 1; ly < y + bh - 5; ly += Math.max(4.5, bh * 0.085)) {
      const startX = ly < picY + picH ? (x + 9 + bw * 0.42) : (x + 5);
      ctx.fillRect(startX, ly, x + bw - 5 - startX, 2);
    }

    // Linia zagięcia w połowie gazety
    ctx.strokeStyle = 'rgba(15,23,42,0.16)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y + bh * 0.55); ctx.lineTo(x + bw, y + bh * 0.55); ctx.stroke();
  }

  function drawMagazine(ctx, prod, w, h) {
    const bh = h * 0.90;
    const bw = Math.min(w * 0.80, bh * 1.12);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x + 2, y + 2, bw, bh);
    ctx.fillStyle = prod.col1;
    roundedRect(ctx, x, y, bw, bh, 2.5); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.4; ctx.stroke();

    ctx.fillStyle = prod.col2;
    ctx.fillRect(x + 3, y + 3.5, bw - 6, bh * 0.19);
    ctx.fillStyle = '#0f172a';
    ctx.font = `800 ${clamp(Math.round(bh * 0.115), 6, 10.5)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(prod.id === 'crossword' ? 'KRZYŻÓWKI' : 'MOTO RETRO', x + bw * 0.5, y + bh * 0.13);

    if (prod.id === 'crossword') {
      const gx = x + bw * 0.11;
      const gy = y + bh * 0.29;
      const cell = Math.min((bw * 0.78) / 5, (bh * 0.60) / 4);
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 5; c++) {
          ctx.fillStyle = ((r * 3 + c) % 4 === 1) ? '#0f172a' : '#ffffff';
          ctx.fillRect(gx + c * cell, gy + r * cell, cell - 0.8, cell - 0.8);
        }
      }
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x + 5, y + bh * 0.28, bw - 10, bh * 0.56);
      // Klasyczne sportowe auto retro w studiu
      ctx.fillStyle = '#ef4444';
      roundedRect(ctx, x + bw * 0.18, y + bh * 0.52, bw * 0.64, bh * 0.18, 4); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + bw * 0.28, y + bh * 0.52); ctx.lineTo(x + bw * 0.40, y + bh * 0.38); ctx.lineTo(x + bw * 0.66, y + bh * 0.38); ctx.lineTo(x + bw * 0.76, y + bh * 0.52); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(x + bw * 0.40, y + bh * 0.41, bw * 0.22, bh * 0.09);
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(x + bw * 0.30, y + bh * 0.70, Math.max(3, bh * 0.075), 0, Math.PI * 2);
      ctx.arc(x + bw * 0.70, y + bh * 0.70, Math.max(3, bh * 0.075), 0, Math.PI * 2);
      ctx.fill();
    }

    drawGlossStreak(ctx, x + 2, y + 1, bw * 0.14, bh - 2, 0.28);
  }

  function drawScratch(ctx, prod, w, h) {
    const bw = Math.min(w * 0.86, h * 2.15);
    const bh = Math.min(h * 0.84, bw * 0.52);
    const x = (w - bw) * 0.5;
    const y = h - bh - 3;

    const g = ctx.createLinearGradient(x, y, x + bw, y + bh);
    g.addColorStop(0, prod.col2);
    g.addColorStop(0.45, prod.col1);
    g.addColorStop(1, prod.col3);
    ctx.fillStyle = g;
    roundedRect(ctx, x, y, bw, bh, 4); ctx.fill();
    ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.6; ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${clamp(Math.round(bh * 0.20), 6.5, 11)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(prod.id === 'scratch_10' ? 'ZŁOTY LOS' : 'SZCZĘŚLIWY', x + 7, y + bh * 0.22);

    ctx.fillStyle = '#090d16';
    roundedRect(ctx, x + bw - 34, y + 4, 29, bh * 0.30, 3); ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.font = `800 ${clamp(Math.round(bh * 0.19), 6.5, 10)}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(prod.id === 'scratch_10' ? '10 zł' : '5 zł', x + bw - 19.5, y + 4 + bh * 0.16);

    const boxW = (bw - 20) / 3;
    for (let i = 0; i < 3; i++) {
      const bx = x + 6 + i * (boxW + 4);
      const by = y + bh * 0.44;
      const boxH = bh * 0.44;
      const sg = ctx.createLinearGradient(bx, by, bx + boxW, by + boxH);
      sg.addColorStop(0, '#94a3b8'); sg.addColorStop(0.5, '#f8fafc'); sg.addColorStop(1, '#64748b');
      ctx.fillStyle = sg;
      roundedRect(ctx, bx, by, boxW, boxH, 3); ctx.fill();
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.font = `800 ${clamp(Math.round(boxH * 0.56), 7, 13)}px "Space Grotesk", sans-serif`;
      ctx.fillText('?', bx + boxW * 0.5, by + boxH * 0.54);
    }
  }

  function drawBatteries(ctx, prod, w, h) {
    const bw = Math.min(w * 0.78, h * 1.42);
    const bh = Math.min(h * 0.88, bw * 0.72);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;

    ctx.fillStyle = '#fef9c3';
    roundedRect(ctx, x, y, bw, bh, 4); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = '#18181b';
    ctx.fillRect(x + 2, y + 2, bw - 4, bh * 0.24);
    ctx.fillStyle = '#fde047';
    ctx.font = `800 ${clamp(Math.round(bh * 0.16), 6, 10)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('AA × 4 POWER', x + bw * 0.5, y + 2 + bh * 0.12);

    const cw = (bw - 18) / 4;
    for (let i = 0; i < 4; i++) {
      const bx = x + 6 + i * (cw + 2);
      const by = y + bh * 0.34;
      const ch = bh * 0.56;
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(bx + cw * 0.24, by - 2.5, cw * 0.52, 2.5);
      ctx.fillStyle = prod.col1;
      ctx.fillRect(bx, by, cw, ch * 0.36);
      ctx.fillStyle = prod.col2;
      ctx.fillRect(bx, by + ch * 0.36, cw, ch * 0.64);
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.8;
      ctx.strokeRect(bx, by, cw, ch);
      drawGlossStreak(ctx, bx + 1, by + 1, cw * 0.34, ch - 2, 0.35);
    }
  }

  function drawPen(ctx, prod, w, h) {
    ctx.save();
    ctx.translate(w * 0.5, h * 0.50);
    ctx.rotate(-0.42);
    const len = Math.min(Math.max(w, h) * 0.82, Math.hypot(w, h) * 0.64);
    const thick = Math.max(6.5, len * 0.12);

    ctx.fillStyle = prod.col1;
    roundedRect(ctx, -len * 0.44, -thick * 0.5, len * 0.78, thick, thick * 0.4); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1; ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(len * 0.34, -thick * 0.45);
    ctx.lineTo(len * 0.50, 0);
    ctx.lineTo(len * 0.34, thick * 0.45);
    ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-len * 0.48, -thick * 0.3, len * 0.06, thick * 0.6);
    ctx.fillRect(-len * 0.38, -thick * 0.82, len * 0.32, Math.max(2, thick * 0.32));
    drawGlossStreak(ctx, -len * 0.40, -thick * 0.36, len * 0.68, thick * 0.32, 0.42);
    ctx.restore();
  }

  function drawTissues(ctx, prod, w, h) {
    const bw = Math.min(w * 0.82, h * 1.48);
    const bh = Math.min(h * 0.66, bw * 0.58);
    const x = (w - bw) * 0.5;
    const y = h - bh - 3;

    // Wystająca miękka chusteczka
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x + bw * 0.30, y + 6);
    ctx.quadraticCurveTo(x + bw * 0.44, y - bh * 0.32, x + bw * 0.54, y - bh * 0.16);
    ctx.quadraticCurveTo(x + bw * 0.68, y - bh * 0.34, x + bw * 0.72, y + 6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1; ctx.stroke();

    const g = ctx.createLinearGradient(x, y, x, y + bh);
    g.addColorStop(0, '#7dd3fc');
    g.addColorStop(0.5, prod.col1);
    g.addColorStop(1, prod.col3);
    ctx.fillStyle = g;
    roundedRect(ctx, x, y + 4, bw, bh - 4, 7); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.25; ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.beginPath(); ctx.ellipse(x + bw * 0.5, y + bh * 0.58, bw * 0.32, bh * 0.24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = prod.col3;
    ctx.font = `800 ${clamp(Math.round(bh * 0.22), 6, 10)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SOFT ×10', x + bw * 0.5, y + bh * 0.59);
    drawGlossStreak(ctx, x + 5, y + 6, bw - 10, bh * 0.20, 0.32);
  }

  // --- 10 NOWYCH KSZTAŁTÓW v2.0 HD ---
  function drawChips(ctx, prod, w, h) {
    const bh = h * 0.90;
    const bw = Math.min(w * 0.68, bh * 0.78);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;

    // Pękata poduszkowa paczka chipsów
    const g = ctx.createLinearGradient(x, y, x + bw, y);
    g.addColorStop(0, prod.col3);
    g.addColorStop(0.28, prod.col1);
    g.addColorStop(0.65, '#fb923c');
    g.addColorStop(1, prod.col3);
    ctx.fillStyle = g;

    ctx.beginPath();
    ctx.moveTo(x + 2, y + 2);
    ctx.lineTo(x + bw - 2, y + 2);
    ctx.quadraticCurveTo(x + bw + 4, y + bh * 0.5, x + bw - 2, y + bh - 2);
    ctx.lineTo(x + 2, y + bh - 2);
    ctx.quadraticCurveTo(x - 4, y + bh * 0.5, x + 2, y + 2);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.3; ctx.stroke();

    // Zgrzewy góra / dół
    ctx.fillStyle = prod.col3;
    ctx.fillRect(x + 1, y, bw - 2, Math.max(4, bh * 0.09));
    ctx.fillRect(x + 1, y + bh - Math.max(4, bh * 0.09), bw - 2, Math.max(4, bh * 0.09));

    // Żółty pas tytułowy
    ctx.fillStyle = prod.col2;
    ctx.beginPath();
    ctx.ellipse(x + bw * 0.5, y + bh * 0.34, bw * 0.44, bh * 0.16, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9a3412'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#7c2d12';
    ctx.font = `800 ${clamp(Math.round(bw * 0.21), 6, 12)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CHIPSY', x + bw * 0.5, y + bh * 0.34);

    // Chrupiące falowane plastry chipsów u dołu
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#b45309'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(x + bw * 0.38, y + bh * 0.68, bw * 0.22, bh * 0.10, -0.35, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x + bw * 0.64, y + bh * 0.64, bw * 0.20, bh * 0.09, 0.32, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    drawGlossStreak(ctx, x + bw * 0.16, y + bh * 0.12, bw * 0.22, bh * 0.76, 0.36);
  }

  function drawPeanuts(ctx, prod, w, h) {
    const bh = h * 0.84;
    const bw = Math.min(w * 0.66, bh * 0.74);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;

    const g = ctx.createLinearGradient(x, y, x, y + bh);
    g.addColorStop(0, prod.col1);
    g.addColorStop(1, prod.col3);
    ctx.fillStyle = g;
    roundedRect(ctx, x, y, bw, bh, 5); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.25; ctx.stroke();

    // Okienko podglądu prażonych fistaszków
    ctx.fillStyle = '#451a03';
    roundedRect(ctx, x + bw * 0.14, y + bh * 0.44, bw * 0.72, bh * 0.42, 6); ctx.fill();
    ctx.fillStyle = '#f5d08a';
    const nuts = [[0.34, 0.62], [0.54, 0.58], [0.70, 0.66], [0.44, 0.74], [0.60, 0.76]];
    for (let i = 0; i < nuts.length; i++) {
      ctx.beginPath(); ctx.ellipse(x + bw * nuts[i][0], y + bh * nuts[i][1], bw * 0.12, bh * 0.075, (i % 2 ? 0.3 : -0.3), 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = prod.col2;
    ctx.font = `800 ${clamp(Math.round(bw * 0.18), 6, 10.5)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ORZESZKI', x + bw * 0.5, y + bh * 0.24);
    drawGlossStreak(ctx, x + 3, y + 4, bw * 0.24, bh - 8, 0.28);
  }

  function drawPaluszki(ctx, prod, w, h) {
    const bh = h * 0.90;
    const bw = Math.min(w * 0.58, bh * 0.58);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;

    ctx.fillStyle = prod.col2;
    roundedRect(ctx, x, y, bw, bh, 3.5); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.25; ctx.stroke();

    // Pasek żółty u góry
    ctx.fillStyle = prod.col1;
    ctx.fillRect(x + 1.5, y + 1.5, bw - 3, bh * 0.32);
    ctx.fillStyle = '#7f1d1d';
    ctx.font = `800 ${clamp(Math.round(bw * 0.18), 5.8, 10)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PALUSZKI', x + bw * 0.5, y + bh * 0.18);

    // Okienko pokazujące złociste paluszki z kryształkami soli
    ctx.fillStyle = '#451a03';
    roundedRect(ctx, x + bw * 0.16, y + bh * 0.38, bw * 0.68, bh * 0.52, 3); ctx.fill();
    for (let i = 0; i < 4; i++) {
      const sx = x + bw * (0.24 + i * 0.15);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(sx, y + bh * 0.40, Math.max(2.6, bw * 0.09), bh * 0.48);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx + 0.5, y + bh * (0.48 + (i % 2) * 0.18), 1.6, 1.6);
    }
    drawGlossStreak(ctx, x + 2, y + 2, bw * 0.22, bh - 4, 0.32);
  }

  function drawChocolate(ctx, prod, w, h) {
    const bh = h * 0.90;
    const bw = Math.min(w * 0.64, bh * 0.66);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;

    // Srebrna folia i odkryte kostki czekolady w prawym górnym rogu
    ctx.fillStyle = '#cbd5e1';
    roundedRect(ctx, x, y, bw, bh, 3); ctx.fill();
    ctx.fillStyle = '#451a03';
    ctx.fillRect(x + bw * 0.46, y + 1, bw * 0.52, bh * 0.30);
    // Rytowane kostki czekolady
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = '#5c2408';
        ctx.fillRect(x + bw * 0.50 + c * (bw * 0.22), y + 4 + r * (bh * 0.12), bw * 0.19, bh * 0.10);
      }
    }

    // Fioletowy papier czekolady mlecznej z diagonalnym odcięciem
    const wg = ctx.createLinearGradient(x, y, x + bw, y + bh);
    wg.addColorStop(0, '#7e22ce');
    wg.addColorStop(0.55, prod.col1);
    wg.addColorStop(1, prod.col3);
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + bw * 0.48, y);
    ctx.lineTo(x + bw, y + bh * 0.32);
    ctx.lineTo(x + bw, y + bh);
    ctx.lineTo(x, y + bh);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.3; ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.font = `800 ${clamp(Math.round(bw * 0.18), 5.8, 10.5)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MLECZNA', x + bw * 0.5, y + bh * 0.58);
    ctx.fillStyle = prod.col2;
    ctx.font = `700 ${clamp(Math.round(bw * 0.16), 5.5, 9)}px monospace`;
    ctx.fillText('100g', x + bw * 0.5, y + bh * 0.78);
    drawGlossStreak(ctx, x + 3, y + 6, bw * 0.20, bh - 12, 0.28);
  }

  function drawCigarillo(ctx, prod, w, h) {
    const bh = h * 0.88;
    const bw = Math.min(w * 0.72, bh * 0.90);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;

    // Luksusowa metalowa puszka na cygaretki
    const g = ctx.createLinearGradient(x, y, x + bw, y + bh);
    g.addColorStop(0, '#92400e');
    g.addColorStop(0.5, prod.col1);
    g.addColorStop(1, '#291205');
    ctx.fillStyle = g;
    roundedRect(ctx, x, y, bw, bh, 3.5); ctx.fill();
    ctx.strokeStyle = prod.col2; ctx.lineWidth = 1.6; ctx.stroke();

    // Wewnętrzna złota ramka + banderola
    ctx.strokeStyle = 'rgba(253,224,71,0.55)'; ctx.lineWidth = 0.8;
    roundedRect(ctx, x + 4, y + 4, bw - 8, bh - 8, 2); ctx.stroke();
    drawTaxStamp(ctx, x + bw * 0.22, y + 0.5, bw * 0.56, Math.max(3, bh * 0.08));

    ctx.fillStyle = prod.col2;
    ctx.font = `800 ${clamp(Math.round(bw * 0.17), 5.8, 9.5)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CYGARETKI', x + bw * 0.5, y + bh * 0.42);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + 6, y + bh * 0.58, bw - 12, bh * 0.28);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x + 9, y + bh * 0.67, bw - 18, 2);
    ctx.fillRect(x + 9, y + bh * 0.76, bw - 22, 2);
  }

  function drawBag(ctx, prod, w, h) {
    const bh = h * 0.86;
    const bw = Math.min(w * 0.76, bh * 0.84);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;

    // Kształt reklamówki z uszami (U-cut)
    ctx.beginPath();
    ctx.moveTo(x + bw * 0.08, y);
    ctx.lineTo(x + bw * 0.30, y);
    ctx.lineTo(x + bw * 0.30, y + bh * 0.24);
    ctx.quadraticCurveTo(x + bw * 0.5, y + bh * 0.34, x + bw * 0.70, y + bh * 0.24);
    ctx.lineTo(x + bw * 0.70, y);
    ctx.lineTo(x + bw * 0.92, y);
    ctx.lineTo(x + bw, y + bh - 2);
    ctx.quadraticCurveTo(x + bw, y + bh, x + bw - 4, y + bh);
    ctx.lineTo(x + 4, y + bh);
    ctx.quadraticCurveTo(x, y + bh, x, y + bh - 2);
    ctx.closePath();

    const g = ctx.createLinearGradient(x, y, x + bw, y + bh);
    g.addColorStop(0, '#f8fafc');
    g.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.25; ctx.stroke();

    // Zielone paski i logo kiosku
    ctx.fillStyle = prod.col2;
    ctx.fillRect(x + 3, y + bh * 0.54, bw - 6, bh * 0.14);
    ctx.fillRect(x + 3, y + bh * 0.72, bw - 6, bh * 0.06);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${clamp(Math.round(bw * 0.16), 5.5, 9)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KIOSK', x + bw * 0.5, y + bh * 0.61);
  }

  function drawMatches(ctx, prod, w, h) {
    const bw = Math.min(w * 0.84, h * 1.48);
    const bh = Math.min(h * 0.60, bw * 0.62);
    const x = (w - bw) * 0.5;
    const y = h - bh - 4;

    // Lekko wysunięta szufladka z drewnianymi zapałkami i czerwonymi łebkami!
    const drawerOffset = bw * 0.14;
    ctx.fillStyle = '#d6a26d';
    roundedRect(ctx, x + drawerOffset, y + 3, bw * 0.86, bh - 6, 2); ctx.fill();
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1; ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const my = y + 6 + i * ((bh - 14) / 3.4);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(x + bw * 0.72, my, bw * 0.22, 2.5);
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath(); ctx.ellipse(x + bw * 0.94, my + 1.2, 2.6, 1.9, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Zewnętrzne pudełko z draską
    const boxW = bw * 0.82;
    ctx.fillStyle = prod.col1;
    roundedRect(ctx, x, y, boxW, bh, 2.5); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.2; ctx.stroke();

    // Brązowy pasek draski fosforycznej u dołu
    ctx.fillStyle = '#5c2d0e';
    ctx.fillRect(x + 1, y + bh - Math.max(4, bh * 0.18), boxW - 2, Math.max(4, bh * 0.18));

    // Klasyczna czerwona etykieta PRL
    ctx.fillStyle = prod.col2;
    roundedRect(ctx, x + 4, y + 4, boxW - 8, bh * 0.62, 2); ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.font = `800 ${clamp(Math.round(boxW * 0.15), 5.5, 9)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ZAPAŁKI', x + boxW * 0.5, y + bh * 0.34);
  }

  function drawWaterPack(ctx, prod, w, h) {
    const bw = Math.min(w * 0.90, h * 1.45);
    const bh = Math.min(h * 0.78, bw * 0.72);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;

    // 3 butelki w przednim rzędzie zgrzewki 6×
    const botW = (bw - 8) / 3;
    for (let i = 0; i < 3; i++) {
      const bx = x + 4 + i * botW;
      // Zakrętka
      ctx.fillStyle = prod.col3;
      ctx.fillRect(bx + botW * 0.30, y + 2, botW * 0.40, bh * 0.12);
      // Korpus
      const bg = ctx.createLinearGradient(bx, y, bx + botW, y);
      bg.addColorStop(0, '#0369a1'); bg.addColorStop(0.5, '#7dd3fc'); bg.addColorStop(1, '#0284c7');
      ctx.fillStyle = bg;
      roundedRect(ctx, bx + 1.5, y + bh * 0.14, botW - 3, bh * 0.84, 3); ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(bx + 2, y + bh * 0.46, botW - 4, bh * 0.20);
    }

    // Przezroczysta folia termokurczliwa + taśma do noszenia
    ctx.fillStyle = 'rgba(224,242,254,0.22)';
    roundedRect(ctx, x, y + bh * 0.10, bw, bh * 0.90, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(186,230,253,0.75)'; ctx.lineWidth = 1.4; ctx.stroke();

    ctx.fillStyle = prod.col1;
    ctx.fillRect(x + bw * 0.18, y + bh * 0.04, bw * 0.64, bh * 0.10);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${clamp(Math.round(bw * 0.11), 5.5, 8.5)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('6 × WODA', x + bw * 0.5, y + bh * 0.095);
    drawGlossStreak(ctx, x + 5, y + bh * 0.18, bw * 0.18, bh * 0.72, 0.38);
  }

  function drawGlue(ctx, prod, w, h) {
    const bw = Math.min(w * 0.72, h * 0.98);
    const bh = Math.min(h * 0.88, bw * 1.25);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;

    // Kartonik blistrowy
    ctx.fillStyle = prod.col1;
    roundedRect(ctx, x, y, bw, bh, 4); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.25; ctx.stroke();
    ctx.fillStyle = prod.col2;
    ctx.fillRect(x + 2, y + 2, bw - 4, bh * 0.22);
    ctx.fillStyle = '#fef08a';
    ctx.font = `800 ${clamp(Math.round(bw * 0.17), 5.8, 9.5)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KLEJ', x + bw * 0.5, y + 2 + bh * 0.11);

    // Tubka super kleju w środku blistra
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(x + bw * 0.42, y + bh * 0.30);
    ctx.lineTo(x + bw * 0.58, y + bh * 0.30);
    ctx.lineTo(x + bw * 0.64, y + bh * 0.44);
    ctx.lineTo(x + bw * 0.36, y + bh * 0.44);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = prod.col3;
    ctx.fillRect(x + bw * 0.32, y + bh * 0.44, bw * 0.36, bh * 0.44);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x + bw * 0.32, y + bh * 0.56, bw * 0.36, bh * 0.14);
    drawGlossStreak(ctx, x + bw * 0.24, y + bh * 0.28, bw * 0.16, bh * 0.62, 0.34);
  }

  function renderRawShape(ctx, prod, w, h, opts) {
    const customFn = customRenderers.get(prod.shape);
    if (customFn) {
      customFn(ctx, prod, w, h, opts);
      return;
    }

    switch (prod.shape) {
      case 'gum':        drawGum(ctx, prod, w, h); break;
      case 'bar':        drawBar(ctx, prod, w, h); break;
      case 'wafer':      drawWafer(ctx, prod, w, h); break;
      case 'lollipop':   drawLollipop(ctx, prod, w, h); break;
      case 'ticket':     drawTicket(ctx, prod, w, h); break;
      case 'lighter':    drawLighter(ctx, prod, w, h); break;
      case 'cig':        drawCigPack(ctx, prod, w, h, false); break;
      case 'cig_slim':   drawCigPack(ctx, prod, w, h, true); break;
      case 'vape':       drawVape(ctx, prod, w, h); break;
      case 'liquid':     drawLiquid(ctx, prod, w, h); break;
      case 'malpka':     drawMalpka(ctx, prod, w, h); break;
      case 'can':        drawCan(ctx, prod, w, h); break;
      case 'bottle':     drawBottle(ctx, prod, w, h); break;
      case 'coffee':     drawHotCup(ctx, prod, w, h, false); break;
      case 'tea':        drawHotCup(ctx, prod, w, h, true); break;
      case 'newspaper':  drawNewspaper(ctx, prod, w, h); break;
      case 'magazine':   drawMagazine(ctx, prod, w, h); break;
      case 'scratch':    drawScratch(ctx, prod, w, h); break;
      case 'batteries':  drawBatteries(ctx, prod, w, h); break;
      case 'pen':        drawPen(ctx, prod, w, h); break;
      case 'tissues':    drawTissues(ctx, prod, w, h); break;
      case 'chips':      drawChips(ctx, prod, w, h); break;
      case 'peanuts':    drawPeanuts(ctx, prod, w, h); break;
      case 'paluszki':   drawPaluszki(ctx, prod, w, h); break;
      case 'chocolate':  drawChocolate(ctx, prod, w, h); break;
      case 'cigarillo':  drawCigarillo(ctx, prod, w, h); break;
      case 'bag':        drawBag(ctx, prod, w, h); break;
      case 'matches':    drawMatches(ctx, prod, w, h); break;
      case 'water_pack': drawWaterPack(ctx, prod, w, h); break;
      case 'glue':       drawGlue(ctx, prod, w, h); break;
      default: {
        ctx.fillStyle = prod.col1 || '#64748b';
        roundedRect(ctx, 4, 4, w - 8, h - 8, 4); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
        break;
      }
    }
  }

  function getCachedSprite(prod, w, h, dpr) {
    const bw = clamp(Math.round(w / 2) * 2, 16, 220);
    const bh = clamp(Math.round(h / 2) * 2, 16, 220);
    const key = `${prod.id}|${bw}x${bh}|${dpr}`;
    if (spriteCache.has(key)) return spriteCache.get(key);

    const pad = 4;
    const c = document.createElement('canvas');
    c.width = Math.round((bw + pad * 2) * dpr);
    c.height = Math.round((bh + pad * 2) * dpr);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    g.translate(pad, pad);
    renderRawShape(g, prod, bw, bh, { cached: true });

    const entry = { canvas: c, bw, bh, pad };
    if (spriteCache.size >= MAX_SPRITE_CACHE) {
      const firstKey = spriteCache.keys().next().value;
      if (firstKey !== undefined) spriteCache.delete(firstKey);
    }
    spriteCache.set(key, entry);
    return entry;
  }

  /**
   * Główna funkcja rysująca produkt w jakości HD (bufor offscreen DPR 2–3.5×).
   */
  function drawProductSprite(ctx, prod, x, y, w, h, opts = {}) {
    if (!ctx || !prod) return;
    const time = Number(opts.time) || 0;
    const bypass = Boolean(opts.noCache) || customRenderers.has(prod.shape);

    if (bypass) {
      ctx.save();
      ctx.translate(x, y);
      renderRawShape(ctx, prod, w, h, opts);
      ctx.restore();
    } else {
      const q = resolveQuality(opts);
      const dpr = getSpriteDpr(q);
      const sp = getCachedSprite(prod, w, h, dpr);
      const scaleX = w / sp.bw;
      const scaleY = h / sp.bh;
      ctx.drawImage(
        sp.canvas,
        x - sp.pad * scaleX,
        y - sp.pad * scaleY,
        (sp.bw + sp.pad * 2) * scaleX,
        (sp.bh + sp.pad * 2) * scaleY
      );
    }

    // Żywa para nad gorącą kawą i herbatą
    if ((prod.shape === 'coffee' || prod.shape === 'tea') && !opts.backLayer) {
      drawSteamOverlay(ctx, x, y, w, h, time);
    }
  }

  function warmSpriteCache(quality = 'ultra') {
    const prods = getAllProducts();
    const dpr = getSpriteDpr(quality);
    for (let i = 0; i < prods.length; i++) {
      getCachedSprite(prods[i], 64, 64, dpr);
    }
  }

  // =========================================================================
  // 3. CENÓWKI PÓŁKOWE (18+, LICZNIK SZTUK, TOOLTIP ZAKRESOWANY DO WORLD_W)
  // =========================================================================
  function drawPriceTag(ctx, prod, r, stock, showPriceTags, opts = {}) {
    const dane = D();
    const isHovered = Boolean(opts.hovered);
    const tagH = 14;
    const tagY = r.y + r.h - 2;
    const worldW = Number(opts.worldW) || (window.KioskGrafika && window.KioskGrafika.WORLD_W) || 3020;

    if (stock <= 0) {
      ctx.save();
      const bw = Math.min(r.w - 4, 78);
      const bx = r.x + (r.w - bw) * 0.5;
      ctx.fillStyle = 'rgba(153, 27, 27, 0.94)';
      roundedRect(ctx, bx, tagY - 12, bw, 13, 2.5);
      ctx.fill();
      ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#fef2f2';
      ctx.font = '800 7.5px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(bw < 64 ? 'BRAK' : 'BRAK TOWARU', r.x + r.w * 0.5, tagY - 3);
      ctx.restore();
      return;
    }

    if (showPriceTags) {
      ctx.save();
      const tagW = clamp(r.w - 4, 52, 74);
      const tx = r.x + (r.w - tagW) * 0.5;

      ctx.fillStyle = prod.age18 ? '#fef08a' : '#f8fafc';
      roundedRect(ctx, tx, tagY - 11, tagW, tagH - 1, 2);
      ctx.fill();
      ctx.strokeStyle = isHovered ? '#38bdf8' : (prod.age18 ? '#b45309' : '#475569');
      ctx.lineWidth = isHovered ? 1.4 : 0.9;
      ctx.stroke();

      if (prod.age18) {
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(tx + 0.5, tagY - 10.5, 16, tagH - 2);
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 6.8px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('18+', tx + 8.5, tagY - 2.2);
      }

      ctx.fillStyle = '#0f172a';
      ctx.font = '800 8.5px "Space Grotesk", monospace';
      ctx.textAlign = prod.age18 ? 'right' : 'center';
      const priceTxt = dane.formatPlnShort(prod.priceGr);
      ctx.fillText(priceTxt, prod.age18 ? (tx + tagW - 3) : (tx + tagW * 0.5), tagY - 1.8);

      // Licznik sztuk w prawym górnym rogu
      ctx.fillStyle = stock <= 2 ? 'rgba(220, 38, 38, 0.92)' : 'rgba(15, 23, 42, 0.74)';
      roundedRect(ctx, r.x + r.w - 20, r.y + 2, 18, 12, 3);
      ctx.fill();
      ctx.fillStyle = stock <= 2 ? '#fef08a' : '#e2e8f0';
      ctx.font = '700 7.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(stock), r.x + r.w - 11, r.y + 10.5);
      ctx.restore();
    }

    if (isHovered) {
      ctx.save();
      const label = `${prod.name} · ${dane.formatPln(prod.priceGr)}${prod.age18 ? ' [18+]' : ''}`;
      ctx.font = '700 9.5px Inter, sans-serif';
      const tw = ctx.measureText(label).width;
      const bw = tw + 14;
      const bx = clamp(r.x + (r.w - bw) * 0.5, 8, worldW - bw - 8);
      const by = Math.max(54, r.y - 20);

      ctx.fillStyle = 'rgba(9, 13, 22, 0.94)';
      roundedRect(ctx, bx, by, bw, 17, 4); ctx.fill();
      ctx.strokeStyle = prod.age18 ? '#fde047' : '#38bdf8'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.fillText(label, bx + bw * 0.5, by + 11.5);
      ctx.restore();
    }
  }

  // =========================================================================
  // 4. GENERATOR MINIATUREK HD DO ZESZYTU HURTOWNI I CENNIKA PRZY KASIE
  // =========================================================================
  function getProductThumbnail(prodId, w = 64, h = 64) {
    const key = `${prodId}_${w}x${h}`;
    if (thumbCache.has(key)) return thumbCache.get(key);
    const prod = getProductById(prodId);
    if (!prod) return '';

    const c = document.createElement('canvas');
    const dpr = 3;
    c.width = w * dpr;
    c.height = h * dpr;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    drawProductSprite(g, prod, 3, 3, w - 6, h - 6, { noCache: true, time: 0 });

    const url = c.toDataURL('image/png');
    thumbCache.set(key, url);
    return url;
  }

  window.KioskProdukty = Object.freeze({
    getAllProducts,
    getProductById,
    registerCustomProduct,
    registerCustomRenderer,
    getCustomSlotRect,
    drawProductSprite,
    drawPriceTag,
    getProductThumbnail,
    clearSpriteCache,
    warmSpriteCache
  });
})();
