# 04 — Mapa świateł (stan obecny, odczytana z kodu)

Źródła: `src/Lampy.h`, `src/Sceny.h`, `src/main.cpp`, `data/script.js`.
To jest **wspólny słownik** — jeśli w rozmowie padnie „L12" albo „BAR_T", znaczy dokładnie to, co w tabelach poniżej.

---

## 1. Numeracja lamp — L1 … L27

Numeracja lamp = kolejność wpisów w `LAMPY[]` w `src/Lampy.h`. Numery `L9`, `L18`, `L27`
**nie są pojedynczymi lampami** — to całe magistrale DMX (adresowany jest drugi argument: kanał DMX).

| Nr | Płytka | Typ | Pin / kanał |
| -- | ------ | --- | ----------- |
| **L1** | MASTER | ON/OFF | GPIO 4 |
| **L2** | MASTER | ON/OFF | GPIO 16 |
| **L3** | MASTER | ON/OFF | GPIO 17 |
| **L4** | MASTER | ON/OFF | GPIO 5 |
| **L5** | MASTER | PWM (dim) | GPIO 12 |
| **L6** | MASTER | PWM (dim) | GPIO 14 |
| **L7** | MASTER | PWM (dim) | GPIO 27 |
| **L8** | MASTER | PWM (dim) | GPIO 26 |
| **L9** | MASTER | **DMX** | magistrala RS485 na masterze |
| **L10** | SLAVE LEWY | ON/OFF | GPIO 4 |
| **L11** | SLAVE LEWY | ON/OFF | GPIO 16 |
| **L12** | SLAVE LEWY | ON/OFF | GPIO 17 |
| **L13** | SLAVE LEWY | ON/OFF | GPIO 5 |
| **L14** | SLAVE LEWY | PWM (dim) | GPIO 12 |
| **L15** | SLAVE LEWY | PWM (dim) | GPIO 14 |
| **L16** | SLAVE LEWY | PWM (dim) | GPIO 27 |
| **L17** | SLAVE LEWY | PWM (dim) | GPIO 26 |
| **L18** | SLAVE LEWY | **DMX** | magistrala RS485 na lewym |
| **L19** | SLAVE PRAWY | ON/OFF | GPIO 4 |
| **L20** | SLAVE PRAWY | ON/OFF | GPIO 16 |
| **L21** | SLAVE PRAWY | ON/OFF | GPIO 17 |
| **L22** | SLAVE PRAWY | ON/OFF | GPIO 5 |
| **L23** | SLAVE PRAWY | PWM (dim) | GPIO 12 |
| **L24** | SLAVE PRAWY | PWM (dim) | GPIO 14 |
| **L25** | SLAVE PRAWY | PWM (dim) | GPIO 27 |
| **L26** | SLAVE PRAWY | PWM (dim) | GPIO 26 |
| **L27** | SLAVE PRAWY | **DMX** | magistrala RS485 na prawym |

---

## 2. Bary DMX — co siedzi na magistralach

Z `Sceny.h` wynika, że każdy bar to **4 kanały: jasność, R, G, B** (tryb 4-kanałowy).

| Nazwa w kodzie | Magistrala | Kanały DMX | Kolejność |
| -------------- | ---------- | ---------- | --------- |
| `bar_lewy` | L18 (lewy) | **40–43** | 40 = jasność, 41 = R, 42 = G, 43 = B |
| `bar_tyl` | L27 (prawy) | **10–13** | 10 = jasność, 11 = R, 12 = G, 13 = B |
| `bar_prawy` | L27 (prawy) | **70–73** | 70 = jasność, 71 = R, 72 = G, 73 = B |

Uwaga: **bar tylny wisi na prawym slavie**, nie na lewym — tak wynika z kodu (`Lampa(27, 11..13, …)`).

Kolory używane w „Paulinie": biały ciepły `R=255, G=255, B=100`, jasność `200` (≈78%).

---

## 3. Czego „Paulina" faktycznie używa

| Grupa | Używane | Nieużywane |
| ----- | ------- | ---------- |
| ON/OFF master | L1, L2 | L3, L4 |
| PWM master | — | L5–L8 |
| ON/OFF lewy | L10, L11, L12 | L13 |
| PWM lewy | — | L14–L17 |
| ON/OFF prawy | L19, L20, L21, L22 | — |
| PWM prawy | — | L23–L26 |
| DMX | L18 (bar_lewy), L27 (bar_tyl, bar_prawy) | L9 |

**Wniosek: wszystkie 12 wyjść dim (PWM) stoi bezużyteczne**, a master ma wolne 2 przekaźniki.
To ważne przy nowym spektaklu — jeśli reżyser chce „miękko" zapalać halogeny, mamy czym.

---

## 4. Notacja, którą proponuję do rozmowy

