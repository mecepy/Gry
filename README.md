# MECEPY GRY — Konsola Gier Solo (GameEngine v2.0)

Autorska przeglądarkowa konsola gier jednoosobowych działająca w pełni po stronie klienta — bez bundlerów, frameworków i zewnętrznych zależności. Projekt korzysta w 100% z grafiki wektorowej SVG, syntezatora dźwięku Web Audio API oraz modułowego silnika **`GameEngine v2.0`**. Działa zarówno na **GitHub Pages**, jak i lokalnie bezpośrednio przez protokół `file://`.

---

## Najważniejsze funkcje konsoli

* **Biblioteka kartridży:** dynamiczne ładowanie plików `gra-*.js`, filtrowanie po gatunku, trudności i tagach, sortowanie, widok standardowy/zwarty, lista Ulubionych oraz **Ruletka** losująca kartridż.
* **Zapis i wznawianie partii:** automatyczny zapis postępu w `localStorage` (`mecepy_gry_data_v1`), pasek wznawiania przerwanych sesji oraz pełny eksport i import kopii zapasowej w formacie `.json`.
* **System 28 Rang Globalnych (`rangi.js`):** drabinka wzorowana na systemach turniejowych — 9 dywizji po 3 podrangi (`Brąz I–III`, `Srebro I–III`, `Złoto I–III`, `Platyna I–III`, `Szmaragd I–III`, `Diament I–III`, `Mistrz I–III`, `Arcymistrz I–III`, `Obsydian I–III`) oraz ranga finałowa **MECEPY GLOBAL** (`25 000 PR`). Każda z 28 rang posiada indywidualny, wielowarstwowy emblemat SVG. Punkty rangi (`PR`) naliczają się wspólnie ze wszystkich obecnych i przyszłych gier.
* **System 104 Odznak (`odznaki.js`):** 74 osiągnięcia uniwersalne (działające automatycznie z każdą nowo dodaną grą) oraz 30 dedykowanych dla obecnych kartridży. Podział na **30 odznak jawnych** (z paskami postępu) i **74 tajne osiągnięcia**, które pozostają ukryte do momentu odblokowania, aby nie zaśmiecać widoku.
* **Syntezator Web Audio API (`sound.js`):** proceduralne efekty dźwiękowe dla kart, plansz, combo, flag, wygranych, awansów i interfejsu z regulacją głośności i testerem w diagnostyce.
* **Deep Theme Bridge (`../motywy.js`):** automatyczna synchronizacja motywów sezonowych ze stroną główną MECEPY, skrypt `pre-paint` zapobiegający mignięciu motywu oraz ukryty selektor motywów (hasło `motyw` na klawiaturze lub 5-krotne kliknięcie w etykietę motywu w Ustawieniach).
* **Diagnostyka silnika:** wbudowane okno weryfikujące na żywo status modułów `GameEngine v2.0`, obsługę WebGL, Gamepad API, AudioContext, DPR oraz zarejestrowane gry.

---

## Aktywne gry (3 kartridże · 18 trybów)

### 1. Pasjans — Kolekcja 6 w 1 (`gra-pasjans*.js`)
* **Tryby:** Akademia Pasjansa (6 interaktywnych lekcji na żywo z panelem mentora), Klondike (1/3 karty), Pająk / Spider (1/2/4 kolory), FreeCell, TriPeaks, Piramida oraz **MECEPY INFINITE** (nieskończone fale z rosnącym mnożnikiem, Złotymi Kartami i ładowaną Dziką Kartą `WILD`).
* **Funkcje:** pełna talia wektorowa SVG, Drag & Drop pojedynczych kart i stosów, kliknięcie z automatycznym ruchem, doradca Pomocy AI (`H`), cofanie ruchów (`Ctrl+Z`) oraz Rozdanie Dnia (Seed).

### 2. Saper — Edycja Taktyczna (`gra-saper*.js`)
* **Tryby:** Akademia Sapera (Podstawy, Wzorce `1-1` / `1-2-1` / `1-2-2-1`, Egzamin), Klasyczny (`9×9`, `16×16`, `30×16` + konfigurator Własny), Czysta Logika (`No-Guess` weryfikowane solverem), Saper Hex (siatka sześciokątna SVG, 6 sąsiadów), Kostka 3D (6 kolorowych ścianek połączonych prawdziwą topologią sześcianu z obracaną mini-kostką CSS 3D) oraz **MECEPY SEKTOR** (4 poziomy trudności, Ogniwa Energii, Wzmocnione Miny `x2` i sklep 12 jednorazowych gadżetów taktycznych).
* **Funkcje:** bezpieczne pierwsze kliknięcie, Chording, wyliczanie `3BV` i `3BV/s`, solver AI (`H`), a w wersji komputerowej delikatna obwódka podświetlająca sąsiedztwo `3×3` pod kursorem myszy (w Hex 6 sąsiadów, w MECEPY SEKTOR podgląd zasięgu uzbrojonego gadżetu).

