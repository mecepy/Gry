/* ==========================================================================
   # MODUŁ: gra-kolonia-tutorial.js
   # ETAP: Etap 4 — Menu i tutorial (Waga 4 / Średnia)
   # ZAKRES: Interaktywna rozgrywka szkoleniowa krok po kroku (9 pełnych lekcji
             obejmujących kamerę, podziemną mgłę odkrycia i kopanie, farmy i
             łóżka, Menu Budowania z filtrami i obrotem, chwytanie i wyrywanie
             w stylu People Playground z dokowaniem do siatki, Menu Interakcji
             i awanse jednostek, opóźnianie fal z losowym limitem, blokadę
             walki z interwencyjnym zakupem najemników oraz „Napraw wszystko”
             i pamięć Adaptacyjnego AI). Obsługuje start z menu głównego oraz
             bezpieczny powrót do tutorialu w dowolnym momencie rozgrywki
             (z izolacją stanu prawdziwej kolonii i pełnym jej przywróceniem
             po wyjściu ze szkolenia).
   # ZALEŻNOŚCI: Opcjonalnie window.KoloniaSwiat, window.KoloniaEkonomia,
                 window.KoloniaObrona, window.KoloniaObronaKatalog,
                 window.KoloniaJednostki, window.KoloniaAI,
                 window.KoloniaFizykaChwyt.
   # SEKCJE:
     - [01] Stałe, zdarzenia śledzone przez tutorial i konfiguracja 9 lekcji
     - [02] Wektorowe ikony SVG (zero emoji) i izolowane style CSS (kol-tut-)
     - [03] Generator bezpiecznego poligonu szkoleniowego (sandbox)
     - [04] Zapis i odczyt postępu ukończenia tutorialu (localStorage)
     - [05] Bezpieczna migawka i przywracanie aktywnej kolonii (powrót w grze)
     - [06] Silnik sesji tutorialu (cele na żywo, skoki między lekcjami)
     - [07] Nakładka UI przewodnika (karta lekcji, spis rozdziałów, podpowiedzi)
     - [08] Publiczne API modułu window.KoloniaTutorial
   ========================================================================== */
