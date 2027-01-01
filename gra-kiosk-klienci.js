/* ==========================================================================
   MECEPY GRY — Kiosk Mecepy (Symulator Kiosku 2D): Silnik Klientów HD v3.7
   Plik: gra-kiosk-klienci.js (v3.7 — Część 1/3: Poziomy, 12 Charakterów,
   Rozszerzony Katalog Wyglądu HD [21 ubrań, 24 fryzury, 19 nakryć głowy,
   10 okularów, 11 dodatków na szyję, 13 znaków twarzy, 10 zarostów] oraz
   16 Stałych Bywalców Osiedla)
   Zachowane 100% funkcji z v3.4 FINAL + pełna obsługa 79 towarów v3.6
   Wymaga: window.KioskDane (gra-kiosk-dane.js v3.6)
   Zero emoji · 100% Canvas 2D
   Eksport globalny: window.KioskKlienci
   ========================================================================== */
(function () {
  'use strict';

  function D() { return window.KioskDane; }
  function P() { return window.KioskProdukty || null; }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function randInt(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function chance(p) { return Math.random() < p; }

  function rRect(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r || 0, w * 0.5, h * 0.5));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function getAllProductsSafe() {
    const prodMod = P();
    if (prodMod && typeof prodMod.getAllProducts === 'function') return prodMod.getAllProducts();
    return D().PRODUCTS;
  }

  function getProductByIdSafe(id) {
    const prodMod = P();
    if (prodMod && typeof prodMod.getProductById === 'function') {
      const p = prodMod.getProductById(id);
      if (p) return p;
    }
    return D().PRODUCT_MAP.get(id) || null;
  }

  // =========================================================================
  // 1. POZIOMY KLIENTÓW, 12 CHARAKTERÓW (PERSONALITIES) I KATALOG WYGLĄDU HD
  // =========================================================================
  const CLIENT_TIERS = Object.freeze([
    {
      tier: 1, id: 'casual', label: 'Przechodzień', badgeCol: '#94a3b8',
      minItems: 1, maxItems: 2, cardChance: 0.22,
      tipBaseGr: 65, strictChange: false, fuzzyRate: 0.62
    },
    {
      tier: 2, id: 'regular', label: 'Stały Bywalec', badgeCol: '#22c55e',
      minItems: 1, maxItems: 3, cardChance: 0.35,
      tipBaseGr: 175, strictChange: false, fuzzyRate: 0.52
    },
    {
      tier: 3, id: 'rush', label: 'Krawat / Korpo', badgeCol: '#38bdf8',
      minItems: 2, maxItems: 4, cardChance: 0.66,
      tipBaseGr: 380, strictChange: true, fuzzyRate: 0.40
    },
    {
      tier: 4, id: 'vip', label: 'Gość Specjalny', badgeCol: '#f59e0b',
      minItems: 3, maxItems: 4, cardChance: 0.46,
      tipBaseGr: 680, strictChange: true, fuzzyRate: 0.36
    }
  ]);

  const PERSONALITIES = Object.freeze({
    chatty: {
      id: 'chatty', label: 'Gaduła', color: '#f59e0b', smallTalkRate: 0.80,
      openers: ['To ja poproszę', 'Wezmę sobie dzisiaj', 'Niech mi pan poda', 'A wezmę jeszcze'],
      intros: [
        'Dzień dobry! Słyszał pan, że pod czwórką znowu remontują klatkę od rana?',
        'Dzień dobry serdecznie! Ale dziś na osiedlu głośno, ledwo się przecisnąłem.',
        'Hej! Fajna muzyka leci w tym radiu, od razu człowiek ma lepszy humor.'
      ],
      byeHappy: ['Dziękuję pięknie, udanego dnia! Do zobaczenia jutro!', 'Złoty człowiek za ladą, trzymaj się ciepło!'],
      byeYellow: ['No nie do końca o to mi chodziło, ale nie będę marudzić — dzięki!'],
      byeNoStock: ['Oj, szkoda! To przejdę się kawałek dalej, pa!']
    },
    sleepy: {
      id: 'sleepy', label: 'Zaspany', color: '#818cf8', smallTalkRate: 0.55,
      openers: ['Eee... poproszę', 'Daj mi proszę', 'Wezmę tylko', 'Uff... poproszę'],
      intros: [
        'Bry... spałem może ze trzy godziny, oczy mi się same zamykają.',
        'Cześć... ratuj, bo bez czegoś z kiosku nie dotrwam do wieczora.',
        'Dzień dobry... ledwo widzę co stoi na półkach, ciężka noc była.'
      ],
      byeHappy: ['Ratujesz mi życie, dzięki... narazie.', 'Dzięki wielkie, może teraz się obudzę.'],
      byeYellow: ['Eee, w sumie obojętne, byle przeżyć dzień... dzięki.'],
      byeNoStock: ['Aaa, trudno... może później wpadnę.']
    },
    grumpy: {
      id: 'grumpy', label: 'Maruda', color: '#f87171', smallTalkRate: 0.60,
      openers: ['Podaj pan', 'Poproszę szybko', 'Biorę tylko', 'Niech pan da'],
      intros: [
        'Dzień dobry. Wszystko teraz takie drogie, a w sklepach wiecznie czegoś brak.',
        'Witam. Znowu wiatr wieje prosto w oczy na tym przystanku.',
        'Dzień dobry. Mam nadzieję, że dzisiaj wszystko jest na stanie.'
      ],
      byeHappy: ['No, chociaż tutaj obsługa jak należy. Do widzenia.', 'Sprawnie poszło, dziękuję.'],
      byeYellow: ['Ech, niech już będzie, nie mam siły się kłócić.'],
      byeNoStock: ['No jasne, jak zwykle brakuje... Do widzenia.']
    },
    polite: {
      id: 'polite', label: 'Kulturalny', color: '#34d399', smallTalkRate: 0.58,
      openers: ['Poproszę uprzejmie', 'Czy mógłbym prosić o', 'Chętnie wezmę', 'Poproszę serdecznie'],
      intros: [
        'Dzień dobry! Jak miło, że jeszcze działają takie porządne kioski na osiedlu.',
        'Witam serdecznie! Bardzo ładnie tu dziś u pana na półkach.',
        'Dzień dobry! Nie spieszy mi się, proszę spokojnie.'
      ],
      byeHappy: ['Bardzo dziękuję, resztę proszę zachować! Miłej zmiany!', 'Przesympatyczna obsługa, do zobaczenia!'],
      byeYellow: ['Dziękuję, to też świetnie się sprawdzi!'],
      byeNoStock: ['Nic nie szkodzi, zajrzę następnym razem. Wszystkiego dobrego!']
    },
    hurried: {
      id: 'hurried', label: 'W biegu', color: '#38bdf8', smallTalkRate: 0.25,
      openers: ['Szybciutko poproszę', 'Biorę od razu', 'Na szybko poproszę', 'Poproszę migiem'],
      intros: [
        'Hej, zaraz mi ucieknie autobus, załatwmy to sprawnie!',
        'Dzień dobry, mam dosłownie minutę między spotkaniami.'
      ],
      byeHappy: ['Błyskawicznie! Wielkie dzięki, lecę!', 'Ekspresowa obsługa, szacunek!'],
      byeYellow: ['Dobra, biorę co jest, nie ma czasu!'],
      byeNoStock: ['Aj, szkoda — muszę biec, cześć!']
    },
    alt: {
      id: 'alt', label: 'Alt / Rock', color: '#c084fc', smallTalkRate: 0.55,
      openers: ['Siema, biorę', 'Wrzuć mi proszę', 'Poproszę', 'Wezmę dzisiaj'],
      intros: [
        'Siema! Ten kiosk ma lepszy klimat niż wszystkie sieciówki razem wzięte.',
        'Hej! Fajne brzmienie leci z tego starego radia, klimat jak z kasety.',
        'Cześć! Wpadłem po drodze z próby, zgłodniałem jak wilk.'
      ],
      byeHappy: ['Elegancko, szacun za obsługę! Trzymaj się!', 'Sztos, wielkie dzięki! Na razie!'],
      byeYellow: ['W sumie spoko, też może być. Dzięki!'],
      byeNoStock: ['Luz, nie ma spiny — wpadnę jutro!']
    },
    prl_oldschool: {
      id: 'prl_oldschool', label: 'Stara Gwardia', color: '#eab308', smallTalkRate: 0.68,
      openers: ['Panie kierowniku, poproszę', 'Podaj no proszę', 'Wezmę jak dawniej', 'Poproszę'],
      intros: [
        'Czołem! Za dawnych lat w Ruchu to kolejka stała od szóstej rano!',
        'Dzień dobry! Porządna budka, boazeria jak u mnie w przedpokoju.',
        'Witam! Dobrze, że tu jeszcze normalnie można pogadać z człowiekiem.'
      ],
      byeHappy: ['I tak trzymać, wzorowa robota! Z fartem!', 'Dziękuję pięknie, porządna firma!'],
      byeYellow: ['Eee, za moich czasów było inaczej, ale wezmę.'],
      byeNoStock: ['Trudno, pewnie dostawa jeszcze nie dojechała. Bywaj!']
    },
    chill_regular: {
      id: 'chill_regular', label: 'Luzak', color: '#4ade80', smallTalkRate: 0.50,
      openers: ['Siemanko, wezmę', 'Poproszę', 'Biorę', 'Rzuć proszę'],
      intros: [
        'Siemanko! Spokojny dzień dzisiaj, co? Bez nerwów.',
        'Hej, wpadłem na małe zakupy pod blokiem.',
        'Cześć! Dobrze, że Bank Mecepy jeszcze działa, haha.'
      ],
      byeHappy: ['Dzięki mordeczko, miłego dnia!', 'Super sprawa, do zobaczenia!'],
      byeYellow: ['Spoko, też da radę — dzięki!'],
      byeNoStock: ['Nie ma problemu, zajrzę później!']
    },
    // --- 4 NOWE CHARAKTERY (v3.7) ---
    paranoid: {
      id: 'paranoid', label: 'Podejrzliwy', color: '#fb923c', smallTalkRate: 0.64,
      openers: ['Tylko bez kamer... poproszę', 'Podaj pan dyskretnie', 'Wezmę szybko', 'Poproszę, ale bez pytań'],
      intros: [
        'Dzień dobry... widział pan ten autobus bez numeru? Już trzeci raz tu przejeżdża!',
        'Pssst... mam nadzieję, że ten skaner nie zapisuje danych do centrali.',
        'Cześć. Wolę płacić w budce pod blokiem, w marketach wszystko śledzą.'
      ],
      byeHappy: ['Uczciwa transakcja, zero śladu. Dziękuję!', 'Szacunek za dyskrecję, trzymaj się!'],
      byeYellow: ['Hmm... podejrzanie podobne, ale niech już będzie.'],
      byeNoStock: ['Wiedziałem, że wykupili przed nami... Do widzenia.']
    },
    gamer: {
      id: 'gamer', label: 'Gracz / Nerd', color: '#22d3ee', smallTalkRate: 0.58,
      openers: ['Potrzebuję lootu — poproszę', 'Daj proszę na szybkiego', 'Do ekwipunku wrzucę', 'Poproszę'],
      intros: [
        'Siema! Zrobiłem przerwę między rundkami, muszę odnowić manę.',
        'Hej! Ten kiosk ma lepszy interfejs niż połowa nowych gier, haha!',
        'Cześć! Wyskoczyłem na sekundę po zapasy na nocny rajd ze znajomymi.'
      ],
      byeHappy: ['GG WP, dzięki za sprawną obsługę!', 'Szybki loot, lecę dalej — dzięki!'],
      byeYellow: ['Może nie tier S, ale w ekwipunku się przyda — dzięki!'],
      byeNoStock: ['O nie, zrespawni się pewnie jutro — cześć!']
    },
    romantic: {
      id: 'romantic', label: 'Rozmarzony', color: '#f472b6', smallTalkRate: 0.62,
      openers: ['Poproszę z uśmiechem', 'Może wezmę dzisiaj', 'Sprawię sobie dzisiaj', 'Poproszę'],
      intros: [
        'Dzień dobry! Jak pięknie światło dziś pada na te stare bloki, prawda?',
        'Cześć! Lubię ten zapach papieru, gazet i kawy przy okienku.',
        'Hej! Idealna pogoda na długi spacer po osiedlu.'
      ],
      byeHappy: ['Dziękuję z całego serca, cudownego dnia!', 'Ale miło się tu robi zakupy, do zobaczenia!'],
      byeYellow: ['Niespodzianki też mają swój urok — dziękuję!'],
      byeNoStock: ['Może to znak, żeby poszukać szczęścia gdzie indziej — pa!']
    },
    sporty: {
      id: 'sporty', label: 'Sportowiec', color: '#a3e635', smallTalkRate: 0.45,
      openers: ['Po treningu poproszę', 'Szybki zastrzyk energii — poproszę', 'Biorę', 'Poproszę'],
      intros: [
        'Cześć! Właśnie zrobiłem dyszkę po parku, trzeba uzupełnić zapasy!',
        'Siemanko! Forma sama się nie zrobi, ale małe zakupy po drodze zawsze wchodzą.',
        'Hej! Świetne tempo masz dzisiaj przy kasie — pełna profeska!'
      ],
      byeHappy: ['Elegancko, rekord życiowy obsługi! Trzymaj formę!', 'Dzięki wielkie, lecę na rozciąganie!'],
      byeYellow: ['Spoko zamiennik, makro się jakoś zepnie — dzięki!'],
      byeNoStock: ['Okej, to pobiegnę jeszcze kawałek dalej — cześć!']
    }
  });

  const PERSONALITY_KEYS = Object.freeze(Object.keys(PERSONALITIES));

  const NAMES_M = Object.freeze([
    'Janusz', 'Marek', 'Piotr', 'Kamil', 'Tomasz', 'Krzysztof', 'Bartosz', 'Michał',
    'Dawid', 'Rafał', 'Zbigniew', 'Tadeusz', 'Kacper', 'Mateusz', 'Szymon', 'Andrzej',
    'Patryk', 'Wiesław', 'Grzegorz', 'Łukasz', 'Filip', 'Oskar', 'Sławomir', 'Roman',
    'Dariusz', 'Wojciech', 'Marcin', 'Maciej', 'Dominik', 'Hubert', 'Sebastian', 'Artur',
    'Mikołaj', 'Jakub', 'Ryszard', 'Mirosław', 'Henryk', 'Karol', 'Igor', 'Antoni'
  ]);
  const NAMES_F = Object.freeze([
    'Grażyna', 'Anna', 'Katarzyna', 'Zuzanna', 'Julia', 'Maja', 'Agnieszka', 'Halina',
    'Weronika', 'Karolina', 'Natalia', 'Bożena', 'Eliza', 'Martyna', 'Paulina', 'Beata',
    'Magdalena', 'Oliwia', 'Joanna', 'Irena', 'Aleksandra', 'Nikola', 'Danuta', 'Kinga',
    'Wiktoria', 'Kamila', 'Monika', 'Dorota', 'Barbara', 'Sylwia', 'Klaudia', 'Emilia',
    'Justyna', 'Patrycja', 'Ewelina', 'Alicja', 'Laura', 'Milena', 'Renata', 'Teresa'
  ]);
  const SURNAMES = Object.freeze([
    'Kowalski', 'Nowak', 'Wiśniewski', 'Wójcik', 'Kamiński', 'Lewandowski', 'Zieliński',
    'Szymański', 'Woźniak', 'Dąbrowski', 'Kozłowski', 'Jankowski', 'Mazur', 'Kwiatkowski',
    'Krawczyk', 'Piotrowski', 'Grabowski', 'Pawłowski', 'Michalski', 'Król', 'Wieczorek',
    'Wróbel', 'Stępień', 'Malinowski', 'Bąk', 'Dudek', 'Górski', 'Sikora', 'Sobczak',
    'Baran', 'Rutkowski', 'Szewczyk', 'Olszewski', 'Jaworski', 'Adamczyk', 'Zając',
    'Tomaszewski', 'Kaczmarek', 'Czarnecki', 'Walczak', 'Lis', 'Kubiak', 'Sadowski'
  ]);

  const SKIN_TONES = Object.freeze([
    { base: '#fce0cc', hi: '#fff1e6', shade: '#deb090', blush: '#f29b9b', ear: '#e8bc9e' },
    { base: '#f5cfb2', hi: '#fde5d2', shade: '#d19e78', blush: '#e88d8d', ear: '#dfaf8c' },
    { base: '#edc09a', hi: '#f9d8bc', shade: '#c48c62', blush: '#df837d', ear: '#d49d74' },
    { base: '#e2ad82', hi: '#f1c7a4', shade: '#b5784d', blush: '#cf746d', ear: '#c58a5e' },
    { base: '#c98e62', hi: '#dea77d', shade: '#945b34', blush: '#b55d55', ear: '#aa6f46' },
    { base: '#a66e46', hi: '#be865d', shade: '#734222', blush: '#944a42', ear: '#875330' },
    { base: '#7d4d2d', hi: '#98633f', shade: '#4f2c15', blush: '#753832', ear: '#633a1f' },
    { base: '#f7dfd4', hi: '#fff0ea', shade: '#d6afa0', blush: '#f095a4', ear: '#e3c0b2' },
    { base: '#f2c6a6', hi: '#ffe0c8', shade: '#c9936d', blush: '#e99288', ear: '#d9a47e' },
    { base: '#d99e73', hi: '#ebb68f', shade: '#a46941', blush: '#c76c62', ear: '#b87d54' }
  ]);

  const HAIR_COLORS = Object.freeze([
    { base: '#18181b', hi: '#4b4b55', dark: '#09090b' }, // 0 czarny
    { base: '#3b2416', hi: '#68422b', dark: '#21130b' }, // 1 ciemnobrązowy
    { base: '#6b4226', hi: '#9a653f', dark: '#452815' }, // 2 kasztanowy
    { base: '#a16227', hi: '#d4934a', dark: '#6b3e14' }, // 3 rudobrązowy
    { base: '#d9a441', hi: '#f7d882', dark: '#9c6e1c' }, // 4 miodowy blond
    { base: '#ebd086', hi: '#fff5c8', dark: '#b5974a' }, // 5 jasny blond
    { base: '#cbd5e1', hi: '#f8fafc', dark: '#64748b' }, // 6 siwy jasny
    { base: '#94a3b8', hi: '#e2e8f0', dark: '#475569' }, // 7 stalowy siwy
    { base: '#be185d', hi: '#f472b6', dark: '#701036' }, // 8 różowy / magenta
    { base: '#2563eb', hi: '#60a5fa', dark: '#1e3a8a' }, // 9 niebieski
    { base: '#7e22ce', hi: '#c084fc', dark: '#4c1d95' }, // 10 fioletowy
    { base: '#0f766e', hi: '#2dd4bf', dark: '#115e59' }, // 11 turkusowy
    { base: '#c2410c', hi: '#fb923c', dark: '#7c2d12' }, // 12 ognisty rudy
    { base: '#b91c1c', hi: '#f87171', dark: '#7f1d1d' }, // 13 wiśniowy
    { base: '#15803d', hi: '#4ade80', dark: '#052e16' }, // 14 szmaragdowy
    { base: '#e2e8f0', hi: '#ffffff', dark: '#94a3b8' }  // 15 srebrno-platynowy
  ]);

  const EYE_COLORS = Object.freeze([
    '#3b2f2f', '#1d4ed8', '#15803d', '#854d0e', '#475569', '#0f766e',
    '#6d28d9', '#b45309', '#0284c7', '#be185d'
  ]);

  const OUTFIT_COLORS = Object.freeze([
    { main: '#1e3a5f', hi: '#2e5890', dark: '#0f2036', accent: '#f59e0b' }, // 0 granat
    { main: '#7f1d1d', hi: '#a92c2c', dark: '#450a0a', accent: '#fde047' }, // 1 bordo
    { main: '#14532d', hi: '#1e7540', dark: '#092e18', accent: '#bbf7d0' }, // 2 zieleń leśna
    { main: '#334155', hi: '#526784', dark: '#1a2332', accent: '#38bdf8' }, // 3 grafit
    { main: '#581c87', hi: '#7d2fc0', dark: '#310e4d', accent: '#f0abfc' }, // 4 fiolet
    { main: '#78350f', hi: '#a44e1b', dark: '#451a03', accent: '#fdba74' }, // 5 brąz
    { main: '#18181b', hi: '#36363e', dark: '#09090b', accent: '#ef4444' }, // 6 czerń
    { main: '#0f766e', hi: '#1aa69b', dark: '#084742', accent: '#99f6e4' }, // 7 morski
    { main: '#9a3412', hi: '#cb4d22', dark: '#541a07', accent: '#fde68a' }, // 8 ceglasty
    { main: '#3f3f46', hi: '#5e5e68', dark: '#222226', accent: '#a7f3d0' }, // 9 stalowy
    { main: '#365314', hi: '#4d7c0f', dark: '#1a2e05', accent: '#fde047' }, // 10 oliwka
    { main: '#ca8a04', hi: '#facc15', dark: '#713f12', accent: '#f8fafc' }, // 11 musztarda/żółty
    { main: '#0369a1', hi: '#38bdf8', dark: '#0c4a6e', accent: '#fef08a' }, // 12 błękit
    { main: '#9d174d', hi: '#ec4899', dark: '#500724', accent: '#fbcfe8' }, // 13 malinowy
    { main: '#ea580c', hi: '#fb923c', dark: '#9a3412', accent: '#fef08a' }, // 14 pomarańczowy rat./bud.
    { main: '#1e293b', hi: '#334155', dark: '#020617', accent: '#4ade80' }  // 15 nocny cyber
  ]);

  const PARTS_CATALOG = Object.freeze({
    builds:     ['slim', 'average', 'broad'],
    faceShapes: ['oval', 'square', 'round', 'long', 'chubby', 'sharp'],
    outfits: [
      'hoodie', 'suit', 'tracksuit', 'puffer', 'trench', 'sweater_prl', 'leather',
      'denim', 'flannel', 'goth_coat', 'bomber', 'band_tee', 'cardigan',
      'vest_hivis', 'hawaiian', 'varsity', 'scrubs', 'jersey', 'poncho_rain',
      'turtleneck', 'overalls'
    ],
    neckwear: [
      'none', 'gold_chain', 'silver_chain', 'pearls', 'choker', 'scarf_knit', 'lanyard',
      'bowtie', 'stethoscope', 'whistle', 'bandana_neck'
    ],
    eyeStyles:  ['normal', 'tired', 'wide', 'narrow', 'cat_eye', 'elderly'],
    noses:      ['button', 'long', 'hooked', 'wide', 'upturned', 'bulbous', 'sharp'],
    beards: [
      'none', 'stubble', 'mustache_prl', 'handlebar', 'goatee', 'full_beard',
      'long_beard', 'soul_patch', 'mutton_chops', 'wizard_beard'
    ],
    hairs: [
      'bald', 'buzz', 'short_side', 'spiky', 'curly_afro', 'long_straight', 'long_wavy',
      'bob', 'ponytail', 'messy', 'mullet_prl', 'mohawk', 'bun', 'combover',
      'bangs_long', 'undercut', 'braids',
      'dreads', 'twintails', 'curtains', 'pompadour', 'shaggy', 'side_shave', 'afro_puffs'
    ],
    glasses: [
      'none', 'round_gold', 'thick_black', 'aviators', 'reading_half', 'cat_glasses',
      'cyber_visor', 'monocle', 'heart_shades', 'sport_wrap'
    ],
    faceMarks: [
      'none', 'freckles', 'bandaid', 'scar', 'beauty_mark', 'blush_heavy',
      'piercing_lip', 'piercing_brow', 'smudge',
      'nose_ring', 'star_sticker', 'tattoo_neck', 'rosy_cold'
    ],
    headwear: [
      'none', 'baseball_cap', 'beanie', 'beret_moher', 'ushanka', 'bucket_hat',
      'headphones', 'cat_ears', 'cat_ears_cyber', 'bandana', 'fedora', 'flat_cap',
      'hard_hat', 'bike_helmet', 'cowboy_hat', 'sun_visor', 'crown_mini', 'hood_up', 'bear_ears'
    ]
  });

  // =========================================================================
  // 2. 16 STAŁYCH BYWALCÓW OSIEDLA (8 DOTYCHCZASOWYCH + 8 NOWYCH v3.7)
  // =========================================================================
  const RECURRING_REGULARS = Object.freeze([
    {
      id: 'reg_halina', badge: 'SĄSIADKA Z 3.', name: 'Halina', surname: 'Kowalska', gender: 'f', age: 68,
      tier: 2, personality: 'chatty',
      preferredItems: ['crossword', 'news_daily', 'tissues', 'tea_hot', 'bag_plastic', 'pickle_jar', 'plasters_pack', 'envelope_c6', 'biscuits_petit', 'bread_roll'],
      fuzzyTemplates: ['press_any', 'sweet_light', 'drink_hot', 'hygiene_care', 'cheap_snack'],
      firstVisitLines: [
        'Dzień dobry! Jestem Halina z trzeciego piętra, tu zaraz za rogiem mieszkam.',
        'Będę tu do pana zaglądać po krzyżówki — w tamtym kiosku zamknęli!'
      ],
      returnVisitLines: [
        'O, dzień dobry znowu! Zrobiłam już całą tamtą krzyżówkę, przyda się świeża!',
        'Dzień dobry! Znowu pani Halina przyszła na ploteczki i drobne zakupy.',
        'A witam, witam! Z okna widziałam, że otwarte, to zeszłam na chwilkę.'
      ],
      appearance: {
        build: 'average', faceShape: 'round', skin: SKIN_TONES[0],
        hair: 'bob', hairColor: HAIR_COLORS[6], beard: 'none',
        eyeStyle: 'elderly', eyeColor: '#1d4ed8', nose: 'button',
        outfit: 'cardigan', outfitColor: OUTFIT_COLORS[4], shirtColor: '#fef3c7',
        neckwear: 'pearls', glasses: 'reading_half', faceMark: 'beauty_mark',
        headwear: 'beret_moher', hatColor: '#7e22ce', wrinkles: 2, earrings: true
      }
    },
    {
      id: 'reg_zbyszek', badge: 'MECHANIK', name: 'Zbyszek', surname: 'Kluczyk', gender: 'm', age: 52,
      tier: 2, personality: 'prl_oldschool',
      preferredItems: ['cig_red', 'matches_box', 'lighter', 'malpka_pure', 'drink_water', 'glue_super', 'padlock_brass', 'air_freshener', 'wet_wipes'],
      fuzzyTemplates: ['cig_strong', 'fire_any', 'drink_cold', 'everyday_any'],
      firstVisitLines: [
        'Czołem! Zbyszek jestem, naprawiam auta w garażach obok przystanku.',
        'Będę wpadał po fajki i coś do picia jak ręce z oleju wytrę.'
      ],
      returnVisitLines: [
        'Czołem kierowniku! Znowu urwałem się na pięć minut spod podnośnika.',
        'Siemano! Zbyszek z garażu — daj no coś na przerwę, bo klucz mi się w rękach ślizga.',
        'No i znowu ja! Dobrze, że masz tu wszystko pod ręką.'
      ],
      appearance: {
        build: 'broad', faceShape: 'square', skin: SKIN_TONES[2],
        hair: 'buzz', hairColor: HAIR_COLORS[7], beard: 'mustache_prl',
        eyeStyle: 'narrow', eyeColor: '#475569', nose: 'bulbous',
        outfit: 'denim', outfitColor: OUTFIT_COLORS[0], shirtColor: '#e2e8f0',
        neckwear: 'none', glasses: 'none', faceMark: 'smudge',
        headwear: 'flat_cap', hatColor: '#334155', wrinkles: 1, earrings: false
      }
    },
    {
      id: 'reg_darek', badge: 'OSIEDLOWY METAL', name: 'Darek', surname: 'Struna', gender: 'm', age: 23,
      tier: 2, personality: 'alt',
      preferredItems: ['energy_classic', 'drink_cola', 'chips_paprika', 'lighter', 'bar_choco', 'cig_red', 'cassette_mix', 'earbuds_wired', 'mint_pastilles'],
      fuzzyTemplates: ['drink_cold', 'salty_snack', 'sweet_choco', 'hobby_any'],
      firstVisitLines: [
        'Siema! Darek jestem, mieszkam klatkę dalej — pewnie słyszałeś czasem gitarę z okna.',
        'Fajny macie klimat w tej budce, będę tu częstym gościem!'
      ],
      returnVisitLines: [
        'Siema znowu! Kończymy właśnie próbę i trzeba uzupełnić zapasy.',
        'Cześć! Stary, to radio naprawdę robi robotę, daj mi coś na wieczór.',
        'Elo! Darek wpada po standardowy prowiant na nocne granie.'
      ],
      appearance: {
        build: 'slim', faceShape: 'sharp', skin: SKIN_TONES[0],
        hair: 'long_wavy', hairColor: HAIR_COLORS[5], beard: 'soul_patch',
        eyeStyle: 'narrow', eyeColor: '#15803d', nose: 'sharp',
        outfit: 'leather', outfitColor: OUTFIT_COLORS[6], shirtColor: '#18181b',
        neckwear: 'silver_chain', glasses: 'none', faceMark: 'piercing_lip',
        headwear: 'none', hatColor: '#18181b', wrinkles: 0, earrings: true
      }
    },
    {
      id: 'reg_zuzia', badge: 'STUDENTKA', name: 'Zuzia', surname: 'Rysik', gender: 'f', age: 21,
      tier: 2, personality: 'sleepy',
      preferredItems: ['coffee_latte', 'coffee_black', 'chocolate_bar_100', 'bar_choco', 'pen', 'gum_fruit', 'yerba_can', 'donut_glaze', 'usb_cable', 'lip_balm', 'notebook_a5', 'jelly_bears', 'chocolate_dragees'],
      fuzzyTemplates: ['drink_hot', 'sweet_choco', 'sweet_any', 'tech_any', 'school_post'],
      firstVisitLines: [
        'Hej... Zuzia, robię projekty na zaliczenie i chyba prześpię ten semestr.',
        'Dobrze, że macie kiosk tak blisko, bo kawa i czekolada to moje paliwo.'
      ],
      returnVisitLines: [
        'Znowu ja... kolejna zarwana noc przed monitorem, ratuj!',
        'Hejka! Oddałam jeden projekt, zaczynam drugi — wiesz czego potrzebuję.',
        'Cześć! Mój ulubiony punkt ratunkowy na osiedlu nadal stoi!'
      ],
      appearance: {
        build: 'slim', faceShape: 'oval', skin: SKIN_TONES[7],
        hair: 'bun', hairColor: HAIR_COLORS[2], beard: 'none',
        eyeStyle: 'tired', eyeColor: '#3b2f2f', nose: 'button',
        outfit: 'hoodie', outfitColor: OUTFIT_COLORS[7], shirtColor: '#f8fafc',
        neckwear: 'choker', glasses: 'round_gold', faceMark: 'blush_heavy',
        headwear: 'headphones', hatColor: '#1e293b', wrinkles: 0, earrings: true
      }
    },
    {
      id: 'reg_seba', badge: 'Z KLATKI OBOK', name: 'Seba', surname: 'Biegacz', gender: 'm', age: 25,
      tier: 2, personality: 'chill_regular',
      preferredItems: ['peanuts_salt', 'paluszki', 'malpka_lemon', 'energy_zero', 'gum_mint', 'ticket_20', 'kabanosy_pack', 'hotdog_bun', 'bread_roll'],
      fuzzyTemplates: ['salty_snack', 'drink_cold', 'malpka_any', 'quick_meal'],
      firstVisitLines: [
        'Siemanko! Seba z drugiej klatki, dobrze że otworzyliście porządny kiosk!',
        'Będę tu wpadał przed siłką i po siłce po małe co nieco.'
      ],
      returnVisitLines: [
        'Siemanko szefie! Seba wraca na rewir — co dzisiaj polecasz?',
        'Elo, znowu ja! Na szybko biorę zestawik i spadam dalej.',
        'Cześć! Dobra robota przy tym okienku, wracam jak bumerang.'
      ],
      appearance: {
        build: 'broad', faceShape: 'square', skin: SKIN_TONES[2],
        hair: 'buzz', hairColor: HAIR_COLORS[1], beard: 'stubble',
        eyeStyle: 'wide', eyeColor: '#854d0e', nose: 'wide',
        outfit: 'tracksuit', outfitColor: OUTFIT_COLORS[6], shirtColor: '#ffffff',
        neckwear: 'gold_chain', glasses: 'none', faceMark: 'none',
        headwear: 'baseball_cap', hatColor: '#18181b', wrinkles: 0, earrings: false
      }
    },
    {
      id: 'reg_bozena', badge: 'Z URZĘDU', name: 'Bożena', surname: 'Pieczątka', gender: 'f', age: 47,
      tier: 3, personality: 'grumpy',
      preferredItems: ['cig_slim', 'ticket_90', 'news_daily', 'coffee_black', 'tissues', 'gum_mint', 'umbrella_fold', 'wet_wipes', 'mint_pastilles', 'envelope_c6'],
      fuzzyTemplates: ['cig_light', 'ticket_any', 'press_any', 'hygiene_care', 'school_post'],
      firstVisitLines: [
        'Dzień dobry. Pracuję w biurowcu obok — proszę tylko dokładnie wydawać resztę.',
        'Jeśli wszystko będzie sprawnie, to będę kupować tutaj codziennie rano.'
      ],
      returnVisitLines: [
        'Dzień dobry ponownie. Przerwa w urzędzie trwa tylko dziesięć minut.',
        'Witam. Znowu kolejka na przystanku, to chociaż u pana zrobię szybkie zakupy.',
        'Dzień dobry. Mam nadzieję, że dzisiaj wszystko sprawnie i co do grosza.'
      ],
      appearance: {
        build: 'average', faceShape: 'long', skin: SKIN_TONES[1],
        hair: 'bob', hairColor: HAIR_COLORS[3], beard: 'none',
        eyeStyle: 'narrow', eyeColor: '#0f766e', nose: 'long',
        outfit: 'trench', outfitColor: OUTFIT_COLORS[5], shirtColor: '#fef3c7',
        neckwear: 'lanyard', glasses: 'cat_glasses', faceMark: 'none',
        headwear: 'none', hatColor: '#78350f', wrinkles: 1, earrings: true
      }
    },
    {
      id: 'reg_kuba', badge: 'LICEALISTA', name: 'Kuba', surname: 'Plecak', gender: 'm', age: 17,
      tier: 1, personality: 'hurried',
      preferredItems: ['lollipop_cola', 'wafer_classic', 'drink_cola', 'chips_paprika', 'bar_nut', 'energy_classic', 'comic_issue', 'rubik_cube', 'juice_box', 'corn_puffs', 'jelly_bears', 'notebook_a5', 'chocolate_dragees'],
      fuzzyTemplates: ['sweet_any', 'sweet_light', 'salty_snack', 'hobby_any', 'cheap_snack', 'school_post'],
      firstVisitLines: ['Cześć! Wpadam z długiej przerwy ze szkoły obok — macie fajne przekąski!'],
      returnVisitLines: [
        'Hej znowu! Długa przerwa za chwilę się kończy, biorę coś na szybko!',
        'Siemka! Po lekcjach zawsze mnie ciągnie do waszej budki.'
      ],
      appearance: {
        build: 'slim', faceShape: 'oval', skin: SKIN_TONES[0],
        hair: 'messy', hairColor: HAIR_COLORS[4], beard: 'none',
        eyeStyle: 'wide', eyeColor: '#1d4ed8', nose: 'upturned',
        outfit: 'bomber', outfitColor: OUTFIT_COLORS[10], shirtColor: '#f8fafc',
        neckwear: 'none', glasses: 'none', faceMark: 'freckles',
        headwear: 'beanie', hatColor: '#18181b', wrinkles: 0, earrings: false
      }
    },
    {
      id: 'reg_tadeusz', badge: 'EMERYT KOLEJARZ', name: 'Tadeusz', surname: 'Semafor', gender: 'm', age: 71,
      tier: 2, personality: 'polite',
      preferredItems: ['scratch_5', 'scratch_10', 'news_daily', 'crossword', 'matches_box', 'tea_hot', 'cards_deck', 'biscuits_petit', 'bread_roll', 'plasters_pack', 'mint_pastilles'],
      fuzzyTemplates: ['press_any', 'scratch_any', 'fire_any', 'cheap_snack'],
      firstVisitLines: [
        'Dzień dobry uprzejmie! Tadeusz jestem, czterdzieści lat na kolei przepracowałem.',
        'Bardzo sympatyczny kiosk — lubię porządek, punktualność i dobrą zdrapkę.'
      ],
      returnVisitLines: [
        'Dzień dobry, mój drogi sprzedawco! Może dzisiaj los uśmiechnie się w zdrapce?',
        'Witam serdecznie! Codzienny spacerek bez wizyty u pana się nie liczy.',
        'Kłaniam się nisko! Jak tam dzisiaj interes się kręci?'
      ],
      appearance: {
        build: 'average', faceShape: 'oval', skin: SKIN_TONES[1],
        hair: 'combover', hairColor: HAIR_COLORS[6], beard: 'handlebar',
        eyeStyle: 'elderly', eyeColor: '#475569', nose: 'long',
        outfit: 'sweater_prl', outfitColor: OUTFIT_COLORS[2], shirtColor: '#f8fafc',
        neckwear: 'scarf_knit', glasses: 'round_gold', faceMark: 'none',
        headwear: 'fedora', hatColor: '#14532d', wrinkles: 2, earrings: false
      }
    },
    // --- 8 NOWYCH STAŁYCH BYWALCÓW OSIEDLA (v3.7) ---
    {
      id: 'reg_marek_bus', badge: 'KIEROWCA BUSU', name: 'Marek', surname: 'Przystanek', gender: 'm', age: 44,
      tier: 2, personality: 'hurried',
      preferredItems: ['coffee_black', 'energy_classic', 'hotdog_bun', 'kabanosy_pack', 'bread_roll', 'air_freshener', 'mint_pastilles', 'wet_wipes', 'cig_blue'],
      fuzzyTemplates: ['drink_hot', 'quick_meal', 'cheap_snack', 'everyday_any'],
      firstVisitLines: [
        'Cześć! Jeżdżę na linii M28 — mam tu postój wyrównawczy przez trzy minuty!',
        'Będę podlatywał do okienka po coś ciepłego między kursami.'
      ],
      returnVisitLines: [
        'Szybciutko! Zaraz ruszam z pętli, pasażerowie już machają!',
        'Cześć znowu! Korki na wylocie okrutne, trzeba się czymś poratować.',
        'Hej! Trzy minuty postoju — standardowy zestaw kierowcy poproszę!'
      ],
      appearance: {
        build: 'broad', faceShape: 'round', skin: SKIN_TONES[2],
        hair: 'short_side', hairColor: HAIR_COLORS[1], beard: 'mustache_prl',
        eyeStyle: 'tired', eyeColor: '#3b2f2f', nose: 'wide',
        outfit: 'vest_hivis', outfitColor: OUTFIT_COLORS[0], shirtColor: '#bae6fd',
        neckwear: 'lanyard', glasses: 'aviators', faceMark: 'none',
        headwear: 'baseball_cap', hatColor: '#0369a1', wrinkles: 1, earrings: false
      }
    },
    {
      id: 'reg_ania_med', badge: 'RATOWNICZKA', name: 'Ania', surname: 'Syrena', gender: 'f', age: 29,
      tier: 3, personality: 'polite',
      preferredItems: ['coffee_black', 'yerba_can', 'drink_water', 'plasters_pack', 'wet_wipes', 'lip_balm', 'powerbank_mini', 'bar_nut', 'biscuits_petit'],
      fuzzyTemplates: ['drink_hot', 'hygiene_care', 'drink_cold', 'tech_any'],
      firstVisitLines: [
        'Dzień dobry! Jestem Ania, mamy stację pogotowia dwie przecznice dalej.',
        'Świetnie, że macie tu nawet plastry i chusteczki nawilżane — na dyżurze jak znalazł!'
      ],
      returnVisitLines: [
        'Hej znowu! Zaczynam dwunastogodzinny dyżur, ratuj dobrą kawą albo przekąską.',
        'Dzień dobry! Spokojny wyjazd dzisiaj, zdążyłam wpaść na drobne zakupy.',
        'Cześć! Nasz ulubiony kiosk na trasie karetki znów ratuje nam dzień.'
      ],
      appearance: {
        build: 'slim', faceShape: 'oval', skin: SKIN_TONES[0],
        hair: 'ponytail', hairColor: HAIR_COLORS[12], beard: 'none',
        eyeStyle: 'wide', eyeColor: '#15803d', nose: 'button',
        outfit: 'scrubs', outfitColor: OUTFIT_COLORS[14], shirtColor: '#f8fafc',
        neckwear: 'stethoscope', glasses: 'none', faceMark: 'freckles',
        headwear: 'none', hatColor: '#dc2626', wrinkles: 0, earrings: true
      }
    },
    {
      id: 'reg_mirek_budowa', badge: 'MAJSTER', name: 'Mirek', surname: 'Betoniarka', gender: 'm', age: 56,
      tier: 2, personality: 'prl_oldschool',
      preferredItems: ['hotdog_bun', 'bread_roll', 'kabanosy_pack', 'ramen_cup', 'malpka_pure', 'cig_red', 'glue_super', 'plasters_pack', 'drink_water'],
      fuzzyTemplates: ['quick_meal', 'cig_strong', 'salty_snack', 'everyday_any'],
      firstVisitLines: [
        'Szczęść Boże! Ocieplamy blok naprzeciwko — na rusztowaniu apetyt rośnie!',
        'Będę tu z chłopakami zaglądał na drugie śniadanie, kierowniku.'
      ],
      returnVisitLines: [
        'Czołem! Zeszliśmy na kwadrans z rusztowania, kiszki marsza grają!',
        'Witam ponownie! Dzisiaj styropian kleimy, daj no coś konkretnego na ząb.',
        'No i znowu Mirek! Dobrze, że tu zawsze świeże rzeczy przy ladzie.'
      ],
      appearance: {
        build: 'broad', faceShape: 'chubby', skin: SKIN_TONES[3],
        hair: 'buzz', hairColor: HAIR_COLORS[7], beard: 'mutton_chops',
        eyeStyle: 'narrow', eyeColor: '#854d0e', nose: 'bulbous',
        outfit: 'vest_hivis', outfitColor: OUTFIT_COLORS[11], shirtColor: '#334155',
        neckwear: 'none', glasses: 'none', faceMark: 'bandaid',
        headwear: 'hard_hat', hatColor: '#facc15', wrinkles: 2, earrings: false
      }
    },
    {
      id: 'reg_oliwia_skate', badge: 'SKATERKA', name: 'Oliwia', surname: 'Deska', gender: 'f', age: 19,
      tier: 2, personality: 'gamer',
      preferredItems: ['jelly_bears', 'chocolate_dragees', 'energy_zero', 'vape_melon', 'comic_issue', 'rubik_cube', 'corn_puffs', 'gum_fruit', 'earbuds_wired'],
      fuzzyTemplates: ['sweet_any', 'cheap_snack', 'hobby_any', 'drink_cold'],
      firstVisitLines: [
        'Hejka! Jeździmy na deskach pod blokiem — super, że macie tu żelki i komiksy!',
        'Będę tu wpadać z ekipą po każdej sesji na skateparku!'
      ],
      returnVisitLines: [
        'Siema znowu! Prawie siadł mi kickflip, ale najpierw muszę uzupełnić cukier.',
        'Elo! Wpadam po mały prowiant i lecimy dalej śmigać po osiedlu!',
        'Hejka! Widzę, że półki pełne — biorę swoje klasyki!'
      ],
      appearance: {
        build: 'slim', faceShape: 'sharp', skin: SKIN_TONES[8],
        hair: 'side_shave', hairColor: HAIR_COLORS[10], beard: 'none',
        eyeStyle: 'cat_eye', eyeColor: '#6d28d9', nose: 'upturned',
        outfit: 'varsity', outfitColor: OUTFIT_COLORS[13], shirtColor: '#ffffff',
        neckwear: 'choker', glasses: 'none', faceMark: 'star_sticker',
        headwear: 'beanie', hatColor: '#7c3aed', wrinkles: 0, earrings: true
      }
    },
    {
      id: 'reg_henryk_poczta', badge: 'LISTONOSZ', name: 'Henryk', surname: 'Stempel', gender: 'm', age: 61,
      tier: 2, personality: 'chatty',
      preferredItems: ['envelope_c6', 'pen', 'notebook_a5', 'news_daily', 'crossword', 'tea_hot', 'umbrella_fold', 'biscuits_petit', 'lip_balm'],
      fuzzyTemplates: ['school_post', 'press_any', 'drink_hot', 'cheap_snack'],
      firstVisitLines: [
        'Dzień dobry! Jestem Henryk, noszę listy w tym rejonie od dwudziestu lat.',
        'Często ludzie pytają mnie po drodze o koperty i znaczki — dobrze wiedzieć, że u pana są!'
      ],
      returnVisitLines: [
        'Witam serdecznie! Torba dzisiaj ciężka jak z ołowiu, chwila odpoczynku przy okienku.',
        'Dzień dobry! Wszystkie emerytury już rozniesione, teraz pora na małą nagrodę.',
        'Czołem! Na całym osiedlu nie ma drugiego tak dobrze zaopatrzonego kiosku.'
      ],
      appearance: {
        build: 'average', faceShape: 'long', skin: SKIN_TONES[1],
        hair: 'short_side', hairColor: HAIR_COLORS[6], beard: 'mustache_prl',
        eyeStyle: 'elderly', eyeColor: '#475569', nose: 'hooked',
        outfit: 'trench', outfitColor: OUTFIT_COLORS[0], shirtColor: '#e0f2fe',
        neckwear: 'scarf_knit', glasses: 'reading_half', faceMark: 'rosy_cold',
        headwear: 'flat_cap', hatColor: '#1e3a5f', wrinkles: 2, earrings: false
      }
    },
    {
      id: 'reg_karol_dev', badge: 'PROGRAMISTA', name: 'Karol', surname: 'Pikselski', gender: 'm', age: 28,
      tier: 3, personality: 'gamer',
      preferredItems: ['yerba_can', 'coffee_latte', 'usb_cable', 'powerbank_mini', 'earbuds_wired', 'corn_puffs', 'biscuits_petit', 'chocolate_dragees', 'notebook_a5'],
      fuzzyTemplates: ['tech_any', 'drink_cold', 'sweet_choco', 'cheap_snack'],
      firstVisitLines: [
        'Cześć! Pracuję zdalnie z bloku obok i właśnie padł mi kabel od telefonu.',
        'Nie wiedziałem, że osiedlowy kiosk ma tyle fajnych rzeczy — będę wpadał codziennie!'
      ],
      returnVisitLines: [
        'Hej! Kompiluje mi się projekt, to wyskoczyłem szybko po yerbę i coś do chrupania.',
        'Cześć znowu! Kolejny dzień przed kodem — wiesz, czym się ratuję.',
        'Siemanko! Dobrze czasem oderwać wzrok od monitora i przejść się do kiosku.'
      ],
      appearance: {
        build: 'slim', faceShape: 'oval', skin: SKIN_TONES[0],
        hair: 'curtains', hairColor: HAIR_COLORS[1], beard: 'goatee',
        eyeStyle: 'tired', eyeColor: '#0284c7', nose: 'long',
        outfit: 'turtleneck', outfitColor: OUTFIT_COLORS[15], shirtColor: '#0f172a',
        neckwear: 'lanyard', glasses: 'thick_black', faceMark: 'none',
        headwear: 'headphones', hatColor: '#0ea5e9', wrinkles: 0, earrings: false
      }
    },
    {
      id: 'reg_maja_fit', badge: 'MARATONKA', name: 'Maja', surname: 'Sprint', gender: 'f', age: 26,
      tier: 2, personality: 'sporty',
      preferredItems: ['drink_water', 'water_pack', 'juice_box', 'drink_juice', 'plasters_pack', 'lip_balm', 'wet_wipes', 'bar_nut', 'wafer_classic'],
      fuzzyTemplates: ['drink_cold', 'hygiene_care', 'sweet_light', 'cheap_snack'],
      firstVisitLines: [
        'Hej! Trenuję do półmaratonu i moja trasa przebiega dokładnie obok Twojego kiosku!',
        'Super sprawa z zimną wodą i plastrami — na pewno będę tu stałym gościem!'
      ],
      returnVisitLines: [
        'Cześć! Pięć kilometrów już w nogach — poproszę szybki pit-stop!',
        'Hej znowu! Słońce dziś przygrzewa, bez nawodnienia ani rusz.',
        'Siemanko! Krótka przerwa na zakupy i lecę dokończyć pętlę!'
      ],
      appearance: {
        build: 'slim', faceShape: 'oval', skin: SKIN_TONES[2],
        hair: 'ponytail', hairColor: HAIR_COLORS[4], beard: 'none',
        eyeStyle: 'wide', eyeColor: '#0f766e', nose: 'upturned',
        outfit: 'jersey', outfitColor: OUTFIT_COLORS[12], shirtColor: '#f8fafc',
        neckwear: 'whistle', glasses: 'sport_wrap', faceMark: 'blush_heavy',
        headwear: 'sun_visor', hatColor: '#22c55e', wrinkles: 0, earrings: false
      }
    },
    {
      id: 'reg_roman_dzialka', badge: 'DZIAŁKOWIEC', name: 'Roman', surname: 'Grządka', gender: 'm', age: 64,
      tier: 2, personality: 'romantic',
      preferredItems: ['pickle_jar', 'matches_box', 'padlock_brass', 'batteries', 'bag_plastic', 'bread_roll', 'cig_red', 'news_daily', 'glue_super', 'plasters_pack'],
      fuzzyTemplates: ['everyday_any', 'fire_any', 'press_any', 'hygiene_care'],
      firstVisitLines: [
        'Dzień dobry! Mam działkę za wiaduktem, pomidory w tym roku rosną jak marzenie.',
        'Po drodze na grządki zawsze trzeba kupić coś do chleba i do majsterkowania!'
      ],
      returnVisitLines: [
        'Witam serdecznie! Lecę podlać ogórki na działce, tylko jeszcze parę drobiazgów.',
        'Dzień dobry! Słońce dla roślin idealne, aż serce rośnie.',
        'Cześć młody człowieku! Roman z działek znowu robi zaopatrzenie!'
      ],
      appearance: {
        build: 'average', faceShape: 'round', skin: SKIN_TONES[9],
        hair: 'shaggy', hairColor: HAIR_COLORS[7], beard: 'full_beard',
        eyeStyle: 'elderly', eyeColor: '#15803d', nose: 'bulbous',
        outfit: 'overalls', outfitColor: OUTFIT_COLORS[2], shirtColor: '#fde68a',
        neckwear: 'bandana_neck', glasses: 'none', faceMark: 'none',
        headwear: 'bucket_hat', hatColor: '#78350f', wrinkles: 2, earrings: false
      }
    }
  ]);
  // === KONIEC CZĘŚCI 1/3 — WKLEJ CZĘŚĆ 2/3 BEZPOŚREDNIO PONIŻEJ ===
   // =========================================================================
  // 3. 10 EVENTÓW DNIA + 16 GOŚCI SPECJALNYCH VIP (6 STARYCH + 10 NOWYCH v3.7)
  // =========================================================================
  const DAY_EVENTS = Object.freeze([
    {
      id: 'normal', name: 'Zwykły dzień na osiedlu', badge: 'STANDARD', color: '#94a3b8',
      desc: 'Spokojny, naturalny ruch pod blokiem z wielkiej płyty.',
      spawnMult: 1.0, fakeBonus: 0, cardBonus: 0, tipEventMult: 1.0, eventPool: null,
      demandTags: []
    },
    {
      id: 'match_day', name: 'Dzień Meczowy na Stadionie', badge: 'MECZ!', color: '#f97316',
      desc: 'Częstsze fale kibiców po przekąski, napoje, małpki i bilety. Napiwki +25%!',
      spawnMult: 0.72, fakeBonus: 0.015, cardBonus: -0.08, tipEventMult: 1.25, eventPool: 'match_day',
      demandTags: ['slone', 'alkohol', 'bilet', 'zimne', 'konkretne']
    },
    {
      id: 'payday', name: 'Dzień Wypłaty na Osiedlu', badge: 'WYPŁATA', color: '#4ade80',
      desc: 'Klienci biorą większe koszyki i chętniej płacą grubymi banknotami Banku Mecepy (100–500 zł)!',
      spawnMult: 0.84, fakeBonus: 0.02, cardBonus: -0.14, tipEventMult: 1.20, eventPool: 'payday',
      demandTags: ['premium', 'vape', 'duze', 'elektronika']
    },
    {
      id: 'counterfeit_wave', name: 'Alert Banku Mecepy: Fałszerze!', badge: 'ALERT FAŁSZYWEK', color: '#ef4444',
      desc: 'W okolicy krążą podróbki! Uważnie sprawdzaj podejrzane banknoty pod lupą (+4/+5 Renomy).',
      spawnMult: 0.96, fakeBonus: 0.14, cardBonus: -0.22, tipEventMult: 1.0, eventPool: 'counterfeit_wave',
      demandTags: ['drobne', 'tanie']
    },
    {
      id: 'inspection_day', name: 'Kontrola 18+ i Czystości Kiosku', badge: 'KONTROLA', color: '#38bdf8',
      desc: 'Na osiedlu kręci się Kierownik Ruchu i Tajny Inspektor 18+. Przetrzyj szybę i sprawdzaj dowody!',
      spawnMult: 0.94, fakeBonus: 0, cardBonus: 0.10, tipEventMult: 1.0, eventPool: 'inspection_day',
      demandTags: ['tyton', 'alkohol', 'prasa', 'higiena']
    },
    // --- 5 NOWYCH EVENTÓW DNIA (v3.7) ---
    {
      id: 'school_rush', name: 'Dzień Wycieczek Szkolnych', badge: 'SZKOŁA', color: '#facc15',
      desc: 'Uczniowie i rodzice wykupują słodycze, soczki, zeszyty, żelki i bilety! Szybszy ruch przy okienku.',
      spawnMult: 0.78, fakeBonus: 0, cardBonus: -0.10, tipEventMult: 1.08, eventPool: 'school_rush',
      demandTags: ['tanie', 'slodkie', 'biurowe', 'sok', 'przekaska', 'bilet']
    },
    {
      id: 'heatwave', name: 'Fala Upałów nad Osiedlem', badge: 'UPAŁ 34°C', color: '#fb7185',
      desc: 'Żar leje się z nieba — ogromny popyt na zimne napoje z lodówki, wodę, okulary i chusteczki!',
      spawnMult: 0.85, fakeBonus: 0.01, cardBonus: 0.06, tipEventMult: 1.18, eventPool: 'heatwave',
      demandTags: ['zimne', 'woda', 'napoj', 'slonce', 'higiena', 'swieze']
    },
    {
      id: 'retro_festival', name: 'Osiedlowy Festyn Retro PRL', badge: 'FESTYN RETRO', color: '#c084fc',
      desc: 'Na placu obok grają stare hity — turyści i kolekcjonerzy szukają kaset, komiksów, kart i klasyków!',
      spawnMult: 0.82, fakeBonus: 0.02, cardBonus: -0.05, tipEventMult: 1.28, eventPool: 'retro_festival',
      demandTags: ['retro', 'hobby', 'prasa', 'wypiek', 'slodkie', 'ogien']
    },
    {
      id: 'night_shift_change', name: 'Zmiana Szychty (Kopalnia i Huta)', badge: 'SZYCHTA', color: '#eab308',
      desc: 'Załoga schodzi i wchodzi na zmianę — schodzą kajzerki, hot-dogi, kabanosy, kawa, fajki i setki!',
      spawnMult: 0.76, fakeBonus: 0.01, cardBonus: -0.12, tipEventMult: 1.22, eventPool: 'night_shift_change',
      demandTags: ['konkretne', 'jedzenie', 'kawa', 'energetyk', 'tyton', 'alkohol']
    },
    {
      id: 'lottery_fever', name: 'Gorączka Zdrapek i Kumulacja!', badge: 'KUMULACJA', color: '#22d3ee',
      desc: 'Ktoś w dzielnicy trafił główną nagrodę! Klienci masowo biorą zdrapki, prasę i przynoszą wygrane.',
      spawnMult: 0.86, fakeBonus: 0.025, cardBonus: -0.16, tipEventMult: 1.15, eventPool: 'lottery_fever',
      demandTags: ['zdrapka', 'prasa', 'drobne', 'biurowe']
    }
  ]);

  const DAY_EVENT_MAP = new Map(DAY_EVENTS.map((e) => [e.id, e]));

  function pickDayEvent(dayNumber) {
    if ((Number(dayNumber) || 1) <= 1) return DAY_EVENTS[0];
    if (chance(0.28)) return DAY_EVENTS[0];
    return pick(DAY_EVENTS.slice(1));
  }

  function getDayEventById(id) {
    return DAY_EVENT_MAP.get(id) || DAY_EVENTS[0];
  }

  const customClientsRegistry = new Map();
  const eventPoolsRegistry = new Map();
  let activeEventPoolId = null;

  function registerCustomClient(spec) {
    if (!spec || !spec.id) return false;
    customClientsRegistry.set(String(spec.id), Object.assign({ weight: 0.055, minDay: 1, tier: 4, uniquePerDay: true }, spec));
    return true;
  }

  function registerEventPool(poolId, spec) {
    if (!poolId || !spec) return false;
    eventPoolsRegistry.set(String(poolId), spec);
    return true;
  }

  function setActiveEventPool(poolId) {
    activeEventPoolId = poolId && eventPoolsRegistry.has(String(poolId)) ? String(poolId) : null;
    return activeEventPoolId;
  }

  function getCustomClients() {
    return Array.from(customClientsRegistry.values());
  }

  function makeExactRequest(prod, reqSeq) {
    const label = (prod.aliases && prod.aliases.length > 0 && chance(0.55)) ? pick(prod.aliases) : prod.name.toLowerCase();
    return {
      id: `req_${reqSeq}`, kind: 'exact', templateId: null, prodId: prod.id,
      spokenLabel: label, qty: 1, age18: Boolean(prod.age18), fulfilled: [], status: 'pending'
    };
  }

  function makeFuzzyRequest(tpl, reqSeq) {
    const spoken = (tpl.phrases && tpl.phrases.length > 0) ? pick(tpl.phrases) : tpl.label;
    return {
      id: `req_${reqSeq}`, kind: 'fuzzy', templateId: tpl.id, prodId: null,
      spokenLabel: tpl.label, spokenPhrase: spoken, qty: 1, age18: Boolean(tpl.requireAge18), fulfilled: [], status: 'pending'
    };
  }

  function getProductDemandWeight(prod, session, tierNum = 1) {
    if (!prod) return 1;
    let w = 1.0;
    const tags = Array.isArray(prod.tags) ? prod.tags : [];
    const has = (t) => tags.indexOf(t) >= 0;

    if (session && session.hitOfDayProdId && session.hitOfDayProdId === prod.id) {
      w *= 3.2;
    }

    if (D() && typeof D().getProductMarketInfo === 'function') {
      const mkt = D().getProductMarketInfo(session, prod);
      if (mkt.retailTrend < 0) w *= 1.35;
      else if (mkt.retailTrend > 0) w *= 0.84;
    }

    // Event Dnia realnie steruje popytem na pasujące tagi
    const dayEvt = session && session.dayEvent ? getDayEventById(session.dayEvent) : null;
    if (dayEvt && Array.isArray(dayEvt.demandTags) && dayEvt.demandTags.length > 0) {
      for (let i = 0; i < dayEvt.demandTags.length; i++) {
        if (has(dayEvt.demandTags[i])) { w *= 1.65; break; }
      }
    }

    const weather = (session && session.weather) || 'clear';
    if (weather === 'rain') {
      if (has('deszcz')) w *= 2.8;
      if (has('cieple')) w *= 1.9;
      if (has('slonce')) w *= 0.25;
    } else if (weather === 'clear') {
      if (has('slonce') || has('zimne')) w *= 1.5;
      if (prod.id === 'umbrella_fold') w *= 0.35;
    }

    const dayRatio = clamp(((session && session.dayTimeSec) || 0) / Math.max(1, (session && session.dayDurationSec) || 420), 0, 1);
    if (dayRatio < 0.30) {
      if (has('kawa') || has('prasa') || has('wypiek') || has('bilet')) w *= 1.85;
      if (has('alkohol')) w *= 0.55;
    } else if (dayRatio > 0.65) {
      if (has('alkohol') || has('energetyk') || has('slone') || has('konkretne')) w *= 1.8;
    }

    if (tierNum >= 3 && prod.priceGr >= 1200) w *= 1.55;
    if (tierNum === 1 && prod.priceGr <= 450) w *= 1.35;
    return Math.max(0.1, w);
  }

  function pickWeightedProduct(list, session, tierNum = 1) {
    if (!list || list.length === 0) return null;
    let total = 0;
    const weights = list.map((p) => {
      const w = getProductDemandWeight(p, session, tierNum);
      total += w;
      return w;
    });
    let r = Math.random() * total;
    for (let i = 0; i < list.length; i++) {
      r -= weights[i];
      if (r <= 0) return list[i];
    }
    return list[list.length - 1];
  }

  function pickUnlockedExactRequests(session, preferredIds, fallbackCount = 2, requireAge18 = false) {
    const dane = D();
    const allProds = getAllProductsSafe();
    const out = [];
    const used = new Set();
    let seq = 1;

    for (let i = 0; i < preferredIds.length; i++) {
      const id = preferredIds[i];
      if (used.has(id)) continue;
      const p = getProductByIdSafe(id);
      if (p && (!requireAge18 || p.age18) && dane.isProductUnlocked(session, id) && (session.stock[id] || 0) > 0) {
        out.push(makeExactRequest(p, seq++));
        used.add(id);
        if (out.length >= Math.max(fallbackCount, requireAge18 ? 1 : 3)) break;
      }
    }

    if (out.length === 0) {
      const unlockedPool = allProds.filter((p) => dane.isProductUnlocked(session, p.id) && (!requireAge18 || p.age18));
      const inStockPool = unlockedPool.filter((p) => (session.stock[p.id] || 0) > 0);
      const src = inStockPool.length > 0 ? inStockPool : unlockedPool;
      for (let k = 0; k < Math.min(fallbackCount, src.length); k++) {
        const chosen = src[k];
        if (!used.has(chosen.id)) { out.push(makeExactRequest(chosen, seq++)); used.add(chosen.id); }
      }
    }
    return out;
  }

  function initBuiltInSpecialClients() {
    // --- 6 ORYGINALNYCH GOŚCI SPECJALNYCH (ZACHOWANE 1:1) ---
    registerCustomClient({
      id: 'prl_director', titleBadge: 'KIEROWNIK RUCHU', personality: 'prl_oldschool',
      weight: 0.055, minDay: 2, tier: 4, gender: 'm', name: 'Wiesław', surname: 'Kierownik', age: 63,
      forcePaymentMethod: 'cash', strictChange: false, tipBonusGr: 800,
      appearancePatch: {
        build: 'broad', faceShape: 'square', skin: SKIN_TONES[2],
        hair: 'combover', hairColor: HAIR_COLORS[6], beard: 'mustache_prl',
        eyeStyle: 'elderly', nose: 'bulbous', outfit: 'trench', outfitColor: OUTFIT_COLORS[5],
        neckwear: 'scarf_knit', glasses: 'reading_half', headwear: 'fedora', hatColor: '#78350f', wrinkles: 2
      },
      introLines: [
        'Czołem obywatelu! Robię niespodziewany obchód budek Ruchu na osiedlu.',
        'Szyba oceniona, porządek na półkach sprawdzony — teraz zrobimy małe zakupy.'
      ],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['news_daily', 'crossword', 'matches_box', 'tea_hot', 'malpka_pure', 'envelope_c6'], 2),
      onServed(session, helpers) {
        if ((session.windowDirt || 0) <= 0.15) {
          session.moneyGr += 2500; session.dayStats.tipsGr += 2500;
          if (helpers && helpers.applyRep) helpers.applyRep(6);
          if (helpers && helpers.toast) helpers.toast('Kierownik Wiesław: „Szyba lśni wzorowo! Premia +25,00 zł i +6 Renomy!”', 'ok');
        } else if (helpers && helpers.toast) {
          helpers.toast('Kierownik Wiesław: „Obsługa wzorowa, ale przetrzyj szybę szmatką następnym razem!”', 'info');
        }
      }
    });

    registerCustomClient({
      id: 'neko_vip', titleBadge: 'NEKO VIP', personality: 'alt',
      weight: 0.065, minDay: 1, tier: 4, gender: 'f', name: 'Mika', surname: 'Kocińska', age: 22,
      forcePaymentMethod: 'card', strictChange: false, tipBonusGr: 1200,
      appearancePatch: {
        build: 'slim', faceShape: 'sharp', skin: SKIN_TONES[0],
        hair: 'bangs_long', hairColor: HAIR_COLORS[8], beard: 'none',
        eyeStyle: 'cat_eye', eyeColor: '#6d28d9', nose: 'button',
        outfit: 'hoodie', outfitColor: OUTFIT_COLORS[4], neckwear: 'choker',
        glasses: 'none', faceMark: 'blush_heavy', headwear: 'cat_ears_cyber', earFurColor: '#f472b6', earrings: true
      },
      introLines: [
        'Hejka! Ale ta budka ma niesamowity retro klimat, widzowie na streamie będą zachwyceni!',
        'Szykuję nocny maraton grania, więc biorę cały zapas na biurko — płacę kartą!'
      ],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['vape_mango', 'chocolate_bar_100', 'energy_zero', 'coffee_latte', 'jelly_bears', 'bar_choco', 'drink_cola'], 3),
      onServed(session, helpers) {
        if (helpers && helpers.applyRep) helpers.applyRep(3);
        if (helpers && helpers.toast) helpers.toast('Mika wrzuciła relację z Twojego kiosku! (+3 Renomy)', 'ok');
      }
    });

    registerCustomClient({
      id: 'inspector_18', titleBadge: 'TEST 18+', personality: 'hurried',
      weight: 0.055, minDay: 2, tier: 3, gender: 'm', name: 'Kacper', surname: 'Weryfikator', age: 17,
      forceEdgeMinor: true, forcePaymentMethod: 'cash', strictChange: true, tipBonusGr: 0,
      appearancePatch: {
        build: 'slim', faceShape: 'oval', skin: SKIN_TONES[1],
        hair: 'undercut', hairColor: HAIR_COLORS[1], beard: 'none',
        eyeStyle: 'wide', nose: 'upturned', outfit: 'bomber', outfitColor: OUTFIT_COLORS[3],
        neckwear: 'none', glasses: 'none', headwear: 'baseball_cap', hatColor: '#1d4ed8', wrinkles: 0
      },
      introLines: ['Eee... dzień dobry, spieszę się strasznie na spotkanie ze znajomymi...'],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['malpka_lemon', 'cig_blue', 'cig_red', 'malpka_pure', 'vape_mint', 'energy_classic'], 1, true),
      onRefused18(session, helpers) {
        session.moneyGr += 3000; session.dayStats.tipsGr += 3000;
        if (helpers && helpers.applyRep) helpers.applyRep(5);
        if (helpers && helpers.toast) helpers.toast('TAJNY INSPEKTOR 18+: Zdałeś kontrolę wzorowo! Premia +30,00 zł i +5 Renomy!', 'ok');
      }
    });

    registerCustomClient({
      id: 'forger_edek', titleBadge: 'PODEJRZANY', personality: 'grumpy',
      weight: 0.05, minDay: 2, tier: 3, gender: 'm', name: 'Edward', surname: 'Czarny', age: 41,
      forcePaymentMethod: 'cash', forceFakeNote: true, forceMinBanknoteGr: 10000, strictChange: true, tipBonusGr: 0,
      appearancePatch: {
        build: 'average', faceShape: 'long', skin: SKIN_TONES[3],
        hair: 'short_side', hairColor: HAIR_COLORS[0], beard: 'goatee',
        eyeStyle: 'narrow', nose: 'hooked', outfit: 'leather', outfitColor: OUTFIT_COLORS[6],
        neckwear: 'gold_chain', glasses: 'aviators', faceMark: 'scar', headwear: 'fedora', hatColor: '#dc2626'
      },
      introLines: ['Cicho, bez hałasu... Rozmienisz mi grubszą stówkę z „Banku Mecepy”?'],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['gum_mint', 'lighter', 'matches_box', 'tissues', 'mint_pastilles'], 1),
      onFakeCaught(session, helpers) {
        session.moneyGr += 5000; session.dayStats.tipsGr += 5000;
        if (helpers && helpers.applyRep) helpers.applyRep(3);
        if (helpers && helpers.toast) helpers.toast('Zdemaskowano „Czarnego Edka”! Premia Banku Mecepy +50,00 zł i +3 Renomy!', 'ok');
      }
    });

    registerCustomClient({
      id: 'stadium_fan', titleBadge: 'KIBIC', personality: 'chill_regular',
      weight: 0.06, minDay: 1, tier: 3, gender: 'm', name: 'Patryk', surname: 'Kibicowski', age: 27,
      forcePaymentMethod: 'cash', strictChange: false, tipBonusGr: 550,
      appearancePatch: {
        build: 'broad', faceShape: 'square', skin: SKIN_TONES[1],
        hair: 'buzz', hairColor: HAIR_COLORS[2], beard: 'stubble',
        eyeStyle: 'wide', nose: 'wide', outfit: 'tracksuit', outfitColor: OUTFIT_COLORS[1],
        neckwear: 'scarf_knit', glasses: 'none', headwear: 'beanie', hatColor: '#dc2626'
      },
      introLines: ['Szefie, zaraz pierwszy gwizdek na stadionie! Cała ekipa czeka pod blokiem!'],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['chips_paprika', 'peanuts_salt', 'malpka_cherry', 'drink_cola', 'ticket_90', 'bag_plastic', 'corn_puffs'], 3)
    });

    registerCustomClient({
      id: 'noble_mecepy', titleBadge: 'RÓD MECEPYCH', personality: 'polite',
      weight: 0.045, minDay: 3, tier: 4, gender: 'm', name: 'Zygmunt', surname: 'Mecepy', age: 54,
      forcePaymentMethod: 'cash', forceMinBanknoteGr: 50000, strictChange: true, tipBonusGr: 1500,
      appearancePatch: {
        build: 'average', faceShape: 'oval', skin: SKIN_TONES[1],
        hair: 'short_side', hairColor: HAIR_COLORS[7], beard: 'handlebar',
        eyeStyle: 'normal', nose: 'long', outfit: 'suit', outfitColor: OUTFIT_COLORS[0],
        neckwear: 'bowtie', glasses: 'monocle', headwear: 'crown_mini', hatColor: '#eab308', wrinkles: 1
      },
      introLines: [
        'Witam w imieniu szlachetnego Banku Mecepy! Piękny kiosk prowadzisz, mości sprzedawco.',
        'Zobaczymy dziś, czy Twoja szuflada sprosta mojemu królewskiemu banknotowi 500 zł!'
      ],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['cig_cigarillo', 'scratch_10', 'magazine', 'coffee_black', 'malpka_nut', 'chocolate_bar_100'], 3),
      onServed(session, helpers) {
        if (helpers && helpers.applyRep) helpers.applyRep(5);
        if (helpers && helpers.toast) helpers.toast('Zygmunt Mecepy pod wrażeniem Twojej szuflady! (+5 Renomy)', 'ok');
      }
    });

    // --- 10 NOWYCH GOŚCI SPECJALNYCH VIP (v3.7) ---
    registerCustomClient({
      id: 'dj_vinyl', titleBadge: 'DJ RADIA PRL', personality: 'alt',
      weight: 0.05, minDay: 1, tier: 4, gender: 'm', name: 'Filip', surname: 'Szpula', age: 31,
      forcePaymentMethod: 'card', strictChange: false, tipBonusGr: 900,
      appearancePatch: {
        build: 'slim', faceShape: 'sharp', skin: SKIN_TONES[4],
        hair: 'dreads', hairColor: HAIR_COLORS[0], beard: 'goatee',
        eyeStyle: 'narrow', eyeColor: '#b45309', nose: 'wide',
        outfit: 'bomber', outfitColor: OUTFIT_COLORS[4], shirtColor: '#fde047',
        neckwear: 'gold_chain', glasses: 'cyber_visor', faceMark: 'piercing_brow',
        headwear: 'headphones', hatColor: '#f59e0b', wrinkles: 0, earrings: true
      },
      introLines: [
        'Yo! To ja puszczam nocne sety w Radiu PRL 96.2 FM — wpadłem sprawdzić, jak brzmi u Ciebie głośnik!',
        'Przed kolejną audycją na żywo potrzebuję paru rzeczy na konsolę!'
      ],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['cassette_mix', 'earbuds_wired', 'yerba_can', 'energy_classic', 'mint_pastilles', 'drink_cola'], 3),
      onServed(session, helpers) {
        const bonus = D().hasUpgrade(session, 'eq_hifi_radio') ? 2500 : 1200;
        session.moneyGr += bonus; session.dayStats.tipsGr += bonus;
        if (helpers && helpers.applyRep) helpers.applyRep(4);
        if (helpers && helpers.toast) {
          helpers.toast(
            D().hasUpgrade(session, 'eq_hifi_radio')
              ? `DJ Szpula pozdrowił Twój kiosk na antenie Unitra Hi-Fi! (+${D().formatPln(bonus)} i +4 Renomy)`
              : `DJ Szpula polecił Twój kiosk w audycji! (+${D().formatPln(bonus)} i +4 Renomy)`,
            'ok'
          );
        }
      }
    });

    registerCustomClient({
      id: 'grandma_detective', titleBadge: 'DETEKTYW OSIEDLA', personality: 'paranoid',
      weight: 0.048, minDay: 2, tier: 4, gender: 'f', name: 'Jadwiga', surname: 'Lupa', age: 72,
      forcePaymentMethod: 'cash', forceMinBanknoteGr: 5000, strictChange: true, tipBonusGr: 950,
      appearancePatch: {
        build: 'average', faceShape: 'long', skin: SKIN_TONES[0],
        hair: 'bun', hairColor: HAIR_COLORS[6], beard: 'none',
        eyeStyle: 'elderly', eyeColor: '#0f766e', nose: 'hooked',
        outfit: 'trench', outfitColor: OUTFIT_COLORS[2], shirtColor: '#fef9c3',
        neckwear: 'pearls', glasses: 'monocle', faceMark: 'beauty_mark',
        headwear: 'beret_moher', hatColor: '#14532d', wrinkles: 2, earrings: true
      },
      introLines: [
        'Cicho sza! Obserwuję tę okolicę z balkonu przez lornetkę od 1984 roku.',
        'Sprawdzę, czy wydajesz co do grosza i czy wszystko masz ładnie zeskanowane!'
      ],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['news_daily', 'crossword', 'tea_hot', 'biscuits_petit', 'plasters_pack', 'tissues'], 2),
      onServed(session, helpers, cli) {
        if (cli && (cli.mistakes || 0) === 0) {
          session.moneyGr += 2200; session.dayStats.tipsGr += 2200;
          if (helpers && helpers.applyRep) helpers.applyRep(5);
          if (helpers && helpers.toast) helpers.toast('Pani Detektyw Jadwiga: „Śledztwo zakończone — kiosk wzorowy! +22,00 zł i +5 Renomy!”', 'ok');
        }
      }
    });

    registerCustomClient({
      id: 'cyber_courier', titleBadge: 'KURIER TURBO', personality: 'hurried',
      weight: 0.055, minDay: 1, tier: 3, gender: 'm', name: 'Oskar', surname: 'Pedał', age: 24,
      forcePaymentMethod: 'card', strictChange: false, tipBonusGr: 950,
      appearancePatch: {
        build: 'slim', faceShape: 'sharp', skin: SKIN_TONES[8],
        hair: 'spiky', hairColor: HAIR_COLORS[11], beard: 'stubble',
        eyeStyle: 'wide', eyeColor: '#0284c7', nose: 'upturned',
        outfit: 'vest_hivis', outfitColor: OUTFIT_COLORS[12], shirtColor: '#18181b',
        neckwear: 'bandana_neck', glasses: 'sport_wrap', faceMark: 'bandaid',
        headwear: 'bike_helmet', hatColor: '#0ea5e9', wrinkles: 0, earrings: false
      },
      introLines: [
        'Błyskawiczny pit-stop! Mam dwanaście paczek na bagażniku i baterię na 4%!',
        'Obsłuż mnie migiem — dorzucę konkretny napiwek za tempo!'
      ],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['powerbank_mini', 'usb_cable', 'energy_classic', 'drink_water', 'bar_nut', 'plasters_pack', 'hotdog_bun'], 3),
      onServed(session, helpers) {
        if (helpers && helpers.applyRep) helpers.applyRep(3);
        if (helpers && helpers.toast) helpers.toast('Kurier Turbo wrzucił 5 gwiazdek Twojemu punktowi! (+3 Renomy)', 'ok');
      }
    });

    registerCustomClient({
      id: 'rock_legend', titleBadge: 'LEGENDA ROCKA', personality: 'alt',
      weight: 0.05, minDay: 2, tier: 4, gender: 'm', name: 'Tomasz', surname: 'Riff', age: 49,
      forcePaymentMethod: 'cash', forceMinBanknoteGr: 10000, strictChange: false, tipBonusGr: 1400,
      appearancePatch: {
        build: 'broad', faceShape: 'square', skin: SKIN_TONES[2],
        hair: 'long_wavy', hairColor: HAIR_COLORS[1], beard: 'long_beard',
        eyeStyle: 'narrow', eyeColor: '#3b2f2f', nose: 'hooked',
        outfit: 'leather', outfitColor: OUTFIT_COLORS[6], shirtColor: '#7f1d1d',
        neckwear: 'silver_chain', glasses: 'aviators', faceMark: 'tattoo_neck',
        headwear: 'bandana', hatColor: '#b91c1c', wrinkles: 1, earrings: true
      },
      introLines: [
        'Siema brachu! Po koncercie w domu kultury zaschło mi w gardle jak na pustyni.',
        'Dobra budka, czuć starego ducha rocka — rzuć mi konkretny zestaw na powrót!'
      ],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['cig_red', 'lighter', 'malpka_nut', 'kabanosy_pack', 'drink_cola', 'cassette_mix'], 3),
      onServed(session, helpers, cli) {
        if (cli && (cli.mistakes || 0) === 0) {
          if (helpers && helpers.applyRep) helpers.applyRep(4);
          if (helpers && helpers.toast) helpers.toast('Tomek „Riff” zostawił autograf na boazerii! (+4 Renomy)', 'ok');
        }
      }
    });

    registerCustomClient({
      id: 'tourist_lost', titleBadge: 'TURYSTA', personality: 'romantic',
      weight: 0.052, minDay: 1, tier: 4, gender: 'm', name: 'Bartłomiej', surname: 'Walizka', age: 39,
      forcePaymentMethod: 'cash', forceMinBanknoteGr: 20000, strictChange: false, tipBonusGr: 1100,
      appearancePatch: {
        build: 'average', faceShape: 'round', skin: SKIN_TONES[8],
        hair: 'curtains', hairColor: HAIR_COLORS[3], beard: 'stubble',
        eyeStyle: 'wide', eyeColor: '#1d4ed8', nose: 'button',
        outfit: 'hawaiian', outfitColor: OUTFIT_COLORS[12], shirtColor: '#fef08a',
        neckwear: 'lanyard', glasses: 'aviators', faceMark: 'freckles',
        headwear: 'cowboy_hat', hatColor: '#b45309', wrinkles: 0, earrings: false
      },
      introLines: [
        'Dzień dobry! Przyjechałem zwiedzać Śląsk i wysiadłem dwa przystanki za wcześnie...',
        'Ale wspaniały klasyczny kiosk! Kupię bilet, coś do picia i pamiątkę z okolicy!'
      ],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['ticket_90', 'drink_water', 'sunglasses_retro', 'envelope_c6', 'comic_issue', 'wafer_classic', 'juice_box'], 3)
    });

    registerCustomClient({
      id: 'bear_cosplayer', titleBadge: 'KAPITAN MIŚ', personality: 'gamer',
      weight: 0.052, minDay: 1, tier: 4, gender: 'm', name: 'Michał', surname: 'Niedźwiedź', age: 20,
      forcePaymentMethod: 'card', strictChange: false, tipBonusGr: 1350,
      appearancePatch: {
        build: 'average', faceShape: 'oval', skin: SKIN_TONES[0],
        hair: 'shaggy', hairColor: HAIR_COLORS[15], beard: 'none',
        eyeStyle: 'wide', eyeColor: '#0284c7', nose: 'button',
        outfit: 'hoodie', outfitColor: OUTFIT_COLORS[6], shirtColor: '#38bdf8',
        neckwear: 'silver_chain', glasses: 'none', faceMark: 'none',
        headwear: 'bear_ears', earFurColor: '#18181b', hatColor: '#18181b', wrinkles: 0, earrings: true
      },
      introLines: [
        'Siemanko! Świetna budka — jak żywcem wyjęta ze starego projektu graficznego!',
        'Wpadłem po słodki prowiant i coś ciepłego przed maratonem rysowania.'
      ],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['chocolate_bar_100', 'donut_glaze', 'jelly_bears', 'chocolate_dragees', 'coffee_latte', 'wafer_classic', 'drink_cola'], 3),
      onServed(session, helpers) {
        if (helpers && helpers.applyRep) helpers.applyRep(4);
        if (helpers && helpers.toast) helpers.toast('Kapitan Miś pochwalił klimat Twojego kiosku! (+4 Renomy)', 'ok');
      }
    });

    registerCustomClient({
      id: 'tiktok_critic', titleBadge: 'KRYTYK 5★', personality: 'chatty',
      weight: 0.048, minDay: 2, tier: 4, gender: 'f', name: 'Wiktoria', surname: 'Recenzja', age: 23,
      forcePaymentMethod: 'card', strictChange: true, tipBonusGr: 1100,
      appearancePatch: {
        build: 'slim', faceShape: 'sharp', skin: SKIN_TONES[7],
        hair: 'twintails', hairColor: HAIR_COLORS[13], beard: 'none',
        eyeStyle: 'cat_eye', eyeColor: '#be185d', nose: 'upturned',
        outfit: 'varsity', outfitColor: OUTFIT_COLORS[13], shirtColor: '#ffffff',
        neckwear: 'choker', glasses: 'heart_shades', faceMark: 'star_sticker',
        headwear: 'none', hatColor: '#ec4899', wrinkles: 0, earrings: true
      },
      introLines: [
        'Hej kochani, nagrywamy dziś test kultowych kiosków! Zobaczymy, czy zasługujecie na 5 gwiazdek!',
        'Biorę zestaw testowy — liczy się zero błędów i pełna kultura!'
      ],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['coffee_latte', 'donut_glaze', 'yerba_can', 'chocolate_dragees', 'lip_balm', 'gum_fruit', 'hotdog_bun'], 3),
      onServed(session, helpers, cli) {
        if (cli && (cli.mistakes || 0) === 0) {
          session.moneyGr += 3500; session.dayStats.tipsGr += 3500;
          if (helpers && helpers.applyRep) helpers.applyRep(6);
          if (helpers && helpers.toast) helpers.toast('RECENZJA 5/5 GWIAZDEK! Filmik Wiktorii stał się viralem (+35,00 zł i +6 Renomy)!', 'ok');
        } else if (helpers && helpers.toast) {
          helpers.toast('Wiktoria: „Fajny kiosk, ale małe potknięcie przy kasie — daję 3,5 gwiazdki!”', 'info');
        }
      }
    });

    registerCustomClient({
      id: 'night_miner', titleBadge: 'ZE ZMIANY', personality: 'prl_oldschool',
      weight: 0.056, minDay: 1, tier: 3, gender: 'm', name: 'Ryszard', surname: 'Fedruj', age: 51,
      forcePaymentMethod: 'cash', forceMinBanknoteGr: 10000, strictChange: false, tipBonusGr: 850,
      appearancePatch: {
        build: 'broad', faceShape: 'square', skin: SKIN_TONES[3],
        hair: 'buzz', hairColor: HAIR_COLORS[0], beard: 'mustache_prl',
        eyeStyle: 'tired', eyeColor: '#475569', nose: 'wide',
        outfit: 'flannel', outfitColor: OUTFIT_COLORS[1], shirtColor: '#1e293b',
        neckwear: 'none', glasses: 'none', faceMark: 'smudge',
        headwear: 'hard_hat', hatColor: '#f8fafc', wrinkles: 1, earrings: false
      },
      introLines: [
        'Szczęść Boże! Dopiero co wyjechałem na powierzchnię po ciężkiej szychcie.',
        'Daj no coś porządnego do zjedzenia i do kieszeni, bo głód aż skręca!'
      ],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['bread_roll', 'kabanosy_pack', 'hotdog_bun', 'ramen_cup', 'cig_red', 'malpka_pure', 'drink_water'], 3),
      onServed(session, helpers) {
        if (helpers && helpers.applyRep) helpers.applyRep(3);
        if (helpers && helpers.toast) helpers.toast('Ryszard ze zmiany: „Porządny kiosk na naszym osiedlu! (+3 Renomy)”', 'ok');
      }
    });

    registerCustomClient({
      id: 'collector_retro', titleBadge: 'ANTYKWARIUSZ', personality: 'polite',
      weight: 0.044, minDay: 2, tier: 4, gender: 'm', name: 'Leon', surname: 'Wehikuł', age: 66,
      forcePaymentMethod: 'cash', forceMinBanknoteGr: 20000, strictChange: true, tipBonusGr: 1200,
      appearancePatch: {
        build: 'slim', faceShape: 'long', skin: SKIN_TONES[1],
        hair: 'shaggy', hairColor: HAIR_COLORS[6], beard: 'wizard_beard',
        eyeStyle: 'elderly', eyeColor: '#854d0e', nose: 'long',
        outfit: 'turtleneck', outfitColor: OUTFIT_COLORS[5], shirtColor: '#fef3c7',
        neckwear: 'bowtie', glasses: 'round_gold', faceMark: 'none',
        headwear: 'fedora', hatColor: '#451a03', wrinkles: 2, earrings: false
      },
      introLines: [
        'Kłaniam się uniżenie! Kolekcjonuję skarby z epoki — słyszałem, że trzymasz pod ladą prawdziwe perełki!',
        'Za dobrze zachowane drobiazgi płacę z królewską hojnością.'
      ],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['cassette_mix', 'comic_issue', 'rubik_cube', 'cards_deck', 'matches_box', 'magazine', 'notebook_a5'], 3),
      onServed(session, helpers, cli) {
        if (cli && (cli.mistakes || 0) === 0) {
          session.moneyGr += 3000; session.dayStats.tipsGr += 3000;
          if (helpers && helpers.applyRep) helpers.applyRep(4);
          if (helpers && helpers.toast) helpers.toast('Antykwariusz Leon: „Biały kruk! Dodatkowa premia kolekcjonerska +30,00 zł i +4 Renomy!”', 'ok');
        }
      }
    });

    registerCustomClient({
      id: 'conspiracy_waldek', titleBadge: 'TAJNY KLIENT', personality: 'paranoid',
      weight: 0.048, minDay: 2, tier: 3, gender: 'm', name: 'Waldemar', surname: 'Sygnał', age: 46,
      forcePaymentMethod: 'cash', forceFakeNote: false, forceMinBanknoteGr: 10000, strictChange: true, tipBonusGr: 600,
      appearancePatch: {
        build: 'average', faceShape: 'sharp', skin: SKIN_TONES[2],
        hair: 'messy', hairColor: HAIR_COLORS[2], beard: 'mutton_chops',
        eyeStyle: 'wide', eyeColor: '#15803d', nose: 'sharp',
        outfit: 'poncho_rain', outfitColor: OUTFIT_COLORS[10], shirtColor: '#18181b',
        neckwear: 'none', glasses: 'thick_black', faceMark: 'nose_ring',
        headwear: 'hood_up', hatColor: '#365314', wrinkles: 1, earrings: false
      },
      introLines: [
        'Tylko cicho... Satelity dziś nisko latają, więc płacę wyłącznie gotówką z materaca!',
        'Potrzebuję zestawu przetrwania bez żadnego śladu w sieci.'
      ],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['batteries', 'sim_starter', 'matches_box', 'padlock_brass', 'ramen_cup', 'water_pack', 'news_daily'], 3)
    });

    // Powiązanie wszystkich 10 Eventów Dnia z pulami VIP-ów
    registerEventPool('match_day', { clients: [customClientsRegistry.get('stadium_fan'), customClientsRegistry.get('rock_legend'), customClientsRegistry.get('neko_vip')] });
    registerEventPool('payday', { clients: [customClientsRegistry.get('noble_mecepy'), customClientsRegistry.get('neko_vip'), customClientsRegistry.get('tiktok_critic')] });
    registerEventPool('counterfeit_wave', { clients: [customClientsRegistry.get('forger_edek'), customClientsRegistry.get('conspiracy_waldek'), customClientsRegistry.get('grandma_detective')] });
    registerEventPool('inspection_day', { clients: [customClientsRegistry.get('prl_director'), customClientsRegistry.get('inspector_18'), customClientsRegistry.get('grandma_detective')] });
    registerEventPool('school_rush', { clients: [customClientsRegistry.get('bear_cosplayer'), customClientsRegistry.get('tiktok_critic'), customClientsRegistry.get('cyber_courier')] });
    registerEventPool('heatwave', { clients: [customClientsRegistry.get('tourist_lost'), customClientsRegistry.get('cyber_courier'), customClientsRegistry.get('stadium_fan')] });
    registerEventPool('retro_festival', { clients: [customClientsRegistry.get('collector_retro'), customClientsRegistry.get('dj_vinyl'), customClientsRegistry.get('rock_legend')] });
    registerEventPool('night_shift_change', { clients: [customClientsRegistry.get('night_miner'), customClientsRegistry.get('rock_legend'), customClientsRegistry.get('prl_director')] });
    registerEventPool('lottery_fever', { clients: [customClientsRegistry.get('noble_mecepy'), customClientsRegistry.get('grandma_detective'), customClientsRegistry.get('tourist_lost')] });
  }

  initBuiltInSpecialClients();

  function maybePickCustomClientSpec(session) {
    const day = (session && session.day) || 1;
    const seenToday = (session && session._seenSpecialToday) || (session ? (session._seenSpecialToday = []) : []);
    const dayEvt = session && session.dayEvent ? getDayEventById(session.dayEvent) : null;
    const poolId = activeEventPoolId || (dayEvt && dayEvt.eventPool) || null;
    const pool = poolId ? eventPoolsRegistry.get(poolId) : null;

    if (pool && Array.isArray(pool.clients)) {
      const shuffled = pool.clients.slice().sort(() => Math.random() - 0.5);
      for (let i = 0; i < shuffled.length; i++) {
        const c = shuffled[i];
        if (!c || (c.minDay || 1) > day) continue;
        if (c.uniquePerDay && seenToday.indexOf(c.id) >= 0) continue;
        if (chance(clamp((Number(c.weight) || 0.055) * 2.4, 0.06, 0.36))) { seenToday.push(c.id); return c; }
      }
    }

    const candidates = [];
    customClientsRegistry.forEach((c) => {
      if ((c.minDay || 1) > day) return;
      if (c.uniquePerDay && seenToday.indexOf(c.id) >= 0) return;
      candidates.push(c);
    });
    if (candidates.length === 0) return null;

    const chosen = pick(candidates);
    if (chosen && chance(clamp(Number(chosen.weight) || 0.05, 0, 0.35))) { seenToday.push(chosen.id); return chosen; }
    return null;
  }

  function maybePickRecurringRegular(session) {
    if (!chance(0.40)) return null;
    const lastId = session && session._lastRegularId;
    const pool = RECURRING_REGULARS.filter((r) => r.id !== lastId);
    const chosen = pick(pool.length > 0 ? pool : RECURRING_REGULARS);
    if (!chosen) return null;

    if (session) {
      session._lastRegularId = chosen.id;
      if (!session._regularVisits || typeof session._regularVisits !== 'object') session._regularVisits = {};
      session._regularVisits[chosen.id] = (session._regularVisits[chosen.id] || 0) + 1;
    }
    return chosen;
  }

  // =========================================================================
  // 4. GENERATOR WYGLĄDU POSTACI HD Z 14 SPÓJNYMI ARCHETYPAMI STYLISTYCZNYMI
  // =========================================================================
  const VISUAL_ARCHETYPES = Object.freeze([
    {
      id: 'cyber_street',
      outfits: ['hoodie', 'bomber', 'varsity'],
      hairsM: ['undercut', 'spiky', 'dreads', 'mohawk'],
      hairsF: ['side_shave', 'twintails', 'bangs_long', 'afro_puffs'],
      headwear: ['headphones', 'cat_ears_cyber', 'beanie', 'hood_up', 'none'],
      glasses: ['cyber_visor', 'none', 'none', 'thick_black'],
      neckwear: ['choker', 'silver_chain', 'none'],
      marks: ['star_sticker', 'piercing_lip', 'nose_ring', 'none'],
      dyedHairChance: 0.65
    },
    {
      id: 'prl_classic',
      outfits: ['sweater_prl', 'trench', 'cardigan', 'flannel'],
      hairsM: ['combover', 'mullet_prl', 'short_side', 'bald'],
      hairsF: ['bob', 'bun', 'short_side', 'long_straight'],
      headwear: ['beret_moher', 'flat_cap', 'ushanka', 'fedora', 'none'],
      glasses: ['reading_half', 'round_gold', 'none'],
      neckwear: ['scarf_knit', 'pearls', 'none'],
      marks: ['beauty_mark', 'rosy_cold', 'none', 'none'],
      dyedHairChance: 0.0
    },
    {
      id: 'sporty_fit',
      outfits: ['jersey', 'tracksuit', 'hoodie', 'varsity'],
      hairsM: ['buzz', 'short_side', 'spiky', 'curtains'],
      hairsF: ['ponytail', 'bun', 'braids', 'afro_puffs'],
      headwear: ['sun_visor', 'baseball_cap', 'bike_helmet', 'bandana', 'none'],
      glasses: ['sport_wrap', 'none', 'none'],
      neckwear: ['whistle', 'none', 'none'],
      marks: ['blush_heavy', 'freckles', 'bandaid', 'none'],
      dyedHairChance: 0.12
    },
    {
      id: 'rock_goth',
      outfits: ['leather', 'band_tee', 'goth_coat', 'denim'],
      hairsM: ['long_wavy', 'shaggy', 'mohawk', 'pompadour', 'dreads'],
      hairsF: ['long_wavy', 'bangs_long', 'side_shave', 'bob'],
      headwear: ['bandana', 'beanie', 'none', 'none'],
      glasses: ['aviators', 'round_gold', 'none'],
      neckwear: ['silver_chain', 'choker', 'none'],
      marks: ['piercing_lip', 'piercing_brow', 'nose_ring', 'tattoo_neck', 'scar'],
      dyedHairChance: 0.42
    },
    {
      id: 'corpio_pro',
      outfits: ['suit', 'trench', 'turtleneck', 'cardigan'],
      hairsM: ['short_side', 'pompadour', 'undercut', 'combover'],
      hairsF: ['bob', 'bun', 'long_straight', 'ponytail'],
      headwear: ['none', 'none', 'fedora'],
      glasses: ['thick_black', 'round_gold', 'cat_glasses', 'none'],
      neckwear: ['lanyard', 'bowtie', 'pearls', 'none'],
      marks: ['none', 'none', 'beauty_mark'],
      dyedHairChance: 0.05
    },
    {
      id: 'worker_crew',
      outfits: ['vest_hivis', 'overalls', 'flannel', 'denim'],
      hairsM: ['buzz', 'short_side', 'shaggy', 'bald'],
      hairsF: ['ponytail', 'bun', 'short_side'],
      headwear: ['hard_hat', 'flat_cap', 'beanie', 'baseball_cap', 'none'],
      glasses: ['none', 'none', 'aviators'],
      neckwear: ['bandana_neck', 'none', 'none'],
      marks: ['smudge', 'bandaid', 'scar', 'none'],
      dyedHairChance: 0.0
    },
    {
      id: 'summer_tourist',
      outfits: ['hawaiian', 'denim', 'hoodie', 'jersey'],
      hairsM: ['curtains', 'shaggy', 'curly_afro', 'short_side'],
      hairsF: ['long_wavy', 'braids', 'ponytail', 'bob'],
      headwear: ['bucket_hat', 'cowboy_hat', 'sun_visor', 'baseball_cap', 'none'],
      glasses: ['aviators', 'heart_shades', 'sport_wrap', 'none'],
      neckwear: ['lanyard', 'bandana_neck', 'none'],
      marks: ['freckles', 'blush_heavy', 'none'],
      dyedHairChance: 0.15
    },
    {
      id: 'cozy_rain',
      outfits: ['poncho_rain', 'puffer', 'turtleneck', 'cardigan', 'sweater_prl'],
      hairsM: ['messy', 'curtains', 'short_side', 'shaggy'],
      hairsF: ['bob', 'long_straight', 'bun', 'braids'],
      headwear: ['hood_up', 'beanie', 'bucket_hat', 'ushanka', 'none'],
      glasses: ['round_gold', 'thick_black', 'none'],
      neckwear: ['scarf_knit', 'none'],
      marks: ['rosy_cold', 'freckles', 'none'],
      dyedHairChance: 0.10
    },
    {
      id: 'kawaii_fandom',
      outfits: ['hoodie', 'varsity', 'cardigan', 'sweater_prl'],
      hairsM: ['curtains', 'messy', 'shaggy', 'spiky'],
      hairsF: ['twintails', 'bangs_long', 'afro_puffs', 'long_wavy'],
      headwear: ['cat_ears', 'bear_ears', 'cat_ears_cyber', 'crown_mini', 'headphones'],
      glasses: ['heart_shades', 'round_gold', 'none'],
      neckwear: ['choker', 'bowtie', 'none'],
      marks: ['blush_heavy', 'star_sticker', 'freckles', 'none'],
      dyedHairChance: 0.58
    },
    {
      id: 'medic_shift',
      outfits: ['scrubs', 'puffer', 'hoodie'],
      hairsM: ['short_side', 'buzz', 'curtains'],
      hairsF: ['bun', 'ponytail', 'bob'],
      headwear: ['none', 'none', 'beanie'],
      glasses: ['round_gold', 'thick_black', 'none'],
      neckwear: ['stethoscope', 'lanyard', 'none'],
      marks: ['none', 'freckles'],
      dyedHairChance: 0.08
    },
    {
      id: 'retro_dandy',
      outfits: ['suit', 'turtleneck', 'trench', 'varsity'],
      hairsM: ['pompadour', 'short_side', 'long_wavy'],
      hairsF: ['bob', 'long_wavy', 'bun'],
      headwear: ['fedora', 'cowboy_hat', 'none'],
      glasses: ['monocle', 'cat_glasses', 'round_gold', 'none'],
      neckwear: ['bowtie', 'scarf_knit', 'gold_chain'],
      marks: ['beauty_mark', 'none'],
      dyedHairChance: 0.06
    },
    {
      id: 'skater_chill',
      outfits: ['varsity', 'hoodie', 'band_tee', 'denim', 'bomber'],
      hairsM: ['curtains', 'messy', 'dreads', 'shaggy'],
      hairsF: ['side_shave', 'braids', 'messy', 'ponytail'],
      headwear: ['beanie', 'baseball_cap', 'bucket_hat', 'headphones', 'none'],
      glasses: ['none', 'thick_black', 'cyber_visor'],
      neckwear: ['silver_chain', 'bandana_neck', 'none'],
      marks: ['bandaid', 'nose_ring', 'freckles', 'none'],
      dyedHairChance: 0.35
    }
  ]);

  function pickArchetypeForClient(ageGroup, tier, persId, weather) {
    if (weather === 'rain' && chance(0.32)) return VISUAL_ARCHETYPES.find((a) => a.id === 'cozy_rain');
    if (ageGroup === 'senior') return pick([VISUAL_ARCHETYPES[1], VISUAL_ARCHETYPES[7], VISUAL_ARCHETYPES[10]]);
    if (tier === 3) return pick([VISUAL_ARCHETYPES[4], VISUAL_ARCHETYPES[9], VISUAL_ARCHETYPES[10]]);
    if (persId === 'alt') return pick([VISUAL_ARCHETYPES[3], VISUAL_ARCHETYPES[0], VISUAL_ARCHETYPES[11]]);
    if (persId === 'sporty') return VISUAL_ARCHETYPES[2];
    if (persId === 'gamer') return pick([VISUAL_ARCHETYPES[0], VISUAL_ARCHETYPES[8], VISUAL_ARCHETYPES[11]]);
    if (persId === 'prl_oldschool') return pick([VISUAL_ARCHETYPES[1], VISUAL_ARCHETYPES[5]]);
    if (ageGroup === 'minor' || ageGroup === 'young') return pick([VISUAL_ARCHETYPES[0], VISUAL_ARCHETYPES[2], VISUAL_ARCHETYPES[8], VISUAL_ARCHETYPES[11], VISUAL_ARCHETYPES[6]]);
    return pick(VISUAL_ARCHETYPES);
  }

  function generateAppearance(opts = {}) {
    const gender = opts.gender || (chance(0.52) ? 'm' : 'f');
    const ageGroup = opts.ageGroup || 'adult';
    const tier = opts.tier || 1;
    const persId = opts.personality || 'chill_regular';
    const weather = opts.weather || 'clear';

    const useArchetype = chance(0.82);
    const arch = useArchetype ? pickArchetypeForClient(ageGroup, tier, persId, weather) : null;

    const skin = pick(SKIN_TONES);
    const eyeColor = pick(EYE_COLORS);

    let hairColor = pick(HAIR_COLORS.slice(0, 6));
    if (ageGroup === 'senior') hairColor = chance(0.82) ? pick(HAIR_COLORS.slice(6, 8)) : pick(HAIR_COLORS.slice(1, 3));
    else if (chance(arch ? arch.dyedHairChance : ((persId === 'alt' || ageGroup === 'young' || tier === 4) ? 0.30 : 0.08))) {
      hairColor = pick(HAIR_COLORS.slice(8));
    }

    let hairPool = arch
      ? (gender === 'f' ? arch.hairsF : arch.hairsM).slice()
      : (gender === 'f'
        ? ['long_straight', 'long_wavy', 'bob', 'ponytail', 'bun', 'bangs_long', 'braids', 'curly_afro', 'messy', 'short_side', 'twintails', 'side_shave', 'afro_puffs']
        : ['short_side', 'undercut', 'buzz', 'spiky', 'messy', 'mullet_prl', 'long_wavy', 'curly_afro', 'bald', 'combover', 'mohawk', 'ponytail', 'dreads', 'curtains', 'pompadour', 'shaggy']);
    if (ageGroup === 'minor') hairPool = hairPool.filter((h) => h !== 'bald' && h !== 'combover');
    if (ageGroup === 'senior' && gender === 'm' && chance(0.65)) hairPool = ['bald', 'combover', 'short_side', 'buzz', 'shaggy'];
    const hair = pick(hairPool.length > 0 ? hairPool : ['short_side']);

    let beard = 'none';
    if (gender === 'm') {
      if (ageGroup === 'minor') beard = chance(0.10) ? 'stubble' : 'none';
      else if (ageGroup === 'senior') beard = pick(['mustache_prl', 'full_beard', 'long_beard', 'wizard_beard', 'handlebar', 'mutton_chops', 'none']);
      else beard = chance(0.56) ? pick(['stubble', 'mustache_prl', 'handlebar', 'goatee', 'full_beard', 'soul_patch', 'mutton_chops']) : 'none';
    }

    let build = pick(PARTS_CATALOG.builds);
    if (ageGroup === 'minor') build = chance(0.75) ? 'slim' : 'average';
    if (tier === 3 && chance(0.45)) build = 'average';

    const faceShape = pick(PARTS_CATALOG.faceShapes);
    const nose = pick(PARTS_CATALOG.noses);

    let eyeStyle = pick(['normal', 'wide', 'narrow', 'cat_eye', 'tired']);
    if (ageGroup === 'senior') eyeStyle = chance(0.72) ? 'elderly' : 'tired';
    else if (persId === 'sleepy') eyeStyle = 'tired';
    else if (persId === 'paranoid') eyeStyle = chance(0.65) ? 'wide' : 'narrow';
    else if (tier === 3 && chance(0.40)) eyeStyle = 'tired';

    const outfit = arch ? pick(arch.outfits) : pick(PARTS_CATALOG.outfits);
    const outfitColor = pick(OUTFIT_COLORS);
    const shirtColor = pick(['#f8fafc', '#e2e8f0', '#fef3c7', '#1e293b', '#fecaca', '#bae6fd', '#d9f99d', '#fbcfe8', '#fde68a']);

    let neckwear = arch ? pick(arch.neckwear) : (chance(0.32) ? pick(PARTS_CATALOG.neckwear.slice(1)) : 'none');
    if (outfit === 'scrubs' && chance(0.70)) neckwear = 'stethoscope';

    const glasses = arch ? pick(arch.glasses) : (chance(0.28) ? pick(PARTS_CATALOG.glasses.slice(1)) : 'none');
    const faceMark = arch ? pick(arch.marks) : (chance(0.30) ? pick(PARTS_CATALOG.faceMarks.slice(1)) : 'none');

    let headwear = arch ? pick(arch.headwear) : (chance(0.40) ? pick(PARTS_CATALOG.headwear.slice(1)) : 'none');
    if (headwear === 'beret_moher' && gender === 'm') headwear = 'flat_cap';
    if (outfit === 'poncho_rain' && chance(0.55)) headwear = 'hood_up';

    const hatColor = pick([
      '#dc2626', '#1d4ed8', '#15803d', '#18181b', '#d97706', '#7c3aed',
      '#ec4899', '#64748b', '#78350f', '#0ea5e9', '#facc15', '#365314'
    ]);
    const earFurColor = (headwear === 'cat_ears' || headwear === 'cat_ears_cyber' || headwear === 'bear_ears')
      ? pick([hairColor.base, '#18181b', '#f8fafc', '#f59e0b', '#ec4899', '#a855f7', '#78350f'])
      : '#18181b';

    const base = {
      gender, ageGroup, build, faceShape, skin,
      hair, hairColor, beard, eyeStyle, eyeColor,
      nose, outfit, outfitColor, shirtColor, neckwear,
      glasses, faceMark, headwear, hatColor, earFurColor,
      wrinkles: ageGroup === 'senior' ? 2 : (ageGroup === 'adult' && chance(0.28) ? 1 : 0),
      earrings: (gender === 'f' && chance(0.52)) || (persId === 'alt' && chance(0.68)) || (gender === 'm' && chance(0.18))
    };

    if (opts.patch && typeof opts.patch === 'object') Object.assign(base, opts.patch);
    return base;
  }

  // =========================================================================
  // 5. PŁATNOŚCI (WYLICZONA KWOTA <= 16 + forceExactCash + FAŁSZYWKI + ZUŻYCIE)
  // =========================================================================
  const SUSPECT_ALERT_REASONS = Object.freeze([
    'Banknot przykuł Twoją uwagę — sprawdź pod lupą, czy jest oryginalny!',
    'Papier wygląda nietypowo lub jest zużyty — zerknij pod lupę przed przyjęciem.',
    'Coś w tym banknocie wygląda podejrzanie — sprawdź go pod lupą!'
  ]);

  function makeSerial(prefix) {
    return `${prefix || 'MC'}${randInt(100000, 999999)}`;
  }

  function buildCashPayment(totalGr, tier, allowFake = true, day = 1, opts = {}) {
    const dane = D();
    const diffSpec = typeof dane.getDifficultySpec === 'function' ? dane.getDifficultySpec(opts.difficulty || 'normal') : { fakeMult: 1, exactCashChance: 0.24 };
    const notes = [];
    const bankValues = [1000, 2000, 5000, 10000, 20000, 50000];
    const minBankGr = Number(opts.forceMinBanknoteGr) || 0;
    const forceFake = Boolean(opts.forceFakeNote);
    const forceExact = Boolean(opts.forceExactCash);
    const fakeBonus = Number(opts.fakeBonus) || 0;
    const safeTotal = Math.max(50, Math.round(Number(totalGr) || 500));

    let isExactPayment = false;
    const canTryExact = forceExact || Boolean(
      opts.allowExactCash !== false &&
      !opts.exactSingleBanknoteGr &&
      minBankGr <= 0 &&
      !forceFake &&
      !opts.paydayBoost &&
      chance(diffSpec.exactCashChance || 0.24)
    );

    if (opts.exactSingleBanknoteGr) {
      const val = opts.exactSingleBanknoteGr;
      const bSpec = dane.BANKNOTE_MAP.get(val);
      notes.push({
        valueGr: val, isCoin: false, isFake: false, defect: null, wearType: null, suspectAlert: false,
        serial: makeSerial(bSpec && bSpec.serialPrefix)
      });
    } else if (canTryExact) {
      const exactDenoms = dane.getAutoChangeDenoms(safeTotal);
      const maxExactItems = forceExact ? 30 : 16;
      if (exactDenoms.length > 0 && exactDenoms.length <= maxExactItems) {
        for (let i = 0; i < exactDenoms.length; i++) {
          const val = exactDenoms[i];
          const bSpec = dane.BANKNOTE_MAP.get(val);
          if (bSpec) {
            notes.push({
              valueGr: val, isCoin: false, isFake: false, defect: null, wearType: null, suspectAlert: false,
              serial: makeSerial(bSpec.serialPrefix)
            });
          } else {
            notes.push({ valueGr: val, isCoin: true, isFake: false, defect: null, wearType: null, suspectAlert: false });
          }
        }
        isExactPayment = true;
      }
    }

    if (notes.length === 0) {
      const payWithBig = Boolean(opts.paydayBoost) || minBankGr > 0 || chance(tier >= 3 ? 0.65 : 0.45);
      if (minBankGr <= 0 && !forceFake && safeTotal <= 1000 && chance(0.28)) {
        const roundUpZl = Math.ceil(safeTotal / 100) * 100;
        const extra = chance(0.5) ? 0 : pick([100, 200, 500]);
        let rem = roundUpZl + extra;
        const coinDenoms = [500, 200, 100, 50, 20, 10];
        for (let i = 0; i < coinDenoms.length && rem > 0; i++) {
          while (rem >= coinDenoms[i] && notes.length < 6) {
            notes.push({ valueGr: coinDenoms[i], isCoin: true, isFake: false, defect: null, wearType: null, suspectAlert: false });
            rem -= coinDenoms[i];
          }
        }
        if (rem > 0) notes.push({ valueGr: 100, isCoin: true, isFake: false, defect: null, wearType: null, suspectAlert: false });
      } else {
        const floorGr = Math.max(safeTotal, minBankGr);
        let chosenIdx = bankValues.findIndex((v) => v >= floorGr);
        if (chosenIdx < 0) chosenIdx = bankValues.length - 1;
        if (minBankGr <= 0 && payWithBig && chosenIdx < bankValues.length - 1) {
          if (chosenIdx < 4 || (tier >= 4 && chance(0.40)) || (opts.paydayBoost && chance(0.32))) chosenIdx += 1;
        }

        if (bankValues[chosenIdx] >= safeTotal) {
          const val = bankValues[chosenIdx];
          const bSpec = dane.BANKNOTE_MAP.get(val);
          notes.push({
            valueGr: val, isCoin: false, isFake: false, defect: null, wearType: null, suspectAlert: false,
            serial: makeSerial(bSpec && bSpec.serialPrefix)
          });
        } else {
          let rem = safeTotal;
          for (let i = bankValues.length - 1; i >= 0 && rem > 0; i--) {
            while (rem >= bankValues[i]) {
              const val = bankValues[i];
              const bSpec = dane.BANKNOTE_MAP.get(val);
              notes.push({
                valueGr: val, isCoin: false, isFake: false, defect: null, wearType: null, suspectAlert: false,
                serial: makeSerial(bSpec && bSpec.serialPrefix)
              });
              rem -= val;
            }
          }
          if (rem > 0) {
            notes.push({ valueGr: 1000, isCoin: false, isFake: false, defect: null, wearType: null, suspectAlert: false, serial: makeSerial('MC') });
          }
        }
      }
    }

    const baseFake = allowFake && day >= 2 ? (0.036 + Math.min(0.024, day * 0.004) + fakeBonus) * (diffSpec.fakeMult || 1.0) : 0;
    const fakeChance = forceFake ? 1.0 : clamp(baseFake, 0, 0.28);

    const eligibleFakeNotes = notes.filter((n) => !n.isCoin && n.valueGr >= 2000);
    const allPaperNotes = notes.filter((n) => !n.isCoin);
    let hasSuspectAlert = false;
    let suspectReason = '';

    if (eligibleFakeNotes.length > 0 && chance(fakeChance)) {
      const targetNote = eligibleFakeNotes[0];
      const defect = pick(dane.FAKE_DEFECTS);
      targetNote.isFake = true;
      targetNote.defect = defect.id;
      targetNote.defectHint = defect.hint;
      targetNote.uvNote = defect.uvNote || defect.hint;
      targetNote.suspectAlert = true;
      targetNote.suspectReason = pick(SUSPECT_ALERT_REASONS);
      if (defect.id === 'typo') targetNote.fakeBankText = pick(defect.bankTexts);
      else if (defect.id === 'wrong_color') targetNote.wrongColorValueGr = pick(bankValues.filter((v) => v !== targetNote.valueGr));
      else if (defect.id === 'portrait') targetNote.fakePortraitGag = pick(['sunglasses', 'clown_nose', 'no_crown']);
      hasSuspectAlert = true;
      suspectReason = targetNote.suspectReason;
    } else if (allowFake && allPaperNotes.length > 0 && Array.isArray(dane.BANKNOTE_WEAR_TYPES) && dane.BANKNOTE_WEAR_TYPES.length > 0 && chance(0.095)) {
      const wornNote = allPaperNotes[0];
      const wear = pick(dane.BANKNOTE_WEAR_TYPES);
      wornNote.isFake = false;
      wornNote.wearType = wear.id;
      wornNote.wearLabel = wear.label;
      wornNote.uvNote = wear.uvNote;
      wornNote.suspectAlert = true;
      wornNote.suspectReason = pick(SUSPECT_ALERT_REASONS);
      hasSuspectAlert = true;
      suspectReason = wornNote.suspectReason;
    }

    const paidGr = notes.reduce((sum, n) => sum + n.valueGr, 0);
    return {
      notes,
      paidGr,
      isExactPayment: isExactPayment && paidGr === safeTotal,
      hasFake: notes.some((n) => n.isFake),
      hasSuspectAlert,
      suspectReason
    };
  }

  function getEligibleFuzzyTemplates(session, inStockProds) {
    const dane = D();
    const out = [];
    const templates = dane.REQUEST_TEMPLATES || [];
    for (let i = 0; i < templates.length; i++) {
      const tpl = templates[i];
      const probeReq = { kind: 'fuzzy', templateId: tpl.id };
      const hasGreen = inStockProds.some((p) => dane.evaluateProductMatch(probeReq, p).grade === 'green');
      if (hasGreen) out.push(tpl);
    }
    return out;
  }

  function buildOrderSentence(requests, persObj, session) {
    const parts = requests.map((r) => {
      const txt = r.spokenPhrase || r.spokenLabel || 'coś z półki';
      return r.qty > 1 ? `${r.qty}× ${txt}` : txt;
    });
    const openers = (persObj && persObj.openers) || ['Poproszę', 'Wezmę dzisiaj', 'Podaj mi proszę'];
    let sentence;
    if (parts.length === 1) sentence = `${pick(openers)} ${parts[0]}.`;
    else {
      const last = parts.pop();
      sentence = `${pick(openers)} ${parts.join(', ')} oraz ${last}.`;
    }

    // Kontekstowa reakcja klienta, gdy prosi o wystawiony HIT DNIA
    if (session && session.hitOfDayProdId && requests.some((r) => r.prodId === session.hitOfDayProdId) && chance(0.55)) {
      sentence += ' Widziałem na szybie, że dziś macie na to HIT DNIA!';
    }
    return sentence;
  }

  function buildSmallTalkLine(session, dayEvt, persObj) {
    const dayRatio = clamp(((session && session.dayTimeSec) || 0) / Math.max(1, (session && session.dayDurationSec) || 420), 0, 1);

    // Reakcja na bardzo brudną szybę lub wyjątkową renomę
    if (session && (session.windowDirt || 0) > 0.58 && chance(0.26)) {
      return pick([
        'Dzień dobry! Ledwo pana widać przez tę szybę, przydałaby się szmatka!',
        'Hej! Trochę się okienko zakurzyło od ulicy, ale przynajmniej wiadomo, że otwarte.'
      ]);
    }
    if (session && (session.reputation || 50) >= 82 && chance(0.24)) {
      return pick([
        'Dzień dobry! Pół osiedla mówi, że to najlepszy kiosk w całym mieście!',
        'Witam! Ludzie z sąsiednich bloków specjalnie tu do pana przychodzą na zakupy.'
      ]);
    }
    if (session && session.marginMode === 'high' && chance(0.24)) {
      return pick([
        'Dzień dobry! Ceny dzisiaj trochę w górę poszły, co? No ale jak trzeba, to biorę.',
        'Hej! Drogo tu dzisiaj u pana, ale przynajmniej blisko pod blokiem.'
      ]);
    }
    if (session && session.marginMode === 'low' && chance(0.24)) {
      return pick([
        'Dzień dobry! Ale fajne ceny dzisiaj macie — aż miło zaglądać!',
        'Hej! Słyszałem na osiedlu, że dziś u was taniej niż w markecie!'
      ]);
    }

    // Reakcje na Eventy Dnia
    if (dayEvt && dayEvt.id === 'match_day' && chance(0.45)) {
      return pick([
        'Hej! Słyszałeś? Dziś pełny stadion, pół osiedla idzie na mecz!',
        'Dzień dobry! Przed meczem trzeba zrobić szybkie zaopatrzenie.'
      ]);
    }
    if (dayEvt && dayEvt.id === 'payday' && chance(0.42)) {
      return pick([
        'Dzień dobry! Przyszła wypłata z Banku Mecepy, można poszaleć!',
        'Witam! Dziś dzień wypłaty, pewnie portfele cięższe niż zwykle?'
      ]);
    }
    if (dayEvt && dayEvt.id === 'school_rush' && chance(0.45)) {
      return pick([
        'Cześć! Pod szkołą trzy autokary na wycieczkę stoją, stąd dzisiaj taki tłok!',
        'Dzień dobry! Rano wszyscy pakowali dzieciakom prowiant na wycieczkę.'
      ]);
    }
    if (dayEvt && dayEvt.id === 'heatwave' && chance(0.48)) {
      return pick([
        'Uff, dzień dobry! Asfalt się dzisiaj topi na chodniku — dobrze, że masz lodówkę!',
        'Hej! Ponad trzydzieści stopni w cieniu, ratuj czymś chłodnym!'
      ]);
    }
    if (dayEvt && dayEvt.id === 'retro_festival' && chance(0.45)) {
      return pick([
        'Dzień dobry! Słyszał pan muzykę z placu? Cały festyn retro w stylu lat 80.!',
        'Hej! Wpadłem po drodze z festynu — Twoja budka idealnie pasuje do klimatu!'
      ]);
    }
    if (dayEvt && dayEvt.id === 'night_shift_change' && chance(0.45)) {
      return pick([
        'Szczęść Boże! Właśnie zmiana zjechała, autobusy pękają w szwach.',
        'Czołem! Po robocie najlepsze są szybkie zakupy w budce przy przystanku.'
      ]);
    }
    if (dayEvt && dayEvt.id === 'lottery_fever' && chance(0.45)) {
      return pick([
        'Słyszał pan?! Ktoś rano zdrapał tu w okolicy główną nagrodę!',
        'Dzień dobry! Podobno dziś w zdrapkach szczęście sprzyja jak nigdy!'
      ]);
    }

    if (session && session.weather === 'rain' && chance(0.44)) {
      return pick([
        'Dzień dobry! Ale dzisiaj leje, aż szyba zaparowała...',
        'Bry! W taką ulewę dobrze mieć budkę pod nosem.',
        'Cześć! Biegłem tu z przystanku w ten deszcz.'
      ]);
    }
    if (dayRatio < 0.16 && chance(0.32)) {
      return pick([
        'Dzień dobry z rana! Dobrze, że już od siódmej okienko otwarte.',
        'Bry! Poranny chłodek jeszcze trzyma, ale miasto już się budzi.'
      ]);
    }
    if (dayRatio > 0.78 && chance(0.34)) {
      return pick([
        'Dobry wieczór! Zdążyłem jeszcze przed zamknięciem okienka?',
        'Cześć wieczorkiem! Fajnie te świetlówki wyglądają jak się ściemnia.'
      ]);
    }
    if (persObj && Array.isArray(persObj.intros) && persObj.intros.length > 0) return pick(persObj.intros);
    return 'Dzień dobry! Jak tam dzisiaj ruch przy okienku?';
  }

  function buildDialogSteps(session, visitType, requests, customSpec, regularSpec, visitCount, dayEvt, persObj, paymentMethod, extras) {
    const dane = D();
    const steps = [];

    if (extras && extras.repayCreditGr > 0) {
      steps.push({
        text: `Cześć! Przede wszystkim oddaję ${dane.formatPln(extras.repayCreditGr)}, które ostatnio zapisałeś mi w zeszycie na krechę!`,
        revealsOrder: false
      });
    }

    if (customSpec && Array.isArray(customSpec.introLines) && customSpec.introLines.length > 0) {
      for (let i = 0; i < customSpec.introLines.length; i++) steps.push({ text: customSpec.introLines[i], revealsOrder: false });
    } else if (regularSpec) {
      if (visitCount <= 1 && Array.isArray(regularSpec.firstVisitLines)) {
        for (let i = 0; i < regularSpec.firstVisitLines.length; i++) steps.push({ text: regularSpec.firstVisitLines[i], revealsOrder: false });
      } else if (visitCount === 3 || visitCount === 5 || (visitCount >= 10 && visitCount % 5 === 0)) {
        steps.push({
          text: `To już moja ${visitCount}. wizyta u Ciebie! Za taką wierną obsługę dorzucę dziś specjalną premię stałego klienta!`,
          revealsOrder: false
        });
      } else if (Array.isArray(regularSpec.returnVisitLines) && regularSpec.returnVisitLines.length > 0) {
        steps.push({ text: pick(regularSpec.returnVisitLines), revealsOrder: false });
      }
    } else if (visitType === 'parcel') {
      steps.push({ text: pick(['Dzień dobry! Dostałem SMS-a, że moja Paczka w Kiosku czeka do odbioru.', 'Hej, przyszedłem odebrać przesyłkę z waszego magazynu paczek.']), revealsOrder: false });
    } else if (visitType === 'parcel_send') {
      steps.push({ text: pick(['Dzień dobry! Chciałbym nadać przez wasz kiosk niebieską paczkę kurierską.', 'Hej, można u was nadać paczkę? Mam już wygenerowany kod nadania.']), revealsOrder: false });
    } else if (visitType === 'topup') {
      steps.push({ text: pick(['Dzień dobry, skończyły mi się środki na karcie w telefonie.', 'Hej, zrobisz mi szybkie doładowanie telefonu na terminalu?']), revealsOrder: false });
    } else if (visitType === 'exchange') {
      steps.push({ text: pick(['Przepraszam, nic nie kupuję — poratujesz drobniejszymi do biletomatu?', 'Dzień dobry, da radę rozmienić mi grubszy banknot w szufladzie?']), revealsOrder: false });
    } else if (chance((persObj && persObj.smallTalkRate) || 0.50)) {
      steps.push({ text: buildSmallTalkLine(session, dayEvt, persObj), revealsOrder: false });
    }

    if (visitType === 'parcel') {
      steps.push({ text: `Kod odbioru mojej paczki to ${extras.parcelCode}. Wpisz go proszę na terminalu i znajdź pudełko!`, revealsOrder: true });
    } else if (visitType === 'parcel_send') {
      steps.push({ text: `Paczka leci do miasta ${extras.sendCity}, kod nadania: ${extras.sendCode}. Wpisz kod na terminalu i odłóż paczkę na wolny slot regału!`, revealsOrder: true });
    } else if (visitType === 'topup') {
      steps.push({ text: `Poproszę doładowanie ${extras.topupOperator} za ${dane.formatPln(extras.topupAmountGr)}. Wpisz kwotę na terminalu, płacę gotówką!`, revealsOrder: true });
    } else if (visitType === 'exchange') {
      steps.push({ text: `Rozmień proszę te ${dane.formatPln(extras.exchangeNoteGr)} na mniejsze nominały. Dzięki wielkie!`, revealsOrder: true });
    } else if (visitType === 'scratch_win') {
      steps.push({ text: `Hej! Wygrałem w zdrapce ${dane.formatPln(extras.scratchPrizeGr)}! Wypłacisz nagrodę z kasy?`, revealsOrder: true });
    } else {
      steps.push({ text: buildOrderSentence(requests, persObj, session), revealsOrder: true });

      if (!customSpec && persObj && persObj.id !== 'hurried' && chance(0.26)) {
        const payNote = paymentMethod === 'card'
          ? pick(['Tylko zaznaczam — będę płacić zbliżeniowo kartą.', 'Zeskanuj wszystko spokojnie, zapłacę kartą.'])
          : pick(['Mam gotówkę z Banku Mecepy, tylko sprawdź czy będzie jak wydać.', 'Płacę gotówką, na spokojnie.']);
        steps.push({ text: payNote, revealsOrder: true });
      }
    }

    return steps;
  }

  function buildDobForAge(currentDate, ageYears, edgeCase = false) {
    let y = currentDate.y - ageYears;
    let m = randInt(1, 12);
    let d = randInt(1, 28);

    if (edgeCase) {
      if (ageYears === 17) {
        y = currentDate.y - 18;
        if (currentDate.m < 12) { m = randInt(currentDate.m + 1, 12); d = randInt(1, 28); }
        else if (currentDate.d < 28) { m = 12; d = randInt(currentDate.d + 1, 28); }
        else { y = currentDate.y - 17; m = randInt(1, 6); }
      } else if (ageYears === 18) {
        y = currentDate.y - 18;
        if (currentDate.m > 1) { m = randInt(1, currentDate.m - 1); d = randInt(1, 28); }
        else { m = 1; d = Math.max(1, currentDate.d - randInt(0, Math.max(0, currentDate.d - 1))); }
      }
    }
    return { y, m, d };
  }

  function makePesel(dob, gender) {
    const yy = String(dob.y % 100).padStart(2, '0');
    const mmNum = dob.y >= 2000 ? dob.m + 20 : dob.m;
    const mm = String(mmNum).padStart(2, '0');
    const dd = String(dob.d).padStart(2, '0');
    const tail = `${randInt(100, 999)}${gender === 'f' ? pick([0, 2, 4, 6, 8]) : pick([1, 3, 5, 7, 9])}${randInt(0, 9)}`;
    return `${yy}${mm}${dd}${tail}`;
  }

  let nextClientId = 1;

  function generateClient(session, opts = {}) {
    const dane = D();
    const diffSpec = typeof dane.getDifficultySpec === 'function' ? dane.getDifficultySpec(session) : { id: 'normal', fakeMult: 1, patienceEnabled: false };
    const repTier = dane.getReputationTier(session.reputation);
    const hasLed = dane.hasUpgrade(session, 'eq_led_sign');
    const hasTerminal5G = dane.hasUpgrade(session, 'eq_fast_terminal');
    const dayEvt = getDayEventById(session.dayEvent || 'normal');

    const customSpec = opts.customSpec || maybePickCustomClientSpec(session);
    const regularSpec = (!customSpec && !opts.noRegular) ? maybePickRecurringRegular(session) : null;
    const visitCount = (regularSpec && session && session._regularVisits) ? (session._regularVisits[regularSpec.id] || 1) : 1;

    let tierObj = CLIENT_TIERS[0];
    if (customSpec && customSpec.tier) tierObj = CLIENT_TIERS[clamp(customSpec.tier - 1, 0, 3)];
    else if (regularSpec && regularSpec.tier) tierObj = CLIENT_TIERS[clamp(regularSpec.tier - 1, 0, 3)];
    else {
      const richRoll = Math.random();
      const richThreshold = clamp(repTier.richChance + (hasLed ? 0.14 : 0) + (dayEvt.id === 'payday' ? 0.15 : 0), 0.04, 0.78);
      if (richRoll < richThreshold * 0.28 && session.day >= 2) tierObj = CLIENT_TIERS[3];
      else if (richRoll < richThreshold) tierObj = CLIENT_TIERS[2];
      else if (chance(0.55)) tierObj = CLIENT_TIERS[1];
      else tierObj = CLIENT_TIERS[0];
    }

    const persKey = (customSpec && customSpec.personality)
      || (regularSpec && regularSpec.personality)
      || (tierObj.tier === 3 ? pick(['hurried', 'grumpy', 'polite', 'sporty']) : pick(PERSONALITY_KEYS));
    const persObj = PERSONALITIES[persKey] || PERSONALITIES.chill_regular;

    const waitingPickupParcels = (session.parcels || []).filter((p) => !p.pickedUp && p.direction !== 'send');
    const freeParcelSlots = typeof dane.getFreeParcelSlotIndices === 'function' ? dane.getFreeParcelSlotIndices(session) : [];
    const canScratchWin = dane.hasUpgrade(session, 'lic_press_scratch') && session.day >= 2;
    let visitType = (customSpec && customSpec.visitType) || 'shopping';

    // Stali bywalcy nie dostają losowych wizyt usługowych psujących dialog!
    if (!customSpec && !regularSpec && visitType === 'shopping' && !opts.forceShopping) {
      const scratchExtra = dayEvt.id === 'lottery_fever' ? 0.08 : 0;
      const serviceRoll = Math.random();
      if (waitingPickupParcels.length > 0 && serviceRoll < 0.13) visitType = 'parcel';
      else if (freeParcelSlots.length > 0 && serviceRoll >= 0.13 && serviceRoll < 0.25) visitType = 'parcel_send';
      else if (serviceRoll >= 0.25 && serviceRoll < 0.34) visitType = 'topup';
      else if (session.day >= 2 && serviceRoll >= 0.34 && serviceRoll < 0.41) visitType = 'exchange';
      else if (canScratchWin && serviceRoll >= 0.41 && serviceRoll < (0.49 + scratchExtra)) visitType = 'scratch_win';
    }

    const requests = [];
    let hasAge18Item = false;

    if (visitType === 'shopping') {
      const allProds = getAllProductsSafe();
      const unlocked = allProds.filter((p) => dane.isProductUnlocked(session, p.id));
      const inStock = unlocked.filter((p) => (session.stock[p.id] || 0) > 0);
      const pool = inStock.length > 0 ? inStock : unlocked;

      if (customSpec && typeof customSpec.requestFactory === 'function') {
        (customSpec.requestFactory(session) || []).forEach((r) => requests.push(r));
      } else if (regularSpec) {
        const wantCount = randInt(1, Math.min(3, Math.max(1, pool.length)));
        const prefProds = (regularSpec.preferredItems || [])
          .map((id) => getProductByIdSafe(id))
          .filter((p) => p && dane.isProductUnlocked(session, p.id) && (session.stock[p.id] || 0) > 0);
        const eligibleFuzzy = getEligibleFuzzyTemplates(session, pool).filter((t) => (regularSpec.fuzzyTemplates || []).indexOf(t.id) >= 0);
        const usedIds = new Set();
        const usedTpls = new Set();

        for (let i = 0; i < wantCount; i++) {
          if (eligibleFuzzy.length > 0 && chance(0.42)) {
            const availT = eligibleFuzzy.filter((t) => !usedTpls.has(t.id));
            if (availT.length > 0) { const t = pick(availT); usedTpls.add(t.id); requests.push(makeFuzzyRequest(t, i + 1)); continue; }
          }
          const availPref = prefProds.filter((p) => !usedIds.has(p.id));
          const availAny = pool.filter((p) => !usedIds.has(p.id));
          const chosen = availPref.length > 0 ? pickWeightedProduct(availPref, session, tierObj.tier) : pickWeightedProduct(availAny, session, tierObj.tier);
          if (!chosen) break;
          usedIds.add(chosen.id);
          requests.push(makeExactRequest(chosen, i + 1));
        }
      } else {
        const maxExtra = (dayEvt.id === 'payday' || dayEvt.id === 'match_day') ? 1 : 0;
        const count = randInt(tierObj.minItems, Math.min(tierObj.maxItems + maxExtra, Math.max(1, pool.length)));
        const fuzzyPool = getEligibleFuzzyTemplates(session, pool);
        const usedTplIds = new Set();
        const usedProdIds = new Set();

        for (let i = 0; i < count; i++) {
          if (fuzzyPool.length > 0 && chance(tierObj.fuzzyRate)) {
            const availTpls = fuzzyPool.filter((t) => !usedTplIds.has(t.id));
            if (availTpls.length > 0) { const t = pick(availTpls); usedTplIds.add(t.id); requests.push(makeFuzzyRequest(t, i + 1)); continue; }
          }
          const availProds = pool.filter((p) => !usedProdIds.has(p.id));
          if (availProds.length === 0) break;
          const chosenProd = pickWeightedProduct(availProds, session, tierObj.tier);
          if (!chosenProd) break;
          usedProdIds.add(chosenProd.id);
          requests.push(makeExactRequest(chosenProd, i + 1));
        }
      }

      requests.forEach((r) => { if (r.age18) hasAge18Item = true; });
    }

    let ageGroup = pick(['young', 'adult', 'adult', 'senior']);
    let ageYears = 30;
    let edgeDob = Boolean(customSpec && customSpec.forceEdgeMinor);

    if (customSpec && customSpec.age) {
      ageYears = customSpec.age;
      ageGroup = ageYears < 18 ? 'minor' : (ageYears <= 24 ? 'young' : (ageYears >= 55 ? 'senior' : 'adult'));
    } else if (regularSpec && regularSpec.age) {
      ageYears = regularSpec.age;
      ageGroup = ageYears < 18 ? 'minor' : (ageYears <= 24 ? 'young' : (ageYears >= 55 ? 'senior' : 'adult'));
      edgeDob = ageYears === 17;
    } else if (hasAge18Item) {
      const minorChance = dayEvt.id === 'inspection_day' ? 0.34 : 0.24;
      const roll18 = Math.random();
      if (roll18 < minorChance) { ageGroup = 'minor'; ageYears = pick([15, 16, 17, 17]); edgeDob = ageYears === 17 && chance(0.55); }
      else if (roll18 < 0.56) { ageGroup = 'young'; ageYears = randInt(18, 22); edgeDob = ageYears === 18 && chance(0.55); }
      else if (roll18 < 0.82) { ageGroup = 'adult'; ageYears = randInt(25, 52); }
      else { ageGroup = 'senior'; ageYears = randInt(56, 74); }
    } else {
      if (dayEvt.id === 'school_rush' && chance(0.45)) { ageGroup = 'young'; ageYears = randInt(15, 19); }
      else if (ageGroup === 'young') ageYears = randInt(16, 23);
      else if (ageGroup === 'adult') ageYears = randInt(24, 54);
      else ageYears = randInt(56, 75);
    }

    const gender = (customSpec && customSpec.gender) || (regularSpec && regularSpec.gender) || (chance(0.52) ? 'm' : 'f');
    const firstName = (customSpec && customSpec.name) || (regularSpec && regularSpec.name) || pick(gender === 'f' ? NAMES_F : NAMES_M);
    let surname = (customSpec && customSpec.surname) || (regularSpec && regularSpec.surname) || pick(SURNAMES);
    if (!customSpec && !regularSpec && gender === 'f' && surname.endsWith('ski')) surname = `${surname.slice(0, -1)}a`;
    if (!customSpec && !regularSpec && gender === 'f' && surname.endsWith('cki')) surname = `${surname.slice(0, -1)}a`;

    const dob = buildDobForAge(session.date, ageYears, edgeDob);
    const isAdult = dane.isBirthDateAdult(dob, session.date);
    const appearance = regularSpec
      ? Object.assign({ gender, ageGroup: !isAdult ? 'minor' : ageGroup }, regularSpec.appearance)
      : generateAppearance({
          gender,
          ageGroup: !isAdult ? 'minor' : ageGroup,
          tier: tierObj.tier,
          personality: persObj.id,
          weather: session.weather || 'clear',
          patch: customSpec && customSpec.appearancePatch
        });

    let parcelTarget = null, sendCode = '', sendCity = '', topupOffer = null, topupOperator = '', exchangeNoteGr = 0, scratchPrizeGr = 0;

    if (visitType === 'parcel') parcelTarget = pick(waitingPickupParcels);
    else if (visitType === 'parcel_send') {
      const usedCodes = new Set((session.parcels || []).map((p) => p.code));
      sendCode = String(randInt(1000, 9999));
      while (usedCodes.has(sendCode)) sendCode = String(randInt(1000, 9999));
      sendCity = pick(dane.PARCEL_SEND_CITIES || ['Katowice', 'Bytom', 'Kraków']);
    } else if (visitType === 'topup') {
      topupOffer = pick(dane.TOPUP_OFFERS || [{ amountGr: 2000, feeGr: 200, operators: ['MecepyTel'] }]);
      topupOperator = pick(topupOffer.operators || ['MecepyTel']);
    } else if (visitType === 'exchange') exchangeNoteGr = chance(0.65) ? 5000 : 10000;
    else if (visitType === 'scratch_win') scratchPrizeGr = dayEvt.id === 'lottery_fever' ? pick([2000, 5000, 5000]) : pick([1000, 2000, 5000]);

    let paymentMethod = 'cash';
    if (visitType === 'shopping') {
      if (customSpec && customSpec.forcePaymentMethod) paymentMethod = customSpec.forcePaymentMethod;
      else if (persObj.id === 'paranoid') paymentMethod = 'cash';
      else paymentMethod = chance(clamp(tierObj.cardChance + (dayEvt.cardBonus || 0), 0.08, 0.85)) ? 'card' : 'cash';
    }

    const creditTabs = (session && session.creditTabs) || {};
    const repayCreditGr = (regularSpec && Number(creditTabs[regularSpec.id]) > 0) ? Number(creditTabs[regularSpec.id]) : 0;
    const wantsCreditShortageGr = (regularSpec && !repayCreditGr && visitType === 'shopping' && paymentMethod === 'cash' && visitCount >= 2 && chance(0.22))
      ? pick([200, 300, 400, 500]) : 0;

    const dialogSteps = buildDialogSteps(
      session, visitType, requests, customSpec, regularSpec, visitCount, dayEvt, persObj, paymentMethod,
      { repayCreditGr, parcelCode: parcelTarget ? parcelTarget.code : '', sendCode, sendCity, topupAmountGr: topupOffer ? topupOffer.amountGr : 0, topupOperator, exchangeNoteGr, scratchPrizeGr }
    );
    const startsRevealed = Boolean(dialogSteps[0] && dialogSteps[0].revealsOrder);

    let canRethink = false, canAddOn = false;
    if (visitType === 'shopping' && !customSpec) {
      const rethinkProb = session.marginMode === 'high' ? 0.18 : 0.11;
      if (requests.length >= 2 && chance(rethinkProb)) canRethink = true;
      else if (requests.length <= 3 && chance(0.15)) canAddOn = true;
    }

    const cardFailsOnce = !hasTerminal5G && visitType === 'shopping' && paymentMethod === 'card' && !customSpec && session.day >= 2 && chance(diffSpec.id === 'hard' ? 0.14 : 0.08);

    let initPaymentNotes = [], initPaidGr = 0, initHasFake = false, initHasSuspect = false, initSuspectReason = '';
    if (visitType === 'exchange') {
      const exPay = buildCashPayment(exchangeNoteGr, tierObj.tier, true, session.day || 1, {
        exactSingleBanknoteGr: exchangeNoteGr,
        fakeBonus: (dayEvt.fakeBonus || 0) + 0.04,
        difficulty: session.difficulty || 'normal'
      });
      initPaymentNotes = exPay.notes; initPaidGr = exPay.paidGr; initHasFake = exPay.hasFake;
      initHasSuspect = Boolean(exPay.hasSuspectAlert); initSuspectReason = exPay.suspectReason || '';
    }

    const clientObj = {
      id: `cli_${nextClientId++}`,
      customId: customSpec ? customSpec.id : null,
      regularId: regularSpec ? regularSpec.id : null,
      visitCount,
      specialBadge: customSpec ? (customSpec.titleBadge || 'GOŚĆ SPECJALNY') : (regularSpec ? regularSpec.badge : null),
      isSpecialVip: Boolean(customSpec),
      personality: persObj.id,
      personalityLabel: persObj.label,
      personalityColor: persObj.color,
      tier: tierObj.tier,
      tierLabel: tierObj.label,
      tierColor: customSpec ? '#fde047' : (regularSpec ? '#4ade80' : tierObj.badgeCol),
      visitType,
      name: firstName,
      surname,
      fullName: `${firstName} ${surname}`,
      dob,
      dobText: dane.formatDatePl(dob),
      pesel: makePesel(dob, gender),
      isAdult,
      hasAge18Item,
      appearance,
      requests,
      parcelId: parcelTarget ? parcelTarget.id : null,
      parcelCode: parcelTarget ? parcelTarget.code : null,
      parcelVerified: false,
      sendCode,
      sendCity,
      sendRegistered: false,
      topupAmountGr: topupOffer ? topupOffer.amountGr : 0,
      topupFeeGr: topupOffer ? topupOffer.feeGr : 0,
      topupOperator,
      topupVerified: false,
      exchangeNoteGr,
      repayCreditGr,
      creditRepaid: false,
      wantsCreditShortageGr,
      creditDecision: null,
      scratchPrizeGr,
      dialogSteps,
      dialogIndex: 0,
      orderRevealed: startsRevealed,
      currentSpeech: dialogSteps[0] ? dialogSteps[0].text : 'Dzień dobry!',
      canRethink,
      rethinkTriggered: false,
      pendingRemoveItemUid: null,
      canAddOn,
      addOnTriggered: false,
      paymentMethod,
      forceFakeNote: Boolean(customSpec && customSpec.forceFakeNote),
      forceMinBanknoteGr: (customSpec && customSpec.forceMinBanknoteGr) || 0,
      paymentNotes: initPaymentNotes,
      paidTotalGr: initPaidGr,
      isExactCashPayment: false,
      hasFakeNote: initHasFake,
      hasSuspectAlert: initHasSuspect,
      suspectAlertReason: initSuspectReason,
      fakeChecked: false,
      cardFailsOnce,
      askedForId: false,
      idCardShown: false,
      minorBribeActive: false,
      totalActualGr: visitType === 'topup' ? (topupOffer ? topupOffer.amountGr : 0) : 0,
      totalWholesaleCostGr: 0,
      chargedGr: 0,
      expectedChangeGr: visitType === 'exchange' ? exchangeNoteGr : 0,
      mistakes: 0,
      yellowMatches: 0,
      strictChange: diffSpec.id === 'hard'
        ? true
        : (customSpec && customSpec.strictChange !== undefined
            ? Boolean(customSpec.strictChange)
            : (persObj.id === 'grumpy' || persObj.id === 'paranoid' ? true : tierObj.strictChange)),
      tipBaseGr: tierObj.tipBaseGr + ((customSpec && customSpec.tipBonusGr) || 0) + (persObj.id === 'polite' || persObj.id === 'romantic' ? 120 : 0) + (regularSpec && visitCount >= 2 ? 100 : 0),
      waitTimeSec: 0,
      patienceMaxSec: persObj.id === 'hurried' ? 45 : (persObj.id === 'sporty' ? 52 : 65),
      patienceTipMult: 1.0,
      mood: 'neutral',
      state: 'entering',
      enterProgress: 0,
      leaveProgress: 0,
      blinkTimer: randInt(2, 5),
      blinkDur: 0,
      talkTimer: 2.0,
      handState: visitType === 'parcel_send' ? 'holding_parcel_send' : (visitType === 'topup' ? 'holding_phone' : 'idle'),
      _portraitUrl: null,
      onServedHook: null,
      onRefused18Hook: null,
      onFakeCaughtHook: null
    };

    // Podpięcie hooków VIP (z dostępem do obiektu klienta) oraz premii lojalnościowych bywalców
    if (customSpec) {
      if (typeof customSpec.onServed === 'function') {
        clientObj.onServedHook = (sess, helpers) => customSpec.onServed(sess, helpers, clientObj);
      }
      if (typeof customSpec.onRefused18 === 'function') {
        clientObj.onRefused18Hook = (sess, helpers) => customSpec.onRefused18(sess, helpers, clientObj);
      }
      if (typeof customSpec.onFakeCaught === 'function') {
        clientObj.onFakeCaughtHook = (sess, helpers) => customSpec.onFakeCaught(sess, helpers, clientObj);
      }
    } else if (regularSpec && (visitCount === 3 || visitCount === 5 || (visitCount >= 10 && visitCount % 5 === 0))) {
      clientObj.onServedHook = (sess, helpers) => {
        if ((clientObj.mistakes || 0) > 0) return;
        const loyalBonusGr = visitCount >= 10 ? 2000 : (visitCount >= 5 ? 1200 : 800);
        sess.moneyGr += loyalBonusGr;
        sess.dayStats.tipsGr += loyalBonusGr;
        if (helpers && helpers.applyRep) helpers.applyRep(2);
        if (helpers && helpers.toast) {
          helpers.toast(`PREMIA STAŁEGO KLIENTA (${clientObj.name}, wizyta #${visitCount}): +${dane.formatPln(loyalBonusGr)} i +2 Renomy!`, 'ok');
        }
      };
    }

    return clientObj;
  }

  // =========================================================================
  // 6. DIALOGI ETAPOWE, DOPASOWANIE, ROZMYŚLANIE SIĘ, DOKŁADKI I PŁATNOŚĆ
  // =========================================================================
  function getFarewellLine(client, outcome = 'happy') {
    const pers = PERSONALITIES[(client && client.personality) || 'chill_regular'] || PERSONALITIES.chill_regular;
    if (outcome === 'yellow') return pick(pers.byeYellow || ['Może być, dzięki!']);
    if (outcome === 'no_stock') return pick(pers.byeNoStock || ['Szkoda, wpadnę kiedy indziej.']);
    if (outcome === 'refused_18_minor') return pick(['Eee, no dobra, spróbuję gdzie indziej...', 'Aj, myślałem że przejdzie bez dowodu... cześć.']);
    if (outcome === 'refused_18_adult') return 'Przecież mam ukończone 18 lat! Spójrz na datę!';
    return pick(pers.byeHappy || ['Dzięki wielkie, do widzenia!']);
  }

  function advanceDialog(client) {
    if (!client || !Array.isArray(client.dialogSteps) || client.dialogSteps.length === 0) return { done: true, revealedNow: false };
    const prevRevealed = Boolean(client.orderRevealed);
    if (client.dialogIndex < client.dialogSteps.length - 1) client.dialogIndex += 1;
    const step = client.dialogSteps[client.dialogIndex];
    if (step) {
      client.currentSpeech = step.text;
      client.talkTimer = 1.8;
      if (step.revealsOrder) client.orderRevealed = true;
    }
    const done = client.dialogIndex >= client.dialogSteps.length - 1;
    if (done) client.orderRevealed = true;
    if (client.orderRevealed && client.state === 'dialog') client.state = 'ordering';
    return { done, revealedNow: !prevRevealed && Boolean(client.orderRevealed), step };
  }

  function skipDialogToOrder(client) {
    if (!client || !Array.isArray(client.dialogSteps)) return { done: true, revealedNow: false };
    const prevRevealed = Boolean(client.orderRevealed);
    let orderIdx = client.dialogSteps.findIndex((s) => s.revealsOrder);
    if (orderIdx < 0) orderIdx = client.dialogSteps.length - 1;
    client.dialogIndex = client.dialogSteps.length - 1;
    client.orderRevealed = true;
    client.currentSpeech = client.dialogSteps[orderIdx].text;
    client.talkTimer = 1.4;
    if (client.state === 'dialog') client.state = 'ordering';
    return { done: true, revealedNow: !prevRevealed };
  }

  function matchProductToRequests(client, prod) {
    const dane = D();
    if (!client || !prod || !Array.isArray(client.requests)) return { grade: 'red', req: null, reason: 'Tego klient wcale nie chciał!' };

    const openReqs = client.requests.filter((r) => r.status === 'pending' && r.fulfilled.length < r.qty);
    let yellowCandidate = null;

    for (let i = 0; i < openReqs.length; i++) {
      const req = openReqs[i];
      const ev = dane.evaluateProductMatch(req, prod);
      if (ev.grade === 'green') return { grade: 'green', req, eval: ev };
      if (ev.grade === 'yellow' && !yellowCandidate) yellowCandidate = { grade: 'yellow', req, eval: ev };
    }

    if (yellowCandidate) return yellowCandidate;
    return { grade: 'red', req: null, reason: `Nie, ${prod.name.toLowerCase()} w ogóle nie zamawiałem!` };
  }

  function areAllRequestsFulfilled(client) {
    if (!client || client.visitType !== 'shopping') return false;
    const activeReqs = (client.requests || []).filter((r) => r.status !== 'cancelled');
    if (activeReqs.length === 0) return false;
    return activeReqs.every((r) => r.fulfilled.length >= r.qty);
  }

  function tryTriggerRethink(client, trayItems) {
    if (!client || !client.canRethink || client.rethinkTriggered) return { triggered: false };
    const activeReqs = (client.requests || []).filter((r) => r.status !== 'cancelled');
    if (activeReqs.length < 2) return { triggered: false };

    const candidates = (trayItems || []).filter((it) => it.kind === 'product' && it.trayUid);
    if (candidates.length < 2) return { triggered: false };

    client.rethinkTriggered = true;
    const chosen = candidates[candidates.length - 1];
    const prod = getProductByIdSafe(chosen.prodId);
    const req = client.requests.find((r) => r.id === chosen.reqId);
    if (req) req.status = 'cancelled';

    const pName = prod ? prod.name.toLowerCase() : 'tego produktu';
    client.pendingRemoveItemUid = chosen.trayUid;
    client.currentSpeech = pick([
      `Eee, wie pan co? Jednak rezygnuję z ${pName} — wykasuj to z kasy!`,
      `Przepraszam, przypomniałem sobie, że mam w domu ${pName} — zdejmij to proszę z rachunku.`,
      `Chwileczkę! Za dużo wyszło, odłóż proszę ${pName} z powrotem na półkę.`
    ]);
    client.talkTimer = 2.0;
    return { triggered: true, trayUid: chosen.trayUid, prod, speech: client.currentSpeech };
  }

  function tryTriggerAddOn(client, session) {
    if (!client || !client.canAddOn || client.addOnTriggered) return { triggered: false };
    const dane = D();
    const allProds = getAllProductsSafe();
    const inStock = allProds.filter((p) => dane.isProductUnlocked(session, p.id) && (session.stock[p.id] || 0) > 0);
    if (inStock.length === 0) return { triggered: false };

    const preferredIds = [
      'bag_plastic', 'lighter', 'matches_box', 'gum_mint', 'bar_choco', 'wafer_classic',
      'mint_pastilles', 'jelly_bears', 'plasters_pack', 'wet_wipes', 'envelope_c6',
      'bread_roll', 'chocolate_dragees', 'juice_box', 'biscuits_petit', 'corn_puffs'
    ];
    if (client.isAdult) preferredIds.push('cig_red', 'malpka_pure', 'scratch_5');

    const alreadyIds = new Set(client.requests.map((r) => r.prodId).filter(Boolean));
    let pool = inStock.filter((p) => preferredIds.indexOf(p.id) >= 0 && !alreadyIds.has(p.id));
    if (pool.length === 0) pool = inStock.filter((p) => !alreadyIds.has(p.id));
    if (pool.length === 0) return { triggered: false };

    const chosen = pick(pool);
    const nextSeq = (client.requests.length || 0) + 1;
    const newReq = makeExactRequest(chosen, nextSeq);
    newReq.isAddOn = true;

    client.addOnTriggered = true;
    client.requests.push(newReq);
    if (chosen.age18) client.hasAge18Item = true;
    client.state = 'ordering';
    client.currentSpeech = pick([
      `A! Jeszcze sobie przypomniałem — dorzucę ${newReq.spokenLabel}!`,
      `O, patrzę na półkę i kusi... dorzuć mi jeszcze ${newReq.spokenLabel}!`,
      `Czekaj, zanim nabijesz — wezmę dodatkowo ${newReq.spokenLabel}!`
    ]);
    client.talkTimer = 1.9;
    return { triggered: true, newReq, prod: chosen, speech: client.currentSpeech };
  }

  function prepareClientPayment(client, session, trayItems) {
    const dane = D();
    const dayEvt = getDayEventById((session && session.dayEvent) || 'normal');
    let actualGr = 0;
    let wholesaleCostGr = 0;
    let has18OnTray = false;

    for (let i = 0; i < (trayItems || []).length; i++) {
      const it = trayItems[i];
      if (it.kind !== 'product') continue;
      const p = getProductByIdSafe(it.prodId);
      if (p) {
        const effPrice = typeof dane.getEffectiveProductPriceGr === 'function' ? dane.getEffectiveProductPriceGr(session, p) : p.priceGr;
        actualGr += effPrice;
        wholesaleCostGr += typeof dane.getUnitWholesaleCostGr === 'function' ? dane.getUnitWholesaleCostGr(session, p) : Math.round(p.packCostGr / Math.max(1, p.packSize));
        if (p.age18) has18OnTray = true;
      }
    }

    client.totalActualGr = actualGr;
    client.totalWholesaleCostGr = wholesaleCostGr;
    if (has18OnTray) client.hasAge18Item = true;

    const targetPayGr = client.minorBribeActive ? Math.round(actualGr * 1.60) : actualGr;
    if (client.paymentMethod === 'cash') {
      if (client.wantsCreditShortageGr > 0 && client.creditDecision === null) {
        if (targetPayGr <= client.wantsCreditShortageGr + 100) {
          client.wantsCreditShortageGr = 0;
        }
      }

      if (client.wantsCreditShortageGr > 0 && client.creditDecision === null) {
        const shortPaidGr = Math.max(50, targetPayGr - client.wantsCreditShortageGr);
        const pay = buildCashPayment(shortPaidGr, client.tier, false, (session && session.day) || 1, {
          forceExactCash: true,
          difficulty: (session && session.difficulty) || 'normal'
        });
        client.paymentNotes = pay.notes;
        client.paidTotalGr = pay.paidGr;
        client.isExactCashPayment = true;
        client.hasFakeNote = false;
        client.hasSuspectAlert = false;
        client.suspectAlertReason = '';
      } else {
        const pay = buildCashPayment(targetPayGr, client.tier, true, (session && session.day) || 1, {
          forceFakeNote: Boolean(client.forceFakeNote),
          forceMinBanknoteGr: client.forceMinBanknoteGr || 0,
          fakeBonus: dayEvt.fakeBonus || 0,
          paydayBoost: dayEvt.id === 'payday',
          difficulty: (session && session.difficulty) || 'normal'
        });
        client.paymentNotes = pay.notes;
        client.paidTotalGr = pay.paidGr;
        client.isExactCashPayment = Boolean(pay.isExactPayment);
        client.hasFakeNote = pay.hasFake;
        client.hasSuspectAlert = Boolean(pay.hasSuspectAlert);
        client.suspectAlertReason = pay.suspectReason || '';
      }
    }
    return actualGr;
  }
  // === KONIEC CZĘŚCI 2/3 — WKLEJ CZĘŚĆ 3/3 BEZPOŚREDNIO PONIŻEJ ===
   // =========================================================================
  // 7. RENDERER POSTACI 2D ULTRA HD v3.7
  //    (21 UBRAŃ, 24 FRYZURY, 19 NAKRYĆ GŁOWY, 10 OKULARÓW, 11 NASZYJNIKÓW,
  //     13 ZNAKÓW TWARZY, 10 ZAROSTÓW, MIKROEKSPRESJE, REKWIZYTY I FX)
  // =========================================================================
  function drawNeckwear(ctx, ap, sh, time) {
    const nw = ap.neckwear;
    if (!nw || nw === 'none') return;

    ctx.save();
    if (nw === 'gold_chain' || nw === 'silver_chain') {
      const isGold = nw === 'gold_chain';
      ctx.strokeStyle = isGold ? '#facc15' : '#cbd5e1';
      ctx.lineWidth = isGold ? 3.4 : 2.6;
      ctx.setLineDash([3.6, 1.4]);
      ctx.beginPath(); ctx.arc(0, -sh + 4, 19.5, 0.24, Math.PI - 0.24); ctx.stroke();
      ctx.setLineDash([]);
      if (isGold) {
        const gl = 0.75 + 0.25 * Math.sin(time * 3.5);
        ctx.fillStyle = '#fde047'; ctx.strokeStyle = '#92400e'; ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.arc(0, -sh + 23.5, 4.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = `rgba(255,255,255,${gl.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(-1.2, -sh + 22.2, 1.2, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(0, -sh + 21); ctx.lineTo(0, -sh + 29); ctx.moveTo(-3.2, -sh + 24); ctx.lineTo(3.2, -sh + 24); ctx.stroke();
      }
    } else if (nw === 'pearls') {
      for (let a = 0.28; a <= Math.PI - 0.26; a += 0.26) {
        const px = Math.cos(a) * 19.5, py = -sh + 4 + Math.sin(a) * 16.5;
        ctx.fillStyle = '#f8fafc'; ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.arc(px, py, 2.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px - 0.8, py - 0.8, 0.9, 0, Math.PI * 2); ctx.fill();
      }
    } else if (nw === 'choker') {
      ctx.fillStyle = '#090d16'; ctx.fillRect(-14.5, -sh - 9.5, 29, 5.4);
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, -sh - 5.2, 3.4, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      [-9, -4.5, 4.5, 9].forEach((sx) => { ctx.beginPath(); ctx.arc(sx, -sh - 6.8, 1.0, 0, Math.PI * 2); ctx.fill(); });
    } else if (nw === 'scarf_knit') {
      const scCol = ap.outfitColor ? ap.outfitColor.accent : '#dc2626';
      ctx.fillStyle = scCol; ctx.strokeStyle = 'rgba(0,0,0,0.48)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(0, -sh + 6, 31.5, 11.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      rRect(ctx, 10, -sh + 12, 14.5, 34, 4); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.32)'; ctx.lineWidth = 1.25;
      for (let sy = -sh + 18; sy < -sh + 42; sy += 6) { ctx.beginPath(); ctx.moveTo(12, sy); ctx.lineTo(22.5, sy); ctx.stroke(); }
      ctx.strokeStyle = scCol; ctx.lineWidth = 1.5;
      for (let fx = 11.5; fx <= 23; fx += 2.8) { ctx.beginPath(); ctx.moveTo(fx, -sh + 46); ctx.lineTo(fx, -sh + 52); ctx.stroke(); }
    } else if (nw === 'lanyard') {
      ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(-14, -sh); ctx.lineTo(-4, -sh + 36); ctx.moveTo(14, -sh); ctx.lineTo(4, -sh + 36); ctx.stroke();
      ctx.fillStyle = '#cbd5e1'; ctx.fillRect(-2.5, -sh + 31, 5, 5);
      ctx.fillStyle = '#f8fafc'; ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.2;
      rRect(ctx, -11.5, -sh + 35, 23, 15.5, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#0284c7'; ctx.fillRect(-9.5, -sh + 37, 19, 4);
      ctx.fillStyle = '#94a3b8'; ctx.fillRect(-8, -sh + 43, 11, 2); ctx.fillRect(-8, -sh + 46.5, 8, 1.8);
    } else if (nw === 'bowtie') {
      const bCol = (ap.outfitColor && ap.outfitColor.accent) || '#dc2626';
      ctx.fillStyle = bCol; ctx.strokeStyle = '#090d16'; ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(0, -sh + 3); ctx.lineTo(-14, -sh - 4); ctx.lineTo(-14, -sh + 10); ctx.closePath();
      ctx.moveTo(0, -sh + 3); ctx.lineTo(14, -sh - 4); ctx.lineTo(14, -sh + 10); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = bCol; rRect(ctx, -3.5, -sh - 1, 7, 8, 2); ctx.fill(); ctx.stroke();
    } else if (nw === 'stethoscope') {
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-22, -sh + 4); ctx.quadraticCurveTo(-24, -sh + 26, -15, -sh + 44);
      ctx.moveTo(22, -sh + 4); ctx.quadraticCurveTo(24, -sh + 24, 18, -sh + 42);
      ctx.moveTo(-22, -sh + 4); ctx.quadraticCurveTo(0, -sh - 6, 22, -sh + 4);
      ctx.stroke();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-21, -sh + 4); ctx.quadraticCurveTo(0, -sh - 5, 21, -sh + 4); ctx.stroke();
      ctx.fillStyle = '#cbd5e1'; ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(18, -sh + 44, 6.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#475569'; ctx.beginPath(); ctx.arc(18, -sh + 44, 3.0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(-15, -sh + 44, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (nw === 'whistle') {
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(-12, -sh + 1); ctx.lineTo(-1, -sh + 28); ctx.moveTo(12, -sh + 1); ctx.lineTo(1, -sh + 28); ctx.stroke();
      ctx.fillStyle = '#cbd5e1'; ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(0, -sh + 31, 5.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      rRect(ctx, 2, -sh + 27.5, 8.5, 4.4, 1.5); ctx.fill(); ctx.stroke();
    } else if (nw === 'bandana_neck') {
      const bCol = (ap.hatColor || (ap.outfitColor && ap.outfitColor.accent) || '#dc2626');
      ctx.fillStyle = bCol; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-25, -sh + 1); ctx.quadraticCurveTo(0, -sh + 6, 25, -sh + 1);
      ctx.lineTo(0, -sh + 32); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.0; ctx.setLineDash([2.5, 2.5]);
      ctx.beginPath(); ctx.moveTo(-17, -sh + 7); ctx.lineTo(0, -sh + 25); ctx.lineTo(17, -sh + 7); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  function drawBackAndShoulderExtras(ctx, client, ap, sw, sh) {
    const id = (client && (client.regularId || client.customId)) || '';
    const outfit = ap.outfit;

    // Paski plecaka (uczniowie, studentki, skaterki, kurier, młodzież w bluzach)
    const hasBackpack = id === 'reg_kuba' || id === 'reg_zuzia' || id === 'reg_oliwia_skate' || id === 'cyber_courier'
      || (ap.ageGroup === 'minor' && (outfit === 'hoodie' || outfit === 'bomber' || outfit === 'varsity'));
    if (hasBackpack) {
      ctx.save();
      ctx.fillStyle = id === 'cyber_courier' ? '#0284c7' : '#1e293b';
      ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.lineWidth = 1.3;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(s * (sw * 0.42), -sh + 1);
        ctx.quadraticCurveTo(s * (sw * 0.56), -sh + 34, s * (sw * 0.62), 18);
        ctx.lineTo(s * (sw * 0.46), 18);
        ctx.quadraticCurveTo(s * (sw * 0.42), -sh + 32, s * (sw * 0.30), -sh + 3);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        // Klamra paska plecaka
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(s * (sw * 0.48) - 3, -sh + 36, 6, 4.5);
        ctx.fillStyle = id === 'cyber_courier' ? '#0284c7' : '#1e293b';
      });
      ctx.restore();
    }

    // Skórzany pasek torby listonosza / detektywa
    if (id === 'reg_henryk_poczta' || id === 'tourist_lost') {
      ctx.save();
      ctx.strokeStyle = '#451a03'; ctx.lineWidth = 8.5;
      ctx.beginPath(); ctx.moveTo(-sw * 0.46, -sh + 2); ctx.lineTo(sw * 0.54, 18); ctx.stroke();
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 5.5;
      ctx.beginPath(); ctx.moveTo(-sw * 0.46, -sh + 2); ctx.lineTo(sw * 0.54, 18); ctx.stroke();
      ctx.fillStyle = '#eab308';
      rRect(ctx, -6, -sh + 34, 9, 7, 1.5); ctx.fill();
      ctx.restore();
    }
  }

  function drawOutfit(ctx, client, ap, sw, sh, time) {
    const oc = ap.outfitColor || OUTFIT_COLORS[0];
    const outfit = ap.outfit || 'hoodie';

    const bodyG = ctx.createLinearGradient(-sw, -sh, sw, 14);
    bodyG.addColorStop(0, oc.hi); bodyG.addColorStop(0.50, oc.main); bodyG.addColorStop(1, oc.dark);

    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.moveTo(-sw, 18); ctx.quadraticCurveTo(-sw * 0.96, -sh * 0.82, -sw * 0.42, -sh);
    ctx.lineTo(sw * 0.42, -sh); ctx.quadraticCurveTo(sw * 0.96, -sh * 0.82, sw, 18);
    ctx.closePath(); ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)'; ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-sw * 0.88, -sh * 0.56); ctx.quadraticCurveTo(-sw * 0.72, -sh * 0.92, -sw * 0.36, -sh + 1);
    ctx.moveTo(sw * 0.88, -sh * 0.56); ctx.quadraticCurveTo(sw * 0.72, -sh * 0.92, sw * 0.36, -sh + 1);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(8, 12, 20, 0.80)'; ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-sw, 18); ctx.quadraticCurveTo(-sw * 0.96, -sh * 0.82, -sw * 0.42, -sh);
    ctx.lineTo(sw * 0.42, -sh); ctx.quadraticCurveTo(sw * 0.96, -sh * 0.82, sw, 18);
    ctx.stroke();

    if (outfit === 'suit' || outfit === 'trench' || outfit === 'goth_coat') {
      ctx.fillStyle = outfit === 'goth_coat' ? '#18181b' : ap.shirtColor;
      ctx.beginPath(); ctx.moveTo(-18, -sh); ctx.lineTo(18, -sh); ctx.lineTo(0, -sh + 58); ctx.closePath(); ctx.fill();
      if (outfit === 'suit') {
        ctx.fillStyle = oc.accent;
        ctx.beginPath(); ctx.moveTo(-5, -sh + 4); ctx.lineTo(5, -sh + 4); ctx.lineTo(7, -sh + 46); ctx.lineTo(0, -sh + 56); ctx.lineTo(-7, -sh + 46); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.fillRect(19, -sh + 32, 13, 3.5);
      }
      ctx.fillStyle = oc.dark;
      ctx.beginPath();
      ctx.moveTo(-22, -sh); ctx.lineTo(-35, -sh + 24); ctx.lineTo(-14, -sh + 34); ctx.lineTo(-2, -sh + 52); ctx.lineTo(-16, -sh);
      ctx.moveTo(22, -sh); ctx.lineTo(35, -sh + 24); ctx.lineTo(14, -sh + 34); ctx.lineTo(2, -sh + 52); ctx.lineTo(16, -sh);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1.1; ctx.stroke();
    } else if (outfit === 'cardigan') {
      ctx.fillStyle = ap.shirtColor;
      ctx.beginPath(); ctx.moveTo(-17, -sh); ctx.lineTo(17, -sh); ctx.lineTo(13, 18); ctx.lineTo(-13, 18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = oc.dark;
      for (let by = -sh + 20; by < 12; by += 16) { ctx.beginPath(); ctx.arc(-14, by, 2.4, 0, Math.PI * 2); ctx.fill(); }
    } else if (outfit === 'bomber') {
      ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.ellipse(0, -sh + 2, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(0, -sh + 8); ctx.lineTo(0, 18); ctx.stroke();
      ctx.fillStyle = '#f97316'; ctx.fillRect(-3.5, -sh + 10, 2.2, 16);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-sw * 0.72, -sh + 26, 16, 22);
    } else if (outfit === 'band_tee') {
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(0, -sh + 2, 17, 0.1, Math.PI - 0.1); ctx.stroke();
      ctx.strokeStyle = oc.accent; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(0, -sh + 24); ctx.lineTo(18, -sh + 52); ctx.lineTo(-18, -sh + 52); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(-10, -sh + 38, 20, 3);
    } else if (outfit === 'tracksuit') {
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(-sw * 0.44, -sh + 2); ctx.quadraticCurveTo(-sw * 0.85, -sh * 0.65, -sw * 0.90, 14);
      ctx.moveTo(sw * 0.44, -sh + 2); ctx.quadraticCurveTo(sw * 0.85, -sh * 0.65, sw * 0.90, 14);
      ctx.stroke();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2.0; ctx.beginPath(); ctx.moveTo(0, -sh + 2); ctx.lineTo(0, 14); ctx.stroke();
    } else if (outfit === 'hoodie') {
      ctx.fillStyle = oc.dark; ctx.beginPath(); ctx.ellipse(0, -sh + 6, 35, 16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-10, -sh + 12); ctx.lineTo(-12, -sh + 42); ctx.moveTo(10, -sh + 12); ctx.lineTo(12, -sh + 40); ctx.stroke();
    } else if (outfit === 'sweater_prl') {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-sw + 6, 16); ctx.quadraticCurveTo(-sw * 0.92, -sh * 0.80, -sw * 0.40, -sh + 4);
      ctx.lineTo(sw * 0.40, -sh + 4); ctx.quadraticCurveTo(sw * 0.92, -sh * 0.80, sw - 6, 16);
      ctx.closePath(); ctx.clip();
      ctx.fillStyle = oc.accent; ctx.globalAlpha = 0.48;
      for (let rx = -60; rx <= 60; rx += 26) {
        for (let ry = -sh + 14; ry <= 10; ry += 24) {
          ctx.beginPath(); ctx.moveTo(rx, ry - 9); ctx.lineTo(rx + 10, ry); ctx.lineTo(rx, ry + 9); ctx.lineTo(rx - 10, ry); ctx.closePath(); ctx.fill();
        }
      }
      ctx.restore();
      ctx.strokeStyle = oc.dark; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, -sh + 2, 22, 0.15, Math.PI - 0.15); ctx.stroke();
    } else if (outfit === 'puffer') {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.36)'; ctx.lineWidth = 2.0;
      for (let py = -sh + 20; py < 12; py += 18) { ctx.beginPath(); ctx.moveTo(-sw * 0.9, py); ctx.quadraticCurveTo(0, py + 4, sw * 0.9, py); ctx.stroke(); }
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(0, -sh); ctx.lineTo(0, 16); ctx.stroke();
    } else if (outfit === 'leather' || outfit === 'denim') {
      ctx.fillStyle = ap.shirtColor; ctx.fillRect(-16, -sh, 32, 60);
      ctx.strokeStyle = outfit === 'leather' ? '#cbd5e1' : '#f59e0b'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(-16, -sh); ctx.lineTo(-16, 16); ctx.moveTo(16, -sh); ctx.lineTo(16, 16); ctx.stroke();
      if (outfit === 'leather') {
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath(); ctx.arc(-24, -sh + 18, 2.5, 0, Math.PI * 2); ctx.arc(24, -sh + 18, 2.5, 0, Math.PI * 2);
        ctx.arc(-28, -sh + 32, 2.1, 0, Math.PI * 2); ctx.arc(28, -sh + 32, 2.1, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.2;
        ctx.strokeRect(-42, -sh + 24, 18, 16); ctx.strokeRect(24, -sh + 24, 18, 16);
      }
    } else if (outfit === 'flannel') {
      ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 5;
      for (let x = -sw + 10; x < sw; x += 22) { ctx.beginPath(); ctx.moveTo(x, -sh); ctx.lineTo(x, 16); ctx.stroke(); }
      for (let y = -sh + 12; y < 14; y += 20) { ctx.beginPath(); ctx.moveTo(-sw, y); ctx.lineTo(sw, y); ctx.stroke(); }
    } else if (outfit === 'vest_hivis') {
      // Odblaskowa kamizelka robocza / kierowcy / kuriera z fluorescencyjnymi pasami
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-sw, 18); ctx.quadraticCurveTo(-sw * 0.96, -sh * 0.82, -sw * 0.42, -sh);
      ctx.lineTo(sw * 0.42, -sh); ctx.quadraticCurveTo(sw * 0.96, -sh * 0.82, sw, 18);
      ctx.closePath(); ctx.clip();
      ctx.fillStyle = '#eab308';
      ctx.fillRect(-sw * 0.66, -sh, sw * 1.32, sh + 22);
      ctx.fillStyle = ap.shirtColor;
      ctx.beginPath(); ctx.moveTo(-16, -sh); ctx.lineTo(16, -sh); ctx.lineTo(0, -sh + 32); ctx.closePath(); ctx.fill();
      // Srebrne pasy odblaskowe
      const refG = ctx.createLinearGradient(-sw, 0, sw, 0);
      refG.addColorStop(0, '#94a3b8'); refG.addColorStop(0.5, '#f8fafc'); refG.addColorStop(1, '#94a3b8');
      ctx.fillStyle = refG;
      ctx.fillRect(-sw * 0.68, -sh + 36, sw * 1.36, 9);
      ctx.fillRect(-sw * 0.68, -sh + 58, sw * 1.36, 9);
      ctx.fillRect(-sw * 0.42, -sh, 9, 40);
      ctx.fillRect(sw * 0.42 - 9, -sh, 9, 40);
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(0, -sh + 30); ctx.lineTo(0, 18); ctx.stroke();
      ctx.restore();
    } else if (outfit === 'hawaiian') {
      // Koszula hawajska z kołnierzykiem i tropikalnymi kwiatami
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-sw, 18); ctx.quadraticCurveTo(-sw * 0.96, -sh * 0.82, -sw * 0.42, -sh);
      ctx.lineTo(sw * 0.42, -sh); ctx.quadraticCurveTo(sw * 0.96, -sh * 0.82, sw, 18);
      ctx.closePath(); ctx.clip();
      const flowers = [[-36, -46, '#fde047'], [32, -44, '#f472b6'], [-18, -14, '#fb923c'], [26, -10, '#4ade80'], [-44, 4, '#f472b6'], [4, -30, '#fef08a']];
      flowers.forEach(([fx, fy, col]) => {
        ctx.fillStyle = col;
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          ctx.beginPath(); ctx.arc(fx + Math.cos(a) * 5.2, fy + Math.sin(a) * 5.2, 3.6, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(fx, fy, 2.4, 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = oc.hi; ctx.strokeStyle = oc.dark; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-19, -sh); ctx.lineTo(-27, -sh + 16); ctx.lineTo(-5, -sh + 12); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(19, -sh); ctx.lineTo(27, -sh + 16); ctx.lineTo(5, -sh + 12); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    } else if (outfit === 'varsity') {
      // Kurtka bejsbolówka z białymi rękawami, ściągaczem i literą „M”
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-sw, 18); ctx.quadraticCurveTo(-sw * 0.96, -sh * 0.82, -sw * 0.42, -sh);
      ctx.lineTo(sw * 0.42, -sh); ctx.quadraticCurveTo(sw * 0.96, -sh * 0.82, sw, 18);
      ctx.closePath(); ctx.clip();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-sw, -sh, sw * 0.42, sh + 22);
      ctx.fillRect(sw * 0.58, -sh, sw * 0.42, sh + 22);
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-sw * 0.58, -sh); ctx.lineTo(-sw * 0.58, 18); ctx.moveTo(sw * 0.58, -sh); ctx.lineTo(sw * 0.58, 18); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(0, -sh + 2, 20, 0.12, Math.PI - 0.12); ctx.stroke();
      ctx.fillStyle = '#fef08a';
      for (let by = -sh + 24; by < 14; by += 14) { ctx.beginPath(); ctx.arc(0, by, 2.3, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#fef08a'; ctx.font = '900 18px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('M', 22, -sh + 42);
      ctx.restore();
    } else if (outfit === 'scrubs') {
      // Strój ratowniczy / medyczny z dekoltem V, kieszonką i krzyżem ratunkowym
      ctx.fillStyle = ap.shirtColor;
      ctx.beginPath(); ctx.moveTo(-16, -sh); ctx.lineTo(16, -sh); ctx.lineTo(0, -sh + 22); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-17, -sh + 1); ctx.lineTo(0, -sh + 24); ctx.lineTo(17, -sh + 1); ctx.stroke();
      // Pasek odblaskowy na ramieniu + emblemat
      ctx.fillStyle = '#fef08a'; ctx.fillRect(-sw * 0.85, -sh + 34, 18, 5); ctx.fillRect(sw * 0.85 - 18, -sh + 34, 18, 5);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(22, -sh + 36, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(19.5, -sh + 30.5, 5, 11); ctx.fillRect(16.5, -sh + 33.5, 11, 5);
    } else if (outfit === 'jersey') {
      // Koszulka sportowa z numerem na piersi i paskami
      ctx.strokeStyle = oc.accent; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, -sh + 2, 19, 0.12, Math.PI - 0.12); ctx.stroke();
      ctx.fillStyle = oc.accent; ctx.globalAlpha = 0.25;
      ctx.fillRect(-sw * 0.50, -sh + 12, sw, 14);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff'; ctx.font = '900 22px "Space Grotesk", monospace'; ctx.textAlign = 'center';
      ctx.fillText('10', 0, -sh + 52);
    } else if (outfit === 'poncho_rain') {
      // Peleryna przeciwdeszczowa z połyskiem i kropelkami deszczu
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-sw, 18); ctx.quadraticCurveTo(-sw * 0.96, -sh * 0.82, -sw * 0.42, -sh);
      ctx.lineTo(sw * 0.42, -sh); ctx.quadraticCurveTo(sw * 0.96, -sh * 0.82, sw, 18);
      ctx.closePath(); ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.moveTo(-sw * 0.4, -sh); ctx.lineTo(-sw * 0.1, -sh); ctx.lineTo(-sw * 0.35, 18); ctx.lineTo(-sw * 0.65, 18); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(0, -sh); ctx.lineTo(0, 18); ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      for (let by = -sh + 16; by < 14; by += 16) { ctx.beginPath(); ctx.arc(0, by, 2.5, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
      [[-32, -46], [24, -40], [-18, -22], [38, -16], [12, -8]].forEach(([dx, dy]) => {
        ctx.beginPath(); ctx.ellipse(dx, dy, 1.8, 3.0, 0.1, 0, Math.PI * 2); ctx.fill();
      });
      ctx.restore();
    } else if (outfit === 'turtleneck') {
      // Prążkowany elegancki golf
      ctx.fillStyle = oc.dark;
      rRect(ctx, -17, -sh - 13, 34, 18, 5); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1.2;
      for (let gx = -12; gx <= 12; gx += 4.8) {
        ctx.beginPath(); ctx.moveTo(gx, -sh - 12); ctx.lineTo(gx, -sh + 4); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.3;
      rRect(ctx, -17, -sh - 13, 34, 18, 5); ctx.stroke();
    } else if (outfit === 'overalls') {
      // Ogrodniczki robocze/działkowe na koszuli z mosiężnymi guzikami i kieszenią
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-sw, 18); ctx.quadraticCurveTo(-sw * 0.96, -sh * 0.82, -sw * 0.42, -sh);
      ctx.lineTo(sw * 0.42, -sh); ctx.quadraticCurveTo(sw * 0.96, -sh * 0.82, sw, 18);
      ctx.closePath(); ctx.clip();
      ctx.fillStyle = ap.shirtColor; ctx.fillRect(-sw, -sh, sw * 2, sh + 22);
      ctx.fillStyle = oc.main; ctx.strokeStyle = oc.dark; ctx.lineWidth = 1.6;
      ctx.fillRect(-34, -sh + 24, 68, 72); ctx.strokeRect(-34, -sh + 24, 68, 72);
      ctx.fillRect(-30, -sh, 11, 28); ctx.strokeRect(-30, -sh, 11, 28);
      ctx.fillRect(19, -sh, 11, 28); ctx.strokeRect(19, -sh, 11, 28);
      ctx.fillStyle = '#eab308';
      ctx.beginPath(); ctx.arc(-24.5, -sh + 27, 3.0, 0, Math.PI * 2); ctx.arc(24.5, -sh + 27, 3.0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1.2;
      ctx.strokeRect(-16, -sh + 36, 32, 20);
      ctx.restore();
    }

    drawBackAndShoulderExtras(ctx, client, ap, sw, sh);
    drawNeckwear(ctx, ap, sh, time);
  }

  function drawHairBack(ctx, ap, headY, rx, ry) {
    const h = ap.hair, hc = ap.hairColor || HAIR_COLORS[0];
    if (h === 'bald' || h === 'buzz' || h === 'short_side' || h === 'spiky' || h === 'combover' || h === 'mohawk' || h === 'undercut' || h === 'pompadour' || h === 'curtains') return;

    ctx.save();
    ctx.fillStyle = hc.dark; ctx.strokeStyle = 'rgba(0,0,0,0.62)'; ctx.lineWidth = 1.6;

    if (h === 'long_straight' || h === 'bangs_long') {
      ctx.beginPath();
      ctx.moveTo(-rx - 7, headY - ry * 0.2); ctx.quadraticCurveTo(-rx - 14, headY + ry * 1.15, -rx - 4, headY + ry * 1.68);
      ctx.lineTo(rx + 4, headY + ry * 1.68); ctx.quadraticCurveTo(rx + 14, headY + ry * 1.15, rx + 7, headY - ry * 0.2);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'long_wavy') {
      ctx.fillStyle = hc.base;
      ctx.beginPath();
      ctx.moveTo(-rx - 6, headY - ry * 0.35); ctx.bezierCurveTo(-rx - 18, headY + 14, -rx - 6, headY + 46, -rx - 14, headY + ry * 1.72);
      ctx.lineTo(rx + 14, headY + ry * 1.72); ctx.bezierCurveTo(rx + 6, headY + 46, rx + 18, headY + 14, rx + 6, headY - ry * 0.35);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = hc.hi; ctx.lineWidth = 2.0; ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(-rx - 6, headY + 12); ctx.quadraticCurveTo(-rx - 11, headY + 42, -rx - 4, headY + 68);
      ctx.moveTo(rx + 6, headY + 12); ctx.quadraticCurveTo(rx + 11, headY + 42, rx + 4, headY + 68);
      ctx.stroke(); ctx.globalAlpha = 1;
    } else if (h === 'braids') {
      for (let s = -1; s <= 1; s += 2) {
        for (let k = 0; k < 5; k++) {
          ctx.fillStyle = (k % 2 === 0) ? hc.base : hc.dark;
          ctx.beginPath(); ctx.ellipse(s * (rx + 7), headY + 18 + k * 12, 7, 8, s * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        ctx.fillStyle = ap.outfitColor ? ap.outfitColor.accent : '#ef4444';
        ctx.fillRect(s * (rx + 7) - 5, headY + 72, 10, 4);
      }
    } else if (h === 'bob') {
      ctx.beginPath(); ctx.ellipse(0, headY + 4, rx + 12, ry + 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (h === 'curly_afro') {
      ctx.fillStyle = hc.base;
      for (let a = 0; a < 10; a++) {
        const ang = (a / 10) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(Math.cos(ang) * (rx + 5), headY - 6 + Math.sin(ang) * (ry + 3), 18, 0, Math.PI * 2); ctx.fill();
      }
    } else if (h === 'mullet_prl') {
      ctx.beginPath(); ctx.moveTo(-rx - 2, headY + 8); ctx.lineTo(-rx - 9, headY + ry + 26); ctx.lineTo(rx + 9, headY + ry + 26); ctx.lineTo(rx + 2, headY + 8); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'ponytail') {
      ctx.beginPath(); ctx.ellipse(rx + 12, headY + 14, 12, 28, -0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (h === 'bun') {
      ctx.fillStyle = hc.base; ctx.beginPath(); ctx.arc(0, headY - ry - 11, 15.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = hc.hi; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(-2, headY - ry - 13, 9, Math.PI * 1.1, Math.PI * 1.85); ctx.stroke();
    } else if (h === 'dreads') {
      for (let i = -3; i <= 3; i++) {
        const dx = i * 13;
        ctx.fillStyle = i % 2 === 0 ? hc.base : hc.dark;
        rRect(ctx, dx - 5.5, headY - 4, 11, ry + 34 + (Math.abs(i) % 2) * 8, 5); ctx.fill(); ctx.stroke();
        if (Math.abs(i) === 2) {
          ctx.fillStyle = '#eab308'; ctx.fillRect(dx - 5.5, headY + ry + 14, 11, 4.5);
        }
      }
    } else if (h === 'twintails') {
      const tieCol = (ap.outfitColor && ap.outfitColor.accent) || '#f472b6';
      for (let s = -1; s <= 1; s += 2) {
        ctx.fillStyle = hc.base;
        ctx.beginPath();
        ctx.moveTo(s * (rx + 2), headY - 12);
        ctx.bezierCurveTo(s * (rx + 28), headY - 4, s * (rx + 24), headY + 38, s * (rx + 14), headY + ry + 26);
        ctx.quadraticCurveTo(s * (rx + 2), headY + 36, s * (rx - 2), headY - 2);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = tieCol; ctx.beginPath(); ctx.arc(s * (rx + 4), headY - 10, 4.5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (h === 'shaggy') {
      ctx.fillStyle = hc.base;
      ctx.beginPath();
      ctx.moveTo(-rx - 4, headY - 14);
      ctx.lineTo(-rx - 13, headY + 14); ctx.lineTo(-rx - 6, headY + 20);
      ctx.lineTo(-rx - 11, headY + ry + 10); ctx.lineTo(rx + 11, headY + ry + 10);
      ctx.lineTo(rx + 6, headY + 20); ctx.lineTo(rx + 13, headY + 14); ctx.lineTo(rx + 4, headY - 14);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'side_shave') {
      ctx.fillStyle = hc.base;
      ctx.beginPath();
      ctx.moveTo(0, headY - ry);
      ctx.quadraticCurveTo(rx + 18, headY - 6, rx + 12, headY + ry + 18);
      ctx.lineTo(rx - 6, headY + ry + 12);
      ctx.quadraticCurveTo(rx + 2, headY, 0, headY - ry);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'afro_puffs') {
      const tieCol = (ap.outfitColor && ap.outfitColor.accent) || '#f472b6';
      for (let s = -1; s <= 1; s += 2) {
        const px = s * (rx + 8), py = headY - ry + 6;
        ctx.fillStyle = hc.base;
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          ctx.beginPath(); ctx.arc(px + Math.cos(a) * 8, py + Math.sin(a) * 8, 10, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.arc(px, py, 16, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = tieCol; ctx.beginPath(); ctx.arc(s * (rx - 1), headY - ry + 12, 4.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawHairFront(ctx, ap, headY, rx, ry) {
    const h = ap.hair, hc = ap.hairColor || HAIR_COLORS[0];
    if (h === 'bald') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.beginPath(); ctx.ellipse(-rx * 0.32, headY - ry * 0.56, 10, 5, -0.3, 0, Math.PI * 2); ctx.fill();
      return;
    }

    ctx.save();
    const hg = ctx.createLinearGradient(0, headY - ry - 14, 0, headY);
    hg.addColorStop(0, hc.hi); hg.addColorStop(0.62, hc.base); hg.addColorStop(1, hc.dark);
    ctx.fillStyle = hg; ctx.strokeStyle = 'rgba(0,0,0,0.62)'; ctx.lineWidth = 1.6;

    if (h === 'buzz') {
      ctx.beginPath(); ctx.arc(0, headY - 4, rx + 1, Math.PI * 1.06, Math.PI * 1.94); ctx.quadraticCurveTo(0, headY - ry * 0.55, -rx, headY - 8); ctx.closePath(); ctx.fill();
    } else if (h === 'undercut') {
      ctx.beginPath(); ctx.moveTo(-rx + 5, headY - ry * 0.58); ctx.quadraticCurveTo(-rx * 0.3, headY - ry - 16, rx * 0.85, headY - ry * 0.72); ctx.quadraticCurveTo(rx * 0.4, headY - ry * 0.35, -rx + 5, headY - ry * 0.58); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'mohawk') {
      ctx.beginPath(); ctx.moveTo(-11, headY - ry + 6); ctx.lineTo(-14, headY - ry - 24); ctx.lineTo(0, headY - ry - 30); ctx.lineTo(14, headY - ry - 24); ctx.lineTo(11, headY - ry + 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'spiky') {
      ctx.beginPath(); ctx.moveTo(-rx - 2, headY - 6); ctx.lineTo(-rx - 5, headY - ry - 6); ctx.lineTo(-14, headY - ry - 16); ctx.lineTo(-3, headY - ry - 9); ctx.lineTo(6, headY - ry - 19); ctx.lineTo(18, headY - ry - 10); ctx.lineTo(rx + 4, headY - ry - 5); ctx.lineTo(rx + 2, headY - 6); ctx.quadraticCurveTo(0, headY - ry * 0.45, -rx - 2, headY - 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'combover') {
      ctx.beginPath(); ctx.moveTo(-rx, headY - 8); ctx.quadraticCurveTo(-rx + 4, headY - ry - 10, rx + 2, headY - ry * 0.5); ctx.quadraticCurveTo(0, headY - ry * 0.55, -rx, headY - 8); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'long_wavy' || h === 'twintails') {
      ctx.beginPath(); ctx.arc(0, headY - 6, rx + 5, Math.PI * 0.98, Math.PI * 2.02); ctx.quadraticCurveTo(rx * 0.35, headY - 22, 0, headY - ry * 0.72); ctx.quadraticCurveTo(-rx * 0.35, headY - 22, -rx - 5, headY - 8); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'bangs_long' || h === 'bob') {
      ctx.beginPath(); ctx.arc(0, headY - 6, rx + 5, Math.PI * 0.98, Math.PI * 2.02); ctx.lineTo(rx + 4, headY - 12); ctx.quadraticCurveTo(0, headY - 18, -rx - 4, headY - 12); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'messy' || h === 'shaggy') {
      ctx.beginPath(); ctx.arc(0, headY - 8, rx + 6, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(rx + 2, headY - 14); ctx.lineTo(16, headY - 22); ctx.lineTo(6, headY - 12); ctx.lineTo(-6, headY - 23); ctx.lineTo(-18, headY - 12); ctx.lineTo(-rx - 2, headY - 16); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'curtains') {
      // Przedziałek na środku i dwie opadające zasłonki
      ctx.beginPath();
      ctx.arc(0, headY - 6, rx + 5, Math.PI * 0.98, Math.PI * 2.02);
      ctx.quadraticCurveTo(rx + 4, headY + 4, rx - 4, headY + 2);
      ctx.quadraticCurveTo(10, headY - 16, 0, headY - ry + 6);
      ctx.quadraticCurveTo(-10, headY - 16, -rx + 4, headY + 2);
      ctx.quadraticCurveTo(-rx - 4, headY + 4, -rx - 5, headY - 6);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'pompadour') {
      // Wysoka retro grzywka z połyskiem
      ctx.beginPath();
      ctx.moveTo(-rx - 2, headY - 10);
      ctx.bezierCurveTo(-rx - 10, headY - ry - 18, rx * 0.4, headY - ry - 26, rx + 8, headY - ry - 4);
      ctx.quadraticCurveTo(rx + 4, headY - 14, rx - 4, headY - 18);
      ctx.quadraticCurveTo(-6, headY - 24, -rx - 2, headY - 10);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'side_shave') {
      // Podgolony lewy bok + długa skośna grzywka na prawo
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.beginPath(); ctx.arc(-rx + 4, headY - 10, 12, Math.PI * 0.7, Math.PI * 1.6); ctx.fill();
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.35, headY - ry + 3);
      ctx.quadraticCurveTo(rx * 0.6, headY - ry - 14, rx + 7, headY - 6);
      ctx.quadraticCurveTo(rx + 2, headY - 22, -rx * 0.35, headY - ry + 3);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'dreads') {
      for (let i = -2; i <= 2; i++) {
        ctx.fillStyle = i % 2 === 0 ? hc.base : hc.hi;
        rRect(ctx, i * 11 - 5.5, headY - ry - 6, 11, 22, 5.5); ctx.fill(); ctx.stroke();
      }
    } else {
      ctx.beginPath(); ctx.arc(0, headY - 7, rx + 4, Math.PI * 0.98, Math.PI * 2.02); ctx.quadraticCurveTo(rx * 0.35, headY - ry * 0.42, -rx - 2, headY - 10); ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    if (h !== 'buzz') {
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(-2, headY - 9, rx * 0.72, Math.PI * 1.18, Math.PI * 1.56); ctx.stroke();
    }
    ctx.restore();
  }

  function drawNose(ctx, ap, headY) {
    const n = ap.nose;
    ctx.save();
    ctx.strokeStyle = ap.skin.shade; ctx.fillStyle = ap.skin.shade; ctx.lineWidth = 2.0; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const ny = headY + 5;
    if (n === 'button') { ctx.beginPath(); ctx.arc(0, ny + 4, 4.2, 0.2, Math.PI - 0.2); ctx.stroke(); }
    else if (n === 'long') { ctx.beginPath(); ctx.moveTo(-1, ny - 10); ctx.lineTo(-2, ny + 8); ctx.quadraticCurveTo(0, ny + 11, 4, ny + 7); ctx.stroke(); }
    else if (n === 'hooked') { ctx.beginPath(); ctx.moveTo(0, ny - 10); ctx.quadraticCurveTo(7, ny, 2, ny + 9); ctx.lineTo(-4, ny + 7); ctx.stroke(); }
    else if (n === 'wide') { ctx.beginPath(); ctx.moveTo(-7, ny + 5); ctx.quadraticCurveTo(0, ny + 10, 7, ny + 5); ctx.stroke(); ctx.fillRect(-5, ny + 4, 2.4, 1.8); ctx.fillRect(2.6, ny + 4, 2.4, 1.8); }
    else if (n === 'bulbous') { ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.arc(0, ny + 5, 6.2, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(0, ny + 5, 6.2, 0.15, Math.PI - 0.15); ctx.stroke(); }
    else if (n === 'upturned') { ctx.beginPath(); ctx.moveTo(0, ny - 6); ctx.lineTo(3, ny + 3); ctx.quadraticCurveTo(0, ny + 6, -4, ny + 3); ctx.stroke(); }
    else { ctx.beginPath(); ctx.moveTo(0, ny - 8); ctx.lineTo(3, ny + 6); ctx.lineTo(-3, ny + 6); ctx.stroke(); }
    ctx.restore();
  }

  function drawEyesAndBrows(ctx, ap, headY, mood, isBlinking, lookX = 0, lookY = 0) {
    const ey = headY - 5, ex = 14.5;
    const lx = clamp(lookX, -2.0, 2.0);
    const ly = clamp(lookY, -1.4, 1.4);
    ctx.save();
    for (let side = -1; side <= 1; side += 2) {
      const cx = side * ex;
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.25)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(cx, ey - 1, 7.6, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();

      if (ap.eyeStyle === 'tired' || ap.eyeStyle === 'elderly') {
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.44)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(cx, ey + 2.8, 7.4, 0.25, Math.PI - 0.25); ctx.stroke();
      }

      if (isBlinking) {
        ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(cx - 6.5, ey); ctx.quadraticCurveTo(cx, ey + 2.5, cx + 6.5, ey); ctx.stroke();
      } else {
        const ew = ap.eyeStyle === 'wide' ? 7.5 : 6.9;
        const eh = ap.eyeStyle === 'wide' ? 6.2 : (ap.eyeStyle === 'narrow' || ap.eyeStyle === 'elderly' ? 3.8 : 5.1);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.ellipse(cx, ey, ew, eh, ap.eyeStyle === 'cat_eye' ? -0.18 * side : 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1.35; ctx.stroke();

        const irR = Math.min(3.9, eh * 0.80);
        ctx.fillStyle = ap.eyeColor || '#3b2f2f'; ctx.beginPath(); ctx.arc(cx + lx, ey + 0.3 + ly, irR, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(9, 13, 22, 0.55)'; ctx.lineWidth = 0.8; ctx.stroke();

        ctx.fillStyle = '#090d16'; ctx.beginPath(); ctx.arc(cx + lx, ey + 0.3 + ly, Math.min(2.1, eh * 0.44), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx - 1.3 + lx * 0.6, ey - 1.1 + ly * 0.5, 1.3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx + 1.2 + lx * 0.6, ey + 1.2 + ly * 0.5, 0.65, 0, Math.PI * 2); ctx.fill();

        if (ap.eyeStyle === 'tired') {
          ctx.fillStyle = ap.skin.base; ctx.fillRect(cx - ew - 1, ey - eh - 1, ew * 2 + 2, eh * 0.55);
          ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(cx - ew, ey - eh * 0.45); ctx.lineTo(cx + ew, ey - eh * 0.45); ctx.stroke();
        }
        if (ap.gender === 'f') {
          ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(cx + side * (ew - 1), ey - 1); ctx.lineTo(cx + side * (ew + 3.4), ey - 3.4); ctx.stroke();
        }
      }

      ctx.strokeStyle = (ap.hairColor || HAIR_COLORS[0]).dark; ctx.lineWidth = ap.gender === 'm' ? 3.2 : 2.1; ctx.lineCap = 'round';
      ctx.beginPath();
      const by = ey - 10;
      if (mood === 'angry') { ctx.moveTo(cx - side * 7, by + 3.5); ctx.lineTo(cx + side * 7, by - 2.5); }
      else if (mood === 'annoyed') { ctx.moveTo(cx - side * 7, by + 1.5); ctx.lineTo(cx + side * 7, by - 1.0); }
      else if (mood === 'confused') { const lift = side === 1 ? -3.5 : 1.5; ctx.moveTo(cx - 7, by + lift); ctx.quadraticCurveTo(cx, by + lift - 2, cx + 7, by + lift); }
      else if (mood === 'happy') { ctx.moveTo(cx - 7, by - 1); ctx.quadraticCurveTo(cx, by - 4.5, cx + 7, by - 1); }
      else if (mood === 'nervous') { ctx.moveTo(cx - side * 7, by - 2.5); ctx.lineTo(cx + side * 7, by + 2.5); }
      else { ctx.moveTo(cx - 7, by); ctx.quadraticCurveTo(cx, by - 2, cx + 7, by); }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBeardAndMouth(ctx, ap, headY, rx, ry, mood, isTalking, isYawning, time) {
    const my = headY + 21, hc = ap.hairColor || HAIR_COLORS[0];
    ctx.save();
    if (ap.beard && ap.beard !== 'none') {
      ctx.fillStyle = hc.base; ctx.strokeStyle = hc.dark; ctx.lineWidth = 1.2;
      if (ap.beard === 'stubble') {
        ctx.fillStyle = 'rgba(24, 24, 27, 0.16)'; ctx.beginPath(); ctx.arc(0, headY + 12, rx * 0.86, 0.15, Math.PI - 0.15); ctx.fill();
      } else if (ap.beard === 'full_beard' || ap.beard === 'long_beard' || ap.beard === 'wizard_beard') {
        const extra = ap.beard === 'wizard_beard' ? 30 : (ap.beard === 'long_beard' ? 18 : 4);
        ctx.beginPath();
        ctx.moveTo(-rx + 2, headY + 8);
        ctx.quadraticCurveTo(-rx + 2, headY + ry + 6 + extra, 0, headY + ry + 10 + extra);
        ctx.quadraticCurveTo(rx - 2, headY + ry + 6 + extra, rx - 2, headY + 8);
        ctx.quadraticCurveTo(0, headY + 16, -rx + 2, headY + 8);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        if (ap.beard === 'wizard_beard') {
          ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1.2;
          [-8, 0, 8].forEach((bx) => { ctx.beginPath(); ctx.moveTo(bx, headY + 28); ctx.quadraticCurveTo(bx * 0.7, headY + ry + 26, bx * 0.3, headY + ry + 34); ctx.stroke(); });
        }
      } else if (ap.beard === 'mutton_chops') {
        for (let s = -1; s <= 1; s += 2) {
          ctx.beginPath();
          ctx.moveTo(s * (rx - 1), headY - 2);
          ctx.quadraticCurveTo(s * (rx + 4), headY + 18, s * 14, headY + 28);
          ctx.lineTo(s * 12, headY + 14);
          ctx.quadraticCurveTo(s * (rx - 8), headY + 10, s * (rx - 5), headY - 2);
          ctx.closePath(); ctx.fill(); ctx.stroke();
        }
      } else if (ap.beard === 'goatee') {
        ctx.beginPath(); ctx.ellipse(0, my + 7, 10, 8, 0, 0, Math.PI * 2); ctx.fill();
      } else if (ap.beard === 'soul_patch') {
        ctx.beginPath(); ctx.moveTo(-4, my + 3); ctx.lineTo(4, my + 3); ctx.lineTo(0, my + 10); ctx.closePath(); ctx.fill();
      }

      if (ap.beard === 'mustache_prl' || ap.beard === 'handlebar' || ap.beard === 'full_beard' || ap.beard === 'long_beard' || ap.beard === 'wizard_beard') {
        ctx.fillStyle = hc.dark;
        ctx.beginPath();
        if (ap.beard === 'handlebar' || ap.beard === 'wizard_beard') {
          ctx.moveTo(0, my - 6); ctx.quadraticCurveTo(-14, my - 9, -20, my - 1); ctx.quadraticCurveTo(-10, my - 1, 0, my - 2); ctx.quadraticCurveTo(10, my - 1, 20, my - 1); ctx.quadraticCurveTo(14, my - 9, 0, my - 6);
        } else { ctx.ellipse(0, my - 4, 14.5, 4.8, 0, 0, Math.PI * 2); }
        ctx.fill();
      }
    }

    const talkOpen = isTalking ? (0.4 + 0.6 * Math.abs(Math.sin(time * 13))) : 0;
    ctx.strokeStyle = ap.gender === 'f' ? '#9f1239' : '#7f1d1d'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';

    if (isYawning) {
      ctx.fillStyle = '#450a0a'; ctx.beginPath(); ctx.ellipse(0, my + 2, 7.2, 8.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (talkOpen > 0.35) { ctx.fillStyle = '#450a0a'; ctx.beginPath(); ctx.ellipse(0, my + 1, 7.6, 2.5 + talkOpen * 3.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    else if (mood === 'happy') { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, my - 2, 10, 0.15, Math.PI - 0.15); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else if (mood === 'angry') { ctx.beginPath(); ctx.arc(0, my + 7, 9, Math.PI + 0.3, Math.PI * 2 - 0.3); ctx.stroke(); }
    else if (mood === 'annoyed' || mood === 'nervous' || mood === 'confused') { ctx.beginPath(); ctx.moveTo(-8, my + 1); ctx.quadraticCurveTo(0, my - 2, 8, my + 2); ctx.stroke(); }
    else { ctx.beginPath(); ctx.moveTo(-7.5, my); ctx.quadraticCurveTo(0, my + 3, 7.5, my); ctx.stroke(); }
    ctx.restore();
  }

  function drawGlasses(ctx, ap, headY, time) {
    const g = ap.glasses;
    if (!g || g === 'none') return;
    const ey = headY - 5, ex = 14.5;
    ctx.save();
    if (g === 'aviators') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)'; ctx.strokeStyle = '#eab308'; ctx.lineWidth = 2.0;
      for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.ellipse(s * ex, ey + 1, 10.5, 8.5, 0.08 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-4, ey - 2); ctx.lineTo(4, ey - 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.38)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-ex - 5, ey - 3); ctx.lineTo(-ex + 2, ey + 4); ctx.moveTo(ex - 5, ey - 3); ctx.lineTo(ex + 2, ey + 4); ctx.stroke();
    } else if (g === 'round_gold') {
      ctx.strokeStyle = '#d97706'; ctx.lineWidth = 1.9; ctx.fillStyle = 'rgba(224, 242, 254, 0.16)';
      for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.arc(s * ex, ey, 9.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-5.2, ey); ctx.lineTo(5.2, ey); ctx.stroke();
    } else if (g === 'thick_black') {
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 3.0; ctx.fillStyle = 'rgba(224, 242, 254, 0.14)';
      for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.rect(s * ex - 10, ey - 7, 20, 14); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-4.5, ey - 1); ctx.lineTo(4.5, ey - 1); ctx.stroke();
    } else if (g === 'reading_half') {
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.8; ctx.fillStyle = 'rgba(224, 242, 254, 0.22)';
      for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.arc(s * ex, ey + 1, 9, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-5.5, ey + 1); ctx.lineTo(5.5, ey + 1); ctx.stroke();
    } else if (g === 'cat_glasses') {
      ctx.strokeStyle = '#be123c'; ctx.lineWidth = 2.4; ctx.fillStyle = 'rgba(254, 242, 242, 0.14)';
      for (let s = -1; s <= 1; s += 2) {
        ctx.beginPath(); ctx.moveTo(s * (ex - 9), ey - 4); ctx.lineTo(s * (ex + 11), ey - 9); ctx.quadraticCurveTo(s * (ex + 9), ey + 8, s * (ex - 8), ey + 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(-5.5, ey - 2); ctx.lineTo(5.5, ey - 2); ctx.stroke();
    } else if (g === 'cyber_visor') {
      // Futurystyczny wizjer neonowy z przesuwającym się refleksem
      const vg = ctx.createLinearGradient(-28, ey - 7, 28, ey + 7);
      vg.addColorStop(0, 'rgba(14, 165, 233, 0.84)');
      vg.addColorStop(0.5, 'rgba(168, 85, 247, 0.84)');
      vg.addColorStop(1, 'rgba(236, 72, 153, 0.84)');
      ctx.fillStyle = vg; ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 1.8;
      rRect(ctx, -28, ey - 7.5, 56, 14.5, 5); ctx.fill(); ctx.stroke();
      const scanX = -20 + ((time * 32) % 40);
      ctx.fillStyle = 'rgba(255,255,255,0.52)';
      ctx.fillRect(scanX, ey - 6, 4.5, 11.5);
    } else if (g === 'monocle') {
      ctx.fillStyle = 'rgba(224, 242, 254, 0.24)'; ctx.strokeStyle = '#eab308'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.arc(ex, ey, 9.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.80)'; ctx.lineWidth = 1.1; ctx.setLineDash([2, 2]);
      ctx.beginPath(); ctx.moveTo(ex + 9.5, ey + 2); ctx.quadraticCurveTo(ex + 14, ey + 22, ex + 8, ey + 42); ctx.stroke();
      ctx.setLineDash([]);
    } else if (g === 'heart_shades') {
      ctx.fillStyle = 'rgba(236, 72, 153, 0.68)'; ctx.strokeStyle = '#f43f5e'; ctx.lineWidth = 1.8;
      for (let s = -1; s <= 1; s += 2) {
        const hx = s * ex, hy = ey;
        ctx.beginPath();
        ctx.moveTo(hx, hy + 8.5);
        ctx.bezierCurveTo(hx - 12, hy + 1, hx - 11, hy - 10, hx, hy - 3.5);
        ctx.bezierCurveTo(hx + 11, hy - 10, hx + 12, hy + 1, hx, hy + 8.5);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(-4, ey - 2); ctx.lineTo(4, ey - 2); ctx.stroke();
    } else if (g === 'sport_wrap') {
      const sg = ctx.createLinearGradient(-27, ey - 6, 27, ey + 6);
      sg.addColorStop(0, '#0f172a'); sg.addColorStop(0.5, '#0284c7'); sg.addColorStop(1, '#22c55e');
      ctx.fillStyle = sg; ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(-27, ey - 6); ctx.quadraticCurveTo(0, ey - 10, 27, ey - 6);
      ctx.lineTo(24, ey + 6); ctx.quadraticCurveTo(10, ey + 8, 0, ey + 2);
      ctx.quadraticCurveTo(-10, ey + 8, -24, ey + 6); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-18, ey - 4); ctx.lineTo(-10, ey + 4); ctx.moveTo(10, ey - 4); ctx.lineTo(18, ey + 4); ctx.stroke();
    }
    ctx.restore();
  }

  function drawFaceMarks(ctx, ap, headY, rx, sh) {
    const fm = ap.faceMark;
    if (!fm || fm === 'none') return;
    ctx.save();
    if (fm === 'freckles') {
      ctx.fillStyle = 'rgba(120, 53, 15, 0.38)';
      const fpts = [[-19, 8], [-14, 11], [-22, 12], [19, 8], [14, 11], [22, 12], [-16, 6], [16, 6]];
      for (let i = 0; i < fpts.length; i++) ctx.fillRect(fpts[i][0], headY + fpts[i][1], 1.8, 1.8);
    } else if (fm === 'bandaid') {
      ctx.fillStyle = '#f5d0a9'; ctx.strokeStyle = '#a16207'; ctx.lineWidth = 1;
      rRect(ctx, -10, headY + 1, 20, 6.2, 2.5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fef3c7'; ctx.fillRect(-4, headY + 1.8, 8, 4.4);
    } else if (fm === 'scar') {
      ctx.strokeStyle = 'rgba(153, 27, 27, 0.58)'; ctx.lineWidth = 1.7;
      ctx.beginPath(); ctx.moveTo(11, headY - 14); ctx.lineTo(18, headY + 6); ctx.stroke();
      ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(12, headY - 8); ctx.lineTo(16, headY - 9); ctx.moveTo(14, headY - 1); ctx.lineTo(18, headY - 2); ctx.stroke();
    } else if (fm === 'beauty_mark') {
      ctx.fillStyle = '#27272a'; ctx.beginPath(); ctx.arc(14, headY + 18, 1.6, 0, Math.PI * 2); ctx.fill();
    } else if (fm === 'piercing_lip') {
      ctx.fillStyle = '#e2e8f0'; ctx.strokeStyle = '#334155'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.arc(7.5, headY + 25, 2.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (fm === 'piercing_brow') {
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.arc(19.5, headY - 15.5, 1.6, 0, Math.PI * 2); ctx.arc(21.5, headY - 12.5, 1.6, 0, Math.PI * 2); ctx.fill();
    } else if (fm === 'smudge') {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.34)'; ctx.beginPath(); ctx.ellipse(-18, headY + 10, 7, 3.2, -0.35, 0, Math.PI * 2); ctx.fill();
    } else if (fm === 'nose_ring') {
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(3.5, headY + 9.5, 2.8, 0.2, Math.PI * 1.4); ctx.stroke();
    } else if (fm === 'star_sticker') {
      ctx.save(); ctx.translate(-17, headY + 9); ctx.fillStyle = '#fde047'; ctx.strokeStyle = '#ca8a04'; ctx.lineWidth = 0.7;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI * 0.5;
        const rad = i % 2 === 0 ? 4.8 : 2.1;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    } else if (fm === 'tattoo_neck') {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.62)'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(6, -sh - 12); ctx.lineTo(11, -sh - 7); ctx.lineTo(6, -sh - 2);
      ctx.moveTo(9, -sh - 13); ctx.lineTo(12, -sh - 10);
      ctx.stroke();
    } else if (fm === 'rosy_cold') {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.34)';
      ctx.beginPath();
      ctx.ellipse(-rx * 0.52, headY + 9, 10, 6, 0, 0, Math.PI * 2);
      ctx.ellipse(rx * 0.52, headY + 9, 10, 6, 0, 0, Math.PI * 2);
      ctx.ellipse(0, headY + 8, 6.2, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHeadwear(ctx, ap, headY, rx, ry, time) {
    const hw = ap.headwear;
    if (!hw || hw === 'none') return;
    const hatCol = ap.hatColor || '#1e293b';

    ctx.save();
    if (hw !== 'headphones' && hw !== 'cat_ears' && hw !== 'cat_ears_cyber' && hw !== 'bear_ears' && hw !== 'crown_mini') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.beginPath(); ctx.ellipse(0, headY - 12, rx * 0.92, 5.5, 0, 0, Math.PI); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.68)'; ctx.lineWidth = 1.8;

    if (hw === 'cat_ears' || hw === 'cat_ears_cyber') {
      const twitch = Math.sin(time * 3.8 + (hatCol.length || 1)) > 0.94 ? 0.12 : 0;
      const isCyber = hw === 'cat_ears_cyber';
      ctx.strokeStyle = isCyber ? '#1e293b' : '#27272a'; ctx.lineWidth = isCyber ? 5.5 : 3.5;
      ctx.beginPath(); ctx.arc(0, headY - 4, rx + 2, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
      for (let s = -1; s <= 1; s += 2) {
        ctx.save(); ctx.translate(s * (rx * 0.56), headY - ry + 3); ctx.rotate(s * (0.28 + (s === 1 ? twitch : 0)));
        ctx.fillStyle = isCyber ? '#1e293b' : (ap.earFurColor || '#18181b'); ctx.strokeStyle = isCyber ? '#38bdf8' : 'rgba(0,0,0,0.7)'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(-12, 4); ctx.lineTo(0, -24); ctx.lineTo(12, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = isCyber ? '#f472b6' : '#fda4af';
        ctx.beginPath(); ctx.moveTo(-6.5, 1); ctx.lineTo(0, -16); ctx.lineTo(6.5, 1); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      if (isCyber) {
        ctx.fillStyle = '#0f172a'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(-rx - 4, headY - 2, 7, 13, 0, 0, Math.PI * 2); ctx.ellipse(rx + 4, headY - 2, 7, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    } else if (hw === 'bear_ears') {
      const furCol = ap.earFurColor || '#18181b';
      ctx.strokeStyle = '#27272a'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(0, headY - 4, rx + 2, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
      for (let s = -1; s <= 1; s += 2) {
        const bx = s * (rx * 0.62), by = headY - ry - 2;
        ctx.fillStyle = furCol; ctx.strokeStyle = 'rgba(0,0,0,0.72)'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(bx, by, 13.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#d6a26d';
        ctx.beginPath(); ctx.arc(bx, by + 1, 7.2, 0, Math.PI * 2); ctx.fill();
      }
    } else if (hw === 'flat_cap') {
      ctx.fillStyle = hatCol; ctx.beginPath(); ctx.ellipse(0, headY - ry + 11, rx + 7, 15, -0.05, Math.PI * 0.96, Math.PI * 2.04); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.34)'; ctx.beginPath(); ctx.ellipse(5, headY - ry + 14, rx + 10, 6.5, 0.05, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (hw === 'baseball_cap') {
      ctx.fillStyle = hatCol; ctx.beginPath(); ctx.arc(0, headY - 12, rx + 3, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.arc(0, headY - 28, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.30)'; ctx.beginPath(); ctx.ellipse(4, headY - 13, rx + 11, 7, 0.06, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (hw === 'beanie') {
      ctx.fillStyle = hatCol; ctx.beginPath(); ctx.arc(0, headY - 12, rx + 4, Math.PI, 0); ctx.lineTo(rx + 4, headY - 10); ctx.lineTo(-rx - 4, headY - 10); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(-rx - 4, headY - 18, (rx + 4) * 2, 8); ctx.strokeRect(-rx - 4, headY - 18, (rx + 4) * 2, 8);
      ctx.strokeStyle = 'rgba(0,0,0,0.24)'; ctx.lineWidth = 1;
      for (let bx = -rx + 2; bx < rx; bx += 8) { ctx.beginPath(); ctx.moveTo(bx, headY - 18); ctx.lineTo(bx, headY - 10); ctx.stroke(); }
    } else if (hw === 'beret_moher') {
      ctx.fillStyle = hatCol; ctx.beginPath(); ctx.ellipse(-4, headY - ry + 6, rx + 13, 18, -0.14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(-4, headY - ry - 11, 4, 0, Math.PI * 2); ctx.fill();
    } else if (hw === 'ushanka') {
      ctx.fillStyle = '#5c4033'; rRect(ctx, -rx - 6, headY - ry - 10, (rx + 6) * 2, 26, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#8b6f5c'; ctx.fillRect(-rx - 10, headY - 12, 12, 28); ctx.fillRect(rx - 2, headY - 12, 12, 28); ctx.strokeRect(-rx - 10, headY - 12, 12, 28); ctx.strokeRect(rx - 2, headY - 12, 12, 28);
    } else if (hw === 'bucket_hat') {
      ctx.fillStyle = hatCol; ctx.beginPath(); ctx.moveTo(-rx - 2, headY - 14); ctx.lineTo(-rx + 5, headY - ry - 10); ctx.lineTo(rx - 5, headY - ry - 10); ctx.lineTo(rx + 2, headY - 14); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, headY - 14, rx + 13, 6.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (hw === 'headphones') {
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, headY - 4, rx + 4, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      ctx.fillStyle = hatCol; ctx.strokeStyle = '#090d16'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.ellipse(-rx - 4, headY - 2, 7.5, 14, 0, 0, Math.PI * 2); ctx.ellipse(rx + 4, headY - 2, 7.5, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (hw === 'bandana') {
      ctx.fillStyle = hatCol; ctx.fillRect(-rx - 1, headY - 22, (rx + 1) * 2, 10); ctx.strokeRect(-rx - 1, headY - 22, (rx + 1) * 2, 10);
      ctx.beginPath(); ctx.moveTo(rx, headY - 17); ctx.lineTo(rx + 15, headY - 10); ctx.lineTo(rx + 10, headY - 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (hw === 'fedora') {
      ctx.fillStyle = '#27272a'; ctx.beginPath(); ctx.moveTo(-rx + 2, headY - 16); ctx.lineTo(-rx + 10, headY - ry - 14); ctx.lineTo(rx - 10, headY - ry - 14); ctx.lineTo(rx - 2, headY - 16); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = hatCol; ctx.fillRect(-rx + 4, headY - 22, (rx - 4) * 2, 5);
      ctx.fillStyle = '#18181b'; ctx.beginPath(); ctx.ellipse(0, headY - 15, rx + 16, 6.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (hw === 'hard_hat') {
      // Kask budowlany / górniczy z żebrem wzmacniającym i opcjonalną lampką
      ctx.fillStyle = hatCol;
      ctx.beginPath(); ctx.arc(0, headY - 14, rx + 6, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      rRect(ctx, -6, headY - ry - 10, 12, 24, 4); ctx.fill();
      ctx.fillStyle = hatCol;
      ctx.beginPath(); ctx.ellipse(0, headY - 14, rx + 14, 5.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (hatCol === '#f8fafc') {
        ctx.fillStyle = '#0f172a'; rRect(ctx, -7, headY - 30, 14, 11, 2.5); ctx.fill();
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(0, headY - 24.5, 3.6, 0, Math.PI * 2); ctx.fill();
      }
    } else if (hw === 'bike_helmet') {
      ctx.fillStyle = hatCol;
      ctx.beginPath(); ctx.ellipse(0, headY - 22, rx + 8, 22, 0, Math.PI, 0); ctx.lineTo(rx + 9, headY - 15); ctx.lineTo(-rx - 9, headY - 15); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#0f172a';
      [-16, 0, 16].forEach((vx) => { rRect(ctx, vx - 4, headY - 34, 8, 12, 3); ctx.fill(); });
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(-rx + 1, headY - 14); ctx.lineTo(-rx + 8, headY + 24); ctx.moveTo(rx - 1, headY - 14); ctx.lineTo(rx - 8, headY + 24); ctx.stroke();
    } else if (hw === 'cowboy_hat') {
      ctx.fillStyle = hatCol;
      ctx.beginPath();
      ctx.moveTo(-rx - 2, headY - 15); ctx.lineTo(-rx + 6, headY - ry - 15);
      ctx.quadraticCurveTo(0, headY - ry - 6, rx - 6, headY - ry - 15);
      ctx.lineTo(rx + 2, headY - 15); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#451a03'; ctx.fillRect(-rx, headY - 21, rx * 2, 5);
      ctx.fillStyle = hatCol;
      ctx.beginPath();
      ctx.moveTo(-rx - 22, headY - 22); ctx.quadraticCurveTo(0, headY - 5, rx + 22, headY - 22);
      ctx.quadraticCurveTo(0, headY - 13, -rx - 22, headY - 22);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (hw === 'sun_visor') {
      ctx.fillStyle = hatCol;
      ctx.fillRect(-rx - 2, headY - 21, (rx + 2) * 2, 8); ctx.strokeRect(-rx - 2, headY - 21, (rx + 2) * 2, 8);
      ctx.fillStyle = 'rgba(14, 165, 233, 0.52)';
      ctx.beginPath(); ctx.ellipse(0, headY - 13, rx + 11, 7, 0, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (hw === 'crown_mini') {
      ctx.save(); ctx.translate(6, headY - ry - 2); ctx.rotate(0.14);
      const cg = ctx.createLinearGradient(-15, -18, 15, 4);
      cg.addColorStop(0, '#fef9c3'); cg.addColorStop(0.5, '#eab308'); cg.addColorStop(1, '#854d0e');
      ctx.fillStyle = cg; ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-14, 2); ctx.lineTo(-16, -14); ctx.lineTo(-7, -6); ctx.lineTo(0, -18);
      ctx.lineTo(7, -6); ctx.lineTo(16, -14); ctx.lineTo(14, 2); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(0, -3, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(-8, -2, 1.8, 0, Math.PI * 2); ctx.arc(8, -2, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (hw === 'hood_up') {
      ctx.strokeStyle = 'rgba(0,0,0,0.72)'; ctx.lineWidth = 2.0;
      ctx.fillStyle = hatCol;
      ctx.beginPath();
      ctx.arc(0, headY - 4, rx + 13, Math.PI * 0.78, Math.PI * 2.22);
      ctx.lineTo(rx + 6, headY + ry + 12);
      ctx.lineTo(rx + 2, headY + ry + 12);
      ctx.arc(0, headY - 2, rx + 3, Math.PI * 2.15, Math.PI * 0.85, true);
      ctx.lineTo(-rx - 6, headY + ry + 12);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function drawMoodAndStatusFx(ctx, client, headY, rx, ry, mood, time) {
    ctx.save();
    if (mood === 'angry') {
      // Wektorowy pulsujący znak irytacji na skroni
      const p = 0.85 + 0.18 * Math.sin(time * 9);
      ctx.save(); ctx.translate(rx + 8, headY - ry + 8); ctx.scale(p, p);
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, -2); ctx.quadraticCurveTo(-2, -2, -2, -6);
      ctx.moveTo(6, -2); ctx.quadraticCurveTo(2, -2, 2, -6);
      ctx.moveTo(-6, 2); ctx.quadraticCurveTo(-2, 2, -2, 6);
      ctx.moveTo(6, 2); ctx.quadraticCurveTo(2, 2, 2, 6);
      ctx.stroke();
      ctx.restore();
    } else if (mood === 'nervous') {
      // Spływająca kropelka potu na skroni
      const dropY = headY - 16 + ((time * 22) % 16);
      ctx.fillStyle = '#7dd3fc'; ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(rx - 4, dropY - 5); ctx.quadraticCurveTo(rx + 1, dropY + 2, rx - 4, dropY + 5);
      ctx.quadraticCurveTo(rx - 9, dropY + 2, rx - 4, dropY - 5);
      ctx.fill(); ctx.stroke();
    } else if (mood === 'confused') {
      const bob = Math.sin(time * 4.5) * 3;
      ctx.fillStyle = '#fde047'; ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.6;
      ctx.font = '900 18px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.strokeText('?', rx + 12, headY - ry + 4 + bob);
      ctx.fillText('?', rx + 12, headY - ry + 4 + bob);
    } else if (mood === 'happy' || client.isSpecialVip) {
      // Subtelne złote iskierki zadowolenia / VIP
      const count = client.isSpecialVip ? 4 : 2;
      for (let i = 0; i < count; i++) {
        const ang = time * 1.6 + i * ((Math.PI * 2) / count);
        const sx = Math.cos(ang) * (rx + 18);
        const sy = headY - 8 + Math.sin(ang * 1.3) * 24;
        const a = 0.45 + 0.45 * Math.sin(time * 5 + i * 2);
        ctx.fillStyle = `rgba(254, 240, 138, ${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(sx, sy - 5); ctx.lineTo(sx + 1.6, sy - 1.6); ctx.lineTo(sx + 5, sy);
        ctx.lineTo(sx + 1.6, sy + 1.6); ctx.lineTo(sx, sy + 5); ctx.lineTo(sx - 1.6, sy + 1.6);
        ctx.lineTo(sx - 5, sy); ctx.lineTo(sx - 1.6, sy - 1.6); ctx.closePath(); ctx.fill();
      }
    }

    // Drobne „z” unoszące się nad zaspanym klientem w bezruchu
    if (client.personality === 'sleepy' && mood === 'neutral' && (client.talkTimer || 0) <= 0) {
      const zProg = (time * 0.45) % 1;
      const zy = headY - ry - 4 - zProg * 22;
      const zx = rx + 6 + Math.sin(zProg * Math.PI * 2) * 5;
      ctx.fillStyle = `rgba(165, 180, 252, ${(1 - zProg).toFixed(2)})`;
      ctx.font = '800 12px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('z', zx, zy);
    }
    ctx.restore();
  }

  function drawClientHandsAndProps(ctx, client, ap, time) {
    const skinCol = (ap.skin || SKIN_TONES[0]).base;
    const hs = client.handState || 'idle';

    ctx.save();
    if (hs === 'holding_card') {
      const rxHand = 46, ryHand = -14 + Math.sin(time * 5) * 3;
      // Fale NFC zbliżeniowe
      const nfcA = 0.35 + 0.55 * Math.abs(Math.sin(time * 7));
      ctx.strokeStyle = `rgba(56, 189, 248, ${nfcA.toFixed(2)})`; ctx.lineWidth = 1.6;
      for (let r = 5; r <= 13; r += 4) {
        ctx.beginPath(); ctx.arc(rxHand - 18, ryHand - 9, r, Math.PI * 0.72, Math.PI * 1.28); ctx.stroke();
      }
      ctx.fillStyle = skinCol; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(rxHand, ryHand, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#0284c7'; rRect(ctx, rxHand - 19, ryHand - 19, 29, 19, 2.5); ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#fde047'; rRect(ctx, rxHand - 15, ryHand - 12, 6.5, 5, 1); ctx.fill();
    } else if (hs === 'holding_parcel_send') {
      const bob = Math.sin(time * 3.2) * 2.2;
      ctx.fillStyle = '#1d4ed8'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.6;
      rRect(ctx, -34, -36 + bob, 68, 42, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.55)'; ctx.fillRect(-5, -35 + bob, 10, 40);
      ctx.fillStyle = '#f8fafc'; rRect(ctx, -20, -28 + bob, 40, 22, 2); ctx.fill();
      ctx.fillStyle = '#0c4a6e'; ctx.font = '800 7px monospace'; ctx.textAlign = 'center';
      ctx.fillText('NADANIE', 0, -14 + bob);
      ctx.fillStyle = skinCol; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(-34, -14 + bob, 9, 0, Math.PI * 2); ctx.arc(34, -14 + bob, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (hs === 'holding_phone') {
      const rxHand = 46, ryHand = -22 + Math.sin(time * 3.6) * 2;
      ctx.fillStyle = '#0f172a'; ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.4;
      rRect(ctx, rxHand - 9, ryHand - 22, 18, 32, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#38bdf8'; rRect(ctx, rxHand - 7, ryHand - 18, 14, 24, 1.5); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(rxHand - 5, ryHand - 14, 10, 2.5); ctx.fillRect(rxHand - 5, ryHand - 9, 7, 2);
      ctx.fillStyle = skinCol; ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath(); ctx.arc(rxHand, ryHand + 6, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (client.visitType === 'scratch_win' && client.orderRevealed && client.state !== 'leaving') {
      // Klient macha złotą wygraną zdrapką
      const rxHand = 48, ryHand = -18 + Math.sin(time * 4.4) * 3.5;
      ctx.save(); ctx.translate(rxHand - 8, ryHand - 10); ctx.rotate(-0.18 + Math.sin(time * 4.4) * 0.08);
      ctx.fillStyle = '#eab308'; ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1.3;
      rRect(ctx, -16, -11, 32, 22, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fef08a'; ctx.fillRect(-12, -7, 24, 14);
      ctx.fillStyle = '#15803d'; ctx.font = '900 8px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('WIN!', 0, 3);
      ctx.restore();
      ctx.fillStyle = skinCol; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(rxHand, ryHand, 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (client.askedForId && client.state !== 'leaving') {
      // Klient okazuje dowód osobisty przy okienku
      const rxHand = -48, ryHand = -18 + Math.sin(time * 3.0) * 2;
      ctx.fillStyle = '#e0f2fe'; ctx.strokeStyle = '#1e3a8a'; ctx.lineWidth = 1.4;
      rRect(ctx, rxHand - 12, ryHand - 16, 28, 19, 2.5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1e3a8a'; ctx.fillRect(rxHand - 10, ryHand - 14, 24, 3.5);
      ctx.fillStyle = '#94a3b8'; ctx.fillRect(rxHand - 9, ryHand - 9, 7, 9);
      ctx.fillStyle = skinCol; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(rxHand - 8, ryHand + 3, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if ((client.state === 'paying' && client.paymentMethod === 'cash') || (client.visitType === 'exchange' && client.orderRevealed && client.state !== 'leaving')) {
      // Wachlarz banknotów Banku Mecepy w dłoni klienta
      const rxHand = 47, ryHand = -14 + Math.sin(time * 3.4) * 2;
      for (let b = 0; b < 2; b++) {
        ctx.save(); ctx.translate(rxHand - 8, ryHand - 8); ctx.rotate(-0.22 + b * 0.24);
        ctx.fillStyle = b === 0 ? '#a5d4bf' : '#ebd498';
        ctx.strokeStyle = '#14532d'; ctx.lineWidth = 1.1;
        rRect(ctx, -16, -9, 30, 16, 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#166534'; ctx.fillRect(-14, -7, 26, 3);
        ctx.restore();
      }
      ctx.fillStyle = skinCol; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(rxHand, ryHand, 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if ((client.personality === 'hurried' || (client.patienceTipMult || 1) < 0.72) && client.state !== 'leaving') {
      // Zniecierpliwiony klient zerka na zegarek na nadgarstku
      const lxHand = -46, lyHand = -16 + Math.sin(time * 6) * 2.2;
      ctx.fillStyle = '#1e293b'; rRect(ctx, lxHand - 10, lyHand - 4, 20, 8, 2); ctx.fill();
      ctx.fillStyle = '#f8fafc'; ctx.strokeStyle = '#eab308'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(lxHand, lyHand, 6.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(lxHand, lyHand); ctx.lineTo(lxHand, lyHand - 3.5); ctx.moveTo(lxHand, lyHand); ctx.lineTo(lxHand + 3, lyHand + 1); ctx.stroke();
      ctx.fillStyle = skinCol; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(lxHand + 10, lyHand + 4, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function drawClient(ctx, client, cx, bottomY, scale = 1.0, time = 0, opts = {}) {
    if (!client || !client.appearance) return;
    const ap = client.appearance;
    const skin = ap.skin || SKIN_TONES[0];
    const isPortrait = Boolean(opts.isPortrait);
    const mood = opts.overrideMood || client.mood || 'neutral';
    const isBlinking = !isPortrait && (client.blinkDur || 0) > 0;
    const isTalking = !isPortrait && (client.talkTimer || 0) > 0;
    const isYawning = !isPortrait && (client.yawnTimer || 0) > 0;

    const impatientBounce = (!isPortrait && (client.patienceTipMult || 1) < 0.70) ? Math.abs(Math.sin(time * 7.5)) * 2.4 : 0;
    const nervousTremble = (!isPortrait && mood === 'nervous') ? Math.sin(time * 36) * 0.9 : 0;
    const breathe = isPortrait ? 0 : Math.sin(time * 2.2 + (skin.base.charCodeAt(2) || 0)) * 2.0 - impatientBounce;
    const sway = isPortrait ? 0 : Math.sin(time * 1.1) * 1.4 + nervousTremble;
    const talkNod = (!isPortrait && isTalking) ? Math.sin(time * 9.5) * 1.2 : 0;
    const headTilt = isPortrait ? 0 : (mood === 'confused' ? 0.08 : (mood === 'happy' ? -0.03 : Math.sin(time * 0.8) * 0.018));

    const sw = ap.build === 'broad' ? 74 : (ap.build === 'slim' ? 56 : 64);
    const sh = 74;

    let rx = 34, ry = 42;
    if (ap.faceShape === 'round')  { rx = 38; ry = 39; }
    if (ap.faceShape === 'square') { rx = 36; ry = 41; }
    if (ap.faceShape === 'long')   { rx = 31; ry = 46; }
    if (ap.faceShape === 'chubby') { rx = 41; ry = 41; }
    if (ap.faceShape === 'sharp')  { rx = 32; ry = 43; }

    const headY = -sh - 44 + talkNod;

    ctx.save();
    ctx.translate(cx + sway, bottomY + breathe);
    ctx.scale(scale, scale);

    if (!isPortrait && client.isSpecialVip) {
      const auraCol = (client.customId === 'dj_vinyl' || client.customId === 'neko_vip')
        ? 'rgba(192, 132, 252, 0.28)'
        : (client.customId === 'forger_edek' || client.customId === 'conspiracy_waldek'
            ? 'rgba(248, 113, 113, 0.22)'
            : 'rgba(253, 224, 71, 0.26)');
      const g = ctx.createRadialGradient(0, headY + 12, 16, 0, headY + 12, 82);
      g.addColorStop(0, auraCol); g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, headY + 12, 82, 0, Math.PI * 2); ctx.fill();
    }

    drawOutfit(ctx, client, ap, sw, sh, time);

    // Szyja + cień pod brodą + tatuaż na szyi jeśli aktywny
    ctx.fillStyle = skin.base; ctx.fillRect(-13, -sh - 16, 26, 22);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.20)'; ctx.beginPath(); ctx.ellipse(0, -sh - 5, 14, 7.5, 0, 0, Math.PI * 2); ctx.fill();
    if (ap.faceMark === 'tattoo_neck') drawFaceMarks(ctx, ap, headY, rx, sh);

    // Obrót głowy (mikroekspresja)
    ctx.save();
    ctx.translate(0, -sh - 8);
    ctx.rotate(headTilt);
    ctx.translate(0, sh + 8);

    drawHairBack(ctx, ap, headY, rx, ry);

    for (let s = -1; s <= 1; s += 2) {
      ctx.fillStyle = skin.ear; ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(s * (rx + 1), headY + 2, 6.5, 10.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (ap.earrings) {
        const earStyle = ap.neckwear === 'silver_chain' || ap.headwear === 'cat_ears_cyber' ? 'hoop' : (ap.gender === 'f' && ap.tier >= 3 ? 'drop' : 'stud');
        if (earStyle === 'hoop') {
          ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.arc(s * (rx + 2.5), headY + 13.5, 4.4, 0, Math.PI * 2); ctx.stroke();
        } else if (earStyle === 'drop') {
          ctx.fillStyle = '#fde047';
          ctx.beginPath(); ctx.moveTo(s * (rx + 2), headY + 10); ctx.lineTo(s * (rx + 4.8), headY + 16); ctx.lineTo(s * (rx + 2), headY + 20); ctx.lineTo(s * (rx - 0.8), headY + 16); ctx.closePath(); ctx.fill();
        } else {
          ctx.fillStyle = ap.neckwear === 'silver_chain' ? '#e2e8f0' : '#fde047';
          ctx.beginPath(); ctx.arc(s * (rx + 2), headY + 12, 2.7, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    const fg = ctx.createRadialGradient(-10, headY - 12, 5, 0, headY, Math.max(rx, ry) * 1.18);
    fg.addColorStop(0, skin.hi || skin.base); fg.addColorStop(0.58, skin.base); fg.addColorStop(1, skin.shade);
    ctx.fillStyle = fg; ctx.strokeStyle = 'rgba(15, 23, 42, 0.74)'; ctx.lineWidth = 1.9;

    ctx.beginPath();
    if (ap.faceShape === 'square') {
      ctx.moveTo(-rx, headY - ry * 0.5); ctx.quadraticCurveTo(-rx, headY - ry, 0, headY - ry); ctx.quadraticCurveTo(rx, headY - ry, rx, headY - ry * 0.5);
      ctx.lineTo(rx - 2, headY + ry * 0.65); ctx.quadraticCurveTo(rx - 3, headY + ry, 0, headY + ry); ctx.quadraticCurveTo(-rx + 3, headY + ry, -rx + 2, headY + ry * 0.65); ctx.closePath();
    } else if (ap.faceShape === 'sharp') {
      ctx.moveTo(-rx, headY - ry * 0.3); ctx.quadraticCurveTo(-rx, headY - ry, 0, headY - ry); ctx.quadraticCurveTo(rx, headY - ry, rx, headY - ry * 0.3);
      ctx.lineTo(rx * 0.52, headY + ry * 0.72); ctx.quadraticCurveTo(0, headY + ry + 3, -rx * 0.52, headY + ry * 0.72); ctx.closePath();
    } else {
      ctx.ellipse(0, headY, rx, ry, 0, 0, Math.PI * 2);
    }
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = skin.blush; ctx.globalAlpha = ap.faceMark === 'blush_heavy' ? 0.44 : 0.20;
    ctx.beginPath(); ctx.ellipse(-rx * 0.55, headY + 9, 8.5, 4.8, 0, 0, Math.PI * 2); ctx.ellipse(rx * 0.55, headY + 9, 8.5, 4.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;

    if (ap.faceMark !== 'tattoo_neck') drawFaceMarks(ctx, ap, headY, rx, sh);

    if (ap.wrinkles > 0) {
      ctx.strokeStyle = 'rgba(120, 53, 15, 0.28)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-14, headY - 22); ctx.quadraticCurveTo(0, headY - 24, 14, headY - 22);
      if (ap.wrinkles >= 2) { ctx.moveTo(-11, headY - 27); ctx.quadraticCurveTo(0, headY - 29, 11, headY - 27); }
      ctx.stroke();
    }

    drawEyesAndBrows(ctx, ap, headY, mood, isBlinking, isPortrait ? 0 : (client.lookX || 0), isPortrait ? 0 : (client.lookY || 0));
    drawNose(ctx, ap, headY);
    drawBeardAndMouth(ctx, ap, headY, rx, ry, mood, isTalking, isYawning, time);
    drawGlasses(ctx, ap, headY, time);
    drawHairFront(ctx, ap, headY, rx, ry);
    drawHeadwear(ctx, ap, headY, rx, ry, time);

    if (!isPortrait) drawMoodAndStatusFx(ctx, client, headY, rx, ry, mood, time);
    ctx.restore();

    if (!isPortrait) drawClientHandsAndProps(ctx, client, ap, time);

    ctx.restore();
  }

  function getClientIdPortrait(client) {
    if (!client) return '';
    if (client._portraitUrl) return client._portraitUrl;
    const c = document.createElement('canvas');
    const dpr = 2;
    c.width = 76 * dpr; c.height = 94 * dpr;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);

    // Studyjne tło paszportowe z subtelnym mikrogiloszem bezpieczeństwa
    const bg = g.createLinearGradient(0, 0, 0, 94);
    bg.addColorStop(0, '#dbeafe'); bg.addColorStop(0.65, '#bfdbfe'); bg.addColorStop(1, '#93c5fd');
    g.fillStyle = bg; g.fillRect(0, 0, 76, 94);
    g.strokeStyle = 'rgba(30, 58, 138, 0.08)'; g.lineWidth = 0.7;
    for (let gy = 4; gy < 94; gy += 6) {
      g.beginPath(); g.moveTo(0, gy); g.quadraticCurveTo(38, gy + 3, 76, gy); g.stroke();
    }

    drawClient(g, client, 38, 112, 0.56, 0, { isPortrait: true, overrideMood: 'neutral' });

    // Delikatna winieta zdjęcia dowodowego
    const vg = g.createRadialGradient(38, 44, 24, 38, 47, 56);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(15, 23, 42, 0.22)');
    g.fillStyle = vg; g.fillRect(0, 0, 76, 94);

    client._portraitUrl = c.toDataURL('image/png');
    return client._portraitUrl;
  }

  function drawQueueSilhouette(ctx, client, x, bottomY, scale = 0.44, time = 0) {
    if (!client) return;
    ctx.save(); ctx.globalAlpha = 0.85;
    const bob = Math.sin(time * 2.0 + x * 0.05) * 1.4;
    drawClient(ctx, client, x, bottomY + bob, scale, time, { overrideMood: 'neutral' });
    ctx.restore();
  }

  function tickClientAnim(client, dt, session = null) {
    if (!client) return;
    client.blinkTimer = (client.blinkTimer || 3) - dt;
    if (client.blinkTimer <= 0) {
      client.blinkDur = client.personality === 'sleepy' ? 0.24 : 0.14;
      client.blinkTimer = client.personality === 'sleepy' ? (1.8 + Math.random() * 2.4) : (2.4 + Math.random() * 3.8);
    }
    if ((client.blinkDur || 0) > 0) client.blinkDur = Math.max(0, client.blinkDur - dt);
    if ((client.talkTimer || 0) > 0) client.talkTimer = Math.max(0, client.talkTimer - dt);

    // Subtelne wodzenie wzrokiem (na półki, na tackę, prosto na gracza)
    client.gazeTimer = (client.gazeTimer !== undefined ? client.gazeTimer : 2.2) - dt;
    if (client.gazeTimer <= 0) {
      client.gazeTimer = 1.6 + Math.random() * 2.8;
      if (client.state === 'paying') {
        client.targetLookX = (Math.random() - 0.5) * 1.2;
        client.targetLookY = 1.0;
      } else if (client.personality === 'paranoid') {
        client.targetLookX = pick([-1.8, 1.8, 0]);
        client.targetLookY = (Math.random() - 0.5) * 0.8;
      } else {
        client.targetLookX = chance(0.55) ? 0 : (Math.random() - 0.5) * 2.4;
        client.targetLookY = chance(0.6) ? 0 : (Math.random() - 0.5) * 1.4;
      }
    }
    const tLx = client.targetLookX || 0;
    const tLy = client.targetLookY || 0;
    client.lookX = (client.lookX || 0) + (tLx - (client.lookX || 0)) * Math.min(1, dt * 6);
    client.lookY = (client.lookY || 0) + (tLy - (client.lookY || 0)) * Math.min(1, dt * 6);

    // Okazjonalne ziewnięcie u zaspanych klientów
    if ((client.yawnTimer || 0) > 0) {
      client.yawnTimer = Math.max(0, client.yawnTimer - dt);
    } else if (client.personality === 'sleepy' && client.state === 'ordering' && (client.talkTimer || 0) <= 0 && chance(dt * 0.08)) {
      client.yawnTimer = 1.1;
    }

    if (client.state === 'entering') {
      client.enterProgress = Math.min(1, (client.enterProgress || 0) + dt * 2.4);
      if (client.enterProgress >= 1) client.state = client.orderRevealed ? 'ordering' : 'dialog';
    } else if (client.state === 'leaving') {
      client.leaveProgress = Math.min(1, (client.leaveProgress || 0) + dt * 2.6);
    } else if (session && D() && D().getDifficultySpec(session).patienceEnabled) {
      client.waitTimeSec = (client.waitTimeSec || 0) + dt;
      const ratio = client.waitTimeSec / Math.max(25, client.patienceMaxSec || 60);
      client.patienceTipMult = ratio <= 0.5 ? 1.0 : clamp(1.0 - (ratio - 0.5) * 0.9, 0.25, 1.0);
    }

    if (client.state !== 'leaving' && client.mood !== 'happy') {
      const m = client.mistakes || 0;
      if (m >= 2) client.mood = 'angry';
      else if (m === 1 || (client.patienceTipMult < 0.55)) client.mood = 'annoyed';
      else if (client.pendingRemoveItemUid) client.mood = 'confused';
      else if (!client.isAdult && client.hasAge18Item && client.askedForId) client.mood = 'nervous';
      else client.mood = 'neutral';
    }
  }

  window.KioskKlienci = Object.freeze({
    CLIENT_TIERS,
    PERSONALITIES,
    RECURRING_REGULARS,
    PARTS_CATALOG,
    VISUAL_ARCHETYPES,
    DAY_EVENTS,
    pickDayEvent,
    getDayEventById,
    registerCustomClient,
    registerEventPool,
    setActiveEventPool,
    getCustomClients,
    getProductDemandWeight,
    generateAppearance,
    buildCashPayment,
    generateClient,
    getFarewellLine,
    advanceDialog,
    skipDialogToOrder,
    matchProductToRequests,
    areAllRequestsFulfilled,
    tryTriggerRethink,
    tryTriggerAddOn,
    prepareClientPayment,
    drawClient,
    getClientIdPortrait,
    drawQueueSilhouette,
    tickClientAnim
  });
})();
