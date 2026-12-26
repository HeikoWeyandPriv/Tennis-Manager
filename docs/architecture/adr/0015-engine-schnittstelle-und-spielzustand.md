# 0015 – Engine-Schnittstelle und Spielzustand

- **Status:** angenommen
- **Datum:** 2026-12-19
- **Issue:** #74, ergänzt durch #94, #97, #98, #99, #107, #110, #149 und #175
- **Offene Klärung:** –

## Kontext

ADR 0003 legt fest: Die Engine erhält Zustand und Eingaben und liefert einen neuen Zustand und Ereignisse; der Zustand ist reine, serialisierbare Daten, die Engine ist deterministisch. Wie diese Schnittstelle konkret aussieht, war offen. M1 (Zählung, Wichtigkeit von Punkten, Changeover- und Satzpausen-Auslöser, siehe `docs/design/01-match-loop.md`) und alle späteren Meilensteine bauen darauf auf. In M1 kommen die Punkte aus einer Test-Punktquelle, ab M2 aus der Punktsimulation. ADR 0012 beschreibt die Schlag-Ereignisse je Punkt (ab M2, abhängig von #51).

## Betrachtete Optionen

1. **Eine Schritt-Funktion für alle Eingaben**, Eingaben als beschriebene Datenarten. Eine einzige, leicht zu testende Schnittstelle; Reihenfolge und Wiederholung (gleicher Seed, gleiche Eingaben) sind einfach nachvollziehbar. Die Eingabeart muss sauber unterschieden werden.
2. **Mehrere spezialisierte Funktionen** (je Eingabeart eine). Klare Einzelschnittstellen, aber mehr öffentliche Fläche und schwerer als Vertrag zu pflegen.

## Entscheidung

Option 1.

- **Eine Schritt-Funktion** nimmt den Zustand und eine Eingabe und liefert den neuen Zustand und die Ereignisse.
- **Eingaben** sind Daten und werden über das Feld `kind` unterschieden (englisch nach den Code-Konventionen; bis #97 hieß das Feld `art`). Ereignisse werden ebenso über `kind` unterschieden. Die Liste ist erweiterbar. In M1 gab es nur die Eingabe „Punktergebnis“ (Gewinner des Punktes) aus der Test-Punktquelle; sie entfällt mit #172. Seit #175 gibt es „Nächsten Punkt spielen“. Eine eigene Eingabe „Taktik ändern“ gibt es nicht (siehe Taktik unten).
- **Match-Zustand:** eigener Teil eines späteren, größeren Spielzustands. Er enthält Zählung, Aufschläger, Zufallszustand, ab M2 beide Spieler, die Balancing-Werte, die Platzhälfte je Spieler und die **Wichtigkeit des zuletzt gespielten Punktes** (vor dem ersten Punkt 0, „normal“; Ergänzung aus #99); später Energie und Momentum.
- **Wichtigkeit im Zustand:** Sie ist aus dem Spielstand ableitbar und steht dennoch im Zustand. Die Engine berechnet sie nach jedem Punkt neu; ein Test stellt sicher, dass der Wert zum Spielstand passt. Schwellen und Zielwerte kommen aus dem Zählformat und der Konfiguration (ADR 0013), nicht fest aus dem Code. Der Zustand liefert die Wichtigkeit des **nächsten** Punktes nicht vorab; die Oberfläche entscheidet im Modus „Nur entscheidende Punkte“ anhand des Punkt-Ereignisses.
- **Ereignisse in M1:** Punkt (mit der Wichtigkeit des gespielten Punktes), Game, Satz, Match, Changeover, Satzpause. Die Schlag-Ereignisse nach ADR 0012 kommen ab M2 je Punkt dazu (abhängig von #51).
- **Reihenfolge und Mindestinhalt (Ergänzung aus #94):** Löst ein Schritt mehrere Ereignisse aus, kommen sie in fester Reihenfolge: **Punkt → Game → Satz → Changeover oder Satzpause bzw. Match**. Am Satzende folgt auf ein weiterlaufendes Match nur die Satzpause, kein zusätzlicher Changeover; nach dem letzten Satz folgt das Match-Ereignis. Jedes Ereignis enthält mindestens den **Gewinner** (wo zutreffend) und den **Spielstand danach**; das Punkt-Ereignis enthält zusätzlich die Wichtigkeit des gespielten Punktes.
- **Match-Konfiguration in M1 (Ergänzung aus #94):** Die Engine nimmt nur Zählformat, Seed und optional den ersten Aufschläger an. Ungültige Zählformate (Gewinnsätze oder Games pro Satz unter 1, Tiebreak-Punkte unter 3) werden beim Match-Start als Fehler abgelehnt.
- **Spieler ab M2 (Ergänzung aus #110):** Die Match-Konfiguration enthält beide Spieler mit allen Attributen, gruppiert nach Kategorie (`docs/design/05-attribute.md`), ohne Archetyp und Namen; Start-Tendenzen folgen mit M3 (#45). Der Match-Start lehnt fehlende oder ungültige Spielerwerte als Fehler ab und legt die Spieler als **Kopie im Match-Zustand** ab, damit der Zustand alles zum Weiterspielen enthält. Änderungen mitten im Match (Entwicklermodus, M6) werden später eine eigene Eingabe.
- **Test-Punktquelle (Ergänzung aus #94):** Sie ist ein Hilfsprogramm in `tools/` und kein Teil der Engine. Sie füttert die Engine von außen mit der Eingabe „Punktergebnis“; ihr Zufall ist ein eigener Seed und ändert ADR 0016 nicht.
- **Ungültige Eingaben** (z. B. nach Matchende oder an falscher Stelle) werden **als Fehler abgelehnt**; der Zustand bleibt unverändert. Die Fehlerarten im Code regelt `docs/architecture/code-conventions.md` (#22).
- **Ungültige Eingaben werfen (Ergänzung aus #97):** Sie gelten als Programmierfehler des Aufrufers und werden mit einem `Error` abgelehnt, nicht als Daten im Ergebnis zurückgegeben. Die Oberfläche lässt solche Eingaben gar nicht erst zu (Klarstellung in `docs/architecture/code-conventions.md`, Fehlerbehandlung).
- **Obergrenze der Schläge pro Punkt (Ergänzung aus #107):** Erreicht ein Ballwechsel die konfigurierte Obergrenze (`docs/design/balancing.md`), wirft die Engine einen `Error`, statt ein Punktende zu erfinden; der Zustand bleibt unverändert. Der Fall zeigt einen Fehler im Rechenmodell oder in seinen Werten und darf im normalen Spiel nicht vorkommen.
- **Einzelner Punkt (Ergänzung aus #149):** Neben der Schritt-Funktion ist `simulatePoint` öffentlich. Sie spielt einen Punkt ohne Match: Eingabe sind Spieler, Aufschläger, Platzhälfte des Aufschlägers, Aufschlagseite, Zufallsströme und Balancing-Werte, Ergebnis sind Gewinner, Punktende, Schlag-Ereignisse und die weitergedrehten Zufallsströme. Werkzeuge prüfen damit einzelne Ballwechsel; die Schritt-Funktion verwendet dieselbe Funktion (#175). Mit #172 wird `simulatePoint` intern. Ungültige Spieler werden mit einem `Error` abgelehnt.
- **Spielstand im Game (Ergänzung aus #97):** Die Punkte eines Games laufen von 0 bis 4: 0, 1, 2, 3 stehen für 0, 15, 30, 40, 4 für Vorteil. Einstand ist immer 3:3; verliert der Spieler mit Vorteil den Punkt, geht es zurück auf 3:3. Die Anzeige als 0/15/30/40, Einstand und Vorteil übernimmt die Oberfläche als reine Darstellung. Das Punkt-Ereignis enthält den Spielstand nach Auflösung des Punktes; gewinnt der Punkt das Game, ist das derselbe Stand wie im folgenden Game-Ereignis. Der Tiebreak zählt seine Punkte eigens (siehe nächste Ergänzung).
- **Spielstand mit Sätzen und Tiebreak (Ergänzung aus #98):** Der Spielstand hat zusätzlich `sets` (gewonnene Sätze je Spieler), `tiebreak` und `setResults`. Solange ein Tiebreak läuft, enthält `tiebreak` dessen Punkte (unbegrenzt, zwei Punkte Vorsprung, z. B. 9:7) und den ersten Aufschläger des Tiebreaks (`firstServer`); `points` bleibt dann 0:0, damit es im Bereich 0–4 bleibt. Sonst ist `tiebreak` `null`. Der Tiebreak beginnt bei Gleichstand auf „Games pro Satz“ mit dem Spieler, der laut Game-Rhythmus aufschlägt, zählt als ein Game und beendet den Satz (z. B. 7:6). Im Tiebreak wechselt der Aufschlag nach dem ersten und dann alle zwei Punkte; im folgenden Satz schlägt der erste Rückschläger des Tiebreaks auf. Ohne Tiebreak läuft der Game-Rhythmus über die Satzgrenze weiter. Nach einem Satz werden die Games auf 0:0 gesetzt und das **Satzergebnis** an `setResults` angehängt: Gewinner, Games des Satzes und, falls es einen gab, die Punkte des Tiebreaks (z. B. 7:6 mit 7:5). Am Matchende ist `setResults` der Endstand mit allen Sätzen.
- **Spielstand in den Ereignissen (Ergänzung aus #98):** Alle Ereignisse eines Schritts enthalten denselben Spielstand: den nach Auflösung des ganzen Schritts, also den Spielstand des neuen Zustands. Das gilt auch beim Satz- und Matchende (z. B. Punkt-, Game-, Satz- und Match-Ereignis mit Games 0:0 und Sätzen 2:0) und beim Beginn eines Tiebreaks. Das Satz-Ereignis nennt zusätzlich das Satzergebnis (`setResult`). Nach dem Matchende (`setsToWin` Sätze) wirft `step` bei jeder Eingabe.
- **Zielbild (Ergänzung aus #172 und #175):** App und Werkzeuge benutzen denselben einzigen Weg in die Engine: `startMatch` und `step`.
  - **Ein Aufruf je Punkt:** Der Aufrufer übergibt den Match-Zustand und die Eingabe „Nächsten Punkt spielen“ (`playPoint`). Die Engine spielt den Punkt, zählt ihn und gibt den neuen Zustand und die Ereignisse zurück.
  - **Der Aufrufer hält den Zustand** und entscheidet, wann es weitergeht. Ändern darf ihn nur die Engine.
  - **Ballwechsel, Aufschlagspiel, Satz und Match** entstehen aus derselben Schleife. Die Engine bekommt keine eigenen Funktionen für Game oder Satz.
- **Nächsten Punkt spielen (Ergänzung aus #175):** Auf Wunsch (`withIntermediateValues`) enthalten die Schlag-Ereignisse ihre Zwischenwerte; der Verlauf ändert sich dadurch nicht. Die Schlag-Ereignisse stehen als eigene Ereignisse vor dem Punkt-Ereignis: **Schläge → Punkt → Game → Satz → Changeover oder Satzpause bzw. Match**. Sie enthalten keinen Spielstand. Das Punkt-Ereignis nennt zusätzlich das **Punktende** (`pointEnding`); bei der Eingabe „Punktergebnis“ ist es `null`, weil kein Ballwechsel gespielt wurde. Die Zufallsströme laufen im neuen Zustand weiter.
- **Match-Start (Ergänzung aus #175):** Die Match-Konfiguration enthält beide Spieler und die **Balancing-Werte**, beides liegt danach als Kopie im Match-Zustand. Damit reicht der Zustand allein zum Weiterspielen und Nachrechnen, und viele Matches lassen sich unabhängig voneinander berechnen. Ein laufendes Match behält seine Werte, auch wenn sich das Balancing ändert. Unbekannte Felder eines Spielers, z. B. ein Name, werden nicht übernommen. Fehlende Balancing-Werte werden als Fehler abgelehnt; ihre Wertebereiche prüfen die Tests in `config/` (ADR 0013).
- **Platzhälfte und Aufschlagseite (Ergänzung aus #175):** Der Zustand hält fest, auf welcher Platzhälfte jeder Spieler steht (`courtHalves`). Spieler A beginnt auf der unteren Hälfte, unabhängig vom Münzwurf; der Wechsel beim Changeover folgt mit #174. Die Aufschlagseite steht nicht im Zustand, sondern folgt aus dem Spielstand: Bei gerader Punktsumme im Game oder Tiebreak wird von der Einstandseite aufgeschlagen, sonst von der Vorteilseite. Die Startpositionen berechnet die Punktsimulation daraus.
- **Spieler benennen (Ergänzung aus #175):** Zustand und Ereignisse nennen die Spieler immer `playerA` und `playerB`. Der Aufrufer merkt sich, wer das ist, und zeigt den Namen an.
- **Taktik (Festlegung aus #175, Umsetzung in M3):** Die Engine berechnet bei jedem Punkt aus den Reglern, wie die Taktik wirkt. Die Taktik beider Spieler ist Teil des Match-Zustands. Eine Änderung wird mit „Nächsten Punkt spielen“ mitgegeben und steht danach im neuen Zustand. Die Engine prüft nur, ob die Werte gültig sind. Ob eine Änderung gerade erlaubt ist, z. B. nur beim Changeover, entscheidet der Aufrufer. Bis M3 spielen beide mit der Standardtaktik.
- **Formatversion:** Der Zustand führt sie ab dem ersten gespeicherten Zustand (ADR 0007), also erst, wenn Spielstände gespeichert werden.

## Begründung

- Eine Schnittstelle hält die öffentliche Fläche klein und macht Determinismus (gleicher Seed, gleiche Eingaben, gleiches Ergebnis) leicht testbar.
- Fehler statt stillem Ignorieren decken Fehler in Oberfläche oder Punktquelle früh auf.
- Die Wichtigkeit des zuletzt gespielten Punktes im Zustand macht sie ohne Neuberechnung sichtbar; für das Balancing und die Druck-Berechnung (#38) bleibt die Funktion des Spielstands die einzige Quelle. Diese Funktion ist engine-intern und nicht Teil der öffentlichen Schnittstelle, weil die Wichtigkeit des nächsten Punktes nicht vorab geliefert wird (Ergänzung aus #99).
- Die Formatversion erst mit der Persistenz zu führen, vermeidet Migrationen ohne gespeicherte Daten.

## Konsequenzen

- Jede neue Eingabeart und jedes neue Ereignis erweitert den öffentlichen Vertrag der Engine und braucht Tests.
- Die Wichtigkeit ist im Zustand doppelt vorhanden (abgeleitet); der Konsistenztest ist Pflicht.
- Falls die Ansicht die Wichtigkeit vor dem Punkt braucht, ist das ein neues Issue.
- Mit der Persistenz (#79) muss die Formatversion eingeführt werden (ADR 0007).
