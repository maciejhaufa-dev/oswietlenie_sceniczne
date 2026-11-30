# 07 — Układ zatwierdzony przez użytkownika (punkt odniesienia)

> **Status: ZATWIERDZONE** przez użytkownika. Nie zmieniać bez pytania.
> Ten plik istnieje, bo przez trzy iteracje psułem układ, gubiąc listę scen
> i robiąc „trzecią kolumnę”. Poniżej jest dokładnie to, co działa.

---

## 1. Układ ekranu

```
┌──────────────────────────────────────────────────────────────────┐
│ WYGAŚ WSZYSTKO │ RESET MASTER │ status slave │ audio / zegar     │
├──────────────────────┬───────────────────────────────────────────┤
│ [ŚWIATŁA][SPEKTAKLE] │ [EDYTOR ŚWIATEŁ][SCENARIUSZ (PDF)]  📂    │
├──────────────────────┼───────────────────────────────────────────┤
│ [▶ GRAJ] [✎ EDYTUJ]  │                                           │
│ ──────────────────── │   JEDEN #pane-stack → przełącza panele    │
│  1.0  UPADEK  00:12  │                                           │
│  1.1  CIEMNOŚĆ 00:04 │   NUMER / NAZWA                           │
│  3.1  SALON   01:52  │   [ 3.1                  ]                │
│  …                   │   KROKI                                   │
│  + DODAJ SCENĘ*      │   ⏱ zwłoka [2] s                          │
│                      │   [+ akcja] [■ WYGAŚ]                     │
└──────────────────────┴───────────────────────────────────────────┘
   * tylko w trybie EDYTUJ
```

**Dwie kolumny. Nigdy trzy.**

## 2. Zasady, których nie wolno łamać

| # | Zasada | Dlaczego |
| - | ------ | -------- |
| 1 | **Lista scen jest ZAWSZE widoczna** w obu trybach | użytkownik traci orientację, gdy znika |
| 2 | Lista **zawsze w kolejności zapisanej** w spektaklu | to jest układ scenariusza |
| 3 | **GRAJ** = klik sceny odtwarza sekwencję | zachowanie z produkcji |
| 4 | **EDYTUJ** = klik sceny pokazuje parametry po prawej | bez przełączania zakładek ręcznie |
| 5 | Panele prawe w **jednym `#pane-stack`**, każdy `position:absolute; inset:0` | fizycznie nie mogą stać obok siebie |
| 6 | **Nie duplikować `renderScenes()`** — stara z `data/script.js` → `renderScenesLegacy()` | dwie wersje walczyły o kontener |
| 7 | Pasek `#tryb-pasek` **poza** kontenerem scen | stara `renderScenes()` robiła `innerHTML=''` |
| 8 | **Cache-busting** `?v=<timestamp>` przy każdym buildzie | inaczej przeglądarka podaje starą wersję |

## 3. Architektura plików

```
nowa-wersja/edytor/
├── _build.py       ← GENERATOR: data/index.html + _ed.css + _ed.js
├── _ed.css         ← TYLKO style edytora (źródło)
├── _ed.js          ← TYLKO logika edytora (źródło)
├── data.js         ← lampy L1-L27, typy DMX, biblioteka spektakli
├── index.html      ← WYGENEROWANY (nie edytować ręcznie)
├── style.css       ← WYGENEROWANY (oryginał + _ed.css)
├── script.js       ← WYGENEROWANY (oryginał + _ed.js)
├── _test.js        ← testy logiki (16/16)
└── _render_check.js← testy renderu + drag&drop (25/25)
```

**Edytujemy TYLKO `_ed.css`, `_ed.js`, `data.js`. Potem `python3 _build.py`.**

Nigdy nie edytuj `index.html` / `style.css` / `script.js` — build je nadpisze.

## 4. Model danych

```js
spektakl = { id, nazwa, opis, sceny: [ scena ] }

scena = {
  nazwa: '3.1',
  opis: 'SALON',
  czas: '01:52',        // dla operatora, widoczne na liście
  gasi: false,          // true = scena CIEMNOŚĆ (stopAll)
  kroki: [ krok ]
}

krok = {
  czasS: 2,             // ZWŁOKA przed tym krokiem (krok 1 zawsze 0)
  akcje: [ akcja ]
}

akcja = { lampa: 10, typ: 'onoff', on: 1 }
      | { lampa: 14, typ: 'dim', start: 255, koniec: 0, czasS: 5 }
      | { lampa: 18, typ: 'dmx', typLampy: 'nowy-bar', adres: 40,
          seq: { kroki: [ { wartosci: {jasnosc,R,G,B}, czasS } ] } }
      | { lampa: 0,  typ: 'gas' }        // WYGAŚ WSZYSTKO
```

## 5. Stan wdrożenia

| Element | Status |
| ------- | ------ |
| Lista scen (22 sceny Pauliny) | ✅ |
| Tryb GRAJ / EDYTUJ | ✅ |
| Drag & drop scen | ✅ |
| + DODAJ SCENĘ (w edycji) | ✅ |
| Akcje ON/OFF | ✅ |
| Akcje DIM (start/koniec/czas) | ✅ UI + dane |
| Akcje DMX (magistrala/typ/adres/kolizje) | ✅ |
| Sekwencje DMX (wielokrokowe) | ✅ UI + dane |
| WYGAŚ WSZYSTKO jako akcja | ✅ |
| Zwłoka między krokami | ✅ |
| Podgląd ESP-NOW | ✅ |
| Zapisywanie do pliku na ESP32 | ❌ (do zrobienia) |
| Rampy DIM w firmware | ❌ (wymaga zmian w `main.cpp`) |

## 6. Testy

```bash
cd nowa-wersja/edytor
node _test.js          # 16/16 logiki + 8/8 zwłoki
node _render_check.js  # 25/25 renderu + drag&drop
python3 _build.py      # przebudowa po zmianie _ed.js / _ed.css
```
