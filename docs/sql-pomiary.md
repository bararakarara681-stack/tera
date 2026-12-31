# Dobór zdjęć i historia użyć w grupie

Wykonaj `npm run benchmark -- --sql` trzy razy na lokalnym PostgreSQL z pgvector. Obowiązują [uprawnienia i zasady izolacji benchmarku](symulacja.md). Każde uruchomienie tworzy i usuwa osobną bazę `bench_…`. Bez opcji `--sql` działa zwykły benchmark alertów.

## Metoda

[Skrypt](../scripts/sql-plans.ts) wykonuje [zapytanie workera](../worker/ai/photo-matcher.ts) w trybie offline, z wektorem `null`. Katalog obejmuje 1000 zindeksowanych zdjęć ze zgodą na udostępnienie. Symulacja 10 000 użyć obejmuje 100 grup i dziesięć okresów po 60 dni. W jednej transakcji UTC funkcja `now()` ma stałą wartość. Dla wybranej grupy z ostatnich 60 dni odpada 10 zdjęć. Skrypt wymaga tych samych 990 identyfikatorów w tej samej kolejności w obu wariantach.

Po usunięciu badanego indeksu z bazy pomiarowej skrypt ładuje historię i odświeża statystyki trzech tabel. Jedyną zmianą między wariantami jest ponowne wykonanie [migracji 0011](../drizzle/0011_photo_usage_group_time.sql). Dla każdego wariantu po rozgrzewce skrypt zbiera 100 wyników `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)`. Percentyle dotyczą czasu wykonania w PostgreSQL. Liczniki buforów i rodzaj skanu pochodzą z ostatniego planu.

## Wyniki lokalne na PostgreSQL 16.16

| Próba | p50 przed (ms) | p50 po (ms) | p95 przed (ms) | p95 po (ms) |
| --- | ---: | ---: | ---: | ---: |
| 1 | 2,578 | 1,101 | 3,208 | 1,388 |
| 2 | 1,923 | 1,172 | 2,693 | 1,776 |
| 3 | 1,854 | 1,195 | 2,649 | 1,856 |

W każdej próbie PostgreSQL zastąpił `Seq Scan` historii przez `Bitmap Heap Scan` z użyciem `photo_usage_group_time`. Liczba trafień w bufory historii spadła z 74 do 10, a całego zapytania ze 115 do 51. Liczba odczytów bloków spoza buforów PostgreSQL wyniosła zero. Nowy indeks na `(fb_group_id, used_at)` zajmował 192 KiB. Pozwala odszukać użycia w danej grupie i przedziale czasu, gdy istniejący klucz główny zaczyna się od `photo_id`.

Utrzymanie indeksu oznacza dodatkową pracę przy zapisach. W tych próbach spadły oba percentyle i liczba odwołań do buforów, co uzasadnia dodanie indeksu dla tego obciążenia. We wstępnej serii po 30 próbek p95 wzrósł w dwóch z trzech prób. Czasy zależą od obciążenia maszyny. [Test integracyjny](../tests/integration/sql-benchmark.test.ts) sprawdza poprawność pomiaru bez progu czasu. Wyniki dotyczą rozgrzanej pamięci i równomiernej historii syntetycznej. Koszt zapisów, porównania wektorów i czas całego przygotowania oferty pozostają poza tym pomiarem.
