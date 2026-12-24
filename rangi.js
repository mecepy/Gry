/* ==========================================================================
   MECEPY GRY — System 28 Rang Globalnych (CS-style) i Generator Ikon SVG
   Plik: rangi.js
   Zawartość: 9 dywizji x 3 podrangi (I/II/III) + ranga szczytowa MECEPY GLOBAL,
   28 unikalnych wielowarstwowych emblematów SVG (zero emoji), anty-exploitowy
   kalkulator Punktów Rangi (PR) przeliczany przez czas aktywnej gry z limitem
   PR/min, blokadą duplikatów sesji (sessionId), dziennikiem godzinnym per gra
   i premią za granie w wiele tytułów, oraz galeria całej drabinki.
   Eksport globalny: window.MecepyRanks
   ========================================================================== */
(function () {
  'use strict';

  const PR_LEDGER_STORAGE_KEY = 'mecepy_pr_ledger_v1';

  // Konfiguracja anty-exploitowego naliczania PR (ochrona przed farmieniem w krótkich sesjach)
  const PR_FAIRNESS_CONFIG = Object.freeze({
    MIN_LOSS_SEC:               30,    // Porażka poniżej 30s = 0 PR (blokuje spam-restart)
    MIN_LOSS_MOVES:             8,     // Porażka poniżej 8 ruchów = 0 PR (blokuje AFK / brak gry)
    MIN_WIN_SEC_FULL_GUARD:     15,    // Bardzo szybka wygrana (<15s) dostaje silne tłumienie czasowe
    WARMUP_FULL_SEC:            120,   // Pełny mnożnik czasowy od 2 minut ciągłej rozgrywki
    MAX_PR_PER_MIN:             36,    // Twardy sufit PR za minutę gry (niezależnie od skoku wyniku)
    MAX_PR_PER_MATCH:           280,   // Maksymalny jednorazowy zysk PR za pojedynczą partię
    ROLLING_HOUR_MS:            3600 * 1000,      // Okno 60 min dla limitu jednej gry
    DIVERSITY_WINDOW_MS:        24 * 3600 * 1000, // Okno 24h dla premii wielogrowości
    SINGLE_GAME_HOUR_SOFTCAP:   420,   // Powyżej 420 PR/h w jednej grze włącza się tłumienie
    SINGLE_GAME_HOUR_HARDCAP:   620,   // Powyżej 620 PR/h w jednej grze: 0 PR (inna gra ma osobny limit)
    DIVERSITY_BONUS_2_GAMES:    1.15,  // +15% PR za granie w min. 2 różne gry w ciągu 24h
    DIVERSITY_BONUS_3_GAMES:    1.25,  // +25% PR za granie w min. 3 różne gry w ciągu 24h
    MAX_LEDGER_ENTRIES:         160,
    MAX_SETTLED_SESSIONS:       200
  });

  let svgSeq = 0;
  function uid(prefix) {
    svgSeq += 1;
    return `${prefix}_${svgSeq}`;
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function clamp(val, min, max) {
    const n = Number(val);
    if (!Number.isFinite(n)) return min;
    return Math.max(min, Math.min(max, n));
  }

  // =========================================================================
  // 1. DEFINICJE 10 DYWIZJI I 28 RANG GLOBALNYCH (PROGI PR)
  // =========================================================================
  const DIVISIONS = Object.freeze([
    {
      id: 'bronze',
      name: 'Brąz',
      primary: '#d98a4e',
      light: '#f4c095',
      dark: '#6e3b17',
      core: '#231309',
      glow: 'rgba(217, 138, 78, 0.36)',
      tiers: [0, 80, 180]
    },
    {
      id: 'silver',
      name: 'Srebro',
      primary: '#cbd5e1',
      light: '#f8fafc',
      dark: '#526071',
      core: '#131924',
      glow: 'rgba(203, 213, 225, 0.38)',
      tiers: [320, 500, 720]
    },
    {
      id: 'gold',
      name: 'Złoto',
      primary: '#fbbf24',
      light: '#fef08a',
      dark: '#925408',
      core: '#221506',
      glow: 'rgba(251, 191, 36, 0.44)',
      tiers: [1000, 1320, 1700]
    },
    {
      id: 'platinum',
      name: 'Platyna',
      primary: '#2dd4bf',
      light: '#ccfbf1',
      dark: '#0f766e',
      core: '#092224',
      glow: 'rgba(45, 212, 191, 0.45)',
      tiers: [2150, 2650, 3250]
    },
    {
      id: 'emerald',
      name: 'Szmaragd',
      primary: '#10b981',
      light: '#a7f3d0',
      dark: '#065f46',
      core: '#051f18',
      glow: 'rgba(16, 185, 129, 0.48)',
      tiers: [3900, 4650, 5500]
    },
    {
      id: 'diamond',
      name: 'Diament',
      primary: '#38bdf8',
      light: '#e0f2fe',
      dark: '#0369a1',
      core: '#071a2d',
      glow: 'rgba(56, 189, 248, 0.52)',
      tiers: [6450, 7500, 8650]
    },
    {
      id: 'master',
      name: 'Mistrz',
      primary: '#a78bfa',
      light: '#ede9fe',
      dark: '#5b21b6',
      core: '#170d2c',
      glow: 'rgba(167, 139, 250, 0.54)',
      tiers: [9900, 11250, 12700]
    },
    {
      id: 'grandmaster',
      name: 'Arcymistrz',
      primary: '#f43f5e',
      light: '#fecdd3',
      dark: '#881337',
      core: '#250814',
      glow: 'rgba(244, 63, 94, 0.56)',
      tiers: [14250, 15900, 17650]
    },
    {
      id: 'obsidian',
      name: 'Obsydian',
      primary: '#f97316',
      light: '#fed7aa',
      dark: '#7c2d12',
      core: '#0b0e16',
      glow: 'rgba(249, 115, 22, 0.62)',
      tiers: [19500, 21400, 23300]
    },
    {
      id: 'global',
      name: 'MECEPY GLOBAL',
      primary: '#fbbf24',
      light: '#ffffff',
      dark: '#0284c7',
      core: '#091120',
      glow: 'rgba(56, 189, 248, 0.68)',
      tiers: [25000]
    }
  ]);

  const ROMAN = Object.freeze(['I', 'II', 'III']);

  const RANKS = (function buildRankTable() {
    const out = [];
    let index = 0;
    for (let d = 0; d < DIVISIONS.length; d++) {
      const div = DIVISIONS[d];
      for (let t = 0; t < div.tiers.length; t++) {
        const isGlobal = div.id === 'global';
        const sub = t + 1;
        out.push(Object.freeze({
          index: index++,
          id: isGlobal ? 'mecepy_global' : `${div.id}_${sub}`,
          divisionId: div.id,
          divisionIndex: d,
          divisionName: div.name,
          subTier: sub,
          roman: isGlobal ? '' : ROMAN[t],
          name: isGlobal ? 'MECEPY GLOBAL' : `${div.name} ${ROMAN[t]}`,
          minPR: div.tiers[t],
          primary: div.primary,
          light: div.light,
          dark: div.dark,
          core: div.core,
          glow: div.glow,
          isGlobal
        }));
      }
    }
    return Object.freeze(out);
  })();

  const RANK_MAP = new Map(RANKS.map((r) => [r.id, r]));

  // =========================================================================
  // 2. POMOCNIKI GEOMETRII WEKTOROWEJ SVG (SZEWRONY, GWIAZDY, SKRZYDŁA, KORONY)
  // =========================================================================
  function svgStar(cx, cy, rOuter, rInner, fill, stroke = 'none', sw = 0) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI / 5) * i - Math.PI / 2;
      const r = i % 2 === 0 ? rOuter : rInner;
      pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
    }
    return `<polygon points="${pts.join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
  }

  function svgDiamond(cx, cy, rx, ry, fill, stroke = 'none', sw = 0) {
    const pts = `${cx},${cy - ry} ${cx + rx},${cy} ${cx},${cy + ry} ${cx - rx},${cy}`;
    return `<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
  }

  function svgChevrons(count, yBase, spread, width, strokeColor, sw = 3.2) {
    let out = '';
    for (let i = 0; i < count; i++) {
      const y = yBase + (i - (count - 1) / 2) * spread;
      out += `<polyline points="${(48 - width).toFixed(1)},${(y + 5.2).toFixed(1)} 48,${(y - 3.6).toFixed(1)} ${(48 + width).toFixed(1)},${(y + 5.2).toFixed(1)}" fill="none" stroke="${strokeColor}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    return out;
  }

  function svgTopStars(count, y, r, fill, darkStroke) {
    if (count === 1) return svgStar(48, y, r, r * 0.45, fill, darkStroke, 0.9);
    if (count === 2) {
      return svgStar(40, y + 1, r * 0.92, r * 0.42, fill, darkStroke, 0.8) +
             svgStar(56, y + 1, r * 0.92, r * 0.42, fill, darkStroke, 0.8);
    }
    return svgStar(35.5, y + 2.2, r * 0.82, r * 0.38, fill, darkStroke, 0.7) +
           svgStar(48, y - 0.8, r * 1.04, r * 0.46, fill, darkStroke, 0.9) +
           svgStar(60.5, y + 2.2, r * 0.82, r * 0.38, fill, darkStroke, 0.7);
  }

  function svgWings(layers, fillGrad, strokeColor, span = 1, sharp = false) {
    let out = '';
    for (let l = 0; l < layers; l++) {
      const y0 = 33 + l * 8.5;
      const dx = (31 + l * 3.4) * span;
      const tipY = y0 - (sharp ? 10 : 6.5) - l * 1.2;
      const botY = y0 + 11.5;
      const inX = 24 - l * 1.4;
      const leftPath = sharp
        ? `M ${inX} ${y0 + 3} L ${(48 - dx).toFixed(1)} ${tipY.toFixed(1)} L ${(48 - dx + 6.5).toFixed(1)} ${botY.toFixed(1)} L ${inX + 3} ${botY + 2} Z`
        : `M ${inX} ${y0 + 2} Q ${(48 - dx * 0.78).toFixed(1)} ${(tipY - 2).toFixed(1)} ${(48 - dx).toFixed(1)} ${tipY.toFixed(1)} Q ${(48 - dx + 5).toFixed(1)} ${(botY + 1).toFixed(1)} ${inX + 3} ${botY + 2} Z`;
      const rightPath = sharp
        ? `M ${96 - inX} ${y0 + 3} L ${(48 + dx).toFixed(1)} ${tipY.toFixed(1)} L ${(48 + dx - 6.5).toFixed(1)} ${botY.toFixed(1)} L ${96 - inX - 3} ${botY + 2} Z`
        : `M ${96 - inX} ${y0 + 2} Q ${(48 + dx * 0.78).toFixed(1)} ${(tipY - 2).toFixed(1)} ${(48 + dx).toFixed(1)} ${tipY.toFixed(1)} Q ${(48 + dx - 5).toFixed(1)} ${(botY + 1).toFixed(1)} ${96 - inX - 3} ${botY + 2} Z`;
      out += `<path d="${leftPath}" fill="${fillGrad}" stroke="${strokeColor}" stroke-width="1.15" stroke-linejoin="round"/>`;
      out += `<path d="${rightPath}" fill="${fillGrad}" stroke="${strokeColor}" stroke-width="1.15" stroke-linejoin="round"/>`;
    }
    return out;
  }

  function svgLaurel(density, strokeColor, leafFill) {
    let out = `
      <path d="M 27 72 C 13 62 11 40 22 23" fill="none" stroke="${strokeColor}" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M 69 72 C 83 62 85 40 74 23" fill="none" stroke="${strokeColor}" stroke-width="1.8" stroke-linecap="round"/>
    `;
    const leaves = density === 1 ? 3 : (density === 2 ? 4 : 5);
    for (let i = 0; i < leaves; i++) {
      const t = i / Math.max(1, leaves - 1);
      const y = 65 - t * 36;
      const xOff = 17 + Math.sin(t * Math.PI) * 5;
      const lx = 34 - xOff;
      const rx = 62 + xOff;
      out += `<ellipse cx="${(lx - 2.5).toFixed(1)}" cy="${y.toFixed(1)}" rx="4.4" ry="2.2" transform="rotate(${-34 + t * 24} ${lx - 2.5} ${y})" fill="${leafFill}" stroke="${strokeColor}" stroke-width="0.7"/>`;
      out += `<ellipse cx="${(rx + 2.5).toFixed(1)}" cy="${y.toFixed(1)}" rx="4.4" ry="2.2" transform="rotate(${34 - t * 24} ${rx + 2.5} ${y})" fill="${leafFill}" stroke="${strokeColor}" stroke-width="0.7"/>`;
    }
    return out;
  }

  function svgCrown(tier, fillGrad, strokeColor, gemColor) {
    if (tier === 1) {
      return `
        <path d="M 35 24 L 38 14 L 44 19 L 48 11 L 52 19 L 58 14 L 61 24 Z" fill="${fillGrad}" stroke="${strokeColor}" stroke-width="1.2" stroke-linejoin="round"/>
        <circle cx="48" cy="18.5" r="2" fill="${gemColor}"/>
      `;
    }
    if (tier === 2) {
      return `
        <path d="M 32 24 L 35 12 L 42 18 L 48 9 L 54 18 L 61 12 L 64 24 Z" fill="${fillGrad}" stroke="${strokeColor}" stroke-width="1.2" stroke-linejoin="round"/>
        <circle cx="48" cy="17.5" r="2.2" fill="${gemColor}"/>
        <circle cx="38.5" cy="19.5" r="1.6" fill="${gemColor}"/>
        <circle cx="57.5" cy="19.5" r="1.6" fill="${gemColor}"/>
      `;
    }
    return `
      <path d="M 29 24 L 32 10.5 L 39.5 17.5 L 44.5 9.5 L 48 6 L 51.5 9.5 L 56.5 17.5 L 64 10.5 L 67 24 Z" fill="${fillGrad}" stroke="${strokeColor}" stroke-width="1.25" stroke-linejoin="round"/>
      ${svgDiamond(48, 16.5, 2.8, 3.6, gemColor, '#ffffff', 0.5)}
      <circle cx="37.5" cy="19.2" r="1.7" fill="${gemColor}"/>
      <circle cx="58.5" cy="19.2" r="1.7" fill="${gemColor}"/>
    `;
  }

  // =========================================================================
  // 3. GENERATOR 28 UNIKALNYCH IKON WEKTOROWYCH SVG (VIEWBOX 0 0 96 96)
  // =========================================================================
  function renderRankIcon(rankOrId, opts = {}) {
    const rank = typeof rankOrId === 'string'
      ? (RANK_MAP.get(rankOrId) || RANKS[0])
      : (rankOrId && rankOrId.id ? rankOrId : RANKS[0]);

    const size = Math.max(20, parseInt(opts.size, 10) || 64);
    const locked = Boolean(opts.locked);
    const cls = opts.className ? ` ${esc(opts.className)}` : '';

    const gMetal = uid('rmet');
    const gCore = uid('rcor');
    const gAura = uid('raur');
    const gAccent = uid('racc');

    const pri = rank.primary;
    const lit = rank.light;
    const drk = rank.dark;
    const cor = rank.core;
    const tier = rank.subTier;

    let layers = '';

    if (rank.divisionIndex >= 2 && !locked) {
      const auraR = Math.min(44, 30 + rank.divisionIndex * 1.6);
      layers += `<circle cx="48" cy="49" r="${auraR.toFixed(1)}" fill="url(#${gAura})"/>`;
    }

    switch (rank.divisionId) {
      case 'bronze': {
        const sideLugs = tier >= 2
          ? `<path d="M 19 30 L 25 27 L 25 46 L 19 42 Z M 77 30 L 71 27 L 71 46 L 77 42 Z" fill="url(#${gMetal})" stroke="${drk}" stroke-width="1.2"/>`
          : '';
        const topCrest = tier === 3
          ? `<polygon points="48,10 56,19 40,19" fill="${lit}" stroke="${drk}" stroke-width="1.1"/>`
          : '';
        layers += `
          ${sideLugs}${topCrest}
          <path d="M 24 20 L 48 15 L 72 20 L 70 57 L 48 79 L 26 57 Z" fill="url(#${gMetal})" stroke="${lit}" stroke-opacity="0.7" stroke-width="1.6" stroke-linejoin="round"/>
          <path d="M 29 24 L 48 20 L 67 24 L 65.5 54.5 L 48 72.5 L 30.5 54.5 Z" fill="url(#${gCore})" stroke="${drk}" stroke-width="1.2"/>
          <circle cx="31" cy="27" r="1.4" fill="${lit}"/><circle cx="65" cy="27" r="1.4" fill="${lit}"/>
          ${svgChevrons(tier, 46, 9.2, 11.5, lit, 3.3)}
        `;
        break;
      }

      case 'silver': {
        const lugs = tier >= 2
          ? `<polygon points="15,34 24,26 24,49 17,45" fill="url(#${gMetal})" stroke="${drk}" stroke-width="1.2"/>
             <polygon points="81,34 72,26 72,49 79,45" fill="url(#${gMetal})" stroke="${drk}" stroke-width="1.2"/>`
          : '';
        const topStar = tier === 3 ? svgStar(48, 14, 6.2, 2.8, lit, drk, 1) : '';
        layers += `
          ${lugs}
          <path d="M 22 19 L 48 13 L 74 19 L 71 58 L 48 82 L 25 58 Z" fill="url(#${gMetal})" stroke="${lit}" stroke-width="1.7" stroke-linejoin="round"/>
          <path d="M 27.5 23.5 L 48 18.5 L 68.5 23.5 L 66 55 L 48 75 L 30 55 Z" fill="url(#${gCore})" stroke="${pri}" stroke-opacity="0.55" stroke-width="1.1"/>
          <path d="M 48 18.5 L 68.5 23.5 L 66 55 L 48 75 Z" fill="#ffffff" fill-opacity="0.06"/>
          ${svgChevrons(tier, 47, 8.8, 12.2, lit, 3.2)}
          ${topStar}
        `;
        break;
      }

      case 'gold': {
        layers += `
          ${svgLaurel(tier, pri, lit)}
          <polygon points="48,16 72,29 72,61 48,78 24,61 24,29" fill="url(#${gMetal})" stroke="${lit}" stroke-width="1.8" stroke-linejoin="round"/>
          <polygon points="48,22 66.5,32 66.5,58 48,71.5 29.5,58 29.5,32" fill="url(#${gCore})" stroke="${drk}" stroke-width="1.3"/>
          <polygon points="48,28 60,36 60,55 48,64 36,55 36,36" fill="${pri}" fill-opacity="0.16" stroke="${pri}" stroke-opacity="0.55" stroke-width="1"/>
          ${svgChevrons(tier, 50, 7.6, 10, lit, 2.8)}
          ${svgTopStars(tier, 17.5, 5.6, lit, drk)}
        `;
        break;
      }

      case 'platinum': {
        const ring = tier === 3
          ? `<circle cx="48" cy="48" r="24" fill="none" stroke="${lit}" stroke-opacity="0.45" stroke-width="1.2" stroke-dasharray="5 3"/>`
          : '';
        layers += `
          ${svgWings(tier, `url(#${gMetal})`, drk, 0.92, true)}
          ${ring}
          <polygon points="48,13 71,27 67,60 48,83 29,60 25,27" fill="url(#${gMetal})" stroke="${lit}" stroke-width="1.8" stroke-linejoin="round"/>
          <polygon points="48,19.5 65,30.5 62,57 48,75.5 34,57 31,30.5" fill="url(#${gCore})" stroke="${pri}" stroke-width="1.2"/>
          ${svgDiamond(48, 48, 12, 16, `url(#${gMetal})`, lit, 1.2)}
          ${svgDiamond(48, 48, 5.5, 8.5, lit, 'none')}
          ${svgTopStars(tier, 13.5, 4.8, lit, drk)}
        `;
        break;
      }

      case 'emerald': {
        const topGems = tier === 1
          ? svgDiamond(48, 12, 4.5, 6.2, lit, '#fbbf24', 1)
          : (tier === 2
              ? svgDiamond(40, 13.5, 3.8, 5.2, lit, '#fbbf24', 0.9) + svgDiamond(56, 13.5, 3.8, 5.2, lit, '#fbbf24', 0.9)
              : svgDiamond(35, 15, 3.5, 4.8, lit, '#fbbf24', 0.8) + svgDiamond(48, 11, 4.8, 6.8, lit, '#fbbf24', 1.1) + svgDiamond(61, 15, 3.5, 4.8, lit, '#fbbf24', 0.8));
        layers += `
          ${svgWings(tier, `url(#${gMetal})`, '#064e3b', 1.0, false)}
          <polygon points="48,15 73,31 68,64 48,84 28,64 23,31" fill="#fbbf24" fill-opacity="0.88" stroke="#fef08a" stroke-width="1.4" stroke-linejoin="round"/>
          <polygon points="48,19 69,33 64.5,61.5 48,79 31.5,61.5 27,33" fill="url(#${gCore})" stroke="${pri}" stroke-width="1.3"/>
          <polygon points="48,26 62,38 58,58 48,70 38,58 34,38" fill="url(#${gMetal})" stroke="${lit}" stroke-width="1.4"/>
          <polyline points="34,38 48,47 62,38" fill="none" stroke="${lit}" stroke-opacity="0.7" stroke-width="1.1"/>
          <line x1="48" y1="26" x2="48" y2="70" stroke="${lit}" stroke-opacity="0.55" stroke-width="1.1"/>
          ${topGems}
        `;
        break;
      }

      case 'diamond': {
        layers += `
          ${svgWings(tier, `url(#${gMetal})`, drk, 1.04, true)}
          ${svgCrown(tier, `url(#${gMetal})`, lit, '#ffffff')}
          <polygon points="48,22 73,45 48,83 23,45" fill="url(#${gMetal})" stroke="${lit}" stroke-width="1.8" stroke-linejoin="round"/>
          <polygon points="48,27 66,45 48,75 30,45" fill="url(#${gCore})" stroke="${pri}" stroke-width="1.1"/>
          <polygon points="48,31 61,45 48,68 35,45" fill="url(#${gMetal})" fill-opacity="0.92" stroke="${lit}" stroke-width="1.2"/>
          <polygon points="48,31 61,45 48,48 35,45" fill="#ffffff" fill-opacity="0.38"/>
          <line x1="48" y1="31" x2="48" y2="68" stroke="#ffffff" stroke-opacity="0.65" stroke-width="1"/>
          ${svgDiamond(48, 48, 4.2, 6, '#ffffff', 'none')}
        `;
        break;
      }

      case 'master': {
        const blades = `
          <polygon points="8,44 26,33 26,56" fill="url(#${gMetal})" stroke="${lit}" stroke-width="1.1"/>
          <polygon points="88,44 70,33 70,56" fill="url(#${gMetal})" stroke="${lit}" stroke-width="1.1"/>
        `;
        layers += `
          ${svgLaurel(tier, '#fbbf24', '#fde68a')}
          ${tier >= 2 ? blades : ''}
          ${svgCrown(tier, '#fbbf24', '#fef08a', pri)}
          <path d="M 24 26 L 48 20 L 72 26 L 69 61 L 48 84 L 27 61 Z" fill="url(#${gMetal})" stroke="${lit}" stroke-width="1.9" stroke-linejoin="round"/>
          <path d="M 29.5 30.5 L 48 25.5 L 66.5 30.5 L 64 58 L 48 77 L 32 58 Z" fill="url(#${gCore})" stroke="#fbbf24" stroke-width="1.2"/>
          ${svgDiamond(48, 50, 12.5, 16.5, `url(#${gMetal})`, lit, 1.4)}
          ${svgStar(48, 50, 6.2, 2.8, '#fef08a', 'none')}
        `;
        break;
      }

      case 'grandmaster': {
        layers += `
          ${svgWings(Math.min(3, tier + 1), `url(#${gMetal})`, '#fbbf24', 1.08, true)}
          ${svgCrown(tier, '#fbbf24', '#fef08a', '#f43f5e')}
          <polygon points="48,20 74,34 70,64 48,86 26,64 22,34" fill="url(#${gMetal})" stroke="#fde047" stroke-width="1.9" stroke-linejoin="round"/>
          <polygon points="48,25.5 68,37 64.5,61 48,79 31.5,61 28,37" fill="url(#${gCore})" stroke="${lit}" stroke-width="1.2"/>
          <polygon points="48,31 61,44 55,63 48,71 41,63 35,44" fill="url(#${gMetal})" stroke="${lit}" stroke-width="1.3"/>
          ${svgStar(48, 49, 9.2, 4.1, '#fef08a', '#9f1239', 0.9)}
          ${tier >= 2 ? svgDiamond(23, 50, 3.2, 5.2, '#fde047', drk, 0.8) + svgDiamond(73, 50, 3.2, 5.2, '#fde047', drk, 0.8) : ''}
        `;
        break;
      }

      case 'obsidian': {
        const nodes = tier === 1
          ? `<circle cx="48" cy="76" r="2.6" fill="${pri}" stroke="${lit}" stroke-width="0.9"/>`
          : (tier === 2
              ? `<circle cx="24" cy="49" r="2.6" fill="${pri}" stroke="${lit}" stroke-width="0.9"/><circle cx="72" cy="49" r="2.6" fill="${pri}" stroke="${lit}" stroke-width="0.9"/>`
              : `<circle cx="24" cy="49" r="2.8" fill="${pri}" stroke="${lit}" stroke-width="0.9"/><circle cx="72" cy="49" r="2.8" fill="${pri}" stroke="${lit}" stroke-width="0.9"/><circle cx="48" cy="77" r="2.8" fill="${pri}" stroke="${lit}" stroke-width="0.9"/>`);
        layers += `
          ${svgWings(tier, '#111726', pri, 1.1, true)}
          ${svgCrown(tier, '#111726', pri, lit)}
          <polygon points="48,19 74,34 74,64 48,84 22,64 22,34" fill="#0b0f1a" stroke="${pri}" stroke-width="2.3" stroke-linejoin="round"/>
          <polygon points="48,25 68,37 68,60 48,76 28,60 28,37" fill="#131a2c" stroke="${lit}" stroke-opacity="0.65" stroke-width="1.2"/>
          <polygon points="48,31 61,44 48,68 35,44" fill="url(#${gMetal})" stroke="${lit}" stroke-width="1.4"/>
          <polygon points="48,38 54.5,46 48,59 41.5,46" fill="#070a10" stroke="${lit}" stroke-width="1"/>
          ${svgDiamond(48, 47, 3, 4.5, '#ffffff', 'none')}
          ${nodes}
        `;
        break;
      }

      case 'global':
      default: {
        layers += `
          <g class="${locked ? '' : 'mr-global-orbit'}">
            <circle cx="48" cy="49" r="42" fill="none" stroke="url(#${gAccent})" stroke-width="1.4" stroke-dasharray="10 6 3 6" opacity="0.85"/>
            <circle cx="48" cy="7" r="2.6" fill="#38bdf8"/>
            <circle cx="48" cy="91" r="2.6" fill="#f97316"/>
          </g>
          ${svgWings(3, `url(#${gAccent})`, '#ffffff', 1.12, true)}
          ${svgLaurel(3, '#fbbf24', '#fef08a')}
          ${svgCrown(3, `url(#${gMetal})`, '#ffffff', '#38bdf8')}
          <polygon points="48,21 73,36 69,66 48,86 27,66 23,36" fill="url(#${gCore})" stroke="url(#${gAccent})" stroke-width="2.4" stroke-linejoin="round"/>
          <polygon points="48,27 67,39 63.5,63 48,79 32.5,63 29,39" fill="url(#${gAccent})" fill-opacity="0.22" stroke="#fef08a" stroke-width="1.2"/>
          <polygon points="48,32 61,48 48,72 35,48" fill="url(#${gAccent})" stroke="#ffffff" stroke-width="1.5"/>
          <polygon points="48,32 61,48 48,50 35,48" fill="#ffffff" fill-opacity="0.45"/>
          ${svgStar(48, 50, 7.2, 3.2, '#ffffff', '#0f172a', 0.7)}
        `;
        break;
      }
    }

    const filterAttr = locked ? ' style="filter:grayscale(1) opacity(0.42);"' : '';

    return `
      <svg class="mr-rank-svg${cls}" width="${size}" height="${size}" viewBox="0 0 96 96" aria-hidden="true"${filterAttr}>
        <defs>
          <linearGradient id="${gMetal}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${lit}"/>
            <stop offset="48%" stop-color="${pri}"/>
            <stop offset="100%" stop-color="${drk}"/>
          </linearGradient>
          <linearGradient id="${gCore}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${cor}"/>
            <stop offset="100%" stop-color="#05070d"/>
          </linearGradient>
          <radialGradient id="${gAura}" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="${pri}" stop-opacity="0.34"/>
            <stop offset="100%" stop-color="${pri}" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="${gAccent}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#38bdf8"/>
            <stop offset="50%" stop-color="#fbbf24"/>
            <stop offset="100%" stop-color="#f97316"/>
          </linearGradient>
        </defs>
        ${layers}
      </svg>
    `;
  }

  // =========================================================================
  // 4. DZIENNIK ANTY-EXPLOITOWY PR (PUNKTY/CZAS, SESSION ID, LIMIT GODZINNY)
  // =========================================================================
  function loadPrLedger() {
    try {
      const raw = JSON.parse(localStorage.getItem(PR_LEDGER_STORAGE_KEY) || '{}');
      return {
        entries: Array.isArray(raw.entries)
          ? raw.entries.slice(-PR_FAIRNESS_CONFIG.MAX_LEDGER_ENTRIES)
          : [],
        settledSessions: Array.isArray(raw.settledSessions)
          ? raw.settledSessions.map(String).slice(-PR_FAIRNESS_CONFIG.MAX_SETTLED_SESSIONS)
          : []
      };
    } catch (e) {
      return { entries: [], settledSessions: [] };
    }
  }

  function savePrLedger(ledger) {
    try {
      const trimmed = {
        entries: Array.isArray(ledger.entries)
          ? ledger.entries.slice(-PR_FAIRNESS_CONFIG.MAX_LEDGER_ENTRIES)
          : [],
        settledSessions: Array.isArray(ledger.settledSessions)
          ? Array.from(new Set(ledger.settledSessions.map(String))).slice(-PR_FAIRNESS_CONFIG.MAX_SETTLED_SESSIONS)
          : []
      };
      localStorage.setItem(PR_LEDGER_STORAGE_KEY, JSON.stringify(trimmed));
    } catch (e) {}
  }

  function isSessionSettled(sessionId) {
    if (!sessionId) return false;
    const ledger = loadPrLedger();
    return ledger.settledSessions.indexOf(String(sessionId)) >= 0;
  }

  function summarizePrWindow(gameId, nowMs = Date.now(), ledgerOverride = null) {
    const ledger = ledgerOverride || loadPrLedger();
    const gid = String(gameId || 'generic').toLowerCase();
    const hourAgo = nowMs - PR_FAIRNESS_CONFIG.ROLLING_HOUR_MS;
    const dayAgo = nowMs - PR_FAIRNESS_CONFIG.DIVERSITY_WINDOW_MS;

    let prThisGameHour = 0;
    let totalPrHour = 0;
    const distinctGames24h = new Set();

    for (let i = 0; i < ledger.entries.length; i++) {
      const e = ledger.entries[i];
      if (!e || !Number.isFinite(e.ts)) continue;
      if (e.ts >= dayAgo && e.gameId && e.pr > 0) {
        distinctGames24h.add(e.gameId);
      }
      if (e.ts >= hourAgo) {
        totalPrHour += Number(e.pr) || 0;
        if (e.gameId === gid) {
          prThisGameHour += Number(e.pr) || 0;
        }
      }
    }

    return {
      gameId: gid,
      prThisGameHour,
      totalPrHour,
      distinctGames24h: Array.from(distinctGames24h),
      distinctGamesCount: distinctGames24h.size
    };
  }

  function recordPrPayout(gameId, prAmount, timeSec = 0, score = 0, sessionId = null) {
    const cleanPR = Math.max(0, Math.round(Number(prAmount) || 0));
    const sid = sessionId ? String(sessionId) : null;
    if (cleanPR <= 0 && !sid) return;

    const gid = String(gameId || 'generic').toLowerCase();
    const ledger = loadPrLedger();

    if (sid) {
      if (ledger.settledSessions.indexOf(sid) >= 0) return;
      ledger.settledSessions.push(sid);
    }

    if (cleanPR > 0) {
      ledger.entries.push({
        ts: Date.now(),
        gameId: gid,
        pr: cleanPR,
        sec: Math.max(0, Math.round(Number(timeSec) || 0)),
        score: Math.max(0, Math.round(Number(score) || 0))
      });
    }

    savePrLedger(ledger);
  }

  function clearPrLedger() {
    try { localStorage.removeItem(PR_LEDGER_STORAGE_KEY); } catch (e) {}
  }

  function getPrFairnessStatus(gameId) {
    const win = summarizePrWindow(gameId);
    return {
      gameId: win.gameId,
      prThisGameHour: win.prThisGameHour,
      softCapHour: PR_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_SOFTCAP,
      hardCapHour: PR_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_HARDCAP,
      distinctGames24h: win.distinctGames24h,
      distinctGamesCount: win.distinctGamesCount,
      isSoftCapped: win.prThisGameHour >= PR_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_SOFTCAP,
      isHardCapped: win.prThisGameHour >= PR_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_HARDCAP
    };
  }

  // =========================================================================
  // 5. KALKULATOR PUNKTÓW RANGI (PR) I POSTĘPU MIĘDZY RANGAMI
  // =========================================================================
  function getRankForPR(prValue) {
    const pr = Math.max(0, Math.floor(Number(prValue) || 0));
    let current = RANKS[0];
    for (let i = 0; i < RANKS.length; i++) {
      if (pr >= RANKS[i].minPR) current = RANKS[i];
      else break;
    }
    const next = RANKS[current.index + 1] || null;
    let progressPct = 100;
    let neededPR = 0;
    let spanPR = 0;
    let inTierPR = 0;

    if (next) {
      spanPR = Math.max(1, next.minPR - current.minPR);
      inTierPR = Math.max(0, pr - current.minPR);
      neededPR = Math.max(0, next.minPR - pr);
      progressPct = Math.min(100, Math.max(0, Math.round((inTierPR / spanPR) * 100)));
    }

    return {
      pr,
      current,
      next,
      progressPct,
      neededPR,
      inTierPR,
      spanPR,
      isMax: !next
    };
  }

  function evaluateMatchPR({
    gameId = 'generic',
    sessionId = null,
    won = false,
    score = 0,
    timeSec = 0,
    moves = 0,
    difficulty = 2,
    cleanWin = false,
    winStreak = 0,
    isNewRecord = false
  } = {}) {
    if (sessionId && isSessionSettled(sessionId)) {
      return {
        pr: 0,
        note: 'Ta partia została już wcześniej rozliczona.',
        capped: true,
        duplicate: true
      };
    }

    const cleanTime = Math.max(0, Math.floor(Number(timeSec) || 0));
    const cleanMoves = Math.max(0, Math.floor(Number(moves) || 0));
    const cleanScore = Math.max(0, Number(score) || 0);
    const gid = String(gameId || 'generic').toLowerCase();

    // 1. Blokada natychmiastowych porażek / spamu kliknięć lub resetów
    if (!won && (cleanTime < PR_FAIRNESS_CONFIG.MIN_LOSS_SEC || cleanMoves < PR_FAIRNESS_CONFIG.MIN_LOSS_MOVES)) {
      return {
        pr: 0,
        note: `Sesja zbyt krótka (${cleanTime}s) na punkty PR — liczy się pełna, dłuższa rozgrywka.`,
        capped: false
      };
    }

    // 2. Krzywa rozgrzewki czasowej (pełne 100% od 2 minut realnej gry)
    const activeMin = Math.max(0.15, cleanTime / 60);
    const warmupRaw = Math.min(1, cleanTime / PR_FAIRNESS_CONFIG.WARMUP_FULL_SEC);
    const warmupFactor = won
      ? Math.max(cleanTime < PR_FAIRNESS_CONFIG.MIN_WIN_SEC_FULL_GUARD ? 0.14 : 0.25, Math.pow(warmupRaw, 1.35))
      : Math.pow(warmupRaw, 1.55);

    // 3. Przeliczenie punktów przez czas (logarytmiczna kompresja tempa punktów/min)
    const scorePerMin = cleanScore > 0 ? (cleanScore / Math.max(0.5, activeMin)) : 0;
    const scoreTempoFactor = cleanScore > 0
      ? clamp(0.85 + 0.35 * Math.min(1, Math.log10(1 + scorePerMin / 140) / 1.75), 0.85, 1.22)
      : 0.92;

    const diffMult = difficulty === 3 ? 1.35 : (difficulty === 1 ? 0.92 : 1.12);

    // 4. Baza za aktywny czas + premia za wynik/wygraną/czystą grę/rekord
    let rawPR = 0;
    if (won) {
      rawPR += 34 * diffMult * warmupFactor;
      rawPR += Math.min(140, activeMin * 13.5 * diffMult * scoreTempoFactor);
      if (cleanWin) rawPR += 18 * warmupFactor;
      if (winStreak >= 2) rawPR += Math.min(36, (winStreak - 1) * 7) * warmupFactor;
    } else {
      rawPR += Math.min(95, activeMin * 9.5 * diffMult * scoreTempoFactor * warmupFactor);
    }

    if (isNewRecord) {
      rawPR += 26 * warmupFactor;
    }

    // 5. Twardy sufit tempa PR na minutę gry
    const minuteCeiling = Math.max(
      won ? 8 : 2,
      Math.round(activeMin * PR_FAIRNESS_CONFIG.MAX_PR_PER_MIN * Math.max(0.45, warmupFactor))
    );
    let boundedPR = Math.min(PR_FAIRNESS_CONFIG.MAX_PR_PER_MATCH, minuteCeiling, rawPR);

    // 6. Premia wielogrowości (24h) oraz godzinny limit jednej gry
    const winStats = summarizePrWindow(gid);
    const projectedGames = new Set(winStats.distinctGames24h);
    projectedGames.add(gid);
    const distinctCount = projectedGames.size;

    let diversityMult = 1.0;
    if (distinctCount >= 3) diversityMult = PR_FAIRNESS_CONFIG.DIVERSITY_BONUS_3_GAMES;
    else if (distinctCount >= 2) diversityMult = PR_FAIRNESS_CONFIG.DIVERSITY_BONUS_2_GAMES;

    let saturationMult = 1.0;
    let cappedNote = '';
    const usedHour = winStats.prThisGameHour;

    if (usedHour >= PR_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_HARDCAP) {
      saturationMult = 0;
      cappedNote = 'Osiągnięto godzinny limit PR w tej grze — zagraj w inny kartridż konsoli.';
    } else if (usedHour >= PR_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_SOFTCAP) {
      const span = Math.max(1, PR_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_HARDCAP - PR_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_SOFTCAP);
      const ratio = (usedHour - PR_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_SOFTCAP) / span;
      saturationMult = clamp(1 - ratio * 0.82, 0.15, 1.0);
      cappedNote = 'Aktywny miękki limit godzinny tej gry — zmiana gry przywraca pełne PR i daje premię.';
    }

    const remainingHard = Math.max(0, PR_FAIRNESS_CONFIG.SINGLE_GAME_HOUR_HARDCAP - usedHour);
    const finalPR = Math.min(remainingHard, Math.max(0, Math.round(boundedPR * diversityMult * saturationMult)));

    return {
      pr: finalPR,
      note: cappedNote || (distinctCount >= 2 ? `Premia wielogrowości (${distinctCount} gry): x${diversityMult.toFixed(2)}` : ''),
      capped: saturationMult < 1,
      diagnostics: {
        activeMin: Math.round(activeMin * 100) / 100,
        warmupFactor: Math.round(warmupFactor * 100) / 100,
        scoreTempoFactor: Math.round(scoreTempoFactor * 100) / 100,
        diversityMult,
        saturationMult: Math.round(saturationMult * 100) / 100,
        usedHour
      }
    };
  }

  function calcMatchPR(opts = {}) {
    return evaluateMatchPR(opts).pr;
  }

  // Zabezpieczenie anty-exploitowe: po migracji zawsze bierzemy zapisane matchPR (nawet jeśli wynosi 0)
  // i nigdy nie przyznajemy darmowych PR za liczbę porażek / resetów.
  function computeTotalPR(stats, badgePR = 0) {
    if (!stats) return Math.max(0, Math.round(badgePR || 0));
    const storedMatchPR = Number(stats.matchPR);
    const hasValidStored = Number.isFinite(storedMatchPR) && storedMatchPR >= 0;

    let baseFromGames = 0;
    if (stats.prMigrated || (hasValidStored && storedMatchPR > 0)) {
      baseFromGames = hasValidStored ? storedMatchPR : 0;
    } else {
      const won = Number(stats.totalWon) || 0;
      const mins = Math.floor((Number(stats.totalTimeSec) || 0) / 60);
      const recBroken = Number(stats.recordsBroken) || 0;
      baseFromGames = won * 55 + Math.min(2400, mins * 4) + recBroken * 35;
    }

    return Math.max(0, Math.round(baseFromGames + (Number(badgePR) || 0)));
  }

  // =========================================================================
  // 6. RENDERERY UI: KARTA W DOKU, PANEL W REKORDACH I GALERIA 28 RANG
  // =========================================================================
  function renderRailCardHtml(rankInfo) {
    const r = rankInfo.current;
    const subText = rankInfo.next
      ? `${rankInfo.pr} PR · brakuje ${rankInfo.neededPR} do ${rankInfo.next.name}`
      : `${rankInfo.pr} PR · Ranga maksymalna`;

    return `
      <div class="mr-rail-icon">${renderRankIcon(r, { size: 40 })}</div>
      <div class="mr-rail-info">
        <div class="mr-rail-top">
          <span class="mr-rail-kicker">Ranga globalna</span>
          <span class="mr-rail-num">#${r.index + 1}/${RANKS.length}</span>
        </div>
        <strong class="mr-rail-name" style="color:${esc(r.primary)};">${esc(r.name)}</strong>
        <div class="mr-rail-bar"><span style="width:${rankInfo.progressPct}%;background:${esc(r.primary)};"></span></div>
        <div class="mr-rail-sub">${esc(subText)}</div>
      </div>
    `;
  }

  function renderStatsHeroHtml(rankInfo, badgeSummary) {
    const r = rankInfo.current;
    const nextHtml = rankInfo.next
      ? `
          <div class="mr-hero-next">
            <span>Następna: <strong style="color:${esc(rankInfo.next.primary)};">${esc(rankInfo.next.name)}</strong> (${rankInfo.next.minPR} PR)</span>
            <span>Brakuje <strong>${rankInfo.neededPR} PR</strong></span>
          </div>
          <div class="mr-hero-bar">
            <span style="width:${rankInfo.progressPct}%;background:linear-gradient(90deg, ${esc(r.primary)}, ${esc(rankInfo.next.primary)});"></span>
          </div>
        `
      : `
          <div class="mr-hero-next">
            <span style="color:#fde047;">Osiągnięto najwyższą rangę w całej konsoli MECEPY GRY!</span>
            <strong>100%</strong>
          </div>
          <div class="mr-hero-bar"><span style="width:100%;background:linear-gradient(90deg,#38bdf8,#fbbf24,#f97316);"></span></div>
        `;

    const badgePR = badgeSummary ? badgeSummary.earnedPR : 0;
    const matchPR = Math.max(0, rankInfo.pr - badgePR);

    return `
      <div class="mr-hero-card" style="--mr-acc:${esc(r.primary)};--mr-glow:${esc(r.glow)};">
        <div class="mr-hero-emblem">${renderRankIcon(r, { size: 92 })}</div>
        <div class="mr-hero-body">
          <div class="mr-hero-head">
            <div>
              <span class="mr-hero-kicker">Ranga globalna konsoli · Poziom ${r.index + 1} z ${RANKS.length}</span>
              <h3 class="mr-hero-title" style="color:${esc(r.primary)};">${esc(r.name)}</h3>
            </div>
            <div class="mr-hero-pr-box">
              <strong>${rankInfo.pr.toLocaleString('pl-PL')} PR</strong>
              <span>Gry: ${matchPR.toLocaleString('pl-PL')} · Odznaki: ${badgePR.toLocaleString('pl-PL')}</span>
            </div>
          </div>
          ${nextHtml}
          <div class="mr-hero-foot">
            <span class="mg-muted-sm" style="margin:0;">PR przeliczane jest z punktów w czasie aktywnej gry. Granie w kilka różnych kartridży daje premię wielogrowości (+15% / +25%).</span>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" id="btnOpenRankLadder">Drabinka wszystkich 28 rang</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderLadderModalHtml(rankInfo) {
    const curIdx = rankInfo.current.index;
    const cards = RANKS.map((r) => {
      const unlocked = r.index <= curIdx;
      const isCurrent = r.index === curIdx;
      return `
        <div class="mr-ladder-card ${unlocked ? 'is-unlocked' : 'is-locked'} ${isCurrent ? 'is-current' : ''}" style="--mr-acc:${esc(r.primary)};">
          <div class="mr-ladder-num">#${r.index + 1}</div>
          <div class="mr-ladder-ico">${renderRankIcon(r, { size: 58, locked: !unlocked })}</div>
          <div class="mr-ladder-name" style="${unlocked ? `color:${esc(r.primary)};` : ''}">${esc(r.name)}</div>
          <div class="mr-ladder-pr">${r.minPR.toLocaleString('pl-PL')} PR</div>
          ${isCurrent ? '<span class="mr-ladder-now">Twoja ranga</span>' : ''}
        </div>
      `;
    }).join('');

    return `
      <div class="mr-ladder-summary">
        <span>Aktualna ranga: <strong style="color:${esc(rankInfo.current.primary)};">${esc(rankInfo.current.name)}</strong> (${rankInfo.pr.toLocaleString('pl-PL')} PR)</span>
        <span>Odblokowano <strong>${curIdx + 1} / ${RANKS.length}</strong> poziomów</span>
      </div>
      <div class="mr-ladder-grid">${cards}</div>
    `;
  }

  window.MecepyRanks = Object.freeze({
    DIVISIONS,
    RANKS,
    RANK_MAP,
    PR_FAIRNESS_CONFIG,
    loadPrLedger,
    isSessionSettled,
    recordPrPayout,
    clearPrLedger,
    getPrFairnessStatus,
    evaluateMatchPR,
    renderRankIcon,
    getRankForPR,
    calcMatchPR,
    computeTotalPR,
    renderRailCardHtml,
    renderStatsHeroHtml,
    renderLadderModalHtml
  });
})();
