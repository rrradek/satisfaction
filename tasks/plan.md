# Implementation Plan: Satisfaction — MVP (V1)

Source spec: `docs/specs/satisfaction-spec.md`
Task list: `tasks/todo.md` (szczegóły, kryteria i weryfikacja każdego taska)

## Overview

PWA na Maca (Chrome): timer pomodoro wierny artefaktowi „Pomodoro Focus” (część A specyfikacji), z trwałą historią sesji i przerw w IndexedDB oraz osobnym ekranem kalendarza (dzień / tydzień / miesiąc) z edycją wpisów, sumami na projekt i kopią zapasową JSON. Repo jest puste (tylko spec), więc plan zaczyna od szkieletu Vite + React 19 + TS.

## Architecture Decisions

- **Czysta domena + cienkie UI.** Cała logika w `src/domain` jako funkcje `(state, action, now) → { state, effects }`. Przejścia faz zwracają wpisy do zapisania / usunięcia jako efekty, a warstwa UI (`App` + store) je wykonuje. Dzięki temu tabela §14.2 jest w całości testowalna bez DOM, IndexedDB i zegara.
- **Store przez `useSyncExternalStore`**, jeden obiekt `AppState` (§18) zapisywany w całości do `localStorage` po każdej zmianie. Tick co 250 ms tylko odświeża widok; stan nie zależy od ticka.
- **Kolejność zapisu przy końcu sesji: najpierw wpis do IndexedDB, potem stan.** Przy ponownym otwarciu „dogrywanie” zaległego końca sprawdza, czy wpis `timer` o tym samym `start` już istnieje, zanim doda nowy (ochrona przed duplikatem po crashu między zapisami).
- **Dźwięki planowane z wyprzedzeniem.** Czysta funkcja `audioPlan(state, now)` zwraca listę `{ sound, at }`; moduł `audio/` anuluje stary plan i planuje nowy w `AudioContext` przy każdej zmianie z listy §17.2.
- **Kalendarz czyta z IndexedDB po zakresie** (indeks `start`, zapas 12 h wstecz) i przelicza układ/sumy w pamięci. Po każdym zapisie wpisu store emituje wersję historii, a kalendarz przeładowuje bieżący zakres (wymóg ≤ 1 s).
- **Brak nakładania wpisów** (wymuszone walidacją §15.4) → układ bloków to jedna kolumna na dzień, bez algorytmu kolumn.
- **Vertical slices:** każda faza timera powstaje jako domena (z testami) + UI, więc po każdym tasku aplikacja się uruchamia i coś da się kliknąć.
- **Design przed UI.** Przed pierwszym taskiem, który buduje dany ekran, jest osobny task designu (D1–D3): makieta w `docs/design/` zatwierdzona przez Radka. Taski UI implementują makietę, a nie projektują w locie. Jeśli design zmienia tekst albo zachowanie, najpierw zmienia się spec (§23).

## Task List

### Faza 1: Fundament
- [ ] T1: Szkielet projektu i tokeny stylu
- [ ] T2: Formatowanie czasu i odmiana
- [ ] T3: Model stanu, `localStorage` i store
- [ ] **D1: Design timera** (wszystkie fazy, menu, okienka, ikony w UI)
- [ ] T4: Ekran `idle`: tarcza, czas, ±5, godzina końca, intencja

### Checkpoint 1: Fundament
- [ ] `npm run typecheck && npm test && npm run build` przechodzą
- [ ] Ekran `idle` wygląda i działa jak §5–§7; stan przeżywa przeładowanie

### Faza 2: Sesja, przerwa, historia
- [ ] T5: Historia w IndexedDB (`entriesDb`)
- [ ] T6: Logika fazy `run` (domena)
- [ ] T7: Faza `run` w UI i zapis wpisów
- [ ] T8: Logika faz `done` i `break` (domena)
- [ ] T9: Fazy `done` i `break` w UI

### Checkpoint 2: Pętla timera z historią
- [ ] Pełna pętla idle → run → done → break → idle zapisuje poprawne wpisy (podgląd w DevTools → IndexedDB)
- [ ] Przeładowanie w każdej fazie wznawia stan; zaległy koniec sesji i 60 min pauzy dogrywają się po otwarciu

### Faza 3: Timer kompletny i instalacja
- [ ] T10: Synteza dźwięków i planowanie w `AudioContext`
- [ ] T11: Przypomnienia o skupieniu (logika + okienko dzwonka)
- [ ] T12: Projekty (logika, menu, snapshot przy usunięciu)
- [ ] T13: Sumy (`aggregate`) i kropki dnia
- [ ] **D2: Ikona aplikacji**
- [ ] T14: PWA: manifest, ikony, `sw.js`, `storage.persist()`

