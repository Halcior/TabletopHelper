# TabletopHelper · Sztab

[Porównaj 24 pary zrzutów](ekrany.md) · [Otwórz trzy koncepcje](concepts/README.md) · [Sprawdź zakres funkcji](funkcje.md)

Najważniejsza zmiana dotyczy powrotu do telefonu po przerwie. Na pierwszym ekranie FFA widać aktywnego gracza, fazę, wyniki, CP, bieżącego rywala oraz nazwy dwóch misji. Dotknięcie misji przenosi do odpowiedniej karty. U dołu pozostają przyciski cofania lokalnej akcji, obrażeń i przejścia dalej.

| Przed · FFA 390 × 844 | Po · FFA 390 × 844 |
|---|---|
| ![Przed](before/ffa-390.webp) | ![Po](after/ffa-390.webp) |

## Decyzja projektowa

Równolegle pracowało sześciu niezależnych agentów. Podzieliliśmy pracę na kierunek wizualny, przepływy użytkownika, ergonomię bitwy, architekturę frontendu, testy i niezależną krytykę. Prototypy porównaliśmy na tych samych danych. Dostępne są [interaktywne pliki HTML oraz zrzuty wariantów A, B i C](concepts/README.md).

| Prototyp | Ocena projektowa | Wpływ na aplikację |
|---|---:|---|
| A · Sztab | 8,85/10 | Wiersze graczy, widoczne od razu CP, stałe położenie głównej akcji |
| B · Kronika | 7,75/10 | Duże VP i czytelna hierarchia wyniku |
| C · Sektor | 8,25/10 | Osobny widok planszy z bezpośrednim wyborem celu |

Wagi oceny wyniosły 30% dla ergonomii, 25% dla czytelności, 20% dla jakości wizualnej, 15% dla charakteru i 10% dla możliwości rozbudowy. Wygrał Sztab, bo przy trzech graczach zachowuje dostęp do korekt CP i zostawia miejsce na zadania. Na dużym ekranie cele trafiają do bocznej kolumny. Przy 1920 px nawigacja przenosi się na lewą stronę.

## Czynności przy stole

Liczby pokazują dotknięcia kontrolek w typowej ścieżce lokalnej. Pomijamy przewijanie, wpisywanie tekstu i systemowe okno pliku. Zestawienie zakłada gotową armię i poprawne ustawienia domyślne. To analiza ścieżek, bez pomiarów czasu graczy.

| Czynność | Przed | Po | Przebieg po zmianie |
|---|---:|---:|---|
| Wznowienie ostatniej partii | 1 | 1 | Wznów bitwę, obok wyniku i fazy |
| Duel od startu przez trzy kroki | 4 | 4 | Duel, dalej, dalej, start |
| FFA lub Doubles od startu przez trzy kroki | 5 | 4 | Format, dalej, dalej, start |
| FFA lub Doubles z pominięciem kroku dowódców | 4 | 3 | Format, Plansza i start, start |
| Dodanie albo wydanie 1 CP w przeglądzie | 1 | 1 | Plus albo minus przy wybranym graczu |
| Następna faza bez blokad | 1 | 1 | Główny przycisk pokazuje też kolejny etap |
| Cofnięcie ostatniej akcji lokalnej | 2 | 1 | Strzałka na dolnym pasku |
| Szybkie obrażenia | 1 | 1 | Obrażenia na dolnym pasku |
| Kontrola celu z przeglądu przez planszę | 3 | 3 | Znaczniki, cel, gracz |
| Kontrola celu z panelu skrótów | 2 | 2 | Dawniej Edytuj i gracz, teraz także punkt i gracz bez otwierania wszystkich selektorów |
| Odczyt obu nazw Secondary w przeglądzie na 390 × 844 | 1 + przewinięcie lub przewinięcie przeglądu | 0 | Nazwy i wskazówki są widoczne od razu |
| Otworzenie konkretnej karty z przeglądu | 1 + wyszukanie na stronie | 1 | Dotknięcie nazwy ustawia fokus na jej karcie |
| Kronika na telefonie | 2 | 2 | Więcej, Kronika bitwy |

W zakładkach pobocznych korekta CP na telefonie wymaga najpierw rozwinięcia wyniku. To koszt odzyskania miejsca na treść. W zakładce Znaczniki w widoku 390 × 844 od razu widać siedem punktów FFA. Wcześniej wszystkie znajdowały się poniżej dolnego paska.

## Trzy przeglądy wizualne

