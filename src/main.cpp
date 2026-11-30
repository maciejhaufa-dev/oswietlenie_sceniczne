/*
 * UNIWERSALNY SYSTEM OŚWIETLENIA SCENICZNEGO
 * Wersja: FINAL v6.0 (Dodano obsługę OTA)
 */

#include <Arduino.h>
#include <WiFi.h>
#include <esp_now.h>
#include "esp_wifi.h"
#include <dimmable_light.h> 
#include <ArduinoOTA.h>      // ### DODANE DLA OTA
#include <ESPmDNS.h>         // ### DODANE DLA OTA
#include <math.h>

#ifdef MASTER_NODE
#include <WebServer.h>
#include <ArduinoJson.h>
#include <SPIFFS.h>
#define DEFINIUJ_SCENY // Mówimy Sceny.h, że to tu ma stworzyć tablicę
#include "DMX.h"
#include "Spektakl.h" // Wybór spektaklu + silnik scen (pod spodem Sceny.h)
#elif defined(SLAVE_NODE)
#include "DMX.h"
#include "esp_private/wifi.h"
#endif

const uint8_t BUILTIN_LED_PIN = 2;
const char* WIFI_SSID = "OSWIETLENIE SCENICZNE";
const char* WIFI_PASS = "Pasja2025";
const uint8_t WIFI_CHANNEL = 1;

/*##########################################################
                _______________

                 ESP-32 PINOUT
                _______________

    ======      N.C.    |   D5      (OUT 4)
    (DIM4)      D26     |   D17     (OUT 3)
    (DIM3)      D27     |   D16     (OUT 2)
    (DIM2)      D14     |   D4      (OUT 1)
    (DIM1)      D12     |   D2      (EXTERNAL LED)
    (DMX)       D13     |   D15     (ZERO-CROSS)
    (IN-)       GND     |   GND     (OUT-)
    (IN+)       VIN     |   +3,3V   (OUT+)

###########################################################*/



// ###  DEFINICJE PINÓW ###
const uint8_t DMX_PIN = 13;  // Wyjście DMX

// Piny dla lamp ON/OFF (Typ 3)
const uint8_t GPIO_PINS[] = {4, 16, 17, 5};

// Piny dla lamp PWM (Typ 1) - ściemniacz fazowy
const uint8_t PWM_PINS[] = {12, 14, 27, 26};
const uint8_t NUM_DIMMER_CHANNELS = 4; // Używamy tylko 4 kanałów ze względu na ograniczenie timerów ESP32

// Pin detekcji przejścia przez zero dla wszystkich kanałów
const uint8_t ZC_PIN = 15;

// ### OBIEKTY DLA ŚCIEMNIACZY (ZMIANA NA dimmable_light.h) ###
// Tworzymy obiekty DimmableLight dla każdego z 4 kanałów.
// Konstruktor przyjmuje tylko pin wyjściowy. Pin ZC jest ustawiany globalnie w setup().
DimmableLight dimmer_ch1(PWM_PINS[0]);
DimmableLight dimmer_ch2(PWM_PINS[1]);
DimmableLight dimmer_ch3(PWM_PINS[2]);
DimmableLight dimmer_ch4(PWM_PINS[3]);

// Umieszczamy wskaźniki do obiektów w tablicy dla łatwiejszego dostępu
DimmableLight* dimmers[NUM_DIMMER_CHANNELS] = {&dimmer_ch1, &dimmer_ch2, &dimmer_ch3, &dimmer_ch4};


//-----------------------------------------------------------
uint8_t MASTER_MAC[] = {0x78, 0x21, 0x84, 0x8D, 0x6C, 0x98};
uint8_t MAC_LEFT[]   = {0xB0, 0xA7, 0x32, 0x28, 0xF3, 0xE0};
uint8_t MAC_RIGHT[]  = {0xB0, 0xA7, 0x32, 0x28, 0x7F, 0xA0};

struct DataPacket {
    uint8_t target, type, sceneId; uint16_t param1, param2;
} __attribute__((packed));

SimpleDMX dmx;
//############################################################################################################
//############################################################################################################
//      MASTER NODE
//############################################################################################################
//############################################################################################################

#ifdef MASTER_NODE
WebServer server(80);
struct SlaveStatus {
    bool connected = false; int8_t rssi = -100; uint8_t quality = 0; unsigned long lastSeen = 0; uint8_t mac[6];
};
SlaveStatus leftSlave, rightSlave;

// ### ZMIANA DLA MASZYNY STANÓW ###
volatile int8_t currentScene = 0;   // numer_sceny
volatile int16_t sceneStep = 0;     // krok_sceny (używamy int16, aby pomieścić wiele kroków)
unsigned long lastSceneTime = 0;    // Czas ostatniej akcji w maszynie stanów

