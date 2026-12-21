# Werkzeuge (`tools/`)

Hilfsskripte, die ohne Oberfläche laufen. Jedes Skript liegt als `tools/src/<name>.ts` und exportiert `main(args)`. Aufruf immer aus dem Repository-Wurzelverzeichnis:

```
pnpm tool <name> [Argumente]
```

Die Skripte laufen mit `tsx`, damit sie die Engine laden können (ADR 0017). Voraussetzung: `pnpm install`.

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

## Test-Punktquelle

`tools/src/point-source.ts` ist ein Platzhalter, kein Teil der Engine. Sie zieht mit dem Teilstrom `pointSimulation` des Zufallsgenerators der Engine (ADR 0016) und einem eigenen Seed, wer den nächsten Punkt gewinnt, und gibt der Engine von außen die Eingabe „Punktergebnis“. Die Aufschlägerquote ist ein Parameter des Skripts und steht nicht in `config/`. Mit M2 entfällt die Punktquelle.

## `example`

`pnpm tool example [Name]` enthält keine Spiellogik und belegt nur die Ausführung.
