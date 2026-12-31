# Proportio Studio

[Dokumentacja systemu](docs/README.md) · [Plan realizacji](docs/superpowers/plans/2026-12-31-proportio-studio.md)

Etapy 1 i 2 obejmują panel zapytań o meble, logowanie, wprowadzanie ręczne, odbiór alertów, portfolio i zatwierdzanie ofert. Worker kwalifikuje leady i zapisuje wynik w PostgreSQL. Redis przechowuje sygnał życia workera. Publikacja i wysyłanie wiadomości pozostają poza tym etapem.

## Lokalny start od zera

Potrzebujesz Node.js 24, npm i Docker Compose v2. Z katalogu repozytorium wykonaj poniższe polecenia. Pomiń `env:init`, jeśli masz już skonfigurowany plik `.env`. Generator nie nadpisuje istniejących danych.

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

Uruchom w oddzielnych terminalach `npm run dev:worker` i `npm run dev:web`. Otwórz ścieżkę `/leads` na porcie 3000. Polecenie `curl -fsS http://localhost:3000/api/health` powinno zwrócić trzy wartości `true`. Brak sygnału workera przez 45 sekund skutkuje odpowiedzią HTTP 503. Ten test nie potwierdza połączenia z Discordem.

Alternatywnie po migracji i utworzeniu konta uruchom oba procesy przez `docker compose --profile app up -d --build`. Używaj jednego wariantu naraz. W sieci z prywatnym urzędem certyfikacji Dockerfile obsługuje przekazanie zaufanego pakietu CA jako sekretu BuildKit o nazwie `ca` na czas instalacji npm.

## Discord

Bez obu zmiennych Discorda aplikacja działa lokalnie bez bota. Aby podłączyć wydzielony kanał testowy, ustaw `DISCORD_BOT_TOKEN` i `DISCORD_CHANNEL_ID` w prywatnym środowisku workera, włącz Message Content Intent i dostęp do kanału, a następnie zrestartuj worker. Nie zapisuj tokenu w repozytorium.

Odbiornik czyta nowe wiadomości z pierwszą kartą. Nie pobiera historii ani późniejszych edycji. Sprawdź [przykłady i oczekiwane wyniki](docs/discord.md) na oczyszczonym zdarzeniu, w tym obecność adresu i karty w jednej wiadomości. W razie błędu zapisu odbiornik wykonuje do trzech prób. Po `DISCORD_INGEST_FAILED` porównaj listę ze źródłem i uzupełnij brakujące posty ręcznie. Odzyskiwanie rekordów `NEW` obejmuje tylko dane już zapisane w bazie.

## Etap 2 w panelu

Po aktualizacji wykonaj `npm ci`, `npm run db:migrate` i uruchom ponownie panel. Istniejący plik `.env` wystarczy do pracy lokalnej.

1. W `/portfolio` dodaj realizację. Wgraj zdjęcie JPG, PNG lub WebP do 10 MiB i 40 megapikseli. Wpisz widoczne cechy, np. „zaoblenia, skosy”. Zezwól na publikację tylko dla projektów z odpowiednią zgodą.
2. W `/leads` otwórz zapytanie do oceny. Jeśli brakuje wyceny klienta, uzupełnij jej granice w PLN. Istniejącej wyceny nie można zastąpić przez ponowne generowanie.
3. Wybierz **Przygotuj szkice**. Porównaj zakres, wycenę i zdjęcia. Przy edycji zachowaj tokeny. Po zmianie zdjęcia użyj w komentarzu widocznej cechy nowej realizacji. Sprawdź podgląd po podstawieniu wartości.
4. Wybierz **Zatwierdź ofertę**. Panel sprawdzi wersję, ceny, treść, wyłącznik i uprawnienia do zdjęć. W razie konfliktu ponownie oceń odświeżoną wersję. Status `QUEUED` oznacza trwały zapis w PostgreSQL. Na tym etapie nic nie trafia do Facebooka.

### Konfiguracja modeli

Bez `LLM_API_KEY` panel oznacza tryb lokalny. Stosuje szablony, reguły językowe, tagi i porównanie znormalizowanych komentarzy. Brak danych kontaktowych zastępuje testowymi wartościami `example.test` i `000 000 000`. Takich szkiców nie przeznaczaj do wysyłki.

Do integracji z OpenAI ustaw w prywatnym środowisku `LLM_API_KEY`, adres HTTPS `PORTFOLIO_URL` i numer `STUDIO_PHONE` (9 cyfr z opcjonalnym +48). Domyślne modele tekstowe i wizyjne oraz model wektorowy określa [.env.example](.env.example). Wymiar wektora wynosi 1536. Zrestartuj procesy, ponownie zindeksuj zdjęcia i wygeneruj oferty po zmianie trybu lub modelu. Błąd usługi nie powoduje cichego przejścia na szablony.