unsigned long lastPing = 0;
String serialCmdBuffer = "";

void executeCommand(uint8_t target, uint8_t type, uint16_t p1, uint16_t p2);
void executeScene(uint8_t id);
void stopAll(bool verbose);
void processSerialCommand(String cmd);
void handleRoot(); void handleCSS(); void handleJS();
void handleApiStatus(); void handleApiScene(); 
void handleApiReset(); 
void handleFavicon(); void handleNotFound();


void onDataSent(const uint8_t *mac, esp_now_send_status_t status){
    if (status != ESP_NOW_SEND_SUCCESS) {
        //Serial.printf("Błąd wysyłania do %02X:%02X:%02X:%02X:%02X:%02X\n", mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
    }
}

void onDataRecv(const uint8_t *mac, const uint8_t *data, int len) {
    if (len == sizeof(int8_t)) {
        int8_t rssi = *((int8_t*)data);
       // Serial.printf("Otrzymano odpowiedź RSSI: %d od %02X:%02X:%02X:%02X:%02X:%02X\n", rssi, mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);

        if (memcmp(mac, MAC_LEFT, 6) == 0) {
            leftSlave.connected = true;
            leftSlave.lastSeen = millis();
            leftSlave.rssi = rssi;
            leftSlave.quality = map(constrain(rssi, -100, -30), -100, -30, 0, 100);
        }
        else if (memcmp(mac, MAC_RIGHT, 6) == 0) {
            rightSlave.connected = true;
            rightSlave.lastSeen = millis();
            rightSlave.rssi = rssi;
            rightSlave.quality = map(constrain(rssi, -100, -30), -100, -30, 0, 100);
        }
    }
}

void executeCommand(uint8_t target, uint8_t type, uint16_t p1, uint16_t p2) {
    if (target == 0) { // Master
        switch (type) {
            case 0: // ON/OFF
                digitalWrite(p1, p2);
                break;
            case 1: // PWM
                for(uint8_t i = 0; i < NUM_DIMMER_CHANNELS; i++) {
                    if (PWM_PINS[i] == p1) {
                        int brightness_val = map(p2, 0, 100, 0, 255);
                        dimmers[i]->setBrightness(brightness_val);
                        break;
                    }
                }
                break;
            case 2: // DMX
                if (p1 == 0) { dmx.clear(); } else { dmx.setChannel(p1, p2); }
                break;
        }
    } else { // Slave
        DataPacket packet = {target, type, (uint8_t)currentScene, p1, p2};
        uint8_t* targetMAC = (target == 1) ? MAC_LEFT : MAC_RIGHT;
        esp_now_send(targetMAC, (uint8_t*)&packet, sizeof(packet));
        delay(2);
    }
}

void stopAll(bool verbose) {
    if (verbose) Serial.println("\n■ WYGASZANIE WSZYSTKIEGO (STOP ALL)");
    
    // 1. Reset zmiennych logicznych
    currentScene = 0;
    sceneStep = 0;
    
    // 2. Wygaszenie Lokalne (Master)
    dmx.clear();
    for (auto pin : GPIO_PINS) digitalWrite(pin, LOW);
    for (uint8_t i = 0; i < NUM_DIMMER_CHANNELS; i++) {
        dimmers[i]->setBrightness(0);
    }

    // 3. Wygaszenie Zdalne (Slave)
    // Wysyłamy pakiet STOP (0xFF) dwukrotnie, dla pewności!
    DataPacket stopPacket = {0, 0xFF, 0, 0, 0};
    
    for(int i=0; i<2; i++) {
        stopPacket.target = 1;
        esp_now_send(MAC_LEFT, (uint8_t*)&stopPacket, sizeof(stopPacket));
        delay(2); // Krótka przerwa dla radia
        
        stopPacket.target = 2;
        esp_now_send(MAC_RIGHT, (uint8_t*)&stopPacket, sizeof(stopPacket));
        delay(2); // Krótka przerwa dla radia
    }
}

void executeScene(uint8_t id) {
    // ### POPRAWKA KRYTYCZNA: Obsługa STOP (0) ###
    // Jeśli żądana jest scena 0, wykonujemy wygaszenie NATYCHMIAST,
    // bez czekania na pętlę loop.
    if (id == 0) {
        stopAll(true);
        return;
    }

    if (id >= LICZBA_SCEN) return; 
    if (currentScene == id) return; // Nie restartujemy tej samej sceny (chyba że to 0, obsłużone wyżej)

    // Ustawienie nowej sceny
    currentScene = id;
    sceneStep = 0;      
    lastSceneTime = millis();  // NIE 0 — inaczej pierwszy krok z opóźnieniem rusza natychmiast
    
    Serial.printf("\n▶ Ustawiono scenę %d\n", id);
}

