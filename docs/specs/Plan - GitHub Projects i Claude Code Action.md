# Plan: kanban dla agentów AI na GitHub Projects + Claude Code Action

Status: koncepcja / eksperyment
Cel: sprawdzić na małym projekcie (prosta apka PWA), czy da się prowadzić kodowanie agentami AI w półautonomicznej pętli **kod → code review → poprawki**, sterowanej z wizualnego kanbana. Agenci pracują w chmurze GitHuba (o dowolnej porze, także w nocy), a ja jestem product ownerem: przygotowuję specyfikację i zadania, zlecam je przesunięciem karty i zatwierdzam wyniki.

---

## 1. Założenia

1. **Specyfikacja i zadania powstają przed startem**, skillami Addy'ego Osmaniego (`addyosmani/agent-skills`): `/spec` tworzy specyfikację, `/plan` rozbija ją na małe zadania z kryteriami akceptacji i kolejnością zależności (konwencja skilla: `tasks/plan.md` i `tasks/todo.md`).
2. **Tablica = GitHub Projects** (widok Board). Karty to issues z repozytorium projektu.
3. **Agenci = Claude Code GitHub Action** (`anthropics/claude-code-action@v1`). Działają na runnerach GitHuba, więc Mac może być wyłączony.
4. **Uwierzytelnianie = moja subskrypcja Claude** (sekret `CLAUDE_CODE_OAUTH_TOKEN`, komenda `claude setup-token`).
5. **Repo publiczne** na czas eksperymentu (darmowe minuty GitHub Actions).
6. **Całe zaplecze ustawiamy raz, w etapie 0.** Potem tylko puszczam paczki zadań (np. 3-5 rano albo wieczorem) i poprawiam proces po każdej paczce.
7. **Człowiek zostaje w pętli przy merge'u.** Agenci nigdy sami nie mergują do `main`.
8. **Każda pętla ma limit rund** (domyślnie 3). Po wyczerpaniu limitu zadanie trafia do mnie.
9. **Wyłącznik awaryjny:** zmienne repozytorium pozwalają w każdej chwili zatrzymać agentów albo samą pętlę poprawek, bez usuwania workflowów.

---

## 2. Kolumny tablicy (pole Status)

| # | Kolumna | Kto tu "mieszka" | Znaczenie |
|---|---|---|---|
| 0 | **Backlog** | ja | Zadania zaimportowane ze specyfikacji i luźne pomysły. Agenci tego nie ruszają. |
| 1 | **Todo** | ja → agent | Zadanie gotowe dla agenta. Przeniesienie karty tutaj = zlecenie pracy. |
| 2 | **Agent working** | agent-programista | Agent koduje albo wprowadza poprawki po review. |
| 3 | **Code review** | agent-recenzent | Jest PR, recenzent go sprawdza. |
| 4 | **Needs you** | ja | PR czysty i czeka na mój merge **albo** pętla się zablokowała (limit rund, błąd, limit subskrypcji). |
| 5 | **Done** | automat | PR zmergowany / issue zamknięte. |

---

## 3. Issue, PR i specyfikacja: co jest czym

