# Protokół odbioru wydania

[Dokumentacja](README.md) / [Kryteria gotowości](odbior.md) / [Plan prac](superpowers/plans/2026-12-31-proportio-studio.md)

Szablon dla jednego wydania. Wypełnioną kopię przechowuj w chronionym miejscu. W publicznym repozytorium pozostaw wyłącznie wzór. Do czasu potwierdzenia wyników przyjmuj status **niezweryfikowane**.

| Dane wydania | Wartość |
| --- | --- |
| Wersja kodu, obrazów i migracji | — |
| Środowisko, okres obserwacji i tryb | — |
| Wersje modeli, szablonów i konfiguracji | — |
| Osoba prowadząca i zatwierdzająca | — |
| Zakres wyłączony i powody | — |

## Dowody

Dla każdej pozycji wybierz wynik „zaliczone”, „niezaliczone” lub „niewykonane”. Wskaż rodzaj testu (atrapa, integracja kontrolowana, pilotaż) i odnośnik do chronionego raportu. Wynik z atrapy nie potwierdza zgodności platformy.

| Kontrola | Wynik | Rodzaj testu i dowód |
| --- | --- | --- |
| Parser, deduplikacja i klasyfikacja obu alertów | — | — |
| Role, dostęp do dowodów i retencja | — | — |
| Ochrona kosztów, ręczna edycja i cena końcowa | — | — |
| Zgody na zdjęcia i jakość dopasowania | — | — |
| Zatwierdzanie wersji i odporność na ponowienie | — | — |
| Właściwy nadawca, wynik komentarza i DM | — | — |
| Izolacja kont, godziny i limity | — | — |
| Zatrzymanie globalne i powiadomienia | — | — |
| Przywrócenie kopii oraz wycofanie wersji | — | — |

## Porównanie pomiarów

Dla czasu i kosztu podaj jednostki, liczebność próby oraz identyczne warunki porównania. Przy wskaźnikach zapisuj liczbę zdarzeń i liczbę wszystkich kwalifikujących się prób. Brak prób oznacz jako „nie zmierzono”.

| Miara | Przed | Po | Wniosek |
| --- | --- | --- | --- |
| Czas od alertu do szkicu, p50 i p95 | — | — | — |
| Czas oczekiwania w kolejce bez planowych opóźnień | — | — | — |
| Koszt modeli na przygotowany lead | — | — | — |
| Trafność zdjęć i częstość korekt operatora | — | — | — |
| Błędne rozpoznania duplikatów | — | — | — |
| Liczba powtórzonych efektów zewnętrznych | — | — | — |
| Czas odtworzenia i utracony zakres danych | — | — | — |

## Decyzja o trybie pracy

- Liczba rzeczywistych leadów pod nadzorem / zakres pilotażu 15–20 — …
- Wycieki kosztów / błędne wyceny w DM — …
- Potwierdzone wysłania DM / brak możliwości kontaktu / niepotwierdzone wyniki — …
- Poprawne oznaczenia ze zdjęciem bez korekty / wszystkie wymagane próby — …
- Test wyłącznika i dostarczenie powiadomienia — …
- Otwarte ryzyka, warunki wycofania i odpowiedzialna osoba — …
- Decyzja administratora, data i uzasadnienie — wstrzymać, pozostać przy `SEMI_AUTO` albo dopuścić `FULL_AUTO` w określonym zakresie.
