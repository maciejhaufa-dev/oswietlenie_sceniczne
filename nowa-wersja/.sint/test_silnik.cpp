// Test silnika scen na hoście (g++), bez ESP32.
// Symuluje kolejkę akcji tak, jak robi to main.cpp:
//   • co wywołanie UruchomSceneLogika() = jeden obieg loop()
//   • millis() jest sterowane z zewnątrz (ms), więc czekanie da się przewinąć
//   • Lampa() jest podmieniona na zapis do listy wywołań (patrz .sint/Lampy.h)
//
// Cel: sprawdzić, że Sceny.h daje IDENTYCZNY stan świateł jak stary switch/case.

#include <cstdio>
#include <cstring>
#include <vector>
#include <string>
#include <cstdarg>

#include "Arduino.h"

// ---- globalny czas symulacji ----
static unsigned long g_now = 0;
unsigned long millis() { return g_now; }

// ---- stan wyjść ----
struct LampaStan {
    int onoff[28];
    int dim[28];
    int dmx[28][513];
    LampaStan() { memset(onoff, 0, sizeof(onoff)); memset(dim, 0, sizeof(dim)); memset(dmx, 0, sizeof(dmx)); }
};
static LampaStan g_stan;
static std::vector<std::string> g_log;
static bool g_loguj = false;

void zapisz(const char* fmt, ...) {
    if (!g_loguj) return;
    char buf[160];
    va_list ap; va_start(ap, fmt); vsnprintf(buf, sizeof(buf), fmt, ap); va_end(ap);
    g_log.push_back(buf);
}

// ---- stan maszyny scen (symuluje main.cpp) ----
volatile int8_t currentScene = 0;
volatile int16_t sceneStep = 0;
unsigned long lastSceneTime = 0;

// ---- stuby funkcji z hardware'u ----
void executeCommand(uint8_t target, uint8_t type, uint16_t p1, uint16_t p2) {
    (void)target;
    switch (type) {
        case 0: // ON/OFF
            if (p1 < 28) g_stan.onoff[p1] = p2 ? 1 : 0;
            zapisz("GPIO%d=%d", p1, p2);
            break;
        case 1: // PWM (main.cpp przyjmuje 0..100)
            if (p1 < 28) g_stan.dim[p1] = p2;
            zapisz("PWM%d=%d%%", p1, p2);
            break;
        case 2: // DMX
            if (p1 == 0) { memset(g_stan.dmx, 0, sizeof(g_stan.dmx)); zapisz("DMX_CLEAR"); }
            else if (p1 <= 512) { g_stan.dmx[0][p1] = p2; zapisz("DMX%d=%d", p1, p2); }
            break;
    }
}

void stopAll(bool) {
    memset(g_stan.onoff, 0, sizeof(g_stan.onoff));
    for (int i = 0; i < 28; i++) g_stan.dim[i] = 0;
    memset(g_stan.dmx, 0, sizeof(g_stan.dmx));
    zapisz("STOP_ALL");
}

// ---- silnik pod testem ----
#include "Spektakl.h"

// ---- odpowiednik executeScene() z main.cpp ----
void executeScene(int id) {
    if (id == 0) { stopAll(true); currentScene = 0; sceneStep = 0; return; }
    if (id >= LICZBA_SCEN) return;
    if (currentScene == id) return;
    currentScene = id;
    sceneStep = 0;
    lastSceneTime = 0;
}

// ile obiegów loop() potrzeba, żeby scena się "ustabilizowała"
static void przelacz(int id, unsigned long max_ms = 20000) {
    executeScene(id);
    unsigned long t = 0;
    const unsigned long krok_ms = 10;
    while (t < max_ms) {
        g_now = t;
        if (currentScene != 0) UruchomSceneLogika(currentScene);
        // scena stabilna, gdy wykonano wszystkie kroki
        int idc = currentScene;
        if (idc != 0) {
            const DefinicjaSceny& s = SCENY[idc];
            if (s.gasi || sceneStep >= (int)s.liczbaKrokow) break;
        } else break;
        t += krok_ms;
    }
}

// ---- HELPERS ----
static int  b(int k) { return g_stan.dmx[0][k]; }
static bool eq(const char* co, int a, int e) {
    if (a == e) return true;
    printf("   ✗ %s: jest %d, ma być %d\n", co, a, e);
    return false;
}

static int bledy = 0;
static void sprawdz(const char* nazwa, bool ok) {
    if (!ok) { printf("  ✗ %s\n", nazwa); bledy++; }
}

