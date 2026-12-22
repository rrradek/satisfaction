# Todo: Satisfaction — MVP (V1)

Plan: `tasks/plan.md` · Spec: `docs/specs/satisfaction-spec.md`

Wspólne dla każdego taska (Definition of Done): `npm run typecheck && npm run lint && npm test` przechodzą, teksty UI co do znaku ze specu, czas zawsze z argumentu `now` w domenie, commit dopiero po zielonych testach (§23).

Taski designu (D1–D3) kończą się makietą w `docs/design/` zatwierdzoną przez Radka. Taski UI, które od nich zależą, odtwarzają makietę. Zmiana tekstu lub zachowania wynikająca z designu → najpierw zmiana specu.

---

## Faza 1: Fundament

### Task 1: Szkielet projektu i tokeny stylu

**Description:** Vite 7 + React 19 + TypeScript (strict) + Vitest + `fake-indexeddb` + `idb`, komendy z §20, struktura katalogów z §20. `tokens.css` z kolorami i paletą §4, font systemowy, reguły 44 px / focus / `prefers-reduced-motion` / niskie okno ≤ 640 px. `App` renderuje pustą kolumnę 460 px na ciemnym tle.

**Acceptance criteria:**
- [ ] Wszystkie komendy z §20 działają (`dev`, `build`, `preview`, `test`, `test:watch`, `typecheck`, `lint`)
- [ ] Zależności tylko z §19; brak zasobów z sieci w runtime
- [ ] Tło `#29292b`, kolumna max 460 px wyśrodkowana, `<title>` „Satisfaction”, `lang="pl"`

**Verification:**
- [ ] `npm run typecheck && npm test && npm run build`
- [ ] Manual: `npm run dev`, ciemny ekran bez błędów w konsoli; Network bez zewnętrznych zapytań

**Dependencies:** None

**Files likely touched:** `package.json`, `vite.config.ts`, `tsconfig*.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/styles/tokens.css`

**Estimated scope:** Medium

---

### Task 2: Formatowanie czasu i odmiana

**Description:** `src/domain/format.ts`: `mm:ss` / `h:mm:ss` z zaokrągleniem sekund w górę przy odliczaniu, `HH:MM`, etykiety czasu pracy („33 min”, „1 h 05 min”, minimum „1 min”), odmiana sesja/sesje/sesji (§13), helpery dat `pl-PL` (etykiety zakresów z §15.1, nagłówki „pon 8”), luminancja i kolor-on (§4).

**Acceptance criteria:**
- [ ] Odmiana poprawna dla 1, 2–4, 5, 12–14, 22, 112
- [ ] Etykiety czasu: 0 s → „1 min”, 3900 s → „1 h 05 min”, 18 h 40 min poprawnie
- [ ] Kolor-on (próg luminancji 100): `#4f46e5` → biały, pozostałe 7 kolorów palety → `#1d1d1f`

**Verification:**
- [ ] `npx vitest run src/domain/format`

**Dependencies:** T1

**Files likely touched:** `src/domain/format.ts`, `src/domain/format.test.ts`

**Estimated scope:** Small

---

### Task 3: Model stanu, `localStorage` i store

**Description:** Typ `AppState` dokładnie jak §18 z wartościami domyślnymi (dwa projekty z §8, `dur` 2700, `remEvery` 10, `calView` 'week'). `storage/appState.ts`: odczyt/zapis pod `satisfaction.state.v1` w try/catch, odporny na uszkodzony JSON. Store z `subscribe/getSnapshot/dispatch` dla `useSyncExternalStore` i tick co 250 ms. Tytuł okna w `idle`: „Satisfaction”.

**Acceptance criteria:**
- [ ] Brak lub uszkodzony klucz → stan domyślny, bez wyjątku
- [ ] Każda zmiana stanu zapisuje go w całości; przeładowanie odtwarza stan
- [ ] Domena nie importuje React ani DOM

**Verification:**
- [ ] `npx vitest run src/storage src/domain`
- [ ] Manual: zmień coś w stanie, przeładuj → zostaje

**Dependencies:** T1

**Files likely touched:** `src/domain/state.ts`, `src/storage/appState.ts`, `src/storage/appState.test.ts`, `src/store.ts`, `src/App.tsx`

**Estimated scope:** Medium

---

### Task D1: Design timera

**Description:** Makieta wszystkich stanów ekranu timera jako statyczny HTML na tokenach z §4: `idle`, `run`, `run` w pauzie, `done` (jasny i ciemny kolor projektu), `break` i `break` ponad plan. Do tego menu projektów z formularzem, okienko przypomnień, linia błędu, linia „Dziś”, stan niskiego okna (≤ 640 px) i focus. Ikony w UI (dzwonek, kubek, kalendarz, ołówek, ptaszek, strzałka) jako własne inline SVG, bez bibliotek. Punkt wyjścia: kod i wygląd artefaktu „Pomodoro Focus” (slug `3a3541bd-4b73-474b-a42c-94a7c9749653`, odczyt przez `read_artifact`) oraz §4–§13. Makieta zaczyna od wiernego przeniesienia artefaktu, a dopiero potem dochodzą elementy **[nowe]** (przycisk kalendarza, komunikat po 60 min pauzy). Spec ustala kolory i geometrię tarczy, więc design dotyczy głównie odstępów, skali typografii, przycisków i ikon.

