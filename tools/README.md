# Werkzeuge (`tools/`)

Hilfsskripte, die ohne Oberfläche laufen. Jedes Skript liegt als `tools/src/<name>.ts` und exportiert `main(args)`. Aufruf immer aus dem Repository-Wurzelverzeichnis:

```
pnpm tool <name> [Argumente]
```

Die Skripte laufen mit `tsx`, damit sie die Engine laden können (ADR 0017). Voraussetzung: `pnpm install`. Nach einem Branch-Wechsel oder Merge erneut ausführen: Kommt eine Abhängigkeit dazu, bricht das Werkzeug sonst mit `ERR_MODULE_NOT_FOUND` ab.

## `match-log` – Textprotokoll

Spielt ein Match mit der echten Punktsimulation und den Balancing-Werten aus `config/` und gibt es Punkt für Punkt als deutschen Text aus, mit jedem Schlag oder in der Kurzform mit einer Zeile je Punkt. Das Protokoll endet auf Wunsch nach einem Punkt, nach einem Aufschlagspiel, nach einem Satz oder am Matchende.

```
pnpm tool match-log --seed 4 --aufschlaeger A
```

```
Match-Seed 4 | Erster Aufschläger: A

Punkt 1 | 0:0 | Aufschlag A, Einstandseite | Wichtigkeit 0 (normaler Punkt)
 1 1. Aufschlag A: Power, 180 km/h, mittel Mitte | B erreicht ihn unter Druck
 2 B: Rückhand Slice, 76 km/h, tief Mitte        | A erreicht ihn bequem
 3 A: Rückhand Lob, 50 km/h, tief links          | B erreicht ihn bequem
 4 B: Vorhand Topspin, 94 km/h, Netz – Fehler
Punkt für A: Unerzwungener Fehler nach 4 Schlägen | 15:0

...

Punkt 4 | 40:0 | Aufschlag A, Vorteilseite | Wichtigkeit 2 (Spielball)
   1. Aufschlag A: Kick, 139 km/h, Aus knapp – Fehler
 1 2. Aufschlag A: Kick, 134 km/h, mittel rechts | B erreicht ihn unter Druck
 2 B: Rückhand Topspin, 94 km/h, tief Mitte      | A erreicht ihn bequem
 3 A: Rückhand Power, 123 km/h, tief rechts      | B erreicht ihn knapp
 4 B: Rückhand Topspin, 94 km/h, Aus weit – Fehler
Punkt für A: Erzwungener Fehler nach 4 Schlägen | Game

>>> GAME für A: Games 1:0
```

**Kopfzeile eines Punkts:** Nummer | Spielstand vor dem Punkt | Aufschläger und Aufschlagseite | Wichtigkeit (Stufe und Bezeichnung). Der Spielstand steht immer in der Reihenfolge A:B, auch wenn B aufschlägt. Die Wichtigkeit gilt für den Punkt, der gerade gespielt wird (`docs/design/01-match-loop.md`, „Wichtigkeit“).

**Schläge:**

- **Links vom Strich** steht der Schlag: Nummer, Spieler, Schlagseite und Schlagtyp, Geschwindigkeit und wohin er gespielt hat, aus seiner Sicht. Trifft der Ball genau die Linie, steht dort „(Linienball)“, außer der Gegner spielt ihn schon aus der Luft.
- **Rechts vom Strich** steht, wie der Gegner diesen Ball erreicht. Mit dieser Ankunft spielt er den nächsten Schlag.
- **Fehler** sind Netz, Aus knapp und Aus weit. Ein fehlerhafter Aufschlag hat keine Nummer, weil er nicht als Schlag zählt; ein Doppelfehler hat deshalb gar keinen Schlag.
- Ein Fehler ist **unerzwungen**, wenn der Spieler den Ball davor bequem erreicht hat, sonst **erzwungen**.

**Letzte Zeile eines Punkts:** Gewinner, Punktende, Schlagzahl und Spielstand danach. Beendet der Punkt das Aufschlagspiel, steht dort „Game“, und eine eigene Zeile nennt den Gewinner und die Games. Nach einem Tiebreak steht dort stattdessen sein Endstand. Entscheidet das Game den Satz, stehen die Games erst in der folgenden Zeile zum Satz.

