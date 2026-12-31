/* ==========================================================================
   MECEPY GRY — Kiosk Mecepy (Symulator Kiosku 2D): Dane, Ekonomia i Zapis
   Plik: gra-kiosk-dane.js (v3.6 — Ekspozytor przy Ladzie + Stojak Podstawowy)
   Nowości v3.6:
     - 2 nowe strefy: counter_rack (6 slotów na ladzie) i basics_rack (12 slotów
       na nowym prawym regale: 6 produktów + 6 wolnych miejsc na kolejne licencje)
     - 2 nowe, tanie licencje startowe (45,00 zł i 65,00 zł) + 12 podstawowych
       produktów bez naruszania starych 26 ulepszeń i 67 towarów
     - Dynamiczne generatory slotów: getDynamicCounterRackSlots i getDynamicBasicsShelfSlots
     - Pełna kompatybilność wsteczna zapisów v1–v9
   Eksport globalny: window.KioskDane
   ========================================================================== */
(function () {
  'use strict';

  const SAVE_SIG = 'MECEPY_KIOSK_V1';
  const AUTOSAVE_KEY = 'mecepy_kiosk_autosave_v1';
  const SETTINGS_KEY = 'mecepy_kiosk_settings_v1';
  const RECORDS_KEY  = 'mecepy_kiosk_records_v1';

  const DAY_DURATION_SEC = 420;
  const START_DATE = Object.freeze({ y: 2026, m: 12, d: 29 });
  const DEBT_WHOLESALE_LIMIT_GR = -30000;
  const TIP_MULT_CAP = 2.20;

  const ZONES = Object.freeze({
    parcels:      { id: 'parcels',      label: 'Magazyn Paczek',    camX: 340,  camY: 0 },
    left:         { id: 'left',         label: 'Prasa & Zdrapki',   camX: 1030, camY: 0 },
    counter_rack: { id: 'counter_rack', label: 'Ekspozytor',        camX: 1120, camY: 0 },
    center:       { id: 'center',       label: 'Okienko & Lada',    camX: 1860, camY: 0 },
    right:        { id: 'right',        label: 'Lodówka & Kawa',    camX: 2670, camY: 0 },
    right_ext:    { id: 'right_ext',    label: 'Nowy Regał',        camX: 3380, camY: 0 },
    basics_rack:  { id: 'basics_rack',  label: 'Stojak Podstawowy', camX: 4016, camY: 0 },
    under_left:   { id: 'under_left',   label: 'Pod Ladą (Lewo)',   camX: 910,  camY: 1 },
    under_center: { id: 'under_center', label: 'Pod Ladą (Środek)', camX: 1860, camY: 1 },
    under_right:  { id: 'under_right',  label: 'Pod Ladą (Prawo)',  camX: 2810, camY: 1 },
    under:        { id: 'under_center', label: 'Pod Ladą (Środek)', camX: 1860, camY: 1 }
  });

  // =========================================================================
  // 0. PROFILE TRUDNOŚCI I KONIUNKTURY MARŻY (STEROWANE ADAPTACYJNIE)
  // =========================================================================
  const DIFFICULTIES = Object.freeze([
    {
      id: 'easy',
      label: 'Spokojna Zmiana',
      short: 'Łatwy',
      color: '#4ade80',
      desc: 'Czynsz -25%, częstsza odliczona gotówka, rzadsze fałszywki i łagodniejsze kary Renomy.',
      rentMult: 0.75,
      elecMult: 0.75,
      fakeMult: 0.55,
      exactCashChance: 0.34,
      repPenMult: 0.65,
      changeTolGr: 5,
      jamChance: 0.04,
      patienceEnabled: false
    },
    {
      id: 'normal',
      label: 'Standard PRL',
      short: 'Średni',
      color: '#fde047',
      desc: 'Zbalansowana ekonomia osiedlowa: wahania cen, wyliczona gotówka (~24%) i uczciwy czynsz.',
      rentMult: 1.0,
      elecMult: 1.0,
      fakeMult: 1.0,
      exactCashChance: 0.24,
      repPenMult: 1.0,
      changeTolGr: 2,
      jamChance: 0.08,
      patienceEnabled: false
    },
    {
      id: 'hard',
      label: 'Kryzys PRL',
      short: 'Trudny',
      color: '#f87171',
      desc: 'Wyższy czynsz i wahania hurtowe, więcej fałszywek, rozliczanie co do grosza i zniecierpliwieni klienci.',
      rentMult: 1.30,
      elecMult: 1.25,
      fakeMult: 1.55,
      exactCashChance: 0.14,
      repPenMult: 1.35,
      changeTolGr: 0,
      jamChance: 0.13,
      patienceEnabled: true
    }
  ]);

  const DIFFICULTY_MAP = new Map(DIFFICULTIES.map((d) => [d.id, d]));

  function getDifficultySpec(sessionOrId) {
    const id = typeof sessionOrId === 'string'
      ? sessionOrId
      : ((sessionOrId && sessionOrId.difficulty) || 'normal');
    return DIFFICULTY_MAP.get(id) || DIFFICULTIES[1];
  }

  const MARGIN_MODES = Object.freeze([
    {
      id: 'low',
      label: 'Tanio (-10%)',
      short: '-10%',
      color: '#4ade80',
      priceMult: 0.90,
      spawnMult: 0.86,
      tipMult: 1.08,
      repBonusChance: 0.28,
      desc: 'Niższe ceny przyciągają klientów szybciej i budują Renomę, ale dają mniejszy zysk na sztuce.'
    },
    {
      id: 'normal',
      label: 'Standard (0%)',
      short: '0%',
      color: '#fef08a',
      priceMult: 1.00,
      spawnMult: 1.00,
      tipMult: 1.00,
      repBonusChance: 0,
      desc: 'Klasyczne ceny rynkowe — zbalansowany ruch i stabilna marża.'
    },
    {
      id: 'high',
      label: 'Drogo (+15%)',
      short: '+15%',
      color: '#fb923c',
      priceMult: 1.15,
      spawnMult: 1.15,
      tipMult: 0.72,
      repBonusChance: 0,
      desc: 'Wyższy zarobek na każdym produkcie, ale wolniejszy ruch i mniejsze napiwki.'
    }
  ]);

  const MARGIN_MAP = new Map(MARGIN_MODES.map((m) => [m.id, m]));

  function getMarginSpec(sessionOrId) {
    const id = typeof sessionOrId === 'string'
      ? sessionOrId
      : ((sessionOrId && sessionOrId.marginMode) || 'normal');
    return MARGIN_MAP.get(id) || MARGIN_MODES[1];
  }

  function setMarginMode(session, modeId) {
    if (!session || !MARGIN_MAP.has(modeId)) return { ok: false };
    session.marginMode = modeId;
    return { ok: true, margin: MARGIN_MAP.get(modeId) };
  }

  function isUnderZone(zoneId) {
    return zoneId === 'under' || zoneId === 'under_left' || zoneId === 'under_center' || zoneId === 'under_right';
  }

  function normalizeUnderZone(zoneId) {
    if (zoneId === 'under_left') return 'under_left';
    if (zoneId === 'under_right') return 'under_right';
    return 'under_center';
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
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
  // 2. WALUTA: BANK MECEPY — 6 BANKNOTÓW + 9 MONET + FAŁSZYWKI + ZUŻYCIE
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

  function getAutoChangeDenoms(amountGr) {
    let rem = Math.max(0, Math.round(Number(amountGr) || 0));
    const out = [];
    for (let i = 0; i < ALL_DENOMS.length && rem > 0; i++) {
      const val = ALL_DENOMS[i].valueGr;
      while (rem >= val && out.length < 40) {
        out.push(val);
        rem -= val;
      }
    }
    return out;
  }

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

  const BANKNOTE_WEAR_TYPES = Object.freeze([
    {
      id: 'torn_corner',
      label: 'Lekko naderwany róg',
      alertReason: 'Banknot ma naderwany brzeg — sprawdź pod lupą, czy mimo uszkodzenia jest oryginalny.',
      uvNote: 'DETEKTOR UV: Banknot jest w 100% ORYGINALNY (jedynie lekko naderwany w obiegu — można przyjąć!).'
    },
    {
      id: 'heavy_crease',
      label: 'Mocne zagięcie z obiegu',
      alertReason: 'Banknot jest mocno zmięty i przełamany — rzuć okiem pod lupą na zabezpieczenia.',
      uvNote: 'DETEKTOR UV: Banknot jest w 100% ORYGINALNY (zwykłe zagięcie obiegowe — można przyjąć!).'
    },
    {
      id: 'coffee_stain',
      label: 'Stara plamka z obiegu',
      alertReason: 'Widać przybrudzenie na papierze — upewnij się pod lupą, czy to oryginał Banku Mecepy.',
      uvNote: 'DETEKTOR UV: Banknot jest w 100% ORYGINALNY (zwykła plamka z obiegu — można przyjąć!).'
    }
  ]);

  const BANKNOTE_WEAR_MAP = new Map(BANKNOTE_WEAR_TYPES.map((w) => [w.id, w]));

  // =========================================================================
  // 2B. USŁUGI (DOŁADOWANIA, PACZKI) I WYZWANIA DNIA
  // =========================================================================
  const TOPUP_OFFERS = Object.freeze([
    { amountGr: 1000, label: '10 zł', feeGr: 150, operators: ['MecepyTel', 'OsiedleGSM', 'ŚląskNet'] },
    { amountGr: 2000, label: '20 zł', feeGr: 200, operators: ['MecepyTel', 'OsiedleGSM', 'ŚląskNet'] },
    { amountGr: 3000, label: '30 zł', feeGr: 250, operators: ['MecepyTel', 'OsiedleGSM', 'ŚląskNet'] },
    { amountGr: 5000, label: '50 zł', feeGr: 350, operators: ['MecepyTel', 'OsiedleGSM', 'ŚląskNet'] }
  ]);

  const PARCEL_SEND_CITIES = Object.freeze([
    'Katowice', 'Bytom', 'Kraków', 'Wrocław', 'Warszawa', 'Gdańsk', 'Poznań', 'Gliwice'
  ]);

  const DAILY_CHALLENGES = Object.freeze([
    { id: 'ch_perfect_4', title: 'Obsłuż 4 klientów bezbłędnie', metric: 'perfectServed', target: 4, rewardGr: 2500, rewardRep: 3 },
    { id: 'ch_served_7', title: 'Obsłuż łącznie 7 klientów', metric: 'served', target: 7, rewardGr: 2800, rewardRep: 3 },
    { id: 'ch_scanned_10', title: 'Zeskanuj 10 produktów', metric: 'scannedItems', target: 10, rewardGr: 2200, rewardRep: 2 },
    { id: 'ch_parcels_2', title: 'Obsłuż 2 paczki (odbiór lub nadanie)', metric: 'parcelsHandled', target: 2, rewardGr: 3000, rewardRep: 3 },
    { id: 'ch_services_2', title: 'Wykonaj 2 usługi (doładowanie / rozmienienie / zdrapka)', metric: 'servicesDone', target: 2, rewardGr: 2600, rewardRep: 3 },
    { id: 'ch_revenue_120', title: 'Zrób co najmniej 120,00 zł utargu', metric: 'revenueGr', target: 12000, rewardGr: 3200, rewardRep: 3 }
  ]);

  function rollDailyChallenge(dayNum = 1) {
    const pool = dayNum <= 1
      ? DAILY_CHALLENGES.filter((c) => c.id === 'ch_perfect_4' || c.id === 'ch_scanned_10' || c.id === 'ch_served_7')
      : DAILY_CHALLENGES;
    const tpl = pick(pool);
    return {
      id: tpl.id, title: tpl.title, metric: tpl.metric, target: tpl.target,
      progress: 0, rewardGr: tpl.rewardGr, rewardRep: tpl.rewardRep,
      completed: false, rewarded: false
    };
  }

  function updateDailyChallengeProgress(session) {
    if (!session || !session.dailyChallenge || !session.dayStats) return { justCompleted: false };
    const ch = session.dailyChallenge;
    const st = session.dayStats;
    let val = 0;

    if (ch.metric === 'perfectServed') val = st.perfectServed || 0;
    else if (ch.metric === 'served') val = st.served || 0;
    else if (ch.metric === 'scannedItems') val = st.scannedItems || 0;
    else if (ch.metric === 'parcelsHandled') val = (st.parcelsPicked || 0) + (st.parcelsSent || 0);
    else if (ch.metric === 'servicesDone') {
      const scratchCount = st.scratchPayoutsCount !== undefined
        ? (st.scratchPayoutsCount || 0)
        : (st.scratchPayoutsGr > 0 ? 1 : 0);
      val = (st.topupsSold || 0) + (st.exchangesDone || 0) + scratchCount;
    } else if (ch.metric === 'revenueGr') val = st.revenueGr || 0;

    ch.progress = Math.min(ch.target, val);
    if (!ch.completed && ch.progress >= ch.target) {
      ch.completed = true;
      return { justCompleted: true, challenge: ch };
    }
    return { justCompleted: false, challenge: ch };
  }

  // =========================================================================
  // 3. KATALOG 79 PRODUKTÓW (67 DOTYCHCZASOWYCH + 12 PODSTAWOWYCH v3.6)
  // =========================================================================
  const PRODUCTS = Object.freeze([
    {
      id: 'gum_mint', name: 'Guma Miętowa', shortName: 'Guma Mięta', cat: 'drobne', zone: 'center',
      shelfRow: 2, shelfCol: 0, priceGr: 349, packSize: 10, packCostGr: 1900, age18: false,
      unlockUpgrade: null, shape: 'gum', col1: '#0ea5e9', col2: '#e0f2fe', col3: '#0369a1',
      tags: ['guma', 'mieta', 'drobne', 'swieze'], sweetness: 1, strength: 0,
      aliases: ['gumę miętową', 'coś na świeży oddech']
    },
    {
      id: 'gum_fruit', name: 'Guma Owocowa', shortName: 'Guma Owoc', cat: 'drobne', zone: 'center',
      shelfRow: 2, shelfCol: 1, priceGr: 349, packSize: 10, packCostGr: 1900, age18: false,
      unlockUpgrade: null, shape: 'gum', col1: '#ec4899', col2: '#fce7f3', col3: '#9d174d',
      tags: ['guma', 'owoc', 'slodkie', 'drobne'], sweetness: 2, strength: 0,
      aliases: ['gumę owocową', 'owocowe drażetki']
    },
    {
      id: 'bar_choco', name: 'Baton Czekoladowy', shortName: 'Baton Czek.', cat: 'slodycze', zone: 'center',
      shelfRow: 2, shelfCol: 2, priceGr: 429, packSize: 8, packCostGr: 1950, age18: false,
      unlockUpgrade: null, shape: 'bar', col1: '#7c2d12', col2: '#fde047', col3: '#451a03',
      tags: ['slodkie', 'baton', 'czekolada', 'przekaska', 'do_jedzenia'], sweetness: 3, strength: 0,
      aliases: ['batona czekoladowego', 'coś mocno czekoladowego']
    },
    {
      id: 'bar_nut', name: 'Baton Orzechowy', shortName: 'Baton Orzech', cat: 'slodycze', zone: 'center',
      shelfRow: 2, shelfCol: 3, priceGr: 459, packSize: 8, packCostGr: 2100, age18: false,
      unlockUpgrade: null, shape: 'bar', col1: '#b45309', col2: '#fef3c7', col3: '#78350f',
      tags: ['slodkie', 'baton', 'orzech', 'przekaska', 'do_jedzenia'], sweetness: 2, strength: 0,
      aliases: ['batona orzechowego', 'batonika z orzechami']
    },
    {
      id: 'wafer_classic', name: 'Wafelek Waniliowy', shortName: 'Wafelek', cat: 'slodycze', zone: 'center',
      shelfRow: 2, shelfCol: 4, priceGr: 279, packSize: 10, packCostGr: 1550, age18: false,
      unlockUpgrade: null, shape: 'wafer', col1: '#fef3c7', col2: '#d97706', col3: '#78350f',
      tags: ['slodkie', 'wafelek', 'lekkie', 'przekaska', 'do_jedzenia', 'tanie'], sweetness: 1, strength: 0,
      aliases: ['wafelka waniliowego', 'lekkiego wafelka']
    },
    {
      id: 'lollipop_cola', name: 'Lizak Cola', shortName: 'Lizak', cat: 'slodycze', zone: 'center',
      shelfRow: 2, shelfCol: 5, priceGr: 199, packSize: 12, packCostGr: 1150, age18: false,
      unlockUpgrade: null, shape: 'lollipop', col1: '#dc2626', col2: '#fef08a', col3: '#7f1d1d',
      tags: ['slodkie', 'lizak', 'cola', 'drobne', 'tanie'], sweetness: 2, strength: 0,
      aliases: ['lizaka', 'coś słodkiego za grosze']
    },
    {
      id: 'ticket_20', name: 'Bilet 20-min', shortName: 'Bilet 20m', cat: 'bilety', zone: 'center',
      shelfRow: 2, shelfCol: 6, priceGr: 440, packSize: 15, packCostGr: 4800, age18: false,
      unlockUpgrade: null, shape: 'ticket', col1: '#f59e0b', col2: '#fffbeb', col3: '#b45309',
      tags: ['bilet', 'komunikacja', 'krotki'], sweetness: 0, strength: 0,
      aliases: ['bilet 20-minutowy', 'krótki bilet na autobus']
    },
    {
      id: 'ticket_90', name: 'Bilet 90-min', shortName: 'Bilet 90m', cat: 'bilety', zone: 'center',
      shelfRow: 2, shelfCol: 7, priceGr: 720, packSize: 12, packCostGr: 6600, age18: false,
      unlockUpgrade: null, shape: 'ticket', col1: '#10b981', col2: '#ecfdf5', col3: '#047857',
      tags: ['bilet', 'komunikacja', 'dlugi'], sweetness: 0, strength: 0,
      aliases: ['bilet 90-minutowy', 'długi bilet komunikacji']
    },
    {
      id: 'lighter', name: 'Zapalniczka', shortName: 'Zapalniczka', cat: 'drobne', zone: 'center',
      shelfRow: 2, shelfCol: 8, priceGr: 399, packSize: 10, packCostGr: 2000, age18: false,
      unlockUpgrade: null, shape: 'lighter', col1: '#ef4444', col2: '#cbd5e1', col3: '#991b1b',
      tags: ['ogien', 'akcesoria', 'drobne'], sweetness: 0, strength: 0,
      aliases: ['zapalniczkę', 'coś do odpalenia']
    },
    {
      id: 'cig_red', name: 'Papierosy Czerwone', shortName: 'Czerwone', cat: 'tyton', zone: 'center',
      shelfRow: 0, shelfCol: 0, priceGr: 1999, packSize: 6, packCostGr: 8400, age18: true,
      unlockUpgrade: null, shape: 'cig', col1: '#dc2626', col2: '#f8fafc', col3: '#7f1d1d',
      tags: ['tyton', 'papierosy', 'mocne', 'klasyk'], sweetness: 0, strength: 3,
      aliases: ['czerwone papierosy', 'mocne czerwone fajki']
    },
    {
      id: 'cig_blue', name: 'Papierosy Niebieskie', shortName: 'Niebieskie', cat: 'tyton', zone: 'center',
      shelfRow: 0, shelfCol: 1, priceGr: 1949, packSize: 6, packCostGr: 8200, age18: true,
      unlockUpgrade: null, shape: 'cig', col1: '#2563eb', col2: '#f8fafc', col3: '#1e3a8a',
      tags: ['tyton', 'papierosy', 'lekkie', 'klasyk'], sweetness: 0, strength: 1,
      aliases: ['niebieskie papierosy', 'lżejsze fajki niebieskie']
    },
    {
      id: 'cig_slim', name: 'Papierosy Slim', shortName: 'Slimy', cat: 'tyton', zone: 'center',
      shelfRow: 0, shelfCol: 2, priceGr: 2049, packSize: 6, packCostGr: 8700, age18: true,
      unlockUpgrade: 'lic_cigs_plus', shape: 'cig_slim', col1: '#db2777', col2: '#fdf2f8', col3: '#831843',
      tags: ['tyton', 'papierosy', 'slim', 'lekkie'], sweetness: 0, strength: 1,
      aliases: ['cienkie papierosy slim', 'slimy']
    },
    {
      id: 'cig_green', name: 'Papierosy Zielone Klik', shortName: 'Zielone', cat: 'tyton', zone: 'center',
      shelfRow: 0, shelfCol: 3, priceGr: 2099, packSize: 6, packCostGr: 8900, age18: true,
      unlockUpgrade: 'lic_cigs_plus', shape: 'cig', col1: '#16a34a', col2: '#f0fdf4', col3: '#14532d',
      tags: ['tyton', 'papierosy', 'klik', 'mieta'], sweetness: 0, strength: 2,
      aliases: ['zielone papierosy z klikiem', 'zielone fajki']
    },
    {
      id: 'vape_mango', name: 'E-pet Mango', shortName: 'E-pet Mango', cat: 'vape', zone: 'center',
      shelfRow: 0, shelfCol: 4, priceGr: 2999, packSize: 5, packCostGr: 10200, age18: true,
      unlockUpgrade: 'lic_vape', shape: 'vape', col1: '#f59e0b', col2: '#fef08a', col3: '#92400e',
      tags: ['vape', 'epet', 'owoc', 'mango'], sweetness: 3, strength: 2,
      aliases: ['jednorazówkę mango', 'e-peta mango']
    },
    {
      id: 'vape_melon', name: 'E-pet Arbuz', shortName: 'E-pet Arbuz', cat: 'vape', zone: 'center',
      shelfRow: 0, shelfCol: 5, priceGr: 2999, packSize: 5, packCostGr: 10200, age18: true,
      unlockUpgrade: 'lic_vape', shape: 'vape', col1: '#f43f5e', col2: '#4ade80', col3: '#881337',
      tags: ['vape', 'epet', 'owoc', 'arbuz'], sweetness: 2, strength: 2,
      aliases: ['jednorazówkę arbuzową', 'e-peta arbuz']
    },
    {
      id: 'vape_mint', name: 'E-pet Mięta', shortName: 'E-pet Mięta', cat: 'vape', zone: 'center',
      shelfRow: 1, shelfCol: 0, priceGr: 2899, packSize: 5, packCostGr: 9800, age18: true,
      unlockUpgrade: 'lic_vape', shape: 'vape', col1: '#06b6d4', col2: '#cffafe', col3: '#155e75',
      tags: ['vape', 'epet', 'mieta', 'swieze'], sweetness: 1, strength: 2,
      aliases: ['e-peta miętowego', 'chłodną jednorazówkę']
    },
    {
      id: 'liq_berry', name: 'Liquid Jagoda', shortName: 'Liq. Jagoda', cat: 'vape', zone: 'center',
      shelfRow: 1, shelfCol: 1, priceGr: 1849, packSize: 6, packCostGr: 7200, age18: true,
      unlockUpgrade: 'lic_vape', shape: 'liquid', col1: '#7c3aed', col2: '#ede9fe', col3: '#4c1d95',
      tags: ['vape', 'liquid', 'owoc', 'jagoda'], sweetness: 2, strength: 2,
      aliases: ['liquid jagodowy', 'olejek jagoda do e-peta']
    },
    {
      id: 'liq_tobacco', name: 'Liquid Tytoń', shortName: 'Liq. Tytoń', cat: 'vape', zone: 'center',
      shelfRow: 1, shelfCol: 2, priceGr: 1799, packSize: 6, packCostGr: 7000, age18: true,
      unlockUpgrade: 'lic_vape', shape: 'liquid', col1: '#92400e', col2: '#fef3c7', col3: '#451a03',
      tags: ['vape', 'liquid', 'tyton', 'klasyk'], sweetness: 0, strength: 3,
      aliases: ['liquid tytoniowy', 'klasyczny liquid']
    },
    {
      id: 'liq_cola', name: 'Liquid Cola', shortName: 'Liq. Cola', cat: 'vape', zone: 'center',
      shelfRow: 1, shelfCol: 3, priceGr: 1899, packSize: 6, packCostGr: 7400, age18: true,
      unlockUpgrade: 'lic_vape', shape: 'liquid', col1: '#b91c1c', col2: '#fde68a', col3: '#450a0a',
      tags: ['vape', 'liquid', 'cola'], sweetness: 2, strength: 2,
      aliases: ['liquid o smaku coli', 'olejek cola']
    },
    {
      id: 'malpka_pure', name: 'Małpka Czysta 100ml', shortName: 'Czysta', cat: 'alkohol', zone: 'right',
      shelfRow: 0, shelfCol: 0, priceGr: 949, packSize: 6, packCostGr: 3800, age18: true,
      unlockUpgrade: null, shape: 'malpka', col1: '#e2e8f0', col2: '#38bdf8', col3: '#475569',
      tags: ['alkohol', 'malpka', 'czysta', 'mocne'], sweetness: 0, strength: 3,
      aliases: ['czystą małpkę', 'setkę czystej']
    },
    {
      id: 'malpka_lemon', name: 'Małpka Cytrynówka', shortName: 'Cytryna', cat: 'alkohol', zone: 'right',
      shelfRow: 0, shelfCol: 1, priceGr: 999, packSize: 6, packCostGr: 4000, age18: true,
      unlockUpgrade: null, shape: 'malpka', col1: '#fef08a', col2: '#eab308', col3: '#854d0e',
      tags: ['alkohol', 'malpka', 'smakowa', 'cytryna', 'owoc'], sweetness: 1, strength: 2,
      aliases: ['małpkę cytrynową', 'setkę cytrynówki']
    },
    {
      id: 'malpka_cherry', name: 'Małpka Wiśniówka', shortName: 'Wiśnia', cat: 'alkohol', zone: 'right',
      shelfRow: 0, shelfCol: 2, priceGr: 1049, packSize: 6, packCostGr: 4200, age18: true,
      unlockUpgrade: 'lic_alcohol_plus', shape: 'malpka', col1: '#be123c', col2: '#fda4af', col3: '#4c0519',
      tags: ['alkohol', 'malpka', 'smakowa', 'wisnia', 'owoc'], sweetness: 2, strength: 2,
      aliases: ['wiśniową małpkę', 'setkę wiśniówki']
    },
    {
      id: 'malpka_nut', name: 'Małpka Orzechówka', shortName: 'Orzech', cat: 'alkohol', zone: 'right',
      shelfRow: 0, shelfCol: 3, priceGr: 1099, packSize: 6, packCostGr: 4400, age18: true,
      unlockUpgrade: 'lic_alcohol_plus', shape: 'malpka', col1: '#92400e', col2: '#fdba74', col3: '#451a03',
      tags: ['alkohol', 'malpka', 'smakowa', 'orzech'], sweetness: 2, strength: 2,
      aliases: ['małpkę orzechową', 'setkę orzechówki']
    },
    {
      id: 'energy_classic', name: 'Energetyk Klasyk', shortName: 'Energ. Klas.', cat: 'napoje', zone: 'right',
      shelfRow: 1, shelfCol: 0, priceGr: 649, packSize: 8, packCostGr: 3100, age18: true,
      unlockUpgrade: 'lic_alcohol_plus', shape: 'can', col1: '#18181b', col2: '#22c55e', col3: '#14532d',
      tags: ['napoj', 'zimne', 'energetyk', 'gazowane', 'mocne'], sweetness: 2, strength: 2,
      aliases: ['klasycznego energetyka', 'zieloną puszkę energii']
    },
    {
      id: 'energy_zero', name: 'Energetyk Zero', shortName: 'Energ. Zero', cat: 'napoje', zone: 'right',
      shelfRow: 1, shelfCol: 1, priceGr: 679, packSize: 8, packCostGr: 3250, age18: true,
      unlockUpgrade: 'lic_alcohol_plus', shape: 'can', col1: '#f8fafc', col2: '#38bdf8', col3: '#0369a1',
      tags: ['napoj', 'zimne', 'energetyk', 'zero', 'lekkie'], sweetness: 1, strength: 1,
      aliases: ['energetyka bez cukru', 'białego energetyka zero']
    },
    {
      id: 'drink_cola', name: 'Cola Puszka', shortName: 'Cola', cat: 'napoje', zone: 'right',
      shelfRow: 1, shelfCol: 2, priceGr: 529, packSize: 8, packCostGr: 2500, age18: false,
      unlockUpgrade: null, shape: 'can', col1: '#dc2626', col2: '#ffffff', col3: '#7f1d1d',
      tags: ['napoj', 'zimne', 'cola', 'gazowane'], sweetness: 3, strength: 0,
      aliases: ['zimną colę z lodówki', 'puszkę coli']
    },
    {
      id: 'drink_water', name: 'Woda Mineralna', shortName: 'Woda', cat: 'napoje', zone: 'right',
      shelfRow: 1, shelfCol: 3, priceGr: 329, packSize: 10, packCostGr: 1700, age18: false,
      unlockUpgrade: null, shape: 'bottle', col1: '#38bdf8', col2: '#e0f2fe', col3: '#0284c7',
      tags: ['napoj', 'zimne', 'woda', 'lekkie', 'zdrowe'], sweetness: 0, strength: 0,
      aliases: ['wodę mineralną', 'butelkę wody']
    },
    {
      id: 'drink_juice', name: 'Sok Pomarańczowy', shortName: 'Sok Pom.', cat: 'napoje', zone: 'right',
      shelfRow: 2, shelfCol: 0, priceGr: 579, packSize: 6, packCostGr: 2100, age18: false,
      unlockUpgrade: 'lic_alcohol_plus', shape: 'bottle', col1: '#f97316', col2: '#fef08a', col3: '#9a3412',
      tags: ['napoj', 'zimne', 'sok', 'owoc', 'zdrowe'], sweetness: 2, strength: 0,
      aliases: ['sok pomarańczowy', 'coś owocowego do picia']
    },
    {
      id: 'coffee_black', name: 'Kawa Czarna', shortName: 'Kawa Cz.', cat: 'kawa', zone: 'right',
      shelfRow: 2, shelfCol: 1, priceGr: 899, packSize: 10, packCostGr: 3500, age18: false,
      unlockUpgrade: 'eq_coffee', shape: 'coffee', col1: '#292524', col2: '#e7e5e4', col3: '#78350f',
      tags: ['napoj', 'cieple', 'kawa', 'mocne'], sweetness: 0, strength: 3,
      aliases: ['czarną kawę z ekspresu', 'gorącą małą czarną']
    },
    {
      id: 'coffee_latte', name: 'Kawa Latte', shortName: 'Latte', cat: 'kawa', zone: 'right',
      shelfRow: 2, shelfCol: 2, priceGr: 1099, packSize: 10, packCostGr: 4500, age18: false,
      unlockUpgrade: 'eq_coffee', shape: 'coffee', col1: '#d6a26d', col2: '#fffbeb', col3: '#78350f',
      tags: ['napoj', 'cieple', 'kawa', 'mleko', 'lekkie'], sweetness: 2, strength: 1,
      aliases: ['kawę latte z mlekiem', 'mleczną kawę na wynos']
    },
    {
      id: 'news_daily', name: 'Dziennik Poranny', shortName: 'Dziennik', cat: 'prasa', zone: 'left',
      shelfRow: 0, shelfCol: 0, priceGr: 499, packSize: 8, packCostGr: 2400, age18: false,
      unlockUpgrade: null, shape: 'newspaper', col1: '#cbd5e1', col2: '#1e293b', col3: '#dc2626',
      tags: ['prasa', 'gazeta', 'wiadomosci'], sweetness: 0, strength: 0,
      aliases: ['dzisiejszą gazetę', 'dziennik poranny']
    },
    {
      id: 'crossword', name: 'Krzyżówki Panoramiczne', shortName: 'Krzyżówki', cat: 'prasa', zone: 'left',
      shelfRow: 0, shelfCol: 1, priceGr: 650, packSize: 8, packCostGr: 3100, age18: false,
      unlockUpgrade: null, shape: 'magazine', col1: '#eab308', col2: '#fef9c3', col3: '#854d0e',
      tags: ['prasa', 'krzyzowka', 'relaks'], sweetness: 0, strength: 0,
      aliases: ['krzyżówki panoramiczne', 'zeszyt z krzyżówkami']
    },
    {
      id: 'magazine', name: 'Magazyn Moto & Retro', shortName: 'Magazyn', cat: 'prasa', zone: 'left',
      shelfRow: 0, shelfCol: 2, priceGr: 1299, packSize: 6, packCostGr: 5000, age18: false,
      unlockUpgrade: 'lic_press_scratch', shape: 'magazine', col1: '#2563eb', col2: '#fde047', col3: '#1e3a8a',
      tags: ['prasa', 'magazyn', 'hobby', 'moto'], sweetness: 0, strength: 0,
      aliases: ['kolorowy magazyn', 'gazetę o autach']
    },
    {
      id: 'scratch_5', name: 'Zdrapka „Szczęśliwy Los”', shortName: 'Zdrapka 5', cat: 'zdrapki', zone: 'left',
      shelfRow: 1, shelfCol: 0, priceGr: 500, packSize: 12, packCostGr: 4200, age18: true,
      unlockUpgrade: 'lic_press_scratch', shape: 'scratch', col1: '#16a34a', col2: '#fde047', col3: '#14532d',
      tags: ['zdrapka', 'hazard', 'tanie'], sweetness: 0, strength: 0,
      aliases: ['zdrapkę za piątkę', 'zieloną zdrapkę']
    },
    {
      id: 'scratch_10', name: 'Zdrapka „Złoty Mecepy”', shortName: 'Zdrapka 10', cat: 'zdrapki', zone: 'left',
      shelfRow: 1, shelfCol: 1, priceGr: 1000, packSize: 10, packCostGr: 7200, age18: true,
      unlockUpgrade: 'lic_press_scratch', shape: 'scratch', col1: '#d97706', col2: '#fef08a', col3: '#78350f',
      tags: ['zdrapka', 'hazard', 'premium'], sweetness: 0, strength: 0,
      aliases: ['złotą zdrapkę za dychę', 'drogą zdrapkę']
    },
    {
      id: 'batteries', name: 'Baterie AA (4 szt.)', shortName: 'Baterie AA', cat: 'drobne', zone: 'left',
      shelfRow: 2, shelfCol: 0, priceGr: 1149, packSize: 6, packCostGr: 4200, age18: false,
      unlockUpgrade: 'lic_press_scratch', shape: 'batteries', col1: '#eab308', col2: '#18181b', col3: '#b45309',
      tags: ['domowe', 'akcesoria', 'baterie', 'elektronika'], sweetness: 0, strength: 0,
      aliases: ['paluszki AA', 'baterie do pilota']
    },
    {
      id: 'pen', name: 'Długopis Niebieski', shortName: 'Długopis', cat: 'drobne', zone: 'left',
      shelfRow: 2, shelfCol: 1, priceGr: 279, packSize: 12, packCostGr: 1600, age18: false,
      unlockUpgrade: 'lic_press_scratch', shape: 'pen', col1: '#2563eb', col2: '#e2e8f0', col3: '#1e3a8a',
      tags: ['biurowe', 'akcesoria', 'drobne'], sweetness: 0, strength: 0,
      aliases: ['zwykły długopis', 'coś do pisania']
    },
    {
      id: 'tissues', name: 'Chusteczki Higieniczne', shortName: 'Chusteczki', cat: 'drobne', zone: 'left',
      shelfRow: 2, shelfCol: 2, priceGr: 219, packSize: 12, packCostGr: 1300, age18: false,
      unlockUpgrade: null, shape: 'tissues', col1: '#38bdf8', col2: '#ffffff', col3: '#0284c7',
      tags: ['higiena', 'drobne', 'domowe', 'deszcz'], sweetness: 0, strength: 0,
      aliases: ['paczkę chusteczek', 'chusteczki do nosa']
    },
    {
      id: 'chips_paprika', name: 'Chipsy Paprykowe', shortName: 'Chipsy Pap.', cat: 'slone', zone: 'right_ext',
      shelfRow: 0, shelfCol: 0, priceGr: 749, packSize: 6, packCostGr: 2650, age18: false,
      unlockUpgrade: 'lic_snacks', shape: 'chips', col1: '#ea580c', col2: '#fef08a', col3: '#7c2d12',
      tags: ['slone', 'przekaska', 'chipsy', 'do_jedzenia', 'ostre'], sweetness: 0, strength: 0,
      aliases: ['chipsy paprykowe', 'chrupki do meczu']
    },
    {
      id: 'peanuts_salt', name: 'Orzeszki Solone', shortName: 'Orzeszki', cat: 'slone', zone: 'right_ext',
      shelfRow: 0, shelfCol: 1, priceGr: 599, packSize: 8, packCostGr: 2700, age18: false,
      unlockUpgrade: 'lic_snacks', shape: 'peanuts', col1: '#d97706', col2: '#fef3c7', col3: '#78350f',
      tags: ['slone', 'przekaska', 'orzech', 'do_jedzenia'], sweetness: 0, strength: 0,
      aliases: ['orzeszki solone', 'solone fistaszki']
    },
    {
      id: 'paluszki', name: 'Paluszki Słone', shortName: 'Paluszki', cat: 'slone', zone: 'right_ext',
      shelfRow: 0, shelfCol: 2, priceGr: 429, packSize: 8, packCostGr: 1950, age18: false,
      unlockUpgrade: 'lic_snacks', shape: 'paluszki', col1: '#eab308', col2: '#dc2626', col3: '#854d0e',
      tags: ['slone', 'przekaska', 'lekkie', 'do_jedzenia', 'tanie'], sweetness: 0, strength: 0,
      aliases: ['paluszki słone', 'klasyczne paluszki']
    },
    {
      id: 'chocolate_bar_100', name: 'Czekolada Mleczna 100g', shortName: 'Czekolada', cat: 'slodycze', zone: 'right_ext',
      shelfRow: 1, shelfCol: 0, priceGr: 849, packSize: 6, packCostGr: 3100, age18: false,
      unlockUpgrade: 'lic_snacks', shape: 'chocolate', col1: '#5c2d91', col2: '#f5d0fe', col3: '#3b0764',
      tags: ['slodkie', 'czekolada', 'duze', 'przekaska', 'do_jedzenia'], sweetness: 3, strength: 0,
      aliases: ['tabliczkę czekolady', 'dużą mleczną czekoladę']
    },
    {
      id: 'cig_cigarillo', name: 'Cygaretki Waniliowe', shortName: 'Cygaretki', cat: 'tyton', zone: 'right_ext',
      shelfRow: 1, shelfCol: 1, priceGr: 2499, packSize: 5, packCostGr: 8600, age18: true,
      unlockUpgrade: 'lic_premium18', shape: 'cigarillo', col1: '#78350f', col2: '#fde047', col3: '#451a03',
      tags: ['tyton', 'cygaretki', 'premium', 'mocne'], sweetness: 1, strength: 3,
      aliases: ['cygaretki waniliowe', 'eleganckie cygaretki']
    },
    {
      id: 'tea_hot', name: 'Herbata z Cytryną', shortName: 'Herbata', cat: 'kawa', zone: 'right_ext',
      shelfRow: 1, shelfCol: 2, priceGr: 749, packSize: 10, packCostGr: 2900, age18: false,
      unlockUpgrade: 'eq_coffee', shape: 'tea', col1: '#ca8a04', col2: '#fef9c3', col3: '#713f12',
      tags: ['napoj', 'cieple', 'herbata', 'cytryna', 'lekkie', 'deszcz'], sweetness: 1, strength: 0,
      aliases: ['gorącą herbatę z cytryną', 'herbatkę na rozgrzewkę']
    },
    {
      id: 'yerba_can', name: 'Yerba Mate w Puszce', shortName: 'Yerba Mate', cat: 'napoje', zone: 'right_ext',
      shelfRow: 2, shelfCol: 0, priceGr: 799, packSize: 8, packCostGr: 3600, age18: false,
      unlockUpgrade: 'lic_snacks', shape: 'yerba', col1: '#15803d', col2: '#fef08a', col3: '#052e16',
      tags: ['napoj', 'zimne', 'yerba', 'zdrowe', 'mocne'], sweetness: 1, strength: 2,
      aliases: ['yerbę w puszce', 'naturalny pobudzacz yerba']
    },
    {
      id: 'donut_glaze', name: 'Pączek z Lukrem', shortName: 'Pączek', cat: 'slodycze', zone: 'right_ext',
      shelfRow: 2, shelfCol: 1, priceGr: 499, packSize: 8, packCostGr: 2150, age18: false,
      unlockUpgrade: 'lic_bakery', shape: 'donut', col1: '#d97706', col2: '#f472b6', col3: '#78350f',
      tags: ['slodkie', 'wypiek', 'przekaska', 'do_jedzenia', 'cieple'], sweetness: 3, strength: 0,
      aliases: ['świeżego pączka z lukrem', 'pączka do kawy']
    },
    {
      id: 'hotdog_bun', name: 'Hot-Dog z Rolki', shortName: 'Hot-Dog', cat: 'jedzenie', zone: 'right_ext',
      shelfRow: 2, shelfCol: 2, priceGr: 899, packSize: 6, packCostGr: 3100, age18: false,
      unlockUpgrade: 'lic_bakery', shape: 'hotdog', col1: '#f59e0b', col2: '#dc2626', col3: '#78350f',
      tags: ['jedzenie', 'cieple', 'do_jedzenia', 'konkretne', 'slone'], sweetness: 0, strength: 0,
      aliases: ['gorącego hot-doga', 'bułkę z parówką na ciepło']
    },
    {
      id: 'bag_plastic', name: 'Reklamówka Kioskowa', shortName: 'Reklamówka', cat: 'pod_lada', zone: 'under_center',
      shelfRow: 0, shelfCol: 0, priceGr: 99, packSize: 20, packCostGr: 800, age18: false,
      unlockUpgrade: null, shape: 'bag', col1: '#e2e8f0', col2: '#16a34a', col3: '#475569',
      tags: ['torba', 'pod_lada', 'drobne', 'tanie'], sweetness: 0, strength: 0,
      aliases: ['reklamówkę', 'siatkę na zakupy']
    },
    {
      id: 'matches_box', name: 'Zapałki PRL', shortName: 'Zapałki', cat: 'pod_lada', zone: 'under_center',
      shelfRow: 0, shelfCol: 1, priceGr: 149, packSize: 15, packCostGr: 950, age18: false,
      unlockUpgrade: null, shape: 'matches', col1: '#fef08a', col2: '#b91c1c', col3: '#78350f',
      tags: ['ogien', 'akcesoria', 'drobne', 'pod_lada', 'tanie'], sweetness: 0, strength: 0,
      aliases: ['zapałki', 'pudełko zapałek']
    },
    {
      id: 'water_pack', name: 'Zgrzewka Wody 6×', shortName: 'Zgrzewka', cat: 'pod_lada', zone: 'under_center',
      shelfRow: 0, shelfCol: 2, priceGr: 1699, packSize: 4, packCostGr: 4600, age18: false,
      unlockUpgrade: 'lic_under_bulk', shape: 'water_pack', col1: '#0284c7', col2: '#e0f2fe', col3: '#0c4a6e',
      tags: ['napoj', 'woda', 'zgrzewka', 'duze', 'pod_lada', 'zdrowe'], sweetness: 0, strength: 0,
      aliases: ['zgrzewkę wody', 'całą paczkę wody']
    },
    {
      id: 'glue_super', name: 'Klej Błyskawiczny', shortName: 'Super Klej', cat: 'pod_lada', zone: 'under_center',
      shelfRow: 0, shelfCol: 3, priceGr: 649, packSize: 8, packCostGr: 2800, age18: false,
      unlockUpgrade: 'lic_under_bulk', shape: 'glue', col1: '#facc15', col2: '#dc2626', col3: '#1e293b',
      tags: ['domowe', 'akcesoria', 'naprawa', 'pod_lada'], sweetness: 0, strength: 0,
      aliases: ['klej błyskawiczny', 'mocny klej do naprawy']
    },
    {
      id: 'usb_cable', name: 'Kabel USB-C 1m', shortName: 'Kabel USB-C', cat: 'elektronika', zone: 'under_left',
      shelfRow: 0, shelfCol: 0, priceGr: 1999, packSize: 5, packCostGr: 5900, age18: false,
      unlockUpgrade: 'lic_tech', shape: 'cable', col1: '#0f172a', col2: '#38bdf8', col3: '#334155',
      tags: ['elektronika', 'gsm', 'kabel', 'pod_lada'], sweetness: 0, strength: 0,
      aliases: ['kabel USB-C do telefonu', 'kabelek do ładowania']
    },
    {
      id: 'powerbank_mini', name: 'Mini Powerbank 5000', shortName: 'Powerbank', cat: 'elektronika', zone: 'under_left',
      shelfRow: 0, shelfCol: 1, priceGr: 4499, packSize: 4, packCostGr: 11200, age18: false,
      unlockUpgrade: 'lic_tech', shape: 'powerbank', col1: '#1e293b', col2: '#4ade80', col3: '#090d16',
      tags: ['elektronika', 'gsm', 'premium', 'pod_lada'], sweetness: 0, strength: 0,
      aliases: ['mały powerbank', 'ładowarkę przenośną']
    },
    {
      id: 'earbuds_wired', name: 'Słuchawki Douszne', shortName: 'Słuchawki', cat: 'elektronika', zone: 'under_left',
      shelfRow: 0, shelfCol: 2, priceGr: 2499, packSize: 5, packCostGr: 7600, age18: false,
      unlockUpgrade: 'lic_tech', shape: 'earbuds', col1: '#f8fafc', col2: '#0ea5e9', col3: '#475569',
      tags: ['elektronika', 'gsm', 'muzyka', 'pod_lada'], sweetness: 0, strength: 0,
      aliases: ['słuchawki do telefonu', 'zwykłe słuchawki douszne']
    },
    {
      id: 'sim_starter', name: 'Starter SIM 5G', shortName: 'Starter SIM', cat: 'elektronika', zone: 'under_left',
      shelfRow: 0, shelfCol: 3, priceGr: 999, packSize: 10, packCostGr: 5600, age18: false,
      unlockUpgrade: 'lic_tech', shape: 'simcard', col1: '#7c3aed', col2: '#fde047', col3: '#4c1d95',
      tags: ['elektronika', 'gsm', 'karta', 'pod_lada'], sweetness: 0, strength: 0,
      aliases: ['starter na kartę', 'kartę SIM z internetem']
    },
    {
      id: 'cards_deck', name: 'Talia Kart Klasyczna', shortName: 'Talia Kart', cat: 'hobby', zone: 'under_left',
      shelfRow: 1, shelfCol: 0, priceGr: 1199, packSize: 6, packCostGr: 3900, age18: false,
      unlockUpgrade: 'lic_retro_hobby', shape: 'cards', col1: '#dc2626', col2: '#f8fafc', col3: '#1e293b',
      tags: ['hobby', 'gra', 'relaks', 'pod_lada'], sweetness: 0, strength: 0,
      aliases: ['talię kart do gry', 'karty do makao']
    },
    {
      id: 'cassette_mix', name: 'Kaseta Magnetofonowa', shortName: 'Kaseta C60', cat: 'hobby', zone: 'under_left',
      shelfRow: 1, shelfCol: 1, priceGr: 1499, packSize: 6, packCostGr: 4800, age18: false,
      unlockUpgrade: 'lic_retro_hobby', shape: 'cassette', col1: '#f59e0b', col2: '#18181b', col3: '#78350f',
      tags: ['hobby', 'retro', 'muzyka', 'pod_lada'], sweetness: 0, strength: 0,
      aliases: ['czystą kasetę magnetofonową', 'kasetę retro do walkmana']
    },
    {
      id: 'rubik_cube', name: 'Kostka Logiczna 3×3', shortName: 'Kostka 3×3', cat: 'hobby', zone: 'under_left',
      shelfRow: 1, shelfCol: 2, priceGr: 1699, packSize: 5, packCostGr: 4900, age18: false,
      unlockUpgrade: 'lic_retro_hobby', shape: 'cube', col1: '#2563eb', col2: '#eab308', col3: '#dc2626',
      tags: ['hobby', 'gra', 'retro', 'pod_lada'], sweetness: 0, strength: 0,
      aliases: ['kostkę do układania', 'kolorową kostkę logiczną']
    },
    {
      id: 'comic_issue', name: 'Komiks Osiedlowy #1', shortName: 'Komiks #1', cat: 'hobby', zone: 'under_left',
      shelfRow: 1, shelfCol: 3, priceGr: 1599, packSize: 6, packCostGr: 5200, age18: false,
      unlockUpgrade: 'lic_retro_hobby', shape: 'comic', col1: '#e11d48', col2: '#fde047', col3: '#1e1b4b',
      tags: ['hobby', 'prasa', 'retro', 'relaks', 'pod_lada'], sweetness: 0, strength: 0,
      aliases: ['komiks osiedlowy', 'kolorowy komiks do poczytania']
    },
    {
      id: 'umbrella_fold', name: 'Parasol Składany', shortName: 'Parasol', cat: 'domowe', zone: 'under_right',
      shelfRow: 0, shelfCol: 0, priceGr: 2999, packSize: 4, packCostGr: 7200, age18: false,
      unlockUpgrade: 'lic_everyday', shape: 'umbrella', col1: '#1d4ed8', col2: '#93c5fd', col3: '#0f172a',
      tags: ['pogoda', 'deszcz', 'akcesoria', 'pod_lada'], sweetness: 0, strength: 0,
      aliases: ['składany parasol', 'coś na deszcz']
    },
    {
      id: 'sunglasses_retro', name: 'Okulary Przeciwsłoneczne', shortName: 'Okulary', cat: 'domowe', zone: 'under_right',
      shelfRow: 0, shelfCol: 1, priceGr: 2499, packSize: 5, packCostGr: 7400, age18: false,
      unlockUpgrade: 'lic_everyday', shape: 'sunglasses', col1: '#18181b', col2: '#f59e0b', col3: '#09090b',
      tags: ['pogoda', 'slonce', 'akcesoria', 'retro', 'pod_lada'], sweetness: 0, strength: 0,
      aliases: ['ciemne okulary przeciwsłoneczne', 'okulary na słońce']
    },
    {
      id: 'padlock_brass', name: 'Kłódka Mosiężna', shortName: 'Kłódka', cat: 'domowe', zone: 'under_right',
      shelfRow: 0, shelfCol: 2, priceGr: 1899, packSize: 5, packCostGr: 5600, age18: false,
      unlockUpgrade: 'lic_everyday', shape: 'padlock', col1: '#eab308', col2: '#cbd5e1', col3: '#78350f',
      tags: ['domowe', 'naprawa', 'akcesoria', 'pod_lada'], sweetness: 0, strength: 0,
      aliases: ['mosiężną kłódkę', 'kłódkę do piwnicy']
    },
    {
      id: 'air_freshener', name: 'Choinka Zapachowa', shortName: 'Choinka Zap.', cat: 'domowe', zone: 'under_right',
      shelfRow: 0, shelfCol: 3, priceGr: 699, packSize: 10, packCostGr: 3200, age18: false,
      unlockUpgrade: 'lic_everyday', shape: 'tree_scent', col1: '#16a34a', col2: '#fde047', col3: '#14532d',
      tags: ['domowe', 'auto', 'swieze', 'akcesoria', 'pod_lada'], sweetness: 0, strength: 0,
      aliases: ['choinkę zapachową do auta', 'zapach samochodowy']
    },
    {
      id: 'ramen_cup', name: 'Zupka Chińska Ostra', shortName: 'Zupka Ostra', cat: 'jedzenie', zone: 'under_right',
      shelfRow: 1, shelfCol: 0, priceGr: 549, packSize: 8, packCostGr: 2300, age18: false,
      unlockUpgrade: 'lic_night_food', shape: 'ramen', col1: '#dc2626', col2: '#fef08a', col3: '#7f1d1d',
      tags: ['jedzenie', 'do_jedzenia', 'ostre', 'slone', 'konkretne', 'pod_lada'], sweetness: 0, strength: 0,
      aliases: ['ostrą zupkę chińską', 'zupkę w kubku na szybko']
    },
    {
      id: 'kabanosy_pack', name: 'Kabanosy Wieprzowe', shortName: 'Kabanosy', cat: 'jedzenie', zone: 'under_right',
      shelfRow: 1, shelfCol: 1, priceGr: 949, packSize: 6, packCostGr: 3300, age18: false,
      unlockUpgrade: 'lic_night_food', shape: 'kabanosy', col1: '#991b1b', col2: '#fde68a', col3: '#450a0a',
      tags: ['jedzenie', 'do_jedzenia', 'slone', 'przekaska', 'konkretne', 'pod_lada'], sweetness: 0, strength: 0,
      aliases: ['paczkę kabanosów', 'suchą kiełbaskę na drogę']
    },
    {
      id: 'pickle_jar', name: 'Słoik Ogórków Kisz.', shortName: 'Ogórki Kisz.', cat: 'jedzenie', zone: 'under_right',
      shelfRow: 1, shelfCol: 2, priceGr: 1149, packSize: 5, packCostGr: 3400, age18: false,
      unlockUpgrade: 'lic_night_food', shape: 'jar', col1: '#15803d', col2: '#fef9c3', col3: '#14532d',
      tags: ['jedzenie', 'do_jedzenia', 'domowe', 'slone', 'pod_lada'], sweetness: 0, strength: 0,
      aliases: ['słoik ogórków kiszonych', 'kiszeniaki pod zagrychę']
    },
    {
      id: 'snus_mint', name: 'Woreczki Nikot. Mięta', shortName: 'Snus Mięta', cat: 'tyton', zone: 'under_right',
      shelfRow: 1, shelfCol: 3, priceGr: 2199, packSize: 6, packCostGr: 8400, age18: true,
      unlockUpgrade: 'lic_premium18', shape: 'snus', col1: '#0ea5e9', col2: '#f8fafc', col3: '#0c4a6e',
      tags: ['tyton', 'mieta', 'premium', 'mocne', 'pod_lada'], sweetness: 0, strength: 3,
      aliases: ['miętowe woreczki nikotynowe', 'mocnego snusa']
    },

    // --- NOWA STREFA 1 (v3.6): EKSPOZYTOR PRZY LADZIE (6 PODSTAWOWYCH DROBIAZGÓW) ---
    {
      id: 'plasters_pack', name: 'Plastry z Opatrunkiem', shortName: 'Plastry', cat: 'drobne', zone: 'counter_rack',
      shelfRow: 0, shelfCol: 0, priceGr: 329, packSize: 10, packCostGr: 1700, age18: false,
      unlockUpgrade: 'lic_basic_desk', shape: 'plasters', col1: '#ef4444', col2: '#ffffff', col3: '#991b1b',
      tags: ['higiena', 'apteczka', 'domowe', 'drobne', 'tanie'], sweetness: 0, strength: 0,
      aliases: ['plastry z opatrunkiem', 'plasterki na skaleczenie']
    },
    {
      id: 'mint_pastilles', name: 'Cukierki Miętowe (Rolka)', shortName: 'Miętówki', cat: 'slodycze', zone: 'counter_rack',
      shelfRow: 0, shelfCol: 1, priceGr: 229, packSize: 12, packCostGr: 1300, age18: false,
      unlockUpgrade: 'lic_basic_desk', shape: 'mints', col1: '#10b981', col2: '#ecfdf5', col3: '#047857',
      tags: ['slodkie', 'mieta', 'swieze', 'drobne', 'tanie', 'lekkie'], sweetness: 1, strength: 0,
      aliases: ['rolkę miętówek', 'cukierki miętowe na oddech']
    },
    {
      id: 'lip_balm', name: 'Pomadka Ochronna', shortName: 'Pomadka', cat: 'drobne', zone: 'counter_rack',
      shelfRow: 0, shelfCol: 2, priceGr: 449, packSize: 8, packCostGr: 1950, age18: false,
      unlockUpgrade: 'lic_basic_desk', shape: 'lipbalm', col1: '#0284c7', col2: '#fef3c7', col3: '#1e3a8a',
      tags: ['higiena', 'domowe', 'drobne', 'deszcz'], sweetness: 0, strength: 0,
      aliases: ['pomadkę ochronną do ust', 'sztyft na spierzchnięte usta']
    },
    {
      id: 'wet_wipes', name: 'Chusteczki Nawilżane', shortName: 'Nawilżane', cat: 'drobne', zone: 'counter_rack',
      shelfRow: 0, shelfCol: 3, priceGr: 379, packSize: 10, packCostGr: 1950, age18: false,
      unlockUpgrade: 'lic_basic_desk', shape: 'wetwipes', col1: '#06b6d4', col2: '#f0fdfa', col3: '#155e75',
      tags: ['higiena', 'swieze', 'domowe', 'drobne', 'tanie'], sweetness: 0, strength: 0,
      aliases: ['chusteczki nawilżane', 'mokre chusteczki do rąk']
    },
    {
      id: 'envelope_c6', name: 'Koperta ze Znaczkiem', shortName: 'Koperta', cat: 'drobne', zone: 'counter_rack',
      shelfRow: 0, shelfCol: 4, priceGr: 299, packSize: 12, packCostGr: 1650, age18: false,
      unlockUpgrade: 'lic_basic_desk', shape: 'envelope', col1: '#f8fafc', col2: '#dc2626', col3: '#475569',
      tags: ['biurowe', 'poczta', 'drobne', 'tanie'], sweetness: 0, strength: 0,
      aliases: ['kopertę ze znaczkiem', 'kopertę listową']
    },
    {
      id: 'jelly_bears', name: 'Żelki Owocowe Mini', shortName: 'Żelki Mini', cat: 'slodycze', zone: 'counter_rack',
      shelfRow: 0, shelfCol: 5, priceGr: 249, packSize: 12, packCostGr: 1400, age18: false,
      unlockUpgrade: 'lic_basic_desk', shape: 'gummies', col1: '#f59e0b', col2: '#fde047', col3: '#b45309',
      tags: ['slodkie', 'owoc', 'przekaska', 'do_jedzenia', 'drobne', 'tanie', 'lekkie'], sweetness: 3, strength: 0,
      aliases: ['małą paczkę żelków', 'owocowe misie żelki']
    },

    // --- NOWA STREFA 2 (v3.6): STOJAK PODSTAWOWY (6 PODSTAW + 6 WOLNYCH SLOTÓW) ---
    {
      id: 'juice_box', name: 'Soczek w Kartoniku', shortName: 'Soczek 200ml', cat: 'napoje', zone: 'basics_rack',
      shelfRow: 0, shelfCol: 0, priceGr: 269, packSize: 12, packCostGr: 1600, age18: false,
      unlockUpgrade: 'lic_basic_pantry', shape: 'juicebox', col1: '#22c55e', col2: '#fef08a', col3: '#15803d',
      tags: ['napoj', 'sok', 'owoc', 'lekkie', 'zdrowe', 'tanie'], sweetness: 2, strength: 0,
      aliases: ['soczek ze słomką', 'mały soczek w kartoniku']
    },
    {
      id: 'biscuits_petit', name: 'Herbatniki Maślane', shortName: 'Herbatniki', cat: 'slodycze', zone: 'basics_rack',
      shelfRow: 0, shelfCol: 1, priceGr: 349, packSize: 10, packCostGr: 1850, age18: false,
      unlockUpgrade: 'lic_basic_pantry', shape: 'biscuits', col1: '#2563eb', col2: '#fef3c7', col3: '#1e3a8a',
      tags: ['slodkie', 'wypiek', 'przekaska', 'do_jedzenia', 'lekkie', 'tanie'], sweetness: 2, strength: 0,
      aliases: ['paczkę herbatników', 'maślane herbatniki do herbaty']
    },
    {
      id: 'corn_puffs', name: 'Chrupki Kukurydziane', shortName: 'Chrupki', cat: 'slone', zone: 'basics_rack',
      shelfRow: 0, shelfCol: 2, priceGr: 299, packSize: 10, packCostGr: 1550, age18: false,
      unlockUpgrade: 'lic_basic_pantry', shape: 'cornpuffs', col1: '#eab308', col2: '#fffbeb', col3: '#a16207',
      tags: ['slone', 'przekaska', 'lekkie', 'do_jedzenia', 'tanie'], sweetness: 0, strength: 0,
      aliases: ['chrupki kukurydziane', 'lekkie żółte chrupki']
    },
    {
      id: 'chocolate_dragees', name: 'Draże Czekoladowe', shortName: 'Draże', cat: 'slodycze', zone: 'basics_rack',
      shelfRow: 0, shelfCol: 3, priceGr: 289, packSize: 12, packCostGr: 1650, age18: false,
      unlockUpgrade: 'lic_basic_pantry', shape: 'dragees', col1: '#9333ea', col2: '#fef08a', col3: '#581c87',
      tags: ['slodkie', 'czekolada', 'przekaska', 'do_jedzenia', 'tanie'], sweetness: 3, strength: 0,
      aliases: ['draże czekoladowe', 'paczkę korsarzy / draży']
    },
    {
      id: 'bread_roll', name: 'Bułka Kajzerka', shortName: 'Kajzerka', cat: 'jedzenie', zone: 'basics_rack',
      shelfRow: 1, shelfCol: 0, priceGr: 149, packSize: 12, packCostGr: 850, age18: false,
      unlockUpgrade: 'lic_basic_pantry', shape: 'kaiser_roll', col1: '#d97706', col2: '#fef3c7', col3: '#78350f',
      tags: ['jedzenie', 'wypiek', 'do_jedzenia', 'lekkie', 'tanie'], sweetness: 0, strength: 0,
      aliases: ['świeżą kajzerkę', 'zwykłą bułkę']
    },
    {
      id: 'notebook_a5', name: 'Zeszyt w Kratkę A5', shortName: 'Zeszyt A5', cat: 'drobne', zone: 'basics_rack',
      shelfRow: 1, shelfCol: 1, priceGr: 399, packSize: 10, packCostGr: 2050, age18: false,
      unlockUpgrade: 'lic_basic_pantry', shape: 'notebook_a5', col1: '#0ea5e9', col2: '#ffffff', col3: '#0369a1',
      tags: ['biurowe', 'prasa', 'akcesoria', 'drobne', 'tanie'], sweetness: 0, strength: 0,
      aliases: ['zeszyt w kratkę', 'zwykły zeszyt szkolny']
    }
  ]);

  const PRODUCT_MAP = new Map(PRODUCTS.map((p) => [p.id, p]));

  // =========================================================================
  // 3B. DYNAMICZNY RYNEK: WAHANIA CEN W SKLEPIE I PROMOCJE W HURTOWNI
  // =========================================================================
  function rollDailyMarket(session) {
    const allProds = (window.KioskProdukty && typeof window.KioskProdukty.getAllProducts === 'function')
      ? window.KioskProdukty.getAllProducts()
      : PRODUCTS;
    const unlocked = allProds.filter((p) => isProductUnlocked(session, p.id));
    const diff = getDifficultySpec(session);

    const shuffledW = unlocked.slice().sort(() => Math.random() - 0.5);
    const wholesaleMods = {};
    for (let i = 0; i < Math.min(3, shuffledW.length); i++) {
      wholesaleMods[shuffledW[i].id] = 0.75;
    }
    const hikeMult = diff.id === 'hard' ? 1.25 : 1.20;
    for (let i = 3; i < Math.min(5, shuffledW.length); i++) {
      wholesaleMods[shuffledW[i].id] = hikeMult;
    }

    const shuffledR = unlocked.slice().sort(() => Math.random() - 0.5);
    const retailMods = {};
    const shiftCount = Math.min(shuffledR.length, 4 + Math.floor(Math.random() * 3));
    const upMults = [1.08, 1.12, 1.16, 1.20];
    const downMults = [0.85, 0.88, 0.92];
    for (let i = 0; i < shiftCount; i++) {
      const prod = shuffledR[i];
      if (prod.cat === 'zdrapki' || prod.cat === 'bilety') continue;
      retailMods[prod.id] = (i % 2 === 0) ? pick(upMults) : pick(downMults);
    }

    return { wholesaleMods, retailMods };
  }

  function getProductMarketInfo(session, prodOrId) {
    const p = typeof prodOrId === 'string' ? findProductDef(prodOrId) : prodOrId;
    if (!p) {
      return { baseRetailGr: 0, retailMult: 1, marginMult: 1, effectivePriceGr: 0, retailTrend: 0, wholesaleMult: 1, wholesaleTrend: 0 };
    }
    const market = (session && session.market) || {};
    const retailMult = (market.retailMods && Number(market.retailMods[p.id])) || 1.0;
    const wholesaleMult = (market.wholesaleMods && Number(market.wholesaleMods[p.id])) || 1.0;
    const fixedNominal = p.cat === 'zdrapki' || p.cat === 'bilety';
    const marginMult = fixedNominal ? 1.0 : getMarginSpec(session).priceMult;

    let effGr = Math.round(p.priceGr * retailMult * marginMult);
    if (!fixedNominal && (retailMult !== 1.0 || marginMult !== 1.0)) {
      effGr = Math.max(50, Math.round(effGr / 10) * 10 - (effGr >= 200 ? 1 : 0));
    }

    const retailTrend = effGr > p.priceGr ? 1 : (effGr < p.priceGr ? -1 : 0);
    const wholesaleTrend = wholesaleMult > 1.01 ? 1 : (wholesaleMult < 0.99 ? -1 : 0);

    return {
      baseRetailGr: p.priceGr,
      retailMult,
      marginMult,
      effectivePriceGr: effGr,
      retailTrend,
      wholesaleMult,
      wholesaleTrend
    };
  }

  function getEffectiveProductPriceGr(session, prodOrId) {
    return getProductMarketInfo(session, prodOrId).effectivePriceGr;
  }

  function getUnitWholesaleCostGr(session, prodOrId) {
    const p = typeof prodOrId === 'string' ? findProductDef(prodOrId) : prodOrId;
    if (!p) return 0;
    const packCost = getWholesalePackCostGr(session, p);
    return Math.round(packCost / Math.max(1, p.packSize));
  }

  // =========================================================================
  // 4. GENERATORY DYNAMICZNYCH PÓŁEK: PRAWY SEGMENT, STOJAK PODST., EKSPOZYTOR, DÓŁ
  // =========================================================================
  function getDynamicRightShelfSlots(allProducts = PRODUCTS) {
    const extProds = (allProducts || []).filter((p) => p && p.zone === 'right_ext');
    const colsPerRow = 3;
    const slotW = 148;
    const slotH = 92;
    const gapX = 22;
    const gapY = 26;
    const originX = 3122;
    const originY = 104;

    const slotsMap = new Map();
    extProds.forEach((prod, idx) => {
      const row = prod.shelfRow !== undefined ? prod.shelfRow : Math.floor(idx / colsPerRow);
      const col = prod.shelfCol !== undefined ? prod.shelfCol : (idx % colsPerRow);
      slotsMap.set(prod.id, {
        x: originX + col * (slotW + gapX),
        y: originY + row * (slotH + gapY),
        w: slotW, h: slotH, row, col
      });
    });

    const maxRowUsed = extProds.reduce((m, p, i) => {
      const r = p.shelfRow !== undefined ? p.shelfRow : Math.floor(i / colsPerRow);
      return Math.max(m, r);
    }, 2);
    const totalRows = Math.max(3, maxRowUsed + 1);

    return {
      slotsMap, totalRows, colsPerRow, originX, originY, slotW, slotH, gapX, gapY,
      panelRect: { x: 3096, y: 74, w: colsPerRow * slotW + (colsPerRow - 1) * gapX + 52, h: 372 }
    };
  }

  function getDynamicCounterRackSlots(allProducts = PRODUCTS) {
    const rackProds = (allProducts || []).filter((p) => p && p.zone === 'counter_rack');
    const colsPerRow = 6;
    const slotW = 68;
    const slotH = 64;
    const gapX = 4;
    const originX = 726;
    const originY = 456;

    const slotsMap = new Map();
    rackProds.forEach((prod, idx) => {
      const col = prod.shelfCol !== undefined ? prod.shelfCol : idx;
      slotsMap.set(prod.id, {
        x: originX + col * (slotW + gapX),
        y: originY,
        w: slotW, h: slotH, row: 0, col
      });
    });

    return {
      slotsMap, totalSlots: colsPerRow, colsPerRow, originX, originY, slotW, slotH, gapX,
      panelRect: { x: 718, y: 446, w: colsPerRow * slotW + (colsPerRow - 1) * gapX + 16, h: 78 }
    };
  }

  function getDynamicBasicsShelfSlots(allProducts = PRODUCTS) {
    const rackProds = (allProducts || []).filter((p) => p && p.zone === 'basics_rack');
    const colsPerRow = 4;
    const slotW = 136;
    const slotH = 92;
    const gapX = 16;
    const gapY = 26;
    const originX = 3720;
    const originY = 104;

    const slotsMap = new Map();
    const occupied = new Set();
    rackProds.forEach((prod, idx) => {
      const row = prod.shelfRow !== undefined ? prod.shelfRow : Math.floor(idx / colsPerRow);
      const col = prod.shelfCol !== undefined ? prod.shelfCol : (idx % colsPerRow);
      occupied.add(`${row}_${col}`);
      slotsMap.set(prod.id, {
        x: originX + col * (slotW + gapX),
        y: originY + row * (slotH + gapY),
        w: slotW, h: slotH, row, col
      });
    });

    const maxRowUsed = rackProds.reduce((m, p, i) => {
      const r = p.shelfRow !== undefined ? p.shelfRow : Math.floor(i / colsPerRow);
      return Math.max(m, r);
    }, 2);
    const totalRows = Math.max(3, maxRowUsed + 1);

    const emptySlots = [];
    for (let r = 0; r < totalRows; r++) {
      for (let c = 0; c < colsPerRow; c++) {
        if (!occupied.has(`${r}_${c}`)) {
          emptySlots.push({
            x: originX + c * (slotW + gapX),
            y: originY + r * (slotH + gapY),
            w: slotW, h: slotH, row: r, col: c
          });
        }
      }
    }

    return {
      slotsMap, emptySlots, totalRows, colsPerRow, originX, originY, slotW, slotH, gapX, gapY,
      panelRect: { x: 3700, y: 74, w: colsPerRow * slotW + (colsPerRow - 1) * gapX + 40, h: 372 }
    };
  }

  function getDynamicUnderShelfSlots(zoneId, allProducts = PRODUCTS) {
    const z = normalizeUnderZone(zoneId);
    const isCenter = z === 'under_center';

    const bayRect = z === 'under_left'
      ? { x: 420,  y: 72, w: 980, h: 564 }
      : (z === 'under_right'
          ? { x: 2320, y: 72, w: 980, h: 564 }
          : { x: 1450, y: 72, w: 820, h: 564 });

    const colsPerRow = 4;
    const totalRows = isCenter ? 1 : 2;
    const slotW = isCenter ? 176 : 210;
    const slotH = isCenter ? 156 : 178;
    const gapX = isCenter ? 16 : 22;
    const gapY = 58;
    const originX = bayRect.x + Math.round((bayRect.w - (colsPerRow * slotW + (colsPerRow - 1) * gapX)) * 0.5);
    const originY = 124;

    const prods = (allProducts || []).filter((p) => {
      if (!p || !isUnderZone(p.zone)) return false;
      return normalizeUnderZone(p.zone) === z;
    });

    const slotsMap = new Map();
    prods.forEach((prod, idx) => {
      const row = prod.shelfRow !== undefined ? prod.shelfRow : Math.floor(idx / colsPerRow);
      const col = prod.shelfCol !== undefined ? prod.shelfCol : (idx % colsPerRow);
      slotsMap.set(prod.id, {
        x: originX + col * (slotW + gapX),
        y: originY + row * (slotH + gapY),
        w: slotW, h: slotH, row, col
      });
    });

    return {
      zoneId: z,
      prefix: z === 'under_left' ? 'L' : (z === 'under_right' ? 'R' : 'C'),
      bayRect, slotsMap, totalRows, colsPerRow, originX, originY, slotW, slotH, gapX, gapY
    };
  }

  // =========================================================================
  // 5. LUŹNE PROŚBY KLIENTÓW + KOLOROWA OCENA DOPASOWANIA
  // =========================================================================
  const REQUEST_TEMPLATES = Object.freeze([
    { id: 'sweet_choco', label: 'coś czekoladowego', phrases: ['coś czekoladowego do zjedzenia', 'jakąś czekoladę albo czekoladowego batona', 'coś słodkiego z czekoladą'], exactTags: ['czekolada'], partialTags: ['slodkie'], excludeTags: ['vape', 'alkohol', 'napoj', 'guma'], requireAge18: false, minSweetness: 2 },
    { id: 'sweet_any', label: 'coś słodkiego', phrases: ['coś słodkiego do przegryzienia', 'jakiegoś słodycza', 'coś małego i słodkiego'], exactTags: ['slodkie'], partialTags: ['guma'], excludeTags: ['vape', 'alkohol', 'napoj'], requireAge18: false, minSweetness: 2, partialIfLowSweet: true },
    { id: 'sweet_light', label: 'lekką słodką przekąskę', phrases: ['jakąś lekką słodką przekąskę', 'coś słodkiego, ale nie za ciężkiego'], exactTags: ['wafelek', 'lizak', 'guma'], partialTags: ['slodkie'], excludeTags: ['vape', 'alkohol', 'napoj', 'duze'], requireAge18: false },
    { id: 'salty_snack', label: 'coś słonego', phrases: ['coś słonego do chrupania', 'jakąś słoną przekąskę', 'coś do pochrupania'], exactTags: ['slone'], partialTags: ['orzech', 'jedzenie'], excludeTags: ['slodkie', 'vape', 'alkohol', 'napoj'], requireAge18: false },
    { id: 'cheap_snack', label: 'coś drobnego do przegryzienia', phrases: ['jakąś tanią przekąskę na szybko', 'coś drobnego do pochrupania za parę złotych'], exactTags: ['tanie', 'przekaska'], matchAllExact: true, partialTags: ['slodkie', 'slone', 'wypiek'], excludeTags: ['vape', 'alkohol', 'napoj'], requireAge18: false },
    { id: 'quick_meal', label: 'coś konkretnego do zjedzenia', phrases: ['coś konkretnego na głód', 'jakąś szybką szamę do ręki', 'coś do zjedzenia, bo padam z głodu'], exactTags: ['konkretne'], partialTags: ['jedzenie', 'slone', 'wypiek'], excludeTags: ['vape', 'alkohol', 'napoj', 'guma'], requireAge18: false },
    { id: 'drink_cold', label: 'coś zimnego do picia', phrases: ['coś zimnego z lodówki', 'jakiś chłodny napój', 'coś do picia na zimno'], exactTags: ['zimne'], partialTags: ['napoj'], excludeTags: ['alkohol', 'vape', 'zgrzewka'], requireAge18: false },
    { id: 'drink_energy', label: 'coś na pobudzenie (18+)', phrases: ['jakiegoś energetyka', 'coś zimnego na pobudzenie'], exactTags: ['energetyk'], partialTags: ['yerba', 'kawa', 'cola'], excludeTags: ['alkohol', 'vape'], requireAge18: true },
    { id: 'drink_hot', label: 'coś ciepłego do picia', phrases: ['coś ciepłego na wynos', 'gorący napój do ręki'], exactTags: ['cieple', 'napoj'], matchAllExact: true, partialTags: ['kawa', 'herbata'], excludeTags: ['alkohol', 'zimne', 'jedzenie'], requireAge18: false },
    { id: 'cig_any', label: 'jakieś papierosy (18+)', phrases: ['jakąś paczkę papierosów', 'obojętnie jakie fajki'], exactTags: ['papierosy'], partialTags: ['cygaretki', 'tyton'], excludeTags: ['liquid', 'epet', 'alkohol'], requireAge18: true },
    { id: 'cig_light', label: 'lekkie papierosy (18+)', phrases: ['jakieś lżejsze papierosy', 'coś słabszego do palenia'], exactTags: ['papierosy', 'lekkie'], matchAllExact: true, partialTags: ['papierosy', 'mieta'], excludeTags: ['liquid', 'epet', 'alkohol'], requireAge18: true },
    { id: 'cig_strong', label: 'mocne papierosy (18+)', phrases: ['mocne papierosy', 'coś konkretnego do zapalenia'], exactTags: ['papierosy', 'mocne'], matchAllExact: true, partialTags: ['cygaretki', 'papierosy'], excludeTags: ['liquid', 'epet', 'alkohol'], requireAge18: true },
    { id: 'vape_any', label: 'coś z e-petów / vape (18+)', phrases: ['jakiegoś e-peta', 'jednorazówkę z górnej półki'], exactTags: ['epet'], partialTags: ['liquid', 'vape'], excludeTags: ['alkohol', 'papierosy'], requireAge18: true },
    { id: 'malpka_any', label: 'jakąś małpkę (18+)', phrases: ['jakąś setkę z lodówki', 'dowolną małpkę'], exactTags: ['malpka'], partialTags: ['alkohol'], excludeTags: ['vape', 'tyton', 'napoj'], requireAge18: true },
    { id: 'malpka_flavored', label: 'smakową małpkę (18+)', phrases: ['jakąś smakową małpkę', 'setkę o fajnym smaku'], exactTags: ['malpka', 'smakowa'], matchAllExact: true, partialTags: ['malpka'], excludeTags: ['vape', 'tyton', 'napoj'], requireAge18: true },
    { id: 'press_any', label: 'coś do poczytania', phrases: ['jakąś gazetę albo krzyżówkę', 'coś do poczytania na przystanek'], exactTags: ['prasa'], partialTags: ['hobby', 'zdrapka'], excludeTags: ['alkohol', 'tyton'], requireAge18: false },
    { id: 'scratch_any', label: 'jakąś zdrapkę (18+)', phrases: ['dowolną zdrapkę', 'coś na szczęście z gabloty'], exactTags: ['zdrapka'], partialTags: ['krzyzowka'], excludeTags: ['alkohol', 'tyton'], requireAge18: true },
    { id: 'fire_any', label: 'coś do ognia', phrases: ['coś do rozpalenia', 'zapalniczkę albo zapałki'], exactTags: ['ogien'], partialTags: ['akcesoria'], excludeTags: ['tyton', 'alkohol'], requireAge18: false },
    { id: 'ticket_any', label: 'jakiś bilet na autobus', phrases: ['jakiś bilet komunikacji', 'bilet na przejazd'], exactTags: ['bilet'], partialTags: ['drobne'], excludeTags: ['prasa', 'alkohol'], requireAge18: false },
    { id: 'hygiene_care', label: 'coś higienicznego / z apteczki', phrases: ['coś z drobiazgów higienicznych', 'chusteczki, pomadkę albo plasterki'], exactTags: ['higiena'], partialTags: ['domowe', 'drobne'], excludeTags: ['alkohol', 'tyton', 'jedzenie'], requireAge18: false },
    { id: 'school_post', label: 'coś biurowego lub pocztowego', phrases: ['coś do pisania, zeszyt albo kopertę', 'jakiś drobiazg szkolno-biurowy'], exactTags: ['biurowe'], partialTags: ['poczta', 'prasa'], excludeTags: ['alkohol', 'tyton', 'jedzenie'], requireAge18: false },
    { id: 'bag_any', label: 'reklamówkę (pod ladą)', phrases: ['jakąś reklamówkę do spakowania', 'siatkę z pod lady'], exactTags: ['torba'], partialTags: ['pod_lada'], excludeTags: ['alkohol', 'tyton'], requireAge18: false },
    { id: 'tech_any', label: 'coś z elektroniki / GSM (pod ladą)', phrases: ['coś do telefonu z pod lady', 'jakiś gadżet GSM albo kabelek'], exactTags: ['gsm'], partialTags: ['elektronika'], excludeTags: ['alkohol', 'tyton', 'jedzenie'], requireAge18: false },
    { id: 'hobby_any', label: 'coś retro lub do zabawy (pod ladą)', phrases: ['coś fajnego na nudę', 'jakiś gadżet retro albo karty z pod lady'], exactTags: ['hobby'], partialTags: ['retro', 'prasa'], excludeTags: ['alkohol', 'tyton', 'jedzenie'], requireAge18: false },
    { id: 'everyday_any', label: 'coś praktycznego do domu/auta', phrases: ['coś praktycznego z kramu pod ladą', 'jakiś przydatny drobiazg do domu lub auta'], exactTags: ['domowe', 'pod_lada'], matchAllExact: true, partialTags: ['akcesoria', 'pogoda'], excludeTags: ['alkohol', 'tyton', 'jedzenie'], requireAge18: false }
  ]);

  const REQUEST_TEMPLATE_MAP = new Map(REQUEST_TEMPLATES.map((t) => [t.id, t]));

  function evaluateProductMatch(reqItem, prod) {
    if (!reqItem || !prod) {
      return { grade: 'red', label: 'Nietrafione', repDelta: -1, reason: 'Tego klient wcale nie zamawiał!' };
    }
    const pTags = Array.isArray(prod.tags) ? prod.tags : [];
    const hasTag = (t) => pTags.indexOf(t) >= 0;

    if (reqItem.kind === 'exact' || (!reqItem.kind && reqItem.prodId)) {
      if (prod.id === reqItem.prodId) {
        return { grade: 'green', label: 'Idealnie!', repDelta: 0, reason: 'Dokładnie to, o co prosił klient.' };
      }
      const targetProd = PRODUCT_MAP.get(reqItem.prodId);
      if (targetProd && targetProd.cat === prod.cat && Boolean(targetProd.age18) === Boolean(prod.age18)) {
        return { grade: 'yellow', label: 'Pół na pół', repDelta: 0, reason: `To nie dokładnie ${targetProd.shortName}, ale klient może przymknąć oko.` };
      }
      return { grade: 'red', label: 'Zły towar!', repDelta: -1, reason: 'Tego klient wcale nie chciał!' };
    }

    const tpl = reqItem.templateId ? REQUEST_TEMPLATE_MAP.get(reqItem.templateId) : reqItem;
    const exactTags = (tpl && tpl.exactTags) || reqItem.exactTags || [];
    const partialTags = (tpl && tpl.partialTags) || reqItem.partialTags || [];
    const excludeTags = (tpl && tpl.excludeTags) || reqItem.excludeTags || [];
    const matchAll = Boolean((tpl && tpl.matchAllExact) || reqItem.matchAllExact);
    const minSweet = (tpl && tpl.minSweetness) || reqItem.minSweetness || 0;
    const partialIfLowSweet = Boolean(tpl && tpl.partialIfLowSweet);

    for (let i = 0; i < excludeTags.length; i++) {
      if (hasTag(excludeTags[i])) return { grade: 'red', label: 'Nietrafione!', repDelta: -1, reason: 'To zupełnie nie to, o co prosił klient!' };
    }

    const exactHit = exactTags.length > 0 && (matchAll ? exactTags.every(hasTag) : exactTags.some(hasTag));
    if (exactHit) {
      if (minSweet > 0 && (prod.sweetness || 0) < minSweet) {
        if (partialIfLowSweet || (prod.sweetness || 0) >= 1) return { grade: 'yellow', label: 'Średnio pasuje', repDelta: 0, reason: 'Trochę mało słodkie, ale ujdzie.' };
        return { grade: 'red', label: 'Nietrafione!', repDelta: -1, reason: 'To wcale nie jest słodkie!' };
      }
      return { grade: 'green', label: 'Idealnie!', repDelta: 0, reason: 'Świetne dopasowanie do prośby klienta.' };
    }

    if (partialTags.some(hasTag)) return { grade: 'yellow', label: 'Średnio pasuje', repDelta: 0, reason: 'Tak pół na pół — klient średnio zadowolony, ale bierze.' };
    return { grade: 'red', label: 'Nietrafione!', repDelta: -1, reason: 'Tego klient w ogóle nie chciał!' };
  }

  // =========================================================================
  // 6. DRZEWKO 28 ULEPSZEŃ (2 NOWE TANIE LICENCJE + 26 STARYCH NIENARUSZONYCH)
  // =========================================================================
  const UPGRADE_CATEGORIES = Object.freeze([
    { id: 'towar',     label: 'Licencje i Towar' },
    { id: 'sprzet',    label: 'Sprzęt i Ergonomia' },
    { id: 'logistyka', label: 'Logistyka i Paczki' },
    { id: 'wizerunek', label: 'Wizerunek i Ruch' }
  ]);

  const UPGRADES = Object.freeze([
    // --- NOWE TANIE LICENCJE STARTOWE (v3.6) ---
    { id: 'lic_basic_desk', cat: 'towar', name: 'Ekspozytor: Drobiazgi przy Kasie', costGr: 4500, icon: 'box', desc: 'Stawia ekspozytor na lewym blacie lady: Plastry, Miętówki, Pomadka, Chusteczki nawilżane, Koperta i Żelki Mini.' },
    { id: 'lic_basic_pantry', cat: 'towar', name: 'Stojak Podstawowy: Artykuły Codzienne', costGr: 6500, icon: 'box', desc: 'Otwiera nowy Stojak po prawej [6]: Soczek 200ml, Herbatniki, Chrupki, Draże, Kajzerka i Zeszyt A5 (+6 wolnych półek).' },

    // --- DOTYCHCZASOWE 26 ULEPSZEŃ (100% BEZ ZMIAN) ---
    { id: 'lic_cigs_plus', cat: 'towar', name: 'Rozszerzony Tytoń (18+)', costGr: 10500, icon: 'box', desc: 'Odblokowuje Papierosy Slim i Zielone Klik na górnej półce.' },
    { id: 'lic_under_bulk', cat: 'towar', name: 'Magazyn Pod Ladą (Środek)', costGr: 11500, icon: 'box', desc: 'Odblokowuje w środkowym dole [S]: Zgrzewkę Wody 6× i Klej Błyskawiczny.' },
    { id: 'lic_press_scratch', cat: 'towar', name: 'Zdrapki (18+) i Pełna Prasa', costGr: 12000, icon: 'news', desc: 'Odblokowuje 2 Zdrapki (z wygranymi do wypłaty!), Magazyn Moto, Baterie AA i Długopisy.' },
    { id: 'lic_night_food', cat: 'towar', name: 'Spiżarnia Nocna (Prawy Dół)', costGr: 13000, icon: 'box', desc: 'Odblokowuje w Prawym Dole pod ladą: Zupkę Chińską Ostrą, Kabanosy i Ogórki Kiszone.' },
    { id: 'lic_bakery', cat: 'towar', name: 'Strefa Ciepła: Pączki i Hot-Dogi', costGr: 14000, icon: 'coffee', desc: 'Dodaje na Nowym Regale [R] świeże Pączki z Lukrem oraz Hot-Dogi z Rolki.' },
    { id: 'lic_everyday', cat: 'towar', name: 'Kram Osiedlowy (Prawy Dół)', costGr: 15000, icon: 'box', desc: 'Odblokowuje w Prawym Dole pod ladą: Parasol Składany, Okulary, Kłódkę i Choinkę Zapachową.' },
    { id: 'lic_alcohol_plus', cat: 'towar', name: 'Smakowe Małpki i Energetyki', costGr: 15500, icon: 'fridge', desc: 'Dodaje Wiśniówkę, Orzechówkę, Energetyk Klasyk/Zero (18+) i Sok Pomarańczowy.' },
    { id: 'lic_retro_hobby', cat: 'towar', name: 'Skarby Retro & Gry (Lewy Dół)', costGr: 16500, icon: 'spark', desc: 'Odblokowuje w Lewym Dole pod ladą: Talię Kart, Kasetę C60, Kostkę 3×3 i Komiks Osiedlowy.' },
    { id: 'lic_snacks', cat: 'towar', name: 'Nowy Regał: Przekąski i Yerba', costGr: 17000, icon: 'box', desc: 'Otwiera prawy segment półek [R]: Chipsy, Orzeszki, Paluszki, Czekoladę 100g i Yerba Mate.' },
    { id: 'lic_tech', cat: 'towar', name: 'Kącik GSM pod Ladą (Lewy Dół)', costGr: 22000, icon: 'spark', desc: 'Odblokowuje w Lewym Dole wysokomarżowe akcesoria: Kabel USB-C, Powerbank, Słuchawki i Starter SIM.' },
    { id: 'lic_premium18', cat: 'towar', name: 'Gablota Premium 18+', costGr: 24500, icon: 'spark', desc: 'Dodaje Cygaretki Waniliowe na Nowym Regale oraz Woreczki Nikotynowe w Prawym Dole.' },
    { id: 'lic_vape', cat: 'towar', name: 'Strefa Vape (E-pety i Liquidy)', costGr: 26500, icon: 'spark', desc: 'Odblokowuje 3 smaki E-petów i 3 Liquidy na górnej półce 18+.' },
    { id: 'eq_coffee', cat: 'towar', name: 'Ekspres do Kawy i Herbaty', costGr: 31000, icon: 'coffee', desc: 'Stawia ekspres po prawej — Kawa Czarna, Latte i Herbata z Cytryną.' },

    { id: 'eq_wide_scanner', cat: 'sprzet', name: 'Skaner Szerokokątny Pro', costGr: 8500, icon: 'scan', desc: 'Powiększa strefę przeciągania przy skanerze o +65% — szybsze kasowanie towarów!' },
    { id: 'eq_change_helper', cat: 'sprzet', name: 'Kalkulator Reszty LCD', costGr: 11500, icon: 'calc', desc: 'Wyświetlacz kasy dokładnie wylicza wymaganą resztę do wydania w złotówkach i groszach.' },
    { id: 'eq_fast_terminal', cat: 'sprzet', name: 'Terminal 5G Bez Odmów', costGr: 15500, icon: 'card', desc: '2× szybsza autoryzacja karty i brak losowych odrzuceń płatności zbliżeniowej.' },
    { id: 'eq_uv_lamp', cat: 'sprzet', name: 'Lampa UV Banku Mecepy', costGr: 16500, icon: 'spark', desc: 'W Lupie uruchamia raport UV odróżniający fałszywki od naderwanych oryginałów (+1 ekstra Renomy).' },
    { id: 'eq_scanner', cat: 'sprzet', name: 'Integracja Skaner → Kasa', costGr: 21000, icon: 'scan', desc: 'Po zeskanowaniu towarów pozwala jednym klikiem (Spacja) przepisać sumę na kasę/terminal.' },
    { id: 'eq_auto_change', cat: 'sprzet', name: 'Dyspenser Reszty PRO', costGr: 26500, icon: 'calc', desc: 'Dodaje w szufladzie przycisk „Dobierz resztę”, który automatycznie układa idealne nominały!' },

    { id: 'eq_fast_restock', cat: 'logistyka', name: 'Karta Hurtownika (-10%) + Wykładanie', costGr: 11500, icon: 'truck', desc: 'Stały rabat -10% w Hurtowni oraz rozkładanie całego kartonu towaru jednym kliknięciem.' },
    { id: 'eq_parcels_pro', cat: 'logistyka', name: 'Magazyn Paczek PRO (12 slotów)', costGr: 14500, icon: 'parcel', desc: 'Rozbudowuje lewy regał paczek do 12 miejsc, podświetla paczkę po kodzie i podnosi prowizję (6,50 / 7,00 zł).' },
    { id: 'eq_warehouse_xl', cat: 'logistyka', name: 'Powiększone Zaplecze (10 kartonów)', costGr: 19500, icon: 'truck', desc: 'Zwiększa pojemność dostaw z 6 do 10 kartonów i dokłada kolejne -5% rabatu w Hurtowni!' },

    { id: 'eq_pricelist', cat: 'wizerunek', name: 'Ekran dla Klienta + Paragon', costGr: 8000, icon: 'list', desc: 'Wyświetla ceny zeskanowanych pozycji na kasie i podnosi napiwki o +15%.' },
    { id: 'eq_hydro_glass', cat: 'wizerunek', name: 'Powłoka Hydrofobowa Szyby', costGr: 10000, icon: 'spark', desc: 'Szyba w okienku brudzi się o 55% wolniej (również w deszczu) — łatwiejszy bonus Renomy!' },
    { id: 'eq_hifi_radio', cat: 'wizerunek', name: 'Kolumny Unitra Hi-Fi', costGr: 13500, icon: 'spark', desc: 'Gdy gra Radio PRL, klienci dają +10% napiwków, a co 3 obsłużona osoba dokłada +1 Renomy!' },
    { id: 'eq_led_sign', cat: 'wizerunek', name: 'Szyld LED „KIOSK MECEPY”', costGr: 21500, icon: 'neon', desc: 'Rozświetla witrynę po zmroku, przyciąga bogatszych klientów (Poz. 3–4) i +20% napiwków.' }
  ]);

  const UPGRADE_MAP = new Map(UPGRADES.map((u) => [u.id, u]));

  // =========================================================================
  // 7. KATALOG 12 OZDOB WYSTROJU KIOSKU
  // =========================================================================
  const DECORATION_CATEGORIES = Object.freeze([
    { id: 'all',    label: 'Wszystkie' },
    { id: 'rosliny', label: 'Rośliny' },
    { id: 'swiatlo', label: 'Światło & Neon' },
    { id: 'klimat',  label: 'Klimat PRL & Gadżety' }
  ]);

  const DECORATIONS = Object.freeze([
    { id: 'dec_calendar_prl', cat: 'klimat', name: 'Zrywany Kalendarz PRL', costGr: 3200, spot: 'Lewy słupek przy okienku', desc: 'Klasyczny kalendarz ścienny z aktualnym dniem zmiany. (+2% napiwków)' },
    { id: 'dec_cactus', cat: 'rosliny', name: 'Kaktus Kolumnowy w Doniczce', costGr: 3500, spot: 'Lada obok Radia PRL', desc: 'Soczysty zielony kaktus w terakotowej doniczce z małym kwiatkiem na czubku. (+2% napiwków)' },
    { id: 'dec_prl_pennant', cat: 'klimat', name: 'Proporczyk Osiedlowy', costGr: 4000, spot: 'Prawy słupek przy okienku', desc: 'Złoto-bordowy proporczyk pamiątkowy z frędzlami. (+2% napiwków)' },
    { id: 'dec_coffee_plant', cat: 'rosliny', name: 'Krzaczek Kawy w Doniczce', costGr: 4800, spot: 'Półka nad lodówką / ekspresem', desc: 'Lśniące ciemnozielone liście kawowca w ceramicznej osłonce. (+2% napiwków)' },
    { id: 'dec_poster_retro', cat: 'klimat', name: 'Plakat „Synth ’89”', costGr: 5000, spot: 'Boazeria po prawej od okienka', desc: 'Retro plakat z zachodzącym słońcem i siatką neonową na boazerii. (+2% napiwków)' },
    { id: 'dec_ivy', cat: 'rosliny', name: 'Bluszcz Pnący nad Oknem', costGr: 5500, spot: 'Górna rama okienka', desc: 'Gęste pnącze bluszczu zwieszające się nad okienkiem kasowym. (+2% napiwków)' },
    { id: 'dec_plush_bear', cat: 'klimat', name: 'Pluszowy Miś Maskotka', costGr: 6000, spot: 'Na półce nad radiem', desc: 'Urocza maskotka pilnująca utargu z uśmiechem. (+2% napiwków)' },
    { id: 'dec_maneki', cat: 'klimat', name: 'Machający Kotek Szczęścia', costGr: 6500, spot: 'Lada na prawo od tacki', desc: 'Złoty Maneki-Neko nieustannie machający łapką na bogaty utarg! (+2% napiwków)' },
    { id: 'dec_fairy_lights', cat: 'swiatlo', name: 'Girlanda Lampek LED', costGr: 7500, spot: 'Pod górną szafką i okienkiem', desc: 'Ciepłe, delikatnie migoczące światełka robiące klimat po zmierzchu. (+2% napiwków)' },
    { id: 'dec_lava_lamp', cat: 'swiatlo', name: 'Lampa Lawa Retro', costGr: 8500, spot: 'Obok Radia PRL', desc: 'Hipnotyzująca fioletowo-pomarańczowa lampa lawa z unoszącymi się bąblami. (+2% napiwków)' },
    { id: 'dec_fishbowl', cat: 'klimat', name: 'Mini Akwarium ze Złotą Rybką', costGr: 11000, spot: 'Lada po lewej od radia', desc: 'Szklana kula z roślinką, bąbelkami powietrza i pływającą złotą rybką! (+2% napiwków)' },
    { id: 'dec_neon_open', cat: 'swiatlo', name: 'Neon „OTWARTE” w Oknie', costGr: 13000, spot: 'Lewy dolny róg szyby okienka', desc: 'Świecący różowo-cyjanowy neon widoczny z przystanku autobusowego. (+2% napiwków)' }
  ]);

  const DECORATION_MAP = new Map(DECORATIONS.map((d) => [d.id, d]));

  function hasDecoration(session, decId) {
    return Boolean(session && Array.isArray(session.decorations) && session.decorations.indexOf(decId) >= 0);
  }

  function isDecorationActive(session, decId) {
    return Boolean(session && Array.isArray(session.activeDecorations) && session.activeDecorations.indexOf(decId) >= 0);
  }

  function buyDecoration(session, decId) {
    const d = DECORATION_MAP.get(decId);
    if (!d) return { ok: false, reason: 'Nieznana ozdoba.' };
    if (hasDecoration(session, decId)) return { ok: false, reason: 'Masz już tę ozdobę w sklepie.' };
    if (session.moneyGr < 0) return { ok: false, reason: 'Najpierw wyjdź z debetu, zanim kupisz ozdoby!' };
    if (session.moneyGr < d.costGr) return { ok: false, reason: `Brakuje ${formatPln(d.costGr - session.moneyGr)}.` };

    session.moneyGr -= d.costGr;
    if (!Array.isArray(session.decorations)) session.decorations = [];
    if (!Array.isArray(session.activeDecorations)) session.activeDecorations = [];
    session.decorations.push(decId);
    if (session.activeDecorations.indexOf(decId) < 0) session.activeDecorations.push(decId);
    return { ok: true, decoration: d };
  }

  function toggleDecoration(session, decId) {
    if (!hasDecoration(session, decId)) return { ok: false, active: false };
    if (!Array.isArray(session.activeDecorations)) session.activeDecorations = [];
    const idx = session.activeDecorations.indexOf(decId);
    if (idx >= 0) { session.activeDecorations.splice(idx, 1); return { ok: true, active: false }; }
    session.activeDecorations.push(decId);
    return { ok: true, active: true };
  }

  function getDecorationTipMult(session) {
    const count = (session && Array.isArray(session.activeDecorations)) ? session.activeDecorations.length : 0;
    return 1 + Math.min(0.24, count * 0.02);
  }

  // =========================================================================
  // 8. RENOMA, FALE RUCHU, KOSZTY STAŁE, PODATEK I ANTY-EXPLOIT
  // =========================================================================
  const REPUTATION_TIERS = Object.freeze([
    { id: 'bad',   min: 0,  max: 24,  label: 'Podejrzana buda', color: '#ef4444', spawnMult: 1.40, tipMult: 0.45, richChance: 0.05 },
    { id: 'mid',   min: 25, max: 44,  label: 'Średnia opinia',  color: '#f59e0b', spawnMult: 1.15, tipMult: 0.80, richChance: 0.16 },
    { id: 'good',  min: 45, max: 74,  label: 'Solidny kiosk',   color: '#22c55e', spawnMult: 1.00, tipMult: 1.00, richChance: 0.30 },
    { id: 'elite', min: 75, max: 100, label: 'Kultowy kiosk',   color: '#38bdf8', spawnMult: 0.82, tipMult: 1.35, richChance: 0.50 }
  ]);

  function getReputationTier(rep) {
    const r = clamp(Math.round(Number(rep) || 0), 0, 100);
    for (let i = 0; i < REPUTATION_TIERS.length; i++) {
      if (r >= REPUTATION_TIERS[i].min && r <= REPUTATION_TIERS[i].max) return REPUTATION_TIERS[i];
    }
    return REPUTATION_TIERS[2];
  }

  function rollNextSpawnDelay(session, eventMult = 1.0) {
    const repTier = getReputationTier((session && session.reputation) || 50);
    const marginSpec = getMarginSpec(session);
    const dayRatio = clamp(((session && session.dayTimeSec) || 0) / Math.max(1, (session && session.dayDurationSec) || 420), 0, 1);

    let waveMult = 1.0;
    if (dayRatio >= 0.04 && dayRatio <= 0.20) waveMult = 0.74;
    else if (dayRatio >= 0.62 && dayRatio <= 0.82) waveMult = 0.78;
    else if (dayRatio >= 0.30 && dayRatio <= 0.52) waveMult = 1.08;

    const mult = (repTier.spawnMult || 1.0) * (marginSpec.spawnMult || 1.0) * waveMult * (Number(eventMult) || 1.0);
    const r = Math.random();
    let baseSec;
    if (r < 0.32) baseSec = 5 + Math.random() * 7;
    else if (r < 0.78) baseSec = 13 + Math.random() * 14;
    else baseSec = 28 + Math.random() * 20;
    return clamp(baseSec * mult, 4, 56);
  }

  function getStreakBonusInfo(streak) {
    const s = Math.max(0, Math.floor(Number(streak) || 0));
    const tipBoostPct = Math.min(35, s * 7);
    return { streak: s, tipMult: 1 + tipBoostPct / 100, tipBoostPct };
  }

  function getDailyRentGr(session) {
    const diff = getDifficultySpec(session);
    const upgs = (session && Array.isArray(session.upgrades)) ? session.upgrades : [];
    let towarCount = 0;
    for (let i = 0; i < upgs.length; i++) {
      const u = UPGRADE_MAP.get(upgs[i]);
      if (u && u.cat === 'towar') towarCount++;
    }
    const dayNum = Math.max(1, Number(session && session.day) || 1);
    const inflationGr = dayNum > 5 ? Math.min(2000, (dayNum - 5) * 140) : 0;
    const raw = 2000 + towarCount * 250 + inflationGr;
    return Math.round(raw * (diff.rentMult || 1.0));
  }

  function getHighRevenueTaxGr(session) {
    const dayNum = Math.max(1, Number(session && session.day) || 1);
    const revGr = Math.max(0, Number(session && session.dayStats && session.dayStats.revenueGr) || 0);
    if (dayNum < 6 || revGr <= 30000) return 0;
    return Math.round((revGr - 30000) * 0.10);
  }

  function getDebtInterestGr(session) {
    const bal = Number(session && session.moneyGr) || 0;
    if (bal >= 0) return 0;
    return Math.min(3000, Math.max(100, Math.round(Math.abs(bal) * 0.05)));
  }

  function getProgressiveMinorFineChance(minorCountToday) {
    if (minorCountToday <= 1) return 0.20;
    if (minorCountToday === 2) return 0.50;
    return 0.85;
  }

  function evaluateChargedPrice(actualGr, chargedGr, isMinorBonus = false, minCostGr = 0) {
    const targetGr = isMinorBonus ? Math.round(actualGr * 1.60) : actualGr;
    const diff = chargedGr - targetGr;

    if (chargedGr <= 0) {
      return { status: 'invalid', accepted: false, repDelta: 0, breaksStreak: false, remark: 'Najpierw nabij kwotę ze skanera na kasę!' };
    }
    if (diff === 0) {
      return { status: 'exact', accepted: true, repDelta: 1, breaksStreak: false, remark: 'Wszystko się zgadza co do grosza.' };
    }
    if (diff < 0) {
      const discountRatio = (targetGr - chargedGr) / Math.max(1, targetGr);
      const fairDiscount = discountRatio <= 0.16 && chargedGr >= Math.round(minCostGr);
      return {
        status: 'under',
        accepted: true,
        repDelta: fairDiscount ? 1 : 0,
        breaksStreak: false,
        remark: fairDiscount ? 'O, jaka miła promocja! Biorę!' : 'O, prawie za darmo? Biorę bez pytania!'
      };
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
      remark: `Że ile?! Powinno być ${formatPln(targetGr)}, nie ${formatPln(chargedGr)}!`
    };
  }

  function evaluateChange(expectedChangeGr, givenChangeGr, clientStrict = false, difficultyId = 'normal') {
    const diffSpec = getDifficultySpec(difficultyId);
    const tol = clientStrict ? 0 : (diffSpec.changeTolGr !== undefined ? diffSpec.changeTolGr : 2);
    const diff = givenChangeGr - expectedChangeGr;
    if (diff === 0) return { ok: true, status: 'exact', repDelta: 1, breaksStreak: false, remark: expectedChangeGr === 0 ? 'Odliczone co do grosza, dzięki!' : 'Dzięki, co do grosza!' };
    if (diff > 0) return { ok: true, status: 'overpaid', repDelta: 1, breaksStreak: false, lossGr: diff, remark: 'O, reszty aż za dużo, dzięki!' };
    const shortBy = -diff;
    if (shortBy <= tol) return { ok: true, status: 'grosik_ok', repDelta: 0, breaksStreak: false, remark: 'A, grosika mogę darować!' };
    if (shortBy <= 100) return { ok: false, status: 'short_retry', repDelta: -3, breaksStreak: true, remark: `Brakuje jeszcze ${formatPln(shortBy)} reszty!` };
    return { ok: false, status: 'short_angry', repDelta: -6, breaksStreak: true, remark: `Panie! Gdzie moje ${formatPln(shortBy)} reszty?!` };
  }

  // =========================================================================
  // 9. PACZKI (ODBIÓR + NADAWANIE), DATY, POJEMNOŚĆ DOSTAW I ULEPSZENIA
  // =========================================================================
  function getParcelSlotCap(session) {
    return hasUpgrade(session, 'eq_parcels_pro') ? 12 : 8;
  }

  function getDeliveryCap(session) {
    return hasUpgrade(session, 'eq_warehouse_xl') ? 10 : 6;
  }

  function getWindowDirtGainMult(session) {
    return hasUpgrade(session, 'eq_hydro_glass') ? 0.45 : 1.0;
  }

  function getScannerHitboxBonus(session) {
    return hasUpgrade(session, 'eq_wide_scanner') ? 54 : 0;
  }

  function makeRandomParcelCode(usedSet) {
    let code = '';
    for (let guard = 0; guard < 50; guard++) {
      code = String(Math.floor(1000 + Math.random() * 9000));
      if (!usedSet || !usedSet.has(code)) break;
    }
    if (usedSet) usedSet.add(code);
    return code;
  }

  function getOccupiedParcelSlots(session) {
    const occ = new Set();
    const list = (session && Array.isArray(session.parcels)) ? session.parcels : [];
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p || p.pickedUp) continue;
      if (typeof p.slotIndex === 'number' && p.slotIndex >= 0) occ.add(p.slotIndex);
    }
    return occ;
  }

  function getFreeParcelSlotIndices(session) {
    const cap = getParcelSlotCap(session);
    const occ = getOccupiedParcelSlots(session);
    const free = [];
    for (let i = 0; i < cap; i++) {
      if (!occ.has(i)) free.push(i);
    }
    return free;
  }

  function getParcelInSlot(session, slotIdx) {
    const list = (session && Array.isArray(session.parcels)) ? session.parcels : [];
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p && !p.pickedUp && p.slotIndex === slotIdx) return p;
    }
    return null;
  }

  function normalizeParcelSlots(session) {
    if (!session || !Array.isArray(session.parcels)) return;
    const cap = getParcelSlotCap(session);
    const used = new Set();
    session.parcels.forEach((p) => {
      if (!p) return;
      if (!p.direction) p.direction = 'pickup';
      if (p.pickedUp) return;
      if (typeof p.slotIndex === 'number' && p.slotIndex >= 0 && p.slotIndex < cap && !used.has(p.slotIndex)) {
        used.add(p.slotIndex);
      } else {
        let freeIdx = -1;
        for (let i = 0; i < cap; i++) {
          if (!used.has(i)) { freeIdx = i; break; }
        }
        if (freeIdx >= 0) { p.slotIndex = freeIdx; used.add(freeIdx); }
        else p.pickedUp = true;
      }
    });
  }

  function generateParcelsForDay(session) {
    const cap = getParcelSlotCap(session);
    const pickupCount = Math.max(3, cap - 3);
    const pColors = ['#b5835a', '#9c6f44', '#c6996c', '#8a613b', '#ad7d51'];
    const used = new Set();
    const out = [];
    for (let i = 0; i < pickupCount; i++) {
      out.push({
        id: `prc_${session.nextParcelId++}`,
        code: makeRandomParcelCode(used),
        decoyCode: '',
        color: pColors[i % pColors.length],
        direction: 'pickup',
        city: '',
        slotIndex: i,
        pickedUp: false,
        verified: false
      });
    }
    return out;
  }

  function placeOutgoingParcelInSlot(session, parcelData, slotIndex) {
    const cap = getParcelSlotCap(session);
    if (slotIndex < 0 || slotIndex >= cap) return { ok: false, reason: 'Ten slot wymaga Magazynu Paczek PRO!' };
    if (getParcelInSlot(session, slotIndex)) return { ok: false, reason: 'To miejsce na regale jest już zajęte!' };

    const pObj = {
      id: `prc_${session.nextParcelId++}`,
      code: String(parcelData.code || '0000'),
      decoyCode: String(parcelData.code || '0000'),
      color: '#1d4ed8',
      direction: 'send',
      city: String(parcelData.city || 'Katowice'),
      slotIndex,
      pickedUp: false,
      verified: true
    };
    session.parcels.push(pObj);
    return { ok: true, parcel: pObj };
  }

  function assignParcelDecoyCodes(parcels, targetParcelId) {
    const used = new Set();
    const target = parcels.find((p) => p.id === targetParcelId);
    if (target) used.add(target.code);

    parcels.forEach((p) => {
      if (p.pickedUp || p.direction === 'send') return;
      p.decoyCode = p.id === targetParcelId ? p.code : makeRandomParcelCode(used);
    });
  }

  function clearParcelDecoyCodes(parcels) {
    parcels.forEach((p) => {
      if (p.direction === 'send') return;
      p.decoyCode = '';
      p.verified = false;
    });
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
  // 10. USTAWIENIA, REKORDY, SESJA, HURTOWNIA I MIGRACJA ZAPISÓW (v9)
  // =========================================================================
  const DEFAULT_SETTINGS = Object.freeze({
    radioEnabled: true,
    radioStation: 0,
    masterVolume: 0.72,
    radioVolume: 0.56,
    edgePanning: true,
    edgePanHover: true,
    showPriceTags: true,
    graphicsQuality: 'ultra'
  });

  function loadSettings() {
    try {
      const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      const m = Object.assign({}, DEFAULT_SETTINGS, raw && typeof raw === 'object' ? raw : {});
      m.masterVolume = clamp(Number(m.masterVolume) || 0.72, 0, 1);
      m.radioVolume = clamp(m.radioVolume !== undefined ? Number(m.radioVolume) : 0.56, 0, 1);
      m.radioEnabled = m.radioEnabled !== false;
      m.edgePanning = m.edgePanning !== false;
      m.edgePanHover = m.edgePanHover !== false;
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

  function getWholesaleDiscountPct(session) {
    let pct = 0;
    if (hasUpgrade(session, 'eq_fast_restock')) pct += 10;
    if (hasUpgrade(session, 'eq_warehouse_xl')) pct += 5;
    return pct;
  }

  function getWholesalePackCostGr(session, prodOrId) {
    const p = typeof prodOrId === 'string' ? findProductDef(prodOrId) : prodOrId;
    if (!p) return 0;
    const discMult = 1 - getWholesaleDiscountPct(session) / 100;
    const mktMult = (session && session.market && session.market.wholesaleMods && Number(session.market.wholesaleMods[p.id])) || 1.0;
    return Math.max(100, Math.round(p.packCostGr * discMult * mktMult));
  }

  function createEmptyDayStats() {
    return {
      served: 0,
      perfectServed: 0,
      dismissedNoStock: 0,
      revenueGr: 0,
      tipsGr: 0,
      wholesaleSpentGr: 0,
      electricityGr: 0,
      taxGr: 0,
      debtInterestGr: 0,
      finesGr: 0,
      parcelFeesGr: 0,
      scratchPayoutsGr: 0,
      scratchPayoutsCount: 0,
      overchargeCount: 0,
      fakesCaught: 0,
      fakesMissed: 0,
      minorsStopped: 0,
      minorsServed: 0,
      rethinkCount: 0,
      addOnCount: 0,
      scannedItems: 0,
      parcelsPicked: 0,
      parcelsSent: 0,
      topupsSold: 0,
      exchangesDone: 0,
      creditGivenGr: 0,
      creditRepaidGr: 0,
      challengeRewardGr: 0
    };
  }

  function createSession(difficultyId = 'normal') {
    const stock = {};
    const allProds = (window.KioskProdukty && typeof window.KioskProdukty.getAllProducts === 'function')
      ? window.KioskProdukty.getAllProducts()
      : PRODUCTS;
    allProds.forEach((p) => {
      stock[p.id] = p.unlockUpgrade === null ? Math.min(8, p.packSize) : 0;
    });

    const diff = getDifficultySpec(difficultyId);
    const session = {
      version: 9,
      difficulty: diff.id,
      marginMode: 'normal',
      day: 1,
      date: Object.assign({}, START_DATE),
      dayEvent: 'normal',
      phase: 'open',
      dayTimeSec: 0,
      dayDurationSec: DAY_DURATION_SEC,
      moneyGr: 19500,
      reputation: 52,
      streak: 0,
      bestStreak: 0,
      cleanWindowBonusTick: 0,
      hifiBonusTick: 0,
      windowDirt: 0.08,
      shutterJammed: false,
      receiptJammed: false,
      weather: 'clear',
      lightsOverride: null,
      hitOfDayProdId: null,
      creditTabs: {},
      market: { wholesaleMods: {}, retailMods: {} },
      dailyChallenge: rollDailyChallenge(1),
      upgrades: [],
      decorations: [],
      activeDecorations: [],
      stock,
      deliveries: [],
      parcels: [],
      nextDeliveryId: 1,
      nextParcelId: 1,
      _seenSpecialToday: [],
      _regularVisits: {},
      _lastRegularId: null,
      dayStats: createEmptyDayStats(),
      totalStats: {
        served: 0,
        revenueGr: 0,
        fakesCaught: 0,
        minorsStopped: 0,
        parcelsGiven: 0,
        parcelsSent: 0,
        topupsSold: 0
      }
    };

    session.market = rollDailyMarket(session);
    session.parcels = generateParcelsForDay(session);
    return session;
  }

  function setHitOfDay(session, prodId) {
    if (!session) return { ok: false, reason: 'Brak sesji.' };
    if (!prodId) { session.hitOfDayProdId = null; return { ok: true, prod: null }; }
    const p = findProductDef(prodId);
    if (!p || !isProductUnlocked(session, prodId)) return { ok: false, reason: 'Ten produkt nie jest jeszcze odblokowany.' };
    session.hitOfDayProdId = p.id;
    return { ok: true, prod: p };
  }

  function buyUpgrade(session, upgId) {
    const u = UPGRADE_MAP.get(upgId);
    if (!u) return { ok: false, reason: 'Nieznane ulepszenie.' };
    if (hasUpgrade(session, upgId)) return { ok: false, reason: 'To ulepszenie jest już kupione.' };
    if (session.moneyGr < 0) return { ok: false, reason: 'Jesteś na minusie — najpierw spłać debet, zanim kupisz ulepszenia!' };
    if (session.moneyGr < u.costGr) return { ok: false, reason: `Brakuje ${formatPln(u.costGr - session.moneyGr)}.` };

    session.moneyGr -= u.costGr;
    session.upgrades.push(upgId);

    const allProds = (window.KioskProdukty && typeof window.KioskProdukty.getAllProducts === 'function')
      ? window.KioskProdukty.getAllProducts()
      : PRODUCTS;
    allProds.forEach((p) => {
      if (p.unlockUpgrade === upgId) session.stock[p.id] = (session.stock[p.id] || 0) + 4;
    });

    if (upgId === 'eq_parcels_pro') {
      normalizeParcelSlots(session);
      const freeSlots = getFreeParcelSlotIndices(session);
      const used = new Set(session.parcels.map((x) => x.code));
      const pColors = ['#b5835a', '#9c6f44', '#c6996c', '#8a613b'];
      const addCount = Math.max(0, Math.min(2, freeSlots.length - 3));
      for (let i = 0; i < addCount; i++) {
        session.parcels.push({
          id: `prc_${session.nextParcelId++}`,
          code: makeRandomParcelCode(used),
          decoyCode: '', color: pick(pColors), direction: 'pickup', city: '',
          slotIndex: freeSlots[i], pickedUp: false, verified: false
        });
      }
    }

    return { ok: true, upgrade: u };
  }

  function orderWholesalePack(session, prodId) {
    const p = findProductDef(prodId);
    if (!p) return { ok: false, reason: 'Nieznany produkt.' };
    if (!isProductUnlocked(session, prodId)) return { ok: false, reason: 'Najpierw odblokuj odpowiednią licencję/półkę.' };
    const cap = getDeliveryCap(session);
    if (session.deliveries.length >= cap) {
      return { ok: false, reason: `Pod ladą nie zmieści się więcej kartonów (maks. ${cap}) — najpierw je rozpakuj!` };
    }

    const finalCostGr = getWholesalePackCostGr(session, p);
    if (session.moneyGr - finalCostGr < DEBT_WHOLESALE_LIMIT_GR) {
      return { ok: false, reason: `Przekroczono limit debetu hurtowni (${formatPln(DEBT_WHOLESALE_LIMIT_GR)}) — sprzedaj najpierw towar na półkach!` };
    }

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
    rec.bestMoneyGr = Math.max(rec.bestMoneyGr, Math.max(0, session.moneyGr));
    rec.bestStreak = Math.max(rec.bestStreak || 0, session.bestStreak || 0, session.streak || 0);
    rec.totalServed += session.dayStats.served;
    rec.totalFakesCaught += session.dayStats.fakesCaught;
    rec.totalMinorsStopped += session.dayStats.minorsStopped;
    saveRecords(rec);

    const courierPickedUpSent = (session.parcels || []).filter((p) => !p.pickedUp && p.direction === 'send').length;

    const rentGr = getDailyRentGr(session);
    const elecGr = Math.round(Number(session.dayStats.electricityGr) || 0);
    const taxGr = getHighRevenueTaxGr(session);
    const interestGr = getDebtInterestGr(session);
    const totalBillsGr = rentGr + elecGr + taxGr + interestGr;

    session.moneyGr -= totalBillsGr;

    session.day += 1;
    session.date = advanceDate(session.date, 1);
    session.phase = 'open';
    session.dayTimeSec = 0;
    session.dayDurationSec = DAY_DURATION_SEC;
    session.lightsOverride = null;
    session.receiptJammed = false;
    session._seenSpecialToday = [];
    session.dayStats = createEmptyDayStats();
    session.dailyChallenge = rollDailyChallenge(session.day);
    session.market = rollDailyMarket(session);

    const pickedEvt = (window.KioskKlienci && typeof window.KioskKlienci.pickDayEvent === 'function')
      ? window.KioskKlienci.pickDayEvent(session.day)
      : { id: 'normal' };
    session.dayEvent = pickedEvt.id || 'normal';

    const r = Math.random();
    session.weather = r < 0.28 ? 'rain' : (r < 0.62 ? 'cloudy' : 'clear');
    const dirtGain = (session.weather === 'rain' ? 0.26 : 0.14) * getWindowDirtGainMult(session);
    session.windowDirt = clamp((session.windowDirt || 0) + dirtGain, 0, 1);
    session.shutterJammed = session.day >= 2 && Math.random() < 0.22;

    session.parcels = generateParcelsForDay(session);
    saveAutosave(session);
    return { rentGr, elecGr, taxGr, interestGr, totalBillsGr, dayEvent: session.dayEvent, courierPickedUpSent };
  }

  function serializeSession(session) {
    return {
      signature: SAVE_SIG,
      schemaVersion: 9,
      savedAt: new Date().toISOString(),
      difficulty: session.difficulty || 'normal',
      marginMode: session.marginMode || 'normal',
      day: session.day,
      date: session.date,
      dayEvent: session.dayEvent || 'normal',
      phase: session.phase === 'report' ? 'report' : 'open',
      dayTimeSec: clamp(Number(session.dayTimeSec) || 0, 0, DAY_DURATION_SEC),
      moneyGr: Math.round(Number(session.moneyGr) || 0),
      reputation: session.reputation,
      streak: session.streak || 0,
      bestStreak: session.bestStreak || 0,
      windowDirt: session.windowDirt,
      shutterJammed: Boolean(session.shutterJammed),
      receiptJammed: Boolean(session.receiptJammed),
      weather: session.weather,
      lightsOverride: session.lightsOverride === undefined ? null : session.lightsOverride,
      hitOfDayProdId: session.hitOfDayProdId || null,
      creditTabs: Object.assign({}, session.creditTabs || {}),
      market: session.market ? {
        wholesaleMods: Object.assign({}, session.market.wholesaleMods || {}),
        retailMods: Object.assign({}, session.market.retailMods || {})
      } : { wholesaleMods: {}, retailMods: {} },
      dailyChallenge: session.dailyChallenge ? Object.assign({}, session.dailyChallenge) : rollDailyChallenge(session.day),
      upgrades: session.upgrades.slice(),
      decorations: Array.isArray(session.decorations) ? session.decorations.slice() : [],
      activeDecorations: Array.isArray(session.activeDecorations) ? session.activeDecorations.slice() : [],
      stock: Object.assign({}, session.stock),
      deliveries: session.deliveries.slice(),
      parcels: session.parcels.slice(),
      nextDeliveryId: session.nextDeliveryId,
      nextParcelId: session.nextParcelId,
      _seenSpecialToday: Array.isArray(session._seenSpecialToday) ? session._seenSpecialToday.slice() : [],
      _regularVisits: session._regularVisits && typeof session._regularVisits === 'object' ? Object.assign({}, session._regularVisits) : {},
      _lastRegularId: session._lastRegularId || null,
      dayStats: Object.assign(createEmptyDayStats(), session.dayStats || {}),
      totalStats: Object.assign({}, session.totalStats)
    };
  }

  function deserializeSession(raw) {
    if (!raw || raw.signature !== SAVE_SIG) {
      return { ok: false, reason: 'Nieprawidłowy plik zapisu Kiosku Mecepy.' };
    }
    const diffId = DIFFICULTY_MAP.has(raw.difficulty) ? raw.difficulty : 'normal';
    const base = createSession(diffId);
    base.marginMode = MARGIN_MAP.has(raw.marginMode) ? raw.marginMode : 'normal';
    base.day = Math.max(1, Number(raw.day) || 1);
    base.date = raw.date && raw.date.y ? Object.assign({}, raw.date) : Object.assign({}, START_DATE);
    base.dayEvent = raw.dayEvent || 'normal';
    base.phase = raw.phase === 'report' ? 'report' : 'open';
    base.dayTimeSec = base.phase === 'report'
      ? DAY_DURATION_SEC
      : clamp(Number(raw.dayTimeSec) || 0, 0, DAY_DURATION_SEC);
    base.moneyGr = Math.round(Number(raw.moneyGr) || 0);
    base.reputation = clamp(Number(raw.reputation) || 50, 0, 100);
    base.streak = Math.max(0, Number(raw.streak) || 0);
    base.bestStreak = Math.max(base.streak, Number(raw.bestStreak) || 0);
    base.windowDirt = clamp(Number(raw.windowDirt) || 0, 0, 1);
    base.shutterJammed = Boolean(raw.shutterJammed);
    base.receiptJammed = Boolean(raw.receiptJammed);
    base.weather = raw.weather || 'clear';
    base.lightsOverride = raw.lightsOverride === true ? true : (raw.lightsOverride === false ? false : null);
    base.hitOfDayProdId = raw.hitOfDayProdId || null;
    base.creditTabs = raw.creditTabs && typeof raw.creditTabs === 'object' ? Object.assign({}, raw.creditTabs) : {};
    base.dailyChallenge = raw.dailyChallenge && raw.dailyChallenge.id
      ? Object.assign({ progress: 0, completed: false, rewarded: false }, raw.dailyChallenge)
      : rollDailyChallenge(base.day);
    base.upgrades = Array.isArray(raw.upgrades) ? raw.upgrades.slice() : [];
    base.decorations = Array.isArray(raw.decorations) ? raw.decorations.slice() : [];
    base.activeDecorations = Array.isArray(raw.activeDecorations) ? raw.activeDecorations.slice() : base.decorations.slice();
    base.stock = Object.assign(base.stock, raw.stock || {});

    PRODUCTS.forEach((p) => {
      if (base.stock[p.id] === undefined) {
        if (p.unlockUpgrade === null) base.stock[p.id] = Math.min(8, p.packSize);
        else if (hasUpgrade(base, p.unlockUpgrade)) base.stock[p.id] = 4;
        else base.stock[p.id] = 0;
      }
    });

    if (raw.market && raw.market.retailMods && raw.market.wholesaleMods) {
      base.market = {
        wholesaleMods: Object.assign({}, raw.market.wholesaleMods),
        retailMods: Object.assign({}, raw.market.retailMods)
      };
    } else {
      base.market = rollDailyMarket(base);
    }

    base.deliveries = Array.isArray(raw.deliveries) ? raw.deliveries.slice() : [];
    if (Array.isArray(raw.parcels) && raw.parcels.filter((p) => !p.pickedUp).length > 0) {
      base.parcels = raw.parcels.map((p, idx) => Object.assign({
        decoyCode: '', verified: false, pickedUp: false, direction: 'pickup', city: '', slotIndex: idx
      }, p));
      normalizeParcelSlots(base);
    } else {
      base.parcels = generateParcelsForDay(base);
    }

    base.nextDeliveryId = Math.max(base.nextDeliveryId, Number(raw.nextDeliveryId) || 1);
    base.nextParcelId = Math.max(base.nextParcelId, Number(raw.nextParcelId) || 1);
    base._seenSpecialToday = Array.isArray(raw._seenSpecialToday) ? raw._seenSpecialToday.slice() : [];
    base._regularVisits = raw._regularVisits && typeof raw._regularVisits === 'object' ? Object.assign({}, raw._regularVisits) : {};
    base._lastRegularId = raw._lastRegularId || null;
    if (raw.dayStats && typeof raw.dayStats === 'object') {
      base.dayStats = Object.assign(createEmptyDayStats(), raw.dayStats);
    }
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
          score: Math.max(0, Math.round(session.moneyGr / 100)) + session.totalStats.served * 15,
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
        difficulty: raw.difficulty || 'normal',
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
    DEBT_WHOLESALE_LIMIT_GR,
    TIP_MULT_CAP,
    ZONES,
    DIFFICULTIES,
    DIFFICULTY_MAP,
    getDifficultySpec,
    MARGIN_MODES,
    MARGIN_MAP,
    getMarginSpec,
    setMarginMode,
    isUnderZone,
    normalizeUnderZone,
    BANKNOTES,
    BANKNOTE_MAP,
    COINS,
    COIN_MAP,
    ALL_DENOMS,
    getAutoChangeDenoms,
    FAKE_DEFECTS,
    BANKNOTE_WEAR_TYPES,
    BANKNOTE_WEAR_MAP,
    TOPUP_OFFERS,
    PARCEL_SEND_CITIES,
    DAILY_CHALLENGES,
    rollDailyChallenge,
    updateDailyChallengeProgress,
    PRODUCTS,
    PRODUCT_MAP,
    rollDailyMarket,
    getProductMarketInfo,
    getEffectiveProductPriceGr,
    getUnitWholesaleCostGr,
    REQUEST_TEMPLATES,
    REQUEST_TEMPLATE_MAP,
    UPGRADE_CATEGORIES,
    UPGRADES,
    UPGRADE_MAP,
    DECORATION_CATEGORIES,
    DECORATIONS,
    DECORATION_MAP,
    hasDecoration,
    isDecorationActive,
    buyDecoration,
    toggleDecoration,
    getDecorationTipMult,
    REPUTATION_TIERS,
    clamp,
    formatPln,
    formatPlnShort,
    parsePlnInputToGr,
    getReputationTier,
    rollNextSpawnDelay,
    getStreakBonusInfo,
    getDailyRentGr,
    getHighRevenueTaxGr,
    getDebtInterestGr,
    getProgressiveMinorFineChance,
    evaluateProductMatch,
    evaluateChargedPrice,
    evaluateChange,
    getDynamicRightShelfSlots,
    getDynamicCounterRackSlots,
    getDynamicBasicsShelfSlots,
    getDynamicUnderShelfSlots,
    getParcelSlotCap,
    getDeliveryCap,
    getWindowDirtGainMult,
    getScannerHitboxBonus,
    getOccupiedParcelSlots,
    getFreeParcelSlotIndices,
    getParcelInSlot,
    normalizeParcelSlots,
    generateParcelsForDay,
    placeOutgoingParcelInSlot,
    assignParcelDecoyCodes,
    clearParcelDecoyCodes,
    advanceDate,
    formatDatePl,
    isBirthDateAdult,
    loadSettings,
    saveSettings,
    loadRecords,
    saveRecords,
    hasUpgrade,
    isProductUnlocked,
    getWholesaleDiscountPct,
    getWholesalePackCostGr,
    createEmptyDayStats,
    createSession,
    setHitOfDay,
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
