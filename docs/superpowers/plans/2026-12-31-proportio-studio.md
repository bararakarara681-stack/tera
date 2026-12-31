# Proportio Studio • plan implementacji i uruchomienia

> **Dla agentów** — podczas implementacji użyj `superpowers:executing-plans` lub `superpowers:subagent-driven-development`. Realizuj zadania po kolei i zaznaczaj sprawdzone kroki.

**Cel** — doprowadzić zapytanie od alertu do zweryfikowanej odpowiedzi z właściwą wyceną, materiałami, nadzorem operatora i dowodem wyniku.

**Architektura** — w jednym repozytorium działają panel Next.js i worker Node.js. Oba korzystają z jednego modelu danych. Efekty zewnętrzne są oddzielone od decyzji biznesowych, aby te same scenariusze dało się wykonać na atrapach i w kontrolowanej integracji.

**Technologie** — TypeScript, Next.js App Router, Auth.js, Zod, PostgreSQL 16 z pgvector, Redis 7, BullMQ, discord.js, sharp i Camofox v1.20.0. Proponowane uzupełnienia to Node.js 24 LTS, npm z plikiem blokady, Drizzle z migracjami SQL, Vitest i Playwright. Sprawdź zgodność wersji w zadaniu 01.

**Podstawa** — [wymagania v1.0](../../README.md), [decyzje ADR](../../adr/README.md) i [kryteria odbioru](../../odbior.md). Nazwy nowych funkcji, narzędzia uzupełniające, mechanizm wersjonowania, metryki robocze i rozkład prac są propozycją realizacji. Zaznaczenie oznacza sprawdzoną realizację.

## Zasady wspólne

- Dane testowe są syntetyczne. CI nie potrzebuje produkcyjnych kluczy, danych klientów ani aktywnych kont. Do modelu wysyłaj tylko dane dopuszczone przez [kontrakt oferty](../../oferta.md).
- Wymagaj jawności powiązań, zgody na wykorzystanie materiałów i weryfikacji zasad kanału. Przy braku uprawnień pozostaw zatwierdzony materiał do ręcznej obsługi. Nie oznaczaj takiej integracji jako działającej.
- Odróżniaj tryb testowy od `SEMI_AUTO`. Produkcyjne efekty pozostają zablokowane do odrębnej autoryzacji. Kontrola operatora, finansów i wyłącznika obowiązuje również po ponowieniu.
- Zapisuj czas w UTC. Reguły użytkowe i limity dzienne obliczaj w `Europe/Warsaw`. Konfigurację sprawdzaj przy starcie każdego procesu.
- Zmiany schematu wdrażaj przed kodem zależnym od nowych pól. Usunięcia odłóż do chwili, gdy poprzednia wersja nie jest już potrzebna do wycofania wdrożenia.

## Najważniejsze ryzyka do sprawdzenia

| Sytuacja | Wymagana odpowiedź | Zadanie |
| --- | --- | --- |
| Ten sam post dociera dwoma adresami jednocześnie | Jeden lead, jedna analiza | 03–04 |
| Koszt wpisano w opisie lub ręcznej poprawce | Żadna kopia nie trafia do generatora ani wysyłki | 05 |
| Operator zatwierdza szkic po zmianie ceny lub zdjęcia | Konflikt wersji i ponowny podgląd | 07 |
| Worker kończy pracę po kliknięciu, przed zapisem wyniku | Sprawdzenie efektu przed kolejną próbą | 08–09 |
| Zmiana czasu oraz blokada jednego konta podczas pracy kolejki | Zachowane okno lokalne, brak blokady innych kont | 10 |

## Organizacja pracy

**Pierwszy użyteczny wynik to zadanie 04.** Operator może już odbierać i porządkować zapytania. Po 07 może dodatkowo przygotowywać materiały i wykonywać próbne akceptacje. Produkcyjna publikacja wymaga oddzielnego odbioru integracji i zabezpieczeń.

