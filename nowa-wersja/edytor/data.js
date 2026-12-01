// ============================================================================
//  DANE SPRZĘTOWE — jedno źródło prawdy (odpowiada src/Lampy.h)
// ============================================================================
//  Tu i tylko tu opisujemy, co jest podłączone. Edytor i silnik korzystają z tego.
//  Docelowo ten sam plik powstanie w C++ (albo będzie czytany z JSON).
// ============================================================================

// --- 27 lamp, numeracja dokładnie jak w Lampy.h ---
const LAMPY = [];
(function () {
  const plytki = [
    { id: 'master', nazwa: 'Master', onoff: [4, 16, 17, 5], dim: [12, 14, 27, 26], dmx: 9,  baza: 1  },
    { id: 'lewy',   nazwa: 'Lewy',   onoff: [4, 16, 17, 5], dim: [12, 14, 27, 26], dmx: 18, baza: 10 },
    { id: 'prawy',  nazwa: 'Prawy',  onoff: [4, 16, 17, 5], dim: [12, 14, 27, 26], dmx: 27, baza: 19 },
  ];
  plytki.forEach(p => {
    p.onoff.forEach((pin, i) => LAMPY.push({
      nr: p.baza + i, plytka: p.id, plytkaNazwa: p.nazwa, typ: 'onoff', pin, label: `L${p.baza + i} · ON/OFF ${p.nazwa} (GPIO ${pin})`
    }));
    p.dim.forEach((pin, i) => LAMPY.push({
      nr: p.baza + 4 + i, plytka: p.id, plytkaNazwa: p.nazwa, typ: 'dim', pin, label: `L${p.baza + 4 + i} · DIM ${p.nazwa} (GPIO ${pin})`
    }));
    LAMPY.push({ nr: p.dmx, plytka: p.id, plytkaNazwa: p.nazwa, typ: 'dmx', pin: 0, label: `L${p.dmx} · DMX ${p.nazwa} (magistrala)` });
  });
  LAMPY.sort((a, b) => a.nr - b.nr);
})();

const lampa = nr => LAMPY.find(l => l.nr === nr);

// L0 = WYGAŚ WSZYSTKO. Specjalna "lampa", ktora gasi cala instalacje (stopAll).
const LAMPA_GAS = { nr: 0, plytka: 'all', plytkaNazwa: 'Wszystko', typ: 'gas', pin: 0,
                    label: 'L0 · WYGAŚ WSZYSTKO (stopAll)' };

// ============================================================================
//  TYPY LAMP DMX — z komentarzy w Lampy.h
// ============================================================================
//  kanały: kolejność ma znaczenie! To definiuje, co reżyser wypełnia.
// ============================================================================
const TYPY_DMX = [
  {
    id: 'stary-bar', nazwa: 'Stary bar (3 kanały)', kanaly: ['R', 'G', 'B'],
    opis: 'RGB bez kanału jasności'
  },
  {
    id: 'nowy-bar', nazwa: 'Nowy bar (4 kanały)', kanaly: ['jasnosc', 'R', 'G', 'B'],
    opis: 'jasność + RGB'
  },
  {
    id: 'maly', nazwa: 'DMX mały (4 kanały)', kanaly: ['moc', 'R', 'G', 'B'],
    opis: 'moc + RGB'
  },
  {
    id: 'sredni', nazwa: 'DMX średni (6 kanałów)', kanaly: ['R', 'G', 'B', 'W', 'jasnosc'],
    opis: 'tryb 6-kanałowy — RGB + biały + jasność'
  },
  {
    id: 'duzy', nazwa: 'DMX duży (10 kanałów)', kanaly: ['jasnosc', 'R', 'G', 'B', 'W', 'amber'],
    opis: 'tryb 10-kanałowy A001 — jasność + RGB + biały + amber'
  },
];
const typDmx = id => TYPY_DMX.find(t => t.id === id);

