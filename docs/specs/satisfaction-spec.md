# Spec: Satisfaction

Status: **aplikacja w codziennym użyciu, wersja 1.1.2, decyzje Q1–Q9 rozstrzygnięte (§23)** · 2026-12-22

Jedyna specyfikacja aplikacji i główne źródło prawdy. Opisuje aplikację taką, jaka jest. Nowe funkcje, poprawki i doprecyzowania dopisujemy tutaj, w sekcji, której dotyczą, a nie w osobnych plikach. Plan wydań jest w §25. Sekcje 3–13 opisują timer, 14–16 historię i kalendarz, 17–24 technikę.

Oznaczenia wersji: wszystko bez znacznika obowiązuje od wersji 1.1.2. Punkt dodany albo zmieniony później dostaje znacznik wersji, w której wchodzi, np. **[1.2]**, i trafia do listy tego wydania w §25.

Teksty interfejsu w cudzysłowach są obowiązujące co do znaku. Kod, nazwy zmiennych i komentarze po angielsku.

---

## 1. Cel

- **Cel:** PWA „Satisfaction” na Maca. Timer pomodoro, którego sesje i przerwy zapisują się na stałe w historii. Do tego dochodzi osobny ekran kalendarza.
- **Po co:** żeby było widać, że czas nie przeleciał. Rezultat pracy często przychodzi dopiero po tygodniach, a jeden dzień czy tydzień wydaje się pusty. Kalendarz i sumy godzin na projekt mają pokazać skumulowaną pracę.
- **Kalendarz:** widok dnia i tygodnia na osi godzin (jak w aplikacji Session):
  - sesje to bloki w kolorze projektu;
  - przerwy to szare bloki;
  - trwająca sesja rośnie na żywo;
  - widać sumy godzin na projekt.

  Widok miesiąca to siatka dni z czasem pracy i sumami na projekt. Przełącznik Timer / Kalendarz, nie oba widoki naraz.
- **Edycja:** „+” dodaje wpis ręcznie, a kliknięcie bloku otwiera panel (projekt, intencja, start, koniec, Usuń). Bez przeciągania.
- **Dla kogo:** jeden użytkownik (Radek), jeden Mac.
- **Sukces:** codziennie używana do pracy. Raport tygodnia i miesiąca pokazuje godziny na projekt.
- **Ograniczenie:** jak najszybciej działająca wersja. Tylko Mac, dane lokalnie, bez kont i logowania, działa offline, da się zainstalować. Jedyny wyjątek od „dane lokalnie”: sesje dopisują się do wspólnego logu w Radek Lab (§24).

## 2. Założenia

1. Główna przeglądarka to **Chrome na macOS**, a aplikacja jest zainstalowana jako PWA (osobne okno w Docku). Safari może działać, ale nie jest celem testów.
2. Stack jak w poprzednich projektach: Vite + React 19 + TypeScript, ręcznie napisany `manifest.webmanifest` i `sw.js` (§19).
3. Kalendarz używa ciemnego motywu aplikacji. Zrzut z Session służy jako wzór układu, nie kolorów.
4. Tydzień zaczyna się w poniedziałek, a daty i nazwy miesięcy są po polsku (`Intl`, locale `pl-PL`).
5. Domyślny widok kalendarza to tydzień. Aplikacja zapamiętuje ostatnio wybrany widok.

---

# Część A — Timer

## 3. Ogólnie

- Jednoekranowy timer w wąskiej kolumnie (max 460 px szerokości, wyśrodkowany), ciemny motyw, wygląd natywnego narzędzia na Maca. Obok jest osobny ekran kalendarza (część B).
- Cztery fazy: `idle` (ustawianie sesji), `run` (sesja skupienia), `done` (sesja zakończona), `break` (przerwa).
- Czas liczony z timestampów (`Date.now()`), nie z licznika. Odświeżanie widoku co 250 ms.
- Stan bieżący zapisywany w `localStorage` pod kluczem `satisfaction.state.v1` (zapis w try/catch, model w §18). Historia wpisów trafia do IndexedDB (§14).
- Odświeżenie lub ponowne otwarcie aplikacji wznawia trwającą sesję albo przerwę. Jeśli czas sesji minął, gdy aplikacja była zamknięta, sesja kończy się zaraz po otwarciu. To samo dotyczy pauzy, która w tym czasie przekroczyła 60 min (§9).
- Dźwięki generowane syntezą (Web Audio API, bez plików audio). AudioContext tworzony przy pierwszym kliknięciu (start sesji, przerwa, odsłuch dźwięku), bo przeglądarki blokują dźwięk bez interakcji. Dźwięki są planowane z wyprzedzeniem (§17.2).
- Tytuł okna pokazuje stan (szczegóły przy fazach). W `idle`: „Satisfaction”.

## 4. Wygląd

- Kolory bazowe:
  - tło `#29292b`;
  - pole i panel `#313134`;
  - obramowania `#4a4a4e`;
  - tekst `#f2f2f3`;
  - tekst drugorzędny `#a1a1a7`;
  - kreski tarczy `#d6d6da`.
