# Pomiar przygotowania ofert w etapie 5

Cel obejmuje liczbę wywołań i szacunek kosztu AI na przygotowany lead według punktu 11 [planu](2026-12-31-proportio-studio.md). Testy używają wyłącznie atrap.

- [x] W `tests/ai.test.ts` sprawdzić dwa równoczesne przygotowania, brak danych rozliczeniowych i awarię dostawcy. Uruchomić `npm test -- tests/ai.test.ts` przed i po implementacji.
- [x] W `shared/model-usage.ts` izolować liczniki na czas jednej operacji. W `shared/ai.ts` zliczać próby HTTP oraz odczytać wyłącznie liczniki tokenów. Stawki z konfiguracji sprawdzać podczas startu.
- [x] W `shared/leads/approval.ts` objąć pomiarem przygotowanie od ekstrakcji zakresu do zapisu szkiców. Migracja 0010 zapisze wynik i czas próby bez treści. Sprawdzić błędy generowania i średnią dla powtórzeń w `tests/integration`.
- [x] Pokazać administratorowi agregat za 168 godzin w `src/app/page.tsx`. Uruchomić `npm run check`, `npm run test:integration` i `npm run test:e2e`. Udokumentować ograniczenia w `docs/utrzymanie.md`.
