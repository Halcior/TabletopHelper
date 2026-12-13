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

- Zachowano React, TypeScript, Vite, Zustand, Dexie, Zod i Supabase. Porównanie z wersją bazową nie wykazuje zmian w domenie gry, zestawach zasad, persystencji, kliencie multiplayer, API ani SQL. Zachowano mechanikę Rival, istniejące rozliczenia, Undo/Redo i obsługę starszych sesji.
- `visualSystem.css` określa kolejność warstw. `tacticalTheme.css` zawiera podstawowe zmienne. `styles.css` określa kontrolki i tekst. `tacticalCommand.css` odpowiada za komponenty bitwy, `battleDesk.css` za jej układ, `productPolish.css` za nawigację poza bitwą, a `appBackground.css` za tło. Usunięto `uiFocus.css`. Używane fonty Inter i Barlow Condensed są lokalne wraz z licencjami.
- W podglądzie tej gałęzi Vite wyklucza zmienne połączenia Supabase. Przy pierwszym wejściu trzeba zaimportować [testową listę](../../test-data/1700.json). Stan zapisany w innej domenie nie pojawi się automatycznie.
