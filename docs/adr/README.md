# Decyzje architektoniczne Proportio Studio

Skrót rozdziału 2 specyfikacji technicznej v1.0. Numery 01–06 pochodzą ze specyfikacji. Poniższe decyzje określają projekt systemu. Wdrożenie wymaga osobnej weryfikacji.

| ID | Decyzja | Uzasadnienie i konsekwencje |
| --- | --- | --- |
| ADR-01 | Jedno repozytorium TypeScript, dwa procesy | Next.js App Router obsługuje panel i API. Worker Node.js utrzymuje połączenie z Discordem i obsługuje BullMQ z Redis 7. Oba procesy współdzielą kontrakty Zod i schemat PostgreSQL 16 z pgvector. |
| ADR-02 | Osobny kontener Camofox dla każdego konta | Oddzielne profile i wolumeny izolują sesje i awarie. Przed integracją sprawdź API użytej wersji względem założonej v1.20.0. |
| ADR-03 | Programowe rozdzielenie kosztu i oferty | Alert zawiera oba rodzaje danych. Buduj kontekst przez jawny wybór pól, waliduj wynik i dopiero potem podstawiaj kwotę oferty. |
| ADR-04 | Osobny wybór nadawcy komentarza i DM | Uprawnienia strony i handlowca różnią się. Weryfikuj nadawcę dla każdej czynności i zapisuj, który profil jej dokonał. |
| ADR-05 | Start w trybie nadzorowanym z globalnym wyłącznikiem | Przed rozważeniem pełnej automatyzacji wymagane są ocena 15–20 nadzorowanych zleceń, brak wycieków i błędów kwot, co najmniej 95% poprawnych oznaczeń ze zdjęciem oraz test wyłącznika i alertów. |
| ADR-06 | Meta Graph API dla ruchu przychodzącego na własnej stronie | Integracja jest przewidziana na późniejszy etap. Pierwszy etap przyjmowania leadów nie zależy od Graph API. |
| [ADR-07](07-pamiec-wektorow.md) | Pamięć wektorów w procesie | Powtarzające się żądania współdzielą wynik dla tej samej treści i wersji modelu. |
