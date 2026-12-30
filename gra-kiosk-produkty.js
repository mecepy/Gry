/* ==========================================================================
   MECEPY GRY — Kiosk Mecepy (Symulator Kiosku 2D): Katalog Sprite'ów HD v3.0
   Plik: gra-kiosk-produkty.js (v3.0 — Etap 2/5)
   Zakres v3.0:
     - 49 indywidualnych procedur rysujących Canvas 2D dla wszystkich 67 towarów
       (w tym 19 nowych: Yerba Mate, Pączek, Hot-Dog, Kabel USB-C, Powerbank,
       Słuchawki, Starter SIM, Talia Kart, Kaseta C60, Kostka 3×3, Komiks #1,
       Parasol, Okulary, Kłódka, Choinka Zapachowa, Zupka Chińska, Kabanosy,
       Słoik Ogórków i Woreczki Nikotynowe 18+)
     - Offscreen sprite cache (DPR zależny od jakości: ultra/medium/low)
     - Animowana para nad ciepłymi produktami (kawa, herbata, hot-dog)
     - Czytelne cenówki na półkach + licznik sztuk + oznaczenia 18+ i BRAK
   Wymaga: window.KioskDane (gra-kiosk-dane.js v3.0)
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

  // =========================================================================
  // 1. 49 PROCEDURALNYCH SPRITE'ÓW HD (PRZESTRZEŃ ROBOCZA 120×120)
  // =========================================================================
  function drawShape120(ctx, p) {
    const c1 = p.col1 || '#38bdf8';
    const c2 = p.col2 || '#f8fafc';
    const c3 = p.col3 || '#0f172a';
    const sh = p.shape || 'box';

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // --- 1. GUMY DO ŻUCIA ---
    if (sh === 'gum') {
      const g = ctx.createLinearGradient(16, 30, 104, 96);
      g.addColorStop(0, c2); g.addColorStop(0.28, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g;
      rRect(ctx, 16, 30, 88, 62, 12); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      rRect(ctx, 22, 35, 76, 14, 6); ctx.fill();
      ctx.fillStyle = c2;
      ctx.beginPath(); ctx.ellipse(60, 66, 28, 16, -0.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c3;
      ctx.font = '900 16px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('FRESH', 60, 72);
      return;
    }

    // --- 2. BATON ---
    if (sh === 'bar') {
      ctx.save(); ctx.translate(60, 62); ctx.rotate(-0.16);
      ctx.fillStyle = c3;
      ctx.beginPath();
      ctx.moveTo(-52, -16); ctx.lineTo(-44, -22); ctx.lineTo(44, -22); ctx.lineTo(52, -16);
      ctx.lineTo(52, 16); ctx.lineTo(44, 22); ctx.lineTo(-44, 22); ctx.lineTo(-52, 16);
      ctx.closePath(); ctx.fill();
      const g = ctx.createLinearGradient(-44, -20, 44, 20);
      g.addColorStop(0, c1); g.addColorStop(0.55, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g; rRect(ctx, -44, -20, 88, 40, 5); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.fillStyle = c2; rRect(ctx, -32, -10, 64, 20, 4); ctx.fill();
      ctx.fillStyle = c3; ctx.font = '900 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(p.id === 'bar_nut' ? 'ORZECH' : 'CZEKO', 0, 5);
      ctx.restore();
      return;
    }

    // --- 3. WAFELEK ---
    if (sh === 'wafer') {
      const g = ctx.createLinearGradient(14, 34, 106, 86);
      g.addColorStop(0, c1); g.addColorStop(0.6, c2); g.addColorStop(1, c3);
      ctx.fillStyle = g; rRect(ctx, 14, 36, 92, 48, 6); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.strokeStyle = 'rgba(120,53,15,0.38)'; ctx.lineWidth = 1.6;
      for (let x = 22; x < 100; x += 12) { ctx.beginPath(); ctx.moveTo(x, 38); ctx.lineTo(x, 82); ctx.stroke(); }
      ctx.fillStyle = '#fffbeb'; rRect(ctx, 28, 46, 64, 28, 4); ctx.fill();
      ctx.fillStyle = c3; ctx.font = '900 13px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('WAFEL', 60, 65);
      return;
    }

    // --- 4. LIZAK ---
    if (sh === 'lollipop') {
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(60, 66); ctx.lineTo(60, 112); ctx.stroke();
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(62, 68); ctx.lineTo(62, 112); ctx.stroke();
      const g = ctx.createRadialGradient(48, 34, 4, 60, 46, 32);
      g.addColorStop(0, '#fca5a5'); g.addColorStop(0.55, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(60, 46, 28, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.strokeStyle = c2; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(60, 46, 17, 0.4, Math.PI * 1.45); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.ellipse(49, 34, 7, 4, -0.5, 0, Math.PI * 2); ctx.fill();
      return;
    }

    // --- 5. BILET KOMUNIKACJI ---
    if (sh === 'ticket') {
      ctx.fillStyle = c2; rRect(ctx, 14, 30, 92, 60, 5); ctx.fill();
      ctx.fillStyle = c1; ctx.fillRect(14, 30, 92, 18);
      ctx.strokeStyle = c3; ctx.lineWidth = 2.8; rRect(ctx, 14, 30, 92, 60, 5); ctx.stroke();
      ctx.fillStyle = '#090d16'; ctx.font = '900 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('ZTM BILET', 60, 43);
      ctx.fillStyle = c3; ctx.font = '900 22px "Space Grotesk", monospace';
      ctx.fillText(p.id === 'ticket_90' ? '90m' : '20m', 60, 72);
      ctx.fillStyle = '#334155';
      for (let bx = 24; bx < 96; bx += 5) ctx.fillRect(bx, 79, (bx % 10 === 0) ? 2.5 : 1.2, 6);
      return;
    }

    // --- 6. ZAPALNICZKA ---
    if (sh === 'lighter') {
      const g = ctx.createLinearGradient(36, 36, 84, 108);
      g.addColorStop(0, '#f87171'); g.addColorStop(0.5, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g; rRect(ctx, 38, 36, 44, 74, 8); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.fillStyle = c2; rRect(ctx, 40, 14, 40, 26, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#334155'; ctx.fillRect(46, 18, 12, 16);
      ctx.fillStyle = '#f59e0b'; rRect(ctx, 64, 22, 12, 12, 3); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(44, 42, 7, 60);
      return;
    }

    // --- 7. PAPIEROSY KLASYCZNE & SLIM ---
    if (sh === 'cig' || sh === 'cig_slim') {
      const w = sh === 'cig_slim' ? 50 : 66;
      const x = (120 - w) * 0.5;
      ctx.fillStyle = c2; rRect(ctx, x, 14, w, 94, 6); ctx.fill();
      const topG = ctx.createLinearGradient(x, 14, x + w, 56);
      topG.addColorStop(0, c1); topG.addColorStop(1, c3);
      ctx.fillStyle = topG;
      ctx.beginPath();
      ctx.moveTo(x + 6, 14); ctx.lineTo(x + w - 6, 14); ctx.quadraticCurveTo(x + w, 14, x + w, 20);
      ctx.lineTo(x + w, 46); ctx.lineTo(60, 58); ctx.lineTo(x, 46); ctx.lineTo(x, 20);
      ctx.quadraticCurveTo(x, 14, x + 6, 14); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; rRect(ctx, x, 14, w, 94, 6); ctx.stroke();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + 2, 46); ctx.lineTo(60, 58); ctx.lineTo(x + w - 2, 46); ctx.stroke();
      ctx.fillStyle = '#0f172a'; ctx.fillRect(x + 7, 74, w - 14, 24);
      ctx.fillStyle = '#f8fafc'; ctx.font = '800 9px Inter, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('18+ TYTOŃ', 60, 89);
      return;
    }

    // --- 8. E-PET (VAPE) ---
    if (sh === 'vape') {
      ctx.fillStyle = '#18181b'; rRect(ctx, 48, 10, 24, 20, 6); ctx.fill();
      const g = ctx.createLinearGradient(36, 26, 84, 108);
      g.addColorStop(0, c2); g.addColorStop(0.35, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g; rRect(ctx, 38, 26, 44, 84, 14); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.28)'; rRect(ctx, 44, 34, 8, 68, 4); ctx.fill();
      ctx.fillStyle = '#090d16'; rRect(ctx, 48, 52, 24, 34, 4); ctx.fill();
      ctx.fillStyle = c2; ctx.font = '800 9px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('VAPE', 60, 72);
      ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(60, 99, 3.5, 0, Math.PI * 2); ctx.fill();
      return;
    }

    // --- 9. LIQUID DO E-PETA ---
    if (sh === 'liquid') {
      ctx.fillStyle = '#334155';
      ctx.beginPath(); ctx.moveTo(54, 12); ctx.lineTo(66, 12); ctx.lineTo(69, 30); ctx.lineTo(51, 30); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c3; rRect(ctx, 44, 28, 32, 12, 3); ctx.fill();
      const g = ctx.createLinearGradient(34, 40, 86, 108);
      g.addColorStop(0, c2); g.addColorStop(0.3, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g; rRect(ctx, 36, 40, 48, 68, 10); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.88)'; rRect(ctx, 40, 56, 40, 36, 4); ctx.fill();
      ctx.fillStyle = c3; ctx.font = '900 10px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('LIQ', 60, 74);
      ctx.font = '700 8px monospace'; ctx.fillText('10ml', 60, 86);
      return;
    }

    // --- 10. MAŁPKA 100ML ---
    if (sh === 'malpka') {
      ctx.fillStyle = '#dc2626'; rRect(ctx, 50, 10, 20, 13, 3); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.4; ctx.stroke();
      const g = ctx.createLinearGradient(30, 34, 90, 108);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.32, c1); g.addColorStop(0.8, c2); g.addColorStop(1, c3);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(51, 23); ctx.lineTo(69, 23); ctx.lineTo(71, 36);
      ctx.quadraticCurveTo(88, 42, 88, 56); ctx.lineTo(86, 102);
      ctx.quadraticCurveTo(86, 110, 76, 110); ctx.lineTo(44, 110);
      ctx.quadraticCurveTo(34, 110, 34, 102); ctx.lineTo(32, 56);
      ctx.quadraticCurveTo(32, 42, 49, 36); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fffbeb'; rRect(ctx, 39, 54, 42, 36, 4); ctx.fill();
      ctx.strokeStyle = c3; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = c3; ctx.font = '900 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('100ml', 60, 70);
      ctx.fillStyle = '#dc2626'; ctx.font = '800 9px Inter, sans-serif';
      ctx.fillText('40%', 60, 83);
      return;
    }

    // --- 11. PUSZKA (COLA / ENERGETYK) ---
    if (sh === 'can') {
      ctx.fillStyle = '#cbd5e1'; rRect(ctx, 36, 14, 48, 12, 4); ctx.fill();
      const g = ctx.createLinearGradient(32, 22, 88, 22);
      g.addColorStop(0, c3); g.addColorStop(0.28, c1); g.addColorStop(0.58, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g; rRect(ctx, 32, 20, 56, 88, 8); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.24)'; ctx.fillRect(40, 24, 9, 80);
      ctx.fillStyle = c2;
      ctx.beginPath(); ctx.moveTo(34, 54); ctx.lineTo(86, 42); ctx.lineTo(86, 70); ctx.lineTo(34, 82); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c3; ctx.font = '900 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(p.id === 'drink_cola' ? 'COLA' : '⚡ NRG', 60, 66);
      return;
    }

    // --- 12. BUTELKA (WODA / SOK) ---
    if (sh === 'bottle') {
      ctx.fillStyle = c3; rRect(ctx, 49, 8, 22, 12, 3); ctx.fill();
      const g = ctx.createLinearGradient(34, 24, 86, 108);
      g.addColorStop(0, c2); g.addColorStop(0.45, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(50, 20); ctx.lineTo(70, 20); ctx.lineTo(74, 34);
      ctx.quadraticCurveTo(86, 42, 86, 56); ctx.lineTo(86, 102);
      ctx.quadraticCurveTo(86, 110, 76, 110); ctx.lineTo(44, 110);
      ctx.quadraticCurveTo(34, 110, 34, 102); ctx.lineTo(34, 56);
      ctx.quadraticCurveTo(34, 42, 46, 34); ctx.closePath();
      ctx.fill(); ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.86)'; ctx.fillRect(36, 54, 48, 30);
      ctx.fillStyle = c3; ctx.font = '900 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(p.id === 'drink_juice' ? 'SOK' : 'H2O', 60, 74);
      return;
    }

    // --- 13. KUBEK KAWY & HERBATY ---
    if (sh === 'coffee' || sh === 'tea') {
      const g = ctx.createLinearGradient(32, 34, 88, 108);
      g.addColorStop(0, c2); g.addColorStop(0.45, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(30, 34); ctx.lineTo(90, 34); ctx.lineTo(80, 108); ctx.lineTo(40, 108); ctx.closePath();
      ctx.fill(); ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.fillStyle = '#f8fafc'; rRect(ctx, 25, 22, 70, 14, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = sh === 'tea' ? '#fde047' : '#78350f';
      ctx.fillRect(34, 56, 52, 26);
      ctx.fillStyle = sh === 'tea' ? '#713f12' : '#fef3c7';
      ctx.font = '900 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(sh === 'tea' ? 'TEA' : 'CAFFÈ', 60, 73);
      return;
    }

    // --- 14. GAZETA & MAGAZYN ---
    if (sh === 'newspaper' || sh === 'magazine') {
      const g = ctx.createLinearGradient(16, 14, 104, 106);
      g.addColorStop(0, c2); g.addColorStop(1, c1);
      ctx.fillStyle = g; rRect(ctx, 18, 14, 84, 94, 4); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.fillStyle = c3; ctx.fillRect(22, 18, 76, 18);
      ctx.fillStyle = '#ffffff'; ctx.font = '900 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(sh === 'newspaper' ? 'DZIENNIK' : (p.id === 'crossword' ? 'KRZYŻÓWKI' : 'MOTO'), 60, 31);
      ctx.fillStyle = 'rgba(15,23,42,0.22)';
      ctx.fillRect(24, 42, 34, 28);
      ctx.fillRect(64, 42, 32, 6); ctx.fillRect(64, 53, 32, 6); ctx.fillRect(64, 64, 24, 6);
      ctx.fillRect(24, 76, 72, 6); ctx.fillRect(24, 88, 56, 6);
      return;
    }

    // --- 15. ZDRAPKA ---
    if (sh === 'scratch') {
      const g = ctx.createLinearGradient(14, 24, 106, 96);
      g.addColorStop(0, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g; rRect(ctx, 14, 24, 92, 72, 7); ctx.fill();
      ctx.strokeStyle = c2; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = c2; ctx.font = '900 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('ZDRAPKA ★', 60, 42);
      ctx.fillStyle = '#cbd5e1'; rRect(ctx, 24, 50, 72, 34, 4); ctx.fill();
      ctx.fillStyle = '#475569'; ctx.font = '900 14px monospace';
      ctx.fillText('?  ?  ?', 60, 72);
      return;
    }

    // --- 16. BATERIE AA ---
    if (sh === 'batteries') {
      ctx.fillStyle = 'rgba(148,163,184,0.32)'; rRect(ctx, 16, 16, 88, 88, 8); ctx.fill();
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2; ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const bx = 24 + i * 19;
        ctx.fillStyle = '#cbd5e1'; ctx.fillRect(bx + 4, 24, 8, 5);
        ctx.fillStyle = c1; ctx.fillRect(bx, 29, 16, 26);
        ctx.fillStyle = c2; ctx.fillRect(bx, 55, 16, 40);
        ctx.strokeStyle = '#090d16'; ctx.lineWidth = 1.6; ctx.strokeRect(bx, 29, 16, 66);
      }
      return;
    }

    // --- 17. DŁUGOPIS ---
    if (sh === 'pen') {
      ctx.save(); ctx.translate(60, 60); ctx.rotate(-0.68);
      ctx.fillStyle = c1; rRect(ctx, -46, -8, 76, 16, 6); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.fillStyle = c2;
      ctx.beginPath(); ctx.moveTo(30, -8); ctx.lineTo(50, 0); ctx.lineTo(30, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = c3; ctx.fillRect(-38, -12, 24, 4);
      ctx.restore();
      return;
    }

    // --- 18. CHUSTECZKI ---
    if (sh === 'tissues') {
      ctx.fillStyle = c2; rRect(ctx, 18, 32, 84, 58, 10); ctx.fill();
      ctx.fillStyle = c1; rRect(ctx, 18, 32, 84, 24, 8); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.6; rRect(ctx, 18, 32, 84, 58, 10); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(60, 68, 22, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = c3; ctx.lineWidth = 1.6; ctx.stroke();
      return;
    }

    // --- 19. CHIPSY ---
    if (sh === 'chips') {
      const g = ctx.createLinearGradient(20, 14, 100, 106);
      g.addColorStop(0, c1); g.addColorStop(0.65, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(22, 16); ctx.lineTo(98, 16); ctx.quadraticCurveTo(104, 60, 98, 104);
      ctx.lineTo(22, 104); ctx.quadraticCurveTo(16, 60, 22, 16); ctx.closePath();
      ctx.fill(); ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(60, 60, 25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c3; ctx.font = '900 13px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('CHIPS', 60, 65);
      return;
    }

    // --- 20. ORZESZKI ---
    if (sh === 'peanuts') {
      const g = ctx.createLinearGradient(24, 18, 96, 104);
      g.addColorStop(0, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g; rRect(ctx, 24, 18, 72, 86, 10); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.fillStyle = c2; rRect(ctx, 32, 34, 56, 48, 6); ctx.fill();
      ctx.fillStyle = '#b45309';
      ctx.beginPath(); ctx.ellipse(50, 56, 9, 6, 0.4, 0, Math.PI * 2); ctx.ellipse(70, 62, 9, 6, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c3; ctx.font = '900 10px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('SOLONE', 60, 77);
      return;
    }

    // --- 21. PALUSZKI ---
    if (sh === 'paluszki') {
      ctx.fillStyle = c1; rRect(ctx, 26, 22, 68, 84, 6); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.fillStyle = '#b45309';
      for (let i = 0; i < 6; i++) ctx.fillRect(36 + i * 9, 10, 4.5, 28);
      ctx.fillStyle = c2; ctx.fillRect(28, 52, 64, 24);
      ctx.fillStyle = '#ffffff'; ctx.font = '900 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('PALUSZKI', 60, 68);
      return;
    }

    // --- 22. CZEKOLADA 100G ---
    if (sh === 'chocolate') {
      const g = ctx.createLinearGradient(14, 24, 106, 96);
      g.addColorStop(0, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g; rRect(ctx, 14, 26, 92, 68, 6); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.fillStyle = '#5c2d16'; rRect(ctx, 76, 30, 26, 60, 3); ctx.fill();
      ctx.strokeStyle = '#3b180a'; ctx.lineWidth = 1.5;
      ctx.strokeRect(79, 34, 20, 24); ctx.strokeRect(79, 62, 20, 24);
      ctx.fillStyle = c2; ctx.font = '900 13px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('CZEKO', 46, 58);
      ctx.font = '800 10px monospace'; ctx.fillText('100g', 46, 74);
      return;
    }

    // --- 23. CYGARETKI ---
    if (sh === 'cigarillo') {
      const g = ctx.createLinearGradient(24, 16, 96, 106);
      g.addColorStop(0, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g; rRect(ctx, 26, 16, 68, 90, 6); ctx.fill();
      ctx.strokeStyle = c2; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = c2; ctx.lineWidth = 1.4; rRect(ctx, 33, 23, 54, 76, 3); ctx.stroke();
      ctx.fillStyle = c2; ctx.font = '900 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('GOLD', 60, 52);
      ctx.font = '800 9px Inter, sans-serif'; ctx.fillText('CIGARILLO', 60, 68);
      ctx.fillText('18+', 60, 88);
      return;
    }

    // --- 24. REKLAMÓWKA ---
    if (sh === 'bag') {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(24, 34); ctx.lineTo(38, 14); ctx.lineTo(48, 14); ctx.lineTo(48, 34);
      ctx.lineTo(72, 34); ctx.lineTo(72, 14); ctx.lineTo(82, 14); ctx.lineTo(96, 34);
      ctx.lineTo(92, 106); ctx.lineTo(28, 106); ctx.closePath();
      ctx.fill(); ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(60, 70, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.font = '900 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('MK', 60, 75);
      return;
    }

    // --- 25. ZAPAŁKI PRL ---
    if (sh === 'matches') {
      ctx.fillStyle = '#78350f'; rRect(ctx, 22, 32, 76, 56, 4); ctx.fill();
      ctx.fillStyle = c1; rRect(ctx, 22, 32, 76, 44, 4); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.6; rRect(ctx, 22, 32, 76, 56, 4); ctx.stroke();
      ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(60, 54, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fef08a'; ctx.font = '900 9px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('PRL', 60, 57);
      return;
    }

    // --- 26. ZGRZEWKA WODY 6× ---
    if (sh === 'water_pack') {
      ctx.fillStyle = 'rgba(186,230,253,0.42)'; rRect(ctx, 14, 24, 92, 82, 8); ctx.fill();
      for (let i = 0; i < 3; i++) {
        const bx = 22 + i * 27;
        ctx.fillStyle = c3; ctx.fillRect(bx + 7, 18, 10, 7);
        ctx.fillStyle = c1; rRect(ctx, bx, 26, 24, 74, 5); ctx.fill();
        ctx.strokeStyle = '#0c4a6e'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.fillStyle = c2; ctx.fillRect(bx + 2, 52, 20, 18);
      }
      ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 2.4; rRect(ctx, 14, 24, 92, 82, 8); ctx.stroke();
      ctx.fillStyle = '#090d16'; ctx.font = '900 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('6× H2O', 60, 66);
      return;
    }

    // --- 27. KLEJ BŁYSKAWICZNY ---
    if (sh === 'glue') {
      ctx.fillStyle = c1; rRect(ctx, 22, 12, 76, 96, 6); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.fillStyle = c2; ctx.fillRect(24, 16, 72, 20);
      ctx.fillStyle = '#ffffff'; ctx.font = '900 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('SUPER KLEJ', 60, 30);
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath(); ctx.moveTo(54, 42); ctx.lineTo(66, 42); ctx.lineTo(72, 96); ctx.lineTo(48, 96); ctx.closePath(); ctx.fill();
      ctx.stroke();
      return;
    }

    // =======================================================================
    // NOWE 19 SPRITE'ÓW v3.0 ULTRA HD
    // =======================================================================

    // --- 28. YERBA MATE W PUSZCE ---
    if (sh === 'yerba') {
      ctx.fillStyle = '#cbd5e1'; rRect(ctx, 36, 14, 48, 10, 4); ctx.fill();
      const g = ctx.createLinearGradient(32, 20, 88, 20);
      g.addColorStop(0, c3); g.addColorStop(0.32, c1); g.addColorStop(0.7, '#22c55e'); g.addColorStop(1, c3);
      ctx.fillStyle = g; rRect(ctx, 32, 20, 56, 88, 8); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      // Liść ostrokrzewu
      ctx.fillStyle = c2;
      ctx.beginPath(); ctx.moveTo(60, 34); ctx.quadraticCurveTo(78, 48, 60, 66); ctx.quadraticCurveTo(42, 48, 60, 34); ctx.fill();
      ctx.strokeStyle = c3; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(60, 38); ctx.lineTo(60, 64); ctx.stroke();
      ctx.fillStyle = '#052e16'; rRect(ctx, 36, 70, 48, 22, 4); ctx.fill();
      ctx.fillStyle = c2; ctx.font = '900 11px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('YERBA', 60, 85);
      return;
    }

    // --- 29. PĄCZEK Z LUKREM ---
    if (sh === 'donut') {
      const dough = ctx.createRadialGradient(54, 52, 8, 60, 62, 42);
      dough.addColorStop(0, '#fbbf24'); dough.addColorStop(0.7, c1); dough.addColorStop(1, c3);
      ctx.fillStyle = dough;
      ctx.beginPath(); ctx.ellipse(60, 64, 42, 34, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      // Różowy lukier falujący na górze
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.ellipse(60, 56, 36, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#be185d'; ctx.lineWidth = 1.6; ctx.stroke();
      // Dziurka + kolorowa posypka
      ctx.fillStyle = '#451a03';
      ctx.beginPath(); ctx.ellipse(60, 58, 11, 7.5, 0, 0, Math.PI * 2); ctx.fill();
      const spr = [[40,48,'#fde047'],[52,40,'#38bdf8'],[72,44,'#ffffff'],[80,58,'#4ade80'],[44,64,'#fef08a'],[74,66,'#fde047']];
      for (let i = 0; i < spr.length; i++) {
        ctx.fillStyle = spr[i][2];
        ctx.save(); ctx.translate(spr[i][0], spr[i][1]); ctx.rotate(i * 0.7);
        ctx.fillRect(-4, -1.6, 8, 3.2); ctx.restore();
      }
      return;
    }

    // --- 30. HOT-DOG Z ROLKI ---
    if (sh === 'hotdog') {
      ctx.save(); ctx.translate(60, 62); ctx.rotate(-0.22);
      // Biała papierowa serwetka pod spodem
      ctx.fillStyle = '#f8fafc'; rRect(ctx, -38, 4, 76, 26, 6); ctx.fill();
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.8; ctx.stroke();
      // Chrupiąca bułka
      const bunG = ctx.createLinearGradient(0, -24, 0, 22);
      bunG.addColorStop(0, '#fcd34d'); bunG.addColorStop(0.55, c1); bunG.addColorStop(1, c3);
      ctx.fillStyle = bunG; rRect(ctx, -44, -20, 88, 36, 16); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.6; ctx.stroke();
      // Parówka
      ctx.fillStyle = c2; rRect(ctx, -48, -11, 96, 16, 8); ctx.fill();
      ctx.strokeStyle = '#450a0a'; ctx.lineWidth = 2; ctx.stroke();
      // Zygzak musztardy
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let x = -36; x <= 36; x += 12) {
        if (x === -36) ctx.moveTo(x, -3);
        else ctx.lineTo(x, (x / 12) % 2 === 0 ? -8 : 2);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }

    // --- 31. KABEL USB-C ---
    if (sh === 'cable') {
      // Zwinięta pętla kabla w oplocie
      ctx.strokeStyle = c1; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.ellipse(60, 62, 34, 24, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = c2; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(60, 62, 34, 24, 0, 0.2, Math.PI * 1.4); ctx.stroke();
      // Opaska rzepowa
      ctx.fillStyle = c2; rRect(ctx, 51, 30, 18, 16, 3); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2; ctx.stroke();
      // Dwie wtyczki USB-C u góry
      for (let s = -1; s <= 1; s += 2) {
        const wx = 60 + s * 20 - 8;
        ctx.fillStyle = '#cbd5e1'; rRect(ctx, wx + 3, 14, 10, 10, 2); ctx.fill();
        ctx.fillStyle = c1; rRect(ctx, wx, 22, 16, 18, 3); ctx.fill();
        ctx.strokeStyle = c2; ctx.lineWidth = 1.6; ctx.stroke();
      }
      ctx.fillStyle = '#f8fafc'; ctx.font = '900 10px "Space Grotesk", monospace'; ctx.textAlign = 'center';
      ctx.fillText('USB-C', 60, 66);
      return;
    }

    // --- 32. MINI POWERBANK 5000 ---
    if (sh === 'powerbank') {
      const g = ctx.createLinearGradient(28, 16, 92, 106);
      g.addColorStop(0, '#475569'); g.addColorStop(0.35, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g; rRect(ctx, 28, 16, 64, 90, 12); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      // Górny port USB
      ctx.fillStyle = '#090d16'; rRect(ctx, 48, 22, 24, 7, 2); ctx.fill();
      // 4 zielone diody LED poziomu baterii
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = c2;
        ctx.beginPath(); ctx.arc(44 + i * 11, 44, 3.2, 0, Math.PI * 2); ctx.fill();
      }
      // Ikona błyskawicy + pojemność
      ctx.fillStyle = c2;
      ctx.beginPath(); ctx.moveTo(64, 54); ctx.lineTo(52, 72); ctx.lineTo(61, 72); ctx.lineTo(56, 88); ctx.lineTo(70, 68); ctx.lineTo(61, 68); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#cbd5e1'; ctx.font = '800 10px monospace'; ctx.textAlign = 'center';
      ctx.fillText('5000', 60, 99);
      return;
    }

    // --- 33. SŁUCHAWKI DOUSZNE ---
    if (sh === 'earbuds') {
      ctx.fillStyle = '#1e293b'; rRect(ctx, 18, 16, 84, 88, 9); ctx.fill();
      ctx.strokeStyle = c2; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.fillStyle = 'rgba(224,242,254,0.16)'; rRect(ctx, 26, 26, 68, 56, 6); ctx.fill();
      // Dwie białe słuchawki z niebieskim akcentem
      for (let s = -1; s <= 1; s += 2) {
        const ex = 60 + s * 17;
        ctx.strokeStyle = c1; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(ex, 48); ctx.lineTo(ex, 76); ctx.stroke();
        ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(ex, 44, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(ex + s * 4, 44, 4.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#f8fafc'; ctx.font = '900 10px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('AUDIO', 60, 96);
      return;
    }

    // --- 34. STARTER SIM 5G ---
    if (sh === 'simcard') {
      const g = ctx.createLinearGradient(18, 14, 102, 106);
      g.addColorStop(0, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g; rRect(ctx, 18, 14, 84, 92, 7); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.fillStyle = c2; ctx.font = '900 18px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('5G SIM', 60, 38);
      // Karta SIM ze złotym chipem
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(36, 48); ctx.lineTo(76, 48); ctx.lineTo(84, 56); ctx.lineTo(84, 94); ctx.lineTo(36, 94); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#eab308'; rRect(ctx, 46, 58, 28, 24, 4); ctx.fill();
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(60, 58); ctx.lineTo(60, 82); ctx.moveTo(46, 70); ctx.lineTo(74, 70); ctx.stroke();
      return;
    }

    // --- 35. TALIA KART KLASYCZNA ---
    if (sh === 'cards') {
      ctx.save(); ctx.translate(68, 56); ctx.rotate(0.14);
      ctx.fillStyle = '#ffffff'; rRect(ctx, -26, -38, 52, 76, 5); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.restore();
      const g = ctx.createLinearGradient(22, 20, 84, 102);
      g.addColorStop(0, c1); g.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = g; rRect(ctx, 22, 22, 62, 82, 6); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.fillStyle = c2; rRect(ctx, 29, 29, 48, 68, 4); ctx.fill();
      // Czerwony romb (Karo) + A
      ctx.fillStyle = c1;
      ctx.beginPath(); ctx.moveTo(53, 47); ctx.lineTo(65, 63); ctx.lineTo(53, 79); ctx.lineTo(41, 63); ctx.closePath(); ctx.fill();
      ctx.font = '900 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('A', 33, 43);
      return;
    }

    // --- 36. KASETA MAGNETOFONOWA C60 ---
    if (sh === 'cassette') {
      ctx.fillStyle = c2; rRect(ctx, 10, 26, 100, 68, 6); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      // Kultowa pomarańczowa etykieta PRL
      ctx.fillStyle = c1; rRect(ctx, 16, 32, 88, 38, 4); ctx.fill();
      ctx.fillStyle = '#090d16'; ctx.font = '900 10px monospace'; ctx.textAlign = 'center';
      ctx.fillText('UNITRA · C-60', 60, 44);
      // Okienko taśmy i dwie zębate szpule
      ctx.fillStyle = '#0f172a'; rRect(ctx, 28, 48, 64, 18, 8); ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.arc(42, 57, 6.5, 0, Math.PI * 2); ctx.arc(78, 57, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#090d16';
      ctx.beginPath(); ctx.arc(42, 57, 3, 0, Math.PI * 2); ctx.arc(78, 57, 3, 0, Math.PI * 2); ctx.fill();
      // Dolny trapez napędu
      ctx.fillStyle = '#334155';
      ctx.beginPath(); ctx.moveTo(26, 94); ctx.lineTo(32, 78); ctx.lineTo(88, 78); ctx.lineTo(94, 94); ctx.closePath(); ctx.fill();
      return;
    }

    // --- 37. KOSTKA LOGICZNA 3×3 (IZOMETRYCZNA 3D) ---
    if (sh === 'cube') {
      const cx = 60, cy = 60, s = 38;
      // Górna ściana (żółta)
      ctx.fillStyle = c2;
      ctx.beginPath(); ctx.moveTo(cx, cy - s); ctx.lineTo(cx + s * 0.88, cy - s * 0.5); ctx.lineTo(cx, cy); ctx.lineTo(cx - s * 0.88, cy - s * 0.5); ctx.closePath();
      ctx.fill(); ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.4; ctx.stroke();
      // Lewa ściana (niebieska)
      ctx.fillStyle = c1;
      ctx.beginPath(); ctx.moveTo(cx - s * 0.88, cy - s * 0.5); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + s); ctx.lineTo(cx - s * 0.88, cy + s * 0.5); ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Prawa ściana (czerwona)
      ctx.fillStyle = c3;
      ctx.beginPath(); ctx.moveTo(cx + s * 0.88, cy - s * 0.5); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + s); ctx.lineTo(cx + s * 0.88, cy + s * 0.5); ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Podział 3×3 na każdej ścianie
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2;
      for (let i = 1; i <= 2; i++) {
        const f = i / 3;
        // Linie pionowe
        const lx = cx - s * 0.88 * f, ly = cy - s * 0.5 * f;
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly + s); ctx.stroke();
        const rx = cx + s * 0.88 * f, ry = cy - s * 0.5 * f;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx, ry + s); ctx.stroke();
        // Linie ukośne poziome
        ctx.beginPath();
        ctx.moveTo(cx - s * 0.88, cy - s * 0.5 + s * f); ctx.lineTo(cx, cy + s * f);
        ctx.lineTo(cx + s * 0.88, cy - s * 0.5 + s * f);
        ctx.stroke();
      }
      return;
    }

    // --- 38. KOMIKS OSIEDLOWY #1 ---
    if (sh === 'comic') {
      ctx.fillStyle = c3; rRect(ctx, 18, 12, 84, 96, 5); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      // Górna belka komiksu
      ctx.fillStyle = c1; ctx.fillRect(20, 14, 80, 22);
      ctx.fillStyle = c2; ctx.font = '900 13px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('KOMIKS #1', 60, 30);
      // Gwiazda wybuchu akcji
      ctx.fillStyle = c2;
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const rad = i % 2 === 0 ? 30 : 17;
        const px = 60 + Math.cos(a) * rad, py = 70 + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = c1; ctx.font = '900 14px "Space Grotesk", sans-serif';
      ctx.fillText('BAM!', 60, 75);
      return;
    }

    // --- 39. PARASOL SKŁADANY ---
    if (sh === 'umbrella') {
      ctx.save(); ctx.translate(60, 62); ctx.rotate(-0.45);
      // Stalowy szpic
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, -48); ctx.lineTo(0, -34); ctx.stroke();
      // Złożony korpus w pokrowcu
      const g = ctx.createLinearGradient(-16, -34, 16, 26);
      g.addColorStop(0, c2); g.addColorStop(0.45, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(-8, -36); ctx.lineTo(8, -36); ctx.lineTo(14, 24); ctx.lineTo(-14, 24); ctx.closePath();
      ctx.fill(); ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.4; ctx.stroke();
      // Pasek zapinający
      ctx.fillStyle = '#fde047'; ctx.fillRect(-13, -4, 26, 7);
      // Haczykowata rączka
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(0, 24); ctx.lineTo(0, 38); ctx.arc(8, 38, 8, Math.PI, 0, true); ctx.stroke();
      ctx.restore();
      return;
    }

    // --- 40. OKULARY PRZECIWSŁONECZNE ---
    if (sh === 'sunglasses') {
      ctx.strokeStyle = c2; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(14, 52); ctx.lineTo(106, 52); ctx.stroke();
      for (let s = -1; s <= 1; s += 2) {
        const gx = 60 + s * 25;
        ctx.fillStyle = c1;
        rRect(ctx, gx - 20, 44, 40, 28, 10); ctx.fill();
        ctx.strokeStyle = c2; ctx.lineWidth = 3; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.42)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(gx - 12, 50); ctx.lineTo(gx - 2, 64); ctx.stroke();
      }
      return;
    }

    // --- 41. KŁÓDKA MOSIĘŻNA ---
    if (sh === 'padlock') {
      // Stalowy pałąk
      ctx.strokeStyle = c2; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(60, 44, 22, Math.PI, 0); ctx.lineTo(82, 54); ctx.moveTo(38, 44); ctx.lineTo(38, 54); ctx.stroke();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(60, 44, 27, Math.PI, 0); ctx.stroke();
      // Mosiężny korpus
      const g = ctx.createLinearGradient(26, 52, 94, 106);
      g.addColorStop(0, '#fef08a'); g.addColorStop(0.5, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g; rRect(ctx, 26, 52, 68, 54, 8); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      // Dziurka od klucza
      ctx.fillStyle = '#090d16';
      ctx.beginPath(); ctx.arc(60, 74, 7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(56, 78); ctx.lineTo(64, 78); ctx.lineTo(66, 92); ctx.lineTo(54, 92); ctx.closePath(); ctx.fill();
      return;
    }

    // --- 42. CHOINKA ZAPACHOWA ---
    if (sh === 'tree_scent') {
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(60, 10); ctx.lineTo(60, 24); ctx.stroke();
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(60, 20); ctx.lineTo(84, 48); ctx.lineTo(74, 48);
      ctx.lineTo(92, 74); ctx.lineTo(78, 74); ctx.lineTo(96, 96);
      ctx.lineTo(24, 96); ctx.lineTo(42, 74); ctx.lineTo(28, 74);
      ctx.lineTo(46, 48); ctx.lineTo(36, 48); ctx.closePath();
      ctx.fill(); ctx.strokeStyle = c3; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.fillStyle = '#78350f'; ctx.fillRect(53, 96, 14, 12);
      ctx.fillStyle = c2; rRect(ctx, 36, 62, 48, 16, 4); ctx.fill();
      ctx.fillStyle = '#090d16'; ctx.font = '900 9px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('FRESH', 60, 73);
      return;
    }

    // --- 43. ZUPKA CHIŃSKA OSTRA ---
    if (sh === 'ramen') {
      const g = ctx.createLinearGradient(24, 34, 96, 106);
      g.addColorStop(0, '#ef4444'); g.addColorStop(0.55, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(22, 34); ctx.lineTo(98, 34); ctx.lineTo(86, 106); ctx.lineTo(34, 106); ctx.closePath();
      ctx.fill(); ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.fillStyle = c2; rRect(ctx, 18, 24, 84, 13, 5); ctx.fill(); ctx.stroke();
      // Falujący makaron + napis HOT
      ctx.strokeStyle = c2; ctx.lineWidth = 3;
      for (let my = 52; my <= 62; my += 5) {
        ctx.beginPath(); ctx.moveTo(36, my); ctx.quadraticCurveTo(48, my - 5, 60, my); ctx.quadraticCurveTo(72, my + 5, 84, my); ctx.stroke();
      }
      ctx.fillStyle = '#ffffff'; ctx.font = '900 16px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('HOT!', 60, 88);
      return;
    }

    // --- 44. KABANOSY ---
    if (sh === 'kabanosy') {
      ctx.fillStyle = c1; rRect(ctx, 22, 12, 76, 96, 8); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.6; ctx.stroke();
      // Okienko pokazujące kabanosy
      ctx.fillStyle = '#18181b'; rRect(ctx, 30, 32, 60, 68, 5); ctx.fill();
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = '#7c2d12'; rRect(ctx, 36 + i * 13, 36, 8, 60, 4); ctx.fill();
        ctx.fillStyle = 'rgba(254,240,138,0.28)'; ctx.fillRect(38 + i * 13, 40, 2, 52);
      }
      ctx.fillStyle = c2; ctx.font = '900 10px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('KABANOSY', 60, 26);
      return;
    }

    // --- 45. SŁOIK OGÓRKÓW KISZONYCH ---
    if (sh === 'jar') {
      // Złota zakrętka
      ctx.fillStyle = '#eab308'; rRect(ctx, 36, 14, 48, 14, 4); ctx.fill();
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2.4; ctx.stroke();
      // Szklany słoik z zalewą
      const g = ctx.createLinearGradient(24, 28, 96, 108);
      g.addColorStop(0, '#bbf7d0'); g.addColorStop(0.5, '#86efac'); g.addColorStop(1, '#166534');
      ctx.fillStyle = g; rRect(ctx, 26, 28, 68, 80, 14); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.6; ctx.stroke();
      // Ogórki w środku
      ctx.fillStyle = c1;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.ellipse(42 + i * 18, 68, 8, 28, (i - 1) * 0.14, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = c2; rRect(ctx, 32, 54, 56, 26, 4); ctx.fill();
      ctx.fillStyle = c3; ctx.font = '900 10px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('OGÓRKI', 60, 70);
      return;
    }

    // --- 46. WORECZKI NIKOTYNOWE (SNUS 18+) ---
    if (sh === 'snus') {
      const g = ctx.createRadialGradient(50, 48, 8, 60, 60, 44);
      g.addColorStop(0, '#7dd3fc'); g.addColorStop(0.55, c1); g.addColorStop(1, c3);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(60, 60, 42, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = c2; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(60, 60, 32, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#090d16'; ctx.beginPath(); ctx.arc(60, 60, 24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c2; ctx.font = '900 13px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('ICE', 60, 58);
      ctx.fillStyle = '#38bdf8'; ctx.font = '800 9px monospace';
      ctx.fillText('18+ SNUS', 60, 72);
      return;
    }

    // Fallback (dla ewentualnych przyszłych produktów)
    ctx.fillStyle = c1; rRect(ctx, 18, 22, 84, 76, 8); ctx.fill();
    ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.fillStyle = c2; ctx.font = '900 13px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText((p.shortName || 'TOWAR').slice(0, 8), 60, 65);
  }

  // =========================================================================
  // 2. CACHE SPRITE'ÓW OFFSCREEN, ANIMOWANA PARA I MINIATURY DO HURTOWNI
  // =========================================================================
  function getSpriteCanvas(prod, quality = 'ultra') {
    const dpr = quality === 'low' ? 1.2 : (quality === 'medium' ? 2.0 : 2.6);
    const key = `${prod.id}_${dpr}`;
    if (spriteCache.has(key)) return spriteCache.get(key);

    const c = document.createElement('canvas');
    c.width = Math.round(120 * dpr);
    c.height = Math.round(120 * dpr);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);

    if (customDrawers.has(prod.id)) {
      customDrawers.get(prod.id)(g, prod);
    } else {
      drawShape120(g, prod);
    }

    if (spriteCache.size > 160) spriteCache.clear();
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

    ctx.drawImage(sprite, dx, dy, side, side);

    // Subtelna para dla gorących produktów (kawa, herbata, hot-dog)
    if (quality !== 'low' && !opts.backLayer && (prod.shape === 'coffee' || prod.shape === 'tea' || prod.shape === 'hotdog')) {
      const t = Number(opts.time) || 0;
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.42)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 2; i++) {
        const sx = dx + side * (0.38 + i * 0.24);
        const sy = dy + side * 0.16;
        const wob = Math.sin(t * 3.2 + i * 2.1) * 3;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + wob, sy - 7, sx - wob * 0.6, sy - 14);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawPriceTag(ctx, prod, r, stock, showPriceTags, opts = {}) {
    const dane = D();
    if (!prod || !r) return;

    ctx.save();
    // Licznik sztuk w prawym górnym rogu slotu (zawsze czytelny na półce)
    if (stock > 0) {
      const badgeW = stock >= 10 ? 22 : 17;
      ctx.fillStyle = stock <= 2 ? 'rgba(185, 28, 28, 0.92)' : 'rgba(9, 13, 22, 0.80)';
      rRect(ctx, r.x + r.w - badgeW - 2, r.y + 2, badgeW, 13, 3);
      ctx.fill();
      ctx.strokeStyle = stock <= 2 ? '#fca5a5' : 'rgba(230, 184, 92, 0.45)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.fillStyle = stock <= 2 ? '#fef2f2' : '#fef3c7';
      ctx.font = '800 8px "Space Grotesk", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(stock), r.x + r.w - badgeW * 0.5 - 2, r.y + 11.2);
    }

    if (!showPriceTags && stock > 0) {
      ctx.restore();
      return;
    }

    const tagH = 14;
    const tagY = r.y + r.h - tagH + 1;
    const tagX = r.x + 3;
    const tagW = r.w - 6;

    if (stock <= 0) {
      ctx.fillStyle = 'rgba(153, 27, 27, 0.94)';
      rRect(ctx, tagX, tagY, tagW, tagH, 3); ctx.fill();
      ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#fef2f2';
      ctx.font = '800 7.6px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(tagW >= 68 ? 'BRAK TOWARU' : 'BRAK', tagX + tagW * 0.5, tagY + 10);
    } else {
      ctx.fillStyle = prod.age18 ? '#fef08a' : '#f8fafc';
      rRect(ctx, tagX, tagY, tagW, tagH, 3); ctx.fill();
      ctx.strokeStyle = opts.hovered ? '#eab308' : '#475569';
      ctx.lineWidth = opts.hovered ? 1.4 : 0.9; ctx.stroke();

      if (prod.age18 && tagW >= 54) {
        ctx.fillStyle = '#dc2626';
        rRect(ctx, tagX + 1.5, tagY + 1.5, 19, tagH - 3, 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 7px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('18+', tagX + 11, tagY + 10);
      }

      ctx.fillStyle = '#0f172a';
      ctx.font = '800 8.5px "Space Grotesk", monospace';
      ctx.textAlign = prod.age18 && tagW >= 54 ? 'right' : 'center';
      const tx = prod.age18 && tagW >= 54 ? tagX + tagW - 4 : tagX + tagW * 0.5;
      ctx.fillText(dane.formatPlnShort(prod.priceGr), tx, tagY + 10.2);
    }

    ctx.restore();
  }

  function getProductThumbnail(prodId, w = 48, h = 48) {
    const key = `${prodId}_${w}x${h}`;
    if (thumbCache.has(key)) return thumbCache.get(key);
    const prod = getProductById(prodId);
    if (!prod) return '';

    const c = document.createElement('canvas');
    c.width = w * 2;
    c.height = h * 2;
    const g = c.getContext('2d');
    g.scale(2, 2);
    drawProductSprite(g, prod, 2, 2, w - 4, h - 4, { quality: 'medium' });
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
