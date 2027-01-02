# Code-Konventionen

Verbindlich für jede Umsetzung (ADR 0014). Kurz und prüfbar: Jede Regel nennt in der Spalte „Prüfung“, wer sie durchsetzt. Automatische Prüfungen laufen in der CI (`pnpm format:check`, `pnpm typecheck`, `pnpm lint`) und lassen sie bei einem Verstoß fehlschlagen. Mit **manuell** gekennzeichnete Regeln prüft der Projektinhaber im Pull-Request-Review.

Konfiguration: [`eslint.config.js`](../../eslint.config.js), [`.prettierrc.json`](../../.prettierrc.json), [`tsconfig.base.json`](../../tsconfig.base.json).

## 1. Sprache

| Regel                                                                                                                                                                                                                                                                          | Prüfung |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| Bezeichner und Code-Kommentare sind **englisch**.                                                                                                                                                                                                                              | manuell |
| Dokumentation, Issues und Pull Requests bleiben **deutsch** (siehe `CLAUDE.md`).                                                                                                                                                                                               | manuell |
| Texte, die Spielende sehen (Oberfläche), sind deutsch. Fehlermeldungen für Entwickelnde (`Error`-Meldungen, Logs) sind englisch. Ausnahme: Konsolenausgaben der Test- und Hilfswerkzeuge in `tools/` dürfen deutsch sein. Geworfene `Error`-Meldungen sind auch dort englisch. | manuell |
| Jeder Bezeichner, der einen Spielbegriff meint, verwendet den englischen Bezeichner aus der Tabelle unten. Neue Spielbegriffe kommen zuerst ins Glossar (Regel 7).                                                                                                             | manuell |
| Ein Glossarbegriff hat genau einen englischen Bezeichner; keine Synonyme (z. B. nicht `shot` für `Schlag` und `stroke` nebeneinander).                                                                                                                                         | manuell |

### Zuordnung Glossarbegriff → Bezeichner

Mehrwortbegriffe werden je nach Kontext zu `camelCase` (Variable, Funktion), `PascalCase` (Typ) oder `UPPER_CASE` (Konstante). Die Tabelle nennt die Grundform in `camelCase`. Neue Einträge werden alphabetisch einsortiert, es gibt nur diese eine Tabelle. Neue Einträge stehen auch im Glossar. Bei einzelnen Attributen sowie Schlag- und Aufschlagtypen genügt dort der Sammelbegriff („Attribut“, „Schlagtyp“, „Aufschlagtyp“).

