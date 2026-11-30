# 03 — Mapowanie wyjść

> **Status: SZKIC.** Do uzupełnienia realnymi numerami pinów i kanałów z `src/Lampy.h`
> oraz `src/DMX.h`. Wypełnij tabelę — będzie to nasza „wspólna prawda" przy każdej rozmowie
> o zmianach w układzie lamp.

## Slave LEWY

| Lampa / funkcja | Typ wyjścia | Pin / kanał DMX | Uwagi |
| --------------- | ----------- | --------------- | ----- |
| on/off #1 | przekaźnik | TODO | |
| on/off #2 | przekaźnik | TODO | |
| on/off #3 | przekaźnik | TODO | |
| on/off #4 | przekaźnik | TODO | |
| dim #1 | PWM | TODO | |
| dim #2 | PWM | TODO | |
| dim #3 | PWM | TODO | |
| dim #4 | PWM | TODO | |
| DMX | RS485 | adres start: TODO | liczba kanałów: TODO |

## Slave PRAWY

| Lampa / funkcja | Typ wyjścia | Pin / kanał DMX | Uwagi |
| --------------- | ----------- | --------------- | ----- |
| on/off #1 | przekaźnik | TODO | |
| on/off #2 | przekaźnik | TODO | |
| on/off #3 | przekaźnik | TODO | |
| on/off #4 | przekaźnik | TODO | |
| dim #1 | PWM | TODO | |
| dim #2 | PWM | TODO | |
| dim #3 | PWM | TODO | |
| dim #4 | PWM | TODO | |
| DMX | RS485 | adres start: TODO | liczba kanałów: TODO |

## Notatki

- Każdy spektakl ma **własny** opis układu lamps w `spektakle/<nazwa>/uklad-lamp.json`
  — tabela powyżej opisuje sprzęt (co gdzie fizycznie podłączone), a JSON opisuje,
  która lampa odgrywa jaką rolę w danym spektaklu.
