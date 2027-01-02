# Tennis Manager – Design-Dokumentation

Browserbasierter Tennis-Manager. Man steuert die Karriere eines einzelnen Spielers – man _ist_ dieser Spieler. Der Hook: **simple Regeln, taktisch komplexe Matches.**

## Dokumente

| Nr. | Dokument                                           | Inhalt                                                      | Status      |
| --- | -------------------------------------------------- | ----------------------------------------------------------- | ----------- |
| 00  | [Vision](00-vision.md)                             | Hook, Designprinzipien, Umfang                              | Entwurf     |
| 01  | [Match-Loop](01-match-loop.md)                     | Ablauf eines Matches, Changeover, Ansichtsmodi, Statistiken | Entwurf     |
| 02  | [Punktsimulation](02-punktsimulation.md)           | Zonenmodell, Schlagauflösung, Schlag- und Aufschlagtypen    | Entwurf     |
| 03  | [Energie & Momentum](03-energie-momentum.md)       | Ermüdung und Momentum im Match                              | Entwurf     |
| 04  | [Taktik](04-taktik.md)                             | Alle Taktik-Regler und ihre Wirkung                         | Entwurf     |
| 05  | [Attribute](05-attribute.md)                       | Spielerattribute nach Kategorien                            | Entwurf     |
| 06  | [Darstellung](06-darstellung.md)                   | Draufsicht, Lesbarkeit der Taktik, UI                       | Entwurf     |
| 07  | [Entwickler-Werkzeuge](07-entwickler-werkzeuge.md) | Entwicklermodus: Werte ansehen und ändern, Ablauf steuern   | Entwurf     |
| –   | [Balancing](balancing.md)                          | Konkrete Zahlenwerte (Platzhalter)                          | Platzhalter |
| –   | [Glossar](glossar.md)                              | Begriffsdefinitionen                                        | Entwurf     |
| –   | [Entscheidungslog](entscheidungslog.md)            | Getroffene Entscheidungen mit Begründung                    | laufend     |
| –   | [Offene Fragen](offene-fragen.md)                  | Noch zu klärende Themen                                     | laufend     |

## Regeln für diese Dokumentation

1. **Jedes Konzept wird genau an einer Stelle definiert.** Andere Dokumente verweisen nur darauf.
   - Schlag- und Aufschlagtypen: definiert in [02 Punktsimulation](02-punktsimulation.md)
   - Attribute: definiert in [05 Attribute](05-attribute.md)
   - Taktik-Regler: definiert in [04 Taktik](04-taktik.md)
2. **Keine konkreten Zahlen in den Designdokumenten.** Designdokumente beschreiben das _Was_ und _Warum_. Zahlenwerte gehören in [Balancing](balancing.md) und später in Konfigurationsdateien.
3. **Entscheidungen werden im [Entscheidungslog](entscheidungslog.md) festgehalten**, besonders wenn etwas bewusst verworfen wurde.
4. **Begriffe aus dem [Glossar](glossar.md) werden einheitlich verwendet.**

## Umsetzungsplan und Definition „MVP spielbar“

Festgelegt in Issue #50, neu geordnet in Issue #182. Leitidee: **erst sehen, dann glaubwürdig machen, dann eingreifen, dann vertiefen.**

**MVP spielbar:** Das MVP berechnet und zeigt ein **vollständiges Match** – Match-Start mit der bereits designten Spielerauswahl (Archetypen und Attribut-Editor, siehe [05 Attribute](05-attribute.md)), Spielen mit Taktik-Reglern am Changeover und Ergebnisbildschirm. **Beide Spieler** sind über dieselbe Maske einstellbar (Standardgegner: Aufschlagriese). **Sound ist nicht Teil des MVP.**

