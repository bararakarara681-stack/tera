# ADR-07. Pamięć wektorów w procesie

**Status** — przyjęta w etapie 5.

## Kontekst

Generowanie szkiców i sprawdzanie podobieństwa komentarzy mogą wielokrotnie żądać wektora tej samej treści. Każde wywołanie usługi ma koszt, a ponowne użycie wektora innego modelu może zmienić wynik dopasowania.

## Decyzja

Każdy proces utrzymuje do 512 wpisów w pamięci. Klucz to SHA-256 z uporządkowanej listy zawierającej nazwę modelu, wersję konfiguracji, wymiar i dokładny tekst. Dwa wywołania tego samego klucza współdzielą trwające żądanie, dopóki wpis pozostaje w pamięci. Po zakończeniu zostają skrót, wektor i czas ważności. Każdy odbiorca dostaje kopię wektora. Błędne odpowiedzi, w tym zerowy wektor, są odrzucane.

Ważność liczymy od uzyskania poprawnej odpowiedzi. Odczyt nie wydłuża ważności. Wygasły wpis jest zastępowany przy następnym żądaniu jego klucza. Przy braku miejsca wypada wpis najdawniej używany. Restart procesu usuwa wszystkie wpisy.

## Konsekwencje

Nie ma wspólnej pamięci pomiędzy procesami ani gwarancji usunięcia z RAM dokładnie po upływie czasu ważności. Wektor jest pochodną treści. Nie eksportujemy wpisów do Redis ani logów. Do bazy trafia liczba ponownych użyć przy przygotowaniu oferty. Wywołanie i koszt zapisuje próba, która rozpoczęła żądanie. Połączenie równoległych operacji wymaga tej samej konfiguracji dostawcy dla procesu. Przy rozdzieleniu środowisk lub klientów z różnymi poświadczeniami trzeba rozdzielić również pamięć.

Pamięć obejmuje wyłącznie wektory. Sprawdzenie uprawnień, cech zdjęć, historii użycia i walidacja treści obowiązują przy każdym przygotowaniu. Tryb offline odrzuca wywołanie modelu przed odczytem wpisów.