**Przepływ danych** — w trybie online przetworzone zdjęcia i opis realizacji są używane przez dostawcę modeli przy indeksacji, również przed dopuszczeniem zdjęcia do publikacji. Przed przesłaniem materiałów upewnij się, że studio ma do tego uprawnienia. Do generatora tekstów trafia ograniczony kontekst zlecenia. Cena jest wstawiana w kodzie. [Reguły walidacji](docs/oferta.md) dotyczą również edycji ręcznej.

Indeksowanie i przygotowanie szkiców odbywają się na żądanie w procesie web. Po błędzie indeksacji skorzystaj z przycisku **Indeksuj ponownie**. Pliki znajdują się w `storage/media/processed` lub w wolumenie Compose `media`. Przy zmianie sposobu uruchomienia przenieś też pliki i zachowaj ich nazwy. Wykonanie zadań przez worker należy do etapu 3.

## Testy

Pracuj na wydzielonej bazie testowej i testowej instancji Redis. Wyłącz zewnętrzne modele w środowisku testowym i w uruchomionym panelu. Testy API wykorzystują atrapy. Testy integracyjne używają ustawień z `.env`. Test przeglądarkowy tworzy syntetyczne zgłoszenie i pomija je z podaniem powodu.

| Polecenie | Zakres |
| --- | --- |
| `npm run check` | Biome, testy jednostkowe, produkcyjna kompilacja Next.js oraz kontrola typów obu procesów |
| `npm run test:integration` | Migracje muszą być zastosowane. Baza, role, ustawienia, Redis i odbiór alertów |
| `npm run test:e2e` | Działający panel z tą samą bazą, Chromium oraz zmienne `E2E_EMAIL` i `E2E_PASSWORD` konta testowego |

Jeśli nie masz lokalnego Chromium, użyj `npx playwright install chromium`. W środowisku CI kolejność kroków określa [workflow](.github/workflows/ci.yml).

## Etap 3 — symulacja kolejki

Po `npm ci` i `npm run db:migrate` uruchom jeden proces `DRY_RUN=true npm run dev:worker` zamiast zwykłego workera. Bez tej flagi obsługa kolejki pozostaje wyłączona. Symulacja korzysta z pustej atrapy i nie łączy się z Facebookiem. Na lokalnej bazie testowej zatwierdź ofertę i sprawdź w `/logs` wpisy `DRY_RUN_STARTED` i `DRY_RUN_DONE`. Nie potwierdzają one publikacji.

Co 15 sekund worker przekazuje do BullMQ do 100 zadań ze statusem `QUEUED`. Identyfikatorem zadania w Redisie jest UUID z PostgreSQL. Osobna tabela `task_dry_runs` pozwala rozpoznać ponowne dostarczenie bez zmiany statusu oferty. Po przerwaniu procesu wpis `STARTED` może pozostać bez wyniku. Tak jak `NEEDS_HUMAN` wymaga sprawdzenia przez operatora i blokuje automatyczne powtórzenie.

Administrator może wstrzymać i wznowić kolejkę w `/settings`. Wyłącznik blokuje też zatwierdzanie nowych ofert. Nie anuluje czynności, które już się rozpoczęły. Dziennik udostępnia ostatnie 100 zdarzeń administratorom i operatorom. Do testów integracyjnych i E2E używaj wydzielonej bazy i Redisa, bez równoległych procesów zmieniających ustawienia globalne.

### Pulpit, alarmy i dowody

Po migracji `0006_worker_alerts.sql` otwórz `/`. Pulpit pokazuje stan usług, wyłącznik i statystyki od północy w strefie Europe/Warsaw. Po odświeżeniu zobaczysz też maksymalnie 20 ostatnich symulacji o niepewnym wyniku lub pozostających w stanie `STARTED` dłużej niż pięć minut. To próg ostrzeżenia, bez automatycznego ponowienia.

Worker rejestruje awarię i powrót do działania w dzienniku. Trwałe alarmy dotyczą przekazywania zadań, wykonania symulacji i retencji. Alarm wykonania znika po zakończeniu kolejnego zadania BullMQ. Powiadomienia pozostają w panelu.