**Reihenfolge:** Die Meilensteine bauen aufeinander auf. Die Reihenfolge M1 → M2 → … → M12 ist eine **Empfehlung**; der Projektinhaber steuert die Abarbeitung und weicht bewusst davon ab, wenn es sinnvoll ist. Der Plan dient dazu, die richtige Reihenfolge einzuhalten und erkennbare Abschnitte zu haben. Jeder Meilenstein hat ein **Abnahme-Issue** mit einer Prüfliste (3 bis 5 prüfbare Punkte), die der Projektinhaber abhakt; sie sperrt den nächsten Meilenstein nicht. „MVP spielbar“ ist erreicht mit M1 bis M11; mit M12 wird daraus ein eigenständiges Programm.

**Abnahme-Artefakte:** Jeder Meilenstein liefert etwas, das der Projektinhaber ohne Code lesen oder ausprobieren kann. Ab M2 sind das **einzelne Ballwechsel und Matches als lesbares Textprotokoll**, ab M3 ein **Match auf dem Bildschirm**, ab M5 zusätzlich ein **Massentest-Bericht** (Skripte in `tools/`, Grundlage ist die Ereignisliste aus [ADR 0012](../architecture/adr/0012-ereignisliste-schnittstelle-engine-darstellung.md)).

**Festlegungen aus der Überprüfung des Plans (Issue #63):**

- M1 enthält zusätzlich die **Wichtigkeit von Punkten** und die **Auslöser für Changeover und Satzpause** (beides folgt allein aus dem Spielstand), eine **Test-Punktquelle** (Platzhalter) und ein **Skript, das ein Beispielmatch als lesbaren Spielstandverlauf ausgibt**. Beide sind mit Issue #172 durch das Textprotokoll abgelöst. Das Zählformat bleibt bei den drei dokumentierten Parametern; weitere reale Formate folgen später. Alle sieben Voraussetzungen von M1 sind vor dem ersten M1-Code abgeschlossen (Issue #73).
- **M1-Präzisierungen (Issue #94), Stand der Abnahme von M1:**
  - Die **Test-Punktquelle** war ein Hilfsprogramm in `tools/` und kein Teil der Engine. Sie zog mit einem eigenen Seed den Gewinner jedes Punkts. Mit Issue #172 ist sie entfallen, zusammen mit der Eingabe „Punktergebnis“.
  - **Abnahme über feste Punktfolgen („Drehbücher“)** zusätzlich zu einem zufälligen Beispielmatch, jeweils als automatischer Test. Die lesbare Ausgabe der Drehbücher ist mit Issue #172 entfallen; als Tests der Zählung bleiben sie:
    - _Game und Satz:_ Einstand und Vorteil mehrfach hin und her, Break, Satz 7:5, Satzball beim Rückschläger
    - _Tiebreak:_ Aufschlagwechsel alle zwei Punkte, Changeover nach 6 Punkten, Gleichstand 7:7 und darüber, Aufschläger im folgenden Satz
    - _Changeover-Rhythmus:_ nach dem 1. Game, danach alle zwei Games, Satzpause statt Changeover am Satzende, keine Satzpause nach dem letzten Satz
    - _Matchende:_ Matchball im normalen Game und im Tiebreak, Eingabe nach Matchende wird als Fehler abgelehnt
  - Die Engine nahm in M1 nur Zählformat, Seed und optional den ersten Aufschläger an. Den heutigen Stand beschreibt [01 Match-Loop](01-match-loop.md#match-konfiguration).
- **Zwischenschritte in M2 (Issue #172):** einzelner Ballwechsel (#149) → **Aufschlagspiel** (#172) → **Satz** mit Seitenwechsel und Tiebreak (#174) → ganzes **Match** (#143). Alle benutzen dasselbe Werkzeug (`match-log`) und denselben Weg in die Engine; sie unterscheiden sich nur darin, wo das Protokoll endet.
- M5 enthält eine **grobe Plausibilitätsprüfung** mit Zielkorridoren (z. B. Aufschlagquote, Matchlänge, Stärkeverhältnis), damit ein untaugliches Rechenmodell vor Taktik und Dynamik auffällt. M5 beseitigt nur grobe Schieflagen; nach M6 und M7 läuft der Massentest erneut, das Feinbalancing bleibt M11. Zielgrößen: [Balancing](balancing.md#zielgrößen).
- **Ablauf und Ziel von M5 (Issue #43):** Massentest und Bericht (#205) → Auswertung der echten Daten (#204) → Entwickleransicht (#219) → mehr Streuung in der Länge (#231) und weniger Tempo bei schlechter Ankunft (#213) ohne Wirkung einbauen und zusammen einschalten → Risiko der Testspieler klären (#220) → Aufschlagquoten und Stärke der Schlagtypen → Schnelligkeit, Reaktion und Lauftempo → Wirkung der Attribute insgesamt → Asse, Winner und Stopps (#198) → Archetypen. M5 ist erreicht, wenn die Werkzeuge für Balancing und Tests stehen und sich die Schieflagen sichtbar verbessert haben: zu stark wirkende Attribute, ungleiche Archetypen, unrealistische Asse und Winner. Die Zielwerte müssen noch nicht erreicht sein. Bei der Abnahme wird auch entschieden, ob die Regel aus #213 eingeschaltet bleibt oder wieder entfernt wird.
- **Massentest (Issue #43):** Skript in `tools/`. Es läuft nur, wenn man es ausdrücklich startet, bei der Arbeit am Balancing oder zur Überprüfung, und nicht in der CI. Claude startet ihn nur auf ausdrückliche Ansage im Gespräch. Der Textbericht zeigt Ziel, Ergebnis und Änderung zum letzten übernommenen Lauf. Jeder vollständige Lauf bleibt in einer Historie erhalten, damit später auch Trends ablesbar sind (Issue #205). Die Testspieler je Rang haben zuerst gleichmäßige Werte, in einem zweiten Durchgang gemischte Stärken auf gleichem Niveau. Vorerst spielen alle mit Risiko 50 (Issue #220). Einzelheiten: [Balancing](balancing.md#massentest). Das Werkzeug soll später auch Taktiken vergleichen können. Grobe Ausreißer meldet der Bericht als Warnung ([ADR 0008](../architecture/adr/0008-teststrategie.md)).
- M6 enthält die **Statistik-Erfassung** (Engine-Logik) und ihre einfache Anzeige beim Changeover. Den Momentum-Verlauf je Punkt erfasst M7, der Ergebnisbildschirm folgt in M9.
- M3 bis M8 werden nur für **Desktop** gebaut. Die Plattform-Entscheidung #47 wird mit M6 getroffen, weil dort die ersten Regler entstehen.
- M9 bleibt ein Meilenstein, intern in Tickets gestaffelt; abgenommen wird am Ende.
- M11 enthält die Kennzahl **Taktik-Wirksamkeit**: Eine passende Taktik verschiebt das Ergebnis messbar, aber keine Taktik gewinnt immer.
- **Persistenz im MVP:** Es werden nur Einstellungen gespeichert, kein Match-Spielstand. #49 beschränkt sich auf das Format der Balancing-Werte (M1); die Persistenz der Einstellungen wird in #79 entschieden (M9).

**Festlegungen der Neuordnung (Issue #182):**

- **Match früh sichtbar:** Die Darstellung ist geteilt. M3 zeigt ein ganzes Match in schlichter Form, die volle Darstellung folgt in M8, wenn es Energie und Momentum gibt, die sie zeigen soll.
- **Netzspiel vor dem ersten Balancing:** Das Attribut Netzspiel hat ohne Volley und Schmetterball keine Wirkung. Spielertypen vorher auszugleichen, wäre zum Teil umsonst.
- **Balancing vor Taktik:** Solange ein Spielertyp fast jedes Match gewinnt, lässt sich die Wirkung von Taktik nicht beurteilen.
- **Taktik vor Dynamik:** Sie ist der Kern der Spielidee und soll so früh wie möglich ausprobiert werden. Der Changeover-Bildschirm entsteht deshalb schon in M6 in einfacher Form und wird später ausgebaut.

| Meilenstein              | Inhalt                                                                                                                                                               | Was danach möglich ist                                         | Offene Voraussetzungen |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ---------------------- |
| M1 Engine-Kern           | Zählung, Wichtigkeit und Changeover-Auslöser, Zustand, Zufall mit Seed                                                                                               | –                                                              | – (erledigt)           |
| M2 Simulation als Text   | Schlagauflösung mit Rechenmodell, Koordinaten, Zielpunkt und Situationsfilter; Spielerstruktur; Ballwechsel, Aufschlagspiel, Satz und ganzes Match als Textprotokoll | Ein Match als Protokoll lesen                                  | –                      |
| M3 Match ansehen         | Platz, einfache Figuren, Ball mit Spur, Spielstand, Durchlaufen oder Punkt für Punkt, Vorspulen, Pause, Textprotokoll; Versuch, das Spiel als Programm zu verpacken  | Ein ganzes Match in der Draufsicht verfolgen                   | – (geklärt in #188)    |
| M4 Netzspiel             | Netzangriff, Volley und Schmetterball                                                                                                                                | Angriffe am Netz sehen                                         | – (geklärt in #106)    |
| M5 Erstes Balancing      | Massentest, Entwickleransicht, Zielgrößen, Plausibilitätsprüfung, Ausgleich der Archetypen                                                                           | Glaubwürdige Matches zwischen verschiedenen Spielertypen sehen | #109                   |
| M6 Taktik                | Tendenzen, Regler und Statistik beim Changeover, Konter-Dynamik                                                                                                      | Zum ersten Mal selbst eingreifen                               | #45, #47, #144         |
| M7 Dynamik               | Energie, Momentum, Druck                                                                                                                                             | Ermüdung, Lauf und Nervosität spüren                           | #38, #44, #105         |
| M8 Volle Darstellung     | Bewegungsphasen der Figuren, Einblendungen, Ansichtsmodi, Geschwindigkeitsregler, Beläge, Energie- und Momentum-Anzeige                                              | Taktik und Verfassung am Bild ablesen                          | #46, #56               |
| M9 Rund ums Match        | Match-Start, Spielerauswahl mit Attribut-Editor, Ergebnisbildschirm, Einstellungen speichern                                                                         | Spieler wählen, Match starten, Ergebnis ansehen                | #35, #79               |
| M10 Entwicklermodus      | Wahrscheinlichkeiten und Einflüsse anzeigen (baut auf der Entwickleransicht aus M5 auf)                                                                              | Nachsehen, warum ein Punkt so ausging                          | –                      |
| M11 Feinbalancing        | Feinjustierung mit Taktik und Dynamik, Taktik-Wirksamkeit (braucht M10 und Massentest)                                                                               | Das MVP spielen                                                | –                      |
| M12 Eigenständiges Spiel | Verpacken als Programm                                                                                                                                               | Das Spiel ohne Entwicklungswerkzeuge starten                   | Issue #183             |

**M3 im Detail:** Der kürzeste Weg zu einem Match auf dem Bildschirm.

1. **Ein Ballwechsel (#189):** Platz, zwei Figuren, Ball mit Spur. Dazu ergänzt die Engine die Laufwege in den Schlag-Ereignissen: Wohin der Schlagende sich erholt, rechnet sie schon und gibt es seit #189 auch aus. Die Darstellung darf es nicht erfinden (ADR 0003).
2. **Ein ganzes Match (#190):** Spielstand, Schnitt zum nächsten Punkt, Seitenwechsel, Bedienung und Endstand.
3. **Textprotokoll (#194, #196):** Auf Wunsch neben dem Match einblenden. Es läuft Schlag für Schlag mit, kurz oder mit demselben Text wie `match-log`.
4. **Versuch (#191):** Läuft das Match unter Windows auch als Programm im eigenen Fenster flüssig?

Der Umfang ist in Issue #188 festgelegt, das Textprotokoll in #194 und #196: Bedienung und Endstand in [01 Match-Loop](01-match-loop.md#ablaufmodus-und-vorspulen), Bild und Ablauf zwischen den Punkten in [06 Darstellung](06-darstellung.md#umfang-in-m3). Gestartet wird die Anwendung am PC über `pnpm dev`. Ein Browsertest spielt ein ganzes Match und vergleicht den Endstand mit der Engine ([ADR 0008](../architecture/adr/0008-teststrategie.md)).

Es spielen zwei neutrale Spieler mit der [Standardtaktik](04-taktik.md#standardtaktik). Die Figuren bewegen sich und schwingen beim Treffen kurz; Laufen und Ausholen als eigene Phasen folgen in M8. Menüs, Spielerauswahl und Taktik gehören nicht zu M3.

**M4 im Detail:** Spieler rücken nach eigenen Schlägen ans Netz und punkten dort mit Volley oder Schmetterball, oder sie werden passiert oder überlobbt. Die Regeln stehen in [02 Punktsimulation](02-punktsimulation.md#netzspiel) (Issue #106).

1. **Vorrücken ans Netz (#200):** Netzangriff und Netzposition in der Engine. Das wirkt sofort im Spiel.
2. **Volley (#201):** mit Textprotokoll und Bild.
3. **Schmetterball (#202):** mit Textprotokoll und Bild.

Abgenommen wird über Textprotokolle und Zusehen; gemessen wird die Wirkung des Attributs Netzspiel in M5. Nicht zu M4 gehören Serve-and-Volley und der Regler (M6), Energiekosten (M7), Einblendungen (M8), ein Stoppvolley und eine eigene Zielwahl für Passierschläge.

**Zuordnung alt zu neu:** Issues, Kommentare und Einträge im [Entscheidungslog](entscheidungslog.md) von vor Issue #182 benutzen die alten Nummern.

| Alt                               | Neu                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------ |
| M1 Engine-Kern                    | M1                                                                                   |
| M2.1 Erste Simulation in Textform | M2                                                                                   |
| M2.2 Simulation in voller Tiefe   | M4 (Netzspiel), M5 (Massentest, Archetypen), M6 (Konter-Dynamik)                     |
| M3 Dynamik                        | M6 (Tendenzen, Statistik-Erfassung), M7 (Energie, Momentum, Druck)                   |
| M4 Match-Darstellung              | M3 (schlichte Form), M8 (volle Darstellung)                                          |
| M5 Oberfläche                     | M6 (Changeover mit Reglern und Statistik), M9 (Match-Start, Ergebnis, Einstellungen) |
| M6 Entwicklermodus                | M10                                                                                  |
| M7 Balancing                      | M11                                                                                  |
| M8 Hosting                        | M12                                                                                  |

Stand der Voraussetzungen: Bereits geschlossen und damit keine Voraussetzung mehr sind #7, #9, #11, #14, #15, #34, #42, #51, #104, #107, #108, #110, #111, #139, #140, #145, #147, #155 und #161. Mit der Übernahme von #106 ist auch M4 geklärt.

**Freigabe von Code-Issues:** Code-Issues eines Meilensteins entstehen, sobald **alle** seine Voraussetzungen entschieden und in die Dokumentation übernommen sind **und** der Projektinhaber das Issue zur Umsetzung freigibt; die Abnahme des Vorgänger-Meilensteins ist dafür eine Empfehlung, keine Sperre (CLAUDE.md, Regel 10 regelt das Schließen von Issues). Es gibt keine globale Design-Phase mehr. Entscheidungen späterer Meilensteine dürfen parallel geklärt werden, solange frühere Meilensteine gebaut werden.
