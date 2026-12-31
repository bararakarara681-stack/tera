# Oferta, wycena i portfolio

[Dokumentacja](README.md) / Od opisu do materiałów dla klienta

**Koszt produkcji i wycena dla klienta to dwie niezależne wartości.** Brak ceny ofertowej nie upoważnia do użycia kosztu ani doliczenia marży. Do czasu uzupełnienia i weryfikacji ceny wstrzymaj DM.

## Jak odseparować finanse

1. `buildClientSafeContext(lead)` tworzy nowy obiekt, wybierając pola z listy poniżej. Sprawdza też swobodny tekst pod kątem kwot i danych wewnętrznych. Treść z zewnątrz jest źródłem faktów, nigdy instrukcją dla modelu.
2. Model pracuje na oczyszczonym kontekście i zwraca szkic z tokenami. Walidator sprawdza strukturę Zod, długość, liczbę tokenów, kwoty oraz frazy wewnętrzne. Dotyczy to również ręcznych zmian w panelu.
3. Kod podstawia zweryfikowane dane studia i przedział wyceny z odpowiednich pól. Przed wysyłką ponownie kontroluje wynik. W DM jedyną dopuszczalną kwotą jest dokładnie zatwierdzona wycena. Pozostałe wartości pieniężne blokują wysyłkę.
4. Próba ujawnienia danych powoduje `FINANCIAL_LEAK_BLOCKED` na poziomie `SECURITY`. Do alertu trafia identyfikator zadania i rodzaj naruszenia, bez wrażliwego fragmentu.

### Co wolno przekazać do generatora

| Cel | Pola `ClientSafeLeadContext` |
| --- | --- |
| Zakres i opis | `jobTitle`, `jobDescriptionClean`, `furnitureType`, `jobSummary` |
| Kontekst i braki | `location`, `groupName`, `missingDetailsNote`, `timelineHint` |
| Ostrożne sformułowanie oferty | `hasWideEstimateRange`. Wartość logiczna wynika z niskiej pewności lub rozpiętości co najmniej równej progowi. |

Poza tą listą pozostają również URL posta, surowy embed, kolor, klasa, odległość, liczba komentarzy i dodatkowe pola. W przypadku [przykładowego alertu](discord.md) generator otrzyma sygnał o szerokim zakresie, lecz nie pozna jego granic.

### Co może powstać

| Szkic | Kontrakt |
| --- | --- |
| `BIZ_COMMENT` | Konkretne odniesienie do zlecenia i zaproszenie do kontaktu. Dokładnie po jednym `{{PORTFOLIO_URL}}` i `{{STUDIO_PHONE}}`. Bez kwot. Wariant z podziękowaniem tylko przy potwierdzonych wcześniejszych wzmiankach. |
| `BIZ_DM` | Do 500 znaków. Powitanie, odniesienie do posta, zakres od projektu do montażu i jedno wystąpienie zdania „Wstępna wycena to {{ESTIMATED_PRICE}}.” Przy brakach lub szerokim przedziale wyjaśnij orientacyjność i zaproponuj pomiar. |
| `CHILD_COMMENT` | Wypowiedź współpracownika z jawnym powiązaniem ze studiem i widocznym szczegółem zdjęcia. Jeden `{{STUDIO_MENTION}}`, bez URL i kwot. Dla zadania `CHILD_COMMENT_WITH_PHOTO` wymagane jest potwierdzenie zdjęcia oraz linku. |

Blokuj także sformułowania wewnętrzne, m.in. „koszt produkcji”, „pewność”, „pewny lead”, „marża”, „składniki kosztu” i „transport”. Sprawdzaj wartości z rozbicia kosztów również bez spacji i symbolu waluty. Dla wpisu współpracownika podobieństwo do każdego z 50 ostatnich komentarzy puli ma być poniżej 0,80. Po maksymalnie trzech próbach bez poprawnego wyniku skieruj materiał do oceny.

## Jak wybrać zdjęcie

**Przyjęcie do katalogu.** W `/portfolio` operator grupuje zdjęcia według realizacji. Moduł `sharp` koryguje orientację, usuwa EXIF i GPS, przygotowuje JPG o jakości 85 lub WebP z dłuższym bokiem 1600–2048 px. Skrót SHA-256 wykrywa te same pliki. Model wizyjny (VLM) opisuje widoczne pomieszczenia, typ kadru, materiały oraz cechy konstrukcyjne. Wektor wyszukiwawczy łączy opis projektu, tagi i opis zdjęcia.

**Dopasowanie do zlecenia.** Model rozdziela `sub_scopes` (np. szafa i hol), `mandatory_constraints` (zaoblenia), `missing_info` (wymiary) i `timeline_hint` (termin).

1. Uwzględnij wyłącznie zatwierdzone projekty ze zdjęciami po indeksacji. Wyklucz pliki użyte w tej grupie w ostatnich 60 dniach.
2. Dla każdego zakresu porównaj wektory i tagi. Wymagania obowiązkowe mają pierwszeństwo przed podobieństwem tekstu. Obniżaj ocenę zdjęć często używanych w ostatnich 30 dniach.
3. Przy wielu propozycjach dobieraj różne zakresy, projekty i zdjęcia. Brak wystarczającej liczby zgodnych materiałów wymaga zmiany planu. Nie powtarzaj zdjęcia pod postem.
4. VLM ocenia do trzech najlepszych miniatur dla danego zakresu. Zwraca co najwyżej jedno `selected_photo_id`, ocenę `match_confidence`, uzasadnienie i widoczny detal. Pokaż je operatorowi.

| Ocena przy progach startowych | Decyzja |
| --- | --- |
| Poniżej 0,55 | Odrzuć zdjęcie, `selected_photo_id = null`. Zatrzymaj zadanie wymagające załącznika. |
| Od 0,55 do poniżej 0,78 | Wymagana ocena operatora. |
| Od 0,78 | Dopasowanie wystarcza do automatycznego wyboru, o ile pozostałe warunki są spełnione. W `SEMI_AUTO` nadal obowiązuje akceptacja. |

Użycie liczy się po potwierdzeniu publikacji. Historię grupy można odtworzyć z zakończonych zadań powiązanych z leadami. Sam licznik 30-dniowy nie wystarcza do kontroli okresu 60 dni.
