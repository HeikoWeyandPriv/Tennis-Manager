# Balancing

Dieses Dokument sammelt **konkrete Zahlenwerte**. Alle Werte sind **Platzhalter** und werden beim Testen der Simulation angepasst. Später werden sie in typisierte TypeScript-Module in `config/` überführt (zur Laufzeit nicht änderbar, Wertebereiche per Vitest-Tests geprüft; siehe [ADR 0013](../architecture/adr/0013-konfiguration-balancing-werte-als-typisierte-module.md)).

## Wichtigkeit von Punkten

| Parameter                               | Platzhalter | Anmerkung                                                                                      |
| --------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------- |
| Stufen                                  | 0 bis 5     | entschieden (siehe [01 Match-Loop](01-match-loop.md#wichtigkeit-von-punkten)), keine Zuschläge |
| Schwelle für „nur entscheidende Punkte“ | 3           | Platzhalter; ab dieser Stufe wird animiert, ggf. im Ansichtsmodus einstellbar                  |

## Animationstempo

| Parameter            | Platzhalter             | Anmerkung                                                                                             |
| -------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------- |
| Reglerstufen         | 1x, 1,25x, 1,5x, 2x, 4x | Startwerte (entschieden, Issue #14); 1x entspricht etwa der realen Geschwindigkeit eines Ballwechsels |
| Standardstufe        | 1x                      | Start jedes Matches; Stufe gilt im MVP nur pro Match                                                  |
| Richtwert Matchdauer | keiner                  | bewusst kein Zeitziel; gegebenenfalls später aus gemessener Spielzeit des Prototyps ableiten          |

## Archetypen im MVP

| Parameter                               | Platzhalter      | Anmerkung                                                                           |
| --------------------------------------- | ---------------- | ----------------------------------------------------------------------------------- |
| Attributwerte Konterspieler             | offen            | Profil siehe [05 Attribute](05-attribute.md); gleiches Gesamtniveau wie die anderen |
| Attributwerte Aufschlagriese            | offen            | Profil siehe [05 Attribute](05-attribute.md)                                        |
| Attributwerte Künstler                  | offen            | Profil siehe [05 Attribute](05-attribute.md)                                        |
| Mentale Stärke, Selbstvertrauen (Start) | mittel / neutral | entschieden: Selbstvertrauen neutral, Momentum startet bei 0; Zahlenwert offen      |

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

| Element               | Koordinate                  | Anmerkung                                                               |
| --------------------- | --------------------------- | ----------------------------------------------------------------------- |
| Netz                  | `y = 0`                     | entschieden                                                             |
| Mittellinie           | `x = 0`                     | entschieden                                                             |
| Seitenlinien (Einzel) | `x = ±41`                   | entschieden; echt ±4,115 m                                              |
| Grundlinien           | `y = ±119`                  | entschieden; echt 11,89 m                                               |
| Aufschlaglinien       | `y = ±64`                   | entschieden                                                             |
| Auslauf               | `\|x\| ≤ 78`, `\|y\| ≤ 183` | entschieden (ITF-Maß ab Einzel-Seitenlinie); bei Doppel neu zu bewerten |
| Aus knapp             | 1 bis 5 dm hinter der Linie | entschieden; darüber Aus weit (Issue #51)                               |
| Aufschlagposition     | offen                       | fester Startwert (Issue #51); taktische Varianten später                |
| Returnposition        | offen                       | fester Startwert (Issue #51); taktische Varianten später                |

## Rechenmodell

Startwerte für das Rechenmodell (siehe [02 Punktsimulation](02-punktsimulation.md#rechenmodell), Issue #42). Vorschlag von Claude, vom Projektinhaber zur Übernahme freigegeben; alles Platzhalter, die über den Massentest (Issue #43) justiert werden.

| Parameter                                                       | Platzhalter                                                            | Anmerkung                                     |
| --------------------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------------------------- |
| Ballgeschwindigkeit (sicher → aggressiv)                        | Power 30→38 m/s · Topspin 22→30 · Slice 18→24 · Lob 12→16 · Stop 10→12 | Risiko verschiebt innerhalb der Spanne        |
| Aufschlaggeschwindigkeit                                        | Power 45→55 m/s · Slice 38→46 · Kick 35→42                             | sicher → aggressiv                            |
| Laufgeschwindigkeit                                             | 4,0 m/s (Schnelligkeit 1) bis 6,0 m/s (100)                            | Energie in M2 neutral                         |
| Reaktionszeit                                                   | 0,35 s (Spielintelligenz 1) bis 0,15 s (100)                           |                                               |
| Optimale Entfernung Vorhand                                     | 0,55 × Körpergröße                                                     | 185 cm ≈ 10 dm                                |
| Optimale Entfernung einhändige Rückhand                         | 0,50 × Körpergröße                                                     | 185 cm ≈ 9 dm                                 |
| Optimale Entfernung beidhändige Rückhand                        | 0,45 × Körpergröße                                                     | 185 cm ≈ 8 dm                                 |
| Ankunftsqualität                                                | 100 bei optimaler Entfernung, −5 je dm Abweichung, 0 = nicht erreicht  |                                               |
| Bänder der Ankunft                                              | bequem ≥ 75 · unter Druck 50–74 · knapp 1–49 · nicht erreicht 0        | nur für Statistik, Protokoll und Ereignis     |
| Streuung                                                        | 2 dm (beste Lage) bis 15 dm (schlechteste Lage)                        |                                               |
| Netzwahrscheinlichkeit                                          | 2 % bis 25 %                                                           |                                               |
| Erholungsposition                                               | `x = 0`, auf der Grundlinie                                            |                                               |
| Kurve                                                           | logistische Funktion                                                   | gleiche Form für alle Ergebnisse              |
| Gewichte der Einflüsse je Ergebnis                              | offen                                                                  | über den Massentest (Issue #43)               |
| Flugprofile (Abstand Aufsetzpunkt → Schlagort, Slice-Ablenkung) | offen                                                                  | je Schlagtyp; über den Massentest (Issue #43) |

## Belag

| Parameter                                        | Platzhalter | Anmerkung                                              |
| ------------------------------------------------ | ----------- | ------------------------------------------------------ |
| Ausgleichswert je Belag und Schlag-/Aufschlagtyp | offen       | Sand, Rasen, Hartplatz; im MVP neutral (kein Einfluss) |

## Attribute

| Parameter                        | Platzhalter | Anmerkung                                                        |
| -------------------------------- | ----------- | ---------------------------------------------------------------- |
| Kombination Seite + Schlagtyp    | Mittelwert  | z. B. Vorhand 80 + Slice 40 → 60                                 |
| Anteil Seite an der Kombination  | 50 %        | Schlagtyp = Rest; bei 50 % genau der Mittelwert                  |
| Bonus/Malus Rückhandtyp          | offen       | Bonus auf Ausführung; Malus gegen hohen Topspin siehe Issue #144 |
| Wirkung Körpergröße              | offen       | stetige Kurve über die Körpergröße in cm                         |
| Zuwachs mentale Stärke pro Match | offen       | langsam, mit Obergrenze                                          |
