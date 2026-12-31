/* ==========================================================================
   MECEPY GRY — Kiosk Mecepy (Symulator Kiosku 2D): Silnik Klientów HD v3.3
   Plik: gra-kiosk-klienci.js (v3.3 — Etap 2/5)
   Zakres v3.3:
     - 8 stałych bywalców osiedla + 6 gości specjalnych + 8 charakterów
     - Pełny renderer 2D HD: 13 ubrań, 7 dodatków na szyję, 17 fryzur,
       12 nakryć głowy, piercing, cieniowanie 3D + rekwizyty w dłoni
       (karta, niebieska paczka do nadania, telefon przy doładowaniu)
     - Nowe wizyty: nadawanie paczek (parcel_send), doładowania Prepaid
       (topup), rozmienianie grubych banknotów (exchange)
     - Zeszyt „Na krechę” u stałych bywalców (prośba o kredyt i spłata)
     - Popyt zależny od pogody, pory dnia i Hitu Dnia na szybie
   Wymaga: window.KioskDane (gra-kiosk-dane.js v3.3)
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
  // 1. POZIOMY KLIENTÓW, 8 CHARAKTERÓW (PERSONALITIES) I KATALOG WYGLĄDU HD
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
    }
  });

  const PERSONALITY_KEYS = Object.freeze(Object.keys(PERSONALITIES));

  const NAMES_M = Object.freeze([
    'Janusz', 'Marek', 'Piotr', 'Kamil', 'Tomasz', 'Krzysztof', 'Bartosz', 'Michał',
    'Dawid', 'Rafał', 'Zbigniew', 'Tadeusz', 'Kacper', 'Mateusz', 'Szymon', 'Andrzej',
    'Patryk', 'Wiesław', 'Grzegorz', 'Łukasz', 'Filip', 'Oskar', 'Sławomir', 'Roman'
  ]);
  const NAMES_F = Object.freeze([
    'Grażyna', 'Anna', 'Katarzyna', 'Zuzanna', 'Julia', 'Maja', 'Agnieszka', 'Halina',
    'Weronika', 'Karolina', 'Natalia', 'Bożena', 'Eliza', 'Martyna', 'Paulina', 'Beata',
    'Magdalena', 'Oliwia', 'Joanna', 'Irena', 'Aleksandra', 'Nikola', 'Danuta', 'Kinga'
  ]);
  const SURNAMES = Object.freeze([
    'Kowalski', 'Nowak', 'Wiśniewski', 'Wójcik', 'Kamiński', 'Lewandowski', 'Zieliński',
    'Szymański', 'Woźniak', 'Dąbrowski', 'Kozłowski', 'Jankowski', 'Mazur', 'Kwiatkowski',
    'Krawczyk', 'Piotrowski', 'Grabowski', 'Pawłowski', 'Michalski', 'Król', 'Wieczorek',
    'Wróbel', 'Stępień', 'Malinowski', 'Bąk', 'Dudek', 'Górski', 'Sikora', 'Sobczak'
  ]);

  const SKIN_TONES = Object.freeze([
    { base: '#fce0cc', hi: '#fff1e6', shade: '#deb090', blush: '#f29b9b', ear: '#e8bc9e' },
    { base: '#f5cfb2', hi: '#fde5d2', shade: '#d19e78', blush: '#e88d8d', ear: '#dfaf8c' },
    { base: '#edc09a', hi: '#f9d8bc', shade: '#c48c62', blush: '#df837d', ear: '#d49d74' },
    { base: '#e2ad82', hi: '#f1c7a4', shade: '#b5784d', blush: '#cf746d', ear: '#c58a5e' },
    { base: '#c98e62', hi: '#dea77d', shade: '#945b34', blush: '#b55d55', ear: '#aa6f46' },
    { base: '#a66e46', hi: '#be865d', shade: '#734222', blush: '#944a42', ear: '#875330' },
    { base: '#7d4d2d', hi: '#98633f', shade: '#4f2c15', blush: '#753832', ear: '#633a1f' },
    { base: '#f7dfd4', hi: '#fff0ea', shade: '#d6afa0', blush: '#f095a4', ear: '#e3c0b2' }
  ]);

  const HAIR_COLORS = Object.freeze([
    { base: '#18181b', hi: '#4b4b55', dark: '#09090b' },
    { base: '#3b2416', hi: '#68422b', dark: '#21130b' },
    { base: '#6b4226', hi: '#9a653f', dark: '#452815' },
    { base: '#a16227', hi: '#d4934a', dark: '#6b3e14' },
    { base: '#d9a441', hi: '#f7d882', dark: '#9c6e1c' },
    { base: '#ebd086', hi: '#fff5c8', dark: '#b5974a' },
    { base: '#cbd5e1', hi: '#f8fafc', dark: '#64748b' },
    { base: '#94a3b8', hi: '#e2e8f0', dark: '#475569' },
    { base: '#be185d', hi: '#f472b6', dark: '#701036' },
    { base: '#2563eb', hi: '#60a5fa', dark: '#1e3a8a' },
    { base: '#7e22ce', hi: '#c084fc', dark: '#4c1d95' },
    { base: '#0f766e', hi: '#2dd4bf', dark: '#115e59' }
  ]);

  const EYE_COLORS = Object.freeze(['#3b2f2f', '#1d4ed8', '#15803d', '#854d0e', '#475569', '#0f766e', '#6d28d9', '#b45309']);

  const OUTFIT_COLORS = Object.freeze([
    { main: '#1e3a5f', hi: '#2e5890', dark: '#0f2036', accent: '#f59e0b' },
    { main: '#7f1d1d', hi: '#a92c2c', dark: '#450a0a', accent: '#fde047' },
    { main: '#14532d', hi: '#1e7540', dark: '#092e18', accent: '#bbf7d0' },
    { main: '#334155', hi: '#526784', dark: '#1a2332', accent: '#38bdf8' },
    { main: '#581c87', hi: '#7d2fc0', dark: '#310e4d', accent: '#f0abfc' },
    { main: '#78350f', hi: '#a44e1b', dark: '#451a03', accent: '#fdba74' },
    { main: '#18181b', hi: '#36363e', dark: '#09090b', accent: '#ef4444' },
    { main: '#0f766e', hi: '#1aa69b', dark: '#084742', accent: '#99f6e4' },
    { main: '#9a3412', hi: '#cb4d22', dark: '#541a07', accent: '#fde68a' },
    { main: '#3f3f46', hi: '#5e5e68', dark: '#222226', accent: '#a7f3d0' },
    { main: '#365314', hi: '#4d7c0f', dark: '#1a2e05', accent: '#fde047' }
  ]);

  const PARTS_CATALOG = Object.freeze({
    builds:     ['slim', 'average', 'broad'],
    faceShapes: ['oval', 'square', 'round', 'long', 'chubby', 'sharp'],
    outfits:    ['hoodie', 'suit', 'tracksuit', 'puffer', 'trench', 'sweater_prl', 'leather', 'denim', 'flannel', 'goth_coat', 'bomber', 'band_tee', 'cardigan'],
    neckwear:   ['none', 'gold_chain', 'silver_chain', 'pearls', 'choker', 'scarf_knit', 'lanyard'],
    eyeStyles:  ['normal', 'tired', 'wide', 'narrow', 'cat_eye', 'elderly'],
    noses:      ['button', 'long', 'hooked', 'wide', 'upturned', 'bulbous', 'sharp'],
    beards:     ['none', 'stubble', 'mustache_prl', 'handlebar', 'goatee', 'full_beard', 'long_beard', 'soul_patch'],
    hairs:      ['bald', 'buzz', 'short_side', 'spiky', 'curly_afro', 'long_straight', 'long_wavy', 'bob', 'ponytail', 'messy', 'mullet_prl', 'mohawk', 'bun', 'combover', 'bangs_long', 'undercut', 'braids'],
    glasses:    ['none', 'round_gold', 'thick_black', 'aviators', 'reading_half', 'cat_glasses'],
    faceMarks:  ['none', 'freckles', 'bandaid', 'scar', 'beauty_mark', 'blush_heavy', 'piercing_lip', 'piercing_brow', 'smudge'],
    headwear:   ['none', 'baseball_cap', 'beanie', 'beret_moher', 'ushanka', 'bucket_hat', 'headphones', 'cat_ears', 'cat_ears_cyber', 'bandana', 'fedora', 'flat_cap']
  });

  // =========================================================================
  // 2. 8 STAŁYCH BYWALCÓW OSIEDLA (PAMIĘTAJĄ WIZYTY I KRECHĘ NA ZESZYT!)
  // =========================================================================
  const RECURRING_REGULARS = Object.freeze([
    {
      id: 'reg_halina',
      badge: 'SĄSIADKA Z 3.',
      name: 'Halina', surname: 'Kowalska', gender: 'f', age: 68,
      tier: 2, personality: 'chatty',
      preferredItems: ['crossword', 'news_daily', 'tissues', 'tea_hot', 'bag_plastic', 'pickle_jar'],
      fuzzyTemplates: ['press_any', 'sweet_light', 'drink_hot'],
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
      id: 'reg_zbyszek',
      badge: 'MECHANIK',
      name: 'Zbyszek', surname: 'Kluczyk', gender: 'm', age: 52,
      tier: 2, personality: 'prl_oldschool',
      preferredItems: ['cig_red', 'matches_box', 'lighter', 'malpka_pure', 'drink_water', 'glue_super', 'padlock_brass', 'air_freshener'],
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
      id: 'reg_darek',
      badge: 'OSIEDLOWY METAL',
      name: 'Darek', surname: 'Struna', gender: 'm', age: 23,
      tier: 2, personality: 'alt',
      preferredItems: ['energy_classic', 'drink_cola', 'chips_paprika', 'lighter', 'bar_choco', 'cig_red', 'cassette_mix', 'earbuds_wired'],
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
      id: 'reg_zuzia',
      badge: 'STUDENTKA',
      name: 'Zuzia', surname: 'Rysik', gender: 'f', age: 21,
      tier: 2, personality: 'sleepy',
      preferredItems: ['coffee_latte', 'coffee_black', 'chocolate_bar_100', 'bar_choco', 'pen', 'gum_fruit', 'yerba_can', 'donut_glaze', 'usb_cable'],
      fuzzyTemplates: ['drink_hot', 'sweet_choco', 'sweet_any', 'tech_any'],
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
      id: 'reg_seba',
      badge: 'Z KLATKI OBOK',
      name: 'Seba', surname: 'Biegacz', gender: 'm', age: 25,
      tier: 2, personality: 'chill_regular',
      preferredItems: ['peanuts_salt', 'paluszki', 'malpka_lemon', 'energy_zero', 'gum_mint', 'ticket_20', 'kabanosy_pack', 'hotdog_bun'],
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
      id: 'reg_bozena',
      badge: 'Z URZĘDU',
      name: 'Bożena', surname: 'Pieczątka', gender: 'f', age: 47,
      tier: 3, personality: 'grumpy',
      preferredItems: ['cig_slim', 'ticket_90', 'news_daily', 'coffee_black', 'tissues', 'gum_mint', 'umbrella_fold'],
      fuzzyTemplates: ['cig_light', 'ticket_any', 'press_any'],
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
      id: 'reg_kuba',
      badge: 'LICEALISTA',
      name: 'Kuba', surname: 'Plecak', gender: 'm', age: 17,
      tier: 1, personality: 'hurried',
      preferredItems: ['lollipop_cola', 'wafer_classic', 'drink_cola', 'chips_paprika', 'bar_nut', 'energy_classic', 'comic_issue', 'rubik_cube'],
      fuzzyTemplates: ['sweet_any', 'sweet_light', 'salty_snack', 'hobby_any'],
      firstVisitLines: [
        'Cześć! Wpadam z długiej przerwy ze szkoły obok — macie fajne przekąski!'
      ],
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
      id: 'reg_tadeusz',
      badge: 'EMERYT KOLEJARZ',
      name: 'Tadeusz', surname: 'Semafor', gender: 'm', age: 71,
      tier: 2, personality: 'polite',
      preferredItems: ['scratch_5', 'scratch_10', 'news_daily', 'crossword', 'matches_box', 'tea_hot', 'cards_deck'],
      fuzzyTemplates: ['press_any', 'scratch_any', 'fire_any'],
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
    }
  ]);

  // =========================================================================
  // 3. EVENTY DNIA + 6 GOŚCI SPECJALNYCH Z DIALOGAMI ETAPOWYMI
  // =========================================================================
  const DAY_EVENTS = Object.freeze([
    {
      id: 'normal',
      name: 'Zwykły dzień na osiedlu',
      badge: 'STANDARD',
      color: '#94a3b8',
      desc: 'Spokojny, naturalny ruch pod blokiem z wielkiej płyty.',
      spawnMult: 1.0,
      fakeBonus: 0,
      cardBonus: 0,
      tipEventMult: 1.0,
      eventPool: null
    },
    {
      id: 'match_day',
      name: 'Dzień Meczowy na Stadionie',
      badge: 'MECZ!',
      color: '#f97316',
      desc: 'Częstsze fale kibiców po przekąski, napoje, małpki i bilety. Napiwki +25%!',
      spawnMult: 0.72,
      fakeBonus: 0.015,
      cardBonus: -0.08,
      tipEventMult: 1.25,
      eventPool: 'match_day'
    },
    {
      id: 'payday',
      name: 'Dzień Wypłaty na Osiedlu',
      badge: 'WYPŁATA',
      color: '#4ade80',
      desc: 'Klienci biorą większe koszyki i chętniej płacą grubymi banknotami Banku Mecepy (100–500 zł)!',
      spawnMult: 0.84,
      fakeBonus: 0.02,
      cardBonus: -0.14,
      tipEventMult: 1.20,
      eventPool: 'payday'
    },
    {
      id: 'counterfeit_wave',
      name: 'Alert Banku Mecepy: Fałszerze!',
      badge: 'ALERT FAŁSZYWEK',
      color: '#ef4444',
      desc: 'W okolicy krążą podróbki! Uważnie sprawdzaj podejrzane banknoty pod lupą (+4/+5 Renomy).',
      spawnMult: 0.96,
      fakeBonus: 0.14,
      cardBonus: -0.22,
      tipEventMult: 1.0,
      eventPool: 'counterfeit_wave'
    },
    {
      id: 'inspection_day',
      name: 'Kontrola 18+ i Czystości Kiosku',
      badge: 'KONTROLA',
      color: '#38bdf8',
      desc: 'Na osiedlu kręci się Kierownik Ruchu i Tajny Inspektor 18+. Przetrzyj szybę i sprawdzaj dowody!',
      spawnMult: 0.94,
      fakeBonus: 0,
      cardBonus: 0.10,
      tipEventMult: 1.0,
      eventPool: 'inspection_day'
    }
  ]);

  const DAY_EVENT_MAP = new Map(DAY_EVENTS.map((e) => [e.id, e]));

  function pickDayEvent(dayNumber) {
    if ((Number(dayNumber) || 1) <= 1) return DAY_EVENTS[0];
    if (chance(0.35)) return DAY_EVENTS[0];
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
    customClientsRegistry.set(String(spec.id), Object.assign({
      weight: 0.06,
      minDay: 1,
      tier: 4,
      uniquePerDay: true
    }, spec));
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
      id: `req_${reqSeq}`,
      kind: 'exact',
      templateId: null,
      prodId: prod.id,
      spokenLabel: label,
      qty: 1,
      age18: Boolean(prod.age18),
      fulfilled: [],
      status: 'pending'
    };
  }

  function makeFuzzyRequest(tpl, reqSeq) {
    const spoken = (tpl.phrases && tpl.phrases.length > 0) ? pick(tpl.phrases) : tpl.label;
    return {
      id: `req_${reqSeq}`,
      kind: 'fuzzy',
      templateId: tpl.id,
      prodId: null,
      spokenLabel: tpl.label,
      spokenPhrase: spoken,
      qty: 1,
      age18: Boolean(tpl.requireAge18),
      fulfilled: [],
      status: 'pending'
    };
  }

  // --- NOWOŚĆ v3.3: POPYT ZALEŻNY OD POGODY, PORY DNIA I HITU DNIA ---
  function getProductDemandWeight(prod, session, tierNum = 1) {
    if (!prod) return 1;
    let w = 1.0;
    const tags = Array.isArray(prod.tags) ? prod.tags : [];
    const has = (t) => tags.indexOf(t) >= 0;

    // Hit Dnia ustawiony na szybie mocno podbija popyt
    if (session && session.hitOfDayProdId && session.hitOfDayProdId === prod.id) {
      w *= 3.2;
    }

    // Pogoda
    const weather = (session && session.weather) || 'clear';
    if (weather === 'rain') {
      if (has('deszcz')) w *= 2.8;
      if (has('cieple')) w *= 1.9;
      if (has('slonce')) w *= 0.25;
    } else if (weather === 'clear') {
      if (has('slonce') || has('zimne')) w *= 1.5;
      if (prod.id === 'umbrella_fold') w *= 0.35;
    }

    // Pora dnia
    const dayRatio = clamp(((session && session.dayTimeSec) || 0) / Math.max(1, (session && session.dayDurationSec) || 420), 0, 1);
    if (dayRatio < 0.30) {
      if (has('kawa') || has('prasa') || has('wypiek') || has('bilet')) w *= 1.85;
      if (has('alkohol')) w *= 0.55;
    } else if (dayRatio > 0.65) {
      if (has('alkohol') || has('energetyk') || has('slone') || has('konkretne')) w *= 1.8;
    }

    // Bogatsi klienci częściej celują w droższy towar
    if (tierNum >= 3 && prod.priceGr >= 1200) w *= 1.55;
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

  function pickUnlockedExactRequests(session, preferredIds, fallbackCount = 2) {
    const dane = D();
    const allProds = getAllProductsSafe();
    const out = [];
    const used = new Set();
    let seq = 1;

    for (let i = 0; i < preferredIds.length; i++) {
      const id = preferredIds[i];
      if (used.has(id)) continue;
      const p = getProductByIdSafe(id);
      if (p && dane.isProductUnlocked(session, id) && (session.stock[id] || 0) > 0) {
        out.push(makeExactRequest(p, seq++));
        used.add(id);
      }
    }

    if (out.length === 0) {
      const pool = allProds.filter((p) => dane.isProductUnlocked(session, p.id) && (session.stock[p.id] || 0) > 0);
      const src = pool.length > 0 ? pool : allProds.filter((p) => dane.isProductUnlocked(session, p.id));
      for (let k = 0; k < Math.min(fallbackCount, src.length); k++) {
        const chosen = src[k];
        if (!used.has(chosen.id)) {
          out.push(makeExactRequest(chosen, seq++));
          used.add(chosen.id);
        }
      }
    }
    return out;
  }

  function initBuiltInSpecialClients() {
    registerCustomClient({
      id: 'prl_director',
      titleBadge: 'KIEROWNIK RUCHU',
      personality: 'prl_oldschool',
      weight: 0.055, minDay: 2, tier: 4,
      gender: 'm', name: 'Wiesław', surname: 'Kierownik', age: 63,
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
      requestFactory: (session) => pickUnlockedExactRequests(session, ['news_daily', 'crossword', 'matches_box', 'tea_hot', 'malpka_pure'], 2),
      onServed(session, helpers) {
        const cleanWindow = (session.windowDirt || 0) <= 0.15;
        if (cleanWindow) {
          session.moneyGr += 2500;
          session.dayStats.tipsGr += 2500;
          if (helpers && helpers.applyRep) helpers.applyRep(6);
          if (helpers && helpers.toast) helpers.toast('Kierownik Wiesław: „Szyba lśni wzorowo! Premia +25,00 zł i +6 Renomy!”', 'ok');
        } else if (helpers && helpers.toast) {
          helpers.toast('Kierownik Wiesław: „Obsługa wzorowa, ale przetrzyj szybę szmatką następnym razem!”', 'info');
        }
      }
    });

    registerCustomClient({
      id: 'neko_vip',
      titleBadge: 'NEKO VIP',
      personality: 'alt',
      weight: 0.065, minDay: 1, tier: 4,
      gender: 'f', name: 'Mika', surname: 'Kocińska', age: 22,
      forcePaymentMethod: 'card', strictChange: false, tipBonusGr: 1200,
      appearancePatch: {
        build: 'slim', faceShape: 'sharp', skin: SKIN_TONES[0],
        hair: 'bangs_long', hairColor: HAIR_COLORS[8], beard: 'none',
        eyeStyle: 'cat_eye', eyeColor: '#6d28d9', nose: 'button',
        outfit: 'hoodie', outfitColor: OUTFIT_COLORS[4], neckwear: 'choker',
        glasses: 'none', faceMark: 'blush_heavy',
        headwear: 'cat_ears_cyber', earFurColor: '#f472b6', earrings: true
      },
      introLines: [
        'Hejka! Ale ta budka ma niesamowity retro klimat, widzowie na streamie będą zachwyceni!',
        'Szykuję nocny maraton grania, więc biorę cały zapas na biurko — płacę kartą!'
      ],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['vape_mango', 'chocolate_bar_100', 'energy_zero', 'coffee_latte', 'bar_choco', 'drink_cola'], 3),
      onServed(session, helpers) {
        if (helpers && helpers.applyRep) helpers.applyRep(3);
        if (helpers && helpers.toast) helpers.toast('Mika wrzuciła relację z Twojego kiosku! (+3 Renomy)', 'ok');
      }
    });

    registerCustomClient({
      id: 'inspector_18',
      titleBadge: 'TEST 18+',
      personality: 'hurried',
      weight: 0.055, minDay: 2, tier: 3,
      gender: 'm', name: 'Kacper', surname: 'Weryfikator', age: 17,
      forceEdgeMinor: true, forcePaymentMethod: 'cash', strictChange: true, tipBonusGr: 0,
      appearancePatch: {
        build: 'slim', faceShape: 'oval', skin: SKIN_TONES[1],
        hair: 'undercut', hairColor: HAIR_COLORS[1], beard: 'none',
        eyeStyle: 'wide', nose: 'upturned', outfit: 'bomber', outfitColor: OUTFIT_COLORS[3],
        neckwear: 'none', glasses: 'none', headwear: 'baseball_cap', hatColor: '#1d4ed8', wrinkles: 0
      },
      introLines: [
        'Eee... dzień dobry, spieszę się strasznie na spotkanie ze znajomymi...'
      ],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['malpka_lemon', 'cig_blue', 'vape_mint', 'energy_classic'], 1),
      onRefused18(session, helpers) {
        session.moneyGr += 3000;
        session.dayStats.tipsGr += 3000;
        if (helpers && helpers.applyRep) helpers.applyRep(5);
        if (helpers && helpers.toast) helpers.toast('TAJNY INSPEKTOR 18+: Zdałeś kontrolę wzorowo! Premia +30,00 zł i +5 Renomy!', 'ok');
      }
    });

    registerCustomClient({
      id: 'forger_edek',
      titleBadge: 'PODEJRZANY',
      personality: 'grumpy',
      weight: 0.05, minDay: 2, tier: 3,
      gender: 'm', name: 'Edward', surname: 'Czarny', age: 41,
      forcePaymentMethod: 'cash', forceFakeNote: true, forceMinBanknoteGr: 10000, strictChange: true, tipBonusGr: 0,
      appearancePatch: {
        build: 'average', faceShape: 'long', skin: SKIN_TONES[3],
        hair: 'short_side', hairColor: HAIR_COLORS[0], beard: 'goatee',
        eyeStyle: 'narrow', nose: 'hooked', outfit: 'leather', outfitColor: OUTFIT_COLORS[6],
        neckwear: 'gold_chain', glasses: 'aviators', faceMark: 'scar', headwear: 'fedora', hatColor: '#dc2626'
      },
      introLines: [
        'Cicho, bez hałasu... Rozmienisz mi grubszą stówkę z „Banku Mecepy”?'
      ],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['gum_mint', 'lighter', 'matches_box', 'tissues'], 1),
      onFakeCaught(session, helpers) {
        session.moneyGr += 5000;
        session.dayStats.tipsGr += 5000;
        if (helpers && helpers.applyRep) helpers.applyRep(3);
        if (helpers && helpers.toast) helpers.toast('Zdemaskowano „Czarnego Edka”! Premia Banku Mecepy +50,00 zł i +3 Renomy!', 'ok');
      }
    });

    registerCustomClient({
      id: 'stadium_fan',
      titleBadge: 'KIBIC',
      personality: 'chill_regular',
      weight: 0.06, minDay: 1, tier: 3,
      gender: 'm', name: 'Patryk', surname: 'Kibicowski', age: 27,
      forcePaymentMethod: 'cash', strictChange: false, tipBonusGr: 550,
      appearancePatch: {
        build: 'broad', faceShape: 'square', skin: SKIN_TONES[1],
        hair: 'buzz', hairColor: HAIR_COLORS[2], beard: 'stubble',
        eyeStyle: 'wide', nose: 'wide', outfit: 'tracksuit', outfitColor: OUTFIT_COLORS[1],
        neckwear: 'scarf_knit', glasses: 'none', headwear: 'beanie', hatColor: '#dc2626'
      },
      introLines: [
        'Szefie, zaraz pierwszy gwizdek na stadionie! Cała ekipa czeka pod blokiem!'
      ],
      requestFactory: (session) => pickUnlockedExactRequests(session, ['chips_paprika', 'peanuts_salt', 'malpka_cherry', 'drink_cola', 'ticket_90', 'bag_plastic'], 3)
    });

    registerCustomClient({
      id: 'noble_mecepy',
      titleBadge: 'RÓD MECEPYCH',
      personality: 'polite',
      weight: 0.045, minDay: 3, tier: 4,
      gender: 'm', name: 'Zygmunt', surname: 'Mecepy', age: 54,
      forcePaymentMethod: 'cash', forceMinBanknoteGr: 50000, strictChange: true, tipBonusGr: 1500,
      appearancePatch: {
        build: 'average', faceShape: 'oval', skin: SKIN_TONES[1],
        hair: 'short_side', hairColor: HAIR_COLORS[7], beard: 'handlebar',
        eyeStyle: 'normal', nose: 'long', outfit: 'suit', outfitColor: OUTFIT_COLORS[0],
        neckwear: 'none', glasses: 'round_gold', headwear: 'none', wrinkles: 1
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

    registerEventPool('match_day', { clients: [customClientsRegistry.get('stadium_fan'), customClientsRegistry.get('neko_vip')] });
    registerEventPool('payday', { clients: [customClientsRegistry.get('noble_mecepy'), customClientsRegistry.get('neko_vip')] });
    registerEventPool('counterfeit_wave', { clients: [customClientsRegistry.get('forger_edek')] });
    registerEventPool('inspection_day', { clients: [customClientsRegistry.get('prl_director'), customClientsRegistry.get('inspector_18')] });
  }

  initBuiltInSpecialClients();

  function maybePickCustomClientSpec(session) {
    const day = (session && session.day) || 1;
    const seenToday = (session && session._seenSpecialToday) || (session ? (session._seenSpecialToday = []) : []);
    const dayEvt = session && session.dayEvent ? getDayEventById(session.dayEvent) : null;
    const poolId = activeEventPoolId || (dayEvt && dayEvt.eventPool) || null;
    const pool = poolId ? eventPoolsRegistry.get(poolId) : null;

    if (pool && Array.isArray(pool.clients)) {
      for (let i = 0; i < pool.clients.length; i++) {
        const c = pool.clients[i];
        if (!c || (c.minDay || 1) > day) continue;
        if (c.uniquePerDay && seenToday.indexOf(c.id) >= 0) continue;
        if (chance(clamp((Number(c.weight) || 0.06) * 2.4, 0.05, 0.35))) {
          seenToday.push(c.id);
          return c;
        }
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
    if (chosen && chance(clamp(Number(chosen.weight) || 0.05, 0, 0.35))) {
      seenToday.push(chosen.id);
      return chosen;
    }
    return null;
  }

  function maybePickRecurringRegular(session) {
    if (!chance(0.36)) return null;
    const lastId = session && session._lastRegularId;
    const pool = RECURRING_REGULARS.filter((r) => r.id !== lastId);
    const chosen = pick(pool.length > 0 ? pool : RECURRING_REGULARS);
    if (!chosen) return null;

    if (session) {
      session._lastRegularId = chosen.id;
      if (!session._regularVisits || typeof session._regularVisits !== 'object') {
        session._regularVisits = {};
      }
      session._regularVisits[chosen.id] = (session._regularVisits[chosen.id] || 0) + 1;
    }
    return chosen;
  }

  // =========================================================================
  // 4. GENERATOR WYGLĄDU POSTACI HD (13 UBRAŃ, 17 FRYZUR, DODATKI)
  // =========================================================================
  function generateAppearance(opts = {}) {
    const gender = opts.gender || (chance(0.52) ? 'm' : 'f');
    const ageGroup = opts.ageGroup || 'adult';
    const tier = opts.tier || 1;
    const persId = opts.personality || 'chill_regular';

    const skin = pick(SKIN_TONES);
    const eyeColor = pick(EYE_COLORS);

    let hairColor = pick(HAIR_COLORS.slice(0, 6));
    if (ageGroup === 'senior') {
      hairColor = chance(0.84) ? pick(HAIR_COLORS.slice(6, 8)) : pick(HAIR_COLORS.slice(1, 3));
    } else if ((persId === 'alt' || ageGroup === 'young' || tier === 4) && chance(0.28)) {
      hairColor = pick(HAIR_COLORS.slice(8));
    }

    let hairPool = gender === 'f'
      ? ['long_straight', 'long_wavy', 'bob', 'ponytail', 'bun', 'bangs_long', 'braids', 'curly_afro', 'messy', 'short_side']
      : ['short_side', 'undercut', 'buzz', 'spiky', 'messy', 'mullet_prl', 'long_wavy', 'curly_afro', 'bald', 'combover', 'mohawk', 'ponytail'];
    if (ageGroup === 'minor') hairPool = hairPool.filter((h) => h !== 'bald' && h !== 'combover');
    if (ageGroup === 'senior' && gender === 'm') hairPool = ['bald', 'combover', 'short_side', 'buzz'];
    if (persId === 'alt') hairPool = gender === 'f' ? ['long_wavy', 'bangs_long', 'bob', 'braids'] : ['long_wavy', 'undercut', 'mohawk', 'messy'];
    const hair = pick(hairPool);

    let beard = 'none';
    if (gender === 'm') {
      if (ageGroup === 'minor') beard = chance(0.12) ? 'stubble' : 'none';
      else if (ageGroup === 'senior') beard = pick(['mustache_prl', 'full_beard', 'long_beard', 'none', 'handlebar']);
      else beard = chance(0.55) ? pick(['stubble', 'mustache_prl', 'handlebar', 'goatee', 'full_beard', 'soul_patch']) : 'none';
    }

    let build = pick(PARTS_CATALOG.builds);
    if (ageGroup === 'minor') build = chance(0.75) ? 'slim' : 'average';
    if (tier === 3 && chance(0.45)) build = 'average';

    const faceShape = pick(PARTS_CATALOG.faceShapes);
    const nose = pick(PARTS_CATALOG.noses);

    let eyeStyle = pick(['normal', 'wide', 'narrow', 'cat_eye', 'tired']);
    if (ageGroup === 'senior') eyeStyle = chance(0.72) ? 'elderly' : 'tired';
    else if (persId === 'sleepy') eyeStyle = 'tired';
    else if (tier === 3 && chance(0.42)) eyeStyle = 'tired';

    let outfitPool = PARTS_CATALOG.outfits.slice();
    if (tier === 3) outfitPool = ['suit', 'trench', 'leather', 'cardigan', 'bomber'];
    else if (persId === 'alt') outfitPool = ['leather', 'band_tee', 'goth_coat', 'hoodie', 'denim'];
    else if (ageGroup === 'minor') outfitPool = ['hoodie', 'bomber', 'tracksuit', 'denim', 'puffer'];
    else if (ageGroup === 'senior') outfitPool = ['sweater_prl', 'cardigan', 'trench', 'puffer', 'flannel'];
    const outfit = pick(outfitPool);
    const outfitColor = pick(OUTFIT_COLORS);
    const shirtColor = pick(['#f8fafc', '#e2e8f0', '#fef3c7', '#1e293b', '#fecaca', '#bae6fd', '#d9f99d']);

    let neckwear = 'none';
    if (tier === 3 && chance(0.42)) neckwear = 'lanyard';
    else if (persId === 'alt' && chance(0.65)) neckwear = pick(['silver_chain', 'choker']);
    else if (ageGroup === 'senior' && gender === 'f' && chance(0.50)) neckwear = pick(['pearls', 'scarf_knit']);
    else if (chance(0.28)) neckwear = pick(['gold_chain', 'silver_chain', 'scarf_knit', 'choker']);

    let glasses = 'none';
    if (ageGroup === 'senior' && chance(0.58)) glasses = pick(['reading_half', 'round_gold', 'thick_black']);
    else if (tier === 3 && chance(0.42)) glasses = pick(['thick_black', 'aviators', 'round_gold']);
    else if (chance(0.26)) glasses = pick(PARTS_CATALOG.glasses.slice(1));

    let faceMark = 'none';
    if (persId === 'alt' && chance(0.48)) faceMark = pick(['piercing_lip', 'piercing_brow', 'scar', 'blush_heavy']);
    else if (chance(0.26)) faceMark = pick(['freckles', 'bandaid', 'scar', 'beauty_mark', 'blush_heavy', 'piercing_lip']);

    let headwear = 'none';
    if (tier === 4 && chance(0.45)) {
      headwear = pick(['cat_ears', 'cat_ears_cyber', 'fedora', 'ushanka', 'headphones']);
    } else if (ageGroup === 'senior' && gender === 'f' && chance(0.52)) {
      headwear = 'beret_moher';
    } else if (ageGroup === 'senior' && gender === 'm' && chance(0.44)) {
      headwear = pick(['flat_cap', 'fedora', 'ushanka']);
    } else if ((ageGroup === 'minor' || ageGroup === 'young' || persId === 'alt') && chance(0.14)) {
      headwear = chance(0.55) ? 'cat_ears' : 'cat_ears_cyber';
    } else if (chance(0.36)) {
      const commonHats = ['baseball_cap', 'beanie', 'ushanka', 'bucket_hat', 'headphones', 'bandana', 'fedora', 'flat_cap'];
      if (gender === 'f') commonHats.push('beret_moher');
      headwear = pick(commonHats);
    }

    const hatColor = pick(['#dc2626', '#1d4ed8', '#15803d', '#18181b', '#d97706', '#7c3aed', '#ec4899', '#64748b', '#78350f']);
    const earFurColor = headwear === 'cat_ears' || headwear === 'cat_ears_cyber'
      ? pick([hairColor.base, '#18181b', '#f8fafc', '#f59e0b', '#ec4899', '#a855f7'])
      : '#18181b';

    const base = {
      gender, ageGroup, build, faceShape, skin,
      hair, hairColor, beard, eyeStyle, eyeColor,
      nose, outfit, outfitColor, shirtColor, neckwear,
      glasses, faceMark, headwear, hatColor, earFurColor,
      wrinkles: ageGroup === 'senior' ? 2 : (ageGroup === 'adult' && chance(0.28) ? 1 : 0),
      earrings: (gender === 'f' && chance(0.48)) || (persId === 'alt' && chance(0.65)) || (gender === 'm' && chance(0.16))
    };

    if (opts.patch && typeof opts.patch === 'object') {
      Object.assign(base, opts.patch);
    }
    return base;
  }

  // =========================================================================
  // 5. PŁATNOŚCI (FAŁSZYWKI + SYSTEM `suspectAlert` I ZUŻYCIA)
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
    const notes = [];
    const bankValues = [1000, 2000, 5000, 10000, 20000, 50000];
    const minBankGr = Number(opts.forceMinBanknoteGr) || 0;
    const forceFake = Boolean(opts.forceFakeNote);
    const fakeBonus = Number(opts.fakeBonus) || 0;
    const safeTotal = Math.max(100, Number(totalGr) || 500);

    let paidGr = 0;
    const payWithBig = Boolean(opts.paydayBoost) || minBankGr > 0 || chance(tier >= 3 ? 0.65 : 0.45);

    if (opts.exactSingleBanknoteGr) {
      const val = opts.exactSingleBanknoteGr;
      const bSpec = dane.BANKNOTE_MAP.get(val);
      notes.push({
        valueGr: val, isCoin: false, isFake: false, defect: null, wearType: null, suspectAlert: false,
        serial: makeSerial(bSpec && bSpec.serialPrefix)
      });
    } else if (minBankGr <= 0 && !forceFake && safeTotal <= 1000 && chance(0.30)) {
      const roundUpZl = Math.ceil(safeTotal / 100) * 100;
      const extra = chance(0.5) ? 0 : pick([100, 200, 500]);
      paidGr = roundUpZl + extra;
      let rem = paidGr;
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

    const fakeChance = forceFake
      ? 1.0
      : (allowFake && day >= 2 ? clamp(0.036 + Math.min(0.024, day * 0.004) + fakeBonus, 0.036, 0.24) : 0);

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
      if (defect.id === 'typo') {
        targetNote.fakeBankText = pick(defect.bankTexts);
      } else if (defect.id === 'wrong_color') {
        const others = bankValues.filter((v) => v !== targetNote.valueGr);
        targetNote.wrongColorValueGr = pick(others);
      } else if (defect.id === 'portrait') {
        targetNote.fakePortraitGag = pick(['sunglasses', 'clown_nose', 'no_crown']);
      }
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

    paidGr = notes.reduce((sum, n) => sum + n.valueGr, 0);
    return {
      notes,
      paidGr,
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

  function buildOrderSentence(requests, persObj) {
    const parts = requests.map((r) => {
      const txt = r.spokenPhrase || r.spokenLabel || 'coś z półki';
      return r.qty > 1 ? `${r.qty}× ${txt}` : txt;
    });
    const openers = (persObj && persObj.openers) || ['Poproszę', 'Wezmę dzisiaj', 'Podaj mi proszę'];
    if (parts.length === 1) return `${pick(openers)} ${parts[0]}.`;
    const last = parts.pop();
    return `${pick(openers)} ${parts.join(', ')} oraz ${last}.`;
  }

  function buildSmallTalkLine(session, dayEvt, persObj) {
    if (session.weather === 'rain' && chance(0.45)) {
      return pick([
        'Dzień dobry! Ale dzisiaj leje, aż szyba zaparowała...',
        'Bry! W taką ulewę dobrze mieć budkę pod nosem.',
        'Cześć! Biegłem tu z przystanku w ten deszcz.'
      ]);
    }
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
    if (persObj && Array.isArray(persObj.intros) && persObj.intros.length > 0) {
      return pick(persObj.intros);
    }
    return 'Dzień dobry! Jak tam dzisiaj ruch przy okienku?';
  }

  function buildDialogSteps(session, visitType, requests, customSpec, regularSpec, visitCount, dayEvt, persObj, paymentMethod, extras) {
    const dane = D();
    const steps = [];

    // Jeśli stały bywalec ma dług w Zeszycie „Na krechę”, wspomina o spłacie od razu!
    if (extras && extras.repayCreditGr > 0) {
      steps.push({
        text: `Cześć! Przede wszystkim oddaję ${dane.formatPln(extras.repayCreditGr)}, które ostatnio zapisałeś mi w zeszycie na krechę!`,
        revealsOrder: false
      });
    }

    if (customSpec && Array.isArray(customSpec.introLines) && customSpec.introLines.length > 0) {
      for (let i = 0; i < customSpec.introLines.length; i++) {
        steps.push({ text: customSpec.introLines[i], revealsOrder: false });
      }
    } else if (regularSpec) {
      if (visitCount <= 1 && Array.isArray(regularSpec.firstVisitLines)) {
        for (let i = 0; i < regularSpec.firstVisitLines.length; i++) {
          steps.push({ text: regularSpec.firstVisitLines[i], revealsOrder: false });
        }
      } else if (Array.isArray(regularSpec.returnVisitLines) && regularSpec.returnVisitLines.length > 0) {
        steps.push({ text: pick(regularSpec.returnVisitLines), revealsOrder: false });
      }
    } else if (visitType === 'parcel') {
      steps.push({
        text: pick([
          'Dzień dobry! Dostałem SMS-a, że moja Paczka w Kiosku czeka do odbioru.',
          'Hej, przyszedłem odebrać przesyłkę z waszego magazynu paczek.'
        ]),
        revealsOrder: false
      });
    } else if (visitType === 'parcel_send') {
      steps.push({
        text: pick([
          'Dzień dobry! Chciałbym nadać przez wasz kiosk niebieską paczkę kurierską.',
          'Hej, można u was nadać paczkę? Mam już wygenerowany kod nadania.'
        ]),
        revealsOrder: false
      });
    } else if (visitType === 'topup') {
      steps.push({
        text: pick([
          'Dzień dobry, skończyły mi się środki na karcie w telefonie.',
          'Hej, zrobisz mi szybkie doładowanie telefonu na terminalu?'
        ]),
        revealsOrder: false
      });
    } else if (visitType === 'exchange') {
      steps.push({
        text: pick([
          'Przepraszam, nic nie kupuję — poratujesz drobniejszymi do biletomatu?',
          'Dzień dobry, da radę rozmienić mi grubszy banknot w szufladzie?'
        ]),
        revealsOrder: false
      });
    } else if (chance((persObj && persObj.smallTalkRate) || 0.50)) {
      steps.push({ text: buildSmallTalkLine(session, dayEvt, persObj), revealsOrder: false });
    }

    if (visitType === 'parcel') {
      steps.push({
        text: `Kod odbioru mojej paczki to ${extras.parcelCode}. Wpisz go proszę na terminalu i znajdź pudełko!`,
        revealsOrder: true
      });
    } else if (visitType === 'parcel_send') {
      steps.push({
        text: `Paczka leci do miasta ${extras.sendCity}, kod nadania: ${extras.sendCode}. Wpisz kod na terminalu i odłóż paczkę na wolny slot regału!`,
        revealsOrder: true
      });
    } else if (visitType === 'topup') {
      steps.push({
        text: `Poproszę doładowanie ${extras.topupOperator} za ${dane.formatPln(extras.topupAmountGr)}. Wpisz kwotę na terminalu, płacę gotówką!`,
        revealsOrder: true
      });
    } else if (visitType === 'exchange') {
      steps.push({
        text: `Rozmień proszę te ${dane.formatPln(extras.exchangeNoteGr)} na mniejsze nominały. Dzięki wielkie!`,
        revealsOrder: true
      });
    } else if (visitType === 'scratch_win') {
      steps.push({
        text: `Hej! Wygrałem w zdrapce ${dane.formatPln(extras.scratchPrizeGr)}! Wypłacisz nagrodę z kasy?`,
        revealsOrder: true
      });
    } else {
      steps.push({
        text: buildOrderSentence(requests, persObj),
        revealsOrder: true
      });

      if (!customSpec && persObj && persObj.id !== 'hurried' && chance(0.28)) {
        const payNote = paymentMethod === 'card'
          ? pick([
              'Tylko zaznaczam — będę płacić zbliżeniowo kartą.',
              'Zeskanuj wszystko spokojnie, zapłacę kartą.'
            ])
          : pick([
              'Mam gotówkę z Banku Mecepy, tylko sprawdź czy będzie jak wydać.',
              'Płacę gotówką, na spokojnie.'
            ]);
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
        if (currentDate.m < 12) {
          m = randInt(currentDate.m + 1, 12);
          d = randInt(1, 28);
        } else if (currentDate.d < 28) {
          m = 12;
          d = randInt(currentDate.d + 1, 28);
        } else {
          y = currentDate.y - 17;
          m = randInt(1, 6);
        }
      } else if (ageYears === 18) {
        y = currentDate.y - 18;
        if (currentDate.m > 1) {
          m = randInt(1, currentDate.m - 1);
          d = randInt(1, 28);
        } else {
          m = 1;
          d = Math.max(1, currentDate.d - randInt(0, Math.max(0, currentDate.d - 1)));
        }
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
    const repTier = dane.getReputationTier(session.reputation);
    const hasLed = dane.hasUpgrade(session, 'eq_led_sign');
    const hasTerminal5G = dane.hasUpgrade(session, 'eq_fast_terminal');
    const dayEvt = getDayEventById(session.dayEvent || 'normal');

    const customSpec = opts.customSpec || maybePickCustomClientSpec(session);
    const regularSpec = (!customSpec && !opts.noRegular) ? maybePickRecurringRegular(session) : null;
    const visitCount = (regularSpec && session && session._regularVisits) ? (session._regularVisits[regularSpec.id] || 1) : 1;

    let tierObj = CLIENT_TIERS[0];
    if (customSpec && customSpec.tier) {
      tierObj = CLIENT_TIERS[clamp(customSpec.tier - 1, 0, 3)];
    } else if (regularSpec && regularSpec.tier) {
      tierObj = CLIENT_TIERS[clamp(regularSpec.tier - 1, 0, 3)];
    } else {
      const richRoll = Math.random();
      const richThreshold = clamp(repTier.richChance + (hasLed ? 0.14 : 0) + (dayEvt.id === 'payday' ? 0.15 : 0), 0.04, 0.78);
      if (richRoll < richThreshold * 0.28 && session.day >= 2) tierObj = CLIENT_TIERS[3];
      else if (richRoll < richThreshold) tierObj = CLIENT_TIERS[2];
      else if (chance(0.55)) tierObj = CLIENT_TIERS[1];
      else tierObj = CLIENT_TIERS[0];
    }

    const persKey = (customSpec && customSpec.personality)
      || (regularSpec && regularSpec.personality)
      || (tierObj.tier === 3 ? pick(['hurried', 'grumpy', 'polite']) : pick(PERSONALITY_KEYS));
    const persObj = PERSONALITIES[persKey] || PERSONALITIES.chill_regular;

    // Dostępne typy wizyt usługowych (v3.3: odbiór + nadanie + doładowanie + rozmienienie + zdrapka)
    const waitingPickupParcels = (session.parcels || []).filter((p) => !p.pickedUp && p.direction !== 'send');
    const freeParcelSlots = typeof dane.getFreeParcelSlotIndices === 'function' ? dane.getFreeParcelSlotIndices(session) : [];
    const canScratchWin = dane.hasUpgrade(session, 'lic_press_scratch') && session.day >= 2;
    let visitType = (customSpec && customSpec.visitType) || 'shopping';

    if (!customSpec && visitType === 'shopping' && !opts.forceShopping) {
      const serviceRoll = Math.random();
      if (waitingPickupParcels.length > 0 && serviceRoll < 0.13) {
        visitType = 'parcel';
      } else if (freeParcelSlots.length > 0 && serviceRoll >= 0.13 && serviceRoll < 0.25) {
        visitType = 'parcel_send';
      } else if (serviceRoll >= 0.25 && serviceRoll < 0.34) {
        visitType = 'topup';
      } else if (session.day >= 2 && serviceRoll >= 0.34 && serviceRoll < 0.41) {
        visitType = 'exchange';
      } else if (canScratchWin && serviceRoll >= 0.41 && serviceRoll < 0.49) {
        visitType = 'scratch_win';
      }
    }

    // --- BUDOWANIE LISTY PRÓŚB (FUZZY + EXACT Z POPYTEM POGODOWYM I HITEM DNIA) ---
    const requests = [];
    let hasAge18Item = false;

    if (visitType === 'shopping') {
      const allProds = getAllProductsSafe();
      const unlocked = allProds.filter((p) => dane.isProductUnlocked(session, p.id));
      const inStock = unlocked.filter((p) => (session.stock[p.id] || 0) > 0);
      const pool = inStock.length > 0 ? inStock : unlocked;

      if (customSpec && typeof customSpec.requestFactory === 'function') {
        const customReqs = customSpec.requestFactory(session) || [];
        customReqs.forEach((r) => requests.push(r));
      } else if (regularSpec) {
        const wantCount = randInt(1, Math.min(3, Math.max(1, pool.length)));
        const prefProds = (regularSpec.preferredItems || [])
          .map((id) => getProductByIdSafe(id))
          .filter((p) => p && dane.isProductUnlocked(session, p.id) && (session.stock[p.id] || 0) > 0);
        const eligibleFuzzy = getEligibleFuzzyTemplates(session, pool).filter((t) =>
          (regularSpec.fuzzyTemplates || []).indexOf(t.id) >= 0
        );
        const usedIds = new Set();
        const usedTpls = new Set();

        for (let i = 0; i < wantCount; i++) {
          if (eligibleFuzzy.length > 0 && chance(0.42)) {
            const availT = eligibleFuzzy.filter((t) => !usedTpls.has(t.id));
            if (availT.length > 0) {
              const t = pick(availT);
              usedTpls.add(t.id);
              requests.push(makeFuzzyRequest(t, i + 1));
              continue;
            }
          }
          const availPref = prefProds.filter((p) => !usedIds.has(p.id));
          const availAny = pool.filter((p) => !usedIds.has(p.id));
          const chosen = availPref.length > 0
            ? pickWeightedProduct(availPref, session, tierObj.tier)
            : pickWeightedProduct(availAny, session, tierObj.tier);
          if (!chosen) break;
          usedIds.add(chosen.id);
          requests.push(makeExactRequest(chosen, i + 1));
        }
      } else {
        const maxExtra = dayEvt.id === 'payday' ? 1 : 0;
        const count = randInt(tierObj.minItems, Math.min(tierObj.maxItems + maxExtra, Math.max(1, pool.length)));
        const fuzzyPool = getEligibleFuzzyTemplates(session, pool);
        const usedTplIds = new Set();
        const usedProdIds = new Set();

        for (let i = 0; i < count; i++) {
          const wantFuzzy = fuzzyPool.length > 0 && chance(tierObj.fuzzyRate);
          if (wantFuzzy) {
            const availTpls = fuzzyPool.filter((t) => !usedTplIds.has(t.id));
            if (availTpls.length > 0) {
              const chosenTpl = pick(availTpls);
              usedTplIds.add(chosenTpl.id);
              requests.push(makeFuzzyRequest(chosenTpl, i + 1));
              continue;
            }
          }

          const availProds = pool.filter((p) => !usedProdIds.has(p.id));
          if (availProds.length === 0) break;
          const chosenProd = pickWeightedProduct(availProds, session, tierObj.tier);
          if (!chosenProd) break;
          usedProdIds.add(chosenProd.id);
          requests.push(makeExactRequest(chosenProd, i + 1));
        }
      }

      requests.forEach((r) => {
        if (r.age18) hasAge18Item = true;
      });
    }

    // --- WIEK, KONTROLA 18+ I WYGLĄD ---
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
      if (roll18 < minorChance) {
        ageGroup = 'minor';
        ageYears = pick([15, 16, 17, 17]);
        edgeDob = ageYears === 17 && chance(0.55);
      } else if (roll18 < 0.56) {
        ageGroup = 'young';
        ageYears = randInt(18, 22);
        edgeDob = ageYears === 18 && chance(0.55);
      } else if (roll18 < 0.82) {
        ageGroup = 'adult';
        ageYears = randInt(25, 52);
      } else {
        ageGroup = 'senior';
        ageYears = randInt(56, 74);
      }
    } else {
      if (ageGroup === 'young') ageYears = randInt(16, 23);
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
          patch: customSpec && customSpec.appearancePatch
        });

    // --- DANE SPECYFICZNE DLA USŁUG v3.3 ---
    let parcelTarget = null;
    let sendCode = '';
    let sendCity = '';
    let topupOffer = null;
    let topupOperator = '';
    let exchangeNoteGr = 0;
    let scratchPrizeGr = 0;

    if (visitType === 'parcel') {
      parcelTarget = pick(waitingPickupParcels);
    } else if (visitType === 'parcel_send') {
      const usedCodes = new Set((session.parcels || []).map((p) => p.code));
      sendCode = String(randInt(1000, 9999));
      while (usedCodes.has(sendCode)) sendCode = String(randInt(1000, 9999));
      sendCity = pick(dane.PARCEL_SEND_CITIES || ['Katowice', 'Bytom', 'Kraków']);
    } else if (visitType === 'topup') {
      topupOffer = pick(dane.TOPUP_OFFERS || [{ amountGr: 2000, feeGr: 200, operators: ['MecepyTel'] }]);
      topupOperator = pick(topupOffer.operators || ['MecepyTel']);
    } else if (visitType === 'exchange') {
      exchangeNoteGr = chance(0.65) ? 5000 : 10000;
    } else if (visitType === 'scratch_win') {
      scratchPrizeGr = pick([1000, 2000, 5000]);
    }

    let paymentMethod = 'cash';
    if (visitType === 'shopping') {
      if (customSpec && customSpec.forcePaymentMethod) paymentMethod = customSpec.forcePaymentMethod;
      else paymentMethod = chance(clamp(tierObj.cardChance + (dayEvt.cardBonus || 0), 0.08, 0.85)) ? 'card' : 'cash';
    }

    // Zeszyt „Na krechę” — sprawdź istniejący dług lub potencjalną prośbę stałego bywalca
    const creditTabs = (session && session.creditTabs) || {};
    const repayCreditGr = (regularSpec && Number(creditTabs[regularSpec.id]) > 0) ? Number(creditTabs[regularSpec.id]) : 0;
    const wantsCreditShortageGr = (
      regularSpec && !repayCreditGr && visitType === 'shopping' && paymentMethod === 'cash' &&
      visitCount >= 2 && chance(0.22)
    ) ? pick([200, 300, 400, 500]) : 0;

    const dialogSteps = buildDialogSteps(
      session, visitType, requests, customSpec, regularSpec, visitCount,
      dayEvt, persObj, paymentMethod,
      {
        repayCreditGr,
        parcelCode: parcelTarget ? parcelTarget.code : '',
        sendCode,
        sendCity,
        topupAmountGr: topupOffer ? topupOffer.amountGr : 0,
        topupOperator,
        exchangeNoteGr,
        scratchPrizeGr
      }
    );
    const startsRevealed = Boolean(dialogSteps[0] && dialogSteps[0].revealsOrder);

    let canRethink = false;
    let canAddOn = false;
    if (visitType === 'shopping' && !customSpec) {
      if (requests.length >= 2 && chance(0.11)) {
        canRethink = true;
      } else if (requests.length <= 3 && chance(0.13)) {
        canAddOn = true;
      }
    }

    const cardFailsOnce = !hasTerminal5G && visitType === 'shopping' && paymentMethod === 'card' && !customSpec && session.day >= 2 && chance(0.09);

    // Wstępny banknot dla rozmieniania (exchange) — od razu generowany z szansą na fałszywkę!
    let initPaymentNotes = [];
    let initPaidGr = 0;
    let initHasFake = false;
    let initHasSuspect = false;
    let initSuspectReason = '';
    if (visitType === 'exchange') {
      const exPay = buildCashPayment(exchangeNoteGr, tierObj.tier, true, session.day || 1, {
        exactSingleBanknoteGr: exchangeNoteGr,
        fakeBonus: (dayEvt.fakeBonus || 0) + 0.04
      });
      initPaymentNotes = exPay.notes;
      initPaidGr = exPay.paidGr;
      initHasFake = exPay.hasFake;
      initHasSuspect = Boolean(exPay.hasSuspectAlert);
      initSuspectReason = exPay.suspectReason || '';
    }

    return {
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
      // Paczki (odbiór i nadanie)
      parcelId: parcelTarget ? parcelTarget.id : null,
      parcelCode: parcelTarget ? parcelTarget.code : null,
      parcelVerified: false,
      sendCode,
      sendCity,
      sendRegistered: false,
      // Doładowanie telefonu
      topupAmountGr: topupOffer ? topupOffer.amountGr : 0,
      topupFeeGr: topupOffer ? topupOffer.feeGr : 0,
      topupOperator,
      topupVerified: false,
      // Rozmienianie banknotu
      exchangeNoteGr,
      // Zeszyt „Na krechę”
      repayCreditGr,
      creditRepaid: false,
      wantsCreditShortageGr,
      creditDecision: null, // null | 'granted' | 'refused'
      // Zdrapka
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
      hasFakeNote: initHasFake,
      hasSuspectAlert: initHasSuspect,
      suspectAlertReason: initSuspectReason,
      fakeChecked: false,
      cardFailsOnce,
      askedForId: false,
      idCardShown: false,
      minorBribeActive: false,
      totalActualGr: visitType === 'topup' ? (topupOffer ? topupOffer.amountGr : 0) : 0,
      chargedGr: 0,
      expectedChangeGr: visitType === 'exchange' ? exchangeNoteGr : 0,
      mistakes: 0,
      yellowMatches: 0,
      strictChange: customSpec && customSpec.strictChange !== undefined
        ? Boolean(customSpec.strictChange)
        : (persObj.id === 'grumpy' ? true : tierObj.strictChange),
      tipBaseGr: tierObj.tipBaseGr + ((customSpec && customSpec.tipBonusGr) || 0) + (persObj.id === 'polite' ? 120 : 0) + (regularSpec && visitCount >= 2 ? 100 : 0),
      mood: 'neutral',
      state: 'entering',
      enterProgress: 0,
      leaveProgress: 0,
      blinkTimer: randInt(2, 5),
      blinkDur: 0,
      talkTimer: 2.0,
      handState: visitType === 'parcel_send' ? 'holding_parcel_send' : (visitType === 'topup' ? 'holding_phone' : 'idle'),
      _portraitUrl: null,
      onServedHook: customSpec && typeof customSpec.onServed === 'function' ? customSpec.onServed : null,
      onRefused18Hook: customSpec && typeof customSpec.onRefused18 === 'function' ? customSpec.onRefused18 : null,
      onFakeCaughtHook: customSpec && typeof customSpec.onFakeCaught === 'function' ? customSpec.onFakeCaught : null
    };
  }

  // =========================================================================
  // 6. DIALOGI ETAPOWE, DOPASOWANIE, ROZMYŚLANIE SIĘ, DOKŁADKI I POŻEGNANIA
  // =========================================================================
  function getFarewellLine(client, outcome = 'happy') {
    const pers = PERSONALITIES[(client && client.personality) || 'chill_regular'] || PERSONALITIES.chill_regular;
    if (outcome === 'yellow') return pick(pers.byeYellow || ['Może być, dzięki!']);
    if (outcome === 'no_stock') return pick(pers.byeNoStock || ['Szkoda, wpadnę kiedy indziej.']);
    if (outcome === 'refused_18_minor') return 'Eee, no dobra, spróbuję gdzie indziej...';
    if (outcome === 'refused_18_adult') return 'Przecież mam ukończone 18 lat! Spójrz na datę!';
    return pick(pers.byeHappy || ['Dzięki wielkie, do widzenia!']);
  }

  function advanceDialog(client) {
    if (!client || !Array.isArray(client.dialogSteps) || client.dialogSteps.length === 0) {
      return { done: true, revealedNow: false };
    }
    const prevRevealed = Boolean(client.orderRevealed);
    if (client.dialogIndex < client.dialogSteps.length - 1) {
      client.dialogIndex += 1;
    }
    const step = client.dialogSteps[client.dialogIndex];
    if (step) {
      client.currentSpeech = step.text;
      client.talkTimer = 1.8;
      if (step.revealsOrder) client.orderRevealed = true;
    }
    const done = client.dialogIndex >= client.dialogSteps.length - 1;
    if (done) client.orderRevealed = true;
    if (client.orderRevealed && client.state === 'dialog') {
      client.state = 'ordering';
    }
    return {
      done,
      revealedNow: !prevRevealed && Boolean(client.orderRevealed),
      step
    };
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
    if (!client || !prod || !Array.isArray(client.requests)) {
      return { grade: 'red', req: null, reason: 'Tego klient wcale nie chciał!' };
    }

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

    client.pendingRemoveItemUid = chosen.trayUid;
    client.currentSpeech = `Eee, wie pan co? Jednak rezygnuję z ${prod ? prod.name.toLowerCase() : 'tego produktu'} — wykasuj to z kasy!`;
    client.talkTimer = 2.0;

    return { triggered: true, trayUid: chosen.trayUid, prod, speech: client.currentSpeech };
  }

  function tryTriggerAddOn(client, session) {
    if (!client || !client.canAddOn || client.addOnTriggered) return { triggered: false };
    const dane = D();
    const allProds = getAllProductsSafe();
    const inStock = allProds.filter((p) => dane.isProductUnlocked(session, p.id) && (session.stock[p.id] || 0) > 0);
    if (inStock.length === 0) return { triggered: false };

    const preferredIds = ['bag_plastic', 'lighter', 'matches_box', 'gum_mint', 'bar_choco', 'wafer_classic'];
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
    client.currentSpeech = `A! Jeszcze sobie przypomniałem — dorzucę ${newReq.spokenLabel}!`;
    client.talkTimer = 1.9;

    return { triggered: true, newReq, prod: chosen, speech: client.currentSpeech };
  }

  function prepareClientPayment(client, session, trayItems) {
    const dayEvt = getDayEventById((session && session.dayEvent) || 'normal');
    let actualGr = 0;
    let has18OnTray = false;

    for (let i = 0; i < (trayItems || []).length; i++) {
      const it = trayItems[i];
      if (it.kind !== 'product') continue;
      const p = getProductByIdSafe(it.prodId);
      if (p) {
        actualGr += p.priceGr;
        if (p.age18) has18OnTray = true;
      }
    }

    client.totalActualGr = actualGr;
    if (has18OnTray) client.hasAge18Item = true;

    const targetPayGr = client.minorBribeActive ? Math.round(actualGr * 1.35) : actualGr;
    if (client.paymentMethod === 'cash') {
      const pay = buildCashPayment(targetPayGr, client.tier, true, (session && session.day) || 1, {
        forceFakeNote: Boolean(client.forceFakeNote),
        forceMinBanknoteGr: client.forceMinBanknoteGr || 0,
        fakeBonus: dayEvt.fakeBonus || 0,
        paydayBoost: dayEvt.id === 'payday'
      });
      client.paymentNotes = pay.notes;
      client.paidTotalGr = pay.paidGr;
      client.hasFakeNote = pay.hasFake;
      client.hasSuspectAlert = Boolean(pay.hasSuspectAlert);
      client.suspectAlertReason = pay.suspectReason || '';
    }
    return actualGr;
  }

  // =========================================================================
  // 7. RENDERER POSTACI 2D ULTRA HD (13 UBRAŃ, DODATKI, PASMA, CIENIE, REKWIZYTY)
  // =========================================================================
  function drawNeckwear(ctx, ap, sh) {
    const nw = ap.neckwear;
    if (!nw || nw === 'none') return;

    ctx.save();
    if (nw === 'gold_chain' || nw === 'silver_chain') {
      ctx.strokeStyle = nw === 'gold_chain' ? '#facc15' : '#cbd5e1';
      ctx.lineWidth = nw === 'gold_chain' ? 3.2 : 2.6;
      ctx.setLineDash([3.5, 1.5]);
      ctx.beginPath();
      ctx.arc(0, -sh + 4, 19, 0.25, Math.PI - 0.25);
      ctx.stroke();
      ctx.setLineDash([]);
      if (nw === 'gold_chain') {
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#92400e'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.arc(0, -sh + 23, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    } else if (nw === 'pearls') {
      for (let a = 0.30; a <= Math.PI - 0.28; a += 0.28) {
        const px = Math.cos(a) * 19;
        const py = -sh + 4 + Math.sin(a) * 16;
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.arc(px, py, 2.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    } else if (nw === 'choker') {
      ctx.fillStyle = '#090d16';
      ctx.fillRect(-14, -sh - 9, 28, 5);
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, -sh - 5.5, 3.2, 0, Math.PI * 2); ctx.stroke();
    } else if (nw === 'scarf_knit') {
      const scCol = ap.outfitColor ? ap.outfitColor.accent : '#dc2626';
      ctx.fillStyle = scCol;
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(0, -sh + 6, 31, 11.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      rRect(ctx, 10, -sh + 12, 14, 34, 4); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1.2;
      for (let sy = -sh + 18; sy < -sh + 42; sy += 6) {
        ctx.beginPath(); ctx.moveTo(12, sy); ctx.lineTo(22, sy); ctx.stroke();
      }
    } else if (nw === 'lanyard') {
      ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-14, -sh); ctx.lineTo(-4, -sh + 36);
      ctx.moveTo(14, -sh); ctx.lineTo(4, -sh + 36);
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.2;
      rRect(ctx, -11, -sh + 35, 22, 15, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-9, -sh + 37, 18, 4);
    }
    ctx.restore();
  }

  function drawOutfit(ctx, ap, sw, sh) {
    const oc = ap.outfitColor;
    const outfit = ap.outfit;

    const bodyG = ctx.createLinearGradient(-sw, -sh, sw, 14);
    bodyG.addColorStop(0, oc.hi);
    bodyG.addColorStop(0.50, oc.main);
    bodyG.addColorStop(1, oc.dark);

    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.moveTo(-sw, 18);
    ctx.quadraticCurveTo(-sw * 0.96, -sh * 0.82, -sw * 0.42, -sh);
    ctx.lineTo(sw * 0.42, -sh);
    ctx.quadraticCurveTo(sw * 0.96, -sh * 0.82, sw, 18);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-sw * 0.88, -sh * 0.56);
    ctx.quadraticCurveTo(-sw * 0.72, -sh * 0.92, -sw * 0.36, -sh + 1);
    ctx.moveTo(sw * 0.88, -sh * 0.56);
    ctx.quadraticCurveTo(sw * 0.72, -sh * 0.92, sw * 0.36, -sh + 1);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(8, 12, 20, 0.80)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-sw, 18);
    ctx.quadraticCurveTo(-sw * 0.96, -sh * 0.82, -sw * 0.42, -sh);
    ctx.lineTo(sw * 0.42, -sh);
    ctx.quadraticCurveTo(sw * 0.96, -sh * 0.82, sw, 18);
    ctx.stroke();

    if (outfit === 'suit' || outfit === 'trench' || outfit === 'goth_coat') {
      ctx.fillStyle = outfit === 'goth_coat' ? '#18181b' : ap.shirtColor;
      ctx.beginPath();
      ctx.moveTo(-18, -sh); ctx.lineTo(18, -sh); ctx.lineTo(0, -sh + 58); ctx.closePath();
      ctx.fill();

      if (outfit === 'suit') {
        ctx.fillStyle = oc.accent;
        ctx.beginPath();
        ctx.moveTo(-5, -sh + 4); ctx.lineTo(5, -sh + 4); ctx.lineTo(7, -sh + 46); ctx.lineTo(0, -sh + 56); ctx.lineTo(-7, -sh + 46);
        ctx.closePath(); ctx.fill();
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
      for (let by = -sh + 20; by < 12; by += 16) {
        ctx.beginPath(); ctx.arc(-14, by, 2.4, 0, Math.PI * 2); ctx.fill();
      }
    } else if (outfit === 'bomber') {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.ellipse(0, -sh + 2, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(0, -sh + 8); ctx.lineTo(0, 18); ctx.stroke();
      ctx.fillStyle = '#f97316';
      ctx.fillRect(-3.5, -sh + 10, 2.2, 16);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(-sw * 0.72, -sh + 26, 16, 22);
    } else if (outfit === 'band_tee') {
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, -sh + 2, 17, 0.1, Math.PI - 0.1); ctx.stroke();
      ctx.strokeStyle = oc.accent; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -sh + 24); ctx.lineTo(18, -sh + 52); ctx.lineTo(-18, -sh + 52); ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-10, -sh + 38, 20, 3);
    } else if (outfit === 'tracksuit') {
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(-sw * 0.44, -sh + 2); ctx.quadraticCurveTo(-sw * 0.85, -sh * 0.65, -sw * 0.90, 14);
      ctx.moveTo(sw * 0.44, -sh + 2); ctx.quadraticCurveTo(sw * 0.85, -sh * 0.65, sw * 0.90, 14);
      ctx.stroke();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(0, -sh + 2); ctx.lineTo(0, 14); ctx.stroke();
    } else if (outfit === 'hoodie') {
      ctx.fillStyle = oc.dark;
      ctx.beginPath(); ctx.ellipse(0, -sh + 6, 35, 16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-10, -sh + 12); ctx.lineTo(-12, -sh + 42);
      ctx.moveTo(10, -sh + 12); ctx.lineTo(12, -sh + 40);
      ctx.stroke();
    } else if (outfit === 'sweater_prl') {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-sw + 6, 16); ctx.quadraticCurveTo(-sw * 0.92, -sh * 0.80, -sw * 0.40, -sh + 4);
      ctx.lineTo(sw * 0.40, -sh + 4); ctx.quadraticCurveTo(sw * 0.92, -sh * 0.80, sw - 6, 16);
      ctx.closePath(); ctx.clip();
      ctx.fillStyle = oc.accent;
      ctx.globalAlpha = 0.48;
      for (let rx = -60; rx <= 60; rx += 26) {
        for (let ry = -sh + 14; ry <= 10; ry += 24) {
          ctx.beginPath();
          ctx.moveTo(rx, ry - 9); ctx.lineTo(rx + 10, ry); ctx.lineTo(rx, ry + 9); ctx.lineTo(rx - 10, ry);
          ctx.closePath(); ctx.fill();
        }
      }
      ctx.restore();
      ctx.strokeStyle = oc.dark; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, -sh + 2, 22, 0.15, Math.PI - 0.15); ctx.stroke();
    } else if (outfit === 'puffer') {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.36)'; ctx.lineWidth = 2.0;
      for (let py = -sh + 20; py < 12; py += 18) {
        ctx.beginPath(); ctx.moveTo(-sw * 0.9, py); ctx.quadraticCurveTo(0, py + 4, sw * 0.9, py); ctx.stroke();
      }
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(0, -sh); ctx.lineTo(0, 16); ctx.stroke();
    } else if (outfit === 'leather' || outfit === 'denim') {
      ctx.fillStyle = ap.shirtColor;
      ctx.fillRect(-16, -sh, 32, 60);
      ctx.strokeStyle = outfit === 'leather' ? '#cbd5e1' : '#f59e0b';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-16, -sh); ctx.lineTo(-16, 16);
      ctx.moveTo(16, -sh); ctx.lineTo(16, 16);
      ctx.stroke();
      if (outfit === 'leather') {
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(-24, -sh + 18, 2.5, 0, Math.PI * 2);
        ctx.arc(24, -sh + 18, 2.5, 0, Math.PI * 2);
        ctx.arc(-28, -sh + 32, 2.1, 0, Math.PI * 2);
        ctx.arc(28, -sh + 32, 2.1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.2;
        ctx.strokeRect(-42, -sh + 24, 18, 16);
        ctx.strokeRect(24, -sh + 24, 18, 16);
      }
    } else if (outfit === 'flannel') {
      ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 5;
      for (let x = -sw + 10; x < sw; x += 22) { ctx.beginPath(); ctx.moveTo(x, -sh); ctx.lineTo(x, 16); ctx.stroke(); }
      for (let y = -sh + 12; y < 14; y += 20) { ctx.beginPath(); ctx.moveTo(-sw, y); ctx.lineTo(sw, y); ctx.stroke(); }
    }

    drawNeckwear(ctx, ap, sh);
  }

  function drawHairBack(ctx, ap, headY, rx, ry) {
    const h = ap.hair;
    const hc = ap.hairColor;
    if (h === 'bald' || h === 'buzz' || h === 'short_side' || h === 'spiky' || h === 'combover' || h === 'mohawk' || h === 'undercut') return;

    ctx.save();
    ctx.fillStyle = hc.dark;
    ctx.strokeStyle = 'rgba(0,0,0,0.62)';
    ctx.lineWidth = 1.6;

    if (h === 'long_straight' || h === 'bangs_long') {
      ctx.beginPath();
      ctx.moveTo(-rx - 7, headY - ry * 0.2);
      ctx.quadraticCurveTo(-rx - 14, headY + ry * 1.15, -rx - 4, headY + ry * 1.68);
      ctx.lineTo(rx + 4, headY + ry * 1.68);
      ctx.quadraticCurveTo(rx + 14, headY + ry * 1.15, rx + 7, headY - ry * 0.2);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'long_wavy') {
      ctx.fillStyle = hc.base;
      ctx.beginPath();
      ctx.moveTo(-rx - 6, headY - ry * 0.35);
      ctx.bezierCurveTo(-rx - 18, headY + 14, -rx - 6, headY + 46, -rx - 14, headY + ry * 1.72);
      ctx.lineTo(rx + 14, headY + ry * 1.72);
      ctx.bezierCurveTo(rx + 6, headY + 46, rx + 18, headY + 14, rx + 6, headY - ry * 0.35);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = hc.hi; ctx.lineWidth = 2.0; ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(-rx - 6, headY + 12); ctx.quadraticCurveTo(-rx - 11, headY + 42, -rx - 4, headY + 68);
      ctx.moveTo(rx + 6, headY + 12); ctx.quadraticCurveTo(rx + 11, headY + 42, rx + 4, headY + 68);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (h === 'braids') {
      for (let s = -1; s <= 1; s += 2) {
        for (let k = 0; k < 5; k++) {
          ctx.fillStyle = (k % 2 === 0) ? hc.base : hc.dark;
          ctx.beginPath();
          ctx.ellipse(s * (rx + 7), headY + 18 + k * 12, 7, 8, s * 0.12, 0, Math.PI * 2);
          ctx.fill(); ctx.stroke();
        }
        ctx.fillStyle = ap.outfitColor ? ap.outfitColor.accent : '#ef4444';
        ctx.fillRect(s * (rx + 7) - 5, headY + 72, 10, 4);
      }
    } else if (h === 'bob') {
      ctx.beginPath();
      ctx.ellipse(0, headY + 4, rx + 12, ry + 10, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    } else if (h === 'curly_afro') {
      ctx.fillStyle = hc.base;
      for (let a = 0; a < 10; a++) {
        const ang = (a / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * (rx + 5), headY - 6 + Math.sin(ang) * (ry + 3), 18, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (h === 'mullet_prl') {
      ctx.beginPath();
      ctx.moveTo(-rx - 2, headY + 8);
      ctx.lineTo(-rx - 9, headY + ry + 26);
      ctx.lineTo(rx + 9, headY + ry + 26);
      ctx.lineTo(rx + 2, headY + 8);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'ponytail') {
      ctx.beginPath();
      ctx.ellipse(rx + 12, headY + 14, 12, 28, -0.25, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    } else if (h === 'bun') {
      ctx.fillStyle = hc.base;
      ctx.beginPath();
      ctx.arc(0, headY - ry - 11, 15.5, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = hc.hi; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(-2, headY - ry - 13, 9, Math.PI * 1.1, Math.PI * 1.85); ctx.stroke();
    }
    ctx.restore();
  }

  function drawHairFront(ctx, ap, headY, rx, ry) {
    const h = ap.hair;
    const hc = ap.hairColor;
    if (h === 'bald') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.beginPath();
      ctx.ellipse(-rx * 0.32, headY - ry * 0.56, 10, 5, -0.3, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    ctx.save();
    const hg = ctx.createLinearGradient(0, headY - ry - 14, 0, headY);
    hg.addColorStop(0, hc.hi);
    hg.addColorStop(0.62, hc.base);
    hg.addColorStop(1, hc.dark);
    ctx.fillStyle = hg;
    ctx.strokeStyle = 'rgba(0,0,0,0.62)';
    ctx.lineWidth = 1.6;

    if (h === 'buzz') {
      ctx.beginPath();
      ctx.arc(0, headY - 4, rx + 1, Math.PI * 1.06, Math.PI * 1.94);
      ctx.quadraticCurveTo(0, headY - ry * 0.55, -rx, headY - 8);
      ctx.closePath(); ctx.fill();
    } else if (h === 'undercut') {
      ctx.beginPath();
      ctx.moveTo(-rx + 5, headY - ry * 0.58);
      ctx.quadraticCurveTo(-rx * 0.3, headY - ry - 16, rx * 0.85, headY - ry * 0.72);
      ctx.quadraticCurveTo(rx * 0.4, headY - ry * 0.35, -rx + 5, headY - ry * 0.58);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'mohawk') {
      ctx.beginPath();
      ctx.moveTo(-11, headY - ry + 6);
      ctx.lineTo(-14, headY - ry - 24);
      ctx.lineTo(0, headY - ry - 30);
      ctx.lineTo(14, headY - ry - 24);
      ctx.lineTo(11, headY - ry + 6);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'spiky') {
      ctx.beginPath();
      ctx.moveTo(-rx - 2, headY - 6);
      ctx.lineTo(-rx - 5, headY - ry - 6);
      ctx.lineTo(-14, headY - ry - 16);
      ctx.lineTo(-3, headY - ry - 9);
      ctx.lineTo(6, headY - ry - 19);
      ctx.lineTo(18, headY - ry - 10);
      ctx.lineTo(rx + 4, headY - ry - 5);
      ctx.lineTo(rx + 2, headY - 6);
      ctx.quadraticCurveTo(0, headY - ry * 0.45, -rx - 2, headY - 6);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'combover') {
      ctx.beginPath();
      ctx.moveTo(-rx, headY - 8);
      ctx.quadraticCurveTo(-rx + 4, headY - ry - 10, rx + 2, headY - ry * 0.5);
      ctx.quadraticCurveTo(0, headY - ry * 0.55, -rx, headY - 8);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'long_wavy') {
      ctx.beginPath();
      ctx.arc(0, headY - 6, rx + 5, Math.PI * 0.98, Math.PI * 2.02);
      ctx.quadraticCurveTo(rx * 0.35, headY - 22, 0, headY - ry * 0.72);
      ctx.quadraticCurveTo(-rx * 0.35, headY - 22, -rx - 5, headY - 8);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'bangs_long' || h === 'bob') {
      ctx.beginPath();
      ctx.arc(0, headY - 6, rx + 5, Math.PI * 0.98, Math.PI * 2.02);
      ctx.lineTo(rx + 4, headY - 12);
      ctx.quadraticCurveTo(0, headY - 18, -rx - 4, headY - 12);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (h === 'messy') {
      ctx.beginPath();
      ctx.arc(0, headY - 8, rx + 6, Math.PI * 0.95, Math.PI * 2.05);
      ctx.lineTo(rx + 2, headY - 14);
      ctx.lineTo(16, headY - 22); ctx.lineTo(6, headY - 12);
      ctx.lineTo(-6, headY - 23); ctx.lineTo(-18, headY - 12);
      ctx.lineTo(-rx - 2, headY - 16);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, headY - 7, rx + 4, Math.PI * 0.98, Math.PI * 2.02);
      ctx.quadraticCurveTo(rx * 0.35, headY - ry * 0.42, -rx - 2, headY - 10);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    if (h !== 'buzz') {
      ctx.strokeStyle = 'rgba(255,255,255,0.20)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-2, headY - 9, rx * 0.72, Math.PI * 1.18, Math.PI * 1.56);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawNose(ctx, ap, headY) {
    const n = ap.nose;
    ctx.save();
    ctx.strokeStyle = ap.skin.shade;
    ctx.fillStyle = ap.skin.shade;
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const ny = headY + 5;

    if (n === 'button') {
      ctx.beginPath(); ctx.arc(0, ny + 4, 4.2, 0.2, Math.PI - 0.2); ctx.stroke();
    } else if (n === 'long') {
      ctx.beginPath(); ctx.moveTo(-1, ny - 10); ctx.lineTo(-2, ny + 8); ctx.quadraticCurveTo(0, ny + 11, 4, ny + 7); ctx.stroke();
    } else if (n === 'hooked') {
      ctx.beginPath(); ctx.moveTo(0, ny - 10); ctx.quadraticCurveTo(7, ny, 2, ny + 9); ctx.lineTo(-4, ny + 7); ctx.stroke();
    } else if (n === 'wide') {
      ctx.beginPath(); ctx.moveTo(-7, ny + 5); ctx.quadraticCurveTo(0, ny + 10, 7, ny + 5); ctx.stroke();
      ctx.fillRect(-5, ny + 4, 2.4, 1.8); ctx.fillRect(2.6, ny + 4, 2.4, 1.8);
    } else if (n === 'bulbous') {
      ctx.globalAlpha = 0.55;
      ctx.beginPath(); ctx.arc(0, ny + 5, 6.2, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(0, ny + 5, 6.2, 0.15, Math.PI - 0.15); ctx.stroke();
    } else if (n === 'upturned') {
      ctx.beginPath(); ctx.moveTo(0, ny - 6); ctx.lineTo(3, ny + 3); ctx.quadraticCurveTo(0, ny + 6, -4, ny + 3); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(0, ny - 8); ctx.lineTo(3, ny + 6); ctx.lineTo(-3, ny + 6); ctx.stroke();
    }
    ctx.restore();
  }

  function drawEyesAndBrows(ctx, ap, headY, mood, isBlinking) {
    const ey = headY - 5;
    const ex = 14.5;

    ctx.save();
    for (let side = -1; side <= 1; side += 2) {
      const cx = side * ex;

      ctx.strokeStyle = 'rgba(71, 85, 105, 0.25)';
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(cx, ey - 1, 7.6, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();

      if (ap.eyeStyle === 'tired' || ap.eyeStyle === 'elderly') {
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.44)';
        ctx.lineWidth = 1.6;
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
        ctx.fillStyle = ap.eyeColor;
        ctx.beginPath(); ctx.arc(cx, ey + 0.3, irR, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(9, 13, 22, 0.55)'; ctx.lineWidth = 0.8; ctx.stroke();

        ctx.fillStyle = '#090d16';
        ctx.beginPath(); ctx.arc(cx, ey + 0.3, Math.min(2.1, eh * 0.44), 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(cx - 1.3, ey - 1.1, 1.3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx + 1.2, ey + 1.2, 0.65, 0, Math.PI * 2); ctx.fill();

        if (ap.eyeStyle === 'tired') {
          ctx.fillStyle = ap.skin.base;
          ctx.fillRect(cx - ew - 1, ey - eh - 1, ew * 2 + 2, eh * 0.55);
          ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(cx - ew, ey - eh * 0.45); ctx.lineTo(cx + ew, ey - eh * 0.45); ctx.stroke();
        }

        if (ap.gender === 'f') {
          ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(cx + side * (ew - 1), ey - 1);
          ctx.lineTo(cx + side * (ew + 3.4), ey - 3.4);
          ctx.stroke();
        }
      }

      ctx.strokeStyle = ap.hairColor.dark;
      ctx.lineWidth = ap.gender === 'm' ? 3.2 : 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const by = ey - 10;
      if (mood === 'angry') {
        ctx.moveTo(cx - side * 7, by + 3.5); ctx.lineTo(cx + side * 7, by - 2.5);
      } else if (mood === 'annoyed') {
        ctx.moveTo(cx - side * 7, by + 1.5); ctx.lineTo(cx + side * 7, by - 1.0);
      } else if (mood === 'confused') {
        const lift = side === 1 ? -3.5 : 1.5;
        ctx.moveTo(cx - 7, by + lift); ctx.quadraticCurveTo(cx, by + lift - 2, cx + 7, by + lift);
      } else if (mood === 'happy') {
        ctx.moveTo(cx - 7, by - 1); ctx.quadraticCurveTo(cx, by - 4.5, cx + 7, by - 1);
      } else if (mood === 'nervous') {
        ctx.moveTo(cx - side * 7, by - 2.5); ctx.lineTo(cx + side * 7, by + 2.5);
      } else {
        ctx.moveTo(cx - 7, by); ctx.quadraticCurveTo(cx, by - 2, cx + 7, by);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBeardAndMouth(ctx, ap, headY, rx, ry, mood, isTalking, time) {
    const my = headY + 21;
    const hc = ap.hairColor;

    ctx.save();
    if (ap.beard !== 'none') {
      ctx.fillStyle = hc.base;
      ctx.strokeStyle = hc.dark;
      ctx.lineWidth = 1.2;

      if (ap.beard === 'stubble') {
        ctx.fillStyle = 'rgba(24, 24, 27, 0.16)';
        ctx.beginPath(); ctx.arc(0, headY + 12, rx * 0.86, 0.15, Math.PI - 0.15); ctx.fill();
      } else if (ap.beard === 'full_beard' || ap.beard === 'long_beard') {
        const extra = ap.beard === 'long_beard' ? 18 : 4;
        ctx.beginPath();
        ctx.moveTo(-rx + 2, headY + 8);
        ctx.quadraticCurveTo(-rx + 2, headY + ry + 6 + extra, 0, headY + ry + 10 + extra);
        ctx.quadraticCurveTo(rx - 2, headY + ry + 6 + extra, rx - 2, headY + 8);
        ctx.quadraticCurveTo(0, headY + 16, -rx + 2, headY + 8);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (ap.beard === 'goatee') {
        ctx.beginPath(); ctx.ellipse(0, my + 7, 10, 8, 0, 0, Math.PI * 2); ctx.fill();
      } else if (ap.beard === 'soul_patch') {
        ctx.beginPath(); ctx.moveTo(-4, my + 3); ctx.lineTo(4, my + 3); ctx.lineTo(0, my + 10); ctx.closePath(); ctx.fill();
      }

      if (ap.beard === 'mustache_prl' || ap.beard === 'handlebar' || ap.beard === 'full_beard' || ap.beard === 'long_beard') {
        ctx.fillStyle = hc.dark;
        ctx.beginPath();
        if (ap.beard === 'handlebar') {
          ctx.moveTo(0, my - 6);
          ctx.quadraticCurveTo(-14, my - 9, -20, my - 1);
          ctx.quadraticCurveTo(-10, my - 1, 0, my - 2);
          ctx.quadraticCurveTo(10, my - 1, 20, my - 1);
          ctx.quadraticCurveTo(14, my - 9, 0, my - 6);
        } else {
          ctx.ellipse(0, my - 4, 14.5, 4.8, 0, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    }

    const talkOpen = isTalking ? (0.4 + 0.6 * Math.abs(Math.sin(time * 13))) : 0;
    ctx.strokeStyle = ap.gender === 'f' ? '#9f1239' : '#7f1d1d';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';

    if (talkOpen > 0.35) {
      ctx.fillStyle = '#450a0a';
      ctx.beginPath();
      ctx.ellipse(0, my + 1, 7.6, 2.5 + talkOpen * 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (mood === 'happy') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, my - 2, 10, 0.15, Math.PI - 0.15); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (mood === 'angry') {
      ctx.beginPath(); ctx.arc(0, my + 7, 9, Math.PI + 0.3, Math.PI * 2 - 0.3); ctx.stroke();
    } else if (mood === 'annoyed' || mood === 'nervous' || mood === 'confused') {
      ctx.beginPath(); ctx.moveTo(-8, my + 1); ctx.quadraticCurveTo(0, my - 2, 8, my + 2); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(-7.5, my); ctx.quadraticCurveTo(0, my + 3, 7.5, my); ctx.stroke();
    }
    ctx.restore();
  }

  function drawGlasses(ctx, ap, headY) {
    const g = ap.glasses;
    if (g === 'none') return;
    const ey = headY - 5;
    const ex = 14.5;

    ctx.save();
    if (g === 'aviators') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.strokeStyle = '#eab308'; ctx.lineWidth = 2.0;
      for (let s = -1; s <= 1; s += 2) {
        ctx.beginPath(); ctx.ellipse(s * ex, ey + 1, 10.5, 8.5, 0.08 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(-4, ey - 2); ctx.lineTo(4, ey - 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.38)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-ex - 5, ey - 3); ctx.lineTo(-ex + 2, ey + 4); ctx.moveTo(ex - 5, ey - 3); ctx.lineTo(ex + 2, ey + 4); ctx.stroke();
    } else if (g === 'round_gold') {
      ctx.strokeStyle = '#d97706'; ctx.lineWidth = 1.9;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.16)';
      for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.arc(s * ex, ey, 9.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-5.2, ey); ctx.lineTo(5.2, ey); ctx.stroke();
    } else if (g === 'thick_black') {
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 3.0;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.14)';
      for (let s = -1; s <= 1; s += 2) {
        ctx.beginPath(); ctx.rect(s * ex - 10, ey - 7, 20, 14); ctx.fill(); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(-4.5, ey - 1); ctx.lineTo(4.5, ey - 1); ctx.stroke();
    } else if (g === 'reading_half') {
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.8;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.22)';
      for (let s = -1; s <= 1; s += 2) {
        ctx.beginPath(); ctx.arc(s * ex, ey + 1, 9, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(-5.5, ey + 1); ctx.lineTo(5.5, ey + 1); ctx.stroke();
    } else if (g === 'cat_glasses') {
      ctx.strokeStyle = '#be123c'; ctx.lineWidth = 2.4;
      ctx.fillStyle = 'rgba(254, 242, 242, 0.14)';
      for (let s = -1; s <= 1; s += 2) {
        ctx.beginPath();
        ctx.moveTo(s * (ex - 9), ey - 4);
        ctx.lineTo(s * (ex + 11), ey - 9);
        ctx.quadraticCurveTo(s * (ex + 9), ey + 8, s * (ex - 8), ey + 5);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(-5.5, ey - 2); ctx.lineTo(5.5, ey - 2); ctx.stroke();
    }
    ctx.restore();
  }

  function drawHeadwear(ctx, ap, headY, rx, ry, time) {
    const hw = ap.headwear;
    if (hw === 'none') return;

    ctx.save();
    // Subtelny cień rzucany przez czapkę/kapelusz na górną część czoła
    if (hw !== 'headphones' && hw !== 'cat_ears' && hw !== 'cat_ears_cyber') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.beginPath();
      ctx.ellipse(0, headY - 12, rx * 0.92, 5.5, 0, 0, Math.PI);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(0,0,0,0.68)';
    ctx.lineWidth = 1.8;

    if (hw === 'cat_ears' || hw === 'cat_ears_cyber') {
      const twitch = Math.sin(time * 3.8 + (ap.hatColor.length || 1)) > 0.94 ? 0.12 : 0;
      const isCyber = hw === 'cat_ears_cyber';

      ctx.strokeStyle = isCyber ? '#1e293b' : '#27272a';
      ctx.lineWidth = isCyber ? 5.5 : 3.5;
      ctx.beginPath(); ctx.arc(0, headY - 4, rx + 2, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();

      for (let s = -1; s <= 1; s += 2) {
        ctx.save();
        ctx.translate(s * (rx * 0.56), headY - ry + 3);
        ctx.rotate(s * (0.28 + (s === 1 ? twitch : 0)));
        ctx.fillStyle = isCyber ? '#1e293b' : ap.earFurColor;
        ctx.strokeStyle = isCyber ? '#38bdf8' : 'rgba(0,0,0,0.7)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-12, 4); ctx.lineTo(0, -24); ctx.lineTo(12, 4); ctx.closePath();
        ctx.fill(); ctx.stroke();

        ctx.fillStyle = isCyber ? '#f472b6' : '#fda4af';
        ctx.beginPath();
        ctx.moveTo(-6.5, 1); ctx.lineTo(0, -16); ctx.lineTo(6.5, 1); ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      if (isCyber) {
        ctx.fillStyle = '#0f172a'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(-rx - 4, headY - 2, 7, 13, 0, 0, Math.PI * 2);
        ctx.ellipse(rx + 4, headY - 2, 7, 13, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
    } else if (hw === 'flat_cap') {
      ctx.fillStyle = ap.hatColor;
      ctx.beginPath();
      ctx.ellipse(0, headY - ry + 11, rx + 7, 15, -0.05, Math.PI * 0.96, Math.PI * 2.04);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath(); ctx.ellipse(5, headY - ry + 14, rx + 10, 6.5, 0.05, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (hw === 'baseball_cap') {
      ctx.fillStyle = ap.hatColor;
      ctx.beginPath(); ctx.arc(0, headY - 12, rx + 3, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath(); ctx.arc(0, headY - 28, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.30)';
      ctx.beginPath(); ctx.ellipse(4, headY - 13, rx + 11, 7, 0.06, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (hw === 'beanie') {
      ctx.fillStyle = ap.hatColor;
      ctx.beginPath(); ctx.arc(0, headY - 12, rx + 4, Math.PI, 0); ctx.lineTo(rx + 4, headY - 10); ctx.lineTo(-rx - 4, headY - 10); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(-rx - 4, headY - 18, (rx + 4) * 2, 8);
      ctx.strokeRect(-rx - 4, headY - 18, (rx + 4) * 2, 8);
      ctx.strokeStyle = 'rgba(0,0,0,0.24)'; ctx.lineWidth = 1;
      for (let bx = -rx + 2; bx < rx; bx += 8) {
        ctx.beginPath(); ctx.moveTo(bx, headY - 18); ctx.lineTo(bx, headY - 10); ctx.stroke();
      }
    } else if (hw === 'beret_moher') {
      ctx.fillStyle = ap.hatColor;
      ctx.beginPath(); ctx.ellipse(-4, headY - ry + 6, rx + 13, 18, -0.14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.arc(-4, headY - ry - 11, 4, 0, Math.PI * 2); ctx.fill();
    } else if (hw === 'ushanka') {
      ctx.fillStyle = '#5c4033';
      rRect(ctx, -rx - 6, headY - ry - 10, (rx + 6) * 2, 26, 6);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#8b6f5c';
      ctx.fillRect(-rx - 10, headY - 12, 12, 28);
      ctx.fillRect(rx - 2, headY - 12, 12, 28);
      ctx.strokeRect(-rx - 10, headY - 12, 12, 28);
      ctx.strokeRect(rx - 2, headY - 12, 12, 28);
    } else if (hw === 'bucket_hat') {
      ctx.fillStyle = ap.hatColor;
      ctx.beginPath(); ctx.moveTo(-rx - 2, headY - 14); ctx.lineTo(-rx + 5, headY - ry - 10); ctx.lineTo(rx - 5, headY - ry - 10); ctx.lineTo(rx + 2, headY - 14); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, headY - 14, rx + 13, 6.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (hw === 'headphones') {
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, headY - 4, rx + 4, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      ctx.fillStyle = ap.hatColor; ctx.strokeStyle = '#090d16'; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(-rx - 4, headY - 2, 7.5, 14, 0, 0, Math.PI * 2);
      ctx.ellipse(rx + 4, headY - 2, 7.5, 14, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    } else if (hw === 'bandana') {
      ctx.fillStyle = ap.hatColor;
      ctx.fillRect(-rx - 1, headY - 22, (rx + 1) * 2, 10);
      ctx.strokeRect(-rx - 1, headY - 22, (rx + 1) * 2, 10);
      ctx.beginPath(); ctx.moveTo(rx, headY - 17); ctx.lineTo(rx + 15, headY - 10); ctx.lineTo(rx + 10, headY - 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (hw === 'fedora') {
      ctx.fillStyle = '#27272a';
      ctx.beginPath(); ctx.moveTo(-rx + 2, headY - 16); ctx.lineTo(-rx + 10, headY - ry - 14); ctx.lineTo(rx - 10, headY - ry - 14); ctx.lineTo(rx - 2, headY - 16); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ap.hatColor;
      ctx.fillRect(-rx + 4, headY - 22, (rx - 4) * 2, 5);
      ctx.fillStyle = '#18181b';
      ctx.beginPath(); ctx.ellipse(0, headY - 15, rx + 16, 6.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function drawClient(ctx, client, cx, bottomY, scale = 1.0, time = 0, opts = {}) {
    if (!client || !client.appearance) return;
    const ap = client.appearance;
    const isPortrait = Boolean(opts.isPortrait);
    const mood = opts.overrideMood || client.mood || 'neutral';
    const isBlinking = !isPortrait && (client.blinkDur || 0) > 0;
    const isTalking = !isPortrait && (client.talkTimer || 0) > 0;

    const breathe = isPortrait ? 0 : Math.sin(time * 2.2 + (ap.skin.base.charCodeAt(2) || 0)) * 2.0;
    const sway = isPortrait ? 0 : Math.sin(time * 1.1) * 1.4;
    const talkNod = (!isPortrait && isTalking) ? Math.sin(time * 9.5) * 1.2 : 0;

    const sw = ap.build === 'broad' ? 74 : (ap.build === 'slim' ? 56 : 64);
    const sh = 74;

    let rx = 34;
    let ry = 42;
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
      const g = ctx.createRadialGradient(0, headY + 12, 16, 0, headY + 12, 76);
      g.addColorStop(0, 'rgba(253, 224, 71, 0.25)');
      g.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, headY + 12, 76, 0, Math.PI * 2); ctx.fill();
    }

    drawHairBack(ctx, ap, headY, rx, ry);
    drawOutfit(ctx, ap, sw, sh);

    ctx.fillStyle = ap.skin.base;
    ctx.fillRect(-13, -sh - 16, 26, 22);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.20)';
    ctx.beginPath(); ctx.ellipse(0, -sh - 5, 14, 7.5, 0, 0, Math.PI * 2); ctx.fill();

    for (let s = -1; s <= 1; s += 2) {
      ctx.fillStyle = ap.skin.ear;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(s * (rx + 1), headY + 2, 6.5, 10.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (ap.earrings) {
        ctx.fillStyle = ap.neckwear === 'silver_chain' ? '#e2e8f0' : '#fde047';
        ctx.beginPath(); ctx.arc(s * (rx + 2), headY + 12, 2.7, 0, Math.PI * 2); ctx.fill();
      }
    }

    const fg = ctx.createRadialGradient(-10, headY - 12, 5, 0, headY, Math.max(rx, ry) * 1.18);
    fg.addColorStop(0, ap.skin.hi || ap.skin.base);
    fg.addColorStop(0.58, ap.skin.base);
    fg.addColorStop(1, ap.skin.shade);
    ctx.fillStyle = fg;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.74)';
    ctx.lineWidth = 1.9;

    ctx.beginPath();
    if (ap.faceShape === 'square') {
      ctx.moveTo(-rx, headY - ry * 0.5);
      ctx.quadraticCurveTo(-rx, headY - ry, 0, headY - ry);
      ctx.quadraticCurveTo(rx, headY - ry, rx, headY - ry * 0.5);
      ctx.lineTo(rx - 2, headY + ry * 0.65);
      ctx.quadraticCurveTo(rx - 3, headY + ry, 0, headY + ry);
      ctx.quadraticCurveTo(-rx + 3, headY + ry, -rx + 2, headY + ry * 0.65);
      ctx.closePath();
    } else if (ap.faceShape === 'sharp') {
      ctx.moveTo(-rx, headY - ry * 0.3);
      ctx.quadraticCurveTo(-rx, headY - ry, 0, headY - ry);
      ctx.quadraticCurveTo(rx, headY - ry, rx, headY - ry * 0.3);
      ctx.lineTo(rx * 0.52, headY + ry * 0.72);
      ctx.quadraticCurveTo(0, headY + ry + 3, -rx * 0.52, headY + ry * 0.72);
      ctx.closePath();
    } else {
      ctx.ellipse(0, headY, rx, ry, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = ap.skin.blush;
    ctx.globalAlpha = ap.faceMark === 'blush_heavy' ? 0.44 : 0.20;
    ctx.beginPath();
    ctx.ellipse(-rx * 0.55, headY + 9, 8.5, 4.8, 0, 0, Math.PI * 2);
    ctx.ellipse(rx * 0.55, headY + 9, 8.5, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    if (ap.faceMark === 'freckles') {
      ctx.fillStyle = 'rgba(120, 53, 15, 0.38)';
      const fpts = [[-19, 8], [-14, 11], [-22, 12], [19, 8], [14, 11], [22, 12]];
      for (let i = 0; i < fpts.length; i++) ctx.fillRect(fpts[i][0], headY + fpts[i][1], 1.8, 1.8);
    } else if (ap.faceMark === 'bandaid') {
      ctx.fillStyle = '#f5d0a9'; ctx.strokeStyle = '#a16207'; ctx.lineWidth = 1;
      ctx.fillRect(-10, headY + 1, 20, 6); ctx.strokeRect(-10, headY + 1, 20, 6);
    } else if (ap.faceMark === 'scar') {
      ctx.strokeStyle = 'rgba(153, 27, 27, 0.55)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(11, headY - 14); ctx.lineTo(18, headY + 6); ctx.stroke();
    } else if (ap.faceMark === 'beauty_mark') {
      ctx.fillStyle = '#27272a'; ctx.beginPath(); ctx.arc(14, headY + 18, 1.6, 0, Math.PI * 2); ctx.fill();
    } else if (ap.faceMark === 'piercing_lip') {
      ctx.fillStyle = '#e2e8f0'; ctx.strokeStyle = '#334155'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.arc(7.5, headY + 25, 2.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (ap.faceMark === 'piercing_brow') {
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.arc(19.5, headY - 15.5, 1.6, 0, Math.PI * 2); ctx.arc(21.5, headY - 12.5, 1.6, 0, Math.PI * 2); ctx.fill();
    } else if (ap.faceMark === 'smudge') {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.34)';
      ctx.beginPath(); ctx.ellipse(-18, headY + 10, 7, 3.2, -0.35, 0, Math.PI * 2); ctx.fill();
    }

    if (ap.wrinkles > 0) {
      ctx.strokeStyle = 'rgba(120, 53, 15, 0.28)'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-14, headY - 22); ctx.quadraticCurveTo(0, headY - 24, 14, headY - 22);
      if (ap.wrinkles >= 2) {
        ctx.moveTo(-11, headY - 27); ctx.quadraticCurveTo(0, headY - 29, 11, headY - 27);
      }
      ctx.stroke();
    }

    drawEyesAndBrows(ctx, ap, headY, mood, isBlinking);
    drawNose(ctx, ap, headY);
    drawBeardAndMouth(ctx, ap, headY, rx, ry, mood, isTalking, time);
    drawGlasses(ctx, ap, headY);
    drawHairFront(ctx, ap, headY, rx, ry);
    drawHeadwear(ctx, ap, headY, rx, ry, time);

    // Rekwizyty trzymane w dłoni klienta (karta, niebieska paczka do nadania, telefon)
    if (!isPortrait && client.handState === 'holding_card') {
      const rxHand = 46;
      const ryHand = -14 + Math.sin(time * 5) * 3;
      ctx.fillStyle = ap.skin.base;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(rxHand, ryHand, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(rxHand - 18, ryHand - 18, 28, 18);
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.2;
      ctx.strokeRect(rxHand - 18, ryHand - 18, 28, 18);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(rxHand - 14, ryHand - 11, 6, 5);
    } else if (!isPortrait && client.handState === 'holding_parcel_send') {
      const bob = Math.sin(time * 3.2) * 2.2;
      ctx.fillStyle = '#1d4ed8';
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.6;
      rRect(ctx, -34, -36 + bob, 68, 42, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.fillRect(-5, -35 + bob, 10, 40);
      ctx.fillStyle = '#f8fafc';
      rRect(ctx, -20, -28 + bob, 40, 22, 2); ctx.fill();
      ctx.fillStyle = '#0c4a6e'; ctx.font = '800 7px monospace'; ctx.textAlign = 'center';
      ctx.fillText('NADANIE', 0, -14 + bob);
      // Dłonie po bokach kartonu
      ctx.fillStyle = ap.skin.base; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(-34, -14 + bob, 9, 0, Math.PI * 2); ctx.arc(34, -14 + bob, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (!isPortrait && client.handState === 'holding_phone') {
      const rxHand = 46;
      const ryHand = -22 + Math.sin(time * 3.6) * 2;
      ctx.fillStyle = '#0f172a'; ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.4;
      rRect(ctx, rxHand - 9, ryHand - 22, 18, 32, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      rRect(ctx, rxHand - 7, ryHand - 18, 14, 24, 1.5); ctx.fill();
      ctx.fillStyle = ap.skin.base; ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath(); ctx.arc(rxHand, ryHand + 6, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    ctx.restore();
  }

  function getClientIdPortrait(client) {
    if (!client) return '';
    if (client._portraitUrl) return client._portraitUrl;
    const c = document.createElement('canvas');
    const dpr = 2;
    c.width = 76 * dpr;
    c.height = 94 * dpr;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);

    const bg = g.createLinearGradient(0, 0, 0, 94);
    bg.addColorStop(0, '#dbeafe');
    bg.addColorStop(1, '#bfdbfe');
    g.fillStyle = bg;
    g.fillRect(0, 0, 76, 94);

    drawClient(g, client, 38, 112, 0.56, 0, { isPortrait: true, overrideMood: 'neutral' });
    client._portraitUrl = c.toDataURL('image/png');
    return client._portraitUrl;
  }

  function drawQueueSilhouette(ctx, client, x, bottomY, scale = 0.44, time = 0) {
    if (!client) return;
    ctx.save();
    ctx.globalAlpha = 0.84;
    drawClient(ctx, client, x, bottomY, scale, time, { overrideMood: 'neutral' });
    ctx.restore();
  }

  function tickClientAnim(client, dt) {
    if (!client) return;
    client.blinkTimer = (client.blinkTimer || 3) - dt;
    if (client.blinkTimer <= 0) {
      client.blinkDur = 0.14;
      client.blinkTimer = 2.4 + Math.random() * 3.8;
    }
    if ((client.blinkDur || 0) > 0) client.blinkDur = Math.max(0, client.blinkDur - dt);
    if ((client.talkTimer || 0) > 0) client.talkTimer = Math.max(0, client.talkTimer - dt);

    if (client.state === 'entering') {
      client.enterProgress = Math.min(1, (client.enterProgress || 0) + dt * 2.4);
      if (client.enterProgress >= 1) {
        client.state = client.orderRevealed ? 'ordering' : 'dialog';
      }
    } else if (client.state === 'leaving') {
      client.leaveProgress = Math.min(1, (client.leaveProgress || 0) + dt * 2.6);
    }

    if (client.state !== 'leaving' && client.mood !== 'happy') {
      const m = client.mistakes || 0;
      if (m >= 2) client.mood = 'angry';
      else if (m === 1) client.mood = 'annoyed';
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
