---
name: issue-umsetzen
description: Setzt ein Aufgaben-Issue dieses Repositorys nach seinem freigegebenen Plan um – Code und Tests schreiben, Glossar abgleichen, Prüfungen laufen lassen, Pull Request öffnen. Verwenden, wenn ein Issue mit freigegebenem Plan umgesetzt werden soll („setze Issue #… um“).
---

# Issue umsetzen

Zweiter Schritt nach `issue-planen` (ADR 0018). Es gelten immer die Pflichtregeln aus `CLAUDE.md`.

## 1. Vorbedingung prüfen

- Das Issue braucht einen Kommentar mit `<!-- plan -->` und der Zeile „Freigegeben am“.
- Der Kommentar muss vom Projektinhaber oder von Claude stammen (Regel 11).
- Fehlt ein solcher Plan, wird **nicht** gestartet. Stattdessen auf `issue-planen` verweisen.

## 2. Lesen

- **Issue:** Text, Plan-Kommentar und alle neueren Kommentare des Projektinhabers. Was der Projektinhaber nach dem Plan geschrieben hat, hat Vorrang.
- **Dokumente:** alle Dokumente, die im Plan unter „Gelesen“ stehen.
- **Dazu immer:**
  - `docs/architecture/code-conventions.md`
  - `docs/design/glossar.md`

## 3. Umsetzen

- Branch wie im Plan: `issue-<nr>-<kurzer-titel>`.
- Nur umsetzen, was Issue und Plan verlangen (Regel 9). Die Festlegungen aus dem Plan sind verbindlich.
- **Taucht eine neue Entscheidung auf**, die nach außen sichtbar ist, also nicht im Plan steht: anhalten und den Projektinhaber fragen. Danach den Plan-Kommentar ergänzen. Ist kein Gespräch möglich, die Frage im Issue stellen und anhalten (Regel 2).
- Balancing-Werte gehören in die Konfiguration, nicht in den Code (Regel 8).
- Architekturentscheidung: ADR aus `docs/architecture/adr/0000-vorlage.md` anlegen und in `docs/architecture/adr/README.md` und `docs/architecture/overview.md` eintragen (Regel 3).

## 4. Absichern

- Tests für alle Akzeptanzkriterien schreiben, so wie im Plan unter „Prüfung“ vorgesehen. Jeder Test muss scheitern können, wenn das Verhalten falsch ist.
- **Glossar abgleichen:** alle neuen oder umbenannten Bezeichner der öffentlichen Schnittstelle auflisten (Typen, Funktionen, Felder, Ereignisse). Jeder muss in der Zuordnungstabelle in `docs/architecture/code-conventions.md` stehen und der Begriff im Glossar. Fehlt etwas, wird es im selben PR ergänzt (Regel 7).
- Ausführen und beheben: `pnpm format:check`, `pnpm typecheck`, `pnpm lint`, `pnpm test`.
- Jedes Akzeptanzkriterium einzeln gegen das Ergebnis prüfen.

## 5. Abgeben (Haltepunkt)

- Pull Request gegen `main` mit der PR-Vorlage, Checkliste ehrlich ausgefüllt.
- **Verweis auf das Issue:**
  - Standard ist `Bezug: #<nr>`, und das Issue bleibt offen (Regel 10).
  - Nur wenn der Projektinhaber es im Gespräch ausdrücklich erlaubt hat: erfüllte Kriterien im Issue abhaken und `Closes #<nr>` verwenden.
- **Im PR steht:**
  - zu jedem Akzeptanzkriterium, wie es erfüllt wurde
  - die neuen Glossarbegriffe
  - Abweichungen vom Plan und offene Punkte
- Im Issue mit dem Link zum Pull Request kommentieren.
- Nicht selbst mergen.