// ============================================================================
//  EFEKT CIĄGŁY „FALA" — woda / oddech / pulsowanie na dwóch magistralach
// ============================================================================
//  Akcja: { typ:'fala', busA, adresA, busB, adresB, typLampy,
//           r,g,b,w, mocMin, mocMax, rozbiegS, zamachS, okresS, iskrzenie }
//
//  Sekwencja mocy (dokładnie jak opisał operator):
//    1. rozbieg : oba 0 → mocMin   (żeby nie wskoczyć z zaskoczenia)
//    2. zamach  : A stoi mocMin, B jedzie → mocMax
//    3. fala    : A = środek - amp·cos(ωt), B = środek + amp·cos(ωt)
//                 przy starcie daje dokładnie mocMin/mocMax → bez skoku
//                 mijają się w połowie (przy 100–200 → w 150)
//
//  Fala trwa, dopóki nie zostanie wygaszona / nie zostanie zagrana inna scena.
// ============================================================================

const FALA_DOMYSLNA = {
  busA: 18, adresA: 30,        // L18 → kanały 30-35 (DMX średni 6ch)
  busB: 27, adresB: 60,        // L27 → kanały 60-65
  typLampy: 'sredni',
  r: 0, g: 120, b: 190, w: 0,  // jeziorny turkus
  mocMin: 100, mocMax: 200,
  rozbiegS: 4, zamachS: 2, okresS: 8,
  iskrzenie: 0                 // 0 = strobe wyłączony
};

// Ile procent iskrzenia odpowiada jakiej wartości strobe 0-255.
// 0–10 to „wyłączony", więc nigdy nie wysyłamy 1–10.
function falaStrobe(pct) {
  if (!pct || pct <= 0) return 0;
  if (pct > 100) pct = 100;
  return Math.round(11 + (pct - 1) * (255 - 11) / 99);
}


// etykiety pól w formularzu
const POLE_LABEL = {
  jasnosc: 'Jasność', moc: 'Moc', R: 'R', G: 'G', B: 'B', W: 'Biały', amber: 'Amber'
};
const POLE_MAX = {
  jasnosc: 255, moc: 255, R: 255, G: 255, B: 255, W: 255, amber: 255
};

// ============================================================================
//  BIBLIOTEKA SPEKTAKLI — „Paulina" jako gotowiec
// ============================================================================
//  Struktura: spektakl → sceny → kroki → akcje
//  Akcja ON/OFF : { lampa, typ:'onoff', on }
//  Akcja DIM    : { lampa, typ:'dim', start, koniec, czasS }
//  Akcja DMX    : { lampa(magistrala), typ:'dmx', typLampy, adres, se seq }
//  Sekwencja    : { kroki: [ {wartosci:{...}, czasS} , ... ] }
// ============================================================================

