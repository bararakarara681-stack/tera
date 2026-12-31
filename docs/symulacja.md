# Kolejka i harmonogram symulacji

[Dokumentacja](README.md) · [Uruchomienie](../README.md) · [Panel i API](api.md)

## Jak uruchomić symulację

Po `npm ci` i `npm run db:migrate` uruchom jeden proces `DRY_RUN=true npm run dev:worker` zamiast zwykłego workera. Bez tej flagi obsługa kolejki pozostaje wyłączona. Symulacja korzysta z syntetycznych obserwacji i nie łączy się z Facebookiem. Na lokalnej bazie testowej zatwierdź ofertę i sprawdź w `/logs` wpisy `DRY_RUN_STARTED` i `DRY_RUN_DONE`. Nie potwierdzają one publikacji.

Co 15 sekund worker przekazuje do BullMQ do 100 zadań, dla których spełniono zależności i nadszedł termin. Identyfikatorem zadania w Redisie jest UUID z PostgreSQL. Osobna tabela `task_dry_runs` pozwala rozpoznać ponowne dostarczenie bez zmiany statusu oferty. Po przerwaniu procesu wpis `STARTED` może pozostać bez wyniku. Tak jak `NEEDS_HUMAN` wymaga sprawdzenia przez operatora i blokuje automatyczne powtórzenie.

Administrator może wstrzymać i wznowić kolejkę w `/settings`. Wyłącznik blokuje też zatwierdzanie nowych ofert. Nie anuluje czynności, które już się rozpoczęły. Dziennik udostępnia ostatnie 100 zdarzeń administratorom i operatorom. Do testów integracyjnych i E2E używaj wydzielonej bazy i Redisa, bez równoległych procesów zmieniających ustawienia globalne.

## Pulpit, alarmy i dowody

Otwórz `/`. Pulpit pokazuje stan usług, wyłącznik i statystyki od północy w strefie Europe/Warsaw. Po odświeżeniu zobaczysz też maksymalnie 20 ostatnich symulacji o niepewnym wyniku lub pozostających w stanie `STARTED` dłużej niż pięć minut. To próg ostrzeżenia, bez automatycznego ponowienia.

Worker rejestruje awarię i powrót do działania w dzienniku. Trwałe alarmy dotyczą przekazywania zadań, wykonania symulacji i retencji. Alarm wykonania znika po zakończeniu kolejnego zadania BullMQ. Powiadomienia pozostają w panelu.

Dziennik `/logs` obsługuje parametry `level`, `account` (kod profilu) i `lead` (UUID). Dla wpisów z `metadata_json.taskId` pokazuje dostępne dowody. Aktywny operator lub administrator może pobrać zrzuty `storage/evidence/<UUID zadania>/before.png` i `after.png` oraz archiwum `storage/traces/<UUID zadania>/trace.zip`. Symulacja nie tworzy zrzutów ani śladów przeglądarki. Używaj tylko oczyszczonych plików bez sekretów.

Po 90 dniach dla PNG i 14 dniach dla ZIP od ostatniej modyfikacji plik przestaje być dostępny przez API. Worker usuwa wygasłe pliki przy starcie i co godzinę. Inne nazwy, katalogi powiązane dowiązaniami i pliki z wieloma dowiązaniami pozostają poza obsługą.

## Zależności i test Camofox

Po migracji `0007_business_sequence.sql` widok `ready_simulations` udostępnia komentarz firmowy dopiero po potwierdzonym odczycie. Wiadomość prywatna i komentarze ze zdjęciem wymagają potwierdzonego komentarza firmowego. Worker sprawdza zależności także po pobraniu zadania. Wynik `SKIPPED` lub `NEEDS_HUMAN` nie odblokowuje zależnych czynności. Symulacja zapisuje powód i wybranego nadawcę w `verification_json`. Brak przycisku DM daje `NO_MESSAGE_BUTTON` z `confirmed=false`.

