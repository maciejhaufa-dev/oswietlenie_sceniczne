// Test FALA JEZIORA na hoście (g++), bez ESP32.
// Sprawdza, że sekwencja mocy jest dokładnie taka, jak opisał operator:
//   rozbieg 0→100 na obu, zamach 100→200 na prawej, potem mijanie się w 150.

#include <cstdio>
#include <cmath>
#include <cstdlib>
#include "Arduino.h"

// ---- czas symulacji ----
static unsigned long g_now = 0;
unsigned long millis() { return g_now; }

// ---- zapis tego, co poszło na DMX: [bus][kanal] ----
static int g_dmx[30][520];
static int g_log[4000][3];
static int g_logN = 0;

void executeCommand(uint8_t target, uint8_t type, uint16_t p1, uint16_t p2) {
    (void)target;
    if (type == 2 && p1 > 0 && p1 <= 512) {
        if (target == 1) g_dmx[18][p1] = p2;
        if (target == 2) g_dmx[27][p1] = p2;
        if (g_logN < 4000) { g_log[g_logN][0] = target; g_log[g_logN][1] = p1; g_log[g_logN][2] = p2; g_logN++; }
    }
}

void stopAll(bool) { for (int i = 0; i < 30; i++) for (int j = 0; j < 520; j++) g_dmx[i][j] = 0; }

#include "FalaJezioro.h"

static int bledy = 0;
static void sprawdz(const char* co, bool ok) {
    if (!ok) { printf("  ✗ %s\n", co); bledy++; }
}
static bool eq(const char* co, int jest, int ma) {
    if (jest == ma) return true;
    printf("   ✗ %s: jest %d, ma być %d\n", co, jest, ma);
    return false;
}

// przelicz poziom po `ms` od startu (bez wysyłania)
static void poziom(unsigned long ms, int& a, int& b) {
    FalaJezioroParametry p = FalaJezioroDomyslna();
    FalaPoziomy(p, ms, a, b);
}