const PAULINA = {
  id: 'paulina',
  nazwa: 'Paulina Jaraczewska — Matematyka Miłości',
  opis: 'Gotowy scenariusz bazowy (wzorzec)',
  sceny: [
    { nazwa: '1.0', opis: 'UPADEK', czas: '00:12', kroki: [{ czasS: 0, akcje: [
        { lampa: 10, typ: 'onoff', on: 1 }, { lampa: 11, typ: 'onoff', on: 1 },
        { lampa: 21, typ: 'onoff', on: 1 },
        { lampa: 18, typ: 'dmx', typLampy: 'nowy-bar', adres: 40, seq: { kroki: [{ wartosci: { jasnosc: 200, R: 255, G: 255, B: 100 }, czasS: 0 }] } } ] }] },
    { nazwa: '1.1', opis: 'CIEMNOŚĆ', czas: '00:04', gasi: true, kroki: [] },
    { nazwa: '2.0', opis: 'POTRZEBA PRZEMIANY', czas: '00:35', kroki: [{ czasS: 0, akcje: [
        { lampa: 10, typ: 'onoff', on: 1 }, { lampa: 11, typ: 'onoff', on: 1 },
        { lampa: 21, typ: 'onoff', on: 1 },
        { lampa: 18, typ: 'dmx', typLampy: 'nowy-bar', adres: 40, seq: { kroki: [{ wartosci: { jasnosc: 200, R: 255, G: 255, B: 100 }, czasS: 0 }] } } ] }] },
    { nazwa: '2.1', opis: 'CIEMNOŚĆ', czas: '01:05', gasi: true, kroki: [] },
    { nazwa: '3.0', opis: 'KAZANIE WURSTA', czas: '01:30', kroki: [{ czasS: 0, akcje: [
        { lampa: 22, typ: 'onoff', on: 1 },
        { lampa: 27, typ: 'dmx', typLampy: 'nowy-bar', adres: 10, seq: { kroki: [{ wartosci: { jasnosc: 200, R: 255, G: 255, B: 100 }, czasS: 0 }] } } ] }] },
    { nazwa: '3.1', opis: 'SALON', czas: '01:52', kroki: [
        { czasS: 0, akcje: [
            { lampa: 10, typ: 'onoff', on: 1 }, { lampa: 11, typ: 'onoff', on: 1 },
            { lampa: 21, typ: 'onoff', on: 1 },
            { lampa: 18, typ: 'dmx', typLampy: 'nowy-bar', adres: 40, seq: { kroki: [{ wartosci: { jasnosc: 200, R: 255, G: 255, B: 100 }, czasS: 0 }] } } ] },
        { czasS: 2, akcje: [
            { lampa: 22, typ: 'onoff', on: 0 },
            { lampa: 27, typ: 'dmx', typLampy: 'nowy-bar', adres: 10, seq: { kroki: [{ wartosci: { jasnosc: 0, R: 0, G: 0, B: 0 }, czasS: 1 }] } } ] } ] },
    { nazwa: '3.2', opis: 'ŚLUB CZYSTOŚCI', czas: '02:20', kroki: [{ czasS: 0, akcje: [
        { lampa: 1, typ: 'onoff', on: 1 } ] }] },
    { nazwa: '3.3', opis: 'CIEMNOŚĆ', czas: '02:45', gasi: true, kroki: [] },
    { nazwa: '4.0', opis: 'GABINET', czas: '03:10', kroki: [{ czasS: 0, akcje: [
        { lampa: 12, typ: 'onoff', on: 1 }, { lampa: 19, typ: 'onoff', on: 1 },
        { lampa: 20, typ: 'onoff', on: 1 },
        { lampa: 27, typ: 'dmx', typLampy: 'nowy-bar', adres: 70, seq: { kroki: [{ wartosci: { jasnosc: 200, R: 255, G: 255, B: 100 }, czasS: 0 }] } } ] }] },
    { nazwa: '4.1', opis: 'ULICA', czas: '03:40', kroki: [
        { czasS: 0, akcje: [
            { lampa: 1, typ: 'onoff', on: 1 }, { lampa: 2, typ: 'onoff', on: 1 } ] },
        { czasS: 2, akcje: [
            { lampa: 12, typ: 'onoff', on: 0 }, { lampa: 19, typ: 'onoff', on: 0 },
            { lampa: 20, typ: 'onoff', on: 0 },
            { lampa: 27, typ: 'dmx', typLampy: 'nowy-bar', adres: 70, seq: { kroki: [{ wartosci: { jasnosc: 0, R: 0, G: 0, B: 0 }, czasS: 1 }] } } ] } ] },
    { nazwa: '4.2', opis: 'CIEMNOŚĆ', czas: '04:05', gasi: true, kroki: [] },
    { nazwa: '5.0', opis: 'PRACA ŻYWEGO RÓŻAŃCA', czas: '04:30', kroki: [{ czasS: 0, akcje: [
        { lampa: 12, typ: 'onoff', on: 1 }, { lampa: 19, typ: 'onoff', on: 1 },
        { lampa: 20, typ: 'onoff', on: 1 },
        { lampa: 27, typ: 'dmx', typLampy: 'nowy-bar', adres: 70, seq: { kroki: [{ wartosci: { jasnosc: 200, R: 255, G: 255, B: 100 }, czasS: 0 }] } } ] }] },
    { nazwa: '5.1', opis: 'CIEMNOŚĆ', czas: '05:00', gasi: true, kroki: [] },
    { nazwa: '6.0', opis: 'PAPIEŻ', czas: '05:25', kroki: [{ czasS: 0, akcje: [
        { lampa: 1, typ: 'onoff', on: 1 }, { lampa: 21, typ: 'onoff', on: 1 } ] }] },
    { nazwa: '6.1', opis: 'GRÓB', czas: '05:50', kroki: [{ czasS: 0, akcje: [
        { lampa: 21, typ: 'onoff', on: 0 }, { lampa: 22, typ: 'onoff', on: 1 },
        { lampa: 27, typ: 'dmx', typLampy: 'nowy-bar', adres: 10, seq: { kroki: [{ wartosci: { jasnosc: 200, R: 255, G: 255, B: 100 }, czasS: 0 }] } } ] }] },
    { nazwa: '6.2', opis: 'WYJŚCIE PAPIEŻA', czas: '06:15', kroki: [{ czasS: 0, akcje: [
        { lampa: 1, typ: 'onoff', on: 0 } ] }] },
    { nazwa: '6.3', opis: 'CIEMNOŚĆ', czas: '06:40', gasi: true, kroki: [] },
    { nazwa: '7.0', opis: 'OSZUSTWO', czas: '07:05', kroki: [{ czasS: 0, akcje: [
        { lampa: 12, typ: 'onoff', on: 1 }, { lampa: 19, typ: 'onoff', on: 1 },
        { lampa: 20, typ: 'onoff', on: 1 },
        { lampa: 27, typ: 'dmx', typLampy: 'nowy-bar', adres: 70, seq: { kroki: [{ wartosci: { jasnosc: 200, R: 255, G: 255, B: 100 }, czasS: 0 }] } } ] }] },
    { nazwa: '7.1', opis: 'CIEMNOŚĆ', czas: '07:30', gasi: true, kroki: [] },
    { nazwa: '8.0', opis: 'SALON', czas: '07:55', kroki: [{ czasS: 0, akcje: [
        { lampa: 10, typ: 'onoff', on: 1 }, { lampa: 11, typ: 'onoff', on: 1 },
        { lampa: 21, typ: 'onoff', on: 1 },
        { lampa: 18, typ: 'dmx', typLampy: 'nowy-bar', adres: 40, seq: { kroki: [{ wartosci: { jasnosc: 200, R: 255, G: 255, B: 100 }, czasS: 0 }] } } ] }] },
    { nazwa: '8.1', opis: 'CIEMNOŚĆ', czas: '08:20', gasi: true, kroki: [] },
    { nazwa: '9.0', opis: 'FINAŁ', czas: '08:45', kroki: [{ czasS: 0, akcje: [
        { lampa: 10, typ: 'onoff', on: 1 }, { lampa: 11, typ: 'onoff', on: 1 },
        { lampa: 12, typ: 'onoff', on: 1 }, { lampa: 1, typ: 'onoff', on: 1 },
        { lampa: 2, typ: 'onoff', on: 1 }, { lampa: 19, typ: 'onoff', on: 1 },
        { lampa: 20, typ: 'onoff', on: 1 }, { lampa: 21, typ: 'onoff', on: 1 },
        { lampa: 18, typ: 'dmx', typLampy: 'nowy-bar', adres: 40, seq: { kroki: [{ wartosci: { jasnosc: 255, R: 255, G: 255, B: 255 }, czasS: 3 }] } },
        { lampa: 27, typ: 'dmx', typLampy: 'nowy-bar', adres: 70, seq: { kroki: [{ wartosci: { jasnosc: 255, R: 255, G: 255, B: 255 }, czasS: 3 }] } } ] }] },
  ]
};

const BIBLIOTEKA = [PAULINA];

// ============================================================================
//  POMOCNICZE
// ============================================================================
function nowySpektakl(nazwa) {
  return { id: 'sp-' + Date.now(), nazwa, opis: '', sceny: [] };
}
function akcjaGas() { return { lampa: 0, typ: 'gas' }; }

function nowaScena(nr) {
  return { nazwa: nr, opis: 'NOWA SCENA', czas: '00:00', kroki: [] };
}
function nowyKrok() { return { czasS: 0, akcje: [] }; }
