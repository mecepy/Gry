/* ==========================================================================
   MECEPY GRY — Średniowieczna Kolonia Króla: Moduł Grafiki (v10.2 ULTRA)
   Plik: gra-kolonia-grafika.js (Etap 5/9 + 6/9 v10.2 — 3 Poziomy Grafiki:
   Low / Medium / Maksymalna Ultra DPR 4 z pełnym reliefem terenu, słojami
   drewna, pęknięciami i dymem uszkodzeń, wiórami w Tartaku, stadami ptaków,
   łuną przed falą, efektami Burn/Poison, aurą buffów, 21 Budowlami, 19 Klasami,
   47 Wrogami T1-T4, 13 Skórkami [z DLC] i rozszerzoną Minimapa 2D)
   Wykorzystuje GameEngine v2.0: Canvas (createOffscreen, drawRoundedRect,
   drawBar), Camera, Lighting2D, Particles, Math2D.
   Zero emoji · 100% Canvas 2D + wektorowe SVG UI
   Eksport globalny: window.KoloniaGrafika
   ========================================================================== */
(function () {
  'use strict';

  const TILE_SIZE = 24;

  const QUALITY_LEVELS = Object.freeze([
    {
      id: 'low',
      label: 'Słaba',
      desc: 'Płaskie tekstury (DPR 1), brak oświetlenia 2D, ptaków i cieni — maksymalna płynność.'
    },
    {
      id: 'medium',
      label: 'Średnia',
      desc: 'Zbalansowana grafika HD (DPR 3), oświetlenie 2D, uszkodzenia budowli i klasyczna paralaksa.'
    },
    {
      id: 'ultra',
      label: 'Maksymalna Ultra',
      desc: '4K-DPR4: pełny relief skał i słojów drewna, god rays, 3 warstwy gór, ptaki, AO jaskiń, stalaktyty, kaustyka wody, wióry Tartaku, dym/pęknięcia, rim-light, bloom i atmosfera.'
    }
  ]);

  let currentQuality = 'medium';

  function normalizeQuality(q) {
    if (q === 'low' || q === 'medium' || q === 'ultra') return q;
    return 'medium';
  }

  function setQuality(q) {
    currentQuality = normalizeQuality(q);
    return currentQuality;
  }

  function getQuality() {
    return currentQuality;
  }

  const TILES = Object.freeze({
    AIR:         0,
    GRASS:       1,
    DIRT:        2,
    STONE:       3,
    ORE_IRON:    4,
    ORE_GOLD:    5,
    WATER:       6,
    BEDROCK:     7,
    CLAY:        8,
    ORE_COAL:    9,
    GRANITE:     10,
    ORE_COPPER:  11,
    ORE_CRYSTAL: 12,
    MOSSY_STONE: 13,
    GRAVEL:      14
  });

  const FOG = Object.freeze({
    HIDDEN:   0,
    EXPLORED: 1,
    VISIBLE:  2
  });

  // =========================================================================
  // 0. KATALOG 13 SKÓREK POSTACI (10 KAMPANIJNYCH + 3 SKÓRKI DLC)
  // =========================================================================
  const UNIT_SKINS = Object.freeze([
    {
      id: 'default', name: 'Klasyczna', unlockWave: 1, accent: '#93c5fd',
      desc: 'Domyślny, tradycyjny strój i barwy danej klasy.'
    },
    {
      id: 'forest', name: 'Leśny Zwiad', unlockWave: 1, accent: '#4ade80',
      tunic: '#166534', tunicHi: '#22c55e', trim: '#bef264', hat: '#365314',
      cape: '#14532d', shoulder: '#713f12', belt: '#451a03', plume: '#86efac',
      desc: 'Ciemnozielone tuniki, skórzane naramienniki i płaszcz leśnych zwiadowców.'
    },
    {
      id: 'iron_guard', name: 'Żelazna Straż', unlockWave: 2, accent: '#38bdf8',
      tunic: '#1e3a5f', tunicHi: '#2563eb', trim: '#e2e8f0', hat: '#475569',
      cape: '#0f172a', shoulder: '#94a3b8', belt: '#1e293b', plume: '#38bdf8',
      desc: 'Hartowana stal, granatowe barwy garnizonu i masywne srebrne naramienniki.'
    },
    {
      id: 'crimson', name: 'Karmazynowy Zakon', unlockWave: 3, accent: '#f87171',
      tunic: '#881337', tunicHi: '#be123c', trim: '#fbbf24', hat: '#450a0a',
      cape: '#7f1d1d', shoulder: '#cbd5e1', belt: '#451a03', plume: '#fda4af',
      desc: 'Szkarłatny pancerz rycerski ze złotym wykończeniem i karmazynową peleryną.'
    },
    {
      id: 'frost', name: 'Mroźna Północ', unlockWave: 5, accent: '#7dd3fc',
      tunic: '#0c4a6e', tunicHi: '#0284c7', trim: '#e0f2fe', hat: '#cbd5e1',
      cape: '#bae6fd', shoulder: '#e2e8f0', belt: '#334155', plume: '#e0f2fe',
      glow: 'rgba(125, 211, 252, 0.34)',
      desc: 'Białe futra, lodowy błękit zbroi i chłodna poświata wojowników północy.'
    },
    {
      id: 'desert', name: 'Złota Pustynia', unlockWave: 7, accent: '#fbbf24',
      tunic: '#92400e', tunicHi: '#d97706', trim: '#2dd4bf', hat: '#fef3c7',
      cape: '#0f766e', shoulder: '#f59e0b', belt: '#78350f', plume: '#5eead4',
      desc: 'Piaskowo-turkusowe szaty z mosiężnymi naramiennikami gwardii południa.'
    },
    {
      id: 'ember', name: 'Kuźnia Płomieni', unlockWave: 10, accent: '#fb923c',
      tunic: '#27272a', tunicHi: '#451a03', trim: '#f97316', hat: '#18181b',
      cape: '#9a3412', shoulder: '#ea580c', belt: '#7c2d12', plume: '#fde047',
      glow: 'rgba(249, 115, 22, 0.36)',
      desc: 'Obsydianowy pancerz kuty w żarze z płomiennym pióropuszem.'
    },
    {
      id: 'royal_gold', name: 'Królewska Gwardia', unlockWave: 14, accent: '#fde047',
      tunic: '#b45309', tunicHi: '#eab308', trim: '#fef08a', hat: '#facc15',
      cape: '#991b1b', shoulder: '#fde047', belt: '#78350f', plume: '#ffffff',
      glow: 'rgba(253, 224, 71, 0.36)',
      desc: 'Pozłacana zbroja płytowa i królewski szkarłatny płaszcz elity dworu.'
    },
    {
      id: 'shadow', name: 'Straż Cienia', unlockWave: 19, accent: '#c084fc',
      tunic: '#111827', tunicHi: '#1f2937', trim: '#a855f7', hat: '#090d16',
      cape: '#3b0764', shoulder: '#4c1d95', belt: '#1e1b4b', plume: '#d8b4fe',
      glow: 'rgba(168, 85, 247, 0.34)',
      desc: 'Matowa czerń i ametystowe runy nocnych strażników warowni.'
    },
    {
      id: 'celestial', name: 'Niebiański Czempion', unlockWave: 24, accent: '#fef08a',
      tunic: '#e2e8f0', tunicHi: '#f8fafc', trim: '#fbbf24', hat: '#f8fafc',
      cape: '#38bdf8', shoulder: '#fef08a', belt: '#d97706', plume: '#7dd3fc',
      glow: 'rgba(254, 240, 138, 0.44)',
      desc: 'Perłowa biel, jasne złoto i błękitna aura najpotężniejszych obrońców.'
    },
    {
      id: 'sapper_guild', name: 'Cech Saperów', unlockWave: 1, dlcKey: 'game_saper_master', accent: '#fb923c',
      tunic: '#3f3f46', tunicHi: '#52525b', trim: '#fb923c', hat: '#27272a',
      cape: '#7c2d12', shoulder: '#f97316', belt: '#18181b', plume: '#fde047',
      glow: 'rgba(251, 146, 60, 0.34)',
      desc: 'Dodatek z Sapera: grafitowy strój ognioodporny z pomarańczowymi pasami i mosiężnymi goglami.'
    },
    {
      id: 'iron_order', name: 'Zakon Muru', unlockWave: 1, dlcKey: 'rank_tier_4', accent: '#38bdf8',
      tunic: '#0f172a', tunicHi: '#334155', trim: '#38bdf8', hat: '#1e293b',
      cape: '#020617', shoulder: '#7dd3fc', belt: '#0ea5e9', plume: '#bae6fd',
      glow: 'rgba(56, 189, 248, 0.38)',
      desc: 'Dodatek Platyna I+: ciemna stal płytowa Zakonu Żelaznego Muru z błękitnym połyskiem.'
    },
    {
      id: 'card_noble', name: 'Heraldyka Dworu', unlockWave: 1, dlcKey: 'game_pasjans_master', accent: '#c084fc',
      tunic: '#581c87', tunicHi: '#7e22ce', trim: '#fde047', hat: '#3b0764',
      cape: '#991b1b', shoulder: '#fef08a', belt: '#78350f', plume: '#f5d0fe',
      glow: 'rgba(192, 132, 252, 0.36)',
      desc: 'Dodatek z Pasjansa: purpurowo-szkarłatny strój szlachty dworskiej ze złotym haftem.'
    }
  ]);

  const UNIT_SKIN_MAP = new Map(UNIT_SKINS.map((s) => [s.id, s]));

  function eng() { return window.GameEngine || null; }
  function clamp(v, lo, hi) {
    const m = eng() && eng().Math2D;
    if (m) return m.clamp(v, lo, hi);
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function hash2D(x, y) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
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
        bg: 'rgba(9, 13, 22, 0.90)',
        fill: fillColor,
        border: 'rgba(255,255,255,0.24)',
        radius: 2
      });
      return;
    }
    ctx.fillStyle = 'rgba(9, 13, 22, 0.90)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fillColor;
    ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * clamp(ratio, 0, 1)), Math.max(1, h - 2));
  }

  // =========================================================================
  // 1. WEKTOROWE IKONY SVG DO HUD, AUTOPILOTA, WETERANÓW I KRONIKI (ZERO EMOJI)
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
    shovel:   '<path d="M14.5 4.5l5 5-2 2-5-5 2-2Z" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M15 9L7 17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M4.5 14.5l5 5-3.2 1.2a1.8 1.8 0 0 1-2.3-2.3l.5-3.9Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
    rotate:   '<polyline points="20 4 20 10 14 10" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M18.8 14.5A7.5 7.5 0 1 1 17 7.3L20 10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    trash:    '<polyline points="4 6 20 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M7 6l1 13h8l1-13M10 6V4h4v2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    wrench:   '<path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.9L4 17l3 3 4.8-4.8a4.5 4.5 0 0 0 5.9-5.9l-2.4 2.4-3-3 2.4-2.4Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    save:     '<path d="M5 4h11l3 3v13H5V4Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><rect x="8" y="4" width="7" height="5" stroke="currentColor" stroke-width="1.5"/><rect x="8" y="13" width="8" height="7" stroke="currentColor" stroke-width="1.5"/>',
    upload:   '<path d="M12 16V4m0 0l-4 4m4-4l4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    book:     '<path d="M4 19a2.5 2.5 0 0 1 2.5-2.5H20V4H6.5A2.5 2.5 0 0 0 4 6.5V19Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M4 19a2.5 2.5 0 0 0 2.5 2.5H20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    shield:   '<path d="M12 3l7.5 3v5.5c0 4.6-3.1 8-7.5 9.5-4.4-1.5-7.5-4.9-7.5-9.5V6L12 3Z" fill="#38bdf8" fill-opacity="0.2" stroke="#38bdf8" stroke-width="1.9" stroke-linejoin="round"/>',
    music:    '<path d="M9 18V5l12-2v13" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="18" r="3" stroke="currentColor" stroke-width="1.9"/><circle cx="18" cy="16" r="3" stroke="currentColor" stroke-width="1.9"/>',
    skip:     '<polygon points="5,5 15,12 5,19" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><line x1="19" y1="5" x2="19" y2="19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    pause:    '<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/>',
    play:     '<polygon points="6,4 20,12 6,20" fill="currentColor"/>',
    gear:     '<circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.9"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.6 1.6 0 0 0-1.4 1Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
    map:      '<polygon points="3,6 9,3 15,6 21,3 21,18 15,21 9,18 3,21" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><line x1="9" y1="3" x2="9" y2="18" stroke="currentColor" stroke-width="1.5"/><line x1="15" y1="6" x2="15" y2="21" stroke="currentColor" stroke-width="1.5"/>',
    flag:     '<path d="M5 21V4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M5 5h12l-2.6 4.2L17 13.5H5" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    anchor:   '<circle cx="12" cy="6" r="2.2" stroke="currentColor" stroke-width="1.8"/><path d="M12 8.2V20M7 11h10M5.5 15.5a6.5 6.5 0 0 0 13 0" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    home:     '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-9Z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.5 21v-6h5v6" stroke="currentColor" stroke-width="1.8"/>',
    upgrade:  '<path d="M12 19V5m0 0l-5 5m5-5l5 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><line x1="6" y1="20" x2="18" y2="20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    auto:     '<circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.8"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    bot:      '<rect x="4" y="8" width="16" height="11" rx="2.5" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8"/><line x1="12" y1="4" x2="12" y2="8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="3.5" r="1.3" fill="currentColor"/><circle cx="9" cy="13.5" r="1.4" fill="currentColor"/><circle cx="15" cy="13.5" r="1.4" fill="currentColor"/>',
    star:     '<polygon points="12,2.5 14.9,8.4 21.4,9.3 16.7,13.9 17.8,20.4 12,17.3 6.2,20.4 7.3,13.9 2.6,9.3 9.1,8.4" fill="#fde047" fill-opacity="0.32" stroke="#fde047" stroke-width="1.7" stroke-linejoin="round"/>',
    layers:   '<polygon points="12,3 21,8 12,13 3,8" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><polyline points="3,12.5 12,17.5 21,12.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><polyline points="3,16.5 12,21.5 21,16.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
    trophy:   '<path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" fill="#fbbf24" fill-opacity="0.24" stroke="#fbbf24" stroke-width="1.8"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v5M8 20h8" stroke="#fbbf24" stroke-width="1.7" stroke-linecap="round"/>',
    eye:      '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>',
    list:     '<line x1="8" y1="6" x2="20" y2="6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><line x1="8" y1="12" x2="20" y2="12" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><line x1="8" y1="18" x2="20" y2="18" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="4.5" cy="6" r="1.2" fill="currentColor"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor"/><circle cx="4.5" cy="18" r="1.2" fill="currentColor"/>',
    lock:     '<rect x="5" y="11" width="14" height="10" rx="2" stroke="currentColor" stroke-width="1.9"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11" stroke="currentColor" stroke-width="1.9"/>',
    palette:  '<path d="M12 3a9 9 0 0 0 0 18h1.5a2.5 2.5 0 0 0 2.2-3.7c-.4-.8.1-1.8 1-1.8h1.3A4 4 0 0 0 22 11.5C22 6.8 17.5 3 12 3Z" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.8"/><circle cx="8" cy="10" r="1.2" fill="#f87171"/><circle cx="11.5" cy="7.5" r="1.2" fill="#fbbf24"/><circle cx="15.5" cy="9.5" r="1.2" fill="#38bdf8"/>',
    hammer:   '<path d="M14 4l6 6-3 3-6-6 3-3Z" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12.5 8.5L4.5 16.5l3 3 8-8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
    bolt:     '<polygon points="13,2 4,14 11,14 10,22 20,10 13,10" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
    pitfall:  '<path d="M3 8h18M3 8l6 7M21 8l-6 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 13v7m0 0l-3-3m3 3l3-3" stroke="#fb923c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
  });

  function renderIconSvg(name, size = 16) {
    const s = Math.max(12, Math.min(36, Number(size) || 16));
    const p = SVG_PATHS[name] || SVG_PATHS.crown;
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${p}</svg>`;
  }

  // =========================================================================
  // 2. CACHE TEKSTUR KAFELKÓW — LOW DPR1 / MEDIUM DPR3 / ULTRA 4K-DPR4
  // =========================================================================
  const tileCache = new Map();

  function makeOffscreen(w, h, drawFn, dpr = 3) {
    const cApi = eng() && eng().Canvas;
    if (cApi && typeof cApi.createOffscreen === 'function') {
      return cApi.createOffscreen(w, h, drawFn, { dpr });
    }
    const c = document.createElement('canvas');
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    drawFn(g, w, h);
    return {
      canvas: c,
      draw(target, x, y, dw, dh) { target.drawImage(c, x, y, dw || w, dh || h); }
    };
  }

  function buildTileSpriteLow(tileId) {
    return makeOffscreen(TILE_SIZE, TILE_SIZE, (g, w, h) => {
      if (tileId === TILES.GRASS) {
        g.fillStyle = '#5c3c24'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#22c55e'; g.fillRect(0, 0, w, 6);
      } else if (tileId === TILES.DIRT) {
        g.fillStyle = '#5a3a22'; g.fillRect(0, 0, w, h);
      } else if (tileId === TILES.CLAY) {
        g.fillStyle = '#8f5238'; g.fillRect(0, 0, w, h);
      } else if (tileId === TILES.GRAVEL) {
        g.fillStyle = '#52525b'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#71717a'; g.fillRect(3, 3, 6, 5); g.fillRect(13, 12, 7, 6);
      } else if (tileId === TILES.GRANITE) {
        g.fillStyle = '#2b273a'; g.fillRect(0, 0, w, h);
      } else if (tileId === TILES.MOSSY_STONE) {
        g.fillStyle = '#475569'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#16a34a'; g.fillRect(0, 0, w, 5);
      } else if (tileId === TILES.ORE_COAL) {
        g.fillStyle = '#475569'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#0f172a'; g.fillRect(4, 5, 6, 5); g.fillRect(14, 13, 6, 5);
      } else if (tileId === TILES.ORE_COPPER) {
        g.fillStyle = '#475569'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#f97316'; g.fillRect(4, 5, 6, 5); g.fillRect(14, 13, 6, 5);
      } else if (tileId === TILES.ORE_IRON) {
        g.fillStyle = '#475569'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#38bdf8'; g.fillRect(4, 5, 6, 5); g.fillRect(14, 13, 6, 5);
      } else if (tileId === TILES.ORE_GOLD) {
        g.fillStyle = '#475569'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#facc15'; g.fillRect(4, 5, 6, 5); g.fillRect(14, 13, 6, 5);
      } else if (tileId === TILES.ORE_CRYSTAL) {
        g.fillStyle = '#252136'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#e879f9'; g.fillRect(5, 5, 6, 6); g.fillRect(13, 13, 6, 6);
      } else if (tileId === TILES.BEDROCK) {
        g.fillStyle = '#090d16'; g.fillRect(0, 0, w, h);
      } else {
        g.fillStyle = '#475569'; g.fillRect(0, 0, w, h);
      }
      g.strokeStyle = 'rgba(0,0,0,0.16)';
      g.lineWidth = 1;
      g.strokeRect(0.5, 0.5, w - 1, h - 1);
    }, 1);
  }

  function drawStoneBase(g, w, h, cTop, cMid, cBot, isUltra, seed) {
    const stG = g.createLinearGradient(0, 0, w, h);
    stG.addColorStop(0, cTop);
    stG.addColorStop(0.52, cMid);
    stG.addColorStop(1, cBot);
    g.fillStyle = stG;
    g.fillRect(0, 0, w, h);

    if (isUltra) {
      // Ciosane wielokątne płyty skalne z mikro-fazowaniem (4K DPR 4)
      const splitX = 9 + (seed % 7);
      const splitY = 10 + (seed % 5);
      g.fillStyle = 'rgba(255, 255, 255, 0.08)';
      g.fillRect(1, 1, splitX - 1.5, splitY - 1.5);
      g.fillRect(splitX + 1, splitY + 1, w - splitX - 2, h - splitY - 2);
      g.fillStyle = 'rgba(2, 6, 23, 0.16)';
      g.fillRect(splitX + 1, 1, w - splitX - 2, splitY - 1.5);

      // Gęste mikro-ziarno mineralne i inkluzje
      for (let i = 0; i < 48; i++) {
        const rx = hash2D(seed + i * 3, i * 11) * (w - 1.6);
        const ry = hash2D(i * 7, seed + i * 5) * (h - 1.6);
        const sz = 0.55 + hash2D(i, seed) * 1.45;
        g.fillStyle = (i % 3 === 0) ? 'rgba(255,255,255,0.11)' : ((i % 3 === 1) ? 'rgba(9,13,22,0.22)' : 'rgba(148,163,184,0.12)');
        g.fillRect(rx, ry, sz, sz * 0.85);
      }

      // Fazowanie górne i dolne na podziałach
      g.fillStyle = 'rgba(255,255,255,0.13)';
      g.fillRect(1.2, 1.2, w * 0.54, 1.8);
      g.fillRect(w * 0.40, splitY + 1.2, w * 0.52, 1.6);
    }

    g.fillStyle = isUltra ? 'rgba(241, 245, 249, 0.26)' : 'rgba(226, 232, 240, 0.14)';
    g.fillRect(0, 0, w, 1.6);
    g.fillRect(0, 0, 1.3, h);
    g.fillStyle = isUltra ? 'rgba(6, 9, 18, 0.62)' : 'rgba(15, 23, 42, 0.42)';
    g.fillRect(0, h - 2.5, w, 2.5);
    g.fillRect(w - 2.2, 0, 2.2, h);

    g.strokeStyle = isUltra ? 'rgba(6, 9, 18, 0.88)' : 'rgba(15, 23, 42, 0.72)';
    g.lineWidth = isUltra ? 0.95 : 0.85;
    g.beginPath();
    g.moveTo(2.2, 8); g.lineTo(9.5, 10.2); g.lineTo(14.5, 7.2);
    g.moveTo(13.5, 17.5); g.lineTo(21.2, 19.5);
    if (isUltra) {
      g.moveTo(9.5, 10.2); g.lineTo(11.6, 15.2); g.lineTo(15.2, 16.4);
      g.moveTo(2.8, 18.2); g.lineTo(7.5, 16.5); g.lineTo(9.0, 20.5);
    }
    g.stroke();

    if (isUltra) {
      g.strokeStyle = 'rgba(241, 245, 249, 0.22)';
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(2.2, 8.8); g.lineTo(9.5, 11.0); g.lineTo(14.5, 8.0);
      g.moveTo(13.5, 18.2); g.lineTo(21.2, 20.2);
      g.stroke();
    }
  }

  function drawUltraMineralCluster(g, pts, darkCol, midCol, hiCol, glintCol) {
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      // Głębokie osadzenie w skale (ambient occlusion)
      g.fillStyle = 'rgba(2, 6, 23, 0.72)';
      roundedRect(g, p[0] - 0.9, p[1] - 0.6, p[2] + 1.8, p[3] + 1.5, 1.6);
      g.fill();
      // Ciemna bazowa bryła rudy
      g.fillStyle = darkCol;
      roundedRect(g, p[0], p[1], p[2], p[3], 1.3);
      g.fill();
      // Krystaliczna ściana boczna
      g.fillStyle = midCol;
      g.beginPath();
      g.moveTo(p[0] + 0.6, p[1] + 0.6);
      g.lineTo(p[0] + p[2] - 0.7, p[1] + 0.5);
      g.lineTo(p[0] + p[2] - 1.1, p[1] + p[3] - 1.0);
      g.lineTo(p[0] + 0.8, p[1] + p[3] - 1.3);
      g.closePath();
      g.fill();
      // Jasny metaliczny połysk
      g.fillStyle = hiCol;
      g.fillRect(p[0] + 0.9, p[1] + 0.8, Math.max(1.5, p[2] * 0.48), 1.35);
      if (glintCol) {
        g.fillStyle = glintCol;
        g.fillRect(p[0] + 1.1, p[1] + 0.8, 1.25, 1.1);
        g.fillRect(p[0] + p[2] - 2.2, p[1] + p[3] - 2.0, 1.0, 0.9);
      }
    }
  }

  function buildTileSprite(tileId, variant, quality) {
    if (quality === 'low') return buildTileSpriteLow(tileId);
    const isUltra = quality === 'ultra';
    const dpr = isUltra ? 4 : 3;

    return makeOffscreen(TILE_SIZE, TILE_SIZE, (g, w, h) => {
      const seed = (tileId * 73 + variant * 31) % 97;

      if (tileId === TILES.GRASS) {
        const dirtG = g.createLinearGradient(0, 6, 0, h);
        dirtG.addColorStop(0, '#6c472c');
        dirtG.addColorStop(0.50, '#58371f');
        dirtG.addColorStop(1, '#3f2412');
        g.fillStyle = dirtG;
        g.fillRect(0, 0, w, h);

        if (isUltra) {
          for (let i = 0; i < 42; i++) {
            const rx = hash2D(seed + i * 5, i * 13) * (w - 1.5);
            const ry = 7 + hash2D(i * 11, seed + i * 7) * (h - 8);
            g.fillStyle = (i % 3 === 0) ? 'rgba(148, 100, 62, 0.48)' : 'rgba(28, 15, 7, 0.48)';
            g.fillRect(rx, ry, 1.5, 1.2);
          }
          // Drobne rozgałęzione korzonki pod darnią
          g.strokeStyle = 'rgba(130, 82, 48, 0.62)';
          g.lineWidth = 0.7;
          g.beginPath();
          g.moveTo(4.5, 6.5); g.quadraticCurveTo(7.2, 11.2, 3.8, 14.8);
          g.moveTo(15.5, 6.5); g.quadraticCurveTo(13.2, 10.6, 17.4, 14.0);
          g.moveTo(10.5, 7.0); g.lineTo(11.6, 10.8);
          g.stroke();
        }

        g.fillStyle = '#3c2312';
        g.fillRect(2 + (seed % 5), 11, 5.5, 3);
        g.fillRect(13, 16, 6.5, 4);
        g.fillStyle = '#7c5334';
        g.fillRect(9, 12.5, 4, 2.5);
        g.fillStyle = '#9ca3af';
        g.fillRect(4 + (seed % 9), 18, 2.5, 1.9);
        g.fillRect(16, 11.5, 2.1, 1.6);
        if (isUltra) {
          g.fillStyle = '#e5e7eb';
          g.fillRect(4 + (seed % 9), 18, 1.3, 0.8);
        }

        g.fillStyle = isUltra ? 'rgba(0, 0, 0, 0.45)' : 'rgba(0, 0, 0, 0.28)';
        g.fillRect(0, 6.4, w, isUltra ? 3.6 : 2.4);

        const grd = g.createLinearGradient(0, 0, 0, 8.8);
        grd.addColorStop(0, isUltra ? '#dcfce7' : '#86efac');
        grd.addColorStop(0.24, '#4ade80');
        grd.addColorStop(0.66, '#16a34a');
        grd.addColorStop(1, '#14532d');
        g.fillStyle = grd;
        g.fillRect(0, 0, w, 6.6);

        const stepX = isUltra ? 1.8 : 3;
        for (let x = 0; x < w; x += stepX) {
          const drop = 1.4 + ((x * 7 + seed) % 3.8);
          g.fillStyle = (Math.floor(x) % 2 === 0) ? '#15803d' : '#166534';
          g.fillRect(x, 5.8, stepX - 0.15, drop);
        }
        g.fillStyle = '#f0fdf4';
        g.fillRect(2 + (seed % 5), 0.5, 3.4, 1.2);
        g.fillRect(12 + (seed % 5), 0.9, 2.9, 1.1);
        if (isUltra) {
          // Krople rosy i drobne płatki kwiatków w darni
          g.fillStyle = 'rgba(224, 242, 254, 0.8)';
          g.fillRect(6 + (seed % 5), 2.0, 1.0, 1.0);
          g.fillRect(18 - (seed % 4), 1.6, 1.0, 1.0);
        }
        if (variant === 1 || (isUltra && variant === 3)) {
          g.fillStyle = variant === 1 ? '#fde047' : '#f472b6';
          g.fillRect(7 + (seed % 6), 1.8, 1.6, 1.6);
        }
      } else if (tileId === TILES.DIRT) {
        const dirtG = g.createLinearGradient(0, 0, 0, h);
        dirtG.addColorStop(0, '#644227');
        dirtG.addColorStop(1, '#442a18');
        g.fillStyle = dirtG;
        g.fillRect(0, 0, w, h);

        if (isUltra) {
          for (let i = 0; i < 46; i++) {
            const rx = hash2D(seed + i * 7, i * 19) * (w - 1.5);
            const ry = hash2D(i * 13, seed + i * 3) * (h - 1.5);
            g.fillStyle = (i & 1) ? 'rgba(136, 90, 54, 0.42)' : 'rgba(26, 14, 7, 0.46)';
            g.fillRect(rx, ry, 1.5, 1.3);
          }
          g.fillStyle = 'rgba(255,255,255,0.06)';
          g.fillRect(0, 0, w, 1.2);
        }
        g.fillStyle = '#3b2212';
        g.fillRect((seed % 9) + 1, 3, 6, 3.8);
        g.fillRect(12, 15, 7, 4);
        g.fillStyle = '#795031';
        g.fillRect(5, 10.5, 5.5, 3);
        g.fillRect(16, 6, 4.5, 2.8);
        g.fillStyle = '#78716c';
        g.fillRect(3 + (seed % 11), 17, 3.2, 2.1);
        g.fillStyle = '#e7e5e4';
        g.fillRect(3.4 + (seed % 11), 17, 1.6, 0.9);
      } else if (tileId === TILES.CLAY) {
        const clayG = g.createLinearGradient(0, 0, 0, h);
        clayG.addColorStop(0, '#a66347');
        clayG.addColorStop(1, '#753d27');
        g.fillStyle = clayG;
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#c27b5e';
        g.fillRect(1, 3 + (seed % 3), w - 2, 3.2);
        g.fillRect(2, 13, w - 4, 2.8);
        g.fillStyle = '#60301e';
        g.fillRect(3, 9, 9, 2.2);
        g.fillRect(12, 18.5, 9, 2.5);
        if (isUltra) {
          g.strokeStyle = 'rgba(255, 228, 214, 0.22)';
          g.lineWidth = 0.85;
          g.beginPath(); g.moveTo(0, 4.2); g.bezierCurveTo(8, 3.2, 16, 6.2, w, 5.0); g.moveTo(0, 14.5); g.bezierCurveTo(8, 15.5, 16, 12.5, w, 13.8); g.stroke();
        }
      } else if (tileId === TILES.GRAVEL) {
        g.fillStyle = '#3b3b42';
        g.fillRect(0, 0, w, h);
        const pebbles = [
          [2, 2, 5.2, 4.2, '#71717a'], [9, 1.5, 6.2, 4.6, '#52525b'], [17, 3, 5.2, 4.2, '#a1a1aa'],
          [1.5, 8, 6.2, 5.0, '#52525b'], [10, 8.5, 5.6, 4.6, '#a1a1aa'], [17, 9.5, 5.6, 5.0, '#71717a'],
          [3, 15.5, 5.6, 5.0, '#a1a1aa'], [11, 15, 6.2, 5.5, '#71717a'], [18, 17, 4.8, 4.6, '#52525b']
        ];
        for (let i = 0; i < pebbles.length; i++) {
          const p = pebbles[i];
          const px = (p[0] + variant) % (w - 4.5);
          g.fillStyle = p[4];
          roundedRect(g, px, p[1], p[2], p[3], 1.7);
          g.fill();
          if (isUltra) {
            g.fillStyle = 'rgba(255,255,255,0.28)';
            g.fillRect(px + 0.8, p[1] + 0.6, p[2] * 0.52, 0.9);
            g.strokeStyle = 'rgba(9,13,22,0.55)'; g.lineWidth = 0.65; g.stroke();
          }
        }
      } else if (tileId === TILES.GRANITE) {
        drawStoneBase(g, w, h, '#423c59', '#2b273a', '#181524', isUltra, seed);
        g.fillStyle = '#5a5275';
        g.fillRect(2, 3, 8, 3);
        g.fillRect(12, 12, 8, 3.5);
        g.fillStyle = '#a78bfa';
        g.fillRect(4 + (seed % 5), 5, 2.5, 1.6);
        g.fillRect(15, 14, 2.6, 1.6);
        g.fillRect(7, 18, 2.2, 1.5);
        if (isUltra) {
          g.fillStyle = '#ede9fe';
          g.fillRect(4.4 + (seed % 5), 5, 1.1, 0.9);
          g.fillRect(15.5, 14, 1.1, 0.9);
        }
      } else if (tileId === TILES.MOSSY_STONE) {
        drawStoneBase(g, w, h, '#556478', '#475569', '#334155', isUltra, seed);
        g.fillStyle = '#15803d';
        g.fillRect(0, 0, w, 4.5);
        g.fillRect(2 + (seed % 4), 4, 5, 4.8);
        g.fillRect(14, 3.5, 6, 5.4);
        g.fillStyle = '#4ade80';
        g.fillRect(2, 0.8, 7, 1.8);
        g.fillRect(15, 1.2, 5, 1.8);
        g.fillRect(6, 14, 5, 3);
        if (isUltra) {
          g.fillStyle = '#bbf7d0';
          g.fillRect(3, 0.6, 3, 1); g.fillRect(16, 1.0, 2.5, 1); g.fillRect(7, 14.3, 2, 1);
          g.fillStyle = '#14532d';
          g.fillRect(3 + (seed % 4), 8.6, 2, 2.8);
          g.fillRect(16, 8.8, 2.2, 3.2);
        }
      } else if (tileId === TILES.ORE_COAL) {
        drawStoneBase(g, w, h, '#526074', '#435063', '#2e3848', isUltra, seed);
        const pts = [[3, 4, 6.5, 5], [13.5, 5, 6.5, 4.5], [6, 13.5, 7, 5.5], [15, 15, 5.5, 4.5]];
        if (isUltra) drawUltraMineralCluster(g, pts, '#020617', '#1e293b', '#475569', '#cbd5e1');
        else {
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            g.fillStyle = '#090d16'; roundedRect(g, p[0], p[1], p[2], p[3], 1.4); g.fill();
            g.fillStyle = '#334155'; g.fillRect(p[0] + 1.2, p[1] + 1, 2.2, 1.2);
          }
        }
      } else if (tileId === TILES.ORE_COPPER) {
        drawStoneBase(g, w, h, '#556478', '#475569', '#334155', isUltra, seed);
        const pts = [[3, 4.5, 6.5, 4.2], [13.5, 5, 6, 4.4], [6.5, 13.5, 6.5, 5], [15.5, 15, 5, 4.2]];
        if (isUltra) {
          drawUltraMineralCluster(g, pts, '#7c2d12', '#ea580c', '#fdba74', '#2dd4bf');
        } else {
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            g.fillStyle = '#9a3412'; roundedRect(g, p[0], p[1], p[2], p[3], 1.2); g.fill();
            g.fillStyle = '#f97316'; g.fillRect(p[0] + 0.9, p[1] + 0.8, p[2] - 1.8, p[3] - 1.8);
            g.fillStyle = '#2dd4bf'; g.fillRect(p[0] + p[2] - 2.3, p[1] + 1, 1.4, 1.4);
          }
        }
      } else if (tileId === TILES.ORE_CRYSTAL) {
        drawStoneBase(g, w, h, '#352f49', '#252136', '#161322', isUltra, seed);
        const shards = [[5, 4, '#c084fc', '#f5d0fe'], [16, 6, '#22d3ee', '#cffafe'], [9, 14, '#e879f9', '#ffffff'], [17, 16, '#38bdf8', '#e0f2fe']];
        for (let i = 0; i < shards.length; i++) {
          const s = shards[i];
          if (isUltra) {
            const cg = g.createRadialGradient(s[0], s[1], 0.4, s[0], s[1], 6.4);
            cg.addColorStop(0, 'rgba(232, 121, 249, 0.62)');
            cg.addColorStop(0.5, 'rgba(56, 189, 248, 0.22)');
            cg.addColorStop(1, 'rgba(168, 85, 247, 0)');
            g.fillStyle = cg;
            g.beginPath(); g.arc(s[0], s[1], 6.4, 0, Math.PI * 2); g.fill();
          }
          g.fillStyle = s[2];
          g.beginPath();
          g.moveTo(s[0], s[1] - 3.6); g.lineTo(s[0] + 3.0, s[1]);
          g.lineTo(s[0], s[1] + 3.8); g.lineTo(s[0] - 3.0, s[1]);
          g.closePath(); g.fill();
          g.fillStyle = s[3];
          g.fillRect(s[0] - 0.8, s[1] - 1.9, 1.6, 2.0);
        }
      } else if (tileId === TILES.STONE || tileId === TILES.ORE_IRON || tileId === TILES.ORE_GOLD) {
        drawStoneBase(g, w, h, '#556478', '#475569', '#334155', isUltra, seed);
        g.fillStyle = '#64748b';
        g.fillRect(2, 2, 9, 2.6);
        g.fillRect(11, 11, 8.5, 2.6);

        if (tileId === TILES.ORE_IRON) {
          const pts = [[3.5, 4.5, 6.5, 4.2], [13.5, 5.5, 5.5, 4.2], [6.5, 13.5, 6.5, 5], [15.5, 15, 4.8, 4.2]];
          if (isUltra) drawUltraMineralCluster(g, pts, '#0369a1', '#38bdf8', '#bae6fd', '#ffffff');
          else {
            for (let i = 0; i < pts.length; i++) {
              const p = pts[i];
              g.fillStyle = '#0369a1'; roundedRect(g, p[0], p[1], p[2], p[3], 1.2); g.fill();
              g.fillStyle = '#38bdf8'; g.fillRect(p[0] + 0.9, p[1] + 0.8, p[2] - 1.8, p[3] - 2);
              g.fillStyle = '#e0f2fe'; g.fillRect(p[0] + 1.2, p[1] + 0.9, 2, 1.1);
            }
          }
        } else if (tileId === TILES.ORE_GOLD) {
          const pts = [[3, 4.5, 6.5, 4.4], [13.5, 4, 6.5, 5], [7.5, 13, 6.5, 5], [15.5, 15.5, 5.2, 4.4]];
          if (isUltra) drawUltraMineralCluster(g, pts, '#92400e', '#facc15', '#fef08a', '#ffffff');
          else {
            for (let i = 0; i < pts.length; i++) {
              const p = pts[i];
              g.fillStyle = '#b45309'; roundedRect(g, p[0], p[1], p[2], p[3], 1.2); g.fill();
              g.fillStyle = '#facc15'; g.fillRect(p[0] + 0.8, p[1] + 0.8, p[2] - 1.6, p[3] - 1.8);
              g.fillStyle = '#fef9c3'; g.fillRect(p[0] + 1.2, p[1] + 1.0, 2.2, 1.3);
              g.fillStyle = '#ffffff'; g.fillRect(p[0] + 1.4, p[1] + 1.0, 1.1, 1.0);
            }
          }
        }
      } else if (tileId === TILES.BEDROCK) {
        g.fillStyle = '#070a12'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#1e293b'; g.fillRect(2, 3, 8, 5); g.fillRect(12, 12, 8.5, 6);
        g.fillStyle = '#334155'; g.fillRect(2, 3, 8, 1.2); g.fillRect(12, 12, 8.5, 1.2);
        if (isUltra) {
          g.strokeStyle = 'rgba(99, 102, 241, 0.22)'; g.lineWidth = 0.8;
          g.beginPath(); g.moveTo(0, 11); g.lineTo(12, 9); g.lineTo(w, 13); g.stroke();
        }
      }
    }, dpr);
  }

  function getTileSprite(tileId, x, y, quality) {
    const q = normalizeQuality(quality || currentQuality);
    const variant = q === 'low' ? 0 : ((x * 17 + y * 31) & 3);
    const key = `${q}_${tileId}_${variant}`;
    let sp = tileCache.get(key);
    if (!sp) {
      sp = buildTileSprite(tileId, variant, q);
      tileCache.set(key, sp);
    }
    return sp;
  }

  // =========================================================================
  // 3. RYSOWANIE 21 KONSTRUKCJI + DETALE ULTRA + PĘKNIĘCIA I DYM USZKODZEŃ
  // =========================================================================
  function drawBannerFlag(ctx, fx, fy, len, col, trimCol, time) {
    const wave = Math.sin(time * 5.2 + fx * 0.12) * 2.2;
    ctx.strokeStyle = trimCol || '#fde68a';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 12); ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(fx, fy - 12);
    ctx.lineTo(fx + len, fy - 9 + wave * 0.45);
    ctx.lineTo(fx, fy - 6);
    ctx.closePath();
    ctx.fill();
  }

  function drawConstructionSite(ctx, st, bx, by, bw, bh, time, quality) {
    const prog = clamp(Number(st.buildProgress) || 0, 0, 1);
    const buildersNow = Number(st.activeBuilders) || 0;

    ctx.save();
    drawStructure(ctx, st.defId, bx, by, bw, bh, {
      dir: st.dir, isOpen: st.isOpen, level: st.level || 1, time, isGhost: true, ghostAlpha: 0.28, quality
    });

    if (prog > 0.02) {
      const builtH = bh * prog;
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx - 4, by + bh - builtH, bw + 8, builtH + 4);
      ctx.clip();
      drawStructure(ctx, st.defId, bx, by, bw, bh, {
        dir: st.dir, isOpen: st.isOpen, level: st.level || 1, time, quality
      });
      ctx.restore();
    }

    ctx.strokeStyle = '#d99b52';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);

    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bx + 2, by + bh - 2); ctx.lineTo(bx + bw - 2, by + 2);
    ctx.moveTo(bx + bw - 2, by + bh - 2); ctx.lineTo(bx + 2, by + 2);
    if (bh >= TILE_SIZE * 1.8) {
      ctx.moveTo(bx + 1, by + bh * 0.5); ctx.lineTo(bx + bw - 1, by + bh * 0.5);
    }
    ctx.stroke();

    ctx.fillStyle = '#78350f';
    ctx.fillRect(bx, by + bh - 3.5, bw, 3.5);

    const barCol = buildersNow > 0 ? '#fbbf24' : '#94a3b8';
    drawHpBar(ctx, bx + 2, by - 9, Math.max(18, bw - 4), 5, prog, barCol);

    if (buildersNow > 0 && quality !== 'low') {
      const spark = 0.55 + 0.45 * Math.sin(time * 12 + bx);
      ctx.fillStyle = `rgba(254, 240, 138, ${spark.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(bx + bw * 0.5, by + bh * (1 - prog * 0.8), 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawStructureUltraOverlay(ctx, defId, x, y, w, h, level, time) {
    // 1. Cień kontaktowy + skośne światło krawędziowe (rim-light)
    if (defId !== 'bridge_wood' && defId !== 'enemy_bridge' && defId !== 'trap_pitfall' && defId !== 'mine_shaft') {
      const shG = ctx.createLinearGradient(x, y + h - 5, x, y + h + 4);
      shG.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
      shG.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = shG;
      ctx.fillRect(x - 4, y + h - 2.5, w + 10, 6.5);

      // Delikatny kierunkowy rim-highlight od lewej górnej strony (słońce / księżyc)
      ctx.fillStyle = 'rgba(254, 249, 195, 0.14)';
      ctx.fillRect(x + 1, y + 1, 2.2, h - 2);
    }

    // 2. Mikro-faktura słojów i stalowych nitów w trybie Ultra
    if (defId === 'wall_wood' || defId === 'bridge_wood' || defId === 'stairs_wood') {
      ctx.strokeStyle = 'rgba(42, 20, 6, 0.34)';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      for (let gx = x + 3; gx < x + w - 2; gx += 4) {
        ctx.moveTo(gx, y + 6); ctx.lineTo(gx, y + h - 2);
      }
      ctx.stroke();
    } else if (defId === 'wall_stone' || defId === 'gate_wood' || defId === 'barracks') {
      // Połysk górnej krawędzi + przybrudzenie u podstawy
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fillRect(x + 2, y + 1, w - 4, 1.4);
      const grdBot = ctx.createLinearGradient(0, y + h - 9, 0, y + h);
      grdBot.addColorStop(0, 'rgba(0,0,0,0)');
      grdBot.addColorStop(1, 'rgba(15, 23, 42, 0.36)');
      ctx.fillStyle = grdBot;
      ctx.fillRect(x + 1, y + h - 9, w - 2, 9);
    }

    // 3. Animowane mikro-efekty Ultra dla poszczególnych budowli
    if (defId === 'house_cottage') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const wx = x + w - 18.5;
      const wy = y + h * 0.44 + 11;
      const wg = ctx.createRadialGradient(wx, wy, 2, wx, wy, 22);
      wg.addColorStop(0, 'rgba(253, 224, 71, 0.42)');
      wg.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath(); ctx.arc(wx, wy, 22, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (defId === 'sawmill') {
      // Lecące drobinki trocin przy wirującej pile
      ctx.fillStyle = '#fde68a';
      for (let k = 0; k < 3; k++) {
        const p = (time * 3.1 + k * 0.33 + x * 0.02) % 1;
        const sx = x + w - 20 - p * 12;
        const sy = y + h - 13 - Math.sin(p * Math.PI) * 9 + p * 4;
        ctx.globalAlpha = (1 - p) * 0.85;
        ctx.fillRect(sx, sy, 1.6, 1.4);
      }
      ctx.globalAlpha = 1;
    } else if (defId === 'tower_arcane') {
      const cx = x + w * 0.5;
      const cy = y + 8;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(232, 121, 249, 0.48)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(cx, cy, 18 + Math.sin(time * 4) * 2, time * 1.4, time * 1.4 + Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.36)';
      ctx.beginPath(); ctx.arc(cx, cy, 12.5, -time * 2.0, -time * 2.0 + Math.PI * 2); ctx.stroke();
      ctx.restore();
    } else if (defId === 'decor_card_arch') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const lpts = [[x + 5, y + 14], [x + w - 5, y + 14]];
      for (let i = 0; i < lpts.length; i++) {
        const lg = ctx.createRadialGradient(lpts[i][0], lpts[i][1], 1, lpts[i][0], lpts[i][1], 14);
        lg.addColorStop(0, 'rgba(253, 224, 71, 0.45)');
        lg.addColorStop(1, 'rgba(192, 132, 252, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(lpts[i][0], lpts[i][1], 14, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    } else if (defId === 'torch_post' || (defId === 'tower_archer' && level >= 5)) {
      const fx = x + w * 0.5;
      const fy = defId === 'torch_post' ? y + 4 : y - 8;
      ctx.fillStyle = '#fef08a';
      for (let k = 0; k < 3; k++) {
        const p = (time * 1.9 + k * 0.34 + x * 0.03) % 1;
        const sx = fx + Math.sin(time * 5 + k * 2.4 + x) * 4.8;
        const sy = fy - p * 18;
        ctx.globalAlpha = 1 - p;
        ctx.fillRect(sx, sy, 1.5, 1.5);
      }
      ctx.globalAlpha = 1;
    }
  }

  /**
   * Wizualizacja uszkodzeń budowli:
   *  - < 60% HP: pęknięcia muru/drewna
   *  - < 35% HP: gęste pęknięcia + unoszący się ciemny dym i iskry
   */
  function drawStructureDamageOverlay(ctx, st, x, y, w, h, time, quality) {
    if (!st || st.underConstruction || st.maxHp <= 0) return;
    const ratio = st.hp / st.maxHp;
    if (ratio >= 0.60) return;

    const q = normalizeQuality(quality || currentQuality);
    const seed = ((st.x * 31 + st.y * 17) & 15) / 15;

    ctx.save();
    // Pęknięcia
    ctx.strokeStyle = ratio < 0.35 ? 'rgba(9, 13, 22, 0.92)' : 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = ratio < 0.35 ? 1.5 : 1.1;
    ctx.beginPath();
    const cx1 = x + w * (0.28 + seed * 0.16);
    const cy1 = y + h * 0.25;
    ctx.moveTo(cx1, cy1);
    ctx.lineTo(cx1 + 4, cy1 + h * 0.22);
    ctx.lineTo(cx1 - 2, cy1 + h * 0.44);
    ctx.lineTo(cx1 + 3, cy1 + h * 0.60);

    if (ratio < 0.35) {
      const cx2 = x + w * (0.72 - seed * 0.14);
      const cy2 = y + h * 0.18;
      ctx.moveTo(cx2, cy2);
      ctx.lineTo(cx2 - 5, cy2 + h * 0.26);
      ctx.lineTo(cx2 + 2, cy2 + h * 0.48);
      ctx.moveTo(cx1 + 4, cy1 + h * 0.22);
      ctx.lineTo(cx2 - 5, cy2 + h * 0.26);
    }
    ctx.stroke();

    // Jasny rant pęknięcia w trybie Ultra (daje wrażenie realnej głębi szczeliny)
    if (q === 'ultra') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(cx1 + 0.8, cy1 + 0.8);
      ctx.lineTo(cx1 + 4.8, cy1 + h * 0.22 + 0.8);
      ctx.lineTo(cx1 - 1.2, cy1 + h * 0.44 + 0.8);
      ctx.stroke();
    }

    // Dym i żar poniżej 35% HP (na Medium i Ultra)
    if (ratio < 0.35 && q !== 'low') {
      const puffs = q === 'ultra' ? 4 : 2;
      for (let i = 0; i < puffs; i++) {
        const p = (time * 0.75 + i / puffs + seed) % 1;
        const px = x + w * (0.35 + (i % 2) * 0.3) + Math.sin(time * 2.5 + i * 2) * 5;
        const py = y + h * 0.25 - p * 22;
        const rad = 3.2 + p * 6.5;
        ctx.fillStyle = `rgba(30, 41, 59, ${((1 - p) * 0.58).toFixed(2)})`;
        ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2); ctx.fill();
      }
      if (q === 'ultra') {
        const ep = (time * 2.2 + seed) % 1;
        ctx.fillStyle = `rgba(251, 146, 60, ${(1 - ep).toFixed(2)})`;
        ctx.fillRect(x + w * 0.5 + Math.sin(time * 8) * 5, y + h * 0.3 - ep * 18, 2.0, 2.0);
      }
    }
    ctx.restore();
  }

  function drawStructure(ctx, defId, x, y, w, h, opts = {}) {
    const dir = opts.dir === -1 ? -1 : 1;
    const isOpen = Boolean(opts.isOpen);
    const time = Number(opts.time) || 0;
    const isGhost = Boolean(opts.isGhost);
    const level = Math.max(1, Number(opts.level) || 1);
    const q = normalizeQuality(opts.quality || currentQuality);

    ctx.save();
    if (isGhost) ctx.globalAlpha = opts.ghostAlpha !== undefined ? opts.ghostAlpha : 0.72;

    switch (defId) {
      case 'decor_card_arch': {
        // Łuk Dworski (DLC Pasjans) — królewski łuk triumfalny 2×2 z przejściem dołem i galerią górą
        const colW = Math.max(9, Math.round(w * 0.24));
        const topH = Math.max(12, Math.round(h * 0.30));

        // Dwie kolumny kamienne z marmurowym wykończeniem
        const pilG = ctx.createLinearGradient(x, y, x + w, y);
        pilG.addColorStop(0, '#cbd5e1'); pilG.addColorStop(0.5, '#94a3b8'); pilG.addColorStop(1, '#475569');
        ctx.fillStyle = pilG;
        ctx.fillRect(x + 2, y + topH, colW, h - topH);
        ctx.fillRect(x + w - colW - 2, y + topH, colW, h - topH);

        // Łuk nad przejściem
        ctx.fillStyle = '#475569';
        ctx.fillRect(x + 1, y + 2, w - 2, topH);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(x, y, w, 4.5);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(x + 1, y + 4.5, w - 2, 2.2);

        // Purpurowo-złote sztandary dworskie na filarach
        ctx.fillStyle = '#6d28d9';
        ctx.fillRect(x + 4, y + topH + 3, colW - 4, h - topH - 10);
        ctx.fillRect(x + w - colW, y + topH + 3, colW - 4, h - topH - 10);
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.0;
        ctx.strokeRect(x + 4, y + topH + 3, colW - 4, h - topH - 10);
        ctx.strokeRect(x + w - colW, y + topH + 3, colW - 4, h - topH - 10);

        // Centralny zwornik z rombem królewskim (heraldyka)
        const cx = x + w * 0.5;
        const cy = y + topH * 0.5 + 2;
        ctx.fillStyle = '#991b1b';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 6); ctx.lineTo(cx + 6.5, cy); ctx.lineTo(cx, cy + 6); ctx.lineTo(cx - 6.5, cy);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.4; ctx.stroke();

        // Dwa złote lampiony na kolumnach
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(x + 5, y + topH + 1, 2.2, 0, Math.PI * 2);
        ctx.arc(x + w - 5, y + topH + 1, 2.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1.2;
        ctx.strokeRect(x + 1, y + 2, w - 2, topH);
        break;
      }

      case 'trap_pitfall': {
        const pitOpen = Boolean(opts.pitfallOpen);
        const cooling = (Number(opts.pitfallCooldown) || 0) > 0;
        const metalCol = level >= 4 ? '#fde047' : (level >= 3 ? '#cbd5e1' : '#94a3b8');

        ctx.fillStyle = '#334155';
        ctx.fillRect(x, y, 3.5, 9);
        ctx.fillRect(x + w - 3.5, y, 3.5, 9);
        ctx.fillStyle = metalCol;
        ctx.fillRect(x + 0.5, y + 1, 2.5, 3);
        ctx.fillRect(x + w - 3, y + 1, 2.5, 3);

        if (pitOpen) {
          ctx.strokeStyle = '#92400e';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(x + 2.5, y + 3.5); ctx.lineTo(x + 6.5, y + h - 3);
          ctx.moveTo(x + w - 2.5, y + 3.5); ctx.lineTo(x + w - 6.5, y + h - 3);
          ctx.stroke();

          ctx.strokeStyle = '#f97316';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x + 3.5, y + 5); ctx.lineTo(x + 7, y + h - 4);
          ctx.moveTo(x + w - 3.5, y + 5); ctx.lineTo(x + w - 7, y + h - 4);
          ctx.stroke();
        } else {
          ctx.fillStyle = level >= 4 ? '#52525b' : '#854d1e';
          ctx.fillRect(x + 2, y, w - 4, 6.5);
          ctx.fillStyle = level >= 5 ? '#fef08a' : (level >= 3 ? '#cbd5e1' : '#d99b52');
          ctx.fillRect(x + 2, y, w - 4, 2.0);

          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x + w * 0.5, y); ctx.lineTo(x + w * 0.5, y + 7);
          ctx.stroke();

          ctx.fillStyle = cooling ? '#64748b' : (level >= 4 ? '#f97316' : '#fbbf24');
          ctx.fillRect(x + w * 0.5 - 3, y + 6.5, 6, 2.6);

          if (!cooling && q !== 'low') {
            const p = 0.55 + 0.45 * Math.sin(time * 6 + x);
            ctx.fillStyle = `rgba(251, 146, 60, ${p.toFixed(2)})`;
            ctx.fillRect(x + w * 0.5 - 1.5, y + 2.2, 3, 2.2);
          }
        }
        break;
      }

      case 'tower_ballista': {
        const platY = y + Math.round(h * 0.34);
        const bodyH = h - Math.round(h * 0.34);

        const baseG = ctx.createLinearGradient(x + 3, platY, x + w - 3, platY);
        baseG.addColorStop(0, level >= 6 ? '#cbd5e1' : '#64748b');
        baseG.addColorStop(0.5, '#475569');
        baseG.addColorStop(1, '#1e293b');
        ctx.fillStyle = baseG;
        ctx.fillRect(x + 3, platY, w - 6, bodyH);
        ctx.strokeStyle = level >= 4 ? '#38bdf8' : (level >= 2 ? '#fbbf24' : '#0f172a');
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x + 3, platY, w - 6, bodyH);

        ctx.fillStyle = '#334155'; ctx.fillRect(x, platY - 4, w, 6);
        ctx.fillStyle = level >= 5 ? '#38bdf8' : '#94a3b8'; ctx.fillRect(x + 1, platY - 4, w - 2, 2);

        const bx = x + w * 0.46;
        const by = platY - 12;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(-0.28 + (q === 'low' ? 0 : Math.sin(time * 1.4 + x) * 0.08));
        ctx.fillStyle = '#78350f'; ctx.fillRect(-10, -2.5, 22, 5);
        ctx.strokeStyle = level >= 5 ? '#7dd3fc' : '#cbd5e1'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(4, -12); ctx.quadraticCurveTo(11, 0, 4, 12); ctx.stroke();
        ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(4, -12); ctx.lineTo(-8, 0); ctx.lineTo(4, 12); ctx.stroke();
        ctx.strokeStyle = level >= 6 ? '#38bdf8' : '#fef08a'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(18, 0); ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath(); ctx.moveTo(15, -3); ctx.lineTo(22, 0); ctx.lineTo(15, 3); ctx.closePath(); ctx.fill();
        ctx.restore();

        if (level >= 6 && q !== 'low') {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(bx, by, 14, 0, Math.PI * 2); ctx.stroke();
        }
        break;
      }

      case 'tower_arcane': {
        const cx = x + w * 0.5;
        ctx.fillStyle = '#1e1b4b'; ctx.fillRect(x + 4, y + h - 14, w - 8, 14);
        ctx.strokeStyle = '#a855f7'; ctx.lineWidth = 1.4; ctx.strokeRect(x + 4, y + h - 14, w - 8, 14);

        const obG = ctx.createLinearGradient(cx - 10, y, cx + 10, y + h);
        obG.addColorStop(0, level >= 5 ? '#e879f9' : '#c084fc');
        obG.addColorStop(0.5, '#581c87');
        obG.addColorStop(1, '#1e1b4b');
        ctx.fillStyle = obG;
        ctx.beginPath();
        ctx.moveTo(cx, y + 6); ctx.lineTo(cx + 11, y + 20); ctx.lineTo(cx + 8, y + h - 14);
        ctx.lineTo(cx - 8, y + h - 14); ctx.lineTo(cx - 11, y + 20); ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = level >= 6 ? '#fde047' : '#d8b4fe'; ctx.lineWidth = 1.4; ctx.stroke();

        const bob = q === 'low' ? 0 : Math.sin(time * 4.5 + x) * 3;
        const orbY = y - 2 + bob;
        if (q !== 'low') {
          const pulse = 6 + Math.sin(time * 7) * 1.4;
          const rg = ctx.createRadialGradient(cx, orbY, 1, cx, orbY, pulse * 2.2);
          rg.addColorStop(0, '#ffffff');
          rg.addColorStop(0.35, level >= 6 ? '#38bdf8' : '#e879f9');
          rg.addColorStop(1, 'rgba(168, 85, 247, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath(); ctx.arc(cx, orbY, pulse * 2.2, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#f5d0fe';
        ctx.beginPath();
        ctx.moveTo(cx, orbY - 7); ctx.lineTo(cx + 5, orbY);
        ctx.lineTo(cx, orbY + 7); ctx.lineTo(cx - 5, orbY); ctx.closePath(); ctx.fill();

        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cx - 1.5, y + 24, 3, 6);
        ctx.fillRect(cx - 1.5, y + 35, 3, 6);
        if (level >= 4) {
          ctx.fillStyle = '#fde047';
          ctx.fillRect(cx - 6, y + 28, 2.5, 4);
          ctx.fillRect(cx + 3.5, y + 28, 2.5, 4);
        }
        break;
      }

      case 'bridge_wood': {
        const railCol = level >= 4 ? '#fde047' : (level >= 3 ? '#cbd5e1' : (level >= 2 ? '#94a3b8' : '#d99b52'));
        ctx.strokeStyle = railCol; ctx.lineWidth = level >= 3 ? 2.0 : 1.6;
        ctx.beginPath(); ctx.moveTo(x + 1, y - 4.5); ctx.lineTo(x + w - 1, y - 4.5); ctx.stroke();

        ctx.fillStyle = level >= 3 ? '#475569' : '#7c4a21';
        ctx.fillRect(x + 2, y - 5.5, 2.4, 6.5);
        ctx.fillRect(x + w - 4.4, y - 5.5, 2.4, 6.5);

        const deckCol = level >= 3 ? '#64748b' : '#a16227';
        const deckHi = level >= 4 ? '#fef08a' : (level >= 3 ? '#cbd5e1' : (level >= 2 ? '#e2e8f0' : '#d99b52'));
        ctx.fillStyle = deckCol; ctx.fillRect(x, y, w, 7);
        ctx.fillStyle = deckHi; ctx.fillRect(x, y, w, 2.2);

        ctx.strokeStyle = level >= 3 ? '#1e293b' : '#45220a'; ctx.lineWidth = 0.9;
        for (let px = x + 6; px < x + w; px += 6) {
          ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px, y + 7); ctx.stroke();
        }
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 6.5);

        if (level >= 3) {
          ctx.fillStyle = '#334155';
          ctx.beginPath();
          ctx.moveTo(x, y + 7); ctx.lineTo(x + w, y + 7); ctx.lineTo(x + w, y + 14);
          ctx.quadraticCurveTo(x + w * 0.5, y + 8, x, y + 14); ctx.closePath(); ctx.fill();
        } else {
          ctx.fillStyle = level >= 2 ? '#475569' : '#5c3114'; ctx.fillRect(x, y + 7, w, 2.8);
          ctx.strokeStyle = level >= 2 ? '#64748b' : '#5c3114'; ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x + 2, y + 9); ctx.lineTo(x + 8, y + 14);
          ctx.moveTo(x + w - 2, y + 9); ctx.lineTo(x + w - 8, y + 14); ctx.stroke();
        }

        if (level >= 4) {
          ctx.fillStyle = '#fde047';
          ctx.beginPath(); ctx.arc(x + w * 0.5, y - 6.5, 2.2, 0, Math.PI * 2); ctx.fill();
        }
        break;
      }

      case 'enemy_bridge': {
        ctx.fillStyle = '#3f1d0b'; ctx.fillRect(x, y, w, 7.5);
        ctx.fillStyle = '#78350f'; ctx.fillRect(x, y, w, 2.4);
        ctx.fillStyle = '#b91c1c'; ctx.fillRect(x + 3, y, 2.6, 7.5); ctx.fillRect(x + w - 5.6, y, 2.6, 7.5);
        ctx.fillStyle = '#291509'; ctx.fillRect(x + 2, y + 7.5, 3, h - 7.5); ctx.fillRect(x + w - 5, y + 7.5, 3, h - 7.5);
        ctx.strokeStyle = '#1c0f08'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 7);
        break;
      }

      case 'stairs_wood': {
        ctx.save();
        if (dir === -1) { ctx.translate(x + w, y); ctx.scale(-1, 1); x = 0; y = 0; }
        ctx.fillStyle = level >= 3 ? '#523015' : '#6b3e1b';
        ctx.beginPath(); ctx.moveTo(x + 1, y + h); ctx.lineTo(x + w - 1, y + 4); ctx.lineTo(x + w - 1, y + h); ctx.closePath(); ctx.fill();

        const steps = 4;
        const sw = w / steps;
        const sh = h / steps;
        for (let i = 0; i < steps; i++) {
          const sx = x + i * sw;
          const sy = y + h - (i + 1) * sh;
          ctx.fillStyle = level >= 3 ? '#6b3e1b' : '#7c4a21';
          ctx.fillRect(sx, sy + 2.5, sw + 0.8, h - (sy - y) - 2.5);
          ctx.fillStyle = level >= 4 ? '#fde68a' : (level >= 2 ? '#d99b52' : '#c08442');
          ctx.fillRect(sx - 0.5, sy, sw + 1.5, 3.8);
          ctx.strokeStyle = '#43250e'; ctx.lineWidth = 0.8; ctx.strokeRect(sx, sy + 0.4, sw + 0.5, 3.2);
        }
        ctx.strokeStyle = level >= 4 ? '#fbbf24' : (level >= 2 ? '#cbd5e1' : '#d99b52');
        ctx.lineWidth = level >= 3 ? 2.4 : 2;
        ctx.beginPath(); ctx.moveTo(x + 2, y + h - 7); ctx.lineTo(x + w - 2, y - 4); ctx.stroke();
        ctx.strokeStyle = level >= 2 ? '#64748b' : '#854d1e'; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + 4, y + h - 6); ctx.lineTo(x + 4, y + h - 1);
        ctx.moveTo(x + w * 0.5, y + h * 0.48 - 6); ctx.lineTo(x + w * 0.5, y + h * 0.48);
        ctx.moveTo(x + w - 3, y - 3); ctx.lineTo(x + w - 3, y + 4); ctx.stroke();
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
          ctx.fillStyle = level >= 3 ? '#334155' : '#475569';
          ctx.fillRect(sx, sy + 2.5, sw + 0.8, h - (sy - y) - 2.5);
          ctx.fillStyle = level >= 4 ? '#e2e8f0' : '#94a3b8';
          ctx.fillRect(sx - 0.5, sy, sw + 1.5, 4);
          ctx.fillStyle = level >= 3 ? '#fde68a' : '#cbd5e1';
          ctx.fillRect(sx, sy + 0.4, sw, 1.4);
          ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 0.8; ctx.strokeRect(sx, sy + 0.4, sw + 0.5, 3.6);
        }
        ctx.strokeStyle = level >= 4 ? '#fbbf24' : (level >= 2 ? '#e2e8f0' : '#cbd5e1');
        ctx.lineWidth = level >= 3 ? 2.2 : 1.8;
        ctx.beginPath(); ctx.moveTo(x + 3, y + h - 7); ctx.lineTo(x + w - 2, y - 4); ctx.stroke();
        ctx.restore();
        break;
      }

      case 'wall_wood': {
        const logs = 4;
        const lw = (w - 2) / logs;
        for (let i = 0; i < logs; i++) {
          const lx = x + 1 + i * lw;
          const topOff = (i % 2 === 0) ? 0 : 2.2;
          const logG = ctx.createLinearGradient(lx, y, lx + lw, y);
          logG.addColorStop(0, level >= 4 ? '#78350f' : '#9a5b25');
          logG.addColorStop(0.5, level >= 4 ? '#b45309' : '#c27c3d');
          logG.addColorStop(1, '#5c3114');
          ctx.fillStyle = logG;
          ctx.beginPath();
          ctx.moveTo(lx + 0.4, y + 7 + topOff); ctx.lineTo(lx + lw * 0.5, y + topOff);
          ctx.lineTo(lx + lw - 0.4, y + 7 + topOff); ctx.lineTo(lx + lw - 0.4, y + h);
          ctx.lineTo(lx + 0.4, y + h); ctx.closePath(); ctx.fill();
          if (level >= 3) {
            ctx.fillStyle = level >= 5 ? '#fde047' : '#e2e8f0';
            ctx.beginPath();
            ctx.moveTo(lx + 0.8, y + 6 + topOff); ctx.lineTo(lx + lw * 0.5, y - 0.5 + topOff);
            ctx.lineTo(lx + lw - 0.8, y + 6 + topOff); ctx.closePath(); ctx.fill();
          }
          ctx.strokeStyle = '#45220a'; ctx.lineWidth = 0.85; ctx.stroke();
        }
        if (level >= 4) {
          ctx.fillStyle = '#475569'; ctx.fillRect(x + 0.5, y + h - 10, w - 1, 10);
          ctx.strokeStyle = '#1e293b'; ctx.strokeRect(x + 0.5, y + h - 10, w - 1, 10);
        }
        ctx.fillStyle = level >= 5 ? '#b45309' : (level >= 2 ? '#475569' : '#5c3114');
        ctx.fillRect(x + 0.5, y + h * 0.28, w - 1, 4.2);
        ctx.fillRect(x + 0.5, y + h * 0.68, w - 1, 4.2);
        ctx.fillStyle = level >= 4 ? '#fef08a' : '#fbbf24';
        ctx.fillRect(x + 3, y + h * 0.28 + 1, 2.2, 2.2);
        ctx.fillRect(x + w - 5.2, y + h * 0.28 + 1, 2.2, 2.2);

        if (level >= 3) {
          ctx.fillStyle = '#cbd5e1';
          ctx.beginPath();
          ctx.moveTo(x + w, y + h * 0.45); ctx.lineTo(x + w + 5.5, y + h * 0.42); ctx.lineTo(x + w, y + h * 0.52);
          ctx.moveTo(x + w, y + h * 0.72); ctx.lineTo(x + w + 5.5, y + h * 0.69); ctx.lineTo(x + w, y + h * 0.79);
          ctx.closePath(); ctx.fill();
        }
        if (level >= 5) drawBannerFlag(ctx, x + w * 0.5, y, 10, '#dc2626', '#fde047', time);
        break;
      }

      case 'wall_stone': {
        const isMythic = level >= 6;
        const isRoyal = level >= 5;
        const isElite = level >= 4;
        ctx.fillStyle = isMythic ? '#f8fafc' : (isRoyal ? '#e2e8f0' : (level >= 3 ? '#94a3b8' : '#64748b'));
        ctx.fillRect(x + 1, y - 4.5, w * 0.35, 5.5);
        ctx.fillRect(x + w * 0.65 - 1, y - 4.5, w * 0.35, 5.5);
        ctx.fillStyle = isMythic ? '#38bdf8' : (level >= 3 ? '#fde047' : '#cbd5e1');
        ctx.fillRect(x + 1, y - 4.5, w * 0.35, 2.0);
        ctx.fillRect(x + w * 0.65 - 1, y - 4.5, w * 0.35, 2.0);

        ctx.fillStyle = isRoyal ? '#475569' : '#334155';
        ctx.fillRect(x + 0.5, y + 0.5, w - 1, h - 0.5);

        const rows = Math.max(4, Math.round(h / 9));
        const rh = (h - 1) / rows;
        ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1;
        for (let r = 0; r < rows; r++) {
          const ry = y + 0.5 + r * rh;
          if (isMythic) ctx.fillStyle = r % 2 === 0 ? '#e2e8f0' : '#cbd5e1';
          else if (isRoyal) ctx.fillStyle = r % 2 === 0 ? '#cbd5e1' : '#94a3b8';
          else if (isElite) ctx.fillStyle = r % 2 === 0 ? '#78889e' : '#64748b';
          else ctx.fillStyle = r % 2 === 0 ? '#64748b' : '#526277';
          ctx.fillRect(x + 1.5, ry + 0.8, w - 3, rh - 1.4);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
          ctx.fillRect(x + 1.5, ry + 0.8, w - 3, 1.4);
          ctx.beginPath();
          ctx.moveTo(x + 0.5, ry); ctx.lineTo(x + w - 0.5, ry);
          const midX = r % 2 === 0 ? x + w * 0.52 : x + w * 0.32;
          ctx.moveTo(midX, ry); ctx.lineTo(midX, ry + rh); ctx.stroke();
        }
        if (level >= 2) {
          ctx.fillStyle = isMythic ? '#38bdf8' : (isElite ? '#eab308' : '#334155');
          ctx.fillRect(x + 0.5, y + h * 0.48, w - 1, 3.2);
        }
        if (level >= 3) {
          ctx.fillStyle = isMythic ? '#7dd3fc' : (isRoyal ? '#fef08a' : '#e2e8f0');
          ctx.beginPath();
          ctx.moveTo(x + w, y + h * 0.32); ctx.lineTo(x + w + 5.5, y + h * 0.29); ctx.lineTo(x + w, y + h * 0.39);
          ctx.moveTo(x + w, y + h * 0.66); ctx.lineTo(x + w + 5.5, y + h * 0.63); ctx.lineTo(x + w, y + h * 0.73);
          ctx.closePath(); ctx.fill();
        }
        if (isElite) {
          ctx.fillStyle = isMythic ? '#6d28d9' : (isRoyal ? '#b91c1c' : '#1d4ed8');
          ctx.beginPath();
          ctx.moveTo(x + w * 0.5, y + 10); ctx.lineTo(x + w * 0.5 + 5.5, y + 13);
          ctx.lineTo(x + w * 0.5 + 4, y + 21); ctx.lineTo(x + w * 0.5, y + 24);
          ctx.lineTo(x + w * 0.5 - 4, y + 21); ctx.lineTo(x + w * 0.5 - 5.5, y + 13);
          ctx.closePath(); ctx.fill();
          ctx.strokeStyle = isMythic ? '#38bdf8' : '#fde047'; ctx.lineWidth = 1.2; ctx.stroke();
        }
        if (isRoyal) drawBannerFlag(ctx, x + w * 0.5, y - 4, 11, isMythic ? '#38bdf8' : '#b91c1c', '#fde047', time);
        ctx.strokeStyle = isMythic ? '#38bdf8' : (level >= 3 ? '#fbbf24' : '#0f172a');
        ctx.lineWidth = level >= 4 ? 1.4 : 1.0;
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 0.5);
        break;
      }

      case 'gate_wood': {
        ctx.fillStyle = level >= 6 ? '#cbd5e1' : (level >= 5 ? '#94a3b8' : (level >= 3 ? '#64748b' : '#475569'));
        ctx.fillRect(x + 0.5, y, w - 1, h);
        ctx.fillStyle = '#334155'; ctx.fillRect(x + 1, y + 2, 4, h - 2); ctx.fillRect(x + w - 5, y + 2, 4, h - 2);
        ctx.fillStyle = level >= 6 ? '#38bdf8' : (level >= 4 ? '#fde047' : (level >= 2 ? '#e2e8f0' : '#94a3b8'));
        ctx.fillRect(x + 0.5, y, w - 1, 4);

        ctx.fillStyle = '#090d16'; roundedRect(ctx, x + 5, y + 5, w - 10, h - 5, 6); ctx.fill();

        const grateH = isOpen ? Math.max(5, h * 0.22) : (h - 6);
        ctx.fillStyle = level >= 4 ? '#475569' : '#78350f';
        ctx.fillRect(x + 5, y + 5, w - 10, grateH);
        ctx.strokeStyle = level >= 6 ? '#7dd3fc' : (level >= 5 ? '#fde047' : '#cbd5e1');
        ctx.lineWidth = level >= 3 ? 1.6 : 1.3;
        for (let gx = x + 7.5; gx < x + w - 6; gx += 4) { ctx.beginPath(); ctx.moveTo(gx, y + 5); ctx.lineTo(gx, y + 5 + grateH); ctx.stroke(); }
        for (let gy = y + 10; gy < y + 5 + grateH; gy += 7) { ctx.beginPath(); ctx.moveTo(x + 5, gy); ctx.lineTo(x + w - 5, gy); ctx.stroke(); }
        if (level >= 3) {
          ctx.fillStyle = level >= 6 ? '#38bdf8' : (level >= 4 ? '#fbbf24' : '#e2e8f0');
          ctx.fillRect(x + w * 0.5 - 3, y + 0.5, 6, 4.5);
        }
        if (level >= 5) {
          ctx.fillStyle = level >= 6 ? '#38bdf8' : '#fb923c';
          ctx.beginPath(); ctx.arc(x + 3, y + 8, 2.2, 0, Math.PI * 2); ctx.arc(x + w - 3, y + 8, 2.2, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = level >= 6 ? '#38bdf8' : (level >= 4 ? '#fbbf24' : '#1e293b');
        ctx.lineWidth = 1.2; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 0.5);
        break;
      }

      case 'tower_archer': {
        const roofH = Math.round(h * 0.27);
        const bodyY = y + roofH;
        const bodyH = h - roofH;

        const bodyG = ctx.createLinearGradient(x + 4, bodyY, x + w - 4, bodyY);
        bodyG.addColorStop(0, level >= 6 ? '#e2e8f0' : (level >= 5 ? '#cbd5e1' : '#64748b'));
        bodyG.addColorStop(0.5, level >= 5 ? '#94a3b8' : '#475569');
        bodyG.addColorStop(1, '#334155');
        ctx.fillStyle = bodyG; ctx.fillRect(x + 4, bodyY, w - 8, bodyH);
        ctx.strokeStyle = level >= 6 ? '#38bdf8' : (level >= 3 ? '#fbbf24' : '#1e293b');
        ctx.lineWidth = level >= 4 ? 1.8 : 1.4; ctx.strokeRect(x + 4, bodyY, w - 8, bodyH);

        ctx.fillStyle = level >= 4 ? '#475569' : '#78350f'; ctx.fillRect(x + 1, bodyY - 2, w - 2, 6);
        ctx.fillStyle = level >= 6 ? '#38bdf8' : (level >= 4 ? '#fbbf24' : '#92400e');
        ctx.fillRect(x + 2, bodyY - 6, 8, 5); ctx.fillRect(x + w - 10, bodyY - 6, 8, 5);

        ctx.fillStyle = '#090d16';
        if (level >= 4) {
          ctx.fillRect(x + w * 0.5 - 9, bodyY + 10, 5, 13);
          ctx.fillRect(x + w * 0.5 + 4, bodyY + 10, 5, 13);
          ctx.fillStyle = level >= 6 ? '#38bdf8' : (level >= 5 ? '#f97316' : '#fbbf24');
          ctx.fillRect(x + w * 0.5 - 7.5, bodyY + 12, 2, 4);
          ctx.fillRect(x + w * 0.5 + 5.5, bodyY + 12, 2, 4);
        } else {
          ctx.fillRect(x + w * 0.5 - 3, bodyY + 10, 6, 13);
          ctx.fillStyle = '#fbbf24'; ctx.fillRect(x + w * 0.5 - 1.5, bodyY + 12, 3, 4);
        }
        ctx.fillStyle = '#090d16'; ctx.fillRect(x + w * 0.5 - 2.5, bodyY + 30, 5, 11);

        ctx.fillStyle = level >= 6 ? '#1d4ed8' : (level >= 5 ? '#ca8a04' : (level >= 3 ? '#b91c1c' : '#991b1b'));
        ctx.beginPath(); ctx.moveTo(x - 2, bodyY - 2); ctx.lineTo(x + w * 0.5, y - 4); ctx.lineTo(x + w + 2, bodyY - 2); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = level >= 6 ? '#7dd3fc' : (level >= 2 ? '#fde68a' : '#fca5a5');
        ctx.lineWidth = level >= 4 ? 1.6 : 1.1; ctx.stroke();

        if (level >= 5) {
          const flick = q === 'low' ? 0 : Math.sin(time * 12 + x) * 1.8;
          ctx.fillStyle = level >= 6 ? '#38bdf8' : '#f97316';
          ctx.beginPath(); ctx.moveTo(x + w * 0.5 - 6, y - 4); ctx.quadraticCurveTo(x + w * 0.5 + flick, y - 18, x + w * 0.5 + 6, y - 4); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath(); ctx.moveTo(x + w * 0.5 - 3, y - 4); ctx.quadraticCurveTo(x + w * 0.5 - flick * 0.5, y - 13, x + w * 0.5 + 3, y - 4); ctx.closePath(); ctx.fill();
        } else {
          drawBannerFlag(ctx, x + w * 0.5, y - 4, level >= 3 ? 13 : 10, level >= 4 ? '#dc2626' : '#fbbf24', '#e2e8f0', time);
        }
        break;
      }

      case 'sawmill': {
        const roofH = Math.round(h * 0.34);
        const bodyY = y + roofH;
        const bodyH = h - roofH;

        if (level >= 4) {
          ctx.fillStyle = '#334155'; ctx.fillRect(x + w - 15, y - 4, 7, roofH + 5);
          ctx.fillStyle = '#94a3b8'; ctx.fillRect(x + w - 16, y - 5, 9, 2.5);
          if (q !== 'low') {
            const puff = (time * 12) % 10;
            ctx.fillStyle = `rgba(226, 232, 240, ${(0.45 - puff * 0.04).toFixed(2)})`;
            ctx.beginPath(); ctx.arc(x + w - 11 + Math.sin(time * 3) * 2, y - 7 - puff, 3 + puff * 0.25, 0, Math.PI * 2); ctx.fill();
          }
        }
        if (level >= 3) { ctx.fillStyle = '#475569'; ctx.fillRect(x + 2, y + h - 7, w - 4, 7); }

        ctx.fillStyle = level >= 4 ? '#475569' : '#5c3114';
        ctx.fillRect(x + 4, bodyY, 4.5, bodyH); ctx.fillRect(x + w - 8.5, bodyY, 4.5, bodyH); ctx.fillRect(x + 3, y + h - 4, w - 6, 4);

        const logs = [[x + 12, y + h - 7], [x + 19, y + h - 7], [x + 26, y + h - 7], [x + 15.5, y + h - 13], [x + 22.5, y + h - 13]];
        if (level >= 2) logs.push([x + 19, y + h - 18.5]);
        for (let i = 0; i < logs.length; i++) {
          ctx.fillStyle = '#92400e'; ctx.beginPath(); ctx.arc(logs[i][0], logs[i][1], 3.4, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(logs[i][0], logs[i][1], 1.7, 0, Math.PI * 2); ctx.fill();
        }

        const drawSaw = (sx, sy, rad, spd) => {
          ctx.save();
          ctx.translate(sx, sy);
          if (q !== 'low') ctx.rotate(time * spd);
          ctx.fillStyle = level >= 5 ? '#fde047' : '#cbd5e1';
          ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = level >= 5 ? '#92400e' : '#475569'; ctx.lineWidth = 1.4;
          for (let a = 0; a < 8; a++) {
            const ang = (a * Math.PI) / 4;
            ctx.beginPath(); ctx.moveTo(Math.cos(ang) * (rad * 0.65), Math.sin(ang) * (rad * 0.65)); ctx.lineTo(Math.cos(ang) * (rad + 1.5), Math.sin(ang) * (rad + 1.5)); ctx.stroke();
          }
          ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        };

        drawSaw(x + w - 20, y + h - 13, 7.5, 5.2 + level * 1.4);
        if (level >= 3) drawSaw(x + w - 33, y + h - 11, 5.2, -(6.0 + level * 1.2));

        ctx.fillStyle = level >= 4 ? '#334155' : '#78350f'; ctx.fillRect(x + w - 35, y + h - 11, 24, 7);

        ctx.fillStyle = level >= 5 ? '#991b1b' : (level >= 3 ? '#78350f' : '#92400e');
        ctx.beginPath(); ctx.moveTo(x - 1, bodyY + 2); ctx.lineTo(x + w * 0.5, y + 1); ctx.lineTo(x + w + 1, bodyY + 2); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = level >= 4 ? '#fde047' : '#d97706'; ctx.lineWidth = level >= 4 ? 1.8 : 1.3; ctx.stroke();
        break;
      }

      case 'house_cottage': {
        const roofH = Math.round(h * 0.44);
        const wallY = y + roofH;
        const wallH = h - roofH;

        ctx.fillStyle = '#475569'; ctx.fillRect(x + w * 0.72, y + 1, 8, roofH + 1);
        ctx.fillStyle = '#94a3b8'; ctx.fillRect(x + w * 0.72 - 1, y, 10, 3);
        if ((level >= 3 || q === 'ultra') && q !== 'low') {
          const puff = (time * 10 + x) % 10;
          ctx.fillStyle = `rgba(226, 232, 240, ${(0.38 - puff * 0.035).toFixed(2)})`;
          ctx.beginPath(); ctx.arc(x + w * 0.76, y - 2 - puff, 2.5 + puff * 0.2, 0, Math.PI * 2); ctx.fill();
        }

        ctx.fillStyle = level >= 5 ? '#f8fafc' : (level >= 3 ? '#f1e7d2' : '#e2d5be');
        ctx.fillRect(x + 4, wallY, w - 8, wallH);
        if (level >= 3) { ctx.fillStyle = '#64748b'; ctx.fillRect(x + 4, wallY + wallH - 7, w - 8, 7); }
        ctx.fillStyle = level >= 4 ? '#451a03' : '#6b3e1b';
        ctx.fillRect(x + 4, wallY, w - 8, 3); ctx.fillRect(x + 4, wallY + wallH - 3, w - 8, 3);
        ctx.fillRect(x + 4, wallY, 4, wallH); ctx.fillRect(x + w - 8, wallY, 4, wallH); ctx.fillRect(x + w * 0.5 - 1.5, wallY, 3, wallH);

        ctx.fillStyle = '#78350f'; roundedRect(ctx, x + 11, wallY + wallH - 18, 12, 18, 4); ctx.fill();
        ctx.fillStyle = '#fbbf24'; ctx.fillRect(x + 20, wallY + wallH - 9, 2.2, 2.2);

        ctx.fillStyle = '#fde047'; ctx.fillRect(x + w - 24, wallY + 6, 11, 10);
        ctx.strokeStyle = level >= 4 ? '#eab308' : '#78350f'; ctx.lineWidth = 1.4;
        ctx.strokeRect(x + w - 24, wallY + 6, 11, 10);
        ctx.beginPath(); ctx.moveTo(x + w - 18.5, wallY + 6); ctx.lineTo(x + w - 18.5, wallY + 16);
        ctx.moveTo(x + w - 24, wallY + 11); ctx.lineTo(x + w - 13, wallY + 11); ctx.stroke();

        ctx.fillStyle = level >= 6 ? '#6d28d9' : (level >= 5 ? '#1d4ed8' : (level >= 3 ? '#991b1b' : '#b45309'));
        ctx.beginPath(); ctx.moveTo(x - 2, wallY + 2); ctx.lineTo(x + w * 0.5, y + 1); ctx.lineTo(x + w + 2, wallY + 2); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = level >= 4 ? '#fde047' : '#fed7aa'; ctx.lineWidth = level >= 4 ? 1.8 : 1.2; ctx.stroke();

        if (level >= 5) drawBannerFlag(ctx, x + w * 0.5, y + 1, 9, '#fbbf24', '#f8fafc', time);
        break;
      }

      case 'farm_wheat': {
        ctx.fillStyle = '#45240e'; ctx.fillRect(x + 1, y + h - 6, w - 2, 6);
        ctx.fillStyle = '#5c3114'; ctx.fillRect(x + 2, y + h - 5, w - 4, 2.5);

        ctx.fillStyle = level >= 4 ? '#94a3b8' : '#7c4a21';
        ctx.fillRect(x + 3, y + h - 13, 2.5, 8); ctx.fillRect(x + w * 0.5 - 1.2, y + h - 13, 2.5, 8);
        ctx.fillRect(x + w - 5.5, y + h - 13, 2.5, 8); ctx.fillRect(x + 2, y + h - 11, w - 4, 2);

        const stalks = q === 'low' ? 6 : Math.max(8, Math.floor(w / (level >= 3 ? 4.5 : 6)));
        for (let i = 0; i < stalks; i++) {
          const sx = x + 4 + (i * (w - 8)) / (stalks - 1);
          const sway = q === 'low' ? 0 : Math.sin(time * 2.6 + i * 0.7) * 2;
          ctx.strokeStyle = level >= 4 ? '#eab308' : '#ca8a04'; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(sx, y + h - 5); ctx.quadraticCurveTo(sx + sway * 0.5, y + h * 0.45, sx + sway, y + (level >= 3 ? 2 : 4)); ctx.stroke();
          ctx.fillStyle = i % 2 === 0 ? '#fef08a' : '#fbbf24';
          ctx.beginPath(); ctx.ellipse(sx + sway, y + (level >= 3 ? 3 : 5), 2.1, 4.4, 0.15 * sway, 0, Math.PI * 2); ctx.fill();
        }

        if (level >= 5) {
          const mx = x + w - 12; const my = y - 10;
          ctx.fillStyle = '#78350f'; ctx.fillRect(mx - 4, my + 2, 8, h + 6);
          ctx.save(); ctx.translate(mx, my + 3); if (q !== 'low') ctx.rotate(time * 2.4);
          ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(10, 0); ctx.moveTo(0, -10); ctx.lineTo(0, 10); ctx.stroke();
          ctx.restore();
        } else if (level >= 3) {
          const sx = x + w * 0.5;
          ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(sx, y + h - 5); ctx.lineTo(sx, y - 5); ctx.moveTo(sx - 6, y); ctx.lineTo(sx + 6, y); ctx.stroke();
          ctx.fillStyle = '#eab308'; ctx.beginPath(); ctx.arc(sx, y - 6, 3.2, 0, Math.PI * 2); ctx.fill();
        }
        break;
      }

      case 'mine_shaft': {
        ctx.fillStyle = '#5c3114'; ctx.fillRect(x + 2.5, y, 3.2, h); ctx.fillRect(x + w - 5.7, y, 3.2, h);
        ctx.fillStyle = '#c08442';
        for (let ry = y + 3; ry < y + h - 1; ry += 5.5) ctx.fillRect(x + 5, ry, w - 10, 2.2);
        if (Math.round(y / TILE_SIZE) % 4 === 0) {
          ctx.fillStyle = '#fde047'; ctx.fillRect(x + w - 8.5, y + 5, 3.5, 4.5);
          ctx.strokeStyle = '#475569'; ctx.lineWidth = 0.8; ctx.strokeRect(x + w - 8.5, y + 5, 3.5, 4.5);
        }
        break;
      }

      case 'barracks': {
        const roofH = Math.round(h * 0.24);
        const bodyY = y + roofH;
        const bodyH = h - roofH;

        ctx.fillStyle = level >= 4 ? '#475569' : '#334155'; ctx.fillRect(x + 2, bodyY, w - 4, bodyH);
        ctx.strokeStyle = level >= 6 ? '#38bdf8' : (level >= 4 ? '#fbbf24' : '#94a3b8');
        ctx.lineWidth = level >= 4 ? 1.8 : 1.5; ctx.strokeRect(x + 2, bodyY, w - 4, bodyH);

        if (level >= 4) {
          ctx.fillStyle = '#64748b'; ctx.fillRect(x - 1, bodyY - 12, 10, bodyH + 12); ctx.fillRect(x + w - 9, bodyY - 12, 10, bodyH + 12);
          ctx.fillStyle = level >= 6 ? '#1d4ed8' : (level >= 5 ? '#eab308' : '#b91c1c');
          ctx.beginPath();
          ctx.moveTo(x - 2, bodyY - 12); ctx.lineTo(x + 4, bodyY - 21); ctx.lineTo(x + 10, bodyY - 12);
          ctx.moveTo(x + w - 10, bodyY - 12); ctx.lineTo(x + w - 4, bodyY - 21); ctx.lineTo(x + w + 2, bodyY - 12);
          ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = '#475569';
        for (let bx = x + 2; bx < x + w - 6; bx += 13) ctx.fillRect(bx, bodyY - 7, 8, 7);

        ctx.fillStyle = '#0f172a'; roundedRect(ctx, x + w * 0.5 - 11, bodyY + bodyH - 24, 22, 24, 8); ctx.fill();
        if (level >= 3) { ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.4; ctx.stroke(); }

        ctx.fillStyle = level >= 5 ? '#b91c1c' : '#1d4ed8';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5, bodyY + 6); ctx.lineTo(x + w * 0.5 + 9, bodyY + 10);
        ctx.lineTo(x + w * 0.5 + 7, bodyY + 21); ctx.lineTo(x + w * 0.5, bodyY + 25);
        ctx.lineTo(x + w * 0.5 - 7, bodyY + 21); ctx.lineTo(x + w * 0.5 - 9, bodyY + 10);
        ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.4; ctx.stroke();

        if (level >= 3) {
          ctx.fillStyle = '#4ade80';
          ctx.fillRect(x + w * 0.5 - 1.5, bodyY + 11, 3, 9); ctx.fillRect(x + w * 0.5 - 4.5, bodyY + 14, 9, 3);
        }
        drawBannerFlag(ctx, x + w - 10, bodyY - 7, 14, level >= 5 ? '#fbbf24' : '#dc2626', '#cbd5e1', time);
        if (level >= 2) drawBannerFlag(ctx, x + 10, bodyY - 7, 11, '#2563eb', '#cbd5e1', time + 1.2);
        break;
      }

      case 'torch_post': {
        ctx.fillStyle = '#334155'; ctx.fillRect(x + w * 0.5 - 2, y + 9, 4, h - 9);
        ctx.fillStyle = '#475569'; ctx.fillRect(x + w * 0.5 - 5.5, y + h - 3.5, 11, 3.5);
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5 - 5.5, y + 7.5); ctx.lineTo(x + w * 0.5 + 5.5, y + 7.5);
        ctx.lineTo(x + w * 0.5 + 3.5, y + 12.5); ctx.lineTo(x + w * 0.5 - 3.5, y + 12.5); ctx.closePath(); ctx.fill();

        const flick = q === 'low' ? 0 : Math.sin(time * 11 + x) * 1.4;
        ctx.fillStyle = '#f97316';
        ctx.beginPath(); ctx.moveTo(x + w * 0.5 - 4.5, y + 8.5); ctx.quadraticCurveTo(x + w * 0.5 + flick, y - 2, x + w * 0.5 + 4.5, y + 8.5); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath(); ctx.moveTo(x + w * 0.5 - 2.4, y + 8.5); ctx.quadraticCurveTo(x + w * 0.5 - flick * 0.5, y + 1.5, x + w * 0.5 + 2.4, y + 8.5); ctx.closePath(); ctx.fill();
        break;
      }

      case 'spikes': {
        ctx.save();
        if (dir === -1) { ctx.translate(x + w, y); ctx.scale(-1, 1); x = 0; y = 0; }
        ctx.fillStyle = level >= 3 ? '#334155' : '#5c3114'; ctx.fillRect(x + 1, y + h - 5, w - 2, 5);
        const pos = level >= 3 ? [x + 2.5, x + 7.5, x + 12.5, x + 17] : [x + 4, x + w * 0.42, x + w * 0.72];
        for (let i = 0; i < pos.length; i++) {
          const px = pos[i];
          ctx.strokeStyle = level >= 3 ? '#64748b' : '#92400e'; ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.moveTo(px, y + h - 4); ctx.lineTo(px + 6.5, y + 6); ctx.stroke();
          ctx.fillStyle = level >= 6 ? '#c084fc' : (level >= 5 ? '#fb923c' : (level >= 4 ? '#4ade80' : '#e2e8f0'));
          ctx.beginPath(); ctx.moveTo(px + 4.2, y + 9); ctx.lineTo(px + 9.2, y + 3.5); ctx.lineTo(px + 8.0, y + 10); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
        break;
      }

      case 'trap_mine_saper': {
        ctx.fillStyle = '#334155'; roundedRect(ctx, x + 3, y + h - 7.5, w - 6, 7.5, 3); ctx.fill();
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(x + w * 0.5, y + h - 7.5, 6, Math.PI, 0); ctx.fill(); ctx.stroke();
        const pulse = q === 'low' ? 0.9 : (0.55 + 0.45 * Math.sin(time * 7));
        ctx.fillStyle = `rgba(239, 68, 68, ${pulse.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(x + w * 0.5, y + h - 10.5, 2.5, 0, Math.PI * 2); ctx.fill();
        break;
      }

      case 'decor_king_statue': {
        ctx.fillStyle = '#64748b'; ctx.fillRect(x + 3, y + h - 13, w - 6, 13);
        ctx.fillStyle = '#94a3b8'; ctx.fillRect(x + 1.5, y + h - 15, w - 3, 3);
        ctx.fillStyle = '#fbbf24'; ctx.fillRect(x + w * 0.5 - 4.5, y + 12, 9, h - 27);
        ctx.beginPath(); ctx.arc(x + w * 0.5, y + 8.5, 4.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5 - 4, y + 5.5); ctx.lineTo(x + w * 0.5 - 2.5, y + 1);
        ctx.lineTo(x + w * 0.5, y + 4); ctx.lineTo(x + w * 0.5 + 2.5, y + 1);
        ctx.lineTo(x + w * 0.5 + 4, y + 5.5); ctx.closePath(); ctx.fill();
        break;
      }

      default: {
        ctx.fillStyle = '#475569'; roundedRect(ctx, x + 2, y + 2, w - 4, h - 4, 4); ctx.fill();
        ctx.strokeStyle = '#94a3b8'; ctx.stroke();
        break;
      }
    }

    if (q === 'ultra' && !isGhost) {
      drawStructureUltraOverlay(ctx, defId, x, y, w, h, level, time);
    }

    ctx.restore();
  }
  // === KONIEC CZĘŚCI 1/2 — WKLEJ CZĘŚĆ 2/2 BEZPOŚREDNIO PONIŻEJ ===
   // =========================================================================
  // 4. RYSOWANIE 19 KLAS GRACZA (W TYM 2 DLC, WETERAN, BUFFS, BURN/POISON)
  // =========================================================================
  function drawWaterRipples(ctx, cx, surfY, time, phase, quality) {
    if (quality === 'low') return;
    const r1 = 10 + Math.sin(time * 4.5 + phase) * 2.5;
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.lineWidth = quality === 'ultra' ? 1.8 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - r1, surfY);
    ctx.quadraticCurveTo(cx, surfY - 2, cx + r1, surfY);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
    ctx.beginPath();
    ctx.moveTo(cx - r1 * 0.7, surfY + 3.5);
    ctx.lineTo(cx + r1 * 0.7, surfY + 3.5);
    ctx.stroke();
    if (quality === 'ultra') {
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.38)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(cx, surfY + 1.5, r1 * 1.15, 2.8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawStatusParticlesOnEntity(ctx, cx, baseY, ent, time, quality) {
    if (quality === 'low' || !ent) return;
    const isBurn = (ent.burnTimer || 0) > 0;
    const isPoison = (ent.poisonTimer || 0) > 0;
    if (!isBurn && !isPoison) return;

    const cnt = quality === 'ultra' ? 3 : 2;
    ctx.save();
    if (isBurn) {
      for (let k = 0; k < cnt; k++) {
        const p = (time * 3.2 + k * 0.37 + (ent.id || 0) * 0.13) % 1;
        const fx = cx + Math.sin(time * 9 + k * 2.4 + (ent.id || 0)) * 6.5;
        const fy = baseY - 6 - p * 24;
        ctx.fillStyle = p < 0.45 ? `rgba(254, 240, 138, ${(1 - p).toFixed(2)})` : `rgba(249, 115, 22, ${(1 - p).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 2.5 - p * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (isPoison) {
      for (let k = 0; k < cnt; k++) {
        const p = (time * 2.1 + k * 0.41 + (ent.id || 0) * 0.21) % 1;
        const px = cx + Math.cos(time * 5 + k * 2.9 + (ent.id || 0)) * 7.0;
        const py = baseY - 5 - p * 22;
        ctx.strokeStyle = `rgba(74, 222, 128, ${((1 - p) * 0.9).toFixed(2)})`;
        ctx.fillStyle = `rgba(34, 197, 94, ${((1 - p) * 0.45).toFixed(2)})`;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(px, py, 1.8 + p * 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function resolveUnitPalette(role, skinId) {
    const pal = {
      tunic: '#3b82f6', tunicHi: '#60a5fa', trim: '#93c5fd', hat: '#78350f',
      cape: null, shoulder: '#94a3b8', belt: '#451a03', plume: null, glow: null
    };
    if (role === 'worker') { pal.tunic = '#0369a1'; pal.tunicHi = '#0284c7'; pal.trim = '#bae6fd'; pal.hat = '#92400e'; }
    else if (role === 'farmer') { pal.tunic = '#15803d'; pal.tunicHi = '#22c55e'; pal.trim = '#bbf7d0'; pal.hat = '#eab308'; }
    else if (role === 'miner') { pal.tunic = '#334155'; pal.tunicHi = '#475569'; pal.trim = '#fde047'; pal.hat = '#64748b'; }
    else if (role === 'knight') { pal.tunic = '#1d4ed8'; pal.tunicHi = '#3b82f6'; pal.trim = '#fbbf24'; pal.hat = '#cbd5e1'; pal.cape = '#1e3a8a'; }
    else if (role === 'archer') { pal.tunic = '#166534'; pal.tunicHi = '#16a34a'; pal.trim = '#fde68a'; pal.hat = '#14532d'; pal.cape = '#14532d'; }
    else if (role === 'pikeman') { pal.tunic = '#0369a1'; pal.tunicHi = '#0ea5e9'; pal.trim = '#e2e8f0'; pal.hat = '#94a3b8'; }
    else if (role === 'crossbowman') { pal.tunic = '#065f46'; pal.tunicHi = '#10b981'; pal.trim = '#fde047'; pal.hat = '#475569'; pal.cape = '#064e3b'; }
    else if (role === 'engineer') { pal.tunic = '#0f766e'; pal.tunicHi = '#14b8a6'; pal.trim = '#fb923c'; pal.hat = '#334155'; }
    else if (role === 'dlc_mine_sapper') {
      pal.tunic = '#3f3f46'; pal.tunicHi = '#52525b'; pal.trim = '#fb923c'; pal.hat = '#18181b';
      pal.cape = '#7c2d12'; pal.shoulder = '#f97316'; pal.plume = '#fde047'; pal.glow = 'rgba(251, 146, 60, 0.32)';
    }
    else if (role === 'dlc_royal_bannerman') {
      pal.tunic = '#4c1d95'; pal.tunicHi = '#6d28d9'; pal.trim = '#fde047'; pal.hat = '#e2e8f0';
      pal.cape = '#1d4ed8'; pal.shoulder = '#fde047'; pal.plume = '#f5d0fe'; pal.glow = 'rgba(192, 132, 252, 0.34)';
    }
    else if (role === 'commander') {
      pal.tunic = '#991b1b'; pal.tunicHi = '#dc2626'; pal.trim = '#fde047'; pal.hat = '#f8fafc';
      pal.cape = '#7f1d1d'; pal.shoulder = '#fbbf24'; pal.plume = '#fde047'; pal.glow = 'rgba(251, 191, 36, 0.34)';
    }
    else if (role === 'paladin') {
      pal.tunic = '#cbd5e1'; pal.tunicHi = '#f8fafc'; pal.trim = '#fbbf24'; pal.hat = '#f8fafc';
      pal.cape = '#1d4ed8'; pal.shoulder = '#fde047'; pal.plume = '#fbbf24'; pal.glow = 'rgba(253, 224, 71, 0.36)';
    }
    else if (role === 'cannoneer') { pal.tunic = '#7f1d1d'; pal.tunicHi = '#b91c1c'; pal.trim = '#fbbf24'; pal.hat = '#1e293b'; pal.cape = '#450a0a'; }
    else if (role === 'sky_hunter') {
      pal.tunic = '#0c4a6e'; pal.tunicHi = '#0284c7'; pal.trim = '#7dd3fc'; pal.hat = '#0369a1';
      pal.cape = '#082f49'; pal.shoulder = '#bae6fd'; pal.plume = '#38bdf8';
    }
    else if (role === 'battle_mage') {
      pal.tunic = '#4c1d95'; pal.tunicHi = '#7c3aed'; pal.trim = '#e879f9'; pal.hat = '#3b0764';
      pal.cape = '#2e1065'; pal.shoulder = '#c084fc'; pal.glow = 'rgba(192, 132, 252, 0.38)';
    }
    else if (role === 'tunnel_warden') {
      pal.tunic = '#78350f'; pal.tunicHi = '#b45309'; pal.trim = '#fde047'; pal.hat = '#475569';
      pal.cape = '#451a03'; pal.shoulder = '#cbd5e1';
    }
    else if (role === 'crown_champion') {
      pal.tunic = '#eab308'; pal.tunicHi = '#fef08a'; pal.trim = '#ffffff'; pal.hat = '#fde047';
      pal.cape = '#991b1b'; pal.shoulder = '#ffffff'; pal.plume = '#38bdf8'; pal.glow = 'rgba(254, 240, 138, 0.48)';
    }
    else if (role === 'merc_berserker') { pal.tunic = '#991b1b'; pal.tunicHi = '#dc2626'; pal.trim = '#fde047'; pal.hat = '#1e293b'; pal.cape = '#450a0a'; }
    else if (role === 'merc_crossbow') { pal.tunic = '#6d28d9'; pal.tunicHi = '#7c3aed'; pal.trim = '#fbbf24'; pal.hat = '#334155'; pal.cape = '#4c1d95'; }

    const skin = skinId && skinId !== 'default' ? UNIT_SKIN_MAP.get(skinId) : null;
    if (skin) {
      if (skin.tunic) pal.tunic = skin.tunic;
      if (skin.tunicHi) pal.tunicHi = skin.tunicHi;
      if (skin.trim) pal.trim = skin.trim;
      if (skin.hat) pal.hat = skin.hat;
      if (skin.cape) pal.cape = skin.cape;
      if (skin.shoulder) pal.shoulder = skin.shoulder;
      if (skin.belt) pal.belt = skin.belt;
      if (skin.plume) pal.plume = skin.plume;
      if (skin.glow) pal.glow = skin.glow;
    }
    return pal;
  }

  function drawUnitSpriteCore(ctx, role, face, isMoving, isSwimming, time, seedId, level = 1, skinId = 'default', opts = {}) {
    const pal = resolveUnitPalette(role, skinId);
    const lvl = Math.max(1, Number(level) || 1);
    const q = normalizeQuality(opts.quality || currentQuality);
    const isCommander = role === 'commander' || role === 'dlc_royal_bannerman';
    const isBannerman = role === 'dlc_royal_bannerman';
    const isChamp = role === 'crown_champion';
    const isSaperDlc = role === 'dlc_mine_sapper';
    const hasCape = Boolean(pal.cape || lvl >= 3 || isCommander || isChamp);
    const capeCol = pal.cape || (lvl >= 5 ? '#991b1b' : '#1e3a8a');

    if (q !== 'low' && !isSwimming && (pal.glow || lvl >= 6)) {
      const auraR = isCommander || isChamp ? 16.5 : 13.5;
      const pulse = 1 + Math.sin(time * 4.2 + seedId) * 0.08;
      if (q === 'ultra') {
        const ag = ctx.createRadialGradient(0, -15.5, 2, 0, -15.5, auraR * 1.3);
        ag.addColorStop(0, pal.glow || 'rgba(253, 224, 71, 0.30)');
        ag.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = ag;
        ctx.beginPath(); ctx.arc(0, -15.5, auraR * 1.3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = pal.glow || (lvl >= 8 ? 'rgba(56, 189, 248, 0.44)' : 'rgba(253, 224, 71, 0.36)');
      ctx.lineWidth = isCommander || isChamp || lvl >= 9 ? 2.1 : 1.5;
      ctx.beginPath(); ctx.arc(0, -15.5, auraR * pulse, 0, Math.PI * 2); ctx.stroke();
    }

    if ((isCommander || isChamp) && !isSwimming) {
      const px = -6 * face;
      const wave = q === 'low' ? 0 : Math.sin(time * 6.0 + seedId) * 2.5;
      ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(px, -6); ctx.lineTo(px, -44); ctx.stroke();
      ctx.fillStyle = isChamp ? '#38bdf8' : (isBannerman ? '#e879f9' : '#fde047');
      ctx.beginPath(); ctx.arc(px, -45, 2.4, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = isChamp ? '#1d4ed8' : (isBannerman ? '#6d28d9' : pal.tunicHi);
      ctx.beginPath();
      ctx.moveTo(px, -43);
      ctx.lineTo(px - 17 * face, -38.5 + wave * 0.5);
      ctx.lineTo(px - 13 * face, -33 + wave * 0.35);
      ctx.lineTo(px - 17 * face, -28 + wave * 0.5);
      ctx.lineTo(px, -29);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.1; ctx.stroke();
    }

    if (hasCape && !isSwimming && q !== 'low') {
      const sway = (isMoving ? Math.sin(time * 10 + seedId) * 2.2 : Math.sin(time * 2.6 + seedId) * 0.9);
      ctx.fillStyle = capeCol;
      ctx.beginPath();
      ctx.moveTo(-4 * face, -19);
      ctx.lineTo(-9.5 * face - sway * face * 0.5, -4);
      ctx.lineTo(-2 * face, -5.5);
      ctx.closePath(); ctx.fill();
      if (q === 'ultra') {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)'; ctx.lineWidth = 0.85; ctx.stroke();
      }
    }

    if (!isSwimming) {
      const step = opts.isJumping ? 2.8 : (isMoving ? Math.sin(time * 12 + seedId) * 3.1 : 0);
      ctx.strokeStyle = lvl >= 5 || role === 'paladin' || isChamp ? '#94a3b8' : '#1e293b';
      ctx.lineWidth = 3.0; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-2.4, -8); ctx.lineTo(-2.9 - step, -1);
      ctx.moveTo(2.4, -8);  ctx.lineTo(2.9 + step, -1);
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-4.3 - step, -2.2, 3.2, 2.2);
      ctx.fillRect(1.2 + step, -2.2, 3.2, 2.2);
    }

    if (q === 'low') {
      ctx.fillStyle = pal.tunic;
      ctx.fillRect(-6, -19.5, 12, 12.5);
    } else {
      const bodyG = ctx.createLinearGradient(-6, -20, 6, -7);
      bodyG.addColorStop(0, pal.tunicHi);
      bodyG.addColorStop(1, pal.tunic);
      ctx.fillStyle = bodyG;
      roundedRect(ctx, -6.4, -20, 12.8, 13, 3.2);
      ctx.fill();
    }

    if (q !== 'low' && (lvl >= 4 || role === 'knight' || role === 'paladin' || isCommander || isChamp || role === 'tunnel_warden' || isSaperDlc)) {
      ctx.fillStyle = lvl >= 6 ? 'rgba(254, 240, 138, 0.28)' : 'rgba(226, 232, 240, 0.18)';
      roundedRect(ctx, -4.6, -18.8, 9.2, 7.2, 2); ctx.fill();
    }

    ctx.fillStyle = pal.belt;
    ctx.fillRect(-6.2, -11.5, 12.4, 2.3);
    ctx.fillStyle = lvl >= 3 ? '#fde047' : '#cbd5e1';
    ctx.fillRect(-1.5, -11.6, 3.0, 2.5);

    if (q !== 'low') {
      ctx.strokeStyle = lvl >= 8 ? '#38bdf8' : (lvl >= 5 ? '#fef08a' : (lvl >= 3 ? '#fbbf24' : pal.trim));
      ctx.lineWidth = lvl >= 4 || role === 'paladin' || isCommander || isChamp ? 1.5 : 1.15;
      roundedRect(ctx, -6.4, -20, 12.8, 13, 3.2);
      ctx.stroke();

      if (q === 'ultra') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
        ctx.fillRect(-5.0 * face, -19.0, 1.6, 8.2);
      }
    }

    if (q !== 'low' && (lvl >= 3 || role === 'knight' || role === 'paladin' || isCommander || isChamp || role === 'tunnel_warden' || isSaperDlc || (skinId && skinId !== 'default'))) {
      ctx.fillStyle = lvl >= 6 ? '#fde047' : pal.shoulder;
      ctx.beginPath(); ctx.arc(-6.2, -17.5, 2.5, 0, Math.PI * 2); ctx.arc(6.2, -17.5, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)'; ctx.lineWidth = 0.7; ctx.stroke();
    }

    if (q === 'low') {
      ctx.fillStyle = '#fde68a';
      ctx.beginPath(); ctx.arc(0, -25, 5.2, 0, Math.PI * 2); ctx.fill();
    } else {
      const headG = ctx.createRadialGradient(-1.5 * face, -26.5, 1, 0, -25, 5.8);
      headG.addColorStop(0, '#fef3c7'); headG.addColorStop(1, '#f5d08a');
      ctx.fillStyle = headG;
      ctx.beginPath(); ctx.arc(0, -25, 5.4, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(face > 0 ? 1.6 : -3.4, -25.8, 1.8, 1.8);
    if (q !== 'low') {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(face > 0 ? 1.2 : -3.8, -27.0, 2.6, 0.8);
    }

    ctx.fillStyle = pal.hat;
    if (role === 'farmer') {
      ctx.fillRect(-8.8, -29.2, 17.6, 2.4);
      ctx.fillRect(-4.6, -32.6, 9.2, 3.8);
      ctx.fillStyle = pal.trim; ctx.fillRect(-4.6, -30.0, 9.2, 1.1);
    } else if (role === 'battle_mage') {
      ctx.fillRect(-8.5, -29, 17, 2.4);
      ctx.beginPath(); ctx.moveTo(-5.5, -29); ctx.lineTo(0, -39); ctx.lineTo(5.5, -29); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e879f9'; ctx.fillRect(-4.5, -31.2, 9, 1.8);
    } else if (role === 'sky_hunter') {
      ctx.beginPath(); ctx.arc(0, -26, 5.7, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#7dd3fc'; ctx.fillRect(face > 0 ? 0.5 : -4.5, -27.5, 4, 2.2);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.moveTo(-1, -31.5); ctx.lineTo(-6 * face, -36); ctx.lineTo(2 * face, -32); ctx.closePath(); ctx.fill();
    } else if (role === 'tunnel_warden') {
      ctx.beginPath(); ctx.arc(0, -26, 6.2, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#fef08a'; ctx.fillRect(face > 0 ? 2 : -5.5, -29.8, 3.5, 3);
      ctx.fillStyle = '#fbbf24'; ctx.fillRect(-6, -27, 12, 1.8);
    } else if (role === 'pikeman') {
      ctx.beginPath(); ctx.arc(0, -26, 5.7, Math.PI, 0); ctx.fill();
      ctx.fillStyle = lvl >= 5 ? '#fde047' : '#cbd5e1'; ctx.fillRect(-8.4, -27, 16.8, 2.2);
    } else if (role === 'engineer' || isSaperDlc) {
      ctx.beginPath(); ctx.arc(0, -26, 6.0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = isSaperDlc ? '#f97316' : '#fb923c'; ctx.fillRect(-4.8, -29, 9.6, 2.8);
      ctx.fillStyle = isSaperDlc ? '#fde047' : '#7dd3fc'; ctx.fillRect(-3.6, -28.7, 2.8, 1.9); ctx.fillRect(0.8, -28.7, 2.8, 1.9);
    } else if (role === 'paladin' || isCommander || isChamp) {
      ctx.beginPath(); ctx.arc(0, -26, 6.2, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#fde047'; ctx.fillRect(-6.0, -27.2, 12.0, 1.8);
      if (isCommander || isChamp) {
        ctx.beginPath();
        ctx.moveTo(-4, -31.5); ctx.lineTo(-3, -35.5); ctx.lineTo(0, -32.8); ctx.lineTo(3, -35.5); ctx.lineTo(4, -31.5);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = pal.plume || '#fbbf24';
      ctx.beginPath(); ctx.moveTo(0, -32); ctx.lineTo(-5 * face, -36.5); ctx.lineTo(3.5 * face, -32.5); ctx.closePath(); ctx.fill();
    } else if (role === 'cannoneer') {
      ctx.fillRect(-7.8, -29.2, 15.6, 2.6); ctx.fillRect(-5.2, -34, 10.4, 5.2);
      ctx.fillStyle = '#fbbf24'; ctx.fillRect(-2.2, -31, 4.4, 2.2);
    } else {
      ctx.beginPath(); ctx.arc(0, -26, 5.9, Math.PI, 0); ctx.fill();
      if (q !== 'low') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.beginPath(); ctx.arc(-1.8, -29.2, 1.7, 0, Math.PI * 2); ctx.fill();
      }
      if (role === 'miner') { ctx.fillStyle = '#fef08a'; ctx.fillRect(face > 0 ? 2.5 : -5.5, -29.6, 3.2, 2.8); }
      if (lvl >= 5 || pal.plume) {
        ctx.fillStyle = pal.plume || (lvl >= 7 ? '#fef08a' : '#f87171');
        ctx.beginPath(); ctx.moveTo(0, -31.5); ctx.lineTo(-4.5 * face, -35.8); ctx.lineTo(2.8 * face, -32); ctx.closePath(); ctx.fill();
      }
    }

    if (lvl >= 7 && q !== 'low') {
      ctx.fillStyle = lvl >= 9 ? '#38bdf8' : '#fef08a';
      ctx.beginPath(); ctx.arc(0, -35.8, 1.8, 0, Math.PI * 2); ctx.fill();
    }

    ctx.save();
    ctx.scale(face, 1);
    const bladeCol = lvl >= 8 ? '#7dd3fc' : (lvl >= 6 ? '#fef08a' : (lvl >= 4 ? '#f8fafc' : '#e2e8f0'));

    if (isSwimming) {
      const strokeAng = q === 'low' ? 0 : Math.sin(time * 9 + seedId) * 4;
      ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(4, -17); ctx.lineTo(10 + strokeAng, -16); ctx.stroke();
    } else if (role === 'battle_mage') {
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(7, -2); ctx.lineTo(9, -28); ctx.stroke();
      const orbP = 3.6 + (q === 'low' ? 0 : Math.sin(time * 8 + seedId) * 0.9);
      if (q !== 'low') {
        ctx.fillStyle = 'rgba(232, 121, 249, 0.45)';
        ctx.beginPath(); ctx.arc(9, -30, orbP + (q === 'ultra' ? 4.5 : 2.5), 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#e879f9'; ctx.beginPath(); ctx.arc(9, -30, orbP, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(8.3, -30.7, 1.4, 0, Math.PI * 2); ctx.fill();
    } else if (role === 'sky_hunter') {
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(6, -18, 8.2, -Math.PI * 0.62, Math.PI * 0.25); ctx.stroke();
      ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(2, -15); ctx.lineTo(14, -25); ctx.stroke();
    } else if (role === 'tunnel_warden') {
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(4, -10); ctx.lineTo(15, -22); ctx.stroke();
      ctx.fillStyle = '#fde047'; ctx.fillRect(11, -26, 8, 5);
      ctx.fillStyle = '#475569'; roundedRect(ctx, 2.5, -18, 6.2, 12, 2); ctx.fill();
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.4; ctx.stroke();
    } else if (isChamp) {
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(5, -12); ctx.lineTo(18, -27); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(6, -13); ctx.lineTo(17, -26); ctx.stroke();
      ctx.fillStyle = '#fef08a'; roundedRect(ctx, 3, -19.5, 7, 13.5, 2.2); ctx.fill();
      ctx.strokeStyle = '#1d4ed8'; ctx.lineWidth = 1.6; ctx.stroke();
    } else if (isCommander) {
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(5, -13); ctx.lineTo(16, -25); ctx.stroke();
      ctx.fillStyle = '#fbbf24'; ctx.fillRect(3.5, -15.5, 5.2, 2.4);
      ctx.fillStyle = pal.tunicHi; roundedRect(ctx, 2.5, -17.5, 6.2, 10.5, 2.2); ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.4; ctx.stroke();
    } else if (role === 'knight' || role === 'merc_berserker') {
      ctx.strokeStyle = bladeCol; ctx.lineWidth = role === 'merc_berserker' ? 3.0 : 2.4;
      ctx.beginPath(); ctx.moveTo(5.5, -13); ctx.lineTo(14.5, -23); ctx.stroke();
      if (role === 'knight') {
        ctx.fillStyle = pal.tunicHi; roundedRect(ctx, 4.2, -19, 5.5, 12.5, 2); ctx.fill();
        ctx.strokeStyle = opts.shieldUp ? '#fef08a' : '#fbbf24'; ctx.lineWidth = opts.shieldUp ? 1.8 : 1.3; ctx.stroke();
      } else {
        ctx.fillStyle = '#fbbf24'; ctx.fillRect(4.5, -16, 4.2, 6.0);
      }
    } else if (role === 'paladin') {
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(5.5, -13); ctx.lineTo(15, -23.5); ctx.stroke();
      ctx.fillStyle = '#f8fafc'; roundedRect(ctx, 3.5, -19.5, 6.6, 13, 2.2); ctx.fill();
      ctx.strokeStyle = opts.shieldUp ? '#38bdf8' : '#fbbf24'; ctx.lineWidth = 1.6; ctx.stroke();
    } else if (role === 'pikeman') {
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2.1;
      ctx.beginPath(); ctx.moveTo(-2, -10); ctx.lineTo(18.5, -22.5); ctx.stroke();
      ctx.fillStyle = bladeCol;
      ctx.beginPath(); ctx.moveTo(15, -20); ctx.lineTo(22.5, -25); ctx.lineTo(17.8, -18.5); ctx.closePath(); ctx.fill();
    } else if (role === 'engineer' || isSaperDlc) {
      ctx.fillStyle = isSaperDlc ? '#090d16' : '#1e293b'; ctx.beginPath(); ctx.arc(9.5, -14.5, isSaperDlc ? 4.4 : 3.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fb923c'; ctx.beginPath(); ctx.arc(10.5, -19.2, 2.4, 0, Math.PI * 2); ctx.fill();
      if (isSaperDlc) {
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(10.5, -19.2, 1.1, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2.1;
      ctx.beginPath(); ctx.moveTo(-5, -12); ctx.lineTo(-9, -19.5); ctx.stroke();
    } else if (role === 'archer') {
      ctx.strokeStyle = lvl >= 4 ? '#fbbf24' : '#d97706'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.arc(6.5, -14.5, 6.8, -Math.PI * 0.44, Math.PI * 0.44); ctx.stroke();
      ctx.strokeStyle = 'rgba(226,232,240,0.65)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(7.5, -21); ctx.lineTo(7.5, -8); ctx.stroke();
    } else if (role === 'crossbowman' || role === 'merc_crossbow') {
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(3, -14); ctx.lineTo(13.5, -14); ctx.stroke();
      ctx.strokeStyle = bladeCol; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(10, -19.5); ctx.lineTo(13, -14); ctx.lineTo(10, -8.5); ctx.stroke();
    } else if (role === 'cannoneer') {
      ctx.fillStyle = '#334155'; ctx.fillRect(3, -16.8, 13.5, 5.4);
      ctx.fillStyle = lvl >= 5 ? '#fde047' : '#94a3b8'; ctx.fillRect(14.5, -17.5, 2.8, 6.8);
      ctx.fillStyle = '#fb923c'; ctx.beginPath(); ctx.arc(4, -18, 2.1, 0, Math.PI * 2); ctx.fill();
    } else if (role === 'farmer') {
      ctx.strokeStyle = '#a16207'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(5, -10); ctx.lineTo(12.5, -19.5); ctx.stroke();
      ctx.strokeStyle = bladeCol; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(11.5, -18.5, 4.4, -Math.PI * 0.85, Math.PI * 0.15); ctx.stroke();
    } else if (role === 'miner') {
      ctx.strokeStyle = '#a16207'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(5.5, -11); ctx.lineTo(12.5, -18.5); ctx.stroke();
      ctx.strokeStyle = bladeCol; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(9.5, -20.8); ctx.lineTo(16, -15.5); ctx.stroke();
    } else if (role === 'worker') {
      const swing = opts.working && q !== 'low' ? Math.sin(time * 16 + seedId) * 5 : 0;
      ctx.strokeStyle = '#a16207'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(5.5, -11); ctx.lineTo(12, -18 + swing); ctx.stroke();
      ctx.fillStyle = bladeCol; ctx.fillRect(10, -20.5 + swing, 5.4, 3.8);
    }
    ctx.restore();
  }

  function drawUnit(ctx, u, time, isSelected, quality) {
    const q = normalizeQuality(quality || currentQuality);
    const ts = TILE_SIZE;
    const laneOff = ((u.id % 3) - 1) * 1.2;
    const cx = u.x * ts + ts * 0.5 + laneOff;
    const isSwimming = Boolean(u.inWater);
    const waterSurfY = u.y * ts + 4;
    const baseY = isSwimming ? (waterSurfY + 17) : ((u.y + 1) * ts);
    const isMoving = Math.abs(u.vx || 0) > 0.15;
    const bob = (q === 'low' || u.isJumping)
      ? 0
      : (isSwimming
          ? Math.sin(time * 4.8 + u.id) * 1.8
          : (u.falling ? 0 : (isMoving ? Math.abs(Math.sin(time * 11 + u.id)) * 2.2 : Math.sin(time * 2.5 + u.id) * 0.5)));
    const face = u.facing === -1 ? -1 : 1;

    if (q !== 'low' && (u.role === 'commander' || u.role === 'dlc_royal_bannerman') && !isSwimming) {
      ctx.save();
      const baseR = u.role === 'dlc_royal_bannerman' ? 6.0 : 6.5;
      const rad = (baseR + ((u.level || 1) - 1) * 0.5) * ts;
      ctx.strokeStyle = u.role === 'dlc_royal_bannerman' ? 'rgba(192, 132, 252, 0.24)' : (q === 'ultra' ? 'rgba(251, 191, 36, 0.26)' : 'rgba(251, 191, 36, 0.16)');
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(cx, baseY - 10, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(cx, baseY - bob);

    // Złota poświata pod stopami dla jednostek wzmocnionych Rogiem Zbiórki (E) / Aurą Dowódcy
    if (q !== 'low' && (u.buffTimer || 0) > 0 && !isSwimming) {
      const p = 0.55 + 0.45 * Math.sin(time * 6.5 + u.id);
      ctx.strokeStyle = `rgba(253, 224, 71, ${(0.45 + p * 0.35).toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(0, bob - 1, 11 + p * 2, 4.2, 0, 0, Math.PI * 2); ctx.stroke();
    }

    if (isSelected) {
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, -14, 14.5, 19, 0, 0, Math.PI * 2); ctx.stroke();
    }

    if (q !== 'low' && !isSwimming && !u.falling && !u.isJumping && u.formationRole === 'front') {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.ellipse(0, bob - 1, 9.5, 3.6, 0, 0, Math.PI * 2); ctx.stroke();
    }

    if (q !== 'low' && !isSwimming && !u.falling && !u.isJumping) {
      if (q === 'ultra') {
        const sg = ctx.createRadialGradient(0, bob, 1, 0, bob, 10.5);
        sg.addColorStop(0, 'rgba(0, 0, 0, 0.56)');
        sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.ellipse(0, bob, 11.0, 4.0, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
        ctx.beginPath(); ctx.ellipse(0, bob, 8.0, 3.0, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    if (isSwimming) {
      ctx.save();
      ctx.beginPath(); ctx.rect(-26, -50, 52, 34 + bob); ctx.clip();
    }

    drawUnitSpriteCore(ctx, u.role, face, isMoving && !u.falling, isSwimming, time, u.id, u.level || 1, u.skinId || 'default', {
      shieldUp: u.formationRole === 'front',
      working: Boolean(u.isBuildingNow),
      isJumping: Boolean(u.isJumping),
      quality: q
    });

    if (isSwimming) ctx.restore();
    ctx.restore();

    if (isSwimming) drawWaterRipples(ctx, cx, waterSurfY + 1, time, u.id, q);
    drawStatusParticlesOnEntity(ctx, cx, baseY, u, time, q);

    const barBaseY = isSwimming ? waterSurfY : baseY - 14;
    if ((u.level || 1) > 1) {
      const lvl = u.level || 1;
      ctx.fillStyle = lvl >= 8 ? '#e879f9' : (lvl >= 6 ? '#38bdf8' : '#fde047');
      const cnt = Math.min(6, lvl - 1);
      for (let k = 0; k < cnt; k++) ctx.fillRect(cx - (cnt * 3.8) * 0.5 + k * 3.8, barBaseY - 22, 2.6, 2.6);
    }

    // Złota Odznaka Weterana nad głową (>= 10 zabójstw)
    if ((u.kills || 0) >= 10 && q !== 'low') {
      const sy = barBaseY - (u.hp < u.maxHp ? 32 : 27);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(cx, sy - 4); ctx.lineTo(cx + 1.4, sy - 1.2); ctx.lineTo(cx + 4, sy - 1.2);
      ctx.lineTo(cx + 1.9, sy + 0.6); ctx.lineTo(cx + 2.7, sy + 3.4);
      ctx.lineTo(cx, sy + 1.7); ctx.lineTo(cx - 2.7, sy + 3.4);
      ctx.lineTo(cx - 1.9, sy + 0.6); ctx.lineTo(cx - 4, sy - 1.2); ctx.lineTo(cx - 1.4, sy - 1.2);
      ctx.closePath(); ctx.fill();
    }

    if (u.hp < u.maxHp) {
      drawHpBar(ctx, cx - 11, barBaseY - 27, 22, 4, u.hp / Math.max(1, u.maxHp), '#22c55e');
    }
    if (u.contractSec > 0 && u.contractMax > 0) {
      drawHpBar(ctx, cx - 11, barBaseY - 32.5, 22, 3.5, u.contractSec / u.contractMax, '#f43f5e');
    }
  }

  // =========================================================================
  // 5. RYSOWANIE 47 TYPÓW WROGÓW (KOPUŁY ULTRA, BURN/POISON, T2-T4)
  // =========================================================================
  function drawEnemySpriteCore(ctx, kind, isSwimming, time, seedId, fireAnim = 0, tier = 1, quality = currentQuality) {
    const q = normalizeQuality(quality);

    if (kind === 'war_balloon' || kind === 'bomb_zeppelin' || kind === 'sky_dreadnought' || kind === 'drop_balloon') {
      const isHeavy = kind === 'bomb_zeppelin' || kind === 'sky_dreadnought';
      const isDread = kind === 'sky_dreadnought';
      const rx = isDread ? 30 : (isHeavy ? 24 : 16);
      const ry = isDread ? 16 : (isHeavy ? 13 : 16);
      const sway = q === 'low' ? 0 : Math.sin(time * 2.5 + seedId) * 2;

      ctx.save();
      ctx.translate(0, sway);
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-rx * 0.45, -16); ctx.lineTo(-7, -3); ctx.moveTo(rx * 0.45, -16); ctx.lineTo(7, -3); ctx.stroke();

      ctx.fillStyle = isDread ? '#334155' : '#5c3114';
      roundedRect(ctx, isDread ? -15 : -9, -7, isDread ? 30 : 18, 9, 2); ctx.fill();
      ctx.strokeStyle = isDread ? '#fbbf24' : '#b45309'; ctx.lineWidth = 1.2; ctx.stroke();

      const bg = ctx.createRadialGradient(-4, -28, 3, 0, -24, rx);
      if (isDread) { bg.addColorStop(0, '#475569'); bg.addColorStop(1, '#0f172a'); }
      else if (kind === 'bomb_zeppelin') { bg.addColorStop(0, '#b91c1c'); bg.addColorStop(1, '#450a0a'); }
      else if (kind === 'drop_balloon') { bg.addColorStop(0, '#0f766e'); bg.addColorStop(1, '#134e4a'); }
      else { bg.addColorStop(0, '#991b1b'); bg.addColorStop(1, '#3f1d0b'); }
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.ellipse(0, -24, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = isDread ? '#fde047' : '#f87171'; ctx.lineWidth = 1.5; ctx.stroke();

      ctx.strokeStyle = 'rgba(254, 240, 138, 0.32)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-rx, -24); ctx.lineTo(rx, -24); ctx.stroke();
      if (q === 'ultra') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.20)';
        ctx.beginPath(); ctx.ellipse(-rx * 0.25, -24 - ry * 0.45, rx * 0.44, ry * 0.22, -0.15, 0, Math.PI * 2); ctx.fill();
      }
      if (isHeavy) {
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath(); ctx.moveTo(rx - 2, -24); ctx.lineTo(rx + 9, -31); ctx.lineTo(rx + 9, -17); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2;
        const prop = q === 'low' ? 4 : Math.sin(time * 24) * 5;
        ctx.beginPath(); ctx.moveTo(rx + 9, -24 - prop); ctx.lineTo(rx + 9, -24 + prop); ctx.stroke();
      }
      if (isDread) {
        ctx.fillStyle = '#1e293b'; ctx.fillRect(-19, -4, 7, 3.5);
        ctx.fillStyle = '#fb923c'; ctx.beginPath(); ctx.arc(0, -24, 3.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      return;
    }

    if (kind === 'sky_glider' || kind === 'sky_raider') {
      const wingFlap = q === 'low' ? 0 : Math.sin(time * 9 + seedId) * 3;
      ctx.fillStyle = kind === 'sky_raider' ? '#581c87' : '#7f1d1d';
      ctx.beginPath(); ctx.moveTo(-18, -14 + wingFlap); ctx.lineTo(0, -26); ctx.lineTo(18, -14 + wingFlap); ctx.lineTo(0, -18); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = kind === 'sky_raider' ? '#e879f9' : '#fbbf24'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#1e293b'; roundedRect(ctx, -4, -15, 8, 10, 2); ctx.fill();
      ctx.fillStyle = '#fca5a5'; ctx.beginPath(); ctx.arc(0, -18, 3.6, 0, Math.PI * 2); ctx.fill();
      return;
    }

    if (kind === 'drill_engine') {
      const spin = q === 'low' ? 0 : Math.sin(time * 26 + seedId) * 2.5;
      ctx.fillStyle = '#334155'; roundedRect(ctx, -16, -20, 34, 16, 3); ctx.fill();
      ctx.strokeStyle = '#f97316'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath(); ctx.moveTo(-16, -19); ctx.lineTo(-34, -12 + spin * 0.4); ctx.lineTo(-16, -5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-21, -17); ctx.lineTo(-21, -7); ctx.moveTo(-26, -15); ctx.lineTo(-26, -9); ctx.stroke();
      ctx.fillStyle = '#0f172a'; ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(-9, -4, 4.5, 0, Math.PI * 2); ctx.arc(0, -4, 4.5, 0, Math.PI * 2); ctx.arc(9, -4, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      return;
    }

    if (kind === 'ram' || kind === 'iron_ram') {
      const isIron = kind === 'iron_ram';
      ctx.fillStyle = isIron ? '#334155' : '#5c2b10';
      ctx.beginPath(); ctx.moveTo(-22, -23); ctx.lineTo(0, -35); ctx.lineTo(22, -23); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = isIron ? '#fde047' : '#94a3b8'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = isIron ? '#1e293b' : '#451a03';
      roundedRect(ctx, -20, -23, 40, 17, 3); ctx.fill();
      ctx.strokeStyle = isIron ? '#fb923c' : '#ef4444'; ctx.lineWidth = 1.6; ctx.stroke();
      const thrust = q === 'low' ? 0 : Math.sin(time * 7 + seedId) * 2.5;
      ctx.fillStyle = isIron ? '#475569' : '#78350f'; ctx.fillRect(-31 - thrust, -15, 17, 6.5);
      ctx.fillStyle = isIron ? '#fde047' : '#cbd5e1'; ctx.fillRect(-34 - thrust, -17, 7, 10);
      ctx.fillStyle = '#1e293b'; ctx.strokeStyle = '#b45309'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(-11, -4, 5.5, 0, Math.PI * 2); ctx.arc(11, -4, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      return;
    }

    if (kind === 'catapult' || kind === 'trebuchet' || kind === 'war_cannon') {
      const isTreb = kind === 'trebuchet';
      const isCan = kind === 'war_cannon';
      ctx.fillStyle = isCan ? '#334155' : '#5c3114'; ctx.fillRect(-20, -13, 40, 8);
      ctx.strokeStyle = isCan ? '#fb923c' : '#b45309'; ctx.lineWidth = 1.3; ctx.strokeRect(-20, -13, 40, 8);
      if (isCan) {
        ctx.fillStyle = '#0f172a';
        ctx.save(); ctx.translate(-2, -17); ctx.rotate(-0.18);
        ctx.fillRect(-20, -5, 32, 10);
        ctx.fillStyle = '#fbbf24'; ctx.fillRect(-22, -6, 4, 12); ctx.fillRect(2, -5.5, 3, 11);
        ctx.restore();
      } else {
        ctx.fillStyle = '#78350f'; ctx.fillRect(-10, isTreb ? -36 : -26, 6, isTreb ? 25 : 15);
        const armAng = fireAnim > 0 ? (-1.25 + (1 - fireAnim) * 0.8) : 0.42;
        ctx.save(); ctx.translate(-4, isTreb ? -24 : -12); ctx.rotate(armAng);
        ctx.strokeStyle = '#a16207'; ctx.lineWidth = isTreb ? 4.5 : 4;
        ctx.beginPath(); ctx.moveTo(-8, 4); ctx.lineTo(isTreb ? 28 : 22, isTreb ? -20 : -16); ctx.stroke();
        if (isTreb) { ctx.fillStyle = '#475569'; ctx.fillRect(-13, 2, 9, 9); }
        ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(isTreb ? 28 : 23, isTreb ? -20 : -17, 5.5, 0, Math.PI * 2); ctx.fill();
        if (fireAnim <= 0.1) { ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(isTreb ? 28 : 23, isTreb ? -22 : -19, 4.0, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      }
      ctx.fillStyle = '#1e293b'; ctx.strokeStyle = '#d97706'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(-12, -4.5, 5.8, 0, Math.PI * 2); ctx.arc(12, -4.5, 5.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      return;
    }

    if (kind === 'siege_tower' || kind === 'iron_bastion_wagon') {
      const isWagon = kind === 'iron_bastion_wagon';
      const hT = isWagon ? 38 : 54;
      ctx.fillStyle = isWagon ? '#1e293b' : '#451a03'; ctx.fillRect(-18, -hT, 36, hT - 6);
      ctx.strokeStyle = isWagon ? '#38bdf8' : '#92400e'; ctx.lineWidth = 1.8; ctx.strokeRect(-18, -hT, 36, hT - 6);
      ctx.fillStyle = '#475569'; ctx.fillRect(-19, -hT, 5, hT - 6);
      ctx.fillStyle = '#090d16'; ctx.fillRect(-7, -hT + 10, 14, 7);
      if (isWagon) {
        ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(0, -hT - 7, 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-1.5, -hT - 8.5, 2.2, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#78350f'; ctx.fillRect(-21, -48, 4, 18);
        ctx.fillRect(-16, -59, 8, 5); ctx.fillRect(-4, -59, 8, 5); ctx.fillRect(8, -59, 8, 5);
        ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(10, -59); ctx.lineTo(10, -72); ctx.stroke();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath(); ctx.moveTo(10, -71); ctx.lineTo(-4, -67); ctx.lineTo(10, -63); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#0f172a'; ctx.strokeStyle = '#b45309'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(-11, -4.5, 5.5, 0, Math.PI * 2); ctx.arc(11, -4.5, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      return;
    }

    if (kind === 'wolf_rider' || kind === 'armored_lancer' || kind === 'war_boar') {
      const gallop = q === 'low' ? 0 : Math.sin(time * 16 + seedId) * 3.5;
      const isLancer = kind === 'armored_lancer';
      const isBoar = kind === 'war_boar';
      ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-10, -8); ctx.lineTo(-13 + gallop, 0); ctx.moveTo(-5, -8); ctx.lineTo(-4 - gallop, 0);
      ctx.moveTo(7, -8);   ctx.lineTo(9 - gallop, 0);  ctx.moveTo(11, -8); ctx.lineTo(13 + gallop, 0);
      ctx.stroke();

      ctx.fillStyle = isLancer ? '#1e293b' : (isBoar ? '#5c3114' : '#334155');
      roundedRect(ctx, -14, -16, 26, isBoar ? 11 : 9, 4); ctx.fill();
      if (isLancer) { ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.2; ctx.stroke(); }
      ctx.fillStyle = isBoar ? '#78350f' : '#475569';
      ctx.beginPath(); ctx.moveTo(-13, -15); ctx.lineTo(-21, -12); ctx.lineTo(-15, -9); ctx.closePath(); ctx.fill();
      if (isBoar) { ctx.strokeStyle = '#fef3c7'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-18, -10); ctx.lineTo(-23, -14); ctx.stroke(); }
      ctx.fillStyle = '#ef4444'; ctx.fillRect(-18, -14, 2, 1.8);

      ctx.fillStyle = isLancer ? '#0f172a' : '#7f1d1d'; roundedRect(ctx, -4, -26, 10, 11, 2); ctx.fill();
      ctx.fillStyle = isLancer ? '#94a3b8' : '#fca5a5'; ctx.beginPath(); ctx.arc(1, -30, 4.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(1, -31, 4.8, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = isLancer ? '#fde047' : '#cbd5e1'; ctx.lineWidth = isLancer ? 2.4 : 1.8;
      ctx.beginPath(); ctx.moveTo(4, -21); ctx.lineTo(isLancer ? -28 : -22, -24); ctx.stroke();
      return;
    }

    const isMegaBoss = kind === 'boss_emperor' || kind === 'boss_titan' || kind === 'boss_archmage';
    const isBoss = kind === 'boss' || isMegaBoss;
    const isJugg = kind === 'juggernaut' || kind === 'iron_colossus' || kind === 'executioner' || kind === 'berserker_enemy';
    const isDome = kind === 'aegis_bearer' || kind === 'dome_archon' || kind === 'boss_archmage';
    const isBurrower = kind === 'mole_sapper' || kind === 'tunnel_breaker';
    const sc = isMegaBoss ? 1.52 : (kind === 'boss' ? 1.38 : (isJugg ? 1.24 : 1.0));

    ctx.save();
    ctx.scale(sc, sc);

    if (!isSwimming) {
      const step = q === 'low' ? 0 : Math.sin(time * 11 + seedId) * 3;
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = isJugg ? 3.5 : 2.8;
      ctx.beginPath(); ctx.moveTo(-2.4, -8); ctx.lineTo(-2.8 - step, 0); ctx.moveTo(2.4, -8); ctx.lineTo(2.8 + step, 0); ctx.stroke();
    }

    let bodyCol = '#7f1d1d';
    let rimCol = '#f87171';
    if (kind === 'boss_emperor') { bodyCol = '#1e1b4b'; rimCol = '#fde047'; }
    else if (kind === 'boss_titan') { bodyCol = '#18181b'; rimCol = '#fb923c'; }
    else if (kind === 'boss_archmage') { bodyCol = '#3b0764'; rimCol = '#38bdf8'; }
    else if (kind === 'boss') { bodyCol = '#450a0a'; rimCol = '#fbbf24'; }
    else if (isDome) { bodyCol = '#0c4a6e'; rimCol = '#38bdf8'; }
    else if (isBurrower) { bodyCol = '#5c3114'; rimCol = '#fbbf24'; }
    else if (kind === 'iron_colossus') { bodyCol = '#1e293b'; rimCol = '#fbbf24'; }
    else if (kind === 'executioner') { bodyCol = '#27272a'; rimCol = '#dc2626'; }
    else if (kind === 'berserker_enemy') { bodyCol = '#991b1b'; rimCol = '#fb923c'; }
    else if (kind === 'assassin') { bodyCol = '#090d16'; rimCol = '#a855f7'; }
    else if (kind === 'war_mage' || kind === 'necromancer') { bodyCol = '#4c1d95'; rimCol = '#e879f9'; }
    else if (kind === 'banner_orc') { bodyCol = '#7f1d1d'; rimCol = '#fde047'; }
    else if (kind === 'plague_thrower') { bodyCol = '#14532d'; rimCol = '#84cc16'; }
    else if (kind === 'spear_breaker') { bodyCol = '#334155'; rimCol = '#fb923c'; }
    else if (kind === 'juggernaut') { bodyCol = '#0f172a'; rimCol = '#ef4444'; }
    else if (kind === 'shieldbearer' || kind === 'tower_shield_elite') { bodyCol = '#334155'; rimCol = '#cbd5e1'; }
    else if (kind === 'archer_enemy') { bodyCol = '#3b0764'; rimCol = '#c084fc'; }
    else if (kind === 'heavy_crossbow' || kind === 'sniper_enemy') { bodyCol = '#1e1b4b'; rimCol = '#f43f5e'; }
    else if (kind === 'enemy_builder') { bodyCol = '#713f12'; rimCol = '#fbbf24'; }
    else if (kind === 'sapper' || kind === 'bomb_runner') { bodyCol = '#3f3f46'; rimCol = '#fb923c'; }
    else if (kind === 'pyromancer') { bodyCol = '#9a3412'; rimCol = '#fde047'; }
    else if (kind === 'war_shaman') { bodyCol = '#14532d'; rimCol = '#4ade80'; }

    if (kind === 'enemy_builder') {
      ctx.fillStyle = '#92400e'; ctx.fillRect(5, -24, 5.5, 16);
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1; ctx.strokeRect(5, -24, 5.5, 16);
    }
    if (kind === 'banner_orc' || kind === 'boss_emperor') {
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(6, -6); ctx.lineTo(6, -38); ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.moveTo(6, -37); ctx.lineTo(18, -33); ctx.lineTo(6, -28); ctx.closePath(); ctx.fill();
    }

    ctx.fillStyle = bodyCol;
    roundedRect(ctx, isJugg || isBoss ? -8 : -6.5, -19.5, isJugg || isBoss ? 16 : 13, 12.5, 3);
    ctx.fill();
    ctx.strokeStyle = tier >= 3 ? '#fde047' : rimCol;
    ctx.lineWidth = isJugg || isBoss || tier >= 2 ? 1.7 : 1.3;
    ctx.stroke();

    if (q === 'ultra') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fillRect(isJugg || isBoss ? -6.5 : -5.0, -18.5, 2.0, 8.0);
    }

    ctx.fillStyle = '#090d16'; ctx.fillRect(isJugg || isBoss ? -7.8 : -6.2, -11.5, isJugg || isBoss ? 15.6 : 12.4, 2);

    ctx.fillStyle = isJugg ? '#1e293b' : (kind === 'assassin' ? '#18181b' : '#fca5a5');
    ctx.beginPath(); ctx.arc(0, -24.5, 5.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = isDome ? '#38bdf8' : (kind === 'war_shaman' || kind === 'plague_thrower' ? '#4ade80' : '#dc2626');
    ctx.fillRect(-3.5, -25.5, 2.2, 1.8);

    ctx.fillStyle = isDome ? '#0369a1' : (isBurrower ? '#78350f' : (kind === 'archer_enemy' ? '#581c87' : '#1f2937'));
    ctx.beginPath(); ctx.arc(0, -25.8, 5.8, Math.PI, 0); ctx.fill();

    if (isBurrower) { ctx.fillStyle = '#fde047'; ctx.fillRect(-5.5, -29.2, 3.2, 2.8); }
    if (isBoss || kind === 'war_shaman' || tier >= 4) {
      ctx.strokeStyle = isBoss ? '#fbbf24' : '#a7f3d0'; ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.moveTo(-5, -28.5); ctx.lineTo(-8.5, -34.5); ctx.moveTo(5, -28.5); ctx.lineTo(8.5, -34.5); ctx.stroke();
    }

    if (!isSwimming) {
      if (isDome) {
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(-9, -2); ctx.lineTo(-9, -29); ctx.stroke();
        const p = 3.8 + (q === 'low' ? 0 : Math.sin(time * 9 + seedId) * 0.9);
        ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(-9, -31, p, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-9.6, -31.8, 1.4, 0, Math.PI * 2); ctx.fill();
      } else if (isBurrower) {
        ctx.strokeStyle = '#a16207'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(-4, -11); ctx.lineTo(-14, -19); ctx.stroke();
        ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(-10, -22); ctx.lineTo(-18, -16); ctx.stroke();
      } else if (kind === 'shieldbearer' || kind === 'tower_shield_elite') {
        ctx.fillStyle = kind === 'tower_shield_elite' ? '#1e293b' : '#475569';
        roundedRect(ctx, -13, -23, 7.5, 21, 2); ctx.fill();
        ctx.strokeStyle = kind === 'tower_shield_elite' ? '#fde047' : '#e2e8f0'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = '#ef4444'; ctx.fillRect(-11, -15, 3.8, 5);
        ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.7;
        ctx.beginPath(); ctx.moveTo(-4, -14); ctx.lineTo(-17, -23); ctx.stroke();
      } else if (kind === 'archer_enemy') {
        ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(-6.5, -15, 6.8, Math.PI * 0.58, Math.PI * 1.42); ctx.stroke();
      } else if (kind === 'heavy_crossbow' || kind === 'sniper_enemy') {
        ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(-3, -14); ctx.lineTo(-16, -14); ctx.stroke();
        ctx.strokeStyle = kind === 'sniper_enemy' ? '#fde047' : '#f43f5e'; ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.moveTo(-11, -20); ctx.lineTo(-14.5, -14); ctx.lineTo(-11, -8); ctx.stroke();
      } else if (kind === 'war_mage' || kind === 'necromancer') {
        ctx.strokeStyle = '#4c1d95'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(-9, -2); ctx.lineTo(-9, -28); ctx.stroke();
        ctx.fillStyle = kind === 'necromancer' ? '#4ade80' : '#e879f9';
        ctx.beginPath(); ctx.arc(-9, -30, 3.6, 0, Math.PI * 2); ctx.fill();
      } else if (kind === 'enemy_builder') {
        const swing = fireAnim > 0 && q !== 'low' ? Math.sin(time * 18) * 5 : 0;
        ctx.strokeStyle = '#a16207'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-5, -11); ctx.lineTo(-13, -19 + swing); ctx.stroke();
        ctx.fillStyle = '#cbd5e1'; ctx.fillRect(-16, -21 + swing, 6, 4);
      } else if (kind === 'sapper' || kind === 'bomb_runner') {
        ctx.fillStyle = '#7c2d12'; ctx.fillRect(-12, -16, 7.5, 8.5);
        ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 1.2; ctx.strokeRect(-12, -16, 7.5, 8.5);
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(-8.5, -18.5, 2.4, 0, Math.PI * 2); ctx.fill();
      } else if (kind === 'pyromancer' || kind === 'plague_thrower') {
        ctx.fillStyle = kind === 'plague_thrower' ? '#84cc16' : '#f97316';
        ctx.beginPath(); ctx.arc(-10, -17, 3.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(-10, -21, 2.5, 0, Math.PI * 2); ctx.fill();
      } else if (kind === 'war_shaman') {
        ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(-9, -2); ctx.lineTo(-9, -28); ctx.stroke();
        const pulse = 3.2 + (q === 'low' ? 0 : Math.sin(time * 8) * 1.0);
        ctx.fillStyle = '#4ade80'; ctx.beginPath(); ctx.arc(-9, -30, pulse, 0, Math.PI * 2); ctx.fill();
      } else if (isJugg) {
        ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(-4, -11); ctx.lineTo(-16, -25); ctx.stroke();
        ctx.fillStyle = '#334155'; ctx.fillRect(-21, -29, 9.5, 6.5);
        ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1.2; ctx.strokeRect(-21, -29, 9.5, 6.5);
      } else {
        ctx.strokeStyle = isBoss ? '#fde047' : '#e2e8f0'; ctx.lineWidth = isBoss ? 3 : 2;
        ctx.beginPath(); ctx.moveTo(-5.5, -13); ctx.lineTo(-15, -22); ctx.stroke();
      }
    }

    if (kind === 'climber') {
      ctx.strokeStyle = '#d97706'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(5.5, -27); ctx.lineTo(5.5, -6); ctx.moveTo(10, -27); ctx.lineTo(10, -6); ctx.stroke();
    }

    ctx.restore();
  }

  function drawEnemy(ctx, e, time, isSelected, world, quality) {
    const q = normalizeQuality(quality || currentQuality);
    const ts = TILE_SIZE;
    const laneOff = ((e.id % 3) - 1) * 1.2;
    const cx = e.x * ts + ts * 0.5 + laneOff;
    const isFlying = Boolean(e.isFlying);
    const isVehicle = Boolean(e.isVehicle);
    const isMounted = Boolean(e.isCavalry);
    const isSwimming = Boolean(e.inWater && !isVehicle && !isFlying);
    const waterSurfY = e.y * ts + 4;
    const baseY = isSwimming ? (waterSurfY + 17) : ((e.y + 1) * ts);
    const bob = (q === 'low' || e.isJumping)
      ? 0
      : (isFlying
          ? Math.sin(time * 3.0 + e.id) * 3.2
          : (e.falling ? 0 : (isVehicle
              ? (Math.abs(e.vx || 0) > 0.1 ? Math.abs(Math.sin(time * 7 + e.id)) * 1.2 : 0)
              : (isSwimming ? Math.sin(time * 4.5 + e.id) * 1.8 : Math.abs(Math.sin(time * (isMounted ? 14 : 9.5) + e.id)) * 2))));

    if (q !== 'low' && isFlying && world) {
      const gx = clamp(Math.round(e.x), 0, world.width - 1);
      const groundPy = world.surfaceY[gx] * ts;
      ctx.fillStyle = q === 'ultra' ? 'rgba(0, 0, 0, 0.36)' : 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath(); ctx.ellipse(cx, groundPy + 2, isVehicle ? 22 : 13, 3.8, 0, 0, Math.PI * 2); ctx.fill();
    }

    if ((e.domeHp || 0) > 0 && (e.domeRadius || 0) > 0) {
      const rPx = e.domeRadius * ts;
      const domeY = baseY - 14;
      ctx.save();
      if (q === 'low') {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(cx, domeY, rPx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else {
        const pulse = 0.88 + Math.sin(time * 5 + e.id) * 0.12;
        const dg = ctx.createRadialGradient(cx, domeY, rPx * 0.25, cx, domeY, rPx);
        dg.addColorStop(0, 'rgba(56, 189, 248, 0.04)');
        dg.addColorStop(0.75, 'rgba(56, 189, 248, 0.16)');
        dg.addColorStop(1, `rgba(125, 211, 252, ${(0.48 * pulse).toFixed(2)})`);
        ctx.fillStyle = dg;
        ctx.beginPath(); ctx.arc(cx, domeY, rPx, 0, Math.PI * 2); ctx.fill();

        if (q === 'ultra') {
          ctx.save();
          ctx.beginPath(); ctx.arc(cx, domeY, rPx, 0, Math.PI * 2); ctx.clip();
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.18)';
          ctx.lineWidth = 1.0;
          const step = 16;
          const drift = (time * 14) % step;
          for (let gx = -rPx; gx <= rPx; gx += step) {
            ctx.beginPath(); ctx.moveTo(cx + gx, domeY - rPx); ctx.lineTo(cx + gx + 12, domeY + rPx); ctx.stroke();
          }
          for (let gy = -rPx + drift; gy <= rPx; gy += step) {
            ctx.beginPath(); ctx.moveTo(cx - rPx, domeY + gy); ctx.lineTo(cx + rPx, domeY + gy); ctx.stroke();
          }
          ctx.restore();

          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = `rgba(56, 189, 248, ${(0.36 * pulse).toFixed(2)})`;
          ctx.lineWidth = 5.5;
          ctx.beginPath(); ctx.arc(cx, domeY, rPx, 0, Math.PI * 2); ctx.stroke();
          ctx.globalCompositeOperation = 'source-over';
        }

        ctx.strokeStyle = `rgba(125, 211, 252, ${(0.82 * pulse).toFixed(2)})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.arc(cx, domeY, rPx, 0, Math.PI * 2); ctx.stroke();

        ctx.strokeStyle = 'rgba(192, 132, 252, 0.38)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.arc(cx, domeY, rPx * 0.88, time * 0.8, time * 0.8 + Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(cx, baseY - bob);

    const tier = e.tier || 1;
    if (q !== 'low' && tier >= 2 && !isSwimming) {
      const tCol = tier >= 4 ? 'rgba(232, 121, 249, 0.55)' : (tier === 3 ? 'rgba(251, 191, 36, 0.50)' : 'rgba(248, 113, 113, 0.42)');
      ctx.strokeStyle = tCol; ctx.lineWidth = tier >= 3 ? 2.0 : 1.4;
      ctx.beginPath(); ctx.ellipse(0, -15, isVehicle ? 24 : 13, isVehicle ? 20 : 17, 0, 0, Math.PI * 2); ctx.stroke();
    }

    if (isSelected) {
      ctx.strokeStyle = '#f87171'; ctx.lineWidth = 2.2;
      const rx = isVehicle || isFlying ? 26 : (isMounted ? 22 : (e.kind.indexOf('boss') === 0 || e.kind === 'juggernaut' ? 20 : 14));
      const ry = e.kind === 'siege_tower' ? 36 : (isVehicle || isFlying ? 24 : (e.kind.indexOf('boss') === 0 ? 28 : 18));
      const cyOff = e.kind === 'siege_tower' ? -30 : -15;
      ctx.beginPath(); ctx.ellipse(0, cyOff, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    }

    if (q !== 'low' && !isSwimming && !e.falling && !isFlying && !e.isJumping) {
      ctx.fillStyle = q === 'ultra' ? 'rgba(0,0,0,0.48)' : 'rgba(0,0,0,0.36)';
      ctx.beginPath(); ctx.ellipse(0, bob, isVehicle ? 21 : (isMounted ? 16 : 8.5), 3.3, 0, 0, Math.PI * 2); ctx.fill();
    }

    if (isSwimming) {
      ctx.save();
      ctx.beginPath(); ctx.rect(-24, -46, 48, 30 + bob); ctx.clip();
    }

    drawEnemySpriteCore(ctx, e.kind, isSwimming, time, e.id, e.fireAnim || 0, tier, q);

    if (q !== 'low' && (e.slowTimer || 0) > 0 && !isSwimming) {
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.75)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(0, -2, 10, 3.5, 0, 0, Math.PI * 2); ctx.stroke();
    }

    if (isSwimming) ctx.restore();
    ctx.restore();

    if (isSwimming) drawWaterRipples(ctx, cx, waterSurfY + 1, time, e.id, q);
    drawStatusParticlesOnEntity(ctx, cx, baseY, e, time, q);

    let barW = 24;
    let barY = isSwimming ? (waterSurfY - 24) : (baseY - 38);
    if (e.kind === 'siege_tower') { barW = 46; barY = baseY - 78; }
    else if (isFlying) { barW = 38; barY = baseY - 46; }
    else if (isVehicle) { barW = 42; barY = baseY - 42; }
    else if (e.kind.indexOf('boss') === 0) { barW = 44; barY = baseY - 58; }
    else if (e.kind === 'juggernaut' || e.kind === 'iron_colossus') { barW = 34; barY = baseY - 48; }
    else if (isMounted) { barW = 32; barY = baseY - 42; }

    drawHpBar(ctx, cx - barW * 0.5, barY, barW, barW > 30 ? 5 : 4, e.hp / Math.max(1, e.maxHp), '#ef4444');

    if ((e.domeHp || 0) > 0 && (e.domeMaxHp || 0) > 0) {
      drawHpBar(ctx, cx - barW * 0.5, barY - 5.5, barW, 3.8, e.domeHp / e.domeMaxHp, '#38bdf8');
    }
    if (tier >= 2) {
      const cnt = tier - 1;
      ctx.fillStyle = tier >= 4 ? '#e879f9' : (tier === 3 ? '#fde047' : '#fb923c');
      const sy = (e.domeHp || 0) > 0 ? barY - 10 : barY - 5.5;
      for (let k = 0; k < cnt; k++) ctx.fillRect(cx - (cnt * 4.5) * 0.5 + k * 4.5, sy, 3.2, 3.2);
    }
    if (e.kind === 'enemy_builder' && e.buildProgress > 0) {
      drawHpBar(ctx, cx - 13, barY - 6, 26, 3.5, e.buildProgress, '#fbbf24');
    }
  }

  // =========================================================================
  // 6. GENERATORY MINIATUREK I PORTRETÓW HD DO UI
  // =========================================================================
  const thumbCache = new Map();

  function getStructureThumbnail(defId, wTiles = 1, hTiles = 1, dir = 1, level = 1) {
    const key = `st_${defId}_${wTiles}x${hTiles}_${dir}_L${level}`;
    if (thumbCache.has(key)) return thumbCache.get(key);
    const size = 48;
    const off = makeOffscreen(size, size, (g) => {
      if (defId === 'bridge_wood' || defId === 'enemy_bridge' || defId === 'trap_pitfall') {
        drawStructure(g, defId, 5, 20, 38, 22, { dir, level, time: 0.4, quality: 'medium' });
        return;
      }
      const aspect = wTiles / hTiles;
      let dw = 34; let dh = 34;
      if (aspect > 1) dh = Math.round(34 / aspect);
      else if (aspect < 1) dw = Math.round(34 * aspect);
      const dx = Math.round((size - dw) * 0.5);
      const dy = Math.round(size - dh - 4);
      drawStructure(g, defId, dx, dy, dw, dh, { dir, level, time: 0.4, quality: 'medium' });
    }, 3);
    const url = off.canvas.toDataURL('image/png');
    thumbCache.set(key, url);
    return url;
  }

  function getUnitPortrait(role, level = 1, skinId = 'default') {
    const cleanSkin = skinId || 'default';
    const key = `u_${role}_L${level}_${cleanSkin}`;
    if (thumbCache.has(key)) return thumbCache.get(key);
    const size = 56;
    const off = makeOffscreen(size, size, (g) => {
      g.save();
      if (role === 'commander' || role === 'dlc_royal_bannerman' || role === 'crown_champion') {
        g.translate(size * 0.54, size - 6); g.scale(0.96, 0.96);
      } else {
        g.translate(size * 0.46, size - 7); g.scale(1.16, 1.16);
      }
      drawUnitSpriteCore(g, role, 1, false, false, 0.25, 1, level, cleanSkin, { quality: 'ultra' });
      g.restore();
    }, 3);
    const url = off.canvas.toDataURL('image/png');
    thumbCache.set(key, url);
    return url;
  }

  function getEnemyPortrait(kind, tier = 1) {
    const key = `e_${kind}_T${tier}`;
    if (thumbCache.has(key)) return thumbCache.get(key);
    const size = 56;
    const off = makeOffscreen(size, size, (g) => {
      g.save();
      if (kind === 'siege_tower') { g.translate(size * 0.5, size - 4); g.scale(0.72, 0.72); }
      else if (kind === 'war_balloon' || kind === 'bomb_zeppelin' || kind === 'sky_dreadnought' || kind === 'drop_balloon') { g.translate(size * 0.5, size - 8); g.scale(0.78, 0.78); }
      else if (kind === 'ram' || kind === 'iron_ram' || kind === 'catapult' || kind === 'trebuchet' || kind === 'war_cannon' || kind === 'drill_engine' || kind === 'iron_bastion_wagon') { g.translate(size * 0.52, size - 8); g.scale(0.84, 0.84); }
      else if (kind === 'wolf_rider' || kind === 'armored_lancer' || kind === 'war_boar') { g.translate(size * 0.52, size - 7); g.scale(1.0, 1.0); }
      else if (kind.indexOf('boss') === 0 || kind === 'juggernaut' || kind === 'iron_colossus') { g.translate(size * 0.52, size - 6); g.scale(0.88, 0.88); }
      else { g.translate(size * 0.54, size - 7); g.scale(1.14, 1.14); }
      drawEnemySpriteCore(g, kind, false, 0.2, 1, 0, tier, 'ultra');
      g.restore();
    }, 3);
    const url = off.canvas.toDataURL('image/png');
    thumbCache.set(key, url);
    return url;
  }

  // =========================================================================
  // 7. ZAMEK KRÓLA, OBÓZ WROGA I RADAR SEJSMICZNY PODKOPÓW
  // =========================================================================
  function drawThroneKeep(ctx, world, defense, time, quality) {
    const q = normalizeQuality(quality || currentQuality);
    const ts = TILE_SIZE;
    const baseX = world.kingX * ts;
    const groundY = world.kingGroundY * ts;
    const keepW = ts * 5.2;
    const keepH = ts * 5.0;
    const left = baseX - ts * 2.0;
    const top = groundY - keepH;

    if (q === 'ultra') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
      ctx.fillRect(left - 12, groundY - 4, keepW + 30, 8);
    }

    const grad = ctx.createLinearGradient(left, top, left, groundY);
    grad.addColorStop(0, '#3b4a61'); grad.addColorStop(1, '#1e293b');
    ctx.fillStyle = grad;
    ctx.fillRect(left, top, keepW, keepH);

    if (q === 'ultra') {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)'; ctx.lineWidth = 1;
      for (let ry = top + 12; ry < groundY; ry += 12) {
        ctx.beginPath(); ctx.moveTo(left, ry); ctx.lineTo(left + keepW, ry); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(254, 249, 195, 0.14)';
      ctx.fillRect(left + 2, top + 2, 4, keepH - 4);
    }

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
    if (q === 'ultra') {
      const kg = ctx.createRadialGradient(cx, groundY - 30, 4, cx, groundY - 30, 46);
      kg.addColorStop(0, 'rgba(251, 191, 36, 0.30)');
      kg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = kg;
      ctx.beginPath(); ctx.arc(cx, groundY - 30, 46, 0, Math.PI * 2); ctx.fill();
    }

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

    const wave = q === 'low' ? 0 : Math.sin(time * 4.5) * 3;
    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx, top - 32); ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.moveTo(cx, top - 31); ctx.lineTo(cx + 26, top - 24 + wave * 0.5); ctx.lineTo(cx, top - 17); ctx.closePath(); ctx.fill();

    if (defense && defense.throne) {
      const ratio = defense.throne.hp / Math.max(1, defense.throne.maxHp);
      drawHpBar(ctx, cx - 46, top - 44, 92, 8, ratio, ratio > 0.45 ? '#fbbf24' : '#ef4444');
    }
  }

  function drawEnemyCamp(ctx, world, defense, time, quality) {
    const q = normalizeQuality(quality || currentQuality);
    const ts = TILE_SIZE;
    const x = world.spawnX * ts;
    const y = world.spawnGroundY * ts;
    const captured = Boolean(defense && defense.campCaptured);

    if (captured) {
      ctx.fillStyle = '#1f2937'; ctx.fillRect(x - 14, y - 5, 56, 5);
      ctx.fillStyle = '#475569'; ctx.fillRect(x + 2, y - 14, 24, 14);
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.6; ctx.strokeRect(x + 2, y - 14, 24, 14);

      const wave = q === 'low' ? 0 : Math.sin(time * 5.0) * 3.5;
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(x + 14, y - 14); ctx.lineTo(x + 14, y - 78); ctx.stroke();
      ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(x + 14, y - 80, 3.6, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.moveTo(x + 14, y - 76); ctx.lineTo(x + 54, y - 66 + wave * 0.6);
      ctx.lineTo(x + 46, y - 56 + wave * 0.4); ctx.lineTo(x + 54, y - 47 + wave * 0.6);
      ctx.lineTo(x + 14, y - 48); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.6; ctx.stroke();
      return;
    }

    if (q === 'ultra') {
      const eg = ctx.createRadialGradient(x + 14, y - 14, 4, x + 14, y - 14, 62);
      eg.addColorStop(0, 'rgba(220, 38, 38, 0.30)');
      eg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = eg;
      ctx.beginPath(); ctx.arc(x + 14, y - 14, 62, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = '#450a0a';
    ctx.beginPath(); ctx.moveTo(x - 16, y); ctx.lineTo(x + 14, y - 42); ctx.lineTo(x + 44, y); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1.6; ctx.stroke();

    const wave = q === 'low' ? 0 : Math.sin(time * 5.2) * 3;
    ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - 16, y); ctx.lineTo(x - 16, y - 52); ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.moveTo(x - 16, y - 51); ctx.lineTo(x - 42, y - 44 + wave * 0.5); ctx.lineTo(x - 16, y - 37); ctx.closePath(); ctx.fill();

    if (defense && defense.phase === 'victory_march' && defense.campHp !== undefined) {
      drawHpBar(ctx, x - 20, y - 62, 68, 7, defense.campHp / Math.max(1, defense.campMaxHp || 600), '#ef4444');
    }
  }

  function drawSeismicRadar(ctx, world, defense, time) {
    if (!defense || !Array.isArray(defense.enemies)) return;
    const ts = TILE_SIZE;

    for (let i = 0; i < defense.enemies.length; i++) {
      const e = defense.enemies[i];
      if (!e || e.hp <= 0 || !e.isBurrower) continue;
      if (e.burrowState !== 'digging_down' && e.burrowState !== 'underground' && e.burrowState !== 'surfacing') continue;

      const gx = clamp(Math.round(e.x), 0, world.width - 1);
      const surfPy = world.surfaceY[gx] * ts;
      const cx = e.x * ts + ts * 0.5;
      const pulse = (time * 2.6 + e.id * 0.7) % 1;

      ctx.save();
      ctx.strokeStyle = `rgba(251, 146, 60, ${(1 - pulse) * 0.85})`;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(cx, surfPy + 1, 8 + pulse * 24, 3 + pulse * 6, 0, 0, Math.PI * 2);
      ctx.stroke();

      const hop = Math.abs(Math.sin(time * 14 + e.id)) * 7;
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(cx - 5, surfPy - 3 - hop, 3, 3);
      ctx.fillRect(cx + 3, surfPy - 2 - hop * 0.7, 2.5, 2.5);

      const wy = surfPy - 24 - Math.sin(time * 7 + e.id) * 3;
      ctx.fillStyle = 'rgba(220, 38, 38, 0.90)';
      ctx.beginPath();
      ctx.moveTo(cx, wy - 9); ctx.lineTo(cx + 9, wy + 6); ctx.lineTo(cx - 9, wy + 6);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.3; ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 1.1, wy - 4, 2.2, 5.5);
      ctx.fillRect(cx - 1.1, wy + 2.8, 2.2, 2.0);
      ctx.restore();
    }
  }

  // =========================================================================
  // 8. WARSTWY TŁA, STADA PTAKÓW, ŁUNA PRZED FALĄ, KAUSTYKA I ATMOSFERA ULTRA
  // =========================================================================
  function drawSkyBirds(ctx, viewW, viewH, camX, time, quality) {
    if (quality === 'low') return;
    const flocks = quality === 'ultra' ? 2 : 1;
    ctx.save();
    for (let f = 0; f < flocks; f++) {
      const spd = f === 0 ? 18 : 11;
      const baseX = (((time * spd + f * 390 - camX * (f === 0 ? 0.08 : 0.04)) % (viewW + 180)) + (viewW + 180)) % (viewW + 180) - 90;
      const baseY = viewH * (f === 0 ? 0.22 : 0.31) + Math.sin(time * 0.6 + f * 2) * 14;
      const count = f === 0 ? 5 : 4;
      ctx.strokeStyle = f === 0 ? 'rgba(15, 23, 42, 0.62)' : 'rgba(30, 41, 59, 0.42)';
      ctx.lineWidth = f === 0 ? 1.5 : 1.1;

      for (let b = 0; b < count; b++) {
        const bx = baseX - b * (f === 0 ? 15 : 11);
        const by = baseY + Math.abs(b - 2) * 5 + Math.sin(time * 2.5 + b) * 3;
        const flap = Math.sin(time * (8.5 + f * 1.5) + b * 1.1) * (f === 0 ? 3.5 : 2.5);
        const span = f === 0 ? 5.2 : 3.6;
        ctx.beginPath();
        ctx.moveTo(bx - span, by - flap);
        ctx.quadraticCurveTo(bx - span * 0.4, by - 2.2, bx, by);
        ctx.quadraticCurveTo(bx + span * 0.4, by - 2.2, bx + span, by - flap);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawSkyAndParallax(ctx, viewW, viewH, camera, isWave, isVictory, prepSec, time, quality) {
    if (quality === 'low') {
      ctx.fillStyle = isVictory ? '#1e4268' : (isWave ? '#240b18' : '#183154');
      ctx.fillRect(0, 0, viewW, viewH);
      return;
    }

    const sky = ctx.createLinearGradient(0, 0, 0, viewH);
    if (isVictory) {
      sky.addColorStop(0, '#0a1c38'); sky.addColorStop(0.5, '#26588a'); sky.addColorStop(1, '#789bc2');
    } else if (isWave) {
      sky.addColorStop(0, '#0b0410'); sky.addColorStop(0.45, '#3b0e20'); sky.addColorStop(1, '#1e101c');
    } else {
      sky.addColorStop(0, '#071022'); sky.addColorStop(0.48, '#1b3a66'); sky.addColorStop(0.84, '#3e648c'); sky.addColorStop(1, '#5d7c99');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewW, viewH);

    // Narastająca czerwona łuna na prawym horyzoncie w ostatnich 10s przed falą!
    if (!isWave && !isVictory && prepSec > 0 && prepSec <= 10) {
      const warnRatio = clamp((10 - prepSec) / 10, 0, 1);
      const pulse = 0.72 + 0.28 * Math.sin(time * 7);
      const lg = ctx.createRadialGradient(viewW * 0.96, viewH * 0.58, 12, viewW * 0.96, viewH * 0.58, viewW * 0.52);
      lg.addColorStop(0, `rgba(220, 38, 38, ${(0.34 * warnRatio * pulse).toFixed(2)})`);
      lg.addColorStop(0.55, `rgba(185, 28, 28, ${(0.14 * warnRatio * pulse).toFixed(2)})`);
      lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    const camX = camera ? camera.x : 0;
    const orbX = viewW * 0.78 - camX * 0.022;
    const orbY = viewH * 0.18;

    if (quality === 'ultra') {
      for (let i = 0; i < 48; i++) {
        const sx = ((hash2D(i, 7) * (viewW + 120) - camX * 0.015) % (viewW + 120) + (viewW + 120)) % (viewW + 120) - 60;
        const sy = hash2D(i, 19) * viewH * 0.42;
        const a = (isWave ? 0.25 : 0.48) * (0.4 + 0.6 * Math.sin(time * 2.2 + i * 1.7));
        ctx.fillStyle = `rgba(241, 245, 249, ${a.toFixed(2)})`;
        ctx.fillRect(sx, sy, i % 3 === 0 ? 1.8 : 1.2, i % 3 === 0 ? 1.8 : 1.2);
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let r = 0; r < 5; r++) {
        const ang = 2.08 + r * 0.14 + Math.sin(time * 0.35 + r) * 0.025;
        const len = Math.max(viewW, viewH) * 0.95;
        const spread = 0.045 + (r % 2) * 0.018;
        const rg = ctx.createRadialGradient(orbX, orbY, 10, orbX, orbY, len);
        if (isWave) {
          rg.addColorStop(0, 'rgba(239, 68, 68, 0.14)');
          rg.addColorStop(0.5, 'rgba(185, 28, 28, 0.045)');
          rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        } else {
          rg.addColorStop(0, 'rgba(254, 243, 199, 0.16)');
          rg.addColorStop(0.5, 'rgba(251, 191, 36, 0.05)');
          rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        }
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(orbX, orbY);
        ctx.lineTo(orbX + Math.cos(ang - spread) * len, orbY + Math.sin(ang - spread) * len);
        ctx.lineTo(orbX + Math.cos(ang + spread) * len, orbY + Math.sin(ang + spread) * len);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    const orbRad = quality === 'ultra' ? 78 : 54;
    const orbGrad = ctx.createRadialGradient(orbX, orbY, 4, orbX, orbY, orbRad);
    orbGrad.addColorStop(0, isWave ? '#fecaca' : '#fffbeb');
    orbGrad.addColorStop(0.28, isWave ? 'rgba(239,68,68,0.52)' : 'rgba(251,191,36,0.44)');
    orbGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = orbGrad;
    ctx.beginPath(); ctx.arc(orbX, orbY, orbRad, 0, Math.PI * 2); ctx.fill();

    if (quality === 'ultra') {
      for (let c = 0; c < 6; c++) {
        const cw = 120 + (c % 3) * 65;
        const ch = 22 + (c % 2) * 10;
        const speed = 4 + (c % 3) * 2.4;
        const cx = (((c * 240 + time * speed - camX * 0.05) % (viewW + cw * 2)) + (viewW + cw * 2)) % (viewW + cw * 2) - cw;
        const cy = viewH * (0.12 + (c % 4) * 0.08);
        ctx.fillStyle = isWave ? 'rgba(127, 29, 29, 0.16)' : 'rgba(241, 245, 249, 0.12)';
        ctx.beginPath();
        ctx.ellipse(cx, cy, cw * 0.5, ch * 0.5, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + cw * 0.24, cy + 5, cw * 0.34, ch * 0.44, 0, 0, Math.PI * 2);
        ctx.ellipse(cx - cw * 0.22, cy + 4, cw * 0.30, ch * 0.40, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const layers = [
        { mult: 0.06, step: 140, baseH: 155, amp: 95, col: isWave ? '#1d0a17' : '#162c4d', snow: !isWave },
        { mult: 0.12, step: 110, baseH: 115, amp: 70, col: isWave ? '#260d1b' : '#12243f', snow: false },
        { mult: 0.20, step: 78,  baseH: 74,  amp: 42, col: isWave ? '#180812' : '#0e1b30', snow: false }
      ];
      for (let l = 0; l < layers.length; l++) {
        const ly = layers[l];
        const px = -camX * ly.mult;
        ctx.fillStyle = ly.col;
        ctx.beginPath();
        ctx.moveTo(0, viewH);
        const peaks = [];
        for (let sx = -ly.step; sx <= viewW + ly.step * 2; sx += ly.step) {
          const idx = Math.floor((sx - px) / ly.step);
          const xPos = idx * ly.step + px;
          const peakH = ly.baseH + Math.abs(Math.sin(idx * 1.7 + l * 2.3)) * ly.amp;
          const py = viewH - peakH;
          ctx.lineTo(xPos, py);
          if (ly.snow) peaks.push([xPos, py]);
        }
        ctx.lineTo(viewW, viewH); ctx.closePath(); ctx.fill();

        if (ly.snow && peaks.length > 0) {
          ctx.fillStyle = 'rgba(226, 232, 240, 0.26)';
          for (let p = 0; p < peaks.length; p++) {
            const [mx, my] = peaks[p];
            ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx - 22, my + 24); ctx.lineTo(mx + 22, my + 24); ctx.closePath(); ctx.fill();
          }
        }
      }

      const mist = ctx.createLinearGradient(0, viewH * 0.52, 0, viewH);
      mist.addColorStop(0, 'rgba(0,0,0,0)');
      mist.addColorStop(1, isWave ? 'rgba(153, 27, 27, 0.16)' : 'rgba(148, 197, 255, 0.15)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, viewH * 0.52, viewW, viewH * 0.48);
    } else {
      const pxFar = -camX * 0.12;
      ctx.fillStyle = isWave ? '#230e1c' : '#162844';
      ctx.beginPath();
      ctx.moveTo(0, viewH);
      for (let sx = -120; sx <= viewW + 160; sx += 110) {
        const idx = Math.floor((sx - pxFar) / 110);
        const peak = 115 + Math.abs(Math.sin(idx * 1.9)) * 75;
        ctx.lineTo(sx, viewH - peak);
      }
      ctx.lineTo(viewW, viewH); ctx.closePath(); ctx.fill();
    }

    if (!isWave) {
      drawSkyBirds(ctx, viewW, viewH, camX, time, quality);
    }
  }

  function drawUltraWaterTile(ctx, px, py, ts, isTopWater, x, y, time) {
    const wg = ctx.createLinearGradient(px, py, px, py + ts);
    if (isTopWater) {
      wg.addColorStop(0, 'rgba(14, 165, 233, 0.88)');
      wg.addColorStop(1, 'rgba(3, 105, 161, 0.94)');
    } else {
      wg.addColorStop(0, 'rgba(3, 105, 161, 0.94)');
      wg.addColorStop(1, 'rgba(12, 74, 110, 0.98)');
    }
    ctx.fillStyle = wg;
    ctx.fillRect(px, py + (isTopWater ? 2.5 : 0), ts + 0.6, ts + 0.6 - (isTopWater ? 2.5 : 0));

    const caust = Math.sin(time * 2.8 + x * 1.3 + y * 0.9) * 3.5;
    ctx.fillStyle = 'rgba(186, 230, 253, 0.20)';
    ctx.beginPath();
    ctx.moveTo(px + 4 + caust, py + 4);
    ctx.lineTo(px + 10 + caust, py + 4);
    ctx.lineTo(px + 6 - caust * 0.6, py + ts - 2);
    ctx.lineTo(px + 2 - caust * 0.6, py + ts - 2);
    ctx.closePath();
    ctx.fill();

    if (isTopWater) {
      const waveY = py + 3.2 + Math.sin(time * 3.4 + x * 0.85) * 1.6;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.90)';
      ctx.fillRect(px, waveY, ts + 0.4, 2.4);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.fillRect(px + 4, waveY + 0.4, ts * 0.45, 1.0);
    } else if (((x * 13 + y * 7) % 5) === 0) {
      const by = py + ts - (((time * 9 + x * 5) % ts));
      ctx.fillStyle = 'rgba(224, 242, 254, 0.44)';
      ctx.beginPath(); ctx.arc(px + 10 + Math.sin(time * 3 + x) * 2, by, 1.3, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawUltraTerrainDetailPass(ctx, world, minX, maxX, minY, maxY, time) {
    const ts = TILE_SIZE;
    const isSolid = (t) => t !== TILES.AIR && t !== TILES.WATER;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const fog = world.getFog(x, y);
        if (fog === FOG.HIDDEN) continue;
        const tid = world.getTile(x, y);
        const px = x * ts;
        const py = y * ts;

        if (tid === TILES.AIR) {
          const below = world.getTile(x, y + 1);
          if (below === TILES.GRASS) {
            const sway = Math.sin(time * 2.4 + x * 0.65) * 2.2;
            const h1 = 4 + (x % 3) * 1.8;
            ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(px + 4, py + ts); ctx.quadraticCurveTo(px + 4 + sway * 0.5, py + ts - h1 * 0.6, px + 3 + sway, py + ts - h1);
            ctx.moveTo(px + 12, py + ts); ctx.quadraticCurveTo(px + 12 + sway * 0.6, py + ts - h1 * 0.7, px + 13 + sway, py + ts - h1 - 1.5);
            ctx.moveTo(px + 19, py + ts); ctx.quadraticCurveTo(px + 19 + sway * 0.5, py + ts - h1 * 0.5, px + 20 + sway, py + ts - h1 + 0.5);
            ctx.stroke();

            if ((x % 7) === 2) {
              ctx.fillStyle = (x % 14 === 2) ? '#fde047' : '#f472b6';
              ctx.beginPath(); ctx.arc(px + 13 + sway, py + ts - h1 - 2, 1.6, 0, Math.PI * 2); ctx.fill();
            }
          }

          if (y >= world.surfaceY[x]) {
            const topTid = world.getTile(x, y - 1);
            const leftSolid = isSolid(world.getTile(x - 1, y));
            const rightSolid = isSolid(world.getTile(x + 1, y));
            const topSolid = isSolid(topTid);
            const botSolid = isSolid(below);

            ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
            if (topSolid) ctx.fillRect(px, py, ts, 4.6);
            if (botSolid) ctx.fillRect(px, py + ts - 3.6, ts, 3.6);
            if (leftSolid) ctx.fillRect(px, py, 3.6, ts);
            if (rightSolid) ctx.fillRect(px + ts - 3.6, py, 3.6, ts);

            if (topSolid && !botSolid && ((x * 29 + y * 13) % 7) === 0) {
              const stH = 5 + ((x + y) % 5);
              ctx.fillStyle = topTid === TILES.GRANITE ? '#3b364d' : '#475569';
              ctx.beginPath();
              ctx.moveTo(px + 7, py); ctx.lineTo(px + 10.5, py + stH); ctx.lineTo(px + 14, py);
              ctx.closePath(); ctx.fill();
            }
          }
        } else if (fog === FOG.VISIBLE && (tid === TILES.ORE_GOLD || tid === TILES.ORE_CRYSTAL)) {
          const gl = Math.sin(time * 4.5 + x * 2.1 + y * 3.7);
          if (gl > 0.72) {
            const a = (gl - 0.72) / 0.28;
            const gx = px + 6 + ((x * 7 + y * 5) % 12);
            const gy = py + 6 + ((x * 3 + y * 11) % 12);
            ctx.fillStyle = tid === TILES.ORE_CRYSTAL
              ? `rgba(245, 208, 254, ${a.toFixed(2)})`
              : `rgba(255, 251, 235, ${a.toFixed(2)})`;
            ctx.fillRect(gx - 2.5, gy - 0.6, 5, 1.2);
            ctx.fillRect(gx - 0.6, gy - 2.5, 1.2, 5);
          }
        }
      }
    }
  }

  function drawUltraAtmosphere(ctx, viewW, viewH, isWave, isVictory, time) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const count = isWave ? 36 : 26;
    for (let i = 0; i < count; i++) {
      const seed = i * 17.3;
      const spdX = isWave ? -36 - (i % 5) * 12 : 9 + (i % 4) * 5;
      const spdY = isWave ? -18 - (i % 4) * 9 : Math.sin(time * 0.9 + seed) * 10;
      const px = (((hash2D(i, 41) * viewW + time * spdX) % viewW) + viewW) % viewW;
      const py = (((hash2D(i, 83) * viewH + time * spdY) % viewH) + viewH) % viewH;
      const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 3.4 + seed));
      const r = isWave ? (1.2 + (i % 3) * 0.6) : (1.5 + (i % 2) * 0.8);
      ctx.fillStyle = isWave
        ? `rgba(251, 146, 60, ${(0.55 * pulse).toFixed(2)})`
        : (isVictory
            ? `rgba(253, 224, 71, ${(0.52 * pulse).toFixed(2)})`
            : `rgba(254, 240, 138, ${(0.44 * pulse).toFixed(2)})`);
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // =========================================================================
  // 9. ROZSZERZONA INTERAKTYWNA MINIMAPA 2D (WYKOPY, USZKODZENIA, FLAGA ZBIÓRKI)
  // =========================================================================
  function renderMinimap(canvasEl, session, camera, time = 0, opts = {}) {
    if (!canvasEl || !session || !session.world) return;
    const g = canvasEl.getContext('2d');
    if (!g) return;

    const w = canvasEl.width;
    const h = canvasEl.height;
    const world = session.world;
    const sx = w / world.width;
    const sy = h / world.height;

    g.fillStyle = session.defense.phase === 'active' ? '#1c0c18' : '#0d1a2e';
    g.fillRect(0, 0, w, h);

    const stepY = world.height > 72 ? 2 : 1;
    for (let x = 0; x < world.width; x++) {
      const px = Math.floor(x * sx);
      const pw = Math.max(1, Math.ceil(sx));
      for (let y = 0; y < world.height; y += stepY) {
        const fog = world.getFog(x, y);
        if (fog === FOG.HIDDEN) {
          g.fillStyle = '#05070d';
          g.fillRect(px, Math.floor(y * sy), pw, Math.max(1, Math.ceil(sy * stepY)));
          continue;
        }
        const tid = world.getTile(x, y);
        if (tid === TILES.AIR) {
          if (y >= world.surfaceY[x]) {
            g.fillStyle = '#1d161b';
            g.fillRect(px, Math.floor(y * sy), pw, Math.max(1, Math.ceil(sy * stepY)));
          }
          continue;
        }
        if (tid === TILES.GRASS) g.fillStyle = '#22c55e';
        else if (tid === TILES.WATER) g.fillStyle = '#0284c7';
        else if (tid === TILES.DIRT || tid === TILES.CLAY) g.fillStyle = '#5c3c24';
        else if (tid === TILES.ORE_GOLD || tid === TILES.ORE_CRYSTAL) g.fillStyle = '#facc15';
        else if (tid === TILES.ORE_IRON) g.fillStyle = '#38bdf8';
        else if (tid === TILES.BEDROCK) g.fillStyle = '#090d16';
        else g.fillStyle = '#3f4b5e';
        g.fillRect(px, Math.floor(y * sy), pw, Math.max(1, Math.ceil(sy * stepY)));
      }
    }

    // Zaznaczenia kopania na minimapie
    if (world.digOrders && world.digOrders.size > 0) {
      world.digOrders.forEach((ord) => {
        g.fillStyle = ord.auto ? 'rgba(56, 189, 248, 0.72)' : 'rgba(251, 191, 36, 0.90)';
        g.fillRect(ord.x * sx, ord.y * sy, Math.max(1.5, sx), Math.max(1.5, sy));
      });
    }

    // Zamek Króla i Obóz Wroga
    g.fillStyle = '#fbbf24';
    g.fillRect(Math.max(0, (world.kingX - 2) * sx), Math.max(0, (world.kingGroundY - 5) * sy), Math.max(4, 5 * sx), Math.max(5, 5 * sy));

    g.fillStyle = session.defense.campCaptured ? '#38bdf8' : '#ef4444';
    g.fillRect((world.spawnX - 1) * sx, Math.max(0, (world.spawnGroundY - 4) * sy), Math.max(4, 4 * sx), Math.max(4, 4 * sy));

    // Budowle gracza (uszkodzone < 65% HP migają na żółto-pomarańczowo)
    const dmgPulse = Math.sin(time * 8) > 0;
    world.structures.forEach((st) => {
      if (st.defId === 'mine_shaft' || st.defId === 'torch_post') return;
      const isDmg = !st.underConstruction && st.defId !== 'enemy_bridge' && st.maxHp > 0 && (st.hp / st.maxHp) < 0.65;
      if (st.defId === 'enemy_bridge') g.fillStyle = '#f87171';
      else if (st.underConstruction) g.fillStyle = '#d97706';
      else if (isDmg && dmgPulse) g.fillStyle = '#fb923c';
      else g.fillStyle = '#cbd5e1';
      g.fillRect(st.x * sx, (st.y - st.h + 1) * sy, Math.max(1.8, st.w * sx), Math.max(1.8, st.h * sy));
    });

    // Złota Flaga Zbiórki na minimapie
    if (opts && opts.rallyPoint) {
      const rx = opts.rallyPoint.x * sx;
      const ry = opts.rallyPoint.y * sy;
      g.fillStyle = '#fde047';
      g.fillRect(rx - 0.8, Math.max(1, ry - 6), 1.6, 7);
      g.beginPath();
      g.moveTo(rx + 0.8, Math.max(1, ry - 6));
      g.lineTo(rx + 5.5, Math.max(1, ry - 4));
      g.lineTo(rx + 0.8, Math.max(1, ry - 2));
      g.closePath();
      g.fill();
    }

    // Jednostki gracza
    g.fillStyle = '#38bdf8';
    for (let i = 0; i < session.units.length; i++) {
      const u = session.units[i];
      if (!u || u.hp <= 0) continue;
      g.fillRect(u.x * sx - 1, u.y * sy - 1, 2.4, 2.4);
    }

    // Wrogowie
    const enemies = session.defense.enemies || [];
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || e.hp <= 0) continue;
      if (e.isBurrower && (e.burrowState === 'underground' || e.burrowState === 'digging_down')) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 10 + e.id);
        g.fillStyle = `rgba(251, 146, 60, ${pulse.toFixed(2)})`;
        g.fillRect(e.x * sx - 2, e.y * sy - 2, 4.2, 4.2);
      } else if (e.isFlying) {
        g.fillStyle = '#e879f9';
        g.fillRect(e.x * sx - 1.5, e.y * sy - 1.5, 3.2, 3.2);
      } else {
        g.fillStyle = e.kind.indexOf('boss') === 0 ? '#fde047' : '#ef4444';
        const sz = e.kind.indexOf('boss') === 0 ? 3.8 : 2.6;
        g.fillRect(e.x * sx - sz * 0.5, e.y * sy - sz * 0.5, sz, sz);
      }
    }

    // Ramka aktualnego widoku kamery
    if (camera) {
      const vb = camera.getViewBounds(0);
      const rx = clamp((vb.minX / TILE_SIZE) * sx, 0, w - 4);
      const ry = clamp((vb.minY / TILE_SIZE) * sy, 0, h - 4);
      const rw = clamp(((vb.maxX - vb.minX) / TILE_SIZE) * sx, 8, w - rx);
      const rh = clamp(((vb.maxY - vb.minY) / TILE_SIZE) * sy, 6, h - ry);
      g.strokeStyle = 'rgba(254, 240, 138, 0.92)';
      g.lineWidth = 1.4;
      g.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
    }
  }

  // =========================================================================
  // 10. GŁÓWNY RENDER SCENY (LOW / MEDIUM / ULTRA + KURSOR KOSZTÓW I KIERUNKU)
  // =========================================================================
  function drawCursorBadge(ctx, px, py, text, borderCol) {
    ctx.save();
    ctx.font = '700 11px Inter, system-ui, sans-serif';
    const tw = ctx.measureText(text).width;
    const bw = tw + 12;
    const bh = 18;
    const bx = px;
    const by = py - bh - 4;
    ctx.fillStyle = 'rgba(8, 12, 22, 0.92)';
    roundedRect(ctx, bx, by, bw, bh, 3);
    ctx.fill();
    ctx.strokeStyle = borderCol || '#fde047';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.fillText(text, bx + 6, by + 13);
    ctx.restore();
  }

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
    const q = normalizeQuality(helpers.quality || currentQuality);

    const world = session.world;
    const defense = session.defense;
    const isWave = defense.phase === 'active';
    const isVictory = defense.phase === 'victory_march' || defense.phase === 'victory_epilogue';
    const ts = TILE_SIZE;
    const sil = window.KoloniaSilnik || null;

    drawSkyAndParallax(ctx, viewW, viewH, camera, isWave, isVictory, defense.prepRemainingSec || 99, time, q);

    if (camera) camera.apply(ctx);

    const vb = camera
      ? camera.getViewBounds(ts * 4)
      : { minX: 0, minY: 0, maxX: viewW, maxY: viewH };

    const minX = clamp(Math.floor(vb.minX / ts), 0, world.width - 1);
    const maxX = clamp(Math.ceil(vb.maxX / ts), 0, world.width - 1);
    const minY = clamp(Math.floor(vb.minY / ts), 0, world.height - 1);
    const maxY = clamp(Math.ceil(vb.maxY / ts), 0, world.height - 1);

    const activeLights = [];
    const lightLimit = q === 'ultra' ? 64 : 36;
    if (q !== 'low') {
      activeLights.push({
        x: (world.kingX + 0.5) * ts,
        y: (world.kingGroundY - 2.0) * ts,
        radius: ts * (q === 'ultra' ? 8.4 : 7.2),
        color: '#fbbf24',
        intensity: 1.08,
        flickerAmp: 0.06
      });
      if (defense.campCaptured) {
        activeLights.push({
          x: (world.spawnX + 0.5) * ts,
          y: (world.spawnGroundY - 2.5) * ts,
          radius: ts * 9.5,
          color: '#fde047',
          intensity: 1.15,
          flickerAmp: 0.04
        });
      }
    }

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
            const deepTint = y > world.surfaceY[x] + 18 ? '#12101a' : '#1b161a';
            ctx.fillStyle = deepTint;
            ctx.fillRect(px, py, ts + 0.6, ts + 0.6);
            if (q !== 'low') {
              ctx.fillStyle = 'rgba(0,0,0,0.22)';
              ctx.fillRect(px, py, ts, 2.5);
            }
          }
        } else if (tid === TILES.WATER) {
          const isTopWater = world.getTile(x, y - 1) !== TILES.WATER;
          if (q === 'ultra') {
            drawUltraWaterTile(ctx, px, py, ts, isTopWater, x, y, time);
          } else if (q === 'low') {
            ctx.fillStyle = isTopWater ? '#0284c7' : '#0369a1';
            ctx.fillRect(px, py + (isTopWater ? 3 : 0), ts + 0.6, ts + 0.6 - (isTopWater ? 3 : 0));
          } else {
            ctx.fillStyle = isTopWater ? '#0284c7' : '#0369a1';
            ctx.fillRect(px, py + (isTopWater ? 3 : 0), ts + 0.6, ts + 0.6 - (isTopWater ? 3 : 0));
            if (isTopWater) {
              const waveY = py + 3.5 + Math.sin(time * 3.4 + x * 0.85) * 1.4;
              ctx.fillStyle = 'rgba(186, 230, 253, 0.78)';
              ctx.fillRect(px, waveY, ts + 0.4, 2.6);
            }
          }
        } else {
          const sp = getTileSprite(tid, x, y, q);
          sp.draw(ctx, px, py, ts + 0.5, ts + 0.5);
          if (q !== 'low' && tid === TILES.ORE_CRYSTAL && fog === FOG.VISIBLE && activeLights.length < lightLimit) {
            activeLights.push({
              x: px + ts * 0.5, y: py + ts * 0.5, radius: ts * (q === 'ultra' ? 3.4 : 2.4),
              color: '#c084fc', intensity: q === 'ultra' ? 0.58 : 0.42, flickerAmp: 0.05, additive: 0.16
            });
          }
        }

        if (fog === FOG.EXPLORED) {
          ctx.fillStyle = 'rgba(6, 9, 17, 0.42)';
          ctx.fillRect(px, py, ts + 0.6, ts + 0.6);
        }
      }
    }

    if (q === 'ultra') {
      drawUltraTerrainDetailPass(ctx, world, minX, maxX, minY, maxY, time);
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

    drawThroneKeep(ctx, world, defense, time, q);
    drawEnemyCamp(ctx, world, defense, time, q);

    world.structures.forEach((st) => {
      const bw = st.w * ts;
      const bh = st.h * ts;
      const bx = st.x * ts;
      const by = (st.y - st.h + 1) * ts;
      if (bx + bw < vb.minX || bx > vb.maxX) return;

      if (st.underConstruction) {
        drawConstructionSite(ctx, st, bx, by, bw, bh, time, q);
      } else {
        drawStructure(ctx, st.defId, bx, by, bw, bh, {
          dir: st.dir,
          isOpen: st.isOpen,
          pitfallOpen: (st.pitfallOpenTimer || 0) > 0,
          pitfallCooldown: st.pitfallCooldown || 0,
          level: st.level || 1,
          time,
          quality: q
        });
        // Pęknięcia (<60% HP) i dym (<35% HP) na uszkodzonych budowlach
        drawStructureDamageOverlay(ctx, st, bx, by, bw, bh, time, q);
      }

      if (session.selectedStructId === st.uid) {
        ctx.strokeStyle = st.defId === 'enemy_bridge' ? '#f87171' : '#38bdf8';
        ctx.lineWidth = 2.2;
        ctx.strokeRect(bx - 1, by - 1, bw + 2, bh + 2);
      }

      if (!st.underConstruction && st.defId === 'trap_pitfall' && (st.pitfallCooldown || 0) > 0) {
        const maxCd = (sil && typeof sil.getPitfallResetTime === 'function') ? sil.getPitfallResetTime(st) : 8.5;
        drawHpBar(ctx, bx + 2, by - 6, bw - 4, 3.5, 1 - Math.min(1, st.pitfallCooldown / Math.max(0.5, maxCd)), '#fb923c');
      } else if (!st.underConstruction && st.hp < st.maxHp) {
        const r = st.hp / Math.max(1, st.maxHp);
        drawHpBar(ctx, bx + 2, by - 7, bw - 4, 4.5, r, st.defId === 'enemy_bridge' ? '#f87171' : (r > 0.5 ? '#22c55e' : (r > 0.25 ? '#eab308' : '#ef4444')));
      }

      if (
        q !== 'low' && !st.underConstruction && activeLights.length < lightLimit && (
          st.defId === 'torch_post' ||
          st.defId === 'tower_arcane' ||
          st.defId === 'decor_card_arch' ||
          (st.defId === 'mine_shaft' && st.y % 4 === 0) ||
          st.defId === 'house_cottage' ||
          (st.defId === 'tower_archer' && (st.level || 1) >= 5) ||
          (st.defId === 'bridge_wood' && (st.level || 1) >= 4)
        )
      ) {
        activeLights.push({
          x: bx + bw * 0.5,
          y: by + bh * 0.35,
          radius: (st.defId === 'torch_post' || st.defId === 'tower_archer' || st.defId === 'tower_arcane' ? (q === 'ultra' ? 8.2 : 7.0) : 5.0) * ts,
          color: st.defId === 'tower_arcane' ? '#e879f9' : (st.defId === 'decor_card_arch' ? '#fde047' : (st.defId === 'mine_shaft' ? '#fde047' : '#fb923c')),
          intensity: st.defId === 'mine_shaft' ? 0.62 : (q === 'ultra' ? 1.05 : 0.96),
          flickerAmp: st.defId === 'torch_post' ? 0.1 : 0.05,
          additive: st.defId === 'torch_post' || st.defId === 'tower_archer' || st.defId === 'tower_arcane' ? (q === 'ultra' ? 0.44 : 0.32) : 0.14
        });
      }
    });

    if (isWave) drawSeismicRadar(ctx, world, defense, time);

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
      drawUnit(ctx, u, time, session.selectedUnitId === u.id, q);
    }
    for (let i = 0; i < defense.enemies.length; i++) {
      const e = defense.enemies[i];
      if (!e || e.hp <= 0) continue;
      drawEnemy(ctx, e, time, session.selectedEnemyId === e.id, world, q);
      if (q === 'ultra' && (e.domeHp || 0) > 0 && activeLights.length < lightLimit) {
        activeLights.push({
          x: e.x * ts + ts * 0.5, y: e.y * ts, radius: (e.domeRadius + 1.5) * ts,
          color: '#38bdf8', intensity: 0.54, flickerAmp: 0.05, additive: 0.24
        });
      }
    }

    for (let i = 0; i < defense.projectiles.length; i++) {
      const p = defense.projectiles[i];
      const px = p.x * ts;
      const py = p.y * ts;
      if (q === 'ultra') {
        ctx.strokeStyle = p.kind === 'arcane_orb' ? 'rgba(232,121,249,0.44)' : (p.kind === 'ballista_bolt' ? 'rgba(56,189,248,0.48)' : 'rgba(253,224,71,0.36)');
        ctx.lineWidth = p.kind === 'ballista_bolt' || p.kind === 'cannonball' ? 3.2 : 2.0;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - p.vx * 0.9, py - p.vy * 0.9); ctx.stroke();
      }
      if (p.kind === 'cannonball' || p.kind === 'grenade') {
        const r = p.kind === 'cannonball' ? 4.4 : 3.4;
        ctx.save();
        if (q !== 'low') {
          ctx.fillStyle = p.kind === 'grenade' ? 'rgba(251, 146, 60, 0.5)' : 'rgba(249, 115, 22, 0.45)';
          ctx.beginPath(); ctx.arc(px, py, r + 3, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(px - 1, py - 1, 1.7, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (p.kind === 'arcane_orb') {
        ctx.save();
        if (q !== 'low') {
          ctx.fillStyle = 'rgba(232, 121, 249, 0.48)';
          ctx.beginPath(); ctx.arc(px, py, q === 'ultra' ? 9.8 : 7.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#e879f9'; ctx.beginPath(); ctx.arc(px, py, 4.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px - 1, py - 1, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (p.kind === 'ballista_bolt') {
        const ang = Math.atan2(p.vy, p.vx);
        ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3.0;
        ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(9, 0); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.moveTo(6, -3); ctx.lineTo(12, 0); ctx.lineTo(6, 3); ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (p.kind === 'fire_arrow') {
        const ang = Math.atan2(p.vy, p.vx);
        ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
        ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(6, 0); ctx.stroke();
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(5, 0, 2.8, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        const ang = Math.atan2(p.vy, p.vx);
        ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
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
      if (q === 'ultra') {
        ctx.strokeStyle = p.kind === 'dark_orb' ? 'rgba(168,85,247,0.42)' : (p.isPoison ? 'rgba(74,222,128,0.42)' : 'rgba(248,113,113,0.34)');
        ctx.lineWidth = p.kind === 'boulder' || p.kind === 'bomb' ? 3.5 : 1.8;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - p.vx * 0.8, py - p.vy * 0.8); ctx.stroke();
      }
      if (p.kind === 'boulder' || p.kind === 'bomb') {
        ctx.save();
        if (q !== 'low') {
          ctx.fillStyle = p.kind === 'bomb' ? 'rgba(239, 68, 68, 0.45)' : 'rgba(249, 115, 22, 0.42)';
          ctx.beginPath(); ctx.arc(px, py, p.kind === 'bomb' ? 8 : 9.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = p.kind === 'bomb' ? '#0f172a' : '#334155';
        ctx.beginPath(); ctx.arc(px, py, 5.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(px - 1.5, py - 1.5, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (p.kind === 'dark_orb') {
        ctx.save();
        if (q !== 'low') {
          ctx.fillStyle = 'rgba(168, 85, 247, 0.45)'; ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#a855f7'; ctx.beginPath(); ctx.arc(px, py, 3.8, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (p.kind === 'firebomb') {
        ctx.save();
        if (q !== 'low') {
          ctx.fillStyle = p.isPoison ? 'rgba(74, 222, 128, 0.48)' : 'rgba(251, 146, 60, 0.5)';
          ctx.beginPath(); ctx.arc(px, py, 6.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = p.isPoison ? '#16a34a' : '#ea580c'; ctx.beginPath(); ctx.arc(px, py, 3.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = p.isPoison ? '#bbf7d0' : '#fef08a'; ctx.beginPath(); ctx.arc(px, py - 1.2, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        const ang = Math.atan2(p.vy, p.vx);
        ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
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

    if (pointer && pointer.inside && !isWave && !isVictory && !session.commandingMoveUnitId && !helpers.rallyMode) {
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
          dir: session.buildDir, level: 1, time, isGhost: true, ghostAlpha: canPlace ? 0.80 : 0.45, quality: q
        });

        ctx.strokeStyle = canPlace ? '#34d399' : '#f87171';
        ctx.fillStyle = canPlace ? 'rgba(52, 211, 153, 0.14)' : 'rgba(239, 68, 68, 0.24)';
        ctx.lineWidth = 1.8;
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeRect(bx, by, bw, bh);

        // Strzałka kierunku dla obracalnych budowli (Schody, Kolce)
        if (def.rotatable) {
          const ax = bx + bw * 0.5;
          const ay = by - 9;
          const dir = session.buildDir === -1 ? -1 : 1;
          ctx.save();
          ctx.strokeStyle = '#fde047'; ctx.fillStyle = '#fde047'; ctx.lineWidth = 2.0;
          ctx.beginPath(); ctx.moveTo(ax - 7 * dir, ay); ctx.lineTo(ax + 7 * dir, ay); ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(ax + 8 * dir, ay);
          ctx.lineTo(ax + 2 * dir, ay - 4);
          ctx.lineTo(ax + 2 * dir, ay + 4);
          ctx.closePath(); ctx.fill();
          ctx.restore();
        }
      } else if ((session.tool === 'dig' || session.tool === 'terrain') && (pointer.digDragging || pointer.undigDragging || pointer.fillDragging)) {
        const x1 = Math.min(pointer.digStartX, Math.floor(pointer.worldX));
        const x2 = Math.max(pointer.digStartX, Math.floor(pointer.worldX));
        const y1 = Math.min(pointer.digStartY, Math.floor(pointer.worldY));
        const y2 = Math.max(pointer.digStartY, Math.floor(pointer.worldY));
        const isUndig = Boolean(pointer.undigDragging);
        const isFill = Boolean(pointer.fillDragging);
        const col = isFill ? '#34d399' : (isUndig ? '#f87171' : '#fbbf24');
        ctx.fillStyle = isFill ? 'rgba(52, 211, 153, 0.26)' : (isUndig ? 'rgba(239, 68, 68, 0.26)' : 'rgba(251, 191, 36, 0.24)');
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.8;
        ctx.fillRect(x1 * ts, y1 * ts, (x2 - x1 + 1) * ts, (y2 - y1 + 1) * ts);
        ctx.strokeRect(x1 * ts, y1 * ts, (x2 - x1 + 1) * ts, (y2 - y1 + 1) * ts);

        // Pływająca etykieta z liczbą pól i kosztem podczas przeciągania
        const area = (x2 - x1 + 1) * (y2 - y1 + 1);
        if (isFill) {
          let fillable = 0;
          for (let cy = y1; cy <= y2; cy++) {
            for (let cx = x1; cx <= x2; cx++) {
              if (sil && sil.canFillTile(session, cx, cy, true).ok) fillable++;
            }
          }
          drawCursorBadge(ctx, x1 * ts, y1 * ts, `Zasyp: ${fillable} pól · ${fillable * 3} Kam.`, '#34d399');
        } else if (isUndig) {
          drawCursorBadge(ctx, x1 * ts, y1 * ts, `Odznacz (${area} pól)`, '#f87171');
        } else {
          let manualNow = 0;
          world.digOrders.forEach((o) => { if (!o.auto) manualNow++; });
          const maxM = (sil && sil.MAX_MANUAL_DIG_ORDERS) || 16;
          drawCursorBadge(ctx, x1 * ts, y1 * ts, `Kop: ${area} pól (${manualNow}/${maxM})`, '#fbbf24');
        }
      } else if (session.tool === 'salvage' && sil) {
        const gx = Math.floor(pointer.worldX);
        const gy = Math.floor(pointer.worldY);
        const st = sil.getStructureAt(world, gx, gy);
        if (st && st.defId !== 'enemy_bridge' && st.defId !== 'mine_shaft') {
          const ref = typeof sil.getSalvageRefund === 'function' ? sil.getSalvageRefund(st) : {};
          const parts = [];
          if (ref.gold) parts.push(`+${ref.gold} Zł.`);
          if (ref.wood) parts.push(`+${ref.wood} Dr.`);
          if (ref.stone) parts.push(`+${ref.stone} Kam.`);
          if (ref.iron) parts.push(`+${ref.iron} Żel.`);
          const bx = st.x * ts;
          const by = (st.y - st.h + 1) * ts;
          ctx.strokeStyle = '#f87171'; ctx.lineWidth = 2;
          ctx.strokeRect(bx, by, st.w * ts, st.h * ts);
          if (parts.length > 0) drawCursorBadge(ctx, bx, by, `Zwrot: ${parts.join(' ')}`, '#f87171');
        }
      }
    }

    if (particles && typeof particles.render === 'function') particles.render(ctx);
    if (camera) camera.reset(ctx);

    if (q !== 'low' && lighting && typeof lighting.render === 'function') {
      lighting.clear();
      const ambAlpha = isWave ? (q === 'ultra' ? 0.50 : 0.44) : (isVictory ? 0.08 : (q === 'ultra' ? 0.18 : 0.13));
      lighting.setAmbient(isWave ? '#1c0f24' : '#0f1c34', ambAlpha);
      for (let i = 0; i < activeLights.length; i++) lighting.addLight(activeLights[i]);
      lighting.render(ctx, { dt, camera });
    }

    if (q === 'ultra') {
      drawUltraAtmosphere(ctx, viewW, viewH, isWave, isVictory, time);
    }
  }

  window.KoloniaGrafika = Object.freeze({
    TILE_SIZE,
    TILES,
    FOG,
    QUALITY_LEVELS,
    setQuality,
    getQuality,
    UNIT_SKINS,
    UNIT_SKIN_MAP,
    renderIconSvg,
    drawStructure,
    getStructureThumbnail,
    getUnitPortrait,
    getEnemyPortrait,
    renderMinimap,
    renderScene
  });
})();
