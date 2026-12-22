/* ==========================================================================
   MECEPY GRY — Pasjans Kolekcja 6 w 1: Moduł Klasyków (Klondike + FreeCell)
   Plik: gra-pasjans-klasyki.js (Etap 2/5)
   Zawartość: Reguły, punktacja, supermoves, wykrywanie Auto-Ukończenia,
   detektor martwego punktu, inteligentny Doradca Pomocy AI i renderowanie stołu.
   Zero emoji · 100% SVG · Rejestracja w window.SolitaireVariants
   ========================================================================== */
(function () {
  'use strict';

  window.SolitaireVariants = window.SolitaireVariants || {};

  const SUITS_ORDER = ['spades', 'hearts', 'diamonds', 'clubs'];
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
    const r = ranks[card.rank] || card.rank;
    return `${r} ${SUIT_NAMES_PL[card.suit] || card.suit}`;
  }

  function isOpposite(a, b) {
    return cardsApi().isOppositeColor(a, b);
  }

  function canStackFoundation(card, pile) {
    if (!card) return false;
    const top = pile && pile.length ? pile[pile.length - 1] : null;
    return cardsApi().canStackFoundation(card, top);
  }

  function calcTableauOffsets(col, cardH, maxTotalH) {
    const n = col.length;
    if (n <= 1) return [0];

    const baseDown = Math.max(9, Math.round(cardH * 0.13));
    const baseUp = Math.max(18, Math.round(cardH * 0.25));
    const maxSpan = Math.max(cardH + 40, maxTotalH - cardH);

    let rawSpan = 0;
    for (let i = 0; i < n - 1; i++) {
      rawSpan += col[i].faceUp ? baseUp : baseDown;
    }

    const scale = rawSpan > maxSpan ? (maxSpan / rawSpan) : 1;
    const offsets = [0];
    let y = 0;
    for (let i = 0; i < n - 1; i++) {
      const step = (col[i].faceUp ? baseUp : baseDown) * scale;
      y += Math.max(6, Math.round(step));
      offsets.push(y);
    }
    return offsets;
  }

  function renderRecycleIcon() {
    return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>';
  }

  // =========================================================================
  // 1. KLONDIKE (DOBIERANIE PO 1 LUB 3 KARTY)
  // =========================================================================
  const Klondike = {
    id: 'klondike',
    colsCount: 7,

    createInitialState(option = 'draw1', seed = 10001) {
      const drawCount = option === 'draw3' ? 3 : 1;
      const deck = core().seededShuffle(cardsApi().createDeck({ faceUp: false }), seed);

      const tableau = [[], [], [], [], [], [], []];
      let ptr = 0;
      for (let col = 0; col < 7; col++) {
        for (let row = 0; row <= col; row++) {
          const card = deck[ptr++];
          card.faceUp = (row === col);
          tableau[col].push(card);
        }
      }

      const stock = deck.slice(ptr).map((c) => Object.assign({}, c, { faceUp: false }));

      return {
        variant: 'klondike',
        option: drawCount === 3 ? 'draw3' : 'draw1',
        drawCount,
        seed,
        score: 0,
        moves: 0,
        recycles: 0,
        stock,
        waste: [],
        foundations: [[], [], [], []],
        tableau,
        won: false
      };
    },

    getSummary(st) {
      const fCount = st.foundations.reduce((sum, p) => sum + p.length, 0);
      const modeLbl = st.drawCount === 3 ? '3 karty' : '1 karta';
      return `Klondike (${modeLbl}) · Baza: ${fCount}/52 · Wynik: ${st.score}`;
    },

    checkWin(st) {
      const total = st.foundations.reduce((sum, p) => sum + p.length, 0);
      return total === 52;
    },

    canDrag(st, info) {
      if (!info) return null;
      if (info.zone === 'waste') {
        if (!st.waste.length) return null;
        const top = st.waste[st.waste.length - 1];
        if (top.uid !== info.uid) return null;
        return { cards: [top], from: { zone: 'waste', col: 0, index: st.waste.length - 1 }, overlapY: 24 };
      }
      if (info.zone === 'foundation') {
        const pile = st.foundations[info.col];
        if (!pile || !pile.length) return null;
        const top = pile[pile.length - 1];
        if (top.uid !== info.uid) return null;
        return { cards: [top], from: { zone: 'foundation', col: info.col, index: pile.length - 1 }, overlapY: 24 };
      }
      if (info.zone === 'tableau') {
        const col = st.tableau[info.col];
        if (!col || info.index < 0 || info.index >= col.length) return null;
        const card = col[info.index];
        if (!card || !card.faceUp) return null;
        return {
          cards: col.slice(info.index),
          from: { zone: 'tableau', col: info.col, index: info.index },
          overlapY: 26
        };
      }
      return null;
    },

    canDrop(st, dragSpec, target) {
      if (!dragSpec || !target || !dragSpec.cards || !dragSpec.cards.length) return false;
      const first = dragSpec.cards[0];
      const from = dragSpec.from;

      if (from.zone === target.zone && from.col === target.col) return false;

      if (target.zone === 'foundation') {
        if (dragSpec.cards.length !== 1) return false;
        const pile = st.foundations[target.col];
        return canStackFoundation(first, pile);
      }

      if (target.zone === 'tableau') {
        const col = st.tableau[target.col];
        if (!col) return false;
        if (col.length === 0) return first.value === 13;
        const top = col[col.length - 1];
        return Boolean(top.faceUp && isOpposite(first, top) && first.value === top.value - 1);
      }

      return false;
    },

    applyMove(st, move) {
      if (!move) return { ok: false };

      if (move.type === 'draw') {
        if (st.stock.length > 0) {
          const take = Math.min(st.drawCount, st.stock.length);
          for (let i = 0; i < take; i++) {
            const c = st.stock.pop();
            c.faceUp = true;
            st.waste.push(c);
          }
          st.moves += 1;
          return { ok: true, sound: 'cardDeal' };
        }
        if (st.waste.length > 0) {
          st.recycles += 1;
          while (st.waste.length) {
            const c = st.waste.pop();
            c.faceUp = false;
            st.stock.push(c);
          }
          // Delikatna kara za przewijanie talii dopiero po przekroczeniu limitu
          const freePasses = st.drawCount === 3 ? 3 : 1;
          if (st.recycles > freePasses) {
            st.score = Math.max(0, st.score - 20);
          }
          st.moves += 1;
          return { ok: true, sound: 'cardShuffle' };
        }
        return { ok: false };
      }

      if (move.type !== 'move') return { ok: false };

      const from = move.from;
      const to = move.to;
      let moving = [];

      if (from.zone === 'waste') {
        if (!st.waste.length) return { ok: false };
        moving = [st.waste[st.waste.length - 1]];
      } else if (from.zone === 'foundation') {
        const fp = st.foundations[from.col];
        if (!fp || !fp.length) return { ok: false };
        moving = [fp[fp.length - 1]];
      } else if (from.zone === 'tableau') {
        const tc = st.tableau[from.col];
        if (!tc || from.index < 0 || from.index >= tc.length || !tc[from.index].faceUp) return { ok: false };
        moving = tc.slice(from.index);
      } else {
        return { ok: false };
      }

      if (!this.canDrop(st, { cards: moving, from }, to)) return { ok: false };

      // Zdejmij z miejsca źródłowego
      if (from.zone === 'waste') {
        st.waste.pop();
      } else if (from.zone === 'foundation') {
        st.foundations[from.col].pop();
      } else if (from.zone === 'tableau') {
        st.tableau[from.col].splice(from.index);
      }

      // Połóż na docelowym miejscu
      let scoreDelta = 0;
      let sound = 'cardPlace';

      if (to.zone === 'foundation') {
        st.foundations[to.col].push(moving[0]);
        if (from.zone !== 'foundation') scoreDelta += 10;
        sound = 'combo';
      } else if (to.zone === 'tableau') {
        for (let i = 0; i < moving.length; i++) st.tableau[to.col].push(moving[i]);
        if (from.zone === 'waste') scoreDelta += 5;
        else if (from.zone === 'foundation') scoreDelta -= 15;
      }

      // Automatyczne odkrycie zakrytej karty w kolumnie źródłowej
      if (from.zone === 'tableau') {
        const srcCol = st.tableau[from.col];
        if (srcCol.length > 0 && !srcCol[srcCol.length - 1].faceUp) {
          srcCol[srcCol.length - 1].faceUp = true;
          scoreDelta += 5;
        }
      }

      st.score = Math.max(0, st.score + scoreDelta);
      st.moves += 1;
      st.won = this.checkWin(st);
      return { ok: true, scoreDelta, sound, comboStep: to.zone === 'foundation' ? moving[0].value : 0 };
    },

    findFoundationSlot(st, card) {
      if (!card) return -1;
      for (let f = 0; f < 4; f++) {
        if (canStackFoundation(card, st.foundations[f])) return f;
      }
      return -1;
    },

    getQuickMove(st, info) {
      const drag = this.canDrag(st, info);
      if (!drag) return null;
      const first = drag.cards[0];

      // 1. Najpierw stos bazowy (jeśli to pojedyncza górna karta)
      if (drag.cards.length === 1 && info.zone !== 'foundation') {
        const fi = this.findFoundationSlot(st, first);
        if (fi >= 0) {
          return {
            type: 'move',
            from: drag.from,
            to: { zone: 'foundation', col: fi },
            fromUid: first.uid,
            toZone: 'foundation',
            toCol: fi
          };
        }
      }

      // 2. Następnie kolumna z kartą dopasowaną (nie pusta, chyba że to Król)
      for (let c = 0; c < 7; c++) {
        if (drag.from.zone === 'tableau' && drag.from.col === c) continue;
        if (st.tableau[c].length > 0 && this.canDrop(st, drag, { zone: 'tableau', col: c })) {
          return {
            type: 'move',
            from: drag.from,
            to: { zone: 'tableau', col: c },
            fromUid: first.uid,
            toZone: 'tableau',
            toCol: c
          };
        }
      }

      // 3. Pusta kolumna dla Króla
      if (first.value === 13) {
        for (let c = 0; c < 7; c++) {
          if (drag.from.zone === 'tableau' && drag.from.col === c) continue;
          if (st.tableau[c].length === 0) {
            return {
              type: 'move',
              from: drag.from,
              to: { zone: 'tableau', col: c },
              fromUid: first.uid,
              toZone: 'tableau',
              toCol: c
            };
          }
        }
      }

      return null;
    },

    canAutoComplete(st) {
      if (st.won) return false;
      if (st.stock.length > 0 || st.waste.length > 0) return false;
      for (let c = 0; c < 7; c++) {
        const col = st.tableau[c];
        for (let i = 0; i < col.length; i++) {
          if (!col[i].faceUp) return false;
        }
      }
      return true;
    },

    getAutoCompleteStep(st) {
      let best = null;
      for (let c = 0; c < 7; c++) {
        const col = st.tableau[c];
        if (!col.length) continue;
        const top = col[col.length - 1];
        const fi = this.findFoundationSlot(st, top);
        if (fi >= 0) {
          if (!best || top.value < best.value) {
            best = {
              value: top.value,
              fromUid: top.uid,
              toZone: 'foundation',
              toCol: fi,
              move: {
                type: 'move',
                from: { zone: 'tableau', col: c, index: col.length - 1 },
                to: { zone: 'foundation', col: fi }
              }
            };
          }
        }
      }
      return best;
    },

    getHint(st, recentKeys = []) {
      const recent = new Set(recentKeys);
      const candidates = [];

      const pushCand = (priority, move, fromUid, toZone, toCol, label) => {
        const key = `${move.type}:${fromUid || 'stock'}->${toZone}:${toCol}`;
        const penalty = recent.has(key) ? 45 : 0;
        candidates.push({ priority: priority - penalty, rawPriority: priority, move, fromUid, toZone, toCol, label, key });
      };

      // A. Karty z kolumn roboczych -> Baza lub inna kolumna
      for (let c = 0; c < 7; c++) {
        const col = st.tableau[c];
        if (!col.length) continue;

        // Górna karta -> stos bazowy
        const top = col[col.length - 1];
        const fi = this.findFoundationSlot(st, top);
        if (fi >= 0) {
          const prio = top.value <= 2 ? 105 : 88;
          pushCand(
            prio,
            { type: 'move', from: { zone: 'tableau', col: c, index: col.length - 1 }, to: { zone: 'foundation', col: fi } },
            top.uid,
            'foundation',
            fi,
            `Odłóż ${cardLabelPl(top)} na stos bazowy.`
          );
        }

        // Pierwsza odkryta karta w kolumnie -> przeniesienie odsłaniające zakrytą kartę lub zwalniające kolumnę
        let firstFaceIdx = col.findIndex((card) => card.faceUp);
        if (firstFaceIdx < 0) continue;

        const movingCard = col[firstFaceIdx];
        const hasHiddenBelow = firstFaceIdx > 0;
        const moving = col.slice(firstFaceIdx);

        for (let dst = 0; dst < 7; dst++) {
          if (dst === c) continue;
          const targetCol = st.tableau[dst];
          if (!this.canDrop(st, { cards: moving, from: { zone: 'tableau', col: c, index: firstFaceIdx } }, { zone: 'tableau', col: dst })) {
            continue;
          }

          // Zakaz bezsensownego przenoszenia Króla z pustego spodu (index 0) na inną pustą kolumnę
          if (movingCard.value === 13 && !hasHiddenBelow && targetCol.length === 0) continue;

          // Jeśli odsłania zakrytą kartę — najwyższy priorytet strategiczny
          if (hasHiddenBelow) {
            const bonus = Math.min(8, firstFaceIdx * 2);
            pushCand(
              92 + bonus,
              { type: 'move', from: { zone: 'tableau', col: c, index: firstFaceIdx }, to: { zone: 'tableau', col: dst } },
              movingCard.uid,
              'tableau',
              dst,
              `Przenieś ${cardLabelPl(movingCard)} na kolumnę ${dst + 1}, aby odsłonić zakrytą kartę.`
            );
          } else if (targetCol.length > 0) {
            // Zwalnia całą kolumnę — opłaca się zwłaszcza, gdy gdzieś czeka Król
            const hasKingWaiting = (st.waste.length && st.waste[st.waste.length - 1].value === 13) ||
              st.tableau.some((tc, ti) => ti !== c && tc.some((k, ki) => k.faceUp && k.value === 13 && ki > 0));
            if (hasKingWaiting) {
              pushCand(
                74,
                { type: 'move', from: { zone: 'tableau', col: c, index: firstFaceIdx }, to: { zone: 'tableau', col: dst } },
                movingCard.uid,
                'tableau',
                dst,
                `Przenieś ${cardLabelPl(movingCard)} na kolumnę ${dst + 1}, aby zwolnić miejsce dla Króla.`
              );
            }
          }
        }
      }

      // B. Górna karta ze stosu odrzuconych (Waste)
      if (st.waste.length > 0) {
        const wCard = st.waste[st.waste.length - 1];
        const fi = this.findFoundationSlot(st, wCard);
        if (fi >= 0) {
          pushCand(
            wCard.value <= 2 ? 104 : 86,
            { type: 'move', from: { zone: 'waste', col: 0, index: st.waste.length - 1 }, to: { zone: 'foundation', col: fi } },
            wCard.uid,
            'foundation',
            fi,
            `Odłóż ${cardLabelPl(wCard)} ze stosu na bazę.`
          );
        }
        for (let dst = 0; dst < 7; dst++) {
          if (this.canDrop(st, { cards: [wCard], from: { zone: 'waste', col: 0, index: st.waste.length - 1 } }, { zone: 'tableau', col: dst })) {
            pushCand(
              72,
              { type: 'move', from: { zone: 'waste', col: 0, index: st.waste.length - 1 }, to: { zone: 'tableau', col: dst } },
              wCard.uid,
              'tableau',
              dst,
              `Połóż ${cardLabelPl(wCard)} na kolumnie ${dst + 1}.`
            );
            break;
          }
        }
      }

      // C. Odsłonięcie karty pod już ułożoną sekwencją, jeśli odblokuje bazę
      for (let c = 0; c < 7; c++) {
        const col = st.tableau[c];
        for (let i = 1; i < col.length; i++) {
          if (!col[i].faceUp || !col[i - 1].faceUp) continue;
          const under = col[i - 1];
          if (this.findFoundationSlot(st, under) < 0) continue;
          const moving = col.slice(i);
          for (let dst = 0; dst < 7; dst++) {
            if (dst === c || st.tableau[dst].length === 0) continue;
            if (this.canDrop(st, { cards: moving, from: { zone: 'tableau', col: c, index: i } }, { zone: 'tableau', col: dst })) {
              pushCand(
                82,
                { type: 'move', from: { zone: 'tableau', col: c, index: i }, to: { zone: 'tableau', col: dst } },
                col[i].uid,
                'tableau',
                dst,
                `Przenieś ${cardLabelPl(col[i])}, aby odblokować ${cardLabelPl(under)} na bazę.`
              );
              break;
            }
          }
        }
      }

      // D. Dobieranie ze stosu rezerwowego lub przewinięcie
      if (st.stock.length > 0) {
        pushCand(32, { type: 'draw' }, '__stock__', 'waste', 0, 'Dobierz kartę ze stosu rezerwowego.');
      } else if (st.waste.length > 0 && this.hasPlayableInPool(st, st.waste)) {
        pushCand(24, { type: 'draw' }, '__stock__', 'stock', 0, 'Przewiń stos odrzuconych, aby szukać kolejnych kart.');
      }

      if (!candidates.length) return null;
      candidates.sort((a, b) => b.priority - a.priority);
      return candidates[0];
    },

    hasPlayableInPool(st, pool) {
      for (let i = 0; i < pool.length; i++) {
        const c = pool[i];
        if (this.findFoundationSlot(st, c) >= 0) return true;
        for (let dst = 0; dst < 7; dst++) {
          const col = st.tableau[dst];
          if (col.length === 0 && c.value === 13) return true;
          if (col.length > 0 && col[col.length - 1].faceUp && isOpposite(c, col[col.length - 1]) && c.value === col[col.length - 1].value - 1) {
            return true;
          }
        }
      }
      return false;
    },

    hasAnyMoves(st) {
      if (st.won) return true;
      if (st.stock.length > 0) return true;
      const hint = this.getHint(st, []);
      if (hint) return true;
      if (st.waste.length > 0 && this.hasPlayableInPool(st, st.waste)) return true;
      return false;
    },

    render(st, rootEl, helpers) {
      const { cardSize, minimal, selected, onStockClick, onEmptySlotClick } = helpers;
      const table = document.createElement('div');
      table.className = 'sol-table';

      // Górny rząd: Stock + Waste (lewo) oraz 4 stosy bazowe (prawo)
      const topRow = document.createElement('div');
      topRow.className = 'sol-top-row';

      const leftGroup = document.createElement('div');
      leftGroup.className = 'sol-pile-group';

      // Stos rezerwowy (Stock)
      const stockSlot = document.createElement('div');
      stockSlot.className = 'sol-slot is-clickable';
      stockSlot.dataset.zone = 'stock';
      stockSlot.dataset.uid = '__stock__';
      stockSlot.dataset.dropZone = 'stock';
      stockSlot.dataset.dropCol = '0';
      stockSlot.title = st.stock.length ? `Dobierz (${st.stock.length} kart w talii)` : 'Przewiń stos odrzuconych';
      stockSlot.addEventListener('click', () => onStockClick());

      if (st.stock.length > 0) {
        const backCard = core().createCardNode(st.stock[st.stock.length - 1], { faceUp: false, zone: 'stock', col: 0, index: st.stock.length - 1 });
        backCard.style.cursor = 'pointer';
        backCard.dataset.uid = '__stock__';
        stockSlot.appendChild(backCard);

        const badge = document.createElement('span');
        badge.className = 'sol-stock-badge';
        badge.textContent = String(st.stock.length);
        stockSlot.appendChild(badge);
      } else {
        stockSlot.innerHTML = `<span class="sol-slot-mark">${renderRecycleIcon()}</span>`;
      }
      leftGroup.appendChild(stockSlot);

      // Stos odrzuconych (Waste — w trybie draw3 wachlarz 3 górnych kart)
      const wasteSlot = document.createElement('div');
      wasteSlot.className = 'sol-slot';
      wasteSlot.dataset.dropZone = 'waste';
      wasteSlot.dataset.dropCol = '0';
      if (st.drawCount === 3) {
        wasteSlot.style.width = `${cardSize.w + Math.round(cardSize.w * 0.44)}px`;
        wasteSlot.style.borderStyle = 'none';
        wasteSlot.style.background = 'transparent';
      }

      if (st.waste.length > 0) {
        const showCount = st.drawCount === 3 ? Math.min(3, st.waste.length) : 1;
        const startIdx = st.waste.length - showCount;
        const fanStep = Math.round(cardSize.w * 0.22);

        for (let i = startIdx; i < st.waste.length; i++) {
          const c = st.waste[i];
          const isTop = (i === st.waste.length - 1);
          const node = core().createCardNode(c, {
            faceUp: true,
            zone: 'waste',
            col: 0,
            index: i,
            minimal,
            locked: !isTop,
            selected: Boolean(selected && selected.uid === c.uid)
          });
          node.style.left = `${(i - startIdx) * fanStep}px`;
          node.style.zIndex = String(i - startIdx + 1);
          if (!isTop) node.style.pointerEvents = 'none';
          wasteSlot.appendChild(node);
        }
      }
      leftGroup.appendChild(wasteSlot);
      topRow.appendChild(leftGroup);

      // 4 stosy bazowe (Foundations)
      const rightGroup = document.createElement('div');
      rightGroup.className = 'sol-pile-group';
      for (let f = 0; f < 4; f++) {
        const fSlot = document.createElement('div');
        fSlot.className = 'sol-slot is-clickable';
        fSlot.dataset.dropZone = 'foundation';
        fSlot.dataset.dropCol = String(f);
        fSlot.addEventListener('click', (e) => {
          if (!e.target.closest('.sol-card')) onEmptySlotClick('foundation', f);
        });

        const pile = st.foundations[f];
        if (!pile.length) {
          const suitSvg = artApi() ? artApi().renderSuit(SUITS_ORDER[f], Math.max(18, Math.round(cardSize.w * 0.34))) : 'A';
          fSlot.innerHTML = `<span class="sol-slot-mark">${suitSvg}</span>`;
        } else {
          const top = pile[pile.length - 1];
          const node = core().createCardNode(top, {
            faceUp: true,
            zone: 'foundation',
            col: f,
            index: pile.length - 1,
            minimal,
            selected: Boolean(selected && selected.uid === top.uid)
          });
          fSlot.appendChild(node);
        }
        rightGroup.appendChild(fSlot);
      }
      topRow.appendChild(rightGroup);
      table.appendChild(topRow);

      // Dolny rząd: 7 kolumn roboczych (Tableau)
      const tabRow = document.createElement('div');
      tabRow.className = 'sol-tableau-row cols-7';
      const maxColH = Math.max(300, Math.min(480, window.innerHeight - 330));

      for (let c = 0; c < 7; c++) {
        const colWrap = document.createElement('div');
        colWrap.className = 'sol-col';

        const colInner = document.createElement('div');
        colInner.className = 'sol-col-inner';
        colInner.dataset.dropZone = 'tableau';
        colInner.dataset.dropCol = String(c);

        const col = st.tableau[c];
        const baseSlot = document.createElement('div');
        baseSlot.className = 'sol-slot is-clickable';
        baseSlot.innerHTML = '<span class="sol-slot-mark">K</span>';
        baseSlot.addEventListener('click', () => onEmptySlotClick('tableau', c));
        colInner.appendChild(baseSlot);

        if (col.length > 0) {
          const offsets = calcTableauOffsets(col, cardSize.h, maxColH);
          colInner.style.height = `${offsets[offsets.length - 1] + cardSize.h}px`;

          for (let i = 0; i < col.length; i++) {
            const card = col[i];
            const node = core().createCardNode(card, {
              faceUp: card.faceUp,
              zone: 'tableau',
              col: c,
              index: i,
              minimal,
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
  // 2. FREECELL (52 ODKRYTE KARTY + 4 WOLNE KOMÓRKI + SUPERMOVES)
  // =========================================================================
  const FreeCell = {
    id: 'freecell',
    colsCount: 8,

    createInitialState(option = 'classic', seed = 20002) {
      const deck = core().seededShuffle(cardsApi().createDeck({ faceUp: true }), seed);
      const tableau = [[], [], [], [], [], [], [], []];
      for (let i = 0; i < deck.length; i++) {
        deck[i].faceUp = true;
        tableau[i % 8].push(deck[i]);
      }

      return {
        variant: 'freecell',
        option: 'classic',
        seed,
        score: 0,
        moves: 0,
        freecells: [null, null, null, null],
        foundations: [[], [], [], []],
        tableau,
        won: false
      };
    },

    getSummary(st) {
      const fCount = st.foundations.reduce((sum, p) => sum + p.length, 0);
      return `FreeCell · Baza: ${fCount}/52 · Wynik: ${st.score}`;
    },

    checkWin(st) {
      return st.foundations.reduce((sum, p) => sum + p.length, 0) === 52;
    },

    isValidOrderedSequence(cards) {
      if (!cards || !cards.length) return false;
      for (let i = 0; i < cards.length - 1; i++) {
        if (!isOpposite(cards[i], cards[i + 1]) || cards[i].value !== cards[i + 1].value + 1) {
          return false;
        }
      }
      return true;
    },

    maxMovableCount(st, destIsEmptyCol = false) {
      const emptyFree = st.freecells.filter((c) => c === null).length;
      const emptyCols = st.tableau.filter((col) => col.length === 0).length;
      const usableCols = Math.max(0, emptyCols - (destIsEmptyCol ? 1 : 0));
      return (1 + emptyFree) * Math.pow(2, usableCols);
    },

    findFoundationSlot(st, card) {
      if (!card) return -1;
      for (let f = 0; f < 4; f++) {
        if (canStackFoundation(card, st.foundations[f])) return f;
      }
      return -1;
    },

    isSafeForFoundation(st, card) {
      if (!card) return false;
      if (card.value <= 2) return true;
      const cardIsRed = cardsApi().isRed(card);
      let minOpp = 13;
      let oppCount = 0;
      for (let f = 0; f < 4; f++) {
        const pile = st.foundations[f];
        if (!pile.length) continue;
        if (cardsApi().isRed(pile[0]) !== cardIsRed) {
          oppCount++;
          minOpp = Math.min(minOpp, pile[pile.length - 1].value);
        }
      }
      if (oppCount < 2) minOpp = 0;
      return minOpp >= card.value - 1;
    },

    canDrag(st, info) {
      if (!info) return null;
      if (info.zone === 'freecell') {
        const card = st.freecells[info.col];
        if (!card || card.uid !== info.uid) return null;
        return { cards: [card], from: { zone: 'freecell', col: info.col, index: 0 }, overlapY: 24 };
      }
      if (info.zone === 'tableau') {
        const col = st.tableau[info.col];
        if (!col || info.index < 0 || info.index >= col.length) return null;
        const seq = col.slice(info.index);
        if (!this.isValidOrderedSequence(seq)) return null;
        if (seq.length > this.maxMovableCount(st, false)) return null;
        return {
          cards: seq,
          from: { zone: 'tableau', col: info.col, index: info.index },
          overlapY: 24
        };
      }
      return null;
    },

    canDrop(st, dragSpec, target) {
      if (!dragSpec || !target || !dragSpec.cards || !dragSpec.cards.length) return false;
      const first = dragSpec.cards[0];
      const from = dragSpec.from;
      if (from.zone === target.zone && from.col === target.col) return false;

      if (target.zone === 'freecell') {
        return dragSpec.cards.length === 1 && st.freecells[target.col] === null;
      }

      if (target.zone === 'foundation') {
        if (dragSpec.cards.length !== 1) return false;
        return canStackFoundation(first, st.foundations[target.col]);
      }

      if (target.zone === 'tableau') {
        const col = st.tableau[target.col];
        if (!col) return false;
        const destEmpty = col.length === 0;
        if (dragSpec.cards.length > this.maxMovableCount(st, destEmpty)) return false;
        if (destEmpty) return true;
        const top = col[col.length - 1];
        return Boolean(isOpposite(first, top) && first.value === top.value - 1);
      }

      return false;
    },

    applyMove(st, move) {
      if (!move || move.type !== 'move') return { ok: false };
      const from = move.from;
      const to = move.to;
      let moving = [];

      if (from.zone === 'freecell') {
        const c = st.freecells[from.col];
        if (!c) return { ok: false };
        moving = [c];
      } else if (from.zone === 'tableau') {
        const col = st.tableau[from.col];
        if (!col || from.index < 0 || from.index >= col.length) return { ok: false };
        moving = col.slice(from.index);
        if (!this.isValidOrderedSequence(moving)) return { ok: false };
      } else {
        return { ok: false };
      }

      if (!this.canDrop(st, { cards: moving, from }, to)) return { ok: false };

      // Zdejmij źródło
      if (from.zone === 'freecell') {
        st.freecells[from.col] = null;
      } else {
        st.tableau[from.col].splice(from.index);
      }

      let scoreDelta = 0;
      let sound = 'cardPlace';

      if (to.zone === 'freecell') {
        st.freecells[to.col] = moving[0];
        sound = 'cardFlip';
      } else if (to.zone === 'foundation') {
        st.foundations[to.col].push(moving[0]);
        scoreDelta += 15;
        sound = 'combo';
      } else if (to.zone === 'tableau') {
        const hadCards = st.tableau[to.col].length > 0;
        for (let i = 0; i < moving.length; i++) st.tableau[to.col].push(moving[i]);
        if (hadCards && from.zone === 'freecell') scoreDelta += 5;
      }

      st.score = Math.max(0, st.score + scoreDelta);
      st.moves += 1;
      st.won = this.checkWin(st);
      return { ok: true, scoreDelta, sound, comboStep: to.zone === 'foundation' ? moving[0].value : 0 };
    },

    getQuickMove(st, info) {
      const drag = this.canDrag(st, info);
      if (!drag) return null;
      const first = drag.cards[0];

      // 1. Stos bazowy
      if (drag.cards.length === 1) {
        const fi = this.findFoundationSlot(st, first);
        if (fi >= 0) {
          return { type: 'move', from: drag.from, to: { zone: 'foundation', col: fi }, fromUid: first.uid, toZone: 'foundation', toCol: fi };
        }
      }

      // 2. Dopasowana kolumna (nie pusta)
      for (let c = 0; c < 8; c++) {
        if (drag.from.zone === 'tableau' && drag.from.col === c) continue;
        if (st.tableau[c].length > 0 && this.canDrop(st, drag, { zone: 'tableau', col: c })) {
          return { type: 'move', from: drag.from, to: { zone: 'tableau', col: c }, fromUid: first.uid, toZone: 'tableau', toCol: c };
        }
      }

      // 3. Pusta kolumna (jeśli przenosimy sensowną sekwencję lub kartę z freecella)
      for (let c = 0; c < 8; c++) {
        if (drag.from.zone === 'tableau' && drag.from.col === c) continue;
        if (st.tableau[c].length === 0 && this.canDrop(st, drag, { zone: 'tableau', col: c })) {
          if (drag.from.zone === 'tableau' && drag.from.index === 0) continue;
          return { type: 'move', from: drag.from, to: { zone: 'tableau', col: c }, fromUid: first.uid, toZone: 'tableau', toCol: c };
        }
      }

      // 4. Pusta wolna komórka (tylko dla pojedynczej karty z kolumny)
      if (drag.cards.length === 1 && drag.from.zone !== 'freecell') {
        const freeIdx = st.freecells.indexOf(null);
        if (freeIdx >= 0) {
          return { type: 'move', from: drag.from, to: { zone: 'freecell', col: freeIdx }, fromUid: first.uid, toZone: 'freecell', toCol: freeIdx };
        }
      }

      return null;
    },

    // Gwarantowane Auto-Ukończenie: żadna niższa karta nie jest uwięziona pod wyższą w żadnej kolumnie
    canAutoComplete(st) {
      if (st.won) return false;
      for (let c = 0; c < 8; c++) {
        const col = st.tableau[c];
        for (let i = 0; i < col.length - 1; i++) {
          if (col[i].value < col[i + 1].value) return false;
        }
      }
      return true;
    },

    getAutoCompleteStep(st) {
      let best = null;
      const consider = (card, from) => {
        const fi = this.findFoundationSlot(st, card);
        if (fi < 0) return;
        if (!best || card.value < best.value) {
          best = {
            value: card.value,
            fromUid: card.uid,
            toZone: 'foundation',
            toCol: fi,
            move: { type: 'move', from, to: { zone: 'foundation', col: fi } }
          };
        }
      };

      for (let i = 0; i < 4; i++) {
        if (st.freecells[i]) consider(st.freecells[i], { zone: 'freecell', col: i, index: 0 });
      }
      for (let c = 0; c < 8; c++) {
        const col = st.tableau[c];
        if (col.length) consider(col[col.length - 1], { zone: 'tableau', col: c, index: col.length - 1 });
      }
      return best;
    },

    getHint(st, recentKeys = []) {
      const recent = new Set(recentKeys);
      const candidates = [];

      const pushCand = (priority, move, fromUid, toZone, toCol, label) => {
        const key = `fc:${fromUid}->${toZone}:${toCol}`;
        const penalty = recent.has(key) ? 45 : 0;
        candidates.push({ priority: priority - penalty, move, fromUid, toZone, toCol, label, key });
      };

      // 1. Karty z wolnych komórek -> Baza lub Tableau
      for (let i = 0; i < 4; i++) {
        const c = st.freecells[i];
        if (!c) continue;
        const fi = this.findFoundationSlot(st, c);
        if (fi >= 0) {
          pushCand(
            this.isSafeForFoundation(st, c) ? 105 : 90,
            { type: 'move', from: { zone: 'freecell', col: i, index: 0 }, to: { zone: 'foundation', col: fi } },
            c.uid, 'foundation', fi,
            `Odłóż ${cardLabelPl(c)} z wolnej komórki na stos bazowy.`
          );
        }
        for (let dst = 0; dst < 8; dst++) {
          if (st.tableau[dst].length > 0 && this.canDrop(st, { cards: [c], from: { zone: 'freecell', col: i, index: 0 } }, { zone: 'tableau', col: dst })) {
            pushCand(
              84,
              { type: 'move', from: { zone: 'freecell', col: i, index: 0 }, to: { zone: 'tableau', col: dst } },
              c.uid, 'tableau', dst,
              `Przenieś ${cardLabelPl(c)} na kolumnę ${dst + 1}, zwalniając komórkę.`
            );
          }
        }
      }

      // 2. Karty z kolumn -> Baza
      for (let c = 0; c < 8; c++) {
        const col = st.tableau[c];
        if (!col.length) continue;
        const top = col[col.length - 1];
        const fi = this.findFoundationSlot(st, top);
        if (fi >= 0) {
          pushCand(
            this.isSafeForFoundation(st, top) ? 102 : 88,
            { type: 'move', from: { zone: 'tableau', col: c, index: col.length - 1 }, to: { zone: 'foundation', col: fi } },
            top.uid, 'foundation', fi,
            `Odłóż ${cardLabelPl(top)} na stos bazowy.`
          );
        }
      }

      // 3. Sekwencje na Tableau -> łączenie w dłuższe ciągi lub odsłanianie karty na bazę
      for (let c = 0; c < 8; c++) {
        const col = st.tableau[c];
        if (!col.length) continue;
        // Znajdź początek najdłuższej poprawnej sekwencji na szczycie kolumny
        let seqStart = col.length - 1;
        while (seqStart > 0 && isOpposite(col[seqStart - 1], col[seqStart]) && col[seqStart - 1].value === col[seqStart].value + 1) {
          seqStart--;
        }
        const seq = col.slice(seqStart);
        const under = seqStart > 0 ? col[seqStart - 1] : null;
        const exposesFoundation = Boolean(under && this.findFoundationSlot(st, under) >= 0);

        for (let dst = 0; dst < 8; dst++) {
          if (dst === c) continue;
          const targetCol = st.tableau[dst];
          if (!this.canDrop(st, { cards: seq, from: { zone: 'tableau', col: c, index: seqStart } }, { zone: 'tableau', col: dst })) {
            continue;
          }
          if (targetCol.length === 0) {
            if (seqStart === 0) continue; // nie przenoś całej kolumny na pustą
            if (exposesFoundation) {
              pushCand(
                80,
                { type: 'move', from: { zone: 'tableau', col: c, index: seqStart }, to: { zone: 'tableau', col: dst } },
                seq[0].uid, 'tableau', dst,
                `Przenieś ${cardLabelPl(seq[0])} na pustą kolumnę ${dst + 1}, aby odblokować ${cardLabelPl(under)}.`
              );
            }
          } else {
            const prio = exposesFoundation ? 86 : (seqStart === 0 ? 78 : 74);
            pushCand(
              prio,
              { type: 'move', from: { zone: 'tableau', col: c, index: seqStart }, to: { zone: 'tableau', col: dst } },
              seq[0].uid, 'tableau', dst,
              `Połącz ${cardLabelPl(seq[0])} z kolumną ${dst + 1}.`
            );
          }
        }
      }

      // 4. Odsłonięcie karty blokującej bazę przez odłożenie górnej karty do wolnej komórki
      const emptyFreeIdx = st.freecells.indexOf(null);
      if (emptyFreeIdx >= 0) {
        for (let c = 0; c < 8; c++) {
          const col = st.tableau[c];
          if (col.length < 2) continue;
          const top = col[col.length - 1];
          const below = col[col.length - 2];
          if (this.findFoundationSlot(st, below) >= 0) {
            pushCand(
              70,
              { type: 'move', from: { zone: 'tableau', col: c, index: col.length - 1 }, to: { zone: 'freecell', col: emptyFreeIdx } },
              top.uid, 'freecell', emptyFreeIdx,
              `Odłóż ${cardLabelPl(top)} do wolnej komórki, aby uwolnić ${cardLabelPl(below)}.`
            );
          }
        }

        // Ostateczność: odłóż nieułożoną górną kartę z najdłuższej kolumny do wolnej komórki
        let longestCol = -1;
        let maxLen = 1;
        for (let c = 0; c < 8; c++) {
          const col = st.tableau[c];
          if (col.length > maxLen) {
            const top = col[col.length - 1];
            const prev = col[col.length - 2];
            const alreadyOrdered = isOpposite(prev, top) && prev.value === top.value + 1;
            if (!alreadyOrdered) {
              maxLen = col.length;
              longestCol = c;
            }
          }
        }
        if (longestCol >= 0) {
          const top = st.tableau[longestCol][st.tableau[longestCol].length - 1];
          pushCand(
            35,
            { type: 'move', from: { zone: 'tableau', col: longestCol, index: st.tableau[longestCol].length - 1 }, to: { zone: 'freecell', col: emptyFreeIdx } },
            top.uid, 'freecell', emptyFreeIdx,
            `Przenieś ${cardLabelPl(top)} do wolnej komórki, aby otworzyć kolumnę ${longestCol + 1}.`
          );
        }
      }

      if (!candidates.length) return null;
      candidates.sort((a, b) => b.priority - a.priority);
      return candidates[0];
    },

    hasAnyMoves(st) {
      if (st.won) return true;
      if (st.freecells.some((c) => c === null)) return true;
      if (st.tableau.some((col) => col.length === 0)) return true;
      return Boolean(this.getHint(st, []));
    },

    render(st, rootEl, helpers) {
      const { cardSize, minimal, selected, onEmptySlotClick } = helpers;
      const table = document.createElement('div');
      table.className = 'sol-table';

      // Górny rząd: 4 wolne komórki (lewo) + 4 stosy bazowe (prawo)
      const topRow = document.createElement('div');
      topRow.className = 'sol-top-row';

      const freeGroup = document.createElement('div');
      freeGroup.className = 'sol-pile-group';
      for (let i = 0; i < 4; i++) {
        const slot = document.createElement('div');
        slot.className = 'sol-slot is-clickable';
        slot.dataset.dropZone = 'freecell';
        slot.dataset.dropCol = String(i);
        slot.title = 'Wolna komórka pomocnicza';
        slot.addEventListener('click', (e) => {
          if (!e.target.closest('.sol-card')) onEmptySlotClick('freecell', i);
        });

        const card = st.freecells[i];
        if (!card) {
          slot.innerHTML = '<span class="sol-slot-mark" style="font-size:0.65rem;">FREE</span>';
        } else {
          const node = core().createCardNode(card, {
            faceUp: true,
            zone: 'freecell',
            col: i,
            index: 0,
            minimal,
            selected: Boolean(selected && selected.uid === card.uid)
          });
          slot.appendChild(node);
        }
        freeGroup.appendChild(slot);
      }
      topRow.appendChild(freeGroup);

      const foundGroup = document.createElement('div');
      foundGroup.className = 'sol-pile-group';
      for (let f = 0; f < 4; f++) {
        const fSlot = document.createElement('div');
        fSlot.className = 'sol-slot is-clickable';
        fSlot.dataset.dropZone = 'foundation';
        fSlot.dataset.dropCol = String(f);
        fSlot.addEventListener('click', (e) => {
          if (!e.target.closest('.sol-card')) onEmptySlotClick('foundation', f);
        });

        const pile = st.foundations[f];
        if (!pile.length) {
          const suitSvg = artApi() ? artApi().renderSuit(SUITS_ORDER[f], Math.max(18, Math.round(cardSize.w * 0.34))) : 'A';
          fSlot.innerHTML = `<span class="sol-slot-mark">${suitSvg}</span>`;
        } else {
          const top = pile[pile.length - 1];
          const node = core().createCardNode(top, {
            faceUp: true,
            zone: 'foundation',
            col: f,
            index: pile.length - 1,
            minimal
          });
          node.style.cursor = 'default';
          fSlot.appendChild(node);
        }
        foundGroup.appendChild(fSlot);
      }
      topRow.appendChild(foundGroup);
      table.appendChild(topRow);

      // Dolny rząd: 8 kolumn Tableau
      const tabRow = document.createElement('div');
      tabRow.className = 'sol-tableau-row cols-8';
      const maxColH = Math.max(300, Math.min(480, window.innerHeight - 330));

      for (let c = 0; c < 8; c++) {
        const colWrap = document.createElement('div');
        colWrap.className = 'sol-col';

        const colInner = document.createElement('div');
        colInner.className = 'sol-col-inner';
        colInner.dataset.dropZone = 'tableau';
        colInner.dataset.dropCol = String(c);

        const col = st.tableau[c];
        const baseSlot = document.createElement('div');
        baseSlot.className = 'sol-slot is-clickable';
        baseSlot.addEventListener('click', () => onEmptySlotClick('tableau', c));
        colInner.appendChild(baseSlot);

        if (col.length > 0) {
          const offsets = calcTableauOffsets(col, cardSize.h, maxColH);
          colInner.style.height = `${offsets[offsets.length - 1] + cardSize.h}px`;

          for (let i = 0; i < col.length; i++) {
            const card = col[i];
            const node = core().createCardNode(card, {
              faceUp: true,
              zone: 'tableau',
              col: c,
              index: i,
              minimal,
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

  window.SolitaireVariants.klondike = Klondike;
  window.SolitaireVariants.freecell = FreeCell;
})();
