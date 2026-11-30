#ifndef LAMPY_H
#define LAMPY_H

#include <Arduino.h>

// Deklaracja funkcji z main.cpp
void executeCommand(uint8_t target, uint8_t type, uint16_t p1, uint16_t p2);

// ============== DEFINICJE STAŁYCH DLA CZYTELNOŚCI KODU ==============
// Urządzenia docelowe
#define MASTER   0
#define SLAVE_L  1
#define SLAVE_P  2

// Stany dla lamp ON/OFF
#define LAMPA_ON    1
#define LAMPA_OFF   0

// Typy lamp (zgodne z executeCommand)
#define ON_OFF_TYPE   0 // typ 0 dla GPIO
#define PWM_TYPE      1 // typ 1 dla PWM
#define DMX_TYPE      2 // typ 2 dla DMX

// =========== PARAMETRY LAMP DMX ==================
// --- STARY DMX BAR ---
//  Kanał 1: RED (0-255)
//  Kanał 2: GREEN (0-255)
//  Kanał 3: BLUE (0-255)

// --- NOWY DMX BAR ---
//  Kanał 1: BRIGHTNESS (0-255)
//  Kanał 2: RED (0-255)
//  Kanał 3: GREEN (0-255)
//  Kanał 4: BLUE (0-255)

// --- MAŁY DMX ---
//  Kanał 1: MOC (0-255)
//  Kanał 2: RED (0-255)
//  Kanał 3: GREEN (0-255)
//  Kanał 4: BLUE (0-255)

// --- ŚREDNI DMX (WŁĄCZYĆ OPCJĘ 6-CHANNEL MODE) ---
//  Kanał 1: RED (0-255)
//  Kanał 2: GREEN (0-255)
//  Kanał 3: BLUE (0-255)
//  Kanał 4: WARM WHITE (0-255)
//  Kanał 5: BRIGHTNESS (0-255)

// --- DUŻY DMX (WŁĄCZYĆ OPCJĘ 10-CHANNEL MODE - A001 STATUS) ---
//  Kanał 1: BRIGHTNESS (0-255)
//  Kanał 2: RED (0-255)
//  Kanał 3: GREEN (0-255)
//  Kanał 4: BLUE (0-255)
//  Kanał 5: WHITE (0-255)
//  Kanał 6: AMBER (0-255)


// ============== STRUKTURA DEFINICJI LAMPY ==============
struct DefinicjaLampy {
    uint8_t plytka;
    uint8_t typ;
    uint16_t pin_lub_kanal;
};

// ============== TUTAJ DEFINIUJESZ SWOJE LAMPY ==============
static const DefinicjaLampy LAMPY[] = {
    // ################################
    //            MASTER 
    // ################################
    // ----- ON/OFF -----
    /* 1 */ { MASTER,  ON_OFF_TYPE, 4  },
    /* 2 */ { MASTER,  ON_OFF_TYPE, 16 },
    /* 3 */ { MASTER,  ON_OFF_TYPE, 17 },
    /* 4 */ { MASTER,  ON_OFF_TYPE, 5  },
    // ----- PWM (DIMMER) -----
    /* 5 */ { MASTER,  PWM_TYPE,    12 },
    /* 6 */ { MASTER,  PWM_TYPE,    14 },
    /* 7 */ { MASTER,  PWM_TYPE,    27 },
    /* 8 */ { MASTER,  PWM_TYPE,    26 },
    // ----- DMX -----
    /* 9 */ { MASTER,  DMX_TYPE,    0 },  // Lampa 9: Magistrala DMX na Masterze
    
    // ################################
    //            SLAVE LEWY 
    // ################################
    // ----- ON/OFF -----
    /* 10 */ { SLAVE_L, ON_OFF_TYPE, 4  },
    /* 11 */ { SLAVE_L, ON_OFF_TYPE, 16 },
    /* 12 */ { SLAVE_L, ON_OFF_TYPE, 17 },
    /* 13 */ { SLAVE_L, ON_OFF_TYPE, 5  },
    // ----- PWM (DIMMER) -----
    /* 14 */ { SLAVE_L, PWM_TYPE,    12 },
    /* 15 */ { SLAVE_L, PWM_TYPE,    14 },
    /* 16 */ { SLAVE_L, PWM_TYPE,    27 },
    /* 17 */ { SLAVE_L, PWM_TYPE,    26 },
    // ----- DMX -----
    /* 18 */ { SLAVE_L, DMX_TYPE,    0 },  // Lampa 18: Magistrala DMX na Slave'ie Lewym

    // ################################
    //            SLAVE PRAWY 
    // ################################
    // ----- ON/OFF -----
    /* 19 */ { SLAVE_P, ON_OFF_TYPE, 4  },
    /* 20 */ { SLAVE_P, ON_OFF_TYPE, 16 },
    /* 21 */ { SLAVE_P, ON_OFF_TYPE, 17 },
    /* 22 */ { SLAVE_P, ON_OFF_TYPE, 5  },
    // ----- PWM (DIMMER) -----
    /* 23 */ { SLAVE_P, PWM_TYPE,    12 },
    /* 24 */ { SLAVE_P, PWM_TYPE,    14 },
    /* 25 */ { SLAVE_P, PWM_TYPE,    27 },
    /* 26 */ { SLAVE_P, PWM_TYPE,    26 },
    // ----- DMX -----
    /* 27 */ { SLAVE_P, DMX_TYPE,    0 },  // Lampa 27: Magistrala DMX na Slave'ie Prawym
};
static const int ILOSC_LAMP = sizeof(LAMPY) / sizeof(DefinicjaLampy);

// ============== GŁÓWNA FUNKCJA STERUJĄCA ==============
void Lampa(int nrLampy, uint16_t funkcja_lub_kanal, uint8_t wartosc = 0) {
    int indeks = nrLampy - 1;
    if (indeks < 0 || indeks >= ILOSC_LAMP) return;

    const DefinicjaLampy& l = LAMPY[indeks];
    switch (l.typ) {
        case ON_OFF_TYPE:
            executeCommand(l.plytka, ON_OFF_TYPE, l.pin_lub_kanal, funkcja_lub_kanal);
            break;
        case PWM_TYPE:
            executeCommand(l.plytka, PWM_TYPE, l.pin_lub_kanal, funkcja_lub_kanal);
            break;
        case DMX_TYPE:
            // ### NOWA LOGIKA DMX ###
            // 'funkcja_lub_kanal' to teraz bezpośrednio numer kanału DMX.
            // 'wartosc' to jego wartość (0-255).
            executeCommand(l.plytka, DMX_TYPE, funkcja_lub_kanal, wartosc);
            break;
    }
}

#endif