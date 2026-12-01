# Edytor oświetlenia — prototyp

```bash
python3 nowa-wersja/edytor/serve.py     # podgląd na http://localhost:8000/
```

`serve.py` zamiast `http.server`, bo:
- wysyła `Cache-Control: no-store` — przeglądarka nie poda starej wersji,
- udaje API ESP32 (`/api/status`, `/api/scene`, `/api/skip`, `/api/reset`),
  więc panel statusu i tryb GRAJ działają jak na urządzeniu.

## Ważne: nie edytuj plików wygenerowanych

| Plik | Rola |
|------|------|
| `_ed.js`, `_ed.css`, `data.js` | **ŹRÓDŁA — tu się edytuje** |
| `_build.py` | składa źródła z `data/index.html` |
| `index.html`, `style.css`, `script.js` | **GENEROWANE — nie ruszać** |

```bash
python3 _build.py      # po każdej zmianie w _ed.js / _ed.css
node _test.js          # 16/16
node _render_check.js  # 25/25
```

Układ zatwierdzony przez użytkownika: `docs/07-uklad-zatwierdzony.md`.

## Efekt FALA (woda)

Akcja „FALA" w modalu dodawania akcji. Dwie magistrale DMX, moc faluje
100 ↔ 200 (spotkanie w 150), rozbieg 0 → 100, potem zamach 100 → 200,
potem fala w kółko. Szczegóły: `docs/08-fala-jezioro.md`.

Firmware do wklejenia w starą wersję: `nowa-wersja/firmware/FalaJezioro.h`

Test: `node _test_fala.js`
