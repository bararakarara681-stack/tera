# Architektura i dane

[Dokumentacja](README.md) / Projekt techniczny · [Uzasadnienie decyzji](adr/README.md)

Jedno repozytorium TypeScript zawiera dwa procesy. **Web** obsługuje krótkie żądania panelu, a **worker** wykonuje zadania w tle i opcjonalnie łączy się z Discordem. Zamknięcie karty panelu nie powinno zatrzymać pracy kolejki.

```mermaid
flowchart LR
    O[Operator] -->|HTTPS| W[Next.js i Auth.js]
    D[Discord Gateway] --> K[Worker Node.js]
    W --> P[(PostgreSQL 16)]
    W --> R[(Redis 7)]
    K <--> R
    K <--> P
    W -->|Oczyszczony kontekst| AI[Modele tekstu i obrazu]
    T[Test kontraktu] --> C[Camofox w izolowanym kontenerze]
    W --> S[(Pliki prywatne)]
    K --> S
```

## Granice modułów

| Planowane miejsce | Odpowiedzialność |
| --- | --- |
| `src/app/` | Next.js App Router, Auth.js, kontrola ról, widoki i [wewnętrzne API](api.md) |
| `shared/` | Kontrakty TypeScript, walidacja Zod, konfiguracja, dostęp do bazy, definicje kolejek oraz filtr danych finansowych |
| `worker/` | `discord.js`, normalizacja, analiza zakresu, dopasowanie zdjęć, BullMQ, planowanie, wykonanie, dowody i retencja |
| `storage/` | Wspólny wolumen na przetworzone zdjęcia, zrzuty i zapis przebiegu sesji. Dostęp z panelu podlega autoryzacji. |

PostgreSQL przechowuje stan biznesowy i wyniki. Redis obsługuje kolejkę BullMQ, sygnał życia workera i blokady profili. Liczniki operacji wynikają z danych PostgreSQL. Po awarii o tym, co faktycznie wykonano, rozstrzygają dane zadania razem z dowodami.

## Dane symulacji w etapie 4

1. [Widok `ready_simulations`](../drizzle/0007_business_sequence.sql) sprawdza stan leada, zadania, poprzedniej próby i zależności.
2. [Planista](../worker/scheduler/planner.ts) wybiera profil i okno lokalne. [Rezerwacje](../worker/scheduler/reservations.ts) zapisują `tasks.account_code` oraz `tasks.scheduled_for` w transakcji. Limit uwzględnia wcześniejsze próby i terminy innych zadań.
3. [Worker](../worker/tasks/execute.ts) pobiera blokadę Redis dla kodu konta i ponownie sprawdza uprawnienia, termin, limit i wyłącznik. Klucz główny `task_dry_runs.task_id` chroni przed ponownym rozpoczęciem tej samej próby.
4. [Migracja kont](../drizzle/0008_accounts.sql) definiuje `accounts` i zbiorczy widok `simulation_outcomes`. Zmiana stanu profilu zwiększa `revision`. Dziennik zapisuje `account_code`.

## Docelowy model relacyjny

Poniższy model, kolejność działań i zasady wykonania opisują także przyszłe integracje. Aktualny schemat określają [migracje](../drizzle).

```mermaid
erDiagram
    leads ||--o{ tasks : obejmuje
    accounts ||--o{ tasks : wykonuje
    tasks o|--o{ tasks : poprzedza
    studio_projects ||--o{ project_photos : zawiera
    project_photos o|--o{ tasks : ilustruje
    leads o|--o{ audit_logs : dotyczy
    tasks o|--o{ audit_logs : dotyczy
    accounts o|--o{ audit_logs : dotyczy
```

