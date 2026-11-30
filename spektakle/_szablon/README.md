# Szablon spektaklu

Skopiuj ten katalog pod nazwę spektaklu:

```bash
cp -r spektakle/_szablon spektakle/nowy-spektakl
```

## Zawartość

| Plik | Do czego |
| ---- | -------- |
| `Sceny.h` | sceny / sekwencje tego spektaklu |
| `uklad-lamp.json` | przypisanie lamp do wyjść (lewy/prawy slave, on/off, dim, DMX) |
| `README.md` | notatki: uwagi reżysera, wersja, co się zmieniło względem poprzedniego układu |

## Zasada

Nie zmieniamy `src/` przy nowym spektaklu — zmieniamy **tylko** pliki w katalogu spektaklu.
