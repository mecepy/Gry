# MECEPY GRY — Konsola Gier Solo (GameEngine v2.0)

Autorska przeglądarkowa konsola gier jednoosobowych działająca w pełni po stronie klienta — bez bundlerów, frameworków i zewnętrznych zależności. Projekt korzysta w 100% z grafiki wektorowej SVG i Canvas 2D HD, syntezatora dźwięku Web Audio API oraz modułowego silnika **`GameEngine v2.0`**. Działa zarówno na **GitHub Pages**, jak i lokalnie bezpośrednio przez protokół `file://`.

---

## Najważniejsze funkcje konsoli

* **Biblioteka kartridży:** dynamiczne ładowanie plików `gra-*.js`, filtrowanie po gatunku (w tym *Strategiczne* i *Symulatory*), trudności i tagach, sortowanie, widok standardowy/zwarty, lista Ulubionych oraz **Ruletka** losująca kartridż.
* **Zapis i wznawianie partii:** automatyczny zapis postępu w `localStorage` (`mecepy_gry_data_v1`), pasek wznawiania przerwanych sesji oraz pełny eksport i import kopii zapasowej w formacie `.json`.
* **System 28 Rang Globalnych (`rangi.js`):** drabinka wzorowana na systemach turniejowych — 9 dywizji po 3 podrangi (`Brąz I–III`, `Srebro I–III`, `Złoto I–III`, `Platyna I–III`, `Szmaragd I–III`, `Diament I–III`, `Mistrz I–III`, `Arcymistrz I–III`, `Obsydian I–III`) oraz ranga finałowa **MECEPY GLOBAL** (`25 000 PR`). Anty-exploitowy kalkulator PR oparty na aktywnym czasie gry i premii wielogrowości.
* **System 124 Odznak (`odznaki.js`):** 74 osiągnięcia uniwersalne (działające automatycznie z każdą nowo dodaną grą) oraz 50 dedykowanych dla 5 kartridży (po 10 na grę). Podział na **34 odznaki jawne** (z paskami postępu) i **90 tajnych osiągnięć**, ukrytych do momentu odblokowania.
* **Syntezator Web Audio API (`sound.js`):** proceduralne efekty dźwiękowe dla kart, plansz, combo, flag, wygranych, awansów i interfejsu z regulacją głośności i testerem w diagnostyce.
* **Deep Theme Bridge (`../motywy.js`):** automatyczna synchronizacja motywów sezonowych ze stroną główną MECEPY, skrypt `pre-paint` zapobiegający mignięciu motywu oraz ukryty selektor motywów (hasło `motyw` na klawiaturze lub 5-krotne kliknięcie w etykietę motywu w Ustawieniach).
* **Diagnostyka silnika:** wbudowane okno weryfikujące na żywo status modułów `GameEngine v2.0`, obsługę WebGL, Gamepad API, AudioContext, DPR oraz zarejestrowane gry.

---

## Aktywne gry (5 kartridży)

### 1. Pasjans — Kolekcja 6 w 1 (`gra-pasjans*.js`)
* **Tryby:** Akademia Pasjansa (6 interaktywnych lekcji na żywo z panelem mentora), Klondike (1/3 karty), Pająk / Spider (1/2/4 kolory), FreeCell, TriPeaks, Piramida oraz **MECEPY INFINITE** (nieskończone fale z rosnącym mnożnikiem, Złotymi Kartami i ładowaną Dziką Kartą `WILD`).
* **Funkcje:** pełna talia wektorowa SVG, Drag & Drop pojedynczych kart i stosów, kliknięcie z automatycznym ruchem, doradca Pomocy AI (`H`), cofanie ruchów (`Ctrl+Z`) oraz Rozdanie Dnia (Seed).

### 2. Saper — Edycja Taktyczna (`gra-saper*.js`)
* **Tryby:** Akademia Sapera (Podstawy, Wzorce `1-1` / `1-2-1` / `1-2-2-1`, Egzamin), Klasyczny (`9×9`, `16×16`, `30×16` + konfigurator Własny), Czysta Logika (`No-Guess` weryfikowane solverem), Saper Hex (siatka sześciokątna SVG, 6 sąsiadów), Kostka 3D (6 kolorowych ścianek połączonych topologią sześcianu z obracaną mini-kostką CSS 3D) oraz **MECEPY SEKTOR** (4 poziomy trudności, Ogniwa Energii, Wzmocnione Miny `x2` i sklep 12 jednorazowych gadżetów taktycznych).
* **Funkcje:** bezpieczne pierwsze kliknięcie, Chording, wyliczanie `3BV` i `3BV/s`, solver AI (`H`) i podświetlenie sąsiedztwa `3×3` pod kursorem na PC.

