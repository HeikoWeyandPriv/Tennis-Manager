# Tennis Manager

Ein browserbasierter Tennis-Manager: Man steuert die Karriere eines einzelnen Spielers und erlebt jedes Match als taktisches Duell in der Draufsicht.

**Der Hook:** simple Regeln, taktisch komplexe Matches.

## Status

Frühe Entwicklungsphase. Spieldesign und Architektur sind festgelegt, das technische Grundgerüst steht. Die Spiellogik folgt.

## Dokumentation

| Bereich                          | Ort                                                         |
| -------------------------------- | ----------------------------------------------------------- |
| Spieldesign                      | [`docs/design/`](docs/design/README.md)                     |
| Architektur                      | [`docs/architecture/`](docs/architecture/overview.md)       |
| Architekturentscheidungen (ADRs) | [`docs/architecture/adr/`](docs/architecture/adr/README.md) |
| Regeln für Agenten               | [`CLAUDE.md`](CLAUDE.md)                                    |

## Entwicklung

### Voraussetzungen

- [Node.js](https://nodejs.org/) 22 oder neuer (siehe `.nvmrc`)
- [pnpm](https://pnpm.io/) 10 – am einfachsten über Corepack: `corepack enable`

### Installation

```bash
pnpm install
```

### Befehle

Alle Befehle werden im Wurzelverzeichnis ausgeführt.

| Befehl              | Zweck                                                                   |
| ------------------- | ----------------------------------------------------------------------- |
| `pnpm dev`          | Startet die App im Entwicklungsserver                                   |
| `pnpm build`        | Baut die App als statische Dateien (`packages/app/dist`)                |
| `pnpm test`         | Führt alle Tests außer dem Browsertest aus                              |
| `pnpm test:e2e`     | Spielt den Build im Browser durch (vorher `pnpm build`, braucht Chrome) |
| `pnpm typecheck`    | Prüft die Typen aller Pakete                                            |
| `pnpm lint`         | Prüft den Code mit ESLint                                               |
| `pnpm format`       | Formatiert alle Dateien mit Prettier                                    |
| `pnpm format:check` | Prüft die Formatierung, ohne zu ändern                                  |

Die CI führt bei jedem Pull Request Formatierung, Typprüfung, Lint, Tests, Build und den Browsertest aus.

### Pakete

| Paket                 | Inhalt                                                                        |
| --------------------- | ----------------------------------------------------------------------------- |
| `packages/engine`     | Spiellogik – reines TypeScript, ohne Browser-APIs, deterministisch (ADR 0003) |
| `packages/match-text` | Deutsche Texte zum Match, gemeinsam für App und Werkzeuge (ADR 0020)          |
| `packages/app`        | Oberfläche mit React und Vite                                                 |

## Arbeitsweise

- **Alle Arbeit läuft über GitHub Issues.** Jeder Pull Request verweist auf ein Issue.
- **Alle Entscheidungen landen als Datei im Repository**: Designentscheidungen in `docs/design/`, Architekturentscheidungen als ADR in `docs/architecture/adr/`.
- **`main` ist geschützt.** Änderungen gelangen nur über Pull Requests dorthin.
- **Interaktive Arbeit mit Claude über Skills im Repository** ([ADR 0018](docs/architecture/adr/0018-interaktive-arbeit-mit-skills-im-repository.md)). Der Projektinhaber ruft die Skills selbst auf. Er gibt jeden Schritt im Gespräch frei, und jeder Schritt endet an einem festen Haltepunkt im Repository: Aufgaben werden erst geplant (`issue-planen`), dann umgesetzt (`issue-umsetzen`). Entscheidungen werden geklärt und übernommen (`entscheidung-klaeren`). Pull Requests werden reviewt (`pr-review`) und nachgearbeitet (`pr-nacharbeiten`). Die Regeln und die Übersicht über die Skills stehen in [`CLAUDE.md`](CLAUDE.md).
