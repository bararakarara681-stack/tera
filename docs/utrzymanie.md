# Wdrożenie i utrzymanie

[Dokumentacja](README.md) / Konfiguracja i interwencje

[Instrukcja uruchomienia projektu](../README.md) opisuje dostępny plik Compose, migracje i konfigurację. Poniższe wymagania dotyczą także przyszłych etapów, w tym modeli i przeglądarek.

## Kolejność uruchamiania docelowych usług

1. **Dane.** Przygotuj trwałe wolumeny dla PostgreSQL 16 z pgvector i Redis 7 z hasłem oraz AOF. Sprawdź gotowość bazy, zastosuj migracje i utwórz pierwsze konto administratora. Zweryfikuj zgodność wymiaru wektorów z modelem.
2. **Panel.** Uruchom `web` za odwrotnym proxy HTTPS. Szkic przewiduje mapowanie panelu tylko na `127.0.0.1:3000`. Sprawdź logowanie i odmowę dostępu do danych bez sesji.
3. **Worker.** Sprawdź połączenie z bazą, Redisem i Discord Gateway. Wyślij syntetyczny alert na wydzielony kanał testowy w ramach autoryzowanego testu. Jeden rekord w `/leads` i brak zadań publikacji potwierdzają pierwszy etap.
4. **Modele.** Skonfiguruj generowanie tekstu, analizę zdjęć i wektory. Sprawdź indeksację jednego zdjęcia z prawem do wykorzystania i kontrolę treści w `dry_run`.
5. **Przeglądarki.** Najpierw zweryfikuj `camofox-biz`, następnie osobno każdą wymaganą instancję współpracownika. W `/api/health` sprawdź stan zależności oraz aktualność sygnału workera. Sprawdź także działanie alertu po symulowanej awarii.

W aktualnej wersji `SEMI_AUTO` wymaga akceptacji operatora. `DRY_RUN=true` włącza [symulację](symulacja.md). Bez tej flagi obsługa BullMQ pozostaje wyłączona. Do testów bez usług zewnętrznych pozostaw puste ustawienia Discorda i modeli.

## Konfiguracja według odpowiedzialności

| Obszar | Nazwy zmiennych i kontrola |
| --- | --- |
| Baza i kolejki | `DATABASE_URL`, `REDIS_URL`. Konfiguracja kontenerów obejmuje `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` i `REDIS_PASSWORD`. |
| Sesje panelu | `AUTH_SECRET`, `NEXTAUTH_URL`, `SETTINGS_ENCRYPTION_KEY`. Klucz po dekodowaniu hex lub base64 ma 32 bajty. |
| Discord | `DISCORD_BOT_TOKEN`, `DISCORD_CHANNEL_ID`. Włącz `Guilds`, `GuildMessages`, `MessageContent` i dostęp do wybranego kanału. |
| Powiadomienia | `ALERTS_WEBHOOK_URL` lub para `TELEGRAM_BOT_TOKEN` i `TELEGRAM_CHAT_ID`. Oddziel kanał operacyjny od źródła leadów. |
| Modele | `LLM_API_KEY`, `LLM_TEXT_MODEL`, `LLM_VISION_MODEL`, `EMBEDDING_MODEL`, `EMBEDDING_DIM`. Przy zmianie modelu wektorowego zaplanuj ponowną indeksację. |
| Camofox | `CAMOFOX_ENDPOINT_BIZ`, `CAMOFOX_ENDPOINT_CHILD_01` do `CAMOFOX_ENDPOINT_CHILD_05`. Osobne losowe `CAMOFOX_ACCESS_KEY` dla HTTP i `CAMOFOX_API_KEY` dla operacji cookies. |
| Łączność kont | `PROXY_{BIZ,C01..C05}_{HOST,PORT,USER,PASS}` oznacza rodziny zmiennych. Każde konto ma własną konfigurację. W panelu pokazuj tylko etykietę. |

Sekrety wstrzykuj z magazynu sekretów lub lokalnego, ignorowanego pliku środowiska do właściwego procesu. Waliduj obecność i format przy starcie, raportuj tylko nazwy. Nie zapisuj haseł Facebooka. Logowanie i weryfikacja tożsamości odbywają się ręcznie przez chroniony dostęp VNC.

## Izolacja i zgodność Camofox

