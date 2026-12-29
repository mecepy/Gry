/* ==========================================================================
   MECEPY GRY — Kiosk Mecepy (Symulator Kiosku 2D): Dane, Ekonomia i Zapis
   Plik: gra-kiosk-dane.js (v1.1 — Etap 1/5)
   Zmiany v1.1:
     - Przebudowane drzewko 13 ulepszeń (Skaner wbudowany od 1. dnia,
       Integracja Skaner->Kasa, Lampa UV Banku Mecepy, Karta Hurtownika -10%,
       Ekran dla Klienta +15% napiwków, Terminal 5G bez odmów)
     - Usunięty limit czasu na klienta — Renoma oparta na jakości, dokładności
       i Serii Bezbłędnych Obsług (Combo)
     - Obsługa Eventów Dnia i pełna zgodność z własnymi produktami z KioskProdukty
   Eksport globalny: window.KioskDane
   ========================================================================== */
(function () {
  'use strict';

  const SAVE_SIG = 'MECEPY_KIOSK_V1';
  const AUTOSAVE_KEY = 'mecepy_kiosk_autosave_v1';
  const SETTINGS_KEY = 'mecepy_kiosk_settings_v1';
  const RECORDS_KEY  = 'mecepy_kiosk_records_v1';

  const DAY_DURATION_SEC = 210; // 3 min 30 s pełnego dnia w kiosku
  const START_DATE = Object.freeze({ y: 2026, m: 12, d: 29 });

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  // =========================================================================
  // 1. FORMATOWANIE KWOT (GROSZE -> PLN) I PARSER NUMPADA
  // =========================================================================
  function formatPln(grosze) {
    const neg = grosze < 0;
    const abs = Math.round(Math.abs(Number(grosze) || 0));
    const zl = Math.floor(abs / 100);
    const gr = abs % 100;
    return `${neg ? '-' : ''}${zl},${String(gr).padStart(2, '0')} zł`;
  }

  function formatPlnShort(grosze) {
    const abs = Math.round(Math.abs(Number(grosze) || 0));
    const zl = Math.floor(abs / 100);
    const gr = abs % 100;
    return `${zl},${String(gr).padStart(2, '0')}`;
  }

  function parsePlnInputToGr(raw) {
    const clean = String(raw || '').trim().replace(',', '.').replace(/[^0-9.]/g, '');
    if (!clean) return 0;
    const parts = clean.split('.');
    const zl = parseInt(parts[0] || '0', 10) || 0;
    let gr = 0;
    if (parts.length > 1) {
      const frac = parts[1].slice(0, 2);
      gr = parseInt(frac.length === 1 ? `${frac}0` : frac, 10) || 0;
    }
    return clamp(zl * 100 + gr, 0, 999999);
  }

  // =========================================================================
  // 2. WALUTA: BANK MECEPY — 6 BANKNOTÓW (RÓD MECEPYCH) + 9 MONET + FAŁSZYWKI
  // =========================================================================
  const BANKNOTES = Object.freeze([
    {
      valueGr: 1000, label: '10 zł', short: '10',
      kingName: 'Mieszko Mecepy I',
      kingTitle: 'Założyciel Budki',
      kingStyle: { beard: 'short', crown: 'simple', hat: 'none', expr: 'calm', cape: '#5c4022', hair: '#52341c', skin: '#ecc8a0' },
      bg: '#c7b089', bgDark: '#7a5c37', accent: '#4d371d', strip: '#d4af37', serialPrefix: 'MC'
    },
    {
      valueGr: 2000, label: '20 zł', short: '20',
      kingName: 'Bolesław Mecepy Śmiały',
      kingTitle: 'Pogromca Reszty',
      kingStyle: { beard: 'mustache_big', crown: 'spiked', hat: 'none', expr: 'proud', cape: '#6b2544', hair: '#3b2416', skin: '#f0ccaa' },
      bg: '#d9b2c1', bgDark: '#87415f', accent: '#541e35', strip: '#e8b4cb', serialPrefix: 'BM'
    },
    {
      valueGr: 5000, label: '50 zł', short: '50',
      kingName: 'Kazimierz Mecepy Budowniczy',
      kingTitle: 'Mistrz Regałów',
      kingStyle: { beard: 'long', crown: 'royal', hat: 'none', expr: 'wise', cape: '#1d4478', hair: '#c5ccd6', skin: '#e8c29b' },
      bg: '#a8c3e0', bgDark: '#2f5d96', accent: '#163259', strip: '#60a5fa', serialPrefix: 'KM'
    },
    {
      valueGr: 10000, label: '100 zł', short: '100',
      kingName: 'Władysław Mecepy Groźny',
      kingTitle: 'Strażnik Utargu',
      kingStyle: { beard: 'full', crown: 'heavy', hat: 'none', expr: 'stern', cape: '#174f3b', hair: '#2e251f', skin: '#e6be96' },
      bg: '#a5d4bf', bgDark: '#267355', accent: '#103b2a', strip: '#34d399', serialPrefix: 'WM'
    },
    {
      valueGr: 20000, label: '200 zł', short: '200',
      kingName: 'Zygmunt Mecepy Bogaty',
      kingTitle: 'Pan Hurtowni',
      kingStyle: { beard: 'goatee', crown: 'gold_tall', monocle: true, expr: 'smug', cape: '#78480d', hair: '#695238', skin: '#f2cfa8' },
      bg: '#ebd498', bgDark: '#ad7a21', accent: '#5e3c09', strip: '#fde047', serialPrefix: 'ZM'
    },
    {
      valueGr: 50000, label: '500 zł', short: '500',
      kingName: 'Jan Mecepy Zwycięski',
      kingTitle: 'Król Kiosków',
      kingStyle: { beard: 'sarmatian', crown: 'imperial', hat: 'none', expr: 'heroic', cape: '#7d1527', hair: '#4a3222', skin: '#ecc49b' },
      bg: '#e6a5b0', bgDark: '#992539', accent: '#520f1b', strip: '#f43f5e', serialPrefix: 'JM'
    }
  ]);

  const COINS = Object.freeze([
    { valueGr: 500, label: '5 zł',  short: '5',   outer: '#cbd5e1', inner: '#d9a441', rim: '#64748b', r: 17 },
    { valueGr: 200, label: '2 zł',  short: '2',   outer: '#d9a441', inner: '#cbd5e1', rim: '#8a621c', r: 16 },
    { valueGr: 100, label: '1 zł',  short: '1',   outer: '#d4dce6', inner: '#e2e8f0', rim: '#64748b', r: 15.5 },
    { valueGr: 50,  label: '50 gr', short: '50g', outer: '#cfd8e3', inner: '#dde5ef', rim: '#64748b', r: 14.5 },
    { valueGr: 20,  label: '20 gr', short: '20g', outer: '#cbd5e1', inner: '#d8e0ea', rim: '#64748b', r: 13.5 },
    { valueGr: 10,  label: '10 gr', short: '10g', outer: '#c7d2df', inner: '#d4dde8', rim: '#64748b', r: 12.5 },
    { valueGr: 5,   label: '5 gr',  short: '5g',  outer: '#c9933b', inner: '#dfa94e', rim: '#784c14', r: 13.5 },
    { valueGr: 2,   label: '2 gr',  short: '2g',  outer: '#c48b35', inner: '#d89f46', rim: '#784c14', r: 12.5 },
    { valueGr: 1,   label: '1 gr',  short: '1g',  outer: '#bc822e', inner: '#cf953d', rim: '#784c14', r: 11.5 }
  ]);

  const ALL_DENOMS = Object.freeze(
    [].concat(
      BANKNOTES.slice().reverse().map((b) => Object.assign({ isNote: true }, b)),
      COINS.map((c) => Object.assign({ isNote: false }, c))
    )
  );

  const BANKNOTE_MAP = new Map(BANKNOTES.map((b) => [b.valueGr, b]));
  const COIN_MAP = new Map(COINS.map((c) => [c.valueGr, c]));

  const FAKE_DEFECTS = Object.freeze([
    {
      id: 'typo',
      label: 'Literówka w nazwie banku',
      bankTexts: ['BANK MECEPI', 'BNAK MECEPY', 'BANK MACEPY', 'BANK MECEPYCH'],
      uvNote: 'DETEKTOR UV: Nieprawidłowa nazwa emitenta w nagłówku banknotu!',
      hint: 'Sprawdź napis emitenta u góry banknotu — powinno być dokładnie „BANK MECEPY”.'
    },
    {
      id: 'portrait',
      label: 'Podrobiony portret króla',
      uvNote: 'DETEKTOR UV: Anomalia w medalionie portretu króla Rodu Mecepych!',
      hint: 'Król z Rodu Mecepych na tym banknocie ma dorysowane okulary, brak korony albo dziwną minę.'
    },
    {
      id: 'wrong_color',
      label: 'Błędny kolor nominału',
      uvNote: 'DETEKTOR UV: Pigment papieru nie zgadza się z wydrukowanym nominałem!',
      hint: 'Ten banknot ma paletę barw innego nominału niż wpisana liczba!'
    },
    {
      id: 'no_strip',
      label: 'Brak paska zabezpieczającego',
      uvNote: 'DETEKTOR UV: Brak fluorescencyjnej nitki zabezpieczającej i słaby druk numeru!',
      hint: 'Brak pionowego paska zabezpieczającego i rozmazany numer seryjny.'
    }
  ]);

  // =========================================================================
  // 3. KATALOG 36 PRODUKTÓW KIOSKU (3 STREFY · KOŃCÓWKI .99 / .49 / .29 / .75)
  // =========================================================================
  const PRODUCTS = Object.freeze([
    // --- STREFA CENTRUM: PODAJNIKI PRZY LADZIE (row 2, col 0..6) ---
    {
      id: 'gum_mint', name: 'Guma Miętowa', shortName: 'Guma Mięta', cat: 'drobne', zone: 'center',
      shelfRow: 2, shelfCol: 0, priceGr: 349, packSize: 10, packCostGr: 1900, age18: false,
      unlockUpgrade: null, shape: 'gum', col1: '#0ea5e9', col2: '#e0f2fe', col3: '#0369a1',
      aliases: ['gumę miętową', 'miętowe gumy', 'coś na oddech']
    },
    {
      id: 'gum_fruit', name: 'Guma Owocowa', shortName: 'Guma Owoc', cat: 'drobne', zone: 'center',
      shelfRow: 2, shelfCol: 1, priceGr: 349, packSize: 10, packCostGr: 1900, age18: false,
      unlockUpgrade: null, shape: 'gum', col1: '#ec4899', col2: '#fce7f3', col3: '#9d174d',
      aliases: ['gumę owocową', 'słodką gumę do żucia']
    },
    {
      id: 'bar_choco', name: 'Baton Czekoladowy', shortName: 'Baton Czek.', cat: 'slodycze', zone: 'center',
      shelfRow: 2, shelfCol: 2, priceGr: 429, packSize: 8, packCostGr: 1950, age18: false,
      unlockUpgrade: null, shape: 'bar', col1: '#7c2d12', col2: '#fde047', col3: '#451a03',
      aliases: ['batona czekoladowego', 'coś słodkiego z czekoladą']
    },
    {
      id: 'bar_nut', name: 'Baton Orzechowy', shortName: 'Baton Orzech', cat: 'slodycze', zone: 'center',
      shelfRow: 2, shelfCol: 3, priceGr: 459, packSize: 8, packCostGr: 2100, age18: false,
      unlockUpgrade: null, shape: 'bar', col1: '#b45309', col2: '#fef3c7', col3: '#78350f',
      aliases: ['batona orzechowego', 'batonika z orzechami']
    },
    {
      id: 'ticket_20', name: 'Bilet 20-min', shortName: 'Bilet 20m', cat: 'bilety', zone: 'center',
      shelfRow: 2, shelfCol: 4, priceGr: 440, packSize: 15, packCostGr: 4800, age18: false,
      unlockUpgrade: null, shape: 'ticket', col1: '#f59e0b', col2: '#fffbeb', col3: '#b45309',
      aliases: ['bilet 20-minutowy', 'krótki bilet na autobus']
    },
    {
      id: 'ticket_90', name: 'Bilet 90-min', shortName: 'Bilet 90m', cat: 'bilety', zone: 'center',
      shelfRow: 2, shelfCol: 5, priceGr: 720, packSize: 12, packCostGr: 6600, age18: false,
      unlockUpgrade: null, shape: 'ticket', col1: '#10b981', col2: '#ecfdf5', col3: '#047857',
      aliases: ['bilet 90-minutowy', 'długi bilet komunikacji']
    },
    {
      id: 'lighter', name: 'Zapalniczka', shortName: 'Zapalniczka', cat: 'drobne', zone: 'center',
      shelfRow: 2, shelfCol: 6, priceGr: 399, packSize: 10, packCostGr: 2000, age18: false,
      unlockUpgrade: null, shape: 'lighter', col1: '#ef4444', col2: '#cbd5e1', col3: '#991b1b',
      aliases: ['zapalniczkę', 'ogień']
    },

    // --- STREFA CENTRUM: GÓRNA PÓŁKA 18+ (TYTOŃ — row 0, col 0..5) ---
    {
      id: 'cig_red', name: 'Papierosy Czerwone', shortName: 'Czerwone', cat: 'tyton', zone: 'center',
      shelfRow: 0, shelfCol: 0, priceGr: 1999, packSize: 6, packCostGr: 8400, age18: true,
      unlockUpgrade: null, shape: 'cig', col1: '#dc2626', col2: '#f8fafc', col3: '#7f1d1d',
      aliases: ['czerwone papierosy', 'mocne czerwone fajki']
    },
    {
      id: 'cig_blue', name: 'Papierosy Niebieskie', shortName: 'Niebieskie', cat: 'tyton', zone: 'center',
      shelfRow: 0, shelfCol: 1, priceGr: 1949, packSize: 6, packCostGr: 8200, age18: true,
      unlockUpgrade: null, shape: 'cig', col1: '#2563eb', col2: '#f8fafc', col3: '#1e3a8a',
      aliases: ['niebieskie papierosy', 'lżejsze fajki niebieskie']
    },
    {
      id: 'cig_slim', name: 'Papierosy Slim', shortName: 'Slimy', cat: 'tyton', zone: 'center',
      shelfRow: 0, shelfCol: 2, priceGr: 2049, packSize: 6, packCostGr: 8700, age18: true,
      unlockUpgrade: 'lic_cigs_plus', shape: 'cig_slim', col1: '#db2777', col2: '#fdf2f8', col3: '#831843',
      aliases: ['cienkie papierosy slim', 'slimy']
    },
    {
      id: 'cig_green', name: 'Papierosy Zielone Klik', shortName: 'Zielone', cat: 'tyton', zone: 'center',
      shelfRow: 0, shelfCol: 3, priceGr: 2099, packSize: 6, packCostGr: 8900, age18: true,
      unlockUpgrade: 'lic_cigs_plus', shape: 'cig', col1: '#16a34a', col2: '#f0fdf4', col3: '#14532d',
      aliases: ['zielone papierosy z klikiem', 'zielone fajki']
    },
    {
      id: 'vape_mango', name: 'E-pet Mango', shortName: 'E-pet Mango', cat: 'vape', zone: 'center',
      shelfRow: 0, shelfCol: 4, priceGr: 2999, packSize: 5, packCostGr: 10200, age18: true,
      unlockUpgrade: 'lic_vape', shape: 'vape', col1: '#f59e0b', col2: '#fef08a', col3: '#92400e',
      aliases: ['jednorazówkę mango', 'e-peta mango']
    },
    {
      id: 'vape_melon', name: 'E-pet Arbuz', shortName: 'E-pet Arbuz', cat: 'vape', zone: 'center',
      shelfRow: 0, shelfCol: 5, priceGr: 2999, packSize: 5, packCostGr: 10200, age18: true,
      unlockUpgrade: 'lic_vape', shape: 'vape', col1: '#f43f5e', col2: '#4ade80', col3: '#881337',
      aliases: ['jednorazówkę arbuzową', 'e-peta arbuz']
    },

    // --- STREFA CENTRUM: DRUGA PÓŁKA GÓRNA 18+ (VAPE & LIQUIDY — row 1, col 0..3) ---
    {
      id: 'vape_mint', name: 'E-pet Mięta', shortName: 'E-pet Mięta', cat: 'vape', zone: 'center',
      shelfRow: 1, shelfCol: 0, priceGr: 2899, packSize: 5, packCostGr: 9800, age18: true,
      unlockUpgrade: 'lic_vape', shape: 'vape', col1: '#06b6d4', col2: '#cffafe', col3: '#155e75',
      aliases: ['e-peta miętowego', 'chłodną jednorazówkę']
    },
    {
      id: 'liq_berry', name: 'Liquid Jagoda', shortName: 'Liq. Jagoda', cat: 'vape', zone: 'center',
      shelfRow: 1, shelfCol: 1, priceGr: 1849, packSize: 6, packCostGr: 7200, age18: true,
      unlockUpgrade: 'lic_vape', shape: 'liquid', col1: '#7c3aed', col2: '#ede9fe', col3: '#4c1d95',
      aliases: ['liquid jagodowy', 'olejek jagoda do e-peta']
    },
    {
      id: 'liq_tobacco', name: 'Liquid Tytoń', shortName: 'Liq. Tytoń', cat: 'vape', zone: 'center',
      shelfRow: 1, shelfCol: 2, priceGr: 1799, packSize: 6, packCostGr: 7000, age18: true,
      unlockUpgrade: 'lic_vape', shape: 'liquid', col1: '#92400e', col2: '#fef3c7', col3: '#451a03',
      aliases: ['liquid tytoniowy', 'klasyczny liquid']
    },
    {
      id: 'liq_cola', name: 'Liquid Cola', shortName: 'Liq. Cola', cat: 'vape', zone: 'center',
      shelfRow: 1, shelfCol: 3, priceGr: 1899, packSize: 6, packCostGr: 7400, age18: true,
      unlockUpgrade: 'lic_vape', shape: 'liquid', col1: '#b91c1c', col2: '#fde68a', col3: '#450a0a',
      aliases: ['liquid o smaku coli', 'olejek cola']
    },

    // --- STREFA PRAWA: LODÓWKA — MAŁPKI 18+ (row 0, col 0..3) ---
    {
      id: 'malpka_pure', name: 'Małpka Czysta 100ml', shortName: 'Czysta', cat: 'alkohol', zone: 'right',
      shelfRow: 0, shelfCol: 0, priceGr: 949, packSize: 6, packCostGr: 3800, age18: true,
      unlockUpgrade: null, shape: 'malpka', col1: '#e2e8f0', col2: '#38bdf8', col3: '#475569',
      aliases: ['czystą małpkę', 'setkę czystej']
    },
    {
      id: 'malpka_lemon', name: 'Małpka Cytrynówka', shortName: 'Cytryna', cat: 'alkohol', zone: 'right',
      shelfRow: 0, shelfCol: 1, priceGr: 999, packSize: 6, packCostGr: 4000, age18: true,
      unlockUpgrade: null, shape: 'malpka', col1: '#fef08a', col2: '#eab308', col3: '#854d0e',
      aliases: ['małpkę cytrynową', 'setkę cytrynówki']
    },
    {
      id: 'malpka_cherry', name: 'Małpka Wiśniówka', shortName: 'Wiśnia', cat: 'alkohol', zone: 'right',
      shelfRow: 0, shelfCol: 2, priceGr: 1049, packSize: 6, packCostGr: 4200, age18: true,
      unlockUpgrade: 'lic_alcohol_plus', shape: 'malpka', col1: '#be123c', col2: '#fda4af', col3: '#4c0519',
      aliases: ['wiśniową małpkę', 'setkę wiśniówki']
    },
    {
      id: 'malpka_nut', name: 'Małpka Orzechówka', shortName: 'Orzech', cat: 'alkohol', zone: 'right',
      shelfRow: 0, shelfCol: 3, priceGr: 1099, packSize: 6, packCostGr: 4400, age18: true,
      unlockUpgrade: 'lic_alcohol_plus', shape: 'malpka', col1: '#92400e', col2: '#fdba74', col3: '#451a03',
      aliases: ['małpkę orzechową', 'setkę orzechówki']
    },

    // --- STREFA PRAWA: LODÓWKA — ENERGETYKI 18+ I NAPOJE (row 1, col 0..3) ---
    {
      id: 'energy_classic', name: 'Energetyk Klasyk', shortName: 'Energ. Klas.', cat: 'napoje', zone: 'right',
      shelfRow: 1, shelfCol: 0, priceGr: 649, packSize: 8, packCostGr: 3100, age18: true,
      unlockUpgrade: 'lic_alcohol_plus', shape: 'can', col1: '#18181b', col2: '#22c55e', col3: '#14532d',
      aliases: ['klasycznego energetyka', 'zieloną puszkę energii']
    },
    {
      id: 'energy_zero', name: 'Energetyk Zero', shortName: 'Energ. Zero', cat: 'napoje', zone: 'right',
      shelfRow: 1, shelfCol: 1, priceGr: 679, packSize: 8, packCostGr: 3250, age18: true,
      unlockUpgrade: 'lic_alcohol_plus', shape: 'can', col1: '#f8fafc', col2: '#38bdf8', col3: '#0369a1',
      aliases: ['energetyka bez cukru', 'białego energetyka zero']
    },
    {
      id: 'drink_cola', name: 'Cola Puszka', shortName: 'Cola', cat: 'napoje', zone: 'right',
      shelfRow: 1, shelfCol: 2, priceGr: 529, packSize: 8, packCostGr: 2500, age18: false,
      unlockUpgrade: null, shape: 'can', col1: '#dc2626', col2: '#ffffff', col3: '#7f1d1d',
      aliases: ['zimną colę z lodówki', 'puszkę coli']
    },
    {
      id: 'drink_water', name: 'Woda Mineralna', shortName: 'Woda', cat: 'napoje', zone: 'right',
      shelfRow: 1, shelfCol: 3, priceGr: 329, packSize: 10, packCostGr: 1700, age18: false,
      unlockUpgrade: null, shape: 'bottle', col1: '#38bdf8', col2: '#e0f2fe', col3: '#0284c7',
      aliases: ['wodę mineralną', 'butelkę wody']
    },

    // --- STREFA PRAWA: DÓŁ LODÓWKI I BLAT Z EKSPRESEM (row 2, col 0..2) ---
    {
      id: 'drink_juice', name: 'Sok Pomarańczowy', shortName: 'Sok Pom.', cat: 'napoje', zone: 'right',
      shelfRow: 2, shelfCol: 0, priceGr: 579, packSize: 6, packCostGr: 2100, age18: false,
      unlockUpgrade: 'lic_alcohol_plus', shape: 'bottle', col1: '#f97316', col2: '#fef08a', col3: '#9a3412',
      aliases: ['sok pomarańczowy', 'coś owocowego do picia']
    },
    {
      id: 'coffee_black', name: 'Kawa Czarna', shortName: 'Kawa Cz.', cat: 'kawa', zone: 'right',
      shelfRow: 2, shelfCol: 1, priceGr: 899, packSize: 10, packCostGr: 3500, age18: false,
      unlockUpgrade: 'eq_coffee', shape: 'coffee', col1: '#292524', col2: '#e7e5e4', col3: '#78350f',
      aliases: ['czarną kawę z ekspresu', 'gorącą małą czarną']
    },
    {
      id: 'coffee_latte', name: 'Kawa Latte', shortName: 'Latte', cat: 'kawa', zone: 'right',
      shelfRow: 2, shelfCol: 2, priceGr: 1099, packSize: 10, packCostGr: 4500, age18: false,
      unlockUpgrade: 'eq_coffee', shape: 'coffee', col1: '#d6a26d', col2: '#fffbeb', col3: '#78350f',
      aliases: ['kawę latte z mlekiem', 'mleczną kawę na wynos']
    },

    // --- STREFA LEWA: PRASA, ZDRAPKI 18+ I DROBIAZGI (row 0..2) ---
    {
      id: 'news_daily', name: 'Dziennik Poranny', shortName: 'Dziennik', cat: 'prasa', zone: 'left',
      shelfRow: 0, shelfCol: 0, priceGr: 499, packSize: 8, packCostGr: 2400, age18: false,
      unlockUpgrade: null, shape: 'newspaper', col1: '#cbd5e1', col2: '#1e293b', col3: '#dc2626',
      aliases: ['dzisiejszą gazetę', 'dziennik poranny']
    },
    {
      id: 'crossword', name: 'Krzyżówki Panoramiczne', shortName: 'Krzyżówki', cat: 'prasa', zone: 'left',
      shelfRow: 0, shelfCol: 1, priceGr: 650, packSize: 8, packCostGr: 3100, age18: false,
      unlockUpgrade: null, shape: 'magazine', col1: '#eab308', col2: '#fef9c3', col3: '#854d0e',
      aliases: ['krzyżówki panoramiczne', 'zeszyt z krzyżówkami']
    },
    {
      id: 'magazine', name: 'Magazyn Moto & Retro', shortName: 'Magazyn', cat: 'prasa', zone: 'left',
      shelfRow: 0, shelfCol: 2, priceGr: 1299, packSize: 6, packCostGr: 5000, age18: false,
      unlockUpgrade: 'lic_press_scratch', shape: 'magazine', col1: '#2563eb', col2: '#fde047', col3: '#1e3a8a',
      aliases: ['kolorowy magazyn', 'gazetę o autach']
    },
    {
      id: 'scratch_5', name: 'Zdrapka „Szczęśliwy Los”', shortName: 'Zdrapka 5', cat: 'zdrapki', zone: 'left',
      shelfRow: 1, shelfCol: 0, priceGr: 500, packSize: 12, packCostGr: 4200, age18: true,
      unlockUpgrade: 'lic_press_scratch', shape: 'scratch', col1: '#16a34a', col2: '#fde047', col3: '#14532d',
      aliases: ['zdrapkę za piątkę', 'zieloną zdrapkę']
    },
    {
      id: 'scratch_10', name: 'Zdrapka „Złoty Mecepy”', shortName: 'Zdrapka 10', cat: 'zdrapki', zone: 'left',
      shelfRow: 1, shelfCol: 1, priceGr: 1000, packSize: 10, packCostGr: 7200, age18: true,
      unlockUpgrade: 'lic_press_scratch', shape: 'scratch', col1: '#d97706', col2: '#fef08a', col3: '#78350f',
      aliases: ['złotą zdrapkę za dychę', 'drogą zdrapkę']
    },
    {
      id: 'batteries', name: 'Baterie AA (4 szt.)', shortName: 'Baterie AA', cat: 'drobne', zone: 'left',
      shelfRow: 2, shelfCol: 0, priceGr: 1149, packSize: 6, packCostGr: 4200, age18: false,
      unlockUpgrade: 'lic_press_scratch', shape: 'batteries', col1: '#eab308', col2: '#18181b', col3: '#b45309',
      aliases: ['paluszki AA', 'baterie do pilota']
    },
    {
      id: 'pen', name: 'Długopis Niebieski', shortName: 'Długopis', cat: 'drobne', zone: 'left',
      shelfRow: 2, shelfCol: 1, priceGr: 279, packSize: 12, packCostGr: 1600, age18: false,
      unlockUpgrade: 'lic_press_scratch', shape: 'pen', col1: '#2563eb', col2: '#e2e8f0', col3: '#1e3a8a',
      aliases: ['zwykły długopis', 'coś do pisania']
    },
    {
      id: 'tissues', name: 'Chusteczki Higieniczne', shortName: 'Chusteczki', cat: 'drobne', zone: 'left',
      shelfRow: 2, shelfCol: 2, priceGr: 219, packSize: 12, packCostGr: 1300, age18: false,
      unlockUpgrade: null, shape: 'tissues', col1: '#38bdf8', col2: '#ffffff', col3: '#0284c7',
      aliases: ['paczkę chusteczek', 'chusteczki do nosa']
    }
  ]);

  const PRODUCT_MAP = new Map(PRODUCTS.map((p) => [p.id, p]));

  // =========================================================================
  // 4. PRZEBUDOWANE DRZEWKO 13 ULEPSZEŃ (POD SKANER OD 1. DNIA I BRAK TIMERA)
  // =========================================================================
  const UPGRADES = Object.freeze([
    // --- LICENCJE TOWAROWE ---
    {
      id: 'lic_cigs_plus', cat: 'towar', name: 'Rozszerzony Tytoń (18+)',
      costGr: 14000, icon: 'box',
      desc: 'Odblokowuje Papierosy Slim (20,49 zł) i Zielone Klik (20,99 zł) na górnej półce nad okienkiem.'
    },
    {
      id: 'lic_alcohol_plus', cat: 'towar', name: 'Smakowe Małpki i Energetyki',
      costGr: 18500, icon: 'fridge',
      desc: 'Dodaje Wiśniówkę, Orzechówkę, Energetyk Klasyk/Zero (18+) oraz Sok Pomarańczowy do lodówki.'
    },
    {
      id: 'lic_press_scratch', cat: 'towar', name: 'Zdrapki (18+) i Pełna Prasa',
      costGr: 16000, icon: 'news',
      desc: 'Odblokowuje 2 rodzaje Zdrapek (z wygranymi do wypłaty!), Magazyn Moto, Baterie AA i Długopisy.'
    },
    {
      id: 'lic_vape', cat: 'towar', name: 'Strefa Vape (E-pety i Liquidy)',
      costGr: 28000, icon: 'spark',
      desc: 'Najbardziej dochodowy towar 18+: 3 smaki E-petów (29,99 zł) i 3 Liquidy na górnej półce!'
    },
    {
      id: 'eq_coffee', cat: 'towar', name: 'Ekspres do Kawy na Wynos',
      costGr: 34000, icon: 'coffee',
      desc: 'Stawia ekspres po prawej stronie — Kawa Czarna (8,99 zł) i Latte (10,99 zł) z wysoką marżą.'
    },

    // --- SPRZĘT KASOWY (PRZEBUDOWANY POD v1.1) ---
    {
      id: 'eq_pricelist', cat: 'sprzet', name: 'Ekran dla Klienta + Paragon',
      costGr: 9500, icon: 'list',
      desc: 'Rozpisuje ceny każdego zeskanowanego towaru przy kasie i zwiększa napiwki o +15% za bezbłędną obsługę.'
    },
    {
      id: 'eq_fast_restock', cat: 'sprzet', name: 'Karta Hurtownika (-10%) + Wykładanie',
      costGr: 13500, icon: 'truck',
      desc: 'Daje stałe -10% rabatu w Hurtowni oraz rozkłada cały karton towaru jednym kliknięciem.'
    },
    {
      id: 'eq_change_helper', cat: 'sprzet', name: 'Kalkulator Reszty LCD',
      costGr: 14500, icon: 'calc',
      desc: 'Wyświetlacz kasy dokładnie wylicza wymaganą resztę do wydania w złotówkach i groszach.'
    },
    {
      id: 'eq_fast_terminal', cat: 'sprzet', name: 'Terminal 5G Bez Odmów',
      costGr: 17500, icon: 'card',
      desc: 'Autoryzacja karty trwa 2× krócej, całkowicie usuwa losowe odrzucenia karty i dodaje przycisk skrótu.'
    },
    {
      id: 'eq_uv_lamp', cat: 'sprzet', name: 'Lampa UV Banku Mecepy',
      costGr: 19000, icon: 'spark',
      desc: 'W Lupie banknotu uruchamia skaner UV wskazujący wady fałszywek oraz daje +1 ekstra Renomy za każdą wykrytą podróbkę.'
    },
    {
      id: 'eq_scanner', cat: 'sprzet', name: 'Integracja Skaner → Kasa',
      costGr: 24000, icon: 'scan',
      desc: 'Łączy wbudowany skaner z kasą i terminalem: jeden klik (lub klawisz Spacja) automatycznie przepisuje sumę!'
    },

    // --- WYSTRÓJ I USŁUGI ---
    {
      id: 'eq_led_sign', cat: 'wystroj', name: 'Szyld LED „KIOSK MECEPY”',
      costGr: 24000, icon: 'neon',
      desc: 'Rozświetla witrynę po zmroku, zwiększa napływ zamożnych klientów (Poz. 3–4) i podnosi napiwki o +20%.'
    },
    {
      id: 'eq_parcels_pro', cat: 'wystroj', name: 'Regał Paczek PRO',
      costGr: 16500, icon: 'parcel',
      desc: 'Więcej klientów odbierających Paczki w Kiosku i wyższa prowizja (6,50 zł zamiast 3,50 zł za paczkę).'
    }
  ]);

  const UPGRADE_MAP = new Map(UPGRADES.map((u) => [u.id, u]));

  // =========================================================================
  // 5. DYNAMICZNA RENOMA (0–100) + SERIE BEZBŁĘDNYCH OBSŁUG (BEZ TIMERA)
  // =========================================================================
  const REPUTATION_TIERS = Object.freeze([
    { id: 'bad',   min: 0,  max: 24,  label: 'Podejrzana buda', color: '#ef4444', spawnMin: 7.0, spawnMax: 10.5, tipMult: 0.40, richChance: 0.04 },
    { id: 'mid',   min: 25, max: 44,  label: 'Średnia opinia',  color: '#f59e0b', spawnMin: 4.4, spawnMax: 6.4,  tipMult: 0.75, richChance: 0.14 },
    { id: 'good',  min: 45, max: 74,  label: 'Solidny kiosk',   color: '#22c55e', spawnMin: 2.3, spawnMax: 3.8,  tipMult: 1.00, richChance: 0.28 },
    { id: 'elite', min: 75, max: 100, label: 'Kultowy kiosk',   color: '#38bdf8', spawnMin: 0.9, spawnMax: 2.0,  tipMult: 1.45, richChance: 0.50 }
  ]);

  function getReputationTier(rep) {
    const r = clamp(Math.round(Number(rep) || 0), 0, 100);
    for (let i = 0; i < REPUTATION_TIERS.length; i++) {
      if (r >= REPUTATION_TIERS[i].min && r <= REPUTATION_TIERS[i].max) return REPUTATION_TIERS[i];
    }
    return REPUTATION_TIERS[2];
  }

  function getStreakBonusInfo(streak) {
    const s = Math.max(0, Math.floor(Number(streak) || 0));
    const tipBoostPct = Math.min(40, s * 10); // +10% za każdą czystą obsługę, maks. +40%
    return {
      streak: s,
      tipMult: 1 + tipBoostPct / 100,
      tipBoostPct
    };
  }

  /**
   * Ocenia kwotę nabitą na kasie lub terminalu (bez limitu czasu):
   *  - dokładnie / mniej -> zaakceptowane, +1 Renomy
   *  - lekko za dużo (<= 15% i <= 3,00 zł) -> klient płaci, ale Renoma spada (-4..-8) i zeruje Serię
   *  - za dużo (> 15% lub > 3,00 zł) -> klient odrzuca rachunek (-5 Renomy, zeruje Serię), poprawiasz kwotę
   */
  function evaluateChargedPrice(actualGr, chargedGr, isMinorBonus = false) {
    const targetGr = isMinorBonus ? Math.round(actualGr * 1.35) : actualGr;
    const diff = chargedGr - targetGr;

    if (chargedGr <= 0) {
      return { status: 'invalid', accepted: false, repDelta: 0, breaksStreak: false, remark: 'Najpierw nabij kwotę ze skanera na kasę!' };
    }
    if (diff === 0) {
      return { status: 'exact', accepted: true, repDelta: 1, breaksStreak: false, remark: 'Wszystko się zgadza co do grosza.' };
    }
    if (diff < 0) {
      return { status: 'under', accepted: true, repDelta: 1, breaksStreak: false, remark: 'O, jaka miła promocja! Biorę!' };
    }

    const maxSlightOver = Math.min(300, Math.max(150, Math.round(targetGr * 0.15)));
    if (diff <= maxSlightOver) {
      const repPen = diff <= 100 ? -4 : (diff <= 200 ? -6 : -8);
      return {
        status: 'slight_over',
        accepted: true,
        repDelta: repPen,
        breaksStreak: true,
        remark: diff <= 100 ? 'Drogo tu ostatnio...' : 'Chyba pan zaokrąglił w górę...'
      };
    }

    return {
      status: 'rejected',
      accepted: false,
      repDelta: -5,
      breaksStreak: true,
      remark: `Że ile?! Na skanerze jest ${formatPln(targetGr)}, nie ${formatPln(chargedGr)}!`
    };
  }

  function evaluateChange(expectedChangeGr, givenChangeGr, clientStrict = false) {
    const diff = givenChangeGr - expectedChangeGr;
    if (diff === 0) {
      return { ok: true, status: 'exact', repDelta: 1, breaksStreak: false, remark: 'Dzięki, co do grosza!' };
    }
    if (diff > 0) {
      return { ok: true, status: 'overpaid', repDelta: 1, breaksStreak: false, lossGr: diff, remark: 'O, reszty aż za dużo, dzięki!' };
    }
    const shortBy = -diff;
    if (!clientStrict && shortBy <= 2) {
      return { ok: true, status: 'grosik_ok', repDelta: 0, breaksStreak: false, remark: 'A, grosika mogę darować!' };
    }
    if (shortBy <= 100) {
      return { ok: false, status: 'short_retry', repDelta: -3, breaksStreak: true, remark: `Brakuje jeszcze ${formatPln(shortBy)} reszty!` };
    }
    return { ok: false, status: 'short_angry', repDelta: -6, breaksStreak: true, remark: `Panie! Gdzie moje ${formatPln(shortBy)} reszty?!` };
  }

  function advanceDate(dateObj, addDays = 1) {
    const dt = new Date(dateObj.y, dateObj.m - 1, dateObj.d);
    dt.setDate(dt.getDate() + addDays);
    return { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() };
  }

  function formatDatePl(dateObj) {
    return `${String(dateObj.d).padStart(2, '0')}.${String(dateObj.m).padStart(2, '0')}.${dateObj.y}`;
  }

  function isBirthDateAdult(dob, currentDate) {
    if (!dob || !currentDate) return true;
    const ageY = currentDate.y - dob.y;
    if (ageY > 18) return true;
    if (ageY < 18) return false;
    if (currentDate.m > dob.m) return true;
    if (currentDate.m < dob.m) return false;
    return currentDate.d >= dob.d;
  }

  // =========================================================================
  // 6. USTAWIENIA, REKORDY, TWORZENIE SESJI, HURTOWNIA I ZAPIS
  // =========================================================================
  const DEFAULT_SETTINGS = Object.freeze({
    radioEnabled: true,
    radioStation: 0,
    masterVolume: 0.72,
    edgePanning: true,
    showPriceTags: true,
    graphicsQuality: 'ultra'
  });

  function loadSettings() {
    try {
      const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      const m = Object.assign({}, DEFAULT_SETTINGS, raw && typeof raw === 'object' ? raw : {});
      m.masterVolume = clamp(Number(m.masterVolume) || 0.72, 0, 1);
      m.radioEnabled = m.radioEnabled !== false;
      m.edgePanning = m.edgePanning !== false;
      m.showPriceTags = m.showPriceTags !== false;
      m.graphicsQuality = (m.graphicsQuality === 'medium' || m.graphicsQuality === 'low') ? m.graphicsQuality : 'ultra';
      return m;
    } catch (_e) {
      return Object.assign({}, DEFAULT_SETTINGS);
    }
  }

  function saveSettings(patch) {
    const next = Object.assign(loadSettings(), patch || {});
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch (_e) {}
    return next;
  }

  function loadRecords() {
    try {
      const raw = JSON.parse(localStorage.getItem(RECORDS_KEY) || '{}');
      return {
        bestDay: Math.max(1, Number(raw.bestDay) || 1),
        bestMoneyGr: Math.max(0, Number(raw.bestMoneyGr) || 0),
        bestStreak: Math.max(0, Number(raw.bestStreak) || 0),
        totalServed: Math.max(0, Number(raw.totalServed) || 0),
        totalFakesCaught: Math.max(0, Number(raw.totalFakesCaught) || 0),
        totalMinorsStopped: Math.max(0, Number(raw.totalMinorsStopped) || 0)
      };
    } catch (_e) {
      return { bestDay: 1, bestMoneyGr: 0, bestStreak: 0, totalServed: 0, totalFakesCaught: 0, totalMinorsStopped: 0 };
    }
  }

  function saveRecords(rec) {
    try { localStorage.setItem(RECORDS_KEY, JSON.stringify(rec)); } catch (_e) {}
  }

  function findProductDef(prodId) {
    if (window.KioskProdukty && typeof window.KioskProdukty.getProductById === 'function') {
      const p = window.KioskProdukty.getProductById(prodId);
      if (p) return p;
    }
    return PRODUCT_MAP.get(prodId) || null;
  }

  function hasUpgrade(session, upgId) {
    if (!upgId) return true;
    return Array.isArray(session.upgrades) && session.upgrades.indexOf(upgId) >= 0;
  }

  function isProductUnlocked(session, prodId) {
    const p = findProductDef(prodId);
    if (!p) return false;
    return hasUpgrade(session, p.unlockUpgrade);
  }

  function getWholesalePackCostGr(session, prodOrId) {
    const p = typeof prodOrId === 'string' ? findProductDef(prodOrId) : prodOrId;
    if (!p) return 0;
    const mult = hasUpgrade(session, 'eq_fast_restock') ? 0.90 : 1.0;
    return Math.round(p.packCostGr * mult);
  }

  function createEmptyDayStats() {
    return {
      served: 0,
      perfectServed: 0,
      dismissedNoStock: 0,
      revenueGr: 0,
      tipsGr: 0,
      wholesaleSpentGr: 0,
      finesGr: 0,
      parcelFeesGr: 0,
      scratchPayoutsGr: 0,
      overchargeCount: 0,
      fakesCaught: 0,
      fakesMissed: 0,
      minorsStopped: 0,
      minorsServed: 0
    };
  }

  function createSession() {
    const stock = {};
    const allProds = (window.KioskProdukty && typeof window.KioskProdukty.getAllProducts === 'function')
      ? window.KioskProdukty.getAllProducts()
      : PRODUCTS;
    allProds.forEach((p) => {
      stock[p.id] = p.unlockUpgrade === null ? Math.min(8, p.packSize) : 0;
    });

    return {
      version: 2,
      day: 1,
      date: Object.assign({}, START_DATE),
      dayEvent: 'normal',
      phase: 'open',
      dayTimeSec: 0,
      dayDurationSec: DAY_DURATION_SEC,
      moneyGr: 16500,
      reputation: 52,
      streak: 0,
      bestStreak: 0,
      cleanWindowBonusTick: 0,
      windowDirt: 0.08,
      shutterJammed: false,
      weather: 'clear',
      upgrades: [],
      stock,
      deliveries: [],
      parcels: [],
      nextDeliveryId: 1,
      nextParcelId: 1,
      _seenSpecialToday: [],
      dayStats: createEmptyDayStats(),
      totalStats: {
        served: 0,
        revenueGr: 0,
        fakesCaught: 0,
        minorsStopped: 0,
        parcelsGiven: 0
      }
    };
  }

  function buyUpgrade(session, upgId) {
    const u = UPGRADE_MAP.get(upgId);
    if (!u) return { ok: false, reason: 'Nieznane ulepszenie.' };
    if (hasUpgrade(session, upgId)) return { ok: false, reason: 'To ulepszenie jest już kupione.' };
    if (session.moneyGr < u.costGr) return { ok: false, reason: `Brakuje ${formatPln(u.costGr - session.moneyGr)}.` };

    session.moneyGr -= u.costGr;
    session.upgrades.push(upgId);

    const allProds = (window.KioskProdukty && typeof window.KioskProdukty.getAllProducts === 'function')
      ? window.KioskProdukty.getAllProducts()
      : PRODUCTS;
    allProds.forEach((p) => {
      if (p.unlockUpgrade === upgId) {
        session.stock[p.id] = (session.stock[p.id] || 0) + 4;
      }
    });

    return { ok: true, upgrade: u };
  }

  function orderWholesalePack(session, prodId) {
    const p = findProductDef(prodId);
    if (!p) return { ok: false, reason: 'Nieznany produkt.' };
    if (!isProductUnlocked(session, prodId)) return { ok: false, reason: 'Najpierw odblokuj odpowiednią licencję/półkę.' };
    if (session.deliveries.length >= 6) return { ok: false, reason: 'Pod ladą nie zmieści się więcej kartonów (maks. 6) — najpierw je rozpakuj!' };

    const finalCostGr = getWholesalePackCostGr(session, p);
    if (session.moneyGr < finalCostGr) return { ok: false, reason: `Za mało gotówki (potrzeba ${formatPln(finalCostGr)}).` };

    session.moneyGr -= finalCostGr;
    session.dayStats.wholesaleSpentGr += finalCostGr;
    const box = { id: `box_${session.nextDeliveryId++}`, prodId: p.id, count: p.packSize };
    session.deliveries.push(box);
    return { ok: true, box, product: p, costGr: finalCostGr };
  }

  function unpackDeliveryBox(session, boxId, amount = 1) {
    const idx = session.deliveries.findIndex((b) => b.id === boxId);
    if (idx < 0) return { ok: false };
    const box = session.deliveries[idx];
    const take = Math.min(box.count, Math.max(1, amount));
    session.stock[box.prodId] = (session.stock[box.prodId] || 0) + take;
    box.count -= take;
    const finished = box.count <= 0;
    if (finished) session.deliveries.splice(idx, 1);
    return { ok: true, prodId: box.prodId, added: take, finished };
  }

  function startNextDay(session) {
    const rec = loadRecords();
    rec.bestDay = Math.max(rec.bestDay, session.day);
    rec.bestMoneyGr = Math.max(rec.bestMoneyGr, session.moneyGr);
    rec.bestStreak = Math.max(rec.bestStreak || 0, session.bestStreak || 0, session.streak || 0);
    rec.totalServed += session.dayStats.served;
    rec.totalFakesCaught += session.dayStats.fakesCaught;
    rec.totalMinorsStopped += session.dayStats.minorsStopped;
    saveRecords(rec);

    const rentGr = 2200 + session.upgrades.length * 450;
    session.moneyGr = Math.max(0, session.moneyGr - rentGr);

    session.day += 1;
    session.date = advanceDate(session.date, 1);
    session.phase = 'open';
    session.dayTimeSec = 0;
    session._seenSpecialToday = [];
    session.dayStats = createEmptyDayStats();

    // Losowanie Eventu Dnia
    const pickedEvt = (window.KioskKlienci && typeof window.KioskKlienci.pickDayEvent === 'function')
      ? window.KioskKlienci.pickDayEvent(session.day)
      : { id: 'normal' };
    session.dayEvent = pickedEvt.id || 'normal';

    // Pogoda i zabrudzenie szyby
    const r = Math.random();
    session.weather = r < 0.28 ? 'rain' : (r < 0.62 ? 'cloudy' : 'clear');
    session.windowDirt = clamp((session.windowDirt || 0) + (session.weather === 'rain' ? 0.24 : 0.14), 0, 1);
    session.shutterJammed = session.day >= 2 && Math.random() < 0.25;

    // Paczki w Kiosku od 2. dnia
    session.parcels = [];
    if (session.day >= 2) {
      const pCount = hasUpgrade(session, 'eq_parcels_pro') ? 4 : 2;
      const pColors = ['#b5835a', '#9c6f44', '#c6996c', '#8a613b'];
      for (let i = 0; i < pCount; i++) {
        const code = String(Math.floor(1000 + Math.random() * 9000));
        session.parcels.push({
          id: `prc_${session.nextParcelId++}`,
          code,
          color: pColors[i % pColors.length],
          pickedUp: false
        });
      }
    }

    saveAutosave(session);
    return { rentGr, dayEvent: session.dayEvent };
  }

  function serializeSession(session) {
    return {
      signature: SAVE_SIG,
      savedAt: new Date().toISOString(),
      day: session.day,
      date: session.date,
      dayEvent: session.dayEvent || 'normal',
      moneyGr: session.moneyGr,
      reputation: session.reputation,
      streak: session.streak || 0,
      bestStreak: session.bestStreak || 0,
      windowDirt: session.windowDirt,
      weather: session.weather,
      upgrades: session.upgrades.slice(),
      stock: Object.assign({}, session.stock),
      deliveries: session.deliveries.slice(),
      parcels: session.parcels.slice(),
      nextDeliveryId: session.nextDeliveryId,
      nextParcelId: session.nextParcelId,
      totalStats: Object.assign({}, session.totalStats)
    };
  }

  function deserializeSession(raw) {
    if (!raw || raw.signature !== SAVE_SIG) {
      return { ok: false, reason: 'Nieprawidłowy plik zapisu Kiosku Mecepy.' };
    }
    const base = createSession();
    base.day = Math.max(1, Number(raw.day) || 1);
    base.date = raw.date && raw.date.y ? Object.assign({}, raw.date) : Object.assign({}, START_DATE);
    base.dayEvent = raw.dayEvent || 'normal';
    base.moneyGr = Math.max(0, Number(raw.moneyGr) || 0);
    base.reputation = clamp(Number(raw.reputation) || 50, 0, 100);
    base.streak = Math.max(0, Number(raw.streak) || 0);
    base.bestStreak = Math.max(base.streak, Number(raw.bestStreak) || 0);
    base.windowDirt = clamp(Number(raw.windowDirt) || 0, 0, 1);
    base.weather = raw.weather || 'clear';
    base.upgrades = Array.isArray(raw.upgrades) ? raw.upgrades.slice() : [];
    base.stock = Object.assign(base.stock, raw.stock || {});
    base.deliveries = Array.isArray(raw.deliveries) ? raw.deliveries.slice() : [];
    base.parcels = Array.isArray(raw.parcels) ? raw.parcels.slice() : [];
    base.nextDeliveryId = Math.max(1, Number(raw.nextDeliveryId) || 1);
    base.nextParcelId = Math.max(1, Number(raw.nextParcelId) || 1);
    if (raw.totalStats) base.totalStats = Object.assign(base.totalStats, raw.totalStats);
    return { ok: true, session: base };
  }

  function saveAutosave(session) {
    if (!session) return false;
    try {
      const payload = serializeSession(session);
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
      const stApi = window.GameEngine && window.GameEngine.Storage;
      if (stApi && typeof stApi.saveSession === 'function') {
        stApi.saveSession('kiosk', {
          score: Math.round(session.moneyGr / 100) + session.totalStats.served * 15,
          moves: session.totalStats.served,
          timeSec: Math.round(session.day * DAY_DURATION_SEC),
          summary: `Dzień ${session.day} · Kasa: ${formatPln(session.moneyGr)} · Renoma: ${Math.round(session.reputation)}%`,
          data: { key: AUTOSAVE_KEY, savedAt: payload.savedAt }
        });
      }
      return true;
    } catch (_e) {
      return false;
    }
  }

  function getAutosaveSummary() {
    try {
      const raw = JSON.parse(localStorage.getItem(AUTOSAVE_KEY) || 'null');
      if (!raw || raw.signature !== SAVE_SIG) return null;
      return {
        day: raw.day || 1,
        moneyGr: raw.moneyGr || 0,
        reputation: raw.reputation || 50,
        savedAt: raw.savedAt
      };
    } catch (_e) {
      return null;
    }
  }

  function loadAutosave() {
    try {
      const raw = JSON.parse(localStorage.getItem(AUTOSAVE_KEY) || 'null');
      if (!raw) return { ok: false, reason: 'Brak zapisanego kiosku.' };
      return deserializeSession(raw);
    } catch (_e) {
      return { ok: false, reason: 'Błąd odczytu autozapisu.' };
    }
  }

  function exportSaveFile(session) {
    try {
      const payload = serializeSession(session);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kiosk-mecepy-dzien-${session.day}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return { ok: true, filename: a.download };
    } catch (_e) {
      return { ok: false, reason: 'Błąd eksportu pliku .json.' };
    }
  }

  window.KioskDane = Object.freeze({
    SAVE_SIG,
    DAY_DURATION_SEC,
    START_DATE,
    BANKNOTES,
    BANKNOTE_MAP,
    COINS,
    COIN_MAP,
    ALL_DENOMS,
    FAKE_DEFECTS,
    PRODUCTS,
    PRODUCT_MAP,
    UPGRADES,
    UPGRADE_MAP,
    REPUTATION_TIERS,
    clamp,
    formatPln,
    formatPlnShort,
    parsePlnInputToGr,
    getReputationTier,
    getStreakBonusInfo,
    evaluateChargedPrice,
    evaluateChange,
    advanceDate,
    formatDatePl,
    isBirthDateAdult,
    loadSettings,
    saveSettings,
    loadRecords,
    saveRecords,
    hasUpgrade,
    isProductUnlocked,
    getWholesalePackCostGr,
    createSession,
    buyUpgrade,
    orderWholesalePack,
    unpackDeliveryBox,
    startNextDay,
    serializeSession,
    deserializeSession,
    saveAutosave,
    getAutosaveSummary,
    loadAutosave,
    exportSaveFile
  });
})();
