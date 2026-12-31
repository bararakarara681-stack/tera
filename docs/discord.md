# Discord i deduplikacja

[Dokumentacja](README.md) / Kontrakt wejściowy

Worker odbiera `MessageCreate` wyłącznie z `DISCORD_CHANNEL_ID` przypisanego do `#grupa`. Odczytuje treść i pierwszy embed, czyli kartę z danymi zapytania. Pomija zwykłe wiadomości bez danych leada. Jeśli alert bota nie daje się rozpoznać, rejestruje `DISCORD_PARSER_ERROR` bez publikowania jego treści.

## Przykład testowy

Dane opisują fikcyjne zapytanie z [przewodnika operatora](obsluga.md). Identyfikatory są symboliczne, a fragment pokazuje tylko pola istotne dla przykładu.

```json
{
  "content": "https://facebook.com/groups/101/posts/202/?ref=test",
  "embeds": [{
    "title": "Pewny lead: Szafa pod skosem i zabudowa holu",
    "description": "Potrzebne zaokrąglone krawędzie. Post wklejony dwukrotnie.",
    "fields": [
      {"name": "Rodzaj mebli", "value": "Pakiet kilku pomieszczeń"},
      {"name": "Podsumowanie zlecenia", "value": "Wymagane zaoblenia. Brak wymiarów."},
      {"name": "Data posta", "value": "12.01.2026, 10:15"},
      {"name": "Sugerowana wycena dla klienta:", "value": "12 000–24 000 zł"}
    ]
  }]
}
```

Przy teście kwalifikacji ustaw zegar na kilka minut po publikacji. Inaczej filtr wieku może przesłonić sprawdzaną regułę.

| Pole `DiscordLeadPayload` | Oczekiwany wynik |
| --- | --- |
| `canonicalPostUrl` | `https://www.facebook.com/groups/101/permalink/202/` |
| `leadTier` oraz `jobTitle` | `Pewny lead` oraz `Szafa pod skosem i zabudowa holu` |
| `jobDescriptionClean` | `Potrzebne zaokrąglone krawędzie.` |
| `duplicateWarning` | `true`. To sygnał do oceny, a nie dowód istnienia rekordu. |
| `postPublishedAt` | `2026-01-12T09:15:00Z` po przeliczeniu z `Europe/Warsaw` |
| `estimatedPriceMin`, `estimatedPriceMax`, `priceSpreadRatio` | `12000`, `24000`, `2.00`. Próg ręcznej oceny jest włącznie z wartością graniczną. |

## Reguły normalizacji

- Szukaj adresu najpierw w `message.content`, następnie w `embed.url`. Dopuszczaj host `facebook.com` z opcjonalnym `www.` i ścieżki grupowe `posts` lub `permalink`. Z identyfikatorów grupy i posta zbuduj adres kanoniczny bez parametrów śledzących.
- Rozdziel tytuł przy pierwszym dwukropku. Zachowaj kolor karty i klasę do filtrów wewnętrznych. Z opisu usuń zdanie o powtórzeniu, zachowując wymagania klienta.
- Przy dopasowaniu etykiet pól stosuj NFKC, małe litery, redukcję odstępów i usunięcie końcowego dwukropka. Nieznane pola zapisz w `extraFieldsJson`. Surowa karta trafia do `rawEmbedJson`.
- Dla kwot obsłuż zwykłe i twarde spacje (`U+00A0`, `U+202F`) oraz separatory `-`, `–`, `—`. Rozpiętość to `estimatedPriceMax / estimatedPriceMin`. Przy braku poprawnej dodatniej podstawy nie wyliczaj ilorazu ani nie zgaduj ceny.
- Datę `DD.MM.YYYY, HH:mm` interpretuj w strefie `Europe/Warsaw` z uwzględnieniem czasu letniego. W kontrakcie wyjściowym używaj ISO UTC.

## Dokąd trafiają pola

| Źródło | Pola i przeznaczenie |
| --- | --- |
| Rodzaj mebli, lokalizacja, grupa i podsumowanie | `furnitureType`, `location`, `groupName`, `jobSummary`, `missingDetailsNote`. Po oczyszczeniu mogą opisywać zlecenie. |
| Sugerowana wycena dla klienta | `estimatedPriceRaw` oraz granice w PLN. Jedyna podstawa kwoty w DM. |
| Koszt produkcji i składniki kosztu | `productionCostRaw`, `productionCostMin`, `productionCostMax`, `productionConfidence`, `costBreakdownRaw`. Wyłącznie dla studia i kontroli wycieku. |
| Odległość, komentarze i data | `distanceKm`, `distanceOrigin`, `initialCommentsCount`, `postPublishedAt`. Filtry i diagnostyka. |
| Identyfikatory, kolor, metadane i pola dodatkowe | Śledzenie źródła i diagnostyka. Do generatora trafia tylko [jawnie dozwolony zestaw](oferta.md). |

