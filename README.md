# Proportio Studio

[Dokumentacja systemu](docs/README.md) · [Plan realizacji](docs/superpowers/plans/2026-12-31-proportio-studio.md)

Proportio Studio pomaga zespołowi meblarskiemu obsługiwać zapytania o meble na wymiar. Operator przyjmuje lead ręcznie lub z Discorda, sprawdza wycenę, dobiera zdjęcia i zatwierdza konkretną wersję oferty.

**Etap 5 w toku.** Panel zapisuje zatwierdzone zadania w PostgreSQL. Opcjonalny worker symuluje ich wykonanie przez BullMQ i Redis. Aplikacja nie publikuje na Facebooku ani nie wysyła wiadomości do klientów. Wynik `DONE` w symulacji dotyczy wyłącznie próby.

| Zadanie | Widok |
| --- | --- |
| Sprawdzenie stanu usług, alarmów i spraw do wyjaśnienia | `/` |
| Przyjęcie zapytania, przygotowanie i zatwierdzenie oferty | `/leads` |
| Projekty, zdjęcia i zgody na udostępnienie | `/portfolio` |
| Dziennik według leada, konta i poziomu zdarzenia | `/logs` |
| Harmonogram i limity sześciu profili symulacji | `/accounts` · administrator |
| Wstrzymanie i wznowienie kolejki | `/settings` · administrator |

