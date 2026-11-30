//##############################################################################
//
//   SCENY — SPEKTAKL: "ANTONI"
//
//   ⚠️  TO JEST SZKIELET DO WYPEŁNIENIA PRZEBIEGIEM ANTONIEGO.
//
//   W środku siedzi na razie PRZEBIEG PAULINY, żeby build działał
//   i żeby jutro dało się zagrać próbę, nawet jeśli nowa rozpiska
//   świateł nie będzie gotowa. Podmieniasz sceny po kolei.
//
//##############################################################################
//
//   JAK DODAĆ SCENĘ (bez znajomości C++)
//   ---------------------------------------------------------------------------
//   1. Napisz akcje dla każdego kroku w tablicy, np.:
//
//          static const Akcja antoni_01_k1[] = {
//              AKCJA_ONOFF(10, 1),                  // L10 włącz
//              AKCJA_ONOFF(11, 1),                  // L11 włącz
//              AKCJA_BAR(BAR_LEWY, 200, 255, 255, 100),  // bar lewy ciepły
//          };
//
//   2. Zbierz kroki w scenę:
//
//          static const Krok antoni_01[] = {
//              { antoni_01_k1, ROZMIAR_TAB(antoni_01_k1), 0 },
//          };
//
//   3. Dopisz scenę do tablicy SCENY[] na dole pliku (kolejność = ID).
//
//   RODZAJE AKCJI (dostępne zależnie od lampy — silnik sam sprawdza):
//
//     AKCJA_ONOFF( <nr lampy>, <0|1> )          L1-L4, L10-L13, L19-L22
//     AKCJA_DIM( <nr lampy>, <0-100> )          L5-L8, L14-L17, L23-L26
//     AKCJA_BAR( <BAR_x>, <jasnosc>, <R>, <G>, <B> )   0-255
//     AKCJA_DMX( <nr magistrali>, <kanal>, <wartosc> ) L9, L18, L27
//     KROK_CZEKAJ( <ms> )                        krok, który tylko czeka
//
//   SZTYWNE ZASADY (zachowanie z poprzednich spektakli):
//     • scena DOKŁADA / ZDEJMUJE światła na tym, co już świeci,
//     • scena NIE gasi wszystkiego — od tego jest osobna scena „CIEMNOŚĆ",
//     • kroki wykonują się po kolei, po ostatnim scena trwa do zmiany.
//
//##############################################################################

#ifndef SCENY_H
#define SCENY_H

#include "SilnikScen.h"

// ============================================================================
//  MAKRA — czytelny zapis akcji
// ============================================================================

#define AKCJA_ONOFF(lampa, stan)                  { (lampa), EFEKT_ONOFF, (stan), 0, 0, 0, 0 }
#define AKCJA_DIM(lampa, procent)                 { (lampa), EFEKT_DIM, (procent), 0, 0, 0, 0 }
#define AKCJA_BAR(bar, j, r, g, b)                { (bar), EFEKT_BAR, (j), (r), (g), (b), 0 }
#define AKCJA_DMX(magistrala, kanal, wartosc)     { (magistrala), EFEKT_DMX_KANAL, (kanal), (wartosc), 0, 0, 0 }

#define KROK_CZEKAJ(ms)                           { nullptr, 0, (ms) }

// ============================================================================
//  SCENA 1.0 — UPADEK
// ============================================================================

static const Akcja s01_k1[] = {
    AKCJA_ONOFF(10, 1),
    AKCJA_ONOFF(11, 1),
    AKCJA_ONOFF(21, 1),
    AKCJA_BAR(BAR_LEWY, 200, 255, 255, 100),
};

static const Krok s01[] = {
    { s01_k1, ROZMIAR_TAB(s01_k1), 0 },
};

// ============================================================================
//  SCENA 1.1 — CIEMNOŚĆ
// ============================================================================

// ============================================================================
//  SCENA 2.0 — POTRZEBA PRZEMIANY
// ============================================================================

static const Akcja s03_k1[] = {
    AKCJA_ONOFF(10, 1),
    AKCJA_ONOFF(11, 1),
    AKCJA_ONOFF(21, 1),
    AKCJA_BAR(BAR_LEWY, 200, 255, 255, 100),
};

static const Krok s03[] = {
    { s03_k1, ROZMIAR_TAB(s03_k1), 0 },
};

// ============================================================================
//  SCENA 2.1 — CIEMNOŚĆ
// ============================================================================

// ============================================================================
//  SCENA 3.0 — KAZANIE WURSTA
// ============================================================================

static const Akcja s05_k1[] = {
    AKCJA_ONOFF(22, 1),
    AKCJA_BAR(BAR_TYLNY, 200, 255, 255, 100),
};