void processSerialCommand(String cmd) {
    cmd.toLowerCase();
    Serial.println(); Serial.println("> " + cmd);
    bool commandProcessed = false; 

    int firstSpace = cmd.indexOf(' ');
    String targetStr = (firstSpace != -1) ? cmd.substring(0, firstSpace) : cmd;
    String commandStr = (firstSpace != -1) ? cmd.substring(firstSpace + 1) : "";
    uint8_t targetId = 255;
    if (targetStr == "master" || targetStr == "m") targetId = 0;
    else if (targetStr == "lewy" || targetStr == "l") targetId = 1;
    else if (targetStr == "prawy" || targetStr == "p") targetId = 2;
    if (targetId != 255) {
        commandProcessed = true; 
        int secondSpace = commandStr.indexOf(' ');
        String action = (secondSpace != -1) ? commandStr.substring(0, secondSpace) : commandStr;
        String params = (secondSpace != -1) ? commandStr.substring(secondSpace + 1) : "";
        if (action == "dmx") {
            int thirdSpace = params.indexOf(' ');
            if (thirdSpace > 0) { int chan = params.substring(0, thirdSpace).toInt(); int val = params.substring(thirdSpace + 1).toInt(); executeCommand(targetId, 2, chan, val); }
            else if (params == "clear") { executeCommand(targetId, 2, 0, 0); }
        } else if (action == "gpio") {
            int thirdSpace = params.indexOf(' ');
            if (thirdSpace > 0) { int idx = params.substring(0, thirdSpace).toInt(); int val = params.substring(thirdSpace + 1).toInt(); executeCommand(targetId, 0, idx, val); }
        } else if (action == "pwm") {
            int thirdSpace = params.indexOf(' ');
            if (thirdSpace > 0) { int pinNum = params.substring(0, thirdSpace).toInt(); int val = params.substring(thirdSpace + 1).toInt(); executeCommand(targetId, 1, pinNum, val); }
        } 
        // ### NOWOŚĆ: Obsługa komendy "restart" dla Slave'ów ###
        else if (action == "restart") {
            DataPacket resetPacket = {0, 0xFD, 0, 0, 0};
            uint8_t* targetMAC = (targetId == 1) ? MAC_LEFT : MAC_RIGHT;
            esp_err_t result = esp_now_send(targetMAC, (uint8_t*)&resetPacket, sizeof(resetPacket));
            if (result == ESP_OK) {
                Serial.printf("Wysłano żądanie restartu do Slave'a %s\n", (targetId == 1) ? "Lewego" : "Prawego");
            } else {
                Serial.printf("Błąd wysyłania żądania restartu do Slave'a\n");
            }
        }
          else {
            Serial.println("? Nieznana komenda dla celu.");
            commandProcessed = false; 
        }
    } else {
        if (targetStr == "help") {
            // Dodaj do listy komend: lewy restart, prawy restart
            Serial.println("\n╔════════════════════════════════════════════════════════╗");
            Serial.println("║                  DOSTĘPNE KOMENDY                      ║");
            Serial.println("╠════════════════════════════════════════════════════════╣");
            Serial.println("║ help               - Ta pomoc                          ║");
            Serial.println("║ status             - Status połączeń i sceny           ║");
            Serial.println("║ scenes             - Lista dostępnych scen             ║");
            Serial.println("║ scene X            - Uruchom scenę X (0-...)           ║");
            Serial.println("║ stop               - Wyłącz wszystko (Scena 0)         ║");
            Serial.println("║ restart            - Restartuj Mastera                 ║");
            Serial.println("║ lewy restart       - Restartuj lewego Slave'a          ║");
            Serial.println("║ prawy restart      - Restartuj prawego Slave'a         ║");
            Serial.println("║--------------------------------------------------------║");
            Serial.println("║ Przykłady komend adresowanych:                         ║");
            Serial.println("║   master dmx 1 255 - Ustaw DMX kanał 1 na Masterze     ║");
            Serial.println("║   lewy gpio 2 1    - Włącz GPIO pin 2 na Lewym         ║");
            Serial.println("║   p pwm 32 50      - Ustaw PWM pin 32 na Prawym na 50% ║");
            Serial.println("╚════════════════════════════════════════════════════════╝");
        } else if (targetStr == "status") {
            Serial.printf("\n[STATUS]\n  Lewy: %s (%d%%) | Prawy: %s (%d%%)\n  Scena: %s (Krok: %d)\n", 
                leftSlave.connected ? "OK" : "BRAK", leftSlave.quality, 
                rightSlave.connected ? "OK" : "BRAK", rightSlave.quality, 
                (currentScene == 0) ? "WYGASZONE" : sceny[currentScene].nazwa,
                sceneStep);
        } else if (targetStr == "scenes") {
            Serial.println("\n[SCENY]");
            for (int i=0; i<LICZBA_SCEN; i++) Serial.printf("  %d: %s\n", i, sceny[i].nazwa);
        } else if (targetStr == "scene") {
            int id = commandStr.toInt();
            if (id < LICZBA_SCEN) executeScene(id); else Serial.println("! Błędny numer sceny");
        } else if (targetStr == "stop") {
            executeScene(0);
        } else if (targetStr == "restart") {
            ESP.restart();
        } else Serial.println("? Nieznana komenda.");
    }
    
    // Mignij diodą, jeśli przetworzono jakąkolwiek poprawną komendę
    if (commandProcessed) {
        digitalWrite(BUILTIN_LED_PIN, HIGH);
        delay(50);
        digitalWrite(BUILTIN_LED_PIN, LOW);
    }
}