| Pakiet | Zależności | Kto odbiera wynik |
| --- | --- | --- |
| Fundament i przyjęcie leada (01–04) | Po 01 można równolegle opracować bazę i parser. 04 łączy oba. | Inżynier prowadzący i operator |
| Oferta i panel (05–07) | 05 i indeksację z 06 można rozwijać osobno. Dopasowanie i panel wymagają wspólnego kontraktu. | Operator i osoba odpowiedzialna za bezpieczeństwo |
| Kolejka i konto firmowe (08–09) | 07 poprzedza wykonanie. Zgodność OpenAPI można sprawdzić wcześniej w izolacji. | Administrator integracji i tester |
| Konta współpracowników (10) | Wymaga wiarygodnego wyniku 09 oraz zgody na konkretny kanał i rodzaj aktywności. | Administrator i właściciel biznesowy |
| Optymalizacja, wydanie i pilotaż (11–13) | Pomiary zbieraj od 04. Uruchomienie produkcyjne wymaga odbioru wcześniejszych etapów w zadeklarowanym zakresie. | Właściciel biznesowy i osoba utrzymująca system |

Przy zakładaniu zadań prowadź każdy punkt numerowany jako osobne [zgłoszenie](../../agents/issue-tracker.md) z warunkiem odbioru, testem i zależnościami. W ścieżkach poniżej opisano pliki do utworzenia lub rozbudowy. Polecenia są docelowym kontraktem narzędzi po inicjalizacji. Aktualny zakres i polecenia opisuje [instrukcja uruchomienia](../../../README.md).

**Środowiska i dostęp**

| Środowisko | Dane i połączenia | Kiedy dopuścić następny krok |
| --- | --- | --- |
| Lokalne i CI | Osobne bazy testowe, stały zegar, syntetyczny Discord, atrapy modeli i portalu | Przechodzą testy deterministyczne oraz migracja pustej bazy. |
| Integracyjne | Wydzielony kanał Discord, zatwierdzone zdjęcia, ograniczony budżet modeli i lokalna strona testowa | Potwierdzono nazwy pól, wymiary wektorów, autoryzację i błędy zależności. |
| Przedprodukcyjne | Wersjonowane obrazy, osobne sekrety, kontrolowane konta i miejsce testowe | Sprawdzono efekty, uprawnienia, alarmy i powrót do poprzedniego wydania. |
| Produkcyjne | Dostęp według roli, aktywne limity, nadzór operatora | Kryteria pilotażu i decyzja administratora warunkują rozszerzenie automatyzacji. |

**Cykl dla każdego zadania** — najpierw dopisz test wskazanego zachowania, uruchom go i sprawdź przyczynę porażki. Wprowadź minimalną zmianę, powtórz test i zrefaktoryzuj po uzyskaniu poprawnego wyniku. Na końcu uruchom `npm run check`, przejrzyj różnice oraz wykonaj osobny commit z numerem zadania. Dołącz wyniki i ograniczenia do przeglądu. Przy odbiorze integracji podaj, które zależności zastąpiły atrapy.

---

## Etap 1. Od alertu do chronionego panelu

### 01. Powtarzalne środowisko

- [x] W `package.json`, `package-lock.json`, `tsconfig.json` i `.nvmrc` przypnij zgodny zestaw wersji. Zdefiniuj `dev:web`, `dev:worker`, `db:migrate`, `test`, `test:integration`, `test:e2e`, `build` i `check`. Ostatnie polecenie obejmuje lint, typy, testy jednostkowe i kompilację obu procesów.
- [x] W `tests/env.test.ts` sprawdź, że brak wymaganego `DATABASE_URL` kończy start z nazwą pola, a błąd nie ujawnia wartości. Dodaj `loadEnv(processName: 'web' | 'worker'): AppEnv` w `shared/env.ts`. Klucze niewłączonych integracji nie są konieczne do lokalnych testów.
- [x] Dodaj `.env.example` z samymi nazwami i bezpiecznymi ustawieniami, `.gitignore`, `Dockerfile` z celami `web` i `worker` oraz `docker-compose.yml` według [konfiguracji](../../utrzymanie.md). Oddziel bazę od profilu aplikacji. Profile modeli i przeglądarek należą do kolejnych etapów. Domyślna konfiguracja lokalna nie może publikować.
- [x] W `.github/workflows/ci.yml` wykonaj `npm ci`, `npm run check` i test kompilacji obrazów. Sprawdź `docker compose config --quiet` oraz `docker compose up -d --wait postgres redis` z testowymi ustawieniami. Oba kontenery mają osiągnąć gotowość na pustych wolumenach.

### 02. Dane, sesje i role

