
#ifndef SIMPLE_DMX_H
#define SIMPLE_DMX_H

#include <Arduino.h>
#include <HardwareSerial.h>

class SimpleDMX {
private:
    static const uint16_t DMX_SIZE = 513;
    static const uint32_t DMX_BAUD = 250000;
    static const uint16_t BREAK_US = 176;
    static const uint16_t MAB_US = 12;

    HardwareSerial* dmxSerial;
    uint8_t* buffer;
    uint8_t txPin;
    bool active;
    unsigned long lastUpdate;

public:
    SimpleDMX() : dmxSerial(&Serial2), buffer(nullptr), active(false), lastUpdate(0) {}

    ~SimpleDMX() {
        if (buffer) free(buffer);
    }

    // ### ZMIANA 1: Funkcja begin przyjmuje teraz tylko jeden pin ###
    bool begin(uint8_t dmxPin) {
        txPin = dmxPin;

        buffer = (uint8_t*)malloc(DMX_SIZE);
        if (!buffer) return false;

        memset(buffer, 0, DMX_SIZE);
        buffer[0] = 0; // Start code

        // Inicjalizujemy port szeregowy
        dmxSerial->begin(DMX_BAUD, SERIAL_8N2, -1, txPin); // RX pin is not used
        active = true;
        return true;
    }

    void setChannel(uint16_t channel, uint8_t value) {
        if (active && channel >= 1 && channel <= 512) {
            buffer[channel] = value;
        }
    }

    void clear() {
        if (active) {
            memset(buffer + 1, 0, 512);
        }
    }

    void update() {
        if (!active || millis() - lastUpdate < 30) return;
        lastUpdate = millis();

        // ### ZMIANA 2: Usunięto sterowanie pinem Enable ###
        // Cała sekwencja jest teraz realizowana przez manipulację UART
        dmxSerial->end();
        pinMode(txPin, OUTPUT);
        digitalWrite(txPin, LOW);
        delayMicroseconds(BREAK_US);
        digitalWrite(txPin, HIGH);
        delayMicroseconds(MAB_US);
        
        dmxSerial->begin(DMX_BAUD, SERIAL_8N2, -1, txPin);
        dmxSerial->write(buffer, DMX_SIZE);
        dmxSerial->flush();
    }

    bool isActive() const { return active; }
};

#endif