# MECEPY GRY — Platforma Gier Solo

Przeglądarkowa konsola jednoosobowych gier logicznych i karcianych stworzona w czystym JavaScript (Vanilla JS), HTML5 i CSS3. Całość działa bez zewnętrznych frameworków, w 100% na grafice wektorowej SVG (zero emoji) i z płaską strukturą plików.

Wersja na żywo: [mecepy.github.io/Gry/](https://mecepy.github.io/Gry/)

## Aktywne gry (3 rozbudowane moduły)

### 1. Pasjans — Kolekcja 6 w 1 + Akademia

Kompletny zestaw pasjansów z obsługą Drag & Drop, szybkiego klikania, deterministycznych rozdań (Seed / Rozdanie Dnia), 4 motywów sukna oraz Doradcy AI (`H` — tryb Auto-ruch lub Podświetlenie):

* **Akademia Pasjansa (6 lekcji na żywo):** specjalnie zaprojektowane stoły treningowe dla każdego z 6 wariantów, panel mentora tłumaczący każdy ruch, live-inspektor kart po najechaniu oraz opcjonalna ochrona lekcji.
* **Klondike:** tryb dobierania 1 lub 3 kart, kaskadowe Auto-Ukończenie.
* **Pająk (Spider):** 1, 2 lub 4 kolory (104 karty, 10 kolumn).
* **FreeCell:** 52 odkryte karty, 4 wolne komórki, automatyczne *supermoves* i Auto-Ukończenie.
* **TriPeaks:** 3 szczyty, zawijanie As–Król, serie combo i doradca DFS.
* **Piramida:** 7 rzędów, parowanie do sumy 13 (Król schodzi jednym kliknięciem).
* **MECEPY INFINITE (tryb autorski):** nieskończone fale o 5 rotujących formacjach, Złote Karty, rosnący mnożnik combo (do x10) i Dzika Karta `WILD`.

### 2. Saper — Edycja Taktyczna

Rozbudowany Saper z bezpiecznym otwarciem, Chordingiem, pomiarem turniejowym `3BV` i `3BV/s`, przełącznikiem mobilnym `Odkryj / Flaga` (`F`) oraz wbudowanym solverem AI (`H`):

* **Tutorial (Akademia Sapera):** 3 interaktywne etapy (*Podstawy*, *Wzorce 1-1 / 1-2-1 / 1-2-2-1*, *Egzamin*) z panelem mentora i inspektorem cyfr na żywo.
* **Klasyczny (+Własny):** poziomy `9x9`, `16x16`, `30x16` oraz konfigurator własnych wymiarów i liczby min.
* **Czysta Logika (No-Guess):** plansze weryfikowane przez solver — 100% dedukcji, zero zgadywania 50/50.
* **Saper Hex:** siatka sześciokątna SVG (6 sąsiadów zamiast 8).
* **Kostka 3D (Sześcian):** 6 kolorowych ścianek (`3x3`, `4x4`, `5x5`) z prawdziwą topologią 3D (przechodzenie liczb, flag i kaskad przez krawędzie), obracaną mini-kostką CSS 3D i sterowaniem `WASD` / strzałkami.
* **MECEPY SEKTOR (tryb autorski):** nieskończone sektory na 4 poziomach trudności (*Zwiadowca*, *Taktyk*, *Saper Bojowy*, *Mistrz Sektora*), portfel punktów za czyste tereny, Ogniwa Energii, Wzmocnione Miny (`x2`) oraz **Sklep 12 jednorazowych gadżetów** (*Skaner 3x3*, *Wykrywacz Min*, *Tarcza Reaktywna*, *Saper-Dron*, *Kleszcze*, *Sonar 5x5*, *Kotwica Czasu*, *Overclock x2*, *Bezpieczny Skok*, *Magnes Flag*, *Flara Terenu*, *Ładunek EMP*).

### 3. 2048 — Edycja Fuzji

Nowoczesna edycja 2048 z płynną animacją przesuwu kafelków, 4 paletami kolorów (*Neon Cyber*, *Bursztyn Klasyk*, *Termowizja*, *Monochrom Taktyczny*), heurystycznym Doradcą AI (`H`), obsługą gestów `swipe`, Seedem i Planszą Dnia:

* **Akademia 2048 (3 lekcje na żywo):** interaktywny trening strategii mistrzowskiej (*Zasada Narożnika*, *Łańcuch Węża*, *Ratunek narożnika*) ze wskaźnikiem zdrowia planszy, ochroną rogu i panelem mentora.
* **Klasyczny:** plansze `3x3`, `4x4`, `5x5` oraz `6x6` z możliwością dalszej gry po osiągnięciu celu (`4096`, `8192` i wyżej).
* **Fibonacci:** łączenie sąsiednich liczb ciągu Fibonacciego (`1+1=2`, `1+2=3`, `2+3=5`...) na planszach `4x4` i `5x5`.
* **2048 Hex (6 kierunków):** siatka sześciokątna SVG (`19` lub `37` pól) ze sterowaniem `Q/E/A/D/Z/C`, przyciskami osiowymi i 6-kierunkowym `swipe`.
* **Sześcian 3x3x3 (3 warstwy):** 27 pól na warstwach *Góra / Środek / Dół* z przesuwem na płaszczyźnie (`WASD` / strzałki) oraz między warstwami (`Q / E`).
* **MECEPY FUZJA (tryb autorski):** 4 poziomy trudności (*Stabilny*, *Standard*, *Przeciążenie*, *Osobliwość*), kafelki specjalne (*Złote x2*, *Lód*, *Przeciążenie*, *Blok Gruzu*, *WILD*), ekonomia kredytów za multi-fuzje i combo oraz **Sklep 10 jednorazowych gadżetów** (*Młot*, *Zamiana*, *Podwojenie x2*, *Odkurzacz 2/4*, *Sortownik Węża*, *Staza Spawnu*, *Joker WILD*, *Impuls Cieplny*, *Rozdzielacz*, *Cofnięcie 3*).

## Funkcje platformy

* **Zero zależności:** czysty HTML/CSS/JS, natychmiastowe ładowanie na GitHub Pages oraz lokalnie.
* **100% SVG i brak emoji:** wszystkie ikony, karty, plansze Hex i miniatury są generowane wektorowo.
* **Auto-zapis i eksport:** automatyczne zapisywanie przerwanych partii, rekordów i statystyk w `localStorage` z możliwością eksportu/importu JSON.
* **Syntezator dźwięku (Web Audio API):** proceduralne efekty dźwiękowe bez plików MP3/WAV.
* **Synchronizacja motywów:** pełna zgodność z systemem motywów strony głównej (`../motywy.js` i `../motywy.css`).
* **Responsywność PC + Mobile:** dedykowany układ narzędzi, obsługa gestów dotykowych, `long-press` oraz opcjonalny ekranowy D-Pad.

## Struktura plików (20 plików, płaska struktura)

Wszystkie pliki znajdują się bezpośrednio w głównym katalogu repozytorium (bez podfolderów):

### Rdzeń platformy (9 plików)

* `index.html` — szkielet konsoli, HUD, nawigacja mobilna i ładowanie modułów.
* `style.css` — arkusz stylów konsoli, kartridży, przycisków narzędziowych i motywów.
* `art-svg.js` — generator wektorowych grafik, kart do gry i miniatur.
* `sound.js` — proceduralny syntezator efektów dźwiękowych (Web Audio API).
* `engine.js` — uniwersalny silnik gier (`GameEngine`), timer, historia `Undo`, zapis sesji i efekty Canvas.
* `gry-lista.js` — rejestr aktywnych gier, kategorii i poziomów trudności.
* `app.js` — logika biblioteki, wyszukiwarki, filtrów, ruletki i statystyk.
* `README.md` — dokumentacja projektu.
* `LICENSE` — licencja repozytorium.

### Moduł Pasjansa (5 plików)

* `gra-pasjans.js` — główny kontroler rejestrowany w `GameEngine.register('pasjans', ...)`.
* `gra-pasjans-silnik.js` — style stołu, ekran wyboru, Drag & Drop, animacje lotu i Fontanna Kart.
* `gra-pasjans-klasyki.js` — logika i Doradca AI dla Klondike oraz FreeCell.
* `gra-pasjans-warianty.js` — logika i Doradca AI dla Pająka, TriPeaks, Piramidy i MECEPY INFINITE.
* `gra-pasjans-akademia.js` — 6 interaktywnych lekcji, panel mentora i live-inspektor kart.

### Moduł Sapera (3 pliki)

* `gra-saper.js` — główny kontroler rejestrowany w `GameEngine.register('saper', ...)`.
* `gra-saper-silnik.js` — style plansz (kwadrat, Hex, Kostka 3D), sklep 12 gadżetów, ekran wyboru i Instrukcja.
* `gra-saper-logika.js` — topologie 2D/Hex/3D, solver No-Guess, `3BV`, Akademia Sapera i ekonomia MECEPY SEKTOR.

### Moduł 2048 (3 pliki)

* `gra-2048.js` — główny kontroler rejestrowany w `GameEngine.register('2048', ...)`.
* `gra-2048-silnik.js` — style plansz (2D, Hex, 3x3x3), 4 palety kolorów, sklep 10 gadżetów, ekran wyboru i Instrukcja.
* `gra-2048-logika.js` — geometrie 2D/Hex/3x3x3, zasady Fibonacciego, Akademia 2048, Doradca AI i ekonomia MECEPY FUZJA.

## Jak dodać kolejną grę (2 kroki)

1. Utwórz plik modułu w głównym katalogu (np. `gra-sudoku.js`) i zarejestruj go w silniku: `GameEngine.register('sudoku', { mount(ctx, savedData) { ... } })`.
2. Dodaj lub odkomentuj wpis w tablicy `window.GRY_LISTA` w pliku `gry-lista.js`.

© 2026 Mecepy. Wszelkie prawa zastrzeżone.