- Przypnij `ghcr.io/jo-inc/camofox-browser:1.20.0`. Każde konto ma swój profil w `/home/camofox/.camofox`, osobny wolumen oraz dostęp do potrzebnych materiałów tylko do odczytu. Zweryfikuj uprawnienia UID 1000 i wyłącz publiczne raporty przez `CAMOFOX_CRASH_REPORT_ENABLED=false`.
- Zostaw port 9377, bazę i Redis w prywatnej sieci kontenerów bez mapowania na hosta. Ogranicz ruch zaporą. Worker potrzebuje wyjścia do Discorda i API modeli, a kontenery przeglądarek do swoich usług sieciowych. Sama sieć z `internal: true` odetnie wymagany ruch.
- Sprawdź `GET /health` i pobierz specyfikację przez `GET /openapi.json`. Obraz 1.20.0 zwraca 404 dla statycznego widoku `/docs/`. Endpoint zrzutu zwraca bezpośrednio PNG. Potwierdź nagłówek autoryzacji, pobieranie drzewa dostępności i zrzutu, upload oraz zmienną katalogu uploadu. W wydaniu 1.20.0 użyj `CAMOFOX_UPLOADS_DIR` i nagłówka `Authorization: Bearer <klucz>`. Przetestuj odmowę dostępu bez klucza i próbę odczytu spoza katalogu.
- Przy `POST /tabs` ustaw rejestrowanie przebiegu na pierwszej karcie sesji. Odświeżaj widok po każdej zmianie interfejsu. Zamykaj kartę po zakończeniu. Weryfikuj sesję, właściwy profil i wynik każdej operacji w wersjach PL oraz EN.

## Limity z projektu

Zakresy w tabeli to założenia wdrożeniowe. W panelu obowiązują etapy 0, 1 i 2. Administrator może obniżyć dzienny limit komentarzy lub DM do zera. Bieżące wartości startowe podaje [przewodnik symulacji](symulacja.md). Obsługa reakcji pozostaje w planie.

| Parametr | Etap konta 0–1 | Etap konta 2+ |
| --- | --- | --- |
| Komentarze ze zdjęciem na konto współpracownika dziennie | 1–2 | 3–4 |
| Reakcje na konto współpracownika dziennie | 5–8 | 12–15 |
| DM konta firmowego dziennie | 2–3 | 5–8 |
| Komentarze firmowe dziennie | 3–5 | 8–12 |
| Konta współpracowników na lead | 1–2 | 1–3 |
| Minimalny odstęp w tej samej grupie | 72 h | 48 h |
| Okno `Europe/Warsaw` | 08:30–20:30 | 08:00–21:30 |

To górne ograniczenia operacyjne. Działania wymagają uprawnień, jawności powiązań i zgodności z zasadami platformy. W razie braku podstaw do kontaktu pomiń działanie. Limity nie gwarantują dopuszczalności publikacji.

## Reakcja na incydent

**Gdy zagrożonych jest więcej zadań, administrator włącza `global_kill_switch`.** Sprawdź także czynności już rozpoczęte. Wyłącznik nie cofa wcześniejszych publikacji. Przed wznowieniem ustal zakres incydentu, usuń przyczynę, odtwórz błąd w teście i sprawdź oczekujące zadania.

| Objaw lub kod | Działanie i warunek wznowienia |
| --- | --- |
| `FINANCIAL_LEAK_BLOCKED` | Zatrzymaj wysyłkę. Sprawdź pochodzenie pola, zrekonstruuj problem na syntetycznych danych i zweryfikuj poprawiony szkic. |
| `DISCORD_PARSER_ERROR` | Porównaj oczyszczony format z kontraktem. Po poprawce odtwórz zdarzenie i sprawdź brak duplikatu. |
| `ACCOUNT_NEEDS_HUMAN` | Zatrzymaj tylko dotknięte konto. Przy logowaniu, CAPTCHA, 2FA, checkpointach lub blokadzie nie ponawiaj automatycznie. Po ręcznej interwencji sprawdź sesję przed przywróceniem `ACTIVE`. |
| `dmState = blocked_by_pin` | `NEEDS_HUMAN`. Weryfikację PIN-u pozostaw właścicielowi konta. |
| `dmState = no_message_button` | Zadanie `DONE` bez wysyłki i bez ponawiania. W statystykach nie licz go jako dostarczonej wiadomości. |
| `MENTION_OR_UPLOAD_FAILED` | Przed publikacją maksymalnie dwie próby. Bez pewnego linku lub miniatury wstrzymaj zadanie. Po niejednoznacznej publikacji sprawdź dowody zamiast ponawiać. |
| `CAMOFOX_UNHEALTHY` | Po ponad 2 minutach niedostępności sprawdź usługę, klucz, zasoby i sieć. Potwierdź gotowość oraz stan sesji. |
| `503` przy otwarciu karty | Respektuj `Retry-After`, maksymalnie trzy próby. Przy przejściowym błędzie odczytu stosuj rosnące odstępy. Nie powtarzaj zapisu o nieznanym skutku. |

**Dowody.** Udostępniaj wyłącznie uprawnionym użytkownikom pliki z `storage/evidence` i `storage/traces`. Sprawdź rzeczywistą ścieżkę i przynależność do katalogu także po rozwiązaniu dowiązań. ZIP zwracaj jako załącznik. Worker usuwa ślady starsze niż 14 dni i zrzuty starsze niż 90 dni. Przetestuj harmonogram usuwania oraz brak sekretów w logach.

## Koszt przygotowania oferty

Administrator widzi na pulpicie wyniki prób ukończonych w ciągu ostatnich 168 godzin. Pomiar zaczyna się po walidacji kontekstu i obejmuje ekstrakcję zakresu, dopasowanie zdjęć, tworzenie szkiców oraz zapis wyniku. Mediana, p95 i udział błędów uwzględniają próby lokalne i próby z modelami. Odrzucenie przed rozpoczęciem generowania, czas decyzji operatora, ręczne edycje i indeksowanie zdjęć pozostają poza pomiarem.

