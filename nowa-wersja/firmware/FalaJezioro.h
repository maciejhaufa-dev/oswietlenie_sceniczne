#ifndef FALA_JEZIORO_H
#define FALA_JEZIORO_H

#include <Arduino.h>
#include <math.h>
#include "Lampy.h"

// ============================================================================
//  FALA JEZIORA — efekt CIĄGŁY dla starej wersji (switch/case w Sceny.h)
// ============================================================================
//  Co robi:
//    Dwie lampy DMX (bus L18 i L27, typ „DMX średni" 6-kanałowy) dostają
//    jeziorny błękit, a ich MOC płynie wg sekwencji, którą opisał operator:
//
//      FAZA 1 — rozbieg      : 0 → 100 na obu (żeby nie wskoczyć z zaskoczenia)
//      FAZA 2 — pierwszy     : lewy stoi na 100, prawy jedzie 100 → 200
//      FAZA 3 — fala         : naprzemiennie, mijają się w 150 (100↔200)
//
//    Faza 3 to kosinus:  lewy = 150 - 50·cos(ω·t),  prawy = 150 + 50·cos(ω·t)
//    Przy starcie (t=0) daje to dokładnie 100 / 200 — czyli fazy 2 i 3
//    łączą się BEZ SKOKU. Efekt trwa, dopóki operator nie wygasi sceny.
//
//  Kanały („DMX średni", tryb 6-kanałowy):
//    +0 R   +1 G   +2 B   +3 W   +4 JASNOŚĆ (moc)   +5 STROBE
//    L18 (lewy)  adres 30 → 30=R 31=G 32=B 33=W 34=moc 35=strobe
//    L27 (prawy) adres 60 → 60=R 61=G 62=B 63=W 64=moc 65=strobe
//
//  Użycie w Sceny.h (jeden nowy case, resztę zostawiasz w spokoju):
//
//      #include "FalaJezioro.h"          // na górze pliku
//
//      case 23:                          // numer sceny — Twój wybór
//          if (sceneStep == 0) {
//              FalaJezioroStart();       // kolory + start pomiaru czasu
//              sceneStep++;
//              lastSceneTime = millis();
//          }
//          FalaJezioro();                // licz i wysyłaj (samo pilnuje ~30 Hz)
//          break;
//
//  Zatrzymanie:
//    • WYGAŚ WSZYSTKO / scena CIEMNOŚĆ → stopAll() czyści DMX, efekt gaśnie.
//    • Inna scena, która NIE czyści DMX → dopisz na jej początku
//      FalaJezioroStop();   (zeruje moc i strobe na obu magistralach)
// ============================================================================

// --- ile razy na sekundę przeliczamy falę ---
//  DMX na slave'ach odświeża się co ~30 ms, więc 33 ms jest w sam raz.
//  Każda zmiana mocy = 2 pakiety ESP-NOW (po 1 na magistralę), a executeCommand
//  robi delay(2) na slave'a — czyli ~4 ms na klatkę. Spokojnie mieści się w budżecie.
#define FALA_INTERWAL_MS 33

// ============================================================================
//  PARAMETRY
// ============================================================================
//  Wszystko, co operator może chcieć zmienić, w jednym miejscu.
//  Domyślnie: turkus, 100–200, rozbieg 4 s, zamach 2 s, cykl 8 s, strobe OFF.
// ============================================================================

struct FalaJezioroParametry {
    uint8_t  busA;        // magistrala „lewa"
    uint16_t adresA;      // pierwszy kanał lampy (R)
    uint8_t  busB;        // magistrala „prawa"
    uint16_t adresB;

    uint8_t  r, g, b, w;  // kolor (0–255)

    uint8_t  mocMin;      // dolina fali  (domyślnie 100)
    uint8_t  mocMax;      // szczyt fali   (domyślnie 200)

    uint16_t rozbiegMs;   // faza 1: 0 → mocMin
    uint16_t zamachMs;    // faza 2: mocMin → mocMax na jednej lampie
    uint16_t okresMs;     // faza 3: pełny cykl 100→200→100

    uint8_t  iskrzenie;   // 0 = brak; 1–100 % → strobe 11–255
};

// Domyślne ustawienie: jeziorny turkus, spokojne 8 s.
inline FalaJezioroParametry FalaJezioroDomyslna() {
    FalaJezioroParametry p;
    p.busA = 18;  p.adresA = 30;      // L18, kanały 30–35
    p.busB = 27;  p.adresB = 60;      // L27, kanały 60–65

    p.r = 0; p.g = 120; p.b = 190; p.w = 0;   // turkus

    p.mocMin = 100;
    p.mocMax = 200;

    p.rozbiegMs = 4000;
    p.zamachMs  = 2000;
    p.okresMs   = 8000;

    p.iskrzenie = 0;                  // woda ma płynąć, nie migać
    return p;
}

// ============================================================================
//  STAN (jeden egzemplarz — plik dołączany raz, tak jak Sceny.h)
// ============================================================================

static unsigned long g_falaStart    = 0;
static unsigned long g_falaOstatnia = 0;
static bool          g_falaAktywna  = false;

// ============================================================================
//  MATEMATYKA — czysta funkcja, bez sprzętu (łatwo testować na hoście)
// ============================================================================

