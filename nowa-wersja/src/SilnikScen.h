#ifndef SILNIK_SCEN_H
#define SILNIK_SCEN_H

#include <Arduino.h>
#include "Lampy.h"

// ============================================================================
//  SILNIK SCEN — JEDEN DLA WSZYSTKICH SPEKTAKLI
// ============================================================================
//  Ten plik to "wykonawca". Sceny są DANYMI (tabele), nie kodem.
//  Zmieniamy go TYLKO wtedy, gdy dokładamy nową funkcjonalność (np. fade).
//
//  Docelowo te same struktury będą wypełniane z pliku JSON na SPIFFS,
//  więc przejście na edytor z telefonu NIE wymaga przepisywania logiki.
//
//  Semantyka (zachowana z wersji "Paulina"):
//    • scena dokłada / zdejmuje światła na stanie bieżącym,
//    • NIE zeruje wszystkiego — od tego jest osobna scena „CIEMNOŚĆ",
//    • krok z opóźnieniem > 0 to krok typu „czekaj",
//    • kroki wykonują się po kolei, po ostatnim scena trwa.
// ============================================================================

// ---------------------------------------------------------------------------
//  EFEKTY — co potrafi dane wyjście
// ---------------------------------------------------------------------------
//  Dobór efektu MUSI pasować do typu lampy z Lampy.h,
//  inaczej sterownik zignoruje komendę (bezpiecznik, nie wysypie systemu).
// ---------------------------------------------------------------------------

#define EFEKT_ONOFF       0   // przekaźnik 230 V:  p1 = 0/1
#define EFEKT_DIM         1   // ściemniacz fazowy: p1 = 0..100 (%)
#define EFEKT_BAR         2   // bar DMX: wy = indeks baru, p1=jasność p2=R p3=G p4=B
#define EFEKT_DMX_KANAL   3   // surowy kanał DMX: p1 = kanał 1..512, p2 = wartość

// ---------------------------------------------------------------------------
//  BARY DMX — adresy w jednym miejscu
// ---------------------------------------------------------------------------
//  Bar = 4 kanały: jasność, R, G, B.
//  Jeśli kiedyś przepniesz bar na inne kanały, zmieniasz TYLKO tę tabelę —
//  sceny się nie zmieniają.
// ---------------------------------------------------------------------------

struct DefinicjaBaru {
    const char* nazwa;
    uint8_t     lampa;   // numer lampy-magistrali: 18 = lewy, 27 = prawy
    uint16_t    adres;   // pierwszy kanał (jasność)
};

#define BAR_LEWY   0
#define BAR_TYLNY  1
#define BAR_PRAWY  2

static const DefinicjaBaru BARY[] = {
    { "BAR LEWY",  18, 40 },
    { "BAR TYLNY", 27, 10 },
    { "BAR PRAWY", 27, 70 },
};
static const uint8_t ILOSC_BAROW = sizeof(BARY) / sizeof(BARY[0]);

// ---------------------------------------------------------------------------
//  AKCJA — jeden pojedynczy rozkaz dla jednego wyjścia
// ---------------------------------------------------------------------------

struct Akcja {
    uint8_t  wy;      // numer lampy 1..27 (dla EFEKT_BAR: indeks baru)
    uint8_t  efekt;   // EFEKT_*
    int16_t  p1;
    int16_t  p2;
    int16_t  p3;
    int16_t  p4;
    uint16_t fadeMs;  // REZERWACJA — silnik jeszcze nie obsługuje, zawsze 0
};

// ---------------------------------------------------------------------------
//  KROK — zestaw akcji wykonanych naraz (+ opóźnienie przed nimi)
// ---------------------------------------------------------------------------

struct Krok {
    const Akcja* akcje;
    uint8_t      liczbaAkcji;
    uint16_t     opoznienieMs;  // 0 = od razu; >0 = "czekaj X ms" przed akcjami
};

// ---------------------------------------------------------------------------
//  SCENA — nazwa dla operatora + lista kroków
// ---------------------------------------------------------------------------

struct DefinicjaSceny {
    const char* nazwa;
    const char* opis;
    const Krok* kroki;
    uint8_t     liczbaKrokow;
    bool        gasi;          // true = scena typu „CIEMNOŚĆ" (stopAll)
};

// ============================================================================
//  WYKONANIE
// ============================================================================

// Sprawdzenie, czy efekt pasuje do typu lampy (bezpiecznik przed literówką).
static inline bool EfektPasuje(uint8_t nrLampy, uint8_t efekt) {
    if (nrLampy < 1 || nrLampy > ILOSC_LAMP) return false;
    const DefinicjaLampy& l = LAMPY[nrLampy - 1];

    switch (efekt) {
        case EFEKT_ONOFF:     return l.typ == ON_OFF_TYPE;
        case EFEKT_DIM:       return l.typ == PWM_TYPE;
        case EFEKT_DMX_KANAL: return l.typ == DMX_TYPE;
        case EFEKT_BAR:       return l.typ == DMX_TYPE;   // magistrala DMX
        default:              return false;
    }
}

// Wykonanie jednej akcji na sprzęcie.
static inline void WykonajAkcje(const Akcja& a) {
    switch (a.efekt) {

        case EFEKT_ONOFF:
            if (!EfektPasuje(a.wy, EFEKT_ONOFF)) return;
            Lampa(a.wy, a.p1 ? LAMPA_ON : LAMPA_OFF);
            break;

        case EFEKT_DIM: {
            if (!EfektPasuje(a.wy, EFEKT_DIM)) return;
            int v = a.p1 < 0 ? 0 : (a.p1 > 100 ? 100 : a.p1);
            Lampa(a.wy, (uint16_t)v);
            break;
        }

        case EFEKT_BAR: {
            if (a.wy >= ILOSC_BAROW) return;
            const DefinicjaBaru& b = BARY[a.wy];
            if (!EfektPasuje(b.lampa, EFEKT_BAR)) return;

            // Bar przyjmuje 0..255 (surowy DMX), nie procenty.
            int16_t j = a.p1 < 0 ? 0 : (a.p1 > 255 ? 255 : a.p1);
            int16_t r = a.p2 < 0 ? 0 : (a.p2 > 255 ? 255 : a.p2);
            int16_t g = a.p3 < 0 ? 0 : (a.p3 > 255 ? 255 : a.p3);
            int16_t bl = a.p4 < 0 ? 0 : (a.p4 > 255 ? 255 : a.p4);

            Lampa(b.lampa, b.adres + 0, (uint8_t)j);   // jasność
            Lampa(b.lampa, b.adres + 1, (uint8_t)r);   // R
            Lampa(b.lampa, b.adres + 2, (uint8_t)g);   // G
            Lampa(b.lampa, b.adres + 3, (uint8_t)bl);  // B
            break;
        }

        case EFEKT_DMX_KANAL: {
            if (!EfektPasuje(a.wy, EFEKT_DMX_KANAL)) return;
            if (a.p1 < 1 || a.p1 > 512) return;
            int16_t v = a.p2 < 0 ? 0 : (a.p2 > 255 ? 255 : a.p2);
            Lampa(a.wy, (uint16_t)a.p1, (uint8_t)v);
            break;
        }
    }
}

// Wykonanie całego kroku (wszystkie akcje).
static inline void WykonajKrok(const Krok& k) {
    for (uint8_t i = 0; i < k.liczbaAkcji; i++) {
        WykonajAkcje(k.akcje[i]);
    }
}

#endif
