# Cykliczne kopie lokalne

[Utrzymanie](utrzymanie.md) / [Odtworzenie i wycofanie](odtwarzanie.md)

## Przygotowanie

[Skrypt](../scripts/backup.py) wymaga Linuksa, Pythona 3.11+, Docker Compose v2 oraz działających usług `postgres` i `web` z [konfiguracji projektu](../docker-compose.yml). Wykonuje polecenia w kontenerach. Nie wyłącza usług i nie zmienia `global_kill_switch`. Domyślnie nie ma aktywnego harmonogramu.

Wybierz osobny, szyfrowany system plików poza repozytorium. **Skrypt zapisuje dane jawnie.** Użytkownik kopii musi być właścicielem katalogu z prawami 0700. Zabezpiecz też katalog nadrzędny. Konto musi czytać konfigurację projektu i mieć dostęp do właściwego demona Docker. Dostęp do grupy `docker` praktycznie daje prawa administratora hosta.

Przykład dla wdrożenia w `/srv/proportio` i istniejącego konta `proportio`. Dopasuj ścieżki, użytkownika, grupę i ewentualne `COMPOSE_PROJECT_NAME` do rzeczywistej instancji. Przed pierwszą kopią sprawdź nazwę projektu i montowanie `media` pod `/app/storage`. Poniższe polecenia wykonaj wyłącznie na docelowym serwerze po uzgodnieniu zasad przechowywania danych.

```sh
cd /srv/proportio
sudo install -d -o proportio -g proportio -m 0700 /var/backups/proportio
sudo -u proportio env BACKUP_DIR=/var/backups/proportio python3 scripts/backup.py
```

## Włączenie i nadzór

Dostosuj [usługę](../ops/backup.service) i [timer](../ops/backup.timer). Nazwij je na serwerze wspólną, unikalną nazwą, np. `proportio-backup`. W usłudze ustaw `User`, `WorkingDirectory`, `BACKUP_DIR` i zgodne `RequiresMountsFor`. Timer domyślnie uruchamia kopię codziennie o 02:15 UTC. Zmień `OnCalendar` zgodnie z przyjętym RPO. `Persistent=true` po przerwie zleca pojedyncze zaległe uruchomienie. Usługi Compose muszą już być gotowe.

```sh
systemd-analyze calendar '*-*-* 02:15:00 UTC'
sudo install -m 0644 ops/backup.service /etc/systemd/system/proportio-backup.service
sudo install -m 0644 ops/backup.timer /etc/systemd/system/proportio-backup.timer
sudo systemctl daemon-reload
sudo systemctl enable --now proportio-backup.timer
systemctl list-timers proportio-backup.timer
journalctl -u proportio-backup.service
```

Wyłącz harmonogram przez `sudo systemctl disable --now proportio-backup.timer`. Aktywna kopia może się dokończyć. Monitoruj błędy jednostki, wiek ostatniej udanej kopii i wolne miejsce. Limit czasu usługi to godzina. Po błędzie sprawdź gotowość Compose, dostęp, pojemność i integralność materiałów. Ponów ręcznie przez `sudo systemctl start proportio-backup.service`. Nie ma automatycznego kasowania starszych kopii. Uzgodnij retencję również dla danych osobowych, dowodów i śladów.

## Zakres i kontrola

- `pg_dump -Fc` oraz wykaz ścieżek i SHA-256 z `project_photos` korzystają z tej samej migawki PostgreSQL. Następnie `tar` archiwizuje całe `/app/storage`. Skrypt odrzuca m.in. brakujące lub zmienione zdjęcia z migawki i dowiązania w archiwum.
- Wolumen jest odczytywany później. Może zawierać dodatkowe pliki. Ślady i dowody mogą niezależnie ulec zmianie. Jeśli wymagany jest jeden punkt czasu dla całego wolumenu, wstrzymaj zapisy i retencję przed kopią, pozostawiając dostęp do kontenera `web`. Przed wydaniem stosuj [procedurę wycofania](odtwarzanie.md).
- Blokada katalogu zapobiega równoległym kopiom do tego samego miejsca. Skrypt publikuje przez zmianę nazwy katalogu na `studio-<czas UTC>-<losowy sufiks>`. Pliki `database.dump`, `storage.tar` i `SHA256SUMS` mają prawa 0600. Katalogi `.partial-*` po przerwaniu są niekompletne. Sprawdź je ręcznie po upewnieniu się, że nie trwa zapis.
- W katalogu wybranej kopii wykonaj `sha256sum --check SHA256SUMS`. Sumy wykrywają uszkodzenia. Chroń manifest przed modyfikacją. Regularnie odtwarzaj wybraną kopię w odizolowanej sieci przez `pg_restore --exit-on-error` do pustej bazy z pgvector i rozpakowanie drzewa `storage/` do osobnego katalogu. Zablokuj wysyłkę przed startem aplikacji. Sprawdź prawa plików, liczności, zdjęcia, logowanie i kolejkę.
- Kopia pomija Redis, role klastra, konfigurację i sekrety. Zabezpiecz je osobno. Przechowuj też szyfrowaną kopię poza hostem. Awaria hosta może zniszczyć wszystkie lokalne wersje.

## Test syntetyczny

`bash scripts/backup-test.sh` wymaga też OpenSSL, narzędzi GNU, `flock` i lokalnego obrazu `pgvector/pgvector:pg16`. Tworzy osobny projekt Compose bez sieci i portów. Odtwarza testowy zrzut, sprawdza zawartość tar, uprawnienia, blokadę, zachowanie pierwszej kopii oraz odrzucenie uszkodzonego materiału. Usuwa tylko zasoby testowego projektu. Nie włącza timera.
