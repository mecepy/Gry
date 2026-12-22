# MECEPY GRY — Konsola Gier Solo

Autorska platforma przeglądarkowa z biblioteką jednoosobowych gier karcianych, logicznych, planszowych, liczbowych i zręcznościowych. Zaprojektowana w architekturze bez zewnętrznych bibliotek i bez podfolderów, gotowa do działania zarówno na GitHub Pages (`https://mecepy.github.io/Gry/`), jak i bezpośrednio z dysku lokalnego (`file://`).

---

## Najważniejsze założenia i funkcje

- **Płaska struktura repozytorium:** wszystkie moduły silnika oraz pojedyncze gry (`gra-*.js`) leżą bezpośrednio w głównym katalogu.
- **100% grafiki wektorowej SVG (zero emoji):** okładki kartridży, pełna talia 52 kart (z układem symboli 2-10 oraz herbami figur J, Q, K, A), odznaki, trofea i ikony interfejsu generowane są proceduralnie w `art-svg.js`.
- **Dynamiczne ładowanie gier na żądanie:** każda gra to pojedynczy, niezależny plik `gra-<id>.js` ładowany dopiero po uruchomieniu kartridża, bez użycia `iframe` i bez problemów z CORS.
- **Automatycznie rozszerzana biblioteka:** rejestr `gry-lista.js` zarządza całą listą gier, a końcowy kafelek „Kolejna gra w przygotowaniu” generuje się automatycznie i domyka ostatni rząd siatki na PC, tablecie oraz telefonie.
- **Uniwersalny silnik gier (`window.GameEngine`):** gotowe moduły karciane, siatki 2D z obsługą long-press, pętla animacji z `deltaTime`, Canvas HiDPI, ujednolicone sterowanie (klawiatura, swipe, ekranowy D-Pad), stos `Undo/Redo`, stoper, pauza, konfetti oraz automatyczne sprzątanie zasobów przy wyjściu z gry.
- **Proceduralny silnik dźwiękowy (`window.GameSound`):** synteza Web Audio API (karty, plansze, rosnące combo w skali pentatonicznej, flagi, pauza, fanfary wygranej, ruletka) z kompresorem dynamiki i bez zewnętrznych plików `.mp3`.
- **Pełna integracja z motywami strony głównej:** synchronizacja z `../motywy.js` i `../motywy.css`, wspólny przełącznik `Motyw WŁ / WYŁ` (`mecepy_themes_disabled`), adaptacja kolorów wewnątrz samych gier oraz ukryty selektor ponad 200 motywów w Ustawieniach.
- **Trwały zapis lokalny i synchronizacja PC / Telefon:** statystyki, rekordy, 6 odznak gracza, ulubione oraz automatyczny zapis przerwanych partii z eksportem i importem do pliku `.json`.

---

## Struktura plików repozytorium

```text
Gry/
├── index.html       # Szkielet konsoli: lewy dok, baner motywów, Biblioteka, Statystyki, Scena Gry, modale
├── style.css        # Styl Obsidian Arcade, Deep Theme Bridge pod ../motywy.js, style kartridży, kart SVG i D-Pada
├── art-svg.js       # Biblioteka wektorowych ilustracji SVG (window.GameArt)
├── sound.js         # Proceduralny syntezator dźwięku Web Audio API (window.GameSound)
├── engine.js        # Uniwersalny Silnik Gier Solo — SDK (window.GameEngine)
├── gry-lista.js     # Rejestr gier, słowniki kategorii i trudności (window.GRY_LISTA)
├── app.js           # Kontroler konsoli, loader gra-*.js, statystyki, ruletka, backup JSON i mostek motywów
├── gra-*.js         # Pojedyncze moduły gier wrzucane bezpośrednio do głównego katalogu
├── README.md        # Dokumentacja projektu i instrukcja SDK
└── LICENSE          # Licencja i zastrzeżenie praw autorskich
