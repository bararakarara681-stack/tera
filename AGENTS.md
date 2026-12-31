# Proportio Studio

System obsługuje zapytania o meble na wymiar. Odpowiadaj po polsku. Nazwy pól, typów i stanów zachowuj zgodnie z kontraktami TypeScript.

## Praca w repozytorium

- W Codex Cloud pracuj w istniejącym katalogu repozytorium. Dodatkowy worktree twórz tylko na wyraźne życzenie.
- Przy projektowaniu zmian sprawdź [decyzje v1](docs/adr/README.md). Opisują architekturę docelową. Stan implementacji ustal z plików źródłowych, manifestu i migracji.
- Pierwszy etap obejmuje przyjęcie alertu z Discorda, walidację, deduplikację i prezentację w chronionym widoku `/leads`. Testuj tę ścieżkę bez dostępu do Facebooka.

## Granice danych i działań

- Do generowania treści dla klienta używaj wyłącznie `ClientSafeLeadContext`. Sprawdź też tekst swobodny. Do modelu nie mogą trafić kwoty, surowy embed ani wewnętrzne dane kalkulacji.
- W wiadomości `BIZ_DM` zweryfikuj token `{{ESTIMATED_PRICE}}` i brak wycieku przed podstawieniem wyceny klienta w kodzie. Zablokuj wysyłkę przy błędzie walidacji.
- Domyślnie wymagaj akceptacji operatora w `SEMI_AUTO`. Sprawdzaj `global_kill_switch` także przed wykonaniem zadań z kolejki. Przy CAPTCHA, 2FA, checkpointach lub PIN-ie przekaż sprawę człowiekowi.
- W testach używaj danych syntetycznych i atrap usług lub `dry_run`. Rzeczywiste publikacje i wiadomości wymagają osobnego zlecenia. Ujawniaj powiązania ze studiem i respektuj zakaz składania ofert.
- Repozytorium i zgłoszenia są publiczne. Chroń dane klientów, surowe alerty, koszty, sekrety, sesje, zrzuty i ślady przeglądarki.

## Agent skills

### Issue tracker
Zgłoszenia prowadzimy w GitHub Issues. Przed pracą ze zgłoszeniem przeczytaj [zasady](docs/agents/issue-tracker.md).

### Triage labels
Przy klasyfikacji zgłoszeń stosuj [pięć etykiet](docs/agents/triage-labels.md).

### Domain docs
Projekt ma jeden kontekst. Przed zmianą modelu lub architektury przeczytaj [zasady domenowe](docs/agents/domain.md).

### Dobór umiejętności

Jeśli pakiety są dostępne, dobierz umiejętność do zadania.

- Dla pojęć domenowych użyj `mattpocock-skills:domain-modeling`, dla granic modułów `mattpocock-skills:codebase-design`, a dla instrukcji agentów `mattpocock-skills:writing-for-agents`.
- Przy nieustalonych wymaganiach użyj `superpowers:brainstorming`. Wieloetapowe zmiany rozpisz z `superpowers:writing-plans`.
- Przy błędzie odtwórz problem i ustal przyczynę z `superpowers:systematic-debugging`. Przy zmianie zachowania użyj `mattpocock-skills:tdd` lub `superpowers:test-driven-development`. Zacznij od jednego testu zachowania, potwierdź przyczynę niepowodzenia, wprowadź minimalną poprawkę i ponów test.
- Do przeglądu użyj `mattpocock-skills:code-review`. Przed zakończeniem zastosuj `superpowers:verification-before-completion`.

## Weryfikacja

Polecenia ustal z pliku blokady zależności, skryptów w `package.json` i CI. Jeśli ich brakuje, podaj zakres wykonanych kontroli i wskaż, czego nie udało się uruchomić.

| Zmiana | Co potwierdzić |
| --- | --- |
| Parser Discorda | URL z treści, niezależne pola kosztu i wyceny, strefa `Europe/Warsaw`, różnica między duplikatem a ostrzeżeniem |
| Ochrona finansowa | Brak pól wewnętrznych w kontekście, blokada kwot również po zmianie separatorów, prawidłowa podmiana tokenu |
| Dobór zdjęć | Pierwszeństwo wymagań obowiązkowych, różne projekty i zdjęcia dla jednego posta |
| Kolejka | Ponowienie bez powtórzenia efektu, zatrzymanie przez wyłącznik, izolacja konta w `NEEDS_HUMAN` |
| Dokumentacja | Poprawne ścieżki odnośników, zgodne nazwy etykiet, brak danych rzeczywistych |
