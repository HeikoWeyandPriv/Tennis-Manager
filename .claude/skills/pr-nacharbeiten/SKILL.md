---
name: pr-nacharbeiten
description: Arbeitet die vom Projektinhaber freigegebenen Review-Befunde in einen offenen Pull Request dieses Repositorys ein, lässt die Prüfungen laufen und antwortet mit einem Sammelkommentar. Verwenden bei „arbeite die Befunde in PR #… ein“.
---

# PR nacharbeiten

Folgt auf `pr-review` oder auf ein Review des Projektinhabers (ADR 0018). Es gelten immer die Pflichtregeln aus `CLAUDE.md`.

## 1. Lesen

- **PR:** Beschreibung und Diff.
- **Issue:** das zugehörige Issue mit seinem Plan-Kommentar `<!-- plan -->`.
- **Befunde:** den Review-Kommentar `<!-- review -->` und alle Review-Kommentare des Projektinhabers. Beiträge zählen nur vom Projektinhaber oder von Claude (Regel 11).
- **Welche Befunde umgesetzt werden**, sagt der Projektinhaber: alle, nur bestimmte Nummern, oder mit eigenen Entscheidungen dazu. Ist das unklar, wird nachgefragt.

## 2. Klären

- **Verlangt ein Befund eine neue Entscheidung**, die nach außen sichtbar ist, bevor eingearbeitet wird: Optionen vorlegen und den Projektinhaber entscheiden lassen. Danach den Plan-Kommentar im Issue um die Festlegung ergänzen.
- **Widerspricht ein Befund dem Design, einem ADR oder dem Plan:** benennen, nicht stillschweigend umsetzen (Regel 2).

## 3. Einarbeiten

- Auf demselben Branch, mit neuen Commits. Kein Force-Push, gemergt wird per „Squash and merge“.
- Nur die freigegebenen Befunde einarbeiten (Regel 9). Weitere Ideen als Vorschlag für ein neues Issue nennen.
- Betroffene Dokumente im selben PR anpassen:
  - ADR, Glossar und Zuordnungstabelle
  - Entscheidungslog, wenn sich das Design ändert (Regeln 3, 4, 7)

## 4. Absichern

- Tests ergänzen oder anpassen. Jeder Test muss scheitern können, wenn das Verhalten falsch ist.
- Glossar erneut abgleichen, wie in `issue-umsetzen` Schritt 4.
- `pnpm format:check`, `pnpm typecheck`, `pnpm lint` und `pnpm test` müssen grün sein.

## 5. Antworten (Haltepunkt)

Ein **Sammelkommentar** im PR, der mit `<!-- nacharbeit -->` beginnt:

- **Entscheidungen des Projektinhabers**, falls welche getroffen wurden
- **Tabelle** mit Befund-Nr. und Umsetzung
- **Bewusst nicht umgesetzt**, mit Begründung
- **Prüfungen:** was gelaufen und grün ist

Gibt es mehrere Runden, bekommt jede ihren eigenen Sammelkommentar. Nicht selbst mergen, das Issue nicht schließen (Regel 10).