static const Krok s05[] = {
    { s05_k1, ROZMIAR_TAB(s05_k1), 0 },
};

// ============================================================================
//  SCENA 3.1 — SALON   (2 s po zapaleniu gasi kazanie)
// ============================================================================

static const Akcja s06_k1[] = {
    AKCJA_ONOFF(10, 1),
    AKCJA_ONOFF(11, 1),
    AKCJA_ONOFF(21, 1),
    AKCJA_BAR(BAR_LEWY, 200, 255, 255, 100),
};

static const Akcja s06_k2[] = {
    AKCJA_ONOFF(22, 0),
    AKCJA_BAR(BAR_TYLNY, 0, 0, 0, 0),
};

static const Krok s06[] = {
    { s06_k1, ROZMIAR_TAB(s06_k1), 0 },
    { s06_k2, ROZMIAR_TAB(s06_k2), 2000 },
};

// ============================================================================
//  SCENA 3.2 — ŚLUB CZYSTOŚCI
// ============================================================================

static const Akcja s07_k1[] = {
    AKCJA_ONOFF(1, 1),
};

static const Krok s07[] = {
    { s07_k1, ROZMIAR_TAB(s07_k1), 0 },
};

// ============================================================================
//  SCENA 3.3 — CIEMNOŚĆ
// ============================================================================

// ============================================================================
//  SCENA 4.0 — GABINET
// ============================================================================

static const Akcja s09_k1[] = {
    AKCJA_ONOFF(12, 1),
    AKCJA_ONOFF(19, 1),
    AKCJA_ONOFF(20, 1),
    AKCJA_BAR(BAR_PRAWY, 200, 255, 255, 100),
};

static const Krok s09[] = {
    { s09_k1, ROZMIAR_TAB(s09_k1), 0 },
};

// ============================================================================
//  SCENA 4.1 — ULICA   (2 s po zapaleniu gasi gabinet)
// ============================================================================

static const Akcja s10_k1[] = {
    AKCJA_ONOFF(1, 1),
    AKCJA_ONOFF(2, 1),
};

static const Akcja s10_k2[] = {
    AKCJA_ONOFF(12, 0),
    AKCJA_ONOFF(19, 0),
    AKCJA_ONOFF(20, 0),
    AKCJA_BAR(BAR_PRAWY, 0, 0, 0, 0),
};

static const Krok s10[] = {
    { s10_k1, ROZMIAR_TAB(s10_k1), 0 },
    { s10_k2, ROZMIAR_TAB(s10_k2), 2000 },
};

// ============================================================================
//  SCENA 4.2 — CIEMNOŚĆ
// ============================================================================

// ============================================================================
//  SCENA 5.0 — PRACA ŻYWEGO RÓŻAŃCA
// ============================================================================

static const Akcja s12_k1[] = {
    AKCJA_ONOFF(12, 1),
    AKCJA_ONOFF(19, 1),
    AKCJA_ONOFF(20, 1),
    AKCJA_BAR(BAR_PRAWY, 200, 255, 255, 100),
};

static const Krok s12[] = {
    { s12_k1, ROZMIAR_TAB(s12_k1), 0 },
};

// ============================================================================
//  SCENA 5.1 — CIEMNOŚĆ
// ============================================================================

// ============================================================================
//  SCENA 6.0 — PAPIEŻ
// ============================================================================

static const Akcja s14_k1[] = {
    AKCJA_ONOFF(1, 1),
    AKCJA_ONOFF(21, 1),
};

static const Krok s14[] = {
    { s14_k1, ROZMIAR_TAB(s14_k1), 0 },
};

// ============================================================================
//  SCENA 6.1 — GRÓB
// ============================================================================

static const Akcja s15_k1[] = {
    AKCJA_ONOFF(21, 0),
    AKCJA_ONOFF(22, 1),
    AKCJA_BAR(BAR_TYLNY, 200, 255, 255, 100),
};

static const Krok s15[] = {
    { s15_k1, ROZMIAR_TAB(s15_k1), 0 },
};

// ============================================================================
//  SCENA 6.2 — WYJŚCIE PAPIEŻA
// ============================================================================

static const Akcja s16_k1[] = {
    AKCJA_ONOFF(1, 0),
};

static const Krok s16[] = {
    { s16_k1, ROZMIAR_TAB(s16_k1), 0 },
};

// ============================================================================
//  SCENA 6.3 — CIEMNOŚĆ
// ============================================================================

// ============================================================================
//  SCENA 7.0 — OSZUSTWO
// ============================================================================

static const Akcja s18_k1[] = {
    AKCJA_ONOFF(12, 1),
    AKCJA_ONOFF(19, 1),
    AKCJA_ONOFF(20, 1),
    AKCJA_BAR(BAR_PRAWY, 200, 255, 255, 100),
};