Dziennik `/logs` obsługuje parametry `level` i `lead` (UUID). Dla wpisów z `metadata_json.taskId` pokazuje dostępne dowody. Aktywny operator lub administrator może pobrać zrzuty `storage/evidence/<UUID zadania>/before.png` i `after.png` oraz archiwum `storage/traces/<UUID zadania>/trace.zip`. Symulacja nie tworzy zrzutów ani śladów przeglądarki. Używaj tylko oczyszczonych plików bez sekretów.

Po 90 dniach dla PNG i 14 dniach dla ZIP od ostatniej modyfikacji plik przestaje być dostępny przez API. Worker usuwa wygasłe pliki przy starcie i co godzinę. Inne nazwy, katalogi powiązane dowiązaniami i pliki z wieloma dowiązaniami pozostają poza obsługą.

### Etap 3 — kolejność symulacji i test Camofox

Po migracji `0007_business_sequence.sql` widok `ready_simulations` udostępnia komentarz firmowy dopiero po potwierdzonym odczycie. Wiadomość prywatna i komentarze ze zdjęciem wymagają potwierdzonego komentarza firmowego. Worker sprawdza zależności także po pobraniu zadania. Wynik `SKIPPED` lub `NEEDS_HUMAN` nie odblokowuje zależnych czynności. Symulacja zapisuje powód i wybranego nadawcę w `verification_json`. Brak przycisku DM daje `NO_MESSAGE_BUTTON` z `confirmed=false`.

Uruchom `npm run test:camofox` z katalogu projektu. Wymaga Dockera i OpenSSL. Skrypt tworzy tymczasowy kontener bez zewnętrznej sieci, z osobnym kluczem i lokalną stroną testową. Sprawdza kontrolę dostępu, dokumentację API, odczyt strony, PNG, zakres dozwolonych plików, przesłanie próbki oraz zamknięcie karty. Po teście usuwa kontener. Klient HTTP pozostaje oddzielony od workera symulacji. `DRY_RUN=true` używa syntetycznych obserwacji i nie otwiera Facebooka.

W środowisku z Dockerem VFS można użyć lokalnego, jednowarstwowego obrazu przygotowanego z tego samego wydania przez `CAMOFOX_TEST_IMAGE=tera-camofox-local:1.20.0 npm run test:camofox`, jeśli obraz jest dostępny. Weryfikacja w chmurze użyła manifestu linux/amd64 `sha256:c6f69747efe10f6a0cd2f23bc00fd9397377e205404a14ea1c151716dc2c4d67`. Statyczny widok `/docs/` zwracał HTTP 404. Test wymaga działającego `/openapi.json` i wykonuje operacje bezpośrednio na API.

## Etap 4 — harmonogram symulacji

Uruchom `npm run db:migrate` przed startem panelu i workera. W trybie `DRY_RUN=true` harmonogram działa automatycznie po zatwierdzeniu oferty. Administrator na `/accounts` widzi liczniki, stan każdego profilu, pierwszy termin i do 30 najbliższych zadań. Odśwież stronę po cyklu planowania (co 15 sekund). W `/logs` wybierz konto, aby sprawdzić zmiany i wykonanie zadań.

- Profil `business` zaczyna z limitem trzech komentarzy i dwóch DM dziennie. Pięć profili `child_01`–`child_05` jest wyłączonych. Włączenie wymaga potwierdzenia jawnego udziału. Domyślny limit to jeden komentarz ze zdjęciem dziennie na współpracownika.
- Etapy 0–1 korzystają z okna 08:30–20:30, etap 2 z 08:00–21:30. Godzina końcowa jest wyłączona. Dni liczone są według strefy Europe/Warsaw. Minimalny odstęp komentarzy jednego konta w tej samej rozpoznanej grupie wynosi odpowiednio 72 lub 48 godzin. Obowiązuje maksymalnie jeden komentarz współpracownika na konto i lead, do dwóch kont na lead na początkowym etapie i do trzech na etapie 2.
- Ustawienie limitu na zero wstrzymuje daną operację. Przydział pozostaje przypisany do konta. Po zmianie ustawień worker ponownie wyznacza termin. Nie przełącza zadania na inny profil po blokadzie. Sprawdź konto przed ręcznym przywróceniem. Przywrócenie nie powtarza automatycznie próby o niepewnym skutku.
- Widok `simulation_outcomes` pokazuje `PARTIAL_DONE`, gdy część zadań ukończono, a inne pominięto lub wymagają interwencji. Symulacje nie zmieniają rzeczywistego stanu leada ani liczników publikacji zdjęć.

Testy integracyjne i E2E zmieniają ustawienia kont. Uruchamiaj je w odizolowanej bazie syntetycznej z zatrzymanym workerem. Profile symulacji nie zawierają danych logowania do usług zewnętrznych.