Uruchom `npm run test:camofox` z katalogu projektu. Wymaga Dockera i OpenSSL. Skrypt tworzy tymczasowy kontener bez zewnętrznej sieci, z osobnym kluczem i lokalną stroną testową. Sprawdza kontrolę dostępu, dokumentację API, odczyt strony, PNG, zakres dozwolonych plików, przesłanie próbki oraz zamknięcie karty. Po teście usuwa kontener. Klient HTTP pozostaje oddzielony od workera symulacji. `DRY_RUN=true` używa syntetycznych obserwacji i nie otwiera Facebooka.

W środowisku z Dockerem VFS można użyć lokalnego, jednowarstwowego obrazu przygotowanego z tego samego wydania przez `CAMOFOX_TEST_IMAGE=tera-camofox-local:1.20.0 npm run test:camofox`, jeśli obraz jest dostępny. Weryfikacja w chmurze użyła manifestu linux/amd64 `sha256:c6f69747efe10f6a0cd2f23bc00fd9397377e205404a14ea1c151716dc2c4d67`. Statyczny widok `/docs/` zwracał HTTP 404. Test wymaga działającego `/openapi.json` i wykonuje operacje bezpośrednio na API.

## Konta i harmonogram

Uruchom `npm run db:migrate` przed startem panelu i workera. W trybie `DRY_RUN=true` harmonogram działa automatycznie po zatwierdzeniu oferty. Administrator na `/accounts` widzi liczniki, stan każdego profilu, pierwszy termin i do 30 najbliższych zadań. Odśwież stronę po cyklu planowania (co 15 sekund). W `/logs` wybierz konto, aby sprawdzić zmiany i wykonanie zadań.

- Profil `business` zaczyna z limitem trzech komentarzy i dwóch DM dziennie. Pięć profili `child_01`–`child_05` jest wyłączonych. Włączenie wymaga potwierdzenia jawnego udziału. Domyślny limit to jeden komentarz ze zdjęciem dziennie na współpracownika.
- Etapy 0–1 korzystają z okna 08:30–20:30, etap 2 z 08:00–21:30. Godzina końcowa jest wyłączona. Dni liczone są według strefy Europe/Warsaw. Minimalny odstęp komentarzy jednego konta w tej samej rozpoznanej grupie wynosi odpowiednio 72 lub 48 godzin. Obowiązuje maksymalnie jeden komentarz współpracownika na konto i lead, do dwóch kont na lead na początkowym etapie i do trzech na etapie 2.
- Ustawienie limitu na zero wstrzymuje daną operację. Przydział pozostaje przypisany do konta. Po zmianie ustawień worker ponownie wyznacza termin. Nie przełącza zadania na inny profil po blokadzie. Sprawdź konto przed ręcznym przywróceniem. Przywrócenie nie powtarza automatycznie próby o niepewnym skutku.
- Widok `simulation_outcomes` pokazuje `PARTIAL_DONE`, gdy część zadań ukończono, a inne pominięto lub wymagają interwencji. Symulacje nie zmieniają rzeczywistego stanu leada ani liczników publikacji zdjęć.

Testy integracyjne i E2E zmieniają ustawienia kont. Uruchamiaj je w odizolowanej bazie syntetycznej z zatrzymanym workerem. Profile symulacji nie zawierają danych logowania do usług zewnętrznych.

## Dlaczego zadanie czeka?

| Objaw | Co sprawdzić |
| --- | --- |
| `QUEUED` bez wpisu wykonania | Sprawdź sygnał workera na pulpicie i wartość `DRY_RUN` w procesie workera. Sprawdź też wyłącznik w `/settings`. |
| Zadania nie ma wśród 30 najbliższych | Sprawdź wynik poprzedniego kroku w `/logs`. Lista w `/accounts` obejmuje zadania ze spełnionymi zależnościami i ma limit 30 pozycji. |
| Zadanie ma opis „Bez terminu” | Po kolejnym cyklu sprawdź stan konta, potwierdzenie udziału i dostępny limit. Dla zdjęcia sprawdź zgodę projektu oraz deklarację współpracy w szkicu. |
| Termin przypada na kolejny dzień | Sprawdź okno pracy, liczbę prób i wcześniejsze rezerwacje. Zmiana czasu w Polsce przesuwa odpowiednik godziny lokalnej w UTC. |
| `NEEDS_HUMAN` na koncie | Administrator sprawdza przyczynę w `/logs`, usuwa ją, potwierdza interwencję w `/accounts` i zapisuje stan. Pozostałe aktywne profile mogą kontynuować własne zadania. |
| `PARTIAL_DONE` | Sprawdź historię konkretnego leada. Wynik zbiorczy oznacza co najmniej jedną ukończoną próbę oraz co najmniej jedną pominiętą lub wymagającą interwencji. |