| Rodzaj | Gdzie żyje | Kto tworzy | Zasada |
|---|---|---|---|
| **Specyfikacja i plan** | pliki w repo (spec + `tasks/plan.md`, `tasks/todo.md`) | ja (z Klodem, skillami Addy'ego) | Źródło prawdy. Trafia do `main` w etapie 0. Zmiany specyfikacji tylko przez **osobny PR z etykietą `spec`**, robiony przeze mnie. Agenci jej nie zmieniają. |
| **Zadanie** | **issue** | import z `tasks/todo.md` | Jedno zadanie z planu = jedno issue. W treści: cel, kryteria akceptacji, link do sekcji specyfikacji, zależności (`Depends on #N`). |
| **Kod** | **pull request** | agent-programista | Jedno issue = jeden PR z kodem, z `Closes #N` w opisie. Nigdy kilka zadań w jednym PR i nigdy kod razem ze zmianą specyfikacji. |
| **Review** | komentarze w PR | agent-recenzent | Recenzent sprawdza PR względem kryteriów akceptacji z issue i specyfikacji, nie tylko "czy kod jest ładny". |

Dzięki temu na tablicy widzę zadania (issues), a w każdym PR widzę dokładnie, którego zadania dotyczy.

---

## 4. Przepływ (pętla)

```
Backlog ──(ja przesuwam)──► Todo
Todo ──(dyspozytor, jeśli zależności są Done)──► Agent working
Agent working ──(agent otwiera PR "Closes #N")──► Code review
Code review ──(brak blokerów)──► Needs you ──(ja mergeuję)──► Done
Code review ──(blokery, runda < 3)──► Agent working ──(push poprawek)──► Code review
Code review ──(blokery, runda = 3)──► Needs you (etykieta needs-human)
```

### Elementy techniczne

| Element | Plik / mechanizm | Co robi |
|---|---|---|
| Dyspozytor | `.github/workflows/dispatcher.yml` (cron co 15 min + ręczne uruchomienie) | Sprawdza karty w **Todo**. Jeśli wszystkie zależności (`Depends on #N`) są zamknięte, dodaje etykietę `agent:build`. Pilnuje limitu równoległych zadań. Ponawia karty z `agent:failed` (max 2 razy). |
| Agent-programista | `.github/workflows/claude-build.yml` (zdarzenie `issues: labeled`) | Implementuje issue na nowej gałęzi, otwiera PR z `Closes #N`, przestawia kartę na **Agent working**, potem **Code review**. Model wg etykiety `model:*`. |
| Agent-recenzent | `.github/workflows/claude-review.yml` (zdarzenie `pull_request`: opened, synchronize) | Review względem issue i specyfikacji. Kończy linią `VERDICT: CLEAN` lub `VERDICT: BLOCKERS`. Decyduje: czysto → **Needs you**; blokery → komentarz `@claude` z listą poprawek, `round-N`, **Agent working**; limit → `needs-human`, **Needs you**. |
| Agent-poprawiacz | `.github/workflows/claude.yml` (komentarze z `@claude`) | Wprowadza poprawki w tej samej gałęzi PR. Push uruchamia ponownie review. |
| Automaty GitHub Projects | wbudowane workflows projektu | Nowa karta → **Backlog**. PR zmergowany / issue zamknięte → **Done**. |
| Zasady dla agentów | `CLAUDE.md` w repo | Styl kodu, nazwy gałęzi, format PR, odwołania do specyfikacji, zakazy (nie merguj, nie ruszaj workflowów ani specyfikacji). |
| Wyłączniki | zmienne repo: `AGENTS_ENABLED`, `FIX_LOOP_ENABLED`, `MAX_ROUNDS`, `MAX_PARALLEL` | Sterowanie bez edycji plików. |

### Modele

**Domyślnie wg roli:**

| Rola | Model |
|---|---|
| Dyspozytor | brak (skrypt `gh`) |
| Agent-programista | wg etykiety karty, bez etykiety **Sonnet** |
| Agent-recenzent | **Opus** (zawsze) |
| Agent-poprawiacz | ten sam model co programista dla tej karty |

**Etykiety na karcie (nadaję ja):**
- `model:haiku` – drobiazgi: tekst, CSS, README, manifest
- `model:sonnet` – typowe funkcje (domyślnie, gdy brak etykiety)
- `model:opus` – rzeczy trudne: architektura, service worker i cache, trudny błąd

W workflowach używamy aliasów (`haiku`, `sonnet`, `opus`), żeby konfiguracja nie starzała się przy premierach nowych modeli.

### Etykiety (pełna lista)

- `agent:build` – zlecenie implementacji (nadaje dyspozytor)
- `model:haiku`, `model:sonnet`, `model:opus` – wybór modelu dla programisty
- `round-1`, `round-2`, `round-3` – licznik rund review na PR
- `needs-human` – pętla zatrzymana, potrzebna moja decyzja
- `agent:failed` – agent się wysypał (np. limit subskrypcji), do ponowienia
- `spec` – PR zmieniający specyfikację (tylko mój)
- `model:suggested-*` – (etap 4) propozycja modelu od automatycznej oceny

---

## 5. Ważne zastrzeżenia (do sprawdzenia w praktyce)

1. **Pętla agent → agent jest domyślnie zablokowana.** Akcja odrzuca uruchomienia wywołane przez bota, chyba że dodamy go do `allowed_bots`. Włączamy to świadomie i zawsze razem z limitem rund.
2. **Zmiana statusu w GitHub Projects prawdopodobnie nie uruchamia bezpośrednio GitHub Actions** (projekty na koncie osobistym). Dlatego jest dyspozytor na cronie.
3. **Przestawianie kart wymaga tokena z uprawnieniem `project`** (domyślny `GITHUB_TOKEN` go nie ma). Osobny sekret `PROJECT_TOKEN`.
4. **Limity subskrypcji.** Dokumentacja nie opisuje, co się dzieje po ich wyczerpaniu. Zakładam błąd uruchomienia → `agent:failed` → ponowienie przez dyspozytora.
5. **Zależności między zadaniami.** Plan Addy'ego ma kolejność zależności. Zadanie zależne startuje dopiero, gdy poprzednie jest zmergowane, inaczej agenci będą budować na kodzie, którego jeszcze nie ma w `main`.
6. **Konflikty przy równoległej pracy.** Na start `MAX_PARALLEL=2`. Zwiększamy, jeśli konfliktów nie ma.
7. **Cron w GitHub Actions bywa opóźniony** o kilka-kilkanaście minut.
8. **Koszty:** Opus szybciej zużywa limit subskrypcji. Ustawiamy `--max-turns`, `timeout-minutes` i `concurrency`.

---

## 6. Plan etapami

### Etap 0: Pełne przygotowanie (jednorazowo, 1-2 sesje)

**Przed etapem 0 (osobno, w Claude Code):**
- [ ] Wybór małej apki PWA na test.
- [ ] `/spec` → specyfikacja. Przeglądam i akceptuję.
- [ ] `/plan` → `tasks/plan.md` i `tasks/todo.md`. Przeglądam i akceptuję.

**Etap 0 (prompt startowy):**
- [ ] Publiczne repo, Claude GitHub App, sekrety `CLAUDE_CODE_OAUTH_TOKEN` i `PROJECT_TOKEN`.
- [ ] GitHub Project: widok Board, kolumny Backlog → Done, wbudowane automaty.
- [ ] Etykiety i zmienne repo (wyłączniki).
- [ ] `CLAUDE.md` z zasadami (w tym sekcja 3 tego planu).
- [ ] Specyfikacja i plan w `main`.
- [ ] Szkielet apki PWA w `main`.
- [ ] Wszystkie workflowy: dyspozytor, programista, recenzent, poprawiacz (z limitem rund i modelami).
- [ ] Import zadań z `tasks/todo.md` jako issues do kolumny **Backlog** (z zależnościami i proponowaną etykietą `model:*` do mojej akceptacji).
- [ ] Test na sucho na jednym sztucznym issue (np. "zmień tekst w stopce").

**Punkt kontrolny:** sztuczne issue przechodzi całą drogę Todo → PR → review → Needs you, a po moim merge'u ląduje w Done.

### Etap 1: Pierwsze prawdziwe zadanie

- [ ] Przesuwam 1 zadanie (bez zależności) do Todo.
- [ ] Obserwuję całą pętlę, łącznie z ewentualną rundą poprawek.

**Punkt kontrolny:** zadanie dotarło do Needs you bez mojej pomocy po drodze.
**Decyzja:** czy coś w `CLAUDE.md`, opisach issues lub prompcie recenzenta trzeba poprawić przed paczką?

### Etap 2: Pierwsza paczka (3-5 zadań, o dowolnej porze)

- [ ] Przesuwam 3-5 zadań do Todo (mogą być zależne, dyspozytor pilnuje kolejności).
- [ ] Wracam po kilku godzinach i robię krótką retrospektywę:
  - Ile kart dotarło do Needs you bez mojej interwencji?
  - Ile rund review średnio? Czy uwagi recenzenta były trafne?
  - Czy coś utknęło w Agent working? Dlaczego?
  - Czy model z etykiety pasował do trudności?
  - Czy były konflikty między PR-ami?

**Decyzja:** co poprawić w procesie przed kolejną paczką.

### Etap 3: Kolejne paczki i szlifowanie procesu (cykl)

- [ ] Paczka → retrospektywa → poprawki (`CLAUDE.md`, prompty, `MAX_PARALLEL`, `MAX_ROUNDS`) → kolejna paczka.
- [ ] Prowadzę krótki dziennik w `docs/agent-log.md`: data, karty, wynik, co poprawiłem.

**Punkt kontrolny:** dwie paczki z rzędu przechodzą bez zmian w procesie.
**Decyzja:** przenoszę ten układ na prawdziwy projekt (np. Focus Doubler) / zostaję przy eksperymencie / próbuję Linear albo Cezara.

### Etap 4 (opcjonalny): Automatyczna ocena trudności

Pytanie: czy model potrafi ocenić trudność zadania tak dobrze jak ja?

- [ ] **Tryb cienia:** przy przeniesieniu karty do Todo oceniacz dodaje komentarz z proponowanym modelem i uzasadnieniem (etykieta `model:suggested-*`), ale **decyduje nadal moja etykieta**.
- [ ] Po 10-15 kartach porównuję: jak często propozycja zgadzała się ze mną i jak często ja się myliłem (np. Sonnet nie dał rady, a karta była oznaczona jako prosta).
- [ ] Oceniacz: zaczynamy od Haiku. Jeśli trafność będzie słaba, przechodzimy na Sonneta. Koszt oceny to ułamek kosztu samej implementacji, więc nie musi to być najtańszy model.

**Decyzja:** zostawiam ręczne etykiety / automat proponuje, a ja zatwierdzam / automat decyduje sam.

---

## 7. Jak powinny wyglądać zadania (issues)

Zadania z `/plan` mają już kryteria akceptacji i kolejność. Przy imporcie do issues każde powinno zawierać:
- **Cel** w jednym zdaniu.
- **Kryteria akceptacji** jako checklistę.
- **Link do sekcji specyfikacji**, której dotyczy.
- **Zależności:** `Depends on #N` (albo "brak").
- **Poza zakresem:** czego nie robić.
- **Proponowany model** (do mojej akceptacji).

Zasada kciuka: jedna karta to coś, co doświadczony programista zrobiłby w 1-2 godziny. Większe zadania dzielimy przed przeniesieniem do Todo.
