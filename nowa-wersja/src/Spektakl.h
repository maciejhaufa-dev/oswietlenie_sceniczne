#ifndef SPEKTAKL_H
#define SPEKTAKL_H

#include <Arduino.h>
#include "Lampy.h"
#include "SilnikScen.h"

// ============================================================================
//  SPEKTAKL — który plik scen jest aktualnie grany
// ============================================================================
//  Na razie wybór jest compile-time (jeden plik = jeden build).
//  Docelowo ten sam interfejs będzie wypełniany z /shows/*.json na SPIFFS,
//  więc main.cpp i strona WWW nie będą wymagały zmian.
// ============================================================================

// --- zmienne stanu z main.cpp (potrzebne do maszyny stanów) ---
extern volatile int8_t currentScene;
extern volatile int16_t sceneStep;
extern unsigned long lastSceneTime;

// --- funkcja z main.cpp ---
void stopAll(bool verbose);

// --- makro do liczenia rozmiaru tablicy ---
#define ROZMIAR_TAB(t) (sizeof(t) / sizeof((t)[0]))

// ============================================================================
//  AKTUALNIE GRANY SPEKTAKL
// ============================================================================
//  Żeby zagrać inny spektakl: wskaż inny plik poniżej i skompiluj.
//  (Po fazie 2 wystarczy wybrać go z listy w telefonie.)
// ============================================================================

#include "Sceny.h"   // <-- TU podmieniasz spektakl

// --- interfejs dla main.cpp (nazwy zgodne z dotychczasowym kodem) ---
static const DefinicjaSceny* const sceny    = SCENY;
static const uint8_t                LICZBA_SCEN = LICZBA_SCEN_;

// ============================================================================
//  MASZYNA STANÓW
// ============================================================================

inline void UruchomSceneLogika(uint8_t id) {

    // Scena 0 = wygaszenie (wykonywana natychmiast w executeScene, tu bezpiecznik)
    if (id == 0) { stopAll(true); return; }
    if (id >= LICZBA_SCEN) return;

    const DefinicjaSceny& s = sceny[id];

    // --- scena typu "CIEMNOŚĆ" ---
    if (s.gasi) {
        if (sceneStep == 0) {
            stopAll(true);
            sceneStep++;
            lastSceneTime = millis();
        }
        return;
    }

    // --- scena bez kroków (nic nie robi) ---
    if (s.liczbaKrokow == 0 || s.kroki == nullptr) return;

    // --- kroki po kolei, po ostatnim scena trwa ---
    if (sceneStep < 0 || sceneStep >= (int16_t)s.liczbaKrokow) return;

    const Krok& k = s.kroki[sceneStep];

    // krok opóźniony: czekaj, potem wykonaj
    if (k.opoznienieMs > 0) {
        if (millis() - lastSceneTime < k.opoznienieMs) return;
    }

    WykonajKrok(k);
    sceneStep++;
    lastSceneTime = millis();
}

// ============================================================================
//  PODGLĄD Z EDYTORA (faza 3) — wykonaj scenę bez zmiany stanu maszyny
// ============================================================================
inline void PodgladSceny(uint8_t id) {
    if (id == 0) { stopAll(true); return; }
    if (id >= LICZBA_SCEN) return;
    const DefinicjaSceny& s = sceny[id];
    if (s.gasi) { stopAll(true); return; }
    for (uint8_t i = 0; i < s.liczbaKrokow; i++) WykonajKrok(s.kroki[i]);
}

#endif
