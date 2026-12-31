# Odtworzenie danych i wycofanie wydania

[Utrzymanie](utrzymanie.md) / [Plan wydania](superpowers/plans/2026-12-31-proportio-studio.md)

## Próba syntetyczna

W lokalnym środowisku testowym przygotuj zależności i `.env` według [README](../README.md). Wymagane są Linux z Bash, GNU date, tar, OpenSSL, Node.js 24 oraz działający lokalnie serwis Compose `postgres` z portem `127.0.0.1:55432`. Użytkownik Compose musi móc tworzyć bazy i rozszerzenia. W katalogu repozytorium wykonaj poniższe polecenie.

```sh
npm run test:restore
```

[Skrypt](../scripts/restore-drill.sh) tworzy dwie losowe bazy z `template0`, odbiera dostęp roli `PUBLIC` i używa prywatnego katalogu w `/tmp`. Pomija aplikacyjne `DATABASE_URL` i wolumen `media`. W pierwszej bazie stosuje migracje, włącza wyłącznik i wstawia syntetyczne dane. Zapisuje zdjęcia przez moduł portfolio. Wykonuje `pg_dump -Fc` oraz archiwum tar drzewa `storage`. Odtwarza kopie do drugiej bazy i osobnego katalogu. Czas w ms obejmuje utworzenie bazy docelowej, zmianę uprawnień, `pg_restore` i rozpakowanie plików. Przygotowanie i walidacja są poza pomiarem.

[Kontrola](../scripts/restore-check.ts) wymaga jednego użytkownika, leada i projektu, dwóch zadań i dwóch zdjęć. Weryfikuje SHA-256 każdego JPEG względem rekordu, logowanie przez NextAuth z CSRF i odczyt sesji w pamięci. Przy `global_kill_switch=true` planista musi zwrócić zero zadań mimo gotowego `BIZ_COMMENT`. Kod wyjścia 0 oznacza również udane sprzątanie. Po błędzie skrypt próbuje usunąć tylko utworzone bazy i katalog. Po przerwaniu przez SIGKILL lub utracie połączenia sprawdź ewentualne pozostałości `drill_<24 cyfry szesnastkowe>` i `/tmp/studio-restore.*`. Usuwaj wyłącznie zasoby przypisane do przerwanej próby.

Próba wykorzystuje wspólny serwer testowy i katalogi zastępujące wolumen. Nie sprawdza uprawnień montowania Docker, awarii całego hosta, przeglądarki, Redis, dostarczenia przez workera ani usług zewnętrznych. Wynik małej próby nie określa czasu przywrócenia produkcji. Z administratorem uzgodnij i zapisz maksymalną utratę zapisów (RPO) oraz dopuszczalny czas niedostępności (RTO) przed wdrożeniem.

## Próba wycofania na środowisku przedprodukcyjnym

1. Włącz `global_kill_switch`. Zatrzymaj przyjmowanie zapisów i przydzielanie zadań. Rozlicz trwające operacje i zatrzymaj workera. Zapisz identyfikatory poprzednich obrazów, wersję migracji oraz czas punktu przywracania.
2. Przy zatrzymanych zapisach wykonaj spójną kopię bazy i wolumenu materiałów. Zapisz liczności tabel i manifest SHA-256. Kopie i manifest przechowuj zaszyfrowane poza repozytorium, z kontrolą dostępu. Sprawdź odtworzenie w osobnej sieci, bazie i wolumenie przy odłączonych integracjach.
3. Zastosuj migracje i nowe obrazy. Sprawdź gotowość, logowanie, materiały i blokadę kolejki. W osobnej izolowanej instancji z atrapami wykonaj przebieg syntetyczny, zasymuluj awarię i potwierdź alarm.
4. Przy włączonym wyłączniku przywróć poprzednie obrazy zgodne ze schematem. Przy niezgodności zatrzymaj wdrożenie. Przed przełączeniem na odtworzoną parę bazy i materiałów zabezpiecz nowsze dane i uzyskaj zgodę administratora na konkretną utratę zapisów. Sprawdź ponownie wyłącznik, migracje, liczności, skróty, logowanie i zdrowie usług.
5. Porównaj stan kolejki, bazy i rzeczywiste efekty operacji rozpoczętych przed awarią. Nie ponawiaj zadań o niepewnym wyniku. Przekaż je operatorowi. Po akceptacji administratora wznów pracę w `SEMI_AUTO` i zapisz czasy oraz odstępstwa w [protokole](protokol.md).
