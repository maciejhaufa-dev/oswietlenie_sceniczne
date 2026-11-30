# 05 — Koncept aplikacji (edytor scen)

> Cel: reżyser bez komputera, bez kompilatora i bez OTA ustawia nowy spektakl z telefonu.
> Dostęp: ta sama strona `index.html` pod `192.168.4.1` — jedna zakładka „GRAJ", druga „EDYTUJ".

---

## 1. Dlaczego zakładka w `index.html`, a nie osobna aplikacja

| Wariant | Ocena |
| ------- | ----- |
| **Zakładka w `index.html`** | ✅ rekomendacja. Ten sam adres dla wszystkich, zero instalacji, działa na dowolnym telefonie/tablecie/komputerze, jeden kod, aktualizacja razem ze stroną (OTA/SPIFFS) |
| Osobna strona (`edytor.html`) | Możliwe jako plik, ale to samo origin i ta sama aktualizacja — bez realnej korzyści, dwa razy więcej do utrzymania |
| PWA („dodaj do ekranu głównego") | ✅ tanie rozszerzenie powyższego: ikonka na telefonie, pełny ekran, bez paska przeglądarki. `manifest.json` + ikona, zero sklepów |
| Aplikacja natywna (Android/iOS) | ❌ musi i tak gadać z `192.168.4.1`, więc nic nie zyskuje, a kosztuje sklep, podpisy, wersje |

**Werdykt:** jedna strona, dwa tryby. Górny pasek przełącznika trybów, duże przyciski pod palec.

```
┌────────────────────────────────────────┐
│  OŚWIETLENIE      [ GRAJ ] [ EDYTUJ ]  │  ← tryb
├────────────────────────────────────────┤
│  SPEKTAKL:  Antoni ▾        ⏻ WYGAŚ    │
├────────────────────────────────────────┤
│  SCENA 1.0  UPADEK           00:12     │
│  SCENA 1.1  CIEMNOŚĆ         00:04     │
│  SCENA 2.0  ...                        │
└────────────────────────────────────────┘
```

---

## 2. Tryb GRAJ (operator / reżyser na próbie)

To, co jest dziś, plus:
- lista scen **z aktualnie wczytanego spektaklu** (koniec ręcznego `SCENE_STEPS_MAP`),
- **czasy widoczne dla wszystkich** — zapisane w pliku spektaklu na masterze, nie w `localStorage`,
- licznik `KROK: 2 / 5` liczony z danych sceny, nie z mapy w JS,
- przycisk „POMIŃ" zostaje (przechodzi do następnego kroku),
- audio + PDF zostają bez zmian.

## 3. Tryb EDYTUJ (konfiguracja)

```
┌────────────────────────────────────────┐
│ SPEKTAKLE                               │
│  • Antoni              [wczytaj] [⋮]   │
│  • Paulina Jaraczewska [wczytaj] [⋮]   │
│  + NOWY SPEKTAKL                       │
├────────────────────────────────────────┤
│ SCENY w „Antoni"                        │
│  1.0 UPADEK              [edytuj] [↑↓] │
│  1.1 CIEMNOŚĆ            [edytuj]      │
│  + DODAJ SCENĘ                         │
└────────────────────────────────────────┘
```

Edycja jednej sceny:

```
┌────────────────────────────────────────┐
│ SCENA 1.0 „UPADEK"        czas 00:12    │
│ opisz: upadek anioła                   │
├────────────────────────────────────────┤
│ KROK 1                                  │
│  ┌──────────────────────────────────┐  │
│  │ L10  ON/OFF  [ON]                │  │
│  │ L11  ON/OFF  [ON]                │  │
│  │ L21  ON/OFF  [ON]                │  │
│  │ BAR_L  [R255 G255 B100 J200] 0ms │  │
│  └──────────────────────────────────┘  │
│  [ + DODAJ AKCJĘ ]  [ PODGLĄD ]        │
│ KROK 2                     czekaj 2 s  │
│  [ + DODAJ AKCJĘ ]                     │
│ [ + DODAJ KROK ]                       │
├────────────────────────────────────────┤
│ [ZAPISZ]  [ZAPISZ JAKO KOPIĘ]  [TEST]  │
└────────────────────────────────────────┘
```

**Kluczowe:** wybór lampy z listy L1…L27 → formularz pokazuje **tylko to, co ta lampa umie**.
Reżyser nigdy nie wpisuje pinów, kanałów DMX ani numerów przekaźników.

---

## 4. Co potrafi każde wyjście (steruje edytorem)

| Wyjścia | Typ | Co widać w edytorze |
| ------- | --- | ------------------- |
| L1–L4, L10–L13, L19–L22 (12×) | ON/OFF (SSR 230 V) | przełącznik **ON / OFF** |
| L5–L8, L14–L17, L23–L26 (12×) | DIM (SSR fazowy) | suwak **0–100%** + **czas fade** (0–5 s) |
| L9, L18, L27 | magistrala DMX | wybór **urządzenia** (nie kanału) + jego parametry |

Uwaga: ON/OFF na SSR **nie da się** płynnie ściemnić — fade dotyczy wyłącznie DIM i DMX.

## 5. DMX — urządzenia zamiast kanałów

Dziś reżyser musiałby pamiętać „kanał 70 = jasność baru prawego". Zamiast tego **biblioteka urządzeń w obrębie spektaklu**:

```json
"urzadzenia": [
  { "nazwa": "BAR LEWY",  "magistrala": "L18", "adres": 40, "tryb": "4ch-JRGB" },
  { "nazwa": "BAR TYL",   "magistrala": "L27", "adres": 10, "tryb": "4ch-JRGB" },
  { "nazwa": "BAR PRAWY", "magistrala": "L27", "adres": 70, "tryb": "4ch-JRGB" }
]
```

Efekt w edytorze: wybierasz **„BAR PRAWY"**, ustawiasz R/G/B/jasność. Kanały 70–73 wyliczają się same.
Dodatkowo:
- **kontrola konfliktów** — dwa urządzenia na tej samej magistrali nie mogą na siebie nachodzić,
- tryby z `Lampy.h` (4ch, 6ch, 10ch) jako gotowe szablony,
- urządzenia spoza spektaklu (np. głowice ruchome) dodaje się raz i używa w scenach.

---

## 6. Model danych — scena = lista kroków = lista akcji

```json
{
  "spektakl": "Antoni",
  "wersja": 1,
  "zmieniony": "2026-11-30T18:00:00",
  "sceny": [
    {
      "nazwa": "1.0 UPADEK",
      "opis": "upadek anioła",
      "czas": "00:12",
      "kroki": [
        {
          "akcje": [
            { "wy": "L10", "on": 1 },
            { "wy": "L11", "on": 1 },
            { "wy": "BAR_L", "r": 255, "g": 255, "b": 100, "jasnosc": 200, "fadeMs": 0 }
          ],
          "czekajMs": 0
        }
      ]
    }
  ]
}
```

Semantyka **zachowana z „Pauliny"**: scena dokłada/zdejmuje światła na stanie bieżącym,
nie zeruje wszystkiego. Zerowanie = scena „CIEMNOŚĆ" (`stopAll`). To święte — na tym stoi cały teatr.

---

## 7. Gdzie to leży w masterze

```
/shows/antoni.json          ← spektakl
/shows/antoni.json.bak      ← poprzednia wersja (ratunek po pomyłce)
/shows/paulina.json
/active.json                ← który spektakl gra (albo NVS)
/index.html, script.js, style.css, favicon.png
```

Lista spektakli = skan katalogu `/shows/` (bez pliku-indeksu do rozjeżdżania).

### Czy się zmieści — pomierzone

| Element | Rozmiar |
| ------- | ------- |
| `index.html` + `script.js` + `style.css` | ~34 KB |
| `favicon.png` (obecny) | **198 KB** ← do zmniejszenia do ~8 KB |
| 1 spektakl (20 scen, realistyczny JSON) | ~7 KB |
| 10 spektakli + kopie `.bak` | ~140 KB |

**Razem: poniżej 250 KB.** Domyślna partycja SPIFFS na ESP32 to 1,5 MB — zapas ~6×.
`favicon.png` warto zmniejszyć (198 KB na ikonkę to rozrzutność), ale i bez tego jest miejsce.

⚠️ **Do dostarczenia:** `platformio.ini`. Bez niego nie wiem, jaka partycja jest ustawiona
(`board_build.partitions`) ani jakie są `-D MASTER_NODE` / `OTA_HOSTNAME` / `OTA_PASSWORD`.

---

## 8. API (nowe endpointy, obok obecnych)

| Metoda | Ścieżka | Działanie |
| ------ | ------- | --------- |
| GET | `/api/shows` | lista spektakli |
| GET | `/api/shows/{nazwa}` | pełny JSON spektaklu |
| PUT | `/api/shows/{nazwa}` | zapis (serwer robi `.bak`) |
| DELETE | `/api/shows/{nazwa}` | usuwa |
| POST | `/api/load` | ładuje spektakl do gry (bez restartu) |
| POST | `/api/scene/preview` | odpala jedną scenę „na sucho" (podgląd w edytorze) |

Wszystko przez `WebServer` na masterze, który już jest — bez nowych bibliotek.

---

## 9. Fazy wdrożenia

| Faza | Co | Ryzyko |
| ---- | -- | ------ |
| **1. jutro** | Nowy `Sceny.h` dla „Antoniego", rekompilacja + OTA | niskie |
| **2.** | `Sceny.h` → dane: ten sam model scen, ale czytany z SPIFFS jako JSON; wykonanie bez zmian | średnie, testowalne na sucho |
| **3.** | Zakładka EDYTUJ: lista spektakli, edycja scen, podgląd | średnie |
| **4.** | Fade (DIM) i funkcje DMX zmienne w czasie (animacje) | wyższe — model czasu |
| **5.** | PWA, import/eksport pliku spektaklu, kopie zapasowe | niskie |

**Kluczowa decyzja projektowa:** jutrzejszy `Sceny.h` piszemy **już w nowym formacie**
(tabela akcji zamiast `switch/case`). Wtedy faza 2 to tylko podmiana źródła danych —
silnik wykonawczy piszemy raz i nigdy więcej nie ruszamy. Inaczej jutrzejszy plik
będzie do wyrzucenia i całą pracę zrobimy dwa razy.

---

## 10. Ryzyka

1. **Zapis do SPIFFS zużywa flash** — ale sceny zmienia się rzadko; `.bak` chroni przed pomyłką.
2. **Brak zasilania w trakcie zapisu** — dlatego zapis „do pliku tymczasowego → rename", nigdy w miejscu.
3. **Reżyser kliknie „wygaś" w trakcie edycji** — tryby muszą być rozdzielone; EDYTUJ nie wysyła światła, chyba że naciśnie PODGLĄD.
4. **Dwa telefony naraz** — ostatni zapis wygrywa; przy konflikcie pokazać „ktoś zmienił plik".
5. **OTA przy edytorze** — firmware rzadko się zmienia, strona (SPIFFS) częściej; aktualizacja strony nie wymaga restartu świateł.