### 3. 2048 — Edycja Fuzji (`gra-2048*.js`)
* **Tryby:** Akademia 2048 (3 lekcje: Zasada Narożnika, Łańcuch Węża, Ratunek z ochroną rogu), Klasyczny (`3×3`–`6×6`), Fibonacci (`4×4`, `5×5`), 2048 Hex (6 osi sterowania: `Q/E/A/D/Z/C` oraz swipe pod kątem), Sześcian `3×3×3` (3 warstwy, `WASD`/strzałki + `Q/E`) oraz **MECEPY FUZJA** (kafelki Lód, Gruz, Przeciążenie, Złote `x2`, `WILD`, portfel kredytów i sklep 10 jednorazowych gadżetów).
* **Funkcje:** płynne animacje przesuwu 2D, 4 palety kolorystyczne kafelków, kontynuacja po 2048 bez limitu (`4096`, `8192`...) oraz heurystyczny doradca AI (`H`).

---

## Architektura silnika `GameEngine v2.0` (`engine.js`)

Wszystkie podsystemy są dostępne globalnie w `window.GameEngine` oraz przekazywane bezpośrednio w obiekcie `ctx` wewnątrz `mount(ctx, savedData)` każdego kartridża (z automatycznym sprzątaniem przez `ctx.track()` i `ctx.addCleanup()`).

| Podsystem | Klucz w `ctx` / `GameEngine` | Główne możliwości |
| :--- | :--- | :--- |
| **Matematyka 2D** | `ctx.math` / `Math2D` | `Vec2` (zero-GC z parametrem `out`), `clamp`, `lerp`, `damp`, `smoothstep`, `bezierQuad`, `bezierCubic`, `catmullRom`, normalizacja kątów. |
| **Animacje** | `ctx.tween` / `Tween` | 22 krzywe easing (Quad, Cubic, Back, Elastic, Bounce), opóźnienia, pętle `yoyo`, łańcuchowanie `.then()` i `sequence()`. |
| **Zarządzanie pamięcią** | `ctx.pool` / `Pool` | Recykling obiektów (Zero-GC Object Pooling) pod pociski, cząsteczki i przeciwników przy 60–120 FPS. |
| **Zdarzenia** | `ctx.events`, `ctx.bus` | Lokalna szyna `on / once / off / emit` czyszczona automatycznie przy odmontowaniu gry. |
| **Karty i Siatki 2D** | `ctx.cards`, `ctx.grid` | Generator talii SVG, walidacje stosów, operacje macierzowe (`map`, `find`, `rotateCW/CCW`, `floodFill`), `bindCellPointer` (LPM/PPM/long-press). |
| **Randomizacja i ProcGen** | `ctx.rng`, `ctx.procgen` | Deterministyczny PRNG `Xoshiro128**` (zapis/odtwarzanie stanu, `fork`, `dailySeed`, rozkład Gaussa), **7-Bag** (`createBag`), **Loot Table** z Pity Timerem i cooldownem, szumy 2D (**Simplex**, Value, `fbm`, `ridged`, `domainWarp`, **Worley**), generatory: `generateMaze`, `generateCave` (Cellular Automata), `generateDungeon` (Prim MST + drzwi + boss), **`solveWFC`** (Wave Function Collapse 2D), `poissonDisc` oraz **`createChunkStreamer`** z pamięcią LRU. |
| **Fizyka 2D** | `ctx.physics` / `Physics` | Stały krok `fixedDt` z interpolacją pozycji, `SpatialHash` broadphase, kolizje `AABB`/`Circle`, solver *Sequential Impulse* z tarciem Coulomba, korekcja Baumgarte ze slopem, usypianie ciał, anty-tunelowanie **CCD**, **Greedy Meshing 2D** (`addTilemapColliders`), platformy `oneWay`, triggery (`enter/stay/exit`) oraz **Raycasting 2D**. |
| **Grafika i Shadery** | `ctx.canvas`, `ctx.camera`, `ctx.particles`, `ctx.lighting`, `ctx.shader` | HiDPI Canvas + `pixelArt` + `createOffscreen` cache; kamera 2D ze śledzeniem, zoomem, granicami i wstrząsami `addTrauma`; cząsteczki Zero-GC (6 kształtów + smugi); kolorowe oświetlenie 2D z cieniami (`Lighting2D`); sprzętowy post-processing **WebGL** (`bloom`, `crt`, `vignette`, `chromatic`, `shockwave`, `glitch`, `pixelate`, własny GLSL + fallback 2D). |
| **AI i Stany** | `ctx.ai`, `ctx.fsm` | **A\*** na binarnym kopcu `MinHeap` (wagi terenu, brak ścinania narożników, `smoothPath`), **Flow Field** (mapa Dijkstry), `bresenhamLine` / `hasLineOfSight`, 11 zachowań `Steering` (`seek`, `flee`, `arrive`, `pursue`, `evade`, `wander`, `separation`, `alignment`, `cohesion`, `followPath`, `avoidBounds`) oraz maszyna stanów `FSM`. |
| **Sterowanie i Pętla** | `ctx.input`, `ctx.loop`, `ctx.history` | Ciągły odczyt `createController`, **Input Buffering**, `createCoyoteTimer`, **Gamepad API** z wibracją `rumble`, wirtualny joystick analogowy (`#stageJoystickHost`), pętla czasu z `timeScale` (slow-motion) i **Hitstopem**, stos Undo/Redo. |
| **Zapis i Scena** | `Storage`, `Stage`, `FX`, `Theme` | Statystyki globalne, wykrywanie czystych wygranych (bez `Hint`/`Undo`), integracja z `rangi.js` i `odznaki.js`, konfetti, wstrząsy DOM i paleta aktywnego motywu. |

