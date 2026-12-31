# Słownik Proportio Studio

| Pojęcie | Znaczenie |
| --- | --- |
| Alert | Wiadomość z Discorda z kanału `#grupa`. Treść wskazuje post, pierwszy embed opisuje zapytanie. |
| Lead | Zapytanie o meble na wymiar przypisane do kanonicznego URL posta. Może też pochodzić z ręcznie dodanego URL. |
| Duplikat | Ten sam `canonical_post_url`. Kolejny alert nie tworzy leada ani następnej sekwencji działań. |
| Możliwy duplikat | Ostrzeżenie w alercie lub podobny post pod innym URL. Wymaga oceny operatora. |
| Koszt produkcji | Wewnętrzna kalkulacja studia wraz z jej składnikami i poziomem pewności. |
| Wycena klienta | Orientacyjny przedział cenowy dla klienta. Pochodzi z osobnych pól i jest wstawiany do DM przez kod. |
| `ClientSafeLeadContext` | Zbiór dozwolonych danych opisujących zlecenie, przygotowany dla modelu generującego tekst. |
| Realizacja | Projekt z portfolio. Jeden projekt może mieć wiele zdjęć. Wymagania obowiązkowe ograniczają wybór przed oceną podobieństwa. |
| `AWAITING_APPROVAL` | Lead oczekuje na decyzję operatora, np. z powodu niepewnej wyceny. |
| `NEEDS_HUMAN` | Obsługa konta lub zadania wymaga interwencji człowieka. Pozostałe konta mogą kontynuować pracę. |
| Symulacja zadania | Próba obsługi kolejki z atrapą wykonania. Wynik w `task_dry_runs` dotyczy wyłącznie symulacji i nie oznacza realizacji oferty. |
| Profil symulacji | Konto firmowe lub współpracownika z osobnym stanem, blokadą i limitami. Nie przechowuje sesji przeglądarki. |
| Rezerwacja | Konto i termin przypisane zadaniu w harmonogramie. Worker sprawdza uprawnienia i limit ponownie przed próbą. |
| Koszt AI na przygotowany lead | Szacunkowy koszt wszystkich wywołań przy generowaniu szkiców w okresie podzielony przez liczbę różnych leadów z udanym przygotowaniem przez AI w tym okresie. |