void handleRoot() { 
    if (SPIFFS.exists("/index.html")) { 
        File file = SPIFFS.open("/index.html", "r"); 
        server.streamFile(file, "text/html"); 
        file.close(); 
    } else {
        server.send(200, "text/html", "<h1>File not found</h1>"); 
    }
}

void handleCSS() { if (SPIFFS.exists("/style.css")) { File f = SPIFFS.open("/style.css", "r"); server.streamFile(f, "text/css"); f.close(); } }
void handleJS() { if (SPIFFS.exists("/script.js")) { File f = SPIFFS.open("/script.js", "r"); server.streamFile(f, "application/javascript"); f.close(); } }

void handleApiStatus() {
    JsonDocument doc;
    doc["leftSlave"]["connected"] = leftSlave.connected; doc["leftSlave"]["quality"] = leftSlave.quality;
    doc["rightSlave"]["connected"] = rightSlave.connected; doc["rightSlave"]["quality"] = rightSlave.quality;
    doc["currentScene"] = currentScene;
    // Dodajemy krok sceny do API
    doc["currentStep"] = sceneStep; 
    JsonArray scenes = doc["scenes"].to<JsonArray>();
    for (uint8_t i = 0; i < LICZBA_SCEN; i++) {
        JsonObject s = scenes.add<JsonObject>(); s["id"] = i; s["name"] = sceny[i].nazwa; s["description"] = sceny[i].opis;
    }
    String response; serializeJson(doc, response);
    server.send(200, "application/json", response);
}

void handleApiScene() {
    if (!server.hasArg("plain")) return server.send(400);
    JsonDocument doc;
    deserializeJson(doc, server.arg("plain"));
    int id = doc["sceneId"];
    if (id >= 0 && id < LICZBA_SCEN) executeScene(id);
    server.send(200, "application/json", "{\"status\":\"ok\"}");
}

// void handleApiReset() {
//     if (!server.hasArg("plain")) {
//         server.send(400, "application/json", "{\"error\":\"Missing payload\"}");
//         return;
//     }
    
//     JsonDocument doc;
//     deserializeJson(doc, server.arg("plain"));
//     const char* target = doc["target"];

//     if (target == nullptr) {
//         server.send(400, "application/json", "{\"error\":\"Invalid payload\"}");
//         return;
//     }
    
//     uint8_t* targetMAC = nullptr;

//     if (strcmp(target, "left") == 0) {
//         targetMAC = MAC_LEFT;
//     } else if (strcmp(target, "right") == 0) {
//         targetMAC = MAC_RIGHT;
//     }

//     if (targetMAC != nullptr) {
//         DataPacket resetPacket = {0, 0xFD, 0, 0, 0}; 
//         esp_err_t result = esp_now_send(targetMAC, (uint8_t*)&resetPacket, sizeof(resetPacket));
        
//         if (result == ESP_OK) {
//             Serial.printf("Wysłano żądanie restartu do Slave'a %s\n", target);
//             server.send(200, "application/json", "{\"status\":\"ok\"}");
//         } else {
//             Serial.printf("Błąd wysyłania żądania restartu do Slave'a %s\n", target);
//             server.send(500, "application/json", "{\"error\":\"send_failed\"}");
//         }
//     } else {
//         server.send(400, "application/json", "{\"error\":\"invalid_target\"}");
//     }
// }