[Przewodnik operatora](docs/obsluga.md) · [Harmonogram i diagnostyka](docs/symulacja.md) · [API](docs/api.md) · [Kryteria odbioru](docs/odbior.md)
Administrator może sprawdzić [czas i szacunkowy koszt przygotowania ofert](docs/utrzymanie.md#koszt-przygotowania-oferty). Pulpit pokazuje medianę i p95 opóźnienia startu oraz czasu wykonania symulacji. Polecenie `npm run benchmark` uruchamia trzy przebiegi offline na osobnej bazie testowej. [Wymagania i interpretacja wyników](docs/symulacja.md#pomiary).

[Cykliczne kopie PostgreSQL i materiałów](docs/kopie.md) wymagają konfiguracji na docelowym serwerze. Instalacja aplikacji nie włącza harmonogramu.

## Lokalny start od zera

Potrzebujesz Node.js w wersji wskazanej w [.nvmrc](.nvmrc), npm oraz Dockera z Compose v2. Z katalogu repozytorium wykonaj poniższe polecenia. Pomiń `env:init`, jeśli masz już skonfigurowany plik `.env`. Generator nie nadpisuje istniejących danych.

```bash
npm ci
npm run env:init
docker compose up -d --wait postgres redis
npm run db:migrate
```

Skrypt administratora pobiera hasło ze standardowego wejścia (12–72 bajty, co najmniej 12 znaków). W Bash podaj własny adres i unikalne hasło.

```bash
read -r -p "E-mail administratora > " email
read -rs -p "Hasło > " password
printf '%s' "$password" | npm run admin:create -- "$email"
unset password
```

W pierwszym terminalu uruchom `npm run dev:web`. W drugim wybierz jeden wariant workera.

| Polecenie | Zachowanie |
| --- | --- |
| `npm run dev:worker` bez flagi `DRY_RUN` | Kwalifikacja leadów, opcjonalny odbiór z Discorda, sygnał życia i retencja plików. Kolejka symulacji pozostaje wyłączona. |
| `DRY_RUN=true npm run dev:worker` | Dodatkowo planowanie i symulacja zadań po akceptacji oferty. |

Zaloguj się pod adresem `http://localhost:3000/login`. Sprawdź `curl -fsS http://localhost:3000/api/health`. Oczekiwany wynik to `{"database":true,"redis":true,"worker":true}`. Po 45 sekundach bez sygnału workera endpoint zwraca HTTP 503. Nie sprawdza Discorda, modeli, Camofox ani aktywności harmonogramu.

**Pierwsza próba lokalna.** Pozostaw puste ustawienia Discorda i `LLM_API_KEY`. Sama flaga `DRY_RUN` nie wyłącza tych integracji. Dodaj syntetyczne zapytanie, przygotuj szkice i zatwierdź ofertę. Po cyklu planowania odśwież `/accounts`. Poza godzinami pracy zobaczysz przyszły termin. Po wykonaniu próby sprawdź wpisy w `/logs`.

Alternatywnie po migracji i utworzeniu konta uruchom oba procesy przez `docker compose --profile app up -d --build`. Profil `app` w dostarczonym Compose nie przekazuje `DRY_RUN` do workera. Do lokalnej symulacji użyj procesów Node.js opisanych powyżej. Używaj jednego wariantu naraz. W sieci z prywatnym urzędem certyfikacji Dockerfile obsługuje przekazanie zaufanego pakietu CA jako sekretu BuildKit o nazwie `ca` na czas instalacji npm.

## Discord

Bez obu zmiennych Discorda aplikacja działa lokalnie bez bota. Aby podłączyć wydzielony kanał testowy, ustaw `DISCORD_BOT_TOKEN` i `DISCORD_CHANNEL_ID` w prywatnym środowisku workera, włącz Message Content Intent i dostęp do kanału, a następnie zrestartuj worker. Nie zapisuj tokenu w repozytorium.

Odbiornik czyta nowe wiadomości z pierwszą kartą. Nie pobiera historii ani późniejszych edycji. Sprawdź [przykłady i oczekiwane wyniki](docs/discord.md) na oczyszczonym zdarzeniu, w tym obecność adresu i karty w jednej wiadomości. W razie błędu zapisu odbiornik wykonuje do trzech prób. Po `DISCORD_INGEST_FAILED` porównaj listę ze źródłem i uzupełnij brakujące posty ręcznie. Odzyskiwanie rekordów `NEW` obejmuje tylko dane już zapisane w bazie.

## Przygotowanie oferty

Po aktualizacji kodu zatrzymaj panel i workera. Przy działających usługach PostgreSQL i Redis wykonaj `npm ci` oraz `npm run db:migrate`, a następnie uruchom ponownie oba procesy. Zastosuj wszystkie migracje, w tym [licznik ponownych użyć wektorów](drizzle/0012_embedding_reuses.sql).

1. W `/portfolio` dodaj realizację. Wgraj zdjęcie JPG, PNG lub WebP do 10 MiB i 40 megapikseli. Wpisz widoczne cechy, np. „zaoblenia, skosy”. Zezwól na publikację tylko dla projektów z odpowiednią zgodą.
2. W `/leads` otwórz zapytanie do oceny. Jeśli brakuje wyceny klienta, uzupełnij jej granice w PLN. Istniejącej wyceny nie można zastąpić przez ponowne generowanie.
3. Wybierz **Przygotuj szkice**. Porównaj zakres, wycenę i zdjęcia. Przy edycji zachowaj tokeny. Po zmianie zdjęcia użyj w komentarzu widocznej cechy nowej realizacji. Sprawdź podgląd po podstawieniu wartości.
4. Wybierz **Zatwierdź ofertę**. Panel sprawdzi wersję, ceny, treść, wyłącznik i uprawnienia do zdjęć. W razie konfliktu ponownie oceń odświeżoną wersję. Status `QUEUED` oznacza trwały zapis w PostgreSQL. Na tym etapie nic nie trafia do Facebooka.

### Konfiguracja modeli

Bez `LLM_API_KEY` panel oznacza tryb lokalny. Stosuje szablony, reguły językowe, tagi i porównanie znormalizowanych komentarzy. Brak danych kontaktowych zastępuje testowymi wartościami `example.test` i `000 000 000`. Takich szkiców nie przeznaczaj do wysyłki.

Do integracji z OpenAI ustaw w prywatnym środowisku `LLM_API_KEY`, adres HTTPS `PORTFOLIO_URL` i numer `STUDIO_PHONE` (9 cyfr z opcjonalnym +48). Domyślne modele tekstowe i wizyjne oraz model wektorowy określa [.env.example](.env.example). Wymiar wektora wynosi 1536. Zrestartuj procesy, ponownie zindeksuj zdjęcia i wygeneruj oferty po zmianie trybu lub modelu. Błąd usługi nie powoduje cichego przejścia na szablony.

**Przepływ danych** — w trybie online przetworzone zdjęcia i opis realizacji są używane przez dostawcę modeli przy indeksacji, również przed dopuszczeniem zdjęcia do publikacji. Przed przesłaniem materiałów upewnij się, że studio ma do tego uprawnienia. Do generatora tekstów trafia ograniczony kontekst zlecenia. Cena jest wstawiana w kodzie. [Reguły walidacji](docs/oferta.md) dotyczą również edycji ręcznej.

Indeksowanie i przygotowanie szkiców odbywają się na żądanie w procesie web. Po błędzie indeksacji skorzystaj z przycisku **Indeksuj ponownie**. Pliki znajdują się w `storage/media/processed` lub w wolumenie Compose `media`. Przy zmianie sposobu uruchomienia przenieś też pliki i zachowaj ich nazwy.

## Testy

Użyj wydzielonej bazy i Redisa z danymi syntetycznymi. Zatrzymaj workera oraz wyłącz integracje zewnętrzne. Testy integracyjne i przeglądarkowe zmieniają ustawienia kont oraz wyłącznik globalny. Uruchamiaj zestawy kolejno.

| Polecenie | Zakres |
| --- | --- |
| `npm run check` | Biome, testy jednostkowe, produkcyjna kompilacja Next.js oraz kontrola typów obu procesów |
| `npm run test:integration` | Po migracjach sprawdza m.in. role, Redis, izolację kont, pomiary AI i SQL. Wymaga uprawnień do tworzenia baz testowych i instalacji rozszerzeń. |
| `npm run benchmark -- --sql` | [Porównanie zapytania o zdjęcia przed i po dodaniu indeksu](docs/sql-pomiary.md) |
| `npm run benchmark:vectors` | [Pomiar ponownego użycia wektorów](docs/utrzymanie.md#ponowne-użycie-wektorów) z atrapą API przy równoległości 1, 6 i 24 |
| `npm run test:backup` | [Test kopii cyklicznych](docs/kopie.md) w osobnym projekcie Compose, wymaga Pythona 3.11+ i lokalnego obrazu pgvector |
| `npm run test:restore` | [Odtworzenie syntetycznej kopii PostgreSQL i materiałów](docs/odtwarzanie.md) w lokalnym Compose |
| `npm run test:e2e` | Działający panel z tą samą bazą, Chromium oraz zmienne `E2E_EMAIL` i `E2E_PASSWORD` testowego administratora |
| `npm run test:camofox` | Osobny test kontraktu w Dockerze z lokalną stroną i tymczasowym kluczem. [Wymagania i wariant VFS](docs/symulacja.md) |

Jeśli nie masz lokalnego Chromium, użyj `npx playwright install chromium`. W środowisku CI kolejność kroków określa [workflow](.github/workflows/ci.yml).

Po `npm run check` i `npm run test:integration` uruchom `npm start` na porcie zgodnym z `AUTH_URL`. W drugim terminalu możesz utworzyć osobnego administratora testowego i wykonać testy panelu.

```bash
(
set -e
export E2E_EMAIL="ci-$(openssl rand -hex 6)@example.test"
export E2E_PASSWORD="$(openssl rand -hex 24)"
printf '%s' "$E2E_PASSWORD" | npm run admin:create -- "$E2E_EMAIL"
npm run test:e2e
)
```

Konto pozostanie w bazie testowej. Wyniki poprzedniej weryfikacji i zakres niewykonanych prób opisuje [dokument odbioru](docs/odbior.md).