| Tabela | Co należy zachować |
| --- | --- |
| `users` | Unikalny e-mail, skrót hasła, rola i status aktywności użytkownika panelu. |
| `brand_settings` | Jeden rekord z `id = 1`. Tryb pracy, wyłącznik, progi, nadawcy, godziny, dane marki i szablony. |
| `accounts` | Unikalne `code` i `camofox_user_id`, rola `BIZ` lub `CHILD`, adres usługi, etykieta proxy, limity i stan sesji. |
| `leads` | Unikalny `canonical_post_url` i opcjonalny unikalny `discord_message_id`. Oddzielne pola kosztów i oferty, wskazanie możliwego duplikatu, analiza, referencja komentarza i `decision_reason`. |
| `studio_projects` | Opis realizacji, materiały, cechy i zgoda `approved_for_sharing`, domyślnie wyłączona. |
| `project_photos` | Względna ścieżka, unikalny `sha256`, opis, cechy, wektor, czas indeksacji i licznik użyć. |
| `tasks` | Powiązanie z leadem i kontem, warunek wstępny, termin, tekst z tokenami i finalny, zdjęcie, wynik, dowody oraz unikalny `idempotency_key`. |
| `audit_logs` | Zdarzenia `INFO`, `WARN`, `ERROR` i `SECURITY` z czasem i opcjonalnymi odnośnikami do leada, zadania i konta. |

**Przed migracją** włącz rozszerzenia `vector`, `pg_trgm` i `pgcrypto`. Wymiar obu wektorów (`summary_embedding` i `embedding`) musi odpowiadać `EMBEDDING_DIM`. Wartość 1536 jest przykładowa. Szkic przewiduje HNSW dla zdjęć, GIN dla trigramów opisu oraz indeksy po stanie i czasie obsługi. Przechowuj momenty jako `TIMESTAMPTZ`.

## Kolejność wykonania

| Typ zadania | Warunek i oczekiwany wynik |
| --- | --- |
| `BIZ_READ_POST` | Sprawdź sesję, istnienie posta, możliwość komentowania, ograniczenia ofert, autora i wcześniejsze wzmianki. Zakaz ofert kończy obsługę jako `SKIPPED` z `POST_FORBIDS_OFFERS`. |
| `BIZ_COMMENT` | Po odczycie zweryfikuj nadawcę i treść. Zapisz użyty profil, adres komentarza, autora i krótki fragment, aby później odnaleźć właściwy wpis. |
| `BIZ_DM` | Po potwierdzonym komentarzu użyj `personal_biz`. Potwierdź wiadomość w rozmowie. Brak przycisku i żądanie PIN-u mają [różne wyniki](utrzymanie.md). |
| `CHILD_LIKE_POST` i `CHILD_LIKE_BIZ_COMMENT` | Dla dopuszczonych działań współpracownika sprawdź właściwy obiekt i istniejącą reakcję. Niepewność wymaga interwencji. |
| `CHILD_COMMENT_WITH_PHOTO` | Sprawdź relację ze studiem, klikalne oznaczenie i miniaturę. Po publikacji potwierdź treść, link i zdjęcie. Dopiero wtedy zaktualizuj użycie zdjęcia. |

Domyślnie komentarz pochodzi ze strony, a przy braku tej możliwości z uprawnionego profilu handlowca (`PAGE_FIRST_FALLBACK_PERSONAL`). Pozostałe opcje to `PAGE_ONLY` i `PERSONAL_ONLY`. Wybór autora komentarza nie zmienia nadawcy DM.

## Odporność na powtórzenie

1. Zadanie zaczyna jako `PENDING_APPROVAL`. Po spełnieniu zależności i wymaganej zgodzie przechodzi do `QUEUED`. Termin określa `scheduled_for`.
2. Klucz `{lead_id}:{account_id}:{task_type}` ogranicza tworzenie duplikatów. Worker zakłada odnawialną blokadę `lock:account:{code}` w Redisie. Stany `LOCKED` i `IN_PROGRESS` dotyczą wykonania pojedynczego zadania.
3. Przed działaniem sprawdź wyłącznik, stan konta, limity, zależność oraz aktualny widok. Zapisz wynik w `verification_json` i ścieżki dowodów. Końcowy wynik próby to `DONE`, `SKIPPED`, `FAILED` lub `NEEDS_HUMAN`.
4. Jeśli po wysłaniu zerwano połączenie, unikalność w bazie nie potwierdza wyniku na platformie. Najpierw porównaj widoczny efekt z zapisanym zadaniem. Przy braku rozstrzygnięcia przekaż sprawę człowiekowi.

[Przejścia stanu leada](obsluga.md) odzwierciedlają wynik całej obsługi. Stan konta (`ACTIVE`, `COOLDOWN`, `NEEDS_HUMAN`, `DISABLED`) ogranicza wyłącznie zadania tego konta.