void handleApiReset() {
    if (!server.hasArg("plain")) {
        server.send(400, "application/json", "{\"error\":\"Missing payload\"}");
        return;
    }
    
    JsonDocument doc;
    deserializeJson(doc, server.arg("plain"));
    const char* target = doc["target"];

    if (target == nullptr) {
        server.send(400, "application/json", "{\"error\":\"Invalid payload\"}");
        return;
    }
    
    // ### GLOBALNY RESET SYSTEMU (Sekwencja Startowa) ###
    if (strcmp(target, "master") == 0) {
        // 1. Wysyłamy rozkaz do Slave'ów: "Reset za 2000ms!"
        // param1 = 2000 (czas oczekiwania dla Slave)
        DataPacket resetPacket = {0, 0xFD, 0, 2000, 0}; 
        
        // Do lewego
        esp_now_send(MAC_LEFT, (uint8_t*)&resetPacket, sizeof(resetPacket));
        delay(10); 
        
        // Do prawego
        esp_now_send(MAC_RIGHT, (uint8_t*)&resetPacket, sizeof(resetPacket));
        delay(10);

        // 2. Informujemy przeglądarkę
        server.send(200, "application/json", "{\"status\":\"system_rebooting\"}");
        delay(500); // Czas na wysłanie odpowiedzi HTTP
        
        // 3. Restartujemy Mastera TERAZ
        // Slave'y zrestartują się za ok. 2.5 sekundy od tego momentu.
        // Master wstanie w ok. 2 sekundy, więc będzie gotowy na ich powrót.
        ESP.restart();
        return;
    }
    
    // --- Reset pojedynczego Slave'a (Natychmiastowy) ---
    uint8_t* targetMAC = nullptr;
    if (strcmp(target, "left") == 0) targetMAC = MAC_LEFT;
    else if (strcmp(target, "right") == 0) targetMAC = MAC_RIGHT;

    if (targetMAC != nullptr) {
        // Tu param1 = 10 (natychmiastowy reset)
        DataPacket resetPacket = {0, 0xFD, 0, 10, 0}; 
        esp_err_t result = esp_now_send(targetMAC, (uint8_t*)&resetPacket, sizeof(resetPacket));
        
        if (result == ESP_OK) server.send(200, "application/json", "{\"status\":\"ok\"}");
        else server.send(500, "application/json", "{\"error\":\"send_failed\"}");
    } else {
        server.send(400, "application/json", "{\"error\":\"invalid_target\"}");
    }
}
void handleApiSkip() {
    if (server.method() != HTTP_POST) {
        server.send(405, "text/plain", "Method Not Allowed");
        return;
    }
    
    // Logika SKIP
    sceneStep++; 
    lastSceneTime = millis() - 9999999; 
    
    server.send(200, "application/json", "{\"status\":\"skipped\"}");
}

void handleFavicon() { server.send(204); }
void handleNotFound() { server.send(404, "text/plain", "Not found"); }
#endif

//############################################################################################################
//############################################################################################################
//      SLAVE NODE
//############################################################################################################
//############################################################################################################
#ifdef SLAVE_NODE

// Zmienna do przechowywania siły sygnału ostatniego pakietu od Mastera
volatile int8_t last_rssi = -100;

// Struktura nagłówka ramki 802.11, potrzebna do "podsłuchania" MAC adresuś
typedef struct {
    unsigned frame_ctrl:16;
    unsigned duration_id:16;
    uint8_t addr1[6]; /* receiver address */
    uint8_t addr2[6]; /* sender address */
    uint8_t addr3[6]; /* filtering address */
    unsigned sequence_ctrl:16;
    uint8_t addr4[6]; /* optional */
} wifi_ieee80211_mac_hdr_t;

// Funkcja callback "nasłuchująca" wszystkie pakiety w tle
void IRAM_ATTR promiscuous_rx_cb(void *buf, wifi_promiscuous_pkt_type_t type) {
    wifi_promiscuous_pkt_t* pkt = (wifi_promiscuous_pkt_t*)buf;

    if (pkt->rx_ctrl.sig_len < sizeof(wifi_ieee80211_mac_hdr_t)) {
        return;
    }

    wifi_ieee80211_mac_hdr_t* hdr = (wifi_ieee80211_mac_hdr_t*)pkt->payload;

    if (memcmp(hdr->addr2, MASTER_MAC, 6) == 0) {
        last_rssi = pkt->rx_ctrl.rssi;
    }
}