**Acceptance criteria:**
- [ ] Makieta pokazuje każdy stan z listy, z tekstami co do znaku ze specu
- [ ] Ikony gotowe jako komponenty SVG do przeniesienia do `src/ui/icons/`
- [ ] Radek zatwierdził makietę (ewentualne zmiany tekstów/zachowań wpisane najpierw do specu)

**Verification:**
- [ ] Manual: makieta otwarta w Chrome przy 460 px i przy niskim oknie, porównanie z artefaktem

**Dependencies:** None (warto zrobić przed T1, bo tokeny trafiają do `tokens.css`)

**Files likely touched:** `docs/design/timer.html`, `docs/design/icons.svg` (lub `.tsx`), `docs/design/ref/*`

**Estimated scope:** Medium (1 sesja)

---

### Task 4: Ekran `idle`: tarcza, czas, ±5, godzina końca, intencja

**Description:** Domena `idle` (§7): przeciąganie kąt → minuty 1–60 bez przeskoku przez 12, klawiatura ±1, „+5”/„−5”, zakres 1–180, blokada końca (`endLock`) z błędami i zwolnieniem < 60 s. UI: `Dial` (SVG §6 w kolorze projektu), `TimeRow`, pigułka „teraz → koniec” z edycją HH:MM (Enter/blur/Esc), linia błędu znikająca po 3,5 s, tytuł „Jaki jest twój cel?”, pole „Intencja” (80 znaków), główny przycisk „Rozpocznij sesję” (na razie bez akcji).

**Acceptance criteria:**
- [ ] Testy domeny pokrywają przykłady z §7 (47→50, 45→50, 47→45, 45→40, min 5; przejścia ≥45↔≤15; 0→60; jutro; > 180 i < 1 min)
- [ ] Tarcza: kreski, wycinek, łuk > 60 min, wskazówka z poświatą zgodnie z §6
- [ ] Zablokowany koniec stoi w miejscu, czas na tarczy maleje co sekundę

**Verification:**
- [ ] `npx vitest run src/domain/idle`
- [ ] Manual: przeciąganie myszą i strzałkami, ±5, edycja godziny końca z oboma błędami

**Dependencies:** T2, T3, D1

**Files likely touched:** `src/domain/idle.ts`, `src/domain/idle.test.ts`, `src/ui/timer/Dial.tsx`, `src/ui/timer/TimeRow.tsx`, `src/ui/timer/TimerScreen.tsx`, `src/styles/timer.css`

**Estimated scope:** Medium

---

### Checkpoint 1: Fundament
- [ ] `npm run typecheck && npm test && npm run build`
- [ ] Ekran `idle` zgodny z §5–§7; stan przeżywa przeładowanie
- [ ] Przegląd z Radkiem: ekran `idle` vs. makieta D1 i artefakt

---

## Faza 2: Sesja, przerwa, historia

### Task 5: Historia w IndexedDB (`entriesDb`)

**Description:** Typ `Entry` z §14.1, `workedSeconds`. `storage/entriesDb.ts` na `idb`: baza `satisfaction`, magazyn `entries` (`keyPath: 'id'`), indeks `start`. Operacje: `add/put`, `delete`, `getInRange(from, to)` (zapas 12 h wstecz, filtr nakładania), `findTimerEntryByStart`, `getAll`, `replaceAll` w jednej transakcji, `snapshotProject(projectId, name, color)`.

**Acceptance criteria:**
- [ ] Zapytanie po zakresie zwraca wpisy zaczynające się do 12 h przed zakresem, jeśli na niego nachodzą
- [ ] `replaceAll` jest atomowe: błąd w trakcie → dane bez zmian
- [ ] Testy integracyjne na `fake-indexeddb`

**Verification:**
- [ ] `npx vitest run src/storage/entriesDb`

**Dependencies:** T1

**Files likely touched:** `src/domain/entry.ts`, `src/storage/entriesDb.ts`, `src/storage/entriesDb.test.ts`

**Estimated scope:** Medium

---

### Task 6: Logika fazy `run` (domena)

**Description:** `timerMachine` dla `run` (§9, §14.2): start (zapis `runStart/runEnd/planned/intent/pid`, `pausedTotal = 0`), pauza/wznów z doliczaniem do `pausedTotal`, „+5”, „Zakończ wcześniej i zapisz”, „Przerwij bez zapisu” (stan potwierdzenia 3 s), koniec przy zerze, automatyczny koniec po 60 min pauzy, dogrywanie po otwarciu (`resume(state, now)`). Przejścia zwracają efekty `{ addEntry?, deleteEntryId? }`.