1. **Układ.** Po sprawdzeniu pierwszych zrzutów uprościliśmy nagłówki, usunęliśmy powielony wskaźnik postępu i poprawiliśmy ułożenie ikon oraz odstępy. Na ekranie startowym wynik znalazł się przy wznowieniu gry.
2. **Obsługa.** Przejścia przez tury ujawniły problemy z dolnym paskiem. Zmieniliśmy przewijanie podsumowań i powrót do zakładek. Skróty kart ustawiają fokus, a menu ma stałe miejsce.
3. **Niezależna ocena.** Na wąskim ekranie odsunięte podpisy mapy sugerowały błędne przypisanie do punktu. Skróty znajdują się teraz w samych znacznikach. Pełne nazwy i kontrola są dostępne po wyborze. Usunęliśmy powtórzenie frakcji, przesunęliśmy ustawienia wyglądu poniżej skrótów do jednostek i objaśnienia Secondary poniżej kart. Raport końcowy otrzymuje fokus po otwarciu. Przy dużym tekście wynik i CP przechodzą do kolejnego wiersza.

## Kod i dane

- Zachowano React, TypeScript, Vite, Zustand, Dexie, Zod i Supabase. Porównanie z wersją bazową nie wykazuje zmian w domenie gry, zestawach zasad, modelu danych, API ani SQL. W kliencie multiplayer zastosowano jedną poprawkę wznawiania opisaną poniżej. Zachowano mechanikę Rival, istniejące rozliczenia, Undo/Redo i obsługę starszych sesji.
- `visualSystem.css` określa kolejność warstw. `tacticalTheme.css` zawiera podstawowe zmienne. `styles.css` określa kontrolki i tekst. `tacticalCommand.css` odpowiada za komponenty bitwy, `battleDesk.css` za jej układ, `productPolish.css` za nawigację poza bitwą, a `appBackground.css` za tło. Usunięto `uiFocus.css`. Używane fonty Inter i Barlow Condensed są lokalne wraz z licencjami.
- W podglądzie tej gałęzi Vite wyklucza zmienne połączenia Supabase. Przy pierwszym wejściu trzeba zaimportować [testową listę](../../test-data/1700.json). Stan zapisany w innej domenie nie pojawi się automatycznie.
- Pomiar PostCSS objął wszystkie arkusze w `src`. Liczba deklaracji spadła z 8752 do 6787, reguł z 3204 do 2469, a użyć `!important` z 48 do 39. Pozostają m.in. wyjątki dla druku i ograniczenia animacji. Nie mierzyliśmy czasu renderowania na fizycznych telefonach.

## Pełne rozgrywki w Chromium

Do każdej partii zaimportowano testowy plik New Recruit. Na telefonie 390 × 844 z ograniczonym ruchem wybrano Fast i Fixed. Scenariusz zmienia CP, cofa i ponawia operację, przejmuje punkt, zapisuje obrażenia, odświeża kartę i weryfikuje zachowanie historii. Następnie przechodzi przez sześć faz każdej tury, rozliczenia i raport. Łącznie to 35 tur i 210 przejść faz. Wyniki służą do kontroli przepływu. Uproszczone decyzje w grze oraz identyczna lista po obu stronach nie pozwalają ocenić balansu.

| Format | Tury | Zdarzenia | Wynik w kolejności stron | Ekrany |
|---|---:|---:|---|---|
| Duel | 10 | 154 | 13–10 | [Start](games/duel-start.webp) · [Rozliczenie](games/duel-review.webp) · [Koniec](games/duel-finish.webp) · [Raport](games/duel-report.webp) |
| FFA | 15 | 244 | 16–31–0 | [Start](games/ffa-start.webp) · [Rozliczenie](games/ffa-review.webp) · [Koniec](games/ffa-finish.webp) · [Raport](games/ffa-report.webp) |
| Doubles | 10 | 154 | 13–10 | [Start](games/doubles-start.webp) · [Rozliczenie](games/doubles-review.webp) · [Koniec](games/doubles-finish.webp) · [Raport](games/doubles-report.webp) |

**Wcześniejsza niespójność w Doubles.** Podsumowanie pokazywało wszystkich czterech dowódców, chociaż raport poprawnie prezentował dwie drużyny. Z tego powodu pozostali członkowie drużyn mieli osobne pozycje z zerem. Podsumowanie korzysta teraz z istniejących wyników kapitanów i pokazuje nazwy drużyn wraz z ich składem. Po zmianie powtórzono pełny scenariusz Doubles z kontrolą obu wierszy. Algorytm wyliczania punktów pozostał bez zmian.

## Usterki wykryte w testach regresji