static const Krok s18[] = {
    { s18_k1, ROZMIAR_TAB(s18_k1), 0 },
};

// ============================================================================
//  SCENA 7.1 — CIEMNOŚĆ
// ============================================================================

// ============================================================================
//  SCENA 8.0 — SALON
// ============================================================================

static const Akcja s20_k1[] = {
    AKCJA_ONOFF(10, 1),
    AKCJA_ONOFF(11, 1),
    AKCJA_ONOFF(21, 1),
    AKCJA_BAR(BAR_LEWY, 200, 255, 255, 100),
};

static const Krok s20[] = {
    { s20_k1, ROZMIAR_TAB(s20_k1), 0 },
};

// ============================================================================
//  SCENA 8.1 — CIEMNOŚĆ
// ============================================================================

// ============================================================================
//  SCENA 9.0 — FINAŁ
// ============================================================================

static const Akcja s22_k1[] = {
    AKCJA_ONOFF(10, 1),
    AKCJA_ONOFF(11, 1),
    AKCJA_ONOFF(12, 1),
    AKCJA_ONOFF(1, 1),
    AKCJA_ONOFF(2, 1),
    AKCJA_ONOFF(19, 1),
    AKCJA_ONOFF(20, 1),
    AKCJA_ONOFF(21, 1),
    AKCJA_BAR(BAR_PRAWY, 200, 255, 255, 100),
    AKCJA_BAR(BAR_LEWY, 200, 255, 255, 100),
};

static const Krok s22[] = {
    { s22_k1, ROZMIAR_TAB(s22_k1), 0 },
};

//##############################################################################
//  TABLICA SCEN — TO JEST MENU WIDOCZNE NA STRONIE
//##############################################################################
//
//   Kolejność wpisów = numer sceny (ID) wysyłany z telefonu.
//   ID 0 jest zarezerwowane na „WYGAŚ WSZYSTKO".
//   Pole „opis" to podtytuł pod nazwą na przycisku.
//   „gasi" ustaw na true dla scen typu CIEMNOŚĆ.
//
//##############################################################################

static const DefinicjaSceny SCENY[] = {

    // --- ID 0 (zarezerwowane) ---
    { "WYGAŚ WSZYSTKO", "Wyłącza wszystkie światła", nullptr, 0, true },

    // --- właściwe sceny ---
    { "SCENA 1.0", "UPADEK",                s01, 1, false },   // ID 1
    { "SCENA 1.1", "CIEMNOŚĆ",              nullptr, 0, true  },   // ID 2
    { "SCENA 2.0", "POTRZEBA PRZEMIANY",    s03, 1, false },   // ID 3
    { "SCENA 2.1", "CIEMNOŚĆ",              nullptr, 0, true  },   // ID 4
    { "SCENA 3.0", "KAZANIE WURSTA",        s05, 1, false },   // ID 5
    { "SCENA 3.1", "SALON",                 s06, 2, false },   // ID 6
    { "SCENA 3.2", "ŚLUB CZYSTOŚCI",        s07, 1, false },   // ID 7
    { "SCENA 3.3", "CIEMNOŚĆ",              nullptr, 0, true  },   // ID 8
    { "SCENA 4.0", "GABINET",               s09, 1, false },   // ID 9
    { "SCENA 4.1", "ULICA",                 s10, 2, false },   // ID 10
    { "SCENA 4.2", "CIEMNOŚĆ",              nullptr, 0, true  },   // ID 11
    { "SCENA 5.0", "PRACA ŻYWEGO RÓŻAŃCA",  s12, 1, false },   // ID 12
    { "SCENA 5.1", "CIEMNOŚĆ",              nullptr, 0, true  },   // ID 13
    { "SCENA 6.0", "PAPIEŻ",                s14, 1, false },   // ID 14
    { "SCENA 6.1", "GRÓB",                  s15, 1, false },   // ID 15
    { "SCENA 6.2", "WYJŚCIE PAPIEŻA",       s16, 1, false },   // ID 16
    { "SCENA 6.3", "CIEMNOŚĆ",              nullptr, 0, true  },   // ID 17
    { "SCENA 7.0", "OSZUSTWO",              s18, 1, false },   // ID 18
    { "SCENA 7.1", "CIEMNOŚĆ",              nullptr, 0, true  },   // ID 19
    { "SCENA 8.0", "SALON",                 s20, 1, false },   // ID 20
    { "SCENA 8.1", "CIEMNOŚĆ",              nullptr, 0, true  },   // ID 21
    { "SCENA 9.0", "FINAŁ",                 s22, 1, false },   // ID 22
};

static const uint8_t LICZBA_SCEN_ = ROZMIAR_TAB(SCENY);

#endif
