/* ==========================================================================
   MECEPY GRY — Rejestr Gier Solo (gry-lista.js)
   Płaska struktura repozytorium: pliki gier (gra-*.js) leżą bezpośrednio
   w głównym katalogu obok index.html. Zero podfolderów, zero emoji.

   JAK DODAĆ NOWĄ GRĘ (2 KROKI):
   1. Wrzuć plik gry do głównego katalogu, np. "gra-2048.js".
      W środku pliku zarejestruj grę: GameEngine.register('2048', { ... }).
   2. Dodaj (lub odkomentuj) wpis w tablicy window.GRY_LISTA poniżej.

   UWAGA: Końcowy kafelek "Kolejna gra w przygotowaniu" generuje się
   automatycznie w app.js — nie trzeba go dodawać ręcznie do tej listy.
   ========================================================================== */
(function () {
  'use strict';

  const GRY_KATEGORIE = Object.freeze({
    karciane: {
      id: 'karciane',
      label: 'Karciane',
      short: 'Karty',
      color: '#fb7185',
      defaultArt: 'solitaire',
      desc: 'Pasjanse, układanki taliowe i klasyczne gry karciane solo.'
    },
    logiczne: {
      id: 'logiczne',
      label: 'Logiczne',
      short: 'Logika',
      color: '#38bdf8',
      defaultArt: 'minesweeper',
      desc: 'Siatki dedukcyjne, Saper, Memory i zagadki bez presji losowości.'
    },
    planszowe: {
      id: 'planszowe',
      label: 'Planszowe',
      short: 'Plansza',
      color: '#34d399',
      defaultArt: 'planszowe',
      desc: 'Klasyki stołowe i strategiczne warianty jednoosobowe.'
    },
    arcade: {
      id: 'arcade',
      label: 'Arcade',
      short: 'Arcade',
      color: '#f97316',
      defaultArt: 'snake',
      desc: 'Szybkie gry zręcznościowe na refleks z obsługą klawiatury i D-Pada.'
    },
    liczbowe: {
      id: 'liczbowe',
      label: 'Liczbowe i Słowne',
      short: 'Liczby',
      color: '#a78bfa',
      defaultArt: '2048',
      desc: 'Łamigłówki liczbowe, 2048, Sudoku oraz gry słowne.'
    }
  });

  const GRY_TRUDNOSC = Object.freeze({
    1: { level: 1, label: 'Relaks',   color: '#34d399' },
    2: { level: 2, label: 'Średni',   color: '#fbbf24' },
    3: { level: 3, label: 'Wyzwanie', color: '#f43f5e' }
  });

  const GRY_LISTA = [
    {
      id: 'pasjans',
      nazwa: 'Pasjans — Kolekcja 6 w 1',
      opis: 'Akademia Pasjansa (6 lekcji na żywo), Klondike (1/3 karty), Pająk (1/2/4 kolory), FreeCell, TriPeaks, Piramida oraz MECEPY INFINITE z pomocą AI i Rozdaniem Dnia.',
      kategoria: 'karciane',
      trudnosc: 2,
      czas: '3-15 min',
      ilustracja: 'solitaire',
      kolor: '#fb7185',
      plik: 'gra-pasjans.js',
      typ: 'module',
      rekordTryb: 'high',
      aktywna: true,
      tagi: ['karty', 'solitaire', 'akademia', 'tutorial', 'nauka', 'klondike', 'pajak', 'spider', 'freecell', 'tripeaks', 'piramida', 'infinite', 'klasyk', 'talia'],
      sterowanie: 'Przeciągaj karty lub całe stosy (Drag & Drop) albo kliknij kartę, aby automatycznie przeniosła się na najlepsze miejsce. Klawisz H uruchamia Pomoc AI (auto-ruch), Ctrl+Z cofa ruch. W Akademii najechanie na kartę wyjaśnia jej rolę.',
      zasady: [
        'Skorzystaj z Akademii Pasjansa (6 interaktywnych lekcji na żywo), w której panel mentora pod stołem tłumaczy każdy krok dla Klondike, FreeCell, Pająka, TriPeaks, Piramidy i MECEPY INFINITE.',
        'Przed rozpoczęciem gry wybierz jeden z 6 wariantów oraz tryb klasyczny lub Rozdanie Dnia (Seed).',
        'Przycisk Pomocy (ikona żarówki lub klawisz H) automatycznie przenosi najlepszą kartę na docelowe pole; w pasku stołu możesz przełączyć go na samo podświetlenie.',
        'W MECEPY INFINITE zdejmuj karty o +/-1 od stosu, poluj na Złote Karty, ładuj Dziką Kartę WILD i przechodź nieskończone fale z rosnącym mnożnikiem.'
      ]
    },
    {
      id: 'saper',
      nazwa: 'Saper — Edycja Taktyczna',
      opis: 'Tutorial (Akademia), Klasyczny (+Własny), Czysta Logika (No-Guess), Saper Hex, Kostka 3D (6 kolorowych ścianek) oraz MECEPY SEKTOR ze sklepem 12 gadżetów.',
      kategoria: 'logiczne',
      trudnosc: 2,
      czas: '2-15 min',
      ilustracja: 'minesweeper',
      kolor: '#38bdf8',
      plik: 'gra-saper.js',
      typ: 'module',
      rekordTryb: 'high',
      aktywna: true,
      tagi: ['miny', 'siatka', 'dedukcja', 'klasyk', 'noguess', 'hex', 'kostka', '3d', 'szescian', 'sektor', 'gadzety', 'tutorial', 'akademia'],
      sterowanie: 'PC: lewy klik odkrywa, prawy stawia flagę, klik na odkrytej liczbie wykonuje Chording. Kostka 3D: WASD lub strzałki obracają ścianki. Telefon: przełącznik Odkryj / Flaga lub długie przytrzymanie. Klawisze: F (Flaga), H (Pomoc AI), Ctrl+Z (Cofnij).',
      zasady: [
        'Wybierz jeden z 6 trybów: Tutorial (Akademia Sapera), Klasyczny (+konfigurator Własny), Czysta Logika (No-Guess), Saper Hex, Kostka 3D lub MECEPY SEKTOR.',
        'Pierwszy ruch zawsze otwiera bezpieczną strefę. Liczba na polu pokazuje sumę min u sąsiadów (w Kostce 3D również za krawędzią na sąsiedniej ściance).',
        'W MECEPY SEKTOR zdobywasz punkty za odkrywanie czystego terenu i kupujesz za nie 12 jednorazowych gadżetów taktycznych w Sklepie.',
        'Pełną ściągawkę ze wzorców logicznych (1-1, 1-2-1, 1-2-2-1) oraz opisy wszystkich 12 gadżetów znajdziesz pod przyciskiem Instrukcja.'
      ]
    }

    /* === GOTOWE SZABLONY POD KOLEJNE GRY (odkomentuj po dodaniu pliku gra-*.js) ===
    ,
    {
      id: '2048',
      nazwa: '2048',
      opis: 'Przesuwaj kafelki na planszy 4x4 i łącz identyczne potęgi dwójki aż do osiągnięcia 2048.',
      kategoria: 'liczbowe',
      trudnosc: 2,
      czas: '4-10 min',
      ilustracja: '2048',
      kolor: '#a78bfa',
      plik: 'gra-2048.js',
      typ: 'module',
      rekordTryb: 'high',
      aktywna: true,
      tagi: ['liczby', 'kafelki', 'logika', 'combo'],
      sterowanie: 'Strzałki lub WSAD na PC, przesunięcie palcem (swipe) albo D-Pad na telefonie.',
      zasady: [
        'Każdy ruch przesuwa wszystkie kafelki na planszy w wybranym kierunku.',
        'Dwa stykające się kafelki o tej samej wartości łączą się w jeden o podwojonej liczbie.',
        'Po każdym ruchu na losowym pustym polu pojawia się nowy kafelek 2 lub 4.',
        'Gra kończy się, gdy plansza jest pełna i nie da się wykonać żadnego połączenia.'
      ]
    },
    {
      id: 'sudoku',
      nazwa: 'Sudoku',
      opis: 'Uzupełnij planszę 9x9 cyframi od 1 do 9 bez powtórzeń w wierszach, kolumnach i blokach.',
      kategoria: 'liczbowe',
      trudnosc: 3,
      czas: '8-20 min',
      ilustracja: 'sudoku',
      kolor: '#38bdf8',
      plik: 'gra-sudoku.js',
      typ: 'module',
      rekordTryb: 'time',
      aktywna: true,
      tagi: ['cyfry', 'siatka', 'logika', 'relaks'],
      sterowanie: 'Kliknij pole i wybierz cyfrę 1-9 z klawiatury lub panelu. Klawisz N przełącza tryb notatek.',
      zasady: [
        'W każdym wierszu, każdej kolumnie i każdym kwadracie 3x3 cyfry 1-9 mogą wystąpić tylko raz.',
        'Korzystaj z trybu notatek, aby zapisywać kandydatów w trudniejszych polach.',
        'Wypełnienie całej planszy bez błędów kończy partię zwycięstwem.'
      ]
    },
    {
      id: 'snake',
      nazwa: 'Snake Neon',
      opis: 'Zbieraj punkty na siatce, rośnij z każdym ruchem i unikaj zderzenia ze ścianą lub ogonem.',
      kategoria: 'arcade',
      trudnosc: 1,
      czas: '1-5 min',
      ilustracja: 'snake',
      kolor: '#f97316',
      plik: 'gra-snake.js',
      typ: 'module',
      rekordTryb: 'high',
      aktywna: true,
      tagi: ['wąż', 'refleks', 'zręcznościowa', 'retro'],
      sterowanie: 'Strzałki / WSAD, gesty swipe na planszy lub ekranowy D-Pad.',
      zasady: [
        'Kieruj wężem tak, aby zbierać pojawiające się na planszy punkty.',
        'Każdy zdobyty punkt wydłuża ogon i lekko przyspiesza tempo gry.',
        'Uderzenie w krawędź planszy lub własne ciało kończy rozgrywkę.'
      ]
    },
    {
      id: 'memory',
      nazwa: 'Memory Wektorowe',
      opis: 'Odkrywaj pary identycznych symboli wektorowych w jak najmniejszej liczbie ruchów.',
      kategoria: 'logiczne',
      trudnosc: 1,
      czas: '2-4 min',
      ilustracja: 'memory',
      kolor: '#34d399',
      plik: 'gra-memory.js',
      typ: 'module',
      rekordTryb: 'low',
      aktywna: true,
      tagi: ['pamięć', 'pary', 'relaks', 'kafelki'],
      sterowanie: 'Klikaj lub dotykaj zakryte kafelki, aby odsłaniać pary symboli.',
      zasady: [
        'W jednej turze odsłaniasz dwa wybrane kafelki.',
        'Jeśli symbole są identyczne, para zostaje odkryta na stałe i naliczane jest combo.',
        'Odsłoń całą planszę w jak najmniejszej liczbie ruchów, aby pobić rekord.'
      ]
    }
    */
  ];

  window.GRY_KATEGORIE = GRY_KATEGORIE;
  window.GRY_TRUDNOSC = GRY_TRUDNOSC;
  window.GRY_LISTA = GRY_LISTA;
})();