| Option                                       | Bedeutung                                                                                                                                                   | Standard              |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `--seed <Zahl>`                              | Seed des Matches, ganze Dezimalzahl von 0 bis 4294967295                                                                                                    | 1                     |
| `--bis <Stopp>`                              | wo das Protokoll endet: `punkt` (nach dem ersten Punkt), `game` (nach dem ersten Aufschlagspiel), `satz` (nach dem ersten Satz) oder `match` (am Matchende) | `game`                |
| `--spieler-a <Name>`, `--spieler-b <Name>`   | Spielervorlage: `neutral`, `konterspieler`, `aufschlagriese` oder `kuenstler`                                                                               | `neutral`             |
| `--hand-a <Hand>`, `--hand-b <Hand>`         | `rechts` oder `links`                                                                                                                                       | `rechts`              |
| `--attribut-a <Name>=<Wert>`, `--attribut-b` | ändert ein Attribut der Vorlage; mehrfach möglich                                                                                                           | –                     |
| `--aufschlaeger <Spieler>`                   | erster Aufschläger: `A` oder `B`                                                                                                                            | Münzwurf aus dem Seed |
| `--kurz`                                     | zeigt je Punkt nur eine Zeile, ohne die Schläge; nicht zusammen mit `--koordinaten` oder `--zwischenwerte`                                                  | aus                   |
| `--koordinaten`                              | zeigt unter jedem Schlag die Koordinaten in Dezimetern                                                                                                      | aus                   |
| `--zwischenwerte`                            | zeigt unter jedem Schlag, wie er berechnet wurde                                                                                                            | aus                   |

Attribute: `vorhand`, `rueckhand`, `power`, `topspin`, `slice`, `stop`, `lob`, `netzspiel`, `power-aufschlag`, `kick-aufschlag`, `slice-aufschlag`, `ausdauer`, `schnelligkeit`, `regeneration`, `koerpergroesse` (in cm), `spielintelligenz`, `mentale-staerke`, `selbstvertrauen` und `rueckhandtyp` (`einhaendig` oder `beidhaendig`).

Beispiel: nur der erste Punkt, ein Aufschlagriese mit gutem Slice schlägt gegen einen linkshändigen Künstler auf.

```
pnpm tool match-log --seed 3 --bis punkt --aufschlaeger A --spieler-a aufschlagriese --attribut-a slice=80 --spieler-b kuenstler --hand-b links --zwischenwerte
```

### Ein ganzer Satz

Mit allen Schlägen hat ein Satz rund 500 Zeilen. `--kurz` zeigt je Punkt nur Kopfzeile und Ergebnis in einer Zeile:

```
pnpm tool match-log --seed 15 --bis satz --kurz
```

```
Match-Seed 15 | Erster Aufschläger: B

Punkt 1 | 0:0 | Aufschlag B, Einstandseite | Wichtigkeit 0 (normaler Punkt) | Punkt für B: Ass nach 1 Schlag | 0:15

...

    >>> GAME für A: Games 6:6 – ein Tiebreak beginnt
Punkt 68 | Tiebreak 0:0 | Aufschlag B, Einstandseite | Wichtigkeit 2 (Tiebreak-Punkt) | Punkt für B: Winner nach 3 Schlägen | Tiebreak 0:1
Punkt 69 | Tiebreak 0:1 | Aufschlag A, Vorteilseite | Wichtigkeit 2 (Tiebreak-Punkt) | Punkt für B: Winner nach 2 Schlägen | Tiebreak 0:2

...

Punkt 73 | Tiebreak 1:4 | Aufschlag A, Vorteilseite | Wichtigkeit 2 (Tiebreak-Punkt) | Punkt für A: Winner nach 3 Schlägen | Tiebreak 2:4
    --- CHANGEOVER: Seitenwechsel, A jetzt oben ---
Punkt 74 | Tiebreak 2:4 | Aufschlag A, Einstandseite | Wichtigkeit 2 (Tiebreak-Punkt) | Punkt für B: Erzwungener Fehler nach 3 Schlägen | Tiebreak 2:5
Punkt 75 | Tiebreak 2:5 | Aufschlag B, Vorteilseite | Wichtigkeit 2 (Tiebreak-Punkt) | Punkt für B: Winner nach 3 Schlägen | Tiebreak 2:6
Punkt 76 | Tiebreak 2:6 | Aufschlag B, Einstandseite | Wichtigkeit 4 (Satzball) | Punkt für B: Winner nach 3 Schlägen | Tiebreak 2:7
    >>> GAME für B – der Satz ist entschieden
    === SATZ für B: 6:7 (2), Sätze 0:1 ===
```

