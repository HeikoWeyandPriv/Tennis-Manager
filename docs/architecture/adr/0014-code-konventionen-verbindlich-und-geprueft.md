# 0014 – Code-Konventionen als verbindliche, technisch geprüfte Regeln

- **Status:** angenommen
- **Datum:** 2026-12-19
- **Issue:** #22
- **Offene Klärung:** – (Format und Sprache der Commit-Nachrichten sind als Vorschlag im Dokument enthalten und werden im Review bestätigt.)

## Kontext

Das Projekt wird weitgehend agentisch entwickelt (ADR 0010). Eine Regel, die nur im Text steht, kann ein Agent übersehen; eine Regel, die die CI prüft, nicht. Es gibt kaum Code, die Konventionen sollen vor dem ersten Spielcode gelten, damit nichts nachträglich vereinheitlicht werden muss. ADR 0002 (strikte Typen), ADR 0003 (Engine deterministisch, Zustand als reine Daten), ADR 0004 (Paketstruktur) und ADR 0008 (ESLint, Prettier, Typprüfung, CI) legen die Werkzeuge bereits fest.

## Betrachtete Optionen

1. **Nur Dokumentation** – einfach, aber nicht durchsetzbar.
2. **Dokumentation und technische Prüfung mit vorhandenen Werkzeugen** (ESLint mit `typescript-eslint`, Prettier, TypeScript) – Verstöße lassen die CI fehlschlagen; keine neue Abhängigkeit.
3. **Zusätzliche Plugins** (z. B. für Dateinamen, Commit-Nachrichten, Importreihenfolge) – mehr Regeln prüfbar, aber neue Abhängigkeiten und Pflegeaufwand.

## Entscheidung

- Die Konventionen stehen in [`code-conventions.md`](../code-conventions.md) und gelten für jede Umsetzung. `CLAUDE.md` enthält die Kernregeln in Kurzform und verweist auf das Dokument.
- **Bezeichner und Code-Kommentare sind englisch**, Dokumentation, Issues und Pull Requests deutsch. Die Zuordnung Glossarbegriff → englischer Bezeichner steht als Tabelle im Konventionsdokument.
- Regeln, die sich automatisch prüfen lassen, sind in ESLint, Prettier und TypeScript abgebildet und laufen in der CI. Zu jeder Regel nennt das Dokument das Prüfwerkzeug oder kennzeichnet sie als **manuell** (Prüfung im Pull-Request-Review).
- Es kommen **keine neuen Abhängigkeiten** hinzu. Nicht automatisch prüfbar sind damit u. a. Dateinamen und Commit-Nachrichten.
- Dokument und Konfiguration werden im selben Pull Request geändert.

## Begründung

Option 2 liefert die verlässlichste Leitplanke für Agenten bei geringstem Aufwand. Plugins (Option 3) können später per eigenem ADR ergänzt werden, wenn sich zeigt, dass manuell geprüfte Regeln im Review häufig verletzt werden.

## Konsequenzen

- Jede Umsetzung liest das Konventionsdokument (Skill `issue-umsetzen`) und führt Lint, Format und Typprüfung aus.
- Die PR-Vorlage fragt die Einhaltung der Konventionen ab.
- Bestehender Code wurde angepasst: Bezeichner und Kommentare in `tools/` und den Paketen sind englisch, das Beispielskript heißt jetzt `example`.
- Manuell geprüfte Regeln hängen vom Review ab.
