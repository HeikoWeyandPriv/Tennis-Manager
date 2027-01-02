# Balancing

Dieses Dokument sammelt **konkrete Zahlenwerte**. Alle Werte sind **Platzhalter** und werden beim Testen der Simulation angepasst. Die Werte für den Ballwechsel in M2 und die Spielervorlagen liegen als typisierte TypeScript-Module in `config/` (zur Laufzeit nicht änderbar, Wertebereiche per Vitest-Tests geprüft; siehe [ADR 0013](../architecture/adr/0013-konfiguration-balancing-werte-als-typisierte-module.md)). Weitere Werte folgen mit ihrer Umsetzung. Dieses Dokument und `config/` werden immer zusammen geändert.

Fest entschiedene Maße und Grenzen werden nicht balanciert und stehen als benannte Konstanten in der Engine: Linien, Auslauf, „Aus knapp“, die Grenzen der benannten Bereiche, die Skala der Attribute und der Ankunftsqualität (0 bis 100), die Obergrenze der Fähigkeit, die gültige Körpergröße und der Linienabstand bei Risiko 100 (Issue #163, Ankunftsqualität Issue #164, Linienabstand Issue #215).

## Wichtigkeit von Punkten

| Parameter                               | Platzhalter | Anmerkung                                                                                      |
| --------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------- |
| Stufen                                  | 0 bis 5     | entschieden (siehe [01 Match-Loop](01-match-loop.md#wichtigkeit-von-punkten)), keine Zuschläge |
| Schwelle für „nur entscheidende Punkte“ | 3           | Platzhalter; ab dieser Stufe wird animiert, ggf. im Ansichtsmodus einstellbar                  |

## Animationstempo

Reine Anzeigewerte: Sie ändern nie das Ergebnis und liegen deshalb in der App (`packages/app/src/match-display/display-values.ts`), nicht in `config/` (Issue #189). Dort stehen auch die übrigen Zeiten und die Größen, an denen man das Bild einstellt. Die Reglerstufen folgen mit ihrer Umsetzung in M8.

| Parameter                   | Platzhalter             | Anmerkung                                                                                             |
| --------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------- |
| Reglerstufen (ab M8)        | 1x, 1,25x, 1,5x, 2x, 4x | Startwerte (entschieden, Issue #14); 1x entspricht etwa der realen Geschwindigkeit eines Ballwechsels |
| Standardstufe               | 1x                      | Start jedes Matches; Stufe gilt im MVP nur pro Match                                                  |
| Tempo des Vorspulens        | 4x                      | entschieden (Issue #188); gilt auch für Schlussbild und Einblendungen                                 |
| Dauer des Schlussbilds      | 2 s                     | Startwert bei 1x (Issue #188); gilt nur beim Durchlaufen und Vorspulen                                |
| Schlussbild am Matchende    | 1 s                     | entschieden (Issue #190); nach dem letzten Punkt, bevor der Endstand erscheint, in beiden Ablaufmodi  |
| Dauer der Pauseneinblendung | 4 s                     | Startwert bei 1x (Issue #190); bei Seitenwechsel und Satzpause, überspringbar                         |
| Pause vor dem Aufschlag     | 1 s                     | Startwert bei 1x (Issue #189); vor jedem Aufschlag, auch vor dem zweiten                              |
| Richtwert Matchdauer        | keiner                  | bewusst kein Zeitziel; gegebenenfalls später aus gemessener Spielzeit des Prototyps ableiten          |

## Archetypen im MVP

Grob gesetzte Startwerte (Issue #110). Alles Platzhalter; der Massentest in M5 gleicht die Archetypen an (Issue #43). 50 steht für den Durchschnittsprofi, etwa Weltranglistenplatz 200 (Issue #43). „Neutral“ ist der Testspieler für Werkzeuge und Tests. Profile siehe [05 Attribute](05-attribute.md#spielertypen-beispiele).

| Attribut         | Konterspieler | Aufschlagriese | Künstler  | Neutral    |
| ---------------- | ------------- | -------------- | --------- | ---------- |
| Vorhand          | 60            | 65             | 65        | 50         |
| Rückhand         | 75            | 45             | 60        | 50         |
| Power            | 45            | 75             | 45        | 50         |
| Topspin          | 75            | 50             | 50        | 50         |
| Slice            | 55            | 45             | 80        | 50         |
| Stop             | 40            | 35             | 80        | 50         |
| Lob              | 60            | 35             | 65        | 50         |
| Netzspiel        | 35            | 60             | 80        | 50         |
| Power-Aufschlag  | 40            | 85             | 55        | 50         |
| Kick-Aufschlag   | 55            | 75             | 55        | 50         |
| Slice-Aufschlag  | 50            | 70             | 70        | 50         |
| Ausdauer         | 85            | 50             | 50        | 50         |
| Schnelligkeit    | 80            | 40             | 60        | 50         |
| Regeneration     | 70            | 50             | 50        | 50         |
| Spielintelligenz | 75            | 45             | 70        | 50         |
| Mentale Stärke   | 50            | 50             | 50        | 50         |
| Selbstvertrauen  | 50            | 50             | 50        | 50         |
| Körpergröße      | 180 cm        | 203 cm         | 183 cm    | 185 cm     |
| Rückhandtyp      | beidhändig    | beidhändig     | einhändig | beidhändig |

Die **Händigkeit** gibt bei allen vier der Aufrufer vor. Das Momentum startet bei neutralem Selbstvertrauen bei 0 (entschieden, Issue #11).

| Parameter          | Platzhalter | Anmerkung                                                        |
| ------------------ | ----------- | ---------------------------------------------------------------- |
| Anteil Linkshänder | 15 %        | Standardvorgabe der Händigkeit in der Maske, unabhängig vom Seed |

## Momentum

| Parameter                      | Platzhalter   | Anmerkung                                            |
| ------------------------------ | ------------- | ---------------------------------------------------- |
| Wertebereich                   | −100 bis +100 | gemeinsamer Tauziehen-Wert                           |
| Maximale Wirkung auf Attribute | ±5 %          | bei vollem Momentum                                  |
| Abklingen pro Changeover       | offen         | Richtung 0                                           |
| Abklingen pro Satzpause        | offen         | stärker als beim Changeover                          |
| Ausschlag je Ereignis          | offen         | Punkt, spektakulärer Punkt, Fehler, Break/Satzgewinn |
| Abnehmender Zuwachs            | offen         | je höher das Momentum, desto kleiner der Zuwachs     |
| Comeback-Ausschlag             | offen         | Punkt gegen hohes gegnerisches Momentum zählt mehr   |

## Energie

| Parameter                          | Platzhalter          | Anmerkung                                          |
| ---------------------------------- | -------------------- | -------------------------------------------------- |
| Schwelle für spürbare Auswirkungen | ca. 60 % Restenergie | darunter nichtlinear zunehmend                     |
| Verbrauch pro Schlag               | offen                |                                                    |
| Verbrauch nach Laufweg             | offen                |                                                    |
| Zusatzverbrauch je Schlagtyp       | offen                | Power hoch, Topspin mittel, Slice/Stop/Lob niedrig |
| Zusatzverbrauch Netzangriff        | offen                |                                                    |
| Regeneration Changeover            | offen                | abhängig vom Attribut Regeneration                 |
| Regeneration Satzpause             | offen                | größer als Changeover                              |
| Abnahme der Regeneration           | offen                | je länger das Match dauert                         |

## Platz und Koordinaten

Koordinaten in ganzen Dezimetern (1 dm = 10 cm), Nullpunkt in der Netzmitte, `y` nach oben, `x` nach rechts (siehe [02 Punktsimulation](02-punktsimulation.md#koordinatensystem)). Die gerundeten Maße stammen aus Issue #51, der Nullpunkt aus Issue #139.

| Element                          | Koordinate                                        | Anmerkung                                                                                                                 |
| -------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Netz                             | `y = 0`                                           | entschieden                                                                                                               |
| Mittellinie                      | `x = 0`                                           | entschieden                                                                                                               |
| Seitenlinien (Einzel)            | `x = ±41`                                         | entschieden; echt ±4,115 m                                                                                                |
| Seitenlinien (Doppel)            | `x = ±55`                                         | nur gezeichnet (Issue #189); echt ±5,485 m                                                                                |
| Grundlinien                      | `y = ±119`                                        | entschieden; echt 11,89 m                                                                                                 |
| Aufschlaglinien                  | `y = ±64`                                         | entschieden                                                                                                               |
| Auslauf                          | `\|x\| ≤ 78`, `\|y\| ≤ 183`                       | entschieden (ITF-Maß ab Einzel-Seitenlinie); bei Doppel neu zu bewerten                                                   |
| Aus knapp                        | 1 bis 5 dm hinter der Linie                       | entschieden; darüber Aus weit (Issue #51)                                                                                 |
| Benannte Bereiche, Tiefe ab Netz | kurz bis 40 dm · mittel bis 85 dm · tief ab 86 dm | entschieden (Issue #161), nur für Protokoll und Statistik                                                                 |
| Benannte Bereiche, Breite        | Mitte bis `\|x\| = 14`, sonst links oder rechts   | entschieden (Issue #161), nur für Protokoll und Statistik                                                                 |
| Aufschlagposition                | `\|x\| = 5`, `\|y\| = 125`                        | Platzhalter (Issue #190), 6 dm hinter der Grundlinie, auf der Seite von Einstand oder Vorteil; taktische Varianten später |
| Returnposition                   | `\|x\| = 28`, `\|y\| = 130`                       | Platzhalter (Issue #155), diagonal zum Aufschläger, 11 dm hinter der Grundlinie; taktische Varianten später               |

## Rechenmodell

Startwerte für das Rechenmodell (siehe [02 Punktsimulation](02-punktsimulation.md#rechenmodell), Issue #42). Vorschlag von Claude, vom Projektinhaber zur Übernahme freigegeben; alles Platzhalter, die über den Massentest (Issue #43) justiert werden.

| Parameter                                         | Platzhalter                                                            | Anmerkung                                                                                                                                                           |
| ------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ballgeschwindigkeit (niedrigster → höchster Wert) | Power 30→38 m/s · Topspin 22→30 · Slice 18→24 · Lob 12→16 · Stop 10→12 | linear in der Spanne: 50 % Risiko, 50 % Fähigkeit, beide als Prozentwert (Issue #161)                                                                               |
| Aufschlaggeschwindigkeit                          | Power 45→55 m/s · Slice 38→46 · Kick 35→42                             | Anfangstempo; Verlauf wie Ballgeschwindigkeit. Mit Größen-Bonus und hohem Risiko (ab 88) leicht über dem höchsten Wert möglich, bei Power bis 55,6 m/s (Issue #215) |
| Faktor Flugzeit Aufschlag                         | 0,8 auf die Aufschlaggeschwindigkeit                                   | der Ball wird unterwegs langsamer (Issue #155)                                                                                                                      |
| Laufgeschwindigkeit                               | 3,4 m/s (Schnelligkeit 1) bis 4,6 m/s (100)                            | linear; vor dem Größen-Malus; Energie bis M7 neutral (Issue #155)                                                                                                   |
| Reaktionszeit                                     | 0,35 s (Spielintelligenz 1) bis 0,15 s (100)                           | linear                                                                                                                                                              |
| Optimale Entfernung Vorhand                       | 0,55 × Körpergröße                                                     | 185 cm ≈ 10 dm                                                                                                                                                      |
| Optimale Entfernung einhändige Rückhand           | 0,50 × Körpergröße                                                     | 185 cm ≈ 9 dm                                                                                                                                                       |
| Optimale Entfernung beidhändige Rückhand          | 0,45 × Körpergröße                                                     | 185 cm ≈ 8 dm                                                                                                                                                       |
| Ankunftsqualität mit Zeitreserve                  | 100 ab 0,4 s Reserve, 40 bei punktgenauer Ankunft, dazwischen linear   | Issue #155                                                                                                                                                          |
| Ankunftsqualität bei Abweichung                   | von 40 linear auf 0 bei 30 cm verbleibender Abweichung                 | 0 = nicht erreicht (Issue #155)                                                                                                                                     |
| Bänder der Ankunft                                | bequem ≥ 75 · unter Druck 50–74 · knapp 1–49 · nicht erreicht 0        | nur für Statistik, Protokoll und Ereignis                                                                                                                           |
| Streuung                                          | 2 dm (beste Lage) bis 15 dm (schlechteste Lage)                        | vor dem Zuschlag bei schlechter Ankunft (siehe [Zielwahl](#zielwahl))                                                                                               |
| Streuung: Gewichte und Kurve                      | 60 % Ankunftsqualität, 40 % Fähigkeit · Mitte 50, Breite 14            | logistisch (Issue #161)                                                                                                                                             |
| Streuung: Verteilung                              | normalverteilt, längs und quer zum Platz getrennt gewürfelt            | Streuung = Standardabweichung (Issue #161)                                                                                                                          |
| Netzwahrscheinlichkeit                            | 2 % bis 25 %                                                           | vor dem Zuschlag bei schlechter Ankunft (siehe [Zielwahl](#zielwahl))                                                                                               |
| Netz: Gewichte und Kurve                          | 70 % Fähigkeit, 30 % Sicherheit (100 − Risiko) · Mitte 35, Breite 10   | logistisch (Issue #161)                                                                                                                                             |
| Ausschwung                                        | Rallye 0,5 s · Aufschlag 0,8 s                                         | Zeit zwischen Schlag und Beginn der Erholung (Issue #155)                                                                                                           |
| Erholungsposition                                 | `x = 0`, auf der Grundlinie                                            |                                                                                                                                                                     |
| Kurve                                             | logistische Funktion                                                   | nur für Netz und Streuung (Issue #161)                                                                                                                              |
| Flugprofile: Abstand Aufsetzpunkt → Schlagort     | Power 35 dm · Topspin 30 · Slice 20 · Lob 30 · Stop 10 · Aufschlag 66  | in Flugrichtung (Issue #155)                                                                                                                                        |
| Slice-Ablenkung                                   | 0                                                                      | vorerst ohne Wirkung, Richtung noch zu klären (Issue #161)                                                                                                          |
| Obergrenze Schläge pro Punkt                      | 100                                                                    | keine Spielregel; ab M6 erneut prüfen (Issue #107)                                                                                                                  |

### Tempo bei schlechter Ankunft

Festgelegt in Issue #213, umgesetzt ohne Wirkung mit Issue #230 (Regel: [02 Punktsimulation](02-punktsimulation.md#rechenmodell)).

| Parameter                          | Platzhalter                | Anmerkung                                     |
| ---------------------------------- | -------------------------- | --------------------------------------------- |
| Grenzwert                          | Ankunftsqualität 75        | ab hier volles Tempo, darunter linear weniger |
| Tempoanteil bei Ankunftsqualität 0 | 100 % für alle Schlagtypen | noch ohne Wirkung                             |

**Startwerte zum Einschalten,** noch nicht in `config/`. Die Beispiele gelten für einen Spieler mit Fähigkeit 50 und Risiko 50:

| Schlagtyp     | Tempoanteil bei Ankunftsqualität 0 | Tempo ab 75 → bei 50 → bei 25 |
| ------------- | ---------------------------------- | ----------------------------- |
| Schmetterball | 50 %                               | 133 → 111 → 89 km/h           |
| Power         | 55 %                               | 122 → 104 → 86 km/h           |
| Topspin       | 60 %                               | 94 → 81 → 69 km/h             |
| Volley        | 80 %                               | 79 → 74 → 69 km/h             |
| Slice         | 90 %                               | 76 → 73 → 71 km/h             |
| Lob, Stop     | 100 %                              | kein Verlust                  |

**Einschalten:** im ersten Balancing-Schritt von M5, zusammen mit mehr [Streuung in der Länge](#streuung-in-der-länge). Echte Vergleichsdaten gibt es dafür nicht. Es entscheidet der Eindruck des Projektinhabers beim Zusehen, und der Massentest darf keine neuen Warnungen zeigen, außer bei den Assen (Issue #231). Dass Favoriten dadurch eher noch öfter gewinnen, wird beim Abschwächen der Attribute ausgeglichen. Danach wird gemessen, ob die Zuschläge auf Netz und Streuung noch passen.

### Streuung in der Länge

Festgelegt in Issue #231 (Regel: [02 Punktsimulation](02-punktsimulation.md#rechenmodell)). Noch nicht umgesetzt, die Werte stehen deshalb noch nicht in `config/`.

| Parameter                               | Platzhalter                                     | Anmerkung                                       |
| --------------------------------------- | ----------------------------------------------- | ----------------------------------------------- |
| Beim Einbau                             | 2 dm (beste Lage) bis 15 dm (schlechteste Lage) | wie die Seite, ohne Wirkung                     |
| Startwert beim Einschalten: Ballwechsel | 12 dm bis 25 dm                                 | für alle Schlagtypen                            |
| Startwert beim Einschalten: Aufschlag   | 6 dm bis 15 dm                                  | beim Aufschlag ist die Ankunft immer optimal    |
| Seite                                   | unverändert                                     | siehe Streuung im [Rechenmodell](#rechenmodell) |

**Einschalten:** im ersten Balancing-Schritt von M5, zusammen mit dem [Tempo bei schlechter Ankunft](#tempo-bei-schlechter-ankunft). Gut eingestellt ist sie, wenn sich die Punktenden den Zielwerten nähern und die kürzeren Bälle beim Zusehen glaubwürdig wirken. Zu kurze Ballwechsel werden danach über das Risiko gelöst (Issue #220), zu viele Asse im Schritt für Asse und Winner.

**Wegwerfversuch** (150 Matches je Paarung, zwei gleichmäßige Spieler desselben Rangs, Risiko 50, Aufschlag unverändert, ohne weniger Tempo):

| Rang    | Länge               | Winner mit Assen | Fehler erzwungen / unerzwungen | Schläge im Schnitt | Returns tief |
| ------- | ------------------- | ---------------- | ------------------------------ | ------------------ | ------------ |
| 1–10    | 2 bis 15 dm (heute) | 76 %             | 15 / 9 %                       | 6,4                | 97 %         |
| 1–10    | 12 bis 25 dm        | 38 %             | 33 / 29 %                      | 3,9                | 80 %         |
| 101–200 | 2 bis 15 dm (heute) | 66 %             | 24 / 10 %                      | 4,6                | 95 %         |
| 101–200 | 12 bis 25 dm        | 40 %             | 37 / 23 %                      | 3,3                | 75 %         |

Mit 6 bis 15 dm beim Aufschlag sinkt der 1. Aufschlag im Feld bei Rang 101–200 von 79 auf 65 %, die Asse steigen von 5 auf 12 %. Bei Rang 501–1000 steigen sie von 11 auf 19 %.

### Zielbild des Ballwechsels

Entschieden in Issue #155: **möglichst real**. Im Schnitt **4,7 Schläge** auf Hartplatz, auf jedem Niveau etwa gleich (Issue #43, ersetzt etwa 4 Schläge). Auch die Art der Punktenden gehört zum Zielbild. Alle Vergleichszahlen: [Zielgrößen](#zielgrößen).

**Überschlagssimulation** mit den Startwerten: zwei Durchschnittsprofis, Risiko 50. Beide spielen die [Standardtaktik](#standardtaktik).

Gerechnet vor Issue #190 mit der Aufschlagposition 119 dm. Mit 125 dm gibt es weniger Asse: In je 600 Testmatches mit neutralen Spielern sank ihr Anteil von 8,0 auf 5,4 %, die Schläge im Schnitt stiegen von 4,5 auf 4,6. Neue Werte folgen mit dem Massentest (Issue #43).

| Kennzahl                                              | Wert                |
| ----------------------------------------------------- | ------------------- |
| Schläge im Schnitt                                    | 4,3                 |
| Punkte nach höchstens 4 Schlägen                      | 67 %                |
| Asse                                                  | 7 %                 |
| Winner ohne Asse                                      | 57 %                |
| Erzwungene / unerzwungene Fehler                      | 26 % / 10 %         |
| Ankunft bequem / unter Druck / knapp / nicht erreicht | 41 / 26 / 17 / 16 % |

Gezählt sind alle Schläge einschließlich Aufschlag und des letzten Fehlers. Protokoll und Statistik zählen fehlerhafte Aufschläge nicht, ein Doppelfehler hat also keinen Schlag (Issue #149).

## Zielgrößen

Vergleichswerte für den Massentest (entschieden, Issue #43). Ein Match soll sich von der ITF-Ebene (etwa Weltranglistenplatz 1000) bis zur Spitze realistisch anfühlen. Siegquoten, Ballwechsel und Unterschiede der Ebenen sind gleichrangig. Es gelten vorerst nur Werte der **Herren** auf **Hartplatz**.

Alle Sollwerte aus echten Daten lassen sich mit `pnpm tool real-data` nachrechnen (Issue #204). Aufruf und Herkunft der Daten stehen in `tools/README.md`. Rohdaten kommen nicht ins Repository.

### Toleranzen

| Kennzahl                   | Getroffen          | Warnung ab         |
| -------------------------- | ------------------ | ------------------ |
| Siegquoten                 | ±5 Prozentpunkte   | ±15 Prozentpunkte  |
| Anteil gewonnener Punkte   | ±1 Prozentpunkt    | ±3 Prozentpunkte   |
| Aufschlag- und Punktquoten | ±3 Prozentpunkte   | ±9 Prozentpunkte   |
| Asse, Doppelfehler         | ±1,5 Prozentpunkte | ±4,5 Prozentpunkte |
| Punktenden, Schlagtiefe    | ±5 Prozentpunkte   | ±15 Prozentpunkte  |
| Länge der Ballwechsel      | ±0,5 Schläge       | ±1,5 Schläge       |

Die Toleranz für den Anteil gewonnener Punkte ist eng, weil ein Prozentpunkt dort grob 7 Prozentpunkten Siegquote entspricht (Issue #204).

Welche Toleranz gilt (Issue #205):

- **Punktenden, Schlagtiefe:** auch Punkte nach höchstens 4 Schlägen, Netzangriffe und Stopps, die direkt Winner sind
- **Aufschlag- und Punktquoten:** auch gehaltene Aufschlagspiele
- **Archetypen:** 40 bis 60 % sind getroffen, die Warnung kommt wie bei den Siegquoten ab ±15 Prozentpunkten
- **Punkte je Match:** noch ohne Toleranz, der Bericht zeigt sie ohne Bewertung

### Siegquoten nach Rang

Anteil der Matches, die der besser platzierte Spieler gewinnt (zwei Gewinnsätze, ohne Aufgaben):

| Besserer Rang | Schlechterer Rang | Siegquote |
| ------------- | ----------------- | --------- |
| 1–10          | 11–50             | 74 %      |
| 1–10          | 51–100            | 79 %      |
| 1–10          | 101–200           | 81 %      |
| 11–50         | 51–100            | 62 %      |
| 11–50         | 101–200           | 67 %      |
| 51–100        | 101–200           | 59 %      |
| 51–100        | 201–300           | 69 %      |
| 51–100        | 301–500           | 76 %      |
| 101–200       | 201–300           | 61 %      |
| 101–200       | 301–500           | 67 %      |
| 101–200       | 501–1000          | 78 %      |
| 201–300       | 301–500           | 59 %      |
| 201–300       | 501–1000          | 73 %      |
| 301–500       | 501–1000          | 66 %      |
| 301–500       | über 1000         | 83 %      |
| 501–1000      | über 1000         | 71 %      |

Geprüft werden nur Paarungen, die in echt üblich sind. Extreme Paarungen, z. B. Top 10 gegen Rang 1000, werden nicht geprüft.

### Anteil gewonnener Punkte nach Rang

Anteil der Punkte, die der besser platzierte Spieler gewinnt (zwei Gewinnsätze, ohne Aufgaben, Issue #204). Schon ein kleiner Vorsprung bei den Punkten entscheidet viele Matches.

| Besserer Rang | Schlechterer Rang | Punktanteil |
| ------------- | ----------------- | ----------- |
| 1–10          | 11–50             | 52,8 %      |
| 1–10          | 51–100            | 53,5 %      |
| 1–10          | 101–200           | 54,0 %      |
| 11–50         | 51–100            | 51,3 %      |
| 11–50         | 101–200           | 51,9 %      |
| 51–100        | 101–200           | 51,0 %      |
| 51–100        | 201–300           | 52,2 %      |
| 51–100        | 301–500           | 53,1 %      |
| 101–200       | 201–300           | 51,3 %      |
| 101–200       | 301–500           | 52,0 %      |
| 101–200       | 501–1000          | 53,4 %      |
| 201–300       | 301–500           | 51,0 %      |
| 201–300       | 501–1000          | 52,5 %      |
| 301–500       | 501–1000          | 51,8 %      |
| 301–500       | über 1000         | 54,6 %      |
| 501–1000      | über 1000         | 53,1 %      |

Nicht zu jedem Match gibt es Punktzahlen, auf der ITF-Ebene erst ab etwa 2025. Vier Paarungen beruhen deshalb nur auf 24 bis 53 % der Matches ihrer Siegquote, und die stammen überwiegend aus Challengern: 201–300 gegen 501–1000, 301–500 gegen 501–1000, 301–500 gegen über 1000 und 501–1000 gegen über 1000. Das verschiebt ihre Werte um bis zu 0,4 Prozentpunkte.

### Aufschlag nach Rang

Gezählt sind alle Matches des Rangs, auch gegen stärkere und schwächere Gegner.

| Rang      | 1. Aufschlag im Feld | 2. Aufschlag im Feld | Punkte nach 1. Aufschlag | Punkte nach 2. Aufschlag |
| --------- | -------------------- | -------------------- | ------------------------ | ------------------------ |
| 1–10      | 63 %                 | 91 %                 | 76 %                     | 54 %                     |
| 11–50     | 62 %                 | 90 %                 | 74 %                     | 51 %                     |
| 51–100    | 61 %                 | 90 %                 | 72 %                     | 51 %                     |
| 101–200   | 61 %                 | 90 %                 | 72 %                     | 51 %                     |
| 201–300   | 61 %                 | 90 %                 | 71 %                     | 50 %                     |
| 301–500   | 61 %                 | 89 %                 | 70 %                     | 50 %                     |
| 501–1000  | 62 %                 | 89 %                 | 68 %                     | 49 %                     |
| über 1000 | 61 %                 | 87 %                 | 65 %                     | 46 %                     |

### Ebenen

Gezählt ist nach Turnier: ITF, Challenger mit Qualifikation, ATP ohne Qualifikation. Der Massentest teilt dagegen nach Rang ein (siehe [Was gemessen wird](#was-gemessen-wird)).

| Kennzahl                       | ITF    | Challenger | ATP    |
| ------------------------------ | ------ | ---------- | ------ |
| Punkte bei eigenem Aufschlag   | 59,8 % | 62,4 %     | 64,3 % |
| Gehaltene Aufschlagspiele      | 72 %   | 77 %       | 80 %   |
| Asse je Aufschlagpunkt         | 5,0 %  | 7,3 %      | 8,9 %  |
| Doppelfehler je Aufschlagpunkt | 4,4 %  | 4,3 %      | 3,8 %  |
| Punkte je Match                | 135    | 143        | 147    |

### Ballwechsel

Für die ITF-Ebene gelten die Challenger-Werte als Näherung, weil es dort fast keine Daten gibt. Die Werte unten stammen fast nur von der ATP-Ebene.

| Kennzahl                         | Sollwert       | Anmerkung                                                                                                 |
| -------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------- |
| Schläge im Schnitt               | 4,7            | auf jedem Niveau etwa gleich; ein Doppelfehler zählt in den Daten als 1 Schlag, in der Engine als 0       |
| Punkte nach höchstens 4 Schlägen | 62 %           |                                                                                                           |
| Winner einschließlich Asse       | 31 %           |                                                                                                           |
| Erzwungene / unerzwungene Fehler | 33 % / 32 %    |                                                                                                           |
| Punkte mit Netzangriff           | 22 %           | jeder Punkt zählt einmal, auch wenn beide Spieler am Netz waren (Issue #204)                              |
| Stopps, die direkt Winner sind   | 20 %           | Issue #198                                                                                                |
| Tiefe der Returns im Feld        | 25 / 44 / 31 % | im Aufschlagfeld / dahinter bis 91,5 dm vom Netz / bis zur Grundlinie; **Zielwert entfällt** (Issue #231) |

Der Zielwert für die **Tiefe der Returns entfällt** (Issue #231): Der Bericht soll die Schlagtiefe nur noch ohne Bewertung zeigen. Zeile und Toleranz stehen hier, bis der Massentest angepasst ist; ein Test gleicht beides ab. Für die übrigen Schläge gibt es keine Daten.

### Designziele

Diese Werte folgen nicht aus den Daten, sondern sind Vorgaben des Designs:

| Ziel                                                                              | Wert                                        | Geprüft in |
| --------------------------------------------------------------------------------- | ------------------------------------------- | ---------- |
| Archetypen gegeneinander („gleich stark“, Issue #109)                             | je Paarung 40 bis 60 % Siege                | M5         |
| Passende gegen neutrale Taktik, gleich starke Spieler                             | etwa 60 % Siege                             | M6         |
| Außenseiter, der mit neutraler Taktik 10 % gewinnt                                | mit der besten Taktik höchstens 15 bis 20 % | M6         |
| Schlagmix aus nur einem Schlagtyp gegen die Standardtaktik, gleich starke Spieler | höchstens 45 % Siege                        | M6         |

### Quellen

- Matches und Ränge (2015 bis Mitte 2026, nur zu Ende gespielt, ohne Davis Cup, Datenstand 25.06.2026, Commit `8373358`): Jeff Sackmann / Tennis Abstract, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), über eine [Archivkopie](https://github.com/Aneeshers/tennis-sackmann-archive). Aufschlagwerte der ITF-Ebene erst ab etwa 2025. Eigene Auswertung.
- Ballwechsel: [Match Charting Project](https://github.com/JeffSackmann/tennis_MatchChartingProject) (ab 2015, auch Davis Cup und Aufgaben, Datenstand 09.12.2026, Commit `4d704ce`), CC BY-NC-SA 4.0, eigene Auswertung. Freiwillige haben die Matches ausgewählt und erfasst.
- Die Lizenz erlaubt nur nicht-kommerzielle Nutzung. Vor einem Verkauf des Spiels müssen passende Daten erworben werden.

## Massentest

Festgelegt in Issue #205. Aufruf und Aufbau des Berichts stehen in `tools/README.md`.

### Testspieler nach Rang

Die Stärken sind aus den echten [Siegquoten](#siegquoten-nach-rang) abgeleitet, mit Platz 200 bei 50 und Platz 1000 bei 25. Sie sind der **Maßstab** und bleiben während M5 fest; angepasst wird nur die Engine. Die Werte liegen in `config/src/test-players.ts`.

| Rang      | Stärke |
| --------- | ------ |
| 1–10      | 78     |
| 11–50     | 64     |
| 51–100    | 58     |
| 101–200   | 53     |
| 201–300   | 47     |
| 301–500   | 42     |
| 501–1000  | 32     |
| über 1000 | 18     |

Alle spielen vorerst die [Standardtaktik](#standardtaktik), auch das Risiko ist für alle gleich. Wie das Risiko von der Fähigkeit abhängen soll, klärt Issue #220.

### Zwei Durchgänge

- **Gleichmäßig:** Alle Attribute haben den Wert des Rangs. Alle Spieler sind gleich gebaut: 185 cm, Rechtshänder, beidhändige Rückhand.
- **Gemischt:** Für jedes Match entstehen aus dem Seed zwei neue Spieler mit Stärken und Schwächen. Der Durchschnitt ihrer wirksamen Attribute bleibt der Wert des Rangs. Ausdauer, Regeneration und die mentalen Attribute wirken noch nicht und sind deshalb nicht gemischt (Issue #221).

| Parameter der Mischung            | Platzhalter                                        | Anmerkung                                         |
| --------------------------------- | -------------------------------------------------- | ------------------------------------------------- |
| Größte Abweichung eines Attributs | 15                                                 | vom Wert des Rangs                                |
| Körpergröße                       | 85 % 180–195 cm · 5 % 175–179 cm · 10 % 196–205 cm | grob wie bei Profis; geschätzt, nicht ausgewertet |
| Linkshänder                       | 15 %                                               | geschätzt                                         |
| Einhändige Rückhand               | 15 %                                               | geschätzt                                         |

### Was gemessen wird

- **Nach Rang:** die 16 Paarungen aus [Siegquoten nach Rang](#siegquoten-nach-rang) und 8 innerhalb desselben Rangbereichs, in beiden Durchgängen. Zu den 16 Paarungen steht auch der **Anteil gewonnener Punkte** im Bericht. Er zeigt Fortschritt auch dann, wenn die Siegquote noch nahe 100 % liegt.
- **Aufschlag nach Rang:** Es zählen alle Matches des Rangs, auch gegen stärkere und schwächere Gegner. Die echten Daten sind genauso gezählt. Dort sind die Gegner anders verteilt, das verschiebt die Werte aber um höchstens 0,6 Prozentpunkte (geprüft in Issue #204).
- **Ebenen:** ATP bis Rang 100, Challenger 101 bis 300, ITF ab 301. Es zählen nur Paarungen, bei denen beide Spieler zur Ebene gehören. Die Sollwerte gelten dagegen nach Turnier. Nach Rang gezählt lägen die echten Werte auf der ITF-Ebene etwas höher, z. B. 73,0 statt 71,7 % gehaltene Aufschlagspiele und 5,5 statt 5,0 % Asse (ab 2025, vorher fehlen Aufschlagwerte der ITF-Turniere); das liegt innerhalb der Toleranz (Issue #204).
- **Ballwechsel:** Länge je Ebene, alles andere für die ATP-Ebene, weil die echten Daten fast nur von dort stammen. Ein Doppelfehler zählt als 1 Schlag, wie in den Daten. Als Netzangriff zählt ein Lauf nach vorn, der vor der Grundlinie endet. Läufe, die noch hinter der Grundlinie enden, fehlen; das betrifft etwa jeden zehnten Punkt mit Netzangriff.
- **Archetypen:** die 3 Paarungen untereinander.
- **Attribute:** je Attribut ein Spieler mit 15 Punkten mehr gegen einen sonst gleichen der Stärke 50. Vorerst ohne Sollwert.
- **Zufall:** Bei 1000 Matches je Paarung schwankt eine Siegquote um bis zu ±3 Prozentpunkte. Änderungen im Rahmen des Zufalls sind im Bericht gekennzeichnet. Die Kennzeichnung rechnet mit zwei unabhängigen Läufen und ist bei gleichem Seed eher zu vorsichtig (siehe `tools/README.md`).

### Historie

Jeder vollständige Lauf bleibt mit Bericht und Daten im Repository (`tools/mass-test-results/`). Die Daten enthalten neben den Kennzahlen auch die **Rohzählungen**: je Paarung alles, was der Massentest zählt, getrennt nach den bis zu 20 Gruppen von Matches, aus denen er die Zufallsschwankung berechnet (Issue #223). Daraus lassen sich neue Kennzahlen und Trends auch für alte Läufe berechnen, soweit die damals gezählten Werte reichen. Nachspielen geht nicht mehr, sobald sich die Engine geändert hat. Die allerersten Daten vom 29.12.2026 haben noch keine Rohzählungen. Derselbe Stand vor M5 liegt als zweiter Lauf mit Rohzählungen vor.

## Standardtaktik

Neutrale Voreinstellung der Taktik-Regler (siehe [04 Taktik](04-taktik.md#standardtaktik), Issue #104). Bis M6 gilt sie für alle Spieler. Alles Platzhalter, die über den Massentest (Issue #43) justiert werden.

| Regler                    | Standardwert                                                |
| ------------------------- | ----------------------------------------------------------- |
| Schlagmix                 | Topspin 55 % · Power 20 % · Slice 17 % · Lob 5 % · Stop 3 % |
| Aufschlagmix 1. Aufschlag | Power 50 % · Kick 25 % · Slice 25 %                         |
| Aufschlagmix 2. Aufschlag | Power 0 % · Kick 60 % · Slice 40 %                          |
| Zielseite                 | ausgewogen (50:50)                                          |
| Risiko                    | 50; beim 2. Aufschlag 10 (Issue #215)                       |
| Grundlinie ↔ Netz         | Häufigkeit der Netzangriffe 5 % (Issue #200)                |

In der Rallye verschiebt der [Situationsfilter](#situationsfilter) den Schlagmix. In der Überschlagssimulation spielen zwei Durchschnittsprofis danach rund 56 % Topspin, 23 % Slice, 13 % Power, 7 % Lob und 2 % Stop.

## Situationsfilter

Startwerte für den Situationsfilter (siehe [02 Punktsimulation](02-punktsimulation.md#situationsfilter), Issue #140). Alles Platzhalter, die über den Massentest (Issue #43) justiert werden.

| Parameter                 | Platzhalter                               | Anmerkung                                                                       |
| ------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------- |
| Anspruch Stop             | 70                                        | Ankunftsqualität, bei der die Machbarkeit 50 % ist                              |
| Anspruch Power            | 65                                        |                                                                                 |
| Anspruch Topspin          | 40                                        |                                                                                 |
| Anspruch Slice            | 15                                        | klassischer Defensivschlag                                                      |
| Anspruch Lob              | 10                                        | verschafft Zeit                                                                 |
| Breite der Kurve          | 8                                         | kleiner: fast eine harte Grenze; größer: der Filter greift schwächer            |
| Eignung Stop              | e^((Abstand − 119 dm) / 30 dm)            | Abstand des Gegners zum Netz; 1 an der Grundlinie, dahinter größer (Issue #161) |
| Eignung Lob und Power     | 1 an der Grundlinie, linear bis 5 am Netz | hinter der Grundlinie 1 (Issue #161)                                            |
| Eignung Topspin und Slice | 1                                         | unabhängig von der Position (Issue #161)                                        |

**Rechenbeispiel:** Aufschlagriese, Vorhand, Ankunftsqualität 20, Eignung neutral, Standardtaktik. Sein eigener Durchschnitt ist 56,5.

| Schlagtyp | Fähigkeit | Persönlicher Anspruch   | Machbarkeit | Schlagmix | Anteil |
| --------- | --------- | ----------------------- | ----------- | --------- | ------ |
| Power     | 70        | 65 − (70 − 56,5) = 51,5 | 1,9 %       | 20        | 2 %    |
| Topspin   | 57,5      | 39                      | 8,5 %       | 55        | 25 %   |
| Slice     | 55        | 16,5                    | 61 %        | 17        | 56 %   |
| Stop      | 50        | 76,5                    | 0,1 %       | 3         | 0 %    |
| Lob       | 50        | 16,5                    | 61 %        | 5         | 16 %   |

Die Anteile sind gerundet.

## Zielwahl

Startwerte für die Zielwahl und die Zuschläge bei schlechter Ankunft (siehe [02 Punktsimulation](02-punktsimulation.md#zielwahl), Issue #147). Alles Platzhalter, die über den Massentest (Issue #43) justiert werden. Tiefen sind Abstände zum Netz.

| Parameter                                   | Platzhalter                              | Anmerkung                                                                                                                                                                                                 |
| ------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Linienabstand Rallye und Return             | Risiko 0: 22 dm · 50: 12 dm · 100: 0 dm  | zu Seiten- und Grundlinie, dazwischen linear (Issue #215); 0 dm bei Risiko 100 ist fest entschieden und steht als Konstante in der Engine                                                                 |
| Linienabstand Aufschlag                     | Risiko 0: 11,5 dm · 50: 4 dm · 100: 0 dm | zu den Linien des Aufschlagfelds, sonst wie in der Rallye                                                                                                                                                 |
| Taktische Tiefe Power, Topspin, Slice, Lob  | Grundlinie minus Linienabstand           | 107 dm bei Risiko 50                                                                                                                                                                                      |
| Taktische Tiefe Stop                        | 25 dm                                    |                                                                                                                                                                                                           |
| Sicherheitstiefe Power, Topspin, Slice, Lob | 91 dm                                    | halb zwischen Aufschlaglinie und Grundlinie                                                                                                                                                               |
| Sicherheitstiefe Stop                       | 50 dm                                    |                                                                                                                                                                                                           |
| Übergang der Tiefe                          | Ankunftsqualität 0 bis 50                | ab 50 volle taktische Tiefe; S-Kurve 3t² − 2t³ (Issue #161)                                                                                                                                               |
| Übergang der Seite                          | Ankunftsqualität 40 bis 90               | darunter Platzmitte, ab 90 voll auf der Seite; S-Kurve wie bei der Tiefe                                                                                                                                  |
| Offenes Feld                                | bis 80:20                                | wenn der Gegner an der Seitenlinie oder weiter außen steht; 50:50 bei mittiger Stellung. Gewicht der freien Seite: 4^(Abstand des Gegners von der Mitte / 41 dm), mit der Taktik malgenommen (Issue #165) |
| Grenzwert der Zuschläge                     | Ankunftsqualität 50                      | darunter Zuschläge auf Netz und Streuung                                                                                                                                                                  |
| Zuschlag auf die Streuung                   | bis zum Dreifachen                       | bei Ankunftsqualität 0, quadratisch ansteigend                                                                                                                                                            |
| Zuschlag auf die Netzwahrscheinlichkeit     | bis +45 Prozentpunkte                    | bei Ankunftsqualität 0, quadratisch ansteigend                                                                                                                                                            |

**Zielgröße** (entschieden, Issue #147): Ein gerade noch erreichter Ball endet bei einem Durchschnittsprofi in rund 75 % der Fälle im Fehler.

**Überschlagsrechnung** mit den Startwerten für einen Durchschnittsprofi bei Risiko 50:

| Ankunftsqualität  | fast 0    | 20        | 50   | 75  | 100 |
| ----------------- | --------- | --------- | ---- | --- | --- |
| Fehler pro Schlag | rund 73 % | rund 37 % | 14 % | 7 % | 6 % |

## Netzspiel

Startwerte für das Netzspiel (siehe [02 Punktsimulation](02-punktsimulation.md#netzspiel), Issue #106). Nur überschlagen; alles Platzhalter, die über den Massentest (Issue #43) justiert werden.

| Parameter                                                   | Platzhalter                                             | Anmerkung                                                                              |
| ----------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Häufigkeit der Netzangriffe                                 | siehe [Standardtaktik](#standardtaktik)                 | gilt nach jedem Rallyeschlag (Issue #200)                                              |
| Netzangriff: Kurve der Ankunftsqualität                     | logistisch, Mitte 75, Breite 8                          | Anteil der Häufigkeit, der wirkt: 96 % bei 100, die Hälfte bei 75, 4 % bei 50          |
| Netzangriff: Einfluss der Position                          | von 119 dm (keiner) bis 64 dm vom Netz (immer ans Netz) | linear, Grundlinie bis Aufschlaglinie                                                  |
| Netzposition                                                | `x = 0`, 30 dm vom Netz                                 |                                                                                        |
| Volleypunkt: Mindestabstand vor dem Aufsetzpunkt            | 20 dm                                                   | gilt für alle Schlagtypen                                                              |
| Volleypunkt beim Lob: Höchstabstand vor dem Aufsetzpunkt    | 30 dm                                                   | ein Lob ist also nur 20 bis 30 dm vor dem Aufsetzen aus der Luft spielbar (Issue #201) |
| Geschwindigkeit Volley (niedrigster → höchster Wert)        | 18 → 26 m/s                                             | linear wie bei den anderen Schlagtypen                                                 |
| Geschwindigkeit Schmetterball (niedrigster → höchster Wert) | 32 → 42 m/s                                             |                                                                                        |
| Taktische Tiefe                                             | Grundlinie minus Linienabstand                          | wie Power                                                                              |
| Sicherheitstiefe                                            | 91 dm                                                   | wie Power                                                                              |
| Flugprofil: Abstand Aufsetzpunkt → Schlagort                | Volley 20 dm · Schmetterball 40 dm                      |                                                                                        |

**Messung mit Issue #200** (zwei neutrale Testspieler, 600 Matches): In rund 9,5 % der Punkte gibt es mindestens einen Netzangriff, etwa 15 Punkte je Match. Gezählt ist jeder Lauf zur Netzposition, auch wenn er noch hinter der Grundlinie endet. Beim nächsten Schlag des Gegners steht der Spieler im Schnitt 103 dm vom Netz. Ohne Volley ändert sich an Ballwechseln und Punktenden kaum etwas (4,3 statt 4,4 Schläge im Schnitt).

**Messung mit Issue #201** (zwei neutrale Testspieler, je 600 Matches):

| Häufigkeit der Netzangriffe | Punkte mit Volley | Punkte mit Volley je Match | Volleys an allen Schlägen | Punkt gewonnen, wenn nur ein Spieler volliert |
| --------------------------- | ----------------- | -------------------------- | ------------------------- | --------------------------------------------- |
| 0 %                         | 1,9 %             | 3                          | 0,7 %                     | 43 %                                          |
| 5 % (Startwert)             | 3,3 %             | 5                          | 1,3 %                     | 44 %                                          |
| 25 %                        | 7,9 %             | 13                         | 3,4 %                     | 47 %                                          |
| 50 %                        | 12,8 %            | 21                         | 5,6 %                     | 49 %                                          |

Netzspiel 80 gegen 20 bei sonst gleichen Spielern bringt rund 53 % der Matches bei 5 % Häufigkeit, kaum mehr als der Zufall, und rund 65 % bei 50 % (je drei Läufe mit 600 Matches).

In dieser Messung zählt ein Lob aus der Luft noch als Volley.

**Messung mit Issue #202** (zwei neutrale Testspieler, je 600 Matches):

| Häufigkeit der Netzangriffe | Schmetterbälle je Match | Matches mit Schmetterball | Punkt gewonnen, wer schmettert | Punkt gewonnen, wer gegen einen Netzspieler lobbt |
| --------------------------- | ----------------------- | ------------------------- | ------------------------------ | ------------------------------------------------- |
| 0 %                         | 0,4                     | 32 %                      | 94 %                           | 2 %                                               |
| 5 % (Startwert)             | 0,7                     | 51 %                      | 93 %                           | 6 %                                               |
| 25 %                        | 1,8                     | 83 %                      | 92 %                           | 9 %                                               |
| 50 %                        | 2,7                     | 94 %                      | 89 %                           | 11 %                                              |

Netzspieler heißt hier: höchstens 64 dm vom Netz. Gezählt sind nur Lobs, die im Feld landen; bei 5 % sind das nur 162 Lobs, der Wert ist deshalb unsicher (etwa 3 bis 10 %). Bei 50 % gewinnt der Lob gegen Gegner bis 40 dm vor dem Netz 24 % der Punkte (79 Lobs), zwischen 41 und 64 dm nur 9 % (485 Lobs). Der Schmetterball ist damit sehr stark und der Lob gegen Netzspieler kaum lohnend; ob das so bleibt, klärt Issue #212. Netzspiel 80 gegen 20 bringt weiter rund 55 % der Matches bei 5 % Häufigkeit und rund 64 % bei 50 % (je drei Läufe mit 600 Matches).

## Belag

| Parameter                                        | Platzhalter | Anmerkung                                              |
| ------------------------------------------------ | ----------- | ------------------------------------------------------ |
| Ausgleichswert je Belag und Schlag-/Aufschlagtyp | offen       | Sand, Rasen, Hartplatz; im MVP neutral (kein Einfluss) |

## Attribute

| Parameter                                   | Platzhalter                      | Anmerkung                                                                                                                                   |
| ------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Kombination Seite + Schlagtyp               | Mittelwert                       | z. B. Vorhand 80 + Slice 40 → 60                                                                                                            |
| Anteil Seite an der Kombination             | 50 %                             | Schlagtyp = Rest; bei 50 % genau der Mittelwert                                                                                             |
| Bonus Rückhandtyp                           | +5 auf die Fähigkeit             | Issue #161; Malus gegen hohen Topspin siehe Issue #144                                                                                      |
| Obergrenze der Fähigkeit                    | 100                              | feste Grenze, auch mit Rückhandtyp-Bonus (Issue #161); gilt nicht für den Größen-Bonus beim Aufschlag (Issue #163); Konstante in der Engine |
| Gültige Körpergröße                         | 160 bis 215 cm                   | entschieden (Issue #110)                                                                                                                    |
| Beginn von Größen-Malus und Aufschlag-Bonus | 190 cm                           | entschieden (Issue #110); dort null, danach stetig wachsend                                                                                 |
| Größen-Malus (Laufgeschwindigkeit)          | 0,4 % je cm über 190 cm          | Issue #161; über den Massentest (Issue #43)                                                                                                 |
| Größen-Bonus (Aufschlag)                    | +0,5 Fähigkeit je cm über 190 cm | Issue #161; über den Massentest (Issue #43)                                                                                                 |
| Zuwachs mentale Stärke pro Match            | offen                            | langsam, mit Obergrenze                                                                                                                     |
