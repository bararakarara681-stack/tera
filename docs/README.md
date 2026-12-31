# Proportio Studio • obsługa zapytań o meble na wymiar

**Jak przejść od posta w grupie do sprawdzonej oferty?** System zbiera zapytania z Discorda, wykrywa powtórzenia i przygotowuje treść oraz zdjęcia realizacji. Operator widzi, z czego wynika propozycja, i decyduje, czy można ją wysłać. Koszty produkcji pozostają w studiu.

> **Status** — etapy 1 i 2 działają lokalnie. [Uruchomienie i testy](../README.md) obejmują panel, przetwarzanie syntetycznych alertów, portfolio i akceptację wersjonowanych ofert. Rzeczywiste integracje z Discordem i OpenAI wymagają potwierdzenia. Pozostałe etapy opisują projekt docelowy.

## Od czego zacząć

| Potrzebuję… | Gdzie zajrzeć |
| --- | --- |
| Zaplanować kolejność implementacji i integracji | [Plan implementacji](superpowers/plans/2026-12-31-proportio-studio.md) |
| Ocenić zapytanie, poprawić ofertę lub wyjaśnić status | [Obsługa leada](obsluga.md) |
| Zrozumieć podział usług, zależności i model danych | [Architektura](architektura.md) · [Decyzje ADR](adr/README.md) |
| Zbudować parser lub wyjaśnić powtórzenie alertu | [Discord i deduplikacja](discord.md) |
| Sprawdzić, co widzi model i jak wybiera zdjęcie | [Oferta, wycena i portfolio](oferta.md) |
| Połączyć panel z backendem | [Panel i API](api.md) |
| Przygotować środowisko lub zareagować na błąd | [Wdrożenie i utrzymanie](utrzymanie.md) |
| Zaplanować prace i potwierdzić gotowość | [Etapy, testy i otwarte kwestie](odbior.md) · [Protokół odbioru](protokol.md) |

[Słownik pojęć](../CONTEXT.md) rozróżnia m.in. alert, lead, duplikat i możliwy duplikat. Zasady pracy w repozytorium opisują [instrukcje dla agentów](../AGENTS.md).

## Jeden lead w pięciu krokach

1. **Przyjęcie.** Alert na `#grupa` lub ręczne zgłoszenie w panelu wskazuje post na Facebooku. Jeden adres kanoniczny odpowiada jednemu leadowi.
2. **Kwalifikacja.** System sprawdza klasę zapytania, lokalizację, wiek posta i ryzyko powtórzenia.
3. **Przygotowanie.** Model rozpoznaje zakres i braki. System dobiera zdjęcia i sprawdza tekst. Kod wstawia wycenę dla klienta tylko do wiadomości prywatnej (DM).
4. **Decyzja.** W domyślnym trybie `SEMI_AUTO` operator zatwierdza komplet materiałów. Przed publikacją system sprawdza aktualny post i uprawnienia nadawcy.
5. **Wykonanie.** System rejestruje wynik każdego działania. Operator może odróżnić potwierdzone wysłanie od sytuacji, w której kontakt był niemożliwy.

## Granice wersji 1.0

Źródłem zapytań są alerty i ręcznie wskazane posty. Zakres wyklucza przeszukiwanie tablic grup, masowe ponowne wiadomości i automatyczne rozwiązywanie CAPTCHA, 2FA, checkpointów czy PIN-u czatu. Obsługa ruchu przychodzącego na własnej stronie przez Graph API to kierunek dalszych prac.

Własne profile i współpracownicy muszą jawnie informować o relacji ze studiem. Zgoda operatora nie zastępuje zgody na wykorzystanie materiałów ani sprawdzenia zasad grupy, platformy i dopuszczalności kontaktu.