- Faza `break`: jaśniejsze tło `#48484b` (panel `#525256`, obramowania `#626267`).
- Faza `done`: całe tło w kolorze projektu. Tekst biały, a dla jasnych kolorów (luminancja (r·299+g·587+b·114)/1000 > 100) ciemny `#1d1d1f`. Ten „kolor na projekcie” (dalej: kolor-on) służy też do tarczy i przycisków w tej fazie.
- Zmiana tła płynna (ok. 0,6 s).
- Font systemowy (SF Pro na Macu, fallback Inter, system-ui). Duży czas w SF Pro Rounded (`ui-rounded`, fallback font systemowy). Bez fontów pobieranych z sieci.
- Paleta 8 kolorów projektów (nazwy dla dostępności): indygo `#4f46e5`, zielony `#22b35e`, pomarańczowy `#f2801f`, czerwony `#e5484d`, fioletowy `#8b5cf6`, żółty `#e3b500`, turkusowy `#12a5b5`, różowy `#e0489a`.
- Przyciski i cele kliknięcia mają min. 44 px i widoczny focus. Animacje wyłączone przy `prefers-reduced-motion`. Przy niskim oknie (≤ 640 px wysokości) mniejsze odstępy, czas ok. 44 px, przycisk główny 48 px.
- Styl komponentów (makieta D1, wersja v2 „natywny instrument”, issue #16):
  - przyciski to zaokrąglone prostokąty bez obramowań, wypełnione tonem tekstu (ok. 8% krycia), promień 10–14 px; nie pigułki;
  - przyciski z ikoną w nagłówku: 44 × 44 px, promień 10 px, wypełnienie ok. 6%;
  - kolor projektu w przycisku wyboru projektu, menu i formularzu to zaokrąglony kwadrat (promień 3 px); kropki sesji zostają okrągłe;
  - okienka (menu projektów, przypomnienia): tło `#3a3a3e`, obramowanie `#545459`, promień 12 px, cień; okienko przypomnień ma dzióbek w stronę dzwonka;
  - ikony: własne inline SVG (viewBox 24, obrys 1,6, zaokrąglone końce): dzwonek, kubek, kalendarz, ołówek, ptaszek, strzałki wyboru (góra-dół), strzałka w prawo, ostrzeżenie.

## 5. Układ ekranu timera (od góry)

1. **Nagłówek** (3 kolumny):
   - lewo: przycisk dzwonka (ustawienia przypomnień), widoczny w `idle`, `run`, `break`;
   - środek: kropki licznika sesji (klikalne, 9 px) w kapsule z tłem ok. 6%;
   - prawo:
     - przycisk z kubkiem „Zrób przerwę teraz”, widoczny tylko w `idle`;
     - obok przycisk z ikoną kalendarza (`aria-label` „Kalendarz”), widoczny we wszystkich fazach, w `done` w kolorze-on. Otwiera kalendarz (§15.1).
2. **Tytuł** (h1, ok. 28 px, półgruby).
3. **Przycisk wyboru projektu** (jak menu wyboru w macOS, promień 10 px): kolorowy znacznik, nazwa i strzałki góra-dół. Menu projektów rozwija tylko w `idle` (w innych fazach jest nieaktywny i bez strzałek). Widoczny w `idle`, `run`, `done`.
4. **Pole „Intencja”** (placeholder „Intencja”, max 80 znaków, tekst wyśrodkowany), tylko w `idle`. Treść zapamiętywana na bieżąco.
5. **Karta tarczy** (promień 20 px, tło `#2e2e31`, cienka obwódka) zajmuje resztę wysokości i zawiera punkty 5a–5c:
   - 5a. **Tarcza** (min. 210 px).
   - 5b. **Rząd czasu:** przycisk „−5”, duży czas (ok. 52 px, SF Pro Rounded, cienki, cyfry tabularyczne), przycisk „+5”. Przyciski ±5 to zaokrąglone kwadraty.
   - 5c. **Pole zakresu** (promień 10 px, przyciemnione tło): „start → koniec” albo tekst statusu. Strzałka jest ikoną. W `idle` godzina końca jest wypukłym przyciskiem.
6. **Linia błędu** (czerwonawa, `#ffb1b4`, z ikoną ostrzeżenia), znika po 3,5 s.
7. **Akcje:** główny przycisk (CTA, zaokrąglony prostokąt 54 px na całą szerokość kolumny, promień 14 px, zwykłe litery), a pod nim przyciski drugorzędne na całą szerokość, wypełnione tonem. „Przerwij bez zapisu” to sam czerwonawy tekst `#ff9a9e`, „Pomiń przerwę” sam tekst drugorzędny.

## 6. Tarcza (SVG, viewBox −110…110)

- 60 kresek minutowych od promienia 99 do: 80 (co 15 min), 86 (co 5 min), 92 (pozostałe). Grubość 2,6 dla co 5 min, 1,5 dla reszty, zaokrąglone końce.
- Koło tła o promieniu 66 w kolorze tarczy z przezroczystością 20%.
- Wycinek koła (promień 66) od godziny 12 zgodnie z ruchem wskazówek: ułamek = min(minuty, 60) / 60. Pełne koło przy 60.
- Powyżej 60 minut: dodatkowy łuk na promieniu 75 (grubość 5, zaokrąglony) pokazujący minuty ponad 60.
- Wskazówka: linia od środka do promienia 84 (grubość 4,5), pod nią poświata (grubość 13, przezroczystość 0,22), na końcu wycinka.
- Środek: koło r=15,5 białe 28% i koło r=10,5 `#ddd7d7`.
- Kolor tarczy:
  - kolor projektu w `idle` i `run`;
  - `#ececee` w przerwie;
  - `#b4b4b9` dla czasu przerwy ponad plan;
  - kolor-on w `done`.

## 7. Faza `idle` (ustawianie)

- Tytuł: „Jaki jest twój cel?”. Główny przycisk: „Rozpocznij sesję”.
- Domyślna długość: 45 min. Zakres 1–180 min.
- **Przeciąganie wskazówki** (pointer events, kursor grab/grabbing, `touch-action: none`): kąt przelicza się na minuty zaokrąglone do 1, w zakresie 1–60.
  - Bez przeskoku przez godzinę 12: jeśli poprzednio było ≥ 45, a nowa wartość ≤ 15, ustaw 60. Jeśli poprzednio ≤ 15, a nowa ≥ 45, ustaw 1.
  - Wartość 0 traktuj jako 60.
- **Klawiatura** (tarcza z focusem, role slider): strzałki góra i prawo +1 min, dół i lewo −1 min.
- **„+5”**: do najbliższej wyższej wielokrotności 5 (47 → 50, 45 → 50). **„−5”**: do najbliższej niższej wielokrotności 5, minimum 5 (47 → 45, 45 → 40).
- **Godzina końca:** pole zakresu pokazuje „teraz → koniec” (np. „10:44 → 11:29”), godzina końca jest wypukłym przyciskiem. Kliknięcie zamienia ją na pole czasu (HH:MM). Enter lub utrata focusu zatwierdza, Esc anuluje.
  - Godzina wcześniejsza niż teraz oznacza jutro.
  - Ponad 180 min od teraz: błąd „Maksymalnie 3 godziny od teraz”. Poniżej 1 min: błąd „Za mało czasu, minimum minuta”.
  - Po zatwierdzeniu długość sesji = sekundy do tej godziny, przeliczane na żywo (czas na tarczy maleje z każdą sekundą, koniec stoi w miejscu).
  - Blokada końca znika po przeciągnięciu wskazówki, użyciu ±5 lub starcie sesji. Znika też, gdy zostanie mniej niż 60 s, i wtedy wraca poprzednia długość.
- Format czasu: `mm:ss`, a od godziny `h:mm:ss`. Przy odliczaniu sekundy zaokrąglane w górę.
- **Spacja** klika główny przycisk w każdej fazie, gdy focus nie jest w polu, przycisku, tarczy ani formularzu. Działa tylko w widoku timera.

## 8. Projekty

- Maksymalnie **7** projektów. Domyślnie dwa: „Focus Doubler” (indygo) i „Kanał YouTube” (pomarańczowy).
- Menu pod przyciskiem wyboru projektu:
  - wiersz na projekt (ptaszek przy wybranym po lewej, kolorowy znacznik, nazwa, ikona ołówka do edycji); wybrany wiersz lekko podświetlony;
  - pod listą „+ Nowy projekt”, a przy 7 projektach napis „Maksymalnie 7 projektów”.
- Kliknięcie projektu wybiera go i zamyka menu. Menu zamyka się kliknięciem poza nim i klawiszem Esc.
- Formularz projektu (w tym samym menu):
  - etykieta „Nowy projekt” albo „Edytuj projekt”;
  - pole nazwy (placeholder „Nazwa projektu”, max 28 znaków);
  - 8 kolorowych pól (zaokrąglone kwadraty; wybrane ma ptaszek i obwódkę);
  - przyciski „Usuń” (tylko przy edycji i gdy jest więcej niż 1 projekt), „Anuluj”, „Zapisz”.
- Reguły formularza:
  - Kolory zajęte przez inne projekty są wyszarzone i nieklikalne, więc dwa projekty nigdy nie mają tego samego koloru.
  - Nowy projekt dostaje domyślnie pierwszy wolny kolor i po zapisaniu staje się wybranym.
  - Pusta nazwa blokuje zapis. Usunięcie wybranego projektu wybiera pierwszy z listy.
  - Usunięcie projektu nie kasuje jego wpisów w historii (§14.3).

## 9. Faza `run` (sesja skupienia)

- Start: długość = aktualna długość z `idle`. Zapisane zostają czas startu, czas końca, intencja i wybrany projekt. `pausedTotal = 0`.
- Tytuł: intencja, a gdy jest pusta, „Skupienie”. Tytuł okna: „mm:ss · nazwa projektu”.
- Tarcza: wycinek maleje razem z pozostałym czasem. Przeciąganie wyłączone.
- Pole zakresu: „start → koniec”. Podczas pauzy: „Pauza · start → przewidywany koniec” (koniec przesuwa się na żywo).
- „+5” obok czasu dodaje 5 min do sesji, a koniec przesuwa się od razu. „−5” jest niewidoczny, ale zajmuje miejsce, żeby czas został na środku.
- Główny przycisk: „Pauza” / „Wznów”. Wznowienie przesuwa koniec o długość pauzy. Długość pauzy dolicza się do `pausedTotal`.
- Pauza trwa najwyżej 60 min. Gdy pojedyncza pauza dojdzie do 60 min, sesja kończy się sama:
  - zapisuje się jako wpis `focus` z `end` = początek tej pauzy (`paused`), więc przepracowany czas się nie zmienia;
  - zapala się kropka;
  - aplikacja przechodzi od razu do `idle`, bez dzwonka i migania, intencja zostaje w polu;
  - linia błędu pokazuje „Sesja zapisana automatycznie po godzinie pauzy”.

  Dzięki temu wpis z timera nigdy nie przekracza 12 h (§14.1).
- „Zakończ wcześniej i zapisz” kończy sesję teraz i zapisuje faktycznie przepracowany czas. Dalej wszystko jak przy normalnym końcu (faza `done`).
- „Przerwij bez zapisu”: pierwsze kliknięcie zmienia napis na „Kliknij jeszcze raz, by przerwać” na 3 s. Drugie kliknięcie w tym czasie wraca do `idle` bez zapisu sesji i bez kropki.
- Gdy czas dojdzie do zera, sesja się kończy (§11).

## 10. Przypomnienia o skupieniu (dźwięk misy)

- Ustawienie pod ikoną dzwonka. Okienko zawiera:
  - etykietę „Przypomnienie o skupieniu”;
  - listę „Wyłączone / co 5 min / co 10 min / co 15 min / co 20 min / co 25 min” (domyślnie co 10 min);
  - przycisk „Odsłuchaj dźwięk misy”;
  - notkę „Gra tylko w trakcie sesji. Pomija pauzę, przerwę i ostatnie 2 minuty sesji.”.

  Okienko zamyka się kliknięciem poza nim i klawiszem Esc. Nie jest dostępne w `done`.
- Gdy przypomnienia są wyłączone, dzwonek jest przygaszony (przezroczystość 0,45). Podpowiedź: „Przypomnienie co N min” albo „Przypomnienia wyłączone”.
- Logika (tylko w `run`, nie w pauzie):
  - przepracowany czas = długość sesji − pozostały czas;
  - przy przekroczeniu każdej kolejnej wielokrotności odstępu (10, 20, 30 min…) gra dźwięk, ale tylko jeśli od tej wielokrotności minęło mniej niż 60 s (bez zaległych dzwonków po uśpieniu) i do końca sesji zostały co najmniej 2 min;
  - licznik przypomnień zeruje się przy starcie sesji;
  - **[1.1.3]** każde przypomnienie jest tylko raz: pauza tuż po dźwięku misy i wznowienie nie powtarzają ani dźwięku, ani mignięcia.
- **[1.1.3]** Mignięcie krawędzi (issue #84): razem z każdym dźwiękiem misy przy krawędziach okna dwa razy łagodnie rozjaśnia się i gaśnie poświata w kolorze bieżącego projektu. Dźwięk gra raz, mignięcia są dwa.
  - **Wygląd:** miękka, rozproszona poświata zamiast ramki, bez ostrej linii. Wychodzi ze wszystkich czterech krawędzi okna w stronę środka. Najmocniejsza jest przy samej krawędzi (w szczycie krycie ok. 0,35) i płynnie zanika do zera ok. 110 px w głąb okna. W rogach poświaty z dwóch krawędzi się łączą, więc może tam być trochę mocniejsza.
  - **Czas:** każde mignięcie trwa 2 s (ok. 1 s rozjaśniania i 1 s gaśnięcia), razem ok. 4 s.
  - **Czytelność:** poświata leży pod treścią. Może lekko zabarwić tło przy krawędzi, ale nie zmienia koloru tekstu i kontrolek, nie przesuwa układu i nie blokuje kliknięć. Numer wersji w rogu może na chwilę zblednąć.
  - **Gdzie:** na ekranie timera i w kalendarzu, bo sesja trwa także przy otwartym kalendarzu. Przejście między tymi ekranami nie powtarza ani nie ucina trwającego mignięcia.
  - **Kiedy się zaczyna:** obowiązują te same reguły co dla dźwięku, więc kto zmienia logikę przypomnień, zmienia też mignięcie. Zaczyna się najpóźniej ok. 2 s po dźwięku i tylko w widocznym oknie. Jeśli okno było wtedy ukryte, po powrocie nie ma spóźnionego mignięcia. Limit 2 s dotyczy tylko początku: rozpoczęte mignięcie trwa pełne ok. 4 s.
  - **Kiedy znika wcześniej:** od razu po pauzie i po każdym innym wyjściu z trwającej sesji (wcześniejsze zakończenie, przerwanie, koniec). Wznowienie nie pokazuje go ponownie ani nie dokańcza.
  - Nie ma go przy odsłuchu dźwięku misy ani przy dzwonku końca sesji i przerwy. Przy `prefers-reduced-motion` obowiązuje §4.
- Dźwięk misy: cztery sinusy grane razem, start z narastaniem liniowym 0,06 s do szczytu 0,16 × amplituda, potem wykładnicze wygaszanie:
  - 392 Hz, amplituda 1, wygaszanie 4,2 s;
  - 394,6 Hz, amplituda 0,7, wygaszanie 4,2 s (razem z poprzednim daje powolne falowanie);
  - 1062,3 Hz (392 × 2,71), amplituda 0,22, wygaszanie 2,6 s;
  - 2116,8 Hz (392 × 5,4), amplituda 0,06, wygaszanie 1,4 s.

## 11. Koniec sesji i faza `done`

- Na koniec sesji:
  - sesja zapisuje się jako wpis `focus` w historii (§14.2);
  - zapala się kropka;
  - gra dzwonek końcowy;
  - tło zmienia się na kolor projektu;
  - ekran trzykrotnie delikatnie miga (biała nakładka 0 → 22% → 0, 1,6 s, 3 razy).
- Dzwonek końcowy: trzy sinusy 660, 880, 1320 Hz, kolejno co 0,18 s, narastanie 0,02 s do 0,22, wygaszanie ok. 1,2 s.
- Tytuł: „Sesja zakończona”. Tarcza: pełne koło w kolorze-on, bez wskazówki.
- Zegar tyka dalej: czas = długość sesji + czas od końca (rośnie). Czas ponad plan pokazuje łuk na promieniu 75 (pełny obwód = 60 min).
- Pole zakresu: przez pierwszą minutę „Koniec o HH:MM”, potem „Plan N min · +mm:ss ponad plan”. Tytuł okna: „✓ Sesja zakończona”, potem „✓ +mm:ss ponad plan”.
- Ekran czeka bez limitu czasu, nic nie dzieje się automatycznie.
- Akcje:
  - główny przycisk: „Przerwa 5 min” (przycisk w kolorze-on z §4, tekst w kolorze projektu) przechodzi do fazy `break`;
  - „+5 min skupienia”: usuwa wpis tej sesji z historii, dolicza czas ponad plan + 5 min i wraca do `run` z końcem za 5 min od teraz. Sesja zapisze się raz, przy ostatecznym końcu, z całym czasem;
  - „Pomiń przerwę” przechodzi do `idle`.
- Czas ponad plan nie wlicza się do zapisu, jeśli użytkownik przejdzie do przerwy albo ją pominie (liczy się tylko przy „+5 min skupienia”).

## 12. Faza `break` (przerwa)

- Wejście: przez „Przerwa 5 min” albo przycisk kubka w `idle`. Zawsze 5 minut.
- Tytuł: „Przerwa”. Tło `#48484b`, tarcza `#ececee`, odliczanie w dół, pole zakresu „Przerwa do HH:MM”, tytuł okna „Przerwa mm:ss”.
- „+5 min przerwy” przedłuża przerwę o 5 min i pozwala dzwonkowi zagrać ponownie. Jeśli przerwa już trwa ponad plan, 5 min liczy się od zaokrąglonego w górę czasu, który już minął.
- Po dojściu do zera:
  - dzwonek końcowy gra raz;
  - zegar liczy dalej łączny czas przerwy w górę (5:01, 6:00…);
  - wycinek tarczy w `#b4b4b9` pokazuje czas ponad plan;
  - pole zakresu: „Plan N min · ponad plan +mm:ss”;
  - tytuł okna: „Przerwa +mm:ss”.
- Główny przycisk: „Zacznij nową sesję” (jasny, `#f0f0f2` z ciemnym tekstem) przechodzi do `idle`, intencja zostaje w polu. Przerwa zapisuje się wtedy jako wpis `break` (§14.2).

## 13. Kropki i podsumowanie dnia

- Liczba kropek = max(8, liczba sesji dzisiaj). Każda sesja to kropka w kolorze jej projektu, puste kropki mają kolor `#5a5a5f`. W `done` zapalone kropki są w kolorze-on, a puste półprzezroczyste.
- Liczą się wszystkie projekty razem.
- Kropki i podsumowanie są liczone z historii: wpisy `focus` ze startem dzisiaj (lokalna data), także dodane ręcznie. Zerują się same po północy, bo zmienia się „dziś”.
- Kliknięcie kropek pokazuje lub ukrywa linię „Dziś: K sesja/sesje/sesji · H h M min”. Czas liczony jest jak suma dnia w kalendarzu (§14.1).
- Bez przycisku „Wyzeruj”: pomyłki poprawia się w kalendarzu.
- Odmiana: 1 sesja; 2–4 sesje (poza 12–14); pozostałe sesji.

---

# Część B — Historia i kalendarz

## 14. Historia

### 14.1 Model wpisu

```ts
type EntryKind = 'focus' | 'break';

interface Entry {
  id: string;              // crypto.randomUUID()
  kind: EntryKind;
  start: number;           // ms epoch
  end: number;             // ms epoch, end > start
  pausedMs: number;        // pauses inside [start, end]; 0 for breaks and manual entries
  projectId: string | null;   // null for breaks
  projectName: string;     // snapshot, '' for breaks
  projectColor: string;    // snapshot, '' for breaks
  intent: string;          // may be empty, max 80 chars
  source: 'timer' | 'manual';
  createdAt: number;
  updatedAt: number;
}
```

- IndexedDB: baza `satisfaction`, magazyn `entries` (`keyPath: 'id'`), indeks `start`.
- **Czas pracy wpisu** = `end − start − pausedMs`. Wszystkie sumy liczone są w sekundach. Etykiety zaokrąglają do pełnych minut, minimum „1 min”.
- **Wpis na przełomie dni (lub zakresu)** liczy się do każdego dnia proporcjonalnie do części, która na niego przypada. W kalendarzu rysowany jest w obu kolumnach.
- Maksymalna długość wpisu to 12 h (walidacja przy edycji, zapas przy zapytaniach po zakresie).

### 14.2 Kiedy powstają i zmieniają się wpisy

| Zdarzenie | Efekt w historii |
|---|---|
| Sesja dochodzi do zera | nowy wpis `focus`: `start = runStart`, `end = runEnd`, `pausedMs = pausedTotal`; `doneEntryId` = jego id |
| „Zakończ wcześniej i zapisz” | jak wyżej, ale `end = teraz` |
| Sesja minęła, gdy aplikacja była zamknięta | wpis z `end = runEnd` (nie czas otwarcia) |
| Pauza dochodzi do 60 min (także przy zamkniętej aplikacji) | nowy wpis `focus`: `start = runStart`, `end = paused`, `pausedMs = pausedTotal`; faza `idle`, `doneEntryId = null` (§9) |
| „+5 min skupienia” w `done` | wpis `doneEntryId` zostaje usunięty (brak wpisu = nic nie robi). Sesja wraca do `run` z tym samym `runStart` i `pausedTotal`. Na końcu powstaje jeden wpis obejmujący całość |
| „Przerwij bez zapisu” | brak wpisu |
| „Zacznij nową sesję” (wyjście z przerwy) | nowy wpis `break`: `start = brkStart`, `end = min(teraz, brkStart + 60 min)` |
| „Pomiń przerwę” | brak wpisu |
| Czas ponad plan w `done`, bez „+5” | nie trafia do historii |

Jeśli zapis do IndexedDB się nie uda, w linii błędu pojawia się „Nie udało się zapisać sesji”. Faza zmienia się mimo to.

### 14.3 Projekt we wpisie

- Wyświetlana nazwa i kolor wpisu to **aktualna** nazwa i kolor projektu `projectId`, jeśli projekt istnieje. Zmiana nazwy lub koloru projektu zmienia więc też historię.
- Przy usunięciu projektu jego wpisy dostają w snapshotach aktualną nazwę i kolor, a dalej wyświetlają się ze snapshotu. Sumy grupują je osobno, z nazwą projektu.
- Kolor usuniętego projektu może dostać nowy projekt. Stare wpisy zachowują ten kolor (świadomy kompromis do v2, gdzie zamiast usuwania będzie archiwizacja).

### 14.4 Trwałość

- Przy pierwszym uruchomieniu aplikacja wywołuje `navigator.storage.persist()`, żeby przeglądarka nie czyściła danych.
- Kopia zapasowa: eksport i import (§16).

## 15. Kalendarz

### 15.1 Nawigacja

- Kalendarz to osobny ekran na całą szerokość okna. Otwiera go przycisk kalendarza w nagłówku timera (§5).
- Timer działa dalej w tle: tytuł okna, dźwięki i zapisy działają niezależnie od widoku.
- Pasek górny:
  - przycisk „← Timer”, a gdy trwa sesja lub przerwa, obok kropka koloru i bieżący czas (`mm:ss`);
  - przełącznik „Dzień / Tydzień / Miesiąc”;
  - „‹”, „Dziś”, „›”;
  - etykieta zakresu (np. „8–14 grudnia 2026”, „Grudzień 2026”, „poniedziałek, 8 grudnia”);
  - przycisk „+”.
- Esc zamyka panel edycji.

### 15.2 Widok dnia i tygodnia

- Oś godzin 00:00–24:00, wysokość godziny 48 px (w widoku dnia 64 px), poziome linie co godzinę.
- Tydzień to 7 kolumn pon–niedz. Nagłówek kolumny ma postać „pon 8”, dzisiejsza kolumna jest wyróżniona.
- **Linia „teraz”:** czerwona (`#e5484d`) z etykietą `HH:MM` na osi. Tylko w kolumnie dzisiejszej, odświeżana razem z timerem.
- Początkowe przewinięcie: wcześniejsza z godzin „teraz − 2 h” i „start pierwszego wpisu w zakresie”. Bez wpisów i poza dniem dzisiejszym przewinięcie do 07:00.
- **Blok sesji** (wzór: zrzut z Session):
  - tło w kolorze projektu, tekst biały albo `#1d1d1f` według reguły luminancji (§4);
  - zawartość od góry: godzina startu, intencja (pusta → „Skupienie”), nazwa projektu (przygaszona), w prawym dolnym rogu czas pracy („33 min”, „1 h 05 min”);
  - przy małej wysokości kolejne linie znikają od dołu, tekst ucinany wielokropkiem;
  - w kolumnie węższej niż 100 px czas pracy jest ukryty, żeby zmieściła się intencja;
  - minimalna wysokość 18 px, odstęp 2 px między sąsiednimi blokami.
- **Blok przerwy:** szary (`#5a5a5f`) z napisem „Przerwa” i długością (długość ukryta w kolumnie węższej niż 100 px, jak w sesji). Wysokość odpowiada rzeczywistej długości, bez minimum 18 px (najmniej 2 px, żeby blok było widać), więc przerwa nie nachodzi na następną sesję. Poniżej 18 px wysokości blok nie ma tekstu.
- Tekst ukryty w bloku (sesji lub przerwy) zostaje w jego etykiecie dla czytników ekranu.
- **Trwająca sesja:** od `runStart` do „teraz” pełny blok, od „teraz” do przewidywanego końca blok w paski (kolor projektu, przezroczystość 45%). W pauzie część „do teraz” jest pełna, a koniec przesuwa się na żywo.
- **Trwająca przerwa:** tak samo, tylko na szaro. Po przekroczeniu planu jest tylko pełna część do „teraz”.
- Kliknięcie trwającej sesji lub przerwy przenosi do widoku timera (nie da się ich edytować).
- **Podsumowanie** (panel z prawej, przy oknie < 900 px nad siatką):
  - „Razem: 18 h 40 min · 23 sesje” (tylko wpisy `focus`, odmiana jak w §13);
  - lista projektów posortowana malejąco po czasie: kropka, nazwa, czas, pasek proporcjonalny do największego;
  - na końcu szara linia „Przerwy: 2 h 10 min”;
  - bez wpisów: „Brak sesji w tym okresie”;
  - na dole panelu przyciski kopii zapasowej (§16).
- Przy oknie < 720 px kolumny tygodnia mają min. 72 px szerokości, a siatka przewija się w poziomie.

### 15.3 Widok miesiąca

- Siatka 7 × 5–6 tygodni pon–niedz. Dni spoza miesiąca są przygaszone, dzisiejszy obrysowany.
- Komórka dnia: numer dnia, suma czasu pracy („4 h 20 min”) i poziomy pasek podzielony na kolory projektów proporcjonalnie do czasu. Dzień bez sesji jest pusty.
- Kliknięcie dnia otwiera widok dnia dla tej daty.
- Podsumowanie wygląda jak w §15.2, dla całego miesiąca.

### 15.4 Panel edycji

- Okno dialogowe (`<dialog>`), wyśrodkowane. Tytuł: „Nowy wpis”, „Edytuj sesję” albo „Edytuj przerwę”.
- Pola:
  - **Rodzaj** (tylko przy nowym wpisie): „Sesja” / „Przerwa”, domyślnie Sesja;
  - **Projekt** (tylko sesja): lista aktywnych projektów (kropka + nazwa). Dla wpisu usuniętego projektu dochodzi pozycja „Nazwa (usunięty)”;
  - **Intencja** (tylko sesja): placeholder „Intencja”, max 80 znaków;
  - **Data**, **Start**, **Koniec** (`HH:MM`). Koniec wcześniejszy niż start oznacza następny dzień.
- Domyślne wartości dla „+”: data oglądanego dnia (w widoku tygodnia i miesiąca dziś). Dla dziś koniec = teraz zaokrąglone w dół do 5 min, a start = koniec − 25 min. Dla innego dnia 09:00–09:25. Projekt = aktualnie wybrany w timerze.
- Zmiana startu lub końca ustawia `pausedMs = 0`.
- Walidacja (komunikat pod polami, zapis zablokowany):
  - „Koniec musi być po starcie”;
  - „Wpis nie może kończyć się w przyszłości”;
  - „Maksymalnie 12 godzin”;
  - „Wpis nachodzi na inny (HH:MM–HH:MM)”. Nakładanie sprawdzane jest względem wszystkich wpisów oraz trwającej sesji lub przerwy. W fazie `done` zajęty jest cały zakres od `runStart` do „teraz”, bo „+5 min skupienia” odtwarza wpis od `runStart` (§14.2). Dzięki temu bloki nigdy się nie nakładają i układ nie potrzebuje kolumn.
- Przyciski:
  - „Usuń” (tylko edycja): pierwsze kliknięcie zmienia napis na „Kliknij jeszcze raz, by usunąć” na 3 s;
  - „Anuluj”;
  - „Zapisz”.

  Esc to Anuluj, Enter to Zapisz.

## 16. Kopia zapasowa (eksport i import)

- Na dole panelu podsumowania w kalendarzu są dwa przyciski tekstowe: „Eksportuj kopię” i „Importuj kopię”.
- **Eksport:** pobiera plik `satisfaction-kopia-RRRR-MM-DD.json` o treści `{ app: 'satisfaction', version: 1, exportedAt, state, entries }`, gdzie `state` to stan z §18, a `entries` to wszystkie wpisy.
- **Import:**
  1. Wybór pliku (`accept=".json"`).
  2. Walidacja: `app` i `version` oraz poprawność każdego wpisu i stanu. Błąd: „To nie jest poprawny plik kopii Satisfaction”.
  3. Dostępny tylko w `idle`. W innej fazie błąd: „Zakończ sesję lub przerwę przed importem”.
  4. Okno potwierdzenia z tekstem „Import zastąpi wszystkie obecne dane (N wpisów) kopią z DD.MM.RRRR (M wpisów).” i przyciskami „Anuluj” / „Zastąp dane”.
  5. Zastąpienie wpisów w jednej transakcji IndexedDB, potem zastąpienie stanu (z fazą wymuszoną na `idle`). Jeśli transakcja się nie uda, nic się nie zmienia, a w linii błędu pojawia się „Import nie powiódł się, dane bez zmian”.

---

# Część C — Technika

## 17. PWA

### 17.1 Instalacja i offline

- `manifest.webmanifest`: `name` i `short_name` „Satisfaction”, `display: standalone`, `background_color` i `theme_color` `#29292b`, `lang: pl`, ikony 192, 512, 512 maskable i `apple-touch-icon`.
- `sw.js` (bez bibliotek):
  - nawigacja: network-first z fallbackiem do zapisanego `index.html`;
  - zasoby z hashem z `/assets/`: cache-first;
  - nowa wersja przejmuje kontrolę przy następnym uruchomieniu.
- Po pierwszym załadowaniu aplikacja działa w pełni offline.
- Żadnych zewnętrznych zapytań: bez fontów z sieci, CDN ani analityki. Jedyny wyjątek to log sesji do Radek Lab (§24); bez sieci aplikacja działa w pełni, a log czeka w kolejce.

### 17.2 Dźwięki w tle

Chrome dławi timery w ukrytych lub zasłoniętych oknach (nawet do 1 odświeżenia na minutę). Dzwonek końca mógłby się więc spóźnić o minutę.

- **Rozwiązanie:** dzwonek końca sesji, dzwonek końca przerwy i dźwięki misy są **planowane z wyprzedzeniem** w `AudioContext` (`osc.start(ctx.currentTime + delay)`). Plan przelicza się przy starcie, wznowieniu, „+5”, pauzie, przerwaniu, wcześniejszym zakończeniu, wejściu w przerwę, „+5 min przerwy” i zmianie ustawienia przypomnień.
- Zmiana fazy i zapis wpisu dzieją się przy najbliższym odświeżeniu lub powrocie do okna. Czas we wpisie pochodzi z `runEnd`, więc dane są poprawne niezależnie od opóźnienia.
- Reguły przypomnień z §10 obowiązują nadal. Planowanie z wyprzedzeniem eliminuje zaległe dzwonki z definicji.

## 18. Stan zapisywany w `localStorage`

Klucz `satisfaction.state.v1`, zapisywany w całości po każdej zmianie.

```ts
interface AppState {
  projects: { id: string; name: string; color: string }[];  // max 7
  pid: string;                 // selected project id
  dur: number;                 // seconds, last manual duration (default 2700)
  endLock: number | null;      // locked end timestamp in idle
  phase: 'idle' | 'run' | 'done' | 'break';
  intent: string;
  runStart: number | null;
  runEnd: number | null;
  paused: number | null;       // pause start timestamp
  pausedTotal: number;         // ms, sum of finished pauses in this run   [new]
  planned: number;             // seconds
  doneAt: number | null;
  doneEntryId: string | null;  // entry written at session end           [new, replaces logIdx]
  brkStart: number | null;
  brkLen: number;              // seconds
  brkRang: boolean;
  remEvery: number;            // minutes, 0 = off (default 10)
  remN: number;
  calView: 'day' | 'week' | 'month';  // last calendar view (default 'week')   [new]
}
```

Kolejka logu sesji (§24.2) ma osobny klucz `satisfaction.sync.v1`.

Klucz ma wersję. Zmiana struktury po pierwszym codziennym użyciu wymaga migracji.

## 19. Stack

| Element | Wybór |
|---|---|
| Build | Vite 7 |
| UI | React 19 + TypeScript 5 (`strict`) |
| Stan | czysta logika w `src/domain` (funkcje `(state, action, now) → state`), React przez `useSyncExternalStore`; bez Zustanda |
| IndexedDB | `idb` (mały wrapper) |
| Style | zwykły CSS + zmienne CSS (tokeny z §4), bez frameworka |
| Daty | `Intl.DateTimeFormat('pl-PL')` + własne helpery, bez biblioteki dat |
| Testy | Vitest + `fake-indexeddb`; E2E: Playwright (`@playwright/test`, w zainstalowanym Google Chrome) |
| Lint | ESLint, flat config z szablonu Vite (`@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, `globals`); bez Prettiera. Komentarze `eslint-disable` niedozwolone |
| Log sesji | `fetch` do REST API Supabase (§24), bez `supabase-js` |

## 20. Komendy, struktura, styl kodu

```
npm run dev         # vite
npm run build       # tsc -b && vite build
npm run preview     # vite preview (test PWA i offline na buildzie)
npm test            # vitest run
npm run test:watch  # vitest
npm run typecheck   # tsc -b --noEmit
npm run lint        # eslint . --max-warnings=0
npm run test:e2e    # playwright test (na zbudowanej aplikacji, vite preview)
```

```
src/
  main.tsx, App.tsx        → wejście, przełączanie Timer / Kalendarz, rejestracja SW
  domain/                  → czysta logika bez DOM: timerMachine, reminders, projects,
                             entries (walidacja, nakładanie), aggregate (sumy), calendarLayout,
                             backup (walidacja kopii), format (mm:ss, „1 h 05 min”, odmiana)
  storage/                 → appState (localStorage), entriesDb (IndexedDB), syncQueue (kolejka logu, §24)
  sync/                    → wysyłka logu sesji do Supabase (§24)
  audio/                   → synteza misy i dzwonka, planowanie w AudioContext
  ui/timer/                → Dial, TimeRow, ProjectPill/Menu, ReminderPopover, Dots, Actions
  ui/calendar/             → CalendarScreen, TimeGrid, MonthGrid, EntryBlock, Summary, EntryDialog
  styles/                  → tokens.css, timer.css, calendar.css
public/                    → manifest.webmanifest, sw.js, ikony
e2e/                       → testy E2E (Playwright), *.spec.ts
docs/specs/                → ta specyfikacja
```

Testy leżą obok kodu jako `*.test.ts`. Czas zawsze trafia do logiki jako argument `now`, więc testy nie zależą od zegara:

```ts
export function workedSeconds(entry: Entry): number {
  return Math.max(0, (entry.end - entry.start - entry.pausedMs) / 1000);
}

export function finishRun(state: AppState, now: number): { state: AppState; entry: Entry } {
  const end = Math.min(now, state.runEnd!);
  const entry = makeFocusEntry(state, end, now);
  return { state: { ...state, phase: 'done', doneAt: end, doneEntryId: entry.id }, entry };
}
```

## 21. Testy

- **Jednostkowe (Vitest), obowiązkowe dla `src/domain`:**
  - przejścia faz i wpisy z tabeli §14.2, w tym automatyczny koniec po 60 min pauzy (także po ponownym otwarciu);
  - logika „+5” i „−5”, przeciąganie i blokada końca z §7;
  - przypomnienia z §10;
  - sumy (w tym wpisy przez północ i pauzy);
  - walidacja i nakładanie z §15.4, w tym zakres zajęty w fazie `done`;
  - układ bloków;
  - walidacja kopii z §16;
  - formaty i odmiana.
- **Integracyjne:** `entriesDb` na `fake-indexeddb` (zapis, zapytanie po zakresie, usuwanie, snapshot po usunięciu projektu, import w jednej transakcji).
- **E2E (Playwright):** główne ścieżki na zbudowanej aplikacji (`vite preview`) w Google Chrome (jak w §2; na serwerach GitHuba jest już zainstalowany), w CI przy każdym PR. Czas płynie z udawanego zegara (`page.clock`), więc test przypomnienia czy końca sesji nie czeka naprawdę. Strefa czasowa `Europe/Warsaw`, locale `pl-PL`, service worker wyłączony.
  - Każda zmiana zachowania widoczna w UI dostaje w kryteriach akceptacji issue test E2E, który ją sprawdza.
  - Dźwięku testy nie sprawdzają; zostaje w ręcznym teście wydania.
- **Ręcznie:** przy odbiorze wydania lista z §25 i kryteria z §22 w przeglądarce.

## 22. Kryteria sukcesu

1. Timer zachowuje się zgodnie z częścią A (§3–§13).
2. Zakończona sesja pojawia się w kalendarzu w ciągu 1 s, we właściwym miejscu, kolorze i z etykietami z §15.2. Przerwa pojawia się jako szary blok, najwyżej 60 min.
3. Trwająca sesja i przerwa są widoczne w kalendarzu na żywo (część pełna i paskowana).
4. Po zamknięciu i ponownym otwarciu aplikacji, także po restarcie Maca, historia jest kompletna, a trwająca sesja lub przerwa wznawia się.
5. Sumy w widoku dnia, tygodnia i miesiąca równają się sumie czasów pracy wpisów w zakresie (test jednostkowy, w tym przypadek przez północ).
6. Ręczne dodanie, edycja i usunięcie wpisu działają. Każda reguła walidacji z §15.4 blokuje zapis z właściwym komunikatem.
7. Można utworzyć maksymalnie 7 projektów. Usunięcie projektu zostawia jego wpisy w kalendarzu i sumach.
8. Eksport, wyczyszczenie danych przeglądarki i import przywracają identyczną historię i ustawienia.
9. Aplikacja instaluje się w Chrome jako osobne okno i działa po odłączeniu sieci (przeładowanie w trybie offline).
10. Sesja 1-minutowa przy oknie schowanym za innym programem na pełnym ekranie: dzwonek gra o czasie (±2 s).
11. Widok tygodnia i miesiąca przy 5000 wpisów (ok. 3 lata) otwiera się w < 200 ms.
12. `npm run typecheck`, `npm run lint` i `npm test` przechodzą.

## 23. Granice, Deferred i decyzje

**Zawsze:**
- teksty UI dokładnie jak w tej specyfikacji;
- czas liczony z timestampów;
- `npm run typecheck && npm run lint && npm test` przed commitem;
- zmiana zachowania najpierw w specyfikacji, potem w kodzie: spec PR jest zmergowany do `main`, zanim powstanie issue i zanim agent zacznie pracę. Issue odsyła do sekcji speca i jej nie zastępuje.

**Najpierw zapytaj:**
- nowa zależność spoza §19;
- zmiana modelu danych lub kluczy zapisu po pierwszym codziennym użyciu;
- odstępstwo od tekstów lub zachowań z części A;
- wszystko z listy Deferred.

**Nigdy:**
- wysyłanie danych poza urządzenie, poza logiem sesji do Radek Lab (§24);
- kasowanie historii bez wyraźnej akcji użytkownika;
- zewnętrzne zasoby w runtime (zapytania logu z §24 to nie zasoby);
- commitowanie sekretów (klucze Supabase tylko w zmiennych na Vercelu, klucz service role nigdy w aplikacji).

**Poza zakresem (Deferred):**

| Pomysł | Wersja / powód |
|---|---|
| Widok projektu: łączny czas od początku, wykres tygodni, lista sesji z intencjami | v2 |
| Archiwizacja projektów zamiast usuwania | v2 |
| Rytuał dnia: plan 5 zadań rano, podsumowanie wieczorem, przenoszenie na jutro | v2 |
| Synchronizacja sesji do Google Calendar (osobny kalendarz) | później, wymaga konta i backendu |
| Telefon i synchronizacja między urządzeniami | później |
| Przeciąganie i rozciąganie bloków, dodawanie kliknięciem w pustą godzinę | później |
| Powiadomienia systemowe na koniec sesji | później, dźwięk wystarcza w MVP |
| Pokazywanie pauz jako przerw w bloku sesji | później, w MVP blok obejmuje pauzy |
| Wersja natywna na Maca | daleka przyszłość |

**Rozstrzygnięte decyzje (2026-12-08):**

| # | Pytanie | Decyzja |
|---|---|---|
| Q1 | „Wyzeruj” w podsumowaniu dnia | Usunięty. Pomyłki poprawia się w kalendarzu (§13) |
| Q2 | Zapomniana, bardzo długa przerwa | Zapis najwyżej 60 min, dłuższą można poprawić w edycji (§14.2) |
| Q3 | Główna przeglądarka | Chrome na macOS (§2) |
| Q4 | Kopia zapasowa | Eksport i import JSON w MVP (§16) |
| Q5 | Pauza przez noc dawała wpis dłuższy niż 12 h | Pauza najwyżej 60 min, potem sesja zapisuje się sama z końcem w chwili pauzy i wraca do `idle` (§9, §14.2) |
| Q6 | Ręczny wpis w fazie `done` mógł nachodzić na sesję po „+5 min skupienia” | W `done` zakres od `runStart` do „teraz” jest zajęty przy walidacji (§15.4) |
| Q7 | Wygląd timera: kopia artefaktu „Pomodoro Focus” czy własny styl (2026-12-10) | Wersja v2 „natywny instrument” z makiety D1 (#16): karta tarczy, przyciski-prostokąty, przycisk wyboru projektu, czas w SF Rounded, indygo `#4f46e5` zamiast `#3a6ee8` (§4, §5, §8) |
| Q8 | Czytelność bloków kalendarza z makiety D3 (2026-12-20) | Wariant A (#29). Przerwy w rzeczywistej wysokości, bez minimum 18 px. Próg luminancji dla ciemnego tekstu 100 zamiast 165, także w timerze. Czas pracy ukryty w kolumnach węższych niż 100 px (§4, §15.2) |
| Q9 | Wspólny log sesji z innymi aplikacjami (2026-12-21) | Sesje i przerwy z timera dopisują się do `focus_sessions` w Radek Lab kluczem publicznym z prawem tylko do dopisywania, z lokalną kolejką na brak sieci. Pauzy odjęte od `ended_at`. Edycje kalendarza i notatki poza zakresem (§24) |

---

## 24. Log sesji do Radek Lab

Satisfaction dopisuje każdą sesję i przerwę z timera do wspólnej tabeli `public.focus_sessions` w projekcie Supabase **Radek Lab**, zgodnie z dokumentem „Standard logowania sesji skupienia” (dalej: standard). Kanoniczna, aktualna wersja standardu, rejestr aplikacji, historia zmian i migracje bazy są w repozytorium [`rrradek/radek-lab-database`](https://github.com/rrradek/radek-lab-database) (plik `focus-sessions-standard.md`, w chwili pisania wersja 1.1). Przy rozbieżności w sprawach bazy wygrywa standard, a w sprawach zachowania Satisfaction ta sekcja. Dzięki temu łączny czas skupienia można liczyć razem z innymi aplikacjami. To aplikacja na własny użytek: bez kont i logowania. Historia w IndexedDB (§14) zostaje źródłem prawdy dla kalendarza, a log jest jej kopią do wspólnych raportów.

### 24.1 Droga zapisu

- Ścieżka 7.2 A standardu: aplikacja pisze bezpośrednio do REST API Supabase (`fetch`, bez `supabase-js`) **kluczem publicznym** (publishable / anon).
- W bazie klucz publiczny ma wyłącznie prawo **dopisywania** wierszy do `focus_sessions` (polityka RLS „anon can insert sessions”). Nie może czytać, zmieniać ani kasować. Klucza service role nigdy nie ma w aplikacji.
- Adres i klucz pochodzą ze zmiennych builda `VITE_SUPABASE_URL` i `VITE_SUPABASE_ANON_KEY` (ustawione na Vercelu, nie w repo; wzór w `.env.example`). Gdy którejś brakuje, log jest wyłączony, nic nie trafia do kolejki i aplikacja nie wysyła żadnych zapytań.
- Rejestr standardu: `app = 'satisfaction-web'`, prefiks `client_id` `sf-`.

### 24.2 Kolejka i ponawianie

- Rekord do wysłania trafia najpierw do kolejki w `localStorage` pod kluczem `satisfaction.sync.v1` (lista rekordów i czas ostatniego udanego zapisu).
- Wysyłka po kolei, najstarszy pierwszy. Po udanym zapisie rekord znika z kolejki. Przy błędzie (brak sieci, błąd HTTP) zostaje i jest ponawiany: przy starcie aplikacji, po każdym nowym rekordzie i co 60 s, gdy aplikacja jest otwarta.
- Zapis jest idempotentny: zwykły `POST /rest/v1/focus_sessions` z nagłówkiem `Prefer: return=minimal`, bez `on_conflict` (wymagałby prawa do odczytu tabeli, którego klucz publiczny nie ma). Odpowiedź 201 oznacza zapis. Odpowiedź 409 (duplikat `client_id`) oznacza, że wiersz już jest w bazie, więc też usuwa rekord z kolejki. Każdy inny błąd zostawia rekord w kolejce.
- Service worker nie przechwytuje ani nie zapisuje w cache zapytań do Supabase.

### 24.3 Wpis → wiersz

| Kolumna | Wartość |
|---|---|
| `client_id` | `'sf-' + entry.id` |
| `app` | `'satisfaction-web'` |
| `app_version` | wersja z `package.json`, np. `1.1.2` |
| `device` | `'mac'` |
| `task` | sesja: `intent`, a gdy pusty, nazwa projektu; przerwa: `'Przerwa'` |
| `tags` | sesja: `{<nazwa projektu>}`; przerwa: `{}` |
| `kind` | `entry.kind` |
| `started_at` | `entry.start` jako ISO 8601 UTC |
| `ended_at` | `entry.end − entry.pausedMs` jako ISO 8601 UTC, żeby `duration_s` w bazie równał się czasowi pracy z §14.1. Wiersz kończy się więc wcześniej niż wpis o długość pauz (najwyżej 60 min) |
| `planned_s` | sesja: planowana długość w sekundach; przerwa: długość przerwy z „+5 min przerwy”; `null`, gdy nieznana |
| `note` | nie wysyłamy (patrz 24.5) |
| `id`, `duration_s`, `created_at` | nie wysyłamy |

### 24.4 Kiedy powstaje wiersz

Wiersz powstaje tylko dla wpisów z timera (`source: 'timer'`), gdy wpis jest już ostateczny:

| Zdarzenie (§14.2) | `outcome` |
|---|---|
| Sesja doszła do zera (także przy zamkniętej aplikacji), a faza opuszcza `done` inaczej niż przez „+5 min skupienia” | `continued` |
| „Zakończ wcześniej i zapisz”, a faza opuszcza `done` inaczej niż przez „+5 min skupienia” | `stopped` |
| Pauza doszła do 60 min | `interrupted` |
| „Zacznij nową sesję” (wpis przerwy) | `continued` |
| „+5 min skupienia” w `done` | nic; wiersz powstanie dla końcowego, dłuższego wpisu |
| „Przerwij bez zapisu”, „Pomiń przerwę” | nic |
| Wpis krótszy niż 30 s czasu pracy | nic |

### 24.5 Poza zakresem

- Ręczne wpisy, edycje i usunięcia w kalendarzu nie trafiają do logu (standard pozwala tylko dopisywać). Kalendarz i log mogą się po nich różnić.
- Notatka „Co udało się zrobić?” (standard §6).
- Przeniesienie historii sprzed włączenia logu (możliwy jednorazowy import przez konektor, `app = 'manual-import'`).
- Odczyt danych z Supabase w aplikacji.

### 24.6 Stan zapisu w interfejsie

Pod przyciskami kopii zapasowej w podsumowaniu kalendarza, małym, przygaszonym tekstem:

- kolejka pusta: „Sesje zapisują się w Radek Lab · ostatni zapis {HH:MM}” (godzina ostatniego udanego zapisu; bez „ · ostatni zapis …”, dopóki żadnego nie było);
- kolejka niepusta: „Do zapisania: {n}”.

Gdy log jest wyłączony (24.1), linii nie ma.

---

## 25. Wydania

Co wchodzi do którego wydania. Szczegóły każdej zmiany są w sekcji, której dotyczy (ze znacznikiem wersji, np. **[1.2]**). Po wydaniu opis zmian trafia też do `CHANGELOG.md`.

- Numer wydania zatwierdza Radek, zanim powstanie pierwsza zmiana w specu dla tego wydania.
- Każdy punkt to jedna zmiana: nowa funkcja, poprawka albo doprecyzowanie, z sekcją (§N) i z issue, gdy już jest.
- Punkt dopisujemy w tym samym spec PR, który opisuje zmianę.

### 1.1.3 (w przygotowaniu)

Poprawki i doprecyzowania:
- Mignięcie przy przypomnieniu o skupieniu to miękka poświata zamiast cienkiej ramki, dwa razy wolniejsza: 2 × 2 s (§10).
- Mignięcie znika od razu po pauzie i po każdym wyjściu z trwającej sesji (§10).
- Po powrocie do ukrytego okna nie ma spóźnionego mignięcia (§10).
- Szybka pauza i wznowienie tuż po dźwięku misy nie powtarzają dźwięku ani mignięcia (§10).
- Mignięcie działa też przy otwartym kalendarzu, a przejście między timerem i kalendarzem go nie powtarza ani nie ucina (§10).

### 1.2 (w przygotowaniu)

Nowe funkcje:
- jeszcze nic.

Poprawki i doprecyzowania:
- jeszcze nic.

### Wydane

| Wersja | Data | Zawartość |
|---|---|---|
| 1.1.2 | 2026-12-21 | Mignięcie krawędzi okna w kolorze projektu razem z dźwiękiem misy (§10, #84) |
| 1.1 | 2026-12-21 | Log sesji do Radek Lab (§24, #74), numer wersji w lewym dolnym rogu, `CHANGELOG.md` (#78) |
| 1.0 | 2026-12-20 | Pierwsza wersja: timer z sesjami, przerwami i przypomnieniami, projekty, historia w IndexedDB, kalendarz (dzień, tydzień, miesiąc) z edycją wpisów, kopia zapasowa, PWA offline |
