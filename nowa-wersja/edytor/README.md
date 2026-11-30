# Edytor oświetlenia — prototyp

```
python3 -m http.server 8000 --directory nowa-wersja/edytor
```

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