// Gładkie wejście/wyjście (smoothstep) — dzięki temu start i zatrzymanie
// wyglądają jak rozjaśnianie światła, a nie jak suwak.
inline float falaGladko(float k) {
    if (k <= 0.0f) return 0.0f;
    if (k >= 1.0f) return 1.0f;
    return k * k * (3.0f - 2.0f * k);
}

inline int falaZaokraglij(float v) {
    return (int)(v + 0.5f);
}

// Poziomy mocy dla obu magistral po `e` milisekundach od startu sceny.
// a = lewy, b = prawy.
inline void FalaPoziomy(const FalaJezioroParametry& p, unsigned long e,
                        int& a, int& b) {
    const float fMin = (float)p.mocMin;
    const float fMax = (float)p.mocMax;

    // ----- FAZA 1: rozbieg 0 → mocMin (obie lampy razem) -----
    if (p.rozbiegMs > 0 && e < p.rozbiegMs) {
        float k = falaGladko((float)e / (float)p.rozbiegMs);
        a = b = falaZaokraglij(fMin * k);
        return;
    }

    unsigned long t2 = (p.rozbiegMs > 0) ? e - p.rozbiegMs : e;

    // ----- FAZA 2: lewy stoi na mocMin, prawy jedzie do mocMax -----
    if (p.zamachMs > 0 && t2 < p.zamachMs) {
        float k = falaGladko((float)t2 / (float)p.zamachMs);
        a = falaZaokraglij(fMin);
        b = falaZaokraglij(fMin + (fMax - fMin) * k);
        return;
    }

    unsigned long t3 = (p.zamachMs > 0) ? t2 - p.zamachMs : t2;

    // ----- FAZA 3: fala wokół środka, mijają się dokładnie w połowie -----
    const float srodek    = (fMin + fMax) * 0.5f;
    const float amplituda = (fMax - fMin) * 0.5f;

    unsigned long okres = p.okresMs < 1000UL ? 1000UL : p.okresMs;
    float omega = 2.0f * 3.14159265f / ((float)okres / 1000.0f);   // rad/s
    float tau   = (float)t3 / 1000.0f;

    float c = cosf(omega * tau);       // t3=0 → c=1 → dokładnie mocMin / mocMax

    a = falaZaokraglij(srodek - amplituda * c);
    b = falaZaokraglij(srodek + amplituda * c);
}

// Strobe: 0 → 0 (wyłączony), 1–100 % → 11–255.
// UWAGA: 0–10 to zakres „wyłączony" w typowych lampach — dlatego nigdy
// nie wysyłamy wartości 1–10, bo skończyłoby się cichym miganiem.
inline uint8_t FalaStrobe(uint8_t procent) {
    if (procent == 0) return 0;
    if (procent > 100) procent = 100;
    return (uint8_t)(11 + (uint16_t)(procent - 1) * (255 - 11) / 99);
}

// ============================================================================
//  START — wywołaj RAZ na wejściu do sceny
// ============================================================================

inline void FalaJezioroStart(const FalaJezioroParametry& p = FalaJezioroDomyslna()) {
    g_falaStart    = millis();
    g_falaOstatnia = g_falaStart - FALA_INTERWAL_MS;   // pierwsza klatka od razu
    g_falaAktywna  = true;

    const uint8_t st = FalaStrobe(p.iskrzenie);

    // kolor — ustawiamy raz, potem zmienia się już tylko moc
    Lampa(p.busA, p.adresA + 0, p.r);
    Lampa(p.busA, p.adresA + 1, p.g);
    Lampa(p.busA, p.adresA + 2, p.b);
    Lampa(p.busA, p.adresA + 3, p.w);
    Lampa(p.busA, p.adresA + 5, st);

    Lampa(p.busB, p.adresB + 0, p.r);
    Lampa(p.busB, p.adresB + 1, p.g);
    Lampa(p.busB, p.adresB + 2, p.b);
    Lampa(p.busB, p.adresB + 3, p.w);
    Lampa(p.busB, p.adresB + 5, st);

    // moc od zera — fazą 1 zajmie się FalaJezioro()
    Lampa(p.busA, p.adresA + 4, 0);
    Lampa(p.busB, p.adresB + 4, 0);
}

// ============================================================================
//  KLATKA — wywołuj w KAŻDYM obiegu pętli, dopóki scena jest grana
// ============================================================================

inline void FalaJezioro(const FalaJezioroParametry& p = FalaJezioroDomyslna()) {
    if (!g_falaAktywna) return;

    unsigned long teraz = millis();
    if (teraz - g_falaOstatnia < FALA_INTERWAL_MS) return;   // ~30 Hz
    g_falaOstatnia = teraz;

    int a, b;
    FalaPoziomy(p, teraz - g_falaStart, a, b);

    Lampa(p.busA, p.adresA + 4, (uint8_t)a);
    Lampa(p.busB, p.adresB + 4, (uint8_t)b);
}

// ============================================================================
//  STOP — wywołaj, gdy inna scena ma zgasić wodę, a nie czyści całego DMX
// ============================================================================

inline void FalaJezioroStop(const FalaJezioroParametry& p = FalaJezioroDomyslna()) {
    if (!g_falaAktywna) return;
    g_falaAktywna = false;

    Lampa(p.busA, p.adresA + 4, 0);   // moc
    Lampa(p.busB, p.adresB + 4, 0);
    Lampa(p.busA, p.adresA + 5, 0);   // strobe — bezpieczeństwo
    Lampa(p.busB, p.adresB + 5, 0);
}

#endif