- [x] W `tests/integration/access.test.ts` sprawdź `expect(anonymous.status).toBe(401)` dla chronionej listy i `expect(operatorWriteSettings.status).toBe(403)` dla ustawień.
- [x] Zdefiniuj `shared/db/schema.ts` i `drizzle/0001_core.sql` według [modelu danych](../../architektura.md). Włącz rozszerzenia, klucze, indeksy i ustawienia startowe. Sprawdź ponowne `npm run db:migrate` bez dublowania konfiguracji.
- [x] W `src/auth.ts` wprowadź `requireRole(allowed: UserRole[]): Promise<PanelUser>`, obsłuż nieaktywne konta i logowanie. Dodaj `scripts/create-admin.ts` z bezpiecznym pobraniem hasła bez zapisu w historii poleceń.
- [x] Zbuduj `src/app/api/health/route.ts` i sygnał życia w `worker/index.ts`. W `npm run test:integration -- access` sprawdź też poprawny odczyt przez aktywnego operatora oraz wykrycie zatrzymanego workera.

### 03. Parser Discorda

- [x] W `tests/discord-parser.test.ts` wczytaj [oba przypadki JSON](../../przyklady/discord.json). Dla każdego sprawdź `expect(parseAlert(message)).toMatchObject({kind: 'lead', value: expected})`. Dodaj brak URL, letnią datę, różne odstępy w kwotach oraz dwukropek we właściwym tytule.
- [x] W `shared/types/discord-lead.ts` zdefiniuj `AlertMessage`, `DiscordLeadPayload` oraz `ParseResult` z wariantami `lead`, `ignored` i `invalid`. W `worker/discord/parser.ts` zaimplementuj `parseAlert(message: AlertMessage): ParseResult` według [reguł parsera](../../discord.md). Filtrowanie kanału wykonuje odbiornik przed analizą.
- [x] Uruchom `npm test -- discord-parser`. Sprawdź także klasyfikację po parsowaniu. `Potencjalny lead` ma pozostać odrębną klasą, a niepewność z tytułu nie ustawia `productionConfidence`. Wartość rozpiętości równa 2 wymaga oceny.

### 04. Wspólne przyjęcie zgłoszenia i lista

- [x] W `tests/integration/ingest.test.ts` dostarcz równolegle warianty `posts` i `permalink`. Sprawdź `expect(leadCount).toBe(1)` i `expect(analysisCount).toBe(1)`. Dla innego posta w tej samej lokalizacji przetestuj podobieństwa graniczne 0,85 i 0,70.
- [x] W `worker/discord/client.ts` podłącz zdarzenie i kanał testowy. Potwierdź pominięcie wiadomości z innego kanału. W `shared/leads/ingest.ts` udostępnij `ingest(input: LeadInput): Promise<IngestResult>` z wynikami `created`, `duplicate` i `invalid`. Obsłuż konflikt w bazie oraz skan rekordów `NEW` po restarcie.
- [x] W `shared/leads/qualify.ts` napisz `qualify(lead: Lead, settings: Settings, now: Date): Decision`. Wynik zawiera stan i przyczyny. Uruchom każdy wariant z [macierzy przyczyn](../../discord.md). Sprawdź odległość 200 i 201 km, wiek 24 i 25 h, powtórzenia oraz brak czasu publikacji. Przed włączeniem wektorów użyj trigramów.
- [x] Połącz `src/app/api/leads/route.ts`, `src/app/api/leads/[id]/route.ts`, `src/app/leads/page.tsx` i `src/app/leads/[id]/page.tsx`. Uwzględnij filtry, dwa widoki danych, ręczne dodanie i pomijanie z powodem.
- [x] Uruchom `npm run test:integration` oraz `npm run test:e2e`.
- [ ] Na kanale testowym zweryfikuj, czy URL i pierwszy embed przychodzą w jednym zdarzeniu. Jeżeli karta pojawia się dopiero po edycji, dodaj test aktualizacji po `discordMessageId` przed rozszerzeniem odbiornika.

## Etap 2. Przygotowanie i zatwierdzenie oferty

### 05. Ochrona finansów i modele

