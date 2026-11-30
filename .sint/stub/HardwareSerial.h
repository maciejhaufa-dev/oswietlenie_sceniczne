#pragma once
#include "Arduino.h"
#define SERIAL_8N2 0
struct HardwareSerial{ void begin(unsigned long,int,int,int){} void end(){} size_t write(const uint8_t*,size_t){return 0;} void flush(){} };
extern HardwareSerial Serial2;
