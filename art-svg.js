/* ==========================================================================
   MECEPY GRY — Biblioteka Ilustracji Wektorowych SVG (100% SVG, ZERO EMOJI)
   Okładki kartridży (w tym Średniowieczna Kolonia Króla i Kiosk Mecepy),
   pełna talia kart z układem symboli, medale, trofea, ikony.
   Eksport globalny: window.GameArt
   ========================================================================== */
(function () {
  'use strict';

  let uidSeq = 0;
  function uid(prefix = 'mga') {
    uidSeq += 1;
    return `${prefix}_${uidSeq}`;
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // =========================================================================
  // 1. WEKTOROWE KOLORY KART I PEŁNA TALIA (A, 2-10, J, Q, K + REWERS)
  // =========================================================================
  const SUIT_PATHS = Object.freeze({
    spades:   '<path d="M12 2.4C9.4 6.8 4.1 10.1 4.1 14.3c0 2.5 1.9 4.3 4.2 4.3 1.4 0 2.5-.6 3.1-1.5-.1 1.6-.7 3.2-2.1 4.5h5.4c-1.4-1.3-2-2.9-2.1-4.5.6.9 1.7 1.5 3.1 1.5 2.3 0 4.2-1.8 4.2-4.3 0-4.2-5.3-7.5-7.9-11.9Z" fill="currentColor"/>',
    hearts:   '<path d="M12 21.3C10.8 20.1 3.5 14.4 3.5 9.1c0-2.9 2.2-5.1 4.9-5.1 1.6 0 2.9.8 3.6 2 .7-1.2 2-2 3.6-2 2.7 0 4.9 2.2 4.9 5.1 0 5.3-7.3 11-8.5 12.2Z" fill="currentColor"/>',
    diamonds: '<path d="M12 2.3L19.8 12 12 21.7 4.2 12 12 2.3Z" fill="currentColor"/>',
    clubs:    '<path d="M12 3.1a3.7 3.7 0 0 0-3.7 3.7c0 1.2.6 2.3 1.5 2.9a3.8 3.8 0 0 0-5.6 3.3A3.8 3.8 0 0 0 8 16.8c1.3 0 2.4-.6 3.1-1.5-.1 2-.7 3.7-2.1 5.2h6c-1.4-1.5-2-3.2-2.1-5.2.7.9 1.8 1.5 3.1 1.5a3.8 3.8 0 0 0 3.8-3.8 3.8 3.8 0 0 0-5.6-3.3c.9-.6 1.5-1.7 1.5-2.9A3.7 3.7 0 0 0 12 3.1Z" fill="currentColor"/>'
  });

  // Współrzędne symboli dla kart liczbowych 2-10 w viewBox 84x118 [x, y, flip]
  const PIP_LAYOUTS = Object.freeze({
    '2':  [[42, 31, 0], [42, 87, 1]],
    '3':  [[42, 30, 0], [42, 59, 0], [42, 88, 1]],
    '4':  [[30, 31, 0], [54, 31, 0], [30, 87, 1], [54, 87, 1]],
    '5':  [[30, 31, 0], [54, 31, 0], [42, 59, 0], [30, 87, 1], [54, 87, 1]],
    '6':  [[30, 30, 0], [54, 30, 0], [30, 59, 0], [54, 59, 0], [30, 88, 1], [54, 88, 1]],
    '7':  [[30, 29, 0], [54, 29, 0], [42, 44, 0], [30, 59, 0], [54, 59, 0], [30, 89, 1], [54, 89, 1]],
    '8':  [[30, 29, 0], [54, 29, 0], [42, 44, 0], [30, 59, 0], [54, 59, 0], [42, 74, 1], [30, 89, 1], [54, 89, 1]],
    '9':  [[30, 28, 0], [54, 28, 0], [30, 48, 0], [54, 48, 0], [42, 59, 0], [30, 70, 1], [54, 70, 1], [30, 90, 1], [54, 90, 1]],
    '10': [[30, 27, 0], [54, 27, 0], [42, 38, 0], [30, 49, 0], [54, 49, 0], [30, 69, 1], [54, 69, 1], [42, 80, 1], [30, 91, 1], [54, 91, 1]]
  });

  function renderSuit(suit, size = 16, cls = '') {
    const key = String(suit || 'spades').toLowerCase();
    const path = SUIT_PATHS[key] || SUIT_PATHS.spades;
    return `<svg class="${esc(cls)}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
  }

  function renderCourtCrest(rank, suitPath) {
    let crownSvg = '';
    if (rank === 'K') {
      crownSvg = '<path d="M9 21L7 10l6.5 4.8L18 7.5l4.5 7.3L29 10l-2 11H9Z" fill="currentColor" fill-opacity="0.88"/><rect x="9" y="22.5" width="18" height="2.6" rx="1.3" fill="currentColor" fill-opacity="0.65"/>';
    } else if (rank === 'Q') {
      crownSvg = '<path d="M10 21L8.5 11.5l5 3.8L18 8.5l4.5 6.8 5-3.8L26 21H10Z" fill="currentColor" fill-opacity="0.86"/><circle cx="18" cy="7.5" r="1.8" fill="currentColor"/><circle cx="8.5" cy="10.2" r="1.4" fill="currentColor"/><circle cx="27.5" cy="10.2" r="1.4" fill="currentColor"/>';
    } else {
      // Walet (J) — tarcza z diamentem
      crownSvg = '<path d="M18 7.5l9 3.6v6.2c0 4.8-3.8 8.2-9 9.8-5.2-1.6-9-5-9-9.8v-6.2l9-3.6Z" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.6"/><polygon points="18,12 22,17 18,22 14,17" fill="currentColor" fill-opacity="0.85"/>';
    }

    return `
      <g transform="translate(24 31)">
        <rect x="0" y="0" width="36" height="56" rx="5" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.28" stroke-width="1.2"/>
        <rect x="3" y="3" width="30" height="50" rx="3" fill="none" stroke="currentColor" stroke-opacity="0.14" stroke-width="0.9"/>
        ${crownSvg}
        <g transform="translate(11 31) scale(0.58)">${suitPath}</g>
        <text x="18" y="51" text-anchor="middle" font-family="Space Grotesk,Inter,sans-serif" font-size="9.5" font-weight="800" letter-spacing="0.08em" fill="currentColor" fill-opacity="0.8">${esc(rank)}</text>
      </g>
    `;
  }

  function renderPlayingCard(card, opts = {}) {
    const faceUp = opts.faceUp !== undefined ? Boolean(opts.faceUp) : (card ? card.faceUp !== false : true);
    if (!faceUp || !card) {
      return `
        <svg viewBox="0 0 84 118" width="100%" height="100%" aria-hidden="true">
          <rect x="4" y="4" width="76" height="110" rx="7" fill="none" stroke="var(--mg-accent,#f97316)" stroke-opacity="0.6" stroke-width="1.4"/>
          <rect x="9" y="9" width="66" height="100" rx="4" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="1" stroke-dasharray="3 3"/>
          <polygon points="42,26 62,59 42,92 22,59" fill="var(--mg-accent,#f97316)" fill-opacity="0.16" stroke="var(--mg-accent,#f97316)" stroke-width="1.3"/>
          <polygon points="42,40 53,59 42,78 31,59" fill="none" stroke="rgba(255,255,255,0.34)" stroke-width="1"/>
          <circle cx="42" cy="59" r="4.5" fill="var(--mg-accent,#f97316)" fill-opacity="0.88"/>
          <circle cx="17" cy="17" r="2" fill="var(--mg-accent,#f97316)" fill-opacity="0.55"/>
          <circle cx="67" cy="17" r="2" fill="var(--mg-accent,#f97316)" fill-opacity="0.55"/>
          <circle cx="17" cy="101" r="2" fill="var(--mg-accent,#f97316)" fill-opacity="0.55"/>
          <circle cx="67" cy="101" r="2" fill="var(--mg-accent,#f97316)" fill-opacity="0.55"/>
        </svg>
      `;
    }

    const suit = String(card.suit || 'spades').toLowerCase();
    const rank = String(card.rank || 'A').toUpperCase();
    const suitPath = SUIT_PATHS[suit] || SUIT_PATHS.spades;
    const isTen = rank === '10';

    let centerArt = '';
    if (rank === 'J' || rank === 'Q' || rank === 'K') {
      centerArt = renderCourtCrest(rank, suitPath);
    } else if (PIP_LAYOUTS[rank] && !opts.minimal) {
      const pips = PIP_LAYOUTS[rank].map(([px, py, flip]) => {
        const s = 0.56;
        const rot = flip ? ` rotate(180 12 12)` : '';
        return `<g transform="translate(${(px - 12 * s).toFixed(1)} ${(py - 12 * s).toFixed(1)}) scale(${s})${rot}">${suitPath}</g>`;
      }).join('');
      centerArt = `<g>${pips}</g>`;
    } else {
      // As (lub tryb minimalistyczny dla bardzo małych kart)
      centerArt = `
        <g>
          <circle cx="42" cy="59" r="21" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.18" stroke-width="1"/>
          <g transform="translate(26.4 43.4) scale(1.3)">${suitPath}</g>
        </g>
      `;
    }

    const rankFont = isTen ? '12.2' : '13.8';
    const rankX = isTen ? '6.5' : '8.5';

    return `
      <svg viewBox="0 0 84 118" width="100%" height="100%" aria-hidden="true">
        <text x="${rankX}" y="18.5" font-family="Inter,sans-serif" font-size="${rankFont}" font-weight="800" fill="currentColor">${esc(rank)}</text>
        <g transform="translate(7.2 21) scale(0.46)">${suitPath}</g>

        ${centerArt}

        <g transform="rotate(180 42 59)">
          <text x="${rankX}" y="18.5" font-family="Inter,sans-serif" font-size="${rankFont}" font-weight="800" fill="currentColor">${esc(rank)}</text>
          <g transform="translate(7.2 21) scale(0.46)">${suitPath}</g>
        </g>
      </svg>
    `;
  }

  // =========================================================================
  // 2. LOGO DOKU KONSOLI
  // =========================================================================
  function renderLogo() {
    return `
      <svg viewBox="0 0 28 28" aria-hidden="true">
        <rect x="3" y="5" width="22" height="18" rx="4.5" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.8"/>
        <line x1="7" y1="9.5" x2="21" y2="9.5" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.4"/>
        <line x1="8.5" y1="15.5" x2="12.5" y2="15.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
        <line x1="10.5" y1="13.5" x2="10.5" y2="17.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
        <circle cx="17.5" cy="14.5" r="1.25" fill="currentColor"/>
        <circle cx="20.2" cy="16.8" r="1.25" fill="currentColor"/>
      </svg>
    `;
  }

  // =========================================================================
  // 3. SZCZEGÓŁOWE OKŁADKI KARTRIDŻY I KATEGORII (VIEWBOX 220x140)
  // =========================================================================
  function renderCover(artKey, accent = '#f97316') {
    const key = String(artKey || 'arcade').toLowerCase();
    const acc = esc(accent || '#f97316');
    const gId = uid('cov');

    switch (key) {
      case 'solitaire':
      case 'karciane':
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <defs>
              <radialGradient id="${gId}" cx="50%" cy="55%" r="55%">
                <stop offset="0%" stop-color="${acc}" stop-opacity="0.28"/>
                <stop offset="100%" stop-color="${acc}" stop-opacity="0"/>
              </radialGradient>
            </defs>
            <ellipse cx="110" cy="76" rx="88" ry="52" fill="url(#${gId})"/>
            <g transform="rotate(-14 60 72)">
              <rect x="30" y="26" width="54" height="80" rx="8" fill="#131c2e" stroke="rgba(255,255,255,0.24)" stroke-width="1.5"/>
              <rect x="35" y="31" width="44" height="70" rx="5" fill="none" stroke="${acc}" stroke-opacity="0.52" stroke-width="1.1" stroke-dasharray="3 3"/>
              <polygon points="57,49 67,66 57,83 47,66" fill="${acc}" fill-opacity="0.32"/>
            </g>
            <g transform="rotate(-2 108 68)">
              <rect x="78" y="22" width="58" height="86" rx="8" fill="#f8fafc" stroke="rgba(15,23,42,0.22)" stroke-width="1.4"/>
              <text x="86" y="38" font-family="Inter,sans-serif" font-size="13" font-weight="800" fill="#0f172a">A</text>
              <g transform="translate(94 52) scale(1.06)" color="#0f172a">${SUIT_PATHS.spades}</g>
            </g>
            <g transform="rotate(11 154 74)">
              <rect x="124" y="26" width="58" height="86" rx="8" fill="#ffffff" stroke="${acc}" stroke-width="2"/>
              <text x="132" y="42" font-family="Inter,sans-serif" font-size="13" font-weight="800" fill="#e11d48">K</text>
              <g transform="translate(140 56) scale(1.06)" color="#e11d48">${SUIT_PATHS.hearts}</g>
            </g>
          </svg>
        `;

      case 'minesweeper':
      case 'logiczne':
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <defs>
              <linearGradient id="${gId}" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#1e293b"/>
                <stop offset="100%" stop-color="#0f172a"/>
              </linearGradient>
            </defs>
            <g transform="translate(42 15)">
              <rect x="0" y="0" width="136" height="110" rx="13" fill="url(#${gId})" stroke="rgba(255,255,255,0.16)" stroke-width="1.5"/>
              <g fill="#223047" stroke="rgba(255,255,255,0.12)" stroke-width="1">
                <rect x="10" y="10" width="25" height="25" rx="5"/><rect x="40" y="10" width="25" height="25" rx="5"/>
                <rect x="70" y="10" width="25" height="25" rx="5"/><rect x="100" y="10" width="25" height="25" rx="5" fill="rgba(244,63,94,0.16)" stroke="rgba(244,63,94,0.45)"/>
                <rect x="10" y="42" width="25" height="25" rx="5"/><rect x="40" y="42" width="25" height="25" rx="5" fill="#0d1424"/>
                <rect x="70" y="42" width="25" height="25" rx="5" fill="#0d1424"/><rect x="100" y="42" width="25" height="25" rx="5"/>
                <rect x="10" y="74" width="25" height="25" rx="5" fill="#0d1424"/><rect x="40" y="74" width="25" height="25" rx="5"/>
                <rect x="70" y="74" width="25" height="25" rx="5" fill="#0d1424"/><rect x="100" y="74" width="25" height="25" rx="5"/>
              </g>
              <text x="52.5" y="59.5" text-anchor="middle" font-family="Space Grotesk,Inter,sans-serif" font-size="14" font-weight="800" fill="#38bdf8">1</text>
              <text x="82.5" y="59.5" text-anchor="middle" font-family="Space Grotesk,Inter,sans-serif" font-size="14" font-weight="800" fill="#34d399">2</text>
              <text x="22.5" y="91.5" text-anchor="middle" font-family="Space Grotesk,Inter,sans-serif" font-size="14" font-weight="800" fill="#fbbf24">3</text>
              <line x1="79" y1="79" x2="79" y2="94" stroke="#e2e8f0" stroke-width="2" stroke-linecap="round"/>
              <polygon points="80,79 91,83.5 80,88" fill="#f43f5e"/>
              <circle cx="112.5" cy="22.5" r="5.5" fill="${acc}"/>
              <path d="M112.5 13.5v18M103.5 22.5h18M106 16l13 13M119 16l-13 13" stroke="${acc}" stroke-width="1.6" stroke-linecap="round"/>
              <circle cx="110.8" cy="20.8" r="1.4" fill="#ffffff" opacity="0.8"/>
            </g>
          </svg>
        `;

      case 'kolonia':
      case 'strategiczne': {
        const gSky = uid('ksky');
        const gGlow = uid('kglw');
        const gRed = uid('kred');
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <defs>
              <linearGradient id="${gSky}" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#0b1224"/>
                <stop offset="68%" stop-color="#1c2740"/>
                <stop offset="100%" stop-color="#111827"/>
              </linearGradient>
              <radialGradient id="${gGlow}" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="${acc}" stop-opacity="0.55"/>
                <stop offset="100%" stop-color="${acc}" stop-opacity="0"/>
              </radialGradient>
              <radialGradient id="${gRed}" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="#ef4444" stop-opacity="0.48"/>
                <stop offset="100%" stop-color="#ef4444" stop-opacity="0"/>
              </radialGradient>
            </defs>
            <rect x="14" y="12" width="192" height="116" rx="13" fill="url(#${gSky})" stroke="rgba(255,255,255,0.16)" stroke-width="1.5"/>
            <!-- Księżyc i gwiazdy -->
            <circle cx="166" cy="34" r="10" fill="#fef3c7" opacity="0.9"/>
            <circle cx="166" cy="34" r="18" fill="#fef3c7" opacity="0.14"/>
            <circle cx="122" cy="26" r="1.1" fill="#e2e8f0" opacity="0.8"/>
            <circle cx="141" cy="38" r="1" fill="#e2e8f0" opacity="0.65"/>
            <circle cx="96" cy="24" r="1.2" fill="#e2e8f0" opacity="0.7"/>
            <!-- Dalekie wzgórza -->
            <path d="M15 92 Q68 72 114 84 T205 78 L205 127 L15 127 Z" fill="#172033"/>
            <!-- Warstwa trawy, ziemi i podziemia ze złożami rud -->
            <path d="M15 95 L98 95 Q132 95 148 101 Q168 107 205 94 L205 127 L15 127 Z" fill="#334155"/>
            <path d="M15 95 L98 95 Q132 95 148 101 Q168 107 205 94 L205 99 Q168 112 148 106 Q132 100 98 100 L15 100 Z" fill="#4d7c0f"/>
            <!-- Fosa wodna przed murem -->
            <rect x="115" y="96" width="22" height="9" rx="2" fill="#0284c7" opacity="0.88"/>
            <line x1="117" y1="98" x2="135" y2="98" stroke="#7dd3fc" stroke-width="1.2" opacity="0.7"/>
            <!-- Podziemna mgła (blindness) i złota żyła rudy -->
            <rect x="15" y="109" width="190" height="18" rx="4" fill="#080c15" opacity="0.82"/>
            <rect x="54" y="114" width="6" height="4" rx="1" fill="${acc}"/>
            <rect x="63" y="118" width="5" height="4" rx="1" fill="${acc}" opacity="0.85"/>
            <rect x="148" y="115" width="6" height="5" rx="1" fill="#38bdf8" opacity="0.85"/>
            <!-- Zamek Króla po lewej stronie -->
            <circle cx="62" cy="64" r="34" fill="url(#${gGlow})"/>
            <rect x="26" y="42" width="30" height="53" fill="#1e293b" stroke="rgba(255,255,255,0.22)" stroke-width="1.1"/>
            <rect x="26" y="36" width="7" height="6" fill="#1e293b"/>
            <rect x="37" y="36" width="8" height="6" fill="#1e293b"/>
            <rect x="49" y="36" width="7" height="6" fill="#1e293b"/>
            <!-- Mur obronny i wieża frontowa -->
            <rect x="56" y="64" width="38" height="31" fill="#334155" stroke="rgba(255,255,255,0.18)" stroke-width="1"/>
            <rect x="92" y="54" width="20" height="41" fill="#1e293b" stroke="${acc}" stroke-opacity="0.55" stroke-width="1.2"/>
            <rect x="92" y="49" width="5" height="5" fill="#1e293b"/>
            <rect x="99" y="49" width="6" height="5" fill="#1e293b"/>
            <rect x="107" y="49" width="5" height="5" fill="#1e293b"/>
            <!-- Złote okno sali Króla, korona i sztandar -->
            <rect x="37" y="57" width="8" height="13" rx="4" fill="${acc}"/>
            <path d="M35 31L33.5 23.5l4.2 3L41 21l3.3 5.5 4.2-3L47 31H35Z" fill="${acc}"/>
            <line x1="102" y1="49" x2="102" y2="33" stroke="${acc}" stroke-width="1.5"/>
            <polygon points="103,34 118,38 103,43" fill="#dc2626"/>
            <!-- Pochodnia na murze -->
            <circle cx="75" cy="63" r="3" fill="#fef08a"/>
            <!-- Nadciągający front wroga po prawej stronie -->
            <circle cx="182" cy="84" r="22" fill="url(#${gRed})"/>
            <line x1="186" y1="95" x2="186" y2="71" stroke="#fca5a5" stroke-width="1.5"/>
            <polygon points="186,72 170,77 186,82" fill="#ef4444"/>
            <rect x="160" y="84" width="9" height="11" rx="2" fill="#7f1d1d" stroke="#f87171" stroke-width="1"/>
            <circle cx="164.5" cy="81" r="3" fill="#fca5a5"/>
          </svg>
        `;
      }

      case 'kiosk':
      case 'symulatory': {
        const gSky = uid('ksks');
        const gWin = uid('kskw');
        const gLed = uid('kskl');
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <defs>
              <linearGradient id="${gSky}" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#0b1526"/>
                <stop offset="65%" stop-color="#19283c"/>
                <stop offset="100%" stop-color="#121720"/>
              </linearGradient>
              <radialGradient id="${gWin}" cx="50%" cy="42%" r="60%">
                <stop offset="0%" stop-color="#fef3c7" stop-opacity="0.92"/>
                <stop offset="62%" stop-color="#fde68a" stop-opacity="0.45"/>
                <stop offset="100%" stop-color="#0f172a" stop-opacity="0.9"/>
              </radialGradient>
              <radialGradient id="${gLed}" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stop-color="${acc}" stop-opacity="0.45"/>
                <stop offset="100%" stop-color="${acc}" stop-opacity="0"/>
              </radialGradient>
            </defs>
            <!-- Ramka sceny -->
            <rect x="14" y="12" width="192" height="116" rx="13" fill="url(#${gSky})" stroke="rgba(255,255,255,0.16)" stroke-width="1.5"/>
            <!-- Blok z wielkiej płyty w tle -->
            <rect x="22" y="24" width="42" height="84" fill="#1e293b" opacity="0.72"/>
            <g fill="#fde68a" opacity="0.65">
              <rect x="27" y="31" width="6" height="5"/><rect x="41" y="31" width="6" height="5"/>
              <rect x="27" y="44" width="6" height="5"/><rect x="52" y="44" width="6" height="5"/>
              <rect x="38" y="57" width="6" height="5"/>
            </g>
            <rect x="164" y="34" width="34" height="74" fill="#1e293b" opacity="0.65"/>
            <g fill="#fde68a" opacity="0.55">
              <rect x="170" y="42" width="6" height="5"/><rect x="184" y="54" width="6" height="5"/>
            </g>
            <!-- Chodnik z płyt -->
            <rect x="15" y="106" width="190" height="21" rx="4" fill="#1e2530"/>
            <line x1="15" y1="106" x2="205" y2="106" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>
            <!-- Poświata szyldu LED -->
            <ellipse cx="110" cy="40" rx="68" ry="20" fill="url(#${gLed})"/>
            <!-- Zielona stalowa budka kiosku Ruch -->
            <rect x="46" y="42" width="128" height="66" rx="4" fill="#183d2e" stroke="#2f6e53" stroke-width="1.6"/>
            <!-- Daszek z falistą listwą -->
            <rect x="40" y="34" width="140" height="10" rx="3" fill="#0f291e" stroke="#4ade80" stroke-opacity="0.45" stroke-width="1.1"/>
            <!-- Szyld KIOSK MECEPY -->
            <rect x="64" y="22" width="92" height="14" rx="3" fill="#091118" stroke="${acc}" stroke-width="1.3"/>
            <text x="110" y="31.5" text-anchor="middle" font-family="Space Grotesk,Inter,sans-serif" font-size="8" font-weight="800" letter-spacing="0.08em" fill="#fef08a">KIOSK MECEPY</text>
            <!-- Lewa gablota z prasą -->
            <rect x="52" y="50" width="24" height="36" rx="2" fill="#0f232c" stroke="rgba(186,230,253,0.45)" stroke-width="1"/>
            <rect x="55" y="54" width="8" height="11" rx="1" fill="#e2e8f0"/>
            <rect x="65" y="54" width="8" height="11" rx="1" fill="#facc15"/>
            <rect x="55" y="68" width="18" height="8" rx="1" fill="#16a34a"/>
            <!-- Centralne rozświetlone okienko wydawcze -->
            <rect x="81" y="48" width="58" height="40" rx="2.5" fill="url(#${gWin})" stroke="#0b1f16" stroke-width="1.6"/>
            <!-- Górna półka z paczkami papierosów w środku -->
            <rect x="86" y="52" width="7" height="9" rx="1" fill="#dc2626"/>
            <rect x="95" y="52" width="7" height="9" rx="1" fill="#2563eb"/>
            <rect x="104" y="52" width="7" height="9" rx="1" fill="#16a34a"/>
            <!-- Naklejka 18+ na szybie -->
            <rect x="122" y="51" width="14" height="9" rx="1.5" fill="#dc2626" stroke="#ffffff" stroke-width="0.7"/>
            <text x="129" y="58" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="5.8" font-weight="800" fill="#ffffff">18+</text>
            <!-- Otwór podawczy + metalowy parapet/tacka -->
            <rect x="95" y="74" width="30" height="13" rx="2" fill="#0d171c" opacity="0.82"/>
            <rect x="78" y="86" width="64" height="5" rx="2" fill="#cbd5e1" stroke="#334155" stroke-width="1"/>
            <!-- Prawa witryna lodówki (chłodny błękit) -->
            <rect x="144" y="50" width="24" height="36" rx="2" fill="#0c2d48" stroke="#7dd3fc" stroke-opacity="0.65" stroke-width="1"/>
            <rect x="148" y="55" width="4" height="10" rx="1" fill="#fef08a"/>
            <rect x="154" y="55" width="4" height="10" rx="1" fill="#fb7185"/>
            <rect x="160" y="55" width="4" height="10" rx="1" fill="#38bdf8"/>
            <rect x="148" y="69" width="5" height="11" rx="1" fill="#dc2626"/>
            <rect x="155" y="69" width="5" height="11" rx="1" fill="#22c55e"/>
            <!-- Dolne panele kiosku + mały banknot Banku Mecepy na pierwszym planie -->
            <rect x="52" y="94" width="116" height="10" rx="1.5" fill="#112b20" stroke="rgba(255,255,255,0.08)"/>
            <g transform="translate(152 94) rotate(-8)">
              <rect x="0" y="0" width="36" height="19" rx="2.5" fill="#a5d4bf" stroke="#103b2a" stroke-width="1.1"/>
              <rect x="24" y="0.5" width="11.5" height="18" rx="1.5" fill="#267355"/>
              <circle cx="14" cy="9.5" r="5" fill="#fef9c3" stroke="#267355" stroke-width="0.8"/>
              <text x="30" y="12.5" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="6.5" font-weight="800" fill="#ffffff">100</text>
            </g>
          </svg>
        `;
      }

      case '2048':
      case 'liczbowe':
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <g transform="translate(46 15)">
              <rect x="0" y="0" width="128" height="110" rx="13" fill="rgba(15,23,42,0.9)" stroke="rgba(255,255,255,0.16)" stroke-width="1.5"/>
              <rect x="10" y="10" width="50" height="41" rx="8" fill="#1e293b" stroke="rgba(255,255,255,0.08)"/>
              <text x="35" y="36" text-anchor="middle" font-family="Space Grotesk,Inter,sans-serif" font-size="16" font-weight="800" fill="#94a3b8">64</text>
              <rect x="68" y="10" width="50" height="41" rx="8" fill="#0284c7"/>
              <text x="93" y="36" text-anchor="middle" font-family="Space Grotesk,Inter,sans-serif" font-size="15" font-weight="800" fill="#ffffff">256</text>
              <rect x="10" y="59" width="50" height="41" rx="8" fill="#7c3aed"/>
              <text x="35" y="85" text-anchor="middle" font-family="Space Grotesk,Inter,sans-serif" font-size="14.5" font-weight="800" fill="#ffffff">512</text>
              <rect x="68" y="59" width="50" height="41" rx="8" fill="${acc}"/>
              <text x="93" y="85" text-anchor="middle" font-family="Space Grotesk,Inter,sans-serif" font-size="13.5" font-weight="900" fill="#070a10">2048</text>
            </g>
          </svg>
        `;

      case 'sudoku':
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <g transform="translate(55 15)">
              <rect x="0" y="0" width="110" height="110" rx="11" fill="rgba(15,23,42,0.92)" stroke="${acc}" stroke-width="2"/>
              <rect x="37" y="1" width="36" height="108" fill="${acc}" fill-opacity="0.06"/>
              <rect x="1" y="37" width="108" height="36" fill="${acc}" fill-opacity="0.06"/>
              <rect x="37" y="37" width="36" height="36" rx="4" fill="${acc}" fill-opacity="0.22" stroke="${acc}" stroke-width="1.2"/>
              <line x1="37" y1="0" x2="37" y2="110" stroke="rgba(255,255,255,0.34)" stroke-width="1.6"/>
              <line x1="73" y1="0" x2="73" y2="110" stroke="rgba(255,255,255,0.34)" stroke-width="1.6"/>
              <line x1="0" y1="37" x2="110" y2="37" stroke="rgba(255,255,255,0.34)" stroke-width="1.6"/>
              <line x1="0" y1="73" x2="110" y2="73" stroke="rgba(255,255,255,0.34)" stroke-width="1.6"/>
              <text x="19" y="24" text-anchor="middle" font-family="Space Grotesk,Inter,sans-serif" font-size="16" font-weight="800" fill="#e2e8f0">5</text>
              <text x="91" y="24" text-anchor="middle" font-family="Space Grotesk,Inter,sans-serif" font-size="16" font-weight="800" fill="#94a3b8">9</text>
              <text x="55" y="61" text-anchor="middle" font-family="Space Grotesk,Inter,sans-serif" font-size="19" font-weight="900" fill="${acc}">7</text>
              <text x="19" y="97" text-anchor="middle" font-family="Space Grotesk,Inter,sans-serif" font-size="16" font-weight="800" fill="#94a3b8">3</text>
              <text x="91" y="97" text-anchor="middle" font-family="Space Grotesk,Inter,sans-serif" font-size="16" font-weight="800" fill="#e2e8f0">1</text>
            </g>
          </svg>
        `;

      case 'snake':
      case 'arcade':
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <rect x="24" y="15" width="172" height="110" rx="13" fill="rgba(13,20,36,0.92)" stroke="rgba(255,255,255,0.16)" stroke-width="1.5"/>
            <g stroke="rgba(255,255,255,0.05)" stroke-width="1">
              <line x1="58" y1="16" x2="58" y2="124"/><line x1="92" y1="16" x2="92" y2="124"/>
              <line x1="126" y1="16" x2="126" y2="124"/><line x1="160" y1="16" x2="160" y2="124"/>
              <line x1="25" y1="52" x2="195" y2="52"/><line x1="25" y1="88" x2="195" y2="88"/>
            </g>
            <path d="M50 96 H102 V56 H148" fill="none" stroke="${acc}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M50 96 H102 V56 H146" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="151" cy="53" r="2.1" fill="#070a10"/>
            <circle cx="151" cy="59" r="2.1" fill="#070a10"/>
            <circle cx="174" cy="56" r="11" fill="#f43f5e" fill-opacity="0.22"/>
            <circle cx="174" cy="56" r="6.5" fill="#f43f5e"/>
            <circle cx="172" cy="54" r="1.9" fill="#ffffff" opacity="0.8"/>
          </svg>
        `;

      case 'tetris':
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <rect x="46" y="13" width="128" height="114" rx="11" fill="rgba(13,20,36,0.92)" stroke="rgba(255,255,255,0.16)" stroke-width="1.5"/>
            <g fill="none" stroke="${acc}" stroke-opacity="0.38" stroke-width="1.3" stroke-dasharray="3 2">
              <rect x="99" y="75" width="20" height="20" rx="3"/>
              <rect x="77" y="97" width="20" height="20" rx="3"/>
              <rect x="99" y="97" width="20" height="20" rx="3"/>
              <rect x="121" y="97" width="20" height="20" rx="3"/>
            </g>
            <g fill="${acc}" stroke="rgba(255,255,255,0.32)" stroke-width="1">
              <rect x="98" y="22" width="22" height="22" rx="4"/>
              <rect x="76" y="44" width="22" height="22" rx="4"/>
              <rect x="98" y="44" width="22" height="22" rx="4"/>
              <rect x="120" y="44" width="22" height="22" rx="4"/>
            </g>
            <g stroke="rgba(255,255,255,0.22)" stroke-width="1">
              <rect x="54" y="96" width="22" height="22" rx="4" fill="#38bdf8"/>
              <rect x="54" y="74" width="22" height="22" rx="4" fill="#38bdf8"/>
              <rect x="142" y="96" width="22" height="22" rx="4" fill="#a78bfa"/>
              <rect x="142" y="74" width="22" height="22" rx="4" fill="#a78bfa"/>
            </g>
          </svg>
        `;

      case 'memory':
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <g transform="translate(38 18)">
              <rect x="0" y="4" width="44" height="44" rx="9" fill="#162136" stroke="rgba(255,255,255,0.18)" stroke-width="1.4"/>
              <circle cx="22" cy="26" r="7" fill="none" stroke="rgba(255,255,255,0.26)" stroke-width="1.6"/>
              <rect x="50" y="4" width="44" height="44" rx="9" fill="${acc}" fill-opacity="0.2" stroke="${acc}" stroke-width="2"/>
              <polygon points="72,15 82,26 72,37 62,26" fill="${acc}"/>
              <rect x="100" y="4" width="44" height="44" rx="9" fill="#162136" stroke="rgba(255,255,255,0.18)" stroke-width="1.4"/>
              <rect x="0" y="56" width="44" height="44" rx="9" fill="#162136" stroke="rgba(255,255,255,0.18)" stroke-width="1.4"/>
              <rect x="50" y="56" width="44" height="44" rx="9" fill="#162136" stroke="rgba(255,255,255,0.18)" stroke-width="1.4"/>
              <rect x="100" y="56" width="44" height="44" rx="9" fill="${acc}" fill-opacity="0.2" stroke="${acc}" stroke-width="2"/>
              <polygon points="122,67 132,78 122,89 112,78" fill="${acc}"/>
              <path d="M84 40 L108 64" stroke="${acc}" stroke-width="1.8" stroke-dasharray="4 3" stroke-linecap="round"/>
            </g>
          </svg>
        `;

      case 'planszowe':
      case 'chess':
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <g transform="translate(55 15)">
              <rect x="0" y="0" width="110" height="110" rx="11" fill="#0d1424" stroke="rgba(255,255,255,0.18)" stroke-width="1.5"/>
              <rect x="5" y="5" width="25" height="25" rx="3" fill="rgba(255,255,255,0.09)"/>
              <rect x="55" y="5" width="25" height="25" rx="3" fill="rgba(255,255,255,0.09)"/>
              <rect x="30" y="30" width="25" height="25" rx="3" fill="rgba(255,255,255,0.09)"/>
              <rect x="80" y="30" width="25" height="25" rx="3" fill="rgba(255,255,255,0.09)"/>
              <rect x="5" y="55" width="25" height="25" rx="3" fill="rgba(255,255,255,0.09)"/>
              <rect x="55" y="55" width="25" height="25" rx="3" fill="rgba(255,255,255,0.09)"/>
              <rect x="30" y="80" width="25" height="25" rx="3" fill="rgba(255,255,255,0.09)"/>
              <rect x="80" y="80" width="25" height="25" rx="3" fill="rgba(255,255,255,0.09)"/>
              <circle cx="42.5" cy="42.5" r="10.5" fill="${acc}" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1.5"/>
              <circle cx="42.5" cy="42.5" r="5" fill="none" stroke="#070a10" stroke-opacity="0.45" stroke-width="1.5"/>
              <circle cx="67.5" cy="67.5" r="10.5" fill="#e2e8f0"/>
              <circle cx="67.5" cy="67.5" r="5" fill="none" stroke="#0f172a" stroke-opacity="0.35" stroke-width="1.5"/>
            </g>
          </svg>
        `;

      case 'word':
      case 'slowne':
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <g transform="translate(26 24)">
              <rect x="0" y="0" width="30" height="36" rx="6" fill="#34d399"/><text x="15" y="24" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="16" font-weight="800" fill="#070a10">G</text>
              <rect x="35" y="0" width="30" height="36" rx="6" fill="#1e293b" stroke="rgba(255,255,255,0.14)"/><text x="50" y="24" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="16" font-weight="800" fill="#94a3b8">R</text>
              <rect x="70" y="0" width="30" height="36" rx="6" fill="#fbbf24"/><text x="85" y="24" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="16" font-weight="800" fill="#070a10">A</text>
              <rect x="105" y="0" width="30" height="36" rx="6" fill="#1e293b" stroke="rgba(255,255,255,0.14)"/><text x="120" y="24" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="16" font-weight="800" fill="#94a3b8">C</text>
              <rect x="140" y="0" width="30" height="36" rx="6" fill="${acc}"/><text x="155" y="24" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-size="16" font-weight="800" fill="#070a10">Z</text>
              <g fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.16)" stroke-width="1.2">
                <rect x="0" y="48" width="30" height="36" rx="6"/>
                <rect x="35" y="48" width="30" height="36" rx="6"/>
                <rect x="70" y="48" width="30" height="36" rx="6"/>
                <rect x="105" y="48" width="30" height="36" rx="6"/>
                <rect x="140" y="48" width="30" height="36" rx="6"/>
              </g>
            </g>
          </svg>
        `;

      case 'soon':
        return `
          <svg viewBox="0 0 150 112" aria-hidden="true">
            <rect x="18" y="16" width="114" height="80" rx="14" fill="rgba(13,20,36,0.78)" stroke="${acc}" stroke-opacity="0.58" stroke-width="1.8" stroke-dasharray="6 4"/>
            <line x1="34" y1="30" x2="64" y2="30" stroke="rgba(255,255,255,0.18)" stroke-width="2" stroke-linecap="round"/>
            <circle cx="114" cy="30" r="3" fill="${acc}" opacity="0.8"/>
            <circle cx="104" cy="30" r="3" fill="rgba(255,255,255,0.2)"/>
            <g stroke="${acc}" stroke-width="2.6" stroke-linecap="round" fill="none">
              <line x1="75" y1="44" x2="75" y2="74"/>
              <line x1="60" y1="59" x2="90" y2="59"/>
            </g>
            <path d="M26 84 h22 m54 0 h22" stroke="${acc}" stroke-opacity="0.32" stroke-width="1.6" stroke-linecap="round"/>
          </svg>
        `;

      default:
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <rect x="34" y="24" width="152" height="92" rx="26" fill="rgba(13,20,36,0.92)" stroke="${acc}" stroke-width="2"/>
            <line x1="66" y1="70" x2="96" y2="70" stroke="#e2e8f0" stroke-width="5.5" stroke-linecap="round"/>
            <line x1="81" y1="55" x2="81" y2="85" stroke="#e2e8f0" stroke-width="5.5" stroke-linecap="round"/>
            <circle cx="136" cy="60" r="6.5" fill="${acc}"/>
            <circle cx="154" cy="74" r="6.5" fill="#38bdf8"/>
            <circle cx="126" cy="80" r="5.5" fill="#34d399"/>
          </svg>
        `;
    }
  }

  // =========================================================================
  // 4. ILUSTRACJE NAKŁADEK (WYGRANA, KONIEC GRY, PAUZA)
  // =========================================================================
  function renderOverlayArt(type) {
    if (type === 'win') {
      return `
        <svg viewBox="0 0 84 84" aria-hidden="true">
          <circle cx="42" cy="42" r="38" fill="rgba(251,191,36,0.13)" stroke="rgba(251,191,36,0.48)" stroke-width="1.8"/>
          <path d="M27 23h30v14c0 9.2-6.7 16.5-15 16.5S27 46.2 27 37V23Z" fill="#fbbf24" stroke="#fef08a" stroke-width="1.8"/>
          <path d="M27 27h-6.5c0 8.2 3.2 12.5 7.5 13.5M57 27h6.5c0 8.2-3.2 12.5-7.5 13.5" fill="none" stroke="#fbbf24" stroke-width="2.6" stroke-linecap="round"/>
          <line x1="42" y1="53.5" x2="42" y2="63" stroke="#fbbf24" stroke-width="4.2" stroke-linecap="round"/>
          <rect x="29" y="62" width="26" height="5.5" rx="2.75" fill="#f59e0b"/>
        </svg>
      `;
    }
    if (type === 'lose') {
      return `
        <svg viewBox="0 0 84 84" aria-hidden="true">
          <circle cx="42" cy="42" r="38" fill="rgba(248,113,113,0.13)" stroke="rgba(248,113,113,0.48)" stroke-width="1.8"/>
          <path d="M29 29l26 26M55 29L29 55" stroke="#f87171" stroke-width="5.2" stroke-linecap="round"/>
        </svg>
      `;
    }
    return `
      <svg viewBox="0 0 84 84" aria-hidden="true">
        <circle cx="42" cy="42" r="38" fill="rgba(56,189,248,0.13)" stroke="rgba(56,189,248,0.48)" stroke-width="1.8"/>
        <rect x="29" y="25" width="8.5" height="34" rx="3.2" fill="#38bdf8"/>
        <rect x="46.5" y="25" width="8.5" height="34" rx="3.2" fill="#38bdf8"/>
      </svg>
    `;
  }

  // =========================================================================
  // 5. KOLEKCJONERSKIE MEDALE ODZNAK (STATYSTYKI)
  // =========================================================================
  function renderBadge(badgeId, unlocked = false) {
    const col = unlocked ? 'var(--mg-accent,#f97316)' : '#64748b';
    const symbols = {
      first_play: '<polygon points="20,16 32,23 20,30" fill="currentColor"/>',
      first_win:  '<polygon points="24,13 26.8,19.4 33.8,20.2 28.6,24.8 30,31.6 24,28.1 18,31.6 19.4,24.8 14.2,20.2 21.2,19.4" fill="currentColor"/>',
      wins_5:     '<path d="M14 29L12 18l6.5 4.2L24 14.5l5.5 7.7L36 18l-2 11H14Z" fill="currentColor"/>',
      explorer:   '<circle cx="24" cy="23" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><polygon points="24,16 26.8,23 24,30 21.2,23" fill="currentColor"/>',
      time_30:    '<circle cx="24" cy="23" r="9" fill="none" stroke="currentColor" stroke-width="2"/><polyline points="24 18 24 23 28.2 25.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
      master_25:  '<polygon points="24,12 34,18.5 30.5,30.5 17.5,30.5 14,18.5" fill="currentColor" fill-opacity="0.88"/>'
    };
    const inner = symbols[badgeId] || symbols.first_win;
    return `
      <svg viewBox="0 0 48 48" style="color:${col};" aria-hidden="true">
        <polygon points="24,3 42,13.5 42,34.5 24,45 6,34.5 6,13.5" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
        ${inner}
      </svg>
    `;
  }

  // =========================================================================
  // 6. IKONY INTERFEJSU UI
  // =========================================================================
  const ICONS = Object.freeze({
    heart:    '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21.2l7.7-7.7 1.1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
    play:     '<polygon points="6 4 20 12 6 20 6 4"/>',
    check:    '<polyline points="20 6 9 17 4 12"/>',
    cross:    '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    flag:     '<path d="M4 22V4"/><path d="M4 5h12l-2.5 4.5L16 14H4"/>',
    mine:     '<circle cx="12" cy="12" r="4.5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2"/>',
    castle:   '<path d="M4 21V8h3V5h2v3h6V5h2v3h3v13H4z"/><path d="M10 21v-5a2 2 0 0 1 4 0v5"/>',
    kiosk:    '<path d="M3 9h18l-1.5-4h-15L3 9Z"/><rect x="4" y="9" width="16" height="11" rx="1"/><rect x="8" y="12" width="8" height="5" rx="0.5"/><line x1="2" y1="20" x2="22" y2="20"/>',
    soundOn:  '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>',
    soundOff: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>',
    crown:    '<path d="M3 18L5 8l5 4 2-6 2 6 5-4 2 10H3Z"/>',
    clock:    '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>',
    undo:     '<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
    hint:     '<path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2Z"/>'
  });

  function renderIcon(name, cls = '') {
    const path = ICONS[name] || ICONS.play;
    return `<svg class="${esc(cls)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  }

  window.GameArt = Object.freeze({
    SUIT_PATHS,
    renderSuit,
    renderPlayingCard,
    renderLogo,
    renderCover,
    renderOverlayArt,
    renderBadge,
    renderIcon
  });
})();
