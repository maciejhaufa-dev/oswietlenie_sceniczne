# nowa-wersja — poligon, nie dotyka produkcji

Ten katalog to **osobne drzewo PlatformIO**. `src/` w rootcie zostaje Twoje i ręczne
(nad „Antonim" pracujesz tam). Tutaj budujemy nową wersję z edytorem.

```
nowa-wersja/
├── platformio.ini     ← kopia Twojego (hasła placeholdery)
├── src/
│   ├── SilnikScen.h   ← wykonawca: Akcja / Krok / DefinicjaSceny
│   ├── Spektakl.h     ← wybór spektaklu + maszyna stanów
│   └── Sceny.h        ← „Paulina" przepisana na nowy format (wzorzec)
└── .sint/             ← testy silnika na hoście: ./run.sh
```

Test: `cd nowa-wersja && ./.sint/run.sh` → 9/9 OK bez ESP32.

**Uwaga:** żeby to zbudować, trzeba skopiować `main.cpp`, `Lampy.h`, `DMX.h` z roota
i podmienić include `Sceny.h` → `Spektakl.h`. Tego **nie robimy** teraz — segregujemy
prace. Do decyzji po premierze.

## Stan: brak wpływu na produkcję

| Plik w rootcie | Status |
| -------------- | ------ |
| `src/main.cpp` | **IDENTYCZNY** z Twoim uploadem (sprawdzone `git diff`) |
| `src/Sceny.h` | **IDENTYCZNY** z Twoim uploadem |
| `platformio.ini` | **nie ma go w rootcie** — Twój zostaje u Ciebie |
