/* ==========================================================================
   MECEPY GRY — System 28 Rang Globalnych (CS-style) i Generator Ikon SVG
   Plik: rangi.js (Etap 1/4)
   Zawartość: 9 dywizji x 3 podrangi (I/II/III) + ranga szczytowa MECEPY GLOBAL,
   28 unikalnych wielowarstwowych emblematów SVG (zero emoji), kalkulator
   Punktów Rangi (PR) ze wszystkich gier oraz galeria całej drabinki.
   Eksport globalny: window.MecepyRanks
   ========================================================================== */
(function () {
  'use strict';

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
          subTier: sub, // 1, 2 lub 3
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
    // Gałązki laurowe po bokach tarczy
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
    const tier = rank.subTier; // 1, 2 lub 3

    let layers = '';

    // 1. Subtelna poświata w tle dla wyższych dywizji
    if (rank.divisionIndex >= 2 && !locked) {
      const auraR = Math.min(44, 30 + rank.divisionIndex * 1.6);
      layers += `<circle cx="48" cy="49" r="${auraR.toFixed(1)}" fill="url(#${gAura})"/>`;
    }

    // 2. Unikalna kompozycja per dywizja + ewolucja podrangi I / II / III
    switch (rank.divisionId) {
      case 'bronze': {
        // Kanciasta tarcza piechoty z nitami i 1/2/3 szewronami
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
        // Wzmocniona tarcza stalowa z bocznymi nacięciami, połyskiem i gwiazdą w III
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
        // Sześciokątny medalion z gałązkami laurowymi i 1/2/3 gwiazdami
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
        // Kanciasta tarcza kryształowa + 1/2/3 pary piór skrzydełek + świetlisty rdzeń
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
        // Szmaragdowy fasetowany kamień w złoto-stalowej oprawie + skrzydła + 1/2/3 górne klejnoty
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
        // Wielowarstwowy błękitny brylant, skrzydła i geometryczna korona I/II/III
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
        // Ametystowy herb królewski z wieńcem laurowym, bocznymi ostrzami i koroną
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
        // Karmazynowy emblemat z potężnymi skrzydłami, podwójną koroną i ognistym rdzeniem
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
        // Ciemny fasetowany obsydian z neonowo-pomarańczowymi krawędziami Mecepy i cyber-skrzydłami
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
        // Ranga finałowa #28 — MECEPY GLOBAL (podwójne skrzydła, wieniec, korona, fasetowany kryształ, orbita)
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
  // 4. KALKULATOR PUNKTÓW RANGI (PR) I POSTĘPU MIĘDZY RANGAMI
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

  // Uniwersalna premia PR za pojedynczą zakończoną partię w dowolnej grze
  function calcMatchPR({
    won = false,
    timeSec = 0,
    moves = 0,
    difficulty = 2,
    cleanWin = false,
    winStreak = 0,
    isNewRecord = false
  } = {}) {
    const cleanTime = Math.max(0, Math.floor(Number(timeSec) || 0));
    const cleanMoves = Math.max(0, Math.floor(Number(moves) || 0));

    // Ochrona przed nabijaniem PR natychmiastowym resetowaniem / porażką w 1. sekundzie
    if (!won && cleanTime < 15 && cleanMoves < 4) return 0;

    const diffMult = difficulty === 3 ? 1.5 : (difficulty === 1 ? 1.0 : 1.2);
    let gain = 0;

    if (won) {
      gain += Math.round(45 * diffMult);
      if (cleanWin) gain += 20;
      if (winStreak >= 2) gain += Math.min(50, (winStreak - 1) * 10);
    } else {
      gain += 10;
    }

    if (isNewRecord) gain += 35;

    // Aktywny czas gry: +5 PR za każdą pełną minutę (limit +60 PR za partię)
    const timeBonus = Math.min(60, Math.floor(cleanTime / 60) * 5);
    gain += timeBonus;

    return Math.max(0, Math.round(gain));
  }

  // Wsteczne wyliczenie PR dla graczy z istniejącą historią przed dodaniem rangi
  function computeTotalPR(stats, badgePR = 0) {
    if (!stats) return Math.max(0, Math.round(badgePR || 0));
    const storedMatchPR = Number(stats.matchPR);
    const hasRecordedMatchPR = Number.isFinite(storedMatchPR) && storedMatchPR > 0;

    let baseFromGames = hasRecordedMatchPR ? storedMatchPR : 0;
    if (!hasRecordedMatchPR) {
      const won = Number(stats.totalWon) || 0;
      const played = Number(stats.totalPlayed) || 0;
      const losses = Math.max(0, played - won);
      const mins = Math.floor((Number(stats.totalTimeSec) || 0) / 60);
      const recBroken = Number(stats.recordsBroken) || 0;
      baseFromGames = won * 55 + losses * 10 + Math.min(2400, mins * 4) + recBroken * 35;
    }

    return Math.max(0, Math.round(baseFromGames + (Number(badgePR) || 0)));
  }

  // =========================================================================
  // 5. RENDERERY UI: KARTA W DOKU, PANEL W REKORDACH I GALERIA 28 RANG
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
            <span class="mg-muted-sm" style="margin:0;">Punkty PR wbijasz grając w każdą grę (wygrane, serie, czysta gra, rekordy oraz odznaki).</span>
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
    renderRankIcon,
    getRankForPR,
    calcMatchPR,
    computeTotalPR,
    renderRailCardHtml,
    renderStatsHeroHtml,
    renderLadderModalHtml
  });
})();