**Acceptance criteria:**
- [ ] Każdy wiersz tabeli §14.2 dotyczący `run` ma test (w tym 60 min pauzy przy zamkniętej aplikacji → `end = paused`, faza `idle`)
- [ ] Sesja minęła przy zamkniętej aplikacji → wpis z `end = runEnd`
- [ ] `pausedMs` wpisu = suma pauz; wpis z timera nigdy > 12 h

**Verification:**
- [ ] `npx vitest run src/domain/timerMachine`

**Dependencies:** T3, T5

**Files likely touched:** `src/domain/timerMachine.ts`, `src/domain/timerMachine.test.ts`, `src/domain/entry.ts`

**Estimated scope:** Medium

---

### Task 7: Faza `run` w UI i zapis wpisów

**Description:** Podpięcie T6 do UI: przycisk „Rozpocznij sesję”, tytuł = intencja / „Skupienie”, pigułka „start → koniec” i „Pauza · …”, „+5” (z niewidocznym „−5”), „Pauza”/„Wznów”, przyciski drugorzędne, tytuł okna „mm:ss · projekt”, Spacja (§7, tylko widok timera). Wykonawca efektów: zapis wpisu do IndexedDB **przed** zapisem stanu, deduplikacja po `start` przy dogrywaniu, „Nie udało się zapisać sesji” przy błędzie, komunikat po automatycznym zapisie po pauzie.

**Acceptance criteria:**
- [ ] Sesja 1 min kończy się i tworzy jeden wpis `focus` w IndexedDB
- [ ] Przeładowanie w trakcie `run` i pauzy wznawia; przeładowanie po czasie końca daje dokładnie jeden wpis
- [ ] Spacja działa tylko poza polami/przyciskami/tarczą

**Verification:**
- [ ] `npm run typecheck && npm test`
- [ ] Manual: sesja 1 min, pauza/wznów, „+5”, przerwanie z podwójnym kliknięciem, przeładowanie w każdym stanie (DevTools → Application → IndexedDB)

**Dependencies:** T4, T6

**Files likely touched:** `src/ui/timer/Actions.tsx`, `src/ui/timer/TimerScreen.tsx`, `src/store.ts`, `src/effects.ts`, `src/App.tsx`

**Estimated scope:** Medium

---

### Task 8: Logika faz `done` i `break` (domena)

**Description:** `done` (§11): czas rosnący, czas ponad plan, „+5 min skupienia” (usunięcie `doneEntryId`, powrót do `run` z tym samym `runStart` i `pausedTotal`, koniec za 5 min), „Przerwa 5 min”, „Pomiń przerwę”. `break` (§12): wejście z `done` i z `idle`, „+5 min przerwy” (od zaokrąglonego w górę czasu przy ponad planie, `brkRang = false`), ponad plan, „Zacznij nową sesję” → wpis `break` z `end = min(now, brkStart + 60 min)`, intencja zostaje.

**Acceptance criteria:**
- [ ] Pozostałe wiersze tabeli §14.2 mają testy (w tym „+5 min skupienia” bez wpisu = no-op dla historii)
- [ ] Czas ponad plan w `done` nie trafia do historii bez „+5”
- [ ] Przerwa > 60 min zapisuje się jako 60 min

**Verification:**
- [ ] `npx vitest run src/domain/timerMachine`

**Dependencies:** T6

**Files likely touched:** `src/domain/timerMachine.ts`, `src/domain/timerMachine.test.ts`

**Estimated scope:** Medium

---

### Task 9: Fazy `done` i `break` w UI

**Description:** `done`: tło w kolorze projektu z płynną zmianą 0,6 s, kolor-on dla tekstu/tarczy/przycisków, trzykrotne mignięcie (wyłączone przy reduced motion), pełne koło bez wskazówki + łuk ponad plan, pigułki i tytuły okna z §11, przyciski „Przerwa 5 min” / „+5 min skupienia” / „Pomiń przerwę”. `break`: tło `#48484b`, tarcza `#ececee`/`#b4b4b9`, pigułki i tytuły z §12, „+5 min przerwy”, „Zacznij nową sesję”. Przycisk kubka „Zrób przerwę teraz” w `idle`.

**Acceptance criteria:**
- [ ] Wszystkie teksty pigułek i tytułów okna zmieniają się zgodnie z §11–§12 (w tym po 1 min w `done`)
- [ ] Każdy kolor projektu poza indygo daje ciemny tekst w `done` (§4)
- [ ] Wpisy `focus`/`break` zgadzają się z tabelą §14.2 po przejściu całej pętli

**Verification:**
- [ ] `npm run typecheck && npm test`
- [ ] Manual: pełna pętla idle → run → done → +5 → done → break → +5 → nowa sesja; podgląd wpisów w IndexedDB