void OnDataRecv(const uint8_t * mac, const uint8_t *incomingData, int len) {
    DataPacket packet;
    if (len == sizeof(packet)) {
        memcpy(&packet, incomingData, sizeof(packet));
        
        uint8_t myId = 0;
        #ifdef SLAVE_LEFT
        myId = 1;
        #endif
        #ifdef SLAVE_RIGHT
        myId = 2;
        #endif
        
        bool commandProcessed = false; // Flaga do śledzenia, czy komenda została wykonana

        // Sprawdzanie komend globalnych, które nie są adresowane do konkretnego Slave'a
        if (packet.type == 0xFF) { // STOP ALL
           // Serial.println("  > Otrzymano komendę globalną STOP");
            
            // ### NOWOŚĆ: Dodano wyłączanie lamp ON/OFF (GPIO) ###
            for (auto pin : GPIO_PINS) {
                digitalWrite(pin, LOW);
            }
            
            for(uint8_t i = 0; i < NUM_DIMMER_CHANNELS; i++) {
                dimmers[i]->setBrightness(0);
            }
            
            dmx.clear();
            commandProcessed = true;
        } 
        else if (packet.type == 0xFE) { // PING
            esp_now_send(MASTER_MAC, (uint8_t*)&last_rssi, sizeof(last_rssi));
        }
        else if (packet.type == 0xFD) { // RESET
          //  Serial.println("  > Otrzymano komendę zdalnego restartu. Restartuję...");
            commandProcessed = true; 
            
            if (packet.param1 > 0) {
                delay(packet.param1);
            } else {
                delay(50); // Domyślne szybkie przeładowanie
            }
            ESP.restart();
        }
        // Dopiero potem sprawdzamy komendy adresowane do nas
        else if (packet.target == myId) {
            switch (packet.type) {
                case 0: // ON/OFF
                    digitalWrite(packet.param1, packet.param2);
                    commandProcessed = true;
                    break;
                case 1: // PWM
                    for(uint8_t i = 0; i < NUM_DIMMER_CHANNELS; i++) {
                        if (PWM_PINS[i] == packet.param1) {
                            int brightness_val = map(packet.param2, 0, 100, 0, 255);
                            dimmers[i]->setBrightness(brightness_val);
                            commandProcessed = true;
                            break;
                        }
                    }
                    break;
                case 2: // DMX
                    if (packet.param1 == 0) {
                        dmx.clear();
                    } else {
                        dmx.setChannel(packet.param1, packet.param2);
                    }
                    commandProcessed = true;
                    break;
            }
        }

      /*  if(commandProcessed) {
            digitalWrite(BUILTIN_LED_PIN, HIGH);
            delay(50);
            digitalWrite(BUILTIN_LED_PIN, LOW);
        }*/

        if (packet.type == 0xFD) {
            delay(50);
            ESP.restart();
        }
    } 
}
#endif

