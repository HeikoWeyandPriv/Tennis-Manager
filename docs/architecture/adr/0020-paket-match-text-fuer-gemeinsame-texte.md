# 0020 – Paket `match-text` für gemeinsame Texte zum Match

- **Status:** angenommen
- **Datum:** 2026-12-27
- **Issue:** #190, ergänzt durch #194, #196
- **Offene Klärung:** –

## Kontext

Spielstand und Endstand sollen in der Anwendung so aussehen wie im Textprotokoll (`docs/design/01-match-loop.md`, „Endstand in M3“). Die Texte entstanden bisher in `tools/src/match-log.ts`, und `app` darf nichts aus `tools/` importieren (ADR 0004). Mit #194 soll die Anwendung das ganze Textprotokoll zeigen.

## Betrachtete Optionen

1. **Eigenes Paket `packages/match-text`** – eine Quelle für alle Texte, von `app` und `tools` benutzt; ein weiteres Paket.
2. **Kopie in der App** – kein Umbau, aber doppelte Logik, die auseinanderlaufen kann.
3. **In der Engine** – kein neues Paket, aber deutsche Texte für Spielende in der Spiellogik; passt nicht zu ADR 0003.

## Entscheidung

- Texte zu einem Match, die Anwendung und Werkzeuge gemeinsam brauchen, liegen im Workspace-Paket **`packages/match-text`** (`@tennis-manager/match-text`).
- Es importiert aus der Engine **nur Typen** (per ESLint geprüft, wie `config/`) und nichts anderes aus dem Workspace. Es enthält keine Spiellogik, keine Browser-APIs und keine Ausgabe.
- `app` und `tools` dürfen es benutzen, `engine` und `config` nicht.
- Umfang: Spielstand und Endstand, das Lesen eines eingegebenen Seeds mit seiner Fehlermeldung und seit #194 alle Texte des Textprotokolls, auch Kurzform, Koordinaten und Zwischenwerte. Seit #196 gehören auch die kurze Form der Detailtiefe (eine Zeile je Schlag, nicht die Kurzform `--kurz` mit einer Zeile je Punkt) und die Zeilen eines laufenden Punkts dazu, die nur die Oberfläche benutzt. In `tools/` bleiben Optionen, Spielen und Konsolenausgabe von `match-log`.

## Begründung

Das Textprotokoll ist die Vergleichsgrundlage für die Abnahme. Nur mit einer gemeinsamen Quelle ist sicher, dass Anwendung und Protokoll dasselbe sagen.

## Konsequenzen

- Der Workspace hat ein Paket mehr (Ergänzung zu ADR 0004). ESLint, Testablage und Freigabeliste der Abhängigkeiten schließen es ein.
- Die Texte sind deutsch. Weitere Sprachen bräuchten eine eigene Entscheidung.
