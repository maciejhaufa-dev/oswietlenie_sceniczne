# 08 — FALA JEZIORA (efekt ciągły na dwóch magistralach DMX)

> **Status: ZAIMPLEMENTOWANE.** Edytor + firmware (stara wersja switch/case).
> Root `src/` **nietknięty** — gotowy plik do wklejenia: `nowa-wersja/firmware/FalaJezioro.h`

---

## 1. Co to robi

Operator klika scenę → dwie lampy DMX dostają jeziorny błękit, a ich **moc**
płynie w trzech fazach. Efekt trwa, dopóki operator nie wygasi sceny
albo nie przełączy na inną.

```
moc
255 ┤
200 ┤              ╭─────╮         ╭─────╮
    │             ╱       ╲       ╱       ╲
150 ┤            ╱         ╲     ╱         ╲       ← mijają się w 150
    │           ╱           ╲   ╱           ╲
100 ┤─────╮    ╱             ╲ ╱             ╲
    │     ╰────╯               V               ╲
  0 ┤ ╱
    └──┬──────┬────────┬──────────────────────────► czas
      F1     F2       F3
```

| Faza | Czas (domyślnie) | Magistrala A (L18) | Magistrala B (L27) |
| ---- | ---------------- | ------------------ | ------------------ |
| **F1 — rozbieg** | 0 → 4 s | 0 → 100 | 0 → 100 |
| **F2 — zamach** | 4 → 6 s | **stoi na 100** | 100 → 200 |
| **F3 — fala** | od 6 s, w kółko | 150 − 50·cos(ωt) | 150 + 50·cos(ωt) |

Faza 3 przy starcie (t=0) daje **dokładnie 100 / 200** — czyli F2 i F3
łączą się bez skoku. To jest cały trik.

---

## 2. Kanały DMX („DMX średni", tryb 6-kanałowy)

Typ **DMX średni** ma 6 kanałów, nie 3:

| Offset | Kanał | Znaczenie |
| ------ | ----- | --------- |
| +0 | 30 / 60 | **R** |
| +1 | 31 / 61 | **G** |
| +2 | 32 / 62 | **B** |
| +3 | 33 / 63 | **W** (warm white) |
| +4 | **34 / 64** | **JASNOŚĆ = moc** ← tym rusza fala |
| +5 | **35 / 65** | **STROBE** (0–10 wył., 11–255 prędkość) |

**Uwaga:** „kanały 30-32" to tylko kolor. Moc siedzi na 34 i 64.

Domyślny kolor (jeziorny turkus): `R=0, G=120, B=190, W=0`

---

## 3. Strobe

Pole `iskrzenie` (0–100 %):

| Wartość | Wysyłane | Efekt |
| ------- | -------- | ----- |
| 0 | **0** | wyłączony (domyślnie) |
| 1 % | 11 | najwolniejsze miganie |
| 50 % | 131 | średnie |
| 100 % | 255 | najszybsze |

**Nigdy nie wysyłamy 1–10** — to zakres „wyłączony" w typowych lampach;
wartość z tego przedziału skończyłaby się cichym, niepożądanym miganiem.

Przy `iskrzenie > 0` edytor pokazuje ostrzeżenie o fotowrażliwości,
a `FalaJezioroStop()` **zawsze** zeruje kanał strobe.

---

## 4. Parametry (`FalaJezioroParametry` / `FALA_DOMYSLNA`)

| Parametr | Domyślnie | Znaczenie |
| -------- | --------- | --------- |
| `busA`, `adresA` | 18, 30 | magistrala lewa |
| `busB`, `adresB` | 27, 60 | magistrala prawa |
| `r,g,b,w` | 0,120,190,0 | kolor |
| `mocMin` | 100 | dolina fali |
| `mocMax` | 200 | szczyt fali |
| `rozbiegMs` / `rozbiegS` | 4000 / 4 | F1 |
| `zamachMs` / `zamachS` | 2000 / 2 | F2 |
| `okresMs` / `okresS` | 8000 / 8 | F3 — pełny cykl |
| `iskrzenie` | 0 | strobe 0–100 % |

Rytm odświeżania: **~30 Hz** (`FALA_INTERWAL_MS = 33`) — tyle, ile i tak
odświeża się DMX na slave'ach. Każda klatka to 2 pakiety ESP-NOW,
~4 ms łącznie. Mieści się w budżecie pętli.

---

## 5. Wpięcie w starą wersję (`src/Sceny.h`)

```cpp
#include "FalaJezioro.h"      // na górze pliku

// ... w switch (id) dopisz nowy case:
case 23:
    if (sceneStep == 0) {
        FalaJezioroStart();          // kolory + start pomiaru czasu
        sceneStep++;
        lastSceneTime = millis();
    }
    FalaJezioro();                   // licz i wysyłaj (samo pilnuje 30 Hz)
    break;
```

**Zatrzymanie:**
- WYGAŚ WSZYSTKO / CIEMNOŚĆ → `stopAll()` czyści DMX, efekt gaśnie.
- Inna scena, która **nie** czyści DMX → dopisz `FalaJezioroStop();` na jej początku.

`FalaJezioroStop()` zeruje moc (34/64) i strobe (35/65) na obu magistralach.

---

## 6. Edytor

Modal „Dodaj akcję" → lista lampy → ostatnia pozycja **FALA**.

Formularz daje:
- dwie magistrale (bus + adres) z kontrolą kolizji kanałów,
- kolor RGBW + próbka koloru,
- moc min/max, cykl, rozbieg, zamach, iskrzenie,
- **wykres SVG** pierwszych dwóch cykli — widać, co się kupuje,
- ostrzeżenie przy strobe > 0.

Podgląd ESP-NOW wypisuje wszystkie pakiety, jakie pójdą na slave'y.

---

## 7. Testy

| Test | Zakres | Wynik |
| ---- | ------ | ----- |
| `nowa-wersja/.sint/test_fala.cpp` | 9 grup: fazy, matematyka, strobe, wysyłka, stop, parametry | ✅ |
| `nowa-wersja/edytor/_test_fala.js` | 58 asercji: model, formularz, render, ESP-NOW | 58/58 ✅ |
| `nowa-wersja/edytor/_test.js` | regresja edytora | 16/16 + 8/8 ✅ |
| `nowa-wersja/edytor/_render_check.js` | układ, tryby, drag&drop | 25/25 ✅ |
| `nowa-wersja/.sint/test_silnik` | regresja silnika | 9/9 ✅ |

Uruchomienie testów C++:
```bash
cd nowa-wersja/.sint
g++ -std=c++17 -I stub -I inc -I ../src -I ../firmware -o test_fala test_fala.cpp && ./test_fala
```
