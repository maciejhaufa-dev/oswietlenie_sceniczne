# Oświetlenie sceniczne — teatr

System sterowania oświetleniem scenicznym: **1× ESP32 master** (host strony WWW) +
**2× ESP32 slave** (lewy i prawy), wyjścia lamp: **4× on/off**, **4× dim** oraz **DMX**
po module RS485 (biblioteka DMX).

Projekt jest wdrożony i działa. Repozytorium służy do **adaptacji pod konkretny spektakl**
(każdy spektakl ma inny układ lamp — inne przypisanie kanałów, inne sceny).

---

## 1. Struktura repozytorium — co gdzie leży

```
oswietlenie_sceniczne/
├── platformio.ini            # konfiguracja PlatformIO (jak w Twoim projekcie)
├── .gitignore
│
├── src/                      # firmware — wspólny kod C++ (main.cpp, DMX.h, Lampy.h, Sceny.h)
├── include/                  # nagłówki wspólne dla wszystkich płytek
├── lib/                      # biblioteki zewnętrzne / własne (np. DMX, RS485)
├── data/                     # pliki do LittleFS — TU trafia strona WWW (index.html, script.js, style.css)
│
├── spektakle/                # ★ jeden katalog na spektakl (układ lamp + sceny)
│   ├── _szablon/             # wzór do kopiowania przy nowym spektaklu
│   └── <nazwa-spektaklu>/    # np. paulina-jaraczewska/
│       ├── Sceny.h           # scena/scenariusz dla tego spektaklu
│       ├── uklad-lamp.json   # opis lamp: nazwa, slave, wyjście, kanał DMX
│       └── README.md         # notatki reżysera, uwagi, zmiany
│
├── docs/                     # dokumentacja techniczna
│   ├── 01-architektura.md
│   ├── 02-protokol-master-slave.md
│   └── 03-mapowanie-wyjsc.md
│
└── nagrania/                 # scenariusze, nagrania audio, materiały (duże pliki — patrz .gitignore)
```

## 2. Mapa: Twoje obecne drzewo → repo

| U Ciebie (VS Code)                     | W repo                                          |
| -------------------------------------- | ----------------------------------------------- |
| `platformio.ini`                       | `platformio.ini` (root)                         |
| `.gitignore`                           | `.gitignore` (root)                             |
| `src/` (`main.cpp`, `DMX.h`, `Lampy.h`, `Sceny.h`) | `src/`                                |
| `include/`                             | `include/`                                      |
| `lib/`                                 | `lib/`                                          |
| `BIBLIOTEKI OŚWIETL.../`               | `lib/` (jeśli biblioteki) lub `include/` (jeśli same nagłówki) |
| `data/`                                | `data/`                                         |
| `STRONA HTML - MI.../` (`index`, `script`, `style`) | `data/` jako `index.html`, `script.js`, `style.css` |
| `Sceny - Paulina Jaric.../Sceny.h`     | `spektakle/paulina-jaraczewska/Sceny.h`         |
| `SCENARIUSZE I NAG.../`                | `nagrania/` (audio poza gitem) + `docs/`        |

> **Uwaga do strony WWW:** w repo pliki muszą mieć właściwe rozszerzenia
> `.html` / `.js` / `.css` (u Ciebie widzę `.txt`). Jeśli strona jest wgrywana do
> LittleFS przez `pio run -t uploadfs`, to `data/` jest jej jedynym źródłem prawdy.
> Jeśli zamiast tego HTML jest wkompilowany w `main.cpp` jako string — powiedz,
> przeniesiemy go do `data/`.

## 3. Jak wrzucić pliki

Najprościej **z Twojego komputera**:

```bash
# katalog Twojego projektu (ten z platformio.ini) — skopiuj tu całe drzewo
git clone https://github.com/maciejhaufa-dev/oswietlenie_sceniczne.git
# ... skopiuj pliki zgodnie z tabelą z punktu 2 ...
git add -A
git commit -m "Import projektu bazowego"
git push origin main
```

Alternatywnie: **przeciągnij pliki do czatu** (pojedynczo lub ZIP-em) — trafią do
mnie od razu i wtedy sam je poukładam w repo.

## 4. Co jest do zrobienia (kolejne kroki)

1. Import kodu (firmware + strona + biblioteki) — patrz punkt 3.
2. Uzupełnienie `docs/03-mapowanie-wyjsc.md` o realne wyjścia (lewy/prawy slave, on/off, dim, DMX).
3. Wydzielenie „układu lamp" i scen do `spektakle/<nazwa>/`, żeby nowy spektakl = nowy katalog,
   a nie zmiany w kodzie.
