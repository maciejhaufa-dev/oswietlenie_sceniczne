#pragma once
#include <cstdint>
#include <cstring>
#include <cstdio>
typedef uint8_t byte;
#define HIGH 1
#define LOW 0
#define OUTPUT 1
#define INPUT 0
inline void pinMode(int,int){}
inline void digitalWrite(int,int){}
inline int  digitalRead(int){return 0;}
inline void delay(unsigned long){}
inline void delayMicroseconds(unsigned){}
unsigned long millis();
inline long map(long x,long a,long b,long c,long d){return (x-a)*(d-c)/(b-a)+c;}
inline long constrain(long x,long a,long b){return x<a?a:(x>b?b:x);}
#define IRAM_ATTR
struct SerialStub{ void begin(int){} void print(const char*){} void println(const char*){} void printf(const char*,...){} int available(){return 0;} int read(){return -1;} };
extern SerialStub Serial;