| Glossarbegriff          | Bezeichner           |
| ----------------------- | -------------------- |
| Ablaufmodus             | `playbackMode`       |
| Ankunft                 | `arrival`            |
| Ankunftsband            | `arrivalBand`        |
| Ankunftsqualität        | `arrivalQuality`     |
| Ansichtsmodus           | `viewMode`           |
| Anspruch                | `shotDemand`         |
| Archetyp                | `archetype`          |
| Ass                     | `ace`                |
| Attribut                | `attribute`          |
| Aufschlag               | `serve`              |
| Aufschläger             | `server`             |
| Aufschlagfeld           | `serviceBox`         |
| Aufschlagmix            | `serveMix`           |
| Aufschlagseite          | `serviceSide`        |
| Aufschlagtyp            | `serveType`          |
| Aufsetzpunkt            | `bouncePoint`        |
| Ausdauer                | `stamina`            |
| Ausführung              | `execution`          |
| Auslauf                 | `runOff`             |
| Ausrollen               | `rollOut`            |
| Ausschwung              | `followThrough`      |
| Ballspur                | `trail`              |
| Balancing-Werte         | `balancing`          |
| Ball aus der Luft       | `airShot`            |
| Benannter Bereich       | `namedArea`          |
| Belag                   | `surface`            |
| Bereich (Massentest)    | `section`            |
| Bewertung               | `rating`             |
| Breakball               | `breakPoint`         |
| Changeover              | `changeover`         |
| Detailtiefe             | `detail`             |
| Doppelfehler            | `doubleFault`        |
| Drehbuch                | `scenario`           |
| Durchgang               | `pass`               |
| Ebene                   | `level`              |
| Echte Daten             | `realData`           |
| Eignung                 | `suitability`        |
| Eingabe                 | `input`              |
| Einstand                | `deuce`              |
| Endposition             | `endPosition`        |
| Endstand                | `finalScore`         |
| Energie                 | `energy`             |
| Entwickler-Werkzeuge    | `developerTools`     |
| Entwicklermodus         | `developerMode`      |
| Ereignis (ADR 0012)     | `event`              |
| Ergebnisbildschirm      | `resultScreen`       |
| Erholungsposition       | `recoveryPosition`   |
| Erster Aufschläger      | `firstServer`        |
| Erzwungener Fehler      | `forcedError`        |
| Fähigkeit               | `skill`              |
| Flugprofil              | `flightProfile`      |
| Flugzeit                | `flightTime`         |
| Game                    | `game`               |
| Games pro Satz          | `gamesPerSet`        |
| Gelaufene Strecke       | `distanceCovered`    |
| Geschwindigkeit         | `ballSpeed`          |
| Geschwindigkeitsregler  | `speedControl`       |
| Gewinner                | `winningPlayer`      |
| Gewinnsätze             | `setsToWin`          |
| Händigkeit              | `handedness`         |
| Kennzahl                | `figure`             |
| Kennzahlgruppe          | `figureGroup`        |
| Kick-Aufschlag          | `kickServe`          |
| Kontaktpunkt            | `contactPoint`       |
| Koordinate              | `coordinate`         |
| Körpergröße             | `height`             |
| Lauf (Massentest)       | `run`                |
| Laufgeschwindigkeit     | `runningSpeed`       |
| Laufweg                 | `movement`           |
| Linienabstand           | `lineMargin`         |
| Linienball              | `lineBall`           |
| Lob                     | `lob`                |
| Machbarkeit             | `feasibility`        |
| Markierung              | `marker`             |
| Massentest              | `massTest`           |
| Match-Konfiguration     | `matchConfig`        |
| Match-Start             | `matchStart`         |
| Match-Zustand           | `matchState`         |
| Matchball               | `matchPoint`         |
| Mentale Stärke          | `mentalStrength`     |
| Mischung (Testspieler)  | `variation`          |
| Momentum                | `momentum`           |
| Münzwurf                | `coinToss`           |
| Nächsten Punkt spielen  | `playPoint`          |
| Netzangriff             | `netAttack`          |
| Netzposition            | `netPosition`        |
| Netzspiel               | `netPlay`            |
| Netzstelle              | `netSpot`            |
| Neutraler Testspieler   | `neutral`            |
| Nummer des Aufschlags   | `serveNumber`        |
| Offenes Feld            | `openCourt`          |
| Optimale Entfernung     | `optimalDistance`    |
| Optimaler Schlagort     | `optimalHitPoint`    |
| Paarung                 | `pairing`            |
| Pauseneinblendung       | `breakNotice`        |
| Persönlicher Anspruch   | `personalShotDemand` |
| Platzhälfte             | `courtHalf`          |
| Platzmaße               | `court`              |
| Power                   | `power`              |
| Power-Aufschlag         | `powerServe`         |
| Protokollierter Punkt   | `loggedPoint`        |
| Punkt (Spielstand)      | `point`              |
| Punkt simulieren        | `simulatePoint`      |
| Punktanteil             | `pointShare`         |
| Punktende               | `pointEnding`        |
| Punktfortschritt        | `pointProgress`      |
| Punktsimulation         | `pointSimulation`    |
| Rallye                  | `rally`              |
| Rangbereich             | `rankRange`          |
| Reaktionszeit           | `reactionTime`       |
| Regeneration            | `regeneration`       |
| Return                  | `return`             |
| Risiko                  | `risk`               |
| Rohzählungen            | `rawCounts`          |
| Rückhand                | `backhand`           |
| Rückhandtyp             | `backhandType`       |
| Rückschläger            | `receiver`           |
| Satz                    | `set`                |
| Satzball                | `setPoint`           |
| Satzergebnis            | `setResult`          |
| Satzpause               | `setBreak`           |
| Schlag                  | `shot`               |
| Schlag-Ereignis         | `shotEvent`          |
| Schlagauflösung         | `shotResolution`     |
| Schlagender Spieler     | `hittingPlayer`      |
| Schlagmix               | `shotMix`            |
| Schlagseite             | `shotSide`           |
| Schlagtiefe             | `depth`              |
| Schlagtyp               | `shotType`           |
| Schlagtyp des Schlagmix | `shotMixType`        |
| Schlagwahl              | `shotChoice`         |
| Schlagzahl              | `shotCount`          |
| Schlussbild             | `finalPicture`       |
| Schmetterball           | `smash`              |
| Schnelligkeit           | `quickness`          |
| Schritt-Funktion        | `step`               |
| Seed                    | `seed`               |
| Selbstvertrauen         | `confidence`         |
| Sicherheitsziel         | `safeTarget`         |
| Siegquote               | `winRate`            |
| Situationsfilter        | `situationFilter`    |
| Slice                   | `slice`              |
| Slice-Aufschlag         | `sliceServe`         |
| Sollwert                | `target`             |
| Spielball               | `gamePoint`          |
| Spieler                 | `player`             |
| Spielerposition         | `playerPosition`     |
| Spielervorlage          | `playerTemplate`     |
| Spielintelligenz        | `gameIntelligence`   |
| Spielstand              | `score`              |
| Spielzustand (ADR 0003) | `gameState`          |
| Stärke (Testspieler)    | `strength`           |
| Startbild               | `startScreen`        |
| Stop                    | `dropShot`           |
| Streuung                | `scatter`            |
| Taktik                  | `tactics`            |
| Teilstrom               | `rngStream`          |
| Standardtaktik          | `defaultTactics`     |
| Tempoanteil             | `speedShare`         |
| Tendenz                 | `tendency`           |
| Testspieler             | `testPlayer`         |
| Textprotokoll           | `matchLog`           |
| Tiebreak                | `tiebreak`           |
| Tiebreak-Punkte         | `tiebreakPoints`     |
| Toleranz                | `tolerance`          |
| Topspin                 | `topspin`            |
| Übergabe                | `handover`           |
| Übernommener Lauf       | `adopted`            |
| Unerzwungener Fehler    | `unforcedError`      |
| Verbleibende Abweichung | `remainingDeviation` |
| Versuch                 | `trial`              |
| Vorhand                 | `forehand`           |
| Volley                  | `volley`             |
| Volleypunkt             | `volleyPoint`        |
| Vorspulen               | `fastForward`        |
| Vorteil                 | `advantage`          |
| Wichtigkeit             | `importance`         |
| Winner                  | `winner`             |
| Zählformat              | `scoringFormat`      |
| Zeitreserve             | `timeReserve`        |
| Zielgröße               | `benchmark`          |
| Zielposition            | `targetPosition`     |
| Zielpunkt               | `targetPoint`        |
| Zielseite               | `targetSide`         |
| Zielwahl                | `targetChoice`       |
| Zuschlag                | `surcharge`          |
| Zwischenwerte           | `intermediateValues` |
| Zufallsgenerator        | `rng`                |