(function () {
  'use strict';

  const NAMESPACE = 'KoloniaTutorial';
  const SCHEMA_VERSION = 1;
  const STORAGE_KEY = 'mecepy_kolonia_tutorial_progress_v1';
  const STYLE_TAG_ID = 'kol-tut-styles';

  // -------------------------------------------------------------------------
  // [01] STAŁE, ZDARZENIA ŚLEDZONE PRZEZ TUTORIAL I KONFIGURACJA 9 LEKCJI
  // -------------------------------------------------------------------------
  const TUTORIAL_EVENTS = Object.freeze({
    CAMERA_MOVED:        'camera_moved',
    CAMERA_ZOOMED:       'camera_zoomed',
    DIG_ORDERED:         'dig_ordered',
    FOG_REVEALED:        'fog_revealed',
    BUILD_FILTER_USED:   'build_filter_used',
    STRUCTURE_PLACED:    'structure_placed',
    STRUCTURE_ROTATED:   'structure_rotated',
    UNIT_GRABBED:        'unit_grabbed',
    BLOCK_TORN_OUT:      'block_torn_out',
    BLOCK_SNAPPED:       'block_snapped',
    UI_MODE_INTERACT:    'ui_mode_interact',
    UNIT_INSPECTED:      'unit_inspected',
    UNIT_UPGRADED:       'unit_upgraded',
    WAVE_DELAYED:        'wave_delayed',
    WAVE_STARTED:        'wave_started',
    MERCENARY_HIRED:     'mercenary_hired',
    WAVE_WON:            'wave_won',
    REPAIR_ALL_USED:     'repair_all_used'
  });

  const TUTORIAL_MODES = Object.freeze({
    STANDALONE: 'standalone', // Uruchomiony z menu głównego
    IN_GAME_RETURN: 'in_game_return' // Powrót do tutorialu w trakcie istniejącej gry
  });

  /**
   * 9 kompletnych lekcji prowadzących gracza przez wszystkie mechaniki gry.
   * Każdy krok ma cele weryfikowane zdarzeniami na żywo, podpowiedź UI
   * oraz opcjonalny cel kamery, na który można płynnie najechać.
   */
  const TUTORIAL_STEPS = Object.freeze([
    Object.freeze({
      id: 'step_camera_overview',
      index: 0,
      chapter: '1. Kamera i układ królestwa',
      title: 'Wszechobecna kamera — Król po lewej, wróg po prawej',
      summary: 'Nie sterujesz pojedynczym ludzikiem. Tron Króla stoi na stałe po lewej stronie, a fale najeźdźców zawsze nadciągają od prawej przez wzgórza i doliny.',
      hint: 'Przesuń kamerę w lewo/prawo (A/D, strzałki lub przeciągnięcie PPM) oraz zmień przybliżenie kółkiem myszy.',
      recommendedUiMode: 'build',
      highlightTarget: 'canvas_viewport',
      cameraFocusX: 16,
      objectives: [
        { id: 'obj_cam_pan', event: TUTORIAL_EVENTS.CAMERA_MOVED, required: 1, label: 'Przesuń kamerę po przekroju terenu' },
        { id: 'obj_cam_zoom', event: TUTORIAL_EVENTS.CAMERA_ZOOMED, required: 1, label: 'Przybliż lub oddal widok kółkiem myszy' }
      ]
    }),
    Object.freeze({
      id: 'step_blindness_digging',
      index: 1,
      chapter: '2. Podziemia i mgła odkrycia',
      title: 'Kopanie szybów przez podziemny blindness',
      summary: 'Złoża żelaza, srebra i złota są ukryte w podziemnej mgle odkrycia. Dopiero wykopanie tuneli odsłania kolejne warstwy skał i rud.',
      hint: 'Wybierz narzędzie kopania i zaznacz prostokąt pod powierzchnią ziemi obok kolonii — górnicy zaczną drążyć i rozproszą mgłę.',
      recommendedUiMode: 'build',
      highlightTarget: 'tool_dig',
      cameraFocusX: 20,
      objectives: [
        { id: 'obj_dig_rect', event: TUTORIAL_EVENTS.DIG_ORDERED, required: 1, label: 'Zleć wykopanie fragmentu terenu pod ziemią' },
        { id: 'obj_fog_open', event: TUTORIAL_EVENTS.FOG_REVEALED, required: 1, label: 'Odsłoń ukryte kafelki spod mgły odkrycia' }
      ]
    }),
    Object.freeze({
      id: 'step_colony_needs',
      index: 2,
      chapter: '3. Kolonia: jedzenie i łóżka',
      title: 'Zapotrzebowanie mieszkańców (Colony Survival)',
      summary: 'Każdy mieszkaniec i obrońca potrzebuje jedzenia oraz własnego łóżka. Nadwyżka żywności i wolne łóżka uruchamiają naturalny przyrost populacji.',
      hint: 'Przełącz filtr Menu Budowania na „Role i zawody”, a następnie postaw Pole Zboża lub Chatę Mieszkalną (2 łóżka).',
      recommendedUiMode: 'build',
      recommendedFilter: 'roles',
      highlightTarget: 'filter_roles',
      cameraFocusX: 18,
      objectives: [
        { id: 'obj_filter_roles', event: TUTORIAL_EVENTS.BUILD_FILTER_USED, filterMatch: 'roles', required: 1, label: 'Otwórz filtr „Role i zawody” w Menu Budowania' },
        { id: 'obj_place_colony', event: TUTORIAL_EVENTS.STRUCTURE_PLACED, filterMatch: 'roles', required: 1, label: 'Postaw budynek mieszkalny lub stanowisko pracy' }
      ]
    }),
    Object.freeze({
      id: 'step_fortifications_rotate',
      index: 3,
      chapter: '4. Fortyfikacje i obrót',
      title: 'Mury, bramy, filtry i obracanie konstrukcji',
      summary: 'Wszystkie konstrukcje mają HP zależne od materiału. Bramy, schody, blanki i wieże możesz obracać przed lub po postawieniu (klawisz R lub przycisk obrotu).',
      hint: 'Otwórz filtr „Obrona”, postaw Palisadę, Mur Kamienny lub Bramę, a także obróć wybrany obiekt (np. schody lub bramę).',
      recommendedUiMode: 'build',
      recommendedFilter: 'defense',
      highlightTarget: 'filter_defense',
      cameraFocusX: 30,
      objectives: [
        { id: 'obj_place_def', event: TUTORIAL_EVENTS.STRUCTURE_PLACED, filterMatch: 'defense', required: 1, label: 'Wznieś element obronny na wschodnim froncie' },
        { id: 'obj_rotate_def', event: TUTORIAL_EVENTS.STRUCTURE_ROTATED, required: 1, label: 'Obróć konstrukcję (klawisz R lub przycisk obrotu)' }
      ]
    }),
    Object.freeze({
      id: 'step_people_playground_physics',
      index: 4,
      chapter: '5. Fizyka chwytu (People Playground)',
      title: 'Chwytanie ludzi, wyrywanie bloków i dokowanie do siatki',
      summary: 'Poza falą możesz nie tylko klikać po siatce — złap mieszkańca kursorem albo szarpnij postawiony klocek, aby wyrwać go z ziemi i przenieść w inne miejsce. Po chwili bez dotykania sam dociągnie się do najbliższej kratki.',
      hint: 'Chwyć i przeciągnij jednego z osadników, a potem chwyć i wyraźnie pociągnij postawiony mur, by go wyrwać i poczekaj aż sam się zadokuje.',
      recommendedUiMode: 'interact',
      highlightTarget: 'canvas_viewport',
      cameraFocusX: 24,
      objectives: [
        { id: 'obj_grab_unit', event: TUTORIAL_EVENTS.UNIT_GRABBED, required: 1, label: 'Chwyć i przesuń mieszkańca myszką' },
        { id: 'obj_tear_block', event: TUTORIAL_EVENTS.BLOCK_TORN_OUT, required: 1, label: 'Wyrwij konstrukcję z ziemi szarpnięciem kursora' },
        { id: 'obj_snap_block', event: TUTORIAL_EVENTS.BLOCK_SNAPPED, required: 1, label: 'Puść klocek i poczekaj, aż sam dokuje do siatki' }
      ]
    }),
    Object.freeze({
      id: 'step_interaction_inspector',
      index: 5,
      chapter: '6. Menu Interakcji i awanse',
      title: 'Inspekcja ludzi, ich roli, poziomu i ulepszeń',
      summary: 'Przełączenie na Menu Interakcji pozwala kliknąć dowolną postać, sprawdzić jej miejsce pracy, morale, głód i łóżko, zmienić jej rolę lub ulepszyć poziom za Korony.',
      hint: 'Przełącz tryb na „Interakcje”, kliknij dowolnego poddanego i ulepsz jego poziom lub rangę z karty inspektora.',
      recommendedUiMode: 'interact',
      highlightTarget: 'mode_interact',
      cameraFocusX: 20,
      objectives: [
        { id: 'obj_mode_int', event: TUTORIAL_EVENTS.UI_MODE_INTERACT, required: 1, label: 'Przełącz interfejs na Menu Interakcji' },
        { id: 'obj_inspect_u', event: TUTORIAL_EVENTS.UNIT_INSPECTED, required: 1, label: 'Kliknij mieszkańca, by otworzyć kartę informacji' },
        { id: 'obj_upgrade_u', event: TUTORIAL_EVENTS.UNIT_UPGRADED, required: 1, label: 'Ulepsz poziom lub awansuj wybraną jednostkę' }
      ]
    }),
    Object.freeze({
      id: 'step_wave_delay_limit',
      index: 6,
      chapter: '7. Czas rzeczywisty i opóźnianie fal',
      title: 'Odliczanie fali i losowy limit przesunięć',
      summary: 'Gra toczy się bez pauzy w czasie rzeczywistym. Możesz zapłacić Koronami, by odsunąć nadchodzącą falę, ale każda fala losuje własny limit możliwych opóźnień.',
      hint: 'Kliknij przycisk opóźnienia fali na górnym pasku zegara, aby kupić dodatkowy czas przed atakiem.',
      recommendedUiMode: 'build',
      highlightTarget: 'btn_delay_wave',
      cameraFocusX: 30,
      objectives: [
        { id: 'obj_delay_wave', event: TUTORIAL_EVENTS.WAVE_DELAYED, required: 1, label: 'Opóźnij nadchodzącą falę za Korony' }
      ]
    }),
    Object.freeze({
      id: 'step_combat_mercenaries',
      index: 7,
      chapter: '8. Walka i najemnicy na kontrakt',
      title: 'Blokada budowania w fali i interwencyjni najemnicy',
      summary: 'Gdy rusza atak, budowanie, kopanie i wyrywanie klocków są zablokowane. Jeśli obrona zaczyna pękać, możesz za Korony wezwać wyróżniających się najemników na czasowy kontrakt — po fali pomogą też w pracach kolonii.',
      hint: 'Rozpocznij falę próbną (lub poczekaj na zegar) i podczas trwającej walki wynajmij dowolnego najemnika z paska Trybu Walki.',
      recommendedUiMode: 'combat',
      highlightTarget: 'panel_mercenaries',
      cameraFocusX: 34,
      objectives: [
        { id: 'obj_wave_start', event: TUTORIAL_EVENTS.WAVE_STARTED, required: 1, label: 'Rozpocznij próbną falę najeźdźców' },
        { id: 'obj_hire_merc', event: TUTORIAL_EVENTS.MERCENARY_HIRED, required: 1, label: 'Wynajmij najemnika w trakcie aktywnej fali' }
      ]
    }),
    Object.freeze({
      id: 'step_repair_and_adaptive_ai',
      index: 8,
      chapter: '9. Odbudowa i Adaptacyjne AI',
      title: 'Przycisk „Napraw wszystko” i uczenie się wrogów',
      summary: 'Po wygranej fali możesz jednym kliknięciem naprawić i odbudować wszystkie zniszczone konstrukcje. Pamiętaj też: wrogowie stopniowo uczą się Twojej obrony w trakcie jednej gry (wysyłając drabiniarzy, podkopywaczy lub pływaków), ale nowa gra zawsze resetuje ich pamięć do zera.',
      hint: 'Odeprzyj falę próbną, a następnie użyj przycisku „Napraw wszystko” (lub zakończ szkolenie, jeśli mury wyszły bez szwanku).',
      recommendedUiMode: 'build',
      highlightTarget: 'btn_repair_all',
      cameraFocusX: 28,
      objectives: [
        { id: 'obj_wave_win', event: TUTORIAL_EVENTS.WAVE_WON, required: 1, label: 'Odeprzyj falę próbną i chroń Tron Króla' },
        { id: 'obj_repair_all', event: TUTORIAL_EVENTS.REPAIR_ALL_USED, required: 1, optionalIfZeroDamage: true, label: 'Użyj przycisku „Napraw wszystko” po bitwie' }
      ]
    })
  ]);

  // -------------------------------------------------------------------------
  // [02] WEKTOROWE IKONY SVG (ZERO EMOJI) I IZOLOWANE STYLE CSS (kol-tut-)
  // -------------------------------------------------------------------------
  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function iconSvg(name, size = 16) {
    const s = Math.max(12, Math.min(36, Number(size) || 16));
    const c = `width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`;
    switch (name) {
      case 'book':
        return `<svg ${c}><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`;
      case 'check':
        return `<svg ${c}><polyline points="20 6 9 17 4 12"/></svg>`;
      case 'circle':
        return `<svg ${c}><circle cx="12" cy="12" r="8"/></svg>`;
      case 'chevron-left':
        return `<svg ${c}><polyline points="15 18 9 12 15 6"/></svg>`;
      case 'chevron-right':
        return `<svg ${c}><polyline points="9 18 15 12 9 6"/></svg>`;
      case 'list':
        return `<svg ${c}><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>`;
      case 'target':
        return `<svg ${c}><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/></svg>`;
      case 'minimize':
        return `<svg ${c}><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
      case 'close':
        return `<svg ${c}><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
      case 'award':
        return `<svg ${c}><circle cx="12" cy="8" r="6"/><path d="M8.21 13.89L7 22l5-3 5 3-1.21-8.12"/></svg>`;
      default:
        return `<svg ${c}><circle cx="12" cy="12" r="8"/></svg>`;
    }
  }

  function ensureStyles() {
    if (document.getElementById(STYLE_TAG_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_TAG_ID;
    style.textContent = `
      .kol-tut-dock {
        position: absolute;
        top: 66px;
        right: 16px;
        z-index: 48;
        width: min(390px, calc(100% - 32px));
        background: rgba(15, 23, 42, 0.94);
        border: 1px solid rgba(56, 189, 248, 0.5);
        border-radius: 13px;
        box-shadow: 0 18px 44px rgba(0, 0, 0, 0.65);
        color: #f1f5f9;
        font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
        backdrop-filter: blur(8px);
        overflow: hidden;
        box-sizing: border-box;
      }
      .kol-tut-dock * { box-sizing: border-box; }
      .kol-tut-dock.is-minimized {
        width: auto;
        min-width: 240px;
      }
      .kol-tut-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 10px 13px;
        background: linear-gradient(90deg, rgba(14, 116, 144, 0.45), rgba(30, 41, 59, 0.85));
        border-bottom: 1px solid rgba(148, 163, 184, 0.22);
      }
      .kol-tut-head-left {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: #7dd3fc;
      }
      .kol-tut-head-btns {
        display: flex;
        align-items: center;
        gap: 5px;
      }
      .kol-tut-icon-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 26px;
        height: 26px;
        border-radius: 6px;
        border: 1px solid rgba(148, 163, 184, 0.28);
        background: rgba(15, 23, 42, 0.72);
        color: #e2e8f0;
        cursor: pointer;
      }
      .kol-tut-icon-btn:hover {
        border-color: #38bdf8;
        color: #ffffff;
      }
      .kol-tut-progress-bar {
        height: 4px;
        width: 100%;
        background: rgba(30, 41, 59, 0.9);
      }
      .kol-tut-progress-fill {
        height: 100%;
        background: linear-gradient(90deg, #0ea5e9, #fbbf24);
        transition: width 0.22s ease;
      }
      .kol-tut-body {
        padding: 13px 15px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .kol-tut-chapter {
        font-size: 11px;
        font-weight: 700;
        color: #fbbf24;
        letter-spacing: 0.05em;
        text-transform: uppercase;
      }
      .kol-tut-title {
        margin: 0;
        font-size: 15.5px;
        font-weight: 800;
        line-height: 1.25;
        color: #f8fafc;
      }
      .kol-tut-summary {
        margin: 0;
        font-size: 12.5px;
        line-height: 1.45;
        color: #cbd5e1;
      }
      .kol-tut-hint {
        padding: 8px 10px;
        border-radius: 8px;
        background: rgba(14, 116, 144, 0.24);
        border: 1px solid rgba(56, 189, 248, 0.34);
        font-size: 12px;
        line-height: 1.4;
        color: #e0f2fe;
      }
      .kol-tut-obj-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .kol-tut-obj {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 7px 9px;
        border-radius: 7px;
        background: rgba(30, 41, 59, 0.65);
        border: 1px solid rgba(148, 163, 184, 0.2);
        font-size: 12.5px;
        color: #e2e8f0;
      }
      .kol-tut-obj.is-done {
        background: rgba(6, 78, 59, 0.38);
        border-color: rgba(52, 211, 153, 0.5);
        color: #a7f3d0;
        text-decoration: line-through;
      }
      .kol-tut-obj-mark {
        display: inline-flex;
        flex-shrink: 0;
        color: #38bdf8;
      }
      .kol-tut-obj.is-done .kol-tut-obj-mark {
        color: #34d399;
      }
      .kol-tut-chapters-drawer {
        max-height: 220px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 5px;
        padding: 8px;
        border-radius: 8px;
        background: rgba(2, 6, 23, 0.65);
        border: 1px solid rgba(148, 163, 184, 0.22);
      }
      .kol-tut-ch-btn {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        width: 100%;
        padding: 7px 9px;
        border-radius: 6px;
        border: 1px solid transparent;
        background: rgba(30, 41, 59, 0.55);
        color: #cbd5e1;
        font-size: 12px;
        text-align: left;
        cursor: pointer;
      }
      .kol-tut-ch-btn:hover {
        background: rgba(51, 65, 85, 0.85);
        color: #f8fafc;
      }
      .kol-tut-ch-btn.is-current {
        border-color: #38bdf8;
        background: rgba(14, 116, 144, 0.36);
        color: #ffffff;
        font-weight: 700;
      }
      .kol-tut-ch-btn.is-completed {
        color: #6ee7b7;
      }
      .kol-tut-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        flex-wrap: wrap;
        padding-top: 8px;
        border-top: 1px solid rgba(148, 163, 184, 0.2);
      }
      .kol-tut-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 7px 11px;
        border-radius: 7px;
        border: 1px solid rgba(148, 163, 184, 0.28);
        background: rgba(30, 41, 59, 0.88);
        color: #f1f5f9;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }
      .kol-tut-btn:hover:not(:disabled) {
        border-color: #fbbf24;
        background: rgba(51, 65, 85, 0.95);
      }
      .kol-tut-btn:disabled {
        opacity: 0.42;
        cursor: not-allowed;
      }
      .kol-tut-btn-primary {
        background: linear-gradient(135deg, #0284c7, #0369a1);
        border-color: rgba(125, 211, 252, 0.65);
        color: #ffffff;
      }
      .kol-tut-btn-finish {
        background: linear-gradient(135deg, #d97706, #b45309);
        border-color: rgba(253, 224, 71, 0.65);
        color: #fffbeb;
      }
      .kol-tut-return-banner {
        padding: 6px 10px;
        border-radius: 7px;
        background: rgba(120, 53, 15, 0.35);
        border: 1px solid rgba(251, 191, 36, 0.4);
        color: #fde68a;
        font-size: 11.5px;
        line-height: 1.35;
      }
      .kol-tut-complete-box {
        padding: 12px;
        border-radius: 9px;
        background: rgba(6, 78, 59, 0.4);
        border: 1px solid rgba(52, 211, 153, 0.55);
        color: #d1fae5;
        font-size: 12.5px;
        line-height: 1.45;
      }
    `;
    document.head.appendChild(style);
  }

  // -------------------------------------------------------------------------
  // [03] GENERATOR BEZPIECZNEGO POLIGONU SZKOLENIOWEGO (SANDBOX)
  // -------------------------------------------------------------------------
  function createTutorialWorldConfig() {
    return {
      seed: 'KOL-TUTORIAL-01',
      presetId: 'classic_hills',
      difficulty: 'easy',
      widthTiles: 120,
      heightTiles: 54,
      surfaceBaseY: 24,
      waterEnabled: true,
      forestsEnabled: true,
      cavesEnabled: true,
      specialOresEnabled: true,
      undergroundBlindness: true,
      oreDensityMult: 1.3,
      waveTempoMult: 0.75
    };
  }

  /**
   * Tworzy gotowy, przyjazny poligon szkoleniowy ze startową osadą,
   * kilkoma mieszkańcami, obroną na wschodzie oraz solidnym zapasem Koron,
   * żeby gracz mógł od razu przetestować każdą mechanikę z 9 kroków.
   */
  function bootstrapTutorialSandbox() {
    const sw = window.KoloniaSwiat;
    const ecoMod = window.KoloniaEkonomia;
    const obrMod = window.KoloniaObrona;
    const catMod = window.KoloniaObronaKatalog;
    const uMod = window.KoloniaJednostki;
    const aiMod = window.KoloniaAI;
    const physMod = window.KoloniaFizykaChwyt;

    const worldCfg = createTutorialWorldConfig();
    const world = sw ? sw.createWorld(worldCfg) : null;
    const economy = ecoMod
      ? ecoMod.createEconomyState({
          difficulty: 'easy',
          wood: 160,
          stone: 120,
          ore: 45,
          food: 160,
          crowns: 480
        })
      : null;

    const defense = obrMod
      ? obrMod.createDefenseState({ waveTempoMult: 0.75 })
      : null;

    if (defense) {
      // Gwarantujemy minimum 2 opóźnienia w fali tutorialowej, aby krok 7 był zawsze wykonalny
      defense.delays.limitForWave = 3;
      defense.delays.usedForWave = 0;
      defense.delays.remainingForWave = 3;
      defense.prepRemainingSec = 180;
      defense.prepTotalSec = 180;
    }

    const ai = aiMod ? aiMod.createAiState({ sessionId: 'tutorial_sandbox' }) : null;
    const physics = physMod ? physMod.createPhysicsState() : null;
    const units = [];

    // Rozstawienie startowej infrastruktury szkoleniowej na powierzchni
    if (world && catMod && sw) {
      const placeInstant = (blockId, gx) => {
        const def = catMod.getBlock(blockId);
        if (!def) return null;
        const clampedX = Math.max(world.kingZone.endX + 2, Math.min(world.enemySpawnZone.startX - 6, gx));
        const gy = (world.surfaceY[clampedX] || 24) - 1;
        const inst = catMod.createBlockInstance(blockId, {
          gridX: clampedX,
          gridY: gy,
          isUnderConstruction: false
        });
        sw.registerStructureOnGrid(world, inst, def);
        return inst;
      };

      placeInstant('cottage_beds', 16);
      placeInstant('farm_wheat', 20);
      placeInstant('market_stall', 25);
      placeInstant('wall_wood', 32);
      placeInstant('wall_wood', 33);
      placeInstant('gate_wood', 34);
    }

    // Startowa załoga poligonu (budowniczy, rolnik, górnik, pikinier, łucznik)
    if (uMod && world) {
      const spawnUnit = (unitId, gx) => {
        const clampedX = Math.max(10, Math.min(world.width - 12, gx));
        const gy = (world.surfaceY[clampedX] || 24) - 1;
        units.push(uMod.createUnitInstance(unitId, { x: clampedX, y: gy }));
      };
      spawnUnit('peasant_worker', 17);
      spawnUnit('farmer', 21);
      spawnUnit('miner', 24);
      spawnUnit('pikeman', 31);
      spawnUnit('archer', 29);
    }

    if (ecoMod && economy && world) {
      ecoMod.reconcileHousingAndAssignments(economy, world, units);
      ecoMod.evaluateProgressionUnlocks(economy);
    }

    return {
      isTutorialSandbox: true,
      world,
      economy,
      defense,
      ai,
      physics,
      units
    };
  }

  // -------------------------------------------------------------------------
  // [04] ZAPIS I ODCZYT POSTĘPU UKOŃCZENIA TUTORIALU (localStorage)
  // -------------------------------------------------------------------------
  function loadSavedProgress() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return { completed: false, completedStepIds: [], lastStepIndex: 0, completedAt: null };
      }
      const parsed = JSON.parse(raw);
      return {
        completed: Boolean(parsed.completed),
        completedStepIds: Array.isArray(parsed.completedStepIds) ? parsed.completedStepIds : [],
        lastStepIndex: Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, Number(parsed.lastStepIndex) || 0)),
        completedAt: parsed.completedAt || null
      };
    } catch (_err) {
      return { completed: false, completedStepIds: [], lastStepIndex: 0, completedAt: null };
    }
  }

  function saveProgress(data) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        v: SCHEMA_VERSION,
        completed: Boolean(data.completed),
        completedStepIds: Array.isArray(data.completedStepIds) ? data.completedStepIds : [],
        lastStepIndex: Number(data.lastStepIndex) || 0,
        completedAt: data.completedAt || null
      }));
    } catch (_err) {
      // Ignorujemy blokadę zapisu w trybie prywatnym
    }
  }

  // -------------------------------------------------------------------------
  // [05] BEZPIECZNA MIGAWKA I PRZYWRACANIE AKTYWNEJ KOLONII (POWRÓT W GRZE)
  // -------------------------------------------------------------------------
  /**
   * Przechowuje referencję (lub serializowaną kopię, jeśli dostępny jest
   * moduł KoloniaZapis) aktywnej rozgrywki gracza, gdy ten wraca do tutorialu
   * w trakcie gry, tak aby po zakończeniu lekcji kolonia wróciła bez żadnej straty.
   */
  function createSessionBackup(liveSession) {
    if (!liveSession) return null;
    const saveMod = window.KoloniaZapis;
    if (saveMod && typeof saveMod.createSavePayload === 'function') {
      try {
        return {
          mode: 'serialized',
          payload: saveMod.createSavePayload(liveSession),
          camera: liveSession.camera ? Object.assign({}, liveSession.camera) : null,
          uiMode: liveSession.uiMode || 'build'
        };
      } catch (_err) {
        // Fallback do bezpośredniej referencji w pamięci
      }
    }
    return {
      mode: 'memory_ref',
      sessionRef: liveSession
    };
  }

  function restoreSessionFromBackup(backup) {
    if (!backup) return null;
    if (backup.mode === 'serialized' && window.KoloniaZapis && typeof window.KoloniaZapis.restoreFromPayload === 'function') {
      const restored = window.KoloniaZapis.restoreFromPayload(backup.payload);
      if (restored && restored.ok && restored.session) {
        if (backup.camera) restored.session.camera = Object.assign({}, backup.camera);
        if (backup.uiMode) restored.session.uiMode = backup.uiMode;
        return restored.session;
      }
    }
    return backup.sessionRef || null;
  }

  // -------------------------------------------------------------------------
  // [06] SILNIK SESJI TUTORIALU (CELE NA ŻYWO, SKOKI MIĘDZY LEKCJAMI)
  // -------------------------------------------------------------------------
  function createTutorialController(options = {}) {
    const mode = options.mode === TUTORIAL_MODES.IN_GAME_RETURN
      ? TUTORIAL_MODES.IN_GAME_RETURN
      : TUTORIAL_MODES.STANDALONE;
    const saved = loadSavedProgress();

    const state = {
      active: true,
      mode,
      stepIndex: Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, Number(options.startStepIndex != null ? options.startStepIndex : 0))),
      objectiveCounts: {}, // objId -> liczba zaliczeń
      completedSteps: new Set(saved.completedStepIds),
      allFinished: false,
      minimized: false,
      chaptersOpen: false,
      backup: options.liveSessionToPreserve ? createSessionBackup(options.liveSessionToPreserve) : null,
      listeners: new Set()
    };

    function getCurrentStep() {
      return TUTORIAL_STEPS[state.stepIndex] || TUTORIAL_STEPS[0];
    }

    function isObjectiveDone(obj) {
      const cur = state.objectiveCounts[obj.id] || 0;
      return cur >= (obj.required || 1);
    }

    function isStepDone(step) {
      if (!step) return false;
      if (state.completedSteps.has(step.id)) return true;
      return step.objectives.every((obj) => isObjectiveDone(obj));
    }

    function persistProgress() {
      const completedAll = TUTORIAL_STEPS.every((s) => state.completedSteps.has(s.id));
      saveProgress({
        completed: completedAll || saved.completed,
        completedStepIds: Array.from(state.completedSteps),
        lastStepIndex: state.stepIndex,
        completedAt: completedAll ? new Date().toISOString() : saved.completedAt
      });
    }

    function emitChange(reason) {
      const snap = getSnapshot();
      state.listeners.forEach((fn) => {
        try { fn(snap, reason); } catch (_err) {}
      });
    }

    function jumpToStep(idx) {
      const clamped = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, Number(idx) || 0));
      state.stepIndex = clamped;
      state.allFinished = false;
      state.chaptersOpen = false;
      persistProgress();
      emitChange('step_changed');

      const step = getCurrentStep();
      if (typeof options.onStepFocus === 'function') {
        options.onStepFocus(step);
      }
      return step;
    }

    function nextStep() {
      const cur = getCurrentStep();
      state.completedSteps.add(cur.id);
      if (state.stepIndex < TUTORIAL_STEPS.length - 1) {
        state.stepIndex += 1;
        persistProgress();
        emitChange('step_advanced');
        if (typeof options.onStepFocus === 'function') {
          options.onStepFocus(getCurrentStep());
        }
      } else {
        state.allFinished = true;
        persistProgress();
        emitChange('tutorial_completed');
      }
    }

    function prevStep() {
      if (state.stepIndex > 0) {
        jumpToStep(state.stepIndex - 1);
      }
    }

    /**
     * Główny punkt wpinany w kontroler gry (gra-kolonia.js):
     * każda akcja gracza (ruch kamery, zlecenie kopania, budowa, wyrwanie bloku,
     * ulepszenie mieszkańca, opóźnienie fali, najemnik, naprawa) trafia tutaj
     * i na żywo odhacza cele aktywnego kroku tutorialu.
     */
    function notifyAction(eventType, payload = {}) {
      if (!state.active || state.allFinished) return false;
      const step = getCurrentStep();
      if (!step) return false;

      let matchedAny = false;
      for (let i = 0; i < step.objectives.length; i++) {
        const obj = step.objectives[i];
        if (obj.event !== eventType) continue;
        if (obj.filterMatch && payload.filter !== obj.filterMatch) continue;
        if (isObjectiveDone(obj)) continue;

        state.objectiveCounts[obj.id] = (state.objectiveCounts[obj.id] || 0) + 1;
        matchedAny = true;
      }

      // Specjalny przypadek ostatniego kroku: jeśli fala przeszła bez żadnych zniszczeń,
      // zaliczamy opcjonalny cel „Napraw wszystko”, żeby gracz nie utknął.
      if (eventType === TUTORIAL_EVENTS.WAVE_WON && step.id === 'step_repair_and_adaptive_ai') {
        const hasDamage = Boolean(payload && payload.hasDamageToRepair);
        if (!hasDamage) {
          step.objectives.forEach((obj) => {
            if (obj.optionalIfZeroDamage) {
              state.objectiveCounts[obj.id] = obj.required || 1;
              matchedAny = true;
            }
          });
        }
      }

      if (matchedAny) {
        if (step.objectives.every((obj) => isObjectiveDone(obj))) {
          state.completedSteps.add(step.id);
          persistProgress();
        }
        emitChange('objective_updated');
      }
      return matchedAny;
    }

    function getSnapshot() {
      const step = getCurrentStep();
      const doneCount = TUTORIAL_STEPS.filter((s) => state.completedSteps.has(s.id)).length;
      return {
        active: state.active,
        mode: state.mode,
        stepIndex: state.stepIndex,
        totalSteps: TUTORIAL_STEPS.length,
        completedCount: doneCount,
        progressPct: Math.round((doneCount / TUTORIAL_STEPS.length) * 100),
        allFinished: state.allFinished,
        minimized: state.minimized,
        chaptersOpen: state.chaptersOpen,
        hasPreservedSession: Boolean(state.backup),
        step,
        stepDone: isStepDone(step),
        objectives: step.objectives.map((o) => ({
          id: o.id,
          label: o.label,
          done: isObjectiveDone(o),
          current: Math.min(o.required || 1, state.objectiveCounts[o.id] || 0),
          required: o.required || 1
        })),
        chapters: TUTORIAL_STEPS.map((s) => ({
          index: s.index,
          id: s.id,
          chapter: s.chapter,
          completed: state.completedSteps.has(s.id),
          current: s.index === state.stepIndex
        }))
      };
    }

    function exitTutorial() {
      state.active = false;
      persistProgress();
      const restoredSession = restoreSessionFromBackup(state.backup);
      emitChange('exited');
      return {
        mode: state.mode,
        restoredSession
      };
    }

    return {
      notifyAction,
      nextStep,
      prevStep,
      jumpToStep,
      getCurrentStep,
      getSnapshot,
      setMinimized(val) {
        state.minimized = Boolean(val);
        emitChange('ui_toggled');
      },
      toggleChapters() {
        state.chaptersOpen = !state.chaptersOpen;
        emitChange('ui_toggled');
      },
      subscribe(fn) {
        if (typeof fn === 'function') state.listeners.add(fn);
        return () => state.listeners.delete(fn);
      },
      exitTutorial
    };
  }

  // -------------------------------------------------------------------------
  // [07] NAKŁADKA UI PRZEWODNIKA (KARTA LEKCJI, SPIS ROZDZIAŁÓW, PODPOWIEDZI)
  // -------------------------------------------------------------------------
  function mountTutorialOverlay(container, controller, callbacks = {}) {
    if (!container || !controller) return null;
    ensureStyles();

    const dock = document.createElement('div');
    dock.className = 'kol-tut-dock';
    container.appendChild(dock);

    function render() {
      const snap = controller.getSnapshot();
      dock.classList.toggle('is-minimized', snap.minimized);

      const exitLabel = snap.mode === TUTORIAL_MODES.IN_GAME_RETURN
        ? 'Wróć do mojej kolonii'
        : 'Zakończ i przejdź do menu';

      const headerHtml = `
        <div class="kol-tut-head">
          <div class="kol-tut-head-left">
            ${iconSvg('book', 15)}
            <span>Tutorial (${snap.stepIndex + 1}/${snap.totalSteps})</span>
          </div>
          <div class="kol-tut-head-btns">
            <button type="button" class="kol-tut-icon-btn" title="Spis lekcji" data-tut-act="toggle-chapters">${iconSvg('list', 14)}</button>
            <button type="button" class="kol-tut-icon-btn" title="Zwiń lub rozwiń" data-tut-act="toggle-min">${iconSvg('minimize', 14)}</button>
            <button type="button" class="kol-tut-icon-btn" title="${escHtml(exitLabel)}" data-tut-act="exit">${iconSvg('close', 14)}</button>
          </div>
        </div>
        <div class="kol-tut-progress-bar">
          <div class="kol-tut-progress-fill" style="width:${snap.progressPct}%"></div>
        </div>
      `;

      if (snap.minimized) {
        dock.innerHTML = headerHtml + `
          <div class="kol-tut-body" style="padding:8px 12px;">
            <div style="font-size:12px;color:#cbd5e1;">${escHtml(snap.step.chapter)}</div>
          </div>
        `;
        bindEvents();
        return;
      }

      const returnBanner = snap.mode === TUTORIAL_MODES.IN_GAME_RETURN
        ? `<div class="kol-tut-return-banner">
             Ćwiczysz na bezpiecznym poligonie. Twoja prawdziwa kolonia jest zapisana i wróci nienaruszona po kliknięciu „Wróć do mojej kolonii”.
           </div>`
        : '';

      const chaptersHtml = snap.chaptersOpen
        ? `<div class="kol-tut-chapters-drawer">
             ${snap.chapters.map((ch) => `
               <button type="button" class="kol-tut-ch-btn ${ch.current ? 'is-current' : ''} ${ch.completed ? 'is-completed' : ''}" data-tut-jump="${ch.index}">
                 <span>${escHtml(ch.chapter)}</span>
                 <span>${ch.completed ? iconSvg('check', 13) : ''}</span>
               </button>
             `).join('')}
           </div>`
        : '';

      if (snap.allFinished) {
        dock.innerHTML = headerHtml + `
          <div class="kol-tut-body">
            ${returnBanner}
            ${chaptersHtml}
            <div class="kol-tut-complete-box">
              <div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:14px;margin-bottom:6px;color:#6ee7b7;">
                ${iconSvg('award', 18)} Szkolenie zakończone!
              </div>
              Znasz już kamerę, podziemną mgłę odkrycia, farmy i łóżka, Menu Budowania z filtrami, fizykę chwytu, Menu Interakcji, opóźnianie fal, najemników oraz „Napraw wszystko”. Do dowolnej lekcji możesz wrócić w każdej chwili z menu lub z ustawień gry.
            </div>
            <div class="kol-tut-footer">
              <button type="button" class="kol-tut-btn" data-tut-act="restart">Powtórz od 1. lekcji</button>
              <button type="button" class="kol-tut-btn kol-tut-btn-finish" data-tut-act="exit">${escHtml(exitLabel)}</button>
            </div>
          </div>
        `;
        bindEvents();
        return;
      }

      const objectivesHtml = snap.objectives.map((o) => `
        <li class="kol-tut-obj ${o.done ? 'is-done' : ''}">
          <span class="kol-tut-obj-mark">${o.done ? iconSvg('check', 15) : iconSvg('circle', 14)}</span>
          <span>${escHtml(o.label)}</span>
        </li>
      `).join('');

      const nextBtnText = snap.stepIndex === snap.totalSteps - 1
        ? 'Zakończ szkolenie'
        : (snap.stepDone ? 'Następna lekcja' : 'Pomiń krok');

      dock.innerHTML = headerHtml + `
        <div class="kol-tut-body">
          ${returnBanner}
          ${chaptersHtml}
          <div class="kol-tut-chapter">${escHtml(snap.step.chapter)}</div>
          <h3 class="kol-tut-title">${escHtml(snap.step.title)}</h3>
          <p class="kol-tut-summary">${escHtml(snap.step.summary)}</p>
          <div class="kol-tut-hint">${escHtml(snap.step.hint)}</div>
          <ul class="kol-tut-obj-list">${objectivesHtml}</ul>

          <div class="kol-tut-footer">
            <div style="display:flex;gap:5px;">
              <button type="button" class="kol-tut-btn" data-tut-act="prev" ${snap.stepIndex === 0 ? 'disabled' : ''}>
                ${iconSvg('chevron-left', 14)} Wstecz
              </button>
              <button type="button" class="kol-tut-btn" title="Skieruj kamerę na obszar zadania" data-tut-act="focus">
                ${iconSvg('target', 14)} Pokaż
              </button>
            </div>
            <button type="button" class="kol-tut-btn ${snap.stepDone ? 'kol-tut-btn-finish' : 'kol-tut-btn-primary'}" data-tut-act="next">
              ${escHtml(nextBtnText)} ${iconSvg('chevron-right', 14)}
            </button>
          </div>
        </div>
      `;

      bindEvents();
    }

    function bindEvents() {
      dock.querySelectorAll('[data-tut-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.getAttribute('data-tut-act');
          if (act === 'toggle-chapters') {
            controller.toggleChapters();
          } else if (act === 'toggle-min') {
            controller.setMinimized(!controller.getSnapshot().minimized);
          } else if (act === 'prev') {
            controller.prevStep();
          } else if (act === 'next') {
            controller.nextStep();
          } else if (act === 'restart') {
            controller.jumpToStep(0);
          } else if (act === 'focus') {
            if (typeof callbacks.onFocusStep === 'function') {
              callbacks.onFocusStep(controller.getCurrentStep());
            }
          } else if (act === 'exit') {
            const res = controller.exitTutorial();
            destroy();
            if (typeof callbacks.onExit === 'function') {
              callbacks.onExit(res);
            }
          }
        });
      });

      dock.querySelectorAll('[data-tut-jump]').forEach((btn) => {
        btn.addEventListener('click', () => {
          controller.jumpToStep(Number(btn.getAttribute('data-tut-jump')));
        });
      });
    }

    const unsubscribe = controller.subscribe(() => render());
    render();

    function destroy() {
      unsubscribe();
      if (dock.parentNode) dock.parentNode.removeChild(dock);
    }

    return { render, destroy };
  }

  // -------------------------------------------------------------------------
  // [08] PUBLICZNE API MODUŁU window.KoloniaTutorial
  // -------------------------------------------------------------------------
  window[NAMESPACE] = Object.freeze({
    SCHEMA_VERSION,
    TUTORIAL_EVENTS,
    TUTORIAL_MODES,
    TUTORIAL_STEPS,
    createTutorialWorldConfig,
    bootstrapTutorialSandbox,
    loadSavedProgress,
    createSessionBackup,
    restoreSessionFromBackup,
    createTutorialController,
    mountTutorialOverlay
  });
})();
