/* ==========================================================================
   MECEPY GRY — Rejestr Gier Solo (gry-lista.js)
   Płaska struktura repozytorium: pliki gier (gra-*.js) leżą bezpośrednio
   w głównym katalogu obok index.html. Zero podfolderów, zero emoji.

   JAK DODAĆ NOWĄ GRĘ (2 KROKI):
   1. Wrzuć plik gry do głównego katalogu, np. "gra-pasjans.js".
      W środku pliku zarejestruj grę: GameEngine.register('pasjans', { ... }).
   2. Dodaj jeden obiekt do tablicy window.GRY_LISTA poniżej.

   POLA WPISU W window.GRY_LISTA:
   - id          : unikalny klucz (musi być taki sam jak w GameEngine.register)
   - nazwa       : wyświetlana nazwa gry na kartridżu i na Scenie Gry
   - opis        : krótki opis (1-2 zdania) na karcie w Bibliotece
   - kategoria   : 'karciane' | 'logiczne' | 'planszowe' | 'arcade' | 'liczbowe'
   - trudnosc    : 1 (Relaks) | 2 (Średni) | 3 (Wyzwanie)
   - czas        : szacowany czas jednej partii (np. '3-8 min')
   - ilustracja  : klucz okładki SVG z art-svg.js:
                   'solitaire' | 'minesweeper' | '2048' | 'sudoku' | 'snake' |
                   'tetris' | 'memory' | 'planszowe' | 'word' | 'karciane' |
                   'logiczne' | 'arcade' | 'liczbowe'
   - kolor       : opcjonalny akcent HEX kartridża (domyślnie kolor kategorii)
   - plik        : nazwa pliku gry w głównym katalogu, np. 'gra-pasjans.js'
   - typ         : 'module' (domyślnie, ładowany w Scenie Gry) lub 'link'
   - link        : wymagany tylko gdy typ === 'link'
   - rekordTryb  : 'high' (najwyższy wynik) | 'low' (najmniej ruchów) | 'time' (najlepszy czas)
   - aktywna     : true (gotowa do gry) | false (zapowiedź "W przygotowaniu")
   - tagi        : tablica słów kluczowych do wyszukiwarki
   - sterowanie  : krótki opis sterowania (PC i telefon) do okna Zasad
   - zasady      : tablica krótkich punktów z regułami gry do okna Zasad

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

  // Główna tablica gier (otwarta na kolejne wpisy — odkomentuj szablon po dodaniu pliku gra-*.js)
  const GRY_LISTA = [
    /*
    {
      id: 'pasjans',
      nazwa: 'Pasjans Klondike',
      opis: 'Klasyczne układanie talii 52 kart na czterech stosach bazowych od Asa do Króla.',
      kategoria: 'karciane',
      trudnosc: 2,
      czas: '5-12 min',
      ilustracja: 'solitaire',
      kolor: '#fb7185',
      plik: 'gra-pasjans.js',
      typ: 'module',
      rekordTryb: 'high',
      aktywna: true,
      tagi: ['karty', 'solitaire', 'klondike', 'talia', 'klasyk'],
      sterowanie: 'Kliknij lub przeciągnij kartę (podwójne kliknięcie przenosi kartę na stos bazowy).',
      zasady: [
        'Ułóż wszystkie 52 karty na 4 stosach bazowych według koloru, rosnąco od Asa do Króla.',
        'W 7 kolumnach roboczych układaj karty malejąco, naprzemiennie kolorami (czerwona na czarną).',
        'Na pustą kolumnę roboczą można położyć wyłącznie Króla lub sekwencję zaczynającą się od Króla.',
        'Dobieraj kolejne karty ze stosu rezerwowego, gdy skończą się ruchy na stole.'
      ]
    },
    {
      id: 'saper',
      nazwa: 'Saper',
      opis: 'Odkryj wszystkie bezpieczne pola na planszy i oznacz ukryte miny na podstawie liczb.',
      kategoria: 'logiczne',
      trudnosc: 2,
      czas: '2-8 min',
      ilustracja: 'minesweeper',
      kolor: '#38bdf8',
      plik: 'gra-saper.js',
      typ: 'module',
      rekordTryb: 'time',
      aktywna: true,
      tagi: ['miny', 'siatka', 'dedukcja', 'klasyk', 'czas'],
      sterowanie: 'Lewy klik odkrywa pole. Prawy klik lub przytrzymanie palcem na telefonie stawia flagę.',
      zasady: [
        'Pierwszy ruch na planszy jest zawsze bezpieczny.',
        'Liczba na odkrytym polu informuje, ile min znajduje się na 8 sąsiadujących polach.',
        'Oznacz podejrzane pola flagami, aby uniknąć przypadkowego kliknięcia.',
        'Wygrywasz po odkryciu wszystkich pól, na których nie ma min.'
      ]
    },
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