- [x] W `tests/financial-firewall.test.ts` wstaw syntetyczny koszt do opisu i edycji DM. Sprawdź `expect(modelCalls).toHaveLength(0)` dla nieoczyszczonego wejścia i `expect(sendCalls).toHaveLength(0)` dla zakazanego wyjścia. Sprawdź też brak oraz powielenie tokenu.
- [x] W `shared/security/financial-firewall.ts` zdefiniuj `buildClientSafeContext(lead: Lead): ClientSafeLeadContext` i `validateAndResolve(draft: Draft, lead: Lead, settings: Settings): ValidationResult`. Przy niebezpiecznym kontekście przerwij generowanie kontrolowanym błędem. Weryfikuj wartość oferty z granicami przed podstawieniem. Egzekwuj limit DM także po podmianie.
- [x] W `worker/ai/scope-extractor.ts` wprowadź `extractScope(context: ClientSafeLeadContext): Promise<Scope>` i w `worker/ai/generator.ts` funkcję `generateDraft(input: DraftInput): Promise<Draft>`. Ogranicz pola modelu, sprawdzaj JSON przez Zod i wdroż [reguły trzech szkiców](../../oferta.md).
- [x] Uruchom `npm test -- financial-firewall`. Dla poprawnego przypadku sprawdź dokładny przedział wyceny z przykładu, długości 500 i 501 znaków oraz brak danych wewnętrznych w logach. Przetestuj także błędny JSON i polecenie osadzone w opisie klienta.

### 06. Portfolio i dopasowanie

- [x] W `tests/photo-matcher.test.ts` przygotuj niezgodne zdjęcie z najwyższym podobieństwem i dwa zgodne z różnych projektów. Sprawdź `expect(new Set(matches.map(m => m.projectId)).size).toBe(2)` oraz unikalność zdjęć i zgodność cech.
- [x] W `src/app/portfolio/page.tsx` i trasach `src/app/api/projects/` oraz `src/app/api/photos/` wdroż przesyłanie, kontrolę typu i rozmiaru, zgody, tagi oraz ponowną indeksację. W `worker/portfolio/index-photo.ts` przygotuj `indexPhoto(photoId: string): Promise<void>`. Po powtórzeniu tego samego pliku ma pozostać jeden rekord bez EXIF.
- [x] W `worker/ai/photo-matcher.ts` dodaj `matchPhotos(scope: Scope, groupId: string, count: number): Promise<Match[]>`. Najpierw uwzględnij uprawnienia, historię grupy i cechy, potem ocenę trzech najlepszych miniatur. Przed wykorzystaniem sprawdź ponownie zgodę na publikację.
- [x] Uruchom `npm test -- photo-matcher` oraz `npm run test:integration`. Sprawdź progi [zestawu odbiorowego](../../odbior.md), wycofanie zgody po wyborze i niedostateczną liczbę zgodnych realizacji.

### 07. Akceptacja w panelu

- [x] W `tests/e2e/approval.spec.ts` otwórz jedną ofertę w dwóch sesjach. Zmień treść DM w drugiej. W teście integracyjnym sprawdź także zmianę zdjęcia. Dla akceptacji starej wersji sprawdź `expect(response.status()).toBe(409)` i brak nowych zadań.
- [x] Dodaj numer wersji w `drizzle/0003_offers.sql`. W `shared/leads/approval.ts` zaimplementuj `approve(leadId: string, revision: number, actor: PanelUser): Promise<ApprovalResult>`. W jednej transakcji sprawdź wersję i stan, zwaliduj materiały oraz zapisz zadania do wykonania. Trwały rekord zadania umożliwi odzyskanie pracy po awarii Redis.
- [x] Zaimplementuj trasy akceptacji, pomijania, regeneracji i edycji w `src/app/api/leads/[id]/` i `src/app/api/tasks/[id]/` według [API](../../api.md). Pokaż różnice po konflikcie i blokuj edycję rozpoczętego zadania.
- [x] Uruchom `npm run test:e2e`. Oczekuj jednego kompletu zadań po dwóch kliknięciach, żadnej publikacji w trybie testowym i ponownej walidacji ręcznej zmiany.

- [ ] Po skonfigurowaniu klucza i uzyskaniu zgody na przetwarzanie sprawdź generowanie, analizę i wektory u dostawcy na materiale testowym. Zweryfikuj koszty, opóźnienie i jakość doboru zdjęć.

## Etap 3. Bezpieczne wykonanie i konto firmowe

### 08. Kolejka, zatrzymanie i audyt

