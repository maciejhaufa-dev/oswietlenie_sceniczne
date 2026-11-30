#!/bin/bash
# Test silnika scen na hoście (bez ESP32). Wymaga g++.
set -e
cd "$(dirname "$0")"
mkdir -p inc
python3 - <<'PY'
p='../src/Lampy.h'
s=open(p,encoding='utf-8').read()
s=s.replace('#include <Arduino.h>','#include "Arduino.h"\n#include <cstdarg>')
old='    if (indeks < 0 || indeks >= ILOSC_LAMP) return;'
new='    if (indeks < 0 || indeks >= ILOSC_LAMP) { printf("!! lampa %d poza zakresem\\n", nrLampy); return; }'
s=s.replace(old,new)
open('inc/Lampy.h','w',encoding='utf-8').write(s)
PY
g++ -std=c++17 -Wall -Wextra -I stub -I inc -I ../src -o test_silnik test_silnik.cpp
./test_silnik
