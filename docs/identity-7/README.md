# TabletopHelper 7.0 · Prezentacja armii

## Podgląd

Zrzuty z Chromium powstały na syntetycznych danych z testów interfejsu. Nazwy i profile demonstracyjne korzystają z kopii importu testowego. Nie są przykładowymi legalnymi rozpiskami. Żaden z tych zapisów nie trafia do aplikacji użytkownika.

![Prezentacja Aeldari i Necrons](muster.jpg)

![Custodes i World Eaters na desktopie](duel2-1440.jpg)

| Aeldari i Necrons | Karta jednostki | Cele |
| --- | --- | --- |
| ![Duel](duel0-390.jpg) | ![Karta](army-390.jpg) | ![Mapa](objectives-390.jpg) |

| Kronika | Raport |
| --- | --- |
| ![Kronika](log-390.jpg) | ![Raport](report-390.jpg) |

[Prezentacja FFA dla czterech frakcji](ffa4.jpg) i [liczniki czterech stron](ffa4-scores.jpg) są izolowanym podglądem układu. Silnik obsługuje Duel, FFA 3 i Doubles 2v2. W 2v2 dwie armie dzielą wynik i czas.

## Audyt i granice zmian

- Aplikacja używa React, Vite, React Routera i Zustand. App ładuje strony na żądanie. BattleDashboard montuje panele po pierwszym otwarciu, a pasek nawigacji i sterowanie turą pozostają dostępne. Wspólne style w command.css uzupełniają visualSystem.css oraz reguły poszczególnych paneli. Nakładki dialogowe działają przez portal.
- Import New Recruit waliduje strukturę i buduje Army oraz UnitDefinition. Motyw wynika z pola faction, z uwzględnieniem ręcznego wyboru. Nieznana frakcja otrzymuje wariant neutralny. Identyfikator wyboru w imporcie pozostaje kluczem zdjęcia. Duble nazw nie współdzielą prywatnych zdjęć.
- Scoreboard używa istniejącego totalScore, kolejności tur i uprawnień. SideClock odczytuje projekcję zegara. ArmyTracker i CombatControls pokazują stan z profili walki. Przy nieznanych ranach pasek opiera się na liczbie modeli. Transport to prywatna notatka w localStorage dla danej bitwy, gracza i oddziału. Wybór wymaga słowa kluczowego Transport w armii. Notatka nie sprawdza legalności i wymaga ręcznego wyczyszczenia po wyjściu z transportu.
- BattlefieldBoard rysuje aktualnych lub historycznych właścicieli. Przy neutralnym celu można lokalnie oznaczyć spór do czasu zmiany kontroli lub opuszczenia widoku. Znacznik nie wpływa na VP, zapis ani replay.
- BattleLog i BattleReport czytają zarejestrowane zdarzenia. Wydane CP to suma CP_SPENT, bez domysłów na podstawie bieżącego salda. Raport zachowuje dotychczasowe wyróżnienia za udokumentowane wyniki i eksport przez Drukuj / PDF. ScoreHistoryChart pokazuje w 2v2 dwie strony. Nie zmieniono obsługi misji, zakończenia tury, korekt, zasad, eksportów danych ani logiki replay.
- Dexie przechowuje zdjęcia w istniejącej tabeli. Supabase nadal obsługuje uprawnienia, udostępnianie armii, transport zdarzeń i kotwicę czasu. Nowe ustawienia są lokalne. Migracje SQL i zmiany formatu rozgrywek nie są potrzebne.
- Prezentację można wywołać na ostatnim kroku lokalnej konfiguracji. Bezpośredni start i tworzenie lobby online pozostają dostępne. W sekcji ustawień wizualnych na stronie głównej lub w Armii można wybrać Tactical, Compact lub Performance.

## Zasoby

| Zasób | Źródło i warunki |
| --- | --- |
| Tła WebP i panoramy SVG | [Katalog źródeł projektu](../faction-visuals/ASSETS.md). Każdy wariant rozmiaru dziedziczy pochodzenie oryginału. |
| faction-emblems-20.jpg | Istniejący arkusz fanowski w public/faction-art. Mapowanie w FactionSigil.tsx. Brak potwierdzonej odrębnej licencji na redystrybucję poza projektem. |
| Wektory, ikony, ornamenty | Autorskie elementy projektu w FactionSigil.tsx, AppIcon.tsx i themes.ts. Brak nowych plików z zewnętrznych serwisów. |
| Zdjęcia i własne emblematy | Materiał użytkownika. Dodawanie wymaga praw do wykorzystania. Nowe wpisy przechowują źródło i warunki w visualMedia. Emblemat pozostaje na urządzeniu. Zdjęcia armii konta podlegają dotychczasowym ustawieniom udostępniania. |
| Zrzuty w tym katalogu | Testy projektu w Chromium, z tymi samymi warunkami wykorzystania co widoczne na nich zasoby. |

Brakuje zatwierdzonych zdjęć modeli. Własne zdjęcia i emblematy dodaje się przez Wygląd i zdjęcia. Publiczny katalog portraits w assets.ts pozostaje pusty do czasu uzyskania praw. Każdy nowy wpis wymaga lokalnej ścieżki WebP, źródła, warunków, frakcji i listy pełnych nazw. Service worker buforuje lokalne grafiki. Tryb Performance korzysta z symboli SVG.

## Odtworzenie

Uruchom npm ci, npx tsc --noEmit, npm run build i npm test -- --run. Testy widoków uruchamia CAPTURE_V7=1 npx playwright test e2e/identity.spec.ts w środowisku z Chromium. Zrzuty trafiają do /tmp/v7. Testy integracyjne w e2e obejmują też osobne ścieżki zegara, kroniki, wyglądu i wielu urządzeń.