**Markierungen:** Game (mit Hinweis, wenn ein Tiebreak beginnt), Changeover und Satz. Beim Changeover tauschen die Spieler die Platzhälfte; die Zeile nennt, wo Spieler A danach steht („unten“ oder „oben“). Endet das Protokoll mit einem Game, zeigt es den folgenden Changeover nicht mehr, ebenso wenig die Satzpause nach dem Satz.

### Ein ganzes Match

Mit allen Schlägen hat ein Match rund 1.300 Zeilen, in der Kurzform rund 200:

```
pnpm tool match-log --seed 20 --bis match --kurz
```

```
Match-Seed 20 | Erster Aufschläger: A

Punkt 1 | 0:0 | Aufschlag A, Einstandseite | Wichtigkeit 0 (normaler Punkt) | Punkt für A: Winner nach 5 Schlägen | 15:0

...

    >>> GAME für B – der Satz ist entschieden
    === SATZ für B: 6:7 (3), Sätze 0:1 ===
    --- SATZPAUSE: Seitenwechsel, A jetzt unten ---
Punkt 84 | 0:0 | Aufschlag B, Einstandseite | Wichtigkeit 0 (normaler Punkt) | Punkt für B: Erzwungener Fehler nach 4 Schlägen | 0:15

...

Punkt 89 | 30:40 | Aufschlag B, Vorteilseite | Wichtigkeit 2 (Spielball) | Punkt für B: Ass nach 1 Schlag | Game
    >>> GAME für B: Games 0:1, Sätze 0:1
    --- CHANGEOVER: Seitenwechsel, A jetzt oben ---

...

Punkt 185 | Vorteil B | Aufschlag B, Vorteilseite | Wichtigkeit 5 (Matchball) | Punkt für B: Winner nach 3 Schlägen | Game
    >>> GAME für B – der Satz ist entschieden
    === SATZ für B: 3:6, Sätze 1:2 ===
    *** MATCHENDE: B gewinnt 2:1 (7:6 (3), 4:6, 6:3) ***
```

- **Punktnummern** laufen über das ganze Match durch.
- **Game:** Sobald ein Satz beendet ist, nennt die Zeile auch den Stand in Sätzen. Beim Game, das den Satz entscheidet, steht er erst in der folgenden Zeile zum Satz.
- **Satzpause:** Die Zeile sagt, ob die Spieler die Platzhälfte tauschen. Das tun sie nur nach einem Satz mit ungerader Zahl von Games.
- **Matchende:** Nur diese letzte Zeile ist aus Sicht des Gewinners geschrieben, auch die Satzergebnisse in der Klammer. Überall sonst steht Spieler A vor Spieler B. Im Beispiel endet der dritte Satz deshalb in seiner eigenen Zeile 3:6 und in der letzten Zeile 6:3.

### Koordinaten und Ausgabe

Spieler A beginnt auf der unteren Platzhälfte, Spieler B auf der oberen. Koordinaten sind absolut zum Platz, die Bereiche sind aus Sicht des Schlagenden benannt (`docs/design/02-punktsimulation.md`, „Koordinatensystem“ und „Zwischenwerte“). Gleiche Optionen und gleiche Balancing-Werte ergeben immer dieselbe Ausgabe. Ungültige Attributwerte lehnt die Engine mit einer englischen Meldung ab.

