# Panel i API

[Dokumentacja](README.md) / Kontrakt wewnętrzny Next.js

`OPERATOR` obsługuje leady, zatwierdza szkice, zarządza portfolio i przegląda logi. `ADMIN` dodatkowo zarządza profilami symulacji, limitami, ustawieniami globalnymi i wyłącznikiem. Uprawnienia sprawdzaj po stronie serwera przy każdym wywołaniu. Ukrycie przycisku w panelu nie zabezpiecza API.

## Mapa ekranów

| Widok | Cel |
| --- | --- |
| `/` | Dzisiejsze zapytania, pominięcia, ukończone symulacje, stan usług i potrzeby interwencji. |
| `/leads` | Lista, filtry i ręczne dodawanie zapytań. |
| `/leads/[id]` | [Ocena leada](obsluga.md), korekta oferty, akceptacja lub pominięcie. |
| `/portfolio` | Zgody na udostępnianie, zdjęcia, tagi, opisy, użycia i ponowna indeksacja. |
| `/accounts` | Administrator zarządza profilami symulacji, etapami i limitami. Widzi wyniki częściowe i najbliższe terminy. |
| `/logs` | Filtry leada, konta i poziomu zdarzenia. Odnośniki do zrzutów i `trace.zip` pojawiają się tylko dla dostępnych plików. |
| `/settings` | Administrator wstrzymuje i wznawia kolejkę globalnym wyłącznikiem. |

## Zasoby i operacje

Wszystkie ścieżki w tabeli mają przedrostek `/api`. `[id]` oznacza identyfikator rekordu. Dla kont identyfikatorem jest kod profilu. Żądania zmieniające ustawienia wysyłaj z `Content-Type: application/json`.

| Metoda i ścieżka | Wynik lub warunek |
| --- | --- |
| `GET /health` | `database`, `redis` i `worker`. HTTP 200 wymaga trzech wartości `true`, w przeciwnym razie endpoint zwraca 503. |
| `GET /leads` · `POST /leads` | Lista z filtrami lub utworzenie ręczne z kontrolą duplikatów. |
| `GET /leads/[id]` | Dane zgłoszenia, stan, uzasadnienie i ostrzeżenie o duplikacie. |
| `POST /leads/[id]/approve` | Zatwierdzenie zwalidowanej oferty i skierowanie do kolejki. |
| `POST /leads/[id]/skip` | Pominięcie z powodem. |
| `POST /leads/[id]/regenerate` | Ponowny dobór zdjęć lub przygotowanie tekstu. |
| `PATCH /tasks/[id]` | Zmiana tekstu lub zdjęcia z ponowną kontrolą treści i zgody na zdjęcie. |
| `GET /leads/[id]/offer` | Aktualna wersja oferty, szkice i podglądy. |
| `GET /accounts` · `PATCH /accounts/[id]` | Lista kont lub zmiana ustawień, limitów i stanu konta. |
| `POST /projects` · `POST /projects/[id]/photos` | Utworzenie projektu lub dodanie zdjęć i zlecenie indeksacji. |
| `PATCH /photos/[id]` · `POST /photos/[id]/reindex` | Edycja tagów lub ponowne utworzenie opisu i wektora. |
| `GET /settings` · `PATCH /settings` | Odczyt lub audytowana zmiana `brand_settings`. |
| `POST /system/kill-switch` | Administrator wysyła `{"global_kill_switch":true}`, aby wstrzymać akceptację i kolejkę, lub `false` w tym samym polu, aby je wznowić. |
| `GET /artifacts/[...path]` | Autoryzowany odczyt dowodów i śladów wykonania w dozwolonych katalogach. |

## Oferty i portfolio w etapie 2

- `GET /api/projects` zwraca projekty ze zdjęciami, a `PATCH /api/projects/[id]` przyjmuje `{"approvedForSharing":true}`. Zdjęcia pobieraj przez chronione `GET /api/photos/[id]`. Upload przyjmuje jedno pole `file` na żądanie. Edycja tagów używa klucza `detectedFeatures`.
- `GET /api/leads/[id]/offer` zwraca wersję, tryb, status, cenę, zakres i zadania z polem `text` (szkic) i `resolvedText` (podgląd).
- `POST /api/leads/[id]/regenerate` przyjmuje `revision` i opcjonalnie parę `estimatedPriceMin`, `estimatedPriceMax` wyłącznie do uzupełnienia brakującej wyceny. Bez wyceny nie powstaje DM.
- `PATCH /api/tasks/[id]` przyjmuje `revision` oraz `text` lub `photoId`. Zmiana zdjęcia wymaga ponownego sprawdzenia zgodności treści. Nieaktualna wersja zwraca konflikt.
- Zatwierdzenie zapisuje zadania w PostgreSQL. Przy `DRY_RUN=true` worker przekazuje do BullMQ zadania w terminie ustalonym przez [harmonogram symulacji](symulacja.md). API nie udostępnia operacji ręcznego ponowienia.

## Kontrakt akceptacji

Problemem są dwie jednoczesne sesje operatora. Pierwsza wyświetla szkic, a druga zmienia cenę lub zdjęcie. **Akceptacja musi dotyczyć dokładnie tego, co operator widział.**

1. `GET /api/leads/[id]/offer` zwraca numer wersji oferty. Każda zmiana materiałów zwiększa wersję i unieważnia wcześniejszą akceptację.
2. `POST /api/leads/[id]/approve` otrzymuje `{"revision": 3}`. Serwer atomowo sprawdza rolę, stan, wersję, walidatory i wyłącznik.
3. Poprawna operacja zwraca `202` oraz stan `QUEUED`. Powtórzenie nie tworzy drugiego zestawu zadań. Przy konflikcie `409` panel ponownie pobiera szczegóły i pokazuje zmiany.
4. Brak sesji zwraca `401`, brak uprawnień `403`, błąd danych `422` z komunikatem w polu `error`, bez treści wrażliwej. Przy aktywnym wyłączniku pozostaw ofertę do oceny.

Odpowiedź po akceptacji zawiera nową wersję i stan oferty. Test współbieżności obejmuje dwa otwarte widoki tej samej oferty.

## Konta symulacji

Obie operacje wymagają aktywnej roli `ADMIN`. `GET /api/accounts` zwraca sześć profili z bieżącą wersją `revision`, licznikami dziennymi i pierwszym terminem. `PATCH /api/accounts/[id]` identyfikuje profil po `code`. Prześlij JSON z polami `revision`, `status`, `participating`, `stage`, `comment_limit`, `dm_limit`. Wyjście ze stanu `NEEDS_HUMAN` wymaga również `reviewed: true`. Konflikt wersji daje HTTP 409, błędne limity lub brak wymaganego potwierdzenia HTTP 422. Dziennik obsługuje filtr `/logs?account=child_01`.
