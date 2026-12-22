/* ==========================================================================
   MECEPY GRY — Biblioteka Ilustracji Wektorowych SVG (100% SVG, ZERO EMOJI)
   Okładki gier i kategorii, figury i kolory kart, medale odznak, trofea i ikony.
   Eksport globalny: window.GameArt
   ========================================================================== */
(function () {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // =========================================================================
  // 1. WEKTOROWE KOLORY KART (ZERO ZNAKÓW UNICODE)
  // =========================================================================
  const SUIT_PATHS = Object.freeze({
    spades:   '<path d="M12 2.5C9.5 6.8 4.2 10.1 4.2 14.3c0 2.5 1.9 4.3 4.2 4.3 1.4 0 2.5-.6 3.1-1.5-.1 1.6-.7 3.1-2.1 4.4h5.2c-1.4-1.3-2-2.8-2.1-4.4.6.9 1.7 1.5 3.1 1.5 2.3 0 4.2-1.8 4.2-4.3 0-4.2-5.3-7.5-7.8-11.8Z" fill="currentColor"/>',
    hearts:   '<path d="M12 21.2C10.8 20.1 3.6 14.4 3.6 9.1c0-2.9 2.2-5.1 4.9-5.1 1.6 0 2.9.8 3.5 2 .6-1.2 1.9-2 3.5-2 2.7 0 4.9 2.2 4.9 5.1 0 5.3-7.2 11-8.4 12.1Z" fill="currentColor"/>',
    diamonds: '<path d="M12 2.4L19.8 12 12 21.6 4.2 12 12 2.4Z" fill="currentColor"/>',
    clubs:    '<path d="M12 3.2a3.7 3.7 0 0 0-3.7 3.7c0 1.2.6 2.3 1.5 2.9a3.8 3.8 0 0 0-5.6 3.3A3.8 3.8 0 0 0 8 16.9c1.3 0 2.4-.6 3.1-1.5-.1 2-.7 3.6-2.1 5.1h6c-1.4-1.5-2-3.1-2.1-5.1.7.9 1.8 1.5 3.1 1.5a3.8 3.8 0 0 0 3.8-3.8 3.8 3.8 0 0 0-5.6-3.3c.9-.6 1.5-1.7 1.5-2.9A3.7 3.7 0 0 0 12 3.2Z" fill="currentColor"/>'
  });

  function renderSuit(suit, size = 16, cls = '') {
    const key = String(suit || 'spades').toLowerCase();
    const path = SUIT_PATHS[key] || SUIT_PATHS.spades;
    return `<svg class="${esc(cls)}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
  }

  // Pełna wektorowa karta do gry (przód lub rewers)
  function renderPlayingCard(card, opts = {}) {
    const faceUp = opts.faceUp !== undefined ? Boolean(opts.faceUp) : (card ? card.faceUp !== false : true);
    if (!faceUp || !card) {
      return `
        <svg viewBox="0 0 84 118" width="100%" height="100%" aria-hidden="true">
          <rect x="4" y="4" width="76" height="110" rx="7" fill="none" stroke="var(--mg-accent,#f97316)" stroke-opacity="0.55" stroke-width="1.4"/>
          <rect x="9" y="9" width="66" height="100" rx="4" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="1" stroke-dasharray="3 3"/>
          <polygon points="42,34 58,59 42,84 26,59" fill="var(--mg-accent,#f97316)" fill-opacity="0.22" stroke="var(--mg-accent,#f97316)" stroke-width="1.4"/>
          <circle cx="42" cy="59" r="5" fill="var(--mg-accent,#f97316)" fill-opacity="0.8"/>
        </svg>
      `;
    }

    const suit = String(card.suit || 'spades').toLowerCase();
    const rank = String(card.rank || 'A').toUpperCase();
    const suitPath = SUIT_PATHS[suit] || SUIT_PATHS.spades;
    const isFace = rank === 'J' || rank === 'Q' || rank === 'K';

    const centerArt = isFace
      ? `
        <g transform="translate(24 38)">
          <rect x="0" y="0" width="36" height="42" rx="5" fill="currentColor" fill-opacity="0.08" stroke="currentColor" stroke-opacity="0.28" stroke-width="1.2"/>
          <path d="M8 22L10 12l8 5 8-5 2 10H8Z" fill="currentColor" fill-opacity="0.85"/>
          <rect x="8" y="24" width="20" height="3" rx="1.5" fill="currentColor" fill-opacity="0.5"/>
          <text x="18" y="38" text-anchor="middle" font-family="Inter,sans-serif" font-size="11" font-weight="800" fill="currentColor">${esc(rank)}</text>
        </g>
      `
      : `<g transform="translate(26 43) scale(1.35)">${suitPath}</g>`;

    return `
      <svg viewBox="0 0 84 118" width="100%" height="100%" aria-hidden="true">
        <text x="9" y="19" font-family="Inter,sans-serif" font-size="14" font-weight="800" fill="currentColor">${esc(rank)}</text>
        <g transform="translate(7.5 22) scale(0.48)">${suitPath}</g>

        ${centerArt}

        <g transform="rotate(180 42 59)">
          <text x="9" y="19" font-family="Inter,sans-serif" font-size="14" font-weight="800" fill="currentColor">${esc(rank)}</text>
          <g transform="translate(7.5 22) scale(0.48)">${suitPath}</g>
        </g>
      </svg>
    `;
  }

  // =========================================================================
  // 2. ILUSTRACJE OKŁADEK GIER I KATEGORII (VIEWBOX 220x140)
  // =========================================================================
  function renderCover(artKey, accent = '#f97316') {
    const key = String(artKey || 'arcade').toLowerCase();
    const acc = esc(accent || '#f97316');

    switch (key) {
      case 'solitaire':
      case 'karciane':
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <rect x="28" y="24" width="54" height="78" rx="8" fill="#131c2e" stroke="rgba(255,255,255,0.22)" stroke-width="1.6" transform="rotate(-11 55 63)"/>
            <rect x="34" y="30" width="42" height="66" rx="5" fill="none" stroke="${acc}" stroke-opacity="0.45" stroke-width="1.2" stroke-dasharray="3 3" transform="rotate(-11 55 63)"/>
            <g transform="rotate(-2 104 68)">
              <rect x="76" y="24" width="58" height="84" rx="8" fill="#f8fafc" stroke="rgba(15,23,42,0.22)" stroke-width="1.5"/>
              <text x="84" y="40" font-family="Inter,sans-serif" font-size="13" font-weight="800" fill="#0f172a">A</text>
              <g transform="translate(93 52) scale(1.0)" color="#0f172a">${SUIT_PATHS.spades}</g>
            </g>
            <g transform="rotate(10 154 72)">
              <rect x="124" y="26" width="58" height="84" rx="8" fill="#ffffff" stroke="${acc}" stroke-width="2"/>
              <text x="132" y="42" font-family="Inter,sans-serif" font-size="13" font-weight="800" fill="#e11d48">K</text>
              <g transform="translate(141 54) scale(1.0)" color="#e11d48">${SUIT_PATHS.hearts}</g>
            </g>
          </svg>
        `;

      case 'minesweeper':
      case 'logiczne':
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <g transform="translate(44 16)">
              <rect x="0" y="0" width="132" height="108" rx="12" fill="rgba(15,23,42,0.85)" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>
              <g fill="#1e293b" stroke="rgba(255,255,255,0.12)" stroke-width="1">
                <rect x="10" y="10" width="24" height="24" rx="5"/><rect x="39" y="10" width="24" height="24" rx="5"/>
                <rect x="68" y="10" width="24" height="24" rx="5"/><rect x="97" y="10" width="24" height="24" rx="5"/>
                <rect x="10" y="41" width="24" height="24" rx="5"/><rect x="39" y="41" width="24" height="24" rx="5" fill="#0f172a"/>
                <rect x="68" y="41" width="24" height="24" rx="5" fill="#0f172a"/><rect x="97" y="41" width="24" height="24" rx="5"/>
                <rect x="10" y="72" width="24" height="24" rx="5" fill="#0f172a"/><rect x="39" y="72" width="24" height="24" rx="5"/>
                <rect x="68" y="72" width="24" height="24" rx="5" fill="#0f172a"/><rect x="97" y="72" width="24" height="24" rx="5"/>
              </g>
              <text x="51" y="58" text-anchor="middle" font-family="Inter,sans-serif" font-size="14" font-weight="800" fill="#38bdf8">1</text>
              <text x="80" y="58" text-anchor="middle" font-family="Inter,sans-serif" font-size="14" font-weight="800" fill="#34d399">2</text>
              <text x="22" y="89" text-anchor="middle" font-family="Inter,sans-serif" font-size="14" font-weight="800" fill="#fbbf24">3</text>
              <!-- Flaga na polu (3,3) -->
              <line x1="77" y1="77" x2="77" y2="91" stroke="#e2e8f0" stroke-width="2" stroke-linecap="round"/>
              <polygon points="78,77 88,81 78,85" fill="#f43f5e"/>
              <!-- Mina w prawym górnym rogu -->
              <circle cx="109" cy="22" r="5.5" fill="${acc}"/>
              <path d="M109 13v18M100 22h18M103 16l12 12M115 16l-12 12" stroke="${acc}" stroke-width="1.6" stroke-linecap="round"/>
            </g>
          </svg>
        `;

      case '2048':
      case 'liczbowe':
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <g transform="translate(48 16)">
              <rect x="0" y="0" width="124" height="108" rx="12" fill="rgba(15,23,42,0.85)" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>
              <rect x="10" y="10" width="48" height="40" rx="8" fill="#1e293b"/>
              <text x="34" y="36" text-anchor="middle" font-family="Inter,sans-serif" font-size="16" font-weight="800" fill="#94a3b8">64</text>
              <rect x="66" y="10" width="48" height="40" rx="8" fill="#0284c7"/>
              <text x="90" y="36" text-anchor="middle" font-family="Inter,sans-serif" font-size="15" font-weight="800" fill="#ffffff">256</text>
              <rect x="10" y="58" width="48" height="40" rx="8" fill="#7c3aed"/>
              <text x="34" y="84" text-anchor="middle" font-family="Inter,sans-serif" font-size="14" font-weight="800" fill="#ffffff">512</text>
              <rect x="66" y="58" width="48" height="40" rx="8" fill="${acc}"/>
              <text x="90" y="84" text-anchor="middle" font-family="Inter,sans-serif" font-size="13.5" font-weight="900" fill="#070a11">2048</text>
            </g>
          </svg>
        `;

      case 'sudoku':
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <g transform="translate(56 16)">
              <rect x="0" y="0" width="108" height="108" rx="10" fill="rgba(15,23,42,0.88)" stroke="${acc}" stroke-width="2"/>
              <line x1="36" y1="0" x2="36" y2="108" stroke="rgba(255,255,255,0.32)" stroke-width="1.6"/>
              <line x1="72" y1="0" x2="72" y2="108" stroke="rgba(255,255,255,0.32)" stroke-width="1.6"/>
              <line x1="0" y1="36" x2="108" y2="36" stroke="rgba(255,255,255,0.32)" stroke-width="1.6"/>
              <line x1="0" y1="72" x2="108" y2="72" stroke="rgba(255,255,255,0.32)" stroke-width="1.6"/>
              <rect x="38" y="38" width="32" height="32" rx="4" fill="${acc}" fill-opacity="0.2"/>
              <text x="18" y="24" text-anchor="middle" font-family="Inter,sans-serif" font-size="16" font-weight="800" fill="#e2e8f0">5</text>
              <text x="90" y="24" text-anchor="middle" font-family="Inter,sans-serif" font-size="16" font-weight="800" fill="#94a3b8">9</text>
              <text x="54" y="60" text-anchor="middle" font-family="Inter,sans-serif" font-size="18" font-weight="900" fill="${acc}">7</text>
              <text x="18" y="96" text-anchor="middle" font-family="Inter,sans-serif" font-size="16" font-weight="800" fill="#94a3b8">3</text>
              <text x="90" y="96" text-anchor="middle" font-family="Inter,sans-serif" font-size="16" font-weight="800" fill="#e2e8f0">1</text>
            </g>
          </svg>
        `;

      case 'snake':
      case 'arcade':
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <rect x="26" y="16" width="168" height="108" rx="12" fill="rgba(15,23,42,0.88)" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>
            <path d="M52 94 H104 V56 H148" fill="none" stroke="${acc}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="151" cy="53" r="2.2" fill="#070a11"/>
            <circle cx="151" cy="59" r="2.2" fill="#070a11"/>
            <circle cx="170" cy="56" r="7" fill="#f43f5e"/>
            <circle cx="168" cy="54" r="2" fill="rgba(255,255,255,0.65)"/>
            <rect x="44" y="32" width="16" height="16" rx="4" fill="rgba(255,255,255,0.06)"/>
            <rect x="134" y="88" width="16" height="16" rx="4" fill="rgba(255,255,255,0.06)"/>
          </svg>
        `;

      case 'tetris':
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <rect x="46" y="14" width="128" height="112" rx="10" fill="rgba(15,23,42,0.88)" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>
            <!-- Klocek T -->
            <g fill="${acc}" stroke="rgba(255,255,255,0.28)" stroke-width="1">
              <rect x="98" y="24" width="22" height="22" rx="4"/>
              <rect x="76" y="46" width="22" height="22" rx="4"/>
              <rect x="98" y="46" width="22" height="22" rx="4"/>
              <rect x="120" y="46" width="22" height="22" rx="4"/>
            </g>
            <!-- Dolne ułożone bloki -->
            <g stroke="rgba(255,255,255,0.2)" stroke-width="1">
              <rect x="54" y="96" width="22" height="22" rx="4" fill="#38bdf8"/>
              <rect x="76" y="96" width="22" height="22" rx="4" fill="#38bdf8"/>
              <rect x="98" y="96" width="22" height="22" rx="4" fill="#34d399"/>
              <rect x="120" y="96" width="22" height="22" rx="4" fill="#a78bfa"/>
              <rect x="142" y="96" width="22" height="22" rx="4" fill="#a78bfa"/>
              <rect x="142" y="74" width="22" height="22" rx="4" fill="#a78bfa"/>
            </g>
          </svg>
        `;

      case 'planszowe':
      case 'chess':
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <g transform="translate(56 16)">
              <rect x="0" y="0" width="108" height="108" rx="10" fill="#0f172a" stroke="rgba(255,255,255,0.18)" stroke-width="1.5"/>
              <rect x="4" y="4" width="25" height="25" rx="3" fill="rgba(255,255,255,0.08)"/>
              <rect x="54" y="4" width="25" height="25" rx="3" fill="rgba(255,255,255,0.08)"/>
              <rect x="29" y="29" width="25" height="25" rx="3" fill="rgba(255,255,255,0.08)"/>
              <rect x="79" y="29" width="25" height="25" rx="3" fill="rgba(255,255,255,0.08)"/>
              <rect x="4" y="54" width="25" height="25" rx="3" fill="rgba(255,255,255,0.08)"/>
              <rect x="54" y="54" width="25" height="25" rx="3" fill="rgba(255,255,255,0.08)"/>
              <rect x="29" y="79" width="25" height="25" rx="3" fill="rgba(255,255,255,0.08)"/>
              <rect x="79" y="79" width="25" height="25" rx="3" fill="rgba(255,255,255,0.08)"/>
              <circle cx="41.5" cy="41.5" r="9" fill="${acc}"/>
              <circle cx="66.5" cy="66.5" r="9" fill="#e2e8f0"/>
            </g>
          </svg>
        `;

      case 'soon':
        return `
          <svg viewBox="0 0 140 110" aria-hidden="true">
            <rect x="16" y="18" width="108" height="74" rx="14" fill="rgba(15,23,42,0.72)" stroke="${acc}" stroke-opacity="0.55" stroke-width="1.8" stroke-dasharray="5 4"/>
            <g stroke="${acc}" stroke-width="2.4" stroke-linecap="round" fill="none">
              <line x1="70" y1="39" x2="70" y2="71"/>
              <line x1="54" y1="55" x2="86" y2="55"/>
            </g>
            <circle cx="34" cy="34" r="3" fill="${acc}" opacity="0.5"/>
            <circle cx="106" cy="76" r="3" fill="${acc}" opacity="0.5"/>
          </svg>
        `;

      default:
        return `
          <svg viewBox="0 0 220 140" aria-hidden="true">
            <rect x="34" y="26" width="152" height="88" rx="28" fill="rgba(15,23,42,0.9)" stroke="${acc}" stroke-width="2"/>
            <line x1="66" y1="70" x2="94" y2="70" stroke="#e2e8f0" stroke-width="5" stroke-linecap="round"/>
            <line x1="80" y1="56" x2="80" y2="84" stroke="#e2e8f0" stroke-width="5" stroke-linecap="round"/>
            <circle cx="136" cy="60" r="6" fill="${acc}"/>
            <circle cx="152" cy="74" r="6" fill="#38bdf8"/>
            <circle cx="126" cy="78" r="5" fill="#34d399"/>
          </svg>
        `;
    }
  }

  // =========================================================================
  // 3. ILUSTRACJE NAKŁADEK (WYGRANA, KONIEC GRY, PAUZA)
  // =========================================================================
  function renderOverlayArt(type) {
    if (type === 'win') {
      return `
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="40" cy="40" r="36" fill="rgba(251,191,36,0.14)" stroke="rgba(251,191,36,0.45)" stroke-width="1.8"/>
          <path d="M26 22h28v14c0 9-6.3 16-14 16s-14-7-14-16V22Z" fill="#fbbf24" stroke="#fef08a" stroke-width="1.8"/>
          <path d="M26 26h-6c0 8 3 12 7 13M54 26h6c0 8-3 12-7 13" fill="none" stroke="#fbbf24" stroke-width="2.6" stroke-linecap="round"/>
          <line x1="40" y1="52" x2="40" y2="61" stroke="#fbbf24" stroke-width="4" stroke-linecap="round"/>
          <rect x="28" y="60" width="24" height="5" rx="2.5" fill="#f59e0b"/>
        </svg>
      `;
    }
    if (type === 'lose') {
      return `
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="40" cy="40" r="36" fill="rgba(248,113,113,0.14)" stroke="rgba(248,113,113,0.45)" stroke-width="1.8"/>
          <path d="M28 28l24 24M52 28L28 52" stroke="#f87171" stroke-width="5" stroke-linecap="round"/>
        </svg>
      `;
    }
    return `
      <svg viewBox="0 0 80 80" aria-hidden="true">
        <circle cx="40" cy="40" r="36" fill="rgba(56,189,248,0.14)" stroke="rgba(56,189,248,0.45)" stroke-width="1.8"/>
        <rect x="28" y="24" width="8" height="32" rx="3" fill="#38bdf8"/>
        <rect x="44" y="24" width="8" height="32" rx="3" fill="#38bdf8"/>
      </svg>
    `;
  }

  // =========================================================================
  // 4. WEKTOROWE MEDALE ODZNAK (STATYSTYKI)
  // =========================================================================
  function renderBadge(badgeId, unlocked = false) {
    const col = unlocked ? 'var(--mg-accent,#f97316)' : '#64748b';
    const symbols = {
      first_play: '<polygon points="20,15 31,22 20,29" fill="currentColor"/>',
      first_win:  '<polygon points="22,12 24.8,18.2 31.5,19 26.5,23.4 27.8,30 22,26.6 16.2,30 17.5,23.4 12.5,19 19.2,18.2" fill="currentColor"/>',
      wins_5:     '<path d="M13 27L11 16l6 4 5-7 5 7 6-4-2 11H13Z" fill="currentColor"/>',
      explorer:   '<circle cx="22" cy="22" r="8" fill="none" stroke="currentColor" stroke-width="2"/><polygon points="22,15 24.5,22 22,29 19.5,22" fill="currentColor"/>',
      time_30:    '<circle cx="22" cy="22" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><polyline points="22 17 22 22 26 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
      master_25:  '<polygon points="22,11 31,17 28,28 16,28 13,17" fill="currentColor"/>'
    };
    const inner = symbols[badgeId] || symbols.first_win;
    return `
      <svg viewBox="0 0 44 44" style="color:${col};" aria-hidden="true">
        <circle cx="22" cy="22" r="19" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.8"/>
        ${inner}
      </svg>
    `;
  }

  // =========================================================================
  // 5. IKONY POMOCNICZE UI
  // =========================================================================
  const ICONS = Object.freeze({
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21.2l7.7-7.7 1.1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
    play:  '<polygon points="6 4 20 12 6 20 6 4"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    cross: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    flag:  '<path d="M4 22V4"/><path d="M4 5h12l-2.5 4.5L16 14H4"/>',
    mine:  '<circle cx="12" cy="12" r="4.5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2"/>'
  });

  function renderIcon(name, cls = '') {
    const path = ICONS[name] || ICONS.play;
    return `<svg class="${esc(cls)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  }

  window.GameArt = Object.freeze({
    SUIT_PATHS,
    renderSuit,
    renderPlayingCard,
    renderCover,
    renderOverlayArt,
    renderBadge,
    renderIcon
  });
})();