**Dependencies:** T7, T8

**Files likely touched:** `src/ui/timer/TimerScreen.tsx`, `src/ui/timer/Actions.tsx`, `src/ui/timer/Dial.tsx`, `src/ui/timer/Header.tsx`, `src/styles/timer.css`

**Estimated scope:** Medium

---

### Checkpoint 2: Pętla timera z historią
- [ ] `npm run typecheck && npm test && npm run build`
- [ ] Pełna pętla zapisuje poprawne wpisy; przeładowanie w każdej fazie wznawia stan
- [ ] Zaległy koniec sesji i 60 min pauzy dogrywają się po otwarciu (test ręczny: zmiana zegara lub krótkie wartości w dev)
- [ ] Przegląd z Radkiem

---

## Faza 3: Timer kompletny i instalacja

### Task 10: Synteza dźwięków i planowanie w `AudioContext`

**Description:** `audio/`: misa (4 sinusy, §10) i dzwonek końcowy (3 sinusy, §11) jako funkcje `play(sound, at)`. `AudioContext` tworzony przy pierwszym kliknięciu (start, przerwa, odsłuch). Czysta `audioPlan(state, now)` → lista `{ sound, at }` dla dzwonka końca sesji i przerwy; moduł anuluje i planuje od nowa przy każdej zmianie z listy §17.2. Dzwonek przerwy gra raz (`brkRang`), a „+5 min przerwy” pozwala mu zagrać ponownie.

**Acceptance criteria:**
- [ ] `audioPlan` przetestowany dla start / pauza / wznów / +5 / przerwanie / wcześniejsze zakończenie / przerwa / +5 przerwy
- [ ] Pauza i przerwanie anulują zaplanowany dzwonek
- [ ] Kryterium §22 nr 10: sesja 1 min z oknem schowanym za pełnoekranową aplikacją, dzwonek ±2 s

**Verification:**
- [ ] `npx vitest run src/audio src/domain`
- [ ] Manual: kryterium 10; dodatkowo przeładowanie w trakcie sesji → czy dzwonek zagra (wynik do Open Questions)

**Dependencies:** T9

**Files likely touched:** `src/audio/synth.ts`, `src/audio/scheduler.ts`, `src/domain/audioPlan.ts`, `src/domain/audioPlan.test.ts`, `src/effects.ts`

**Estimated scope:** Medium

---

### Task 11: Przypomnienia o skupieniu (logika + okienko dzwonka)

**Description:** `domain/reminders.ts` (§10): kolejne wielokrotności odstępu w czasie pracy, bez ostatnich 2 min, bez pauzy, zerowanie licznika przy starcie; wynik dokładany do `audioPlan`. UI: przycisk dzwonka (przygaszony 0,45 przy wyłączonych, podpowiedź), `ReminderPopover` z etykietą, listą, „Odsłuchaj dźwięk misy” i notką; zamykany kliknięciem poza i Esc, niedostępny w `done`.

**Acceptance criteria:**
- [ ] Testy: odstęp 10 min w sesji 45 min → misy w 10, 20, 30, 40 (bez 43+), pauza przesuwa terminy
- [ ] Zmiana ustawienia w trakcie sesji przelicza plan
- [ ] Teksty okienka co do znaku z §10

**Verification:**
- [ ] `npx vitest run src/domain/reminders src/domain/audioPlan`
- [ ] Manual: odstęp 5 min w sesji 12 min, odsłuch dźwięku

**Dependencies:** T10

**Files likely touched:** `src/domain/reminders.ts`, `src/domain/reminders.test.ts`, `src/domain/audioPlan.ts`, `src/ui/timer/ReminderPopover.tsx`, `src/ui/timer/Header.tsx`

**Estimated scope:** Medium

---

### Task 12: Projekty (logika, menu, snapshot przy usunięciu)

**Description:** `domain/projects.ts` (§8): max 7, unikalne kolory, pierwszy wolny kolor dla nowego, pusta nazwa blokuje zapis, usunięcie wybranego wybiera pierwszy, „Usuń” tylko przy > 1 projekcie. UI: `ProjectPill` (aktywna tylko w `idle`) i `ProjectMenu` z formularzem, zamykanie kliknięciem poza i Esc. Usunięcie projektu wywołuje `entriesDb.snapshotProject` (§14.3).

**Acceptance criteria:**
- [ ] Testy reguł z §8 (limit 7, kolory zajęte, wybór po usunięciu)
- [ ] Usunięty projekt: jego wpisy mają w snapshotach ostatnią nazwę i kolor (test integracyjny)
- [ ] Przy 7 projektach widać „Maksymalnie 7 projektów” zamiast „+ Nowy projekt”

**Verification:**
- [ ] `npx vitest run src/domain/projects src/storage/entriesDb`
- [ ] Manual: dodaj, edytuj, zmień kolor, usuń projekt

**Dependencies:** T9 (T5 dla snapshotu)