### Przykład kontroli wyłącznika

Na syntetycznych danych w `/settings` wybierz **Wstrzymaj kolejkę**. Na pulpicie powinno pojawić się ostrzeżenie. W `/logs` wybierz poziom `SECURITY` i sprawdź wpis `KILL_SWITCH_ON`. Po zakończeniu testu wybierz **Wznów kolejkę** i sprawdź `KILL_SWITCH_OFF`. W środowisku współdzielonym najpierw ustal, czy wyłącznik nie był już aktywny z powodu incydentu.

## Pomiary

Po migracji `0009_simulation_metrics.sql` operator i administrator widzą na pulpicie podsumowanie ostatnich 168 godzin według czasu zakończenia. Próby `DONE`, `SKIPPED` i `NEEDS_HUMAN` tworzą wspólną próbkę. Odsetek interwencji to udział `NEEDS_HUMAN` w tej próbce. Próby bez wyniku nadal sprawdzaj w sekcji „Do sprawdzenia”.

| Pomiar | Granice |
| --- | --- |
| Opóźnienie startu | Od ostatniego zaplanowanego terminu do zgłoszenia gotowości do wykonania po inspekcji. Worker zapisuje różnicę w `lateness_ms` przed zastąpieniem terminu czasem używanym do kontroli limitów. |
| Czas wykonania | Od zapisu `STARTED` do zapisu wyniku według zegara PostgreSQL. Obejmuje sprawdzenie blokad i obsługę wyniku. |

Percentyle wyznacza PostgreSQL przez `percentile_disc`. Przykładowo p95 równe 120 ms oznacza, że co najmniej 95% prób zajęło najwyżej 120 ms. Puste pomiary opóźnienia sprzed migracji są pomijane. Wartość zero oznacza start w terminie.

### Benchmark offline

Uruchom `npm run benchmark` po instalacji zależności i uruchomieniu testowego PostgreSQL z pgvector. Użytkownik z `DATABASE_URL` musi mieć prawo tworzenia baz i instalowania rozszerzeń z migracji. Użyj lokalnej instancji z Compose. Skrypt zakłada losową bazę `bench_…`, sprawdza jej nazwę przed załadowaniem danych i usuwa ją przy zakończeniu. Po wymuszonym przerwaniu procesu sprawdź, czy baza testowa pozostała na serwerze.

Każdy z trzech przebiegów używa tego samego czasu kwalifikacji i 100 wariantów jednego syntetycznego alertu z różnymi identyfikatorami. Każdy alert trafia do systemu dwukrotnie. Skrypt wymaga dokładnie 100 leadów i 100 klasyfikacji. Dla każdego leada dobiera dwa różne projekty z 1000 wpisów zdjęć, sprawdza szkic `BIZ_DM` i wymaga odrzucenia próby dodania kosztu wewnętrznego.

Każdy wiersz JSON zawiera liczebność, p50 i p95 w milisekundach dla przyjęcia z klasyfikacją (`intakeMs`), ponownej dostawy (`replayMs`) oraz lokalnego przygotowania i walidacji szkicu ze zdjęciami (`prepareMs`). Błąd zatrzymuje CI. Czasy są informacyjne. Test wykorzystuje metadane zdjęć i lokalne szablony. Nie mierzy odczytu plików, kosztu dostawcy AI, decyzji człowieka ani publikacji.
