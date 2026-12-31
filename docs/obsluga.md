# Obsługa leada

[Dokumentacja](README.md) / Przewodnik operatora

**Decyzja operatora dotyczy całego zestawu** — adresata, materiałów, wyceny i nadawcy. Jeśli któryś element budzi wątpliwości, zostaw lead do wyjaśnienia. Przycisk zatwierdzenia przekazuje pracę do kolejki. Potwierdzenie publikacji pojawia się osobno w logach.

## Przykład od alertu do decyzji

Klient szuka szafy pod skosem i zabudowy holu. Wymaga zaokrąglonych krawędzi, ale nie podał wymiarów. Bot sygnalizuje, że podobny wpis był już w grupie.

1. W `/leads` odfiltruj `AWAITING_APPROVAL` i otwórz szczegóły. Porównaj oryginalny post z powiązanym zgłoszeniem. Jeżeli studio już obsłużyło to samo zapytanie, wybierz **Pomiń** i zapisz powód.
2. Jeśli to osobne zlecenie, sprawdź zakres w strefie publikacji. Zdjęcie prostej szafy nie ilustruje obowiązkowych zaokrągleń. Wybierz **Podmień zdjęcie** lub **Przelicz AI**.
3. Sprawdź, czy DM wyjaśnia orientacyjny charakter wyceny i proponuje pomiar. W komentarzu publicznym nie może być ceny. Po edycji ponownie sprawdź wynik walidacji.
4. Po weryfikacji odbiorcy, regulaminu i prawa do kontaktu wybierz **Zatwierdź i uruchom**. Jeśli post zabrania ofert firmowych, obsługa kończy się pominięciem nawet po zatwierdzeniu.
5. W `/logs` sprawdź wynik komentarza i pole `dmState`. Przy braku przycisku wiadomości zadanie może być zakończone, chociaż klient nie otrzymał DM.

## Jak czytać szczegóły

| Strefa w `/leads/[id]` | Co sprawdzić |
| --- | --- |
| Wewnętrzna | Źródło, surowy alert, koszt i jego składniki, pewność kalkulacji, odległość, liczba komentarzy oraz sygnały powtórzenia |
| Publikacji | Wycenę klienta, zakres prac, wymagania obowiązkowe, wariant komentarza, DM i zdjęcia z oceną oraz uzasadnieniem |
| Historia zadań | Tożsamość nadawcy, termin, próby, przyczynę zatrzymania i dowody efektu |

Treść strefy wewnętrznej pozostaje w panelu. Ręczna zmiana szkicu podlega [tym samym kontrolom](oferta.md) co tekst modelu.

## Dlaczego lead czeka

| Warunek w ustawieniach startowych | Wynik |
| --- | --- |
| Ten sam adres kanoniczny | System rozpoznaje istniejący lead i nie uruchamia kolejnej sekwencji. |
| Klasa poza `Pewny lead`, wiek powyżej 24 h albo znana odległość powyżej 200 km od Radomska | `SKIPPED` z powodem. Równość z limitem wieku lub odległości jest dopuszczalna. |
| Ostrzeżenie o powtórzeniu albo podobny post w grupie | `AWAITING_APPROVAL` z powodem `POSSIBLE_GROUP_DUPLICATE`. |
| Niska pewność lub górna granica wyceny co najmniej dwa razy większa od dolnej | Domyślnie `AWAITING_APPROVAL` z powodem `LOW_PRICE_CONFIDENCE`, także w `FULL_AUTO`. |
| Zdjęcie wymaga oceny lub treść nie przeszła kontroli | Sprawdź wskazany materiał. Wadliwy tekst wymaga poprawy przed wysyłką. |
| Wszystkie kontrole zaliczone | `SEMI_AUTO` czeka na decyzję. `FULL_AUTO` dopuszcza zakolejkowanie. |

Wyłącznik globalny wstrzymuje nowe działania. Oddzielnie obowiązują godziny pracy, limity kont i odstęp między działaniami w grupie. Samo upłynięcie czasu nie zastępuje wymaganej zgody.

## Stany leada

```mermaid
flowchart TD
    NEW --> ANALYZING
    ANALYZING -->|Poza kryteriami| SKIPPED
    ANALYZING -->|Wymagana decyzja| AWAITING_APPROVAL
    AWAITING_APPROVAL -->|Odrzucenie| SKIPPED
    AWAITING_APPROVAL -->|Zgoda| QUEUED
    ANALYZING -->|FULL_AUTO po kontrolach| QUEUED
    QUEUED --> IN_PROGRESS
    IN_PROGRESS -->|Zakaz ofert| SKIPPED
    IN_PROGRESS -->|Potrzebna interwencja| NEEDS_HUMAN
    IN_PROGRESS -->|Błąd trwały| FAILED
    IN_PROGRESS -->|Część zadań zakończona| PARTIAL_DONE
    IN_PROGRESS -->|Zadania zakończone| DONE
```

`AWAITING_APPROVAL` oznacza ocenę oferty. `NEEDS_HUMAN` oznacza problem wykonawczy, np. z sesją konta. Przy `PARTIAL_DONE` sprawdź każde nieukończone zadanie z osobna. Przed ponowieniem sprawdź, czy efekt jest już widoczny. [Procedury interwencji](utrzymanie.md) opisują, kiedy bezpiecznie wznowić pracę.