## `mass-test` – Massentest

Spielt viele Matches mit der echten Engine und den Balancing-Werten aus `config/` und vergleicht die Ergebnisse mit den Zielgrößen aus `docs/design/balancing.md`. Er läuft nur auf Aufruf, nie in `pnpm test` oder der CI. **Claude startet ihn nur auf ausdrückliche Ansage des Projektinhabers im Gespräch.** Das gilt auch für `--uebernehmen`.

```
pnpm tool mass-test
```

Ein voller Lauf spielt 68 Paarungen mit je 1000 Matches und dauert je nach Rechner 10 bis 15 Minuten. Danach steht die Übersicht in der Konsole, und der Lauf liegt mit zwei Dateien in `tools/mass-test-results/`:

- **Bericht** (`.md`): zum Lesen, am bequemsten auf GitHub
- **Daten** (`.json`): alle Ergebnisse mit Seed, Code-Stand und allen verwendeten Werten, für spätere Auswertungen. Dazu kommen die **Rohzählungen** (`rawCounts`): eine Zeile je Paarung, darin je Zähler eine Liste mit einer Zahl je Gruppe von Matches, z. B. `"points":[6512,6498,…]`.

| Option                | Bedeutung                                                                                         | Standard                  |
| --------------------- | ------------------------------------------------------------------------------------------------- | ------------------------- |
| `--seed <Zahl>`       | Seed des Laufs, ganze Dezimalzahl von 0 bis 4294967295                                            | 1                         |
| `--matches <Zahl>`    | Matches je Paarung; weniger geht schneller, schwankt aber stärker                                 | 1000                      |
| `--bereich <Name>`    | nur ein Teil: `raenge`, `archetypen` oder `attribute`; zeigt den ganzen Bericht und speichert nie | alles                     |
| `--notiz "<Text>"`    | was an diesem Lauf anders ist; steht im Bericht                                                   | –                         |
| `--vergleich <Datei>` | Name eines gespeicherten Laufs, mit dem verglichen wird                                           | letzter übernommener Lauf |
| `--uebernehmen`       | speichert den Lauf als übernommen; nicht zusammen mit `--bereich` oder `--ohne-speichern`         | Versuch                   |
| `--ohne-speichern`    | zeigt den ganzen Bericht, ohne ihn zu speichern                                                   | aus                       |

### Arbeiten mit dem Massentest

1. Werte in `config/` ändern und den betroffenen Bereich allein ausprobieren: `pnpm tool mass-test --bereich archetypen`
2. Passt die Richtung, einen vollen Lauf speichern: `pnpm tool mass-test --notiz "Laufgeschwindigkeit +10 %"`
3. Am Ende eines Balancing-Pull-Requests den Stand übernehmen: `pnpm tool mass-test --uebernehmen --notiz "…"`

**Versuch oder übernommen:** Jeder volle Lauf bleibt in der Historie. Verglichen wird aber immer mit dem letzten **übernommenen** Lauf, damit Versuche den Vergleich nicht verfälschen.

### Bericht lesen

- **Übersicht:** wie viele Kennzahlen je Gruppe getroffen, daneben oder eine Warnung sind, in Klammern der Vergleichsstand, darunter die größten Ausreißer.
- **Bewertung:** nach den Toleranzen in `docs/design/balancing.md`. Ein „–“ heißt, dass es keinen Sollwert oder keine Toleranz gibt. Der Vergleichsstand wird mit den heutigen Sollwerten neu bewertet.
- **(Zufall):** Die Änderung ist so klein, dass sie auch bei zwei unabhängigen Läufen mit gleichen Werten vorkommt. Von 20 rein zufälligen Änderungen bleibt etwa eine ohne diesen Hinweis; eine einzelne kleine Änderung sagt deshalb wenig.
- **Gleicher Seed:** Der Vergleichslauf hat normalerweise denselben Seed und damit dieselben Testspieler. Dann ist der Hinweis eher zu vorsichtig, vor allem beim Anteil gewonnener Punkte: Eine kleine echte Änderung kann „(Zufall)“ heißen. Zur Kontrolle beide Stände mit einem anderen `--seed` spielen; jeder Seed ergibt andere Matches.
- **Durchgang 1 und 2:** gleichmäßige Testspieler und solche mit gemischten Stärken und Schwächen.
- **Abgebrochene Matches:** Erreicht ein Ballwechsel die Obergrenze der Schläge, bricht die Engine das Match ab. Es zählt nicht mit, und der Bericht nennt Paarung, Seed und Meldung.

