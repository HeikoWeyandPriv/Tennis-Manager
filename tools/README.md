# Werkzeuge (`tools/`)

Hilfsskripte, die ohne Oberfläche laufen. Jedes Skript liegt als `tools/src/<name>.ts` und exportiert `main(args)`. Aufruf immer aus dem Repository-Wurzelverzeichnis:

```
pnpm tool <name> [Argumente]
```

Die Skripte laufen mit `tsx`, damit sie die Engine laden können (ADR 0017). Voraussetzung: `pnpm install`. Nach einem Branch-Wechsel oder Merge erneut ausführen: Kommt eine Abhängigkeit dazu, bricht das Werkzeug sonst mit `ERR_MODULE_NOT_FOUND` ab.

## `score-log` – Spielstandverlauf für die Abnahme von M1

Gibt ein Match als lesbaren deutschen Text aus. Pro Punkt steht eine Zeile in der Reihenfolge Punkt | Aufschläger | Wichtigkeit (Stufe und Bezeichnung, z. B. „Breakball“) | Gewinner des Punkts | Spielstand im Aufschlagspiel oder Tiebreak nach dem Punkt:

```
Punkt  15 | Aufschläger B | Wichtigkeit 1 (Einstand oder 30:30) | Punkt für A | Vorteil A
Punkt  16 | Aufschläger B | Wichtigkeit 3 (Breakball) | Punkt für A | Game
    >>> GAME für A: Games 2:0
```

Beendet der Punkt ein Game, steht dort „Game“; im Tiebreak steht „Tiebreak 3:2“, am Ende des Tiebreaks dessen Endstand. Games im Satz und Sätze im Match stehen nur in den eingerückten Markierungszeilen, also wenn sie sich ändern. Game, Satz, Tiebreak-Beginn, Changeover, Satzpause und Matchende stehen als eigene Markierungszeilen dazwischen.

Die Wichtigkeit gilt für den gespielten Punkt, also für den Stand vor ihm. Ein Tiebreak ist ein Game und hat daher keinen Spielball und keinen Breakball (`docs/design/01-match-loop.md`, „Wichtigkeit“). Dort heißt Stufe 2 „Tiebreak-Punkt“ und Stufe 3 „Tiebreak-Gleichstand“.

Satzergebnisse stehen immer aus Sicht A:B, nach einem Tiebreak mit den Tiebreak-Punkten des Satzverlierers in Klammern, z. B. `6:4, 7:6 (5)` oder `6:7 (5)`. Die Schlusszeile nennt so alle Satzergebnisse (`Endstand nach 154 Punkten: 5:7, 6:7 (4)`). Läuft das Match noch, nennt sie auch den Aufschläger des nächsten Punkts.

### Zufälliges Beispielmatch

```
pnpm tool score-log --match-seed 1 --punktquelle-seed 1 --aufschlaeger-quote 65
```

Spielt ein vollständiges Standard-Match (2 Gewinnsätze, 6 Games, Tiebreak bis 7).

| Option                        | Bedeutung                                                                                     | Standard |
| ----------------------------- | --------------------------------------------------------------------------------------------- | -------- |
| `--match-seed <Zahl>`         | Seed des Matches (Münzwurf um den ersten Aufschlag)                                           | 1        |
| `--punktquelle-seed <Zahl>`   | Seed der Test-Punktquelle (die Punkte)                                                        | 1        |
| `--aufschlaeger-quote <Zahl>` | Wahrscheinlichkeit in Prozent, dass der Aufschläger den Punkt gewinnt (größer 0, kleiner 100) | 65       |

Seeds sind ganze Zahlen von 0 bis 4294967295. Gleiche Seeds und gleiche Quote ergeben immer dieselbe Ausgabe.

### Drehbücher

Vier feste Punktfolgen (Daten in `tools/src/scenarios.ts`), die zugleich automatische Tests sind (`scenarios.test.ts`):

```
pnpm tool score-log --liste
pnpm tool score-log --drehbuch game-und-satz
pnpm tool score-log --drehbuch tiebreak
pnpm tool score-log --drehbuch changeover-rhythmus
pnpm tool score-log --drehbuch matchende
```

Im Drehbuch `matchende` wird nach dem Matchende noch eine Eingabe gesendet; die Ausgabe zeigt die Fehlermeldung der Engine.

## `point-log` – einzelner Ballwechsel für die Abnahme von M2.1

Spielt einen einzelnen Punkt mit der echten Punktsimulation und den Balancing-Werten aus `config/` und gibt ihn Schlag für Schlag als deutschen Text aus:

```
pnpm tool point-log --seed 1
```