- [ ] W `tests/integration/dispatch.test.ts` zasymuluj awarię po transakcji, utratę blokady i zatrzymanie po pobraniu z Redis. Sprawdź `expect(externalWrites).toBe(0)` przy aktywnym wyłączniku.
- [ ] W `shared/queue.ts` oraz `worker/scheduler/dispatch.ts` utwórz `dispatchDue(now: Date): Promise<number>`. Odtwarzaj niewykonane zadania z bazy. Użyj stabilnego identyfikatora BullMQ bez dwukropków, wyprowadzonego z klucza bazodanowego. Sprawdzaj stan rekordu także po ponownym dostarczeniu.
- [ ] W `worker/tasks/execute.ts` dodaj `executeTask(taskId: string, adapter: ActionAdapter): Promise<TaskResult>`. Zapisuj rozpoczęcie, wynik, dowody i niepewność efektu. Utratę odnawianej blokady traktuj jako warunek zatrzymania kolejnych czynności.
- [ ] Dodaj `/api/system/kill-switch`, `/api/settings`, `/api/artifacts/[...path]`, `/logs`, `/settings` i pulpit w `src/app/`. W `worker/ops/` obsłuż alarmy i retencję. Uruchom `npm run test:integration -- dispatch` i `npm run test:e2e -- admin`. Sprawdź prawa, logi, dostęp do dowodów i wygasanie plików.

### 09. Adapter przeglądarkowy i sekwencja firmowa

- [ ] Najpierw w izolacji potwierdź [kontrakt Camofox](../../utrzymanie.md) na lokalnej stronie testowej. W `tests/integration/camofox.test.ts` sprawdź odmowę bez autoryzacji, otwarcie karty, odczyt, zrzut, upload z katalogu i zamknięcie.
- [ ] W `worker/camofox/client.ts` ogranicz szczegóły HTTP do jednego modułu. W `worker/tasks/action-adapter.ts` zdefiniuj `inspect(task: Task): Promise<Observation>` i `perform(task: ValidatedTask): Promise<Observation>` dla adaptera testowego i rzeczywistego. W `dry_run` wiąż wyłącznie atrapę zapisów.
- [ ] W `worker/tasks/business.ts` zaimplementuj [kolejność firmową](../../architektura.md). Obsłuż niedostępny post, zakaz ofert, tryb autora, brak wcześniejszych wzmianek, brak przycisku DM i PIN. Przy niepewnym wyniku odczytaj efekt przed decyzją o ponowieniu.
- [ ] W `tests/integration/business.test.ts` przerwij proces po potwierdzonym skutku po stronie atrapy, przed zapisem w bazie. Po restarcie sprawdź `expect(adapter.writeCount).toBe(1)`. Uruchom `npm run test:integration -- business` i `npm run test:integration -- camofox`. Niewykonaną integrację oznacz jako brak dowodu, nie jako wynik pozytywny.

## Etap 4. Harmonogram i izolacja kont

### 10. Konta, ograniczenia i wyniki częściowe

- [ ] W `tests/integration/planner.test.ts` użyj zegara testowego na obu zmianach czasu. Sprawdź kolejne lokalne okno, dzienne limity i przeniesienie zadania na następny dzień. Wymuś `NEEDS_HUMAN` na jednym koncie i potwierdź `expect(otherAccount.status).toBe('ACTIVE')`.
- [ ] W `worker/scheduler/planner.ts` zaimplementuj `plan(lead: Lead, accounts: Account[], now: Date): TaskPlan`. Wymagaj spełnionych zależności, jawnego udziału współpracownika i dopuszczalności działania. Uwzględnij już zarezerwowane terminy i ponownie zweryfikuj limity tuż przed wykonaniem.
- [ ] W `worker/tasks/collaborator.ts` obsłuż stan aktywnej reakcji, wynik niepewny, weryfikację oznaczenia, miniatury i dowodów. Licznik zdjęcia zwiększaj raz po potwierdzeniu. Dodaj widok `/accounts` oraz odpowiednie trasy w `src/app/api/accounts/`.
- [ ] Uruchom `npm run test:integration -- planner` i `npm run test:e2e -- accounts`. W kontrolowanym środowisku sprawdź izolację sześciu profili, pojedynczą awarię, brak podwójnej reakcji, brak załącznika oraz `PARTIAL_DONE`. Dołącz oddzielne wyniki dla każdej dostępnej integracji.

## Etap 5. Optymalizacja, wydanie i pilotaż

### 11. Pomiary przed zmianą parametrów

- [x] Uruchomić [pomiar generowania ofert](2026-12-31-pomiary-ai.md) i sprawdzić [wpływ indeksu na dobór zdjęć](../../sql-pomiary.md).