**Files likely touched:** `src/domain/projects.ts`, `src/domain/projects.test.ts`, `src/ui/timer/ProjectPill.tsx`, `src/ui/timer/ProjectMenu.tsx`, `src/styles/timer.css`

**Estimated scope:** Medium

---

### Task 13: Sumy (`aggregate`) i kropki dnia

**Description:** `domain/aggregate.ts`: czas pracy wpisów w zakresie z proporcjonalnym podziałem przez granice (§14.1), sumy na projekt (aktualna nazwa/kolor albo snapshot usuniętego, osobne grupy), suma przerw, liczba sesji. Rozwiązywanie nazwy/koloru wpisu (§14.3). UI: `Dots` z historii (wpisy `focus` ze startem dzisiaj, max(8, n)), linia „Dziś: K sesja/sesje/sesji · H h M min” po kliknięciu, kolor-on w `done`.

**Acceptance criteria:**
- [ ] Testy: wpis przez północ dzieli się proporcjonalnie, pauzy pomniejszają czas, usunięty projekt grupuje się osobno
- [ ] Kropki aktualizują się po zapisie sesji i zerują po północy
- [ ] Kryterium §22 nr 5 pokryte testem jednostkowym

**Verification:**
- [ ] `npx vitest run src/domain/aggregate`
- [ ] Manual: dwie krótkie sesje → 2 kropki w kolorach projektów, linia „Dziś”

**Dependencies:** T9, T5

**Files likely touched:** `src/domain/aggregate.ts`, `src/domain/aggregate.test.ts`, `src/ui/timer/Dots.tsx`, `src/ui/timer/Header.tsx`

**Estimated scope:** Medium

---

### Task D2: Ikona aplikacji

**Description:** Ikona „Satisfaction” do Docka, okna PWA i karty przeglądarki. 2–3 kierunki do wyboru (np. motyw tarczy z wycinkiem, motyw skumulowanego czasu), potem dopracowanie wybranego. Źródło jako SVG, eksport do PNG 192, 512, 512 maskable (z bezpiecznym marginesem), `apple-touch-icon` 180 i favicon. Musi być czytelna przy 16–32 px i pasować do ciemnego Docka i jasnego.

**Acceptance criteria:**
- [ ] Radek wybrał kierunek i zatwierdził finalną wersję
- [ ] Wszystkie rozmiary wygenerowane z jednego SVG; maskable mieści się w strefie bezpiecznej
- [ ] Czytelna przy 16 px (favicon) i 512 px

**Verification:**
- [ ] Manual: podgląd wszystkich rozmiarów obok siebie; maskable sprawdzone w maskable.app lub przez przycięcie do koła

**Dependencies:** None (najlepiej razem z D1, żeby styl ikon był spójny)

**Files likely touched:** `docs/design/icon.svg`, `docs/design/icon-options.html`, `public/icons/*`

**Estimated scope:** Small (pół sesji, może być w tej samej sesji co D1)

---

### Task 14: PWA: manifest, ikony, `sw.js`, `storage.persist()`

**Description:** `public/manifest.webmanifest` z §17.1, ikony 192/512/512 maskable/apple-touch-icon, `public/sw.js` bez bibliotek (nawigacja network-first z fallbackiem do `index.html`, `/assets/` cache-first, nowa wersja przy następnym uruchomieniu), rejestracja w `main.tsx`, `navigator.storage.persist()` przy pierwszym uruchomieniu.

**Acceptance criteria:**
- [ ] Chrome pozwala zainstalować aplikację jako osobne okno
- [ ] Po pierwszym załadowaniu przeładowanie offline działa w pełni (kryterium §22 nr 9)
- [ ] Brak zewnętrznych zapytań (DevTools → Network)

**Verification:**
- [ ] `npm run build && npm run preview`
- [ ] Manual: instalacja, DevTools → Network → Offline → przeładowanie; Lighthouse → Installable

**Dependencies:** T1, D2 (sensownie po T9)

**Files likely touched:** `public/manifest.webmanifest`, `public/sw.js`, `public/icons/*`, `index.html`, `src/main.tsx`

**Estimated scope:** Medium

---

### Checkpoint 3: Timer gotowy do codziennego użycia
- [ ] `npm run typecheck && npm test && npm run build`
- [ ] Część A (§3–§13) przeklikana względem specu; kryteria §22 nr 1, 4, 7, 9, 10
- [ ] **Decyzja z Radkiem:** start codziennego używania (dalej zmiany modelu wymagają migracji)

---

## Faza 4: Kalendarz

### Task D3: Design kalendarza