int main() {
    printf("\n=== TEST 1: rozbieg 0 → 100 na OBU (4 s) ===\n");
    {
        int a, b;

        poziom(0, a, b);
        sprawdz("start: oba na 0", eq("lewy", a, 0) && eq("prawy", b, 0));

        poziom(1000, a, b);
        sprawdz("1 s: oba równe (razem jadą)", eq("lewy", a, b));
        sprawdz("1 s: między 0 a 100", a > 0 && a < 100);

        poziom(2000, a, b);
        sprawdz("2 s (środek): oba 50", eq("lewy", a, 50) && eq("prawy", b, 50));

        poziom(4000 - 1, a, b);
        sprawdz("koniec rozbiegu: blisko 100", a >= 99 && a <= 100);
    }

    printf("\n=== TEST 2: zamach — lewy stoi 100, prawy 100 → 200 (2 s) ===\n");
    {
        int a, b;
        poziom(4000, a, b);
        sprawdz("t=4s: lewy 100, prawy 100", eq("lewy", a, 100) && eq("prawy", b, 100));

        poziom(4000 + 1000, a, b);
        sprawdz("t=5s: lewy NADAL 100", eq("lewy", a, 100));
        sprawdz("t=5s: prawy w połowie drogi", b > 100 && b < 200);

        poziom(4000 + 2000 - 1, a, b);
        sprawdz("koniec zamachu: prawy ~200", b >= 199 && b <= 200);
    }

    printf("\n=== TEST 3: fala — mijają się w 150, amplituda 100–200 ===\n");
    {
        int a, b;
        // t = 6 s = początek fazy 3 → dokładnie 100 / 200 (bez skoku!)
        poziom(6000, a, b);
        sprawdz("t=6s: BEZ SKOKU — lewy 100, prawy 200", eq("lewy", a, 100) && eq("prawy", b, 200));

        // 1/4 okresu = 2 s → kosinus 0 → oba 150
        poziom(6000 + 2000, a, b);
        sprawdz("t=8s: oba 150 (spotkanie)", eq("lewy", a, 150) && eq("prawy", b, 150));

        // 1/2 okresu = 4 s → kosinus -1 → lewy 200, prawy 100 (zamiana)
        poziom(6000 + 4000, a, b);
        sprawdz("t=10s: zamiana — lewy 200, prawy 100", eq("lewy", a, 200) && eq("prawy", b, 100));

        // 3/4 okresu = 6 s → znowu 150
        poziom(6000 + 6000, a, b);
        sprawdz("t=12s: znowu 150", eq("lewy", a, 150) && eq("prawy", b, 150));

        // pełny okres = 8 s → wraca do 100 / 200
        poziom(6000 + 8000, a, b);
        sprawdz("t=14s: pełny cykl — lewy 100, prawy 200", eq("lewy", a, 100) && eq("prawy", b, 200));

        // odległe w czasie — efekt NIE kończy się sam
        poziom(6000 + 8000 * 100, a, b);
        sprawdz("po 800 s: fala nadal żyje", a >= 100 && a <= 200 && b >= 100 && b <= 200);
    }

    printf("\n=== TEST 4: przez całą falę nigdy nie wychodzi z 100–200 ===\n");
    {
        FalaJezioroParametry p = FalaJezioroDomyslna();
        bool ok = true;
        for (unsigned long t = 6000; t < 6000 + 8000 * 3; t += 7) {
            int a, b;
            FalaPoziomy(p, t, a, b);
            if (a < 100 || a > 200 || b < 100 || b > 200) { ok = false; break; }
            if (a + b != 300) { ok = false; break; }     // zawsze naprzeciw siebie
        }
        sprawdz("zawsze 100–200 i suma 300", ok);
    }

    printf("\n=== TEST 5: strobe — 0 znaczy WYŁĄCZONY, nigdy 1–10 ===\n");
    {
        sprawdz("0% → 0", eq("strobe", FalaStrobe(0), 0));
        sprawdz("1% → 11", eq("strobe", FalaStrobe(1), 11));
        sprawdz("50% → 131", eq("strobe", FalaStrobe(50), 131));
        sprawdz("100% → 255", eq("strobe", FalaStrobe(100), 255));
        bool ok = true;
        for (int i = 1; i <= 100; i++) if (FalaStrobe((uint8_t)i) < 11) ok = false;
        sprawdz("żaden procent >0 nie daje 1–10", ok);
    }

    printf("\n=== TEST 6: start i stop naprawdę wysyłają kanały ===\n");
    {
        stopAll(true);
        for (int i = 0; i < 30; i++) for (int j = 0; j < 520; j++) g_dmx[i][j] = -1;
        g_logN = 0;

        g_now = 1000;
        FalaJezioroStart();

        sprawdz("L18 30=R=0 (turkus)", eq("ch30", g_dmx[18][30], 0));
        sprawdz("L18 31=G=120",       eq("ch31", g_dmx[18][31], 120));
        sprawdz("L18 32=B=190",       eq("ch32", g_dmx[18][32], 190));
        sprawdz("L18 34=moc 0",       eq("ch34", g_dmx[18][34], 0));
        sprawdz("L27 61=G=120",       eq("ch61", g_dmx[27][61], 120));
        sprawdz("L27 64=moc 0",       eq("ch64", g_dmx[27][64], 0));
        sprawdz("strobe 35 = 0",      eq("ch35", g_dmx[18][35], 0));
        sprawdz("strobe 65 = 0",      eq("ch65", g_dmx[27][65], 0));

        // klatka po 1 s
        g_now = 2000;
        FalaJezioro();
        sprawdz("po 1 s moc 34 > 0", g_dmx[18][34] > 0);
        sprawdz("po 1 s moc 34 < 100", g_dmx[18][34] < 100);
        sprawdz("obie magistrale równo", eq("34 vs 64", g_dmx[18][34], g_dmx[27][64]));

        // za szybka klatka ma być pominięta (oszczędzamy radio)
        int przed = g_dmx[18][34];
        g_now = 2010;
        FalaJezioro();
        sprawdz("klatka po 10 ms pominięta", eq("bez zmian", g_dmx[18][34], przed));

        // stop
        FalaJezioroStop();
        sprawdz("stop: moc 34 = 0", eq("ch34", g_dmx[18][34], 0));
        sprawdz("stop: moc 64 = 0", eq("ch64", g_dmx[27][64], 0));
        sprawdz("stop: strobe 35 = 0", eq("ch35", g_dmx[18][35], 0));
        sprawdz("stop: strobe 65 = 0", eq("ch65", g_dmx[27][65], 0));

        // po stopie fala nie może już nic wysyłać
        g_logN = 0;
        g_now = 9000;
        FalaJezioro();
        sprawdz("po stopie klatka nic nie wysyła", eq("pakietów", g_logN, 0));
    }

    printf("\n=== TEST 7: iskrzenie >0 naprawdę ustawia strobe ===\n");
    {
        FalaJezioroParametry p = FalaJezioroDomyslna();
        p.iskrzenie = 40;
        for (int i = 0; i < 30; i++) for (int j = 0; j < 520; j++) g_dmx[i][j] = -1;
        g_now = 5000;
        FalaJezioroStart(p);
        sprawdz("strobe 35 = 11 + ...", eq("ch35", g_dmx[18][35], FalaStrobe(40)));
        sprawdz("strobe 65 = to samo", eq("ch65", g_dmx[27][65], g_dmx[18][35]));
        sprawdz("strobe > 10", g_dmx[18][35] > 10);
        FalaJezioroStop(p);
    }

    printf("\n=== TEST 8: inne parametry (dłuższy cykl, węższy zakres) ===\n");
    {
        FalaJezioroParametry p = FalaJezioroDomyslna();
        p.okresMs = 16000;
        int a, b;
        FalaPoziomy(p, 6000, a, b);
        sprawdz("16 s cykl, t=6s: lewy 100 prawy 200", eq("l", a, 100) && eq("p", b, 200));
        FalaPoziomy(p, 6000 + 4000, a, b);
        sprawdz("16 s cykl, +4s: oba 150", eq("l", a, 150) && eq("p", b, 150));
    }

    printf("\n=== TEST 9: zabezpieczenia parametrów ===\n");
    {
        FalaJezioroParametry p = FalaJezioroDomyslna();
        p.okresMs = 0;                    // kretyńsko mały okres
        int a, b;
        FalaPoziomy(p, 6000, a, b);
        sprawdz("okres 0 nie wybucha", a >= 0 && a <= 255 && b >= 0 && b <= 255);

        p = FalaJezioroDomyslna();
        p.rozbiegMs = 0;                  // brak rozbiegu
        FalaPoziomy(p, 0, a, b);
        sprawdz("brak rozbiegu: od razu fazy 2", a == 100);
    }

    printf("\n---------------------------------------------\n");
    if (bledy == 0) printf("WSZYSTKIE TESTY OK ✅\n");
    else            printf("%d BŁĘDÓW ❌\n", bledy);
    return bledy ? 1 : 0;
}