| Zapis | Znaczenie |
| ----- | --------- |
| `L10(1)` / `L10(0)` | lampa on/off nr 10 → włącz / wyłącz |
| `L5(60)` | dimmer L5 → 60% (kod przyjmuje 0–100, sam mapuje na 0–255) |
| `L18(41, 255)` | magistrala L18, kanał DMX 41 = 255 (surowa wartość) |
| `BAR_L(255,255,100, 200)` | bar lewy: R, G, B, jasność — makro na `L18(40..43)` |
| `BAR_T`, `BAR_P` | bar tylny / prawy — makro na `L27(10..13)` / `L27(70..73)` |
| `BAR_L(0)` | bar lewy zgaszony (dziś zeruje tylko jasność!) |
| `CZEKAJ 2s` | krok z opóźnieniem (dziś: `millis() - lastSceneTime >= 2000`) |
| `OFF ALL` | `stopAll()` — gasi master, oba slave'y i DMX |

---

## 5. Spis scen „Paulina Jaraczewska — Matematyka Miłości" (22 sceny + OFF)

| ID | Nazwa | Co robi | Uwagi |
| -- | ----- | ------- | ----- |
| 0 | WYGAŚ WSZYSTKO | `OFF ALL` | — |
| 1 | 1.0 UPADEK | L10, L11, L21, BAR_L | |
| 2 | 1.1 CIEMNOŚĆ | `OFF ALL` | |
| 3 | 2.0 POTRZEBA PRZEMIANY | L10, L11, L21, BAR_L | |
| 4 | 2.1 CIEMNOŚĆ | `OFF ALL` | |
| 5 | 3.0 KAZANIE WURSTA | L22, BAR_T | ⚠️ brak `sceneStep++` |
| 6 | 3.1 SALON | L10, L11, L21, BAR_L → *2 s* → L22 OFF, BAR_T OFF | krok czasowy |
| 7 | 3.2 ŚLUB CZYSTOŚCI | L1 | |
| 8 | 3.3 CIEMNOŚĆ | `OFF ALL` | |
| 9 | 4.0 GABINET | L12, L19, L20, BAR_P | |
| 10 | 4.1 ULICA | L1, L2 → *2 s* → L12, L19, L20 OFF, BAR_P OFF | krok czasowy |
| 11 | 4.2 CIEMNOŚĆ | `OFF ALL` | |
| 12 | 5.0 PRACA ŻYWEGO RÓŻAŃCA | L12, L19, L20, BAR_P | |
| 13 | 5.1 CIEMNOŚĆ | `OFF ALL` | |
| 14 | 6.0 PAPIEŻ | L1, L21 | |
| 15 | 6.1 GRÓB | L21 OFF, L22, BAR_T | |
| 16 | 6.2 WYJŚCIE PAPIEŻA | L1 OFF | |
| 17 | 6.3 CIEMNOŚĆ | `OFF ALL` | |
| 18 | 7.0 OSZUSTWO | L12, L19, L20, BAR_P | |
| 19 | 7.1 CIEMNOŚĆ | `OFF ALL` | |
| 20 | 8.0 SALON | L10, L11, L21, BAR_L | |
| 21 | 8.1 CIEMNOŚĆ | `OFF ALL` | |
| 22 | 9.0 FINAŁ | L10, L11, L12, L1, L2, L19, L20, L21, BAR_P, BAR_L | |

**Sceny są przyrostowe** — nowa scena nie zeruje poprzedniej, tylko dokłada/zdejmuje światła.
Stan czyści dopiero scena „CIEMNOŚĆ" (`stopAll`). To kluczowa cecha przy projektowaniu edytora.

---

## 6. Rozbieżności i błędy znalezione przy czytaniu

1. **Scena 5 (3.0 KAZANIE) nie inkrementuje `sceneStep`** → jej treść wykonuje się w każdym obiegu pętli
   (co ~10 ms wysyłane są pakiety ESP-NOW i ustawiane kanały DMX). Działa, ale marnuje radio i czas.
2. **`UruchomSceneLogika(0)` jest martwym kodem** — `executeScene(0)` robi `stopAll()` i `return`
   wcześniej; blok `if (id == 0)` w `Sceny.h` nigdy się nie wykonuje.
3. **`struct Scena` ma nieużywane pola**: `komendy`, `liczbaKomend`, `sekwencyjna` — zarezerwowane
   pod przyszły edytor, dziś zawsze `nullptr, 0, false`.
4. **`SCENE_STEPS_MAP` w `data/script.js` jest nieaktualna** — zawiera ID 1…52 z poprzedniego spektaklu,
   a „Paulina" ma 22 sceny. Stąd „KROK: x / ?". Liczba kroków powinna iść z `Sceny.h` (pole już istnieje).
5. **`BAR_x(false)` zeruje tylko jasność**, kanały RGB zostają na 255 — przy ponownym włączeniu kolor
   i tak jest ustawiany od nowa, więc to nie boli, ale warto wiedzieć.
6. **PWM przyjmuje 0–100**, nie 0–255 (`map(p2, 0, 100, 0, 255)` w `executeCommand`).
7. **Brak `platformio.ini` w repo** — a w nim siedzą `-D MASTER_NODE / SLAVE_NODE / SLAVE_LEFT / SLAVE_RIGHT`
   oraz `OTA_HOSTNAME`, `OTA_PASSWORD`, bez których `main.cpp` się nie skompiluje.