**Description:** Makieta ekranu kalendarza na tokenach z D1, z układem wzorowanym na zrzucie z Session (§2.3): pasek górny, widok tygodnia, dnia i miesiąca, blok sesji w różnych wysokościach (pełny, ucięty, minimalny 18 px), blok przerwy (rzeczywista wysokość, bez minimum 18 px), trwająca sesja (pełna + paskowana) i przerwa, linia „teraz”, panel podsumowania (z prawej i nad siatką < 900 px, pusty stan, przyciski kopii), przewijanie poziome < 720 px. Do tego `EntryDialog` (nowy wpis, edycja sesji, edycja przerwy, komunikat walidacji, potwierdzenie usunięcia) i okno potwierdzenia importu. Dane w makiecie realistyczne (kilka projektów, wpis przez północ).

Wzór: `docs/design/ref/session kalendarz.jpg`. Zrzut pokazuje tylko kolumnę dnia: bloki (godzina, intencja, projekt, czas w rogu), przerwy, czerwoną linię „teraz” z etykietą i paskowaną trwającą sesję. Pasek górny, tydzień, miesiąc, podsumowanie i okna dialogowe trzeba zaprojektować bez wzoru, w tym samym języku. Różnice względem zrzutu rozstrzyga spec: ciemny motyw (§2.3), etykiety „33 min” ze spacją (§15.2), „+” w pasku górnym (§15.1), a nie pływający przycisk.

**Acceptance criteria:**
- [ ] Makieta pokazuje wszystkie trzy widoki i oba okna dialogowe, z tekstami ze specu
- [ ] Bloki czytelne przy wszystkich wysokościach i kolorach palety (też żółty)
- [ ] Radek zatwierdził makietę (zmiany tekstów/zachowań najpierw w specu)

**Verification:**
- [ ] Manual: makieta w Chrome przy ~1400 px, 900 px i 700 px szerokości, porównanie ze zrzutem z Session

**Dependencies:** D1 (tokeny i ikony)

**Files likely touched:** `docs/design/calendar.html`

**Estimated scope:** Medium–Large (1 sesja; jeśli nie zmieści się, okna dialogowe w drugiej)

---

### Task 15: Ekran kalendarza i nawigacja

**Description:** Przełączanie Timer / Kalendarz w `App` (timer działa dalej w tle). Przycisk kalendarza w nagłówku timera (`aria-label` „Kalendarz”, kolor-on w `done`). Pasek górny §15.1: „← Timer” z kropką i `mm:ss` gdy trwa sesja/przerwa, „Dzień / Tydzień / Miesiąc” (zapamiętane w `calView`), „‹ Dziś ›”, etykieta zakresu po polsku, „+” (na razie bez akcji). Helpery zakresów (tydzień od poniedziałku, miesiąc 5–6 tygodni).

**Acceptance criteria:**
- [ ] Etykiety zakresów: „8–14 grudnia 2026”, „Grudzień 2026”, „poniedziałek, 8 grudnia” (także tydzień na przełomie miesięcy/lat)
- [ ] Ostatni widok zapamiętany po przeładowaniu; domyślnie tydzień
- [ ] Spacja nie steruje timerem w widoku kalendarza

**Verification:**
- [ ] `npx vitest run src/domain/calendarRange`
- [ ] Manual: przełączanie widoków i okresów, powrót do timera w trakcie sesji

**Dependencies:** T13, D3

**Files likely touched:** `src/App.tsx`, `src/ui/calendar/CalendarScreen.tsx`, `src/ui/calendar/TopBar.tsx`, `src/domain/calendarRange.ts`, `src/styles/calendar.css`

**Estimated scope:** Medium

---

### Task 16: Układ bloków i siatka dnia/tygodnia

**Description:** `domain/calendarLayout.ts`: wpisy → bloki per kolumna dnia (dzielenie przez północ, `top/height` w px przy 48/64 px na godzinę, sesja min. 18 px, przerwa w rzeczywistej wysokości, najmniej 2 px, odstęp 2 px). `TimeGrid` (oś 00–24, linie godzin, nagłówki „pon 8”, wyróżnienie dziś, przewijanie poziome < 720 px) i `EntryBlock` (sesja: godzina, intencja/„Skupienie”, projekt, czas w rogu, chowanie linii od dołu; przerwa: „Przerwa” + długość, bez tekstu poniżej 18 px; w kolumnie < 100 px czas i długość ukryte; ukryty tekst zostaje w etykiecie dla czytników ekranu). Ładowanie zakresu z `entriesDb` i odświeżenie po każdym zapisie wpisu.

**Acceptance criteria:**
- [ ] Testy układu: wpis przez północ w dwóch kolumnach, min. wysokość sesji 18 px, krótka przerwa w rzeczywistej wysokości nie nachodzi na następną sesję, odstęp
- [ ] W kolumnie węższej niż 100 px blok nie pokazuje czasu pracy ani długości przerwy
- [ ] Zakończona sesja pojawia się w kalendarzu ≤ 1 s, we właściwym miejscu i kolorze (kryterium §22 nr 2)
- [ ] Kolor tekstu bloku wg luminancji (próg 100, §4)

**Verification:**
- [ ] `npx vitest run src/domain/calendarLayout`
- [ ] Manual: kilka sesji i przerwa → bloki w widoku dnia i tygodnia

