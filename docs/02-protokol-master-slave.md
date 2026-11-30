# 02 — Protokół master ↔ slave

> **Status: SZKIC.** Uzupełnimy po wrzuceniu kodu źródłowego — opis musi odpowiadać
> temu, co naprawdę jest w `src/main.cpp`, a nie temu, co „powinno" być.

## Do ustalenia

1. **Transport** — czy master wysyła HTTP POST-y na IP slave'ów, czy jest ESP-NOW / UART / RS485?
2. **Format komendy** — np. `{ "kanal": 3, "wartosc": 128 }`, czy binarnie?
3. **Adresacja** — jak rozróżniamy lewy i prawy slave (numer, IP, adres na magistrali)?
4. **Stan** — czy slave raportuje z powrotem aktualne wartości (feedback dla UI)?
5. **Heartbeat / timeout** — czy jest watchdog, który gasi światła przy utracie łączności?
6. **Sceny** — czy master wykonuje przejścia (fade), czy tylko wysyła stany końcowe?

## Format opisu (wzór do wypełnienia)

```http
POST http://<slave-ip>/kanal
Content-Type: application/json

{ "onoff": [1,0,0,1], "dim": [0,128,255,64] }
```

| Pole | Typ | Znaczenie |
| ---- | --- | --------- |
| `onoff` | bool[4] | wyjścia przekaźnikowe on/off |
| `dim` | uint8[4] | wartości PWM 0–255 |
| `dmx` | uint8[n] | wartości kanałów DMX |

*(powyższe to przykład — zamienimy na realny protokół z kodu)*
