# Architekturüberblick

Zusammenfassung des aktuellen Stands. Die Begründungen stehen in den [ADRs](adr/README.md).

## Leitlinien aus dem Design

- **Browserbasiert.** Das Spiel läuft im Browser.
- **Trennung von Logik und Darstellung.** Die Punktsimulation berechnet Ergebnisse mit Koordinaten und Zuständen; die Darstellung animiert sie nur (siehe [Darstellung](../design/06-darstellung.md)).
- **Jeder Punkt wird vollständig berechnet**, unabhängig vom Ansichtsmodus (siehe [Match-Loop](../design/01-match-loop.md)).
- **Balancing-Werte getrennt vom Code** (siehe [Balancing](../design/balancing.md)).
- **Gute Testbarkeit der Simulation**, damit agentische Entwicklung abgesichert ist.
- **Keine Kommunikation mit dem Internet oder mit LLMs** ([ADR 0019](adr/0019-keine-kommunikation-mit-internet-oder-llms.md)). Die Anwendung greift zur Laufzeit nicht auf das Netzwerk zu und lädt keine externen Ressourcen nach. Schriften, Grafiken und Bibliotheken liegen im Bundle, Daten nur im lokalen Speicher des Browsers. Ausgenommen sind das einmalige Laden des Bundles, Entwicklungswerkzeuge sowie Export und Import per Datei. Abgesichert durch eine Lint-Regel, eine Content-Security-Policy im Build, eine Prüfung des Builds und eine Freigabeliste der Laufzeit-Abhängigkeiten (Code-Konventionen §6).

## Tech-Stack

| Bereich           | Wahl                                                                   | ADR                                                                     |
| ----------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Technologie       | Web-Technik, TypeScript (strikt)                                       | [0002](adr/0002-web-technik-mit-typescript.md)                          |
| Architektur       | Eigenständige, deterministische Engine                                 | [0003](adr/0003-trennung-engine-oberflaeche-darstellung.md)             |
| Struktur          | pnpm-Workspace mit `engine`, `match-text`, `app`, `tools` und `config` | [0004](adr/0004-projektstruktur-pnpm-workspace.md)                      |
| Oberfläche        | React, Vite, Zustand                                                   | [0005](adr/0005-react-fuer-die-oberflaeche.md)                          |
| Match-Darstellung | PixiJS                                                                 | [0006](adr/0006-pixijs-fuer-die-match-darstellung.md)                   |
| Persistenz        | IndexedDB (Dexie), Export/Import, versionierte Spielstände             | [0007](adr/0007-persistenz-indexeddb-export-versionierung.md)           |
| Tests             | Vitest, fast-check, Playwright, ESLint, Prettier                       | [0008](adr/0008-teststrategie.md)                                       |
| Auslieferung      | Statisch, ohne Backend; Art der Auslieferung zurückgestellt            | [0009](adr/0009-statische-anwendung-ohne-backend.md)                    |
| Arbeitsweise      | Interaktiv mit Skills im Repository, Plan-Freigabe vor dem Code        | [0018](adr/0018-interaktive-arbeit-mit-skills-im-repository.md)         |
| Ereignisse        | Ereignisliste je Punkt für die Darstellung                             | [0012](adr/0012-ereignisliste-schnittstelle-engine-darstellung.md)      |
| Konfiguration     | Balancing-Werte als typisierte TS-Module in `config/`                  | [0013](adr/0013-konfiguration-balancing-werte-als-typisierte-module.md) |
| Konventionen      | Verbindliche, per Lint und CI geprüfte Code-Konventionen               | [0014](adr/0014-code-konventionen-verbindlich-und-geprueft.md)          |
| Schnittstelle     | Eine Schritt-Funktion, Eingaben mit Feld `kind`, Match-Zustand         | [0015](adr/0015-engine-schnittstelle-und-spielzustand.md)               |
| Zufall            | Eigener Zufallsgenerator, 32-Bit-Seed, Teilströme je Zweck             | [0016](adr/0016-zufallsgenerator-seed-und-teilstroeme.md)               |
| Skripte           | `tsx` führt die Skripte in `tools/` aus                                | [0017](adr/0017-tsx-fuer-die-ausfuehrung-von-skripten.md)               |
| Netzwerk          | Keine Kommunikation mit Internet oder LLMs, alles im Bundle            | [0019](adr/0019-keine-kommunikation-mit-internet-oder-llms.md)          |
| Texte             | Paket `match-text` für App und Werkzeuge                               | [0020](adr/0020-paket-match-text-fuer-gemeinsame-texte.md)              |

## Bausteine

```
packages/
  engine/      Spiellogik – reines TypeScript, ohne DOM
  match-text/  deutsche Texte zu Spielstand, Endstand und Textprotokoll, Lesen des Seeds (ADR 0020)
  app/         Oberfläche (React), Match-Darstellung (PixiJS), Persistenz (Dexie)
config/        Balancing-Werte, Spielervorlagen und Testspieler (typisierte TypeScript-Module, ADR 0013)
tools/         Hilfsskripte, z. B. Balancing-Simulation
```

