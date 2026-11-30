# 01 — Architektura systemu

## Topologia

```
                 ┌─────────────────────────────┐
   przeglądarka  │  ESP32 MASTER               │
   (WiFi/LAN) ──▶│  • serwer HTTP (strona WWW) │
                 │  • logika scen / kolejność  │
                 │  • wysyła komendy do slave  │
                 └───────┬─────────────┬───────┘
                         │             │
                (WiFi / UART / RS485 — do ustalenia)
                         │             │
             ┌───────────▼──┐      ┌───▼──────────┐
             │ SLAVE LEWY   │      │ SLAVE PRAWY  │
             │ 4× on/off    │      │ 4× on/off    │
             │ 4× dim       │      │ 4× dim       │
             │ DMX (RS485)  │      │ DMX (RS485)  │
             └──────────────┘      └──────────────┘
```

## Warstwy

| Warstwa | Gdzie | Odpowiedzialność |
| ------- | ----- | ---------------- |
| UI      | `data/` (`index.html`, `script.js`, `style.css`) | wybór sceny, ręczne sterowanie kanałami, podgląd stanu |
| API     | `src/main.cpp` (master) | endpointy HTTP, parsowanie żądań, walidacja |
| Sceny   | `spektakle/<nazwa>/Sceny.h` | definicja scen dla danego spektaklu (co się świeci i jak) |
| Sterowanie | `src/Lampy.h`, `src/DMX.h` | mapowanie kanałów logicznych na fizyczne wyjścia |
| Transport | `src/main.cpp` / `lib/` | protokół master → slave |

## Zasada projektowa

Kod jest **wspólny dla wszystkich spektakli**. Różnice (która lampa na którym wyjściu,
jaki kanał DMX, jakie sceny) trzymamy w `spektakle/<nazwa>/` i ładujemy jako dane.
Dzięki temu nowa adaptacja reżysera = nowy katalog + ewentualnie podmiana `Sceny.h`,
bez „rozjeżdżania" firmware'u.

## TODO (do uzupełnienia po imporcie kodu)

- [ ] Czym faktycznie leci komunikacja master → slave (WiFi/HTTP, ESP-NOW, UART, RS485)?
- [ ] Ile kanałów DMX obsługuje każdy slave i jaki jest ich adres startowy?
- [ ] Czy każdy slave ma własną magistralę RS485, czy jedna wspólna?
- [ ] Wersja biblioteki DMX i jej konfiguracja (`lib/`).