**Dependencies:** T15

**Files likely touched:** `src/domain/calendarLayout.ts`, `src/domain/calendarLayout.test.ts`, `src/ui/calendar/TimeGrid.tsx`, `src/ui/calendar/EntryBlock.tsx`, `src/styles/calendar.css`

**Estimated scope:** Medium

---

### Task 17: Linia „teraz”, trwająca sesja/przerwa, początkowe przewinięcie

**Description:** Czerwona linia „teraz” z etykietą `HH:MM` tylko w dzisiejszej kolumnie, odświeżana tickiem. Trwająca sesja: pełny blok do teraz + paskowany (45%) do przewidywanego końca, w pauzie koniec przesuwa się na żywo; przerwa analogicznie na szaro, po planie tylko część pełna. Kliknięcie trwającego bloku → widok timera. Początkowe przewinięcie wg §15.2.

**Acceptance criteria:**
- [ ] Trwająca sesja rośnie na żywo (kryterium §22 nr 3)
- [ ] W fazie `done` blok sesji widać jako zakończony do `doneAt` (wpis z historii)
- [ ] Przewinięcie: min(teraz − 2 h, pierwszy wpis); bez wpisów poza dziś → 07:00

**Verification:**
- [ ] `npx vitest run src/domain/calendarLayout`
- [ ] Manual: sesja w trakcie, pauza, przerwa ponad plan — obserwacja w widoku dnia

**Dependencies:** T16

**Files likely touched:** `src/domain/calendarLayout.ts`, `src/ui/calendar/TimeGrid.tsx`, `src/ui/calendar/LiveBlock.tsx`, `src/ui/calendar/NowLine.tsx`, `src/styles/calendar.css`

**Estimated scope:** Medium

---

### Task 18: Panel podsumowania

**Description:** `Summary` z prawej (< 900 px nad siatką): „Razem: X · N sesji” (tylko `focus`), lista projektów malejąco z kropką, nazwą, czasem i paskiem proporcjonalnym do największego, szara linia „Przerwy: …”, „Brak sesji w tym okresie”. Miejsce na przyciski kopii (T22). Liczone przez `aggregate` dla widocznego zakresu.

**Acceptance criteria:**
- [ ] Sumy równe sumie czasów pracy wpisów w zakresie (zgodne z testami T13)
- [ ] Usunięty projekt widoczny osobno ze swoją nazwą
- [ ] Układ przełącza się przy 900 px

**Verification:**
- [ ] `npm run typecheck && npm test`
- [ ] Manual: tydzień z kilkoma projektami, zmiana szerokości okna

**Dependencies:** T16

**Files likely touched:** `src/ui/calendar/Summary.tsx`, `src/ui/calendar/CalendarScreen.tsx`, `src/styles/calendar.css`

**Estimated scope:** Small

---

### Task 19: Widok miesiąca

**Description:** `MonthGrid`: 7 × 5–6 tygodni od poniedziałku, dni spoza miesiąca przygaszone, dziś obrysowany; komórka z numerem dnia, sumą („4 h 20 min”) i paskiem podzielonym na kolory projektów; dzień bez sesji pusty; kliknięcie → widok dnia tej daty. Podsumowanie miesiąca. Skrypt dev generujący 5000 wpisów do pomiaru wydajności.

**Acceptance criteria:**
- [ ] Sumy dni zgodne z `aggregate` (także wpis przez północ)
- [ ] Kliknięcie dnia otwiera widok dnia z właściwą datą
- [ ] Przy 5000 wpisach widok tygodnia i miesiąca < 200 ms (kryterium §22 nr 11)

**Verification:**
- [ ] `npm run typecheck && npm test`
- [ ] Manual: pomiar w DevTools → Performance po wygenerowaniu danych

**Dependencies:** T18

**Files likely touched:** `src/ui/calendar/MonthGrid.tsx`, `src/ui/calendar/CalendarScreen.tsx`, `src/dev/seedEntries.ts`, `src/styles/calendar.css`

**Estimated scope:** Medium

---

### Checkpoint 4: Kalendarz
- [ ] `npm run typecheck && npm test && npm run build`
- [ ] Kryteria §22 nr 2, 3, 5, 11
- [ ] Przegląd z Radkiem: kalendarz vs. makieta D3

---

## Faza 5: Edycja, kopia, odbiór

### Task 20: Walidacja wpisu i nakładanie (domena)

**Description:** `domain/entries.ts`: budowa wpisu z pól formularza (koniec < start → następny dzień, zmiana czasu zeruje `pausedMs`), walidacja §15.4 w kolejności: „Koniec musi być po starcie”, „Wpis nie może kończyć się w przyszłości”, „Maksymalnie 12 godzin”, „Wpis nachodzi na inny (HH:MM–HH:MM)” — względem wpisów i trwającej sesji/przerwy, w `done` zajęty zakres `runStart`–teraz. Domyślne wartości dla „+”.

