/* ==========================================================================
   MECEPY GRY — Rejestr Gier Solo (gry-lista.js)
   Płaska struktura repozytorium: pliki gier (gra-*.js) leżą bezpośrednio
   w głównym katalogu obok index.html. Zero podfolderów, zero emoji.

   JAK DODAĆ NOWĄ GRĘ (2 KROKI):
   1. Wrzuć plik gry do głównego katalogu, np. "gra-sudoku.js".
      W środku pliku zarejestruj grę: GameEngine.register('sudoku', { ... }).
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
    strategiczne: {
      id: 'strategiczne',
      label: 'Strategiczne',
      short: 'Strategia',
      color: '#fbbf24',
      defaultArt: 'kolonia',
      desc: 'Rozbudowa kolonii, obrona twierdzy, zarządzanie zasobami i walka z adaptacyjnym AI.'
    },
    symulatory: {
      id: 'symulatory',
      label: 'Symulatory',
      short: 'Symulator',
      color: '#22c55e',
      defaultArt: 'kiosk',
      desc: 'Obsługa klientów, zarządzanie sklepem, finansami, zaopatrzeniem i codziennym ruchem.'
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
    },
    {
      id: '2048',
      nazwa: '2048 — Edycja Fuzji',
      opis: 'Akademia 2048 (3 lekcje), Klasyczny (3x3-6x6), Fibonacci, 2048 Hex (6 kierunków), Sześcian 3x3x3 (3 warstwy) oraz MECEPY FUZJA ze sklepem 10 gadżetów i pomocą AI.',
      kategoria: 'liczbowe',
      trudnosc: 2,
      czas: '3-15 min',
      ilustracja: '2048',
      kolor: '#a78bfa',
      plik: 'gra-2048.js',
      typ: 'module',
      rekordTryb: 'high',
      aktywna: true,
      tagi: ['liczby', 'kafelki', 'logika', 'fuzja', 'fibonacci', 'hex', 'szescian', '3d', 'gadzety', 'akademia', 'tutorial', 'combo', 'ai'],
      sterowanie: 'Tryby 2D: strzałki, WASD lub gest swipe na planszy. 2048 Hex (6 osi): Q/E/A/D/Z/C, przyciski kierunkowe lub swipe pod kątem. Sześcian 3x3x3: WASD/strzałki + Q/E (warstwy). Klawisze: H (Pomoc AI), Ctrl+Z (Cofnij).',
      zasady: [
        'Wybierz jeden z 6 trybów: Akademia 2048 (Narożnik, Wąż, Ratunek), Klasyczny (3x3 do 6x6), Fibonacci, 2048 Hex, Sześcian 3x3x3 lub MECEPY FUZJA.',
        'W trybie Klasycznym oraz po osiągnięciu celu w innych wariantach możesz grać dalej bez limitu (4096, 8192 i wyżej).',
        'W MECEPY FUZJA zbierasz kredyty za multi-fuzje i serie combo, uważasz na Lód oraz Przeciążenie i kupujesz 10 jednorazowych gadżetów w Sklepie.',
        'Przycisk Pomocy (klawisz H) analizuje planszę heurystycznie i wykonuje lub podświetla najlepszy kierunek; w pasku stołu możesz też zmienić paletę kolorów.'
      ]
    },
    {
      id: 'kolonia',
      nazwa: 'Średniowieczna Kolonia Króla',
      opis: 'Strategia 2D w czasie rzeczywistym: rozbudowa kolonii, kopanie przez mgłę odkrycia, fizyka chwytu i wyrywania bloków, kontrakty najemników, zapisy .json oraz adaptacyjne AI wrogów.',
      kategoria: 'strategiczne',
      trudnosc: 3,
      czas: '10-45 min',
      ilustracja: 'kolonia',
      kolor: '#fbbf24',
      plik: 'gra-kolonia.js',
      typ: 'module',
      rekordTryb: 'high',
      aktywna: true,
      tagi: ['strategia', 'kolonia', 'tower defense', 'obrona', 'zamek', 'sredniowiecze', 'podziemia', 'ekonomia', 'ai', 'najemnicy', 'fizyka', 'zapis', 'tutorial'],
      sterowanie: 'Kamera: WASD, strzałki lub przeciąganie PPM; zoom kółkiem myszy. Tryby UI: 1 (Budowanie), 2 (Interakcje z ludźmi), 3 (Walka i Najemnicy). Klawisz R obraca konstrukcje. LPM buduje, kopie prostokątem albo chwyta i wyrywa obiekty/mieszkańców.',
      zasady: [
        'Tron Króla stoi na stałe po lewej stronie, a wielotorowe fale najeźdźców (niszczyciele, drabiniarze, podkopywacze, pływacy i tarany) nacierają ze wschodu.',
        'Dbaj o żywność, łóżka i stanowiska pracy w czasie rzeczywistym oraz kop szyby pod ziemią, by rozpraszać mgłę odkrycia i wydobywać rudy.',
        'Podczas aktywnej fali budowanie i przebudowa są zablokowane — w kryzysie wzywaj najemników na czasowe kontrakty, a po wygranej fali użyj przycisku Napraw wszystko.',
        'Wrogowie stopniowo uczą się Twojej obrony w ramach jednej rozgrywki (nowa gra zeruje pamięć AI). Stan kolonii możesz eksportować i wczytywać z pliku .json.'
      ]
    },
    {
      id: 'kiosk',
      nazwa: 'Kiosk Mecepy — Symulator Kiosku',
      opis: 'Panoramiczny symulator 2D współczesnego kiosku w klimacie PRL: 36 produktów (prasa, lodówka, małpki, tytoń, e-pety, zdrapki), kontrola wieku 18+, banknoty Banku Mecepy z fałszywkami, kasa z numpadem i dynamiczna renoma.',
      kategoria: 'symulatory',
      trudnosc: 2,
      czas: '5-30 min',
      ilustracja: 'kiosk',
      kolor: '#22c55e',
      plik: 'gra-kiosk.js',
      typ: 'module',
      rekordTryb: 'high',
      aktywna: true,
      tagi: ['symulator', 'kiosk', 'sklep', 'prl', 'kasa', 'pieniadze', 'bank mecepy', '18+', 'dowod', 'falszywki', 'terminal', 'paczki', 'zdrapki', 'hurtownia'],
      sterowanie: 'Mysz: przeciągaj towary, paczki i terminal (Drag & Drop z auto-obrotem przy krawędziach). Kamera: A/D lub strzałki, szybkie strefy Q (Prasa), W (Okienko), E (Lodówka). Kasa i terminal: Numpad + Enter. Klawisz I (Dowód 18+), M (Radio PRL), Esc (Opcje).',
      zasady: [
        'Przeciągaj zamówione towary z 3 skrzydeł kiosku na stalową tackę, nabijaj kwotę na kasie lub terminalu (działa Numpad + Enter) i wydawaj resztę w pełnej walucie Banku Mecepy.',
        'Przy produktach 18+ kliknij „Poproś o dowód” (klawisz I) i porównaj datę urodzenia z zegarem LED — sprzedaż nieletniemu daje +35% ceny, ale obniża renomę i grozi mandatem.',
        'Sprawdzaj podejrzane banknoty pod lupą (literówki w nazwie Banku Mecepy, podrobiony król, zły kolor, brak paska) oraz wydawaj Paczki w Kiosku po 4-cyfrowym kodzie.',
        'Dbaj o dynamiczną Renomę, zamawiaj kartony w Zeszycie Hurtowni, rozkładaj towar na półki i kupuj licencje oraz sprzęt (skaner kodów, ekspres, szyld LED).'
      ]
    }

    /* === GOTOWE SZABLONY POD KOLEJNE GRY (odkomentuj po dodaniu pliku gra-*.js) ===
    ,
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