---

## Struktura repozytorium (22 pliki, układ płaski)

Wszystkie pliki znajdują się bezpośrednio w katalogu `Gry/` (bez zagnieżdżonych podfolderów):

```text
Gry/
├── index.html               # Struktura konsoli, pre-paint boot, modale rang/diagnostyki, joystick
├── style.css                # Style doku, kartridży, 28 rang, 104 odznak, WebGL/joysticka i motywów
├── art-svg.js               # Biblioteka wektorowa SVG (okładki, pełna talia kart, ikony UI)
├── sound.js                 # Proceduralny syntezator dźwięku Web Audio API
├── rangi.js                 # System 28 rang globalnych (CS-style), 28 ikon SVG i kalkulator PR
├── odznaki.js               # Katalog 104 odznak (30 jawnych + 74 tajnych), ikony SVG i filtry
├── engine.js                # Uniwersalny silnik GameEngine v2.0 (SDK)
├── gry-lista.js             # Rejestr kartridży, kategorii i gotowych szablonów kolejnych gier
├── app.js                   # Kontroler konsoli, loader gra-*.js, ruletka, backup, diagnostyka
├── README.md                # Dokumentacja projektu
├── LICENSE                  # Licencja projektu
├── gra-pasjans-silnik.js    # Pasjans — silnik stołu, UI, style i Akademia (rdzeń)
├── gra-pasjans-klasyki.js   # Pasjans — logika Klondike, Pająk i FreeCell
├── gra-pasjans-warianty.js  # Pasjans — logika TriPeaks, Piramida i MECEPY INFINITE
├── gra-pasjans-akademia.js  # Pasjans — 6 interaktywnych lekcji na żywo
├── gra-pasjans.js           # Pasjans — główny kontroler modułu (GameEngine.register)
├── gra-saper-silnik.js      # Saper — silnik UI, style (w tym hover 3x3 PC), sklep i instrukcja
├── gra-saper-logika.js      # Saper — logika 6 trybów, topologia 3D/Hex, solver i 12 gadżetów
├── gra-saper.js             # Saper — główny kontroler modułu (GameEngine.register)
├── gra-2048-silnik.js       # 2048 — silnik UI, 4 palety kolorów, sklep 10 gadżetów i instrukcja
├── gra-2048-logika.js       # 2048 — logika 6 trybów (2D/Fibonacci/Hex/3x3x3/Fuzja) i solver AI
└── gra-2048.js              # 2048 — główny kontroler modułu (GameEngine.register)
```

---

## Jak dodać nową grę (2 kroki)

Nowa gra automatycznie dziedziczy HUD, stoper, pauzę, backup `.json`, system 28 rang oraz wszystkie 74 uniwersalne odznaki.

1. Utwórz plik `gra-<id>.js` w głównym katalogu `Gry/` i zarejestruj moduł:

```javascript
(function () {
  'use strict';

  GameEngine.register('moje-id', {
    mount(ctx, savedData) {
      ctx.setHudConfig({ showScore: true, showTime: true, showMoves: true, showBest: true });

      const view = ctx.track(ctx.canvas.create(ctx.board, { width: 520, height: 520 }));
      const input = ctx.track(ctx.input.createController());
      const loop = ctx.track(ctx.loop.create((dt) => {
        input.update(dt);
        // Logika fizyki / AI / rozgrywki
        input.endFrame();
      }));
      loop.start();
    },
    undo() {},
    hint() {},
    getSaveData() { return null; },
    unmount() {}
  });
})();
```

2. Dodaj wpis z pasującym `id` i `plik: 'gra-<id>.js'` do tablicy `window.GRY_LISTA` w pliku `gry-lista.js`.

---

## Skróty klawiszowe

* **`/`** lub **`Ctrl + K`** — szybkie wyszukiwanie w bibliotece kartridży.
* **`R`** — uruchomienie Ruletki losowania gry (w widoku Biblioteki).
* **`P`** / **`Esc`** — pauza / wznowienie aktywnej partii lub zamknięcie modalu.
* **`H`** — Pomoc AI w grze (jeśli gra ją obsługuje).
* **`Ctrl + Z`** — cofnięcie ruchu w grze.
* **`F`** — przełącznik *Odkryj / Flaga* w Saperze.
* **`WASD` / Strzałki** — sterowanie planszami 2D, obracanie Kostki 3D w Saperze, przesuw w 2048 (`Q/E` warstwy w Sześcianie `3×3×3`; `Q/E/A/D/Z/C` osie w 2048 Hex).
