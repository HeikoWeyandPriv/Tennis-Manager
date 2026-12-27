# Architecture Decision Records (ADRs)

Jede Architekturentscheidung wird als eigene, nummerierte Datei festgehalten.

## Regeln

- **Dateiname:** `NNNN-kurzer-titel.md`, fortlaufend nummeriert.
- **Vorlage:** [`0000-vorlage.md`](0000-vorlage.md)
- **Status:** `vorgeschlagen` → `angenommen` · später ggf. `ersetzt durch NNNN` oder `verworfen`
- **Nie löschen.** Eine überholte Entscheidung wird durch einen neuen ADR ersetzt; der alte bekommt den Status `ersetzt durch NNNN`.
- Ein ADR entsteht **im selben Pull Request** wie die Änderung, die ihn betrifft. Mit dem Merge gilt er als angenommen; Kopfzeile und Tabelle unten stehen deshalb schon im Pull Request auf `angenommen`. Bleibt ein Teil offen, steht das als Zeile „Offene Klärung“ in der Kopfzeile und im Abschnitt „Geltungsbereich“ des ADR.
- **Klärungs-Issue:** Jeder neue ADR nennt in der Kopfzeile sein Klärungs-Issue (Feld „Issue“). Gilt ab ADR 0010; ältere ADRs (0002–0009) werden nicht nachgearbeitet.
- Neue ADRs werden in die Tabelle unten und in [`../overview.md`](../overview.md) eingetragen.

## Übersicht

| Nr.                                                                 | Titel                                                                     | Status             |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------ |
| [0001](0001-architekturentscheidungen-als-adrs.md)                  | Architekturentscheidungen als ADRs festhalten                             | angenommen         |
| [0002](0002-web-technik-mit-typescript.md)                          | Web-Technik mit TypeScript                                                | angenommen         |
| [0003](0003-trennung-engine-oberflaeche-darstellung.md)             | Trennung von Engine, Oberfläche und Darstellung                           | angenommen         |
| [0004](0004-projektstruktur-pnpm-workspace.md)                      | Projektstruktur als pnpm-Workspace                                        | angenommen         |
| [0005](0005-react-fuer-die-oberflaeche.md)                          | React für die Oberfläche                                                  | angenommen         |
| [0006](0006-pixijs-fuer-die-match-darstellung.md)                   | PixiJS für die Match-Darstellung                                          | angenommen         |
| [0007](0007-persistenz-indexeddb-export-versionierung.md)           | Persistenz mit IndexedDB, Export/Import und versionierten Spielständen    | angenommen         |
| [0008](0008-teststrategie.md)                                       | Teststrategie                                                             | angenommen         |
| [0009](0009-statische-anwendung-ohne-backend.md)                    | Statische Anwendung ohne Backend, Auslieferung zurückgestellt             | angenommen         |
| [0010](0010-automatische-issue-umsetzung.md)                        | Automatische Issue-Umsetzung per GitHub Action                            | ersetzt durch 0018 |
| [0011](0011-entscheidungs-issues-per-label.md)                      | Entscheidungs-Issues per Label klären und in die Dokumentation übernehmen | ersetzt durch 0018 |
| [0012](0012-ereignisliste-schnittstelle-engine-darstellung.md)      | Ereignisliste als Schnittstelle zwischen Engine und Darstellung           | angenommen         |
| [0013](0013-konfiguration-balancing-werte-als-typisierte-module.md) | Konfiguration der Balancing-Werte als typisierte TypeScript-Module        | angenommen         |
| [0014](0014-code-konventionen-verbindlich-und-geprueft.md)          | Code-Konventionen als verbindliche, technisch geprüfte Regeln             | angenommen         |
| [0015](0015-engine-schnittstelle-und-spielzustand.md)               | Engine-Schnittstelle und Spielzustand                                     | angenommen         |
| [0016](0016-zufallsgenerator-seed-und-teilstroeme.md)               | Zufallsgenerator, Seed und Teilströme                                     | angenommen         |
| [0017](0017-tsx-fuer-die-ausfuehrung-von-skripten.md)               | `tsx` für die Ausführung der Skripte in `tools/`                          | angenommen         |
| [0018](0018-interaktive-arbeit-mit-skills-im-repository.md)         | Interaktive Arbeit mit Skills im Repository                               | angenommen         |
| [0019](0019-keine-kommunikation-mit-internet-oder-llms.md)          | Keine Kommunikation mit dem Internet oder mit LLMs                        | angenommen         |
| [0020](0020-paket-match-text-fuer-gemeinsame-texte.md)              | Paket `match-text` für gemeinsame Texte zum Match                         | angenommen         |