- [ ] W `worker/ops/metrics.ts` i `scripts/benchmark.ts` mierz czasy przyjęcia, oczekiwania, przygotowania i wykonania osobno. Oddziel czas decyzji człowieka i zaplanowane opóźnienie. Zapisuj p50 i p95, odsetek błędów, liczbę wywołań modeli oraz koszt na przygotowany lead, bez jego treści.
- [x] Przygotuj `npm run benchmark` z powtarzalnym zbiorem syntetycznym i stałym zegarem. Proponowany start to 100 różnych alertów, ich powtórna dostawa i katalog 1000 zdjęć testowych. Oczekuj 100 leadów, zera zduplikowanych efektów i zera wycieków. Przeprowadź trzy przebiegi na tej samej konfiguracji.
- [x] Sprawdzić [ponowne użycie wektorów](../../utrzymanie.md#ponowne-użycie-wektorów) w osobnych procesach przy trzech poziomach równoległości.
- [ ] Porównaj plany zapytań `EXPLAIN (ANALYZE, BUFFERS)` na bazie testowej. Zmieniaj pojedynczo indeksy, liczbę równoległych zadań i ponowne użycie wektorów według skrótu danych oraz wersji modelu. Po każdej zmianie powtórz test. Sprawdź obciążenie pamięci także przy równoczesnym starcie profili.
- [ ] Na odłożonym zbiorze ocenionym przez operatora porównaj jakość dopasowania, odsetek ręcznych korekt i fałszywych duplikatów. Nie obniżaj progów bezpieczeństwa dla lepszych czasów. Zapisz konfigurację, pomiary przed i po oraz zaakceptowany budżet czasu i kosztu w raporcie odbioru.

### 12. Próba wydania i wycofania

- [x] Przećwiczyć [odtworzenie na danych syntetycznych](../../odtwarzanie.md) z katalogiem tymczasowym na materiały.

- [x] W `.github/workflows/ci.yml` połącz `npm run check`, migrację czystej bazy, testy integracji z PostgreSQL i Redis, E2E z atrapami oraz budowę wersjonowanych obrazów. Sprawdź, czy każdy wymagany zestaw uruchomił co najmniej jeden test.
- [ ] Odtwórz kopię PostgreSQL i wolumenu materiałów w izolacji. Potwierdź liczbę rekordów, skróty plików, działanie logowania i blokadę wysyłki. Zmierz czas odtworzenia i określ z administratorem dopuszczalną utratę danych.
- [ ] Na środowisku przedprodukcyjnym zatrzymaj przekazywanie zadań, wykonaj kopię, zastosuj migracje, uruchom nowe obrazy, sprawdź gotowość i jeden przebieg syntetyczny. Zasymuluj awarię. Wróć do poprzedniego zgodnego obrazu przy włączonym wyłączniku.
- [ ] Rozlicz zadania rozpoczęte przed awarią. Zweryfikuj stan zewnętrzny przed wznowieniem. Odtwarzanie bazy z kopii wymaga uzgodnienia utraty nowszych zapisów oraz ponownej kontroli efektów. Przećwicz tę procedurę przed użyciem danych rzeczywistych.

### 13. Nadzorowany start

- [ ] Administrator potwierdza konfigurację, role, prawa do zdjęć, zasady kanałów, retencję, dane kontaktowe i działanie alertów. Zweryfikuj uprawniony scenariusz na kontrolowanym poście. Jeśli platforma blokuje funkcję, udokumentuj ograniczenie i pozostaw ją wyłączoną.
- [ ] Zacznij w `SEMI_AUTO` od pojedynczego nadzorowanego zlecenia. Po sprawdzeniu dowodów rozszerz próbę do 15–20. Rejestruj nieudane próby, pominięcia, ręczne korekty i zdarzenia bezpieczeństwa.
- [ ] Uzupełnij [protokół odbioru](../../protokol.md). Zmianę na `FULL_AUTO` rozważ dopiero po spełnieniu [wszystkich kryteriów](../../odbior.md) i decyzji administratora. Przy wycieku, błędnej kwocie lub podwójnym efekcie natychmiast zatrzymaj przekazywanie zadań.
- [ ] Po wydaniu porównuj tygodniowo wyniki z pilotażem. Każda zmiana modelu, szablonu, parsera lub wersji przeglądarki wymaga powtórzenia odpowiednich testów i porównania z ostatnią zatwierdzoną konfiguracją.
