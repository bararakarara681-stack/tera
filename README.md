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
