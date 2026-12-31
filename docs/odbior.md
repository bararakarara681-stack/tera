# Etapy, testy i gotowość do wdrożenia

[Dokumentacja](README.md) / [Szczegółowy plan realizacji](superpowers/plans/2026-12-31-proportio-studio.md)

## Zweryfikowany zakres

Po dodaniu pomiarów etapu 5 lokalnie przeszło 81 testów na danych syntetycznych. Kompilacja Next.js, kontrola typów i lint zakończyły się powodzeniem.

| Zestaw | Wynik | Przykład kontroli |
| --- | ---: | --- |
| `npm test` | 55 | [Wywołania modeli i błędy równoległych operacji](../tests/ai.test.ts) |
| `npm run test:integration` | 18 | [Rozliczenie ponowień i niepełnych pomiarów](../tests/integration/preparation.test.ts) |
| `npm run test:e2e` | 8 | [Ograniczenia raportu AI dla operatora](../tests/e2e/operator.spec.ts) |

W [teście pamięci wektorów](utrzymanie.md#ponowne-użycie-wektorów) przy 600 operacjach dla 60 różnych tekstów liczba wywołań atrapy spadła z 600 do 60. Wynik odpowiada powtarzalności testowych danych.

W [porównaniu SQL](sql-pomiary.md) indeks zachował zestaw 990 zdjęć. W jednej z lokalnych [prób odtworzenia](odtwarzanie.md) przywrócenie bazy i materiałów zajęło 1050 ms. Zweryfikowano sesję NextAuth, sumy kontrolne plików i zatrzymanie planisty.

We wcześniejszym etapie sprawdzono kontrakt Camofox 1.20.0 na stronie lokalnej. [Sposób uruchomienia](symulacja.md) opisuje ograniczenia tej próby. Testy profili symulacji nie obejmowały sześciu rzeczywistych sesji. Weryfikacja Discord Gateway, modeli online, publikacji, wiadomości i pilotażu pozostaje otwarta. Poniższe tabele opisują kryteria odbioru docelowego.

## Co pokazać po każdym etapie

| Etap | Demonstracja | Co blokuje dalsze wdrożenie |
| --- | --- | --- |
| 1. Fundament | Syntetyczny alert przechodzi przez PostgreSQL i trafia do chronionego `/leads`. Powtórzenie nie zmienia liczby leadów. | Dostęp bez sesji, utrata alertu, zła klasyfikacja lub drugi rekord. |
| 2. Oferta | Operator wybiera zdjęcie, edytuje DM i obserwuje blokadę niedozwolonej kwoty. | Wyciek do modelu, do treści lub do logów. Zdjęcie bez zgody. |
| 3. Konto firmowe | Kontrolowany przebieg od odczytu posta przez komentarz do wyniku DM. Dowody w `/logs`. | Zły nadawca, pominięta akceptacja, powtórzenie skutku lub brak kontroli wyłącznika. |
| 4. Harmonogram i konta | Zatrzymanie jednego profilu przy zachowaniu niezależności pozostałych. Na materiale testowym widoczne właściwe oznaczenie i zdjęcie. | Niepewny wynik, naruszenie limitu, brak uprawnień lub zasad jawnego udziału współpracowników. |
| 5. Pilotaż | Raport z obsługi pod nadzorem i udokumentowana decyzja administratora. | Niespełnione kryteria poniżej oznaczają pozostanie przy `SEMI_AUTO`. |

## Zestawy testowe

| Test | Przypadki i oczekiwania |
| --- | --- |
| `discord-parser.test.ts` | Oba [przykłady](przyklady/discord.json), URL w treści i w `embed.url`, warianty adresu, dodatkowe pola, przeliczenie zimowe i letnie. Koszt, cena i ich zakresy pozostają odrębne. |
| `financial-firewall.test.ts` | Sprawdź dokładny zbiór pól kontekstu i rzeczywiste żądanie wysyłane do atrapy modelu. Wstrzyknij wartość kosztu także w opisie, bez separatorów, z twardą spacją i w ręcznej edycji. Oczekuj blokady. Jedyny poprawny token daje dokładną wycenę. |
| `photo-matcher.test.ts` | Zaoblenia wygrywają z niezgodnym zdjęciem o wyższym wyniku tekstowym. Dwa zakresy dostają różne projekty i zdjęcia. Sprawdź 0,549, 0,55, 0,779 i 0,78 oraz ponowne użycie po 59 i 60 dniach. |
| Integracja bazy i kolejki | Równoległe dostawy, dwukrotna akceptacja, restart po zapisie do bazy, utrata blokady i zatrzymanie wyłącznikiem przed efektem. Jedna logiczna operacja, brak ponownej publikacji. |
| Panel i bezpieczeństwo | Operator nie zmienia trybu globalnego. Wygasła sesja blokuje odczyt. Wyjście poza katalog i dowiązanie poza nim są odrzucane. Retencja usuwa tylko przeterminowane dowody. |
| Pełna ścieżka w środowisku testowym | PL i EN, wykrycie autora, zakaz ofert, brak przycisku DM, PIN, już aktywna reakcja, niedostępna wzmianka, brak miniatury, częściowy sukces, awaria jednego konta i alarm. |

`dry_run` może potwierdzić plan działań i walidację, ale nie rzeczywistą publikację. Test rzeczywisty wymaga osobnego upoważnienia i kontrolowanego miejsca testowego. Po publikacji sprawdź niezależnie `commentVisible`, `mentionLinked` i `photoAttached`. Żaden wynik z atrapy nie wchodzi do wskaźników pilotażu.

## Kiedy rozważyć FULL_AUTO

- [ ] Przeprowadzono pilotaż 15–20 rzeczywistych zleceń pod nadzorem w `SEMI_AUTO`.
- [ ] Potwierdzono zero wycieków kosztów produkcji i zero błędnych kwot w wiadomościach.
- [ ] Co najmniej 95% prób wymagających oznaczenia i zdjęcia zakończyło się poprawnym linkiem **i** widocznym zdjęciem bez poprawki operatora.
- [ ] Wyłącznik zatrzymał oczekujące zadania, a symulowany błąd konta wywołał powiadomienie w skonfigurowanym kanale.
- [ ] Administrator sprawdził wyniki, uprawnienia i ograniczenia kanałów przed zmianą trybu.

Podaj licznik i mianownik. Dla 19 poprawnych prób z 20 wynik to 95%. Przy braku prób wynik pozostaje niezmierzony. Dla DM oddziel potwierdzone wysłania od `no_message_button`. Zmiana trybu nie wyłącza kontroli ceny, powtórzeń, zdjęć i sesji.

## Kwestie do rozstrzygnięcia przed implementacją

Poniższe propozycje uzupełniają luki lub rozbieżności specyfikacji. Właściciel danego etapu zatwierdza je przed włączeniem funkcji.

| Kiedy | Problem | Zalecane rozstrzygnięcie |
| --- | --- | --- |
| Przed migracją | Sam URL nie wypełnia obowiązkowych `job_title` i `job_description_clean`. | Formularz ręczny zbiera też tytuł, opis i dane do kwalifikacji. Zachowaj brak ceny jako brak. Wymagaj uzupełnienia przed DM. |
| Przed analizą | Wykryto kilka powodów zatrzymania, a `decision_reason` jest pojedyncze. | Pokaż główny powód w rekordzie i wszystkie przyczyny w historii. Brak lub błąd krytycznego pola kieruj do oceny. |
| Przed indeksacją | Wynik VLM zawiera flagi bez odpowiadających kolumn SQL. | Zapisz jawne cechy w `detected_features` i przetestuj mapowanie flag, np. `has_curved_elements` na `zaoblenia`. |
| Przed kolejką | Zależnie od fragmentu specyfikacji kolejna faza wymaga komentarza lub również zakończenia DM. | Poczekaj na komentarz i potwierdzony DM albo `no_message_button`. Przy PIN-ie wstrzymaj powiązaną sekwencję. |
| Przed ponowieniami | Trzy odstępy 30 s, 2 min i 8 min nie mieszczą się między trzema próbami. | Przy `max_attempts = 3` licz pierwsze wykonanie i dwa ponowienia po 30 s i 2 min. Nie dodawaj czwartego wykonania bez uzgodnienia. |
| Przed pilotażem | Domyślne wartości SQL są szersze od profilu początkowego. | Stosuj niższe limity i węższe okno [etapu 0–1](utrzymanie.md) do czasu zatwierdzonej zmiany. Sprawdź też telefon i adres portfolio na kontrolowanym podglądzie. |
| Przed produkcją | Brak polityki retencji rekordów leadów i pełnych kart Discorda. | Ustal z administratorem danych podstawę przetwarzania, zakres dostępu, terminy usuwania i obsługę żądań osób. |
