# 06 — Specyfikacja edytora noCode

Źródło prawdy: ustalenia z rozmowy. Ten plik opisuje **co** budujemy; UI i dane są pochodną.

---

## 1. Model pojęć

```
SPEKTAKL (scenariusz)
 └── SCENA                      np. „1.0 UPADEK", czas dla operatora 00:12
      └── KROK                  jedna „linia" — stan ustawiany w jednej chwili
           ├── czas do następnego kroku   0 s = natychmiast
           └── AKCJA            „ta lampa → te parametry"
```

**Semantyka przejść (zachowana z „Pauliny"):** scena dokłada/zdejmuje światła na stanie
bieżącym. Zerowanie tylko w scenie typu „CIEMNOŚĆ".

**Czas między krokami = czas przejścia.** Krok N opisuje stan docelowy; przejście z N-1
do N trwa tyle, ile wynosi „czas" zapisany przy kroku N. Wartość 0 = skok natychmiast.

**Minimum czasu między komendami:** silnik wymusza ≥ 10 ms odstępu (ESP-NOW + DMX).
Krok z czasem 0 i tak rozłoży akcje na kolejne obiegi pętli — inaczej magistrala się zapcha.

---

## 2. Lampa → dostępne funkcje (lista rozwijana)

Reżyser wybiera lampę z listy L1…L27 (numeracja z `Lampy.h`). **Numer widzi, pinów nie.**
Formularz pokazuje wyłącznie to, co dana lampa potrafi:

| Wybór | Zakres | Formularz |
| ----- | ------ | --------- |
| **L1–L4, L10–L13, L19–L22** | 12× przekaźnik SSR | `ON` / `OFF` (2 stany) |
| **L5–L8, L14–L17, L23–L26** | 12× ściemniacz fazowy | patrz punkt 3 |
| **L9, L18, L27** | 3× magistrala DMX | patrz punkt 4 |

## 3. DIM — trzy parametry, dokładnie jak opisałeś

```
  start %   koniec %   czas
   255   →     0        5 s      ← wygaszanie (start > koniec)
     0   →   255        2 s      ← rozjaśnianie
   255   →   255        0 s      ← „zapalone na sztywno", jak ON/OFF
```

- `start` i `koniec`: 0–255 (skala sprzętowa, nie procenty — mniej pomyłek przy 255).
- `czas`: 0–60 s, 0 = skok.
- Silnik sam rozpoznaje kierunek: **start > koniec = wygaszanie**, start < koniec = rozjaśnianie.
- Krok zapisuje stan końcowy; następna scena startuje od aktualnej jasności, nie od zera.

> Wnętrze: `Lampa()` przyjmuje 0–100 (%), więc UI pokazuje 0–255 i dzieli przez 2,55
> (albo prościej: pokazujemy 0–100 % i 255 traktujemy jako 100 %). **Do decyzji** — patrz pytania.

## 4. DMX — magistrala + typ lampy + adres

Trzy poziomy wyboru, dokładnie jak opisałeś:

1. **Magistrala** — rozwijana: `DMX master`, `DMX lewy`, `DMX prawy` (L9 / L18 / L27).
2. **Typ lampy** — z opisów w `Lampy.h`:
   - stary bar (3ch: R,G,B),
   - nowy bar (4ch: jasność,R,G,B),
   - DMX mały (4ch: moc,R,G,B),
   - DMX średni (6ch: R,G,B,W,brightness — tryb 6-kanałowy),
   - DMX duży (10ch: brightness,R,G,B,W,amber — tryb 10-kanałowy A001).
3. **Adres początkowy** — liczba 1–512 lub wybór z gotowej listy.

**Kontrola zajętości:** jeśli adres X na magistrali L18 jest zajęty przez lampę zużywającą
N kanałów, to zakres X…X+N-1 jest zablokowany. Reżyser od razu widzi, ile lamp
„kolorowych" zostało na której stronie. Ten sam adres na **innej** magistrali jest legalny.

**Parametry zależne od typu** — tabela steruje formularzem:

| Typ | Pola w edytorze |
| --- | --------------- |
| stary bar 3ch | R, G, B |
| nowy bar 4ch | jasność, R, G, B |
| DMX mały 4ch | moc, R, G, B |
| DMX średni 6ch | R, G, B, biały, jasność |
| DMX duży 10ch | jasność, R, G, B, biały, amber |

## 5. Sekwencja (animacja) — „UTWÓRZ SEKWENCJĘ"

Dla wybranej lampy DMX i ustawionych parametrów docelowych:

```
LAMPA: BAR PRAWY (L27, adres 70)          [ UTWÓRZ SEKWENCJĘ ]

 KROK 1   jasność 200  R255 G255 B100      czas: 5 s
          ↓  przez 5 s przejście do
 KROK 2   jasność 200  R255 G  0 B  0      czas: 0 s
          ↓  natychmiast
 KROK 3   jasność   0  R  0 G  0 B  0      czas: —
```

- **Krok 1** = stan początkowy (podpisany automatycznie).
- Między krokami **okienko na czas w sekundach**.
- „Czas 0" między 2 a 3 = **zgaś natychmiast** po zakończeniu przejścia.
- Dopuszczalne: strobo (kanał), jeśli typ lampy je ma — do ustalenia per typ.

> Uwaga: to jest **sekwencja w obrębie jednego kroku sceny** (animacja trwająca w tle),
> a nie kolejne kroki sceny. Różnica: kroki sceny są sterowane przez operatora (POMIŃ),
> sekwencja leci sama po naciśnięciu sceny.

## 6. Ekrany

1. **Biblioteka spektakli** — „Paulina Jaraczewska" już jest jako gotowiec do wyboru,
   plus „+ NOWY SPEKTAKL". Ten sam ekran co lista scenariuszy w trybie GRAJ.
2. **Sceny spektaklu** — dodaj / usuń / przesuń ↑↓ / zmień nazwę / czas dla operatora.
3. **Edytor sceny** — kroki w pionie, w każdym akcje, przy akcji parametry zależne od lampy.
4. **Podgląd** — „TEST" wysyła scenę na światła bez zapisu do biblioteki.

## 7. Ograniczenia techniczne (do uszanowania w UI)

| Fakt | Konsekwencja w UI |
| ---- | ----------------- |
| ON/OFF na SSR nie da się ściemnić | brak suwaka, tylko ON/OFF |
| PWM przyjmuje 0–100 | albo UI w 0–100, albo konwersja z 255 |
| DMX bar ma 4 kanały pod rząd | adresy rezerwowane blokowo, walidacja nakładania |
| ESP-NOW ma limit tempa | minimum 10 ms między komendami, wymuszone w silniku |
| SPIFFS ~1,4 MB | 10 spektakli ≈ 140 KB — bez limitu w praktyce |
| Brak OTA dla strony | aktualizacja strony = `uploadfs`, nie `upload` |