```
Aufschlag A, Einstandseite | Seed 1

   1. Aufschlag A: Power, 180 km/h, Netz – Fehler
 1 2. Aufschlag A: Slice, 145 km/h, mittel links | B erreicht ihn knapp
 2 B: Vorhand Lob, 50 km/h, tief Mitte           | A erreicht ihn bequem
 3 A: Vorhand Topspin, 94 km/h, tief links       | B erreicht ihn knapp
 4 B: Vorhand Slice, 76 km/h, tief Mitte         | A erreicht ihn bequem
 5 A: Vorhand Topspin, 94 km/h, tief rechts      | B erreicht ihn nicht

Punkt für A: Winner nach 5 Schlägen
```

- **Links vom Strich** steht der Schlag: Nummer, Spieler, Schlagseite und Schlagtyp, Geschwindigkeit und wohin er gespielt hat, aus seiner Sicht. Trifft der Ball genau die Linie, steht dort „(Linienball)“.
- **Rechts vom Strich** steht, wie der Gegner diesen Ball erreicht. Mit dieser Ankunft spielt er den nächsten Schlag.
- **Fehler** sind Netz, Aus knapp und Aus weit. Ein fehlerhafter Aufschlag hat keine Nummer, weil er nicht als Schlag zählt; ein Doppelfehler hat deshalb gar keinen Schlag.
- Ein Fehler ist **unerzwungen**, wenn der Spieler den Ball davor bequem erreicht hat, sonst **erzwungen**.

| Option                                       | Bedeutung                                                                     | Standard   |
| -------------------------------------------- | ----------------------------------------------------------------------------- | ---------- |
| `--seed <Zahl>`                              | Seed des Ballwechsels, ganze Zahl von 0 bis 4294967295                        | 1          |
| `--spieler-a <Name>`, `--spieler-b <Name>`   | Spielervorlage: `neutral`, `konterspieler`, `aufschlagriese` oder `kuenstler` | `neutral`  |
| `--hand-a <Hand>`, `--hand-b <Hand>`         | `rechts` oder `links`                                                         | `rechts`   |
| `--attribut-a <Name>=<Wert>`, `--attribut-b` | ändert ein Attribut der Vorlage; mehrfach möglich                             | –          |
| `--aufschlaeger <Spieler>`                   | `A` oder `B`                                                                  | `A`        |
| `--seite <Seite>`                            | Aufschlagseite: `einstand` oder `vorteil`                                     | `einstand` |
| `--koordinaten`                              | zeigt unter jedem Schlag die Koordinaten in Dezimetern                        | aus        |
| `--zwischenwerte`                            | zeigt unter jedem Schlag, wie er berechnet wurde                              | aus        |

Attribute: `vorhand`, `rueckhand`, `power`, `topspin`, `slice`, `stop`, `lob`, `netzspiel`, `power-aufschlag`, `kick-aufschlag`, `slice-aufschlag`, `ausdauer`, `schnelligkeit`, `regeneration`, `koerpergroesse` (in cm), `spielintelligenz`, `mentale-staerke`, `selbstvertrauen` und `rueckhandtyp` (`einhaendig` oder `beidhaendig`).

Beispiel: Ein Aufschlagriese mit gutem Slice schlägt gegen einen linkshändigen Künstler von der Vorteilseite auf.

```
pnpm tool point-log --seed 3 --spieler-a aufschlagriese --attribut-a slice=80 --spieler-b kuenstler --hand-b links --seite vorteil --zwischenwerte
```

Der Aufschläger steht immer auf der unteren Platzhälfte. Koordinaten sind absolut zum Platz, die Bereiche sind aus Sicht des Schlagenden benannt (`docs/design/02-punktsimulation.md`, „Koordinatensystem“ und „Zwischenwerte“). Gleiche Optionen und gleiche Balancing-Werte ergeben immer dieselbe Ausgabe. Ungültige Attributwerte lehnt die Engine mit einer englischen Meldung ab.

## Test-Punktquelle

`tools/src/point-source.ts` ist ein Platzhalter, kein Teil der Engine. Sie zieht mit dem Teilstrom `pointSimulation` des Zufallsgenerators der Engine (ADR 0016) und einem eigenen Seed, wer den nächsten Punkt gewinnt, und gibt der Engine von außen die Eingabe „Punktergebnis“. Die Aufschlägerquote ist ein Parameter des Skripts und steht nicht in `config/`. Mit Issue #172 entfällt die Punktquelle.

## `example`

`pnpm tool example [Name]` enthält keine Spiellogik und belegt nur die Ausführung.