Gleicher Seed, gleiche Zahl der Matches und gleiche Werte ergeben immer dieselben Ergebnisse. Ein Bereich allein spielt genau dieselben Matches wie im vollen Lauf.

### Rohzählungen auswerten

Neue Kennzahlen lassen sich auch für alte Läufe berechnen: `fromRawCounts` in `tools/src/mass-test/raw-counts.ts` macht aus den Rohzählungen wieder die Zählungen des Laufs, und `measureAll` berechnet daraus die Kennzahlen. Läufe der Formatversion 1 haben keine Rohzählungen.

**Grenze:** Die Rohzählungen müssen zu den heutigen Zählern und Paarungen passen. Nach einem neuen oder umbenannten Zähler oder einer entfernten Paarung lehnt `fromRawCounts` ältere Läufe ganz ab, auch für Kennzahlen, die davon nicht abhängen. Die Daten bleiben erhalten. Wer so etwas ändert, legt dabei fest, wie ältere Läufe gelesen werden.

## `real-data` – Zielgrößen aus echten Daten

Berechnet die Sollwerte in `docs/design/balancing.md` aus echten Matches der Herren auf Hartplatz und stellt beides nebeneinander. Das Werkzeug läuft nur auf Aufruf, nie in `pnpm test` oder der CI, und lädt selbst nichts aus dem Netz (ADR 0019).

### Daten holen

Die Rohdaten gehören nicht ins Repository. Einmalig einen Ordner **außerhalb** davon anlegen, z. B. `tennis-daten` neben dem Repository, und darin ausführen (zusammen gut 2 GB):

```
git clone https://github.com/Aneeshers/tennis-sackmann-archive
git -C tennis-sackmann-archive checkout 83733587353df8a41f2fd4f516147d5aa83f5a8d
git clone https://github.com/JeffSackmann/tennis_MatchChartingProject
git -C tennis_MatchChartingProject checkout 4d704ceefc1348940b5daaab15d8c424ee21d984
```

- **Fester Datenstand:** Die Sollwerte stammen aus genau diesen Commits. Bei einem anderen Stand rechnet das Werkzeug trotzdem, warnt aber am Ende der Ausgabe.
- **Aufheben:** Die Original-Repositories der Matchdaten sind nicht mehr öffentlich. Auch die Archivkopie kann verschwinden.
- **Lizenz:** Daten von Jeff Sackmann / Tennis Abstract und dem Match Charting Project, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), nur nicht-kommerzielle Nutzung.

### Aufruf

```
pnpm tool real-data --daten ../tennis-daten
```

Das dauert einige Sekunden. Die Ausgabe ist Markdown und lässt sich mit `pnpm -s tool real-data --daten ../tennis-daten > auswertung.md` in eine Datei leiten. Fehlen Dateien, nennt das Werkzeug sie.

### Ausgabe lesen

- **Soll:** der Wert aus `docs/design/balancing.md`, **Ergebnis:** der Wert aus den Daten mit einer Nachkommastelle mehr
- **Urteil:** „bestätigt“, wenn das Ergebnis gerundet den Sollwert ergibt, sonst „weicht ab“. Sollwerte ändert nur der Projektinhaber.
- **Letzte Spalte:** wie viele Matches, Punkte oder Schläge hinter dem Wert stehen

Was gezählt wird, z. B. welche Turniere zu einer Ebene gehören, steht in `docs/design/balancing.md` bei den Zielgrößen.

## `example`

`pnpm tool example [Name]` enthält keine Spiellogik und belegt nur die Ausführung.
