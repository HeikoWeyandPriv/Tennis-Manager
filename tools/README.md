# Werkzeuge (`tools/`)

Hilfsskripte, die ohne Oberfläche laufen. Jedes Skript liegt als `tools/src/<name>.ts` und exportiert `main(args)`. Aufruf immer aus dem Repository-Wurzelverzeichnis:

```
pnpm tool <name> [Argumente]
```

Die Skripte laufen mit `tsx`, damit sie die Engine laden können (ADR 0017). Voraussetzung: `pnpm install`. Nach einem Branch-Wechsel oder Merge erneut ausführen: Kommt eine Abhängigkeit dazu, bricht das Werkzeug sonst mit `ERR_MODULE_NOT_FOUND` ab.

## `match-log` – Textprotokoll

Spielt ein Match mit der echten Punktsimulation und den Balancing-Werten aus `config/` und gibt es Punkt für Punkt und Schlag für Schlag als deutschen Text aus. Zurzeit endet das Protokoll nach einem Punkt oder nach einem Aufschlagspiel; Satz (#174) und ganzes Match (#143) folgen.

```
pnpm tool match-log --seed 4 --aufschlaeger A
```

```
Match-Seed 4 | Erster Aufschläger: A

Punkt 1 | 0:0 | Aufschlag A, Einstandseite | Wichtigkeit 0 (normaler Punkt)
 1 1. Aufschlag A: Power, 180 km/h, mittel Mitte | B erreicht ihn knapp
 2 B: Rückhand Slice, 76 km/h, tief Mitte        | A erreicht ihn bequem
 3 A: Rückhand Lob, 50 km/h, tief links          | B erreicht ihn bequem
 4 B: Vorhand Topspin, 94 km/h, Netz – Fehler
Punkt für A: Unerzwungener Fehler nach 4 Schlägen | 15:0

...

Punkt 4 | 40:0 | Aufschlag A, Vorteilseite | Wichtigkeit 2 (Spielball)
   1. Aufschlag A: Kick, 139 km/h, Aus knapp – Fehler
 1 2. Aufschlag A: Kick, 134 km/h, mittel rechts | B erreicht ihn unter Druck
 2 B: Rückhand Topspin, 94 km/h, tief Mitte      | A erreicht ihn bequem
 3 A: Rückhand Power, 123 km/h, tief rechts      | B erreicht ihn nicht
Punkt für A: Winner nach 3 Schlägen | Game

>>> GAME für A: Games 1:0
```

**Kopfzeile eines Punkts:** Nummer | Spielstand vor dem Punkt | Aufschläger und Aufschlagseite | Wichtigkeit (Stufe und Bezeichnung). Der Spielstand steht immer in der Reihenfolge A:B, auch wenn B aufschlägt. Die Wichtigkeit gilt für den Punkt, der gerade gespielt wird (`docs/design/01-match-loop.md`, „Wichtigkeit“).

**Schläge:**

- **Links vom Strich** steht der Schlag: Nummer, Spieler, Schlagseite und Schlagtyp, Geschwindigkeit und wohin er gespielt hat, aus seiner Sicht. Trifft der Ball genau die Linie, steht dort „(Linienball)“.
- **Rechts vom Strich** steht, wie der Gegner diesen Ball erreicht. Mit dieser Ankunft spielt er den nächsten Schlag.
- **Fehler** sind Netz, Aus knapp und Aus weit. Ein fehlerhafter Aufschlag hat keine Nummer, weil er nicht als Schlag zählt; ein Doppelfehler hat deshalb gar keinen Schlag.
- Ein Fehler ist **unerzwungen**, wenn der Spieler den Ball davor bequem erreicht hat, sonst **erzwungen**.

**Letzte Zeile eines Punkts:** Gewinner, Punktende, Schlagzahl und Spielstand danach. Beendet der Punkt das Aufschlagspiel, steht dort „Game“, und eine eigene Zeile nennt den Gewinner und die Games.

| Option                                       | Bedeutung                                                                                            | Standard              |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------- |
| `--seed <Zahl>`                              | Seed des Matches, ganze Zahl von 0 bis 4294967295                                                    | 1                     |
| `--bis <Stopp>`                              | wo das Protokoll endet: `punkt` (nach dem ersten Punkt) oder `game` (nach dem ersten Aufschlagspiel) | `game`                |
| `--spieler-a <Name>`, `--spieler-b <Name>`   | Spielervorlage: `neutral`, `konterspieler`, `aufschlagriese` oder `kuenstler`                        | `neutral`             |
| `--hand-a <Hand>`, `--hand-b <Hand>`         | `rechts` oder `links`                                                                                | `rechts`              |
| `--attribut-a <Name>=<Wert>`, `--attribut-b` | ändert ein Attribut der Vorlage; mehrfach möglich                                                    | –                     |
| `--aufschlaeger <Spieler>`                   | erster Aufschläger: `A` oder `B`                                                                     | Münzwurf aus dem Seed |
| `--koordinaten`                              | zeigt unter jedem Schlag die Koordinaten in Dezimetern                                               | aus                   |
| `--zwischenwerte`                            | zeigt unter jedem Schlag, wie er berechnet wurde                                                     | aus                   |

Attribute: `vorhand`, `rueckhand`, `power`, `topspin`, `slice`, `stop`, `lob`, `netzspiel`, `power-aufschlag`, `kick-aufschlag`, `slice-aufschlag`, `ausdauer`, `schnelligkeit`, `regeneration`, `koerpergroesse` (in cm), `spielintelligenz`, `mentale-staerke`, `selbstvertrauen` und `rueckhandtyp` (`einhaendig` oder `beidhaendig`).

Beispiel: nur der erste Punkt, ein Aufschlagriese mit gutem Slice schlägt gegen einen linkshändigen Künstler auf.

```
pnpm tool match-log --seed 3 --bis punkt --aufschlaeger A --spieler-a aufschlagriese --attribut-a slice=80 --spieler-b kuenstler --hand-b links --zwischenwerte
```

Spieler A beginnt auf der unteren Platzhälfte, Spieler B auf der oberen. Koordinaten sind absolut zum Platz, die Bereiche sind aus Sicht des Schlagenden benannt (`docs/design/02-punktsimulation.md`, „Koordinatensystem“ und „Zwischenwerte“). Gleiche Optionen und gleiche Balancing-Werte ergeben immer dieselbe Ausgabe. Ungültige Attributwerte lehnt die Engine mit einer englischen Meldung ab.

## `example`

`pnpm tool example [Name]` enthält keine Spiellogik und belegt nur die Ausführung.
