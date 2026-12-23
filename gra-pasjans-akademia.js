/* ==========================================================================
   MECEPY GRY — Pasjans Kolekcja 6 w 1: Moduł Akademii (Samouczek na żywo)
   Plik: gra-pasjans-akademia.js (Etap 1/4 aktualizacji Pasjansa)
   Zawartość: 6 zaprojektowanych lekcji (Klondike, FreeCell, Pająk, TriPeaks,
   Piramida, MECEPY INFINITE), panel mentora z bieżącym uzasadnieniem ruchu,
   inspektor kart po najechaniu oraz śledzenie postępu lekcji.
   Zero emoji · 100% SVG · Eksport globalny: window.SolitaireAcademy
   ========================================================================== */
(function () {
  'use strict';

  const RANK_VALUES = Object.freeze({
    A: 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7,
    '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13
  });

  const RANKS_ORDER = Object.freeze(['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']);

  const RANK_NAMES_PL = Object.freeze({
    A: 'As (1)', '2': 'Dwójka (2)', '3': 'Trójka (3)', '4': 'Czwórka (4)',
    '5': 'Piątka (5)', '6': 'Szóstka (6)', '7': 'Siódemka (7)', '8': 'Ósemka (8)',
    '9': 'Dziewiątka (9)', '10': 'Dziesiątka (10)', J: 'Walet (11)', Q: 'Dama (12)', K: 'Król (13)'
  });

  const SUIT_NAMES_PL = Object.freeze({
    spades: 'Pik (czarny)',
    hearts: 'Kier (czerwony)',
    diamonds: 'Karo (czerwony)',
    clubs: 'Trefl (czarny)'
  });

  const LESSONS = Object.freeze([
    {
      id: 'klondike_basics',
      num: 1,
      variantId: 'klondike',
      short: '1. Klondike',
      title: 'Klondike: Bazy, Kolory i Króle',
      accent: '#fb7185',
      goalDesc: 'Oczyść stół: połóż Asa na bazę, przenieś Króla na pustą kolumnę, ułóż naprzemienne kolory i dobierz karty ze stosu.'
    },
    {
      id: 'freecell_basics',
      num: 2,
      variantId: 'freecell',
      short: '2. FreeCell',
      title: 'FreeCell: Wolne Komórki i Supermoves',
      accent: '#34d399',
      goalDesc: 'Użyj wolnych komórek pomocniczych do odblokowania dziesiątek, przenieś ciąg kart naraz i uzupełnij 4 bazy.'
    },
    {
      id: 'spider_basics',
      num: 3,
      variantId: 'spider',
      short: '3. Pająk',
      title: 'Pająk: Ciągi w Kolorze K–A',
      accent: '#38bdf8',
      goalDesc: 'Połącz sekwencje Pików w jednym kolorze, odblokuj zakrytą kartę i zamknij pełny ciąg od Króla do Asa.'
    },
    {
      id: 'tripeaks_basics',
      num: 4,
      variantId: 'tripeaks',
      short: '4. TriPeaks',
      title: 'TriPeaks: Combo i Zawijanie As–Król',
      accent: '#fbbf24',
      goalDesc: 'Zdejmij cały szczyt jedną serią bez przerywania combo, korzystając z zawijania między Królem a Asem.'
    },
    {
      id: 'pyramid_basics',
      num: 5,
      variantId: 'pyramid',
      short: '5. Piramida',
      title: 'Piramida: Parowanie do Sumy 13',
      accent: '#a78bfa',
      goalDesc: 'Zdejmij samodzielnego Króla (13), łącz odsłonięte pary kart na stole oraz dobieraj brakujące pary ze stosu.'
    },
    {
      id: 'infinite_basics',
      num: 6,
      variantId: 'infinite',
      short: '6. INFINITE',
      title: 'MECEPY INFINITE: Złote Karty i WILD',
      accent: '#f97316',
      goalDesc: 'Zgarnij Złote Karty, użyj Dzikiej Karty WILD przy braku dopasowania i oczyść całą falę treningową.'
    }
  ]);

  const LESSON_MAP = new Map(LESSONS.map((l) => [l.id, l]));

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function mkCard(suit, rank, faceUp = true, extra = {}) {
    const r = String(rank).toUpperCase();
    const isRed = suit === 'hearts' || suit === 'diamonds';
    return Object.assign({
      uid: `ac_${extra.tag || 'c'}_${suit}_${r}`,
      suit,
      rank: r,
      value: RANK_VALUES[r],
      color: isRed ? 'red' : 'black',
      faceUp: Boolean(faceUp),
      gold: false
    }, extra);
  }

  function mkSuitRunUp(suit, maxRank, tag = 'f') {
    const maxVal = RANK_VALUES[String(maxRank).toUpperCase()] || 1;
    const out = [];
    for (let i = 0; i < maxVal; i++) {
      out.push(mkCard(suit, RANKS_ORDER[i], true, { tag }));
    }
    return out;
  }

  // =========================================================================
  // 1. KONSTRUKTORY 6 ZAPROJEKTOWANYCH STOŁÓW TRENINGOWYCH
  // =========================================================================
  function buildKlondikeLesson() {
    // 14 kart na stole i w talii: ćwiczy Asa na pustą bazę, Króla na pustą kolumnę,
    // naprzemienne kolory (10 Kier na J Trefl), odkrywanie zakrytych kart i dobieranie.
    const foundations = [
      mkSuitRunUp('hearts', '8', 'kfh'),
      mkSuitRunUp('diamonds', '10', 'kfd'),
      mkSuitRunUp('clubs', '9', 'kfc'),
      [] // pusta baza pod Piki (As, 2, 3)
    ];

    const tableau = [
      [mkCard('spades', 'A', true, { tag: 'kt' })],
      [mkCard('spades', '2', false, { tag: 'kt' }), mkCard('diamonds', 'K', true, { tag: 'kt' })],
      [mkCard('hearts', '9', false, { tag: 'kt' }), mkCard('hearts', '10', true, { tag: 'kt' })],
      [mkCard('clubs', 'J', true, { tag: 'kt' })],
      [mkCard('spades', '3', false, { tag: 'kt' }), mkCard('clubs', '10', true, { tag: 'kt' })],
      [mkCard('diamonds', 'J', true, { tag: 'kt' })],
      [mkCard('diamonds', 'Q', true, { tag: 'kt' })]
    ];

    // Stock (dobierane od końca tablicy): J♥ -> Q♣ -> K♣ -> Q♥ -> K♥
    const stock = [
      mkCard('hearts', 'K', false, { tag: 'ks' }),
      mkCard('hearts', 'Q', false, { tag: 'ks' }),
      mkCard('clubs', 'K', false, { tag: 'ks' }),
      mkCard('clubs', 'Q', false, { tag: 'ks' }),
      mkCard('hearts', 'J', false, { tag: 'ks' })
    ];

    return {
      variant: 'klondike',
      option: 'draw1',
      drawCount: 1,
      seed: 101,
      score: 0,
      moves: 0,
      recycles: 0,
      stock,
      waste: [],
      foundations,
      tableau,
      won: false,
      academyStartCards: 15
    };
  }

  function buildFreeCellLesson() {
    // Pełna, legalna końcówka 52 kart: 36 na bazach (A..9), 16 na stole (10, J, Q, K).
    // Ćwiczy parkowanie w wolnej komórce, supermove [Q♥, J♠] oraz czyszczenie baz.
    const foundations = [
      mkSuitRunUp('hearts', '9', 'ffh'),
      mkSuitRunUp('diamonds', '9', 'ffd'),
      mkSuitRunUp('clubs', '9', 'ffc'),
      mkSuitRunUp('spades', '9', 'ffs')
    ];

    const tableau = [
      [mkCard('hearts', '10', true, { tag: 'ft' }), mkCard('spades', 'K', true, { tag: 'ft' })],
      [mkCard('spades', '10', true, { tag: 'ft' }), mkCard('hearts', 'Q', true, { tag: 'ft' }), mkCard('spades', 'J', true, { tag: 'ft' })],
      [mkCard('clubs', 'K', true, { tag: 'ft' })],
      [mkCard('diamonds', '10', true, { tag: 'ft' }), mkCard('clubs', 'Q', true, { tag: 'ft' })],
      [mkCard('clubs', '10', true, { tag: 'ft' }), mkCard('hearts', 'J', true, { tag: 'ft' })],
      [mkCard('diamonds', 'J', true, { tag: 'ft' }), mkCard('diamonds', 'Q', true, { tag: 'ft' })],
      [mkCard('diamonds', 'K', true, { tag: 'ft' }), mkCard('clubs', 'J', true, { tag: 'ft' })],
      [mkCard('hearts', 'K', true, { tag: 'ft' }), mkCard('spades', 'Q', true, { tag: 'ft' })]
    ];

    return {
      variant: 'freecell',
      option: 'classic',
      seed: 202,
      score: 0,
      moves: 0,
      freecells: [null, null, null, null],
      foundations,
      tableau,
      won: false,
      academyStartCards: 16
    };
  }

  function buildSpiderLesson() {
    // 7 ciągów już ukończonych — gracz składa 8. ciąg K♠..A♠ w 4 precyzyjnych ruchach.
    const tableau = [
      [
        mkCard('spades', 'K', true, { tag: 'sp' }),
        mkCard('spades', 'Q', true, { tag: 'sp' }),
        mkCard('spades', 'J', true, { tag: 'sp' }),
        mkCard('spades', '10', true, { tag: 'sp' }),
        mkCard('spades', '9', true, { tag: 'sp' })
      ],
      [
        mkCard('spades', '8', true, { tag: 'sp' }),
        mkCard('spades', '7', true, { tag: 'sp' }),
        mkCard('spades', '6', true, { tag: 'sp' })
      ],
      [
        mkCard('spades', '5', false, { tag: 'sp' }),
        mkCard('hearts', '4', true, { tag: 'sp' })
      ],
      [
        mkCard('spades', '4', true, { tag: 'sp' }),
        mkCard('spades', '3', true, { tag: 'sp' }),
        mkCard('spades', '2', true, { tag: 'sp' }),
        mkCard('spades', 'A', true, { tag: 'sp' })
      ],
      [],
      [
        mkCard('hearts', '6', true, { tag: 'sp' }),
        mkCard('hearts', '5', true, { tag: 'sp' })
      ],
      [], [], [], []
    ];

    return {
      variant: 'spider',
      option: 'suits2',
      suitCount: 2,
      seed: 303,
      score: 500,
      moves: 0,
      tableau,
      stock: [],
      completedSuits: ['spades', 'hearts', 'spades', 'hearts', 'spades', 'hearts', 'hearts'],
      won: false,
      academyStartCards: 13
    };
  }

  function buildTriPeaksLesson() {
    const base = window.SolitaireVariants.tripeaks.createInitialState('classic', 404);
    const activeMap = {
      18: ['hearts', 'K', true],
      19: ['clubs', 'A', true],
      20: ['diamonds', '2', true],
      21: ['spades', '4', true],
      9:  ['hearts', '3', false],
      10: ['clubs', '5', false],
      11: ['hearts', '6', false],
      3:  ['diamonds', '7', false],
      4:  ['spades', '8', false],
      0:  ['hearts', '9', false]
    };

    for (let i = 0; i < base.board.length; i++) {
      const slot = base.board[i];
      const spec = activeMap[i];
      if (spec) {
        slot.card = mkCard(spec[0], spec[1], spec[2], { tag: `tp${i}` });
        slot.removed = false;
        slot.free = spec[2];
      } else {
        slot.removed = true;
        slot.free = false;
      }
    }

    base.waste = [mkCard('spades', 'Q', true, { tag: 'tpw' })];
    base.stock = [
      mkCard('clubs', '8', false, { tag: 'tps1' }),
      mkCard('diamonds', '5', false, { tag: 'tps2' }),
      mkCard('spades', '3', false, { tag: 'tps3' }),
      mkCard('hearts', 'K', false, { tag: 'tps4' })
    ];
    base.peaksCleared = 2;
    base.score = 0;
    base.moves = 0;
    base.combo = 0;
    base.maxCombo = 0;
    base.won = false;
    base.academyStartCards = 10;
    return base;
  }

  function buildPyramidLesson() {
    const base = window.SolitaireVariants.pyramid.createInitialState('classic', 505);
    const activeMap = {
      0: ['hearts', '7'],
      1: ['clubs', '8'],
      2: ['spades', '5'],
      3: ['spades', 'J'],
      4: ['hearts', '2'],
      5: ['diamonds', '10'],
      6: ['spades', 'K'],
      7: ['hearts', 'Q'],
      8: ['diamonds', 'A'],
      9: ['clubs', '9']
    };

    for (let i = 0; i < base.board.length; i++) {
      const slot = base.board[i];
      const spec = activeMap[i];
      if (spec) {
        slot.card = mkCard(spec[0], spec[1], true, { tag: `py${i}` });
        slot.removed = false;
        slot.free = slot.row === 3;
      } else {
        slot.removed = true;
        slot.free = false;
      }
    }

    // Dobierane z końca: 4♦ (do 9♣), 3♣ (do 10♦), 6♠ (do 7♥)
    base.stock = [
      mkCard('spades', '6', false, { tag: 'pys1' }),
      mkCard('clubs', '3', false, { tag: 'pys2' }),
      mkCard('diamonds', '4', false, { tag: 'pys3' })
    ];
    base.waste = [];
    base.recycles = 0;
    base.clearedCount = 0;
    base.score = 0;
    base.moves = 0;
    base.won = false;
    base.academyStartCards = 10;
    return base;
  }

  function buildInfiniteLesson() {
    // 8-kartowa fala treningowa: uczy combo, Złotych Kart (+bonus) i Dzikiej Karty WILD!
    const defs = [
      { idx: 0, x: 3.0, row: 0, suit: 'diamonds', rank: '8',  gold: true,  free: false },
      { idx: 1, x: 5.0, row: 0, suit: 'spades',   rank: '4',  gold: true,  free: false },
      { idx: 2, x: 2.5, row: 1, suit: 'clubs',    rank: '7',  gold: false, free: false },
      { idx: 3, x: 4.0, row: 1, suit: 'hearts',   rank: '10', gold: false, free: false },
      { idx: 4, x: 5.5, row: 1, suit: 'diamonds', rank: '3',  gold: false, free: false },
      { idx: 5, x: 2.0, row: 2, suit: 'hearts',   rank: '6',  gold: false, free: true  },
      { idx: 6, x: 4.0, row: 2, suit: 'spades',   rank: '9',  gold: false, free: true  },
      { idx: 7, x: 6.0, row: 2, suit: 'clubs',    rank: '2',  gold: false, free: true  }
    ];

    const board = defs.map((d) => ({
      idx: d.idx,
      x: d.x,
      row: d.row,
      card: mkCard(d.suit, d.rank, d.free, { tag: `in${d.idx}`, gold: d.gold }),
      removed: false,
      free: d.free
    }));

    return {
      variant: 'infinite',
      option: 'standard',
      isTurbo: false,
      seed: 606,
      wave: 1,
      formationName: 'Fala Treningowa',
      score: 0,
      moves: 0,
      combo: 0,
      maxCombo: 0,
      goldCollected: 0,
      wildCharges: 1,
      wildArmed: false,
      board,
      waste: [mkCard('spades', '5', true, { tag: 'inw' })],
      stock: [
        mkCard('clubs', 'A', false, { tag: 'ins1' }),
        mkCard('hearts', '3', false, { tag: 'ins2' })
      ],
      won: false,
      academyStartCards: 8
    };
  }

  function createLessonState(lessonId) {
    const lesson = LESSON_MAP.get(lessonId) || LESSONS[0];
    let state;
    switch (lesson.id) {
      case 'freecell_basics': state = buildFreeCellLesson(); break;
      case 'spider_basics':   state = buildSpiderLesson(); break;
      case 'tripeaks_basics': state = buildTriPeaksLesson(); break;
      case 'pyramid_basics':  state = buildPyramidLesson(); break;
      case 'infinite_basics': state = buildInfiniteLesson(); break;
      case 'klondike_basics':
      default:                state = buildKlondikeLesson(); break;
    }
    return { lesson, variantId: lesson.variantId, state };
  }

  // =========================================================================
  // 2. SPRAWDZANIE POSTĘPU I UKOŃCZENIA LEKCJI
  // =========================================================================
  function isLessonComplete(lessonId, st) {
    if (!st) return false;
    if (st.won) return true;

    switch (lessonId) {
      case 'klondike_basics':
        return st.stock.length === 0 && st.waste.length === 0 && st.tableau.every((col) => col.length === 0);
      case 'freecell_basics':
        return st.freecells.every((c) => c === null) && st.tableau.every((col) => col.length === 0);
      case 'spider_basics':
        return st.completedSuits.length >= 8;
      case 'tripeaks_basics':
        return st.board.every((s) => s.removed);
      case 'pyramid_basics':
        return st.board.every((s) => s.removed);
      case 'infinite_basics':
        return st.wave >= 2;
      default:
        return Boolean(st.won);
    }
  }

  function calcLessonProgress(lessonId, st) {
    if (isLessonComplete(lessonId, st)) return 100;
    const total = st.academyStartCards || 10;
    let left = total;

    if (lessonId === 'klondike_basics') {
      left = st.stock.length + st.waste.length + st.tableau.reduce((s, col) => s + col.length, 0);
    } else if (lessonId === 'freecell_basics') {
      left = st.freecells.filter(Boolean).length + st.tableau.reduce((s, col) => s + col.length, 0);
    } else if (lessonId === 'spider_basics') {
      // Liczymy spójne pary Pików w kolumnach
      left = st.completedSuits.length >= 8 ? 0 : Math.max(1, 13 - Math.min(12, st.moves * 3));
    } else if (lessonId === 'tripeaks_basics' || lessonId === 'pyramid_basics' || lessonId === 'infinite_basics') {
      left = st.board.filter((s) => !s.removed).length;
    }

    return Math.max(0, Math.min(99, Math.round(((total - left) / Math.max(1, total)) * 100)));
  }

  function getNextLessonId(lessonId) {
    const idx = LESSONS.findIndex((l) => l.id === lessonId);
    if (idx < 0 || idx >= LESSONS.length - 1) return null;
    return LESSONS[idx + 1].id;
  }

  // =========================================================================
  // 3. MENTOR NA ŻYWO (KONTEKSTOWE WYJAŚNIENIA + REKOMENDACJA RUCHU)
  // =========================================================================
  function getMentorGuidance(lessonId, st, variantApi) {
    const lesson = LESSON_MAP.get(lessonId) || LESSONS[0];
    const done = isLessonComplete(lessonId, st);
    const progressPct = calcLessonProgress(lessonId, st);

    if (done) {
      const nextId = getNextLessonId(lessonId);
      const nextL = nextId ? LESSON_MAP.get(nextId) : null;
      return {
        done: true,
        progressPct: 100,
        stageLabel: `Lekcja ${lesson.num}/6 ukończona`,
        title: `Świetnie! Zaliczyłeś: ${lesson.title}`,
        explanation: nextL
          ? `Opanowałeś ten tryb — przejdź do kolejnej lekcji (${nextL.title}) albo wypróbuj pełną partię na ekranie wyboru.`
          : 'Ukończyłeś całą Akademię Pasjansa! Znasz już wszystkie 6 wariantów kolekcji i możesz śmiało bić rekordy.',
        hint: null,
        nextLesson: nextL
      };
    }

    // Dedykowane podpowiedzi dydaktyczne dla kluczowych momentów każdej lekcji
    let customTitle = null;
    let customExplain = null;
    let hint = null;

    if (lessonId === 'infinite_basics') {
      const active = st.waste[st.waste.length - 1];
      const freeCards = st.board.filter((s) => !s.removed && s.free);
      const hasNormal = active && freeCards.some((s) => {
        const d = Math.abs(s.card.value - active.value);
        return d === 1 || d === 12;
      });
      // Kiedy nie ma normalnego ruchu, ale gracz ma Dziką Kartę WILD -> podpowiedz użycie WILD zamiast losowego dobierania!
      if (!hasNormal && st.wildCharges > 0 && freeCards.length > 0) {
        const targetSlot = freeCards.find((s) => s.card.rank === '2') || freeCards[0];
        hint = {
          move: { type: 'pick', index: targetSlot.idx, useWild: true },
          fromUid: targetSlot.card.uid,
          toZone: 'waste',
          toCol: 0,
          label: 'Użyj Dzikiej Karty WILD, aby utrzymać serię combo!'
        };
        customTitle = st.wildArmed
          ? 'WILD aktywny — kliknij podświetloną kartę!'
          : 'Brak dopasowania ±1: użyj Dzikiej Karty WILD';
        customExplain = st.wildArmed
          ? 'Masz uzbrojoną Dziką Kartę WILD! Kliknij teraz podświetloną kartę (2 Trefl), aby zdjąć ją mimo braku dopasowania ±1 i zachować wysoki mnożnik combo.'
          : 'Na stosie leży 10 Kier, a odsłonięta karta to 2 Trefl. Zamiast dobierać z rezerwy (co zeruje serię combo), kliknij przycisk „Dzika Karta WILD” nad stołem, a potem podświetloną kartę — lub kliknij „Wykonaj za mnie”.';
      }
    }

    if (!hint && variantApi && typeof variantApi.getHint === 'function') {
      hint = variantApi.getHint(st, []);
    }

    // Dopasuj dydaktyczny tytuł i opis do wyznaczonego ruchu
    if (!customTitle && hint) {
      if (lessonId === 'klondike_basics') {
        if (hint.toZone === 'foundation') {
          customTitle = 'Odłóż kartę na stos bazowy (górny prawy róg)';
          customExplain = `${hint.label} Na stosach bazowych budujemy kolory rosnąco od Asa do Króla. Możesz przeciągnąć kartę lub po prostu ją kliknąć.`;
        } else if (hint.move.type === 'draw') {
          customTitle = 'Dobierz kartę ze stosu rezerwowego (lewy górny róg)';
          customExplain = 'Gdy na kolumnach roboczych brakuje potrzebnej karty, kliknij zakrytą talię po lewej, aby odsłonić kolejną kartę.';
        } else if (hint.toZone === 'tableau' && st.tableau[hint.toCol] && st.tableau[hint.toCol].length === 0) {
          customTitle = 'Przenieś Króla na pustą kolumnę';
          customExplain = `${hint.label} W Klondike na pustą kolumnę może wejść wyłącznie Król — dzięki temu odblokujesz zakrytą kartę pod spodem.`;
        } else {
          customTitle = 'Ułóż naprzemienne kolory (czerwona na czarną)';
          customExplain = `${hint.label} W kolumnach roboczych układamy karty malejąco i naprzemiennie kolorami, aby odsłonić zakryte karty.`;
        }
      } else if (lessonId === 'freecell_basics') {
        if (hint.toZone === 'freecell') {
          customTitle = 'Zaparkuj kartę w wolnej komórce (FREE)';
          customExplain = `${hint.label} Cztery komórki FREE po lewej służą jako tymczasowy parking — odłożenie blokującej karty uwalnia kartę pod spodem.`;
        } else if (hint.toZone === 'foundation') {
          customTitle = 'Wyślij uwolnioną kartę na bazę';
          customExplain = `${hint.label} Gdy tylko karta ma wolną drogę na stos bazowy, warto ją odłożyć — ułatwia to manewry na stole.`;
        } else {
          customTitle = 'Przenieś ułożony ciąg kart (Supermove)';
          customExplain = `${hint.label} W FreeCell wolne komórki i puste kolumny pozwalają przenosić całe ułożone naprzemiennie ciągi jednym ruchem.`;
        }
      } else if (lessonId === 'spider_basics') {
        customTitle = 'Buduj ciąg w jednym kolorze (Król → As)';
        customExplain = `${hint.label} W Pająku na karcie o 1 wyższej można położyć dowolny kolor, ale przesuwać cały stos naraz wolno tylko w jednym kolorze. Pełny ciąg K–A znika automatycznie!`;
      } else if (lessonId === 'tripeaks_basics') {
        if (hint.move.type === 'draw') {
          customTitle = 'Dobierz nową kartę z talii';
          customExplain = 'Żadna odkryta karta nie pasuje o ±1 do stosu — kliknij talię rezerwą na dole, aby zmienić kartę bazową.';
        } else {
          const slot = st.board[hint.move.index];
          const active = st.waste[st.waste.length - 1];
          const isWrap = slot && active && Math.abs(slot.card.value - active.value) === 12;
          customTitle = isWrap
            ? 'Zawijanie As ↔ Król — zdejmij kartę!'
            : 'Zdejmij kartę o ±1 i podbij combo';
          customExplain = isWrap
            ? `Na stosie jest ${active.rank}, a na stole ${slot.card.rank}. W TriPeaks As (1) i Król (13) łączą się ze sobą! Kliknij podświetloną kartę, aby utrzymać serię.`
            : `${hint.label} Każda kolejna karta zdjęta bez dobierania z talii zwiększa mnożnik punktów.`;
        }
      } else if (lessonId === 'pyramid_basics') {
        if (hint.move.type === 'draw') {
          customTitle = 'Dobierz kartę ze stosu do pary';
          customExplain = 'Na stole nie ma już pary sumującej się do 13. Kliknij zakrytą talię na dole, aby dobrać kartę, którą połączysz z kartą z piramidy.';
        } else if (!hint.move.b) {
          customTitle = 'Samodzielny Król (wartość = 13)';
          customExplain = `${hint.label} Król ma wartość 13, więc nie potrzebuje pary — jedno kliknięcie zdejmuje go z piramidy.`;
        } else {
          customTitle = 'Połącz dwie karty o sumie 13';
          customExplain = `${hint.label} Kliknij pierwszą podświetloną kartę (zaznaczy się), a potem drugą — obie znikną z piramidy (lub kliknij „Wykonaj za mnie”).`;
        }
      } else if (lessonId === 'infinite_basics') {
        const slot = hint.move.type === 'pick' ? st.board[hint.move.index] : null;
        if (slot && slot.card.gold) {
          customTitle = 'Zgarnij Złotą Kartę (+250 pkt i +1 zapas)!';
          customExplain = 'Podświetlona Złota Karta daje dużą premię punktową i dodaje dodatkową kartę do Twojej talii rezerwowej. Kliknij ją teraz!';
        } else {
          customTitle = 'Utrzymuj serię combo (mnożnik + rezerwa)';
          customExplain = `${hint.label} Co 5 kart w serii bez dobierania otrzymujesz +1 kartę do rezerwy, a mnożnik rośnie aż do x10.`;
        }
      }
    }

    return {
      done: false,
      progressPct,
      stageLabel: `Lekcja ${lesson.num}/6 · Postęp ${progressPct}%`,
      title: customTitle || lesson.title,
      explanation: customExplain || lesson.goalDesc,
      hint,
      nextLesson: null
    };
  }

  // =========================================================================
  // 4. INSPEKTOR KARTY PO NAJECHANIU (NA ŻYWO W PANELU MENTORA)
  // =========================================================================
  function inspectCard(variantId, card, zone) {
    if (!card) return '';
    if (!card.faceUp) {
      return 'Zakryta karta — odsłoni się automatycznie, gdy zdejmiesz karty leżące nad nią.';
    }
    const rName = RANK_NAMES_PL[card.rank] || card.rank;
    const sName = SUIT_NAMES_PL[card.suit] || card.suit;
    const val = RANK_VALUES[card.rank] || card.value || 0;

    if (variantId === 'pyramid') {
      if (val === 13) return `${rName} ${sName}: ma wartość 13 — schodzi z piramidy samodzielnie jednym kliknięciem.`;
      const need = 13 - val;
      const needRank = RANKS_ORDER[need - 1] || String(need);
      return `${rName} ${sName}: do zdjęcia w Piramidzie potrzebuje pary o wartości ${need} (${needRank}), aby suma wyniosła 13.`;
    }

    if (variantId === 'tripeaks' || variantId === 'infinite') {
      const prevR = RANKS_ORDER[(val + 11) % 13];
      const nextR = RANKS_ORDER[val % 13];
      const goldNote = card.gold ? ' To ZŁOTA KARTA (+250 pkt i +1 karta zapasu)!' : '';
      return `${rName} ${sName}: możesz ją zdjąć, gdy na stosie leży ${prevR} lub ${nextR} (±1 z zawijaniem As–Król).${goldNote}`;
    }

    if (variantId === 'spider') {
      const parentR = val < 13 ? RANKS_ORDER[val] : null;
      return parentR
        ? `${rName} ${sName}: można ją położyć na dowolną kartę ${parentR}, ale najlepiej na ${parentR} w tym samym kolorze, aby tworzyć przesuwalny ciąg.`
        : `${rName} ${sName}: najwyższa karta (Król) — od niej zaczyna się 13-kartowa sekwencja Król → As.`;
    }

    if (variantId === 'freecell') {
      const opp = card.color === 'red' ? 'czarnej' : 'czerwonej';
      const parentR = val < 13 ? RANKS_ORDER[val] : null;
      const loc = zone === 'freecell' ? ' (w wolnej komórce FREE)' : '';
      return parentR
        ? `${rName} ${sName}${loc}: na stole kładziesz ją na ${opp} karcie ${parentR}, a na bazie na poprzedniej karcie tego samego koloru.`
        : `${rName} ${sName}${loc}: Króla możesz położyć na pustą kolumnę lub zaparkować w wolnej komórce FREE.`;
    }

    // Klondike
    const opp = card.color === 'red' ? 'czarnej' : 'czerwonej';
    if (val === 1) return `${rName} ${sName}: As otwiera pusty stos bazowy w prawym górnym rogu stołu.`;
    if (val === 13) return `${rName} ${sName}: tylko Król (lub ciąg zaczynający się od Króla) może stanąć na pustej kolumnie roboczej.`;
    return `${rName} ${sName}: na kolumnie roboczej kładziesz ją na ${opp} karcie ${RANKS_ORDER[val]}, a na stosie bazowym na ${RANKS_ORDER[val - 2]} w tym samym kolorze.`;
  }

  function renderCapIcon() {
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 4 22 9 12 14 2 9" fill="currentColor" fill-opacity="0.18"/><path d="M6 11v5.2c0 1.4 2.7 2.8 6 2.8s6-1.4 6-2.8V11"/></svg>';
  }

  function renderMentorPanelHtml(guidance, inspectText, { lessonId, completedSet }) {
    if (!guidance) return '';
    const lessonTabs = LESSONS.map((l) => {
      const isDone = completedSet && completedSet.has(l.id);
      return `
        <button type="button" class="sol-ac-pill ${l.id === lessonId ? 'active' : ''} ${isDone ? 'is-done' : ''}" data-ac-lesson="${esc(l.id)}">
          <span>${esc(l.short)}</span>
          ${isDone ? '<strong style="color:#34d399;">OK</strong>' : ''}
        </button>
      `;
    }).join('');

    const rightButtons = guidance.done
      ? (guidance.nextLesson
          ? `<button type="button" class="mg-btn mg-btn-primary mg-btn-xs" data-ac-next="${esc(guidance.nextLesson.id)}">Następna: ${esc(guidance.nextLesson.short)}</button>`
          : `<button type="button" class="mg-btn mg-btn-primary mg-btn-xs" data-ac-finish="1">Wróć do wyboru 6 gier</button>`)
      : `
          <div class="mg-btn-row">
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-xs" id="btnSolAcFlash">Pokaż na stole</button>
            <button type="button" class="mg-btn mg-btn-primary mg-btn-xs" id="btnSolAcStep">Wykonaj za mnie</button>
          </div>
        `;

    return `
      <section class="sol-mentor-panel" aria-live="polite">
        <div class="sol-ac-bar">${lessonTabs}</div>
        <div class="sol-mentor-head">
          <div class="sol-mentor-title">
            ${renderCapIcon()}
            <span>${esc(guidance.title)}</span>
          </div>
          <span class="sol-seed-pill">${esc(guidance.stageLabel)}</span>
        </div>
        <div class="sol-mentor-body">${esc(guidance.explanation)}</div>
        <div class="sol-mentor-inspect" id="solMentorInspect">${esc(inspectText || 'Najedź na dowolną odkrytą kartę na stole, aby zobaczyć jej rolę i zasady dokładania.')}</div>
        <div class="sol-mentor-actions">
          <span style="font-size:0.72rem;color:#94a3b8;">Podświetlone karty pokazują zalecany ruch (możesz przeciągnąć kartę lub kliknąć ją raz).</span>
          ${rightButtons}
        </div>
      </section>
    `;
  }

  window.SolitaireAcademy = Object.freeze({
    LESSONS,
    LESSON_MAP,
    createLessonState,
    isLessonComplete,
    calcLessonProgress,
    getNextLessonId,
    getMentorGuidance,
    inspectCard,
    renderMentorPanelHtml
  });
})();