### Checkpoint 3: Timer gotowy do codziennego użycia
- [ ] Część A (§3–§13) zgodna z listą kontrolną; kryteria §22 nr 1, 4, 7, 9, 10
- [ ] **Decyzja z Radkiem:** czy zaczynamy codzienne używanie (od tego momentu zmiany modelu danych wymagają migracji, §18/§23)

### Faza 4: Kalendarz
- [ ] **D3: Design kalendarza** (dzień, tydzień, miesiąc, bloki, podsumowanie, okna dialogowe)
- [ ] T15: Ekran kalendarza i nawigacja
- [ ] T16: Układ bloków i siatka dnia/tygodnia
- [ ] T17: Linia „teraz”, trwająca sesja/przerwa, początkowe przewinięcie
- [ ] T18: Panel podsumowania
- [ ] T19: Widok miesiąca

### Checkpoint 4: Kalendarz
- [ ] Kryteria §22 nr 2, 3, 5, 11 (w tym pomiar przy 5000 wpisów)

### Faza 5: Edycja, kopia, odbiór
- [ ] T20: Walidacja wpisu i nakładanie (domena)
- [ ] T21: Panel edycji wpisu (`<dialog>`)
- [ ] T22: Kopia zapasowa: eksport i import
- [ ] T23: Odbiór: lista kontrolna §22 i poprawki

### Checkpoint 5: Gotowe
- [ ] Wszystkie 12 kryteriów §22 spełnione
- [ ] Gotowe do review i codziennego użycia

## Graf zależności (skrót)

```
D1 ───────────┐
T1 ─┬─ T2 ─┐  │
    └─ T3 ─┴──┴─ T4 ─┐
T1 ── T5 ────────────┼─ T6 ─ T7 ─ T8 ─ T9 ─┬─ T10 ─ T11
                     │                     ├─ T12
                     │                     ├─ T13 ─┬─ T15 ─ T16 ─ T17     (D3 → T15, T16, T18, T19, T21)
                     │                     │       │        └─ T18 ─ T19
                     │                     └─ T14  └─ T20 ─ T21           (D2 → T14)
                     └──────────────────────────────── T22 (po T21)
T23 na końcu
```

**Równolegle (po Checkpoint 2):** T10→T11, T12, T13, T14 nie dotykają tych samych plików poza `App.tsx`/nagłówkiem timera — da się je robić w osobnych sesjach, jeśli integrację w `App.tsx` zostawi się na koniec. Kalendarz (T15+) wymaga T13 (`aggregate`).

**Design niezależnie od kodu:** D1–D3 nie zależą od żadnego taska kodu, więc można je robić wcześniej albo równolegle (np. D3 w trakcie Fazy 2–3). Wymóg jest tylko jeden: makieta zatwierdzona przed taskiem UI, który z niej korzysta.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Chrome dławi timery w tle → dzwonek się spóźnia (§17.2) | High | T10 wcześnie, zaraz po pętli timera; ręczny test kryterium 10 od razu w T10, nie dopiero w odbiorze |
| Po ponownym otwarciu aplikacji w trakcie sesji `AudioContext` nie wystartuje bez gestu (autoplay policy) → dzwonek końca nie zagra | High | Sprawdzić w T10 w zainstalowanej PWA. Jeśli blokuje: patrz Open Questions |
| Crash między zapisem wpisu a zapisem stanu → zgubiona lub zdublowana sesja | Med | Kolejność: wpis → stan; deduplikacja po `start` przy dogrywaniu (T6/T7) |
| Zmiana modelu danych po starcie codziennego użycia | Med | Model wpisu i `AppState` wprost ze specu od T3/T5; decyzja o starcie użycia na Checkpoint 3 |
| Wydajność przy 5000 wpisach (< 200 ms) | Low | Zapytania po indeksie `start` tylko dla widocznego zakresu; test z wygenerowanymi danymi w T19/T23 |
| Rozjazd tekstów UI ze specyfikacją | Med | Teksty jako stałe w jednym miejscu per ekran; przegląd względem specu w każdym tasku UI i w T23 |

## Open Questions

- **Dzwonek po ponownym otwarciu:** jeśli Chrome nie pozwoli wznowić `AudioContext` bez kliknięcia po przeładowaniu w trakcie sesji, czy akceptujemy brak dzwonka do pierwszego kliknięcia (np. z dyskretną podpowiedzią „Kliknij, by włączyć dźwięk”)? To byłby nowy tekst UI → wymaga zmiany specu.
- **Kolejność kalendarz vs. codzienne użycie:** plan zakłada, że po Checkpoint 3 zaczynasz używać timera na co dzień, a kalendarz dochodzi później (historia i tak się zbiera). OK?

## Resolved

- **Wzory do designu (2026-12-10):** D1 startuje od artefaktu „Pomodoro Focus” (slug `3a3541bd-4b73-474b-a42c-94a7c9749653`, https://claude.ai/artifact/8BtgQ2Wi3fTYcNp4HXo2NW). D3 korzysta ze zrzutu `docs/design/ref/session kalendarz.jpg`.