Ergänzung für Werte, die im Glossar als Aufzählung stehen (z. B. Schlagtypen, benannte Bereiche, Archetypen, Beläge): String-Literale in `camelCase`, englisch, z. B. `"topspin"`, `"slice"`, `"deepLeft"` (tief links), `"outClose"` (Aus knapp), `"outFar"` (Aus weit), `counterpuncher` (Konterspieler), `bigServer` (Aufschlagriese), `artist` (Künstler), `"deuce"` und `"advantage"` (Aufschlagseite), `"clay"`, `"grass"`, `"hardCourt"`. Neue Werte werden im Glossar oder im betroffenen Design-Dokument ergänzt, bevor sie im Code stehen.

Mehrdeutige Fälle (kein passender Eintrag in der Tabelle): anhalten, im Issue nachfragen und die Tabelle im selben Pull Request ergänzen (Regel 2 und 7 aus `CLAUDE.md`).

## 2. Benennung und Dateistruktur

| Regel                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Prüfung                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Typen, Interfaces, React-Komponenten:** `PascalCase`. Interfaces ohne Präfix `I`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | ESLint `naming-convention`                                                                                                                                                |
| **Funktionen, Variablen, Parameter, Eigenschaften:** `camelCase`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | ESLint `naming-convention`                                                                                                                                                |
| **Konstanten** (Modulebene, unveränderlicher Wert): `UPPER_CASE`. Balancing-Werte sind keine Konstanten im Code, sondern Konfiguration (Abschnitt 3).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | ESLint `naming-convention` (nur Format)                                                                                                                                   |
| **Dateien und Ordner:** `kebab-case`, z. B. `point-simulation.ts`. Ausnahme: Dateien mit einer React-Komponente heißen wie die Komponente (`MatchView.tsx`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | manuell                                                                                                                                                                   |
| **Testdateien** liegen neben der getesteten Datei und heißen `<name>.test.ts` bzw. `<name>.test.tsx`. Andere Testformen (`*.spec.ts`, Ordner `__tests__`) werden nicht verwendet. Geprüft werden die ganzen Paketordner (`packages/engine`, `packages/match-text`, `packages/app`, `tools`, `config`), nicht nur `src/`. Setup-Dateien wie `packages/app/src/test-setup.ts` sind keine Testdateien und davon nicht betroffen. Browsertests heißen `<name>.e2e.ts` und liegen in `packages/app/e2e/` (ADR 0008).                                                                                                                                                                      | Skript `tools/src/check-test-files.ts`, Teil von `pnpm lint`; Browsertests manuell                                                                                        |
| **Keine Default-Exporte** im Quellcode; benannte Exporte verwenden. Ausgenommen sind Konfigurationsdateien der Werkzeuge (`vite.config.ts` usw.).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | ESLint `no-restricted-exports`                                                                                                                                            |
| **Öffentliche Schnittstelle:** Ein Paket exportiert nur über `src/index.ts`. Andere Pakete importieren nichts aus tieferen Pfaden eines Pakets. Die Namen der Laufzeit-Exporte der Engine stehen als ausgeschriebene Liste in `packages/engine/src/index.test.ts`; jede Änderung der Schnittstelle wird dort bewusst nachgezogen (exportierte Typen deckt das nicht ab).                                                                                                                                                                                                                                                                                                             | ESLint `no-restricted-imports` (tiefe Pfade); Laufzeit-Exporte der Engine per Test                                                                                        |
| **Importe zwischen Paketen:** `engine` importiert nichts aus dem Workspace und keine UI-, Darstellungs- oder Persistenz-Bibliotheken (ADR 0003, ADR 0004). `app` und `tools` dürfen `engine`, `config` und `match-text` nutzen. `config` und `match-text` importieren aus `engine` nur Typen (ADR 0013, ADR 0020). Relative Importe führen nie aus dem eigenen Paket hinaus. Grenzen der Prüfung: Umwege wie `./a/../../..` werden nicht sicher erkannt, dynamisches `import()` und `require()` gar nicht, in `config` und `match-text` ebenso wenig `export { type … } from` (statt `export type { … } from`); unterhalb von 8 Ordnerebenen in einem Paket ist jedes `..` verboten. | ESLint `no-restricted-imports` (je Ordnertiefe); nur Typen in `config` und `match-text`: ESLint `@typescript-eslint/no-restricted-imports`, `no-import-type-side-effects` |
| **Keine Browser-APIs, keine Systemzeit, kein `Math.random`** in `packages/engine` (ADR 0003).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | ESLint `no-restricted-globals`, `no-restricted-properties`                                                                                                                |
| **Keine Konsolenausgabe** in `packages/*/src`; `tools/` darf `console` nutzen.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | ESLint `no-console`                                                                                                                                                       |
| **Keine Spiellogik** in React-Komponenten, Stores oder der Match-Darstellung: Was auf dem Feld passiert, berechnet nur die Engine. Wann der nächste Punkt gespielt wird und wann die Taktik geändert werden darf, entscheidet die Oberfläche (ADR 0003).                                                                                                                                                                                                                                                                                                                                                                                                                             | manuell                                                                                                                                                                   |
| **Formatierung** (Einrückung, Anführungszeichen, Zeilenlänge 100, Semikolons) übernimmt Prettier. Nicht von Hand diskutieren.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Prettier (`pnpm format:check`)                                                                                                                                            |

### Aufbau der Pakete

```
packages/engine/src/
  index.ts          öffentliche Schnittstelle (ADR 0003)
  <bereich>/        ein Ordner je Fachbereich, benannt nach Glossarbegriffen
                    (z. B. point-simulation/, energy/, momentum/)
packages/app/src/
  main.tsx          Einstiegspunkt
  <bildschirm>/     ein Ordner je Bildschirm bzw. Funktionsbereich mit Komponenten,
                    zugehörigem Store und Tests
packages/app/e2e/   Browsertests gegen den Build (ADR 0008)
packages/match-text/src/
                    deutsche Texte zum Match für app und tools (ADR 0020)
config/src/         Balancing-Werte, Spielervorlagen und Testspieler (ADR 0013)
tools/src/          ein Skript je Datei, exportiert main(args) (siehe overview.md)
```

Neue Ordner innerhalb eines Pakets sind erlaubt. Neue Pakete sind eine Architekturentscheidung und brauchen einen ADR (ADR 0004).

## 3. Typisierung und Fehlerbehandlung

| Regel                                                                                                                                                                                       | Prüfung                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| **Strikter Modus** mit den Optionen aus `tsconfig.base.json` (u. a. `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`). Optionen werden nicht abgeschwächt.                | TypeScript (`pnpm typecheck`); Abschwächung: manuell                |
| **Kein `any`.** Unbekannte Werte sind `unknown` und werden vor der Verwendung eingegrenzt.                                                                                                  | ESLint `no-explicit-any`                                            |
| **Keine Typumgehungen:** kein `// @ts-ignore`, kein `// @ts-nocheck`; `// @ts-expect-error` nur mit Begründung (mindestens 10 Zeichen). Kein `as`-Cast, der Typen nur zum Schweigen bringt. | ESLint `ban-ts-comment`; `as`-Casts: manuell                        |
| **Keine Non-Null-Assertion** (`x!`) außerhalb von Tests. Stattdessen prüfen oder den Typ ändern.                                                                                            | ESLint `no-non-null-assertion`                                      |
| **`type` statt `interface`** für Datentypen.                                                                                                                                                | ESLint `consistent-type-definitions`                                |
| **Typ-Importe** mit `import type`.                                                                                                                                                          | ESLint `consistent-type-imports`, TypeScript `verbatimModuleSyntax` |
| **Kein `enum`.** Stattdessen String-Union-Typen (`type Surface = "clay" \| "grass" \| "hardCourt"`). Grund: serialisierbar und mit Node Type Stripping lauffähig.                           | ESLint `no-restricted-syntax`                                       |
| **Öffentliche Funktionen der Engine** haben explizite Parameter- und Rückgabetypen.                                                                                                         | ESLint `explicit-module-boundary-types`                             |
| **Spielzustand = reine Daten:** nur serialisierbare Typen (Zahlen, Strings, Booleans, Arrays, einfache Objekte); keine Klassen, Funktionen, `Date`, `Map`, `Set` im Zustand (ADR 0003).     | manuell (`Date` in der Engine: ESLint)                              |
| **Gleichheit mit `===`**, `const` bevorzugt, kein `var`.                                                                                                                                    | ESLint `eqeqeq`, `prefer-const`, `no-var`                           |
| **Ungenutzte Variablen** werden entfernt.                                                                                                                                                   | ESLint `no-unused-vars`                                             |

### Fehlerbehandlung

| Regel                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Prüfung                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| **Engine:** Eine Funktion wirft nur bei verletzter Voraussetzung oder Invariante (Programmierfehler), mit einem `Error` und einer englischen Meldung, die Wert und Erwartung nennt. Erwartbare Spielsituationen (z. B. Fehler im Ballwechsel) sind Daten im Ergebnis, keine Ausnahmen. Ungültige Eingaben an die Engine (unbekannte Eingabeart, unbekannter Spieler, Eingabe nach Matchende) sind Programmierfehler des Aufrufers und werden geworfen (ADR 0015); die Oberfläche lässt solche Eingaben gar nicht erst zu. | manuell                             |
| **Nur `Error`-Objekte werfen**, keine Strings oder Objekte.                                                                                                                                                                                                                                                                                                                                                                                                                                                               | ESLint `no-throw-literal`           |
| **Keine leeren `catch`-Blöcke** und keine verschluckten Fehler. Wer fängt, behandelt den Fehler oder wirft ihn weiter.                                                                                                                                                                                                                                                                                                                                                                                                    | ESLint `no-empty`; Rest manuell     |
| **App:** Fehler aus der Engine oder Persistenz werden an der Grenze der Oberfläche (Store oder Komponente) abgefangen und den Spielenden verständlich auf Deutsch gemeldet; die technische Ursache bleibt am `Error` (`cause`).                                                                                                                                                                                                                                                                                           | manuell                             |
| **Determinismus:** Fehlerbehandlung darf das Ergebnis der Engine nicht von Zeit oder Zufall abhängig machen (ADR 0003).                                                                                                                                                                                                                                                                                                                                                                                                   | ESLint (Zeit, Zufall); Rest manuell |

## 4. Kommentare und Dokumentation im Code

| Regel                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Prüfung                                                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Kommentare erklären das **Warum**, nicht das Was. Code, der sich selbst erklärt, bekommt keinen Kommentar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | manuell                                                                                           |
| Regeln, die aus einem Design-Dokument oder ADR folgen, verweisen darauf (z. B. `// See docs/design/03-energie-momentum.md` oder `// ADR 0003`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | manuell                                                                                           |
| Öffentliche Funktionen und Typen der Engine bekommen einen kurzen JSDoc-Kommentar (ein bis zwei Sätze, Bedeutung statt Wiederholung des Namens).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | manuell                                                                                           |
| Kein auskommentierter Code. Kein `TODO` ohne Issue-Nummer (`// TODO(#123): …`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | manuell                                                                                           |
| Zahlenwerte mit Spielbedeutung stehen in der Konfiguration, nicht als Kommentar oder Literal im Code (Regel 8 aus `CLAUDE.md`). Ausgenommen sind **feste Tennisregeln**, die nicht balanciert werden (z. B. 4 Punkte mit 2 Punkten Vorsprung im Game, Einstand bei 40:40, die Variante „Standard“ und die Mindestwerte des Zählformats), sowie **fest entschiedene Maße und Grenzen**, die ebenfalls nicht balanciert werden (Linien und Auslauf, Grenzen der benannten Bereiche und von „Aus knapp“, Skala der Attribute und der Ankunftsqualität, Obergrenze der Fähigkeit, gültige Körpergröße, Linienabstand bei Risiko 100; Issue #163, #164 und #215): Sie stehen als benannte Konstanten im Code, mit Kommentar und Verweis auf das Design-Dokument. Dasselbe gilt für Konstanten von Algorithmen (z. B. im Zufallsgenerator, mit Verweis auf den ADR). **Keine nackten Zahlen** in `packages/engine/src`, `packages/match-text/src` und `packages/app/src`, Tests ausgenommen. Erlaubt sind: 0, 1 und −1 (Start-, Zähl- und Grenzwerte ohne eigene Bedeutung); Array-Indizes (die Position ergibt sich aus dem Zugriff); Zahlen in Typen (sie sind dort selbst der Name eines Typs); Zahlen, die direkt einer Konstanten oder einer Eigenschaft eines benannten Objekts zugewiesen werden, z. B. `gamesPerSet: 6` in `STANDARD_SCORING_FORMAT` (der Name der Konstanten bzw. Eigenschaft benennt den Wert; eine zweite Konstante würde ihn nur doppelt benennen). Ob ein so benannter Wert ein Balancing-Wert ist und in die Konfiguration gehört, kann die Regel nicht erkennen; das prüft das Review. | ESLint `@typescript-eslint/no-magic-numbers` (Engine, `match-text`, App); Balancing-Bezug manuell |

## 5. Git

Pflichtregeln zu Branches, Pull Requests und Issues stehen in `CLAUDE.md` (Regeln 5, 6, 9, 10). Hier nur die Details für Branches und Commits.

| Regel                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Prüfung                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| **Branch-Name:** `issue-<nr>-<kurzer-titel>` in `kebab-case`, z. B. `issue-22-code-konventionen` (wie im Skill `issue-umsetzen`).                                                                                                                                                                                                                                                                                                                                                                      | manuell                |
| **Commit-Nachricht, Sprache:** Deutsch (wie Issues und Pull Requests).                                                                                                                                                                                                                                                                                                                                                                                                                                 | manuell                |
| **Commit-Nachricht, Format:** Gemergt wird nur per „Squash and merge“ (ADR 0018), mit dem PR-Titel als Commit-Nachricht. Deshalb gilt das Format für den **PR-Titel**: `<typ>: <Kurzbeschreibung> (#<Issue>)` mit `<typ>` aus `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, höchstens 72 Zeichen, ohne Punkt am Ende. GitHub hängt beim Squash „(#<PR>)“ an, z. B. `chore: Label-Automatik entfernen (#122) (#128)`; die doppelte Nummer ist gewollt. Zwischen-Commits auf dem Branch sind frei. | manuell                |
| **Umfang eines Pull Requests:** Ein Pull Request enthält eine logische Änderung, die für sich baut und deren Tests grün sind, weil er als ein Commit auf `main` landet. Reine Formatierung oder Umbenennungen größeren Umfangs kommen in einen eigenen Pull Request.                                                                                                                                                                                                                                   | manuell                |
| **Keine Geheimnisse und keine erzeugten Dateien** (`dist/`, `coverage/`, `node_modules/`) im Repository. Ausnahme: die Historie des Massentests in `tools/mass-test-results/` (Issue #205).                                                                                                                                                                                                                                                                                                            | manuell (`.gitignore`) |

## 6. Netzwerk und Abhängigkeiten

Die Anwendung kommuniziert nie mit dem Internet oder mit LLMs (ADR 0019).

**Grenzen der Prüfungen:** Die ESLint-Regel soll verhindern, dass beim Entwickeln (auch durch Claude) nebenbei Netzwerkaufrufe eingebaut werden. Sie erkennt nur die direkte Verwendung (`fetch(...)`, `navigator.sendBeacon(...)`, `import("https://…")`), nicht Umwege wie `window.fetch`, `globalThis.fetch`, `new Worker("https://…")` oder berechnete Importe. Die eigentliche Sperre zur Laufzeit ist die Content-Security-Policy im Build. Die Build-Prüfung durchsucht HTML und CSS, nicht das gebaute JavaScript (dort stehen harmlose URLs wie XML-Namensräume). Links (`<a href>`) laden nichts und sind erlaubt.

| Regel                                                                                                                                                                                                                                                                                                                                             | Prüfung                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **Keine Netzwerk-APIs** in `packages/engine/src`, `packages/match-text/src` und `packages/app/src`: kein `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `RTCPeerConnection`, `navigator.sendBeacon`, kein `import()` von URLs.                                                                                                            | ESLint `no-restricted-globals`, `no-restricted-properties`, `no-restricted-syntax` |
| **Keine externen Ressourcen im Build:** HTML und CSS verweisen nur auf Dateien im Bundle (kein CDN, keine Web-Schriften, keine externen Bilder). Die gebaute `index.html` enthält die Content-Security-Policy `default-src 'self'; connect-src 'none'` (eingefügt von `packages/app/vite.config.ts`, nur im Build).                               | Skript `tools/src/check-build-offline.ts`, CI-Schritt nach dem Build               |
| **Laufzeit-Abhängigkeiten** (`dependencies` von Engine, `match-text` und App) stehen in der Freigabeliste in `tools/src/check-dependencies.ts`, jeweils mit Begründung. Geprüft werden nur `dependencies`; `devDependencies`, `optionalDependencies` und `peerDependencies` nicht. Laufzeit-Bibliotheken gehören deshalb immer in `dependencies`. | Skript `tools/src/check-dependencies.ts`, Teil von `pnpm lint`                     |

**Verfahren für eine neue Laufzeit-Abhängigkeit:**

1. Im Plan des Issues als Festlegung aufnehmen. Eine neue Bibliothek braucht außerdem einen ADR (`CLAUDE.md`, Regel 3).
2. Prüfen, dass die Bibliothek zur Laufzeit keine Verbindungen aufbaut und nichts nachlädt: Dokumentation lesen (Telemetrie, Update-Prüfung, CDN-Ressourcen, Fehlerberichte) und den Quellcode nach `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon` und externen URLs durchsuchen. Das gilt auch für ihre eigenen Abhängigkeiten.
3. Die Bibliothek mit kurzer Begründung in `APPROVED_DEPENDENCIES` eintragen. Ohne Eintrag schlägt `pnpm lint` fehl.

## Pflege

- Ändert sich eine Regel, wird im selben Pull Request die Konfiguration (`eslint.config.js` usw.) und die Spalte „Prüfung“ angepasst. Dokument und Prüfung dürfen nicht auseinanderlaufen.
- Regeln, die sich nicht eindeutig anwenden lassen, werden gestrichen oder präzisiert.
- Ein ESLint-Verstoß wird behoben, nicht mit `eslint-disable` stillgelegt. Eine Ausnahme braucht einen Kommentar mit Begründung und Verweis auf das Issue.