### 3. 2048 — Edycja Fuzji (`gra-2048*.js`)
* **Tryby:** Akademia 2048 (3 lekcje), Klasyczny (`3×3`–`6×6`), Fibonacci (`4×4`, `5×5`), 2048 Hex (6 osi: `Q/E/A/D/Z/C` oraz swipe pod kątem), Sześcian `3×3×3` (3 warstwy, `WASD`/strzałki + `Q/E`) oraz **MECEPY FUZJA** (Lód, Gruz, Przeciążenie, Złote `x2`, `WILD`, portfel kredytów i sklep 10 gadżetów).
* **Funkcje:** płynne animacje przesuwu 2D, 4 palety kolorystyczne kafelków, gra bez limitu po 2048 oraz heurystyczny doradca AI (`H`).

### 4. Średniowieczna Kolonia Króla (`gra-kolonia*.js`)
* **Mechanika:** strategia 2D w czasie rzeczywistym — rozbudowa kolonii, kopanie przez mgłę odkrycia pod ziemią, fizyka chwytu i wyrywania bloków, zarządzanie żywnością, łóżkami i stanowiskami pracy.
* **Walka i AI:** wielotorowe fale najeźdźców (niszczyciele, drabiniarze, podkopywacze, pływacy, tarany) uczące się obrony gracza w ramach jednej rozgrywki, czasowe kontrakty najemników oraz eksport/import zapisu `.json`.

### 5. Kiosk Mecepy — Symulator Kiosku (`gra-kiosk*.js`)
* **Klimat i przestrzeń:** panoramiczny symulator 2D współczesnego kiosku w post-PRL-owskim stylu (boazeria, zielona rama okienka typu Ruch, jarzeniówka, zaparowana lodówka, żywa ulica z wielką płytą, kolejką i deszczem na szybie, strefa pod ladą).
* **Rozgrywka bez limitu czasu:** spokojna obsługa klientów oparta na dokładności, Serii Bezbłędnych Obsług (Combo) i dynamicznej Renomie; fizyczny skaner kodów, pełna waluta **Banku Mecepy** (6 autorskich banknotów z królami Rodu Mecepych + 9 monet), Lupa i Lampa UV do wyłapywania fałszywek, kontrola wieku `18+` z generowanym Dowodem Osobistym, obsługa kart (przeciągany terminal z Numpadem), Paczki w Kiosku, Zeszyt Hurtowni, Radio PRL (Web Audio) i 6 gości specjalnych z Eventami Dnia.

---

## Architektura silnika `GameEngine v2.0` (`engine.js`)

Wszystkie podsystemy są dostępne globalnie w `window.GameEngine` oraz przekazywane w obiekcie `ctx` wewnątrz `mount(ctx, savedData)` każdego kartridża (z automatycznym sprzątaniem przez `ctx.track()` i `ctx.addCleanup()`).