- **Wznowienie przez gościa.** W pokoju z osobnym wyborem armii czas startu był już zapamiętany, ale IndexedDB mogło jeszcze zawierać pustą listę z lobby. Gdy data się zgadzała, aplikacja pozostawiała lokalny skład nawet po odzyskaniu połączenia. Przy wznowieniu sprawdza teraz również obecność armii z zapisu serwera. Gdy ich brakuje, korzysta z istniejącej ścieżki odtworzenia stanu pokoju. Format zapisów i kolejka zdarzeń pozostają bez zmian.
- **Mapa z 60 jednostkami.** Po przejściu z ekranu 1440 px na 390 px wybrany model przez chwilę miał pozycję obliczoną w pikselach poprzedniego widoku. Współrzędne wyświetlania są teraz proporcjonalne do aktualnego rozmiaru mapy. Pozycje zapisane w bitwie się nie zmieniły.
- **Wydruk terenu.** Wymiary i źródło znalazły się w jednym bloku. Pozostawiono numer strony, wersję, daty weryfikacji i pełną tabelę pomiarową.
- **Test odrzucania kart.** Przegląd zachowuje niewidoczną kopię formularza na czas rozliczenia. Scenariusz FFA próbował kliknąć również ukryte pola. Weryfikuje teraz liczbę dostępnych pól względem wszystkich kart w aktywnym rozliczeniu i zaznacza każdą z nich.

## Weryfikacja i ograniczenia

- **Punkt odniesienia.** W wersji bazowej build, TypeScript oraz 5 testów trzech klientów przeszły. Jeden z 743 testów przekroczył limit czasu przy zapisie statystyk zegara. Ponowienie pliku zegara dało 4/4. Pierwotne uruchomienia Playwright i offline przed przebudową nie zakończyły się pełnym wynikiem pod obciążeniem. Nie ma podstaw do porównywania odsetka powodzenia E2E obu wersji.
- **Po przebudowie.** Lokalnie przeszły build, TypeScript, 743 testy jednostkowe, 5 testów trzech klientów, 3 scenariusze offline w kompilacji produkcyjnej, nowy test skrótów telefonu i trzy pełne gry. Testy etapowe wykonano na kolejnych wersjach gałęzi. Zbiorczy wynik szerokiej regresji Playwright, powtórki i status CI są w [PR #53](https://github.com/Halcior/TabletopHelper/pull/53).
- **Zgodność zapisów.** Uruchomiono starą wersję i zapisano dwie sesje oraz armię. Po zamianie serwera na nową wersję pod tym samym adresem porównano całe rekordy armii i bitew w IndexedDB. Były identyczne. Wznowiono FFA, zmieniono CP i potwierdzono trwałość po odświeżeniu. Otworzono również stary Duel.
- **Rozmiary i dostępność.** Sprawdzono szerokości 360, 390, 412, 768, 1366 i 1920 px. W pomiarze 79 stanów oraz późniejszej kontroli 26 widoków nie wykryto poziomego przewijania dokumentu ani aktywnych przycisków, linków, list wyboru, nagłówków rozwijanych sekcji lub przycisków wysłania poniżej 44 × 44 px. Pomiar nie obejmuje wszystkich stanów modali, pól tekstowych i pól wyboru. Dodatkowo sprawdzono 150% i 200% rozmiaru tekstu dla FFA przy 360 × 800. Przy 200% część podpisów dolnej nawigacji przechodzi do kolejnego wiersza.
- **Środowisko.** Testowano w Chromium na emulowanych ekranach, z odrębnymi kontekstami przeglądarki do gry online. Scenariusze korzystają z lokalnych danych, m.in. z osadzonego PostgreSQL i symulacji transportu. Nie weryfikowano rzeczywistej poczty, kont produkcyjnych, zewnętrznego zestawu CSV ani sprzętowego iOS i Androida. Nie wykonywano migracji ani wdrożenia na produkcję.
- **Podgląd.** [Vercel Preview](https://tabletop-helper-git-feature-tabletophe-a21cfd-halciors-projects.vercel.app) wymaga zalogowania do Vercela. Sprawdzono stan wdrożenia oraz stronę logowania. Zrzuty przedstawiają uruchomioną lokalnie aplikację. Testowy build gałęzi z podstawionymi wartościami potwierdził wykluczenie konfiguracji Supabase.

### Powtarzanie weryfikacji

Po `npm ci` i instalacji Chromium przez `npm run test:e2e:install` uruchom z katalogu repozytorium poniższe polecenia. Długi scenariusz rozgrywek używa oddzielnej konfiguracji, uruchamia lokalny serwer i zapisuje obrazy oraz JSON w `test-results/five-rounds`.

```sh
npm run build
npx tsc --noEmit
npm test -- --run
npm run test:three-phones
npm run test:sql
npm run test:e2e
npm run test:e2e:offline
npx playwright test --config scripts/review/playwright.config.ts
```

## Następna weryfikacja przy stole

1. Na fizycznych telefonach sprawdzić pełną turę z zegarem, przejście do tła, powrót i zasięg kciuka przy dolnej krawędzi. Szczególnie ważne są Safari na iOS i duży tekst systemowy.
2. W odrębnym testowym projekcie Supabase sprawdzić zaproszenie QR, ponowne dołączenie i rozdzielenie uprawnień członków dwóch drużyn.
3. Podczas FFA sprawdzić, czy po zmianie rundy gracze rozróżniają rywala Primary i cel zachowanej karty Secondary. Warto zapisać przypadkowe dotknięcia oraz liczbę powrotów do instrukcji.
