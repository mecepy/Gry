/* ==========================================================================
   MECEPY GRY — Kiosk Mecepy (Symulator Kiosku 2D): Produkty, Tekstury i Cenówki
   Plik: gra-kiosk-produkty.js (v1.0 — Etap 6/8)
   Zakres:
     - Osobny, łatwy do edycji moduł wszystkich tekstur produktów (18 kształtów
       obsługujących 36 bazowych towarów) oraz stylizowanych cenówek z 18+
     - Proste API dodawania nowych produktów i cen: registerCustomProduct()
       oraz własnych kształtów opakowań: registerCustomRenderer()
     - Cache miniaturek PNG HD (getProductThumbnail) pod Zeszyt Hurtowni i UI
   Wymaga: window.KioskDane (gra-kiosk-dane.js v1.0)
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

  // =========================================================================
  // 1. REJESTR DODATKOWYCH PRODUKTÓW I WŁASNYCH RENDERERÓW (ŁATWA ROZBUDOWA)
  // =========================================================================
  const customProducts = [];
  const customProductMap = new Map();
  const customRenderers = new Map();
  const thumbCache = new Map();

  function getAllProducts() {
    const base = (D() && Array.isArray(D().PRODUCTS)) ? D().PRODUCTS : [];
    return customProducts.length > 0 ? base.concat(customProducts) : base;
  }

  function getProductById(prodId) {
    if (customProductMap.has(prodId)) return customProductMap.get(prodId);
    return D() && D().PRODUCT_MAP ? D().PRODUCT_MAP.get(prodId) || null : null;
  }

  /**
   * Rejestruje nowy produkt (wraz z jego ceną, strefą, cenówką i opcjonalnym slotem).
   * Przykład użycia znajduje się w komentarzu na samym dole pliku.
   */
  function registerCustomProduct(spec) {
    if (!spec || !spec.id) return false;
    const prod = Object.assign({
      name: spec.id,
      shortName: spec.name ? String(spec.name).slice(0, 11) : spec.id,
      cat: 'drobne',
      zone: 'center',
      shelfRow: 2,
      shelfCol: 0,
      priceGr: 499,
      packSize: 8,
      packCostGr: 2400,
      age18: false,
      unlockUpgrade: null,
      shape: 'bar',
      col1: '#3b82f6',
      col2: '#f8fafc',
      col3: '#1e3a8a',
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
    return true;
  }

  function registerCustomRenderer(shapeName, drawFn) {
    if (!shapeName || typeof drawFn !== 'function') return false;
    customRenderers.set(String(shapeName), drawFn);
    thumbCache.clear();
    return true;
  }

  function getCustomSlotRect(prod) {
    return (prod && prod.customSlotRect) ? prod.customSlotRect : null;
  }

  // =========================================================================
  // 2. SZCZEGÓŁOWE TEKSTURY 18 KSZTAŁTÓW PRODUKTÓW (MODULARNE I CZYTELNE)
  // =========================================================================
  function drawGum(ctx, prod, w, h) {
    const bw = Math.min(w * 0.88, 52);
    const bh = Math.min(h * 0.66, 28);
    const x = (w - bw) * 0.5;
    const y = h - bh - 4;

    const g = ctx.createLinearGradient(x, y, x, y + bh);
    g.addColorStop(0, prod.col2);
    g.addColorStop(0.28, prod.col1);
    g.addColorStop(1, prod.col3);
    ctx.fillStyle = g;
    roundedRect(ctx, x, y, bw, bh, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.3; ctx.stroke();

    // Biały pas etykiety + drobne drażetki w tle
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillRect(x + 4, y + bh * 0.34, bw - 8, bh * 0.36);
    ctx.fillStyle = prod.col3;
    ctx.font = '800 7px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(prod.id === 'gum_mint' ? 'MIĘTA' : 'OWOC', x + bw * 0.5, y + bh * 0.61);

    // Pasek zrywania z boku paczki
    ctx.fillStyle = '#fde047';
    ctx.fillRect(x + bw - 9, y + 1, 3, bh - 2);
  }

  function drawBar(ctx, prod, w, h) {
    const bw = Math.min(w * 0.94, 58);
    const bh = Math.min(h * 0.56, 24);
    const x = (w - bw) * 0.5;
    const y = h - bh - 6;

    // Karbowane końcówki folii
    ctx.fillStyle = prod.col3;
    ctx.fillRect(x - 3, y + 2, 5, bh - 4);
    ctx.fillRect(x + bw - 2, y + 2, 5, bh - 4);

    // Główna folia batona
    const g = ctx.createLinearGradient(x, y, x, y + bh);
    g.addColorStop(0, prod.col1);
    g.addColorStop(0.5, prod.col3);
    g.addColorStop(1, '#1c1008');
    ctx.fillStyle = g;
    roundedRect(ctx, x, y, bw, bh, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.58)'; ctx.lineWidth = 1.2; ctx.stroke();

    // Ukośna błyszcząca wstęga smaku
    ctx.fillStyle = prod.col2;
    ctx.beginPath();
    ctx.moveTo(x + 8, y + bh - 2);
    ctx.lineTo(x + 18, y + 2);
    ctx.lineTo(x + bw - 8, y + 2);
    ctx.lineTo(x + bw - 16, y + bh - 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = prod.col3;
    ctx.font = '800 7.2px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(prod.id === 'bar_nut' ? 'ORZECH' : 'CZEKO', x + bw * 0.5, y + bh * 0.66);

    // Połysk na folii
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.fillRect(x + 3, y + 2, bw - 6, 3.2);
  }

  function drawTicket(ctx, prod, w, h) {
    const bw = Math.min(w * 0.84, 48);
    const bh = Math.min(h * 0.72, 34);
    const x = (w - bw) * 0.5;
    const y = h - bh - 5;

    ctx.fillStyle = prod.col2;
    roundedRect(ctx, x, y, bw, bh, 3);
    ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.4; ctx.stroke();

    // Górny pasek koloru biletu
    ctx.fillStyle = prod.col1;
    ctx.fillRect(x + 1, y + 1, bw - 2, 10);
    ctx.fillStyle = '#090d16';
    ctx.font = '800 6.5px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ZTM BILET', x + bw * 0.5, y + 8.5);

    // Czas ważności
    ctx.fillStyle = prod.col3;
    ctx.font = '800 10px "Space Grotesk", monospace';
    ctx.fillText(prod.id === 'ticket_90' ? '90 MIN' : '20 MIN', x + bw * 0.5, y + 23);

    // Pasek magnetyczny na dole
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x + 4, y + bh - 6, bw - 8, 3);
  }

  function drawLighter(ctx, prod, w, h) {
    const bw = Math.min(w * 0.42, 20);
    const bh = Math.min(h * 0.84, 44);
    const x = (w - bw) * 0.5;
    const y = h - bh - 3;

    // Półprzezroczysty korpus z gazem
    const g = ctx.createLinearGradient(x, y + 12, x + bw, y + 12);
    g.addColorStop(0, prod.col1);
    g.addColorStop(0.55, '#f87171');
    g.addColorStop(1, prod.col3);
    ctx.fillStyle = g;
    roundedRect(ctx, x, y + 12, bw, bh - 12, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.2; ctx.stroke();

    // Poziom gazu wewnątrz
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x + 2, y + 15, bw - 4, 8);

    // Metalowa osłona płomienia + kółko krzesiwa + czerwony przycisk
    ctx.fillStyle = '#cbd5e1';
    roundedRect(ctx, x + 1, y + 1, bw * 0.58, 12, 2);
    ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1; ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.beginPath(); ctx.arc(x + bw * 0.68, y + 5, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(x + bw * 0.58, y + 7, bw * 0.40, 5);
  }

  function drawCigPack(ctx, prod, w, h, isSlim = false) {
    const bw = isSlim ? Math.min(w * 0.48, 28) : Math.min(w * 0.62, 36);
    const bh = Math.min(h * 0.90, 46);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;

    // Biała baza pudełka
    ctx.fillStyle = prod.col2;
    roundedRect(ctx, x, y, bw, bh, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)'; ctx.lineWidth = 1.3; ctx.stroke();

    // Górna klapka koloru marki (charakterystyczny trójkąt / trapez paczki fajek)
    ctx.fillStyle = prod.col1;
    ctx.beginPath();
    ctx.moveTo(x + 1, y + 1);
    ctx.lineTo(x + bw - 1, y + 1);
    ctx.lineTo(x + bw - 1, y + bh * 0.42);
    ctx.lineTo(x + bw * 0.5, y + bh * 0.30);
    ctx.lineTo(x + 1, y + bh * 0.42);
    ctx.closePath();
    ctx.fill();

    // Linia otwierania klapki flip-top
    ctx.strokeStyle = 'rgba(0,0,0,0.42)'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(x + 1, y + bh * 0.30); ctx.lineTo(x + bw - 1, y + bh * 0.30); ctx.stroke();

    // Złoty akcent i skrót wariantu
    ctx.fillStyle = '#fde047';
    ctx.fillRect(x + 3, y + bh * 0.44, bw - 6, 2);

    if (prod.id === 'cig_green') {
      // Kółeczko „KLIK” dla zielonych!
      ctx.fillStyle = '#22c55e';
      ctx.beginPath(); ctx.arc(x + bw * 0.5, y + bh * 0.20, 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.stroke();
    } else if (isSlim) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 6px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SLIM', x + bw * 0.5, y + bh * 0.22);
    }

    // Ramka ostrzeżenia zdrowotnego u dołu (autentyczny detal!)
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + 2.5, y + bh * 0.56, bw - 5, bh * 0.36);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x + 4, y + bh * 0.60, bw - 8, 2);
    ctx.fillRect(x + 4, y + bh * 0.70, bw - 10, 2);
    ctx.fillRect(x + 4, y + bh * 0.80, bw - 12, 2);

    // Folia celofanowa (pionowy blik)
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(x + 2.5, y + 2, 3, bh - 4);
  }

  function drawVape(ctx, prod, w, h) {
    const bw = Math.min(w * 0.34, 18);
    const bh = Math.min(h * 0.90, 46);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;

    // Ustnik u góry
    ctx.fillStyle = '#1e293b';
    roundedRect(ctx, x + bw * 0.22, y, bw * 0.56, 8, 2);
    ctx.fill();

    // Metaliczny gradientowy korpus jednorazówki
    const g = ctx.createLinearGradient(x, y + 6, x + bw, y + bh);
    g.addColorStop(0, prod.col2);
    g.addColorStop(0.45, prod.col1);
    g.addColorStop(1, prod.col3);
    ctx.fillStyle = g;
    roundedRect(ctx, x, y + 6, bw, bh - 6, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.58)'; ctx.lineWidth = 1.2; ctx.stroke();

    // Biały połysk boczny + dioda LED na spodzie
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fillRect(x + 2.5, y + 10, 2.6, bh - 18);

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(x + bw * 0.5, y + bh - 5, 2.2, 0, Math.PI * 2); ctx.fill();
  }

  function drawLiquid(ctx, prod, w, h) {
    const bw = Math.min(w * 0.44, 22);
    const bh = Math.min(h * 0.84, 42);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;

    // Stożkowa nakrętka zakraplacza
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(x + bw * 0.30, y + 11);
    ctx.lineTo(x + bw * 0.42, y);
    ctx.lineTo(x + bw * 0.58, y);
    ctx.lineTo(x + bw * 0.70, y + 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = prod.col1;
    ctx.fillRect(x + bw * 0.22, y + 9, bw * 0.56, 4);

    // Buteleczka 10ml
    ctx.fillStyle = prod.col3;
    roundedRect(ctx, x, y + 13, bw, bh - 13, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.2; ctx.stroke();

    // Kolorowa etykieta ze smakiem
    ctx.fillStyle = prod.col2;
    ctx.fillRect(x + 1.5, y + 18, bw - 3, bh - 23);
    ctx.fillStyle = prod.col1;
    ctx.fillRect(x + 1.5, y + 18, bw - 3, 7);

    // Kropelka na etykiecie
    ctx.fillStyle = prod.col1;
    ctx.beginPath();
    ctx.moveTo(x + bw * 0.5, y + 27);
    ctx.quadraticCurveTo(x + bw * 0.72, y + 34, x + bw * 0.5, y + 36);
    ctx.quadraticCurveTo(x + bw * 0.28, y + 34, x + bw * 0.5, y + 27);
    ctx.fill();
  }

  function drawMalpka(ctx, prod, w, h) {
    // Ikoniczna spłaszczona „setka” 100ml z wyraźną zakrętką i etykietą smaku
    const bw = Math.min(w * 0.56, 34);
    const bh = Math.min(h * 0.90, 74);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;
    const neckW = bw * 0.36;
    const neckX = x + (bw - neckW) * 0.5;

    // Metalowa zakrętka w kolorze smaku
    ctx.fillStyle = prod.col2;
    roundedRect(ctx, neckX - 1, y, neckW + 2, 11, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.1; ctx.stroke();

    // Szklana butelka (szyjka + ramiona + korpus)
    ctx.beginPath();
    ctx.moveTo(neckX, y + 11);
    ctx.lineTo(neckX, y + 19);
    ctx.quadraticCurveTo(x, y + 23, x, y + 32);
    ctx.lineTo(x, y + bh - 4);
    ctx.quadraticCurveTo(x, y + bh, x + 4, y + bh);
    ctx.lineTo(x + bw - 4, y + bh);
    ctx.quadraticCurveTo(x + bw, y + bh, x + bw, y + bh - 4);
    ctx.lineTo(x + bw, y + 32);
    ctx.quadraticCurveTo(x + bw, y + 23, neckX + neckW, y + 19);
    ctx.lineTo(neckX + neckW, y + 11);
    ctx.closePath();

    // Płyn w środku (Czysta jest przejrzysta błękitnawa, smakowe mają mocny kolor)
    const liqG = ctx.createLinearGradient(x, y + 20, x + bw, y + bh);
    liqG.addColorStop(0, prod.col1);
    liqG.addColorStop(0.7, prod.col2);
    liqG.addColorStop(1, prod.col3);
    ctx.fillStyle = liqG;
    ctx.fill();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)'; ctx.lineWidth = 1.4; ctx.stroke();

    // Etykieta na środku małpki
    const ey = y + 34;
    const eh = Math.max(22, bh * 0.36);
    ctx.fillStyle = '#fffbeb';
    roundedRect(ctx, x + 3, ey, bw - 6, eh, 2);
    ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.1; ctx.stroke();

    // Kolorowy pas smaku + napis 100ml
    ctx.fillStyle = prod.col3;
    ctx.fillRect(x + 3.5, ey + 1, bw - 7, 7);
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 6.5px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(prod.shortName.slice(0, 7).toUpperCase(), x + bw * 0.5, ey + 16);
    ctx.fillStyle = prod.col3;
    ctx.font = '700 6px monospace';
    ctx.fillText('100ml', x + bw * 0.5, ey + eh - 3);

    // Szklany pionowy refleks
    ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.fillRect(x + 3, y + 27, 3.2, bh - 33);
  }

  function drawCan(ctx, prod, w, h) {
    const bw = Math.min(w * 0.54, 34);
    const bh = Math.min(h * 0.86, 68);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;

    // Aluminiowe fazowane wieczko
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(x + 3, y); ctx.lineTo(x + bw - 3, y);
    ctx.lineTo(x + bw, y + 6); ctx.lineTo(x, y + 6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.stroke();

    // Cylinder puszki z metalicznym gradientem
    const g = ctx.createLinearGradient(x, y, x + bw, y);
    g.addColorStop(0, prod.col3);
    g.addColorStop(0.28, prod.col1);
    g.addColorStop(0.52, prod.col1);
    g.addColorStop(0.76, prod.col2);
    g.addColorStop(1, prod.col3);
    ctx.fillStyle = g;
    ctx.fillRect(x, y + 6, bw, bh - 10);
    ctx.strokeStyle = 'rgba(0,0,0,0.52)'; ctx.lineWidth = 1.2;
    ctx.strokeRect(x, y + 6, bw, bh - 10);

    // Dolny aluminiowy rant
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(x + 1, y + bh - 4, bw - 2, 4);

    // Grafika na puszce: błyskawica dla energetyków / biała wstęga dla Coli
    if (prod.id.indexOf('energy') === 0) {
      ctx.fillStyle = prod.col2;
      const cx = x + bw * 0.5;
      const cy = y + bh * 0.5;
      ctx.beginPath();
      ctx.moveTo(cx + 3, cy - 14); ctx.lineTo(cx - 7, cy + 1);
      ctx.lineTo(cx, cy + 1); ctx.lineTo(cx - 3, cy + 15);
      ctx.lineTo(cx + 7, cy - 1); ctx.lineTo(cx, cy - 1);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.strokeStyle = prod.col2; ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(x + 2, y + bh * 0.62);
      ctx.quadraticCurveTo(x + bw * 0.5, y + bh * 0.36, x + bw - 2, y + bh * 0.48);
      ctx.stroke();
    }

    // Kropelki zimnej rosy na puszce
    ctx.fillStyle = 'rgba(224, 242, 254, 0.65)';
    ctx.beginPath();
    ctx.arc(x + 7, y + 20, 1.4, 0, Math.PI * 2);
    ctx.arc(x + bw - 7, y + 36, 1.6, 0, Math.PI * 2);
    ctx.arc(x + 9, y + 48, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBottle(ctx, prod, w, h) {
    const bw = Math.min(w * 0.52, 34);
    const bh = Math.min(h * 0.92, 82);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;
    const capW = bw * 0.38;
    const capX = x + (bw - capW) * 0.5;

    // Zakrętka
    ctx.fillStyle = prod.col3;
    roundedRect(ctx, capX, y, capW, 9, 2); ctx.fill();

    // Profil butelki PET
    ctx.beginPath();
    ctx.moveTo(capX + 1, y + 9);
    ctx.quadraticCurveTo(x, y + 20, x, y + 30);
    ctx.lineTo(x + 2, y + bh * 0.56);
    ctx.lineTo(x, y + bh * 0.66);
    ctx.lineTo(x, y + bh - 4);
    ctx.quadraticCurveTo(x, y + bh, x + 5, y + bh);
    ctx.lineTo(x + bw - 5, y + bh);
    ctx.quadraticCurveTo(x + bw, y + bh, x + bw, y + bh - 4);
    ctx.lineTo(x + bw, y + bh * 0.66);
    ctx.lineTo(x + bw - 2, y + bh * 0.56);
    ctx.lineTo(x + bw, y + 30);
    ctx.quadraticCurveTo(x + bw, y + 20, capX + capW - 1, y + 9);
    ctx.closePath();

    const bg = ctx.createLinearGradient(x, y + 12, x + bw, y + bh);
    bg.addColorStop(0, prod.col2);
    bg.addColorStop(0.5, prod.col1);
    bg.addColorStop(1, prod.col3);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.58)'; ctx.lineWidth = 1.3; ctx.stroke();

    // Etykieta owinięta w talii butelki
    ctx.fillStyle = prod.col2;
    ctx.fillRect(x + 1, y + bh * 0.42, bw - 2, bh * 0.24);
    ctx.fillStyle = prod.col3;
    ctx.font = '800 6.5px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(prod.id === 'drink_juice' ? 'SOK 100%' : 'WODA', x + bw * 0.5, y + bh * 0.57);

    // Biały połysk tworzywa
    ctx.fillStyle = 'rgba(255,255,255,0.40)';
    ctx.fillRect(x + 4, y + 24, 3, bh - 32);
  }

  function drawCoffee(ctx, prod, w, h, time) {
    const topW = Math.min(w * 0.66, 44);
    const botW = topW * 0.72;
    const bh = Math.min(h * 0.80, 62);
    const cx = w * 0.5;
    const y = h - bh - 2;

    // Subtelna para nad kubkiem
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.45)';
    ctx.lineWidth = 1.5;
    for (let s = -1; s <= 1; s += 2) {
      const wave = Math.sin((time || 0) * 3.2 + s) * 3;
      ctx.beginPath();
      ctx.moveTo(cx + s * 6, y - 2);
      ctx.quadraticCurveTo(cx + s * 6 + wave, y - 9, cx + s * 6 - wave, y - 16);
      ctx.stroke();
    }

    // Papierowy kubek stożkowy
    ctx.fillStyle = prod.col2;
    ctx.beginPath();
    ctx.moveTo(cx - topW * 0.5, y + 9);
    ctx.lineTo(cx + topW * 0.5, y + 9);
    ctx.lineTo(cx + botW * 0.5, y + bh);
    ctx.lineTo(cx - botW * 0.5, y + bh);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#451a03'; ctx.lineWidth = 1.3; ctx.stroke();

    // Tekturowa opaska termiczna
    ctx.fillStyle = prod.col1;
    ctx.beginPath();
    ctx.moveTo(cx - topW * 0.45, y + bh * 0.34);
    ctx.lineTo(cx + topW * 0.45, y + bh * 0.34);
    ctx.lineTo(cx + topW * 0.39, y + bh * 0.72);
    ctx.lineTo(cx - topW * 0.39, y + bh * 0.72);
    ctx.closePath();
    ctx.fill();

    // Ziarenko kawy na opasce
    ctx.fillStyle = prod.col2;
    ctx.beginPath(); ctx.ellipse(cx, y + bh * 0.53, 5, 3.5, -0.4, 0, Math.PI * 2); ctx.fill();

    // Plastikowa pokrywka z dzióbkiem
    ctx.fillStyle = prod.id === 'coffee_black' ? '#18181b' : '#f8fafc';
    roundedRect(ctx, cx - topW * 0.54, y + 3, topW * 1.08, 7, 2); ctx.fill();
    roundedRect(ctx, cx - topW * 0.44, y, topW * 0.88, 5, 2); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1; ctx.stroke();
  }

  function drawNewspaper(ctx, prod, w, h) {
    const bw = Math.min(w * 0.84, 96);
    const bh = Math.min(h * 0.90, 74);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;

    // Papier gazetowy
    ctx.fillStyle = '#e5e7eb';
    roundedRect(ctx, x, y, bw, bh, 2); ctx.fill();
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.4; ctx.stroke();

    // Czerwony tytuł dziennika
    ctx.fillStyle = prod.col3;
    ctx.fillRect(x + 4, y + 4, bw - 8, 13);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 8px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DZIENNIK MECEPY', x + bw * 0.5, y + 13.5);

    // Mini zdjęcie + szpalty tekstu
    ctx.fillStyle = '#64748b';
    ctx.fillRect(x + 5, y + 21, bw * 0.42, bh * 0.36);
    ctx.fillStyle = '#334155';
    for (let ly = y + 22; ly < y + bh - 6; ly += 6) {
      const startX = ly < y + 21 + bh * 0.36 ? (x + 9 + bw * 0.42) : (x + 5);
      ctx.fillRect(startX, ly, x + bw - 5 - startX, 2.2);
    }
  }

  function drawMagazine(ctx, prod, w, h) {
    const bw = Math.min(w * 0.78, 84);
    const bh = Math.min(h * 0.90, 76);
    const x = (w - bw) * 0.5;
    const y = h - bh - 2;

    ctx.fillStyle = prod.col1;
    roundedRect(ctx, x, y, bw, bh, 3); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.5; ctx.stroke();

    // Nagłówek okładki
    ctx.fillStyle = prod.col2;
    ctx.fillRect(x + 3, y + 4, bw - 6, 13);
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 8px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(prod.id === 'crossword' ? 'KRZYŻÓWKI' : 'MOTO RETRO', x + bw * 0.5, y + 13.5);

    if (prod.id === 'crossword') {
      // Prawdziwa kratka krzyżówki panoramicznej!
      const gx = x + 10;
      const gy = y + 22;
      const cell = Math.min(10, (bw - 20) / 5);
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 5; c++) {
          const isBlack = (r + c) % 4 === 1;
          ctx.fillStyle = isBlack ? '#0f172a' : '#ffffff';
          ctx.fillRect(gx + c * cell, gy + r * cell, cell - 1, cell - 1);
        }
      }
    } else {
      // Stylizowana okładka magazynu motoryzacyjnego
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x + 6, y + 22, bw - 12, bh - 34);
      ctx.fillStyle = '#ef4444';
      roundedRect(ctx, x + 14, y + 36, bw - 28, 16, 4); ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(x + 22, y + 52, 5, 0, Math.PI * 2);
      ctx.arc(x + bw - 22, y + 52, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Błysk kredowej okładki
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x + 2, y + 2, 5, bh - 4);
  }

  function drawScratch(ctx, prod, w, h) {
    const bw = Math.min(w * 0.82, 108);
    const bh = Math.min(h * 0.84, 52);
    const x = (w - bw) * 0.5;
    const y = h - bh - 3;

    const g = ctx.createLinearGradient(x, y, x + bw, y + bh);
    g.addColorStop(0, prod.col2);
    g.addColorStop(0.45, prod.col1);
    g.addColorStop(1, prod.col3);
    ctx.fillStyle = g;
    roundedRect(ctx, x, y, bw, bh, 4); ctx.fill();
    ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.6; ctx.stroke();

    // Tytuł i nominał losu
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 8px "Space Grotesk", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(prod.id === 'scratch_10' ? 'ZŁOTY LOS' : 'SZCZĘŚLIWY', x + 6, y + 13);

    ctx.fillStyle = '#090d16';
    roundedRect(ctx, x + bw - 28, y + 4, 23, 13, 3); ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.font = '800 8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(prod.id === 'scratch_10' ? '10 zł' : '5 zł', x + bw - 16.5, y + 13);

    // 3 metaliczne srebrne pola do zdrapania!
    const boxW = (bw - 20) / 3;
    for (let i = 0; i < 3; i++) {
      const bx = x + 6 + i * (boxW + 4);
      const by = y + 22;
      const sg = ctx.createLinearGradient(bx, by, bx + boxW, by + 22);
      sg.addColorStop(0, '#94a3b8'); sg.addColorStop(0.5, '#f1f5f9'); sg.addColorStop(1, '#64748b');
      ctx.fillStyle = sg;
      roundedRect(ctx, bx, by, boxW, 22, 3); ctx.fill();
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.font = '800 10px "Space Grotesk", sans-serif';
      ctx.fillText('?', bx + boxW * 0.5, by + 15);
    }
  }

  function drawBatteries(ctx, prod, w, h) {
    const bw = Math.min(w * 0.74, 72);
    const bh = Math.min(h * 0.86, 52);
    const x = (w - bw) * 0.5;
    const y = h - bh - 3;

    // Kartonik blistra
    ctx.fillStyle = '#fef9c3';
    roundedRect(ctx, x, y, bw, bh, 4); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = '#18181b';
    ctx.fillRect(x + 2, y + 2, bw - 4, 11);
    ctx.fillStyle = '#fde047';
    ctx.font = '800 7.5px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('AA × 4 POWER', x + bw * 0.5, y + 10);

    // 4 ogniwa AA obok siebie
    const cw = (bw - 18) / 4;
    for (let i = 0; i < 4; i++) {
      const bx = x + 6 + i * (cw + 2);
      const by = y + 18;
      // Biegun dodatni
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(bx + cw * 0.25, by - 2.5, cw * 0.5, 2.5);
      // Złota góra + czarny dół ogniwa
      ctx.fillStyle = prod.col1;
      ctx.fillRect(bx, by, cw, 11);
      ctx.fillStyle = prod.col2;
      ctx.fillRect(bx, by + 11, cw, bh - 34);
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.8;
      ctx.strokeRect(bx, by, cw, bh - 23);
    }
  }

  function drawPen(ctx, prod, w, h) {
    ctx.save();
    ctx.translate(w * 0.5, h * 0.52);
    ctx.rotate(-0.42);
    const len = Math.min(Math.max(w, h) * 0.78, 64);

    // Korpus długopisu
    ctx.fillStyle = prod.col1;
    roundedRect(ctx, -len * 0.45, -4, len * 0.78, 8, 3); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1; ctx.stroke();

    // Metalowy stożek i kulka
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(len * 0.33, -3.5); ctx.lineTo(len * 0.50, 0); ctx.lineTo(len * 0.33, 3.5);
    ctx.closePath(); ctx.fill();

    // Klips + przycisk
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-len * 0.48, -2.5, 5, 5);
    ctx.fillRect(-len * 0.38, -6.5, len * 0.32, 2.5);
    ctx.restore();
  }

  function drawTissues(ctx, prod, w, h) {
    const bw = Math.min(w * 0.78, 72);
    const bh = Math.min(h * 0.68, 38);
    const x = (w - bw) * 0.5;
    const y = h - bh - 4;

    // Wystająca biała chusteczka u góry
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x + bw * 0.32, y + 6);
    ctx.quadraticCurveTo(x + bw * 0.45, y - 9, x + bw * 0.54, y - 5);
    ctx.quadraticCurveTo(x + bw * 0.66, y - 10, x + bw * 0.70, y + 6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1; ctx.stroke();

    // Miękkie opakowanie chusteczek
    const g = ctx.createLinearGradient(x, y, x, y + bh);
    g.addColorStop(0, '#7dd3fc');
    g.addColorStop(0.5, prod.col1);
    g.addColorStop(1, prod.col3);
    ctx.fillStyle = g;
    roundedRect(ctx, x, y + 4, bw, bh - 4, 7); ctx.fill();
    ctx.strokeStyle = prod.col3; ctx.lineWidth = 1.3; ctx.stroke();

    // Białe owalne okienko
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath(); ctx.ellipse(x + bw * 0.5, y + bh * 0.56, bw * 0.30, bh * 0.22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = prod.col3;
    ctx.font = '800 6.5px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SOFT ×10', x + bw * 0.5, y + bh * 0.63);
  }

  /**
   * Główna funkcja rysująca dowolny produkt w zadanym prostokącie (x, y, w, h).
   * Wywoływana przez gra-kiosk-grafika.js na półkach, na tacce i podczas Drag & Drop.
   */
  function drawProductSprite(ctx, prod, x, y, w, h, opts = {}) {
    if (!ctx || !prod) return;
    const time = Number(opts.time) || 0;

    ctx.save();
    ctx.translate(x, y);

    const customFn = customRenderers.get(prod.shape);
    if (customFn) {
      customFn(ctx, prod, w, h, opts);
      ctx.restore();
      return;
    }

    switch (prod.shape) {
      case 'gum':       drawGum(ctx, prod, w, h); break;
      case 'bar':       drawBar(ctx, prod, w, h); break;
      case 'ticket':    drawTicket(ctx, prod, w, h); break;
      case 'lighter':   drawLighter(ctx, prod, w, h); break;
      case 'cig':       drawCigPack(ctx, prod, w, h, false); break;
      case 'cig_slim':  drawCigPack(ctx, prod, w, h, true); break;
      case 'vape':      drawVape(ctx, prod, w, h); break;
      case 'liquid':    drawLiquid(ctx, prod, w, h); break;
      case 'malpka':    drawMalpka(ctx, prod, w, h); break;
      case 'can':       drawCan(ctx, prod, w, h); break;
      case 'bottle':    drawBottle(ctx, prod, w, h); break;
      case 'coffee':    drawCoffee(ctx, prod, w, h, time); break;
      case 'newspaper': drawNewspaper(ctx, prod, w, h); break;
      case 'magazine':  drawMagazine(ctx, prod, w, h); break;
      case 'scratch':   drawScratch(ctx, prod, w, h); break;
      case 'batteries': drawBatteries(ctx, prod, w, h); break;
      case 'pen':       drawPen(ctx, prod, w, h); break;
      case 'tissues':   drawTissues(ctx, prod, w, h); break;
      default: {
        ctx.fillStyle = prod.col1 || '#64748b';
        roundedRect(ctx, 4, 4, w - 8, h - 8, 4); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
        break;
      }
    }

    ctx.restore();
  }

  // =========================================================================
  // 3. CENÓWKI PÓŁKOWE (W TYM OZNACZENIA 18+, LICZNIK SZTUK I TOOLTIP NAZWY)
  // =========================================================================
  function drawPriceTag(ctx, prod, r, stock, showPriceTags, opts = {}) {
    const dane = D();
    const isHovered = Boolean(opts.hovered);
    const tagH = 14;
    const tagY = r.y + r.h - 2;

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

      // Plastikowa etykieta cenowa (żółta 18+, biała standard)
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

      // Licznik sztuk w prawym górnym rogu slotu
      ctx.fillStyle = stock <= 2 ? 'rgba(220, 38, 38, 0.92)' : 'rgba(15, 23, 42, 0.74)';
      roundedRect(ctx, r.x + r.w - 20, r.y + 2, 18, 12, 3);
      ctx.fill();
      ctx.fillStyle = stock <= 2 ? '#fef08a' : '#e2e8f0';
      ctx.font = '700 7.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(stock), r.x + r.w - 11, r.y + 10.5);
      ctx.restore();
    }

    // Czytelna etykieta nazwy produktu przy najechaniu kursorem (pomaga rozróżniać podobne paczki!)
    if (isHovered) {
      ctx.save();
      const label = `${prod.name} · ${dane.formatPln(prod.priceGr)}`;
      ctx.font = '700 9.5px Inter, sans-serif';
      const tw = ctx.measureText(label).width;
      const bw = tw + 14;
      const bx = clamp(r.x + (r.w - bw) * 0.5, 8, 2400 - bw - 8);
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
  function getProductThumbnail(prodId, w = 48, h = 48) {
    const key = `${prodId}_${w}x${h}`;
    if (thumbCache.has(key)) return thumbCache.get(key);
    const prod = getProductById(prodId);
    if (!prod) return '';

    const c = document.createElement('canvas');
    const dpr = 2;
    c.width = w * dpr;
    c.height = h * dpr;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    drawProductSprite(g, prod, 2, 2, w - 4, h - 4, { time: 0 });

    const url = c.toDataURL('image/png');
    thumbCache.set(key, url);
    return url;
  }

  /* -------------------------------------------------------------------------
     SZABLON ROZBUDOWY — Jak dodać własny produkt z własną cenówką:
       window.KioskProdukty.registerCustomProduct({
         id: 'chips_paprika',
         name: 'Chipsy Paprykowe',
         shortName: 'Chipsy',
         cat: 'slodycze',
         zone: 'right',
         priceGr: 699,       // 6,99 zł
         packSize: 6,
         packCostGr: 2500,   // 25,00 zł w hurtowni
         age18: false,
         shape: 'bar',       // albo własny shape przez registerCustomRenderer()
         col1: '#ea580c', col2: '#fef08a', col3: '#7c2d12',
         customSlotRect: { x: 1840, y: 394, w: 96, h: 112 }
       });
     ------------------------------------------------------------------------- */

  window.KioskProdukty = Object.freeze({
    getAllProducts,
    getProductById,
    registerCustomProduct,
    registerCustomRenderer,
    getCustomSlotRect,
    drawProductSprite,
    drawPriceTag,
    getProductThumbnail
  });
})();
