/* ==========================================================================
   MECEPY GRY — Pasjans Kolekcja 6 w 1: Pająk, TriPeaks, Piramida, INFINITE
   Plik: gra-pasjans-warianty.js (Etap 3/5)
   Zawartość: Reguły, punktacja, formacje stołów, combo/WILD, AI Doradca
   Pomocy (w tym przeszukiwanie w głąb DFS) i responsywne renderowanie.
   Zero emoji · 100% SVG · Rejestracja w window.SolitaireVariants
   ========================================================================== */
(function () {
  'use strict';

  window.SolitaireVariants = window.SolitaireVariants || {};

  const SUIT_NAMES_PL = Object.freeze({
    spades: 'Pik',
    hearts: 'Kier',
    diamonds: 'Karo',
    clubs: 'Trefl'
  });

  function core() { return window.SolitaireCore; }
  function cardsApi() { return window.GameEngine.Cards; }
  function artApi() { return window.GameArt; }

  function cardLabelPl(card) {
    if (!card) return 'karta';
    const ranks = { A: 'As', J: 'Walet', Q: 'Dama', K: 'Król' };
    return `${ranks[card.rank] || card.rank} ${SUIT_NAMES_PL[card.suit] || card.suit}`;
  }

  function isAdjacentRank(v1, v2) {
    const diff = Math.abs(v1 - v2);
    return diff === 1 || diff === 12; // z zawijaniem As (1) <-> Król (13)
  }

  function calcSpiderOffsets(col, cardH, maxTotalH) {
    const n = col.length;
    if (n <= 1) return [0];
    const baseDown = Math.max(7, Math.round(cardH * 0.11));
    const baseUp = Math.max(15, Math.round(cardH * 0.23));
    const maxSpan = Math.max(cardH + 50, maxTotalH - cardH);

    let rawSpan = 0;
    for (let i = 0; i < n - 1; i++) rawSpan += col[i].faceUp ? baseUp : baseDown;

    const scale = rawSpan > maxSpan ? (maxSpan / rawSpan) : 1;
    const offsets = [0];
    let y = 0;
    for (let i = 0; i < n - 1; i++) {
      y += Math.max(5, Math.round((col[i].faceUp ? baseUp : baseDown) * scale));
      offsets.push(y);
    }
    return offsets;
  }

  function renderRecycleIcon() {
    return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>';
  }

  function renderWildStarIcon() {
    return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.8 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/></svg>';
  }

  // =========================================================================
  // 1. PAJĄK / SPIDER (1, 2 LUB 4 KOLORY — 104 KARTY, 10 KOLUMN)
  // =========================================================================
  const Spider = {
    id: 'spider',
    colsCount: 10,

    createInitialState(option = 'suits1', seed = 30003) {
      const suitCount = option === 'suits4' ? 4 : (option === 'suits2' ? 2 : 1);
      const suitsPool = suitCount === 1
        ? ['spades', 'spades', 'spades', 'spades', 'spades', 'spades', 'spades', 'spades']
        : (suitCount === 2
            ? ['spades', 'spades', 'spades', 'spades', 'hearts', 'hearts', 'hearts', 'hearts']
            : ['spades', 'hearts', 'diamonds', 'clubs', 'spades', 'hearts', 'diamonds', 'clubs']);

      const ranks = cardsApi().RANKS;
      const rawDeck = [];
      for (let d = 0; d < suitsPool.length; d++) {
        const suit = suitsPool[d];
        for (let r = 0; r < ranks.length; r++) {
          const rank = ranks[r];
          rawDeck.push({
            uid: `sp_${d}_${suit}_${rank}`,
            suit,
            rank,
            value: cardsApi().RANK_VALUES[rank],
            color: cardsApi().isRed(suit) ? 'red' : 'black',
            faceUp: false
          });
        }
      }

      const deck = core().seededShuffle(rawDeck, seed);
      const tableau = Array.from({ length: 10 }, () => []);
      let ptr = 0;
      for (let col = 0; col < 10; col++) {
        const count = col < 4 ? 6 : 5;
        for (let i = 0; i < count; i++) {
          const card = deck[ptr++];
          card.faceUp = (i === count - 1);
          tableau[col].push(card);
        }
      }

      const stock = deck.slice(ptr); // 50 kart = 5 rozdań po 10 kart

      return {
        variant: 'spider',
        option: `suits${suitCount}`,
        suitCount,
        seed,
        score: 500,
        moves: 0,
        tableau,
        stock,
        completedSuits: [],
        won: false
      };
    },

    getSummary(st) {
      const lbl = st.suitCount === 1 ? '1 kolor' : (st.suitCount === 2 ? '2 kolory' : '4 kolory');
      return `Pająk (${lbl}) · Ułożone ciągi: ${st.completedSuits.length}/8 · Wynik: ${st.score}`;
    },

    checkWin(st) {
      return st.completedSuits.length >= 8;
    },

    isDraggableRun(cards) {
      if (!cards || !cards.length) return false;
      for (let i = 0; i < cards.length; i++) {
        if (!cards[i].faceUp) return false;
        if (i < cards.length - 1) {
          if (cards[i].suit !== cards[i + 1].suit || cards[i].value !== cards[i + 1].value + 1) {
            return false;
          }
        }
      }
      return true;
    },

    checkAndClearRuns(st) {
      let cleared = 0;
      for (let c = 0; c < 10; c++) {
        const col = st.tableau[c];
        while (col.length >= 13) {
          const tail = col.slice(col.length - 13);
          if (tail[0].value === 13 && tail[12].value === 1 && this.isDraggableRun(tail)) {
            col.splice(col.length - 13, 13);
            st.completedSuits.push(tail[0].suit);
            st.score += 100;
            cleared++;
            if (col.length > 0 && !col[col.length - 1].faceUp) {
              col[col.length - 1].faceUp = true;
            }
          } else {
            break;
          }
        }
      }
      return cleared;
    },

    canDrag(st, info) {
      if (!info || info.zone !== 'tableau') return null;
      const col = st.tableau[info.col];
      if (!col || info.index < 0 || info.index >= col.length) return null;
      const seq = col.slice(info.index);
      if (!this.isDraggableRun(seq)) return null;
      return {
        cards: seq,
        from: { zone: 'tableau', col: info.col, index: info.index },
        overlapY: 22
      };
    },

    canDrop(st, dragSpec, target) {
      if (!dragSpec || !target || target.zone !== 'tableau') return false;
      if (dragSpec.from.col === target.col) return false;
      const dest = st.tableau[target.col];
      if (!dest) return false;
      if (dest.length === 0) return true;
      const top = dest[dest.length - 1];
      return Boolean(top.faceUp && dragSpec.cards[0].value === top.value - 1);
    },

    applyMove(st, move) {
      if (!move) return { ok: false };

      if (move.type === 'draw') {
        if (st.stock.length < 10) return { ok: false };
        const totalOnBoard = st.tableau.reduce((s, col) => s + col.length, 0);
        const hasEmptyCol = st.tableau.some((col) => col.length === 0);
        if (hasEmptyCol && totalOnBoard >= 10) {
          return { ok: false, reason: 'Zapełnij wszystkie puste kolumny przed rozdaniem kolejnego rzędu kart.' };
        }
        for (let c = 0; c < 10; c++) {
          const card = st.stock.pop();
          if (card) {
            card.faceUp = true;
            st.tableau[c].push(card);
          }
        }
        const cleared = this.checkAndClearRuns(st);
        st.moves += 1;
        st.won = this.checkWin(st);
        return {
          ok: true,
          sound: cleared > 0 ? 'combo' : 'cardShuffle',
          comboStep: cleared > 0 ? 10 : 0,
          toast: cleared > 0 ? 'Ukończono pełną sekwencję Król-As (+100 pkt)!' : ''
        };
      }

      if (move.type !== 'move') return { ok: false };
      const from = move.from;
      const to = move.to;
      const srcCol = st.tableau[from.col];
      if (!srcCol || from.index < 0 || from.index >= srcCol.length) return { ok: false };

      const moving = srcCol.slice(from.index);
      if (!this.isDraggableRun(moving)) return { ok: false };
      if (!this.canDrop(st, { cards: moving, from }, to)) return { ok: false };

      srcCol.splice(from.index);
      const destCol = st.tableau[to.col];
      const sameSuitMatch = destCol.length > 0 && destCol[destCol.length - 1].suit === moving[0].suit;

      for (let i = 0; i < moving.length; i++) destCol.push(moving[i]);

      if (srcCol.length > 0 && !srcCol[srcCol.length - 1].faceUp) {
        srcCol[srcCol.length - 1].faceUp = true;
        st.score += 5;
      }

      const cleared = this.checkAndClearRuns(st);
      st.score = Math.max(0, st.score - 1);
      st.moves += 1;
      st.won = this.checkWin(st);

      return {
        ok: true,
        sound: cleared > 0 ? 'combo' : (sameSuitMatch ? 'tile' : 'cardPlace'),
        comboStep: cleared > 0 ? 11 : 0,
        toast: cleared > 0 ? 'Ukończono pełną sekwencję Król-As (+100 pkt)!' : ''
      };
    },

    getQuickMove(st, info) {
      const drag = this.canDrag(st, info);
      if (!drag) return null;
      const first = drag.cards[0];

      // 1. Najpierw dopasowanie tego samego koloru
      for (let c = 0; c < 10; c++) {
        if (c === drag.from.col || !st.tableau[c].length) continue;
        const top = st.tableau[c][st.tableau[c].length - 1];
        if (top.faceUp && top.suit === first.suit && top.value === first.value + 1) {
          return { type: 'move', from: drag.from, to: { zone: 'tableau', col: c }, fromUid: first.uid, toZone: 'tableau', toCol: c };
        }
      }

      // 2. Dowolny kolor na karcie o 1 wyższej
      for (let c = 0; c < 10; c++) {
        if (c === drag.from.col || !st.tableau[c].length) continue;
        if (this.canDrop(st, drag, { zone: 'tableau', col: c })) {
          return { type: 'move', from: drag.from, to: { zone: 'tableau', col: c }, fromUid: first.uid, toZone: 'tableau', toCol: c };
        }
      }

      // 3. Pusta kolumna (jeśli nie przenosimy całej kolumny z samego dna)
      if (drag.from.index > 0) {
        for (let c = 0; c < 10; c++) {
          if (c === drag.from.col) continue;
          if (st.tableau[c].length === 0) {
            return { type: 'move', from: drag.from, to: { zone: 'tableau', col: c }, fromUid: first.uid, toZone: 'tableau', toCol: c };
          }
        }
      }
      return null;
    },

    canAutoComplete() { return false; },

    getHint(st, recentKeys = []) {
      const recent = new Set(recentKeys);
      const cands = [];
      const push = (prio, move, fromUid, toZone, toCol, label) => {
        const key = `sp:${fromUid}->${toZone}:${toCol}`;
        cands.push({ priority: prio - (recent.has(key) ? 45 : 0), move, fromUid, toZone, toCol, label, key });
      };

      const hasEmptyCol = st.tableau.some((col) => col.length === 0);

      for (let c = 0; c < 10; c++) {
        const col = st.tableau[c];
        if (!col.length) continue;

        // Znajdź początek najdłuższej jednobarwnej sekwencji na końcu kolumny
        let start = col.length - 1;
        while (start > 0 && col[start - 1].faceUp && col[start - 1].suit === col[start].suit && col[start - 1].value === col[start].value + 1) {
          start--;
        }
        const seq = col.slice(start);
        const first = seq[0];
        const under = start > 0 ? col[start - 1] : null;
        const uncoversHidden = Boolean(under && !under.faceUp);
        const alreadyOrderedUnder = Boolean(under && under.faceUp && under.value === first.value + 1);

        for (let dst = 0; dst < 10; dst++) {
          if (dst === c) continue;
          const destCol = st.tableau[dst];
          if (!this.canDrop(st, { cards: seq, from: { zone: 'tableau', col: c, index: start } }, { zone: 'tableau', col: dst })) {
            continue;
          }

          if (destCol.length === 0) {
            if (start === 0) continue; // nie przesuwaj całej kolumny na pustą
            const prio = uncoversHidden ? 76 : (hasEmptyCol && st.stock.length >= 10 ? 55 : 46);
            push(
              prio,
              { type: 'move', from: { zone: 'tableau', col: c, index: start }, to: { zone: 'tableau', col: dst } },
              first.uid, 'tableau', dst,
              `Przenieś ${cardLabelPl(first)} na pustą kolumnę ${dst + 1}.`
            );
            continue;
          }

          const destTop = destCol[destCol.length - 1];
          const sameSuit = destTop.suit === first.suit;
          if (!sameSuit && alreadyOrderedUnder && !uncoversHidden) continue;

          let prio = sameSuit ? 92 : 66;
          if (uncoversHidden) prio += 14;
          if (start === 0) prio += 8; // uwalnia pustą kolumnę!
          push(
            prio,
            { type: 'move', from: { zone: 'tableau', col: c, index: start }, to: { zone: 'tableau', col: dst } },
            first.uid, 'tableau', dst,
            sameSuit
              ? `Połącz w tym samym kolorze: ${cardLabelPl(first)} na ${cardLabelPl(destTop)}.`
              : `Przenieś ${cardLabelPl(first)} na kolumnę ${dst + 1}.`
          );
        }
      }

      if (st.stock.length >= 10 && !hasEmptyCol) {
        push(30, { type: 'draw' }, '__stock__', 'stock', 0, 'Rozdaj kolejny rząd 10 kart z talii.');
      }

      if (!cands.length) return null;
      cands.sort((a, b) => b.priority - a.priority);
      return cands[0];
    },

    hasAnyMoves(st) {
      if (st.won) return true;
      if (st.stock.length >= 10) return true;
      return Boolean(this.getHint(st, []));
    },

    render(st, rootEl, helpers) {
      const { cardSize, minimal, selected, onStockClick, onEmptySlotClick } = helpers;
      const table = document.createElement('div');
      table.className = 'sol-table';

      // Górny pasek: Talia (lewo) + 8 ukończonych sekwencji (prawo)
      const topRow = document.createElement('div');
      topRow.className = 'sol-top-row';

      const dealsLeft = Math.floor(st.stock.length / 10);
      const stockSlot = document.createElement('div');
      stockSlot.className = 'sol-slot is-clickable';
      stockSlot.dataset.uid = '__stock__';
      stockSlot.dataset.dropZone = 'stock';
      stockSlot.dataset.dropCol = '0';
      stockSlot.title = dealsLeft > 0 ? `Rozdaj 10 kart (pozostało rozdań: ${dealsLeft})` : 'Brak kart w talii';
      stockSlot.addEventListener('click', () => onStockClick());

      if (dealsLeft > 0) {
        const back = core().createCardNode(st.stock[st.stock.length - 1], { faceUp: false, zone: 'stock', col: 0, index: 0 });
        back.style.cursor = 'pointer';
        back.dataset.uid = '__stock__';
        stockSlot.appendChild(back);
        const badge = document.createElement('span');
        badge.className = 'sol-stock-badge';
        badge.textContent = `${dealsLeft}x10`;
        stockSlot.appendChild(badge);
      } else {
        stockSlot.innerHTML = '<span class="sol-slot-mark" style="font-size:0.68rem;">0</span>';
      }
      topRow.appendChild(stockSlot);

      // Pasek 8 ukończonych stosów
      const doneWrap = document.createElement('div');
      doneWrap.className = 'sol-pile-group';
      doneWrap.style.flexWrap = 'wrap';
      doneWrap.style.justifyContent = 'flex-end';
      for (let i = 0; i < 8; i++) {
        const suit = st.completedSuits[i];
        const badge = document.createElement('div');
        badge.className = 'sol-slot';
        badge.style.width = `${Math.max(30, Math.round(cardSize.w * 0.62))}px`;
        badge.style.height = `${Math.max(42, Math.round(cardSize.h * 0.62))}px`;
        if (suit) {
          const isRed = suit === 'hearts' || suit === 'diamonds';
          badge.style.borderStyle = 'solid';
          badge.style.borderColor = isRed ? 'rgba(244,63,94,0.6)' : 'rgba(52,211,153,0.6)';
          badge.style.background = 'rgba(255,255,255,0.92)';
          badge.style.color = isRed ? '#dc2626' : '#0f172a';
          badge.innerHTML = artApi() ? artApi().renderSuit(suit, 20) : 'K';
        } else {
          badge.innerHTML = '<span class="sol-slot-mark" style="font-size:0.62rem;">K-A</span>';
        }
        doneWrap.appendChild(badge);
      }
      topRow.appendChild(doneWrap);
      table.appendChild(topRow);

      // 10 kolumn Pająka
      const tabRow = document.createElement('div');
      tabRow.className = 'sol-tableau-row cols-10';
      const maxColH = Math.max(300, Math.min(490, window.innerHeight - 330));

      for (let c = 0; c < 10; c++) {
        const colWrap = document.createElement('div');
        colWrap.className = 'sol-col';
        const colInner = document.createElement('div');
        colInner.className = 'sol-col-inner';
        colInner.dataset.dropZone = 'tableau';
        colInner.dataset.dropCol = String(c);

        const baseSlot = document.createElement('div');
        baseSlot.className = 'sol-slot is-clickable';
        baseSlot.addEventListener('click', () => onEmptySlotClick('tableau', c));
        colInner.appendChild(baseSlot);

        const col = st.tableau[c];
        if (col.length > 0) {
          const offsets = calcSpiderOffsets(col, cardSize.h, maxColH);
          colInner.style.height = `${offsets[offsets.length - 1] + cardSize.h}px`;

          for (let i = 0; i < col.length; i++) {
            const card = col[i];
            const node = core().createCardNode(card, {
              faceUp: card.faceUp,
              zone: 'tableau',
              col: c,
              index: i,
              minimal: minimal || cardSize.w < 58,
              selected: Boolean(selected && selected.uid === card.uid)
            });
            node.style.top = `${offsets[i]}px`;
            node.style.zIndex = String(i + 2);
            colInner.appendChild(node);
          }
        }
        colWrap.appendChild(colInner);
        tabRow.appendChild(colWrap);
      }

      table.appendChild(tabRow);
      rootEl.innerHTML = '';
      rootEl.appendChild(table);
    }
  };

  // =========================================================================
  // 2. TRIPEAKS (3 SZCZYTY — 28 KART + COMBO + DFS DORADCA AI)
  // =========================================================================
  const TRIPEAKS_LAYOUT = (function () {
    const nodes = [];
    // Rząd 0: 3 szczyty (idx 0..2)
    [1.5, 4.5, 7.5].forEach((x, i) => nodes.push({ idx: i, row: 0, x, children: [3 + i * 2, 4 + i * 2] }));
    // Rząd 1: 6 kart (idx 3..8)
    const r1x = [1, 2, 4, 5, 7, 8];
    const r1ch = [[9, 10], [10, 11], [12, 13], [13, 14], [15, 16], [16, 17]];
    r1x.forEach((x, i) => nodes.push({ idx: 3 + i, row: 1, x, children: r1ch[i] }));
    // Rząd 2: 9 kart (idx 9..17)
    for (let k = 0; k < 9; k++) {
      nodes.push({ idx: 9 + k, row: 2, x: 0.5 + k, children: [18 + k, 19 + k] });
    }
    // Rząd 3: 10 kart podstawy (idx 18..27)
    for (let k = 0; k < 10; k++) {
      nodes.push({ idx: 18 + k, row: 3, x: k, children: [] });
    }
    return Object.freeze(nodes);
  })();

  function refreshTriPeaksLocks(board) {
    for (let i = 0; i < board.length; i++) {
      const slot = board[i];
      if (slot.removed) continue;
      const def = TRIPEAKS_LAYOUT[i];
      const blocked = def.children.some((chIdx) => board[chIdx] && !board[chIdx].removed);
      slot.free = !blocked;
      if (slot.free) slot.card.faceUp = true;
    }
  }

  const TriPeaks = {
    id: 'tripeaks',
    colsCount: 10,

    createInitialState(option = 'classic', seed = 40004) {
      const deck = core().seededShuffle(cardsApi().createDeck({ faceUp: false }), seed);
      const board = TRIPEAKS_LAYOUT.map((def, i) => {
        const card = deck[i];
        card.faceUp = (def.row === 3);
        return { idx: i, row: def.row, x: def.x, card, removed: false, free: def.row === 3 };
      });
      const firstWaste = deck[28];
      firstWaste.faceUp = true;
      const stock = deck.slice(29);

      return {
        variant: 'tripeaks',
        option: 'classic',
        seed,
        score: 0,
        moves: 0,
        combo: 0,
        maxCombo: 0,
        peaksCleared: 0,
        board,
        waste: [firstWaste],
        stock,
        won: false
      };
    },

    getSummary(st) {
      const left = st.board.filter((s) => !s.removed).length;
      return `TriPeaks · Pozostało kart: ${left}/28 · Wynik: ${st.score}`;
    },

    checkWin(st) {
      return st.board.every((s) => s.removed);
    },

    canDrag() { return null; },
    canDrop() { return false; },
    canAutoComplete() { return false; },

    applyMove(st, move) {
      if (!move) return { ok: false };

      if (move.type === 'draw') {
        if (!st.stock.length) return { ok: false };
        const next = st.stock.pop();
        next.faceUp = true;
        st.waste.push(next);
        st.combo = 0;
        st.moves += 1;
        return { ok: true, sound: 'cardDeal' };
      }

      if (move.type === 'pick') {
        const slot = st.board[move.index];
        const active = st.waste[st.waste.length - 1];
        if (!slot || slot.removed || !slot.free || !active) return { ok: false };
        if (!isAdjacentRank(slot.card.value, active.value)) return { ok: false };

        slot.removed = true;
        slot.free = false;
        slot.card.faceUp = true;
        st.waste.push(slot.card);
        refreshTriPeaksLocks(st.board);

        st.combo += 1;
        if (st.combo > st.maxCombo) st.maxCombo = st.combo;
        let pts = 20 * Math.min(8, st.combo);
        let toast = '';

        if (slot.idx < 3) {
          st.peaksCleared += 1;
          pts += 150;
          toast = `Zdobyto szczyt ${st.peaksCleared}/3 (+150 pkt)!`;
        }

        st.score += pts;
        st.moves += 1;
        st.won = this.checkWin(st);
        if (st.won) {
          st.score += st.stock.length * 50;
        }
        return { ok: true, scoreDelta: pts, sound: 'combo', comboStep: st.combo, toast };
      }

      return { ok: false };
    },

    getQuickMove(st, info) {
      if (!info || info.zone !== 'board') return null;
      const slot = st.board[info.index];
      const active = st.waste[st.waste.length - 1];
      if (!slot || slot.removed || !slot.free || !active) return null;
      if (!isAdjacentRank(slot.card.value, active.value)) return null;
      return {
        type: 'pick',
        index: slot.idx,
        fromUid: slot.card.uid,
        toZone: 'waste',
        toCol: 0
      };
    },

    // Przeszukiwanie w głąb (DFS) znajduje ruch otwierający najdłuższą serię combo
    getHint(st) {
      const active = st.waste[st.waste.length - 1];
      if (!active) return null;

      const boardCopy = st.board.map((s) => ({
        idx: s.idx,
        val: s.card.value,
        removed: s.removed,
        free: s.free,
        row: s.row
      }));

      const isFreeInSim = (arr, idx) => {
        if (arr[idx].removed) return false;
        return !TRIPEAKS_LAYOUT[idx].children.some((c) => !arr[c].removed);
      };

      const dfs = (arr, curVal, depth) => {
        if (depth <= 0) return { score: 0, firstIdx: -1 };
        let best = { score: 0, firstIdx: -1 };

        for (let i = 0; i < arr.length; i++) {
          if (arr[i].removed || !isFreeInSim(arr, i)) continue;
          if (!isAdjacentRank(arr[i].val, curVal)) continue;

          arr[i].removed = true;
          const sub = dfs(arr, arr[i].val, depth - 1);
          arr[i].removed = false;

          // Waga: długość serii + preferencja wyższych rzędów (szczytów)
          const moveWeight = 10 + (3 - arr[i].row) * 2 + sub.score;
          if (moveWeight > best.score) {
            best = { score: moveWeight, firstIdx: i };
          }
        }
        return best;
      };

      const found = dfs(boardCopy, active.value, 5);
      if (found.firstIdx >= 0) {
        const slot = st.board[found.firstIdx];
        return {
          move: { type: 'pick', index: slot.idx },
          fromUid: slot.card.uid,
          toZone: 'waste',
          toCol: 0,
          label: `Zdejmij ${cardLabelPl(slot.card)} na stos (najdłuższa seria combo).`,
          key: `tp:${slot.card.uid}`
        };
      }

      if (st.stock.length > 0) {
        return {
          move: { type: 'draw' },
          fromUid: '__stock__',
          toZone: 'waste',
          toCol: 0,
          label: 'Brak pasujących kart — dobierz nową kartę z talii.',
          key: 'tp:draw'
        };
      }

      return null;
    },

    hasAnyMoves(st) {
      if (st.won) return true;
      if (st.stock.length > 0) return true;
      const active = st.waste[st.waste.length - 1];
      if (!active) return false;
      return st.board.some((s) => !s.removed && s.free && isAdjacentRank(s.card.value, active.value));
    },

    render(st, rootEl, helpers) {
      const { cardSize, minimal, onStockClick } = helpers;
      const table = document.createElement('div');
      table.className = 'sol-table';

      // Pasek Combo i szczytów
      const hud = document.createElement('div');
      hud.className = 'sol-inf-hud';
      hud.innerHTML = `
        <div class="sol-inf-stats">
          <div class="sol-inf-chip"><span>Szczyty</span><strong>${st.peaksCleared} / 3</strong></div>
          <div class="sol-inf-chip"><span>Seria Combo</span><strong style="color:#fbbf24;">x${Math.max(1, st.combo)}</strong></div>
          <div class="sol-inf-chip"><span>Najdłuższa seria</span><strong>${st.maxCombo}</strong></div>
        </div>
        <div class="sol-muted" style="font-size:0.74rem;color:#94a3b8;">Zdejmuj karty o 1 wyższe lub niższe od stosu (As i Król łączą się).</div>
      `;
      table.appendChild(hud);

      // Plansza 3 szczytów
      const freeBoard = document.createElement('div');
      freeBoard.className = 'sol-free-board';
      const stepX = cardSize.w + cardSize.gap;
      const stepY = Math.round(cardSize.h * 0.48);
      const boardW = 10 * cardSize.w + 9 * cardSize.gap;
      const boardH = 3 * stepY + cardSize.h + 8;
      freeBoard.style.width = `${boardW}px`;
      freeBoard.style.height = `${boardH}px`;

      for (let i = 0; i < st.board.length; i++) {
        const slot = st.board[i];
        if (slot.removed) continue;
        const node = core().createCardNode(slot.card, {
          faceUp: slot.card.faceUp,
          zone: 'board',
          col: 0,
          index: slot.idx,
          minimal: minimal || cardSize.w < 58,
          locked: !slot.free
        });
        node.style.left = `${Math.round(slot.x * stepX)}px`;
        node.style.top = `${slot.row * stepY}px`;
        node.style.zIndex = String(slot.row * 10 + 2);
        node.style.cursor = slot.free ? 'pointer' : 'default';
        freeBoard.appendChild(node);
      }
      table.appendChild(freeBoard);

      // Dolny dok: Stock + Aktywna karta (Waste)
      const dock = document.createElement('div');
      dock.className = 'sol-dock-bottom';

      const stockSlot = document.createElement('div');
      stockSlot.className = 'sol-slot is-clickable';
      stockSlot.dataset.uid = '__stock__';
      stockSlot.title = st.stock.length ? `Dobierz kartę (${st.stock.length} w talii)` : 'Talia pusta';
      stockSlot.addEventListener('click', () => onStockClick());
      if (st.stock.length > 0) {
        const back = core().createCardNode(st.stock[st.stock.length - 1], { faceUp: false, zone: 'stock', col: 0, index: 0 });
        back.style.cursor = 'pointer';
        back.dataset.uid = '__stock__';
        stockSlot.appendChild(back);
        const badge = document.createElement('span');
        badge.className = 'sol-stock-badge';
        badge.textContent = String(st.stock.length);
        stockSlot.appendChild(badge);
      } else {
        stockSlot.innerHTML = '<span class="sol-slot-mark">0</span>';
      }
      dock.appendChild(stockSlot);

      const wasteSlot = document.createElement('div');
      wasteSlot.className = 'sol-slot';
      wasteSlot.dataset.dropZone = 'waste';
      wasteSlot.dataset.dropCol = '0';
      const topWaste = st.waste[st.waste.length - 1];
      if (topWaste) {
        const wNode = core().createCardNode(topWaste, { faceUp: true, zone: 'waste', col: 0, index: st.waste.length - 1, minimal });
        wNode.style.cursor = 'default';
        wasteSlot.appendChild(wNode);
      }
      dock.appendChild(wasteSlot);

      table.appendChild(dock);
      rootEl.innerHTML = '';
      rootEl.appendChild(table);
    }
  };

  // =========================================================================
  // 3. PIRAMIDA (SUMA 13 — 28 KART W 7 RZĘDACH + 2 PRZEWINIĘCIA TALII)
  // =========================================================================
  const PYRAMID_LAYOUT = (function () {
    const nodes = [];
    let idx = 0;
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c <= r; c++) {
        const leftChild = r < 6 ? ((r + 1) * (r + 2)) / 2 + c : -1;
        const rightChild = r < 6 ? leftChild + 1 : -1;
        nodes.push({
          idx,
          row: r,
          col: c,
          x: (6 - r) * 0.5 + c,
          children: r < 6 ? [leftChild, rightChild] : []
        });
        idx++;
      }
    }
    return Object.freeze(nodes);
  })();

  function refreshPyramidLocks(board) {
    for (let i = 0; i < board.length; i++) {
      const slot = board[i];
      if (slot.removed) continue;
      const def = PYRAMID_LAYOUT[i];
      slot.free = !def.children.some((cIdx) => board[cIdx] && !board[cIdx].removed);
    }
  }

  const Pyramid = {
    id: 'pyramid',
    colsCount: 7,

    createInitialState(option = 'classic', seed = 50005) {
      const deck = core().seededShuffle(cardsApi().createDeck({ faceUp: true }), seed);
      const board = PYRAMID_LAYOUT.map((def, i) => {
        const card = deck[i];
        card.faceUp = true;
        return { idx: i, row: def.row, x: def.x, card, removed: false, free: def.row === 6 };
      });
      const stock = deck.slice(28).map((c) => Object.assign({}, c, { faceUp: false }));

      return {
        variant: 'pyramid',
        option: 'classic',
        seed,
        score: 0,
        moves: 0,
        recycles: 0,
        maxRecycles: 2,
        board,
        stock,
        waste: [],
        clearedCount: 0,
        won: false
      };
    },

    getSummary(st) {
      const left = st.board.filter((s) => !s.removed).length;
      return `Piramida · Pozostało w piramidzie: ${left}/28 · Wynik: ${st.score}`;
    },

    checkWin(st) {
      return st.board.every((s) => s.removed);
    },

    canDrag() { return null; },
    canDrop() { return false; },
    canAutoComplete() { return false; },

    getCardFromRef(st, ref) {
      if (!ref) return null;
      if (ref.zone === 'board') {
        const s = st.board[ref.index];
        return (s && !s.removed && s.free) ? s.card : null;
      }
      if (ref.zone === 'waste' && st.waste.length > 0) {
        return st.waste[st.waste.length - 1];
      }
      return null;
    },

    removeRef(st, ref) {
      if (ref.zone === 'board') {
        st.board[ref.index].removed = true;
        st.board[ref.index].free = false;
      } else if (ref.zone === 'waste') {
        st.waste.pop();
      }
    },

    applyMove(st, move) {
      if (!move) return { ok: false };

      if (move.type === 'draw') {
        if (st.stock.length > 0) {
          const c = st.stock.pop();
          c.faceUp = true;
          st.waste.push(c);
          st.moves += 1;
          return { ok: true, sound: 'cardDeal' };
        }
        if (st.waste.length > 0 && st.recycles < st.maxRecycles) {
          st.recycles += 1;
          while (st.waste.length) {
            const c = st.waste.pop();
            c.faceUp = false;
            st.stock.push(c);
          }
          st.moves += 1;
          return { ok: true, sound: 'cardShuffle', toast: `Przewinięto talię (${st.recycles}/${st.maxRecycles}).` };
        }
        return { ok: false, reason: 'Wykorzystano limit przewinięć talii.' };
      }

      if (move.type === 'pair') {
        const aCard = this.getCardFromRef(st, move.a);
        if (!aCard) return { ok: false };

        // Samotny Król (13)
        if (!move.b) {
          if (aCard.value !== 13) return { ok: false };
          this.removeRef(st, move.a);
          refreshPyramidLocks(st.board);
          st.clearedCount += 1;
          const pts = move.a.zone === 'board' ? 60 : 30;
          st.score += pts;
          st.moves += 1;
          st.won = this.checkWin(st);
          return { ok: true, scoreDelta: pts, sound: 'combo', comboStep: 4 };
        }

        // Para dwóch kart sumujących się do 13
        if (move.a.zone === move.b.zone && move.a.index === move.b.index) return { ok: false };
        const bCard = this.getCardFromRef(st, move.b);
        if (!bCard || (aCard.value + bCard.value) !== 13) return { ok: false };

        this.removeRef(st, move.a);
        this.removeRef(st, move.b);
        refreshPyramidLocks(st.board);
        st.clearedCount += 2;

        const boardBonus = (move.a.zone === 'board' ? 40 : 15) + (move.b.zone === 'board' ? 40 : 15);
        st.score += boardBonus;
        st.moves += 1;
        st.won = this.checkWin(st);
        if (st.won) st.score += 300;
        return { ok: true, scoreDelta: boardBonus, sound: 'combo', comboStep: 5 };
      }

      return { ok: false };
    },

    getQuickMove(st, info, selected) {
      if (!info) return null;
      const ref = info.zone === 'board'
        ? { zone: 'board', index: info.index }
        : (info.zone === 'waste' ? { zone: 'waste', index: st.waste.length - 1 } : null);
      if (!ref) return null;

      const card = this.getCardFromRef(st, ref);
      if (!card) return null;

      // Król schodzi od razu bez zaznaczania drugiej karty
      if (card.value === 13) {
        return {
          type: 'pair',
          a: ref,
          b: null,
          fromUid: card.uid,
          toZone: 'cleared',
          toCol: 0
        };
      }

      // Jeśli jest już zaznaczona karta, sprawdź sumę 13
      if (selected && selected.ref) {
        if (selected.uid === card.uid) {
          return { type: 'deselect' };
        }
        const prevCard = this.getCardFromRef(st, selected.ref);
        if (prevCard && prevCard.value + card.value === 13) {
          return {
            type: 'pair',
            a: selected.ref,
            b: ref,
            fromUid: card.uid,
            extraUid: prevCard.uid,
            toZone: 'cleared',
            toCol: 0
          };
        }
      }

      return { type: 'select', uid: card.uid, ref };
    },

    getHint(st) {
      const freeBoard = st.board.filter((s) => !s.removed && s.free);
      const topWaste = st.waste.length ? st.waste[st.waste.length - 1] : null;

      // 1. Król w piramidzie
      const kingSlot = freeBoard.find((s) => s.card.value === 13);
      if (kingSlot) {
        return {
          move: { type: 'pair', a: { zone: 'board', index: kingSlot.idx }, b: null },
          fromUid: kingSlot.card.uid,
          toZone: 'cleared',
          toCol: 0,
          label: `Zdejmij Króla (${cardLabelPl(kingSlot.card)}) — ma wartość 13.`,
          key: `pyr:k:${kingSlot.card.uid}`
        };
      }

      // 2. Para dwóch kart z piramidy (preferuj wyższe rzędy)
      let bestPair = null;
      for (let i = 0; i < freeBoard.length; i++) {
        for (let j = i + 1; j < freeBoard.length; j++) {
          if (freeBoard[i].card.value + freeBoard[j].card.value === 13) {
            const weight = (14 - freeBoard[i].row - freeBoard[j].row);
            if (!bestPair || weight > bestPair.weight) {
              bestPair = { a: freeBoard[i], b: freeBoard[j], weight };
            }
          }
        }
      }
      if (bestPair) {
        return {
          move: {
            type: 'pair',
            a: { zone: 'board', index: bestPair.a.idx },
            b: { zone: 'board', index: bestPair.b.idx }
          },
          fromUid: bestPair.a.card.uid,
          extraUid: bestPair.b.card.uid,
          toZone: 'cleared',
          toCol: 0,
          label: `Połącz parę do 13: ${cardLabelPl(bestPair.a.card)} + ${cardLabelPl(bestPair.b.card)}.`,
          key: `pyr:p:${bestPair.a.card.uid}:${bestPair.b.card.uid}`
        };
      }

      // 3. Para: piramida + górna karta ze stosu odrzuconych
      if (topWaste) {
        const matchSlot = freeBoard.find((s) => s.card.value + topWaste.value === 13);
        if (matchSlot) {
          return {
            move: {
              type: 'pair',
              a: { zone: 'board', index: matchSlot.idx },
              b: { zone: 'waste', index: st.waste.length - 1 }
            },
            fromUid: matchSlot.card.uid,
            extraUid: topWaste.uid,
            toZone: 'cleared',
            toCol: 0,
            label: `Połącz ze stosem: ${cardLabelPl(matchSlot.card)} + ${cardLabelPl(topWaste)}.`,
            key: `pyr:w:${matchSlot.card.uid}`
          };
        }

        if (topWaste.value === 13) {
          return {
            move: { type: 'pair', a: { zone: 'waste', index: st.waste.length - 1 }, b: null },
            fromUid: topWaste.uid,
            toZone: 'cleared',
            toCol: 0,
            label: `Zdejmij Króla (${cardLabelPl(topWaste)}) ze stosu odrzuconych.`,
            key: `pyr:wk:${topWaste.uid}`
          };
        }
      }

      // 4. Dobieranie lub przewinięcie talii
      if (st.stock.length > 0) {
        return {
          move: { type: 'draw' },
          fromUid: '__stock__',
          toZone: 'waste',
          toCol: 0,
          label: 'Brak par do 13 na stole — dobierz kartę z talii.',
          key: 'pyr:draw'
        };
      }
      if (st.waste.length > 0 && st.recycles < st.maxRecycles) {
        return {
          move: { type: 'draw' },
          fromUid: '__stock__',
          toZone: 'stock',
          toCol: 0,
          label: 'Przewiń talię odrzuconych, aby szukać nowych par.',
          key: 'pyr:recycle'
        };
      }

      return null;
    },

    hasAnyMoves(st) {
      if (st.won) return true;
      if (st.stock.length > 0 || (st.waste.length > 0 && st.recycles < st.maxRecycles)) return true;
      return Boolean(this.getHint(st));
    },

    render(st, rootEl, helpers) {
      const { cardSize, minimal, selected, onStockClick } = helpers;
      const table = document.createElement('div');
      table.className = 'sol-table';

      const leftCount = st.board.filter((s) => !s.removed).length;
      const hud = document.createElement('div');
      hud.className = 'sol-inf-hud';
      hud.innerHTML = `
        <div class="sol-inf-stats">
          <div class="sol-inf-chip"><span>W piramidzie</span><strong>${leftCount} / 28</strong></div>
          <div class="sol-inf-chip"><span>Przewinięcia talii</span><strong>${st.maxRecycles - st.recycles} pozostało</strong></div>
        </div>
        <div style="font-size:0.74rem;color:#94a3b8;">Łącz pary o sumie 13 (Król schodzi sam jednym kliknięciem).</div>
      `;
      table.appendChild(hud);

      const freeBoard = document.createElement('div');
      freeBoard.className = 'sol-free-board';
      const stepX = cardSize.w + Math.max(4, Math.round(cardSize.gap * 0.8));
      const stepY = Math.round(cardSize.h * 0.34);
      const boardW = 7 * cardSize.w + 6 * Math.max(4, Math.round(cardSize.gap * 0.8));
      const boardH = 6 * stepY + cardSize.h + 6;
      freeBoard.style.width = `${boardW}px`;
      freeBoard.style.height = `${boardH}px`;

      for (let i = 0; i < st.board.length; i++) {
        const slot = st.board[i];
        if (slot.removed) continue;
        const node = core().createCardNode(slot.card, {
          faceUp: true,
          zone: 'board',
          col: 0,
          index: slot.idx,
          minimal: minimal || cardSize.w < 54,
          locked: !slot.free,
          selected: Boolean(selected && selected.uid === slot.card.uid)
        });
        node.style.left = `${Math.round(slot.x * stepX)}px`;
        node.style.top = `${slot.row * stepY}px`;
        node.style.zIndex = String(slot.row * 10 + 2);
        node.style.cursor = slot.free ? 'pointer' : 'default';
        freeBoard.appendChild(node);
      }
      table.appendChild(freeBoard);

      // Dolny dok: Stock + Waste + Zdjęte
      const dock = document.createElement('div');
      dock.className = 'sol-dock-bottom';

      const stockSlot = document.createElement('div');
      stockSlot.className = 'sol-slot is-clickable';
      stockSlot.dataset.uid = '__stock__';
      stockSlot.dataset.dropZone = 'stock';
      stockSlot.dataset.dropCol = '0';
      stockSlot.addEventListener('click', () => onStockClick());
      if (st.stock.length > 0) {
        const back = core().createCardNode(st.stock[st.stock.length - 1], { faceUp: false, zone: 'stock', col: 0, index: 0 });
        back.style.cursor = 'pointer';
        back.dataset.uid = '__stock__';
        stockSlot.appendChild(back);
        const badge = document.createElement('span');
        badge.className = 'sol-stock-badge';
        badge.textContent = String(st.stock.length);
        stockSlot.appendChild(badge);
      } else if (st.recycles < st.maxRecycles && st.waste.length > 0) {
        stockSlot.innerHTML = `<span class="sol-slot-mark">${renderRecycleIcon()}</span>`;
      } else {
        stockSlot.innerHTML = '<span class="sol-slot-mark">0</span>';
      }
      dock.appendChild(stockSlot);

      const wasteSlot = document.createElement('div');
      wasteSlot.className = 'sol-slot';
      wasteSlot.dataset.dropZone = 'waste';
      wasteSlot.dataset.dropCol = '0';
      if (st.waste.length > 0) {
        const topW = st.waste[st.waste.length - 1];
        const wNode = core().createCardNode(topW, {
          faceUp: true,
          zone: 'waste',
          col: 0,
          index: st.waste.length - 1,
          minimal,
          selected: Boolean(selected && selected.uid === topW.uid)
        });
        wNode.style.cursor = 'pointer';
        wasteSlot.appendChild(wNode);
      } else {
        wasteSlot.innerHTML = '<span class="sol-slot-mark" style="font-size:0.65rem;">STOS</span>';
      }
      dock.appendChild(wasteSlot);

      const clearedSlot = document.createElement('div');
      clearedSlot.className = 'sol-slot';
      clearedSlot.dataset.dropZone = 'cleared';
      clearedSlot.dataset.dropCol = '0';
      clearedSlot.innerHTML = `<span class="sol-slot-mark" style="font-size:0.74rem;text-align:center;">ZDJĘTE<br/>${st.clearedCount}</span>`;
      dock.appendChild(clearedSlot);

      table.appendChild(dock);
      rootEl.innerHTML = '';
      rootEl.appendChild(table);
    }
  };

  // =========================================================================
  // 4. MECEPY INFINITE — AUTORSKI NIESKOŃCZONY PASJANS FALOWY
  //    5 formacji · Złote Karty · Mnożnik Combo · Dzika Karta WILD · AI DFS
  // =========================================================================
  const INFINITE_FORMATIONS = Object.freeze([
    {
      name: 'Fala Mecepy',
      coords: [
        // Warstwa 0 (górne grzbiety)
        [1, 0], [3, 0], [5, 0], [7, 0],
        // Warstwa 1
        [0.5, 1], [1.5, 1], [2.5, 1], [3.5, 1], [4.5, 1], [5.5, 1], [6.5, 1], [7.5, 1],
        // Warstwa 2 (pełna dolna podstawa — zawsze odkryta)
        [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2]
      ]
    },
    {
      name: 'Podwójny Szczyt',
      coords: [
        [2, 0], [6, 0],
        [1.5, 1], [2.5, 1], [5.5, 1], [6.5, 1],
        [1, 2], [2, 2], [3, 2], [5, 2], [6, 2], [7, 2],
        [0.5, 3], [1.5, 3], [2.5, 3], [3.5, 3], [4.5, 3], [5.5, 3], [6.5, 3], [7.5, 3]
      ]
    },
    {
      name: 'Diament',
      coords: [
        [4, 0],
        [3, 1], [4, 1], [5, 1],
        [2, 2], [3, 2], [4, 2], [5, 2], [6, 2],
        [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3], [7, 3],
        [2.5, 4], [3.5, 4], [4.5, 4], [5.5, 4]
      ]
    },
    {
      name: 'Twierdza',
      coords: [
        [0.5, 0], [1.5, 0], [6.5, 0], [7.5, 0],
        [0.5, 1], [1.5, 1], [3.5, 1], [4.5, 1], [6.5, 1], [7.5, 1],
        [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2],
        [1.5, 3], [3.5, 3], [4.5, 3], [6.5, 3]
      ]
    },
    {
      name: 'Korona',
      coords: [
        [1, 0], [4, 0], [7, 0],
        [0.5, 1], [1.5, 1], [3.5, 1], [4.5, 1], [6.5, 1], [7.5, 1],
        [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2],
        [2, 3], [4, 3], [6, 3]
      ]
    }
  ]);

  function buildInfiniteWave(waveNum, seed, option, carryStockCount) {
    const form = INFINITE_FORMATIONS[(waveNum - 1) % INFINITE_FORMATIONS.length];
    const waveSeed = (seed + waveNum * 7919) >>> 0;
    const deck = core().seededShuffle(cardsApi().createDeck({ faceUp: false }), waveSeed);

    const coords = form.coords;
    const board = coords.map(([x, row], i) => {
      const card = Object.assign({}, deck[i], {
        uid: `inf_w${waveNum}_${deck[i].uid}`,
        faceUp: false,
        gold: false
      });
      return { idx: i, x, row, card, removed: false, free: false };
    });

    // Wyznacz 2 Złote Karty w górnych warstwach (row <= 1)
    const upper = board.filter((s) => s.row <= 1);
    const goldPickCount = Math.min(2, upper.length);
    for (let g = 0; g < goldPickCount; g++) {
      upper[(g * 3 + waveNum) % upper.length].card.gold = true;
    }

    // Automatyczna geometria blokowania: karta w warstwie row+1 o |dx| <= 0.85 blokuje kartę wyżej
    refreshInfiniteLocks(board);

    const firstWaste = Object.assign({}, deck[coords.length], {
      uid: `inf_w${waveNum}_start`,
      faceUp: true,
      gold: false
    });

    const isTurbo = option === 'turbo';
    const baseAdd = waveNum === 1 ? (isTurbo ? 14 : 18) : (isTurbo ? 9 : 12);
    const desiredStock = Math.min(26, Math.max(baseAdd, carryStockCount + (waveNum === 1 ? 0 : (isTurbo ? 7 : 10))));
    const remainPool = deck.slice(coords.length + 1);
    const stock = [];
    for (let i = 0; i < desiredStock; i++) {
      const src = remainPool[i % remainPool.length];
      stock.push(Object.assign({}, src, { uid: `inf_w${waveNum}_st_${i}`, faceUp: false, gold: false }));
    }

    return {
      formationName: form.name,
      board,
      waste: [firstWaste],
      stock
    };
  }

  function refreshInfiniteLocks(board) {
    for (let i = 0; i < board.length; i++) {
      const a = board[i];
      if (a.removed) continue;
      let blocked = false;
      for (let j = 0; j < board.length; j++) {
        const b = board[j];
        if (b.removed || b.row !== a.row + 1) continue;
        if (Math.abs(b.x - a.x) <= 0.88) {
          blocked = true;
          break;
        }
      }
      a.free = !blocked;
      if (a.free) a.card.faceUp = true;
    }
  }

  const Infinite = {
    id: 'infinite',
    colsCount: 9,

    createInitialState(option = 'standard', seed = 60006) {
      const isTurbo = option === 'turbo';
      const w = buildInfiniteWave(1, seed, option, 0);
      return {
        variant: 'infinite',
        option: isTurbo ? 'turbo' : 'standard',
        isTurbo,
        seed,
        wave: 1,
        formationName: w.formationName,
        score: 0,
        moves: 0,
        combo: 0,
        maxCombo: 0,
        goldCollected: 0,
        wildCharges: 1,
        wildArmed: false,
        board: w.board,
        waste: w.waste,
        stock: w.stock,
        won: false
      };
    },

    getSummary(st) {
      return `MECEPY INFINITE · Fala ${st.wave} · Combo max: ${st.maxCombo} · Wynik: ${st.score}`;
    },

    // Tryb Infinite nigdy nie kończy się po 1 fali — trwa aż skończą się ruchy i zapas
    checkWin() { return false; },
    canDrag() { return null; },
    canDrop() { return false; },
    canAutoComplete() { return false; },

    getMultiplier(st) {
      const base = st.isTurbo ? 1.5 : 1;
      const step = Math.min(10, 1 + Math.floor(Math.max(0, st.combo - 1) / 2));
      const waveMult = 1 + (st.wave - 1) * 0.25;
      return Math.round(step * base * waveMult * 10) / 10;
    },

    applyMove(st, move) {
      if (!move) return { ok: false };

      if (move.type === 'toggleWild') {
        if (st.wildCharges <= 0 && !st.wildArmed) {
          return { ok: false, reason: 'Brak ładunków Dzikiej Karty WILD — wbij serię 8 kart combo, aby naładować.' };
        }
        st.wildArmed = !st.wildArmed;
        return { ok: true, sound: st.wildArmed ? 'flag' : 'click', noUndo: true };
      }

      if (move.type === 'draw') {
        if (!st.stock.length) return { ok: false };
        const next = st.stock.pop();
        next.faceUp = true;
        st.waste.push(next);
        st.combo = 0;
        st.wildArmed = false;
        st.moves += 1;
        return { ok: true, sound: 'cardDeal' };
      }

      if (move.type === 'pick') {
        const slot = st.board[move.index];
        const active = st.waste[st.waste.length - 1];
        if (!slot || slot.removed || !slot.free || !active) return { ok: false };

        const usingWild = Boolean(move.useWild || st.wildArmed);
        const normalMatch = isAdjacentRank(slot.card.value, active.value);
        if (!normalMatch && !(usingWild && st.wildCharges > 0)) return { ok: false };

        if (!normalMatch && usingWild) {
          st.wildCharges = Math.max(0, st.wildCharges - 1);
        }
        st.wildArmed = false;

        slot.removed = true;
        slot.free = false;
        slot.card.faceUp = true;
        st.waste.push(slot.card);
        refreshInfiniteLocks(st.board);

        st.combo += 1;
        if (st.combo > st.maxCombo) st.maxCombo = st.combo;

        const mult = this.getMultiplier(st);
        let pts = Math.round(25 * mult);
        const notes = [];

        // Bonus Złotej Karty
        if (slot.card.gold) {
          st.goldCollected += 1;
          const goldPts = 250 * st.wave;
          pts += goldPts;
          // Dodatkowa karta do rezerwy
          const bonusDeck = core().seededShuffle(cardsApi().createDeck({ faceUp: false }), st.seed + st.moves * 97);
          st.stock.push(Object.assign({}, bonusDeck[0], { uid: `inf_bonus_${st.wave}_${st.moves}`, faceUp: false, gold: false }));
          notes.push(`Złota Karta: +${goldPts} pkt i +1 karta zapasu!`);
        }

        // Nagroda co 5 w combo: +1 karta do rezerwy
        if (st.combo > 0 && st.combo % 5 === 0) {
          const bonusDeck = core().seededShuffle(cardsApi().createDeck({ faceUp: false }), st.seed + st.combo * 131 + st.wave);
          st.stock.push(Object.assign({}, bonusDeck[0], { uid: `inf_c5_${st.wave}_${st.moves}`, faceUp: false, gold: false }));
          notes.push(`Seria ${st.combo}: +1 karta do rezerwy!`);
        }

        // Nagroda co 8 w combo: +1 Dzika Karta WILD
        if (st.combo > 0 && st.combo % 8 === 0 && st.wildCharges < 3) {
          st.wildCharges += 1;
          notes.push('Naładowano Dziką Kartę WILD!');
        }

        st.score += pts;
        st.moves += 1;

        // Sprawdzenie wyczyszczenia fali -> natychmiastowe przejście na kolejną
        const waveCleared = st.board.every((s) => s.removed);
        if (waveCleared) {
          const waveBonus = 400 * st.wave + st.stock.length * 25;
          st.score += waveBonus;
          const prevWave = st.wave;
          st.wave += 1;
          if (st.wave % 2 === 0 && st.wildCharges < 3) st.wildCharges += 1;

          const nextW = buildInfiniteWave(st.wave, st.seed, st.option, st.stock.length);
          st.formationName = nextW.formationName;
          st.board = nextW.board;
          st.waste = nextW.waste;
          st.stock = nextW.stock;

          return {
            ok: true,
            scoreDelta: pts + waveBonus,
            sound: 'win',
            waveCleared: true,
            toast: `Fala ${prevWave} oczyszczona (+${waveBonus} pkt)! Wchodzisz na Falę ${st.wave}: ${st.formationName}.`
          };
        }

        return {
          ok: true,
          scoreDelta: pts,
          sound: 'combo',
          comboStep: Math.min(12, st.combo),
          toast: notes.join(' ')
        };
      }

      return { ok: false };
    },

    getQuickMove(st, info) {
      if (!info || info.zone !== 'board') return null;
      const slot = st.board[info.index];
      const active = st.waste[st.waste.length - 1];
      if (!slot || slot.removed || !slot.free || !active) return null;

      const normal = isAdjacentRank(slot.card.value, active.value);
      if (!normal && !(st.wildArmed && st.wildCharges > 0)) return null;

      return {
        type: 'pick',
        index: slot.idx,
        useWild: !normal && st.wildArmed,
        fromUid: slot.card.uid,
        toZone: 'waste',
        toCol: 0
      };
    },

    getHint(st) {
      const active = st.waste[st.waste.length - 1];
      if (!active) return null;

      const simBoard = st.board.map((s) => ({
        idx: s.idx,
        x: s.x,
        row: s.row,
        val: s.card.value,
        gold: Boolean(s.card.gold),
        removed: s.removed
      }));

      const isFreeSim = (arr, i) => {
        const a = arr[i];
        if (a.removed) return false;
        for (let j = 0; j < arr.length; j++) {
          const b = arr[j];
          if (!b.removed && b.row === a.row + 1 && Math.abs(b.x - a.x) <= 0.88) return false;
        }
        return true;
      };

      const dfs = (arr, curVal, depth) => {
        if (depth <= 0) return { score: 0, firstIdx: -1 };
        let best = { score: 0, firstIdx: -1 };
        for (let i = 0; i < arr.length; i++) {
          if (!isFreeSim(arr, i)) continue;
          if (!isAdjacentRank(arr[i].val, curVal)) continue;

          arr[i].removed = true;
          const sub = dfs(arr, arr[i].val, depth - 1);
          arr[i].removed = false;

          const w = 12 + (arr[i].gold ? 18 : 0) + (4 - arr[i].row) * 2 + sub.score;
          if (w > best.score) best = { score: w, firstIdx: i };
        }
        return best;
      };

      const res = dfs(simBoard, active.value, 5);
      if (res.firstIdx >= 0) {
        const slot = st.board[res.firstIdx];
        return {
          move: { type: 'pick', index: slot.idx },
          fromUid: slot.card.uid,
          toZone: 'waste',
          toCol: 0,
          label: slot.card.gold
            ? `Zgarnij Złotą Kartę (${cardLabelPl(slot.card)}) dla premii i dodatkowego zapasu!`
            : `Zdejmij ${cardLabelPl(slot.card)} na stos (najdłuższa seria combo).`,
          key: `inf:${st.wave}:${slot.card.uid}`
        };
      }

      if (st.stock.length > 0) {
        return {
          move: { type: 'draw' },
          fromUid: '__stock__',
          toZone: 'waste',
          toCol: 0,
          label: 'Dobierz kartę z rezerwy, aby otworzyć kolejne ruchy.',
          key: `inf:draw:${st.wave}:${st.stock.length}`
        };
      }

      // Jeśli talia pusta, ale jest Dzika Karta WILD — wskaż kartę otwierającą najdłuższą serię
      if (st.wildCharges > 0) {
        let bestWild = { score: -1, idx: -1 };
        for (let i = 0; i < simBoard.length; i++) {
          if (!isFreeSim(simBoard, i)) continue;
          simBoard[i].removed = true;
          const sub = dfs(simBoard, simBoard[i].val, 4);
          simBoard[i].removed = false;
          const w = 10 + (simBoard[i].gold ? 20 : 0) + sub.score;
          if (w > bestWild.score) bestWild = { score: w, idx: i };
        }
        if (bestWild.idx >= 0) {
          const slot = st.board[bestWild.idx];
          return {
            move: { type: 'pick', index: slot.idx, useWild: true },
            fromUid: slot.card.uid,
            toZone: 'waste',
            toCol: 0,
            label: `Użyj Dzikiej Karty WILD na ${cardLabelPl(slot.card)}, aby utrzymać serię!`,
            key: `inf:wild:${st.wave}:${slot.card.uid}`
          };
        }
      }

      return null;
    },

    hasAnyMoves(st) {
      if (st.stock.length > 0 || st.wildCharges > 0) return true;
      const active = st.waste[st.waste.length - 1];
      if (!active) return false;
      return st.board.some((s) => !s.removed && s.free && isAdjacentRank(s.card.value, active.value));
    },

    render(st, rootEl, helpers) {
      const { cardSize, minimal, onStockClick, onCustomAction } = helpers;
      const table = document.createElement('div');
      table.className = 'sol-table';

      const mult = this.getMultiplier(st);
      const comboMod = st.combo % 5;
      const comboPct = st.combo > 0 && comboMod === 0 ? 100 : (comboMod / 5) * 100;
      const leftOnWave = st.board.filter((s) => !s.removed).length;

      // Dedykowany HUD trybu MECEPY INFINITE
      const hud = document.createElement('div');
      hud.className = 'sol-inf-hud';
      hud.innerHTML = `
        <div class="sol-inf-stats">
          <div class="sol-inf-chip"><span>Fala</span><strong style="color:var(--mg-accent,#f97316);">#${st.wave} · ${core().esc(st.formationName)}</strong></div>
          <div class="sol-inf-chip"><span>Mnożnik</span><strong style="color:#fbbf24;">x${mult}</strong></div>
          <div class="sol-inf-chip">
            <span>Combo (+1 karta co 5)</span>
            <strong>${st.combo} <small style="font-size:0.68rem;color:#94a3b8;">(max ${st.maxCombo})</small></strong>
            <div class="sol-combo-bar"><div class="sol-combo-fill" style="width:${comboPct}%;"></div></div>
          </div>
          <div class="sol-inf-chip"><span>Na stole</span><strong>${leftOnWave}</strong></div>
        </div>
        <button type="button" class="mg-btn ${st.wildArmed ? 'mg-btn-primary' : 'mg-btn-ghost'} mg-btn-sm" id="btnSolWild" ${st.wildCharges <= 0 && !st.wildArmed ? 'disabled' : ''}>
          ${renderWildStarIcon()}
          <span>${st.wildArmed ? 'WILD AKTYWNY (wybierz kartę)' : `Dzika Karta WILD (${st.wildCharges})`}</span>
        </button>
      `;
      const wildBtn = hud.querySelector('#btnSolWild');
      if (wildBtn && typeof onCustomAction === 'function') {
        wildBtn.addEventListener('click', () => onCustomAction({ type: 'toggleWild' }));
      }
      table.appendChild(hud);

      // Plansza fali
      const freeBoard = document.createElement('div');
      freeBoard.className = 'sol-free-board';
      const maxRow = st.board.reduce((m, s) => Math.max(m, s.row), 2);
      const stepX = cardSize.w + cardSize.gap;
      const stepY = Math.round(cardSize.h * 0.44);
      const boardW = 9 * cardSize.w + 8 * cardSize.gap;
      const boardH = maxRow * stepY + cardSize.h + 8;
      freeBoard.style.width = `${boardW}px`;
      freeBoard.style.height = `${boardH}px`;

      for (let i = 0; i < st.board.length; i++) {
        const slot = st.board[i];
        if (slot.removed) continue;
        const node = core().createCardNode(slot.card, {
          faceUp: slot.card.faceUp,
          zone: 'board',
          col: 0,
          index: slot.idx,
          minimal: minimal || cardSize.w < 58,
          locked: !slot.free
        });
        node.style.left = `${Math.round(slot.x * stepX)}px`;
        node.style.top = `${slot.row * stepY}px`;
        node.style.zIndex = String(slot.row * 10 + 2);
        node.style.cursor = slot.free ? 'pointer' : 'default';
        if (st.wildArmed && slot.free) {
          node.style.borderColor = '#fbbf24';
          node.style.boxShadow = '0 0 0 2px rgba(251,191,36,0.75)';
        }
        freeBoard.appendChild(node);
      }
      table.appendChild(freeBoard);

      // Dolny dok: Rezerwa + Aktywna Karta
      const dock = document.createElement('div');
      dock.className = 'sol-dock-bottom';

      const stockSlot = document.createElement('div');
      stockSlot.className = 'sol-slot is-clickable';
      stockSlot.dataset.uid = '__stock__';
      stockSlot.title = st.stock.length ? `Dobierz z rezerwy (${st.stock.length} kart)` : 'Brak kart w rezerwie';
      stockSlot.addEventListener('click', () => onStockClick());
      if (st.stock.length > 0) {
        const back = core().createCardNode(st.stock[st.stock.length - 1], { faceUp: false, zone: 'stock', col: 0, index: 0 });
        back.style.cursor = 'pointer';
        back.dataset.uid = '__stock__';
        stockSlot.appendChild(back);
        const badge = document.createElement('span');
        badge.className = 'sol-stock-badge';
        badge.textContent = String(st.stock.length);
        stockSlot.appendChild(badge);
      } else {
        stockSlot.innerHTML = '<span class="sol-slot-mark">0</span>';
      }
      dock.appendChild(stockSlot);

      const wasteSlot = document.createElement('div');
      wasteSlot.className = 'sol-slot';
      wasteSlot.dataset.dropZone = 'waste';
      wasteSlot.dataset.dropCol = '0';
      const topWaste = st.waste[st.waste.length - 1];
      if (topWaste) {
        const wNode = core().createCardNode(topWaste, { faceUp: true, zone: 'waste', col: 0, index: st.waste.length - 1, minimal });
        wNode.style.cursor = 'default';
        wasteSlot.appendChild(wNode);
      }
      dock.appendChild(wasteSlot);

      table.appendChild(dock);
      rootEl.innerHTML = '';
      rootEl.appendChild(table);
    }
  };

  window.SolitaireVariants.spider = Spider;
  window.SolitaireVariants.tripeaks = TriPeaks;
  window.SolitaireVariants.pyramid = Pyramid;
  window.SolitaireVariants.infinite = Infinite;
})();