Opcjonalna zmienna `AI_RATES_USD_PER_MILLION` zawiera stawki w USD za milion tokenów wejścia i wyjścia według nazw modeli wysyłanych w żądaniach. Przykład używa fikcyjnych nazw i stawek testowych.

```dotenv
AI_RATES_USD_PER_MILLION='{"model-testowy":{"input":2,"output":6},"wektory-testowe":{"input":0.2,"output":0}}'
```

Wstaw aktualne stawki z umowy dla modeli tekstu, obrazu i wektorów. Dla wektorów ustaw `output` na 0. Zrestartuj procesy po zmianie. Pusta zmienna pozwala mierzyć wywołania bez wyceny. Błędna struktura lub ujemna stawka zatrzymuje start. Cennik nie jest przesyłany do modeli.

Wartość w USD to szacunek. System mnoży liczbę tokenów przez stawki obowiązujące na początku próby, bez oddzielnych rabatów za pamięć podręczną. Zmiana cennika nie przelicza historii. Raport dzieli koszt wszystkich zarejestrowanych prób w okresie, łącznie z nieudanymi i powtórzonymi, przez liczbę różnych leadów z co najmniej jedną udaną próbą z AI. Jeśli choć jednemu wywołaniu brakuje stawki lub danych o użyciu, panel ukrywa średnią. Przy braku udanych przygotowań z AI średnia również pozostaje pusta.

Tabela `offer_preparations` zawiera identyfikator leada, czas ukończenia i trwania, wynik, liczniki wywołań i tokenów oraz szacunkową kwotę w milionowych częściach USD. Usunięcie leada usuwa pomiary. Zapis odbywa się po zakończeniu próby. Awaria procesu lub błąd zapisu może pozostawić lukę w raporcie. Przy `PREPARATION_METRICS_UNAVAILABLE` sprawdź migracje i połączenie z bazą. Nie ponawiaj generowania tylko z powodu błędu pomiarów.

## Próby przed wydaniem

- [Pomiar zapytania do historii zdjęć](sql-pomiary.md) opisuje wpływ indeksu na plan i czas odczytu.
- [Cykliczne kopie](kopie.md) opisują przygotowanie prywatnego katalogu, usługę systemd i test odrzucenia uszkodzonych danych.
- [Odtworzenie danych i wycofanie wydania](odtwarzanie.md) opisuje izolowaną próbę odtworzenia PostgreSQL i materiałów oraz kroki wymagające środowiska przedprodukcyjnego.

W [CI](../.github/workflows/ci.yml) raporty JSON z Vitest i Playwright muszą wykazać przynajmniej jeden zaliczony test jednostkowy, integracyjny i przeglądarkowy w każdym z odpowiednich zestawów. Raporty trafiają do tymczasowego katalogu runnera. Po testach CI buduje obrazy `tera-web` i `tera-worker`, oznacza je identyfikatorem `GITHUB_SHA` i sprawdza ich obecność. Obrazy pozostają lokalne dla zadania CI. Wdrożenie i trwałe przechowywanie wersji wymagają oddzielnej konfiguracji.

## Ponowne użycie wektorów

Po migracji [0012](../drizzle/0012_embedding_reuses.sql) administrator widzi na pulpicie liczbę ponownych użyć wektorów podczas generowania szkiców w ostatnich 168 godzinach. Wcześniejsze próby mają licznik równy zero. Uwzględniamy trafienia w pamięci i wykorzystanie wyników trwających żądań. Do wywołań AI i kosztu liczymy tylko żądania faktycznie zainicjowane przez daną próbę.

- `EMBEDDING_CACHE_TTL_SECONDS` przyjmuje całkowitą liczbę sekund od 0 do 86400. Domyślna wartość to 900. Wartość 0 wyłącza przechowywanie i współdzielenie wyników.
- `EMBEDDING_CACHE_VERSION` pozwala rozdzielić wersje modelu o tej samej nazwie. Zwiększ ją przy zmianie wersji pod dotychczasowym aliasem. Zrestartuj procesy po zmianie konfiguracji. Przy zmianie modelu ponownie zindeksuj portfolio. Klucz w pamięci nie aktualizuje wektorów utrwalonych w PostgreSQL.

[ADR-07](adr/07-pamiec-wektorow.md) opisuje zasady przechowywania. Polecenie `npm run benchmark:vectors` porównuje tryb wyłączony i włączony z atrapą API. Każdy wariant działa w osobnym procesie. Przy równoległości 1, 6 i 24 test wymaga poprawnych wyników dla wszystkich 600 żądań i dokładnie 60 wywołań w trybie włączonym, bo każdy z 60 tekstów występuje 10 razy. Czas i największa zaobserwowana po partii wielkość sterty są informacyjne. Test nie mierzy ruchu produkcyjnego ani pamięci procesów przeglądarek.
