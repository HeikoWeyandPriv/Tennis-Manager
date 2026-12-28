# 0008 – Teststrategie

- **Status:** angenommen
- **Datum:** 2026-10-28
- **Issue:** #2, ergänzt durch #190, #194, #196 und #43

## Kontext

Das Projekt wird weitgehend agentisch entwickelt. Tests sind neben den Dokumenten die wichtigste Leitplanke: Sie prüfen, ob eine Umsetzung den Akzeptanzkriterien und dem Design entspricht. Die Engine ist deterministisch (ADR 0003) und damit gut testbar.

## Entscheidung

| Ebene         | Werkzeug                             | Zweck                                                                                                                                                 |
| ------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engine        | **Vitest**                           | Tests der Spiellogik, schnell und ohne Browser                                                                                                        |
| Invarianten   | **fast-check**                       | Eigenschaftsbasierte Tests über viele Zufallsfälle, z. B. „Energie wird nie negativ“, „ein Satz endet immer regelkonform“                             |
| Determinismus | Vitest                               | Gleicher Seed und gleiche Eingaben ergeben identische Ergebnisse                                                                                      |
| Balancing     | eigenes Skript in `tools/`           | Massensimulationen mit Statistikausgabe; zur Analyse, nicht als bestehen/nicht-bestehen-Test; läuft nur auf ausdrücklichen Aufruf (Ergänzung aus #43) |
| Oberfläche    | **Vitest** mit React Testing Library | Komponenten und Oberflächenlogik                                                                                                                      |
| Ende-zu-Ende  | **Playwright**                       | Durchklicken der Anwendung im Browser, inklusive Screenshots                                                                                          |
| Codestil      | **ESLint** und **Prettier**          | Einheitlicher Stil, frühes Erkennen von Fehlern                                                                                                       |
| Typen         | TypeScript im strikten Modus         | Typprüfung als eigener Schritt                                                                                                                        |

Regeln:

- Neue Engine-Logik wird immer mit Tests ausgeliefert.
- Die CI führt Typprüfung, Lint und Tests für jeden Pull Request aus; ein Pull Request wird nur mit grüner CI gemergt.
- Tests, die Balancing-Werte prüfen, verwenden eigene Test-Konfigurationen, damit Balancing-Änderungen keine Logiktests brechen.

## Begründung

Die Kombination prüft Logik, Regeln und Oberfläche auf jeweils passender Ebene. Eigenschaftsbasierte Tests finden gerade in Simulationen Fehler, an die man beim Schreiben einzelner Fälle nicht denkt.

## Konsequenzen

- **Balancing (Ergänzung aus #43):** Der Massentest läuft nur, wenn man ihn ausdrücklich startet, z. B. bei der Arbeit am Balancing oder zur Überprüfung. Er gehört weder zu `pnpm test` noch zur CI. Sein Bericht meldet grobe Ausreißer als Warnung, wenn eine Kennzahl die Warngrenze überschreitet (`docs/design/balancing.md`, Zielgrößen).
- Die CI wird bei der Projekteinrichtung angelegt.
- **Ende-zu-Ende-Tests (Ergänzung aus #190):** Sie liegen in `packages/app/e2e/` als `<name>.e2e.ts` und laufen mit `pnpm test:e2e` gegen den Build, in der CI als eigener Schritt. `pnpm test` enthält sie nicht. Benutzt wird das installierte Chrome, es wird kein Browser heruntergeladen.
  - Ein Test spult ein ganzes Match mit beschleunigter Uhr vor und vergleicht den Endstand mit der Engine bei gleichem Seed. Er zeichnet ohne WebGL, weil das ohne Grafikkarte zu langsam ist.
  - Ein zweiter Test prüft, dass der Build mit WebGL zeichnet, ohne die Content-Security-Policy zu verletzen (ADR 0006, ADR 0019).
  - Weitere Tests prüfen das eingeblendete Textprotokoll (#194): Platz, Spielstand und Bedienung bleiben in festgelegten Fenstergrößen sichtbar, beim Scrollen bleibt die Lesestelle erhalten, der aktuelle Schlag ist ohne Scrollen sichtbar, und kurze Zeilen brechen nicht um (#196). Das lässt sich nur im Browser messen.