| Podsystem | Klucz w `ctx` / `GameEngine` | Główne możliwości |
| :--- | :--- | :--- |
| **Matematyka 2D** | `ctx.math` / `Math2D` | `Vec2` (zero-GC z parametrem `out`), `clamp`, `lerp`, `damp`, `smoothstep`, `bezierQuad`, `bezierCubic`, `catmullRom`, normalizacja kątów. |
| **Animacje** | `ctx.tween` / `Tween` | 22 krzywe easing (Quad, Cubic, Back, Elastic, Bounce), opóźnienia, pętle `yoyo`, łańcuchowanie `.then()` i `sequence()`. |
| **Zarządzanie pamięcią** | `ctx.pool` / `Pool` | Recykling obiektów (Zero-GC Object Pooling) pod pociski, cząsteczki i przeciwników przy 60–120 FPS. |
| **Zdarzenia** | `ctx.events`, `ctx.bus` | Lokalna szyna `on / once / off / emit` czyszczona automatycznie przy odmontowaniu gry. |
| **Karty i Siatki 2D** | `ctx.cards`, `ctx.grid` | Generator talii SVG, walidacje stosów, operacje macierzowe (`map`, `find`, `rotateCW/CCW`, `floodFill`), `bindCellPointer`. |
| **Randomizacja i ProcGen** | `ctx.rng`, `ctx.procgen` | `Xoshiro128**`, **7-Bag**, **Loot Table** z Pity Timerem, szumy 2D (**Simplex**, Value, `fbm`, `ridged`, `domainWarp`, **Worley**), `generateMaze`, `generateCave`, `generateDungeon`, **`solveWFC`**, `poissonDisc`, **`createChunkStreamer`** z LRU. |
| **Fizyka 2D** | `ctx.physics` / `Physics` | Stały krok `fixedDt` z interpolacją, `SpatialHash`, `AABB`/`Circle`, *Sequential Impulse* + tarcie Coulomba, **CCD**, **Greedy Meshing 2D**, `oneWay`, triggery i **Raycasting 2D**. |
| **Grafika i Shadery** | `ctx.canvas`, `ctx.camera`, `ctx.particles`, `ctx.lighting`, `ctx.shader` | HiDPI Canvas + `createOffscreen`; kamera 2D ze śledzeniem, zoomem i `addTrauma`; cząsteczki Zero-GC; `Lighting2D`; post-processing **WebGL** (`bloom`, `crt`, `vignette`, `chromatic`, `shockwave`, `glitch`, `pixelate` + fallback 2D). |
| **AI i Stany** | `ctx.ai`, `ctx.fsm` | **A\*** na `MinHeap`, **Flow Field**, `hasLineOfSight`, 11 zachowań `Steering` oraz maszyna stanów `FSM`. |
| **Sterowanie i Pętla** | `ctx.input`, `ctx.loop`, `ctx.history` | `createController`, **Input Buffering**, `createCoyoteTimer`, **Gamepad API** z `rumble`, wirtualny joystick, pętla z `timeScale` i **Hitstopem**, stos Undo/Redo. |
| **Zapis i Scena** | `Storage`, `Stage`, `FX`, `Theme` | Statystyki globalne, czyste wygrane, integracja z `rangi.js` i `odznaki.js`, konfetti, wstrząsy DOM i paleta aktywnego motywu. |

---

## Struktura repozytorium (układ płaski)

Wszystkie pliki znajdują się bezpośrednio w katalogu `Gry/` (bez zagnieżdżonych podfolderów):

```text
Gry/
├── index.html               # Struktura konsoli, pre-paint boot, modale rang/diagnostyki
├── style.css                # Style doku, kartridży, 28 rang, 124 odznak i motywów
├── art-svg.js               # Biblioteka wektorowa SVG (okładki, talia kart, ikony UI)
├── sound.js                 # Proceduralny syntezator dźwięku Web Audio API
├── rangi.js                 # System 28 rang globalnych (CS-style), 28 ikon SVG, kalkulator PR
├── odznaki.js               # Katalog 124 odznak (34 jawne + 90 tajnych), ikony SVG i filtry
├── engine.js                # Uniwersalny silnik GameEngine v2.0 (SDK)
├── gry-lista.js             # Rejestr kartridży, kategorii i szablonów kolejnych gier
├── app.js                   # Kontroler konsoli, loader gra-*.js, ruletka, backup, diagnostyka
├── README.md                # Dokumentacja projektu
├── LICENSE                  # Licencja projektu
├── gra-pasjans*.js          # Pasjans — Kolekcja 6 w 1 (silnik, klasyki, warianty, akademia, kontroler)
├── gra-saper*.js            # Saper — Edycja Taktyczna (silnik, logika, kontroler)
├── gra-2048*.js             # 2048 — Edycja Fuzji (silnik, logika, kontroler)
├── gra-kolonia*.js          # Średniowieczna Kolonia Króla (dane, świat, grafika, kontroler)
├── gra-kiosk-dane.js        # Kiosk Mecepy — katalog towarów, waluta Banku Mecepy, ekonomia, zapis
├── gra-kiosk-produkty.js    # Kiosk Mecepy — dedykowane tekstury HD produktów i cenówki
├── gra-kiosk-klienci.js     # Kiosk Mecepy — generator postaci HD, dialogi, goście specjalni, eventy
├── gra-kiosk-grafika.js     # Kiosk Mecepy — panorama wnętrza PRL, ulica, lada, pod-lada, skaner, UV
└── gra-kiosk.js             # Kiosk Mecepy — główny kontroler, Drag & Drop, Numpad, Radio PRL