**Acceptance criteria:**
- [ ] Test na każdy komunikat, w tym nakładanie z sesją w `run`, pauzie, `done` (Q6) i przerwą
- [ ] Edytowany wpis nie koliduje sam ze sobą; styk końców (11:00–11:00) nie jest nakładaniem
- [ ] Domyślne wartości „+”: dziś → koniec zaokrąglony w dół do 5 min, start −25 min; inny dzień 09:00–09:25

**Verification:**
- [ ] `npx vitest run src/domain/entries`

**Dependencies:** T13 (T6/T8 dla zakresu trwającej sesji)

**Files likely touched:** `src/domain/entries.ts`, `src/domain/entries.test.ts`

**Estimated scope:** Small

---

### Task 21: Panel edycji wpisu (`<dialog>`)

**Description:** `EntryDialog`: „Nowy wpis” / „Edytuj sesję” / „Edytuj przerwę”, pola z §15.4 (Rodzaj tylko przy nowym, Projekt z pozycją „Nazwa (usunięty)”, Intencja, Data, Start, Koniec), komunikat walidacji pod polami blokujący zapis, „Usuń” z potwierdzeniem 3 s, „Anuluj”, „Zapisz”, Esc/Enter. Otwierany z „+” i kliknięciem zakończonego bloku. Zapis/usunięcie w `entriesDb` i odświeżenie kalendarza oraz kropek.

**Acceptance criteria:**
- [ ] Dodanie, edycja i usunięcie działają i od razu widać je w kalendarzu i kropkach (kryterium §22 nr 6)
- [ ] Każda reguła walidacji blokuje zapis z właściwym komunikatem
- [ ] Wpis usuniętego projektu można edytować bez utraty jego projektu

**Verification:**
- [ ] `npm run typecheck && npm test`
- [ ] Manual: wszystkie cztery komunikaty, usuwanie z podwójnym kliknięciem, Esc i Enter

**Dependencies:** T20, T17

**Files likely touched:** `src/ui/calendar/EntryDialog.tsx`, `src/ui/calendar/CalendarScreen.tsx`, `src/ui/calendar/TopBar.tsx`, `src/styles/calendar.css`

**Estimated scope:** Medium

---

### Task 22: Kopia zapasowa: eksport i import

**Description:** `domain/backup.ts`: budowa i walidacja pliku `{ app, version, exportedAt, state, entries }` (każdy wpis i stan). Eksport: pobranie `satisfaction-kopia-RRRR-MM-DD.json`. Import (§16): wybór pliku, walidacja, tylko w `idle`, potwierdzenie z liczbami wpisów i datą kopii, „Anuluj” / „Zastąp dane”, `replaceAll` w jednej transakcji, potem stan z fazą `idle`; komunikaty błędów z §16.

**Acceptance criteria:**
- [ ] Testy walidacji: zły `app`/`version`, wpis z `end ≤ start`, brakujące pola stanu
- [ ] Eksport → wyczyszczenie danych przeglądarki → import przywraca identyczną historię i ustawienia (kryterium §22 nr 8)
- [ ] Nieudana transakcja zostawia dane bez zmian i pokazuje „Import nie powiódł się, dane bez zmian”

**Verification:**
- [ ] `npx vitest run src/domain/backup src/storage/entriesDb`
- [ ] Manual: pełny scenariusz kryterium 8; import w trakcie sesji → komunikat

**Dependencies:** T21 (panel podsumowania z T18)

**Files likely touched:** `src/domain/backup.ts`, `src/domain/backup.test.ts`, `src/ui/calendar/Summary.tsx`, `src/ui/calendar/ImportDialog.tsx`

**Estimated scope:** Medium

---

### Task 23: Odbiór: lista kontrolna §22 i poprawki

**Description:** Przejście wszystkich 12 kryteriów §22 w zainstalowanej PWA w Chrome, w tym restart Maca (nr 4), dzwonek w tle (nr 10) i wydajność (nr 11). Spisanie listy kontrolnej UI w `docs/checklist.md`, poprawki drobnych rozjazdów z tekstami i zachowaniami. Większe rozjazdy → najpierw zmiana specu.

**Acceptance criteria:**
- [ ] Wszystkie kryteria §22 odhaczone z notatką, jak sprawdzone
- [ ] Brak otwartych rozjazdów tekstów UI ze specem
- [ ] `npm run typecheck && npm test && npm run build` przechodzą

**Verification:**
- [ ] Manual: lista kontrolna w `docs/checklist.md`

**Dependencies:** T1–T22

**Files likely touched:** `docs/checklist.md`, drobne poprawki w `src/`

**Estimated scope:** Small–Medium

---

### Checkpoint 5: Gotowe
- [ ] Wszystkie kryteria §22 spełnione
- [ ] Review z Radkiem, gotowe do codziennego użycia