//############################################################################################################
//############################################################################################################
//      SETUP
//############################################################################################################
//############################################################################################################
void setup() {
    Serial.begin(115200);
    delay(1000);
    //URUCHOMIENIE GENERATORA LICZB LOSOWYCH
    randomSeed(esp_random());
    // =================================================================
    // =========== SEKCJA WSPÓLNA DLA MASTERA I SLAVE'ÓW ===========
    // =================================================================

    pinMode(BUILTIN_LED_PIN, OUTPUT);
    for(int i=0; i<10; i++)
    {    digitalWrite(BUILTIN_LED_PIN, HIGH);
         delay(50);
         digitalWrite(BUILTIN_LED_PIN, LOW);
         delay(50);
    }

 
    // Najpierw konfigurujemy wszystkie piny jako wyjścia...
    for (auto pin : GPIO_PINS) {
        pinMode(pin, OUTPUT);
    }
    // ...a następnie upewniamy się, że wszystkie są w stanie niskim (wyłączone).
    for (auto pin : GPIO_PINS) {
        digitalWrite(pin, LOW);
    }
    
    for (auto pin : PWM_PINS) {
        digitalWrite(pin, 0);
    }
    
    // --- INICJALIZACJA ŚCIEMNIACZY DLA BIBLIOTEKI dimmable_light.h ---
    Serial.println("Inicjalizacja kanałów ściemniacza...");
    DimmableLight::setSyncPin(ZC_PIN);
    DimmableLight::begin();
    for (uint8_t i = 0; i < NUM_DIMMER_CHANNELS; i++) {
        dimmers[i]->setBrightness(0);
        Serial.printf("  > Kanał %d zainicjowany.\n", i);
    }
    
    // Inicjalizacja DMX
    Serial.print("Inicjalizacja DMX...");
    if (dmx.begin(DMX_PIN)) {
        dmx.clear();
        dmx.update();
        Serial.println(" ✓ OK");
    } else {
        Serial.println(" ✗ NIEDOSTĘPNY");
    }

    // =================================================================
    // =============== SEKCJE SPECYFICZNE DLA URZĄDZEŃ ===============
    // =================================================================
    
    #ifdef MASTER_NODE
    Serial.println("\n[SETUP] Tryb: MASTER");
    WiFi.mode(WIFI_AP_STA);
    esp_wifi_set_channel(WIFI_CHANNEL, WIFI_SECOND_CHAN_NONE);
    WiFi.softAP(WIFI_SSID, WIFI_PASS, WIFI_CHANNEL);
    esp_wifi_set_mac(WIFI_IF_AP, &MASTER_MAC[0]);
    if (esp_now_init() == ESP_OK) {
        esp_now_register_send_cb(onDataSent);
        esp_now_register_recv_cb(onDataRecv);
        esp_now_peer_info_t peerInfo = {};
        peerInfo.channel = WIFI_CHANNEL;
        peerInfo.encrypt = false;
        memcpy(peerInfo.peer_addr, MAC_LEFT, 6); esp_now_add_peer(&peerInfo);
        memcpy(peerInfo.peer_addr, MAC_RIGHT, 6); esp_now_add_peer(&peerInfo);
    }
    SPIFFS.begin(true);
    server.on("/", HTTP_GET, handleRoot); 
    server.on("/style.css", HTTP_GET, handleCSS); 
    server.on("/script.js", HTTP_GET, handleJS);
    server.on("/api/status", HTTP_GET, handleApiStatus); 
    server.on("/api/scene", HTTP_POST, handleApiScene);
    server.on("/api/reset", HTTP_POST, handleApiReset); 
    server.on("/favicon.ico", HTTP_GET, handleFavicon); 
    server.on("/api/skip", handleApiSkip);

    server.onNotFound(handleNotFound);
    server.begin();
    #endif

    #ifdef SLAVE_NODE
    WiFi.mode(WIFI_STA);
    esp_wifi_set_channel(WIFI_CHANNEL, WIFI_SECOND_CHAN_NONE);
    WiFi.begin(WIFI_SSID, WIFI_PASS);
    
    #ifdef SLAVE_LEFT
    Serial.println("\n[SETUP] Tryb: SLAVE LEWY");
    esp_wifi_set_mac(WIFI_IF_STA, &MAC_LEFT[0]);
    #elif defined(SLAVE_RIGHT)
    Serial.println("\n[SETUP] Tryb: SLAVE PRAWY");
    esp_wifi_set_mac(WIFI_IF_STA, &MAC_RIGHT[0]);
    #endif

    Serial.print("Łączenie z siecią '" + String(WIFI_SSID) + "'");
    while (WiFi.status() != WL_CONNECTED) {
        delay(500);
        Serial.print(".");
    }
    Serial.println(" POŁĄCZONO!");
    Serial.print("Adres IP: ");
    Serial.println(WiFi.localIP());

    if (esp_now_init() == ESP_OK) {
        esp_now_register_recv_cb(OnDataRecv);
        esp_now_peer_info_t masterInfo = {};
        masterInfo.channel = WIFI_CHANNEL;
        masterInfo.encrypt = false;
        memcpy(masterInfo.peer_addr, MASTER_MAC, 6);
        if(esp_now_add_peer(&masterInfo) != ESP_OK){ Serial.println("! Błąd dodawania Mastera jako peer"); } 
        else { Serial.println("✓ Master dodany jako peer"); }
    } else { Serial.println("! Błąd inicjalizacji ESP-NOW"); }
    
    esp_wifi_set_promiscuous(true);
    esp_wifi_set_promiscuous_rx_cb(&promiscuous_rx_cb);
    Serial.println("✓ Aktywowano nasłuchiwanie siły sygnału (RSSI).");

    #endif

    // =================================================================
    // ============== INICJALIZACJA OTA (WSPÓLNE) ======================
    // =================================================================
    
    ArduinoOTA.setHostname(OTA_HOSTNAME);
    ArduinoOTA.setPassword(OTA_PASSWORD);

    ArduinoOTA.onStart([]() {
        String type;
        if (ArduinoOTA.getCommand() == U_FLASH) {
            type = "sketch";
        } else { // U_SPIFFS
            type = "filesystem";
        }
        Serial.println("Rozpoczynanie aktualizacji " + type);
        digitalWrite(BUILTIN_LED_PIN, HIGH);
    });
    ArduinoOTA.onEnd([]() {
        Serial.println("\nZakończono.");
        digitalWrite(BUILTIN_LED_PIN, LOW);
    });
    ArduinoOTA.onProgress([](unsigned int progress, unsigned int total) {
        Serial.printf("Postęp: %u%%\r", (progress / (total / 100)));
    });
    ArduinoOTA.onError([](ota_error_t error) {
        Serial.printf("Błąd[%u]: ", error);
        if (error == OTA_AUTH_ERROR) Serial.println("Błąd autoryzacji");
        else if (error == OTA_BEGIN_ERROR) Serial.println("Błąd startu");
        else if (error == OTA_CONNECT_ERROR) Serial.println("Błąd połączenia");
        else if (error == OTA_RECEIVE_ERROR) Serial.println("Błąd odbioru");
        else if (error == OTA_END_ERROR) Serial.println("Błąd zakończenia");
        digitalWrite(BUILTIN_LED_PIN, LOW);
    });

    ArduinoOTA.begin();
    
    #ifdef MASTER_NODE
    Serial.println("\n✓ MASTER GOTOWY! IP: 192.168.4.1. OTA: " + String(OTA_HOSTNAME));
    #else
    Serial.println("✓ SLAVE GOTOWY! OTA: " + String(OTA_HOSTNAME));
    #endif
}
//############################################################################################################
//############################################################################################################
//      LOOP
//############################################################################################################
//############################################################################################################
void loop() {
    // Obsługa żądań aktualizacji OTA
    ArduinoOTA.handle();

    #ifdef MASTER_NODE
    server.handleClient();
    if (dmx.isActive()) dmx.update();

    // ### MASZYNA STANÓW - WYWOŁANIE CYKLICZNE ###
    // Jeśli wybrana jest scena inna niż 0 (OFF), wykonuj jej logikę w każdym obiegu pętli
    if (currentScene != 0) {
        UruchomSceneLogika(currentScene);
    }

    // ### NOWA, INTELIGENTNA OBSŁUGA MONITORA SZEREGOWEGO ###
    static String serialCmdBuffer = ""; // Bufor na wpisywane polecenie

// ---- OBSŁUGA SERIAL MONITOR ----
    while (Serial.available() > 0) {
        char receivedChar = Serial.read();

        // Obsługa klawisza Enter (nowa linia)
        if (receivedChar == '\n' || receivedChar == '\r') {
            serialCmdBuffer.trim();
            if (serialCmdBuffer.length() > 0) {
                processSerialCommand(serialCmdBuffer);
            }
            serialCmdBuffer = ""; // Wyczyść bufor po przetworzeniu
        }
        // Obsługa klawisza Backspace
        else if (receivedChar == '\b' || receivedChar == 127) { // 127 to kod DEL, który wysyła np. PuTTY
            if (serialCmdBuffer.length() > 0) {
                serialCmdBuffer.remove(serialCmdBuffer.length() - 1);
                // Wyślij sekwencję "backspace, spacja, backspace", aby wizualnie skasować znak w terminalu
                Serial.print("\b \b"); 
            }
        }
        // Obsługa wszystkich innych "drukowalnych" znaków
        else if (isprint(receivedChar)) {
            serialCmdBuffer += receivedChar;
            Serial.print(receivedChar); // Wyświetl wpisany znak na ekranie (echo)
        }
        // Wszystkie inne znaki (np. kody sterujące strzałek) są ignorowane
    }
    
    // ---- Logika pingu ----
    static unsigned long lastPingTime = 0;
    if (millis() - lastPingTime > 2000) {
        DataPacket ping = {0, 0xFE, 0, 0, 0};
        ping.target = 1; esp_now_send(MAC_LEFT, (uint8_t*)&ping, sizeof(ping));
        ping.target = 2; esp_now_send(MAC_RIGHT, (uint8_t*)&ping, sizeof(ping));
        lastPingTime = millis();
    }
    
    // Sprawdzanie timeoutu dla Slave'ów
    if (leftSlave.connected && millis() - leftSlave.lastSeen > 5000) { 
        leftSlave.connected = false; 
        leftSlave.quality = 0; 
        leftSlave.rssi = -100;
        // Serial.println("! Utracono połączenie z lewym Slavem."); // Wyciszone dla przejrzystości
    }
    if (rightSlave.connected && millis() - rightSlave.lastSeen > 5000) { 
        rightSlave.connected = false; 
        rightSlave.quality = 0; 
        rightSlave.rssi = -100;
        // Serial.println("! Utracono połączenie z prawym Slavem."); // Wyciszone dla przejrzystości
    }
    #endif
    // ---- Pętla LOOP dla Slave ----
    #ifdef SLAVE_NODE
    // Pusta pętla - ArduinoOTA.handle() jest najważniejsze
    if (dmx.isActive()) {
        dmx.update();
        }
    #endif
    
    delay(10);
}