int main() {
    printf("\n=== TEST 1: Scena 1 (UPADEK) ===\n");
    stopAll(true); currentScene = 0; sceneStep = 0;
    przelacz(1);
    sprawdz("L10 ON", eq("onoff[4]", g_stan.onoff[4], 1));
    sprawdz("L11 ON", eq("onoff[16]", g_stan.onoff[16], 1));
    sprawdz("L21 ON", eq("onoff[17]", g_stan.onoff[17], 1));
    sprawdz("BAR_L jasnosc", eq("dmx[40]", b(40), 200));
    sprawdz("BAR_L R", eq("dmx[41]", b(41), 255));
    sprawdz("BAR_L G", eq("dmx[42]", b(42), 255));
    sprawdz("BAR_L B", eq("dmx[43]", b(43), 100));

    printf("\n=== TEST 2: Scena 3.1 SALON (krok 1 + czekaj 2s, krok 2) ===\n");
    stopAll(true); currentScene = 0; sceneStep = 0;
    przelacz(6);
    sprawdz("L22 OFF po kroku 2", eq("onoff[5]", g_stan.onoff[5], 0));
    sprawdz("BAR_T jasnosc 0", eq("dmx[10]", b(10), 0));
    sprawdz("L10 zostaje ON", eq("onoff[4]", g_stan.onoff[4], 1));

    printf("\n=== TEST 3: czekanie NIE wykonuje kroku 2 przed czasem ===\n");
    stopAll(true); currentScene = 0; sceneStep = 0;
    // zapal 3.0 (kazanie) zeby miec co gasic
    przelacz(5);
    sprawdz("L22 ON w 3.0", eq("onoff[5]", g_stan.onoff[5], 1));
    executeScene(6);                     // SALON
    g_now = 0;    UruchomSceneLogika(6); // krok 1 od razu
    sprawdz("po kroku 1: L22 nadal ON", eq("onoff[5]", g_stan.onoff[5], 1));
    g_now = 1000; UruchomSceneLogika(6);
    sprawdz("po 1s: L22 nadal ON (czeka 2s)", eq("onoff[5]", g_stan.onoff[5], 1));
    g_now = 2500; UruchomSceneLogika(6);
    sprawdz("po 2.5s: L22 OFF", eq("onoff[5]", g_stan.onoff[5], 0));

    printf("\n=== TEST 4: scena CIEMNOŚĆ gasi wszystko ===\n");
    przelacz(9);                         // gabinet
    sprawdz("przed: L12 ON", eq("onoff[17]", g_stan.onoff[17], 1));
    przelacz(11);                        // 4.2 ciemność
    sprawdz("po ciemności: L12 OFF", eq("onoff[17]", g_stan.onoff[17], 0));
    sprawdz("po ciemności: BAR_P 0", eq("dmx[70]", b(70), 0));

    printf("\n=== TEST 5: scena 5 (KAZANIE) jest stabilna (stary bug: nie kończyła) ===\n");
    stopAll(true); currentScene = 0; sceneStep = 0;
    executeScene(5);
    g_now = 0;    UruchomSceneLogika(5);
    g_now = 100;  UruchomSceneLogika(5);
    g_now = 1000; UruchomSceneLogika(5);
    sprawdz("krok nie rośnie w kółko", eq("sceneStep", (int)sceneStep, 1));
    sprawdz("L22 ON", eq("onoff[5]", g_stan.onoff[5], 1));

    printf("\n=== TEST 6: FINAŁ zapala wszystko co trzeba ===\n");
    stopAll(true); currentScene = 0; sceneStep = 0;
    przelacz(22);
    sprawdz("L10", eq("onoff[4]", g_stan.onoff[4], 1));
    sprawdz("L12", eq("onoff[17]", g_stan.onoff[17], 1));
    sprawdz("L1",  eq("onoff[4]", g_stan.onoff[4], 1));
    sprawdz("BAR_P R", eq("dmx[71]", b(71), 255));
    sprawdz("BAR_L R", eq("dmx[41]", b(41), 255));

    printf("\n=== TEST 7: bezpiecznik — akcja nie pasuje do lampy ===\n");
    g_loguj = true; g_log.clear();
    Akcja zla[] = { { 10, EFEKT_DIM, 50, 0, 0, 0, 0 } };  // L10 jest ON/OFF, nie DIM
    WykonajAkcje(zla[0]);
    sprawdz("nic nie wysłano", g_log.empty());
    g_loguj = false;

    printf("\n=== TEST 8: bar — adresy kanałów ===\n");
    sprawdz("BAR_LEWY adres 40", eq("adres", BARY[BAR_LEWY].adres, 40));
    sprawdz("BAR_LEWY lampa 18", eq("lampa", BARY[BAR_LEWY].lampa, 18));
    sprawdz("BAR_TYLNY adres 10", eq("adres", BARY[BAR_TYLNY].adres, 10));
    sprawdz("BAR_TYLNY lampa 27", eq("lampa", BARY[BAR_TYLNY].lampa, 27));
    sprawdz("BAR_PRAWY adres 70", eq("adres", BARY[BAR_PRAWY].adres, 70));

    printf("\n=== TEST 9: liczba scen i menu ===\n");
    sprawdz("23 wpisy (0 + 22)", eq("LICZBA_SCEN", (int)LICZBA_SCEN, 23));
    sprawdz("scena 0 = gasi", SCENY[0].gasi);

    printf("\n---------------------------------------------\n");
    if (bledy == 0) printf("WSZYSTKIE TESTY OK ✅\n");
    else            printf("%d BŁĘDÓW ❌\n", bledy);
    return bledy ? 1 : 0;
}