## Dwa rodzaje powtórzeń

**Identyczny post.** Ograniczenia unikalności na `canonical_post_url` i `discord_message_id` chronią też przed równoczesnymi dostawami. Powtórzenie przykładu z `permalink` zamiast `posts` nie tworzy drugiego leada ani zadań.

**Podobny post.** Dla nowego adresu porównaj wpisy z ostatnich 24 h z tej samej grupy i lokalizacji. Podobieństwo opisu co najmniej 0,85 dla wektorów **lub** 0,70 dla trigramów wystarcza do wskazania `possible_duplicate_of_lead_id`. Samo ostrzeżenie w opisie również wystarcza do zatrzymania leada do oceny.

Przy dodawaniu ręcznym `discord_message_id` pozostaje puste. Obowiązuje ten sam adres kanoniczny i kontrola duplikatów. Sposób uzupełniania brakujących danych opisano w [kwestiach do rozstrzygnięcia](odbior.md).

## Co pokazują zrzuty z Discorda

Pierwszy alert widać na dwóch kolejnych ujęciach. Drugie odsłania dalszą część składników kosztu i początek kolejnego wpisu. Zrzuty potwierdzają wygląd karty, ale nie pokazują struktury zdarzenia Discord Gateway. Przed podłączeniem produkcji porównaj mapowanie z oczyszczonym zdarzeniem z kanału testowego, zwłaszcza obecność URL w treści i w karcie.

[Przypadki testowe JSON](przyklady/discord.json) zawierają `message` i oczekiwany podzbiór pól `expected`. Liczby i identyfikatory są fikcyjne. W obu testach ustaw `DISCORD_CHANNEL_ID=100`.

| Przypadek | Znaczenie dla parsera |
| --- | --- |
| `pakiet` | Jeden alert rozciąga się na dwa ekrany. Łamanie linii przez telefon nie tworzy kolejnych pól. Zachowaj wszystkie pozycje, łącznie z ostatnią kwotą przybliżoną. Usuń z opisu całą notatkę o duplikacie z godzinami. |
| `powtorzony-prefiks` | Widoczny początek to „Potencjalny lead: Potencjalny lead (niepewne): moduły DIY…”. Dalsza część ekranu jest ucięta. Test używa wymyślonej końcówki, opisu i pustej listy pól. Nie wywodź z niego kosztu, klasy koloru ani pewności kalkulacji. |

**Proponowane rozszerzenie parsera.** Po pierwszym rozdzieleniu tytułu usuń tylko kolejny identyczny, rozpoznany prefiks klasy z opcjonalnym dopiskiem „(niepewne)” i dwukropkiem. Zachowaj oryginał w danych wewnętrznych oraz każdy dalszy dwukropek należący do treści zlecenia. Nie przypisuj `productionConfidence` na podstawie tytułu. Zapisz klasę `Potencjalny lead` do analizy. Przy domyślnej liście klas wynik kwalifikacji to `SKIPPED` bez publikacji.

### Jak sprawdzić każdą przyczynę zatrzymania

W pełnym alercie ze zrzutów jednocześnie występują ostrzeżenie o powtórzeniu, niska pewność i szeroki przedział wyceny. Sam status oczekiwania nie dowodzi, że wszystkie reguły zadziałały. W poniższych wariantach zacznij od syntetycznego przypadku `pakiet`, użyj pustej bazy, zamrożonego zegara i symulacji `FULL_AUTO` bez wysyłki. Pozostałe warunki uznaj za spełnione.

| Zmiana w danych wejściowych | Oczekiwanie po kwalifikacji |
| --- | --- |
| Bez zmian | Odnotuj oba powody, `POSSIBLE_GROUP_DUPLICATE` i `LOW_PRICE_CONFIDENCE`. |
| Wysoka pewność, wycena 12 000–18 000 zł | Pozostaje tylko powód związany z duplikatem. |
| Usuń zdanie o powtórzeniu, wycena 12 000–18 000 zł | Niska pewność samodzielnie zatrzymuje ofertę. |
| Usuń zdanie o powtórzeniu i ustaw wysoką pewność | Rozpiętość równa 2,00 samodzielnie zatrzymuje ofertę. |
| Usuń zdanie o powtórzeniu, ustaw wysoką pewność i wycenę 12 000–18 000 zł | Brak obu powodów. Można przejść do dalszej oceny. W `SEMI_AUTO` operator nadal zatwierdza materiały. |

Każdy wariant przelicz z pól wejściowych. Ręczne ustawianie gotowych flag ominęłoby test normalizacji.