| Baustein                 | Aufgabe                                                                                                                          | Darf verwenden                                             |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| **Engine**               | Punktsimulation, Match-Loop, Energie, Momentum, Gegner-KI, später Karriere                                                       | nichts aus dem Workspace; keine Browser-APIs               |
| **Oberfläche**           | Alle Bildschirme, Taktikeinstellung, Changeover                                                                                  | Engine (öffentliche Schnittstelle), `config`, `match-text` |
| **Match-Darstellung**    | Animiert die Ereignisse der Engine                                                                                               | Engine-Typen und -Ereignisse, Platzmaße der Engine         |
| **Texte** (`match-text`) | Deutsche Texte zu Spielstand, Endstand und Textprotokoll, Lesen eines eingegebenen Seeds, gemeinsam für Oberfläche und Werkzeuge | nur Engine-Typen                                           |
| **Persistenz**           | Speichern, Laden, Export, Import, Migrationen                                                                                    | serialisierter Spielzustand                                |

### `tools/` und `config/`

Beide sind Workspace-Pakete (ADR 0004) und werden von `pnpm typecheck`, `pnpm lint`, `pnpm format:check` und der CI miterfasst.

- **`tools/`** (`@tennis-manager/tools`): Hilfsskripte, z. B. Textprotokoll und Massentest (ADR 0008). Jedes Skript liegt als `tools/src/<name>.ts` und exportiert `main(args)`. Ausführung über den festen Befehl `pnpm tool <name> [Argumente]`, z. B. `pnpm tool example`. `example` enthält keine Spiellogik und belegt nur die Ausführung. Aufruf von Textprotokoll (`match-log`), Massentest (`mass-test`) und Auswertung echter Daten (`real-data`, Issue #204): `tools/README.md`. `real-data` liest nur einen lokalen Ordner außerhalb des Repositorys und lädt nichts aus dem Netz (ADR 0019).
- **`tools/mass-test-results/`**: Historie des Massentests (Issue #205). Je vollständigem Lauf eine Datendatei (JSON, mit Rohzählungen seit Issue #223, rund 0,5 MB) und ein Bericht (Markdown); beide schreibt nur das Werkzeug, nichts wird überschrieben oder von Hand geändert.
- **`config/`** (`@tennis-manager/config`): Ablage der Balancing-Werte, Spielervorlagen und Testspieler. Das Format ist festgelegt (typisierte TypeScript-Module, [ADR 0013](adr/0013-konfiguration-balancing-werte-als-typisierte-module.md), Issue #49). Enthalten sind die Werte für den Ballwechsel in M2 (`BALANCING`) und die Spielervorlagen (`PLAYER_TEMPLATES`, Issue #163). Das Zählformat ist ein Parameter der Match-Konfiguration; feste Tennisregeln und fest entschiedene Maße stehen als benannte Konstanten im Code (Issue #97, #163).
- **Ausführungswerkzeug:** `tsx` (Entwicklungsabhängigkeit, [ADR 0017](adr/0017-tsx-fuer-die-ausfuehrung-von-skripten.md)). Node allein kann die Engine nicht laden, weil deren relative Importe ohne Dateiendung geschrieben sind. Folge: `pnpm tool` startet `tsx tools/run.ts`; `tools` hängt per Workspace von `engine`, `config` und `match-text` ab. `engines.node` bleibt `>=22.18`, Skripte nutzen weiter nur löschbare TypeScript-Syntax (`erasableSyntaxOnly`) und Importe mit Endung `.ts` innerhalb von `tools/`.
- **Abhängigkeitsregeln:** `tools` und `app` dürfen `engine`, `config` und `match-text` nutzen; `engine` importiert nichts daraus (ESLint-Regel für `@tennis-manager/*`). `config` und `match-text` importieren aus `engine` nur Typen (ADR 0013, ADR 0020, ebenfalls per ESLint geprüft).

## Datenfluss

1. Die Oberfläche übergibt der Engine den aktuellen **Spielzustand** und eine **Eingabe** („Nächsten Punkt spielen“). Es gibt eine Schritt-Funktion; die Eingabeart steht im Feld `kind`, ungültige Eingaben werden als Fehler abgelehnt (ADR 0015). Den Zustand hält der Aufrufer (Oberfläche oder Werkzeug); er enthält alles zum Weiterspielen, auch Spieler und Balancing-Werte. App und Werkzeuge benutzen dafür nur `startMatch` und `step`.
2. Die Engine liefert den **neuen Spielzustand** und **Ereignisse** (die Schläge des Punkts, dann Punkt, Game, Satz usw.).
3. Die Match-Darstellung animiert die Ereignisse; die Oberfläche zeigt den neuen Zustand.
4. Die Persistenz speichert den Spielzustand bei Bedarf.

## Kernregeln

- Die Engine ist **deterministisch**: Zufall nur über den Zufallsgenerator mit Seed (Teilströme je Zweck, ADR 0016), dessen Zustand Teil des Spielzustands ist; die Oberfläche erzeugt den Start-Seed.
- Der Spielzustand ist **reine, serialisierbare Daten**.
- Die Darstellung **erfindet nichts**, sie visualisiert nur Engine-Ereignisse.
- Keine Spiellogik in React-Komponenten, Stores oder der Darstellung: Alles, was auf dem Feld passiert, berechnet die Engine. Wann der nächste Punkt gespielt wird und wann die Taktik geändert werden darf, entscheidet die Oberfläche (ADR 0003).

## Code-Konventionen

Bezeichner und Code-Kommentare sind englisch; Benennung, Dateistruktur, Typisierung, Fehlerbehandlung, Kommentare und Git sind in [code-conventions.md](code-conventions.md) geregelt (ADR 0014). Automatisch prüfbare Regeln laufen in der CI.

## Entscheidungen

Siehe [ADR-Übersicht](adr/README.md).
